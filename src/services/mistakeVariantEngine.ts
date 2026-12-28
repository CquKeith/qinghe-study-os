// ============================================================================
// 青禾学律 · QingHe StudyOS — v3.9.0 Mistake FSRS, 3-Variant Mastery & Cloze Engine
// Pure FSRS 1/3/7/21-day mistake scheduling, deterministic Math II parametric
// variant generator, honest live-AI / offline-bank variant engine for other
// subjects, and KaTeX-safe bilingual cloze segment builder.
// Strictly adheres to KaTeX Rule A ($...$ in prose), zero raw **, zero NaN.
// ============================================================================

import type {
  AiConfig,
  AiRuntimeAttribution,
  FSRSRating,
  KnowledgeNode,
  MistakeItem,
  Question,
  QuestionSubjectKind,
} from '../types';
import {
  formatActionableAiError,
  makeBuiltinAttribution,
  makeExternalAttribution,
  makeId,
} from './ai/geminiModels';
import {
  inferSubjectKind,
  normalizeChoiceAnswer,
  normalizeChoiceOptions,
  stripMarkdownBold,
  truncateLatexSafe,
} from './ai/offlineEngines';
import { invokeConfiguredProvider, stripJsonFence } from './ai/providers';
import {
  addRat,
  divRat,
  generateCalcDrillQuestion,
  makeRational,
  mulRat,
  mulberry32,
  parseCalcAnswer,
  rationalToCanonical,
  rationalToLatex,
  rationalsEqual,
  subRat,
  type CalcDrillCategory,
  type Rational,
} from './calcDrillEngine';

// ============================================================================
// 1. Mistake FSRS 1 / 3 / 7 / 21-Day Spaced Repetition Scheduler
// ============================================================================

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const MISTAKE_FSRS_INTERVAL_DAYS: Record<FSRSRating, number> = {
  1: 1,
  2: 3,
  3: 7,
  4: 21,
};

export interface MistakeFsrsRatingMeta {
  rating: FSRSRating;
  label: string;
  shortLabel: string;
  days: number;
  intervalLabel: string;
  hint: string;
}

export const MISTAKE_FSRS_RATINGS: readonly MistakeFsrsRatingMeta[] = [
  {
    rating: 1,
    label: '重来',
    shortLabel: '1 天重来',
    days: 1,
    intervalLabel: '1 天后',
    hint: '仍有卡壳，明日优先复刷',
  },
  {
    rating: 2,
    label: '困难',
    shortLabel: '3 天困难',
    days: 3,
    intervalLabel: '3 天后',
    hint: '勉强做出，3 天后二次巩固',
  },
  {
    rating: 3,
    label: '记得',
    shortLabel: '7 天记得',
    days: 7,
    intervalLabel: '7 天后',
    hint: '思路清晰，纳入周度复刷',
  },
  {
    rating: 4,
    label: '精通',
    shortLabel: '21 天精通',
    days: 21,
    intervalLabel: '21 天后',
    hint: '熟练秒杀，转入长效抗遗忘',
  },
] as const;

/** Minimum passed variant count required to mark a mistake truly cleared (`resolved: true`). */
export const MISTAKE_VARIANT_CLEAR_THRESHOLD = 2;

export interface MistakeFsrsScheduleResult {
  rating: FSRSRating;
  label: string;
  intervalDays: number;
  fsrsStage: number;
  nextReviewAt: string;
  lastReviewedAt: string;
}

function resolveSafeNowMs(now?: Date | number): number {
  if (typeof now === 'number') {
    return Number.isFinite(now) ? now : Date.now();
  }
  if (now instanceof Date) {
    const ms = now.getTime();
    return Number.isFinite(ms) ? ms : Date.now();
  }
  return Date.now();
}

function normalizeSafeStage(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return 0;
  return Math.floor(raw);
}

/**
 * Pure FSRS spaced-review scheduler for mistakes:
 *   1 = 重来 (1 天), 2 = 困难 (3 天), 3 = 记得 (7 天), 4 = 精通 (21 天).
 * Advances `fsrsStage` cleanly without ever producing NaN.
 */
export function computeNextMistakeSchedule(
  mistake: Pick<MistakeItem, 'fsrsStage' | 'nextReviewAt' | 'lastReviewedAt'>,
  rating: FSRSRating,
  now?: Date | number
): MistakeFsrsScheduleResult {
  const safeRating: FSRSRating =
    rating === 1 || rating === 2 || rating === 3 || rating === 4 ? rating : 1;
  const nowMs = resolveSafeNowMs(now);
  const currentStage = normalizeSafeStage(mistake?.fsrsStage);
  const intervalDays = MISTAKE_FSRS_INTERVAL_DAYS[safeRating];
  const nextStage = currentStage + 1;
  const meta =
    MISTAKE_FSRS_RATINGS.find((item) => item.rating === safeRating) ??
    MISTAKE_FSRS_RATINGS[0];

  return {
    rating: safeRating,
    label: meta.label,
    intervalDays,
    fsrsStage: nextStage,
    lastReviewedAt: new Date(nowMs).toISOString(),
    nextReviewAt: new Date(nowMs + intervalDays * MS_PER_DAY).toISOString(),
  };
}

/**
 * Returns all unresolved mistakes whose `nextReviewAt` is due (`<= now`),
 * sorted by most overdue first, then highest `wrongCount`, then most recent mistake.
 */
export function getDueMistakes(
  mistakes: MistakeItem[],
  now?: Date | number
): MistakeItem[] {
  if (!Array.isArray(mistakes) || mistakes.length === 0) return [];
  const nowMs = resolveSafeNowMs(now);

  return mistakes
    .filter((m) => {
      if (!m || m.resolved) return false;
      const ts = Date.parse(m.nextReviewAt || '');
      if (!Number.isFinite(ts)) return true;
      return ts <= nowMs;
    })
    .sort((a, b) => {
      const tsA = Date.parse(a.nextReviewAt || '');
      const tsB = Date.parse(b.nextReviewAt || '');
      const safeA = Number.isFinite(tsA) ? tsA : 0;
      const safeB = Number.isFinite(tsB) ? tsB : 0;
      if (safeA !== safeB) return safeA - safeB;
      const wcDiff = (b.wrongCount || 1) - (a.wrongCount || 1);
      if (wcDiff !== 0) return wcDiff;
      const lastA = Date.parse(a.lastWrongAt || '') || 0;
      const lastB = Date.parse(b.lastWrongAt || '') || 0;
      return lastB - lastA;
    });
}

export interface MistakeReviewBadgeInfo {
  isDue: boolean;
  label: string;
  daysUntil: number;
  stage: number;
}

/**
 * Formats a concise, zero-NaN FSRS next-review badge for MistakeBookPanel cards.
 */
export function formatMistakeNextReviewBadge(
  mistake: MistakeItem,
  now?: Date | number
): MistakeReviewBadgeInfo {
  const stage = normalizeSafeStage(mistake.fsrsStage);
  if (mistake.resolved) {
    return {
      isDue: false,
      label: stage > 0 ? `FSRS 阶段 ${stage} · 已清零` : '已清零归档',
      daysUntil: 0,
      stage,
    };
  }
  const nowMs = resolveSafeNowMs(now);
  const dueMs = Date.parse(mistake.nextReviewAt || '');
  if (!Number.isFinite(dueMs) || dueMs <= nowMs) {
    const overdueDays = Number.isFinite(dueMs)
      ? Math.max(0, Math.floor((nowMs - dueMs) / MS_PER_DAY))
      : 0;
    const dueLabel =
      overdueDays >= 1 ? `逾期 ${overdueDays} 天待复刷` : '今日到期复刷';
    return {
      isDue: true,
      label: stage > 0 ? `FSRS 第 ${stage} 阶 · ${dueLabel}` : dueLabel,
      daysUntil: -overdueDays,
      stage,
    };
  }
  const daysUntil = Math.max(1, Math.ceil((dueMs - nowMs) / MS_PER_DAY));
  return {
    isDue: false,
    label:
      stage > 0
        ? `FSRS 第 ${stage} 阶 · ${daysUntil} 天后复刷`
        : `${daysUntil} 天后复刷`,
    daysUntil,
    stage,
  };
}

// ============================================================================
// 2. Deterministic Math II Parametric 3-Variant Engine (Exact Rational Arithmetic)
// ============================================================================

export type MistakeVariantKind =
  | 'math_parametric'
  | 'ai_generated'
  | 'bank_sibling'
  | 'concept_probe';

export interface MistakeVariantQuestion extends Question {
  variantIndex: 1 | 2 | 3;
  variantLabel: string;
  variantKind: MistakeVariantKind;
  /** Canonical exact rational (e.g. "-3/4") for deterministic Math II verification */
  exactRationalCanonical?: string;
  /** Generator topic tag for testability & UI badges */
  parametricTopic?: string;
}

export interface MistakeVariantBundle {
  mistakeId: string;
  sourceQuestionId: string;
  courseId: string;
  nodeId: string;
  variants: MistakeVariantQuestion[];
  attribution: AiRuntimeAttribution;
  strategyNote: string;
}

export interface MistakeVariantGradeResult {
  isCorrect: boolean;
  score: number;
  feedback: string;
}

function hashSeedString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function pickOne<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)];
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function randNonZero(rng: () => number, min: number, max: number): number {
  const pool: number[] = [];
  for (let v = min; v <= max; v += 1) {
    if (v !== 0) pool.push(v);
  }
  return pickOne(rng, pool);
}

function fmtSignedTerm(coeff: number, symbol: string, isFirst = false): string {
  if (coeff === 0) return '';
  const abs = Math.abs(coeff);
  const cStr = abs === 1 && symbol ? '' : `${abs}`;
  if (isFirst) {
    return coeff < 0 ? `-${cStr}${symbol}` : `${cStr}${symbol}`;
  }
  return coeff < 0 ? ` - ${cStr}${symbol}` : ` + ${cStr}${symbol}`;
}

function fmtExpPower(c: number): string {
  if (c === 1) return 'x';
  if (c === -1) return '-x';
  return `${c}x`;
}

/**
 * Builds 4 pairwise-distinct rational options (1 exact answer + 3 plausible distractors)
 * deterministically shuffled into A/B/C/D with clean KaTeX formatting.
 */
