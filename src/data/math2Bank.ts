import type {
  Course,
  FlashcardItem,
  FormulaItem,
  FSRSCardState,
  FSRSState,
  KnowledgeNode,
  Question,
} from '../types';
import { MATH2_FORMULAS_EXTRA } from './math2FormulasExtra';

function offsetIso(daysOffset: number, hoursOffset = 0, base: Date = new Date()): string {
  const d = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + daysOffset,
    base.getHours() + hoursOffset,
    0,
    0,
    0
  );
  return d.toISOString();
}

function makeFsrs(
  stability: number,
  difficultyScore: number,
  nextReviewDays: number,
  lastReviewedDays: number | undefined,
  reps: number,
  lapses: number,
  state: FSRSCardState,
  nextReviewHours = 0
): FSRSState {
  return {
    stability,
    difficultyScore,
    nextReviewAt: offsetIso(nextReviewDays, nextReviewHours),
    lastReviewedAt: lastReviewedDays !== undefined ? offsetIso(lastReviewedDays) : undefined,
    reps,
    lapses,
    state,
  };
}

// ============================================================================
// 1. 考研数学二课程定义（高数 78% + 线代 22%）
// ============================================================================

export const MATH2_COURSE: Course = {
  id: 'course-math2',
  name: '考研数学二（高数 78% + 线代 22%）',
  shortName: '考研数学二',
  category: 'kaoyan_math',
  instructor: '基础夯实 · 28 考研主战场',
  semester: '2026.12 - 2027.12 · 28 考研全程',
  color: '#1B7F5C',
  description:
    '满分 150 分（高等数学约 78%、线性代数约 22%，不考概率论与数理统计，高数不考空间解析几何与无穷级数），决定能否稳过南京大学生物学复试线的核心拉分科目。全程主抓极限、微积分计算准确率、常微分方程、二重积分与线代矩阵/二次型网状主线。',
  examDate: '2027-12-18',
  targetMastery: 88,
  weight: 1.5,
  dailyMinutes: 120,
  createdAt: offsetIso(-14),
};

// ============================================================================
// 2. 考研数学二完整大纲 12 大核心知识节点（高数 9 + 线代 3）
// ============================================================================

export const MATH2_NODES: KnowledgeNode[] = [
  {
    id: 'node-m2-1',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    title: '函数极限与连续',
    summary:
      '吃透 7 种未定式（重点 $0/0$、$\\infty/\\infty$、$1^\\infty$、$\\infty-\\infty$）极限求法，熟练掌握乘除因子等价无穷小替换、加减项泰勒展开同阶原则、数列极限单调有界与夹逼准则及间断点分类。',
    keyPoints: [
      '乘除因子可直接等价替换；加减项替换前必须检查主部是否相消，相消时一律泰勒展开至上下同阶且系数非零',
      '$1^\\infty$ 型未定式三步法：改写为 $e^{\\lim v(x)[u(x)-1]}$，先化简 $u(x)-1$ 再求指数极限，严禁漏写底数 $e$',
      '洛必达法则三前提：$0/0$ 或 $\\infty/\\infty$ 型、去心邻域可导、导数之比极限存在（或为 $\\infty$）；含震荡因子如 $\\sin\\frac{1}{x}$ 不可盲用',
      '数列极限两大法宝：含 $n$ 项和优先夹逼准则或定积分定义 $\\lim_{n\\to\\infty}\\frac{1}{n}\\sum_{k=1}^n f(\\frac{k}{n})=\\int_0^1 f(x)\\,dx$；递推数列优先单调有界准则',
      '间断点按左右极限分类：均存在且相等为可去，存在但不相等为跳跃（第一类）；至少一侧不存在为无穷或振荡（第二类）',
    ],
    formulasOrTerms: [
      '$\\tan x - \\sin x \\sim \\frac{1}{2}x^3$',
      '$x - \\sin x \\sim \\frac{1}{6}x^3$',
      '$\\lim u(x)^{v(x)} = e^{\\lim v(x)[u(x)-1]}$',
      '$\\ln(1+x) = x - \\frac{x^2}{2} + \\frac{x^3}{3} + o(x^3)$',
    ],
    notes:
      '数二极限铁律：先化简（提非零因子、拆可存在极限项）→ 再等价/泰勒 → 最后洛必达！熟背高频三阶差：$$\\tan x - \\sin x \\sim \\frac{1}{2}x^3,\\quad x - \\sin x \\sim \\frac{1}{6}x^3,\\quad \\tan x - x \\sim \\frac{1}{3}x^3$$ 遇到变限积分作分子时，先判 $0/0$ 型再一次洛必达脱积分号；判断间断点时务必分别求 $x \\to x_0^-$ 与 $x \\to x_0^+$，尤其留意 $e^{1/x}$ 与 $\\arctan\\frac{1}{x}$ 在 $x=0$ 两侧的跳跃差异。',
    mastery: 66,
    difficulty: 4,
    estimatedMinutes: 50,
    tags: ['高数核心', '泰勒展开', '等价无穷小', '必考计算'],
    fsrs: makeFsrs(1.8, 6.4, 0, -2, 2, 1, 'review', -3),
  },
  {
    id: 'node-m2-2',
    courseId: 'course-math2',
    chapter: '高等数学 · 第2章',
    title: '导数与微分计算',
    summary:
      '夯实导数定义（含绝对值与分段点可导性判定）、高阶导数与莱布尼茨公式、隐函数求导、参数方程一二阶导、对数求导法及反函数二阶导公式。',
    keyPoints: [
      '一点处可导等价于左导数与右导数存在且相等；$f(x)=|x-a|g(x)$ 在 $x=a$ 可导 $\\iff g(a)=0$（设 $g$ 连续）',
      '导数定义拼凑：$\\lim_{h\\to 0}\\frac{f(x_0+ah)-f(x_0+bh)}{h} = (a-b)f\'(x_0)$ 成立的前提是 $f(x)$ 在 $x_0$ 处可导，否则单边或对称极限存在不能反推可导',
      '高阶导数三大路径：直接套 $n$ 阶导基本表、莱布尼茨公式 $(uv)^{(n)}=\\sum_{k=0}^n C_n^k u^{(n-k)}v^{(k)}$、泰勒展开对比 $x^n$ 系数 $\\frac{f^{(n)}(0)}{n!}$',
      '参数方程二阶导切忌漏除 $\\varphi\'(t)$：$\\frac{d^2y}{dx^2} = \\frac{d}{dt}\\left(\\frac{\\psi\'(t)}{\\varphi\'(t)}\\right)\\cdot\\frac{1}{\\varphi\'(t)}$',
      '幂指函数 $y=u(x)^{v(x)}$ 必须先改写为 $e^{v(x)\\ln u(x)}$ 或两边取自然对数再求导，严禁套用幂函数或指数函数单一求导公式',
    ],
    formulasOrTerms: [
      '$(uv)^{(n)} = \\sum_{k=0}^n C_n^k u^{(n-k)}v^{(k)}$',
      '$\\frac{d^2y}{dx^2} = \\frac{\\psi\'\'(t)\\varphi\'(t)-\\psi\'(t)\\varphi\'\'(t)}{[\\varphi\'(t)]^3}$',
      '$x\'\'(y) = -\\frac{y\'\'(x)}{[y\'(x)]^3}$',
      '$dy = f\'(x)\\,dx$',
    ],
    notes:
      '高阶导数求某点值（如 $f^{(10)}(0)$）的捷径永远是「泰勒展开比较系数」！例如求 $f(x)=x^2\\ln(1+x)$ 在 $x=0$ 处的 $n$ 阶导数，直接写出 $$x^2\\sum_{k=1}^\\infty \\frac{(-1)^{k-1}}{k}x^k$$ 令 $k+2=n$ 即可一秒读出系数。此外，参数方程二阶导与反函数二阶导是数二填空题高频送分点，务必牢记分母上的三次方 $[\\varphi\'(t)]^3$ 与 $[y\'(x)]^3$。',
    mastery: 74,
    difficulty: 3,
    estimatedMinutes: 45,
    tags: ['导数定义', '莱布尼茨公式', '参数方程二阶导'],
    fsrs: makeFsrs(3.2, 5.6, 1, -2, 3, 0, 'review'),
  },
  {
    id: 'node-m2-3',
    courseId: 'course-math2',
    chapter: '高等数学 · 第3章',
    title: '中值定理与导数应用',
    summary:
      '打通罗尔、拉格朗日、柯西与泰勒四大中值定理的辅助函数构造体系，掌握极值、最值、拐点、凹凸性、渐近线及数二独有高频考点——曲率与曲率半径。',
    keyPoints: [
      '罗尔辅助函数构造口诀：见到 $f\'(x)+kf(x)$ 乘 $e^{kx}$；见到 $f\'(x)g(x)+f(x)g\'(x)$ 还原为 $f(x)g(x)$；见到 $f\'(x)+\\varphi\'(x)f(x)$ 乘 $e^{\\varphi(x)}$',
      '双中值问题（含 $\\xi,\\eta$）拆解：同区间拆点或对同一函数在 $[a,b]$ 用拉格朗日与柯西联动，若出现 $f\'\'(\\xi)$ 优先向中点或端点作二阶泰勒展开',
      '闭区间连续函数最值必须三类点全覆盖：驻点、不可导点、区间端点；拐点必须写成二维坐标 $(x_0, f(x_0))$ 且验证 $f\'\'(x)$ 左右变号',
      '渐近线排查顺序：先垂直（无定义点或间断点极限为 $\\infty$），再水平（$x\\to\\pm\\infty$），最后斜渐近线（注意同一方向水平与斜渐近线不可共存）',
      '曲率公式为数二高频专属考点：$K=\\frac{|y\'\'|}{(1+y\'^2)^{3/2}}$，曲率半径 $R=\\frac{1}{K}$，参数方程曲率需套参数导数公式',
    ],
    formulasOrTerms: [
      '$f\'(\\xi) = \\frac{f(b)-f(a)}{b-a}$',
      '$\\frac{f(b)-f(a)}{g(b)-g(a)} = \\frac{f\'(\\xi)}{g\'(\\xi)}$',
      '$K = \\frac{|y\'\'|}{(1+y\'^2)^{3/2}},\\quad R=\\frac{1}{K}$',
      '$(e^{kx}f(x))\' = e^{kx}(f\'(x)+kf(x))$',
    ],
    notes:
      '中值定理证明题标准化思考路径：① 结论仅含一阶导且无区间端点以外常数 → 分离变量积分还原辅助函数用罗尔定理；② 结论含 $f(b)-f(a)$ 与 $g(b)-g(a)$ → 优先柯西中值定理；③ 结论含二阶导 $f\'\'(\\xi)$ → 在极值点或区间中点 $x_0=\\frac{a+b}{2}$ 展开泰勒公式：$$f(x) = f(x_0) + f\'(x_0)(x-x_0) + \\frac{f\'\'(\\xi)}{2!}(x-x_0)^2$$ 两式相减消去一阶项即可直击目标！',
    mastery: 68,
    difficulty: 5,
    estimatedMinutes: 55,
    tags: ['中值定理', '辅助函数', '曲率', '证明压轴'],
    fsrs: makeFsrs(2.1, 7.2, 0, -2, 2, 1, 'review', -1),
  },
  {
    id: 'node-m2-4',
    courseId: 'course-math2',
    chapter: '高等数学 · 第4章',
    title: '不定积分方法',
    summary:
      '系统训练不定积分四大核心技艺：第一类凑微分、第二类三角/根式/倒代换、分部积分（反对幂指三与表格法）以及有理函数部分分式拆分与三角万能代换。',
    keyPoints: [
      '分部积分 $\\int u\\,dv = uv - \\int v\\,du$ 中，$u$ 的优先级严格遵循“反（反三角）、对（对数）、幂、指、三”，幂乘指/三直接用列表分部法提速',
      '三角代换三模板：$\\sqrt{a^2-x^2}$ 令 $x=a\\sin t$；$\\sqrt{x^2+a^2}$ 令 $x=a\\tan t$；$\\sqrt{x^2-a^2}$ 令 $x=a\\sec t$，回代务必画直角三角形确认符号',
      '有理函数积分三步：假分式先多项式除法化真分式 → 分母实数域因式分解 → 待定系数拆项（重因式与二次不可约因式分子分别为 $A$ 与 $Bx+C$）',
      '三角有理式积分先试凑微分（奇次拆一配微分）与降幂公式，实在无路再上万能代换 $t=\\tan\\frac{x}{2}$',
      '不定积分结果必带任意常数 $+C$，且养成顺手求导回验被积函数的习惯，杜绝正负号与系数漏乘',
    ],
    formulasOrTerms: [
      '$\\int u\\,dv = uv - \\int v\\,du$',
      '$\\int \\frac{dx}{x^2+a^2} = \\frac{1}{a}\\arctan\\frac{x}{a} + C$',
      '$\\int \\frac{dx}{\\sqrt{x^2 \\pm a^2}} = \\ln|x+\\sqrt{x^2 \\pm a^2}| + C$',
      '$\\int \\sec x\\,dx = \\ln|\\sec x + \\tan x| + C$',
    ],
    notes:
      '不定积分是整个高数计算的发动机！见到 $\\int \\frac{dx}{x^n\\sqrt{a^2+x^2}}$ 优先倒代换 $x=\\frac{1}{t}$；见到 $\\int e^{ax}\\sin bx\\,dx$ 连续两次分部积分移项解方程，或直接背诵循环公式：$$\\int e^{ax}\\sin bx\\,dx = \\frac{e^{ax}(a\\sin bx - b\\cos bx)}{a^2+b^2} + C$$ 拆分有理分式时，对单实根优先用“遮盖留数法”直接口算系数，能省一半时间！',
    mastery: 64,
    difficulty: 4,
    estimatedMinutes: 50,
    tags: ['不定积分', '分部积分', '三角代换', '有理函数'],
    fsrs: makeFsrs(1.6, 6.8, 0, -3, 2, 1, 'relearning', -2),
  },
  {
    id: 'node-m2-5',
    courseId: 'course-math2',
    chapter: '高等数学 · 第5章',
    title: '定积分与反常积分',
    summary:
      '精通定积分几何/对称性化简、变限积分求导、区间再现公式、点火（Wallis）公式、反常积分直接计算与 $p$-积分/$q$-积分比较审敛法。',
    keyPoints: [
      '变限积分求导切忌把外层 $x$ 留在被积函数内：遇到 $\\int_0^x (x-t)f(t)\\,dt$ 必须先拆出 $x\\int_0^x f(t)\\,dt - \\int_0^x t f(t)\\,dt$ 或作换元 $u=x-t$',
      '对称区间 $[-a,a]$ 必先拆奇偶项；$[0,\\pi]$ 上 $\\int_0^\\pi x f(\\sin x)\\,dx = \\frac{\\pi}{2}\\int_0^\\pi f(\\sin x)\\,dx$ 是区间再现王牌推论',
      '点火公式（Wallis）：$\\int_0^{\\pi/2}\\sin^n x\\,dx = \\int_0^{\\pi/2}\\cos^n x\\,dx$，从 $n-1$ 隔 2 往下乘到 $1$ 或 $2$，偶数乘 $\\frac{\\pi}{2}$、奇数乘 $1$',
      '两类反常积分敛散口诀：无穷远 $\\int_a^{+\\infty}\\frac{dx}{x^p}$ 为 $p>1$ 收敛；有限瑕点 $\\int_a^b\\frac{dx}{(x-a)^q}$ 为 $q<1$ 收敛（“大无穷大、小瑕点小”）',
      '反常积分区间内部若暗藏瑕点（如 $\\int_{-1}^1 \\frac{dx}{x^2}$），绝不可直接套牛顿-莱布尼茨公式，必须以瑕点为界拆成两个反常积分分别判断！',
    ],
    formulasOrTerms: [
      '$\\frac{d}{dx}\\int_{\\varphi(x)}^{\\psi(x)} f(t)\\,dt = f(\\psi(x))\\psi\'(x) - f(\\varphi(x))\\varphi\'(x)$',
      '$\\int_a^b f(x)\\,dx = \\int_a^b f(a+b-x)\\,dx$',
      '$\\int_0^{\\pi/2}\\sin^4 x\\,dx = \\frac{3\\pi}{16}$',
      '$\\Gamma(n+1) = n!,\\quad \\Gamma\\left(\\frac{1}{2}\\right)=\\sqrt{\\pi}$',
    ],
    notes:
      '定积分提速四板斧：① 对称性消奇留偶；② 区间再现 $t=a+b-x$ 消掉孤立的 $x$ 或配对抵消分母；③ 点火公式配合 $\\int_0^\\pi \\sin^n x\\,dx = 2\\int_0^{\\pi/2}\\sin^n x\\,dx$；④ 见到 $\\int_0^{+\\infty} x^n e^{-ax}\\,dx$ 直接用 $\\Gamma$ 函数：$$\\int_0^{+\\infty} x^n e^{-ax}\\,dx = \\frac{n!}{a^{n+1}} \\quad (a>0)$$ 反常积分审敛务必先找全所有瑕点与无穷端点，逐点用等价无穷小/无穷大化为 $p$-积分或 $q$-积分。',
    mastery: 62,
    difficulty: 4,
    estimatedMinutes: 50,
    tags: ['定积分', 'Wallis公式', '区间再现', '反常积分'],
    fsrs: makeFsrs(1.5, 6.7, 0, -3, 2, 1, 'review', -4),
  },
  {
    id: 'node-m2-6',
    courseId: 'course-math2',
    chapter: '高等数学 · 第6章',
    title: '微分方程求解',
    summary:
      '构建完整的常微分方程识别与求解树：可分离变量、齐次、一阶线性、伯努利方程、两类可降阶高阶方程、二阶常系数齐次/非齐次方程及解的叠加结构。',
    keyPoints: [
      '一阶线性方程 $y\'+P(x)y=Q(x)$ 必须先化为标准型（$y\'$ 系数为 $1$），再套通解公式或乘积分因子 $\\mu(x)=e^{\\int P(x)\\,dx}$',
      '若关于 $y$ 非线性但关于 $x$ 线性（如 $\\frac{dx}{dy}+P(y)x=Q(y)$），立即互换自变量与因变量求解',
      '伯努利方程 $y\'+P(x)y=Q(x)y^n$ 两边同除 $y^n$ 后令 $z=y^{1-n}$ 即可化为一阶线性方程',
      '二阶常系数非齐次特解 $y^*=x^k Q_m(x)e^{\\lambda x}$ 中，$k$ 严格取决于 $\\lambda$ 是特征方程的非根（$k=0$）、单根（$k=1$）还是二重根（$k=2$）',
      '非齐次自由项为多项和时适用叠加原理；已知三个线性无关特解 $y_1,y_2,y_3$ 时，二阶非齐次通解为 $y=C_1(y_2-y_1)+C_2(y_3-y_1)+y_1$',
    ],
    formulasOrTerms: [
      '$y = e^{-\\int P(x)\\,dx}\\left(\\int Q(x)e^{\\int P(x)\\,dx}\\,dx + C\\right)$',
      '$r^2 + pr + q = 0$',
      '$y^* = x^k Q_m(x) e^{\\lambda x}$',
      '$y\'\' = p\\frac{dp}{dy}\\;(p=y\')$',
    ],
    notes:
      '数二微分方程三大高频坑：① $y\'\'-4y\'+4y=e^{2x}$ 特征方程 $(r-2)^2=0$ 有二重根 $r=2$，特解必须设 $$y^* = A x^2 e^{2x}$$ 漏乘 $x$ 或少乘一次 $x$ 都会导致左侧全消为零；② 自由项为 $\\cos\\omega x$ 且特征根恰为 $\\pm i\\omega$ 时，特解必须乘 $x$ 设为 $x(A\\cos\\omega x+B\\sin\\omega x)$；③ 涉及变限积分方程先两边求导化为微分方程，别忘利用原方程代入下限挖掘隐藏初值 $y(a)$！',
    mastery: 58,
    difficulty: 4,
    estimatedMinutes: 45,
    tags: ['微分方程', '特解重数', '伯努利方程', '高频大题'],
    fsrs: makeFsrs(1.4, 6.6, 0, -4, 2, 1, 'review', -5),
  },
  {
    id: 'node-m2-7',
    courseId: 'course-math2',
    chapter: '高等数学 · 第7章',
    title: '多元函数微分学',
    summary:
      '理清二元函数极限、连续、偏导存在、偏导连续与全微分五大概念逻辑链，熟练计算复合与隐函数一二阶偏导，攻克无条件极值与拉格朗日乘数法条件极值。',
    keyPoints: [
      '逻辑链铁律：偏导连续 $\\implies$ 可微 $\\implies$ 连续且偏导存在；偏导存在推不出连续，连续也推不出偏导存在',
      '定义判可微：$\\lim_{(\\Delta x,\\Delta y)\\to(0,0)}\\frac{f(x_0+\\Delta x,y_0+\\Delta y)-f(x_0,y_0)-f_x\\Delta x-f_y\\Delta y}{\\sqrt{(\\Delta x)^2+(\\Delta y)^2}}=0$，极限为 $0$ 才可微',
      '抽象复合函数求二阶偏导务必画变量树，牢记 $f\'_1, f\'_2$ 仍是原中间变量的复合函数，再次求导必用链式法则且注意乘积求导',
      '无条件极值判别：先求驻点 $f_x=f_y=0$，再算 $A=f_{xx}, B=f_{xy}, C=f_{yy}$；$AC-B^2>0$ 为极值（$A<0$ 极大，$A>0$ 极小），$AC-B^2<0$ 非极值',
      '闭区域最值 = 内部无条件驻点 + 边界条件极值（代入消元或拉格朗日乘数法 $L=f+\\lambda\\varphi$）全量比大小',
    ],
    formulasOrTerms: [
      '$dz = \\frac{\\partial z}{\\partial x}\\,dx + \\frac{\\partial z}{\\partial y}\\,dy$',
      '$\\frac{\\partial z}{\\partial x} = -\\frac{F_x}{F_z},\\quad \\frac{\\partial z}{\\partial y} = -\\frac{F_y}{F_z}$',
      '$\\Delta = AC - B^2$',
      '$L(x,y,\\lambda) = f(x,y) + \\lambda\\varphi(x,y)$',
    ],
    notes:
      '求抽象二阶偏导（如 $z=f(xy, x+y)$ 求 $\\frac{\\partial^2 z}{\\partial x\\partial y}$）最稳妥的方法是坚持使用下标数字记号 $f_1, f_2, f_{11}, f_{12}, f_{22}$ 替代模糊的 $f\'_u, f\'_v$，并写出全微分不变性来快速反解隐函数一阶偏导：$$F_x\\,dx + F_y\\,dy + F_z\\,dz = 0$$ 遇到拉格朗日乘数法解方程组时，优先按 $\\lambda$ 是否为零或变量对称性分类讨论，切忌随意同除可能为零的未知数。',
    mastery: 65,
    difficulty: 4,
    estimatedMinutes: 50,
    tags: ['多元微分', '链式法则', '条件极值', '全微分'],
    fsrs: makeFsrs(2.4, 6.2, 1, -2, 2, 0, 'review'),
  },
  {
    id: 'node-m2-8',
    courseId: 'course-math2',
    chapter: '高等数学 · 第8章',
    title: '二重积分与极坐标',
    summary:
      '数二每卷必考大题：熟练画区域草图、运用普通对称性与轮换对称性、直角坐标 $X/Y$ 型定限与交换积分次序、极坐标转换（含偏心圆）与雅可比因子 $r$。',
    keyPoints: [
      '二重积分标准化四步：画区域草图 → 判对称性/轮换对称性消项 → 选直角坐标或极坐标 → 逐层定限并核算结果正负量级',
      '极坐标转换绝对不可忘乘雅可比因子 $r$：$dx\\,dy = r\\,dr\\,d\\theta$；偏心圆 $x^2+y^2\\le 2ax$ 对应 $r\\le 2a\\cos\\theta,\\; \\theta\\in[-\\frac{\\pi}{2},\\frac{\\pi}{2}]$',
      '普通对称性：区域关于 $y$ 轴对称时，被积函数关于 $x$ 奇消偶倍；轮换对称性：区域关于 $y=x$ 对称时 $\\iint_D f(x,y)\\,d\\sigma = \\iint_D f(y,x)\\,d\\sigma$',
      '遇到被积函数原函数非初等（如 $e^{y^2}, \\frac{\\sin y}{y}, \\cos(x^2)$）时，立刻交换积分次序！',
      '被积函数含绝对值或 $\\max(x,y)$ 时，沿零点曲线或 $y=x$ 切分积分区域 $D=D_1\\cup D_2$ 去掉绝对值后再积分',
    ],
    formulasOrTerms: [
      '$\\iint_D f(x,y)\\,dx\\,dy = \\iint_{D\'} f(r\\cos\\theta, r\\sin\\theta)\\,r\\,dr\\,d\\theta$',
      '$x^2 + y^2 \\le 2ax \\iff 0 \\le r \\le 2a\\cos\\theta$',
      '$\\iint_D f(x,y)\\,d\\sigma = \\iint_D f(y,x)\\,d\\sigma$',
      '$\\iint_D 1\\,d\\sigma = S_D$',
    ],
    notes:
      '二重积分极坐标穿线定限口诀：“从极点出发射出射线，先穿入曲线为 $r$ 下限，后穿出曲线为 $r$ 上限；逆时针扫过整个区域的起始角与终止角为 $\\theta$ 上下限”。若极点在区域内部，则 $r$ 从 $0$ 积到外边界，$\\theta\\in[0,2\\pi]$；若极点在偏心圆 $x^2+y^2=2y$ 边界上，则 $\\theta\\in[0,\\pi],\\; 0\\le r\\le 2\\sin\\theta$！',
    mastery: 63,
    difficulty: 4,
    estimatedMinutes: 50,
    tags: ['二重积分', '极坐标', '交换积分次序', '数二必考'],
    fsrs: makeFsrs(2.0, 6.4, 0, -2, 2, 1, 'review', 2),
  },
  {
    id: 'node-m2-9',
    courseId: 'course-math2',
    chapter: '高等数学 · 第9章',
    title: '高数综合压轴与物理几何应用',
    summary:
      '数二高分分水岭：全面覆盖定积分几何应用（面积、旋转体体积与侧面积、弧长）、数二高频物理应用（形心/质心、变力做功、静水压力、抽水功）及综合压轴证明。',
    keyPoints: [
      '绕 $x$ 轴旋转体体积：$V_x=\\pi\\int_a^b y^2\\,dx$；绕 $y$ 轴旋转体体积优先柱壳法：$V_y=2\\pi\\int_a^b x|y|\\,dx$（要求 $0\\le a<b$）',
      '绕一般直线 $ax+by+c=0$ 旋转体体积（古尔丁定理/微元法）与旋转体侧面积：$S_x=2\\pi\\int_a^b |y|\\sqrt{1+y\'^2}\\,dx$，切勿把 $ds$ 误写成 $dx$',
      '弧长微分三形式：直角坐标 $ds=\\sqrt{1+y\'^2}\\,dx$、参数方程 $ds=\\sqrt{x\'^2+y\'^2}\\,dt$、极坐标 $ds=\\sqrt{r^2+r\'^2}\\,d\\theta$',
      '均匀平面薄片形心：$\\bar{x}=\\frac{\\iint_D x\\,d\\sigma}{\\iint_D d\\sigma},\\; \\bar{y}=\\frac{\\iint_D y\\,d\\sigma}{\\iint_D d\\sigma}$；可退化为单积分 $\\bar{x}=\\frac{\\int_a^b xy\\,dx}{\\int_a^b y\\,dx},\\; \\bar{y}=\\frac{\\frac{1}{2}\\int_a^b y^2\\,dx}{\\int_a^b y\\,dx}$',
      '微元法做物理应用（静水压力、抽水功、变力做功）关键是画坐标系标清液面深度 $h$ 与微元面积/体积 $dA/dV$，统一单位并检验量纲',
    ],
    formulasOrTerms: [
      '$V_y = 2\\pi\\int_a^b x|y|\\,dx$',
      '$S_x = 2\\pi\\int_a^b |y|\\sqrt{1+y\'^2}\\,dx$',
      '$ds = \\sqrt{r^2 + r\'^2}\\,d\\theta$',
      '$\\bar{x} = \\frac{\\iint_D x\\,d\\sigma}{S_D},\\quad \\bar{y} = \\frac{\\iint_D y\\,d\\sigma}{S_D}$',
    ],
    notes:
      '数二不考三重积分、曲线曲面积分与无穷级数，因此命题组极爱在「旋转体体积/侧面积、形心坐标、抽水功/水压力」以及“微分方程 + 几何/物理条件 + 极限/不等式”的跨章综合大题上做文章！记住柱壳法与古尔丁第二定理（旋转体体积等于截面面积乘以形心绕轴旋转一周的周长 $$V = 2\\pi \\bar{d} \\cdot S_D$$）常能把复杂旋转体体积压缩到三行算完。',
    mastery: 56,
    difficulty: 5,
    estimatedMinutes: 55,
    tags: ['几何应用', '物理应用', '柱壳法', '形心', '综合压轴'],
    fsrs: makeFsrs(1.3, 7.1, 2, -3, 1, 0, 'learning'),
  },
  {
    id: 'node-m2-10',
    courseId: 'course-math2',
    chapter: '线性代数 · 第1-2章',
    title: '行列式与矩阵的秩',
    summary:
      '打牢线代 22% 分值底座：高阶数值与抽象行列式计算技巧（加边、递推、范德蒙、拆行）、伴随矩阵与分块矩阵求逆、初等矩阵变换及矩阵秩的核心不等式群。',
    keyPoints: [
      '抽象行列式优先用矩阵乘法性质 $|AB|=|A||B|$、$|kA|=k^n|A|$、$|A^T|=|A|$ 与特征值乘积 $|A|=\\prod \\lambda_i$ 化简，切忌硬展开',
      '伴随矩阵三大铁式：$AA^*=A^*A=|A|E$、$|A^*|=|A|^{n-1}$、$(A^*)^{-1}=\\frac{A}{|A|}$；伴随矩阵的秩按 $r(A)=n, n-1, <n-1$ 分三档取 $n, 1, 0$',
      '初等矩阵牢记“左行右列”：对 $A$ 左乘初等矩阵等价于对 $A$ 做相应行变换，右乘等价于做相应列变换；乘可逆矩阵不改变矩阵的秩',
      '矩阵秩王牌不等式：$r(A)+r(B)-n \\le r(AB) \\le \\min(r(A),r(B))$；特别地，若 $AB=O$ 则 $r(A)+r(B)\\le n$；实矩阵必有 $r(A^TA)=r(AA^T)=r(A)$',
      '秩为 $1$ 矩阵必可写成列乘行 $A=\\alpha\\beta^T$，从而 $A^k=(\\beta^T\\alpha)^{k-1}A$，极大简化高次幂与特征值计算',
    ],
    formulasOrTerms: [
      '$AA^* = A^*A = |A|E,\\quad |A^*| = |A|^{n-1}$',
      '$r(A)+r(B)-n \\le r(AB) \\le \\min(r(A),r(B))$',
      '$r(A^TA) = r(AA^T) = r(A)$',
      '$A = \\alpha\\beta^T \\implies A^k = (\\beta^T\\alpha)^{k-1}A$',
    ],
    notes:
      '线代第一步必须把「矩阵的秩」当作“中枢神经”来理解：满秩 $r(A)=n \\iff |A|\\ne 0 \\iff A$ 可逆 $\\iff A$ 可表为有限个初等矩阵之积 $\\iff 0$ 不是 $A$ 的特征值。计算 $n$ 阶三对角或爪型行列式时，爪型一律将主对角线外的一行/列消零化三角，三对角一律按第一行展开建立二阶线性递推关系！',
    mastery: 71,
    difficulty: 3,
    estimatedMinutes: 45,
    tags: ['线性代数', '行列式', '伴随矩阵', '矩阵的秩'],
    fsrs: makeFsrs(3.0, 5.8, 1, -2, 3, 0, 'review'),
  },
  {
    id: 'node-m2-11',
    courseId: 'course-math2',
    chapter: '线性代数 · 第3-4章',
    title: '向量组相关性与线性方程组',
    summary:
      '贯通“向量组线性相关/无关 $\\leftrightarrow$ 方程组解的判定”双向桥梁，熟练求极大线性无关组、齐次基础解系、非齐次通解以及两方程组的公共解与同解条件。',
    keyPoints: [
      '向量组 $\\alpha_1,\\dots,\\alpha_s$ 线性相关 $\\iff$ 齐次方程 $x_1\\alpha_1+\\dots+x_s\\alpha_s=0$ 有非零解 $\\iff r(\\alpha_1,\\dots,\\alpha_s) < s$',
      '向量 $\\beta$ 可由 $\\alpha_1,\\dots,\\alpha_s$ 线性表出 $\\iff r(A)=r(A,\\beta)$；表出唯一 $\\iff r(A)=r(A,\\beta)=s$',
      '向量组等价充要条件：$r(I)=r(II)=r(I,II)$；注意仅 $r(I)=r(II)$ 不足以推出等价（必须加上可互相表出或三秩相等）',
      '齐次方程 $Ax=0$ 基础解系含 $n-r(A)$ 个线性无关解向量；非齐次方程 $Ax=b$ 有解 $\\iff r(A)=r(A,b)$，通解为“齐次通解 + 非齐次一特解”',
      '同解充要条件：$Ax=0$ 与 $Bx=0$ 同解 $\\iff r(A)=r(B)=r\\begin{pmatrix}A\\\\B\\end{pmatrix}$；公共解联立 $\\begin{pmatrix}A\\\\B\\end{pmatrix}x=0$ 或将一个通解代入另一方程',
    ],
    formulasOrTerms: [
      '$\\dim(\\text{解空间}) = n - r(A)$',
      '$r(A) = r(A,b) \\iff Ax=b\\text{ 有解}$',
      '$r(I) = r(II) = r(I,II)$',
      '$\\eta = \\eta^* + k_1\\xi_1 + \\dots + k_{n-r}\\xi_{n-r}$',
    ],
    notes:
      '解含参线性方程组大题的铁律：「只做初等行变换」把增广矩阵 $(A\\,|\\,b)$ 化为行阶梯形（绝不可随意做列变换，否则未知数次序错乱！）。对参数分类讨论时，先令系数矩阵行列式 $|A|=0$ 锁定临界参数，再逐个代入检验 $r(A)$ 与 $r(A,b)$ 是否相等。求基础解系给自由未知量赋值时，优先赋单位向量 $(1,0,\\dots,0)^T, (0,1,\\dots,0)^T$ 以保绝对线性无关。',
    mastery: 67,
    difficulty: 4,
    estimatedMinutes: 50,
    tags: ['线性代数', '线性相关', '基础解系', '同解公共解'],
    fsrs: makeFsrs(2.5, 6.1, 2, -1, 2, 0, 'review'),
  },
  {
    id: 'node-m2-12',
    courseId: 'course-math2',
    chapter: '线性代数 · 第5-6章',
    title: '特征值特征向量与二次型',
    summary:
      '收官线代压轴大题：掌握特征值与特征向量核心性质、一般矩阵相似对角化判据、实对称矩阵正交对角化（施密特正交化 + 单位化）、二次型标准形/规范形、惯性定理与正定判定。',
    keyPoints: [
      '特征值两大守恒：$\\sum_{i=1}^n\\lambda_i = \\operatorname{tr}(A)$，$\\prod_{i=1}^n\\lambda_i = |A|$；若 $A\\alpha=\\lambda\\alpha$，则 $f(A)\\alpha=f(\\lambda)\\alpha$，$A^{-1}\\alpha=\\lambda^{-1}\\alpha$',
      '矩阵 $A$ 可相似对角化的充要条件：每个 $k$ 重特征值恰对应 $k$ 个线性无关特征向量，即 $n-r(\\lambda_i E - A) = k_i$',
      '实对称矩阵黄金性质：特征值全为实数、不同特征值的特征向量必正交、必存在正交矩阵 $Q$ 使 $Q^TAQ=\\Lambda$（重特征值内部只需做施密特正交化）',
      '合同与相似区分：实对称矩阵相似 $\\iff$ 特征值完全相同；实对称矩阵合同 $\\iff$ 正负惯性指数 $(p,q)$ 相同（相似必合同，合同未必相似）',
      '实二次型 $x^TAx$ 正定五大等价条件：正惯性指数 $p=n$ $\\iff$ 全部特征值 $\\lambda_i>0$ $\\iff$ 各阶顺序主子式全 $>0$ $\\iff$ 存在可逆阵 $C$ 使 $A=C^TC$ $\\iff A$ 合同于 $E$',
    ],
    formulasOrTerms: [
      '$\\sum_{i=1}^n \\lambda_i = \\operatorname{tr}(A),\\quad \\prod_{i=1}^n \\lambda_i = |A|$',
      '$Q^T A Q = \\Lambda,\\quad Q^T Q = E$',
      '$\\beta_2 = \\alpha_2 - \\frac{(\\alpha_2,\\beta_1)}{(\\beta_1,\\beta_1)}\\beta_1$',
      '$\\Delta_1>0,\\; \\Delta_2>0,\\; \\dots,\\; \\Delta_n>0$',
    ],
    notes:
      '线代最后一道解答题几乎必考「实对称矩阵正交变换化二次型为标准形」！标准得分六步：① 写实对称矩阵 $A$（交叉项系数别忘除以 $2$！）；② 算 $|\\lambda E-A|=0$ 求特征值（优先凑行和相等或秩为 1 技巧）；③ 逐一解 $(\\lambda_i E-A)x=0$ 求特征向量；④ 若有重特征值，仅对同一特征值下的特征向量做施密特正交化；⑤ 全部单位化并按特征值顺序拼成正交矩阵 $Q$；⑥ 写明正交变换 $x=Qy$ 与标准形 $\\lambda_1 y_1^2 + \\lambda_2 y_2^2 + \\lambda_3 y_3^2$！',
    mastery: 69,
    difficulty: 5,
    estimatedMinutes: 55,
    tags: ['线性代数', '特征值', '正交对角化', '二次型', '线代压轴'],
    fsrs: makeFsrs(2.6, 6.5, 1, -2, 3, 0, 'review'),
  },
];

