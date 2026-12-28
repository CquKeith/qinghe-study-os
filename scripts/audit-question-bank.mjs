#!/usr/bin/env node
/**
 * 青禾学律 · QingHe StudyOS — Automated Question Bank, Arsenal & KaTeX Integrity Audit (v3.9.0)
 *
 * Audits ALL 220 base+supplement questions across:
 *   - src/data/math2Bank.ts
 *   - src/data/english1Bank.ts
 *   - src/data/bioPoliticsBank.ts
 *   - src/data/supplementBank.ts
 *
 * PLUS all 6 lazy Official Super Content Arsenal packs:
 *   - src/data/arsenal/eng1Vocab1200.ts     (1,200 unique words across 30 lists, valid IPA, examples)
 *   - src/data/arsenal/eng1Readings14.ts    (14 new passages -> 20 total, 60 Qs, 100% verbatim highlightSentence)
 *   - src/data/arsenal/math2Mother40.ts     (45 new multiSolution mother Qs -> 125 Math II total)
 *   - src/data/arsenal/njuBio500Cards.ts    (500 unique NJU Bio flashcards, 0 dupes vs base/self, KaTeX Rules A & B)
 *   - src/data/arsenal/njuBioExp20.ts       (14 new cases + 6 base = 20 NJU Bio experimental design cases)
 *   - src/data/arsenal/politicsTraps150.ts  (150 unique Politics multi-choice traps + 5 analysis frameworks)
 *
 * PLUS Wave 11 (v3.9.0) lazy expansion & interactive lab datasets:
 *   - src/data/mockYearPapers.ts            (3 simulated year packs: 2024/2025/2026 = 36 Qs -> 511 total audited Qs)
 *   - src/data/eng1SmallThree.ts            (10 cloze / 100 blanks + 10 new-type / 50 blanks + 10 Part C / 50 sentences)
 *   - src/data/bioAssayKineticsData.ts      (4 enzyme inhibition modes + 12 WB/PCR/ChIP/FACS troubleshooting assay cases)
 *
 * Also checks all 38 KnowledgeNodes, 116 FormulaItems, 82 Eng1 LongSentences, all EssayTemplates, and raw `.latex` fields
 * against AGENTS.md Section 4 (strict KaTeX `throwOnError: true` + zero raw `**` markdown asterisks).
 *
 * Usage: node scripts/audit-question-bank.mjs
 */

import esbuild from 'esbuild';
import katex from 'katex';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

async function loadTsModule(relPath) {
  const absPath = path.join(ROOT, relPath);
  const res = await esbuild.build({
    entryPoints: [absPath],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'es2022',
  });
  const code = res.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  return await import(dataUrl);
}

// Mirror MathText.tsx tokenizer so audit matches runtime KaTeX behavior 1:1
const MATH_HINT_RE = /[\\^_{}=<>+\-*/∫∑∏√∞±×÷≤≥≠≈→←↔∂∇]/;

function isEscaped(source, index) {
  let backslashes = 0;
  let pos = index - 1;
  while (pos >= 0 && source[pos] === '\\') {
    backslashes += 1;
    pos -= 1;
  }
  return backslashes % 2 === 1;
}

