import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { ENG1_ARSENAL_READING_QUESTIONS } from '../data/arsenal/eng1Readings14';
import { MATH2_ARSENAL_MOTHER_QUESTIONS } from '../data/arsenal/math2Mother40';
import { POLITICS_ARSENAL_TRAPS_150 } from '../data/arsenal/politicsTraps150';
import {
  buildFullMockPaperFromYear,
  getAllMockYearQuestions,
  getMockYearPaperByYear,
  MOCK_YEAR_PAPERS,
  type MockYearId,
} from '../data/mockYearPapers';
import { createFreshFormalStudyState } from '../data/seedData';
import { gradeAnswer } from '../services/ai/studyTasks';
import {
  analyzeExamTiming,
  formatTimingDuration,
  getQuestionBenchmarkSec,
  getQuestionTimingCategory,
  TIMING_CATEGORY_BENCHMARKS,
} from '../services/examTimingAnalytics';
import type { AnswerRecord, FullMockSubject, Question } from '../types';

const MATH_HINT_RE = /[\\^_{}=<>+\-*/∫∑∏√∞±×÷≤≥≠≈→←↔∂∇]/;
const RAW_BOLD_RE = /\*\*[^*]+\*\*/;
const UNWRAPPED_LATEX_RE =
  /\\(frac|lim|int|iint|sum|prod|sqrt|alpha|beta|gamma|delta|lambda|theta|sigma|omega|infty|cdot|times|le|ge|ne|to|rightarrow|partial|nabla|mathrm|text|operatorname|begin|end)\b/;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function isEscaped(source: string, index: number): boolean {
  let backslashes = 0;
  let pos = index - 1;
  while (pos >= 0 && source[pos] === '\\') {
    backslashes += 1;
    pos -= 1;
  }
  return backslashes % 2 === 1;
}

