import type React from 'react';
import {
  BookOpen,
  Bug,
  PencilSimple,
  Repeat,
} from '@phosphor-icons/react';
import { formatDateKey } from '../../../services/planner';
import type {
  Course,
  DailyContractConfig,
  FocusSessionState,
  HeatmapDayEntry,
  KnowledgeNode,
  MemoryRescueSummary,
  StudyStage,
  StudyTask,
  SupervisionLevel,
  TaskCategory,
  ThemeMode,
  WindowClassification,
} from '../../../types';
import type { Heatmap14DayItem, NextBestActionItem } from './types';

export const CATEGORY_META: Record<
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

export const STAGE_OPTIONS: Array<{ key: StudyStage; label: string; hint: string }> = [
  { key: 'foundation', label: '基础', hint: '数二+英一主攻夯实' },
  { key: 'reinforcement', label: '强化', hint: '真题专题与专业课提速' },
  { key: 'sprint', label: '冲刺', hint: '全真模考与政治冲刺' },
];

export const SUPERVISION_RANK: Record<SupervisionLevel, number> = {
  gentle: 1,
  focus: 2,
  exam_lock: 3,
};

export const SUPERVISION_SHORT_NAME: Record<SupervisionLevel, string> = {
  gentle: 'Lv.1 温和提醒',
  focus: 'Lv.2 专注拦截',
  exam_lock: 'Lv.3 随堂考解锁',
};

export const SUPERVISION_LEVEL_OPTIONS: Array<{
  level: SupervisionLevel;
  short: string;
}> = [
  { level: 'gentle', short: 'Lv.1 温和' },
  { level: 'focus', short: 'Lv.2 拦截' },
  { level: 'exam_lock', short: 'Lv.3 随堂考解锁' },
];

export const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function getGreetingByHour(hour: number): string {
  if (hour < 6) return '凌晨静学好';
  if (hour < 11) return '早安';
  if (hour < 14) return '午间好';
  if (hour < 19) return '下午好';
  return '晚间自习好';
}

