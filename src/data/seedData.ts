import {
  BIO_TERM_FLASHCARDS,
  NJU_BIO_COURSE,
  NJU_BIO_NODES,
  NJU_BIO_QUESTIONS,
  POLITICS_COURSE,
  POLITICS_NODES,
  POLITICS_QUESTIONS,
} from './bioPoliticsBank';
import {
  ENG1_COURSE,
  ENG1_ESSAY_TEMPLATES,
  ENG1_LONG_SENTENCES,
  ENG1_NODES,
  ENG1_QUESTIONS,
  ENG1_VOCAB_FLASHCARDS,
} from './english1Bank';
import {
  MATH2_COURSE,
  MATH2_FORMULAS,
  MATH2_FORMULA_FLASHCARDS,
  MATH2_NODES,
  MATH2_QUESTIONS,
} from './math2Bank';
import { SUPPLEMENT_QUESTIONS } from './supplementBank';
import {
  DEFAULT_STUDY_TITLE_WHITELIST,
  type AiConfig,
  type CloudSyncConfig,
  type Course,
  type DailyContractConfig,
  type DailyStat,
  type DistractionLog,
  type EssayTemplateItem,
  type ExamReport,
  type FlashcardItem,
  type FocusSessionState,
  type FormulaItem,
  type FSRSState,
  type FullMockExamReport,
  type HeatmapDayEntry,
  type KnowledgeNode,
  type LongSentenceItem,
  type MistakeItem,
  type Question,
  type StudentProfile,
  type StudyAppState,
  type StudyTask,
  type SupervisionConfig,
  type WebhookConfig,
} from '../types';

export const OFFICIAL_CATALOG_REVISION = 260;

export interface OfficialCatalogResources {
  revision: number;
  courses: Course[];
  nodes: KnowledgeNode[];
  questions: Question[];
  flashcards: FlashcardItem[];
  formulas: FormulaItem[];
  longSentences: LongSentenceItem[];
  essayTemplates: EssayTemplateItem[];
}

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

function createFreshNodeFsrs(baseDifficulty: number, now: Date): FSRSState {
  return {
    stability: 0,
    difficultyScore: Number.isFinite(baseDifficulty) ? baseDifficulty : 5.2,
    nextReviewAt: offsetIso(7, 0, now),
    lastReviewedAt: undefined,
    reps: 0,
    lapses: 0,
    state: 'new',
  };
}

function createFreshFlashcardFsrs(baseDifficulty: number, now: Date): FSRSState {
  return {
    stability: 0,
    difficultyScore: Number.isFinite(baseDifficulty) ? baseDifficulty : 5.2,
    nextReviewAt: now.toISOString(),
    lastReviewedAt: undefined,
    reps: 0,
    lapses: 0,
    state: 'new',
  };
}

export function createDefaultSupervisionConfig(): SupervisionConfig {
  return {
    level: 'exam_lock', // 默认 Lv.3 随堂考解锁（28 考研高强度防摸鱼）
    passThreshold: 80,
    dailyBudgetMinutes: 240, // 每日默认 4 小时高专注考研核心时段
    distractionGraceSeconds: 30, // 30 秒极严宽限
    strictLockDuringFocus: true, // 专注期/锁屏期防自我放水锁
    autoLaunchOnStartup: false, // 开机自启（默认关闭，用户可一键开启）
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
    studyTitleWhitelist: [...DEFAULT_STUDY_TITLE_WHITELIST],
    weeklyExamDay: 0, // 周日
    monthlyExamDay: 28,
    enableAutoMinimize: true,
    enableSoundAlerts: true,
    pomodoroMinutes: 45,
    breakMinutes: 10,
    idlePauseMinutes: 5,
    multiMonitorLockMask: true,
    whitelistOnlyDuringFocus: false,
    minimizeToTray: true,
    eyeCareReminderEnabled: true,
  };
}

export function createDefaultAiConfig(): AiConfig {
  return {
    provider: 'builtin',
    geminiApiKey: '',
    geminiModel: 'gemini-flash-latest',
    geminiFallbackModel: '',
    openaiBaseUrl: 'https://api.openai.com/v1',
    openaiApiKey: '',
    openaiModel: 'gpt-4o-mini',
    geminiCliCommand: 'gemini',
    enableMultimodalGrading: true,
    fallbackToBuiltin: true,
    connectionStatus: 'connected',
  };
}

export function createDefaultWebhookConfig(): WebhookConfig {
  return {
    enabled: false,
    provider: 'feishu',
    webhookUrl: '',
    guardianName: '哥哥',
    notifyOnBreakage: true,
    notifyDailyReport: true,
    dailyReportTime: '22:30',
    notifyIdleReminder: true,
    idleReminderTime: '22:00',
  };
}

