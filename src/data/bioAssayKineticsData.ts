// ============================================================================
// NJU Biology (634/852) Enzyme Kinetics Engine & 12 Experimental Assay Cases
// Pure mathematical kinetics + procedural vector SVG specs (0 external images,
// 0 raw ** markdown asterisks, 0 Emoji, strict KaTeX Rule A & Rule B).
// ============================================================================

export type InhibitionMode =
  | 'none'
  | 'competitive'
  | 'noncompetitive'
  | 'uncompetitive';

export interface ApparentKineticsInput {
  vmax: number;
  km: number;
  iOverKi: number;
  mode: InhibitionMode;
}

export interface ApparentKineticsResult {
  mode: InhibitionMode;
  alpha: number;
  vmaxApp: number;
  kmApp: number;
  lbSlope: number;
  lbYIntercept: number;
  lbXIntercept: number;
  baseSlope: number;
  baseYIntercept: number;
  baseXIntercept: number;
}

export interface InhibitionModeMeta {
  id: InhibitionMode;
  name: string;
  englishName: string;
  bindingTarget: string;
  kmTrend: string;
  vmaxTrend: string;
  lbIntersection: string;
  /** Pure raw LaTeX (Rule B: NO leading/trailing $) */
  formulaLatex: string;
  /** Prose with $...$ (Rule A) */
  equationProse: string;
  classicExamples: string;
  njuExamTip: string;
  flashcardFront: string;
  flashcardBack: string;
  /** Pure raw LaTeX (Rule B: NO leading/trailing $) */
  flashcardLatex: string;
}

export function computeApparentKinetics(
  input: ApparentKineticsInput
): ApparentKineticsResult {
  const vmax = Math.max(1, input.vmax);
  const km = Math.max(0.1, input.km);
  const ratio = Math.max(0, input.iOverKi);
  const alpha = input.mode === 'none' ? 1 : 1 + ratio;

  let vmaxApp = vmax;
  let kmApp = km;

  switch (input.mode) {
    case 'none':
      vmaxApp = vmax;
      kmApp = km;
      break;
    case 'competitive':
      vmaxApp = vmax;
      kmApp = km * alpha;
      break;
    case 'noncompetitive':
      vmaxApp = vmax / alpha;
      kmApp = km;
      break;
    case 'uncompetitive':
      vmaxApp = vmax / alpha;
      kmApp = km / alpha;
      break;
  }

  return {
    mode: input.mode,
    alpha,
    vmaxApp,
    kmApp,
    lbSlope: kmApp / vmaxApp,
    lbYIntercept: 1 / vmaxApp,
    lbXIntercept: -1 / kmApp,
    baseSlope: km / vmax,
    baseYIntercept: 1 / vmax,
    baseXIntercept: -1 / km,
  };
}

export function evalMichaelisMentenVelocity(
  substrate: number,
  vmaxApp: number,
  kmApp: number
): number {
  const s = Math.max(0, substrate);
  return (vmaxApp * s) / (kmApp + s);
}

export function evalLineweaverBurk(
  invSubstrate: number,
  vmaxApp: number,
  kmApp: number
): number {
  return (kmApp / vmaxApp) * invSubstrate + 1 / vmaxApp;
}

export const INHIBITION_MODE_META: Record<InhibitionMode, InhibitionModeMeta> = {
  none: {
    id: 'none',
    name: '无抑制（对照）',
    englishName: 'Uninhibited Control',
    bindingTarget: '仅发生 $E + S \\rightleftharpoons ES \\to E + P$',
    kmTrend: '$K_m$ 基准值',
    vmaxTrend: '$V_{\\max}$ 基准值',
    lbIntersection: '基准直线：纵截距 $\\frac{1}{V_{\\max}}$，横截距 $-\\frac{1}{K_m}$',
    formulaLatex:
      'v = \\frac{V_{\\max}[S]}{K_m + [S]}, \\quad \\frac{1}{v} = \\frac{K_m}{V_{\\max}}\\frac{1}{[S]} + \\frac{1}{V_{\\max}}',
    equationProse:
      '当 $[S] = K_m$ 时，反应初速率恰好达到最大速率的一半 $v = \\frac{1}{2}V_{\\max}$；$K_m$ 越小通常反映酶对底物亲和力越高（在 $k_{-1} \\gg k_2$ 近似成立时）。',
    classicExamples: '标准单底物米氏酶基准体系（如己糖激酶对葡萄糖的稳态初速率测定）',
    njuExamTip:
      '南大生化计算大题常给出不同 $[S]$ 下的 $v$ 值，要求在 Lineweaver-Burk 双倒数图上通过纵横截距反推 $V_{\\max}$、$K_m$ 与抑制剂常数 $K_i$。',
    flashcardFront:
      '【南大生化 · 米氏方程】双倒数作图（Lineweaver-Burk）中斜率、纵截距与横截距分别代表什么物理量？',
    flashcardBack:
      '直线方程以 $\\frac{1}{[S]}$ 为横轴、$\\frac{1}{v}$ 为纵轴：斜率为 $\\frac{K_m}{V_{\\max}}$，纵轴截距为 $\\frac{1}{V_{\\max}}$，负横轴截距为 $-\\frac{1}{K_m}$。',
    flashcardLatex:
      '\\frac{1}{v} = \\frac{K_m}{V_{\\max}}\\cdot\\frac{1}{[S]} + \\frac{1}{V_{\\max}}',
  },
  competitive: {
    id: 'competitive',
    name: '竞争性抑制',
    englishName: 'Competitive Inhibition',
    bindingTarget: '抑制剂 $I$ 仅可逆结合游离酶 $E$ 的活性中心（形成 $EI$）',
    kmTrend: '$K_m^{\\text{app}} = \\alpha K_m$ 增大',
    vmaxTrend: '$V_{\\max}^{\\text{app}} = V_{\\max}$ 不变',
    lbIntersection: '两直线相交于纵轴 $(0, \\frac{1}{V_{\\max}})$，横截距右移趋近原点',
    formulaLatex:
      '\\frac{1}{v} = \\frac{\\alpha K_m}{V_{\\max}}\\frac{1}{[S]} + \\frac{1}{V_{\\max}}, \\quad \\alpha = 1 + \\frac{[I]}{K_i}',
    equationProse:
      '提高底物浓度 $[S] \\to \\infty$ 可把竞争性抑制剂从活性中心完全挤出，因此 $V_{\\max}$ 不变，但达到半最大速率需要更高的 $[S]$，即表观 $K_m^{\\text{app}}$ 增大 $\\alpha$ 倍。',
    classicExamples:
      '丙二酸抑制琥珀酸脱氢酶、他汀类抑制 HMG-CoA 还原酶、甲氨蝶呤抑制二氢叶酸还原酶',
    njuExamTip:
      '南大高频辨析：竞争性抑制剂与底物结构通常相似，通过增大 $[S]$ 可逆转抑制；双倒数图呈现「纵截距锁死、斜率变陡」特征。',
    flashcardFront:
      '【南大生化 · 竞争性抑制】表观 $K_m^{\\text{app}}$、$V_{\\max}^{\\text{app}}$ 如何变化？Lineweaver-Burk 两线交点在何处？',
    flashcardBack:
      '抑制剂仅结合游离酶 $E$：$K_m^{\\text{app}} = (1+[I]/K_i)K_m$ 增大，$V_{\\max}^{\\text{app}} = V_{\\max}$ 不变；双倒数直线相交于纵轴 $(0, 1/V_{\\max})$，横截距向右移向原点。实例：丙二酸抑制琥珀酸脱氢酶。',
    flashcardLatex:
      'K_m^{\\text{app}} = \\left(1 + \\frac{[I]}{K_i}\\right)K_m, \\quad V_{\\max}^{\\text{app}} = V_{\\max}',
  },
  noncompetitive: {
    id: 'noncompetitive',
    name: '非竞争性抑制',
    englishName: 'Pure Non-competitive Inhibition',
    bindingTarget: '抑制剂 $I$ 等亲和力结合游离酶 $E$ 与 $ES$ 复合物（非活性中心）',
    kmTrend: '$K_m^{\\text{app}} = K_m$ 不变',
    vmaxTrend: '$V_{\\max}^{\\text{app}} = V_{\\max}/\\alpha$ 降低',
    lbIntersection: '两直线相交于负横轴 $(-\\frac{1}{K_m}, 0)$，纵截距上移',
    formulaLatex:
      '\\frac{1}{v} = \\frac{\\alpha K_m}{V_{\\max}}\\frac{1}{[S]} + \\frac{\\alpha}{V_{\\max}}, \\quad \\alpha = 1 + \\frac{[I]}{K_i}',
    equationProse:
      '纯非竞争性抑制下 $K_i = K_i\'$，抑制剂不干扰底物与活性中心结合，故 $K_m$ 保持不变；但 $ESI$ 无法生成产物，相当于降低了有效功能酶总量，导致 $V_{\\max}^{\\text{app}}$ 按 $1/\\alpha$ 下降。',
    classicExamples:
      '重金属离子（$\\text{Ag}^+$、$\\text{Hg}^{2+}$）结合非活性中心巯基、部分变构酶抑制剂',
    njuExamTip:
      '增加底物浓度 $[S]$ 无法解除非竞争性抑制！双倒数图上表现为「负横轴交点不动、纵截距抬升、斜率变陡」。注意区分纯非竞争性与混合型抑制（$K_i \\neq K_i\'$ 时交点落在第二或第三象限）。',
    flashcardFront:
      '【南大生化 · 非竞争性抑制】纯非竞争性抑制如何影响 $K_m$ 与 $V_{\\max}$？能否靠提高 $[S]$ 解除？',
    flashcardBack:
      '抑制剂以相等亲和力结合 $E$ 与 $ES$（$K_i = K_i\'$）：$K_m^{\\text{app}} = K_m$ 不变，$V_{\\max}^{\\text{app}} = V_{\\max}/(1+[I]/K_i)$ 降低；增加 $[S]$ 无法解除抑制；双倒数直线相交于负横轴 $(-1/K_m, 0)$。',
    flashcardLatex:
      'K_m^{\\text{app}} = K_m, \\quad V_{\\max}^{\\text{app}} = \\frac{V_{\\max}}{1 + [I]/K_i}',
  },
  uncompetitive: {
    id: 'uncompetitive',
    name: '反竞争性抑制',
    englishName: 'Uncompetitive Inhibition',
    bindingTarget: '抑制剂 $I$ 仅结合已形成的 $ES$ 复合物（生成死胡同复合物 $ESI$）',
    kmTrend: '$K_m^{\\text{app}} = K_m/\\alpha$ 降低',
    vmaxTrend: '$V_{\\max}^{\\text{app}} = V_{\\max}/\\alpha$ 同比例降低',
    lbIntersection: '斜率 $\\frac{K_m}{V_{\\max}}$ 恒定不变，两条双倒数直线严格平行',
    formulaLatex:
      '\\frac{1}{v} = \\frac{K_m}{V_{\\max}}\\frac{1}{[S]} + \\frac{\\alpha}{V_{\\max}}, \\quad \\alpha = 1 + \\frac{[I]}{K_i}',
    equationProse:
      '抑制剂消耗 $ES$ 生成 $ESI$，按勒夏特列原理拉动 $E + S \\to ES$ 右移，表观亲和力反而显得提高（$K_m^{\\text{app}}$ 减小）；同时 $V_{\\max}^{\\text{app}}$ 等比例下降，使比值 $K_m^{\\text{app}}/V_{\\max}^{\\text{app}}$ 不变。',
    classicExamples:
      '锂离子（$\\text{Li}^+$）抑制肌醇单磷酸酶、草甘膦抑制植物 EPSP 合酶、双底物有序反应体系',
    njuExamTip:
      '考场上看到「双倒数平行直线」立刻锁定反竞争性抑制！且它具有独特生理效应：底物浓度 $[S]$ 越高，$ES$ 越多，反竞争性抑制比例反而越强。',
    flashcardFront:
      '【南大生化 · 反竞争性抑制】为何 Lineweaver-Burk 图会出现严格平行直线？$K_m^{\\text{app}}$ 与 $V_{\\max}^{\\text{app}}$ 怎样变化？',
    flashcardBack:
      '抑制剂仅结合 $ES$ 复合物：$K_m^{\\text{app}} = K_m/\\alpha$ 与 $V_{\\max}^{\\text{app}} = V_{\\max}/\\alpha$ 同比例下降，故斜率 $K_m^{\\text{app}}/V_{\\max}^{\\text{app}} = K_m/V_{\\max}$ 恒定，两双倒数直线平行；纵截距上移，横截距左移远离原点。',
    flashcardLatex:
      'K_m^{\\text{app}} = \\frac{K_m}{\\alpha}, \\quad V_{\\max}^{\\text{app}} = \\frac{V_{\\max}}{\\alpha}, \\quad \\frac{K_m^{\\text{app}}}{V_{\\max}^{\\text{app}}} = \\frac{K_m}{V_{\\max}}',
  },
};

