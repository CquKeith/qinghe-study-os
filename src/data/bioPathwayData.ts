import type { ExperimentalDesignScenario } from '../types';

// ============================================================================
// 南京大学生物学实验室数据：生化代谢通路网络 + 8 大经典微扰 + 12 限速酶库 + 6 大实验设计真题
// ============================================================================

export type MetabolicPathwayZone =
  | 'glycolysis'
  | 'ppp'
  | 'gluconeogenesis'
  | 'beta_oxidation'
  | 'pdh'
  | 'tca'
  | 'oxphos';

export type MetabolicNodeKind = 'metabolite' | 'enzyme';

export interface MetabolicNode {
  id: string;
  label: string;
  shortLabel: string;
  englishName: string;
  kind: MetabolicNodeKind;
  pathway: MetabolicPathwayZone;
  compartment: 'cytosol' | 'matrix' | 'inner_membrane';
  x: number;
  y: number;
  width: number;
  height: number;
  isRateLimiting?: boolean;
  coenzymes?: string;
  reactionSummary: string;
  examTip: string;
}

export interface MetabolicEdge {
  id: string;
  from: string;
  to: string;
  pathway: MetabolicPathwayZone;
  kind: 'flux' | 'regulation_inhibit' | 'regulation_activate' | 'electron_feed';
  label?: string;
  /** Optional custom SVG polyline/cubic path for long clean routing without overlaps */
  customPath?: string;
  labelPos?: { x: number; y: number };
}

export interface MetabolicDeltaMetric {
  label: string;
  direction: 'up' | 'down' | 'surge' | 'collapse' | 'mixed';
  badge: string;
  detail: string;
}

export interface MetabolicPerturbation {
  id: string;
  name: string;
  shortName: string;
  category: 'etc_inhibitor' | 'uncoupler' | 'tca_inhibitor' | 'allosteric_hormonal';
  tag: string;
  targetSummary: string;
  blockedNodeIds: string[];
  accumulatedNodeIds: string[];
  depletedNodeIds: string[];
  activatedNodeIds: string[];
  metrics: {
    atp: MetabolicDeltaMetric;
    nadh: MetabolicDeltaMetric;
    o2: MetabolicDeltaMetric;
    extra: MetabolicDeltaMetric;
  };
  mechanismLatex: string;
  mechanismSteps: string[];
  diagnosisMarkdown: string;
  njuExamTrap: string;
  flashcardFront: string;
  flashcardBack: string;
  /** Raw LaTeX without outer $ or $$ (KaTeX Rule B) */
  flashcardLatex: string;
  linkedNodeId: string;
}

export interface EnzymeQuizSlot {
  id: string;
  nodeId: string;
  pathwayLabel: string;
  prompt: string;
  coenzymeHint: string;
  correctOption: string;
  options: string[];
  explanation: string;
}

