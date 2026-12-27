import katex from 'katex';
import { describe, expect, it } from 'vitest';
import {
  MATH_3D_EXTRA_SCENES,
  ROT_SYM_BASIS,
  TANGENT_SURFACE_PRESETS,
  computeLinearEigenAnalysis,
  computeTangentGradAnalysis,
  dot3,
  evalTangentSurface,
  mapUnitSphereVertex,
  mulMat3Vec3,
  type Vec3Tuple,
} from '../data/math3dExtraData';
import {
  CALC_DRILL_CATEGORIES,
  generateCalcDrillBatch,
  generateCalcDrillQuestion,
  gradeCalcAnswer,
  mulberry32,
  parseCalcAnswer,
  type CalcDrillCategory,
  type CalcDrillQuestion,
} from '../services/calcDrillEngine';

// ============================================================================
// Independent KaTeX Validator (Zero .katex-error + Zero Raw Markdown **)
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
      expect(expr.length, `${label} has empty ${delim}${delim}`).toBeGreaterThan(0);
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

function assertRawLatexRuleB(rawLatex: string, label: string): void {
  expect(rawLatex.includes('$'), `${label} raw LaTeX must not include $`).toBe(
    false
  );
  expect(
    () =>
      katex.renderToString(rawLatex, {
        throwOnError: true,
        displayMode: true,
        strict: false,
      }),
    `${label} raw LaTeX KaTeX failed for: ${rawLatex}`
  ).not.toThrow();
}

// ============================================================================
// Independent Mathematical Verification Oracles (Zero Shared Solver Code)
// ============================================================================

/** Independent composite Simpson's rule numerical integrator (200 even intervals) */
function simpsonIntegrate(
  fn: (x: number) => number,
  a: number,
  b: number,
  n = 200
): number {
  const h = (b - a) / n;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < n; i += 1) {
    const x = a + i * h;
    sum += (i % 2 === 0 ? 2 : 4) * fn(x);
  }
  return (h / 3) * sum;
}

/** Independent central finite difference derivative */
function centralDiff(fn: (x: number) => number, x0: number, h = 1e-6): number {
  return (fn(x0 + h) - fn(x0 - h)) / (2 * h);
}

/** Independent recursive Laplace determinant for arbitrary NxN numeric matrices */
function independentDet(mat: number[][]): number {
  const n = mat.length;
  if (n === 1) return mat[0][0];
  if (n === 2) return mat[0][0] * mat[1][1] - mat[0][1] * mat[1][0];
  let total = 0;
  for (let col = 0; col < n; col += 1) {
    const sub: number[][] = [];
    for (let r = 1; r < n; r += 1) {
      const row: number[] = [];
      for (let c = 0; c < n; c += 1) {
        if (c !== col) row.push(mat[r][c]);
      }
      sub.push(row);
    }
    const sign = col % 2 === 0 ? 1 : -1;
    total += sign * mat[0][col] * independentDet(sub);
  }
  return total;
}

/** Independent 2x2 matrix inverse via Gauss-Jordan elimination */
function gaussJordanInverse2x2(
  m: [[number, number], [number, number]]
): [[number, number], [number, number]] {
  const aug = [
    [m[0][0], m[0][1], 1, 0],
    [m[1][0], m[1][1], 0, 1],
  ];
  if (Math.abs(aug[0][0]) < Math.abs(aug[1][0])) {
    const tmp = aug[0];
    aug[0] = aug[1];
    aug[1] = tmp;
  }
  const piv0 = aug[0][0];
  for (let c = 0; c < 4; c += 1) aug[0][c] /= piv0;
  const f10 = aug[1][0];
  for (let c = 0; c < 4; c += 1) aug[1][c] -= f10 * aug[0][c];
  const piv1 = aug[1][1];
  for (let c = 0; c < 4; c += 1) aug[1][c] /= piv1;
  const f01 = aug[0][1];
  for (let c = 0; c < 4; c += 1) aug[0][c] -= f01 * aug[1][c];
  return [
    [aug[0][2], aug[0][3]],
    [aug[1][2], aug[1][3]],
  ];
}

