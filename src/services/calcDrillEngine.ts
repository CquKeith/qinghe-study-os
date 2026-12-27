// ============================================================================
// 青禾学律 · QingHe StudyOS — v3.4.0 Math II Daily 10-Min Calculation Drill Engine
// Deterministic Mulberry32 PRNG + Exact Rational Arithmetic + 6 Core Math II Generators
// Strictly enforces KaTeX Rule A ($...$ in prose) & zero raw ** asterisks
// ============================================================================

export type CalcDrillCategory =
  | 'limit'
  | 'derivative'
  | 'integral'
  | 'determinant'
  | 'matrix_inverse'
  | 'eigenvalue';

export interface CalcDrillCategoryMeta {
  id: CalcDrillCategory;
  label: string;
  shortLabel: string;
  nodeId: string;
  chapterLabel: string;
  description: string;
}

export const CALC_DRILL_CATEGORIES: CalcDrillCategoryMeta[] = [
  {
    id: 'limit',
    label: '重要极限与洛必达',
    shortLabel: '极限',
    nodeId: 'node-m2-1',
    chapterLabel: '高数第1章 · 极限',
    description: '等价无穷小、三阶差、1^∞ 型指数与洛必达速算',
  },
  {
    id: 'derivative',
    label: '复合与乘积求导',
    shortLabel: '求导',
    nodeId: 'node-m2-2',
    chapterLabel: '高数第2章 · 导数',
    description: '乘积求导、商求导、对数/根式复合求导定点值',
  },
  {
    id: 'integral',
    label: '定积分与不定积分系数',
    shortLabel: '积分',
    nodeId: 'node-m2-5',
    chapterLabel: '高数第4-5章 · 积分',
    description: '多项式、换元凑微分、三角定积分与分部待定系数',
  },
  {
    id: 'determinant',
    label: '2×2 与 3×3 行列式',
    shortLabel: '行列式',
    nodeId: 'node-m2-10',
    chapterLabel: '线代第1章 · 行列式',
    description: '二阶对角速算与三阶按行展开精确求值',
  },
  {
    id: 'matrix_inverse',
    label: '2×2 矩阵求逆（伴随）',
    shortLabel: '矩阵求逆',
    nodeId: 'node-m2-10',
    chapterLabel: '线代第2章 · 矩阵',
    description: '“主对调、副变号”伴随公式速求逆矩阵元素与迹',
  },
  {
    id: 'eigenvalue',
    label: '2×2 矩阵特征值速算',
    shortLabel: '特征值',
    nodeId: 'node-m2-12',
    chapterLabel: '线代第5章 · 特征值',
    description: '对称/上三角矩阵特征值之和、之积与最大特征值',
  },
];

export const CALC_DRILL_CATEGORY_BY_ID: Record<
  CalcDrillCategory,
  CalcDrillCategoryMeta
> = CALC_DRILL_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CalcDrillCategory, CalcDrillCategoryMeta>
);

// ============================================================================
// 1. Deterministic PRNG (Mulberry32)
// ============================================================================

/**
 * Deterministic 32-bit Mulberry32 pseudo-random generator returning floats in [0, 1).
 */
export function mulberry32(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function randNonZeroInt(rng: () => number, min: number, max: number): number {
  const pool: number[] = [];
  for (let v = min; v <= max; v += 1) {
    if (v !== 0) pool.push(v);
  }
  return pool[Math.floor(rng() * pool.length)];
}

function pickOne<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)];
}

/**
 * Computes a deterministic daily seed (YYYYMMDD) for the "Daily 10-Min Drill".
 */
export function getDailyCalcSeed(date: Date = new Date()): number {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return y * 10000 + m * 100 + d;
}

// ============================================================================
// 2. Exact Rational Arithmetic & Formatting
// ============================================================================

export interface Rational {
  num: number;
  den: number;
}

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const tmp = x % y;
    x = y;
    y = tmp;
  }
  return x || 1;
}

export function makeRational(num: number, den = 1): Rational {
  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
    throw new Error(`Invalid rational: ${num}/${den}`);
  }
  const intNum = Math.round(num);
  const intDen = Math.round(den);
  if (intDen === 0) {
    throw new Error(`Zero denominator in rational: ${num}/${den}`);
  }
  if (intNum === 0) {
    return { num: 0, den: 1 };
  }
  const sign = intDen < 0 ? -1 : 1;
  const absN = Math.abs(intNum);
  const absD = Math.abs(intDen);
  const g = gcd(absN, absD);
  return {
    num: (intNum < 0 ? -sign : sign) * (absN / g),
    den: absD / g,
  };
}

export function addRat(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den + b.num * a.den, a.den * b.den);
}

export function subRat(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.den - b.num * a.den, a.den * b.den);
}

export function mulRat(a: Rational, b: Rational): Rational {
  return makeRational(a.num * b.num, a.den * b.den);
}

export function divRat(a: Rational, b: Rational): Rational {
  if (b.num === 0) throw new Error('Division by zero rational');
  return makeRational(a.num * b.den, a.den * b.num);
}

export function rationalsEqual(a: Rational, b: Rational): boolean {
  return a.num * b.den === b.num * a.den;
}

export function rationalToNumber(r: Rational): number {
  return r.num / r.den;
}

export function rationalToCanonical(r: Rational): string {
  const norm = makeRational(r.num, r.den);
  return norm.den === 1 ? `${norm.num}` : `${norm.num}/${norm.den}`;
}

/** Pure raw LaTeX representation (no outer $ delimiters) */
export function rationalToLatex(r: Rational): string {
  const norm = makeRational(r.num, r.den);
  if (norm.den === 1) return `${norm.num}`;
  return norm.num < 0
    ? `-\\frac{${Math.abs(norm.num)}}{${norm.den}}`
    : `\\frac{${norm.num}}{${norm.den}}`;
}

// ============================================================================
// 3. LaTeX Polynomial & Linear Expression Formatters (Zero Ugly "+ -" / "1x")
// ============================================================================

function fmtCoeffVar(
  coeff: number,
  variable: string,
  isFirst: boolean
): string {
  if (coeff === 0) return '';
  const absC = Math.abs(coeff);
  const coeffStr = absC === 1 ? '' : `${absC}`;
  if (isFirst) {
    return coeff < 0 ? `-${coeffStr}${variable}` : `${coeffStr}${variable}`;
  }
  return coeff < 0 ? ` - ${coeffStr}${variable}` : ` + ${coeffStr}${variable}`;
}

function fmtConstTerm(c: number, isFirst: boolean): string {
  if (c === 0) return isFirst ? '0' : '';
  if (isFirst) return `${c}`;
  return c < 0 ? ` - ${Math.abs(c)}` : ` + ${c}`;
}

function fmtLinearExpr(a: number, b: number, variable = 'x'): string {
  let out = '';
  let hasFirst = false;
  if (a !== 0) {
    out += fmtCoeffVar(a, variable, true);
    hasFirst = true;
  }
  if (b !== 0 || !hasFirst) {
    out += fmtConstTerm(b, !hasFirst);
  }
  return out;
}

function fmtQuadExpr(a: number, b: number, c: number, variable = 'x'): string {
  let out = '';
  let hasFirst = false;
  if (a !== 0) {
    out += fmtCoeffVar(a, `${variable}^2`, true);
    hasFirst = true;
  }
  if (b !== 0) {
    out += fmtCoeffVar(b, variable, !hasFirst);
    hasFirst = true;
  }
  if (c !== 0 || !hasFirst) {
    out += fmtConstTerm(c, !hasFirst);
  }
  return out;
}

function fmtScaledVar(coeff: number, variable = 'x'): string {
  if (coeff === 1) return variable;
  if (coeff === -1) return `-${variable}`;
  return `${coeff}${variable}`;
}

function fmtFactorLinear(root: number, variable = 'x'): string {
  if (root === 0) return variable;
  return root > 0 ? `(${variable} - ${root})` : `(${variable} + ${Math.abs(root)})`;
}

