import type {
  AiConfig,
  Course,
  DailyStat,
  DistractionLog,
  ExamReport,
  FocusSessionState,
  KnowledgeNode,
  MistakeItem,
  Question,
  QuestionPassage,
  StudentProfile,
  StudyAppState,
  StudyTask,
  SupervisionConfig,
} from '../types';

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function offsetDateKey(daysOffset: number, base: Date = new Date()): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + daysOffset);
  return formatLocalDate(d);
}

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

export function createDefaultSupervisionConfig(): SupervisionConfig {
  return {
    level: 'exam_lock', // 默认 Lv.3 随堂考解锁（28 考研高强度防摸鱼）
    passThreshold: 80,
    dailyBudgetMinutes: 240, // 每日默认 4 小时高专注考研核心时段
    distractionGraceSeconds: 30, // 30 秒极严宽限
    strictLockDuringFocus: true, // 专注期/锁屏期防自我放水锁
    autoLaunchOnStartup: false, // Win11 开机自启（默认关闭，用户可一键开启）
    enableHostsBlock: false, // 专注期 Hosts 域名屏蔽（可选）
    dailyAutoQuizTime: '21:00',
    enableDailyAutoQuiz: true,
    emergencyCooldownSeconds: 30, // 破戒应急逃生 30 秒冷静倒计时
    whitelistApps: [
      'QingHe StudyOS',
      'Electron',
      'Code',
      'Visual Studio Code',
      'Obsidian',
      'Notion',
      'WPS Office',
      'Microsoft Word',
      'Microsoft PowerPoint',
      'OneNote',
      'Zotero',
      'CAJViewer',
      'SumatraPDF',
      'Acrobat',
      'Anki',
      'Terminal',
      'Windows Terminal',
    ],
    blacklistApps: [
      'Steam',
      'WeGame',
      'LeagueClient',
      'Valorant',
      'YuanShen',
      'Bilibili',
      'Douyin',
      'Weibo',
      'Xiaohongshu',
      'Zhihu',
      'Tieba',
      'Huya',
      'Douyu',
      'WeChatChannels',
      '哔哩哔哩',
      '抖音',
      '英雄联盟',
      '原神',
    ],
    blacklistDomains: [
      'bilibili.com',
      'douyin.com',
      'weibo.com',
      'xiaohongshu.com',
      'zhihu.com',
      'tieba.baidu.com',
      'huya.com',
      'douyu.com',
      'youtube.com',
      'twitch.tv',
    ],
    weeklyExamDay: 0, // 周日
    monthlyExamDay: 28,
    enableAutoMinimize: true,
    enableSoundAlerts: true,
    pomodoroMinutes: 45,
    breakMinutes: 10,
  };
}

export function createDefaultAiConfig(): AiConfig {
  return {
    provider: 'builtin',
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    openaiBaseUrl: 'https://api.openai.com/v1',
    openaiApiKey: '',
    openaiModel: 'gpt-4o-mini',
    geminiCliCommand: 'gemini',
    enableMultimodalGrading: true,
    fallbackToBuiltin: true,
  };
}

export function createInitialFocusState(): FocusSessionState {
  return {
    isActive: false,
    isPaused: false,
    taskId: null,
    courseId: null,
    nodeId: null,
    taskTitle: '待选择今日 28 考研任务',
    targetMinutes: 45,
    elapsedSeconds: 0,
    startedAt: null,
    distractionStreakSeconds: 0,
    isDistracted: false,
    lastActiveWindow: {
      appName: 'QingHe StudyOS',
      windowTitle: '青禾学律 · 28 考研（南京大学生物学）督学工作台',
      timestamp: Date.now(),
      classification: 'whitelist',
      matchedRule: 'QingHe StudyOS',
    },
    examLockActive: false,
    examLockReason: null,
    examLockAppName: null,
    examLockWindowTitle: null,
    examLockTriggeredAt: null,
    examLockQuestionCount: 3,
    emergencyEscapeUnlockedAt: null,
  };
}

const ENG1_READING_PASSAGE_A: QuestionPassage = {
  title: 'Reforming Incentives in Academic Peer Review',
  source: '考研英语一 · 学术议论文精读模拟（仿 2024 Text 3）',
  paragraphs: [
    'For nearly half a century, competitive journal publishing has operated as the primary currency of academic advancement in the life sciences. Grant panels and tenure committees routinely treat the prestige of a venue as a convenient proxy for the rigor of the underlying bench work, encouraging laboratories to chase dramatic breakthroughs on ever-tighter schedules.',
    'Yet rewarding speed and novelty over methodological rigor has quietly eroded the self-correcting mechanism that science prides itself on. When null findings and careful validation experiments are routinely desk-rejected as insufficiently exciting, researchers have little professional incentive to verify whether eye-catching claims actually hold up across independent samples.',
    'Rather than abandoning peer review altogether, funding bodies should treat thorough replication audits as publishable scholarship in their own right. Several biomedical consortia have already begun tying multi-year grants to pre-registered protocols and transparent data deposits—proving that institutional incentives, once redesigned, can steer ambition back toward reliability.',
  ],
  highlightSentence:
    'Yet rewarding speed and novelty over methodological rigor has quietly eroded the self-correcting mechanism that science prides itself on.',
};

const ENG1_READING_PASSAGE_B: QuestionPassage = {
  ...ENG1_READING_PASSAGE_A,
  highlightSentence:
    'Rather than abandoning peer review altogether, funding bodies should treat thorough replication audits as publishable scholarship in their own right.',
};

