import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BellRinging,
  BookOpen,
  Brain,
  Broadcast,
  Bug,
  CalendarBlank,
  Cards,
  CaretRight,
  ChartBar,
  ChartLineUp,
  CheckCircle,
  Clock,
  CornersOut,
  Desktop,
  Exam,
  Fire,
  GraduationCap,
  Headphones,
  LockKey,
  MagnifyingGlass,
  MonitorPlay,
  MoonStars,
  Pause,
  PencilSimple,
  PictureInPicture,
  Play,
  Repeat,
  ShieldCheck,
  ShieldWarning,
  Star,
  Stop,
  Sun,
  Target,
  Timer,
  Warning,
  WarningOctagon,
} from '@phosphor-icons/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { daysBetween, formatDateKey } from '../../services/planner';
import { useStudyStore } from '../../store/useStudyStore';
import {
  DEFAULT_STUDY_TITLE_WHITELIST,
  type ActiveRoute,
  type StudyStage,
  type SupervisionLevel,
  type TaskCategory,
  type WindowClassification,
} from '../../types';
import { MathText } from '../common/MathText';

export interface DashboardViewProps {
  onNavigate: (
    route: ActiveRoute,
    opts?: {
      examTab?: 'after_class' | 'weekly' | 'monthly' | 'mistakes';
      courseId?: string;
    }
  ) => void;
  floatingHudOpen: boolean;
  onToggleFloatingHud: () => void;
}

type CategoryFilter = 'all' | TaskCategory;

const CATEGORY_META: Record<
  TaskCategory,
  {
    label: string;
    pillClass: string;
    icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'duotone' }>;
  }
> = {
  new_learn: {
    label: '新知学习',
    pillClass: 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]',
    icon: BookOpen,
  },
  review: {
    label: '间隔复习',
    pillClass: 'bg-[#EFF4F0] text-[#355248] border-[#CFE0D6]',
    icon: Repeat,
  },
  practice: {
    label: '随堂练习',
    pillClass: 'bg-[#F0F7F4] text-[#1B7F5C] border-[#C5E2D4]',
    icon: PencilSimple,
  },
  mistake: {
    label: '错题攻克',
    pillClass: 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]',
    icon: Bug,
  },
};

const STAGE_OPTIONS: Array<{ key: StudyStage; label: string; hint: string }> = [
  { key: 'foundation', label: '基础', hint: '数二+英一主攻夯实' },
  { key: 'reinforcement', label: '强化', hint: '真题专题与专业课提速' },
  { key: 'sprint', label: '冲刺', hint: '全真模考与政治冲刺' },
];

const SUPERVISION_RANK: Record<SupervisionLevel, number> = {
  gentle: 1,
  focus: 2,
  exam_lock: 3,
};

const SUPERVISION_SHORT_NAME: Record<SupervisionLevel, string> = {
  gentle: 'Lv.1 温和提醒',
  focus: 'Lv.2 专注拦截',
  exam_lock: 'Lv.3 随堂考解锁',
};

const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function getGreetingByHour(hour: number): string {
  if (hour < 6) return '凌晨静学好';
  if (hour < 11) return '早安';
  if (hour < 14) return '午间好';
  if (hour < 19) return '下午好';
  return '晚间自习好';
}

function getSecondsUntilEndOfDay(now: Date): number {
  const end = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59
  );
  return Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000));
}

function formatHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getDaysUntilWeeklyExam(targetWeekday: number, now: Date): number {
  const current = now.getDay();
  return (targetWeekday - current + 7) % 7;
}

function getDaysUntilMonthlyExam(targetDay: number, now: Date): number {
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayDate = now.getDate();
  const clampedTarget = Math.min(28, Math.max(1, targetDay));
  if (clampedTarget >= todayDate) {
    return clampedTarget - todayDate;
  }
  const nextMonthDate = new Date(year, month + 1, clampedTarget);
  const todayStart = new Date(year, month, todayDate);
  return Math.max(
    0,
    Math.round((nextMonthDate.getTime() - todayStart.getTime()) / 86400000)
  );
}

