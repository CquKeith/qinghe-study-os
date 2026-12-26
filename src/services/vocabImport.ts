// ============================================================================
// 青禾学律 · QingHe StudyOS — Anki / Vocab Deck Offline Parser (v2.8.0)
// Pure-JS local parser for TSV / CSV / TXT word lists & .apkg ZIP archives
// ============================================================================

import type {
  FlashcardDeckKind,
  FlashcardItem,
  VocabImportPreview,
  VocabImportPreviewItem,
} from '../types';

export interface BuildVocabImportOptions {
  targetDeck?: FlashcardDeckKind;
  existingFlashcards?: FlashcardItem[];
  sourceFileName?: string;
  format?: 'tsv' | 'csv' | 'txt';
}

export interface ParseApkgOptions {
  targetDeck?: FlashcardDeckKind;
  existingFlashcards?: FlashcardItem[];
  sourceFileName?: string;
}

// ----------------------------------------------------------------------------
// Built-in Clickable Sample Decks (0 overlap with official seed flashcards)
// ----------------------------------------------------------------------------

export const SAMPLE_ANKI_ENG1_TSV = [
  '#separator:tab',
  '#html:true',
  'exploit\t/ɪkˈsplɔɪt/\tv. 开发，利用；剥削\t熟词僻义：n. 功绩，壮举（常复数 exploits）\tResearchers must exploit emerging genomic tools responsibly.',
  'subscribe\t/səbˈskraɪb/\tv. 订阅，订购\t熟词僻义：v. 同意，赞成（subscribe to a theory/view）\tFew evolutionary biologists subscribe to that simplistic assumption.',
  'novel\t/ˈnɒvəl/\tn. 小说\t熟词僻义：adj. 新颖的，新奇的（a novel mechanism）\tThe team proposed a novel therapeutic strategy targeting tumor metabolism.',
  'resume\t/rɪˈzjuːm/\tv. 重新开始，恢复\t熟词僻义：n. 简历，摘要（résumé）\tAfter a brief pause in clinical trials, recruitment is expected to resume.',
  'digest\t/daɪˈdʒest/\tv. 消化；领会，理解\t熟词僻义：n. 文摘，汇编（academic digest）\tReaders need time to digest complex statistical findings.',
  'reserve\t/rɪˈzɜːv/\tv. 保留，预订；n. 储备\t熟词僻义：n. 谨慎，矜持（with reserve 有保留地）\tCritics received the preliminary forecast with considerable reserve.',
].join('\n');

export const SAMPLE_BIO_TERMS_CSV = [
  'front,back,secondaryMeaning,example',
  '"表观遗传（Epigenetics）","在不改变 DNA 碱基序列的前提下，通过 DNA 甲基化、组蛋白修饰与非编码 RNA 调控引起可遗传基因表达变化的现象。","南大高频考点：需区分 DNA 序列突变与表观修饰的可逆性","印记基因表达调控与哺乳动物 X 染色体失活（Barr 小体）均属于典型表观遗传机制。"',
  '"染色质重塑（Chromatin Remodeling）","依赖 ATP 水解能量改变核小体在 DNA 上的位置、间距或组蛋白组成，从而调控顺式作用元件可及性的过程。","高频辨析：SWI/SNF 复合体驱动核小体滑动或驱逐","染色质重塑复合物常与组蛋白乙酰转移酶（HAT）协同促进真核基因转录激活。"',
  '"内质网应激与 UPR（Unfolded Protein Response）","内质网腔内未折叠或错误折叠蛋白积累时激活的适应性信号网络（IRE1、PERK、ATF6），通过抑制整体翻译并上调分子伴侣恢复蛋白稳态。","南大细胞高频：持续未缓解的应激经 CHOP 诱导细胞凋亡","分子伴侣 BiP/GRP78 从跨膜感受器解离是触发 UPR 的核心分子开关。"',
  '"自噬（Autophagy）","真核细胞形成双层膜自噬体包裹受损细胞器或长寿命蛋白，并与溶酶体融合降解回收大分子以维持稳态的过程。","通路核心：mTORC1 抑制自噬起始，ULK1 与 LC3-II 为经典标志物","营养匮乏时 AMPK 激活并抑制 mTORC1，从而解除对自噬起始复合物的抑制。"',
  '"顺式作用元件与反式作用因子（Cis-elements & Trans-factors）","顺式作用元件是与被调控基因位于同一 DNA 分子上的调控序列（如启动子、增强子）；反式作用因子是可扩散结合这些序列的转录调控蛋白。","实验常考：EMSA 凝胶迁移与双荧光素酶报告基因验证结合活性","增强子作为典型顺式作用元件具有方向无关性与远距离调控特征。"',
].join('\n');

// ----------------------------------------------------------------------------
// HTML / LaTeX / Phonetic Normalization Utilities
// ----------------------------------------------------------------------------

const HTML_ENTITY_MAP: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#39': "'",
  '#x27': "'",
  mdash: '—',
  ndash: '–',
  hellip: '…',
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&([a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);/g, (full, entity: string) => {
      const lower = entity.toLowerCase();
      if (lower in HTML_ENTITY_MAP) {
        return HTML_ENTITY_MAP[lower];
      }
      if (lower.startsWith('#x')) {
        const code = Number.parseInt(lower.slice(2), 16);
        if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
          return String.fromCodePoint(code);
        }
      } else if (lower.startsWith('#')) {
        const code = Number.parseInt(lower.slice(1), 10);
        if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
          return String.fromCodePoint(code);
        }
      }
      return full;
    });
}

