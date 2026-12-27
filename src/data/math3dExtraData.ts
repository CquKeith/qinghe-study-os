// ============================================================================
// 青禾学律 · QingHe StudyOS — v3.4.0 Wave 8 Extra Math II 3D Spatial Lab Scenes
// Scene 4: Linear Algebra 3D Matrix Transform, Eigenvectors & Quadric Principal Axes
// Scene 5: Multivariable Total Differential Tangent Plane & Gradient Directional Derivative
// Strictly enforces KaTeX Rule A (inline $...$ in prose) & Rule B (raw formulaLatex), zero **
// ============================================================================

import type { Math3dSceneId } from '../types';
import {
  MATH_3D_SCENES,
  type Math3dParamBound,
  type Math3dSceneMeta,
} from './lab3dData';

export type Math3dExtraSceneId =
  | 'linear_eigen_quadric'
  | 'multivar_tangent_grad';

export type Math3dLabSceneId = Math3dSceneId | Math3dExtraSceneId;

export interface Math3dLabSceneMeta extends Omit<Math3dSceneMeta, 'id'> {
  id: Math3dLabSceneId;
}

export type LinearPresetId = 'diag_pd' | 'rot_sym' | 'shear';

export interface LinearPresetSpec {
  id: LinearPresetId;
  label: string;
  formula: string;
  badge: string;
  defaultLambdas: [number, number, number];
  /** Unit non-eigenvector test vector in math coordinates (x, y, z) */
  testVector: [number, number, number];
}

export type TangentSurfacePresetId = 'paraboloid' | 'saddle' | 'wave';

export interface TangentSurfacePresetSpec {
  id: TangentSurfacePresetId;
  label: string;
  formula: string;
  defaultPoint: [number, number];
  defaultThetaDeg: number;
}

export type Vec3Tuple = [number, number, number];
export type Mat3Rows = [Vec3Tuple, Vec3Tuple, Vec3Tuple];

