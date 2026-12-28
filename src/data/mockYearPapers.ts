import type {
  FullMockExamPaper,
  FullMockSection,
  FullMockSubject,
  Question,
  QuestionPassage,
} from '../types';

// Keep zero runtime imports in this lazy chunk so Vite isolates it strictly into `arsenal-mock-papers`
// with ZERO shared module hoisting into the main entry bundle.
const YEAR_PAPER_BENCHMARKS: Record<
  FullMockSubject,
  {
    shortTitle: string;
    window: string;
    maxScore: number;
    passLine: number;
    safeLine: number;
  }
> = {
  politics_100: {
    shortTitle: '考研政治',
    window: '08:30–11:30',
    maxScore: 100,
    passLine: 55,
    safeLine: 72,
  },
  english1_100: {
    shortTitle: '考研英语一',
    window: '14:00–17:00',
    maxScore: 100,
    passLine: 55,
    safeLine: 72,
  },
  math2_150: {
    shortTitle: '考研数学二',
    window: '08:30–11:30',
    maxScore: 150,
    passLine: 90,
    safeLine: 115,
  },
  nju_bio_150: {
    shortTitle: '南大生物学',
    window: '14:00–17:00',
    maxScore: 150,
    passLine: 90,
    safeLine: 120,
  },
};

const YEAR_PAPER_OVERALL_BENCHMARK = {
  maxScore: 500,
  passLine: 340,
  safeLine: 375,
};

// ============================================================================
// 青禾学律 · QingHe StudyOS v3.9.0 — 3 套历年高仿真四科综合套卷包（独立懒加载 chunk）
// Chunk: arsenal-mock-papers（严禁在主入口静态 import）
// 涵盖 2024 稳扎基础卷 / 2025 压轴综合卷 / 2026 交叉创新卷，共 36 道原创高仿真题
// ============================================================================

export type MockYearId = '2024' | '2025' | '2026';

export interface MockYearPaperPack {
  id: string;
  year: MockYearId;
  title: string;
  styleTag: string;
  subtitle: string;
  difficultyLabel: string;
  recommendedMinutes: number;
  highlights: string[];
  questions: Question[];
}

const PASSAGE_YR24_MICROFORESTS: QuestionPassage = {
  title: 'Pocket Forests and the Economics of Urban Cooling',
  source: '2024 风格原创仿写 · Urban Ecology Quarterly',
  paragraphs: [
    'Across dense European and East Asian municipalities, planners have begun replacing underused concrete roundabouts and vacant rail margins with densely planted native groves modeled on the Miyawaki method. By packing thirty or more indigenous saplings into a space no larger than a tennis court, cities hope to accelerate canopy closure and generate measurable localized shade within a single decade rather than half a century.',
    'Early thermal imaging surveys are encouraging yet reveal sharp spatial limits. While sensors positioned inside a mature microforest routinely register afternoon air temperatures two to three degrees Celsius cooler than neighboring asphalt plazas, that cooling plume rarely extends beyond forty meters from the perimeter. Municipal engineers who once marketed pocket forests as a standalone substitute for reflective roofing or district heat-pump retrofits have therefore been forced to recalibrate their fiscal forecasts.',
    'Even so, ecologists contend that judging microforests solely by ambient temperature readings overlooks their compounding civic dividends. Root matrices loosened with composted leaf litter absorb storm surges that would otherwise overwhelm aging Victorian drainage pipes, and soil invertebrate richness rebounds faster than in manicured turf parks. The policy lesson is neither uncritical enthusiasm nor fiscal dismissal: pocket forests deliver their highest return when woven into a broader mosaic of permeable pavements, street corridors, and architectural shading.',
  ],
  highlightSentence:
    'The policy lesson is neither uncritical enthusiasm nor fiscal dismissal: pocket forests deliver their highest return when woven into a broader mosaic of permeable pavements, street corridors, and architectural shading.',
};

const PASSAGE_YR24_MICROFORESTS_Q1: QuestionPassage = {
  ...PASSAGE_YR24_MICROFORESTS,
  highlightSentence:
    'While sensors positioned inside a mature microforest routinely register afternoon air temperatures two to three degrees Celsius cooler than neighboring asphalt plazas, that cooling plume rarely extends beyond forty meters from the perimeter.',
};

const PASSAGE_YR25_SCREENING: QuestionPassage = {
  title: 'The Paradox of Automated Resume Screening',
  source: '2025 风格原创仿写 · Labor & Technology Review',
  paragraphs: [
    'When large employers first adopted automated applicant-tracking systems to sift through thousands of digital resumes, human-resources directors promised a meritocratic remedy to hurried manual review. Software trained on historical hiring ledgers, they reasoned, would evaluate every candidate by uniform textual signals and spare recruiters from fatigue-driven shortcuts.',
    'Field audits conducted over the past three years paint a far more sobering picture. Because automated filters reward lexical proximity to past job descriptions, applicants quickly learned to mirror exact keyword clusters from corporate postings, triggering an arms race of standardized phrasing. Ironically, this convergence compressed textual diversity across candidate pools, making it harder—not easier—for algorithms to distinguish genuine operational mastery from rehearsed boilerplate.',
    'Defenders of recruitment software maintain that third-party bias audits can correct skewed weighting formulas. Yet independent labor economists note that most commercial compliance checks test whether demographic groups pass initial screening at comparable rates without disclosing baseline false-negative errors—that is, how many qualified non-traditional applicants were silently discarded before a human ever read their portfolio.',
    'Restoring signal to modern hiring therefore demands less faith in opaque ranking scores and more structured work-sample assessments. Employers that pair lightweight eligibility checks with brief, domain-specific problem-solving tasks consistently report stronger retention than firms relying exclusively on keyword-driven automation.',
  ],
  highlightSentence:
    'Ironically, this convergence compressed textual diversity across candidate pools, making it harder—not easier—for algorithms to distinguish genuine operational mastery from rehearsed boilerplate.',
};

const PASSAGE_YR25_SCREENING_Q2: QuestionPassage = {
  ...PASSAGE_YR25_SCREENING,
  highlightSentence:
    'Yet independent labor economists note that most commercial compliance checks test whether demographic groups pass initial screening at comparable rates without disclosing baseline false-negative errors—that is, how many qualified non-traditional applicants were silently discarded before a human ever read their portfolio.',
};

const PASSAGE_YR26_PROTEIN_AI: QuestionPassage = {
  title: 'Beyond Static Coordinates in Computational Structural Biology',
  source: '2026 风格原创仿写 · Quantitative Biosciences Digest',
  paragraphs: [
    'Deep-learning structure predictors have transformed modern biochemistry by turning amino-acid sequences into atomic-resolution coordinate models in minutes rather than years of X-ray crystallography. For well-ordered single-domain enzymes, predicted backbones now routinely match experimental diffraction maps within a single angstrom, shrinking the exploratory phase of target discovery across academic and pharmaceutical laboratories alike.',
    'Yet biological catalysis rarely unfolds inside a frozen snapshot. Many regulatory proteins operate through fleeting allosteric transitions, intrinsically disordered loops, and ligand-induced conformational ensembles that shift in response to local pH or post-translational phosphorylation. Because training corpora remain overwhelmingly weighted toward crystallized ground states deposited in public repositories, static predictors still struggle to rank the relative free energies of competing transient conformations.',
    'Consequently, the primary bottleneck in drug and enzyme engineering has migrated downstream from structure prediction to high-throughput biophysical validation. Wet-lab teams must still verify binding kinetics, thermal stability, and off-target cytotoxicity under physiological buffer conditions before a computationally promising scaffold can advance.',
    'Rather than rendering experimental biochemists obsolete, next-generation generative models work best inside iterative closed-loop workflows: algorithms propose compact mutant libraries, automated microfluidics measure catalytic turnover directly, and those empirical measurements continuously retrain the predictor toward biologically active conformational landscapes.',
  ],
  highlightSentence:
    'Because training corpora remain overwhelmingly weighted toward crystallized ground states deposited in public repositories, static predictors still struggle to rank the relative free energies of competing transient conformations.',
};

const PASSAGE_YR26_PROTEIN_AI_Q2: QuestionPassage = {
  ...PASSAGE_YR26_PROTEIN_AI,
  highlightSentence:
    'Rather than rendering experimental biochemists obsolete, next-generation generative models work best inside iterative closed-loop workflows: algorithms propose compact mutant libraries, automated microfluidics measure catalytic turnover directly, and those empirical measurements continuously retrain the predictor toward biologically active conformational landscapes.',
};

// ============================================================================
// Pack 1: 2024 风格稳扎基础卷 (12 题)
// ============================================================================