// ============================================================================
// 4. Question Contract & Verification Metadata
// ============================================================================

export type CalcDrillMeta =
  | {
      kind: 'limit_trig_ratio';
      fnNum: 'sin' | 'tan' | 'ln1p';
      fnDen: 'x' | 'sin' | 'tan';
      a: number;
      b: number;
    }
  | {
      kind: 'limit_one_minus_cos';
      a: number;
      b: number;
    }
  | {
      kind: 'limit_exp_second_order';
      variant: 'exp' | 'ln';
      a: number;
      b: number;
    }
  | {
      kind: 'limit_cubic_diff';
      variant: 'x_minus_sin' | 'tan_minus_sin';
      a: number;
      b: number;
    }
  | {
      kind: 'limit_one_inf';
      a: number;
      b: number;
      c: number;
    }
  | {
      kind: 'limit_poly_lhopital';
      p: number;
      q: number;
      r: number;
      d: number;
    }
  | {
      kind: 'deriv_poly_exp';
      a: number;
      b: number;
      c: number;
      m: number;
      x0: number;
    }
  | {
      kind: 'deriv_comp_ln';
      a: number;
      p: number;
      q: number;
      r: number;
      x0: number;
    }
  | {
      kind: 'deriv_quotient';
      a: number;
      b: number;
      p: number;
      c: number;
      d: number;
      x0: number;
    }
  | {
      kind: 'deriv_sqrt_comp';
      a: number;
      b: number;
      s: number;
      x0: number;
    }
  | {
      kind: 'int_poly_def';
      a: number;
      b: number;
      c: number;
      lower: number;
      upper: number;
    }
  | {
      kind: 'int_ln_subst';
      a: number;
      b: number;
      c: number;
    }
  | {
      kind: 'int_trig_def';
      a: number;
      b: number;
      n: number;
    }
  | {
      kind: 'int_parts_exp_coeff';
      a: number;
      b: number;
      m: number;
      askTarget: 'A' | 'B';
    }
  | {
      kind: 'int_subst_power_coeff';
      a: number;
      p: number;
      q: number;
      n: number;
    }
  | {
      kind: 'det_2x2';
      matrix: [[number, number], [number, number]];
    }
  | {
      kind: 'det_3x3';
      matrix: [
        [number, number, number],
        [number, number, number],
        [number, number, number],
      ];
    }
  | {
      kind: 'matrix_inverse_2x2';
      matrix: [[number, number], [number, number]];
      target: '11' | '12' | '21' | '22' | 'trace';
    }
  | {
      kind: 'eigen_2x2';
      family: 'symmetric' | 'upper_triangular';
      matrix: [[number, number], [number, number]];
      eigenvalues: [number, number];
      target: 'sum' | 'prod' | 'max';
    };

export interface CalcDrillQuestion {
  id: string;
  seed: number;
  category: CalcDrillCategory;
  categoryLabel: string;
  nodeId: string;
  difficulty: 2 | 3 | 4;
  /** Mixed prose with inline/display KaTeX (Rule A, zero **) */
  promptLatex: string;
  /** Exact rational answer */
  answerRational: Rational;
  /** Canonical string form, e.g. "-3/4" or "5" */
  answerCanonical: string;
  /** Pure raw LaTeX answer (Rule B: NO outer $) */
  answerLatex: string;
  /** Numeric decimal value */
  answerValue: number;
  /** Step-by-step KaTeX solution lines (Rule A, zero **) */
  explanationSteps: string[];
  /** Concise exam pitfall / speed-calc tip (Rule A, zero **) */
  mistakeTip: string;
  /** Structured metadata for independent mathematical verification */
  meta: CalcDrillMeta;
}

// ============================================================================
// 5. Six Exact Parameterized Question Generators
// ============================================================================

