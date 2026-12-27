import type {
  Course,
  ExamReport,
  KnowledgeNode,
  MistakeItem,
  StudyAppState,
  StudyStage,
  StudyTask,
  SupervisionConfig,
  TaskCategory,
  WorkloadMetrics,
} from '../types';
import { calculateRetrievability, isNodeDue } from './fsrs';

export const STUDY_STAGE_META: Record<
  StudyStage,
  { label: string; shortLabel: string; focusHint: string; periodHint: string }
> = {
  foundation: {
    label: '基础夯实阶段',
    shortLabel: '基础',
    focusHint: '数学二 + 英语一双核主攻，南大专业课轻量熟悉，政治占位不抢时',
    periodHint: '2026.12 - 2027.06',
  },
  reinforcement: {
    label: '暑期强化阶段',
    shortLabel: '强化',
    focusHint: '数二刷题提速 + 英一真题精研 + 南大生物学专业课全面提权，政治启动',
    periodHint: '2027.07 - 2027.09',
  },
  sprint: {
    label: '全科冲刺阶段',
    shortLabel: '冲刺',
    focusHint: '真题套卷限时模考 + 南大专业课背诵输出 + 政治肖四/肖八密集抢分',
    periodHint: '2027.10 - 2027.12',
  },
};

export const STAGE_SUBJECT_SHARES: Record<
  StudyStage,
  {
    kaoyan_math: number;
    kaoyan_english: number;
    kaoyan_major: number;
    kaoyan_politics: number;
  }
> = {
  // 基础阶段：数二 45% + 英一 35% + 南大生物 15% + 政治 5%
  foundation: {
    kaoyan_math: 0.45,
    kaoyan_english: 0.35,
    kaoyan_major: 0.15,
    kaoyan_politics: 0.05,
  },
  // 强化阶段：数二 35% + 英一 25% + 南大生物 25% + 政治 15%
  reinforcement: {
    kaoyan_math: 0.35,
    kaoyan_english: 0.25,
    kaoyan_major: 0.25,
    kaoyan_politics: 0.15,
  },
  // 冲刺阶段：全科均衡套卷与错题重攻
  sprint: {
    kaoyan_math: 0.28,
    kaoyan_english: 0.20,
    kaoyan_major: 0.28,
    kaoyan_politics: 0.24,
  },
};

const STAGE_CATEGORY_WEIGHTS: Record<
  StudyStage,
  {
    kaoyan_math: { weight: number; dailyMinutes: number };
    kaoyan_english: { weight: number; dailyMinutes: number };
    kaoyan_major: { weight: number; dailyMinutes: number };
    kaoyan_politics: { weight: number; dailyMinutes: number };
  }
> = {
  foundation: {
    kaoyan_math: { weight: 1.5, dailyMinutes: 110 },
    kaoyan_english: { weight: 1.35, dailyMinutes: 85 },
    kaoyan_major: { weight: 0.8, dailyMinutes: 35 },
    kaoyan_politics: { weight: 0.4, dailyMinutes: 15 },
  },
  reinforcement: {
    kaoyan_math: { weight: 1.4, dailyMinutes: 105 },
    kaoyan_english: { weight: 1.15, dailyMinutes: 75 },
    kaoyan_major: { weight: 1.25, dailyMinutes: 75 },
    kaoyan_politics: { weight: 0.9, dailyMinutes: 45 },
  },
  sprint: {
    kaoyan_math: { weight: 1.3, dailyMinutes: 85 },
    kaoyan_english: { weight: 1.05, dailyMinutes: 60 },
    kaoyan_major: { weight: 1.35, dailyMinutes: 85 },
    kaoyan_politics: { weight: 1.25, dailyMinutes: 70 },
  },
};

/**
 * Rebalance Kaoyan course weights & recommended daily minutes when switching between
 * foundation / reinforcement / sprint stages.
 */
