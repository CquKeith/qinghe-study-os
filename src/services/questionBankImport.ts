import katex from 'katex';
import type {
  Course,
  Question,
  QuestionBankImportPreview,
  QuestionBankImportValidationError,
  QuestionSubjectKind,
  QuestionType,
} from '../types';

export type QuestionBankImportFormat = 'json' | 'markdown' | 'csv';

export interface QuestionBankImportOptions {
  defaultCourseId: string;
  defaultNodeId: string;
  defaultSourceTag?: string;
  existingQuestions: Question[];
  validCourseIds: Set<string>;
  validNodeIds: Set<string>;
  nodeToCourseMap?: Map<string, string>;
}

interface RawQuestionCandidate {
  index: number;
  id?: string;
  type?: string;
  courseId?: string;
  nodeId?: string;
  sourceTag?: string;
  yearTag?: string;
  prompt?: string;
  options?: string[];
  correctAnswer?: string | string[];
  explanation?: string;
  difficulty?: number | string;
  gradingRubric?: string[];
  rubricKeywords?: string[];
  subjectKind?: string;
}

type MathSegment =
  | { type: 'text'; value: string }
  | { type: 'inline'; value: string }
  | { type: 'block'; value: string };

const MATH_HINT_RE = /[\\^_{}=<>+\-*/∫∑∏√∞±×÷≤≥≠≈→←↔∂∇]/;

const VALID_OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

const TYPE_ALIAS_MAP: Record<string, QuestionType> = {
  single: 'single',
  single_choice: 'single',
  singlechoice: 'single',
  choice: 'single',
  '单选': 'single',
  '单选题': 'single',
  '单项选择题': 'single',
  multi: 'multi',
  multiple: 'multi',
  multi_choice: 'multi',
  multichoice: 'multi',
  '多选': 'multi',
  '多选题': 'multi',
  '多项选择题': 'multi',
  short_answer: 'short_answer',
  shortanswer: 'short_answer',
  short: 'short_answer',
  subjective: 'short_answer',
  calculation: 'short_answer',
  '简答': 'short_answer',
  '简答题': 'short_answer',
  '解答': 'short_answer',
  '解答题': 'short_answer',
  '计算': 'short_answer',
  '计算题': 'short_answer',
  '计算推导': 'short_answer',
  '填空': 'short_answer',
  '填空题': 'short_answer',
  feynman: 'feynman',
  essay: 'feynman',
  proof: 'feynman',
  translation: 'feynman',
  '费曼': 'feynman',
  '费曼题': 'feynman',
  '证明': 'feynman',
  '证明题': 'feynman',
  '写作': 'feynman',
  '翻译': 'feynman',
};

const NODE_PREFIX_TO_COURSE: Array<{ prefix: string; courseId: string }> = [
  { prefix: 'node-m2-', courseId: 'course-math2' },
  { prefix: 'node-e1-', courseId: 'course-eng1' },
  { prefix: 'node-bio-', courseId: 'course-nju-bio' },
  { prefix: 'node-pol-', courseId: 'course-politics' },
];

const COURSE_DEFAULT_NODE: Record<string, string> = {
  'course-math2': 'node-m2-1',
  'course-eng1': 'node-e1-1',
  'course-nju-bio': 'node-bio-1',
  'course-politics': 'node-pol-1',
};

export function stripRawBoldMarkdown(input: string): string {
  if (!input) return '';
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\*\*([^*]+?)\*\*/g, '$1')
    .replace(/\*\*/g, '')
    .trim();
}

export function normalizePromptForDedup(prompt: string): string {
  return stripRawBoldMarkdown(prompt)
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[，。！？、；：“”‘’（）《》【】]/g, '')
    .trim();
}

function stableShortHash(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function truncatePreview(text: string, maxLen = 42): string {
  const clean = stripRawBoldMarkdown(text).replace(/\s+/g, ' ');
  if (!clean) return '（题干为空）';
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

function isEscaped(source: string, index: number): boolean {
  let backslashes = 0;
  let pos = index - 1;
  while (pos >= 0 && source[pos] === '\\') {
    backslashes += 1;
    pos -= 1;
  }
  return backslashes % 2 === 1;
}

function tokenizeMathForValidation(input: string): MathSegment[] {
  const segments: MathSegment[] = [];
  let textBuf = '';
  let i = 0;
  const len = input.length;

  const flushText = () => {
    if (textBuf.length > 0) {
      segments.push({ type: 'text', value: textBuf });
      textBuf = '';
    }
  };

  while (i < len) {
    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '$') {
      textBuf += '\\$';
      i += 2;
      continue;
    }

    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '[') {
      let closeIdx = -1;
      let searchPos = i + 2;
      while (searchPos < len - 1) {
        if (
          input[searchPos] === '\\' &&
          input[searchPos + 1] === ']' &&
          !isEscaped(input, searchPos)
        ) {
          closeIdx = searchPos;
          break;
        }
        searchPos += 1;
      }
      if (closeIdx > i + 2) {
        const expr = input.slice(i + 2, closeIdx).trim();
        if (expr.length > 0) {
          flushText();
          segments.push({ type: 'block', value: expr });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '(') {
      let closeIdx = -1;
      let searchPos = i + 2;
      while (searchPos < len - 1) {
        if (input[searchPos] === '\n' || input[searchPos] === '\r') {
          break;
        }
        if (
          input[searchPos] === '\\' &&
          input[searchPos + 1] === ')' &&
          !isEscaped(input, searchPos)
        ) {
          closeIdx = searchPos;
          break;
        }
        searchPos += 1;
      }
      if (closeIdx > i + 2) {
        const expr = input.slice(i + 2, closeIdx).trim();
        if (expr.length > 0) {
          flushText();
          segments.push({ type: 'inline', value: expr });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    if (input[i] === '$' && i + 1 < len && input[i + 1] === '$') {
      let closeIdx = -1;
      let searchPos = i + 2;
      while (searchPos < len - 1) {
        if (
          input[searchPos] === '$' &&
          input[searchPos + 1] === '$' &&
          !isEscaped(input, searchPos)
        ) {
          closeIdx = searchPos;
          break;
        }
        searchPos += 1;
      }
      if (closeIdx > i + 2) {
        const expr = input.slice(i + 2, closeIdx).trim();
        if (expr.length > 0) {
          flushText();
          segments.push({ type: 'block', value: expr });
          i = closeIdx + 2;
          continue;
        }
      }
      textBuf += '$$';
      i += 2;
      continue;
    }

    if (input[i] === '$') {
      const nextChar = input[i + 1];
      if (nextChar && nextChar !== '\n' && nextChar !== '\r' && nextChar !== '$') {
        let closeIdx = -1;
        let searchPos = i + 1;
        while (searchPos < len) {
          const ch = input[searchPos];
          if (ch === '\n' || ch === '\r') {
            break;
          }
          if (
            ch === '$' &&
            !isEscaped(input, searchPos) &&
            input[searchPos + 1] !== '$'
          ) {
            const afterChar = input[searchPos + 1];
            const inner = input.slice(i + 1, searchPos);
            const trimmed = inner.trim();
            const followedByDigit =
              afterChar !== undefined && /[0-9]/.test(afterChar);
            const strictInline =
              trimmed.length > 0 &&
              !/^\s/.test(inner) &&
              !/\s$/.test(inner) &&
              !followedByDigit;
            const spacedMathInline =
              trimmed.length > 0 &&
              !followedByDigit &&
              MATH_HINT_RE.test(trimmed) &&
              !/^\d[\d,.]*\s+[A-Za-z]/.test(trimmed);

            if (strictInline || spacedMathInline) {
              closeIdx = searchPos;
              break;
            }
          }
          searchPos += 1;
        }

        if (closeIdx > i + 1) {
          const expr = input.slice(i + 1, closeIdx).trim();
          flushText();
          segments.push({ type: 'inline', value: expr });
          i = closeIdx + 1;
          continue;
        }
      }

      textBuf += '$';
      i += 1;
      continue;
    }

    textBuf += input[i];
    i += 1;
  }

  flushText();
  return segments;
}

/**
 * Validates every math block/inline expression in mixed prose via live KaTeX
 * (`throwOnError: true`) AND flags unclosed `$` / `$$` / `\(` / `\[` delimiters.
 * Returns null if clean, or a human-readable error string if invalid.
 */
export function validateLatexInText(text: string): string | null {
  if (!text) return null;
  const segments = tokenizeMathForValidation(text);

  for (const seg of segments) {
    if (seg.type === 'text') {
      const unescaped = seg.value.replace(/\\\$/g, '');
      if (unescaped.includes('$$')) {
        return '存在未闭合的 $$ 块级公式分隔符';
      }
      if (/\\\[/.test(unescaped) || /\\\(/.test(unescaped)) {
        return '存在未闭合的 \\(...\\) 或 \\[...\\] 公式分隔符';
      }
      // Flag stray unescaped `$` unless it clearly represents currency like `$50` or `$1,200.50`
      for (let idx = 0; idx < unescaped.length; idx += 1) {
        if (unescaped[idx] !== '$') continue;
        const tail = unescaped.slice(idx);
        const isCurrency =
          /^\$\d[\d,.]*(?=$|[\s,.;:!?)\]}，。；：！？）]|(?:k|K|m|M|b|B|%|美元|美金|万|亿))/.test(
            tail
          );
        if (!isCurrency) {
          return '存在未闭合的 $ 行内公式分隔符（若需字面美元符号请使用 \\$）';
        }
      }
      continue;
    }

    try {
      katex.renderToString(seg.value, {
        displayMode: seg.type === 'block',
        throwOnError: true,
        strict: false,
        trust: false,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message.replace(/^KaTeX parse error:\s*/i, '')
          : 'LaTeX 公式语法错误';
      return `KaTeX 公式错误（${seg.value.slice(0, 32)}）：${msg}`;
    }
  }

  return null;
}

function normalizeQuestionType(raw?: string): QuestionType | null {
  if (!raw) return null;
  const key = stripRawBoldMarkdown(raw).toLowerCase().replace(/\s+/g, '');
  return TYPE_ALIAS_MAP[key] || null;
}

function inferSubjectKind(
  courseId: string,
  explicit?: string
): QuestionSubjectKind {
  const validKinds: QuestionSubjectKind[] = [
    'math2',
    'english1',
    'biology',
    'politics',
    'general',
  ];
  if (explicit && validKinds.includes(explicit as QuestionSubjectKind)) {
    return explicit as QuestionSubjectKind;
  }
  if (courseId === 'course-math2') return 'math2';
  if (courseId === 'course-eng1') return 'english1';
  if (courseId === 'course-nju-bio') return 'biology';
  if (courseId === 'course-politics') return 'politics';
  return 'general';
}

function normalizeOptions(rawOptions: string[]): {
  options: string[];
  keys: string[];
  error?: string;
} {
  const cleaned = rawOptions
    .map((o) => stripRawBoldMarkdown(o))
    .filter((o) => o.length > 0);

  if (cleaned.length < 2) {
    return {
      options: [],
      keys: [],
      error: '选择题至少需要 2 个非空选项（如 A / B / C / D）',
    };
  }
  if (cleaned.length > VALID_OPTION_LETTERS.length) {
    return {
      options: [],
      keys: [],
      error: `选择题最多支持 ${VALID_OPTION_LETTERS.length} 个选项（A-F）`,
    };
  }

  const normalized: string[] = [];
  const keys: string[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < cleaned.length; i += 1) {
    const item = cleaned[i];
    const match = item.match(/^([A-Fa-f])[.、:：)\）\s]+([\s\S]+)$/);
    const letter = match
      ? match[1].toUpperCase()
      : VALID_OPTION_LETTERS[i];
    const body = match ? match[2].trim() : item;

    if (!body) {
      return {
        options: [],
        keys: [],
        error: `选项 ${letter} 内容为空`,
      };
    }
    if (seenKeys.has(letter)) {
      return {
        options: [],
        keys: [],
        error: `存在重复选项键 "${letter}"`,
      };
    }
    seenKeys.add(letter);
    keys.push(letter);
    normalized.push(`${letter}. ${body}`);
  }

  return { options: normalized, keys };
}

function normalizeSingleAnswer(
  raw: string | string[] | undefined,
  optionKeys: string[]
): { answer?: string; error?: string } {
  const keySet = new Set(optionKeys);
  const rawStr = Array.isArray(raw)
    ? raw.map((v) => stripRawBoldMarkdown(String(v))).filter(Boolean).join(',')
    : stripRawBoldMarkdown(String(raw ?? ''));

  if (!rawStr) {
    return { error: '单选题缺少正确选项答案（如 A / B / C / D）' };
  }

  // Exact single letter or "B. ..." format
  const exactLetter = rawStr.match(/^([A-Fa-f])$/);
  const prefixedLetter = rawStr.match(/^([A-Fa-f])[.、:：)\）\s]/);
  const letter = exactLetter
    ? exactLetter[1].toUpperCase()
    : prefixedLetter && !/^[A-Fa-f]\s*[,，、;；\s]+[A-Fa-f]/.test(rawStr)
      ? prefixedLetter[1].toUpperCase()
      : null;

  if (!letter) {
    return {
      error: `单选题答案 "${rawStr}" 格式无效（仅允许单个选项字母，如 ${optionKeys.join('/')}）`,
    };
  }
  if (!keySet.has(letter)) {
    return {
      error: `单选题答案 "${letter}" 不在当前选项键 [${optionKeys.join(', ')}] 中`,
    };
  }
  return { answer: letter };
}

function normalizeMultiAnswer(
  raw: string | string[] | undefined,
  optionKeys: string[]
): { answer?: string[]; error?: string } {
  const keySet = new Set(optionKeys);
  let tokens: string[] = [];

  if (Array.isArray(raw)) {
    tokens = raw
      .map((item) => stripRawBoldMarkdown(String(item)))
      .filter(Boolean);
  } else {
    const cleaned = stripRawBoldMarkdown(String(raw ?? ''));
    if (!cleaned) {
      return { error: '多选题缺少正确选项答案（如 A,B,C）' };
    }
    if (/^[A-Fa-f]{2,6}$/.test(cleaned)) {
      tokens = cleaned.split('');
    } else {
      tokens = cleaned
        .split(/[\s,，、;；/|]+/)
        .map((t) => t.trim())
        .filter(Boolean);
    }
  }

  if (tokens.length === 0) {
    return { error: '多选题缺少正确选项答案' };
  }

  const letters: string[] = [];
  const seen = new Set<string>();

  for (const tok of tokens) {
    const cleanTok = tok.replace(/[.、:：)\）]+$/, '');
    if (!/^[A-Fa-f]$/.test(cleanTok)) {
      return {
        error: `多选题答案包含无效选项标识 "${tok}"（有效选项：[${optionKeys.join(', ')}]）`,
      };
    }
    const upper = cleanTok.toUpperCase();
    if (!keySet.has(upper)) {
      return {
        error: `多选题答案 "${upper}" 不在当前选项键 [${optionKeys.join(', ')}] 中`,
      };
    }
    if (!seen.has(upper)) {
      seen.add(upper);
      letters.push(upper);
    }
  }

  letters.sort();
  return { answer: letters };
}

function parseDifficulty(raw: number | string | undefined): 1 | 2 | 3 | 4 | 5 {
  const n = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? ''), 10);
  if (Number.isFinite(n) && n >= 1 && n <= 5) {
    return Math.round(n) as 1 | 2 | 3 | 4 | 5;
  }
  return 3;
}

function extractYearTag(explicit?: string, sourceTag?: string): string | undefined {
  const cleanExplicit = explicit ? stripRawBoldMarkdown(explicit) : '';
  if (cleanExplicit) return cleanExplicit;
  if (sourceTag) {
    const match = sourceTag.match(/(20\d{2})/);
    if (match) return match[1];
  }
  return undefined;
}

function parseStringList(value: unknown): string[] | undefined {
  if (Array.isArray(value)) {
    const list = value
      .map((item) => stripRawBoldMarkdown(String(item ?? '')))
      .filter(Boolean);
    return list.length > 0 ? list : undefined;
  }
  if (typeof value === 'string') {
    const list = value
      .split(/[;\n；|]+/)
      .map((item) => stripRawBoldMarkdown(item))
      .filter(Boolean);
    return list.length > 0 ? list : undefined;
  }
  return undefined;
}

function stripCodeFence(rawText: string): string {
  const trimmed = rawText.trim().replace(/^\uFEFF/, '');
  const fenceMatch = trimmed.match(/^```(?:json|JSON)?\s*\n([\s\S]*?)\n```\s*$/);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

// ============================================================================
// Format 1: JSON Parser
// ============================================================================

function parseJsonCandidates(rawText: string): {
  candidates: RawQuestionCandidate[];
  batchSourceTag?: string;
  batchCourseId?: string;
  batchNodeId?: string;
  fatalError?: string;
} {
  const cleaned = stripCodeFence(rawText);
  if (!cleaned) return { candidates: [] };

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const message = err instanceof Error ? err.message : '无法解析 JSON';
    return {
      candidates: [],
      fatalError: `JSON 语法错误：${message}`,
    };
  }

  let items: unknown[] = [];
  let batchSourceTag: string | undefined;
  let batchCourseId: string | undefined;
  let batchNodeId: string | undefined;

  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.sourceTag === 'string') batchSourceTag = obj.sourceTag;
    else if (typeof obj.label === 'string') batchSourceTag = obj.label;
    else if (typeof obj.pack === 'string') batchSourceTag = obj.pack;

    if (typeof obj.courseId === 'string') batchCourseId = obj.courseId;
    if (typeof obj.nodeId === 'string') batchNodeId = obj.nodeId;

    if (Array.isArray(obj.questions)) {
      items = obj.questions;
    } else if (Array.isArray(obj.items)) {
      items = obj.items;
    } else if (
      typeof obj.prompt === 'string' ||
      typeof obj.question === 'string' ||
      typeof obj.stem === 'string' ||
      typeof obj['题干'] === 'string'
    ) {
      items = [obj];
    } else {
      return {
        candidates: [],
        fatalError: 'JSON 根节点须为题目数组 `[...]` 或包含 `questions` 数组的对象 `{ "questions": [...] }`',
      };
    }
  } else {
    return {
      candidates: [],
      fatalError: 'JSON 根节点格式不正确，需要数组或对象',
    };
  }

  const candidates: RawQuestionCandidate[] = items.map((entry, idx) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { index: idx + 1, prompt: '' };
    }
    const rec = entry as Record<string, unknown>;

    const pickString = (...keys: string[]): string | undefined => {
      for (const key of keys) {
        const val = rec[key];
        if (typeof val === 'string' && val.trim().length > 0) {
          return val;
        }
      }
      return undefined;
    };

    // Normalize options from array, object {A: "...", B: "..."}, or optionA..optionF fields
    let options: string[] | undefined;
    const rawOpts = rec.options ?? rec.choices ?? rec['选项'];
    if (Array.isArray(rawOpts)) {
      options = rawOpts.map((o) => String(o ?? '')).filter((s) => s.trim().length > 0);
    } else if (rawOpts && typeof rawOpts === 'object') {
      const optObj = rawOpts as Record<string, unknown>;
      options = VALID_OPTION_LETTERS.filter((k) => {
        const val = optObj[k] ?? optObj[k.toLowerCase()];
        return typeof val === 'string' && val.trim().length > 0;
      }).map((k) => `${k}. ${String(optObj[k] ?? optObj[k.toLowerCase()]).trim()}`);
    } else {
      const fromCols: string[] = [];
      for (const letter of VALID_OPTION_LETTERS) {
        const col = rec[`option${letter}`] ?? rec[`option_${letter}`] ?? rec[letter];
        if (typeof col === 'string' && col.trim().length > 0) {
          fromCols.push(`${letter}. ${col.trim()}`);
        }
      }
      if (fromCols.length > 0) options = fromCols;
    }

    const rawAnswer =
      rec.correctAnswer ??
      rec.answer ??
      rec.ans ??
      rec['答案'] ??
      rec['参考答案'];
    let correctAnswer: string | string[] | undefined;
    if (Array.isArray(rawAnswer)) {
      correctAnswer = rawAnswer.map((v) => String(v ?? ''));
    } else if (rawAnswer !== undefined && rawAnswer !== null) {
      correctAnswer = String(rawAnswer);
    }

    return {
      index: idx + 1,
      id: pickString('id', 'ID', 'questionId'),
      type: pickString('type', 'questionType', '题型'),
      courseId: pickString('courseId', 'course', '课程'),
      nodeId: pickString('nodeId', 'node', 'topicId', '考点'),
      sourceTag: pickString('sourceTag', 'pack', 'tag', 'sourceLabel', '来源', '套卷'),
      yearTag: pickString('yearTag', 'year', '年份'),
      prompt: pickString('prompt', 'question', 'stem', '题干'),
      options,
      correctAnswer,
      explanation: pickString('explanation', 'analysis', 'solution', '解析'),
      difficulty:
        typeof rec.difficulty === 'number' || typeof rec.difficulty === 'string'
          ? rec.difficulty
          : typeof rec['难度'] === 'number' || typeof rec['难度'] === 'string'
            ? (rec['难度'] as number | string)
            : undefined,
      gradingRubric: parseStringList(
        rec.gradingRubric ?? rec.rubric ?? rec['评分标准'] ?? rec['采分点']
      ),
      rubricKeywords: parseStringList(
        rec.rubricKeywords ?? rec.keywords ?? rec['关键词']
      ),
      subjectKind: pickString('subjectKind'),
    };
  });

  return { candidates, batchSourceTag, batchCourseId, batchNodeId };
}

