import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  BookmarkSimple,
  ChartLine,
  CheckCircle,
  Crosshair,
  Function as FunctionIcon,
  Info,
  Pause,
  Play,
  Sigma,
  Sliders,
  Waves,
} from '@phosphor-icons/react';
import { useStudyStore } from '../../store/useStudyStore';
import type { ThemeMode } from '../../types';
import { MathText } from '../common/MathText';

// ============================================================================
// Pure Mathematical Computation Exports (Verified in math2dBioAssay.test.ts)
// ============================================================================

export type Math2dExperimentId = 'taylor' | 'ode' | 'riemann';
export type TaylorPresetId = 'sin' | 'exp' | 'ln1p' | 'inv1m';
export type OdePresetId = 'exp_growth' | 'circle_family' | 'logistic' | 'linear_xy';
export type RiemannMethod = 'left' | 'midpoint' | 'trapezoid';
export type RiemannPresetId = 'sin_x' | 'quad' | 'exp_decay' | 'signed_sin';

export interface TaylorPresetMeta {
  id: TaylorPresetId;
  label: string;
  formulaLatex: string;
  convergenceNote: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  x0Min: number;
  x0Max: number;
  defaultX0: number;
  convergenceInterval: [number, number] | null;
  asymptoteX: number | null;
  examTip: string;
}

export interface OdePresetMeta {
  id: OdePresetId;
  label: string;
  badge: string;
  equationLatex: string;
  generalLatex: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  defaultX0: number;
  defaultY0: number;
  equilibriaY: number[];
  quickPoints: Array<{ label: string; x0: number; y0: number }>;
  examTip: string;
}

export interface RiemannPresetMeta {
  id: RiemannPresetId;
  label: string;
  integrandLatex: string;
  antiderivativeLatex: string;
  a: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  defaultUpperX: number;
  examTip: string;
}

export interface TaylorErrorMetrics {
  exact: number;
  approx: number;
  absError: number;
  lagrangeBound: number | null;
  peanoOrder: number;
}

export interface OdePoint {
  x: number;
  y: number;
}

export interface RiemannPartition {
  x0: number;
  x1: number;
  sampleX: number;
  y0: number;
  y1: number;
  height: number;
  area: number;
}

export interface RiemannSumResult {
  approx: number;
  exact: number;
  absError: number;
  relError: number;
  stepWidth: number;
  partitions: RiemannPartition[];
}

export const TAYLOR_PRESETS: TaylorPresetMeta[] = [
  {
    id: 'sin',
    label: 'sin x',
    formulaLatex: 'f(x) = \\sin x',
    convergenceNote: '收敛域 $(-\\infty, +\\infty)$，奇函数仅保留奇次项',
    xMin: -6.4,
    xMax: 6.4,
    yMin: -2.8,
    yMax: 2.8,
    x0Min: -3.2,
    x0Max: 3.2,
    defaultX0: 1.5,
    convergenceInterval: null,
    asymptoteX: null,
    examTip:
      '数二高频极限 $x - \\sin x \\sim \\frac{1}{6}x^3$ 与 $\\sin x - \\tan x \\sim -\\frac{1}{2}x^3$ 的根源就是三阶迈克劳林展开；展开阶数必须与分母最高阶严格对齐。',
  },
  {
    id: 'exp',
    label: 'e^x',
    formulaLatex: 'f(x) = e^x',
    convergenceNote: '收敛域 $(-\\infty, +\\infty)$，各阶导数在 $0$ 处恒为 $1$',
    xMin: -3.4,
    xMax: 3.4,
    yMin: -1.4,
    yMax: 8.6,
    x0Min: -2.4,
    x0Max: 2.2,
    defaultX0: 1.25,
    convergenceInterval: null,
    asymptoteX: null,
    examTip:
      '拉格朗日余项 $R_n(x) = \\frac{e^\\xi}{(n+1)!}x^{n+1}$ 常用于不等式证明：例如 $x > 0$ 时 $e^x > 1 + x + \\frac{x^2}{2}$ 一目了然。',
  },
  {
    id: 'ln1p',
    label: 'ln(1+x)',
    formulaLatex: 'f(x) = \\ln(1+x)',
    convergenceNote: '收敛区间 $(-1, 1]$，$x = -1$ 为垂直渐近线，$x > 1$ 时多项式发散',
    xMin: -1.45,
    xMax: 2.55,
    yMin: -2.4,
    yMax: 1.9,
    x0Min: -0.82,
    x0Max: 1.35,
    defaultX0: 0.72,
    convergenceInterval: [-1, 1],
    asymptoteX: -1,
    examTip:
      '拖动 $x_0$ 越过 $1$ 可直观看到：收敛半径 $R=1$ 之外即使提高阶数 $n$，泰勒多项式反而剧烈震荡发散，这是数二泰勒边界判别的直觉锚点。',
  },
  {
    id: 'inv1m',
    label: '1/(1-x)',
    formulaLatex: 'f(x) = \\frac{1}{1-x}',
    convergenceNote: '几何级数收敛区间 $(-1, 1)$，$x = 1$ 为垂直渐近线',
    xMin: -2.0,
    xMax: 2.0,
    yMin: -2.6,
    yMax: 5.4,
    x0Min: -0.85,
    x0Max: 0.78,
    defaultX0: 0.58,
    convergenceInterval: [-1, 1],
    asymptoteX: 1,
    examTip:
      '精确余项恒为 $R_n(x) = \\frac{x^{n+1}}{1-x}$；当 $|x| < 1$ 时随 $n$ 增大按等比速率趋零，把 $x$ 换为 $-x^2$ 即可秒得 $\\frac{1}{1+x^2}$ 与 $\\arctan x$ 展开。',
  },
];

export const ODE_PRESETS: OdePresetMeta[] = [
  {
    id: 'exp_growth',
    label: "y' = y",
    badge: '可分离变量 · 指数增长',
    equationLatex: "y' = y",
    generalLatex: 'y = C e^x',
    xMin: -3.0,
    xMax: 3.0,
    yMin: -3.2,
    yMax: 3.2,
    defaultX0: 0.0,
    defaultY0: 0.75,
    equilibriaY: [0],
    quickPoints: [
      { label: '正初值 (0, 0.75)', x0: 0, y0: 0.75 },
      { label: '负初值 (0, -0.6)', x0: 0, y0: -0.6 },
      { label: '右移初值 (1, 1.2)', x0: 1, y0: 1.2 },
    ],
    examTip:
      '最简一阶线性齐次方程：斜率仅由纵坐标 $y$ 决定，同一水平线上所有方向场短线段斜率完全相同，积分曲线簇沿 $x$ 轴平移不变。',
  },
  {
    id: 'circle_family',
    label: "y' = -x/y",
    badge: '隐式积分圆族 · 正交轨线',
    equationLatex: "y' = -\\frac{x}{y}",
    generalLatex: 'x^2 + y^2 = C',
    xMin: -3.2,
    xMax: 3.2,
    yMin: -3.2,
    yMax: 3.2,
    defaultX0: 0.0,
    defaultY0: 1.9,
    equilibriaY: [],
    quickPoints: [
      { label: '上半圆 (0, 1.9)', x0: 0, y0: 1.9 },
      { label: '下半圆 (0.8, -1.6)', x0: 0.8, y0: -1.6 },
      { label: '大圆 (-1.2, 1.8)', x0: -1.2, y0: 1.8 },
    ],
    examTip:
      '分离变量得 $y\\,dy = -x\\,dx$，通解为同心圆簇 $x^2 + y^2 = C$，与过原点的射线族 $y = kx$ 处处正交；在 $y = 0$ 处切线竖直（斜率发散）。',
  },
  {
    id: 'logistic',
    label: "y' = y(1-y)",
    badge: 'Logistic 生物种群增长',
    equationLatex: "y' = y(1 - y)",
    generalLatex: 'y(x) = \\frac{1}{1 + C e^{-x}}',
    xMin: -4.2,
    xMax: 4.2,
    yMin: -0.45,
    yMax: 1.85,
    defaultX0: -1.2,
    defaultY0: 0.16,
    equilibriaY: [0, 1],
    quickPoints: [
      { label: 'S型增长 (-1.2, 0.16)', x0: -1.2, y0: 0.16 },
      { label: '最大增速拐点 (0, 0.5)', x0: 0, y0: 0.5 },
      { label: '环境超载回落 (-1.5, 1.55)', x0: -1.5, y0: 1.55 },
    ],
    examTip:
      '数二伯努利/可分离变量方程与南大生态学种群增长的双重桥梁：$y = 0$ 为不稳定平衡点，$y = 1$（环境容纳量 $K$）为稳定平衡点，$y = 1/2$ 处增速 $y\'$ 达峰值且出现拐点。',
  },
  {
    id: 'linear_xy',
    label: "y' = x - y",
    badge: '一阶非齐次线性方程',
    equationLatex: "y' + y = x",
    generalLatex: 'y = x - 1 + C e^{-x}',
    xMin: -3.2,
    xMax: 3.2,
    yMin: -3.2,
    yMax: 3.2,
    defaultX0: -0.6,
    defaultY0: 1.4,
    equilibriaY: [],
    quickPoints: [
      { label: '上方衰减 (-0.6, 1.4)', x0: -0.6, y0: 1.4 },
      { label: '渐近直线 (1, 0)', x0: 1, y0: 0 },
      { label: '下方贴近 (-0.8, -2.1)', x0: -0.8, y0: -2.1 },
    ],
    examTip:
      '标准积分因子 $e^{\\int 1\\,dx} = e^x$ 求解得 $y = x - 1 + Ce^{-x}$；无论初值 $(x_0, y_0)$ 取在何处，当 $x \\to +\\infty$ 时所有特解都以指数速率收敛到斜渐近线 $y = x - 1$。',
  },
];

