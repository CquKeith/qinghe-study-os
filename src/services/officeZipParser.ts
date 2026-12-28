// ============================================================================
// 青禾学律 · QingHe StudyOS — Pure Offline Office OpenXML (.docx / .pptx) Parser
// Zero external npm dependencies. Runs in Browser/Renderer (DecompressionStream)
// and Node/Vitest/Electron main (node:zlib dynamic fallback).
// ============================================================================

import type {
  DocumentChapterSection,
  ParsedDocumentResult,
  SlideCitationInfo,
} from '../types';

export const MAX_OFFICE_ARCHIVE_BYTES = 30 * 1024 * 1024; // 30 MB
export const MAX_OFFICE_ZIP_ENTRIES = 2_000;
export const MAX_OFFICE_INFLATED_XML_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_OFFICE_EXTRACTED_CHARS = 160_000;

const MAX_DETECTED_CHAPTERS = 48;
const CHARS_PER_ESTIMATED_PAGE = 1800;

const ZIP_LOCAL_SIG = 0x04034b50;
const ZIP_CENTRAL_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;
const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] as const;

export interface ZipArchiveEntry {
  fileName: string;
  normalizedPath: string;
  compressionMethod: number;
  generalPurposeBitFlag: number;
  compressedSize: number;
  uncompressedSize: number;
  compressedData: Uint8Array;
}

class DecompressionUnavailableError extends Error {
  constructor() {
    super('DECOMPRESSION_STREAM_UNAVAILABLE');
  }
}

class InflatedLimitExceededError extends Error {
  constructor() {
    super('INFLATED_LIMIT_EXCEEDED');
  }
}

function toUint8Array(input: ArrayBuffer | Uint8Array): Uint8Array {
  if (input instanceof Uint8Array) {
    return input;
  }
  return new Uint8Array(input);
}

function hasOle2Magic(bytes: Uint8Array): boolean {
  if (bytes.byteLength < OLE2_MAGIC.length) return false;
  for (let i = 0; i < OLE2_MAGIC.length; i += 1) {
    if (bytes[i] !== OLE2_MAGIC[i]) return false;
  }
  return true;
}

function isUnsafeZipPath(rawPath: string): boolean {
  if (!rawPath || rawPath.includes('\0')) return true;
  if (rawPath.startsWith('/') || rawPath.startsWith('\\')) return true;
  if (/^[a-zA-Z]:/.test(rawPath)) return true;
  const segments = rawPath.replace(/\\/g, '/').split('/');
  return segments.some((seg) => seg === '..');
}

function normalizeZipPath(rawPath: string): string {
  return rawPath
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/\/{2,}/g, '/');
}

/**
 * Hardened ZIP reader supporting STORE (0) & DEFLATE raw (8).
 * Enforces archive size, entry count, bounds, encryption, and path-traversal checks.
 */