// ============================================================================
// Format 2: Markdown Parser
// ============================================================================

function parseMarkdownCandidates(rawText: string): {
  candidates: RawQuestionCandidate[];
  batchSourceTag?: string;
  batchCourseId?: string;
  fatalError?: string;
} {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return { candidates: [] };

  const lines = normalized.split('\n');
  let batchSourceTag: string | undefined;
  let batchCourseId: string | undefined;

  const headingIndices: number[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (/^#{2,3}\s+/.test(lines[i].trim())) {
      headingIndices.push(i);
    }
  }

  let blocks: string[][] = [];

  if (headingIndices.length > 0) {
    // Parse optional header metadata before first `## ` heading
    const preamble = lines.slice(0, headingIndices[0]);
    for (const line of preamble) {
      const srcMatch = line.trim().match(/^(?:[-*]\s*)?(?:来源|套卷|sourceTag)\s*[:：]\s*(.+)$/i);
      if (srcMatch) batchSourceTag = srcMatch[1].trim();
      const courseMatch = line.trim().match(/^(?:[-*]\s*)?(?:课程|courseId)\s*[:：]\s*(.+)$/i);
      if (courseMatch) batchCourseId = courseMatch[1].trim();
    }

    for (let b = 0; b < headingIndices.length; b += 1) {
      const start = headingIndices[b] + 1;
      const end = b + 1 < headingIndices.length ? headingIndices[b + 1] : lines.length;
      const slice = lines.slice(start, end);
      if (slice.some((l) => l.trim().length > 0)) {
        blocks.push(slice);
      }
    }
  } else if (/^---+\s*$/m.test(normalized)) {
    blocks = normalized
      .split(/\n---+\n/)
      .map((part) => part.split('\n'))
      .filter((part) => part.some((l) => l.trim().length > 0));
  } else if (/(?:题干|prompt|答案|answer)\s*[:：]/i.test(normalized)) {
    blocks = [lines];
  } else {
    return {
      candidates: [],
      fatalError:
        '未识别到 Markdown 题目区块。请使用 `## 题目 1` 分节，并包含 `- 题型:`、`题干:`、`答案:` 字段（可点击上方「载入示例模板」查看标准格式）。',
    };
  }

  const candidates: RawQuestionCandidate[] = [];

  for (let idx = 0; idx < blocks.length; idx += 1) {
    const blockLines = blocks[idx];
    const candidate: RawQuestionCandidate = { index: idx + 1 };
    const options: string[] = [];
    const promptLines: string[] = [];
    const answerLines: string[] = [];
    const explanationLines: string[] = [];
    const rubricLines: string[] = [];

    let section: 'meta' | 'prompt' | 'option' | 'answer' | 'explanation' | 'rubric' = 'meta';

    for (const rawLine of blockLines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        if (section === 'prompt' && promptLines.length > 0) promptLines.push('');
        else if (section === 'explanation' && explanationLines.length > 0) explanationLines.push('');
        continue;
      }
      if (/^---+$/.test(trimmed)) continue;

      // Metadata lines (with or without leading `- ` / `* `)
      const metaMatch = trimmed.match(
        /^(?:[-*]\s*)?(ID|id|题型|type|课程|courseId|course|考点|nodeId|node|来源|套卷|sourceTag|年份|yearTag|难度|difficulty|关键词|rubricKeywords)\s*[:：]\s*(.*)$/i
      );
      if (metaMatch && (section === 'meta' || /^(?:[-*]\s+)/.test(trimmed))) {
        const key = metaMatch[1].toLowerCase();
        const val = metaMatch[2].trim();
        if (key === 'id') candidate.id = val;
        else if (key === '题型' || key === 'type') candidate.type = val;
        else if (key === '课程' || key === 'courseid' || key === 'course') candidate.courseId = val;
        else if (key === '考点' || key === 'nodeid' || key === 'node') candidate.nodeId = val;
        else if (key === '来源' || key === '套卷' || key === 'sourcetag') candidate.sourceTag = val;
        else if (key === '年份' || key === 'yeartag') candidate.yearTag = val;
        else if (key === '难度' || key === 'difficulty') candidate.difficulty = val;
        else if (key === '关键词' || key === 'rubrickeywords') {
          candidate.rubricKeywords = parseStringList(val);
        }
        section = 'meta';
        continue;
      }

      const promptMatch = trimmed.match(/^(?:[-*]\s*)?(?:题干|题目|prompt)\s*[:：]\s*(.*)$/i);
      if (promptMatch) {
        section = 'prompt';
        if (promptMatch[1].trim()) promptLines.push(promptMatch[1].trim());
        continue;
      }

      const answerMatch = trimmed.match(/^(?:[-*]\s*)?(?:参考答案|答案|correctAnswer|answer)\s*[:：]\s*(.*)$/i);
      if (answerMatch) {
        section = 'answer';
        if (answerMatch[1].trim()) answerLines.push(answerMatch[1].trim());
        continue;
      }

      const explMatch = trimmed.match(/^(?:[-*]\s*)?(?:分步解析|解析|explanation)\s*[:：]\s*(.*)$/i);
      if (explMatch) {
        section = 'explanation';
        if (explMatch[1].trim()) explanationLines.push(explMatch[1].trim());
        continue;
      }

      const rubricMatch = trimmed.match(/^(?:[-*]\s*)?(?:采分点|评分标准|gradingRubric)\s*[:：]\s*(.*)$/i);
      if (rubricMatch) {
        section = 'rubric';
        if (rubricMatch[1].trim()) rubricLines.push(rubricMatch[1].trim());
        continue;
      }

      const optionMatch = trimmed.match(/^(?:[-*]\s*)?([A-Fa-f])[.、:：)\）]\s*(.+)$/);
      if (optionMatch && section !== 'explanation' && section !== 'rubric') {
        section = 'option';
        options.push(`${optionMatch[1].toUpperCase()}. ${optionMatch[2].trim()}`);
        continue;
      }

      // Multi-line continuations
      if (section === 'prompt') {
        promptLines.push(trimmed);
      } else if (section === 'option' && options.length > 0) {
        options[options.length - 1] = `${options[options.length - 1]} ${trimmed}`;
      } else if (section === 'answer') {
        answerLines.push(trimmed);
      } else if (section === 'explanation') {
        explanationLines.push(trimmed);
      } else if (section === 'rubric') {
        rubricLines.push(trimmed.replace(/^[-*]\s*/, ''));
      } else if (section === 'meta' && !trimmed.startsWith('>')) {
        // Fallback: unlabeled text line inside a heading block treated as prompt
        section = 'prompt';
        promptLines.push(trimmed);
      }
    }

    if (promptLines.length > 0) {
      candidate.prompt = promptLines.join('\n').trim();
    }
    if (options.length > 0) {
      candidate.options = options;
    }
    if (answerLines.length > 0) {
      candidate.correctAnswer = answerLines.join('\n').trim();
    }
    if (explanationLines.length > 0) {
      candidate.explanation = explanationLines.join('\n').trim();
    }
    if (rubricLines.length > 0) {
      candidate.gradingRubric = parseStringList(rubricLines.join('\n'));
    }

    candidates.push(candidate);
  }

  return { candidates, batchSourceTag, batchCourseId };
}