export function getSecondsUntilEndOfDay(now: Date): number {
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

export function formatHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getDaysUntilWeeklyExam(targetWeekday: number, now: Date): number {
  const current = now.getDay();
  return (targetWeekday - current + 7) % 7;
}

export function getDaysUntilMonthlyExam(targetDay: number, now: Date): number {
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

export function getClassificationBadge(cls: WindowClassification): {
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

export function formatIdleDuration(totalSeconds: number): string {
  const safe = Math.max(
    0,
    Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0)
  );
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins <= 0) return `${secs} 秒`;
  return secs > 0 ? `${mins} 分 ${secs} 秒` : `${mins} 分钟`;
}

export function buildHeatmap14Days(
  heatmapHistory: Record<string, HeatmapDayEntry> | undefined,
  now: Date
): Heatmap14DayItem[] {
  const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const items: Heatmap14DayItem[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const d = new Date(todayDate);
    d.setDate(todayDate.getDate() - offset);
    const key = formatDateKey(d);
    const entry = heatmapHistory?.[key];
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
}

export function getHeatmapTileColor(
  level: 0 | 1 | 2 | 3 | 4,
  theme: ThemeMode
): string {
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
}

export function computeNextBestActions(params: {
  focus: FocusSessionState;
  memoryRescueItems: MemoryRescueSummary;
  dailyContract: DailyContractConfig;
  morningContractDone: boolean;
  vocabReviewedToday: number;
  todayTasks: StudyTask[];
  courses: Course[];
  nodes: KnowledgeNode[];
  courseMap: Map<string, Course>;
  nodeMap: Map<string, KnowledgeNode>;
  pomodoroMinutes: number;
}): NextBestActionItem[] {
  const {
    focus,
    memoryRescueItems,
    dailyContract,
    morningContractDone,
    vocabReviewedToday,
    todayTasks,
    courses,
    nodes,
    courseMap,
    nodeMap,
    pomodoroMinutes,
  } = params;

  const defaultMins = Math.max(15, Math.round(pomodoroMinutes || 45));
  const candidates: NextBestActionItem[] = [];

  // 1. Active running focus task (highest priority)
  if (focus.isActive) {
    const course = focus.courseId ? courseMap.get(focus.courseId) : undefined;
    const node = focus.nodeId ? nodeMap.get(focus.nodeId) : undefined;
    const remainMins = Math.max(
      1,
      Math.ceil(Math.max(0, focus.targetMinutes * 60 - focus.elapsedSeconds) / 60)
    );
    candidates.push({
      id: `active-${focus.taskId || focus.nodeId || 'session'}`,
      kind: 'active_focus',
      priorityBadge: focus.isPaused ? '专注已暂停 · 优先续接' : '正在沉浸专注',
      subject: course?.shortName || '28 考研专注',
      subjectColor: course?.color,
      title: focus.taskTitle || '当前专注任务',
      goal: node
        ? `${node.chapter} · ${node.title}`
        : `本节目标 ${focus.targetMinutes} 分钟番茄专注`,
      estimatedMinutes: remainMins,
      rationale: focus.isPaused
        ? `当前任务已专注 ${formatMMSS(focus.elapsedSeconds)}，继续完成剩余 ${remainMins} 分钟即可无缝衔接随堂检验。`
        : `专注计时进行中（已专注 ${formatMMSS(focus.elapsedSeconds)} / ${focus.targetMinutes} 分钟），保持连续心流直至本节达标。`,
      taskId: focus.taskId ?? undefined,
      courseId: focus.courseId ?? undefined,
      nodeId: focus.nodeId ?? undefined,
    });
  }

  // 2. FSRS critical memory rescue
  if (memoryRescueItems.totalCount > 0) {
    const topNode = memoryRescueItems.nodes[0];
    const topCard = memoryRescueItems.flashcards[0];
    const rescueCourse = topNode
      ? courseMap.get(topNode.courseId)
      : topCard
        ? courseMap.get(topCard.courseId)
        : undefined;
    const lowestPct = Number.isFinite(memoryRescueItems.lowestRetention)
      ? Math.max(0, Math.min(100, Math.round(memoryRescueItems.lowestRetention)))
      : 0;
    const thresholdPct = Math.max(
      40,
      Math.min(95, dailyContract.memoryRescueThreshold || 70)
    );

    candidates.push({
      id: `rescue-${topNode?.id || topCard?.id || 'fsrs'}`,
      kind: 'memory_rescue',
      priorityBadge: 'FSRS 临界遗忘抢救',
      subject: rescueCourse?.shortName || 'FSRS 记忆曲线',
      subjectColor: rescueCourse?.color,
      title: topNode
        ? topNode.title
        : `抢救 ${memoryRescueItems.totalCount} 项临界遗忘记忆单元`,
      goal: topNode
        ? `${topNode.chapter} · 另有 ${Math.max(0, memoryRescueItems.totalCount - 1)} 项待抢救`
        : `${memoryRescueItems.nodes.length} 个知识点 · ${memoryRescueItems.flashcards.length} 张闪卡跌破警戒线`,
      estimatedMinutes: Math.max(10, Math.min(30, topNode?.estimatedMinutes ?? 15)),
      rationale: `当前最低记忆保持率已降至 ${lowestPct}%（低于 ${thresholdPct}% 警戒线），此刻抢救比遗忘后重学节省 3 倍时间。`,
      courseId: rescueCourse?.id,
      nodeId: topNode?.id,
    });
  }

  // 3. Unfulfilled morning vocab contract
  if (dailyContract.enableMorningVocab && !morningContractDone) {
    const targetWords = Math.max(1, dailyContract.morningVocabTarget || 15);
    const remainingWords = Math.max(
      1,
      targetWords - Math.max(0, vocabReviewedToday)
    );
    const engCourse =
      courses.find((c) => c.category === 'kaoyan_english') ||
      courseMap.get('course-eng1');

    candidates.push({
      id: 'morning-vocab-contract',
      kind: 'morning_vocab',
      priorityBadge: '今日背词',
      subject: engCourse?.shortName || '考研英语一',
      subjectColor: engCourse?.color,
      title: `今天再复习 ${remainingWords} 个单词`,
      goal: `今日目标 ${vocabReviewedToday} / ${targetWords} 词 · 高频词群与真题熟词僻义`,
      estimatedMinutes: Math.max(
        10,
        Math.min(25, Math.ceil(remainingWords * 0.8))
      ),
      rationale: '先回想词义，再翻面核对。忘记的词会优先安排复习。',
      courseId: engCourse?.id,
    });
  }

  // 4. Top pending scheduled tasks (in_progress -> pending, sorted by priority)
  const pendingTasks = todayTasks
    .filter(
      (t) =>
        (t.status === 'pending' || t.status === 'in_progress') &&
        !(focus.isActive && focus.taskId === t.id)
    )
    .sort((a, b) => {
      const rank = (s: string) => (s === 'in_progress' ? 0 : 1);
      if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
      if (a.priority !== b.priority) return a.priority - b.priority;
      return b.plannedMinutes - a.plannedMinutes;
    });

  for (const task of pendingTasks.slice(0, 3)) {
    const course = courseMap.get(task.courseId);
    const node = nodeMap.get(task.nodeId);
    const catLabel = CATEGORY_META[task.category]?.label || '核心任务';
    const masteryText = node ? `当前掌握度 ${node.mastery}%` : '按今日排期推进';
    candidates.push({
      id: `task-${task.id}`,
      kind: 'pending_task',
      priorityBadge: `今日首选 · ${catLabel}`,
      subject: course?.shortName || '28 考研',
      subjectColor: course?.color,
      title: task.title,
      goal: node
        ? `${node.chapter} · ${node.title}`
        : task.description || `计划投入 ${task.plannedMinutes || defaultMins} 分钟`,
      estimatedMinutes: Math.max(15, Math.round(task.plannedMinutes || defaultMins)),
      rationale: `按今日排期优先级位列前列（${catLabel} · ${masteryText}），专注完成后可直接进入随堂验收闭环。`,
      taskId: task.id,
      courseId: task.courseId,
      nodeId: task.nodeId,
    });
  }

  // 5. Recommended subject drill (guaranteed fallback)
  const prioritizedCourses = [...courses].sort(
    (a, b) => (b.weight || 1) - (a.weight || 1)
  );
  const fallbackCourse = prioritizedCourses[0];
  const fallbackNodes = fallbackCourse
    ? nodes
        .filter((n) => n.courseId === fallbackCourse.id)
        .sort((a, b) => a.mastery - b.mastery)
    : [...nodes].sort((a, b) => a.mastery - b.mastery);
  const fallbackNode = fallbackNodes[0];

  candidates.push({
    id: `drill-${fallbackNode?.id || fallbackCourse?.id || 'default'}`,
    kind: 'recommended_drill',
    priorityBadge: '推荐专题精练',
    subject: fallbackCourse?.shortName || '考研数学二',
    subjectColor: fallbackCourse?.color,
    title: fallbackNode
      ? `精练「${fallbackNode.title}」`
      : `${fallbackCourse?.shortName || '考研核心科目'} 沉浸专题训练`,
    goal: fallbackNode
      ? `${fallbackNode.chapter} · 当前掌握度 ${fallbackNode.mastery}%`
      : '高权重核心考点突破与真题巩固',
    estimatedMinutes: Math.max(
      20,
      Math.round(fallbackNode?.estimatedMinutes || defaultMins)
    ),
    rationale: fallbackNode
      ? `「${fallbackCourse?.shortName || '主攻科目'}」是当前阶段高权重学科，优先攻克薄弱节点（掌握度 ${fallbackNode.mastery}%）可稳定拉升模考上限。`
      : `当前待办已清空，开启一轮 ${defaultMins} 分钟深度番茄专注，巩固核心题型与笔记复盘。`,
    courseId: fallbackCourse?.id,
    nodeId: fallbackNode?.id,
  });

  return candidates;
}
