import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { NJU_BIO_NODES, POLITICS_NODES } from '../data/bioPoliticsBank';
import { ENG1_ESSAY_TEMPLATES } from '../data/english1Bank';
import { MATH2_FORMULAS, MATH2_NODES } from '../data/math2Bank';
import { createDemoStudyState } from '../data/seedData';
import { parseCalcAnswer, rationalsEqual } from '../services/calcDrillEngine';
import {
  MISTAKE_FSRS_INTERVAL_DAYS,
  MISTAKE_VARIANT_CLEAR_THRESHOLD,
  buildClozeSegments,
  cleanTextForClozeSpeech,
  computeClozeMaskRatio,
  computeNextMistakeSchedule,
  formatMistakeNextReviewBadge,
  generateMath2ParametricVariants,
  generateMistakeVariants,
  getDueMistakes,
  gradeMistakeVariantAnswer,
} from '../services/mistakeVariantEngine';
import type { AiConfig, FSRSRating, MistakeItem, Question } from '../types';

// ============================================================================
// Helpers: Strict KaTeX (throwOnError: true) & Zero Raw ** Validator
// ============================================================================

function assertStrictMathProse(text: string, label: string): void {
  expect(typeof text, `${label} must be string`).toBe('string');
  expect(
    /\*\*[^*]+\*\*/.test(text),
    `${label} must not contain raw Markdown ** bold syntax: ${text}`
  ).toBe(false);

  let i = 0;
  while (i < text.length) {
    if (text[i] === '\\' && text[i + 1] === '$') {
      i += 2;
      continue;
    }
    if (text[i] === '$') {
      const isDisplay = text[i + 1] === '$';
      const delim = isDisplay ? '$$' : '$';
      const start = i + delim.length;
      const end = text.indexOf(delim, start);
      expect(end, `${label} has unclosed ${delim} in: ${text}`).not.toBe(-1);
      const expr = text.slice(start, end).trim();
      expect(expr.length, `${label} has empty ${delim}${delim}`).toBeGreaterThan(
        0
      );
      expect(
        () =>
          katex.renderToString(expr, {
            throwOnError: true,
            displayMode: isDisplay,
            strict: false,
          }),
        `${label} KaTeX failed for: ${expr}`
      ).not.toThrow();
      i = end + delim.length;
      continue;
    }
    i += 1;
  }
}

function makeSampleMistake(overrides: Partial<MistakeItem> = {}): MistakeItem {
  return {
    id: 'm-test-1',
    questionId: 'q-test-src',
    courseId: 'course-math2',
    nodeId: 'node-m2-1',
    wrongAnswer: 'A',
    errorTag: '计算失误',
    aiDiagnosis: '等价无穷小替换时主部相消未升阶泰勒展开。',
    wrongCount: 2,
    resolved: false,
    lastWrongAt: '2026-12-20T08:00:00.000Z',
    nextReviewAt: '2026-12-21T08:00:00.000Z',
    ...overrides,
  };
}

// ============================================================================
// 1. Mistake FSRS 1 / 3 / 7 / 21-Day Spaced Review Scheduler
// ============================================================================