/**
 * Strip Anki HTML tags (`<b>`, `<br>`, `<div>`, `[sound:...]`, cloze markers, etc.)
 * while preserving readable text and inline `$...$` KaTeX math.
 */
export function stripAnkiHtml(raw: string): string {
  if (!raw) return '';
  let text = raw
    .replace(/\uFEFF/g, '')
    .replace(/\[sound:[^\]]*\]/gi, ' ')
    .replace(/\[anki:[^\]]*\]/gi, ' ')
    // Unwrap Anki cloze deletions {{c1::answer::hint}} -> answer
    .replace(/\{\{c\d+::([^:}]+)(?:::[^}]*)?\}\}/gi, '$1')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(?:div|p|li|tr|h[1-6])>/gi, ' ')
    .replace(/<[^>]+>/g, '');

  text = decodeHtmlEntities(text);

  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n{2,}/g, ' ')
    .replace(/\n/g, ' ')
    .trim();
}

/**
 * KaTeX Rule B: FlashcardItem.latex stores pure raw LaTeX with NO leading/trailing `$` or `$$`.
 */
export function stripOuterLatexDelimiters(raw: string): string {
  let s = raw.trim();
  if (!s) return '';
  if (s.startsWith('$$') && s.endsWith('$$') && s.length > 4) {
    s = s.slice(2, -2).trim();
  } else if (s.startsWith('$') && s.endsWith('$') && s.length > 2) {
    s = s.slice(1, -1).trim();
  } else if (s.startsWith('\\[') && s.endsWith('\\]') && s.length > 4) {
    s = s.slice(2, -2).trim();
  } else if (s.startsWith('\\(') && s.endsWith('\\)') && s.length > 4) {
    s = s.slice(2, -2).trim();
  }
  return s;
}

export function normalizeVocabFront(front: string): string {
  return front.trim().replace(/\s+/g, ' ').toLowerCase();
}

const IPA_BODY_RE =
  /^[a-zA-Zˈˌ'ːˑæɑɒɔəɛɜɪʊʌθðʃʒŋɾɹʔɡᵻɐʉɯɤɵœøɥʝʁʕɦɫɬɮɱɲɳɴɽʂʐʑçɟɢħʢʡɕʑ\s.,()-]+$/;

function isValidPhoneticBody(body: string, bracketChar: '/' | '['): boolean {
  const trimmed = body.trim();
  if (trimmed.length < 2 || trimmed.length > 48) return false;
  if (/[\u4e00-\u9fff]/.test(trimmed)) return false;
  if (/[0-9=\\$^_{}]/.test(trimmed)) return false;
  if (!IPA_BODY_RE.test(trimmed)) return false;
  // Avoid mistaking POS labels like "n./v." or uppercase tags like "[CET6]" / "[DNA]" / "[NJU]"
  if (/^(?:[a-z]{1,4}\.?\s*\/\s*)+[a-z]{1,4}\.?$/i.test(trimmed)) return false;
  if (bracketChar === '[' && /^[A-Z\s._-]+$/.test(trimmed)) return false;
  // Require at least one lowercase letter or IPA symbol
  return /[a-zæɑɒɔəɛɜɪʊʌθðʃʒŋˈˌː]/.test(trimmed);
}

/**
 * Determine if an entire cell is a standalone `/phonetic/` or `[phonetic]` token.
 */
export function isStandalonePhonetic(cell: string): boolean {
  const s = cell.trim();
  if (s.length < 4 || s.length > 52) return false;
  if (s.startsWith('/') && s.endsWith('/')) {
    return isValidPhoneticBody(s.slice(1, -1), '/');
  }
  if (s.startsWith('[') && s.endsWith(']')) {
    return isValidPhoneticBody(s.slice(1, -1), '[');
  }
  return false;
}

/**
 * Auto-extract optional `/phonetic/` or `[phonetic]` from a string and return cleaned remainder.
 */
export function extractPhonetic(raw: string): { cleaned: string; phonetic?: string } {
  const text = raw.trim();
  if (!text) return { cleaned: '' };

  if (isStandalonePhonetic(text)) {
    return { cleaned: '', phonetic: text };
  }

  // Match /.../ or [...] surrounded by start/whitespace/punctuation (not inside URLs)
  const candidates = [
    { regex: /(?:^|[\s(（])(\/([^/\n]{2,48})\/)(?=$|[\s,.;)），。；])/g, bracket: '/' as const },
    { regex: /(?:^|[\s(（])(\[([^\]\n]{2,48})\])(?=$|[\s,.;)），。；])/g, bracket: '[' as const },
  ];

  for (const { regex, bracket } of candidates) {
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const fullToken = match[1];
      const inner = match[2];
      // Skip http:// or https:// fragments
      const prefixSlice = text.slice(Math.max(0, match.index - 6), match.index + 2);
      if (/https?:/i.test(prefixSlice)) continue;

      if (isValidPhoneticBody(inner, bracket)) {
        const tokenStart = match.index + match[0].indexOf(fullToken);
        const tokenEnd = tokenStart + fullToken.length;
        const cleaned = `${text.slice(0, tokenStart)} ${text.slice(tokenEnd)}`
          .replace(/\s+/g, ' ')
          .replace(/^\s*[,;，；]\s*/, '')
          .trim();
        return { cleaned, phonetic: fullToken.trim() };
      }
    }
  }

  return { cleaned: text };
}

// ----------------------------------------------------------------------------
// Delimited Row Parsing (TSV / CSV / Semicolon / ` - ` TXT)
// ----------------------------------------------------------------------------