export function readHardenedZipEntries(
  input: ArrayBuffer | Uint8Array,
  fileName: string
): Map<string, ZipArchiveEntry> {
  const bytes = toUint8Array(input);

  if (bytes.byteLength === 0) {
    throw new Error(`文档「${fileName}」为空文件，无法提取正文内容。`);
  }

  if (bytes.byteLength > MAX_OFFICE_ARCHIVE_BYTES) {
    throw new Error(
      `文档「${fileName}」大小超过 30 MB 安全解析上限，请拆分或压缩图片后再导入。`
    );
  }

  if (hasOle2Magic(bytes)) {
    throw new Error(
      `「${fileName}」为旧版二进制 Office 文档（.doc / .ppt / OLE2 格式）或已设置打开密码。请先在 Word / PowerPoint / WPS 中解除加密并「另存为」标准 .docx / .pptx 格式后再导入。`
    );
  }

  if (bytes.byteLength < 22) {
    throw new Error(
      `「${fileName}」文件不完整或已损坏，不是有效的标准 .docx / .pptx 压缩归档。`
    );
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8', { fatal: false });

  // Locate End of Central Directory (EOCD) scanning backward (max comment 65535)
  const minEocdOffset = Math.max(0, bytes.byteLength - 65557);
  let eocdOffset = -1;
  for (let i = bytes.byteLength - 22; i >= minEocdOffset; i -= 1) {
    if (view.getUint32(i, true) === ZIP_EOCD_SIG) {
      const commentLen = view.getUint16(i + 20, true);
      if (i + 22 + commentLen <= bytes.byteLength) {
        eocdOffset = i;
        break;
      }
    }
  }

  if (eocdOffset === -1) {
    throw new Error(
      `「${fileName}」不是有效的标准 Office 文档（缺少 ZIP 目录结构），文件可能已损坏、被截断，或是改过后缀名的旧版 .doc / .ppt 文件。`
    );
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralDirSize = view.getUint32(eocdOffset + 12, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);

  if (totalEntries === 0 || totalEntries === 0xffff) {
    throw new Error(
      `「${fileName}」归档目录异常或为空（条目数：${totalEntries}），无法读取文档内容。`
    );
  }

  if (totalEntries > MAX_OFFICE_ZIP_ENTRIES) {
    throw new Error(
      `「${fileName}」内部文件数量超过 ${MAX_OFFICE_ZIP_ENTRIES.toLocaleString()} 个安全上限，已中止解析。`
    );
  }

  if (
    centralDirOffset >= bytes.byteLength ||
    centralDirOffset + centralDirSize > bytes.byteLength
  ) {
    throw new Error(
      `「${fileName}」的 ZIP 目录偏移越界，文件可能已截断或损坏。`
    );
  }

  const entries = new Map<string, ZipArchiveEntry>();
  let offset = centralDirOffset;

  for (let idx = 0; idx < totalEntries; idx += 1) {
    if (offset + 46 > bytes.byteLength) {
      throw new Error(`「${fileName}」的 ZIP 目录条目已截断，无法完整读取。`);
    }
    if (view.getUint32(offset, true) !== ZIP_CENTRAL_SIG) {
      throw new Error(`「${fileName}」的 ZIP 目录签名校验失败，文件可能已损坏。`);
    }

    const generalPurposeBitFlag = view.getUint16(offset + 8, true);
    const compressionMethod = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const fileNameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);

    const nameEnd = offset + 46 + fileNameLen;
    if (nameEnd + extraLen + commentLen > bytes.byteLength) {
      throw new Error(`「${fileName}」的 ZIP 文件名区越界，文件已损坏。`);
    }

    if ((generalPurposeBitFlag & 0x0001) !== 0) {
      throw new Error(
        `「${fileName}」受密码加密保护，暂不支持直接解析加密 Office 文档，请先取消密码后再导入。`
      );
    }

    const rawEntryName = decoder.decode(bytes.subarray(offset + 46, nameEnd));
    if (isUnsafeZipPath(rawEntryName)) {
      throw new Error(
        `安全策略拦截：文档「${fileName}」包含非法路径穿越条目（${rawEntryName}），已中止解析。`
      );
    }

    const normalizedPath = normalizeZipPath(rawEntryName);
    const isDirectory = normalizedPath.endsWith('/');

    if (!isDirectory) {
      if (
        localHeaderOffset + 30 > bytes.byteLength ||
        view.getUint32(localHeaderOffset, true) !== ZIP_LOCAL_SIG
      ) {
        throw new Error(
          `「${fileName}」内部条目「${normalizedPath}」的本地文件头损坏或缺失。`
        );
      }

      const localNameLen = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const dataEnd = dataStart + compressedSize;

      if (dataStart > bytes.byteLength || dataEnd > bytes.byteLength || dataEnd < dataStart) {
        throw new Error(
          `「${fileName}」内部条目「${normalizedPath}」的数据区已截断，无法解析。`
        );
      }

      entries.set(normalizedPath.toLowerCase(), {
        fileName: rawEntryName,
        normalizedPath,
        compressionMethod,
        generalPurposeBitFlag,
        compressedSize,
        uncompressedSize,
        compressedData: bytes.subarray(dataStart, dataEnd),
      });
    }

    offset = nameEnd + extraLen + commentLen;
  }

  return entries;
}

async function inflateWithDecompressionStream(
  compressed: Uint8Array,
  maxBytes: number
): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'function') {
    throw new DecompressionUnavailableError();
  }

  let stream: DecompressionStream;
  try {
    stream = new DecompressionStream('deflate-raw');
  } catch {
    throw new DecompressionUnavailableError();
  }

  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);

  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();

  const writePromise = (async () => {
    try {
      await writer.write(copy);
      await writer.close();
    } catch (err) {
      // Errors on corrupt input are surfaced through reader / awaited below
      throw err;
    }
  })();
  // Prevent unhandled rejection if reader aborts before writer settles
  writePromise.catch(() => {});

  const chunks: Uint8Array[] = [];
  let totalLen = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        totalLen += value.byteLength;
        if (totalLen > maxBytes) {
          await reader.cancel().catch(() => {});
          await writer.abort().catch(() => {});
          throw new InflatedLimitExceededError();
        }
        chunks.push(value);
      }
    }
    await writePromise;
  } catch (err) {
    await reader.cancel().catch(() => {});
    await writer.abort().catch(() => {});
    throw err;
  }

  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return out;
}

async function inflateWithNodeZlib(
  compressed: Uint8Array,
  maxBytes: number
): Promise<Uint8Array> {
  // Construct module specifier dynamically with vite-ignore so browser bundles stay clean
  const nodeZlibModule = `node:${'zlib'}`;
  let zlibMod: {
    inflateRawSync: (
      buf: Uint8Array,
      opts?: { maxOutputLength?: number }
    ) => Uint8Array;
  };
  try {
    zlibMod = (await import(/* @vite-ignore */ nodeZlibModule)) as typeof zlibMod;
  } catch {
    throw new Error(
      '当前运行环境不支持 deflate-raw 解压流（请升级至现代浏览器或桌面客户端）。'
    );
  }

  try {
    const out = zlibMod.inflateRawSync(compressed, {
      maxOutputLength: maxBytes,
    });
    return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code;
    const msg = err instanceof Error ? err.message : String(err);
    if (
      code === 'ERR_BUFFER_TOO_LARGE' ||
      /maxOutputLength|Cannot create a Buffer larger/i.test(msg)
    ) {
      throw new InflatedLimitExceededError();
    }
    throw err;
  }
}

async function inflateDeflateRaw(
  compressed: Uint8Array,
  maxBytes: number,
  fileName: string
): Promise<Uint8Array> {
  try {
    return await inflateWithDecompressionStream(compressed, maxBytes);
  } catch (err) {
    if (err instanceof InflatedLimitExceededError) {
      throw new Error(
        `文档「${fileName}」解压后的 XML 内容超过 20 MB 安全上限，已中止解析。`
      );
    }
    if (err instanceof DecompressionUnavailableError) {
      try {
        return await inflateWithNodeZlib(compressed, maxBytes);
      } catch (nodeErr) {
        if (nodeErr instanceof InflatedLimitExceededError) {
          throw new Error(
            `文档「${fileName}」解压后的 XML 内容超过 20 MB 安全上限，已中止解析。`
          );
        }
        throw new Error(
          `解压文档「${fileName}」内部压缩流失败，文件可能已损坏或截断。`
        );
      }
    }
    throw new Error(
      `解压文档「${fileName}」内部压缩流失败，文件可能已损坏或截断。`
    );
  }
}