function buildRationalChoiceOptions(
  answer: Rational,
  rng: () => number
): { options: string[]; correctLetter: 'A' | 'B' | 'C' | 'D' } {
  const normAns = makeRational(answer.num, answer.den);
  const ansKey = rationalToCanonical(normAns);
  const seen = new Set<string>([ansKey]);
  const distractors: Rational[] = [];

  const candidates: Rational[] = [];
  if (normAns.num !== 0) {
    candidates.push(makeRational(-normAns.num, normAns.den));
    candidates.push(mulRat(normAns, makeRational(2, 1)));
    candidates.push(divRat(normAns, makeRational(2, 1)));
  }
  candidates.push(addRat(normAns, makeRational(1, normAns.den)));
  candidates.push(subRat(normAns, makeRational(1, normAns.den)));
  candidates.push(addRat(normAns, makeRational(1, 1)));
  candidates.push(subRat(normAns, makeRational(1, 1)));
  candidates.push(addRat(normAns, makeRational(2, 1)));
  candidates.push(subRat(normAns, makeRational(2, 1)));
  candidates.push(makeRational(normAns.num + 1, normAns.den + 1));
  candidates.push(makeRational(normAns.num - 1, normAns.den + 1));
  candidates.push(makeRational(normAns.num + 3, normAns.den));
  candidates.push(makeRational(normAns.num - 3, normAns.den));

  for (const cand of candidates) {
    if (distractors.length >= 3) break;
    const key = rationalToCanonical(cand);
    if (!seen.has(key)) {
      seen.add(key);
      distractors.push(cand);
    }
  }

  let pad = 4;
  while (distractors.length < 3) {
    const cand = makeRational(normAns.num + pad, normAns.den);
    const key = rationalToCanonical(cand);
    if (!seen.has(key)) {
      seen.add(key);
      distractors.push(cand);
    }
    pad += 1;
  }

  const values: Array<{ val: Rational; isCorrect: boolean }> = [
    { val: normAns, isCorrect: true },
    ...distractors.slice(0, 3).map((val) => ({ val, isCorrect: false })),
  ];

  // Fisher-Yates shuffle
  for (let i = values.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = values[i];
    values[i] = values[j];
    values[j] = tmp;
  }

  const letters = ['A', 'B', 'C', 'D'] as const;
  let correctLetter: 'A' | 'B' | 'C' | 'D' = 'A';
  const options = values.map((entry, idx) => {
    const letter = letters[idx];
    if (entry.isCorrect) correctLetter = letter;
    return `${letter}. $${rationalToLatex(entry.val)}$`;
  });

  return { options, correctLetter };
}

type Math2ParametricKind =
  | CalcDrillCategory
  | 'ode_linear'
  | 'ode_second_simple'
  | 'ode_second_double'
  | 'multivar_partial'
  | 'multivar_implicit'
  | 'multivar_hessian'
  | 'double_int_rect'
  | 'double_int_tri'
  | 'double_int_polar'
  | 'vector_dep';

function buildParametricFromCalcDrill(
  seed: number,
  category: CalcDrillCategory,
  variantIndex: 1 | 2 | 3,
  nodeId: string,
  label: string
): MistakeVariantQuestion {
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const calc = generateCalcDrillQuestion(seed, category);
  const { options, correctLetter } = buildRationalChoiceOptions(
    calc.answerRational,
    rng
  );
  const explanation = [
    ...calc.explanationSteps,
    `避坑提示：${calc.mistakeTip}`,
  ].join('\n');

  return {
    id: `mv-math2-${category}-${seed}-${variantIndex}`,
    courseId: 'course-math2',
    nodeId,
    type: 'single',
    subjectKind: 'math2',
    prompt: `【变式 ${variantIndex} · ${label}】${calc.promptLatex}`,
    options,
    correctAnswer: correctLetter,
    explanation,
    difficulty: calc.difficulty,
    source: 'mistake_variant',
    sourceTag: '一题三变 · 数二离线精确变式',
    createdAt: new Date().toISOString(),
    variantIndex,
    variantLabel: label,
    variantKind: 'math_parametric',
    exactRationalCanonical: calc.answerCanonical,
    parametricTopic: category,
  };
}

