import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BatteryCharging,
  BookOpenText,
  Books,
  Brain,
  Calculator,
  CalendarBlank,
  Cards,
  ChartLineUp,
  ChartPolar,
  Check,
  CheckCircle,
  ClockCountdown,
  ClockCounterClockwise,
  CloudCheck,
  Compass,
  Cpu,
  Cube,
  DeviceMobileCamera,
  Eye,
  FilePdf,
  FirstAidKit,
  Flask,
  FolderSimple,
  GlobeHemisphereWest,
  Headphones,
  ImageSquare,
  Keyboard,
  LockKey,
  MagnifyingGlass,
  MicrophoneStage,
  MonitorPlay,
  Package,
  PenNib,
  Plant,
  Printer,
  PuzzlePiece,
  Scissors,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sparkle,
  TerminalWindow,
  Timer,
  Translate,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import { CURRENT_APP_VERSION } from '../../services/updateChecker';
import { useStudyStore } from '../../store/useStudyStore';
import type { ActiveRoute } from '../../types';

export type AppRoute = ActiveRoute;

export interface QuickstartGuideModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateToRoute: (route: AppRoute, settingsAnchor?: string) => void;
}

type GuideCategory =
  | 'all'
  | 'daily'
  | 'discipline'
  | 'ai_vault'
  | 'exam_mistake'
  | 'backup_sync';

type ChecklistStepId =
  | 'ai_engine'
  | 'flashcards'
  | 'focus_session'
  | 'local_vault'
  | 'exam_center'
  | 'safety_hotkey';

interface ChecklistStepItem {
  id: ChecklistStepId;
  order: number;
  title: string;
  description: string;
  optional?: boolean;
  autoDone: boolean;
  manualPrimaryToggle?: boolean;
  ctaLabel: string;
  route: AppRoute;
  settingsAnchor?: string;
}

interface ShortcutChip {
  keyText?: string;
  label: string;
}

interface PlaybookCardItem {
  id: string;
  category: Exclude<GuideCategory, 'all'>;
  categoryLabel: string;
  title: string;
  description: string;
  icon: React.ComponentType<{
    size?: number;
    weight?: 'regular' | 'duotone' | 'bold' | 'fill';
    className?: string;
  }>;
  shortcuts?: ShortcutChip[];
  route: AppRoute;
  settingsAnchor?: string;
  actionEvent?: string;
  externalHref?: string;
  desktopFallbackHref?: string;
  ctaLabel?: string;
}

const MANUAL_CHECKS_STORAGE_KEY = 'qh_quickstart_manual_checks_v1';

const CATEGORY_TABS: Array<{ id: GuideCategory; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'daily', label: '每日必用' },
  { id: 'discipline', label: '防摸鱼与救命' },
  { id: 'ai_vault', label: 'AI 与本地资料' },
  { id: 'exam_mistake', label: '刷题与错题' },
  { id: 'backup_sync', label: '备份与云同步' },
];

function loadManualChecks(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MANUAL_CHECKS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'boolean') {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveManualChecks(checks: Record<string, boolean>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MANUAL_CHECKS_STORAGE_KEY, JSON.stringify(checks));
  } catch {
    // Ignore storage restrictions in private mode
  }
}