interface InflateBudget {
  usedBytes: number;
  maxBytes: number;
}

async function readZipEntryText(
  entry: ZipArchiveEntry,
  budget: InflateBudget,
  fileName: string
): Promise<string> {
  const remaining = budget.maxBytes - budget.usedBytes;
  if (remaining <= 0) {
    throw new Error(
      `文档「${fileName}」解压后的 XML 内容超过 20 MB 安全上限，已中止解析。`
    );
  }

  if (entry.uncompressedSize > remaining && entry.uncompressedSize !== 0xffffffff) {
    throw new Error(
      `文档「${fileName}」解压后的 XML 内容超过 20 MB 安全上限，已中止解析。`
    );
  }

  let inflated: Uint8Array;
  if (entry.compressionMethod === 0) {
    if (entry.compressedData.byteLength > remaining) {
      throw new Error(
        `文档「${fileName}」解压后的 XML 内容超过 20 MB 安全上限，已中止解析。`
      );
    }
    inflated = entry.compressedData;
  } else if (entry.compressionMethod === 8) {
    inflated = await inflateDeflateRaw(entry.compressedData, remaining, fileName);
  } else {
    throw new Error(
      `文档「${fileName}」使用了暂不支持的 ZIP 压缩算法（Method ${entry.compressionMethod}），请重新另存为标准 .docx / .pptx 格式。`
    );
  }

  budget.usedBytes += inflated.byteLength;
  if (budget.usedBytes > budget.maxBytes) {
    throw new Error(
      `文档「${fileName}」解压后的 XML 内容超过 20 MB 安全上限，已中止解析。`
    );
  }

  return new TextDecoder('utf-8', { fatal: false }).decode(inflated);
}

// ============================================================================
// XML Decoding & Balanced Tag Helpers (Zero Dependencies)
// ============================================================================

const NAMED_XML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeXmlEntities(raw: string): string {
  if (!raw || !raw.includes('&')) return raw;
  return raw.replace(
    /&(?:#x([0-9a-fA-F]+)|#(\d+)|(amp|lt|gt|quot|apos|nbsp));/g,
    (full, hex?: string, dec?: string, named?: string) => {
      if (named && named in NAMED_XML_ENTITIES) {
        return NAMED_XML_ENTITIES[named];
      }
      const code = hex
        ? Number.parseInt(hex, 16)
        : dec
          ? Number.parseInt(dec, 10)
          : NaN;
      if (
        Number.isFinite(code) &&
        code > 0 &&
        code <= 0x10ffff &&
        !(code >= 0xd800 && code <= 0xdfff)
      ) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return full;
        }
      }
      return full;
    }
  );
}

function stripXmlComments(xml: string): string {
  return xml.replace(/<!--[\s\S]*?-->/g, '');
}

