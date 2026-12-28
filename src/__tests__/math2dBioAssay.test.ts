import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import { describe, expect, it } from 'vitest';
import {
  ODE_PRESETS,
  RIEMANN_PRESETS,
  TAYLOR_PRESETS,
  buildOdeSolutionLatex,
  buildTaylorFormulaLatex,
  computeRiemannSum,
  computeTaylorError,
  evalOdeExact,
  evalRiemannExactIntegral,
  evalTaylorPoly,
  evalTaylorTarget,
  solveOdeRK4,
  type OdePresetId,
  type RiemannMethod,
  type RiemannPresetId,
  type TaylorPresetId,
} from '../components/lab3d/Math2dInteractiveLab';
import {
  BIO_ASSAY_CASES,
  INHIBITION_MODE_META,
  computeApparentKinetics,
  evalLineweaverBurk,
  evalMichaelisMentenVelocity,
  type InhibitionMode,
} from '../data/bioAssayKineticsData';

// ============================================================================
// Strict KaTeX (throwOnError: true), Zero Raw Markdown **, Zero Emoji Helpers
// ============================================================================

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function assertStrictAcademicProse(text: string, label: string): void {
  expect(typeof text, `${label} must be string`).toBe('string');
  expect(text.trim().length, `${label} must not be empty`).toBeGreaterThan(0);
  expect(
    /\*\*[^*]+\*\*/.test(text),
    `${label} must not contain raw ** Markdown asterisks: ${text}`
  ).toBe(false);
  expect(
    EMOJI_RE.test(text),
    `${label} must not contain Emoji characters: ${text}`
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
        `${label} KaTeX throwOnError failed for: ${expr}`
      ).not.toThrow();
      i = end + delim.length;
      continue;
    }
    i += 1;
  }
}

function assertRawLatexRuleB(rawLatex: string, label: string): void {
  expect(rawLatex.includes('$'), `${label} raw .latex must not include $`).toBe(
    false
  );
  expect(
    EMOJI_RE.test(rawLatex),
    `${label} raw .latex must not contain Emoji`
  ).toBe(false);
  expect(
    () =>
      katex.renderToString(rawLatex, {
        throwOnError: true,
        displayMode: true,
        strict: false,
      }),
    `${label} raw .latex KaTeX throwOnError failed for: ${rawLatex}`
  ).not.toThrow();
}

// ============================================================================
// 1. Math II 2D Lab: Taylor Polynomial Approximation & Convergence
// ============================================================================

describe('Math2dInteractiveLab — Taylor Polynomials', () => {
  const testPoints: Record<TaylorPresetId, number[]> = {
    sin: [-1.2, 0.7, 1.5],
    exp: [-1.1, 0.8, 1.4],
    ln1p: [-0.45, 0.35, 0.65],
    inv1m: [-0.5, 0.35, 0.55],
  };

  it('converges accurately inside convergence interval as order n increases 1 -> 9', () => {
    for (const preset of ['sin', 'exp', 'ln1p', 'inv1m'] as TaylorPresetId[]) {
      for (const x0 of testPoints[preset]) {
        const err1 = computeTaylorError(preset, x0, 1);
        const err5 = computeTaylorError(preset, x0, 5);
        const err9 = computeTaylorError(preset, x0, 9);

        expect(Number.isFinite(err1.exact)).toBe(true);
        expect(err5.absError).toBeLessThan(err1.absError);
        expect(err9.absError).toBeLessThan(err5.absError);
        expect(err9.absError).toBeLessThan(2e-2);

        // High precision near origin (at x = 0.2, even geometric series remainder is 0.2^10 / 0.8 = 1.28e-7)
        const nearErr9 = computeTaylorError(preset, 0.2, 9);
        expect(nearErr9.absError).toBeLessThan(1e-6);

        // Verify Lagrange bound dominates actual error for all orders 1..9
        for (let n = 1; n <= 9; n += 1) {
          const m = computeTaylorError(preset, x0, n);
          expect(m.lagrangeBound).not.toBeNull();
          expect(m.absError).toBeLessThanOrEqual((m.lagrangeBound ?? 0) + 1e-12);
        }
      }
    }

    // Exact geometric series remainder identity for 1/(1-x): |R_n(x)| = |x^(n+1)/(1-x)|
    const geo = computeTaylorError('inv1m', 0.25, 9);
    expect(geo.absError).toBeCloseTo(Math.pow(0.25, 10) / (1 - 0.25), 12);
  });

  it('evaluates exact values at x = 0 cleanly', () => {
    expect(evalTaylorTarget('sin', 0)).toBeCloseTo(0, 12);
    expect(evalTaylorPoly('sin', 0, 5)).toBeCloseTo(0, 12);
    expect(evalTaylorTarget('exp', 0)).toBeCloseTo(1, 12);
    expect(evalTaylorPoly('exp', 0, 5)).toBeCloseTo(1, 12);
    expect(evalTaylorTarget('ln1p', 0)).toBeCloseTo(0, 12);
    expect(evalTaylorPoly('ln1p', 0, 5)).toBeCloseTo(0, 12);
    expect(evalTaylorTarget('inv1m', 0)).toBeCloseTo(1, 12);
    expect(evalTaylorPoly('inv1m', 0, 5)).toBeCloseTo(1, 12);
  });

  it('generates valid Rule B KaTeX formulas for all 4 presets x orders 1..9', () => {
    for (const meta of TAYLOR_PRESETS) {
      assertRawLatexRuleB(meta.formulaLatex, `taylor.meta.${meta.id}`);
      assertStrictAcademicProse(meta.convergenceNote, `taylor.note.${meta.id}`);
      assertStrictAcademicProse(meta.examTip, `taylor.tip.${meta.id}`);
      for (let n = 1; n <= 9; n += 1) {
        const latex = buildTaylorFormulaLatex(meta.id, n);
        assertRawLatexRuleB(latex, `taylor.formula.${meta.id}.n${n}`);
      }
    }
  });
});

