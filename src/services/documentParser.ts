import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api';
import type { ParsedDocumentResult } from '../types';

export const MAX_PDF_PAGES = 60;
export const MAX_EXTRACTED_CHARS = 80_000;
const MAX_DETECTED_CHAPTERS = 40;

let workerInitialized = false;

function ensurePdfWorkerConfigured(): void {
  if (workerInitialized) return;
  if (typeof pdfWorkerUrl === 'string' && pdfWorkerUrl.length > 0) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  }
  workerInitialized = true;
}

function isTextItem(item: TextItem | TextMarkedContent): item is TextItem {
  return typeof (item as TextItem).str === 'string';
}

function normalizeText(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function truncateText(text: string, maxChars: number = MAX_EXTRACTED_CHARS): string {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, maxChars);
  const lastBreak = slice.lastIndexOf('\n');
  const cut = lastBreak > maxChars * 0.85 ? slice.slice(0, lastBreak) : slice;
  return `${cut.trimEnd()}\n\n[已安全截断：文档内容超过 ${maxChars.toLocaleString()} 字符上限]`;
}

function joinSegment(left: string, right: string): string {
  if (!left) return right;
  if (!right) return left;
  if (/\s$/.test(left) || /^\s/.test(right)) {
    return `${left}${right}`;
  }
  const leftLast = left[left.length - 1];
  const rightFirst = right[0];
  const isCjkLeft = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(leftLast);
  const isCjkRight = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(rightFirst);
  if (isCjkLeft && isCjkRight) {
    return `${left}${right}`;
  }
  if (/[(\[{（【「《“‘/-]$/.test(left) || /^[)\]}）】」》”’.,;:!?，。；：！？、]/.test(right)) {
    return `${left}${right}`;
  }
  return `${left} ${right}`;
}

function reconstructPageText(items: Array<TextItem | TextMarkedContent>): string {
  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;
  let lastHeight = 12;

  for (const rawItem of items) {
    if (!isTextItem(rawItem)) continue;
    const text = rawItem.str.replace(/\u00A0/g, ' ');
    const transform = Array.isArray(rawItem.transform) ? rawItem.transform : [];
    const currentY: number | null =
      typeof transform[5] === 'number' ? transform[5] : lastY;
    const currentHeight: number =
      typeof rawItem.height === 'number' && rawItem.height > 0 ? rawItem.height : lastHeight;

    const jumpedLine =
      lastY !== null &&
      currentY !== null &&
      Math.abs(currentY - lastY) > Math.max(4, Math.min(lastHeight, currentHeight) * 0.65);

    if (jumpedLine && currentLine.trim().length > 0) {
      lines.push(currentLine.trim());
      currentLine = '';
    }

    if (text.trim().length > 0) {
      currentLine = joinSegment(currentLine, text.trim());
    } else if (text.length > 0 && currentLine.length > 0 && !currentLine.endsWith(' ')) {
      currentLine += ' ';
    }

    if (rawItem.hasEOL) {
      if (currentLine.trim().length > 0) {
        lines.push(currentLine.trim());
        currentLine = '';
      }
      lastY = null;
    } else if (currentY !== null) {
      lastY = currentY;
      lastHeight = currentHeight;
    }
  }

  if (currentLine.trim().length > 0) {
    lines.push(currentLine.trim());
  }

  return lines.join('\n');
}

function cleanHeadingCandidate(raw: string): string {
  return raw
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[-*•·]+\s+/, '')
    .replace(/\s*[.·…]{3,}\s*\d+\s*$/, '')
    .replace(/\s+\d{1,4}\s*$/, (match) => {
      // Strip trailing TOC page numbers while keeping expressions like "Math 2"
      return match.trim().length >= 2 || /\s{2,}/.test(match) ? '' : match;
    })
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Extract structured chapter/section headings from Chinese or English syllabi,
 * Markdown outlines, and textbook TOCs.
 */
export function detectChapters(text: string): string[] {
  const lines = normalizeText(text).split('\n');
  const seen = new Set<string>();
  const detected: string[] = [];

  const headingPatterns: RegExp[] = [
    /^#{1,4}\s+.+/,
    /^第[一二三四五六七八九十百零\d]+[章讲节篇单元部分模块][\s:：、.\-—]*.*/,
    /^[一二三四五六七八九十]+[、.．]\s*\S.+/,
    /^（[一二三四五六七八九十]+）\s*\S.+/,
    /^\([一二三四五六七八九十]+\)\s*\S.+/,
    /^(?:Chapter|Unit|Section|Part|Module|Lecture)\s+[IVX\d]+(?:[\s:：.\-—]+.+)?$/i,
    /^\d+\.\d+(?:\.\d+)?[\s、.．]+[^\d\s].+/,
    /^\d{1,2}[、.．]\s*[\u4e00-\u9fffA-Za-z].+/,
  ];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.length < 2 || line.length > 96) continue;
    if (/^---\s*第\s*\d+\s*页\s*---$/.test(line)) continue;
    if (/^\d+$/.test(line)) continue;

    const matched = headingPatterns.some((pattern) => pattern.test(line));
    if (!matched) continue;

    const cleaned = cleanHeadingCandidate(line);
    if (cleaned.length < 2 || cleaned.length > 72) continue;

    // Exclude full prose sentences that happen to start with a number
    if (/[。！？?!]$/.test(cleaned) && cleaned.length > 36) continue;

    const dedupeKey = cleaned.toLowerCase().replace(/\s+/g, '');
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    detected.push(cleaned);

    if (detected.length >= MAX_DETECTED_CHAPTERS) break;
  }

  return detected;
}

