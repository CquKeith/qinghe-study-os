// ============================================================================
// 青禾学律 · QingHe StudyOS — Pure Offline Bilingual BM25 Local Study RAG
// ============================================================================
// Zero cloud dependencies. Zero vector-DB binaries.
// Supports CJK unigrams/bigrams + English lowercase word stemming, paragraph &
// page-aware chunking (400-650 chars, 80-char overlap), okapi BM25 (k1=1.5,
// b=0.75) inverted index, citation extraction ([fileName · P.X] / [fileName · §Section]),
// and quota-safe localStorage persistence (qh_local_rag_index_v1).
// ============================================================================

import type {
  ParsedDocumentResult,
  RagDocumentChunk,
  RagIndexStats,
  RagSearchHit,
} from '../types/index';

export const LOCAL_RAG_STORAGE_KEY = 'qh_local_rag_index_v1';
export const BM25_K1 = 1.5;
export const BM25_B = 0.75;

const DEFAULT_MIN_CHUNK_CHARS = 400;
const DEFAULT_TARGET_CHUNK_CHARS = 520;
const DEFAULT_MAX_CHUNK_CHARS = 650;
const DEFAULT_OVERLAP_CHARS = 80;
const MAX_STORED_CHUNKS = 2400;
const MAX_STORAGE_BYTES = 2_200_000; // ~2.2 MB safe cap inside 5 MB browser localStorage

export interface RagDocumentInput {
  fileName: string;
  relativePath?: string;
  text: string;
  updatedAt?: string;
}

export interface RagChunkOptions {
  minChunkChars?: number;
  targetChunkChars?: number;
  maxChunkChars?: number;
  overlapChars?: number;
  relativePath?: string;
  updatedAt?: string;
}

export interface LocalRagIndex {
  version: number;
  lastIndexedAt: string | null;
  chunks: RagDocumentChunk[];
  docTermFreqs: Array<Record<string, number>>;
  docLengths: number[];
  avgDocLength: number;
  docFreqs: Record<string, number>;
  invertedIndex: Record<string, number[]>;
  fileNames: string[];
}

interface PersistedRagPayload {
  version: number;
  lastIndexedAt: string | null;
  chunks: RagDocumentChunk[];
}

const ENGLISH_STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'but',
  'of',
  'in',
  'on',
  'at',
  'to',
  'for',
  'by',
  'with',
  'from',
  'as',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'it',
  'its',
  'this',
  'that',
  'these',
  'those',
  'we',
  'you',
  'they',
  'he',
  'she',
  'not',
  'no',
  'so',
  'if',
  'into',
  'can',
  'will',
  'has',
  'have',
  'had',
  'do',
  'does',
  'did',
]);

const CJK_UNIGRAM_STOPWORDS = new Set([
  '的',
  '了',
  '呢',
  '吧',
  '啊',
  '吗',
  '嘛',
  '着',
  '之',
  '其',
  '于',
  '也',
  '而',
  '则',
  '就',
  '都',
  '很',
  '与',
  '及',
  '和',
  '或',
  '在',
  '是',
  '为',
  '被',
  '把',
  '将',
]);

const PAGE_MARKER_RE = /^---\s*第\s*(\d+)\s*页\s*---$/;
const ALT_PAGE_MARKER_RE = /^(?:Page|P\.?)\s*(\d+)\s*$/i;
const SLIDE_CITATION_MARKER_RE = /^\[([^\]]+?)\s*·\s*Slide\s*(\d+)\](?:\s*(.*))?$/i;
const ALT_SLIDE_MARKER_RE = /^(?:---\s*)?Slide\s*(\d+)(?:\s*---)?(?:\s*[:：·\-—]\s*(.*))?$/i;
const MD_HEADING_RE = /^#{1,4}\s+(.+)$/;
const CN_CHAPTER_RE =
  /^(第[一二三四五六七八九十百零\d]+[章讲节篇单元部分模块][\s:：、.\-—]*.*)$/;
const EN_CHAPTER_RE =
  /^(?:Chapter|Section|Unit|Module|Lecture)\s+[IVX\d]+(?:[\s:：.\-—]+.+)?$/i;

// ============================================================================
// Bilingual Tokenizer (CJK unigrams/bigrams + English lowercase word stems)
// ============================================================================