// ============================================================================
// 2. Math II 2D Lab: First-Order ODE Slope Field & RK4 Solver (< 1e-3 Error)
// ============================================================================

describe('Math2dInteractiveLab — First-Order ODE RK4 Accuracy', () => {
  const cases: Array<{
    preset: OdePresetId;
    x0: number;
    y0: number;
    xMin: number;
    xMax: number;
  }> = [
    { preset: 'exp_growth', x0: 0, y0: 0.75, xMin: -2.0, xMax: 2.0 },
    { preset: 'exp_growth', x0: 0.5, y0: -0.9, xMin: -1.5, xMax: 1.8 },
    { preset: 'circle_family', x0: 0, y0: 2.0, xMin: -1.65, xMax: 1.65 },
    { preset: 'circle_family', x0: 0.6, y0: -1.8, xMin: -1.5, xMax: 1.5 },
    { preset: 'logistic', x0: -1.2, y0: 0.16, xMin: -3.5, xMax: 3.5 },
    { preset: 'logistic', x0: 0, y0: 0.5, xMin: -3.5, xMax: 3.5 },
    { preset: 'logistic', x0: -1.0, y0: 1.5, xMin: -2.0, xMax: 3.0 },
    { preset: 'linear_xy', x0: -0.6, y0: 1.4, xMin: -2.5, xMax: 2.5 },
    { preset: 'linear_xy', x0: 1.0, y0: -0.5, xMin: -2.0, xMax: 2.5 },
  ];

  it('matches analytical exact solutions within < 1e-3 across all 4 ODEs', () => {
    for (const tc of cases) {
      const pts = solveOdeRK4(tc.preset, tc.x0, tc.y0, {
        xMin: tc.xMin,
        xMax: tc.xMax,
        step: 0.02,
      });
      expect(pts.length).toBeGreaterThan(20);

      let maxErr = 0;
      for (const pt of pts) {
        const exact = evalOdeExact(tc.preset, pt.x, tc.x0, tc.y0);
        expect(exact).not.toBeNull();
        const err = Math.abs(pt.y - (exact as number));
        if (err > maxErr) maxErr = err;
      }

      expect(
        maxErr,
        `RK4 max error for ${tc.preset} at (${tc.x0}, ${tc.y0}) exceeded 1e-3`
      ).toBeLessThan(1e-3);
    }
  });

  it('builds valid KaTeX general & particular equations for all ODE presets', () => {
    for (const meta of ODE_PRESETS) {
      assertRawLatexRuleB(meta.equationLatex, `ode.eq.${meta.id}`);
      assertRawLatexRuleB(meta.generalLatex, `ode.gen.${meta.id}`);
      assertStrictAcademicProse(meta.examTip, `ode.tip.${meta.id}`);

      const sampleSol = buildOdeSolutionLatex(
        meta.id,
        meta.defaultX0,
        meta.defaultY0
      );
      assertRawLatexRuleB(sampleSol.equationLatex, `ode.sol.eq.${meta.id}`);
      assertRawLatexRuleB(sampleSol.generalLatex, `ode.sol.gen.${meta.id}`);
      assertRawLatexRuleB(sampleSol.particularLatex, `ode.sol.part.${meta.id}`);
    }

    // Equilibrium special cases for Logistic ODE
    const eq0 = buildOdeSolutionLatex('logistic', 0, 0);
    const eq1 = buildOdeSolutionLatex('logistic', 0, 1);
    assertRawLatexRuleB(eq0.particularLatex, 'ode.logistic.eq0');
    assertRawLatexRuleB(eq1.particularLatex, 'ode.logistic.eq1');
  });
});