const YR24_QUESTIONS: Question[] = [
  {
    id: 'yr24-m2-1',
    courseId: 'course-math2',
    nodeId: 'node-m2-1',
    type: 'single',
    subjectKind: 'math2',
    difficulty: 3,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    prompt:
      '若当 $x \\to 0$ 时，$\\ln(1 + ax) - \\arctan(2x)$ 是关于 $x$ 的高阶无穷小，且 $\\lim_{x \\to 0} \\frac{\\ln(1 + ax) - \\arctan(2x)}{x^2} = b$，则实数对 $(a, b)$ 等于（ ）',
    options: [
      'A. $(2, -2)$',
      'B. $(2, 2)$',
      'C. $(2, -4)$',
      'D. $(-2, -2)$',
    ],
    correctAnswer: 'A',
    explanation:
      '将分子按麦克劳林公式展开至 $x^2$ 阶：$\\ln(1+ax) = ax - \\frac{a^2}{2}x^2 + o(x^2)$，$\\arctan(2x) = 2x + o(x^2)$。相减得 $(a-2)x - \\frac{a^2}{2}x^2 + o(x^2)$。由题设其为 $x$ 的高阶无穷小，得 $a - 2 = 0 \\Rightarrow a = 2$；进而 $b = -\\frac{a^2}{2} = -2$，故选 A。',
    multiSolution: {
      fastTrick:
        '先由一次项抵消秒定 $a=2$；由于 $\\arctan(2x)$ 为奇函数不含 $x^2$ 项，二次项完全来自 $\\ln(1+2x)$ 的 $-\\frac{(2x)^2}{2} = -2x^2$，直接得 $b=-2$。',
      standardMethod:
        '对 $0/0$ 型极限先令一次项系数为零确定 $a=2$，再连续使用一次洛必达法则求 $\\lim_{x\\to 0}\\frac{\\frac{2}{1+2x}-\\frac{2}{1+4x^2}}{2x} = -2$。',
      examTrap:
        '切忌把 $\\ln(1+ax)$ 的二次项系数误记为 $+\\frac{a^2}{2}$ 而错选 B，或忽略 $\\frac{1}{2}$ 因子错选 C。',
    },
  },
  {
    id: 'yr24-m2-2',
    courseId: 'course-math2',
    nodeId: 'node-m2-5',
    type: 'short_answer',
    subjectKind: 'math2',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    prompt:
      '计算定积分 $I = \\int_{0}^{\\pi} \\frac{x \\sin x}{3 + \\cos^2 x}\\,\\mathrm{d}x$，并写出完整推导步骤。',
    correctAnswer:
      '令 $x = \\pi - t$，利用区间再现性质消去分子中的因子 $x$，得 $2I = \\pi \\int_{0}^{\\pi} \\frac{\\sin x}{3 + \\cos^2 x}\\,\\mathrm{d}x = \\pi \\int_{-1}^{1} \\frac{\\mathrm{d}u}{3 + u^2} = \\frac{2\\pi}{\\sqrt{3}}\\left[\\arctan\\frac{u}{\\sqrt{3}}\\right]_{0}^{1} = \\frac{\\sqrt{3}\\pi^2}{9}$，故 $I = \\frac{\\sqrt{3}\\pi^2}{18}$。',
    rubricKeywords: ['区间再现', 'cos x', 'arctan', '\\sqrt{3}', '\\pi^2', '18'],
    gradingRubric: [
      '设 $x = \\pi - t$ 消去因子 $x$，得到 $I = \\frac{\\pi}{2}\\int_{0}^{\\pi}\\frac{\\sin x}{3+\\cos^2 x}\\,\\mathrm{d}x$',
      '作凑微分代换 $u = \\cos x$，正确转换积分上下限为 $[-1, 1]$ 并利用偶函数对称性化简',
      '正确应用公式 $\\int \\frac{\\mathrm{d}u}{a^2 + u^2} = \\frac{1}{a}\\arctan\\frac{u}{a} + C$（此处 $a=\\sqrt{3}$）',
      '代入 $\\arctan\\frac{1}{\\sqrt{3}} = \\frac{\\pi}{6}$ 得出最终精确结果 $I = \\frac{\\sqrt{3}\\pi^2}{18}$',
    ],
    explanation:
      '利用对称区间 $[0, \\pi]$ 上 $\\sin(\\pi - t) = \\sin t$ 与 $\\cos^2(\\pi - t) = \\cos^2 t$ 的不变性，先用区间再现化去 $x$，再令 $u = \\cos x$ 化为标准反正切积分，计算得 $I = \\frac{\\sqrt{3}\\pi^2}{18}$。',
    multiSolution: {
      fastTrick:
        '直接套用对称结论 $\\int_{0}^{\\pi} x f(\\sin x, \\cos^2 x)\\,\\mathrm{d}x = \\frac{\\pi}{2}\\int_{0}^{\\pi} f(\\sin x, \\cos^2 x)\\,\\mathrm{d}x$，30 秒内化简为 $\\pi\\int_{0}^{1}\\frac{\\mathrm{d}u}{3+u^2}$。',
      standardMethod:
        '完整写出变量代换 $t = \\pi - x$、上下限翻转以及两式相加除 $2$ 的步骤，再凑微分 $u = \\cos x$ 求解。',
      examTrap:
        '套用 $\\int \\frac{\\mathrm{d}u}{a^2+u^2}$ 时容易漏写前面的 $\\frac{1}{\\sqrt{3}}$ 系数，或在 $u = \\cos x$ 换元时忘记带负号翻转积分上下限。',
    },
  },
  {
    id: 'yr24-m2-3',
    courseId: 'course-math2',
    nodeId: 'node-m2-12',
    type: 'short_answer',
    subjectKind: 'math2',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    prompt:
      '设三阶实对称矩阵 $A = \\begin{pmatrix} 2 & 0 & 2 \\\\ 0 & 4 & 0 \\\\ 2 & 0 & 2 \\end{pmatrix}$，求 $A$ 的全部特征值与对应的一组单位正交特征向量，并写出二次型 $f(x_1, x_2, x_3) = x^{\\mathrm{T}}Ax$ 经正交变换化成的标准形。',
    correctAnswer:
      '特征多项式 $|\\lambda E - A| = \\lambda(\\lambda - 4)^2 = 0$，得特征值 $\\lambda_1 = 0,\\; \\lambda_2 = \\lambda_3 = 4$。对应单位正交特征向量为 $\\eta_1 = \\frac{1}{\\sqrt{2}}(1, 0, -1)^{\\mathrm{T}}$，$\\eta_2 = (0, 1, 0)^{\\mathrm{T}}$，$\\eta_3 = \\frac{1}{\\sqrt{2}}(1, 0, 1)^{\\mathrm{T}}$；正交变换 $x = Qy$ 下标准形为 $f = 4y_2^2 + 4y_3^2$。',
    rubricKeywords: ['0', '4', '单位正交', '特征向量', '4y_2^2 + 4y_3^2', '正交变换'],
    gradingRubric: [
      '正确计算特征多项式 $|\\lambda E - A| = (\\lambda - 4)[(\\lambda - 2)^2 - 4] = \\lambda(\\lambda - 4)^2$，求得特征值 $0, 4, 4$',
      '求得 $\\lambda_1 = 0$ 的单位特征向量 $\\eta_1 = \\frac{1}{\\sqrt{2}}(1, 0, -1)^{\\mathrm{T}}$',
      '求得二重特征值 $\\lambda_2 = \\lambda_3 = 4$ 的两个线性无关且相互正交的单位特征向量 $\\eta_2 = (0, 1, 0)^{\\mathrm{T}}$ 与 $\\eta_3 = \\frac{1}{\\sqrt{2}}(1, 0, 1)^{\\mathrm{T}}$',
      '写出正交矩阵 $Q = (\\eta_1, \\eta_2, \\eta_3)$ 及对应标准形 $f = 4y_2^2 + 4y_3^2$',
    ],
    explanation:
      '先按第二行展开特征行列式快速得特征值 $0, 4, 4$（迹 $2+4+2=8$ 验算无误）。实对称矩阵不同特征值的特征向量自动正交；对二重特征值 $4$ 解方程 $x_1 - x_3 = 0$，直接取天然正交的基础解系 $(0,1,0)^{\\mathrm{T}}$ 与 $(1,0,1)^{\\mathrm{T}}$ 单位化即可免去施密特正交化计算。',
    multiSolution: {
      fastTrick:
        '观察第 1、3 行相同故秩为 $2$ 必有特征值 $0$，第 2 行仅对角元为 $4$ 直接读出特征值 $4$，再由迹为 $8$ 立即锁定第三个特征值为 $4$。',
      standardMethod:
        '按定义展开 $|\\lambda E - A|$ 解方程，再分别求解齐次线性方程组 $(\\lambda_i E - A)x = 0$ 并进行正交化与单位化。',
      examTrap:
        '二重特征值若随意取非正交的基础解系如 $(1,1,1)^{\\mathrm{T}}$ 和 $(1,0,1)^{\\mathrm{T}}$ 却忘记正交化，会导致矩阵 $Q$ 不是正交矩阵而扣掉关键步骤分。',
    },
  },
  {
    id: 'yr24-e1-1',
    courseId: 'course-eng1',
    nodeId: 'node-e1-3',
    type: 'single',
    subjectKind: 'english1',
    difficulty: 3,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    passage: PASSAGE_YR24_MICROFORESTS_Q1,
    prompt:
      'According to Paragraph 2, why have municipal engineers adjusted their fiscal expectations for pocket forests?',
    options: [
      'A. Indigenous saplings require half a century to form a dense shade canopy.',
      'B. Their localized cooling effect seldom reaches far beyond the grove boundary.',
      'C. Thermal imaging devices fail to operate accurately near asphalt plazas.',
      'D. Reflective roofing programs have become legally mandatory across European cities.',
    ],
    correctAnswer: 'B',
    explanation:
      '定位第 2 段：尽管成熟微森林内部下午气温比邻近沥青广场低 2–3 摄氏度，但冷却气流很少延伸到边界 40 米以外（rarely extends beyond forty meters from the perimeter），因此市政工程师不得不下调将其作为独立降温替代方案的财政预期。选项 B 为精准同义替换。',
  },
  {
    id: 'yr24-e1-2',
    courseId: 'course-eng1',
    nodeId: 'node-e1-4',
    type: 'single',
    subjectKind: 'english1',
    difficulty: 3,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    passage: PASSAGE_YR24_MICROFORESTS,
    prompt:
      'Which of the following best reflects the author’s conclusion about urban microforests in Paragraph 3?',
    options: [
      'A. They should replace conventional drainage infrastructure in historic city centers.',
      'B. They are fiscally indefensible because cooling gains remain strictly local.',
      'C. They perform best as one component within an integrated urban climate strategy.',
      'D. They lower soil invertebrate biodiversity compared with manicured lawn parks.',
    ],
    correctAnswer: 'C',
    explanation:
      '定位第 3 段尾句：作者明确指出政策启示既非盲目狂热也非财政否定，当微森林与透水路面、街道绿廊和建筑遮阳整合为更广泛组合（woven into a broader mosaic）时回报最高，对应 C 项。',
  },
  {
    id: 'yr24-e1-3',
    courseId: 'course-eng1',
    nodeId: 'node-e1-6',
    type: 'feynman',
    subjectKind: 'english1',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    prompt:
      '请将下列考研英语一风格长难句准确翻译成流畅汉语：\n"Although mass digitization has spared historians from traveling across continents to inspect fragile manuscripts, it has also tempted hurried researchers to mistake searchable fragments for the full institutional context in which those records were originally produced."',
    correctAnswer:
      '尽管大规模数字化使历史学家免于跨洲奔波去查阅脆弱的手稿，但它也诱使急于求成的研究者误将可检索的零散片段当作这些文献最初产生时的完整制度背景。',
    rubricKeywords: ['尽管', '大规模数字化', '免于', '手稿', '误将', '制度背景'],
    gradingRubric: [
      '准确处理让步状语从句 Although... 及短语 spare sb. from doing（使某人免于做某事）',
      '准确翻译主句动宾补结构 tempt sb. to mistake A for B（诱使某人误将 A 当作 B）',
      '准确还原定语从句 in which those records were originally produced 的修饰关系，译为前置定语或顺译分句',
      '译文忠实通顺，符合汉语学术表达习惯',
    ],
    explanation:
      '本句核心主干为 "Although mass digitization has spared historians..., it has also tempted researchers to mistake A for B"，拆解重点在于 "spare... from..." 固定搭配与句末介词前置定语从句 "in which..." 的前置重组。',
  },
  {
    id: 'yr24-bio-1',
    courseId: 'course-nju-bio',
    nodeId: 'node-bio-2',
    type: 'single',
    subjectKind: 'biology',
    difficulty: 3,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    prompt:
      '在酶促反应的反竞争性抑制（Uncompetitive inhibition）中，抑制剂仅与酶-底物复合物（ES）结合，其在 Lineweaver-Burk 双倒数图上的典型动力学特征为（ ）',
    options: [
      'A. 斜率不变，纵截距增大，横截距绝对值增大（曲线呈平行上移）',
      'B. 斜率增大，纵截距不变，横截距向右移动',
      'C. 斜率增大，纵截距增大，横截距保持不变',
      'D. 斜率减小，纵截距减小，且高浓度底物可完全逆转抑制效应',
    ],
    correctAnswer: 'A',
    explanation:
      '反竞争性抑制使表观米氏常数 $K_m^{\\mathrm{app}} = K_m / \\alpha\'$ 与表观最大速率 $V_{\\max}^{\\mathrm{app}} = V_{\\max} / \\alpha\'$ 按相同系数 $\\alpha\' = 1 + [I]/K_i\'$ 同比例下降。因此斜率 $K_m^{\\mathrm{app}}/V_{\\max}^{\\mathrm{app}} = K_m/V_{\\max}$ 保持不变，而纵截距 $1/V_{\\max}^{\\mathrm{app}}$ 与横截距绝对值 $1/K_m^{\\mathrm{app}}$ 均增大，表现为一组平行线，故选 A。',
  },
  {
    id: 'yr24-bio-2',
    courseId: 'course-nju-bio',
    nodeId: 'node-bio-3',
    type: 'short_answer',
    subjectKind: 'biology',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    prompt:
      '简述糖酵解关键限速酶磷酸果糖激酶-1（PFK-1）在肝脏中的主要别构调节物，并说明果糖-2,6-二磷酸（$\\mathrm{F\\text{-}2,6\\text{-}BP}$）如何受胰高血糖素与胰岛素拮抗调控以协调糖酵解与糖异生。',
    correctAnswer:
      'PFK-1 催化果糖-6-磷酸生成果糖-1,6-二磷酸，受高浓度 ATP 与柠檬酸别构抑制，受 AMP、ADP 及 $\\mathrm{F\\text{-}2,6\\text{-}BP}$ 别构激活。肝脏中 $\\mathrm{F\\text{-}2,6\\text{-}BP}$ 是 PFK-1 最强激活剂并同时抑制果糖-1,6-二磷酸酶（FBPase-1），由双功能酶 PFK-2/FBPase-2 控制：饥饿时胰高血糖素经 cAMP-PKA 磷酸化该双功能酶，抑制 PFK-2 并激活 FBPase-2，使 $\\mathrm{F\\text{-}2,6\\text{-}BP}$ 下降，糖酵解减弱、糖异生增强；饱食时胰岛素促进去磷酸化，使 $\\mathrm{F\\text{-}2,6\\text{-}BP}$ 升高，推动糖酵解。',
    rubricKeywords: [
      'ATP',
      '柠檬酸',
      'AMP',
      'F-2,6-BP',
      'PFK-2',
      'FBPase-1',
      '胰高血糖素',
      'PKA',
    ],
    gradingRubric: [
      '准确指出 PFK-1 的负效应物（高浓度 ATP、柠檬酸）与正效应物（AMP/ADP、果糖-2,6-二磷酸）',
      '说明 $\\mathrm{F\\text{-}2,6\\text{-}BP}$ 对 PFK-1 激活且对 FBPase-1 抑制的双向互反调节作用',
      '阐明双功能酶 PFK-2/FBPase-2 在胰高血糖素（cAMP-PKA 磷酸化）与胰岛素（蛋白磷酸酶去磷酸化）下的活性切换',
      '准确落脚到血糖稳态与避免无效循环的生理意义',
    ],
    explanation:
      'PFK-1 是糖酵解最核心的承诺步骤限速酶。南大生化常考能量荷（ATP/AMP）、TCA 反馈信号（柠檬酸）以及肝脏特有的激素级联双功能酶调控，答题必须写出 $\\mathrm{F\\text{-}2,6\\text{-}BP}$ 对糖酵解与糖异生的反向协同开关。',
  },
  {
    id: 'yr24-bio-3',
    courseId: 'course-nju-bio',
    nodeId: 'node-bio-7',
    type: 'feynman',
    subjectKind: 'biology',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    prompt:
      '大肠杆菌色氨酸操纵子（trp operon）除了经典的阻遏蛋白调控外，还存在衰减调控（Attenuation）。请用清晰逻辑阐释前导区四个互补序列（1、2、3、4 区）如何响应胞内色氨酸浓度决定转录继续或提前终止，并说明为何该机制无法直接照搬到真核细胞中。',
    correctAnswer:
      '原核细胞转录与翻译偶联。trp 操纵子前导 mRNA 编码含两个连续色氨酸密码子的前导肽（1 区）：当色氨酸匮乏时，核糖体在 1 区 Trp 密码子处停滞，覆盖 1 区从而促使 2 区与 3 区配对形成抗终止发夹，阻止 3-4 终止子形成，RNA 聚合酶继续转录下游合成酶基因；当色氨酸充足时，核糖体快速译过 1 区并遮蔽 2 区，迫使 3 区与 4 区形成后接多聚 U 尾的 $\\rho$ 非依赖性终止子发夹，导致转录提前终止。真核生物转录在细胞核内、翻译在细胞质中，二者时空分离不偶联，因而不能直接通过核糖体行进速度实时折叠新生 mRNA 发夹来实现衰减。',
    rubricKeywords: [
      '转录与翻译偶联',
      '色氨酸密码子',
      '核糖体停滞',
      '2-3',
      '3-4',
      '终止子',
      '时空分离',
    ],
    gradingRubric: [
      '点明前提条件：原核生物转录与翻译偶联，前导区 1 区含连续两个 Trp 密码子',
      '说清低色氨酸路径：核糖体停滞于 1 区 -> 2-3 抗终止发夹形成 -> 转录继续',
      '说清高色氨酸路径：核糖体顺利通过并覆盖 2 区 -> 3-4 发夹与多聚 U 构成终止子 -> 转录提前终止',
      '结合真核核膜分隔导致转录与翻译时空分离，解释衰减机制在真核中不适用的根本原因',
    ],
    explanation:
      '色氨酸操纵子衰减机制将阻遏调控（约 70 倍）与衰减调控（约 10 倍）叠加实现精细节能。复习时应紧扣「核糖体位置决定二级结构配对竞争」这一物理因果链。',
  },
  {
    id: 'yr24-pol-1',
    courseId: 'course-politics',
    nodeId: 'node-pol-2',
    type: 'single',
    subjectKind: 'politics',
    difficulty: 3,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    prompt:
      '我国在国土空间规划中严格划定生态保护红线与永久基本农田控制线，强调开发利用自然资源必须守住生态承载力阈值。这一做法在唯物辩证法上主要体现了（ ）',
    options: [
      'A. 准确把握事物的「度」，坚持适度原则防止不利质变',
      'B. 否定之否定规律决定事物只能沿直线循环前进',
      'C. 量变随时随地必然立即引起事物根本性质的飞跃',
      'D. 意识的主观能动性可以任意突破客观规律的制约',
    ],
    correctAnswer: 'A',
    explanation:
      '「度」是保持事物质的稳定性的数量界限，即事物的限度、幅度和范围。划定生态红线与承载力阈值，正是通过守住关节点、贯彻适度原则来维护生态系统的良性质态，故选 A。B、C、D 均为唯物辩证法典型错误表述。',
  },
  {
    id: 'yr24-pol-2',
    courseId: 'course-politics',
    nodeId: 'node-pol-5',
    type: 'multi',
    subjectKind: 'politics',
    difficulty: 3,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    prompt:
      '高质量发展是全面建设社会主义现代化国家的首要任务。下列关于完整、准确、全面贯彻新发展理念的表述中，正确的有（ ）',
    options: [
      'A. 创新是引领发展的第一动力，决定发展动力问题',
      'B. 协调是持续健康发展的内在要求，注重解决发展不平衡问题',
      'C. 应把追求国内生产总值单一增速最大化作为唯一评价标尺',
      'D. 绿色是永续发展的必要条件，共享是中国特色社会主义的本质要求',
    ],
    correctAnswer: ['A', 'B', 'D'],
    explanation:
      '新发展理念涵盖创新、协调、绿色、开放、共享五大维度，其中创新解决动力、协调解决不平衡、绿色解决人与自然和谐、开放解决内外联动、共享解决社会公平正义，故 A、B、D 正确；C 项「单一 GDP 增速最大化为唯一标尺」违背高质量发展要求，属于典型干扰陷阱。',
  },
  {
    id: 'yr24-pol-3',
    courseId: 'course-politics',
    nodeId: 'node-pol-3',
    type: 'short_answer',
    subjectKind: 'politics',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2024风格稳扎基础卷',
    yearTag: '2024风格',
    prompt:
      '【材料分析】某农科育种团队历经十余年田间试验，在多次杂交组合表现不稳的挫折中不断修正分子标记筛选模型，最终培育出兼具抗倒伏与高产特性的水稻新品种并在主产区稳定增产。请运用马克思主义认识论原理，分析该团队育种攻关过程体现的认识发展规律。',
    correctAnswer:
      '第一，实践是认识的来源、动力和检验真理的唯一标准：育种难题源于农业生产实践，分子标记模型的有效性最终由主产区田间稳产增产的实践结果加以检验。第二，认识具有反复性与无限性：由于客体性状遗传复杂及主客观条件限制，团队经历多次挫折与修正，体现了从实践到认识、再从认识到实践的螺旋式上升与波浪式前进。第三，真理与谬误相伴而行并在一定条件下转化：团队在失败试验中总结规律、纠偏迭代，实现了由失败向成功的辩证转化。',
    rubricKeywords: [
      '实践是认识的来源',
      '检验真理的唯一标准',
      '反复性',
      '无限性',
      '螺旋式上升',
      '真理与谬误',
    ],
    gradingRubric: [
      '指出实践决定认识：实践是认识的来源、发展动力以及检验认识真理性的唯一标准',
      '分析认识过程的反复性与无限性，结合多次田间试验修正模型阐释波浪式前进与螺旋式上升',
      '点明真理与谬误的辩证关系：失败挫折为发现正确育种规律提供必要条件，须坚持理论与实践具体的历史的统一',
    ],
    explanation:
      '马原认识论材料题的标准高分结构为「原理定位 + 结合材料展开 + 方法论落点」。围绕实践决定认识、认识反复性无限性以及真理谬误转化三层分点作答即可拿稳高分。',
  },
];