function verifyQuestionIndependently(q: CalcDrillQuestion): void {
  const expected = q.answerValue;
  expect(Number.isFinite(expected), `${q.id} answer must be finite`).toBe(true);
  expect(q.answerRational.den, `${q.id} denominator > 0`).toBeGreaterThan(0);

  const m = q.meta;
  switch (m.kind) {
    case 'limit_trig_ratio': {
      const evalNum = (x: number) =>
        m.fnNum === 'sin'
          ? Math.sin(m.a * x)
          : m.fnNum === 'tan'
            ? Math.tan(m.a * x)
            : Math.log(1 + m.a * x);
      const evalDen = (x: number) =>
        m.fnDen === 'x'
          ? m.b * x
          : m.fnDen === 'sin'
            ? Math.sin(m.b * x)
            : Math.tan(m.b * x);
      const h = 1e-5;
      const numeric = 0.5 * (evalNum(h) / evalDen(h) + evalNum(-h) / evalDen(-h));
      expect(Math.abs(numeric - expected), `${q.id} limit_trig_ratio`).toBeLessThan(1e-5);
      break;
    }

    case 'limit_one_minus_cos': {
      const h = 1e-5;
      // 1 - cos(ax) = 2 sin^2(ax/2) avoids float64 cancellation
      const numeric = (2 * Math.sin((m.a * h) / 2) ** 2) / (m.b * h * h);
      expect(Math.abs(numeric - expected), `${q.id} limit_one_minus_cos`).toBeLessThan(1e-6);
      break;
    }

    case 'limit_exp_second_order': {
      const h = 1e-4;
      const f = (x: number) =>
        m.variant === 'exp'
          ? (Math.exp(m.a * x) - 1 - m.a * x) / (m.b * x * x)
          : (Math.log(1 + m.a * x) - m.a * x) / (m.b * x * x);
      // Symmetric average cancels O(h) error term -> O(h^2) accuracy
      const numeric = 0.5 * (f(h) + f(-h));
      expect(
        Math.abs(numeric - expected),
        `${q.id} limit_exp_second_order (${m.variant})`
      ).toBeLessThan(1e-4);
      break;
    }

    case 'limit_cubic_diff': {
      if (m.variant === 'tan_minus_sin') {
        // Cancellation-free trigonometric identity: tan(u) - sin(u) = 2 sin(u) sin^2(u/2) / cos(u)
        const h = 1e-5;
        const u = m.a * h;
        const numeric =
          (2 * Math.sin(u) * Math.sin(u / 2) ** 2) / (Math.cos(u) * m.b * h ** 3);
        expect(
          Math.abs(numeric - expected),
          `${q.id} limit_cubic_diff (tan_minus_sin)`
        ).toBeLessThan(1e-7);
      } else {
        // Richardson extrapolation cancels O(h^2) truncation error in (u - sin(u)) / u^3
        const f = (h: number) => (m.a * h - Math.sin(m.a * h)) / (m.b * h ** 3);
        const h1 = 2e-3;
        const h2 = 1e-3;
        const richardson = (4 * f(h2) - f(h1)) / 3;
        expect(
          Math.abs(richardson - expected),
          `${q.id} limit_cubic_diff (x_minus_sin)`
        ).toBeLessThan(1e-7);
      }
      break;
    }

    case 'limit_one_inf': {
      const h = 1e-6;
      const f = (x: number) => (m.c / x) * Math.log(1 + (m.a / m.b) * x);
      const numeric = 0.5 * (f(h) + f(-h));
      expect(Math.abs(numeric - expected), `${q.id} limit_one_inf`).toBeLessThan(1e-6);
      break;
    }

    case 'limit_poly_lhopital': {
      const s = -(m.p * m.r * m.r + m.q * m.r);
      const f = (x: number) =>
        (m.p * x * x + m.q * x + s) / (m.d * (x - m.r));
      const h = 1e-5;
      const numeric = 0.5 * (f(m.r + h) + f(m.r - h));
      expect(Math.abs(numeric - expected), `${q.id} limit_poly_lhopital`).toBeLessThan(1e-6);
      break;
    }

    case 'deriv_poly_exp': {
      const f = (x: number) =>
        (m.a * x * x + m.b * x + m.c) * Math.exp(m.m * x);
      const numeric = centralDiff(f, m.x0);
      expect(Math.abs(numeric - expected), `${q.id} deriv_poly_exp`).toBeLessThan(1e-4);
      break;
    }

    case 'deriv_comp_ln': {
      const f = (x: number) =>
        m.a * Math.log(m.p * x * x + m.q * x + m.r);
      const numeric = centralDiff(f, m.x0);
      expect(Math.abs(numeric - expected), `${q.id} deriv_comp_ln`).toBeLessThan(1e-4);
      break;
    }

    case 'deriv_quotient': {
      const f = (x: number) =>
        (m.a * x * x + m.b * x + m.p) / (m.c * x + m.d);
      const numeric = centralDiff(f, m.x0);
      expect(Math.abs(numeric - expected), `${q.id} deriv_quotient`).toBeLessThan(1e-4);
      break;
    }

    case 'deriv_sqrt_comp': {
      const f = (x: number) => Math.sqrt(m.a * x + m.b);
      const numeric = centralDiff(f, m.x0);
      expect(Math.abs(numeric - expected), `${q.id} deriv_sqrt_comp`).toBeLessThan(1e-5);
      break;
    }

    case 'int_poly_def': {
      const numeric = simpsonIntegrate(
        (x) => m.a * x * x + m.b * x + m.c,
        m.lower,
        m.upper
      );
      expect(Math.abs(numeric - expected), `${q.id} int_poly_def`).toBeLessThan(1e-7);
      break;
    }

    case 'int_ln_subst': {
      const numeric = simpsonIntegrate(
        (x) => (m.a * Math.log(x) ** 2 + m.b * Math.log(x) + m.c) / x,
        1,
        Math.E
      );
      expect(Math.abs(numeric - expected), `${q.id} int_ln_subst`).toBeLessThan(1e-6);
      break;
    }

    case 'int_trig_def': {
      const numeric = simpsonIntegrate(
        (x) => m.a * Math.sin(x) ** m.n * Math.cos(x) + m.b * Math.sin(x),
        0,
        Math.PI / 2
      );
      expect(Math.abs(numeric - expected), `${q.id} int_trig_def`).toBeLessThan(1e-6);
      break;
    }

    case 'int_parts_exp_coeff': {
      // Independent verification: F'(x) == (a x + b) e^{m x} for x in [0, 1]
      const A = m.askTarget === 'A' ? expected : m.a / m.m;
      const B = m.askTarget === 'B' ? expected : (m.b - A) / m.m;
      const F = (x: number) => (A * x + B) * Math.exp(m.m * x);
      const integrand = (x: number) => (m.a * x + m.b) * Math.exp(m.m * x);
      for (const pt of [0.15, 0.55]) {
        const diffErr = Math.abs(centralDiff(F, pt) - integrand(pt));
        const scale = Math.max(1, Math.abs(integrand(pt)));
        expect(diffErr / scale, `${q.id} int_parts_exp_coeff at ${pt}`).toBeLessThan(1e-4);
      }
      break;
    }

    case 'int_subst_power_coeff': {
      const F = (x: number) => expected * (m.p * x * x + m.q) ** (m.n + 1);
      const integrand = (x: number) => m.a * x * (m.p * x * x + m.q) ** m.n;
      for (const pt of [0.25, 0.65]) {
        const diffErr = Math.abs(centralDiff(F, pt) - integrand(pt));
        const scale = Math.max(1, Math.abs(integrand(pt)));
        expect(diffErr / scale, `${q.id} int_subst_power_coeff at ${pt}`).toBeLessThan(1e-4);
      }
      break;
    }

    case 'det_2x2': {
      const det = independentDet(m.matrix);
      expect(expected, `${q.id} det_2x2`).toBe(det);
      break;
    }

    case 'det_3x3': {
      const det = independentDet(m.matrix);
      expect(expected, `${q.id} det_3x3`).toBe(det);
      break;
    }

    case 'matrix_inverse_2x2': {
      const inv = gaussJordanInverse2x2(m.matrix);
      // Verify A * A^{-1} = I_2 independently
      const p00 = m.matrix[0][0] * inv[0][0] + m.matrix[0][1] * inv[1][0];
      const p01 = m.matrix[0][0] * inv[0][1] + m.matrix[0][1] * inv[1][1];
      const p10 = m.matrix[1][0] * inv[0][0] + m.matrix[1][1] * inv[1][0];
      const p11 = m.matrix[1][0] * inv[0][1] + m.matrix[1][1] * inv[1][1];
      expect(Math.abs(p00 - 1)).toBeLessThan(1e-10);
      expect(Math.abs(p01)).toBeLessThan(1e-10);
      expect(Math.abs(p10)).toBeLessThan(1e-10);
      expect(Math.abs(p11 - 1)).toBeLessThan(1e-10);

      const oracleVal =
        m.target === '11'
          ? inv[0][0]
          : m.target === '12'
            ? inv[0][1]
            : m.target === '21'
              ? inv[1][0]
              : m.target === '22'
                ? inv[1][1]
                : inv[0][0] + inv[1][1];
      expect(Math.abs(oracleVal - expected), `${q.id} matrix_inverse_2x2`).toBeLessThan(1e-10);
      break;
    }

    case 'eigen_2x2': {
      const [[a11, a12], [a21, a22]] = m.matrix;
      if (m.family === 'symmetric') {
        expect(a12, `${q.id} symmetric matrix must satisfy A12 === A21`).toBe(a21);
      } else {
        expect(a21, `${q.id} upper triangular must satisfy A21 === 0`).toBe(0);
      }
      const tr = a11 + a22;
      const det = a11 * a22 - a12 * a21;
      const disc = tr * tr - 4 * det;
      expect(disc, `${q.id} real eigenvalues discriminant >= 0`).toBeGreaterThanOrEqual(0);
      const sqrtDisc = Math.sqrt(disc);
      const r1 = (tr + sqrtDisc) / 2;
      const r2 = (tr - sqrtDisc) / 2;
      // Verify characteristic equation det(lambda I - A) = 0 for both roots
      expect(Math.abs((r1 - a11) * (r1 - a22) - a12 * a21)).toBeLessThan(1e-9);
      expect(Math.abs((r2 - a11) * (r2 - a22) - a12 * a21)).toBeLessThan(1e-9);
      // Verify exact integer eigenvalues
      expect(Math.abs(r1 - Math.round(r1))).toBeLessThan(1e-9);
      expect(Math.abs(r2 - Math.round(r2))).toBeLessThan(1e-9);

      const oracleVal =
        m.target === 'sum'
          ? r1 + r2
          : m.target === 'prod'
            ? r1 * r2
            : Math.max(r1, r2);
      expect(Math.abs(oracleVal - expected), `${q.id} eigen_2x2 (${m.target})`).toBeLessThan(1e-9);
      break;
    }
  }
}

