// ============================================================================
// 青禾学律 · QingHe StudyOS — v3.0.0 3D Spatial Math/Bio Labs & Mechanism Media
// Pure botanical scientific metadata (KaTeX Rules A & B strictly enforced)
// ============================================================================

import type { Bio3dModelId, Math3dSceneId } from '../types';

/**
 * Safely resolves a public asset URL under Vite (`import.meta.env.BASE_URL`)
 * while remaining resilient in Node-based verification scripts (`esbuild`).
 */
export function resolvePublicAssetUrl(relativePath: string): string {
  const cleanRel = relativePath.replace(/^\/+/, '');
  let base = './';
  try {
    const envBase = import.meta.env.BASE_URL;
    if (typeof envBase === 'string' && envBase.length > 0) {
      base = envBase.endsWith('/') ? envBase : `${envBase}/`;
    }
  } catch {
    base = './';
  }
  return `${base}${cleanRel}`;
}

// ============================================================================
// 1. Math II 3D Spatial Lab Scenes
// ============================================================================

export interface Math3dParamBound {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
}

export interface Math3dSceneMeta {
  id: Math3dSceneId;
  nodeId: string;
  courseId: string;
  title: string;
  subtitle: string;
  chapterBadge: string;
  /** Pure raw LaTeX (Rule B: NO outer $ or $$) */
  formulaLatex: string;
  /** Mixed prose with inline $...$ (Rule A) */
  summary: string;
  /** Exam pitfalls in Math II (Rule A) */
  examPitfalls: string[];
  /** Key analytical takeaway shown in 2D power-saving fallback (Rule A) */
  fallbackSummary: string;
  params: Math3dParamBound[];
  defaultCamera: [number, number, number];
  defaultTarget: [number, number, number];
}

export const MATH_3D_SCENES: Math3dSceneMeta[] = [
  {
    id: 'saddle_extrema',
    nodeId: 'node-m2-7',
    courseId: 'course-math2',
    title: '二元函数极值与马鞍面',
    subtitle: '驻点判定 · 截线弯曲 · Hessian 判别式',
    chapterBadge: '高数第七讲 · 多元微分',
    formulaLatex: 'z = a x^2 + b y^2,\\quad \\Delta = A C - B^2 = f_{xx}f_{yy} - f_{xy}^2',
    summary:
      '通过实时调节曲率参数 $a, b$ 与截平面 $y = y_0$，直观理解为何驻点 $(0,0)$ 在 $AC - B^2 > 0$ 时取得极值，而在 $AC - B^2 < 0$ 时形成沿两方向凹凸相反的马鞍点。',
    examPitfalls: [
      '驻点（$f_x = 0, f_y = 0$）只是可微函数取极值的必要条件，马鞍面 $z = x^2 - y^2$ 在原点满足一阶偏导为零但无极值。',
      '当 $AC - B^2 = 0$ 时二阶判别法失效，必须回归极值定义，沿不同路径（如 $y = kx$ 或 $y = x^2$）检验 $f(x,y) - f(0,0)$ 是否定号。',
      '闭区域上的最值既要比较内部驻点，也绝不能遗漏边界条件极值（拉格朗日乘数法或参数化降维）。',
    ],
    fallbackSummary:
      '对于二阶连续可微函数 $z = f(x,y)$，在驻点 $(x_0, y_0)$ 处记 $A = f_{xx}, B = f_{xy}, C = f_{yy}$：若 $AC - B^2 > 0$ 且 $A > 0$ 为极小值，$A < 0$ 为极大值；若 $AC - B^2 < 0$ 为非极值（马鞍点）；若 $AC - B^2 = 0$ 需用定义另判。',
    params: [
      { key: 'a', label: '系数 a', min: -2.0, max: 2.0, step: 0.1, defaultValue: 1.0 },
      { key: 'b', label: '系数 b', min: -2.0, max: 2.0, step: 0.1, defaultValue: -1.0 },
      { key: 'y0', label: '截平面 y₀', min: -1.5, max: 1.5, step: 0.1, defaultValue: 0.0 },
    ],
    defaultCamera: [4.2, 3.1, 4.4],
    defaultTarget: [0, 0.1, 0],
  },
  {
    id: 'polar_integral',
    nodeId: 'node-m2-8',
    courseId: 'course-math2',
    title: '极坐标二重积分与面积微元',
    subtitle: '扇环微元 $d\\sigma = r\\,dr\\,d\\theta$ · 雅可比因子可视化',
    chapterBadge: '高数第八讲 · 二重积分',
    formulaLatex:
      '\\iint_D f(r,\\theta)\\,r\\,dr\\,d\\theta = \\int_0^{\\theta_{\\max}} d\\theta \\int_0^{r_{\\max}} \\left(1 + \\frac{1}{2}r^2\\right) r\\,dr',
    summary:
      '以曲面 $f(r,\\theta) = 1 + \\frac{1}{2}r^2$ 为顶面，动态扫掠极角上限 $\\theta_{\\max}$ 与极径上限 $r_{\\max}$，并用高亮翡翠柱体呈现面积微元 $d\\sigma = r\\,dr\\,d\\theta$ 的几何成因。',
    examPitfalls: [
      '极坐标换元最致命失分点是漏乘雅可比行列式因子 $r$，导致 $dx\\,dy$ 被误写为 $dr\\,d\\theta$。',
      '当圆心不在原点（如 $x^2 + y^2 \\le 2ax$）时，极径上限为 $r = 2a\\cos\\theta$ 而非常数，且极角范围收缩至 $[-\\frac{\\pi}{2}, \\frac{\\pi}{2}]$。',
      '遇到 $x^2 + y^2$ 或环形、扇形积分域时优先转极坐标，先画草图定 $\\theta$ 射线再找穿入穿出极径。',
    ],
    fallbackSummary:
      '在扇形区域 $D = \\{(r,\\theta) \\mid 0 \\le r \\le r_{\\max},\\; 0 \\le \\theta \\le \\theta_{\\max}\\}$ 上，由于外弧长为 $r\\,d\\theta$，微元面积 $d\\sigma = r\\,dr\\,d\\theta$；对于 $f(r,\\theta) = 1 + \\frac{1}{2}r^2$，精确体积为 $V = \\theta_{\\max}\\left(\\frac{r_{\\max}^2}{2} + \\frac{r_{\\max}^4}{8}\\right)$。',
    params: [
      {
        key: 'thetaMax',
        label: '极角上限 θ_max',
        min: Math.PI / 6,
        max: Math.PI * 2,
        step: Math.PI / 24,
        defaultValue: (Math.PI * 3) / 2,
        unit: 'rad',
      },
      {
        key: 'rMax',
        label: '极径上限 r_max',
        min: 0.5,
        max: 2.0,
        step: 0.05,
        defaultValue: 1.5,
      },
    ],
    defaultCamera: [4.3, 3.6, 4.3],
    defaultTarget: [0, 0.55, 0],
  },
  {
    id: 'solid_revolution',
    nodeId: 'node-m2-5',
    courseId: 'course-math2',
    title: '旋转体体积：圆盘法与柱壳法',
    subtitle: '剖面动画 · 黎曼微元逼近 · 双法对比',
    chapterBadge: '高数第五/九讲 · 几何应用',
    formulaLatex:
      'V_{\\text{Disk}} = \\pi \\int_0^2 [f(x)]^2\\,dx,\\quad V_{\\text{Shell}} = 2\\pi \\int_0^2 x\\,f(x)\\,dx',
    summary:
      '以数二经典抛物拱 $f(x) = 2x - x^2\\;(x \\in [0, 2])$ 为母线，自由切换绕 $x$ 轴旋转的圆盘法与绕 $y$ 轴旋转的柱壳法，调节切片数 $N$ 与剖切角 $\\phi$ 观察黎曼和如何收敛到精确积分值。',
    examPitfalls: [
      '绕 $y$ 轴旋转若强行用圆盘法往往需要反解 $x = g(y)$ 并拆段，改用柱壳法 $dV = 2\\pi x f(x)\\,dx$ 可一步出解。',
      '若旋转轴平移为 $x = a$（非 $y$ 轴），柱壳半径必须改为 $|x - a|$，切勿惯性套用 $2\\pi x f(x)\\,dx$。',
      '曲线在 $[a,b]$ 上与 $x$ 轴围成区域若由上下两条曲线 $y_2(x) \\ge y_1(x) \\ge 0$ 界定，绕 $x$ 轴体积为 $\\pi \\int_a^b (y_2^2 - y_1^2)\\,dx$，不是 $\\pi \\int_a^b (y_2 - y_1)^2\\,dx$。',
    ],
    fallbackSummary:
      '母线 $f(x) = 2x - x^2$ 在 $[0,2]$ 上：绕 $x$ 轴（圆盘法）精确体积 $V_{\\text{Disk}} = \\pi \\int_0^2 (2x - x^2)^2\\,dx = \\frac{16\\pi}{15} \\approx 3.3510$；绕 $y$ 轴（柱壳法）精确体积 $V_{\\text{Shell}} = 2\\pi \\int_0^2 x(2x - x^2)\\,dx = \\frac{8\\pi}{3} \\approx 8.3776$。',
    params: [
      { key: 'slices', label: '微元切片数 N', min: 4, max: 24, step: 1, defaultValue: 12 },
      {
        key: 'sweepDeg',
        label: '旋转剖切角 φ',
        min: 30,
        max: 360,
        step: 5,
        defaultValue: 265,
        unit: '°',
      },
    ],
    defaultCamera: [4.5, 3.0, 4.6],
    defaultTarget: [0.3, 0.35, 0],
  },
];

