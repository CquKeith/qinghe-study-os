import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api';
import type { DocumentChapterSection, ParsedDocumentResult } from '../types';

export const MAX_PDF_PAGES = 120;
export const MAX_EXTRACTED_CHARS = 160_000;
const MAX_DETECTED_CHAPTERS = 48;
const FALLBACK_PAGE_CHUNK_SIZE = 8;
const CHARS_PER_ESTIMATED_PAGE = 1800;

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

const PRIMARY_HEADING_PATTERNS: RegExp[] = [
  /^#{1,3}\s+.+/,
  /^第[一二三四五六七八九十百零\d]+[章讲节篇单元部分模块][\s:：、.\-—]*.*/,
  /^(?:Chapter|Unit|Section|Part|Module|Lecture)\s+[IVX\d]+(?:[\s:：.\-—]+.+)?$/i,
  /^[一二三四五六七八九十]+[、.．]\s*\S.+/,
];

const SECONDARY_HEADING_PATTERNS: RegExp[] = [
  /^#{4}\s+.+/,
  /^（[一二三四五六七八九十]+）\s*\S.+/,
  /^\([一二三四五六七八九十]+\)\s*\S.+/,
  /^\d+\.\d+(?:\.\d+)?[\s、.．]+[^\d\s].+/,
  /^\d{1,2}[、.．]\s*[\u4e00-\u9fffA-Za-z].+/,
];

function isTocLeaderLine(line: string): boolean {
  return /[.·…]{3,}\s*\d+\s*$/.test(line);
}

function matchSectionHeading(
  rawLine: string,
  includeSecondary: boolean
): string | null {
  const line = rawLine.trim();
  if (line.length < 2 || line.length > 96) return null;
  if (/^---\s*第\s*\d+\s*页\s*---$/.test(line)) return null;
  if (/^\d+$/.test(line)) return null;
  if (isTocLeaderLine(line)) return null;

  const patterns = includeSecondary
    ? [...PRIMARY_HEADING_PATTERNS, ...SECONDARY_HEADING_PATTERNS]
    : PRIMARY_HEADING_PATTERNS;
  if (!patterns.some((p) => p.test(line))) return null;

  const cleaned = cleanHeadingCandidate(line);
  if (cleaned.length < 2 || cleaned.length > 72) return null;
  if (/[。！？?!]$/.test(cleaned) && cleaned.length > 36) return null;
  return cleaned;
}