// ============================================================================
// Format 3: RFC-4180 Quote-Safe CSV Parser
// ============================================================================

function parseRfc4180CsvRows(text: string): { rows: string[][]; error?: string } {
  const input = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < input.length && input[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      if (field.length === 0) {
        inQuotes = true;
        i += 1;
        continue;
      }
      // Stray quote inside unquoted field: keep literally
      field += ch;
      i += 1;
      continue;
    }

    if (ch === ',') {
      row.push(field);
      field = '';
      i += 1;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      if (ch === '\r' && i + 1 < input.length && input[i + 1] === '\n') {
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }

    field += ch;
    i += 1;
  }

  if (inQuotes) {
    return { rows: [], error: 'CSV 存在未闭合的双引号 `"`，请检查引号配对或转义 `""`' };
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim().length > 0)) {
      rows.push(row);
    }
  }

  return { rows };
}

function parseCsvCandidates(rawText: string): {
  candidates: RawQuestionCandidate[];
  fatalError?: string;
} {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return { candidates: [] };

  const { rows, error } = parseRfc4180CsvRows(trimmed);
  if (error) return { candidates: [], fatalError: error };
  if (rows.length < 2) {
    return {
      candidates: [],
      fatalError:
        'CSV 至少需要 1 行表头和 1 行题目数据（标准表头：type,courseId,nodeId,sourceTag,prompt,optionA,optionB,optionC,optionD,correctAnswer,explanation）',
    };
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const colIndex = (names: string[]): number => {
    for (const name of names) {
      const idx = headers.indexOf(name.toLowerCase());
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idxId = colIndex(['id', 'questionid']);
  const idxType = colIndex(['type', 'questiontype', '题型']);
  const idxCourse = colIndex(['courseid', 'course', '课程']);
  const idxNode = colIndex(['nodeid', 'node', '考点']);
  const idxSourceTag = colIndex(['sourcetag', 'tag', 'pack', '来源']);
  const idxYearTag = colIndex(['yeartag', 'year', '年份']);
  const idxPrompt = colIndex(['prompt', 'question', 'stem', '题干']);
  const idxOptA = colIndex(['optiona', 'option_a', 'a', '选项a']);
  const idxOptB = colIndex(['optionb', 'option_b', 'b', '选项b']);
  const idxOptC = colIndex(['optionc', 'option_c', 'c', '选项c']);
  const idxOptD = colIndex(['optiond', 'option_d', 'd', '选项d']);
  const idxOptE = colIndex(['optione', 'option_e', 'e', '选项e']);
  const idxOptF = colIndex(['optionf', 'option_f', 'f', '选项f']);
  const idxAnswer = colIndex(['correctanswer', 'answer', '答案', '参考答案']);
  const idxExpl = colIndex(['explanation', 'analysis', '解析']);
  const idxDiff = colIndex(['difficulty', '难度']);
  const idxRubric = colIndex(['gradingrubric', 'rubric', '采分点']);
  const idxKeywords = colIndex(['rubrickeywords', 'keywords', '关键词']);

  if (idxPrompt === -1 || idxAnswer === -1) {
    return {
      candidates: [],
      fatalError:
        'CSV 表头缺少必需列 `prompt` 或 `correctAnswer`。请使用标准表头：type,courseId,nodeId,sourceTag,prompt,optionA,optionB,optionC,optionD,correctAnswer,explanation',
    };
  }

  const getCell = (row: string[], idx: number): string | undefined => {
    if (idx < 0 || idx >= row.length) return undefined;
    const val = row[idx].trim();
    return val.length > 0 ? val : undefined;
  };

  const optionCols: Array<{ letter: string; idx: number }> = [
    { letter: 'A', idx: idxOptA },
    { letter: 'B', idx: idxOptB },
    { letter: 'C', idx: idxOptC },
    { letter: 'D', idx: idxOptD },
    { letter: 'E', idx: idxOptE },
    { letter: 'F', idx: idxOptF },
  ];

  const candidates: RawQuestionCandidate[] = [];
  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    const options: string[] = [];
    for (const col of optionCols) {
      const cell = getCell(row, col.idx);
      if (cell) {
        if (/^[A-Fa-f][.、:：)\）\s]/.test(cell)) {
          options.push(cell);
        } else {
          options.push(`${col.letter}. ${cell}`);
        }
      }
    }

    candidates.push({
      index: r,
      id: getCell(row, idxId),
      type: getCell(row, idxType),
      courseId: getCell(row, idxCourse),
      nodeId: getCell(row, idxNode),
      sourceTag: getCell(row, idxSourceTag),
      yearTag: getCell(row, idxYearTag),
      prompt: getCell(row, idxPrompt),
      options: options.length > 0 ? options : undefined,
      correctAnswer: getCell(row, idxAnswer),
      explanation: getCell(row, idxExpl),
      difficulty: getCell(row, idxDiff),
      gradingRubric: parseStringList(getCell(row, idxRubric)),
      rubricKeywords: parseStringList(getCell(row, idxKeywords)),
    });
  }

  return { candidates };
}

// ============================================================================
// Unified Parser + Strict Validator + Live KaTeX Guard + Deduplicator
// ============================================================================

export function parseQuestionBankContent(
  rawText: string,
  format: QuestionBankImportFormat,
  opts: QuestionBankImportOptions
): QuestionBankImportPreview {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      format,
      totalParsed: 0,
      validQuestions: [],
      skippedDuplicates: 0,
      errors: [],
    };
  }

  let candidates: RawQuestionCandidate[] = [];
  let batchSourceTag: string | undefined;
  let batchCourseId: string | undefined;
  let batchNodeId: string | undefined;
  let fatalError: string | undefined;

  if (format === 'json') {
    const res = parseJsonCandidates(trimmed);
    candidates = res.candidates;
    batchSourceTag = res.batchSourceTag;
    batchCourseId = res.batchCourseId;
    batchNodeId = res.batchNodeId;
    fatalError = res.fatalError;
  } else if (format === 'markdown') {
    const res = parseMarkdownCandidates(trimmed);
    candidates = res.candidates;
    batchSourceTag = res.batchSourceTag;
    batchCourseId = res.batchCourseId;
    fatalError = res.fatalError;
  } else {
    const res = parseCsvCandidates(trimmed);
    candidates = res.candidates;
    fatalError = res.fatalError;
  }

  if (fatalError) {
    return {
      format,
      totalParsed: 0,
      validQuestions: [],
      skippedDuplicates: 0,
      errors: [
        {
          index: 0,
          promptPreview: `${format.toUpperCase()} 格式解析失败`,
          reason: fatalError,
        },
      ],
    };
  }

  const existingIds = new Set<string>(
    opts.existingQuestions.map((q) => q.id.trim().toLowerCase())
  );
  const existingPrompts = new Set<string>(
    opts.existingQuestions.map((q) => normalizePromptForDedup(q.prompt))
  );

  const validQuestions: Question[] = [];
  const errors: QuestionBankImportValidationError[] = [];
  let skippedDuplicates = 0;

  const inferCourseFromNode = (nodeId: string): string | undefined => {
    const mapped = opts.nodeToCourseMap?.get(nodeId);
    if (mapped && (opts.validCourseIds.size === 0 || opts.validCourseIds.has(mapped))) {
      return mapped;
    }
    for (const rule of NODE_PREFIX_TO_COURSE) {
      if (nodeId.startsWith(rule.prefix)) {
        if (opts.validCourseIds.size === 0 || opts.validCourseIds.has(rule.courseId)) {
          return rule.courseId;
        }
      }
    }
    return undefined;
  };

  const resolveDefaultNodeForCourse = (courseId: string): string => {
    if (courseId === opts.defaultCourseId) return opts.defaultNodeId;
    if (opts.nodeToCourseMap) {
      for (const [nId, cId] of opts.nodeToCourseMap.entries()) {
        if (cId === courseId) return nId;
      }
    }
    const officialDefault = COURSE_DEFAULT_NODE[courseId];
    if (
      officialDefault &&
      (opts.validNodeIds.size === 0 || opts.validNodeIds.has(officialDefault))
    ) {
      return officialDefault;
    }
    return opts.defaultNodeId;
  };

  for (const item of candidates) {
    const prompt = stripRawBoldMarkdown(item.prompt ?? '');
    const promptPreview = truncatePreview(prompt);

    const pushError = (reason: string) => {
      errors.push({
        index: item.index,
        promptPreview,
        reason,
      });
    };

    // 1. Non-empty prompt
    if (!prompt || prompt.length < 4) {
      pushError('题干不能为空且至少需包含 4 个有效字符');
      continue;
    }

    // 2. Valid type
    const normalizedType = normalizeQuestionType(item.type);
    if (!normalizedType) {
      pushError(
        item.type
          ? `不支持的题型 "${item.type}"，仅支持 single / multi / short_answer / feynman`
          : '缺少题型字段 type（应为 single / multi / short_answer / feynman）'
      );
      continue;
    }

    // 3. Validate & resolve nodeId / courseId
    const rawNodeId = item.nodeId ? stripRawBoldMarkdown(item.nodeId) : undefined;
    const rawCourseId = item.courseId
      ? stripRawBoldMarkdown(item.courseId)
      : batchCourseId
        ? stripRawBoldMarkdown(batchCourseId)
        : undefined;

    if (rawCourseId && opts.validCourseIds.size > 0 && !opts.validCourseIds.has(rawCourseId)) {
      pushError(
        `无效的课程 ID "${rawCourseId}"（有效值：${Array.from(opts.validCourseIds).join(', ')}）`
      );
      continue;
    }

    if (rawNodeId && opts.validNodeIds.size > 0 && !opts.validNodeIds.has(rawNodeId)) {
      pushError(`无效的考点 ID "${rawNodeId}"，请检查考点编号或留空以使用默认考点`);
      continue;
    }

    const inferredCourseFromNode = rawNodeId ? inferCourseFromNode(rawNodeId) : undefined;
    const resolvedCourseId =
      rawCourseId || inferredCourseFromNode || opts.defaultCourseId;
    const resolvedNodeId =
      rawNodeId ||
      (batchNodeId && opts.validNodeIds.has(batchNodeId)
        ? batchNodeId
        : resolveDefaultNodeForCourse(resolvedCourseId));

    // 4. Validate options & correctAnswer per type
    let finalOptions: string[] | undefined;
    let finalAnswer: string | string[];

    if (normalizedType === 'single' || normalizedType === 'multi') {
      const optResult = normalizeOptions(item.options || []);
      if (optResult.error) {
        pushError(optResult.error);
        continue;
      }
      finalOptions = optResult.options;

      if (normalizedType === 'single') {
        const ansRes = normalizeSingleAnswer(item.correctAnswer, optResult.keys);
        if (ansRes.error || !ansRes.answer) {
          pushError(ansRes.error || '单选题答案校验失败');
          continue;
        }
        finalAnswer = ansRes.answer;
      } else {
        const ansRes = normalizeMultiAnswer(item.correctAnswer, optResult.keys);
        if (ansRes.error || !ansRes.answer) {
          pushError(ansRes.error || '多选题答案校验失败');
          continue;
        }
        finalAnswer = ansRes.answer;
      }
    } else {
      const textAnswer = Array.isArray(item.correctAnswer)
        ? item.correctAnswer
            .map((a) => stripRawBoldMarkdown(String(a)))
            .filter(Boolean)
            .join('\n')
        : stripRawBoldMarkdown(String(item.correctAnswer ?? ''));

      if (!textAnswer) {
        pushError('简答/证明/写作题缺少非空参考答案（correctAnswer）');
        continue;
      }
      finalAnswer = textAnswer;
    }

    const explanation =
      stripRawBoldMarkdown(item.explanation ?? '') ||
      '暂无分步解析，建议结合对应考点笔记与真题思路复盘。';

    const gradingRubric = item.gradingRubric
      ?.map((r) => stripRawBoldMarkdown(r))
      .filter(Boolean);
    const rubricKeywords = item.rubricKeywords
      ?.map((k) => stripRawBoldMarkdown(k))
      .filter(Boolean);

    // 5. Live KaTeX validation across all rendered fields
    const latexChecks: Array<{ label: string; value: string }> = [
      { label: '题干', value: prompt },
      { label: '解析', value: explanation },
    ];
    if (finalOptions) {
      finalOptions.forEach((opt, optIdx) => {
        latexChecks.push({
          label: `选项 ${VALID_OPTION_LETTERS[optIdx] || optIdx + 1}`,
          value: opt,
        });
      });
    }
    if (typeof finalAnswer === 'string' && normalizedType !== 'single') {
      latexChecks.push({ label: '参考答案', value: finalAnswer });
    }
    if (gradingRubric) {
      gradingRubric.forEach((rub, rubIdx) => {
        latexChecks.push({ label: `采分点 ${rubIdx + 1}`, value: rub });
      });
    }

    let latexError: string | null = null;
    for (const check of latexChecks) {
      const err = validateLatexInText(check.value);
      if (err) {
        latexError = `${check.label}：${err}`;
        break;
      }
    }
    if (latexError) {
      pushError(latexError);
      continue;
    }

    // 6. Deduplication by explicit ID & normalized prompt
    const normalizedPromptKey = normalizePromptForDedup(prompt);
    const explicitId = item.id ? stripRawBoldMarkdown(item.id) : '';
    const finalId =
      explicitId ||
      `q-imp-${stableShortHash(`${resolvedCourseId}|${resolvedNodeId}|${normalizedPromptKey}`)}`;

    if (
      existingIds.has(finalId.toLowerCase()) ||
      existingPrompts.has(normalizedPromptKey)
    ) {
      skippedDuplicates += 1;
      continue;
    }

    const resolvedSourceTag =
      stripRawBoldMarkdown(item.sourceTag ?? '') ||
      stripRawBoldMarkdown(opts.defaultSourceTag ?? '') ||
      stripRawBoldMarkdown(batchSourceTag ?? '') ||
      '自主导入题库';

    const question: Question = {
      id: finalId,
      courseId: resolvedCourseId,
      nodeId: resolvedNodeId,
      type: normalizedType,
      prompt,
      ...(finalOptions ? { options: finalOptions } : {}),
      correctAnswer: finalAnswer,
      ...(rubricKeywords && rubricKeywords.length > 0 ? { rubricKeywords } : {}),
      ...(gradingRubric && gradingRubric.length > 0 ? { gradingRubric } : {}),
      subjectKind: inferSubjectKind(resolvedCourseId, item.subjectKind),
      explanation,
      difficulty: parseDifficulty(item.difficulty),
      source: 'imported',
      sourceTag: resolvedSourceTag,
      yearTag: extractYearTag(item.yearTag, resolvedSourceTag),
      addedByUser: true,
      createdAt: new Date().toISOString(),
    };

    existingIds.add(finalId.toLowerCase());
    existingPrompts.add(normalizedPromptKey);
    validQuestions.push(question);
  }

  return {
    format,
    totalParsed: candidates.length,
    validQuestions,
    skippedDuplicates,
    errors,
  };
}