function buildCustomMath2Parametric(
  seed: number,
  kind: Exclude<Math2ParametricKind, CalcDrillCategory>,
  variantIndex: 1 | 2 | 3,
  nodeId: string,
  label: string
): MistakeVariantQuestion {
  const rng = mulberry32(seed >>> 0);
  let promptLatex = '';
  let answer: Rational = makeRational(1, 1);
  let steps: string[] = [];

  if (kind === 'ode_linear') {
    const a = randNonZero(rng, -4, 4);
    let c = randNonZero(rng, -3, 3);
    if (c + a === 0) c = a > 0 ? 1 : -1;
    const b = randNonZero(rng, -6, 6);
    answer = makeRational(b, c + a);
    const lhs = `y'${fmtSignedTerm(a, 'y')}`;
    const rhs = `${fmtSignedTerm(b, `e^{${fmtExpPower(c)}}`, true)}`;
    promptLatex = `已知一阶线性常微分方程 $${lhs} = ${rhs}$ 存在形如 $y^* = A e^{${fmtExpPower(c)}}$ 的特解，则待定常数 $A$ 的值为多少？`;
    steps = [
      `① 将特解 $y^* = A e^{${fmtExpPower(c)}}$ 求导得 $(y^*)' = ${fmtSignedTerm(c, `A e^{${fmtExpPower(c)}}`, true)}$。`,
      `② 代入原方程整理系数得 $(${c}${a >= 0 ? ` + ${a}` : ` - ${-a}`}) A = ${b}$，即 $${c + a} A = ${b}$。`,
      `③ 解得 $A = ${rationalToLatex(answer)}$。`,
    ];
  } else if (kind === 'ode_second_simple') {
    const r1 = randNonZero(rng, -3, 3);
    let r2 = randNonZero(rng, -3, 3);
    while (r2 === r1) r2 = randNonZero(rng, -3, 3);
    const p = -(r1 + r2);
    const q = r1 * r2;
    const k = randNonZero(rng, -6, 6);
    answer = makeRational(k, r1 - r2);
    const odeLhs = `y''${fmtSignedTerm(p, "y'")}${fmtSignedTerm(q, 'y')}`;
    const rhs = `${fmtSignedTerm(k, `e^{${fmtExpPower(r1)}}`, true)}`;
    promptLatex = `二阶常系数非齐次微分方程 $${odeLhs} = ${rhs}$ 的一个特解设为 $y^* = A x e^{${fmtExpPower(r1)}}$，则待定系数 $A$ 的精确值为多少？`;
    steps = [
      `① 特征方程为 $r^2${fmtSignedTerm(p, 'r')}${fmtSignedTerm(q, '')} = 0$，两互异特征根为 $r_1 = ${r1},\\; r_2 = ${r2}$。`,
      `② 因自由项指数 $\\lambda = ${r1}$ 是特征方程单根，特解必须乘 $x$ 设为 $y^* = A x e^{${fmtExpPower(r1)}}$；代入方程后 $x e^{${fmtExpPower(r1)}}$ 项自动抵消，常数倍项得 $(2r_1 + p)A = (r_1 - r_2)A = ${k}$。`,
      `③ 由 $(${r1} - (${r2}))A = ${r1 - r2}A = ${k}$，解得 $A = ${rationalToLatex(answer)}$。`,
    ];
  } else if (kind === 'ode_second_double') {
    const r0 = randNonZero(rng, -3, 3);
    const p = -2 * r0;
    const q = r0 * r0;
    const k = randNonZero(rng, -7, 7);
    answer = makeRational(k, 2);
    const odeLhs = `y''${fmtSignedTerm(p, "y'")}${fmtSignedTerm(q, 'y')}`;
    const rhs = `${fmtSignedTerm(k, `e^{${fmtExpPower(r0)}}`, true)}`;
    promptLatex = `二阶常系数非齐次微分方程 $${odeLhs} = ${rhs}$ 具有重特征根，设特解为 $y^* = A x^2 e^{${fmtExpPower(r0)}}$，则常数 $A$ 的精确值为多少？`;
    steps = [
      `① 特征方程 $(r ${r0 > 0 ? `- ${r0}` : `+ ${-r0}`})^2 = 0$ 有二重根 $r_1 = r_2 = ${r0}$，与自由项指数 $\\lambda = ${r0}$ 完全重合。`,
      `② 特解设为 $y^* = A x^2 e^{${fmtExpPower(r0)}}$ 并代入原方程，$x^2$ 与 $x$ 项均消为零，仅余 $2A e^{${fmtExpPower(r0)}} = ${rhs}$。`,
      `③ 故 $2A = ${k}$，解得 $A = ${rationalToLatex(answer)}$。`,
    ];
  } else if (kind === 'multivar_partial') {
    const a = randNonZero(rng, -3, 3);
    const b = randNonZero(rng, -4, 4);
    const c = randNonZero(rng, -3, 3);
    const d = randNonZero(rng, -5, 5);
    const e = randNonZero(rng, -5, 5);
    const x0 = randInt(rng, -2, 3);
    const y0 = randInt(rng, -2, 3);
    const askX = rng() < 0.5;
    answer = askX
      ? makeRational(2 * a * x0 + b * y0 + d, 1)
      : makeRational(b * x0 + 2 * c * y0 + e, 1);
    const expr = `${fmtSignedTerm(a, 'x^2', true)}${fmtSignedTerm(b, 'xy')}${fmtSignedTerm(c, 'y^2')}${fmtSignedTerm(d, 'x')}${fmtSignedTerm(e, 'y')}`;
    const partialSym = askX ? '\\frac{\\partial z}{\\partial x}' : '\\frac{\\partial z}{\\partial y}';
    const derivFormula = askX
      ? `${fmtSignedTerm(2 * a, 'x', true)}${fmtSignedTerm(b, 'y')}${fmtSignedTerm(d, '')}`
      : `${fmtSignedTerm(b, 'x', true)}${fmtSignedTerm(2 * c, 'y')}${fmtSignedTerm(e, '')}`;
    promptLatex = `设二元函数 $z = ${expr}$，求偏导数 $\\left.${partialSym}\\right|_{(${x0},\\, ${y0})}$ 的值。`;
    steps = [
      `① 对${askX ? ' $x$ 求偏导（视 $y$ 为常数）' : ' $y$ 求偏导（视 $x$ 为常数）'}得 $${partialSym} = ${derivFormula}$。`,
      `② 代入定点 $(x, y) = (${x0}, ${y0})$ 直接计算得 $${rationalToLatex(answer)}$。`,
    ];
  } else if (kind === 'multivar_implicit') {
    const a = randNonZero(rng, -3, 3);
    const b = randNonZero(rng, -3, 3);
    const c = randNonZero(rng, -3, 3);
    const d = randNonZero(rng, -3, 3);
    const x0 = randNonZero(rng, -2, 2);
    const y0 = randInt(rng, -2, 2);
    let z0 = randNonZero(rng, -2, 2);
    if (2 * c * z0 + d * x0 === 0) {
      z0 = z0 > 0 ? z0 + 1 : z0 - 1;
    }
    const K = a * x0 * x0 + b * y0 * y0 + c * z0 * z0 + d * x0 * z0;
    const fx = 2 * a * x0 + d * z0;
    const fz = 2 * c * z0 + d * x0;
    answer = makeRational(-fx, fz);
    const eqLhs = `${fmtSignedTerm(a, 'x^2', true)}${fmtSignedTerm(b, 'y^2')}${fmtSignedTerm(c, 'z^2')}${fmtSignedTerm(d, 'xz')}`;
    promptLatex = `由隐函数方程 $${eqLhs} = ${K}$ 确定函数 $z = z(x, y)$，求在曲面上的点 $(${x0},\\, ${y0},\\, ${z0})$ 处的偏导数 $\\frac{\\partial z}{\\partial x}$。`;
    steps = [
      `① 令 $F(x, y, z) = ${eqLhs} - (${K})$，求偏导得 $F_x = ${fmtSignedTerm(2 * a, 'x', true)}${fmtSignedTerm(d, 'z')}$，$F_z = ${fmtSignedTerm(2 * c, 'z', true)}${fmtSignedTerm(d, 'x')}$。`,
      `② 在点 $(${x0}, ${y0}, ${z0})$ 处代入得 $F_x = ${fx}$，$F_z = ${fz} \\ne 0$。`,
      `③ 由隐函数求导公式 $\\frac{\\partial z}{\\partial x} = -\\frac{F_x}{F_z} = -\\frac{${fx}}{${fz}} = ${rationalToLatex(answer)}$。`,
    ];
  } else if (kind === 'multivar_hessian') {
    const a = randNonZero(rng, -3, 3);
    const b = randNonZero(rng, -4, 4);
    const c = randNonZero(rng, -3, 3);
    const d = randInt(rng, -4, 4);
    const e = randInt(rng, -4, 4);
    answer = makeRational(4 * a * c - b * b, 1);
    const expr = `${fmtSignedTerm(a, 'x^2', true)}${fmtSignedTerm(b, 'xy')}${fmtSignedTerm(c, 'y^2')}${fmtSignedTerm(d, 'x')}${fmtSignedTerm(e, 'y')}`;
    promptLatex = `已知二元函数 $f(x, y) = ${expr}$，记 $A = f_{xx},\\; B = f_{xy},\\; C = f_{yy}$，则二阶判别式 $\\Delta = AC - B^2$ 的值为多少？`;
    steps = [
      `① 分别计算二阶偏导数：$A = f_{xx} = ${2 * a}$，$B = f_{xy} = ${b}$，$C = f_{yy} = ${2 * c}$。`,
      `② 代入判别式 $\\Delta = AC - B^2 = (${2 * a})(${2 * c}) - (${b})^2 = ${4 * a * c} - ${b * b} = ${rationalToLatex(answer)}$。`,
      `③ 考场提示：$\\Delta > 0$ 为极值点（$A>0$ 极小，$A<0$ 极大），$\\Delta < 0$ 为鞍点非极值。`,
    ];
  } else if (kind === 'double_int_rect') {
    const p = randInt(rng, 1, 3);
    const q = randInt(rng, 1, 3);
    const a = randNonZero(rng, -3, 4);
    const b = randNonZero(rng, -3, 4);
    const c = randInt(rng, -2, 3);
    answer = makeRational(a * p * p * q + b * p * q * q + 2 * c * p * q, 2);
    const integrand = `${fmtSignedTerm(a, 'x', true)}${fmtSignedTerm(b, 'y')}${fmtSignedTerm(c, '')}`;
    promptLatex = `设矩形区域 $D = \\{(x, y) \\mid 0 \\le x \\le ${p},\\; 0 \\le y \\le ${q}\\}$，计算二重积分 $$I = \\iint_D (${integrand})\\,dx\\,dy$$ 的精确值。`;
    const constRat = makeRational(b * q * q + 2 * c * q, 2);
    const constTermLatex =
      constRat.num === 0
        ? ''
        : constRat.num > 0
          ? ` + ${rationalToLatex(constRat)}`
          : ` - ${rationalToLatex(makeRational(-constRat.num, constRat.den))}`;
    steps = [
      `① 化为累次积分：$I = \\int_0^{${p}} dx \\int_0^{${q}} (${integrand})\\,dy$。`,
      `② 先对 $y$ 积分：$\\int_0^{${q}} (${integrand})\\,dy = ${fmtSignedTerm(a * q, 'x', true)}${constTermLatex}$。`,
      `③ 再对 $x$ 从 $0$ 积到 $${p}$ 得 $I = ${rationalToLatex(answer)}$。`,
    ];
  } else if (kind === 'double_int_tri') {
    const p = randInt(rng, 1, 3);
    const a = randNonZero(rng, -3, 4);
    const b = randNonZero(rng, -3, 4);
    answer = makeRational((2 * a + b) * p * p * p, 6);
    const integrand = `${fmtSignedTerm(a, 'x', true)}${fmtSignedTerm(b, 'y')}`;
    promptLatex = `设直角三角形区域 $D = \\{(x, y) \\mid 0 \\le x \\le ${p},\\; 0 \\le y \\le x\\}$，计算二重积分 $$I = \\iint_D (${integrand})\\,dx\\,dy$$ 的精确值。`;
    const halfB = makeRational(b, 2);
    const halfBTerm =
      halfB.num >= 0
        ? ` + ${rationalToLatex(halfB)}`
        : ` - ${rationalToLatex(makeRational(-halfB.num, halfB.den))}`;
    steps = [
      `① 按 $X$ 型区域定限：$I = \\int_0^{${p}} dx \\int_0^x (${integrand})\\,dy$。`,
      `② 内层对 $y$ 积分得 $\\left[${fmtSignedTerm(a, 'xy', true)}${fmtSignedTerm(b, '\\frac{y^2}{2}')}\\right]_0^x = \\left(${a}${halfBTerm}\\right)x^2 = ${rationalToLatex(makeRational(2 * a + b, 2))}x^2$。`,
      `③ 外层对 $x$ 积分：$\\int_0^{${p}} ${rationalToLatex(makeRational(2 * a + b, 2))}x^2\\,dx = ${rationalToLatex(answer)}$。`,
    ];
  } else if (kind === 'double_int_polar') {
    const R = randInt(rng, 1, 3);
    const k = randNonZero(rng, 1, 4);
    const c = randInt(rng, -2, 3);
    answer = makeRational(k * R * R * R * R + 2 * c * R * R, 2);
    const integrand = `${k === 1 ? '' : k}(x^2 + y^2)${fmtSignedTerm(c, '')}`;
    promptLatex = `设圆域 $D: x^2 + y^2 \\le ${R * R}$，记二重积分 $I = \\iint_D \\left[${integrand}\\right]\\,dx\\,dy$，利用极坐标计算 $\\frac{I}{\\pi}$ 的精确值。`;
    const halfC = makeRational(c, 2);
    const halfCTerm =
      halfC.num === 0
        ? ''
        : halfC.num > 0
          ? ` + ${rationalToLatex(halfC)}r^2`
          : ` - ${rationalToLatex(makeRational(-halfC.num, halfC.den))}r^2`;
    steps = [
      `① 换极坐标 $x = r\\cos\\theta,\\; y = r\\sin\\theta$，区域化为 $0 \\le \\theta \\le 2\\pi,\\; 0 \\le r \\le ${R}$，切勿遗漏雅可比因子 $r$。`,
      `② $I = \\int_0^{2\\pi} d\\theta \\int_0^{${R}} (${k === 1 ? '' : k}r^2${fmtSignedTerm(c, '')})r\\,dr = 2\\pi\\left[${rationalToLatex(makeRational(k, 4))}r^4${halfCTerm}\\right]_0^{${R}}$。`,
      `③ 代入上限 $r = ${R}$ 并同除 $\\pi$ 得 $\\frac{I}{\\pi} = ${rationalToLatex(answer)}$。`,
    ];
  } else {
    // vector_dep
    const c = pickOne(rng, [-2, -1, 2, 3] as const);
    const p = randNonZero(rng, -2, 2);
    const q = randNonZero(rng, -2, 2);
    const a = randInt(rng, -3, 3);
    const b = randInt(rng, -3, 3);
    const tVal = p * a + q * b;
    answer = makeRational(tVal, 1);
    const v3First = p + q;
    const v3Second = p + c * q;
    promptLatex = `已知三维向量组 $\\alpha_1 = (1,\\; 1,\\; ${a})^T$，$\\alpha_2 = (1,\\; ${c},\\; ${b})^T$，$\\alpha_3 = (${v3First},\\; ${v3Second},\\; t)^T$ 线性相关，则参数 $t$ 的精确值为多少？`;
    steps = [
      `① 三个三维向量线性相关的充要条件是其行列式 $\\det(\\alpha_1, \\alpha_2, \\alpha_3) = 0$。`,
      `② 观察前两分量易见 $\\alpha_3$ 的前两维满足 $(${v3First}, ${v3Second}) = (${p})(1, 1) + (${q})(1, ${c})$，且 $\\alpha_1, \\alpha_2$ 线性无关（因 $c = ${c} \\ne 1$）。`,
      `③ 因此第三维必须满足同一线性组合：$t = (${p})(${a}) + (${q})(${b}) = ${tVal}$。`,
    ];
  }

  const { options, correctLetter } = buildRationalChoiceOptions(answer, rng);
  return {
    id: `mv-math2-${kind}-${seed}-${variantIndex}`,
    courseId: 'course-math2',
    nodeId,
    type: 'single',
    subjectKind: 'math2',
    prompt: `【变式 ${variantIndex} · ${label}】${promptLatex}`,
    options,
    correctAnswer: correctLetter,
    explanation: steps.join('\n'),
    difficulty: 3,
    source: 'mistake_variant',
    sourceTag: '一题三变 · 数二离线精确变式',
    createdAt: new Date().toISOString(),
    variantIndex,
    variantLabel: label,
    variantKind: 'math_parametric',
    exactRationalCanonical: rationalToCanonical(answer),
    parametricTopic: kind,
  };
}