function generateLimitQuestion(
  rng: () => number,
  seed: number
): CalcDrillQuestion {
  const cat = CALC_DRILL_CATEGORY_BY_ID.limit;
  const variant = randInt(rng, 0, 5);

  if (variant === 0) {
    const fnNum = pickOne(rng, ['sin', 'tan', 'ln1p'] as const);
    const fnDen = pickOne(rng, ['x', 'sin', 'tan'] as const);
    const a = randNonZeroInt(rng, -8, 8);
    const b = randInt(rng, 1, 9);
    const ans = makeRational(a, b);
    const axStr = fmtScaledVar(a);
    const bxStr = fmtScaledVar(b);
    const numLatex =
      fnNum === 'sin'
        ? `\\sin(${axStr})`
        : fnNum === 'tan'
          ? `\\tan(${axStr})`
          : `\\ln(1 ${a > 0 ? `+ ${fmtScaledVar(a)}` : `- ${fmtScaledVar(-a)}`})`;
    const denLatex =
      fnDen === 'x'
        ? bxStr
        : fnDen === 'sin'
          ? `\\sin(${bxStr})`
          : `\\tan(${bxStr})`;
    return {
      id: `calc-limit-${seed}`,
      seed,
      category: 'limit',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 2,
      promptLatex: `计算极限：$$\\lim_{x \\to 0} \\frac{${numLatex}}{${denLatex}}$$`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 判别类型：当 $x \\to 0$ 时分子与分母均趋于 $0$，属于 $\\frac{0}{0}$ 型未定式。`,
        `② 等价无穷小替换：当 $x \\to 0$ 时，分子 $${numLatex} \\sim ${axStr}$，分母 $${denLatex} \\sim ${bxStr}$。`,
        `③ 化简求值：原式 $= \\lim_{x \\to 0} \\frac{${axStr}}{${bxStr}} = ${rationalToLatex(ans)}$。`,
      ],
      mistakeTip:
        '乘除因子可直接等价替换，但务必看清负号与系数的约分，避免分子分母系数颠倒。',
      meta: { kind: 'limit_trig_ratio', fnNum, fnDen, a, b },
    };
  }

  if (variant === 1) {
    const a = randInt(rng, 1, 7);
    const b = randInt(rng, 1, 9);
    const ans = makeRational(a * a, 2 * b);
    const axStr = fmtScaledVar(a);
    const bx2Str = b === 1 ? 'x^2' : `${b}x^2`;
    return {
      id: `calc-limit-${seed}`,
      seed,
      category: 'limit',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 2,
      promptLatex: `计算极限：$$\\lim_{x \\to 0} \\frac{1 - \\cos(${axStr})}{${bx2Str}}$$`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 判别类型：当 $x \\to 0$ 时为 $\\frac{0}{0}$ 型未定式。`,
        `② 利用二阶等价无穷小 $1 - \\cos u \\sim \\frac{1}{2}u^2$，令 $u = ${axStr}$，得 $1 - \\cos(${axStr}) \\sim \\frac{1}{2}(${axStr})^2 = \\frac{${a * a}}{2}x^2$。`,
        `③ 代入约去 $x^2$：原式 $= \\frac{${a * a}}{2 \\times ${b}} = ${rationalToLatex(ans)}$。`,
      ],
      mistakeTip:
        '牢记 $1 - \\cos(ax) \\sim \\frac{1}{2}a^2 x^2$，最常见失误是忘记对系数 $a$ 平方或漏掉分母的 $2$。',
      meta: { kind: 'limit_one_minus_cos', a, b },
    };
  }

  if (variant === 2) {
    const subVariant = pickOne(rng, ['exp', 'ln'] as const);
    const a = randNonZeroInt(rng, -6, 6);
    const b = randInt(rng, 1, 8);
    const axStr = fmtScaledVar(a);
    const bx2Str = b === 1 ? 'x^2' : `${b}x^2`;

    if (subVariant === 'exp') {
      const ans = makeRational(a * a, 2 * b);
      const minusAx = a > 0 ? `- ${fmtScaledVar(a)}` : `+ ${fmtScaledVar(-a)}`;
      return {
        id: `calc-limit-${seed}`,
        seed,
        category: 'limit',
        categoryLabel: cat.label,
        nodeId: cat.nodeId,
        difficulty: 3,
        promptLatex: `计算极限：$$\\lim_{x \\to 0} \\frac{e^{${axStr}} - 1 ${minusAx}}{${bx2Str}}$$`,
        answerRational: ans,
        answerCanonical: rationalToCanonical(ans),
        answerLatex: rationalToLatex(ans),
        answerValue: rationalToNumber(ans),
        explanationSteps: [
          `① 判别类型：当 $x \\to 0$ 时分子分母均趋于 $0$，且分子为加减相消结构，须泰勒展开至 $x^2$ 项（或连续洛必达）。`,
          `② 泰勒展开：$e^{${axStr}} = 1 ${a > 0 ? `+ ${fmtScaledVar(a)}` : `- ${fmtScaledVar(-a)}`} + \\frac{${a * a}}{2}x^2 + o(x^2)$，故分子 $\\sim \\frac{${a * a}}{2}x^2$。`,
          `③ 约去 $x^2$ 得结果：$\\frac{${a * a}}{2 \\times ${b}} = ${rationalToLatex(ans)}$。`,
        ],
        mistakeTip:
          '加减项中严禁直接用 $e^{ax}-1 \\sim ax$ 导致主部相消误判为 $0$，必须展开到首个非零项。',
        meta: { kind: 'limit_exp_second_order', variant: 'exp', a, b },
      };
    }

    const ans = makeRational(-(a * a), 2 * b);
    const plusAx = a > 0 ? `+ ${fmtScaledVar(a)}` : `- ${fmtScaledVar(-a)}`;
    const minusAx = a > 0 ? `- ${fmtScaledVar(a)}` : `+ ${fmtScaledVar(-a)}`;
    return {
      id: `calc-limit-${seed}`,
      seed,
      category: 'limit',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 3,
      promptLatex: `计算极限：$$\\lim_{x \\to 0} \\frac{\\ln(1 ${plusAx}) ${minusAx}}{${bx2Str}}$$`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 判别类型：当 $x \\to 0$ 时为 $\\frac{0}{0}$ 型未定式，分子一次项相消，展开至二阶项。`,
        `② 泰勒展开：$\\ln(1 + u) = u - \\frac{u^2}{2} + o(u^2)$，令 $u = ${axStr}$ 得分子 $\\sim -\\frac{${a * a}}{2}x^2$。`,
        `③ 化简求值：原式 $= -\\frac{${a * a}}{2 \\times ${b}} = ${rationalToLatex(ans)}$。`,
      ],
      mistakeTip:
        '牢记 $\\ln(1+u) - u \\sim -\\frac{1}{2}u^2$ 带有负号，且 $(-a)^2 = a^2 > 0$，最终结果恒为负值。',
      meta: { kind: 'limit_exp_second_order', variant: 'ln', a, b },
    };
  }

  if (variant === 3) {
    const subVariant = pickOne(rng, ['x_minus_sin', 'tan_minus_sin'] as const);
    const a = randInt(rng, 1, 4);
    const b = randInt(rng, 1, 8);
    const axStr = fmtScaledVar(a);
    const bx3Str = b === 1 ? 'x^3' : `${b}x^3`;

    if (subVariant === 'x_minus_sin') {
      const ans = makeRational(a * a * a, 6 * b);
      return {
        id: `calc-limit-${seed}`,
        seed,
        category: 'limit',
        categoryLabel: cat.label,
        nodeId: cat.nodeId,
        difficulty: 3,
        promptLatex: `计算极限：$$\\lim_{x \\to 0} \\frac{${axStr} - \\sin(${axStr})}{${bx3Str}}$$`,
        answerRational: ans,
        answerCanonical: rationalToCanonical(ans),
        answerLatex: rationalToLatex(ans),
        answerValue: rationalToNumber(ans),
        explanationSteps: [
          `① 识别三阶差等价无穷小：$u - \\sin u \\sim \\frac{1}{6}u^3\\;(u \\to 0)$。`,
          `② 令 $u = ${axStr}$，得 $${axStr} - \\sin(${axStr}) \\sim \\frac{1}{6}(${axStr})^3 = \\frac{${a * a * a}}{6}x^3$。`,
          `③ 与分母 $${bx3Str}$ 相比得：$\\frac{${a * a * a}}{6 \\times ${b}} = ${rationalToLatex(ans)}$。`,
        ],
        mistakeTip:
          '高频三阶差速记：$u - \\sin u \\sim \\frac{1}{6}u^3$，务必把内层系数 $a$ 立方（$a^3$）。',
        meta: { kind: 'limit_cubic_diff', variant: 'x_minus_sin', a, b },
      };
    }

    const ans = makeRational(a * a * a, 2 * b);
    return {
      id: `calc-limit-${seed}`,
      seed,
      category: 'limit',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 3,
      promptLatex: `计算极限：$$\\lim_{x \\to 0} \\frac{\\tan(${axStr}) - \\sin(${axStr})}{${bx3Str}}$$`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 识别三阶差等价无穷小：$\\tan u - \\sin u = \\frac{\\sin u(1 - \\cos u)}{\\cos u} \\sim \\frac{1}{2}u^3\\;(u \\to 0)$。`,
        `② 代入 $u = ${axStr}$，得分子 $\\sim \\frac{1}{2}(${axStr})^3 = \\frac{${a * a * a}}{2}x^3$。`,
        `③ 化简求值：原式 $= \\frac{${a * a * a}}{2 \\times ${b}} = ${rationalToLatex(ans)}$。`,
      ],
      mistakeTip:
        '区分三阶差系数：$\\tan u - \\sin u \\sim \\frac{1}{2}u^3$、$\\tan u - u \\sim \\frac{1}{3}u^3$、$u - \\sin u \\sim \\frac{1}{6}u^3$。',
      meta: { kind: 'limit_cubic_diff', variant: 'tan_minus_sin', a, b },
    };
  }

  if (variant === 4) {
    const a = randNonZeroInt(rng, -7, 7);
    const b = randInt(rng, 1, 6);
    const c = randNonZeroInt(rng, -6, 6);
    const ans = makeRational(a * c, b);
    const fracRat = makeRational(a, b);
    const innerTerm =
      fracRat.num > 0
        ? `1 + ${fracRat.den === 1 ? fmtScaledVar(fracRat.num) : `\\frac{${fracRat.num}}{${fracRat.den}}x`}`
        : `1 - ${fracRat.den === 1 ? fmtScaledVar(-fracRat.num) : `\\frac{${Math.abs(fracRat.num)}}{${fracRat.den}}x`}`;
    const expLatex = c === 1 ? '\\frac{1}{x}' : c === -1 ? '-\\frac{1}{x}' : `\\frac{${c}}{x}`;
    return {
      id: `calc-limit-${seed}`,
      seed,
      category: 'limit',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 3,
      promptLatex: `已知 $1^\\infty$ 型重要极限满足：$$\\lim_{x \\to 0} \\left(${innerTerm}\\right)^{${expLatex}} = e^k$$ 求常数 $k$ 的值。`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 识别 $1^\\infty$ 型未定式：底数 $u(x) = ${innerTerm} \\to 1$，指数 $v(x) = ${expLatex} \\to \\infty$。`,
        `② 套用三步公式 $k = \\lim_{x \\to 0} v(x)[u(x) - 1] = \\lim_{x \\to 0} \\left(${expLatex}\\right)\\cdot\\left(${rationalToLatex(fracRat)}x\\right)$。`,
        `③ 约去 $x$ 得：$k = ${c} \\times \\left(${rationalToLatex(fracRat)}\\right) = ${rationalToLatex(ans)}$。`,
      ],
      mistakeTip:
        '解 $1^\\infty$ 型务必先算 $v(x)[u(x)-1]$ 的极限 $k$，再看题目问的是最终极限 $e^k$ 还是指数常数 $k$。',
      meta: { kind: 'limit_one_inf', a, b, c },
    };
  }

  // variant === 5: 0/0 polynomial L'Hopital at x -> r
  const p = randNonZeroInt(rng, -5, 5);
  const q = randInt(rng, -7, 7);
  const r = randNonZeroInt(rng, -3, 3);
  const d = randInt(rng, 1, 6);
  const s = -(p * r * r + q * r);
  const ans = makeRational(2 * p * r + q, d);
  const numStr = fmtQuadExpr(p, q, s);
  const denStr = d === 1 ? fmtFactorLinear(r) : `${d}${fmtFactorLinear(r)}`;
  return {
    id: `calc-limit-${seed}`,
    seed,
    category: 'limit',
    categoryLabel: cat.label,
    nodeId: cat.nodeId,
    difficulty: 2,
    promptLatex: `利用洛必达法则或因式分解计算极限：$$\\lim_{x \\to ${r}} \\frac{${numStr}}{${denStr}}$$`,
    answerRational: ans,
    answerCanonical: rationalToCanonical(ans),
    answerLatex: rationalToLatex(ans),
    answerValue: rationalToNumber(ans),
    explanationSteps: [
      `① 代入 $x = ${r}$ 验证：分子 $${p}\\cdot(${r})^2 ${q >= 0 ? `+ ${q}` : `- ${Math.abs(q)}`}\\cdot(${r}) ${s >= 0 ? `+ ${s}` : `- ${Math.abs(s)}`} = 0$，分母为 $0$，属 $\\frac{0}{0}$ 型。`,
      `② 上下同时对 $x$ 求导（洛必达法则）：$\\lim_{x \\to ${r}} \\frac{${fmtLinearExpr(2 * p, q)}}{${d}}$。`,
      `③ 代入 $x = ${r}$ 得：$\\frac{${2 * p * r + q}}{${d}} = ${rationalToLatex(ans)}$。`,
    ],
    mistakeTip:
      '使用洛必达法则前必须先确认 $\\frac{0}{0}$ 或 $\\frac{\\infty}{\\infty}$ 前提；代入负数 $x = r$ 时谨防符号出错。',
    meta: { kind: 'limit_poly_lhopital', p, q, r, d },
  };
}

function generateDerivativeQuestion(
  rng: () => number,
  seed: number
): CalcDrillQuestion {
  const cat = CALC_DRILL_CATEGORY_BY_ID.derivative;
  const variant = randInt(rng, 0, 3);

  if (variant === 0) {
    // f(x) = (a x^2 + b x + c) e^{m x}, find f'(0)
    const a = randNonZeroInt(rng, -5, 5);
    const b = randNonZeroInt(rng, -7, 7);
    const c = randNonZeroInt(rng, -6, 6);
    const m = randNonZeroInt(rng, -4, 4);
    const ans = makeRational(b + m * c, 1);
    const polyStr = fmtQuadExpr(a, b, c);
    const expStr = fmtScaledVar(m);
    return {
      id: `calc-deriv-${seed}`,
      seed,
      category: 'derivative',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 2,
      promptLatex: `设函数 $f(x) = (${polyStr})e^{${expStr}}$，求导数值 $f'(0)$。`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 应用乘积求导与复合求导法则：$f'(x) = (${fmtLinearExpr(2 * a, b)})e^{${expStr}} + (${polyStr})\\cdot(${m})e^{${expStr}}$。`,
        `② 将 $x = 0$ 代入（利用 $e^0 = 1$）：$f'(0) = ${b} + (${c})\\times(${m})$。`,
        `③ 合并得最终结果：$f'(0) = ${b + m * c}$。`,
      ],
      mistakeTip:
        '对 $e^{mx}$ 复合求导切忌漏乘内层导数 $m$；在 $x=0$ 求导数值时可直接先写导函数框架再代值以提速。',
      meta: { kind: 'deriv_poly_exp', a, b, c, m, x0: 0 },
    };
  }

  if (variant === 1) {
    // f(x) = a * ln(p x^2 + q x + r), evaluate at x0 in {0, 1}
    const a = randNonZeroInt(rng, -6, 6);
    const p = randInt(rng, 1, 4);
    const q = randNonZeroInt(rng, -3, 5);
    const x0 = pickOne(rng, [0, 1] as const);
    // Guarantee p*x0^2 + q*x0 + r >= 1
    const minR = Math.max(1, 1 - (p * x0 * x0 + q * x0));
    const r = randInt(rng, minR, minR + 4);
    const denom = p * x0 * x0 + q * x0 + r;
    const numer = a * (2 * p * x0 + q);
    const ans = makeRational(numer, denom);
    const innerStr = fmtQuadExpr(p, q, r);
    const prefix = a === 1 ? '' : a === -1 ? '-' : `${a}`;
    return {
      id: `calc-deriv-${seed}`,
      seed,
      category: 'derivative',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 3,
      promptLatex: `设函数 $f(x) = ${prefix}\\ln(${innerStr})$，求导数值 $f'(${x0})$。`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 对数复合求导公式：$[\\ln u(x)]' = \\frac{u'(x)}{u(x)}$，其中 $u(x) = ${innerStr}$，$u'(x) = ${fmtLinearExpr(2 * p, q)}$。`,
        `② 代入 $x = ${x0}$：$u(${x0}) = ${denom}$，$u'(${x0}) = ${2 * p * x0 + q}$。`,
        `③ 计算导数值：$f'(${x0}) = ${a} \\times \\frac{${2 * p * x0 + q}}{${denom}} = ${rationalToLatex(ans)}$。`,
      ],
      mistakeTip:
        '复合对数求导务必写全 $\\frac{u\'(x)}{u(x)}$，切勿漏乘外层常数系数 $a$ 或内层 $x^2$ 项的导数系数 $2p$。',
      meta: { kind: 'deriv_comp_ln', a, p, q, r, x0 },
    };
  }

  if (variant === 2) {
    // Quotient rule: f(x) = (a x^2 + b x + p) / (c x + d) at x0 in {0, 1}
    const a = randInt(rng, -3, 3);
    const b = randNonZeroInt(rng, -5, 5);
    const p = randInt(rng, -5, 5);
    const c = randNonZeroInt(rng, -4, 4);
    const x0 = pickOne(rng, [0, 1] as const);
    let d = randNonZeroInt(rng, -5, 5);
    while (c * x0 + d === 0) {
      d = randNonZeroInt(rng, -5, 5);
    }
    const uVal = a * x0 * x0 + b * x0 + p;
    const uPrime = 2 * a * x0 + b;
    const vVal = c * x0 + d;
    const numer = uPrime * vVal - uVal * c;
    const denom = vVal * vVal;
    const ans = makeRational(numer, denom);
    const numStr = fmtQuadExpr(a, b, p);
    const denStr = fmtLinearExpr(c, d);
    return {
      id: `calc-deriv-${seed}`,
      seed,
      category: 'derivative',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 3,
      promptLatex: `设函数 $f(x) = \\frac{${numStr}}{${denStr}}$，求导数值 $f'(${x0})$。`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 商的求导法则：$\\left(\\frac{u}{v}\\right)' = \\frac{u'v - uv'}{v^2}$，记 $u(x) = ${numStr}$，$v(x) = ${denStr}$。`,
        `② 在 $x = ${x0}$ 处分别算值：$u(${x0}) = ${uVal},\\; u'(${x0}) = ${uPrime},\\; v(${x0}) = ${vVal},\\; v'(${x0}) = ${c}$。`,
        `③ 代入公式：$f'(${x0}) = \\frac{(${uPrime})(${vVal}) - (${uVal})(${c})}{(${vVal})^2} = \\frac{${numer}}{${denom}} = ${rationalToLatex(ans)}$。`,
      ],
      mistakeTip:
        '商求导分子是“上导下不导 减 上不导下导”，切勿把减号写成加号，也别忘记分母要平方。',
      meta: { kind: 'deriv_quotient', a, b, p, c, d, x0 },
    };
  }

  // variant === 3: f(x) = sqrt(a x + b) at x0 with a*x0 + b = s^2
  const s = randInt(rng, 1, 4);
  const a = randNonZeroInt(rng, -7, 7);
  const x0 = randInt(rng, 0, 2);
  const b = s * s - a * x0;
  const ans = makeRational(a, 2 * s);
  const innerStr = fmtLinearExpr(a, b);
  return {
    id: `calc-deriv-${seed}`,
    seed,
    category: 'derivative',
    categoryLabel: cat.label,
    nodeId: cat.nodeId,
    difficulty: 2,
    promptLatex: `设函数 $f(x) = \\sqrt{${innerStr}}$，求导数值 $f'(${x0})$。`,
    answerRational: ans,
    answerCanonical: rationalToCanonical(ans),
    answerLatex: rationalToLatex(ans),
    answerValue: rationalToNumber(ans),
    explanationSteps: [
      `① 根式复合求导：$(\\sqrt{u})' = \\frac{u'}{2\\sqrt{u}}$，得 $f'(x) = \\frac{${a}}{2\\sqrt{${innerStr}}}$。`,
      `② 代入 $x = ${x0}$：根号内 $${a}\\times ${x0} ${b >= 0 ? `+ ${b}` : `- ${Math.abs(b)}`} = ${s * s}$，故 $\\sqrt{${s * s}} = ${s}$。`,
      `③ 化简得：$f'(${x0}) = \\frac{${a}}{2 \\times ${s}} = ${rationalToLatex(ans)}$。`,
    ],
    mistakeTip:
      '对 $\\sqrt{u(x)}$ 求导要记住分母上的因子 $2$，并乘以内层导数 $u\'(x)$。',
    meta: { kind: 'deriv_sqrt_comp', a, b, s, x0 },
  };
}