export const RIEMANN_PRESETS: RiemannPresetMeta[] = [
  {
    id: 'sin_x',
    label: 'sin t + 1.2',
    integrandLatex: 'f(t) = \\sin t + 1.2',
    antiderivativeLatex: '\\Phi(x) = \\int_0^x (\\sin t + 1.2)\\,dt = 1 - \\cos x + 1.2x',
    a: 0,
    xMin: -0.4,
    xMax: 6.55,
    yMin: -0.5,
    yMax: 2.65,
    defaultUpperX: 4.2,
    examTip:
      '拖动上限 $x$ 观察右侧边界竖线高度 $f(x)$：变限积分导数 $\\Phi\'(x) = f(x)$ 的几何意义正是扫掠面积对上限的瞬时增长率。',
  },
  {
    id: 'quad',
    label: '0.35t^2 + 0.4',
    integrandLatex: 'f(t) = 0.35t^2 + 0.4',
    antiderivativeLatex: '\\Phi(x) = \\int_0^x (0.35t^2 + 0.4)\\,dt = \\frac{7}{60}x^3 + 0.4x',
    a: 0,
    xMin: -0.35,
    xMax: 3.7,
    yMin: -0.45,
    yMax: 5.0,
    defaultUpperX: 2.6,
    examTip:
      '对单调递增的凸函数 $f(t)$，左矩形法恒低估、梯形法恒高估、中点矩形法恒微幅低估，且中点法误差约为梯形法的一半，直观体现 $O(1/N^2)$ 收敛优势。',
  },
  {
    id: 'exp_decay',
    label: '2e^(-0.5t)',
    integrandLatex: 'f(t) = 2e^{-0.5t}',
    antiderivativeLatex: '\\Phi(x) = \\int_0^x 2e^{-0.5t}\\,dt = 4\\bigl(1 - e^{-0.5x}\\bigr)',
    a: 0,
    xMin: -0.4,
    xMax: 5.0,
    yMin: -0.4,
    yMax: 2.45,
    defaultUpperX: 3.2,
    examTip:
      '当上限 $x \\to +\\infty$ 时面积收敛到有限值 $4$，直接衔接数二无穷限反常积分 $\\int_0^{+\\infty} 2e^{-0.5t}\\,dt = 4$ 的收敛直观。',
  },
  {
    id: 'signed_sin',
    label: 'sin t (有向面积)',
    integrandLatex: 'f(t) = \\sin t',
    antiderivativeLatex: '\\Phi(x) = \\int_0^x \\sin t\\,dt = 1 - \\cos x',
    a: 0,
    xMin: -0.4,
    xMax: 6.55,
    yMin: -1.35,
    yMax: 1.45,
    defaultUpperX: 4.5,
    examTip:
      '定积分求的是代数有向面积：$t \\in (\\pi, 2\\pi)$ 段位于 $x$ 轴下方贡献负面积（绯红填充），当 $x = 2\\pi$ 时正负完全抵消 $\\Phi(2\\pi) = 0$。',
  },
];

function factorial(k: number): number {
  let acc = 1;
  for (let i = 2; i <= k; i += 1) {
    acc *= i;
  }
  return acc;
}

export function evalTaylorTarget(preset: TaylorPresetId, x: number): number {
  switch (preset) {
    case 'sin':
      return Math.sin(x);
    case 'exp':
      return Math.exp(x);
    case 'ln1p':
      return x > -1 ? Math.log(1 + x) : Number.NaN;
    case 'inv1m':
      return Math.abs(1 - x) > 1e-9 ? 1 / (1 - x) : Number.NaN;
  }
}

export function evalTaylorPoly(
  preset: TaylorPresetId,
  x: number,
  order: number
): number {
  const n = Math.max(1, Math.min(15, Math.floor(order)));
  let sum = 0;
  switch (preset) {
    case 'sin': {
      for (let k = 1; k <= n; k += 2) {
        const sign = ((k - 1) / 2) % 2 === 0 ? 1 : -1;
        sum += (sign * Math.pow(x, k)) / factorial(k);
      }
      return sum;
    }
    case 'exp': {
      for (let k = 0; k <= n; k += 1) {
        sum += Math.pow(x, k) / factorial(k);
      }
      return sum;
    }
    case 'ln1p': {
      for (let k = 1; k <= n; k += 1) {
        const sign = k % 2 === 1 ? 1 : -1;
        sum += (sign * Math.pow(x, k)) / k;
      }
      return sum;
    }
    case 'inv1m': {
      for (let k = 0; k <= n; k += 1) {
        sum += Math.pow(x, k);
      }
      return sum;
    }
  }
}

export function computeTaylorError(
  preset: TaylorPresetId,
  x0: number,
  order: number
): TaylorErrorMetrics {
  const n = Math.max(1, Math.min(15, Math.floor(order)));
  const exact = evalTaylorTarget(preset, x0);
  const approx = evalTaylorPoly(preset, x0, n);
  const absError = Number.isFinite(exact) ? Math.abs(exact - approx) : Number.NaN;

  let lagrangeBound: number | null = null;
  const absX = Math.abs(x0);
  switch (preset) {
    case 'sin':
      lagrangeBound = Math.pow(absX, n + 1) / factorial(n + 1);
      break;
    case 'exp':
      lagrangeBound =
        (Math.exp(Math.max(0, x0)) * Math.pow(absX, n + 1)) / factorial(n + 1);
      break;
    case 'ln1p':
      if (x0 > -1) {
        const minDenom = 1 + Math.min(0, x0);
        lagrangeBound =
          Math.pow(absX, n + 1) / ((n + 1) * Math.pow(minDenom, n + 1));
      }
      break;
    case 'inv1m':
      if (x0 < 1) {
        const minDenom = 1 - Math.max(0, x0);
        lagrangeBound = Math.pow(absX, n + 1) / Math.pow(minDenom, n + 1);
      }
      break;
  }

  return {
    exact,
    approx,
    absError,
    lagrangeBound,
    peanoOrder: n,
  };
}

export function buildTaylorFormulaLatex(
  preset: TaylorPresetId,
  order: number
): string {
  const n = Math.max(1, Math.min(9, Math.floor(order)));
  const terms: string[] = [];

  if (preset === 'sin') {
    for (let k = 1; k <= n; k += 2) {
      const sign = ((k - 1) / 2) % 2 === 0 ? '+' : '-';
      const body = k === 1 ? 'x' : `\\frac{x^{${k}}}{${k}!}`;
      terms.push(terms.length === 0 ? body : `${sign} ${body}`);
    }
    return `P_{${n}}(x) = ${terms.join(' ')} + o(x^{${n}})`;
  }

  if (preset === 'exp') {
    for (let k = 0; k <= n; k += 1) {
      let body: string;
      if (k === 0) body = '1';
      else if (k === 1) body = 'x';
      else body = `\\frac{x^{${k}}}{${k}!}`;
      terms.push(terms.length === 0 ? body : `+ ${body}`);
    }
    return `P_{${n}}(x) = ${terms.join(' ')} + o(x^{${n}})`;
  }

  if (preset === 'ln1p') {
    for (let k = 1; k <= n; k += 1) {
      const sign = k % 2 === 1 ? '+' : '-';
      const body = k === 1 ? 'x' : `\\frac{x^{${k}}}{${k}}`;
      terms.push(terms.length === 0 ? body : `${sign} ${body}`);
    }
    return `P_{${n}}(x) = ${terms.join(' ')} + o(x^{${n}})`;
  }

  // inv1m
  for (let k = 0; k <= n; k += 1) {
    const body = k === 0 ? '1' : k === 1 ? 'x' : `x^{${k}}`;
    terms.push(terms.length === 0 ? body : `+ ${body}`);
  }
  return `P_{${n}}(x) = ${terms.join(' ')} + o(x^{${n}})`;
}

export function evalOdeSlope(
  preset: OdePresetId,
  x: number,
  y: number
): number | null {
  switch (preset) {
    case 'exp_growth':
      return y;
    case 'circle_family':
      if (Math.abs(y) < 1e-4) return null;
      return -x / y;
    case 'logistic':
      return y * (1 - y);
    case 'linear_xy':
      return x - y;
  }
}

export function evalOdeExact(
  preset: OdePresetId,
  x: number,
  x0: number,
  y0: number
): number | null {
  switch (preset) {
    case 'exp_growth':
      return y0 * Math.exp(x - x0);
    case 'circle_family': {
      const r2 = x0 * x0 + y0 * y0;
      const diff = r2 - x * x;
      if (diff < 0 || Math.abs(y0) < 1e-6) return null;
      const sign = y0 >= 0 ? 1 : -1;
      return sign * Math.sqrt(diff);
    }
    case 'logistic': {
      if (Math.abs(y0) < 1e-12) return 0;
      if (Math.abs(y0 - 1) < 1e-12) return 1;
      const denom = y0 + (1 - y0) * Math.exp(-(x - x0));
      if (Math.abs(denom) < 1e-9) return null;
      return y0 / denom;
    }
    case 'linear_xy': {
      const c = (y0 - x0 + 1) * Math.exp(x0);
      return x - 1 + c * Math.exp(-x);
    }
  }
}