export function stemEnglishWord(raw: string): string {
  let w = raw.toLowerCase().replace(/^['-]+|['-]+$/g, '');
  if (w.length <= 3) return w;

  if (w.endsWith('ies') && w.length >= 5) {
    return `${w.slice(0, -3)}y`;
  }
  if (w.endsWith('ied') && w.length >= 5) {
    return `${w.slice(0, -3)}y`;
  }
  if (w.endsWith('sses') && w.length >= 6) {
    return w.slice(0, -2);
  }
  if (/(?:sh|ch|x|z)es$/.test(w) && w.length >= 5) {
    return w.slice(0, -2);
  }
  if (
    w.endsWith('s') &&
    !w.endsWith('ss') &&
    !w.endsWith('us') &&
    !w.endsWith('is') &&
    w.length >= 4
  ) {
    w = w.slice(0, -1);
  }

  if (w.endsWith('ation') && w.length >= 8) {
    return `${w.slice(0, -5)}ate`;
  }
  if (w.endsWith('ing') && w.length >= 6) {
    const base = w.slice(0, -3);
    if (/([bcdfghjklmnpqrstvwxyz])\1$/.test(base) && base.length >= 4) {
      return base.slice(0, -1);
    }
    return base;
  }
  if (w.endsWith('ed') && w.length >= 5) {
    const base = w.slice(0, -2);
    if (/([bcdfghjklmnpqrstvwxyz])\1$/.test(base) && base.length >= 4) {
      return base.slice(0, -1);
    }
    return base;
  }
  if (w.endsWith('ment') && w.length >= 7) {
    return w.slice(0, -4);
  }
  if (w.endsWith('ness') && w.length >= 7) {
    return w.slice(0, -4);
  }
  if (w.endsWith('ly') && w.length >= 6) {
    return w.slice(0, -2);
  }

  return w;
}