export const MATH_3D_EXTRA_SCENES: Math3dLabSceneMeta[] = [
  {
    id: 'linear_eigen_quadric',
    nodeId: 'node-m2-12',
    courseId: 'course-math2',
    title: '矩阵变换、特征向量与二次型主轴',
    subtitle: '球面变形为椭球 · 正交特征主轴 · 偏转夹角对比',
    chapterBadge: '线代第五/六讲 · 特征值与二次型',
    formulaLatex:
      'A\\mathbf{q}_i = \\lambda_i\\mathbf{q}_i,\\quad Q^T A Q = \\Lambda,\\quad \\mathbf{x}^T A \\mathbf{x} = \\sum_{i=1}^3 \\lambda_i y_i^2 = 1',
    summary:
      '通过实时插值 $t \\in [0,1]$ 与特征值滑块 $\\lambda_1, \\lambda_2, \\lambda_3$，观察单位球面如何沿 $3$ 条正交主轴变形为二次型椭球面 $\\mathbf{x}^T A \\mathbf{x} = 1$：特征向量在变换下仅共线伸缩不偏转（偏转角恒为 $0^\\circ$），而非特征向量测试矢量会产生明显方向偏转。',
    examPitfalls: [
      '实对称矩阵不同特征值对应的特征向量必然两两正交，故存在正交矩阵 $Q$ 使 $Q^T A Q = \\Lambda$；而普通非对称剪切矩阵的特征向量通常不正交，且出现重特征值时可能不可相似对角化。',
      '二次型椭球面 $\\lambda_1 y_1^2 + \\lambda_2 y_2^2 + \\lambda_3 y_3^2 = 1$ 的主半轴长度为 $\\frac{1}{\\sqrt{\\lambda_i}}$（特征值越大，沿该主轴方向压缩越紧），切勿与线性映射 $A\\mathbf{u}$ 的伸长倍数 $\\lambda_i$ 混淆。',
      '书写二次型对应实对称矩阵 $A$ 时，交叉项 $2a_{ij}x_i x_j$ 的系数必须除以 $2$ 分摊至 $a_{ij}$ 与 $a_{ji}$，并始终用 $\\operatorname{tr}(A) = \\sum \\lambda_i$ 与 $|A| = \\prod \\lambda_i$ 验算特征值。',
    ],
    fallbackSummary:
      '对正定实对称矩阵 $A = Q \\operatorname{diag}(\\lambda_1,\\lambda_2,\\lambda_3) Q^T$，正交变换 $\\mathbf{x} = Q\\mathbf{y}$ 将二次型化为标准形 $\\lambda_1 y_1^2 + \\lambda_2 y_2^2 + \\lambda_3 y_3^2$。特征向量 $\\mathbf{q}_i$ 满足 $A\\mathbf{q}_i = \\lambda_i \\mathbf{q}_i$，变换前后偏转夹角恒为 $0^\\circ$；若矩阵为剪切变换且 $\\lambda_1 = \\lambda_2$，几何重数小于代数重数而不可对角化。',
    params: [
      { key: 'l1', label: '特征值 λ₁', min: 0.4, max: 2.5, step: 0.1, defaultValue: 2.0 },
      { key: 'l2', label: '特征值 λ₂', min: 0.4, max: 2.5, step: 0.1, defaultValue: 1.2 },
      { key: 'l3', label: '特征值 λ₃', min: 0.4, max: 2.5, step: 0.1, defaultValue: 0.6 },
      { key: 't', label: '变形插值 t', min: 0, max: 1, step: 0.02, defaultValue: 1.0 },
    ] satisfies Math3dParamBound[],
    defaultCamera: [4.3, 3.1, 4.4],
    defaultTarget: [0, 0, 0],
  },
  {
    id: 'multivar_tangent_grad',
    nodeId: 'node-m2-7',
    courseId: 'course-math2',
    title: '全微分切平面与梯度方向导数',
    subtitle: '切平面 $dz = f_x dx + f_y dy$ · 梯度 $\\nabla f$ · 方向导数',
    chapterBadge: '高数第七讲 · 全微分与梯度',
    formulaLatex:
      'dz = f_x(x_0,y_0)\\,dx + f_y(x_0,y_0)\\,dy,\\qquad \\frac{\\partial f}{\\partial l} = \\nabla f \\cdot \\mathbf{e}_l = \\|\\nabla f\\|\\cos\\alpha',
    summary:
      '在光滑二元曲面上自由拖动切点 $(x_0, y_0)$ 与单位方向角 $\\theta \\in [0^\\circ, 360^\\circ]$，直观观察切点处全微分切平面的局部线性逼近，以及方向导数 $\\frac{\\partial f}{\\partial l}$ 如何在方向向量 $\\mathbf{e}_l$ 对齐梯度 $\\nabla f$ 时达到最大值 $\\|\\nabla f\\|$。',
    examPitfalls: [
      '方向导数公式 $\\frac{\\partial f}{\\partial l} = f_x\\cos\\theta + f_y\\sin\\theta$ 要求函数在该点可微，且方向向量 $\\mathbf{e}_l$ 必须先单位化（若题目给定非单位方向 $\\mathbf{v}=(a,b)$，务必除以 $\\sqrt{a^2+b^2}$）。',
      '梯度 $\\nabla f(x_0, y_0) = (f_x, f_y)$ 是定义域 $xy$ 平面上的二维向量，始终垂直于过该点的等高线 $f(x,y)=c$ 并指向函数值增长最快的方向；曲面在切点处的法向量则为 $(-f_x, -f_y, 1)$。',
      '当 $\\mathbf{e}_l \\perp \\nabla f$ 时方向导数为 $0$（沿等高线切向）；当 $\\mathbf{e}_l$ 与 $\\nabla f$ 反向时方向导数取得最小值 $-\\|\\nabla f\\|$（最速下降方向）。',
    ],
    fallbackSummary:
      '若 $z = f(x,y)$ 在点 $(x_0, y_0)$ 可微，则曲面切平面方程为 $z - z_0 = f_x(x_0,y_0)(x - x_0) + f_y(x_0,y_0)(y - y_0)$，全微分为 $dz = f_x dx + f_y dy$。沿单位方向 $\\mathbf{e}_l = (\\cos\\theta, \\sin\\theta)$ 的方向导数为 $\\frac{\\partial f}{\\partial l} = \\nabla f \\cdot \\mathbf{e}_l \\in [-\\|\\nabla f\\|, +\\|\\nabla f\\|]$。',
    params: [
      { key: 'x0', label: '切点 x₀', min: -1.2, max: 1.2, step: 0.05, defaultValue: 0.8 },
      { key: 'y0', label: '切点 y₀', min: -1.2, max: 1.2, step: 0.05, defaultValue: 0.6 },
      { key: 'thetaDeg', label: '方向角 θ', min: 0, max: 360, step: 5, defaultValue: 30, unit: '°' },
    ] satisfies Math3dParamBound[],
    defaultCamera: [4.2, 3.3, 4.3],
    defaultTarget: [0, 0.25, 0],
  },
];