// ============================================================================
// 3. Math II 2D Lab: Riemann Sum Convergence & Signed Area
// ============================================================================

describe('Math2dInteractiveLab — Riemann Sums & Variable Upper Limit', () => {
  it('converges as partition count N grows from 4 -> 16 -> 48 across all 3 methods', () => {
    const methods: RiemannMethod[] = ['left', 'midpoint', 'trapezoid'];
    const presets: RiemannPresetId[] = ['sin_x', 'quad', 'exp_decay', 'signed_sin'];

    for (const preset of presets) {
      const upper = 2.6;
      for (const method of methods) {
        const r4 = computeRiemannSum(preset, 0, upper, 4, method);
        const r16 = computeRiemannSum(preset, 0, upper, 16, method);
        const r48 = computeRiemannSum(preset, 0, upper, 48, method);

        expect(r4.partitions).toHaveLength(4);
        expect(r48.partitions).toHaveLength(48);
        expect(r16.absError).toBeLessThan(r4.absError);
        expect(r48.absError).toBeLessThan(r16.absError);
      }

      // O(1/N^2) midpoint & trapezoid vastly outperform O(1/N) left rectangle at N=48
      const left48 = computeRiemannSum(preset, 0, upper, 48, 'left');
      const mid48 = computeRiemannSum(preset, 0, upper, 48, 'midpoint');
      const trap48 = computeRiemannSum(preset, 0, upper, 48, 'trapezoid');

      expect(mid48.absError).toBeLessThan(left48.absError);
      expect(trap48.absError).toBeLessThan(left48.absError);
      expect(mid48.absError).toBeLessThan(1e-3);
      expect(trap48.absError).toBeLessThan(2e-3);
    }
  });

  it('computes exact signed area cancellation for sin(t) over [0, 2*pi]', () => {
    const exact = evalRiemannExactIntegral('signed_sin', 0, Math.PI * 2);
    expect(exact).toBeCloseTo(0, 10);
    const trap = computeRiemannSum('signed_sin', 0, Math.PI * 2, 48, 'trapezoid');
    expect(trap.absError).toBeLessThan(1e-10);
  });

  it('validates all Riemann preset KaTeX strings', () => {
    for (const meta of RIEMANN_PRESETS) {
      assertRawLatexRuleB(meta.integrandLatex, `riemann.f.${meta.id}`);
      assertRawLatexRuleB(meta.antiderivativeLatex, `riemann.Phi.${meta.id}`);
      assertStrictAcademicProse(meta.examTip, `riemann.tip.${meta.id}`);
    }
  });
});

// ============================================================================
// 4. NJU Bio: Michaelis-Menten & Lineweaver-Burk 4 Inhibition Modes
// ============================================================================