// ============================================================================
// 12 Procedural Scientific SVG Experimental Assay Troubleshooting Cases
// Distribution: Western Blot (4) + PCR Gel (3) + ChIP/Luciferase (2) + FACS (3)
// ============================================================================

export type BioAssayCategory =
  | 'western_blot'
  | 'pcr_gel'
  | 'chip_luciferase'
  | 'facs';

export interface BlotBandSpec {
  laneIndex: number;
  /** Vertical position inside strip: 0 (top/high MW) to 1 (bottom/low MW) */
  yPos: number;
  /** 0.05..1.0 darkness/intensity */
  intensity: number;
  /** Band thickness in SVG px (default 7) */
  thickness?: number;
  /** Optional blur/fuzziness flag for degraded or hazy bands */
  fuzzy?: boolean;
}

export interface WesternBlotStripSpec {
  title: string;
  mwLabel: string;
  bands: BlotBandSpec[];
  /** Extra blot-wide background gray level 0..1 */
  backgroundHaze?: number;
  /** Show faint vertical smear streaks */
  smearLanes?: number[];
  /** Optional callout arrow */
  callout?: { laneIndex: number; yPos: number; label: string };
}

export interface WesternBlotVisualSpec {
  kind: 'western_blot';
  lanes: string[];
  markers: Array<{ label: string; yPos: number }>;
  strips: WesternBlotStripSpec[];
  caption: string;
}

export interface PcrGelBandSpec {
  laneIndex: number;
  /** 0 (well/large bp) to 1 (bottom/small bp) */
  yPos: number;
  intensity: number;
  thickness?: number;
  fuzzy?: boolean;
}

export interface PcrGelVisualSpec {
  kind: 'pcr_gel';
  lanes: string[];
  ladder: Array<{ bpLabel: string; yPos: number; bright?: boolean }>;
  bands: PcrGelBandSpec[];
  callout?: { laneIndex: number; yPos: number; label: string };
  caption: string;
}

export interface BarAssayGroupSpec {
  label: string;
  bars: Array<{
    seriesName: string;
    value: number;
    sd: number;
    tone: 'primary' | 'control' | 'warn' | 'danger';
  }>;
  significance?: string;
}

export interface BarAssayVisualSpec {
  kind: 'bar_assay';
  yAxisLabel: string;
  yMax: number;
  groups: BarAssayGroupSpec[];
  legend: Array<{ label: string; tone: 'primary' | 'control' | 'warn' | 'danger' }>;
  noteBadge?: string;
  caption: string;
}

export interface FacsHistogramVisualSpec {
  kind: 'facs_histogram';
  xAxisLabel: string;
  yAxisLabel: string;
  controlPeaks: { g1: number; s: number; g2m: number };
  treatedPeaks: { g1: number; s: number; g2m: number };
  controlStats: { g1Pct: string; sPct: string; g2mPct: string };
  treatedStats: { g1Pct: string; sPct: string; g2mPct: string };
  treatedLabel: string;
  caption: string;
}

export interface FacsQuadrantVisualSpec {
  kind: 'facs_quadrant';
  xAxisLabel: string;
  yAxisLabel: string;
  seed: number;
  /** Counts and center/spread in normalized [0..1] quadrant coordinates */
  clusters: Array<{
    cx: number;
    cy: number;
    sx: number;
    sy: number;
    count: number;
    tone: 'live' | 'early' | 'late' | 'necrotic';
  }>;
  quadrantLabels: {
    q1: { code: string; pct: string; desc: string };
    q2: { code: string; pct: string; desc: string };
    q3: { code: string; pct: string; desc: string };
    q4: { code: string; pct: string; desc: string };
  };
  caption: string;
}

export type BioAssayVisualSpec =
  | WesternBlotVisualSpec
  | PcrGelVisualSpec
  | BarAssayVisualSpec
  | FacsHistogramVisualSpec
  | FacsQuadrantVisualSpec;

export interface BioAssayCase {
  id: string;
  code: string;
  category: BioAssayCategory;
  categoryLabel: string;
  title: string;
  subtitle: string;
  difficulty: '基础' | '进阶' | '压轴';
  linkedNodeId: string;
  visualSpec: BioAssayVisualSpec;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  diagnosisSummary: string;
  explanation: string;
  remediationSteps: [string, string, string];
  flashcardFront: string;
  flashcardBack: string;
  /** Optional pure raw LaTeX (Rule B: no $) */
  flashcardLatex?: string;
}

export const BIO_ASSAY_CATEGORY_LABELS: Record<'all' | BioAssayCategory, string> = {
  all: '全部图谱 (12)',
  western_blot: 'Western Blot (4)',
  pcr_gel: 'PCR 琼脂糖电泳 (3)',
  chip_luciferase: 'ChIP & 双荧光素酶 (2)',
  facs: '流式细胞术 FACS (3)',
};