interface HeaderColumnMap {
  front: number;
  back: number;
  phonetic?: number;
  secondaryMeaning?: number;
  example?: number;
  latex?: number;
}

const HEADER_ALIASES: Record<keyof HeaderColumnMap, Set<string>> = {
  front: new Set([
    'front',
    'word',
    'term',
    'vocab',
    'vocabulary',
    'question',
    'title',
    'name',
    '单词',
    '词条',
    '正面',
    '术语',
    '名词',
    '公式名',
  ]),
  back: new Set([
    'back',
    'meaning',
    'definition',
    'translation',
    'answer',
    'chinese',
    'zh',
    'explain',
    'explanation',
    '释义',
    '中文',
    '中文释义',
    '背面',
    '定义',
    '解析',
    '含义',
  ]),
  phonetic: new Set(['phonetic', 'ipa', 'pronunciation', 'uk', 'us', '音标', '注音', '读音']),
  secondaryMeaning: new Set([
    'secondary',
    'secondarymeaning',
    'secondary_meaning',
    'raremeaning',
    'note',
    'notes',
    '熟词僻义',
    '僻义',
    '引申义',
    '高频考点',
    '考点',
    '延展',
    '备注',
  ]),
  example: new Set([
    'example',
    'sentence',
    'examplesentence',
    'example_sentence',
    'context',
    'usage',
    '例句',
    '真题例句',
    '案例',
    '应用',
  ]),
  latex: new Set(['latex', 'formula', 'equation', 'math', '公式', '表达式']),
};

function detectHeaderMap(cells: string[]): HeaderColumnMap | null {
  if (cells.length < 2) return null;
  let front = -1;
  let back = -1;
  let phonetic: number | undefined;
  let secondaryMeaning: number | undefined;
  let example: number | undefined;
  let latex: number | undefined;
  let matchedCount = 0;

  cells.forEach((rawCell, idx) => {
    const key = stripAnkiHtml(rawCell).toLowerCase().replace(/[\s_-]+/g, '');
    const rawKey = stripAnkiHtml(rawCell).toLowerCase().trim();
    if (HEADER_ALIASES.front.has(key) || HEADER_ALIASES.front.has(rawKey)) {
      if (front === -1) front = idx;
      matchedCount += 1;
    } else if (HEADER_ALIASES.back.has(key) || HEADER_ALIASES.back.has(rawKey)) {
      if (back === -1) back = idx;
      matchedCount += 1;
    } else if (HEADER_ALIASES.phonetic.has(key) || HEADER_ALIASES.phonetic.has(rawKey)) {
      if (phonetic === undefined) phonetic = idx;
      matchedCount += 1;
    } else if (
      HEADER_ALIASES.secondaryMeaning.has(key) ||
      HEADER_ALIASES.secondaryMeaning.has(rawKey)
    ) {
      if (secondaryMeaning === undefined) secondaryMeaning = idx;
      matchedCount += 1;
    } else if (HEADER_ALIASES.example.has(key) || HEADER_ALIASES.example.has(rawKey)) {
      if (example === undefined) example = idx;
      matchedCount += 1;
    } else if (HEADER_ALIASES.latex.has(key) || HEADER_ALIASES.latex.has(rawKey)) {
      if (latex === undefined) latex = idx;
      matchedCount += 1;
    }
  });

  if (matchedCount >= 2 && front !== -1 && back !== -1) {
    return { front, back, phonetic, secondaryMeaning, example, latex };
  }
  return null;
}

/**
 * RFC-4180 quote-safe delimited parser for tab / comma / semicolon / pipe.
 */
function parseDelimitedMatrix(content: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];

    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      continue;
    }

    if (ch === delimiter) {
      row.push(field);
      field = '';
      continue;
    }

    if (ch === '\n') {
      row.push(field);
      if (row.some((c) => c.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
      continue;
    }

    field += ch;
  }

  row.push(field);
  if (row.some((c) => c.trim().length > 0)) {
    rows.push(row);
  }

  return rows;
}

const ANKI_DIRECTIVE_RE =
  /^#(?:separator|html|notetype|deck|tags|columns|guid)(?:\s*:|\s+column:)/i;

interface PreprocessedText {
  body: string;
  directiveDelimiter?: '\t' | ',' | ';' | '|';
}