describe('BioAssayKineticsData — Enzyme Kinetics 4 Inhibition Modes', () => {
  const vmax = 80;
  const km = 4.0;
  const iOverKi = 1.5; // alpha = 2.5

  it('enforces exact Km_app and Vmax_app laws across all 4 inhibition modes', () => {
    const none = computeApparentKinetics({ vmax, km, iOverKi, mode: 'none' });
    expect(none.alpha).toBeCloseTo(1, 10);
    expect(none.vmaxApp).toBeCloseTo(vmax, 10);
    expect(none.kmApp).toBeCloseTo(km, 10);

    // Competitive: Km_app UP, Vmax_app UNCHANGED, y-intercept fixed
    const comp = computeApparentKinetics({
      vmax,
      km,
      iOverKi,
      mode: 'competitive',
    });
    expect(comp.kmApp).toBeGreaterThan(km);
    expect(comp.kmApp).toBeCloseTo(km * (1 + iOverKi), 10);
    expect(comp.vmaxApp).toBeCloseTo(vmax, 10);
    expect(comp.lbYIntercept).toBeCloseTo(none.lbYIntercept, 10);
    expect(comp.lbXIntercept).toBeGreaterThan(none.lbXIntercept); // moves right toward 0
    expect(comp.lbSlope).toBeGreaterThan(none.lbSlope);

    // Pure Non-competitive: Km_app UNCHANGED, Vmax_app DOWN, x-intercept fixed
    const noncomp = computeApparentKinetics({
      vmax,
      km,
      iOverKi,
      mode: 'noncompetitive',
    });
    expect(noncomp.kmApp).toBeCloseTo(km, 10);
    expect(noncomp.vmaxApp).toBeLessThan(vmax);
    expect(noncomp.vmaxApp).toBeCloseTo(vmax / (1 + iOverKi), 10);
    expect(noncomp.lbXIntercept).toBeCloseTo(none.lbXIntercept, 10);
    expect(noncomp.lbYIntercept).toBeGreaterThan(none.lbYIntercept);
    expect(noncomp.lbSlope).toBeGreaterThan(none.lbSlope);

    // Uncompetitive: BOTH Km_app & Vmax_app decrease proportionally -> identical LB slope (parallel lines)
    const uncomp = computeApparentKinetics({
      vmax,
      km,
      iOverKi,
      mode: 'uncompetitive',
    });
    expect(uncomp.kmApp).toBeLessThan(km);
    expect(uncomp.vmaxApp).toBeLessThan(vmax);
    expect(uncomp.kmApp).toBeCloseTo(km / (1 + iOverKi), 10);
    expect(uncomp.vmaxApp).toBeCloseTo(vmax / (1 + iOverKi), 10);
    expect(uncomp.lbSlope).toBeCloseTo(none.lbSlope, 10); // STRICTLY PARALLEL
    expect(uncomp.lbYIntercept).toBeGreaterThan(none.lbYIntercept);
    expect(uncomp.lbXIntercept).toBeLessThan(none.lbXIntercept); // moves left away from 0
  });

  it('satisfies Michaelis-Menten half-max and Lineweaver-Burk reciprocal identities', () => {
    const modes: InhibitionMode[] = [
      'none',
      'competitive',
      'noncompetitive',
      'uncompetitive',
    ];
    for (const mode of modes) {
      const res = computeApparentKinetics({ vmax, km, iOverKi, mode });
      // At [S] = Km_app, v = 0.5 * Vmax_app
      const vHalf = evalMichaelisMentenVelocity(
        res.kmApp,
        res.vmaxApp,
        res.kmApp
      );
      expect(vHalf).toBeCloseTo(res.vmaxApp / 2, 10);

      // For any [S] > 0, 1/v([S]) === LineweaverBurk(1/[S])
      for (const s of [0.5, 2, 5, 16]) {
        const v = evalMichaelisMentenVelocity(s, res.vmaxApp, res.kmApp);
        const invV = evalLineweaverBurk(1 / s, res.vmaxApp, res.kmApp);
        expect(1 / v).toBeCloseTo(invV, 10);
      }
    }
  });

  it('passes strict KaTeX throwOnError + 0 raw ** + 0 Emoji across all 4 mode metadata', () => {
    for (const mode of Object.keys(INHIBITION_MODE_META) as InhibitionMode[]) {
      const m = INHIBITION_MODE_META[mode];
      assertStrictAcademicProse(m.name, `kinetics.${mode}.name`);
      assertStrictAcademicProse(m.bindingTarget, `kinetics.${mode}.binding`);
      assertStrictAcademicProse(m.kmTrend, `kinetics.${mode}.kmTrend`);
      assertStrictAcademicProse(m.vmaxTrend, `kinetics.${mode}.vmaxTrend`);
      assertStrictAcademicProse(m.lbIntersection, `kinetics.${mode}.lbInt`);
      assertRawLatexRuleB(m.formulaLatex, `kinetics.${mode}.formulaLatex`);
      assertStrictAcademicProse(m.equationProse, `kinetics.${mode}.prose`);
      assertStrictAcademicProse(m.classicExamples, `kinetics.${mode}.examples`);
      assertStrictAcademicProse(m.njuExamTip, `kinetics.${mode}.tip`);
      assertStrictAcademicProse(m.flashcardFront, `kinetics.${mode}.fcFront`);
      assertStrictAcademicProse(m.flashcardBack, `kinetics.${mode}.fcBack`);
      assertRawLatexRuleB(m.flashcardLatex, `kinetics.${mode}.fcLatex`);
    }
  });
});

// ============================================================================
// 5. NJU Bio: 12 Experimental Assay Troubleshooting Cases Audit
// ============================================================================