export const QuickstartGuideModal: React.FC<QuickstartGuideModalProps> = ({
  open,
  onClose,
  onNavigateToRoute,
}) => {
  const { state, isElectron, todayWorkload, platform, exportPreExamBooklet, setFirstLessonActive, setFirstWeekGuide } =
    useStudyStore();
  const [activeCategory, setActiveCategory] = useState<GuideCategory>('all');
  const [manualChecks, setManualChecks] = useState<Record<string, boolean>>(() =>
    loadManualChecks()
  );

  const isMac =
    platform === 'darwin' ||
    (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform));
  const escapeHotkey = isMac ? 'Cmd+Shift+Alt+E' : 'Ctrl+Shift+Alt+E';
  const snipHotkey = isMac ? '⌘+Shift+Option+Q' : 'Alt+Shift+Q';
  const searchHotkey = isMac ? '⌘K' : 'Ctrl+K';
  const pasteHotkey = isMac ? '⌘V' : 'Ctrl+V';

  // Close cleanly on Escape
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const toggleManualCheck = (stepId: ChecklistStepId) => {
    setManualChecks((prev) => {
      const next = { ...prev, [stepId]: !prev[stepId] };
      saveManualChecks(next);
      return next;
    });
  };

  const hasAnyFlashcardReps = useMemo(
    () => state.flashcards.some((card) => (card.fsrs?.reps ?? 0) > 0),
    [state.flashcards]
  );

  const hasAnyHeatmapFocus = useMemo(
    () =>
      Object.values(state.heatmapHistory || {}).some(
        (day) => (day?.focusMinutes ?? 0) > 0
      ),
    [state.heatmapHistory]
  );

  const checklistSteps = useMemo<ChecklistStepItem[]>(() => {
    const aiReady =
      state.aiConfig.connectionStatus === 'connected' ||
      state.aiConfig.provider === 'gemini_cli';
    const flashcardDone = state.vocabReviewedToday > 0 || hasAnyFlashcardReps;
    const focusDone =
      state.focus.isActive ||
      state.focus.elapsedSeconds > 0 ||
      todayWorkload.completedMinutes > 0 ||
      hasAnyHeatmapFocus;
    const vaultDone = Boolean(
      state.localVaultPath && state.localVaultPath.trim().length > 0
    );
    const examDone =
      state.examReports.length > 0 ||
      state.fullMockReports.length > 0 ||
      state.mistakes.length > 0;

    return [
      {
        id: 'ai_engine',
        order: 1,
        title: '按需设置外部 AI 批改',
        description:
          '背词、计时和文字练习可直接使用。需要识别手写照片时，再配置支持图片的模型并开启图片批改。',
        optional: true,
        autoDone: aiReady,
        ctaLabel: '去一键配置 AI',
        route: 'settings',
        settingsAnchor: '#ai-engine-settings',
      },
      {
        id: 'flashcards',
        order: 2,
        title: '复习几张 FSRS 闪卡 / 试拼写默写',
        description:
          '空格翻面、数字 1 到 4 打分，也可切「拼写默写」逐字母纠错，或开「磨耳朵」自动连读。',
        autoDone: flashcardDone,
        ctaLabel: '去背闪卡',
        route: 'flashcards',
      },
      {
        id: 'focus_session',
        order: 3,
        title: '开启一次沉浸专注计时',
        description:
          '在今日督学点开始专注，自动记录真实学时；离开座位发呆超 5 分钟会自动暂停防虚高。',
        autoDone: focusDone,
        ctaLabel: '去极简开工',
        route: 'dashboard',
      },
      {
        id: 'local_vault',
        order: 4,
        title: '挂载电脑本地考研文件夹',
        description:
          '把存 PDF 讲义、真题和笔记的文件夹挂进来，软件内直接按章读讲义和出题，不改动原件。',
        optional: true,
        autoDone: vaultDone,
        ctaLabel: '去挂载目录',
        route: 'curriculum',
      },
      {
        id: 'exam_center',
        order: 5,
        title: '做 1 组随堂测 / 体验演草纸与扫码传题',
        description:
          '做题按 S 键拉开演草纸画板，纸上算好的大题还能用手机扫码直传电脑让 AI 批改。',
        autoDone: examDone,
        ctaLabel: '去测评中心',
        route: 'exam',
      },
      {
        id: 'safety_hotkey',
        order: 6,
        title: '牢记紧急逃生热键与演示档无损切换',
        description:
          '桌面锁屏遇急事按逃生热键立刻安全退出；切「演示档」前会自动留底，点顶部黄条一秒回到正式档。',
        autoDone: false,
        manualPrimaryToggle: true,
        ctaLabel: '看自律与档案',
        route: 'settings',
        settingsAnchor: '#profile-backup-settings',
      },
    ];
  }, [
    state.aiConfig.connectionStatus,
    state.aiConfig.provider,
    state.vocabReviewedToday,
    hasAnyFlashcardReps,
    state.focus.isActive,
    state.focus.elapsedSeconds,
    todayWorkload.completedMinutes,
    hasAnyHeatmapFocus,
    state.localVaultPath,
    state.examReports.length,
    state.fullMockReports.length,
    state.mistakes.length,
    escapeHotkey,
  ]);

  const completedStepCount = useMemo(
    () =>
      checklistSteps.filter((step) => step.autoDone || Boolean(manualChecks[step.id]))
        .length,
    [checklistSteps, manualChecks]
  );

  const progressPct = Math.round((completedStepCount / checklistSteps.length) * 100);

  const playbookCards = useMemo<PlaybookCardItem[]>(
    () => [
      {
        id: 'v41-ui-density-mode',
        category: 'daily',
        categoryLabel: '每日必用',
        title: '清爽日常模式 vs 全功能专业模式（v4.1）',
        description:
          '严守 6 项一级主导航零膨胀，在侧边栏底部或「督学与设置 → 档案与版本」一键切换界面密度：日常背词刷题可开「清爽日常模式」自动收起低频进阶实验室入口、专注今日计划/闪卡/刷题；需要深度复盘或 3D/实验分析时一键切回「全功能专业模式」。',
        icon: SlidersHorizontal,
        shortcuts: [{ label: '清爽日常 / 全功能专业 · 6 项主导航零膨胀' }],
        route: 'settings',
        settingsAnchor: '#profile-backup-settings',
        ctaLabel: '切换界面模式',
      },
      {
        id: 'daily-focus-contract',
        category: 'daily',
        categoryLabel: '每日必用',
        title: '极简开工与每日早晚契约',
        description:
          '每天打开先看「今日督学」，系统已经挑出眼下最该做的那一件事，点一下就能开始学，不用对着长清单发呆。早起背完设定数量的单词、晚上做完 1 组随堂测就能点亮早晚契约；想看全局安排时随时一键切回完整作战台。',
        icon: Compass,
        shortcuts: [
          { keyText: searchHotkey, label: '全局速查公式与词条' },
          { keyText: '?', label: '随时呼出本手册' },
        ],
        route: 'dashboard',
      },
      {
        id: 'daily-flashcard-flow',
        category: 'daily',
        categoryLabel: '每日必用',
        title: '闪卡键盘流、磨耳朵与拼写默写',
        description:
          '内置英一高频熟词僻义、数二核心公式和南大生物术语，按遗忘曲线自动安排下次复习时间。电脑上空格翻面、1 到 4 打分全程不碰鼠标；累了可以开「磨耳朵」自动朗读，想扎牢拼写就切到「拼写默写」逐字母标红纠错。',
        icon: Cards,
        shortcuts: [
          { keyText: 'Space', label: '翻面' },
          { keyText: '1-4', label: '记忆打分' },
          { keyText: 'R', label: '朗读发音' },
          { keyText: '←/→', label: '切换卡片' },
        ],
        route: 'flashcards',
      },
      {
        id: 'daily-anki-import',
        category: 'daily',
        categoryLabel: '每日必用',
        title: 'Anki 词包与自定义词表一键导入',
        description:
          '手里有现成的考研词库或 Anki 记忆包，直接在闪卡页点导入，把 .apkg、.tsv、.csv 或 .txt 拖进去就行。导入前会自动清理网页标签、过滤重复词条，不会覆盖你已经背过的复习记录。',
        icon: UploadSimple,
        shortcuts: [{ label: '支持 .apkg / .tsv / .csv / .txt 自动去重' }],
        route: 'flashcards',
      },
      {
        id: 'v29-greenhouse-booklet',
        category: 'daily',
        categoryLabel: '每日必用',
        title: '青禾植物温室 & 考前 A4 折叠小册',
        description:
          '每天真实专注、背词和复盘都会驱动温室里的「拟南芥」或「青禾水稻」沿 6 阶发育路线生长到结荚上岸，遗忘过多时还会提醒灌溉。考前可一键导出 A4 左右双栏折叠错题小册，沿中线虚线对折即可遮挡答案盲测。',
        icon: Plant,
        shortcuts: [{ label: '拟南芥 / 青禾水稻 6 阶生长 · A4 对折自测小册' }],
        route: 'dashboard',
      },
      {
        id: 'v30-terrarium-power-save',
        category: 'daily',
        categoryLabel: '每日必用',
        title: '3D 青禾生态缸与 2D 省电模式切换',
        description:
          '今日督学的植物温室支持在「2D 省电标本」与「3D 青禾生态缸」之间一键切换。用 Win11 集显轻薄本插电池刷题时，可在设置里开启「2D 极速省电降级」暂停全局 3D 渲染与微动画；切出标签页也会自动停帧省电。',
        icon: BatteryCharging,
        shortcuts: [{ label: '2D 极速省电降级 · 切页自动暂停 rAF' }],
        route: 'settings',
        settingsAnchor: '#render-3d-settings',
      },
      {
        id: 'v34-milestone-calendar-51w',
        category: 'daily',
        categoryLabel: '每日必用',
        title: '357 天 · 51 周备考里程碑周历（四阶段追踪）',
        description:
          '把今天到 28 考研初试拆成「基础夯实 W1–W18 / 强化突破 W19–W34 / 真题刷透 W35–W45 / 冲刺押题 W46–W51」共 51 周。系统自动对照真实专注时长与已掌握节点评估「超前 / 正常 / 滞后」，点击任意周次格即可看四科周目标与偏差处方。',
        icon: CalendarBlank,
        shortcuts: [{ label: '51 周四阶段进度 · 仪表盘直达学情周历' }],
        route: 'analytics',
        ctaLabel: '看 51 周周历',
      },
      {
        id: 'v310-weekly-coach',
        category: 'daily',
        categoryLabel: '每日必用',
        title: 'AI 每周复盘教练 + 下周计划补丁（v3.10）',
        description:
          '在「学情档案」一键聚合近 7 天真实学时、考场耗时黑洞、5 维错因 DNA 与 FSRS 遗忘风险 Top 5 考点，离线生成可执行的下周补弱计划补丁（可选外部 AI 润色文案）。支持展开预览、一键幂等应用到下周日程，以及随时一键无损撤回还原。',
        icon: Brain,
        shortcuts: [{ label: '7 日耗时/错因/遗忘 Top 5 · 补丁预览与一键撤回' }],
        route: 'analytics',
        ctaLabel: '打开每周教练',
      },
      {
        id: 'v35-weekly-report-png',
        category: 'daily',
        categoryLabel: '每日必用',
        title: '本周战报高颜值长图 PNG（一键发微信复盘）',
        description:
          '在今日督学顶栏或学情档案点「本周战报长图」，纯前端本地即时渲染 1080×1840 超清零水印植物学长图（支持草本浅色 / 深林夜间双主题），一图汇总本周专注时长、四科掌握度、青禾成长阶段与下周 Top-1 提分处方，一键复制图片发给哥哥或下载留档。',
        icon: ImageSquare,
        shortcuts: [{ label: '1080×1840 零水印 PNG · 草本浅色 / 深林夜间' }],
        route: 'analytics',
        ctaLabel: '生成本周战报',
      },
      {
        id: 'v39-cloze-recitation',
        category: 'daily',
        categoryLabel: '每日必用',
        title: '沉浸挖空带背 & 磨耳朵模式（v3.9）',
        description:
          '从闪卡页顶栏一键进入，打通南大生物核心卡、政治 5 大分析题框架、英语一 16 篇作文金句与数二公式结论 4 大背诵源。支持 L1 轻度 / L2 核心术语 / L3 全句盲背一键切档（自动保护公式不腰斩）、点空单独揭晓与 0.85×/1.0×/1.25× 语音跟读连播，背诵评分直写 FSRS。',
        icon: Headphones,
        shortcuts: [{ label: '4 大背诵源 · L1/L2/L3 挖空 · 语音连播回写 FSRS' }],
        route: 'flashcards',
        ctaLabel: '去挖空带背',
      },
      {
        id: 'v32-landing-showcase',
        category: 'daily',
        categoryLabel: '每日必用',
        title: '独立开源产品展示页 (landing.html)',
        description:
          '面向分享与 GitHub Pages 展示的独立植物精密风介绍页，内嵌 30 秒实机演示视频、511 精编题库、英语一全 100 分题型闭环、高数 2D/3D 双实验室与 10 套 Blender 3D 生物标本全景矩阵，以及 Windows 11 / macOS / 网页 PWA / 伴侣插件四端获取入口，不影响原工作台书签直达。',
        icon: GlobeHemisphereWest,
        shortcuts: [{ label: 'landing.html 独立入口 · 亮/暗深林双主题 · 四端直达' }],
        route: 'dashboard',
        externalHref: './landing.html',
        desktopFallbackHref: 'https://cqukeith.github.io/qinghe-study-os/landing.html',
        ctaLabel: '打开展示页',
      },
      {
        id: 'v310-guard-v2',
        category: 'discipline',
        categoryLabel: '防摸鱼与救命',
        title: 'Win11 防分心守卫 2.0：托盘保活、白名单独占与护眼提醒（v3.10）',
        description:
          '桌面端支持关闭主窗口最小化至系统托盘保活守护（右键托盘即可启停专注、显隐 HUD 或逃生解锁）；专注期可开启「白名单独占模式」拦住未知社交娱乐应用，同时仍按标题放行 B 站考研网课；番茄钟结束后右下角温和弹出 20-20-20 护眼补水提醒，考试与锁屏期严格静默绝不打断。',
        icon: Eye,
        shortcuts: [{ label: '托盘保活 · 白名单独占放行网课 · 20-20-20 护眼轻提醒' }],
        route: 'settings',
        settingsAnchor: '#supervision-settings',
        ctaLabel: '配置守卫 2.0',
      },
      {
        id: 'discipline-bilibili-whitelist',
        category: 'discipline',
        categoryLabel: '防摸鱼与救命',
        title: 'B站网课白名单，看课不误杀',
        description:
          '桌面端开启专注监控后，切去游戏或娱乐网站会提醒或拉回，但浏览器里看考研网课会智能放行。只要网页标题含「高数、武忠祥、唐迟、生物化学、网课」等白名单关键词就不拦截，还能自己把常看老师名字加进去。',
        icon: MonitorPlay,
        shortcuts: [{ label: '浏览器网课标题放行 · 独立游戏严格拦截' }],
        route: 'settings',
        settingsAnchor: '#supervision-settings',
      },
      {
        id: 'discipline-lv3-escape',
        category: 'discipline',
        categoryLabel: '防摸鱼与救命',
        title: 'Lv.3 随堂考锁屏与紧急逃生热键',
        description:
          '需要强自律时可以开到 Lv.3：偷玩超时会自动锁屏出几道考研题，答对达标才放行，多块显示器副屏也会一起遮住。万一有急事或遇到误锁，随时按下紧急逃生热键就能立刻安全解除锁屏，绝不会把电脑锁死。',
        icon: LockKey,
        shortcuts: [
          { keyText: 'Ctrl+Shift+Alt+E', label: 'Win11 逃生热键' },
          { keyText: 'Cmd+Shift+Alt+E', label: 'Mac 逃生热键' },
        ],
        route: 'settings',
        settingsAnchor: '#supervision-settings',
      },
      {
        id: 'discipline-idle-ambient',
        category: 'discipline',
        categoryLabel: '防摸鱼与救命',
        title: '空闲防挂机暂停与离线白噪音',
        description:
          '专注中途去接水、上厕所或发呆超过 5 分钟（可在设置里调整时长），计时器会自动暂停，保证每天统计的学时不掺水。宿舍太吵时点左下角「自习室」，雨声、图书馆和森林溪流全在本地合成，断网也能听。',
        icon: ClockCountdown,
        shortcuts: [{ label: '默认 5 分钟无操作自动暂停 · 4 种离线白噪音' }],
        route: 'settings',
        settingsAnchor: '#supervision-settings',
      },
      {
        id: 'v31-browser-companion',
        category: 'discipline',
        categoryLabel: '防摸鱼与救命',
        title: 'Chrome / Edge 网课伴侣插件',
        description:
          '配套浏览器扩展仅连本机 127.0.0.1 回环口与随机配对 Token，30 秒加载解压包即用。看 B 站或网课时点一下就把当前视频画面和时间戳链接存进对应知识点笔记；专注期免管理员权限、不改 hosts 也能自动拦截娱乐标签页。',
        icon: PuzzlePiece,
        shortcuts: [{ label: '127.0.0.1 本地配对 · 网课时间戳截图入笔记' }],
        route: 'settings',
        settingsAnchor: '#browser-extension-settings',
      },
      {
        id: 'v41-office-scan-pdf',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '.docx / .pptx 离线解析 & 扫描版 PDF 逐页转图识题（v4.1）',
        description:
          '课程导入与本地文件夹新增纯离线零依赖解析：Word (.docx) 自动提取标题层级与表格章节，PPT (.pptx) 按页提取标题、要点与讲稿备注并在 BM25 RAG 中精准标注「[课件名 · Slide X]」引用；遇到平均每页少于 25 字的扫描版 PDF 时自动弹窗逐页渲染白底高清 PNG 一键送入 AI 识题（图文拆题需配置多模态模型或本机 Gemini CLI）。',
        icon: FilePdf,
        shortcuts: [{ label: '.docx/.pptx 离线解析 · Slide 页码引用 · 扫描 PDF 转图识题' }],
        route: 'curriculum',
        ctaLabel: '去导入讲义',
      },
      {
        id: 'v34-gemini-cli-wizard',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '本机 Gemini CLI 一键智能配置（省钱推荐）',
        description:
          '强烈推荐学生首选！在「设置 → AI 引擎」切入「本机 Gemini CLI」，桌面端自动补全 macOS / Win11 环境变量防丢 PATH，并用 3 盏状态灯引导完成 Node.js 检查、一键白名单安装 @google/gemini-cli 与唤起终端 Google 登录，免 Key 零账单；还能开启「文字走免费 CLI · 拍照识图优先走 Gemini API」混合路由。',
        icon: TerminalWindow,
        shortcuts: [{ label: '省钱推荐 · Google 账号免费高额度 · 免 Key 零账单' }],
        route: 'settings',
        settingsAnchor: '#ai-engine-settings',
        ctaLabel: '去一键配置 CLI',
      },
      {
        id: 'ai-autoprobe-feynman',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '48 模型一键自动探通与流式费曼助教（极速/识图）',
        description:
          '需要高速响应或拍照批改演草纸时，可在「Gemini API / OpenAI 兼容」填入 Key 并点「一键自动探通」，自动跳过受限或拥堵模型锁定可用主力并配好同代容灾切换。看考点没懂时打开「费曼 AI 老师」，逐字流式追问并一键存成笔记或闪卡。',
        icon: Cpu,
        shortcuts: [{ label: '极速/识图 · 自动跳过 429/503 · 实时搜全部模型' }],
        route: 'settings',
        settingsAnchor: '#ai-engine-settings',
      },
      {
        id: 'ai-local-vault',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '电脑本地考研文件夹直连挂载',
        description:
          '把电脑里整理好的网课讲义、真题 PDF 和笔记目录挂进「课程与资料库」，最多支持 120 页 PDF 本地离线切分章节并直接出题练习。软件对原文件夹保持只读，导出笔记只写进单独的「青禾同步笔记」文件夹，不碰原文件。',
        icon: FolderSimple,
        shortcuts: [{ label: '离线读 PDF / MD / TXT · 绝不改动原件' }],
        route: 'curriculum',
      },
      {
        id: 'v29-bio-pathway-lab',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '南大生物代谢通路模拟器 & 实验设计 5 步训练',
        description:
          '在「课程与资料库 → 南大生物实验室」，可点选寡霉素、2,4-DNP、氰化物等 8 种经典抑制剂观察糖酵解、TCA 与氧化磷酸化的断路效应，支持限速酶挖空默写，以及按「假说→对照→技术→预期结果→排错」5 步框架演练南大压轴实验题。',
        icon: Flask,
        shortcuts: [{ label: '8 种经典抑制剂断路 · 限速酶默写 · 5 步实验脚手架' }],
        route: 'curriculum',
      },
      {
        id: 'v39-math2d-lab',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '数学二高数 2D 动态画板（核显零压力 · v3.9）',
        description:
          '在「课程与资料库 → 3D 空间与分子实验室」切至「高数 2D 动态画板」，纯 HTML5 Canvas 零 WebGL 依赖秒开：支持泰勒多项式逐阶逼近与余项误差、一阶微分方程斜率场（点击画布 RK4 实时绘特解，含 Logistic 生物种群方程）及定积分黎曼和扫掠，支持一键存数二 FSRS 闪卡。',
        icon: ChartLineUp,
        shortcuts: [{ label: '纯 Canvas 核显极速 · 泰勒 / ODE 斜率场 / 黎曼和' }],
        route: 'curriculum',
        ctaLabel: '打开 2D 画板',
      },
      {
        id: 'v39-bio-assay-kinetics',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '南大生物实验图谱 & 酶动力学判读台（v3.9）',
        description:
          '在「课程与资料库 → 南大生物实验室」切至「实验图谱 & 酶动力学」：板块 A 联动绘制米氏双曲线与 Lineweaver-Burk 双倒数 4 种抑制模式，实时高亮截距与交点漂移并一键存卡；板块 B 内置 12 组 WB / PCR / ChIP-双荧光素酶 / 流式 FACS 科学矢量图谱排障训练。',
        icon: Flask,
        shortcuts: [{ label: '4 种酶抑制双倒数联动 · 12 组 WB/PCR/ChIP/FACS 图谱' }],
        route: 'curriculum',
        ctaLabel: '判读实验图谱',
      },
      {
        id: 'v30-spatial-3d-labs',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '5 套数二 3D 实验室 & 10 套南大生物 3D 标本（v3.9）',
        description:
          '数学二内置 5 大实时 3D 场景（马鞍面、极坐标二重积分、旋转体、线代矩阵变换与特征向量、多元全微分切平面与梯度）。生物解剖台现已扩容至 10 套 Blender 哑光标本（v3.9 新增 CRISPR-Cas9、叶绿体光合链、RNA 聚合酶 II，共 45 热点）与 7 条循环机理微动画，支持爆炸拆解与一键存闪卡。',
        icon: Cube,
        shortcuts: [{ label: '5 套数二 3D · 10 套生物 GLB · 7 条循环机理微动画' }],
        route: 'curriculum',
      },
      {
        id: 'v31-arsenal-packs',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '超级内容军火库按需装入（6 套官方懒加载扩展包）',
        description:
          '覆盖英语一 1,200 词（List 1–30 勾选装入）、20 篇外刊精读、数学二 125 道一题多解母题、南大生物 500 张深度闪卡、20 套实验设计全案，以及 v3.4.0 新增的第 6 套「考研政治 150 题易混多选陷阱库 + 5 大分析题万能框架」。全部独立懒加载不拖慢启动，按进度一键装入且自动去重。',
        icon: Package,
        shortcuts: [{ label: '6 套懒加载军火库 · 475 精编题库 · 零首屏膨胀' }],
        route: 'curriculum',
      },
      {
        id: 'v34-politics-traps-150',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '考研政治 150 易混多选陷阱库 & 5 大分析题万能框架',
        description:
          '专治政治多选「根本/直接/首要/决定性」「主体/主导/基础」高频偷换坑（马原 35 / 新思想 45 / 史纲 35 / 思修 20 / 时政 15 题全覆盖）；在军火库弹窗内还能直接切换浏览并一键复制第 34–38 题 5 大分析题审题步骤与采分模板。',
        icon: BookOpenText,
        shortcuts: [{ label: '150 道全多选避坑 · 5 套分析题一键复制模板' }],
        route: 'curriculum',
        ctaLabel: '打开军火库',
      },
      {
        id: 'v35-vault-formulas-sentences',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '数二 116 公式/反例 & 英一 82 长难句分页宝典',
        description:
          '数学二公式宝典扩充至 116 条（新增 60 条洛必达失效、反常积分双标尺、多元极值、秩 1 矩阵与正定判别等高频反例和二级结论，全量 KaTeX 验真），英语一长难句扩至 82 句、五档作文模板扩至 16 篇；大列表启用 18 条/页轻量化分页，满载刷题零卡顿。',
        icon: Books,
        shortcuts: [{ label: '116 数二公式反例 · 82 英一长难句 · 16 篇范文' }],
        route: 'curriculum',
        ctaLabel: '查公式与长难句',
      },
      {
        id: 'v36-a4-pocket-handbooks',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: 'A4 双栏数二 / 英一口袋打印册（纯离线矢量公式）',
        description:
          '在「课程与资料库」的公式宝典、长难句精析与作文模板页顶栏一键导出 A4 纵向双栏打印 HTML（分别完整收录 116 条数二公式与高频反例、82 句英一长难句主干拆分 + 16 篇五档范文），内置离线 KaTeX MathML 矢量公式与防跨页断卡排版，浏览器直接打印装订或另存 PDF 随身背。',
        icon: Printer,
        shortcuts: [{ label: 'A4 双栏打印 · 116 数二公式 · 82 长难句 + 16 范文' }],
        route: 'curriculum',
        ctaLabel: '去导出口袋册',
      },
      {
        id: 'v31-local-rag',
        category: 'ai_vault',
        categoryLabel: 'AI 与本地资料',
        title: '纯离线本地讲义 RAG 检索与引用溯源',
        description:
          '在「本地文件夹」一键对挂载讲义与知识点笔记建立纯本地 BM25 索引，全程零联网上传。按快捷键全局搜索即可秒定位带页码的讲义原文切片；打开费曼 AI 老师时自动联动 Top-3 本地讲义上下文，并在回答下方给出清晰出处标签。',
        icon: MagnifyingGlass,
        shortcuts: [
          { keyText: searchHotkey, label: '秒搜本地讲义 RAG 切片' },
          { label: '费曼 AI 引用溯源' },
        ],
        route: 'curriculum',
      },
      {
        id: 'v41-global-screen-snip',
        category: 'exam_mistake',
        categoryLabel: '刷题与错题',
        title: '全局框选截屏收题快捷键（v4.1）',
        description:
          '桌面端看网课或电子题库遇到好题，随时按全局快捷键唤出全屏冻结框选遮罩，拖选题目自动裁剪高清 PNG 并直达「拍纸质错题」识题入库（Lv.3 锁屏期强制禁用防绕过，可在「设置 → 专注守护」自定义热键）；Web 端完整保留剪贴板直接粘贴图片收题。',
        icon: Scissors,
        shortcuts: [
          { keyText: snipHotkey, label: '桌面全局框选收题' },
          { keyText: pasteHotkey, label: 'Web 端粘贴截屏' },
        ],
        route: 'settings',
        settingsAnchor: '#supervision-settings',
        ctaLabel: '配置截屏热键',
      },
      {
        id: 'v39-eng1-small3',
        category: 'exam_mistake',
        categoryLabel: '刷题与错题',
        title: '英语一 30 分小三门实战舱（完形/新题型/翻译 · v3.9）',
        description:
          '从测评中心或资料库长难句/作文顶栏一键打开，补齐英语一 100 分全题型闭环：完形填空 10 篇（100 空文中原地弹选）、新题型 10 篇（7选5 / 段落排序 / 小标题 + 指代线索高亮）、Part C 篇章翻译 10 套 50 句（逐句中文译文实时采分估算与译技点拨），独立懒加载零主包膨胀。',
        icon: Translate,
        shortcuts: [{ label: '完形 10 篇 · 新题型 10 篇 · Part C 翻译 10 套 50 句' }],
        route: 'exam',
        ctaLabel: '练英语小三门',
      },
      {
        id: 'v39-mistake-variant',
        category: 'exam_mistake',
        categoryLabel: '刷题与错题',
        title: '错题 FSRS 遗忘复刷 & 一题三变通关（v3.9）',
        description:
          '错题本升级 FSRS 1/3/7/21 天遗忘复刷筛选与快评条，不再把背下原题答案当真会。点「一题三变」即可进入变式通关舱：数二 12 讲支持纯离线参数精确生成 3 道换系数同考点变式，英/生/政提供 AI 或同考点变式匹配，连续答对才算真清零。',
        icon: Shuffle,
        shortcuts: [{ label: '1/3/7/21 天 FSRS 复刷 · 数二离线精确 3 变式通关' }],
        route: 'exam',
        ctaLabel: '去变式清零',
      },
      {
        id: 'v39-timing-yearpapers',
        category: 'exam_mistake',
        categoryLabel: '刷题与错题',
        title: '考场单题耗时热力图 & 3 套年份仿真套卷（v3.9）',
        description:
          '随堂测与全真模考自动记录单题停留时长（切走页面自动停表防虚高），交卷即出单题耗时热力条、分题型均时对比与 Top-3「超时黑洞题」提速建议；模考中心新增 2024 稳扎基础 / 2025 压轴综合 / 2026 交叉创新 3 套四科 36 题高仿真套卷，一键直开考场。',
        icon: Timer,
        shortcuts: [{ label: '单题耗时热力图 · Top-3 黑洞警示 · 2024/2025/2026 套卷' }],
        route: 'exam',
        ctaLabel: '体验年份套卷',
      },
      {
        id: 'v35-essay-studio',
        category: 'exam_mistake',
        categoryLabel: '刷题与错题',
        title: '英语一 30 分作文限时精批与逐句升格工作台',
        description:
          '在课程资料库作文页或测评中心直接打开：支持 Part A（15m）与 Part B（35m）倒计时、16 篇五档母题与示例草稿载入、实时英文词数红绿标尺和 Chinglish 提醒；一键精批输出 1–5 档 4 维评分、逐句升格对照卡与可复制范文，自动留存最近 30 篇作文归档。',
        icon: PenNib,
        shortcuts: [{ label: 'Part A 15m / Part B 35m · 4 维精批 · 逐句升格' }],
        route: 'exam',
        ctaLabel: '去精批作文',
      },
      {
        id: 'v35-paper-splitter',
        category: 'exam_mistake',
        categoryLabel: '刷题与错题',
        title: '整套真题智能拆卷与一键组套开考',
        description:
          '打开测评中心「题库管理 → 整套真题智能拆卷」，直接粘贴整套试卷文本或上传本地 PDF / TXT / MD，自动切分大题分节、同行/换行选项、卷尾集中答案与 KaTeX 公式；支持逐题微调去重，点「一键导入套卷并立刻开考」直达考场答题。',
        icon: Scissors,
        shortcuts: [{ label: 'PDF / 文本整卷拆题 · KaTeX 校检 · 一键开考' }],
        route: 'exam',
        ctaLabel: '去智能拆卷',
      },
      {
        id: 'v34-calc-speed-drill',
        category: 'exam_mistake',
        categoryLabel: '刷题与错题',
        title: '数学二每日 10 分钟计算手速道场',
        description:
          '每天花 10 分钟专治「会思路但算错数」：覆盖重要极限、复合求导、定/不定积分、2×2 与 3×3 行列式、伴随矩阵求逆和特征值 6 大基本功，经 1,000 组随机种子零误差验算。支持连击 Combo、内嵌折叠演草纸画板、提交即显 KaTeX 逐步解析并一键加入错题本。',
        icon: Calculator,
        shortcuts: [{ label: '6 类核心计算 · 10 分钟连击 · 一键加入错题本' }],
        route: 'exam',
        ctaLabel: '去练计算手速',
      },
      {
        id: 'exam-scratchpad-lansnap',
        category: 'exam_mistake',
        categoryLabel: '刷题与错题',
        title: '局域网 4 合 1 手机伴侣：拍题、闪卡、错题快刷与夜间听背（v3.10）',
        description:
          '同一 Wi-Fi 下手机扫二维码零服务器直连电脑：Tab 1 秒传纸质错题与手写演草纸（做题按 S 键拉开内置画板）；Tab 2 双向刷 FSRS 闪卡；Tab 3 手机快刷到期错题并写回 1/3/7/21 天间隔；Tab 4 夜间磨耳朵听背与今日任务勾选一键幂等合并回电脑主库。',
        icon: DeviceMobileCamera,
        shortcuts: [
          { keyText: 'S', label: '演草纸画板' },
          { keyText: pasteHotkey, label: '粘贴手写图' },
          { label: '4 合 1 手机伴侣幂等双向同步' },
        ],
        route: 'exam',
      },
      {
        id: 'exam-dna-batch',
        category: 'exam_mistake',
        categoryLabel: '刷题与错题',
        title: '错题基因外科手术与批量补题',
        description:
          '做错的题会按「概念缺口、计算手滑、审题漏条件、思路卡壳、记忆断层」5 类原因自动体检，一眼看清最近老栽在哪里，点一下直接开 15 分钟定向急救卷。刷 660、880 或真题包可在「题库管理与批量补题」里批量导入，也能导出 A4 纸质错题卷。',
        icon: FirstAidKit,
        shortcuts: [{ label: '5 类错因诊断 · JSON / MD / CSV 批量补题' }],
        route: 'exam',
      },
      {
        id: 'v29-four-subject-mock',
        category: 'exam_mistake',
        categoryLabel: '刷题与错题',
        title: '四科 500 分两天全真模考雷达',
        description:
          '测评中心「全真模拟考场」已覆盖考研两天四场：Day 1 政治（100分）+ 英一（100分），Day 2 数二（150分）+ 南大生物（150分）。交卷后自动对照 340 复试线与 375 稳录线，直接算出未来 10 小时最划算的提分科目。',
        icon: ChartPolar,
        shortcuts: [{ label: '两天四场 500 分 · 340/375 南大录线雷达' }],
        route: 'exam',
      },
      {
        id: 'v32-interview-simulator',
        category: 'exam_mistake',
        categoryLabel: '刷题与错题',
        title: '南大生物 AI 语音复试模拟考官舱',
        description:
          'v3.2.0 新增「3 分钟英文自我介绍与科研追问」「Nature / Cell 摘要现场朗读与机理深挖」「西南大学农学跨考南大压力面」3 套真实南大复试剧本。支持麦克风语音识别与键盘双模作答、考官自动朗读提问、三轴量化评分单与逐句润色归档。',
        icon: MicrophoneStage,
        shortcuts: [{ label: '3 套南大复试剧本 · 语音/键盘双模 · 三轴评分与逐句润色' }],
        route: 'exam',
        actionEvent: 'qh:open-interview-sim',
        ctaLabel: '进入复试舱',
      },
      {
        id: 'v41-lan-firewall-upgrade-backup',
        category: 'backup_sync',
        categoryLabel: '备份与云同步',
        title: '局域网 Win11 防火墙一键排障 & 升级前保险备份（v4.1）',
        description:
          '同 Wi-Fi 手机扫码连不上电脑时，展开「局域网手机伴侣」底部的「Win11 防火墙一键排障」，一键复制当前端口专用网络 PowerShell 放行命令并自检本机监听可达性；发现新版本时，可直接在更新卡片点「下载前先导出保险备份」先留底 JSON 再放心安装升级。',
        icon: ShieldCheck,
        shortcuts: [{ label: 'Win11 防火墙一键排障 · 下载前先导出保险备份' }],
        route: 'settings',
        settingsAnchor: '#profile-backup-settings',
        ctaLabel: '备份与排障',
      },
      {
        id: 'v33-idb-pwa-offline',
        category: 'backup_sync',
        categoryLabel: '备份与云同步',
        title: '极速按需拆包启动、IndexedDB 大容量与离线 PWA',
        description:
          'v3.6.0 首屏主包瘦身 71%（<1.5 MB），5 大次级路由、重型弹窗/3D 实验室、7 大 Vendor 与 6 套军火库全部按需懒加载并配双主题零白屏过渡；Web 端采用原生 IndexedDB 大容量引擎与 7 天滚动快照，支持离线 PWA（缓存全部懒加载分片）与手机 6 路由底栏。',
        icon: GlobeHemisphereWest,
        shortcuts: [{ label: '主包瘦身 -71% · 原生 IndexedDB · 离线 PWA 缓存' }],
        route: 'settings',
        settingsAnchor: '#profile-backup-settings',
        ctaLabel: '查看存储与备份',
      },
      {
        id: 'backup-profile-timemachine',
        category: 'backup_sync',
        categoryLabel: '备份与云同步',
        title: '正式档 / 演示档无损切换与 7 天时间机器',
        description:
          '想看满数据效果可以随时切去「演示档」体验，切换前系统自动保留一份你的真实备份，点顶部提醒条就能一秒恢复「正式档」。桌面版每天还会悄悄存一份本机滚动快照，留满最近 7 天，万一误操作随时一键回滚。',
        icon: ClockCounterClockwise,
        shortcuts: [{ label: '切换前自动留底 · 7 天本地滚动备份' }],
        route: 'settings',
        settingsAnchor: '#profile-backup-settings',
      },
      {
        id: 'backup-cloud-webhook',
        category: 'backup_sync',
        categoryLabel: '备份与云同步',
        title: 'WebDAV / Gist 云同步与哥哥监督开关',
        description:
          '默认所有学习数据只留在自己电脑里，完全不上传。如果在宿舍和图书馆换电脑学，可以配免费的坚果云 WebDAV 或 GitHub 私有 Gist 一键同步（密钥不会传到云端）。飞书/企微/钉钉「哥哥战报」Webhook 默认关闭，想用时自己打开才发消息。',
        icon: CloudCheck,
        shortcuts: [{ label: '云同步脱敏上传 · 哥哥 Webhook 默认关闭' }],
        route: 'settings',
        settingsAnchor: '#cloud-sync-settings',
      },
    ],
    [searchHotkey, pasteHotkey, snipHotkey]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<GuideCategory, number> = {
      all: playbookCards.length,
      daily: 0,
      discipline: 0,
      ai_vault: 0,
      exam_mistake: 0,
      backup_sync: 0,
    };
    for (const card of playbookCards) {
      counts[card.category] += 1;
    }
    return counts;
  }, [playbookCards]);

  const visibleCards = useMemo(() => {
    if (activeCategory === 'all') return playbookCards;
    return playbookCards.filter((card) => card.category === activeCategory);
  }, [playbookCards, activeCategory]);

  if (!open) return null;

  const handleJump = (route: AppRoute, settingsAnchor?: string) => {
    onClose();
    onNavigateToRoute(route, settingsAnchor);
  };

  const handleCardAction = (card: PlaybookCardItem) => {
    if (card.actionEvent) {
      onClose();
      window.dispatchEvent(new CustomEvent(card.actionEvent));
      return;
    }
    if (card.externalHref) {
      const targetUrl =
        isElectron && card.desktopFallbackHref
          ? card.desktopFallbackHref
          : card.externalHref;
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      onClose();
      return;
    }
    handleJump(card.route, card.settingsAnchor);
  };

  return (
    <div
      className="fixed inset-0 z-[82] flex items-center justify-center bg-[#0D1512]/55 backdrop-blur-[3px] p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quickstart-guide-title"
      data-testid="quickstart-guide-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[960px] max-h-[92vh] sm:max-h-[90vh] rounded-[16px] bg-[var(--qh-surface)] border border-[var(--qh-border)] qh-float-shadow flex flex-col overflow-hidden">
        {/* Sticky Header */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] flex items-start justify-between gap-3 sm:gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-[12px] bg-[var(--qh-accent-tint)] border border-[var(--qh-accent-border)] text-[var(--qh-accent)] flex items-center justify-center shrink-0">
              <BookOpenText size={20} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="quickstart-guide-title"
                  className="text-[17px] font-semibold tracking-tight text-[var(--qh-ink)]"
                >
                  新手引导与上手手册
                </h2>
                <span className="font-mono-num inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border border-[var(--qh-accent-border)] whitespace-nowrap">
                  <Sparkle size={10} weight="fill" className="text-[var(--qh-accent)]" />
                  <span>v{CURRENT_APP_VERSION} 实用闭环版 · 考研人真实一天</span>
                </span>
              </div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                v{CURRENT_APP_VERSION} 实用度与 Windows 云端真跑闭环版：先背一张卡，做三道题；再导入 Word / PPT / PDF 讲义，或用截屏与清爽模式高效推进每日复习。
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭 3 分钟上手手册"
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] bg-[var(--qh-surface)] hover:bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] text-[11.5px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] transition qh-focus-ring"
          >
            <kbd className="font-mono-num text-[10.5px] font-semibold">ESC</kbd>
            <X size={14} weight="bold" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5 sm:space-y-6 bg-[var(--qh-canvas)]">
          {state.profileMode === 'formal' && (
            <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => {
              setFirstLessonActive(true);
              onNavigateToRoute('flashcards');
            }} className="qh-focus-ring rounded-[10px] bg-[#1B7F5C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15694B]">
              重新体验新手引导
            </button>
            <button type="button" onClick={() => {
              setFirstWeekGuide({ ...state.firstWeekGuide, step: state.firstWeekGuide?.step ?? 'materials', paused: false });
              onNavigateToRoute('dashboard');
            }} className="qh-focus-ring min-h-11 rounded-[10px] border border-[var(--qh-accent-border)] px-4 text-sm font-semibold text-[var(--qh-accent-ink)]">
              {state.firstWeekGuide ? '继续第一周引导' : '导入资料，安排第一周'}
            </button>
            </div>
          )}
          {/* Section 1: 6-Step Live Progress Checklist */}
          <section
            aria-label="6 步 3 分钟通关打卡条"
            className="rounded-[14px] bg-[var(--qh-surface)] border border-[var(--qh-border)] p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[14.5px] font-semibold text-[var(--qh-ink)]">
                    6 步 3 分钟通关打卡条
                  </h3>
                  {completedStepCount === checklistSteps.length ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border border-[var(--qh-accent-border)] whitespace-nowrap">
                      <CheckCircle size={12} weight="fill" className="text-[var(--qh-accent)]" />
                      <span>全部通关</span>
                    </span>
                  ) : (
                    <span className="text-[11.5px] text-[var(--qh-ink-muted)]">
                      自动读取实时状态，完成一步自动点亮
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span
                  data-testid="quickstart-progress-count"
                  className="font-mono-num text-[12.5px] font-semibold text-[var(--qh-accent-ink)]"
                >
                  {completedStepCount} / {checklistSteps.length} 已通关
                </span>
                <div
                  className="w-28 sm:w-36 h-2 rounded-full bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] overflow-hidden"
                  role="progressbar"
                  aria-valuenow={completedStepCount}
                  aria-valuemin={0}
                  aria-valuemax={checklistSteps.length}
                >
                  <div
                    className="h-full rounded-full bg-[var(--qh-accent)] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {checklistSteps.map((step) => {
                const isManualChecked = Boolean(manualChecks[step.id]);
                const isDone = step.autoDone || isManualChecked;

                return (
                  <div
                    key={step.id}
                    data-step-id={step.id}
                    data-step-done={isDone ? 'true' : 'false'}
                    className={`rounded-[12px] border p-3.5 flex flex-col justify-between gap-2.5 transition ${
                      isDone
                        ? 'bg-[var(--qh-accent-tint)] border-[var(--qh-accent-border)]'
                        : 'bg-[var(--qh-surface-elevated)] border-[var(--qh-border)] hover:border-[var(--qh-border-strong)]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (!step.autoDone) {
                            toggleManualCheck(step.id);
                          }
                        }}
                        disabled={step.autoDone}
                        title={
                          step.autoDone
                            ? '已根据你的实时学习进度自动点亮'
                            : isManualChecked
                              ? '取消手动勾选'
                              : '手动标记为已掌握'
                        }
                        aria-label={
                          step.autoDone
                            ? `${step.title}（已自动完成）`
                            : isManualChecked
                              ? `取消勾选：${step.title}`
                              : `标记完成：${step.title}`
                        }
                        className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition qh-focus-ring ${
                          isDone
                            ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white'
                            : 'bg-[var(--qh-surface)] border-[var(--qh-border-strong)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]'
                        } ${step.autoDone ? 'cursor-default' : ''}`}
                      >
                        {isDone ? (
                          <Check size={13} weight="bold" />
                        ) : (
                          <span className="font-mono-num text-[11px] font-semibold leading-none">
                            {step.order}
                          </span>
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[13px] font-semibold leading-snug ${
                              isDone
                                ? 'text-[var(--qh-accent-ink)]'
                                : 'text-[var(--qh-ink)]'
                            }`}
                          >
                            {step.title}
                          </span>
                          {step.optional && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-[var(--qh-surface)] border border-[var(--qh-border)] text-[var(--qh-ink-muted)] whitespace-nowrap">
                              可选
                            </span>
                          )}
                          {step.autoDone && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--qh-surface)] border border-[var(--qh-accent-border)] text-[var(--qh-accent-ink)] whitespace-nowrap">
                              已自动点亮
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                          {step.description}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`flex flex-wrap items-center gap-2 pt-0.5 ${
                        step.manualPrimaryToggle ? 'justify-between' : 'justify-end'
                      }`}
                    >
                      {step.manualPrimaryToggle && (
                        <kbd className="font-mono-num text-[10.5px] font-semibold px-2 py-0.5 rounded-[6px] bg-[var(--qh-surface)] border border-[var(--qh-border-strong)] text-[var(--qh-ink)] leading-none whitespace-nowrap">
                          {escapeHotkey}
                        </kbd>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {step.manualPrimaryToggle && (
                          <button
                            type="button"
                            onClick={() => toggleManualCheck(step.id)}
                            data-testid="quickstart-step6-confirm-btn"
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border text-[11.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
                              isManualChecked
                                ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white hover:bg-[#15694B]'
                                : 'bg-[var(--qh-surface)] border-[var(--qh-accent-border)] text-[var(--qh-accent-ink)] hover:bg-[var(--qh-accent-tint)]'
                            }`}
                          >
                            <Check size={12} weight="bold" />
                            <span>{isManualChecked ? '已记住' : '我已记住'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleJump(step.route, step.settingsAnchor)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[11.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
                            isDone
                              ? 'bg-[var(--qh-surface)] border border-[var(--qh-accent-border)] text-[var(--qh-accent-ink)] hover:brightness-[0.98]'
                              : 'bg-[#1B7F5C] hover:bg-[#15694B] text-white'
                          }`}
                        >
                          <span>{step.ctaLabel}</span>
                          <ArrowRight size={12} weight="bold" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 2: 5-Category Plain-Language Playbook */}
          <section aria-label="按场景查功能" className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <h3 className="text-[14.5px] font-semibold text-[var(--qh-ink)]">
                  常用功能大白话地图
                </h3>
                <p className="text-[12px] text-[var(--qh-ink-secondary)] mt-0.5">
                  按考研真实一天的 5 个场景分好类，点右下角「立即前往」直接跳到对应页面。
                </p>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="功能分类筛选"
            >
              {CATEGORY_TABS.map((tab) => {
                const active = activeCategory === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[12px] font-medium whitespace-nowrap border transition active:scale-[0.98] qh-focus-ring ${
                      active
                        ? 'bg-[#1B7F5C] border-[#1B7F5C] text-white font-semibold'
                        : 'bg-[var(--qh-surface)] border-[var(--qh-border)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-border-strong)] hover:text-[var(--qh-ink)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono-num text-[10.5px] px-1.5 py-0.5 rounded-full leading-none ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-muted)]'
                      }`}
                    >
                      {categoryCounts[tab.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Playbook Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleCards.map((card) => {
                const Icon = card.icon;
                return (
                  <article
                    key={card.id}
                    className="rounded-[13px] bg-[var(--qh-surface)] border border-[var(--qh-border)] hover:border-[var(--qh-border-strong)] p-4 flex flex-col justify-between gap-3 transition"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-[9px] bg-[var(--qh-accent-tint)] border border-[var(--qh-accent-border)] text-[var(--qh-accent)] flex items-center justify-center shrink-0">
                            <Icon size={17} weight="duotone" />
                          </span>
                          <h4 className="text-[13.5px] font-semibold text-[var(--qh-ink)] leading-snug">
                            {card.title}
                          </h4>
                        </div>
                        <span className="shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] text-[var(--qh-ink-secondary)] whitespace-nowrap">
                          {card.categoryLabel}
                        </span>
                      </div>

                      <p className="text-[12px] leading-[1.65] text-[var(--qh-ink-secondary)]">
                        {card.description}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-[var(--qh-border)] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {card.shortcuts?.map((chip, idx) => (
                          <span
                            key={`${card.id}-chip-${idx}`}
                            className="inline-flex items-center gap-1 text-[11px] text-[var(--qh-ink-secondary)]"
                          >
                            {chip.keyText && (
                              <kbd className="font-mono-num text-[10.5px] font-semibold px-1.5 py-0.5 rounded-[5px] bg-[var(--qh-canvas)] border border-[var(--qh-border-strong)] text-[var(--qh-ink)] leading-none whitespace-nowrap">
                                {chip.keyText}
                              </kbd>
                            )}
                            <span
                              className={
                                chip.keyText
                                  ? 'text-[11px] text-[var(--qh-ink-muted)]'
                                  : 'px-2 py-0.5 rounded-[6px] bg-[var(--qh-surface-subtle)] text-[10.5px] text-[var(--qh-ink-secondary)]'
                              }
                            >
                              {chip.label}
                            </span>
                          </span>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCardAction(card)}
                        data-testid={`quickstart-card-cta-${card.id}`}
                        className="ml-auto shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[var(--qh-accent-tint)] hover:bg-[#1B7F5C] border border-[var(--qh-accent-border)] hover:border-[#1B7F5C] text-[12px] font-semibold text-[var(--qh-accent-ink)] hover:text-white whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                      >
                        <span>{card.ctaLabel || '立即前往'}</span>
                        <ArrowRight size={13} weight="bold" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        {/* Clean Footer */}
        <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] flex flex-wrap items-center justify-between gap-2.5 text-[11.5px] text-[var(--qh-ink-secondary)]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <Keyboard size={14} weight="duotone" className="text-[var(--qh-accent)] shrink-0" />
              <span>随时按</span>
              <kbd className="font-mono-num text-[10.5px] font-semibold px-1.5 py-0.5 rounded-[5px] bg-[var(--qh-surface)] border border-[var(--qh-border-strong)] text-[var(--qh-ink)] leading-none">
                ?
              </kbd>
              <span>重开本手册</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={14} weight="duotone" className="text-[var(--qh-accent)] shrink-0" />
              <span>锁屏逃生热键</span>
              <kbd className="font-mono-num text-[10.5px] font-semibold px-1.5 py-0.5 rounded-[5px] bg-[var(--qh-surface)] border border-[var(--qh-border-strong)] text-[var(--qh-ink)] leading-none">
                {escapeHotkey}
              </kbd>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={exportPreExamBooklet}
              data-testid="quickstart-export-fold-booklet-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[var(--qh-surface)] hover:bg-[var(--qh-accent-tint)] border border-[var(--qh-border)] hover:border-[var(--qh-accent-border)] text-[12px] font-semibold text-[var(--qh-ink)] hover:text-[var(--qh-accent-ink)] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              <Printer size={14} weight="duotone" className="text-[var(--qh-accent)]" />
              <span>导出考前 A4 折叠错题小册</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              知道了，开始学习
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