export const METABOLIC_NODES: MetabolicNode[] = [
  // ---- Glycolysis (Cytosol, x = 198) ----
  {
    id: 'glc',
    label: '葡萄糖',
    shortLabel: 'Glucose',
    englishName: 'D-Glucose',
    kind: 'metabolite',
    pathway: 'glycolysis',
    compartment: 'cytosol',
    x: 198,
    y: 74,
    width: 102,
    height: 36,
    reactionSummary: '通过 GLUT 转运蛋白进入细胞，是糖酵解与磷酸戊糖途径的起始六碳底物。',
    examTip: '糖酵解在胞质中进行，1 分子葡萄糖彻底有氧氧化净产 $30\\sim 32\\,\\text{ATP}$。',
  },
  {
    id: 'hk',
    label: '己糖激酶 (HK)',
    shortLabel: 'HK / GK',
    englishName: 'Hexokinase / Glucokinase',
    kind: 'enzyme',
    pathway: 'glycolysis',
    compartment: 'cytosol',
    x: 198,
    y: 130,
    width: 112,
    height: 38,
    isRateLimiting: true,
    coenzymes: '$\\text{Mg}^{2+}$',
    reactionSummary: '消耗 $1\\,\\text{ATP}$ 催化不可逆磷酸化：$\\text{Glucose} + \\text{ATP} \\to \\text{G-6-P} + \\text{ADP}$。',
    examTip: 'HK 受产物 G-6-P 强烈反馈抑制，而肝葡萄糖激酶（GK, $K_m$ 高）不受 G-6-P 直接抑制。',
  },
  {
    id: 'g6p',
    label: '6-磷酸葡萄糖',
    shortLabel: 'G-6-P',
    englishName: 'Glucose-6-phosphate',
    kind: 'metabolite',
    pathway: 'glycolysis',
    compartment: 'cytosol',
    x: 198,
    y: 188,
    width: 104,
    height: 36,
    reactionSummary: '胞质糖代谢第一大枢纽：可进入糖酵解、磷酸戊糖途径（PPP）或糖原合成，且带负电无法自由穿膜。',
    examTip: 'PFK-1 被抑制时 G-6-P 蓄积，一方面抑制 HK，另一方面分流进入 PPP 与糖原合成。',
  },
  {
    id: 'f6p',
    label: '6-磷酸果糖',
    shortLabel: 'F-6-P',
    englishName: 'Fructose-6-phosphate',
    kind: 'metabolite',
    pathway: 'glycolysis',
    compartment: 'cytosol',
    x: 198,
    y: 246,
    width: 102,
    height: 36,
    reactionSummary: '由磷酸己糖异构酶可逆异构化生成，是 PFK-1 的直接底物，也可经 PFK-2 转化为变构开关 F-2,6-BP。',
    examTip: 'F-6-P 到 F-1,6-BP 是糖酵解定向承诺步骤（Committed Step）。',
  },
  {
    id: 'pfk1',
    label: '磷酸果糖激酶-1',
    shortLabel: 'PFK-1',
    englishName: 'Phosphofructokinase-1',
    kind: 'enzyme',
    pathway: 'glycolysis',
    compartment: 'cytosol',
    x: 198,
    y: 308,
    width: 118,
    height: 40,
    isRateLimiting: true,
    coenzymes: '$\\text{Mg}^{2+}$',
    reactionSummary: '糖酵解最核心限速酶，消耗第 2 分子 $\\text{ATP}$：$\\text{F-6-P} + \\text{ATP} \\to \\text{F-1,6-BP} + \\text{ADP}$。',
    examTip: '受 F-2,6-BP（最强）与 AMP 别构激活；受高浓度 ATP、柠檬酸及低 pH（$\\text{H}^+$）别构抑制。',
  },
  {
    id: 'f16bp',
    label: '1,6-二磷酸果糖',
    shortLabel: 'F-1,6-BP',
    englishName: 'Fructose-1,6-bisphosphate',
    kind: 'metabolite',
    pathway: 'glycolysis',
    compartment: 'cytosol',
    x: 198,
    y: 372,
    width: 108,
    height: 36,
    reactionSummary: '经醛缩酶裂解为两分子三碳糖，并作为前馈激活剂强力激活下游丙酮酸激酶（PK）。',
    examTip: 'F-1,6-BP 对 PK 的前馈激活确保糖酵解下游高速清仓，不致中间物滞留。',
  },
  {
    id: 'pep',
    label: '磷酸烯醇式丙酮酸',
    shortLabel: 'PEP',
    englishName: 'Phosphoenolpyruvate',
    kind: 'metabolite',
    pathway: 'glycolysis',
    compartment: 'cytosol',
    x: 198,
    y: 436,
    width: 112,
    height: 36,
    reactionSummary: '超高能磷酸化合物（$\\Delta G^{\\circ\\prime} = -61.9\\,\\text{kJ/mol}$），经 GAPDH/PGK 阶段已生成 $2\\,\\text{NADH}$ 与 $2\\,\\text{ATP}$。',
    examTip: 'PEP 的高磷酸基转移势驱动丙酮酸激酶催化的底物水平磷酸化，不可逆。',
  },
  {
    id: 'pk',
    label: '丙酮酸激酶 (PK)',
    shortLabel: 'PK',
    englishName: 'Pyruvate Kinase',
    kind: 'enzyme',
    pathway: 'glycolysis',
    compartment: 'cytosol',
    x: 198,
    y: 498,
    width: 112,
    height: 38,
    isRateLimiting: true,
    coenzymes: '$\\text{Mg}^{2+}, \\text{K}^+$',
    reactionSummary: '催化糖酵解第三道不可逆步骤：$\\text{PEP} + \\text{ADP} \\to \\text{Pyruvate} + \\text{ATP}$。',
    examTip: '受 F-1,6-BP 前馈激活；受 ATP、丙氨酸抑制；肝型 L-PK 还受胰高血糖素-PKA 磷酸化共价失活。',
  },
  {
    id: 'pyr',
    label: '丙酮酸',
    shortLabel: 'Pyruvate',
    englishName: 'Pyruvate',
    kind: 'metabolite',
    pathway: 'glycolysis',
    compartment: 'cytosol',
    x: 198,
    y: 564,
    width: 104,
    height: 36,
    reactionSummary: '糖酵解终产物：有氧时转运入线粒体经 PDH 氧化；无氧时经 LDH 还原为乳酸以再生胞质 $\\text{NAD}^+$。',
    examTip: '若呼吸链受阻（如 $\\text{CN}^-$），胞质与线粒体 NADH 堆积，丙酮酸被迫大量转为乳酸。',
  },

  // ---- PPP (Cytosol left branch, x = 76) ----
  {
    id: 'g6pd',
    label: 'G-6-P 脱氢酶',
    shortLabel: 'G6PD',
    englishName: 'Glucose-6-phosphate Dehydrogenase',
    kind: 'enzyme',
    pathway: 'ppp',
    compartment: 'cytosol',
    x: 76,
    y: 188,
    width: 102,
    height: 40,
    isRateLimiting: true,
    coenzymes: '$\\text{NADP}^+$',
    reactionSummary: '磷酸戊糖途径（PPP）限速酶，生成第 1 分子 $\\text{NADPH}$，受胞质 $\\text{NADP}^+/\\text{NADPH}$ 比值调控。',
    examTip: 'G6PD 缺乏会导致红细胞还原型谷胱甘肽（GSH）再生受阻，引发溶血（蚕豆病）。',
  },
  {
    id: 'r5p',
    label: '5-磷酸核糖 + NADPH',
    shortLabel: 'R-5-P + NADPH',
    englishName: 'Ribose-5-phosphate & NADPH',
    kind: 'metabolite',
    pathway: 'ppp',
    compartment: 'cytosol',
    x: 76,
    y: 286,
    width: 108,
    height: 42,
    reactionSummary: '提供核苷酸/核酸合成骨架（R-5-P）以及脂肪酸合成、胆固醇合成和抗氧化防御所需的 $\\text{NADPH}$。',
    examTip: 'PPP 途径不直接产生 ATP，其核心生物学价值在于提供 $\\text{NADPH}$ 与五碳糖前体。',
  },

  // ---- Gluconeogenesis (Cytosol right upward bypass, x = 326) ----
  {
    id: 'g6pase',
    label: 'G-6-P 磷酸酶',
    shortLabel: 'G6Pase',
    englishName: 'Glucose-6-phosphatase',
    kind: 'enzyme',
    pathway: 'gluconeogenesis',
    compartment: 'cytosol',
    x: 326,
    y: 130,
    width: 104,
    height: 38,
    isRateLimiting: true,
    coenzymes: '内质网膜结合酶',
    reactionSummary: '绕过己糖激酶，催化 $\\text{G-6-P} + \\text{H}_2\\text{O} \\to \\text{Glucose} + \\text{P}_i$，释放游离血糖。',
    examTip: '仅在肝脏和肾脏高表达，骨骼肌与脑缺失此酶，因此肌糖原不能直接补充血糖。',
  },
  {
    id: 'fbpase1',
    label: 'FBPase-1',
    shortLabel: 'FBPase-1',
    englishName: 'Fructose-1,6-bisphosphatase-1',
    kind: 'enzyme',
    pathway: 'gluconeogenesis',
    compartment: 'cytosol',
    x: 326,
    y: 308,
    width: 104,
    height: 40,
    isRateLimiting: true,
    coenzymes: '$\\text{Mg}^{2+}$',
    reactionSummary: '绕过 PFK-1 的糖异生限速酶，水解 $\\text{F-1,6-BP} \\to \\text{F-6-P} + \\text{P}_i$。',
    examTip: '与 PFK-1 形成经典互逆开关：受 F-2,6-BP 与 AMP 强抑制，受柠檬酸激活。',
  },
  {
    id: 'pc_pepck',
    label: 'PC / PEPCK',
    shortLabel: 'PC / PEPCK',
    englishName: 'Pyruvate Carboxylase & PEPCK',
    kind: 'enzyme',
    pathway: 'gluconeogenesis',
    compartment: 'cytosol',
    x: 326,
    y: 498,
    width: 104,
    height: 40,
    isRateLimiting: true,
    coenzymes: '生物素 (Biotin) + $\\text{GTP}$',
    reactionSummary: '两步绕过丙酮酸激酶：丙酮酸经 PC（线粒体，耗 ATP）羧化为 OAA，再经 PEPCK（耗 GTP）脱羧磷酸化为 PEP。',
    examTip: '乙酰-CoA 是丙酮酸羧化酶（PC）的必需别构激活剂，饥饿期 β-氧化供乙酰-CoA 直接点燃糖异生。',
  },

  // ---- Fatty Acid Beta-Oxidation (Matrix Top, y = 86) ----
  {
    id: 'fatty_acyl',
    label: '脂酰-CoA',
    shortLabel: 'Fatty Acyl-CoA',
    englishName: 'Long-chain Fatty Acyl-CoA',
    kind: 'metabolite',
    pathway: 'beta_oxidation',
    compartment: 'matrix',
    x: 494,
    y: 86,
    width: 112,
    height: 36,
    reactionSummary: '脂肪酸在胞质耗 $2\\,\\text{ATP}$ 当量活化为脂酰-CoA，需经肉碱穿梭系统进入线粒体基质。',
    examTip: '脂酰-CoA 活化生成 AMP + $\\text{PP}_i$，等价消耗 2 个高能磷酸键。',
  },
  {
    id: 'cpt1',
    label: '肉碱脂酰转移酶 I',
    shortLabel: 'CPT-I',
    englishName: 'Carnitine Palmitoyltransferase I',
    kind: 'enzyme',
    pathway: 'beta_oxidation',
    compartment: 'matrix',
    x: 626,
    y: 86,
    width: 112,
    height: 38,
    isRateLimiting: true,
    coenzymes: '肉碱 (Carnitine)',
    reactionSummary: '脂肪酸 $\\beta$-氧化限速门控酶，位于线粒体外膜，催化脂酰基转移至肉碱以跨膜转运。',
    examTip: '受脂肪酸合成前体丙二酰-CoA（Malonyl-CoA）强烈抑制，防止脂合成与 β-氧化同时空转。',
  },
  {
    id: 'beta_ox',
    label: '脂肪酸 β-氧化',
    shortLabel: 'β-Oxidation',
    englishName: 'Mitochondrial Beta-Oxidation Spiral',
    kind: 'enzyme',
    pathway: 'beta_oxidation',
    compartment: 'matrix',
    x: 756,
    y: 86,
    width: 114,
    height: 38,
    coenzymes: '$\\text{FAD}, \\text{NAD}^+, \\text{CoA}$',
    reactionSummary: '每轮脱氢-水化-再脱氢-硫解切下 $1\\,\\text{乙酰-CoA}$、$1\\,\\text{FADH}_2$ 与 $1\\,\\text{NADH}$。',
    examTip: '1 分子软脂酸（16C）经 7 轮 β-氧化与 8 轮 TCA 净产 $106\\,\\text{ATP}$（现代 P/O 口径）。',
  },

  // ---- PDH & Acetyl-CoA Hub (Matrix Upper, y = 186) ----
  {
    id: 'pdh',
    label: '丙酮酸脱氢酶复合体',
    shortLabel: 'PDH Complex',
    englishName: 'Pyruvate Dehydrogenase Complex',
    kind: 'enzyme',
    pathway: 'pdh',
    compartment: 'matrix',
    x: 492,
    y: 186,
    width: 124,
    height: 40,
    isRateLimiting: true,
    coenzymes: 'TPP / 硫辛酸 / CoA / FAD / $\\text{NAD}^+$',
    reactionSummary: '不可逆氧化脱羧桥梁：$\\text{Pyruvate} + \\text{CoA} + \\text{NAD}^+ \\to \\text{Acetyl-CoA} + \\text{CO}_2 + \\text{NADH}$。',
    examTip: '三大酶（E1/E2/E3）配五大辅酶；因不可逆，动物体内乙酰-CoA 无法逆转净生成葡萄糖。',
  },
  {
    id: 'acetyl_coa',
    label: '乙酰-CoA',
    shortLabel: 'Acetyl-CoA',
    englishName: 'Acetyl-CoA',
    kind: 'metabolite',
    pathway: 'pdh',
    compartment: 'matrix',
    x: 646,
    y: 186,
    width: 110,
    height: 38,
    reactionSummary: '糖、脂、氨基酸三大营养分解代谢的共同汇流节点，进入 TCA 循环彻底氧化或合成酮体。',
    examTip: '高浓度乙酰-CoA 抑制 PDH、激活丙酮酸羧化酶（PC），引导丙酮酸转向糖异生或草酰乙酸回补。',
  },

  // ---- TCA Cycle Ring (Matrix Center cx = 646, cy = 442) ----
  {
    id: 'cs',
    label: '柠檬酸合酶',
    shortLabel: 'Citrate Synthase',
    englishName: 'Citrate Synthase',
    kind: 'enzyme',
    pathway: 'tca',
    compartment: 'matrix',
    x: 646,
    y: 266,
    width: 118,
    height: 38,
    isRateLimiting: true,
    coenzymes: '硫酯键水解驱动',
    reactionSummary: 'TCA 入口不可逆缩合：$\\text{Acetyl-CoA} + \\text{OAA} + \\text{H}_2\\text{O} \\to \\text{Citrate} + \\text{CoA}$。',
    examTip: '受底物 OAA 可用性及产物柠檬酸、ATP、NADH、琥珀酰-CoA 反馈抑制。',
  },
  {
    id: 'citrate',
    label: '柠檬酸',
    shortLabel: 'Citrate (6C)',
    englishName: 'Citrate',
    kind: 'metabolite',
    pathway: 'tca',
    compartment: 'matrix',
    x: 760,
    y: 336,
    width: 102,
    height: 36,
    reactionSummary: '能量充裕时可穿过柠檬酸穿梭进入胞质，一方面抑制 PFK-1，另一方面裂解提供脂肪酸合成所需乙酰-CoA。',
    examTip: '高柠檬酸 = 细胞能量信号充裕，同步完成“关糖酵解（抑 PFK-1）+ 开脂合成（激 ACC）”。',
  },
  {
    id: 'idh',
    label: '异柠檬酸脱氢酶',
    shortLabel: 'IDH',
    englishName: 'Isocitrate Dehydrogenase',
    kind: 'enzyme',
    pathway: 'tca',
    compartment: 'matrix',
    x: 764,
    y: 434,
    width: 114,
    height: 40,
    isRateLimiting: true,
    coenzymes: '$\\text{NAD}^+, \\text{Mn}^{2+}/\\text{Mg}^{2+}$',
    reactionSummary: 'TCA 循环核心限速酶，首次氧化脱羧释放 $\\text{CO}_2$ 并生成第 1 分子 $\\text{NADH}$。',
    examTip: '受 ADP 与 $\\text{Ca}^{2+}$ 强激活，受 ATP 与 NADH 强抑制，决定整个 TCA 循环节拍。',
  },
  {
    id: 'akg',
    label: 'α-酮戊二酸',
    shortLabel: 'α-KG (5C)',
    englishName: 'alpha-Ketoglutarate',
    kind: 'metabolite',
    pathway: 'tca',
    compartment: 'matrix',
    x: 750,
    y: 532,
    width: 106,
    height: 36,
    reactionSummary: '五碳二羧酸中间体，是 TCA 循环与谷氨酸/氨基酸转氨基代谢的关键连接点。',
    examTip: 'IDH 与 α-KGDH 连续两次脱羧使 6C 骨架缩减为 4C 琥珀酰-CoA。',
  },
  {
    id: 'akgdh',
    label: 'α-KG 脱氢酶',
    shortLabel: 'α-KGDH',
    englishName: 'alpha-Ketoglutarate Dehydrogenase Complex',
    kind: 'enzyme',
    pathway: 'tca',
    compartment: 'matrix',
    x: 646,
    y: 608,
    width: 120,
    height: 40,
    isRateLimiting: true,
    coenzymes: 'TPP / 硫辛酸 / CoA / FAD / $\\text{NAD}^+$',
    reactionSummary: '不可逆氧化脱羧生成琥珀酰-CoA + $\\text{CO}_2$ + $\\text{NADH}$；后续一步底物水平磷酸化产 $1\\,\\text{GTP}$。',
    examTip: '与 PDH 具有相同的 5 种辅酶体系，但 α-KGDH 无磷酸化共价修饰调控，主要受产物抑制。',
  },
  {
    id: 'succinate',
    label: '琥珀酸',
    shortLabel: 'Succinate (4C)',
    englishName: 'Succinate',
    kind: 'metabolite',
    pathway: 'tca',
    compartment: 'matrix',
    x: 536,
    y: 532,
    width: 104,
    height: 36,
    reactionSummary: '四碳对称二羧酸，在琥珀酸脱氢酶催化下氧化为延胡索酸并直接将电子送入呼吸链复合物 II。',
    examTip: '丙二酸与琥珀酸结构仅差一个亚甲基，是竞争性抑制琥珀酸脱氢酶的经典考题模型。',
  },
  {
    id: 'sdh',
    label: '琥珀酸脱氢酶 (C-II)',
    shortLabel: 'SDH / C-II',
    englishName: 'Succinate Dehydrogenase (Complex II)',
    kind: 'enzyme',
    pathway: 'tca',
    compartment: 'matrix',
    x: 516,
    y: 434,
    width: 120,
    height: 40,
    coenzymes: '共价 FAD / Fe-S 簇',
    reactionSummary: 'TCA 中唯一嵌入线粒体内膜的酶，同时兼任呼吸链复合物 II，产 $\\text{FADH}_2$ 传给泛醌 CoQ（不泵质子）。',
    examTip: '可绕过复合物 I 供电子（鱼藤酮阻断 C-I 时加琥珀酸仍可耗氧）；被丙二酸竞争性抑制。',
  },
  {
    id: 'oaa',
    label: '草酰乙酸 (OAA)',
    shortLabel: 'OAA (4C)',
    englishName: 'Oxaloacetate',
    kind: 'metabolite',
    pathway: 'tca',
    compartment: 'matrix',
    x: 536,
    y: 336,
    width: 106,
    height: 36,
    reactionSummary: 'TCA 循环末端经苹果酸脱氢酶生成第 3 分子 $\\text{NADH}$ 后再生 OAA；同时也是糖异生经 PEPCK 出口。',
    examTip: 'OAA 枯竭会直接导致乙酰-CoA 无法进入 TCA，迫使乙酰-CoA 转向酮体生成。',
  },

  // ---- Oxidative Phosphorylation / ETC (Inner Membrane, x = 994) ----
  {
    id: 'nadh_pool',
    label: 'NADH 还原当量',
    shortLabel: 'NADH + H⁺',
    englishName: 'Mitochondrial NADH Pool',
    kind: 'metabolite',
    pathway: 'oxphos',
    compartment: 'inner_membrane',
    x: 994,
    y: 94,
    width: 146,
    height: 38,
    reactionSummary: '汇集糖酵解穿梭、PDH、TCA（3 分子/轮）与 β-氧化产生的 NADH，向复合物 I 输送高能电子。',
    examTip: '每氧化 1 分子线粒体 NADH 共泵出 $10\\,\\text{H}^+$，约合成 $2.5\\,\\text{ATP}$。',
  },
  {
    id: 'complex1',
    label: '复合物 I (4H⁺)',
    shortLabel: 'Complex I · 4H⁺',
    englishName: 'NADH:Ubiquinone Oxidoreductase',
    kind: 'enzyme',
    pathway: 'oxphos',
    compartment: 'inner_membrane',
    x: 994,
    y: 176,
    width: 154,
    height: 40,
    coenzymes: 'FMN / Fe-S 簇',
    reactionSummary: '催化 $\\text{NADH} \\to \\text{CoQ}$ 电子传递，并偶联将 $4\\,\\text{H}^+$ 从基质泵入膜间隙。',
    examTip: '经典抑制剂：鱼藤酮（Rotenone）、阿米妥（Amytal）、杀粉蝶菌素 A。',
  },
  {
    id: 'coq',
    label: '泛醌 CoQ 汇流池',
    shortLabel: 'CoQ (Ubiquinone)',
    englishName: 'Ubiquinone (Coenzyme Q10)',
    kind: 'metabolite',
    pathway: 'oxphos',
    compartment: 'inner_membrane',
    x: 994,
    y: 262,
    width: 154,
    height: 38,
    reactionSummary: '脂溶性游离电子载体，同时接收复合物 I（NADH）与复合物 II/SDH（$\\text{FADH}_2$）的电子并启动 Q 循环。',
    examTip: 'CoQ 是呼吸链中唯一非蛋白质电子载体，在膜双层疏水区自由扩散。',
  },
  {
    id: 'complex3',
    label: '复合物 III (4H⁺)',
    shortLabel: 'Complex III · 4H⁺',
    englishName: 'Cytochrome bc1 Complex',
    kind: 'enzyme',
    pathway: 'oxphos',
    compartment: 'inner_membrane',
    x: 994,
    y: 348,
    width: 154,
    height: 40,
    coenzymes: 'Cyt b / Rieske Fe-S / Cyt c1',
    reactionSummary: '经 Q 循环将 $\\text{QH}_2$ 电子传给水溶性细胞色素 c，净向膜间隙释放 $4\\,\\text{H}^+$。',
    examTip: '经典抑制剂：抗霉素 A（Antimycin A）阻断 $Q_i$ 位点，同时阻断 NADH 与琥珀酸两条呼吸链。',
  },
  {
    id: 'complex4',
    label: '复合物 IV (2H⁺)',
    shortLabel: 'Complex IV · 2H⁺',
    englishName: 'Cytochrome c Oxidase',
    kind: 'enzyme',
    pathway: 'oxphos',
    compartment: 'inner_membrane',
    x: 994,
    y: 434,
    width: 154,
    height: 40,
    coenzymes: 'Cyt a / a3 / CuA / CuB',
    reactionSummary: '终端氧化酶：将 $4e^-$ 与 $4\\,\\text{H}^+$ 传递给 $\\text{O}_2$ 生成 $2\\,\\text{H}_2\\text{O}$，另泵出 $2\\,\\text{H}^+ / 2e^-$。',
    examTip: '受氰化物（$\\text{CN}^-$）、一氧化碳（$\\text{CO}$）、叠氮化物（$\\text{N}_3^-$）剧毒阻断，致耗氧立即归零。',
  },
  {
    id: 'pmf',
    label: '跨膜质子动力 Δp',
    shortLabel: 'Δp (H⁺ Gradient)',
    englishName: 'Proton-Motive Force (Delta pH + Delta Psi)',
    kind: 'metabolite',
    pathway: 'oxphos',
    compartment: 'inner_membrane',
    x: 994,
    y: 520,
    width: 158,
    height: 38,
    reactionSummary: 'Mitchell 化学渗透假说核心储能形式：$\\Delta p = \\Delta\\psi - \\frac{2.3RT}{F}\\Delta\\text{pH}$。',
    examTip: '2,4-DNP 与棕色脂肪 UCP1 瓦解 $\\Delta p$ 使能量全部以热能散失（解偶联）。',
  },
  {
    id: 'complex5',
    label: 'ATP 合酶 (C-V)',
    shortLabel: 'ATP Synthase · C-V',
    englishName: 'F0F1-ATP Synthase (Complex V)',
    kind: 'enzyme',
    pathway: 'oxphos',
    compartment: 'inner_membrane',
    x: 994,
    y: 608,
    width: 164,
    height: 42,
    coenzymes: '$\\text{F}_0$ 质子通道 / $\\text{F}_1$ 旋转催化',
    reactionSummary: '$\\text{H}^+$ 顺梯度流过 $\\text{F}_0$ 驱动 $\\gamma$ 亚基旋转，借 O/L/T 结合变构机制将 $\\text{ADP}+\\text{P}_i$ 缩合为 $\\text{ATP}$。',
    examTip: '寡霉素（Oligomycin）堵塞 $\\text{F}_0$ 通道，质子梯度蓄积回压致耗氧同步下降；随后加 DNP 可立刻恢复耗氧！',
  },
];