export const BIO_ASSAY_CASES: BioAssayCase[] = [
  // ==========================================================================
  // Western Blot (4 Cases)
  // ==========================================================================
  {
    id: 'wb-01',
    code: 'WB-01',
    category: 'western_blot',
    categoryLabel: 'Western Blot',
    title: '目的条带看似下调，但内参明显不齐',
    subtitle: 'SDS-PAGE 上样量失衡与 BCA 蛋白定量误差判读',
    difficulty: '基础',
    linkedNodeId: 'node-bio-8',
    visualSpec: {
      kind: 'western_blot',
      lanes: ['Ctrl-1', 'Ctrl-2', 'Drug-1', 'Drug-2'],
      markers: [
        { label: '70 kDa', yPos: 0.2 },
        { label: '55 kDa', yPos: 0.5 },
        { label: '35 kDa', yPos: 0.8 },
      ],
      strips: [
        {
          title: 'Target Protein X',
          mwLabel: '55 kDa',
          bands: [
            { laneIndex: 0, yPos: 0.5, intensity: 0.9, thickness: 9 },
            { laneIndex: 1, yPos: 0.5, intensity: 0.86, thickness: 9 },
            { laneIndex: 2, yPos: 0.5, intensity: 0.32, thickness: 6 },
            { laneIndex: 3, yPos: 0.5, intensity: 0.28, thickness: 5 },
          ],
          callout: { laneIndex: 2, yPos: 0.5, label: '信号同步减弱' },
        },
        {
          title: 'GAPDH (内参)',
          mwLabel: '36 kDa',
          bands: [
            { laneIndex: 0, yPos: 0.52, intensity: 0.92, thickness: 10 },
            { laneIndex: 1, yPos: 0.52, intensity: 0.88, thickness: 10 },
            { laneIndex: 2, yPos: 0.52, intensity: 0.34, thickness: 6 },
            { laneIndex: 3, yPos: 0.52, intensity: 0.29, thickness: 5 },
          ],
          callout: { laneIndex: 3, yPos: 0.52, label: '内参严重偏浅' },
        },
      ],
      caption: 'Drug 处理组目的蛋白与 GAPDH 内参条带灰度按近似相同比例同时下降。',
    },
    question:
      '某同学用药物处理细胞后跑 Western Blot，看到 Drug-1 与 Drug-2 泳道的 Target Protein X 条带明显变浅，遂得出「药物显著降解蛋白 X」的结论。结合下方 GAPDH 内参条带，最准确的审稿意见是哪一项？',
    options: [
      '该结论不可信：Drug 组 GAPDH 内参同步大幅变浅，提示总蛋白上样量不足或定量失准，归一化后 Target/GAPDH 比值并无真实下降',
      '该结论完全成立：只要目的条带绝对灰度下降超过 50%，即可直接判定蛋白显著降解',
      '说明一抗发生交叉反应，必须把二抗更换为抗兔 IgG 才能恢复内参亮度',
      '说明转膜电流过高导致 36 kDa 小分子内参全部穿透 PVDF 膜，应将转膜时间延长一倍',
    ],
    correctIndex: 0,
    diagnosisSummary: '上样量不均一导致假阳性下调（内参归一化失效）',
    explanation:
      'Western Blot 属于半定量实验，必须以管家蛋白（GAPDH、$\\beta$-actin 或 $\\alpha$-Tubulin）作为等量上样对照。本图中 Drug 组目的蛋白灰度与 GAPDH 灰度按同比例下降，比值 $\\text{Target}/\\text{GAPDH}$ 基本恒定，说明极可能是药物引起细胞数量减少后未做规范 BCA 定量配平，或加样时移液误差所致，绝对不能据此下调结论。',
    remediationSteps: [
      '重新提取各组总蛋白并用 BCA 法绘制标准曲线，精确配平各泳道上样总量（如统一 $25\\ \\mu\\text{g}$/孔）。',
      '转膜后立即用丽春红（Ponceau S）染色确认各泳道总蛋白条带一致且无气泡转膜缺陷，再进行封闭孵育。',
      '若药物本身会改变糖酵解酶 GAPDH 表达，应改用总蛋白染色或不受该通路影响的核蛋白/膜蛋白内参校准。',
    ],
    flashcardFront:
      '【南大实验排障 · WB 内参不齐】目的蛋白与 GAPDH 内参同比例变浅时，能否判定目的蛋白表达下调？如何排查？',
    flashcardBack:
      '不能！目的蛋白与内参同比例变浅通常源于 BCA 定量配平失误、上样量不足或局部转膜缺陷，归一化比值并无显著变化。应重新 BCA 配平总蛋白上样量，并用丽春红染色核验转膜均匀性。',
  },
  {
    id: 'wb-02',
    code: 'WB-02',
    category: 'western_blot',
    categoryLabel: 'Western Blot',
    title: '整张 PVDF 膜灰黑高背景与多条非特异杂带',
    subtitle: '封闭不充分、抗体过浓与洗膜不足的综合排查',
    difficulty: '基础',
    linkedNodeId: 'node-bio-8',
    visualSpec: {
      kind: 'western_blot',
      lanes: ['WT', 'OE', 'KO', 'Input'],
      markers: [
        { label: '130 kDa', yPos: 0.14 },
        { label: '70 kDa', yPos: 0.44 },
        { label: '40 kDa', yPos: 0.72 },
        { label: '25 kDa', yPos: 0.9 },
      ],
      strips: [
        {
          title: 'Anti-Protein Y (预期 70 kDa)',
          mwLabel: '全膜曝光',
          backgroundHaze: 0.56,
          smearLanes: [0, 1, 2, 3],
          bands: [
            // Non-specific upper bands in all lanes including KO
            { laneIndex: 0, yPos: 0.2, intensity: 0.62, thickness: 6, fuzzy: true },
            { laneIndex: 1, yPos: 0.2, intensity: 0.65, thickness: 6, fuzzy: true },
            { laneIndex: 2, yPos: 0.2, intensity: 0.6, thickness: 6, fuzzy: true },
            { laneIndex: 3, yPos: 0.2, intensity: 0.66, thickness: 6, fuzzy: true },
            // Expected 70 kDa band (strong in OE, absent in KO)
            { laneIndex: 0, yPos: 0.45, intensity: 0.74, thickness: 8 },
            { laneIndex: 1, yPos: 0.45, intensity: 0.95, thickness: 10 },
            { laneIndex: 3, yPos: 0.45, intensity: 0.78, thickness: 8 },
            // Lower non-specific ladder bands across all lanes
            { laneIndex: 0, yPos: 0.7, intensity: 0.58, thickness: 6, fuzzy: true },
            { laneIndex: 1, yPos: 0.7, intensity: 0.6, thickness: 6, fuzzy: true },
            { laneIndex: 2, yPos: 0.7, intensity: 0.55, thickness: 6, fuzzy: true },
            { laneIndex: 3, yPos: 0.7, intensity: 0.62, thickness: 6, fuzzy: true },
            { laneIndex: 0, yPos: 0.86, intensity: 0.48, thickness: 5, fuzzy: true },
            { laneIndex: 1, yPos: 0.86, intensity: 0.52, thickness: 5, fuzzy: true },
            { laneIndex: 2, yPos: 0.86, intensity: 0.5, thickness: 5, fuzzy: true },
            { laneIndex: 3, yPos: 0.86, intensity: 0.54, thickness: 5, fuzzy: true },
          ],
          callout: { laneIndex: 2, yPos: 0.7, label: 'KO 泳道仍有杂带' },
        },
      ],
      caption: 'PVDF 膜背景灰暗并伴有拖尾；敲除组（KO）在 70 kDa 处消失，但上下游多条杂带依然存在。',
    },
    question:
      '如图全膜曝光结果显示整张 PVDF 膜灰度偏高，且在基因敲除阴性对照（KO）泳道的 120 kDa、40 kDa、25 kDa 位置均出现明显杂带。最核心的原因与优先整改措施是？',
    options: [
      '封闭不充分、抗体浓度过高或 TBST 洗膜不彻底导致非特异性结合；应充分封闭、提高一抗/二抗稀释倍数并延长 TBST 清洗次数',
      '说明基因敲除（KO）完全失败，应立即重新设计 sgRNA 构建稳转株',
      'PVDF 膜未经过甲醇活化导致抗原结合过牢，下次转膜应直接省略甲醇活化步骤',
      '凝胶浓度偏低导致目的蛋白分裂为多个亚基，应把分离胶改为 4% 非变性胶重跑',
    ],
    correctIndex: 0,
    diagnosisSummary: '高背景与抗体非特异吸附（封闭/洗膜/稀释度失当）',
    explanation:
      '注意 KO 泳道在预期分子量 70 kDa 处确实没有条带，证明敲除本身成功且 70 kDa 是真阳性条带；而 KO 泳道在 120/40/25 kDa 仍存在的模糊条带与整膜灰暗背景，是典型的封闭不足、多克隆一抗或 HRP 二抗浓度过高、TBST 中 Tween-20 清洗不充分或曝光期间膜面变干造成的非特异吸附。',
    remediationSteps: [
      '用 5% 脱脂奶粉（或 5% BSA）室温摇床充分封闭 1 小时，操作全程保持膜面湿润避免干膜。',
      '降低一抗与二抗工作浓度（如一抗从 $1:500$ 稀释至 $1:2000$，二抗稀释至 $1:5000$），缩短室温孵育时间或改用 $4^\\circ\\text{C}$ 过夜。',
      '一抗与二抗孵育后各用足量含 $0.1\\%$ Tween-20 的 TBST 清洗至少 $3 \\times 10$ 分钟，必要时换用经过 KO 验证的单克隆抗体。',
    ],
    flashcardFront:
      '【南大实验排障 · WB 高背景杂带】KO 泳道在预期分子量处消失但其他位置仍有杂带且膜背景发黑，原因与对策？',
    flashcardBack:
      '预期分子量处 KO 消失说明敲除有效；其余条带与灰暗背景源于封闭不充分、抗体过浓、洗膜不足或干膜导致的非特异性结合。对策：延长 5% 封闭时间、提高抗体稀释倍数、增加 TBST 清洗并保持膜面湿润。',
  },
  {
    id: 'wb-03',
    code: 'WB-03',
    category: 'western_blot',
    categoryLabel: 'Western Blot',
    title: '总蛋白条带饱满，但磷酸化位点条带全线消失',
    subtitle: '磷酸酶抑制剂缺失与脱脂奶粉酪蛋白封闭陷阱',
    difficulty: '进阶',
    linkedNodeId: 'node-bio-9',
    visualSpec: {
      kind: 'western_blot',
      lanes: ['Starve', 'EGF 5m', 'EGF 15m', 'EGF+LY'],
      markers: [
        { label: '70 kDa', yPos: 0.25 },
        { label: '55 kDa', yPos: 0.55 },
        { label: '35 kDa', yPos: 0.82 },
      ],
      strips: [
        {
          title: 'p-Akt (Ser473)',
          mwLabel: '60 kDa',
          bands: [
            { laneIndex: 1, yPos: 0.48, intensity: 0.08, thickness: 5, fuzzy: true },
            { laneIndex: 2, yPos: 0.48, intensity: 0.1, thickness: 5, fuzzy: true },
          ],
          callout: { laneIndex: 2, yPos: 0.48, label: '阳性刺激组几乎空白' },
        },
        {
          title: 'Total Akt',
          mwLabel: '60 kDa',
          bands: [
            { laneIndex: 0, yPos: 0.48, intensity: 0.88, thickness: 9 },
            { laneIndex: 1, yPos: 0.48, intensity: 0.9, thickness: 9 },
            { laneIndex: 2, yPos: 0.48, intensity: 0.89, thickness: 9 },
            { laneIndex: 3, yPos: 0.48, intensity: 0.87, thickness: 9 },
          ],
        },
        {
          title: 'GAPDH',
          mwLabel: '36 kDa',
          bands: [
            { laneIndex: 0, yPos: 0.52, intensity: 0.9, thickness: 9 },
            { laneIndex: 1, yPos: 0.52, intensity: 0.91, thickness: 9 },
            { laneIndex: 2, yPos: 0.52, intensity: 0.88, thickness: 9 },
            { laneIndex: 3, yPos: 0.52, intensity: 0.9, thickness: 9 },
          ],
        },
      ],
      caption: 'EGF 经典阳性刺激下 Total Akt 与 GAPDH 均强且均一，唯独 p-Akt (Ser473) 信号几乎全无。',
    },
    question:
      '检测 EGF 激活 PI3K-Akt 信号通路时，Total Akt 与 GAPDH 均呈现完美饱满条带，但连 EGF 阳性刺激组的 p-Akt (Ser473) 也几乎空白。下列哪组实验操作失误最直接导致该现象？',
    options: [
      'RIPA 裂解液未加磷酸酶抑制剂（如 $\\text{NaF}$、$\\text{Na}_3\\text{VO}_4$）导致裂解过程中迅速去磷酸化，且封闭液误用含大量磷蛋白酪蛋白的脱脂奶粉',
      '上样缓冲液中忘记加入溴酚蓝指示剂，导致磷酸化蛋白留在浓缩胶中未能进入分离胶',
      'GAPDH 内参表达量过高，在 ECL 发光时抢占了全部底物使 p-Akt 无法显影',
      'EGF 刺激细胞必须持续 48 小时以上才能检测到 Akt 磷酸化，15 分钟远远不够',
    ],
    correctIndex: 0,
    diagnosisSummary: '磷酸酶去磷酸化 + 脱脂奶粉酪蛋白竞争干扰',
    explanation:
      '蛋白磷酸化是高度动态的可逆翻译后修饰：细胞裂解瞬间内源性丝/苏氨酸与酪氨酸磷酸酶大量释放，若裂解液仅加蛋白酶抑制剂而漏加磷酸酶抑制剂（$\\text{NaF}$、$\\text{Na}_3\\text{VO}_4$、$\\beta$-甘油磷酸钠），几分钟内就会彻底去磷酸化；同时脱脂奶粉富含磷酸化酪蛋白（casein），会竞争性结合磷酸化特异性抗体或抬高背景，检测磷酸化蛋白必须改用 5% BSA 封闭与稀释抗体。',
    remediationSteps: [
      '全程冰上操作，裂解液现配现加广谱磷酸酶抑制剂混合液（含 $\\text{NaF}$ 与原钒酸钠 $\\text{Na}_3\\text{VO}_4$）及蛋白酶抑制剂。',
      '将封闭液与一抗稀释液从 5% 脱脂奶粉严格更换为 5% BSA（溶于 TBST），避免酪蛋白磷酸化基团干扰。',
      '磷酸化信号转导响应迅速（通常 5–15 min 达峰），收样前直接弃培养基并用预冷 PBS 快速漂洗，立即加入含抑制剂的裂解液中止反应。',
    ],
    flashcardFront:
      '【南大实验排障 · 磷酸化 WB 空白】Total Akt 饱满但 p-Akt 信号全无，最常见的两大操作陷阱是什么？',
    flashcardBack:
      '两大经典陷阱：① 裂解液漏加磷酸酶抑制剂（$\\text{NaF}$、$\\text{Na}_3\\text{VO}_4$）导致冰上或室温裂解时被内源磷酸酶迅速去磷酸化；② 封闭液误用富含磷蛋白酪蛋白的脱脂奶粉，检测磷酸化修饰必须使用 5% BSA 封闭。',
  },
  {
    id: 'wb-04',
    code: 'WB-04',
    category: 'western_blot',
    categoryLabel: 'Western Blot',
    title: '单抗背景极净却出现紧邻清晰双带（48 / 42 kDa）',
    subtitle: '可变剪接异构体 vs 非特异性杂带的基因敲降判别',
    difficulty: '压轴',
    linkedNodeId: 'node-bio-7',
    visualSpec: {
      kind: 'western_blot',
      lanes: ['siNC', 'siGene-1', 'siGene-2', 'siNC+λPP'],
      markers: [
        { label: '55 kDa', yPos: 0.25 },
        { label: '45 kDa', yPos: 0.5 },
        { label: '35 kDa', yPos: 0.8 },
      ],
      strips: [
        {
          title: 'Anti-Protein Z (单克隆抗体)',
          mwLabel: '48 / 42 kDa',
          bands: [
            // siNC: clean doublet at 48 & 42 kDa
            { laneIndex: 0, yPos: 0.36, intensity: 0.9, thickness: 7 },
            { laneIndex: 0, yPos: 0.58, intensity: 0.86, thickness: 7 },
            // siGene-1 & siGene-2: BOTH bands knocked down!
            { laneIndex: 1, yPos: 0.36, intensity: 0.14, thickness: 5 },
            { laneIndex: 1, yPos: 0.58, intensity: 0.12, thickness: 5 },
            { laneIndex: 2, yPos: 0.36, intensity: 0.11, thickness: 5 },
            { laneIndex: 2, yPos: 0.58, intensity: 0.1, thickness: 5 },
            // siNC + lambda-PPase: doublet remains unchanged!
            { laneIndex: 3, yPos: 0.36, intensity: 0.88, thickness: 7 },
            { laneIndex: 3, yPos: 0.58, intensity: 0.85, thickness: 7 },
          ],
          callout: { laneIndex: 1, yPos: 0.47, label: '双带同步被敲降' },
        },
        {
          title: 'beta-Actin',
          mwLabel: '42 kDa',
          bands: [
            { laneIndex: 0, yPos: 0.52, intensity: 0.9, thickness: 9 },
            { laneIndex: 1, yPos: 0.52, intensity: 0.91, thickness: 9 },
            { laneIndex: 2, yPos: 0.52, intensity: 0.89, thickness: 9 },
            { laneIndex: 3, yPos: 0.52, intensity: 0.9, thickness: 9 },
          ],
        },
      ],
      caption: '两条独立 siRNA 敲降均使 48 kDa 与 42 kDa 双带同步消失，且 λ 蛋白磷酸酶处理后双带位置不变。',
    },
    question:
      '某单克隆抗体在膜背景极干净的条件下同时检出 48 kDa 与 42 kDa 两条锐利条带。进一步用两条独立 siRNA 敲降目标基因后双带同步消失，而用 $\\lambda$-磷酸酶（$\\lambda$PP）处理裂解液后上带并未向下带坍缩。据此最严谨的分子生物学推断是？',
    options: [
      '两条带均来源于目标基因本身，最可能为真核 mRNA 可变剪接产生的两种蛋白异构体（或蛋白水解剪切体），而非抗体非特异杂带或单纯磷酸化滞后',
      '42 kDa 下带必定是抗体非特异性交叉结合了内参 $\\beta$-Actin 所致',
      '48 kDa 上带必定是单一丝氨酸磷酸化引起的电泳迁移滞后',
      'SDS 变性不彻底导致部分蛋白形成二聚体，应将煮样时间延长至 30 分钟即可合并成单带',
    ],
    correctIndex: 0,
    diagnosisSummary: '目标基因真实双带（可变剪接异构体 / 蛋白酶切加工）',
    explanation:
      '两条独立靶点 siRNA（排除单一序列脱靶）同时使 48 kDa 和 42 kDa 两条带显著下调，铁证两条带都是该基因的真实产物，直接排除了抗体非特异杂带；而 $\\lambda$-磷酸酶处理未使上带转为下带，又排除了单纯磷酸化引起的 6 kDa 迁移滞后（磷酸化位移通常在 1–4 kDa 且对磷酸酶敏感）。6 kDa 差异最符合真核可变剪接异构体（约 55 个氨基酸的外显子跳跃）或定向蛋白酶解加工。',
    remediationSteps: [
      '检索 NCBI / Ensembl 数据库核查该基因是否存在编码区相差约 $150\\text{--}180\\ \\text{bp}$ 的剪接异构体，并用跨外显子 RT-PCR 引物扩增测序确认。',
      '针对差异外显子设计异构体特异性 siRNA，验证能否选择性敲除 48 kDa 长异构体而不影响 42 kDa 短异构体。',
      '若怀疑是蛋白酶解或糖基化/泛素化修饰，可分别补做 PNGase F 去糖基化酶切实验与质谱（LC-MS/MS）切胶鉴定。',
    ],
    flashcardFront:
      '【南大分子 · WB 双带鉴真】如何通过实验区分 WB 双带是「非特异杂带」「磷酸化滞后」还是「可变剪接异构体」？',
    flashcardBack:
      '① 两条独立 siRNA/KO 敲除后双带同步消失 -> 排除非特异杂带；② 裂解液加 $\\lambda$-磷酸酶处理若上带坍缩为下带 -> 磷酸化滞后，若不变 -> 排除单纯磷酸化；③ 结合跨外显子 RT-PCR 测序或外显子特异性敲降确认可变剪接异构体。',
  },

  // ==========================================================================
  // PCR Agarose Gel Electrophoresis (3 Cases)
  // ==========================================================================
  {
    id: 'pcr-01',
    code: 'PCR-01',
    category: 'pcr_gel',
    categoryLabel: 'PCR 琼脂糖电泳',
    title: '低于 100 bp 处极亮模糊条带且 NTC 阴性对照同现',
    subtitle: '引物二聚体（Primer Dimer）消耗体系的典型电泳特征',
    difficulty: '基础',
    linkedNodeId: 'node-bio-10',
    visualSpec: {
      kind: 'pcr_gel',
      lanes: ['Marker', 'S1', 'S2', 'S3', 'NTC'],
      ladder: [
        { bpLabel: '2000', yPos: 0.14 },
        { bpLabel: '1000', yPos: 0.3 },
        { bpLabel: '750', yPos: 0.42, bright: true },
        { bpLabel: '500', yPos: 0.56 },
        { bpLabel: '250', yPos: 0.72 },
        { bpLabel: '100', yPos: 0.84 },
      ],
      bands: [
        // Faint target 650 bp in S1-S3
        { laneIndex: 1, yPos: 0.48, intensity: 0.34, thickness: 5 },
        { laneIndex: 2, yPos: 0.48, intensity: 0.28, thickness: 5 },
        { laneIndex: 3, yPos: 0.48, intensity: 0.36, thickness: 5 },
        // Bright fuzzy primer dimer below 100 bp (~45 bp) in S1, S2, S3 AND NTC!
        { laneIndex: 1, yPos: 0.93, intensity: 0.94, thickness: 10, fuzzy: true },
        { laneIndex: 2, yPos: 0.93, intensity: 0.96, thickness: 10, fuzzy: true },
        { laneIndex: 3, yPos: 0.93, intensity: 0.92, thickness: 10, fuzzy: true },
        { laneIndex: 4, yPos: 0.93, intensity: 0.95, thickness: 10, fuzzy: true },
      ],
      callout: { laneIndex: 4, yPos: 0.93, label: 'NTC 出现 <100 bp 亮带' },
      caption: '1.5% 琼脂糖凝胶电泳：预期目的条带 650 bp 极微弱，所有泳道（含无模板 NTC）在 100 bp 以下均见浓亮模糊带。',
    },
    question:
      '某常规 PCR 预期产物为 650 bp，电泳后发现 S1–S3 样品的 650 bp 条带极其微弱，而包括无模板阴性对照（NTC）在内的全部泳道底部（$< 100\\ \\text{bp}$）都出现极其明亮、边缘略模糊的条带。该现象最确切的解释是？',
    options: [
      '引物 3\' 端存在互补配对形成了大量引物二聚体（Primer Dimer），在扩增早期抢占 dNTP 与 DNA 聚合酶并导致 NTC 也出现短条带',
      'NTC 泳道受到了目的质粒模板的严重气溶胶污染，必须立即报废全部实验室移液器',
      '琼脂糖凝胶浓度 1.5% 过高导致 650 bp 片段发生物理断裂降解为 50 bp 碎片',
      'DNA Marker 跑反了方向，应当调换电泳槽正负极重新向负极电泳',
    ],
    correctIndex: 0,
    diagnosisSummary: '引物二聚体（Primer Dimer）竞争性抑制目的扩增',
    explanation:
      '引物二聚体由上下游引物（尤其是 $3\'$ 端连续 $3\\text{--}4\\ \\text{bp}$ 碱基互补）退火延伸形成，长度通常为 $35\\text{--}60\\ \\text{bp}$（稳定低于 100 bp Marker），在琼脂糖胶底部呈现明亮而弥散的模糊团带，且无需 DNA 模板即可生成，因此无模板对照（NTC）必然同时出现。在 SYBR Green 染料法 qPCR 中，引物二聚体还会在熔解曲线低温区（约 $72\\text{--}76^\\circ\\text{C}$）形成杂峰并造成假阳性低 $C_t$ 值。',
    remediationSteps: [
      '用 Primer-BLAST / OligoAnalyzer 检查并重新设计引物，严格避免两条引物 $3\'$ 端最后 5 个碱基间存在互补配对或自身发夹结构。',
      '降低引物终浓度（从 $0.5\\ \\mu\\text{M}$ 降至 $0.2\\ \\mu\\text{M}$），适当提高退火温度 $T_a$ 并改用热启动（Hot-Start）DNA 聚合酶。',
      '在冰上配制 PCR 反应体系并在热循环仪预热至变性温度后再放入反应管，杜绝低温非特异性引物延伸。',
    ],
    flashcardFront:
      '【南大分子实验 · PCR 引物二聚体】琼脂糖电泳与 SYBR qPCR 熔解曲线上如何一眼识别引物二聚体？如何根治？',
    flashcardBack:
      '电泳特征：$< 100\\ \\text{bp}$ 处出现明亮模糊带，且无模板对照（NTC）同样出现，常伴随目的条带变弱；SYBR qPCR 熔解曲线在低温区出现额外杂峰。根治：重新设计避免 $3\'$ 端互补的引物、降低引物浓度、使用热启动酶并提高退火温度。',
  },
  {
    id: 'pcr-02',
    code: 'PCR-02',
    category: 'pcr_gel',
    categoryLabel: 'PCR 琼脂糖电泳',
    title: 'RT-PCR 跨内含子扩增在 RT- 对照检出大片段条带',
    subtitle: 'RNA 抽提残留基因组 DNA（gDNA）污染判别',
    difficulty: '进阶',
    linkedNodeId: 'node-bio-10',
    visualSpec: {
      kind: 'pcr_gel',
      lanes: ['Marker', 'RT+ S1', 'RT+ S2', 'RT- S1', 'gDNA+'],
      ladder: [
        { bpLabel: '2000', yPos: 0.14 },
        { bpLabel: '1000', yPos: 0.3 },
        { bpLabel: '750', yPos: 0.42, bright: true },
        { bpLabel: '500', yPos: 0.56 },
        { bpLabel: '250', yPos: 0.72 },
        { bpLabel: '100', yPos: 0.86 },
      ],
      bands: [
        // RT+ S1 & S2: BOTH 320 bp cDNA band and 890 bp gDNA band
        { laneIndex: 1, yPos: 0.35, intensity: 0.68, thickness: 6 },
        { laneIndex: 1, yPos: 0.67, intensity: 0.92, thickness: 8 },
        { laneIndex: 2, yPos: 0.35, intensity: 0.58, thickness: 6 },
        { laneIndex: 2, yPos: 0.67, intensity: 0.9, thickness: 8 },
        // RT- S1 (no reverse transcriptase): ONLY 890 bp band present!
        { laneIndex: 3, yPos: 0.35, intensity: 0.74, thickness: 7 },
        // gDNA positive control: ONLY 890 bp band
        { laneIndex: 4, yPos: 0.35, intensity: 0.95, thickness: 8 },
      ],
      callout: { laneIndex: 3, yPos: 0.35, label: 'RT- 检出 890 bp' },
      caption: '跨内含子引物预期：成熟 mRNA (cDNA) 产 320 bp，含内含子的 gDNA 产 890 bp。无逆转录酶对照 RT- 仍出现 890 bp 条带。',
    },
    question:
      '某 RT-PCR 实验采用跨 570 bp 内含子的外显子引物（cDNA 预期 320 bp，基因组 DNA 预期 890 bp）。电泳结果显示 RT+ 泳道同时出现 320 bp 与 890 bp 双带，且不加逆转录酶的阴性对照（RT-）也稳定扩出 890 bp 条带。最合理的诊断是？',
    options: [
      '提取的总 RNA 样品中残留了未消化干净的基因组 DNA（gDNA），RT- 泳道的 890 bp 扩增正是 gDNA 污染的直接证据',
      '说明该基因在细胞内以成熟双链 RNA 形式大量表达，与 DNA 污染无关',
      '逆转录酶活性过强将 cDNA 首尾串联形成了 890 bp 多聚体',
      '引物未能与目标外显子结合，应当把引物全部改设计在同一单个外显子内部',
    ],
    correctIndex: 0,
    diagnosisSummary: 'RNA 样本中残留基因组 DNA（gDNA）污染',
    explanation:
      '不加逆转录酶的 `RT-`（No-RT Control）是 RT-PCR / RT-qPCR 检验 gDNA 污染的金标准：没有逆转录酶就无法从 RNA 合成 cDNA，因此 `RT-` 泳道理论上必须全空。本图中 `RT-` 与 `gDNA+` 阳性对照在完全相同的 890 bp 处出现锐利条带，铁证 RNA 样品中混有基因组 DNA 污染。若引物恰好设计在同一外显子内，这种污染将与真 cDNA 产物大小完全重合而无法察觉，严重扭曲定量结果。',
    remediationSteps: [
      '在逆转录前用无 RNase 的 DNase I（或逆转录试剂盒内置的 gDNA Eraser）严格处理总 RNA 样本，并在处理后做 `RT-` 验证直至 890 bp 完全消失。',
      '引物设计优先采用「跨外显子-外显子剪接接头（Exon-Exon Junction）」或跨越长内含子策略，使 gDNA 无法被短延伸时间扩增。',
      'TRIzol 抽提吸取上层水相时严禁触碰中间白色蛋白/DNA 界面层，宁可少吸 10% 水相也要保证纯度。',
    ],
    flashcardFront:
      '【南大分子实验 · RT-PCR 对照】为何 RT-PCR 必须设置不加逆转录酶的 RT- 对照？跨内含子引物有何作用？',
    flashcardBack:
      'RT- 对照不含逆转录酶，若仍扩出条带则铁证 RNA 样本残留基因组 DNA（gDNA）污染；跨内含子引物可使 gDNA 扩增产物比成熟 cDNA 多出内含子长度（或因跨剪接接头而无法退火），从而直观暴露并规避 gDNA 假阳性。',
  },
  {
    id: 'pcr-03',
    code: 'PCR-03',
    category: 'pcr_gel',
    categoryLabel: 'PCR 琼脂糖电泳',
    title: '退火温度梯度胶：低温多条非特异杂带，58°C 呈单带',
    subtitle: 'PCR 退火温度 $T_a$ 优化与特异性调控规律',
    difficulty: '基础',
    linkedNodeId: 'node-bio-10',
    visualSpec: {
      kind: 'pcr_gel',
      lanes: ['Marker', '50°C', '54°C', '58°C', '62°C'],
      ladder: [
        { bpLabel: '2000', yPos: 0.14 },
        { bpLabel: '1000', yPos: 0.3 },
        { bpLabel: '750', yPos: 0.42, bright: true },
        { bpLabel: '500', yPos: 0.56 },
        { bpLabel: '250', yPos: 0.72 },
        { bpLabel: '100', yPos: 0.86 },
      ],
      bands: [
        // 50 C: many non-specific bands + target 520 bp
        { laneIndex: 1, yPos: 0.22, intensity: 0.62, thickness: 6 },
        { laneIndex: 1, yPos: 0.36, intensity: 0.55, thickness: 5 },
        { laneIndex: 1, yPos: 0.54, intensity: 0.84, thickness: 8 },
        { laneIndex: 1, yPos: 0.68, intensity: 0.64, thickness: 6 },
        { laneIndex: 1, yPos: 0.8, intensity: 0.48, thickness: 5 },
        // 54 C: fewer non-specific bands + strong target
        { laneIndex: 2, yPos: 0.36, intensity: 0.42, thickness: 5 },
        { laneIndex: 2, yPos: 0.54, intensity: 0.9, thickness: 8 },
        { laneIndex: 2, yPos: 0.68, intensity: 0.44, thickness: 5 },
        // 58 C: SINGLE crisp bright specific band at 520 bp!
        { laneIndex: 3, yPos: 0.54, intensity: 0.96, thickness: 9 },
        // 62 C: specific but faint yield
        { laneIndex: 4, yPos: 0.54, intensity: 0.32, thickness: 5 },
      ],
      callout: { laneIndex: 3, yPos: 0.54, label: '58°C 最佳特异性单带' },
      caption: '梯度 PCR 电泳（目标 520 bp）：50°C 与 54°C 出现多条非特异杂带，58°C 呈单一明亮条带，62°C 产量骤降。',
    },
    question:
      '如图梯度 PCR 电泳（目标条带 520 bp，引物计算 $T_m \\approx 62^\\circ\\text{C}$）显示：在 $50^\\circ\\text{C}$ 出现 5 条杂带，升高至 $58^\\circ\\text{C}$ 获得唯一明亮条带，升至 $62^\\circ\\text{C}$ 条带显著变淡。关于 PCR 退火温度 $T_a$ 机制的叙述，最准确的是？',
    options: [
      '$T_a$ 过低时引物容忍错配从而在模板非靶位点结合产生多条杂带；适度提高 $T_a$ 至 $58^\\circ\\text{C}$（约 $T_m - 4^\\circ\\text{C}$）兼顾特异性与产量，过高则导致引物无法稳定退火使产量下降',
      '$50^\\circ\\text{C}$ 泳道条带最多说明扩增效率最高，直接回收整个泳道即可做克隆测序',
      '$62^\\circ\\text{C}$ 条带变淡是因为 Taq DNA 聚合酶在 $62^\\circ\\text{C}$ 已完全热失活变性',
      '增加 $\\text{Mg}^{2+}$ 浓度至 $6\\ \\text{mM}$ 可以在 $50^\\circ\\text{C}$ 下彻底消除所有非特异性杂带',
    ],
    correctIndex: 0,
    diagnosisSummary: '退火温度 $T_a$ 过低引起引物错配非特异扩增',
    explanation:
      'PCR 退火温度 $T_a$ 直接决定碱基配对的严格度（stringency）：$T_a$ 偏低时局部不完全配对的氢键也能稳定维持，引物在基因组多处错配启动扩增，形成梯状非特异杂带；提高 $T_a$ 至比引物 $T_m$ 低 $3\\text{--}5^\\circ\\text{C}$（本例 $58^\\circ\\text{C}$）即可清除错配并保留高产量；而 $T_a$ 逼近甚至超过 $T_m$ 时，正确引物也难以结合模板导致产量锐减。注意过量 $\\text{Mg}^{2+}$ 会进一步稳定错配、加重非特异杂带而非消除。',
    remediationSteps: [
      '采用梯度 PCR 或 Touchdown PCR（降落 PCR，前 10 个循环每轮降低 $0.5^\\circ\\text{C}$）快速锁定最佳特异性退火温度。',
      '将 $\\text{Mg}^{2+}$ 终浓度控制在 $1.5\\text{--}2.0\\ \\text{mM}$，并减少模板 DNA 投入量与 PCR 循环数（不超过 32 循环）。',
      '若高 GC 模板难以兼顾特异性，可加入 $3\\%\\text{--}5\\%$ DMSO 或甜菜碱降低二级结构并配合高保真热启动聚合酶。',
    ],
    flashcardFront:
      '【南大分子实验 · PCR 退火温度与 Mg2+】退火温度 $T_a$ 过低或 $\\text{Mg}^{2+}$ 浓度过高分别对 PCR 特异性有何影响？',
    flashcardBack:
      '$T_a$ 过低会降低配对严格度导致引物错配、产生多条非特异杂带；$\\text{Mg}^{2+}$ 过多同样稳定非特异双链并增加杂带。一般取 $T_a \\approx T_m - (3\\text{--}5)^\\circ\\text{C}$ 或采用 Touchdown PCR 优化特异性。',
  },

  // ==========================================================================
  // ChIP-qPCR & Dual-Luciferase Reporter Assay (2 Cases)
  // ==========================================================================
  {
    id: 'chip-01',
    code: 'CHIP-01',
    category: 'chip_luciferase',
    categoryLabel: 'ChIP & 双荧光素酶',
    title: 'ChIP-qPCR 远端阴性位点与启动子同等高富集',
    subtitle: '染色质超声片段化不足与空间分辨率丧失排查',
    difficulty: '压轴',
    linkedNodeId: 'node-bio-7',
    visualSpec: {
      kind: 'bar_assay',
      yAxisLabel: 'ChIP 富集度 (% Input)',
      yMax: 10,
      groups: [
        {
          label: '靶启动子 E-box',
          bars: [
            { seriesName: 'Anti-TF', value: 7.4, sd: 0.55, tone: 'primary' },
            { seriesName: 'Normal IgG', value: 0.42, sd: 0.08, tone: 'control' },
          ],
          significance: 'vs IgG: 17.6x',
        },
        {
          label: '上游 -5 kb 基因荒漠',
          bars: [
            { seriesName: 'Anti-TF', value: 6.8, sd: 0.62, tone: 'warn' },
            { seriesName: 'Normal IgG', value: 0.39, sd: 0.09, tone: 'control' },
          ],
          significance: '异常高富集!',
        },
        {
          label: '异染色质阴性对照位点',
          bars: [
            { seriesName: 'Anti-TF', value: 0.48, sd: 0.07, tone: 'primary' },
            { seriesName: 'Normal IgG', value: 0.36, sd: 0.06, tone: 'control' },
          ],
          significance: 'n.s.',
        },
      ],
      legend: [
        { label: 'Anti-TF 抗体 (预期仅靶区富集)', tone: 'primary' },
        { label: 'Anti-TF 远端异常拉下', tone: 'warn' },
        { label: 'Normal IgG 同型对照', tone: 'control' },
      ],
      noteBadge: '凝胶核检超声染色质片段: 3–8 kb (未打断至 200–500 bp)',
      caption: 'ChIP-qPCR 显示 Normal IgG 背景很低且异染色质阴性对照正常，但靶启动子与上游 -5 kb 无结合基序区域出现近乎等同的 Anti-TF 富集。',
    },
    question:
      '某同学用 ChIP-qPCR 验证转录因子 TF 是否特异性结合在基因启动子 E-box 处。结果发现 IgG 背景很低、另一条染色体上的阴性位点也无富集，但同一基因上游 $-5\\ \\text{kb}$ 无任何结合基序的远端区域却与启动子呈现几乎相同的 $\\%\\text{Input}$ 高富集。最可能的原因是？',
    options: [
      '甲醛交联过度或超声破碎功率/时间不足，染色质片段过大（数 kb），抗体下拉 E-box 时把同一 DNA 链上 $-5\\ \\text{kb}$ 远端序列一并拉下，导致空间分辨率丧失',
      'qPCR 引物扩增效率超过 100%，应当把退火温度提高 $10^\\circ\\text{C}$ 重做',
      'Normal IgG 对照数值过低（0.4%），说明磁珠漏加导致实验无效',
      '转录因子 TF 属于广谱组蛋白，能够以相同亲和力结合整条染色体的全部基因荒漠',
    ],
    correctIndex: 0,
    diagnosisSummary: '染色质超声片段过大导致 ChIP 空间分辨率丧失',
    explanation:
      'ChIP-qPCR 能够区分相邻调控元件的核心前提，是将交联染色质精准打断到 $200\\text{--}500\\ \\text{bp}$。若甲醛固定时间过长（过度交联）或超声破碎不足，DNA 仍保留 $3\\text{--}8\\ \\text{kb}$ 的长片段，此时抗体即使只特异结合在 E-box 处，也会把物理共价相连的上游 $-5\\ \\text{kb}$ 序列一起沉淀下来，呈现启动子与 $-5\\ \\text{kb}$ 同等高信号，而另一条染色体上的异染色质对照不受影响。',
    remediationSteps: [
      '严格控制 1% 甲醛交联时间为 10 分钟并及时用 0.125 M 甘氨酸终止交联，防止蛋白-DNA 过度网状交联难以打断。',
      '每次正式 ChIP 前取少量裂解液解交联、纯化后跑琼脂糖胶（或 TapeStation），确认染色质主峰严格落在 $200\\text{--}500\\ \\text{bp}$ 区间再加抗体免疫沉淀。',
      '同时保留三层对照：Input 归一化、同型 Normal IgG 背景对照，以及同基因上游 $2\\text{--}5\\ \\text{kb}$ 负控位点验证分辨率。',
    ],
    flashcardFront:
      '【南大分子 · ChIP-qPCR 排障】为何 ChIP 实验要求染色质超声打断至 200–500 bp？片段过大会出现什么假象？',
    flashcardBack:
      '染色质片段决定 ChIP 的空间分辨率：若片段过大（数 kb），抗体拉下靶启动子结合位点时会把物理相连的上游数 kb 无关区域一并拉下，导致邻近阴性位点出现假阳性高富集；片段过碎（$<150\\ \\text{bp}$）则易破坏抗原表位并降低引物扩增效率。',
  },
  {
    id: 'luc-01',
    code: 'LUC-01',
    category: 'chip_luciferase',
    categoryLabel: 'ChIP & 双荧光素酶',
    title: '双荧光素酶报告基因：海肾内参校准与顺式基序突变成对验证',
    subtitle: 'FLuc/RLuc 归一化逻辑与转录直接激活证据链',
    difficulty: '进阶',
    linkedNodeId: 'node-bio-7',
    visualSpec: {
      kind: 'bar_assay',
      yAxisLabel: '相对荧光素酶活性 (FLuc / RLuc)',
      yMax: 7,
      groups: [
        {
          label: 'pGL3-Basic\n+ 空载',
          bars: [
            { seriesName: 'FLuc / RLuc', value: 1.0, sd: 0.1, tone: 'control' },
          ],
          significance: '基准 1.0x',
        },
        {
          label: 'WT 启动子\n+ 空载',
          bars: [
            { seriesName: 'FLuc / RLuc', value: 1.65, sd: 0.16, tone: 'control' },
          ],
        },
        {
          label: 'WT 启动子\n+ TF 过表达',
          bars: [
            { seriesName: 'FLuc / RLuc', value: 5.85, sd: 0.34, tone: 'primary' },
          ],
          significance: 'p < 0.001 (显著激活)',
        },
        {
          label: 'Mut 基序启动子\n+ TF 过表达',
          bars: [
            { seriesName: 'FLuc / RLuc', value: 1.72, sd: 0.15, tone: 'warn' },
          ],
          significance: '激活完全回落',
        },
      ],
      legend: [
        { label: '对照组相对活性', tone: 'control' },
        { label: 'WT 启动子显著激活 (5.85x)', tone: 'primary' },
        { label: '基序定点突变后激活消失', tone: 'warn' },
      ],
      noteBadge: '注：TF-OE 组细胞转染效率略降 25%，经组成型 pRL-TK (RLuc) 校准后误差显著缩小',
      caption: 'Dual-Luciferase 报告系统：将待测启动子（WT 或基序突变体 Mut）驱动的萤火虫荧光素酶 FLuc 与组成型海肾荧光素酶 RLuc 比值归一化。',
    },
    question:
      '利用双荧光素酶报告基因（Dual-Luciferase）验证转录因子 TF 通过特定顺式基序激活靶基因启动子时，关于图示实验设计与数据分析的说法，哪一项完全正确？',
    options: [
      '用组成型海肾荧光素酶（RLuc）作为内参计算 $\\text{FLuc}/\\text{RLuc}$ 可消除各孔细胞数与转染效率差异；WT 组激增而 Mut 基序突变组回落至本底，证明激活依赖于该顺式元件',
      '为提高实验灵敏度，应把待测启动子同时克隆到萤火虫荧光素酶（FLuc）与海肾荧光素酶（RLuc）两个载体上游',
      '仅凭双荧光素酶报告基因结果即可独立证明 TF 与 DNA 之间发生直接物理结合，无需 ChIP 或 EMSA 补充',
      'WT + TF 组 RLuc 绝对读数下降 25% 说明 TF 抑制了目标启动子活性，应取倒数 $\\text{RLuc}/\\text{FLuc}$ 绘图',
    ],
    correctIndex: 0,
    diagnosisSummary: '标准 FLuc/RLuc 归一化与顺式基序必要性验证',
    explanation:
      '双荧光素酶体系中，实验报告质粒（pGL3-Promoter-FLuc）反映目标启动子转录活性，共转染的组成型海肾质粒（如 pRL-TK-RLuc）仅反映转染效率、细胞贴壁量与裂解效率，绝不能把受调控的待测启动子装到内参质粒上。计算比值 $\\text{FLuc}/\\text{RLuc}$ 可有效剔除细胞毒性或转染波动。突变核心顺式基序后 TF 激活效应回落至本底，证明该元件为功能必需；但要排除间接转录级联、确证直接物理结合，仍需配合 ChIP-qPCR（体内）与 EMSA（体外）。',
    remediationSteps: [
      '严格设置四组核心对照：空载体 pGL3-Basic、WT 启动子 + 空载、WT 启动子 + TF 过表达、以及定点突变顺式基序的 Mut 启动子 + TF 过表达，每组至少 3 个生物学复孔。',
      '核查各组内参 RLuc 绝对读数，若 TF 过表达产生明显细胞毒性导致 RLuc 跌落超过 50%，应降低质粒转染剂量或缩短收样时间。',
      '在南大压轴实验设计题中，将「ChIP-qPCR（体内定位）+ EMSA（体外直接结合）+ Dual-Luciferase WT/Mut（功能因果）」组合成经典转录调控黄金三角。',
    ],
    flashcardFront:
      '【南大分子 · 双荧光素酶报告系统】海肾荧光素酶（RLuc）的作用是什么？为何必须设计顺式基序突变体（Mut）并联合 ChIP/EMSA？',
    flashcardBack:
      '组成型 RLuc 作为内参计算 $\\text{FLuc}/\\text{RLuc}$ 消除转染效率与细胞数量误差；Mut 基序突变后激活效应消失证明该顺式元件是调控所必需；双荧光素酶反映功能激活，联合 ChIP-qPCR（体内结合）与 EMSA（体外直接结合）可排除间接调控，形成完整证据链。',
    flashcardLatex:
      '\\text{Relative Activity} = \\frac{\\text{FLuc}_{\\text{Promoter}}}{\\text{RLuc}_{\\text{Internal Control}}}',
  },

  // ==========================================================================
  // Flow Cytometry (FACS) Cell Cycle & Apoptosis (3 Cases)
  // ==========================================================================
  {
    id: 'facs-01',
    code: 'FACS-01',
    category: 'facs',
    categoryLabel: '流式细胞术 FACS',
    title: 'PI 单染 DNA 含量直方图：4N 峰剧增呈现典型 G2/M 阻滞',
    subtitle: '微管动力学抑制剂诱导细胞周期阻滞的流式判读',
    difficulty: '基础',
    linkedNodeId: 'node-bio-9',
    visualSpec: {
      kind: 'facs_histogram',
      xAxisLabel: 'PI 荧光强度 (DNA 相对含量)',
      yAxisLabel: '细胞计数 (Counts)',
      controlPeaks: { g1: 0.92, s: 0.28, g2m: 0.32 },
      treatedPeaks: { g1: 0.3, s: 0.22, g2m: 0.96 },
      controlStats: { g1Pct: '58.2%', sPct: '24.1%', g2mPct: '17.7%' },
      treatedStats: { g1Pct: '18.6%', sPct: '16.9%', g2mPct: '64.5%' },
      treatedLabel: '药物处理 24h',
      caption: '乙醇固定 + RNase A 消化 + PI 染色直方图：虚线为 DMSO 对照，翡翠实线为药物处理 24h（4N 峰从 17.7% 飙升至 64.5%）。',
    },
    question:
      '用某抗肿瘤化合物处理细胞 24 小时后，经 70% 预冷乙醇固定、RNase A 消化并做碘化丙啶（PI）单染流式检测，得到如图 DNA 含量直方图。最准确的细胞周期表型判读及进一步精细区分 G2 与 M 期的方法是？',
    options: [
      '细胞发生显著 G2/M 期阻滞（4N DNA 群体由 17.7% 增至 64.5%）；因 G2 与 M 期均为 4N DNA，需结合有丝分裂标志物 p-Histone H3 (Ser10) 双染以区分阻滞在 G2 期还是 M 期',
      '细胞全部停滞在 G0/G1 期，说明化合物阻断了 Cyclin D-CDK4 复合物活性',
      '4N 峰骤增证明细胞发生了 DNA 片段化凋亡（Sub-G1 峰），说明细胞已彻底死亡',
      '检测前省略 RNase A 消化可使 G2/M 峰更锐利，且不影响 DNA 绝对定量',
    ],
    correctIndex: 0,
    diagnosisSummary: '典型 G2/M 期细胞周期阻滞（4N DNA 富集）',
    explanation:
      'PI 嵌入双链核酸后荧光强度与 DNA 含量成正比：G0/G1 期细胞 DNA 含量为 $2N$，S 期处于 $2N \\to 4N$ 复制过渡带，G2 与 M 期 DNA 均已完成复制为 $4N$。本图处理组 $4N$ 峰大幅跃升至 64.5% 且 $2N$ 峰骤降，是微管稳定剂（如紫杉醇）或微管解聚剂（如诺考达唑）诱导的经典 G2/M 阻滞特征。PI 单染无法区分同为 $4N$ 的 G2 期与 M 期，必须加染 M 期特异标志 p-Histone H3 (Ser10)；此外 PI 也能结合双链 RNA，因此必须使用 RNase A 充分消化 RNA。',
    remediationSteps: [
      '固定样品染色前务必加入足量 RNase A 于 $37^\\circ\\text{C}$ 消化 30 分钟，防止双链 RNA 与 PI 结合造成峰值右移与拖尾。',
      '上机圈门时通过 `FSC-A vs FSC-H` 或 `PI-W vs PI-A` 严格剔除粘连双细胞（doublets），避免两个 G1 粘连细胞被误判为单个 $4N$ 细胞。',
      '联用抗 p-Histone H3 (Ser10) 抗体或检查 Cyclin B1 / p-CDK1 (Tyr15) Western Blot，精准区分 G2 DNA 损伤检验点阻滞与 M 期纺锤体检验点阻滞。',
    ],
    flashcardFront:
      '【南大细胞 · 流式周期判读】PI 单染出现 4N 峰飙升代表什么阻滞？为何必须加 RNase A 与双细胞排除门，如何区分 G2 与 M 期？',
    flashcardBack:
      '4N 峰飙升代表 G2/M 期阻滞。必须加 RNase A 消除 PI 对双链 RNA 的非特异结合；通过 PI-A/PI-W 排除粘连双细胞防止 G1+G1 冒充 4N；因 G2 与 M 期均含 4N DNA，需联合有丝分裂标志物 p-Histone H3 (Ser10) 区分 G2 与 M 期。',
  },
  {
    id: 'facs-02',
    code: 'FACS-02',
    category: 'facs',
    categoryLabel: '流式细胞术 FACS',
    title: 'Annexin V-FITC / PI 双染：Q3 右下象限早凋群显著暴增',
    subtitle: '磷脂酰丝氨酸（PS）外翻而质膜仍完整的早期凋亡特征',
    difficulty: '基础',
    linkedNodeId: 'node-bio-9',
    visualSpec: {
      kind: 'facs_quadrant',
      xAxisLabel: 'Annexin V-FITC (对数荧光)',
      yAxisLabel: 'PI 碘化丙啶 (对数荧光)',
      seed: 202802,
      clusters: [
        { cx: 0.22, cy: 0.22, sx: 0.08, sy: 0.08, count: 68, tone: 'live' },
        { cx: 0.77, cy: 0.24, sx: 0.09, sy: 0.08, count: 112, tone: 'early' },
        { cx: 0.76, cy: 0.72, sx: 0.09, sy: 0.09, count: 28, tone: 'late' },
        { cx: 0.22, cy: 0.74, sx: 0.07, sy: 0.08, count: 6, tone: 'necrotic' },
      ],
      quadrantLabels: {
        q1: { code: 'Q1', pct: '2.1%', desc: 'Annexin V- / PI+' },
        q2: { code: 'Q2', pct: '11.4%', desc: 'Annexin V+ / PI+' },
        q3: { code: 'Q3', pct: '46.8%', desc: 'Annexin V+ / PI-' },
        q4: { code: 'Q4', pct: '39.7%', desc: 'Annexin V- / PI-' },
      },
      caption: 'Annexin V-FITC / PI 双染四象限散点图：Q3（Annexin V+ / PI-）占比飙升至 46.8%，Q1 机械损伤/坏死比例仅 2.1%。',
    },
    question:
      '某促凋亡药物处理细胞 12 小时后，活细胞直接进行 Annexin V-FITC / PI 双染（不经乙醇固定），流式四象限散点图显示 Q3（$\\text{Annexin V}^+/\\text{PI}^-$）高达 46.8%、Q2 为 11.4%、Q1 仅 2.1%。该图谱的分子机制解读最准确的是？',
    options: [
      '细胞正处于典型早期凋亡高峰：质膜内叶的磷脂酰丝氨酸（PS）外翻至外叶被 Annexin V 结合，但质膜完整性尚存，故可排斥大分子染料 PI',
      '细胞已发生大规模急性裂解性坏死，质膜完全破裂导致 PI 大量涌入细胞核',
      '说明胰酶消化过度破坏了细胞膜，属于假阳性实验操作误差',
      'Annexin V 结合在细胞核染色质 DNA 上，因此 Q3 代表处于 S 期 DNA 合成旺盛的活细胞',
    ],
    correctIndex: 0,
    diagnosisSummary: '典型早期细胞凋亡富集（PS 外翻 + 质膜完整）',
    explanation:
      '正常活细胞中带负电的磷脂酰丝氨酸（PS）严格不对称分布于质膜内侧（Q4：双阴性）。进入早期凋亡后，在 Caspase 激活与翻转酶调控下 PS 外翻暴露于细胞表面，高亲和力 $\\text{Ca}^{2+}$ 依赖蛋白 Annexin V-FITC 特异结合外翻 PS 呈阳性；而此时质膜通透性屏障尚未崩溃，无法透过活细胞膜的 PI 仍呈阴性，从而精准落在 Q3（$\\text{Annexin V}^+/\\text{PI}^-$）早期凋亡象限。',
    remediationSteps: [
      '消化贴壁细胞务必使用不含 EDTA 的胰酶（EDTA 会螯合 $\\text{Ca}^{2+}$，直接破坏 Annexin V 与 PS 的 $\\text{Ca}^{2+}$ 依赖结合！），并轻柔吹打避免人为机械损伤。',
      '染色反应须在含 $\\text{Ca}^{2+}$ 的 Annexin V Binding Buffer 中室温避光孵育 15 分钟，且 1 小时内完成流式上机。',
      '补做 Cleaved Caspase-3 / Cleaved PARP 的 Western Blot 或加用泛 Caspase 抑制剂 Z-VAD-FMK 挽救实验，进一步确证经典凋亡通路。',
    ],
    flashcardFront:
      '【南大细胞 · Annexin V / PI 四象限】早期凋亡落在哪个象限？其膜生物学原理是什么？消化贴壁细胞有何禁忌？',
    flashcardBack:
      '早期凋亡为 $\\text{Annexin V}^+/\\text{PI}^-$（右下象限）：细胞膜内叶磷脂酰丝氨酸（PS）外翻被 Annexin V 结合，但质膜仍完整故排斥 PI。禁忌：消化贴壁细胞必须使用不含 EDTA 的胰酶，因 Annexin V 结合 PS 严格依赖 $\\text{Ca}^{2+}$。',
  },
  {
    id: 'facs-03',
    code: 'FACS-03',
    category: 'facs',
    categoryLabel: '流式细胞术 FACS',
    title: 'Annexin V / PI 双染：Q1 与 Q2 骤增而 Q3 极低的坏死/损伤图谱',
    subtitle: '急性细胞毒性坏死（Necrosis）或机械破膜假象的鉴别',
    difficulty: '进阶',
    linkedNodeId: 'node-bio-9',
    visualSpec: {
      kind: 'facs_quadrant',
      xAxisLabel: 'Annexin V-FITC (对数荧光)',
      yAxisLabel: 'PI 碘化丙啶 (对数荧光)',
      seed: 202803,
      clusters: [
        { cx: 0.22, cy: 0.24, sx: 0.08, sy: 0.08, count: 48, tone: 'live' },
        { cx: 0.72, cy: 0.25, sx: 0.07, sy: 0.06, count: 10, tone: 'early' },
        { cx: 0.76, cy: 0.78, sx: 0.1, sy: 0.09, count: 78, tone: 'late' },
        { cx: 0.24, cy: 0.79, sx: 0.1, sy: 0.09, count: 88, tone: 'necrotic' },
      ],
      quadrantLabels: {
        q1: { code: 'Q1', pct: '38.4%', desc: 'Annexin V- / PI+' },
        q2: { code: 'Q2', pct: '34.2%', desc: 'Annexin V+ / PI+' },
        q3: { code: 'Q3', pct: '4.1%', desc: 'Annexin V+ / PI-' },
        q4: { code: 'Q4', pct: '23.3%', desc: 'Annexin V- / PI-' },
      },
      caption: 'Annexin V-FITC / PI 双染图谱：Q1（Annexin V- / PI+）飙升至 38.4%、Q2 达 34.2%，而早凋 Q3 仅有 4.1%。',
    },
    question:
      '某同学在测试高浓度候选药物对肿瘤细胞的杀伤作用时，流式散点图出现 Q1（$\\text{Annexin V}^-/\\text{PI}^+$）高达 38.4%、Q2（双阳性）达 34.2%，而 Q3 早期凋亡仅占 4.1%。最准确的判读与后续核查方向是？',
    options: [
      '细胞未经过有序早期凋亡阶段即发生质膜直接破裂：提示高剂量引发急性细胞毒性坏死（或收样消化吹打过度/冻融损伤造成裸核），应检测上清 LDH 释放并设置浓度与时间梯度',
      '直接将 Q1 + Q2 + Q3 相加报告为 76.7% 的「特异性诱导细胞凋亡率」',
      '说明 FITC 激光器通道增益过低，把 FITC 电压调高 200 V 即可将 Q1 全部拉回 Q3 早凋区',
      'Q1 群代表已完成有丝分裂的 G2/M 期正常活细胞，应当计入活细胞比例',
    ],
    correctIndex: 0,
    diagnosisSummary: '急性细胞毒性坏死 / 质膜破裂损伤（非有序早凋）',
    explanation:
      'Q1（$\\text{Annexin V}^-/\\text{PI}^+$）代表细胞质膜丧失或仅剩裸核的坏死细胞/机械损伤碎片；同时缺乏从 Q4 向 Q3（早凋）再向 Q2（晚凋）演进的过渡群，而细胞直接跳跃至 Q1 与 Q2，表明质膜发生了突发破裂（急性毒性坏死、渗透压休克、去垢剂样膜破坏或过度胰酶消化/剧烈吹打）。科研规范严禁把 Q1 机械坏死群计入凋亡率，必须结合早时间点动态追踪与 LDH 释放实验鉴别死亡方式。',
    remediationSteps: [
      '设置更早的时间点（如 2 h、4 h、6 h）与更低药物浓度梯度复测，观察是否先出现 Q3 早凋峰再过渡到 Q2。',
      '同时检测培养上清乳酸脱氢酶（LDH）释放量与电镜/形态学变化，并排查对照组是否因胰酶消化过久或离心吹打过猛导致 Q1 升高。',
      '若怀疑程序性坏死（Necroptosis）或细胞焦亡（Pyroptosis），分别加用 Necrostatin-1（RIPK1 抑制剂）检测 p-MLKL，或检测 Cleaved GSDMD 与 IL-$1\\beta$ 释放。',
    ],
    flashcardFront:
      '【南大细胞 · 坏死 vs 凋亡流式鉴别】Annexin V/PI 散点图中 Q1 (Annexin V-/PI+) 暴增且 Q3 极低说明什么？能否把 Q1 算入凋亡率？',
    flashcardBack:
      'Q1 ($\\text{Annexin V}^-/\\text{PI}^+$) 为质膜破裂的坏死细胞或机械损伤裸核；若缺少 Q3 早凋过渡群而直接大量进入 Q1/Q2，提示急性细胞毒性坏死或收样破膜损伤。绝对不能将 Q1 计入凋亡率，应补做时间/浓度梯度及 LDH 释放实验。',
  },
];