// ============================================================================
// Sample Templates (Distinct per Format, KaTeX-Verified, Kaoyan Authentic)
// ============================================================================

export function getSampleQuestionTemplate(format: QuestionBankImportFormat): string {
  if (format === 'json') {
    const samplePayload = {
      sourceTag: '2025精选补强示例(JSON)',
      questions: [
        {
          id: 'q-sample-json-m2-01',
          type: 'single',
          courseId: 'course-math2',
          nodeId: 'node-m2-1',
          sourceTag: '2025精选补强示例(JSON)',
          difficulty: 3,
          prompt:
            '当 $x \\to 0$ 时，若 $\\ln(1 + ax^2) - \\frac{1}{2}x^2$ 与 $x^4$ 为同阶无穷小，则常数 $a$ 的值为（ ）。',
          options: [
            'A. $\\frac{1}{2}$',
            'B. $-\\frac{1}{2}$',
            'C. $1$',
            'D. $-1$',
          ],
          correctAnswer: 'A',
          explanation:
            '将 $\\ln(1 + ax^2)$ 泰勒展开至 $x^4$ 项得 $ax^2 - \\frac{a^2}{2}x^4 + o(x^4)$，减去 $\\frac{1}{2}x^2$ 后要与 $x^4$ 同阶，须令 $a - \\frac{1}{2} = 0$，即 $a = \\frac{1}{2}$，此时 $x^4$ 项系数为 $-\\frac{1}{8} \\ne 0$。',
        },
        {
          id: 'q-sample-json-e1-02',
          type: 'single',
          courseId: 'course-eng1',
          nodeId: 'node-e1-2',
          sourceTag: '2025精选补强示例(JSON)',
          difficulty: 3,
          prompt:
            'In the sentence "Far from rendering traditional fieldwork obsolete, satellite telemetry has merely recalibrated the scale at which ecologists formulate testable hypotheses," the word "recalibrated" most closely means ( ).',
          options: [
            'A. abandoned completely',
            'B. adjusted and refined',
            'C. replicated mechanically',
            'D. restricted severely',
          ],
          correctAnswer: 'B',
          explanation:
            '句首 "Far from rendering ... obsolete" 否定「淘汰传统野外考察」，后文 "merely recalibrated" 表示重新校准并调整了生态学家建立可检验假设的尺度，故 B（adjusted and refined）最贴合语境。',
        },
        {
          id: 'q-sample-json-bio-03',
          type: 'short_answer',
          courseId: 'course-nju-bio',
          nodeId: 'node-bio-2',
          sourceTag: '2025精选补强示例(JSON)',
          difficulty: 4,
          prompt:
            '某单底物酶促反应遵循米氏方程 $v = \\frac{V_{\\max}[S]}{K_m + [S]}$。若底物浓度 $[S] = 4K_m$，请计算反应速率 $v$ 占 $V_{\\max}$ 的百分比，并说明加入纯非竞争性抑制剂后 $K_m$ 与 $V_{\\max}$ 的变化规律。',
          correctAnswer:
            '$v = 0.8V_{\\max}$（即 $80\\%$）；纯非竞争性抑制剂使 $V_{\\max}$ 降低、表观 $K_m$ 保持不变。',
          rubricKeywords: ['80%', '0.8', '非竞争性抑制', 'Vmax降低', 'Km不变'],
          gradingRubric: [
            '正确代入 [S] = 4Km 算得 v = 4/5 Vmax = 80% Vmax',
            '准确指出纯非竞争性抑制剂降低 Vmax',
            '准确说明表观 Km 保持不变及其对 E 与 ES 等亲和力结合机制',
          ],
          explanation:
            '代入 $[S] = 4K_m$ 得 $v = \\frac{4K_m}{K_m + 4K_m}V_{\\max} = \\frac{4}{5}V_{\\max} = 80\\% V_{\\max}$。纯非竞争性抑制剂以相同亲和力结合游离酶 $E$ 与 $ES$ 复合物，不改变酶对底物的亲和力（$K_m$ 不变），但降低有效催化活性中心数量（$V_{\\max}$ 下降）。',
        },
      ],
    };
    return JSON.stringify(samplePayload, null, 2);
  }

  if (format === 'markdown') {
    return [
      '# 2025 考研精选补强示例（Markdown 模板）',
      '- 来源: 2025精选补强示例(MD)',
      '',
      '## 题目 1',
      '- 题型: single',
      '- 课程: course-math2',
      '- 考点: node-m2-5',
      '- 来源: 2025精选补强示例(MD)',
      '- 难度: 3',
      '题干: 定积分 $\\int_{-1}^{1} \\left(x^3 \\cos x + \\sqrt{1 - x^2}\\right) dx$ 的值为（ ）。',
      'A. $\\pi$',
      'B. $\\frac{\\pi}{2}$',
      'C. $\\frac{\\pi}{4}$',
      'D. $0$',
      '答案: B',
      '解析: 积分区间 $[-1, 1]$ 关于原点对称，其中 $x^3 \\cos x$ 为奇函数，定积分为 $0$；$\\int_{-1}^{1} \\sqrt{1 - x^2}\\,dx$ 表示半径为 $1$ 的上半圆面积，故结果为 $\\frac{\\pi}{2}$。',
      '',
      '## 题目 2',
      '- 题型: multi',
      '- 课程: course-nju-bio',
      '- 考点: node-bio-3',
      '- 来源: 2025精选补强示例(MD)',
      '- 难度: 4',
      '题干: 下列关于真核细胞糖酵解关键限速酶及其变构调节的叙述，正确的有（ ）。',
      'A. 己糖激酶催化葡萄糖磷酸化为 6-磷酸葡萄糖，受产物 6-磷酸葡萄糖反馈抑制',
      'B. 磷酸果糖激酶-1（PFK-1）是最核心的限速酶，受高浓度 ATP 与柠檬酸抑制',
      'C. 2,6-二磷酸果糖是肝脏 PFK-1 极强的变构激活剂',
      'D. 丙酮酸激酶催化反应在生理条件下高度可逆，糖异生直接逆行利用该酶',
      '答案: A, B, C',
      '解析: 糖酵解三个不可逆限速步分别由己糖激酶、PFK-1 与丙酮酸激酶催化。D 项错误：丙酮酸激酶反应不可逆，糖异生需经丙酮酸羧化酶与 PEP 羧激酶绕行。',
      '',
      '## 题目 3',
      '- 题型: short_answer',
      '- 课程: course-math2',
      '- 考点: node-m2-12',
      '- 来源: 2025精选补强示例(MD)',
      '- 难度: 3',
      '题干: 已知 3 阶实对称矩阵 $A$ 的特征值为 $\\lambda_1 = 1, \\lambda_2 = 2, \\lambda_3 = -1$，求矩阵 $B = A^2 + 2E$ 的特征值及行列式 $|B|$。',
      '答案: $B$ 的特征值为 $3, 6, 3$；行列式 $|B| = 3 \\times 6 \\times 3 = 54$。',
      '解析: 若 $\\lambda$ 为 $A$ 的特征值，则 $f(A) = A^2 + 2E$ 的特征值为 $f(\\lambda) = \\lambda^2 + 2$。代入得 $3, 6, 3$，矩阵行列式等于特征值之积，即 $|B| = 54$。',
    ].join('\n');
  }

  // RFC-4180 CSV Sample
  const csvRows = [
    [
      'type',
      'courseId',
      'nodeId',
      'sourceTag',
      'prompt',
      'optionA',
      'optionB',
      'optionC',
      'optionD',
      'correctAnswer',
      'explanation',
    ],
    [
      'single',
      'course-math2',
      'node-m2-6',
      '2025精选补强示例(CSV)',
      "二阶常系数齐次线性微分方程 $y'' - 4y' + 4y = 0$ 的通解为（ ）。",
      '$C_1 e^{2x} + C_2 e^{-2x}$',
      '$(C_1 + C_2 x)e^{2x}$',
      '$e^{2x}(C_1 \\cos x + C_2 \\sin x)$',
      '$(C_1 + C_2 x)e^{-2x}$',
      'B',
      '特征方程 $r^2 - 4r + 4 = (r - 2)^2 = 0$ 有二重实根 $r_1 = r_2 = 2$，因此通解为 $y = (C_1 + C_2 x)e^{2x}$。',
    ],
    [
      'single',
      'course-eng1',
      'node-e1-1',
      '2025精选补强示例(CSV)',
      'Which sentence best illustrates the secondary meaning of "harbor" frequently tested in Kaoyan English I?',
      'The fishing fleet returned to the harbor before the storm.',
      'Several reviewers still harbor reservations about the clinical trial design.',
      'The coastal harbor handles millions of tons of cargo annually.',
      'The city expanded its eastern harbor in the late nineteenth century.',
      'B',
      '考研英语一高频熟词僻义：harbor 作动词意为「心怀、抱有（疑虑/想法）」，B 项 "harbor reservations" 即对临床试验设计仍心存保留。',
    ],
    [
      'multi',
      'course-politics',
      'node-pol-1',
      '2025精选补强示例(CSV)',
      '关于马克思主义实践观中「实践是检验真理的唯一标准」的哲学依据，下列理解正确的有（ ）。',
      '真理的本性是主观与客观相符合，单靠主观认识无法验证自身',
      '实践具有直接现实性，能够把主观认识与客观结果直接对照',
      '逻辑证明可以辅助检验，但不能取代实践的最终决定作用',
      '某一特定历史阶段的实践可以一次性穷尽并终结所有认识的检验',
      'A,B,C',
      '实践是检验真理的唯一标准由真理本性与实践直接现实性共同决定；逻辑证明仅为补充手段；实践标准具有确定性与不确定性辩证统一，故 D 错误。',
    ],
  ];

  return csvRows.map((row) => row.map(escapeCsvField).join(',')).join('\n');
}

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

// ============================================================================
// Exporters (Round-Trip Compatible with parseQuestionBankContent)
// ============================================================================