export const METABOLIC_EDGES: MetabolicEdge[] = [
  // ---- Glycolysis downward backbone ----
  { id: 'e-glc-hk', from: 'glc', to: 'hk', pathway: 'glycolysis', kind: 'flux' },
  {
    id: 'e-hk-g6p',
    from: 'hk',
    to: 'g6p',
    pathway: 'glycolysis',
    kind: 'flux',
    label: '-ATP',
    labelPos: { x: 226, y: 160 },
  },
  { id: 'e-g6p-f6p', from: 'g6p', to: 'f6p', pathway: 'glycolysis', kind: 'flux' },
  { id: 'e-f6p-pfk1', from: 'f6p', to: 'pfk1', pathway: 'glycolysis', kind: 'flux' },
  {
    id: 'e-pfk1-f16bp',
    from: 'pfk1',
    to: 'f16bp',
    pathway: 'glycolysis',
    kind: 'flux',
    label: '-ATP',
    labelPos: { x: 226, y: 341 },
  },
  {
    id: 'e-f16bp-pep',
    from: 'f16bp',
    to: 'pep',
    pathway: 'glycolysis',
    kind: 'flux',
    label: '+2NADH',
    labelPos: { x: 234, y: 404 },
  },
  { id: 'e-pep-pk', from: 'pep', to: 'pk', pathway: 'glycolysis', kind: 'flux' },
  {
    id: 'e-pk-pyr',
    from: 'pk',
    to: 'pyr',
    pathway: 'glycolysis',
    kind: 'flux',
    label: '+2ATP',
    labelPos: { x: 230, y: 532 },
  },

  // ---- PPP branch ----
  { id: 'e-g6p-g6pd', from: 'g6p', to: 'g6pd', pathway: 'ppp', kind: 'flux' },
  {
    id: 'e-g6pd-r5p',
    from: 'g6pd',
    to: 'r5p',
    pathway: 'ppp',
    kind: 'flux',
    label: '+NADPH',
    labelPos: { x: 112, y: 237 },
  },

  // ---- Gluconeogenesis upward bypass ----
  {
    id: 'e-pyr-pc',
    from: 'pyr',
    to: 'pc_pepck',
    pathway: 'gluconeogenesis',
    kind: 'flux',
    customPath: 'M 250 564 L 326 564 L 326 518',
  },
  {
    id: 'e-pc-pep',
    from: 'pc_pepck',
    to: 'pep',
    pathway: 'gluconeogenesis',
    kind: 'flux',
    customPath: 'M 326 478 L 326 436 L 254 436',
  },
  {
    id: 'e-f16bp-fbpase',
    from: 'f16bp',
    to: 'fbpase1',
    pathway: 'gluconeogenesis',
    kind: 'flux',
    customPath: 'M 252 372 L 326 372 L 326 328',
  },
  {
    id: 'e-fbpase-f6p',
    from: 'fbpase1',
    to: 'f6p',
    pathway: 'gluconeogenesis',
    kind: 'flux',
    customPath: 'M 326 288 L 326 246 L 249 246',
  },
  {
    id: 'e-g6p-g6pase',
    from: 'g6p',
    to: 'g6pase',
    pathway: 'gluconeogenesis',
    kind: 'flux',
    customPath: 'M 250 188 L 326 188 L 326 149',
  },
  {
    id: 'e-g6pase-glc',
    from: 'g6pase',
    to: 'glc',
    pathway: 'gluconeogenesis',
    kind: 'flux',
    customPath: 'M 326 111 L 326 74 L 249 74',
  },

  // ---- Pyruvate -> PDH -> Acetyl-CoA (clean perimeter route avoiding overlaps) ----
  {
    id: 'e-pyr-pdh',
    from: 'pyr',
    to: 'pdh',
    pathway: 'pdh',
    kind: 'flux',
    label: '入线粒体',
    customPath: 'M 198 582 L 198 636 L 416 636 L 416 186 L 430 186',
    labelPos: { x: 310, y: 636 },
  },
  {
    id: 'e-pdh-acoa',
    from: 'pdh',
    to: 'acetyl_coa',
    pathway: 'pdh',
    kind: 'flux',
    label: '+NADH',
    labelPos: { x: 572, y: 170 },
  },

  // ---- Beta-Oxidation -> Acetyl-CoA ----
  { id: 'e-fa-cpt1', from: 'fatty_acyl', to: 'cpt1', pathway: 'beta_oxidation', kind: 'flux' },
  { id: 'e-cpt1-box', from: 'cpt1', to: 'beta_ox', pathway: 'beta_oxidation', kind: 'flux' },
  {
    id: 'e-box-acoa',
    from: 'beta_ox',
    to: 'acetyl_coa',
    pathway: 'beta_oxidation',
    kind: 'flux',
    customPath: 'M 756 105 L 756 186 L 701 186',
  },

  // ---- Acetyl-CoA -> TCA Cycle Ring ----
  { id: 'e-acoa-cs', from: 'acetyl_coa', to: 'cs', pathway: 'tca', kind: 'flux' },
  { id: 'e-cs-cit', from: 'cs', to: 'citrate', pathway: 'tca', kind: 'flux' },
  { id: 'e-cit-idh', from: 'citrate', to: 'idh', pathway: 'tca', kind: 'flux' },
  {
    id: 'e-idh-akg',
    from: 'idh',
    to: 'akg',
    pathway: 'tca',
    kind: 'flux',
    label: '+NADH',
    labelPos: { x: 792, y: 486 },
  },
  { id: 'e-akg-akgdh', from: 'akg', to: 'akgdh', pathway: 'tca', kind: 'flux' },
  {
    id: 'e-akgdh-suc',
    from: 'akgdh',
    to: 'succinate',
    pathway: 'tca',
    kind: 'flux',
    label: '+NADH/GTP',
    labelPos: { x: 558, y: 584 },
  },
  { id: 'e-suc-sdh', from: 'succinate', to: 'sdh', pathway: 'tca', kind: 'flux' },
  {
    id: 'e-sdh-oaa',
    from: 'sdh',
    to: 'oaa',
    pathway: 'tca',
    kind: 'flux',
    label: '+FADH₂',
    labelPos: { x: 556, y: 384 },
  },
  {
    id: 'e-oaa-cs',
    from: 'oaa',
    to: 'cs',
    pathway: 'tca',
    kind: 'flux',
    label: '+NADH',
    labelPos: { x: 562, y: 292 },
  },

  // ---- OAA <-> Gluconeogenesis cross-link ----
  {
    id: 'e-oaa-pepck',
    from: 'oaa',
    to: 'pc_pepck',
    pathway: 'gluconeogenesis',
    kind: 'electron_feed',
    label: '苹果酸穿梭',
    customPath: 'M 483 336 L 452 336 L 452 498 L 378 498',
    labelPos: { x: 452, y: 384 },
  },

  // ---- Electron Feeds from Matrix to ETC ----
  {
    id: 'e-tca-nadh',
    from: 'beta_ox',
    to: 'nadh_pool',
    pathway: 'oxphos',
    kind: 'electron_feed',
    label: 'NADH',
    customPath: 'M 813 86 L 921 86',
    labelPos: { x: 884, y: 74 },
  },
  {
    id: 'e-idh-nadh',
    from: 'idh',
    to: 'nadh_pool',
    pathway: 'oxphos',
    kind: 'electron_feed',
    customPath: 'M 821 434 L 839 434 L 839 110 L 921 110',
  },
  {
    id: 'e-sdh-coq',
    from: 'sdh',
    to: 'coq',
    pathway: 'oxphos',
    kind: 'electron_feed',
    label: 'FADH₂ (绕过 C-I)',
    customPath: 'M 556 454 L 556 486 L 876 486 L 876 262 L 917 262',
    labelPos: { x: 642, y: 486 },
  },

  // ---- OXPHOS vertical chain ----
  { id: 'e-nadh-c1', from: 'nadh_pool', to: 'complex1', pathway: 'oxphos', kind: 'flux' },
  {
    id: 'e-c1-coq',
    from: 'complex1',
    to: 'coq',
    pathway: 'oxphos',
    kind: 'flux',
    label: '2e⁻',
    labelPos: { x: 1020, y: 219 },
  },
  {
    id: 'e-coq-c3',
    from: 'coq',
    to: 'complex3',
    pathway: 'oxphos',
    kind: 'flux',
    label: 'Q循环',
    labelPos: { x: 1026, y: 304 },
  },
  {
    id: 'e-c3-c4',
    from: 'complex3',
    to: 'complex4',
    pathway: 'oxphos',
    kind: 'flux',
    label: 'Cyt c',
    labelPos: { x: 1024, y: 391 },
  },
  {
    id: 'e-c4-pmf',
    from: 'complex4',
    to: 'pmf',
    pathway: 'oxphos',
    kind: 'flux',
    label: 'O₂→H₂O',
    labelPos: { x: 1030, y: 477 },
  },
  {
    id: 'e-pmf-c5',
    from: 'pmf',
    to: 'complex5',
    pathway: 'oxphos',
    kind: 'flux',
    label: 'H⁺ 回流',
    labelPos: { x: 1028, y: 563 },
  },
];