function tokenizeMathText(input) {
  const segments = [];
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
      textBuf += '$';
      i += 2;
      continue;
    }
    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '[') {
      let closeIdx = -1;
      let searchPos = i + 2;
      while (searchPos < len - 1) {
        if (input[searchPos] === '\\' && input[searchPos + 1] === ']' && !isEscaped(input, searchPos)) {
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
        if (input[searchPos] === '\n' || input[searchPos] === '\r') break;
        if (input[searchPos] === '\\' && input[searchPos + 1] === ')' && !isEscaped(input, searchPos)) {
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
        if (input[searchPos] === '$' && input[searchPos + 1] === '$' && !isEscaped(input, searchPos)) {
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
          if (ch === '\n' || ch === '\r') break;
          if (ch === '$' && !isEscaped(input, searchPos) && input[searchPos + 1] !== '$') {
            const afterChar = input[searchPos + 1];
            const inner = input.slice(i + 1, searchPos);
            const trimmed = inner.trim();
            const followedByDigit = afterChar !== undefined && /[0-9]/.test(afterChar);
            const strictInline =
              trimmed.length > 0 && !/^\s/.test(inner) && !/\s$/.test(inner) && !followedByDigit;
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
          flushText();
          segments.push({ type: 'inline', value: input.slice(i + 1, closeIdx).trim() });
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

const RAW_BOLD_RE = /\*\*[^*]+\*\*/;
const UNWRAPPED_LATEX_RE =
  /\\(frac|lim|int|iint|sum|prod|sqrt|alpha|beta|gamma|delta|lambda|theta|sigma|omega|infty|cdot|times|le|ge|ne|to|rightarrow|partial|nabla|mathrm|text|operatorname|begin|end)\b/;

function normalizeStem(prompt) {
  return String(prompt || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[，。！？、；：（）()【】\[\]“”"'`.,!?;:]/g, '');
}

async function main() {
  const [
    m2,
    e1,
    bp,
    sup,
    bioPath,
    arsVocab,
    arsRead,
    arsMath,
    arsBioCards,
    arsBioExp,
    arsPol,
    eng1Small3,
    mockYearPapersMod,
    bioAssayMod,
  ] = await Promise.all([
    loadTsModule('src/data/math2Bank.ts'),
    loadTsModule('src/data/english1Bank.ts'),
    loadTsModule('src/data/bioPoliticsBank.ts'),
    loadTsModule('src/data/supplementBank.ts'),
    loadTsModule('src/data/bioPathwayData.ts'),
    loadTsModule('src/data/arsenal/eng1Vocab1200.ts'),
    loadTsModule('src/data/arsenal/eng1Readings14.ts'),
    loadTsModule('src/data/arsenal/math2Mother40.ts'),
    loadTsModule('src/data/arsenal/njuBio500Cards.ts'),
    loadTsModule('src/data/arsenal/njuBioExp20.ts'),
    loadTsModule('src/data/arsenal/politicsTraps150.ts'),
    loadTsModule('src/data/eng1SmallThree.ts'),
    loadTsModule('src/data/mockYearPapers.ts'),
    loadTsModule('src/data/bioAssayKineticsData.ts'),
  ]);

  const courses = [m2.MATH2_COURSE, e1.ENG1_COURSE, bp.NJU_BIO_COURSE, bp.POLITICS_COURSE];
  const nodes = [...m2.MATH2_NODES, ...e1.ENG1_NODES, ...bp.NJU_BIO_NODES, ...bp.POLITICS_NODES];
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const baseQuestions = [
    ...m2.MATH2_QUESTIONS,
    ...e1.ENG1_QUESTIONS,
    ...bp.NJU_BIO_QUESTIONS,
    ...bp.POLITICS_QUESTIONS,
  ];
  const supplementQuestions = sup.SUPPLEMENT_QUESTIONS || [];
  const basePlusSupQuestions = [...baseQuestions, ...supplementQuestions];

  const arsenalReadingQuestions = arsRead.ENG1_ARSENAL_READING_QUESTIONS || [];
  const arsenalMathQuestions = arsMath.MATH2_ARSENAL_MOTHER_QUESTIONS || [];
  const arsenalPoliticsQuestions = arsPol.POLITICS_ARSENAL_TRAPS_150 || [];
  const arsenalPoliticsFrameworks = arsPol.POLITICS_ANALYSIS_FRAMEWORKS || [];
  const mockYearPacks = mockYearPapersMod.MOCK_YEAR_PAPERS || [];
  const mockYearQuestions =
    typeof mockYearPapersMod.getAllMockYearQuestions === 'function'
      ? mockYearPapersMod.getAllMockYearQuestions()
      : mockYearPacks.flatMap((pack) => pack.questions || []);
  const allCombinedQuestions = [
    ...basePlusSupQuestions,
    ...arsenalReadingQuestions,
    ...arsenalMathQuestions,
    ...arsenalPoliticsQuestions,
    ...mockYearQuestions,
  ];

  const errors = [];
  let katexExpressionsChecked = 0;

  function addError(scope, message) {
    errors.push(`[${scope}] ${message}`);
  }

  function auditMixedText(scope, text, { forbidBackticks = false } = {}) {
    if (typeof text !== 'string') return;
    if (RAW_BOLD_RE.test(text)) {
      addError(scope, `Contains raw markdown bold asterisks: ${text.match(RAW_BOLD_RE)[0]}`);
    }
    if (forbidBackticks && text.includes('`')) {
      addError(scope, 'Contains raw backtick character');
    }
    const segs = tokenizeMathText(text);
    for (const seg of segs) {
      if (seg.type === 'inline' || seg.type === 'block') {
        katexExpressionsChecked += 1;
        try {
          katex.renderToString(seg.value, {
            displayMode: seg.type === 'block',
            throwOnError: true,
            strict: false,
            trust: false,
          });
        } catch (err) {
          addError(scope, `KaTeX parse error (${err.message}) on: ${seg.value}`);
        }
      } else {
        if (/\$/.test(seg.value) && !/\$\d/.test(seg.value)) {
          addError(scope, `Unclosed or stray "$" delimiter in text segment: ${seg.value.slice(0, 80)}`);
        }
        if (UNWRAPPED_LATEX_RE.test(seg.value)) {
          addError(scope, `Unwrapped LaTeX command outside $...$: ${seg.value.match(UNWRAPPED_LATEX_RE)[0]}`);
        }
      }
    }
  }

  function auditRawLatex(scope, latex) {
    if (typeof latex !== 'string' || !latex.trim()) {
      addError(scope, 'Empty raw .latex field');
      return;
    }
    const trimmed = latex.trim();
    if (/^\$|\$$/.test(trimmed)) {
      addError(scope, `Raw .latex field MUST NOT have leading/trailing $ delimiter: ${trimmed.slice(0, 60)}`);
    }
    katexExpressionsChecked += 1;
    try {
      katex.renderToString(trimmed, {
        displayMode: true,
        throwOnError: true,
        strict: false,
        trust: false,
      });
    } catch (err) {
      addError(scope, `KaTeX parse error in raw .latex (${err.message}): ${trimmed.slice(0, 80)}`);
    }
  }

  // 1. Validate course & node baseline integrity
  if (courses.length !== 4) {
    addError('CATALOG', `Expected 4 courses, found ${courses.length}`);
  }
  if (nodes.length !== 38) {
    addError('CATALOG', `Expected 38 knowledge nodes, found ${nodes.length}`);
  }
  if (basePlusSupQuestions.length < 220) {
    addError(
      'CATALOG',
      `Expected >= 220 base+supplement questions, found ${basePlusSupQuestions.length}`
    );
  }

  // 2. Audit ALL questions (220 base+supplement + 60 arsenal Eng1 readings + 45 arsenal Math II mother = 325)
  const seenIds = new Set();
  const seenStems = new Map();
  const validTypes = new Set(['single', 'multi', 'short_answer', 'feynman']);
  let readingHighlightChecked = 0;
  let multiSolutionChecked = 0;

  const arsenalQuestionIdSet = new Set([
    ...arsenalReadingQuestions.map((q) => q.id),
    ...arsenalMathQuestions.map((q) => q.id),
    ...arsenalPoliticsQuestions.map((q) => q.id),
  ]);

  for (const q of allCombinedQuestions) {
    const scope = `Q:${q.id || '<missing-id>'}`;
    const isArsenalQ = arsenalQuestionIdSet.has(q.id);

    if (!q.id || typeof q.id !== 'string') {
      addError(scope, 'Missing string id');
    } else if (seenIds.has(q.id)) {
      addError(scope, `Duplicate question id "${q.id}"`);
    } else {
      seenIds.add(q.id);
    }

    if (!q.prompt || !q.prompt.trim()) {
      addError(scope, 'Empty prompt');
    } else {
      const norm = normalizeStem(q.prompt);
      if (seenStems.has(norm)) {
        addError(scope, `Duplicate/near-duplicate prompt stem (matches ${seenStems.get(norm)})`);
      } else {
        seenStems.set(norm, q.id);
      }
    }

    if (!courseMap.has(q.courseId)) {
      addError(scope, `Invalid courseId "${q.courseId}"`);
    }
    const node = nodeMap.get(q.nodeId);
    if (!node) {
      addError(scope, `Invalid nodeId "${q.nodeId}"`);
    } else if (node.courseId !== q.courseId) {
      addError(
        scope,
        `courseId mismatch: question has "${q.courseId}" but node "${q.nodeId}" belongs to "${node.courseId}"`
      );
    }

    if (!validTypes.has(q.type)) {
      addError(scope, `Invalid question type "${q.type}"`);
    }
    if (!q.explanation || !q.explanation.trim()) {
      addError(scope, 'Empty explanation');
    }
    if (![1, 2, 3, 4, 5].includes(q.difficulty)) {
      addError(scope, `Invalid difficulty "${q.difficulty}"`);
    }

    if (q.type === 'single') {
      if (!Array.isArray(q.options) || q.options.length < 4) {
        addError(scope, `single question must have options.length >= 4 (got ${q.options?.length ?? 0})`);
      } else {
        const keys = q.options.map((opt) => opt.trim().match(/^([A-Z])\./)?.[1]);
        if (keys.some((k) => !k) || new Set(keys).size !== keys.length) {
          addError(scope, `Invalid or duplicate option prefixes: ${JSON.stringify(keys)}`);
        }
        if (typeof q.correctAnswer !== 'string' || !keys.includes(q.correctAnswer.trim())) {
          addError(scope, `single correctAnswer "${q.correctAnswer}" not in option keys ${JSON.stringify(keys)}`);
        }
      }
    } else if (q.type === 'multi') {
      if (!Array.isArray(q.options) || q.options.length < 4) {
        addError(scope, `multi question must have options.length >= 4 (got ${q.options?.length ?? 0})`);
      } else {
        const keys = q.options.map((opt) => opt.trim().match(/^([A-Z])\./)?.[1]);
        if (keys.some((k) => !k) || new Set(keys).size !== keys.length) {
          addError(scope, `Invalid or duplicate option prefixes: ${JSON.stringify(keys)}`);
        }
        const ansArr = Array.isArray(q.correctAnswer)
          ? q.correctAnswer.map((s) => String(s).trim())
          : String(q.correctAnswer || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
        const uniqueSorted = [...new Set(ansArr)].sort();
        if (ansArr.length < 2) {
          addError(scope, `multi correctAnswer must have >= 2 keys (got ${JSON.stringify(q.correctAnswer)})`);
        }
        if (ansArr.length !== uniqueSorted.length) {
          addError(scope, `multi correctAnswer contains duplicate keys: ${JSON.stringify(q.correctAnswer)}`);
        }
        if (Array.isArray(q.correctAnswer) && ansArr.join(',') !== uniqueSorted.join(',')) {
          addError(scope, `multi correctAnswer array is not sorted: ${JSON.stringify(q.correctAnswer)}`);
        }
        if (!ansArr.every((k) => keys.includes(k))) {
          addError(scope, `multi correctAnswer ${JSON.stringify(ansArr)} has key outside options ${JSON.stringify(keys)}`);
        }
      }
    } else if (q.type === 'short_answer' || q.type === 'feynman') {
      if (typeof q.correctAnswer !== 'string' || !q.correctAnswer.trim()) {
        addError(scope, `${q.type} must have non-empty string correctAnswer`);
      }
      if (!Array.isArray(q.gradingRubric) || q.gradingRubric.length === 0) {
        addError(scope, `${q.type} must have non-empty gradingRubric`);
      } else if (q.gradingRubric.some((item) => typeof item !== 'string' || !item.trim())) {
        addError(scope, `${q.type} gradingRubric contains empty entry`);
      }
    }

    // Passage & highlightSentence strict verbatim substring integrity
    if (q.passage) {
      if (!q.passage.title?.trim() || !Array.isArray(q.passage.paragraphs) || q.passage.paragraphs.length === 0) {
        addError(scope, 'Invalid passage structure');
      } else if (q.passage.highlightSentence) {
        readingHighlightChecked += 1;
        const joinedSpace = q.passage.paragraphs.join(' ');
        const joinedNewline = q.passage.paragraphs.join('\n');
        if (!joinedSpace.includes(q.passage.highlightSentence)) {
          addError(scope, 'passage.highlightSentence is not a verbatim substring of passage paragraphs (space-joined)');
        }
        if (isArsenalQ && !joinedNewline.includes(q.passage.highlightSentence)) {
          addError(scope, 'arsenal passage.highlightSentence is not a verbatim substring of passage paragraphs (newline-joined)');
        }
      } else if (isArsenalQ) {
        addError(scope, 'arsenal reading question missing required passage.highlightSentence');
      }
      auditMixedText(`${scope}.passage.title`, q.passage.title, { forbidBackticks: isArsenalQ });
      (q.passage.paragraphs || []).forEach((p, idx) =>
        auditMixedText(`${scope}.passage.p[${idx}]`, p, { forbidBackticks: isArsenalQ })
      );
    }

    // multiSolution audit (required on all 45 Math II arsenal mother questions)
    if (q.multiSolution) {
      multiSolutionChecked += 1;
      for (const field of ['fastTrick', 'standardMethod', 'examTrap']) {
        const val = q.multiSolution[field];
        if (typeof val !== 'string' || !val.trim()) {
          addError(scope, `multiSolution.${field} must be a non-empty string`);
        } else {
          auditMixedText(`${scope}.multiSolution.${field}`, val, { forbidBackticks: isArsenalQ });
        }
      }
    }

    // KaTeX + zero raw `**` checks across all user-visible question fields
    auditMixedText(`${scope}.prompt`, q.prompt, { forbidBackticks: isArsenalQ });
    auditMixedText(`${scope}.explanation`, q.explanation, { forbidBackticks: isArsenalQ });
    if (typeof q.correctAnswer === 'string') {
      auditMixedText(`${scope}.correctAnswer`, q.correctAnswer, { forbidBackticks: isArsenalQ });
    }
    (q.options || []).forEach((opt, idx) =>
      auditMixedText(`${scope}.options[${idx}]`, opt, { forbidBackticks: isArsenalQ })
    );
    (q.gradingRubric || []).forEach((rub, idx) =>
      auditMixedText(`${scope}.gradingRubric[${idx}]`, rub, { forbidBackticks: isArsenalQ })
    );
  }

  // 3. Audit all 38 KnowledgeNodes, 116 Formulas, 82 LongSentences, all EssayTemplates, and all 269 base flashcards
  for (const n of nodes) {
    auditMixedText(`NODE:${n.id}.title`, n.title);
    auditMixedText(`NODE:${n.id}.summary`, n.summary);
    (n.keyPoints || []).forEach((kp, idx) => auditMixedText(`NODE:${n.id}.keyPoints[${idx}]`, kp));
    (n.formulasOrTerms || []).forEach((ft, idx) => auditMixedText(`NODE:${n.id}.formulasOrTerms[${idx}]`, ft));
    if (n.notes) auditMixedText(`NODE:${n.id}.notes`, n.notes);
  }

  const math2Formulas = m2.MATH2_FORMULAS || [];
  if (math2Formulas.length !== 116) {
    addError('FORMULAS', `Expected 116 Math II FormulaItems, found ${math2Formulas.length}`);
  }
  const formulaIdSet = new Set();
  const formulaNameMap = new Map();
  for (const f of math2Formulas) {
    const scope = `FORMULA:${f.id || '?'}`;
    if (!f.id || formulaIdSet.has(f.id)) {
      addError(scope, `Missing or duplicate formula id "${f.id}"`);
    } else {
      formulaIdSet.add(f.id);
    }
    const normName = normalizeStem(f.name);
    if (!normName) {
      addError(scope, 'Empty formula name');
    } else if (formulaNameMap.has(normName)) {
      addError(scope, `Duplicate formula name (matches ${formulaNameMap.get(normName)}): ${f.name}`);
    } else {
      formulaNameMap.set(normName, f.id);
    }
    if (!f.chapter || !String(f.chapter).trim()) {
      addError(scope, 'Missing chapter');
    }
    if (!f.usageTip || !String(f.usageTip).trim()) {
      addError(scope, 'Empty usageTip');
    }
    if (![1, 2, 3, 4, 5].includes(f.importance)) {
      addError(scope, `Invalid importance "${f.importance}"`);
    }
    auditMixedText(`${scope}.name`, f.name);
    auditMixedText(`${scope}.usageTip`, f.usageTip);
    auditMixedText(`${scope}.pitfall`, f.pitfall);
    auditRawLatex(`${scope}.latex`, f.latex);
  }

  const eng1LongSentences = e1.ENG1_LONG_SENTENCES || [];
  if (eng1LongSentences.length !== 82) {
    addError('LONG_SENTENCES', `Expected 82 Eng1 LongSentences, found ${eng1LongSentences.length}`);
  }
  const sentenceIdSet = new Set();
  const sentenceStemMap = new Map();
  for (const s of eng1LongSentences) {
    const scope = `SENTENCE:${s.id || '?'}`;
    if (!s.id || sentenceIdSet.has(s.id)) {
      addError(scope, `Missing or duplicate long sentence id "${s.id}"`);
    } else {
      sentenceIdSet.add(s.id);
    }
    const normSent = normalizeStem(s.sentence);
    if (!normSent || String(s.sentence || '').trim().length < 40) {
      addError(scope, 'Empty or too-short long sentence');
    } else if (sentenceStemMap.has(normSent)) {
      addError(scope, `Duplicate long sentence (matches ${sentenceStemMap.get(normSent)})`);
    } else {
      sentenceStemMap.set(normSent, s.id);
    }
    if (!s.source || !String(s.source).trim()) addError(scope, 'Empty source');
    if (!s.mainClause || !String(s.mainClause).trim()) addError(scope, 'Empty mainClause');
    if (!s.translation || !String(s.translation).trim()) addError(scope, 'Empty translation');
    if (!Array.isArray(s.clauseBreakdown) || s.clauseBreakdown.length < 2) {
      addError(scope, 'Expected >= 2 clauseBreakdown entries');
    }
    if (!Array.isArray(s.scoringPoints) || s.scoringPoints.length < 2) {
      addError(scope, 'Expected >= 2 scoringPoints entries');
    }
    if (![1, 2, 3, 4, 5].includes(s.difficulty)) {
      addError(scope, `Invalid difficulty "${s.difficulty}"`);
    }
    auditMixedText(`${scope}.source`, s.source);
    auditMixedText(`${scope}.sentence`, s.sentence);
    auditMixedText(`${scope}.mainClause`, s.mainClause);
    auditMixedText(`${scope}.translation`, s.translation);
    (s.clauseBreakdown || []).forEach((b, idx) =>
      auditMixedText(`${scope}.clauseBreakdown[${idx}]`, b)
    );
    (s.scoringPoints || []).forEach((p, idx) =>
      auditMixedText(`${scope}.scoringPoints[${idx}]`, p)
    );
  }

  const eng1EssayTemplates = e1.ENG1_ESSAY_TEMPLATES || [];
  if (eng1EssayTemplates.length < 8) {
    addError('ESSAY_TEMPLATES', `Expected >= 8 Eng1 EssayTemplates, found ${eng1EssayTemplates.length}`);
  }
  const essayIdSet = new Set();
  const essayTitleMap = new Map();
  const essayBodyMap = new Map();
  for (const tpl of eng1EssayTemplates) {
    const scope = `ESSAY:${tpl.id || '?'}`;
    if (!tpl.id || essayIdSet.has(tpl.id)) {
      addError(scope, `Missing or duplicate essay template id "${tpl.id}"`);
    } else {
      essayIdSet.add(tpl.id);
    }
    if (tpl.kind !== 'part_a' && tpl.kind !== 'part_b') {
      addError(scope, `Invalid kind "${tpl.kind}"`);
    }
    const normTitle = normalizeStem(tpl.title);
    if (!normTitle) {
      addError(scope, 'Empty title');
    } else if (essayTitleMap.has(normTitle)) {
      addError(scope, `Duplicate essay template title (matches ${essayTitleMap.get(normTitle)}): ${tpl.title}`);
    } else {
      essayTitleMap.set(normTitle, tpl.id);
    }
    const normBody = normalizeStem(tpl.sampleEssay);
    if (!normBody || String(tpl.sampleEssay || '').trim().length < 200) {
      addError(scope, 'Empty or too-short sampleEssay');
    } else if (essayBodyMap.has(normBody)) {
      addError(scope, `Duplicate sampleEssay body (matches ${essayBodyMap.get(normBody)})`);
    } else {
      essayBodyMap.set(normBody, tpl.id);
    }
    if (!tpl.scenario || !String(tpl.scenario).trim()) addError(scope, 'Empty scenario');
    if (!Array.isArray(tpl.structure) || tpl.structure.length < 3) {
      addError(scope, 'Expected >= 3 structure steps');
    }
    if (!Array.isArray(tpl.highScoreSentences) || tpl.highScoreSentences.length < 3) {
      addError(scope, 'Expected >= 3 highScoreSentences');
    }
    auditMixedText(`${scope}.title`, tpl.title);
    auditMixedText(`${scope}.scenario`, tpl.scenario);
    (tpl.structure || []).forEach((st, idx) =>
      auditMixedText(`${scope}.structure[${idx}]`, st)
    );
    (tpl.highScoreSentences || []).forEach((hs, idx) =>
      auditMixedText(`${scope}.highScoreSentences[${idx}]`, hs)
    );
    auditMixedText(`${scope}.sampleEssay`, tpl.sampleEssay);
  }

  const baseFlashcards = [
    ...m2.MATH2_FORMULA_FLASHCARDS,
    ...e1.ENG1_VOCAB_FLASHCARDS,
    ...bp.BIO_TERM_FLASHCARDS,
  ];
  let rawLatexChecked = m2.MATH2_FORMULAS.length;
  for (const fc of baseFlashcards) {
    auditMixedText(`FLASHCARD:${fc.id}.front`, fc.front);
    auditMixedText(`FLASHCARD:${fc.id}.back`, fc.back);
    if (fc.latex !== undefined) {
      rawLatexChecked += 1;
      auditRawLatex(`FLASHCARD:${fc.id}.latex`, fc.latex);
    }
  }

  // -------------------------------------------------------------------------
  // 4. Audit All 5 Official Super Content Arsenal Packs (v3.1.0)
  // -------------------------------------------------------------------------

  // 4A. Arsenal Pack 1: Eng1 1,200 Unique Vocab Words across 30 Lists
  const eng1Vocab = typeof arsVocab.getEng1Vocab1200 === 'function' ? arsVocab.getEng1Vocab1200() : [];
  if (arsVocab.ENG1_VOCAB_LIST_COUNT !== 30) {
    addError('ARSENAL:VOCAB', `Expected ENG1_VOCAB_LIST_COUNT=30, got ${arsVocab.ENG1_VOCAB_LIST_COUNT}`);
  }
  if (arsVocab.ENG1_VOCAB_TOTAL !== 1200 || eng1Vocab.length !== 1200) {
    addError(
      'ARSENAL:VOCAB',
      `Expected 1,200 vocab entries (ENG1_VOCAB_TOTAL=${arsVocab.ENG1_VOCAB_TOTAL}, actual=${eng1Vocab.length})`
    );
  }
  const vocabWordSet = new Set();
  const vocabIdSet = new Set();
  const listCounts = new Map();
  const validTiers = new Set(['核心高频', '进阶高频', '冲刺拔高']);
  let vocabSecondaryCount = 0;

  for (const entry of eng1Vocab) {
    const scope = `ARSENAL:VOCAB:${entry.id || entry.word || '?'}`;
    if (!entry.id || vocabIdSet.has(entry.id)) {
      addError(scope, `Missing or duplicate vocab id "${entry.id}"`);
    } else {
      vocabIdSet.add(entry.id);
    }
    const lowerWord = String(entry.word || '').trim().toLowerCase();
    if (!lowerWord || !/^[a-z][a-z\-']*$/.test(lowerWord)) {
      addError(scope, `Invalid English vocab word "${entry.word}"`);
    } else if (vocabWordSet.has(lowerWord)) {
      addError(scope, `Duplicate vocab word "${lowerWord}"`);
    } else {
      vocabWordSet.add(lowerWord);
    }
    if (!Number.isInteger(entry.listNumber) || entry.listNumber < 1 || entry.listNumber > 30) {
      addError(scope, `Invalid listNumber ${entry.listNumber}`);
    } else {
      listCounts.set(entry.listNumber, (listCounts.get(entry.listNumber) || 0) + 1);
    }
    if (!validTiers.has(entry.frequencyTier)) {
      addError(scope, `Invalid frequencyTier "${entry.frequencyTier}"`);
    }
    const phonetic = String(entry.phonetic || '').trim();
    if (!/^\/[^/\n]+\/$/.test(phonetic)) {
      addError(scope, `Invalid IPA phonetic "${phonetic}" (expected /.../)`);
    }
    if (!entry.meaning || !String(entry.meaning).trim()) {
      addError(scope, 'Empty meaning');
    }
    if (!entry.rootHint || !String(entry.rootHint).trim()) {
      addError(scope, 'Empty rootHint');
    }
    if (!entry.example || !String(entry.example).trim() || String(entry.example).trim().length < 15) {
      addError(scope, 'Empty or too-short example sentence');
    }
    if (entry.secondaryMeaning && String(entry.secondaryMeaning).trim()) {
      vocabSecondaryCount += 1;
    }
    for (const fld of ['meaning', 'secondaryMeaning', 'rootHint', 'example']) {
      if (entry[fld]) {
        auditMixedText(`${scope}.${fld}`, entry[fld], { forbidBackticks: true });
      }
    }
  }
  for (let listNum = 1; listNum <= 30; listNum += 1) {
    const cnt = listCounts.get(listNum) || 0;
    if (cnt !== 40) {
      addError('ARSENAL:VOCAB', `List ${listNum} expected 40 words, got ${cnt}`);
    }
  }
  if (typeof arsVocab.getEng1VocabByLists === 'function') {
    const sampleSubset = arsVocab.getEng1VocabByLists([1, 15, 30]);
    if (sampleSubset.length !== 120) {
      addError('ARSENAL:VOCAB', `getEng1VocabByLists([1,15,30]) expected 120 words, got ${sampleSubset.length}`);
    }
  } else {
    addError('ARSENAL:VOCAB', 'Missing getEng1VocabByLists helper export');
  }

  // 4B. Arsenal Pack 2: 20 Total Eng1 Reading Passages (6 base + 14 arsenal)
  const baseReadingTitles = new Set(
    e1.ENG1_QUESTIONS.filter((q) => q.passage?.title).map((q) => q.passage.title.trim())
  );
  const arsenalReadingTitles = new Set(
    arsenalReadingQuestions.filter((q) => q.passage?.title).map((q) => q.passage.title.trim())
  );
  const totalEng1Passages = new Set([...baseReadingTitles, ...arsenalReadingTitles]).size;

  if (baseReadingTitles.size !== 6) {
    addError('ARSENAL:READINGS', `Expected 6 base Eng1 reading passages, found ${baseReadingTitles.size}`);
  }
  if (arsRead.ENG1_ARSENAL_PASSAGES_COUNT !== 14 || arsenalReadingTitles.size !== 14) {
    addError(
      'ARSENAL:READINGS',
      `Expected 14 arsenal Eng1 reading passages (const=${arsRead.ENG1_ARSENAL_PASSAGES_COUNT}, uniqueTitles=${arsenalReadingTitles.size})`
    );
  }
  if (totalEng1Passages !== 20) {
    addError('ARSENAL:READINGS', `Expected 20 distinct Eng1 reading passages total, found ${totalEng1Passages}`);
  }
  if (arsenalReadingQuestions.length !== 60) {
    addError('ARSENAL:READINGS', `Expected 60 arsenal Eng1 reading questions, found ${arsenalReadingQuestions.length}`);
  }
  for (const q of arsenalReadingQuestions) {
    if (!q.passage || !Array.isArray(q.passage.paragraphs) || q.passage.paragraphs.length !== 4) {
      addError(`ARSENAL:READINGS:${q.id}`, `Expected 4 paragraphs per arsenal passage (got ${q.passage?.paragraphs?.length ?? 0})`);
    }
  }

  // 4C. Arsenal Pack 3: 125 Total Math II Questions (80 base+sup + 45 arsenal mother with multiSolution)
  const baseMath2Count = basePlusSupQuestions.filter((q) => q.courseId === 'course-math2').length;
  const totalMath2Count = baseMath2Count + arsenalMathQuestions.length;
  if (baseMath2Count !== 80) {
    addError('ARSENAL:MATH2', `Expected 80 base+sup Math II questions, found ${baseMath2Count}`);
  }
  if (arsenalMathQuestions.length !== 45) {
    addError('ARSENAL:MATH2', `Expected 45 arsenal Math II mother questions, found ${arsenalMathQuestions.length}`);
  }
  if (totalMath2Count !== 125) {
    addError('ARSENAL:MATH2', `Expected 125 total Math II questions, found ${totalMath2Count}`);
  }
  const coveredMathNodes = new Set();
  for (const q of arsenalMathQuestions) {
    coveredMathNodes.add(q.nodeId);
    if (!q.multiSolution) {
      addError(`ARSENAL:MATH2:${q.id}`, 'Missing required multiSolution { fastTrick, standardMethod, examTrap }');
    }
  }
  for (const n of m2.MATH2_NODES) {
    if (!coveredMathNodes.has(n.id)) {
      addError('ARSENAL:MATH2', `Math II arsenal mother questions missing coverage for node ${n.id}`);
    }
  }

  // 4D. Arsenal Pack 4: 500 Unique NJU Bio Flashcards (0 dupes vs base or self, KaTeX Rules A & B)
  const arsenalBioCards = arsBioCards.NJU_BIO_ARSENAL_500_CARDS || [];
  if (arsenalBioCards.length !== 500) {
    addError('ARSENAL:BIO500', `Expected 500 NJU Bio arsenal flashcards, found ${arsenalBioCards.length}`);
  }
  const baseBioFronts = new Map(
    bp.BIO_TERM_FLASHCARDS.map((fc) => [normalizeStem(fc.front), fc.id])
  );
  const arsenalBioIds = new Set();
  const arsenalBioFronts = new Map();
  let arsenalBioLatexCount = 0;

  for (const fc of arsenalBioCards) {
    const scope = `ARSENAL:BIO500:${fc.id || '?'}`;
    if (!fc.id || arsenalBioIds.has(fc.id)) {
      addError(scope, `Missing or duplicate bio flashcard id "${fc.id}"`);
    } else {
      arsenalBioIds.add(fc.id);
    }
    if (fc.deck !== 'bio_term' || fc.courseId !== 'course-nju-bio') {
      addError(scope, `Expected deck="bio_term" & courseId="course-nju-bio" (got ${fc.deck}/${fc.courseId})`);
    }
    const normFront = normalizeStem(fc.front);
    if (!normFront) {
      addError(scope, 'Empty flashcard front');
    } else if (baseBioFronts.has(normFront)) {
      addError(scope, `Duplicate front vs base bioPoliticsBank (${baseBioFronts.get(normFront)}): ${fc.front}`);
    } else if (arsenalBioFronts.has(normFront)) {
      addError(scope, `Duplicate front inside njuBio500Cards (${arsenalBioFronts.get(normFront)}): ${fc.front}`);
    } else {
      arsenalBioFronts.set(normFront, fc.id);
    }

    auditMixedText(`${scope}.front`, fc.front, { forbidBackticks: true });
    if (fc.pos) auditMixedText(`${scope}.pos`, fc.pos, { forbidBackticks: true });
    auditMixedText(`${scope}.back`, fc.back, { forbidBackticks: true });
    if (fc.secondaryMeaning) auditMixedText(`${scope}.secondaryMeaning`, fc.secondaryMeaning, { forbidBackticks: true });
    if (fc.mnemonic) auditMixedText(`${scope}.mnemonic`, fc.mnemonic, { forbidBackticks: true });
    if (fc.example) auditMixedText(`${scope}.example`, fc.example, { forbidBackticks: true });
    if (fc.exampleZh) auditMixedText(`${scope}.exampleZh`, fc.exampleZh, { forbidBackticks: true });
    if (fc.latex !== undefined) {
      rawLatexChecked += 1;
      arsenalBioLatexCount += 1;
      auditRawLatex(`${scope}.latex`, fc.latex);
    }
  }

  // 4E. Arsenal Pack 5: 20 NJU Bio Experimental Design Cases (6 base + 14 arsenal)
  const baseBioExp = bioPath.EXPERIMENTAL_DESIGN_SCENARIOS || [];
  const arsenalBioExp = arsBioExp.NJU_BIO_ARSENAL_EXP_14 || [];
  const allBioExp = [...baseBioExp, ...arsenalBioExp];

  if (baseBioExp.length !== 6) {
    addError('ARSENAL:BIOEXP', `Expected 6 base experimental design cases, found ${baseBioExp.length}`);
  }
  if (arsenalBioExp.length !== 14) {
    addError('ARSENAL:BIOEXP', `Expected 14 arsenal experimental design cases, found ${arsenalBioExp.length}`);
  }
  if (allBioExp.length !== 20) {
    addError('ARSENAL:BIOEXP', `Expected 20 total experimental design cases, found ${allBioExp.length}`);
  }
  const expIdSet = new Set();
  const expTitleSet = new Set();
  const validExpCategories = new Set(['molecular', 'biochemistry', 'cell_biology']);
  const validExpDiffs = new Set(['进阶', '压轴']);

  for (const sc of allBioExp) {
    const scope = `EXP:${sc.id || '?'}`;
    const isArsenalExp = String(sc.id || '').startsWith('exp-ars-');
    if (!sc.id || expIdSet.has(sc.id)) {
      addError(scope, `Missing or duplicate experimental scenario id "${sc.id}"`);
    } else {
      expIdSet.add(sc.id);
    }
    const normTitle = normalizeStem(sc.title);
    if (!normTitle || expTitleSet.has(normTitle)) {
      addError(scope, `Missing or duplicate experimental scenario title "${sc.title}"`);
    } else {
      expTitleSet.add(normTitle);
    }
    if (!validExpCategories.has(sc.category)) {
      addError(scope, `Invalid category "${sc.category}"`);
    }
    if (!validExpDiffs.has(sc.difficulty)) {
      addError(scope, `Invalid difficulty "${sc.difficulty}"`);
    }
    if (!Array.isArray(sc.recommendedTechniques) || sc.recommendedTechniques.length < 3) {
      addError(scope, 'Expected >= 3 recommendedTechniques');
    }
    if (!Array.isArray(sc.scoringKeywords) || sc.scoringKeywords.length < 6) {
      addError(scope, 'Expected >= 6 scoringKeywords');
    }
    const ma = sc.modelAnswer || {};
    for (const stepKey of ['hypothesis', 'controls', 'techniques', 'expectedResults', 'troubleshooting']) {
      if (typeof ma[stepKey] !== 'string' || !ma[stepKey].trim()) {
        addError(scope, `Missing modelAnswer.${stepKey}`);
      } else {
        auditMixedText(`${scope}.modelAnswer.${stepKey}`, ma[stepKey], { forbidBackticks: isArsenalExp });
      }
    }
    auditMixedText(`${scope}.title`, sc.title, { forbidBackticks: isArsenalExp });
    auditMixedText(`${scope}.background`, sc.background, { forbidBackticks: isArsenalExp });
    auditMixedText(`${scope}.taskPrompt`, sc.taskPrompt, { forbidBackticks: isArsenalExp });
  }

  // 4F. Arsenal Pack 6: 150 Politics Multi-Choice Trap Questions + 5 Analysis Frameworks
  if (arsenalPoliticsQuestions.length !== 150) {
    addError(
      'ARSENAL:POLITICS150',
      `Expected 150 Politics multi-choice trap questions, found ${arsenalPoliticsQuestions.length}`
    );
  }
  const polModuleCounts = {
    mayuan: 0,
    xinsixiang: 0,
    shigang: 0,
    sixiu: 0,
    shizheng: 0,
  };
  const polMayuanNodeSet = new Set(['node-pol-1', 'node-pol-2', 'node-pol-3', 'node-pol-4']);
  const polCoveredNodes = new Set();

  for (const q of arsenalPoliticsQuestions) {
    const scope = `ARSENAL:POLITICS150:${q.id || '?'}`;
    polCoveredNodes.add(q.nodeId);
    if (q.type !== 'multi') {
      addError(scope, `Expected type="multi", got "${q.type}"`);
    }
    if (q.courseId !== 'course-politics') {
      addError(scope, `Expected courseId="course-politics", got "${q.courseId}"`);
    }
    if (q.subjectKind !== 'politics') {
      addError(scope, `Expected subjectKind="politics", got "${q.subjectKind}"`);
    }
    if (!Array.isArray(q.options) || q.options.length !== 4) {
      addError(scope, `Expected exactly 4 options, got ${q.options?.length ?? 0}`);
    }
    if (!Array.isArray(q.correctAnswer) || q.correctAnswer.length < 2 || q.correctAnswer.length > 4) {
      addError(
        scope,
        `Expected array correctAnswer with 2–4 choices, got ${JSON.stringify(q.correctAnswer)}`
      );
    }
    if (polMayuanNodeSet.has(q.nodeId)) polModuleCounts.mayuan += 1;
    else if (q.nodeId === 'node-pol-5') polModuleCounts.xinsixiang += 1;
    else if (q.nodeId === 'node-pol-6') polModuleCounts.shigang += 1;
    else if (q.nodeId === 'node-pol-7') polModuleCounts.sixiu += 1;
    else if (q.nodeId === 'node-pol-8') polModuleCounts.shizheng += 1;
    else addError(scope, `Unexpected politics nodeId "${q.nodeId}"`);
  }

  for (const n of bp.POLITICS_NODES) {
    if (!polCoveredNodes.has(n.id)) {
      addError('ARSENAL:POLITICS150', `Politics arsenal missing coverage for node ${n.id}`);
    }
  }
  const expectedPolQuotas = {
    mayuan: 35,
    xinsixiang: 45,
    shigang: 35,
    sixiu: 20,
    shizheng: 15,
  };
  for (const [modKey, expectedCount] of Object.entries(expectedPolQuotas)) {
    if (polModuleCounts[modKey] !== expectedCount) {
      addError(
        'ARSENAL:POLITICS150',
        `Module "${modKey}" expected ${expectedCount} questions, got ${polModuleCounts[modKey]}`
      );
    }
  }

  if (arsenalPoliticsFrameworks.length !== 5) {
    addError(
      'ARSENAL:POLITICS_FW',
      `Expected 5 Politics analysis frameworks, found ${arsenalPoliticsFrameworks.length}`
    );
  }
  const fwIdSet = new Set();
  const fwTitleSet = new Set();
  for (const fw of arsenalPoliticsFrameworks) {
    const scope = `ARSENAL:POLITICS_FW:${fw.id || '?'}`;
    if (!fw.id || fwIdSet.has(fw.id)) {
      addError(scope, `Missing or duplicate framework id "${fw.id}"`);
    } else {
      fwIdSet.add(fw.id);
    }
    const normTitle = normalizeStem(fw.title);
    if (!normTitle || fwTitleSet.has(normTitle)) {
      addError(scope, `Missing or duplicate framework title "${fw.title}"`);
    } else {
      fwTitleSet.add(normTitle);
    }
    if (!fw.questionNumber?.trim() || !fw.moduleLabel?.trim()) {
      addError(scope, 'Missing questionNumber or moduleLabel');
    }
    if (!Array.isArray(fw.targetTopics) || fw.targetTopics.length < 2) {
      addError(scope, 'Expected >= 2 targetTopics');
    }
    if (!Array.isArray(fw.reviewSteps) || fw.reviewSteps.length < 3) {
      addError(scope, 'Expected >= 3 reviewSteps');
    }
    if (!Array.isArray(fw.scoringTemplates) || fw.scoringTemplates.length < 3) {
      addError(scope, 'Expected >= 3 scoringTemplates');
    } else {
      fw.scoringTemplates.forEach((tpl, idx) => {
        if (!tpl.angle?.trim() || !tpl.principle?.trim() || !tpl.applicationCue?.trim()) {
          addError(scope, `scoringTemplates[${idx}] has empty field`);
        }
        auditMixedText(`${scope}.scoringTemplates[${idx}].angle`, tpl.angle, { forbidBackticks: true });
        auditMixedText(`${scope}.scoringTemplates[${idx}].principle`, tpl.principle, { forbidBackticks: true });
        auditMixedText(`${scope}.scoringTemplates[${idx}].applicationCue`, tpl.applicationCue, { forbidBackticks: true });
      });
    }
    if (typeof fw.copyableTemplate !== 'string' || fw.copyableTemplate.trim().length < 120) {
      addError(scope, 'copyableTemplate must be a substantial copy-ready template (>= 120 chars)');
    } else {
      auditMixedText(`${scope}.copyableTemplate`, fw.copyableTemplate, { forbidBackticks: true });
    }
    if (!Array.isArray(fw.examRedlines) || fw.examRedlines.length < 2) {
      addError(scope, 'Expected >= 2 examRedlines');
    }
    auditMixedText(`${scope}.title`, fw.title, { forbidBackticks: true });
    (fw.targetTopics || []).forEach((t, idx) =>
      auditMixedText(`${scope}.targetTopics[${idx}]`, t, { forbidBackticks: true })
    );
    (fw.reviewSteps || []).forEach((s, idx) =>
      auditMixedText(`${scope}.reviewSteps[${idx}]`, s, { forbidBackticks: true })
    );
    (fw.examRedlines || []).forEach((r, idx) =>
      auditMixedText(`${scope}.examRedlines[${idx}]`, r, { forbidBackticks: true })
    );
  }

  // -------------------------------------------------------------------------
  // 4G. Wave 11 (v3.9.0): 3 Simulated Year Paper Packs (2024 / 2025 / 2026 = 36 Qs)
  // -------------------------------------------------------------------------
  if (mockYearPacks.length !== 3) {
    addError('V39:MOCK_PAPERS', `Expected 3 mock year paper packs, found ${mockYearPacks.length}`);
  }
  if (mockYearQuestions.length !== 36) {
    addError('V39:MOCK_PAPERS', `Expected 36 mock year paper questions, found ${mockYearQuestions.length}`);
  }
  const seenMockYears = new Set();
  for (const pack of mockYearPacks) {
    const scope = `V39:MOCK_PACK:${pack.year || pack.id || '?'}`;
    if (!['2024', '2025', '2026'].includes(pack.year) || seenMockYears.has(pack.year)) {
      addError(scope, `Invalid or duplicate mock paper year "${pack.year}"`);
    } else {
      seenMockYears.add(pack.year);
    }
    if (!Array.isArray(pack.questions) || pack.questions.length !== 12) {
      addError(scope, `Expected 12 questions in pack ${pack.year}, got ${pack.questions?.length ?? 0}`);
    }
    auditMixedText(`${scope}.title`, pack.title);
    auditMixedText(`${scope}.styleTag`, pack.styleTag);
    auditMixedText(`${scope}.subtitle`, pack.subtitle);
    (pack.highlights || []).forEach((hl, idx) =>
      auditMixedText(`${scope}.highlights[${idx}]`, hl)
    );
  }

  // -------------------------------------------------------------------------
  // 4H. Wave 11 (v3.9.0): English I 30-Pt Small Three (Cloze 10 + NewType 10 + Part C 10)
  // -------------------------------------------------------------------------
  const eng1ClozePassages = eng1Small3.ENG1_CLOZE_PASSAGES || [];
  const eng1NewTypeSets = eng1Small3.ENG1_NEW_TYPE_SETS || [];
  const eng1TranslationSets = eng1Small3.ENG1_TRANSLATION_SETS || [];

  if (eng1ClozePassages.length !== 10) {
    addError('V39:ENG1_CLOZE', `Expected 10 cloze passages, found ${eng1ClozePassages.length}`);
  }
  let clozeBlankTotal = 0;
  const clozeIdSet = new Set();
  const validClozeKeys = new Set(['A', 'B', 'C', 'D']);
  for (const p of eng1ClozePassages) {
    const scope = `V39:CLOZE:${p.id || '?'}`;
    if (!p.id || clozeIdSet.has(p.id)) {
      addError(scope, `Missing or duplicate cloze id "${p.id}"`);
    } else {
      clozeIdSet.add(p.id);
    }
    auditMixedText(`${scope}.title`, p.title);
    auditMixedText(`${scope}.titleZh`, p.titleZh);
    auditMixedText(`${scope}.topic`, p.topic);
    auditMixedText(`${scope}.sourceStyle`, p.sourceStyle);
    auditMixedText(`${scope}.passage`, p.passage);
    auditMixedText(`${scope}.takeaway`, p.takeaway);
    if (!Array.isArray(p.blanks) || p.blanks.length !== 10) {
      addError(scope, `Expected 10 blanks per cloze passage, got ${p.blanks?.length ?? 0}`);
    } else {
      for (const blank of p.blanks) {
        clozeBlankTotal += 1;
        const bScope = `${scope}.blank[${blank.number}]`;
        if (!String(p.passage || '').includes(`[${blank.number}]`)) {
          addError(bScope, `Passage text missing blank placeholder "[${blank.number}]"`);
        }
        if (!validClozeKeys.has(blank.answer)) {
          addError(bScope, `Invalid cloze answer "${blank.answer}"`);
        }
        for (const optKey of ['A', 'B', 'C', 'D']) {
          const val = blank.options?.[optKey];
          if (typeof val !== 'string' || !val.trim()) {
            addError(bScope, `Missing option ${optKey}`);
          } else {
            auditMixedText(`${bScope}.opt.${optKey}`, val);
          }
        }
        auditMixedText(`${bScope}.explanation`, blank.explanation);
      }
    }
  }

  if (eng1NewTypeSets.length !== 10) {
    addError('V39:ENG1_NEWTYPE', `Expected 10 new-type sets, found ${eng1NewTypeSets.length}`);
  }
  let newTypeBlankTotal = 0;
  const newTypeIdSet = new Set();
  const newTypeKindCounts = { gap_fill: 0, ordering: 0, heading_match: 0 };
  const validNewTypeKeys = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  for (const nt of eng1NewTypeSets) {
    const scope = `V39:NEWTYPE:${nt.id || '?'}`;
    if (!nt.id || newTypeIdSet.has(nt.id)) {
      addError(scope, `Missing or duplicate new-type id "${nt.id}"`);
    } else {
      newTypeIdSet.add(nt.id);
    }
    if (nt.kind in newTypeKindCounts) {
      newTypeKindCounts[nt.kind] += 1;
    } else {
      addError(scope, `Invalid new-type kind "${nt.kind}"`);
    }
    auditMixedText(`${scope}.title`, nt.title);
    auditMixedText(`${scope}.titleZh`, nt.titleZh);
    auditMixedText(`${scope}.topic`, nt.topic);
    auditMixedText(`${scope}.intro`, nt.intro);
    auditMixedText(`${scope}.strategyNote`, nt.strategyNote);
    (nt.segments || []).forEach((seg, idx) => {
      if (seg.label) auditMixedText(`${scope}.seg[${idx}].label`, seg.label);
      if (seg.text) auditMixedText(`${scope}.seg[${idx}].text`, seg.text);
      (seg.clueKeywords || []).forEach((kw, kIdx) =>
        auditMixedText(`${scope}.seg[${idx}].clue[${kIdx}]`, kw)
      );
    });
    const optKeySet = new Set();
    (nt.options || []).forEach((opt) => {
      if (!validNewTypeKeys.has(opt.key) || optKeySet.has(opt.key)) {
        addError(scope, `Invalid or duplicate option key "${opt.key}"`);
      } else {
        optKeySet.add(opt.key);
      }
      auditMixedText(`${scope}.opt[${opt.key}]`, opt.text);
      (opt.clueKeywords || []).forEach((kw, kIdx) =>
        auditMixedText(`${scope}.opt[${opt.key}].clue[${kIdx}]`, kw)
      );
    });
    if (!Array.isArray(nt.blanks) || nt.blanks.length !== 5) {
      addError(scope, `Expected 5 blanks per new-type set, got ${nt.blanks?.length ?? 0}`);
    } else {
      for (const blank of nt.blanks) {
        newTypeBlankTotal += 1;
        if (!optKeySet.has(blank.answer)) {
          addError(scope, `Blank ${blank.number} answer "${blank.answer}" not in options`);
        }
        auditMixedText(`${scope}.blank[${blank.number}].logicChain`, blank.logicChain);
        (blank.clueKeywords || []).forEach((kw, kIdx) =>
          auditMixedText(`${scope}.blank[${blank.number}].clue[${kIdx}]`, kw)
        );
      }
    }
  }
  if (
    newTypeKindCounts.gap_fill !== 4 ||
    newTypeKindCounts.ordering !== 3 ||
    newTypeKindCounts.heading_match !== 3
  ) {
    addError(
      'V39:ENG1_NEWTYPE',
      `Expected 4 gap_fill / 3 ordering / 3 heading_match, got ${JSON.stringify(newTypeKindCounts)}`
    );
  }

  if (eng1TranslationSets.length !== 10) {
    addError('V39:ENG1_TRANS', `Expected 10 Part C translation sets, found ${eng1TranslationSets.length}`);
  }
  let translationSentenceTotal = 0;
  const transSetIdSet = new Set();
  const transSentenceIdSet = new Set();
  for (const ts of eng1TranslationSets) {
    const scope = `V39:TRANS:${ts.id || '?'}`;
    if (!ts.id || transSetIdSet.has(ts.id)) {
      addError(scope, `Missing or duplicate translation set id "${ts.id}"`);
    } else {
      transSetIdSet.add(ts.id);
    }
    auditMixedText(`${scope}.title`, ts.title);
    auditMixedText(`${scope}.titleZh`, ts.titleZh);
    auditMixedText(`${scope}.topic`, ts.topic);
    auditMixedText(`${scope}.contextPassage`, ts.contextPassage);
    auditMixedText(`${scope}.discourseTip`, ts.discourseTip);
    if (!Array.isArray(ts.sentences) || ts.sentences.length !== 5) {
      addError(scope, `Expected 5 sentences per translation set, got ${ts.sentences?.length ?? 0}`);
    } else {
      for (const sent of ts.sentences) {
        translationSentenceTotal += 1;
        const sScope = `${scope}.sent:${sent.id || sent.number}`;
        if (!sent.id || transSentenceIdSet.has(sent.id)) {
          addError(sScope, `Missing or duplicate translation sentence id "${sent.id}"`);
        } else {
          transSentenceIdSet.add(sent.id);
        }
        if (!sent.english?.trim() || !sent.referenceZh?.trim()) {
          addError(sScope, 'Empty english or referenceZh');
        }
        if (!Array.isArray(sent.scoringKeywords) || sent.scoringKeywords.length < 2) {
          addError(sScope, 'Expected >= 2 scoringKeywords');
        }
        auditMixedText(`${sScope}.english`, sent.english);
        auditMixedText(`${sScope}.referenceZh`, sent.referenceZh);
        auditMixedText(`${sScope}.techniqueNote`, sent.techniqueNote);
        (sent.scoringKeywords || []).forEach((kw, idx) =>
          auditMixedText(`${sScope}.kw[${idx}]`, kw)
        );
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4I. Wave 11 (v3.9.0): NJU Bio Enzyme Kinetics (4 Modes) & 12 Experimental Assay Cases
  // -------------------------------------------------------------------------
  const inhibitionMetaMap = bioAssayMod.INHIBITION_MODE_META || {};
  const requiredInhibitionModes = ['none', 'competitive', 'noncompetitive', 'uncompetitive'];
  for (const modeId of requiredInhibitionModes) {
    const meta = inhibitionMetaMap[modeId];
    const scope = `V39:KINETICS:${modeId}`;
    if (!meta) {
      addError(scope, `Missing INHIBITION_MODE_META entry for "${modeId}"`);
      continue;
    }
    for (const fld of [
      'name',
      'englishName',
      'bindingTarget',
      'kmTrend',
      'vmaxTrend',
      'lbIntersection',
      'equationProse',
      'classicExamples',
      'njuExamTip',
      'flashcardFront',
      'flashcardBack',
    ]) {
      auditMixedText(`${scope}.${fld}`, meta[fld]);
    }
    rawLatexChecked += 2;
    auditRawLatex(`${scope}.formulaLatex`, meta.formulaLatex);
    auditRawLatex(`${scope}.flashcardLatex`, meta.flashcardLatex);
  }

  const bioAssayCases = bioAssayMod.BIO_ASSAY_CASES || [];
  if (bioAssayCases.length !== 12) {
    addError('V39:BIO_ASSAY', `Expected 12 NJU Bio assay troubleshooting cases, found ${bioAssayCases.length}`);
  }
  const bioAssayIdSet = new Set();
  const bioAssayCodeSet = new Set();
  const bioAssayCatCounts = {
    western_blot: 0,
    pcr_gel: 0,
    chip_luciferase: 0,
    facs: 0,
  };
  for (const ac of bioAssayCases) {
    const scope = `V39:BIO_ASSAY:${ac.id || '?'}`;
    if (!ac.id || bioAssayIdSet.has(ac.id)) {
      addError(scope, `Missing or duplicate bio assay case id "${ac.id}"`);
    } else {
      bioAssayIdSet.add(ac.id);
    }
    if (!ac.code || bioAssayCodeSet.has(ac.code)) {
      addError(scope, `Missing or duplicate bio assay code "${ac.code}"`);
    } else {
      bioAssayCodeSet.add(ac.code);
    }
    if (ac.category in bioAssayCatCounts) {
      bioAssayCatCounts[ac.category] += 1;
    } else {
      addError(scope, `Invalid bio assay category "${ac.category}"`);
    }
    if (!nodeMap.has(ac.linkedNodeId)) {
      addError(scope, `Invalid linkedNodeId "${ac.linkedNodeId}"`);
    }
    if (!Array.isArray(ac.options) || ac.options.length !== 4) {
      addError(scope, `Expected 4 options, got ${ac.options?.length ?? 0}`);
    }
    if (![0, 1, 2, 3].includes(ac.correctIndex)) {
      addError(scope, `Invalid correctIndex "${ac.correctIndex}"`);
    }
    if (!Array.isArray(ac.remediationSteps) || ac.remediationSteps.length !== 3) {
      addError(scope, `Expected 3 remediationSteps, got ${ac.remediationSteps?.length ?? 0}`);
    }
    auditMixedText(`${scope}.title`, ac.title);
    auditMixedText(`${scope}.subtitle`, ac.subtitle);
    auditMixedText(`${scope}.question`, ac.question);
    auditMixedText(`${scope}.diagnosisSummary`, ac.diagnosisSummary);
    auditMixedText(`${scope}.explanation`, ac.explanation);
    auditMixedText(`${scope}.flashcardFront`, ac.flashcardFront);
    auditMixedText(`${scope}.flashcardBack`, ac.flashcardBack);
    if (ac.visualSpec?.caption) {
      auditMixedText(`${scope}.visualSpec.caption`, ac.visualSpec.caption);
    }
    (ac.options || []).forEach((opt, idx) => auditMixedText(`${scope}.options[${idx}]`, opt));
    (ac.remediationSteps || []).forEach((st, idx) =>
      auditMixedText(`${scope}.remediationSteps[${idx}]`, st)
    );
    if (ac.flashcardLatex !== undefined) {
      rawLatexChecked += 1;
      auditRawLatex(`${scope}.flashcardLatex`, ac.flashcardLatex);
    }
  }
  if (
    bioAssayCatCounts.western_blot !== 4 ||
    bioAssayCatCounts.pcr_gel !== 3 ||
    bioAssayCatCounts.chip_luciferase !== 2 ||
    bioAssayCatCounts.facs !== 3
  ) {
    addError(
      'V39:BIO_ASSAY',
      `Expected 4 WB / 3 PCR / 2 ChIP-Luc / 3 FACS, got ${JSON.stringify(bioAssayCatCounts)}`
    );
  }

  // 5. Coverage & Question-Type Balance Report
  console.log('======================================================================');
  console.log('青禾学律 · QingHe StudyOS Question Bank & Arsenal Audit Report (v3.9.0)');
  console.log('======================================================================');
  console.log(
    `Base + Supplement Questions: ${basePlusSupQuestions.length} (Base: ${baseQuestions.length} + Supplement: ${supplementQuestions.length})`
  );
  console.log(
    `Total Audited Questions (Base + Sup + Arsenal + Mock Years): ${allCombinedQuestions.length} (+${arsenalReadingQuestions.length} Eng1 Reading + ${arsenalMathQuestions.length} Math II Mother + ${arsenalPoliticsQuestions.length} Politics Traps + ${mockYearQuestions.length} Simulated Year Papers)`
  );
  console.log(
    `Courses: ${courses.length} | Nodes: ${nodes.length} | Formulas: ${math2Formulas.length} | LongSentences: ${eng1LongSentences.length} | EssayTemplates: ${eng1EssayTemplates.length} | Raw .latex Checked: ${rawLatexChecked} | Total KaTeX Expressions Rendered: ${katexExpressionsChecked}`
  );

  console.log('\n--- Per-Course Base+Sup Summary ---');
  for (const c of courses) {
    const cqs = basePlusSupQuestions.filter((q) => q.courseId === c.id);
    const counts = { single: 0, multi: 0, short_answer: 0, feynman: 0 };
    for (const q of cqs) counts[q.type] = (counts[q.type] || 0) + 1;
    const supCount = supplementQuestions.filter((q) => q.courseId === c.id).length;
    console.log(
      `  ${c.id.padEnd(16)} ${c.shortName.padEnd(10)} total=${String(cqs.length).padStart(2)} (base=${String(cqs.length - supCount).padStart(2)}, sup=+${String(supCount).padStart(2)}) | single=${counts.single} multi=${counts.multi} short=${counts.short_answer} feynman=${counts.feynman}`
    );
  }

  console.log('\n--- Per-Node Base Coverage Matrix (All 38 Nodes) ---');
  for (const n of nodes) {
    const nqs = basePlusSupQuestions.filter((q) => q.nodeId === n.id);
    const bCount = baseQuestions.filter((q) => q.nodeId === n.id).length;
    const sCount = supplementQuestions.filter((q) => q.nodeId === n.id).length;
    const counts = { single: 0, multi: 0, short_answer: 0, feynman: 0 };
    for (const q of nqs) counts[q.type] = (counts[q.type] || 0) + 1;
    if (nqs.length < 4) {
      addError(`COVERAGE:${n.id}`, `Node "${n.title}" has fewer than 4 base questions (${nqs.length})`);
    }
    console.log(
      `  ${n.id.padEnd(11)} total=${String(nqs.length).padStart(2)} (${bCount}+${sCount}) | S:${counts.single} M:${counts.multi} A:${counts.short_answer} F:${counts.feynman} | ${n.title}`
    );
  }

  console.log('\n--- Official Super Content Arsenal (6 Lazy Packs) Summary ---');
  console.log(
    `  1. eng1_vocab_1200    : ${eng1Vocab.length} unique words across ${listCounts.size} lists (40/list, ${vocabSecondaryCount} with secondaryMeaning)`
  );
  console.log(
    `  2. eng1_readings_20   : ${totalEng1Passages} passages (${baseReadingTitles.size} base + ${arsenalReadingTitles.size} arsenal), ${arsenalReadingQuestions.length} new Qs, ${readingHighlightChecked} verbatim highlightSentence matches`
  );
  console.log(
    `  3. math2_mother_120   : ${totalMath2Count} Math II Qs (${baseMath2Count} base+sup + ${arsenalMathQuestions.length} arsenal across ${coveredMathNodes.size}/12 nodes, ${multiSolutionChecked} multiSolution audited)`
  );
  console.log(
    `  4. nju_bio_500_cards  : ${arsenalBioCards.length} unique NJU Bio flashcards (0 dupes vs ${bp.BIO_TERM_FLASHCARDS.length} base, ${arsenalBioLatexCount} raw .latex formulas)`
  );
  console.log(
    `  5. nju_bio_exp_20     : ${allBioExp.length} NJU Bio experimental design cases (${baseBioExp.length} base + ${arsenalBioExp.length} arsenal)`
  );
  console.log(
    `  6. politics_traps_150 : ${arsenalPoliticsQuestions.length} multi-choice traps (马原${polModuleCounts.mayuan}/新思想${polModuleCounts.xinsixiang}/史纲${polModuleCounts.shigang}/思修${polModuleCounts.sixiu}/时政${polModuleCounts.shizheng}) + ${arsenalPoliticsFrameworks.length} analysis frameworks`
  );

  console.log('\n--- Wave 11 (v3.9.0) Expansion & Interactive Lab Datasets Summary ---');
  console.log(
    `  7. mock_year_papers   : ${mockYearPacks.length} packs (2024/2025/2026) = ${mockYearQuestions.length} original 4-subject questions (total bank: ${allCombinedQuestions.length})`
  );
  console.log(
    `  8. eng1_small_three   : ${eng1ClozePassages.length} cloze (${clozeBlankTotal} blanks) + ${eng1NewTypeSets.length} new-type (${newTypeBlankTotal} blanks: 4 gap_fill / 3 ordering / 3 heading) + ${eng1TranslationSets.length} Part C (${translationSentenceTotal} sentences)`
  );
  console.log(
    `  9. bio_assay_kinetics : ${requiredInhibitionModes.length} enzyme inhibition modes + ${bioAssayCases.length} SVG assay cases (WB ${bioAssayCatCounts.western_blot} / PCR ${bioAssayCatCounts.pcr_gel} / ChIP-Luc ${bioAssayCatCounts.chip_luciferase} / FACS ${bioAssayCatCounts.facs})`
  );

  console.log('\n======================================================================');
  if (errors.length === 0) {
    console.log(
      `AUDIT PASSED: 0 errors across ${allCombinedQuestions.length} questions, ${math2Formulas.length} Math II formulas, ${eng1LongSentences.length} Eng1 long sentences, ${eng1EssayTemplates.length} essay templates, ${eng1Vocab.length} vocab words, ${arsenalBioCards.length} arsenal bio cards, ${allBioExp.length} bio exp cases, ${arsenalPoliticsFrameworks.length} politics frameworks, ${clozeBlankTotal + newTypeBlankTotal + translationSentenceTotal} Eng1 Small-Three items, ${bioAssayCases.length} bio assay cases, ${nodes.length} nodes, and ${katexExpressionsChecked} KaTeX expressions!`
    );
    process.exit(0);
  } else {
    console.error(`AUDIT FAILED: ${errors.length} error(s) detected:`);
    for (const err of errors.slice(0, 60)) {
      console.error(`  - ${err}`);
    }
    if (errors.length > 60) {
      console.error(`  ... and ${errors.length - 60} more error(s).`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal audit script error:', err);
  process.exit(1);
});