function selectMath2ParametricPlan(
  nodeId: string,
  sourceQuestion?: Question
): Array<{ kind: Math2ParametricKind; label: string }> {
  switch (nodeId) {
    case 'node-m2-1':
      return [
        { kind: 'limit', label: '极限换系数精算' },
        { kind: 'limit', label: '等价无穷小变式' },
        { kind: 'limit', label: '未定式进阶变式' },
      ];
    case 'node-m2-2':
      return [
        { kind: 'derivative', label: '复合求导换参' },
        { kind: 'derivative', label: '乘积求导定点值' },
        { kind: 'derivative', label: '导数精度强化' },
      ];
    case 'node-m2-3':
      return [
        { kind: 'derivative', label: '导数极值前置精算' },
        { kind: 'limit', label: '洛必达与中值衔接' },
        { kind: 'derivative', label: '定点斜率变式' },
      ];
    case 'node-m2-4':
    case 'node-m2-5':
      return [
        { kind: 'integral', label: '积分换元凑微分' },
        { kind: 'integral', label: '定积分换边界精算' },
        { kind: 'integral', label: '积分系数综合变式' },
      ];
    case 'node-m2-6':
      return [
        { kind: 'ode_linear', label: '一阶线性特解系数' },
        { kind: 'ode_second_simple', label: '二阶单根共振特解' },
        { kind: 'ode_second_double', label: '二阶重根共振特解' },
      ];
    case 'node-m2-7':
      return [
        { kind: 'multivar_partial', label: '二元偏导定点值' },
        { kind: 'multivar_implicit', label: '隐函数偏导精算' },
        { kind: 'multivar_hessian', label: '极值二阶判别式' },
      ];
    case 'node-m2-8':
      return [
        { kind: 'double_int_rect', label: '矩形域累次积分' },
        { kind: 'double_int_tri', label: '三角域定限精算' },
        { kind: 'double_int_polar', label: '圆域极坐标积分' },
      ];
    case 'node-m2-9':
      return [
        { kind: 'integral', label: '几何应用定积分' },
        { kind: 'double_int_tri', label: '平面区域积分变式' },
        { kind: 'derivative', label: '曲率导数计算' },
      ];
    case 'node-m2-10':
      return [
        { kind: 'determinant', label: '行列式换元精算' },
        { kind: 'matrix_inverse', label: '伴随矩阵求逆变式' },
        { kind: 'determinant', label: '高阶展开精确求值' },
      ];
    case 'node-m2-11':
      return [
        { kind: 'vector_dep', label: '向量组线性相关参数' },
        { kind: 'determinant', label: '系数矩阵行列式' },
        { kind: 'vector_dep', label: '线性表出条件变式' },
      ];
    case 'node-m2-12':
      return [
        { kind: 'eigenvalue', label: '特征值守恒速算' },
        { kind: 'eigenvalue', label: '实对称特征值变式' },
        { kind: 'eigenvalue', label: '最大特征值精算' },
      ];
    default: {
      const text = `${sourceQuestion?.prompt || ''} ${sourceQuestion?.explanation || ''}`;
      if (/微分方程|特解|通解|y''/.test(text)) {
        return [
          { kind: 'ode_linear', label: '一阶线性特解系数' },
          { kind: 'ode_second_simple', label: '二阶单根共振特解' },
          { kind: 'ode_second_double', label: '二阶重根共振特解' },
        ];
      }
      if (/二重积分|\\iint|极坐标/.test(text)) {
        return [
          { kind: 'double_int_rect', label: '矩形域累次积分' },
          { kind: 'double_int_tri', label: '三角域定限精算' },
          { kind: 'double_int_polar', label: '圆域极坐标积分' },
        ];
      }
      if (/偏导|全微分|\\partial|隐函数/.test(text)) {
        return [
          { kind: 'multivar_partial', label: '二元偏导定点值' },
          { kind: 'multivar_implicit', label: '隐函数偏导精算' },
          { kind: 'multivar_hessian', label: '极值二阶判别式' },
        ];
      }
      if (/特征值|二次型|正交/.test(text)) {
        return [
          { kind: 'eigenvalue', label: '特征值守恒速算' },
          { kind: 'eigenvalue', label: '对称矩阵特征值' },
          { kind: 'determinant', label: '特征方程行列式' },
        ];
      }
      if (/行列式|伴随|矩阵|逆/.test(text)) {
        return [
          { kind: 'determinant', label: '行列式换元精算' },
          { kind: 'matrix_inverse', label: '伴随矩阵求逆' },
          { kind: 'vector_dep', label: '线性相关参数' },
        ];
      }
      if (/积分|\\int/.test(text)) {
        return [
          { kind: 'integral', label: '积分换元精算' },
          { kind: 'integral', label: '定积分换界变式' },
          { kind: 'integral', label: '积分系数变式' },
        ];
      }
      if (/导数|微分|极值|拐点/.test(text)) {
        return [
          { kind: 'derivative', label: '复合求导变式' },
          { kind: 'derivative', label: '乘积求导定点值' },
          { kind: 'limit', label: '导数与极限衔接' },
        ];
      }
      return [
        { kind: 'limit', label: '极限换系数精算' },
        { kind: 'derivative', label: '导数精度强化' },
        { kind: 'integral', label: '积分换界精算' },
      ];
    }
  }
}

const CALC_DRILL_SET = new Set<string>([
  'limit',
  'derivative',
  'integral',
  'determinant',
  'matrix_inverse',
  'eigenvalue',
]);

/**
 * Deterministically generates 3 mathematically exact, pairwise-distinct Math II variants
 * for the given mistake & knowledge node (100% offline, 0 arithmetic error, KaTeX-valid).
 */
export function generateMath2ParametricVariants(
  mistake: MistakeItem,
  sourceQuestion: Question | undefined,
  roundOffset = 0
): MistakeVariantQuestion[] {
  const nodeId = mistake.nodeId || sourceQuestion?.nodeId || 'node-m2-1';
  const plan = selectMath2ParametricPlan(nodeId, sourceQuestion);
  const baseSeed = hashSeedString(
    `${mistake.id}:${mistake.questionId}:${nodeId}:r${Math.max(0, Math.floor(roundOffset))}`
  );

  const seenPrompts = new Set<string>();
  const results: MistakeVariantQuestion[] = [];

  for (let i = 0; i < 3; i += 1) {
    const step = plan[i];
    const variantIndex = (i + 1) as 1 | 2 | 3;
    let built: MistakeVariantQuestion | null = null;

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const qSeed =
        ((baseSeed + Math.imul(i * 17 + attempt + 1, 2654435761)) >>> 0) ||
        i + attempt + 1;
      const candidate = CALC_DRILL_SET.has(step.kind)
        ? buildParametricFromCalcDrill(
            qSeed,
            step.kind as CalcDrillCategory,
            variantIndex,
            nodeId,
            step.label
          )
        : buildCustomMath2Parametric(
            qSeed,
            step.kind as Exclude<Math2ParametricKind, CalcDrillCategory>,
            variantIndex,
            nodeId,
            step.label
          );

      // Deduplicate on body after prefix to guarantee 3 genuinely different questions
      const corePrompt = candidate.prompt.replace(/^【[^】]+】/, '');
      if (!seenPrompts.has(corePrompt) || attempt === 7) {
        seenPrompts.add(corePrompt);
        built = candidate;
        break;
      }
    }

    if (built) results.push(built);
  }

  return results;
}

// ============================================================================
// 3. Non-Math II Variant Engine (Live AI First -> Honest Offline Bank + Probe)
// ============================================================================

function extractTermTokens(text: string): string[] {
  const cleaned = stripMarkdownBold(text || '').toLowerCase();
  const zhTokens = cleaned.match(/[\u4e00-\u9fff]{2,6}/g) || [];
  const enTokens = cleaned.match(/[a-z]{4,}/g) || [];
  return Array.from(new Set([...zhTokens, ...enTokens])).slice(0, 40);
}

function scoreQuestionRelevance(
  candidate: Question,
  mistake: MistakeItem,
  sourceTokens: Set<string>
): number {
  let score = 0;
  if (candidate.nodeId === mistake.nodeId) score += 45;
  if (candidate.courseId === mistake.courseId) score += 20;
  if (candidate.type === 'single' || candidate.type === 'multi') score += 12;
  if (candidate.source === 'mistake_variant') score += 6;

  const candTokens = extractTermTokens(
    `${candidate.prompt} ${candidate.explanation}`
  );
  let overlap = 0;
  for (const tok of candTokens) {
    if (sourceTokens.has(tok)) overlap += 1;
  }
  score += Math.min(25, overlap * 3);
  return score;
}