// ============================================================================
// 3. 考研数学二高频核心公式库（56 条基础公式 + 60 条高频易错反例/二级结论 = 116 条，latex 为纯 KaTeX 表达式）
// ============================================================================

const MATH2_BASE_FORMULAS: FormulaItem[] = [
  // --- 第1章：函数极限与连续 (12条) ---
  {
    id: 'fm-m2-1',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '两个重要极限',
    latex: '\\lim_{x \\to 0}\\frac{\\sin x}{x} = 1,\\qquad \\lim_{x \\to \\infty}\\left(1+\\frac{1}{x}\\right)^x = e',
    usageTip: '广义形式中只要框内 $\\square \\to 0$ 就有 $\\frac{\\sin\\square}{\\square} \\to 1$ 与 $(1+\\square)^{1/\\square} \\to e$。',
    pitfall: '注意趋势方向：$x \\to \\infty$ 时 $\\frac{\\sin x}{x} \\to 0$（无穷小乘有界函数），绝不可套用 $1$！',
    importance: 5,
  },
  {
    id: 'fm-m2-2',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '$1^\\infty$ 型未定式标准转化公式',
    latex: '\\lim u(x)^{v(x)} = \\exp\\!\\left(\\lim v(x)[u(x)-1]\\right)',
    usageTip: '凡遇底数趋于 $1$、指数趋于 $\\infty$，直接三步走：写 $e^{\\lim}$ → 算 $u(x)-1$ → 乘 $v(x)$ 求极限。',
    pitfall: '算出指数极限 $A$ 后切忌直接填 $A$，最终答案必须是 $e^A$！',
    importance: 5,
  },
  {
    id: 'fm-m2-3',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '一二阶常用等价无穷小总表',
    latex: '\\sin x \\sim \\tan x \\sim \\arcsin x \\sim \\arctan x \\sim \\ln(1+x) \\sim e^x-1 \\sim x,\\quad 1-\\cos x \\sim \\frac{1}{2}x^2,\\quad (1+x)^\\alpha-1 \\sim \\alpha x',
    usageTip: '在纯乘除因子中可放手整体等价替换，大幅化简分子分母后再判断阶数。',
    pitfall: '在加减项中严禁盲目替换！若替换后分子或分母主部相消为 $0$，结果必定错误。',
    importance: 5,
  },
  {
    id: 'fm-m2-4',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '高频三阶差等价无穷小',
    latex: 'x - \\sin x \\sim \\frac{1}{6}x^3,\\quad \\tan x - x \\sim \\frac{1}{3}x^3,\\quad \\tan x - \\sin x \\sim \\frac{1}{2}x^3,\\quad \\arcsin x - x \\sim \\frac{1}{6}x^3,\\quad x - \\arctan x \\sim \\frac{1}{3}x^3',
    usageTip: '记住“正弦减法 $1/6$，正切减法 $1/3$，正切减正弦 $1/2$”，选填题极限秒杀神器。',
    pitfall: '注意正负号方向：$\\sin x - x \\sim -\\frac{1}{6}x^3$，$\\arctan x - x \\sim -\\frac{1}{3}x^3$。',
    importance: 5,
  },
  {
    id: 'fm-m2-5',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '泰勒展开 ①：指数函数 $e^x$',
    latex: 'e^x = 1 + x + \\frac{x^2}{2!} + \\frac{x^3}{3!} + \\cdots + \\frac{x^n}{n!} + o(x^n)',
    usageTip: '各项系数全正、全阶次出现，处理 $e^{f(x)}$ 极限时将 $f(x)$ 整体代入 $x$ 展开。',
    pitfall: '若 $f(x)$ 不趋于 $0$（如 $e^{\\cos x}$ 在 $x\\to 0$），须先提出 $e^1$ 写成 $e\\cdot e^{\\cos x - 1}$ 再展开！',
    importance: 5,
  },
  {
    id: 'fm-m2-6',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '泰勒展开 ②：正弦函数 $\\sin x$',
    latex: '\\sin x = x - \\frac{x^3}{3!} + \\frac{x^5}{5!} + o(x^5)',
    usageTip: '奇函数仅含奇数次幂，正负交替，分母为阶乘 $3!=6, 5!=120$。',
    pitfall: '切勿把分母 $3!=6$ 与 $\\arctan x$ 的分母 $3$ 混淆！',
    importance: 5,
  },
  {
    id: 'fm-m2-7',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '泰勒展开 ③：余弦函数 $\\cos x$',
    latex: '\\cos x = 1 - \\frac{x^2}{2!} + \\frac{x^4}{4!} + o(x^4)',
    usageTip: '偶函数仅含偶数次幂，正负交替；处理 $1-\\cos x - \\frac{1}{2}x^2$ 等四阶无穷小时直接出 $-\\frac{x^4}{24}$。',
    pitfall: '计算 $1-\\cos x$ 时注意减号变号：$1-\\cos x = \\frac{x^2}{2} - \\frac{x^4}{24} + o(x^4)$。',
    importance: 5,
  },
  {
    id: 'fm-m2-8',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '泰勒展开 ④：对数函数 $\\ln(1+x)$',
    latex: '\\ln(1+x) = x - \\frac{x^2}{2} + \\frac{x^3}{3} - \\frac{x^4}{4} + o(x^4)',
    usageTip: '分母是自然数 $1,2,3,4$（无阶乘！），正负交替；求 $\\ln(1-x)$ 则各项全负。',
    pitfall: '高频笔误：把 $\\frac{x^3}{3}$ 错写成 $\\frac{x^3}{3!}=\\frac{x^3}{6}$！',
    importance: 5,
  },
  {
    id: 'fm-m2-9',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '泰勒展开 ⑤：几何级数 $\\frac{1}{1\\pm x}$',
    latex: '\\frac{1}{1-x} = 1 + x + x^2 + x^3 + o(x^3),\\qquad \\frac{1}{1+x} = 1 - x + x^2 - x^3 + o(x^3)',
    usageTip: '对 $\\frac{1}{1+x}$ 逐项积分可得 $\\ln(1+x)$，将 $x$ 换为 $x^2$ 再逐项积分可得 $\\arctan x$！',
    pitfall: '仅在 $x \\to 0$（精确收敛域 $|x|<1$）时成立，遇到 $\\frac{1}{a+x}$ 须先提出 $\\frac{1}{a}$。',
    importance: 5,
  },
  {
    id: 'fm-m2-10',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '泰勒展开 ⑥：广义二项式 $(1+x)^\\alpha$',
    latex: '(1+x)^\\alpha = 1 + \\alpha x + \\frac{\\alpha(\\alpha-1)}{2!}x^2 + \\frac{\\alpha(\\alpha-1)(\\alpha-2)}{3!}x^3 + o(x^3)',
    usageTip: '专杀根式极限（如 $\\sqrt{1+x}$ 取 $\\alpha=\\frac{1}{2}$，$\\frac{1}{\\sqrt{1+x}}$ 取 $\\alpha=-\\frac{1}{2}$）。',
    pitfall: '二阶系数分子是 $\\alpha(\\alpha-1)$ 而非 $\\alpha^2$，尤其 $\\alpha=\\frac{1}{2}$ 时为 $-\\frac{1}{8}x^2$。',
    importance: 5,
  },
  {
    id: 'fm-m2-11',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '泰勒展开 ⑦⑧：$\\tan x$、$\\arcsin x$ 与 $\\arctan x$',
    latex: '\\tan x = x + \\frac{x^3}{3} + o(x^3),\\quad \\arcsin x = x + \\frac{x^3}{6} + o(x^3),\\quad \\arctan x = x - \\frac{x^3}{3} + o(x^3)',
    usageTip: '三者均为奇函数，三阶项系数只需记正负号：$\\tan x(+\\frac{1}{3}),\\;\\arcsin x(+\\frac{1}{6}),\\;\\arctan x(-\\frac{1}{3})$。',
    pitfall: '$\\tan x$ 的五阶项是 $+\\frac{2}{15}x^5$ 而非 $\\frac{1}{5}x^5$，展开到五阶时可用 $\\frac{\\sin x}{\\cos x}$ 做长除法核验。',
    importance: 5,
  },
  {
    id: 'fm-m2-12',
    courseId: 'course-math2',
    chapter: '高等数学 · 第1章',
    name: '定积分定义求 n 项和极限',
    latex: '\\lim_{n \\to \\infty}\\frac{1}{n}\\sum_{k=1}^{n} f\\!\\left(\\frac{k}{n}\\right) = \\int_0^1 f(x)\\,dx',
    usageTip: '见到 $\\sum_{k=1}^n$ 且每项可凑出 $\\frac{1}{n}$ 与 $\\frac{k}{n}$ 的函数时，立即转化为 $[0,1]$ 上的定积分。',
    pitfall: '先看主体变化部分是否同阶：若分子分母出现次要无穷小（如 $+\\frac{1}{n^2}$），须先用夹逼准则去掉次要项再套定积分定义！',
    importance: 4,
  },

  // --- 第2章：导数与微分计算 (6条) ---
  {
    id: 'fm-m2-13',
    courseId: 'course-math2',
    chapter: '高等数学 · 第2章',
    name: '导数定义与等价差商公式',
    latex: 'f\'(x_0) = \\lim_{h \\to 0}\\frac{f(x_0+h)-f(x_0)}{h},\\qquad \\lim_{h \\to 0}\\frac{f(x_0+ah)-f(x_0+bh)}{h} = (a-b)f\'(x_0)',
    usageTip: '判定分段点或绝对值点可导性必须回退到原始左右导数定义。',
    pitfall: '差商中两个动点 $x_0+ah$ 与 $x_0+bh$ 都变动时，极限存在不能反推 $f$ 在 $x_0$ 可导（如 $f(x)=|x|$ 在 $0$ 处对称差商为 $0$ 但不可导）。',
    importance: 5,
  },
  {
    id: 'fm-m2-14',
    courseId: 'course-math2',
    chapter: '高等数学 · 第2章',
    name: '莱布尼茨高阶求导公式',
    latex: '(uv)^{(n)} = \\sum_{k=0}^{n} C_n^k\\, u^{(n-k)} v^{(k)}',
    usageTip: '遇到“多项式 $\\times$ 指数/三角/对数”求 $n$ 阶导时，必将多项式设为 $v$，求和只需展开有限项（$k=0,1,2$）。',
    pitfall: '组合数 $C_n^0=1, C_n^1=n, C_n^2=\\frac{n(n-1)}{2}$，注意 $v^{(0)}=v$ 不要误求一次导。',
    importance: 5,
  },
  {
    id: 'fm-m2-15',
    courseId: 'course-math2',
    chapter: '高等数学 · 第2章',
    name: '常用初等函数 n 阶导数表',
    latex: '(\\sin(ax+b))^{(n)} = a^n\\sin\\!\\left(ax+b+\\frac{n\\pi}{2}\\right),\\qquad \\left(\\frac{1}{ax+b}\\right)^{(n)} = \\frac{(-1)^n n!\\,a^n}{(ax+b)^{n+1}}',
    usageTip: '分式有理函数求 $n$ 阶导先拆成部分分式再套公式；$\\ln(ax+b)$ 的 $n$ 阶导等价于先求一阶导化为 $\\frac{a}{ax+b}$ 再求 $n-1$ 阶导。',
    pitfall: '复合常数系数 $a^n$ 极易遗漏，尤其 $a=-1$ 时会出现额外 $(-1)^n$。',
    importance: 4,
  },
  {
    id: 'fm-m2-16',
    courseId: 'course-math2',
    chapter: '高等数学 · 第2章',
    name: '参数方程一阶与二阶导数公式',
    latex: '\\frac{dy}{dx} = \\frac{\\psi\'(t)}{\\varphi\'(t)},\\qquad \\frac{d^2y}{dx^2} = \\frac{\\psi\'\'(t)\\varphi\'(t) - \\psi\'(t)\\varphi\'\'(t)}{[\\varphi\'(t)]^3}',
    usageTip: '记过程比死背更稳：先算出 $\\frac{dy}{dx}=g(t)$，再算 $\\frac{g\'(t)}{\\varphi\'(t)}$ 即可。',
    pitfall: '90% 的失分点是只算了 $\\frac{d}{dt}(\\frac{dy}{dx})$ 而忘记再除以 $x\'(t)=\\varphi\'(t)$！',
    importance: 5,
  },
  {
    id: 'fm-m2-17',
    courseId: 'course-math2',
    chapter: '高等数学 · 第2章',
    name: '隐函数一阶求导公式与对数求导法',
    latex: 'F(x,y)=0 \\implies \\frac{dy}{dx} = -\\frac{F_x}{F_y},\\qquad (u^v)\' = u^v\\!\\left(v\'\\ln u + \\frac{v\\,u\'}{u}\\right)',
    usageTip: '连乘连除及幂指函数求导直接两边取 $\\ln|y|$ 化为加减再求导；隐函数求某点二阶导直接对方程两边求导后立即代点数值。',
    pitfall: '公式 $\\frac{dy}{dx}=-\\frac{F_x}{F_y}$ 前面的负号切勿漏掉，且须满足 $F_y \\ne 0$。',
    importance: 4,
  },
  {
    id: 'fm-m2-18',
    courseId: 'course-math2',
    chapter: '高等数学 · 第2章',
    name: '反函数一阶与二阶导数公式',
    latex: 'x\'(y) = \\frac{1}{y\'(x)},\\qquad x\'\'(y) = -\\frac{y\'\'(x)}{[y\'(x)]^3}',
    usageTip: '遇到“设 $x=\\varphi(y)$ 是 $y=f(x)$ 的反函数，求 $\\varphi\'\'(y_0)$”直接套公式，先由 $y_0$ 反解对应 $x_0$。',
    pitfall: '切勿把 $x\'\'(y)$ 错记为 $\\frac{1}{y\'\'(x)}$！记住负号和分母的三次方 $[y\'(x)]^3$。',
    importance: 4,
  },

  // --- 第3章：中值定理与导数应用 (6条) ---
  {
    id: 'fm-m2-19',
    courseId: 'course-math2',
    chapter: '高等数学 · 第3章',
    name: '罗尔中值定理与指数型辅助函数',
    latex: '\\big(e^{kx}f(x)\\big)\' = e^{kx}\\big(f\'(x)+kf(x)\\big),\\qquad \\big(e^{\\varphi(x)}f(x)\\big)\' = e^{\\varphi(x)}\\big(f\'(x)+\\varphi\'(x)f(x)\\big)',
    usageTip: '欲证 $f\'(\\xi)+p(\\xi)f(\\xi)=0$，直接构造积分因子辅助函数 $F(x)=e^{\\int p(x)\\,dx}f(x)$ 验证端点等值。',
    pitfall: '使用罗尔定理前必须完整交待三条件：闭区间连续、开区间可导、两端点函数值相等。',
    importance: 5,
  },
  {
    id: 'fm-m2-20',
    courseId: 'course-math2',
    chapter: '高等数学 · 第3章',
    name: '拉格朗日中值定理',
    latex: 'f(b) - f(a) = f\'(\\xi)(b - a),\\qquad \\xi \\in (a, b)',
    usageTip: '见到同一函数在两点的差 $f(b)-f(a)$（如 $\\ln b - \\ln a, \\arctan b - \\arctan a$），优先拉格朗日估计不等式或化简极限。',
    pitfall: '注意 $\\xi$ 严格在开区间 $(a,b)$ 内；若需界定 $f\'(\\xi)$ 范围，要结合 $f\'$ 的单调性确定放缩方向。',
    importance: 5,
  },
  {
    id: 'fm-m2-21',
    courseId: 'course-math2',
    chapter: '高等数学 · 第3章',
    name: '柯西中值定理',
    latex: '\\frac{f(b) - f(a)}{g(b) - g(a)} = \\frac{f\'(\\xi)}{g\'(\\xi)},\\qquad \\xi \\in (a, b)',
    usageTip: '当证明结论出现两个不同函数 $f,g$ 或同一函数在同一点与 $x^2, e^x, \\ln x$ 的导数比值时，立刻配对用柯西定理。',
    pitfall: '除闭连开导外，还须确认 $g\'(x) \\ne 0$（对所有 $x\\in(a,b)$），从而保证 $g(b) \\ne g(a)$。',
    importance: 5,
  },
  {
    id: 'fm-m2-22',
    courseId: 'course-math2',
    chapter: '高等数学 · 第3章',
    name: '带拉格朗日余项的泰勒中值公式',
    latex: 'f(x) = \\sum_{k=0}^{n} \\frac{f^{(k)}(x_0)}{k!}(x-x_0)^k + \\frac{f^{(n+1)}(\\xi)}{(n+1)!}(x-x_0)^{n+1}',
    usageTip: '高阶导数（$f\'\'(\\xi)$ 或 $f\'\'\'(\\xi)$）证明压轴题核心武器：选极值点（$f\'(x_0)=0$）或区间中点 $x_0=\\frac{a+b}{2}$ 展开！',
    pitfall: '皮亚诺余项 $o((x-x_0)^n)$ 用于局部极限，证明不等式与存在中值点必须用拉格朗日余项！',
    importance: 5,
  },
  {
    id: 'fm-m2-23',
    courseId: 'course-math2',
    chapter: '高等数学 · 第3章',
    name: '曲率与曲率半径公式（数二专属高频）',
    latex: 'K = \\frac{|y\'\'|}{(1 + y\'^2)^{3/2}},\\qquad K_{\\text{param}} = \\frac{|x\'y\'\' - y\'x\'\'|}{(x\'^2 + y\'^2)^{3/2}},\\qquad R = \\frac{1}{K}',
    usageTip: '求曲线驻点（$y\'=0$）处的曲率时直接退化为 $K=|y\'\'|$；曲率圆圆心在凹侧法线上，距切点距离为 $R$。',
    pitfall: '分子必须带绝对值（曲率恒非负），分母指数是 $\\frac{3}{2}$ 而非 $\\frac{1}{2}$！',
    importance: 5,
  },
  {
    id: 'fm-m2-24',
    courseId: 'course-math2',
    chapter: '高等数学 · 第3章',
    name: '曲线斜渐近线公式',
    latex: 'k = \\lim_{x \\to \\infty}\\frac{f(x)}{x} \\ne 0,\\qquad b = \\lim_{x \\to \\infty}\\big(f(x) - kx\\big)',
    usageTip: '含 $e^x, \\arctan x, |x|$ 等非对称表达式时，务必将 $x\\to +\\infty$ 与 $x\\to -\\infty$ 分开求渐近线！',
    pitfall: '在同一方向（如 $x\\to +\\infty$）上若已存在水平渐近线，则该方向不可能再有斜渐近线，但另一方向（$x\\to -\\infty$）仍可能有！',
    importance: 4,
  },

  // --- 第4章：不定积分方法 (6条) ---
  {
    id: 'fm-m2-25',
    courseId: 'course-math2',
    chapter: '高等数学 · 第4章',
    name: '分部积分公式与表格法',
    latex: '\\int u\\,dv = uv - \\int v\\,du,\\qquad \\text{选 } u \\text{ 顺序：反、对、幂、指、三}',
    usageTip: '幂函数乘指数/三角函数时，用表格法：左列 $u$ 逐次求导至 $0$，右列 $v\'$ 逐次积分，交叉相乘配 $+,-,+,-$ 符号一气呵成。',
    pitfall: '同一积分连续两次分部积分时，必须坚持把同类函数选作 $u$，否则会抵消回到原式 $I=I$！',
    importance: 5,
  },
  {
    id: 'fm-m2-26',
    courseId: 'course-math2',
    chapter: '高等数学 · 第4章',
    name: '平方和差基本积分公式表',
    latex: '\\int \\frac{dx}{x^2+a^2} = \\frac{1}{a}\\arctan\\frac{x}{a}+C,\\quad \\int \\frac{dx}{x^2-a^2} = \\frac{1}{2a}\\ln\\left|\\frac{x-a}{x+a}\\right|+C,\\quad \\int \\frac{dx}{\\sqrt{a^2-x^2}} = \\arcsin\\frac{x}{a}+C',
    usageTip: '分母为二次三项式 $ax^2+bx+c$ 时，先配方再套用上述三式之一，分子含 $x$ 则先配出分母导数 $2ax+b$。',
    pitfall: '$\\arcsin\\frac{x}{a}$ 前面「没有」 $\\frac{1}{a}$，而 $\\frac{1}{a}\\arctan\\frac{x}{a}$ 前面「必须有」 $\\frac{1}{a}$！',
    importance: 5,
  },
  {
    id: 'fm-m2-27',
    courseId: 'course-math2',
    chapter: '高等数学 · 第4章',
    name: '无理根式对数型基本积分',
    latex: '\\int \\frac{dx}{\\sqrt{x^2 \\pm a^2}} = \\ln\\left|x + \\sqrt{x^2 \\pm a^2}\\right| + C',
    usageTip: '极其高频！凡遇 $\\frac{1}{\\sqrt{x^2+bx+c}}$ 配方后立即套用，免去繁琐三角代换。',
    pitfall: '仅当 $x^2$ 系数为正且根式在分母时用此公式；若为 $\\sqrt{a^2-x^2}$ 在分母则应为 $\\arcsin\\frac{x}{a}$。',
    importance: 5,
  },
  {
    id: 'fm-m2-28',
    courseId: 'course-math2',
    chapter: '高等数学 · 第4章',
    name: '根式 $\\sqrt{a^2-x^2}$ 与 $\\sqrt{x^2\\pm a^2}$ 原函数公式',
    latex: '\\int \\sqrt{a^2-x^2}\\,dx = \\frac{x}{2}\\sqrt{a^2-x^2} + \\frac{a^2}{2}\\arcsin\\frac{x}{a} + C,\\quad \\int \\sqrt{x^2 \\pm a^2}\\,dx = \\frac{x}{2}\\sqrt{x^2 \\pm a^2} \\pm \\frac{a^2}{2}\\ln\\left|x+\\sqrt{x^2 \\pm a^2}\\right| + C',
    usageTip: '求椭圆弧长、抛物线弧长与旋转体侧面积时频繁出现，背熟可直接省下 5 分钟分部积分推演！',
    pitfall: '注意第二式中间符号与根号内 $\\pm a^2$ 保持完全一致！',
    importance: 4,
  },
  {
    id: 'fm-m2-29',
    courseId: 'course-math2',
    chapter: '高等数学 · 第4章',
    name: '正割/余割与正切核心积分表',
    latex: '\\int \\sec x\\,dx = \\ln|\\sec x + \\tan x| + C,\\quad \\int \\sec^2 x\\,dx = \\tan x + C,\\quad \\int \\sec^3 x\\,dx = \\frac{1}{2}\\sec x\\tan x + \\frac{1}{2}\\ln|\\sec x + \\tan x| + C',
    usageTip: '$\\int \\sec^3 x\\,dx$ 在弧长与根式 $\\sqrt{x^2+a^2}$ 三角代换中反复出现，背下结论极省时间。',
    pitfall: '$\\int \\csc x\\,dx = \\ln|\\csc x - \\cot x| + C$ 中间是减号，切勿与 $\\sec x$ 的加号混记。',
    importance: 4,
  },
  {
    id: 'fm-m2-30',
    courseId: 'course-math2',
    chapter: '高等数学 · 第4章',
    name: '指数乘三角循环分部积分公式',
    latex: '\\int e^{ax}\\sin bx\\,dx = \\frac{e^{ax}(a\\sin bx - b\\cos bx)}{a^2+b^2}+C,\\qquad \\int e^{ax}\\cos bx\\,dx = \\frac{e^{ax}(a\\cos bx + b\\sin bx)}{a^2+b^2}+C',
    usageTip: '计算题写出两次分部过程后，可用此公式 1 秒验算正负号与系数 $a^2+b^2$。',
    pitfall: '口诀核验：“自己配 $a$，导数配 $b$ 的反号”——对结果求导确认 $\\sin bx$ 系数归 $1$、$\\cos bx$ 系数归 $0$。',
    importance: 4,
  },

  // --- 第5章：定积分与反常积分 (6条) ---
  {
    id: 'fm-m2-31',
    courseId: 'course-math2',
    chapter: '高等数学 · 第5章',
    name: '变限积分求导公式',
    latex: '\\frac{d}{dx}\\int_{\\varphi(x)}^{\\psi(x)} f(t)\\,dt = f\\big(\\psi(x)\\big)\\psi\'(x) - f\\big(\\varphi(x)\\big)\\varphi\'(x)',
    usageTip: '求含变限积分的 $0/0$ 极限与微分方程还原的绝对主力；若被积函数含 $x$，先提出来或换元消去 $x$！',
    pitfall: '高频致命错：对 $\\int_0^x f(x-t)\\,dt$ 直接套公式误把 $x$ 当常数！必须先令 $u=x-t$ 化为 $\\int_0^x f(u)\\,du$。',
    importance: 5,
  },
  {
    id: 'fm-m2-32',
    courseId: 'course-math2',
    chapter: '高等数学 · 第5章',
    name: '点火公式（Wallis 华里士公式）',
    latex: '\\int_0^{\\frac{\\pi}{2}} \\sin^n x\\,dx = \\int_0^{\\frac{\\pi}{2}} \\cos^n x\\,dx = \\begin{cases} \\dfrac{n-1}{n}\\cdot\\dfrac{n-3}{n-2}\\cdots\\dfrac{1}{2}\\cdot\\dfrac{\\pi}{2}, & n \\text{ 为正偶数} \\\\[6pt] \\dfrac{n-1}{n}\\cdot\\dfrac{n-3}{n-2}\\cdots\\dfrac{2}{3}\\cdot 1, & n \\text{ 为大于 1 的正奇数} \\end{cases}',
    usageTip: '配合倍角/对称推广：$\\int_0^\\pi \\sin^n x\\,dx = 2I_n$；$\\int_0^{2\\pi} \\sin^{2k} x\\,dx = 4I_{2k}$；极坐标积分中每秒都在用！',
    pitfall: '积分限必须是 $[0,\\frac{\\pi}{2}]$！且 $n$ 为偶数尾乘 $\\frac{\\pi}{2}$，奇数尾乘 $1$，切忌张冠李戴。',
    importance: 5,
  },
  {
    id: 'fm-m2-33',
    courseId: 'course-math2',
    chapter: '高等数学 · 第5章',
    name: '区间再现公式及其经典推论',
    latex: '\\int_a^b f(x)\\,dx = \\int_a^b f(a+b-x)\\,dx,\\qquad \\int_0^\\pi x f(\\sin x)\\,dx = \\frac{\\pi}{2}\\int_0^\\pi f(\\sin x)\\,dx',
    usageTip: '遇到被积函数为 $\\frac{f(x)}{f(x)+f(a+b-x)}$ 或含 $\\ln(1+\\tan x)$、$x f(\\sin x)$ 时，原式加再现式相加除以 $2$ 直接出答案！',
    pitfall: '使用推论 $\\int_0^\\pi x f(\\sin x)\\,dx = \\frac{\\pi}{2}\\int_0^\\pi f(\\sin x)\\,dx$ 前，必须检查被积函数除 $x$ 外确为 $\\sin x$（或 $\\cos^2 x$ 等满足 $g(\\pi-x)=g(x)$ 的函数）。',
    importance: 5,
  },
  {
    id: 'fm-m2-34',
    courseId: 'course-math2',
    chapter: '高等数学 · 第5章',
    name: '积分中值定理与推广积分中值定理',
    latex: '\\int_a^b f(x)\\,dx = f(\\xi)(b-a),\\qquad \\int_a^b f(x)g(x)\\,dx = f(\\xi)\\int_a^b g(x)\\,dx\\quad (g(x)\\text{ 不变号})',
    usageTip: '用于估算变限积分极限（如 $\\lim_{x\\to 0}\\frac{1}{x}\\int_0^x f(t)\\,dt = f(0)$）与积分不等式放缩证明。',
    pitfall: '推广积分中值定理要求 $g(x)$ 在 $[a,b]$ 上严格保号（不变号），否则结论不成立！',
    importance: 4,
  },
  {
    id: 'fm-m2-35',
    courseId: 'course-math2',
    chapter: '高等数学 · 第5章',
    name: '无穷区间 $p$-积分审敛标准',
    latex: '\\int_a^{+\\infty} \\frac{dx}{x^p}\\;(a>0) \\iff p > 1 \\text{ 收敛},\\qquad \\int_a^{+\\infty} \\frac{dx}{x(\\ln x)^p}\\;(a>1) \\iff p > 1 \\text{ 收敛}',
    usageTip: '判别 $\\int_1^{+\\infty} f(x)\\,dx$ 敛散性时，用极限比较审敛法找 $x\\to +\\infty$ 时同阶的 $\\frac{1}{x^p}$。',
    pitfall: '注意下限若为 $0$（如 $\\int_0^{+\\infty}\\frac{dx}{x^p}$），同时包含 $0$（要求 $p<1$）与 $+\\infty$（要求 $p>1$），故对任意 $p$ 均发散！',
    importance: 5,
  },
  {
    id: 'fm-m2-36',
    courseId: 'course-math2',
    chapter: '高等数学 · 第5章',
    name: '瑕积分 $q$-积分审敛标准与 $\\Gamma$ 函数',
    latex: '\\int_a^b \\frac{dx}{(x-a)^q} \\iff q < 1 \\text{ 收敛},\\qquad \\Gamma(\\alpha) = \\int_0^{+\\infty} x^{\\alpha-1}e^{-x}\\,dx,\\quad \\Gamma(n+1)=n!,\\quad \\Gamma\\!\\left(\\frac{1}{2}\\right)=\\sqrt{\\pi}',
    usageTip: '在瑕点 $x\\to a^+$ 处用等价无穷小化为 $(x-a)^{-q}$ 速判敛散；$\\Gamma$ 函数秒杀 $\\int_0^{+\\infty} x^n e^{-ax}\\,dx = \\frac{n!}{a^{n+1}}$ 与高斯积分 $\\int_0^{+\\infty} e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}$。',
    pitfall: '注意 $\\Gamma(\\alpha)$ 中指数是 $x^{\\alpha-1}$ 而不是 $x^\\alpha$，因此 $\\int_0^{+\\infty} x^3 e^{-x}\\,dx = \\Gamma(4) = 3! = 6$！',
    importance: 5,
  },

  // --- 第6章：微分方程求解 (5条) ---
  {
    id: 'fm-m2-37',
    courseId: 'course-math2',
    chapter: '高等数学 · 第6章',
    name: '一阶线性微分方程通解公式',
    latex: 'y\' + P(x)y = Q(x) \\implies y = e^{-\\int P(x)\\,dx}\\left(\\int Q(x)e^{\\int P(x)\\,dx}\\,dx + C\\right)',
    usageTip: '必须先将 $y\'$ 系数化为 $1$ 再读取 $P(x)$ 与 $Q(x)$；记不住正负号时，直接两边同乘积分因子 $\\mu(x)=e^{\\int P(x)\\,dx}$ 凑 $(y\\mu)\'=Q\\mu$！',
    pitfall: '算 $\\int P(x)\\,dx$ 时只需取一个原函数（不加常数），若出现 $e^{\\ln|x|}$ 化简为 $x$ 时可把符号吸收到总常数 $C$ 中。',
    importance: 5,
  },
  {
    id: 'fm-m2-38',
    courseId: 'course-math2',
    chapter: '高等数学 · 第6章',
    name: '伯努利方程标准换元法',
    latex: 'y\' + P(x)y = Q(x)y^n \\xrightarrow{\\;z = y^{1-n}\\;} \\frac{dz}{dx} + (1-n)P(x)z = (1-n)Q(x)',
    usageTip: '两边先同除以 $y^n$ 得到 $y^{-n}y\' + P(x)y^{1-n} = Q(x)$，令 $z=y^{1-n}$ 即秒变一阶线性方程。',
    pitfall: '代换时极易漏乘系数 $(1-n)$，且 $n>0$ 时需检查 $y\\equiv 0$ 是否为特解。',
    importance: 4,
  },
  {
    id: 'fm-m2-39',
    courseId: 'course-math2',
    chapter: '高等数学 · 第6章',
    name: '两类可降阶二阶微分方程代换',
    latex: '\\text{缺 } y: y\'=p(x),\\; y\'\'=p\'(x);\\qquad \\text{缺 } x: y\'=p(y),\\; y\'\'=p\\frac{dp}{dy}',
    usageTip: '观察方程缺 $y$ 还是缺 $x$：缺 $y$ 令 $p=y\'(x)$；缺 $x$ 令 $p=y\'(y)$ 利用链式法则化为关于 $(y,p)$ 的一阶方程。',
    pitfall: '缺 $x$ 型代换 $y\'\'=p\\frac{dp}{dy}$ 最易漏掉前面的 $p$！解出 $p=\\frac{dy}{dx}$ 后别忘再次积分并保留两个独立常数 $C_1,C_2$。',
    importance: 4,
  },
  {
    id: 'fm-m2-40',
    courseId: 'course-math2',
    chapter: '高等数学 · 第6章',
    name: '二阶常系数齐次微分方程通解三情形',
    latex: 'r^2+pr+q=0 \\implies y = \\begin{cases} C_1e^{r_1x}+C_2e^{r_2x}, & r_1 \\ne r_2 \\in \\mathbb{R} \\\\ (C_1+C_2x)e^{rx}, & r_1=r_2=r \\\\ e^{\\alpha x}(C_1\\cos\\beta x + C_2\\sin\\beta x), & r=\\alpha \\pm i\\beta \\end{cases}',
    usageTip: '特征方程求根秒写齐次通解；若已知通解形式反推微分方程，则逆向写出特征根再展开 $(r-r_1)(r-r_2)=0$。',
    pitfall: '共轭复根 $r=\\alpha\\pm i\\beta$ 时，三角函数里用的是虚部 $\\beta$（不含 $i$），指数里用的是实部 $\\alpha$！',
    importance: 5,
  },
  {
    id: 'fm-m2-41',
    courseId: 'course-math2',
    chapter: '高等数学 · 第6章',
    name: '二阶常系数非齐次特解待定系数法',
    latex: 'f(x)=P_m(x)e^{\\lambda x} \\implies y^*=x^k Q_m(x)e^{\\lambda x};\\quad f(x)=e^{\\alpha x}(P_l\\cos\\beta x+P_n\\sin\\beta x) \\implies y^*=x^k e^{\\alpha x}(R_M\\cos\\beta x+S_M\\sin\\beta x)',
    usageTip: '第一型看 $\\lambda$ 是特征方程的非根/单根/重根取 $k=0,1,2$；第二型看 $\\alpha\\pm i\\beta$ 是否为特征根取 $k=0,1$，且 $M=\\max(l,n)$。',
    pitfall: '即使自由项只有 $\\sin\\beta x$ 没有 $\\cos\\beta x$，特解中也必须同时设出 $\\cos\\beta x$ 与 $\\sin\\beta x$ 两项！',
    importance: 5,
  },

  // --- 第7章：多元函数微分学 (4条) ---
  {
    id: 'fm-m2-42',
    courseId: 'course-math2',
    chapter: '高等数学 · 第7章',
    name: '全微分定义与可微性判别式',
    latex: 'dz = \\frac{\\partial z}{\\partial x}\\,dx + \\frac{\\partial z}{\\partial y}\\,dy,\\qquad \\lim_{\\rho \\to 0}\\frac{\\Delta z - (A\\Delta x + B\\Delta y)}{\\sqrt{(\\Delta x)^2+(\\Delta y)^2}} = 0',
    usageTip: '判定抽象点或分段点 $(0,0)$ 处是否可微：先算 $f_x(0,0)=A, f_y(0,0)=B$，再检验余项除以 $\\rho=\\sqrt{x^2+y^2}$ 是否趋于 $0$。',
    pitfall: '沿所有直线 $y=kx$ 极限相同不代表二元极限存在（需考虑抛物线 $y=x^2$ 等曲线路径）！',
    importance: 5,
  },
  {
    id: 'fm-m2-43',
    courseId: 'course-math2',
    chapter: '高等数学 · 第7章',
    name: '多元复合函数链式求导法则',
    latex: '\\frac{\\partial z}{\\partial x} = f\'_1\\cdot\\frac{\\partial u}{\\partial x} + f\'_2\\cdot\\frac{\\partial v}{\\partial x},\\qquad \\frac{\\partial^2 z}{\\partial x\\partial y} = \\frac{\\partial}{\\partial y}\\!\\left(\\frac{\\partial z}{\\partial x}\\right)',
    usageTip: '画变量依赖树，所有从 $z$ 到 $x$ 的路径“同路相乘、分路相加”；只要 $f$ 二阶偏导连续就有混合偏导相等 $f_{12}=f_{21}$。',
    pitfall: '求二阶偏导时最易忘记 $f\'_1(u,v)$ 仍是 $(u,v)$ 的复合函数，对 $y$ 求导时还必须再次拆成 $f_{11}u_y + f_{12}v_y$！',
    importance: 5,
  },
  {
    id: 'fm-m2-44',
    courseId: 'course-math2',
    chapter: '高等数学 · 第7章',
    name: '隐函数偏导数公式（方程组与单方程）',
    latex: 'F(x,y,z)=0 \\implies \\frac{\\partial z}{\\partial x} = -\\frac{F_x}{F_z},\\qquad \\frac{\\partial z}{\\partial y} = -\\frac{F_y}{F_z}',
    usageTip: '考场推荐用“全微分形式不变性”：直接对 $F(x,y,z)=0$ 两边求全微分，解出 $dz = M\\,dx + N\\,dy$，立得 $z_x=M, z_y=N$！',
    pitfall: '对含复合结构的隐函数（如 $z=f(x+z, yz)$）求 $F_z$ 时，必须把所有位置出现的 $z$ 全部求导叠加。',
    importance: 5,
  },
  {
    id: 'fm-m2-45',
    courseId: 'course-math2',
    chapter: '高等数学 · 第7章',
    name: '无条件极值 $AC-B^2$ 判别与拉格朗日乘数法',
    latex: 'A=f_{xx},\\; B=f_{xy},\\; C=f_{yy}:\\; AC-B^2>0 \\Rightarrow \\text{极值};\\qquad L(x,y,\\lambda)=f(x,y)+\\lambda\\varphi(x,y)',
    usageTip: '驻点处 $AC-B^2>0$ 时看 $A$：$A>0$ 极小，$A<0$ 极大；$AC-B^2<0$ 非极值；$=0$ 须回到定义直接比较邻域差值符号。',
    pitfall: '求闭区域上的最值时，切忌只算内部无条件驻点而漏掉边界上的条件极值与角点！',
    importance: 5,
  },

  // --- 第8-9章：二重积分与几何物理应用 (5条) ---
  {
    id: 'fm-m2-46',
    courseId: 'course-math2',
    chapter: '高等数学 · 第8章',
    name: '二重积分极坐标转换与雅可比因子',
    latex: '\\iint_D f(x,y)\\,dx\\,dy = \\iint_{D\'} f(r\\cos\\theta, r\\sin\\theta)\\,r\\,dr\\,d\\theta',
    usageTip: '见到圆域、扇形、环形或被积函数含 $x^2+y^2, \\frac{y}{x}$ 立即转极坐标；偏心圆 $x^2+y^2\\le 2ax$ 直接对应 $0\\le r\\le 2a\\cos\\theta$。',
    pitfall: '头号惨案：换元后忘记乘雅可比因子 $r$！第二大坑：看漏半圆条件（如 $y\\ge 0$）把 $\\theta$ 范围写成 $[0,2\\pi]$。',
    importance: 5,
  },
  {
    id: 'fm-m2-47',
    courseId: 'course-math2',
    chapter: '高等数学 · 第8章',
    name: '二重积分对称性与轮换对称性',
    latex: 'D \\text{ 关于 } y=x \\text{ 对称} \\implies \\iint_D f(x,y)\\,d\\sigma = \\iint_D f(y,x)\\,d\\sigma = \\frac{1}{2}\\iint_D [f(x,y)+f(y,x)]\\,d\\sigma',
    usageTip: '动笔积分前先花 5 秒扫一眼对称性：关于 $x$ 轴对称消 $y$ 奇次项，关于 $y$ 轴对称消 $x$ 奇次项，关于 $y=x$ 对称可互换 $x,y$ 凑 $x^2+y^2$！',
    pitfall: '普通奇偶对称性同时要求「区域对称」和「函数奇偶」两个条件，缺一不可！',
    importance: 5,
  },
  {
    id: 'fm-m2-48',
    courseId: 'course-math2',
    chapter: '高等数学 · 第9章',
    name: '平面曲线弧长微分三形式',
    latex: 'ds = \\sqrt{1+y\'^2}\\,dx = \\sqrt{x\'(t)^2+y\'(t)^2}\\,dt = \\sqrt{r(\\theta)^2 + r\'(\\theta)^2}\\,d\\theta',
    usageTip: '弧长 $L=\\int ds$；极坐标心形线 $r=a(1+\\cos\\theta)$ 求弧长时用半角公式化简 $\\sqrt{r^2+r\'^2}=2a\\cos\\frac{\\theta}{2}$。',
    pitfall: '极坐标弧长微元根号内是 $r^2+r\'^2$，不要误记成 $1+r\'^2$！',
    importance: 4,
  },
  {
    id: 'fm-m2-49',
    courseId: 'course-math2',
    chapter: '高等数学 · 第9章',
    name: '旋转体体积（切片法/柱壳法）与侧面积公式',
    latex: 'V_x = \\pi\\int_a^b y^2\\,dx,\\qquad V_y = 2\\pi\\int_a^b x|y|\\,dx,\\qquad S_x = 2\\pi\\int_a^b |y|\\sqrt{1+y\'^2}\\,dx',
    usageTip: '绕 $y$ 轴旋转且方程难以反解 $x(y)$ 时，柱壳法 $V_y=2\\pi\\int_a^b x|y|\\,dx$ 降维打击；绕 $x=c$ 旋转只需将 $x$ 改为 $|x-c|$。',
    pitfall: '旋转体侧面积微元是 $2\\pi|y|\\,ds$ 而非 $2\\pi|y|\\,dx$，漏掉 $\\sqrt{1+y\'^2}$ 整题零分！',
    importance: 5,
  },
  {
    id: 'fm-m2-50',
    courseId: 'course-math2',
    chapter: '高等数学 · 第9章',
    name: '平面薄片形心坐标与静水压力微元公式',
    latex: '\\bar{x} = \\frac{\\iint_D x\\,d\\sigma}{\\iint_D d\\sigma},\\quad \\bar{y} = \\frac{\\iint_D y\\,d\\sigma}{\\iint_D d\\sigma};\\qquad dF = \\rho g h(y)\\,dA',
    usageTip: '若区域由 $0\\le y\\le f(x), a\\le x\\le b$ 围成，可直写单积分 $\\bar{y}=\\frac{\\frac{1}{2}\\int_a^b f^2(x)\\,dx}{\\int_a^b f(x)\\,dx}$；对称区域形心必落在对称轴上。',
    pitfall: '计算单积分形心纵坐标 $\\bar{y}$ 时，分子前面系数 $\\frac{1}{2}$ 极易遗漏！',
    importance: 5,
  },

  // --- 线性代数：第1-6章 (6条) ---
  {
    id: 'fm-m2-51',
    courseId: 'course-math2',
    chapter: '线性代数 · 第1-2章',
    name: '范德蒙行列式与伴随矩阵核心恒等式',
    latex: '\\prod_{1\\le j < i \\le n}(x_i - x_j);\\qquad AA^* = A^*A = |A|E,\\quad |A^*|=|A|^{n-1},\\quad (A^*)^*=|A|^{n-2}A',
    usageTip: '遇到含 $A^*$ 的矩阵方程或行列式，首选两边同乘 $A$ 把 $A^*$ 化为 $|A|E$ 消去！',
    pitfall: '注意 $|kA|=k^n|A|$（提 $k$ 出来是 $n$ 次方），且 $(A^*)^*=|A|^{n-2}A$ 要求 $n\\ge 2$。',
    importance: 5,
  },
  {
    id: 'fm-m2-52',
    courseId: 'course-math2',
    chapter: '线性代数 · 第1-2章',
    name: '矩阵秩核心不等式群',
    latex: 'r(A)+r(B)-n \\le r(AB) \\le \\min\\big(r(A),r(B)\\big),\\qquad r(A+B) \\le r(A)+r(B),\\qquad r(A^TA)=r(A)',
    usageTip: '若 $AB=O$，立即得 $r(A)+r(B)\\le n$；若 $A^2=A$（幂等矩阵），立即由 $A(E-A)=O$ 得 $r(A)+r(E-A)=n$！',
    pitfall: '$r(A^TA)=r(A)$ 仅对「实矩阵」恒成立（复矩阵需共轭转置 $A^HA$）。',
    importance: 5,
  },
  {
    id: 'fm-m2-53',
    courseId: 'course-math2',
    chapter: '线性代数 · 第1-2章',
    name: '分块矩阵求逆公式（主/副对角型）',
    latex: '\\begin{pmatrix}A & O \\\\ O & B\\end{pmatrix}^{-1}=\\begin{pmatrix}A^{-1} & O \\\\ O & B^{-1}\\end{pmatrix},\\qquad \\begin{pmatrix}O & A \\\\ B & O\\end{pmatrix}^{-1}=\\begin{pmatrix}O & B^{-1} \\\\ A^{-1} & O\\end{pmatrix}',
    usageTip: '口诀：“主对角各自求逆位置不变，副对角各自求逆且交换位置”；分块三角阵 $\\begin{pmatrix}A & C \\\\ O & B\\end{pmatrix}^{-1}=\\begin{pmatrix}A^{-1} & -A^{-1}CB^{-1} \\\\ O & B^{-1}\\end{pmatrix}$。',
    pitfall: '副对角分块求逆最容易忘记把 $A^{-1}$ 和 $B^{-1}$ 对调位置，务必右乘原矩阵心算验证得 $E$！',
    importance: 4,
  },
  {
    id: 'fm-m2-54',
    courseId: 'course-math2',
    chapter: '线性代数 · 第3-4章',
    name: '线性方程组解的结构与维数定理',
    latex: '\\dim S_{Ax=0} = n - r(A),\\qquad Ax=b\\text{ 有解} \\iff r(A)=r(A,b),\\qquad x = \\eta^* + \\sum_{i=1}^{n-r} k_i\\xi_i',
    usageTip: '若 $\\eta_1,\\eta_2$ 是 $Ax=b$ 的解，则 $\\eta_1-\\eta_2$ 是 $Ax=0$ 的解；系数和为 $1$ 的线性组合仍是 $Ax=b$ 的解，系数和为 $0$ 则是 $Ax=0$ 的解。',
    pitfall: '基础解系向量个数取决于列数 $n$（未知数个数）减去秩 $r(A)$，不要错用行数 $m$！',
    importance: 5,
  },
  {
    id: 'fm-m2-55',
    courseId: 'course-math2',
    chapter: '线性代数 · 第5-6章',
    name: '特征值守恒性质与相似对角化判据',
    latex: '\\sum_{i=1}^{n}\\lambda_i = \\operatorname{tr}(A),\\qquad \\prod_{i=1}^{n}\\lambda_i = |A|,\\qquad A\\sim\\Lambda \\iff \\forall\\lambda_i,\\; n-r(\\lambda_i E-A)=k_i',
    usageTip: '算完特征值立即核对“特征值之和是否等于主对角线之和 $\\operatorname{tr}(A)$”，1 秒抓出计算错误！',
    pitfall: '两个矩阵有相同特征值（同迹同行列式）未必相似，必须进一步比较重特征值的几何重数 $n-r(\\lambda E-A)$（除非二者均可对角化，如均为实对称矩阵）。',
    importance: 5,
  },
  {
    id: 'fm-m2-56',
    courseId: 'course-math2',
    chapter: '线性代数 · 第5-6章',
    name: '施密特正交化公式与二次型正定判据',
    latex: '\\beta_1=\\alpha_1,\\quad \\beta_2=\\alpha_2-\\frac{(\\alpha_2,\\beta_1)}{(\\beta_1,\\beta_1)}\\beta_1,\\quad \\beta_3=\\alpha_3-\\frac{(\\alpha_3,\\beta_1)}{(\\beta_1,\\beta_1)}\\beta_1-\\frac{(\\alpha_3,\\beta_2)}{(\\beta_2,\\beta_2)}\\beta_2;\\qquad \\Delta_1,\\dots,\\Delta_n>0',
    usageTip: '对实对称矩阵的二重特征值求两个特征向量 $\\alpha_1,\\alpha_2$ 时，直接手选正交解可免去施密特计算，最后别忘统一单位化！',
    pitfall: '检验正定性前必须确认 $A$ 是实对称矩阵；用顺序主子式判别时要求全部 $1\\sim n$ 阶顺序主子式「严格大于 $0$」。',
    importance: 5,
  },
];