export const MATH_3D_SCENE_BY_ID: Record<Math3dSceneId, Math3dSceneMeta> = {
  saddle_extrema: MATH_3D_SCENES[0],
  polar_integral: MATH_3D_SCENES[1],
  solid_revolution: MATH_3D_SCENES[2],
};

// ============================================================================
// 2. NJU Biology 3D Molecule & Organelle Anatomy Models
// ============================================================================

export interface Bio3dHotspot {
  id: string;
  /** Case-insensitive substring matched against GLB & procedural sub-mesh names */
  meshKeyword: string;
  label: string;
  /** High-frequency NJU Biology exam note (KaTeX Rule A) */
  examNote: string;
  /** FSRS flashcard front (Rule A) */
  flashcardFront: string;
  /** FSRS flashcard back (Rule A) */
  flashcardBack: string;
  /** Optional raw LaTeX formula for FSRS card (Rule B: NO outer $ or $$) */
  flashcardLatex?: string;
}

export type Bio3dLabModelId =
  | Bio3dModelId
  | 'ribosome_80s'
  | 'gpcr_complex'
  | 'nucleosome';

export interface Bio3dModelMeta {
  id: Bio3dLabModelId;
  nodeId: string;
  courseId: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  examWeight: string;
  modelUrl: string;
  summary: string;
  defaultCamera: [number, number, number];
  defaultTarget: [number, number, number];
  hotspots: Bio3dHotspot[];
}