export const METABOLIC_PERTURBATIONS: MetabolicPerturbation[] = [
  {
    id: 'oligomycin',
    name: '寡霉素 (Oligomycin) 阻断 ATP 合酶',
    shortName: '寡霉素 (C-V)',
    category: 'etc_inhibitor',
    tag: '氧化磷酸化抑制剂',
    targetSummary: '不可逆/紧密结合 ATP 合酶 $\\text{F}_0$ 质子通道（c 环），阻断 $\\text{H}^+$ 回流。',
    blockedNodeIds: ['complex5'],
    accumulatedNodeIds: ['pmf', 'nadh_pool'],
    depletedNodeIds: ['complex1', 'complex3', 'complex4'],
    activatedNodeIds: [],
    metrics: {
      atp: {
        label: 'ATP 合成速率',
        direction: 'collapse',
        badge: '骤降 ↓↓↓',
        detail: '$\\text{F}_0\\text{F}_1$-ATP 合酶旋转催化完全停摆，氧化磷酸化合成 ATP 终止。',
      },
      nadh: {
        label: 'NADH / NAD⁺ 比值',
        direction: 'up',
        badge: '升高 ↑↑',
        detail: '跨膜质子梯度回压反过来阻滞电子传递链，基质 NADH 氧化受阻而蓄积。',
      },
      o2: {
        label: '线粒体 O₂ 消耗速率',
        direction: 'down',
        badge: '显著下降 ↓↓',
        detail: '因呼吸控制（偶联效应），$\\Delta p$ 达到上限后电子传递受阻，耗氧骤减。',
      },
      extra: {
        label: '加入 2,4-DNP 后现象',
        direction: 'surge',
        badge: '耗氧立刻暴增',
        detail: '再加解偶联剂 2,4-DNP 泄放 $\\Delta p$ 后，耗氧速率瞬间飙升，但 ATP 依然为零！',
      },
    },
    mechanismLatex:
      '$$\\text{Oligomycin} \\dashv \\text{F}_0\\text{-ATP 合酶} \\implies \\Delta p\\uparrow\\uparrow \\implies \\text{呼吸控制反馈阻滞 ETC} \\implies \\text{O}_2\\text{ 消耗}\\downarrow\\downarrow,\\ \\text{ATP}\\downarrow\\downarrow\\downarrow$$',
    mechanismSteps: [
      '$\\text{Oligomycin} \\dashv \\text{F}_0\\text{-ATP 合酶}$',
      '$\\Delta p\\uparrow\\uparrow$',
      '$\\text{呼吸控制阻滞 ETC}$',
      '$\\text{O}_2\\text{ 消耗}\\downarrow\\downarrow,\\ \\text{ATP}\\downarrow\\downarrow\\downarrow$',
    ],
    diagnosisMarkdown:
      '寡霉素并不直接作用于复合物 I–IV，而是堵塞 $\\text{F}_0$ 质子回流通道。由于化学渗透高度偶联，膜间隙 $\\text{H}^+$ 梯度（$\\Delta p$）不断升高产生热力学背压，迫使电子传递链与耗氧速率同步下降。',
    njuExamTrap:
      '南大高频实验分析题：给线粒体悬浮液依次加“琥珀酸 + ADP → 寡霉素 → 2,4-DNP”，耗氧曲线先升、加寡霉素后急降、加 DNP 后立刻暴增（若换成 CN⁻ 或抗霉素 A，加 DNP 也无法恢复耗氧）。',
    flashcardFront: '寡霉素 (Oligomycin) 作用靶点及对耗氧量、质子梯度与 ATP 的影响？',
    flashcardBack:
      '靶点：ATP 合酶 $\\text{F}_0$ 亚基质子通道。结果：$\\Delta p$ 升高产生背压 → 耗氧量与电子传递因偶联而同步下降，ATP 合成骤停；后续加入 2,4-DNP 可立刻恢复耗氧但不产 ATP。',
    flashcardLatex:
      '\\text{Oligomycin} \\dashv \\text{F}_0 \\Rightarrow \\Delta p \\uparrow,\\ \\text{O}_2 \\downarrow,\\ \\text{ATP} \\downarrow\\downarrow;\\quad +\\text{DNP} \\Rightarrow \\text{O}_2 \\uparrow\\uparrow\\uparrow',
    linkedNodeId: 'node-bio-4',
  },
  {
    id: 'dnp',
    name: '2,4-二硝基苯酚 (2,4-DNP) 解偶联剂',
    shortName: '2,4-DNP 解偶联',
    category: 'uncoupler',
    tag: '化学渗透解偶联',
    targetSummary: '脂溶性弱酸质子载体，绕过 ATP 合酶将膜间隙 $\\text{H}^+$ 运回基质，彻底瓦解 $\\Delta p$。',
    blockedNodeIds: ['pmf'],
    accumulatedNodeIds: [],
    depletedNodeIds: ['complex5', 'nadh_pool'],
    activatedNodeIds: ['complex1', 'coq', 'complex3', 'complex4', 'idh', 'akgdh', 'beta_ox'],
    metrics: {
      atp: {
        label: 'ATP 合成速率',
        direction: 'collapse',
        badge: '趋近归零 ↓↓↓',
        detail: '驱动 $\\text{F}_0\\text{F}_1$-ATP 合酶所需的跨膜质子动力 $\\Delta p$ 被彻底短接。',
      },
      nadh: {
        label: 'NADH / NAD⁺ 比值',
        direction: 'down',
        badge: '骤降 ↓↓',
        detail: '呼吸控制解除，电子传递全速狂飙，NADH 被高速消耗氧化为 $\\text{NAD}^+$。',
      },
      o2: {
        label: '线粒体 O₂ 消耗速率',
        direction: 'surge',
        badge: '剧烈飙升 ↑↑↑',
        detail: '无质子背压制约，电子流与耗氧速率达到最大呼吸极限（同时加速糖酵解与 β-氧化）。',
      },
      extra: {
        label: '能量去向（产热）',
        direction: 'surge',
        badge: '大量产热 ↑↑↑',
        detail: '氧化释放的自由能全部以热能耗散（生理类似物：棕色脂肪线粒体解偶联蛋白 UCP1）。',
      },
    },
    mechanismLatex:
      '$$\\text{2,4-DNP}\\text{ 携带 }\\text{H}^+\\text{ 跨膜回漏} \\implies \\Delta p \\to 0 \\implies \\text{ATP}\\downarrow\\downarrow\\downarrow,\\ \\text{O}_2\\text{ 消耗}\\uparrow\\uparrow\\uparrow,\\ \\text{产热}\\uparrow\\uparrow\\uparrow$$',
    mechanismSteps: [
      '$\\text{2,4-DNP 携 }\\text{H}^+\\text{ 跨膜回漏}$',
      '$\\Delta p \\to 0$',
      '$\\text{ATP}\\downarrow\\downarrow\\downarrow$',
      '$\\text{O}_2\\text{ 消耗}\\uparrow\\uparrow\\uparrow,\\ \\text{产热}\\uparrow\\uparrow\\uparrow$',
    ],
    diagnosisMarkdown:
      '2,4-DNP 在低 pH 的膜间隙质子化呈中性脂溶性分子穿过内膜，在偏碱性的基质释放 $\\text{H}^+$，将氧化（电子传递）与磷酸化（ATP 合成）彻底解偶联。细胞为了弥补 ATP 缺口反而拼命加速底物氧化。',
    njuExamTrap:
      '注意区分“解偶联剂（DNP/UCP1）”与“氧化磷酸化抑制剂（寡霉素）”：两者都使 ATP 暴跌，但 DNP 使耗氧暴增且 $\\Delta p$ 崩塌，寡霉素使耗氧下降且 $\\Delta p$ 升高。',
    flashcardFront: '解偶联剂 2,4-DNP 与棕色脂肪 UCP1 的作用机制及表型特征？',
    flashcardBack:
      '作为质子载体/质子通道使膜间隙 $\\text{H}^+$ 绕过 ATP 合酶回流，瓦解质子动力 $\\Delta p$：结果 ATP 合成停止、耗氧与底物氧化暴增、NADH 下降、能量全部以热能释放。',
    flashcardLatex:
      '\\Delta p = \\Delta\\psi - \\frac{2.3RT}{F}\\Delta\\text{pH} \\xrightarrow{\\text{2,4-DNP}} 0 \\implies \\text{P/O} \\to 0',
    linkedNodeId: 'node-bio-4',
  },
  {
    id: 'cyanide_co',
    name: '氰化物 (CN⁻) / CO 阻断复合物 IV',
    shortName: 'CN⁻ / CO (C-IV)',
    category: 'etc_inhibitor',
    tag: '呼吸链终端剧毒阻断',
    targetSummary: '高亲和力结合复合物 IV（细胞色素 c 氧化酶）血红素 $a_3\\text{-Cu}_B$ 活性中心，阻断 $e^- \\to \\text{O}_2$。',
    blockedNodeIds: ['complex4'],
    accumulatedNodeIds: ['complex3', 'coq', 'complex1', 'nadh_pool', 'citrate', 'succinate'],
    depletedNodeIds: ['pmf', 'complex5'],
    activatedNodeIds: [],
    metrics: {
      atp: {
        label: 'ATP 合成速率',
        direction: 'collapse',
        badge: '完全中断 ↓↓↓',
        detail: '有氧氧化全面停摆，细胞只能依靠糖酵解底物水平磷酸化勉强维生。',
      },
      nadh: {
        label: 'NADH / NAD⁺ 比值',
        direction: 'surge',
        badge: '严重蓄积 ↑↑↑',
        detail: '上游全部电子载体锁死在还原态，高 NADH 进一步抑制 PDH 与 TCA 脱氢酶。',
      },
      o2: {
        label: '线粒体 O₂ 消耗速率',
        direction: 'collapse',
        badge: '趋近归零 ↓↓↓',
        detail: '终端电子传递给 $\\text{O}_2$ 被物理截断，此时即使加入 2,4-DNP 也完全无法恢复耗氧！',
      },
      extra: {
        label: '代偿代谢特征',
        direction: 'up',
        badge: '乳酸发酵暴增 ↑↑',
        detail: '胞质为再生 $\\text{NAD}^+$ 维持糖酵解，大量丙酮酸经 LDH 还原为乳酸导致酸中毒。',
      },
    },
    mechanismLatex:
      '$$\\text{CN}^- / \\text{CO} \\dashv \\text{Complex IV (Cyt }a_3\\text{)} \\implies \\text{上游全还原},\\ \\text{O}_2\\text{ 消耗}=0,\\ \\Delta p\\downarrow\\downarrow\\downarrow$$',
    mechanismSteps: [
      '$\\text{CN}^- / \\text{CO} \\dashv \\text{Complex IV (Cyt }a_3\\text{)}$',
      '$\\text{上游载体全还原}$',
      '$\\text{O}_2\\text{ 消耗}=0$',
      '$\\Delta p\\downarrow\\downarrow\\downarrow,\\ \\text{ATP}\\downarrow\\downarrow\\downarrow$',
    ],
    diagnosisMarkdown:
      '复合物 IV 是 NADH 路径与 $\\text{FADH}_2$ 路径汇流后的最终出口。阻断 C-IV 相当于堵死整条高速公路终点：上游 C-I、CoQ、C-III 与 Cyt c 全线积压在还原态，质子泵送归零，$\\Delta p$ 与 ATP 崩溃。',
    njuExamTrap:
      '跨膜载体氧化还原状态判断（跨点截断法则）：呼吸链阻断点「上游载体全部呈还原态」，「下游载体全部呈氧化态」；因此 $\\text{CN}^-$ 中毒时 Cyt c 呈高度还原态，而抗霉素 A（阻断 C-III）时 Cyt c 呈高度氧化态！',
    flashcardFront: 'CN⁻ / CO 与抗霉素 A 分别阻断呼吸链哪一复合物？Cyt c 的氧化还原态如何区分？',
    flashcardBack:
      'CN⁻ / CO 阻断复合物 IV，上游 Cyt c 呈高度还原态；抗霉素 A 阻断复合物 III，下游 Cyt c 呈高度氧化态。两者阻断后加 2,4-DNP 均不能恢复耗氧。',
    flashcardLatex:
      '\\text{Antimycin A} \\dashv \\text{C-III} \\Rightarrow \\text{Cyt }c_{\\text{ox}}\\uparrow;\\quad \\text{CN}^- \\dashv \\text{C-IV} \\Rightarrow \\text{Cyt }c_{\\text{red}}\\uparrow',
    linkedNodeId: 'node-bio-4',
  },
  {
    id: 'malonate',
    name: '丙二酸 (Malonate) 抑制琥珀酸脱氢酶',
    shortName: '丙二酸 (SDH)',
    category: 'tca_inhibitor',
    tag: '竞争性抑制经典模型',
    targetSummary: '结构类似物竞争性抑制 TCA 唯一膜结合酶——琥珀酸脱氢酶（兼复合物 II）。',
    blockedNodeIds: ['sdh'],
    accumulatedNodeIds: ['succinate', 'akg'],
    depletedNodeIds: ['oaa', 'citrate', 'coq'],
    activatedNodeIds: [],
    metrics: {
      atp: {
        label: 'ATP 合成速率',
        direction: 'down',
        badge: '明显下降 ↓↓',
        detail: 'TCA 循环轮转受阻，$\\text{FADH}_2$ 与后续 NADH 供应双双衰减。',
      },
      nadh: {
        label: 'NADH / NAD⁺ 比值',
        direction: 'down',
        badge: '中度下降 ↓',
        detail: '苹果酸脱氢酶下游缺底物，且 OAA 枯竭限制新一轮柠檬酸缩合。',
      },
      o2: {
        label: '线粒体 O₂ 消耗速率',
        direction: 'down',
        badge: '下降 ↓',
        detail: '当以琥珀酸为唯一底物时耗氧受强抑制；提高琥珀酸浓度可竞争性逆转。',
      },
      extra: {
        label: '代谢物堆积标志',
        direction: 'surge',
        badge: '琥珀酸剧烈堆积 ↑↑↑',
        detail: 'Krebs 当年正是利用丙二酸阻断后琥珀酸堆积的实验证据，确立了三羧酸循环的环形拓扑。',
      },
    },
    mechanismLatex:
      '$$\\text{Malonate (HOOC-CH}_2\\text{-COOH)} \\dashv \\text{SDH (竞争性)} \\implies K_m^{\\text{app}}=\\alpha K_m\\uparrow,\\ V_{\\max}\\text{ 不变},\\ [\\text{Succinate}]\\uparrow\\uparrow\\uparrow$$',
    mechanismSteps: [
      '$\\text{Malonate} \\dashv \\text{SDH (竞争性)}$',
      '$K_m^{\\text{app}}=\\alpha K_m\\uparrow,\\ V_{\\max}\\text{ 不变}$',
      '$[\\text{Succinate}]\\uparrow\\uparrow\\uparrow,\\ [\\text{OAA}]\\downarrow\\downarrow$',
    ],
    diagnosisMarkdown:
      '丙二酸与琥珀酸（$\\text{HOOC-CH}_2\\text{-CH}_2\\text{-COOH}$）仅差一个亚甲基，可紧密占据 SDH 活性中心却无法脱氢。它是酶动力学与代谢史双重高频考点：上游琥珀酸大量堆积，下游延胡索酸/苹果酸/OAA 枯竭。',
    njuExamTrap:
      '高阶联动考法：在肌肉匀浆中加入丙二酸后，若补充「延胡索酸或草酰乙酸」，均会被循环推到琥珀酸一步堆积下来——这恰是证明 TCA 是闭环而非直链的经典证据！',
    flashcardFront: '丙二酸对琥珀酸脱氢酶（SDH）的抑制类型、动力学参数变化及 TCA 代谢物后果？',
    flashcardBack:
      '典型竞争性抑制：$K_m^{\\text{app}}$ 增大、$V_{\\max}$ 不变，提高琥珀酸底物浓度可逆转。导致上游琥珀酸剧烈堆积、下游 OAA 枯竭及复合物 II $\\text{FADH}_2$ 电子流中断。',
    flashcardLatex:
      '\\frac{1}{v} = \\frac{\\alpha K_m}{V_{\\max}}\\frac{1}{[S]} + \\frac{1}{V_{\\max}},\\quad \\alpha = 1 + \\frac{[I]}{K_I}',
    linkedNodeId: 'node-bio-2',
  },
  {
    id: 'rotenone',
    name: '鱼藤酮 (Rotenone) 阻断复合物 I',
    shortName: '鱼藤酮 (C-I)',
    category: 'etc_inhibitor',
    tag: 'NADH 呼吸链截断',
    targetSummary: '阻断复合物 I（NADH 脱氢酶）Fe-S 簇向泛醌 CoQ 的电子传递，但不影响复合物 II 旁路。',
    blockedNodeIds: ['complex1'],
    accumulatedNodeIds: ['nadh_pool', 'citrate', 'akg', 'pyr'],
    depletedNodeIds: ['pmf', 'complex5'],
    activatedNodeIds: ['sdh'],
    metrics: {
      atp: {
        label: 'ATP 合成速率',
        direction: 'down',
        badge: '显著下降 ↓↓',
        detail: 'NADH 来源的 $10\\,\\text{H}^+$（$2.5\\,\\text{ATP}$）主路截断，仅剩 $\\text{FADH}_2$ 旁路（$6\\,\\text{H}^+$）。',
      },
      nadh: {
        label: 'NADH / NAD⁺ 比值',
        direction: 'surge',
        badge: '大量堆积 ↑↑↑',
        detail: '基质 NADH 无法被 C-I 氧化，高比值强烈抑制 PDH、IDH 与 α-KGDH。',
      },
      o2: {
        label: '线粒体 O₂ 消耗速率',
        direction: 'mixed',
        badge: '底物依赖分化',
        detail: '以苹果酸/丙酮酸（产 NADH）为底物时耗氧归零；「补加琥珀酸可经 C-II 绕过并恢复耗氧」！',
      },
      extra: {
        label: '复合物 II (SDH) 旁路',
        direction: 'up',
        badge: '可独立绕行',
        detail: '琥珀酸 $\\to$ C-II $\\to$ CoQ $\\to$ C-III $\\to$ C-IV $\\to \\text{O}_2$ 仍保持畅通，可产生 $1.5\\,\\text{ATP}/\\text{FADH}_2$。',
      },
    },
    mechanismLatex:
      '$$\\text{Rotenone} \\dashv \\text{Complex I} \\implies \\text{NADH}\\to\\text{O}_2\\text{ 阻断};\\quad \\text{Succinate} \\xrightarrow{\\text{C-II}} \\text{CoQ} \\to \\text{C-III} \\to \\text{C-IV} \\text{ 仍畅通}$$',
    mechanismSteps: [
      '$\\text{Rotenone} \\dashv \\text{Complex I}$',
      '$\\text{NADH}\\to\\text{O}_2\\text{ 阻断}$',
      '$\\text{Succinate} \\xrightarrow{\\text{C-II}} \\text{CoQ 旁路畅通}$',
    ],
    diagnosisMarkdown:
      '鱼藤酮（以及巴比妥类阿米妥）特异性截断 NADH 氧化呼吸链，使 NADH 蓄积并反向抑制需 $\\text{NAD}^+$ 的脱氢酶；但由琥珀酸或脂酰-CoA 脱氢酶提供的 $\\text{FADH}_2$ 电子可直接注入 CoQ 绕过阻断点。',
    njuExamTrap:
      '南大氧气电极实验辨析题：若加入某抑制剂后，丙酮酸+苹果酸耗氧停止，但随即加入琥珀酸立刻恢复耗氧，则该抑制剂必作用于「复合物 I」（鱼藤酮/阿米妥），而非复合物 III 或 IV！',
    flashcardFront: '鱼藤酮（Rotenone）阻断复合物 I 后，如何通过底物切换实验与抗霉素 A / CN⁻ 区分？',
    flashcardBack:
      '鱼藤酮仅阻断 NADH→CoQ，补充琥珀酸可经复合物 II (SDH) 绕过 C-I 直接供电子给 CoQ 恢复耗氧；抗霉素 A (C-III) 与 CN⁻ (C-IV) 位于汇流点之后，补加琥珀酸也无法恢复耗氧。',
    flashcardLatex:
      '\\text{NADH} \\xrightarrow{\\times\\,\\text{Rotenone}} \\text{CoQ} \\xleftarrow{\\checkmark\\,\\text{C-II}} \\text{FADH}_2',
    linkedNodeId: 'node-bio-4',
  },
  {
    id: 'high_citrate_atp',
    name: '高浓度柠檬酸 / ATP 抑制 PFK-1',
    shortName: '高柠檬酸 / ATP',
    category: 'allosteric_hormonal',
    tag: '巴斯德效应 / 高能荷反馈',
    targetSummary: 'ATP 与跨膜运出至胞质的柠檬酸协同别构抑制糖酵解核心限速酶 PFK-1，关停多余糖消耗。',
    blockedNodeIds: ['pfk1', 'pk', 'pdh'],
    accumulatedNodeIds: ['f6p', 'g6p', 'glc', 'citrate'],
    depletedNodeIds: ['f16bp', 'pep', 'pyr'],
    activatedNodeIds: ['g6pd', 'r5p', 'fbpase1'],
    metrics: {
      atp: {
        label: '细胞能荷 (ATP / AMP)',
        direction: 'up',
        badge: '充裕高位 ↑↑',
        detail: '线粒体氧化磷酸化产能充足，ATP 既作底物又在别构位点抑制 PFK-1。',
      },
      nadh: {
        label: '胞质 NADH 生成',
        direction: 'down',
        badge: '显著回落 ↓',
        detail: '糖酵解通量缩减，减少多余丙酮酸与胞质还原当量产生。',
      },
      o2: {
        label: '耗氧速率状态',
        direction: 'down',
        badge: '稳态低负荷 ↓',
        detail: '低 ADP 水平配合呼吸控制，线粒体处于高能荷待机状态。',
      },
      extra: {
        label: 'G-6-P 分流方向',
        direction: 'up',
        badge: '转向 PPP / 糖原 ↑↑',
        detail: '蓄积的 G-6-P 抑制 HK，并分流至磷酸戊糖途径（产 NADPH）及糖原储备。',
      },
    },
    mechanismLatex:
      '$$[\\text{ATP}]\\uparrow + [\\text{Citrate}]\\uparrow \\dashv \\text{PFK-1} \\implies [\\text{F-6-P}],[\\text{G-6-P}]\\uparrow \\dashv \\text{HK} \\implies \\text{分流至 PPP / 糖原}$$',
    mechanismSteps: [
      '$[\\text{ATP}]\\uparrow + [\\text{Citrate}]\\uparrow \\dashv \\text{PFK-1}$',
      '$[\\text{F-6-P}], [\\text{G-6-P}]\\uparrow \\dashv \\text{HK}$',
      '$\\text{分流至 PPP / 糖原储备}$',
    ],
    diagnosisMarkdown:
      '这是细胞维持能量稳态的经典负反馈：当 TCA 与氧化磷酸化高效供能时（巴斯德效应的核心分子机理），高 ATP 与溢流到胞质的柠檬酸联手抑制 PFK-1，并协同激活 FBPase-1 与乙酰-CoA 羧化酶（ACC），将盈余碳源转为糖原与脂肪储存。',
    njuExamTrap:
      '为什么 ATP 既是 PFK-1 的底物又是抑制剂？因为 PFK-1 具有高亲和力催化位点与低亲和力别构抑制位点；高浓度 ATP 结合别构位点使动力学曲线右移呈 S 型，显著提高对 F-6-P 的 $K_{0.5}$。',
    flashcardFront: '巴斯德效应（有氧抑制糖酵解）中，高浓度 ATP 与柠檬酸如何协同调控 PFK-1 及上游通量？',
    flashcardBack:
      'ATP 结合 PFK-1 低亲和力别构位点，柠檬酸进一步放大 ATP 的抑制效应 → PFK-1 活性大降 → F-6-P/G-6-P 蓄积 → 反馈抑制己糖激酶 HK，并分流至糖原合成与 PPP 途径。',
    flashcardLatex:
      '\\text{PFK-1}:\\ \\text{激活剂}(\\text{F-2,6-BP},\\ \\text{AMP})\\ \\text{vs}\\ \\text{抑制剂}(\\text{ATP},\\ \\text{Citrate},\\ \\text{H}^+)',
    linkedNodeId: 'node-bio-3',
  },
  {
    id: 'high_f26bp',
    name: '高浓度 F-2,6-BP 双向开关',
    shortName: '高 F-2,6-BP 开关',
    category: 'allosteric_hormonal',
    tag: '糖酵解/糖异生互逆调控',
    targetSummary: '肝细胞饱食（高胰岛素）状态下 F-2,6-BP 飙升：强力激活 PFK-1，同时深度抑制 FBPase-1。',
    blockedNodeIds: ['fbpase1'],
    accumulatedNodeIds: ['f16bp', 'pep', 'pyr', 'acetyl_coa'],
    depletedNodeIds: ['g6pase'],
    activatedNodeIds: ['pfk1', 'pk', 'pdh'],
    metrics: {
      atp: {
        label: '糖酵解净通量',
        direction: 'surge',
        badge: '强力激活 ↑↑↑',
        detail: 'F-2,6-BP 是 PFK-1 最强别构激活剂，可解除高 ATP 抑制并大幅降低 $K_{0.5}$。',
      },
      nadh: {
        label: 'NADH 生成速率',
        direction: 'up',
        badge: '稳步上升 ↑',
        detail: 'F-1,6-BP 进而前馈激活 PK，大量丙酮酸涌入 PDH 与 TCA 或转向脂合成。',
      },
      o2: {
        label: '耗氧氧化趋势',
        direction: 'up',
        badge: '轻度上升 ↑',
        detail: '乙酰-CoA 供应充沛，支持氧化供能及饱和脂肪酸合成。',
      },
      extra: {
        label: '无效循环防线',
        direction: 'down',
        badge: 'FBPase-1 锁死 ↓↓↓',
        detail: '同步抑制糖异生限速酶 FBPase-1，杜绝 $\\text{F-6-P} \\leftrightarrow \\text{F-1,6-BP}$ 空耗 ATP。',
      },
    },
    mechanismLatex:
      '$$\\text{胰岛素} \\to \\text{PP1 去磷酸化 PFK-2} \\to [\\text{F-2,6-BP}]\\uparrow\\uparrow \\implies \\text{PFK-1}\\uparrow\\uparrow\\uparrow\\ \\&\\ \\text{FBPase-1}\\downarrow\\downarrow\\downarrow$$',
    mechanismSteps: [
      '$\\text{胰岛素} \\to \\text{PP1 激活 PFK-2}$',
      '$[\\text{F-2,6-BP}]\\uparrow\\uparrow$',
      '$\\text{PFK-1}\\uparrow\\uparrow\\uparrow\\ \\&\\ \\text{FBPase-1}\\downarrow\\downarrow\\downarrow$',
    ],
    diagnosisMarkdown:
      'F-2,6-BP 并非糖酵解代谢中间体，而是专职调节信号分子！它由双功能酶 PFK-2/FBPase-2 催化合成：进食后胰岛素激活蛋白磷酸酶 PP1，使肝双功能酶去磷酸化并开启 PFK-2 激酶活性，令 F-2,6-BP 浓度急升，一键拉满糖酵解、关停糖异生。',
    njuExamTrap:
      '必考细节区分：F-1,6-BP 是糖酵解代谢物且前馈激活 PK；「F-2,6-BP」 是纯粹变构调节物，专司 PFK-1（激）与 FBPase-1（抑）的互逆双向开关！',
    flashcardFront: '果糖-2,6-二磷酸 (F-2,6-BP) 的生成调控及在糖酵解/糖异生双向开关中的作用？',
    flashcardBack:
      '由双功能酶 PFK-2/FBPase-2 调控（胰岛素促去磷酸化→PFK-2 活跃→F-2,6-BP 升高；胰高血糖素促 PKA 磷酸化→FBPase-2 活跃→F-2,6-BP 骤降）。高 F-2,6-BP 强激活 PFK-1 并抑制 FBPase-1，避免无效循环。',
    flashcardLatex:
      '\\text{F-2,6-BP}\\uparrow \\implies \\text{PFK-1}\\ (K_{0.5}\\downarrow,\\ v\\uparrow\\uparrow) \\;\\land\\; \\text{FBPase-1}\\ (v\\downarrow\\downarrow)',
    linkedNodeId: 'node-bio-3',
  },
  {
    id: 'glucagon',
    name: '胰高血糖素激活肝糖异生',
    shortName: '胰高血糖素',
    category: 'allosteric_hormonal',
    tag: '饥饿期 cAMP-PKA 信号',
    targetSummary: '经 Gs-cAMP-PKA 级联磷酸化双功能酶与 L-PK，降低 F-2,6-BP 并联合 β-氧化全面开启糖异生。',
    blockedNodeIds: ['pfk1', 'pk'],
    accumulatedNodeIds: ['g6p', 'glc', 'acetyl_coa'],
    depletedNodeIds: ['f16bp'],
    activatedNodeIds: ['pc_pepck', 'fbpase1', 'g6pase', 'cpt1', 'beta_ox'],
    metrics: {
      atp: {
        label: '糖异生能量成本',
        direction: 'down',
        badge: '净耗 6 NTP/Glc',
        detail: '合成 1 分子葡萄糖需消耗 $4\\,\\text{ATP} + 2\\,\\text{GTP} + 2\\,\\text{NADH}$，由肝脂肪酸 β-氧化供能。',
      },
      nadh: {
        label: 'β-氧化供能与还原力',
        direction: 'up',
        badge: '显著升高 ↑↑',
        detail: '脂肪动员激活 CPT-I 与 β-氧化，既提供 ATP，又产出乙酰-CoA 别构激活丙酮酸羧化酶（PC）。',
      },
      o2: {
        label: '肝脏耗氧速率',
        direction: 'up',
        badge: '明显上升 ↑',
        detail: '驱动高耗能的糖异生必须依靠线粒体高效 β-氧化与氧化磷酸化供能。',
      },
      extra: {
        label: '肝脏血糖输出',
        direction: 'surge',
        badge: '游离葡萄糖释放 ↑↑↑',
        detail: 'FBPase-1 解除抑制 + PEPCK 转录上调 + G6Pase 脱磷酸，稳住脑与红细胞血糖供应。',
      },
    },
    mechanismLatex:
      '$$\\text{Glucagon} \\to \\text{cAMP-PKA} \\implies \\begin{cases} \\text{F-2,6-BP}\\downarrow \\Rightarrow \\text{PFK-1}\\downarrow,\\ \\text{FBPase-1}\\uparrow \\\\ \\text{L-PK 磷酸化失活} \\\\ \\beta\\text{-氧化}\\uparrow \\Rightarrow \\text{Acetyl-CoA}\\uparrow \\to \\text{PC}\\uparrow \\end{cases}$$',
    mechanismSteps: [
      '$\\text{Glucagon} \\to \\text{cAMP-PKA}$',
      '$\\text{F-2,6-BP}\\downarrow \\Rightarrow \\text{PFK-1}\\downarrow,\\ \\text{FBPase-1}\\uparrow$',
      '$\\text{L-PK 失活}$',
      '$\\beta\\text{-氧化供 }\\text{Acetyl-CoA} \\to \\text{PC}\\uparrow$',
    ],
    diagnosisMarkdown:
      '低血糖/饥饿时，胰高血糖素结合肝细胞 GPCR 升高 cAMP 并激活 PKA：（1）磷酸化 PFK-2/FBPase-2 降低 F-2,6-BP，关闭 PFK-1 并解放 FBPase-1；（2）磷酸化失活肝型丙酮酸激酶 L-PK，阻止 PEP 倒流回丙酮酸；（3）经 CREB 上调 PEPCK 基因表达并联动脂肪酸 β-氧化供能。',
    njuExamTrap:
      '必考跨通路陷阱：脂肪酸 β-氧化产生的乙酰-CoA 能为糖异生提供 ATP 并激活丙酮酸羧化酶，但「偶数碳脂肪酸本身不能净转化为葡萄糖」（因 PDH 不可逆且 TCA 净丢失 2 个 $\\text{CO}_2$）！',
    flashcardFront: '胰高血糖素如何通过 cAMP-PKA 级联协同抑制肝糖酵解并激活糖异生？',
    flashcardBack:
      '① PKA 磷酸化双功能酶使 FBPase-2 活跃 → F-2,6-BP 骤降 → PFK-1 失活、FBPase-1 激活；② PKA 磷酸化失活肝型 L-PK；③ 上调 PEPCK 表达；④ β-氧化产乙酰-CoA 激活丙酮酸羧化酶并供 6 NTP/Glc。',
    flashcardLatex:
      '2\\,\\text{Pyruvate} + 4\\,\\text{ATP} + 2\\,\\text{GTP} + 2\\,\\text{NADH} + 2\\,\\text{H}^+ + 4\\,\\text{H}_2\\text{O} \\to \\text{Glucose}',
    linkedNodeId: 'node-bio-3',
  },
];