function generateIntegralQuestion(
  rng: () => number,
  seed: number
): CalcDrillQuestion {
  const cat = CALC_DRILL_CATEGORY_BY_ID.integral;
  const variant = randInt(rng, 0, 4);

  if (variant === 0) {
    // Polynomial definite integral
    const lower = randInt(rng, -2, 1);
    const upper = randInt(rng, lower + 1, lower + 3);
    const a = randNonZeroInt(rng, -6, 6);
    const b = randInt(rng, -6, 6);
    const c = randInt(rng, -6, 6);
    const t1 = makeRational(a * (upper ** 3 - lower ** 3), 3);
    const t2 = makeRational(b * (upper ** 2 - lower ** 2), 2);
    const t3 = makeRational(c * (upper - lower), 1);
    const ans = addRat(addRat(t1, t2), t3);
    const exprStr = fmtQuadExpr(a, b, c);
    return {
      id: `calc-int-${seed}`,
      seed,
      category: 'integral',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 2,
      promptLatex: `计算定积分：$$\\int_{${lower}}^{${upper}} (${exprStr})\\,dx$$`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 求原函数：$F(x) = \\frac{${a}}{3}x^3 + \\frac{${b}}{2}x^2 ${c >= 0 ? `+ ${c}x` : `- ${Math.abs(c)}x`}$。`,
        `② 应用牛顿-莱布尼茨公式 $F(${upper}) - F(${lower})$：各项差值分别为 $${rationalToLatex(t1)}$、$${rationalToLatex(t2)}$、$${rationalToLatex(t3)}$。`,
        `③ 通分合并得：$${rationalToLatex(ans)}$。`,
      ],
      mistakeTip:
        '上下限含负数时建议逐项算 $U^k - L^k$ 再乘系数，比整段代入更不易出现负号翻车。',
      meta: { kind: 'int_poly_def', a, b, c, lower, upper },
    };
  }

  if (variant === 1) {
    // int_1^e (a (ln x)^2 + b ln x + c) / x dx = a/3 + b/2 + c
    const a = randInt(rng, -6, 6);
    const b = randNonZeroInt(rng, -6, 6);
    const c = randInt(rng, -5, 5);
    const t1 = makeRational(a, 3);
    const t2 = makeRational(b, 2);
    const t3 = makeRational(c, 1);
    const ans = addRat(addRat(t1, t2), t3);
    const numStr = fmtQuadExpr(a, b, c, '\\ln x');
    return {
      id: `calc-int-${seed}`,
      seed,
      category: 'integral',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 3,
      promptLatex: `计算定积分：$$\\int_{1}^{e} \\frac{${numStr}}{x}\\,dx$$`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 凑微分换元：令 $u = \\ln x$，则 $du = \\frac{1}{x}\\,dx$，积分上下限由 $x \\in [1, e]$ 变为 $u \\in [0, 1]$。`,
        `② 化为多项式定积分：$\\int_0^1 (${fmtQuadExpr(a, b, c, 'u')})\\,du = ${rationalToLatex(t1)} + (${rationalToLatex(t2)}) + (${c})$。`,
        `③ 通分合并得：$${rationalToLatex(ans)}$。`,
      ],
      mistakeTip:
        '定积分换元切记同步变换上下限：$x=1 \\Rightarrow u=\\ln 1 = 0$，$x=e \\Rightarrow u=\\ln e = 1$。',
      meta: { kind: 'int_ln_subst', a, b, c },
    };
  }

  if (variant === 2) {
    // int_0^{pi/2} (a sin^n x cos x + b sin x) dx = a/(n+1) + b
    const a = randNonZeroInt(rng, -8, 8);
    const b = randInt(rng, -6, 6);
    const n = randInt(rng, 1, 3);
    const t1 = makeRational(a, n + 1);
    const t2 = makeRational(b, 1);
    const ans = addRat(t1, t2);
    const sinPow = n === 1 ? '\\sin x' : `\\sin^{${n}} x`;
    const firstTerm =
      a === 1
        ? `${sinPow}\\cos x`
        : a === -1
          ? `-${sinPow}\\cos x`
          : `${a}${sinPow}\\cos x`;
    const secondTerm =
      b === 0
        ? ''
        : b === 1
          ? ' + \\sin x'
          : b === -1
            ? ' - \\sin x'
            : b > 0
              ? ` + ${b}\\sin x`
              : ` - ${Math.abs(b)}\\sin x`;
    return {
      id: `calc-int-${seed}`,
      seed,
      category: 'integral',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 3,
      promptLatex: `计算定积分：$$\\int_{0}^{\\frac{\\pi}{2}} \\left(${firstTerm}${secondTerm}\\right)\\,dx$$`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 对首项凑微分：$\\cos x\\,dx = d(\\sin x)$，令 $u = \\sin x \\in [0, 1]$，得 $\\int_0^1 ${a}u^{${n}}\\,du = ${rationalToLatex(t1)}$。`,
        `② 第二项利用 $\\int_0^{\\frac{\\pi}{2}} \\sin x\\,dx = [-\\cos x]_0^{\\frac{\\pi}{2}} = 1$，贡献 $${b}$。`,
        `③ 两项相加得：$${rationalToLatex(t1)} + (${b}) = ${rationalToLatex(ans)}$。`,
      ],
      mistakeTip:
        '牢记 $\\int_0^{\\pi/2} \\sin^n x\\cos x\\,dx = \\frac{1}{n+1}$ 与 $\\int_0^{\\pi/2} \\sin x\\,dx = 1$，考场可一秒口算。',
      meta: { kind: 'int_trig_def', a, b, n },
    };
  }

  if (variant === 3) {
    // Integration by parts: int (a x + b) e^{m x} dx = (A x + B) e^{m x} + C
    const a = randNonZeroInt(rng, -6, 6);
    const b = randInt(rng, -6, 6);
    const m = randNonZeroInt(rng, -4, 4);
    const askTarget = pickOne(rng, ['A', 'B'] as const);
    const ratA = makeRational(a, m);
    const ratB = makeRational(m * b - a, m * m);
    const ans = askTarget === 'A' ? ratA : ratB;
    const linStr = fmtLinearExpr(a, b);
    const expStr = fmtScaledVar(m);
    return {
      id: `calc-int-${seed}`,
      seed,
      category: 'integral',
      categoryLabel: cat.label,
      nodeId: 'node-m2-4',
      difficulty: 3,
      promptLatex: `已知不定积分满足：$$\\int (${linStr})e^{${expStr}}\\,dx = (Ax + B)e^{${expStr}} + C$$ 求待定常数 $${askTarget}$ 的值。`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 对右端求导对比系数：$[(Ax + B)e^{${expStr}}]' = (${m}Ax + A + ${m}B)e^{${expStr}}$。`,
        `② 对比 $x$ 一次项与常数项：$${m}A = ${a} \\Rightarrow A = ${rationalToLatex(ratA)}$；$A + ${m}B = ${b} \\Rightarrow B = \\frac{${b} - (${rationalToLatex(ratA)})}{${m}} = ${rationalToLatex(ratB)}$。`,
        `③ 故所求待定常数 $${askTarget} = ${rationalToLatex(ans)}$。`,
      ],
      mistakeTip:
        '求不定积分系数最稳妥的提速法是“右端直接求导比系数”，或用表格分部法并顺手求导回验。',
      meta: { kind: 'int_parts_exp_coeff', a, b, m, askTarget },
    };
  }

  // variant === 4: int a x (p x^2 + q)^n dx = k (p x^2 + q)^{n+1} + C
  const a = randNonZeroInt(rng, -9, 9);
  const p = randNonZeroInt(rng, -4, 4);
  const q = randNonZeroInt(rng, -5, 5);
  const n = randInt(rng, 2, 5);
  const ans = makeRational(a, 2 * p * (n + 1));
  const innerStr = fmtQuadExpr(p, 0, q);
  const axStr = fmtScaledVar(a);
  return {
    id: `calc-int-${seed}`,
    seed,
    category: 'integral',
    categoryLabel: cat.label,
    nodeId: 'node-m2-4',
    difficulty: 2,
    promptLatex: `已知不定积分满足：$$\\int ${axStr}(${innerStr})^{${n}}\\,dx = k(${innerStr})^{${n + 1}} + C$$ 求常数 $k$ 的值。`,
    answerRational: ans,
    answerCanonical: rationalToCanonical(ans),
    answerLatex: rationalToLatex(ans),
    answerValue: rationalToNumber(ans),
    explanationSteps: [
      `① 凑微分：令 $u = ${innerStr}$，则 $du = ${2 * p}x\\,dx \\Rightarrow x\\,dx = \\frac{1}{${2 * p}}\\,du$。`,
      `② 积分得：$\\frac{${a}}{${2 * p}} \\int u^{${n}}\\,du = \\frac{${a}}{${2 * p}\\cdot ${n + 1}} u^{${n + 1}} + C$。`,
      `③ 化简系数：$k = \\frac{${a}}{${2 * p * (n + 1)}} = ${rationalToLatex(ans)}$。`,
    ],
    mistakeTip:
      '凑微分 $d(px^2 + q) = 2px\\,dx$ 切勿漏除因子 $2p$，最后再除以升幂后的新指数 $n+1$。',
    meta: { kind: 'int_subst_power_coeff', a, p, q, n },
  };
}