export const BIO_3D_MODELS: Bio3dModelMeta[] = [
  {
    id: 'dna_helix',
    nodeId: 'node-bio-6',
    courseId: 'course-nju-bio',
    title: 'B-DNA 双螺旋结构',
    shortTitle: 'DNA 双螺旋',
    subtitle: '反向平行骨架 · 大小沟识别 · $T_m$ 稳定性',
    examWeight: '南大高频 · 分子与生化',
    modelUrl: resolvePublicAssetUrl('assets/3d/dna_helix.glb'),
    summary:
      '展示生理条件下典型右手 B-DNA 双螺旋的磷酸-脱氧核糖骨架、碱基堆积与不对称大沟/小沟构象，支持爆炸拆解查看碱基配对平面。',
    defaultCamera: [3.8, 2.2, 4.2],
    defaultTarget: [0, 0, 0],
    hotspots: [
      {
        id: 'dna-backbone',
        meshKeyword: 'Backbone',
        label: '磷酸-脱氧核糖骨架',
        examNote:
          '两条多核苷酸链呈 $5\' \\to 3\'$ 与 $3\' \\to 5\'$ 反向平行排列，磷酸二酯键位于螺旋外侧并带负电荷，在生理 pH 下由 $\\text{Mg}^{2+}$ 与组蛋白正电荷中和。',
        flashcardFront: 'B-DNA 两条链的方向关系及外侧骨架稳定因素是什么？',
        flashcardBack:
          '呈 $5\' \\to 3\'$ 与 $3\' \\to 5\'$ 反向平行；外侧亲水磷酸-脱氧核糖骨架带负电，需阳离子（如 $\\text{Mg}^{2+}$）与多胺/组蛋白中和静电排斥。',
      },
      {
        id: 'dna-major-groove',
        meshKeyword: 'MajorGroove',
        label: '大沟（Major Groove）',
        examNote:
          '大沟宽约 $2.2\\,\\text{nm}$，暴露出四类独特的氢键供体/受体与甲基化学指纹，是转录因子（如螺旋-转角-螺旋、锌指蛋白）实现序列特异性识别的主要结合面。',
        flashcardFront: '为什么转录因子优先结合 B-DNA 的大沟而非小沟？',
        flashcardBack:
          '大沟更宽（约 $2.2\\,\\text{nm}$）且每种碱基对方向（$A-T, T-A, G-C, C-G$）均呈现唯一氢键供体/受体编码模式，利于氨基酸侧链精确读取序列。',
      },
      {
        id: 'dna-basepairs-gc',
        meshKeyword: 'BasePairs_GC',
        label: '$G \\equiv C$ 碱基对与热稳定性',
        examNote:
          '$G \\equiv C$ 间形成 3 条氢键而 $A = T$ 仅 2 条，且垂直方向的碱基堆积力（范德华力与疏水作用）与 $G+C$ 含量共同推高 DNA 解链温度 $T_m$。',
        flashcardFront: '维持 DNA 双螺旋稳定的主要作用力及 $G+C$ 含量与 $T_m$ 的关系？',
        flashcardBack:
          '横向依赖碱基互补氢键，纵向（最主要贡献）依赖碱基堆积力；$G+C$ 比例越高、离子强度越高，解链温度 $T_m$ 越高。',
        flashcardLatex: 'T_m \\uparrow \\iff (G+C)\\% \\uparrow,\\quad \\Delta G_{\\text{stacking}} < 0',
      },
      {
        id: 'dna-minor-groove',
        meshKeyword: 'MinorGroove',
        label: '小沟（Minor Groove）',
        examNote:
          '小沟较窄（约 $1.2\\,\\text{nm}$），序列区分度低；典型 B-DNA 每圈含 $10.5\\,\\text{bp}$、螺距 $3.4\\,\\text{nm}$、相邻碱基平面间距 $0.34\\,\\text{nm}$。TBP 可特异性结合 TATA 盒小沟并诱导 DNA 弯曲约 $80^\\circ$。',
        flashcardFront: '标准 B-DNA 的三个经典几何参数（bp/圈、螺距、碱基间距）及 TBP 结合沟槽？',
        flashcardBack:
          '生理 B-DNA 约 $10.5\\,\\text{bp}$/圈，螺距 $3.4\\,\\text{nm}$，碱基上升高度 $0.34\\,\\text{nm}$；TATA 结合蛋白（TBP）结合于小沟并使 DNA 剧烈弯曲。',
      },
    ],
  },
  {
    id: 'atp_synthase',
    nodeId: 'node-bio-4',
    courseId: 'course-nju-bio',
    title: '$F_0F_1$-ATP 合酶旋转马达',
    shortTitle: '$F_0F_1$-ATP 合酶',
    subtitle: '质子转子 $c$-环 · $\\gamma$ 轴 · Boyer 结合变构机制',
    examWeight: '南大压轴 · 生物氧化',
    modelUrl: resolvePublicAssetUrl('assets/3d/atp_synthase.glb'),
    summary:
      '解构嵌入线粒体内膜的分子级纳米马达：膜间腔 $H^+$ 经 $F_0$ 质子通道驱动 $c$-环与 $\\gamma$ 轴旋转，在 $F_1$ 的 $\\alpha_3\\beta_3$ 头部驱动 $L \\to T \\to O$ 构象循环合成 ATP。',
    defaultCamera: [3.8, 2.4, 4.1],
    defaultTarget: [0, 0.2, 0],
    hotspots: [
      {
        id: 'atp-f0-rotor',
        meshKeyword: 'F0_cRing',
        label: '$F_0$ 跨膜 $c$-环转子',
        examNote:
          '疏水跨膜复合体 $F_0$ 构成质子通道，寡霉素（Oligomycin）与 DCCD 可特异性阻断 $F_0$ 质子回流，导致跨膜 $\\Delta p$ 累积、呼吸链电子传递受阻、耗氧量与 ATP 合成同步骤降。',
        flashcardFront: '寡霉素（Oligomycin）抑制氧化磷酸化的作用靶点及对耗氧量的影响？',
        flashcardBack:
          '特异性结合并阻断 $F_0$ 质子通道；质子梯度无法释放产生背压，使电子传递与耗氧量同步下降（加入解偶联剂 2,4-DNP 后可恢复耗氧但不产 ATP）。',
      },
      {
        id: 'atp-gamma-stalk',
        meshKeyword: 'Gamma_CentralStalk',
        label: '$\\gamma$ 不对称中心转轴',
        examNote:
          '$\\gamma$ 亚基与 $c$-环刚性偶联，每旋转 $120^\\circ$ 推动三个 $\\beta$ 催化位点同步切换一次构象；完整旋转 $360^\\circ$ 释放 $3\\,\\text{ATP}$。',
        flashcardFront: '$F_0F_1$-ATP 合酶中 $\\gamma$ 亚基旋转 $360^\\circ$ 产生多少分子 ATP？',
        flashcardBack:
          '共产生 $3$ 分子 ATP（每转 $120^\\circ$ 驱动一个 $\\beta$ 亚基从紧态 $T$ 转为开态 $O$ 并释放 1 分子 ATP）。',
        flashcardLatex: '360^\\circ \\text{ rotation} \\implies 3\\,\\text{ATP}\\;(120^\\circ / \\text{ATP})',
      },
      {
        id: 'atp-f1-beta',
        meshKeyword: 'F1_Beta',
        label: '$F_1$ $\\beta$ 催化亚基（L/T/O 三态）',
        examNote:
          'Boyer 结合变构机制核心考点：质子动力势的能量并非直接用于形成磷酸酐键，而是用于打破紧态（$T$）对已合成 ATP 的高亲和力结合，促使其转为开态（$O$）释放 ATP。',
        flashcardFront: 'Boyer 结合变构机制中，质子动力势的能量最核心消耗在哪一步？',
        flashcardBack:
          '核心消耗在诱导 $\\beta$ 亚基构象变化（$T \\to O$），促使紧结合的 ATP 从催化位点释放；在紧态 $T$ 位点中 $\\text{ADP} + P_i \\rightleftharpoons \\text{ATP}$ 接近热力学平衡。',
      },
      {
        id: 'atp-stator',
        meshKeyword: 'Stator_Arm',
        label: '外周定子臂（$b_2\\delta$）',
        examNote:
          '外周定子将 $a$ 亚基与 $\\alpha_3\\beta_3$ 六聚体锚定，防止 $F_1$ 头部随 $\\gamma$ 轴空转，从而确保质子化学渗透势高效转化为催化构象功。',
        flashcardFront: '$F_0F_1$-ATP 合酶中外周定子臂（$b_2\\delta$）的生理功能是什么？',
        flashcardBack:
          '固定 $\\alpha_3\\beta_3$ 催化头部与膜内 $a$ 亚基，抵抗 $\\gamma$ 转轴转矩，防止头部随之共转而丧失机械-化学偶联效率。',
      },
    ],
  },
  {
    id: 'mitochondria_etc',
    nodeId: 'node-bio-4',
    courseId: 'course-nju-bio',
    title: '线粒体呼吸链剖面',
    shortTitle: '线粒体呼吸链',
    subtitle: '双层膜嵴 · 复合物 I–IV 质子泵 · 经典抑制剂位点',
    examWeight: '南大必考 · 呼吸链与抑制剂',
    modelUrl: resolvePublicAssetUrl('assets/3d/mitochondria_etc.glb'),
    summary:
      '剖面展示线粒体外膜、高度折叠的内膜嵴与基质，并按电子流顺序标出复合物 I、II、III、IV 与 ATP 合酶 V，精准区分各泵质子化学计量与抑制剂靶点。',
    defaultCamera: [4.4, 2.9, 4.2],
    defaultTarget: [0, 0.1, 0],
    hotspots: [
      {
        id: 'mito-cristae',
        meshKeyword: 'Inner_Cristae',
        label: '内膜嵴与质子动力势 $\\Delta p$',
        examNote:
          '线粒体内膜富含心磷脂、对 $H^+$ 高度不通透，使呼吸链泵出的质子在膜间腔富集，形成电势差 $\\Delta\\psi$（外正内负）与化学梯度 $\\Delta\\text{pH}$（膜间腔偏酸）。',
        flashcardFront: '线粒体内膜对质子高度不通透的脂质特征及质子动力势 $\\Delta p$ 的两项组成？',
        flashcardBack:
          '内膜富含心磷脂（Cardiolipin），缺乏孔蛋白；$\\Delta p$ 由跨膜电位差 $\\Delta\\psi$（外正内负）和跨膜 pH 梯度 $\\Delta\\text{pH}$（膜间腔低 pH）共同构成。',
        flashcardLatex: '\\Delta p = \\Delta\\psi - \\frac{2.303 RT}{F}\\Delta\\text{pH}',
      },
      {
        id: 'mito-complex-1',
        meshKeyword: 'Complex_I',
        label: '复合物 I（NADH 脱氢酶）',
        examNote:
          '接收 $\\text{NADH}$ 电子传给辅酶 Q，每传递 $2e^-$ 泵出 $4H^+$；受鱼藤酮（Rotenone）、阿米妥（Amytal）特异性阻断，但不影响琥珀酸经复合物 II 供电子。',
        flashcardFront: '复合物 I 每传递 $2e^-$ 泵出几个 $H^+$？经典抑制剂及绕过底物是什么？',
        flashcardBack:
          '泵出 $4H^+$；经典抑制剂为鱼藤酮（Rotenone）与阿米妥；加入琥珀酸（经复合物 II/$\\text{FADH}_2$）可绕过复合物 I 恢复下游呼吸链电子流。',
      },
      {
        id: 'mito-complex-2',
        meshKeyword: 'Complex_II',
        label: '复合物 II（琥珀酸脱氢酶）',
        examNote:
          '唯一同时属于 TCA 循环且嵌入线粒体内膜的酶，以 $\\text{FAD}$ 为辅基将电子传给 CoQ；不具备泵质子能力（$0H^+$），因此 $\\text{FADH}_2$ 的 $P/O$ 比值（$\\approx 1.5$）低于 $\\text{NADH}$（$\\approx 2.5$）。',
        flashcardFront: '为何 $\\text{FADH}_2$ 经呼吸链氧化生成的 ATP 少于 $\\text{NADH}$？',
        flashcardBack:
          '复合物 II（琥珀酸脱氢酶）绕过复合物 I 且自身不泵出质子（仅复合物 III 泵 $4H^+$、IV 泵 $2H^+$，共 $6H^+$ vs $\\text{NADH}$ 的 $10H^+$），故 $P/O \\approx 1.5$ 对 $2.5$。',
      },
      {
        id: 'mito-complex-4',
        meshKeyword: 'Complex_IV',
        label: '复合物 IV（细胞色素 $c$ 氧化酶）',
        examNote:
          '含血红素 $a/a_3$ 与双核铜中心 $\\text{Cu}_A/\\text{Cu}_B$，将电子交给终末受体 $\\text{O}_2$ 生成 $\\text{H}_2\\text{O}$ 并泵出 $2H^+$；$\\text{CN}^-$、$\\text{CO}$、$\\text{N}_3^-$ 强结合血红素铁彻底阻断呼吸链。',
        flashcardFront: '复合物 IV 的电子终末受体、辅基类型及经典剧毒抑制剂？',
        flashcardBack:
          '终末受体为 $\\text{O}_2$（还原为 $\\text{H}_2\\text{O}$）；含血红素 $a, a_3$ 及 $\\text{Cu}_A, \\text{Cu}_B$；$\\text{CN}^-$、$\\text{CO}$ 与叠氮化物（$\\text{N}_3^-$）抑制其活性。',
      },
    ],
  },
  {
    id: 'protein_fold',
    nodeId: 'node-bio-1',
    courseId: 'course-nju-bio',
    title: '蛋白质二级与三级折叠基序',
    shortTitle: '蛋白质二级折叠',
    subtitle: '$\\alpha$-螺旋 · $\\beta$-折叠片 · 疏水核与二硫键',
    examWeight: '南大必考 · 蛋白质结构',
    modelUrl: resolvePublicAssetUrl('assets/3d/protein_fold.glb'),
    summary:
      '直观呈现球状蛋白中常见的 $\\alpha/\\beta$ 超二级结构域：右手 $\\alpha$-螺旋、反向平行 $\\beta$-折叠片、中心疏水核以及稳定胞外构象的共价二硫键。',
    defaultCamera: [3.9, 2.3, 4.1],
    defaultTarget: [0, 0.1, 0],
    hotspots: [
      {
        id: 'prot-alpha-helix',
        meshKeyword: 'Alpha_Helix',
        label: '右手 $\\alpha$-螺旋',
        examNote:
          '每圈含 $3.6$ 个氨基酸残基，螺距 $0.54\\,\\text{nm}$，由第 $n$ 位羰基氧与第 $n+4$ 位酰胺氢形成平行于螺旋轴的链内氢键；脯氨酸（Pro）因环状刚性且缺酰胺氢常充当螺旋破坏者。',
        flashcardFront: '右手 $\\alpha$-螺旋的几何参数、氢键规律及典型破坏残基？',
        flashcardBack:
          '$3.6$ 残基/圈，螺距 $0.54\\,\\text{nm}$；第 $n$ 位 $\\text{C}=\\text{O}$ 与第 $n+4$ 位 $\\text{N}-\\text{H}$ 成氢键；脯氨酸（Pro）与高自由度甘氨酸（Gly）易破坏 $\\alpha$-螺旋。',
      },
      {
        id: 'prot-beta-sheet',
        meshKeyword: 'Beta_Sheet',
        label: '$\\beta$-折叠片层',
        examNote:
          '多肽链呈充分伸展的锯齿状，侧链 R 基团交替分布于片层上下两侧；反向平行 $\\beta$-折叠的链间氢键近乎呈直线，因而热力学上比平行 $\\beta$-折叠更稳定。',
        flashcardFront: '为什么反向平行 $\\beta$-折叠通常比平行 $\\beta$-折叠更稳定？',
        flashcardBack:
          '反向平行 $\\beta$-折叠的链间 $\\text{N}-\\text{H}\\cdots\\text{O}=\\text{C}$ 氢键共线（键角接近 $180^\\circ$），键能更强且空间张力更小。',
      },
      {
        id: 'prot-hydrophobic',
        meshKeyword: 'Hydrophobic_Core',
        label: '疏水核（Hydrophobic Core）',
        examNote:
          '水溶液中非极性侧链（Val, Leu, Ile, Phe）埋藏于分子内部以释放有序笼状水分子、使溶剂熵大幅增加（$\\Delta S_{\\text{water}} > 0$），是驱动球状蛋白三级折叠的首要热力学动力。',
        flashcardFront: '水溶液中驱动球状蛋白三级结构自发折叠的首要热力学驱动力是什么？',
        flashcardBack:
          '疏水相互作用（疏水核塌陷）：非极性侧链聚拢埋藏，释放束缚水分子导致体系熵增（$\\Delta S > 0$），显著降低折叠自由能 $\\Delta G$。',
        flashcardLatex: '\\Delta G_{\\text{fold}} = \\Delta H - T\\Delta S < 0\\;(\\text{疏水熵增主导})',
      },
      {
        id: 'prot-disulfide',
        meshKeyword: 'Disulfide_Bridge',
        label: '二硫键共价交联',
        examNote:
          '由两个半胱氨酸（Cys）巯基氧化形成的共价键（$-\\text{S}-\\text{S}-$），属于三级/四级结构的共价锁扣；主要存在于氧化性环境（内质网腔与分泌蛋白），可被 DTT 或 $\\beta$-巯基乙醇还原断裂（Anfinsen 经典实验）。',
        flashcardFront: 'Anfinsen 核糖核酸酶变性-复性实验中，尿素与 $\\beta$-巯基乙醇各自破坏什么键？',
        flashcardBack:
          '高浓度尿素破坏氢键与疏水作用等非共价键；$\\beta$-巯基乙醇还原断裂共价二硫键。透析去除两者后酶恢复天然构象，证明一级序列决定高级结构。',
      },
    ],
  },
  {
    id: 'ribosome_80s',
    nodeId: 'node-bio-8',
    courseId: 'course-nju-bio',
    title: '真核 80S 核糖体翻译复合物',
    shortTitle: '80S 核糖体',
    subtitle: '60S/40S 亚基 · A/P/E 三位点 · 核酶催化成肽',
    examWeight: '南大高频 · 蛋白质翻译',
    modelUrl: resolvePublicAssetUrl('assets/3d/ribosome_80s.glb'),
    summary:
      '解构真核 80S 核糖体翻译延伸态：60S 大亚基与 40S 小亚基夹持 $5\' \\to 3\'$ mRNA 链，清晰呈现 A、P、E 三位点 L 型 tRNA 接力与穿过 60S 多肽出口通道的新生肽链。',
    defaultCamera: [3.6, 2.2, 4.3],
    defaultTarget: [0, 0.15, 0],
    hotspots: [
      {
        id: 'ribo-60s',
        meshKeyword: 'Subunit_60S',
        label: '60S 大亚基与肽酰转移酶中心（核酶）',
        examNote:
          '真核 60S 大亚基由 $28\\text{S}$、$5.8\\text{S}$、$5\\text{S}$ rRNA 与约 $49$ 种核糖体蛋白构成；其肽酰转移酶中心（PTC）完全由 $28\\text{S}$ rRNA 催化肽键形成（原核对应 $23\\text{S}$ rRNA），证明核糖体本质上是核酶（Ribozyme）。',
        flashcardFront: '真核 80S 核糖体的大小亚基 rRNA 组成及肽酰转移酶催化本质是什么？（王镜岩/朱玉贤高频）',
        flashcardBack:
          '真核 80S = 60S（$28\\text{S} + 5.8\\text{S} + 5\\text{S}$ rRNA）+ 40S（$18\\text{S}$ rRNA）；催化肽键合成的肽酰转移酶活性中心位于大亚基 $28\\text{S}$ rRNA（原核为 $23\\text{S}$ rRNA），因此核糖体本质是核酶。',
        flashcardLatex: '80\\text{S} = 60\\text{S}\\,(28\\text{S}+5.8\\text{S}+5\\text{S}) + 40\\text{S}\\,(18\\text{S})',
      },
      {
        id: 'ribo-40s',
        meshKeyword: 'Subunit_40S',
        label: '40S 小亚基解码中心与 Kozak 扫描',
        examNote:
          '40S 小亚基含 $18\\text{S}$ rRNA 解码中心，先与 $\\text{eIF2}\\cdot\\text{GTP}\\cdot\\text{Met-tRNA}_i^{\\text{Met}}$ 组装 $43\\text{S}$ 前起始复合物，借 $\\text{eIF4F}$ 识别 $5\'$ $\\text{m}^7\\text{G}$ 帽后沿 mRNA 扫描至符合 Kozak 序列（$5\'\\text{-GCCACCAUGG-}3\'$）的首个 $\\text{AUG}$ 组装 $80\\text{S}$。',
        flashcardFront: '真核生物与原核生物核糖体识别起始密码子 AUG 的核心机制有何区别？',
        flashcardBack:
          '原核 $30\\text{S}$ 小亚基通过 $16\\text{S}$ rRNA 与 mRNA 的 SD 序列（Shine-Dalgarno）直接互补定位；真核 $40\\text{S}$ 依赖 $5\'$ $\\text{m}^7\\text{G}$ 帽与 $\\text{eIF4F}$ 招募，沿 $5\' \\to 3\'$ 扫描至 Kozak 共有序列中的首个 $\\text{AUG}$（起始氨基酸为 Met 而非 fMet）。',
      },
      {
        id: 'ribo-mrna',
        meshKeyword: 'mRNA_Strand',
        label: 'mRNA 链（$5\' \\to 3\'$ 读码与摆动假说）',
        examNote:
          '核糖体沿 mRNA $5\' \\to 3\'$ 方向读码、多肽链按 $\\text{N} \\to \\text{C}$ 方向延伸；Crick 摆动假说揭示反密码子第 1 位（$5\'$ 端，如次黄嘌呤 $\\text{I}$ 可配对 $\\text{U/C/A}$）与密码子第 3 位（$3\'$ 端）的非标准配对，构成遗传密码简并性的结构基础。',
        flashcardFront: 'Crick 摆动假说发生在密码子与反密码子的哪两位碱基？次黄嘌呤（I）可识别哪些碱基？',
        flashcardBack:
          '发生在密码子第 3 位（$3\'$ 端）与 tRNA 反密码子第 1 位（$5\'$ 端）；反密码子 $5\'$ 端的次黄嘌呤（$\\text{I}$）可与密码子 $3\'$ 端的 $\\text{U}$、$\\text{C}$、$\\text{A}$ 三种碱基配对。',
        flashcardLatex: '\\text{mRNA}\\;(5\' \\to 3\') \\implies \\text{Polypeptide}\\;(\\text{N} \\to \\text{C}),\\quad \\text{I}_{5\'} \\leftrightarrow \\{\\text{U},\\,\\text{C},\\,\\text{A}\\}_{3\'}',
      },
      {
        id: 'ribo-trna-sites',
        meshKeyword: 'tRNA',
        label: 'A / P / E 三位点 tRNA 与延伸耗能',
        examNote:
          '氨酰-tRNA 经 $\\text{eEF1A}\\cdot\\text{GTP}$ 护送进入 A 位并完成动力学校对；PTC 催化 P 位肽链转至 A 位成肽；随后 $\\text{eEF2}\\cdot\\text{GTP}$ 水解推动核糖体前移 1 个密码子，空载 tRNA 自 E 位离去。每延伸 1 个残基净耗 $4$ 个高能磷酸键（活化 $2$ + 进位 $1\\,\\text{GTP}$ + 移位 $1\\,\\text{GTP}$）。',
        flashcardFront: '核糖体 A / P / E 三位点的分工是什么？每延伸 1 个氨基酸残基净消耗多少个高能磷酸键？',
        flashcardBack:
          'A 位接纳新氨酰-tRNA，P 位持留肽酰-tRNA，E 位释放空载 tRNA；每延伸 1 个残基消耗 $4$ 个高能磷酸键：氨基酸活化耗 $2$ 个（$\\text{ATP} \\to \\text{AMP}+\\text{PP}_i$），$\\text{eEF1A}$ 进位耗 $1\\,\\text{GTP}$，$\\text{eEF2}$ 移位耗 $1\\,\\text{GTP}$。',
        flashcardLatex: '\\Delta E_{\\text{elong}} = 2\\,\\text{ATP eq (aaRS)} + 1\\,\\text{GTP (eEF1A)} + 1\\,\\text{GTP (eEF2)} = 4\\,(\\sim\\!\\text{P})',
      },
      {
        id: 'ribo-nascent-peptide',
        meshKeyword: 'Nascent_Peptide',
        label: '延伸肽链出口通道与 SRP 共翻译分选',
        examNote:
          '新生肽链经 60S 多肽出口通道伸出后，分泌蛋白与膜蛋白 N 端疏水信号肽被信号识别颗粒（SRP）识别并暂停延伸，随后结合内质网膜 SRP 受体并转交 Sec61 易位子完成共翻译转运；嘌呤霉素（Puromycin）模拟氨酰-tRNA $3\'$ 端进入 A 位导致肽链提前脱落终止。',
        flashcardFront: '信号识别颗粒（SRP）介导的共翻译转运流程及嘌呤霉素抑制翻译的作用机理？',
        flashcardBack:
          'SRP 结合新生肽 N 端疏水信号肽并暂停翻译 $\\to$ 停泊内质网膜 SRP 受体 $\\to$ 移交 Sec61 易位子继续共翻译转运；嘌呤霉素结构类似酪氨酰-tRNA $3\'$ 端，进入 A 位成肽后无法移位，使未完成肽链提前脱落。',
      },
    ],
  },
  {
    id: 'gpcr_complex',
    nodeId: 'node-bio-9',
    courseId: 'course-nju-bio',
    title: 'GPCR 七次跨膜受体信号转导复合物',
    shortTitle: 'GPCR 信号复合物',
    subtitle: '7 次跨膜螺旋 · 配体口袋 · $G_\\alpha / G_{\\beta\\gamma}$ 级联',
    examWeight: '南大必考 · 细胞信号转导',
    modelUrl: resolvePublicAssetUrl('assets/3d/gpcr_complex.glb'),
    summary:
      '立体呈现经典 Class A 七次跨膜 G 蛋白偶联受体穿越质膜双分子层、胞外口袋结合激动剂后诱导 TM6 外摆，激活胞内异三聚体 $G_\\alpha\\text{-GTP}$ 与 $G_{\\beta\\gamma}$ 亚基解离的分子全景。',
    defaultCamera: [3.8, 2.2, 4.5],
    defaultTarget: [0, -0.15, 0],
    hotspots: [
      {
        id: 'gpcr-tm7',
        meshKeyword: 'TM_Helices_7',
        label: '7 次跨膜 $\\alpha$-螺旋束（GEF 构象开关）',
        examNote:
          'GPCR 为单条多肽链构成的 7 次跨膜蛇形受体（N 端胞外、C 端胞内）；配体结合诱导胞内侧 TM6 向外大幅摆动并打开 ICL3 结合腔，使活化受体充当异三聚体 G 蛋白的鸟苷酸交换因子（GEF），促使 $G_\\alpha$ 释放 GDP 并结合胞质 GTP。',
        flashcardFront: '激活态 GPCR 充当异三聚体 G 蛋白的什么功能因子？其跨膜拓扑结构有何特征？（翟中和必考）',
        flashcardBack:
          '单条多肽链含 7 个跨膜 $\\alpha$-螺旋（N 端在胞外、C 端在胞内）；配体激活后 TM6 胞内端外摆，作为鸟苷酸交换因子（GEF）催化 $G_\\alpha$ 释放 GDP 并结合 GTP。',
        flashcardLatex: '\\text{GPCR}^* \\xrightarrow{\\text{GEF}} G_\\alpha\\text{-GDP} + \\text{GTP} \\longrightarrow G_\\alpha\\text{-GTP} + G_{\\beta\\gamma} + \\text{GDP}',
      },
      {
        id: 'gpcr-ligand',
        meshKeyword: 'Ligand_Pocket',
        label: '胞外配体结合口袋与酶促级联放大',
        examNote:
          '正构激动剂（如肾上腺素、胰高血糖素）嵌入 TM3/TM5/TM6/TM7 围成的胞外口袋，单个活化受体可连续激活数十个 G 蛋白，经腺苷酸环化酶与蛋白激酶形成 $10^5 \\sim 10^6$ 倍酶级联信号放大；拮抗剂虽占口袋却锁死非活化构象。',
        flashcardFront: '为什么极低浓度肾上腺素结合 GPCR 即可在数秒内触发肝糖原大规模分解？',
        flashcardBack:
          '依托多级酶促信号放大：1 分子活化 GPCR 催化多个 $G_{\\alpha s}$ $\\to$ 腺苷酸环化酶合成大量 $\\text{cAMP}$ $\\to$ 激活 PKA $\\to$ 磷酸化激活磷酸化酶激酶 $\\to$ 激活糖原磷酸化酶，实现百万倍级联放大。',
      },
      {
        id: 'gpcr-g-alpha',
        meshKeyword: 'G_Alpha_Subunit',
        label: '$G_\\alpha$-GTP 亚基与 cAMP / $\\text{IP}_3$-DAG 通路',
        examNote:
          '$G_{\\alpha s}$ 激活腺苷酸环化酶（AC）升 $\\text{cAMP}$ 激活 PKA（$G_{\\alpha i}$ 抑制 AC）；$G_{\\alpha q}$ 激活 $\\text{PLC-}\\beta$ 裂解质膜 $\\text{PIP}_2$ 生成 $\\text{IP}_3$（促内质网释 $\\text{Ca}^{2+}$）与 DAG（激活 PKC）。霍乱毒素核糖基化锁死 $G_{\\alpha s}$ 致 $\\text{cAMP}$ 持续高企；百日咳毒素锁死 $G_{\\alpha i}$ 使其失活。',
        flashcardFront: '霍乱毒素与百日咳毒素分别修饰哪类 $G_\\alpha$ 亚基？各自如何改变胞内 cAMP 水平？（南大高频真题）',
        flashcardBack:
          '霍乱毒素对 $G_{\\alpha s}$ 进行 ADP-核糖基化，抑制其固有 GTPase 活性而锁死在 $G_{\\alpha s}\\text{-GTP}$ 激活态，致 $\\text{cAMP}$ 持续暴增；百日咳毒素修饰 $G_{\\alpha i}$ 阻止 GDP 释放、解除对 AC 抑制，同样导致 $\\text{cAMP}$ 升高。',
        flashcardLatex: '\\text{PIP}_2 \\xrightarrow{G_{\\alpha q} \\to \\text{PLC-}\\beta} \\text{IP}_3\\;(\\text{ER Ca}^{2+}\\!\\uparrow) + \\text{DAG}\\;(\\text{PKC}\\!\\uparrow)',
      },
      {
        id: 'gpcr-g-betagamma',
        meshKeyword: 'G_BetaGamma_Dimer',
        label: '$G_{\\beta\\gamma}$ 二聚体效应调控与信号终止',
        examNote:
          '$G_\\beta$ 呈典型 7 叶 WD40 $\\beta$-螺旋桨折叠，与异戊烯化锚定质膜内叶的 $G_\\gamma$ 紧密结合；解离后的 $G_{\\beta\\gamma}$ 可直接打开心肌 GIRK $\\text{K}^+$ 通道（乙酰胆碱减慢心率）或激活 $\\text{PLC-}\\beta$/PI3K；当 $G_\\alpha$ 在 RGS（GAP）加速下水解 GTP 为 GDP 后三聚体重新缔合终止信号。',
        flashcardFront: 'GPCR-G 蛋白信号是如何自动终止的？解离后的 $G_{\\beta\\gamma}$ 二聚体有哪些独立下游功能？',
        flashcardBack:
          '$G_\\alpha$ 具内在 GTPase 活性（受 RGS 等 GAP 蛋白加速），水解 GTP 为 GDP 后与 $G_{\\beta\\gamma}$ 重新结合恢复静息态；$G_{\\beta\\gamma}$ 可独立激活心肌细胞 GIRK $\\text{K}^+$ 通道致膜超极化减慢心率，亦可调控 $\\text{PLC-}\\beta$ 与 PI3K。',
      },
      {
        id: 'gpcr-bilayer',
        meshKeyword: 'Lipid_Bilayer',
        label: '质膜脂质双分子层与 GRK / $\\beta$-Arrestin 脱敏',
        examNote:
          '质膜脂质双分子层锚定 7-TM 疏水螺旋及 G 蛋白脂修饰尾，并提供磷脂酰肌醇前体 $\\text{PIP}_2$；持续配体刺激下，GRK 磷酸化 GPCR 胞内 C 端 Ser/Thr 残基并招募 $\\beta$-Arrestin，既阻断 G 蛋白偶联（同源脱敏），又引导网格蛋白（Clathrin）介导受体内吞降调。',
        flashcardFront: 'GPCR 在持续配体刺激下如何通过 GRK 与 $\\beta$-Arrestin 实现同源脱敏？',
        flashcardBack:
          'G 蛋白偶联受体激酶（GRK）磷酸化活化态 GPCR 胞内 C 端尾部，随后 $\\beta$-Arrestin 高亲和力结合磷酸化受体，空间阻断其继续激活 G 蛋白，并作为衔接蛋白引导网格蛋白（Clathrin）包被小泡将其内吞。',
      },
    ],
  },
  {
    id: 'nucleosome',
    nodeId: 'node-bio-7',
    courseId: 'course-nju-bio',
    title: '核小体与组蛋白表观遗传修饰',
    shortTitle: '核小体八聚体',
    subtitle: '组蛋白八聚体 · 1.65 圈左手超螺旋 · H1 与表观尾链',
    examWeight: '南大高频 · 染色质与表观',
    modelUrl: resolvePublicAssetUrl('assets/3d/nucleosome.glb'),
    summary:
      '精确还原真核染色质基本结构单元：147 bp 双链 DNA 沿 $(\\text{H3}\\cdot\\text{H4})_2 + 2(\\text{H2A}\\cdot\\text{H2B})$ 组蛋白八聚体呈 1.65 圈左手超螺旋缠绕，由 H1 锁紧进出口并伸出表观修饰 N 端尾链。',
    defaultCamera: [3.6, 2.5, 4.2],
    defaultTarget: [0, 0, 0],
    hotspots: [
      {
        id: 'nuc-octamer',
        meshKeyword: 'Histone_Octamer_Core',
        label: '组蛋白八聚体核心 $(\\text{H2A}\\cdot\\text{H2B})_2(\\text{H3}\\cdot\\text{H4})_2$',
        examNote:
          '核心组蛋白富含带正电的赖氨酸（Lys）与精氨酸（Arg），由 1 个中央 $(\\text{H3}\\cdot\\text{H4})_2$ 四聚体和两侧各 1 个 $\\text{H2A}\\cdot\\text{H2B}$ 二聚体组装成扁圆柱；H3 与 H4 是进化上最高度保守的真核蛋白之一，体内装配遵循先 $(\\text{H3}\\cdot\\text{H4})_2$ 后 $\\text{H2A}\\cdot\\text{H2B}$。',
        flashcardFront: '核小体核心组蛋白八聚体的精确组成、电荷性质、保守性特征及装配顺序？',
        flashcardBack:
          '由 H2A、H2B、H3、H4 各 2 分子构成 $(\\text{H3}\\cdot\\text{H4})_2 + 2(\\text{H2A}\\cdot\\text{H2B})$；富含碱性氨基酸（Lys/Arg）带正电以中和 DNA 负电；H3/H4 进化最保守；组装时先结合 $(\\text{H3}\\cdot\\text{H4})_2$ 四聚体，再装入两对 $\\text{H2A}\\cdot\\text{H2B}$ 二聚体。',
        flashcardLatex: '\\text{Octamer} = (\\text{H3}\\cdot\\text{H4})_2 + 2\\,(\\text{H2A}\\cdot\\text{H2B})',
      },
      {
        id: 'nuc-dna-wrap',
        meshKeyword: 'DNA_Wrap_165',
        label: '1.65 圈 / 147 bp 左手超螺旋缠绕 DNA',
        examNote:
          '核心颗粒外周以左手超螺旋方式缠绕约 $1.65$ 圈双链 DNA（约 $147\\,\\text{bp}$），每个核小体平均引入 $\\Delta Lk \\approx -1$ 的负超螺旋；微球菌核酸酶（MNase）轻度消化染色质优先切开连接 DNA，琼脂糖电泳呈约 $200\\,\\text{bp}$ 整数倍梯带（Nucleosome Ladder）。',
        flashcardFront: '核小体核心颗粒表面 DNA 的缠绕圈数、旋向、超螺旋贡献及 MNase 梯带实验意义？（朱玉贤必考）',
        flashcardBack:
          '约 $147\\,\\text{bp}$ 双链 DNA 以左手超螺旋缠绕 $1.65$ 圈（产生约 $-1$ 个负超螺旋）；MNase 轻度酶切优先裂解裸露连接 DNA，产生约 $200\\,\\text{bp}$ 步长梯带，确立染色质串珠状核小体周期结构。',
        flashcardLatex: 'L_{\\text{core}} \\approx 147\\,\\text{bp}\\;(1.65\\text{ left-handed turns}),\\quad \\Delta Lk \\approx -1',
      },
      {
        id: 'nuc-linker-h1',
        meshKeyword: 'Linker_Histone_H1',
        label: 'H1 连接组蛋白与 30 nm 染色质折叠',
        examNote:
          'H1（五类组蛋白中分子量最大、进化最不保守、具组织特异性）以翼状螺旋球状域结合于核小体二重对称轴（Dyad）并锁紧进出口 DNA（共保护约 $166\\,\\text{bp}$ 构成染色小体 Chromatosome），驱动 10 nm 串珠纤维折叠压缩为 30 nm 螺线管/锯齿状染色质纤维。',
        flashcardFront: '连接组蛋白 H1 的结合位点、进化保守性特征及在染色质高级压缩中的作用？',
        flashcardBack:
          'H1 结合在核小体 DNA 进出口交汇的二重对称轴外侧（保护约 $166\\,\\text{bp}$）；H1 在组蛋白中进化保守性最低且具物种/组织特异性；核心功能是固定连接 DNA 夹角，推动 10 nm 纤维压缩为 30 nm 高级染色质纤维。',
      },
      {
        id: 'nuc-epigenetic-tails',
        meshKeyword: 'Epigenetic_Tails',
        label: '组蛋白 N 端表观修饰尾链（H3K4me3 / H3K27ac / H3K27me3）',
        examNote:
          '伸出 DNA 超螺旋外侧的柔性 N 端尾链承载“组蛋白密码”：HAT 催化赖氨酸乙酰化（如 $\\text{H3K27ac}$）中和正电荷、松弛染色质激活转录，HDAC 反向去乙酰化沉默；甲基化具严格位点特异性，$\\text{H3K4me3}$ 标记活跃启动子，而 PRC2 催化的 $\\text{H3K27me3}$ 与 $\\text{H3K9me3}$ 介导异染色质转录抑制。',
        flashcardFront: '组蛋白乙酰化（HAT/HDAC）及 H3K4me3、H3K27ac、H3K27me3 分别对应何种转录调控效应？（南大分子压轴）',
        flashcardBack:
          'HAT 催化赖氨酸乙酰化中和正电荷、削弱组蛋白与 DNA 静电吸引而激活转录（HDAC 逆转抑制）；$\\text{H3K4me3}$（活跃启动子）与 $\\text{H3K27ac}$（活跃增强子）促进表达；$\\text{H3K27me3}$（PRC2 催化）与 $\\text{H3K9me3}$ 招募抑制复合体沉默基因。',
        flashcardLatex: '\\text{H3K4me3} / \\text{H3K27ac} \\implies \\text{Euchromatin (ON)},\\quad \\text{H3K27me3} \\implies \\text{Heterochromatin (OFF)}',
      },
    ],
  },
];