export function applyStageCourseWeights(
  courses: Course[],
  stage: StudyStage
): Course[] {
  const table = STAGE_CATEGORY_WEIGHTS[stage];
  return courses.map((course) => {
    if (course.category === 'kaoyan_math' || course.id === 'course-math2') {
      return { ...course, ...table.kaoyan_math };
    }
    if (course.category === 'kaoyan_english' || course.id === 'course-eng1') {
      return { ...course, ...table.kaoyan_english };
    }
    if (course.category === 'kaoyan_major' || course.id === 'course-nju-bio') {
      return { ...course, ...table.kaoyan_major };
    }
    if (course.category === 'kaoyan_politics' || course.id === 'course-politics') {
      return { ...course, ...table.kaoyan_politics };
    }
    return course;
  });
}

export function formatDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getVocabReviewedForDate(state: StudyAppState, dateKey: string): number {
  const recorded = state.heatmapHistory[dateKey]?.vocabDone;
  if (recorded != null) return recorded;
  // Legacy profiles may only have the counter from the day they were saved.
  return formatDateKey(new Date(state.lastSyncedAt)) === dateKey ? state.vocabReviewedToday : 0;
}

export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return formatDateKey(dt);
}

export function daysBetween(fromDateKey: string, toDateKey: string): number {
  const [y1, m1, d1] = fromDateKey.split('-').map(Number);
  const [y2, m2, d2] = toDateKey.split('-').map(Number);
  const a = new Date(y1, (m1 || 1) - 1, d1 || 1).getTime();
  const b = new Date(y2, (m2 || 1) - 1, d2 || 1).getTime();
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

function makeTaskId(prefix = 'task'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function getDayShortLabel(dateKey: string, todayKey: string): string {
  if (dateKey === todayKey) return '今天';
  if (dateKey === addDays(todayKey, 1)) return '明天';
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return `${m}/${d} ${WEEKDAY_LABELS[dt.getDay()]}`;
}

function createSlotAllocator(tasks: StudyTask[]) {
  // Budget totals cannot locate a free interval when a day already has fixed appointments.
  type Interval = [start: number, end: number];
  const breaks: Interval[] = [[12 * 60, 14 * 60], [17 * 60 + 30, 19 * 60]];
  const occupied = new Map<string, Interval[]>();
  for (const task of tasks) {
    if (task.status === 'skipped' || !task.scheduledSlot) continue;
    const match = /^(\d\d):(\d\d)-(\d\d):(\d\d)$/.exec(task.scheduledSlot);
    if (!match) continue;
    const [, h1, m1, h2, m2] = match.map(Number);
    const start = h1 * 60 + m1;
    const end = h2 * 60 + m2;
    if (end <= start || h2 >= 24 || m1 >= 60 || m2 >= 60) continue;
    const day = occupied.get(task.date) ?? [...breaks];
    day.push([start, end]);
    occupied.set(task.date, day);
  }

  const fmt = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  return (date: string, duration: number): string | undefined => {
    const day = occupied.get(date) ?? [...breaks];
    let start = 8 * 60 + 30;
    for (const [from, to] of day.sort((a, b) => a[0] - b[0])) {
      if (start + duration <= from) break;
      start = Math.max(start, to);
    }
    const end = start + duration;
    if (end > 22 * 60 + 30) return undefined;
    day.push([start, end]);
    occupied.set(date, day);
    return `${fmt(start)}-${fmt(end)}`;
  };
}

export function calculateWorkloadMetrics(
  tasks: StudyTask[],
  nodes: KnowledgeNode[],
  mistakes: MistakeItem[],
  budgetMinutes: number,
  dateKey: string = formatDateKey()
): WorkloadMetrics {
  const byCategory: WorkloadMetrics['byCategory'] = {
    new_learn: { count: 0, minutes: 0, completed: 0 },
    review: { count: 0, minutes: 0, completed: 0 },
    practice: { count: 0, minutes: 0, completed: 0 },
    mistake: { count: 0, minutes: 0, completed: 0 },
  };

  let plannedMinutes = 0;
  let completedMinutes = 0;
  let overdueCount = 0;

  for (const task of tasks) {
    if (
      task.status === 'overdue' ||
      (task.date < dateKey && task.status !== 'completed' && task.status !== 'skipped')
    ) {
      overdueCount += 1;
    }
    if (task.date !== dateKey || task.status === 'skipped') continue;

    plannedMinutes += task.plannedMinutes;
    byCategory[task.category].count += 1;
    byCategory[task.category].minutes += task.plannedMinutes;

    if (task.status === 'completed') {
      completedMinutes += task.actualMinutes || task.plannedMinutes;
      byCategory[task.category].completed += 1;
    }
  }

  const now = new Date();
  const dueReviewCount = nodes.filter((n) => isNodeDue(n, now)).length;
  const unresolvedMistakeCount = mistakes.filter((m) => !m.resolved).length;
  const remainingMinutes = Math.max(0, plannedMinutes - completedMinutes);
  const utilizationPct =
    budgetMinutes > 0 ? Math.round((plannedMinutes / budgetMinutes) * 100) : 0;

  return {
    date: dateKey,
    budgetMinutes,
    plannedMinutes,
    completedMinutes,
    remainingMinutes,
    overdueCount,
    dueReviewCount,
    unresolvedMistakeCount,
    utilizationPct,
    byCategory,
  };
}

export interface DayWorkloadItem {
  date: string;
  label: string;
  plannedMinutes: number;
  completedMinutes: number;
  budgetMinutes: number;
  overloaded: boolean;
  taskCount: number;
}

export function getSevenDayWorkload(
  tasks: StudyTask[],
  budgetMinutes: number,
  startDate: string = formatDateKey()
): DayWorkloadItem[] {
  const result: DayWorkloadItem[] = [];
  for (let i = 0; i < 7; i += 1) {
    const date = addDays(startDate, i);
    const dayTasks = tasks.filter(
      (t) => t.date === date && t.status !== 'skipped'
    );
    const plannedMinutes = dayTasks.reduce((sum, t) => sum + t.plannedMinutes, 0);
    const completedMinutes = dayTasks
      .filter((t) => t.status === 'completed')
      .reduce((sum, t) => sum + (t.actualMinutes || t.plannedMinutes), 0);

    result.push({
      date,
      label: getDayShortLabel(date, startDate),
      plannedMinutes,
      completedMinutes,
      budgetMinutes,
      overloaded: plannedMinutes > budgetMinutes,
      taskCount: dayTasks.length,
    });
  }
  return result;
}

/**
 * Automatically schedule new learning, FSRS reviews, practice drills, and mistake remediation
 * across a rolling horizon while strictly respecting dailyBudgetMinutes and Kaoyan stage weights.
 */
export function generateDailySchedule(
  courses: Course[],
  nodes: KnowledgeNode[],
  mistakes: MistakeItem[],
  existingTasks: StudyTask[],
  config: SupervisionConfig,
  startDate: string = formatDateKey(),
  horizonDays = 7,
  studyStage: StudyStage = 'foundation'
): { tasks: StudyTask[]; addedCount: number; summary: string } {
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const tasks = [...existingTasks];
  const reserveSlot = createSlotAllocator(existingTasks);
  const budget = Math.max(60, config.dailyBudgetMinutes || 240);

  const dayMinutesMap = new Map<string, number>();
  const existingKeys = new Set<string>();

  for (const t of tasks) {
    if (t.status === 'skipped') continue;
    existingKeys.add(`${t.date}|${t.nodeId}|${t.category}`);
    dayMinutesMap.set(t.date, (dayMinutesMap.get(t.date) ?? 0) + t.plannedMinutes);
  }

  const now = new Date();
  const candidates: Array<{
    preferredDayOffset: number;
    category: TaskCategory;
    node: KnowledgeNode;
    minutes: number;
    priority: 1 | 2 | 3;
    score: number;
    title: string;
    description: string;
  }> = [];

  // Helper: map course to Kaoyan subject share bucket and compute stage multiplier
  const getSubjectBucket = (
    course?: Course
  ): 'kaoyan_math' | 'kaoyan_english' | 'kaoyan_major' | 'kaoyan_politics' | 'other' => {
    if (!course) return 'other';
    if (course.category === 'kaoyan_math' || course.id === 'course-math2') return 'kaoyan_math';
    if (course.category === 'kaoyan_english' || course.id === 'course-eng1') return 'kaoyan_english';
    if (course.category === 'kaoyan_major' || course.id === 'course-nju-bio') return 'kaoyan_major';
    if (course.category === 'kaoyan_politics' || course.id === 'course-politics') return 'kaoyan_politics';
    return 'other';
  };

  const shares = STAGE_SUBJECT_SHARES[studyStage];
  const stageMultiplier = (course?: Course, category?: TaskCategory): number => {
    const bucket = getSubjectBucket(course);
    let base = 1.0;
    if (bucket !== 'other') {
      // Scale share (0.05..0.45) around balanced 0.25 baseline
      base = 0.45 + shares[bucket] * 2.4;
    }
    if (studyStage === 'sprint' && (category === 'mistake' || category === 'practice')) {
      base *= 1.32;
    }
    return base;
  };

  // 1) Unresolved mistakes -> mistake category
  const unresolvedByNode = new Map<string, MistakeItem[]>();
  for (const m of mistakes) {
    if (m.resolved) continue;
    const list = unresolvedByNode.get(m.nodeId) ?? [];
    list.push(m);
    unresolvedByNode.set(m.nodeId, list);
  }

  for (const [nodeId, mList] of unresolvedByNode.entries()) {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) continue;
    const course = courseMap.get(node.courseId);
    const mult = stageMultiplier(course, 'mistake');
    candidates.push({
      preferredDayOffset: 0,
      category: 'mistake',
      node,
      minutes: Math.min(35, Math.max(15, mList.length * 14)),
      priority: 1,
      score: (105 + mList.length * 12 + (course?.weight ?? 1) * 20) * mult,
      title: `错题攻克：${node.title}`,
      description: `包含 ${mList.length} 道待清零错题，针对「${mList[0].errorTag}」进行变式复测。`,
    });
  }

  // 2) Due FSRS nodes -> review category
  for (const node of nodes) {
    const course = courseMap.get(node.courseId);
    const weight = course?.weight ?? 1.0;
    const bucket = getSubjectBucket(course);
    const isLowStagePlaceholder =
      studyStage === 'foundation' && bucket === 'kaoyan_politics';

    const reviewDateKey = formatDateKey(new Date(node.fsrs.nextReviewAt));
    const offset = Math.max(0, daysBetween(startDate, reviewDateKey));
    const retrievability = calculateRetrievability(node.fsrs, now);

    if (offset < horizonDays && (!isLowStagePlaceholder || offset >= 3)) {
      const mult = stageMultiplier(course, 'review');
      candidates.push({
        preferredDayOffset: isLowStagePlaceholder ? Math.max(3, offset) : offset,
        category: 'review',
        node,
        minutes: isLowStagePlaceholder
          ? 15
          : Math.max(20, Math.min(35, Math.round(node.estimatedMinutes * 0.72))),
        priority: offset === 0 && !isLowStagePlaceholder ? 1 : 2,
        score: ((1 - retrievability) * 80 + weight * 24 + (offset === 0 ? 25 : 0)) * mult,
        title: `FSRS 间隔复习：${node.title}`,
        description: `当前记忆保留率约 ${Math.round(retrievability * 100)}%，按 FSRS 遗忘曲线精准加固。`,
      });
    }

    // 3) Low-mastery or new nodes -> new_learn & practice
    if (node.mastery < 85 || node.fsrs.state === 'new') {
      const urgencyBoost = course?.examDate
        ? Math.max(2, Math.min(25, Math.round(360 / Math.max(15, daysBetween(startDate, course.examDate)))))
        : 5;
      const learnMult = stageMultiplier(course, 'new_learn');
      const pracMult = stageMultiplier(course, 'practice');

      if (!isLowStagePlaceholder && (studyStage !== 'sprint' || node.mastery < 65)) {
        candidates.push({
          preferredDayOffset: node.fsrs.state === 'new' ? 0 : 1,
          category: 'new_learn',
          node,
          minutes: Math.max(25, Math.min(45, node.estimatedMinutes)),
          priority: node.mastery < 60 && weight >= 1.1 ? 1 : 2,
          score: ((100 - node.mastery) * 0.8 + weight * 28 + urgencyBoost) * learnMult,
          title: `新知精学：${node.title}`,
          description: `当前掌握度 ${node.mastery}%，完成核心推导/精读后立即触发随堂验真。`,
        });
      }

      if (!isLowStagePlaceholder || studyStage !== 'foundation') {
        candidates.push({
          preferredDayOffset: studyStage === 'sprint' ? 0 : 2,
          category: 'practice',
          node,
          minutes:
            bucket === 'kaoyan_math'
              ? 35
              : studyStage === 'sprint'
                ? 35
                : 25,
          priority: studyStage === 'sprint' || weight >= 1.2 ? 1 : 2,
          score:
            ((100 - node.mastery) * (studyStage === 'sprint' ? 0.95 : 0.65) + weight * 22) *
            pracMult,
          title: studyStage === 'sprint' ? `冲刺限时模考：${node.title}` : `随堂刷题：${node.title}`,
          description: `通过考研真题风格选择/演算/翻译题检验迁移能力，要求 ≥ ${config.passThreshold}% 达标。`,
        });
      } else {
        // Foundation politics lightweight review candidate so Politics hits its ~5% placeholder share
        candidates.push({
          preferredDayOffset: 2,
          category: 'review',
          node,
          minutes: 20,
          priority: 3,
          score: (60 + (100 - node.mastery) * 0.5) * learnMult,
          title: `基础轻读：${node.title}`,
          description: `基础阶段保持 5% 政治轻量占位熟悉，不挤压数二与英一黄金时段。`,
        });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  // Track per-subject allocated minutes across the rolling horizon so 38+ nodes honor exact stage shares:
  // Foundation: Math II 45% + Eng I 35% + NJU Bio 15% + Politics 5%
  // Reinforcement: Math II 35% + Eng I 25% + NJU Bio 25% + Politics 15%
  // Sprint: Math II 28% + Eng I 20% + NJU Bio 28% + Politics 24%
  const totalHorizonMinutes = budget * horizonDays;
  const subjectHorizonCap: Record<string, number> = {
    kaoyan_math: Math.round(totalHorizonMinutes * shares.kaoyan_math),
    kaoyan_english: Math.round(totalHorizonMinutes * shares.kaoyan_english),
    kaoyan_major: Math.round(totalHorizonMinutes * shares.kaoyan_major),
    kaoyan_politics: Math.round(totalHorizonMinutes * shares.kaoyan_politics),
    other: Math.round(totalHorizonMinutes * 0.25),
  };

  const subjectAllocatedMinutes = new Map<string, number>();
  const endDate = addDays(startDate, horizonDays - 1);
  for (const t of tasks) {
    if (t.status === 'skipped' || t.date < startDate || t.date > endDate) continue;
    const b = getSubjectBucket(courseMap.get(t.courseId));
    subjectAllocatedMinutes.set(b, (subjectAllocatedMinutes.get(b) ?? 0) + t.plannedMinutes);
  }

  let addedCount = 0;

  // Two-pass placement: Pass 1 strictly honors stage subject shares so all 4 subjects receive target budget;
  // Pass 2 fills any remaining spare daily capacity with highest-priority candidates.
  for (let pass = 0; pass < 2; pass += 1) {
    for (const cand of candidates) {
      let alreadyInHorizon = false;
      for (let d = 0; d < horizonDays; d += 1) {
        const checkDate = addDays(startDate, d);
        if (existingKeys.has(`${checkDate}|${cand.node.id}|${cand.category}`)) {
          alreadyInHorizon = true;
          break;
        }
      }
      if (alreadyInHorizon) continue;

      const bucket = getSubjectBucket(courseMap.get(cand.node.courseId));
      const usedBySubject = subjectAllocatedMinutes.get(bucket) ?? 0;
      const capForSubject = subjectHorizonCap[bucket] ?? totalHorizonMinutes;
      if (pass === 0 && usedBySubject + cand.minutes > capForSubject + 15) {
        continue;
      }

      for (let d = cand.preferredDayOffset; d < horizonDays; d += 1) {
        const targetDate = addDays(startDate, d);
        const used = dayMinutesMap.get(targetDate) ?? 0;
        if (used + cand.minutes <= budget) {
          const scheduledSlot = reserveSlot(targetDate, cand.minutes);
          if (!scheduledSlot) continue;
          const newTask: StudyTask = {
            id: makeTaskId('plan'),
            date: targetDate,
            category: cand.category,
            status: 'pending',
            plannedMinutes: cand.minutes,
            actualMinutes: 0,
            courseId: cand.node.courseId,
            nodeId: cand.node.id,
            title: cand.title,
            description: cand.description,
            priority: cand.priority,
            scheduledSlot,
          };
          tasks.push(newTask);
          dayMinutesMap.set(targetDate, used + cand.minutes);
          subjectAllocatedMinutes.set(bucket, usedBySubject + cand.minutes);
          existingKeys.add(`${targetDate}|${cand.node.id}|${cand.category}`);
          addedCount += 1;
          break;
        }
      }
    }
  }

  const stageName = STUDY_STAGE_META[studyStage].label;
  const summary =
    addedCount > 0
      ? `已按「${stageName}」权重与每日 ${budget} 分钟预算，编排未来 ${horizonDays} 天共 ${addedCount} 项四类任务。`
      : `未来 ${horizonDays} 天任务已按「${stageName}」每日 ${budget} 分钟预算饱和排满，无需重复排课。`;

  return { tasks, addedCount, summary };
}

/**
 * Schedule initial tasks for newly added custom course nodes across upcoming days.
 */
export function scheduleCourseNodes(
  course: Course,
  newNodes: KnowledgeNode[],
  existingTasks: StudyTask[],
  budgetMinutes: number,
  startDate: string = formatDateKey()
): StudyTask[] {
  const budget = Math.max(60, budgetMinutes || 240);
  const reserveSlot = createSlotAllocator(existingTasks);
  const dayMinutesMap = new Map<string, number>();

  for (const t of existingTasks) {
    if (t.status === 'skipped') continue;
    dayMinutesMap.set(t.date, (dayMinutesMap.get(t.date) ?? 0) + t.plannedMinutes);
  }

  const created: StudyTask[] = [];
  let cursorDay = 0;

  for (let i = 0; i < newNodes.length; i += 1) {
    const node = newNodes[i];
    const learnMinutes = Math.max(20, Math.min(45, node.estimatedMinutes));

    let chosenDate = addDays(startDate, cursorDay);
    for (let offset = cursorDay; offset < cursorDay + 10; offset += 1) {
      const candidate = addDays(startDate, offset);
      const used = dayMinutesMap.get(candidate) ?? 0;
      if (used + learnMinutes <= budget || offset === cursorDay + 9) {
        chosenDate = candidate;
        cursorDay = offset;
        break;
      }
    }

    const usedOnLearnDay = dayMinutesMap.get(chosenDate) ?? 0;
    created.push({
      id: makeTaskId('custom-learn'),
      date: chosenDate,
      category: 'new_learn',
      status: 'pending',
      plannedMinutes: learnMinutes,
      actualMinutes: 0,
      courseId: course.id,
      nodeId: node.id,
      title: `新知精学：${node.title}`,
      description: `《${course.shortName}》自选考研大纲拆解节点 · ${node.chapter}`,
      priority: i === 0 ? 1 : 2,
      scheduledSlot: reserveSlot(chosenDate, learnMinutes),
    });
    dayMinutesMap.set(chosenDate, usedOnLearnDay + learnMinutes);

    if (i < 3) {
      const practiceDate = addDays(chosenDate, 1);
      const usedPractice = dayMinutesMap.get(practiceDate) ?? 0;
      created.push({
        id: makeTaskId('custom-prac'),
        date: practiceDate,
        category: 'practice',
        status: 'pending',
        plannedMinutes: 25,
        actualMinutes: 0,
        courseId: course.id,
        nodeId: node.id,
        title: `随堂刷题：${node.title}`,
        description: `巩固《${course.shortName}》核心考点，完成后自动更新 FSRS 记忆曲线。`,
        priority: 2,
        scheduledSlot: reserveSlot(practiceDate, 25),
      });
      dayMinutesMap.set(practiceDate, usedPractice + 25);
    }
  }

  return created;
}

/**
 * Roll over incomplete tasks from past dates / overdue state into today and upcoming days
 * without exceeding dailyBudgetMinutes whenever capacity allows.
 */
export function rescheduleOverdueTasks(
  tasks: StudyTask[],
  budgetMinutes: number,
  todayKey: string = formatDateKey()
): { tasks: StudyTask[]; movedCount: number; summary: string } {
  const budget = Math.max(60, budgetMinutes || 240);
  const overdueIds = new Set<string>();

  for (const t of tasks) {
    if (
      t.status === 'overdue' ||
      (t.date < todayKey && t.status !== 'completed' && t.status !== 'skipped')
    ) {
      overdueIds.add(t.id);
    }
  }

  if (overdueIds.size === 0) {
    return {
      tasks,
      movedCount: 0,
      summary: '当前没有逾期任务，28 考研节奏保持良好！',
    };
  }

  const dayLoad = new Map<string, number>();
  for (const t of tasks) {
    if (overdueIds.has(t.id) || t.status === 'skipped') continue;
    if (t.date >= todayKey) {
      dayLoad.set(t.date, (dayLoad.get(t.date) ?? 0) + t.plannedMinutes);
    }
  }

  const overdueList = tasks
    .filter((t) => overdueIds.has(t.id))
    .sort((a, b) => a.priority - b.priority || a.date.localeCompare(b.date));

  const reserveSlot = createSlotAllocator(tasks.filter((t) => !overdueIds.has(t.id)));
  const reassigned = new Map<string, { date: string; slot?: string; from: string }>();

  for (const item of overdueList) {
    let targetDate = todayKey;
    let placed = false;
    for (let offset = 0; offset < 7; offset += 1) {
      const candidate = addDays(todayKey, offset);
      const used = dayLoad.get(candidate) ?? 0;
      if (used + item.plannedMinutes <= budget) {
        targetDate = candidate;
        placed = true;
        break;
      }
    }
    if (!placed) {
      let bestDate = todayKey;
      let minLoad = Infinity;
      for (let offset = 0; offset < 3; offset += 1) {
        const candidate = addDays(todayKey, offset);
        const used = dayLoad.get(candidate) ?? 0;
        if (used < minLoad) {
          minLoad = used;
          bestDate = candidate;
        }
      }
      targetDate = bestDate;
    }

    const used = dayLoad.get(targetDate) ?? 0;
    reassigned.set(item.id, {
      date: targetDate,
      slot: reserveSlot(targetDate, item.plannedMinutes),
      from: item.rolledOverFrom || item.date,
    });
    dayLoad.set(targetDate, used + item.plannedMinutes);
  }

  const updatedTasks = tasks.map((t) => {
    const move = reassigned.get(t.id);
    if (!move) return t;
    return {
      ...t,
      date: move.date,
      status: 'pending' as const,
      scheduledSlot: move.slot,
      rolledOverFrom: move.from,
      title: t.title.replace(/^逾期(复习|刷题|错题|任务)：/, '顺延补学：'),
    };
  });

  const movedCount = overdueList.length;
  const targetDatesSummary = Array.from(
    new Set(Array.from(reassigned.values()).map((r) => getDayShortLabel(r.date, todayKey)))
  ).join('、');

  return {
    tasks: updatedTasks,
    movedCount,
    summary: `已将 ${movedCount} 项逾期任务平滑重排至 ${targetDatesSummary}，避开单日过载。`,
  };
}

/**
 * Post-exam adaptive rebalancing:
 * Raises priority weights of courses scoring below passThreshold and injects
 * targeted mistake/review remediation tasks for weak nodes over the next 3 days.
 */
export function rebalanceFromExamReport(
  report: ExamReport,
  courses: Course[],
  nodes: KnowledgeNode[],
  tasks: StudyTask[],
  budgetMinutes: number,
  todayKey: string = formatDateKey()
): { courses: Course[]; tasks: StudyTask[]; adjustments: string[] } {
  const adjustments: string[] = [];
  const breakdownMap = new Map(report.courseBreakdown.map((b) => [b.courseId, b]));

  const updatedCourses = courses.map((course) => {
    const item = breakdownMap.get(course.id);
    if (!item) return course;
    if (item.score < report.passThreshold) {
      const nextWeight = Number(Math.min(1.9, course.weight + 0.2).toFixed(2));
      adjustments.push(
        `《${course.shortName}》得分 ${item.score}%（低于 ${report.passThreshold}%），排期权重提升至 ${nextWeight}x`
      );
      return { ...course, weight: nextWeight };
    }
    if (item.score >= 92 && course.weight > 0.85) {
      const nextWeight = Number(Math.max(0.8, course.weight - 0.1).toFixed(2));
      adjustments.push(
        `《${course.shortName}》表现优异（${item.score}%），权重适度回调至 ${nextWeight}x 以匀出复习时间`
      );
      return { ...course, weight: nextWeight };
    }
    return course;
  });

  const budget = Math.max(60, budgetMinutes || 240);
  const dayLoad = new Map<string, number>();
  for (const t of tasks) {
    if (t.status === 'skipped') continue;
    dayLoad.set(t.date, (dayLoad.get(t.date) ?? 0) + t.plannedMinutes);
  }

  const nextTasks = [...tasks];
  const reserveSlot = createSlotAllocator(tasks);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  report.weakNodeIds.forEach((nodeId, index) => {
    const node = nodeMap.get(nodeId);
    if (!node) return;
    const duration = 30;
    let targetDate = addDays(todayKey, Math.min(2, index));
    for (let offset = 0; offset < 4; offset += 1) {
      const cand = addDays(todayKey, offset);
      if ((dayLoad.get(cand) ?? 0) + duration <= budget) {
        targetDate = cand;
        break;
      }
    }
    const used = dayLoad.get(targetDate) ?? 0;
    const exists = nextTasks.some(
      (t) =>
        t.date === targetDate &&
        t.nodeId === nodeId &&
        t.category === 'mistake' &&
        t.status !== 'completed'
    );
    if (!exists) {
      nextTasks.push({
        id: makeTaskId('rebal'),
        date: targetDate,
        category: 'mistake',
        status: 'pending',
        plannedMinutes: duration,
        actualMinutes: 0,
        courseId: node.courseId,
        nodeId: node.id,
        title: `考后定向攻坚：${node.title}`,
        description: `根据《${report.title}》薄弱诊断自动插入，完成后触发随堂复测。`,
        priority: 1,
        scheduledSlot: reserveSlot(targetDate, duration),
      });
      dayLoad.set(targetDate, used + duration);
      adjustments.push(
        `已于 ${getDayShortLabel(targetDate, todayKey)} 插入薄弱点定向任务：「${node.title}」（${duration} 分钟）`
      );
    }
  });

  if (adjustments.length === 0) {
    adjustments.push('本次测评各科均衡达标，维持现有 28 考研排期节奏并按 FSRS 曲线稳步推进。');
  }

  return {
    courses: updatedCourses,
    tasks: nextTasks,
    adjustments,
  };
}