function generateDeterminantQuestion(
  rng: () => number,
  seed: number
): CalcDrillQuestion {
  const cat = CALC_DRILL_CATEGORY_BY_ID.determinant;
  const is3x3 = rng() >= 0.4;

  if (!is3x3) {
    const a = randNonZeroInt(rng, -9, 9);
    const b = randInt(rng, -9, 9);
    const c = randInt(rng, -9, 9);
    const d = randNonZeroInt(rng, -9, 9);
    const det = a * d - b * c;
    const ans = makeRational(det, 1);
    return {
      id: `calc-det-${seed}`,
      seed,
      category: 'determinant',
      categoryLabel: cat.label,
      nodeId: cat.nodeId,
      difficulty: 2,
      promptLatex: `计算 $2 \\times 2$ 行列式的值：$$D = \\begin{vmatrix} ${a} & ${b} \\\\ ${c} & ${d} \\end{vmatrix}$$`,
      answerRational: ans,
      answerCanonical: rationalToCanonical(ans),
      answerLatex: rationalToLatex(ans),
      answerValue: rationalToNumber(ans),
      explanationSteps: [
        `① 二阶行列式法则：主对角线之积减去副对角线之积 $D = ad - bc$。`,
        `② 代入计算：$D = (${a})(${d}) - (${b})(${c}) = ${a * d} - (${b * c}) = ${det}$。`,
      ],
      mistakeTip:
        '副对角线两项均带负号或一正一负时极易弄错减号方向，建议先给 $(bc)$ 加括号再做减法。',
      meta: { kind: 'det_2x2', matrix: [[a, b], [c, d]] },
    };
  }

  // 3x3 determinant
  const m: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ] = [
    [randInt(rng, -4, 4), randInt(rng, -4, 4), randInt(rng, -4, 4)],
    [randInt(rng, -4, 4), randInt(rng, -4, 4), randInt(rng, -4, 4)],
    [randInt(rng, -4, 4), randInt(rng, -4, 4), randInt(rng, -4, 4)],
  ];
  // Ensure row 1 is not all zeros for non-trivial practice
  if (m[0][0] === 0 && m[0][1] === 0 && m[0][2] === 0) {
    m[0][0] = randNonZeroInt(rng, -3, 3);
  }

  const c11 = m[1][1] * m[2][2] - m[1][2] * m[2][1];
  const c12 = m[1][0] * m[2][2] - m[1][2] * m[2][0];
  const c13 = m[1][0] * m[2][1] - m[1][1] * m[2][0];
  const det = m[0][0] * c11 - m[0][1] * c12 + m[0][2] * c13;
  const ans = makeRational(det, 1);

  return {
    id: `calc-det-${seed}`,
    seed,
    category: 'determinant',
    categoryLabel: cat.label,
    nodeId: cat.nodeId,
    difficulty: 3,
    promptLatex: `计算 $3 \\times 3$ 行列式的值：$$D = \\begin{vmatrix} ${m[0][0]} & ${m[0][1]} & ${m[0][2]} \\\\ ${m[1][0]} & ${m[1][1]} & ${m[1][2]} \\\\ ${m[2][0]} & ${m[2][1]} & ${m[2][2]} \\end{vmatrix}$$`,
    answerRational: ans,
    answerCanonical: rationalToCanonical(ans),
    answerLatex: rationalToLatex(ans),
    answerValue: rationalToNumber(ans),
    explanationSteps: [
      `① 按第一行展开：$D = a_{11}M_{11} - a_{12}M_{12} + a_{13}M_{13}$。`,
      `② 分别计算三个二阶余子式：$M_{11} = (${m[1][1]})(${m[2][2]}) - (${m[1][2]})(${m[2][1]}) = ${c11}$，$M_{12} = (${m[1][0]})(${m[2][2]}) - (${m[1][2]})(${m[2][0]}) = ${c12}$，$M_{13} = (${m[1][0]})(${m[2][1]}) - (${m[1][1]})(${m[2][0]}) = ${c13}$。`,
      `③ 合并代数余子式：$D = (${m[0][0]})(${c11}) - (${m[0][1]})(${c12}) + (${m[0][2]})(${c13}) = ${det}$。`,
    ],
    mistakeTip:
      '三阶按第一行展开务必牢记符号交替“正、负、正”（$A_{12} = -M_{12}$），若某行/列含 $0$ 可优先沿该行/列展开提速。',
    meta: { kind: 'det_3x3', matrix: m },
  };
}