// ============================================================================
// Pack 2: 2025 风格压轴综合卷 (12 题)
// ============================================================================

const YR25_QUESTIONS: Question[] = [
  {
    id: 'yr25-m2-1',
    courseId: 'course-math2',
    nodeId: 'node-m2-2',
    type: 'single',
    subjectKind: 'math2',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    prompt:
      '设函数 $f(x) = \\begin{cases} x^{\\alpha}\\sin\\frac{1}{x}, & x \\neq 0 \\\\ 0, & x = 0 \\end{cases}$，若导函数 $f\'(x)$ 在 $x = 0$ 处存在且连续，则实常数 $\\alpha$ 的取值范围是（ ）',
    options: [
      'A. $\\alpha > 0$',
      'B. $\\alpha > 1$',
      'C. $\\alpha \\ge 2$',
      'D. $\\alpha > 2$',
    ],
    correctAnswer: 'D',
    explanation:
      '先求 $f\'(0) = \\lim_{x \\to 0} \\frac{x^{\\alpha}\\sin(1/x)}{x} = \\lim_{x \\to 0} x^{\\alpha - 1}\\sin\\frac{1}{x}$，其存在且等于 $0$ 的充要条件为 $\\alpha > 1$。再对 $x \\neq 0$ 求导得 $f\'(x) = \\alpha x^{\\alpha - 1}\\sin\\frac{1}{x} - x^{\\alpha - 2}\\cos\\frac{1}{x}$。要使 $\\lim_{x \\to 0} f\'(x) = f\'(0) = 0$，必须满足 $\\alpha - 2 > 0$，即 $\\alpha > 2$（当 $\\alpha = 2$ 时 $-\\cos(1/x)$ 振荡无极限）。故选 D。',
    multiSolution: {
      fastTrick:
        '牢记振荡函数 $x^{\\alpha}\\sin(1/x)$ 的阶数口诀：连续需 $\\alpha>0$，可导需 $\\alpha>1$，导函数连续需 $\\alpha>2$，每多求导或要求导数连续一次指数下界递增 $1$。',
      standardMethod:
        '分别用导数定义计算 $f\'(0)$，再求 $x\\neq 0$ 处的 $f\'(x)$ 并检验 $\\lim_{x\\to 0}f\'(x) = f\'(0)$ 的充要条件。',
      examTrap:
        '极易误以为 $\\alpha = 2$ 时导函数也连续而错选 C，忘记求导法则对 $\\sin(1/x)$ 复合求导会多乘出 $-\\frac{1}{x^2}$ 因子。',
    },
  },
  {
    id: 'yr25-m2-2',
    courseId: 'course-math2',
    nodeId: 'node-m2-6',
    type: 'short_answer',
    subjectKind: 'math2',
    difficulty: 5,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    prompt:
      '已知连续函数 $y(x)$ 对一切实数 $x$ 满足积分方程 $y(x) + \\int_{0}^{x} (x - t)y(t)\\,\\mathrm{d}t = e^{x} - x - 1$，求 $y(x)$ 的显式表达式。',
    correctAnswer:
      '由原方程令 $x = 0$ 得 $y(0) = 0$；拆开积分核并两边对 $x$ 求导一次得 $y\'(x) + \\int_{0}^{x} y(t)\\,\\mathrm{d}t = e^{x} - 1$，令 $x = 0$ 得 $y\'(0) = 0$；再次求导得二阶常系数非齐次微分方程 $y\'\'(x) + y(x) = e^{x}$。通解为 $y(x) = C_1\\cos x + C_2\\sin x + \\frac{1}{2}e^{x}$，代入初值解得 $C_1 = C_2 = -\\frac{1}{2}$，故 $y(x) = \\frac{1}{2}(e^{x} - \\cos x - \\sin x)$。',
    rubricKeywords: [
      'y(0) = 0',
      "y'(0) = 0",
      "y''(x) + y(x) = e^x",
      '\\frac{1}{2}e^x',
      '\\cos x',
      '\\sin x',
    ],
    gradingRubric: [
      '将 $\\int_{0}^{x}(x-t)y(t)\\,\\mathrm{d}t$ 拆分为 $x\\int_{0}^{x}y(t)\\,\\mathrm{d}t - \\int_{0}^{x}ty(t)\\,\\mathrm{d}t$ 后正确求一阶导并提取 $y(0)=0, y\'(0)=0$',
      '再求导化为二阶微分方程 $y\'\' + y = e^x$',
      '求出齐次通解 $C_1\\cos x + C_2\\sin x$ 与特解 $y^* = \\frac{1}{2}e^x$',
      '代入初值准确解出 $C_1 = -\\frac{1}{2}, C_2 = -\\frac{1}{2}$，给出最终表达式 $y(x) = \\frac{1}{2}(e^x - \\cos x - \\sin x)$',
    ],
    explanation:
      '含卷积核 $(x-t)$ 的变限积分方程是数二压轴常客：核心策略是先提出自由变量 $x$ 再两次求导消去积分号，同时在每次求导前从方程中顺手代入 $x=0$ 提取完整初值条件。',
    multiSolution: {
      fastTrick:
        '记住卷积导数结论 $\\frac{\\mathrm{d}}{\\mathrm{d}x}\\int_{0}^{x}(x-t)y(t)\\,\\mathrm{d}t = \\int_{0}^{x}y(t)\\,\\mathrm{d}t$，两步直达 $y\'\'+y=e^x$ 且由 $y(0)=y\'(0)=0$ 瞬间定出 $C_1=C_2=-\\frac{1}{2}$。',
      standardMethod:
        '展开 $x\\int_{0}^{x}y(t)\\,\\mathrm{d}t - \\int_{0}^{x}ty(t)\\,\\mathrm{d}t$ 逐项运用乘法求导与微积分基本定理，再按二阶常系数非齐次方程标准流程求解。',
      examTrap:
        '若未先将 $x$ 提到积分号外而直接对上限代入 $t=x$，会错误地将积分项导数算成 $0$，导致整题方向全偏。',
    },
  },
  {
    id: 'yr25-m2-3',
    courseId: 'course-math2',
    nodeId: 'node-m2-8',
    type: 'short_answer',
    subjectKind: 'math2',
    difficulty: 5,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    prompt:
      '计算二重积分 $I = \\iint_{D} \\sqrt{x^2 + y^2}\\,\\mathrm{d}x\\mathrm{d}y$，其中积分区域 $D = \\{(x, y) \\mid x^2 + y^2 \\le 2x,\\; y \\ge 0\\}$。',
    correctAnswer:
      '将区域 $D$ 化为极坐标形式：$0 \\le \\theta \\le \\frac{\\pi}{2}$，$0 \\le r \\le 2\\cos\\theta$。代入面积微元 $\\mathrm{d}x\\mathrm{d}y = r\\,\\mathrm{d}r\\mathrm{d}\\theta$，得 $I = \\int_{0}^{\\pi/2}\\mathrm{d}\\theta\\int_{0}^{2\\cos\\theta} r^2\\,\\mathrm{d}r = \\frac{8}{3}\\int_{0}^{\\pi/2}\\cos^3\\theta\\,\\mathrm{d}\\theta = \\frac{8}{3} \\cdot \\frac{2}{3} = \\frac{16}{9}$。',
    rubricKeywords: ['极坐标', '2\\cos\\theta', '\\pi/2', 'r^2', '\\frac{16}{9}'],
    gradingRubric: [
      '正确识别偏心圆 $(x-1)^2 + y^2 \\le 1$ 上半部分，写出极坐标范围 $0 \\le \\theta \\le \\frac{\\pi}{2}$ 与 $0 \\le r \\le 2\\cos\\theta$',
      '正确写出被积函数与雅可比行列式乘积 $\\sqrt{x^2+y^2}\\cdot r = r^2$',
      '先对 $r$ 积分得到 $\\frac{8}{3}\\int_{0}^{\\pi/2}\\cos^3\\theta\\,\\mathrm{d}\\theta$',
      '应用点火公式或凑微分 $\\int_{0}^{\\pi/2}(1-\\sin^2\\theta)\\,\\mathrm{d}(\\sin\\theta) = \\frac{2}{3}$，算出最终结果 $\\frac{16}{9}$',
    ],
    explanation:
      '被积函数含 $\\sqrt{x^2+y^2}$ 且边界为过原点的偏心圆，采用极坐标最为简洁。特别注意上半圆条件 $y \\ge 0$ 将角度限制在 $[0, \\frac{\\pi}{2}]$ 而非 $[-\\frac{\\pi}{2}, \\frac{\\pi}{2}]$。',
    multiSolution: {
      fastTrick:
        '极坐标下被积函数直接变成 $r^2$，径向积分出 $\\frac{8}{3}\\cos^3\\theta$ 后直接套点火公式 $I_3 = \\frac{2}{3}$，一分钟算完 $\\frac{16}{9}$。',
      standardMethod:
        '画出圆心在 $(1,0)$ 半径为 $1$ 的上半圆区域，写出极坐标累次积分并用 $\\cos^3\\theta = (1-\\sin^2\\theta)\\cos\\theta$ 逐步积分。',
      examTrap:
        '两处高频失分点：一是极坐标面积微元忘记多乘一个 $r$（误积 $r$ 而非 $r^2$）；二是忽略 $y \\ge 0$ 条件把角度写成 $[-\\frac{\\pi}{2}, \\frac{\\pi}{2}]$ 导致答案翻倍成 $\\frac{32}{9}$。',
    },
  },
  {
    id: 'yr25-e1-1',
    courseId: 'course-eng1',
    nodeId: 'node-e1-3',
    type: 'single',
    subjectKind: 'english1',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    passage: PASSAGE_YR25_SCREENING,
    prompt:
      'What unintended consequence of keyword-based resume screening is highlighted in Paragraph 2?',
    options: [
      'A. Recruiters abandoned digital hiring ledgers in favor of face-to-face interviews.',
      'B. Uniform keyword mirroring obscured differences between real skill and templated wording.',
      'C. Job postings became significantly shorter to deter automated scraping tools.',
      'D. Historical hiring records were legally sealed after field audits began.',
    ],
    correctAnswer: 'B',
    explanation:
      '定位第 2 段：求职者模仿招聘启事关键词引发标准化措辞军备竞赛，压缩了候选人文本多样性，反使算法更难区分真实业务能力与背诵套话（distinguish genuine operational mastery from rehearsed boilerplate），精准对应 B 项。',
  },
  {
    id: 'yr25-e1-2',
    courseId: 'course-eng1',
    nodeId: 'node-e1-4',
    type: 'single',
    subjectKind: 'english1',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    passage: PASSAGE_YR25_SCREENING_Q2,
    prompt:
      'Why are independent labor economists skeptical of most commercial bias audits mentioned in Paragraph 3?',
    options: [
      'A. Those audits focus solely on long-term employee retention rather than initial entry.',
      'B. Vendors refuse to include demographic pass rates in public compliance reports.',
      'C. They rarely reveal how many capable non-traditional candidates were wrongly filtered out.',
      'D. Government regulators prohibit economists from inspecting third-party scoring code.',
    ],
    correctAnswer: 'C',
    explanation:
      '定位第 3 段转折句：大多数商业合规审查仅测各群体初筛通过率是否相近，却不披露基线假阴性误杀率——即多少合格的非传统背景候选人在人类看到其作品集前就被静默淘汰（silently discarded），故选 C。',
  },
  {
    id: 'yr25-e1-3',
    courseId: 'course-eng1',
    nodeId: 'node-e1-8',
    type: 'feynman',
    subjectKind: 'english1',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    prompt:
      '【英语一 Part B 写作实战】一项针对高校研究生的调研图表显示：在文献研读中，68% 的受访者优先依赖 AI 一键摘要，仅 32% 坚持逐段精读原始论文与实验数据。请用英文写出 120–160 词的论证核心段（包含图表数据描述、深层利弊剖析与一条可落地建议）。',
    correctAnswer:
      'As illustrated in the survey chart, 68% of graduate students prioritize AI-generated summaries when reviewing literature, whereas only 32% persist in reading original papers and experimental datasets line by line. Behind this striking divergence lies the tension between immediate efficiency and durable analytical rigor. Admittedly, automated digests accelerate preliminary screening across vast publication volumes; however, over-reliance on compressed paraphrases risks severing scholars from methodological nuances, hidden control flaws, and original statistical assumptions. To harness technology without eroding academic depth, universities and researchers should adopt a tiered reading discipline: employ AI digests solely for rapid triage, while mandating full-text verification and critical annotation for every foundational study cited in one’s own research.',
    rubricKeywords: [
      '68%',
      '32%',
      'efficiency',
      'methodological',
      'over-reliance',
      'full-text',
    ],
    gradingRubric: [
      '首句准确转述图表对比数据（68% 依赖 AI 摘要 vs 32% 坚持精读原始论文与实验数据）',
      '辩证剖析双重原因：肯定快速筛选效率，同时指出脱离方法学细节与统计假设的深层隐患',
      '给出明确可落地的分层阅读建议（AI 粗筛 + 核心文献全文精读核验）',
      '句式多样、衔接自然（如 whereas / Admittedly / however / To harness...），词汇精准无中式英语硬伤',
    ],
    explanation:
      '2025 风格英语一大作文突出图画与图表数据结合及理性辩证分析。切忌一边倒全盘否定或盲目吹捧 AI，采用「数据概述 -> 效率与深度张力 -> 分层治理方案」最易稳居五档高分。',
  },
  {
    id: 'yr25-bio-1',
    courseId: 'course-nju-bio',
    nodeId: 'node-bio-4',
    type: 'single',
    subjectKind: 'biology',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    prompt:
      '向体外分离且处于活跃呼吸状态的线粒体悬浮液中（底物与 ADP 充足）先加入寡霉素（Oligomycin），随后再加入解偶联剂 2,4-二硝基苯酚（DNP），则加入 DNP 后耗氧速率与 ATP 合成速率的变化分别是（ ）',
    options: [
      'A. 耗氧速率显著恢复并升高，ATP 合成速率仍维持受抑制状态',
      'B. 耗氧速率持续维持低位不变，ATP 合成速率迅速恢复至正常水平',
      'C. 耗氧速率与 ATP 合成速率同时同步恢复至加药前水平',
      'D. 耗氧速率与 ATP 合成速率均进一步下降直至完全停止',
    ],
    correctAnswer: 'A',
    explanation:
      '寡霉素阻断 ATP 合酶的 $F_o$ 质子通道，使跨内膜质子梯度 $\\Delta p$ 无法回流，既直接停止 ATP 合成，又通过高质子势反向压力阻滞电子传递链而使耗氧下降。随后加入亲脂性质子载体 DNP，可将 $\\mathrm{H}^+$ 直接跨膜运回基质消除梯度背压，从而立刻解除电子传递链抑制使耗氧大幅上升，但能量以热能散失，ATP 合成仍不能恢复，故选 A。',
  },
  {
    id: 'yr25-bio-2',
    courseId: 'course-nju-bio',
    nodeId: 'node-bio-6',
    type: 'short_answer',
    subjectKind: 'biology',
    difficulty: 5,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    prompt:
      '简述真核细胞修复 DNA 双链断裂（DSB）的两种主要通路——同源重组（HR）与非同源末端连接（NHEJ）在细胞周期偏好、修复保真度及关键调控因子（如 53BP1 与 BRCA1、Ku70/80、RAD51）上的核心区别。',
    correctAnswer:
      '第一，细胞周期与模板依赖：HR 需要姐妹染色单体作为同源模板，主要活跃于 S 期与 G2 期，属于高保真无错修复；NHEJ 不依赖同源模板，可在整个细胞周期（尤其 G1 期占主导）快速进行，但常伴随末端小片段插入或缺失，属易错修复。第二，分子机制与通路抉择：NHEJ 由 Ku70/Ku80 异二聚体识别断裂末端并招募 DNA-PKcs 及 XRCC4-Ligase IV 直接连接，53BP1 保护 DNA 末端抑制过度切除；而进入 S/G2 期后，CDK 磷酸化激活 CtIP 并由 BRCA1 拮抗 53BP1，促使 MRN 复合物完成 5\'->3\' 末端切除产生 3\' 单链悬端，随后 RPA 被 BRCA2 协助置换为 RAD51 核蛋白丝介导链侵入与同源重组修复。',
    rubricKeywords: [
      '姐妹染色单体',
      'S/G2',
      'G1',
      'Ku70/Ku80',
      '53BP1',
      'BRCA1',
      '末端切除',
      'RAD51',
    ],
    gradingRubric: [
      '准确区分细胞周期偏好与保真度：HR 偏好 S/G2 期且高保真，NHEJ 贯穿全周期（G1 为主）且易产生小段缺失/插入',
      '指出通路选择的分子开关：53BP1 抑制末端切除偏向 NHEJ，BRCA1 与 CDK 激活 CtIP/MRN 促进 5\'->3\' 末端切除偏向 HR',
      '写清核心执行因子：NHEJ 的 Ku70/80、DNA-PKcs、Ligase IV；HR 的 RPA、BRCA2、RAD51 链侵入过程',
    ],
    explanation:
      'DSB 修复通路选择是南大分子生物学高频压轴考点，常与肿瘤发生及 PARP 抑制剂合成致死机制联合考查，务必精准对应 53BP1-NHEJ 与 BRCA1-RAD51-HR 拮抗轴。',
  },
  {
    id: 'yr25-bio-3',
    courseId: 'course-nju-bio',
    nodeId: 'node-bio-10',
    type: 'feynman',
    subjectKind: 'biology',
    difficulty: 5,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    prompt:
      '【南大实验设计压轴】RNA-seq 发现敲除某核内转录因子 TF-X 后，下游耐盐基因 Gene-Y 的 mRNA 水平骤降 80%。请你设计一套严谨的实验方案，验证「TF-X 通过直接结合 Gene-Y 启动子区特定顺式作用元件（Motif-M）激活其转录」这一科学假说（须写明核心实验技术、阳/阴性对照与预期结果判读）。',
    correctAnswer:
      '科学假说：TF-X 直接结合 Gene-Y 启动子区 Motif-M 并正调控 Gene-Y 转录。实验方案分三层递进验证：第一步（体内结合验证）：开展 ChIP-qPCR，使用抗 TF-X 特异性抗体免疫沉淀染色质，以正常 IgG 为阴性对照、Gene-Y 下游无 Motif-M 基因区为非特异性位点对照、已知 TF-X 靶基因为阳性对照，检测 Motif-M 区域富集倍数显著升高。第二步（体外直接结合与特异性验证）：纯化重组 TF-X 蛋白进行 EMSA 凝胶迁移实验，设置生物素标记野生型 Motif-M 探针、过量未标记冷探针竞争组、Motif-M 核心碱基突变探针组及 TF-X 抗体超迁移组（Supershift），预期仅野生型探针出现滞后条带，冷探针可竞争减弱、突变探针条带消失且加抗体后出现超迁移带。第三步（体内功能必要性与充分性验证）：构建野生型与 Motif-M 突变型 Gene-Y 启动子驱动的双荧光素酶报告载体（Luciferase/Renilla 内参），共转染 TF-X 过表达载体或空载对照；另用 CRISPR/Cas9 在内源 Gene-Y 启动子区定点突变 Motif-M，观察内源 Gene-Y 转录是否丧失对 TF-X 的响应。',
    rubricKeywords: [
      'ChIP-qPCR',
      'IgG',
      'EMSA',
      '超迁移',
      '突变探针',
      '双荧光素酶',
      'CRISPR',
    ],
    gradingRubric: [
      '体内染色质结合证据：ChIP-qPCR 且明确设置 IgG 阴性对照与非靶区位点对照',
      '体外直接结合特异性证据：EMSA 包含冷竞争对照、顺式元件突变探针及抗体超迁移（Supershift）验证',
      '功能激活因果证据：双荧光素酶报告系统（WT vs Motif 突变启动子 + 空载对照）或内源 CRISPR 定点突变挽救实验',
      '预期结果逻辑闭环，清晰区分「相关性表达下降」与「直接结合激活」',
    ],
    explanation:
      '南大生物学实验设计压轴题评分重点在于「证据链闭环」与「严格对照」：ChIP 证明体内结合、EMSA 证明直接且序列特异结合、双荧光素酶/内源元件突变证明功能因果，三者缺一不可。',
  },
  {
    id: 'yr25-pol-1',
    courseId: 'course-politics',
    nodeId: 'node-pol-4',
    type: 'single',
    subjectKind: 'politics',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    prompt:
      '某资本主义企业预付总资本为 $1000$ 万元，资本有机构成 $c:v = 4:1$，剩余价值率 $m\' = 150\\%$，假定全部资本一年周转一次，则该企业一年获得的剩余价值量和利润率分别为（ ）',
    options: [
      'A. $300$ 万元，$30\\%$',
      'B. $200$ 万元，$20\\%$',
      'C. $300$ 万元，$37.5\\%$',
      'D. $150$ 万元，$15\\%$',
    ],
    correctAnswer: 'A',
    explanation:
      '由总资本 $c + v = 1000$ 万元及 $c:v = 4:1$，解得不变资本 $c = 800$ 万元、可变资本 $v = 200$ 万元。剩余价值量 $m = v \\cdot m\' = 200 \\times 150\\% = 300$ 万元；利润率 $p\' = \\frac{m}{c + v} = \\frac{300}{1000} = 30\\%$，故选 A（切勿把分母误算作不变资本 $c = 800$ 而错选 C）。',
  },
  {
    id: 'yr25-pol-2',
    courseId: 'course-politics',
    nodeId: 'node-pol-6',
    type: 'multi',
    subjectKind: 'politics',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    prompt:
      '1935 年 1 月召开的遵义会议是党的历史上一个生死攸关的转折点。关于遵义会议的历史作用与边界，下列说法正确的有（ ）',
    options: [
      'A. 集中解决了当时具有决定意义的军事问题和组织问题',
      'B. 事实上确立了毛泽东同志在党中央和红军的领导地位',
      'C. 开启了党独立自主解决中国革命实际问题的新阶段',
      'D. 在全党范围内彻底清算了王明教条主义的思想路线根源',
    ],
    correctAnswer: ['A', 'B', 'C'],
    explanation:
      '遵义会议处在长征紧张行军环境中，集中解决的是当时最紧迫的军事问题和组织问题，事实上确立了毛泽东在党中央和红军的领导地位，挽救了党、红军和中国革命，A、B、C 正确；在全党系统清算教条主义思想路线根源是在延安整风运动时期完成的，D 项时间与历史边界错误。',
  },
  {
    id: 'yr25-pol-3',
    courseId: 'course-politics',
    nodeId: 'node-pol-2',
    type: 'short_answer',
    subjectKind: 'politics',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2025风格压轴综合卷',
    yearTag: '2025风格',
    prompt:
      '【材料分析】在推进能源绿色低碳转型过程中，西部风光富集地区重点布局大型清洁能源基地与储能通道，而东部工业密集区则以电网柔性调峰与传统产线节能技改为主，避免「一刀切」式减碳影响产业链安全。请结合唯物辩证法矛盾学说分析上述部署蕴含的哲学智慧。',
    correctAnswer:
      '第一，矛盾普遍性与特殊性辩证统一原理：绿色低碳转型是全国共同面对的普遍任务，但东西部资源禀赋与产业结构各具特殊性，必须坚持具体问题具体分析，把普遍要求与地方实际结合起来，反对「一刀切」。第二，矛盾的主次方面与两点论、重点论相统一：在保障产业链安全稳定与推动减碳降耗之间统筹兼顾，既抓牢能源结构转型这一主要方向，又妥善防范短期保供风险。第三，坚持系统观念与联系发展观点，通过西电东送与区域协同实现整体最优。',
    rubricKeywords: [
      '普遍性与特殊性',
      '具体问题具体分析',
      '两点论',
      '重点论',
      '主要矛盾',
      '系统观念',
    ],
    gradingRubric: [
      '运用矛盾普遍性与特殊性辩证关系原理，点出具体问题具体分析、反对「一刀切」的方法论依据',
      '运用矛盾不平衡性（主次矛盾/两点论与重点论统一），阐释减碳转型与能源产业链安全的辩证统筹',
      '紧密扣合东西部差异化布局材料，语言规范凝练',
    ],
    explanation:
      '凡材料中出现「因地制宜」「反对一刀切」「统筹安全与发展」等关键词，均优先定位唯物辩证法矛盾特殊性及两点论、重点论相统一原理。',
  },
];