export function tokenizeBilingual(text: string): string[] {
  if (!text) return [];
  const normalized =
    typeof text.normalize === 'function' ? text.normalize('NFKC') : text;
  const tokens: string[] = [];

  // 1. English / Latin / Alphanumeric words + lightweight stemming
  const latinMatches = normalized.match(/[A-Za-z0-9]+(?:['-][A-Za-z0-9]+)*/g);
  if (latinMatches) {
    for (const rawWord of latinMatches) {
      const lower = rawWord.toLowerCase();
      if (lower.length === 1 && !/[0-9]/.test(lower)) continue;
      if (ENGLISH_STOPWORDS.has(lower)) continue;
      const stemmed = stemEnglishWord(lower);
      if (stemmed.length >= 2 || /^[0-9]+$/.test(stemmed)) {
        tokens.push(stemmed);
      }
    }
  }

  // 2. CJK runs -> unigrams + bigrams
  const cjkRuns = normalized.match(/[\u4e00-\u9fff]+/g);
  if (cjkRuns) {
    for (const run of cjkRuns) {
      for (let i = 0; i < run.length; i += 1) {
        const ch = run[i];
        if (!CJK_UNIGRAM_STOPWORDS.has(ch)) {
          tokens.push(ch);
        }
        if (i + 1 < run.length) {
          tokens.push(run.slice(i, i + 2));
        }
      }
    }
  }

  return tokens;
}

function isCjkBigram(token: string): boolean {
  return token.length === 2 && /^[\u4e00-\u9fff]{2}$/.test(token);
}

// ============================================================================
// Paragraph & Page-Aware Chunking (400-650 chars, 80-char overlap)
// ============================================================================

function hashString32(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function normalizeInputText(raw: string): string {
  return String(raw ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

function sanitizeHeadingLabel(raw: string): string {
  const cleaned = raw
    .replace(/^#{1,6}\s+/, '')
    .replace(/^§+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '正文';
  return cleaned.length > 36 ? `${cleaned.slice(0, 35).trimEnd()}…` : cleaned;
}

function formatSectionTag(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return '§1';
  if (/^P\.\d+/i.test(trimmed)) return trimmed;
  if (/^Slide\s+\d+$/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('§')) return trimmed;
  return `§${trimmed}`;
}

function isSlideSectionLabel(label: string): boolean {
  return /^Slide\s+\d+$/i.test(label.trim());
}

function isInsideUnclosedInlineMath(text: string): boolean {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '$' && text[i - 1] !== '\\') {
      if (text[i + 1] === '$') {
        i += 1;
      } else {
        count += 1;
      }
    }
  }
  return count % 2 === 1;
}

function extractTailOverlap(text: string, overlapChars: number): string {
  if (overlapChars <= 0 || text.length <= overlapChars) {
    return text.trim();
  }
  let start = text.length - overlapChars;
  // Snap forward slightly to a cleaner boundary if close by (within 18 chars)
  const searchWindow = text.slice(start, Math.min(text.length, start + 18));
  const boundaryIdx = searchWindow.search(/[\n。！？.!?;；，,\s]/);
  if (boundaryIdx >= 0 && boundaryIdx < 16) {
    start += boundaryIdx + 1;
  }
  let tail = text.slice(start).trim();
  if (isInsideUnclosedInlineMath(tail)) {
    const firstDollar = tail.indexOf('$');
    if (firstDollar >= 0 && firstDollar < tail.length - 1) {
      tail = tail.slice(firstDollar + 1).trim();
    }
  }
  return tail;
}

function splitLongParagraph(
  paragraph: string,
  targetChars: number,
  maxChars: number,
  overlapChars: number
): string[] {
  if (paragraph.length <= maxChars) return [paragraph];

  const pieces: string[] = [];
  let cursor = 0;
  const total = paragraph.length;

  while (cursor < total) {
    const remaining = total - cursor;
    if (remaining <= maxChars) {
      const tail = paragraph.slice(cursor).trim();
      if (tail) pieces.push(tail);
      break;
    }

    const windowEnd = Math.min(total, cursor + maxChars);
    const minBreak = cursor + Math.min(targetChars, Math.floor(maxChars * 0.72));
    const slice = paragraph.slice(cursor, windowEnd);

    let breakPos = -1;
    // Prefer sentence-ending punctuation within [minBreak, windowEnd]
    for (let i = slice.length - 1; i >= minBreak - cursor; i -= 1) {
      const ch = slice[i];
      if (
        ch === '。' ||
        ch === '！' ||
        ch === '？' ||
        ch === '\n' ||
        ch === '；' ||
        ((ch === '.' || ch === '!' || ch === '?') &&
          (i + 1 >= slice.length || /\s/.test(slice[i + 1])))
      ) {
        const candidate = slice.slice(0, i + 1);
        if (!isInsideUnclosedInlineMath(candidate)) {
          breakPos = i + 1;
          break;
        }
      }
    }

    // Fallback to comma or whitespace boundary
    if (breakPos < 0) {
      for (let i = slice.length - 1; i >= minBreak - cursor; i -= 1) {
        const ch = slice[i];
        if (ch === '，' || ch === ',' || ch === ' ' || ch === '、') {
          const candidate = slice.slice(0, i + 1);
          if (!isInsideUnclosedInlineMath(candidate)) {
            breakPos = i + 1;
            break;
          }
        }
      }
    }

    if (breakPos < 0) {
      breakPos = Math.min(slice.length, targetChars);
    }

    const segment = paragraph.slice(cursor, cursor + breakPos).trim();
    if (segment) {
      pieces.push(segment);
    }

    const nextCursor = cursor + breakPos - Math.min(overlapChars, Math.floor(breakPos / 3));
    cursor = nextCursor > cursor ? nextCursor : cursor + breakPos;
  }

  return pieces;
}

interface ParsedBlock {
  pageOrSection: string;
  hasExplicitLabel: boolean;
  text: string;
}

function extractLabeledBlocks(normalizedText: string): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  const rawPages = normalizedText.split('\f');
  const hasFormFeed = rawPages.length > 1;

  let currentPage: number | null = hasFormFeed ? 1 : null;
  let currentSlide: number | null = null;
  let currentSection: string | null = null;
  let paragraphLines: string[] = [];

  const getCurrentLabel = (): { label: string; explicit: boolean } => {
    if (currentSlide !== null) {
      return { label: `Slide ${currentSlide}`, explicit: true };
    }
    if (currentPage !== null) {
      return { label: `P.${currentPage}`, explicit: true };
    }
    if (currentSection) {
      return { label: formatSectionTag(currentSection), explicit: true };
    }
    return { label: '§1', explicit: false };
  };

  const flushParagraph = (): void => {
    const joined = paragraphLines.join('\n').trim();
    paragraphLines = [];
    if (!joined) return;
    const { label, explicit } = getCurrentLabel();
    blocks.push({
      pageOrSection: label,
      hasExplicitLabel: explicit,
      text: joined,
    });
  };

  for (let pIdx = 0; pIdx < rawPages.length; pIdx += 1) {
    if (hasFormFeed) {
      flushParagraph();
      currentPage = pIdx + 1;
      currentSlide = null;
    }

    const lines = rawPages[pIdx].split('\n');
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();

      if (!trimmed) {
        flushParagraph();
        continue;
      }

      const slideCitMatch = trimmed.match(SLIDE_CITATION_MARKER_RE);
      if (slideCitMatch) {
        flushParagraph();
        const slideNum = Number(slideCitMatch[2]);
        if (Number.isInteger(slideNum) && slideNum > 0) {
          currentSlide = slideNum;
          currentPage = null;
          currentSection = null;
        }
        // Preserve the explicit `[课件名 · Slide X] 标题` line inside the chunk text
        paragraphLines.push(trimmed);
        continue;
      }

      const altSlideMatch = trimmed.match(ALT_SLIDE_MARKER_RE);
      if (altSlideMatch) {
        flushParagraph();
        const slideNum = Number(altSlideMatch[1]);
        if (Number.isInteger(slideNum) && slideNum > 0) {
          currentSlide = slideNum;
          currentPage = null;
          currentSection = null;
        }
        if (altSlideMatch[2]?.trim()) {
          paragraphLines.push(altSlideMatch[2].trim());
        }
        continue;
      }

      const pageMatch = trimmed.match(PAGE_MARKER_RE) || trimmed.match(ALT_PAGE_MARKER_RE);
      if (pageMatch) {
        flushParagraph();
        const parsedNum = Number(pageMatch[1]);
        if (Number.isInteger(parsedNum) && parsedNum > 0) {
          currentPage = parsedNum;
          currentSlide = null;
        }
        continue;
      }

      const mdMatch = trimmed.match(MD_HEADING_RE);
      if (mdMatch) {
        flushParagraph();
        currentSection = sanitizeHeadingLabel(mdMatch[1]);
        // Keep heading text inside the following paragraph so heading keywords are searchable
        paragraphLines.push(mdMatch[1].trim());
        continue;
      }

      if (trimmed.length <= 64 && (CN_CHAPTER_RE.test(trimmed) || EN_CHAPTER_RE.test(trimmed))) {
        flushParagraph();
        currentSection = sanitizeHeadingLabel(trimmed);
        paragraphLines.push(trimmed);
        continue;
      }

      paragraphLines.push(trimmed);
    }
  }

  flushParagraph();
  return blocks;
}

export function chunkDocumentText(
  fileName: string,
  text: string,
  options?: RagChunkOptions
): RagDocumentChunk[];
export function chunkDocumentText(
  doc: RagDocumentInput,
  options?: RagChunkOptions
): RagDocumentChunk[];
export function chunkDocumentText(
  fileNameOrDoc: string | RagDocumentInput,
  textOrOptions?: string | RagChunkOptions,
  maybeOptions?: RagChunkOptions
): RagDocumentChunk[] {
  let fileName: string;
  let text: string;
  let relativePath: string;
  let updatedAt: string;
  let opts: RagChunkOptions;

  if (typeof fileNameOrDoc === 'string') {
    fileName = fileNameOrDoc.trim() || '未命名文档';
    text = typeof textOrOptions === 'string' ? textOrOptions : '';
    opts = maybeOptions || {};
    relativePath = (opts.relativePath || fileName).trim();
    updatedAt = opts.updatedAt || new Date().toISOString();
  } else {
    fileName = String(fileNameOrDoc.fileName || '').trim() || '未命名文档';
    text = String(fileNameOrDoc.text || '');
    opts = (typeof textOrOptions === 'object' && textOrOptions !== null ? textOrOptions : maybeOptions) || {};
    relativePath = (fileNameOrDoc.relativePath || opts.relativePath || fileName).trim();
    updatedAt = fileNameOrDoc.updatedAt || opts.updatedAt || new Date().toISOString();
  }

  const normalized = normalizeInputText(text);
  if (!normalized) return [];

  const maxChunkChars = Math.max(
    420,
    Math.min(800, Math.round(opts.maxChunkChars ?? DEFAULT_MAX_CHUNK_CHARS))
  );
  const minChunkChars = Math.max(
    200,
    Math.min(maxChunkChars - 60, Math.round(opts.minChunkChars ?? DEFAULT_MIN_CHUNK_CHARS))
  );
  const targetChunkChars = Math.max(
    minChunkChars,
    Math.min(maxChunkChars, Math.round(opts.targetChunkChars ?? DEFAULT_TARGET_CHUNK_CHARS))
  );
  const overlapChars = Math.max(
    0,
    Math.min(Math.floor(minChunkChars / 3), Math.round(opts.overlapChars ?? DEFAULT_OVERLAP_CHARS))
  );

  const blocks = extractLabeledBlocks(normalized);
  if (blocks.length === 0) return [];

  const fileHash = hashString32(relativePath);
  const chunks: RagDocumentChunk[] = [];

  let buffer = '';
  let bufferLabel = blocks[0].pageOrSection;
  let bufferExplicit = blocks[0].hasExplicitLabel;

  const pushChunk = (rawChunkText: string, label: string, explicit: boolean): void => {
    const cleaned = rawChunkText.trim();
    if (!cleaned) return;
    const idx = chunks.length;
    const finalLabel = explicit ? label : `§${idx + 1}`;
    chunks.push({
      id: `rag-${fileHash}-${idx + 1}`,
      fileName,
      relativePath,
      pageOrSection: finalLabel,
      text: cleaned,
      updatedAt,
    });
  };

  for (const block of blocks) {
    const subParts = splitLongParagraph(
      block.text,
      targetChunkChars,
      maxChunkChars,
      overlapChars
    );

    for (const part of subParts) {
      if (!buffer) {
        buffer = part;
        bufferLabel = block.pageOrSection;
        bufferExplicit = block.hasExplicitLabel;
        continue;
      }

      const labelChanged =
        block.hasExplicitLabel &&
        bufferExplicit &&
        block.pageOrSection !== bufferLabel;
      const isSlideBoundary =
        labelChanged &&
        (isSlideSectionLabel(bufferLabel) ||
          isSlideSectionLabel(block.pageOrSection));
      const combinedLen = buffer.length + 2 + part.length;

      // Flush strictly on slide boundaries so each slide keeps its exact `[课件名 · Slide X]` citation,
      // or when section/page changes (if buffer is reasonably full) or exceeds maxChunkChars
      if (
        isSlideBoundary ||
        (labelChanged && buffer.length >= Math.floor(minChunkChars * 0.55)) ||
        combinedLen > maxChunkChars
      ) {
        const previousText = buffer;
        pushChunk(previousText, bufferLabel, bufferExplicit);

        const carryOverlap =
          !labelChanged && overlapChars > 0
            ? extractTailOverlap(previousText, overlapChars)
            : '';

        if (carryOverlap && carryOverlap.length + 1 + part.length <= maxChunkChars) {
          buffer = `${carryOverlap}\n${part}`;
        } else {
          buffer = part;
        }
        bufferLabel = block.pageOrSection;
        bufferExplicit = block.hasExplicitLabel;
      } else {
        buffer = `${buffer}\n\n${part}`;
        if (!bufferExplicit && block.hasExplicitLabel) {
          bufferLabel = block.pageOrSection;
          bufferExplicit = true;
        }
        if (buffer.length >= targetChunkChars) {
          const previousText = buffer;
          pushChunk(previousText, bufferLabel, bufferExplicit);
          const carryOverlap =
            overlapChars > 0 ? extractTailOverlap(previousText, overlapChars) : '';
          buffer = carryOverlap;
        }
      }
    }
  }

  if (buffer.trim()) {
    // Avoid emitting a tiny orphan overlap-only fragment at EOF
    if (
      chunks.length > 0 &&
      buffer.trim().length <= Math.max(overlapChars + 12, 96) &&
      chunks[chunks.length - 1].text.includes(buffer.trim())
    ) {
      // Already fully covered by previous chunk
    } else {
      pushChunk(buffer, bufferLabel, bufferExplicit);
    }
  }

  return chunks;
}

// ============================================================================
// BM25 Inverted Index Builder & Search Engine
// ============================================================================

export type RagBuildSourceItem =
  | RagDocumentInput
  | RagDocumentChunk
  | (Pick<ParsedDocumentResult, 'fileName' | 'extractedText'> & {
      relativePath?: string;
      updatedAt?: string;
    });

function isPreChunkedItem(item: RagBuildSourceItem): item is RagDocumentChunk {
  return (
    typeof (item as RagDocumentChunk).id === 'string' &&
    typeof (item as RagDocumentChunk).pageOrSection === 'string' &&
    typeof (item as RagDocumentChunk).text === 'string'
  );
}

function isParsedDocResult(
  item: RagBuildSourceItem
): item is Pick<ParsedDocumentResult, 'fileName' | 'extractedText'> & {
  relativePath?: string;
  updatedAt?: string;
} {
  return typeof (item as ParsedDocumentResult).extractedText === 'string';
}

function createEmptyIndex(lastIndexedAt: string | null = null): LocalRagIndex {
  return {
    version: 1,
    lastIndexedAt,
    chunks: [],
    docTermFreqs: [],
    docLengths: [],
    avgDocLength: 0,
    docFreqs: {},
    invertedIndex: {},
    fileNames: [],
  };
}

function compileChunksToBm25Index(
  chunks: RagDocumentChunk[],
  lastIndexedAt: string | null
): LocalRagIndex {
  if (chunks.length === 0) {
    return createEmptyIndex(lastIndexedAt);
  }

  const docTermFreqs: Array<Record<string, number>> = [];
  const docLengths: number[] = [];
  const docFreqs: Record<string, number> = Object.create(null);
  const invertedIndex: Record<string, number[]> = Object.create(null);
  const fileSet = new Set<string>();
  let totalLength = 0;

  for (let idx = 0; idx < chunks.length; idx += 1) {
    const chunk = chunks[idx];
    fileSet.add(chunk.relativePath || chunk.fileName);

    // Index body text + lightweight file/section title terms so section queries match cleanly
    const tokens = tokenizeBilingual(`${chunk.fileName} ${chunk.pageOrSection}\n${chunk.text}`);
    const tf: Record<string, number> = Object.create(null);
    for (const token of tokens) {
      tf[token] = (tf[token] || 0) + 1;
    }

    docTermFreqs.push(tf);
    docLengths.push(tokens.length);
    totalLength += tokens.length;

    for (const term of Object.keys(tf)) {
      docFreqs[term] = (docFreqs[term] || 0) + 1;
      if (!invertedIndex[term]) {
        invertedIndex[term] = [idx];
      } else {
        invertedIndex[term].push(idx);
      }
    }
  }

  return {
    version: 1,
    lastIndexedAt,
    chunks,
    docTermFreqs,
    docLengths,
    avgDocLength: totalLength / Math.max(1, chunks.length),
    docFreqs,
    invertedIndex,
    fileNames: Array.from(fileSet),
  };
}

export function buildLocalRagIndex(
  sources: RagBuildSourceItem[],
  options?: RagChunkOptions
): LocalRagIndex {
  if (!Array.isArray(sources) || sources.length === 0) {
    return createEmptyIndex(null);
  }

  const nowIso = new Date().toISOString();
  const allChunks: RagDocumentChunk[] = [];
  const seenIds = new Set<string>();

  for (const item of sources) {
    if (!item || typeof item !== 'object') continue;

    let itemChunks: RagDocumentChunk[];
    if (isPreChunkedItem(item)) {
      itemChunks = item.text.trim() ? [item] : [];
    } else if (isParsedDocResult(item)) {
      itemChunks = chunkDocumentText(
        {
          fileName: item.fileName,
          relativePath: item.relativePath || item.fileName,
          text: item.extractedText,
          updatedAt: item.updatedAt || nowIso,
        },
        options
      );
    } else {
      itemChunks = chunkDocumentText(
        {
          fileName: item.fileName,
          relativePath: item.relativePath || item.fileName,
          text: item.text,
          updatedAt: item.updatedAt || nowIso,
        },
        options
      );
    }

    for (const chunk of itemChunks) {
      let id = chunk.id;
      if (seenIds.has(id)) {
        id = `${id}-${allChunks.length + 1}`;
      }
      seenIds.add(id);
      allChunks.push(id === chunk.id ? chunk : { ...chunk, id });
    }
  }

  return compileChunksToBm25Index(allChunks, nowIso);
}

export function formatRagCitation(chunk: Pick<RagDocumentChunk, 'fileName' | 'pageOrSection'>): string {
  const file = String(chunk.fileName || '本地资料').trim();
  const loc = String(chunk.pageOrSection || '§1').trim();
  if (isSlideSectionLabel(loc)) {
    const baseName = file.replace(/\.pptx$/i, '').trim() || file;
    return `[${baseName} · ${loc}]`;
  }
  return `[${file} · ${loc}]`;
}

function buildHighlightedSnippet(
  chunkText: string,
  query: string,
  queryTerms: string[],
  maxLen = 210
): string {
  const clean = chunkText
    .replace(/^---\s*第\s*\d+\s*页\s*---$/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxLen) return clean;

  const lower = clean.toLowerCase();
  const trimmedQuery = query.trim().toLowerCase();
  let matchPos = trimmedQuery.length >= 2 ? lower.indexOf(trimmedQuery) : -1;

  if (matchPos < 0) {
    // Prefer longest query tokens first (CJK bigrams / English words)
    const sortedTerms = [...queryTerms].sort((a, b) => b.length - a.length);
    for (const term of sortedTerms) {
      const idx = lower.indexOf(term.toLowerCase());
      if (idx >= 0) {
        matchPos = idx;
        break;
      }
    }
  }

  if (matchPos < 0) {
    return `${clean.slice(0, maxLen).trimEnd()}…`;
  }

  const start = Math.max(0, matchPos - Math.floor(maxLen * 0.3));
  const end = Math.min(clean.length, start + maxLen);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

export function searchLocalRagIndex(
  index: LocalRagIndex | null | undefined,
  query: string,
  limit = 6
): RagSearchHit[] {
  if (!index || !Array.isArray(index.chunks) || index.chunks.length === 0) {
    return [];
  }

  const trimmedQuery = String(query ?? '').trim();
  if (!trimmedQuery) return [];

  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit || 6)));
  const queryTokens = tokenizeBilingual(trimmedQuery);
  if (queryTokens.length === 0) return [];

  // Deduplicate query tokens while preserving query-term frequency weights
  const queryTermWeights = new Map<string, number>();
  for (const token of queryTokens) {
    queryTermWeights.set(token, (queryTermWeights.get(token) || 0) + 1);
  }

  const candidateDocIndices = new Set<number>();
  for (const term of queryTermWeights.keys()) {
    const postings = index.invertedIndex[term];
    if (postings) {
      for (const docIdx of postings) {
        candidateDocIndices.add(docIdx);
      }
    }
  }

  if (candidateDocIndices.size === 0) {
    return [];
  }

  const totalDocs = index.chunks.length;
  const avgdl = index.avgDocLength > 0 ? index.avgDocLength : 1;
  const lowerQuery = trimmedQuery.toLowerCase();
  const uniqueQueryTerms = Array.from(queryTermWeights.keys());

  const scored: Array<{ docIdx: number; score: number }> = [];

  for (const docIdx of candidateDocIndices) {
    const tfMap = index.docTermFreqs[docIdx];
    const dl = index.docLengths[docIdx] || 1;
    let score = 0;

    for (const [term, qWeight] of queryTermWeights.entries()) {
      const tf = tfMap[term];
      if (!tf) continue;
      const df = index.docFreqs[term] || 1;
      // Non-negative Okapi BM25 IDF (safe even on small 1-3 chunk corpora)
      const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
      const tfNorm =
        (tf * (BM25_K1 + 1)) /
        (tf + BM25_K1 * (1 - BM25_B + BM25_B * (dl / avgdl)));
      const termTypeBoost = isCjkBigram(term) ? 1.35 : 1.0;
      const queryFreqFactor = 1 + Math.min(2, qWeight - 1) * 0.25;
      score += idf * tfNorm * termTypeBoost * queryFreqFactor;
    }

    if (score <= 0) continue;

    const chunk = index.chunks[docIdx];
    const lowerChunk = chunk.text.toLowerCase();
    if (lowerQuery.length >= 2 && lowerChunk.includes(lowerQuery)) {
      score *= 1.25;
    }
    const lowerMeta = `${chunk.fileName} ${chunk.pageOrSection}`.toLowerCase();
    if (lowerQuery.length >= 2 && lowerMeta.includes(lowerQuery)) {
      score *= 1.15;
    }

    scored.push({ docIdx, score });
  }

  scored.sort((a, b) => b.score - a.score || a.docIdx - b.docIdx);

  return scored.slice(0, safeLimit).map(({ docIdx, score }) => {
    const chunk = index.chunks[docIdx];
    return {
      chunk,
      score: Math.round(score * 10000) / 10000,
      snippet: buildHighlightedSnippet(chunk.text, trimmedQuery, uniqueQueryTerms),
      citation: formatRagCitation(chunk),
    };
  });
}

// ============================================================================
// Quota-Safe localStorage Persistence & Stats / Prompt Formatting
// ============================================================================

function getLocalStorageSafe(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function estimateUtf8Bytes(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).byteLength;
  }
  return text.length * 2;
}

export function saveLocalRagIndex(index: LocalRagIndex): {
  ok: boolean;
  storedChunks: number;
  truncated: boolean;
} {
  const storage = getLocalStorageSafe();
  if (!storage) {
    return { ok: false, storedChunks: 0, truncated: false };
  }

  const allChunks = Array.isArray(index?.chunks) ? index.chunks : [];
  let keepCount = Math.min(allChunks.length, MAX_STORED_CHUNKS);
  let truncated = keepCount < allChunks.length;

  while (keepCount >= 0) {
    const payload: PersistedRagPayload = {
      version: 1,
      lastIndexedAt: index.lastIndexedAt || (keepCount > 0 ? new Date().toISOString() : null),
      chunks: allChunks.slice(0, keepCount),
    };
    const serialized = JSON.stringify(payload);
    if (estimateUtf8Bytes(serialized) <= MAX_STORAGE_BYTES || keepCount === 0) {
      try {
        storage.setItem(LOCAL_RAG_STORAGE_KEY, serialized);
        return { ok: true, storedChunks: keepCount, truncated };
      } catch {
        // QuotaExceededError: step down stored chunks and retry
      }
    }

    if (keepCount === 0) break;
    keepCount = Math.floor(keepCount * 0.75);
    truncated = true;
  }

  return { ok: false, storedChunks: 0, truncated: true };
}

export function loadLocalRagIndex(): LocalRagIndex {
  const storage = getLocalStorageSafe();
  if (!storage) {
    return createEmptyIndex(null);
  }

  try {
    const raw = storage.getItem(LOCAL_RAG_STORAGE_KEY);
    if (!raw) return createEmptyIndex(null);
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createEmptyIndex(null);
    }
    const obj = parsed as Partial<PersistedRagPayload>;
    if (!Array.isArray(obj.chunks)) {
      return createEmptyIndex(null);
    }

    const validChunks: RagDocumentChunk[] = [];
    for (const entry of obj.chunks) {
      if (!entry || typeof entry !== 'object') continue;
      const c = entry as Partial<RagDocumentChunk>;
      if (
        typeof c.id === 'string' &&
        typeof c.fileName === 'string' &&
        typeof c.text === 'string' &&
        c.text.trim().length > 0
      ) {
        validChunks.push({
          id: c.id,
          fileName: c.fileName,
          relativePath: typeof c.relativePath === 'string' ? c.relativePath : c.fileName,
          pageOrSection: typeof c.pageOrSection === 'string' ? c.pageOrSection : '§1',
          text: c.text,
          updatedAt:
            typeof c.updatedAt === 'string' ? c.updatedAt : new Date().toISOString(),
        });
      }
    }

    const lastIndexedAt =
      typeof obj.lastIndexedAt === 'string' ? obj.lastIndexedAt : null;
    return compileChunksToBm25Index(validChunks, lastIndexedAt);
  } catch {
    return createEmptyIndex(null);
  }
}