function getClassificationBadge(cls: WindowClassification): {
  label: string;
  className: string;
} {
  if (cls === 'blacklist') {
    return {
      label: '摸鱼黑名单',
      className: 'bg-[#FCECEC] text-[#B32626] border-[#F3BEBE]',
    };
  }
  if (cls === 'whitelist') {
    return {
      label: '学习白名单',
      className: 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]',
    };
  }
  return {
    label: '常规应用',
    className: 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]',
  };
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  floatingHudOpen,
  onToggleFloatingHud,
}) => {
  const {
    state,
    isElectron,
    platform,
    isSimulatingDistraction,
    isSettingsLocked,
    daysUntilExam,
    todayKey,
    todayTasks,
    todayWorkload,
    overdueTasks,
    unresolvedMistakes,
    dueNodes,
    dueFlashcardsByDeck,
    morningContractDone,
    eveningContractDone,
    memoryRescueItems,
    theme,
    setFocusStudioOpen,
    setCommandPaletteOpen,
    setStudyStage,
    startFocusTask,
    startQuickFocus,
    pauseFocus,
    resumeFocus,
    stopFocus,
    toggleTaskComplete,
    completeTaskAndStartQuiz,
    startMemoryRescueDrill,
    simulateDistraction,
    simulateBilibiliStudyAllowed,
    cancelSimulatedDistraction,
    triggerExamLock,
    updateSettings,
  } = useStudyStore();

  const [now, setNow] = useState<Date>(() => new Date());
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const isMac =
    platform === 'darwin' ||
    (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform));
  const osShortLabel = isMac ? 'macOS' : 'Win11';
  const cmdShortcutLabel = isMac ? '⌘K' : 'Ctrl+K';

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const courseMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c])),
    [state.courses]
  );
  const nodeMap = useMemo(
    () => new Map(state.nodes.map((n) => [n.id, n])),
    [state.nodes]
  );

  const remainingTodaySeconds = getSecondsUntilEndOfDay(now);
  const greeting = getGreetingByHour(now.getHours());
  const formattedDate = `${now.getMonth() + 1}月${now.getDate()}日 ${WEEKDAY_CN[now.getDay()]}`;

  const examTargetDate = state.studentProfile.examTargetDate || '2027-12-18';
  const examCountdownDays = useMemo(() => {
    if (typeof daysUntilExam === 'number' && Number.isFinite(daysUntilExam)) {
      return Math.max(0, daysUntilExam);
    }
    return Math.max(0, daysBetween(todayKey, examTargetDate));
  }, [daysUntilExam, todayKey, examTargetDate]);

  const currentStage: StudyStage =
    state.studentProfile.studyStage || 'foundation';

  const todayBreakageCount = useMemo(() => {
    return (state.breakageLogs || []).filter((log) => {
      try {
        return formatDateKey(new Date(log.timestamp)) === todayKey;
      } catch {
        return log.timestamp.startsWith(todayKey);
      }
    }).length;
  }, [state.breakageLogs, todayKey]);

  const completedTodayCount = useMemo(
    () => todayTasks.filter((t) => t.status === 'completed').length,
    [todayTasks]
  );

  const filteredTasks = useMemo(() => {
    const base =
      selectedCategory === 'all'
        ? todayTasks
        : todayTasks.filter((t) => t.category === selectedCategory);
    return [...base].sort((a, b) => {
      const rank = (s: string) =>
        s === 'in_progress' ? 0 : s === 'pending' ? 1 : 2;
      if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
      return a.priority - b.priority;
    });
  }, [selectedCategory, todayTasks]);

  const todayStat = useMemo(
    () =>
      state.dailyStats.find((d) => d.date === todayKey) ||
      state.dailyStats[state.dailyStats.length - 1],
    [state.dailyStats, todayKey]
  );

  const weeklyChartData = useMemo(() => {
    return state.dailyStats.slice(-7).map((d) => {
      const parts = d.date.split('-');
      const label = parts.length === 3 ? `${Number(parts[1])}/${Number(parts[2])}` : d.date;
      return {
        label,
        focusMinutes: d.focusMinutes,
        distractionMinutes: d.distractionMinutes,
        targetMinutes: d.targetMinutes,
      };
    });
  }, [state.dailyStats]);

  const weeklyFocusTotal = useMemo(
    () => weeklyChartData.reduce((sum, d) => sum + d.focusMinutes, 0),
    [weeklyChartData]
  );

  const courseMasterySummaries = useMemo(() => {
    return state.courses.slice(0, 4).map((c) => {
      const cNodes = state.nodes.filter((n) => n.courseId === c.id);
      const avg =
        cNodes.length > 0
          ? Math.round(cNodes.reduce((s, n) => s + n.mastery, 0) / cNodes.length)
          : 0;
      return { id: c.id, shortName: c.shortName, avg };
    });
  }, [state.courses, state.nodes]);

  const overallAvgMastery = useMemo(() => {
    if (state.nodes.length === 0) return 0;
    return Math.round(
      state.nodes.reduce((sum, n) => sum + n.mastery, 0) / state.nodes.length
    );
  }, [state.nodes]);

  const daysToWeeklyExam = getDaysUntilWeeklyExam(
    state.supervision.weeklyExamDay,
    now
  );
  const daysToMonthlyExam = getDaysUntilMonthlyExam(
    state.supervision.monthlyExamDay,
    now
  );

  const activeWindow = state.focus.lastActiveWindow;
  const windowClassBadge = getClassificationBadge(
    activeWindow?.classification || 'whitelist'
  );
  const isDistracted = state.focus.isDistracted || isSimulatingDistraction;
  const graceSeconds = Math.max(10, state.supervision.distractionGraceSeconds);
  const studyTitleWhitelistCount = (
    state.supervision.studyTitleWhitelist ?? DEFAULT_STUDY_TITLE_WHITELIST
  ).length;
  const distractionPct = Math.min(
    100,
    Math.round((state.focus.distractionStreakSeconds / graceSeconds) * 100)
  );

  const focusTargetSeconds = Math.max(60, state.focus.targetMinutes * 60);
  const focusRemainingSeconds = Math.max(
    0,
    focusTargetSeconds - state.focus.elapsedSeconds
  );
  const focusProgressPct = Math.min(
    100,
    Math.round((state.focus.elapsedSeconds / focusTargetSeconds) * 100)
  );

  const handlePrimaryFocusCta = () => {
    if (!state.focus.isActive) {
      startQuickFocus();
    } else if (state.focus.isPaused) {
      resumeFocus();
    } else {
      pauseFocus();
    }
  };

  const handleCompleteAndQuiz = (taskId?: string) => {
    completeTaskAndStartQuiz(taskId);
    onNavigate('exam', { examTab: 'after_class' });
  };

  const levelOptions: Array<{ level: SupervisionLevel; short: string }> = [
    { level: 'gentle', short: 'Lv.1 温和' },
    { level: 'focus', short: 'Lv.2 拦截' },
    { level: 'exam_lock', short: 'Lv.3 随堂考解锁' },
  ];

  const categoryTabs: Array<{
    key: CategoryFilter;
    label: string;
    count: number;
  }> = [
    { key: 'all', label: '全部', count: todayTasks.length },
    {
      key: 'new_learn',
      label: '新知学习',
      count: todayWorkload.byCategory.new_learn.count,
    },
    {
      key: 'review',
      label: '间隔复习',
      count: todayWorkload.byCategory.review.count,
    },
    {
      key: 'practice',
      label: '随堂练习',
      count: todayWorkload.byCategory.practice.count,
    },
    {
      key: 'mistake',
      label: '错题攻克',
      count: todayWorkload.byCategory.mistake.count,
    },
  ];

  const budgetProgressPct = Math.min(
    100,
    Math.round(
      (todayWorkload.completedMinutes /
        Math.max(1, todayWorkload.budgetMinutes)) *
        100
    )
  );

  // Flashcards & Vocab daily progress
  const vocabReviewedToday = state.vocabReviewedToday ?? 0;
  const dailyVocabGoal = Math.max(1, state.dailyVocabGoal || 30);
  const vocabProgressPct = Math.min(
    100,
    Math.round((vocabReviewedToday / dailyVocabGoal) * 100)
  );
  const dueEngVocabCount = dueFlashcardsByDeck.english_vocab?.length ?? 0;
  const dueMathFormulaCount = dueFlashcardsByDeck.math_formula?.length ?? 0;
  const dueBioTermCount = dueFlashcardsByDeck.bio_term?.length ?? 0;
  const totalDueFlashcards =
    dueEngVocabCount +
    dueMathFormulaCount +
    dueBioTermCount +
    (dueFlashcardsByDeck.custom?.length ?? 0);

  // Daily Contracts, FSRS Memory Rescue & Remote Guardian Webhook status
  const dailyContract = state.dailyContract;
  const morningVocabTarget = Math.max(1, dailyContract.morningVocabTarget || 15);
  const morningContractPct = Math.min(
    100,
    Math.round((vocabReviewedToday / morningVocabTarget) * 100)
  );
  const eveningQuizTime = dailyContract.eveningQuizTime || '21:00';
  const contractsDoneCount =
    (morningContractDone ? 1 : 0) + (eveningContractDone ? 1 : 0);
  const guardianName = state.webhookConfig.guardianName.trim() || '哥哥';
  const webhookHasUrl = state.webhookConfig.webhookUrl.trim().length > 0;
  const webhookArmed = state.webhookConfig.enabled && webhookHasUrl;
  const topRescueNodeTitle = memoryRescueItems.nodes[0]?.title;

  const handleJumpToWebhookSettings = () => {
    try {
      sessionStorage.setItem('qh_settings_scroll_target', 'webhook-settings');
    } catch {
      // Ignore storage access errors in restricted environments
    }
    onNavigate('settings');
  };

  // Compact 14-day study heatmap strip
  const heatmap14Days = useMemo(() => {
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const items: Array<{
      dateKey: string;
      shortLabel: string;
      focusMinutes: number;
      tasksDone: number;
      vocabDone: number;
      level: 0 | 1 | 2 | 3 | 4;
      isToday: boolean;
    }> = [];
    for (let offset = 13; offset >= 0; offset -= 1) {
      const d = new Date(todayDate);
      d.setDate(todayDate.getDate() - offset);
      const key = formatDateKey(d);
      const entry = state.heatmapHistory?.[key];
      const mins = entry?.focusMinutes ?? 0;
      const level: 0 | 1 | 2 | 3 | 4 =
        mins <= 0 ? 0 : mins <= 60 ? 1 : mins <= 150 ? 2 : mins <= 240 ? 3 : 4;
      items.push({
        dateKey: key,
        shortLabel: `${d.getMonth() + 1}/${d.getDate()}`,
        focusMinutes: mins,
        tasksDone: entry?.tasksDone ?? 0,
        vocabDone: entry?.vocabDone ?? 0,
        level,
        isToday: offset === 0,
      });
    }
    return items;
  }, [state.heatmapHistory, now]);

  const activeDays14 = useMemo(
    () => heatmap14Days.filter((d) => d.focusMinutes > 0 || d.vocabDone > 0).length,
    [heatmap14Days]
  );
  const totalHours14 = useMemo(
    () =>
      (
        heatmap14Days.reduce((sum, d) => sum + d.focusMinutes, 0) / 60
      ).toFixed(1),
    [heatmap14Days]
  );

  const getHeatmapTileColor = (level: 0 | 1 | 2 | 3 | 4): string => {
    if (theme === 'dark') {
      switch (level) {
        case 0:
          return '#1B2B24';
        case 1:
          return '#1B4B39';
        case 2:
          return '#226C51';
        case 3:
          return '#298E68';
        case 4:
          return '#37B988';
      }
    }
    switch (level) {
      case 0:
        return '#EFF4F0';
      case 1:
        return '#CDE8DA';
      case 2:
        return '#89CEAE';
      case 3:
        return '#3BA47B';
      case 4:
        return '#1B7F5C';
    }
  };

  const hasReviewedMemoryUnits = useMemo(
    () =>
      state.nodes.some((n) => n.fsrs.reps > 0) ||
      state.flashcards.some((c) => c.fsrs.reps > 0),
    [state.nodes, state.flashcards]
  );

  const hasWeeklyActivity = useMemo(
    () =>
      weeklyChartData.some(
        (d) => d.focusMinutes > 0 || d.distractionMinutes > 0
      ),
    [weeklyChartData]
  );

  const targetUniv = state.studentProfile.targetUniversity || '南京大学';
  const targetMajor = state.studentProfile.targetMajor || '生物学';
  const examCohort = state.studentProfile.examCohort || '28 考研';

  return (
    <div className="space-y-6">
      {/* Top Header Row */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#52665E]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#15694B] bg-[#E7F4EE] border border-[#B9DEC9] px-2.5 py-0.5 rounded-full">
              <GraduationCap size={14} weight="duotone" />
              <span>
                {examCohort} · {state.studentProfile.school} ·{' '}
                {state.studentProfile.grade} → {targetUniv}
                {targetMajor}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono-num text-[#52665E]">
              <CalendarBlank size={14} />
              <span>{formattedDate}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[#52665E]">
              <Fire size={14} weight="duotone" className="text-[#1B7F5C]" />
              <span>
                <strong className="font-mono-num text-[#14241E]">
                  {state.studentProfile.streakDays}
                </strong>{' '}
                天连续打卡
              </span>
            </span>
          </div>
          <h1 className="mt-2 text-[24px] font-semibold tracking-tight text-[#14241E]">
            {greeting}，{state.studentProfile.name}
          </h1>
          <p className="mt-0.5 text-[13px] text-[#52665E]">
            {state.studentProfile.motto}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-[10px] bg-white hover:bg-[#EFF4F0] text-[#14241E] border border-[#DCE5DF] text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
          >
            <MagnifyingGlass size={15} weight="bold" className="text-[#1B7F5C]" />
            <span className="font-mono-num">{cmdShortcutLabel}</span>
            <span>速查</span>
          </button>

          <button
            type="button"
            onClick={() => setFocusStudioOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[10px] bg-[#E7F4EE] hover:bg-[#D9EFE4] text-[#15694B] border border-[#B9DEC9] text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
          >
            <Headphones size={16} weight="duotone" />
            <span>沉浸自习室</span>
          </button>

          <button
            type="button"
            onClick={handlePrimaryFocusCta}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[13.5px] font-medium whitespace-nowrap shadow-[0_1px_2px_rgba(27,127,92,0.24)] transition active:scale-[0.98] qh-focus-ring"
          >
            {state.focus.isActive && !state.focus.isPaused ? (
              <>
                <Pause size={16} weight="fill" />
                <span>暂停专注</span>
              </>
            ) : (
              <>
                <Play size={16} weight="fill" />
                <span>{state.focus.isActive ? '继续专注' : '开启专注'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleFloatingHud}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-[10px] bg-white hover:bg-[#EFF4F0] text-[#14241E] border border-[#DCE5DF] text-[13.5px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
          >
            <PictureInPicture size={16} weight="duotone" className="text-[#1B7F5C]" />
            <span>{floatingHudOpen ? '收起悬浮督学条' : '呼出悬浮督学条'}</span>
          </button>
        </div>
      </header>

      {/* Top Key Telemetry Cards: 28 Kaoyan Hero Countdown + Live Remaining Time + Discipline Progress */}
      <section
        className="grid grid-cols-1 md:grid-cols-12 gap-4"
        aria-label="28 考研初试倒计时与今日节奏指标"
      >
        {/* 1. HERO: 28 Kaoyan Countdown + Stage Switcher */}
        <div className="md:col-span-5 qh-card border-l-[3px] border-l-[#1B7F5C] p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#15694B]">
              <Target size={15} weight="duotone" className="text-[#1B7F5C]" />
              <span>28 考研初试倒计时</span>
            </span>
            <span className="text-[11px] font-mono-num font-medium text-[#52665E] bg-[#F7F9F7] border border-[#DCE5DF] px-2 py-0.5 rounded-full">
              初试 {examTargetDate}
            </span>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="font-mono-num text-[30px] font-semibold text-[#1B7F5C] leading-none tracking-tight">
                {examCountdownDays}{' '}
                <span className="text-[15px] font-medium text-[#14241E]">天</span>
              </div>
              <div className="mt-1.5 text-[12px] text-[#52665E]">
                目标：{targetUniv} · {targetMajor} |{' '}
                {todayKey >= '2026-12-26'
                  ? '备考正式启程 · 每日稳步推进'
                  : '明日正式起跑'}
              </div>
            </div>

            {/* Interactive Foundation / Reinforcement / Sprint Stage Switcher */}
            <div
              className="flex items-center gap-1 p-1 rounded-[10px] bg-[#EFF4F0] border border-[#DCE5DF] shrink-0"
              role="radiogroup"
              aria-label="考研备考阶段切换"
            >
              {STAGE_OPTIONS.map((opt) => {
                const active = currentStage === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    title={opt.hint}
                    onClick={() => setStudyStage(opt.key)}
                    className={`px-2.5 py-1 rounded-[7px] text-[12px] font-medium whitespace-nowrap transition qh-focus-ring ${
                      active
                        ? 'bg-[#1B7F5C] text-white shadow-[0_1px_2px_rgba(20,36,30,0.12)]'
                        : 'text-[#52665E] hover:text-[#14241E]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 2. Live Ticking Today Remaining Usable Time */}
        <div className="md:col-span-4 qh-card p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#52665E]">
              <Clock size={15} weight="duotone" className="text-[#1B7F5C]" />
              <span>今日剩余可用时间</span>
            </span>
            <span className="text-[11px] font-mono-num text-[#7C8F87]">
              至 23:59:59
            </span>
          </div>

          <div className="mt-2 font-mono-num text-[26px] font-semibold tracking-tight text-[#14241E] leading-none">
            {formatHMS(remainingTodaySeconds)}
          </div>

          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11.5px] text-[#52665E]">
              <span>
                学习预算{' '}
                <strong className="font-mono-num text-[#14241E]">
                  {todayWorkload.completedMinutes}
                </strong>{' '}
                / {todayWorkload.budgetMinutes} 分钟
              </span>
              <span className="font-mono-num font-semibold text-[#15694B]">
                {budgetProgressPct}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#EFF4F0] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1B7F5C] transition-all duration-300"
                style={{ width: `${budgetProgressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* 3. Today Progress & Discipline Score */}
        <div className="md:col-span-3 qh-card p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#52665E]">
              <CheckCircle size={15} weight="duotone" className="text-[#1B7F5C]" />
              <span>今日学律进度</span>
            </span>
            <span className="font-mono-num text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
              自律 {state.studentProfile.disciplineScore}
            </span>
          </div>

          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-[26px] font-semibold text-[#14241E] leading-none">
              {completedTodayCount} / {todayTasks.length}
            </span>
            <span className="text-[12px] text-[#52665E]">项已完成</span>
          </div>

          <div className="mt-3 flex items-center justify-between text-[11.5px] gap-2">
            {overdueTasks.length > 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('curriculum')}
                className="inline-flex items-center gap-1 text-[#9A5507] hover:underline font-medium truncate"
              >
                <Warning size={13} weight="duotone" className="shrink-0" />
                <span className="truncate">{overdueTasks.length} 项逾期重排</span>
              </button>
            ) : (
              <span className="text-[#52665E] truncate">
                负荷{' '}
                <strong className="font-mono-num text-[#14241E]">
                  {todayWorkload.utilizationPct}%
                </strong>
              </span>
            )}
            <span className="font-mono-num text-[#7C8F87] shrink-0">
              {unresolvedMistakes.length} 道错题
            </span>
          </div>
        </div>
      </section>

      {/* Secondary Row: Compact Today Flashcards Progress + 14-Day Mini Heatmap Strip */}
      <section
        className="grid grid-cols-1 lg:grid-cols-12 gap-4"
        aria-label="今日闪卡背词进度与 14 天打卡微热力条"
      >
        {/* 1. Compact Today Flashcard Vocab Progress Card */}
        <div className="lg:col-span-7 qh-card p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Cards size={18} weight="duotone" className="text-[#1B7F5C] shrink-0" />
              <h2 className="text-[14.5px] font-semibold text-[#14241E]">
                今日闪卡背词
              </h2>
              <span className="font-mono-num text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
                {vocabReviewedToday} / {dailyVocabGoal} 张
              </span>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('flashcards')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              <span>去背词</span>
              <ArrowRight size={13} weight="bold" />
            </button>
          </div>

          <div className="space-y-2">
            <div className="h-1.5 w-full rounded-full bg-[#EFF4F0] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1B7F5C] transition-all duration-300"
                style={{ width: `${Math.max(vocabReviewedToday > 0 ? 4 : 0, vocabProgressPct)}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F7F9F7] border border-[#DCE5DF] text-[#52665E]">
                  <span>英语一词汇</span>
                  <strong className="font-mono-num text-[#15694B]">
                    {dueEngVocabCount} 待背
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F7F9F7] border border-[#DCE5DF] text-[#52665E]">
                  <span>数二公式</span>
                  <strong className="font-mono-num text-[#15694B]">
                    {dueMathFormulaCount} 待背
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F7F9F7] border border-[#DCE5DF] text-[#52665E]">
                  <span>南大生物</span>
                  <strong className="font-mono-num text-[#15694B]">
                    {dueBioTermCount} 待背
                  </strong>
                </span>
              </div>
              <span className="font-mono-num text-[#7C8F87] shrink-0">
                共 {totalDueFlashcards} 张到期 · 达成 {vocabProgressPct}%
              </span>
            </div>
          </div>
        </div>

        {/* 2. Compact 14-Day Study Check-In Mini Heatmap Strip */}
        <div className="lg:col-span-5 qh-card p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ChartLineUp
                size={17}
                weight="duotone"
                className="text-[#1B7F5C] shrink-0"
              />
              <h2 className="text-[14.5px] font-semibold text-[#14241E] truncate">
                14 天打卡微热力条
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#15694B] hover:underline whitespace-nowrap shrink-0"
            >
              <span>60 天学情档案</span>
              <CaretRight size={13} />
            </button>
          </div>

          <div
            className="grid gap-1.5 items-center"
            style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}
            role="img"
            aria-label={`近 14 天学习打卡热力条，累计活跃 ${activeDays14} 天，共专注 ${totalHours14} 小时`}
          >
            {heatmap14Days.map((day) => (
              <button
                key={day.dateKey}
                type="button"
                onClick={() => onNavigate('analytics')}
                title={`${day.dateKey} · 专注 ${day.focusMinutes} 分钟 · 完成 ${day.tasksDone} 项任务 · 闪卡 ${day.vocabDone} 张`}
                className={`h-7 rounded-[6px] border transition-transform hover:scale-110 qh-focus-ring ${
                  day.isToday
                    ? 'border-[#1B7F5C] ring-1 ring-[#1B7F5C]/30'
                    : 'border-transparent'
                }`}
                style={{ backgroundColor: getHeatmapTileColor(day.level) }}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#52665E]">
            {activeDays14 === 0 ? (
              <span className="text-[#52665E]">
                尚未点亮打卡格 · 完成今天第 1 个专注或背词任务即可开启连续打卡
              </span>
            ) : (
              <span className="font-mono-num">
                近 14 天活跃{' '}
                <strong className="text-[#14241E]">{activeDays14}/14</strong> 天 ·{' '}
                <strong className="text-[#15694B]">{totalHours14}h</strong>
              </span>
            )}
            <div className="flex items-center gap-1 text-[10.5px] text-[#7C8F87] shrink-0">
              <span>少</span>
              {([0, 1, 2, 3, 4] as const).map((lv) => (
                <span
                  key={lv}
                  className="w-2.5 h-2.5 rounded-[3px]"
                  style={{ backgroundColor: getHeatmapTileColor(lv) }}
                />
              ))}
              <span>多</span>
            </div>
          </div>
        </div>
      </section>

      {/* Daily Study Contract & FSRS Memory Rescue Card */}
      <section
        className="qh-card p-4 sm:p-5 space-y-3.5"
        aria-label="今日学习契约与遗忘抢救"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <BellRinging
              size={18}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0"
            />
            <h2 className="text-[15px] font-semibold text-[#14241E]">
              今日学习契约 &amp; 遗忘抢救
            </h2>
            <span
              className={`font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                contractsDoneCount === 2
                  ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                  : 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
              }`}
            >
              {contractsDoneCount === 2
                ? '2/2 契约全部履约'
                : `${contractsDoneCount}/2 契约已达成`}
            </span>
          </div>

          {/* Subtle Remote Guardian Webhook Armed Status Chip */}
          <button
            type="button"
            onClick={handleJumpToWebhookSettings}
            title="点击前往设置页配置哥哥远程督学 Webhook"
            className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium px-2.5 py-1 rounded-full border whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
              webhookArmed
                ? 'bg-[#E7F4EE] hover:bg-[#D9EFE4] text-[#15694B] border-[#B9DEC9]'
                : state.webhookConfig.enabled
                  ? 'bg-[#FEF6E7] hover:bg-[#FDECC8] text-[#9A5507] border-[#F2D6A2]'
                  : 'bg-[#F7F9F7] hover:bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
            }`}
          >
            <Broadcast
              size={13}
              weight="duotone"
              className={
                webhookArmed
                  ? 'text-[#1B7F5C]'
                  : state.webhookConfig.enabled
                    ? 'text-[#B4690E]'
                    : 'text-[#7C8F87]'
              }
            />
            {webhookArmed && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#1B7F5C] qh-pulse-dot" />
            )}
            <span>
              {guardianName}远程督学：
              {webhookArmed
                ? '已布防'
                : state.webhookConfig.enabled
                  ? '待填链接'
                  : '默认关闭'}
            </span>
            <CaretRight size={12} />
          </button>
        </div>

        {/* Two Live Checkable Contract Rows */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Row 1: Morning Vocab Contract */}
          <div
            className={`rounded-[12px] border p-3.5 flex items-center justify-between gap-3 transition ${
              morningContractDone
                ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <CheckCircle
                size={20}
                weight={morningContractDone ? 'fill' : 'regular'}
                className={`mt-0.5 shrink-0 ${
                  morningContractDone ? 'text-[#1B7F5C]' : 'text-[#BCCAC2]'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Sun
                    size={14}
                    weight="duotone"
                    className="text-[#1B7F5C] shrink-0"
                  />
                  <span className="text-[13.5px] font-semibold text-[#14241E]">
                    早读背词契约
                  </span>
                  <span className="font-mono-num text-[11.5px] font-semibold text-[#15694B]">
                    {vocabReviewedToday} / {morningVocabTarget} 词
                  </span>
                  {!dailyContract.enableMorningVocab && (
                    <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-[#EFF4F0] text-[#7C8F87] border border-[#DCE5DF]">
                      已暂停
                    </span>
                  )}
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-[#EFF4F0] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1B7F5C] transition-all duration-300"
                    style={{
                      width: `${Math.max(vocabReviewedToday > 0 ? 5 : 0, morningContractPct)}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {morningContractDone ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] text-[11.5px] font-semibold whitespace-nowrap shrink-0">
                <CheckCircle size={13} weight="fill" />
                <span>已履约</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('flashcards')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12px] font-semibold whitespace-nowrap shrink-0 transition active:scale-[0.98] qh-focus-ring"
              >
                <span>去早读背词</span>
                <ArrowRight size={13} weight="bold" />
              </button>
            )}
          </div>

          {/* Row 2: Evening Review Quiz Contract */}
          <div
            className={`rounded-[12px] border p-3.5 flex items-center justify-between gap-3 transition ${
              eveningContractDone
                ? 'border-[#B9DEC9] bg-[#F3FBF7]'
                : 'border-[#DCE5DF] bg-[#FAFDFB]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <CheckCircle
                size={20}
                weight={eveningContractDone ? 'fill' : 'regular'}
                className={`mt-0.5 shrink-0 ${
                  eveningContractDone ? 'text-[#1B7F5C]' : 'text-[#BCCAC2]'
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <MoonStars
                    size={14}
                    weight="duotone"
                    className="text-[#1B7F5C] shrink-0"
                  />
                  <span className="text-[13.5px] font-semibold text-[#14241E]">
                    晚间复盘随堂考
                  </span>
                  <span className="font-mono-num text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EFF4F0] text-[#52665E] border border-[#DCE5DF] whitespace-nowrap">
                    每日 {eveningQuizTime}
                  </span>
                  {!dailyContract.enableEveningQuiz && (
                    <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-[#EFF4F0] text-[#7C8F87] border border-[#DCE5DF]">
                      已暂停
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11.5px] text-[#52665E] truncate">
                  {eveningContractDone
                    ? '今日晚间随堂复盘已打卡，巩固记录已写入学情档案'
                    : '快速验收当日数二 / 英一核心考点与错题，防止学完即忘'}
                </p>
              </div>
            </div>

            {eveningContractDone ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] text-[11.5px] font-semibold whitespace-nowrap shrink-0">
                <CheckCircle size={13} weight="fill" />
                <span>已履约</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('exam', { examTab: 'after_class' })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[9px] bg-white hover:bg-[#E7F4EE] border border-[#B9DEC9] text-[#15694B] text-[12px] font-semibold whitespace-nowrap shrink-0 transition active:scale-[0.98] qh-focus-ring"
              >
                <span>立即复盘测</span>
                <ArrowRight size={13} weight="bold" />
              </button>
            )}
          </div>
        </div>

        {/* FSRS Memory Critical Rescue Alert Bar */}
        {memoryRescueItems.totalCount > 0 ? (
          <div
            role="status"
            className="rounded-[12px] border border-[#F2D6A2] bg-[#FEF6E7] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-[9px] bg-[#B4690E] text-white flex items-center justify-center shrink-0 mt-0.5">
                <Brain size={17} weight="duotone" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold text-[#7A4406]">
                    FSRS 遗忘临界预警：{memoryRescueItems.totalCount} 项急需抢救
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#9A5507] border border-[#F2D6A2] whitespace-nowrap">
                    最低保持率 {memoryRescueItems.lowestRetention}%
                  </span>
                </div>
                <p className="mt-0.5 text-[11.5px] text-[#8C5514] leading-relaxed">
                  {memoryRescueItems.nodes.length} 个知识点 ·{' '}
                  {memoryRescueItems.flashcards.length} 张闪卡保持率已低于{' '}
                  {dailyContract.memoryRescueThreshold}%
                  {topRescueNodeTitle ? (
                    <>
                      {' · 最紧急：'}
                      <MathText text={topRescueNodeTitle} />
                    </>
                  ) : null}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => startMemoryRescueDrill()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#B4690E] hover:bg-[#9A5507] text-white text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition active:scale-[0.98] qh-focus-ring"
            >
              <Warning size={15} weight="duotone" />
              <span>3 分钟立即抢救</span>
              <ArrowRight size={13} weight="bold" />
            </button>
          </div>
        ) : (
          <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#15694B]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Brain size={15} weight="duotone" className="text-[#1B7F5C] shrink-0" />
              <span>
                {hasReviewedMemoryUnits
                  ? `FSRS 记忆曲线状态健康：全部已学知识点与闪卡保持率均 ≥ ${dailyContract.memoryRescueThreshold}%`
                  : 'FSRS 记忆追踪已就绪 · 完成今日第 1 次背词或随堂测验后自动建立遗忘曲线'}
              </span>
            </span>
            <span className="font-mono-num text-[11px] font-semibold">
              {hasReviewedMemoryUnits ? '暂无临界遗忘项' : '等待首次学习'}
            </span>
          </div>
        )}
      </section>

      {/* Main 2-Column Workspace (~65% Left / ~35% Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Active Focus Banner + Categorized Task Panel */}
        <div className="lg:col-span-8 space-y-5">
          {/* Active Focus Live Bar */}
          {state.focus.isActive && (
            <section className="rounded-[14px] border border-[#B9DEC9] bg-[#F2FAF6] p-4 shadow-[0_1px_2px_rgba(27,127,92,0.06)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full ${
                        state.focus.isPaused
                          ? 'bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2]'
                          : 'bg-[#1B7F5C] text-white'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          state.focus.isPaused
                            ? 'bg-[#B4690E]'
                            : 'bg-white qh-pulse-dot'
                        }`}
                      />
                      <span>
                        {state.focus.isPaused ? '专注已暂停' : '专注计时中'}
                      </span>
                    </span>
                    {state.focus.courseId && courseMap.get(state.focus.courseId) && (
                      <span className="text-[12px] font-medium text-[#15694B]">
                        {courseMap.get(state.focus.courseId)?.shortName}
                      </span>
                    )}
                    {isSettingsLocked && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15694B] bg-white border border-[#B9DEC9] px-2 py-0.5 rounded-full">
                        <LockKey size={11} weight="duotone" />
                        <span>防放水锁生效</span>
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 text-[15px] font-semibold text-[#14241E]">
                    <MathText text={state.focus.taskTitle} />
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="font-mono-num text-[24px] font-semibold text-[#14241E] leading-none">
                      {formatMMSS(focusRemainingSeconds)}
                    </div>
                    <div className="text-[11px] font-mono-num text-[#52665E] mt-1">
                      已专注 {formatMMSS(state.focus.elapsedSeconds)} /{' '}
                      {state.focus.targetMinutes}m
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={state.focus.isPaused ? resumeFocus : pauseFocus}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-[10px] bg-white border border-[#DCE5DF] hover:bg-[#EFF4F0] text-[#14241E] text-[12.5px] font-medium whitespace-nowrap transition active:scale-[0.98]"
                    >
                      {state.focus.isPaused ? (
                        <>
                          <Play size={14} weight="fill" />
                          <span>继续</span>
                        </>
                      ) : (
                        <>
                          <Pause size={14} weight="fill" />
                          <span>暂停</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setFocusStudioOpen(true)}
                      title="进入沉浸自习室全屏模式"
                      aria-label="进入沉浸自习室全屏模式"
                      className="inline-flex items-center justify-center p-2 rounded-[10px] bg-white border border-[#DCE5DF] hover:bg-[#EFF4F0] text-[#15694B] transition active:scale-[0.98]"
                    >
                      <CornersOut size={15} weight="bold" />
                    </button>

                    <button
                      type="button"
                      onClick={stopFocus}
                      aria-label="结束当前专注"
                      className="inline-flex items-center justify-center p-2 rounded-[10px] bg-white border border-[#DCE5DF] hover:bg-[#FCECEC] hover:border-[#F3BEBE] hover:text-[#B32626] text-[#52665E] transition active:scale-[0.98]"
                    >
                      <Stop size={15} weight="fill" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCompleteAndQuiz()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12.5px] font-medium whitespace-nowrap transition active:scale-[0.98]"
                    >
                      <Exam size={15} weight="duotone" />
                      <span>学完·进随堂考</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-3 h-1.5 w-full rounded-full bg-white/80 overflow-hidden border border-[#CFE7DA]">
                <div
                  className="h-full rounded-full bg-[#1B7F5C] transition-all duration-300"
                  style={{ width: `${Math.max(2, focusProgressPct)}%` }}
                />
              </div>
            </section>
          )}

          {/* Categorized Daily Tasks Panel */}
          <section className="qh-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#14241E]">
                  今日考研任务分类面板
                </h2>
                <p className="text-[12.5px] text-[#52665E] mt-0.5">
                  主攻考研数学二与英语一，覆盖新知学习、间隔复习、随堂练习与错题攻克
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('curriculum')}
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#15694B] hover:text-[#1B7F5C] whitespace-nowrap"
              >
                <span>课程与自动排期</span>
                <ArrowRight size={14} />
              </button>
            </div>

            {/* Category Filter Tabs */}
            <div
              className="flex flex-wrap items-center gap-1.5 pb-4 mb-4 border-b border-[#DCE5DF]"
              role="tablist"
              aria-label="今日任务分类筛选"
            >
              {categoryTabs.map((tab) => {
                const active = selectedCategory === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[12.5px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
                      active
                        ? 'bg-[#1B7F5C] text-white'
                        : 'bg-[#EFF4F0] text-[#52665E] hover:bg-[#E4EDE7] hover:text-[#14241E]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono-num text-[11px] px-1.5 py-0.5 rounded-full leading-none ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-[#52665E]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Task List */}
            {filteredTasks.length === 0 ? (
              <div className="py-10 px-4 text-center rounded-[12px] bg-[#F7F9F7] border border-dashed border-[#DCE5DF]">
                <BookOpen
                  size={28}
                  weight="duotone"
                  className="mx-auto text-[#7C8F87]"
                />
                <div className="mt-2.5 text-[14px] font-medium text-[#14241E]">
                  当前分类暂无今日待办任务
                </div>
                <p className="mt-1 text-[12.5px] text-[#52665E]">
                  你可以切换其他分类，或在课程中心调整排期与新增考研专题。
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('curriculum')}
                  className="mt-3.5 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white border border-[#DCE5DF] hover:bg-[#EFF4F0] text-[#14241E] text-[12.5px] font-medium whitespace-nowrap transition"
                >
                  <span>前往考研课程与排期</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredTasks.map((task) => {
                  const course = courseMap.get(task.courseId);
                  const node = nodeMap.get(task.nodeId);
                  const catMeta = CATEGORY_META[task.category];
                  const CatIcon = catMeta.icon;
                  const isCompleted = task.status === 'completed';
                  const isThisRunning =
                    state.focus.isActive && state.focus.taskId === task.id;
                  const mastery = node?.mastery ?? 0;
                  const isPrimaryKaoyan =
                    course?.category === 'kaoyan_math' ||
                    course?.category === 'kaoyan_english';

                  return (
                    <article
                      key={task.id}
                      className={`rounded-[12px] border p-4 transition ${
                        isThisRunning
                          ? 'border-[#1B7F5C] bg-[#F5FBF8] shadow-[0_1px_3px_rgba(27,127,92,0.1)]'
                          : isCompleted
                            ? 'border-[#E6EDE8] bg-[#FAFBF9]'
                            : isPrimaryKaoyan
                              ? 'border-[#DCE5DF] border-l-[3px] border-l-[#1B7F5C] bg-white hover:border-[#B9DEC9]'
                              : 'border-[#DCE5DF] bg-white hover:border-[#C2D4C9]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        {/* Left Info */}
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => toggleTaskComplete(task.id)}
                            aria-label={
                              isCompleted ? '标记为未完成' : '标记为已完成'
                            }
                            className={`mt-0.5 shrink-0 rounded-full transition qh-focus-ring ${
                              isCompleted
                                ? 'text-[#1B7F5C]'
                                : 'text-[#BCCAC2] hover:text-[#1B7F5C]'
                            }`}
                          >
                            <CheckCircle
                              size={21}
                              weight={isCompleted ? 'fill' : 'regular'}
                            />
                          </button>

                          <div className="min-w-0 flex-1">
                            {/* Metadata Pills */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border ${catMeta.pillClass}`}
                              >
                                <CatIcon size={12} weight="duotone" />
                                <span>{catMeta.label}</span>
                              </span>

                              {course && (
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F7F9F7] text-[#52665E] border border-[#DCE5DF]">
                                  <span
                                    className="w-1.5 h-1.5 rounded-full shrink-0"
                                    style={{
                                      backgroundColor:
                                        course.color || '#1B7F5C',
                                    }}
                                  />
                                  <span>{course.shortName}</span>
                                </span>
                              )}

                              {isPrimaryKaoyan && !isCompleted && (
                                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
                                  <Star size={10} weight="fill" />
                                  <span>主攻核心</span>
                                </span>
                              )}

                              {task.scheduledSlot && (
                                <span className="text-[11px] font-mono-num text-[#7C8F87]">
                                  {task.scheduledSlot}
                                </span>
                              )}

                              {task.quizPassed && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-mono-num font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B]">
                                  已随堂过关
                                  {task.quizScore !== undefined
                                    ? ` ${task.quizScore}分`
                                    : ''}
                                </span>
                              )}
                            </div>

                            {/* Task Title with KaTeX support */}
                            <h3
                              className={`mt-1.5 text-[14.5px] font-semibold leading-snug ${
                                isCompleted
                                  ? 'line-through text-[#7C8F87]'
                                  : 'text-[#14241E]'
                              }`}
                            >
                              <MathText text={task.title} />
                            </h3>

                            {task.description && (
                              <p className="mt-1 text-[12px] text-[#52665E] leading-relaxed">
                                <MathText text={task.description} />
                              </p>
                            )}

                            {/* Time + Mastery Bar */}
                            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[#52665E]">
                              <span className="inline-flex items-center gap-1 font-mono-num">
                                <Clock size={13} className="text-[#7C8F87]" />
                                <span>预计 {task.plannedMinutes} 分钟</span>
                                {task.actualMinutes > 0 && (
                                  <span className="text-[#15694B]">
                                    （已学 {task.actualMinutes}m）
                                  </span>
                                )}
                              </span>

                              {node && (
                                <span className="inline-flex items-center gap-2">
                                  <span className="text-[11.5px] text-[#52665E]">
                                    掌握度{' '}
                                    <strong className="font-mono-num text-[#14241E]">
                                      {mastery}%
                                    </strong>
                                  </span>
                                  <span className="w-20 h-1.5 rounded-full bg-[#EFF4F0] overflow-hidden inline-block">
                                    <span
                                      className={`block h-full rounded-full ${
                                        mastery < 60
                                          ? 'bg-[#B4690E]'
                                          : 'bg-[#1B7F5C]'
                                      }`}
                                      style={{ width: `${mastery}%` }}
                                    />
                                  </span>
                                </span>
                              )}
                            </div>

                            {/* Inline Active Pomodoro / Focus Timer when running */}
                            {isThisRunning && (
                              <div className="mt-3 pt-2.5 border-t border-[#CFE7DA] flex items-center justify-between gap-3">
                                <div className="inline-flex items-center gap-2 text-[12px] font-medium text-[#15694B]">
                                  <Timer
                                    size={15}
                                    weight="duotone"
                                    className="text-[#1B7F5C]"
                                  />
                                  <span>
                                    {state.focus.isPaused
                                      ? '番茄钟已暂停'
                                      : '番茄专注进行中'}
                                  </span>
                                  <span className="font-mono-num font-semibold text-[#14241E]">
                                    剩余 {formatMMSS(focusRemainingSeconds)}
                                  </span>
                                </div>
                                <div className="w-28 h-1.5 rounded-full bg-white border border-[#CFE7DA] overflow-hidden">
                                  <div
                                    className="h-full bg-[#1B7F5C] rounded-full transition-all duration-300"
                                    style={{
                                      width: `${Math.max(4, focusProgressPct)}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Right Actions */}
                        <div className="flex items-center gap-2 shrink-0 sm:pl-2">
                          {!isCompleted && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isThisRunning) {
                                  if (state.focus.isPaused) resumeFocus();
                                  else pauseFocus();
                                } else {
                                  startFocusTask(task.id);
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-[12.5px] font-medium whitespace-nowrap border transition active:scale-[0.98] qh-focus-ring ${
                                isThisRunning
                                  ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9] hover:bg-[#D9EFE4]'
                                  : 'bg-white text-[#14241E] border-[#DCE5DF] hover:bg-[#EFF4F0]'
                              }`}
                            >
                              {isThisRunning && !state.focus.isPaused ? (
                                <>
                                  <Pause size={13} weight="fill" />
                                  <span>暂停</span>
                                </>
                              ) : (
                                <>
                                  <Play size={13} weight="fill" />
                                  <span>
                                    {isThisRunning ? '继续专注' : '开始专注'}
                                  </span>
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleCompleteAndQuiz(task.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-[12.5px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
                              isCompleted
                                ? 'bg-white border border-[#DCE5DF] text-[#52665E] hover:bg-[#EFF4F0] hover:text-[#14241E]'
                                : 'bg-[#1B7F5C] hover:bg-[#15694B] text-white'
                            }`}
                          >
                            <Exam size={14} weight="duotone" />
                            <span>
                              {isCompleted ? '复测巩固' : '学完·进随堂考'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT RAIL (~35%): Win11 High-Discipline Supervision Card + Weekly Chart + Assessments */}
        <div className="lg:col-span-4 space-y-5">
          {/* 1. Win11 High-Discipline Takeover Supervision Card */}
          <section className="qh-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {isDistracted ? (
                  <ShieldWarning
                    size={19}
                    weight="duotone"
                    className="text-[#C43131] shrink-0"
                  />
                ) : (
                  <ShieldCheck
                    size={19}
                    weight="duotone"
                    className="text-[#1B7F5C] shrink-0"
                  />
                )}
                <h2 className="text-[15px] font-semibold text-[#14241E] truncate">
                  {osShortLabel} 强自律接管卡
                </h2>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${
                  isDistracted
                    ? 'bg-[#FCECEC] text-[#B32626] border-[#F3BEBE]'
                    : 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isDistracted
                      ? 'bg-[#C43131] qh-pulse-dot'
                      : 'bg-[#1B7F5C] qh-pulse-dot'
                  }`}
                />
                <span>{isDistracted ? '分心告警' : '监护运行中'}</span>
              </span>
            </div>

            {/* Key Discipline Badges: Lv.3 · 30s 严管, 防反悔锁, 今日破戒次数 */}
            <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold text-[#14241E] font-mono-num">
                  {SUPERVISION_SHORT_NAME[state.supervision.level]} ·{' '}
                  {state.supervision.distractionGraceSeconds}s 严管
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-mono-num font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                    todayBreakageCount > 0
                      ? 'bg-[#FCECEC] text-[#B32626] border-[#F3BEBE]'
                      : 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                  }`}
                >
                  {todayBreakageCount > 0 && (
                    <WarningOctagon size={12} weight="duotone" />
                  )}
                  <span>今日破戒 {todayBreakageCount} 次</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                <span
                  className={`inline-flex items-center gap-1 font-medium px-2 py-0.5 rounded-full border whitespace-nowrap ${
                    isSettingsLocked
                      ? 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]'
                      : state.supervision.strictLockDuringFocus
                        ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                        : 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
                  }`}
                >
                  <LockKey size={12} weight="duotone" />
                  <span>
                    专注期防反悔锁：
                    {isSettingsLocked
                      ? '已锁定'
                      : state.supervision.strictLockDuringFocus
                        ? '已开启'
                        : '未开启'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="text-[#15694B] hover:underline font-medium whitespace-nowrap"
                >
                  规则设置
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9] whitespace-nowrap">
                  <MonitorPlay size={12} weight="duotone" className="shrink-0" />
                  <span className="font-mono-num">
                    B站网课白名单已启用 ({studyTitleWhitelistCount} 词)
                  </span>
                </span>
              </div>
            </div>

            {/* Enforcement Level Selector Pill (Guards downgrade when settings locked) */}
            <div>
              <div className="flex items-center justify-between text-[11.5px] text-[#52665E] mb-1.5">
                <span>接管档位快捷切换</span>
                {isSettingsLocked && (
                  <span className="text-[11px] font-medium text-[#9A5507]">
                    专注中不可降档
                  </span>
                )}
              </div>
              <div
                className="flex items-center gap-1 p-1 rounded-[10px] bg-[#EFF4F0] border border-[#DCE5DF]"
                role="radiogroup"
                aria-label="电脑接管强度快捷切换"
              >
                {levelOptions.map((opt) => {
                  const selected = state.supervision.level === opt.level;
                  const lockedDowngrade =
                    isSettingsLocked &&
                    SUPERVISION_RANK[opt.level] <
                      SUPERVISION_RANK[state.supervision.level];
                  return (
                    <button
                      key={opt.level}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={lockedDowngrade}
                      title={
                        lockedDowngrade
                          ? '专注期防放水锁生效中，完成后方可调低强度'
                          : undefined
                      }
                      onClick={() => updateSettings({ level: opt.level })}
                      className={`${
                        opt.level === 'exam_lock' ? 'flex-[1.45]' : 'flex-1'
                      } px-2 py-1.5 rounded-[8px] text-[11.5px] font-medium whitespace-nowrap transition text-center ${
                        selected
                          ? 'bg-[#1B7F5C] text-white shadow-[0_1px_2px_rgba(20,36,30,0.12)]'
                          : lockedDowngrade
                            ? 'text-[#9BAEA6] opacity-60 cursor-not-allowed'
                            : 'text-[#52665E] hover:text-[#14241E]'
                      }`}
                    >
                      {opt.short}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Active Window Telemetry */}
            <div
              className={`rounded-[12px] border p-3.5 transition ${
                isDistracted
                  ? 'bg-[#FCECEC]/75 border-[#F3BEBE]'
                  : 'bg-[#F7F9F7] border-[#DCE5DF]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11.5px]">
                <span className="inline-flex items-center gap-1.5 text-[#52665E] font-medium">
                  <Desktop size={14} weight="duotone" />
                  <span>
                    {isElectron
                      ? `${osShortLabel} 前台窗口遥测`
                      : '前台监控（演示遥测）'}
                  </span>
                </span>
                <span
                  className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${windowClassBadge.className}`}
                >
                  {windowClassBadge.label}
                </span>
              </div>

              <div className="mt-2 text-[13.5px] font-semibold text-[#14241E] truncate">
                {activeWindow?.appName || 'QingHe StudyOS'}
              </div>
              <div className="text-[11.5px] text-[#52665E] truncate mt-0.5">
                {activeWindow?.windowTitle || '青禾学律 · 28考研督学工作台'}
              </div>

              {!isDistracted &&
                activeWindow?.classification === 'whitelist' &&
                (activeWindow.matchedStudyKeyword || activeWindow.reason) && (
                  <div className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-[8px] border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-1 text-[11px] font-semibold text-[#15694B]">
                    <MonitorPlay size={12} weight="duotone" className="shrink-0" />
                    <span className="truncate">
                      {activeWindow.reason ||
                        `网课白名单放行（命中「${activeWindow.matchedStudyKeyword}」）`}
                    </span>
                  </div>
                )}

              {/* Visible Warning Countdown Bar during Distraction / Demo */}
              {isDistracted && (
                <div className="mt-3 pt-2.5 border-t border-[#F3BEBE] space-y-1.5">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="font-mono-num font-semibold text-[#B32626]">
                      宽限倒计时：{state.focus.distractionStreakSeconds}s /{' '}
                      {graceSeconds}s
                    </span>
                    <button
                      type="button"
                      onClick={cancelSimulatedDistraction}
                      className="text-[11px] font-medium text-[#15694B] hover:underline whitespace-nowrap"
                    >
                      切回学习
                    </button>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white overflow-hidden">
                    <div
                      className="h-full bg-[#C43131] rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(10, distractionPct)}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#9A2525]">
                    满额将自动执行：
                    {state.supervision.level === 'exam_lock'
                      ? `Lv.3 全屏随堂考解锁（≥${state.supervision.passThreshold}%）`
                      : state.supervision.level === 'focus'
                        ? 'Lv.2 自动最小化并扣自律分'
                        : 'Lv.1 桌面温和督学提醒'}
                  </div>
                </div>
              )}
            </div>

            {/* Today's Focus vs Distraction KPI Split */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-[10px] bg-[#F7F9F7] border border-[#DCE5DF] px-3 py-2.5">
                <div className="text-[11.5px] text-[#52665E]">今日专注</div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-mono-num text-[20px] font-semibold text-[#1B7F5C] leading-none">
                    {todayStat?.focusMinutes ?? 0}
                  </span>
                  <span className="text-[11.5px] text-[#52665E]">分钟</span>
                </div>
              </div>
              <div className="rounded-[10px] bg-[#F7F9F7] border border-[#DCE5DF] px-3 py-2.5">
                <div className="text-[11.5px] text-[#52665E]">今日摸鱼</div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span
                    className={`font-mono-num text-[20px] font-semibold leading-none ${
                      (todayStat?.distractionMinutes ?? 0) > 15
                        ? 'text-[#C43131]'
                        : (todayStat?.distractionMinutes ?? 0) > 0
                          ? 'text-[#B4690E]'
                          : 'text-[#14241E]'
                    }`}
                  >
                    {todayStat?.distractionMinutes ?? 0}
                  </span>
                  <span className="text-[11.5px] text-[#52665E]">
                    分钟（{todayStat?.distractionCount ?? 0}次）
                  </span>
                </div>
              </div>
            </div>

            {/* Interactive Demo Triggers */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (isSimulatingDistraction) {
                    cancelSimulatedDistraction();
                  } else {
                    simulateDistraction(
                      'Steam / Bilibili',
                      'Steam 客户端 · 哔哩哔哩 (bilibili.com) 娱乐推荐'
                    );
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] hover:bg-[#FDECC8] text-[#9A5507] text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <Warning size={16} weight="duotone" />
                <span>
                  {isSimulatingDistraction
                    ? '摸鱼告警倒计时中（点此取消）'
                    : '模拟检测到摸鱼 (Steam/B站)'}
                </span>
              </button>

              <button
                type="button"
                onClick={simulateBilibiliStudyAllowed}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] hover:bg-[#D9EFE4] text-[#15694B] text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <MonitorPlay size={16} weight="duotone" />
                <span>模拟 B站听高数课 (白名单放行)</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  triggerExamLock(
                    '主动体验 Lv.3 随堂考锁屏：请现场完成 28 考研核心随堂测验达标解锁',
                    '随堂考锁屏演练',
                    `青禾学律 · ${osShortLabel} 强制考评锁屏模式`
                  )
                }
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC] hover:bg-[#F9DADA] text-[#B32626] text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <LockKey size={16} weight="duotone" />
                <span>立即体验随堂考锁屏</span>
              </button>
            </div>
          </section>

          {/* 2. Weekly Learning Rhythm & Mastery Mini Chart */}
          <section className="qh-card p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ChartBar
                  size={18}
                  weight="duotone"
                  className="text-[#1B7F5C]"
                />
                <h2 className="text-[15px] font-semibold text-[#14241E]">
                  本周学习节奏与掌握度
                </h2>
              </div>
              <span className="font-mono-num text-[12px] font-semibold text-[#15694B]">
                {weeklyFocusTotal} 分钟
              </span>
            </div>

            <div className="flex items-center justify-between text-[11.5px] text-[#52665E]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[3px] bg-[#1B7F5C]" />
                  <span>专注时长</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[3px] bg-[#C4D3CB]" />
                  <span>摸鱼时长</span>
                </span>
              </div>
              <span>
                总掌握度{' '}
                <strong className="font-mono-num text-[#14241E]">
                  {overallAvgMastery}%
                </strong>
              </span>
            </div>

            {weeklyChartData.length === 0 || !hasWeeklyActivity ? (
              <div className="min-h-[164px] w-full rounded-[12px] border border-dashed border-[#DCE5DF] bg-[#F7F9F7] px-4 py-5 flex flex-col items-center justify-center text-center">
                <ChartBar
                  size={24}
                  weight="duotone"
                  className="text-[#7C8F87]"
                />
                <div className="mt-2 text-[13px] font-semibold text-[#14241E]">
                  本周尚无专注记录
                </div>
                <p className="mt-1 text-[11.5px] text-[#52665E] leading-relaxed">
                  开启今天第 1 个专注任务后，将自动绘制近 7 日专注与分心对比柱图。
                </p>
                <button
                  type="button"
                  onClick={handlePrimaryFocusCta}
                  className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#E7F4EE] hover:bg-[#D9EFE4] border border-[#B9DEC9] text-[#15694B] text-[11.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                >
                  <Play size={12} weight="fill" />
                  <span>开启首个专注</span>
                </button>
              </div>
            ) : (
              <div className="h-[164px] w-full">
                <ResponsiveContainer width="100%" height={164}>
                  <BarChart
                    data={weeklyChartData}
                    margin={{ top: 6, right: 4, left: -24, bottom: 0 }}
                    barGap={3}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={theme === 'dark' ? '#22362D' : '#E7EFEA'}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: theme === 'dark' ? '#8EA89C' : '#7C8F87', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: theme === 'dark' ? '#8EA89C' : '#7C8F87', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{
                        fill: theme === 'dark' ? 'rgba(46,168,123,0.12)' : '#EFF4F0',
                        opacity: 0.7,
                      }}
                      contentStyle={{
                        backgroundColor: theme === 'dark' ? '#14201B' : '#FFFFFF',
                        border:
                          theme === 'dark'
                            ? '1px solid #273C33'
                            : '1px solid #DCE5DF',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: theme === 'dark' ? '#EBF3EF' : '#14241E',
                        boxShadow:
                          theme === 'dark'
                            ? '0 8px 24px rgba(0,0,0,0.45)'
                            : '0 4px 14px rgba(20,36,30,0.08)',
                      }}
                    />
                    <Bar
                      dataKey="focusMinutes"
                      name="专注(分)"
                      fill={theme === 'dark' ? '#2EA87B' : '#1B7F5C'}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={18}
                    />
                    <Bar
                      dataKey="distractionMinutes"
                      name="摸鱼(分)"
                      fill={theme === 'dark' ? '#3B564A' : '#C4D3CB'}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={12}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Per-course Mastery Micro Bars */}
            <div className="pt-2 border-t border-[#EFF4F0] space-y-2">
              {courseMasterySummaries.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 text-[12px]"
                >
                  <span className="text-[#52665E] truncate">{c.shortName}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="w-24 h-1.5 rounded-full bg-[#EFF4F0] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1B7F5C]"
                        style={{ width: `${c.avg}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-[11.5px] font-semibold text-[#14241E] w-8 text-right">
                      {c.avg}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 3. Upcoming Assessments Reminder Card */}
          <section className="qh-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Exam size={18} weight="duotone" className="text-[#1B7F5C]" />
                <h2 className="text-[15px] font-semibold text-[#14241E]">
                  近期测评提醒
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('exam')}
                className="text-[12px] font-medium text-[#15694B] hover:underline whitespace-nowrap"
              >
                测评中心
              </button>
            </div>

            <div className="space-y-2">
              {/* Weekly Test */}
              <button
                type="button"
                onClick={() => onNavigate('exam', { examTab: 'weekly' })}
                className="w-full text-left p-3 rounded-[10px] bg-[#F7F9F7] hover:bg-[#E7F4EE]/70 border border-[#DCE5DF] hover:border-[#B9DEC9] transition group qh-focus-ring"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#14241E]">
                    周测（{WEEKDAY_CN[state.supervision.weeklyExamDay]}例行）
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-num text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap">
                    <span>
                      {daysToWeeklyExam === 0
                        ? '今日可考'
                        : `剩 ${daysToWeeklyExam} 天`}
                    </span>
                    <CaretRight size={13} />
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] text-[#52665E]">
                  60% 本周新学 + 30% 历史错题 + 10% 遗忘临界点
                </p>
              </button>

              {/* Monthly Mock Exam */}
              <button
                type="button"
                onClick={() => onNavigate('exam', { examTab: 'monthly' })}
                className="w-full text-left p-3 rounded-[10px] bg-[#F7F9F7] hover:bg-[#E7F4EE]/70 border border-[#DCE5DF] hover:border-[#B9DEC9] transition group qh-focus-ring"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#14241E]">
                    月考综合模拟（每月 {state.supervision.monthlyExamDay} 日）
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-num text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap">
                    <span>
                      {daysToMonthlyExam === 0
                        ? '今日模拟'
                        : `剩 ${daysToMonthlyExam} 天`}
                    </span>
                    <CaretRight size={13} />
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] text-[#52665E]">
                  数二 + 英一 + 南大生物学摸底 · 考后自动重排下月权重
                </p>
              </button>

              {/* Mistake Notebook & FSRS Due Nodes */}
              <button
                type="button"
                onClick={() => onNavigate('exam', { examTab: 'mistakes' })}
                className={`w-full text-left p-3 rounded-[10px] border transition qh-focus-ring ${
                  unresolvedMistakes.length > 0
                    ? 'bg-[#FEF6E7]/65 hover:bg-[#FEF6E7] border-[#F2D6A2]'
                    : 'bg-[#F7F9F7] hover:bg-[#E7F4EE]/70 border-[#DCE5DF] hover:border-[#B9DEC9]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[13px] font-semibold ${
                      unresolvedMistakes.length > 0
                        ? 'text-[#9A5507]'
                        : 'text-[#14241E]'
                    }`}
                  >
                    考研错题本与到期复盘
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-mono-num text-[11.5px] font-semibold whitespace-nowrap ${
                      unresolvedMistakes.length > 0
                        ? 'text-[#9A5507]'
                        : 'text-[#15694B]'
                    }`}
                  >
                    <span>{unresolvedMistakes.length} 道待攻克</span>
                    <CaretRight size={13} />
                  </span>
                </div>
                <p
                  className={`mt-1 text-[11.5px] ${
                    unresolvedMistakes.length > 0
                      ? 'text-[#8C5514]'
                      : 'text-[#52665E]'
                  }`}
                >
                  {dueNodes.length > 0
                    ? `另有 ${dueNodes.length} 个 FSRS 记忆节点到达最佳复习窗口`
                    : unresolvedMistakes.length === 0
                      ? '暂无错题记录 · 随堂测答错或拍录纸质错题后将自动归档复盘'
                      : '当前无到期 FSRS 节点，优先清零上述错题'}
                </p>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