function buildStructuredConceptProbeVariant(
  mistake: MistakeItem,
  sourceQuestion: Question | undefined,
  node: KnowledgeNode | undefined,
  variantIndex: 1 | 2 | 3,
  probeAngle: 'trap_avoidance' | 'concept_check' | 'exam_transfer',
  subjectKind: QuestionSubjectKind,
  seed: number
): MistakeVariantQuestion {
  const rng = mulberry32(seed >>> 0);
  const nodeTitle = node?.title || '本错题核心考点';
  const kpList = (node?.keyPoints || []).filter(Boolean);
  const explanationClean = stripMarkdownBold(
    sourceQuestion?.explanation || mistake.aiDiagnosis || ''
  );
  const diagnosisClean = stripMarkdownBold(
    mistake.aiDiagnosis || `避开「${mistake.errorTag}」常见失分陷阱`
  );

  const primaryFact = truncateLatexSafe(
    kpList[variantIndex - 1] || kpList[0] || explanationClean || diagnosisClean,
    88
  );
  const secondaryFact = truncateLatexSafe(
    kpList[variantIndex % Math.max(1, kpList.length)] || diagnosisClean,
    72
  );

  let label = '考点反问变式';
  let prompt = '';
  let correctText = '';
  let distractors: string[] = [];

  if (probeAngle === 'trap_avoidance') {
    label = '错因避坑反问';
    prompt = `【变式 ${variantIndex} · ${label}】针对「${nodeTitle}」中易出现的「${mistake.errorTag}」，以下哪项考场应对策略与原理判断完全正确？`;
    correctText = primaryFact || `严格核验前提条件与核心机制：${diagnosisClean}`;
    distractors = [
      `可跳过「${mistake.errorTag}」相关的边界条件核查，仅凭直觉套用经验结论`,
      `本题考点与「${nodeTitle}」无直接关联，属于孤立冷门结论，无需验证上下文约束`,
      `只需死记原题选项字母顺序即可，换设问角度后原结论必然完全失效`,
    ];
  } else if (probeAngle === 'concept_check') {
    label = '核心机制辨析';
    const subjectCue =
      subjectKind === 'biology'
        ? '在南京大学生物学真题语境下'
        : subjectKind === 'politics'
          ? '在考研政治精准定位词辨析中'
          : subjectKind === 'english1'
            ? '在考研英语一语境与逻辑拆解中'
            : '在 28 考研核心原理辨析中';
    prompt = `【变式 ${variantIndex} · ${label}】${subjectCue}，关于「${nodeTitle}」的核心要点，下列哪项表述最准确无误？`;
    correctText = truncateLatexSafe(
      explanationClean || primaryFact || `核心结论：${diagnosisClean}`,
      92
    );
    distractors = [
      `该考点的核心结论在任何条件下均无前提限制，可无条件推广至所有反例场景`,
      `将「${mistake.errorTag}」对应的易混限定词互换后，命题真假性保持不变`,
      `「${secondaryFact.slice(0, 32)}」与本考点本质相悖，作答时应予以排除`,
    ];
  } else {
    label = '举一反三迁移';
    const transferLead =
      subjectKind === 'biology'
        ? '若考题更换实验扰动条件或底物/抑制剂组合，围绕'
        : subjectKind === 'politics'
          ? '若材料更换时政背景但仍考查同一主干原理，围绕'
          : subjectKind === 'english1'
            ? '若文章改用同义替换或让步转折句式重述观点，围绕'
            : '若题目更换背景条件但保留同一核心考点，围绕';
    prompt = `【变式 ${variantIndex} · ${label}】${transferLead}「${nodeTitle}」作答时，最可靠的解题抓手是哪一项？`;
    correctText = truncateLatexSafe(
      `先锁定核心依据（${primaryFact.slice(0, 56)}），再逐项排查「${mistake.errorTag}」陷阱`,
      96
    );
    distractors = [
      `直接按题干字面高频词匹配选项，忽略主干逻辑与限定范围`,
      `遇到陌生表述即判定为错误干扰项，无需回溯核心原理与定义`,
      `优先套用绝对化表述选项（如“彻底决定”“唯一因素”），跳过对比验证`,
    ];
  }

  const entries = [
    { text: correctText, isCorrect: true },
    ...distractors.map((text) => ({ text, isCorrect: false })),
  ];
  for (let i = entries.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = entries[i];
    entries[i] = entries[j];
    entries[j] = tmp;
  }

  const letters = ['A', 'B', 'C', 'D'] as const;
  let correctLetter: 'A' | 'B' | 'C' | 'D' = 'A';
  const options = entries.map((e, idx) => {
    const letter = letters[idx];
    if (e.isCorrect) correctLetter = letter;
    return `${letter}. ${e.text}`;
  });

  return {
    id: `mv-probe-${mistake.id}-${variantIndex}-${seed}`,
    courseId: mistake.courseId,
    nodeId: mistake.nodeId,
    type: 'single',
    subjectKind,
    prompt,
    options,
    correctAnswer: correctLetter,
    explanation: `离线考点反问解析：${diagnosisClean}${
      explanationClean && explanationClean !== diagnosisClean
        ? `\n原题要点巩固：${truncateLatexSafe(explanationClean, 140)}`
        : ''
    }`,
    difficulty: sourceQuestion?.difficulty ?? 3,
    source: 'mistake_variant',
    sourceTag: '一题三变 · 离线考点反问变式',
    createdAt: new Date().toISOString(),
    variantIndex,
    variantLabel: label,
    variantKind: 'concept_probe',
  };
}

function buildOfflineNonMathVariants(
  mistake: MistakeItem,
  sourceQuestion: Question | undefined,
  allQuestions: Question[],
  nodes: KnowledgeNode[] | undefined,
  roundOffset: number
): MistakeVariantQuestion[] {
  const subjectKind: QuestionSubjectKind = sourceQuestion
    ? inferSubjectKind(sourceQuestion)
    : mistake.courseId === 'course-eng1'
      ? 'english1'
      : mistake.courseId === 'course-nju-bio'
        ? 'biology'
        : mistake.courseId === 'course-politics'
          ? 'politics'
          : 'general';

  const node = nodes?.find((n) => n.id === mistake.nodeId);
  const sourceTokens = new Set(
    extractTermTokens(
      `${sourceQuestion?.prompt || ''} ${sourceQuestion?.explanation || ''} ${mistake.aiDiagnosis} ${mistake.errorTag}`
    )
  );

  const normalizedSourcePrompt = (sourceQuestion?.prompt || '').trim();
  const candidates = (allQuestions || [])
    .filter((q) => {
      if (!q || q.id === mistake.questionId) return false;
      if (q.courseId !== mistake.courseId) return false;
      if (normalizedSourcePrompt && q.prompt.trim() === normalizedSourcePrompt) {
        return false;
      }
      return true;
    })
    .map((q) => ({
      question: q,
      score: scoreQuestionRelevance(q, mistake, sourceTokens),
    }))
    .sort((a, b) => b.score - a.score);

  const variants: MistakeVariantQuestion[] = [];
  const usedIds = new Set<string>([mistake.questionId]);

  // Rotate slice gently when user clicks "换一组变式"
  const poolSize = candidates.length;
  const startIdx = poolSize > 2 ? (roundOffset * 2) % poolSize : 0;
  const rotated =
    poolSize > 0
      ? [...candidates.slice(startIdx), ...candidates.slice(0, startIdx)]
      : [];

  // Take up to 2 high-relevance bank siblings (preferring same-node matches)
  for (const item of rotated) {
    if (variants.length >= 2) break;
    if (usedIds.has(item.question.id)) continue;
    usedIds.add(item.question.id);
    const vIdx = (variants.length + 1) as 1 | 2 | 3;
    const isSameNode = item.question.nodeId === mistake.nodeId;
    variants.push({
      ...item.question,
      id: `mv-bank-${item.question.id}-${vIdx}`,
      explanation: stripMarkdownBold(item.question.explanation || ''),
      variantIndex: vIdx,
      variantLabel: isSameNode ? '同节点关联真题变式' : '同科高关联变式',
      variantKind: 'bank_sibling',
    });
  }

  // Always fill up to 3 with structured concept-probe reverse variants
  const angles: Array<'trap_avoidance' | 'concept_check' | 'exam_transfer'> = [
    'trap_avoidance',
    'concept_check',
    'exam_transfer',
  ];
  const baseSeed = hashSeedString(
    `${mistake.id}:${mistake.questionId}:probe:r${roundOffset}`
  );
  let angleCursor = 0;

  while (variants.length < 3) {
    const vIdx = (variants.length + 1) as 1 | 2 | 3;
    const angle = angles[angleCursor % angles.length];
    angleCursor += 1;
    variants.push(
      buildStructuredConceptProbeVariant(
        mistake,
        sourceQuestion,
        node,
        vIdx,
        angle,
        subjectKind,
        baseSeed + vIdx * 7919
      )
    );
  }

  return variants.slice(0, 3);
}

/**
 * Generates 3 isomorphic variant questions for a mistake:
 * - Math II (`course-math2`): instant 100% offline parametric exact-rational 3-variant generator (0 arithmetic errors).
 * - English I / NJU Biology / Politics / Other: tries live configured external AI first (Gemini CLI/API/OpenAI-compatible);
 *   when unconfigured or on error, honestly falls back to same-node/same-course high-relevance bank matching +
 *   structured concept-probe reverse variants, always carrying honest `AiRuntimeAttribution`.
 */