// ============================================================================
// Test Suites
// ============================================================================

describe('Math II Calculation Speed Drill Engine — 1,000-Seed Independent Verification', () => {
  const ALL_CATEGORIES: CalcDrillCategory[] = CALC_DRILL_CATEGORIES.map((c) => c.id);

  it('produces deterministic reproducible PRNG sequences & question outputs for identical seeds', () => {
    const r1 = mulberry32(20261227);
    const r2 = mulberry32(20261227);
    for (let i = 0; i < 20; i += 1) {
      expect(r1()).toBe(r2());
    }

    const batchA = generateCalcDrillBatch(20261227, 12);
    const batchB = generateCalcDrillBatch(20261227, 12);
    expect(batchA).toEqual(batchB);

    const batchC = generateCalcDrillBatch(20261228, 12);
    expect(batchC.map((q) => q.promptLatex)).not.toEqual(
      batchA.map((q) => q.promptLatex)
    );
  });

  it('independently verifies exact mathematical correctness across 1,000 random seeds × all 6 categories (6,000 questions, 0 errors)', () => {
    const seenVariantKinds = new Set<string>();

    for (let seed = 1; seed <= 1000; seed += 1) {
      for (const category of ALL_CATEGORIES) {
        const q = generateCalcDrillQuestion(seed, category);
        seenVariantKinds.add(q.meta.kind);
        verifyQuestionIndependently(q);

        // Verify canonical answer always grades as correct
        const canonicalGrade = gradeCalcAnswer(q.answerCanonical, q);
        expect(canonicalGrade.isCorrect, `${q.id} canonical grading failed`).toBe(true);
      }
    }

    // Confirm every single template variant across all 6 categories was exercised
    expect(seenVariantKinds.size).toBe(19);
  });

  it('compiles all generated KaTeX prompts, answers & step-by-step solutions with zero errors and zero raw ** across 1,000 seeds', () => {
    for (let seed = 1; seed <= 1000; seed += 1) {
      const category = ALL_CATEGORIES[(seed - 1) % ALL_CATEGORIES.length];
      const q = generateCalcDrillQuestion(seed, category);

      assertStrictMathProse(q.promptLatex, `${q.id}.promptLatex`);
      assertRawLatexRuleB(q.answerLatex, `${q.id}.answerLatex`);
      expect(q.explanationSteps.length).toBeGreaterThanOrEqual(2);
      q.explanationSteps.forEach((step, idx) => {
        assertStrictMathProse(step, `${q.id}.explanationSteps[${idx}]`);
      });
      assertStrictMathProse(q.mistakeTip, `${q.id}.mistakeTip`);
    }
  });

  it('enforces strict rational/fraction/decimal/boundary answer grading rules', () => {
    // Construct a mock question with answer -3/4 (= -0.75)
    const qHalf = generateCalcDrillQuestion(42, 'limit');
    const qNegThreeQuarters: CalcDrillQuestion = {
      ...qHalf,
      answerRational: { num: -3, den: 4 },
      answerCanonical: '-3/4',
      answerLatex: '-\\frac{3}{4}',
      answerValue: -0.75,
    };

    // Valid exact equivalent inputs
    for (const valid of [
      '-3/4',
      '-6/8',
      '3/-4',
      '- 3 / 4',
      '-0.75',
      '-0.750',
      '-.75',
      '−３／４', // full-width unicode minus, digits, slash
      '-\\frac{3}{4}',
      '\\frac{-3}{4}',
      '(-3/4)',
      '$-3/4$',
    ]) {
      const res = gradeCalcAnswer(valid, qNegThreeQuarters);
      expect(res.parseValid, `should parse: ${valid}`).toBe(true);
      expect(res.isCorrect, `should match -3/4: ${valid}`).toBe(true);
    }

    // Wrong sign / wrong magnitude / off-by-epsilon
    for (const wrong of ['3/4', '0.75', '-0.74', '-0.751', '-4/3', '0', '-1']) {
      const res = gradeCalcAnswer(wrong, qNegThreeQuarters);
      expect(res.parseValid, `should parse wrong value: ${wrong}`).toBe(true);
      expect(res.isCorrect, `should reject wrong value: ${wrong}`).toBe(false);
    }

    // Repeating fraction 1/3: reject truncated decimal 0.33 / 0.333 with helpful nearFractionHint
    const qOneThird: CalcDrillQuestion = {
      ...qHalf,
      answerRational: { num: 1, den: 3 },
      answerCanonical: '1/3',
      answerLatex: '\\frac{1}{3}',
      answerValue: 1 / 3,
    };
    expect(gradeCalcAnswer('1/3', qOneThird).isCorrect).toBe(true);
    expect(gradeCalcAnswer('2/6', qOneThird).isCorrect).toBe(true);
    const approx = gradeCalcAnswer('0.333', qOneThird);
    expect(approx.isCorrect).toBe(false);
    expect(approx.nearFractionHint).toBe(true);

    // Zero normalization (-0 == 0 == 0/5 == 0.00)
    const qZero: CalcDrillQuestion = {
      ...qHalf,
      answerRational: { num: 0, den: 1 },
      answerCanonical: '0',
      answerLatex: '0',
      answerValue: 0,
    };
    for (const z of ['0', '-0', '+0', '0.0', '0/7', '-0/3']) {
      expect(gradeCalcAnswer(z, qZero).isCorrect, `zero check: ${z}`).toBe(true);
    }

    // Invalid / malformed syntax strictly rejected with parseValid = false
    for (const bad of ['', '   ', 'abc', '1/0', '3/0.0', '1/2/3', '--2', '1/', '/2', 'NaN', 'Infinity']) {
      const parsed = parseCalcAnswer(bad);
      expect(parsed.ok, `should reject invalid input: "${bad}"`).toBe(false);
      const graded = gradeCalcAnswer(bad, qNegThreeQuarters);
      expect(graded.parseValid).toBe(false);
      expect(graded.isCorrect).toBe(false);
    }
  });
});