export function solveOdeRK4(
  preset: OdePresetId,
  x0: number,
  y0: number,
  options?: {
    xMin?: number;
    xMax?: number;
    step?: number;
    yBound?: number;
  }
): OdePoint[] {
  const xMin = options?.xMin ?? -4;
  const xMax = options?.xMax ?? 4;
  const step = Math.max(0.002, Math.min(0.1, options?.step ?? 0.02));
  const yBound = options?.yBound ?? 12;

  const integrate = (direction: 1 | -1): OdePoint[] => {
    const pts: OdePoint[] = [];
    let cx = x0;
    let cy = y0;
    const h = direction * step;
    const maxSteps = Math.ceil(Math.abs((direction > 0 ? xMax : xMin) - x0) / step) + 2;

    for (let i = 0; i < maxSteps; i += 1) {
      if (direction > 0 && cx >= xMax) break;
      if (direction < 0 && cx <= xMin) break;

      const remaining = (direction > 0 ? xMax : xMin) - cx;
      const dt = Math.abs(remaining) < Math.abs(h) ? remaining : h;
      if (Math.abs(dt) < 1e-9) break;

      if (preset === 'circle_family' && Math.abs(cy) < 0.04) break;

      const k1 = evalOdeSlope(preset, cx, cy);
      if (k1 === null || !Number.isFinite(k1) || Math.abs(k1) > 120) break;

      const k2 = evalOdeSlope(preset, cx + dt * 0.5, cy + dt * 0.5 * k1);
      if (k2 === null || !Number.isFinite(k2) || Math.abs(k2) > 120) break;

      const k3 = evalOdeSlope(preset, cx + dt * 0.5, cy + dt * 0.5 * k2);
      if (k3 === null || !Number.isFinite(k3) || Math.abs(k3) > 120) break;

      const k4 = evalOdeSlope(preset, cx + dt, cy + dt * k3);
      if (k4 === null || !Number.isFinite(k4) || Math.abs(k4) > 120) break;

      const nx = cx + dt;
      const ny = cy + (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4);

      if (!Number.isFinite(ny) || Math.abs(ny) > yBound) break;
      if (preset === 'circle_family' && cy * ny <= 0) break;

      cx = nx;
      cy = ny;
      pts.push({ x: cx, y: cy });
    }
    return pts;
  };

  const backward = integrate(-1).reverse();
  const forward = integrate(1);
  return [...backward, { x: x0, y: y0 }, ...forward];
}

function fmtSigned(val: number, digits = 2): string {
  const fixed = Math.abs(val) < 1e-9 ? 0 : val;
  return fixed.toFixed(digits);
}

export function buildOdeSolutionLatex(
  preset: OdePresetId,
  x0: number,
  y0: number
): { equationLatex: string; generalLatex: string; particularLatex: string } {
  const x0Abs = Math.abs(x0).toFixed(2);
  const shiftExpr =
    Math.abs(x0) < 0.005
      ? 'x'
      : x0 > 0
        ? `x - ${x0Abs}`
        : `x + ${x0Abs}`;

  switch (preset) {
    case 'exp_growth': {
      const c = y0 * Math.exp(-x0);
      return {
        equationLatex: "y' = y",
        generalLatex: 'y = C e^{x}',
        particularLatex: `y(x) = ${fmtSigned(y0)} e^{${shiftExpr}} \\approx ${fmtSigned(c)} e^{x}`,
      };
    }
    case 'circle_family': {
      const r2 = x0 * x0 + y0 * y0;
      const r = Math.sqrt(r2);
      return {
        equationLatex: "y' = -\\frac{x}{y}",
        generalLatex: 'x^2 + y^2 = C',
        particularLatex: `x^2 + y^2 = ${fmtSigned(r2)} \\quad (R = ${fmtSigned(r)})`,
      };
    }
    case 'logistic': {
      if (Math.abs(y0) < 0.005) {
        return {
          equationLatex: "y' = y(1-y)",
          generalLatex: 'y(x) = \\frac{1}{1 + C e^{-x}}',
          particularLatex: 'y(x) \\equiv 0 \\quad (\\text{零平衡解})',
        };
      }
      if (Math.abs(y0 - 1) < 0.005) {
        return {
          equationLatex: "y' = y(1-y)",
          generalLatex: 'y(x) = \\frac{1}{1 + C e^{-x}}',
          particularLatex: 'y(x) \\equiv 1 \\quad (\\text{环境容纳量平衡解})',
        };
      }
      const cVal = ((1 - y0) / y0) * Math.exp(x0);
      const signStr = cVal >= 0 ? '+' : '-';
      return {
        equationLatex: "y' = y(1-y)",
        generalLatex: 'y(x) = \\frac{1}{1 + C e^{-x}}',
        particularLatex: `y(x) = \\frac{1}{1 ${signStr} ${Math.abs(cVal).toFixed(2)} e^{-x}}`,
      };
    }
    case 'linear_xy': {
      const c = (y0 - x0 + 1) * Math.exp(x0);
      const signStr = c >= 0 ? '+' : '-';
      return {
        equationLatex: "y' + y = x",
        generalLatex: 'y = x - 1 + C e^{-x}',
        particularLatex: `y(x) = x - 1 ${signStr} ${Math.abs(c).toFixed(2)} e^{-x}`,
      };
    }
  }
}

export function evalRiemannIntegrand(
  preset: RiemannPresetId,
  t: number
): number {
  switch (preset) {
    case 'sin_x':
      return Math.sin(t) + 1.2;
    case 'quad':
      return 0.35 * t * t + 0.4;
    case 'exp_decay':
      return 2 * Math.exp(-0.5 * t);
    case 'signed_sin':
      return Math.sin(t);
  }
}

export function evalRiemannExactIntegral(
  preset: RiemannPresetId,
  a: number,
  b: number
): number {
  const antiderivative = (x: number): number => {
    switch (preset) {
      case 'sin_x':
        return -Math.cos(x) + 1.2 * x;
      case 'quad':
        return (0.35 / 3) * x * x * x + 0.4 * x;
      case 'exp_decay':
        return -4 * Math.exp(-0.5 * x);
      case 'signed_sin':
        return -Math.cos(x);
    }
  };
  return antiderivative(b) - antiderivative(a);
}

export function computeRiemannSum(
  preset: RiemannPresetId,
  a: number,
  b: number,
  n: number,
  method: RiemannMethod
): RiemannSumResult {
  const count = Math.max(1, Math.min(256, Math.floor(n)));
  const dx = (b - a) / count;
  const partitions: RiemannPartition[] = [];
  let approx = 0;

  for (let i = 0; i < count; i += 1) {
    const x0 = a + i * dx;
    const x1 = x0 + dx;
    const y0 = evalRiemannIntegrand(preset, x0);
    const y1 = evalRiemannIntegrand(preset, x1);

    let sampleX = x0;
    let height = y0;
    let area = 0;

    if (method === 'left') {
      sampleX = x0;
      height = y0;
      area = y0 * dx;
    } else if (method === 'midpoint') {
      sampleX = 0.5 * (x0 + x1);
      height = evalRiemannIntegrand(preset, sampleX);
      area = height * dx;
    } else {
      sampleX = 0.5 * (x0 + x1);
      height = 0.5 * (y0 + y1);
      area = height * dx;
    }

    approx += area;
    partitions.push({ x0, x1, sampleX, y0, y1, height, area });
  }

  const exact = evalRiemannExactIntegral(preset, a, b);
  const absError = Math.abs(approx - exact);
  const relError = Math.abs(exact) > 1e-9 ? absError / Math.abs(exact) : absError;

  return {
    approx,
    exact,
    absError,
    relError,
    stepWidth: dx,
    partitions,
  };
}

// ============================================================================
// Theme-Reactive Botanical Canvas Palette
// ============================================================================

interface CanvasThemePalette {
  bg: string;
  grid: string;
  gridStrong: string;
  axis: string;
  axisLabel: string;
  primaryCurve: string;
  secondaryCurve: string;
  errorStroke: string;
  slopeSegment: string;
  slopeAccent: string;
  positiveFill: string;
  positiveStroke: string;
  negativeFill: string;
  negativeStroke: string;
  convergenceFill: string;
  asymptoteStroke: string;
  pointFill: string;
  pointRing: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
}