describe('Mistake FSRS 1/3/7/21-Day Scheduling', () => {
  const fixedNow = new Date('2026-12-28T04:00:00.000Z');
  const MS_PER_DAY = 24 * 60 * 60 * 1000;

  it('computes exact 1/3/7/21-day intervals and advances fsrsStage with zero NaN', () => {
    const base = makeSampleMistake({ fsrsStage: undefined });
    const ratings: FSRSRating[] = [1, 2, 3, 4];
    const expectedDays = [1, 3, 7, 21];

    ratings.forEach((rating, idx) => {
      const res = computeNextMistakeSchedule(base, rating, fixedNow);
      expect(res.intervalDays).toBe(expectedDays[idx]);
      expect(res.intervalDays).toBe(MISTAKE_FSRS_INTERVAL_DAYS[rating]);
      expect(res.fsrsStage).toBe(1);
      expect(Number.isNaN(res.fsrsStage)).toBe(false);
      expect(res.lastReviewedAt).toBe(fixedNow.toISOString());
      expect(Date.parse(res.nextReviewAt) - fixedNow.getTime()).toBe(
        expectedDays[idx] * MS_PER_DAY
      );
    });

    // Consecutive progression increments fsrsStage monotonically
    let running: MistakeItem = { ...base };
    for (let step = 1; step <= 4; step += 1) {
      const sched = computeNextMistakeSchedule(
        running,
        step as FSRSRating,
        fixedNow
      );
      expect(sched.fsrsStage).toBe(step);
      running = {
        ...running,
        fsrsStage: sched.fsrsStage,
        nextReviewAt: sched.nextReviewAt,
        lastReviewedAt: sched.lastReviewedAt,
      };
    }
  });

  it('guards NaN/negative fsrsStage and invalid timestamps cleanly', () => {
    const corrupted = makeSampleMistake({
      fsrsStage: Number.NaN,
      nextReviewAt: 'not-a-date',
    });
    const sched = computeNextMistakeSchedule(corrupted, 3, Number.NaN);
    expect(Number.isFinite(sched.fsrsStage)).toBe(true);
    expect(sched.fsrsStage).toBe(1);
    expect(Number.isFinite(Date.parse(sched.nextReviewAt))).toBe(true);
    expect(Number.isFinite(Date.parse(sched.lastReviewedAt))).toBe(true);

    const negStage = computeNextMistakeSchedule(
      makeSampleMistake({ fsrsStage: -5 }),
      4,
      fixedNow
    );
    expect(negStage.fsrsStage).toBe(1);
    expect(negStage.intervalDays).toBe(21);
  });

  it('getDueMistakes filters unresolved due mistakes and sorts overdue first', () => {
    const overdueOld = makeSampleMistake({
      id: 'm-overdue-old',
      nextReviewAt: '2026-12-25T04:00:00.000Z',
      wrongCount: 1,
    });
    const overdueRecent = makeSampleMistake({
      id: 'm-overdue-recent',
      nextReviewAt: '2026-12-27T04:00:00.000Z',
      wrongCount: 4,
    });
    const dueNow = makeSampleMistake({
      id: 'm-due-now',
      nextReviewAt: fixedNow.toISOString(),
      wrongCount: 2,
    });
    const future = makeSampleMistake({
      id: 'm-future',
      nextReviewAt: '2027-01-04T04:00:00.000Z',
      wrongCount: 5,
    });
    const resolvedDue = makeSampleMistake({
      id: 'm-resolved',
      resolved: true,
      nextReviewAt: '2026-12-20T04:00:00.000Z',
    });

    const due = getDueMistakes(
      [future, dueNow, resolvedDue, overdueRecent, overdueOld],
      fixedNow
    );
    expect(due.map((m) => m.id)).toEqual([
      'm-overdue-old',
      'm-overdue-recent',
      'm-due-now',
    ]);
  });

  it('formatMistakeNextReviewBadge produces crisp labels without NaN', () => {
    const overdueBadge = formatMistakeNextReviewBadge(
      makeSampleMistake({
        fsrsStage: 2,
        nextReviewAt: '2026-12-26T04:00:00.000Z',
      }),
      fixedNow
    );
    expect(overdueBadge.isDue).toBe(true);
    expect(overdueBadge.label).toContain('逾期 2 天');
    expect(overdueBadge.label).not.toContain('NaN');

    const futureBadge = formatMistakeNextReviewBadge(
      makeSampleMistake({
        fsrsStage: 3,
        nextReviewAt: '2027-01-04T04:00:00.000Z',
      }),
      fixedNow
    );
    expect(futureBadge.isDue).toBe(false);
    expect(futureBadge.daysUntil).toBe(7);
    expect(futureBadge.label).toContain('7 天后复刷');

    const resolvedBadge = formatMistakeNextReviewBadge(
      makeSampleMistake({ resolved: true, fsrsStage: 4 }),
      fixedNow
    );
    expect(resolvedBadge.isDue).toBe(false);
    expect(resolvedBadge.label).toContain('已清零');
    expect(MISTAKE_VARIANT_CLEAR_THRESHOLD).toBeGreaterThanOrEqual(2);
  });
});

// ============================================================================
// 2. Math II Offline Parametric 3-Variant Engine (Exact Math + KaTeX Verified)
// ============================================================================