describe('Math II 3D Extra Scenes (Scenes 4 & 5) — Analytical & KaTeX Integrity', () => {
  it('passes strict KaTeX compilation (Rule A + Rule B) and zero raw ** for Scenes 4 & 5 metadata and live readouts', () => {
    expect(MATH_3D_EXTRA_SCENES).toHaveLength(2);
    for (const scene of MATH_3D_EXTRA_SCENES) {
      assertRawLatexRuleB(scene.formulaLatex, `${scene.id}.formulaLatex`);
      assertStrictMathProse(scene.title, `${scene.id}.title`);
      assertStrictMathProse(scene.subtitle, `${scene.id}.subtitle`);
      assertStrictMathProse(scene.summary, `${scene.id}.summary`);
      assertStrictMathProse(scene.fallbackSummary, `${scene.id}.fallbackSummary`);
      scene.examPitfalls.forEach((pitfall, idx) => {
        assertStrictMathProse(pitfall, `${scene.id}.examPitfalls[${idx}]`);
      });
    }

    for (const preset of ['diag_pd', 'rot_sym', 'shear'] as const) {
      const a = computeLinearEigenAnalysis(preset, 2.0, 1.0, 0.5, 0.75);
      assertRawLatexRuleB(a.matrixLatex, `scene4.${preset}.matrixLatex`);
      assertRawLatexRuleB(a.charEqLatex, `scene4.${preset}.charEqLatex`);
      assertRawLatexRuleB(a.quadricStdLatex, `scene4.${preset}.quadricStdLatex`);
    }
    // Also verify defective shear case lambda1 == lambda2
    const defective = computeLinearEigenAnalysis('shear', 1.5, 1.5, 0.8, 1.0);
    expect(defective.isDiagonalizable).toBe(false);
    assertRawLatexRuleB(defective.quadricStdLatex, 'scene4.shear.defective');

    for (const surf of TANGENT_SURFACE_PRESETS) {
      assertStrictMathProse(surf.formula, `scene5.${surf.id}.formula`);
      const tg = computeTangentGradAnalysis(surf.id, 0.7, -0.5, 135);
      assertRawLatexRuleB(tg.totalDiffLatex, `scene5.${surf.id}.totalDiffLatex`);
      assertRawLatexRuleB(tg.gradLatex, `scene5.${surf.id}.gradLatex`);
      assertRawLatexRuleB(tg.dirDerivLatex, `scene5.${surf.id}.dirDerivLatex`);
    }
  });

  it('verifies Scene 4 orthogonality, exact quadric ellipsoid equation x^T A x = 1, and eigenvector collinearity', () => {
    // ROT_SYM_BASIS must be an orthonormal right-handed basis (Q^T Q = I)
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        const d = dot3(ROT_SYM_BASIS[i], ROT_SYM_BASIS[j]);
        expect(Math.abs(d - (i === j ? 1 : 0))).toBeLessThan(1e-12);
      }
    }

    const analysis = computeLinearEigenAnalysis('rot_sym', 2.2, 1.0, 0.5, 1.0);
    // Every eigenvector has 0 degree deflection
    for (const ax of analysis.eigenAxes) {
      expect(ax.deflectionDeg).toBeLessThan(1e-9);
    }
    // Non-eigenvector test vector deflects strictly > 5 degrees
    expect(analysis.testDeflectionDeg).toBeGreaterThan(5);

    // Every mapped unit sphere vertex at t=1 satisfies x^T A x = 1 exactly
    const sampleUnitDirs: Vec3Tuple[] = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)],
      [0.6, -0.8, 0],
    ];
    for (const u of sampleUnitDirs) {
      const x = mapUnitSphereVertex(u, analysis);
      const Ax = mulMat3Vec3(analysis.matrixA, x);
      const quadVal = dot3(x, Ax);
      expect(Math.abs(quadVal - 1)).toBeLessThan(1e-12);
    }
  });

  it('verifies Scene 5 analytical partial derivatives and directional derivative extrema', () => {
    const h = 1e-6;
    for (const surf of TANGENT_SURFACE_PRESETS) {
      const x0 = 0.65;
      const y0 = -0.45;
      const { fx, fy } = evalTangentSurface(surf.id, x0, y0);
      const numFx =
        (evalTangentSurface(surf.id, x0 + h, y0).z -
          evalTangentSurface(surf.id, x0 - h, y0).z) /
        (2 * h);
      const numFy =
        (evalTangentSurface(surf.id, x0, y0 + h).z -
          evalTangentSurface(surf.id, x0, y0 - h).z) /
        (2 * h);
      expect(Math.abs(fx - numFx)).toBeLessThan(1e-6);
      expect(Math.abs(fy - numFy)).toBeLessThan(1e-6);

      // Aligning theta with gradAngleDeg yields directionalDerivative == +||grad f||
      const atGrad = computeTangentGradAnalysis(surf.id, x0, y0, 0);
      const maxCheck = computeTangentGradAnalysis(
        surf.id,
        x0,
        y0,
        atGrad.gradAngleDeg
      );
      expect(
        Math.abs(maxCheck.directionalDerivative - maxCheck.gradNorm)
      ).toBeLessThan(1e-10);

      // Perpendicular to gradient yields directionalDerivative == 0
      const perpCheck = computeTangentGradAnalysis(
        surf.id,
        x0,
        y0,
        atGrad.gradAngleDeg + 90
      );
      expect(Math.abs(perpCheck.directionalDerivative)).toBeLessThan(1e-10);
    }
  });
});