function generateMatrixInverseQuestion(
  rng: () => number,
  seed: number
): CalcDrillQuestion {
  const cat = CALC_DRILL_CATEGORY_BY_ID.matrix_inverse;
  let a = 1;
  let b = 0;
  let c = 0;
  let d = 1;
  let det = 1;

  for (let attempt = 0; attempt < 40; attempt += 1) {
    a = randInt(rng, -5, 5);
    b = randNonZeroInt(rng, -5, 5);
    c = randNonZeroInt(rng, -5, 5);
    d = randInt(rng, -5, 5);
    det = a * d - b * c;
    if (det !== 0 && Math.abs(det) <= 18) {
      break;
    }
  }
  if (det === 0) {
    a = 2;
    b = 1;
    c = 1;
    d = 3;
    det = 5;
  }

  const inv11 = makeRational(d, det);
  const inv12 = makeRational(-b, det);
  const inv21 = makeRational(-c, det);
  const inv22 = makeRational(a, det);
  const invTrace = addRat(inv11, inv22);

  const target = pickOne(rng, ['11', '12', '21', '22', 'trace'] as const);
  const targetMap: Record<
    typeof target,
    { askText: string; value: Rational }
  > = {
    '11': { askText: '第 $1$ 行第 $1$ 列元素 $(A^{-1})_{11}$', value: inv11 },
    '12': { askText: '第 $1$ 行第 $2$ 列元素 $(A^{-1})_{12}$', value: inv12 },
    '21': { askText: '第 $2$ 行第 $1$ 列元素 $(A^{-1})_{21}$', value: inv21 },
    '22': { askText: '第 $2$ 行第 $2$ 列元素 $(A^{-1})_{22}$', value: inv22 },
    trace: { askText: '逆矩阵的迹 $\\operatorname{tr}(A^{-1})$', value: invTrace },
  };

  const chosen = targetMap[target];
  const ans = chosen.value;

  return {
    id: `calc-inv-${seed}`,
    seed,
    category: 'matrix_inverse',
    categoryLabel: cat.label,
    nodeId: cat.nodeId,
    difficulty: 3,
    promptLatex: `已知可逆矩阵 $$A = \\begin{pmatrix} ${a} & ${b} \\\\ ${c} & ${d} \\end{pmatrix}$$ 求逆矩阵 $A^{-1}$ 的${chosen.askText}。`,
    answerRational: ans,
    answerCanonical: rationalToCanonical(ans),
    answerLatex: rationalToLatex(ans),
    answerValue: rationalToNumber(ans),
    explanationSteps: [
      `① 先算行列式：$|A| = (${a})(${d}) - (${b})(${c}) = ${det} \\neq 0$。`,
      `② 写出 $2 \\times 2$ 伴随矩阵（主对调、副变号）：$A^* = \\begin{pmatrix} ${d} & ${-b} \\\\ ${-c} & ${a} \\end{pmatrix}$。`,
      `③ 套用公式 $A^{-1} = \\frac{1}{|A|}A^* = \\begin{pmatrix} ${rationalToLatex(inv11)} & ${rationalToLatex(inv12)} \\\\ ${rationalToLatex(inv21)} & ${rationalToLatex(inv22)} \\end{pmatrix}$，故所求为 $${rationalToLatex(ans)}$。`,
    ],
    mistakeTip:
      '二阶求逆黄金口诀“主对调、副变号，整体再除行列式 $|A|$”，切勿忘记副对角线取负或漏除 $|A|$。',
    meta: {
      kind: 'matrix_inverse_2x2',
      matrix: [[a, b], [c, d]],
      target,
    },
  };
}