export const ALL_MATH_3D_SCENES: Math3dLabSceneMeta[] = [
  ...MATH_3D_SCENES,
  ...MATH_3D_EXTRA_SCENES,
];

export const ALL_MATH_3D_SCENE_BY_ID: Record<Math3dLabSceneId, Math3dLabSceneMeta> = {
  saddle_extrema: MATH_3D_SCENES[0],
  polar_integral: MATH_3D_SCENES[1],
  solid_revolution: MATH_3D_SCENES[2],
  linear_eigen_quadric: MATH_3D_EXTRA_SCENES[0],
  multivar_tangent_grad: MATH_3D_EXTRA_SCENES[1],
};

// ============================================================================
// Scene 4 Analytical Engine: 3D Matrix Transform, Eigenvectors & Quadric Form
// ============================================================================

export const LINEAR_PRESETS: LinearPresetSpec[] = [
  {
    id: 'diag_pd',
    label: '对角正定二次型',
    formula: '$A = \\operatorname{diag}(\\lambda_1,\\lambda_2,\\lambda_3)$',
    badge: '标准主轴',
    defaultLambdas: [2.0, 1.2, 0.6],
    testVector: [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)],
  },
  {
    id: 'rot_sym',
    label: '旋转对称二次型',
    formula: '$A = Q\\Lambda Q^T\\;(Q^TQ=E)$',
    badge: '正交主轴',
    defaultLambdas: [2.2, 1.0, 0.5],
    testVector: [1, 0, 0],
  },
  {
    id: 'shear',
    label: '上三角剪切变换',
    formula: '$A_{12} = 1.2 \\neq 0$',
    badge: '非正交对比',
    defaultLambdas: [1.6, 0.9, 1.2],
    testVector: [0, 1, 0],
  },
];

/**
 * Exact right-handed 3D orthogonal basis Q = [q1, q2, q3] in SO(3):
 *   q1 = (1, 1, 0) / sqrt(2)
 *   q2 = (-1, 1, 2) / sqrt(6)
 *   q3 = (1, -1, 1) / sqrt(3)
 */
const INV_SQRT2 = 1 / Math.sqrt(2);
const INV_SQRT6 = 1 / Math.sqrt(6);
const INV_SQRT3 = 1 / Math.sqrt(3);

export const ROT_SYM_BASIS: [Vec3Tuple, Vec3Tuple, Vec3Tuple] = [
  [INV_SQRT2, INV_SQRT2, 0],
  [-INV_SQRT6, INV_SQRT6, 2 * INV_SQRT6],
  [INV_SQRT3, -INV_SQRT3, INV_SQRT3],
];

export const SHEAR_OFF_DIAG = 1.2;

export function dot3(a: Vec3Tuple, b: Vec3Tuple): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function norm3(a: Vec3Tuple): number {
  return Math.sqrt(dot3(a, a));
}

export function normalize3(a: Vec3Tuple): Vec3Tuple {
  const len = norm3(a);
  if (len < 1e-12) return [1, 0, 0];
  return [a[0] / len, a[1] / len, a[2] / len];
}