function findTagEnd(xml: string, openStart: number): number {
  let inQuote: '"' | "'" | null = null;
  for (let i = openStart + 1; i < xml.length; i += 1) {
    const ch = xml[i];
    if (inQuote) {
      if (ch === inQuote) inQuote = null;
    } else if (ch === '"' || ch === "'") {
      inQuote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

/**
 * Find balanced top-level elements matching any tag name in `targetTags`.
 * Respects nested occurrences of the same tag and ignores prefix collisions
 * (e.g. `<w:p>` never matches `<w:pPr>`).
 */
function extractBalancedElements(
  xml: string,
  targetTags: readonly string[],
  skipTags: readonly string[] = []
): Array<{ tag: string; openTag: string; innerXml: string; fullXml: string }> {
  const targetSet = new Set(targetTags);
  const skipSet = new Set(skipTags);
  const results: Array<{
    tag: string;
    openTag: string;
    innerXml: string;
    fullXml: string;
  }> = [];

  let cursor = 0;
  const len = xml.length;

  while (cursor < len) {
    const lt = xml.indexOf('<', cursor);
    if (lt < 0) break;

    // Skip declarations / comments / closing tags
    const nextCh = xml[lt + 1];
    if (!nextCh || nextCh === '?' || nextCh === '!' || nextCh === '/') {
      const gt = xml.indexOf('>', lt + 1);
      cursor = gt < 0 ? len : gt + 1;
      continue;
    }

    // Read tag name
    let nameEnd = lt + 1;
    while (
      nameEnd < len &&
      !/[\s/>]/.test(xml[nameEnd])
    ) {
      nameEnd += 1;
    }
    const tagName = xml.slice(lt + 1, nameEnd);
    const gt = findTagEnd(xml, lt);
    if (gt < 0) break;

    const isSelfClosing = xml[gt - 1] === '/';

    if (skipSet.has(tagName)) {
      if (isSelfClosing) {
        cursor = gt + 1;
        continue;
      }
      // Consume until matching close of skipped tag
      const closePos = findMatchingCloseTag(xml, tagName, gt + 1);
      cursor = closePos >= 0 ? closePos : len;
      continue;
    }

    if (!targetSet.has(tagName)) {
      cursor = gt + 1;
      continue;
    }

    const openTag = xml.slice(lt, gt + 1);
    if (isSelfClosing) {
      results.push({
        tag: tagName,
        openTag,
        innerXml: '',
        fullXml: openTag,
      });
      cursor = gt + 1;
      continue;
    }

    const afterClose = findMatchingCloseTag(xml, tagName, gt + 1);
    if (afterClose < 0) {
      results.push({
        tag: tagName,
        openTag,
        innerXml: xml.slice(gt + 1),
        fullXml: xml.slice(lt),
      });
      break;
    }

    const closeStart = xml.lastIndexOf(`</${tagName}`, afterClose);
    results.push({
      tag: tagName,
      openTag,
      innerXml: xml.slice(gt + 1, closeStart),
      fullXml: xml.slice(lt, afterClose),
    });
    cursor = afterClose;
  }

  return results;
}

function findMatchingCloseTag(
  xml: string,
  tagName: string,
  searchFrom: number
): number {
  let depth = 1;
  let pos = searchFrom;
  const len = xml.length;

  while (pos < len && depth > 0) {
    const lt = xml.indexOf('<', pos);
    if (lt < 0) return -1;

    const isClose = xml[lt + 1] === '/';
    const nameStart = isClose ? lt + 2 : lt + 1;

    if (
      xml.startsWith(tagName, nameStart) &&
      nameStart + tagName.length < len &&
      /[\s/>]/.test(xml[nameStart + tagName.length])
    ) {
      const gt = findTagEnd(xml, lt);
      if (gt < 0) return -1;
      if (isClose) {
        depth -= 1;
        if (depth === 0) return gt + 1;
      } else if (xml[gt - 1] !== '/') {
        depth += 1;
      }
      pos = gt + 1;
    } else {
      pos = lt + 1;
    }
  }

  return -1;
}

function getXmlAttr(tag: string, attrName: string): string | undefined {
  const escaped = attrName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`);
  const m = tag.match(re);
  if (!m) return undefined;
  return decodeXmlEntities(m[1] ?? m[2] ?? '');
}

function normalizeWhitespace(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function truncateOfficeText(
  text: string,
  maxChars: number = MAX_OFFICE_EXTRACTED_CHARS
): string {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, maxChars);
  const lastBreak = slice.lastIndexOf('\n');
  const cut = lastBreak > maxChars * 0.85 ? slice.slice(0, lastBreak) : slice;
  return `${cut.trimEnd()}\n\n[已安全截断：文档内容超过 ${maxChars.toLocaleString()} 字符上限]`;
}

function buildPreviewSnippet(text: string, maxLen = 120): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen).trimEnd()}…`;
}

function stripExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim() || '未命名文档';
}

// ============================================================================
// DOCX Parser (`word/document.xml` + optional `word/styles.xml`)
// ============================================================================

function matchHeadingLevelFromStyleName(raw: string): number | null {
  const val = raw.trim();
  if (!val) return null;

  const enMatch = val.match(/^heading\s*([1-4])$/i);
  if (enMatch) return Number(enMatch[1]);

  const zhMatch = val.match(/^标题\s*([1-4])$/);
  if (zhMatch) return Number(zhMatch[1]);

  if (/^(?:title|主标题|文档标题)$/i.test(val)) return 1;
  if (/^(?:subtitle|副标题)$/i.test(val)) return 2;

  return null;
}

function parseDocxHeadingStyleMap(stylesXml: string | null): Map<string, number> {
  const map = new Map<string, number>();
  if (!stylesXml) return map;

  const styleElements = extractBalancedElements(stripXmlComments(stylesXml), [
    'w:style',
  ]);
  for (const el of styleElements) {
    const styleId = getXmlAttr(el.openTag, 'w:styleId');
    if (!styleId) continue;

    let level: number | null = matchHeadingLevelFromStyleName(styleId);

    const nameMatch = el.innerXml.match(/<w:name\b[^>]*\/?>/);
    if (nameMatch) {
      const nameVal = getXmlAttr(nameMatch[0], 'w:val');
      if (nameVal) {
        const fromName = matchHeadingLevelFromStyleName(nameVal);
        if (fromName !== null) level = fromName;
      }
    }

    const outlineMatch = el.innerXml.match(/<w:outlineLvl\b[^>]*\/?>/);
    if (outlineMatch) {
      const outlineVal = getXmlAttr(outlineMatch[0], 'w:val');
      if (outlineVal !== undefined && /^[0-3]$/.test(outlineVal.trim())) {
        level = Number(outlineVal.trim()) + 1;
      }
    }

    if (level !== null) {
      map.set(styleId, level);
      map.set(styleId.toLowerCase(), level);
    }
  }

  return map;
}

interface DocxExtractedBlock {
  kind: 'heading' | 'paragraph' | 'table';
  headingLevel?: number;
  text: string;
  hasPageBreakBefore?: boolean;
}

function parseDocxParagraph(
  pInnerXml: string,
  styleHeadingMap: Map<string, number>
): { text: string; headingLevel: number | null; hasPageBreak: boolean } {
  let headingLevel: number | null = null;
  let hasPageBreak =
    /<w:lastRenderedPageBreak\b/.test(pInnerXml) ||
    /<w:br\b[^>]*w:type\s*=\s*(?:"page"|'page')/.test(pInnerXml) ||
    /<w:pageBreakBefore\b/.test(pInnerXml);

  // Extract <w:pPr> for heading detection
  const pPrList = extractBalancedElements(pInnerXml, ['w:pPr']);
  if (pPrList.length > 0) {
    const pPrInner = pPrList[0].innerXml;
    const pStyleMatch = pPrInner.match(/<w:pStyle\b[^>]*\/?>/);
    if (pStyleMatch) {
      const styleVal = getXmlAttr(pStyleMatch[0], 'w:val');
      if (styleVal) {
        headingLevel =
          styleHeadingMap.get(styleVal) ??
          styleHeadingMap.get(styleVal.toLowerCase()) ??
          matchHeadingLevelFromStyleName(styleVal);
      }
    }
    const outlineMatch = pPrInner.match(/<w:outlineLvl\b[^>]*\/?>/);
    if (outlineMatch) {
      const outlineVal = getXmlAttr(outlineMatch[0], 'w:val');
      if (outlineVal !== undefined && /^[0-3]$/.test(outlineVal.trim())) {
        headingLevel = Number(outlineVal.trim()) + 1;
      }
    }
  }

  // Strip deleted tracked changes, paragraph properties, and field codes before reading text
  const cleanedXml = pInnerXml
    .replace(/<w:pPr\b[\s\S]*?<\/w:pPr>/g, '')
    .replace(/<w:del\b[\s\S]*?<\/w:del>/g, '')
    .replace(/<w:instrText\b[\s\S]*?<\/w:instrText>/g, '');

  const parts: string[] = [];
  const tokenRe =
    /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab(?:\s[^>]*)?\/>|<w:br(?:\s[^>]*)?\/>|<w:cr(?:\s[^>]*)?\/>|<w:noBreakHyphen(?:\s[^>]*)?\/>/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(cleanedXml)) !== null) {
    if (match[1] !== undefined) {
      parts.push(decodeXmlEntities(match[1]));
    } else if (match[0].startsWith('<w:tab')) {
      parts.push(' ');
    } else if (match[0].startsWith('<w:noBreakHyphen')) {
      parts.push('-');
    } else {
      // <w:br/> or <w:cr/>
      if (/w:type\s*=\s*(?:"page"|'page')/.test(match[0])) {
        hasPageBreak = true;
      } else {
        parts.push('\n');
      }
    }
  }

  const text = parts
    .join('')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .trim();

  return { text, headingLevel, hasPageBreak };
}