// ============================================================================
// Pack 3: 2026 风格交叉创新卷 (12 题)
// ============================================================================

const YR26_QUESTIONS: Question[] = [
  {
    id: 'yr26-m2-1',
    courseId: 'course-math2',
    nodeId: 'node-m2-10',
    type: 'single',
    subjectKind: 'math2',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    prompt:
      '设 $A$ 为 $4 \\times 3$ 实矩阵，$B$ 为 $3 \\times 4$ 实矩阵，已知矩阵的秩 $r(A) = 2$，$r(B) = 3$，则乘积矩阵 $AB$ 的秩 $r(AB)$ 必然满足（ ）',
    options: [
      'A. $r(AB) = 1$',
      'B. $r(AB) = 2$',
      'C. $r(AB) = 3$',
      'D. $1 \\le r(AB) \\le 2$',
    ],
    correctAnswer: 'B',
    explanation:
      '一方面，乘积矩阵秩不超过各因子矩阵的秩：$r(AB) \\le \\min(r(A), r(B)) = 2$；另一方面，由西尔维斯特（Sylvester）秩不等式 $r(AB) \\ge r(A) + r(B) - n$（此处公共内维 $n = 3$），得 $r(AB) \\ge 2 + 3 - 3 = 2$。两面夹逼立得 $r(AB) = 2$，故选 B。',
    multiSolution: {
      fastTrick:
        '因为 $B_{3\\times 4}$ 行满秩（$r(B)=3$），右乘行满秩矩阵不改变左矩阵的秩，直接秒得 $r(AB) = r(A) = 2$。',
      standardMethod:
        '联合运用矩阵乘积秩的上下界不等式 $r(A) + r(B) - 3 \\le r(AB) \\le \\min(r(A), r(B))$ 夹逼求解。',
      examTrap:
        '仅记住上界 $r(AB) \\le \\min(r(A), r(B))$ 却忽略下界（或把内维 $n=3$ 误代成外维 $4$）会导致错选 D。',
    },
  },
  {
    id: 'yr26-m2-2',
    courseId: 'course-math2',
    nodeId: 'node-m2-7',
    type: 'short_answer',
    subjectKind: 'math2',
    difficulty: 5,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    prompt:
      '【交叉建模】某生物发酵实验室拟定制一个无盖圆柱形培养罐（底面半径 $r > 0$，高 $h > 0$），要求容积恒为 $V = 16\\pi$。若底面耐压板材单位面积造价是侧壁的 $2$ 倍，请用拉格朗日乘数法求总造价最低时的最优尺寸 $(r, h)$ 及对应最小折算面积指标 $S = 2\\pi r^2 + 2\\pi rh$。',
    correctAnswer:
      '约束条件为 $\\pi r^2 h = 16\\pi$，即 $r^2 h = 16$。构造拉格朗日函数 $L(r, h, \\lambda) = 2\\pi r^2 + 2\\pi rh + \\lambda(r^2 h - 16)$。令偏导为零：$L_r = 4\\pi r + 2\\pi h + 2\\lambda rh = 0$，$L_h = 2\\pi r + \\lambda r^2 = 0$。由 $r > 0$ 得 $\\lambda = -\\frac{2\\pi}{r}$，代入前式得 $4\\pi r - 2\\pi h = 0 \\Rightarrow h = 2r$。代回约束 $2r^3 = 16$ 得唯一驻点 $r = 2,\\; h = 4$，对应最小折算面积 $S_{\\min} = 2\\pi(4) + 2\\pi(2)(4) = 24\\pi$。',
    rubricKeywords: [
      'r^2 h = 16',
      '拉格朗日',
      'h = 2r',
      'r = 2',
      'h = 4',
      '24\\pi',
    ],
    gradingRubric: [
      '正确建立目标函数 $S(r,h) = 2\\pi r^2 + 2\\pi rh$ 与等式约束 $r^2 h = 16$',
      '正确构造拉格朗日函数 $L(r,h,\\lambda)$ 并列出三个一阶偏导方程',
      '消去乘子 $\\lambda = -\\frac{2\\pi}{r}$ 得到关键比例关系 $h = 2r$，解出唯一正驻点 $(r, h) = (2, 4)$',
      '结合边界趋于正无穷说明该唯一驻点为全局最小值，并准确算出 $S_{\\min} = 24\\pi$',
    ],
    explanation:
      '几何优化建模题的关键是将文字造价比例准确折算进目标函数系数，并在求出唯一驻点后说明最小值的存在性（$r\\to 0^+$ 或 $r\\to +\\infty$ 时 $S\\to +\\infty$）。',
    multiSolution: {
      fastTrick:
        '用三元均值不等式验证：$S = 2\\pi r^2 + \\frac{16\\pi}{r} + \\frac{16\\pi}{r} \\ge 3\\sqrt[3]{2\\pi r^2 \\cdot \\frac{16\\pi}{r} \\cdot \\frac{16\\pi}{r}} = 3\\sqrt[3]{512\\pi^3} = 24\\pi$，取等条件 $2\\pi r^2 = \\frac{16\\pi}{r} \\Rightarrow r=2, h=4$，10 秒核验答案无误。',
      standardMethod:
        '严格按题干要求列出拉格朗日乘数法偏导方程组消元求解并补写极值唯一性说明。',
      examTrap:
        '注意题干「无盖」且底面造价为侧壁 $2$ 倍，切勿再额外乘 $2$ 当作有盖圆柱误写成 $4\\pi r^2$。',
    },
  },
  {
    id: 'yr26-m2-3',
    courseId: 'course-math2',
    nodeId: 'node-m2-3',
    type: 'feynman',
    subjectKind: 'math2',
    difficulty: 5,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    prompt:
      '设函数 $f(x)$ 在闭区间 $[0, 1]$ 上连续，在开区间 $(0, 1)$ 内可导，且满足 $f(1) = 0$ 及 $\\int_{0}^{1} e^{x}f(x)\\,\\mathrm{d}x = 0$。证明：存在 $\\xi \\in (0, 1)$，使得 $f\'(\\xi) + f(\\xi) = 0$。',
    correctAnswer:
      '第一步，构造变上限积分函数 $G(x) = \\int_{0}^{x} e^{t}f(t)\\,\\mathrm{d}t$，则 $G(x)$ 在 $[0, 1]$ 连续、在 $(0, 1)$ 可导，且 $G(0) = 0$，$G(1) = \\int_{0}^{1} e^{x}f(x)\\,\\mathrm{d}x = 0$。由罗尔定理存在 $c \\in (0, 1)$ 使得 $G\'(c) = e^{c}f(c) = 0$。第二步，构造辅助函数 $H(x) = e^{x}f(x)$，其在 $[c, 1]$ 连续、在 $(c, 1)$ 可导，且 $H(c) = e^{c}f(c) = 0$，$H(1) = e^{1}f(1) = 0$。再对 $H(x)$ 在 $[c, 1]$ 上应用罗尔定理，必存在 $\\xi \\in (c, 1) \\subset (0, 1)$ 使得 $H\'(\\xi) = e^{\\xi}[f\'(\\xi) + f(\\xi)] = 0$。因为 $e^{\\xi} > 0$，故 $f\'(\\xi) + f(\\xi) = 0$，证毕。',
    rubricKeywords: [
      'G(x) = \\int',
      '罗尔定理',
      'c \\in (0, 1)',
      'H(x) = e^x f(x)',
      'e^\\xi > 0',
      "f'(\\xi) + f(\\xi) = 0",
    ],
    gradingRubric: [
      '构造变上限积分 $G(x) = \\int_0^x e^t f(t)\\,\\mathrm{d}t$ 并用罗尔定理严格证得内点 $c \\in (0, 1)$ 满足 $e^c f(c) = 0$',
      '由结论形式 $f\' + f = 0$ 反向识别积分因子 $e^x$，构造第二辅助函数 $H(x) = e^x f(x)$',
      '验证 $H(c) = H(1) = 0$ 并在 $[c, 1]$ 上再次应用罗尔定理得 $\\xi \\in (c, 1) \\subset (0, 1)$',
      '利用 $e^{\\xi} > 0$ 约去正因子，严谨导出结论 $f\'(\\xi) + f(\\xi) = 0$',
    ],
    explanation:
      '本题把积分条件与一阶线性微分形式融合：先用变上限积分加罗尔定理避免直接套积分中值定理落在端点 $c=1$ 的严谨性漏洞，再构造乘积辅助函数 $e^x f(x)$ 二次运用罗尔定理即可一气呵成。',
    multiSolution: {
      fastTrick:
        '见到 $f\'(x) + f(x) = 0$ 立刻锁定核心辅助函数 $H(x) = e^x f(x)$；见到积分等于 $0$ 立即设 $G(x) = \\int_0^x H(t)\\,\\mathrm{d}t$ 做双罗尔接力。',
      standardMethod:
        '按「变上限积分罗尔找内部零点 $c \\in (0,1)$ -> 对 $H(x)=e^x f(x)$ 在 $[c,1]$ 再用罗尔」两步书写完整证明。',
      examTrap:
        '直接写「由积分中值定理存在 $c \\in [0,1]$ 使 $e^c f(c)=0$」未排除 $c=1$ 的退化情形，考研严谨阅卷会扣 2–3 分逻辑漏洞分。',
    },
  },
  {
    id: 'yr26-e1-1',
    courseId: 'course-eng1',
    nodeId: 'node-e1-3',
    type: 'single',
    subjectKind: 'english1',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    passage: PASSAGE_YR26_PROTEIN_AI,
    prompt:
      'According to Paragraph 2, what limits current static structure predictors when modeling regulatory proteins?',
    options: [
      'A. Public databases contain too few amino-acid sequences of single-domain enzymes.',
      'B. Their training data mainly reflect crystallized ground states rather than shifting transient conformations.',
      'C. X-ray crystallography cannot achieve atomic resolution below five angstroms.',
      'D. Post-translational phosphorylation permanently eliminates allosteric loops.',
    ],
    correctAnswer: 'B',
    explanation:
      '定位第 2 段末句：由于训练语料绝大多数偏向公共数据库中已结晶的基态结构（crystallized ground states），静态预测模型难以对竞争性瞬时构象（transient conformations）的相对自由能排序，对应 B 项。',
  },
  {
    id: 'yr26-e1-2',
    courseId: 'course-eng1',
    nodeId: 'node-e1-4',
    type: 'single',
    subjectKind: 'english1',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    passage: PASSAGE_YR26_PROTEIN_AI_Q2,
    prompt:
      'How does the author view the future relationship between generative protein models and wet-lab biochemists?',
    options: [
      'A. Generative algorithms will soon replace microfluidic turnover assays completely.',
      'B. Wet-lab validation will remain isolated from computational design libraries.',
      'C. Iterative feedback between computational proposals and empirical measurements will strengthen both.',
      'D. Pharmaceutical teams should halt AI structure modeling until buffer standards are unified.',
    ],
    correctAnswer: 'C',
    explanation:
      '定位第 4 段：作者强调新一代生成模型并非淘汰实验生化学家，而是在「算法设计精简突变库 -> 微流控实测催化周转率 -> 实验数据回灌再训练」的闭环迭代中发挥最大价值，对应 C 项。',
  },
  {
    id: 'yr26-e1-3',
    courseId: 'course-eng1',
    nodeId: 'node-e1-7',
    type: 'feynman',
    subjectKind: 'english1',
    difficulty: 3,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    prompt:
      '【英语一 Part A 应用文】假设你是南京大学生命科学学院研究生会学术部成员 Li Ming，拟于下月举办一场「AI 辅助定量生物学」跨学科青年研讨会。请给来访学者 Professor Miller 写一封约 100 词的英文邀请函，说明会议主题、时间安排与诚挚期待。',
    correctAnswer:
      'Dear Professor Miller,\n\nOn behalf of the Graduate Student Union at the School of Life Sciences, I am writing to cordially invite you to deliver a keynote talk at our upcoming interdisciplinary seminar on AI-Assisted Quantitative Biology.\n\nThe seminar is scheduled for 2:00 p.m. on November 15 in Lecture Hall 204. Given your pioneering research on computational protein dynamics, we would be honored if you could share a 30-minute presentation followed by a brief question-and-answer session with our graduate students. We will gladly coordinate local accommodation and campus reception.\n\nPlease let us know at your earliest convenience whether your schedule permits. We eagerly look forward to your favorable reply.\n\nYours sincerely,\nLi Ming',
    rubricKeywords: [
      'Dear Professor Miller',
      'invite',
      'AI-Assisted Quantitative Biology',
      'schedule',
      'Yours sincerely',
      'Li Ming',
    ],
    gradingRubric: [
      '书信格式完整规范（得体称呼 Dear Professor Miller + 落款 Yours sincerely, Li Ming）',
      '首段交代身份与邀请目的，点明跨学科研讨会主题',
      '主体段给出具体时间、地点及 30 分钟主旨报告与问答安排，语气礼貌得体',
      '尾段礼貌请求回复，词数控制在 90–130 词，无语法拼写错误',
    ],
    explanation:
      '考研英语一小作文（Part A）重点考查格式完备、要点零遗漏与语域礼貌得体。邀约类信函按「身份与来意 -> 时间地点与报告安排 -> 接待诚意与期待回复」三段展开最稳妥。',
  },
  {
    id: 'yr26-bio-1',
    courseId: 'course-nju-bio',
    nodeId: 'node-bio-8',
    type: 'single',
    subjectKind: 'biology',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    prompt:
      '真核细胞泛素化修饰可通过泛素分子上不同赖氨酸残基连接形成多聚泛素链，从而编码迥异的蛋白质命运信号。下列关于 K48 链与 K63 链主要生物学功能的对应关系，正确的是（ ）',
    options: [
      'A. K48 多聚泛素链主要引导底物进入 26S 蛋白酶体降解；K63 链多参与 DNA 损伤修复招募与信号转导等非降解调控',
      'B. K63 多聚泛素链是 26S 蛋白酶体识别降解的唯一经典信号；K48 链仅用于组蛋白表观激活',
      'C. 泛素连接酶 E1 直接决定底物特异性并将泛素链共价连接至靶蛋白赖氨酸残基',
      'D. 泛素-蛋白酶体系统降解靶蛋白过程完全不需要消耗 ATP，也不依赖去泛素化酶回收泛素',
    ],
    correctAnswer: 'A',
    explanation:
      'K48 连接的多聚泛素链（通常 $\\ge 4$ 个泛素分子）是靶蛋白被 26S 蛋白酶体 19S 调节颗粒识别并耗能降解的经典信号；而 K63 连接的多聚泛素链构象较伸展，主要作为分子支架参与信号转导（如 NF-$\\kappa$B）、DNA 损伤应答及内吞分选等非降解过程。决定底物特异性的是 E3 泛素连接酶而非 E1，且蛋白酶体解折叠降解依赖 ATP，故选 A。',
  },
  {
    id: 'yr26-bio-2',
    courseId: 'course-nju-bio',
    nodeId: 'node-bio-9',
    type: 'short_answer',
    subjectKind: 'biology',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    prompt:
      '简述哺乳动物细胞 G1/S 限制点中 pRb-E2F 轴如何控制 DNA 复制启动，并说明当 G1 期遭遇 DNA 损伤时 p53-p21 通路如何紧急叫停细胞周期以维护基因组稳定。',
    correctAnswer:
      '正常增殖信号下，生长因子诱导 Cyclin D 表达并激活 CDK4/6，对视网膜母细胞瘤蛋白 pRb 进行初步磷酸化，随后 Cyclin E-CDK2 对 pRb 高度磷酸化使其构象改变并释放转录因子 E2F；游离 E2F 激活 DNA 聚合酶、胸苷激酶及 Cyclin E/A 等 S 期必需基因转录，推动细胞跨越限制点进入 S 期。当 G1 期发生 DNA 损伤时，ATM/ATR-CHK2/CHK1 激酶级联磷酸化并稳定抑癌蛋白 p53（阻断 MDM2 介导的泛素化降解）；活化的 p53 作为转录因子诱导 CDK 抑制蛋白 p21（CDKN1A）表达，p21 直接结合并抑制 Cyclin E-CDK2 与 Cyclin D-CDK4/6 活性，使 pRb 维持低磷酸化状态继续钳制 E2F，从而将细胞阻滞在 G1 期以留出 DNA 修复窗口（若损伤不可逆则转而诱导 Bax/PUMA 触发凋亡）。',
    rubricKeywords: [
      'Cyclin D',
      'CDK4/6',
      'pRb',
      'E2F',
      'ATM',
      'p53',
      'MDM2',
      'p21',
    ],
    gradingRubric: [
      '写清正常进入 S 期路径：Cyclin D-CDK4/6 与 Cyclin E-CDK2 磷酸化 pRb -> 释放 E2F -> 激活 S 期基因转录',
      '写清 DNA 损伤感应与 p53 稳定机制：ATM/ATR 磷酸化稳定 p53，摆脱 MDM2 降解',
      '写清周期阻滞执行环节：p53 转录激活 p21 -> 抑制 G1 期 Cyclin-CDK -> pRb 保持低磷酸化继续结合 E2F -> G1 期阻滞',
    ],
    explanation:
      'G1/S 检验点是细胞生物学与肿瘤分子机理的交汇核心，回答时需清晰呈现「磷酸化态切换（pRb 低磷酸化抑 E2F vs 高磷酸化释 E2F）」与「p53-p21 紧急刹车」两条主链。',
  },
  {
    id: 'yr26-bio-3',
    courseId: 'course-nju-bio',
    nodeId: 'node-bio-5',
    type: 'feynman',
    subjectKind: 'biology',
    difficulty: 5,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    prompt:
      '【糖脂代谢交叉整合】长时间饥饿（48 小时以上）状态下，人体肝脏线粒体为何会大量生成酮体（乙酰乙酸、$\\beta$-羟丁酸）并向大脑等肝外组织输出，而肝脏自身却不能氧化利用酮体？请串联激素信号、CPT-1 调控、草酰乙酸分流与关键酶分布进行完整阐释。',
    correctAnswer:
      '第一，上游脂解与进入线粒体加速：饥饿时胰高血糖素升高、胰岛素下降，激活脂肪组织激素敏感性脂肪酶（HSL）动员大量游离脂肪酸入肝；同时肝内 AMPK 活化与 PKA 作用抑制乙酰 CoA 羧化酶（ACC），使丙二酰 CoA 浓度骤降，解除其对肉碱棕榈酰转移酶-1（CPT-1）的别构抑制，长链脂酰 CoA 大量进入线粒体进行 $\\beta$-氧化，生成过量乙酰 CoA 与 NADH。第二，TCA 循环相对受限与乙酰 CoA 分流：为维持血糖，肝脏线粒体中大量草酰乙酸（OAA）被优先抽调用于糖异生，且高比例 $\\mathrm{NADH/NAD^+}$ 抑制柠檬酸合酶与异柠檬酸脱氢酶，导致过剩乙酰 CoA 无法全部进入 TCA 循环，转而经 HMG-CoA 合酶等通路大量缩合生成酮体。第三，肝内不能自用的酶学原因：肝脏缺乏将乙酰乙酸重新活化为乙酰乙酰 CoA 所需的关键酶——琥珀酰 CoA 转硫酶（SCOT，又称 $\\beta$-酮脂酰 CoA 转移酶），因此酮体经血流输送至脑、心肌和骨骼肌后方被氧化供能，从而显著节约肌肉蛋白质分解。',
    rubricKeywords: [
      '胰高血糖素',
      '丙二酰 CoA',
      'CPT-1',
      '草酰乙酸',
      '糖异生',
      'HMG-CoA',
      '琥珀酰 CoA 转硫酶',
    ],
    gradingRubric: [
      '说明激素信号使丙二酰 CoA 下降、解除对 CPT-1 抑制，推动脂肪酸 $\\beta$-氧化产生大量乙酰 CoA',
      '解释草酰乙酸被糖异生大量消耗与高 $\\mathrm{NADH/NAD^+}$ 抑制 TCA 循环，迫使乙酰 CoA 转向酮体合成（经 HMG-CoA 途径）',
      '点明肝脏缺乏琥珀酰 CoA 转硫酶（SCOT）这一决定「肝内生酮、肝外用酮」的关键酶分布特征',
      '指出酮体穿越血脑屏障替代部分葡萄糖供能、减少机体蛋白质消耗的适应性意义',
    ],
    explanation:
      '糖脂代谢整合是南京大学生物化学压轴题的黄金范式，核心在于打通「ACC -> 丙二酰 CoA -> CPT-1」「糖异生抽走 OAA」「SCOT 组织特异性缺失」三个逻辑节点。',
  },
  {
    id: 'yr26-pol-1',
    courseId: 'course-politics',
    nodeId: 'node-pol-1',
    type: 'single',
    subjectKind: 'politics',
    difficulty: 3,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    prompt:
      '随着生成式人工智能模型在代码编写、文献总结与科学推理辅助中展现强大能力，有人提出「大模型已经拥有与人类完全等同的自主意识」。从马克思主义唯物论视角看，该观点的根本错误在于（ ）',
    options: [
      'A. 否认人工智能在本质上是人类意识的物化与延伸，缺乏社会实践基础与价值自觉',
      'B. 否认人工智能算力在数据处理速度上可以超越人类个体记忆极限',
      'C. 认为人的意识是人脑对客观世界能动反映的产物',
      'D. 认为科学技术工具能够在实践中增强人类改造世界的能力',
    ],
    correctAnswer: 'A',
    explanation:
      '马克思主义唯物论认为，意识是自然界长期发展的产物，更是社会历史和劳动实践的产物，具有目的性、社会性与价值创造性。人工智能本质上是人类通过算法与算力对部分思维功能的模拟、物化与延伸，没有独立社会实践与自主价值情感，不能等同于人类意识，故选 A。',
  },
  {
    id: 'yr26-pol-2',
    courseId: 'course-politics',
    nodeId: 'node-pol-7',
    type: 'multi',
    subjectKind: 'politics',
    difficulty: 3,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    prompt:
      '在加快建设科技强国的进程中，青年科研人员应当恪守学术规范与法治底线。下列说法符合社会主义核心价值观与法治思维要求的有（ ）',
    options: [
      'A. 坚持实事求是与诚信立身，坚决抵制数据篡改、图片造假与学术抄袭',
      'B. 科研突破效率高于一切，可先突破伦理与数据安全红线再事后补正',
      'C. 尊重知识产权保护制度，在合法合规框架内推进原始创新与成果转化',
      'D. 增强生物安全与科技伦理意识，自觉把科技向善融入研究全流程',
    ],
    correctAnswer: ['A', 'C', 'D'],
    explanation:
      '科研诚信、知识产权法治与生物科技伦理底线是建设科技强国不可或缺的制度保障，A、C、D 正确；B 项宣扬「效率高于一切、先破底线后补正」违背法治思维与科技伦理红线，必须排除。',
  },
  {
    id: 'yr26-pol-3',
    courseId: 'course-politics',
    nodeId: 'node-pol-8',
    type: 'short_answer',
    subjectKind: 'politics',
    difficulty: 4,
    source: 'seed',
    sourceTag: '2026风格交叉创新卷',
    yearTag: '2026风格',
    prompt:
      '【时政综合分析】发展新质生产力是推动高质量发展的内在要求和重要着力点。请结合教育、科技、人才一体化部署，阐述高校基础研究与原始创新如何支撑新质生产力加快形成。',
    correctAnswer:
      '第一，新质生产力以科技创新为主导、以全要素生产率大幅提升为核心标志，具有高科技、高效能、高质量特征，其源头活力在于原创性、颠覆性科技创新。第二，教育、科技、人才是中国式现代化的基础性、战略性支撑：高校基础研究承担着从零到一突破关键核心技术瓶颈、孕育前沿交叉学科的重任，同时在科研攻关中培养造就拔尖创新人才。第三，推动创新链、产业链、资金链、人才链深度融合，畅通基础研究成果向现实生产力转化的体制机制，因地制宜培育新兴产业与未来产业，为高质量发展注入持久动能。',
    rubricKeywords: [
      '科技创新',
      '全要素生产率',
      '原创性',
      '教育、科技、人才',
      '基础研究',
      '因地制宜',
    ],
    gradingRubric: [
      '准确界定新质生产力核心特征（科技创新主导、全要素生产率提升、高科技高效能高质量）',
      '阐明教育、科技、人才三位一体协同支撑机制与高校基础研究的源头供给作用',
      '落实到产学研深度融合、打通成果转化堵点与因地制宜发展未来产业的实践路径',
    ],
    explanation:
      '时政分析题应紧扣权威关键词作答，做到「概念界定准 -> 教育科技人才协同逻辑清 -> 成果转化落点实」，兼顾理论高度与当代青年科研使命感。',
  },
];