export function createSeedData(now: Date = new Date()): StudyAppState {
  const today = offsetDateKey(0, now);
  const yesterday = offsetDateKey(-1, now);
  const tomorrow = offsetDateKey(1, now);
  const dayPlus2 = offsetDateKey(2, now);

  const studentProfile: StudentProfile = {
    name: '林青禾',
    school: '西南大学',
    major: '农学与生物科学方向',
    grade: '本科大三',
    motto: '目标南京大学生物学，数二英一筑根基；学必有测，测必闭环。',
    streakDays: 3,
    disciplineScore: 95,
    targetUniversity: '南京大学',
    targetMajor: '生物学',
    examTargetDate: '2027-12-18',
    examCohort: '28 考研',
    studyStage: 'foundation',
  };

  const courses: Course[] = [
    {
      id: 'course-math2',
      name: '考研数学二（高数 78% + 线代 22%）',
      shortName: '考研数学二',
      category: 'kaoyan_math',
      instructor: '基础夯实 · 28 考研主战场',
      semester: '2026.12 - 2027.12 · 28 考研全程',
      color: '#1B7F5C',
      description:
        '满分 150 分（高等数学约 78%、线性代数约 22%），决定能否稳过南大生物学复试线的最核心拉分项。基础阶段狠抓极限、微积分、常微分方程计算准确率与线代主线框架。',
      examDate: '2027-12-18',
      targetMastery: 88,
      weight: 1.5,
      dailyMinutes: 120,
      createdAt: offsetIso(-14, 0, now),
    },
    {
      id: 'course-eng1',
      name: '考研英语一（词汇·长难句·阅读·写作）',
      shortName: '考研英语一',
      category: 'kaoyan_english',
      instructor: '真题精研 · 28 考研主战场',
      semester: '2026.12 - 2027.12 · 28 考研全程',
      color: '#2B6E8C',
      description:
        '对标南京大学生物学英语一高分要求（目标 75+）。基础阶段每日雷打不动推进核心词群/熟词僻义与长难句语法主干拆解，结合外刊与历年真题精读建立稳定语感。',
      examDate: '2027-12-18',
      targetMastery: 86,
      weight: 1.4,
      dailyMinutes: 90,
      createdAt: offsetIso(-14, 0, now),
    },
    {
      id: 'course-nju-bio',
      name: '南京大学生物学专业课（生化与分子/细胞 · 精编占位）',
      shortName: '南大生物学专业课',
      category: 'kaoyan_major',
      instructor: '南大生科院定向 · 支持自定义导入',
      semester: '2027 强化阶段全面提权',
      color: '#4F6D56',
      description:
        '围绕南京大学生物学核心模块（生物化学酶动力学与糖代谢、分子生物学中心法则与基因调控）构建精编框架。基础阶段保持轻量通读，暑期强化可随时导入目标考纲。',
      examDate: '2027-12-19',
      targetMastery: 85,
      weight: 0.75,
      dailyMinutes: 30,
      createdAt: offsetIso(-10, 0, now),
    },
    {
      id: 'course-politics',
      name: '考研政治（马原/史纲/思修 · 后期占位）',
      shortName: '考研政治',
      category: 'kaoyan_politics',
      instructor: '后期强化占位 · 暑期后发力',
      semester: '2027 暑期强化 ~ 冲刺',
      color: '#7A5C38',
      description:
        '28 考研政治（马原、毛中特、新思想、史纲、思修与时政）。当前基础阶段刻意保持低权重，不抢占数学二与英语一黄金时间；切换至强化/冲刺阶段将自动拉升排期占比。',
      examDate: '2027-12-18',
      targetMastery: 78,
      weight: 0.35,
      dailyMinutes: 15,
      createdAt: offsetIso(-10, 0, now),
    },
  ];

  const nodes: KnowledgeNode[] = [
    // ======================== 考研数学二 (6 Nodes) ========================
    {
      id: 'node-m2-1',
      courseId: 'course-math2',
      chapter: '高等数学 · 第1章',
      title: '函数极限、等价无穷小与泰勒展开',
      summary:
        '掌握 7 种未定式（特别是 $0/0$ 与 $1^\\infty$ 型）求法，区分乘除因子等价替换与加减项泰勒展开至上下同阶原则。',
      keyPoints: [
        '加减项中严禁盲目使用等价无穷小替换，必须用泰勒展开至分子分母同阶且系数不为零',
        '$1^\\infty$ 型未定式标准套路：$\\lim u(x)^{v(x)} = e^{\\lim v(x)[u(x)-1]}$，先提底数减一再展开',
        '洛必达法则使用前必验三条件：$0/0$ 或 $\\infty/\\infty$ 型、去心邻域可导、导数比值极限存在（或为 $\\infty$）',
      ],
      formulasOrTerms: [
        '$\\sin x = x - \\frac{x^3}{6} + o(x^3)$',
        '$\\tan x = x + \\frac{x^3}{3} + o(x^3)$',
        '$\\ln(1+x) = x - \\frac{x^2}{2} + \\frac{x^3}{3} + o(x^3)$',
        '$e^x = 1 + x + \\frac{x^2}{2!} + \\frac{x^3}{3!} + o(x^3)$',
      ],
      notes:
        '数二极限核心铁律：乘除看等价，加减用泰勒！记忆三组高频三阶差：$$\\tan x - \\sin x \\sim \\frac{1}{2}x^3,\\quad x - \\sin x \\sim \\frac{1}{6}x^3,\\quad \\tan x - x \\sim \\frac{1}{3}x^3$$ 遇到 $1^\\infty$ 立即转化为 $e^{\\lim v(u-1)}$ 再化简，极少出错。',
      mastery: 66,
      difficulty: 4,
      estimatedMinutes: 45,
      tags: ['高数核心', '泰勒展开', '必考计算'],
      fsrs: {
        stability: 1.8,
        difficultyScore: 6.4,
        nextReviewAt: offsetIso(0, -2, now),
        lastReviewedAt: offsetIso(-2, 0, now),
        reps: 2,
        lapses: 1,
        state: 'review',
      },
    },
    {
      id: 'node-m2-2',
      courseId: 'course-math2',
      chapter: '高等数学 · 第2-3章',
      title: '一元微分、导数应用与微分中值定理',
      summary:
        '打通隐函数/参数方程求导、极值与拐点判别（含不可导点），重点攻克罗尔与拉格朗日中值定理辅助函数构造。',
      keyPoints: [
        '构造罗尔定理辅助函数：见到 $f\'(x)+kf(x)$ 立即联想到 $(e^{kx}f(x))\' = e^{kx}(f\'(x)+kf(x))$',
        '闭区间连续函数求最值必须同时比较：驻点、不可导点与区间端点函数值',
        '二阶导数 $f\'\'(x_0)=0$ 只是拐点候选条件，必须验证左右邻域 $f\'\'(x)$ 变号',
      ],
      formulasOrTerms: [
        '$f\'(\\xi)=\\frac{f(b)-f(a)}{b-a}$',
        '$\\frac{f(b)-f(a)}{g(b)-g(a)}=\\frac{f\'(\\xi)}{g\'(\\xi)}$',
        '$(e^{kx}f(x))\'=e^{kx}(f\'(x)+kf(x))$',
      ],
      notes:
        '微分中值定理证明题先看结论含几个中值点：单中值优先分离变量后积分还原辅助函数，或利用泰勒中值定理 $$f(x)=f(x_0)+f\'(x_0)(x-x_0)+\\frac{f\'\'(\\xi)}{2!}(x-x_0)^2$$ 建立二阶导数与函数值的桥梁。',
      mastery: 72,
      difficulty: 4,
      estimatedMinutes: 45,
      tags: ['中值定理', '极值拐点', '证明高频'],
      fsrs: {
        stability: 3.0,
        difficultyScore: 6.1,
        nextReviewAt: offsetIso(1, 0, now),
        lastReviewedAt: offsetIso(-2, 0, now),
        reps: 3,
        lapses: 0,
        state: 'review',
      },
    },
    {
      id: 'node-m2-3',
      courseId: 'course-math2',
      chapter: '高等数学 · 第4-5章',
      title: '不定积分、定积分换元与华里士公式',
      summary:
        '熟练运用凑微分、分部积分（反对幂指三）、三角换元、区间再现公式与点火（Wallis）公式快速拿下数二积分大题。',
      keyPoints: [
        '分部积分 $\\int u\\,dv = uv - \\int v\\,du$ 中，$u$ 的选取遵循“反、对、幂、指、三”口诀',
        '定积分点火公式（Wallis）：$\\int_0^{\\pi/2}\\sin^n x\\,dx = \\int_0^{\\pi/2}\\cos^n x\\,dx$，偶数乘 $\\frac{\\pi}{2}$，奇数乘 $1$',
        '变限积分求导：$\\frac{d}{dx}\\int_{\\varphi(x)}^{\\psi(x)} f(t)\\,dt = f(\\psi(x))\\psi\'(x) - f(\\varphi(x))\\varphi\'(x)$，注意被积函数不可直接含 $x$',
      ],
      formulasOrTerms: [
        '$\\int u\\,dv = uv - \\int v\\,du$',
        '$\\int_0^{\\frac{\\pi}{2}}\\sin^4 x\\,dx = \\frac{3\\pi}{16}$',
        '$\\int_a^b f(x)\\,dx = \\int_a^b f(a+b-x)\\,dx$',
      ],
      notes:
        '不定积分完成后养成顺手求导验算的肌肉记忆！遇到形如 $\\int x e^{ax}\\,dx$ 或 $\\int x^n \\ln x\\,dx$ 直接分部积分；对称区间 $[-a,a]$ 优先用奇偶性化简；$[0,\\pi]$ 上 $\\int_0^\\pi x f(\\sin x)\\,dx = \\frac{\\pi}{2}\\int_0^\\pi f(\\sin x)\\,dx$。',
      mastery: 62,
      difficulty: 4,
      estimatedMinutes: 45,
      tags: ['积分技巧', 'Wallis公式', '计算基本功'],
      fsrs: {
        stability: 1.5,
        difficultyScore: 6.7,
        nextReviewAt: offsetIso(0, -1, now),
        lastReviewedAt: offsetIso(-3, 0, now),
        reps: 2,
        lapses: 1,
        state: 'relearning',
      },
    },
    {
      id: 'node-m2-4',
      courseId: 'course-math2',
      chapter: '高等数学 · 第6章',
      title: '一阶与二阶常微分方程求解',
      summary:
        '精准识别方程类型：一阶线性通解公式、可降阶方程及二阶常系数非齐次特解待定系数法（切忌漏判特征根重数 $k$）。',
      keyPoints: [
        '一阶线性方程 $y\' + P(x)y = Q(x)$ 通解公式或凑导数因子 $\\mu(x)=e^{\\int P(x)\\,dx}$ 必须做到零符号失误',
        '二阶常系数非齐次特解 $y^* = x^k Q_m(x) e^{\\lambda x}$ 中，$k$ 取决于 $\\lambda$ 是特征方程的单根（$k=1$）、重根（$k=2$）还是非根（$k=0$）',
        '初值问题定常数 $C$ 必须在通解求出后立即代入，避免带错号',
      ],
      formulasOrTerms: [
        '$y = e^{-\\int P(x)\\,dx}(\\int Q(x)e^{\\int P(x)\\,dx}\\,dx + C)$',
        '$r^2 + pr + q = 0$',
        '$y^* = x^k Q_m(x) e^{\\lambda x}$',
      ],
      notes:
        '高频丢分警告：遇到 $y\'\' - 4y\' + 4y = e^{2x}$ 时，先解特征方程 $(r-2)^2=0$ 得二重根 $r_1=r_2=2$，因此 $\\lambda=2$ 对应 $k=2$，特解必须设为 $$y^* = A x^2 e^{2x}$$ 若设成 $Ae^{2x}$ 或 $Axe^{2x}$ 代入后左侧恒消为零！',
      mastery: 58,
      difficulty: 3,
      estimatedMinutes: 35,
      tags: ['微分方程', '特解重数', '高频易错'],
      fsrs: {
        stability: 1.4,
        difficultyScore: 6.5,
        nextReviewAt: offsetIso(0, -4, now),
        lastReviewedAt: offsetIso(-4, 0, now),
        reps: 2,
        lapses: 1,
        state: 'review',
      },
    },
    {
      id: 'node-m2-5',
      courseId: 'course-math2',
      chapter: '高等数学 · 第7-8章',
      title: '多元函数微分与二重积分计算',
      summary:
        '数二压轴计算重镇：复合/隐函数偏导链式法则、无条件与条件极值，以及二重积分对称性化简、极坐标转换与交换积分次序。',
      keyPoints: [
        '二重积分先看区域对称性与被积函数奇偶性，能消项立刻消项以大幅降低计算量',
        '直角坐标转极坐标切记乘雅可比因子 $r$：$dx\\,dy = r\\,dr\\,d\\theta$',
        '积分区域由圆、扇形或含 $x^2+y^2$ 表达式构成时优先极坐标；被积函数如 $e^{y^2}$ 不可积时立即交换积分次序',
      ],
      formulasOrTerms: [
        '$dz = \\frac{\\partial z}{\\partial x}\\,dx + \\frac{\\partial z}{\\partial y}\\,dy$',
        '$\\iint_D f(x,y)\\,dx\\,dy = \\iint_{D\'} f(r\\cos\\theta, r\\sin\\theta)\\,r\\,dr\\,d\\theta$',
        '$L(x,y,\\lambda) = f(x,y) + \\lambda\\varphi(x,y)$',
      ],
      notes:
        '二重积分四步标准化流程：1）画草图定区域 $D$；2）查对称性与轮换对称性；3）选直角坐标（$X$ 型/$Y$ 型）或极坐标（别忘乘 $r$！）；4）写明上下限并逐层检验。',
      mastery: 64,
      difficulty: 4,
      estimatedMinutes: 45,
      tags: ['二重积分', '极坐标', '数二必考大题'],
      fsrs: {
        stability: 2.2,
        difficultyScore: 6.3,
        nextReviewAt: offsetIso(1, 0, now),
        lastReviewedAt: offsetIso(-2, 0, now),
        reps: 2,
        lapses: 0,
        state: 'review',
      },
    },
    {
      id: 'node-m2-6',
      courseId: 'course-math2',
      chapter: '线性代数 · 核心主线',
      title: '矩阵的秩、特征值与实对称二次型',
      summary:
        '贯穿数二 22% 线代分值的黄金主线：矩阵秩不等式、线性方程组解的结构、相似对角化与正交变换化二次型为标准形。',
      keyPoints: [
        '核心性质：$\\sum_{i=1}^n \\lambda_i = \\operatorname{tr}(A)$，$\\prod_{i=1}^n \\lambda_i = |A|$；$A$ 可逆当且仅当 $0$ 不是特征值',
        '实对称矩阵必可正交对角化 $Q^T A Q = \\Lambda$，且不同特征值对应的特征向量必定两两正交',
        '二次型 $x^T A x$ 正定的充要条件：所有特征值全大于 $0$ $\\iff$ 各阶顺序主子式全大于 $0$ $\\iff$ 正惯性指数 $p=n$',
      ],
      formulasOrTerms: [
        '$r(A)+r(B)-n \\le r(AB) \\le \\min(r(A),r(B))$',
        '$Q^T A Q = \\Lambda$',
        '$\\sum \\lambda_i = \\operatorname{tr}(A),\\quad \\prod \\lambda_i = |A|$',
      ],
      notes:
        '线代知识点极度网状化：记住“满秩 $\\iff$ 行列式非零 $\\iff$ 列向量线性无关 $\\iff$ 仅零解 $\\iff$ 特征值全非零”等价链，遇到二次型大题牢记正交化（施密特）+ 单位化两步走。',
      mastery: 68,
      difficulty: 4,
      estimatedMinutes: 40,
      tags: ['线性代数', '特征值', '正交对角化'],
      fsrs: {
        stability: 2.5,
        difficultyScore: 5.9,
        nextReviewAt: offsetIso(2, 0, now),
        lastReviewedAt: offsetIso(-1, 0, now),
        reps: 3,
        lapses: 0,
        state: 'review',
      },
    },

    // ======================== 考研英语一 (5 Nodes) ========================
    {
      id: 'node-e1-1',
      courseId: 'course-eng1',
      chapter: '词汇基础 · 第1模块',
      title: '高频核心词群与熟词僻义',
      summary:
        '突破考研英语一 5500 考纲词中的核心真题词群，重点扫除“认识单词却译错语境义”的熟词僻义陷阱。',
      keyPoints: [
        '熟词僻义高频清单：entertain（心存/抱有）、address（处理/解决）、compromise（损害/危及）、school（学派）、subject（使遭受/研究对象）',
        '形近词辨析：adapt vs adopt、affect vs effect、compliment vs complement、conscientious vs conscious',
        '词根词缀联想记忆：结合真题原句语境复盘，避免脱离句子的孤立死背',
      ],
      formulasOrTerms: [
        'entertain doubts (心存疑虑)',
        'compromise integrity (损害完整性)',
        'address the issue (解决问题)',
        'proxy (替代指标/代理人)',
      ],
      notes:
        '英语一阅读和翻译最爱在“最眼熟的简单词”上埋雷。每天复盘 5 组熟词僻义并造一句短句，记忆保持率比纯刷词表高 2 倍。',
      mastery: 74,
      difficulty: 3,
      estimatedMinutes: 35,
      tags: ['熟词僻义', '核心词汇', '每日必刷'],
      fsrs: {
        stability: 2.0,
        difficultyScore: 5.2,
        nextReviewAt: offsetIso(0, -1, now),
        lastReviewedAt: offsetIso(-2, 0, now),
        reps: 4,
        lapses: 0,
        state: 'review',
      },
    },
    {
      id: 'node-e1-2',
      courseId: 'course-eng1',
      chapter: '句法核心 · 第2模块',
      title: '长难句语法主干与从句嵌套拆解',
      summary:
        '建立“去修饰、找谓语、定主干、理从句”的四步拆解反射，攻克英语一 40+ 词复合长难句。',
      keyPoints: [
        '先找主句核心谓语动词与并列框架（如 not ... but ...、rather than、far from ...）',
        '括出所有插入语（破折号/双逗号）、介词短语、非谓语动词（doing/done/to do）与定语/状语从句',
        '特殊结构速认：形式主语 It is ... that ...、主语从句 What makes ... is ...、部分倒装 Only when / Not only',
      ],
      formulasOrTerms: [
        'What ... is not A, but B',
        'Far from + doing ...',
        '破折号插入语剥离法',
        '非谓语伴随/方式状语',
      ],
      notes:
        '遇到超过 3 行的英语句子切忌从左到右逐词硬翻：先用括号把双破折号和 which/that 非限制性从句暂时屏蔽，主干立刻浮出水面。',
      mastery: 63,
      difficulty: 4,
      estimatedMinutes: 35,
      tags: ['长难句', '主干拆解', '阅读地基'],
      fsrs: {
        stability: 1.6,
        difficultyScore: 6.3,
        nextReviewAt: offsetIso(0, -3, now),
        lastReviewedAt: offsetIso(-3, 0, now),
        reps: 2,
        lapses: 1,
        state: 'relearning',
      },
    },
    {
      id: 'node-e1-3',
      courseId: 'course-eng1',
      chapter: '阅读精读 · 第3模块',
      title: '阅读理解（Part A）细节定位与态度推理',
      summary:
        '精准拿捏英语一 40 分阅读半壁江山：题文同序定位、转折处抓作者真实立场，识破“偷换概念/过度绝对/张冠李戴”干扰项。',
      keyPoints: [
        '转折词（Yet / However / But / Crucially）之后往往直指段落核心与考点所在',
        '正确选项通常表现为原文信息的同义替换或上位概括，照搬原文孤立词拼凑的多为干扰项',
        '态度题重点辨识高频褒贬/客观词汇：pragmatic, cautious, skeptical, critical, ambivalent（排除 indifferent / biased 等常年陪跑词）',
      ],
      formulasOrTerms: [
        '题文同序定位',
        '转折后即主旨',
        '同义改写原则',
        '绝对化词避坑 (only/completely)',
      ],
      notes:
        '精读真题四遍法：1）限时 15-18 分钟做完一篇；2）不对答案重读生词与长难句；3）核对答案并逐项标注干扰项类型；4）提炼可复用的高级句式进写作素材库。',
      mastery: 76,
      difficulty: 4,
      estimatedMinutes: 40,
      tags: ['英语一阅读', '同义替换', '作者态度'],
      fsrs: {
        stability: 3.1,
        difficultyScore: 5.8,
        nextReviewAt: offsetIso(1, 0, now),
        lastReviewedAt: offsetIso(-2, 0, now),
        reps: 3,
        lapses: 0,
        state: 'review',
      },
    },
    {
      id: 'node-e1-4',
      courseId: 'course-eng1',
      chapter: '翻译专项 · 第4模块',
      title: '英译汉（Part C）语序重组与采分点精析',
      summary:
        '面向英语一 10 分硬骨头翻译：按意群拆分定语从句与同位语从句，自然转化英语被动语态与抽象名词，稳拿每个 0.5 分采分点。',
      keyPoints: [
        '前置短定语、后置拆分长定语从句（“这/他们……”独立成句），彻底消除“翻译腔”',
        '被动语态常用无主句、“受到/遭到/被人们”或主宾倒置转化为主动汉语',
        '词义精准落地：根据上下文选择具体动词而非生硬直译抽象名词（如 translate into → 转化为）',
      ],
      formulasOrTerms: [
        '同位语从句拆分',
        '定语从句顺译法',
        '被动转主动',
        '采分点意群切分',
      ],
      notes:
        '英语一翻译按意群给分（每句 2 分拆为 3~4 个 0.5 分点）。宁可把长定语拆成两句地道中文，也不要堆砌一连串“……的……的……”。',
      mastery: 67,
      difficulty: 4,
      estimatedMinutes: 30,
      tags: ['英译汉', '采分点', '语序重组'],
      fsrs: {
        stability: 2.3,
        difficultyScore: 6.2,
        nextReviewAt: offsetIso(2, 0, now),
        lastReviewedAt: offsetIso(-2, 0, now),
        reps: 2,
        lapses: 0,
        state: 'review',
      },
    },
    {
      id: 'node-e1-5',
      courseId: 'course-eng1',
      chapter: '写作输出 · 第5模块',
      title: '大小作文五档评分框架与高级句式替换',
      summary:
        '建立英语一应用文（10 分）与图画/图表大作文（20 分）五档高分标准，打造无模板痕的高级表达与严谨逻辑衔接。',
      keyPoints: [
        '大作文三段黄金比例：第一段精准描图点题（20%）、第二段多维度分析成因/意义（55%）、第三段提出务实倡议（25%）',
        '冲击第五档（17~20 分）的关键：立意准确无偏题 + 丰富句法（非限制性定语从句、强调句、倒装、分词作状语）+ 地道词汇搭配',
        '基础阶段每周积累 3~5 组主题高频表达（自律成长、科研严谨、文化传承、生态保护）并手写仿写 2 句',
      ],
      formulasOrTerms: [
        '第五档评分标准 (17-20分)',
        'It is ... that ... 强调句',
        'Not only does ... 倒装',
        'instant gratification vs incremental progress',
      ],
      notes:
        '切忌考前硬背烂大街的万能模板！从现在起结合阅读外刊积累真实学术表达，每次随堂写作测试请 Gemini 按五档标准估分并润色。',
      mastery: 70,
      difficulty: 3,
      estimatedMinutes: 35,
      tags: ['英语一写作', '五档评分', '句式升级'],
      fsrs: {
        stability: 2.8,
        difficultyScore: 5.4,
        nextReviewAt: offsetIso(2, 0, now),
        lastReviewedAt: offsetIso(-1, 0, now),
        reps: 2,
        lapses: 0,
        state: 'review',
      },
    },

    // ======================== 南大生物学专业课 (3 Nodes) ========================
    {
      id: 'node-bio-1',
      courseId: 'course-nju-bio',
      chapter: '生物化学 · 第1模块',
      title: '蛋白质结构层次与酶动力学（Michaelis-Menten）',
      summary:
        '南大生化历年高频基石：蛋白质四级结构与折叠稳态，米氏方程推导、$K_m$ 含义及三种可逆抑制动力学辨析。',
      keyPoints: [
        '米氏方程 $v = \\frac{V_{\\max}[S]}{K_m + [S]}$ 中，$K_m$ 等于反应速度达到 $\\frac{1}{2}V_{\\max}$ 时的底物浓度，近似反映酶与底物的亲和力（$K_m$ 越小亲和力越高）',
        '竞争性抑制：表观 $K_m$ 增大、$V_{\\max}$ 不变，双倒数图（Lineweaver-Burk）相交于纵轴（$1/v$ 轴）',
        '非竞争性抑制：表观 $V_{\\max}$ 降低、$K_m$ 不变，双倒数图相交于横轴（$-1/K_m$）',
      ],
      formulasOrTerms: [
        '$v = \\frac{V_{\\max}[S]}{K_m + [S]}$',
        '$\\frac{1}{v} = \\frac{K_m}{V_{\\max}}\\frac{1}{[S]} + \\frac{1}{V_{\\max}}$',
        '竞争性 vs 非竞争性抑制',
      ],
      notes:
        '记忆口诀：“竞争争底物，加底物可挽回 $V_{\\max}$ 故 $V_{\\max}$ 不变、$K_m$ 变大（纵轴交）；非竞争拆台子，$V_{\\max}$ 变小、$K_m$ 不变（横轴交）；反竞争两条线平行（$K_m, V_{\\max}$ 同比例减小）”。',
      mastery: 71,
      difficulty: 4,
      estimatedMinutes: 30,
      tags: ['南大生化', '米氏方程', '酶抑制剂'],
      fsrs: {
        stability: 2.1,
        difficultyScore: 5.8,
        nextReviewAt: offsetIso(0, -1, now),
        lastReviewedAt: offsetIso(-3, 0, now),
        reps: 2,
        lapses: 1,
        state: 'review',
      },
    },
    {
      id: 'node-bio-2',
      courseId: 'course-nju-bio',
      chapter: '物质代谢 · 第2模块',
      title: '糖酵解与三羧酸循环（TCA）代谢调控',
      summary:
        '掌握糖酵解 3 个不可逆限速步骤与 TCA 循环 3 个关键调控酶，精准核算能量（ATP/NADH/FADH2）与别构调节信号。',
      keyPoints: [
        '糖酵解三大限速酶：己糖激酶（HK）、磷酸果糖激酶-1（PFK-1，最核心调节点，受 F-2,6-BP 强激活、高 ATP/柠檬酸抑制）、丙酮酸激酶（PK）',
        '三羧酸循环三大不可逆调节点：柠檬酸合酶、异柠檬酸脱氢酶、$\\alpha$-酮戊二酸脱氢酶复合体',
        '一分子乙酰-CoA 经一轮 TCA 产出 3 NADH + 1 FADH2 + 1 GTP（底物水平磷酸化），约折合 10 ATP',
      ],
      formulasOrTerms: [
        'PFK-1 (核心限速酶)',
        'Fructose-2,6-BP 别构激活',
        '3 NADH + 1 FADH2 + 1 GTP',
      ],
      notes:
        '代谢调控牢记“能荷（Energy Charge）逻辑”：高 ATP/NADH 信号整体抑制分解产能酶，高 AMP/ADP 与底物前体激活关键限速酶。',
      mastery: 78,
      difficulty: 3,
      estimatedMinutes: 30,
      tags: ['糖酵解', 'TCA循环', '代谢调控'],
      fsrs: {
        stability: 3.6,
        difficultyScore: 5.1,
        nextReviewAt: offsetIso(2, 0, now),
        lastReviewedAt: offsetIso(-2, 0, now),
        reps: 2,
        lapses: 0,
        state: 'review',
      },
    },
    {
      id: 'node-bio-3',
      courseId: 'course-nju-bio',
      chapter: '分子与细胞 · 第3模块',
      title: '中心法则、乳糖操纵子与基因表达调控',
      summary:
        '对比原核生物操纵子正负调控经典模型（lac operon）与真核生物染色质重塑、增强子及表观遗传多层级调控。',
      keyPoints: [
        '乳糖操纵子高效表达需同时满足：无葡萄糖（高 cAMP → CAP-cAMP 结合激活启动子，正调控）且有乳糖（异乳糖结合 LacI 阻遏蛋白使其脱离操纵基因 O，解除负调控）',
        '真核基因转录调控涉及组蛋白乙酰化（HAT 激活 / HDAC 抑制）、DNA 甲基化（CpG 岛）与中介体复合物',
        '转录后调控包括可变剪接（Alternative Splicing）、RNA 稳定性与 miRNA 介导的翻译抑制/降解',
      ],
      formulasOrTerms: [
        'lac operon (CAP-cAMP + LacI)',
        'HAT / HDAC 染色质重塑',
        'Alternative Splicing',
      ],
      notes:
        '基础阶段先搭好“原核看操纵子协同调控、真核看染色质开放+转录因子+转录后剪接”的骨架，强化期再结合南大真题补全实验设计题。',
      mastery: 73,
      difficulty: 4,
      estimatedMinutes: 30,
      tags: ['分子生物学', '乳糖操纵子', '基因调控'],
      fsrs: {
        stability: 3.2,
        difficultyScore: 5.5,
        nextReviewAt: offsetIso(3, 0, now),
        lastReviewedAt: offsetIso(-1, 0, now),
        reps: 2,
        lapses: 0,
        state: 'review',
      },
    },

    // ======================== 考研政治 · 后期占位 (2 Nodes) ========================
    {
      id: 'node-pol-1',
      courseId: 'course-politics',
      chapter: '马原导览 · 占位模块',
      title: '马原唯物辩证法核心框架（联系、发展与矛盾）',
      summary:
        '了解马原唯物辩证法总特征与三大规律定位，基础阶段仅需建立概念直觉，暂不刷大段背诵题。',
      keyPoints: [
        '两大总特征：普遍联系与永恒发展；三大规律：对立统一规律、量变质变规律、否定之否定规律',
        '对立统一规律（矛盾规律）是唯物辩证法的实质和核心，揭示事物发展的源泉和动力',
        '区分矛盾的同一性与斗争性、普遍性与特殊性（共性与个性）在选择题中的常见对应表述',
      ],
      formulasOrTerms: ['对立统一规律（实质和核心）', '普遍性与特殊性', '量变质变'],
      notes:
        '当前为 28 考研基础阶段占位节点：保持极低时间占用，留到 2027 暑期强化再系统刷 1000 题。',
      mastery: 80,
      difficulty: 2,
      estimatedMinutes: 15,
      tags: ['马原', '后期强化占位'],
      fsrs: {
        stability: 6.5,
        difficultyScore: 4.0,
        nextReviewAt: offsetIso(5, 0, now),
        lastReviewedAt: offsetIso(-3, 0, now),
        reps: 2,
        lapses: 0,
        state: 'review',
      },
    },
    {
      id: 'node-pol-2',
      courseId: 'course-politics',
      chapter: '全程路线 · 占位模块',
      title: '28 考研政治暑期强化与肖四/肖八冲刺规划',
      summary:
        '明确政治学科“高性价比后期发力”节奏：2027 年 7-9 月跟强化课刷选择题，11-12 月肖八选择题 + 肖四大题集中抢分。',
      keyPoints: [
        '基础阶段（2026.12 - 2027.06）：政治权重压至最低，把 85% 精力投入考研数学二与英语一',
        '强化阶段（2027.07 - 2027.09）：每天 40~50 分钟推进马原/史纲/新思想核心选择题',
        '冲刺阶段（2027.10 - 2027.12）：刷透肖八/腿四选择题并背熟肖四分析题核心模板',
      ],
      formulasOrTerms: ['基础不抢时', '暑期刷选择', '考前背肖四'],
      notes:
        '当你切换右上角阶段为「强化」或「冲刺」时，青禾学律会自动调高政治排期权重并引入每日选择题任务。',
      mastery: 85,
      difficulty: 1,
      estimatedMinutes: 15,
      tags: ['备考节奏', '后期占位'],
      fsrs: {
        stability: 9.0,
        difficultyScore: 3.5,
        nextReviewAt: offsetIso(6, 0, now),
        lastReviewedAt: offsetIso(-2, 0, now),
        reps: 1,
        lapses: 0,
        state: 'review',
      },
    },
  ];

  const questions: Question[] = [
    // ======================== Math II Questions (12) ========================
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
        '加减项不可直接将 $\\tan x$ 与 $\\sin x$ 等价为 $x$ 相减得 $0$！正确做法：提取公因式 $\\tan x - \\sin x = \\sin x \\cdot \\frac{1-\\cos x}{\\cos x} \\sim x \\cdot \\frac{1}{2}x^2 = \\frac{1}{2}x^3$（或分别泰勒展开至三阶：$(x+\\frac{1}{3}x^3)-(x-\\frac{1}{6}x^3)=\\frac{1}{2}x^3$），故极限为 $\\frac{1}{2}$。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-m2-2',
      courseId: 'course-math2',
      nodeId: 'node-m2-1',
      type: 'short_answer',
      subjectKind: 'math2',
      prompt:
        '【演草纸步骤分演算】求极限 $$\\lim_{x \\to 0} \\left(\\frac{e^x + e^{-x}}{2}\\right)^{\\frac{1}{x^2}}$$ 请写出关键转化与展开步骤（支持拍照上传或微信/QQ 截图后直接 Ctrl+V 粘贴演草纸）。',
      correctAnswer:
        '先判定为 $1^\\infty$ 型未定式：原式 $= \\exp\\left(\\lim_{x\\to 0} \\frac{1}{x^2}\\left(\\frac{e^x + e^{-x}}{2} - 1\\right)\\right)$。利用泰勒展开 $e^x + e^{-x} = 2 + x^2 + o(x^2)$，得 $\\frac{e^x+e^{-x}}{2} - 1 = \\frac{x^2}{2} + o(x^2)$，指数极限为 $\\frac{1}{2}$，故最终极限为 $e^{\\frac{1}{2}} = \\sqrt{e}$。',
      rubricKeywords: ['1^∞', '泰勒', 'e^x', 'x^2', '1/2', 'sqrt', '√e', 'e^(1/2)', 'cosh'],
      gradingRubric: [
        '正确识别 $1^\\infty$ 型未定式并转化为 $e^{\\lim v(u-1)}$ 形式（25分）',
        '准确展开 $e^x + e^{-x} = 2 + x^2 + o(x^2)$ 或使用 $\\cosh x - 1 \\sim \\frac{1}{2}x^2$（45分）',
        '求出指数部分极限为 $\\frac{1}{2}$ 并写明最终结果 $\\sqrt{e}$（30分）',
      ],
      explanation:
        '标准解法：令 $L = \\lim_{x\\to 0}(\\frac{e^x+e^{-x}}{2})^{1/x^2}$，属于 $1^\\infty$ 型。$\\ln L = \\lim_{x\\to 0}\\frac{e^x+e^{-x}-2}{2x^2} = \\lim_{x\\to 0}\\frac{(e^x-1)^2}{2x^2 e^x} = \\frac{1}{2}$，因此 $L = \\sqrt{e}$。',
      difficulty: 4,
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
        'B. $\\ln(1+x) - x \\sim -\\frac{1}{2}x^2$，源于泰勒展开二阶项',
        'C. 求 $\\lim_{x\\to 0}\\frac{\\tan x - \\sin x}{x^3}$ 时，可将分子直接替换为 $x - x = 0$',
        'D. $e^x - 1 \\sim x$ 与 $\\arcsin x \\sim x$ 在 $x \\to 0$ 时均成立',
      ],
      correctAnswer: ['A', 'B', 'D'],
      explanation:
        'A、B、D 均符合无穷小等价定理与泰勒展开规则；C 项在加减运算中盲目替换导致主部完全抵消，是考研数学二最高频计算陷阱。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-m2-4',
      courseId: 'course-math2',
      nodeId: 'node-m2-2',
      type: 'single',
      subjectKind: 'math2',
      prompt:
        '已知函数 $f(x)$ 在 $[0, 1]$ 上连续，在 $(0, 1)$ 内可导，且 $f(0) = f(1) = 0$。要利用罗尔中值定理证明存在 $\\xi \\in (0, 1)$ 使得 $f\'(\\xi) + 2f(\\xi) = 0$，最直接构造的辅助函数 $F(x)$ 是（ ）。',
      options: [
        'A. $F(x) = e^{2x} f(x)$',
        'B. $F(x) = e^{-2x} f(x)$',
        'C. $F(x) = x^2 f(x)$',
        'D. $F(x) = \\ln|f(x)| + 2x$',
      ],
      correctAnswer: 'A',
      explanation:
        '令 $F(x) = e^{2x}f(x)$，则 $F(0)=0, F(1)=0$ 且 $F\'(x) = e^{2x}(f\'(x) + 2f(x))$。由罗尔定理知存在 $\\xi \\in (0,1)$ 使 $F\'(\\xi)=0$，又 $e^{2\\xi}>0$，即得 $f\'(\\xi)+2f(\\xi)=0$。D 项未保证 $f(x)\\neq 0$，不可直接取对数。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-m2-5',
      courseId: 'course-math2',
      nodeId: 'node-m2-2',
      type: 'short_answer',
      subjectKind: 'math2',
      prompt:
        '设 $f(x) = x^3 - 3x + 1$，求 $f(x)$ 在闭区间 $[-2, 2]$ 上的最大值与最小值，并写出曲线 $y=f(x)$ 的拐点坐标。',
      correctAnswer:
        '求一阶导数 $f\'(x)=3x^2-3=3(x-1)(x+1)$，令 $f\'(x)=0$ 得驻点 $x=-1, 1$。计算端点与驻点值：$f(-2)=-1, f(-1)=3, f(1)=-1, f(2)=3$，故最大值为 $3$，最小值为 $-1$。又 $f\'\'(x)=6x$，在 $x=0$ 两侧变号且 $f(0)=1$，故拐点坐标为 $(0, 1)$。',
      rubricKeywords: ['3x^2-3', '驻点', '最大值', '3', '-1', '6x', '(0,1)', '变号'],
      gradingRubric: [
        '正确求导 $f\'(x)=3x^2-3$ 并解出驻点 $x=\\pm 1$（30分）',
        '同时核算驻点与闭区间端点 $x=\\pm 2$ 函数值，得出最大值 $3$、最小值 $-1$（40分）',
        '通过二阶导 $f\'\'(x)=6x$ 在 $x=0$ 两侧变号准确给出拐点坐标 $(0,1)$（30分）',
      ],
      explanation:
        '闭区间最值必须把端点值与驻点值一并比较；拐点必须写成二维坐标 $(0,1)$ 而非仅写 $x=0$，且需说明二阶导数左右变号。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-m2-6',
      courseId: 'course-math2',
      nodeId: 'node-m2-3',
      type: 'single',
      subjectKind: 'math2',
      prompt: '利用华里士（Wallis / 点火）公式，定积分 $\\int_0^{\\frac{\\pi}{2}} \\sin^4 x\\,dx$ 的值为（ ）。',
      options: [
        'A. $\\frac{\\pi}{4}$',
        'B. $\\frac{3\\pi}{16}$',
        'C. $\\frac{3\\pi}{8}$',
        'D. $\\frac{5\\pi}{32}$',
      ],
      correctAnswer: 'B',
      explanation:
        '由点火公式，当 $n=4$ 为偶数时：$\\int_0^{\\frac{\\pi}{2}} \\sin^4 x\\,dx = \\frac{3}{4} \\cdot \\frac{1}{2} \\cdot \\frac{\\pi}{2} = \\frac{3\\pi}{16}$。注意偶数次幂最后一定要乘 $\\frac{\\pi}{2}$。',
      difficulty: 2,
      source: 'seed',
    },
    {
      id: 'q-m2-7',
      courseId: 'course-math2',
      nodeId: 'node-m2-3',
      type: 'short_answer',
      subjectKind: 'math2',
      prompt:
        '【演草纸步骤分演算】计算不定积分 $$\\int x e^{2x}\\,dx$$ 请使用分部积分法写出完整步骤，并补上积分常数 $C$（支持拍照或 Ctrl+V 粘贴演算过程）。',
      correctAnswer:
        '令 $u=x, dv=e^{2x}dx$，则 $du=dx, v=\\frac{1}{2}e^{2x}$。由分部积分公式：$\\int x e^{2x}\\,dx = \\frac{1}{2}x e^{2x} - \\frac{1}{2}\\int e^{2x}\\,dx = \\frac{1}{2}x e^{2x} - \\frac{1}{4}e^{2x} + C = \\frac{2x-1}{4}e^{2x} + C$。',
      rubricKeywords: ['分部积分', '1/2', '1/4', 'e^{2x}', 'e^2x', '+C', 'C'],
      gradingRubric: [
        '按“反对幂指三”正确选取 $u=x$ 并凑出 $d(\\frac{1}{2}e^{2x})$（35分）',
        '二次积分系数准确求出 $-\\frac{1}{4}e^{2x}$ 无符号错误（45分）',
        '规范化简并补全不定积分任意常数 $+C$（20分）',
      ],
      explanation:
        '分部积分易错在第二次积分忘记再除以 $2$（错写成 $-\\frac{1}{2}e^{2x}$）以及漏写常数 $+C$。求导验算：$\\left(\\frac{2x-1}{4}e^{2x}\\right)\' = \\frac{1}{2}e^{2x} + \\frac{2x-1}{2}e^{2x} = x e^{2x}$，完全吻合。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-m2-8',
      courseId: 'course-math2',
      nodeId: 'node-m2-4',
      type: 'single',
      subjectKind: 'math2',
      prompt: '二阶常系数非齐次线性微分方程 $y\'\' - 4y\' + 4y = e^{2x}$ 的特解 $y^*$ 应设为（ ）。',
      options: [
        'A. $A e^{2x}$',
        'B. $A x e^{2x}$',
        'C. $A x^2 e^{2x}$',
        'D. $(Ax + B) e^{2x}$',
      ],
      correctAnswer: 'C',
      explanation:
        '对应齐次特征方程为 $r^2 - 4r + 4 = (r-2)^2 = 0$，解得二重特征根 $r_1 = r_2 = 2$。右端自由项指数系数 $\\lambda = 2$ 与二重根重合（$k=2$），故特解必须设为 $y^* = A x^2 e^{2x}$。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-m2-9',
      courseId: 'course-math2',
      nodeId: 'node-m2-4',
      type: 'short_answer',
      subjectKind: 'math2',
      prompt:
        '求一阶线性微分方程 $y\' + \\frac{1}{x}y = \\frac{\\sin x}{x}$（$x > 0$）满足初值条件 $y(\\pi) = 0$ 的特解。',
      correctAnswer:
        '方程两边同乘 $x$ 得 $xy\' + y = \\sin x$，即 $(xy)\' = \\sin x$。两边积分得 $xy = -\\cos x + C$，通解为 $y = \\frac{C - \\cos x}{x}$。代入初值 $y(\\pi)=0$：$\\frac{C - (-1)}{\\pi} = 0 \\implies C = -1$，故特解为 $y = -\\frac{1 + \\cos x}{x}$。',
      rubricKeywords: ['xy', '(xy)', '-cos x', 'C', '-1', '1+cos'],
      gradingRubric: [
        '通过通解公式或积分因子 $x$ 正确得到 $(xy)\'=\\sin x$（35分）',
        '正确积分求出通解 $y = \\frac{C - \\cos x}{x}$（注意 $\\int\\sin x\\,dx = -\\cos x$ 符号）（35分）',
        '准确代入 $y(\\pi)=0$ 求得 $C=-1$ 并写出特解 $y = -\\frac{1+\\cos x}{x}$（30分）',
      ],
      explanation:
        '观察到 $y\'+\\frac{1}{x}y$ 同乘 $x$ 即可直接凑全导数 $(xy)\'$，比死套通解公式更快且不易算错符号。注意 $\\cos\\pi = -1$。',
      difficulty: 4,
      source: 'seed',
    },
    {
      id: 'q-m2-10',
      courseId: 'course-math2',
      nodeId: 'node-m2-5',
      type: 'single',
      subjectKind: 'math2',
      prompt:
        '设积分区域 $D = \\{(x,y) \\mid x^2 + y^2 \\le 4,\\; y \\ge 0\\}$，则二重积分 $\\iint_D \\left(x^3 + \\sqrt{x^2 + y^2}\\right)\\,dx\\,dy$ 的值为（ ）。',
      options: [
        'A. $\\frac{4\\pi}{3}$',
        'B. $\\frac{8\\pi}{3}$',
        'C. $\\frac{16\\pi}{3}$',
        'D. $4\\pi$',
      ],
      correctAnswer: 'B',
      explanation:
        '区域 $D$ 为上半圆，关于 $y$ 轴对称，被积函数 $x^3$ 关于 $x$ 为奇函数，故 $\\iint_D x^3\\,dx\\,dy = 0$。剩余项转极坐标（$0\\le\\theta\\le\\pi,\\; 0\\le r\\le 2$，切记乘雅可比因子 $r$）：$\\int_0^\\pi d\\theta \\int_0^2 r \\cdot r\\,dr = \\pi \\cdot \\left[\\frac{r^3}{3}\\right]_0^2 = \\frac{8\\pi}{3}$。',
      difficulty: 4,
      source: 'seed',
    },
    {
      id: 'q-m2-11',
      courseId: 'course-math2',
      nodeId: 'node-m2-6',
      type: 'multi',
      subjectKind: 'math2',
      prompt:
        '设 $A$ 为 $3$ 阶实对称矩阵，已知其特征值为 $\\lambda_1 = 1,\\; \\lambda_2 = 2,\\; \\lambda_3 = 4$，则下列结论必定成立的有（多选）：',
      options: [
        'A. 存在正交矩阵 $Q$，使得 $Q^T A Q = \\operatorname{diag}(1, 2, 4)$',
        'B. 行列式 $|A| = 8$ 且矩阵迹 $\\operatorname{tr}(A) = 7$',
        'C. 二次型 $f(x) = x^T A x$ 为正定二次型',
        'D. 矩阵 $A - 2E$ 是可逆矩阵',
      ],
      correctAnswer: ['A', 'B', 'C'],
      explanation:
        '实对称矩阵必可正交对角化（A 对）；$|A|=\\prod \\lambda_i = 8$ 且 $\\operatorname{tr}(A)=\\sum \\lambda_i = 7$（B 对）；所有特征值均大于 $0$ 故二次型正定（C 对）；由于 $\\lambda_2 = 2$ 是特征值，必有 $|A - 2E| = 0$，因此 $A - 2E$ 不可逆（D 错）。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-m2-12',
      courseId: 'course-math2',
      nodeId: 'node-m2-6',
      type: 'feynman',
      subjectKind: 'math2',
      prompt:
        '【费曼复述 · 线代主线】为什么说「实对称矩阵不同特征值对应的特征向量必定正交」？请用简洁证明思路或几何直觉讲清，并说明这与用正交变换化二次型为标准形的关系。',
      correctAnswer:
        '设实对称矩阵 $A^T=A$，且 $A\\alpha_1=\\lambda_1\\alpha_1,\\; A\\alpha_2=\\lambda_2\\alpha_2$（$\\lambda_1\\neq\\lambda_2$）。计算 $\\lambda_1 \\alpha_1^T\\alpha_2 = (A\\alpha_1)^T\\alpha_2 = \\alpha_1^T A^T\\alpha_2 = \\alpha_1^T A\\alpha_2 = \\lambda_2 \\alpha_1^T\\alpha_2$，移项得 $(\\lambda_1-\\lambda_2)\\alpha_1^T\\alpha_2 = 0$，故 $\\alpha_1^T\\alpha_2 = 0$ 正交。因此将各特征向量正交单位化拼成正交矩阵 $Q$，即可在不改变几何长度和夹角的前提下把二次型化为不含交叉项的标准形 $\\sum \\lambda_i y_i^2$。',
      rubricKeywords: ['转置', '对称', '内积', '正交', '特征值', '标准形', 'Q^T'],
      gradingRubric: [
        '正确运用实对称条件 $A^T = A$ 推导 $(\\lambda_1 - \\lambda_2)(\\alpha_1^T\\alpha_2) = 0$（45分）',
        '明确指出因 $\\lambda_1 \\neq \\lambda_2$ 从而内积为零即两向量正交（25分）',
        '清晰衔接正交矩阵 $Q$ 将二次型化为标准形 $\\lambda_1 y_1^2 + \\dots + \\lambda_n y_n^2$ 的意义（30分）',
      ],
      explanation:
        '该结论是线代大题“求正交矩阵 $Q$ 化二次型为标准形”的理论基石：不同特征值已天然正交，只需对重特征值的特征向量做施密特正交化，再统一单位化即可。',
      difficulty: 4,
      source: 'seed',
    },

    // ======================== English I Questions (10) ========================
    {
      id: 'q-e1-1',
      courseId: 'course-eng1',
      nodeId: 'node-e1-1',
      type: 'single',
      subjectKind: 'english1',
      prompt:
        '熟词僻义辨析：在考研英语一句子 “The committee **entertained** serious doubts about the reproducibility of the newly reported protocol.” 中，加粗词 `entertained` 在语境中的准确含义是（ ）。',
      options: [
        'A. 款待、娱乐',
        'B. 心存、抱有（某种想法或疑虑）',
        'C. 公开驳回、否决',
        'D. 资助、推广',
      ],
      correctAnswer: 'B',
      explanation:
        '`entertain` 在考研英语一学术/评论语篇中极常考熟词僻义，接 `doubts / hopes / the idea / a possibility` 时意为“心存、考虑、抱有”。',
      difficulty: 2,
      source: 'seed',
    },
    {
      id: 'q-e1-2',
      courseId: 'course-eng1',
      nodeId: 'node-e1-1',
      type: 'multi',
      subjectKind: 'english1',
      prompt: '下列考研英语一高频“熟词僻义”词义配对中，完全正确的有哪些？（多选）',
      options: [
        'A. address (v.) — 处理、应对（问题）；向……发表演说',
        'B. compromise (v.) — 损害、危及（信誉/安全/客观性）',
        'C. school (n.) — 学派、流派',
        'D. critical (adj.) — 仅可表示“批评的”，不可表示“至关重要的”',
      ],
      correctAnswer: ['A', 'B', 'C'],
      explanation:
        'A、B、C 均为英语一阅读高频熟词僻义；`critical` 既可表示“批判性的”，更常表示“至关重要的（crucial）”，故 D 错误。',
      difficulty: 2,
      source: 'seed',
    },
    {
      id: 'q-e1-3',
      courseId: 'course-eng1',
      nodeId: 'node-e1-2',
      type: 'single',
      subjectKind: 'english1',
      prompt:
        '长难句主干拆解：分析句 “What makes the transition to sustainable agriculture particularly challenging is not the absence of viable technologies, which have matured rapidly over the past decade, but the institutional inertia embedded in subsidy frameworks.” 该句的核心主干框架是（ ）。',
      options: [
        'A. The transition is viable technologies over the past decade.',
        'B. What makes ... challenging is not A (the absence ...), but B (the institutional inertia).',
        'C. Viable technologies have matured and embedded institutional inertia.',
        'D. Subsidy frameworks make sustainable agriculture viable.',
      ],
      correctAnswer: 'B',
      explanation:
        '先屏蔽双逗号中的非限制性定语从句 `which have matured rapidly over the past decade` 及后置分词定语 `embedded in subsidy frameworks`，即可一眼看清主语从句 `What makes ... challenging` + 系动词 `is` + 并列表语 `not A, but B`。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-e1-4',
      courseId: 'course-eng1',
      nodeId: 'node-e1-2',
      type: 'short_answer',
      subjectKind: 'english1',
      prompt:
        '【长难句拆解与精译】请先点出句法主干，再将下列英语一风格长难句译为准确流畅的中文：\n“Far from rendering human judgment obsolete, algorithmic diagnostics—when properly validated against diverse clinical cohorts—tend to amplify the value of domain expertise by freeing specialists from routine screening.”',
      correctAnswer:
        '主干：algorithmic diagnostics tend to amplify the value of domain expertise。参考译文：算法诊断非但远未使人类判断过时，相反，在经过多元化临床队列的充分验证后，它通过将专家从常规筛查中解放出来，往往会进一步放大专业领域经验的价值。',
      rubricKeywords: ['远非', '过时', '临床', '验证', '放大', '价值', '专业', '常规筛查'],
      gradingRubric: [
        '准确译出句首否定让步结构 Far from rendering human judgment obsolete（远非使人类判断过时）（30分）',
        '合理处理破折号插入语 when properly validated against diverse clinical cohorts（在经多元化临床队列充分验证后）（30分）',
        '准确传达主干 amplify the value of domain expertise 及方式状语 by freeing specialists from routine screening（40分）',
      ],
      explanation:
        '拆解要点：1）`Far from doing` 表示“远非……/非但没有……”；2）双破折号插入语译为条件/时间状语前置；3）`free sb. from sth.` 译为“把某人从……中解放出来”。',
      difficulty: 4,
      source: 'seed',
    },
    {
      id: 'q-e1-5',
      courseId: 'course-eng1',
      nodeId: 'node-e1-3',
      type: 'single',
      subjectKind: 'english1',
      passage: ENG1_READING_PASSAGE_A,
      prompt:
        'According to Paragraph 2, what is the primary unintended consequence of over-emphasizing speed and novelty in academic publishing?',
      options: [
        'A. Early-career researchers are formally barred from submitting to major journals.',
        'B. The self-correcting reliability of scientific research is gradually weakened.',
        'C. Grant panels have completely eliminated funding for biomedical consortia.',
        'D. Reviewers refuse to read manuscripts that include pre-registered protocols.',
      ],
      correctAnswer: 'B',
      explanation:
        '定位第二段首句转折词 `Yet` 后高亮句：“rewarding speed and novelty over methodological rigor has quietly eroded the self-correcting mechanism that science prides itself on.” 其中 `eroded` 同义替换为 B 项的 `gradually weakened`。A/C/D 均存在无中生有或绝对化干扰。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-e1-6',
      courseId: 'course-eng1',
      nodeId: 'node-e1-3',
      type: 'single',
      subjectKind: 'english1',
      passage: ENG1_READING_PASSAGE_B,
      prompt:
        'Which of the following best describes the author\'s attitude toward reforming academic peer review?',
      options: [
        'A. Constructively pragmatic — favoring redesigned incentives over abolition.',
        'B. Indifferent — assuming journal prestige will self-correct naturally.',
        'C. Radically dismissive — urging funding bodies to abolish peer review entirely.',
        'D. Unconditionally celebratory — claiming validation crises have already disappeared.',
      ],
      correctAnswer: 'A',
      explanation:
        '定位第三段首句：“Rather than abandoning peer review altogether, funding bodies should treat thorough replication audits as publishable scholarship...” 可见作者反对彻底废除同行评审（排除 C），而是务实地主张重塑激励机制（A 项 `Constructively pragmatic` 精准概括）。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-e1-7',
      courseId: 'course-eng1',
      nodeId: 'node-e1-3',
      type: 'multi',
      subjectKind: 'english1',
      prompt: '考研英语一阅读理解（Part A）实战中，以下哪些属于高可靠度的解题与避坑原则？（多选）',
      options: [
        'A. 正确选项常采用“同义改写/抽象概括”，避免简单照搬原文原词拼凑',
        'B. 出现 only / completely / never / all 等绝对化措辞的选项需重点核对原文限定',
        'C. 段落首尾句及 but / however / yet 等强转折后是主旨与观点高频命题处',
        'D. 只要选项里包含原文出现过的高级词汇，就可以不看语境直接秒选',
      ],
      correctAnswer: ['A', 'B', 'C'],
      explanation:
        '考研英语一最常见的干扰手段正是“原词复现+偷换逻辑关系”，因此 D 项极其危险；A、B、C 是历年真题反复验证的核心规律。',
      difficulty: 2,
      source: 'seed',
    },
    {
      id: 'q-e1-8',
      courseId: 'course-eng1',
      nodeId: 'node-e1-4',
      type: 'short_answer',
      subjectKind: 'english1',
      prompt:
        '【英译汉 · Part C 采分点精练】请将下列句子翻译成准确通顺的中文：\n“The notion that technological progress inevitably translates into equitable social welfare has been repeatedly challenged by historians who trace how productivity gains are distributed.”',
      correctAnswer:
        '那种认为技术进步必然会转化为公平社会福利的观念，屡屡受到历史学家的质疑——他们追踪研究了生产率红利究竟是如何分配的。',
      rubricKeywords: ['观念', '技术进步', '必然', '转化为', '公平', '社会福利', '质疑', '历史学家', '生产率', '分配'],
      gradingRubric: [
        '准确处理同位语从句 The notion that ...（认为……的观念）与 translates into（转化为）（35分）',
        '自然转化被动语态 has been repeatedly challenged（屡屡受到……的质疑/挑战）（30分）',
        '合理拆分长定语从句 who trace how productivity gains are distributed（追踪生产率红利如何分配的……）（35分）',
      ],
      explanation:
        '采分点拆解：① `The notion that ...` 同位语从句；② `inevitably translates into equitable social welfare`；③ 被动转主动或“受到……质疑”；④ `who trace ...` 独立拆分后置译出更显自然。',
      difficulty: 4,
      source: 'seed',
    },
    {
      id: 'q-e1-9',
      courseId: 'course-eng1',
      nodeId: 'node-e1-5',
      type: 'single',
      subjectKind: 'english1',
      prompt: '考研英语一大作文（20 分）想要稳进第五档（17~20 分），在构思与语言表达上最关键的要求是（ ）。',
      options: [
        'A. 通篇堆砌生僻大词，即使与图画/图表核心寓意偏离也能得高分',
        'B. 准确提炼图画/图表核心寓意，三段逻辑紧扣、衔接自然，兼具句式多样性与语法准确度',
        'C. 全部写简单主谓宾短句避免出错，通篇不使用任何从句与非谓语结构',
        'D. 照抄阅读理解里的原文段落拼凑字数',
      ],
      correctAnswer: 'B',
      explanation:
        '考研英语一评分细则明确将“切题立意、逻辑连贯、语法结构多样且用词得体”列为第五档核心标准；偏题（A）或句式单一（C）都会直接掉档。',
      difficulty: 2,
      source: 'seed',
    },
    {
      id: 'q-e1-10',
      courseId: 'course-eng1',
      nodeId: 'node-e1-5',
      type: 'feynman',
      subjectKind: 'english1',
      prompt:
        '【英语一大作文立意与高分句实战】假设图画展示“一位考研学生在书桌前关闭游戏弹窗、制定每日微目标后稳步攀登阶梯”，请写出你的核心立意，并用英文写出 2 句可用于第二段原因阐释的高分例句（鼓励使用非限制性定语从句、强调句或倒装句；支持粘贴手写照片批改）。',
      correctAnswer:
        '核心立意：抵制即时娱乐诱惑、以高度自律与每日微目标的持续积累成就长远学业突破。参考高分句：1) It is sustained self-discipline, rather than fleeting bursts of motivation, that bridges the gap between lofty ambition and tangible achievement. 2) By shutting out digital distractions and committing to incremental daily targets, learners cultivate deep focus, which in turn compounds into remarkable academic competence over time.',
      rubricKeywords: ['discipline', 'distraction', 'focus', 'which', 'that', '自律', '目标', '诱惑', 'incremental'],
      gradingRubric: [
        '立意精准紧扣“自律专注、抵制即时诱惑、循序渐进积累”（30分）',
        '产出 2 句语法准确且体现高阶句法（强调句 / 定语从句 / 分词或倒装）的英文句（45分）',
        '词汇表达地道学术（如 self-discipline, instant gratification, incremental progress, compound）（25分）',
      ],
      explanation:
        '写作提分关键是把“好词好句”融入清晰论证链条：先破除“靠一时热情”的误区，再落脚到“屏蔽干扰 + 微目标复利效应”。',
      difficulty: 4,
      source: 'seed',
    },

    // ======================== NJU Biology Major Questions (4) ========================
    {
      id: 'q-bio-1',
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-1',
      type: 'single',
      subjectKind: 'biology',
      prompt:
        '在酶促反应中加入经典竞争性抑制剂后，对米氏方程表观动力学参数 $K_m$ 和 $V_{\\max}$ 的影响是（ ）。',
      options: [
        'A. 表观 $K_m$ 增大，$V_{\\max}$ 不变',
        'B. 表观 $K_m$ 不变，$V_{\\max}$ 减小',
        'C. 表观 $K_m$ 和 $V_{\\max}$ 同比例减小',
        'D. 表观 $K_m$ 减小，$V_{\\max}$ 增大',
      ],
      correctAnswer: 'A',
      explanation:
        '竞争性抑制剂与底物竞争酶的活性中心，升高底物浓度 $[S]$ 可将其竞争排挤掉，因此最大反应速率 $V_{\\max}$ 不变，但达到 $\\frac{1}{2}V_{\\max}$ 所需底物浓度（表观 $K_m$）显著增大。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-bio-2',
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-2',
      type: 'single',
      subjectKind: 'biology',
      prompt:
        '糖酵解途径中最核心的别构调节点（限速酶），且受果糖-2,6-二磷酸（F-2,6-BP）强烈激活的是（ ）。',
      options: [
        'A. 磷酸己糖异构酶',
        'B. 磷酸果糖激酶-1（PFK-1）',
        'C. 烯醇化酶',
        'D. 乳酸脱氢酶',
      ],
      correctAnswer: 'B',
      explanation:
        'PFK-1 催化果糖-6-磷酸磷酸化为果糖-1,6-二磷酸，是糖酵解首个专一不可逆限速步骤，受 F-2,6-BP 与 AMP 强激活，受高浓度 ATP 与柠檬酸抑制。',
      difficulty: 2,
      source: 'seed',
    },
    {
      id: 'q-bio-3',
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-3',
      type: 'multi',
      subjectKind: 'biology',
      prompt: '关于大肠杆菌乳糖操纵子（lac operon）实现高水平转录的条件，下列说法正确的有（多选）：',
      options: [
        'A. 环境中缺乏葡萄糖，胞内 cAMP 水平升高并形成 CAP-cAMP 复合物激活转录',
        'B. 环境中存在乳糖，异乳糖与阻遏蛋白 LacI 结合使其构象改变而脱离操纵基因 O',
        'C. 环境中同时存在高浓度葡萄糖与乳糖时，操纵子依然维持最高转录速率',
        'D. 乳糖操纵子同时受负调控（阻遏蛋白）与正调控（CAP-cAMP）双重精密控制',
      ],
      correctAnswer: ['A', 'B', 'D'],
      explanation:
        '高浓度葡萄糖会抑制腺苷酸环化酶导致 cAMP 极低，CAP 无法结合启动子，因此即使有乳糖，转录水平也非常低（C 错）。A、B、D 准确描述了双重调控机制。',
      difficulty: 3,
      source: 'seed',
    },
    {
      id: 'q-bio-4',
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-1',
      type: 'feynman',
      subjectKind: 'biology',
      prompt:
        '【费曼复述 · 南大生化核心】请结合米氏方程 $v = \\frac{V_{\\max}[S]}{K_m + [S]}$ 说明 $K_m$ 的物理含义，并对比竞争性抑制与非竞争性抑制在 Lineweaver-Burk 双倒数图上的交点差异。',
      correctAnswer:
        '当 $v = \\frac{1}{2}V_{\\max}$ 时，$[S] = K_m$，故 $K_m$ 代表酶促反应达半最大速度时的底物浓度，$K_m$ 越小说明酶与底物亲和力越高。双倒数方程为 $\\frac{1}{v}=\\frac{K_m}{V_{\\max}}\\frac{1}{[S]}+\\frac{1}{V_{\\max}}$：竞争性抑制 $V_{\\max}$ 不变、纵截距相同，故直线相交于纵轴（$1/v$ 轴）；非竞争性抑制 $K_m$ 不变、横截距 $-1/K_m$ 相同，故直线相交于横轴（$1/[S]$ 轴）。',
      rubricKeywords: ['1/2', '亲和力', '纵轴', '横轴', 'Vmax', 'Km', '截距'],
      gradingRubric: [
        '准确阐述 $K_m$ 是 $v=\\frac{1}{2}V_{\\max}$ 时的底物浓度及亲和力反比关系（35分）',
        '写出或指出双倒数图纵截距 $1/V_{\\max}$ 与横截距 $-1/K_m$（30分）',
        '准确对比竞争性抑制交于纵轴、非竞争性抑制交于横轴（35分）',
      ],
      explanation:
        '该题几乎是各大双一流高校（含南大）生物化学简答/画图必考母题，建议在演草纸上亲手画一遍双倒数坐标图加深印象。',
      difficulty: 4,
      source: 'seed',
    },

    // ======================== Politics Placeholder Questions (2) ========================
    {
      id: 'q-pol-1',
      courseId: 'course-politics',
      nodeId: 'node-pol-1',
      type: 'single',
      subjectKind: 'politics',
      prompt: '马克思主义唯物辩证法的实质和核心是（ ）。',
      options: [
        'A. 质量互变规律',
        'B. 对立统一规律',
        'C. 否定之否定规律',
        'D. 因果联系规律',
      ],
      correctAnswer: 'B',
      explanation:
        '对立统一规律（矛盾规律）揭示了事物普遍联系的根本内容和永恒发展的内在动力，是唯物辩证法的实质和核心。',
      difficulty: 1,
      source: 'seed',
    },
    {
      id: 'q-pol-2',
      courseId: 'course-politics',
      nodeId: 'node-pol-2',
      type: 'single',
      subjectKind: 'politics',
      prompt: '针对 28 考研基础阶段（2026.12 - 2027.06）的学科时间分配，最合理的备考策略是（ ）。',
      options: [
        'A. 每天花 3 小时通背政治分析题，推迟开始数学二',
        'B. 聚焦考研数学二与考研英语一双核攻坚，专业课轻量熟悉，政治保持占位、暑期后再系统强化',
        'C. 只刷英语单词，不做数学演草计算',
        'D. 等大四上学期再开始准备所有科目',
      ],
      correctAnswer: 'B',
      explanation:
        '28 考研基础阶段得数二、英一者得先机；政治投入产出比在暑期强化和考前冲刺期最高，当前阶段切忌本末倒置。',
      difficulty: 1,
      source: 'seed',
    },
  ];

  const tasks: StudyTask[] = [
    // Today's 28 Kaoyan tasks (Math II + English I dominate across all 4 categories!)
    {
      id: 'task-today-1',
      date: today,
      category: 'new_learn',
      status: 'pending',
      plannedMinutes: 45,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-1',
      title: '新知精学：泰勒展开与 $1^\\infty$ 型极限求法',
      description:
        '吃透 $\\tan x - \\sin x \\sim \\frac{1}{2}x^3$ 与常用 8 个泰勒展开式，完成后立即触发随堂验真。',
      priority: 1,
      scheduledSlot: '08:30-09:15',
    },
    {
      id: 'task-today-2',
      date: today,
      category: 'review',
      status: 'pending',
      plannedMinutes: 35,
      actualMinutes: 0,
      courseId: 'course-eng1',
      nodeId: 'node-e1-1',
      title: 'FSRS 间隔复习：英语一高频词群与熟词僻义',
      description:
        '加固 entertain / address / compromise 等真题熟词僻义，防止阅读语境误判。',
      priority: 1,
      scheduledSlot: '09:30-10:05',
    },
    {
      id: 'task-today-3',
      date: today,
      category: 'practice',
      status: 'pending',
      plannedMinutes: 45,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-3',
      title: '随堂刷题：分部积分 $\\int x e^{2x}\\,dx$ 与华里士公式',
      description:
        '在演草纸上独立演算并拍照/Ctrl+V 贴图，交由 Gemini 按考研数学二步骤分逐行批改。',
      priority: 1,
      scheduledSlot: '14:00-14:45',
    },
    {
      id: 'task-today-4',
      date: today,
      category: 'mistake',
      status: 'pending',
      plannedMinutes: 35,
      actualMinutes: 0,
      courseId: 'course-eng1',
      nodeId: 'node-e1-2',
      title: '错题攻克：英语一长难句主干拆解与阅读推理',
      description:
        '清零「长难句拆解」历史错题，完成双栏学术阅读理解精练与英译汉采分点自测。',
      priority: 1,
      scheduledSlot: '15:00-15:35',
    },
    {
      id: 'task-today-5',
      date: today,
      category: 'review',
      status: 'pending',
      plannedMinutes: 25,
      actualMinutes: 0,
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-1',
      title: '轻量通读：南大生化米氏方程 $v=\\frac{V_{\\max}[S]}{K_m+[S]}$',
      description:
        '基础阶段保持专业课概念熟悉，对比竞争性与非竞争性抑制的双倒数交点差异。',
      priority: 2,
      scheduledSlot: '19:30-19:55',
    },

    // 1 overdue task from yesterday (to showcase one-click smart overdue rescheduling!)
    {
      id: 'task-overdue-1',
      date: yesterday,
      category: 'mistake',
      status: 'overdue',
      plannedMinutes: 30,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-4',
      title: '逾期错题：二阶常系数微分方程特解重数 $x^k e^{\\lambda x}$',
      description:
        '昨日未完成的微分方程特征根重数纠错题，支持一键顺延重排至今日/明日空闲档期。',
      priority: 1,
      scheduledSlot: '20:00-20:30',
    },

    // Tomorrow (2026-12-26 正式起跑日!)
    {
      id: 'task-tmr-1',
      date: tomorrow,
      category: 'new_learn',
      status: 'pending',
      plannedMinutes: 50,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-2',
      title: '正式起跑 · 新知精学：罗尔/拉格朗日中值定理辅助函数构造',
      description: '掌握 $e^{kx}f(x)$ 辅助函数套路与闭区间最值/拐点完整步骤。',
      priority: 1,
      scheduledSlot: '08:30-09:20',
    },
    {
      id: 'task-tmr-2',
      date: tomorrow,
      category: 'practice',
      status: 'pending',
      plannedMinutes: 45,
      actualMinutes: 0,
      courseId: 'course-eng1',
      nodeId: 'node-e1-3',
      title: '正式起跑 · 阅读精读：学术议论文细节定位与作者态度',
      description: '完成 1 篇英语一双栏真题风格阅读，拆解转折处观点与同义替换。',
      priority: 1,
      scheduledSlot: '09:40-10:25',
    },
    {
      id: 'task-tmr-3',
      date: tomorrow,
      category: 'new_learn',
      status: 'pending',
      plannedMinutes: 45,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-5',
      title: '新知精学：二重积分对称性与极坐标 $r\\,dr\\,d\\theta$',
      description: '攻克半圆/环形区域极坐标定限技巧，养成先查对称性的习惯。',
      priority: 2,
      scheduledSlot: '14:30-15:15',
    },

    // Day +2
    {
      id: 'task-d2-1',
      date: dayPlus2,
      category: 'new_learn',
      status: 'pending',
      plannedMinutes: 45,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-6',
      title: '新知精学：线代特征值性质与实对称矩阵正交对角化',
      description: '打通 $|A|=\\prod \\lambda_i$、$\\operatorname{tr}(A)=\\sum \\lambda_i$ 与正定二次型判别链。',
      priority: 1,
      scheduledSlot: '08:30-09:15',
    },
    {
      id: 'task-d2-2',
      date: dayPlus2,
      category: 'practice',
      status: 'pending',
      plannedMinutes: 40,
      actualMinutes: 0,
      courseId: 'course-eng1',
      nodeId: 'node-e1-4',
      title: '随堂练习：英译汉同位语/定语从句拆分与写作句式升级',
      description: '独立完成 2 句长难句精译 + 2 句大作文亮点句并提交 AI 批改。',
      priority: 2,
      scheduledSlot: '14:00-14:40',
    },
  ];

  // 5 realistic Kaoyan mistakes covering core error tags
  const mistakes: MistakeItem[] = [
    {
      id: 'mistake-1',
      questionId: 'q-m2-1',
      courseId: 'course-math2',
      nodeId: 'node-m2-1',
      wrongAnswer: 'A',
      errorTag: '计算失误',
      aiDiagnosis:
        '在加减项 $\\tan x - \\sin x$ 中直接套用等价无穷小错算为 $x - x = 0$。牢记加减项必须泰勒展开至三阶，得 $\\frac{1}{2}x^3$。',
      wrongCount: 2,
      resolved: false,
      lastWrongAt: offsetIso(-2, 0, now),
      nextReviewAt: offsetIso(0, 0, now),
    },
    {
      id: 'mistake-2',
      questionId: 'q-m2-8',
      courseId: 'course-math2',
      nodeId: 'node-m2-4',
      wrongAnswer: 'B',
      errorTag: '公式忘背',
      aiDiagnosis:
        '忽略特征方程 $(r-2)^2=0$ 为二重根，特解只乘了一次 $x$（误选 $Axe^{2x}$）。遇到重根必须乘 $x^2$，即 $Ax^2 e^{2x}$。',
      wrongCount: 2,
      resolved: false,
      lastWrongAt: offsetIso(-1, -4, now),
      nextReviewAt: offsetIso(0, 0, now),
    },
    {
      id: 'mistake-3',
      questionId: 'q-m2-10',
      courseId: 'course-math2',
      nodeId: 'node-m2-5',
      wrongAnswer: 'C',
      errorTag: '审题漏条件',
      aiDiagnosis:
        '审题遗漏 $y \\ge 0$ 半圆条件，将极角范围误算成 $[0, 2\\pi]$ 导致答案翻倍为 $\\frac{16\\pi}{3}$。画草图先标对称轴与象限！',
      wrongCount: 1,
      resolved: false,
      lastWrongAt: offsetIso(-2, -3, now),
      nextReviewAt: offsetIso(0, 2, now),
    },
    {
      id: 'mistake-4',
      questionId: 'q-e1-3',
      courseId: 'course-eng1',
      nodeId: 'node-e1-2',
      wrongAnswer: 'C',
      errorTag: '长难句拆解',
      aiDiagnosis:
        '被非限制性定语从句 `which have matured rapidly...` 干扰，误将从句动作当成整句主干。先括号屏蔽插入从句，立见 `What ... is not A, but B`。',
      wrongCount: 2,
      resolved: false,
      lastWrongAt: offsetIso(-1, -2, now),
      nextReviewAt: offsetIso(0, 0, now),
    },
    {
      id: 'mistake-5',
      questionId: 'q-bio-1',
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-1',
      wrongAnswer: 'B',
      errorTag: '思路卡壳',
      aiDiagnosis:
        '将竞争性抑制与非竞争性抑制对 $K_m/V_{\\max}$ 的影响记反。竞争性抑制可通过提高底物浓度挽回最大速度，故 $V_{\\max}$ 不变、表观 $K_m$ 增大。',
      wrongCount: 1,
      resolved: false,
      lastWrongAt: offsetIso(-3, 0, now),
      nextReviewAt: offsetIso(0, 3, now),
    },
  ];

  const examReports: ExamReport[] = [
    {
      id: 'report-weekly-baseline',
      mode: 'weekly',
      title: '28 考研起跑摸底周测（数二 + 英一核心）',
      date: offsetDateKey(-2, now),
      createdAt: offsetIso(-2, -3, now),
      totalQuestions: 10,
      correctCount: 8,
      score: 78,
      passed: false,
      passThreshold: 80,
      durationSeconds: 1420,
      courseBreakdown: [
        {
          courseId: 'course-math2',
          courseName: '考研数学二',
          score: 74,
          total: 5,
          correct: 4,
        },
        {
          courseId: 'course-eng1',
          courseName: '考研英语一',
          score: 82,
          total: 4,
          correct: 3,
        },
        {
          courseId: 'course-nju-bio',
          courseName: '南大生物学专业课',
          score: 80,
          total: 1,
          correct: 1,
        },
      ],
      weakNodeIds: ['node-m2-1', 'node-m2-4', 'node-e1-2'],
      aiSummary:
        '起跑摸底总分 78 分（距 80 分达标线差 2 分）。英语一基础扎实（82%），主要失分点集中在数学二泰勒展开加减项替换与微分方程特征根重数判定，以及英语一长难句主干剥离。建议明天正式起跑首周优先清零这 3 个薄弱节点。',
      planAdjustments: [
        '《考研数学二》摸底 74%（低于 80%），基础阶段排期权重维持最高 1.5x',
        '已将「函数极限与泰勒展开」「长难句主干拆解」纳入今日优先错题与练习任务',
      ],
    },
    {
      id: 'report-monthly-baseline',
      mode: 'monthly',
      title: '2026 年 12 月 28 考研基线诊断模拟',
      date: offsetDateKey(-6, now),
      createdAt: offsetIso(-6, -4, now),
      totalQuestions: 12,
      correctCount: 10,
      score: 81,
      passed: true,
      passThreshold: 80,
      durationSeconds: 2150,
      courseBreakdown: [
        {
          courseId: 'course-math2',
          courseName: '考研数学二',
          score: 76,
          total: 5,
          correct: 4,
        },
        {
          courseId: 'course-eng1',
          courseName: '考研英语一',
          score: 84,
          total: 4,
          correct: 3,
        },
        {
          courseId: 'course-nju-bio',
          courseName: '南大生物学专业课',
          score: 83,
          total: 2,
          correct: 2,
        },
        {
          courseId: 'course-politics',
          courseName: '考研政治',
          score: 88,
          total: 1,
          correct: 1,
        },
      ],
      weakNodeIds: ['node-m2-3', 'node-m2-5'],
      aiSummary:
        '2026 年 12 月基线诊断 81 分顺利达标！英语一（84%）与南大生物学基础（83%）表现稳健，数学二（76%）是最具提分潜力的突破口。坚持每日演草纸动笔演算 + 30 秒高强度防摸鱼督学，稳步迈向南京大学生物学！',
      planAdjustments: [
        '基础阶段锁定数学二（1.5x）+ 英语一（1.4x）双核主攻，政治保持 0.35x 占位',
        '每周日自动触发 60/30/10 综合周测，追踪数学二计算准确率曲线',
      ],
    },
  ];

  const distractionLogs: DistractionLog[] = [
    {
      id: 'dist-seed-1',
      timestamp: offsetIso(-1, -4, now),
      appName: 'Bilibili',
      windowTitle: '哔哩哔哩 (bilibili.com) - 推荐视频流',
      durationSeconds: 32,
      severity: 'exam_lock',
      actionTaken: '已触发 Lv.3 全屏随堂考锁屏（30s 严管 · 已答对 3/3 达标解锁）',
      resolved: true,
    },
    {
      id: 'dist-seed-2',
      timestamp: offsetIso(-2, -6, now),
      appName: 'Steam',
      windowTitle: 'Steam 游戏库 - 准备启动游戏',
      durationSeconds: 31,
      severity: 'intervened',
      actionTaken: 'Win11 高强度督学：已拦截并拉回数学二演算任务',
      resolved: true,
    },
  ];

  const dailyStats: DailyStat[] = [
    {
      date: offsetDateKey(-6, now),
      focusMinutes: 165,
      targetMinutes: 240,
      tasksCompleted: 4,
      tasksPlanned: 5,
      distractionCount: 2,
      distractionMinutes: 5,
      quizAvgScore: 81,
      masteryDelta: 3,
    },
    {
      date: offsetDateKey(-5, now),
      focusMinutes: 190,
      targetMinutes: 240,
      tasksCompleted: 4,
      tasksPlanned: 5,
      distractionCount: 1,
      distractionMinutes: 2,
      quizAvgScore: 83,
      masteryDelta: 2,
    },
    {
      date: offsetDateKey(-4, now),
      focusMinutes: 150,
      targetMinutes: 240,
      tasksCompleted: 3,
      tasksPlanned: 5,
      distractionCount: 2,
      distractionMinutes: 4,
      quizAvgScore: null,
      masteryDelta: 1,
    },
    {
      date: offsetDateKey(-3, now),
      focusMinutes: 210,
      targetMinutes: 240,
      tasksCompleted: 5,
      tasksPlanned: 5,
      distractionCount: 0,
      distractionMinutes: 0,
      quizAvgScore: 86,
      masteryDelta: 4,
    },
    {
      date: offsetDateKey(-2, now),
      focusMinutes: 195,
      targetMinutes: 240,
      tasksCompleted: 4,
      tasksPlanned: 5,
      distractionCount: 1,
      distractionMinutes: 1,
      quizAvgScore: 78,
      masteryDelta: 2,
    },
    {
      date: offsetDateKey(-1, now),
      focusMinutes: 180,
      targetMinutes: 240,
      tasksCompleted: 4,
      tasksPlanned: 5,
      distractionCount: 1,
      distractionMinutes: 1,
      quizAvgScore: 84,
      masteryDelta: 3,
    },
    {
      date: today,
      focusMinutes: 0,
      targetMinutes: 240,
      tasksCompleted: 0,
      tasksPlanned: 5,
      distractionCount: 0,
      distractionMinutes: 0,
      quizAvgScore: null,
      masteryDelta: 0,
    },
  ];

  return {
    version: 2,
    onboardingCompleted: false, // 首次双击打开展示 3 步 28 考研配置向导（支持 1 键完成/跳过）
    hostsBlockActive: false,
    studentProfile,
    courses,
    nodes,
    tasks,
    questions,
    mistakes,
    examReports,
    distractionLogs,
    breakageLogs: [],
    dailyStats,
    supervision: createDefaultSupervisionConfig(),
    aiConfig: createDefaultAiConfig(),
    focus: createInitialFocusState(),
    activeQuiz: null,
    examLockQuiz: null,
    lastSyncedAt: now.toISOString(),
  };
}