function inferFileType(file: File): 'pdf' | 'md' | 'txt' {
  const lowerName = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();

  if (lowerName.endsWith('.pdf') || mime === 'application/pdf') {
    return 'pdf';
  }
  if (
    lowerName.endsWith('.md') ||
    lowerName.endsWith('.markdown') ||
    mime === 'text/markdown' ||
    mime === 'text/x-markdown'
  ) {
    return 'md';
  }
  if (lowerName.endsWith('.txt') || mime === 'text/plain' || mime === '') {
    return 'txt';
  }

  throw new Error(
    `暂不支持解析文件「${file.name}」，请上传 .pdf、.md、.markdown 或 .txt 格式的考纲/讲义文档。`
  );
}

async function parsePdfFile(file: File): Promise<ParsedDocumentResult> {
  ensurePdfWorkerConfigured();

  const arrayBuffer = await file.arrayBuffer();
  if (arrayBuffer.byteLength === 0) {
    throw new Error(`PDF 文件「${file.name}」为空，无法提取正文。`);
  }

  const data = new Uint8Array(arrayBuffer);
  const loadingTask = pdfjsLib.getDocument({
    data,
    useWorkerFetch: false,
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: false,
    verbosity: pdfjsLib.VerbosityLevel.ERRORS,
  });

  let pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;
  try {
    pdfDoc = await loadingTask.promise;
    const totalPages = pdfDoc.numPages;
    const pagesToRead = Math.min(totalPages, MAX_PDF_PAGES);
    const pageChunks: string[] = [];
    let accumulatedChars = 0;

    for (let pageNumber = 1; pageNumber <= pagesToRead; pageNumber += 1) {
      const page = await pdfDoc.getPage(pageNumber);
      try {
        const textContent = await page.getTextContent();
        const pageText = normalizeText(reconstructPageText(textContent.items));
        if (pageText.length > 0) {
          const formattedChunk = `--- 第 ${pageNumber} 页 ---\n${pageText}`;
          pageChunks.push(formattedChunk);
          accumulatedChars += formattedChunk.length;
        }
      } finally {
        page.cleanup();
      }

      if (accumulatedChars >= MAX_EXTRACTED_CHARS) {
        break;
      }
    }

    let combinedText = pageChunks.join('\n\n');
    if (totalPages > MAX_PDF_PAGES && accumulatedChars < MAX_EXTRACTED_CHARS) {
      combinedText += `\n\n[提示：原 PDF 共 ${totalPages} 页，已安全提取前 ${MAX_PDF_PAGES} 页核心内容]`;
    }

    const extractedText = truncateText(normalizeText(combinedText), MAX_EXTRACTED_CHARS);
    const detectedChapters = detectChapters(extractedText);

    return {
      fileName: file.name,
      fileType: 'pdf',
      pageCount: totalPages,
      charCount: extractedText.length,
      detectedChapters,
      extractedText,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/password/i.test(message)) {
      throw new Error(`PDF 文件「${file.name}」受密码保护，请先解除加密后再上传。`);
    }
    throw new Error(`本地解析 PDF「${file.name}」失败：${message}`);
  } finally {
    if (pdfDoc) {
      await pdfDoc.cleanup(false).catch(() => {});
    }
    await loadingTask.destroy().catch(() => {});
  }
}

/**
 * Parse a pasted plain-text or Markdown syllabus string into a structured ParsedDocumentResult.
 */
export function parsePlainTextSyllabus(
  text: string,
  fileName: string = '粘贴考纲文本.txt'
): ParsedDocumentResult {
  const lowerName = fileName.toLowerCase();
  const fileType: 'md' | 'txt' =
    lowerName.endsWith('.md') || lowerName.endsWith('.markdown') || /^#{1,4}\s+/m.test(text)
      ? 'md'
      : 'txt';

  const normalized = normalizeText(text);
  const extractedText = truncateText(normalized, MAX_EXTRACTED_CHARS);
  const detectedChapters = detectChapters(extractedText);
  const estimatedPages = Math.max(1, Math.ceil(extractedText.length / 1800));

  return {
    fileName,
    fileType,
    pageCount: estimatedPages,
    charCount: extractedText.length,
    detectedChapters,
    extractedText,
  };
}

/**
 * Local-first document parser supporting `.pdf`, `.md`, `.markdown`, and `.txt`
 * for both Vite browser dev/web builds and Electron `file://` desktop builds.
 */
export async function parseUploadedDocument(file: File): Promise<ParsedDocumentResult> {
  const fileType = inferFileType(file);

  if (fileType === 'pdf') {
    return parsePdfFile(file);
  }

  const rawText = await file.text();
  const normalized = normalizeText(rawText);
  const extractedText = truncateText(normalized, MAX_EXTRACTED_CHARS);
  const detectedChapters = detectChapters(extractedText);
  const estimatedPages = Math.max(1, Math.ceil(extractedText.length / 1800));

  return {
    fileName: file.name,
    fileType,
    pageCount: estimatedPages,
    charCount: extractedText.length,
    detectedChapters,
    extractedText,
  };
}
