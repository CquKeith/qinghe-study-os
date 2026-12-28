import type { ActiveRoute, TaskCategory } from '../../../types';

export type DashboardNavigateFn = (
  route: ActiveRoute,
  opts?: {
    examTab?: 'after_class' | 'weekly' | 'monthly' | 'mistakes';
    courseId?: string;
  }
) => void;

export type CategoryFilter = 'all' | TaskCategory;

export type NextBestActionKind =
  | 'active_focus'
  | 'memory_rescue'
  | 'morning_vocab'
  | 'pending_task'
  | 'recommended_drill';

export interface NextBestActionItem {
  id: string;
  kind: NextBestActionKind;
  priorityBadge: string;
  subject: string;
  subjectColor?: string;
  title: string;
  goal: string;
  estimatedMinutes: number;
  rationale: string;
  taskId?: string;
  courseId?: string;
  nodeId?: string;
}

export interface Heatmap14DayItem {
  dateKey: string;
  shortLabel: string;
  focusMinutes: number;
  tasksDone: number;
  vocabDone: number;
  level: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
}

export interface WeeklyChartPoint {
  label: string;
  focusMinutes: number;
  distractionMinutes: number;
  targetMinutes: number;
}

export interface CourseMasterySummary {
  id: string;
  shortName: string;
  avg: number;
}

export interface CategoryTabItem {
  key: CategoryFilter;
  label: string;
  count: number;
}