function preprocessAnkiDirectives(rawText: string): PreprocessedText {
  const normalized = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const lines = normalized.split('\n');
  let directiveDelimiter: '\t' | ',' | ';' | '|' | undefined;
  let startIdx = 0;

  while (startIdx < lines.length) {
    const trimmed = lines[startIdx].trim();
    if (!trimmed) {
      startIdx += 1;
      continue;
    }
    if (ANKI_DIRECTIVE_RE.test(trimmed)) {
      const sepMatch = trimmed.match(/^#separator\s*:\s*(.+)$/i);
      if (sepMatch) {
        const val = sepMatch[1].trim().toLowerCase();
        if (val === 'tab' || val === '\\t') directiveDelimiter = '\t';
        else if (val === 'comma' || val === ',') directiveDelimiter = ',';
        else if (val === 'semicolon' || val === ';') directiveDelimiter = ';';
        else if (val === 'pipe' || val === '|') directiveDelimiter = '|';
      }
      startIdx += 1;
      continue;
    }
    break;
  }

  return {
    body: lines.slice(startIdx).join('\n'),
    directiveDelimiter,
  };
}

type DetectedDelimiter = '\t' | ',' | ';' | '|' | 'dash' | 'colon';

function detectDelimiter(
  body: string,
  preferredFormat?: 'tsv' | 'csv' | 'txt',
  directiveDelimiter?: '\t' | ',' | ';' | '|'
): { delimiter: DetectedDelimiter; resolvedFormat: 'tsv' | 'csv' | 'txt' } {
  if (directiveDelimiter) {
    const resolvedFormat =
      directiveDelimiter === '\t'
        ? 'tsv'
        : directiveDelimiter === ','
          ? 'csv'
          : 'txt';
    return { delimiter: directiveDelimiter, resolvedFormat };
  }

  const sampleLines = body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .slice(0, 20);

  if (sampleLines.length === 0) {
    return {
      delimiter: preferredFormat === 'csv' ? ',' : '\t',
      resolvedFormat: preferredFormat ?? 'txt',
    };
  }

  const countLines = (re: RegExp) => sampleLines.filter((l) => re.test(l)).length;
  const tabHits = countLines(/\t/);
  const commaHits = countLines(/,/);
  const semiHits = countLines(/;/);
  const dashHits = countLines(/\s+[-–—]\s+/);
  const pipeHits = countLines(/\s*\|\s*/);
  const colonHits = countLines(/\s+[:：]\s+|[:：]\s+/);

  if (tabHits > 0 && tabHits >= Math.ceil(sampleLines.length * 0.4)) {
    return { delimiter: '\t', resolvedFormat: 'tsv' };
  }
  if (preferredFormat === 'tsv' && tabHits > 0) {
    return { delimiter: '\t', resolvedFormat: 'tsv' };
  }
  if (preferredFormat === 'csv' && commaHits > 0) {
    return { delimiter: ',', resolvedFormat: 'csv' };
  }
  if (commaHits > 0 && commaHits >= Math.ceil(sampleLines.length * 0.5) && dashHits < commaHits) {
    return { delimiter: ',', resolvedFormat: 'csv' };
  }
  if (dashHits > 0 && dashHits >= Math.ceil(sampleLines.length * 0.4)) {
    return { delimiter: 'dash', resolvedFormat: preferredFormat ?? 'txt' };
  }
  if (semiHits > 0 && semiHits >= Math.ceil(sampleLines.length * 0.4)) {
    return { delimiter: ';', resolvedFormat: preferredFormat ?? 'csv' };
  }
  if (pipeHits > 0 && pipeHits >= Math.ceil(sampleLines.length * 0.4)) {
    return { delimiter: '|', resolvedFormat: preferredFormat ?? 'txt' };
  }
  if (colonHits > 0 && colonHits >= Math.ceil(sampleLines.length * 0.5)) {
    return { delimiter: 'colon', resolvedFormat: preferredFormat ?? 'txt' };
  }
  if (tabHits > 0) return { delimiter: '\t', resolvedFormat: 'tsv' };
  if (commaHits > 0) return { delimiter: ',', resolvedFormat: 'csv' };
  if (dashHits > 0) return { delimiter: 'dash', resolvedFormat: 'txt' };
  if (semiHits > 0) return { delimiter: ';', resolvedFormat: 'txt' };

  return { delimiter: '\t', resolvedFormat: preferredFormat ?? 'txt' };
}

function splitLooseTxtLine(line: string, delimiter: 'dash' | 'colon'): string[] {
  if (delimiter === 'dash') {
    const parts = line.split(/\s+[-–—]\s+/).map((p) => p.trim());
    if (parts.length >= 2) return parts;
  }
  if (delimiter === 'colon') {
    const match = line.match(/^(.+?)\s*[:：]\s+(.+)$/);
    if (match) return [match[1].trim(), match[2].trim()];
  }
  // Last-chance per-line fallback: tab, dash, semicolon, comma, or multi-space
  if (line.includes('\t')) return line.split('\t').map((p) => p.trim());
  const dashFallback = line.split(/\s+[-–—]\s+/).map((p) => p.trim());
  if (dashFallback.length >= 2) return dashFallback;
  if (line.includes(';')) return line.split(';').map((p) => p.trim());
  const wideSpace = line.split(/\s{2,}/).map((p) => p.trim());
  if (wideSpace.length >= 2) return wideSpace;
  return [line.trim()];
}

function looksLikeExampleSentence(text: string): boolean {
  const s = text.trim();
  if (!s) return false;
  if (/^(?:例句|真题例句|example|e\.g\.)\s*[:：]/i.test(s)) return true;
  if (/^(?:熟词僻义|僻义|考点|高频考点|辨析|南大)/i.test(s)) return false;
  const latinWords = s.match(/[A-Za-z]{2,}/g)?.length ?? 0;
  return latinWords >= 5 && /[.!?。！？]$/.test(s);
}

function looksLikeLatexExpression(text: string): boolean {
  const s = text.trim();
  if (!s) return false;
  return /\\(?:frac|lim|int|sum|sqrt|alpha|beta|gamma|theta|infty|to|partial|cdot|times|left|right)/.test(
    s
  );
}

function extractInlineSecondaryFromBack(back: string): {
  back: string;
  secondaryMeaning?: string;
} {
  const match = back.match(/(?:[;；。\s]|^)((?:真题)?熟词僻义\s*[:：]\s*.+)$/);
  if (!match) return { back };
  const secondary = match[1].trim();
  const idx = back.indexOf(secondary);
  const core = back
    .slice(0, idx)
    .replace(/[;；。\s]+$/, '')
    .trim();
  if (!core) return { back };
  return { back: core, secondaryMeaning: secondary };
}

function rowToPreviewItem(
  rawCells: string[],
  targetDeck: FlashcardDeckKind,
  headerMap: HeaderColumnMap | null
): { item?: VocabImportPreviewItem; error?: string } {
  const cells = rawCells.map((c) => stripAnkiHtml(c));
  while (cells.length > 0 && cells[cells.length - 1] === '') {
    cells.pop();
  }

  if (cells.length === 0) return {};

  let front = '';
  let back = '';
  let phonetic: string | undefined;
  let secondaryMeaning: string | undefined;
  let example: string | undefined;
  let latex: string | undefined;

  if (headerMap) {
    front = cells[headerMap.front] ?? '';
    back = cells[headerMap.back] ?? '';
    phonetic =
      headerMap.phonetic !== undefined ? cells[headerMap.phonetic] || undefined : undefined;
    secondaryMeaning =
      headerMap.secondaryMeaning !== undefined
        ? cells[headerMap.secondaryMeaning] || undefined
        : undefined;
    example =
      headerMap.example !== undefined ? cells[headerMap.example] || undefined : undefined;
    latex = headerMap.latex !== undefined ? cells[headerMap.latex] || undefined : undefined;
  } else {
    if (cells.length < 2) {
      const preview = cells[0].slice(0, 32);
      return { error: `缺少释义列，已跳过：「${preview}」` };
    }

    front = cells[0];
    let rest = cells.slice(1);

    // Check if column 2 is a standalone phonetic like /ɪkˈsplɔɪt/ or [ɪkˈsplɔɪt]
    if (rest.length >= 2 && isStandalonePhonetic(rest[0])) {
      phonetic = rest[0];
      rest = rest.slice(1);
    }

    back = rest[0] ?? '';
    const extras = rest.slice(1).filter((v) => v.length > 0);

    for (const extra of extras) {
      if (!phonetic && isStandalonePhonetic(extra)) {
        phonetic = extra;
        continue;
      }
      if (targetDeck === 'math_formula' && !latex && looksLikeLatexExpression(extra)) {
        latex = extra;
        continue;
      }
      if (/^(?:例句|真题例句|example)\s*[:：]/i.test(extra)) {
        example = extra.replace(/^(?:例句|真题例句|example)\s*[:：]\s*/i, '').trim();
        continue;
      }
      if (/^(?:熟词僻义|僻义|考点|高频考点|辨析|南大)/i.test(extra)) {
        secondaryMeaning = secondaryMeaning ? `${secondaryMeaning}；${extra}` : extra;
        continue;
      }
      if (!secondaryMeaning && !looksLikeExampleSentence(extra)) {
        secondaryMeaning = extra;
      } else if (!example) {
        example = extra;
      } else if (!secondaryMeaning) {
        secondaryMeaning = extra;
      }
    }
  }

  // Extract embedded phonetic from front or back if not yet set
  if (!phonetic) {
    const fromFront = extractPhonetic(front);
    if (fromFront.phonetic && fromFront.cleaned.length > 0) {
      front = fromFront.cleaned;
      phonetic = fromFront.phonetic;
    }
  }
  if (!phonetic) {
    const fromBack = extractPhonetic(back);
    if (fromBack.phonetic && fromBack.cleaned.length > 0) {
      back = fromBack.cleaned;
      phonetic = fromBack.phonetic;
    }
  }

  // Extract inline `熟词僻义：...` from back if not separately provided
  if (!secondaryMeaning && back) {
    const splitSec = extractInlineSecondaryFromBack(back);
    back = splitSec.back;
    secondaryMeaning = splitSec.secondaryMeaning;
  }

  front = front.trim();
  back = back.trim();
  phonetic = phonetic?.trim() || undefined;
  secondaryMeaning = secondaryMeaning?.trim() || undefined;
  example = example?.trim() || undefined;
  latex = latex ? stripOuterLatexDelimiters(latex) || undefined : undefined;

  if (!front) {
    return { error: `词条正面为空，已跳过（释义：「${back.slice(0, 24)}」）` };
  }
  if (!back) {
    return { error: `「${front.slice(0, 28)}」缺少背面释义，已跳过` };
  }

  return {
    item: {
      front,
      back,
      phonetic,
      secondaryMeaning,
      example,
      deck: targetDeck,
      latex,
    },
  };
}

function finalizeRowsIntoPreview(
  rows: string[][],
  meta: {
    format: 'apkg' | 'tsv' | 'csv' | 'txt';
    sourceFileName: string;
    targetDeck: FlashcardDeckKind;
    existingFlashcards: FlashcardItem[];
    initialErrors?: string[];
  }
): VocabImportPreview {
  const existingKeys = new Set(
    meta.existingFlashcards.map((card) => normalizeVocabFront(card.front))
  );
  const batchSeenKeys = new Set<string>();

  const errors: string[] = [...(meta.initialErrors ?? [])];
  const validItems: VocabImportPreviewItem[] = [];
  let duplicateCount = 0;

  let dataRows = rows;
  let headerMap: HeaderColumnMap | null = null;
  if (rows.length > 0) {
    const detected = detectHeaderMap(rows[0]);
    if (detected) {
      headerMap = detected;
      dataRows = rows.slice(1);
    }
  }

  const totalParsed = dataRows.length;

  dataRows.forEach((rawCells, idx) => {
    const lineNum = idx + (headerMap ? 2 : 1);
    const { item, error } = rowToPreviewItem(rawCells, meta.targetDeck, headerMap);
    if (error) {
      if (errors.length < 30) {
        errors.push(`第 ${lineNum} 行：${error}`);
      }
      return;
    }
    if (!item) return;

    const normKey = normalizeVocabFront(item.front);
    if (existingKeys.has(normKey) || batchSeenKeys.has(normKey)) {
      duplicateCount += 1;
      return;
    }

    batchSeenKeys.add(normKey);
    validItems.push(item);
  });

  if (dataRows.length > 0 && errors.length === 30) {
    errors.push('提示条数较多，仅展示前 30 条解析告警。');
  }

  return {
    format: meta.format,
    sourceFileName: meta.sourceFileName,
    totalParsed,
    validItems,
    duplicateCount,
    errors,
  };
}

function inferFormatFromFileName(fileName?: string): 'tsv' | 'csv' | 'txt' | undefined {
  if (!fileName) return undefined;
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.tsv')) return 'tsv';
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.txt')) return 'txt';
  return undefined;
}

/**
 * Parse TSV / CSV / TXT raw text into a validated, deduplicated `VocabImportPreview`.
 */
export function buildVocabImportPreview(
  rawText: string,
  options: BuildVocabImportOptions = {}
): VocabImportPreview {
  const targetDeck = options.targetDeck ?? 'english_vocab';
  const existingFlashcards = options.existingFlashcards ?? [];
  const sourceFileName = options.sourceFileName ?? 'pasted-vocab.txt';
  const preferredFormat = options.format ?? inferFormatFromFileName(sourceFileName);

  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return {
      format: preferredFormat ?? 'tsv',
      sourceFileName,
      totalParsed: 0,
      validItems: [],
      duplicateCount: 0,
      errors: [],
    };
  }

  const { body, directiveDelimiter } = preprocessAnkiDirectives(rawText);
  const { delimiter, resolvedFormat } = detectDelimiter(
    body,
    preferredFormat,
    directiveDelimiter
  );

  let rows: string[][];
  if (delimiter === '\t' || delimiter === ',' || delimiter === ';' || delimiter === '|') {
    rows = parseDelimitedMatrix(body, delimiter);
  } else {
    rows = body
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !ANKI_DIRECTIVE_RE.test(line))
      .map((line) => splitLooseTxtLine(line, delimiter));
  }

  return finalizeRowsIntoPreview(rows, {
    format: resolvedFormat,
    sourceFileName,
    targetDeck,
    existingFlashcards,
  });
}