export function clearLocalRagIndex(): void {
  const storage = getLocalStorageSafe();
  if (!storage) return;
  try {
    storage.removeItem(LOCAL_RAG_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function getRagIndexStats(index?: LocalRagIndex | null): RagIndexStats {
  const target = index ?? loadLocalRagIndex();
  const uniqueFiles = new Set<string>();
  for (const chunk of target.chunks) {
    uniqueFiles.add(chunk.relativePath || chunk.fileName);
  }
  return {
    totalFiles: uniqueFiles.size,
    totalChunks: target.chunks.length,
    lastIndexedAt: target.lastIndexedAt ?? null,
  };
}

export function formatRagContextForPrompt(
  hits: RagSearchHit[],
  maxChars = 2400
): string {
  if (!Array.isArray(hits) || hits.length === 0) return '';

  const header =
    '以下是来自学习者本地资料库的离线检索参考片段。回答时请优先依据这些片段，并在对应结论后准确标注引用来源（如 [文件名 · P.X]、[课件名 · Slide X] 或 [文件名 · §章节]）；若片段未覆盖请如实说明：\n';
  const lines: string[] = [header];
  let usedChars = header.length;

  for (let i = 0; i < hits.length; i += 1) {
    const hit = hits[i];
    if (!hit || !hit.chunk) continue;
    const citation = hit.citation || formatRagCitation(hit.chunk);
    const cleanBody = hit.chunk.text
      .replace(/^---\s*第\s*\d+\s*页\s*---$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const prefix = `\n[${i + 1}] ${citation}\n`;
    const budget = maxChars - usedChars - prefix.length;
    if (budget < 80) break;

    let excerpt = cleanBody;
    if (excerpt.length > budget) {
      excerpt = `${excerpt.slice(0, Math.max(40, budget - 1)).trimEnd()}…`;
      if (isInsideUnclosedInlineMath(excerpt)) {
        const lastDollar = excerpt.lastIndexOf('$');
        if (lastDollar > 20) {
          excerpt = `${excerpt.slice(0, lastDollar).trimEnd()}…`;
        }
      }
    }

    const entry = `${prefix}${excerpt}`;
    lines.push(entry);
    usedChars += entry.length;
  }

  return lines.length > 1 ? lines.join('\n').trim() : '';
}