export function createDefaultDailyContractConfig(): DailyContractConfig {
  return {
    enableMorningVocab: true,
    morningVocabTarget: 15,
    enableEveningQuiz: true,
    eveningQuizTime: '21:00',
    enableMemoryRescueAlerts: true,
    memoryRescueThreshold: 70,
  };
}

export function createDefaultCloudSyncConfig(): CloudSyncConfig {
  return {
    provider: 'none',
    webdavUrl: 'https://dav.jianguoyun.com/dav/',
    webdavUsername: '',
    webdavPassword: '',
    webdavFilePath: 'QingHeStudyOS/study-state.json',
    githubToken: '',
    gistId: '',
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

/**
 * Returns a fresh clone of the complete official study resource catalog
 * (4 courses, 38 syllabus nodes, full question pool, 269 flashcards,
 * 56 formulas, 32 long sentences, 8 essay templates) with zero personal
 * history attached (mastery=0, fresh FSRS `new` cards).
 */
export function getOfficialCatalogResources(
  now: Date = new Date()
): OfficialCatalogResources {
  const courses: Course[] = [
    { ...MATH2_COURSE },
    { ...ENG1_COURSE },
    { ...NJU_BIO_COURSE },
    { ...POLITICS_COURSE },
  ];

  const nodes: KnowledgeNode[] = [
    ...MATH2_NODES,
    ...ENG1_NODES,
    ...NJU_BIO_NODES,
    ...POLITICS_NODES,
  ].map((n) => ({
    ...n,
    keyPoints: [...n.keyPoints],
    formulasOrTerms: n.formulasOrTerms ? [...n.formulasOrTerms] : undefined,
    tags: [...n.tags],
    mastery: 0,
    fsrs: createFreshNodeFsrs(n.fsrs.difficultyScore, now),
  }));

  const questions: Question[] = [
    ...MATH2_QUESTIONS,
    ...ENG1_QUESTIONS,
    ...NJU_BIO_QUESTIONS,
    ...POLITICS_QUESTIONS,
    ...SUPPLEMENT_QUESTIONS,
  ].map((q) => ({
    ...q,
    options: q.options ? [...q.options] : undefined,
    rubricKeywords: q.rubricKeywords ? [...q.rubricKeywords] : undefined,
    gradingRubric: q.gradingRubric ? [...q.gradingRubric] : undefined,
    passage: q.passage
      ? { ...q.passage, paragraphs: [...q.passage.paragraphs] }
      : undefined,
  }));

  const flashcards: FlashcardItem[] = [
    ...ENG1_VOCAB_FLASHCARDS,
    ...MATH2_FORMULA_FLASHCARDS,
    ...BIO_TERM_FLASHCARDS,
  ].map((c) => ({
    ...c,
    tags: [...c.tags],
    fsrs: createFreshFlashcardFsrs(c.fsrs.difficultyScore, now),
  }));

  const formulas: FormulaItem[] = MATH2_FORMULAS.map((f) => ({ ...f }));
  const longSentences: LongSentenceItem[] = ENG1_LONG_SENTENCES.map((s) => ({
    ...s,
    clauseBreakdown: [...s.clauseBreakdown],
    scoringPoints: [...s.scoringPoints],
  }));
  const essayTemplates: EssayTemplateItem[] = ENG1_ESSAY_TEMPLATES.map((t) => ({
    ...t,
    structure: [...t.structure],
    highScoreSentences: [...t.highScoreSentences],
  }));

  return {
    revision: OFFICIAL_CATALOG_REVISION,
    courses,
    nodes,
    questions,
    flashcards,
    formulas,
    longSentences,
    essayTemplates,
  };
}

/**
 * Generates a realistic, deterministic 60-day progressive demo heatmap history
 * (ONLY used inside explicit `createDemoStudyState()`).
 */
function buildSixtyDayHeatmap(now: Date): Record<string, HeatmapDayEntry> {
  const history: Record<string, HeatmapDayEntry> = {};

  for (let offset = -59; offset <= -1; offset += 1) {
    const dayIndex = offset + 59; // 0 (oldest) .. 58 (yesterday)
    const dateKey = offsetDateKey(offset, now);
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const weekday = dt.getDay(); // 0=Sun .. 6=Sat

    const wave = ((dayIndex * 17 + 13) % 11) - 5; // -5..+5

    if (dayIndex === 6 || dayIndex === 19) {
      history[dateKey] = {
        focusMinutes: 25,
        tasksDone: 1,
        quizzesDone: 0,
        vocabDone: 12,
        breakages: 0,
      };
      continue;
    }

    const progressRatio = dayIndex / 58;
    const weekendBoost = weekday === 0 || weekday === 6 ? 25 : 0;
    const focusMinutes = Math.max(
      45,
      Math.min(285, Math.round(92 + progressRatio * 118 + weekendBoost + wave * 6))
    );
    const tasksDone = Math.max(2, Math.min(6, Math.round(focusMinutes / 42)));
    const vocabDone = Math.max(
      14,
      Math.min(52, Math.round(18 + progressRatio * 20 + (wave % 4) * 3))
    );
    const quizzesDone =
      weekday === 0 ? 2 : dayIndex % 3 === 0 || dayIndex >= 46 ? 1 : 0;
    const breakages = dayIndex === 12 || dayIndex === 31 ? 1 : 0;

    history[dateKey] = {
      focusMinutes,
      tasksDone,
      quizzesDone,
      vocabDone,
      breakages,
    };
  }

  history[offsetDateKey(0, now)] = {
    focusMinutes: 0,
    tasksDone: 0,
    quizzesDone: 0,
    vocabDone: 0,
    breakages: 0,
  };

  return history;
}

/**
 * NEW DEFAULT: Clean formal zero-start study profile.
 * Preserves 100% of the official resource library (courses, 38 nodes, full question
 * pool, 269 flashcards, 56 formulas, 32 long sentences, 8 essay templates) with ZERO
 * fabricated study history, streaks, mistakes, exam reports, or fake overdue tasks.
 */
export function createFreshFormalStudyState(now: Date = new Date()): StudyAppState {
  const today = offsetDateKey(0, now);
  const catalog = getOfficialCatalogResources(now);

  const studentProfile: StudentProfile = {
    name: '林青禾',
    school: '西南大学',
    major: '农学与生物科学方向',
    grade: '本科大三',
    motto: '目标南京大学生物学，数二英一筑根基；学必有测，测必闭环。',
    streakDays: 0,
    disciplineScore: 100,
    targetUniversity: '南京大学',
    targetMajor: '生物学',
    examTargetDate: '2027-12-18',
    examCohort: '28 考研',
    studyStage: 'foundation',
  };

  // Fresh starter tasks for today only: all pending, actualMinutes=0, zero fake overdue tasks
  const tasks: StudyTask[] = [
    {
      id: 'task-starter-1',
      date: today,
      category: 'new_learn',
      status: 'pending',
      plannedMinutes: 45,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-1',
      title: '首日启航：函数极限与连续核心概念精学',
      description:
        '精读泰勒展开与等价无穷小使用边界，完成后发起首次随堂验真建立个人 FSRS 基线。',
      priority: 1,
      scheduledSlot: '08:30-09:15',
    },
    {
      id: 'task-starter-2',
      date: today,
      category: 'new_learn',
      status: 'pending',
      plannedMinutes: 40,
      actualMinutes: 0,
      courseId: 'course-eng1',
      nodeId: 'node-e1-1',
      title: '首日启航：考研英语一高频核心词与熟词僻义入门',
      description:
        '在闪卡记忆舱完成今日晨读背词契约，并建立个人词汇 FSRS 间隔曲线。',
      priority: 1,
      scheduledSlot: '14:00-14:40',
    },
    {
      id: 'task-starter-3',
      date: today,
      category: 'practice',
      status: 'pending',
      plannedMinutes: 35,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-2',
      title: '基础热身：导数与微分定义随堂检测',
      description:
        '动手在演草纸完成基础求导训练，记录真实薄弱点进入个人错题本。',
      priority: 2,
      scheduledSlot: '15:00-15:35',
    },
    {
      id: 'task-starter-4',
      date: today,
      category: 'new_learn',
      status: 'pending',
      plannedMinutes: 30,
      actualMinutes: 0,
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-1',
      title: '专业课摸底：蛋白质结构与功能核心考纲梳理',
      description:
        '熟悉南京大学生物学专业课知识框架，为后续系统精读做好铺垫。',
      priority: 2,
      scheduledSlot: '19:00-19:30',
    },
  ];

  return {
    version: 4,
    profileMode: 'formal',
    catalogRevision: OFFICIAL_CATALOG_REVISION,
    onboardingCompleted: false,
    hostsBlockActive: false,
    theme: 'light',
    dashboardMode: 'full',
    render3dEnabled: true,
    greenhouseViewMode: '2d',
    studentProfile,
    courses: catalog.courses,
    nodes: catalog.nodes,
    tasks,
    questions: catalog.questions,
    mistakes: [],
    examReports: [],
    fullMockReports: [],
    distractionLogs: [],
    breakageLogs: [],
    dailyStats: [],
    flashcards: catalog.flashcards,
    formulas: catalog.formulas,
    longSentences: catalog.longSentences,
    essayTemplates: catalog.essayTemplates,
    dailyVocabGoal: 30,
    vocabReviewedToday: 0,
    heatmapHistory: {},
    ambientSound: 'off',
    ambientVolume: 0.45,
    supervision: createDefaultSupervisionConfig(),
    aiConfig: createDefaultAiConfig(),
    webhookConfig: createDefaultWebhookConfig(), // STRICTLY enabled: false
    webhookLogs: [],
    dailyContract: createDefaultDailyContractConfig(),
    cloudSyncConfig: createDefaultCloudSyncConfig(),
    focus: createInitialFocusState(),
    activeQuiz: null,
    examLockQuiz: null,
    lastSyncedAt: now.toISOString(),
  };
}

/**
 * EXPLICIT OPT-IN DEMO PROFILE: Rich showcase archive with 60-day heatmap,
 * 28-day streak, 8 curated sample mistakes, 4 historical exam reports,
 * 102.5 Math II mock report, staggered mastery/FSRS states, and webhook disabled.
 */
export function createDemoStudyState(now: Date = new Date()): StudyAppState {
  const today = offsetDateKey(0, now);
  const yesterday = offsetDateKey(-1, now);
  const tomorrow = offsetDateKey(1, now);
  const dayPlus2 = offsetDateKey(2, now);
  const catalog = getOfficialCatalogResources(now);

  const studentProfile: StudentProfile = {
    name: '林青禾',
    school: '西南大学',
    major: '农学与生物科学方向',
    grade: '本科大三',
    motto: '目标南京大学生物学，数二英一筑根基；学必有测，测必闭环。',
    streakDays: 28,
    disciplineScore: 95,
    targetUniversity: '南京大学',
    targetMajor: '生物学',
    examTargetDate: '2027-12-18',
    examCohort: '28 考研',
    studyStage: 'foundation',
  };

  const nodes: KnowledgeNode[] = [
    ...MATH2_NODES.map((n) => ({ ...n, fsrs: { ...n.fsrs } })),
    ...ENG1_NODES.map((n) => ({ ...n, fsrs: { ...n.fsrs } })),
    ...NJU_BIO_NODES.map((n) => ({ ...n, fsrs: { ...n.fsrs } })),
    ...POLITICS_NODES.map((n) => ({ ...n, fsrs: { ...n.fsrs } })),
  ];

  // Calibrate 2 overdue/relearning core nodes so live FSRS retrievability starts below 70%
  // in demo mode to showcase the FSRS Memory Rescue alert bar.
  for (const node of nodes) {
    if (node.id === 'node-m2-6') {
      node.fsrs = {
        ...node.fsrs,
        stability: 0.9,
        lastReviewedAt: offsetIso(-6, 0, now),
        nextReviewAt: offsetIso(-1, -4, now),
        reps: Math.max(2, node.fsrs.reps),
        lapses: Math.max(1, node.fsrs.lapses),
        state: 'relearning',
      };
    } else if (node.id === 'node-bio-2') {
      node.fsrs = {
        ...node.fsrs,
        stability: 1.0,
        lastReviewedAt: offsetIso(-5, -6, now),
        nextReviewAt: offsetIso(-1, 0, now),
        reps: Math.max(2, node.fsrs.reps),
        lapses: Math.max(1, node.fsrs.lapses),
        state: 'relearning',
      };
    }
  }

  const flashcards: FlashcardItem[] = [
    ...ENG1_VOCAB_FLASHCARDS.map((c) => ({ ...c, fsrs: { ...c.fsrs } })),
    ...MATH2_FORMULA_FLASHCARDS.map((c) => ({ ...c, fsrs: { ...c.fsrs } })),
    ...BIO_TERM_FLASHCARDS.map((c) => ({ ...c, fsrs: { ...c.fsrs } })),
  ];

  let calibratedRescueCards = 0;
  for (const card of flashcards) {
    if (
      card.deck === 'english_vocab' &&
      card.fsrs.state === 'relearning' &&
      calibratedRescueCards < 4
    ) {
      card.fsrs = {
        ...card.fsrs,
        stability: 0.85 + calibratedRescueCards * 0.08,
        lastReviewedAt: offsetIso(-6, -calibratedRescueCards * 2, now),
        nextReviewAt: offsetIso(-1, -(calibratedRescueCards + 1), now),
        reps: Math.max(2, card.fsrs.reps),
        lapses: Math.max(1, card.fsrs.lapses),
      };
      calibratedRescueCards += 1;
    }
  }

  // Curated 8 cross-subject sample mistakes (4 Math II + 2 English I + 2 NJU Biology)
  const mistakes: MistakeItem[] = [
    {
      id: 'mistake-seed-1',
      questionId: 'q-m2-1',
      courseId: 'course-math2',
      nodeId: 'node-m2-1',
      wrongAnswer: 'A',
      errorTag: '计算失误',
      aiDiagnosis:
        '加减项中直接将 $\\tan x$ 与 $\\sin x$ 替换为 $x$ 导致主部相消误得 $0$；遇到 $0/0$ 差式务必展开泰勒至 $x^3$ 阶或提取公因式 $\\sin x$。',
      wrongCount: 3,
      resolved: false,
      lastWrongAt: offsetIso(-1, -5, now),
      nextReviewAt: offsetIso(0, 2, now),
    },
    {
      id: 'mistake-seed-2',
      questionId: 'q-m2-11',
      courseId: 'course-math2',
      nodeId: 'node-m2-3',
      wrongAnswer: 'B',
      errorTag: '思路卡壳',
      aiDiagnosis:
        '构造罗尔定理辅助函数时把积分因子指数符号写反（误设 $e^{-2x}f(x)$）。牢记 $f\'(x)+g(x)f(x)=0$ 对应辅助函数 $F(x)=e^{\\int g(x)\\mathrm{d}x}f(x)$。',
      wrongCount: 2,
      resolved: false,
      lastWrongAt: offsetIso(-2, -3, now),
      nextReviewAt: offsetIso(0, 4, now),
    },
    {
      id: 'mistake-seed-3',
      questionId: 'q-m2-26',
      courseId: 'course-math2',
      nodeId: 'node-m2-6',
      wrongAnswer: 'B',
      errorTag: '审题漏条件',
      aiDiagnosis:
        '未核验特征方程 $r^2-4r+4=(r-2)^2=0$ 为二重根，特解只乘了一次 $x$。二阶常系数非齐次特解设法第一步必查重根次数 $k$！',
      wrongCount: 2,
      resolved: false,
      lastWrongAt: offsetIso(-3, -6, now),
      nextReviewAt: offsetIso(1, 0, now),
    },
    {
      id: 'mistake-seed-4',
      questionId: 'q-m2-56',
      courseId: 'course-math2',
      nodeId: 'node-m2-12',
      wrongAnswer: 'A',
      errorTag: '公式忘背',
      aiDiagnosis:
        '伴随矩阵特征值公式 $\\lambda(A^*)=\\frac{|A|}{\\lambda_i}$ 遗漏负号，先算 $|A|=1\\times 2\\times(-3)=-6$ 再逐项加 $2$ 求积。',
      wrongCount: 1,
      resolved: false,
      lastWrongAt: offsetIso(-4, -2, now),
      nextReviewAt: offsetIso(1, 3, now),
    },
    {
      id: 'mistake-seed-5',
      questionId: 'q-e1-2',
      courseId: 'course-eng1',
      nodeId: 'node-e1-3',
      wrongAnswer: 'A',
      errorTag: '词汇辨析',
      aiDiagnosis:
        '把考研高频熟词/短语 "rubber-stamp"（走过场地机械批准）误看成严格审查；解题时需结合第 3 段上下文中医生对 AI 警告盲从的批评语气定位词义。',
      wrongCount: 2,
      resolved: false,
      lastWrongAt: offsetIso(-1, -8, now),
      nextReviewAt: offsetIso(0, 6, now),
    },
    {
      id: 'mistake-seed-6',
      questionId: 'q-e1-31',
      courseId: 'course-eng1',
      nodeId: 'node-e1-2',
      wrongAnswer: 'A',
      errorTag: '长难句拆解',
      aiDiagnosis:
        '误把双逗号隔开的非限制性定语从句当成主句主干，忽略了全句真正的 "What makes ... is not ..., but ..." 强调对比结构。',
      wrongCount: 2,
      resolved: false,
      lastWrongAt: offsetIso(-2, -7, now),
      nextReviewAt: offsetIso(0, 8, now),
    },
    {
      id: 'mistake-seed-7',
      questionId: 'q-bio-4',
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-2',
      wrongAnswer: 'B',
      errorTag: '概念混淆',
      aiDiagnosis:
        '混淆竞争性抑制与非竞争性抑制的动力学特征：竞争性抑制提高表观 $K_m^{\\text{app}}$ 但不改变 $V_{\\max}$（高浓度底物可竞争逆转），非竞争性抑制则降低 $V_{\\max}$ 且 $K_m$ 不变。',
      wrongCount: 2,
      resolved: false,
      lastWrongAt: offsetIso(-3, -4, now),
      nextReviewAt: offsetIso(1, 2, now),
    },
    {
      id: 'mistake-seed-8',
      questionId: 'q-bio-10',
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-4',
      wrongAnswer: 'A',
      errorTag: '记忆模糊',
      aiDiagnosis:
        '复合物 II（琥珀酸脱氢酶）既是 TCA 循环唯一膜结合酶，也是呼吸链中唯一不跨膜泵送 $\\text{H}^+$ 的复合物（因此 $\\text{FADH}_2$ 仅产生约 $1.5\\text{ ATP}$）。',
      wrongCount: 1,
      resolved: false,
      lastWrongAt: offsetIso(-5, -3, now),
      nextReviewAt: offsetIso(2, 0, now),
    },
  ];

  const tasks: StudyTask[] = [
    {
      id: 'task-overdue-1',
      date: yesterday,
      category: 'review',
      status: 'overdue',
      plannedMinutes: 30,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-6',
      title: '逾期复习：微分方程特征根与特解设法',
      description: '重点排查二重根 $x^2 e^{\\lambda x}$ 特解遗漏与一阶线性积分因子公式。',
      priority: 1,
      scheduledSlot: '19:30-20:00',
    },
    {
      id: 'task-today-1',
      date: today,
      category: 'mistake',
      status: 'pending',
      plannedMinutes: 30,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-1',
      title: '错题攻克：函数极限与泰勒展开加减项替换',
      description: '独立演草重算 $\\lim_{x\\to 0}\\frac{\\tan x - \\sin x}{x^3}$ 及 3 道变式题。',
      priority: 1,
      scheduledSlot: '08:30-09:00',
    },
    {
      id: 'task-today-2',
      date: today,
      category: 'new_learn',
      status: 'pending',
      plannedMinutes: 45,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-3',
      title: '新知精学：中值定理与辅助函数构造通法',
      description: '精学罗尔/拉格朗日/柯西定理构造模板，完成后触发随堂验真。',
      priority: 1,
      scheduledSlot: '09:05-09:50',
    },
    {
      id: 'task-today-3',
      date: today,
      category: 'practice',
      status: 'pending',
      plannedMinutes: 35,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-4',
      title: '随堂刷题：不定积分换元与分部积分提速',
      description: '按考研步骤分规范书写演草过程，要求正确率 ≥ 80%。',
      priority: 1,
      scheduledSlot: '10:00-10:35',
    },
    {
      id: 'task-today-4',
      date: today,
      category: 'review',
      status: 'pending',
      plannedMinutes: 40,
      actualMinutes: 0,
      courseId: 'course-eng1',
      nodeId: 'node-e1-3',
      title: 'FSRS 间隔复习：英语一阅读细节定位与同义替换',
      description: '精读临床 AI 伦理与表观遗传两篇外刊模拟文，攻克熟词僻义。',
      priority: 1,
      scheduledSlot: '14:00-14:40',
    },
    {
      id: 'task-today-5',
      date: today,
      category: 'practice',
      status: 'pending',
      plannedMinutes: 35,
      actualMinutes: 0,
      courseId: 'course-eng1',
      nodeId: 'node-e1-2',
      title: '随堂刷题：长难句主干剥离与英译汉采分点',
      description: '完成 5 句嵌套定语/主语从句拆解，核对拆分重组译文。',
      priority: 2,
      scheduledSlot: '14:50-15:25',
    },
    {
      id: 'task-today-6',
      date: today,
      category: 'review',
      status: 'pending',
      plannedMinutes: 25,
      actualMinutes: 0,
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-2',
      title: 'FSRS 间隔复习：米氏方程与四种酶抑制剂辨析',
      description: '默写双倒数 Lineweaver-Burk 图线变化规律并做 1 轮费曼口述。',
      priority: 2,
      scheduledSlot: '19:00-19:25',
    },
    {
      id: 'task-tmr-1',
      date: tomorrow,
      category: 'new_learn',
      status: 'pending',
      plannedMinutes: 45,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-12',
      title: '新知精学：特征值特征向量与实对称矩阵正交对角化',
      description: '打通线代压轴大题核心链路，结合伴随矩阵错题复测。',
      priority: 1,
      scheduledSlot: '08:30-09:15',
    },
    {
      id: 'task-tmr-2',
      date: tomorrow,
      category: 'practice',
      status: 'pending',
      plannedMinutes: 40,
      actualMinutes: 0,
      courseId: 'course-eng1',
      nodeId: 'node-e1-8',
      title: '随堂刷题：图画/图表大作文五档高分框架仿写',
      description: '套用科技双刃剑模板写出 180 词实战草稿，检查逻辑衔接。',
      priority: 2,
      scheduledSlot: '14:00-14:40',
    },
    {
      id: 'task-day2-1',
      date: dayPlus2,
      category: 'review',
      status: 'pending',
      plannedMinutes: 30,
      actualMinutes: 0,
      courseId: 'course-nju-bio',
      nodeId: 'node-bio-4',
      title: 'FSRS 间隔复习：呼吸链电子传递与氧化磷酸化偶联',
      description: '梳理复合物 I-IV 质子泵送与解偶联剂作用位点。',
      priority: 2,
      scheduledSlot: '19:00-19:30',
    },
    {
      id: 'task-day2-2',
      date: dayPlus2,
      category: 'review',
      status: 'pending',
      plannedMinutes: 15,
      actualMinutes: 0,
      courseId: 'course-politics',
      nodeId: 'node-pol-1',
      title: '基础占位轻读：马原唯物论核心概念速览',
      description: '基础阶段保持 5% 轻量熟悉，不抢占数二/英一黄金时段。',
      priority: 3,
      scheduledSlot: '21:15-21:30',
    },
  ];

  const examReports: ExamReport[] = [
    {
      id: 'report-hist-4',
      mode: 'monthly',
      title: '第 2 月全科阶段达标模拟（28 考研）',
      date: offsetDateKey(-4, now),
      createdAt: offsetIso(-4, -3, now),
      totalQuestions: 12,
      correctCount: 10,
      score: 86,
      passed: true,
      passThreshold: 80,
      durationSeconds: 2040,
      courseBreakdown: [
        { courseId: 'course-math2', courseName: '考研数学二', score: 84, total: 5, correct: 4 },
        { courseId: 'course-eng1', courseName: '考研英语一', score: 88, total: 4, correct: 4 },
        { courseId: 'course-nju-bio', courseName: '南大生物学专业课', score: 86, total: 2, correct: 2 },
        { courseId: 'course-politics', courseName: '考研政治', score: 90, total: 1, correct: 1 },
      ],
      weakNodeIds: ['node-m2-12', 'node-bio-4'],
      aiSummary:
        '全科均分跃升至 86 分（较起跑摸底 +18 分），四科全部站稳 80 分达标线！数学二中值定理与不定积分准确率明显提速，英语一阅读同义替换接近满分，接下来聚焦线代伴随矩阵特征值与生化氧化磷酸化细节。',
      planAdjustments: [
        '各科均衡达标，维持基础阶段「数二 45% + 英一 35% + 南大生物 15% + 政治 5%」黄金配比',
        '针对剩余 2 个薄弱节点已自动加入 FSRS 间隔加固与错题重测队列',
      ],
    },
    {
      id: 'report-hist-3',
      mode: 'weekly',
      title: '第 6 周综合周测（60/30/10 闭环）',
      date: offsetDateKey(-14, now),
      createdAt: offsetIso(-14, -4, now),
      totalQuestions: 10,
      correctCount: 8,
      score: 82,
      passed: true,
      passThreshold: 80,
      durationSeconds: 1860,
      courseBreakdown: [
        { courseId: 'course-math2', courseName: '考研数学二', score: 79, total: 5, correct: 4 },
        { courseId: 'course-eng1', courseName: '考研英语一', score: 85, total: 3, correct: 3 },
        { courseId: 'course-nju-bio', courseName: '南大生物学专业课', score: 83, total: 2, correct: 1 },
      ],
      weakNodeIds: ['node-m2-3', 'node-m2-6', 'node-bio-2'],
      aiSummary:
        '首次站上 82 分达标线！英语一长难句拆解失误显著减少，数学二微积分主干成型，但在二阶微分方程特解重数判定与米氏酶抑制剂图谱辨析上仍有 2 处扣分。',
      planAdjustments: [
        '已将「微分方程求解」「酶促反应动力学」插入次日定向错题攻坚任务',
        '启动每周一次费曼苏格拉底口述复盘，压缩“懂但写不全”的步骤失分',
      ],
    },
    {
      id: 'report-hist-2',
      mode: 'monthly',
      title: '首月 28 考研全科诊断模拟',
      date: offsetDateKey(-28, now),
      createdAt: offsetIso(-28, -5, now),
      totalQuestions: 12,
      correctCount: 9,
      score: 76,
      passed: false,
      passThreshold: 80,
      durationSeconds: 2280,
      courseBreakdown: [
        { courseId: 'course-math2', courseName: '考研数学二', score: 70, total: 5, correct: 3 },
        { courseId: 'course-eng1', courseName: '考研英语一', score: 80, total: 4, correct: 3 },
        { courseId: 'course-nju-bio', courseName: '南大生物学专业课', score: 78, total: 2, correct: 2 },
        { courseId: 'course-politics', courseName: '考研政治', score: 80, total: 1, correct: 1 },
      ],
      weakNodeIds: ['node-m2-1', 'node-m2-3', 'node-e1-2'],
      aiSummary:
        '较首次摸底提升 8 分至 76 分，英语一率先达到 80 分线；数学二（70%）主要失分在泰勒展开加减项替换和中值定理辅助函数构造，需继续加大演草纸动笔量。',
      planAdjustments: [
        '《考研数学二》得分低于 80%，基础阶段排期权重锁定 1.50x 优先排课',
        '每日新增 30 张 FSRS 闪卡（英一熟词僻义 + 数二核心公式）形成晨间记忆闭环',
      ],
    },
    {
      id: 'report-hist-1',
      mode: 'weekly',
      title: '起跑摸底周测（28 考研基线评估）',
      date: offsetDateKey(-42, now),
      createdAt: offsetIso(-42, -6, now),
      totalQuestions: 10,
      correctCount: 7,
      score: 68,
      passed: false,
      passThreshold: 80,
      durationSeconds: 2100,
      courseBreakdown: [
        { courseId: 'course-math2', courseName: '考研数学二', score: 60, total: 5, correct: 3 },
        { courseId: 'course-eng1', courseName: '考研英语一', score: 75, total: 3, correct: 2 },
        { courseId: 'course-nju-bio', courseName: '南大生物学专业课', score: 72, total: 2, correct: 2 },
      ],
      weakNodeIds: ['node-m2-1', 'node-m2-4', 'node-e1-1', 'node-e1-3'],
      aiSummary:
        '起跑基线摸底 68 分：暴露出高数极限等价替换陷阱、英语一熟词僻义生疏以及南大生化名词解释不规范三大核心痛点，已建立 28 考研个人 FSRS 遗忘曲线档案。',
      planAdjustments: [
        '开启 Lv.3 全屏随堂考锁屏（30 秒严管宽限），阻断碎片娱乐切换',
        '锁定每日 240 分钟核心专注预算，优先清零数学二极限与积分基础节点',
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
      timestamp: offsetIso(-3, -6, now),
      appName: 'Steam',
      windowTitle: 'Steam 游戏库 - 准备启动游戏',
      durationSeconds: 31,
      severity: 'intervened',
      actionTaken: '强自律桌面督学：已拦截并拉回数学二演算任务',
      resolved: true,
    },
  ];

  const heatmapHistory = buildSixtyDayHeatmap(now);

  const recentQuizScores: Array<number | null> = [81, 83, null, 86, 82, 85, null];
  const recentDistractions = [2, 1, 1, 0, 1, 1, 0];
  const dailyStats: DailyStat[] = [-6, -5, -4, -3, -2, -1, 0].map((offset, idx) => {
    const dKey = offsetDateKey(offset, now);
    const hm = heatmapHistory[dKey];
    return {
      date: dKey,
      focusMinutes: hm ? hm.focusMinutes : 0,
      targetMinutes: 240,
      tasksCompleted: hm ? hm.tasksDone : 0,
      tasksPlanned: offset === 0 ? 6 : 5,
      distractionCount: recentDistractions[idx],
      distractionMinutes: recentDistractions[idx] * 2,
      quizAvgScore: recentQuizScores[idx],
      masteryDelta:
        offset === 0
          ? 0
          : Math.max(1, Math.min(4, Math.round((hm?.tasksDone || 2) * 0.7))),
    };
  });

  const fullMockReports: FullMockExamReport[] = [
    {
      id: 'fmock-seed-1',
      subject: 'math2_150',
      title: '考研数学二全真模拟 · 摸底基线卷（150 分 · 180 分钟）',
      completedAt: offsetIso(-10, -2, now),
      durationUsedMinutes: 168,
      scaledScore: 102.5,
      maxScore: 150,
      passLine: 90,
      safeLine: 115,
      sectionScores: [
        {
          label: '第一部分 · 单选题',
          earned: 36.5,
          total: 50,
          accuracy: 73,
        },
        {
          label: '第二部分 · 多选与概念辨析',
          earned: 21,
          total: 30,
          accuracy: 70,
        },
        {
          label: '第三部分 · 综合解答与证明',
          earned: 45,
          total: 70,
          accuracy: 64,
        },
      ],
      njuGapSummary:
        '已站稳南京大学生物学考研数学二复试线（90 分，高出 12.5 分），距离稳进线（115 分）尚差 12.5 分；优先突破「第三部分 · 综合解答与证明」与 Top-3 提分专题，即可有力支撑初试总分 375+ 稳进目标。',
      topRoiTopics: [
        '中值定理与导数应用（可提分 +11.2）',
        '不定积分方法（可提分 +8.8）',
        '特征值与二次型（可提分 +7.5）',
      ],
    },
  ];

  return {
    version: 4,
    profileMode: 'demo',
    catalogRevision: OFFICIAL_CATALOG_REVISION,
    onboardingCompleted: true,
    hostsBlockActive: false,
    theme: 'light',
    dashboardMode: 'full',
    render3dEnabled: true,
    greenhouseViewMode: '2d',
    studentProfile,
    courses: catalog.courses,
    nodes,
    tasks,
    questions: catalog.questions,
    mistakes,
    examReports,
    fullMockReports,
    distractionLogs,
    breakageLogs: [],
    dailyStats,
    flashcards,
    formulas: catalog.formulas,
    longSentences: catalog.longSentences,
    essayTemplates: catalog.essayTemplates,
    dailyVocabGoal: 30,
    vocabReviewedToday: 0,
    heatmapHistory,
    ambientSound: 'off',
    ambientVolume: 0.45,
    supervision: createDefaultSupervisionConfig(),
    aiConfig: createDefaultAiConfig(),
    webhookConfig: createDefaultWebhookConfig(), // STRICTLY enabled: false
    webhookLogs: [],
    dailyContract: createDefaultDailyContractConfig(),
    cloudSyncConfig: createDefaultCloudSyncConfig(),
    focus: createInitialFocusState(),
    activeQuiz: null,
    examLockQuiz: null,
    lastSyncedAt: now.toISOString(),
  };
}

/**
 * Default initial state factory — returns a clean formal zero-start profile.
 */
export function createInitialStudyState(now: Date = new Date()): StudyAppState {
  return createFreshFormalStudyState(now);
}

// Backward-compatible alias used across storage.ts and useStudyStore.tsx
export const createSeedData = createInitialStudyState;