// ----------------------------------------------------------------------------
// Pure-JS .apkg ZIP Reader & SQLite/UTF-8 Note Field Extractor
// ----------------------------------------------------------------------------

interface ZipEntry {
  fileName: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  compressedData: Uint8Array;
}

const ZIP_LOCAL_SIG = 0x04034b50;
const ZIP_CENTRAL_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;

function readZipEntries(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const entries: ZipEntry[] = [];

  if (bytes.byteLength < 22) return entries;

  // Locate End of Central Directory (EOCD) scanning backward
  const minEocdOffset = Math.max(0, bytes.byteLength - 65557);
  let eocdOffset = -1;
  for (let i = bytes.byteLength - 22; i >= minEocdOffset; i -= 1) {
    if (view.getUint32(i, true) === ZIP_EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset !== -1) {
    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const centralDirOffset = view.getUint32(eocdOffset + 16, true);
    let offset = centralDirOffset;

    for (let idx = 0; idx < totalEntries && offset + 46 <= bytes.byteLength; idx += 1) {
      if (view.getUint32(offset, true) !== ZIP_CENTRAL_SIG) break;

      const compressionMethod = view.getUint16(offset + 10, true);
      const compressedSize = view.getUint32(offset + 20, true);
      const uncompressedSize = view.getUint32(offset + 24, true);
      const fileNameLen = view.getUint16(offset + 28, true);
      const extraLen = view.getUint16(offset + 30, true);
      const commentLen = view.getUint16(offset + 32, true);
      const localHeaderOffset = view.getUint32(offset + 42, true);

      const fileName = decoder.decode(
        bytes.subarray(offset + 46, Math.min(bytes.byteLength, offset + 46 + fileNameLen))
      );

      if (
        localHeaderOffset + 30 <= bytes.byteLength &&
        view.getUint32(localHeaderOffset, true) === ZIP_LOCAL_SIG
      ) {
        const localNameLen = view.getUint16(localHeaderOffset + 26, true);
        const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        const dataEnd = Math.min(bytes.byteLength, dataStart + compressedSize);
        entries.push({
          fileName,
          compressionMethod,
          compressedSize,
          uncompressedSize,
          compressedData: bytes.subarray(dataStart, dataEnd),
        });
      }

      offset += 46 + fileNameLen + extraLen + commentLen;
    }

    if (entries.length > 0) return entries;
  }

  // Fallback: scan Local File Headers linearly
  let offset = 0;
  while (offset + 30 <= bytes.byteLength) {
    if (view.getUint32(offset, true) !== ZIP_LOCAL_SIG) break;
    const compressionMethod = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const uncompressedSize = view.getUint32(offset + 22, true);
    const fileNameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const fileName = decoder.decode(
      bytes.subarray(offset + 30, Math.min(bytes.byteLength, offset + 30 + fileNameLen))
    );
    const dataStart = offset + 30 + fileNameLen + extraLen;
    if (compressedSize === 0 && compressionMethod !== 0) break;
    const dataEnd = Math.min(bytes.byteLength, dataStart + compressedSize);
    entries.push({
      fileName,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      compressedData: bytes.subarray(dataStart, dataEnd),
    });
    offset = dataEnd;
  }

  return entries;
}

async function inflateDeflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('UNSUPPORTED_DECOMPRESSION_STREAM');
  }
  const safeCopy = new Uint8Array(compressed.byteLength);
  safeCopy.set(compressed);

  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const writePromise = writer.write(safeCopy).then(() => writer.close());

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let totalLen = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      totalLen += value.byteLength;
    }
  }
  await writePromise;

  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return out;
}

