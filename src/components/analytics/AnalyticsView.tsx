import React, { Suspense, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  Bug,
  CalendarBlank,
  Cards,
  ChartBar,
  ChartLineUp,
  ChartPolar,
  CheckCircle,
  Clock,
  Crosshair,
  Database,
  Dna,
  Exam,
  FileText,
  Fire,
  FirstAidKit,
  GraduationCap,
  ImageSquare,
  NotePencil,
  Lightbulb,
  LockKey,
  Printer,
  ShieldCheck,
  ShieldWarning,
  Sparkle,
  Target,
  TreeStructure,
  TrendUp,
  Warning,
  WarningOctagon,
} from '@phosphor-icons/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  calculateRetrievability,
  getCriticalMemoryNodes,
  isFlashcardDue,
} from '../../services/fsrs';
import {
  buildMistakeDnaClusters,
  getDominantMistakeCluster,
  MISTAKE_REASON_META,
} from '../../services/mistakeDna';
import { formatDateKey } from '../../services/planner';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  ActiveRoute,
  BreakageLog,
  DistractionLog,
  ExamReport,
  FSRSState,
  HeatmapDayEntry,
  MistakeErrorTag,
  MistakeReasonTag,
  StudyStage,
} from '../../types';
import { MathText } from '../common/MathText';
import { ViewFallback } from '../common/ViewFallback';
import { MilestoneCalendarCard } from './MilestoneCalendarCard';

const LazyWeeklyReportModal = React.lazy(() =>
  import('./WeeklyReportModal').then((m) => ({ default: m.WeeklyReportModal }))
);

const LazyWeeklyCoachCard = React.lazy(() =>
  import('./WeeklyCoachCard').then((m) => ({ default: m.WeeklyCoachCard }))
);

export interface AnalyticsViewProps {
  onNavigate?: (route: ActiveRoute) => void;
}

type SubjectTabMode = 'mastery' | 'mistakes';
type MasteryChartKind = 'bar' | 'radar';
type TimelineFilter = 'all' | 'breakages' | 'distractions';

interface HeatmapCellModel {
  dateKey: string;
  dateObj: Date;
  weekday: number; // 0=Sun..6=Sat
  isToday: boolean;
  entry: HeatmapDayEntry;
  level: 0 | 1 | 2 | 3 | 4;
}

interface HeatmapWeekColumn {
  weekIndex: number;
  monthLabel: string | null;
  cells: Array<HeatmapCellModel | null>; // length 7 (Sun..Sat)
}

interface ScorePoint {
  id: string;
  label: string;
  fullTitle: string;
  date: string;
  modeLabel: string;
  score: number;
  passThreshold: number;
  passed: boolean;
  correctCount: number;
  totalQuestions: number;
}

interface SubjectMasteryDatum {
  courseId: string;
  shortName: string;
  fullName: string;
  avgMastery: number;
  targetMastery: number;
  nodeCount: number;
  masteredCount: number;
  unresolvedMistakes: number;
}

interface MistakeTagDatum {
  tag: MistakeErrorTag;
  count: number;
  unresolvedCount: number;
  resolvedCount: number;
  sharePct: number;
}

interface TimelineEntry {
  id: string;
  kind: 'breakage' | 'distraction';
  timestamp: string;
  tsMs: number;
  breakage?: BreakageLog;
  distraction?: DistractionLog;
}

const STAGE_LABEL_MAP: Record<StudyStage, string> = {
  foundation: '基础阶段',
  reinforcement: '强化阶段',
  sprint: '冲刺阶段',
};

const WEEKDAY_SHORT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const HEATMAP_LEVEL_META: Record<
  0 | 1 | 2 | 3 | 4,
  { label: string; rangeLabel: string }
> = {
  0: { label: '休整日', rangeLabel: '0 分钟' },
  1: { label: '轻度热身', rangeLabel: '1–60 分钟' },
  2: { label: '稳步推进', rangeLabel: '61–150 分钟' },
  3: { label: '高效深学', rangeLabel: '151–240 分钟' },
  4: { label: '满格冲刺', rangeLabel: '240+ 分钟' },
};

const EMPTY_HEATMAP_ENTRY: HeatmapDayEntry = {
  focusMinutes: 0,
  tasksDone: 0,
  quizzesDone: 0,
  vocabDone: 0,
  breakages: 0,
};