export const ENZYME_QUIZ_SLOTS: EnzymeQuizSlot[] = [
  {
    id: 'slot-hk',
    nodeId: 'hk',
    pathwayLabel: '糖酵解第 1 步',
    prompt: '催化葡萄糖不可逆磷酸化为 G-6-P，需要 $\\text{Mg}^{2+}$ 协助，肌肉同工酶受产物 G-6-P 强烈反馈抑制的是？',
    coenzymeHint: '消耗 1 分子 ATP；与肝 GK 的 $K_m$ 差异是高频考点',
    correctOption: '己糖激酶 (HK)',
    options: ['己糖激酶 (HK)', '磷酸果糖激酶-1 (PFK-1)', '葡萄糖-6-磷酸酶 (G6Pase)', '磷酸己糖异构酶'],
    explanation:
      '己糖激酶（HK）催化糖酵解首步不可逆反应，产物 G-6-P 反馈抑制 HK；肝葡萄糖激酶（GK）$K_m$ 较高且不受 G-6-P 抑制，专司餐后降血糖。',
  },
  {
    id: 'slot-pfk1',
    nodeId: 'pfk1',
    pathwayLabel: '糖酵解核心开关',
    prompt: '糖酵解最关键的限速与承诺步骤酶：受 F-2,6-BP 与 AMP 强激活，受高浓度 ATP 与柠檬酸别构抑制的是？',
    coenzymeHint: '消耗第 2 分子 ATP，生成 1,6-二磷酸果糖',
    correctOption: '磷酸果糖激酶-1 (PFK-1)',
    options: ['磷酸果糖激酶-1 (PFK-1)', '果糖-1,6-二磷酸酶 (FBPase-1)', '丙酮酸激酶 (PK)', '醛缩酶'],
    explanation:
      'PFK-1 催化 $\\text{F-6-P} \\to \\text{F-1,6-BP}$，是整合细胞能荷（ATP/AMP）、TCA 充裕度（柠檬酸）与激素信号（F-2,6-BP）的中枢阀。',
  },
  {
    id: 'slot-pk',
    nodeId: 'pk',
    pathwayLabel: '糖酵解终末步',
    prompt: '催化高能中间物 PEP 不可逆生成丙酮酸并产 ATP，受 F-1,6-BP 前馈激活，肝型受 PKA 磷酸化失活的是？',
    coenzymeHint: '需 $\\text{Mg}^{2+}$ 与 $\\text{K}^+$；属于底物水平磷酸化',
    correctOption: '丙酮酸激酶 (PK)',
    options: ['丙酮酸激酶 (PK)', '丙酮酸羧化酶 (PC)', '磷酸甘油酸激酶 (PGK)', '乳酸脱氢酶 (LDH)'],
    explanation:
      '丙酮酸激酶（PK）催化糖酵解最后一步不可逆底物水平磷酸化；肝型 L-PK 在低血糖时被胰高血糖素-PKA 磷酸化抑制，阻止 PEP 空耗。',
  },
  {
    id: 'slot-g6pd',
    nodeId: 'g6pd',
    pathwayLabel: '磷酸戊糖途径 (PPP)',
    prompt: '决定磷酸戊糖途径氧化阶段速率、催化生成第 1 分子胞质 $\\text{NADPH}$，缺陷可导致红细胞溶血（蚕豆病）的限速酶是？',
    coenzymeHint: '辅酶为 $\\text{NADP}^+$，非 $\\text{NAD}^+$',
    correctOption: '6-磷酸葡萄糖脱氢酶 (G6PD)',
    options: ['6-磷酸葡萄糖脱氢酶 (G6PD)', '6-磷酸葡萄糖酸脱氢酶', '转酮醇酶 (需 TPP)', '己糖激酶 (HK)'],
    explanation:
      'G6PD 是 PPP 途径唯一限速酶，活性受胞质 $\\text{NADP}^+/\\text{NADPH}$ 比值精密调控，为还原性合成与谷胱甘肽抗氧化提供核心还原力。',
  },
  {
    id: 'slot-fbpase1',
    nodeId: 'fbpase1',
    pathwayLabel: '糖异生中段绕行',
    prompt: '糖异生中绕过 PFK-1 的关键限速酶，受 F-2,6-BP 与 AMP 强力抑制、受柠檬酸激活的是？',
    coenzymeHint: '水解 1 位磷酸酯键释放 $\\text{P}_i$，不生成 ATP',
    correctOption: '果糖-1,6-二磷酸酶 (FBPase-1)',
    options: ['果糖-1,6-二磷酸酶 (FBPase-1)', '葡萄糖-6-磷酸酶 (G6Pase)', '磷酸果糖激酶-2 (PFK-2)', 'PEPCK'],
    explanation:
      'FBPase-1 与 PFK-1 形成严格的互逆调控对：饱食高 F-2,6-BP 关闭 FBPase-1；饥饿低 F-2,6-BP 解除对 FBPase-1 的抑制，推动糖异生。',
  },
  {
    id: 'slot-pc-pepck',
    nodeId: 'pc_pepck',
    pathwayLabel: '糖异生起始绕行',
    prompt: '绕过丙酮酸激酶的两步关键酶系：第一步在线粒体需生物素且被乙酰-CoA 必需激活，第二步耗 GTP 脱羧磷酸化的是？',
    coenzymeHint: '辅酶组合：生物素 (Biotin) + ATP + GTP',
    correctOption: '丙酮酸羧化酶 (PC) / PEPCK',
    options: ['丙酮酸羧化酶 (PC) / PEPCK', '丙酮酸脱氢酶复合体 (PDH)', '苹果酸酶 / 柠檬酸裂解酶', '丙酮酸激酶 (PK)'],
    explanation:
      '丙酮酸羧化酶（PC，含生物素辅基）将丙酮酸羧化为草酰乙酸，随后 PEPCK 消耗 GTP 脱羧生成 PEP；乙酰-CoA 是 PC 的必需别构激活剂。',
  },
  {
    id: 'slot-g6pase',
    nodeId: 'g6pase',
    pathwayLabel: '糖异生终末释糖',
    prompt: '锚定于肝、肾内质网膜，催化 G-6-P 水解生成游离葡萄糖以维持血糖稳态（骨骼肌缺失该酶）的是？',
    coenzymeHint: '仅肝/肾表达；遗传缺陷致冯·吉尔克病（I 型糖原累积症）',
    correctOption: '葡萄糖-6-磷酸酶 (G6Pase)',
    options: ['葡萄糖-6-磷酸酶 (G6Pase)', '糖原磷酸化酶', '果糖-1,6-二磷酸酶 (FBPase-1)', '己糖激酶 (HK)'],
    explanation:
      'G6Pase 催化糖异生与肝糖原分解的共同最后一步；由于骨骼肌缺乏 G6Pase，肌糖原分解出的 G-6-P 仅供肌肉自身供能，不能补血糖。',
  },
  {
    id: 'slot-pdh',
    nodeId: 'pdh',
    pathwayLabel: '糖酵解 → TCA 桥梁',
    prompt: '由 E1/E2/E3 三酶组成，依赖 TPP、硫辛酸、CoA、FAD、$\\text{NAD}^+$ 五大辅酶，不可逆催化丙酮酸生成乙酰-CoA 的是？',
    coenzymeHint: '5 种辅酶对应维生素 $\\text{B}_1, \\text{B}_2, \\text{B}_3, \\text{B}_5$ 与硫辛酸',
    correctOption: '丙酮酸脱氢酶复合体 (PDH)',
    options: ['丙酮酸脱氢酶复合体 (PDH)', 'α-酮戊二酸脱氢酶复合体', '丙酮酸羧化酶 (PC)', '柠檬酸合酶 (CS)'],
    explanation:
      'PDH 复合体催化不可逆氧化脱羧，受产物乙酰-CoA/NADH 抑制，且受 PDH 激酶磷酸化失活（高 ATP/乙酰-CoA 促失活，胰岛素/$\\text{Ca}^{2+}$ 促去磷酸化激活）。',
  },
  {
    id: 'slot-cs',
    nodeId: 'cs',
    pathwayLabel: 'TCA 循环入口',
    prompt: '催化乙酰-CoA 与草酰乙酸不可逆缩合生成六碳三羧酸，依赖硫酯键水解提供巨大负自由能驱动的酶是？',
    coenzymeHint: 'TCA 第一步不可逆缩合，受 ATP/NADH/琥珀酰-CoA 抑制',
    correctOption: '柠檬酸合酶 (CS)',
    options: ['柠檬酸合酶 (CS)', '顺乌头酸酶', '异柠檬酸脱氢酶 (IDH)', 'ATP-柠檬酸裂解酶'],
    explanation:
      '柠檬酸合酶（CS）催化 OAA 与乙酰-CoA 缩合生成柠檬酸，先结合 OAA 发生诱导契合构象变化后再结合乙酰-CoA，防止乙酰-CoA 空水解。',
  },
  {
    id: 'slot-idh',
    nodeId: 'idh',
    pathwayLabel: 'TCA 核心限速步',
    prompt: '三羧酸循环最核心的限速酶，催化首次氧化脱羧产 $\\text{CO}_2$ 与 $\\text{NADH}$，受 ADP/$\\text{Ca}^{2+}$ 强激活的是？',
    coenzymeHint: '线粒体主型依赖 $\\text{NAD}^+$ 与 $\\text{Mn}^{2+}/\\text{Mg}^{2+}$',
    correctOption: '异柠檬酸脱氢酶 (IDH)',
    options: ['异柠檬酸脱氢酶 (IDH)', '苹果酸脱氢酶 (MDH)', '琥珀酸脱氢酶 (SDH)', '柠檬酸合酶 (CS)'],
    explanation:
      '异柠檬酸脱氢酶（IDH）是 TCA 节奏总控开关：高 ATP/NADH 抑制 IDH 会导致柠檬酸蓄积并经柠檬酸穿梭外排至胞质抑制 PFK-1。',
  },
  {
    id: 'slot-akgdh',
    nodeId: 'akgdh',
    pathwayLabel: 'TCA 第二次脱羧',
    prompt: '与 PDH 结构高度同源（同样需要 TPP、硫辛酸、CoA、FAD、$\\text{NAD}^+$ 五大辅酶），催化生成琥珀酰-CoA 的不可逆酶是？',
    coenzymeHint: '无共价磷酸化修饰，主要受琥珀酰-CoA、NADH 抑制和 $\\text{Ca}^{2+}$ 激活',
    correctOption: 'α-酮戊二酸脱氢酶复合体 (α-KGDH)',
    options: ['α-酮戊二酸脱氢酶复合体 (α-KGDH)', '丙酮酸脱氢酶复合体 (PDH)', '琥珀酰-CoA 合成酶', '异柠檬酸脱氢酶 (IDH)'],
    explanation:
      'α-KGDH 催化 TCA 第二次氧化脱羧并保留高能硫酯键（琥珀酰-CoA），随后一步底物水平磷酸化产出 GTP。',
  },
  {
    id: 'slot-cpt1',
    nodeId: 'cpt1',
    pathwayLabel: '脂肪酸 β-氧化门控',
    prompt: '位于线粒体外膜，决定长链脂酰-CoA 进入线粒体进行 $\\beta$-氧化速率，受丙二酰-CoA (Malonyl-CoA) 强烈抑制的限速酶是？',
    coenzymeHint: '肉碱穿梭系统限速门，协调脂肪合成与分解互逆',
    correctOption: '肉碱脂酰转移酶 I (CPT-I)',
    options: ['肉碱脂酰转移酶 I (CPT-I)', '乙酰-CoA 羧化酶 (ACC)', '脂酰-CoA 脱氢酶', 'HMG-CoA 还原酶'],
    explanation:
      'CPT-I 是长链脂肪酸进入线粒体 β-氧化的限速关口；当脂肪酸从头合成活跃时，中间产物丙二酰-CoA 升高并强力抑制 CPT-I，避免合成与氧化无效循环。',
  },
];