export function mulMat3Vec3(m: Mat3Rows, v: Vec3Tuple): Vec3Tuple {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

export function angleBetweenDeg(a: Vec3Tuple, b: Vec3Tuple): number {
  const na = norm3(a);
  const nb = norm3(b);
  if (na < 1e-10 || nb < 1e-10) return 0;
  const cosVal = Math.max(-1, Math.min(1, dot3(a, b) / (na * nb)));
  return (Math.acos(cosVal) * 180) / Math.PI;
}

export interface LinearEigenAnalysis {
  preset: LinearPresetId;
  lambdas: [number, number, number];
  t: number;
  isSymmetric: boolean;
  isDiagonalizable: boolean;
  /** Target matrix A */
  matrixA: Mat3Rows;
  /** Interpolated linear map M(t) = (1 - t) I + t A */
  matrixAtT: Mat3Rows;
  /** Unit eigenvector directions (3 for diagonalizable; 2 distinct when shear is defective) */
  eigenAxes: Array<{
    index: number;
    lambda: number;
    dir: Vec3Tuple;
    transformedAtT: Vec3Tuple;
    deflectionDeg: number;
  }>;
  /** Angle between first two eigenvectors (90 deg for symmetric, != 90 deg for shear) */
  axis12AngleDeg: number;
  /** Non-eigenvector test vector before & after M(t) */
  testStart: Vec3Tuple;
  testAtT: Vec3Tuple;
  testDeflectionDeg: number;
  testStretchRatio: number;
  /** Matrix invariants */
  traceA: number;
  detA: number;
  /** Semi-axes of quadric ellipsoid x^T A x = 1 (symmetric presets) */
  semiAxes: [number, number, number];
  /** Pre-formatted pure raw LaTeX expressions (Rule B) */
  matrixLatex: string;
  charEqLatex: string;
  quadricStdLatex: string;
}

function fmtSigned(val: number, digits = 2): string {
  const rounded = Math.abs(val) < 1e-9 ? 0 : val;
  return rounded.toFixed(digits);
}

function fmtFactor(lambda: number): string {
  const v = Math.abs(lambda) < 1e-9 ? 0 : lambda;
  if (v === 0) return '\\lambda';
  return v > 0
    ? `(\\lambda - ${v.toFixed(1)})`
    : `(\\lambda + ${Math.abs(v).toFixed(1)})`;
}

export function computeLinearEigenAnalysis(
  preset: LinearPresetId,
  l1: number,
  l2: number,
  l3: number,
  t: number
): LinearEigenAnalysis {
  const lambdas: [number, number, number] = [l1, l2, l3];
  const clampedT = Math.max(0, Math.min(1, t));
  const presetSpec = LINEAR_PRESETS.find((p) => p.id === preset) ?? LINEAR_PRESETS[0];

  let matrixA: Mat3Rows;
  let eigenDirs: [Vec3Tuple, Vec3Tuple, Vec3Tuple];
  let isSymmetric = true;
  let isDiagonalizable = true;

  if (preset === 'diag_pd') {
    matrixA = [
      [l1, 0, 0],
      [0, l2, 0],
      [0, 0, l3],
    ];
    eigenDirs = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  } else if (preset === 'rot_sym') {
    // A = sum_k lambda_k q_k q_k^T
    const [q1, q2, q3] = ROT_SYM_BASIS;
    const qs: [Vec3Tuple, Vec3Tuple, Vec3Tuple] = [q1, q2, q3];
    const rows: Mat3Rows = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        rows[r][c] =
          l1 * qs[0][r] * qs[0][c] +
          l2 * qs[1][r] * qs[1][c] +
          l3 * qs[2][r] * qs[2][c];
      }
    }
    matrixA = rows;
    eigenDirs = [q1, q2, q3];
  } else {
    isSymmetric = false;
    const k = SHEAR_OFF_DIAG;
    matrixA = [
      [l1, k, 0],
      [0, l2, 0],
      [0, 0, l3],
    ];
    const diff = l2 - l1;
    if (Math.abs(diff) < 1e-4) {
      isDiagonalizable = false;
      eigenDirs = [
        [1, 0, 0],
        [1, 0, 0],
        [0, 0, 1],
      ];
    } else {
      eigenDirs = [
        [1, 0, 0],
        normalize3([k, diff, 0]),
        [0, 0, 1],
      ];
    }
  }

  const matrixAtT: Mat3Rows = [
    [
      (1 - clampedT) + clampedT * matrixA[0][0],
      clampedT * matrixA[0][1],
      clampedT * matrixA[0][2],
    ],
    [
      clampedT * matrixA[1][0],
      (1 - clampedT) + clampedT * matrixA[1][1],
      clampedT * matrixA[1][2],
    ],
    [
      clampedT * matrixA[2][0],
      clampedT * matrixA[2][1],
      (1 - clampedT) + clampedT * matrixA[2][2],
    ],
  ];

  const eigenAxes = eigenDirs.map((dir, index) => {
    const transformedAtT = mulMat3Vec3(matrixAtT, dir);
    return {
      index: index + 1,
      lambda: lambdas[index],
      dir,
      transformedAtT,
      deflectionDeg: angleBetweenDeg(dir, transformedAtT),
    };
  });

  const axis12AngleDeg = isDiagonalizable
    ? angleBetweenDeg(eigenDirs[0], eigenDirs[1])
    : 0;

  const testStart = normalize3(presetSpec.testVector);
  const testAtT = mulMat3Vec3(matrixAtT, testStart);
  const testDeflectionDeg = angleBetweenDeg(testStart, testAtT);
  const testStretchRatio = norm3(testAtT);

  const traceA = l1 + l2 + l3;
  const detA = l1 * l2 * l3;
  const semiAxes: [number, number, number] = [
    1 / Math.sqrt(Math.max(0.05, l1)),
    1 / Math.sqrt(Math.max(0.05, l2)),
    1 / Math.sqrt(Math.max(0.05, l3)),
  ];

  const matrixLatex = `A = \\begin{pmatrix} ${fmtSigned(matrixA[0][0])} & ${fmtSigned(matrixA[0][1])} & ${fmtSigned(matrixA[0][2])} \\\\ ${fmtSigned(matrixA[1][0])} & ${fmtSigned(matrixA[1][1])} & ${fmtSigned(matrixA[1][2])} \\\\ ${fmtSigned(matrixA[2][0])} & ${fmtSigned(matrixA[2][1])} & ${fmtSigned(matrixA[2][2])} \\end{pmatrix}`;
  const charEqLatex = `|\\lambda E - A| = ${fmtFactor(l1)}${fmtFactor(l2)}${fmtFactor(l3)} = 0`;
  const quadricStdLatex = isSymmetric
    ? `f(\\mathbf{y}) = ${l1.toFixed(1)}y_1^2 + ${l2.toFixed(1)}y_2^2 + ${l3.toFixed(1)}y_3^2 = 1`
    : isDiagonalizable
      ? `A \\sim \\operatorname{diag}(${l1.toFixed(1)}, ${l2.toFixed(1)}, ${l3.toFixed(1)}),\\quad \\angle(\\mathbf{v}_1, \\mathbf{v}_2) = ${axis12AngleDeg.toFixed(1)}^\\circ \\neq 90^\\circ`
      : `\\lambda_1 = \\lambda_2 = ${l1.toFixed(1)},\\quad r(\\lambda_1 E - A) = 2 \\implies \\text{不可相似对角化}`;

  return {
    preset,
    lambdas,
    t: clampedT,
    isSymmetric,
    isDiagonalizable,
    matrixA,
    matrixAtT,
    eigenAxes,
    axis12AngleDeg,
    testStart,
    testAtT,
    testDeflectionDeg,
    testStretchRatio,
    traceA,
    detA,
    semiAxes,
    matrixLatex,
    charEqLatex,
    quadricStdLatex,
  };
}