function parseDocxTable(
  tblInnerXml: string,
  styleHeadingMap: Map<string, number>
): string[] {
  const rows: string[] = [];
  const trElements = extractBalancedElements(tblInnerXml, ['w:tr']);

  for (const tr of trElements) {
    const tcElements = extractBalancedElements(tr.innerXml, ['w:tc']);
    const cells: string[] = [];

    for (const tc of tcElements) {
      const cellParagraphs = extractBalancedElements(tc.innerXml, ['w:p'], [
        'w:del',
      ]);
      const cellParts: string[] = [];
      for (const p of cellParagraphs) {
        const { text } = parseDocxParagraph(p.innerXml, styleHeadingMap);
        if (text) {
          cellParts.push(text.replace(/\n+/g, ' '));
        }
      }
      cells.push(cellParts.join(' ').trim());
    }

    if (cells.some((c) => c.length > 0)) {
      rows.push(cells.join(' | '));
    }
  }

  return rows;
}

const FALLBACK_DOCX_CHAPTER_RE =
  /^(?:第[一二三四五六七八九十百零\d]+[章讲节篇单元部分模块][\s:：、.\-—]*.*|(?:Chapter|Unit|Section|Part|Module|Lecture)\s+[IVX\d]+(?:[\s:：.\-—]+.+)?|[一二三四五六七八九十]+[、.．]\s*\S.+)$/i;