function readSqliteVarint(
  bytes: Uint8Array,
  offset: number,
  limit: number
): { value: number; length: number } {
  let value = 0;
  for (let i = 0; i < 9 && offset + i < limit; i += 1) {
    const b = bytes[offset + i];
    if (i === 8) {
      value = value * 256 + b;
      return { value, length: 9 };
    }
    value = value * 128 + (b & 0x7f);
    if ((b & 0x80) === 0) {
      return { value, length: i + 1 };
    }
  }
  return { value, length: 1 };
}

function sqliteSerialTypeByteLength(serialType: number): number {
  if (serialType === 0 || serialType === 8 || serialType === 9) return 0;
  if (serialType === 1) return 1;
  if (serialType === 2) return 2;
  if (serialType === 3) return 3;
  if (serialType === 4) return 4;
  if (serialType === 5) return 6;
  if (serialType === 6 || serialType === 7) return 8;
  if (serialType >= 12) {
    return serialType % 2 === 0 ? (serialType - 12) / 2 : (serialType - 13) / 2;
  }
  return 0;
}

const ANKI_UPDATE_STUB_RE =
  /please update to the latest anki version|ankiweb\.net\/shared\/info|your anki version is too old/i;

function isLikelyAnkiNoteFieldPayload(text: string): boolean {
  if (!text.includes('\x1f')) return false;
  if (text.length < 3 || text.length > 20000) return false;
  // Filter out SQLite schema statements or JSON config blobs
  if (/^\s*(?:CREATE\s+TABLE|CREATE\s+INDEX|\{".+":)/i.test(text)) return false;
  const parts = text.split('\x1f').map((p) => stripAnkiHtml(p));
  const nonEmpty = parts.filter((p) => p.length > 0);
  if (nonEmpty.length < 2) return false;
  // Exclude replacement-char corrupted binary chunks
  const badChars = (text.match(/\uFFFD/g) ?? []).length;
  if (badChars > 2) return false;
  return true;
}

/**
 * Extract `\x1f`-separated Anki note rows from a classic `.anki2` / `.anki21` SQLite payload
 * (supports real SQLite B-tree leaf pages AND plain UTF-8 `\x1f` payloads).
 */
function extractNoteRowsFromAnkiPayload(payload: Uint8Array): {
  rows: string[][];
  sawAnkiUpdateStub: boolean;
} {
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const headerMagic = decoder.decode(payload.subarray(0, 16));
  const seenPayloads = new Set<string>();
  const rows: string[][] = [];
  let sawAnkiUpdateStub = false;

  const pushCandidate = (candidate: string) => {
    if (ANKI_UPDATE_STUB_RE.test(candidate)) {
      sawAnkiUpdateStub = true;
      return;
    }
    if (!isLikelyAnkiNoteFieldPayload(candidate)) return;
    const key = candidate.trim();
    if (seenPayloads.has(key)) return;
    seenPayloads.add(key);
    rows.push(candidate.split('\x1f'));
  };

  if (headerMagic === 'SQLite format 3\u0000' && payload.byteLength >= 100) {
    const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
    const rawPageSize = view.getUint16(16, false);
    const pageSize = rawPageSize === 1 ? 65536 : rawPageSize;

    if (pageSize >= 512 && pageSize <= 65536) {
      const totalPages = Math.floor(payload.byteLength / pageSize);

      for (let pageIdx = 0; pageIdx < totalPages; pageIdx += 1) {
        const pageStart = pageIdx * pageSize;
        const pageEnd = Math.min(payload.byteLength, pageStart + pageSize);
        const hdrOffset = pageStart + (pageIdx === 0 ? 100 : 0);
        if (hdrOffset + 8 > pageEnd) continue;

        const pageType = payload[hdrOffset];
        // 0x0D = Leaf Table B-Tree Page
        if (pageType !== 0x0d) continue;

        const cellCount = view.getUint16(hdrOffset + 3, false);
        const cellPtrBase = hdrOffset + 8;

        for (let c = 0; c < cellCount; c += 1) {
          const ptrPos = cellPtrBase + c * 2;
          if (ptrPos + 2 > pageEnd) break;
          const cellRel = view.getUint16(ptrPos, false);
          const cellStart = pageStart + cellRel;
          if (cellStart < hdrOffset + 8 || cellStart >= pageEnd) continue;

          const pSize = readSqliteVarint(payload, cellStart, pageEnd);
          const rowId = readSqliteVarint(payload, cellStart + pSize.length, pageEnd);
          const recordStart = cellStart + pSize.length + rowId.length;
          if (recordStart >= pageEnd) continue;

          const recHdr = readSqliteVarint(payload, recordStart, pageEnd);
          const recHdrEnd = recordStart + recHdr.value;
          if (recHdr.value <= 0 || recHdrEnd > pageEnd) continue;

          const serialTypes: number[] = [];
          let stPos = recordStart + recHdr.length;
          while (stPos < recHdrEnd && serialTypes.length < 32) {
            const st = readSqliteVarint(payload, stPos, recHdrEnd);
            serialTypes.push(st.value);
            stPos += st.length;
          }

          let bodyPos = recHdrEnd;
          for (const st of serialTypes) {
            const colLen = sqliteSerialTypeByteLength(st);
            if (bodyPos >= pageEnd) break;
            const available = Math.min(colLen, pageEnd - bodyPos);
            // Odd serialType >= 13 => UTF-8 TEXT column
            if (st >= 13 && st % 2 === 1 && available >= 3) {
              const colBytes = payload.subarray(bodyPos, bodyPos + available);
              // Fast pre-check for 0x1F byte before decoding
              if (colBytes.includes(0x1f)) {
                const decoded = decoder.decode(colBytes);
                pushCandidate(decoded);
              }
            }
            bodyPos += colLen;
          }
        }
      }
    }
  } else {
    // Non-SQLite UTF-8 payload fallback (e.g. lightweight `.anki2` text stream)
    const text = decoder.decode(payload);
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      pushCandidate(line);
    }
  }

  return { rows, sawAnkiUpdateStub };
}

