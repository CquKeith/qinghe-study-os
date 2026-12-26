#!/usr/bin/env node
/**
 * 青禾学律 · QingHe StudyOS — Automated Question Bank & KaTeX Integrity Audit
 *
 * Audits ALL questions across:
 *   - src/data/math2Bank.ts
 *   - src/data/english1Bank.ts
 *   - src/data/bioPoliticsBank.ts
 *   - src/data/supplementBank.ts
 *
 * Also checks all 38 KnowledgeNodes, FormulaItems, and raw `.latex` fields
 * against AGENTS.md Section 4 (strict KaTeX + zero raw `**` markdown asterisks).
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
  const [m2, e1, bp, sup] = await Promise.all([
    loadTsModule('src/data/math2Bank.ts'),
    loadTsModule('src/data/english1Bank.ts'),
    loadTsModule('src/data/bioPoliticsBank.ts'),
    loadTsModule('src/data/supplementBank.ts'),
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
  const allQuestions = [...baseQuestions, ...supplementQuestions];

  const errors = [];
  let katexExpressionsChecked = 0;

  function addError(scope, message) {
    errors.push(`[${scope}] ${message}`);
  }

  function auditMixedText(scope, text) {
    if (typeof text !== 'string') return;
    if (RAW_BOLD_RE.test(text)) {
      addError(scope, `Contains raw markdown bold asterisks: ${text.match(RAW_BOLD_RE)[0]}`);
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
  if (allQuestions.length < 220) {
    addError('CATALOG', `Expected >= 220 total questions after supplementation, found ${allQuestions.length}`);
  }

  // 2. Audit ALL questions
  const seenIds = new Set();
  const seenStems = new Map();
  const validTypes = new Set(['single', 'multi', 'short_answer', 'feynman']);

  for (const q of allQuestions) {
    const scope = `Q:${q.id || '<missing-id>'}`;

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
      addError(scope, `courseId mismatch: question has "${q.courseId}" but node "${q.nodeId}" belongs to "${node.courseId}"`);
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

    // Passage & highlightSentence integrity
    if (q.passage) {
      if (!q.passage.title?.trim() || !Array.isArray(q.passage.paragraphs) || q.passage.paragraphs.length === 0) {
        addError(scope, 'Invalid passage structure');
      } else if (q.passage.highlightSentence) {
        const joined = q.passage.paragraphs.join(' ');
        if (!joined.includes(q.passage.highlightSentence)) {
          addError(scope, `passage.highlightSentence does not match passage paragraphs verbatim`);
        }
      }
      auditMixedText(`${scope}.passage.title`, q.passage.title);
      (q.passage.paragraphs || []).forEach((p, idx) => auditMixedText(`${scope}.passage.p[${idx}]`, p));
    }

    // KaTeX + zero raw `**` checks across all user-visible question fields
    auditMixedText(`${scope}.prompt`, q.prompt);
    auditMixedText(`${scope}.explanation`, q.explanation);
    if (typeof q.correctAnswer === 'string') {
      auditMixedText(`${scope}.correctAnswer`, q.correctAnswer);
    }
    (q.options || []).forEach((opt, idx) => auditMixedText(`${scope}.options[${idx}]`, opt));
    (q.gradingRubric || []).forEach((rub, idx) => auditMixedText(`${scope}.gradingRubric[${idx}]`, rub));
  }

  // 3. Audit all 38 KnowledgeNodes, 56 Formulas, and all raw .latex flashcards
  for (const n of nodes) {
    auditMixedText(`NODE:${n.id}.title`, n.title);
    auditMixedText(`NODE:${n.id}.summary`, n.summary);
    (n.keyPoints || []).forEach((kp, idx) => auditMixedText(`NODE:${n.id}.keyPoints[${idx}]`, kp));
    (n.formulasOrTerms || []).forEach((ft, idx) => auditMixedText(`NODE:${n.id}.formulasOrTerms[${idx}]`, ft));
    if (n.notes) auditMixedText(`NODE:${n.id}.notes`, n.notes);
  }

  for (const f of m2.MATH2_FORMULAS) {
    auditMixedText(`FORMULA:${f.id}.name`, f.name);
    auditMixedText(`FORMULA:${f.id}.usageTip`, f.usageTip);
    auditMixedText(`FORMULA:${f.id}.pitfall`, f.pitfall);
    auditRawLatex(`FORMULA:${f.id}.latex`, f.latex);
  }

  const allFlashcards = [
    ...m2.MATH2_FORMULA_FLASHCARDS,
    ...e1.ENG1_VOCAB_FLASHCARDS,
    ...bp.BIO_TERM_FLASHCARDS,
  ];
  let rawLatexChecked = m2.MATH2_FORMULAS.length;
  for (const fc of allFlashcards) {
    auditMixedText(`FLASHCARD:${fc.id}.front`, fc.front);
    auditMixedText(`FLASHCARD:${fc.id}.back`, fc.back);
    if (fc.latex !== undefined) {
      rawLatexChecked += 1;
      auditRawLatex(`FLASHCARD:${fc.id}.latex`, fc.latex);
    }
  }

  // 4. Coverage & Question-Type Balance Report
  console.log('======================================================================');
  console.log('青禾学律 · QingHe StudyOS Question Bank Integrity Audit Report');
  console.log('======================================================================');
  console.log(
    `Total Questions: ${allQuestions.length} (Base: ${baseQuestions.length} + Supplement: ${supplementQuestions.length})`
  );
  console.log(
    `Courses: ${courses.length} | Nodes: ${nodes.length} | Raw .latex Checked: ${rawLatexChecked} | Total KaTeX Expressions Rendered: ${katexExpressionsChecked}`
  );

  console.log('\n--- Per-Course Summary ---');
  for (const c of courses) {
    const cqs = allQuestions.filter((q) => q.courseId === c.id);
    const counts = { single: 0, multi: 0, short_answer: 0, feynman: 0 };
    for (const q of cqs) counts[q.type] = (counts[q.type] || 0) + 1;
    const supCount = supplementQuestions.filter((q) => q.courseId === c.id).length;
    console.log(
      `  ${c.id.padEnd(16)} ${c.shortName.padEnd(10)} total=${String(cqs.length).padStart(2)} (base=${String(cqs.length - supCount).padStart(2)}, sup=+${String(supCount).padStart(2)}) | single=${counts.single} multi=${counts.multi} short=${counts.short_answer} feynman=${counts.feynman}`
    );
  }

  console.log('\n--- Per-Node Coverage Matrix (All 38 Nodes) ---');
  for (const n of nodes) {
    const nqs = allQuestions.filter((q) => q.nodeId === n.id);
    const bCount = baseQuestions.filter((q) => q.nodeId === n.id).length;
    const sCount = supplementQuestions.filter((q) => q.nodeId === n.id).length;
    const counts = { single: 0, multi: 0, short_answer: 0, feynman: 0 };
    for (const q of nqs) counts[q.type] = (counts[q.type] || 0) + 1;
    if (nqs.length < 4) {
      addError(`COVERAGE:${n.id}`, `Node "${n.title}" has fewer than 4 questions (${nqs.length})`);
    }
    console.log(
      `  ${n.id.padEnd(11)} total=${String(nqs.length).padStart(2)} (${bCount}+${sCount}) | S:${counts.single} M:${counts.multi} A:${counts.short_answer} F:${counts.feynman} | ${n.title}`
    );
  }

  console.log('\n======================================================================');
  if (errors.length === 0) {
    console.log(`AUDIT PASSED: 0 errors across all ${allQuestions.length} questions, ${nodes.length} nodes, and ${katexExpressionsChecked} KaTeX expressions!`);
    process.exit(0);
  } else {
    console.error(`AUDIT FAILED: ${errors.length} error(s) detected:`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal audit script error:', err);
  process.exit(1);
});