function buildDocxChapterSections(
  blocks: DocxExtractedBlock[],
  fileName: string,
  estimatedPages: number
): DocumentChapterSection[] {
  if (blocks.length === 0) return [];

  const sliceByPredicate = (
    isHeading: (b: DocxExtractedBlock) => boolean
  ): DocumentChapterSection[] => {
    const rawSections: Array<{
      title: string;
      startOffset: number;
      endOffset: number;
      parts: string[];
    }> = [];

    let offset = 0;
    let current: {
      title: string;
      startOffset: number;
      endOffset: number;
      parts: string[];
    } | null = null;

    for (const block of blocks) {
      const rendered =
        block.kind === 'heading' && block.headingLevel
          ? `${'#'.repeat(block.headingLevel)} ${block.text}`
          : block.text;
      const blockLen = rendered.length + 2;

      if (isHeading(block)) {
        if (current) rawSections.push(current);
        current = {
          title: block.text.replace(/^#{1,6}\s+/, '').trim().slice(0, 72),
          startOffset: offset,
          endOffset: offset + blockLen,
          parts: [rendered],
        };
      } else {
        if (!current) {
          current = {
            title: '前言 / 导览',
            startOffset: offset,
            endOffset: offset + blockLen,
            parts: [rendered],
          };
        } else {
          current.parts.push(rendered);
          current.endOffset = offset + blockLen;
        }
      }
      offset += blockLen;
    }

    if (current) rawSections.push(current);

    return rawSections
      .map((sec, idx) => {
        const text = normalizeWhitespace(sec.parts.join('\n\n'));
        if (!text) return null;
        const startPage = Math.max(
          1,
          Math.min(
            estimatedPages,
            Math.floor(sec.startOffset / CHARS_PER_ESTIMATED_PAGE) + 1
          )
        );
        const endPage = Math.max(
          startPage,
          Math.min(
            estimatedPages,
            Math.floor(
              Math.max(sec.startOffset, sec.endOffset - 1) /
                CHARS_PER_ESTIMATED_PAGE
            ) + 1
          )
        );
        return {
          id: `sec-${idx + 1}`,
          title: sec.title,
          startPage,
          endPage,
          charCount: text.length,
          preview: buildPreviewSnippet(text),
          text,
        };
      })
      .filter((s): s is DocumentChapterSection => s !== null);
  };

  // Prefer Word Heading1-2 first, then Heading1-4, then regex-matched headings
  const primaryWordHeadings = blocks.filter(
    (b) => b.kind === 'heading' && (b.headingLevel ?? 9) <= 2
  );
  if (primaryWordHeadings.length >= 2) {
    return sliceByPredicate(
      (b) => b.kind === 'heading' && (b.headingLevel ?? 9) <= 2
    ).slice(0, MAX_DETECTED_CHAPTERS);
  }

  const anyWordHeadings = blocks.filter((b) => b.kind === 'heading');
  if (anyWordHeadings.length >= 1) {
    return sliceByPredicate((b) => b.kind === 'heading').slice(
      0,
      MAX_DETECTED_CHAPTERS
    );
  }

  const regexSections = sliceByPredicate(
    (b) =>
      b.kind === 'paragraph' &&
      b.text.length >= 2 &&
      b.text.length <= 72 &&
      FALLBACK_DOCX_CHAPTER_RE.test(b.text)
  );
  if (regexSections.length > 1) {
    return regexSections.slice(0, MAX_DETECTED_CHAPTERS);
  }

  const fullText = normalizeWhitespace(blocks.map((b) => b.text).join('\n\n'));
  return [
    {
      id: 'sec-1',
      title: stripExtension(fileName),
      startPage: 1,
      endPage: Math.max(1, estimatedPages),
      charCount: fullText.length,
      preview: buildPreviewSnippet(fullText),
      text: fullText,
    },
  ];
}

/**
 * Pure offline `.docx` parser (headings, paragraphs, tables, XML entities, smart chapter slicing).
 */
export async function parseDocxArrayBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string
): Promise<ParsedDocumentResult> {
  const entries = readHardenedZipEntries(buffer, fileName);
  const documentEntry = entries.get('word/document.xml');

  if (!documentEntry) {
    if (
      Array.from(entries.keys()).some((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    ) {
      throw new Error(
        `「${fileName}」看起来是 PowerPoint (.pptx) 课件而非 Word (.docx) 文档，请检查文件扩展名。`
      );
    }
    throw new Error(
      `「${fileName}」缺少 Word 正文文件（word/document.xml），可能不是标准 .docx 文档。`
    );
  }

  const budget: InflateBudget = {
    usedBytes: 0,
    maxBytes: MAX_OFFICE_INFLATED_XML_BYTES,
  };

  const stylesEntry = entries.get('word/styles.xml');
  const stylesXml = stylesEntry
    ? await readZipEntryText(stylesEntry, budget, fileName)
    : null;
  const styleHeadingMap = parseDocxHeadingStyleMap(stylesXml);

  const documentXml = stripXmlComments(
    await readZipEntryText(documentEntry, budget, fileName)
  );

  const bodyElements = extractBalancedElements(documentXml, ['w:body']);
  const bodyXml =
    bodyElements.length > 0 ? bodyElements[0].innerXml : documentXml;

  // Extract top-level blocks in document order (paragraphs, tables, and content-control wrappers)
  const rawNodes = extractBalancedElements(
    bodyXml,
    ['w:p', 'w:tbl', 'w:sdt'],
    ['w:del']
  );

  const blocks: DocxExtractedBlock[] = [];
  let explicitPageBreaks = 0;

  const consumeNode = (node: { tag: string; innerXml: string }): void => {
    if (node.tag === 'w:sdt') {
      const contentNodes = extractBalancedElements(node.innerXml, [
        'w:sdtContent',
      ]);
      for (const cn of contentNodes) {
        const innerBlocks = extractBalancedElements(
          cn.innerXml,
          ['w:p', 'w:tbl', 'w:sdt'],
          ['w:del']
        );
        for (const inner of innerBlocks) {
          consumeNode(inner);
        }
      }
      return;
    }

    if (node.tag === 'w:p') {
      const { text, headingLevel, hasPageBreak } = parseDocxParagraph(
        node.innerXml,
        styleHeadingMap
      );
      if (hasPageBreak) explicitPageBreaks += 1;
      if (!text) return;
      if (headingLevel !== null) {
        blocks.push({
          kind: 'heading',
          headingLevel,
          text,
          hasPageBreakBefore: hasPageBreak,
        });
      } else {
        blocks.push({
          kind: 'paragraph',
          text,
          hasPageBreakBefore: hasPageBreak,
        });
      }
      return;
    }

    if (node.tag === 'w:tbl') {
      const rows = parseDocxTable(node.innerXml, styleHeadingMap);
      if (rows.length > 0) {
        blocks.push({
          kind: 'table',
          text: rows.join('\n'),
        });
      }
    }
  };

  for (const node of rawNodes) {
    consumeNode(node);
  }

  const formattedText = normalizeWhitespace(
    blocks
      .map((block) =>
        block.kind === 'heading' && block.headingLevel
          ? `${'#'.repeat(block.headingLevel)} ${block.text}`
          : block.text
      )
      .join('\n\n')
  );

  const extractedText = truncateOfficeText(
    formattedText,
    MAX_OFFICE_EXTRACTED_CHARS
  );
  const estimatedPages = Math.max(
    1,
    explicitPageBreaks > 0 ? explicitPageBreaks + 1 : 1,
    Math.ceil(extractedText.length / CHARS_PER_ESTIMATED_PAGE)
  );

  const chapterSections = buildDocxChapterSections(
    blocks,
    fileName,
    estimatedPages
  );
  const detectedChapters = chapterSections.map((sec) => sec.title);

  return {
    fileName,
    fileType: 'docx',
    pageCount: estimatedPages,
    charCount: extractedText.length,
    detectedChapters,
    extractedText,
    chapterSections,
  };
}

// ============================================================================
// PPTX Parser (`ppt/slides/slideN.xml` + Speaker Notes + `[课件名 · Slide N]`)
// ============================================================================

const SKIP_PPTX_PLACEHOLDER_TYPES = new Set([
  'sldnum',
  'ftr',
  'dt',
  'hdr',
  'sldimg',
]);

function extractDrawingParagraphs(xmlFragment: string): string[] {
  const paragraphs = extractBalancedElements(xmlFragment, ['a:p']);
  const out: string[] = [];

  for (const p of paragraphs) {
    const parts: string[] = [];
    const tokenRe =
      /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|<a:br(?:\s[^>]*)?\/>|<a:tab(?:\s[^>]*)?\/>/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRe.exec(p.innerXml)) !== null) {
      if (m[1] !== undefined) {
        parts.push(decodeXmlEntities(m[1]));
      } else if (m[0].startsWith('<a:tab')) {
        parts.push(' ');
      } else {
        parts.push('\n');
      }
    }

    const line = parts
      .join('')
      .replace(/\u00A0/g, ' ')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/[ \t]*\n[ \t]*/g, '\n')
      .trim();
    if (line) {
      out.push(line);
    }
  }

  return out;
}