export const MOCK_YEAR_PAPERS: MockYearPaperPack[] = [
  {
    id: 'mock-year-2024',
    year: '2024',
    title: '2024 风格稳扎基础卷',
    styleTag: '基础稳健 · 规范拿分',
    subtitle:
      '还原 2024 稳健命题基调：强化泰勒展开、对称定积分、实对称正交对角化、酶动力学与唯物辩证法核心基本功。',
    difficultyLabel: '基准难度 3.5/5',
    recommendedMinutes: 75,
    highlights: [
      '数二 3 题（极限参数 / 区间再现 / 正交对角化）',
      '英一 3 题（城市微森林精读双题 + 长难句翻译）',
      '南大生物 3 题（反竞争抑制 / PFK-1 调控 / trp 衰减）',
      '政治 3 题（适度原则 / 新发展理念多选 / 认识论分析）',
    ],
    questions: YR24_QUESTIONS,
  },
  {
    id: 'mock-year-2025',
    year: '2025',
    title: '2025 风格压轴综合卷',
    styleTag: '高区分度 · 反模板压轴',
    subtitle:
      '还原 2025 综合压轴风格：直击振荡导数连续边界、积分微分方程、偏心圆二重积分、DSB 修复与 ChIP/EMSA 实验设计。',
    difficultyLabel: '进阶难度 4.4/5',
    recommendedMinutes: 90,
    highlights: [
      '数二 3 题（导数连续阶数 / 卷积积分方程 / 偏心圆极坐标）',
      '英一 3 题（算法招聘悖论精读双题 + AI 文献图表写作）',
      '南大生物 3 题（寡霉素-DNP / HR vs NHEJ / 转录因子实验设计）',
      '政治 3 题（利润率计算 / 遵义会议边界多选 / 矛盾辩证分析）',
    ],
    questions: YR25_QUESTIONS,
  },
  {
    id: 'mock-year-2026',
    year: '2026',
    title: '2026 风格交叉创新卷',
    styleTag: '前沿交叉 · 建模新趋势',
    subtitle:
      '贴近 2026–2028 跨学科新趋势：融入生物发酵极值建模、双罗尔定理证明、AI 蛋白质结构前沿阅读与新质生产力时政。',
    difficultyLabel: '创新难度 4.3/5',
    recommendedMinutes: 90,
    highlights: [
      '数二 3 题（Sylvester 秩夹逼 / 发酵罐极值建模 / 双罗尔证明）',
      '英一 3 题（AI 蛋白结构前沿阅读双题 + 学术研讨邀请函）',
      '南大生物 3 题（K48/K63 泛素链 / pRb-p53 周期 / 糖脂酮体整合）',
      '政治 3 题（AI 与意识边界 / 科研法治多选 / 新质生产力分析）',
    ],
    questions: YR26_QUESTIONS,
  },
];