export const BIO_3D_MODEL_BY_ID: Record<Bio3dLabModelId, Bio3dModelMeta> = {
  dna_helix: BIO_3D_MODELS[0],
  atp_synthase: BIO_3D_MODELS[1],
  mitochondria_etc: BIO_3D_MODELS[2],
  protein_fold: BIO_3D_MODELS[3],
  ribosome_80s: BIO_3D_MODELS[4],
  gpcr_complex: BIO_3D_MODELS[5],
  nucleosome: BIO_3D_MODELS[6],
};

// ============================================================================
// 3. Embedded Mechanism Micro-Animations (Mapped by KnowledgeNode.id)
// ============================================================================

export interface MechanismVideoMeta {
  nodeId: string;
  courseId: string;
  fileName: string;
  videoUrl: string;
  title: string;
  subtitle: string;
  subjectLabel: string;
  durationLabel: string;
  /** Mixed prose with KaTeX inline $...$ (Rule A) */
  takeaway: string;
  /** Pure raw LaTeX (Rule B: NO outer $ or $$) */
  keyFormulaLatex: string;
  /** Concise exam tip (Rule A) */
  examTip: string;
}

export const MECHANISM_VIDEOS: MechanismVideoMeta[] = [
  {
    nodeId: 'node-bio-4',
    courseId: 'course-nju-bio',
    fileName: 'oxphos-proton-pump.webm',
    videoUrl: resolvePublicAssetUrl('assets/media/oxphos-proton-pump.webm'),
    title: '氧化磷酸化：跨膜质子泵与 ATP 合酶偶联微动画',
    subtitle: '化学渗透学说动态演示（Mitchell）',
    subjectLabel: '南大生物 · 生物氧化',
    durationLabel: '6s 循环',
    takeaway:
      '复合物 I、III、IV 借电子传递自由能将基质 $H^+$ 泵入膜间腔建立跨膜质子动力势 $\\Delta p$，$H^+$ 顺梯度经 $F_0F_1$-ATP 合酶回流驱动构象旋转并合成 ATP。',
    keyFormulaLatex: '\\text{NADH} \\xrightarrow{10 H^+} \\Delta p \\xrightarrow{F_0F_1} \\approx 2.5\\,\\text{ATP}',
    examTip:
      '解题抓手：区分解偶联剂（2,4-DNP 漏质子，耗氧升、产热升、ATP 降）与寡霉素（堵 $F_0$，耗氧与 ATP 同步骤降）。',
  },
  {
    nodeId: 'node-bio-7',
    courseId: 'course-nju-bio',
    fileName: 'lac-operon-switch.webm',
    videoUrl: resolvePublicAssetUrl('assets/media/lac-operon-switch.webm'),
    title: '原核转录调控：lac 操纵子诱导开关微动画',
    subtitle: '负调控解除与正调控协同激活',
    subjectLabel: '南大生物 · 分子遗传',
    durationLabel: '6s 循环',
    takeaway:
      '别乳糖（Allolactose）结合阻遏蛋白 LacI 使其构象改变并脱离操纵基因 $O$，同时低葡萄糖环境下 $\\text{cAMP-CAP}$ 结合启动子上游，协同招募 RNA 聚合酶高效转录 $lacZ/Y/A$。',
    keyFormulaLatex: '\\text{Low Glc} \\Rightarrow \\text{cAMP}\\uparrow \\Rightarrow \\text{CAP-cAMP} + \\text{Allolactose} \\Rightarrow lacZYA\\,\\text{ON}',
    examTip:
      '南大真题高频：判断部分二倍体（如 $I^s/I^+$、$O^c/O^+$）表型时牢记 $I$ 为反式作用因子（$I^s$ 超阻遏显性），$O$ 与 $P$ 为顺式作用元件。',
  },
  {
    nodeId: 'node-m2-8',
    courseId: 'course-math2',
    fileName: 'polar-double-integral.webm',
    videoUrl: resolvePublicAssetUrl('assets/media/polar-double-integral.webm'),
    title: '极坐标二重积分：扇环微元扫掠微动画',
    subtitle: '直观建立 $d\\sigma = r\\,dr\\,d\\theta$ 空间直觉',
    subjectLabel: '考研数学二 · 二重积分',
    durationLabel: '6s 循环',
    takeaway:
      '极角微元 $d\\theta$ 在极径 $r$ 处对应的弧长为 $r\\,d\\theta$，乘以径向厚度 $dr$ 得扇环面积微元 $d\\sigma = r\\,dr\\,d\\theta$；先沿射线穿入穿出定 $r$ 限，再扫掠 $\\theta$ 范围。',
    keyFormulaLatex: '\\iint_D f(x,y)\\,dx\\,dy = \\int_{\\alpha}^{\\beta} d\\theta \\int_{r_1(\\theta)}^{r_2(\\theta)} f(r\\cos\\theta, r\\sin\\theta)\\,r\\,dr',
    examTip:
      '考场速查：换元后第一时间在草稿纸圈出因子 $r$，若圆域方程为 $x^2+y^2 \\le 2ay$，则 $r \\in [0, 2a\\sin\\theta]$ 且 $\\theta \\in [0, \\pi]$。',
  },
];

export const MECHANISM_VIDEO_BY_NODE: Record<string, MechanismVideoMeta> =
  MECHANISM_VIDEOS.reduce<Record<string, MechanismVideoMeta>>((acc, item) => {
    acc[item.nodeId] = item;
    return acc;
  }, {});
