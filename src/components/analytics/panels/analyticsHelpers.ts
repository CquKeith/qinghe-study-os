import { calculateRetrievability } from '../../../services/fsrs';
import { formatDateKey } from '../../../services/planner';
import type {
  DailyStat,
  DistractionLog,
  ExamReport,
  FlashcardItem,
  FSRSState,
  HeatmapDayEntry,
  KnowledgeNode,
  StudyStage,
} from '../../../types';
import type {
  AnalyticsPalette,
  HeatmapCellModel,
  HeatmapSummaryData,
  HeatmapWeekColumn,
  KpiMetricsData,
  TimelineEntry,
} from './types';

export const STAGE_LABEL_MAP: Record<StudyStage, string> = {
  foundation: '基础阶段',
  reinforcement: '强化阶段',
  sprint: '冲刺阶段',
};

export const WEEKDAY_SHORT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const HEATMAP_LEVEL_META: Record<
  0 | 1 | 2 | 3 | 4,
  { label: string; rangeLabel: string }
> = {
  0: { label: '休整日', rangeLabel: '0 分钟' },
  1: { label: '轻度热身', rangeLabel: '1–60 分钟' },
  2: { label: '稳步推进', rangeLabel: '61–150 分钟' },
  3: { label: '高效深学', rangeLabel: '151–240 分钟' },
  4: { label: '满格冲刺', rangeLabel: '240+ 分钟' },
};

export const EMPTY_HEATMAP_ENTRY: HeatmapDayEntry = {
  focusMinutes: 0,
  tasksDone: 0,
  quizzesDone: 0,
  vocabDone: 0,
  breakages: 0,
};

export function getAnalyticsPalette(isDark: boolean): AnalyticsPalette {
  return isDark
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
      };
}

export function getHeatmapLevel(focusMinutes: number): 0 | 1 | 2 | 3 | 4 {
  if (focusMinutes <= 0) return 0;
  if (focusMinutes <= 60) return 1;
  if (focusMinutes <= 150) return 2;
  if (focusMinutes <= 240) return 3;
  return 4;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map((n) => Number(n));
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDateTimeShort(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

export function formatDateMD(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

export function getExamModeLabel(mode: ExamReport['mode']): string {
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

export function getSeverityMeta(severity: DistractionLog['severity']): {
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

export function classifyFsrsBucket(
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

export function getDisciplineTipForEvent(entry: TimelineEntry): string {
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

export function buildHeatmapSummary(
  heatmapHistory: Record<string, HeatmapDayEntry>,
  todayKey: string
): HeatmapSummaryData {
  const todayDate = parseDateKey(todayKey);
  const days: HeatmapCellModel[] = [];

  for (let offset = -59; offset <= 0; offset += 1) {
    const dt = new Date(
      todayDate.getFullYear(),
      todayDate.getMonth(),
      todayDate.getDate() + offset
    );
    const dateKey = formatDateKey(dt);
    const entry = heatmapHistory[dateKey] ?? EMPTY_HEATMAP_ENTRY;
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
}

export function buildKpiMetrics(params: {
  nodes: KnowledgeNode[];
  flashcards: FlashcardItem[];
  dailyVocabGoal: number;
  vocabReviewedToday: number;
  dailyStats: DailyStat[];
  heatmapData: HeatmapSummaryData;
  totalDueFlashcards: number;
}): KpiMetricsData {
  const {
    nodes,
    flashcards,
    dailyVocabGoal,
    vocabReviewedToday,
    dailyStats,
    heatmapData,
    totalDueFlashcards,
  } = params;

  const totalNodes = nodes.length;
  const masteredNodes = nodes.filter((n) => n.mastery >= 75).length;
  const avgMastery =
    totalNodes > 0
      ? Math.round(nodes.reduce((sum, n) => sum + n.mastery, 0) / totalNodes)
      : 0;

  const totalFlashcards = flashcards.length;
  const reviewedFlashcards = flashcards.filter(
    (c) => c.fsrs.reps > 0 || c.fsrs.state !== 'new'
  ).length;
  const masteredFlashcards = flashcards.filter(
    (c) => c.fsrs.state === 'review' && c.fsrs.stability >= 3.2
  ).length;

  const vocabGoal = Math.max(1, dailyVocabGoal || 30);
  const vocabTodayPct = Math.min(
    100,
    Math.round((vocabReviewedToday / vocabGoal) * 100)
  );

  const recent7dFocusMinutes = heatmapData.days.slice(-7).reduce(
    (sum, day) =>
      sum +
      Math.max(
        day.entry.focusMinutes,
        dailyStats.find((stat) => stat.date === day.dateKey)?.focusMinutes ?? 0
      ),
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
}