export function getMockYearPaperByYear(
  year: MockYearId
): MockYearPaperPack | undefined {
  return MOCK_YEAR_PAPERS.find((pack) => pack.year === year);
}

export function getAllMockYearQuestions(): Question[] {
  return MOCK_YEAR_PAPERS.flatMap((pack) => pack.questions);
}

const SUBJECT_COURSE_MAP: Record<FullMockSubject, string> = {
  math2_150: 'course-math2',
  english1_100: 'course-eng1',
  nju_bio_150: 'course-nju-bio',
  politics_100: 'course-politics',
};

/**
 * Build a FullMockExamPaper from a specific year pack (all 4 subjects or a single subject)
 * ready to open directly inside FullMockExamModal.
 */
export function buildFullMockPaperFromYear(
  year: MockYearId,
  subject: FullMockSubject | 'all' = 'all'
): FullMockExamPaper {
  const pack = getMockYearPaperByYear(year) ?? MOCK_YEAR_PAPERS[0];

  if (subject !== 'all') {
    const courseId = SUBJECT_COURSE_MAP[subject];
    const bench = YEAR_PAPER_BENCHMARKS[subject];
    const subjectQs = pack.questions.filter((q) => q.courseId === courseId);
    const objQs = subjectQs.filter(
      (q) => q.type === 'single' || q.type === 'multi'
    );
    const subjQs = subjectQs.filter(
      (q) => q.type !== 'single' && q.type !== 'multi'
    );

    const sections: FullMockSection[] = [];
    if (objQs.length > 0 && subjQs.length > 0) {
      const objWeight = Math.round(bench.maxScore * 0.4);
      const subjWeight = bench.maxScore - objWeight;
      sections.push(
        {
          id: `${pack.id}-${subject}-obj`,
          label: `${bench.shortTitle} · 客观精选题`,
          weightPoints: objWeight,
          questionIds: objQs.map((q) => q.id),
        },
        {
          id: `${pack.id}-${subject}-subj`,
          label: `${bench.shortTitle} · 解答与压轴题`,
          weightPoints: subjWeight,
          questionIds: subjQs.map((q) => q.id),
        }
      );
    } else {
      sections.push({
        id: `${pack.id}-${subject}-all`,
        label: `${bench.shortTitle} · 仿真套题`,
        weightPoints: bench.maxScore,
        questionIds: subjectQs.map((q) => q.id),
      });
    }

    return {
      id: `${pack.id}-${subject}`,
      subject,
      title: `${pack.title} · ${bench.shortTitle}专场`,
      examWindowLabel: `${pack.year} 仿真专场 · ${bench.window}`,
      durationMinutes: 60,
      maxScore: bench.maxScore,
      passLine: bench.passLine,
      safeLine: bench.safeLine,
      sections,
      questions: [...objQs, ...subjQs],
    };
  }

  // Full 4-subject comprehensive year paper (500-point scaled NJU Biology total)
  const overall = YEAR_PAPER_OVERALL_BENCHMARK;
  const polQs = pack.questions.filter((q) => q.courseId === 'course-politics');
  const engQs = pack.questions.filter((q) => q.courseId === 'course-eng1');
  const mathQs = pack.questions.filter((q) => q.courseId === 'course-math2');
  const bioQs = pack.questions.filter((q) => q.courseId === 'course-nju-bio');

  const sections: FullMockSection[] = [
    {
      id: `${pack.id}-sec-math2`,
      label: '模块一 · 考研数学二',
      weightPoints: 150,
      questionIds: mathQs.map((q) => q.id),
    },
    {
      id: `${pack.id}-sec-eng1`,
      label: '模块二 · 考研英语一',
      weightPoints: 100,
      questionIds: engQs.map((q) => q.id),
    },
    {
      id: `${pack.id}-sec-bio`,
      label: '模块三 · 南大生物学',
      weightPoints: 150,
      questionIds: bioQs.map((q) => q.id),
    },
    {
      id: `${pack.id}-sec-pol`,
      label: '模块四 · 考研政治',
      weightPoints: 100,
      questionIds: polQs.map((q) => q.id),
    },
  ].filter((sec) => sec.questionIds.length > 0);

  return {
    id: `${pack.id}-all-4`,
    subject: 'nju_bio_150',
    title: `${pack.title}（四科 500 分全真综合）`,
    examWindowLabel: `${pack.year} 仿真综合场 · 推荐 ${pack.recommendedMinutes}m`,
    durationMinutes: pack.recommendedMinutes,
    maxScore: overall.maxScore,
    passLine: overall.passLine,
    safeLine: overall.safeLine,
    sections,
    questions: [...mathQs, ...engQs, ...bioQs, ...polQs],
  };
}