export const MATH2_FORMULAS: FormulaItem[] = [
  ...MATH2_BASE_FORMULAS,
  ...MATH2_FORMULAS_EXTRA,
];

// ============================================================================
// 4. 考研数学二公式主动回忆闪卡（56 张基础核心公式，deck: 'math_formula'，直连 FSRS）
// ============================================================================

function buildFormulaFlashcards(formulas: FormulaItem[]): FlashcardItem[] {
  return formulas.map((formula, idx) => {
    // Stagger FSRS states so ~14 high-priority cards are due right away for active recall,
    // and the rest are realistically distributed across learning / review / new.
    let fsrs: FSRSState;
    if (idx < 10) {
      fsrs = makeFsrs(1.4 + (idx % 3) * 0.4, 6.2 + (idx % 3) * 0.3, 0, -2, 2, idx % 2, 'review', -(idx + 1));
    } else if (idx < 18) {
      fsrs = makeFsrs(0.9, 6.8, 0, -1, 1, 0, 'learning', -(idx - 9));
    } else if (idx < 36) {
      fsrs = makeFsrs(3.2 + (idx % 5) * 0.8, 5.4 + (idx % 4) * 0.3, 1 + (idx % 4), -2, 3, 0, 'review');
    } else {
      fsrs = makeFsrs(0.5, 5.5, 0, undefined, 0, 0, 'new');
    }

    const chapterShort = formula.chapter.split('·')[1]?.trim() ?? formula.chapter;

    return {
      id: `fc-m2-${idx + 1}`,
      deck: 'math_formula',
      courseId: 'course-math2',
      front: `【${formula.chapter}】请完整默写并说出适用条件：${formula.name}`,
      back: `${formula.usageTip}${formula.pitfall ? `\n易错警示：${formula.pitfall}` : ''}`,
      mnemonic: formula.pitfall ?? formula.usageTip,
      latex: formula.latex,
      frequency: formula.importance,
      tags: ['数二公式', chapterShort, formula.importance === 5 ? '必考核心' : '高频工具'],
      fsrs,
    };
  });
}