function buildPreviewSnippet(text: string, maxLen = 120): string {
  const cleaned = text
    .replace(/^---\s*第\s*\d+\s*页\s*---$/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen).trimEnd()}…`;
}

function stripExtensionForTitle(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim() || '全文内容';
}

interface PageEntry {
  pageNumber: number;
  text: string;
}

function buildChunkedSectionsFromPages(
  pages: PageEntry[],
  chunkSize = FALLBACK_PAGE_CHUNK_SIZE
): DocumentChapterSection[] {
  const sections: DocumentChapterSection[] = [];
  if (pages.length === 0) return sections;

  for (let i = 0; i < pages.length; i += chunkSize) {
    const slice = pages.slice(i, i + chunkSize);
    const startPage = slice[0].pageNumber;
    const endPage = slice[slice.length - 1].pageNumber;
    const text = normalizeText(
      slice.map((p) => `--- 第 ${p.pageNumber} 页 ---\n${p.text}`).join('\n\n')
    );
    if (!text) continue;
    const title =
      startPage === endPage ? `第 ${startPage} 页` : `第 ${startPage}–${endPage} 页`;
    sections.push({
      id: `sec-${sections.length + 1}`,
      title,
      startPage,
      endPage,
      charCount: text.length,
      preview: buildPreviewSnippet(text),
      text,
    });
  }

  return sections;
}

function buildChapterSectionsFromPages(
  pages: PageEntry[],
  fileName: string,
  totalPages: number
): DocumentChapterSection[] {
  if (pages.length === 0) {
    return [];
  }

  const attemptSplit = (includeSecondary: boolean): DocumentChapterSection[] => {
    const rawSections: Array<{
      title: string;
      startPage: number;
      endPage: number;
      lines: string[];
      isPreamble?: boolean;
    }> = [];

    let current: {
      title: string;
      startPage: number;
      endPage: number;
      lines: string[];
      isPreamble?: boolean;
    } | null = null;

    for (const page of pages) {
      const pageLines = page.text.split('\n');
      // Detect dense TOC pages (many heading-like lines with tiny average body) so they stay grouped cleanly
      let headingCountOnPage = 0;
      for (const l of pageLines) {
        if (matchSectionHeading(l, includeSecondary)) headingCountOnPage += 1;
      }
      const isDenseTocPage =
        headingCountOnPage >= 6 && page.text.length / Math.max(1, headingCountOnPage) < 85;

      if (isDenseTocPage) {
        if (!current) {
          current = {
            title: '目录与前置导览',
            startPage: page.pageNumber,
            endPage: page.pageNumber,
            lines: [`--- 第 ${page.pageNumber} 页 ---`, ...pageLines],
            isPreamble: true,
          };
        } else {
          current.endPage = page.pageNumber;
          current.lines.push(`--- 第 ${page.pageNumber} 页 ---`, ...pageLines);
        }
        continue;
      }

      if (current) {
        current.lines.push(`--- 第 ${page.pageNumber} 页 ---`);
        current.endPage = page.pageNumber;
      }

      for (const rawLine of pageLines) {
        const heading = matchSectionHeading(rawLine, includeSecondary);
        if (heading) {
          if (current) {
            rawSections.push(current);
          }
          current = {
            title: heading,
            startPage: page.pageNumber,
            endPage: page.pageNumber,
            lines: [rawLine.trim()],
          };
        } else {
          if (!current) {
            current = {
              title: '前言 / 导览',
              startPage: page.pageNumber,
              endPage: page.pageNumber,
              lines: [`--- 第 ${page.pageNumber} 页 ---`, rawLine],
              isPreamble: true,
            };
          } else {
            current.lines.push(rawLine);
            current.endPage = page.pageNumber;
          }
        }
      }
    }

    if (current) {
      rawSections.push(current);
    }

    // Merge tiny stub sections (< 45 chars body) into the following section to avoid noisy empty entries
    const merged: typeof rawSections = [];
    for (let i = 0; i < rawSections.length; i += 1) {
      const item = rawSections[i];
      const textBody = normalizeText(item.lines.join('\n'));
      const nonMarkerBody = textBody.replace(/^---\s*第\s*\d+\s*页\s*---$/gm, '').trim();
      if (nonMarkerBody.length < 45 && i + 1 < rawSections.length) {
        const next = rawSections[i + 1];
        next.startPage = Math.min(item.startPage, next.startPage);
        next.lines = [...item.lines, ...next.lines];
        continue;
      }
      if (nonMarkerBody.length === 0) continue;
      merged.push(item);
    }

    return merged.map((sec, idx) => {
      const text = normalizeText(sec.lines.join('\n'));
      return {
        id: `sec-${idx + 1}`,
        title: sec.title,
        startPage: sec.startPage,
        endPage: sec.endPage,
        charCount: text.length,
        preview: buildPreviewSnippet(text),
        text,
      };
    });
  };

  let sections = attemptSplit(false);
  if (sections.length <= 1) {
    const withSecondary = attemptSplit(true);
    if (withSecondary.length > 1 && withSecondary.length <= MAX_DETECTED_CHAPTERS) {
      sections = withSecondary;
    }
  } else if (sections.length > MAX_DETECTED_CHAPTERS) {
    sections = sections.slice(0, MAX_DETECTED_CHAPTERS);
  }

  // Fallback: multi-page PDF without detectable headings -> clean ~8-page chunks
  if (sections.length <= 1 && pages.length > 1) {
    const chunked = buildChunkedSectionsFromPages(pages, FALLBACK_PAGE_CHUNK_SIZE);
    if (chunked.length > 1) {
      return chunked;
    }
  }

  if (sections.length === 0) {
    const fullText = normalizeText(
      pages.map((p) => `--- 第 ${p.pageNumber} 页 ---\n${p.text}`).join('\n\n')
    );
    return [
      {
        id: 'sec-1',
        title: stripExtensionForTitle(fileName),
        startPage: 1,
        endPage: Math.max(1, totalPages),
        charCount: fullText.length,
        preview: buildPreviewSnippet(fullText),
        text: fullText,
      },
    ];
  }

  return sections;
}

function buildChapterSectionsFromPlainText(
  text: string,
  fileName: string,
  estimatedPages: number
): DocumentChapterSection[] {
  const normalized = normalizeText(text);
  if (!normalized) return [];

  const attemptSplit = (includeSecondary: boolean): DocumentChapterSection[] => {
    const lines = normalized.split('\n');
    const rawSections: Array<{
      title: string;
      startOffset: number;
      endOffset: number;
      lines: string[];
    }> = [];

    let offset = 0;
    let current: {
      title: string;
      startOffset: number;
      endOffset: number;
      lines: string[];
    } | null = null;

    for (const rawLine of lines) {
      const heading = matchSectionHeading(rawLine, includeSecondary);
      const lineLen = rawLine.length + 1;
      if (heading) {
        if (current) {
          rawSections.push(current);
        }
        current = {
          title: heading,
          startOffset: offset,
          endOffset: offset + lineLen,
          lines: [rawLine.trim()],
        };
      } else {
        if (!current) {
          current = {
            title: '前言 / 导览',
            startOffset: offset,
            endOffset: offset + lineLen,
            lines: [rawLine],
          };
        } else {
          current.lines.push(rawLine);
          current.endOffset = offset + lineLen;
        }
      }
      offset += lineLen;
    }
    if (current) rawSections.push(current);

    const merged: typeof rawSections = [];
    for (let i = 0; i < rawSections.length; i += 1) {
      const sec = rawSections[i];
      const secText = normalizeText(sec.lines.join('\n'));
      if (secText.length < 36 && i + 1 < rawSections.length) {
        const next = rawSections[i + 1];
        next.startOffset = sec.startOffset;
        next.lines = [...sec.lines, ...next.lines];
        continue;
      }
      if (!secText) continue;
      merged.push(sec);
    }

    return merged.map((sec, idx) => {
      const secText = normalizeText(sec.lines.join('\n'));
      const startPage = Math.max(
        1,
        Math.min(estimatedPages, Math.floor(sec.startOffset / CHARS_PER_ESTIMATED_PAGE) + 1)
      );
      const endPage = Math.max(
        startPage,
        Math.min(estimatedPages, Math.floor(Math.max(sec.startOffset, sec.endOffset - 1) / CHARS_PER_ESTIMATED_PAGE) + 1)
      );
      return {
        id: `sec-${idx + 1}`,
        title: sec.title,
        startPage,
        endPage,
        charCount: secText.length,
        preview: buildPreviewSnippet(secText),
        text: secText,
      };
    });
  };

  let sections = attemptSplit(false);
  if (sections.length <= 1) {
    const withSecondary = attemptSplit(true);
    if (withSecondary.length > 1 && withSecondary.length <= MAX_DETECTED_CHAPTERS) {
      sections = withSecondary;
    }
  } else if (sections.length > MAX_DETECTED_CHAPTERS) {
    sections = sections.slice(0, MAX_DETECTED_CHAPTERS);
  }

  // Fallback for long headingless plain text / markdown (> 3600 chars)
  if (sections.length <= 1 && normalized.length > CHARS_PER_ESTIMATED_PAGE * 2) {
    const chunkTarget = CHARS_PER_ESTIMATED_PAGE * 2;
    const paragraphs = normalized.split(/\n{2,}/);
    const chunked: DocumentChapterSection[] = [];
    let buf: string[] = [];
    let bufLen = 0;
    let startOffset = 0;
    let cursor = 0;

    const flush = () => {
      const joined = normalizeText(buf.join('\n\n'));
      if (!joined) return;
      const startPage = Math.max(
        1,
        Math.min(estimatedPages, Math.floor(startOffset / CHARS_PER_ESTIMATED_PAGE) + 1)
      );
      const endPage = Math.max(
        startPage,
        Math.min(estimatedPages, Math.floor(Math.max(startOffset, cursor - 1) / CHARS_PER_ESTIMATED_PAGE) + 1)
      );
      const pageLabel =
        startPage === endPage ? `第 ${startPage} 页` : `第 ${startPage}–${endPage} 页`;
      chunked.push({
        id: `sec-${chunked.length + 1}`,
        title: `第 ${chunked.length + 1} 部分（${pageLabel}）`,
        startPage,
        endPage,
        charCount: joined.length,
        preview: buildPreviewSnippet(joined),
        text: joined,
      });
      buf = [];
      bufLen = 0;
      startOffset = cursor;
    };

    for (const para of paragraphs) {
      if (bufLen > 0 && bufLen + para.length > chunkTarget) {
        flush();
      }
      buf.push(para);
      bufLen += para.length + 2;
      cursor += para.length + 2;
    }
    flush();

    if (chunked.length > 1) {
      return chunked;
    }
  }

  if (sections.length === 0) {
    return [
      {
        id: 'sec-1',
        title: stripExtensionForTitle(fileName),
        startPage: 1,
        endPage: Math.max(1, estimatedPages),
        charCount: normalized.length,
        preview: buildPreviewSnippet(normalized),
        text: normalized,
      },
    ];
  }

  return sections;
}

/**
 * Build a focused ParsedDocumentResult containing ONLY the chapters selected by the user,
 * dramatically reducing AI token usage and improving topic-level decomposition precision.
 */
export function buildParsedDocFromSelectedChapters(
  doc: ParsedDocumentResult,
  selectedIds: string[]
): ParsedDocumentResult {
  const allSections = doc.chapterSections;
  if (!allSections || allSections.length === 0) {
    return doc;
  }

  const selectedSet = new Set(selectedIds);
  const selected = allSections.filter((sec) => selectedSet.has(sec.id));
  if (selected.length === 0) {
    return doc;
  }

  const combinedRaw = selected
    .map((sec) => `## ${sec.title}\n${sec.text}`)
    .join('\n\n');
  const extractedText = truncateText(normalizeText(combinedRaw), MAX_EXTRACTED_CHARS);
  const coveredPages = selected.reduce(
    (sum, sec) => sum + Math.max(1, sec.endPage - sec.startPage + 1),
    0
  );

  return {
    fileName: doc.fileName,
    fileType: doc.fileType,
    pageCount: Math.max(1, coveredPages),
    charCount: extractedText.length,
    detectedChapters: selected.map((sec) => sec.title),
    extractedText,
    chapterSections: selected,
  };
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
    const pageEntries: PageEntry[] = [];
    let accumulatedChars = 0;

    for (let pageNumber = 1; pageNumber <= pagesToRead; pageNumber += 1) {
      const page = await pdfDoc.getPage(pageNumber);
      try {
        const textContent = await page.getTextContent();
        const pageText = normalizeText(reconstructPageText(textContent.items));
        if (pageText.length > 0) {
          const formattedChunk = `--- 第 ${pageNumber} 页 ---\n${pageText}`;
          pageChunks.push(formattedChunk);
          pageEntries.push({ pageNumber, text: pageText });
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
    const chapterSections = buildChapterSectionsFromPages(
      pageEntries,
      file.name,
      totalPages
    );
    const detectedChapters =
      chapterSections.length > 0
        ? chapterSections.map((sec) => sec.title)
        : detectChapters(extractedText);

    return {
      fileName: file.name,
      fileType: 'pdf',
      pageCount: totalPages,
      charCount: extractedText.length,
      detectedChapters,
      extractedText,
      chapterSections,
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
  const estimatedPages = Math.max(1, Math.ceil(extractedText.length / CHARS_PER_ESTIMATED_PAGE));
  const chapterSections = buildChapterSectionsFromPlainText(
    extractedText,
    fileName,
    estimatedPages
  );
  const detectedChapters =
    chapterSections.length > 1
      ? chapterSections.map((sec) => sec.title)
      : detectChapters(extractedText);

  return {
    fileName,
    fileType,
    pageCount: estimatedPages,
    charCount: extractedText.length,
    detectedChapters,
    extractedText,
    chapterSections,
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
  const estimatedPages = Math.max(1, Math.ceil(extractedText.length / CHARS_PER_ESTIMATED_PAGE));
  const chapterSections = buildChapterSectionsFromPlainText(
    extractedText,
    file.name,
    estimatedPages
  );
  const detectedChapters =
    chapterSections.length > 1
      ? chapterSections.map((sec) => sec.title)
      : detectChapters(extractedText);

  return {
    fileName: file.name,
    fileType,
    pageCount: estimatedPages,
    charCount: extractedText.length,
    detectedChapters,
    extractedText,
    chapterSections,
  };
}