describe('BioAssayKineticsData — 12 Experimental Assay Cases Integrity', () => {
  it('contains exactly 12 unique cases matching 4 WB + 3 PCR + 2 ChIP/Luc + 3 FACS', () => {
    expect(BIO_ASSAY_CASES).toHaveLength(12);

    const counts = {
      western_blot: 0,
      pcr_gel: 0,
      chip_luciferase: 0,
      facs: 0,
    };

    const idSet = new Set<string>();
    const codeSet = new Set<string>();
    const titleSet = new Set<string>();
    const questionSet = new Set<string>();

    for (const c of BIO_ASSAY_CASES) {
      counts[c.category] += 1;
      expect(idSet.has(c.id), `Duplicate id: ${c.id}`).toBe(false);
      expect(codeSet.has(c.code), `Duplicate code: ${c.code}`).toBe(false);
      expect(titleSet.has(c.title), `Duplicate title: ${c.title}`).toBe(false);
      expect(
        questionSet.has(c.question),
        `Duplicate question in: ${c.id}`
      ).toBe(false);

      idSet.add(c.id);
      codeSet.add(c.code);
      titleSet.add(c.title);
      questionSet.add(c.question);

      // 4 distinct options & valid correctIndex
      expect(c.options).toHaveLength(4);
      expect(new Set(c.options).size).toBe(4);
      expect(c.correctIndex).toBeGreaterThanOrEqual(0);
      expect(c.correctIndex).toBeLessThanOrEqual(3);
      expect(c.remediationSteps).toHaveLength(3);
    }

    expect(counts.western_blot).toBe(4);
    expect(counts.pcr_gel).toBe(3);
    expect(counts.chip_luciferase).toBe(2);
    expect(counts.facs).toBe(3);
  });

  it('passes strict KaTeX throwOnError + 0 raw ** + 0 Emoji on every single field of all 12 cases', () => {
    for (const c of BIO_ASSAY_CASES) {
      assertStrictAcademicProse(c.title, `${c.id}.title`);
      assertStrictAcademicProse(c.subtitle, `${c.id}.subtitle`);
      assertStrictAcademicProse(c.question, `${c.id}.question`);
      c.options.forEach((opt, idx) =>
        assertStrictAcademicProse(opt, `${c.id}.option[${idx}]`)
      );
      assertStrictAcademicProse(c.diagnosisSummary, `${c.id}.diagnosisSummary`);
      assertStrictAcademicProse(c.explanation, `${c.id}.explanation`);
      c.remediationSteps.forEach((step, idx) =>
        assertStrictAcademicProse(step, `${c.id}.remediation[${idx}]`)
      );
      assertStrictAcademicProse(c.visualSpec.caption, `${c.id}.caption`);
      assertStrictAcademicProse(c.flashcardFront, `${c.id}.flashcardFront`);
      assertStrictAcademicProse(c.flashcardBack, `${c.id}.flashcardBack`);
      if (c.flashcardLatex) {
        assertRawLatexRuleB(c.flashcardLatex, `${c.id}.flashcardLatex`);
      }
    }
  });
});

// ============================================================================
// 6. Architectural Guard: Strict Lazy-Loading & Zero Three.js in Math2D
// ============================================================================

describe('CurriculumView & Math2dInteractiveLab Architectural Hygiene', () => {
  const root = process.cwd();

  it('strictly lazy-loads both new labs in CurriculumView without static eager imports', () => {
    const src = fs.readFileSync(
      path.join(root, 'src/components/curriculum/CurriculumView.tsx'),
      'utf8'
    );
    expect(src).toContain("import('../lab3d/Math2dInteractiveLab')");
    expect(src).toContain("import('./BioAssayKineticsLab')");
    expect(src).toContain('data-lab3d-subtab="math2d"');
    expect(src).toContain('data-bio-lab-subtab="assay_kinetics"');

    // Must not statically import either lab at top level
    expect(/^import\s+.*Math2dInteractiveLab/m.test(src)).toBe(false);
    expect(/^import\s+.*BioAssayKineticsLab/m.test(src)).toBe(false);
  });

  it('keeps Math2dInteractiveLab 100% free of Three.js / WebGL dependencies', () => {
    const src = fs.readFileSync(
      path.join(root, 'src/components/lab3d/Math2dInteractiveLab.tsx'),
      'utf8'
    );
    expect(/from\s+['"]three['"]/.test(src)).toBe(false);
    expect(/WebGLRenderer/.test(src)).toBe(false);
  });
});