export async function generateMistakeVariants(
  mistake: MistakeItem,
  sourceQuestion: Question | undefined,
  allQuestions: Question[],
  aiConfig?: AiConfig,
  options?: { nodes?: KnowledgeNode[]; roundOffset?: number }
): Promise<MistakeVariantBundle> {
  const started = Date.now();
  const roundOffset = options?.roundOffset ?? 0;
  const nodes = options?.nodes;
  const isMath2 =
    mistake.courseId === 'course-math2' ||
    sourceQuestion?.courseId === 'course-math2' ||
    sourceQuestion?.subjectKind === 'math2';

  if (isMath2) {
    const variants = generateMath2ParametricVariants(
      mistake,
      sourceQuestion,
      roundOffset
    );
    return {
      mistakeId: mistake.id,
      sourceQuestionId: mistake.questionId,
      courseId: 'course-math2',
      nodeId: mistake.nodeId,
      variants,
      attribution: {
        engine: 'builtin',
        model: '青禾数学二参数化精确变式引擎（离线）',
        isLiveExternal: false,
        latencyMs: Math.max(1, Date.now() - started),
        timestamp: new Date().toISOString(),
      },
      strategyNote:
        '已基于该错题对应数二考点，离线参数化生成 3 道换系数/换边界的精确变式题（全有理数精确求解 + 逐步 KaTeX 解析）。',
    };
  }

  const offlineVariants = buildOfflineNonMathVariants(
    mistake,
    sourceQuestion,
    allQuestions,
    nodes,
    roundOffset
  );

  if (!aiConfig || aiConfig.provider === 'builtin') {
    return {
      mistakeId: mistake.id,
      sourceQuestionId: mistake.questionId,
      courseId: mistake.courseId,
      nodeId: mistake.nodeId,
      variants: offlineVariants,
      attribution: makeBuiltinAttribution(
        undefined,
        Math.max(1, Date.now() - started)
      ),
      strategyNote:
        '当前未配置外部 AI，已诚实采用「同节点/同科高关联题库匹配 + 结构化考点反问变式」生成 3 道变式通关题。',
    };
  }

  const subjectKind: QuestionSubjectKind = sourceQuestion
    ? inferSubjectKind(sourceQuestion)
    : mistake.courseId === 'course-eng1'
      ? 'english1'
      : mistake.courseId === 'course-nju-bio'
        ? 'biology'
        : mistake.courseId === 'course-politics'
          ? 'politics'
          : 'general';
  const node = nodes?.find((n) => n.id === mistake.nodeId);

  const subjectName =
    subjectKind === 'english1'
      ? '考研英语一'
      : subjectKind === 'biology'
        ? '南京大学生物学专业课'
        : subjectKind === 'politics'
          ? '考研政治'
          : '28 考研综合';

  const prompt = `你是青禾学律（QingHe StudyOS）的「一题三变 · 举一反三」考研变式命题专家。
当前学科：${subjectName}
对应考点：${node ? `${node.chapter} · ${node.title}` : mistake.nodeId}
原题题干：${sourceQuestion?.prompt || '（原题文本缺失，请基于错因诊断与考点出题）'}
原题参考答案：${
    sourceQuestion
      ? Array.isArray(sourceQuestion.correctAnswer)
        ? sourceQuestion.correctAnswer.join('、')
        : sourceQuestion.correctAnswer
      : '见诊断'
  }
学生错因标签：${mistake.errorTag}
AI 错因诊断：${mistake.aiDiagnosis}
变式轮次：第 ${roundOffset + 1} 轮（请避免复述原题字面，换情境/换设问角度考查同一核心机制与陷阱）

请严格输出 JSON（不要输出任何额外解释文字，禁止使用 Markdown ** 加粗星号，数学符号用 $...$ LaTeX）：
{
  "variants": [
    {
      "label": "变式定位（6~10字，如 换情境辨析 / 逆向陷阱反问 / 跨考点迁移）",
      "prompt": "完整清晰的单选题题干",
      "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "correctAnswer": "B",
      "explanation": "清晰简明的解析，点明正确依据与干扰项排雷"
    }
  ]
}
必须恰好返回 3 道高质量单选题，且 3 题的 correctAnswer 尽量分布在不同字母选项。`;

  try {
    const providerRes = await invokeConfiguredProvider(
      aiConfig,
      prompt,
      undefined,
      2600
    );
    const parsed = JSON.parse(stripJsonFence(providerRes.text)) as {
      variants?: Array<{
        label?: string;
        prompt?: string;
        options?: string[];
        correctAnswer?: string;
        explanation?: string;
      }>;
    };

    const rawList = Array.isArray(parsed.variants) ? parsed.variants : [];
    const nowIso = new Date().toISOString();
    const aiVariants: MistakeVariantQuestion[] = [];

    for (let i = 0; i < Math.min(3, rawList.length); i += 1) {
      const item = rawList[i];
      const cleanPrompt = stripMarkdownBold(item?.prompt?.trim() || '');
      if (cleanPrompt.length < 8) continue;
      const fallback = offlineVariants[i] || offlineVariants[0];
      const vIdx = (aiVariants.length + 1) as 1 | 2 | 3;
      const label = stripMarkdownBold(item.label?.trim() || `AI 换皮变式 ${vIdx}`);
      aiVariants.push({
        id: makeId(`mv-ai-${vIdx}`),
        courseId: mistake.courseId,
        nodeId: mistake.nodeId,
        type: 'single',
        subjectKind,
        prompt: `【变式 ${vIdx} · ${label}】${cleanPrompt}`,
        options: normalizeChoiceOptions(item.options, fallback.options || []),
        correctAnswer: normalizeChoiceAnswer(
          item.correctAnswer,
          String(fallback.correctAnswer || 'B')
        ),
        explanation: stripMarkdownBold(
          item.explanation?.trim() || fallback.explanation
        ),
        difficulty: sourceQuestion?.difficulty ?? 3,
        source: 'mistake_variant',
        sourceTag: `一题三变 · ${providerRes.model}`,
        createdAt: nowIso,
        variantIndex: vIdx,
        variantLabel: label,
        variantKind: 'ai_generated',
      });
    }

    if (aiVariants.length === 0) {
      throw new Error('外部 AI 未返回有效的变式题结构');
    }

    while (aiVariants.length < 3) {
      const idx = aiVariants.length;
      const fallback = offlineVariants[idx] || offlineVariants[0];
      aiVariants.push({
        ...fallback,
        variantIndex: (idx + 1) as 1 | 2 | 3,
      });
    }

    return {
      mistakeId: mistake.id,
      sourceQuestionId: mistake.questionId,
      courseId: mistake.courseId,
      nodeId: mistake.nodeId,
      variants: aiVariants.slice(0, 3),
      attribution: makeExternalAttribution(providerRes),
      strategyNote: `已由真实 ${providerRes.model} 按同考点换皮命制 3 道变式通关题。`,
    };
  } catch (err) {
    const { message: reason } = formatActionableAiError(err, aiConfig);
    return {
      mistakeId: mistake.id,
      sourceQuestionId: mistake.questionId,
      courseId: mistake.courseId,
      nodeId: mistake.nodeId,
      variants: offlineVariants,
      attribution: makeBuiltinAttribution(reason, Date.now() - started),
      strategyNote: `外部 AI 生成失败（${reason}），已诚实降级为「同节点题库 + 结构化考点反问变式」。`,
    };
  }
}

/**
 * Instant local grader for a MistakeVariantQuestion (supports single, multi,
 * exact-rational Math II input, and keyword-rubric short answers).
 */
export function gradeMistakeVariantAnswer(
  variant: MistakeVariantQuestion,
  userAnswer: string | string[]
): MistakeVariantGradeResult {
  if (variant.type === 'single') {
    const expected = String(variant.correctAnswer || '')
      .trim()
      .toUpperCase()
      .slice(0, 1);
    const raw = (Array.isArray(userAnswer) ? userAnswer[0] || '' : userAnswer)
      .trim();
    const pickedLetter = raw.toUpperCase().match(/^([A-D])\b/)?.[1] || '';

    if (pickedLetter && pickedLetter === expected) {
      return {
        isCorrect: true,
        score: 100,
        feedback: `选择 ${pickedLetter} 正确，精准命中本变式核心考点。`,
      };
    }

    // Optional numeric fallback when user typed exact rational directly
    if (variant.exactRationalCanonical && raw) {
      const parsedUser = parseCalcAnswer(raw);
      const parsedStd = parseCalcAnswer(variant.exactRationalCanonical);
      if (
        parsedUser.ok &&
        parsedUser.rational &&
        parsedStd.ok &&
        parsedStd.rational &&
        rationalsEqual(parsedUser.rational, parsedStd.rational)
      ) {
        return {
          isCorrect: true,
          score: 100,
          feedback: `精确命中标准值 ${variant.exactRationalCanonical}！`,
        };
      }
    }

    return {
      isCorrect: false,
      score: 0,
      feedback: `作答 ${raw || '（未选择）'} 与正确答案 ${expected} 不符，请核对下方逐步解析。`,
    };
  }

  if (variant.type === 'multi') {
    const norm = (val: string | string[]) =>
      Array.from(
        new Set(
          (Array.isArray(val) ? val : val.split(/[,，、\s]+/))
            .map((s) => s.trim().toUpperCase().slice(0, 1))
            .filter((s) => /^[A-D]$/.test(s))
        )
      ).sort();
    const expected = norm(variant.correctAnswer);
    const actual = norm(userAnswer);
    const exact =
      expected.length > 0 &&
      expected.length === actual.length &&
      expected.every((v, i) => v === actual[i]);
    if (exact) {
      return {
        isCorrect: true,
        score: 100,
        feedback: `多选 ${actual.join('、')} 完全正确！`,
      };
    }
    return {
      isCorrect: false,
      score: 0,
      feedback: `你的选择 ${actual.join('、') || '（未选）'} 与正确答案 ${expected.join('、')} 不一致，考研多选多选/漏选均不得分。`,
    };
  }

  // short_answer / feynman
  const text = (Array.isArray(userAnswer) ? userAnswer.join(' ') : userAnswer).trim();
  if (!text) {
    return {
      isCorrect: false,
      score: 0,
      feedback: '请先输入作答要点后再提交判分。',
    };
  }
  const keywords =
    variant.rubricKeywords && variant.rubricKeywords.length > 0
      ? variant.rubricKeywords
      : extractTermTokens(String(variant.correctAnswer || '')).slice(0, 5);
  const lower = text.toLowerCase();
  const matched = keywords.filter((kw) => lower.includes(kw.toLowerCase()));
  const ratio = keywords.length > 0 ? matched.length / keywords.length : 0.6;
  const score = Math.min(100, Math.round(ratio * 100));
  const isCorrect = score >= 60;
  return {
    isCorrect,
    score,
    feedback: isCorrect
      ? `命中核心关键词 ${matched.length}/${Math.max(1, keywords.length)}，基本掌握本题要点。`
      : `仅命中 ${matched.length}/${Math.max(1, keywords.length)} 个核心关键词，请对照标准解析补齐关键步骤。`,
  };
}

// ============================================================================
// 4. KaTeX-Safe Bilingual Cloze Recitation Segmenter (`buildClozeSegments`)
// ============================================================================

export type ClozeLevel = 'l1' | 'l2' | 'l3';

export interface ClozeSegment {
  id: string;
  text: string;
  hidden: boolean;
  isMath?: boolean;
}

export interface ClozeLevelMeta {
  id: ClozeLevel;
  label: string;
  shortLabel: string;
  targetPctLabel: string;
  targetRatio: number;
  description: string;
}