/**
 * Evaluates the deformed surface point for a unit sphere vertex u = (ux, uy, uz).
 * - For symmetric positive definite presets (`diag_pd` / `rot_sym`):
 *   Interpolates smoothly from unit sphere (t = 0) to exact quadric ellipsoid x^T A x = 1 (t = 1),
 *   satisfying x^T A(t) x = 1 at every t in [0, 1] where A(t) = (1 - t) I + t A.
 * - For `shear`:
 *   Applies the linear transformation M(t) = (1 - t) I + t A directly to the unit sphere (scaled softly
 *   by 0.78 when stretched wide so the sheared ellipsoid stays centered in the viewport).
 */
export function mapUnitSphereVertex(
  u: Vec3Tuple,
  analysis: LinearEigenAnalysis
): Vec3Tuple {
  const { preset, lambdas, t, matrixAtT } = analysis;
  if (preset === 'diag_pd') {
    const s1 = 1 / Math.sqrt(Math.max(0.05, 1 - t + t * lambdas[0]));
    const s2 = 1 / Math.sqrt(Math.max(0.05, 1 - t + t * lambdas[1]));
    const s3 = 1 / Math.sqrt(Math.max(0.05, 1 - t + t * lambdas[2]));
    return [u[0] * s1, u[1] * s2, u[2] * s3];
  }
  if (preset === 'rot_sym') {
    const [q1, q2, q3] = ROT_SYM_BASIS;
    const c1 = dot3(q1, u) / Math.sqrt(Math.max(0.05, 1 - t + t * lambdas[0]));
    const c2 = dot3(q2, u) / Math.sqrt(Math.max(0.05, 1 - t + t * lambdas[1]));
    const c3 = dot3(q3, u) / Math.sqrt(Math.max(0.05, 1 - t + t * lambdas[2]));
    return [
      c1 * q1[0] + c2 * q2[0] + c3 * q3[0],
      c1 * q1[1] + c2 * q2[1] + c3 * q3[1],
      c1 * q1[2] + c2 * q2[2] + c3 * q3[2],
    ];
  }
  // Shear linear image M(t) u
  const mapped = mulMat3Vec3(matrixAtT, u);
  const scale = 0.72;
  return [mapped[0] * scale, mapped[1] * scale, mapped[2] * scale];
}