function generateEigenvalueQuestion(
  rng: () => number,
  seed: number
): CalcDrillQuestion {
  const cat = CALC_DRILL_CATEGORY_BY_ID.eigenvalue;
  const isSymmetric = rng() < 0.6;
  const target = pickOne(rng, ['sum', 'prod', 'max'] as const);

  let matrix: [[number, number], [number, number]];
  let l1: number;
  let l2: number;
  let family: 'symmetric' | 'upper_triangular';

  if (isSymmetric) {
    family = 'symmetric';
    // Exact integer symmetric matrix via orthogonal rotation:
    // A = [[k + t*u^2, t*u*v], [t*u*v, k + t*v^2]] -> eigenvalues k and k + t*(u^2 + v^2)
    const [u, v] = pickOne(rng, [
      [1, 1],
      [1, -1],
      [1, 2],
      [2, 1],
      [1, -2],
      [2, -1],
    ] as const);
    const t = pickOne(rng, [-2, -1, 1, 2] as const);
    const k = randInt(rng, -5, 5);
    const a11 = k + t * u * u;
    const a22 = k + t * v * v;
    const a12 = t * u * v;
    matrix = [
      [a11, a12],
      [a12, a22],
    ];
    l1 = k;
    l2 = k + t * (u * u + v * v);
  } else {
    family = 'upper_triangular';
    l1 = randInt(rng, -8, 8);
    l2 = randInt(rng, -8, 8);
    const off = randNonZeroInt(rng, -7, 7);
    matrix = [
      [l1, off],
      [0, l2],
    ];
  }

  const sumVal = l1 + l2;
  const prodVal = l1 * l2;
  const maxVal = Math.max(l1, l2);

  const askLabel =
    target === 'sum'
      ? '所有特征值之和 $\\lambda_1 + \\lambda_2$'
      : target === 'prod'
        ? '所有特征值之积 $\\lambda_1 \\lambda_2$'
        : '最大特征值 $\\lambda_{\\max}$';

  const rawAnswer =
    target === 'sum' ? sumVal : target === 'prod' ? prodVal : maxVal;
  const ans = makeRational(rawAnswer, 1);

  const familyTitle = family === 'symmetric' ? '实对称矩阵' : '上三角矩阵';
  const charPolyLatex = fmtQuadExpr(1, -sumVal, prodVal, '\\lambda');
  const charEqStep =
    family === 'upper_triangular'
      ? `① 上三角矩阵的特征值即主对角线元素，直接读出 $\\lambda_1 = ${l1},\\; \\lambda_2 = ${l2}$。`
      : `① 写出特征方程 $|\\lambda E - A| = ${fmtFactorLinear(matrix[0][0], '\\lambda')}${fmtFactorLinear(matrix[1][1], '\\lambda')} - (${matrix[0][1]})^2 = ${charPolyLatex} = 0$。`;

  const factorStep =
    family === 'upper_triangular'
      ? `② 检验守恒性质：迹 $\\operatorname{tr}(A) = ${matrix[0][0]} + (${matrix[1][1]}) = ${sumVal}$，行列式 $|A| = (${matrix[0][0]})(${matrix[1][1]}) = ${prodVal}$。`
      : `② 因式分解得 $${fmtFactorLinear(l1, '\\lambda')}${fmtFactorLinear(l2, '\\lambda')} = 0$，解得两个实特征值 $\\lambda_1 = ${l1},\\; \\lambda_2 = ${l2}$。`;

  return {
    id: `calc-eigen-${seed}`,
    seed,
    category: 'eigenvalue',
    categoryLabel: cat.label,
    nodeId: cat.nodeId,
    difficulty: family === 'symmetric' && target === 'max' ? 4 : 3,
    promptLatex: `已知 $2 \\times 2$ ${familyTitle} $$A = \\begin{pmatrix} ${matrix[0][0]} & ${matrix[0][1]} \\\\ ${matrix[1][0]} & ${matrix[1][1]} \\end{pmatrix}$$ 求矩阵 $A$ 的${askLabel}。`,
    answerRational: ans,
    answerCanonical: rationalToCanonical(ans),
    answerLatex: rationalToLatex(ans),
    answerValue: rationalToNumber(ans),
    explanationSteps: [
      charEqStep,
      factorStep,
      `③ 得出结果：${askLabel} $= ${rawAnswer}$。`,
    ],
    mistakeTip:
      '问“特征值之和/积”时无需解方程，直接用 $\\sum \\lambda_i = \\operatorname{tr}(A)$ 与 $\\prod \\lambda_i = |A|$ 一秒出解；问最大特征值再解特征方程。',
    meta: {
      kind: 'eigen_2x2',
      family,
      matrix,
      eigenvalues: [l1, l2],
      target,
    },
  };
}