function getHeatmapLevel(focusMinutes: number): 0 | 1 | 2 | 3 | 4 {
  if (focusMinutes <= 0) return 0;
  if (focusMinutes <= 60) return 1;
  if (focusMinutes <= 150) return 2;
  if (focusMinutes <= 240) return 3;
  return 4;
}

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map((n) => Number(n));
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatDateTimeShort(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

function formatDateMD(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function getExamModeLabel(mode: ExamReport['mode']): string {
  switch (mode) {
    case 'monthly':
      return '月度模考';
    case 'weekly':
      return '综合周测';
    case 'after_class':
      return '随堂验真';
    case 'mistake_drill':
      return '错题专练';
    case 'lock_penalty':
      return '锁屏解锁考';
    default:
      return '阶段测评';
  }
}

function getSeverityMeta(severity: DistractionLog['severity']): {
  label: string;
  tone: 'danger' | 'warn' | 'muted';
} {
  if (severity === 'exam_lock') {
    return { label: 'Lv.3 随堂考锁屏', tone: 'danger' };
  }
  if (severity === 'intervened') {
    return { label: 'Lv.2 专注强拦截', tone: 'warn' };
  }
  return { label: 'Lv.1 分心提醒', tone: 'muted' };
}

function classifyFsrsBucket(
  fsrs: FSRSState,
  now: Date
): 'new' | 'consolidating' | 'stable' | 'critical' {
  if (fsrs.state === 'new' || fsrs.reps === 0) {
    return 'new';
  }
  const retrievability = calculateRetrievability(fsrs, now);
  const dueTs = fsrs.nextReviewAt ? new Date(fsrs.nextReviewAt).getTime() : NaN;
  const isOverdue = !Number.isNaN(dueTs) && dueTs <= now.getTime();

  if (
    fsrs.state === 'relearning' ||
    (fsrs.state === 'review' && (isOverdue || retrievability < 0.88)) ||
    (fsrs.state === 'learning' && retrievability < 0.82)
  ) {
    return 'critical';
  }

  if (fsrs.state === 'review' && fsrs.stability >= 3.2) {
    return 'stable';
  }

  return 'consolidating';
}

function getDisciplineTipForEvent(entry: TimelineEntry): string {
  if (entry.kind === 'breakage') {
    return '复盘建议：若连续专注超过 45 分钟后产生烦躁感，先切入 10 分钟番茄钟休整或打开白噪音，避免直接触发应急破戒打断心流。';
  }
  const app = (entry.distraction?.appName || '').toLowerCase();
  if (app.includes('bilibili') || app.includes('douyin') || app.includes('video')) {
    return '复盘建议：短视频与信息流极易消耗工作记忆，建议在「督学与设置」中开启专注期 Hosts 域名屏蔽，并把查资料与刷视频账号分离。';
  }
  if (app.includes('steam') || app.includes('game') || app.includes('wegame')) {
    return '复盘建议：游戏客户端属于高诱惑入口，建议将娱乐启动器移出任务栏，并在自习开始前启动 Lv.3 随堂考锁屏护航。';
  }
  return '复盘建议：切屏冲动多出现在思路卡壳瞬间；遇到数学难题先记入草稿本标记，完成当前番茄钟后再集中查解析。';
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ onNavigate }) => {
  const {
    state,
    profileMode,
    theme,
    todayKey,
    daysUntilExam,
    dueFlashcardsByDeck,
    setActiveRoute,
    setExamSubTab,
    startMistakeSurgeryQuiz,
    exportMistakePaper,
    exportMarkdownNotes,
    exportStateJson,
    saveWeeklyCoachReport,
    applyWeeklyCoachPatch,
    undoWeeklyCoachPatch,
    pushToast,
  } = useStudyStore();

  const isDark = theme === 'dark';

  const navigate = (route: ActiveRoute) => {
    if (onNavigate) {
      onNavigate(route);
    } else {
      setActiveRoute(route);
    }
  };

  // Interactive UI states
  const [subjectTab, setSubjectTab] = useState<SubjectTabMode>('mastery');
  const [masteryChartKind, setMasteryChartKind] = useState<MasteryChartKind>('bar');
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');
  const [pinnedDateKey, setPinnedDateKey] = useState<string | null>(null);
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);
  const [selectedDnaTag, setSelectedDnaTag] = useState<MistakeReasonTag | null>(
    null
  );
  const [weeklyReport, setWeeklyReport] = useState<'personal' | 'brother' | null>(null);

  // Theme-reactive visual tokens for SVG charts & 5-level Botanical Emerald heatmap
  const palette = useMemo(
    () =>
      isDark
        ? {
            gridStroke: '#273C33',
            axisLine: '#2E463C',
            tickPrimary: '#DCEAE3',
            tickSecondary: '#A6BDB2',
            tickMuted: '#7B968A',
            accent: '#2EA87B',
            accentSoft: 'rgba(46, 168, 123, 0.22)',
            accentGradStart: 'rgba(46, 168, 123, 0.34)',
            accentGradEnd: 'rgba(46, 168, 123, 0.02)',
            warn: '#E2A13B',
            danger: '#EB6464',
            sage: '#53B79B',
            slate: '#6F897D',
            tooltipBg: '#14201B',
            tooltipBorder: '#2C443A',
            tooltipText: '#EBF3EF',
            tooltipMuted: '#9AB3A8',
            radarFill: 'rgba(46, 168, 123, 0.26)',
            heatmap: [
              { bg: '#1B2B24', border: '#273C33' },
              { bg: '#194534', border: '#225B45' },
              { bg: '#206E51', border: '#298664' },
              { bg: '#2EA87B', border: '#3CBD8D' },
              { bg: '#56D3A5', border: '#72E3B9' },
            ],
            mistakeColors: [
              '#2EA87B',
              '#E2A13B',
              '#EB6464',
              '#49A3B8',
              '#6EB68D',
              '#C98A4B',
            ],
          }
        : {
            gridStroke: '#DCE5DF',
            axisLine: '#CFE0D6',
            tickPrimary: '#14241E',
            tickSecondary: '#52665E',
            tickMuted: '#7C8F87',
            accent: '#1B7F5C',
            accentSoft: '#E7F4EE',
            accentGradStart: 'rgba(27, 127, 92, 0.24)',
            accentGradEnd: 'rgba(27, 127, 92, 0.01)',
            warn: '#B4690E',
            danger: '#C43131',
            sage: '#3A9A78',
            slate: '#7C8F87',
            tooltipBg: '#FFFFFF',
            tooltipBorder: '#DCE5DF',
            tooltipText: '#14241E',
            tooltipMuted: '#52665E',
            radarFill: 'rgba(27, 127, 92, 0.2)',
            heatmap: [
              { bg: '#EBF1ED', border: '#DCE5DF' },
              { bg: '#C6E6D6', border: '#AEDAC4' },
              { bg: '#7DCAA6', border: '#65BC95' },
              { bg: '#329B74', border: '#258A64' },
              { bg: '#1B7F5C', border: '#146649' },
            ],
            mistakeColors: [
              '#1B7F5C',
              '#B4690E',
              '#C43131',
              '#2D7A8A',
              '#4A9679',
              '#9E6B3B',
            ],
          },
    [isDark]
  );

  // ---------------------------------------------------------------------------
  // 1. 60-Day Heatmap Calendar Matrix & Summary Metrics
  // ---------------------------------------------------------------------------
  const heatmapData = useMemo(() => {
    const todayDate = parseDateKey(todayKey);
    const days: HeatmapCellModel[] = [];

    for (let offset = -59; offset <= 0; offset += 1) {
      const dt = new Date(
        todayDate.getFullYear(),
        todayDate.getMonth(),
        todayDate.getDate() + offset
      );
      const dateKey = formatDateKey(dt);
      const entry = state.heatmapHistory[dateKey] ?? EMPTY_HEATMAP_ENTRY;
      days.push({
        dateKey,
        dateObj: dt,
        weekday: dt.getDay(),
        isToday: dateKey === todayKey,
        entry,
        level: getHeatmapLevel(entry.focusMinutes),
      });
    }

    // Group into Sun..Sat columns (GitHub style)
    const weeks: HeatmapWeekColumn[] = [];
    if (days.length > 0) {
      const firstPad = days[0].weekday; // 0..6
      const padded: Array<HeatmapCellModel | null> = [
        ...Array.from({ length: firstPad }, () => null),
        ...days,
      ];
      while (padded.length % 7 !== 0) {
        padded.push(null);
      }

      let lastLabeledMonth = -1;
      for (let w = 0; w < padded.length / 7; w += 1) {
        const colCells = padded.slice(w * 7, w * 7 + 7);
        const firstReal = colCells.find((c): c is HeatmapCellModel => c !== null);
        let monthLabel: string | null = null;
        if (firstReal) {
          const m = firstReal.dateObj.getMonth();
          if (m !== lastLabeledMonth) {
            monthLabel = `${m + 1}月`;
            lastLabeledMonth = m;
          }
        }
        weeks.push({
          weekIndex: w,
          monthLabel,
          cells: colCells,
        });
      }
    }

    let totalFocusMinutes = 0;
    let activeDays = 0;
    let totalTasksDone = 0;
    let totalQuizzesDone = 0;
    let totalVocabDone = 0;
    let totalHeatmapBreakages = 0;
    let peakDay: HeatmapCellModel | null = null;

    for (const day of days) {
      totalFocusMinutes += day.entry.focusMinutes;
      totalTasksDone += day.entry.tasksDone;
      totalQuizzesDone += day.entry.quizzesDone;
      totalVocabDone += day.entry.vocabDone;
      totalHeatmapBreakages += day.entry.breakages;
      if (day.entry.focusMinutes > 0) {
        activeDays += 1;
        if (!peakDay || day.entry.focusMinutes > peakDay.entry.focusMinutes) {
          peakDay = day;
        }
      }
    }

    // Default selected day: today if studied today, else yesterday (most recent active day)
    const todayCell = days[days.length - 1] ?? null;
    const mostRecentActive =
      [...days].reverse().find((d) => d.entry.focusMinutes > 0) ?? todayCell;
    const defaultDateKey =
      todayCell && todayCell.entry.focusMinutes > 0
        ? todayCell.dateKey
        : mostRecentActive?.dateKey ?? todayKey;

    const byKey = new Map<string, HeatmapCellModel>();
    for (const d of days) {
      byKey.set(d.dateKey, d);
    }

    return {
      days,
      weeks,
      byKey,
      defaultDateKey,
      totalFocusMinutes,
      totalFocusHours: totalFocusMinutes / 60,
      activeDays,
      avgActiveMinutes: activeDays > 0 ? Math.round(totalFocusMinutes / activeDays) : 0,
      totalTasksDone,
      totalQuizzesDone,
      totalVocabDone,
      totalHeatmapBreakages,
      peakDay,
    };
  }, [state.heatmapHistory, todayKey]);

  const activeHeatmapKey =
    hoveredDateKey ?? pinnedDateKey ?? heatmapData.defaultDateKey;
  const activeHeatmapDay =
    heatmapData.byKey.get(activeHeatmapKey) ??
    heatmapData.days[heatmapData.days.length - 1] ??
    null;

  // ---------------------------------------------------------------------------
  // 2. KPI Metrics: Nodes, Flashcards, Discipline
  // ---------------------------------------------------------------------------
  const kpiMetrics = useMemo(() => {
    const totalNodes = state.nodes.length;
    const masteredNodes = state.nodes.filter((n) => n.mastery >= 75).length;
    const avgMastery =
      totalNodes > 0
        ? Math.round(
            state.nodes.reduce((sum, n) => sum + n.mastery, 0) / totalNodes
          )
        : 0;

    const totalFlashcards = state.flashcards.length;
    const reviewedFlashcards = state.flashcards.filter(
      (c) => c.fsrs.reps > 0 || c.fsrs.state !== 'new'
    ).length;
    const masteredFlashcards = state.flashcards.filter(
      (c) => c.fsrs.state === 'review' && c.fsrs.stability >= 3.2
    ).length;

    const totalDueFlashcards = Object.values(dueFlashcardsByDeck).reduce(
      (sum, list) => sum + list.length,
      0
    );

    const vocabGoal = Math.max(1, state.dailyVocabGoal || 30);
    const vocabTodayPct = Math.min(
      100,
      Math.round((state.vocabReviewedToday / vocabGoal) * 100)
    );

    const recent7dFocusMinutes = heatmapData.days.slice(-7).reduce(
      (sum, day) => sum + Math.max(day.entry.focusMinutes,
        state.dailyStats.find((stat) => stat.date === day.dateKey)?.focusMinutes ?? 0),
      0
    );

    return {
      totalNodes,
      masteredNodes,
      masteredNodesPct:
        totalNodes > 0 ? Math.round((masteredNodes / totalNodes) * 100) : 0,
      avgMastery,
      totalFlashcards,
      reviewedFlashcards,
      reviewedFlashcardsPct:
        totalFlashcards > 0
          ? Math.round((reviewedFlashcards / totalFlashcards) * 100)
          : 0,
      masteredFlashcards,
      totalDueFlashcards,
      vocabGoal,
      vocabTodayPct,
      recent7dFocusMinutes,
    };
  }, [
    state.nodes,
    state.flashcards,
    state.dailyVocabGoal,
    state.vocabReviewedToday,
    state.dailyStats,
    heatmapData,
    dueFlashcardsByDeck,
  ]);

  // ---------------------------------------------------------------------------
  // 3. Chart A: Chronological Exam Growth Curve (68 -> 76 -> 82 -> 86)
  // ---------------------------------------------------------------------------
  const examCurveData = useMemo(() => {
    const sorted = [...state.examReports].sort((a, b) => {
      const da = new Date(a.date || a.createdAt).getTime();
      const db = new Date(b.date || b.createdAt).getTime();
      if (da !== db) return da - db;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    const points: ScorePoint[] = sorted.map((r, idx) => ({
      id: r.id,
      label: `${formatDateMD(r.date)} · ${r.mode === 'monthly' ? '月考' : r.mode === 'weekly' ? '周测' : `第${idx + 1}次`}`,
      fullTitle: r.title,
      date: r.date,
      modeLabel: getExamModeLabel(r.mode),
      score: r.score,
      passThreshold: r.passThreshold || state.supervision.passThreshold || 80,
      passed: r.passed,
      correctCount: r.correctCount,
      totalQuestions: r.totalQuestions,
    }));

    const firstScore = points[0]?.score ?? null;
    const latestScore = points[points.length - 1]?.score ?? null;
    const delta =
      points.length >= 2 && firstScore !== null && latestScore !== null
        ? latestScore - firstScore
        : null;
    const passCount = points.filter((p) => p.passed).length;
    const passThreshold = state.supervision.passThreshold || 80;

    return {
      points,
      firstScore,
      latestScore,
      delta,
      passCount,
      passThreshold,
    };
  }, [state.examReports, state.supervision.passThreshold]);

  // ---------------------------------------------------------------------------
  // 4. Chart B: Subject Mastery Comparison & Mistake Error Tag Distribution
  // ---------------------------------------------------------------------------
  const subjectMasteryData = useMemo<SubjectMasteryDatum[]>(() => {
    return state.courses.map((course) => {
      const courseNodes = state.nodes.filter((n) => n.courseId === course.id);
      const nodeCount = courseNodes.length;
      const masteredCount = courseNodes.filter((n) => n.mastery >= 75).length;
      const avgMastery =
        nodeCount > 0
          ? Math.round(
              courseNodes.reduce((sum, n) => sum + n.mastery, 0) / nodeCount
            )
          : 0;
      const unresolvedMistakes = state.mistakes.filter(
        (m) => m.courseId === course.id && !m.resolved
      ).length;

      return {
        courseId: course.id,
        shortName: course.shortName || course.name,
        fullName: course.name,
        avgMastery,
        targetMastery: course.targetMastery || 80,
        nodeCount,
        masteredCount,
        unresolvedMistakes,
      };
    });
  }, [state.courses, state.nodes, state.mistakes]);

  const mistakeTagData = useMemo<MistakeTagDatum[]>(() => {
    const map = new Map<
      MistakeErrorTag,
      { count: number; unresolvedCount: number; resolvedCount: number }
    >();

    for (const m of state.mistakes) {
      const prev = map.get(m.errorTag) ?? {
        count: 0,
        unresolvedCount: 0,
        resolvedCount: 0,
      };
      prev.count += 1;
      if (m.resolved) {
        prev.resolvedCount += 1;
      } else {
        prev.unresolvedCount += 1;
      }
      map.set(m.errorTag, prev);
    }

    const total = Math.max(1, state.mistakes.length);
    return Array.from(map.entries())
      .map(([tag, info]) => ({
        tag,
        count: info.count,
        unresolvedCount: info.unresolvedCount,
        resolvedCount: info.resolvedCount,
        sharePct: Math.round((info.count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count || b.unresolvedCount - a.unresolvedCount);
  }, [state.mistakes]);

  // ---------------------------------------------------------------------------
  // 4b. Mistake DNA 5-Dimension Cognitive Attribution Clusters (v2.8.0)
  // ---------------------------------------------------------------------------
  const mistakeDna = useMemo(() => {
    const clusters = buildMistakeDnaClusters(
      state.mistakes,
      state.questions,
      state.courses,
      state.nodes
    );
    const dominant = getDominantMistakeCluster(clusters);
    const unresolvedTotal = state.mistakes.filter((m) => !m.resolved).length;
    const courseShortMap = new Map<string, string>(
      state.courses.map((c) => [c.id, c.shortName || c.name])
    );

    const barColors: Record<MistakeReasonTag, string> = {
      concept_gap: palette.danger,
      calculation_slip: palette.warn,
      misread_condition: isDark ? '#49A3B8' : '#2D7A8A',
      stuck_strategy: palette.accent,
      memory_lapse: palette.sage,
    };

    const focused =
      (selectedDnaTag
        ? clusters.find((c) => c.reasonTag === selectedDnaTag)
        : null) ?? dominant;

    return {
      clusters,
      dominant,
      focused,
      totalMistakes: state.mistakes.length,
      unresolvedTotal,
      courseShortMap,
      barColors,
    };
  }, [
    state.mistakes,
    state.questions,
    state.courses,
    state.nodes,
    selectedDnaTag,
    palette,
    isDark,
  ]);

  // ---------------------------------------------------------------------------
  // 5. FSRS Memory Health Distribution (All 38 Nodes + 269 Flashcards)
  // ---------------------------------------------------------------------------
  const fsrsHealth = useMemo(() => {
    const now = new Date();
    const counts = {
      stable: { nodes: 0, cards: 0 },
      consolidating: { nodes: 0, cards: 0 },
      new: { nodes: 0, cards: 0 },
      critical: { nodes: 0, cards: 0 },
    };

    let retrievabilitySum = 0;
    let activeTrackedCount = 0;

    for (const node of state.nodes) {
      const bucket = classifyFsrsBucket(node.fsrs, now);
      counts[bucket].nodes += 1;
      if (node.fsrs.reps > 0 && node.fsrs.state !== 'new') {
        retrievabilitySum += calculateRetrievability(node.fsrs, now);
        activeTrackedCount += 1;
      }
    }

    let dueCardsCount = 0;
    for (const card of state.flashcards) {
      const bucket = classifyFsrsBucket(card.fsrs, now);
      counts[bucket].cards += 1;
      if (isFlashcardDue(card, now)) {
        dueCardsCount += 1;
      }
      if (card.fsrs.reps > 0 && card.fsrs.state !== 'new') {
        retrievabilitySum += calculateRetrievability(card.fsrs, now);
        activeTrackedCount += 1;
      }
    }

    const totalItems = state.nodes.length + state.flashcards.length;
    const avgRetrievabilityPct =
      activeTrackedCount > 0
        ? Math.round((retrievabilitySum / activeTrackedCount) * 100)
        : null;

    const buckets = [
      {
        key: 'stable' as const,
        label: '稳定掌握',
        desc: '记忆稳定度 ≥ 3.2 天',
        nodes: counts.stable.nodes,
        cards: counts.stable.cards,
        total: counts.stable.nodes + counts.stable.cards,
        color: palette.accent,
        pillClass: isDark
          ? 'bg-[#2EA87B]/15 text-[#5CE0AE] border-[#2EA87B]/35'
          : 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]',
      },
      {
        key: 'consolidating' as const,
        label: '巩固中',
        desc: '正在建立长期提取路径',
        nodes: counts.consolidating.nodes,
        cards: counts.consolidating.cards,
        total: counts.consolidating.nodes + counts.consolidating.cards,
        color: palette.sage,
        pillClass: isDark
          ? 'bg-[#53B79B]/15 text-[#7FD9BF] border-[#53B79B]/35'
          : 'bg-[#EFF4F0] text-[#2F6A56] border-[#CFE0D6]',
      },
      {
        key: 'new' as const,
        label: '新学待启',
        desc: '尚未进入首次 FSRS 间隔',
        nodes: counts.new.nodes,
        cards: counts.new.cards,
        total: counts.new.nodes + counts.new.cards,
        color: palette.slate,
        pillClass: isDark
          ? 'bg-[#6F897D]/18 text-[#B5C9BF] border-[#6F897D]/35'
          : 'bg-[#F2F5F3] text-[#52665E] border-[#DCE5DF]',
      },
      {
        key: 'critical' as const,
        label: '遗忘临界预警',
        desc: '已到期或重学，建议立即复习',
        nodes: counts.critical.nodes,
        cards: counts.critical.cards,
        total: counts.critical.nodes + counts.critical.cards,
        color: palette.warn,
        pillClass: isDark
          ? 'bg-[#E2A13B]/16 text-[#F2BD65] border-[#E2A13B]/35'
          : 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]',
      },
    ].map((b) => ({
      ...b,
      pct: totalItems > 0 ? Math.round((b.total / totalItems) * 100) : 0,
    }));

    const courseMap = new Map(state.courses.map((c) => [c.id, c.shortName]));
    const urgentNodes = getCriticalMemoryNodes(state.nodes, now)
      .slice(0, 3)
      .map((node) => ({
        id: node.id,
        title: node.title,
        courseShort: courseMap.get(node.courseId) ?? '课程',
        mastery: node.mastery,
        retrievabilityPct: Math.round(calculateRetrievability(node.fsrs, now) * 100),
      }));

    return {
      totalItems,
      activeTrackedCount,
      avgRetrievabilityPct,
      dueCardsCount,
      buckets,
      urgentNodes,
    };
  }, [state.nodes, state.flashcards, state.courses, palette, isDark]);

  // ---------------------------------------------------------------------------
  // 6. Discipline & Breakage Chronological Timeline
  // ---------------------------------------------------------------------------
  const timelineData = useMemo(() => {
    const combined: TimelineEntry[] = [
      ...state.breakageLogs.map((b) => ({
        id: `brk-${b.id}`,
        kind: 'breakage' as const,
        timestamp: b.timestamp,
        tsMs: new Date(b.timestamp).getTime() || 0,
        breakage: b,
      })),
      ...state.distractionLogs.map((d) => ({
        id: `dst-${d.id}`,
        kind: 'distraction' as const,
        timestamp: d.timestamp,
        tsMs: new Date(d.timestamp).getTime() || 0,
        distraction: d,
      })),
    ].sort((a, b) => b.tsMs - a.tsMs);

    const filtered =
      timelineFilter === 'all'
        ? combined
        : timelineFilter === 'breakages'
          ? combined.filter((item) => item.kind === 'breakage')
          : combined.filter((item) => item.kind === 'distraction');

    const totalPenaltyPoints = state.breakageLogs.reduce(
      (sum, b) => sum + b.penaltyPoints,
      0
    );

    return {
      allCount: combined.length,
      breakageCount: state.breakageLogs.length,
      distractionCount: state.distractionLogs.length,
      totalPenaltyPoints,
      filtered: filtered.slice(0, 12),
    };
  }, [state.breakageLogs, state.distractionLogs, timelineFilter]);

  // ---------------------------------------------------------------------------
  // Export Handlers
  // ---------------------------------------------------------------------------
  const handleExportMistakePaper = () => {
    exportMistakePaper(true);
  };

  const handleExportMarkdown = () => {
    exportMarkdownNotes();
  };

  const handleExportJsonBackup = () => {
    const rawJson = exportStateJson();
    const blob = new Blob([rawJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `qinghe-study-backup-${dateStamp}.json`;
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    pushToast({
      kind: 'success',
      title: '学习档案 JSON 备份已导出',
      detail: `已保存 ${fileName}（可在任意设备导入恢复全部学习进度）`,
    });
  };

  const { studentProfile } = state;

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-5">
      {/* =================================================================== */}
      {/* 1. Header & One-Click Study Archive Exports                         */}
      {/* =================================================================== */}
      <section className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(46, 168, 123, 0.16)'
                    : '#E7F4EE',
                  borderColor: isDark ? 'rgba(46, 168, 123, 0.35)' : '#B9DEC9',
                  color: palette.accent,
                }}
              >
                <GraduationCap size={13} weight="duotone" />
                <span>{STAGE_LABEL_MAP[studentProfile.studyStage]}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)] tabular-nums">
                <CalendarBlank size={12} weight="duotone" />
                <span>距离初试 {daysUntilExam} 天</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)] tabular-nums">
                <Fire size={12} weight="duotone" className="text-[var(--qh-accent)]" />
                <span>连续打卡 {studentProfile.streakDays} 天</span>
              </span>
              {profileMode === 'demo' && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-warn)]">
                  <span>演示体验档案</span>
                </span>
              )}
            </div>

            <h1 className="text-xl font-bold tracking-tight text-[var(--qh-ink)] sm:text-[22px]">
              学情档案与 {studentProfile.examCohort} 复盘
            </h1>
            <p className="mt-1 text-xs text-[var(--qh-ink-secondary)] sm:text-[13px] tabular-nums">
              目标：{studentProfile.targetUniversity}
              {studentProfile.targetMajor} · {studentProfile.examTargetDate} 初试
            </p>
          </div>

          {/* Responsive zero-overflow export action strip */}
          <div className="flex flex-wrap items-center gap-2 lg:max-w-[55%] lg:justify-end">
            <button
              type="button"
              onClick={() => setWeeklyReport('brother')}
              className="qh-focus-ring inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent)]"
            >
              <NotePencil size={15} weight="duotone" />
              给哥哥的周报
            </button>
            <button
              type="button"
              data-testid="analytics-weekly-report-btn"
              onClick={() => setWeeklyReport('personal')}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
            >
              <ImageSquare size={15} weight="duotone" />
              <span>生成本周战报长图</span>
            </button>
            <button
              type="button"
              onClick={handleExportMistakePaper}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:border-[var(--qh-accent)]"
            >
              <Printer size={15} weight="duotone" />
              <span>导出 A4 错题复习卷</span>
            </button>
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
            >
              <FileText size={15} weight="duotone" />
              <span>导出 Markdown 笔记</span>
            </button>
            <button
              type="button"
              onClick={handleExportJsonBackup}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-3.5 py-2 text-xs font-semibold text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-ink)]"
            >
              <Database size={15} weight="duotone" />
              <span>备份学习数据 JSON</span>
            </button>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2. 4-Card KPI Overview Strip                                        */}
      {/* =================================================================== */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: 累计专注时长 */}
        <div className="flex flex-col justify-between rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 shadow-[var(--qh-shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--qh-ink-secondary)]">
              累计专注时长
            </span>
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-[10px]"
              style={{
                backgroundColor: isDark
                  ? 'rgba(46, 168, 123, 0.16)'
                  : '#E7F4EE',
                color: palette.accent,
              }}
            >
              <Clock size={17} weight="duotone" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono-num text-[26px] font-bold leading-none text-[var(--qh-ink)] tabular-nums">
              {heatmapData.totalFocusHours.toFixed(1)}
            </span>
            <span className="text-xs font-medium text-[var(--qh-ink-muted)]">
              小时
            </span>
            <span
              className="ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor: isDark
                  ? 'rgba(46, 168, 123, 0.16)'
                  : '#E7F4EE',
                color: palette.accent,
              }}
            >
              近 7 天 {(kpiMetrics.recent7dFocusMinutes / 60).toFixed(1)}h
            </span>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))]">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, Math.round((heatmapData.activeDays / 60) * 100))}%`,
                  backgroundColor: palette.accent,
                }}
              />
            </div>
            <p className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-muted)] tabular-nums">
              <span>60 天活跃 {heatmapData.activeDays} 天</span>
              <span>
                {heatmapData.activeDays > 0
                  ? `活跃日均 ${heatmapData.avgActiveMinutes} 分钟`
                  : '待开启首个专注'}
              </span>
            </p>
          </div>
        </div>

        {/* KPI 2: 知识树掌握进度 */}
        <div className="flex flex-col justify-between rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 shadow-[var(--qh-shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--qh-ink-secondary)]">
              知识树掌握进度
            </span>
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-[10px]"
              style={{
                backgroundColor: isDark
                  ? 'rgba(46, 168, 123, 0.16)'
                  : '#E7F4EE',
                color: palette.accent,
              }}
            >
              <TreeStructure size={17} weight="duotone" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono-num text-[26px] font-bold leading-none text-[var(--qh-ink)] tabular-nums">
              {kpiMetrics.masteredNodes}
            </span>
            <span className="font-mono-num text-sm font-semibold text-[var(--qh-ink-muted)] tabular-nums">
              / {kpiMetrics.totalNodes}
            </span>
            <span className="text-xs text-[var(--qh-ink-muted)]">节点达标</span>
            <span
              className="ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor: isDark
                  ? 'rgba(46, 168, 123, 0.16)'
                  : '#E7F4EE',
                color: palette.accent,
              }}
            >
              均掌握 {kpiMetrics.avgMastery}%
            </span>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))]">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${kpiMetrics.masteredNodesPct}%`,
                  backgroundColor: palette.accent,
                }}
              />
            </div>
            <p className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-muted)] tabular-nums">
              <span>达标标准 ≥ 75%</span>
              <span>达标率 {kpiMetrics.masteredNodesPct}%</span>
            </p>
          </div>
        </div>

        {/* KPI 3: 闪卡背诵成果 */}
        <div className="flex flex-col justify-between rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 shadow-[var(--qh-shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--qh-ink-secondary)]">
              闪卡背诵成果
            </span>
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-[10px]"
              style={{
                backgroundColor: isDark
                  ? 'rgba(46, 168, 123, 0.16)'
                  : '#E7F4EE',
                color: palette.accent,
              }}
            >
              <Cards size={17} weight="duotone" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono-num text-[26px] font-bold leading-none text-[var(--qh-ink)] tabular-nums">
              {kpiMetrics.reviewedFlashcards}
            </span>
            <span className="font-mono-num text-sm font-semibold text-[var(--qh-ink-muted)] tabular-nums">
              / {kpiMetrics.totalFlashcards}
            </span>
            <span className="text-xs text-[var(--qh-ink-muted)]">已激活</span>
            <span
              className="ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor: isDark
                  ? 'rgba(46, 168, 123, 0.16)'
                  : '#E7F4EE',
                color: palette.accent,
              }}
            >
              稳定 {kpiMetrics.masteredFlashcards} 张
            </span>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))]">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${kpiMetrics.vocabTodayPct}%`,
                  backgroundColor: palette.accent,
                }}
              />
            </div>
            <p className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-muted)] tabular-nums">
              <span>
                今日背词 {state.vocabReviewedToday} / {kpiMetrics.vocabGoal}
              </span>
              <span>待复习 {kpiMetrics.totalDueFlashcards} 张</span>
            </p>
          </div>
        </div>

        {/* KPI 4: 自律指数与破戒统计 */}
        <div className="flex flex-col justify-between rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 shadow-[var(--qh-shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--qh-ink-secondary)]">
              自律指数与破戒统计
            </span>
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-[10px]"
              style={{
                backgroundColor:
                  timelineData.breakageCount === 0
                    ? isDark
                      ? 'rgba(46, 168, 123, 0.16)'
                      : '#E7F4EE'
                    : isDark
                      ? 'rgba(235, 100, 100, 0.16)'
                      : '#FCECEC',
                color:
                  timelineData.breakageCount === 0
                    ? palette.accent
                    : palette.danger,
              }}
            >
              {timelineData.breakageCount === 0 ? (
                <ShieldCheck size={17} weight="duotone" />
              ) : (
                <ShieldWarning size={17} weight="duotone" />
              )}
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="font-mono-num text-[26px] font-bold leading-none text-[var(--qh-ink)] tabular-nums">
              {studentProfile.disciplineScore}
            </span>
            <span className="font-mono-num text-sm font-semibold text-[var(--qh-ink-muted)] tabular-nums">
              / 100
            </span>
            <span
              className="ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor:
                  timelineData.breakageCount === 0
                    ? isDark
                      ? 'rgba(46, 168, 123, 0.16)'
                      : '#E7F4EE'
                    : isDark
                      ? 'rgba(235, 100, 100, 0.16)'
                      : '#FCECEC',
                color:
                  timelineData.breakageCount === 0
                    ? palette.accent
                    : palette.danger,
              }}
            >
              {timelineData.breakageCount === 0
                ? '零破戒'
                : `破戒 ${timelineData.breakageCount} 次`}
            </span>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))]">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.max(0, Math.min(100, studentProfile.disciplineScore))}%`,
                  backgroundColor:
                    studentProfile.disciplineScore >= 85
                      ? palette.accent
                      : studentProfile.disciplineScore >= 70
                        ? palette.warn
                        : palette.danger,
                }}
              />
            </div>
            <p className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-muted)] tabular-nums">
              <span>应急破戒 {timelineData.breakageCount} 次</span>
              <span>拦截分心 {timelineData.distractionCount} 次</span>
            </p>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2a. AI Weekly Review Coach + Actionable Next-Week Schedule Patch    */}
      {/* =================================================================== */}
      <Suspense
        fallback={
          <ViewFallback variant="panel" label="正在加载 AI 每周复盘教练..." />
        }
      >
        <LazyWeeklyCoachCard
          report={state.lastWeeklyCoachReport}
          undoSnapshot={state.lastWeeklyCoachUndo}
          onSaveReport={saveWeeklyCoachReport}
          onApplyPatch={applyWeeklyCoachPatch}
          onUndoPatch={undoWeeklyCoachPatch}
        />
      </Suspense>

      {/* =================================================================== */}
      {/* 2b. 357-Day · 51-Week Preparation Milestone Calendar (v3.4.0)       */}
      {/* =================================================================== */}
      <MilestoneCalendarCard onNavigate={navigate} />

      {/* =================================================================== */}
      {/* 3. GitHub-Style 60-Day Study Heatmap Card                           */}
      {/* =================================================================== */}
      <section className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
              <Fire size={18} weight="duotone" className="text-[var(--qh-accent)]" />
              <span>近 60 天考研专注热力图</span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
              {heatmapData.activeDays === 0 ? (
                <span>
                  尚未点亮打卡格 · 完成今天第 1 个专注或背词任务即可开启连续打卡
                </span>
              ) : (
                <>
                  60 天累计完成 {heatmapData.totalTasksDone} 项任务 ·{' '}
                  {heatmapData.totalQuizzesDone} 次测验 ·{' '}
                  {heatmapData.totalVocabDone} 张闪卡
                  {heatmapData.peakDay
                    ? ` · 单日峰值 ${heatmapData.peakDay.entry.focusMinutes} 分钟（${heatmapData.peakDay.dateKey}）`
                    : ''}
                </>
              )}
            </p>
          </div>

          {/* 5-Level Botanical Emerald Legend */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--qh-ink-muted)]">
            <span>专注强度：少</span>
            <div className="flex items-center gap-1.5">
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  title={`${HEATMAP_LEVEL_META[lvl].label}（${HEATMAP_LEVEL_META[lvl].rangeLabel}）`}
                  className="inline-block h-3.5 w-3.5 rounded-[4px] border"
                  style={{
                    backgroundColor: palette.heatmap[lvl].bg,
                    borderColor: palette.heatmap[lvl].border,
                  }}
                />
              ))}
            </div>
            <span>多 (240m+)</span>
          </div>
        </div>

        {/* Calendar Grid Container */}
        <div className="mt-4 overflow-x-auto pb-1">
          <div className="inline-flex min-w-full flex-col gap-1.5">
            {/* Month headers row */}
            <div className="flex items-center gap-2">
              <div className="w-8 shrink-0" />
              <div
                className="grid flex-1 gap-1.5"
                style={{
                  gridTemplateColumns: `repeat(${heatmapData.weeks.length}, minmax(30px, 1fr))`,
                }}
              >
                {heatmapData.weeks.map((week) => (
                  <div
                    key={`m-${week.weekIndex}`}
                    className="h-4 whitespace-nowrap text-[11px] font-medium text-[var(--qh-ink-muted)] tabular-nums"
                  >
                    {week.monthLabel ?? ''}
                  </div>
                ))}
              </div>
            </div>

            {/* Weekday axis + 7-row CSS Grid */}
            <div className="flex items-stretch gap-2">
              <div className="grid w-8 shrink-0 grid-rows-7 gap-1.5 text-right text-[10.5px] leading-none text-[var(--qh-ink-muted)]">
                {WEEKDAY_SHORT.map((label, idx) => (
                  <div key={label} className="flex items-center justify-end pr-1">
                    {idx === 1 || idx === 3 || idx === 5 ? label : ''}
                  </div>
                ))}
              </div>

              <div
                className="grid flex-1 gap-1.5"
                style={{
                  gridTemplateColumns: `repeat(${heatmapData.weeks.length}, minmax(30px, 1fr))`,
                }}
                onMouseLeave={() => setHoveredDateKey(null)}
              >
                {heatmapData.weeks.map((week) => (
                  <div
                    key={`w-${week.weekIndex}`}
                    className="grid grid-rows-7 gap-1.5"
                  >
                    {week.cells.map((cell, rowIdx) => {
                      if (!cell) {
                        return (
                          <div
                            key={`empty-${week.weekIndex}-${rowIdx}`}
                            className="h-5 w-full rounded-[5px] opacity-0"
                            aria-hidden="true"
                          />
                        );
                      }
                      const tone = palette.heatmap[cell.level];
                      const isSelected = activeHeatmapDay?.dateKey === cell.dateKey;
                      const isPinned = pinnedDateKey === cell.dateKey;
                      return (
                        <button
                          key={cell.dateKey}
                          type="button"
                          onMouseEnter={() => setHoveredDateKey(cell.dateKey)}
                          onFocus={() => setHoveredDateKey(cell.dateKey)}
                          onClick={() =>
                            setPinnedDateKey((prev) =>
                              prev === cell.dateKey ? null : cell.dateKey
                            )
                          }
                          aria-label={`${cell.dateKey} 专注 ${cell.entry.focusMinutes} 分钟，完成 ${cell.entry.tasksDone} 项任务`}
                          className="relative flex h-5 w-full items-center justify-center rounded-[5px] border transition-transform duration-100 hover:scale-[1.08]"
                          style={{
                            backgroundColor: tone.bg,
                            borderColor: isSelected
                              ? palette.accent
                              : tone.border,
                            boxShadow: isSelected
                              ? `0 0 0 2px ${isDark ? '#14201B' : '#FFFFFF'}, 0 0 0 3.5px ${palette.accent}`
                              : isPinned
                                ? `0 0 0 1.5px ${palette.accent}`
                                : undefined,
                          }}
                        >
                          {cell.entry.breakages > 0 && (
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: palette.danger }}
                              title={`当日破戒 ${cell.entry.breakages} 次`}
                            />
                          )}
                          {cell.isToday && cell.entry.breakages === 0 && (
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{
                                backgroundColor:
                                  cell.level >= 3 ? '#FFFFFF' : palette.accent,
                              }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Selected-Day Detail Bar */}
        {activeHeatmapDay && (
          <div className="mt-4 flex flex-col gap-3 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-num text-xs font-bold text-[var(--qh-ink)] tabular-nums">
                {activeHeatmapDay.dateKey}
              </span>
              <span className="text-xs text-[var(--qh-ink-secondary)]">
                {WEEKDAY_SHORT[activeHeatmapDay.weekday]}
              </span>
              {activeHeatmapDay.isToday && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                  style={{
                    backgroundColor: isDark
                      ? 'rgba(46, 168, 123, 0.2)'
                      : '#E7F4EE',
                    color: palette.accent,
                  }}
                >
                  今天
                </span>
              )}
              <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                {activeHeatmapDay.isToday && activeHeatmapDay.level === 0
                  ? '今日待打卡'
                  : HEATMAP_LEVEL_META[activeHeatmapDay.level].label}{' '}
                · {HEATMAP_LEVEL_META[activeHeatmapDay.level].rangeLabel}
              </span>
              <span className="text-[11px] text-[var(--qh-ink-muted)]">
                {pinnedDateKey === activeHeatmapDay.dateKey
                  ? '（已锁定日期，再次点击取消）'
                  : '（悬停预览 / 点击锁定任意日期）'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5">
                <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                  专注时长
                </div>
                <div className="font-mono-num text-xs font-bold text-[var(--qh-ink)] tabular-nums">
                  {activeHeatmapDay.entry.focusMinutes} 分钟
                </div>
              </div>
              <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5">
                <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                  完成任务
                </div>
                <div className="font-mono-num text-xs font-bold text-[var(--qh-ink)] tabular-nums">
                  {activeHeatmapDay.entry.tasksDone} 项
                </div>
              </div>
              <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5">
                <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                  随堂/周测
                </div>
                <div className="font-mono-num text-xs font-bold text-[var(--qh-ink)] tabular-nums">
                  {activeHeatmapDay.entry.quizzesDone} 次
                </div>
              </div>
              <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5">
                <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                  背词闪卡
                </div>
                <div className="font-mono-num text-xs font-bold text-[var(--qh-ink)] tabular-nums">
                  {activeHeatmapDay.entry.vocabDone} 张
                </div>
              </div>
              <div className="col-span-2 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 sm:col-span-1">
                <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                  破戒记录
                </div>
                <div
                  className="font-mono-num text-xs font-bold tabular-nums"
                  style={{
                    color:
                      activeHeatmapDay.entry.breakages > 0
                        ? palette.danger
                        : palette.accent,
                  }}
                >
                  {activeHeatmapDay.entry.breakages > 0
                    ? `${activeHeatmapDay.entry.breakages} 次`
                    : '0 次'}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* 4. Dual Analytical Charts (Recharts)                                */}
      {/* =================================================================== */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Chart A: 周测/月考成绩成长曲线 */}
        <div className="flex flex-col rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)] lg:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
                <ChartLineUp
                  size={18}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <span>周测 / 月考成绩成长曲线</span>
              </h2>
              <p className="mt-0.5 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
                {examCurveData.points.length === 0
                  ? `暂无周测与月考记录 · 达标线 ${examCurveData.passThreshold} 分`
                  : `累计 ${examCurveData.points.length} 次正式测评 · 达标 ${examCurveData.passCount} 次（达标线 ${examCurveData.passThreshold} 分）`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {examCurveData.delta !== null && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums"
                  style={{
                    backgroundColor:
                      examCurveData.delta >= 0
                        ? isDark
                          ? 'rgba(46, 168, 123, 0.18)'
                          : '#E7F4EE'
                        : isDark
                          ? 'rgba(226, 161, 59, 0.16)'
                          : '#FEF6E7',
                    color:
                      examCurveData.delta >= 0 ? palette.accent : palette.warn,
                  }}
                >
                  <TrendUp size={13} weight="bold" />
                  <span>
                    {examCurveData.delta >= 0
                      ? `+${examCurveData.delta}`
                      : examCurveData.delta}{' '}
                    分
                  </span>
                </span>
              )}
              <button
                type="button"
                onClick={() => navigate('exam')}
                className="qh-focus-ring inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
              >
                <span>去模考</span>
                <ArrowRight size={12} />
              </button>
            </div>
          </div>

          {examCurveData.points.length === 0 ? (
            <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/55 px-4 py-10 text-center">
              <Exam size={28} weight="duotone" className="text-[var(--qh-ink-muted)]" />
              <p className="mt-2.5 text-xs font-semibold text-[var(--qh-ink)]">
                暂无周测与月考记录 · 完成首次测验后将绘制成长曲线
              </p>
              <p className="mt-1 max-w-sm text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                支持随堂验真、每周例行周测、月考模拟与 3 小时全真模考，每次成绩会自动沉淀于此。
              </p>
              <button
                type="button"
                onClick={() => navigate('exam')}
                className="qh-focus-ring mt-3.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--qh-accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
              >
                <span>前往测评中心开始首测</span>
                <ArrowRight size={12} />
              </button>
            </div>
          ) : (
            <>
              <div className="mt-4 h-[250px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <AreaChart
                    data={examCurveData.points}
                    margin={{ top: 14, right: 76, left: -10, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient
                        id="qhScoreAreaGradient"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor={palette.accent}
                          stopOpacity={isDark ? 0.34 : 0.22}
                        />
                        <stop
                          offset="95%"
                          stopColor={palette.accent}
                          stopOpacity={0.01}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={palette.gridStroke}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: palette.tickSecondary, fontSize: 11 }}
                      axisLine={{ stroke: palette.axisLine }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[40, 100]}
                      ticks={[40, 60, 80, 100]}
                      tick={{ fill: palette.tickMuted, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) {
                          return null;
                        }
                        const point = payload[0].payload as ScorePoint;
                        return (
                          <div
                            className="rounded-[10px] border px-3 py-2.5 text-xs shadow-lg"
                            style={{
                              backgroundColor: palette.tooltipBg,
                              borderColor: palette.tooltipBorder,
                              color: palette.tooltipText,
                            }}
                          >
                            <div className="font-semibold">{point.fullTitle}</div>
                            <div
                              className="mt-1 flex items-center gap-2 text-[11px] tabular-nums"
                              style={{ color: palette.tooltipMuted }}
                            >
                              <span>{point.date}</span>
                              <span>·</span>
                              <span>{point.modeLabel}</span>
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-4 border-t border-[var(--qh-border)] pt-1.5 tabular-nums">
                              <span
                                className="font-mono-num text-sm font-bold"
                                style={{
                                  color: point.passed
                                    ? palette.accent
                                    : palette.warn,
                                }}
                              >
                                {point.score} 分
                              </span>
                              <span
                                className="text-[11px]"
                                style={{ color: palette.tooltipMuted }}
                              >
                                答对 {point.correctCount}/{point.totalQuestions} 题
                              </span>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <ReferenceLine
                      y={examCurveData.passThreshold}
                      stroke={palette.accent}
                      strokeDasharray="5 4"
                      strokeWidth={1.5}
                      strokeOpacity={0.9}
                      label={{
                        value: `达标线 ${examCurveData.passThreshold}`,
                        position: 'right',
                        fill: palette.accent,
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="score"
                      stroke={palette.accent}
                      strokeWidth={2.5}
                      fill="url(#qhScoreAreaGradient)"
                      dot={(dotProps) => {
                        const { cx, cy, payload } = dotProps as {
                          cx?: number;
                          cy?: number;
                          payload?: ScorePoint;
                        };
                        if (typeof cx !== 'number' || typeof cy !== 'number') {
                          return <g key="empty-dot" />;
                        }
                        const passed = payload?.passed ?? false;
                        return (
                          <circle
                            key={payload?.id ?? `${cx}-${cy}`}
                            cx={cx}
                            cy={cy}
                            r={5}
                            fill={passed ? palette.accent : palette.warn}
                            stroke={palette.tooltipBg}
                            strokeWidth={2}
                          />
                        );
                      }}
                      activeDot={{
                        r: 6.5,
                        fill: palette.accent,
                        stroke: palette.tooltipBg,
                        strokeWidth: 2,
                      }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Chronological score pills strip */}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--qh-border)] pt-3">
                {examCurveData.points.map((pt, idx) => (
                  <div
                    key={pt.id}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-1 text-[11.5px] tabular-nums"
                  >
                    <span className="text-[var(--qh-ink-muted)]">
                      #{idx + 1} {formatDateMD(pt.date)}
                    </span>
                    <span
                      className="font-mono-num font-bold"
                      style={{
                        color: pt.passed ? palette.accent : palette.warn,
                      }}
                    >
                      {pt.score}分
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Chart B: 四大学科掌握度与错因画像 */}
        <div className="flex flex-col rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)] lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
                {subjectTab === 'mastery' ? (
                  <ChartBar
                    size={18}
                    weight="duotone"
                    className="text-[var(--qh-accent)]"
                  />
                ) : (
                  <Bug
                    size={18}
                    weight="duotone"
                    className="text-[var(--qh-accent)]"
                  />
                )}
                <span>四大学科掌握度与错因画像</span>
              </h2>
              <p className="mt-0.5 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
                {subjectTab === 'mastery'
                  ? `覆盖 ${state.courses.length} 门考研核心科目 · 共 ${state.nodes.length} 个知识节点`
                  : `累计归档 ${state.mistakes.length} 道典型错题 · 精准定位高频失分原因`}
              </p>
            </div>

            {/* Toggle Tabs */}
            <div className="inline-flex items-center rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] p-0.5">
              <button
                type="button"
                onClick={() => setSubjectTab('mastery')}
                className={`whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold transition ${
                  subjectTab === 'mastery'
                    ? 'bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-sm'
                    : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                各科掌握度对比
              </button>
              <button
                type="button"
                onClick={() => setSubjectTab('mistakes')}
                className={`whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold transition ${
                  subjectTab === 'mistakes'
                    ? 'bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-sm'
                    : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                考研错因分布
              </button>
            </div>
          </div>

          {subjectTab === 'mastery' ? (
            <>
              {subjectMasteryData.every((d) => d.avgMastery === 0) ? (
                <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/55 px-4 py-8 text-center min-h-[220px]">
                  <ChartBar
                    size={28}
                    weight="duotone"
                    className="text-[var(--qh-ink-muted)]"
                  />
                  <p className="mt-2.5 text-xs font-semibold text-[var(--qh-ink)]">
                    四科知识点均处于零起点待激活状态
                  </p>
                  <p className="mt-1 max-w-sm text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                    已完整预置 {state.courses.length} 门课程、{state.nodes.length}{' '}
                    个考研知识节点与 {state.questions.length}{' '}
                    道全量题库；完成首次随堂测或复习后将绘制各科掌握度对比图。
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('curriculum')}
                    className="qh-focus-ring mt-3.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
                  >
                    <BookOpen size={13} weight="duotone" />
                    <span>前往课程与资料库开启首学</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Inner Bar / Radar sub-toggle */}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[11.5px] text-[var(--qh-ink-muted)]">
                      绿色表示达标（≥ 75%），琥珀色表示建议重点加固
                    </span>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setMasteryChartKind('bar')}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[7px] border px-2 py-0.5 text-[11px] font-medium transition ${
                          masteryChartKind === 'bar'
                            ? 'border-[var(--qh-accent)] text-[var(--qh-accent)]'
                            : 'border-[var(--qh-border)] text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)]'
                        }`}
                      >
                        <ChartBar size={12} />
                        <span>柱状图</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMasteryChartKind('radar')}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[7px] border px-2 py-0.5 text-[11px] font-medium transition ${
                          masteryChartKind === 'radar'
                            ? 'border-[var(--qh-accent)] text-[var(--qh-accent)]'
                            : 'border-[var(--qh-border)] text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)]'
                        }`}
                      >
                        <ChartPolar size={12} />
                        <span>雷达图</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 h-[220px] w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      {masteryChartKind === 'bar' ? (
                        <BarChart
                          data={subjectMasteryData}
                          margin={{ top: 12, right: 64, left: -10, bottom: 0 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke={palette.gridStroke}
                            vertical={false}
                          />
                          <XAxis
                            dataKey="shortName"
                            tick={{ fill: palette.tickPrimary, fontSize: 12 }}
                            axisLine={{ stroke: palette.axisLine }}
                            tickLine={false}
                          />
                          <YAxis
                            domain={[0, 100]}
                            ticks={[0, 25, 50, 75, 100]}
                            tick={{ fill: palette.tickMuted, fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload || payload.length === 0) {
                                return null;
                              }
                              const d = payload[0].payload as SubjectMasteryDatum;
                              return (
                                <div
                                  className="rounded-[10px] border px-3 py-2.5 text-xs shadow-lg"
                                  style={{
                                    backgroundColor: palette.tooltipBg,
                                    borderColor: palette.tooltipBorder,
                                    color: palette.tooltipText,
                                  }}
                                >
                                  <div className="font-semibold">{d.fullName}</div>
                                  <div className="mt-1.5 space-y-1 text-[11.5px] tabular-nums">
                                    <div className="flex justify-between gap-4">
                                      <span style={{ color: palette.tooltipMuted }}>
                                        平均掌握度
                                      </span>
                                      <span
                                        className="font-mono-num font-bold"
                                        style={{
                                          color:
                                            d.avgMastery >= 75
                                              ? palette.accent
                                              : palette.warn,
                                        }}
                                      >
                                        {d.avgMastery}%
                                      </span>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                      <span style={{ color: palette.tooltipMuted }}>
                                        达标节点数
                                      </span>
                                      <span className="font-mono-num font-semibold">
                                        {d.masteredCount} / {d.nodeCount}
                                      </span>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                      <span style={{ color: palette.tooltipMuted }}>
                                        待攻克错题
                                      </span>
                                      <span className="font-mono-num font-semibold">
                                        {d.unresolvedMistakes} 道
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            }}
                          />
                          <ReferenceLine
                            y={75}
                            stroke={palette.accent}
                            strokeDasharray="4 4"
                            strokeOpacity={0.85}
                            label={{
                              value: '掌握线 75%',
                              position: 'right',
                              fill: palette.accent,
                              fontSize: 11,
                            }}
                          />
                          <Bar
                            dataKey="avgMastery"
                            radius={[7, 7, 0, 0]}
                            maxBarSize={42}
                          >
                            {subjectMasteryData.map((entry) => (
                              <Cell
                                key={entry.courseId}
                                fill={
                                  entry.avgMastery >= 75
                                    ? palette.accent
                                    : palette.warn
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      ) : (
                        <RadarChart
                          data={subjectMasteryData}
                          cx="50%"
                          cy="52%"
                          outerRadius="72%"
                        >
                          <PolarGrid stroke={palette.gridStroke} />
                          <PolarAngleAxis
                            dataKey="shortName"
                            tick={{ fill: palette.tickPrimary, fontSize: 12 }}
                          />
                          <PolarRadiusAxis
                            angle={90}
                            domain={[0, 100]}
                            tick={{ fill: palette.tickMuted, fontSize: 10 }}
                            axisLine={false}
                          />
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload || payload.length === 0) {
                                return null;
                              }
                              const d = payload[0].payload as SubjectMasteryDatum;
                              return (
                                <div
                                  className="rounded-[10px] border px-3 py-2 text-xs shadow-lg tabular-nums"
                                  style={{
                                    backgroundColor: palette.tooltipBg,
                                    borderColor: palette.tooltipBorder,
                                    color: palette.tooltipText,
                                  }}
                                >
                                  <div className="font-semibold">{d.fullName}</div>
                                  <div className="mt-1 text-[11.5px]">
                                    平均掌握度：
                                    <span
                                      className="font-mono-num font-bold"
                                      style={{ color: palette.accent }}
                                    >
                                      {d.avgMastery}%
                                    </span>{' '}
                                    （{d.masteredCount}/{d.nodeCount} 节点达标）
                                  </div>
                                </div>
                              );
                            }}
                          />
                          <Radar
                            name="平均掌握度"
                            dataKey="avgMastery"
                            stroke={palette.accent}
                            strokeWidth={2}
                            fill={palette.radarFill}
                          />
                        </RadarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </>
              )}

              {/* 4-Subject compact node count strip */}
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--qh-border)] pt-3 sm:grid-cols-4">
                {subjectMasteryData.map((item) => (
                  <div
                    key={item.courseId}
                    className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-1.5"
                  >
                    <div className="truncate text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                      {item.shortName}
                    </div>
                    <div className="mt-0.5 flex items-baseline justify-between tabular-nums">
                      <span
                        className="font-mono-num text-sm font-bold"
                        style={{
                          color:
                            item.avgMastery >= 75
                              ? palette.accent
                              : item.avgMastery > 0
                                ? palette.warn
                                : palette.tickMuted,
                        }}
                      >
                        {item.avgMastery}%
                      </span>
                      <span className="text-[10.5px] text-[var(--qh-ink-muted)]">
                        {item.masteredCount}/{item.nodeCount} 节
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : mistakeTagData.length === 0 ? (
            <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/55 px-4 py-10 text-center">
              <CheckCircle
                size={28}
                weight="duotone"
                className="text-[var(--qh-accent)]"
              />
              <p className="mt-2.5 text-xs font-semibold text-[var(--qh-ink)]">
                {state.examReports.length === 0
                  ? '暂无错题归档记录'
                  : '目前没有未解决的错因记录，继续保持高精度做题节奏'}
              </p>
              <p className="mt-1 max-w-sm text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                完成随堂测验或拍录纸质错题后，系统将自动按概念不清、计算失误、长难句误读等标签统计高频失分点。
              </p>
            </div>
          ) : (
            <>
              <div className="mt-3 h-[240px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={mistakeTagData}
                    layout="vertical"
                    margin={{ top: 6, right: 32, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={palette.gridStroke}
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fill: palette.tickMuted, fontSize: 11 }}
                      axisLine={{ stroke: palette.axisLine }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="tag"
                      width={78}
                      tick={{ fill: palette.tickPrimary, fontSize: 11.5 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) {
                          return null;
                        }
                        const d = payload[0].payload as MistakeTagDatum;
                        return (
                          <div
                            className="rounded-[10px] border px-3 py-2 text-xs shadow-lg tabular-nums"
                            style={{
                              backgroundColor: palette.tooltipBg,
                              borderColor: palette.tooltipBorder,
                              color: palette.tooltipText,
                            }}
                          >
                            <div className="font-semibold">{d.tag}</div>
                            <div className="mt-1 space-y-0.5 text-[11.5px]">
                              <div>
                                错题总量：
                                <span className="font-mono-num font-bold">
                                  {d.count} 题
                                </span>{' '}
                                （占比 {d.sharePct}%）
                              </div>
                              <div style={{ color: palette.warn }}>
                                待攻克：{d.unresolvedCount} 题
                              </div>
                              <div style={{ color: palette.accent }}>
                                已攻克：{d.resolvedCount} 题
                              </div>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={22}>
                      {mistakeTagData.map((entry, idx) => (
                        <Cell
                          key={entry.tag}
                          fill={
                            palette.mistakeColors[
                              idx % palette.mistakeColors.length
                            ]
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {mistakeTagData.slice(0, 3).map((item) => (
                    <span
                      key={item.tag}
                      className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)] tabular-nums"
                    >
                      {item.tag} {item.count}题 ({item.sharePct}%)
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => navigate('exam')}
                  className="qh-focus-ring inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--qh-accent)] transition hover:border-[var(--qh-accent)]"
                >
                  <span>去错题本重练</span>
                  <ArrowRight size={12} />
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* =================================================================== */}
      {/* 4b. Mistake DNA 5-Dimension Cognitive Attribution Card (v2.8.0)     */}
      {/* =================================================================== */}
      <section
        data-mistake-dna-analytics="true"
        className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)]"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
                <Dna
                  size={18}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <span>错题基因图谱（Mistake DNA）</span>
              </h2>
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(46, 168, 123, 0.16)'
                    : '#E7F4EE',
                  borderColor: isDark ? 'rgba(46, 168, 123, 0.35)' : '#B9DEC9',
                  color: palette.accent,
                }}
              >
                <span>5 维失分归因引擎</span>
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
              {mistakeDna.totalMistakes === 0
                ? '零起点洁净档案 · 当前 5 维错因基因均为 0 题（0%），完成首测或拍录纸质错题后自动聚合失分画像'
                : `累计归因 ${mistakeDna.totalMistakes} 道错题（待清零 ${mistakeDna.unresolvedTotal} 道） · 点击任意基因条可切换靶向提分处方`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={mistakeDna.unresolvedTotal === 0}
              onClick={() => {
                const targetTag =
                  mistakeDna.focused && mistakeDna.focused.unresolvedCount > 0
                    ? mistakeDna.focused.reasonTag
                    : mistakeDna.dominant &&
                        mistakeDna.dominant.unresolvedCount > 0
                      ? mistakeDna.dominant.reasonTag
                      : undefined;
                startMistakeSurgeryQuiz(targetTag);
              }}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <FirstAidKit size={15} weight="duotone" />
              <span>启动病灶外科手术卷</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left 7 cols: All 5 Reason Clusters with Horizontal Proportion Bars */}
          <div className="space-y-2.5 lg:col-span-7">
            {mistakeDna.clusters.map((cluster) => {
              const barColor = mistakeDna.barColors[cluster.reasonTag];
              const isDominant =
                mistakeDna.dominant?.reasonTag === cluster.reasonTag &&
                cluster.count > 0;
              const isFocused =
                mistakeDna.focused?.reasonTag === cluster.reasonTag &&
                mistakeDna.totalMistakes > 0;
              const courseLabels = cluster.topCourseIds
                .map((cid) => mistakeDna.courseShortMap.get(cid))
                .filter((x): x is string => Boolean(x));

              return (
                <button
                  key={cluster.reasonTag}
                  type="button"
                  onClick={() =>
                    setSelectedDnaTag((prev) =>
                      prev === cluster.reasonTag ? null : cluster.reasonTag
                    )
                  }
                  className={`w-full rounded-[12px] border p-3 text-left transition ${
                    isFocused
                      ? 'border-[var(--qh-accent)] bg-[var(--qh-surface-subtle)]'
                      : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/55 hover:border-[var(--qh-border-strong)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: barColor }}
                      />
                      <span className="text-xs font-bold text-[var(--qh-ink)]">
                        {cluster.label}
                      </span>
                      {isDominant && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: isDark
                              ? 'rgba(226, 161, 59, 0.18)'
                              : '#FEF6E7',
                            color: palette.warn,
                          }}
                        >
                          头号认知病灶
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-[11.5px] tabular-nums">
                      <span className="text-[var(--qh-ink-secondary)]">
                        待清零{' '}
                        <strong className="font-mono-num text-[var(--qh-ink)]">
                          {cluster.unresolvedCount}
                        </strong>{' '}
                        / 共{' '}
                        <strong className="font-mono-num text-[var(--qh-ink)]">
                          {cluster.count}
                        </strong>{' '}
                        题
                      </span>
                      <span
                        className="font-mono-num w-10 text-right text-xs font-bold"
                        style={{
                          color:
                            cluster.count > 0 ? barColor : palette.tickMuted,
                        }}
                      >
                        {cluster.sharePct}%
                      </span>
                    </div>
                  </div>

                  {/* Horizontal Proportion Bar */}
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--qh-surface)]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(0, Math.min(100, cluster.sharePct))}%`,
                        backgroundColor: barColor,
                      }}
                    />
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--qh-ink-muted)]">
                    <span className="truncate">
                      {cluster.count > 0 && courseLabels.length > 0
                        ? `高发科目：${courseLabels.join(' / ')}`
                        : MISTAKE_REASON_META[cluster.reasonTag].description}
                    </span>
                    {cluster.topNodeTitles.length > 0 && (
                      <span className="max-w-[240px] truncate text-[var(--qh-ink-secondary)]">
                        <MathText text={cluster.topNodeTitles[0]} />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right 5 cols: Dominant Cognitive Bug Diagnosis + Tailored Prescription */}
          <div className="flex flex-col justify-between rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/75 p-4 lg:col-span-5">
            {mistakeDna.totalMistakes === 0 || !mistakeDna.focused ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-[10px] border border-dashed border-[var(--qh-border)] bg-[var(--qh-surface)]/70 px-4 py-8 text-center">
                <CheckCircle
                  size={30}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <p className="mt-2.5 text-xs font-bold text-[var(--qh-ink)]">
                  错题基因档案处于零起点洁净状态
                </p>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                  所有 5 维失分基因当前均为 0 题（0%），无虚构诊断数据。完成任意随堂测验、周测或拍录纸质错题后，系统将自动识别你的核心失分病灶并生成 15 分钟外科手术卷。
                </p>
                <button
                  type="button"
                  onClick={() => navigate('exam')}
                  className="qh-focus-ring mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
                >
                  <Exam size={14} weight="duotone" />
                  <span>前往测评中心开启首测</span>
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--qh-ink)]">
                      <Crosshair
                        size={15}
                        weight="duotone"
                        style={{
                          color:
                            mistakeDna.barColors[mistakeDna.focused.reasonTag],
                        }}
                      />
                      <span>
                        {selectedDnaTag ? '当前聚焦基因诊断' : '主认知病灶诊断'}
                      </span>
                    </span>
                    <span
                      className="font-mono-num rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: isDark
                          ? 'rgba(20, 32, 27, 0.8)'
                          : '#FFFFFF',
                        borderColor: palette.gridStroke,
                        color:
                          mistakeDna.barColors[mistakeDna.focused.reasonTag],
                      }}
                    >
                      占比 {mistakeDna.focused.sharePct}% · 待清零{' '}
                      {mistakeDna.focused.unresolvedCount} 题
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-[var(--qh-ink)]">
                      {mistakeDna.focused.label}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                      {
                        MISTAKE_REASON_META[mistakeDna.focused.reasonTag]
                          .description
                      }
                    </p>
                  </div>

                  {/* Tailored Prescription Box */}
                  <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] p-3.5">
                    <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--qh-accent-ink)]">
                      <Lightbulb size={14} weight="duotone" />
                      <span>靶向提分处方</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--qh-ink)]">
                      {mistakeDna.focused.prescription}
                    </p>
                  </div>

                  {/* High-frequency Nodes & Courses */}
                  {mistakeDna.focused.topNodeTitles.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-[var(--qh-ink-muted)]">
                        关联高频薄弱节点
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {mistakeDna.focused.topNodeTitles.map((nodeTitle) => (
                          <span
                            key={nodeTitle}
                            className="inline-flex items-center rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-ink)]"
                          >
                            <MathText text={nodeTitle} />
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--qh-border)] pt-3.5">
                  <button
                    type="button"
                    disabled={mistakeDna.focused.unresolvedCount === 0}
                    onClick={() =>
                      startMistakeSurgeryQuiz(mistakeDna.focused?.reasonTag)
                    }
                    className="qh-focus-ring inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <FirstAidKit size={15} weight="duotone" />
                    <span>
                      针对「{mistakeDna.focused.label}」发起 15 分钟手术卷
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExamSubTab('mistakes');
                      navigate('exam');
                    }}
                    className="qh-focus-ring inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
                  >
                    <span>错题本核验</span>
                    <ArrowRight size={12} />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 5. Bottom Split: FSRS Memory Health + Discipline & Breakage Timeline */}
      {/* =================================================================== */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: FSRS 记忆健康分布 */}
        <div className="flex flex-col justify-between rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)] lg:col-span-6">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
                  <Brain
                    size={18}
                    weight="duotone"
                    className="text-[var(--qh-accent)]"
                  />
                  <span>FSRS 记忆健康分布</span>
                </h2>
                <p className="mt-0.5 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
                  统筹 {state.nodes.length} 个知识节点 + {state.flashcards.length}{' '}
                  张考研闪卡（共 {fsrsHealth.totalItems} 项记忆单元）
                </p>
              </div>
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(46, 168, 123, 0.16)'
                    : '#E7F4EE',
                  borderColor: isDark ? 'rgba(46, 168, 123, 0.35)' : '#B9DEC9',
                  color: palette.accent,
                }}
              >
                <Sparkle size={12} weight="duotone" />
                <span>
                  {fsrsHealth.avgRetrievabilityPct !== null
                    ? `平均提取率 R = ${fsrsHealth.avgRetrievabilityPct}%`
                    : '待开启首次记忆追踪'}
                </span>
              </span>
            </div>

            {/* Proportional 4-segment stacked health bar */}
            <div className="mt-4">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))]">
                {fsrsHealth.buckets.map((bucket) => {
                  const widthPct =
                    fsrsHealth.totalItems > 0
                      ? (bucket.total / fsrsHealth.totalItems) * 100
                      : 0;
                  if (widthPct <= 0) return null;
                  return (
                    <div
                      key={bucket.key}
                      title={`${bucket.label}：${bucket.total} 项（${bucket.pct}%）`}
                      className="h-full transition-all"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: bucket.color,
                      }}
                    />
                  );
                })}
              </div>
            </div>

            {/* 4 FSRS Bucket Cards */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {fsrsHealth.buckets.map((bucket) => (
                <div
                  key={bucket.key}
                  className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold text-[var(--qh-ink)]">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: bucket.color }}
                      />
                      <span>{bucket.label}</span>
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${bucket.pillClass}`}
                    >
                      {bucket.pct}%
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="font-mono-num text-xl font-bold text-[var(--qh-ink)]">
                      {bucket.total}
                      <span className="ml-1 text-[11px] font-normal text-[var(--qh-ink-muted)]">
                        项
                      </span>
                    </span>
                    <span className="text-[11px] text-[var(--qh-ink-secondary)]">
                      节点 {bucket.nodes} · 闪卡 {bucket.cards}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--qh-ink-muted)]">
                    {bucket.desc}
                  </p>
                </div>
              ))}
            </div>

            {/* Top 3 Critical Memory Nodes Spotlight */}
            {fsrsHealth.urgentNodes.length > 0 && (
              <div className="mt-4 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                    <Target
                      size={14}
                      weight="duotone"
                      style={{ color: palette.warn }}
                    />
                    <span>遗忘临界优先巩固节点（Top 3）</span>
                  </span>
                  <span className="text-[11px] text-[var(--qh-ink-muted)]">
                    按 FSRS 提取概率排序
                  </span>
                </div>
                <div className="space-y-1.5">
                  {fsrsHealth.urgentNodes.map((n) => (
                    <div
                      key={n.id}
                      className="flex items-center justify-between gap-2 rounded-[8px] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 rounded-[5px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--qh-ink-secondary)]">
                          {n.courseShort}
                        </span>
                        <span className="truncate font-medium text-[var(--qh-ink)]">
                          {n.title}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5 text-[11px] tabular-nums">
                        <span className="text-[var(--qh-ink-muted)]">
                          掌握 {n.mastery}%
                        </span>
                        <span
                          className="font-mono-num font-semibold"
                          style={{
                            color:
                              n.retrievabilityPct < 88
                                ? palette.warn
                                : palette.accent,
                          }}
                        >
                          R={n.retrievabilityPct}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 1-Click Jump Actions */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--qh-border)] pt-4">
            <button
              type="button"
              onClick={() => navigate('flashcards')}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
            >
              <Cards size={15} weight="duotone" />
              <span>去背待复习闪卡（{kpiMetrics.totalDueFlashcards}）</span>
              <ArrowRight size={13} />
            </button>
            <button
              type="button"
              onClick={() => navigate('exam')}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
            >
              <Exam size={15} weight="duotone" />
              <span>进入测评与随堂考</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('curriculum')}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-3 py-2 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
            >
              <BookOpen size={14} weight="duotone" />
              <span>查看知识树</span>
            </button>
          </div>
        </div>

        {/* Right: 自律与破戒复盘时间线 */}
        <div className="flex flex-col rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)] lg:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
                <LockKey
                  size={18}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <span>自律与破戒复盘时间线</span>
              </h2>
              <p className="mt-0.5 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
                破戒 {timelineData.breakageCount} 次（累计扣{' '}
                {timelineData.totalPenaltyPoints} 分） · 拦截分心{' '}
                {timelineData.distractionCount} 次
              </p>
            </div>

            {/* Timeline Filter Pills */}
            <div className="inline-flex items-center rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] p-0.5">
              {(
                [
                  { key: 'all', label: `全部 (${timelineData.allCount})` },
                  {
                    key: 'breakages',
                    label: `破戒 (${timelineData.breakageCount})`,
                  },
                  {
                    key: 'distractions',
                    label: `拦截 (${timelineData.distractionCount})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTimelineFilter(tab.key)}
                  className={`whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[11px] font-semibold transition tabular-nums ${
                    timelineFilter === tab.key
                      ? 'bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-sm'
                      : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Zero-Breakage Celebration Strip (always clean & constructive when 0 breakages) */}
          {timelineData.breakageCount === 0 && (
            <div
              className="mt-4 rounded-[12px] border p-3.5"
              style={{
                backgroundColor: isDark
                  ? 'rgba(46, 168, 123, 0.12)'
                  : '#F2FAF6',
                borderColor: isDark ? 'rgba(46, 168, 123, 0.3)' : '#C3E3D3',
              }}
            >
              <div className="flex items-start gap-2.5">
                <ShieldCheck
                  size={20}
                  weight="duotone"
                  className="mt-0.5 shrink-0"
                  style={{ color: palette.accent }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[var(--qh-ink)]">
                      零应急破戒记录 · 自律护盾保持完好
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums"
                      style={{
                        backgroundColor: isDark
                          ? 'rgba(46, 168, 123, 0.22)'
                          : '#E7F4EE',
                        color: palette.accent,
                      }}
                    >
                      自律分 {studentProfile.disciplineScore} / 100
                    </span>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                    {timelineData.distractionCount === 0
                      ? '当前保持零破戒、零分心记录，自律护盾已就绪。建议继续保持「先完成 45 分钟核心任务，再进行 10 分钟离开屏幕休整」的节律开启今日学习。'
                      : '你尚未触发任何应急逃生破戒操作，所有分心拦截均已通过 Lv.3 随堂考或主动拉回化解。建议继续保持「先完成 45 分钟核心任务，再进行 10 分钟离开屏幕休整」的节律。'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Chronological Timeline List */}
          {timelineData.filtered.length === 0 ? (
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--qh-border)] px-5 py-8 text-center">
              <CheckCircle
                size={30}
                weight="duotone"
                style={{ color: palette.accent }}
              />
              <p className="mt-2.5 text-sm font-semibold text-[var(--qh-ink)]">
                {timelineFilter === 'breakages'
                  ? '暂无破戒档案，保持零破戒记录'
                  : '当前筛选下暂无异常分心记录'}
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                当遇到高难度数学推导或长难句卡壳时，推荐使用沉浸自习室白噪音与费曼追问稳住心流，避免切屏打断专注周期。
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
                >
                  <span>查看督学拦截规则</span>
                  <ArrowRight size={12} />
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1 max-h-[380px]">
              {timelineData.filtered.map((item) => {
                const tip = getDisciplineTipForEvent(item);

                if (item.kind === 'breakage' && item.breakage) {
                  const b = item.breakage;
                  return (
                    <div
                      key={item.id}
                      className="relative rounded-[12px] border p-3.5"
                      style={{
                        backgroundColor: isDark
                          ? 'rgba(235, 100, 100, 0.08)'
                          : '#FEF8F8',
                        borderColor: isDark
                          ? 'rgba(235, 100, 100, 0.3)'
                          : '#F3BEBE',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                            style={{
                              backgroundColor: isDark
                                ? 'rgba(235, 100, 100, 0.2)'
                                : '#FCECEC',
                              color: palette.danger,
                            }}
                          >
                            <WarningOctagon size={12} weight="fill" />
                            <span>应急破戒逃生</span>
                          </span>
                          <span
                            className="font-mono-num text-xs font-bold tabular-nums"
                            style={{ color: palette.danger }}
                          >
                            -{b.penaltyPoints} 自律分
                          </span>
                        </div>
                        <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                          {formatDateTimeShort(b.timestamp)}
                        </span>
                      </div>

                      <p className="mt-2 text-xs font-semibold text-[var(--qh-ink)]">
                        破戒说明：{b.reason}
                      </p>

                      {b.confirmationPhrase && (
                        <p className="mt-1 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[11.5px] text-[var(--qh-ink-secondary)]">
                          手打承诺词：「{b.confirmationPhrase}」
                        </p>
                      )}

                      <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                        <Lightbulb
                          size={14}
                          weight="duotone"
                          className="mt-0.5 shrink-0"
                          style={{ color: palette.warn }}
                        />
                        <span>{tip}</span>
                      </p>
                    </div>
                  );
                }

                if (item.distraction) {
                  const d = item.distraction;
                  const sev = getSeverityMeta(d.severity);
                  const sevColor =
                    sev.tone === 'danger'
                      ? palette.danger
                      : sev.tone === 'warn'
                        ? palette.warn
                        : palette.slate;
                  const sevBg =
                    sev.tone === 'danger'
                      ? isDark
                        ? 'rgba(235, 100, 100, 0.16)'
                        : '#FCECEC'
                      : sev.tone === 'warn'
                        ? isDark
                          ? 'rgba(226, 161, 59, 0.16)'
                          : '#FEF6E7'
                        : isDark
                          ? 'rgba(111, 137, 125, 0.16)'
                          : '#EFF4F0';

                  return (
                    <div
                      key={item.id}
                      className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                            style={{ backgroundColor: sevBg, color: sevColor }}
                          >
                            <Warning size={12} weight="fill" />
                            <span>{sev.label}</span>
                          </span>
                          <span className="rounded-[6px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-ink)]">
                            {d.appName}
                          </span>
                          <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                            停留 {d.durationSeconds}s
                          </span>
                        </div>
                        <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                          {formatDateTimeShort(d.timestamp)}
                        </span>
                      </div>

                      <p
                        className="mt-1.5 truncate text-xs font-medium text-[var(--qh-ink)]"
                        title={d.windowTitle}
                      >
                        窗口标题：{d.windowTitle}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                        <span className="text-[var(--qh-ink-secondary)]">
                          处置结果：{d.actionTaken}
                        </span>
                        <span
                          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                          style={{
                            backgroundColor: d.resolved
                              ? isDark
                                ? 'rgba(46, 168, 123, 0.16)'
                                : '#E7F4EE'
                              : isDark
                                ? 'rgba(226, 161, 59, 0.16)'
                                : '#FEF6E7',
                            color: d.resolved ? palette.accent : palette.warn,
                          }}
                        >
                          <CheckCircle size={11} weight="fill" />
                          <span>{d.resolved ? '已拉回专注' : '待复盘'}</span>
                        </span>
                      </div>

                      <p className="mt-2 flex items-start gap-1.5 border-t border-[var(--qh-border)] pt-2 text-[11px] leading-relaxed text-[var(--qh-ink-muted)]">
                        <Lightbulb
                          size={13}
                          weight="duotone"
                          className="mt-0.5 shrink-0"
                          style={{ color: palette.accent }}
                        />
                        <span>{tip}</span>
                      </p>
                    </div>
                  );
                }

                return null;
              })}
            </div>
          )}
        </div>
      </section>

      {weeklyReport && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在生成每周备考战报..." />
          }
        >
          <LazyWeeklyReportModal
            open
            audience={weeklyReport}
            onClose={() => setWeeklyReport(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