const ZSTD_ANKI21B_GUIDE =
  '检测到新版 Anki Zstd 压缩牌组（collection.anki21b）。纯前端离线环境暂不直接解压 Zstd 数据库，请在 Anki 桌面端打开该牌组 → 点击「文件 → 导出」→ 导出格式选择「纯文本笔记（Notes in Plain Text, .txt / .tsv）」→ 将导出的文件拖入此处即可 1 秒无损导入。';

/**
 * Inspect and extract cards from an Anki `.apkg` ZIP archive purely in JS.
 */
export async function parseApkgBuffer(
  input: ArrayBuffer | Uint8Array,
  options: ParseApkgOptions = {}
): Promise<VocabImportPreview> {
  const targetDeck = options.targetDeck ?? 'english_vocab';
  const existingFlashcards = options.existingFlashcards ?? [];
  const sourceFileName = options.sourceFileName ?? 'deck.apkg';
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);

  const entries = readZipEntries(bytes);
  if (entries.length === 0) {
    return {
      format: 'apkg',
      sourceFileName,
      totalParsed: 0,
      validItems: [],
      duplicateCount: 0,
      errors: [
        '未能识别为有效的 .apkg（ZIP）归档文件。请确认文件完整，或在 Anki 中导出「Notes in Plain Text (.txt/.tsv)」后导入。',
      ],
    };
  }

  const entryByBaseName = new Map<string, ZipEntry>();
  for (const entry of entries) {
    const base = entry.fileName.split('/').pop()?.toLowerCase() ?? entry.fileName.toLowerCase();
    entryByBaseName.set(base, entry);
  }

  const hasAnki21b = entryByBaseName.has('collection.anki21b');
  const classicEntry =
    entryByBaseName.get('collection.anki21') ?? entryByBaseName.get('collection.anki2');

  if (!classicEntry) {
    return {
      format: 'apkg',
      sourceFileName,
      totalParsed: 0,
      validItems: [],
      duplicateCount: 0,
      errors: [
        hasAnki21b
          ? ZSTD_ANKI21B_GUIDE
          : '压缩包中未找到 Anki 牌组数据库（collection.anki21 / collection.anki2）。请在 Anki 导出「Notes in Plain Text (.txt/.tsv)」后导入。',
      ],
    };
  }

  let dbBytes: Uint8Array;
  try {
    if (classicEntry.compressionMethod === 0) {
      dbBytes = classicEntry.compressedData;
    } else if (classicEntry.compressionMethod === 8) {
      dbBytes = await inflateDeflateRaw(classicEntry.compressedData);
    } else {
      return {
        format: 'apkg',
        sourceFileName,
        totalParsed: 0,
        validItems: [],
        duplicateCount: 0,
        errors: [
          hasAnki21b
            ? ZSTD_ANKI21B_GUIDE
            : `该 .apkg 使用了非标准压缩算法（Method ${classicEntry.compressionMethod}）。请在 Anki 导出「Notes in Plain Text (.txt/.tsv)」后导入。`,
        ],
      };
    }
  } catch {
    return {
      format: 'apkg',
      sourceFileName,
      totalParsed: 0,
      validItems: [],
      duplicateCount: 0,
      errors: [
        hasAnki21b
          ? ZSTD_ANKI21B_GUIDE
          : '解压 .apkg 内部数据库失败，请在 Anki 中导出「Notes in Plain Text (.txt/.tsv)」后导入。',
      ],
    };
  }

  const { rows, sawAnkiUpdateStub } = extractNoteRowsFromAnkiPayload(dbBytes);

  if (rows.length === 0) {
    return {
      format: 'apkg',
      sourceFileName,
      totalParsed: 0,
      validItems: [],
      duplicateCount: 0,
      errors: [
        hasAnki21b || sawAnkiUpdateStub
          ? ZSTD_ANKI21B_GUIDE
          : '已解压 .apkg 数据库，但未提取到可读的文本笔记字段。建议在 Anki 导出「Notes in Plain Text (.txt/.tsv)」后导入。',
      ],
    };
  }

  return finalizeRowsIntoPreview(rows, {
    format: 'apkg',
    sourceFileName,
    targetDeck,
    existingFlashcards,
  });
}

/**
 * Convenience file entry point for browser `<input type="file">` & drag-and-drop.
 */
export async function parseVocabFile(
  file: File,
  options: { targetDeck?: FlashcardDeckKind; existingFlashcards?: FlashcardItem[] } = {}
): Promise<VocabImportPreview> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.apkg')) {
    const buffer = await file.arrayBuffer();
    return parseApkgBuffer(buffer, {
      targetDeck: options.targetDeck,
      existingFlashcards: options.existingFlashcards,
      sourceFileName: file.name,
    });
  }

  const text = await file.text();
  return buildVocabImportPreview(text, {
    targetDeck: options.targetDeck,
    existingFlashcards: options.existingFlashcards,
    sourceFileName: file.name,
    format: inferFormatFromFileName(file.name),
  });
}