export const CLOZE_LEVEL_META: Record<ClozeLevel, ClozeLevelMeta> = {
  l1: {
    id: 'l1',
    label: 'L1 轻度挖空',
    shortLabel: 'L1 轻度',
    targetPctLabel: '~20%',
    targetRatio: 0.22,
    description: '只遮挡最核心术语与关键限定词，适合初背建框架',
  },
  l2: {
    id: 'l2',
    label: 'L2 核心术语',
    shortLabel: 'L2 核心',
    targetPctLabel: '~45%',
    targetRatio: 0.46,
    description: '遮挡专业术语、核心公式与高阶学术词，强化主动提取',
  },
  l3: {
    id: 'l3',
    label: 'L3 全句盲背',
    shortLabel: 'L3 盲背',
    targetPctLabel: '~75%',
    targetRatio: 0.75,
    description: '仅保留句法骨架与少量连接锚点，冲刺完整脱稿默背',
  },
};

const MATH_HINT_RE = /[\\^_{}=<>+\-*/∫∑∏√∞±×÷≤≥≠≈→←↔∂∇]/;

function isEscapedAt(source: string, index: number): boolean {
  let backslashes = 0;
  let pos = index - 1;
  while (pos >= 0 && source[pos] === '\\') {
    backslashes += 1;
    pos -= 1;
  }
  return backslashes % 2 === 1;
}

interface RawChunk {
  kind: 'math' | 'prose';
  text: string;
}

/**
 * Splits input into atomic math expressions (`$$...$$`, `$...$`, `\[...\]`, `\(...\)`)
 * and surrounding prose so NO KaTeX expression is ever sliced in half.
 */
function splitAtomicMathChunks(input: string): RawChunk[] {
  const chunks: RawChunk[] = [];
  let buf = '';
  let i = 0;
  const len = input.length;

  const flush = () => {
    if (buf.length > 0) {
      chunks.push({ kind: 'prose', text: buf });
      buf = '';
    }
  };

  while (i < len) {
    // Escaped dollar `\$`
    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '$') {
      buf += '\\$';
      i += 2;
      continue;
    }

    // Display `\[...\]`
    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '[') {
      let close = -1;
      for (let p = i + 2; p < len - 1; p += 1) {
        if (input[p] === '\\' && input[p + 1] === ']' && !isEscapedAt(input, p)) {
          close = p;
          break;
        }
      }
      if (close > i + 2) {
        flush();
        chunks.push({ kind: 'math', text: input.slice(i, close + 2) });
        i = close + 2;
        continue;
      }
    }

    // Inline `\(...\)`
    if (input[i] === '\\' && i + 1 < len && input[i + 1] === '(') {
      let close = -1;
      for (let p = i + 2; p < len - 1; p += 1) {
        if (input[p] === '\n' || input[p] === '\r') break;
        if (input[p] === '\\' && input[p + 1] === ')' && !isEscapedAt(input, p)) {
          close = p;
          break;
        }
      }
      if (close > i + 2) {
        flush();
        chunks.push({ kind: 'math', text: input.slice(i, close + 2) });
        i = close + 2;
        continue;
      }
    }

    // Display `$$...$$`
    if (input[i] === '$' && i + 1 < len && input[i + 1] === '$') {
      let close = -1;
      for (let p = i + 2; p < len - 1; p += 1) {
        if (input[p] === '$' && input[p + 1] === '$' && !isEscapedAt(input, p)) {
          close = p;
          break;
        }
      }
      if (close > i + 2) {
        flush();
        chunks.push({ kind: 'math', text: input.slice(i, close + 2) });
        i = close + 2;
        continue;
      }
      buf += '$$';
      i += 2;
      continue;
    }

    // Inline `$...$` (preserves currency like `$50 ... $80`)
    if (input[i] === '$') {
      const nextCh = input[i + 1];
      if (nextCh && nextCh !== '\n' && nextCh !== '\r' && nextCh !== '$') {
        let close = -1;
        for (let p = i + 1; p < len; p += 1) {
          const ch = input[p];
          if (ch === '\n' || ch === '\r') break;
          if (ch === '$' && !isEscapedAt(input, p) && input[p + 1] !== '$') {
            const after = input[p + 1];
            const inner = input.slice(i + 1, p);
            const trimmed = inner.trim();
            const followedByDigit = after !== undefined && /[0-9]/.test(after);
            const strictInline =
              trimmed.length > 0 &&
              !/^\s/.test(inner) &&
              !/\s$/.test(inner) &&
              !followedByDigit;
            const spacedMath =
              trimmed.length > 0 &&
              !followedByDigit &&
              MATH_HINT_RE.test(trimmed) &&
              !/^\d[\d,.]*\s+[A-Za-z]/.test(trimmed);
            if (strictInline || spacedMath) {
              close = p;
              break;
            }
          }
        }
        if (close > i + 1) {
          flush();
          chunks.push({ kind: 'math', text: input.slice(i, close + 1) });
          i = close + 1;
          continue;
        }
      }
      buf += '$';
      i += 1;
      continue;
    }

    buf += input[i];
    i += 1;
  }

  flush();
  return chunks;
}

const ENGLISH_STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'so', 'yet', 'for', 'of', 'in',
  'on', 'at', 'to', 'by', 'as', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
  'being', 'it', 'its', 'this', 'that', 'these', 'those', 'we', 'us', 'our',
  'you', 'your', 'they', 'them', 'their', 'he', 'him', 'his', 'she', 'her',
  'i', 'my', 'me', 'with', 'from', 'into', 'onto', 'over', 'under', 'about',
  'than', 'then', 'when', 'where', 'who', 'whom', 'whose', 'which', 'what',
  'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  'do', 'does', 'did', 'has', 'have', 'had', 'not', 'no', 'if', 'all', 'any',
  'both', 'each', 'few', 'more', 'most', 'some', 'such', 'only', 'own', 'same',
  'too', 'very', 'just', 'also', 'out', 'up', 'down', 'off', 'now', 'here',
  'there', 'one', 'two',
]);

// High-yield Kaoyan domain terms & qualifiers (Politics, NJU Biology, Math II)
const ZH_DOMAIN_TERM_RE =
  /(氧化磷酸化|三羧酸循环|柠檬酸循环|糖酵解|电子传递链|化学渗透假说|质子梯度|ATP合酶|竞争性抑制|非竞争性抑制|反竞争性抑制|别构调节|米氏常数|限速酶|半保留复制|冈崎片段|前导链|后随链|转录因子|启动子|增强子|剪接体|内含子|外显子|核糖体|密码子|反密码子|乳糖操纵子|色氨酸操纵子|表观遗传|组蛋白乙酰化|染色质重塑|信号转导|G蛋白偶联受体|第二信使|细胞凋亡|细胞周期|检验点|泛素化|自噬|解偶联剂|寡霉素|抗霉素|阳性对照|阴性对照|同源重组|基因编辑|线粒体|叶绿体|内质网|高尔基体|溶酶体|卡尔文循环|中国式现代化|新质生产力|高质量发展|全要素生产率|全面深化改革|高水平对外开放|社会主义市场经济|具体问题具体分析|对立统一规律|同一性与斗争性|普遍性与特殊性|尊重客观规律|发挥主观能动性|真理尺度|价值尺度|基础性、?战略性支撑|首要任务|根本动力|第一动力|根本保证|根本途径|本质要求|唯一标准|根本立场|关键一招|守正创新|系统观念|两个结合|自我革命|共同富裕|因地制宜|先立后破|主要矛盾|次要矛盾|螺旋式上升|相互依存|相互贯通|相互转化|辩证统一|等价无穷小|泰勒展开|洛必达法则|夹逼准则|单调有界|可去间断点|跳跃间断点|无穷间断点|振荡间断点|莱布尼茨公式|罗尔定理|拉格朗日中值定理|柯西中值定理|辅助函数|曲率半径|分部积分|换元积分|变限积分|区间再现|点火公式|反常积分|伯努利方程|特征方程|特征值|特征向量|偏导连续|全微分|拉格朗日乘数法|二重积分|极坐标|雅可比因子|轮换对称性|伴随矩阵|初等行变换|矩阵的秩|线性相关|线性无关|基础解系|相似对角化|实对称矩阵|正交变换|施密特正交化|正定二次型|惯性定理|充分条件|必要条件|充要条件|去心邻域|左右极限|单调递增|单调递减|根本|首要|核心|本质|唯一|前提|充要|充分|必要|显著|严格|必然|抑制|激活|阻断|升高|降低|不可逆|可逆|对称|守恒|正交|连续|可导|可微|收敛|发散)/g;

const ZH_FUNCTION_CHARS = new Set(
  Array.from('的了着过在是与和及或把被对为由从向以于之其而且但则就也都并将给让使按据等各每这那所')
);

interface ClozeToken {
  text: string;
  hideable: boolean;
  isMath: boolean;
  /** Higher priority gets masked first (4 = domain term / academic word, 3 = math / content, 2 = medium, 1 = anchor/light) */
  priority: number;
  weight: number;
}

function tokenizeChineseRun(run: string): ClozeToken[] {
  const tokens: ClozeToken[] = [];
  ZH_DOMAIN_TERM_RE.lastIndex = 0;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  const pushPlainZh = (slice: string) => {
    if (!slice) return;
    let buf = '';
    const flushBuf = () => {
      if (!buf) return;
      // Chunk remaining CJK run into balanced 2-3 char phrases
      let pos = 0;
      while (pos < buf.length) {
        const rem = buf.length - pos;
        const step = rem === 4 ? 2 : rem >= 3 ? 3 : rem;
        const chunk = buf.slice(pos, pos + step);
        tokens.push({
          text: chunk,
          hideable: chunk.length >= 2,
          isMath: false,
          priority: chunk.length >= 3 ? 2.4 : 2.0,
          weight: chunk.length,
        });
        pos += step;
      }
      buf = '';
    };

    for (const ch of slice) {
      if (ZH_FUNCTION_CHARS.has(ch)) {
        flushBuf();
        tokens.push({
          text: ch,
          hideable: true,
          isMath: false,
          priority: 0.8,
          weight: 1,
        });
      } else {
        buf += ch;
      }
    }
    flushBuf();
  };

  while ((match = ZH_DOMAIN_TERM_RE.exec(run)) !== null) {
    if (match.index > lastIdx) {
      pushPlainZh(run.slice(lastIdx, match.index));
    }
    const term = match[0];
    tokens.push({
      text: term,
      hideable: true,
      isMath: false,
      priority: term.length >= 3 ? 4.2 : 3.6,
      weight: term.length,
    });
    lastIdx = match.index + term.length;
  }

  if (lastIdx < run.length) {
    pushPlainZh(run.slice(lastIdx));
  }

  return tokens;
}