export const MATH2_FORMULA_FLASHCARDS: FlashcardItem[] = buildFormulaFlashcards(MATH2_BASE_FORMULAS);


// ============================================================================
// 5. 考研数学二高质量题库（60 题，均匀覆盖 12 个节点，每节点 2单选 + 1多选 + 2解答）
// ============================================================================

export const MATH2_QUESTIONS: Question[] = [
  // ======================== Node 1: 函数极限与连续 (q-m2-1 ~ q-m2-5) ========================
  {
    id: 'q-m2-1',
    courseId: 'course-math2',
    nodeId: 'node-m2-1',
    type: 'single',
    subjectKind: 'math2',
    prompt: '计算极限 $\\lim_{x \\to 0} \\frac{\\tan x - \\sin x}{x^3}$ 的值为（ ）。',
    options: [
      'A. $0$',
      'B. $\\frac{1}{6}$',
      'C. $\\frac{1}{2}$',
      'D. $1$',
    ],
    correctAnswer: 'C',
    explanation:
      '加减项中不可将 $\\tan x$ 与 $\\sin x$ 直接等价为 $x$ 相减得 $0$！正确解法：提取公因式 $\\tan x - \\sin x = \\sin x\\cdot\\frac{1-\\cos x}{\\cos x} \\sim x\\cdot\\frac{1}{2}x^2 = \\frac{1}{2}x^3$（或泰勒展开至三阶：$(x+\\frac{1}{3}x^3)-(x-\\frac{1}{6}x^3)=\\frac{1}{2}x^3$），故极限为 $\\frac{1}{2}$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-2',
    courseId: 'course-math2',
    nodeId: 'node-m2-1',
    type: 'single',
    subjectKind: 'math2',
    prompt: '函数 $f(x) = \\frac{e^{\\frac{1}{x}}-1}{e^{\\frac{1}{x}}+1}\\cdot\\frac{\\sin x}{x}$ 在 $x = 0$ 处的间断点类型为（ ）。',
    options: [
      'A. 可去间断点',
      'B. 跳跃间断点',
      'C. 无穷间断点',
      'D. 振荡间断点',
    ],
    correctAnswer: 'B',
    explanation:
      '分别求左右极限：当 $x \\to 0^+$ 时，$\\frac{1}{x}\\to +\\infty,\\; e^{\\frac{1}{x}}\\to +\\infty$，故 $\\lim_{x\\to 0^+} f(x) = \\lim_{x\\to 0^+}\\frac{1-e^{-1/x}}{1+e^{-1/x}}\\cdot 1 = 1$；当 $x \\to 0^-$ 时，$\\frac{1}{x}\\to -\\infty,\\; e^{\\frac{1}{x}}\\to 0$，故 $\\lim_{x\\to 0^-} f(x) = \\frac{0-1}{0+1}\\cdot 1 = -1$。左右极限均存在但不相等，因此 $x=0$ 为第一类跳跃间断点。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-3',
    courseId: 'course-math2',
    nodeId: 'node-m2-1',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于当 $x \\to 0$ 时的等价无穷小替换与泰勒展开，以下说法正确的有（多选）：',
    options: [
      'A. $1 - \\cos x \\sim \\frac{1}{2}x^2$，在乘除因子中可直接替换',
      'B. $\\ln(1+x) - x \\sim -\\frac{1}{2}x^2$，源于对数泰勒展开二阶项',
      'C. 求 $\\lim_{x\\to 0}\\frac{\\tan x - \\sin x}{x^3}$ 时，可将分子直接替换为 $x - x = 0$',
      'D. $x - \\arctan x \\sim \\frac{1}{3}x^3$，可直接用于三阶无穷小计算',
    ],
    correctAnswer: ['A', 'B', 'D'],
    explanation:
      'A、B、D 均符合无穷小等价替换定理与麦克劳林展开（$\\arctan x = x - \\frac{x^3}{3}+o(x^3)$）；C 项在加减运算中盲目替换导致主部完全相消，是数二最高频计算陷阱。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-4',
    courseId: 'course-math2',
    nodeId: 'node-m2-1',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】求极限 $$\\lim_{x \\to 0} \\left(\\frac{e^x + e^{-x}}{2}\\right)^{\\frac{1}{x^2}}$$ 请写出完整的转化、展开与定值步骤。',
    correctAnswer:
      '判定为 $1^\\infty$ 型未定式：原式 $= \\exp\\!\\left(\\lim_{x\\to 0}\\frac{1}{x^2}\\left(\\frac{e^x+e^{-x}}{2}-1\\right)\\right)$。利用泰勒展开 $e^x+e^{-x}=2+x^2+o(x^2)$，得 $\\frac{e^x+e^{-x}}{2}-1 = \\frac{1}{2}x^2 + o(x^2)$，指数极限为 $\\frac{1}{2}$，故最终极限为 $e^{\\frac{1}{2}}=\\sqrt{e}$。',
    rubricKeywords: ['1^∞', '泰勒', 'e^x', 'x^2', '1/2', '√e', 'sqrt', 'cosh'],
    gradingRubric: [
      '准确识别 $1^\\infty$ 型未定式并转化为 $\\exp(\\lim v(u-1))$ 形式（25分）',
      '正确利用泰勒展开 $e^x+e^{-x}=2+x^2+o(x^2)$ 或 $\\frac{(e^x-1)^2}{2e^x}\\sim\\frac{x^2}{2}$ 化简（45分）',
      '求得指数部分极限为 $\\frac{1}{2}$ 并还原底数写出最终结果 $\\sqrt{e}$（30分）',
    ],
    explanation:
      '标准解法：令 $L = \\lim_{x\\to 0}\\left(\\frac{e^x+e^{-x}}{2}\\right)^{1/x^2}$，属于 $1^\\infty$ 型。取对数或直接用公式得 $$\\ln L = \\lim_{x\\to 0}\\frac{e^x+e^{-x}-2}{2x^2} = \\lim_{x\\to 0}\\frac{(e^x-1)^2}{2x^2 e^x} = \\frac{1}{2}$$ 从而 $L = e^{1/2} = \\sqrt{e}$。',
    difficulty: 4,
    source: 'seed',
  },
  {
    id: 'q-m2-5',
    courseId: 'course-math2',
    nodeId: 'node-m2-1',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】求数列极限 $$\\lim_{n \\to \\infty}\\left(\\frac{1}{n^2+1} + \\frac{2}{n^2+2} + \\cdots + \\frac{n}{n^2+n}\\right)$$',
    correctAnswer:
      '记 $a_n = \\sum_{k=1}^n \\frac{k}{n^2+k}$。放大分母得下界 $\\frac{\\sum_{k=1}^n k}{n^2+n} = \\frac{n(n+1)}{2(n^2+n)} = \\frac{1}{2}$；缩小分母得上界 $\\frac{\\sum_{k=1}^n k}{n^2+1} = \\frac{n(n+1)}{2(n^2+1)}$。当 $n\\to\\infty$ 时左右两端极限均为 $\\frac{1}{2}$，由夹逼准则知 $\\lim_{n\\to\\infty} a_n = \\frac{1}{2}$。',
    rubricKeywords: ['夹逼', 'n(n+1)/2', 'n^2+n', 'n^2+1', '1/2', '定积分'],
    gradingRubric: [
      '识别变分母 $n$ 项和特征，构造合理的放缩上下界（40分）',
      '正确套用等差数列求和公式 $\\sum_{k=1}^n k = \\frac{n(n+1)}{2}$ 化简上下界（30分）',
      '验证两端极限均为 $\\frac{1}{2}$ 并引用夹逼准则得出最终极限 $\\frac{1}{2}$（30分）',
    ],
    explanation:
      '对于所有 $1\\le k\\le n$，有 $n^2+1 \\le n^2+k \\le n^2+n$，于是 $$\\frac{1}{2} = \\frac{n(n+1)}{2(n^2+n)} \\le \\sum_{k=1}^n \\frac{k}{n^2+k} \\le \\frac{n(n+1)}{2(n^2+1)} \\to \\frac{1}{2}$$ 由夹逼准则即得极限为 $\\frac{1}{2}$。本题不可直接强拆 $\\frac{1}{n}$ 忽视分母差异，须先夹逼。',
    difficulty: 3,
    source: 'seed',
  },

  // ======================== Node 2: 导数与微分计算 (q-m2-6 ~ q-m2-10) ========================
  {
    id: 'q-m2-6',
    courseId: 'course-math2',
    nodeId: 'node-m2-2',
    type: 'single',
    subjectKind: 'math2',
    prompt: '设 $g(x)$ 在 $\\mathbb{R}$ 上连续，则函数 $f(x) = |x^2 - 1|g(x)$ 在 $x = 1$ 处可导的充要条件是（ ）。',
    options: [
      'A. $g(1) = 0$',
      'B. $g\'(1) = 0$',
      'C. $g(1) = g(-1) = 0$',
      'D. $g(1)$ 存在即可，无需为零',
    ],
    correctAnswer: 'A',
    explanation:
      '按左右导数定义计算：$f\'_+(1) = \\lim_{x\\to 1^+}\\frac{(x^2-1)g(x)-0}{x-1} = \\lim_{x\\to 1^+}(x+1)g(x) = 2g(1)$；$f\'_-(1) = \\lim_{x\\to 1^-}\\frac{-(x^2-1)g(x)}{x-1} = -2g(1)$。可导当且仅当 $f\'_+(1)=f\'_-(1)$，即 $2g(1)=-2g(1) \\iff g(1)=0$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-7',
    courseId: 'course-math2',
    nodeId: 'node-m2-2',
    type: 'single',
    subjectKind: 'math2',
    prompt: '设摆线参数方程为 $\\begin{cases} x = t - \\sin t \\\\ y = 1 - \\cos t \\end{cases}$，则曲线在 $t = \\frac{\\pi}{2}$ 处的二阶导数 $\\left.\\frac{d^2y}{dx^2}\\right|_{t=\\frac{\\pi}{2}}$ 等于（ ）。',
    options: [
      'A. $1$',
      'B. $-\\frac{1}{2}$',
      'C. $-1$',
      'D. $-2$',
    ],
    correctAnswer: 'C',
    explanation:
      '先求一阶导：$\\frac{dy}{dx} = \\frac{y\'(t)}{x\'(t)} = \\frac{\\sin t}{1-\\cos t} = \\cot\\frac{t}{2}$。再求二阶导（切记除以 $x\'(t)$）：$$\\frac{d^2y}{dx^2} = \\frac{d}{dt}\\!\\left(\\cot\\frac{t}{2}\\right)\\cdot\\frac{1}{1-\\cos t} = -\\frac{1}{2\\sin^2(t/2)}\\cdot\\frac{1}{1-\\cos t} = -\\frac{1}{(1-\\cos t)^2}$$ 代入 $t=\\frac{\\pi}{2}$ 得 $-\\frac{1}{(1-0)^2} = -1$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-8',
    courseId: 'course-math2',
    nodeId: 'node-m2-2',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于导数定义、反函数求导与莱布尼茨高阶导数公式，以下命题正确的有（多选）：',
    options: [
      'A. 若 $f(x)$ 在 $x_0$ 处可导，则 $\\lim_{h\\to 0}\\frac{f(x_0+2h)-f(x_0-h)}{h} = 3f\'(x_0)$',
      'B. 若极限 $\\lim_{h\\to 0}\\frac{f(x_0+h)-f(x_0-h)}{2h}$ 存在，则 $f(x)$ 在 $x_0$ 处必定可导',
      'C. 若 $x=\\varphi(y)$ 是 $y=f(x)$ 的反函数且 $f\'(x_0)\\ne 0$、$f\'\'(x_0)$ 存在，则 $\\varphi\'\'(y_0) = -\\frac{f\'\'(x_0)}{[f\'(x_0)]^3}$',
      'D. 对 $y = x^2 e^{2x}$ 及任意 $n\\ge 2$，有 $y^{(n)} = 2^{n-2}e^{2x}\\big[4x^2 + 4nx + n(n-1)\\big]$',
    ],
    correctAnswer: ['A', 'C', 'D'],
    explanation:
      'A 项由可导条件拆点即得 $(2-(-1))f\'(x_0)=3f\'(x_0)$；B 项反例为 $f(x)=|x|$ 在 $x_0=0$ 处对称差商为 $0$ 但不可导；C 项为反函数二阶导标准公式；D 项由莱布尼茨公式 $C_n^0 x^2(2^n e^{2x}) + C_n^1(2x)(2^{n-1}e^{2x}) + C_n^2(2)(2^{n-2}e^{2x})$ 化简即得。',
    difficulty: 4,
    source: 'seed',
  },
  {
    id: 'q-m2-9',
    courseId: 'course-math2',
    nodeId: 'node-m2-2',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】设函数 $f(x) = x^2 \\ln(1+2x)$，求 $10$ 阶导数在原点处的值 $f^{(10)}(0)$。',
    correctAnswer:
      '利用麦克劳林展开：$\\ln(1+2x) = \\sum_{k=1}^\\infty \\frac{(-1)^{k-1}}{k}(2x)^k$，故 $f(x) = \\sum_{k=1}^\\infty \\frac{(-1)^{k-1}2^k}{k}x^{k+2}$。令 $k+2=10$ 得 $k=8$，从而 $x^{10}$ 项系数为 $\\frac{(-1)^7 2^8}{8} = -32$。对照泰勒公式系数 $\\frac{f^{(10)}(0)}{10!} = -32$，解得 $f^{(10)}(0) = -32\\cdot 10!$。',
    rubricKeywords: ['泰勒', '莱布尼茨', '2^8', '-32', '10!', 'k=8'],
    gradingRubric: [
      '正确选用麦克劳林展开法或莱布尼茨公式写出通项（35分）',
      '准确确定 $x^{10}$ 对应项（$k=8$ 或 $C_{10}^2\\cdot 2\\cdot [\\ln(1+2x)]^{(8)}|_{x=0}$）（35分）',
      '无符号/系数错误得出最终结果 $f^{(10)}(0) = -32\\cdot 10!$（30分）',
    ],
    explanation:
      '方法一（泰勒对比系数）：$x^2\\ln(1+2x)=\\sum_{k=1}^\\infty\\frac{(-1)^{k-1}2^k}{k}x^{k+2}$，取 $k=8$ 得 $\\frac{f^{(10)}(0)}{10!}=-\\frac{2^8}{8}=-32$，故 $f^{(10)}(0)=-32\\cdot 10!$。方法二（莱布尼茨）：$f^{(10)}(0)=C_{10}^2\\cdot 2\\cdot\\left.\\left(\\frac{2}{1+2x}\\right)^{(7)}\\right|_{x=0}=90\\cdot(-7!\\cdot 2^8)=-32\\cdot 10!$。',
    difficulty: 4,
    source: 'seed',
  },
  {
    id: 'q-m2-10',
    courseId: 'course-math2',
    nodeId: 'node-m2-2',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】设方程 $e^y + xy - e = 0$ 确定隐函数 $y = y(x)$，求 $y\'(0)$ 与 $y\'\'(0)$ 的值。',
    correctAnswer:
      '将 $x=0$ 代入原方程得 $e^{y(0)}=e \\implies y(0)=1$。两边对 $x$ 求导得 $e^y y\' + y + xy\' = 0$，代入 $x=0, y=1$ 得 $e y\'(0)+1=0 \\implies y\'(0)=-\\frac{1}{e}$。再次对 $x$ 求导得 $e^y(y\')^2 + e^y y\'\' + 2y\' + xy\'\' = 0$，代入 $x=0,y=1,y\'=-\\frac{1}{e}$ 得 $\\frac{1}{e} + e y\'\'(0) - \\frac{2}{e} = 0 \\implies y\'\'(0)=\\frac{1}{e^2}$。',
    rubricKeywords: ['y(0)=1', '-1/e', 'e^y', '2y\'', '1/e^2'],
    gradingRubric: [
      '先代入 $x=0$ 准确解出初值 $y(0)=1$（20分）',
      '正确对隐函数方程求一阶导并代入求得 $y\'(0)=-\\frac{1}{e}$（35分）',
      '正确求二阶导（含 $e^y(y\')^2$ 与 $2y\'$ 项）并解出 $y\'\'(0)=\\frac{1}{e^2}$（45分）',
    ],
    explanation:
      '隐函数求具体点二阶导切忌把 $y\'$ 解成冗长分式再求导！最优雅做法是保留隐式一阶导方程 $e^y y\'+y+xy\'=0$ 直接再求一次导得到 $e^y(y\')^2 + e^y y\'\' + 2y\' + xy\'\' = 0$，随后立即把数值 $(0, 1, -1/e)$ 代入，一步解出 $y\'\'(0)=\\frac{1}{e^2}$。',
    difficulty: 3,
    source: 'seed',
  },

  // ======================== Node 3: 中值定理与导数应用 (q-m2-11 ~ q-m2-15) ========================
  {
    id: 'q-m2-11',
    courseId: 'course-math2',
    nodeId: 'node-m2-3',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '已知函数 $f(x)$ 在 $[0,1]$ 上连续，在 $(0,1)$ 内可导，且 $f(0)=f(1)=0$。要利用罗尔定理证明存在 $\\xi\\in(0,1)$ 使 $f\'(\\xi)+2f(\\xi)=0$，最直接构造的辅助函数 $F(x)$ 是（ ）。',
    options: [
      'A. $F(x) = e^{2x}f(x)$',
      'B. $F(x) = e^{-2x}f(x)$',
      'C. $F(x) = x^2 f(x)$',
      'D. $F(x) = \\ln|f(x)| + 2x$',
    ],
    correctAnswer: 'A',
    explanation:
      '令 $F(x)=e^{2x}f(x)$，则 $F(0)=F(1)=0$ 且 $F\'(x)=e^{2x}(f\'(x)+2f(x))$。由罗尔定理知存在 $\\xi\\in(0,1)$ 使 $F\'(\\xi)=0$，因 $e^{2\\xi}>0$ 即得 $f\'(\\xi)+2f(\\xi)=0$。D 项未排除 $f(x)=0$ 零点，不可取对数。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-12',
    courseId: 'course-math2',
    nodeId: 'node-m2-3',
    type: 'single',
    subjectKind: 'math2',
    prompt: '曲线 $y = \\ln(\\sec x)$ 在点 $x = \\frac{\\pi}{4}$ 处的曲率 $K$ 等于（ ）。',
    options: [
      'A. $\\frac{1}{2}$',
      'B. $\\frac{\\sqrt{2}}{2}$',
      'C. $1$',
      'D. $\\sqrt{2}$',
    ],
    correctAnswer: 'B',
    explanation:
      '求导得 $y\' = \\frac{\\sec x\\tan x}{\\sec x} = \\tan x$，$y\'\' = \\sec^2 x$。代入曲率公式：$$K = \\frac{|y\'\'|}{(1+y\'^2)^{3/2}} = \\frac{\\sec^2 x}{(1+\\tan^2 x)^{3/2}} = \\frac{\\sec^2 x}{\\sec^3 x} = |\\cos x|$$ 当 $x=\\frac{\\pi}{4}$ 时，$K = \\cos\\frac{\\pi}{4} = \\frac{\\sqrt{2}}{2}$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-13',
    courseId: 'course-math2',
    nodeId: 'node-m2-3',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于一元函数极值、拐点与渐近线，下列结论正确的有（多选）：',
    options: [
      'A. 因 $f(x)=x^4$ 满足 $f\'\'(0)=0$，故 $(0,0)$ 是曲线 $y=x^4$ 的拐点',
      'B. 曲线 $y=\\frac{x^2+1}{x-1}$ 有一条铅直渐近线 $x=1$ 和一条斜渐近线 $y=x+1$',
      'C. 闭区间连续函数的最值只能在驻点、不可导点或区间端点处取得',
      'D. 曲线 $y=x\\arctan x$ 在 $x\\to +\\infty$ 与 $x\\to -\\infty$ 处各有不同斜渐近线 $y=\\pm\\frac{\\pi}{2}x - 1$',
    ],
    correctAnswer: ['B', 'C', 'D'],
    explanation:
      'A 项错在 $f\'\'(x)=12x^2\\ge 0$ 在 $x=0$ 两侧不变号，故 $(0,0)$ 不是拐点；B 项将分式拆为 $x+1+\\frac{2}{x-1}$ 一目了然；C 项为闭区间最值铁律；D 项中 $x\\to\\pm\\infty$ 时 $k=\\pm\\frac{\\pi}{2}$，$b=\\lim x(\\arctan x\\mp\\frac{\\pi}{2})=\\lim x(-\\arctan\\frac{1}{x})=-1$，故两条斜渐近线均正确。',
    difficulty: 4,
    source: 'seed',
  },
  {
    id: 'q-m2-14',
    courseId: 'course-math2',
    nodeId: 'node-m2-3',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】设 $f(x) = x^3 - 3x + 1$，求 $f(x)$ 在闭区间 $[-2, 2]$ 上的最大值与最小值，并求曲线 $y = f(x)$ 的拐点坐标。',
    correctAnswer:
      '一阶导 $f\'(x)=3x^2-3=3(x-1)(x+1)$，驻点为 $x=-1,1$。核算驻点与端点值：$f(-2)=-1,\\; f(-1)=3,\\; f(1)=-1,\\; f(2)=3$，故最大值为 $3$、最小值为 $-1$。二阶导 $f\'\'(x)=6x$，在 $x=0$ 左侧 $f\'\'<0$、右侧 $f\'\'>0$，且 $f(0)=1$，故拐点坐标为 $(0,1)$。',
    rubricKeywords: ['3x^2-3', '驻点', '最大值', '3', '-1', '6x', '(0,1)', '变号'],
    gradingRubric: [
      '正确求导 $f\'(x)=3x^2-3$ 并解出驻点 $x=\\pm 1$（30分）',
      '同时比较驻点与闭区间端点 $x=\\pm 2$ 函数值，得出最大值 $3$、最小值 $-1$（40分）',
      '验证二阶导 $f\'\'(x)=6x$ 在 $x=0$ 两侧变号并写出二维拐点坐标 $(0,1)$（30分）',
    ],
    explanation:
      '闭区间最值必须同时纳入驻点与端点比较；拐点必须写成二维坐标 $(0,1)$ 而非仅写 $x=0$，并显式交待 $f\'\'(x)$ 变号依据。',
    difficulty: 2,
    source: 'seed',
  },
  {
    id: 'q-m2-15',
    courseId: 'course-math2',
    nodeId: 'node-m2-3',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【数二压轴证明】设函数 $f(x)$ 在 $[0,1]$ 上二阶可导，满足 $f(0)=f(1)=0$ 且 $\\min_{x\\in[0,1]} f(x) = -1$。证明：至少存在一点 $\\xi\\in(0,1)$，使得 $f\'\'(\\xi) \\ge 8$。',
    correctAnswer:
      '因 $f(x)$ 在 $[0,1]$ 连续且 $f(0)=f(1)=0$，最小值 $-1$ 必在开区间内某点 $c\\in(0,1)$ 处取得，从而 $f(c)=-1,\\; f\'(c)=0$。在 $c$ 点将 $f(0)$ 与 $f(1)$ 分别作二阶带拉格朗日余项的泰勒展开：$$0=f(0)=-1+\\frac{f\'\'(\\xi_1)}{2}c^2,\\quad 0=f(1)=-1+\\frac{f\'\'(\\xi_2)}{2}(1-c)^2$$ 其中 $\\xi_1\\in(0,c),\\;\\xi_2\\in(c,1)$。由于 $c+(1-c)=1$，必有 $c\\le\\frac{1}{2}$ 或 $1-c\\le\\frac{1}{2}$，相应可得 $f\'\'(\\xi_1)=\\frac{2}{c^2}\\ge 8$ 或 $f\'\'(\\xi_2)=\\frac{2}{(1-c)^2}\\ge 8$，证毕。',
    rubricKeywords: ['c∈(0,1)', 'f\'(c)=0', '泰勒', '拉格朗日余项', '2/c^2', '1/2', '8'],
    gradingRubric: [
      '确定最小值点 $c\\in(0,1)$ 满足 $f(c)=-1$ 且由费马引理得 $f\'(c)=0$（25分）',
      '以 $c$ 为中心对 $f(0)$ 和 $f(1)$ 写出二阶带拉格朗日余项泰勒展开式（45分）',
      '利用 $c$ 与 $1-c$ 至少其一不大于 $\\frac{1}{2}$ 推导出存在 $\\xi\\in(0,1)$ 使 $f\'\'(\\xi)\\ge 8$（30分）',
    ],
    explanation:
      '含二阶导数 $f\'\'(\\xi)$ 的不等式证明首选“极值点处泰勒展开消一阶项”策略！找到极值点 $c$ 使 $f\'(c)=0$ 后，向两端点 $0,1$ 展开立刻建立 $f\'\'$ 与距离平方倒数的精确等式，是考研数学二经典母题。',
    difficulty: 5,
    source: 'seed',
  },

  // ======================== Node 4: 不定积分方法 (q-m2-16 ~ q-m2-20) ========================
  {
    id: 'q-m2-16',
    courseId: 'course-math2',
    nodeId: 'node-m2-4',
    type: 'single',
    subjectKind: 'math2',
    prompt: '计算不定积分 $\\int \\frac{dx}{x(1 + \\ln^2 x)}$ 的结果为（ ）。',
    options: [
      'A. $\\ln(1+\\ln^2 x) + C$',
      'B. $\\frac{1}{2}\\ln(1+\\ln^2 x) + C$',
      'C. $\\arcsin(\\ln x) + C$',
      'D. $\\arctan(\\ln x) + C$',
    ],
    correctAnswer: 'D',
    explanation:
      '第一类换元（凑微分）：注意到 $\\frac{dx}{x} = d(\\ln x)$，令 $u=\\ln x$，则原积分 $= \\int\\frac{du}{1+u^2} = \\arctan u + C = \\arctan(\\ln x) + C$。',
    difficulty: 2,
    source: 'seed',
  },
  {
    id: 'q-m2-17',
    courseId: 'course-math2',
    nodeId: 'node-m2-4',
    type: 'single',
    subjectKind: 'math2',
    prompt: '计算不定积分 $\\int \\frac{dx}{x^2 + 4x + 8}$ 的结果为（ ）。',
    options: [
      'A. $\\arctan\\frac{x+2}{2} + C$',
      'B. $\\frac{1}{2}\\arctan\\frac{x+2}{2} + C$',
      'C. $\\frac{1}{4}\\ln\\left|\\frac{x}{x+4}\\right| + C$',
      'D. $\\frac{1}{2}\\arcsin\\frac{x+2}{2} + C$',
    ],
    correctAnswer: 'B',
    explanation:
      '先对分母配方：$x^2+4x+8 = (x+2)^2 + 2^2$。套用 $\\int\\frac{du}{u^2+a^2}=\\frac{1}{a}\\arctan\\frac{u}{a}+C$（其中 $u=x+2, a=2$），得 $\\frac{1}{2}\\arctan\\frac{x+2}{2}+C$。切勿漏掉前面的 $\\frac{1}{a}=\\frac{1}{2}$！',
    difficulty: 2,
    source: 'seed',
  },
  {
    id: 'q-m2-18',
    courseId: 'course-math2',
    nodeId: 'node-m2-4',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于常见不定积分计算与技巧，下列说法正确的有（多选）：',
    options: [
      'A. $\\int x\\ln x\\,dx = \\frac{1}{2}x^2\\ln x - \\frac{1}{4}x^2 + C$',
      'B. $\\int \\frac{dx}{\\sqrt{4-x^2}} = \\frac{1}{2}\\arcsin\\frac{x}{2} + C$',
      'C. $\\int \\frac{dx}{\\sqrt{x^2+9}} = \\ln\\big(x + \\sqrt{x^2+9}\\big) + C$',
      'D. 计算 $\\int x^3 e^x\\,dx$ 时，遵循“反对幂指三”应将 $x^3$ 选作 $u$ 进行分部积分',
    ],
    correctAnswer: ['A', 'C', 'D'],
    explanation:
      'A 项求导验证为 $x\\ln x+\\frac{1}{2}x-\\frac{1}{2}x=x\\ln x$，正确；B 项是典型陷阱，$\\int\\frac{dx}{\\sqrt{a^2-x^2}}=\\arcsin\\frac{x}{a}+C$ 前面「没有」 $\\frac{1}{a}$；C 项由 $\\int\\frac{dx}{\\sqrt{x^2+a^2}}=\\ln|x+\\sqrt{x^2+a^2}|+C$ 且内部恒正得证；D 项正确。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-19',
    courseId: 'course-math2',
    nodeId: 'node-m2-4',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt: '【演草纸步骤分演算】计算不定积分 $$\\int x\\arctan x\\,dx$$',
    correctAnswer:
      '分部积分，令 $u=\\arctan x,\\; dv=x\\,dx$，巧取 $v=\\frac{1}{2}(x^2+1)$：$$\\int x\\arctan x\\,dx = \\frac{1}{2}(x^2+1)\\arctan x - \\frac{1}{2}\\int (x^2+1)\\cdot\\frac{1}{1+x^2}\\,dx = \\frac{1}{2}(x^2+1)\\arctan x - \\frac{1}{2}x + C$$',
    rubricKeywords: ['分部积分', 'arctan', '1/(1+x^2)', '(x^2+1)/2', '-x/2', '+C'],
    gradingRubric: [
      '正确按“反对幂指三”选 $u=\\arctan x,\\; dv=x\\,dx$ 执行分部积分（30分）',
      '准确化简剩余积分 $\\frac{1}{2}\\int\\frac{x^2}{1+x^2}\\,dx = \\frac{1}{2}(x-\\arctan x)$ 或巧取 $v=\\frac{1}{2}(x^2+1)$ 一步约分（45分）',
      '整理得到 $\\frac{1}{2}(x^2+1)\\arctan x - \\frac{1}{2}x + C$ 且未遗漏 $+C$（25分）',
    ],
    explanation:
      '本题小技巧：在 $v=\\int x\\,dx=\\frac{1}{2}x^2+C_0$ 中主动选 $C_0=\\frac{1}{2}$，即 $v=\\frac{1}{2}(x^2+1)$，即可与 $(\\arctan x)\'=\\frac{1}{1+x^2}$ 完美抵消！算完顺手求导验证：$x\\arctan x + \\frac{1}{2}-\\frac{1}{2}=x\\arctan x$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-20',
    courseId: 'course-math2',
    nodeId: 'node-m2-4',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt: '【演草纸步骤分演算】利用有理函数部分分式分解法计算不定积分 $$\\int \\frac{x+5}{x^2+x-2}\\,dx$$',
    correctAnswer:
      '分母因式分解为 $(x-1)(x+2)$。设 $\\frac{x+5}{(x-1)(x+2)} = \\frac{A}{x-1}+\\frac{B}{x+2}$，用遮盖法得 $A=\\frac{1+5}{1+2}=2,\\; B=\\frac{-2+5}{-2-1}=-1$。于是原积分 $= \\int\\left(\\frac{2}{x-1}-\\frac{1}{x+2}\\right)dx = 2\\ln|x-1| - \\ln|x+2| + C$。',
    rubricKeywords: ['(x-1)(x+2)', 'A=2', 'B=-1', '2ln|x-1|', 'ln|x+2|', '+C'],
    gradingRubric: [
      '正确将分母分解为 $(x-1)(x+2)$ 并写出部分分式拆项结构（25分）',
      '正确解出待定系数 $A=2,\\; B=-1$（40分）',
      '准确逐项积分得 $2\\ln|x-1|-\\ln|x+2|+C$（含绝对值与常数 $C$）（35分）',
    ],
    explanation:
      '单实根部分分式推荐用“遮盖法”秒算系数：$A = \\left.\\frac{x+5}{x+2}\\right|_{x=1}=2$，$B = \\left.\\frac{x+5}{x-1}\\right|_{x=-2}=-1$。验算通分 $\\frac{2(x+2)-(x-1)}{(x-1)(x+2)}=\\frac{x+5}{x^2+x-2}$，万无一失。',
    difficulty: 3,
    source: 'seed',
  },

  // ======================== Node 5: 定积分与反常积分 (q-m2-21 ~ q-m2-25) ========================
  {
    id: 'q-m2-21',
    courseId: 'course-math2',
    nodeId: 'node-m2-5',
    type: 'single',
    subjectKind: 'math2',
    prompt: '利用区间再现与点火公式计算定积分 $\\int_0^\\pi x\\sin^3 x\\,dx$ 的值为（ ）。',
    options: [
      'A. $\\frac{\\pi}{3}$',
      'B. $\\frac{\\pi}{2}$',
      'C. $\\frac{2\\pi}{3}$',
      'D. $\\frac{4\\pi}{3}$',
    ],
    correctAnswer: 'C',
    explanation:
      '由区间再现推论 $\\int_0^\\pi x f(\\sin x)\\,dx = \\frac{\\pi}{2}\\int_0^\\pi f(\\sin x)\\,dx$ 得原式 $= \\frac{\\pi}{2}\\int_0^\\pi \\sin^3 x\\,dx$。再由对称性与 Wallis 点火公式：$\\int_0^\\pi \\sin^3 x\\,dx = 2\\int_0^{\\pi/2}\\sin^3 x\\,dx = 2\\cdot\\frac{2}{3} = \\frac{4}{3}$，乘以 $\\frac{\\pi}{2}$ 即得 $\\frac{2\\pi}{3}$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-22',
    courseId: 'course-math2',
    nodeId: 'node-m2-5',
    type: 'single',
    subjectKind: 'math2',
    prompt: '下列四个反常积分中，收敛的是（ ）。',
    options: [
      'A. $\\int_2^{+\\infty} \\frac{dx}{x\\ln x}$',
      'B. $\\int_0^1 \\frac{dx}{\\sqrt{1-x^2}}$',
      'C. $\\int_{-1}^1 \\frac{dx}{x^2}$',
      'D. $\\int_0^{+\\infty} \\frac{dx}{x^{3/2}}$',
    ],
    correctAnswer: 'B',
    explanation:
      '逐项判别：A 项对应 $p=1$ 发散（原函数 $\\ln|\\ln x|\\to+\\infty$）；B 项在唯一瑕点 $x=1^-$ 处 $\\frac{1}{\\sqrt{1-x^2}}\\sim\\frac{1}{\\sqrt{2}(1-x)^{1/2}}$，$q=\\frac{1}{2}<1$ 收敛（且精确值为 $\\arcsin 1-\\arcsin 0=\\frac{\\pi}{2}$）；C 项含内瑕点 $x=0$（$q=2\\ge 1$）发散；D 项在瑕点 $x=0^+$ 处 $q=\\frac{3}{2}\\ge 1$ 发散。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-23',
    courseId: 'course-math2',
    nodeId: 'node-m2-5',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于定积分、变限积分求导与反常积分，下列结论正确的有（多选）：',
    options: [
      'A. $\\int_{-1}^1 \\big(x^3\\cos x + \\sqrt{1-x^2}\\big)\\,dx = \\frac{\\pi}{2}$',
      'B. $\\frac{d}{dx}\\int_0^{x^2} \\sin(t^2)\\,dt = 2x\\sin(x^4)$',
      'C. 因 $\\left(-\\frac{1}{x}\\right)\'=\\frac{1}{x^2}$，故由牛顿-莱布尼茨公式得 $\\int_{-1}^1\\frac{dx}{x^2}=-2$',
      'D. 利用 $\\Gamma$ 函数可得 $\\int_0^{+\\infty} x^2 e^{-x}\\,dx = \\Gamma(3) = 2$',
    ],
    correctAnswer: ['A', 'B', 'D'],
    explanation:
      'A 项中 $x^3\\cos x$ 为奇函数积分为 $0$，$\\sqrt{1-x^2}$ 为单位半圆面积 $\\frac{\\pi}{2}$；B 项严格遵循复合变限求导法则；C 项在积分区间内部 $x=0$ 处被积函数无界发散，绝不可直接套牛顿-莱布尼茨公式；D 项 $\\Gamma(n+1)=n!=2$ 正确。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-24',
    courseId: 'course-math2',
    nodeId: 'node-m2-5',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】求含变限积分的极限 $$\\lim_{x \\to 0} \\frac{\\int_0^x (x-t)\\sin t\\,dt}{x^3}$$',
    correctAnswer:
      '先将外层变量 $x$ 从被积函数中分离：$\\int_0^x (x-t)\\sin t\\,dt = x\\int_0^x\\sin t\\,dt - \\int_0^x t\\sin t\\,dt$。原式为 $0/0$ 型，应用洛必达法则求导：分子导数为 $\\int_0^x\\sin t\\,dt + x\\sin x - x\\sin x = \\int_0^x\\sin t\\,dt$，分母导数为 $3x^2$。再一次洛必达得 $\\lim_{x\\to 0}\\frac{\\sin x}{6x} = \\frac{1}{6}$。',
    rubricKeywords: ['分离', 'x∫', '洛必达', '∫sin t', '3x^2', '1/6'],
    gradingRubric: [
      '正确将含参变限积分拆分为 $x\\int_0^x\\sin t\\,dt - \\int_0^x t\\sin t\\,dt$ 或作换元 $u=x-t$（35分）',
      '正确使用乘积法则与变限积分求导得出第一次洛必达结果 $\\frac{\\int_0^x\\sin t\\,dt}{3x^2}$（35分）',
      '二次洛必达或直接积出 $1-\\cos x\\sim\\frac{1}{2}x^2$ 算得最终极限 $\\frac{1}{6}$（30分）',
    ],
    explanation:
      '变限积分中被积函数含自由变量 $x$ 时，必须先提出来或换元消去 $x$ 再求导！拆开求导后两个 $x\\sin x$ 神奇抵消，留下干净的 $\\int_0^x\\sin t\\,dt$，随后立得极限 $\\frac{1}{6}$。',
    difficulty: 4,
    source: 'seed',
  },
  {
    id: 'q-m2-25',
    courseId: 'course-math2',
    nodeId: 'node-m2-5',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】计算定积分 $$I = \\int_0^{\\frac{\\pi}{2}} \\sin^4 x \\cos^2 x\\,dx$$',
    correctAnswer:
      '将 $\\cos^2 x = 1-\\sin^2 x$ 代入拆分：$I = \\int_0^{\\frac{\\pi}{2}}\\sin^4 x\\,dx - \\int_0^{\\frac{\\pi}{2}}\\sin^6 x\\,dx$。由 Wallis 点火公式：$\\int_0^{\\frac{\\pi}{2}}\\sin^4 x\\,dx = \\frac{3}{4}\\cdot\\frac{1}{2}\\cdot\\frac{\\pi}{2} = \\frac{3\\pi}{16}$，$\\int_0^{\\frac{\\pi}{2}}\\sin^6 x\\,dx = \\frac{5}{6}\\cdot\\frac{3}{4}\\cdot\\frac{1}{2}\\cdot\\frac{\\pi}{2} = \\frac{5\\pi}{32}$。相减得 $I = \\frac{6\\pi-5\\pi}{32} = \\frac{\\pi}{32}$。',
    rubricKeywords: ['1-sin^2', 'Wallis', '点火', '3π/16', '5π/32', 'π/32'],
    gradingRubric: [
      '利用 $\\cos^2 x=1-\\sin^2 x$ 拆为 $\\int_0^{\\pi/2}\\sin^4 x\\,dx - \\int_0^{\\pi/2}\\sin^6 x\\,dx$（30分）',
      '准确套用 Wallis 偶数点火公式分别算出 $\\frac{3\\pi}{16}$ 与 $\\frac{5\\pi}{32}$（45分）',
      '通分相减得到最终答案 $\\frac{\\pi}{32}$（25分）',
    ],
    explanation:
      '凡遇 $\\int_0^{\\pi/2}\\sin^{2m} x\\cos^{2n} x\\,dx$，只需把低次幂转化为 $1-\\sin^2 x$ 拆成纯 $\\sin^{2k} x$ 后用 Wallis 点火公式即可秒算，绝不必展开繁琐的倍角公式！',
    difficulty: 3,
    source: 'seed',
  },

  // ======================== Node 6: 微分方程求解 (q-m2-26 ~ q-m2-30) ========================
  {
    id: 'q-m2-26',
    courseId: 'course-math2',
    nodeId: 'node-m2-6',
    type: 'single',
    subjectKind: 'math2',
    prompt: '二阶常系数非齐次线性微分方程 $y\'\' - 4y\' + 4y = e^{2x}$ 的特解 $y^*$ 应设为（ ）。',
    options: [
      'A. $y^* = A e^{2x}$',
      'B. $y^* = A x e^{2x}$',
      'C. $y^* = A x^2 e^{2x}$',
      'D. $y^* = (Ax + B)e^{2x}$',
    ],
    correctAnswer: 'C',
    explanation:
      '特征方程 $r^2 - 4r + 4 = (r-2)^2 = 0$ 有二重根 $r_1=r_2=2$。自由项指数 $\\lambda=2$ 恰为特征方程的二重根，故特解重数因子 $k=2$，应设 $y^* = A x^2 e^{2x}$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-27',
    courseId: 'course-math2',
    nodeId: 'node-m2-6',
    type: 'single',
    subjectKind: 'math2',
    prompt: '微分方程 $y\'\' + 4y = \\sin 2x$ 的一个特解形式应设为（ ）。',
    options: [
      'A. $A\\sin 2x$',
      'B. $A\\cos 2x + B\\sin 2x$',
      'C. $Ax\\sin 2x$',
      'D. $x(A\\cos 2x + B\\sin 2x)$',
    ],
    correctAnswer: 'D',
    explanation:
      '特征方程 $r^2 + 4 = 0$ 的根为 $r = \\pm 2i$。自由项 $\\sin 2x$ 对应 $\\alpha + i\\beta = 0 + 2i$ 恰为特征单根（$k=1$），且三角特解必须同时设出 $\\cos 2x$ 与 $\\sin 2x$ 两项，故 $y^* = x(A\\cos 2x + B\\sin 2x)$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-28',
    courseId: 'course-math2',
    nodeId: 'node-m2-6',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于常微分方程解的结构与求解方法，下列说法正确的有（多选）：',
    options: [
      'A. 若 $y_1, y_2, y_3$ 是二阶非齐次线性方程的三个解且 $y_2-y_1, y_3-y_1$ 线性无关，则通解为 $y=C_1(y_2-y_1)+C_2(y_3-y_1)+y_1$',
      'B. 伯努利方程 $y\'+P(x)y=Q(x)y^3$ 可通过变量代换 $z=y^{-2}$ 化为一阶线性微分方程',
      'C. 求解缺 $x$ 型方程 $y\'\'=2yy\'$ 时，令 $p=y\'$ 可直接化为 $\\frac{dp}{dx}=2yp$ 并在 $(x,p)$ 平面分离变量',
      'D. 对一阶线性方程 $y\'+\\frac{2}{x}y=x$ 两边同乘积分因子 $x^2$，左侧恰好凑成 $(x^2 y)\'$',
    ],
    correctAnswer: ['A', 'B', 'D'],
    explanation:
      'A 项为二阶非齐次解结构经典定理；B 项 $z=y^{1-n}=y^{-2}$ 正确；C 项错在缺 $x$ 型应把 $p$ 看作 $y$ 的函数，即 $y\'\'=p\\frac{dp}{dy}$，代换后应为 $p\\frac{dp}{dy}=2yp$；D 项 $(x^2 y)\'=x^2y\'+2xy$ 正确。',
    difficulty: 4,
    source: 'seed',
  },
  {
    id: 'q-m2-29',
    courseId: 'course-math2',
    nodeId: 'node-m2-6',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】求一阶线性微分方程初值问题的特解：$$y\' + \\frac{1}{x}y = \\frac{\\sin x}{x}\\;(x>0),\\qquad y(\\pi)=1$$',
    correctAnswer:
      '两边同乘积分因子 $x$ 得 $xy\'+y=\\sin x$，即 $(xy)\'=\\sin x$。积分得 $xy = -\\cos x + C$，故通解为 $y = \\frac{C-\\cos x}{x}$。代入初值 $y(\\pi)=1$ 得 $1 = \\frac{C-(-1)}{\\pi} \\implies C = \\pi - 1$。因此特解为 $y = \\frac{\\pi - 1 - \\cos x}{x}$。',
    rubricKeywords: ['xy', '(xy)\'', '-cos x', 'C', 'π-1', '(π-1-cos x)/x'],
    gradingRubric: [
      '识别为一阶线性方程，乘积分因子 $x$ 或套用通解公式求出 $y=\\frac{C-\\cos x}{x}$（55分）',
      '代入初值条件 $y(\\pi)=1$ 准确解出常数 $C=\\pi-1$（25分）',
      '写出完整特解 $y=\\frac{\\pi-1-\\cos x}{x}$ 并验证无符号错误（20分）',
    ],
    explanation:
      '当 $P(x)=\\frac{1}{x}$ 时，积分因子 $\\mu(x)=e^{\\int\\frac{1}{x}dx}=x$ 直接将方程左侧化为 $(xy)\'$，比死套通解公式更快捷且不易算错符号！',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-30',
    courseId: 'course-math2',
    nodeId: 'node-m2-6',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】求二阶常系数非齐次线性微分方程的通解：$$y\'\' - 3y\' + 2y = 2e^x$$',
    correctAnswer:
      '特征方程 $r^2-3r+2=0$ 得根 $r_1=1, r_2=2$，齐次通解为 $Y=C_1e^x + C_2e^{2x}$。因 $\\lambda=1$ 为特征单根（$k=1$），设特解 $y^*=Axe^x$，求导得 $(y^*)\'=A(1+x)e^x,\\; (y^*)\'\'=A(2+x)e^x$。代入原方程得 $A[(2+x)-3(1+x)+2x]e^x = -Ae^x = 2e^x \\implies A=-2$，故 $y^*=-2xe^x$。通解为 $y = C_1e^x + C_2e^{2x} - 2xe^x$。',
    rubricKeywords: ['r_1=1', 'r_2=2', 'C_1e^x+C_2e^{2x}', 'Axe^x', 'A=-2', '-2xe^x'],
    gradingRubric: [
      '解特征方程得 $r_1=1,r_2=2$ 并写出齐次通解 $Y=C_1e^x+C_2e^{2x}$（30分）',
      '准确识别 $\\lambda=1$ 为特征单根，设特解 $y^*=Axe^x$（25分）',
      '求导代入解出 $A=-2$，合并写出通解 $y=C_1e^x+C_2e^{2x}-2xe^x$（45分）',
    ],
    explanation:
      '解出 $y^*=-2xe^x$ 后，心算核验 $(y^*)\'\'-3(y^*)\'+2y^* = [-2(2+x)+6(1+x)-4x]e^x = 2e^x$，与右端完全吻合。',
    difficulty: 3,
    source: 'seed',
  },

  // ======================== Node 7: 多元函数微分学 (q-m2-31 ~ q-m2-35) ========================
  {
    id: 'q-m2-31',
    courseId: 'course-math2',
    nodeId: 'node-m2-7',
    type: 'single',
    subjectKind: 'math2',
    prompt: '二元函数 $f(x,y) = \\sqrt{x^2 + y^2}$ 在原点 $(0,0)$ 处的性质为（ ）。',
    options: [
      'A. 连续且偏导数存在，但不可微',
      'B. 连续但偏导数不存在，且不可微',
      'C. 不连续且偏导数不存在',
      'D. 连续、偏导数存在且可微',
    ],
    correctAnswer: 'B',
    explanation:
      '显然 $\\lim_{(x,y)\\to(0,0)}\\sqrt{x^2+y^2}=0=f(0,0)$，故在原点连续。按偏导定义：$f_x(0,0)=\\lim_{h\\to 0}\\frac{\\sqrt{h^2}-0}{h}=\\lim_{h\\to 0}\\frac{|h|}{h}$，左右极限分别为 $1$ 和 $-1$，故 $f_x(0,0)$ 不存在（同理 $f_y(0,0)$ 不存在），从而必不可微。几何上该曲面为圆锥面，在顶点处呈尖点。',
    difficulty: 2,
    source: 'seed',
  },
  {
    id: 'q-m2-32',
    courseId: 'course-math2',
    nodeId: 'node-m2-7',
    type: 'single',
    subjectKind: 'math2',
    prompt: '二元函数 $f(x,y) = x^3 + y^3 - 3xy$ 的极值情况为（ ）。',
    options: [
      'A. 在 $(0,0)$ 处取得极大值 $0$',
      'B. 在 $(1,1)$ 处取得极大值 $-1$',
      'C. 在 $(1,1)$ 处取得极小值 $-1$',
      'D. 在 $(0,0)$ 和 $(1,1)$ 处均取得极值',
    ],
    correctAnswer: 'C',
    explanation:
      '令 $f_x=3x^2-3y=0,\\; f_y=3y^2-3x=0$，解得驻点 $(0,0)$ 与 $(1,1)$。计算二阶偏导：$A=f_{xx}=6x,\\; B=f_{xy}=-3,\\; C=f_{yy}=6y$。在 $(0,0)$ 处 $AC-B^2=-9<0$，非极值；在 $(1,1)$ 处 $AC-B^2=36-9=27>0$ 且 $A=6>0$，故在 $(1,1)$ 取得极小值 $f(1,1)=-1$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-33',
    courseId: 'course-math2',
    nodeId: 'node-m2-7',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于二元函数的连续性、偏导数与全微分关系，以下命题正确的有（多选）：',
    options: [
      'A. 若 $f_x(x,y), f_y(x,y)$ 在 $(x_0,y_0)$ 某邻域内连续，则 $f(x,y)$ 在该点必定可微',
      'B. 若 $f_x(x_0,y_0)$ 与 $f_y(x_0,y_0)$ 均存在，则 $f(x,y)$ 在 $(x_0,y_0)$ 必定连续',
      'C. 若 $f(x,y)$ 在 $(x_0,y_0)$ 可微，则它在该点必定连续且两个一阶偏导数都存在',
      'D. 若混合偏导数 $f_{xy}$ 与 $f_{yx}$ 在开区域内连续，则区域内恒有 $f_{xy}=f_{yx}$',
    ],
    correctAnswer: ['A', 'C', 'D'],
    explanation:
      'A、C、D 均为多元微分学核心定理；B 项错误，经典反例为 $f(x,y)=\\frac{xy}{x^2+y^2}\\;((x,y)\\ne(0,0)),\\; f(0,0)=0$，在原点处两偏导均为 $0$，但沿 $y=x$ 趋近时极限为 $\\frac{1}{2}\\ne 0$，并不连续。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-34',
    courseId: 'course-math2',
    nodeId: 'node-m2-7',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】设 $z = f(xy, x+y)$，其中 $f$ 具有二阶连续偏导数，求一阶偏导 $\\frac{\\partial z}{\\partial x}$ 与二阶混合偏导 $\\frac{\\partial^2 z}{\\partial x\\partial y}$。',
    correctAnswer:
      '记中间变量 $u=xy,\\; v=x+y$。由链式法则得 $\\frac{\\partial z}{\\partial x} = y f_1 + f_2$。再对 $y$ 求偏导（注意乘积求导且 $f_1,f_2$ 均为 $u,v$ 的复合函数）：$$\\frac{\\partial^2 z}{\\partial x\\partial y} = f_1 + y(x f_{11} + f_{12}) + (x f_{21} + f_{22})$$ 因 $f$ 具有二阶连续偏导数故 $f_{12}=f_{21}$，整理得 $\\frac{\\partial^2 z}{\\partial x\\partial y} = f_1 + xy f_{11} + (x+y)f_{12} + f_{22}$。',
    rubricKeywords: ['y f_1 + f_2', 'f_1', 'xy f_{11}', '(x+y)f_{12}', 'f_{22}', 'f_{12}=f_{21}'],
    gradingRubric: [
      '准确使用链式法则求出一阶偏导 $\\frac{\\partial z}{\\partial x} = y f_1 + f_2$（30分）',
      '对 $y$ 求二阶偏导时正确执行乘积求导并再次对 $f_1, f_2$ 展开链式法则（50分）',
      '利用混合偏导连续相等 $f_{12}=f_{21}$ 合并同类项得到 $f_1 + xy f_{11} + (x+y)f_{12} + f_{22}$（20分）',
    ],
    explanation:
      '抽象复合二阶偏导务必坚持使用 $f_1,f_2,f_{11},f_{12},f_{22}$ 记号，切忌漏掉对 $y f_1$ 用乘积求导产生的独立项 $f_1$！可用对称性复核：表达式关于 $x,y$ 完全对称，与 $z(x,y)=z(y,x)$ 一致。',
    difficulty: 4,
    source: 'seed',
  },
  {
    id: 'q-m2-35',
    courseId: 'course-math2',
    nodeId: 'node-m2-7',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】用拉格朗日乘数法求目标函数 $f(x,y) = x + 2y$ 在圆周约束 $x^2 + y^2 = 5$ 下的最大值与最小值。',
    correctAnswer:
      '构造拉格朗日函数 $L(x,y,\\lambda) = x + 2y + \\lambda(x^2+y^2-5)$。令 $L_x=1+2\\lambda x=0,\\; L_y=2+2\\lambda y=0,\\; L_\\lambda=x^2+y^2-5=0$。由前两式得 $\\lambda\\ne 0$ 且 $y=2x$，代入约束得 $x^2+4x^2=5 \\implies x=\\pm 1$，得驻点 $(1,2)$ 与 $(-1,-2)$。计算得最大值 $f(1,2)=5$，最小值 $f(-1,-2)=-5$。',
    rubricKeywords: ['L(x,y,λ)', '1+2λx=0', '2+2λy=0', 'y=2x', '(1,2)', '(-1,-2)', '5', '-5'],
    gradingRubric: [
      '正确构造拉格朗日函数 $L(x,y,\\lambda)=x+2y+\\lambda(x^2+y^2-5)$ 并列出三元方程组（35分）',
      '合理消去 $\\lambda$ 得到 $y=2x$ 并代入约束解出两候选点 $(1,2), (-1,-2)$（40分）',
      '比较函数值明确写出最大值 $5$ 与最小值 $-5$（25分）',
    ],
    explanation:
      '连续函数在紧致圆周 $x^2+y^2=5$ 上必达最大最小值，因此驻点函数值的最大与最小即为条件最值。亦可用柯西不等式 $|x+2y|\\le\\sqrt{1^2+2^2}\\sqrt{x^2+y^2}=5$ 秒速复核。',
    difficulty: 3,
    source: 'seed',
  },

  // ======================== Node 8: 二重积分与极坐标 (q-m2-36 ~ q-m2-40) ========================
  {
    id: 'q-m2-36',
    courseId: 'course-math2',
    nodeId: 'node-m2-8',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '设积分区域 $D = \\{(x,y) \\mid x^2 + y^2 \\le 4,\\; y \\ge 0\\}$，则二重积分 $\\iint_D \\sqrt{x^2+y^2}\\,dx\\,dy$ 的值为（ ）。',
    options: [
      'A. $2\\pi$',
      'B. $\\frac{8\\pi}{3}$',
      'C. $\\frac{16\\pi}{3}$',
      'D. $4\\pi$',
    ],
    correctAnswer: 'B',
    explanation:
      '区域 $D$ 为半径 $2$ 的上半圆，在极坐标下为 $0\\le\\theta\\le\\pi,\\; 0\\le r\\le 2$。千万别忘雅可比因子 $r$：$$\\iint_D \\sqrt{x^2+y^2}\\,dx\\,dy = \\int_0^\\pi d\\theta \\int_0^2 r\\cdot r\\,dr = \\pi\\cdot\\left[\\frac{r^3}{3}\\right]_0^2 = \\frac{8\\pi}{3}$$ 选 C 者系漏看 $y\\ge 0$ 条件，选 A 者系漏乘雅可比因子 $r$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-37',
    courseId: 'course-math2',
    nodeId: 'node-m2-8',
    type: 'single',
    subjectKind: 'math2',
    prompt: '交换二次积分 $\\int_0^1 dx \\int_x^1 f(x,y)\\,dy$ 的积分次序，结果为（ ）。',
    options: [
      'A. $\\int_0^1 dy \\int_0^y f(x,y)\\,dx$',
      'B. $\\int_0^1 dy \\int_y^1 f(x,y)\\,dx$',
      'C. $\\int_0^1 dy \\int_0^1 f(x,y)\\,dx$',
      'D. $\\int_0^1 dy \\int_0^{1-y} f(x,y)\\,dx$',
    ],
    correctAnswer: 'A',
    explanation:
      '由原积分限写出不等式组 $0\\le x\\le 1,\\; x\\le y\\le 1$，合成三角形区域 $0\\le x\\le y\\le 1$。改写为 $Y$ 型区域：外层 $0\\le y\\le 1$，内层 $0\\le x\\le y$，即 $\\int_0^1 dy\\int_0^y f(x,y)\\,dx$。',
    difficulty: 2,
    source: 'seed',
  },
  {
    id: 'q-m2-38',
    courseId: 'course-math2',
    nodeId: 'node-m2-8',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于二重积分的对称性与极坐标换元，下列说法正确的有（多选）：',
    options: [
      'A. 偏心圆域 $D=\\{(x,y)\\mid x^2+y^2\\le 2x\\}$ 的极坐标表示为 $-\\frac{\\pi}{2}\\le\\theta\\le\\frac{\\pi}{2},\\; 0\\le r\\le 2\\cos\\theta$',
      'B. 若 $D$ 关于 $y$ 轴对称，则 $\\iint_D (x^3 y^2 + 1)\\,dx\\,dy$ 等于区域 $D$ 的面积 $S_D$',
      'C. 若 $D=\\{(x,y)\\mid x^2+y^2\\le 1\\}$，利用轮换对称性立得 $\\iint_D \\frac{x^2}{x^2+y^2}\\,dx\\,dy = \\frac{\\pi}{2}$',
      'D. 将直角坐标二重积分转为极坐标时，面积微元满足 $dx\\,dy = dr\\,d\\theta$',
    ],
    correctAnswer: ['A', 'B', 'C'],
    explanation:
      'A 项为高频偏心圆定限模板；B 项因 $x^3 y^2$ 关于 $x$ 为奇函数且区域关于 $y$ 轴对称故积分为 $0$；C 项因区域关于 $y=x$ 对称，$I=\\iint_D\\frac{y^2}{x^2+y^2}d\\sigma=\\frac{1}{2}\\iint_D 1\\,d\\sigma=\\frac{\\pi}{2}$；D 项漏掉了雅可比因子 $r$（应为 $r\\,dr\\,d\\theta$）。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-39',
    courseId: 'course-math2',
    nodeId: 'node-m2-8',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt: '【演草纸步骤分演算】计算累次积分 $$I = \\int_0^1 dy \\int_y^1 e^{x^2}\\,dx$$',
    correctAnswer:
      '因 $e^{x^2}$ 原函数非初等，立即交换积分次序。原积分域为 $0\\le y\\le 1,\\; y\\le x\\le 1$，等价于 $0\\le x\\le 1,\\; 0\\le y\\le x$。于是 $$I = \\int_0^1 dx \\int_0^x e^{x^2}\\,dy = \\int_0^1 x e^{x^2}\\,dx = \\left[\\frac{1}{2}e^{x^2}\\right]_0^1 = \\frac{e-1}{2}$$',
    rubricKeywords: ['交换积分次序', '0<=x<=1', '0<=y<=x', 'xe^{x^2}', '(e-1)/2'],
    gradingRubric: [
      '识别 $e^{x^2}$ 不可直接初等积分，画出积分区域并写出交换后的上下限 $0\\le x\\le 1,\\; 0\\le y\\le x$（45分）',
      '计算内层关于 $y$ 的积分得到 $\\int_0^1 x e^{x^2}\\,dx$（25分）',
      '凑微分 $d(x^2)=2x\\,dx$ 算出精确结果 $\\frac{e-1}{2}$（30分）',
    ],
    explanation:
      '考场上凡在二次积分内层见到 $e^{x^2}, \\frac{\\sin x}{x}, \\cos(y^2)$ 等非初等原函数，99% 考察的就是画图交换积分次序！',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-40',
    courseId: 'course-math2',
    nodeId: 'node-m2-8',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】计算二重积分 $$I = \\iint_D (x^2 + y^2)\\,dx\\,dy$$ 其中区域 $D = \\{(x,y) \\mid x^2 + y^2 \\le 2x,\\; y \\ge 0\\}$。',
    correctAnswer:
      '区域 $D$ 是圆 $(x-1)^2+y^2\\le 1$ 的上半部分。转极坐标：$0\\le\\theta\\le\\frac{\\pi}{2},\\; 0\\le r\\le 2\\cos\\theta$。于是 $$I = \\int_0^{\\frac{\\pi}{2}} d\\theta \\int_0^{2\\cos\\theta} r^2\\cdot r\\,dr = \\int_0^{\\frac{\\pi}{2}} \\left[\\frac{r^4}{4}\\right]_0^{2\\cos\\theta} d\\theta = 4\\int_0^{\\frac{\\pi}{2}} \\cos^4\\theta\\,d\\theta$$ 由 Wallis 点火公式得 $I = 4\\cdot\\frac{3}{4}\\cdot\\frac{1}{2}\\cdot\\frac{\\pi}{2} = \\frac{3\\pi}{4}$。',
    rubricKeywords: ['极坐标', '0<=θ<=π/2', '2cosθ', 'r^3', 'cos^4', 'Wallis', '3π/4'],
    gradingRubric: [
      '正确画出偏心半圆区域并写出极坐标限 $0\\le\\theta\\le\\frac{\\pi}{2},\\; 0\\le r\\le 2\\cos\\theta$（35分）',
      '准确代入 $x^2+y^2=r^2$ 及雅可比因子 $r$，算出内层积分 $4\\cos^4\\theta$（35分）',
      '利用 Wallis 点火公式无误求出最终值 $\\frac{3\\pi}{4}$（30分）',
    ],
    explanation:
      '本题完美串联数二两大必考技能：偏心圆极坐标定限 + Wallis 点火公式！亦可用平移换元 $x=1+u,y=v$ 在标准单位上半圆上验算得 $\\frac{\\pi}{2}+\\frac{\\pi}{4}=\\frac{3\\pi}{4}$。',
    difficulty: 4,
    source: 'seed',
  },

  // ======================== Node 9: 高数综合压轴与物理几何应用 (q-m2-41 ~ q-m2-45) ========================
  {
    id: 'q-m2-41',
    courseId: 'course-math2',
    nodeId: 'node-m2-9',
    type: 'single',
    subjectKind: 'math2',
    prompt: '由曲线 $y = \\sin x\\;(0\\le x\\le\\pi)$ 与 $x$ 轴围成的平面图形绕 $y$ 轴旋转一周所得旋转体的体积为（ ）。',
    options: [
      'A. $\\pi^2$',
      'B. $\\frac{\\pi^2}{2}$',
      'C. $2\\pi^2$',
      'D. $4\\pi^2$',
    ],
    correctAnswer: 'C',
    explanation:
      '绕 $y$ 轴旋转首选柱壳法：$V_y = 2\\pi\\int_0^\\pi x\\sin x\\,dx$。用区间再现推论得 $\\int_0^\\pi x\\sin x\\,dx = \\frac{\\pi}{2}\\int_0^\\pi\\sin x\\,dx = \\frac{\\pi}{2}\\cdot 2 = \\pi$，故 $V_y = 2\\pi\\cdot\\pi = 2\\pi^2$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-42',
    courseId: 'course-math2',
    nodeId: 'node-m2-9',
    type: 'single',
    subjectKind: 'math2',
    prompt: '均匀平面薄片占据单位上半圆 $D = \\{(x,y)\\mid x^2+y^2\\le 1,\\; y\\ge 0\\}$，其形心纵坐标 $\\bar{y}$ 等于（ ）。',
    options: [
      'A. $\\frac{2}{3\\pi}$',
      'B. $\\frac{4}{3\\pi}$',
      'C. $\\frac{1}{2}$',
      'D. $\\frac{8}{3\\pi}$',
    ],
    correctAnswer: 'B',
    explanation:
      '半圆面积 $S_D = \\frac{\\pi}{2}$；静矩 $\\iint_D y\\,d\\sigma = \\int_0^\\pi\\sin\\theta\\,d\\theta\\int_0^1 r^2\\,dr = 2\\cdot\\frac{1}{3} = \\frac{2}{3}$。故形心纵坐标 $\\bar{y} = \\frac{2/3}{\\pi/2} = \\frac{4}{3\\pi}$。亦可用古尔丁定理验算：半圆绕 $x$ 轴旋转得单位球体积 $\\frac{4}{3}\\pi = 2\\pi\\bar{y}\\cdot\\frac{\\pi}{2} \\implies \\bar{y}=\\frac{4}{3\\pi}$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-43',
    courseId: 'course-math2',
    nodeId: 'node-m2-9',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于定积分在几何与物理中的核心应用公式（设 $f(x)\\ge 0$ 光滑），以下正确的有（多选）：',
    options: [
      'A. 极坐标曲线 $r=r(\\theta)\\;(\\alpha\\le\\theta\\le\\beta)$ 的弧长为 $L = \\int_\\alpha^\\beta \\sqrt{r^2 + r\'^2}\\,d\\theta$',
      'B. 曲线 $y=f(x)\\;(a\\le x\\le b)$ 绕 $x$ 轴旋转的侧面积为 $S_x = 2\\pi\\int_a^b f(x)\\sqrt{1+[f\'(x)]^2}\\,dx$',
      'C. 曲线 $y=f(x)\\;(a\\le x\\le b)$ 绕 $x$ 轴旋转的侧面积为 $S_x = 2\\pi\\int_a^b f(x)\\,dx$',
      'D. 区域 $0\\le y\\le f(x)\\;(0\\le a\\le x\\le b)$ 绕 $x$ 轴体积为 $\\pi\\int_a^b f^2(x)\\,dx$，绕 $y$ 轴体积为 $2\\pi\\int_a^b x f(x)\\,dx$',
    ],
    correctAnswer: ['A', 'B', 'D'],
    explanation:
      'A、B、D 均完全准确；C 项是数二最高频错误之一，旋转体侧面积微元必须是圆台侧面积 $2\\pi|y|\\,ds = 2\\pi|y|\\sqrt{1+y\'^2}\\,dx$，绝不可用 $dx$ 替代弧微分 $ds$！',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-44',
    courseId: 'course-math2',
    nodeId: 'node-m2-9',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt: '【演草纸步骤分演算】求平面曲线 $y = \\frac{2}{3}x^{\\frac{3}{2}}$ 在区间 $[0, 3]$ 上的弧长 $L$。',
    correctAnswer:
      '先求导得 $y\' = x^{\\frac{1}{2}} = \\sqrt{x}$，于是弧长微元 $ds = \\sqrt{1 + y\'^2}\\,dx = \\sqrt{1 + x}\\,dx$。积分得 $$L = \\int_0^3 \\sqrt{1+x}\\,dx = \\left[\\frac{2}{3}(1+x)^{\\frac{3}{2}}\\right]_0^3 = \\frac{2}{3}(4^{\\frac{3}{2}} - 1) = \\frac{14}{3}$$',
    rubricKeywords: ['y\'=√x', 'sqrt(1+y\'^2)', 'sqrt(1+x)', '2/3', '14/3'],
    gradingRubric: [
      '正确求导 $y\'=x^{1/2}$ 并写出直角坐标弧长公式 $L=\\int_0^3\\sqrt{1+y\'^2}\\,dx$（35分）',
      '化简被积函数为 $\\sqrt{1+x}$ 并求出原函数 $\\frac{2}{3}(1+x)^{3/2}$（35分）',
      '代入上下限 $0, 3$ 算出精确弧长 $\\frac{14}{3}$（30分）',
    ],
    explanation:
      '曲线弧长题的常见套路是 $1+y\'^2$ 恰好化为完全平方或简单一次式 $\\sqrt{1+x}$。计算 $(1+3)^{3/2}=4^{3/2}=8$，切忌漏减下限处的 $1$！',
    difficulty: 2,
    source: 'seed',
  },
  {
    id: 'q-m2-45',
    courseId: 'course-math2',
    nodeId: 'node-m2-9',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【数二物理应用】一底面半径 $R = 2\\,\\text{m}$、高 $H = 3\\,\\text{m}$ 的直立圆柱形蓄水池装满清水（水密度为 $\\rho$，重力加速度为 $g$）。求将池中水全部抽到池口上方边缘所需做的功 $W$。',
    correctAnswer:
      '建立向下坐标轴：取池口水面为 $x=0$，池底为 $x=3$。在深度 $x$ 处取厚 $dx$ 的水平薄水层，其体积 $dV = \\pi R^2\\,dx = 4\\pi\\,dx$，重力 $dG = 4\\pi\\rho g\\,dx$，提升到池口需移动距离 $x$，故微元功 $dW = 4\\pi\\rho g x\\,dx$。积分得 $$W = \\int_0^3 4\\pi\\rho g x\\,dx = 4\\pi\\rho g \\cdot \\left[\\frac{x^2}{2}\\right]_0^3 = 18\\pi\\rho g$$',
    rubricKeywords: ['微元', 'dV=4πdx', 'dW', '∫_0^3', '18πρg'],
    gradingRubric: [
      '建立合理竖直坐标系并准确写出深度 $x$ 处薄水层重力微元 $dG = 4\\pi\\rho g\\,dx$（35分）',
      '确定该层水提升至池口的路程为 $x$，列出定积分 $W=\\int_0^3 4\\pi\\rho g x\\,dx$（35分）',
      '正确积分算出总抽水功 $W = 18\\pi\\rho g$（30分）',
    ],
    explanation:
      '物理复核法：总水重 $G = \\rho g\\cdot(\\pi\\cdot 2^2\\cdot 3) = 12\\pi\\rho g$，水的质心位于池口下方 $\\frac{H}{2}=1.5\\,\\text{m}$ 处，抽水总功等于克服重力提升质心所做的功 $12\\pi\\rho g\\times 1.5 = 18\\pi\\rho g$，瞬间验证无误！',
    difficulty: 3,
    source: 'seed',
  },

  // ======================== Node 10: 行列式与矩阵的秩 (q-m2-46 ~ q-m2-50) ========================
  {
    id: 'q-m2-46',
    courseId: 'course-math2',
    nodeId: 'node-m2-10',
    type: 'single',
    subjectKind: 'math2',
    prompt: '设 $A$ 为 $3$ 阶方阵且 $|A| = 2$，$A^*$ 为 $A$ 的伴随矩阵，则行列式 $|2A^* - A^{-1}|$ 等于（ ）。',
    options: [
      'A. $\\frac{3}{2}$',
      'B. $12$',
      'C. $\\frac{27}{2}$',
      'D. $54$',
    ],
    correctAnswer: 'C',
    explanation:
      '由伴随矩阵恒等式 $AA^*=|A|E$ 得 $A^* = |A|A^{-1} = 2A^{-1}$。因此 $2A^* - A^{-1} = 4A^{-1} - A^{-1} = 3A^{-1}$。因 $A$ 是 $3$ 阶矩阵，由 $|kB|=k^n|B|$ 得 $|3A^{-1}| = 3^3|A^{-1}| = \\frac{27}{|A|} = \\frac{27}{2}$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-47',
    courseId: 'course-math2',
    nodeId: 'node-m2-10',
    type: 'single',
    subjectKind: 'math2',
    prompt: '已知 $A$ 为 $4$ 阶矩阵，且 $r(A) = 3$，则其伴随矩阵 $A^*$ 的秩 $r(A^*)$ 为（ ）。',
    options: [
      'A. $0$',
      'B. $1$',
      'C. $3$',
      'D. $4$',
    ],
    correctAnswer: 'B',
    explanation:
      '记住伴随矩阵秩的三段定理（对 $n$ 阶矩阵 $A$）：$r(A)=n \\implies r(A^*)=n$；$r(A)=n-1 \\implies r(A^*)=1$；$r(A)<n-1 \\implies r(A^*)=0$。此处 $n=4,\\; r(A)=3=n-1$，故 $r(A^*)=1$。',
    difficulty: 2,
    source: 'seed',
  },
  {
    id: 'q-m2-48',
    courseId: 'course-math2',
    nodeId: 'node-m2-10',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于实矩阵的秩及其不等式性质，以下结论正确的有（多选）：',
    options: [
      'A. 对任意 $m\\times n$ 实矩阵 $A$，恒有 $r(A^T A) = r(AA^T) = r(A)$',
      'B. 若 $n$ 阶矩阵 $A,B$ 满足 $AB = O$，则必有 $r(A) + r(B) \\le n$',
      'C. 若 $n$ 阶幂等矩阵 $A$ 满足 $A^2 = A$，则必有 $r(A) + r(E - A) = n$',
      'D. 对任意同型矩阵 $A,B$，恒有 $r(A + B) = r(A) + r(B)$',
    ],
    correctAnswer: ['A', 'B', 'C'],
    explanation:
      'A 项由 $Ax=0$ 与 $A^TAx=0$ 同解得证；B 项是 Sylvester 秩不等式 $r(A)+r(B)-n\\le r(AB)=0$ 的直接推论；C 项联立 $r(A)+r(E-A)\\ge r(E)=n$ 与 $A(E-A)=O\\implies r(A)+r(E-A)\\le n$ 即得等号；D 项应为 $r(A+B)\\le r(A)+r(B)$。',
    difficulty: 4,
    source: 'seed',
  },
  {
    id: 'q-m2-49',
    courseId: 'course-math2',
    nodeId: 'node-m2-10',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】利用行和相等技巧计算 $4$ 阶行列式：$$D_4 = \\begin{vmatrix} 1 & 2 & 3 & 4 \\\\ 2 & 3 & 4 & 1 \\\\ 3 & 4 & 1 & 2 \\\\ 4 & 1 & 2 & 3 \\end{vmatrix}$$',
    correctAnswer:
      '各行元素之和均为 $10$。将第 $2,3,4$ 列全部加到第 $1$ 列并提取公因子 $10$，再用第 $1$ 行分别消去第 $2,3,4$ 行首元素得：$$D_4 = 10\\begin{vmatrix} 1 & 2 & 3 & 4 \\\\ 0 & 1 & 1 & -3 \\\\ 0 & 2 & -2 & -2 \\\\ 0 & -1 & -1 & -1 \\end{vmatrix} = 10\\begin{vmatrix} 1 & 1 & -3 \\\\ 2 & -2 & -2 \\\\ -1 & -1 & -1 \\end{vmatrix}$$ 第 $3$ 行加第 $1$ 行得 $(0,0,-4)$，按第 $3$ 行展开：$D_4 = 10\\cdot(-4)\\cdot\\begin{vmatrix} 1 & 1 \\\\ 2 & -2 \\end{vmatrix} = -40\\cdot(-4) = 160$。',
    rubricKeywords: ['行和', '10', '提取', '化零', '-4', '160'],
    gradingRubric: [
      '识别每行元素和相等特征，将后三列加到第一列提取公因子 $10$（30分）',
      '利用行初等变换消元降阶为 $3$ 阶行列式且无符号失误（40分）',
      '继续化零展开准确求出行列式的值 $160$（30分）',
    ],
    explanation:
      '高阶数值行列式最忌硬套拉普拉斯展开！先观察行和/列和是否相等，提取公因子化出全 $1$ 列后一步清零降阶，计算量立减 $80\\%$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-50',
    courseId: 'course-math2',
    nodeId: 'node-m2-10',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】设列向量 $\\alpha = (1, 1, -1)^T,\\; \\beta = (1, 2, 1)^T$，矩阵 $A = \\alpha\\beta^T$，求矩阵的 $10$ 次幂 $A^{10}$。',
    correctAnswer:
      '利用秩为 $1$ 矩阵结合律：$\\beta^T\\alpha = 1\\cdot 1 + 2\\cdot 1 + 1\\cdot(-1) = 2$。因此 $A^2 = (\\alpha\\beta^T)(\\alpha\\beta^T) = \\alpha(\\beta^T\\alpha)\\beta^T = 2A$，递推得 $A^{10} = (\\beta^T\\alpha)^9 A = 2^9 A = 512A$。展开 $A = \\alpha\\beta^T = \\begin{pmatrix} 1 & 2 & 1 \\\\ 1 & 2 & 1 \\\\ -1 & -2 & -1 \\end{pmatrix}$，故 $$A^{10} = 512\\begin{pmatrix} 1 & 2 & 1 \\\\ 1 & 2 & 1 \\\\ -1 & -2 & -1 \\end{pmatrix}$$',
    rubricKeywords: ['β^Tα=2', '结合律', '2^9', '512', 'αβ^T'],
    gradingRubric: [
      '准确运用矩阵乘法结合律写出 $A^k = (\\beta^T\\alpha)^{k-1}A$（40分）',
      '无误计算内积标量 $\\beta^T\\alpha = 2$ 并得出系数 $2^9 = 512$（30分）',
      '准确写出 $A=\\alpha\\beta^T$ 的 $3\\times 3$ 矩阵并给出最终结果 $512A$（30分）',
    ],
    explanation:
      '凡遇秩为 $1$ 矩阵 $A=\\alpha\\beta^T$ 求高次幂，牢记 $A^k = (\\operatorname{tr}(A))^{k-1}A = (\\beta^T\\alpha)^{k-1}A$，三行即可秒杀！',
    difficulty: 3,
    source: 'seed',
  },

  // ======================== Node 11: 向量组相关性与线性方程组 (q-m2-51 ~ q-m2-55) ========================
  {
    id: 'q-m2-51',
    courseId: 'course-math2',
    nodeId: 'node-m2-11',
    type: 'single',
    subjectKind: 'math2',
    prompt: '设 $\\eta_1, \\eta_2, \\eta_3$ 是非齐次线性方程组 $Ax = b$ 的三个解，则下列向量中必定仍是 $Ax = b$ 的解的是（ ）。',
    options: [
      'A. $\\eta_1 + \\eta_2$',
      'B. $\\eta_1 - \\eta_2$',
      'C. $2\\eta_1 - \\eta_2$',
      'D. $\\frac{1}{2}\\eta_1 + \\frac{1}{2}\\eta_2 - \\eta_3$',
    ],
    correctAnswer: 'C',
    explanation:
      '检验 $A(c_1\\eta_1+c_2\\eta_2+c_3\\eta_3) = (c_1+c_2+c_3)b$：系数之和等于 $1$ 才是 $Ax=b$ 的解，系数之和等于 $0$ 是对应齐次方程 $Ax=0$ 的解。仅 C 项系数和 $2+(-1)=1$ 满足要求！',
    difficulty: 2,
    source: 'seed',
  },
  {
    id: 'q-m2-52',
    courseId: 'course-math2',
    nodeId: 'node-m2-11',
    type: 'single',
    subjectKind: 'math2',
    prompt: '已知 $A$ 是 $4 \\times 5$ 矩阵且 $r(A) = 3$，则齐次线性方程组 $Ax = 0$ 的基础解系所含解向量的个数为（ ）。',
    options: [
      'A. $1$',
      'B. $2$',
      'C. $3$',
      'D. $5$',
    ],
    correctAnswer: 'B',
    explanation:
      '齐次线性方程组 $Ax=0$ 解空间维数（基础解系向量个数）等于「未知数个数（列数 $n$）减去系数矩阵的秩 $r(A)$」：$n - r(A) = 5 - 3 = 2$。切勿误用行数 $m=4$ 去减！',
    difficulty: 2,
    source: 'seed',
  },
  {
    id: 'q-m2-53',
    courseId: 'course-math2',
    nodeId: 'node-m2-11',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于向量组的线性相关性与线性方程组解的判定，下列结论正确的有（多选）：',
    options: [
      'A. 若向量组 $\\alpha_1,\\alpha_2,\\alpha_3$ 线性无关，则 $\\alpha_1+\\alpha_2,\\; \\alpha_2+\\alpha_3,\\; \\alpha_3+\\alpha_1$ 也线性无关',
      'B. 若向量组 $\\alpha_1,\\alpha_2,\\alpha_3$ 线性无关，则 $\\alpha_1-\\alpha_2,\\; \\alpha_2-\\alpha_3,\\; \\alpha_3-\\alpha_1$ 也线性无关',
      'C. 向量 $\\beta$ 可由 $\\alpha_1,\\dots,\\alpha_s$ 唯一线性表出的充要条件是 $r(A) = r(A,\\beta) = s$',
      'D. 齐次方程组 $Ax=0$ 与 $Bx=0$ 同解的充要条件是 $r(A) = r(B) = r\\begin{pmatrix}A\\\\B\\end{pmatrix}$',
    ],
    correctAnswer: ['A', 'C', 'D'],
    explanation:
      'A 项过渡矩阵行列式为 $\\begin{vmatrix}1&0&1\\\\1&1&0\\\\0&1&1\\end{vmatrix}=2\\ne 0$，故线性无关；B 项三向量直接相加为零向量，必定线性相关；C、D 项分别为唯一表出定理与同解三秩相等充要条件。',
    difficulty: 4,
    source: 'seed',
  },
  {
    id: 'q-m2-54',
    courseId: 'course-math2',
    nodeId: 'node-m2-11',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】求齐次线性方程组的基础解系和通解：$$\\begin{cases} x_1 + 2x_2 - x_3 + 3x_4 = 0 \\\\ 2x_1 + 4x_2 - x_3 + 5x_4 = 0 \\\\ x_1 + 2x_2 + x_3 + x_4 = 0 \\end{cases}$$',
    correctAnswer:
      '对系数矩阵作初等行变换化行最简形：$$A = \\begin{pmatrix} 1 & 2 & -1 & 3 \\\\ 2 & 4 & -1 & 5 \\\\ 1 & 2 & 1 & 1 \\end{pmatrix} \\to \\begin{pmatrix} 1 & 2 & -1 & 3 \\\\ 0 & 0 & 1 & -1 \\\\ 0 & 0 & 2 & -2 \\end{pmatrix} \\to \\begin{pmatrix} 1 & 2 & 0 & 2 \\\\ 0 & 0 & 1 & -1 \\\\ 0 & 0 & 0 & 0 \\end{pmatrix}$$ 得 $r(A)=2$，同解方程组为 $x_1=-2x_2-2x_4,\\; x_3=x_4$。取自由未知量 $(x_2,x_4)$ 分别为 $(1,0)$ 与 $(0,1)$，得基础解系 $\\xi_1=(-2,1,0,0)^T,\\; \\xi_2=(-2,0,1,1)^T$，通解为 $x = k_1\\xi_1 + k_2\\xi_2\\;(k_1,k_2\\in\\mathbb{R})$。',
    rubricKeywords: ['行最简', 'r(A)=2', '自由未知量', '(-2,1,0,0)', '(-2,0,1,1)', 'k_1'],
    gradingRubric: [
      '只用初等行变换将系数矩阵化为行最简形并确定 $r(A)=2$（40分）',
      '正确写出主未知量与自由未知量关系 $x_1=-2x_2-2x_4,\\; x_3=x_4$（25分）',
      '赋值写出两个线性无关基础解系 $\\xi_1=(-2,1,0,0)^T,\\; \\xi_2=(-2,0,1,1)^T$ 及通解（35分）',
    ],
    explanation:
      '求出基础解系后，务必把 $\\xi_1, \\xi_2$ 代回原三个方程口算检验一遍，3 秒即可确保零失分！',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-55',
    courseId: 'course-math2',
    nodeId: 'node-m2-11',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【含参方程组大题】讨论参数 $a$ 取何值时，线性方程组 $$\\begin{cases} x_1 + x_2 + x_3 = 1 \\\\ x_1 + 2x_2 + a x_3 = 2 \\\\ x_1 + 4x_2 + a^2 x_3 = a + 2 \\end{cases}$$ 有唯一解、无解、有无穷多解？并在有无穷多解时求出其通解。',
    correctAnswer:
      '对增广矩阵作初等行变换：$$(A\\,|\\,b) = \\begin{pmatrix} 1 & 1 & 1 & 1 \\\\ 1 & 2 & a & 2 \\\\ 1 & 4 & a^2 & a+2 \\end{pmatrix} \\to \\begin{pmatrix} 1 & 1 & 1 & 1 \\\\ 0 & 1 & a-1 & 1 \\\\ 0 & 3 & a^2-1 & a+1 \\end{pmatrix} \\to \\begin{pmatrix} 1 & 1 & 1 & 1 \\\\ 0 & 1 & a-1 & 1 \\\\ 0 & 0 & (a-1)(a-2) & a-2 \\end{pmatrix}$$ ① 当 $a\\ne 1$ 且 $a\\ne 2$ 时，$r(A)=r(A,b)=3$，有唯一解；② 当 $a=1$ 时，末行为 $(0,0,0\\,|\\,-1)$，$r(A)=2\\ne r(A,b)=3$，无解；③ 当 $a=2$ 时，末行全零，$r(A)=r(A,b)=2<3$，有无穷多解。此时继续行化简得 $x_1=0,\\; x_2=1-x_3$，通解为 $x = (0,1,0)^T + k(0,-1,1)^T\\;(k\\in\\mathbb{R})$。',
    rubricKeywords: ['增广矩阵', '(a-1)(a-2)', 'a-2', 'a=1', '无解', 'a=2', '(0,1,0)', '(0,-1,1)'],
    gradingRubric: [
      '对增广矩阵 $(A\\,|\\,b)$ 正确施行初等行变换得到末行 $(0,0,(a-1)(a-2)\\,|\\,a-2)$（40分）',
      '完整讨论三种情形：$a\\ne 1,2$ 唯一解；$a=1$ 无解；$a=2$ 无穷多解（30分）',
      '当 $a=2$ 时正确求出非齐次特解与齐次基础解系，写出通解 $(0,1,0)^T+k(0,-1,1)^T$（30分）',
    ],
    explanation:
      '处理含参非齐次方程组切忌提前除以含参因子 $(a-1)$ 或 $(a-2)$！保持多项式形式化出阶梯形后，临界点 $a=1,2$ 一览无余。',
    difficulty: 4,
    source: 'seed',
  },

  // ======================== Node 12: 特征值特征向量与二次型 (q-m2-56 ~ q-m2-60) ========================
  {
    id: 'q-m2-56',
    courseId: 'course-math2',
    nodeId: 'node-m2-12',
    type: 'single',
    subjectKind: 'math2',
    prompt: '已知 $3$ 阶矩阵 $A$ 的特征值为 $1,\\; 2,\\; -3$，$A^*$ 为其伴随矩阵，则行列式 $|A^* + 2E|$ 的值为（ ）。',
    options: [
      'A. $-16$',
      'B. $8$',
      'C. $12$',
      'D. $16$',
    ],
    correctAnswer: 'D',
    explanation:
      '先由特征值乘积算 $|A| = 1\\times 2\\times(-3) = -6$。因为 $A$ 可逆，伴随矩阵 $A^* = |A|A^{-1}$ 的特征值为 $\\frac{|A|}{\\lambda_i}$，即 $-6,\\; -3,\\; 2$。从而 $A^*+2E$ 的特征值为 $-4,\\; -1,\\; 4$，故 $|A^*+2E| = (-4)\\times(-1)\\times 4 = 16$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-57',
    courseId: 'course-math2',
    nodeId: 'node-m2-12',
    type: 'single',
    subjectKind: 'math2',
    prompt: '实二次型 $f(x_1,x_2,x_3) = x_1^2 + 2x_2^2 + t x_3^2 + 2x_1x_2 + 2x_1x_3$ 为正定二次型的充要条件是（ ）。',
    options: [
      'A. $t > 0$',
      'B. $t > 1$',
      'C. $t > 2$',
      'D. $t \\ge 2$',
    ],
    correctAnswer: 'C',
    explanation:
      '写出实对称矩阵 $A = \\begin{pmatrix} 1 & 1 & 1 \\\\ 1 & 2 & 0 \\\\ 1 & 0 & t \\end{pmatrix}$（注意交叉项系数除以 $2$！）。计算各阶顺序主子式：$\\Delta_1 = 1 > 0$，$\\Delta_2 = \\begin{vmatrix}1&1\\\\1&2\\end{vmatrix} = 1 > 0$，$\\Delta_3 = 2t - t - 2 = t - 2$。正定充要条件为 $\\Delta_1,\\Delta_2,\\Delta_3$ 全部严格大于 $0$，即 $t > 2$。',
    difficulty: 3,
    source: 'seed',
  },
  {
    id: 'q-m2-58',
    courseId: 'course-math2',
    nodeId: 'node-m2-12',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于实对称矩阵、相似与合同以及正定二次型，下列说法正确的有（多选）：',
    options: [
      'A. 任意实对称矩阵必可正交相似于对角矩阵 $Q^TAQ=\\Lambda$，且不同特征值对应的特征向量必正交',
      'B. 两实对称矩阵相似的充要条件是特征值完全相同；合同的充要条件是正负惯性指数 $(p,q)$ 相同',
      'C. 若两个 $n$ 阶方阵具有相同的特征多项式，则它们一定相似',
      'D. 实对称矩阵 $A$ 正定的充要条件是 $A$ 的全部特征值均严格大于 $0$',
    ],
    correctAnswer: ['A', 'B', 'D'],
    explanation:
      'A、B、D 均是线性代数压轴板块黄金定理；C 项错误，例如单位阵 $E = \\begin{pmatrix}1&0\\\\0&1\\end{pmatrix}$ 与若当块 $\\begin{pmatrix}1&1\\\\0&1\\end{pmatrix}$ 特征多项式同为 $(\\lambda-1)^2$ 但并不相似（前者可对角化而后者不可）。',
    difficulty: 4,
    source: 'seed',
  },
  {
    id: 'q-m2-59',
    courseId: 'course-math2',
    nodeId: 'node-m2-12',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【线代压轴大题】求一个正交变换 $x = Qy$，将实二次型 $$f(x_1,x_2,x_3) = 2x_1^2 + 2x_2^2 + 2x_3^2 + 2x_1x_2 + 2x_1x_3 + 2x_2x_3$$ 化为标准形，并写出标准形表达式。',
    correctAnswer:
      '实对称矩阵 $A = \\begin{pmatrix} 2 & 1 & 1 \\\\ 1 & 2 & 1 \\\\ 1 & 1 & 2 \\end{pmatrix} = E + J$（$J$ 为全 $1$ 秩 $1$ 矩阵），特征值为 $\\lambda_1=4,\\; \\lambda_2=\\lambda_3=1$。① 对 $\\lambda_1=4$，解 $(4E-A)x=0$ 得 $\\alpha_1=(1,1,1)^T$，单位化得 $q_1=\\frac{1}{\\sqrt{3}}(1,1,1)^T$；② 对 $\\lambda_2=\\lambda_3=1$，解 $x_1+x_2+x_3=0$ 得基础解系 $\\alpha_2=(1,-1,0)^T,\\; \\alpha_3=(1,0,-1)^T$。施密特正交化得 $\\beta_2=(1,-1,0)^T,\\; \\beta_3=\\alpha_3-\\frac{1}{2}\\beta_2=\\frac{1}{2}(1,1,-2)^T$，单位化得 $q_2=\\frac{1}{\\sqrt{2}}(1,-1,0)^T,\\; q_3=\\frac{1}{\\sqrt{6}}(1,1,-2)^T$。拼成正交矩阵 $Q=(q_1,q_2,q_3)$，经正交变换 $x=Qy$ 得标准形 $f = 4y_1^2 + y_2^2 + y_3^2$。',
    rubricKeywords: ['λ_1=4', 'λ_2=λ_3=1', '(1,1,1)', '施密特', '(1,-1,0)', '(1,1,-2)', '4y_1^2+y_2^2+y_3^2'],
    gradingRubric: [
      '正确写出实对称矩阵 $A$ 并准确求出特征值 $\\lambda_1=4,\\; \\lambda_2=\\lambda_3=1$（25分）',
      '正确解出各特征值对应特征向量，并对二重特征值 $\\lambda=1$ 的特征向量完成施密特正交化（40分）',
      '将三个正交特征向量全部单位化拼成正交矩阵 $Q$，并写出对应标准形 $4y_1^2+y_2^2+y_3^2$（35分）',
    ],
    explanation:
      '对于全 $1$ 矩阵加常数倍单位阵 $aE+bJ$，特征值直接秒出 $a+nb$（单重）与 $a$（$n-1$ 重）！施密特正交化后务必心算两两内积为 $0$ 且每列模长为 $1$。',
    difficulty: 5,
    source: 'seed',
  },
  {
    id: 'q-m2-60',
    courseId: 'course-math2',
    nodeId: 'node-m2-12',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】已知矩阵 $A = \\begin{pmatrix} 2 & 0 & 0 \\\\ 0 & 2 & 1 \\\\ a & 0 & 1 \\end{pmatrix}$ 可相似对角化，求参数 $a$ 的值，并求可逆矩阵 $P$ 使 $P^{-1}AP = \\Lambda$。',
    correctAnswer:
      '特征多项式 $|\\lambda E - A| = (\\lambda-2)^2(\\lambda-1) = 0$，特征值为 $\\lambda_1=\\lambda_2=2,\\; \\lambda_3=1$。$A$ 可相似对角化当且仅当二重特征值 $\\lambda=2$ 对应两个线性无关特征向量，即 $r(2E-A) = 3 - 2 = 1$。计算 $2E-A = \\begin{pmatrix} 0 & 0 & 0 \\\\ 0 & 0 & -1 \\\\ -a & 0 & 1 \\end{pmatrix}$，其秩为 $1$ 当且仅当 $a = 0$。当 $a=0$ 时：① 对 $\\lambda=2$ 解 $(2E-A)x=0$ 得 $x_3=0$，取 $\\xi_1=(1,0,0)^T,\\; \\xi_2=(0,1,0)^T$；② 对 $\\lambda=1$ 解 $(E-A)x=0$ 得 $x_1=0,\\; x_2+x_3=0$，取 $\\xi_3=(0,1,-1)^T$。令 $P = \\begin{pmatrix} 1 & 0 & 0 \\\\ 0 & 1 & 1 \\\\ 0 & 0 & -1 \\end{pmatrix}$，则 $P^{-1}AP = \\operatorname{diag}(2, 2, 1)$。',
    rubricKeywords: ['(λ-2)^2(λ-1)', 'r(2E-A)=1', 'a=0', '(1,0,0)', '(0,1,0)', '(0,1,-1)', 'diag(2,2,1)'],
    gradingRubric: [
      '求出特征值 $\\lambda_1=\\lambda_2=2,\\; \\lambda_3=1$ 并列出相似对角化充要条件 $r(2E-A)=1$（35分）',
      '由 $2E-A$ 矩阵秩为 $1$ 准确解出参数 $a=0$（25分）',
      '分别求出全部三个线性无关特征向量并正确组装 $P$ 与对角阵 $\\Lambda=\\operatorname{diag}(2,2,1)$（40分）',
    ],
    explanation:
      '检验可逆矩阵 $P$ 是否正确只需验证 $AP = P\\Lambda$（无需费力求 $P^{-1}$！）：$P$ 的每一列正是 $\\Lambda$ 同列位置特征值对应的特征向量，列序必须严格一一对齐！',
    difficulty: 4,
    source: 'seed',
  },
];