// ============================================================================
// Scene 5 Analytical Engine: Total Differential Tangent Plane & Directional Derivative
// ============================================================================

export const TANGENT_SURFACE_PRESETS: TangentSurfacePresetSpec[] = [
  {
    id: 'paraboloid',
    label: '椭圆抛物面',
    formula: '$z = 0.4x^2 + 0.3y^2$',
    defaultPoint: [0.8, 0.6],
    defaultThetaDeg: 30,
  },
  {
    id: 'saddle',
    label: '双曲鞍面',
    formula: '$z = 0.4x^2 - 0.4y^2$',
    defaultPoint: [0.8, 0.5],
    defaultThetaDeg: 330,
  },
  {
    id: 'wave',
    label: '波浪曲面',
    formula: '$z = 0.6\\sin(1.2x)\\cos(1.2y)$',
    defaultPoint: [0.5, 0.4],
    defaultThetaDeg: 20,
  },
];

export function evalTangentSurface(
  preset: TangentSurfacePresetId,
  x: number,
  y: number
): { z: number; fx: number; fy: number } {
  if (preset === 'paraboloid') {
    return {
      z: 0.4 * x * x + 0.3 * y * y,
      fx: 0.8 * x,
      fy: 0.6 * y,
    };
  }
  if (preset === 'saddle') {
    return {
      z: 0.4 * x * x - 0.4 * y * y,
      fx: 0.8 * x,
      fy: -0.8 * y,
    };
  }
  // wave: 0.6 * sin(1.2 x) * cos(1.2 y)
  const k = 1.2;
  const sx = Math.sin(k * x);
  const cx = Math.cos(k * x);
  const sy = Math.sin(k * y);
  const cy = Math.cos(k * y);
  return {
    z: 0.6 * sx * cy,
    fx: 0.6 * k * cx * cy,
    fy: -0.6 * k * sx * sy,
  };
}