function tokenizeMathText(
  input: string
): Array<{ type: 'text' | 'inline' | 'block'; value: string }> {
  const segments: Array<{ type: 'text' | 'inline' | 'block'; value: string }> =
    [];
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
          if (ch === '\n' || ch === '\r') break;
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
          flushText();
          segments.push({
            type: 'inline',
            value: input.slice(i + 1, closeIdx).trim(),
          });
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

function normalizeStem(prompt: string): string {
  return String(prompt || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[，。！？、；：（）()【】[\]“”"'`.,!?;:]/g, '');
}

function assertNoNaNDeep(value: unknown, path = 'root'): void {
  if (typeof value === 'number') {
    expect(Number.isFinite(value), `Non-finite number at ${path}: ${value}`).toBe(
      true
    );
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoNaNDeep(item, `${path}[${idx}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      assertNoNaNDeep(v, `${path}.${k}`);
    }
  }
}

function assertCleanAcademicText(scope: string, text: string): number {
  expect(RAW_BOLD_RE.test(text), `${scope} contains raw ** bold`).toBe(false);
  expect(text.includes('`'), `${scope} contains raw backtick`).toBe(false);
  expect(EMOJI_RE.test(text), `${scope} contains Emoji`).toBe(false);

  let mathCount = 0;
  for (const seg of tokenizeMathText(text)) {
    if (seg.type === 'inline' || seg.type === 'block') {
      mathCount += 1;
      expect(
        () =>
          katex.renderToString(seg.value, {
            displayMode: seg.type === 'block',
            throwOnError: true,
            strict: false,
            trust: false,
          }),
        `${scope} KaTeX error on: ${seg.value}`
      ).not.toThrow();
    } else {
      expect(
        /\$/.test(seg.value) && !/\$\d/.test(seg.value),
        `${scope} stray $ in: ${seg.value.slice(0, 80)}`
      ).toBe(false);
      expect(
        UNWRAPPED_LATEX_RE.test(seg.value),
        `${scope} unwrapped LaTeX in: ${seg.value.slice(0, 80)}`
      ).toBe(false);
    }
  }
  return mathCount;
}

describe('examTimingAnalytics (analyzeExamTiming)', () => {
  const sampleYear24 = getMockYearPaperByYear('2024')!.questions;

  it('produces strictly 0 NaN on empty questions, missing map, 0 seconds, and invalid inputs', () => {
    const emptyRes = analyzeExamTiming([], {});
    assertNoNaNDeep(emptyRes, 'empty');
    expect(emptyRes.hasTimingData).toBe(false);
    expect(emptyRes.totalQuestions).toBe(0);
    expect(emptyRes.blackholes).toEqual([]);
    expect(emptyRes.strategies.length).toBeGreaterThanOrEqual(2);

    const zeroMap: Record<string, number> = {};
    for (const q of sampleYear24) {
      zeroMap[q.id] = 0;
    }
    const zeroRes = analyzeExamTiming(sampleYear24, zeroMap);
    assertNoNaNDeep(zeroRes, 'allZero');
    expect(zeroRes.hasTimingData).toBe(false);
    expect(zeroRes.totalActualSec).toBe(0);
    expect(zeroRes.avgSecPerQuestion).toBe(0);
    expect(zeroRes.overallPaceRatio).toBe(0);
    expect(zeroRes.blackholes).toHaveLength(0);
    expect(zeroRes.items.every((item) => item.sharePct === 0)).toBe(true);
    expect(zeroRes.strategies.length).toBeGreaterThanOrEqual(2);

    const dirtyRes = analyzeExamTiming(sampleYear24, {
      [sampleYear24[0].id]: Number.NaN,
      [sampleYear24[1].id]: -42,
      [sampleYear24[2].id]: Number.POSITIVE_INFINITY,
    });
    assertNoNaNDeep(dirtyRes, 'dirty');
    expect(dirtyRes.hasTimingData).toBe(false);
    expect(dirtyRes.totalActualSec).toBe(0);
    expect(formatTimingDuration(Number.NaN)).toBe('0s');
    expect(formatTimingDuration(-10)).toBe('0s');
  });

  it('classifies all 6 question timing categories and benchmark seconds accurately', () => {
    const fillBlankQ: Question = {
      id: 'q-test-fill',
      courseId: 'course-math2',
      nodeId: 'node-m2-1',
      type: 'short_answer',
      subjectKind: 'math2',
      prompt: '填空题：极限 $\\lim_{x\\to 0}\\frac{\\sin 3x}{x} = $ ____。',
      correctAnswer: '3',
      explanation: '等价无穷小替换。',
      difficulty: 2,
    };

    const singleQ = sampleYear24.find((q) => q.type === 'single' && !q.passage)!;
    const multiQ = sampleYear24.find((q) => q.type === 'multi')!;
    const readingQ = sampleYear24.find((q) => Boolean(q.passage))!;
    const calcQ = sampleYear24.find((q) => q.id === 'yr24-m2-2')!;
    const feynmanQ = sampleYear24.find((q) => q.type === 'feynman')!;

    expect(getQuestionTimingCategory(singleQ)).toBe('single');
    expect(getQuestionBenchmarkSec(singleQ)).toBe(
      TIMING_CATEGORY_BENCHMARKS.single.benchmarkSec
    );
    expect(getQuestionBenchmarkSec(singleQ)).toBe(90);

    expect(getQuestionTimingCategory(multiQ)).toBe('multi');
    expect(getQuestionBenchmarkSec(multiQ)).toBe(120);

    expect(getQuestionTimingCategory(fillBlankQ)).toBe('fill_blank');
    expect(getQuestionBenchmarkSec(fillBlankQ)).toBe(150);

    expect(getQuestionTimingCategory(readingQ)).toBe('reading');
    expect(getQuestionBenchmarkSec(readingQ)).toBe(150);

    expect(getQuestionTimingCategory(calcQ)).toBe('calculation');
    expect(getQuestionBenchmarkSec(calcQ)).toBe(360);

    expect(getQuestionTimingCategory(feynmanQ)).toBe('feynman');
    expect(getQuestionBenchmarkSec(feynmanQ)).toBe(300);
  });

  it('detects Top-3 blackhole questions, ranks missed-score blackholes first, and outputs actionable strategies', () => {
    const timeSpent: Record<string, number> = {
      'yr24-m2-1': 35, // fast single (90s bench -> 0.39x), wrong -> triggers fast-mistake strategy
      'yr24-m2-2': 1110, // 18.5 min Math II calculation (360s bench -> 3.08x) + missed score -> #1 blackhole
      'yr24-m2-3': 820, // Math II calculation blackhole (2.28x)
      'yr24-e1-1': 140, // normal reading (150s bench)
      'yr24-e1-2': 330, // reading blackhole (2.2x)
      'yr24-e1-3': 620, // feynman blackhole (2.07x)
      'yr24-bio-1': 85, // normal single
      'yr24-bio-2': 490, // slow calculation (1.36x)
      'yr24-bio-3': 640, // feynman blackhole (2.13x) -> 5 blackholes total, must cap at Top-3
      'yr24-pol-1': 55, // fast single
      'yr24-pol-2': 115, // normal multi
      'yr24-pol-3': 310, // normal calculation
    };

    const answers: Record<string, AnswerRecord> = {
      'yr24-m2-1': {
        questionId: 'yr24-m2-1',
        userAnswer: 'B',
        isCorrect: false,
        score: 0,
        aiFeedback: '符号看反',
        answeredAt: new Date().toISOString(),
      },
      'yr24-m2-2': {
        questionId: 'yr24-m2-2',
        userAnswer: '未完成',
        isCorrect: false,
        score: 45,
        aiFeedback: '漏掉系数',
        answeredAt: new Date().toISOString(),
      },
      'yr24-m2-3': {
        questionId: 'yr24-m2-3',
        userAnswer: '正确',
        isCorrect: true,
        score: 100,
        aiFeedback: '完整',
        answeredAt: new Date().toISOString(),
      },
    };

    const result = analyzeExamTiming(sampleYear24, timeSpent, answers);
    assertNoNaNDeep(result, 'loaded');

    expect(result.hasTimingData).toBe(true);
    expect(result.totalQuestions).toBe(12);
    expect(result.trackedQuestions).toBe(12);
    expect(result.blackholeCount).toBe(5);
    expect(result.blackholes).toHaveLength(3); // strictly Top-3

    const topBlackhole = result.blackholes[0];
    expect(topBlackhole.questionId).toBe('yr24-m2-2');
    expect(topBlackhole.actualMinutes).toBe(18.5);
    expect(topBlackhole.alertText).toContain('数二');
    expect(topBlackhole.alertText).toContain('18.5 分钟');
    expect(topBlackhole.alertText).toContain('未拿满分');

    const totalShare = result.items.reduce((acc, item) => acc + item.sharePct, 0);
    expect(totalShare).toBeGreaterThan(99);
    expect(totalShare).toBeLessThan(101);

    expect(result.categoryStats.length).toBeGreaterThanOrEqual(4);
    expect(result.strategies.length).toBeGreaterThanOrEqual(2);
    expect(result.strategies.length).toBeLessThanOrEqual(3);
    expect(result.strategies.some((s) => s.includes('止损'))).toBe(true);
    expect(result.strategies.some((s) => s.includes('抢快失分'))).toBe(true);
  });
});

describe('mockYearPapers (2024 / 2025 / 2026 high-simulation 36 original questions)', () => {
  const formalState = createFreshFormalStudyState();
  const existingQuestions: Question[] = [
    ...formalState.questions,
    ...ENG1_ARSENAL_READING_QUESTIONS,
    ...MATH2_ARSENAL_MOTHER_QUESTIONS,
    ...POLITICS_ARSENAL_TRAPS_150,
  ];
  const validCourseIds = new Set(formalState.courses.map((c) => c.id));
  const nodeCourseMap = new Map(
    formalState.nodes.map((n) => [n.id, n.courseId])
  );
  const allYearQuestions = getAllMockYearQuestions();

  it('contains 3 year packs (2024/2025/2026) with 12 four-subject questions each (36 total)', () => {
    expect(MOCK_YEAR_PAPERS).toHaveLength(3);
    expect(MOCK_YEAR_PAPERS.map((p) => p.year)).toEqual([
      '2024',
      '2025',
      '2026',
    ]);
    expect(allYearQuestions).toHaveLength(36);

    const expectedCourses = [
      'course-math2',
      'course-eng1',
      'course-nju-bio',
      'course-politics',
    ];
    for (const pack of MOCK_YEAR_PAPERS) {
      expect(pack.questions).toHaveLength(12);
      assertCleanAcademicText(`pack:${pack.year}.title`, pack.title);
      assertCleanAcademicText(`pack:${pack.year}.subtitle`, pack.subtitle);
      pack.highlights.forEach((h, i) =>
        assertCleanAcademicText(`pack:${pack.year}.highlights[${i}]`, h)
      );

      for (const courseId of expectedCourses) {
        const count = pack.questions.filter(
          (q) => q.courseId === courseId
        ).length;
        expect(count, `${pack.year} ${courseId} count`).toBe(3);
      }

      const idPrefix = `yr${pack.year.slice(2)}-`;
      for (const q of pack.questions) {
        expect(q.id.startsWith(idPrefix), `${q.id} prefix ${idPrefix}`).toBe(
          true
        );
      }
    }
  });

  it('has 0 duplicate IDs and 0 duplicate stems internally and against all existing question banks', () => {
    const existingIds = new Set(existingQuestions.map((q) => q.id));
    const existingStems = new Set(
      existingQuestions.map((q) => normalizeStem(q.prompt))
    );

    const seenIds = new Set<string>();
    const seenStems = new Set<string>();

    for (const q of allYearQuestions) {
      expect(existingIds.has(q.id), `Duplicate ID vs existing bank: ${q.id}`).toBe(
        false
      );
      expect(seenIds.has(q.id), `Duplicate internal ID: ${q.id}`).toBe(false);
      seenIds.add(q.id);

      const norm = normalizeStem(q.prompt);
      expect(norm.length, `Empty stem: ${q.id}`).toBeGreaterThan(10);
      expect(
        existingStems.has(norm),
        `Duplicate stem vs existing bank: ${q.id}`
      ).toBe(false);
      expect(seenStems.has(norm), `Duplicate internal stem: ${q.id}`).toBe(
        false
      );
      seenStems.add(norm);
    }
  });

  it('passes strict schema, answer validity, verbatim passage highlight, zero raw **, zero Emoji, and KaTeX throwOnError checks', () => {
    let katexChecked = 0;

    for (const q of allYearQuestions) {
      const scope = `Q:${q.id}`;
      expect(validCourseIds.has(q.courseId), `${scope} valid courseId`).toBe(
        true
      );
      expect(nodeCourseMap.has(q.nodeId), `${scope} valid nodeId`).toBe(true);
      expect(nodeCourseMap.get(q.nodeId), `${scope} node-course match`).toBe(
        q.courseId
      );
      expect([1, 2, 3, 4, 5]).toContain(q.difficulty);

      katexChecked += assertCleanAcademicText(`${scope}.prompt`, q.prompt);
      katexChecked += assertCleanAcademicText(
        `${scope}.explanation`,
        q.explanation
      );

      if (q.type === 'single') {
        expect(Array.isArray(q.options) && q.options.length === 4).toBe(true);
        const keys = (q.options || []).map((opt) =>
          opt.trim().match(/^([A-D])\./)?.[1]
        );
        expect(keys, `${scope} single option prefixes`).toEqual([
          'A',
          'B',
          'C',
          'D',
        ]);
        expect(typeof q.correctAnswer).toBe('string');
        expect(keys).toContain(q.correctAnswer);
        (q.options || []).forEach((opt, i) => {
          katexChecked += assertCleanAcademicText(`${scope}.options[${i}]`, opt);
        });
      } else if (q.type === 'multi') {
        expect(Array.isArray(q.options) && q.options.length === 4).toBe(true);
        const keys = (q.options || []).map((opt) =>
          opt.trim().match(/^([A-D])\./)?.[1]
        );
        expect(keys, `${scope} multi option prefixes`).toEqual([
          'A',
          'B',
          'C',
          'D',
        ]);
        expect(Array.isArray(q.correctAnswer)).toBe(true);
        const ans = q.correctAnswer as string[];
        expect(ans.length).toBeGreaterThanOrEqual(2);
        expect(ans).toEqual([...new Set(ans)].sort());
        for (const k of ans) {
          expect(keys).toContain(k);
        }
        (q.options || []).forEach((opt, i) => {
          katexChecked += assertCleanAcademicText(`${scope}.options[${i}]`, opt);
        });
      } else {
        expect(typeof q.correctAnswer).toBe('string');
        expect((q.correctAnswer as string).trim().length).toBeGreaterThan(15);
        expect(
          Array.isArray(q.gradingRubric) && q.gradingRubric.length >= 3,
          `${scope} gradingRubric`
        ).toBe(true);
        expect(
          Array.isArray(q.rubricKeywords) && q.rubricKeywords.length >= 4,
          `${scope} rubricKeywords`
        ).toBe(true);
        katexChecked += assertCleanAcademicText(
          `${scope}.correctAnswer`,
          q.correctAnswer as string
        );
        (q.gradingRubric || []).forEach((rub, i) => {
          katexChecked += assertCleanAcademicText(
            `${scope}.gradingRubric[${i}]`,
            rub
          );
        });
      }

      if (q.passage) {
        expect(q.passage.paragraphs.length).toBeGreaterThanOrEqual(3);
        expect(q.passage.highlightSentence).toBeTruthy();
        expect(
          q.passage.paragraphs
            .join('\n')
            .includes(q.passage.highlightSentence || ''),
          `${scope} verbatim highlightSentence`
        ).toBe(true);
        katexChecked += assertCleanAcademicText(
          `${scope}.passage.title`,
          q.passage.title
        );
        q.passage.paragraphs.forEach((p, i) => {
          katexChecked += assertCleanAcademicText(
            `${scope}.passage.p[${i}]`,
            p
          );
        });
      }

      if (q.multiSolution) {
        katexChecked += assertCleanAcademicText(
          `${scope}.multiSolution.fastTrick`,
          q.multiSolution.fastTrick
        );
        katexChecked += assertCleanAcademicText(
          `${scope}.multiSolution.standardMethod`,
          q.multiSolution.standardMethod
        );
        katexChecked += assertCleanAcademicText(
          `${scope}.multiSolution.examTrap`,
          q.multiSolution.examTrap
        );
      }
    }

    expect(katexChecked).toBeGreaterThan(50);
  });

  it('awards 100 points for every reference answer under built-in offline grading', async () => {
    for (const q of allYearQuestions) {
      const graded = await gradeAnswer(q, q.correctAnswer, formalState.aiConfig);
      expect(graded, q.id).toMatchObject({ isCorrect: true, score: 100 });
    }
  });

  it('builds valid FullMockExamPaper instances for all years and subject scopes', () => {
    const years: MockYearId[] = ['2024', '2025', '2026'];
    const subjects: Array<FullMockSubject | 'all'> = [
      'all',
      'math2_150',
      'english1_100',
      'nju_bio_150',
      'politics_100',
    ];

    for (const year of years) {
      for (const subject of subjects) {
        const paper = buildFullMockPaperFromYear(year, subject);
        expect(paper.questions.length).toBe(subject === 'all' ? 12 : 3);
        const totalSectionWeight = paper.sections.reduce(
          (sum, sec) => sum + sec.weightPoints,
          0
        );
        expect(totalSectionWeight).toBe(paper.maxScore);
        const sectionedIds = paper.sections.flatMap((sec) => sec.questionIds);
        expect(new Set(sectionedIds)).toEqual(
          new Set(paper.questions.map((q) => q.id))
        );
      }
    }
  });
});