function extractPptxTableRows(tblInnerXml: string): string[] {
  const rows: string[] = [];
  const trs = extractBalancedElements(tblInnerXml, ['a:tr']);
  for (const tr of trs) {
    const tcs = extractBalancedElements(tr.innerXml, ['a:tc']);
    const cells = tcs.map((tc) =>
      extractDrawingParagraphs(tc.innerXml)
        .map((line) => line.replace(/\n+/g, ' '))
        .join(' ')
        .trim()
    );
    if (cells.some((c) => c.length > 0)) {
      rows.push(cells.join(' | '));
    }
  }
  return rows;
}

function parsePptxSlideXml(slideXml: string): {
  title: string;
  bullets: string[];
} {
  const cleaned = stripXmlComments(slideXml);
  const titleLines: string[] = [];
  const bodyLines: string[] = [];

  const spTrees = extractBalancedElements(cleaned, ['p:spTree']);
  const rootXml = spTrees.length > 0 ? spTrees[0].innerXml : cleaned;

  const visitContainer = (xml: string): void => {
    const nodes = extractBalancedElements(xml, [
      'p:sp',
      'p:graphicFrame',
      'p:grpSp',
    ]);

    for (const node of nodes) {
      if (node.tag === 'p:grpSp') {
        visitContainer(node.innerXml);
        continue;
      }

      if (node.tag === 'p:graphicFrame') {
        const tables = extractBalancedElements(node.innerXml, ['a:tbl']);
        for (const tbl of tables) {
          bodyLines.push(...extractPptxTableRows(tbl.innerXml));
        }
        continue;
      }

      // <p:sp>
      const phMatch = node.innerXml.match(/<p:ph\b[^>]*\/?>/);
      const phType = phMatch
        ? (getXmlAttr(phMatch[0], 'type') || '').toLowerCase()
        : '';

      if (phType && SKIP_PPTX_PLACEHOLDER_TYPES.has(phType)) {
        continue;
      }

      const txBodies = extractBalancedElements(node.innerXml, ['p:txBody']);
      const txXml = txBodies.length > 0 ? txBodies[0].innerXml : node.innerXml;
      const paragraphs = extractDrawingParagraphs(txXml);
      if (paragraphs.length === 0) continue;

      if (phType === 'title' || phType === 'ctrtitle') {
        titleLines.push(...paragraphs);
      } else {
        bodyLines.push(...paragraphs);
      }
    }
  };

  visitContainer(rootXml);

  let title = titleLines.join(' ').replace(/\s+/g, ' ').trim();
  const bullets = [...bodyLines];

  if (!title && bullets.length > 0) {
    title = bullets.shift()!.replace(/\s+/g, ' ').trim();
  }

  return { title, bullets };
}

function parsePptxNotesXml(notesXml: string, slideNumber: number): string {
  const cleaned = stripXmlComments(notesXml);
  const shapes = extractBalancedElements(cleaned, ['p:sp']);
  const notesParts: string[] = [];

  for (const sp of shapes) {
    const phMatch = sp.innerXml.match(/<p:ph\b[^>]*\/?>/);
    const phType = phMatch
      ? (getXmlAttr(phMatch[0], 'type') || '').toLowerCase()
      : '';

    if (phType && SKIP_PPTX_PLACEHOLDER_TYPES.has(phType)) {
      continue;
    }

    const txBodies = extractBalancedElements(sp.innerXml, ['p:txBody']);
    const txXml = txBodies.length > 0 ? txBodies[0].innerXml : sp.innerXml;
    const paragraphs = extractDrawingParagraphs(txXml);

    for (const para of paragraphs) {
      // Skip stray lone slide-number tokens in notes footer
      if (!phType && para.trim() === String(slideNumber)) continue;
      notesParts.push(para);
    }
  }

  return normalizeWhitespace(notesParts.join('\n'));
}

function resolveSlideNotesPath(
  slideNumber: number,
  relsXml: string | null,
  entries: Map<string, ZipArchiveEntry>
): string | null {
  if (relsXml) {
    const relRe = /<Relationship\b[^>]*\/?>/gi;
    let m: RegExpExecArray | null;
    while ((m = relRe.exec(relsXml)) !== null) {
      const relTag = m[0];
      const relType = (getXmlAttr(relTag, 'Type') || '').toLowerCase();
      if (!relType.includes('notesslide')) continue;

      const rawTarget = (getXmlAttr(relTag, 'Target') || '').trim();
      if (!rawTarget) continue;

      const normalizedTarget = rawTarget.replace(/\\/g, '/');
      let resolved: string;
      if (normalizedTarget.startsWith('/')) {
        resolved = normalizedTarget.replace(/^\/+/, '');
      } else {
        // Resolve relative to `ppt/slides/`
        const baseParts = ['ppt', 'slides'];
        for (const seg of normalizedTarget.split('/')) {
          if (!seg || seg === '.') continue;
          if (seg === '..') {
            if (baseParts.length === 0) {
              resolved = '';
              break;
            }
            baseParts.pop();
          } else {
            baseParts.push(seg);
          }
        }
        resolved = baseParts.join('/');
      }

      if (resolved && entries.has(resolved.toLowerCase())) {
        return resolved.toLowerCase();
      }
    }
  }

  const fallbackKey = `ppt/notesslides/notesslide${slideNumber}.xml`;
  return entries.has(fallbackKey) ? fallbackKey : null;
}