/**
 * Generates a deterministic, mathematically exact Math II calculation drill question
 * for the given numeric seed and category (if category is omitted, picks deterministically
 * from enabledCategories or all 6 categories).
 */
export function generateCalcDrillQuestion(
  seed: number,
  category?: CalcDrillCategory,
  enabledCategories?: CalcDrillCategory[]
): CalcDrillQuestion {
  const safeSeed = (Math.trunc(seed) >>> 0) || 1;
  const rng = mulberry32(safeSeed);
  const pool: CalcDrillCategory[] =
    enabledCategories && enabledCategories.length > 0
      ? enabledCategories
      : CALC_DRILL_CATEGORIES.map((c) => c.id);

  const chosenCategory = category ?? pickOne(rng, pool);

  switch (chosenCategory) {
    case 'limit':
      return generateLimitQuestion(rng, safeSeed);
    case 'derivative':
      return generateDerivativeQuestion(rng, safeSeed);
    case 'integral':
      return generateIntegralQuestion(rng, safeSeed);
    case 'determinant':
      return generateDeterminantQuestion(rng, safeSeed);
    case 'matrix_inverse':
      return generateMatrixInverseQuestion(rng, safeSeed);
    case 'eigenvalue':
      return generateEigenvalueQuestion(rng, safeSeed);
  }
}

/**
 * Generates a reproducible sequence of N questions starting from a base seed.
 */
export function generateCalcDrillBatch(
  baseSeed: number,
  count: number,
  enabledCategories?: CalcDrillCategory[]
): CalcDrillQuestion[] {
  const pool: CalcDrillCategory[] =
    enabledCategories && enabledCategories.length > 0
      ? enabledCategories
      : CALC_DRILL_CATEGORIES.map((c) => c.id);
  const results: CalcDrillQuestion[] = [];
  const safeBase = (Math.trunc(baseSeed) >>> 0) || 1;

  for (let i = 0; i < count; i += 1) {
    // Mix baseSeed & index with Weyl constant for well-distributed independent sub-seeds
    const qSeed = ((safeBase + Math.imul(i + 1, 2654435761)) >>> 0) || i + 1;
    const cat = pool[i % pool.length];
    results.push(generateCalcDrillQuestion(qSeed, cat, pool));
  }
  return results;
}

// ============================================================================
// 6. Strict Normalized Answer Parser & Exact Rational Grader
// ============================================================================

export interface ParsedRationalResult {
  ok: boolean;
  rational?: Rational;
  numericValue?: number;
  normalizedText: string;
  reason?: string;
}

function normalizeAnswerInput(raw: string): string {
  let s = String(raw ?? '').trim();
  // Full-width digits, signs, slash, dot -> ASCII
  s = s.replace(/[０-９]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xff10 + 48)
  );
  s = s
    .replace(/[－−–—]/g, '-')
    .replace(/[＋]/g, '+')
    .replace(/[／÷]/g, '/')
    .replace(/[．。]/g, '.')
    .replace(/^\$+|\$+$/g, '')
    .trim();

  // Convert simple LaTeX \frac{a}{b} or -\frac{a}{b}
  const latexFrac = s.match(
    /^([+-]?)\s*\\d?frac\s*\{\s*([+-]?\d+(?:\.\d+)?)\s*\}\s*\{\s*([+-]?\d+(?:\.\d+)?)\s*\}$/
  );
  if (latexFrac) {
    const leadSign = latexFrac[1] === '-' ? '-' : '';
    s = `${leadSign}${latexFrac[2]}/${latexFrac[3]}`;
  }

  // Strip surrounding parentheses e.g. (-3/4)
  while (s.startsWith('(') && s.endsWith(')')) {
    const inner = s.slice(1, -1).trim();
    if (!inner || inner.includes('(') || inner.includes(')')) break;
    s = inner;
  }

  // Collapse whitespace around slash
  s = s.replace(/\s*\/\s*/g, '/');
  // Remove spaces after leading unary sign (e.g. "- 3/4")
  s = s.replace(/^([+-])\s+/, '$1');
  return s;
}

function parseFiniteDecimalToRational(token: string): Rational | null {
  const m = token.match(/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))$/);
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const intPart = m[2] ?? '0';
  const fracPart = m[3] ?? m[4] ?? '';
  if (fracPart.length > 9) return null;
  const scale = 10 ** fracPart.length;
  const combined = Number(`${intPart}${fracPart}`);
  if (!Number.isSafeInteger(combined) || !Number.isSafeInteger(scale)) {
    return null;
  }
  return makeRational(sign * combined, scale);
}

/**
 * Parses a student's numeric answer string (integer, fraction, finite decimal, or simple \frac)
 * into an exact reduced Rational.
 */
export function parseCalcAnswer(rawInput: string): ParsedRationalResult {
  const normalized = normalizeAnswerInput(rawInput);
  if (!normalized) {
    return { ok: false, normalizedText: '', reason: '请输入答案后再提交' };
  }

  if (normalized.includes('/')) {
    const parts = normalized.split('/');
    if (parts.length !== 2) {
      return {
        ok: false,
        normalizedText: normalized,
        reason: '分数格式不正确，请使用如 -3/4 的形式',
      };
    }
    const [numStr, denStr] = parts;
    const numRat = parseFiniteDecimalToRational(numStr);
    const denRat = parseFiniteDecimalToRational(denStr);
    if (!numRat || !denRat) {
      return {
        ok: false,
        normalizedText: normalized,
        reason: '分子与分母必须为有效数字，例如 -3/4',
      };
    }
    if (denRat.num === 0) {
      return {
        ok: false,
        normalizedText: normalized,
        reason: '分母不能为 0',
      };
    }
    const combined = divRat(numRat, denRat);
    return {
      ok: true,
      rational: combined,
      numericValue: rationalToNumber(combined),
      normalizedText: rationalToCanonical(combined),
    };
  }

  const rat = parseFiniteDecimalToRational(normalized);
  if (!rat) {
    return {
      ok: false,
      normalizedText: normalized,
      reason: '仅支持整数、分数（如 -3/4）或有限小数（如 -0.75）',
    };
  }

  return {
    ok: true,
    rational: rat,
    numericValue: rationalToNumber(rat),
    normalizedText: rationalToCanonical(rat),
  };
}

export interface CalcGradeResult {
  isCorrect: boolean;
  parseValid: boolean;
  normalizedUserAnswer: string;
  feedback: string;
  /** True when user typed a truncated decimal close to a repeating fraction (e.g. 0.33 for 1/3) */
  nearFractionHint?: boolean;
}

/**
 * Grades a user answer against a generated CalcDrillQuestion using exact rational equality.
 */
export function gradeCalcAnswer(
  rawInput: string,
  question: CalcDrillQuestion
): CalcGradeResult {
  const parsed = parseCalcAnswer(rawInput);
  if (!parsed.ok || !parsed.rational) {
    return {
      isCorrect: false,
      parseValid: false,
      normalizedUserAnswer: parsed.normalizedText,
      feedback: parsed.reason || '答案格式无效，请检查输入',
    };
  }

  const exactMatch = rationalsEqual(parsed.rational, question.answerRational);
  if (exactMatch) {
    return {
      isCorrect: true,
      parseValid: true,
      normalizedUserAnswer: parsed.normalizedText,
      feedback: '精确命中标准答案！',
    };
  }

  const diff = Math.abs(
    (parsed.numericValue ?? 0) - question.answerValue
  );
  const nearFractionHint =
    question.answerRational.den > 1 && diff > 0 && diff <= 0.015;

  return {
    isCorrect: false,
    parseValid: true,
    normalizedUserAnswer: parsed.normalizedText,
    nearFractionHint,
    feedback: nearFractionHint
      ? `数值接近精确值，但考研计算须保留精确分数 ${question.answerCanonical}（不可四舍五入）。`
      : `作答 ${parsed.normalizedText} 与标准答案 ${question.answerCanonical} 不符，请核对下方逐步推导。`,
  };
}