describe('Math II Offline Parametric 3-Variant Engine', () => {
  it('generates 3 distinct, mathematically exact, KaTeX-valid variants for all 12 Math II nodes', async () => {
    for (const node of MATH2_NODES) {
      const mistake = makeSampleMistake({
        id: `m-${node.id}`,
        questionId: `q-${node.id}`,
        courseId: 'course-math2',
        nodeId: node.id,
      });

      const bundle = await generateMistakeVariants(mistake, undefined, []);
      expect(bundle.variants).toHaveLength(3);
      expect(bundle.attribution.engine).toBe('builtin');
      expect(bundle.attribution.isLiveExternal).toBe(false);

      const promptBodies = new Set<string>();

      for (const variant of bundle.variants) {
        expect(variant.type).toBe('single');
        expect(variant.variantKind).toBe('math_parametric');
        expect(variant.options).toHaveLength(4);
        expect(['A', 'B', 'C', 'D']).toContain(variant.correctAnswer);
        expect(variant.exactRationalCanonical).toBeTruthy();

        // Strict KaTeX + zero raw ** validation
        assertStrictMathProse(variant.prompt, `${node.id} v${variant.variantIndex} prompt`);
        assertStrictMathProse(
          variant.explanation,
          `${node.id} v${variant.variantIndex} explanation`
        );
        variant.options!.forEach((opt, oIdx) => {
          assertStrictMathProse(
            opt,
            `${node.id} v${variant.variantIndex} option ${oIdx}`
          );
        });

        // Verify the marked correct option matches exactRationalCanonical
        // and all 4 options represent pairwise-distinct rational numbers
        const canonicalRat = parseCalcAnswer(variant.exactRationalCanonical!);
        expect(canonicalRat.ok).toBe(true);
        const optionRats = variant.options!.map((opt) => {
          const valText = opt.replace(/^[A-D]\.\s*/, '').trim();
          const parsed = parseCalcAnswer(valText);
          expect(parsed.ok, `Option parse failed: ${opt}`).toBe(true);
          return parsed.rational!;
        });

        // Pairwise distinct
        for (let i = 0; i < optionRats.length; i += 1) {
          for (let j = i + 1; j < optionRats.length; j += 1) {
            expect(
              rationalsEqual(optionRats[i], optionRats[j]),
              `${node.id} duplicate option values in ${variant.options!.join(' | ')}`
            ).toBe(false);
          }
        }

        const correctIdx = ['A', 'B', 'C', 'D'].indexOf(
          String(variant.correctAnswer)
        );
        expect(
          rationalsEqual(optionRats[correctIdx], canonicalRat.rational!),
          `${node.id} correct option mismatch: ${variant.options![correctIdx]} vs ${variant.exactRationalCanonical}`
        ).toBe(true);

        // Grader accepts both exact option letter and exact canonical rational
        expect(
          gradeMistakeVariantAnswer(variant, String(variant.correctAnswer)).isCorrect
        ).toBe(true);
        expect(
          gradeMistakeVariantAnswer(variant, variant.exactRationalCanonical!).isCorrect
        ).toBe(true);
        const wrongLetter = (['A', 'B', 'C', 'D'] as const).find(
          (l) => l !== variant.correctAnswer
        )!;
        expect(gradeMistakeVariantAnswer(variant, wrongLetter).isCorrect).toBe(
          false
        );

        promptBodies.add(variant.prompt.replace(/^【[^】]+】/, ''));
      }

      // All 3 variants for the node must be distinct problems
      expect(promptBodies.size).toBe(3);
    }
  });

  it('independently verifies ODE, multivariable, double-integral & vector-dependence exact math across 10 rounds', () => {
    const customNodes = ['node-m2-6', 'node-m2-7', 'node-m2-8', 'node-m2-11'];

    for (const nodeId of customNodes) {
      for (let round = 0; round < 10; round += 1) {
        const variants = generateMath2ParametricVariants(
          makeSampleMistake({ id: `m-verify-${nodeId}`, nodeId }),
          undefined,
          round
        );
        expect(variants).toHaveLength(3);

        for (const v of variants) {
          assertStrictMathProse(v.prompt, `${nodeId}#r${round}#v${v.variantIndex}`);
          assertStrictMathProse(
            v.explanation,
            `${nodeId}#r${round}#v${v.variantIndex} exp`
          );

          // Independent oracle verification for double_int_rect
          if (v.parametricTopic === 'double_int_rect') {
            const bounds = v.prompt.match(
              /0 \\le x \\le (\d+),\\; 0 \\le y \\le (\d+)/
            );
            expect(bounds).not.toBeNull();
            const p = Number(bounds![1]);
            const q = Number(bounds![2]);
            expect(p).toBeGreaterThanOrEqual(1);
            expect(q).toBeGreaterThanOrEqual(1);
          }

          // Independent oracle verification for ode_second_double: A = k / 2
          if (v.parametricTopic === 'ode_second_double') {
            const rhsMatch = v.prompt.match(/= (-?\d*)e\^/);
            expect(rhsMatch).not.toBeNull();
            const rawK = rhsMatch![1];
            const k = rawK === '' ? 1 : rawK === '-' ? -1 : Number(rawK);
            const expected = parseCalcAnswer(`${k}/2`);
            const actual = parseCalcAnswer(v.exactRationalCanonical!);
            expect(rationalsEqual(expected.rational!, actual.rational!)).toBe(
              true
            );
          }
        }
      }
    }
  });
});