function getCanvasPalette(isDark: boolean): CanvasThemePalette {
  if (isDark) {
    return {
      bg: '#101B16',
      grid: 'rgba(140, 166, 154, 0.13)',
      gridStrong: 'rgba(140, 166, 154, 0.24)',
      axis: '#7D9B8E',
      axisLabel: '#A8C2B6',
      primaryCurve: '#3FD09B',
      secondaryCurve: '#E8A845',
      errorStroke: '#F27474',
      slopeSegment: 'rgba(140, 178, 160, 0.45)',
      slopeAccent: '#5AD4A4',
      positiveFill: 'rgba(46, 168, 123, 0.28)',
      positiveStroke: '#3FD09B',
      negativeFill: 'rgba(235, 100, 100, 0.28)',
      negativeStroke: '#F27474',
      convergenceFill: 'rgba(46, 168, 123, 0.09)',
      asymptoteStroke: 'rgba(242, 116, 116, 0.65)',
      pointFill: '#101B16',
      pointRing: '#EBF3EF',
      tooltipBg: 'rgba(20, 32, 27, 0.94)',
      tooltipBorder: '#2D483C',
      tooltipText: '#EBF3EF',
    };
  }
  return {
    bg: '#FAFDFB',
    grid: 'rgba(82, 102, 94, 0.10)',
    gridStrong: 'rgba(82, 102, 94, 0.20)',
    axis: '#496359',
    axisLabel: '#52665E',
    primaryCurve: '#1B7F5C',
    secondaryCurve: '#C47110',
    errorStroke: '#C43131',
    slopeSegment: 'rgba(65, 96, 84, 0.38)',
    slopeAccent: '#1B7F5C',
    positiveFill: 'rgba(27, 127, 92, 0.20)',
    positiveStroke: '#1B7F5C',
    negativeFill: 'rgba(196, 49, 49, 0.19)',
    negativeStroke: '#C43131',
    convergenceFill: 'rgba(27, 127, 92, 0.065)',
    asymptoteStroke: 'rgba(196, 49, 49, 0.58)',
    pointFill: '#FFFFFF',
    pointRing: '#14241E',
    tooltipBg: 'rgba(255, 255, 255, 0.95)',
    tooltipBorder: '#C6D4CB',
    tooltipText: '#14241E',
  };
}

function readDocumentTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

interface PlotViewport {
  width: number;
  height: number;
  padL: number;
  padR: number;
  padT: number;
  padB: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

function makeCoordTransforms(vp: PlotViewport) {
  const plotW = Math.max(10, vp.width - vp.padL - vp.padR);
  const plotH = Math.max(10, vp.height - vp.padT - vp.padB);
  const toPx = (x: number) =>
    vp.padL + ((x - vp.xMin) / (vp.xMax - vp.xMin)) * plotW;
  const toPy = (y: number) =>
    vp.padT + ((vp.yMax - y) / (vp.yMax - vp.yMin)) * plotH;
  const fromPx = (px: number) =>
    vp.xMin + ((px - vp.padL) / plotW) * (vp.xMax - vp.xMin);
  const fromPy = (py: number) =>
    vp.yMax - ((py - vp.padT) / plotH) * (vp.yMax - vp.yMin);
  return { plotW, plotH, toPx, toPy, fromPx, fromPy };
}

function pickTickStep(span: number): number {
  const raw = span / 6;
  if (raw <= 0.25) return 0.2;
  if (raw <= 0.6) return 0.5;
  if (raw <= 1.2) return 1;
  if (raw <= 2.4) return 2;
  return 5;
}

function drawAxesAndGrid(
  ctx: CanvasRenderingContext2D,
  vp: PlotViewport,
  palette: CanvasThemePalette,
  xAxisTitle = 'x',
  yAxisTitle = 'y'
) {
  const { toPx, toPy, plotW, plotH } = makeCoordTransforms(vp);

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, vp.width, vp.height);

  // Subtle frame
  ctx.strokeStyle = palette.gridStrong;
  ctx.lineWidth = 1;
  ctx.strokeRect(vp.padL, vp.padT, plotW, plotH);

  const stepX = pickTickStep(vp.xMax - vp.xMin);
  const stepY = pickTickStep(vp.yMax - vp.yMin);

  ctx.font =
    '11px "JetBrains Mono", "SF Mono", Menlo, Consolas, ui-monospace, monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';

  const startX = Math.ceil(vp.xMin / stepX) * stepX;
  for (let x = startX; x <= vp.xMax + 1e-6; x += stepX) {
    const px = toPx(x);
    ctx.beginPath();
    ctx.strokeStyle = Math.abs(x) < 1e-6 ? palette.axis : palette.grid;
    ctx.lineWidth = Math.abs(x) < 1e-6 ? 1.4 : 1;
    ctx.moveTo(px, vp.padT);
    ctx.lineTo(px, vp.padT + plotH);
    ctx.stroke();

    const label = Math.abs(x) < 1e-6 ? '0' : Number(x.toFixed(1)).toString();
    ctx.fillStyle = palette.axisLabel;
    ctx.fillText(label, px, vp.padT + plotH + 6);
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const startY = Math.ceil(vp.yMin / stepY) * stepY;
  for (let y = startY; y <= vp.yMax + 1e-6; y += stepY) {
    const py = toPy(y);
    ctx.beginPath();
    ctx.strokeStyle = Math.abs(y) < 1e-6 ? palette.axis : palette.grid;
    ctx.lineWidth = Math.abs(y) < 1e-6 ? 1.4 : 1;
    ctx.moveTo(vp.padL, py);
    ctx.lineTo(vp.padL + plotW, py);
    ctx.stroke();

    const label = Math.abs(y) < 1e-6 ? '0' : Number(y.toFixed(1)).toString();
    ctx.fillStyle = palette.axisLabel;
    ctx.fillText(label, vp.padL - 7, py);
  }

  // Axis arrowheads & titles
  ctx.fillStyle = palette.axisLabel;
  ctx.font =
    '600 11px "PingFang SC", "Microsoft YaHei", -apple-system, sans-serif';
  if (vp.yMin <= 0 && vp.yMax >= 0) {
    const y0 = toPy(0);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(xAxisTitle, vp.padL + plotW - 4, y0 - 5);
  }
  if (vp.xMin <= 0 && vp.xMax >= 0) {
    const x0 = toPx(0);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(yAxisTitle, x0 + 6, vp.padT + 4);
  }
}

function strokeSampledCurve(
  ctx: CanvasRenderingContext2D,
  vp: PlotViewport,
  fn: (x: number) => number,
  color: string,
  lineWidth: number,
  dash?: number[]
) {
  const { toPx, toPy, plotW } = makeCoordTransforms(vp);
  const samples = Math.max(240, Math.round(plotW * 1.1));
  ctx.save();
  ctx.beginPath();
  ctx.rect(vp.padL, vp.padT, plotW, vp.height - vp.padT - vp.padB);
  ctx.clip();

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dash) ctx.setLineDash(dash);

  let penDown = false;
  let prevPy = 0;
  for (let i = 0; i <= samples; i += 1) {
    const x = vp.xMin + (i / samples) * (vp.xMax - vp.xMin);
    const y = fn(x);
    if (!Number.isFinite(y) || y < vp.yMin - 20 || y > vp.yMax + 20) {
      if (penDown) {
        ctx.stroke();
        penDown = false;
      }
      continue;
    }
    const px = toPx(x);
    const py = toPy(y);
    if (penDown && Math.abs(py - prevPy) > vp.height * 0.9) {
      ctx.stroke();
      penDown = false;
    }
    if (!penDown) {
      ctx.beginPath();
      ctx.moveTo(px, py);
      penDown = true;
    } else {
      ctx.lineTo(px, py);
    }
    prevPy = py;
  }
  if (penDown) ctx.stroke();
  ctx.restore();
}

// ============================================================================
// Main Interactive Component (Zero WebGL / Zero Three.js)
// ============================================================================