export interface TangentGradAnalysis {
  preset: TangentSurfacePresetId;
  x0: number;
  y0: number;
  z0: number;
  fx: number;
  fy: number;
  gradNorm: number;
  gradAngleDeg: number;
  thetaDeg: number;
  dirX: number;
  dirY: number;
  directionalDerivative: number;
  angleToGradDeg: number;
  statusLabel: string;
  statusTone: 'emerald' | 'warn' | 'neutral';
  totalDiffLatex: string;
  gradLatex: string;
  dirDerivLatex: string;
}

function formatLinearTerm(coeff: number, variable: string, isFirst: boolean): string {
  const c = Math.abs(coeff) < 1e-4 ? 0 : coeff;
  const absStr = Math.abs(c).toFixed(2);
  if (isFirst) {
    return c < 0 ? `-${absStr}\\,${variable}` : `${absStr}\\,${variable}`;
  }
  return c < 0 ? `- ${absStr}\\,${variable}` : `+ ${absStr}\\,${variable}`;
}

export function computeTangentGradAnalysis(
  preset: TangentSurfacePresetId,
  x0: number,
  y0: number,
  thetaDeg: number
): TangentGradAnalysis {
  const { z: z0, fx, fy } = evalTangentSurface(preset, x0, y0);
  const gradNorm = Math.hypot(fx, fy);
  const rawGradDeg = (Math.atan2(fy, fx) * 180) / Math.PI;
  const gradAngleDeg = ((rawGradDeg % 360) + 360) % 360;

  const normThetaDeg = ((thetaDeg % 360) + 360) % 360;
  const thetaRad = (normThetaDeg * Math.PI) / 180;
  const dirX = Math.cos(thetaRad);
  const dirY = Math.sin(thetaRad);
  const directionalDerivative = fx * dirX + fy * dirY;

  let angleToGradDeg = 0;
  if (gradNorm > 1e-5) {
    const cosAlpha = Math.max(
      -1,
      Math.min(1, directionalDerivative / gradNorm)
    );
    angleToGradDeg = (Math.acos(cosAlpha) * 180) / Math.PI;
  }

  let statusLabel: string;
  let statusTone: 'emerald' | 'warn' | 'neutral';
  if (gradNorm < 1e-3) {
    statusLabel = '驻点（梯度为零向量）';
    statusTone = 'neutral';
  } else if (angleToGradDeg <= 12) {
    statusLabel = '接近最速上升（对齐梯度）';
    statusTone = 'emerald';
  } else if (Math.abs(angleToGradDeg - 90) <= 10) {
    statusLabel = '沿等高线切向（变化率 ≈ 0）';
    statusTone = 'neutral';
  } else if (angleToGradDeg >= 168) {
    statusLabel = '接近最速下降（反梯度）';
    statusTone = 'warn';
  } else if (directionalDerivative > 0) {
    statusLabel = '沿方向上升（正方向导数）';
    statusTone = 'emerald';
  } else {
    statusLabel = '沿方向下降（负方向导数）';
    statusTone = 'warn';
  }

  const totalDiffLatex = `dz = ${formatLinearTerm(fx, 'dx', true)} ${formatLinearTerm(fy, 'dy', false)}`;
  const gradLatex = `\\nabla f(${x0.toFixed(2)}, ${y0.toFixed(2)}) = (${fx.toFixed(2)},\\, ${fy.toFixed(2)}),\\quad \\|\\nabla f\\| = ${gradNorm.toFixed(3)}`;
  const dirDerivLatex = `\\frac{\\partial f}{\\partial l} = \\nabla f \\cdot \\mathbf{e}_l = ${directionalDerivative.toFixed(3)}`;

  return {
    preset,
    x0,
    y0,
    z0,
    fx,
    fy,
    gradNorm,
    gradAngleDeg,
    thetaDeg: normThetaDeg,
    dirX,
    dirY,
    directionalDerivative,
    angleToGradDeg,
    statusLabel,
    statusTone,
    totalDiffLatex,
    gradLatex,
    dirDerivLatex,
  };
}