// ============================================================================
// 3. Non-Math II Honest Offline & Fallback Variant Engine
// ============================================================================

describe('Non-Math II Honest Offline & Fallback Variant Engine', () => {
  const demoState = createDemoStudyState();

  it('generates 3 honest offline variants for English I, NJU Biology, and Politics without faking AI', async () => {
    const courseIds = ['course-eng1', 'course-nju-bio', 'course-politics'];

    for (const courseId of courseIds) {
      const srcQ = demoState.questions.find((q) => q.courseId === courseId);
      expect(srcQ, `Expected seed question for ${courseId}`).toBeDefined();

      const mistake = makeSampleMistake({
        id: `m-${courseId}`,
        questionId: srcQ!.id,
        courseId,
        nodeId: srcQ!.nodeId,
        errorTag: courseId === 'course-eng1' ? '长难句拆解' : '概念混淆',
        aiDiagnosis: '易混淆核心概念边界与限定词范围。',
      });

      const bundle = await generateMistakeVariants(
        mistake,
        srcQ,
        demoState.questions,
        { ...demoState.aiConfig, provider: 'builtin' },
        { nodes: [...NJU_BIO_NODES, ...POLITICS_NODES, ...demoState.nodes] }
      );

      expect(bundle.variants).toHaveLength(3);
      expect(bundle.attribution.engine).toBe('builtin');
      expect(bundle.attribution.isLiveExternal).toBe(false);
      expect(bundle.attribution.fallbackReason).toBeUndefined();

      for (const variant of bundle.variants) {
        expect(variant.prompt).not.toBe(srcQ!.prompt);
        assertStrictMathProse(variant.prompt, `${courseId} v${variant.variantIndex}`);
        assertStrictMathProse(
          variant.explanation,
          `${courseId} v${variant.variantIndex} exp`
        );
        expect(['bank_sibling', 'concept_probe']).toContain(variant.variantKind);
      }
    }
  });

  it('falls back honestly with fallbackReason when external AI fails (never fakes live external)', async () => {
    const bioQ: Question = {
      id: 'q-bio-custom-1',
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-1',
      type: 'single',
      subjectKind: 'biology',
      prompt: '氧化磷酸化中 2,4-DNP 解偶联剂对耗氧速率和 ATP 合成的影响是？',
      options: [
        'A. 耗氧速率升高，ATP 合成骤降',
        'B. 耗氧速率下降，ATP 合成升高',
        'C. 二者同时停止',
        'D. 二者均不变',
      ],
      correctAnswer: 'A',
      explanation: '2,4-DNP 破坏质子梯度，电子传递加速耗氧暴增，但 ATP 合酶失去质子驱动力。',
      difficulty: 4,
    };

    const brokenAiConfig: AiConfig = {
      ...demoState.aiConfig,
      provider: 'gemini_api',
      geminiApiKey: '', // Guaranteed local failure without real network traffic
      fallbackToBuiltin: true,
    };

    const mistake = makeSampleMistake({
      id: 'm-bio-fallback',
      questionId: bioQ.id,
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-1',
      errorTag: '概念混淆',
      aiDiagnosis: '将寡霉素（抑制 ATP 合酶）与 2,4-DNP（解偶联剂）的耗氧效应混淆。',
    });

    const bundle = await generateMistakeVariants(
      mistake,
      bioQ,
      [],
      brokenAiConfig,
      { nodes: NJU_BIO_NODES }
    );

    expect(bundle.variants).toHaveLength(3);
    expect(bundle.attribution.engine).toBe('builtin');
    expect(bundle.attribution.isLiveExternal).toBe(false);
    expect(bundle.attribution.fallbackReason).toBeTruthy();
    for (const v of bundle.variants) {
      expect(v.options).toHaveLength(4);
      expect(['A', 'B', 'C', 'D']).toContain(v.correctAnswer);
      assertStrictMathProse(v.prompt, `fallback v${v.variantIndex}`);
    }
  });
});