export const Math2dInteractiveLab: React.FC = () => {
  const { saveAiSnippetToFlashcard } = useStudyStore();

  const [experiment, setExperiment] = useState<Math2dExperimentId>('taylor');
  const [theme, setTheme] = useState<ThemeMode>(() => readDocumentTheme());

  // Experiment 1: Taylor
  const [taylorPresetId, setTaylorPresetId] = useState<TaylorPresetId>('sin');
  const [taylorOrder, setTaylorOrder] = useState<number>(3);
  const [taylorX0, setTaylorX0] = useState<number>(1.5);
  const [taylorPlaying, setTaylorPlaying] = useState<boolean>(false);

  // Experiment 2: ODE Slope Field & RK4
  const [odePresetId, setOdePresetId] = useState<OdePresetId>('logistic');
  const [odeX0, setOdeX0] = useState<number>(-1.2);
  const [odeY0, setOdeY0] = useState<number>(0.16);
  const [draggingOde, setDraggingOde] = useState<boolean>(false);

  // Experiment 3: Riemann Sum & Area Sweep
  const [riemannPresetId, setRiemannPresetId] =
    useState<RiemannPresetId>('sin_x');
  const [riemannMethod, setRiemannMethod] = useState<RiemannMethod>('midpoint');
  const [riemannN, setRiemannN] = useState<number>(12);
  const [riemannUpperX, setRiemannUpperX] = useState<number>(4.2);
  const [riemannPlaying, setRiemannPlaying] = useState<boolean>(false);

  const [savedFlashcardKey, setSavedFlashcardKey] = useState<string | null>(
    null
  );

  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>(
    { width: 680, height: 400 }
  );

  const taylorPreset = useMemo(
    () =>
      TAYLOR_PRESETS.find((p) => p.id === taylorPresetId) ?? TAYLOR_PRESETS[0],
    [taylorPresetId]
  );
  const odePreset = useMemo(
    () => ODE_PRESETS.find((p) => p.id === odePresetId) ?? ODE_PRESETS[0],
    [odePresetId]
  );
  const riemannPreset = useMemo(
    () =>
      RIEMANN_PRESETS.find((p) => p.id === riemannPresetId) ??
      RIEMANN_PRESETS[0],
    [riemannPresetId]
  );

  // Observe light / dark theme switches live
  useEffect(() => {
    setTheme(readDocumentTheme());
    if (
      typeof MutationObserver === 'undefined' ||
      typeof document === 'undefined'
    ) {
      return;
    }
    const observer = new MutationObserver(() => {
      setTheme(readDocumentTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  // Responsive HiDPI ResizeObserver
  useEffect(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      const width = Math.max(280, Math.round(rect.width));
      const height = width < 460 ? 310 : 410;
      setCanvasSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height }
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // Taylor order step animation (auto-pauses when tab hidden)
  useEffect(() => {
    if (!taylorPlaying || experiment !== 'taylor') return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setTaylorOrder((prev) => (prev >= 9 ? 1 : prev + 1));
    }, 950);
    return () => window.clearInterval(timer);
  }, [taylorPlaying, experiment]);

  // Riemann upper-limit sweep animation (auto-pauses when tab hidden)
  useEffect(() => {
    if (!riemannPlaying || experiment !== 'riemann') return;
    let rafId = 0;
    let lastTs = performance.now();
    const maxB = riemannPreset.xMax - 0.15;
    const minB = riemannPreset.a + 0.35;
    const speed = (maxB - minB) / 5.5;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      if (typeof document === 'undefined' || !document.hidden) {
        setRiemannUpperX((prev) => {
          const next = prev + speed * dt;
          return next >= maxB ? minB : next;
        });
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [riemannPlaying, experiment, riemannPreset]);

  // Derived mathematical quantities
  const taylorError = useMemo(
    () => computeTaylorError(taylorPresetId, taylorX0, taylorOrder),
    [taylorPresetId, taylorX0, taylorOrder]
  );
  const taylorFormulaLatex = useMemo(
    () => buildTaylorFormulaLatex(taylorPresetId, taylorOrder),
    [taylorPresetId, taylorOrder]
  );

  const odeCurve = useMemo(
    () =>
      solveOdeRK4(odePresetId, odeX0, odeY0, {
        xMin: odePreset.xMin,
        xMax: odePreset.xMax,
        step: 0.02,
        yBound: Math.max(Math.abs(odePreset.yMin), Math.abs(odePreset.yMax)) + 4,
      }),
    [odePresetId, odeX0, odeY0, odePreset]
  );

  const odeMaxResidual = useMemo(() => {
    let maxErr = 0;
    for (const pt of odeCurve) {
      if (odePresetId === 'circle_family' && Math.abs(pt.y) < 0.25) continue;
      const exact = evalOdeExact(odePresetId, pt.x, odeX0, odeY0);
      if (exact !== null && Number.isFinite(exact)) {
        const err = Math.abs(pt.y - exact);
        if (err > maxErr) maxErr = err;
      }
    }
    return maxErr;
  }, [odeCurve, odePresetId, odeX0, odeY0]);

  const odeLatex = useMemo(
    () => buildOdeSolutionLatex(odePresetId, odeX0, odeY0),
    [odePresetId, odeX0, odeY0]
  );

  const riemannResult = useMemo(
    () =>
      computeRiemannSum(
        riemannPresetId,
        riemannPreset.a,
        riemannUpperX,
        riemannN,
        riemannMethod
      ),
    [riemannPresetId, riemannPreset.a, riemannUpperX, riemannN, riemannMethod]
  );

  const activeViewport = useMemo<PlotViewport>(() => {
    const base = {
      width: canvasSize.width,
      height: canvasSize.height,
      padL: 44,
      padR: 18,
      padT: 18,
      padB: 32,
    };
    if (experiment === 'taylor') {
      return {
        ...base,
        xMin: taylorPreset.xMin,
        xMax: taylorPreset.xMax,
        yMin: taylorPreset.yMin,
        yMax: taylorPreset.yMax,
      };
    }
    if (experiment === 'ode') {
      return {
        ...base,
        xMin: odePreset.xMin,
        xMax: odePreset.xMax,
        yMin: odePreset.yMin,
        yMax: odePreset.yMax,
      };
    }
    return {
      ...base,
      xMin: riemannPreset.xMin,
      xMax: riemannPreset.xMax,
      yMin: riemannPreset.yMin,
      yMax: riemannPreset.yMax,
    };
  }, [canvasSize, experiment, taylorPreset, odePreset, riemannPreset]);

  // Main HiDPI HTML5 Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const { width, height } = activeViewport;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.save();
    ctx.scale(dpr, dpr);

    const palette = getCanvasPalette(theme === 'dark');
    const { toPx, toPy, plotW, plotH } = makeCoordTransforms(activeViewport);

    if (experiment === 'taylor') {
      drawAxesAndGrid(ctx, activeViewport, palette, 'x', 'y');

      // Highlight convergence strip for ln(1+x) and 1/(1-x)
      if (taylorPreset.convergenceInterval) {
        const [cLeft, cRight] = taylorPreset.convergenceInterval;
        const x1 = Math.max(activeViewport.padL, toPx(cLeft));
        const x2 = Math.min(activeViewport.padL + plotW, toPx(cRight));
        ctx.fillStyle = palette.convergenceFill;
        ctx.fillRect(x1, activeViewport.padT, Math.max(0, x2 - x1), plotH);
      }

      // Vertical asymptote dashed line
      if (taylorPreset.asymptoteX !== null) {
        const ax = toPx(taylorPreset.asymptoteX);
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = palette.asymptoteStroke;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ax, activeViewport.padT);
        ctx.lineTo(ax, activeViewport.padT + plotH);
        ctx.stroke();
        ctx.restore();
      }

      // Exact curve f(x)
      strokeSampledCurve(
        ctx,
        activeViewport,
        (x) => evalTaylorTarget(taylorPresetId, x),
        palette.primaryCurve,
        2.5
      );

      // Taylor polynomial P_n(x)
      strokeSampledCurve(
        ctx,
        activeViewport,
        (x) => evalTaylorPoly(taylorPresetId, x, taylorOrder),
        palette.secondaryCurve,
        2.2,
        [7, 4]
      );

      // Inspection vertical error segment at x0
      if (
        Number.isFinite(taylorError.exact) &&
        Number.isFinite(taylorError.approx)
      ) {
        const px0 = toPx(taylorX0);
        const pyExact = Math.max(
          activeViewport.padT,
          Math.min(activeViewport.padT + plotH, toPy(taylorError.exact))
        );
        const pyApprox = Math.max(
          activeViewport.padT,
          Math.min(activeViewport.padT + plotH, toPy(taylorError.approx))
        );

        // Subtle vertical reference hairline
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = palette.gridStrong;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px0, activeViewport.padT);
        ctx.lineTo(px0, activeViewport.padT + plotH);
        ctx.stroke();
        ctx.restore();

        // Error bar between f(x0) and P_n(x0)
        ctx.strokeStyle = palette.errorStroke;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(px0, pyExact);
        ctx.lineTo(px0, pyApprox);
        ctx.stroke();

        // Exact point dot
        ctx.beginPath();
        ctx.arc(px0, pyExact, 5, 0, Math.PI * 2);
        ctx.fillStyle = palette.primaryCurve;
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = palette.pointFill;
        ctx.stroke();

        // Approx point dot
        ctx.beginPath();
        ctx.arc(px0, pyApprox, 4.8, 0, Math.PI * 2);
        ctx.fillStyle = palette.secondaryCurve;
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = palette.pointFill;
        ctx.stroke();

        // Compact floating error badge
        const badgeText = `x0=${taylorX0.toFixed(2)}  |R_${taylorOrder}|=${taylorError.absError.toExponential(2)}`;
        ctx.font =
          '600 11px "JetBrains Mono", "SF Mono", Menlo, ui-monospace, monospace';
        const tw = ctx.measureText(badgeText).width + 16;
        const bx = Math.min(
          activeViewport.padL + plotW - tw - 6,
          Math.max(activeViewport.padL + 6, px0 + 10)
        );
        const by = Math.max(
          activeViewport.padT + 8,
          Math.min(activeViewport.padT + plotH - 32, Math.min(pyExact, pyApprox) - 28)
        );
        ctx.fillStyle = palette.tooltipBg;
        ctx.strokeStyle = palette.tooltipBorder;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx, by, tw, 24, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = palette.tooltipText;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, bx + 8, by + 12);
      }
    } else if (experiment === 'ode') {
      drawAxesAndGrid(ctx, activeViewport, palette, 'x', 'y');

      // Equilibria dashed horizontal lines (e.g. Logistic y=0, y=1)
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = palette.secondaryCurve;
      ctx.lineWidth = 1.25;
      for (const eqY of odePreset.equilibriaY) {
        if (eqY > activeViewport.yMin && eqY < activeViewport.yMax) {
          const py = toPy(eqY);
          ctx.beginPath();
          ctx.moveTo(activeViewport.padL, py);
          ctx.lineTo(activeViewport.padL + plotW, py);
          ctx.stroke();
        }
      }
      ctx.restore();

      // Slope field grid segments
      const cols = width < 480 ? 15 : 21;
      const rows = width < 480 ? 11 : 15;
      const segHalfPx = width < 480 ? 6.5 : 8;
      const aspectX = plotW / (activeViewport.xMax - activeViewport.xMin);
      const aspectY = plotH / (activeViewport.yMax - activeViewport.yMin);

      ctx.save();
      ctx.beginPath();
      ctx.rect(activeViewport.padL, activeViewport.padT, plotW, plotH);
      ctx.clip();

      for (let ix = 0; ix < cols; ix += 1) {
        const x =
          activeViewport.xMin +
          ((ix + 0.5) / cols) * (activeViewport.xMax - activeViewport.xMin);
        for (let iy = 0; iy < rows; iy += 1) {
          const y =
            activeViewport.yMin +
            ((iy + 0.5) / rows) * (activeViewport.yMax - activeViewport.yMin);
          const slope = evalOdeSlope(odePresetId, x, y);
          if (slope === null || !Number.isFinite(slope)) continue;

          // Screen-space tangent vector (dxScreen, dyScreen)
          const vx = aspectX;
          const vy = -slope * aspectY;
          const len = Math.hypot(vx, vy);
          if (len < 1e-6) continue;
          const ux = (vx / len) * segHalfPx;
          const uy = (vy / len) * segHalfPx;
          const cx = toPx(x);
          const cy = toPy(y);

          ctx.strokeStyle = palette.slopeSegment;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(cx - ux, cy - uy);
          ctx.lineTo(cx + ux, cy + uy);
          ctx.stroke();

          // Small directional dot at forward tip
          ctx.fillStyle = palette.slopeAccent;
          ctx.beginPath();
          ctx.arc(cx + ux, cy + uy, 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw RK4 particular solution curve
      if (odeCurve.length >= 2) {
        ctx.strokeStyle = palette.primaryCurve;
        ctx.lineWidth = 2.8;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        let started = false;
        for (const pt of odeCurve) {
          const px = toPx(pt.x);
          const py = toPy(pt.y);
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
      }

      // Highlight clicked/active initial value point (x0, y0)
      const p0x = toPx(odeX0);
      const p0y = toPy(odeY0);
      ctx.beginPath();
      ctx.arc(p0x, p0y, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = palette.secondaryCurve;
      ctx.globalAlpha = 0.24;
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      ctx.arc(p0x, p0y, 4.8, 0, Math.PI * 2);
      ctx.fillStyle = palette.secondaryCurve;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.pointFill;
      ctx.stroke();

      // Coordinate callout pill
      const tag = `(x0, y0) = (${odeX0.toFixed(2)}, ${odeY0.toFixed(2)})`;
      ctx.font =
        '600 11px "JetBrains Mono", "SF Mono", Menlo, ui-monospace, monospace';
      const tw = ctx.measureText(tag).width + 14;
      const bx = Math.min(
        activeViewport.padL + plotW - tw - 6,
        Math.max(activeViewport.padL + 6, p0x + 12)
      );
      const by = Math.max(activeViewport.padT + 8, p0y - 28);
      ctx.fillStyle = palette.tooltipBg;
      ctx.strokeStyle = palette.tooltipBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 24, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = palette.tooltipText;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, bx + 7, by + 12);

      ctx.restore();
    } else {
      // Experiment 3: Riemann Sums & Variable Upper Limit Area Sweep
      drawAxesAndGrid(ctx, activeViewport, palette, 't', 'f(t)');

      const pyZero = toPy(0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(activeViewport.padL, activeViewport.padT, plotW, plotH);
      ctx.clip();

      for (const part of riemannResult.partitions) {
        const px0 = toPx(part.x0);
        const px1 = toPx(part.x1);
        const isPos = part.area >= 0;
        ctx.fillStyle = isPos ? palette.positiveFill : palette.negativeFill;
        ctx.strokeStyle = isPos
          ? palette.positiveStroke
          : palette.negativeStroke;
        ctx.lineWidth = 1.1;

        ctx.beginPath();
        if (riemannMethod === 'trapezoid') {
          const py0 = toPy(part.y0);
          const py1 = toPy(part.y1);
          ctx.moveTo(px0, pyZero);
          ctx.lineTo(px0, py0);
          ctx.lineTo(px1, py1);
          ctx.lineTo(px1, pyZero);
          ctx.closePath();
        } else {
          const pyH = toPy(part.height);
          const top = Math.min(pyZero, pyH);
          const rectH = Math.abs(pyZero - pyH);
          ctx.rect(px0, top, Math.max(0.5, px1 - px0), rectH);
        }
        ctx.fill();
        ctx.stroke();

        // Sample evaluation dot for left / midpoint when N <= 28
        if (riemannMethod !== 'trapezoid' && riemannN <= 28) {
          ctx.beginPath();
          ctx.arc(toPx(part.sampleX), toPy(part.height), 2.3, 0, Math.PI * 2);
          ctx.fillStyle = isPos
            ? palette.positiveStroke
            : palette.negativeStroke;
          ctx.fill();
        }
      }

      // Curve f(t) drawn crisp on top
      strokeSampledCurve(
        ctx,
        activeViewport,
        (t) => evalRiemannIntegrand(riemannPresetId, t),
        palette.primaryCurve,
        2.5
      );

      // Variable upper limit vertical sweep line at t = x
      const pxUpper = toPx(riemannUpperX);
      const upperVal = evalRiemannIntegrand(riemannPresetId, riemannUpperX);
      const pyUpper = toPy(upperVal);

      ctx.strokeStyle = palette.secondaryCurve;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(pxUpper, activeViewport.padT);
      ctx.lineTo(pxUpper, activeViewport.padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(pxUpper, pyUpper, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = palette.secondaryCurve;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.pointFill;
      ctx.stroke();

      // Upper limit callout
      const callout = `x=${riemannUpperX.toFixed(2)}  Phi(x)=${riemannResult.exact.toFixed(3)}`;
      ctx.font =
        '600 11px "JetBrains Mono", "SF Mono", Menlo, ui-monospace, monospace';
      const tw = ctx.measureText(callout).width + 14;
      const bx = Math.min(
        activeViewport.padL + plotW - tw - 6,
        Math.max(activeViewport.padL + 6, pxUpper - tw - 8)
      );
      const by = activeViewport.padT + 10;
      ctx.fillStyle = palette.tooltipBg;
      ctx.strokeStyle = palette.tooltipBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 24, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = palette.tooltipText;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(callout, bx + 7, by + 12);

      ctx.restore();
    }

    ctx.restore();
  }, [
    activeViewport,
    theme,
    experiment,
    taylorPreset,
    taylorPresetId,
    taylorOrder,
    taylorX0,
    taylorError,
    odePreset,
    odePresetId,
    odeCurve,
    odeX0,
    odeY0,
    riemannPresetId,
    riemannMethod,
    riemannN,
    riemannUpperX,
    riemannResult,
  ]);

  // Pointer interaction on Canvas (click/drag initial point in ODE, or move x0 / upper limit x)
  const applyCanvasPointer = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const { fromPx, fromPy } = makeCoordTransforms(activeViewport);
      const mx = fromPx(px);
      const my = fromPy(py);

      if (experiment === 'ode') {
        const clampedX = Math.max(
          odePreset.xMin + 0.15,
          Math.min(odePreset.xMax - 0.15, mx)
        );
        let clampedY = Math.max(
          odePreset.yMin + 0.12,
          Math.min(odePreset.yMax - 0.12, my)
        );
        if (odePresetId === 'circle_family' && Math.abs(clampedY) < 0.22) {
          clampedY = clampedY >= 0 ? 0.22 : -0.22;
        }
        setOdeX0(Number(clampedX.toFixed(2)));
        setOdeY0(Number(clampedY.toFixed(2)));
      } else if (experiment === 'taylor') {
        const clampedX = Math.max(
          taylorPreset.x0Min,
          Math.min(taylorPreset.x0Max, mx)
        );
        setTaylorX0(Number(clampedX.toFixed(2)));
      } else if (experiment === 'riemann') {
        const clampedX = Math.max(
          riemannPreset.a + 0.25,
          Math.min(riemannPreset.xMax - 0.15, mx)
        );
        setRiemannPlaying(false);
        setRiemannUpperX(Number(clampedX.toFixed(2)));
      }
    },
    [activeViewport, experiment, odePreset, odePresetId, taylorPreset, riemannPreset]
  );

  const handleSelectTaylorPreset = (preset: TaylorPresetMeta) => {
    setTaylorPresetId(preset.id);
    setTaylorX0(preset.defaultX0);
    setTaylorPlaying(false);
  };

  const handleSelectOdePreset = (preset: OdePresetMeta) => {
    setOdePresetId(preset.id);
    setOdeX0(preset.defaultX0);
    setOdeY0(preset.defaultY0);
  };

  const handleSelectRiemannPreset = (preset: RiemannPresetMeta) => {
    setRiemannPresetId(preset.id);
    setRiemannUpperX(preset.defaultUpperX);
    setRiemannPlaying(false);
  };

  const handleSaveFlashcard = () => {
    if (experiment === 'taylor') {
      const key = `taylor-${taylorPresetId}-${taylorOrder}`;
      saveAiSnippetToFlashcard({
        courseId: 'course-math2',
        nodeId: 'node-m2-1',
        front: `【数二泰勒展开】写出 $${taylorPreset.formulaLatex}$ 的 ${taylorOrder} 阶迈克劳林多项式及收敛边界要点？`,
        back: `${taylorPreset.convergenceNote}。${taylorPreset.examTip}`,
        latex: taylorFormulaLatex,
        deck: 'math_formula',
      });
      setSavedFlashcardKey(key);
      return;
    }
    if (experiment === 'ode') {
      const key = `ode-${odePresetId}`;
      saveAiSnippetToFlashcard({
        courseId: 'course-math2',
        nodeId: 'node-m2-6',
        front: `【数二一阶微分方程】$${odePreset.equationLatex}$ 的通解形式与积分曲线几何特征？`,
        back: `${odePreset.badge}。${odePreset.examTip}`,
        latex: `${odePreset.equationLatex} \\implies ${odePreset.generalLatex}`,
        deck: 'math_formula',
      });
      setSavedFlashcardKey(key);
      return;
    }
    const key = `riemann-${riemannPresetId}`;
    saveAiSnippetToFlashcard({
      courseId: 'course-math2',
      nodeId: 'node-m2-5',
      front: `【数二变限积分与黎曼和】$${riemannPreset.integrandLatex}$ 的变限积分表达式与数值逼近规律？`,
      back: `${riemannPreset.examTip}`,
      latex: riemannPreset.antiderivativeLatex,
      deck: 'math_formula',
    });
    setSavedFlashcardKey(key);
  };

  const currentFlashcardKey =
    experiment === 'taylor'
      ? `taylor-${taylorPresetId}-${taylorOrder}`
      : experiment === 'ode'
        ? `ode-${odePresetId}`
        : `riemann-${riemannPresetId}`;
  const isCurrentSaved = savedFlashcardKey === currentFlashcardKey;

  return (
    <div className="space-y-4" data-math2d-lab="true">
      {/* Experiment Selector Strip */}
      <div className="qh-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
              <ChartLine size={14} weight="duotone" />
              <span>纯 Canvas 零 WebGL · 低功耗秒开</span>
            </span>
            <span className="text-xs text-[var(--qh-ink-secondary)]">
              实时适配浅色草本与深林暗色双主题 · 点击画布可直接交互
            </span>
          </div>

          <div
            role="tablist"
            aria-label="高数 2D 实验切换"
            className="flex flex-wrap items-center gap-1.5 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-1"
          >
            {[
              {
                id: 'taylor' as Math2dExperimentId,
                label: '实验 1 · 泰勒逐阶逼近',
                icon: <FunctionIcon size={14} weight="duotone" />,
              },
              {
                id: 'ode' as Math2dExperimentId,
                label: '实验 2 · 微分方程斜率场',
                icon: <Waves size={14} weight="duotone" />,
              },
              {
                id: 'riemann' as Math2dExperimentId,
                label: '实验 3 · 黎曼和与变限面积',
                icon: <Sigma size={14} weight="duotone" />,
              },
            ].map((item) => {
              const active = experiment === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-math2d-experiment={item.id}
                  onClick={() => {
                    setExperiment(item.id);
                    setTaylorPlaying(false);
                    setRiemannPlaying(false);
                  }}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                      : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,1fr)]">
        {/* Left: HiDPI Canvas Viewport + Legend */}
        <div className="qh-card min-w-0 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {experiment === 'taylor' && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--qh-ink)]">
                    <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--qh-accent)]" />
                    <MathText text="原函数 $f(x)$" />
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--qh-ink)]">
                    <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[var(--qh-warn)]" />
                    <span>{taylorOrder} 阶泰勒多项式</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--qh-danger)]">
                    <span className="inline-block h-2.5 w-1 rounded-full bg-[var(--qh-danger)]" />
                    <span>检验点余项误差</span>
                  </span>
                </>
              )}
              {experiment === 'ode' && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--qh-ink)]">
                    <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--qh-accent)]" />
                    <span>RK4 数值特解积分曲线</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--qh-warn)]">
                    <Crosshair size={13} weight="bold" />
                    <span>点击或拖动画布任选初值点</span>
                  </span>
                </>
              )}
              {experiment === 'riemann' && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--qh-ink)]">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--qh-accent)]/60" />
                    <span>正面积分割块</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--qh-ink)]">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--qh-danger)]/60" />
                    <span>负有向面积</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--qh-warn)]">
                    <span className="inline-block h-3 w-0.5 bg-[var(--qh-warn)]" />
                    <span>变上限位置</span>
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {experiment === 'taylor' && (
                <button
                  type="button"
                  data-math2d-action="taylor-play"
                  onClick={() => setTaylorPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)]"
                >
                  {taylorPlaying ? (
                    <Pause size={13} weight="fill" />
                  ) : (
                    <Play size={13} weight="fill" />
                  )}
                  <span>{taylorPlaying ? '暂停逐阶动效' : '播放逐阶逼近'}</span>
                </button>
              )}
              {experiment === 'ode' && (
                <button
                  type="button"
                  data-math2d-action="ode-reset"
                  onClick={() => {
                    setOdeX0(odePreset.defaultX0);
                    setOdeY0(odePreset.defaultY0);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)]"
                >
                  <ArrowCounterClockwise size={13} weight="bold" />
                  <span>重置默认初值</span>
                </button>
              )}
              {experiment === 'riemann' && (
                <button
                  type="button"
                  data-math2d-action="riemann-play"
                  onClick={() => setRiemannPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)]"
                >
                  {riemannPlaying ? (
                    <Pause size={13} weight="fill" />
                  ) : (
                    <Play size={13} weight="fill" />
                  )}
                  <span>{riemannPlaying ? '暂停面积扫掠' : '动态扫掠上限'}</span>
                </button>
              )}
            </div>
          </div>

          <div
            ref={canvasWrapRef}
            className="relative w-full overflow-hidden rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)]"
          >
            <canvas
              ref={canvasRef}
              data-math2d-canvas={experiment}
              aria-label="数学二高数 2D 动态交互画板"
              onPointerDown={(e) => {
                setDraggingOde(true);
                applyCanvasPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (draggingOde) {
                  applyCanvasPointer(e.clientX, e.clientY);
                }
              }}
              onPointerUp={() => setDraggingOde(false)}
              onPointerLeave={() => setDraggingOde(false)}
              className="block w-full cursor-crosshair touch-none select-none"
            />
          </div>

          {/* Live KaTeX Formula Bar */}
          <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/75 px-3.5 py-3 space-y-1.5">
            {experiment === 'taylor' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--qh-ink-secondary)]">
                  <span className="font-semibold text-[var(--qh-ink)]">
                    当前 {taylorOrder} 阶泰勒展开式（含佩亚诺余项）
                  </span>
                  <MathText text={taylorPreset.convergenceNote} />
                </div>
                <MathText text={`$$${taylorFormulaLatex}$$`} />
              </>
            )}

            {experiment === 'ode' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--qh-ink-secondary)]">
                  <span className="font-semibold text-[var(--qh-ink)]">
                    微分方程通解与过初值点特解
                  </span>
                  <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                    RK4 最大解析残差 {odeMaxResidual.toExponential(2)}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2">
                    <div className="text-[11px] font-semibold text-[var(--qh-ink-muted)]">
                      通解 General Solution
                    </div>
                    <MathText text={`$$${odeLatex.generalLatex}$$`} />
                  </div>
                  <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2">
                    <div className="text-[11px] font-semibold text-[var(--qh-ink-muted)]">
                      过 ({odeX0.toFixed(2)}, {odeY0.toFixed(2)}) 特解
                    </div>
                    <MathText text={`$$${odeLatex.particularLatex}$$`} />
                  </div>
                </div>
              </>
            )}

            {experiment === 'riemann' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--qh-ink-secondary)]">
                  <span className="font-semibold text-[var(--qh-ink)]">
                    牛顿-莱布尼茨精确变限积分
                  </span>
                  <span className="font-mono-num text-[11px]">
                    <MathText
                      text={`分割步长 $\\Delta t = ${riemannResult.stepWidth.toFixed(4)}$`}
                    />
                  </span>
                </div>
                <MathText text={`$$${riemannPreset.antiderivativeLatex}$$`} />
              </>
            )}
          </div>
        </div>

        {/* Right: Parameter Controls + Quantitative Metrics + Exam Tips */}
        <div className="min-w-0 space-y-4">
          {/* Controls Panel */}
          <div className="qh-card p-4 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--qh-ink)]">
              <Sliders size={16} weight="duotone" className="text-[var(--qh-accent)]" />
              <span>
                {experiment === 'taylor'
                  ? '泰勒展开函数与阶数控制'
                  : experiment === 'ode'
                    ? '一阶微分方程与初值控制'
                    : '积分函数、分割法与上限控制'}
              </span>
            </div>

            {experiment === 'taylor' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {TAYLOR_PRESETS.map((preset) => {
                    const active = preset.id === taylorPresetId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-taylor-preset={preset.id}
                        onClick={() => handleSelectTaylorPreset(preset)}
                        className={`rounded-[10px] border px-3 py-2 text-left text-xs transition ${
                          active
                            ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] font-semibold text-[var(--qh-accent-ink)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)]'
                        }`}
                      >
                        <MathText text={`$${preset.formulaLatex}$`} />
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--qh-ink)]">
                      <MathText text="展开阶数 $n$" />
                    </span>
                    <span className="font-mono-num rounded-md bg-[var(--qh-accent-tint)] px-2 py-0.5 font-semibold text-[var(--qh-accent-ink)]">
                      n = {taylorOrder}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="泰勒展开阶数"
                    min={1}
                    max={9}
                    step={1}
                    value={taylorOrder}
                    onChange={(e) => {
                      setTaylorPlaying(false);
                      setTaylorOrder(Number(e.target.value));
                    }}
                    className="qh-slider w-full"
                  />
                  <div className="flex justify-between font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                    <span>1 阶 (切线)</span>
                    <span>5 阶</span>
                    <span>9 阶 (高阶逼近)</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--qh-ink)]">
                      <MathText text="检验点 $x_0$（也可在画布直接点击）" />
                    </span>
                    <span className="font-mono-num rounded-md bg-[var(--qh-surface-subtle)] px-2 py-0.5 font-semibold text-[var(--qh-ink)]">
                      x0 = {taylorX0.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="泰勒检验点 x0"
                    min={taylorPreset.x0Min}
                    max={taylorPreset.x0Max}
                    step={0.05}
                    value={taylorX0}
                    onChange={(e) => setTaylorX0(Number(e.target.value))}
                    className="qh-slider w-full"
                  />
                </div>

                {/* Taylor Quantitative Readout */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/70 p-2.5">
                    <div className="text-[11px] text-[var(--qh-ink-muted)]">
                      <MathText text="精确值 $f(x_0)$" />
                    </div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[var(--qh-accent-ink)]">
                      {Number.isFinite(taylorError.exact)
                        ? taylorError.exact.toFixed(6)
                        : '无定义'}
                    </div>
                  </div>
                  <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/70 p-2.5">
                    <div className="text-[11px] text-[var(--qh-ink-muted)]">
                      <MathText text="多项式值 $P_n(x_0)$" />
                    </div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[var(--qh-warn)]">
                      {taylorError.approx.toFixed(6)}
                    </div>
                  </div>
                  <div className="rounded-[10px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)]/55 p-2.5">
                    <div className="text-[11px] text-[var(--qh-danger)]">
                      <MathText text="实际绝对误差 $|f - P_n|$" />
                    </div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[var(--qh-danger)]">
                      {Number.isFinite(taylorError.absError)
                        ? taylorError.absError.toExponential(3)
                        : '发散'}
                    </div>
                  </div>
                  <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/70 p-2.5">
                    <div className="text-[11px] text-[var(--qh-ink-muted)]">
                      拉格朗日余项上界
                    </div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[var(--qh-ink)]">
                      {taylorError.lagrangeBound !== null
                        ? taylorError.lagrangeBound.toExponential(3)
                        : '超出收敛域'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {experiment === 'ode' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ODE_PRESETS.map((preset) => {
                    const active = preset.id === odePresetId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-ode-preset={preset.id}
                        onClick={() => handleSelectOdePreset(preset)}
                        className={`rounded-[10px] border px-3 py-2 text-left transition ${
                          active
                            ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)]'
                        }`}
                      >
                        <div className="text-xs font-semibold">
                          <MathText text={`$${preset.equationLatex}$`} />
                        </div>
                        <div className="mt-0.5 text-[11px] opacity-85">
                          {preset.badge}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--qh-ink)]">
                        <MathText text="初值横坐标 $x_0$" />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {odeX0.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="微分方程初值 x0"
                      min={Number((odePreset.xMin + 0.3).toFixed(1))}
                      max={Number((odePreset.xMax - 0.3).toFixed(1))}
                      step={0.05}
                      value={odeX0}
                      onChange={(e) => setOdeX0(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--qh-ink)]">
                        <MathText text="初值纵坐标 $y_0$" />
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                        {odeY0.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="微分方程初值 y0"
                      min={Number((odePreset.yMin + 0.2).toFixed(1))}
                      max={Number((odePreset.yMax - 0.2).toFixed(1))}
                      step={0.04}
                      value={odeY0}
                      onChange={(e) => {
                        let nextY = Number(e.target.value);
                        if (
                          odePresetId === 'circle_family' &&
                          Math.abs(nextY) < 0.2
                        ) {
                          nextY = nextY >= 0 ? 0.2 : -0.2;
                        }
                        setOdeY0(nextY);
                      }}
                      className="qh-slider w-full"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--qh-ink-muted)]">
                    快捷初值样本点
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {odePreset.quickPoints.map((qp) => (
                      <button
                        key={qp.label}
                        type="button"
                        onClick={() => {
                          setOdeX0(qp.x0);
                          setOdeY0(qp.y0);
                        }}
                        className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent-ink)]"
                      >
                        {qp.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {experiment === 'riemann' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {RIEMANN_PRESETS.map((preset) => {
                    const active = preset.id === riemannPresetId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-riemann-preset={preset.id}
                        onClick={() => handleSelectRiemannPreset(preset)}
                        className={`rounded-[10px] border px-3 py-2 text-left text-xs transition ${
                          active
                            ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] font-semibold text-[var(--qh-accent-ink)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)]'
                        }`}
                      >
                        <MathText text={`$${preset.integrandLatex}$`} />
                      </button>
                    );
                  })}
                </div>

                {/* Method Toggle */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[var(--qh-ink)]">
                    数值积分分割法则
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-1">
                    {(
                      [
                        { id: 'left', label: '左矩形法' },
                        { id: 'midpoint', label: '中点矩形法' },
                        { id: 'trapezoid', label: '梯形法' },
                      ] as const
                    ).map((m) => {
                      const active = riemannMethod === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          data-riemann-method={m.id}
                          onClick={() => setRiemannMethod(m.id)}
                          className={`rounded-[8px] px-2 py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                              : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--qh-ink)]">
                        <MathText text="等分区间数 $N$" />
                      </span>
                      <span className="font-mono-num rounded-md bg-[var(--qh-accent-tint)] px-2 py-0.5 font-semibold text-[var(--qh-accent-ink)]">
                        N = {riemannN}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="黎曼和分割区间数 N"
                      min={4}
                      max={48}
                      step={1}
                      value={riemannN}
                      onChange={(e) => setRiemannN(Number(e.target.value))}
                      className="qh-slider w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--qh-ink)]">
                        <MathText text="变积分上限 $x$" />
                      </span>
                      <span className="font-mono-num rounded-md bg-[var(--qh-surface-subtle)] px-2 py-0.5 font-semibold text-[var(--qh-ink)]">
                        x = {riemannUpperX.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="变限积分上限 x"
                      min={Number((riemannPreset.a + 0.35).toFixed(2))}
                      max={Number((riemannPreset.xMax - 0.15).toFixed(2))}
                      step={0.05}
                      value={riemannUpperX}
                      onChange={(e) => {
                        setRiemannPlaying(false);
                        setRiemannUpperX(Number(e.target.value));
                      }}
                      className="qh-slider w-full"
                    />
                  </div>
                </div>

                {/* Riemann Quantitative Comparison */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/70 p-2.5">
                    <div className="text-[11px] text-[var(--qh-ink-muted)]">
                      数值黎曼和
                    </div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[var(--qh-ink)]">
                      {riemannResult.approx.toFixed(5)}
                    </div>
                  </div>
                  <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/55 p-2.5">
                    <div className="text-[11px] text-[var(--qh-accent-ink)]">
                      <MathText text="精确值 $\Phi(x)$" />
                    </div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[var(--qh-accent-ink)]">
                      {riemannResult.exact.toFixed(5)}
                    </div>
                  </div>
                  <div className="rounded-[10px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)]/70 p-2.5">
                    <div className="text-[11px] text-[var(--qh-warn)]">
                      绝对误差
                    </div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[var(--qh-warn)]">
                      {riemannResult.absError.toExponential(2)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Exam Insight & Flashcard Action */}
          <div className="qh-card p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                <Info size={15} weight="duotone" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-xs font-semibold text-[var(--qh-ink)]">
                  数二高数考点几何锚点
                </div>
                <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                  <MathText
                    text={
                      experiment === 'taylor'
                        ? taylorPreset.examTip
                        : experiment === 'ode'
                          ? odePreset.examTip
                          : riemannPreset.examTip
                    }
                  />
                </p>
              </div>
            </div>

            <button
              type="button"
              data-math2d-save-card="true"
              onClick={handleSaveFlashcard}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-[10px] border px-3.5 py-2 text-xs font-semibold transition active:scale-[0.99] ${
                isCurrentSaved
                  ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                  : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent-ink)]'
              }`}
            >
              {isCurrentSaved ? (
                <>
                  <CheckCircle size={15} weight="fill" />
                  <span>已存入数学二 FSRS 闪卡库</span>
                </>
              ) : (
                <>
                  <BookmarkSimple size={15} weight="duotone" />
                  <span>一键存入数学二 FSRS 闪卡</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Math2dInteractiveLab;