export const EXPERIMENTAL_DESIGN_SCENARIOS: ExperimentalDesignScenario[] = [
  {
    id: 'exp-chip-luc',
    title: '转录因子 TF-X 直接结合并激活靶基因 Y 启动子验证',
    category: 'molecular',
    difficulty: '压轴',
    background:
      '拟南芥干旱胁迫转录组（RNA-seq）显示，转录因子 TF-X 与抗逆靶基因 $Y$ 的 mRNA 水平显著正相关；在 tf-x 敲除突变体中，基因 $Y$ 表达量下降 80%。启动子序列分析发现基因 $Y$ 转录起始位点上游 $-420\\,\\text{bp}$ 与 $-185\\,\\text{bp}$ 处存在两个经典 G-box (CACGTG) 顺式元件。',
    targetQuestion:
      '请按南京大学生物学压轴实验设计规范，设计一套体内外互补的分子实验方案，严密证明「TF-X 在体内直接结合基因 $Y$ 启动子的 G-box 元件并正向激活其转录」（而非间接调控）。',
    recommendedTechniques: [
      'ChIP-seq / ChIP-qPCR',
      'EMSA (凝胶迁移滞后实验)',
      'Dual-Luciferase 双荧光素酶报告基因',
      'G-box 顺式元件定点突变 (mG-box)',
    ],
    modelAnswer: {
      hypothesis:
        '干旱胁迫下，转录因子 TF-X 通过直接识别并结合基因 $Y$ 启动子区特定 G-box (CACGTG) 顺式作用元件，招募转录机器从而直接正向激活靶基因 $Y$ 的转录表达。',
      controls:
        '① ChIP 对照：设置 Input（1% 染色质总输入作定量基准）、同型 IgG（或 tf-x 敲除体 + 抗 TF-X 抗体）作阴性对照，并同步扩增基因 $Y$ 无 G-box 的编码区/基因间区作为非特异性结合阴性位点；\n② EMSA 对照：设置未标记野生型冷探针竞争组（10×/100×）、G-box 突变冷探针竞争组，以及抗 TF-X 抗体超迁移（Supershift）组；\n③ 双荧光素酶对照：设置空载体（Empty Vector）效应子对照、G-box 突变型启动子（proY-mut::LUC）报告载体对照，并以海肾荧光素酶 35S::REN 作为转染效率内参。',
      techniques:
        '① 体内染色质结合（ChIP-seq / ChIP-qPCR）：甲醛交联固定蛋白-DNA 复合物，超声打断至 $200\\sim 500\\,\\text{bp}$，用特异性抗 TF-X（或融合标签抗 Flag/GFP）抗体免疫沉淀、解交联纯化 DNA，针对 $-420\\,\\text{bp}$ 和 $-185\\,\\text{bp}$ G-box 区域设计引物做 ChIP-qPCR（并以 ChIP-seq 确认全基因组富集峰）；\n② 体外直接结合（EMSA）：原核表达纯化重组 TF-X 蛋白，与生物素标记的含 G-box 野生探针孵育，非变性聚丙烯酰胺凝胶电泳验证不依赖第三蛋白的直接物理结合；\n③ 体内转录激活（Dual-Luciferase）：构建 35S::TF-X 效应载体与野生型 proY-WT::LUC / 突变型 proY-mut::LUC 报告载体，共转染拟南芥原生质体或烟草叶片，测定 $\\text{LUC}/\\text{REN}$ 相对荧光比值。',
      expectedResults:
        '① ChIP-qPCR：抗 TF-X 组在目标 G-box 位点的富集倍数（% Input 或 Fold Enrichment）显著高于 IgG 阴性对照与非结合区对照，且干旱处理后富集进一步增强；\n② EMSA：TF-X 与野生型探针形成明显滞后带（Shift），加过量野生冷探针后滞后带消失，加突变冷探针不能竞争消除，加特异性抗体出现更高迁移位置的 Supershift 条带；\n③ Dual-Luciferase：共表达 TF-X + proY-WT::LUC 组的 $\\text{LUC}/\\text{REN}$ 比值较空载对照组显著升高（如 3–6 倍），而突变掉关键 G-box 后的 TF-X + proY-mut::LUC 组激活效应基本丧失。',
      troubleshooting:
        '① 排除间接结合假阳性：ChIP 因甲醛交联半径大可能捕获经蛋白复合体桥接的间接结合，必须联合纯化蛋白 EMSA 证实直接结合；\n② 抗体特异性校验：若抗 TF-X 多抗交叉反应高，应改用内源启动子驱动的 proTF-X::TF-X-Flag 互补株配合抗 Flag 抗体并设野生型无标签株作 ChIP 阴性对照；\n③ 启动子双位点冗余排除：对两个 G-box 分别做单突变（m1、m2）与双突变（m1+m2），明确单个位点贡献及协同效应；所有实验需至少 3 次独立生物学重复并用 t 检验/ANOVA 验证显著性。',
    },
    scoringKeywords: [
      'ChIP',
      'Input',
      'IgG',
      'EMSA',
      '冷探针',
      '双荧光素酶',
      'LUC/REN',
      '定点突变',
      'G-box',
      '直接结合',
      '内参',
      '生物学重复',
    ],
  },
  {
    id: 'exp-coip-gst',
    title: '激酶 A 与底物蛋白 B 体内外直接互作及 Ser128 磷酸化鉴定',
    category: 'biochemistry',
    difficulty: '压轴',
    background:
      '质谱（IP-MS）提示丝氨酸/苏氨酸蛋白激酶 A 可能与核转运蛋白 B 相互作用，并催化蛋白 B 的 $\\text{Ser}^{128}$ 位点发生磷酸化修饰。但 IP-MS 无法区分直接结合还是复合体中介导的间接互作，也无法直接证实激酶催化因果性。',
    targetQuestion:
      '请设计一套结合 Co-IP、GST Pull-down、体外激酶实验与定点突变的生化方案，严密证明「激酶 A 与蛋白 B 体内外直接互作，且激酶 A 特异性磷酸化蛋白 B 的 $\\text{Ser}^{128}$ 位点」。',
    recommendedTechniques: [
      'Co-IP (双向免疫共沉淀)',
      'GST Pull-down (原核纯化蛋白)',
      '体外激酶实验 (In vitro Kinase Assay + Phos-tag)',
      '定点突变 (B-S128A / 激酶失活突变体 Kinase-Dead)',
    ],
    modelAnswer: {
      hypothesis:
        '蛋白激酶 A 在细胞内及体外均可与底物蛋白 B 发生不依赖第三蛋白的直接物理结合，并以自身激酶活性特异性催化蛋白 B 第 128 位丝氨酸（$\\text{Ser}^{128}$）磷酸化。',
      controls:
        '① Co-IP 对照：设置 Input 裂解液阳性输入对照、同型 IgG（或单转空标签载体）阴性对照，并执行正反双向 Co-IP（用 A 拉 B + 用 B 拉 A）；\n② GST Pull-down 对照：设置纯化 GST 空标签蛋白 + His-B 作为非特异性吸附阴性对照，考马斯亮蓝染色确认 GST 与 GST-A 上样量一致；\n③ 激酶实验对照：设置激酶活性缺失突变体（Kinase-Dead, A-KD）、底物磷酸化失活突变体（B-S128A）、无 ATP 阴性对照，以及 $\\lambda$-磷酸酶（$\\lambda$-PPase）去磷酸化验证组。',
      techniques:
        '① 体内互作（Co-IP）：在哺乳动物细胞中共转染 Flag-A 与 HA-B（或直接用内源抗体），温和裂解后分别用抗 Flag/抗 HA 磁珠免疫沉淀，洗脱后进行 SDS-PAGE 与 Western Blot 双向互检；\n② 体外直接互作（GST Pull-down）：大肠杆菌分别诱导纯化 GST-A、GST 空载与 His-B 重组蛋白，将纯化蛋白在缓冲液中孵育，谷胱甘肽琼脂糖珠下拉洗涤后，用抗 His 抗体 WB 检测 His-B 是否被特异性下拉；\n③ 特异性磷酸化验证（体外激酶实验 + Phos-tag / p-S128 抗体）：将纯化活性激酶 A（及 A-KD）分别与 His-B-WT 或点突变 His-B-S128A 在含 ATP（或 $[\\gamma\\text{-}^{32}\\text{P}]\\text{ATP}$ / ATP$\\gamma$S）的反应体系中 $30^\\circ\\text{C}$ 孵育 30 min，经 Phos-tag SDS-PAGE 迁移滞后或抗 p-Ser128 特异性抗体 WB 鉴定，并加 $\\lambda$-PPase 处理确证条带确为磷酸化信号。',
      expectedResults:
        '① Co-IP：抗 Flag 沉淀产物中可清晰检出 HA-B 条带，反向抗 HA 沉淀中亦检出 Flag-A，而 IgG 对照泳道无信号；\n② GST Pull-down：GST-A 泳道特异性拉下 His-B，而等量纯化 GST 空载泳道无 His-B 条带，证明二者存在直接物理结合；\n③ 激酶实验：仅 活性激酶 A + B-WT + ATP 泳道出现显著的 Phos-tag 上移磷酸化条带（或放射自显影/p-S128 强信号）；换成 A-KD、B-S128A 或经 $\\lambda$-PPase 处理后，磷酸化条带完全消失。',
      troubleshooting:
        '① 排除核酸桥接假阳性：若 A/B 为核酸结合蛋白，Co-IP 与 Pull-down 裂解液中须加入 Benzonase（全能核酸酶）或 RNase/DNase，排除由 DNA/RNA 间接串联造成的假互作；\n② 排除大肠杆菌包涵体错折叠：若 GST-A 不可溶，需低温（$16^\\circ\\text{C}$）低 IPTG 诱导或换用 MBP 标签/昆虫细胞杆状病毒系统以保留激酶活性；\n③ 裂解液严加磷酸酶抑制剂与蛋白酶抑制剂，且洗涤缓冲液盐浓度（如 $150\\sim 300\\,\\text{mM NaCl}$）需梯度优化防止弱结合丢失或高背景粘附。',
    },
    scoringKeywords: [
      'Co-IP',
      'IgG',
      'Input',
      'GST Pull-down',
      '直接互作',
      'S128A',
      '激酶失活',
      'Kinase-Dead',
      'Phos-tag',
      '磷酸酶',
      'Western Blot',
      '核酸酶',
    ],
  },
  {
    id: 'exp-crispr-rescue',
    title: '抑癌候选基因 Z 的 CRISPR-Cas9 敲除与功能回补因果验证',
    category: 'molecular',
    difficulty: '进阶',
    background:
      '临床队列分析显示基因 $Z$ 在肝癌样本中显著低表达且与不良预后相关。但临床相关性不能证明因果性，且单靠 CRISPR-Cas9 基因敲除容易受到 sgRNA 脱靶效应或单克隆细胞异质性干扰。',
    targetQuestion:
      '请设计严谨的「CRISPR-Cas9 基因敲除（KO）+ 同义突变功能回补（Rescue）」实验方案，确证基因 $Z$ 缺失是导致肿瘤细胞增殖与迁移增强的直接因果原因。',
    recommendedTechniques: [
      'CRISPR-Cas9 (双独立 sgRNA 移码敲除)',
      'Sanger 测序 + Western Blot 敲除鉴定',
      '同义突变抗 sgRNA 回补质粒 (Rescue)',
      'CCK-8 / 克隆形成 / Transwell 迁移表型测定',
    ],
    modelAnswer: {
      hypothesis:
        '基因 $Z$ 编码产物是肝癌细胞增殖与迁移的负向抑制因子：特异性敲除基因 $Z$ 将显著促进细胞增殖与迁移，而在敲除细胞中回补外源野生型基因 $Z$ 可逆转该促癌表型。',
      controls:
        '① 敲除阶段对照：设置非靶向随机序列对照组（sgNC / Empty Vector），并设计 「2 条靶向不同外显子的独立 sgRNA」（sgZ-1、sgZ-2）以交叉排除脱靶效应；\n② 回补阶段设置四组平行对比：WT + Vector（野生型基线）、Z-KO + Vector（敲除表型组）、Z-KO + Z-Rescue（功能回补验证组）、必要时加 Z-KO + Z-功能域突变体（机制特异性对照）；\n③ Western Blot 以 GAPDH / $\\beta$-Actin 作蛋白上样内参。',
      techniques:
        '① 敲除株构建与分子鉴定：针对基因 $Z$ 靠近 N 端的保守共享外显子设计 2 条高特异性 sgRNA，慢病毒转导或 RNP 电转入细胞，嘌呤霉素筛选并有限稀释挑取单克隆；提取基因组 PCR 扩增靶区做 Sanger 测序确认双等位基因移码突变（Indel），同时做 Western Blot 确认内源蛋白 Z 完全缺失；\n② 功能回补（Rescue）：构建编码区含「同义点突变（破坏 sgRNA 种子区或 PAM 位点 NGG，但氨基酸序列 100% 不变）」的 Flag-Z 过表达载体，慢病毒转入 Z-KO 细胞，WB 确认外源 Z 蛋白恢复至接近内源生理水平；\n③ 表型定量检测：四组细胞同步进行 CCK-8（0/24/48/72/96 h 生长曲线）、平板克隆形成（14 天结晶紫染色计数）与 Transwell 小室迁移实验（24 h 结晶紫染色随机 5 视野计数）。',
      expectedResults:
        '① 分子验证：两条独立 sgRNA 敲除株均在靶位点出现移码突变，WB 泳道中 Z 蛋白条带彻底消失；回补组重新出现预期分子量的 Flag-Z 条带；\n② 表型结果：与 WT + Vector 相比，Z-KO + Vector 组细胞 72–96 h $\\text{OD}_{450}$ 增殖率、克隆数及 Transwell 穿膜细胞数均显著升高（$p < 0.01$）；而在 Z-KO + Z-Rescue 组中，上述过度增殖与高迁移表型被显著逆转回接近野生型水平。',
      troubleshooting:
        '① 防范脱靶假阳性：坚持“两条独立 sgRNA 表型一致 + 同义突变回补可逆转”的黄金双保险准则；回补质粒若不做 PAM/种子区同义突变，会被细胞内残存的 Cas9/sgRNA 再次切毁；\n② 警惕过表达毒性伪影：控制回补表达量接近内源水平（可用弱启动子或 Dox 诱导滴定），避免超生理过表达造成非特异性细胞毒性伪装成“抑癌回补”；\n③ 避免单克隆遗传漂变：至少测试 2 个独立单克隆或对比多克隆 Pool 表型，确保结论可重复。',
    },
    scoringKeywords: [
      'CRISPR',
      'sgRNA',
      '脱靶',
      '移码',
      'Sanger',
      'Western Blot',
      '回补',
      'Rescue',
      '同义突变',
      'PAM',
      'CCK-8',
      'Transwell',
    ],
  },
  {
    id: 'exp-rnai-signal',
    title: 'EGF 经 MAPK/ERK 级联调控下游原癌基因信号通路归属解析',
    category: 'cell_biology',
    difficulty: '进阶',
    background:
      '无血清饥饿后的细胞经外源生长因子 EGF 刺激 15–30 min 后，核内立早基因 c-Fos 与 Myc mRNA 表达量飙升 10 倍。已知 EGFR 可同时激活 MAPK/ERK 与 PI3K/AKT 两条下游通路。',
    targetQuestion:
      '请结合 RNAi 基因敲低、特异性小分子激酶抑制剂、磷酸化 Western Blot 与 RT-qPCR，设计实验证明「EGF 诱导 c-Fos/Myc 上调主要依赖 MEK-ERK1/2 级联，而非 PI3K/AKT 旁路」。',
    recommendedTechniques: [
      'siRNA / shRNA 敲低 (siERK1/2 vs siAKT)',
      '小分子抑制剂 (MEK 抑制剂 U0126 / PI3K 抑制剂 LY294002)',
      'Western Blot (p-ERK1/2 与 Total ERK1/2 比值)',
      'RT-qPCR (2^-ΔΔCt 相对定量)',
    ],
    modelAnswer: {
      hypothesis:
        'EGF 结合膜受体 EGFR 后，通过激活 Ras → Raf → MEK → ERK1/2 磷酸化级联（而非 PI3K/AKT 旁路），驱动下游核内靶基因 c-Fos 与 Myc 的快速转录激活。',
      controls:
        '① 刺激基线对照：所有细胞先进行 12–16 h 无血清饥饿以压低基础磷酸化本底，设未加 EGF 组（PBS/Vehicle）作未刺激基线、单加 EGF 组作阳性激活对照；\n② 药理与遗传对照：小分子抑制剂设置等体积 DMSO 溶剂对照；RNAi 组设置无关阴性对照 siNC，并平行对比两条不同靶点 siRNA；\n③ 旁路阴性对照与内参：并行检测 PI3K 抑制剂（LY294002）或 siAKT 处理组以排除旁路主导；WB 同步检测总蛋白（Total ERK1/2、Total AKT）与管家蛋白 GAPDH，RT-qPCR 以 GAPDH/ACTB 作内参并设无逆转录（-RT）及无模板（NTC）对照。',
      techniques:
        '① 药理学阻断分流：饥饿细胞分别用 DMSO、MEK 特异性抑制剂（U0126 / Trametinib，预处理 30 min）或 PI3K 抑制剂（LY294002，预处理 30 min）处理，随后加入 EGF 刺激 15 min（测磷酸化）与 30–60 min（测转录）；\n② 遗传学 RNAi 敲低验证：分别转染 siNC、siERK1/2 或 siAKT 48 h，血清饥饿后予 EGF 刺激，弥补小分子抑制剂潜在多靶点脱靶短板；\n③ 通路激活与下游输出定量：提蛋白做 Western Blot 分别测定 p-ERK1/2 / Total ERK1/2 与 p-AKT(Ser473) / Total AKT 磷酸化激活比值；提总 RNA 逆转录后做 SYBR Green RT-qPCR，采用 $2^{-\\Delta\\Delta C_t}$ 法定量 c-Fos 与 Myc 表达变化。',
      expectedResults:
        '① 阳性激活：EGF + DMSO 组在 15 min 时 p-ERK1/2 与 p-AKT 均显著升高（总蛋白总量不变），30–60 min 时 c-Fos 与 Myc mRNA 升高约 8–12 倍；\n② MEK/ERK 阻断效应：U0126 或 siERK1/2 处理彻底消除 p-ERK1/2 信号（而 p-AKT 仍保留），同时 EGF 诱导的 c-Fos 与 Myc mRNA 上调被显著压制 75%–90%；\n③ PI3K/AKT 旁路排除：LY294002 或 siAKT 虽显著压低 p-AKT，但对 p-ERK1/2 及 c-Fos/Myc 的即时转录上调影响微弱（或显著小于 ERK 阻断组）。',
      troubleshooting:
        '① 磷酸化与总蛋白双检测纪律：只测 p-ERK 不测 Total ERK 无法区分是“磷酸化修饰改变”还是“蛋白表达量改变”，必须展示 p-蛋白 / 总蛋白 比值；\n② 抑制剂脱靶与剂量毒性：药理抑制剂须在有效低浓度短时预处理（30 min），并与遗传学 siRNA 敲低相互印证；\n③ 时间动力学捕获：ERK 磷酸化常在 5–15 min 达峰而 60 min 回落，下游 mRNA 滞后至 30–60 min 达峰，需分设时间点取样防止漏检峰值。',
    },
    scoringKeywords: [
      '血清饥饿',
      'DMSO',
      'siRNA',
      'U0126',
      'p-ERK',
      '总蛋白',
      'PI3K',
      'AKT',
      'Western Blot',
      'RT-qPCR',
      '内参',
      '脱靶',
    ],
  },
  {
    id: 'exp-gfp-bfa',
    title: '分泌蛋白 Sec-X 经 ER-高尔基体经典分泌路径追踪（GFP + BFA）',
    category: 'cell_biology',
    difficulty: '压轴',
    background:
      '生物信息学预测未知蛋白 Sec-X 的 N 端 1–22 位氨基酸为典型疏水信号肽（Signal Peptide），推测其通过经典分泌途径（$\\text{ER} \\to \\text{Golgi} \\to \\text{分泌囊泡} \\to \\text{胞外}$）分泌，但亦存在经非经典途径分泌或因细胞裂解被动泄漏的可能。',
    targetQuestion:
      '请综合运用 GFP 融合定位、细胞器标志物免疫荧光共定位、Brefeldin A (BFA) 药理阻断与信号肽缺失突变体，严密证明「Sec-X 依赖 N 端信号肽并经内质网-高尔基体经典途径主动分泌至胞外」。',
    recommendedTechniques: [
      'C端融合标签 Sec-X-GFP (严禁N端融合)',
      '共聚焦免疫荧光 (Calnexin ER / GM130 Golgi 共定位)',
      'Brefeldin A (BFA) 阻断经典分泌',
      '信号肽缺失突变 (ΔSP-Sec-X) + 培养上清 WB & LDH 细胞完整性对照',
    ],
    modelAnswer: {
      hypothesis:
        'Sec-X 借助其 N 端 1–22 aa 疏水信号肽被信号识别颗粒（SRP）引导共翻译转运入内质网腔，继而经 COP-II 囊泡运往高尔基体加工并沿经典分泌途径主动分泌至胞外。',
      controls:
        '① 融合方向与突变对照：将 GFP 融合于 「C 端」（Sec-X-GFP，切忌接在 N 端遮蔽信号肽！），同时构建缺失前 22 aa 信号肽的突变体 ΔSP-Sec-X-GFP 及空载 GFP 对照；\n② 药理阻断对照：Brefeldin A（BFA，抑制 ARF1-GEF 促使高尔基体逆向塌陷回内质网）处理组设置等体积甲醇/DMSO 溶剂对照，并用已知经典分泌蛋白（如白蛋白或分泌型荧光素酶）作阳性对照；\n③ 细胞完整性阴性对照：收集培养上清做 WB 检测 Sec-X 时，「必须同步检测胞质管家蛋白 GAPDH / $\\beta$-Tubulin（及上清 LDH 活性）」，严密排除细胞死亡裂解造成的假分泌。',
      techniques:
        '① 亚细胞共定位（共聚焦免疫荧光 IF）：将 Sec-X-GFP 与 ΔSP-Sec-X-GFP 转染细胞，固定通透后分别用内质网标记抗体（抗 Calnexin 或 PDI，红色荧光）及高尔基体标记抗体（抗 GM130，红色荧光）染色，激光共聚焦显微镜拍照并计算 Pearson 共定位系数；\n② 经典路径药理阻断（BFA 处理 + 上清/裂解液分离 WB）：转染细胞换无血清培养基，分别加 DMSO 或 BFA（$5\\,\\mu\\text{g/mL}$）处理 4–6 h，分别收集细胞沉淀（Lysate）与离心过滤后的培养上清（Medium，经 TCA 丙酮沉淀或超滤管浓缩），用抗 GFP/抗 Sec-X 抗体与抗 GAPDH 抗体做 Western Blot；\n③ 脉冲追踪补充（可选加分项）：结合环己酰亚胺（CHX）阻断新合成蛋白，动态追踪 0/15/30/60 min 时 Sec-X-GFP 依次由 ER 向高尔基体及细胞膜外排的时间进程。',
      expectedResults:
        '① 免疫荧光共定位：野生型 Sec-X-GFP 呈典型核周网状及核旁致密斑点分布，与 ER 标志物 Calnexin 及高尔基体标志物 GM130 高度重合（黄色叠加信号，Pearson $r > 0.7$）；而 ΔSP-Sec-X-GFP 失去囊泡/高尔基体定位，均匀弥散分布于整个胞质和细胞核；\n② 分泌与 BFA 阻断 WB：DMSO 组上清中检出强 Sec-X-GFP 条带且 GAPDH 为阴性（确认细胞完整无裂解）；经 「BFA 处理后，上清中 Sec-X-GFP 条带彻底消失、同时细胞裂解液中 Sec-X-GFP 显著滞留堆积」，且免疫荧光显示 Sec-X-GFP 与高尔基体标志物均弥散塌陷回 ER；ΔSP-Sec-X-GFP 组上清亦完全检不出分泌条带。',
      troubleshooting:
        '① 致命标签失误避坑：N 端融合 GFP-Sec-X 会物理遮蔽 N 端信号肽导致 SRP 无法识别而滞留胞质，必须采用 C 端融合 Sec-X-GFP；\n② 排除死亡泄漏假阳性：高浓度 BFA 长时间处理（>12 h）可诱发内质网应激凋亡导致胞内蛋白泄漏入上清，需严格控制在 4–6 h 并必测上清 GAPDH 与 LDH；\n③ 糖基化佐证（进阶）：若 Sec-X 含 N-糖基化位点，可加 Endo H / PNGase F 酶切验证其经过高尔基体糖基化成熟修饰。',
    },
    scoringKeywords: [
      '信号肽',
      'C端',
      'Calnexin',
      'GM130',
      '免疫荧光',
      '共定位',
      'Brefeldin A',
      'BFA',
      '培养上清',
      'GAPDH',
      '细胞裂解',
      '缺失突变',
    ],
  },
  {
    id: 'exp-y2h-bifc',
    title: '开花调控蛋白 F1-F2 异源二聚体结构域定位与活体亚细胞互作（Y2H + BiFC）',
    category: 'molecular',
    difficulty: '进阶',
    background:
      '拟南芥开花调控蛋白 F1 在胞质和细胞核均有分布，疑似与伴侣蛋白 F2 结合形成异源二聚体后在细胞核内行使其功能。需同时确定介导二者结合的关键结构域，并在活细胞中直观证实互作发生的真实亚细胞定位。',
    targetQuestion:
      '请设计「酵母双杂交（Y2H 截短定位）+ 植物/哺乳动物活细胞双分子荧光互补（BiFC）」联用实验方案，并严密排除 Y2H 诱饵自激活与 BiFC 过表达自发重组假阳性。',
    recommendedTechniques: [
      '酵母双杂交 Y2H (BD-Bait / AD-Prey + 梯度稀释点板)',
      '截短缺失突变体结构域作图 (Deletion Mapping)',
      '双分子荧光互补 BiFC (nYFP / cYFP 活体成像)',
      '核定位标记 (NLS-mCherry / DAPI) + 互作位点点突变阴性对照',
    ],
    modelAnswer: {
      hypothesis:
        '蛋白 F1 通过特定功能结构域直接结合伴侣蛋白 F2，二者在活细胞的细胞核内特异性组装为异源二聚体。',
      controls:
        '① Y2H 对照：设置阳性对照（如 BD-p53 + AD-T）、双阴性对照（BD-F1 + AD空载 检验诱饵自激活、BD空载 + AD-F2 检验猎物非特异激活，以及 BD-Lam + AD-T），并在二缺板（SD/-Leu/-Trp）验证共转化效率一致；\n② BiFC 对照（关键！）：严禁仅以 F1-nYFP + 空cYFP 作唯一阴性对照，必须增加「非互作同源对照蛋白或破坏互作界面的点突变/结构域缺失体（如 F1-ΔDomain-nYFP + F2-cYFP）」，同时 WB 确认所有融合蛋白在细胞中表达量相当；并共转 NLS-mCherry（或 DAPI 染色）作细胞核空间参照。',
      techniques:
        '① 酵母双杂交与结构域作图（Y2H）：将 F1 全长及其 N 端/中段/C 端系列截短片段分别克隆至 pGBKT7（GAL4-BD 诱饵载体），F2 克隆至 pGADT7（GAL4-AD 猎物载体）；共转化酵母菌株 AH109/Y2HGold，先在 SD/-Leu/-Trp 筛选阳性转化子，随后按 $10^0, 10^{-1}, 10^{-2}, 10^{-3}$ 梯度稀释点板至严苛四缺筛选板 SD/-Leu/-Trp/-His/-Ade（含 X-$\\alpha$-Gal 及适量 3-AT 抑本底），通过菌落生长与显蓝锁定必需互作结构域；\n② 活细胞原位互作定位（BiFC）：构建 F1-nYFP（YFP N 端 1–155 aa）与 F2-cYFP（YFP C 端 156–238 aa）及其互作界面缺失对照载体，连同 NLS-mCherry 共同农杆菌瞬时侵染本氏烟草表皮细胞（或共转染哺乳动物细胞），48 h 后激光共聚焦显微镜观察重构 YFP 绿色荧光及其与红色核标志物的空间重合度。',
      expectedResults:
        '① Y2H 结果：所有共转组在二缺板 SD/-Leu/-Trp 均正常生长；在四缺显色板 SD/-Leu/-Trp/-His/-Ade/X-α-Gal 上，仅全长 BD-F1 + AD-F2 及保留关键互作结构域的截短体组长出蓝色菌落，而阴性对照及缺失该结构域的截短体组完全不生长；\n② BiFC 结果：共表达 F1-nYFP + F2-cYFP 时在活细胞内产生强烈 YFP 重构荧光，且该荧光与 NLS-mCherry 核信号高度重合（确认互作发生于细胞核内）；而表达量相当的 F1-ΔDomain-nYFP + F2-cYFP 阴性对照组几乎无 YFP 荧光。',
      troubleshooting:
        '① 处理 Y2H 诱饵自激活：若 BD-F1 + AD空载 在三缺/四缺板自行生长，说明 F1 含转录激活域，应在培养基中添加梯度浓度 3-AT（抑制 HIS3 渗漏表达）、截除 F1 自激活区，或互换载体位置（将 F2 作 BD 诱饵、F1 作 AD 猎物）；\n② 排除 BiFC 假阳性陷阱：由于 nYFP 与 cYFP 高浓度过表达时会发生不可逆自发组装，必须用弱启动子/等量表达 WB 质控，并严格使用“互作界面突变阴性对照”且对多个独立视野做荧光强度定量统计；\n③ 空间位阻优化：若 F1-nYFP + F2-cYFP 为阴性，需测试 4 种 N/C 端融合拓扑组合以防标签空间位阻阻碍荧光团互补。',
    },
    scoringKeywords: [
      '酵母双杂交',
      'Y2H',
      '自激活',
      '3-AT',
      '四缺',
      '截短',
      '结构域',
      'BiFC',
      'nYFP',
      'cYFP',
      '核定位',
      '点突变',
    ],
  },
];