export function exportQuestionBankAsJson(
  questions: Question[],
  label?: string
): string {
  const payload = {
    format: 'qinghe-question-bank-v1',
    exportedAt: new Date().toISOString(),
    ...(label ? { label } : {}),
    totalCount: questions.length,
    questions: questions.map((q) => ({
      id: q.id,
      type: q.type,
      courseId: q.courseId,
      nodeId: q.nodeId,
      ...(q.sourceTag ? { sourceTag: q.sourceTag } : {}),
      ...(q.yearTag ? { yearTag: q.yearTag } : {}),
      difficulty: q.difficulty,
      prompt: q.prompt,
      ...(q.options && q.options.length > 0 ? { options: q.options } : {}),
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      ...(q.rubricKeywords && q.rubricKeywords.length > 0
        ? { rubricKeywords: q.rubricKeywords }
        : {}),
      ...(q.gradingRubric && q.gradingRubric.length > 0
        ? { gradingRubric: q.gradingRubric }
        : {}),
      ...(q.subjectKind ? { subjectKind: q.subjectKind } : {}),
      ...(q.addedByUser ? { addedByUser: true } : {}),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function exportQuestionBankAsMarkdown(
  questions: Question[],
  courses: Course[]
): string {
  const courseMap = new Map(courses.map((c) => [c.id, c.shortName || c.name]));
  const dateStr = new Date().toISOString().slice(0, 10);

  const lines: string[] = [
    `# 青禾学律题库导出（共 ${questions.length} 题）`,
    '',
    `> 导出日期：${dateStr} · 本文件遵循青禾标准 Markdown 题库模板，可直接复制回「题库管理与批量补题」重新导入。`,
    '',
  ];

  questions.forEach((q, idx) => {
    const courseLabel = courseMap.get(q.courseId) || q.courseId;
    const answerText = Array.isArray(q.correctAnswer)
      ? q.correctAnswer.join(', ')
      : q.correctAnswer;

    lines.push(`## 题目 ${idx + 1} · ${courseLabel}`);
    lines.push(`- ID: ${q.id}`);
    lines.push(`- 题型: ${q.type}`);
    lines.push(`- 课程: ${q.courseId}`);
    lines.push(`- 考点: ${q.nodeId}`);
    if (q.sourceTag) {
      lines.push(`- 来源: ${q.sourceTag}`);
    }
    if (q.yearTag) {
      lines.push(`- 年份: ${q.yearTag}`);
    }
    lines.push(`- 难度: ${q.difficulty}`);
    lines.push(`题干: ${q.prompt}`);
    if (q.options && q.options.length > 0) {
      for (const opt of q.options) {
        lines.push(opt);
      }
    }
    lines.push(`答案: ${answerText}`);
    lines.push(`解析: ${q.explanation}`);
    if (q.gradingRubric && q.gradingRubric.length > 0) {
      lines.push(`采分点: ${q.gradingRubric.join('；')}`);
    }
    lines.push('');
  });

  return lines.join('\n');
}

// ============================================================================
// Wave 9 (v3.5.0): Whole-Paper Exam Splitter (Chinese & English Kaoyan Papers)
// ============================================================================

export type WholePaperDetectedType = 'single' | 'multi' | 'fill' | 'short_answer';

export interface WholeExamPaperParseOptions {
  defaultCourseId?: string;
  defaultNodeId?: string;
  defaultSourceTag?: string;
  defaultTitle?: string;
  existingQuestions?: Question[];
  validCourseIds?: Set<string>;
  validNodeIds?: Set<string>;
  nodeToCourseMap?: Map<string, string>;
}

export interface ParsedPaperQuestionItem {
  uid: string;
  questionNumber: number;
  sectionTitle?: string;
  type: WholePaperDetectedType;
  questionType: QuestionType;
  courseId: string;
  nodeId: string;
  prompt: string;
  options?: string[];
  correctAnswer: string | string[];
  explanation: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  sourceTag: string;
  yearTag?: string;
  subjectKind: QuestionSubjectKind;
  isDuplicate: boolean;
  duplicateReason?: string;
  katexError: string | null;
  answerMissing: boolean;
  warnings: string[];
}

export interface WholeExamPaperStats {
  total: number;
  single: number;
  multi: number;
  fill: number;
  shortAnswer: number;
  subjective: number;
  duplicateCount: number;
  katexErrorCount: number;
  missingAnswerCount: number;
}

export interface WholeExamPaperParseResult {
  paperTitle: string;
  items: ParsedPaperQuestionItem[];
  warnings: string[];
  stats: WholeExamPaperStats;
}

export const SAMPLE_WHOLE_EXAM_PAPER = [
  '2025 考研联考仿真真题套卷（数学二 · 南大生物 · 英语一精选）',
  '',
  '一、单项选择题',
  '1. 【数学二】当 $x \\to 0$ 时，极限 $\\lim_{x \\to 0} \\frac{e^{x^2} - \\cos x}{x^2}$ 等于（ ）。',
  'A. $\\frac{1}{2}$  B. $1$  C. $\\frac{3}{2}$  D. $2$',
  '【答案】C',
  '【解析】由泰勒展开 $e^{x^2} = 1 + x^2 + o(x^2)$ 与 $\\cos x = 1 - \\frac{1}{2}x^2 + o(x^2)$，分子化简为 $\\frac{3}{2}x^2 + o(x^2)$，除以 $x^2$ 即得极限为 $\\frac{3}{2}$。',
  '',
  '2. 【英语一】In the sentence "While early genomic surveys offered a compelling blueprint, only longitudinal proteomics could corroborate whether the regulatory switch remained durable in vivo," the word "corroborate" most closely means ( ).',
  'A. contradict sharply',
  'B. confirm with supporting evidence',
  'C. postpone indefinitely',
  'D. simplify artificially',
  'Answer: B',
  'Explanation: 句中 while 引导让步对比，前文指出早期基因组调查提供蓝图，后文强调只有纵向蛋白质组学能「证实」调控开关在体内持续有效，因此 corroborate 意为 confirm with supporting evidence。',
  '',
  '二、多项选择题',
  '3. 【南大生物】关于真核生物染色质重塑与组蛋白共价修饰对转录调控的影响，下列叙述正确的有（ ）。',
  'A. 组蛋白乙酰转移酶（HAT）中和赖氨酸残基正电荷，减弱组蛋白与 DNA 的静电结合',
  'B. ATP 依赖性染色质重塑复合物（如 SWI/SNF）可滑动或置换核小体以暴露启动子',
  'C. 组蛋白 H3K9 三甲基化（H3K9me3）通常作为常染色质活跃转录的标志',
  'D. DNA 启动子区 CpG 岛高甲基化常招募甲基结合蛋白并抑制基因转录',
  '',
  '三、填空题',
  '4. 【数学二】设矩阵 $A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$，则矩阵 $A$ 的最大特征值为 ______。',
  '',
  '四、解答题',
  '5. 【数学二】已知曲线 $y = x \\ln x$（$x > 0$）：',
  '(1) 求该曲线的极值点与单调递减区间；',
  '(2) 求该曲线在点 $(1, 0)$ 处的切线方程。',
  '【答案】极小值点为 $x = e^{-1}$，单调递减区间为 $(0, e^{-1})$；在 $(1, 0)$ 处的切线方程为 $y = x - 1$。',
  '【解析】求导得 $y\' = \\ln x + 1$。令 $y\' = 0$ 得唯一驻点 $x = e^{-1}$；当 $0 < x < e^{-1}$ 时 $y\' < 0$，当 $x > e^{-1}$ 时 $y\' > 0$，故 $x = e^{-1}$ 为极小值点。在 $x = 1$ 处斜率 $k = y\'(1) = 1$，切线方程为 $y = x - 1$。',
  '',
  '6. 【南大生物】试从能量偶联与质子梯度视角简述线粒体解偶联剂（如 2,4-二硝基苯酚 DNP 或棕色脂肪 UCP1）导致 ATP 合成下降而耗氧量上升的分子机制。',
  '参考答案：解偶联剂作为质子载体破坏线粒体内膜两侧的质子电化学梯度 $\\Delta p$，使电子传递链与 ATP 合酶偶联解除；由于质子回流阻力消失，呼吸链电子传递和耗氧速率加快，但自由能主要以热能形式散失，ATP 合成显著减少。',
  '思路点拨：按「质子梯度瓦解 → 呼吸控制解除（耗氧上升）→ ATP 合酶驱动力丧失（产热增加、ATP 减少）」三步作答。',
  '',
  '参考答案与解析',
  '3. 【答案】ABD',
  '【解析】组蛋白乙酰化中和正电荷使染色质松散促转录（A 正确）；SWI/SNF 依赖 ATP 滑动或置换核小体（B 正确）；H3K9me3 是异染色质基因沉默标志而非活跃标志（C 错误）；CpG 岛高甲基化通常抑制转录（D 正确）。',
  '4. 【答案】$3$',
  '【解析】特征多项式 $|\\lambda E - A| = (\\lambda - 2)^2 - 1 = (\\lambda - 1)(\\lambda - 3) = 0$，求得特征值为 $1$ 与 $3$，故最大特征值为 $3$。',
].join('\n');

interface MathMaskSpan {
  start: number;
  end: number;
}

function findMathSpans(line: string): MathMaskSpan[] {
  const spans: MathMaskSpan[] = [];
  let i = 0;
  const len = line.length;

  while (i < len) {
    if (line[i] === '\\' && i + 1 < len && line[i + 1] === '$') {
      i += 2;
      continue;
    }
    if (line[i] === '\\' && i + 1 < len && (line[i + 1] === '(' || line[i + 1] === '[')) {
      const closeCh = line[i + 1] === '(' ? ')' : ']';
      let pos = i + 2;
      let closeIdx = -1;
      while (pos < len - 1) {
        if (line[pos] === '\\' && line[pos + 1] === closeCh && !isEscaped(line, pos)) {
          closeIdx = pos + 2;
          break;
        }
        pos += 1;
      }
      if (closeIdx > i + 2) {
        spans.push({ start: i, end: closeIdx });
        i = closeIdx;
        continue;
      }
    }
    if (line[i] === '$' && i + 1 < len && line[i + 1] === '$') {
      let pos = i + 2;
      let closeIdx = -1;
      while (pos < len - 1) {
        if (line[pos] === '$' && line[pos + 1] === '$' && !isEscaped(line, pos)) {
          closeIdx = pos + 2;
          break;
        }
        pos += 1;
      }
      if (closeIdx > i + 2) {
        spans.push({ start: i, end: closeIdx });
        i = closeIdx;
        continue;
      }
      i += 2;
      continue;
    }
    if (line[i] === '$' && !isEscaped(line, i)) {
      let pos = i + 1;
      let closeIdx = -1;
      while (pos < len) {
        if (line[pos] === '$' && !isEscaped(line, pos) && line[pos + 1] !== '$') {
          const inner = line.slice(i + 1, pos);
          if (inner.trim().length > 0) {
            closeIdx = pos + 1;
            break;
          }
        }
        pos += 1;
      }
      if (closeIdx > i + 1) {
        spans.push({ start: i, end: closeIdx });
        i = closeIdx;
        continue;
      }
    }
    i += 1;
  }

  return spans;
}

function isInsideMathSpan(index: number, spans: MathMaskSpan[]): boolean {
  for (const span of spans) {
    if (index >= span.start && index < span.end) return true;
  }
  return false;
}

function isPageNoiseLine(trimmed: string): boolean {
  if (!trimmed) return false;
  return (
    /^---\s*第\s*\d+\s*页\s*---$/.test(trimmed) ||
    /^第\s*\d+\s*页(?:\s*[/／共]\s*\d+\s*页)?$/.test(trimmed) ||
    /^Page\s+\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(trimmed) ||
    /^[-—–]\s*\d+\s*[-—–]$/.test(trimmed) ||
    /^\[(?:提示|已安全截断)[：:]/.test(trimmed)
  );
}

function detectExplicitCourseFromText(
  text: string,
  validCourseIds?: Set<string>
): string | undefined {
  const allow = (id: string) => !validCourseIds || validCourseIds.size === 0 || validCourseIds.has(id);

  const explicitIdMatch = text.match(/\b(course-[a-z0-9-]+)\b/i);
  if (explicitIdMatch && allow(explicitIdMatch[1])) {
    return explicitIdMatch[1];
  }

  const tagMatch = text.match(/[【\[（(]\s*(数学二|数二|高等数学|线性代数|英语一|英一|考研英语|南大生物|南京大学生物|生物化学|分子生物学|普通生物学|考研政治|政治|思想政治)\s*[】\]）)]/);
  if (!tagMatch) return undefined;
  const label = tagMatch[1];
  if (/数学|数二|高数|线代/.test(label) && allow('course-math2')) return 'course-math2';
  if (/英语|英一/.test(label) && allow('course-eng1')) return 'course-eng1';
  if (/生物/.test(label) && allow('course-nju-bio')) return 'course-nju-bio';
  if (/政治/.test(label) && allow('course-politics')) return 'course-politics';
  return undefined;
}

function inferSectionHintType(sectionHeading: string): WholePaperDetectedType | undefined {
  const h = sectionHeading.trim();
  if (/多项选择|多选题|不定项|Multiple[- ]?Choice\s*\(?Multi|Select\s+all/i.test(h)) {
    return 'multi';
  }
  const hasFill = /填空/.test(h);
  const hasSubj = /解答|计算|证明|简答|论述|分析|实验设计|问答|名词解释|翻译|写作|Translation|Writing|Short\s*Answer|Essay|Problem/i.test(h);
  if (hasFill && !hasSubj) {
    return 'fill';
  }
  if (hasSubj) {
    return 'short_answer';
  }
  if (/单项选择|单选题|选择题|Single[- ]?Choice|Multiple[- ]?Choice|Use\s+of\s+English|Reading\s+Comprehension|Cloze|Section\s+I\b/i.test(h)) {
    return 'single';
  }
  return undefined;
}

function matchSectionHeading(
  trimmed: string,
  insideExplanationOrAnswer: boolean
): { title: string; hintType?: WholePaperDetectedType } | null {
  if (!trimmed || trimmed.length > 78) return null;
  const cleaned = trimmed.replace(/^#{1,4}\s*/, '').trim();
  if (!cleaned) return null;

  const isStrongExamSectionWord = (s: string) =>
    /(?:选择|单选|多选|不定项|填空|解答|计算|证明|简答|论述|分析|实验|名词解释|翻译|写作|阅读|完形|部分|大题|Section|Part|Reading|Cloze|Translation|Writing|Choice|Answer)/i.test(s);

  const cnNumMatch = cleaned.match(/^([一二三四五六七八九十]+)\s*[、.．:：\s]\s*(.+)$/);
  if (cnNumMatch) {
    if (insideExplanationOrAnswer && !isStrongExamSectionWord(cnNumMatch[2])) {
      return null;
    }
    if (isStrongExamSectionWord(cnNumMatch[2]) || cnNumMatch[2].length <= 28) {
      return {
        title: cleaned,
        hintType: inferSectionHintType(cleaned),
      };
    }
  }

  const cnPartMatch = cleaned.match(/^第\s*[一二三四五六七八九十\d]+\s*[部分大题节]\s*(.*)$/);
  if (cnPartMatch) {
    return {
      title: cleaned,
      hintType: inferSectionHintType(cleaned),
    };
  }

  const enSectionMatch = cleaned.match(/^(?:Section|Part)\s+[IVX\dA-Z]+\b(.*)$/i);
  if (enSectionMatch) {
    return {
      title: cleaned,
      hintType: inferSectionHintType(cleaned),
    };
  }

  return null;
}

type QuestionNumberStyle = 'dot' | 'paren' | 'q';

function matchQuestionNumberStart(
  trimmed: string
): { num: number; rest: string; style: QuestionNumberStyle } | null {
  if (!trimmed) return null;
  // Do not mistake answer/explanation headings for questions
  if (
    /^(?:【|\[)?(?:参考答案|标准答案|答案|解析|思路点拨|答案解析|Answer|Explanation|Solution)/i.test(
      trimmed
    )
  ) {
    return null;
  }

  const qPrefix = trimmed.match(
    /^(?:【\s*)?(?:Q|Question|第)\s*(\d{1,3})\s*(?:题)?(?:\s*】)?\s*(?:[.．、:：\s]\s*)?(.*)$/i
  );
  if (qPrefix) {
    const num = Number.parseInt(qPrefix[1], 10);
    if (num >= 1 && num <= 300) {
      return { num, rest: qPrefix[2].trim(), style: 'q' };
    }
  }

  const dotOrDunhao = trimmed.match(
    /^(\d{1,3})\s*(?:[.．](?:\s+|(?=[^\d\s]))|、\s*)(.*)$/
  );
  if (dotOrDunhao) {
    const num = Number.parseInt(dotOrDunhao[1], 10);
    if (num >= 1 && num <= 300) {
      return { num, rest: dotOrDunhao[2].trim(), style: 'dot' };
    }
  }

  const paren = trimmed.match(/^[（(]\s*(\d{1,3})\s*[)）]\s*(.*)$/);
  if (paren) {
    const num = Number.parseInt(paren[1], 10);
    if (num >= 1 && num <= 300) {
      return { num, rest: paren[2].trim(), style: 'paren' };
    }
  }

  return null;
}

interface ExtractedInlineOptions {
  prefix: string;
  options: string[];
}

function extractInlineOptionsFromLine(
  line: string,
  existingOptionCount: number
): ExtractedInlineOptions | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const mathSpans = findMathSpans(trimmed);
  interface MarkerHit {
    start: number;
    contentStart: number;
    letter: string;
  }

  const hits: MarkerHit[] = [];
  const markerRe =
    /(?:^|(?<=\s))(?:(?:[（(\[])([A-F])[)）\]]\s*|(?:[-*]\s*)?([A-F])(?:[.．、:：)）])\s*)/g;

  let m: RegExpExecArray | null;
  while ((m = markerRe.exec(trimmed)) !== null) {
    const start = m.index;
    if (isInsideMathSpan(start, mathSpans)) continue;
    const letter = (m[1] || m[2] || '').toUpperCase();
    const contentStart = start + m[0].length;
    // Guard against acronyms like "A.B." right at the dot
    const after = trimmed.slice(contentStart);
    if (/^[A-Z]\./.test(after)) continue;
    hits.push({ start, contentStart, letter });
  }

  if (hits.length === 0) return null;

  // Pick the longest valid strictly ascending option marker sequence
  const expectedFirstLetter =
    VALID_OPTION_LETTERS[existingOptionCount] || VALID_OPTION_LETTERS[0];

  let chosen: MarkerHit[] = [];
  for (let startIdx = 0; startIdx < hits.length; startIdx += 1) {
    const first = hits[startIdx];
    const startsAtZero = first.start === 0;
    const isFreshA = first.letter === 'A';
    const isContinuationExpected =
      startsAtZero && first.letter === expectedFirstLetter;

    // A mid-line option list (after stem text) MUST start at 'A' and contain at least 'B'
    if (!startsAtZero && !isFreshA) continue;
    if (startsAtZero && !isFreshA && !isContinuationExpected) continue;

    const seq: MarkerHit[] = [first];
    let lastCode = first.letter.charCodeAt(0);
    for (let j = startIdx + 1; j < hits.length; j += 1) {
      const code = hits[j].letter.charCodeAt(0);
      // Require strictly sequential next letter (A->B->C->D) to avoid splitting prose like "A. Smith ... D. Jones"
      if (code === lastCode + 1) {
        seq.push(hits[j]);
        lastCode = code;
      }
    }

    if (!startsAtZero && seq.length < 2) {
      continue;
    }
    if (seq.length > chosen.length) {
      chosen = seq;
    }
  }

  if (chosen.length === 0) return null;

  // Additional guard for single option at start of line: ensure non-empty content
  const prefix = trimmed.slice(0, chosen[0].start).trim();
  const options: string[] = [];
  for (let k = 0; k < chosen.length; k += 1) {
    const cur = chosen[k];
    const end = k + 1 < chosen.length ? chosen[k + 1].start : trimmed.length;
    const body = trimmed.slice(cur.contentStart, end).trim();
    if (!body) continue;
    options.push(`${cur.letter}. ${body}`);
  }

  if (options.length === 0) return null;
  if (!chosen[0].start && chosen.length === 1 && existingOptionCount === 0 && chosen[0].letter !== 'A') {
    return null;
  }

  return { prefix, options };
}

const ANSWER_MARKER_RE =
  /(?:【\s*(?:参考答案|标准答案|正确答案|答案)\s*】|\[\s*(?:参考答案|标准答案|答案)\s*\]|(?:^|(?<=[\s；;，,。]))(?:参考答案|标准答案|正确答案|答案|Correct\s*Answer|Answer|Ans|Key)\s*[:：])/i;

const EXPLANATION_MARKER_RE =
  /(?:【\s*(?:答案解析|分步解析|详细解析|解析|思路点拨|解题思路|详解|分析)\s*】|\[\s*(?:答案解析|解析|思路点拨)\s*\]|(?:^|(?<=[\s；;，,。]))(?:答案解析|分步解析|详细解析|解析|思路点拨|解题思路|详解|Explanation|Solution|Rationale|Analysis)\s*[:：])/i;

function splitInlineAnswerAndExplanation(text: string): {
  before?: string;
  answer?: string;
  explanation?: string;
  hasAnswerMarker: boolean;
  hasExplanationMarker: boolean;
} {
  const mathSpans = findMathSpans(text);

  const findMarkerOutsideMath = (re: RegExp): { index: number; length: number } | null => {
    const globalRe = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
    let m: RegExpExecArray | null;
    while ((m = globalRe.exec(text)) !== null) {
      if (!isInsideMathSpan(m.index, mathSpans)) {
        return { index: m.index, length: m[0].length };
      }
    }
    return null;
  };

  const ansHit = findMarkerOutsideMath(ANSWER_MARKER_RE);
  const expHit = findMarkerOutsideMath(EXPLANATION_MARKER_RE);

  if (!ansHit && !expHit) {
    return { hasAnswerMarker: false, hasExplanationMarker: false };
  }

  if (ansHit && expHit) {
    if (ansHit.index < expHit.index) {
      return {
        before: text.slice(0, ansHit.index).trim() || undefined,
        answer: text.slice(ansHit.index + ansHit.length, expHit.index).trim(),
        explanation: text.slice(expHit.index + expHit.length).trim(),
        hasAnswerMarker: true,
        hasExplanationMarker: true,
      };
    }
    return {
      before: text.slice(0, expHit.index).trim() || undefined,
      explanation: text.slice(expHit.index + expHit.length, ansHit.index).trim(),
      answer: text.slice(ansHit.index + ansHit.length).trim(),
      hasAnswerMarker: true,
      hasExplanationMarker: true,
    };
  }

  if (ansHit) {
    return {
      before: text.slice(0, ansHit.index).trim() || undefined,
      answer: text.slice(ansHit.index + ansHit.length).trim(),
      hasAnswerMarker: true,
      hasExplanationMarker: false,
    };
  }

  return {
    before: text.slice(0, expHit!.index).trim() || undefined,
    explanation: text.slice(expHit!.index + expHit!.length).trim(),
    hasAnswerMarker: false,
    hasExplanationMarker: true,
  };
}

interface TrailingKeyEntry {
  questionNumber: number;
  answer?: string;
  explanation?: string;
}

function parseCompactAnswerSegment(segment: string): TrailingKeyEntry[] {
  const entries: TrailingKeyEntry[] = [];
  const trimmed = segment.trim();
  if (!trimmed) return entries;

  // Format K1: Range answers like "1-5: A B C D B" or "1~4：ABDA"
  const rangeMatch = trimmed.match(
    /^(\d{1,3})\s*[-~～—–]\s*(\d{1,3})\s*[:：.．、\s]\s*(.+)$/
  );
  if (rangeMatch) {
    const startNum = Number.parseInt(rangeMatch[1], 10);
    const endNum = Number.parseInt(rangeMatch[2], 10);
    const expectedLen = endNum - startNum + 1;
    const rhs = rangeMatch[3].trim();
    if (expectedLen >= 2 && expectedLen <= 100) {
      if (/^[A-Fa-f]+$/.test(rhs) && rhs.length === expectedLen) {
        for (let k = 0; k < expectedLen; k += 1) {
          entries.push({
            questionNumber: startNum + k,
            answer: rhs[k].toUpperCase(),
          });
        }
        return entries;
      }
      const tokens = rhs
        .split(/[\s,，、;；/|]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      if (tokens.length === expectedLen) {
        for (let k = 0; k < expectedLen; k += 1) {
          entries.push({
            questionNumber: startNum + k,
            answer: tokens[k],
          });
        }
        return entries;
      }
    }
  }

  // Format K2: Same-line multiple numbered answers like "1.A 2.BC 3.D" or "(1) A (2) BC"
  const mathSpans = findMathSpans(trimmed);
  const hits: Array<{ start: number; end: number; num: number }> = [];
  const numMarkerRe =
    /(?:^|(?<=[\s;；,，、]))(?:(?:Q|第)?(\d{1,3})(?:题)?\s*(?:[.．](?!\d)|[、:：])\s*|[（(](\d{1,3})[)）]\s*)/gi;

  let m: RegExpExecArray | null;
  while ((m = numMarkerRe.exec(trimmed)) !== null) {
    if (isInsideMathSpan(m.index, mathSpans)) continue;
    const num = Number.parseInt(m[1] || m[2], 10);
    if (num >= 1 && num <= 300) {
      hits.push({ start: m.index, end: m.index + m[0].length, num });
    }
  }

  if (hits.length === 0) return entries;

  for (let i = 0; i < hits.length; i += 1) {
    const cur = hits[i];
    const nextStart = i + 1 < hits.length ? hits[i + 1].start : trimmed.length;
    const rawVal = trimmed
      .slice(cur.end, nextStart)
      .trim()
      .replace(/[;；,，]+$/, '')
      .trim();
    if (!rawVal) continue;
    const split = splitInlineAnswerAndExplanation(rawVal);
    if (split.hasAnswerMarker || split.hasExplanationMarker) {
      entries.push({
        questionNumber: cur.num,
        answer: split.answer || split.before || undefined,
        explanation: split.explanation || undefined,
      });
    } else {
      entries.push({
        questionNumber: cur.num,
        answer: rawVal,
      });
    }
  }

  return entries;
}

function parseTrailingAnswerKeyLines(keyLines: string[]): TrailingKeyEntry[] {
  const entries: TrailingKeyEntry[] = [];
  let activeNum: number | null = null;
  let activeBuffer: string[] = [];

  const flushActive = () => {
    if (activeNum === null) return;
    const joined = activeBuffer.join('\n').trim();
    if (joined) {
      const split = splitInlineAnswerAndExplanation(joined);
      if (split.hasAnswerMarker || split.hasExplanationMarker) {
        entries.push({
          questionNumber: activeNum,
          answer: (split.answer ?? split.before ?? '').trim() || undefined,
          explanation: split.explanation?.trim() || undefined,
        });
      } else {
        entries.push({
          questionNumber: activeNum,
          answer: joined,
        });
      }
    }
    activeNum = null;
    activeBuffer = [];
  };

  for (const rawLine of keyLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (matchSectionHeading(trimmed, false)) {
      flushActive();
      continue;
    }

    // Check compact range or multi-pair line (e.g., "1.A 2.BC 3.D" or "1-5: ABCDA")
    const compact = parseCompactAnswerSegment(trimmed);
    if (compact.length >= 2) {
      flushActive();
      entries.push(...compact);
      continue;
    }

    // Check single numbered start line (e.g., "3. 【答案】ABD" or "4. $3$")
    const qStart = matchQuestionNumberStart(trimmed);
    if (qStart) {
      flushActive();
      activeNum = qStart.num;
      if (qStart.rest) {
        activeBuffer.push(qStart.rest);
      }
      continue;
    }

    if (activeNum !== null) {
      activeBuffer.push(trimmed);
    }
  }

  flushActive();
  return entries;
}

function splitBodyAndTrailingAnswerKey(lines: string[]): {
  bodyLines: string[];
  trailingEntries: TrailingKeyEntry[];
} {
  const unambiguousHeaderRe =
    /^(?:#{1,4}\s*)?(?:【\s*|\[)?(?:参考答案与解析|参考答案及解析|答案与解析|答案及解析|试题答案与解析|参考答案速查|答案速查|全卷参考答案|全卷答案|标准答案与解析|Answer\s*Key|Answers?\s*(?:&|and)\s*Explanations?)(?:\s*】|\])?\s*[:：]?\s*(.*)$/i;
  const genericHeaderRe =
    /^(?:#{1,4}\s*)?(?:【\s*|\[)?(?:参考答案|标准答案|试题答案|答案|Answers?)(?:\s*】|\])?\s*[:：]?\s*(.*)$/i;

  // Quick scan of question starts & inline answers before each line
  let questionsSeen = 0;
  let questionsWithInlineAnswer = 0;
  let currentQuestionHasInlineAnswer = false;
  let currentQuestionHasOptions = false;
  const questionStartNumbers: number[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;

    const unamb = trimmed.match(unambiguousHeaderRe);
    const gen = !unamb ? trimmed.match(genericHeaderRe) : null;

    if ((unamb || gen) && questionsSeen >= 1) {
      const headerTail = (unamb ? unamb[1] : gen![1]).trim();
      const headerTailStartsNumbered =
        headerTail.length === 0 ||
        parseCompactAnswerSegment(headerTail).length >= 1 ||
        Boolean(matchQuestionNumberStart(headerTail));

      if (!headerTailStartsNumbered) {
        if (!currentQuestionHasInlineAnswer) {
          currentQuestionHasInlineAnswer = true;
          questionsWithInlineAnswer += 1;
        }
        continue;
      }

      const tailLines = [
        ...(headerTail ? [headerTail] : []),
        ...lines.slice(i + 1),
      ];
      const parsedTail = parseTrailingAnswerKeyLines(tailLines);

      // Ensure no new full choice question blocks appear after the key header
      const hasSubsequentOptionList = lines
        .slice(i + 1)
        .some((l) => {
          const res = extractInlineOptionsFromLine(l, 0);
          return Boolean(res && res.options.length >= 2);
        });

      const missingInlineBefore = questionsSeen - questionsWithInlineAnswer;
      const tailSameLineMulti = headerTail
        ? parseCompactAnswerSegment(headerTail).length >= 2
        : false;
      const referencesEarlierQuestion = parsedTail.some((e) =>
        questionStartNumbers.includes(e.questionNumber)
      );

      const qualifies =
        !hasSubsequentOptionList &&
        parsedTail.length >= 1 &&
        (Boolean(unamb) ||
          tailSameLineMulti ||
          (parsedTail.length >= 2 &&
            missingInlineBefore >= 2 &&
            referencesEarlierQuestion) ||
          (parsedTail.length === 1 &&
            questionsSeen === 1 &&
            !currentQuestionHasInlineAnswer &&
            currentQuestionHasOptions &&
            headerTail.length > 0 &&
            /^(?:Q|第)?\s*1\s*[.．、:：]/.test(headerTail)));

      if (qualifies) {
        return {
          bodyLines: lines.slice(0, i),
          trailingEntries: parsedTail,
        };
      }
    }

    // Track running question counts before line i
    if (matchQuestionNumberStart(trimmed) && !matchSectionHeading(trimmed, false)) {
      const q = matchQuestionNumberStart(trimmed)!;
      // Only count top-level-looking questions
      if (q.style !== 'paren' || questionsSeen === 0 || currentQuestionHasOptions || currentQuestionHasInlineAnswer) {
        questionsSeen += 1;
        questionStartNumbers.push(q.num);
        currentQuestionHasInlineAnswer = false;
        currentQuestionHasOptions = false;
      }
    } else {
      if (extractInlineOptionsFromLine(trimmed, currentQuestionHasOptions ? 1 : 0)) {
        currentQuestionHasOptions = true;
      }
      const split = splitInlineAnswerAndExplanation(trimmed);
      if (split.hasAnswerMarker && !currentQuestionHasInlineAnswer) {
        currentQuestionHasInlineAnswer = true;
        questionsWithInlineAnswer += 1;
      }
    }
  }

  return { bodyLines: lines, trailingEntries: [] };
}

function inferPaperTitle(preambleLines: string[], defaultTitle?: string): string {
  const skipRe =
    /^(?:考生注意|注意事项|本试卷|考试时间|满分|说明|Directions|Note|Instructions|---)/i;
  const examKeywordRe =
    /(?:真题|模拟|试卷|套卷|考试|考研|联考|冲刺|押题|数学|英语|生物|政治|Exam|Paper|Mock|Test|Quiz)/i;

  const candidates = preambleLines
    .map((l) => l.trim().replace(/^#{1,4}\s*/, '').replace(/^《(.+)》$/, '$1').trim())
    .filter((l) => l.length >= 4 && l.length <= 90 && !skipRe.test(l));

  const preferred = candidates.find((c) => examKeywordRe.test(c));
  if (preferred) return stripRawBoldMarkdown(preferred);
  if (candidates.length > 0) return stripRawBoldMarkdown(candidates[0]);
  return defaultTitle?.trim() || '自定义考研真题套卷';
}

function extractChoiceAnswerLetters(
  rawAnswer: string | string[] | undefined,
  optionKeys: string[]
): string[] {
  if (!rawAnswer) return [];
  const keySet = new Set(optionKeys);
  const rawStr = Array.isArray(rawAnswer)
    ? rawAnswer.join(',')
    : stripRawBoldMarkdown(String(rawAnswer));

  const cleaned = rawStr
    .replace(/^(?:正确)?(?:选项|答案)?(?:为|是|选)?\s*/i, '')
    .replace(/[（(\[【]\s*([A-Fa-f,\s、，]+)\s*[)）\]】]/g, '$1')
    .replace(/项$/g, '')
    .trim();

  if (!cleaned) return [];

  // Pure compact letters like "B" or "BC" or "ABD"
  if (/^[A-Fa-f]{1,6}$/.test(cleaned)) {
    const letters = Array.from(
      new Set(
        cleaned
          .toUpperCase()
          .split('')
          .filter((ch) => keySet.has(ch))
      )
    );
    return letters.sort();
  }

  // Separated letters like "A, B, C" or "A、C" or "A B D"
  const parts = cleaned
    .split(/[\s,，、;；/|]+/)
    .map((p) => p.replace(/[.．、:：)）项]+$/, '').trim())
    .filter(Boolean);

  if (parts.length > 0 && parts.every((p) => /^[A-Fa-f]$/.test(p))) {
    const letters = Array.from(
      new Set(parts.map((p) => p.toUpperCase()).filter((ch) => keySet.has(ch)))
    );
    return letters.sort();
  }

  // Single leading letter followed by explanation text like "B. confirm with..."
  const leading = cleaned.match(/^([A-Fa-f])(?:[.．、:：)）\s]|$)/);
  if (leading && keySet.has(leading[1].toUpperCase())) {
    return [leading[1].toUpperCase()];
  }

  return [];
}

function validateWholePaperItemKatex(item: {
  type: WholePaperDetectedType;
  prompt: string;
  options?: string[];
  correctAnswer: string | string[];
  explanation: string;
}): string | null {
  const checks: Array<{ label: string; value: string }> = [
    { label: '题干', value: item.prompt },
    { label: '解析', value: item.explanation },
  ];
  if (item.options) {
    item.options.forEach((opt, idx) => {
      checks.push({
        label: `选项 ${VALID_OPTION_LETTERS[idx] || idx + 1}`,
        value: opt,
      });
    });
  }
  if (
    typeof item.correctAnswer === 'string' &&
    (item.type === 'fill' || item.type === 'short_answer')
  ) {
    checks.push({ label: '参考答案', value: item.correctAnswer });
  }
  for (const check of checks) {
    const err = validateLatexInText(check.value);
    if (err) {
      return `${check.label}：${err}`;
    }
  }
  return null;
}

export function revalidateParsedPaperItem(
  item: ParsedPaperQuestionItem,
  existingPrompts?: Set<string>
): ParsedPaperQuestionItem {
  const prompt = stripRawBoldMarkdown(item.prompt);
  const explanation = stripRawBoldMarkdown(item.explanation);
  const options = item.options
    ? item.options.map((o) => stripRawBoldMarkdown(o)).filter(Boolean)
    : undefined;

  const isChoice = item.type === 'single' || item.type === 'multi';
  const questionType: QuestionType =
    item.type === 'fill' ? 'short_answer' : item.type;

  let normalizedAnswer: string | string[] = item.correctAnswer;
  let answerMissing = false;
  const warnings: string[] = [];

  if (isChoice) {
    const optRes = normalizeOptions(options || []);
    const keys = optRes.keys.length >= 2 ? optRes.keys : ['A', 'B', 'C', 'D'];
    const letters = extractChoiceAnswerLetters(item.correctAnswer, keys);
    if (letters.length === 0) {
      answerMissing = true;
      normalizedAnswer = item.type === 'multi' ? [] : '';
      warnings.push('选择题缺少有效答案字母，请补充（如 B 或 A,C）');
    } else if (item.type === 'single') {
      normalizedAnswer = letters[0];
    } else {
      normalizedAnswer = letters;
    }
  } else {
    const ansText = Array.isArray(item.correctAnswer)
      ? item.correctAnswer.map((s) => stripRawBoldMarkdown(s)).filter(Boolean).join('\n')
      : stripRawBoldMarkdown(String(item.correctAnswer ?? ''));
    normalizedAnswer = ansText;
    if (!ansText) {
      answerMissing = true;
      warnings.push('主观/填空题缺少参考答案，建议补充便于交卷对照自评');
    }
  }

  const katexError = validateWholePaperItemKatex({
    type: item.type,
    prompt,
    options,
    correctAnswer: normalizedAnswer,
    explanation,
  });

  const promptKey = normalizePromptForDedup(prompt);
  const isDuplicate = existingPrompts
    ? Boolean(promptKey && existingPrompts.has(promptKey))
    : item.isDuplicate;

  return {
    ...item,
    questionType,
    prompt,
    options: isChoice ? options : undefined,
    correctAnswer: normalizedAnswer,
    explanation,
    katexError,
    answerMissing,
    isDuplicate,
    duplicateReason: isDuplicate ? item.duplicateReason || '与现有题库题干重复' : undefined,
    warnings,
  };
}

export function computeWholeExamPaperStats(
  items: ParsedPaperQuestionItem[]
): WholeExamPaperStats {
  let single = 0;
  let multi = 0;
  let fill = 0;
  let shortAnswer = 0;
  let duplicateCount = 0;
  let katexErrorCount = 0;
  let missingAnswerCount = 0;

  for (const item of items) {
    if (item.type === 'single') single += 1;
    else if (item.type === 'multi') multi += 1;
    else if (item.type === 'fill') fill += 1;
    else shortAnswer += 1;

    if (item.isDuplicate) duplicateCount += 1;
    if (item.katexError) katexErrorCount += 1;
    if (item.answerMissing) missingAnswerCount += 1;
  }

  return {
    total: items.length,
    single,
    multi,
    fill,
    shortAnswer,
    subjective: fill + shortAnswer,
    duplicateCount,
    katexErrorCount,
    missingAnswerCount,
  };
}

export function convertParsedPaperItemsToQuestions(
  items: ParsedPaperQuestionItem[],
  overrides?: {
    sourceTag?: string;
    defaultCourseId?: string;
    defaultNodeId?: string;
  }
): Question[] {
  const nowIso = new Date().toISOString();
  const explicitTag = overrides?.sourceTag?.trim();

  return items
    .filter((item) => stripRawBoldMarkdown(item.prompt).length >= 2)
    .map((item) => {
      const prompt = stripRawBoldMarkdown(item.prompt);
      const courseId = item.courseId || overrides?.defaultCourseId || 'course-math2';
      const nodeId = item.nodeId || overrides?.defaultNodeId || COURSE_DEFAULT_NODE[courseId] || 'node-m2-1';
      const sourceTag = explicitTag || item.sourceTag || '自定义考研套卷';
      const questionType: QuestionType =
        item.type === 'fill' ? 'short_answer' : item.type;
      const isChoice = questionType === 'single' || questionType === 'multi';
      const normalizedOpts =
        isChoice && item.options && item.options.length >= 2
          ? normalizeOptions(item.options).options
          : undefined;

      let correctAnswer: string | string[] = item.correctAnswer;
      if (questionType === 'single') {
        const letters = extractChoiceAnswerLetters(
          item.correctAnswer,
          normalizedOpts
            ? normalizedOpts.map((o, idx) => o[0] || VALID_OPTION_LETTERS[idx])
            : ['A', 'B', 'C', 'D']
        );
        correctAnswer = letters[0] || 'A';
      } else if (questionType === 'multi') {
        const letters = extractChoiceAnswerLetters(
          item.correctAnswer,
          normalizedOpts
            ? normalizedOpts.map((o, idx) => o[0] || VALID_OPTION_LETTERS[idx])
            : ['A', 'B', 'C', 'D']
        );
        correctAnswer = letters.length > 0 ? letters : ['A'];
      } else {
        const strAns = Array.isArray(item.correctAnswer)
          ? item.correctAnswer.join('\n')
          : stripRawBoldMarkdown(String(item.correctAnswer ?? ''));
        correctAnswer = strAns || '待核对参考答案（请结合解析与教材自评）';
      }

      const explanation =
        stripRawBoldMarkdown(item.explanation) ||
        '暂无分步解析，建议结合对应考点笔记与真题思路复盘。';

      const promptKey = normalizePromptForDedup(prompt);
      const id = `q-paper-${stableShortHash(`${courseId}|${nodeId}|${promptKey}`)}`;

      return {
        id,
        courseId,
        nodeId,
        type: questionType,
        prompt,
        ...(normalizedOpts && normalizedOpts.length >= 2
          ? { options: normalizedOpts }
          : {}),
        correctAnswer,
        subjectKind: inferSubjectKind(courseId, item.subjectKind),
        explanation,
        difficulty: item.difficulty,
        source: 'imported',
        sourceTag,
        yearTag: item.yearTag || extractYearTag(undefined, sourceTag),
        addedByUser: true,
        createdAt: nowIso,
      };
    });
}

export function parseWholeExamPaper(
  rawText: string,
  options?: WholeExamPaperParseOptions
): WholeExamPaperParseResult {
  const defaultTitle = options?.defaultTitle?.trim() || '自定义考研真题套卷';
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    return {
      paperTitle: defaultTitle,
      items: [],
      warnings: [],
      stats: computeWholeExamPaperStats([]),
    };
  }

  const normalized = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/\u3000/g, '  ');

  const rawLines = normalized
    .split('\n')
    .filter((line) => !isPageNoiseLine(line.trim()));

  const { bodyLines, trailingEntries } = splitBodyAndTrailingAnswerKey(rawLines);

  interface RawPaperBlock {
    questionNumber: number;
    sectionTitle?: string;
    sectionHintType?: WholePaperDetectedType;
    sectionCourseId?: string;
    promptLines: string[];
    options: string[];
    answerLines: string[];
    explanationLines: string[];
    mode: 'prompt' | 'option' | 'answer' | 'explanation';
    sublistMax: number;
  }

  const preambleLines: string[] = [];
  const rawBlocks: RawPaperBlock[] = [];
  let activeBlock: RawPaperBlock | null = null;
  let currentSectionTitle: string | undefined;
  let currentSectionHintType: WholePaperDetectedType | undefined;
  let currentSectionCourseId: string | undefined;
  let sectionNumberStyle: QuestionNumberStyle | null = null;
  let seenAnySectionOrQuestion = false;

  const flushBlock = () => {
    if (activeBlock) {
      rawBlocks.push(activeBlock);
      activeBlock = null;
    }
  };

  const ingestContentIntoActiveBlock = (block: RawPaperBlock, textLine: string) => {
    const trimmed = textLine.trim();
    if (!trimmed) return;

    const split = splitInlineAnswerAndExplanation(trimmed);
    if (split.hasAnswerMarker || split.hasExplanationMarker) {
      if (split.before) {
        if (block.mode === 'prompt' || block.mode === 'option') {
          const optHit = extractInlineOptionsFromLine(split.before, block.options.length);
          if (optHit) {
            if (optHit.prefix) block.promptLines.push(optHit.prefix);
            block.options.push(...optHit.options);
          } else if (block.mode === 'option' && block.options.length > 0) {
            block.options[block.options.length - 1] = `${block.options[block.options.length - 1]} ${split.before}`;
          } else {
            block.promptLines.push(split.before);
          }
        } else if (block.mode === 'answer') {
          block.answerLines.push(split.before);
        } else if (block.mode === 'explanation') {
          block.explanationLines.push(split.before);
        }
      }
      if (split.hasAnswerMarker) {
        block.mode = 'answer';
        block.sublistMax = 0;
        if (split.answer) block.answerLines.push(split.answer);
      }
      if (split.hasExplanationMarker) {
        block.mode = 'explanation';
        block.sublistMax = 0;
        if (split.explanation) block.explanationLines.push(split.explanation);
      }
      return;
    }

    if (block.mode === 'prompt' || block.mode === 'option') {
      const optHit = extractInlineOptionsFromLine(trimmed, block.options.length);
      if (optHit) {
        if (optHit.prefix) {
          block.promptLines.push(optHit.prefix);
        }
        block.options.push(...optHit.options);
        block.mode = 'option';
        return;
      }
      if (block.mode === 'option' && block.options.length > 0) {
        block.options[block.options.length - 1] = `${block.options[block.options.length - 1]} ${trimmed}`;
      } else {
        block.promptLines.push(trimmed);
      }
      return;
    }

    if (block.mode === 'answer') {
      block.answerLines.push(trimmed);
    } else {
      block.explanationLines.push(trimmed);
    }
  };

  for (const rawLine of bodyLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (activeBlock) {
        activeBlock.sublistMax = 0;
      }
      continue;
    }

    const insideAnsOrExp =
      activeBlock !== null &&
      (activeBlock.mode === 'answer' || activeBlock.mode === 'explanation');

    const sectionHit = matchSectionHeading(trimmed, insideAnsOrExp);
    if (sectionHit) {
      flushBlock();
      seenAnySectionOrQuestion = true;
      currentSectionTitle = sectionHit.title;
      currentSectionHintType = sectionHit.hintType;
      currentSectionCourseId = detectExplicitCourseFromText(
        sectionHit.title,
        options?.validCourseIds
      );
      sectionNumberStyle = null;
      continue;
    }

    const qHit = matchQuestionNumberStart(trimmed);
    if (qHit) {
      let shouldStartNewQuestion = true;

      if (activeBlock) {
        const curBlock = activeBlock;
        const curHasAnswer =
          curBlock.answerLines.length > 0 || curBlock.explanationLines.length > 0;
        const curHasOptions = curBlock.options.length >= 2;

        if (qHit.style === 'paren') {
          if (sectionNumberStyle !== 'paren') {
            // Treat (1)/(2) inside a dot-numbered stem/answer as sub-parts unless previous question completed and numbering advances
            const advancesSequentially =
              qHit.num === curBlock.questionNumber + 1 &&
              (curHasAnswer || curHasOptions);
            if (!advancesSequentially) {
              shouldStartNewQuestion = false;
            }
          } else if (insideAnsOrExp && qHit.num === 1 && curBlock.questionNumber >= 2) {
            shouldStartNewQuestion = false;
          }
        } else if (insideAnsOrExp) {
          // Guard numbered steps inside subjective answers/explanations (e.g. "答案：\n1. ...\n2. ...")
          if (qHit.num === 1 && curBlock.sublistMax === 0) {
            if (curBlock.questionNumber >= 1 && !curHasOptions) {
              shouldStartNewQuestion = false;
              curBlock.sublistMax = 1;
            }
          } else if (
            curBlock.sublistMax > 0 &&
            qHit.num === curBlock.sublistMax + 1
          ) {
            shouldStartNewQuestion = false;
            curBlock.sublistMax = qHit.num;
          }
        }
      }

      if (shouldStartNewQuestion) {
        flushBlock();
        seenAnySectionOrQuestion = true;
        if (!sectionNumberStyle) {
          sectionNumberStyle = qHit.style;
        }
        activeBlock = {
          questionNumber: qHit.num,
          sectionTitle: currentSectionTitle,
          sectionHintType: currentSectionHintType,
          sectionCourseId: currentSectionCourseId,
          promptLines: [],
          options: [],
          answerLines: [],
          explanationLines: [],
          mode: 'prompt',
          sublistMax: 0,
        };
        if (qHit.rest) {
          ingestContentIntoActiveBlock(activeBlock, qHit.rest);
        }
        continue;
      }
    }

    if (!seenAnySectionOrQuestion) {
      preambleLines.push(trimmed);
      continue;
    }

    if (activeBlock) {
      ingestContentIntoActiveBlock(activeBlock, trimmed);
    } else {
      // Section intro line (e.g., "每小题 5 分，共 50 分") before first numbered question in section
      preambleLines.push(trimmed);
    }
  }

  flushBlock();

  const paperTitle = inferPaperTitle(preambleLines, options?.defaultTitle);
  const warnings: string[] = [];

  if (rawBlocks.length === 0) {
    warnings.push(
      '未识别到标准题号或大题结构（支持 1. / 1、 / (1) / Q1.），请检查文本排版或点击「填入示例整卷」查看标准示例。'
    );
    return {
      paperTitle,
      items: [],
      warnings,
      stats: computeWholeExamPaperStats([]),
    };
  }

  // Build trailing answer key lookup (supporting both exact questionNumber and sequential fallback)
  const trailingByNum = new Map<number, TrailingKeyEntry[]>();
  for (const entry of trailingEntries) {
    const list = trailingByNum.get(entry.questionNumber) || [];
    list.push(entry);
    trailingByNum.set(entry.questionNumber, list);
  }
  const trailingCursorByNum = new Map<number, number>();

  const defaultCourseId = options?.defaultCourseId || 'course-math2';
  const defaultNodeId =
    options?.defaultNodeId || COURSE_DEFAULT_NODE[defaultCourseId] || 'node-m2-1';
  const resolvedPaperSourceTag =
    options?.defaultSourceTag?.trim() || paperTitle;
  const paperYearTag = extractYearTag(undefined, resolvedPaperSourceTag);

  const resolveNodeForCourse = (courseId: string): string => {
    if (courseId === defaultCourseId) return defaultNodeId;
    if (options?.nodeToCourseMap) {
      for (const [nId, cId] of options.nodeToCourseMap.entries()) {
        if (cId === courseId) return nId;
      }
    }
    const officialDefault = COURSE_DEFAULT_NODE[courseId];
    if (
      officialDefault &&
      (!options?.validNodeIds ||
        options.validNodeIds.size === 0 ||
        options.validNodeIds.has(officialDefault))
    ) {
      return officialDefault;
    }
    return defaultNodeId;
  };

  const existingPrompts = new Set<string>(
    (options?.existingQuestions || []).map((q) => normalizePromptForDedup(q.prompt))
  );
  const seenInPaperPrompts = new Set<string>();

  const items: ParsedPaperQuestionItem[] = [];

  for (let idx = 0; idx < rawBlocks.length; idx += 1) {
    const block = rawBlocks[idx];
    let promptText = stripRawBoldMarkdown(block.promptLines.join('\n'));
    if (!promptText) continue;

    // Backfill trailing answer / explanation if available
    const numCandidates = trailingByNum.get(block.questionNumber);
    let backfilled: TrailingKeyEntry | undefined;
    if (numCandidates && numCandidates.length > 0) {
      const cursor = trailingCursorByNum.get(block.questionNumber) ?? 0;
      if (cursor < numCandidates.length) {
        backfilled = numCandidates[cursor];
        trailingCursorByNum.set(block.questionNumber, cursor + 1);
      }
    } else if (trailingEntries.length === rawBlocks.length && !block.answerLines.length) {
      backfilled = trailingEntries[idx];
    }

    let rawAnswerText = stripRawBoldMarkdown(block.answerLines.join('\n'));
    if (!rawAnswerText && backfilled?.answer) {
      rawAnswerText = stripRawBoldMarkdown(backfilled.answer);
    }

    let explanationText = stripRawBoldMarkdown(block.explanationLines.join('\n'));
    if (!explanationText && backfilled?.explanation) {
      explanationText = stripRawBoldMarkdown(backfilled.explanation);
    }

    // Normalize options if present
    let normalizedOptions: string[] | undefined;
    let optionKeys: string[] = [];
    if (block.options.length >= 2) {
      const optRes = normalizeOptions(block.options);
      if (optRes.options.length >= 2) {
        normalizedOptions = optRes.options;
        optionKeys = optRes.keys;
      }
    }

    // Optional extraction of parenthesized answer at end of stem when no explicit answer exists
    if (!rawAnswerText && normalizedOptions && optionKeys.length >= 2) {
      const parenAnsMatch = promptText.match(
        /[（(]\s*([A-Fa-f]{1,4})\s*[)）]\s*[。？?.!]?\s*$/
      );
      if (parenAnsMatch) {
        const candidateLetters = extractChoiceAnswerLetters(
          parenAnsMatch[1],
          optionKeys
        );
        if (candidateLetters.length > 0) {
          rawAnswerText = candidateLetters.join('');
          promptText = promptText.replace(
            /[（(]\s*[A-Fa-f]{1,4}\s*[)）](\s*[。？?.!]?\s*)$/,
            '（ ）$1'
          );
        }
      }
    }

    // Detect courseId from explicit question/section tag or fallback to defaultCourseId
    const questionTagCourse = detectExplicitCourseFromText(
      promptText,
      options?.validCourseIds
    );
    const resolvedCourseId =
      questionTagCourse || block.sectionCourseId || defaultCourseId;
    const resolvedNodeId = resolveNodeForCourse(resolvedCourseId);

    // Strip leading bracket subject tag from prompt only? Keep it cleanly or strip if desired—keeping concise context or stripping `[course-xxx]`
    promptText = promptText.replace(/^\[course-[a-z0-9-]+\]\s*/i, '').trim();

    // Determine type: single | multi | fill | short_answer
    let detectedType: WholePaperDetectedType;
    let finalAnswer: string | string[];
    let answerMissing = false;
    const itemWarnings: string[] = [];

    if (normalizedOptions && optionKeys.length >= 2) {
      const letters = extractChoiceAnswerLetters(rawAnswerText, optionKeys);
      const promptSuggestsMulti =
        /(?:多选|多项选择|正确的有|错误的有|属于.{0,12}的有|下列叙述正确的有|Select\s+all)/i.test(
          promptText
        );

      if (letters.length >= 2) {
        detectedType = 'multi';
        finalAnswer = letters;
      } else if (letters.length === 1) {
        if (block.sectionHintType === 'multi') {
          detectedType = 'multi';
          finalAnswer = letters;
        } else {
          detectedType = 'single';
          finalAnswer = letters[0];
        }
      } else {
        detectedType =
          block.sectionHintType === 'multi' || promptSuggestsMulti
            ? 'multi'
            : 'single';
        finalAnswer = detectedType === 'multi' ? [] : '';
        answerMissing = true;
        itemWarnings.push('未检测到选项答案，请在预览中手动补全');
      }
    } else {
      const hasBlankCue =
        /(?:_{2,}|（\s{2,}）|\(\s{2,}\)|【\s*】|＝\s*$|=\s*$)/.test(promptText);
      const sectionIsPureFill = block.sectionHintType === 'fill';
      const sectionMentionsFill = Boolean(
        block.sectionTitle && /填空/.test(block.sectionTitle)
      );

      if (
        sectionIsPureFill ||
        (sectionMentionsFill && hasBlankCue) ||
        (!block.sectionHintType && hasBlankCue)
      ) {
        detectedType = 'fill';
      } else {
        detectedType = 'short_answer';
      }

      finalAnswer = rawAnswerText;
      if (!rawAnswerText) {
        answerMissing = true;
        itemWarnings.push('未检测到参考答案，建议补充以便交卷对照');
      }
    }

    const finalExplanation =
      explanationText || '暂无分步解析，建议结合对应考点笔记与真题思路复盘。';

    const katexError = validateWholePaperItemKatex({
      type: detectedType,
      prompt: promptText,
      options: normalizedOptions,
      correctAnswer: finalAnswer,
      explanation: finalExplanation,
    });

    const promptKey = normalizePromptForDedup(promptText);
    let isDuplicate = false;
    let duplicateReason: string | undefined;
    if (promptKey && existingPrompts.has(promptKey)) {
      isDuplicate = true;
      duplicateReason = '与现有题库题干重复';
    } else if (promptKey && seenInPaperPrompts.has(promptKey)) {
      isDuplicate = true;
      duplicateReason = '与本卷前面题目重复';
    }
    if (promptKey) {
      seenInPaperPrompts.add(promptKey);
    }

    const questionType: QuestionType =
      detectedType === 'fill' ? 'short_answer' : detectedType;

    items.push({
      uid: `paper-item-${idx + 1}-${stableShortHash(`${idx}|${promptKey}`)}`,
      questionNumber: block.questionNumber,
      sectionTitle: block.sectionTitle,
      type: detectedType,
      questionType,
      courseId: resolvedCourseId,
      nodeId: resolvedNodeId,
      prompt: promptText,
      ...(normalizedOptions ? { options: normalizedOptions } : {}),
      correctAnswer: finalAnswer,
      explanation: finalExplanation,
      difficulty: detectedType === 'short_answer' ? 4 : 3,
      sourceTag: resolvedPaperSourceTag,
      yearTag: paperYearTag,
      subjectKind: inferSubjectKind(resolvedCourseId),
      isDuplicate,
      duplicateReason,
      katexError,
      answerMissing,
      warnings: itemWarnings,
    });
  }

  const stats = computeWholeExamPaperStats(items);
  if (stats.missingAnswerCount > 0) {
    warnings.push(
      `有 ${stats.missingAnswerCount} 道题暂未匹配到参考答案，可在下方预览卡片点击「编辑」手动补全。`
    );
  }
  if (stats.katexErrorCount > 0) {
    warnings.push(
      `检测到 ${stats.katexErrorCount} 道题含 KaTeX 公式语法异常，修复后即可一键入库或直接开考。`
    );
  }
  if (stats.duplicateCount > 0) {
    warnings.push(
      `对照现有题库发现 ${stats.duplicateCount} 道重复题，入库时将自动去重（也可一键剔除）。`
    );
  }

  return {
    paperTitle,
    items,
    warnings,
    stats,
  };
}