function tokenizeProse(prose: string): ClozeToken[] {
  const tokens: ClozeToken[] = [];
  // Match: Chinese runs | English/alnum words | numbers/percentages | whitespace | other single/punct chars
  const masterRe =
    /([\u4e00-\u9fff]+)|([A-Za-z][A-Za-z0-9'-]*)|(\d+(?:\.\d+)?%?)|(\s+)|([^\u4e00-\u9fffA-Za-z0-9\s]+)/g;

  let m: RegExpExecArray | null;
  while ((m = masterRe.exec(prose)) !== null) {
    const [full, zhRun, enWord, numTok, wsTok, punctTok] = m;
    if (zhRun) {
      tokens.push(...tokenizeChineseRun(zhRun));
    } else if (enWord) {
      const lower = enWord.toLowerCase();
      const isStop = ENGLISH_STOPWORDS.has(lower);
      const isAcronymOrBio =
        /^[A-Z0-9-]{2,}$/.test(enWord) || /^(qPCR|RNA|DNA|ATP|NADH|FADH2|CRISPR|cAMP|Km|Vmax)/i.test(enWord);
      let priority = 1.0;
      if (isAcronymOrBio) {
        priority = 4.3;
      } else if (!isStop && enWord.length >= 8) {
        priority = 4.0;
      } else if (!isStop && enWord.length >= 6) {
        priority = 3.4;
      } else if (!isStop && enWord.length >= 4) {
        priority = 2.4;
      } else if (!isStop) {
        priority = 1.6;
      } else {
        priority = 0.7;
      }
      tokens.push({
        text: enWord,
        hideable: enWord.length >= 2,
        isMath: false,
        priority,
        weight: enWord.length,
      });
    } else if (numTok) {
      tokens.push({
        text: numTok,
        hideable: true,
        isMath: false,
        priority: 3.1,
        weight: numTok.length,
      });
    } else if (wsTok || punctTok) {
      tokens.push({
        text: full,
        hideable: false,
        isMath: false,
        priority: 0,
        weight: 0,
      });
    }
  }
  return tokens;
}

function measureMeaningfulLength(text: string, isMath: boolean): number {
  if (isMath) {
    return text.replace(/^\$\$?|\$\$?$/g, '').trim().length;
  }
  return text.replace(
    /[\s，。、；：！？（）()【】\[\]「」『』“”"'—–·,.!?;:/\\|<>《》\n\r]/g,
    ''
  ).length;
}

/**
 * Splits Chinese / English / mixed KaTeX recitation text into cloze segments
 * `{ id, text, hidden, isMath }[]`:
 * - Strictly protects every `$...$`, `$$...$$`, `\(...\)`, `\[...\]` expression as an atomic token (never sliced!).
 * - Monotonic difficulty: `l1 (~20%) ⊂ l2 (~45%) ⊂ l3 (~75%)`.
 * - Concatenating `segments.map(s => s.text).join('')` always reproduces the exact original `text`.
 */
export function buildClozeSegments(
  text: string,
  level: ClozeLevel
): ClozeSegment[] {
  const safeText = typeof text === 'string' ? text : '';
  if (!safeText) return [];

  const chunks = splitAtomicMathChunks(safeText);
  const tokens: ClozeToken[] = [];

  for (const chunk of chunks) {
    if (chunk.kind === 'math') {
      // Treat math as a single indivisible high-value cloze token with exact meaningful length
      const innerLen = measureMeaningfulLength(chunk.text, true);
      tokens.push({
        text: chunk.text,
        hideable: true,
        isMath: true,
        priority: innerLen >= 6 ? 3.5 : 2.8,
        weight: Math.max(1, innerLen),
      });
    } else {
      tokens.push(...tokenizeProse(chunk.text));
    }
  }

  const hideableIndices: number[] = [];
  let totalMeaningfulWeight = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const w = measureMeaningfulLength(tokens[i].text, tokens[i].isMath);
    tokens[i].weight = w;
    totalMeaningfulWeight += w;
    if (tokens[i].hideable && w > 0) {
      hideableIndices.push(i);
    }
  }

  if (hideableIndices.length === 0 || totalMeaningfulWeight === 0) {
    return [
      {
        id: 'cloze-0',
        text: safeText,
        hidden: false,
        isMath: chunks.length === 1 && chunks[0].kind === 'math',
      },
    ];
  }

  // Deterministic ranking: priority DESC, then spread across sentence using stable hash
  const ranked = [...hideableIndices].sort((idxA, idxB) => {
    const a = tokens[idxA];
    const b = tokens[idxB];
    if (b.priority !== a.priority) return b.priority - a.priority;
    const hA = hashSeedString(`${idxA}:${a.text}`);
    const hB = hashSeedString(`${idxB}:${b.text}`);
    return hA - hB;
  });

  // Compute monotonic hidden index sets so l1 (~20%) ⊂ l2 (~45%) ⊂ l3 (~75%)
  const expandHiddenSet = (
    base: Set<number>,
    targetRatio: number,
    maxOvershootRatio: number,
    requireGrowth: boolean
  ): Set<number> => {
    const chosen = new Set<number>(base);
    let accW = 0;
    chosen.forEach((idx) => {
      accW += tokens[idx].weight;
    });
    const targetW = totalMeaningfulWeight * targetRatio;
    const maxW = totalMeaningfulWeight * maxOvershootRatio;
    const maxCount =
      hideableIndices.length > 1 ? hideableIndices.length - 1 : hideableIndices.length;

    for (const idx of ranked) {
      if (chosen.has(idx)) continue;
      if (chosen.size >= maxCount && targetRatio < 0.72) break;
      const grownEnough = !requireGrowth || chosen.size > base.size;
      if (accW >= targetW && grownEnough && chosen.size >= 1) break;
      const nextW = accW + tokens[idx].weight;
      // Skip oversized atomic tokens (e.g., long display formulas) in lighter levels when other tokens can still fit
      if (nextW > maxW && (chosen.size > base.size || chosen.size >= 1)) {
        continue;
      }
      chosen.add(idx);
      accW = nextW;
    }

    // Guarantee at least one hidden token (or growth when possible)
    if (chosen.size === 0 && ranked.length > 0) {
      chosen.add(ranked[0]);
    } else if (requireGrowth && chosen.size === base.size) {
      const smallestRemaining = ranked
        .filter((idx) => !chosen.has(idx))
        .sort((a, b) => tokens[a].weight - tokens[b].weight)[0];
      if (smallestRemaining !== undefined) {
        chosen.add(smallestRemaining);
      }
    }

    return chosen;
  };

  const l1Set = expandHiddenSet(
    new Set<number>(),
    CLOZE_LEVEL_META.l1.targetRatio,
    0.31,
    false
  );
  const l2Set = expandHiddenSet(
    l1Set,
    CLOZE_LEVEL_META.l2.targetRatio,
    0.58,
    true
  );
  const l3Set = expandHiddenSet(
    l2Set,
    CLOZE_LEVEL_META.l3.targetRatio,
    0.88,
    true
  );

  const activeSet = level === 'l1' ? l1Set : level === 'l2' ? l2Set : l3Set;

  // Build segments: keep hidden tokens and math tokens individual, merge adjacent visible prose
  const segments: ClozeSegment[] = [];
  let visibleBuf = '';
  const flushVisible = () => {
    if (visibleBuf.length > 0) {
      segments.push({
        id: `cloze-${segments.length}`,
        text: visibleBuf,
        hidden: false,
        isMath: false,
      });
      visibleBuf = '';
    }
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const isHidden = activeSet.has(i);
    if (isHidden) {
      flushVisible();
      segments.push({
        id: `cloze-${segments.length}`,
        text: tok.text,
        hidden: true,
        isMath: tok.isMath,
      });
    } else if (tok.isMath) {
      flushVisible();
      segments.push({
        id: `cloze-${segments.length}`,
        text: tok.text,
        hidden: false,
        isMath: true,
      });
    } else {
      visibleBuf += tok.text;
    }
  }
  flushVisible();

  return segments;
}

/**
 * Computes the effective cloze masking ratio (0..1) over meaningful characters (0 NaN).
 */
export function computeClozeMaskRatio(segments: ClozeSegment[]): number {
  if (!Array.isArray(segments) || segments.length === 0) return 0;
  let hiddenChars = 0;
  let totalChars = 0;
  for (const seg of segments) {
    const len = measureMeaningfulLength(seg.text, Boolean(seg.isMath));
    totalChars += len;
    if (seg.hidden) hiddenChars += len;
  }
  if (totalChars <= 0) return 0;
  return Math.max(0, Math.min(1, hiddenChars / totalChars));
}

/**
 * Cleans mixed Chinese/English/LaTeX recitation text for smooth Web Speech playback.
 */
export function cleanTextForClozeSpeech(raw: string): string {
  return (raw || '')
    .replace(/\$\$([\s\S]*?)\$\$/g, ' $1 ')
    .replace(/\$([^$]+)\$/g, ' $1 ')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1 除以 $2')
    .replace(/\\lim/g, '极限')
    .replace(/\\iint/g, '二重积分')
    .replace(/\\int/g, '积分')
    .replace(/\\sum/g, '求和')
    .replace(/\\partial/g, '偏导')
    .replace(/\\to/g, '趋近于')
    .replace(/\\infty/g, '无穷大')
    .replace(/\\neq|\\ne/g, '不等于')
    .replace(/\\le/g, '小于等于')
    .replace(/\\ge/g, '大于等于')
    .replace(/\\sim/g, '等价于')
    .replace(/\\implies/g, '推出')
    .replace(/\\iff/g, '当且仅当')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[{}^_\\|`*#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