/**
 * Pure offline `.pptx` parser:
 * natural slide sorting, titles + body bullets + tables + speaker notes + `[课件名 · Slide N]` citations.
 */
export async function parsePptxArrayBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName: string
): Promise<ParsedDocumentResult> {
  const entries = readHardenedZipEntries(buffer, fileName);
  const slideEntries: Array<{ slideNumber: number; entry: ZipArchiveEntry }> = [];

  for (const [lowerPath, entry] of entries.entries()) {
    const m = lowerPath.match(/^ppt\/slides\/slide(\d+)\.xml$/);
    if (!m) continue;
    const slideNumber = Number(m[1]);
    if (Number.isInteger(slideNumber) && slideNumber > 0) {
      slideEntries.push({ slideNumber, entry });
    }
  }

  if (slideEntries.length === 0) {
    if (entries.has('word/document.xml')) {
      throw new Error(
        `「${fileName}」看起来是 Word (.docx) 文档而非 PowerPoint (.pptx) 课件，请检查文件扩展名。`
      );
    }
    throw new Error(
      `「${fileName}」中未找到幻灯片正文（ppt/slides/slide*.xml），可能不是标准 .pptx 课件文件。`
    );
  }

  // Sort slides in natural ascending numerical order (1, 2, ..., 10, 11)
  slideEntries.sort((a, b) => a.slideNumber - b.slideNumber);

  const budget: InflateBudget = {
    usedBytes: 0,
    maxBytes: MAX_OFFICE_INFLATED_XML_BYTES,
  };

  const baseName = stripExtension(fileName);
  const slideCitations: SlideCitationInfo[] = [];
  const slideRecords: Array<{
    slideNumber: number;
    title: string;
    citationLabel: string;
    blockText: string;
  }> = [];

  for (const { slideNumber, entry } of slideEntries) {
    const slideXml = await readZipEntryText(entry, budget, fileName);
    const { title, bullets } = parsePptxSlideXml(slideXml);

    const relsKey = `ppt/slides/_rels/slide${slideNumber}.xml.rels`;
    const relsEntry = entries.get(relsKey);
    const relsXml = relsEntry
      ? await readZipEntryText(relsEntry, budget, fileName)
      : null;

    const notesKey = resolveSlideNotesPath(slideNumber, relsXml, entries);
    const notesEntry = notesKey ? entries.get(notesKey) : undefined;
    const notesXml = notesEntry
      ? await readZipEntryText(notesEntry, budget, fileName)
      : null;
    const notesText = notesXml ? parsePptxNotesXml(notesXml, slideNumber) : '';

    const citationLabel = `[${baseName} · Slide ${slideNumber}]`;
    const headerLine = title ? `${citationLabel} ${title}` : citationLabel;

    const lines: string[] = [headerLine];
    for (const bullet of bullets) {
      lines.push(bullet.includes(' | ') ? bullet : `- ${bullet}`);
    }
    if (notesText) {
      lines.push(`讲师备注：${notesText}`);
    }

    const blockText = normalizeWhitespace(lines.join('\n'));
    slideCitations.push({
      slideNumber,
      label: citationLabel,
      title: title || `Slide ${slideNumber}`,
      hasNotes: notesText.length > 0,
    });
    slideRecords.push({
      slideNumber,
      title: title || `Slide ${slideNumber}`,
      citationLabel,
      blockText,
    });
  }

  const extractedText = truncateOfficeText(
    normalizeWhitespace(slideRecords.map((s) => s.blockText).join('\n\n')),
    MAX_OFFICE_EXTRACTED_CHARS
  );

  // Build chapterSections: per-slide for normal decks (<= 36 slides), grouped chunks for massive decks
  const chapterSections: DocumentChapterSection[] = [];
  if (slideRecords.length <= 36) {
    for (let i = 0; i < slideRecords.length; i += 1) {
      const rec = slideRecords[i];
      const secTitle =
        rec.title === `Slide ${rec.slideNumber}`
          ? `${rec.citationLabel}`
          : `${rec.citationLabel} ${rec.title}`;
      chapterSections.push({
        id: `sec-${i + 1}`,
        title: secTitle.slice(0, 76),
        startPage: rec.slideNumber,
        endPage: rec.slideNumber,
        charCount: rec.blockText.length,
        preview: buildPreviewSnippet(rec.blockText),
        text: rec.blockText,
      });
    }
  } else {
    const groupSize = Math.ceil(slideRecords.length / MAX_DETECTED_CHAPTERS);
    for (let i = 0; i < slideRecords.length; i += groupSize) {
      const slice = slideRecords.slice(i, i + groupSize);
      const first = slice[0];
      const last = slice[slice.length - 1];
      const text = normalizeWhitespace(slice.map((s) => s.blockText).join('\n\n'));
      const span =
        first.slideNumber === last.slideNumber
          ? `Slide ${first.slideNumber}`
          : `Slide ${first.slideNumber}–${last.slideNumber}`;
      chapterSections.push({
        id: `sec-${chapterSections.length + 1}`,
        title: `[${baseName} · ${span}] ${first.title}`.slice(0, 76),
        startPage: first.slideNumber,
        endPage: last.slideNumber,
        charCount: text.length,
        preview: buildPreviewSnippet(text),
        text,
      });
    }
  }

  const detectedChapters = chapterSections
    .slice(0, MAX_DETECTED_CHAPTERS)
    .map((sec) => sec.title);

  return {
    fileName,
    fileType: 'pptx',
    pageCount: slideRecords.length,
    charCount: extractedText.length,
    detectedChapters,
    extractedText,
    chapterSections,
    slideCitations,
  };
}
