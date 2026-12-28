import type {
  BreakageLog,
  DistractionLog,
  HeatmapDayEntry,
  MistakeErrorTag,
} from '../../../types';

export type SubjectTabMode = 'mastery' | 'mistakes';
export type MasteryChartKind = 'bar' | 'radar';
export type TimelineFilter = 'all' | 'breakages' | 'distractions';

export interface HeatmapCellModel {
  dateKey: string;
  dateObj: Date;
  weekday: number; // 0=Sun..6=Sat
  isToday: boolean;
  entry: HeatmapDayEntry;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface HeatmapWeekColumn {
  weekIndex: number;
  monthLabel: string | null;
  cells: Array<HeatmapCellModel | null>; // length 7 (Sun..Sat)
}

export interface HeatmapSummaryData {
  days: HeatmapCellModel[];
  weeks: HeatmapWeekColumn[];
  byKey: Map<string, HeatmapCellModel>;
  defaultDateKey: string;
  totalFocusMinutes: number;
  totalFocusHours: number;
  activeDays: number;
  avgActiveMinutes: number;
  totalTasksDone: number;
  totalQuizzesDone: number;
  totalVocabDone: number;
  totalHeatmapBreakages: number;
  peakDay: HeatmapCellModel | null;
}

export interface KpiMetricsData {
  totalNodes: number;
  masteredNodes: number;
  masteredNodesPct: number;
  avgMastery: number;
  totalFlashcards: number;
  reviewedFlashcards: number;
  reviewedFlashcardsPct: number;
  masteredFlashcards: number;
  totalDueFlashcards: number;
  vocabGoal: number;
  vocabTodayPct: number;
  recent7dFocusMinutes: number;
}

export interface ScorePoint {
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

export interface SubjectMasteryDatum {
  courseId: string;
  shortName: string;
  fullName: string;
  avgMastery: number;
  targetMastery: number;
  nodeCount: number;
  masteredCount: number;
  unresolvedMistakes: number;
}

export interface MistakeTagDatum {
  tag: MistakeErrorTag;
  count: number;
  unresolvedCount: number;
  resolvedCount: number;
  sharePct: number;
}

export interface TimelineEntry {
  id: string;
  kind: 'breakage' | 'distraction';
  timestamp: string;
  tsMs: number;
  breakage?: BreakageLog;
  distraction?: DistractionLog;
}

export interface AnalyticsPalette {
  gridStroke: string;
  axisLine: string;
  tickPrimary: string;
  tickSecondary: string;
  tickMuted: string;
  accent: string;
  accentSoft: string;
  accentGradStart: string;
  accentGradEnd: string;
  warn: string;
  danger: string;
  sage: string;
  slate: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  tooltipMuted: string;
  radarFill: string;
  heatmap: Array<{ bg: string; border: string }>;
  mistakeColors: string[];
}