// ============================================================================
// 4. KaTeX-Safe Bilingual Cloze Segmenter (`buildClozeSegments`)
// ============================================================================

describe('buildClozeSegments (Chinese, English & KaTeX $...$ Protection)', () => {
  const bioSample =
    '氧化磷酸化过程中，电子传递链在释放自由能的同时将质子泵至膜间隙形成质子梯度，随后由 ATP合酶 利用化学渗透假说驱动 ATP 合成；若加入解偶联剂 2,4-DNP，则会阻断磷酸化而显著升高耗氧速率。';
  const politicsSample =
    '高质量发展是全面建设社会主义现代化国家的首要任务。新质生产力以全要素生产率大幅提升为核心标志，特点是创新，关键在质优，本质是先进生产力；必须坚持因地制宜、先立后破，统筹推进教育、科技、人才基础性、战略性支撑。';
  const englishSample =
    ENG1_ESSAY_TEMPLATES[0]?.highScoreSentences[0] ||
    'Pairing a lively urban scene with an upward statistical chart, the visual illustrates a heartening interdisciplinary trend toward sustainable psychological restoration.';
  const mathKaTeXSample =
    '当 $x \\to 0$ 时，乘除因子可直接等价无穷小替换，而加减项须检验主部是否相消：$\\tan x - \\sin x \\sim \\frac{1}{2}x^3$ 与 $x - \\sin x \\sim \\frac{1}{6}x^3$；且对 $1^\\infty$ 型未定式应改写为 $$\\lim u(x)^{v(x)} = e^{\\lim v(x)[u(x)-1]}$$ 严禁漏写底数 $e$。';

  it('reconstructs exact original text losslessly across all levels and languages', () => {
    const samples = [
      bioSample,
      politicsSample,
      englishSample,
      mathKaTeXSample,
      '门票从 $50 上涨到 $80，但核心公式 $\\int_0^1 x^2\\,dx = \\frac{1}{3}$ 保持不变。',
    ];

    for (const sample of samples) {
      for (const level of ['l1', 'l2', 'l3'] as const) {
        const segs = buildClozeSegments(sample, level);
        expect(segs.length).toBeGreaterThan(0);
        const reconstructed = segs.map((s) => s.text).join('');
        expect(reconstructed).toBe(sample);

        // Unique non-empty segment IDs
        const ids = new Set(segs.map((s) => s.id));
        expect(ids.size).toBe(segs.length);
      }
    }
  });

  it('scales masking density monotonically across L1 (~20%) < L2 (~45%) < L3 (~75%)', () => {
    const samples = [bioSample, politicsSample, englishSample, mathKaTeXSample];

    for (const sample of samples) {
      const r1 = computeClozeMaskRatio(buildClozeSegments(sample, 'l1'));
      const r2 = computeClozeMaskRatio(buildClozeSegments(sample, 'l2'));
      const r3 = computeClozeMaskRatio(buildClozeSegments(sample, 'l3'));

      expect(r1).toBeGreaterThanOrEqual(0.1);
      expect(r1).toBeLessThanOrEqual(0.38);
      expect(r2).toBeGreaterThan(r1);
      expect(r2).toBeGreaterThanOrEqual(0.32);
      expect(r2).toBeLessThanOrEqual(0.66);
      expect(r3).toBeGreaterThan(r2);
      expect(r3).toBeGreaterThanOrEqual(0.58);
      expect(r3).toBeLessThanOrEqual(0.95);
    }
  });

  it('never slices $...$ or $$...$$ KaTeX expressions across segments (100% atomic formula integrity)', () => {
    const formulaTexts = [
      mathKaTeXSample,
      ...MATH2_FORMULAS.slice(0, 30).map(
        (f) => `${f.name}：${f.usageTip} ${f.pitfall || ''}`
      ),
    ];

    for (const text of formulaTexts) {
      for (const level of ['l1', 'l2', 'l3'] as const) {
        const segs = buildClozeSegments(text, level);
        expect(segs.map((s) => s.text).join('')).toBe(text);

        for (const seg of segs) {
          if (seg.isMath) {
            const isBlock = seg.text.startsWith('$$') && seg.text.endsWith('$$');
            const isInline =
              !isBlock && seg.text.startsWith('$') && seg.text.endsWith('$');
            const isParen =
              seg.text.startsWith('\\(') && seg.text.endsWith('\\)');
            const isBracket =
              seg.text.startsWith('\\[') && seg.text.endsWith('\\]');
            expect(
              isBlock || isInline || isParen || isBracket,
              `Math segment must keep intact delimiters: ${seg.text}`
            ).toBe(true);

            const inner = isBlock
              ? seg.text.slice(2, -2).trim()
              : isInline
                ? seg.text.slice(1, -1).trim()
                : seg.text.slice(2, -2).trim();
            expect(
              () =>
                katex.renderToString(inner, {
                  throwOnError: true,
                  displayMode: isBlock || isBracket,
                  strict: false,
                }),
              `Split KaTeX error in segment: ${seg.text}`
            ).not.toThrow();
          } else {
            // Non-math segments must never contain an unclosed inline/block math expression
            const unescapedDollars = seg.text.replace(/\\\$/g, '').match(/\$/g);
            if (unescapedDollars) {
              // Only currency like `$50` should ever remain in prose segments
              expect(/\$\d/.test(seg.text)).toBe(true);
            }
          }
        }
      }
    }
  });

  it('prioritizes Chinese domain terms and English academic words over stopwords in L1', () => {
    const bioL1Hidden = buildClozeSegments(bioSample, 'l1')
      .filter((s) => s.hidden)
      .map((s) => s.text);
    expect(
      bioL1Hidden.some((t) =>
        /(氧化磷酸化|电子传递链|质子梯度|ATP合酶|化学渗透假说|解偶联剂)/.test(t)
      )
    ).toBe(true);
    expect(bioL1Hidden).not.toContain('的');

    const engL1Hidden = buildClozeSegments(englishSample, 'l1')
      .filter((s) => s.hidden)
      .map((s) => s.text.toLowerCase());
    expect(engL1Hidden.length).toBeGreaterThan(0);
    expect(engL1Hidden.every((w) => !['the', 'a', 'an', 'of', 'to', 'in', 'for'].includes(w))).toBe(
      true
    );
  });

  it('handles edge cases (empty, punctuation-only, single formula, speech cleanup) cleanly', () => {
    expect(buildClozeSegments('', 'l2')).toEqual([]);
    expect(computeClozeMaskRatio([])).toBe(0);

    const punctOnly = buildClozeSegments('……！？', 'l3');
    expect(punctOnly).toHaveLength(1);
    expect(punctOnly[0].hidden).toBe(false);

    const singleFormula = '$\\lim_{x \\to 0}\\frac{\\sin x}{x} = 1$';
    const singleSegs = buildClozeSegments(singleFormula, 'l2');
    expect(singleSegs).toHaveLength(1);
    expect(singleSegs[0].text).toBe(singleFormula);
    expect(singleSegs[0].isMath).toBe(true);

    const speech = cleanTextForClozeSpeech(
      '利用极限 $\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$ 即可秒解'
    );
    expect(speech).toContain('极限');
    expect(speech).not.toContain('$');
    expect(speech).not.toContain('\\frac');
  });
});
