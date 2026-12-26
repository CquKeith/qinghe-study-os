import type { Question } from '../../types';

// ============================================================================
// 考研数学二 · 官方扩展包：45 道高频「一题多解」核心母题（合计 125 题）
// 覆盖高数 9 讲 + 线代 3 讲全 12 考点（node-m2-1 ~ node-m2-12）
// 每题均配「考场巧解 + 稳妥通法 + 命题陷阱」结构化 multiSolution
// ============================================================================

const SOURCE_TAG = '官方扩展包·数二125道一题多解母题';

export const MATH2_ARSENAL_MOTHER_QUESTIONS: Question[] = [
  // ======================== Node 1: 函数极限与连续 (q-ars-m2-1 ~ q-ars-m2-4) ========================
  {
    id: 'q-ars-m2-1',
    courseId: 'course-math2',
    nodeId: 'node-m2-1',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '计算含变限积分的极限 $\\lim_{x \\to 0} \\frac{\\int_0^x (e^{t^2} - \\cos t)\\,dt}{x^3}$ 的值为（ ）。',
    options: [
      'A. $\\frac{1}{6}$',
      'B. $\\frac{1}{2}$',
      'C. $\\frac{3}{2}$',
      'D. $1$',
    ],
    correctAnswer: 'B',
    explanation:
      '该极限为 $\\frac{0}{0}$ 型未定式。应用一次洛必达法则得 $\\lim_{x \\to 0} \\frac{e^{x^2} - \\cos x}{3x^2} = \\lim_{x \\to 0} \\frac{(e^{x^2}-1) + (1 - \\cos x)}{3x^2} = \\frac{1 + \\frac{1}{2}}{3} = \\frac{1}{2}$。',
    multiSolution: {
      fastTrick:
        '先对分子变限积分用一次洛必达法则脱去积分号得 $\\frac{e^{x^2}-\\cos x}{3x^2}$，随即添减 $1$ 拆为 $(e^{x^2}-1)+(1-\\cos x) \\sim x^2 + \\frac{1}{2}x^2 = \\frac{3}{2}x^2$，除以 $3x^2$ 一秒口算得 $\\frac{1}{2}$。',
      standardMethod:
        '将被积函数在 $t=0$ 处泰勒展开：$e^{t^2} = 1 + t^2 + o(t^2)$，$\\cos t = 1 - \\frac{1}{2}t^2 + o(t^2)$，相减得 $e^{t^2}-\\cos t = \\frac{3}{2}t^2 + o(t^2)$，逐项积分得 $\\int_0^x (\\frac{3}{2}t^2 + o(t^2))\\,dt = \\frac{1}{2}x^3 + o(x^3)$，再除以 $x^3$ 得 $\\frac{1}{2}$。',
      examTrap:
        '常见失误有二：一是用洛必达法则对分母 $x^3$ 求导时漏写系数 $3$，错选 $\\frac{3}{2}$；二是误把 $1-\\cos x$ 等价成 $x^2$ 而漏掉系数 $\\frac{1}{2}$。',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-2',
    courseId: 'course-math2',
    nodeId: 'node-m2-1',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '计算 $1^\\infty$ 型未定式极限 $\\lim_{x \\to 0} \\left(\\frac{2^x + 3^x}{2}\\right)^{\\frac{1}{x}}$ 的结果为（ ）。',
    options: [
      'A. $\\frac{5}{2}$',
      'B. $\\ln\\sqrt{6}$',
      'C. $\\sqrt{6}$',
      'D. $6$',
    ],
    correctAnswer: 'C',
    explanation:
      '此极限为 $1^\\infty$ 型。由三步法改写为 $e^{\\lim_{x \\to 0} \\frac{1}{x}\\left(\\frac{2^x + 3^x}{2} - 1\\right)} = e^{\\lim_{x \\to 0} \\frac{(2^x-1)+(3^x-1)}{2x}} = e^{\\frac{\\ln 2 + \\ln 3}{2}} = e^{\\ln\\sqrt{6}} = \\sqrt{6}$。',
    multiSolution: {
      fastTrick:
        '熟记幂平均极限通式：$\\lim_{x \\to 0}\\left(\\frac{a_1^x + \\dots + a_k^x}{k}\\right)^{\\frac{1}{x}} = (a_1 a_2 \\cdots a_k)^{\\frac{1}{k}}$（正数几何平均值），直接代入 $a_1=2, a_2=3, k=2$ 得 $\\sqrt{2\\times 3} = \\sqrt{6}$。',
      standardMethod:
        '令 $L = \\lim_{x \\to 0} \\frac{1}{x}\\ln\\frac{2^x+3^x}{2}$，利用洛必达法则求对数极限：$L = \\lim_{x \\to 0} \\frac{2^x\\ln 2 + 3^x\\ln 3}{2^x+3^x} = \\frac{\\ln 2 + \\ln 3}{2} = \\ln\\sqrt{6}$，故原极限为 $e^L = \\sqrt{6}$。',
      examTrap:
        '两类经典错选：算出指数极限 $\\ln\\sqrt{6}$ 后忘记还原底数 $e$ 而误选 B；或者望文生义套算术平均 $\\frac{2+3}{2}$ 而误选 A。',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-3',
    courseId: 'course-math2',
    nodeId: 'node-m2-1',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '计算数列极限 $\\lim_{n \\to \\infty} \\sum_{k=1}^{n} \\frac{1}{\\sqrt{n^2 + k^2}}$ 的值为（ ）。',
    options: [
      'A. $1$',
      'B. $\\frac{\\pi}{4}$',
      'C. $\\ln(1 + \\sqrt{2})$',
      'D. $\\sqrt{2} - 1$',
    ],
    correctAnswer: 'C',
    explanation:
      '提取 $\\frac{1}{n}$ 转化为黎曼和：$\\lim_{n \\to \\infty} \\frac{1}{n}\\sum_{k=1}^{n} \\frac{1}{\\sqrt{1 + \\left(\\frac{k}{n}\\right)^2}} = \\int_0^1 \\frac{dx}{\\sqrt{1 + x^2}} = \\left.\\ln\\left(x + \\sqrt{1 + x^2}\\right)\\right|_0^1 = \\ln(1 + \\sqrt{2})$。',
    multiSolution: {
      fastTrick:
        '一看分母变化项 $k^2$ 与主部 $n^2$ 同阶（夹逼上下界分别为 $\\frac{1}{\\sqrt{2}}$ 与 $1$ 不相等），立刻提取 $\\frac{1}{n}$ 化定积分 $\\int_0^1 \\frac{dx}{\\sqrt{1+x^2}}$，直接套基本积分公式得 $\\ln(1+\\sqrt{2})$。',
      standardMethod:
        '先写成标准黎曼和 $\\sum_{k=1}^n f(\\frac{k}{n})\\frac{1}{n}$，令 $x = \\tan t$ 换元计算定积分 $\\int_0^{\\pi/4} \\sec t\\,dt = \\left.\\ln|\\sec t + \\tan t|\\right|_0^{\\pi/4} = \\ln(\\sqrt{2}+1)$。',
      examTrap:
        '最大陷阱是与 $\\sum_{k=1}^n \\frac{1}{\\sqrt{n^2+k}}$ 混淆而强用夹逼准则得出 $1$；记住「变化项次阶用夹逼，变化项同阶用定积分定义」。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-4',
    courseId: 'course-math2',
    nodeId: 'node-m2-1',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】已知极限 $$\\lim_{x \\to 0} \\frac{e^{a x^2} - \\cos x}{x^4} = b$$ 其中 $a, b$ 为有限实数，求常数 $a$ 与 $b$ 的值。',
    correctAnswer:
      '将分子两项分别按泰勒公式展开至 $x^4$ 项：$e^{a x^2} = 1 + a x^2 + \\frac{a^2}{2}x^4 + o(x^4)$，$\\cos x = 1 - \\frac{1}{2}x^2 + \\frac{1}{24}x^4 + o(x^4)$。两式相减得 $e^{a x^2} - \\cos x = \\left(a + \\frac{1}{2}\\right)x^2 + \\left(\\frac{a^2}{2} - \\frac{1}{24}\\right)x^4 + o(x^4)$。要使除以 $x^4$ 后极限为有限常数 $b$，低阶项 $x^2$ 的系数必须为零，即 $a + \\frac{1}{2} = 0 \\implies a = -\\frac{1}{2}$。代入四阶项系数得 $b = \\frac{(-1/2)^2}{2} - \\frac{1}{24} = \\frac{1}{8} - \\frac{1}{24} = \\frac{1}{12}$。',
    rubricKeywords: ['泰勒展开', 'x^4', 'a=-1/2', '1/8', '1/24', 'b=1/12'],
    gradingRubric: [
      '正确将 $e^{a x^2}$ 与 $\\cos x$ 同步展开至 $x^4$ 阶（或先令二阶系数为零后用洛必达）（40分）',
      '由极限存在且分母为 $x^4$ 推出 $a + \\frac{1}{2} = 0$，解得 $a = -\\frac{1}{2}$（30分）',
      '准确计算四阶项系数 $\\frac{a^2}{2} - \\frac{1}{24} = \\frac{1}{12}$，得出 $b = \\frac{1}{12}$（30分）',
    ],
    explanation:
      '当分子出现相减项且分母阶数为 $4$ 阶时，泰勒展开至上下同阶（$x^4$）是最不易出错且步骤最紧凑的方法；依次令低阶项系数为零即可锁定 $a = -\\frac{1}{2}$ 并直接读出 $b = \\frac{1}{12}$。',
    multiSolution: {
      fastTrick:
        '直接展开至 $x^4$ 阶对比系数：由二阶项抵消得 $a = -\\frac{1}{2}$，再把 $a = -\\frac{1}{2}$ 代入四阶系数 $\\frac{a^2}{2} - \\frac{1}{24} = \\frac{1}{8} - \\frac{1}{24} = \\frac{1}{12}$，三行全解。',
      standardMethod:
        '分步洛必达法则：先由极限存在推知 $\\lim_{x\\to 0}\\frac{e^{ax^2}-\\cos x}{x^2}=0$，一次洛必达得 $\\lim\\frac{2axe^{ax^2}+\\sin x}{2x}=a+\\frac{1}{2}=0\\implies a=-\\frac{1}{2}$；再代回原式连续洛必达求导，化简 $\\lim_{x\\to 0}\\frac{-xe^{-x^2/2}+\\sin x}{4x^3}=\\frac{1}{12}$。',
      examTrap:
        '最容易踩的坑是展开 $e^{a x^2}$ 时把二次项写成 $\\frac{a}{2}x^4$ 而漏平方 $a^2$，或者展开 $\\cos x$ 时把 $\\frac{x^4}{4!}$ 错写成 $\\frac{x^4}{12}$。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },

  // ======================== Node 2: 导数与微分计算 (q-ars-m2-5 ~ q-ars-m2-8) ========================
  {
    id: 'q-ars-m2-5',
    courseId: 'course-math2',
    nodeId: 'node-m2-2',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '设函数 $f(x)$ 在 $x = 1$ 处可导，且 $\\lim_{h \\to 0} \\frac{f(1 + 2h) - f(1 - 3h)}{\\sin h} = 10$，则 $f\'(1)$ 等于（ ）。',
    options: [
      'A. $-2$',
      'B. $10$',
      'C. $5$',
      'D. $2$',
    ],
    correctAnswer: 'D',
    explanation:
      '因 $f(x)$ 在 $x=1$ 可导且 $h \\to 0$ 时 $\\sin h \\sim h$，拆项配凑导数定义：$\\lim_{h\\to 0}\\frac{h}{\\sin h}\\left[2\\frac{f(1+2h)-f(1)}{2h} + 3\\frac{f(1-3h)-f(1)}{-3h}\\right] = 5f\'(1) = 10$，解得 $f\'(1) = 2$。',
    multiSolution: {
      fastTrick:
        '在已知「点处可导」的前提下，直接套用系数差口诀：$\\lim_{h\\to 0}\\frac{f(x_0+ah)-f(x_0+bh)}{h} = (a-b)f\'(x_0)$，取 $a=2, b=-3$ 得 $[2-(-3)]f\'(1)=5f\'(1)=10 \\implies f\'(1)=2$。',
      standardMethod:
        '在分子中加减 $f(1)$，将分式拆为 $2\\frac{f(1+2h)-f(1)}{2h}\\cdot\\frac{h}{\\sin h} + 3\\frac{f(1-3h)-f(1)}{-3h}\\cdot\\frac{h}{\\sin h}$，利用导数定义与重要极限分别取极限相加得 $5f\'(1)=10$。',
      examTrap:
        '切忌漏看减号把 $a - b$ 算成 $2 - 3 = -1$；另外若题干未说明「$f(x)$ 在 $x=1$ 处可导」，则绝不能对 $f(1+2h)$ 盲用洛必达法则。',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-6',
    courseId: 'course-math2',
    nodeId: 'node-m2-2',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '设函数 $y = f(x) = x + e^x$ 的反函数为 $x = \\varphi(y)$，则二阶导数 $\\varphi\'\'(1)$ 等于（ ）。',
    options: [
      'A. $-\\frac{1}{8}$',
      'B. $\\frac{1}{8}$',
      'C. $-\\frac{1}{4}$',
      'D. $-\\frac{1}{2}$',
    ],
    correctAnswer: 'A',
    explanation:
      '由 $y = x + e^x = 1$ 且 $y\'(x) = 1 + e^x > 0$ 单调递增，唯一确定对应点 $x = 0$。计算得 $y\'(0) = 2$，$y\'\'(0) = e^0 = 1$，代入反函数二阶导公式 $\\varphi\'\'(y) = -\\frac{y\'\'(x)}{[y\'(x)]^3}$ 得 $\\varphi\'\'(1) = -\\frac{1}{2^3} = -\\frac{1}{8}$。',
    multiSolution: {
      fastTrick:
        '直接套用反函数二阶导黄金公式 $x\'\'(y) = -\\frac{y\'\'(x)}{[y\'(x)]^3}$，先定 $y=1 \\leftrightarrow x=0$，再算 $y\'(0)=2, y\'\'(0)=1$，一步得 $-\\frac{1}{8}$。',
      standardMethod:
        '对恒等式 $\\varphi\'(y) = \\frac{1}{f\'(x)}$ 两边关于 $y$ 求导，牢记链式法则乘 $\\frac{dx}{dy}$：$\\varphi\'\'(y) = -\\frac{f\'\'(x)}{[f\'(x)]^2}\\cdot\\frac{dx}{dy} = -\\frac{f\'\'(x)}{[f\'(x)]^3}$，代入 $x=0$ 得 $-\\frac{1}{8}$。',
      examTrap:
        '两大高频扣分点：一是忘记把 $y=1$ 换算成 $x=0$（误把 $x=1$ 代入）；二是求二阶导时漏乘链式因子 $\\frac{dx}{dy}$，把分母写成 $[y\'(0)]^2$ 得 $-\\frac{1}{4}$。',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-7',
    courseId: 'course-math2',
    nodeId: 'node-m2-2',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '设幂指函数 $y = x^{\\sin x}$（$x > 0$），则曲线在 $x = \\frac{\\pi}{2}$ 处的导数值 $y\'\\left(\\frac{\\pi}{2}\\right)$ 等于（ ）。',
    options: [
      'A. $0$',
      'B. $\\frac{2}{\\pi}$',
      'C. $1$',
      'D. $\\frac{\\pi}{2}$',
    ],
    correctAnswer: 'C',
    explanation:
      '两边取自然对数得 $\\ln y = \\sin x \\ln x$，对 $x$ 求导得 $\\frac{y\'}{y} = \\cos x \\ln x + \\frac{\\sin x}{x}$。代入 $x = \\frac{\\pi}{2}$，有 $y\\left(\\frac{\\pi}{2}\\right) = \\frac{\\pi}{2}$，$\\cos\\frac{\\pi}{2} = 0$，$\\sin\\frac{\\pi}{2} = 1$，故 $y\'\\left(\\frac{\\pi}{2}\\right) = \\frac{\\pi}{2}\\cdot\\left(0 + \\frac{2}{\\pi}\\right) = 1$。',
    multiSolution: {
      fastTrick:
        '用幂指函数「双视角叠加求导法」：先视指数为常数求导得 $\\sin x \\cdot x^{\\sin x - 1}$，再视底数为常数求导得 $x^{\\sin x}\\ln x\\cdot\\cos x$；在 $x=\\frac{\\pi}{2}$ 处第二项因 $\\cos\\frac{\\pi}{2}=0$ 消失，第一项为 $1 \\cdot (\\frac{\\pi}{2})^0 = 1$！',
      standardMethod:
        '改写为指数复合形式 $y = e^{\\sin x \\ln x}$，由链式法则得 $y\' = e^{\\sin x \\ln x}\\left(\\cos x \\ln x + \\frac{\\sin x}{x}\\right)$，代入 $x = \\frac{\\pi}{2}$ 化简得 $1$。',
      examTrap:
        '切忌把 $y\'$ 漏乘回函数值 $y\\left(\\frac{\\pi}{2}\\right) = \\frac{\\pi}{2}$ 而错选 $\\frac{2}{\\pi}$；也不可仅套用指数求导或幂函数求导中的单一项。',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-8',
    courseId: 'course-math2',
    nodeId: 'node-m2-2',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】设函数 $$f(x) = \\frac{x}{1 - x - 2x^2}$$ 求 $f(x)$ 在 $x = 0$ 处的 $n$ 阶导数 $f^{(n)}(0)$（$n \\ge 1$）。',
    correctAnswer:
      '先将分母因式分解 $1 - x - 2x^2 = (1 - 2x)(1 + x)$，部分分式拆分得 $f(x) = \\frac{1}{3}\\left(\\frac{1}{1 - 2x} - \\frac{1}{1 + x}\\right)$。在 $|x| < \\frac{1}{2}$ 内展开为麦克劳林级数：$f(x) = \\frac{1}{3}\\sum_{n=0}^\\infty \\left[2^n - (-1)^n\\right]x^n$。对比泰勒系数 $\\frac{f^{(n)}(0)}{n!} = \\frac{2^n - (-1)^n}{3}$，解得 $f^{(n)}(0) = \\frac{n!}{3}\\left[2^n - (-1)^n\\right]$（$n \\ge 1$）。',
    rubricKeywords: ['(1-2x)(1+x)', '部分分式', '1/3', '2^n', '(-1)^n', 'n!'],
    gradingRubric: [
      '正确因式分解并拆分出 $f(x) = \\frac{1}{3}\\left(\\frac{1}{1-2x} - \\frac{1}{1+x}\\right)$（35分）',
      '正确运用幂级数展开对比系数或基本高阶导公式 $\\left(\\frac{1}{1-ax}\\right)^{(n)}|_{x=0} = n! a^n$（40分）',
      '准确化简并写出最终通项 $f^{(n)}(0) = \\frac{n!}{3}[2^n - (-1)^n]$（25分）',
    ],
    explanation:
      '有理分式求 $n$ 阶导数的统一捷径是「先拆为最简一次分式，再套 $\\frac{1}{1-ax}$ 的展开或 $n$ 阶导公式」，严禁直接对二次分母硬套商的求导法则。',
    multiSolution: {
      fastTrick:
        '遮盖法秒拆部分分式得 $\\frac{1}{3}(\\frac{1}{1-2x}-\\frac{1}{1+x})$，利用几何展开 $\\frac{1}{1-2x}=\\sum 2^n x^n$ 与 $\\frac{1}{1+x}=\\sum (-1)^n x^n$，直接读出 $x^n$ 系数乘 $n!$ 得 $\\frac{n!}{3}[2^n-(-1)^n]$。',
      standardMethod:
        '拆项后直接套用高阶导数基本公式 $\\left((ax+b)^{-1}\\right)^{(n)} = (-1)^n n! a^n (ax+b)^{-(n+1)}$：第一项 $a=-2$ 给 $n!2^n$，第二项 $a=1$ 给 $(-1)^n n!$，相减乘 $\\frac{1}{3}$ 即得结果。',
      examTrap:
        '容易在求 $\\left(\\frac{1}{1-2x}\\right)^{(n)}$ 时忘记链式法则额外贡献的 $(-2)^n$ 与 $(-1)^n$ 抵消为 $+2^n$，导致正负号颠倒；考场可代 $n=1$ 验算 $f\'(0)=1$ 快速自查！',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },

  // ======================== Node 3: 中值定理与导数应用 (q-ars-m2-9 ~ q-ars-m2-12) ========================
  {
    id: 'q-ars-m2-9',
    courseId: 'course-math2',
    nodeId: 'node-m2-3',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '曲线 $y = \\frac{x^3}{x^2 - 1} + e^{-x}$ 共有多少条渐近线？（ ）',
    options: [
      'A. $1$',
      'B. $2$',
      'C. $3$',
      'D. $4$',
    ],
    correctAnswer: 'C',
    explanation:
      '排查三类渐近线：① 铅直渐近线：分母零点 $x = 1$ 与 $x = -1$ 处均趋于无穷，得 $x = 1$ 与 $x = -1$ 两条；② $x \\to +\\infty$ 时 $e^{-x} \\to 0$，且 $\\frac{x^3}{x^2-1} = x + \\frac{x}{x^2-1}$，故有斜渐近线 $y = x$；③ $x \\to -\\infty$ 时 $e^{-x}$ 指数爆炸导致 $\\lim_{x\\to -\\infty}\\frac{y}{x} = -\\infty$，无水平或斜渐近线。合计共 $3$ 条。',
    multiSolution: {
      fastTrick:
        '对分式先做多项式拆项 $\\frac{x^3}{x^2-1} = x + \\frac{x}{x^2-1}$，一眼锁定 $x=\\pm 1$ 两条铅直渐近线，再分 $x\\to +\\infty$（$e^{-x}\\to 0$ 得 $y=x$）与 $x\\to -\\infty$（$e^{-x}$ 爆炸无渐近线）两方向速判，共 $3$ 条。',
      standardMethod:
        '按「先铅直、再水平、后斜渐近线」顺序逐一求极限：检验 $\\lim_{x\\to\\pm 1}y=\\infty$，再分别计算 $x\\to +\\infty$ 与 $x\\to -\\infty$ 的 $k=\\lim\\frac{y}{x}$ 与 $b=\\lim(y-kx)$，严密确认共 $3$ 条。',
      examTrap:
        '命题陷阱专抓「不区分 $+\\infty$ 与 $-\\infty$」的考生：见到 $e^{-x}$ 或 $\\arctan x$ 时必须双侧分别求极限，且注意若在 $+\\infty$ 与 $-\\infty$ 得到同一条直线 $y=x$ 也只能算 $1$ 条。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-10',
    courseId: 'course-math2',
    nodeId: 'node-m2-3',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '星形线 $\\begin{cases} x = \\cos^3 t \\\\ y = \\sin^3 t \\end{cases}$ 在点 $t = \\frac{\\pi}{4}$ 处的曲率半径 $R$ 等于（ ）。',
    options: [
      'A. $\\frac{2}{3}$',
      'B. $3$',
      'C. $\\frac{3\\sqrt{2}}{4}$',
      'D. $\\frac{3}{2}$',
    ],
    correctAnswer: 'D',
    explanation:
      '由参数求导得 $\\frac{dy}{dx} = \\frac{3\\sin^2 t\\cos t}{-3\\cos^2 t\\sin t} = -\\tan t$，继续求二阶导得 $\\frac{d^2y}{dx^2} = \\frac{-\\sec^2 t}{-3\\cos^2 t\\sin t} = \\frac{1}{3\\cos^4 t\\sin t}$。在 $t = \\frac{\\pi}{4}$ 处，$y\' = -1$，$y\'\' = \\frac{4\\sqrt{2}}{3}$，故曲率半径 $R = \\frac{(1+y\'^2)^{3/2}}{|y\'\'|} = \\frac{2\\sqrt{2}}{4\\sqrt{2}/3} = \\frac{3}{2}$。',
    multiSolution: {
      fastTrick:
        '化简 $\\frac{dy}{dx} = -\\tan t$ 极简，直接求 $\\frac{d^2y}{dx^2} = \\frac{1}{3\\cos^4 t\\sin t}$ 并代入 $R = \\frac{(1+y\'^2)^{3/2}}{|y\'\'|}$，无需计算冗长的 $x\'\'(t), y\'\'(t)$ 即可秒出 $R = \\frac{3}{2}$。',
      standardMethod:
        '套用参数方程曲率公式 $K = \\frac{|x\'y\'\'-x\'\'y\'|}{(x\'^2+y\'^2)^{3/2}}$：在 $t=\\frac{\\pi}{4}$ 处算得 $x\'=-\\frac{3\\sqrt{2}}{4}, y\'=\\frac{3\\sqrt{2}}{4}, x\'\'=y\'\'=\\frac{3\\sqrt{2}}{4}$，代入得 $K = \\frac{9/4}{27/8} = \\frac{2}{3}$，取倒数得 $R = \\frac{3}{2}$。',
      examTrap:
        '一是审题粗心把「曲率半径 $R$」答成「曲率 $K = \\frac{2}{3}$」而误选 A；二是在求 $\\frac{d^2y}{dx^2}$ 时忘记除以 $x\'(t) = -3\\cos^2 t\\sin t$。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-11',
    courseId: 'course-math2',
    nodeId: 'node-m2-3',
    type: 'multi',
    subjectKind: 'math2',
    prompt: '关于一元函数极值、拐点与方程根的判定，下列结论正确的有（多选）：',
    options: [
      'A. 若 $f(x)$ 在 $x_0$ 连续且去心邻域可导，左侧 $f\'(x)>0$、右侧 $f\'(x)<0$，则 $x_0$ 必为极大值点',
      'B. 若 $f(x)$ 在 $x_0$ 三阶可导且 $f\'(x_0)=f\'\'(x_0)=0,\\; f\'\'\'(x_0)\\ne 0$，则 $(x_0, f(x_0))$ 必为曲线拐点',
      'C. 若 $f(x)$ 在 $x_0$ 二阶可导且 $f(x_0)$ 为极小值，则必有 $f\'\'(x_0) > 0$',
      'D. 方程 $e^x = k x$（$k > 0$）恰有两个不同实根的充要条件是 $k > e$',
    ],
    correctAnswer: ['A', 'B', 'D'],
    explanation:
      'A 项由极值第一充分条件成立（不要求 $x_0$ 处可导，如 $-|x|$）；B 项由极限保号性知 $f\'\'(x)$ 在 $x_0$ 两侧异号，故为拐点；C 项错在极小值点仅保证 $f\'\'(x_0) \\ge 0$（反例 $f(x)=x^4$ 在 $x=0$ 处 $f\'\'(0)=0$）；D 项分离参数 $k = \\frac{e^x}{x}$，在 $x>0$ 上极小值为 $g(1)=e$ 且 $x\\to 0^+, +\\infty$ 均趋于 $+\\infty$，在 $x<0$ 上恒负，故 $k>e$ 恰有 $2$ 根。',
    multiSolution: {
      fastTrick:
        '概念多选题善用「反例排雷 + 图像法」：用 $y=x^4$ 一秒击毙 C；对 D 项分离参数画出 $g(x)=\\frac{e^x}{x}$ 图像，临界切线高度 $e$ 一目了然。',
      standardMethod:
        '逐项回溯教材定理条件：A 对应极值第一充分条件；B 利用 $\\lim_{x\\to x_0}\\frac{f\'\'(x)-f\'\'(x_0)}{x-x_0}=f\'\'\'(x_0)\\ne 0$ 证变号；C 检查必要条件 $f\'\'(x_0)\\ge 0$；D 讨论 $h(x)=e^x-kx$ 最小值 $h(\\ln k)=k(1-\\ln k)<0\\iff k>e$。',
      examTrap:
        '极易误把「极小值充分条件 $f\'\'(x_0)>0$」当成必要条件而错选 C；此外 B 项中若将 $f\'\'\'(x_0)\\ne 0$ 改为「高阶偶数阶导非零」则对应极值而非拐点！',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-12',
    courseId: 'course-math2',
    nodeId: 'node-m2-3',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【数二双中值证明母题】设函数 $f(x)$ 在闭区间 $[a, b]$（$0 < a < b$）上连续，在开区间 $(a, b)$ 内可导。证明：存在 $\\xi, \\eta \\in (a, b)$，使得 $$2\\eta f\'(\\xi) = (a + b) f\'(\\eta)$$',
    correctAnswer:
      '在闭区间 $[a, b]$ 上对 $f(x)$ 应用拉格朗日中值定理，存在 $\\xi \\in (a, b)$ 使得 $f\'(\\xi) = \\frac{f(b) - f(a)}{b - a}$。再取辅助函数 $g(x) = x^2$，因 $g(x)$ 在 $[a, b]$ 连续、在 $(a, b)$ 可导且 $g\'(x) = 2x > 0$，对 $f(x)$ 与 $g(x)$ 在 $[a, b]$ 上应用柯西中值定理，存在 $\\eta \\in (a, b)$ 使得 $\\frac{f(b) - f(a)}{b^2 - a^2} = \\frac{f\'(\\eta)}{2\\eta}$。注意到 $b^2 - a^2 = (b - a)(a + b)$，将两式联立消去 $f(b) - f(a)$，即得 $\\frac{f\'(\\xi)}{a + b} = \\frac{f\'(\\eta)}{2\\eta}$，整理得 $2\\eta f\'(\\xi) = (a + b) f\'(\\eta)$，证毕。',
    rubricKeywords: ['拉格朗日', '柯西', 'g(x)=x^2', 'b^2-a^2', '2η', 'a+b'],
    gradingRubric: [
      '在 $[a, b]$ 上对 $f(x)$ 规范应用拉格朗日中值定理写出 $f\'(\\xi) = \\frac{f(b)-f(a)}{b-a}$（30分）',
      '构造辅助函数 $g(x) = x^2$ 并验证 $g\'(x) = 2x \\ne 0$，应用柯西中值定理得 $\\frac{f(b)-f(a)}{b^2-a^2}=\\frac{f\'(\\eta)}{2\\eta}$（45分）',
      '利用平方差公式联立两式严谨推导出目标等式 $2\\eta f\'(\\xi) = (a + b) f\'(\\eta)$（25分）',
    ],
    explanation:
      '凡是双中值等式不含函数值 $f(\\xi), f(\\eta)$ 且只含 $f\'(\\xi)$ 与 $f\'(\\eta)$ 之比（或乘积配对）时，核心套路是「把含 $\\xi$ 与含 $\\eta$ 的因子拆开，分别还原为拉格朗日与柯西中值定理」。',
    multiSolution: {
      fastTrick:
        '「分离中值反推法」：将目标改写为 $f\'(\\xi) / 1 = \\frac{a+b}{2\\eta}f\'(\\eta) \\iff \\frac{f\'(\\xi)}{1} = (a+b)\\cdot\\frac{f\'(\\eta)}{2\\eta}$，一看分母 $2\\eta$ 对应 $(x^2)\'$、因子 $a+b = \\frac{b^2-a^2}{b-a}$，立刻锁定拉格朗日 + 柯西配 $g(x)=x^2$。',
      standardMethod:
        '也可通过自变量代换化为两次拉格朗日：令 $t = x^2$，记 $F(t) = f(\\sqrt{t})$ 在 $[a^2, b^2]$ 上用拉格朗日得 $F\'(\\tau) = \\frac{f\'(\\sqrt{\\tau})}{2\\sqrt{\\tau}} = \\frac{f(b)-f(a)}{b^2-a^2}$，记 $\\eta = \\sqrt{\\tau} \\in (a,b)$，再与原函数拉格朗日联立即证。',
      examTrap:
        '切勿把两处中值错误写成同一个 $\\xi$；使用柯西中值定理时务必交待「$0 < a < b$ 故 $g\'(x)=2x \\ne 0$」；且不要随意除以可能为零的 $f\'(\\eta)$！',
    },
    difficulty: 5,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },

  // ======================== Node 4: 不定积分方法 (q-ars-m2-13 ~ q-ars-m2-16) ========================
  {
    id: 'q-ars-m2-13',
    courseId: 'course-math2',
    nodeId: 'node-m2-4',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '在 $x > 0$ 时，计算不定积分 $\\int \\frac{dx}{x\\sqrt{x^2 + 1}}$ 的结果为（ ）。',
    options: [
      'A. $\\ln\\left(x + \\sqrt{x^2 + 1}\\right) + C$',
      'B. $-\\frac{1}{\\sqrt{x^2 + 1}} + C$',
      'C. $\\arctan\\sqrt{x^2 + 1} + C$',
      'D. $\\ln\\frac{x}{1 + \\sqrt{x^2 + 1}} + C$',
    ],
    correctAnswer: 'D',
    explanation:
      '作倒代换 $x = \\frac{1}{t}$（$t > 0$），则 $dx = -\\frac{dt}{t^2}$，$x\\sqrt{x^2+1} = \\frac{\\sqrt{1+t^2}}{t^2}$。原式化为 $-\\int \\frac{dt}{\\sqrt{1+t^2}} = -\\ln\\left(t + \\sqrt{1+t^2}\\right) + C = -\\ln\\frac{1 + \\sqrt{x^2+1}}{x} + C = \\ln\\frac{x}{1 + \\sqrt{x^2+1}} + C$。',
    multiSolution: {
      fastTrick:
        '见到分母形如 $x^n\\sqrt{x^2 \\pm a^2}$ 时首选倒代换 $x = \\frac{1}{t}$，分子分母的 $t^2$ 自动约去，瞬间退化为基本积分表公式 $-\\int\\frac{dt}{\\sqrt{1+t^2}}$；选择题也可直接对选项求导秒验。',
      standardMethod:
        '三角代换令 $x = \\tan u$（$u \\in (0, \\frac{\\pi}{2})$），原式 $= \\int \\frac{\\sec^2 u\\,du}{\\tan u \\sec u} = \\int \\csc u\\,du = \\ln|\\csc u - \\cot u| + C = \\ln\\frac{\\sqrt{x^2+1}-1}{x} + C$，分子有理化即得 $\\ln\\frac{x}{1+\\sqrt{x^2+1}} + C$。',
      examTrap:
        '倒代换务必留意 $x > 0$ 与 $x < 0$ 时 $\\sqrt{1/t^2} = \\frac{1}{|t|}$ 的符号差异；此外不要遗漏对数内部化简（$\\ln\\frac{\\sqrt{x^2+1}-1}{x}$ 与 $\\ln\\frac{x}{1+\\sqrt{x^2+1}}$ 恒等）。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-14',
    courseId: 'course-math2',
    nodeId: 'node-m2-4',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '计算三角有理式不定积分 $\\int \\frac{dx}{\\sin x \\cos^3 x}$ 的结果为（ ）。',
    options: [
      'A. $\\ln|\\tan x| + \\frac{1}{2}\\tan^2 x + C$',
      'B. $\\ln|\\sin x| + \\frac{1}{2}\\sec^2 x + C$',
      'C. $\\ln|\\tan x| + \\tan^2 x + C$',
      'D. $\\frac{1}{2}\\ln|\\tan x| + \\frac{1}{2}\\sec^2 x + C$',
    ],
    correctAnswer: 'A',
    explanation:
      '分子分母同除以 $\\cos^4 x$，得 $\\int \\frac{\\sec^4 x}{\\tan x}\\,dx = \\int \\frac{1 + \\tan^2 x}{\\tan x}\\,d(\\tan x) = \\int \\left(\\frac{1}{\\tan x} + \\tan x\\right)d(\\tan x) = \\ln|\\tan x| + \\frac{1}{2}\\tan^2 x + C$。',
    multiSolution: {
      fastTrick:
        '识别被积函数关于 $\\sin x, \\cos x$ 总次数为偶数（$-4$ 次），立即分子分母同除 $\\cos^4 x$ 化为 $\\tan x$ 与 $d(\\tan x) = \\sec^2 x\\,dx$，两步直接积分完事！',
      standardMethod:
        '利用恒等式 $1 = \\sin^2 x + \\cos^2 x$ 连续降次拆项：$\\frac{1}{\\sin x\\cos^3 x} = \\frac{\\sin x}{\\cos^3 x} + \\frac{1}{\\sin x\\cos x} = \\frac{\\sin x}{\\cos^3 x} + \\frac{\\sec^2 x}{\\tan x}$，逐项凑微分得 $\\frac{1}{2}\\sec^2 x + \\ln|\\tan x| + C$（因 $\\sec^2 x = 1 + \\tan^2 x$，与 A 仅差常数 $\\frac{1}{2}$）。',
      examTrap:
        '注意 $\\frac{1}{2}\\sec^2 x$ 与 $\\frac{1}{2}\\tan^2 x$ 相差常数 $\\frac{1}{2}$ 可并入 $+C$，考场若算出的形式与选项不完全一致，先检查是否相差三角恒等常数！',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-15',
    courseId: 'course-math2',
    nodeId: 'node-m2-4',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '计算不定积分 $\\int e^x \\frac{x^2 + 1}{(x + 1)^2}\\,dx$ 的结果为（ ）。',
    options: [
      'A. $e^x \\frac{x + 1}{x - 1} + C$',
      'B. $e^x \\frac{x - 1}{x + 1} + C$',
      'C. $e^x \\frac{2}{x + 1} + C$',
      'D. $e^x \\left(1 + \\frac{2}{x + 1}\\right) + C$',
    ],
    correctAnswer: 'B',
    explanation:
      '将分子改写为 $x^2 + 1 = (x^2 - 1) + 2$，得 $\\frac{x^2+1}{(x+1)^2} = \\frac{x-1}{x+1} + \\frac{2}{(x+1)^2}$。注意到 $\\left(\\frac{x-1}{x+1}\\right)\' = \\frac{2}{(x+1)^2}$，由 $\\int e^x[f(x)+f\'(x)]\\,dx = e^x f(x) + C$ 即得 $e^x\\frac{x-1}{x+1} + C$。',
    multiSolution: {
      fastTrick:
        '见到 $e^x$ 乘有理分式先排查结构 $e^x[f(x)+f\'(x)]$：将 $\\frac{x^2+1}{(x+1)^2}$ 拆成 $(1 - \\frac{2}{x+1}) + \\frac{2}{(x+1)^2}$，恰满足后项为前项导数，一眼秒杀 $e^x\\frac{x-1}{x+1} + C$。',
      standardMethod:
        '拆分 $\\frac{x^2+1}{(x+1)^2} = 1 - \\frac{2}{x+1} + \\frac{2}{(x+1)^2}$，仅对中间项或末项做一次分部积分：$\\int \\frac{2e^x}{(x+1)^2}\\,dx = -\\frac{2e^x}{x+1} + \\int \\frac{2e^x}{x+1}\\,dx$，与前项非初等积分精确抵消，余下 $e^x - \\frac{2e^x}{x+1} + C = e^x\\frac{x-1}{x+1} + C$。',
      examTrap:
        '若强行对每一项都做分部积分反而陷入死循环！牢记「保留一项不动，只对另一项分部以期互相抵消」的消除策略。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-16',
    courseId: 'course-math2',
    nodeId: 'node-m2-4',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】计算不定积分 $$I = \\int e^{2x} \\cos 3x\\,dx$$',
    correctAnswer:
      '连续使用两次分部积分：$I = \\frac{1}{2}\\int \\cos 3x\\,d(e^{2x}) = \\frac{1}{2}e^{2x}\\cos 3x + \\frac{3}{2}\\int e^{2x}\\sin 3x\\,dx$。对第二项再次分部：$\\int e^{2x}\\sin 3x\\,dx = \\frac{1}{2}e^{2x}\\sin 3x - \\frac{3}{2}\\int e^{2x}\\cos 3x\\,dx = \\frac{1}{2}e^{2x}\\sin 3x - \\frac{3}{2}I$。代回得 $I = \\frac{1}{2}e^{2x}\\cos 3x + \\frac{3}{4}e^{2x}\\sin 3x - \\frac{9}{4}I$，移项得 $\\frac{13}{4}I = \\frac{e^{2x}}{4}(2\\cos 3x + 3\\sin 3x)$，解得 $I = \\frac{e^{2x}(2\\cos 3x + 3\\sin 3x)}{13} + C$。',
    rubricKeywords: ['分部积分', '9/4', '13/4', '2cos3x+3sin3x', '13', '+C'],
    gradingRubric: [
      '第一次分部积分正确展开得 $\\frac{1}{2}e^{2x}\\cos 3x + \\frac{3}{2}\\int e^{2x}\\sin 3x\\,dx$（30分）',
      '第二次分部积分保持 $u, dv$ 类型一致并正确整理出关于 $I$ 的一次方程 $\\frac{13}{4}I = \\dots$（40分）',
      '准确求解出 $I = \\frac{e^{2x}(2\\cos 3x + 3\\sin 3x)}{13} + C$ 且未漏写常数 $+C$（30分）',
    ],
    explanation:
      '指数与三角乘积的循环积分既可用两次分部移项法，也可直接用待定系数法设 $e^{2x}(A\\cos 3x + B\\sin 3x)$ 求导对比系数，考场最后求导回验可保证 100% 满分。',
    multiSolution: {
      fastTrick:
        '待定系数法（或循环公式 $\\int e^{ax}\\cos bx\\,dx = \\frac{e^{ax}(a\\cos bx + b\\sin bx)}{a^2+b^2}+C$）：设原函数为 $e^{2x}(A\\cos 3x + B\\sin 3x)$，求导对比得 $2A+3B=1,\\; -3A+2B=0$，秒解 $A=\\frac{2}{13}, B=\\frac{3}{13}$。',
      standardMethod:
        '两次分部积分移项解方程，两次均坚持把 $e^{2x}$ 凑入 $dv$（或均把三角凑入 $dv$），得到 $\\left(1 + \\frac{9}{4}\\right)I = \\frac{e^{2x}(2\\cos 3x + 3\\sin 3x)}{4}$，同乘 $\\frac{4}{13}$ 并补 $+C$。',
      examTrap:
        '第一次把 $e^{2x}$ 放进 $dv$、第二次却把 $\\sin 3x$ 放进 $dv$ 会直接还原出 $I = I$ 导致原地踏步！同时切记移项时 $-\\frac{9}{4}I$ 变号加到左侧得 $\\frac{13}{4}I$。',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },

  // ======================== Node 5: 定积分与反常积分 (q-ars-m2-17 ~ q-ars-m2-20) ========================
  {
    id: 'q-ars-m2-17',
    courseId: 'course-math2',
    nodeId: 'node-m2-5',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '计算定积分 $I = \\int_{\\frac{\\pi}{6}}^{\\frac{\\pi}{3}} \\frac{dx}{1 + \\sqrt{\\tan x}}$ 的值为（ ）。',
    options: [
      'A. $\\frac{\\pi}{6}$',
      'B. $\\frac{\\pi}{8}$',
      'C. $\\frac{\\pi}{4}$',
      'D. $\\frac{\\pi}{12}$',
    ],
    correctAnswer: 'D',
    explanation:
      '利用区间再现换元 $t = \\frac{\\pi}{6} + \\frac{\\pi}{3} - x = \\frac{\\pi}{2} - x$，则 $\\tan\\left(\\frac{\\pi}{2}-t\\right) = \\cot t = \\frac{1}{\\tan t}$，于是 $I = \\int_{\\frac{\\pi}{6}}^{\\frac{\\pi}{3}} \\frac{\\sqrt{\\tan t}}{1 + \\sqrt{\\tan t}}\\,dt$。与原积分相加得 $2I = \\int_{\\frac{\\pi}{6}}^{\\frac{\\pi}{3}} 1\\,dx = \\frac{\\pi}{6}$，故 $I = \\frac{\\pi}{12}$。',
    multiSolution: {
      fastTrick:
        '一看上下限之和 $\\frac{\\pi}{6}+\\frac{\\pi}{3}=\\frac{\\pi}{2}$ 且被积函数满足 $f(x)+f(\\frac{\\pi}{2}-x)=1$，直接口算 $I = \\frac{b-a}{2} = \\frac{\\pi/6}{2} = \\frac{\\pi}{12}$！',
      standardMethod:
        '先化为正余弦形式 $\\int_{\\pi/6}^{\\pi/3} \\frac{\\sqrt{\\cos x}}{\\sqrt{\\cos x} + \\sqrt{\\sin x}}\\,dx$，再作区间再现 $x = \\frac{\\pi}{2} - t$ 互换 $\\sin$ 与 $\\cos$，两式相加抵消分子分母得 $2I = \\frac{\\pi}{6}$。',
      examTrap:
        '切忌强行对 $\\sqrt{\\tan x}$ 做根式换元去求原函数（极其繁琐且易算错），同时注意最后别忘了把 $2I$ 除以 $2$，防止误选 A。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-18',
    courseId: 'course-math2',
    nodeId: 'node-m2-5',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '计算对称区间定积分 $I = \\int_{-1}^{1} \\left(\\frac{x^2}{1 + e^x} + x^3 \\cos x\\right)dx$ 的值为（ ）。',
    options: [
      'A. $\\frac{1}{6}$',
      'B. $\\frac{1}{3}$',
      'C. $\\frac{2}{3}$',
      'D. $0$',
    ],
    correctAnswer: 'B',
    explanation:
      '先拆两项：$x^3\\cos x$ 为 $[-1, 1]$ 上的奇函数，其积分为 $0$；对 $\\int_{-1}^{1} \\frac{x^2}{1+e^x}\\,dx$ 使用对称区间配对公式 $\\int_{-a}^a f(x)\\,dx = \\int_0^a [f(x)+f(-x)]\\,dx$，得 $\\int_0^1 \\left(\\frac{x^2}{1+e^x} + \\frac{x^2}{1+e^{-x}}\\right)dx = \\int_0^1 x^2\\,dx = \\frac{1}{3}$。',
    multiSolution: {
      fastTrick:
        '记住对称区间王牌结论：若 $g(x)$ 为偶函数，则 $\\int_{-a}^a \\frac{g(x)}{1+e^{kx}}\\,dx = \\int_0^a g(x)\\,dx$（与常数 $k$ 无关！）；配合奇项 $x^3\\cos x$ 归零，两秒算得 $\\int_0^1 x^2\\,dx = \\frac{1}{3}$。',
      standardMethod:
        '将第一项拆为 $[-1, 0]$ 与 $[0, 1]$ 两段，在 $[-1, 0]$ 上令 $t = -x$ 化为 $\\int_0^1 \\frac{t^2}{1+e^{-t}}\\,dt = \\int_0^1 \\frac{t^2 e^t}{1+e^t}\\,dt$，与 $[0, 1]$ 段合并分子分母消去 $1+e^t$ 得 $\\int_0^1 x^2\\,dx = \\frac{1}{3}$。',
      examTrap:
        '两个高频陷阱：一是最后忘记区间已缩半为 $[0, 1]$ 而多乘 $2$ 错选 $\\frac{2}{3}$；二是若分子换为奇函数如 $\\frac{\\sin x}{1+e^x}$，它并非奇函数，绝不能直接当零消去！',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-19',
    courseId: 'course-math2',
    nodeId: 'node-m2-5',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '计算无穷区间反常积分 $\\int_0^{+\\infty} x^3 e^{-2x}\\,dx$ 的值为（ ）。',
    options: [
      'A. $\\frac{3}{8}$',
      'B. $\\frac{3}{4}$',
      'C. $\\frac{1}{8}$',
      'D. $3$',
    ],
    correctAnswer: 'A',
    explanation:
      '令 $t = 2x$，则 $x = \\frac{t}{2},\\; dx = \\frac{dt}{2}$，原积分化为 $\\frac{1}{2^4}\\int_0^{+\\infty} t^3 e^{-t}\\,dt = \\frac{\\Gamma(4)}{16} = \\frac{3!}{16} = \\frac{3}{8}$。',
    multiSolution: {
      fastTrick:
        '直接套用 $\\Gamma$ 函数速算公式 $\\int_0^{+\\infty} x^n e^{-ax}\\,dx = \\frac{n!}{a^{n+1}}$（$a>0$），代入 $n=3, a=2$ 得 $\\frac{3!}{2^4} = \\frac{6}{16} = \\frac{3}{8}$。',
      standardMethod:
        '使用列表分部积分法对 $u = x^3$ 连续求导、$dv = e^{-2x}\\,dx$ 连续积分，在 $0$ 到 $+\\infty$ 代入极限 $\\lim_{x\\to+\\infty} x^k e^{-2x} = 0$，仅下限 $x=0$ 的末项非零，得 $\\frac{6}{16} = \\frac{3}{8}$。',
      examTrap:
        '最常犯的错误是把分母写成 $a^n = 2^3 = 8$（漏掉换元微分 $dx = \\frac{dt}{2}$ 多提供的一个因子 $2$）而误选 $\\frac{3}{4}$。',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-20',
    courseId: 'course-math2',
    nodeId: 'node-m2-5',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】确定实数参数 $p$ 的取值范围，使反常积分 $$I = \\int_0^{+\\infty} \\frac{\\arctan x}{x^p(1 + x^2)}\\,dx$$ 收敛。',
    correctAnswer:
      '将积分拆为两段：$I = I_1 + I_2 = \\int_0^1 \\frac{\\arctan x}{x^p(1+x^2)}\\,dx + \\int_1^{+\\infty} \\frac{\\arctan x}{x^p(1+x^2)}\\,dx$。① 对于 $I_1$，当 $x \\to 0^+$ 时 $\\arctan x \\sim x,\\; 1+x^2 \\to 1$，故被积函数等价于 $\\frac{1}{x^{p-1}}$；由瑕积分审敛法则，$I_1$ 收敛当且仅当 $p - 1 < 1$，即 $p < 2$。② 对于 $I_2$，当 $x \\to +\\infty$ 时 $\\arctan x \\to \\frac{\\pi}{2},\\; 1+x^2 \\sim x^2$，故被积函数等价于 $\\frac{\\pi}{2}\\cdot\\frac{1}{x^{p+2}}$；由无穷积分审敛法则，$I_2$ 收敛当且仅当 $p + 2 > 1$，即 $p > -1$。综合两段同时收敛条件，得 $-1 < p < 2$。',
    rubricKeywords: ['拆分', 'x->0+', 'p-1<1', 'p<2', 'x->+∞', 'p+2>1', '-1<p<2'],
    gradingRubric: [
      '以 $x=1$（或任意正数）将反常积分正确拆为 $0^+$ 瑕积分与 $+\\infty$ 无穷积分两段（20分）',
      '在 $x \\to 0^+$ 处用等价无穷小 $\\arctan x \\sim x$ 准确得出 $p - 1 < 1 \\iff p < 2$（40分）',
      '在 $x \\to +\\infty$ 处由 $\\arctan x \\to \\frac{\\pi}{2}$ 准确得出 $p + 2 > 1 \\iff p > -1$，合并得 $-1 < p < 2$（40分）',
    ],
    explanation:
      '处理「下限 $0$ 到上限 $+\\infty$」的双端点反常积分，必须一分为二逐端用比较审敛法等价阶数判别，并注意 $p$ 完全可以取负值（例如 $p = 0$ 时积分恰为 $\\frac{\\pi^2}{8}$）。',
    multiSolution: {
      fastTrick:
        '两端点阶数速判口诀：「零点看阶小于 $1$，无穷看阶大于 $1$」。$0^+$ 处分子 $1$ 阶、分母 $p$ 阶 $\\implies p - 1 < 1$；$+\\infty$ 处分子 $0$ 阶、分母 $p+2$ 阶 $\\implies p + 2 > 1$，交集秒得 $(-1, 2)$。',
      standardMethod:
        '严谨写出比较审敛法极限形式：$\\lim_{x\\to 0^+} x^{p-1}\\frac{\\arctan x}{x^p(1+x^2)}=1>0$ 判定 $I_1$ 与 $\\int_0^1 x^{-(p-1)}\\,dx$ 同敛散；$\\lim_{x\\to+\\infty} x^{p+2}\\frac{\\arctan x}{x^p(1+x^2)}=\\frac{\\pi}{2}>0$ 判定 $I_2$ 与 $\\int_1^{+\\infty} x^{-(p+2)}\\,dx$ 同敛散。',
      examTrap:
        '极易掉进两个坑：一是误以为参数 $p$ 必须大于 $0$ 而错写成 $0 < p < 2$；二是忘记在 $x\\to +\\infty$ 时 $\\arctan x$ 趋近常数 $\\frac{\\pi}{2}$ 而非趋于 $x$。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },

  // ======================== Node 6: 微分方程求解 (q-ars-m2-21 ~ q-ars-m2-24) ========================
  {
    id: 'q-ars-m2-21',
    courseId: 'course-math2',
    nodeId: 'node-m2-6',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '伯努利微分方程 $y\' + \\frac{1}{x}y = y^2$（$x > 0$）满足初始条件 $y(1) = 1$ 的特解为（ ）。',
    options: [
      'A. $y = \\frac{1}{x(1 + \\ln x)}$',
      'B. $y = \\frac{1}{1 - x\\ln x}$',
      'C. $y = \\frac{x}{1 - \\ln x}$',
      'D. $y = \\frac{1}{x(1 - \\ln x)}$',
    ],
    correctAnswer: 'D',
    explanation:
      '方程两边同除以 $y^2$ 得 $y^{-2}y\' + \\frac{1}{x}y^{-1} = 1$。令 $z = y^{-1}$，则 $z\' = -y^{-2}y\'$，化为一阶线性方程 $z\' - \\frac{1}{x}z = -1$。同乘积分因子 $\\frac{1}{x}$ 得 $\\left(\\frac{z}{x}\\right)\' = -\\frac{1}{x}$，积分得 $\\frac{z}{x} = C - \\ln x$。由 $y(1)=1 \\implies z(1)=1$ 得 $C=1$，故 $y = \\frac{1}{x(1 - \\ln x)}$。',
    multiSolution: {
      fastTrick:
        '先由 $y(1)=1$ 筛查选项，再把 $x=1$ 处方程直接算得 $y\'(1) = y(1)^2 - y(1) = 0$！逐个对选项求在 $x=1$ 处导数：仅 D 项分母 $x(1-\\ln x)$ 在 $x=1$ 处导数为 $(1-\\ln x)-1 = 0$，一秒锁定 D！',
      standardMethod:
        '标准伯努利三步法：同除 $y^2$ → 令 $z = y^{-1}$ 化为 $z\' - \\frac{1}{x}z = -1$ → 套一阶线性通解公式 $z = x\\left(\\int -\\frac{1}{x}\\,dx + C\\right) = x(C - \\ln x)$，代入初值得 $y = \\frac{1}{x(1-\\ln x)}$。',
      examTrap:
        '代换 $z = y^{-1}$ 求导时最容易漏掉负号（把 $y^{-2}y\'$ 误写成 $+z\'$ 而非 $-z\'$），从而错得出 $1+\\ln x$ 误选 A！',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-22',
    courseId: 'course-math2',
    nodeId: 'node-m2-6',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '可降阶二阶微分方程 $2y y\'\' = (y\')^2 + 1$ 满足初始条件 $y(0) = 2,\\; y\'(0) = 1$ 的特解为（ ）。',
    options: [
      'A. $y = \\frac{x^2}{2} + x + 2$',
      'B. $y = \\frac{x^2}{4} + x + 2$',
      'C. $y = \\frac{x^2}{4} + 2x + 2$',
      'D. $y = e^x + 1$',
    ],
    correctAnswer: 'B',
    explanation:
      '方程不显含自变量 $x$，令 $p = y\'$，则 $y\'\' = p\\frac{dp}{dy}$，代入得 $2yp\\frac{dp}{dy} = p^2 + 1$。分离变量积分得 $\\ln(p^2 + 1) = \\ln y + C_1$，即 $p^2 + 1 = C y$。由 $y(0)=2, p(0)=1$ 得 $C = 1$，故 $y\' = \\sqrt{y - 1}$（由 $y\'(0)=1>0$ 取正号）。再次分离变量得 $2\\sqrt{y-1} = x + C_2$，由 $y(0)=2$ 得 $C_2 = 2$，解得 $y = 1 + \\frac{(x+2)^2}{4} = \\frac{x^2}{4} + x + 2$。',
    multiSolution: {
      fastTrick:
        '选择题用「初值 + 逐阶求导定多项式」秒杀：$y(0)=2, y\'(0)=1$ 先淘汰 C；把 $(0,2,1)$ 代入原方程得 $4y\'\'(0) = 1 + 1 = 2 \\implies y\'\'(0) = \\frac{1}{2}$，立即可知二次项系数为 $\\frac{y\'\'(0)}{2!} = \\frac{1}{4}$，秒选 B！',
      standardMethod:
        '按缺 $x$ 型标准降阶法设 $p=y\',\\; y\'\'=p\\frac{dp}{dy}$，分离变量先求 $p(y) = \\sqrt{y-1}$，再分离变量积分 $\\int\\frac{dy}{\\sqrt{y-1}}=\\int dx$ 并用两组初值定常数。',
      examTrap:
        '开平方 $p = \\pm\\sqrt{y-1}$ 时必须根据初始导数 $y\'(0)=1>0$ 确认取正号；同时注意不要在第一步把 $y\'\'$ 误写成 $\\frac{dp}{dy}$（漏乘 $p$）。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-23',
    courseId: 'course-math2',
    nodeId: 'node-m2-6',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '已知 $y_1 = x + e^x$，$y_2 = x + 2e^x$，$y_3 = x + e^{-2x}$ 是某二阶常系数非齐次线性微分方程的三个特解，则该微分方程为（ ）。',
    options: [
      'A. $y\'\' + y\' - 2y = 1 - 2x$',
      'B. $y\'\' - y\' - 2y = 1 - 2x$',
      'C. $y\'\' + y\' - 2y = 2x - 1$',
      'D. $y\'\' + 2y\' - y = 1 - 2x$',
    ],
    correctAnswer: 'A',
    explanation:
      '由线性方程解的叠加结构，两两作差得对应齐次方程的两个线性无关解：$y_2 - y_1 = e^x$ 与 $y_3 - y_1 = e^{-2x} - e^x$，故齐次通解基为 $\\{e^x, e^{-2x}\\}$，特征根为 $r_1 = 1,\\; r_2 = -2$，特征方程 $(r-1)(r+2) = r^2 + r - 2 = 0$，对应左端为 $y\'\' + y\' - 2y$。再取特解 $y^* = 2y_1 - y_2 = x$ 代入左端得 $0 + 1 - 2x = 1 - 2x$，故方程为 $y\'\' + y\' - 2y = 1 - 2x$。',
    multiSolution: {
      fastTrick:
        '一眼从三个特解里读出齐次项 $e^x, e^{-2x}$（特征根 $1, -2 \\implies r^2+r-2=0$）与公共非齐次特解 $y^*=x$，直接把 $y=x$ 代入 $y\'\'+y\'-2y$ 得右端 $1-2x$，五秒定 A！',
      standardMethod:
        '利用非齐次解差为齐次解构造线性无关齐次解 $y_2 - y_1 = e^x$ 与 $(y_3-y_1)+(y_2-y_1)=e^{-2x}$，由韦达定理写出齐次左端，再任选 $y_1 = x + e^x$ 代入左端计算自由项 $e^x + (1+e^x) - 2(x+e^x) = 1 - 2x$。',
      examTrap:
        '常见失误是把特征根 $1, -2$ 的一次项符号写反成 $r^2 - r - 2 = 0$（误选 B），或者计算自由项时把 $-2y$ 的负号弄错（误选 C）。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-24',
    courseId: 'course-math2',
    nodeId: 'node-m2-6',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】设连续函数 $f(x)$ 满足变限积分方程 $$f(x) = 1 + x + \\int_0^x (x - t) f(t)\\,dt$$ 求函数 $f(x)$ 的显式表达式。',
    correctAnswer:
      '先代入 $x = 0$ 得隐藏初值 $f(0) = 1$。将积分拆项把外层变量 $x$ 提到积分号外：$f(x) = 1 + x + x\\int_0^x f(t)\\,dt - \\int_0^x t f(t)\\,dt$。两边对 $x$ 求一阶导得 $f\'(x) = 1 + \\int_0^x f(t)\\,dt + x f(x) - x f(x) = 1 + \\int_0^x f(t)\\,dt$，代入 $x = 0$ 得第二个隐藏初值 $f\'(0) = 1$。再次求导得二阶常系数齐次微分方程 $f\'\'(x) = f(x)$，特征根 $r = \\pm 1$，通解为 $f(x) = C_1 e^x + C_2 e^{-x}$。代入 $f(0) = C_1 + C_2 = 1$ 与 $f\'(0) = C_1 - C_2 = 1$，解得 $C_1 = 1,\\; C_2 = 0$，故 $f(x) = e^x$。',
    rubricKeywords: ['f(0)=1', '拆项', 'f\'(x)=1+∫f(t)dt', 'f\'(0)=1', 'f\'\'-f=0', 'e^x'],
    gradingRubric: [
      '正确拆出 $x\\int_0^x f(t)\\,dt - \\int_0^x t f(t)\\,dt$（或换元 $u=x-t$）并对 $x$ 求一阶导化简得 $f\'(x) = 1 + \\int_0^x f(t)\\,dt$（35分）',
      '二次求导化为微分方程 $f\'\' - f = 0$ 并准确挖掘出双隐藏初值 $f(0) = 1,\\; f\'(0) = 1$（35分）',
      '正确解出通解并由初值定出 $C_1 = 1,\\; C_2 = 0$，得出最终结果 $f(x) = e^x$（30分）',
    ],
    explanation:
      '含卷积型变限积分 $\\int_0^x (x-t)f(t)\\,dt$ 的方程是数二高频压轴题，记住「拆外层 $x$ → 求导两次化二阶方程 → 每层方程代下限 $x=0$ 挖隐含初值」三连击！',
    multiSolution: {
      fastTrick:
        '熟记卷积积分求导结论：$\\frac{d}{dx}\\int_0^x (x-t)f(t)\\,dt = \\int_0^x f(t)\\,dt$，连续求导两次瞬间得 $f\'\'=f$ 且 $f(0)=1, f\'(0)=1$，立刻读出唯一满足的初等函数 $f(x) = e^x$。',
      standardMethod:
        '作换元 $u = x - t$ 化为 $\\int_0^x u f(x-u)\\,du$（或直接拆 $x\\int_0^x f(t)\\,dt - \\int_0^x t f(t)\\,dt$），逐阶求导验证 $f$ 二阶可导性，写出特征方程 $r^2 - 1 = 0$ 通解并代入两初值求解。',
      examTrap:
        '两大致命失误：一是未把 $x$ 提出积分号就直接套变限积分求导公式导致漏掉 $\\int_0^x f(t)\\,dt$ 项；二是化出 $f\'\'-f=0$ 后漏挖隐藏初值 $f(0)=1, f\'(0)=1$ 而停留在通解。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },

  // ======================== Node 7: 多元函数微分学 (q-ars-m2-25 ~ q-ars-m2-28) ========================
  {
    id: 'q-ars-m2-25',
    courseId: 'course-math2',
    nodeId: 'node-m2-7',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '已知微分式 $(a x y^2 + y \\cos x)\\,dx + (2 x^2 y + \\sin x)\\,dy$ 是某二元函数 $u(x, y)$ 的全微分，则常数 $a$ 及原函数 $u(x, y)$（取常数项为 $0$）分别为（ ）。',
    options: [
      'A. $a = 1,\\; u = \\frac{1}{2}x^2 y^2 + y\\sin x$',
      'B. $a = 4,\\; u = 2x^2 y^2 + y\\sin x$',
      'C. $a = 2,\\; u = x^2 y^2 - y\\sin x$',
      'D. $a = 2,\\; u = x^2 y^2 + y\\sin x$',
    ],
    correctAnswer: 'D',
    explanation:
      '记 $P = a x y^2 + y\\cos x$，$Q = 2 x^2 y + \\sin x$。由全微分充要条件 $\\frac{\\partial P}{\\partial y} = \\frac{\\partial Q}{\\partial x}$，得 $2axy + \\cos x = 4xy + \\cos x$，故 $a = 2$。进而 $u(x, y) = \\int (2xy^2 + y\\cos x)\\,dx = x^2 y^2 + y\\sin x + \\varphi(y)$，对 $y$ 求偏导对比 $Q$ 得 $\\varphi\'(y) = 0$，即 $u(x, y) = x^2 y^2 + y\\sin x + C$。',
    multiSolution: {
      fastTrick:
        '用「凑全微分法」直接合并同类项：$(y\\cos x\\,dx + \\sin x\\,dy) = d(y\\sin x)$；剩余 $a x y^2\\,dx + 2x^2 y\\,dy$ 要凑成 $d(x^2 y^2) = 2xy^2\\,dx + 2x^2 y\\,dy$，一眼看出 $a = 2$ 且 $u = x^2 y^2 + y\\sin x$！',
      standardMethod:
        '先由 $\\frac{\\partial P}{\\partial y} = \\frac{\\partial Q}{\\partial x}$ 解出 $a = 2$，再通过偏积分法（先对 $x$ 积分加待定函数 $\\varphi(y)$，再对 $y$ 求导比对 $Q$ 确定 $\\varphi(y) = C$）完整求出 $u(x, y)$。',
      examTrap:
        '容易把全微分条件记反成 $P_x = Q_y$（导致算错参数）；另外用偏积分法后务必对 $y$ 求导核查，切不可把 $x, y$ 的积分结果简单相加导致公共项 $x^2 y^2$ 被重复计算两倍！',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-26',
    courseId: 'course-math2',
    nodeId: 'node-m2-7',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '设 $z = f(x^2 y,\\; x + y)$，其中 $f(u, v)$ 具有二阶连续偏导数，则二阶混合偏导数 $\\frac{\\partial^2 z}{\\partial x \\partial y}$ 等于（ ）。',
    options: [
      'A. $2x f_1\' + 2x^3 y f_{11}\'\' + (x^2 + 2xy) f_{12}\'\' + f_{22}\'\'$',
      'B. $2x^3 y f_{11}\'\' + (x^2 + 2xy) f_{12}\'\' + f_{22}\'\'$',
      'C. $2x f_1\' + 2x^3 y f_{11}\'\' + 2x^2 f_{12}\'\' + f_{22}\'\'$',
      'D. $2xy f_1\' + 2x^3 y f_{11}\'\' + (x^2 + 2xy) f_{12}\'\' + f_{22}\'\'$',
    ],
    correctAnswer: 'A',
    explanation:
      '先对 $x$ 求偏导得 $\\frac{\\partial z}{\\partial x} = 2xy f_1\' + f_2\'$。再对 $y$ 求偏导（注意 $2xy$ 与 $f_1\'$ 的乘积求导法则以及 $f_{12}\'\' = f_{21}\'\'$）：$\\frac{\\partial^2 z}{\\partial x\\partial y} = 2x f_1\' + 2xy(x^2 f_{11}\'\' + f_{12}\'\') + (x^2 f_{21}\'\' + f_{22}\'\') = 2x f_1\' + 2x^3 y f_{11}\'\' + (x^2 + 2xy) f_{12}\'\' + f_{22}\'\'$。',
    multiSolution: {
      fastTrick:
        '选择题可用「特例赋值验证法」：取 $f(u, v) = u$，则 $z = x^2 y$，$z_{xy} = 2x$，且 $f_1\'=1$ 其余全为 $0$，立刻淘汰 B（给 $0$）与 D（给 $2xy$）；再取 $f(u, v) = uv$，则 $z = x^3 y + x^2 y^2$，$z_{xy} = 3x^2 + 4xy$，检验 $f_1\'=x+y, f_{12}\'\'=1$ 得 $2x(x+y) + (x^2+2xy) = 3x^2+4xy$，秒杀 A！',
      standardMethod:
        '坚持使用下标数字记号 $f_1\', f_2\'$，画出 $(x, y) \\to (u, v) \\to z$ 两层变量树，先算 $z_x = 2xy f_1\' + f_2\'$，再严格按乘积求导与二阶链式法则对 $y$ 求导，合并 $f_{12}\'\' = f_{21}\'\'$。',
      examTrap:
        '数二考生丢分重灾区：二次求导时忘记前面系数 $2xy$ 也是 $y$ 的函数，漏掉乘积求导产生的第一项 $2x f_1\'$（误选 B）！',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-27',
    courseId: 'course-math2',
    nodeId: 'node-m2-7',
    type: 'multi',
    subjectKind: 'math2',
    prompt:
      '设二元分段函数 $f(x, y) = \\begin{cases} \\frac{x^2 y}{x^2 + y^2}, & (x, y) \\ne (0, 0) \\\\ 0, & (x, y) = (0, 0) \\end{cases}$，则关于 $f(x, y)$ 在原点 $(0, 0)$ 处的性质，下列说法正确的有（多选）：',
    options: [
      'A. $f(x, y)$ 在 $(0, 0)$ 处连续',
      'B. 偏导数 $f_x(0, 0) = 0$ 且 $f_y(0, 0) = 0$',
      'C. $f(x, y)$ 在 $(0, 0)$ 处可微',
      'D. 沿任意过原点直线 $y = kx$，一元函数 $f(x, kx)$ 在 $x = 0$ 处均可导',
    ],
    correctAnswer: ['A', 'B', 'D'],
    explanation:
      '① 连续性：$|f(x, y)| = \\frac{x^2}{x^2+y^2}|y| \\le |y| \\to 0$，故连续（A 正确）；② 偏导数：$f(x, 0) \\equiv 0,\\; f(0, y) \\equiv 0$，故 $f_x(0,0) = f_y(0,0) = 0$（B 正确）；③ 可微性：$\\frac{f(x,y) - 0 - 0\\cdot x - 0\\cdot y}{\\sqrt{x^2+y^2}} = \\frac{x^2 y}{(x^2+y^2)^{3/2}}$，沿 $y=x$ 趋近 $0$ 时极限为 $\\pm\\frac{1}{2\\sqrt{2}} \\ne 0$，故不可微（C 错误）；④ 沿 $y=kx$ 有 $f(x, kx) = \\frac{k}{1+k^2}x$，在 $x=0$ 可导且导数为 $\\frac{k}{1+k^2}$（D 正确）。',
    multiSolution: {
      fastTrick:
        '极坐标「阶数速判法」：化为 $f(r\\cos\\theta, r\\sin\\theta) = r\\cos^2\\theta\\sin\\theta$。分子对 $r$ 为 $1$ 次（$>0$ 必连续）；但判可微需除以 $\\rho = r$，商为 $\\cos^2\\theta\\sin\\theta$ 依赖 $\\theta$ 不趋于 $0$，三秒判定「连续、有偏导、但不可微」！',
      standardMethod:
        '依次按定义验证连续（夹逼放缩 $|f| \\le |y|$）、偏导数定义（先代零再求导得 $0$）、全微分定义（沿路径 $y=x$ 验证极限非零）与直线方向导数计算。',
      examTrap:
        '此题是多元微分概念逻辑链的终极反例：不仅「连续 + 偏导存在」推不出可微，甚至「沿任意直线方向导数都存在」依然推不出可微！',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-28',
    courseId: 'course-math2',
    nodeId: 'node-m2-7',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】求二元函数 $$f(x, y) = x^2 + 2y^2 - 2x$$ 在闭圆盘区域 $D = \\{(x, y) \\mid x^2 + y^2 \\le 4\\}$ 上的最大值与最小值。',
    correctAnswer:
      '① 区域内部 $x^2 + y^2 < 4$：令 $f_x = 2x - 2 = 0,\\; f_y = 4y = 0$，解得唯一驻点 $(1, 0)$，验证 $1^2 + 0^2 = 1 < 4$ 在区域内部，函数值 $f(1, 0) = -1$。② 区域边界 $x^2 + y^2 = 4$：代入 $y^2 = 4 - x^2$（$x \\in [-2, 2]$）得一元函数 $g(x) = x^2 + 2(4 - x^2) - 2x = -x^2 - 2x + 8 = -(x+1)^2 + 9$。在 $x \\in [-2, 2]$ 上，当 $x = -1$（对应 $y = \\pm\\sqrt{3}$）时取得边界最大值 $9$；端点值 $g(-2) = f(-2, 0) = 8$，$g(2) = f(2, 0) = 0$。③ 比较所有候选点函数值 $\\{-1, 0, 8, 9\\}$，得最大值为 $9$（在 $(-1, \\pm\\sqrt{3})$ 处取得），最小值为 $-1$（在 $(1, 0)$ 处取得）。',
    rubricKeywords: ['(1,0)', '-1', 'y^2=4-x^2', '拉格朗日', '(-1,±√3)', '最大值9', '最小值-1'],
    gradingRubric: [
      '正确求解内部驻点 $(1, 0)$ 并验证其位于 $D$ 内部，算得 $f(1, 0) = -1$（30分）',
      '正确使用代入消元法或拉格朗日乘数法求解边界 $x^2+y^2=4$ 上的全部可能极值点 $(2,0), (-2,0), (-1,\\pm\\sqrt{3})$（45分）',
      '综合内部与边界全部候选值比大小，明确给出最大值 $9$ 与最小值 $-1$（25分）',
    ],
    explanation:
      '闭区域最值大题必须严格遵循「内部无条件驻点 + 边界条件极值」双轨排查，绝不可遗漏内部驻点或边界端点。',
    multiSolution: {
      fastTrick:
        '边界上看到 $y^2$ 仅以平方出现时，直接把约束 $y^2 = 4 - x^2$（附范围 $x \\in [-2, 2]$）代入目标函数，化为一元二次函数 $g(x) = -(x+1)^2 + 9$，配方法两秒读出边界极值！',
      standardMethod:
        '构造拉格朗日函数 $L = x^2 + 2y^2 - 2x + \\lambda(x^2 + y^2 - 4)$，解偏导方程组得 $y(2+\\lambda)=0$，严格分 $y=0$（得 $(\\pm 2, 0)$）与 $\\lambda=-2$（得 $(-1, \\pm\\sqrt{3})$）两支讨论，最后与内部驻点 $(1, 0)$ 全量比大小。',
      examTrap:
        '两大高频丢分点：一是用代入消元法忘了标明 $x \\in [-2, 2]$ 定义域而漏查端点 $(\\pm 2, 0)$；二是用拉格朗日乘数法从 $4y + 2\\lambda y = 0$ 直接两边同除以 $y$ 丢掉 $y = 0$ 这一支！',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },

  // ======================== Node 8: 二重积分与极坐标 (q-ars-m2-29 ~ q-ars-m2-32) ========================
  {
    id: 'q-ars-m2-29',
    courseId: 'course-math2',
    nodeId: 'node-m2-8',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '计算二重积分 $I = \\iint_D \\sqrt{x^2 + y^2}\\,dx\\,dy$，其中区域 $D = \\{(x, y) \\mid x^2 + y^2 \\le 2x,\\; y \\ge 0\\}$，结果为（ ）。',
    options: [
      'A. $\\frac{8}{9}$',
      'B. $\\frac{2\\pi}{3}$',
      'C. $\\frac{32}{9}$',
      'D. $\\frac{16}{9}$',
    ],
    correctAnswer: 'D',
    explanation:
      '化为极坐标：圆 $x^2 + y^2 = 2x$ 即 $r = 2\\cos\\theta$，结合 $y \\ge 0$ 得 $D: 0 \\le \\theta \\le \\frac{\\pi}{2},\\; 0 \\le r \\le 2\\cos\\theta$。不要遗漏雅可比因子 $r$：$I = \\int_0^{\\frac{\\pi}{2}} d\\theta \\int_0^{2\\cos\\theta} r\\cdot r\\,dr = \\frac{8}{3}\\int_0^{\\frac{\\pi}{2}} \\cos^3\\theta\\,d\\theta = \\frac{8}{3}\\cdot\\frac{2}{3} = \\frac{16}{9}$。',
    multiSolution: {
      fastTrick:
        '极坐标定限配合 Wallis 点火公式：$\\int_0^{\\pi/2}\\cos^3\\theta\\,d\\theta = \\frac{2}{3}$，无需拆 $\\cos^2\\theta = 1 - \\sin^2\\theta$ 即可直接心算 $\\frac{8}{3}\\times\\frac{2}{3} = \\frac{16}{9}$。',
      standardMethod:
        '画出圆心在 $(1, 0)$、半径为 $1$ 的上半圆草图，由极点发射线穿线定限 $0 \\le r \\le 2\\cos\\theta,\\; \\theta \\in [0, \\frac{\\pi}{2}]$，内层积 $r^2$ 得 $\\frac{8}{3}\\cos^3\\theta$，外层凑 $d(\\sin\\theta)$ 算出 $\\frac{16}{9}$。',
      examTrap:
        '两类高发错选：一是审题漏看 $y \\ge 0$ 把角度定成 $[-\\frac{\\pi}{2}, \\frac{\\pi}{2}]$ 错选 $\\frac{32}{9}$；二是以为 $\\sqrt{x^2+y^2}=r$ 就够了而漏乘雅可比因子 $r$（少乘一个 $r$）。',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-30',
    courseId: 'course-math2',
    nodeId: 'node-m2-8',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '设第一象限四分之一圆域 $D = \\{(x, y) \\mid x^2 + y^2 \\le 4,\\; x \\ge 0,\\; y \\ge 0\\}$，则二重积分 $I = \\iint_D \\frac{x^2}{x^2 + y^2}\\,dx\\,dy$ 的值为（ ）。',
    options: [
      'A. $\\frac{\\pi}{4}$',
      'B. $\\frac{\\pi}{2}$',
      'C. $\\pi$',
      'D. $2\\pi$',
    ],
    correctAnswer: 'B',
    explanation:
      '区域 $D$ 关于直线 $y = x$ 对称，由轮换对称性知 $I = \\iint_D \\frac{y^2}{x^2+y^2}\\,d\\sigma$。两式相加得 $2I = \\iint_D \\frac{x^2+y^2}{x^2+y^2}\\,d\\sigma = \\iint_D 1\\,d\\sigma = \\frac{1}{4}\\pi\\cdot 2^2 = \\pi$，故 $I = \\frac{\\pi}{2}$。',
    multiSolution: {
      fastTrick:
        '轮换对称性三秒口算：$D$ 关于 $y=x$ 对称，故 $I = \\frac{1}{2}\\iint_D 1\\,d\\sigma = \\frac{1}{2} S_D = \\frac{1}{2}\\cdot\\pi = \\frac{\\pi}{2}$，全程不用写一行积分号！',
      standardMethod:
        '转极坐标 $0 \\le \\theta \\le \\frac{\\pi}{2},\\; 0 \\le r \\le 2$，被积函数化为 $\\cos^2\\theta$，分离变量积分：$I = \\left(\\int_0^{\\pi/2}\\cos^2\\theta\\,d\\theta\\right)\\left(\\int_0^2 r\\,dr\\right) = \\frac{\\pi}{4}\\cdot 2 = \\frac{\\pi}{2}$。',
      examTrap:
        '切记半径 $R = 2$（不是 $4$），四分之一圆面积 $S_D = \\pi$；另外算出 $2I = \\pi$ 后别忘除以 $2$，防误选 C。',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-31',
    courseId: 'course-math2',
    nodeId: 'node-m2-8',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '计算含绝对值的二重积分 $I = \\iint_D |x - y|\\,dx\\,dy$，其中 $D = [0, 1] \\times [0, 1]$，结果为（ ）。',
    options: [
      'A. $\\frac{1}{6}$',
      'B. $\\frac{1}{3}$',
      'C. $\\frac{1}{2}$',
      'D. $\\frac{2}{3}$',
    ],
    correctAnswer: 'B',
    explanation:
      '沿对角线 $y = x$ 将单位正方形 $D$ 分为 $D_1 = \\{0 \\le y \\le x \\le 1\\}$ 与 $D_2 = \\{0 \\le x \\le y \\le 1\\}$ 两块。由轮换对称性，$I = 2\\iint_{D_1} (x - y)\\,dx\\,dy = 2\\int_0^1 dx \\int_0^x (x - y)\\,dy = 2\\int_0^1 \\frac{x^2}{2}\\,dx = \\frac{1}{3}$。',
    multiSolution: {
      fastTrick:
        '先由关于 $y=x$ 的对称性把全区域化为下三角区域的 $2$ 倍，直接去绝对值化为 $2\\int_0^1 \\frac{x^2}{2}\\,dx = \\frac{1}{3}$，省去一半计算量。',
      standardMethod:
        '不借对称性直接分两段累次积分：$I = \\int_0^1 \\left[\\int_0^x (x-y)\\,dy + \\int_x^1 (y-x)\\,dy\\right]dx = \\int_0^1 \\left[\\frac{x^2}{2} + \\frac{(1-x)^2}{2}\\right]dx = \\frac{1}{6} + \\frac{1}{6} = \\frac{1}{3}$。',
      examTrap:
        '容易把两个三角形区域算成只算一半而漏乘 $2$（错选 $\\frac{1}{6}$），或者在 $D_2$ 上去绝对值忘了把 $x - y$ 反号成 $y - x$ 导致两块相消得 $0$！',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-32',
    courseId: 'course-math2',
    nodeId: 'node-m2-8',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】计算偏心圆域上的二重积分 $$I = \\iint_D (x^2 + y^2)\\,dx\\,dy$$ 其中 $D = \\{(x, y) \\mid (x - 1)^2 + y^2 \\le 1\\}$。',
    correctAnswer:
      '方法一（平移换元法）：令 $u = x - 1,\\; v = y$，雅可比行列式为 $1$，区域化为单位圆盘 $D\' = \\{(u, v) \\mid u^2 + v^2 \\le 1\\}$，被积函数化为 $(u+1)^2 + v^2 = u^2 + v^2 + 2u + 1$。因 $D\'$ 关于 $v$ 轴对称，奇项 $2u$ 积分为 $0$。在 $D\'$ 上用极坐标得 $I = \\int_0^{2\\pi} d\\theta \\int_0^1 (r^2 + 1)r\\,dr = 2\\pi\\left(\\frac{1}{4} + \\frac{1}{2}\\right) = \\frac{3\\pi}{2}$。方法二（原点极坐标法）：$D: -\\frac{\\pi}{2} \\le \\theta \\le \\frac{\\pi}{2},\\; 0 \\le r \\le 2\\cos\\theta$，由对称性 $I = 2\\int_0^{\\frac{\\pi}{2}} d\\theta \\int_0^{2\\cos\\theta} r^3\\,dr = 8\\int_0^{\\frac{\\pi}{2}} \\cos^4\\theta\\,d\\theta = 8\\cdot\\frac{3}{4}\\cdot\\frac{1}{2}\\cdot\\frac{\\pi}{2} = \\frac{3\\pi}{2}$。',
    rubricKeywords: ['u=x-1', '对称性', '2u积分为0', '极坐标', 'cos^4', 'Wallis', '3π/2'],
    gradingRubric: [
      '正确选择平移去偏心化为单位圆盘，或正确写出原点极坐标积分限 $0 \\le r \\le 2\\cos\\theta,\\; \\theta\\in[-\\frac{\\pi}{2},\\frac{\\pi}{2}]$（35分）',
      '准确保留雅可比因子 $r$ 并正确展开被积函数或利用奇偶对称性化简（35分）',
      '无计算失误得出最终精确值 $I = \\frac{3\\pi}{2}$（30分）',
    ],
    explanation:
      '偏心圆上的二重积分是数二一题多解典范：平移换元可以把复杂三角高次幂彻底消灭，原点极坐标配合 Wallis 公式则能检验计算无误，考场推荐「平移算主、极坐标验算」。',
    multiSolution: {
      fastTrick:
        '平移 $u = x - 1$ 变圆心到原点：$(u+1)^2 + v^2$ 中的交叉项 $2u$ 靠奇偶性瞬间消零，剩余 $\\iint_{r\\le 1}(r^2+1)\\,d\\sigma = \\frac{\\pi}{2} + \\pi = \\frac{3\\pi}{2}$，完全避开 $\\cos^4\\theta$ 积分！',
      standardMethod:
        '直接以原点为极点定限 $0 \\le r \\le 2\\cos\\theta,\\; \\theta \\in [-\\frac{\\pi}{2}, \\frac{\\pi}{2}]$，内层积 $r^3$ 得 $4\\cos^4\\theta$，外层对称取 $2$ 倍并套 Wallis 点火公式 $8 \\cdot \\frac{3\\pi}{16} = \\frac{3\\pi}{2}$。',
      examTrap:
        '用原点极坐标法时容易把 $r^2 \\cdot r$ 错积成 $r^2$（漏雅可比因子 $r$），或者套 Wallis 公式计算 $\\int_0^{\\pi/2}\\cos^4\\theta\\,d\\theta$ 时漏乘偶次项末尾的 $\\frac{\\pi}{2}$！',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },

  // ======================== Node 9: 高数综合压轴与物理几何应用 (q-ars-m2-33 ~ q-ars-m2-35) ========================
  {
    id: 'q-ars-m2-33',
    courseId: 'course-math2',
    nodeId: 'node-m2-9',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '抛物线弧段 $y = \\sqrt{4x}$（$0 \\le x \\le 3$）绕 $x$ 轴旋转一周所得旋转曲面的侧面积 $S$ 等于（ ）。',
    options: [
      'A. $\\frac{28\\pi}{3}$',
      'B. $18\\pi$',
      'C. $\\frac{56\\pi}{3}$',
      'D. $\\frac{64\\pi}{3}$',
    ],
    correctAnswer: 'C',
    explanation:
      '由 $y = 2\\sqrt{x}$ 得 $y\' = \\frac{1}{\\sqrt{x}}$，从而 $1 + (y\')^2 = \\frac{x+1}{x}$。代入旋转体侧面积公式：$S = 2\\pi\\int_0^3 y\\sqrt{1+(y\')^2}\\,dx = 2\\pi\\int_0^3 2\\sqrt{x}\\cdot\\frac{\\sqrt{x+1}}{\\sqrt{x}}\\,dx = 4\\pi\\int_0^3 \\sqrt{x+1}\\,dx = 4\\pi\\cdot\\frac{2}{3}\\left[(x+1)^{\\frac{3}{2}}\\right]_0^3 = \\frac{8\\pi}{3}(8 - 1) = \\frac{56\\pi}{3}$。',
    multiSolution: {
      fastTrick:
        '化简被积核心 $y\\sqrt{1+(y\')^2} = \\sqrt{y^2 + (y y\')^2}$：由 $y^2 = 4x$ 直接两边求导得 $y y\' = 2$，于是 $y\\sqrt{1+(y\')^2} = \\sqrt{4x + 4} = 2\\sqrt{x+1}$，一步避开 $x=0$ 处 $y\'=\\infty$ 的瑕点疑虑！',
      standardMethod:
        '先求导 $y\' = \\frac{1}{\\sqrt{x}}$，带入 $S_x = 2\\pi\\int_0^3 |y|\\sqrt{1+y\'^2}\\,dx$，约去 $\\sqrt{x}$ 后直接对 $\\sqrt{x+1}$ 幂函数积分求值，得 $\\frac{56\\pi}{3}$。',
      examTrap:
        '常见三大失误：一是把旋转侧面积微元 $2\\pi y\\,ds$ 误写成 $2\\pi y\\,dx$（漏掉弧长因子 $\\sqrt{1+y\'^2}$）；二是把公式系数 $2\\pi$ 漏成 $\\pi$（误选 A）；三是代入下限 $x=0$ 时漏减 $1^{3/2}=1$（错选 D）。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-34',
    courseId: 'course-math2',
    nodeId: 'node-m2-9',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '由曲线 $y = x^2$ 与直线 $y = x$ 围成的封闭平面图形 $D$，绕直线 $y = x$ 旋转一周所得旋转体的体积 $V$ 为（ ）。',
    options: [
      'A. $\\frac{\\pi}{30}$',
      'B. $\\frac{\\sqrt{2}\\pi}{60}$',
      'C. $\\frac{\\sqrt{2}\\pi}{30}$',
      'D. $\\frac{\\pi}{60}$',
    ],
    correctAnswer: 'B',
    explanation:
      '区域 $D = \\{(x, y) \\mid 0 \\le x \\le 1,\\; x^2 \\le y \\le x\\}$ 位于直线 $x - y = 0$ 同侧。利用绕一般直线旋转体积的二重积分/古尔丁定理公式：$V = 2\\pi\\iint_D \\frac{|x - y|}{\\sqrt{2}}\\,dx\\,dy = \\sqrt{2}\\pi\\int_0^1 dx \\int_{x^2}^x (x - y)\\,dy = \\sqrt{2}\\pi\\int_0^1 \\frac{(x - x^2)^2}{2}\\,dx = \\frac{\\sqrt{2}\\pi}{2}\\cdot\\frac{1}{30} = \\frac{\\sqrt{2}\\pi}{60}$。',
    multiSolution: {
      fastTrick:
        '牢记数二绕斜直线旋转体积万能公式（古尔丁第二定理推论）：$V = 2\\pi\\iint_D d(x, y)\\,d\\sigma$，其中 $d(x, y) = \\frac{|x-y|}{\\sqrt{2}}$ 为微元到转轴的距离，三行算得 $\\frac{\\sqrt{2}\\pi}{60}$！',
      standardMethod:
        '作 $45^\\circ$ 正交旋转坐标系 $u = \\frac{x+y}{\\sqrt{2}},\\; v = \\frac{x-y}{\\sqrt{2}}$（轴为 $u$ 轴），将抛物线方程化为 $v = v(u)$ 并计算标准旋转体体积 $V = \\pi\\int_0^{\\sqrt{2}} [v(u)]^2\\,du = \\frac{\\sqrt{2}\\pi}{60}$。',
      examTrap:
        '最大陷阱是错误照搬圆盘法写出 $\\pi\\int_0^1 \\left(\\frac{x-x^2}{\\sqrt{2}}\\right)^2\\,dx$——该式把沿斜轴的微元厚度 $du$ 错写成了水平增量 $dx$（漏算转轴投影缩放，会多出 $\\sqrt{2}$ 倍错选 A）！',
    },
    difficulty: 5,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-35',
    courseId: 'course-math2',
    nodeId: 'node-m2-9',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【数二物理应用母题 · 抽水做功】一倒置正圆锥形蓄水池，顶口半径 $R = 2\\,\\text{m}$，总深 $H = 4\\,\\text{m}$，池内盛满水（水的密度为 $\\rho$，重力加速度为 $g$）。求将全池水全部抽出顶口所需做的总功 $W$（结果用 $\\pi, \\rho, g$ 表示）。',
    correctAnswer:
      '建立向下坐标轴，取顶口为 $y = 0$，锥底顶点为 $y = 4$。在深度 $y \\in [0, 4]$ 处取厚度为 $dy$ 的水平薄水层，由相似三角形得该层圆面半径 $r(y) = \\frac{2}{4}(4 - y) = \\frac{4 - y}{2}$，体积微元 $dV = \\pi [r(y)]^2\\,dy = \\frac{\\pi}{4}(4 - y)^2\\,dy$。将该薄层提升距离 $y$ 至顶口所做功微元为 $dW = \\rho g y\\,dV = \\frac{\\pi\\rho g}{4} y(4 - y)^2\\,dy$。积分得 $W = \\frac{\\pi\\rho g}{4}\\int_0^4 (16y - 8y^2 + y^3)\\,dy = \\frac{\\pi\\rho g}{4}\\left[8y^2 - \\frac{8}{3}y^3 + \\frac{1}{4}y^4\\right]_0^4 = \\frac{\\pi\\rho g}{4}\\cdot\\frac{64}{3} = \\frac{16}{3}\\pi\\rho g$。',
    rubricKeywords: ['相似三角形', 'r(y)=(4-y)/2', 'dW=ρgy·dV', '64/3', '16/3πρg', '质心'],
    gradingRubric: [
      '合理建立坐标系并由相似三角形准确写出水层半径 $r(y)$ 与体积微元 $dV$（30分）',
      '正确写出功微元 $dW = \\rho g \\cdot h(y) \\cdot dV$ 并标明积分上下限 $[0, 4]$（35分）',
      '准确完成多项式积分并得出最终结果 $W = \\frac{16}{3}\\pi\\rho g$（35分）',
    ],
    explanation:
      '抽水做功大题的核心在于厘清「水层截面半径」与「提升高度」随同一坐标变量 $y$ 的函数关系，并强烈建议考场用质心重力势能公式复核数值。',
    multiSolution: {
      fastTrick:
        '「质心势能法」两秒核验：全池水总体积 $V = \\frac{1}{3}\\pi R^2 H = \\frac{16\\pi}{3}$，均匀实心圆锥的质心位于距底面（顶口）$\\frac{1}{4}H = 1\\,\\text{m}$ 处，故克服重力总功直接等于 $W = \\rho g V \\cdot \\bar{y} = \\frac{16}{3}\\pi\\rho g$！',
      standardMethod:
        '微元法切片积分：以顶口为原点向下设 $y$ 轴，写出半径 $r(y) = \\frac{4-y}{2}$ 与提升距离 $y$，积出 $\\frac{\\pi\\rho g}{4}\\int_0^4 y(4-y)^2\\,dy = \\frac{16}{3}\\pi\\rho g$。',
      examTrap:
        '若以锥底顶点为原点向上建 $y$ 轴，则截面半径为 $r = \\frac{y}{2}$，但提升高度是 $4 - y$ 而非 $y$！混淆半径与提升高度的对应关系是最常见的考场失分点。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },

  // ======================== Node 10: 行列式与矩阵的秩 (q-ars-m2-36 ~ q-ars-m2-39) ========================
  {
    id: 'q-ars-m2-36',
    courseId: 'course-math2',
    nodeId: 'node-m2-10',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '计算 $4$ 阶行列式 $D_4 = \\begin{vmatrix} 4 & 1 & 1 & 1 \\\\ 1 & 4 & 1 & 1 \\\\ 1 & 1 & 4 & 1 \\\\ 1 & 1 & 1 & 4 \\end{vmatrix}$ 的值为（ ）。',
    options: [
      'A. $162$',
      'B. $216$',
      'C. $189$',
      'D. $256$',
    ],
    correctAnswer: 'C',
    explanation:
      '该行列式各行元素之和均为 $7$。将第 $2, 3, 4$ 列全部加到第 $1$ 列并提取公因子 $7$，再将第 $1$ 行的 $-1$ 倍分别加到第 $2, 3, 4$ 行，化为上三角行列式：主对角线元素为 $1, 3, 3, 3$，故 $D_4 = 7 \\times 3^3 = 189$。',
    multiSolution: {
      fastTrick:
        '矩阵特征值秒杀法：将对应矩阵拆为 $A = 3E + \\alpha\\alpha^T$，其中 $\\alpha = (1, 1, 1, 1)^T$。秩 $1$ 矩阵 $\\alpha\\alpha^T$ 特征值为 $4, 0, 0, 0$，加 $3E$ 后 $A$ 的特征值为 $7, 3, 3, 3$，行列式等于特征值之积 $7 \\times 3^3 = 189$！',
      standardMethod:
        '标准「行和相等法」：各列加至首列提公因式 $4 + 3\\times 1 = 7$，随后首行消去其余各行首元化为上三角，套通式 $D_n = [a + (n-1)b](a - b)^{n-1}$ 代入 $n=4, a=4, b=1$ 得 $7 \\times 27 = 189$。',
      examTrap:
        '套通式 $[a+(n-1)b](a-b)^{n-1}$ 时切忌把指数错写成 $n$（误算 $7 \\times 3^4$），也别把 $a - b = 3$ 误当成主对角线原元素 $4$！',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-37',
    courseId: 'course-math2',
    nodeId: 'node-m2-10',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '设列向量 $\\alpha = (1, 2, -1)^T$，$\\beta = (2, 1, 1)^T$，记 $3$ 阶矩阵 $A = \\alpha\\beta^T$，则 $A^5$ 等于（ ）。',
    options: [
      'A. $27A$',
      'B. $81A$',
      'C. $243A$',
      'D. $3E$',
    ],
    correctAnswer: 'B',
    explanation:
      '利用矩阵乘法结合律：$A^2 = (\\alpha\\beta^T)(\\alpha\\beta^T) = \\alpha(\\beta^T\\alpha)\\beta^T = (\\beta^T\\alpha)A$。计算内积 $\\beta^T\\alpha = 2\\times 1 + 1\\times 2 + 1\\times(-1) = 3$，递推得 $A^5 = (\\beta^T\\alpha)^4 A = 3^4 A = 81A$。',
    multiSolution: {
      fastTrick:
        '直接套用秩 $1$ 矩阵高次幂公式 $A^k = (\\operatorname{tr} A)^{k-1} A$：算内积 $\\operatorname{tr}(A) = \\beta^T\\alpha = 2 + 2 - 1 = 3$，立刻得 $A^5 = 3^4 A = 81A$，全程不用展开 $3\\times 3$ 矩阵！',
      standardMethod:
        '逐步应用结合律把中间的数因子 $\\beta^T\\alpha = 3$ 提出：$A^5 = \\alpha(\\beta^T\\alpha)^4\\beta^T = 3^4\\alpha\\beta^T = 81A$。',
      examTrap:
        '最高频失误是把指数写错成 $k$ 而非 $k - 1$（错选 $3^5 A = 243A$）；若 $\\beta^T\\alpha = 0$ 则 $A^2 = O$ 为幂零矩阵，此时 $A^5 = O$！',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-38',
    courseId: 'course-math2',
    nodeId: 'node-m2-10',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '已知 $3$ 阶方阵 $A$ 满足矩阵方程 $A^2 - 2A - 3E = O$，则 $(A - E)^{-1}$ 等于（ ）。',
    options: [
      'A. $\\frac{1}{4}(A - E)$',
      'B. $\\frac{1}{3}(A - 2E)$',
      'C. $\\frac{1}{4}(A + E)$',
      'D. $-\\frac{1}{4}(A - E)$',
    ],
    correctAnswer: 'A',
    explanation:
      '对已知方程配方分解：$(A - E)^2 = A^2 - 2A + E = (A^2 - 2A - 3E) + 4E = 4E$。因此 $(A - E)\\cdot\\left[\\frac{1}{4}(A - E)\\right] = E$，由逆矩阵定义即得 $(A - E)^{-1} = \\frac{1}{4}(A - E)$。',
    multiSolution: {
      fastTrick:
        '「标量特值速验法」：由 $A^2-2A-3E=O$ 取标量阵 $A = 3E$，则 $(A-E)^{-1} = (2E)^{-1} = \\frac{1}{2}E$；代入各选项检验仅 A 给 $\\frac{1}{4}(2E)=\\frac{1}{2}E$（再代 $A=-E$ 复核得 $-\\frac{1}{2}E$ 同样完美吻合），三秒锁定 A！',
      standardMethod:
        '多项式带余配方：把 $A^2 - 2A - 3E = O$ 改写为 $(A - E)(A - E) = 4E$，两边同除 $4$ 化为 $(A - E)\\cdot\\frac{1}{4}(A - E) = E$，严格按可逆定义得出逆矩阵。',
      examTrap:
        '千万不要把 $A^2 - 2A - 3E = O$ 盲目拆成 $(A-3E)(A+E) = O$ 后就错推 $A = 3E$ 或 $A = -E$（矩阵乘法存在零因子！）；配逆必须严格凑出 $(\\text{目标阵})\\cdot(\\text{某阵}) = kE$（$k\\ne 0$）。',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-39',
    courseId: 'course-math2',
    nodeId: 'node-m2-10',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】设 $3$ 阶矩阵 $$A = \\begin{pmatrix} 1 & 2 & 0 \\\\ 1 & 3 & 0 \\\\ 0 & 0 & 2 \\end{pmatrix}$$ 求满足矩阵方程 $A X + E = A^2 + X$ 的矩阵 $X$。',
    correctAnswer:
      '移项并提取公因式得 $(A - E)X = A^2 - E = (A - E)(A + E)$。计算 $A - E = \\begin{pmatrix} 0 & 2 & 0 \\\\ 1 & 2 & 0 \\\\ 0 & 0 & 1 \\end{pmatrix}$，其行列式 $|A - E| = (0\\cdot 2 - 2\\cdot 1)\\cdot 1 = -2 \\ne 0$，故 $A - E$ 可逆。方程两边同时左乘 $(A - E)^{-1}$，直接消去 $A - E$ 得 $X = A + E = \\begin{pmatrix} 2 & 2 & 0 \\\\ 1 & 4 & 0 \\\\ 0 & 0 & 3 \\end{pmatrix}$。',
    rubricKeywords: ['(A-E)X', '(A-E)(A+E)', '|A-E|=-2', '可逆', 'X=A+E'],
    gradingRubric: [
      '正确移项并规范引入单位矩阵 $E$ 写出 $(A - E)X = A^2 - E$（25分）',
      '显式验证 $|A - E| = -2 \\ne 0$（确认 $A - E$ 可逆），或准确求出分块矩阵逆 $(A - E)^{-1}$（40分）',
      '正确求出最终矩阵 $X = A + E = \\begin{pmatrix} 2 & 2 & 0 \\\\ 1 & 4 & 0 \\\\ 0 & 0 & 3 \\end{pmatrix}$（35分）',
    ],
    explanation:
      '求解矩阵方程一定要「先化简代数结构、再代入具体数字」：因式分解配合可逆性检验能把原本需要算 $A^2$、求逆、矩阵乘法三道大工程压缩成一步加法！',
    multiSolution: {
      fastTrick:
        '代数因式分解速杀：$(A-E)X = (A-E)(A+E)$，只需心算 $|A-E| = -2 \\ne 0$ 确认可逆，直接左消得 $X = A + E$，零矩阵乘法、零失误率！',
      standardMethod:
        '利用分块对角阵求逆公式算出 $(A-E)^{-1} = \\begin{pmatrix} -1 & 1 & 0 \\\\ \\frac{1}{2} & 0 & 0 \\\\ 0 & 0 & 1 \\end{pmatrix}$，再算出 $A^2 - E = \\begin{pmatrix} 2 & 8 & 0 \\\\ 4 & 10 & 0 \\\\ 0 & 0 & 3 \\end{pmatrix}$，两者左乘亦精确验证得 $X = \\begin{pmatrix} 2 & 2 & 0 \\\\ 1 & 4 & 0 \\\\ 0 & 0 & 3 \\end{pmatrix}$。',
      examTrap:
        '两大高频扣分点：一是解答题不验证 $|A - E| \\ne 0$ 就直接从 $(A-E)X = (A-E)(A+E)$ 消去 $(A-E)$（矩阵不满足一般消去律，会被扣关键步骤分）；二是提取公因式时把 $X$ 写成数字 $1$ 而漏写单位矩阵 $E$！',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },

  // ======================== Node 11: 向量组相关性与线性方程组 (q-ars-m2-40 ~ q-ars-m2-42) ========================
  {
    id: 'q-ars-m2-40',
    courseId: 'course-math2',
    nodeId: 'node-m2-11',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '已知向量组 $\\alpha_1 = (1, 1, a)^T,\\; \\alpha_2 = (1, a, 1)^T,\\; \\alpha_3 = (a, 1, 1)^T$ 与向量 $\\beta = (1, 1, 1)^T$。若 $\\beta$ 不能由 $\\alpha_1, \\alpha_2, \\alpha_3$ 线性表出，则实数 $a$ 等于（ ）。',
    options: [
      'A. $1$',
      'B. $-1$',
      'C. $-2$',
      'D. $0$',
    ],
    correctAnswer: 'C',
    explanation:
      '记 $A = (\\alpha_1, \\alpha_2, \\alpha_3)$，计算得 $|A| = -(a + 2)(a - 1)^2$。要使 $Ax = \\beta$ 无解，必先有 $|A| = 0$，即 $a = 1$ 或 $a = -2$。当 $a = 1$ 时 $\\alpha_1 = \\beta$ 显然可表出；当 $a = -2$ 时，$A$ 的三行之和为零行，而 $\\beta$ 的三个分量之和为 $3 \\ne 0$，故 $r(A) = 2 < 3 = r(A, \\beta)$，无解，从而 $a = -2$。',
    multiSolution: {
      fastTrick:
        '由行列式 $|A| = -(a+2)(a-1)^2 = 0$ 锁定 $a = 1$ 或 $a = -2$；一眼看出 $a = 1$ 时三个向量全等于 $\\beta$ 必可表出，直接排除 $a=1$ 秒选 $a = -2$！',
      standardMethod:
        '对增广矩阵 $(A \\mid \\beta)$ 施行初等行变换，将第 $2, 3$ 行加至第 $1$ 行得首行 $(a+2, a+2, a+2 \\mid 3)$，立刻看出当 $a = -2$ 时出现矛盾方程 $0 = 3$，无解。',
      examTrap:
        '切忌只解出 $|A| = 0$ 就以为 $a = 1$ 和 $a = -2$ 均导致不能表出！$|A|=0$ 仅说明「不唯一表出」，必须逐一代入区分「无穷多表出（$a=1$）」与「无法表出（$a=-2$）」。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-41',
    courseId: 'course-math2',
    nodeId: 'node-m2-11',
    type: 'multi',
    subjectKind: 'math2',
    prompt:
      '设 $A$ 为 $m \\times n$ 实矩阵，$B$ 为 $p \\times n$ 实矩阵，关于线性方程组解的判定与同解条件，下列说法正确的有（多选）：',
    options: [
      'A. 齐次方程组 $Ax = 0$ 与 $A^T A x = 0$ 必为同解方程组',
      'B. 若 $Ax = 0$ 的解均是 $Bx = 0$ 的解，且 $r(A) = r(B)$，则 $Ax = 0$ 与 $Bx = 0$ 同解',
      'C. 若 $r(A) = r(B)$，则 $Ax = 0$ 与 $Bx = 0$ 必同解',
      'D. 非齐次方程组 $Ax = b$ 有无穷多解的充要条件是 $r(A) = r(A, b) < n$',
    ],
    correctAnswer: ['A', 'B', 'D'],
    explanation:
      'A 项：若 $A^T A x = 0$，左乘 $x^T$ 得 $(Ax)^T(Ax) = \\|Ax\\|^2 = 0 \\implies Ax = 0$，反之显然，故必同解；B 项：解空间 $S_A \\subseteq S_B$ 且 $\\dim S_A = n - r(A) = n - r(B) = \\dim S_B$，故 $S_A = S_B$ 同解；C 项错在仅维数相等不保证解空间重合（如 $x_1=0$ 与 $x_2=0$）；D 项为非齐次无穷解标准充要条件。',
    multiSolution: {
      fastTrick:
        '用「解空间维数 + 几何直观」秒判：三维空间中两张不同平面维数同为 $2$ 但不重合（秒排 C）；若一条直线包含于另一条直线则必然重合（秒确 B）；$A^T A x = 0 \\iff \\|Ax\\|^2 = 0$（秒确 A）。',
      standardMethod:
        '借助同解充要条件 $r(A) = r(B) = r\\begin{pmatrix}A\\\\B\\end{pmatrix}$ 与实向量内积非负定性逐项严谨推导证明。',
      examTrap:
        'A 项依赖「$A$ 为实矩阵」这一前提（复矩阵需改用共轭转置 $A^H A$）；C 项是高频文字偷换陷阱，一定要把「同解」与「基础解系所含向量个数相等」严格区分！',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-42',
    courseId: 'course-math2',
    nodeId: 'node-m2-11',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【演草纸步骤分演算】讨论含参非齐次线性方程组 $$\\begin{cases} a x_1 + x_2 + x_3 = 1 \\\\ x_1 + a x_2 + x_3 = a \\\\ x_1 + x_2 + a x_3 = a^2 \\end{cases}$$ 当 $a$ 取何值时无解、有唯一解、有无穷多解，并在有无穷多解时写出全部通解。',
    correctAnswer:
      '系数行列式 $|A| = (a + 2)(a - 1)^2$。① 当 $a \\ne 1$ 且 $a \\ne -2$ 时，$|A| \\ne 0$，方程组有唯一解。② 当 $a = -2$ 时，将三个方程左右两边分别相加得 $0 = 1 - 2 + 4 = 3$ 矛盾（$r(A)=2,\\; r(A,b)=3$），故无解。③ 当 $a = 1$ 时，三个方程均化为 $x_1 + x_2 + x_3 = 1$，此时 $r(A) = r(A, b) = 1 < 3$，有无穷多解；取自由未知量 $x_2, x_3$ 得特解 $\\eta^* = (1, 0, 0)^T$ 与齐次基础解系 $\\xi_1 = (-1, 1, 0)^T,\\; \\xi_2 = (-1, 0, 1)^T$，通解为 $x = (1, 0, 0)^T + k_1(-1, 1, 0)^T + k_2(-1, 0, 1)^T$（$k_1, k_2 \\in \\mathbb{R}$）。',
    rubricKeywords: ['(a+2)(a-1)^2', '唯一解', 'a=-2无解', 'a=1无穷多解', '(-1,1,0)', '(-1,0,1)', 'k1,k2∈R'],
    gradingRubric: [
      '正确计算 $|A| = (a + 2)(a - 1)^2$ 并准确指出 $a \\ne 1$ 且 $a \\ne -2$ 时有唯一解（30分）',
      '代入 $a = -2$ 经行变换（或三式相加）证明 $r(A) = 2 < 3 = r(A, b)$，得出无解（30分）',
      '代入 $a = 1$ 准确求得特解与两个线性无关的齐次基础解系，规范写出含任意常数 $k_1, k_2 \\in \\mathbb{R}$ 的通解（40分）',
    ],
    explanation:
      '方阵型含参线性方程组分类讨论的黄金流程是「先算 $|A|=0$ 锁定临界点，再逐一代入增广矩阵只做初等行变换判定秩」，比带参数盲目硬做行变换快两倍且绝不会漏除零讨论！',
    multiSolution: {
      fastTrick:
        '因系数阵为方阵，先一招算 $|A| = (a+2)(a-1)^2$ 瞬间锁定唯一解范围 $a\\ne 1, -2$；随后只需把 $a=1$ 和 $a=-2$ 两个具体数字分别代入原方程组口算即可，彻底回避含参分式行变换！',
      standardMethod:
        '对增广矩阵 $(A \\mid b)$ 全程仅作初等行变换化为行阶梯形：首步将后两行加至第一行，再消去左下角元素，按主元 $(a-1)$ 与 $(a+2)$ 是否为零分三类严谨讨论。',
      examTrap:
        '三大经典失分点：一是解方程组时错做了初等列变换导致未知数顺序错乱；二是写通解时漏写「$k_1, k_2$ 为任意实数」；三是特解与基础解系混淆（漏掉特解 $(1,0,0)^T$）。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },

  // ======================== Node 12: 特征值特征向量与二次型 (q-ars-m2-43 ~ q-ars-m2-45) ========================
  {
    id: 'q-ars-m2-43',
    courseId: 'course-math2',
    nodeId: 'node-m2-12',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '已知 $3$ 阶上三角矩阵 $A = \\begin{pmatrix} 1 & 2 & a \\\\ 0 & 2 & 1 \\\\ 0 & 0 & 1 \\end{pmatrix}$ 可相似对角化，则实数 $a$ 必须等于（ ）。',
    options: [
      'A. $0$',
      'B. $1$',
      'C. $2$',
      'D. $-2$',
    ],
    correctAnswer: 'C',
    explanation:
      '$A$ 为上三角阵，特征值即主对角线元素 $\\lambda_1 = \\lambda_2 = 1,\\; \\lambda_3 = 2$。单特征值 $\\lambda_3 = 2$ 必有 $1$ 个特征向量；$A$ 可相似对角化当且仅当二重特征值 $\\lambda = 1$ 恰对应 $2$ 个线性无关特征向量，即 $3 - r(E - A) = 2 \\iff r(E - A) = 1$。因 $E - A = \\begin{pmatrix} 0 & -2 & -a \\\\ 0 & -1 & -1 \\\\ 0 & 0 & 0 \\end{pmatrix}$，秩为 $1$ 当且仅当两非零行成比例，即 $\\frac{-2}{-1} = \\frac{-a}{-1} \\implies a = 2$。',
    multiSolution: {
      fastTrick:
        '直接看 $E - A$ 的前两行非零部分 $\\begin{pmatrix} -2 & -a \\\\ -1 & -1 \\end{pmatrix}$，要使秩降为 $1$ 只需该 $2\\times 2$ 子式行列式为零：$2 - a = 0 \\implies a = 2$，五秒出答案！',
      standardMethod:
        '先由 $|\\lambda E - A| = (\\lambda - 1)^2(\\lambda - 2) = 0$ 求全特征值，再对重特征值 $\\lambda = 1$ 作 $(E - A)$ 初等行变换，令 $r(E - A) = n - k = 3 - 2 = 1$ 解出 $a = 2$。',
      examTrap:
        '不要误以为「只要有重特征值就不能对角化」（错），也不要把 $r(E - A) = 1$ 错算成 $|E - A| = 0$（$|E - A|$ 对任意 $a$ 恒为 $0$，无法定出 $a$！）。',
    },
    difficulty: 4,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-44',
    courseId: 'course-math2',
    nodeId: 'node-m2-12',
    type: 'single',
    subjectKind: 'math2',
    prompt:
      '已知 $3$ 阶实对称矩阵 $A$ 的特征值为 $2,\\; -1,\\; 0$，则下列对角矩阵中与 $A$ 合同但不相似的是（ ）。',
    options: [
      'A. $\\operatorname{diag}(3,\\; -2,\\; 0)$',
      'B. $\\operatorname{diag}(2,\\; 0,\\; -1)$',
      'C. $\\operatorname{diag}(2,\\; 1,\\; 0)$',
      'D. $\\operatorname{diag}(3,\\; -2,\\; -1)$',
    ],
    correctAnswer: 'A',
    explanation:
      '实对称矩阵合同的充要条件是正负惯性指数 $(p, q)$ 相同；相似的充要条件是特征值完全相同。矩阵 $A$ 的惯性指数为 $(p, q) = (1, 1)$。A 项正负特征值个数亦为 $(1, 1)$ 故与 $A$ 合同，但特征值 $\\{3, -2, 0\\} \\ne \\{2, -1, 0\\}$ 故不相似；B 项既合同又相似；C 项为 $(2, 0)$、D 项为 $(1, 2)$，均不合同。',
    multiSolution: {
      fastTrick:
        '实对称阵关系口诀：「相似看特征值全等，合同看正负零个数相同（相似必合同，合同未必相似）」。直接数各选项正负零个数：A 为 $(1,1,1)$ 且数值不同，一眼秒选 A！',
      standardMethod:
        '分别写出各选项的特征值多重集与正负惯性指数 $(p, q)$：逐一比对与 $A$（特征值 $\\{2,-1,0\\}$，惯性指数 $(1,1)$）的相似充要条件及合同充要条件。',
      examTrap:
        '高频概念错区：一是把 B 项调换顺序的 $\\operatorname{diag}(2, 0, -1)$ 误当成不相似（置换矩阵相似）；二是误以为合同只需要矩阵的秩相等而错选 C（秩均为 $2$ 但惯性指数不同）。',
    },
    difficulty: 3,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
  {
    id: 'q-ars-m2-45',
    courseId: 'course-math2',
    nodeId: 'node-m2-12',
    type: 'short_answer',
    subjectKind: 'math2',
    prompt:
      '【线代压轴母题 · 正交化二次型】已知 $3$ 元实二次型 $$f(x_1, x_2, x_3) = 2x_1^2 + 2x_2^2 + 2x_3^2 + 2x_1 x_2 + 2x_1 x_3 + 2x_2 x_3$$ 求正交变换 $x = Qy$，将 $f$ 化为标准形，并写出正交矩阵 $Q$ 及标准形。',
    correctAnswer:
      '① 二次型矩阵 $A = \\begin{pmatrix} 2 & 1 & 1 \\\\ 1 & 2 & 1 \\\\ 1 & 1 & 2 \\end{pmatrix}$。② 注意 $A = E + \\alpha\\alpha^T$（$\\alpha=(1,1,1)^T$），直接求得特征值 $\\lambda_1 = 4,\\; \\lambda_2 = \\lambda_3 = 1$（验证迹 $2+2+2=4+1+1=6$）。③ 对 $\\lambda_1 = 4$：解 $(4E - A)x = 0$ 得特征向量 $\\xi_1 = (1, 1, 1)^T$，单位化为 $q_1 = \\frac{1}{\\sqrt{3}}(1, 1, 1)^T$。④ 对重特征值 $\\lambda_2 = \\lambda_3 = 1$：解 $(E - A)x = 0$ 即 $x_1 + x_2 + x_3 = 0$，直接取两正交基础解 $\\xi_2 = (1, -1, 0)^T$ 与 $\\xi_3 = (1, 1, -2)^T$（验算内积 $(\\xi_2, \\xi_3) = 0$），单位化得 $q_2 = \\frac{1}{\\sqrt{2}}(1, -1, 0)^T,\\; q_3 = \\frac{1}{\\sqrt{6}}(1, 1, -2)^T$。⑤ 拼成正交矩阵 $Q = \\begin{pmatrix} \\frac{1}{\\sqrt{3}} & \\frac{1}{\\sqrt{2}} & \\frac{1}{\\sqrt{6}} \\\\ \\frac{1}{\\sqrt{3}} & -\\frac{1}{\\sqrt{2}} & \\frac{1}{\\sqrt{6}} \\\\ \\frac{1}{\\sqrt{3}} & 0 & -\\frac{2}{\\sqrt{6}} \\end{pmatrix}$，经正交变换 $x = Qy$ 化为标准形 $f = 4y_1^2 + y_2^2 + y_3^2$。',
    rubricKeywords: ['实对称矩阵A', 'λ=4,1,1', 'x1+x2+x3=0', '正交化', '单位化', 'Q', '4y1^2+y2^2+y3^2'],
    gradingRubric: [
      '正确写出二次型实对称矩阵 $A$（交叉项系数除以 $2$）并求得全部特征值 $\\lambda_1 = 4,\\; \\lambda_2 = \\lambda_3 = 1$（30分）',
      '准确求得三个特征向量并对二重特征值 $\\lambda = 1$ 对应向量确保互相正交（35分）',
      '全部单位化拼出正交阵 $Q$ 并与标准形 $f = 4y_1^2 + y_2^2 + y_3^2$ 的特征值列序严格对应（35分）',
    ],
    explanation:
      '实对称矩阵正交变换化二次型是考研数学二线代大题的终极王牌题型，务必做到「特征值用迹复核、重特征值向量必正交化、$Q$ 列序与标准形系数一一对应」。',
    multiSolution: {
      fastTrick:
        '「双加速技巧」：① 把 $A$ 拆为 $E + \\alpha\\alpha^T$，两秒口算特征值 $4, 1, 1$（无需展开三次多项式）；② 在重特征值方程 $x_1+x_2+x_3=0$ 中先取 $(1,-1,0)^T$，再令第 $2$ 个向量既满足和为 $0$ 又与 $(1,-1,0)^T$ 正交，直接配出 $(1,1,-2)^T$，免去繁琐的施密特正交化计算！',
      standardMethod:
        '严格走标准六步：写矩阵 $A$ → 算 $|\\lambda E-A| = (\\lambda-4)(\\lambda-1)^2 = 0$ → 解得 $\\alpha_2=(-1,1,0)^T,\\; \\alpha_3=(-1,0,1)^T$ → 套施密特公式 $\\beta_3 = \\alpha_3 - \\frac{(\\alpha_3,\\alpha_2)}{(\\alpha_2,\\alpha_2)}\\alpha_2 = (-\\frac{1}{2}, -\\frac{1}{2}, 1)^T$ → 全部单位化拼 $Q$ 写标准形。',
      examTrap:
        '三大必避考场雷区：① 写实对称阵 $A$ 时忘了把交叉项 $2x_i x_j$ 除以 $2$；② 重特征值 $\\lambda=1$ 下取了 $(-1,1,0)^T$ 与 $(-1,0,1)^T$ 却忘做施密特正交化，导致 $Q$ 不是正交矩阵；③ 正交矩阵 $Q$ 的列顺序与标准形系数 $\\lambda_1, \\lambda_2, \\lambda_3$ 顺序错位！',
    },
    difficulty: 5,
    source: 'seed',
    sourceTag: SOURCE_TAG,
    yearTag: '数二母题',
  },
];
