// ============================================================================
// 青禾学律 · QingHe StudyOS — AI Weekly Review Coach & Schedule Patch Engine
// v3.10.0: Deterministic 7-day diagnostic baseline + optional live AI polish +
// idempotent schedule patch apply & lossless one-click undo.
// ============================================================================

import type {
  Course,
  ExamReport,
  FullMockExamReport,
  KnowledgeNode,
  MistakeErrorTag,
  MistakeItem,
  Question,
  StudyAppState,
  StudyTask,
  TaskCategory,
  WeeklyCoachForgettingNode,
  WeeklyCoachMistakeDna,
  WeeklyCoachOvertimeNode,
  WeeklyCoachPatchTaskDraft,
  WeeklyCoachReport,
  WeeklyCoachSchedulePatch,
  WeeklyCoachUndoSnapshot,
} from '../../types';
import {
  getQuestionBenchmarkSec,
  sanitizeSeconds,
} from '../examTimingAnalytics';
import { calculateRetrievability } from '../fsrs';
import { inferMistakeReasonTag, MISTAKE_REASON_META } from '../mistakeDna';
import { addDays, formatDateKey } from '../planner';
import {
  formatActionableAiError,
  makeBuiltinAttribution,
  makeExternalAttribution,
} from './geminiModels';
import { stripMarkdownBold } from './offlineEngines';
import { invokeConfiguredProvider, stripJsonFence } from './providers';

const EMOJI_STRIP_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu;

const ERROR_TAG_ADVICE: Record<MistakeErrorTag, string> = {
  计算失误:
    '演草纸分栏书写并做边界特值验算，安排 15 分钟数二限时运算专练固化符号与系数精度。',
  思路卡壳:
    '按题型整理「题干触发词到第一步构造」速查卡，连续重练 2 道同源压轴变式题打通切入点。',
  公式忘背:
    '将高频泰勒/积分公式与南大生化代谢通路转入 FSRS 闪卡，连续 3 天早晚各 10 分钟盲写提取。',
  审题漏条件:
    '建立「先圈定义域、重根次数、否定词与实验对照条件，再列式作答」双步核验习惯。',
  长难句拆解:
    '英语一真题每日精拆 3 句：先划主谓宾主干，再剥离倒装与非谓语修饰并对照译文复盘。',
  词汇辨析:
    '聚焦考研英一高频熟词僻义与近义动词辨析，放回真题原句语境执行 FSRS 间隔复习。',
  概念混淆:
    '用费曼 3 句话对比易混定理或生化机制的前提边界与反例，再刷 2 道概念辨析题闭环验收。',
  粗心大意:
    '交卷前固定预留 5 分钟核查单位、正负号与选项抄录，消除非知识性失分。',
  推导缺步:
    '对照考研阅卷采分点逐行补齐中间关键等式与必要前提，避免解答题跳步被扣过程分。',
  记忆模糊:
    '缩短对应考点 FSRS 间隔并加入睡前 10 分钟主动回忆复述，把模糊印象转为稳定提取。',
};

const CORE_COURSE_PRIORITY = [
  'course-math2',
  'course-eng1',
  'course-nju-bio',
  'course-politics',
];

const DEFAULT_SLOT_STARTS_MIN = [
  8 * 60 + 30,
  10 * 60 + 15,
  14 * 60,
  15 * 60 + 45,
  19 * 60,
  20 * 60 + 30,
];

function safeNum(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return value;
}

function clamp(value: number, min: number, max: number): number {
  const safe = safeNum(value, min);
  return Math.max(min, Math.min(max, safe));
}

function roundTo(value: number, digits = 2): number {
  const safe = safeNum(value, 0);
  const factor = Math.pow(10, digits);
  return Math.round(safe * factor) / factor;
}

export function sanitizeCoachText(raw: string): string {
  return stripMarkdownBold(String(raw || ''))
    .replace(/\*\*/g, '')
    .replace(EMOJI_STRIP_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function stableShortHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(6, '0').slice(0, 6);
}

function extractDateKey(isoOrDate?: string): string | null {
  if (!isoOrDate || typeof isoOrDate !== 'string') return null;
  const trimmed = isoOrDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatDateKey(parsed);
}

function isTaskOverdue(task: StudyTask, todayKey: string): boolean {
  if (task.status === 'completed' || task.status === 'skipped') return false;
  if (task.status === 'overdue') return true;
  return (
    task.date < todayKey &&
    (task.status === 'pending' || task.status === 'in_progress')
  );
}

function formatSlotFromMinutes(startMin: number, durationMin: number): string {
  const clampedStart = clamp(Math.round(startMin), 6 * 60, 22 * 60 + 30);
  const clampedEnd = clamp(
    clampedStart + Math.max(15, Math.round(durationMin)),
    clampedStart + 15,
    23 * 60 + 30
  );
  const fmt = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return `${fmt(clampedStart)}-${fmt(clampedEnd)}`;
}

function allocateSlotForDate(
  dateKey: string,
  durationMin: number,
  usedSlotsByDate: Map<string, Set<string>>
): string {
  const used = usedSlotsByDate.get(dateKey) ?? new Set<string>();
  usedSlotsByDate.set(dateKey, used);

  for (const startMin of DEFAULT_SLOT_STARTS_MIN) {
    const candidate = formatSlotFromMinutes(startMin, durationMin);
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  const fallback = formatSlotFromMinutes(
    21 * 60 + Math.min(60, used.size * 15),
    durationMin
  );
  used.add(fallback);
  return fallback;
}

function getCourseLabel(course: Course | undefined, fallbackId: string): string {
  if (!course) return fallbackId || '考研综合';
  return sanitizeCoachText(course.shortName || course.name || course.id);
}

function getAdviceForErrorTag(tag: string, sampleMistake?: MistakeItem): string {
  if (tag in ERROR_TAG_ADVICE) {
    return ERROR_TAG_ADVICE[tag as MistakeErrorTag];
  }
  const inferred = inferMistakeReasonTag(
    sampleMistake ?? { errorTag: tag as MistakeErrorTag }
  );
  return sanitizeCoachText(MISTAKE_REASON_META[inferred].prescription);
}

function computeRoundedPercentages(counts: number[]): number[] {
  const total = counts.reduce((sum, c) => sum + Math.max(0, c), 0);
  if (total <= 0) return counts.map(() => 0);

  const exact = counts.map((c) => (Math.max(0, c) / total) * 100);
  const floored = exact.map((v) => Math.floor(v));
  let remainder = 100 - floored.reduce((sum, v) => sum + v, 0);

  const order = exact
    .map((val, idx) => ({ idx, frac: val - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    floored[order[i].idx] += 1;
    remainder -= 1;
  }

  return floored;
}

interface TimingSampleAccumulator {
  nodeId: string;
  totalActualSec: number;
  totalExpectedSec: number;
  sampleCount: number;
  explicitWrongCount: number;
}

function collectQuestionTimings(
  state: StudyAppState,
  windowDateSet: Set<string>,
  questionById: Map<string, Question>,
  nodeById: Map<string, KnowledgeNode>
): Map<string, TimingSampleAccumulator> {
  const recentAcc = new Map<string, TimingSampleAccumulator>();
  const allAcc = new Map<string, TimingSampleAccumulator>();

  const addTimingMap = (
    target: Map<string, TimingSampleAccumulator>,
    timings: Record<string, number> | undefined,
    wrongQuestionIds?: Set<string>
  ) => {
    if (!timings || typeof timings !== 'object') return;
    for (const [qId, rawSec] of Object.entries(timings)) {
      const sec = sanitizeSeconds(rawSec);
      if (sec <= 0) continue;
      const q = questionById.get(qId);
      if (!q || !nodeById.has(q.nodeId)) continue;
      const expectedSec = Math.max(30, getQuestionBenchmarkSec(q));
      const existing = target.get(q.nodeId) ?? {
        nodeId: q.nodeId,
        totalActualSec: 0,
        totalExpectedSec: 0,
        sampleCount: 0,
        explicitWrongCount: 0,
      };
      existing.totalActualSec += sec;
      existing.totalExpectedSec += expectedSec;
      existing.sampleCount += 1;
      if (wrongQuestionIds?.has(qId)) {
        existing.explicitWrongCount += 1;
      }
      target.set(q.nodeId, existing);
    }
  };

  const mistakeQuestionIds = new Set(
    (state.mistakes || []).filter((m) => !m.resolved).map((m) => m.questionId)
  );

  for (const report of state.examReports || []) {
    const rDate = extractDateKey(report.date) ?? extractDateKey(report.createdAt);
    const inWindow = Boolean(rDate && windowDateSet.has(rDate));
    addTimingMap(allAcc, report.questionTimeSpentSec, mistakeQuestionIds);
    if (inWindow) {
      addTimingMap(recentAcc, report.questionTimeSpentSec, mistakeQuestionIds);
    }
  }

  for (const mock of state.fullMockReports || []) {
    const mDate = extractDateKey(mock.completedAt);
    const inWindow = Boolean(mDate && windowDateSet.has(mDate));
    addTimingMap(allAcc, mock.questionTimeSpentSec, mistakeQuestionIds);
    if (inWindow) {
      addTimingMap(recentAcc, mock.questionTimeSpentSec, mistakeQuestionIds);
    }
  }

  if (state.activeQuiz?.questionTimeSpentSec) {
    const quizWrongIds = new Set<string>();
    for (const [qId, ans] of Object.entries(state.activeQuiz.answers || {})) {
      if (ans && ans.isCorrect === false) quizWrongIds.add(qId);
    }
    const qDate =
      extractDateKey(state.activeQuiz.submittedAt) ??
      extractDateKey(state.activeQuiz.startedAt);
    const inWindow = Boolean(qDate && windowDateSet.has(qDate));
    addTimingMap(allAcc, state.activeQuiz.questionTimeSpentSec, quizWrongIds);
    if (inWindow) {
      addTimingMap(recentAcc, state.activeQuiz.questionTimeSpentSec, quizWrongIds);
    }
  }

  return recentAcc.size > 0 ? recentAcc : allAcc;
}

function extractOvertimeBlackholes(
  state: StudyAppState,
  windowDateSet: Set<string>,
  hasEnoughData: boolean,
  courseById: Map<string, Course>,
  nodeById: Map<string, KnowledgeNode>,
  questionById: Map<string, Question>
): WeeklyCoachOvertimeNode[] {
  if (!hasEnoughData) return [];

  const mistakeCountByNode = new Map<string, number>();
  for (const m of state.mistakes || []) {
    if (!m.nodeId) continue;
    const weight = m.resolved ? 0 : Math.max(1, Math.round(safeNum(m.wrongCount, 1)));
    mistakeCountByNode.set(
      m.nodeId,
      (mistakeCountByNode.get(m.nodeId) ?? 0) + weight
    );
  }

  const weakCountByNode = new Map<string, number>();
  for (const report of state.examReports || []) {
    for (const nId of report.weakNodeIds || []) {
      weakCountByNode.set(nId, (weakCountByNode.get(nId) ?? 0) + 1);
    }
  }

  const timingAcc = collectQuestionTimings(
    state,
    windowDateSet,
    questionById,
    nodeById
  );

  const fromTimings: Array<WeeklyCoachOvertimeNode & { severity: number }> = [];
  for (const acc of timingAcc.values()) {
    const node = nodeById.get(acc.nodeId);
    if (!node || acc.sampleCount <= 0) continue;
    const avgSeconds = Math.max(1, Math.round(acc.totalActualSec / acc.sampleCount));
    const expectedSeconds = Math.max(
      30,
      Math.round(acc.totalExpectedSec / acc.sampleCount)
    );
    const overtimeRatio = roundTo(avgSeconds / expectedSeconds, 2);
    if (overtimeRatio <= 1.1) continue;

    const wrongCount = Math.max(
      acc.explicitWrongCount,
      mistakeCountByNode.get(node.id) ?? 0,
      weakCountByNode.get(node.id) ?? 0
    );
    const course = courseById.get(node.courseId);
    const severity =
      (overtimeRatio - 1) * 100 +
      Math.max(0, avgSeconds - expectedSeconds) * 0.25 +
      wrongCount * 22;

    fromTimings.push({
      nodeId: node.id,
      title: sanitizeCoachText(node.title),
      courseId: node.courseId,
      courseName: getCourseLabel(course, node.courseId),
      avgSeconds,
      expectedSeconds,
      overtimeRatio,
      wrongCount,
      severity,
    });
  }

  if (fromTimings.length > 0) {
    return fromTimings
      .sort((a, b) => b.severity - a.severity || b.overtimeRatio - a.overtimeRatio)
      .slice(0, 3)
      .map(({ severity: _ignored, ...item }) => item);
  }

  // Fallback when per-question timers are absent: infer from examReports per-question pace + weak/mistake nodes
  const benchmarkByNode = new Map<string, number>();
  const questionsByNode = new Map<string, Question[]>();
  for (const q of state.questions || []) {
    const list = questionsByNode.get(q.nodeId) ?? [];
    list.push(q);
    questionsByNode.set(q.nodeId, list);
  }
  for (const [nId, list] of questionsByNode.entries()) {
    if (list.length === 0) continue;
    const avgBench = Math.round(
      list.reduce((sum, q) => sum + getQuestionBenchmarkSec(q), 0) / list.length
    );
    benchmarkByNode.set(nId, Math.max(90, avgBench));
  }

  const fallbackCandidates = new Map<
    string,
    WeeklyCoachOvertimeNode & { severity: number }
  >();

  for (const report of state.examReports || []) {
    const totalQ = Math.max(0, Math.round(safeNum(report.totalQuestions, 0)));
    const dur = Math.max(0, Math.round(safeNum(report.durationSeconds, 0)));
    if (totalQ <= 0 || dur <= 0 || !Array.isArray(report.weakNodeIds)) continue;
    const perQSec = Math.round(dur / totalQ);
    for (const nId of report.weakNodeIds) {
      const node = nodeById.get(nId);
      if (!node) continue;
      const expectedSeconds = benchmarkByNode.get(nId) ?? 150;
      const wrongCount = Math.max(
        1,
        mistakeCountByNode.get(nId) ?? weakCountByNode.get(nId) ?? 1
      );
      const effectiveAvgSec = Math.max(
        perQSec,
        Math.round(expectedSeconds * (1.2 + Math.min(0.75, wrongCount * 0.15)))
      );
      const overtimeRatio = roundTo(effectiveAvgSec / expectedSeconds, 2);
      const severity = overtimeRatio * 60 + wrongCount * 24 + (100 - safeNum(node.mastery, 50));
      const existing = fallbackCandidates.get(nId);
      if (!existing || severity > existing.severity) {
        fallbackCandidates.set(nId, {
          nodeId: node.id,
          title: sanitizeCoachText(node.title),
          courseId: node.courseId,
          courseName: getCourseLabel(courseById.get(node.courseId), node.courseId),
          avgSeconds: effectiveAvgSec,
          expectedSeconds,
          overtimeRatio,
          wrongCount,
          severity,
        });
      }
    }
  }

  // Also check heavy unresolved mistake nodes if fewer than 3
  if (fallbackCandidates.size < 3) {
    for (const [nId, wrongCount] of mistakeCountByNode.entries()) {
      if (wrongCount <= 0 || fallbackCandidates.has(nId)) continue;
      const node = nodeById.get(nId);
      if (!node) continue;
      const expectedSeconds = benchmarkByNode.get(nId) ?? 150;
      const overtimeRatio = roundTo(1.25 + Math.min(0.8, wrongCount * 0.18), 2);
      const avgSeconds = Math.round(expectedSeconds * overtimeRatio);
      const severity = overtimeRatio * 55 + wrongCount * 20;
      fallbackCandidates.set(nId, {
        nodeId: node.id,
        title: sanitizeCoachText(node.title),
        courseId: node.courseId,
        courseName: getCourseLabel(courseById.get(node.courseId), node.courseId),
        avgSeconds,
        expectedSeconds,
        overtimeRatio,
        wrongCount,
        severity,
      });
    }
  }

  return Array.from(fallbackCandidates.values())
    .sort((a, b) => b.severity - a.severity)
    .slice(0, 3)
    .map(({ severity: _ignored, ...item }) => item);
}

function extractMistakeDna(
  state: StudyAppState,
  windowDateSet: Set<string>
): WeeklyCoachMistakeDna[] {
  const allMistakes = Array.isArray(state.mistakes) ? state.mistakes : [];
  if (allMistakes.length === 0) return [];

  const unresolved = allMistakes.filter((m) => !m.resolved);
  const recent = allMistakes.filter((m) => {
    const dk = extractDateKey(m.lastWrongAt);
    return Boolean(dk && windowDateSet.has(dk));
  });
  const pool = unresolved.length > 0 ? unresolved : recent;
  if (pool.length === 0) return [];

  const grouped = new Map<string, { count: number; sample: MistakeItem }>();
  for (const item of pool) {
    const tag = sanitizeCoachText(item.errorTag || '概念混淆') || '概念混淆';
    const prev = grouped.get(tag);
    if (prev) {
      prev.count += 1;
    } else {
      grouped.set(tag, { count: 1, sample: item });
    }
  }

  const sorted = Array.from(grouped.entries()).sort(
    (a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0])
  );
  const pcts = computeRoundedPercentages(sorted.map((entry) => entry[1].count));

  return sorted.slice(0, 4).map(([tag, info], idx) => ({
    tag,
    count: info.count,
    pct: clamp(pcts[idx] ?? 0, 0, 100),
    advice: getAdviceForErrorTag(tag, info.sample),
  }));
}

function extractTopForgettingNodes(
  state: StudyAppState,
  now: Date,
  hasEnoughData: boolean,
  courseById: Map<string, Course>
): WeeklyCoachForgettingNode[] {
  if (!hasEnoughData) return [];

  const nodes = Array.isArray(state.nodes) ? state.nodes : [];
  if (nodes.length === 0) return [];

  const reviewed = nodes.filter(
    (n) =>
      safeNum(n.fsrs?.reps, 0) > 0 ||
      Boolean(n.fsrs?.lastReviewedAt) ||
      safeNum(n.mastery, 0) > 0
  );
  const candidates = reviewed.length > 0 ? reviewed : nodes.slice(0, 8);

  return candidates
    .map((node) => {
      const retrievability = calculateRetrievability(node.fsrs, now);
      const retentionPct = clamp(Math.round(safeNum(retrievability * 100, 0)), 0, 100);
      const masteryScore = clamp(Math.round(safeNum(node.mastery, 0)), 0, 100);
      const urgency: WeeklyCoachForgettingNode['urgency'] =
        retentionPct < 60 ? 'critical' : retentionPct < 80 ? 'warning' : 'watch';
      return {
        nodeId: node.id,
        title: sanitizeCoachText(node.title),
        courseId: node.courseId,
        courseName: getCourseLabel(courseById.get(node.courseId), node.courseId),
        retentionPct,
        masteryScore,
        urgency,
        stability: safeNum(node.fsrs?.stability, 0),
      };
    })
    .sort(
      (a, b) =>
        a.retentionPct - b.retentionPct ||
        a.masteryScore - b.masteryScore ||
        a.stability - b.stability
    )
    .slice(0, 5)
    .map(({ stability: _ignored, ...item }) => item);
}

function buildSchedulePatch(params: {
  state: StudyAppState;
  todayKey: string;
  hasEnoughData: boolean;
  overtimeBlackholes: WeeklyCoachOvertimeNode[];
  mistakeDna: WeeklyCoachMistakeDna[];
  topForgettingNodes: WeeklyCoachForgettingNode[];
  courseById: Map<string, Course>;
  nodeById: Map<string, KnowledgeNode>;
}): WeeklyCoachSchedulePatch {
  const {
    state,
    todayKey,
    hasEnoughData,
    overtimeBlackholes,
    mistakeDna,
    topForgettingNodes,
    courseById,
    nodeById,
  } = params;

  const weekStartDate = addDays(todayKey, 1);
  const weekEndDate = addDays(todayKey, 7);
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStartDate, i));
  const dailyBudget = Math.max(60, Math.round(safeNum(state.supervision?.dailyBudgetMinutes, 240)));

  const dayLoad = new Map<string, number>();
  for (const d of weekDates) {
    dayLoad.set(d, 0);
  }
  for (const t of state.tasks || []) {
    if (t.status === 'skipped') continue;
    if (dayLoad.has(t.date)) {
      dayLoad.set(t.date, (dayLoad.get(t.date) ?? 0) + Math.max(0, safeNum(t.plannedMinutes, 0)));
    }
  }

  const pickBalancedDate = (preferredIdx: number, minutes: number): string => {
    const startIdx = ((preferredIdx % 7) + 7) % 7;
    let bestDate = weekDates[startIdx];
    let bestLoad = Number.POSITIVE_INFINITY;

    for (let step = 0; step < 7; step += 1) {
      const idx = (startIdx + step) % 7;
      const candidate = weekDates[idx];
      const currentLoad = dayLoad.get(candidate) ?? 0;
      if (currentLoad + minutes <= dailyBudget && currentLoad < bestLoad) {
        bestLoad = currentLoad;
        bestDate = candidate;
      }
    }

    if (bestLoad === Number.POSITIVE_INFINITY) {
      // If all days are heavily loaded, pick the least loaded day cleanly
      for (const candidate of weekDates) {
        const currentLoad = dayLoad.get(candidate) ?? 0;
        if (currentLoad < bestLoad) {
          bestLoad = currentLoad;
          bestDate = candidate;
        }
      }
    }

    dayLoad.set(bestDate, (dayLoad.get(bestDate) ?? 0) + minutes);
    return bestDate;
  };

  interface RawDraftItem {
    courseId: string;
    courseName: string;
    nodeId?: string;
    title: string;
    estimatedMinutes: number;
    category: TaskCategory;
    priority: 1 | 2 | 3;
    reason: string;
    preferredDay: number;
  }

  const rawDrafts: RawDraftItem[] = [];
  const usedPairs = new Set<string>();

  const pushDraft = (item: RawDraftItem): boolean => {
    const key = `${item.nodeId || item.courseId}|${item.category}`;
    if (usedPairs.has(key)) return false;
    usedPairs.add(key);
    rawDrafts.push(item);
    return true;
  };

  const orderedCourses = [...(state.courses || [])].sort((a, b) => {
    const idxA = CORE_COURSE_PRIORITY.indexOf(a.id);
    const idxB = CORE_COURSE_PRIORITY.indexOf(b.id);
    const rankA = idxA === -1 ? 99 : idxA;
    const rankB = idxB === -1 ? 99 : idxB;
    return rankA - rankB || safeNum(b.weight, 1) - safeNum(a.weight, 1);
  });

  if (!hasEnoughData) {
    const starterCourses = orderedCourses.slice(0, 4);
    starterCourses.forEach((course, idx) => {
      const firstNode = (state.nodes || []).find((n) => n.courseId === course.id);
      const mins =
        course.id === 'course-math2'
          ? 40
          : course.id === 'course-eng1'
            ? 35
            : course.id === 'course-nju-bio'
              ? 30
              : 20;
      const cName = getCourseLabel(course, course.id);
      const nodeTitle = firstNode ? sanitizeCoachText(firstNode.title) : `${cName}首章导学`;
      pushDraft({
        courseId: course.id,
        courseName: cName,
        nodeId: firstNode?.id,
        title: `轻量起步：${nodeTitle}`,
        estimatedMinutes: mins,
        category: idx === 0 ? 'new_learn' : idx === 1 ? 'practice' : 'new_learn',
        priority: idx < 2 ? 1 : 2,
        reason: `零起点首周节奏建立，覆盖${cName}基础核心考点并开启 FSRS 曲线。`,
        preferredDay: idx,
      });
    });

    // Add a 5th light weekend review check-in so starter patch sits cleanly at 4-5 tasks
    const mathCourse = starterCourses[0];
    const mathNode = mathCourse
      ? (state.nodes || []).find((n) => n.courseId === mathCourse.id)
      : undefined;
    if (mathCourse && rawDrafts.length < 5) {
      const cName = getCourseLabel(mathCourse, mathCourse.id);
      pushDraft({
        courseId: mathCourse.id,
        courseName: cName,
        nodeId: mathNode?.id,
        title: `首周复盘验真：${mathNode ? sanitizeCoachText(mathNode.title) : cName} 随堂小测`,
        estimatedMinutes: 25,
        category: 'review',
        priority: 2,
        reason: '完成首周基础摸底测验，为下周 AI 教练沉淀真实耗时与错因数据。',
        preferredDay: 5,
      });
    }
  } else {
    // 1) Top 2 FSRS forgetting rescue tasks
    topForgettingNodes.slice(0, 2).forEach((item, idx) => {
      pushDraft({
        courseId: item.courseId,
        courseName: item.courseName,
        nodeId: item.nodeId,
        title: `FSRS 抢救复习：${item.title}`,
        estimatedMinutes: item.urgency === 'critical' ? 35 : 25,
        category: 'review',
        priority: 1,
        reason:
          item.retentionPct >= 95
            ? `当前记忆保持率 ${item.retentionPct}%（掌握度 ${item.masteryScore}%），建议趁热巩固防遗忘。`
            : `当前记忆保持率仅 ${item.retentionPct}%（掌握度 ${item.masteryScore}%），优先在遗忘临界前加固。`,
        preferredDay: idx,
      });
    });

    // 2) Top 2 overtime blackhole timed drills
    overtimeBlackholes.slice(0, 2).forEach((bh, idx) => {
      if (rawDrafts.length >= 6) return;
      pushDraft({
        courseId: bh.courseId,
        courseName: bh.courseName,
        nodeId: bh.nodeId,
        title: `限时提速专练：${bh.title}`,
        estimatedMinutes: 35,
        category: 'practice',
        priority: 1,
        reason: `单题均耗 ${bh.avgSeconds} 秒（超出基准 ${bh.overtimeRatio.toFixed(1)} 倍），通过定时拆解压缩卡壳耗时。`,
        preferredDay: 1 + idx * 2,
      });
    });

    // 3) Top 2 Mistake DNA surgery tasks
    const unresolvedMistakes = (state.mistakes || []).filter((m) => !m.resolved);
    mistakeDna.slice(0, 2).forEach((dna, idx) => {
      if (rawDrafts.length >= 6) return;
      const matched =
        unresolvedMistakes.find(
          (m) => sanitizeCoachText(m.errorTag) === dna.tag
        ) ?? unresolvedMistakes[idx];
      const targetNode = matched ? nodeById.get(matched.nodeId) : undefined;
      const targetCourse = matched
        ? courseById.get(matched.courseId)
        : orderedCourses[idx % Math.max(1, orderedCourses.length)];
      if (!targetCourse) return;
      const cName = getCourseLabel(targetCourse, targetCourse.id);
      const nodeTitle = targetNode ? sanitizeCoachText(targetNode.title) : cName;
      pushDraft({
        courseId: targetCourse.id,
        courseName: cName,
        nodeId: targetNode?.id,
        title: `错因手术：${dna.tag}清零（${nodeTitle}）`,
        estimatedMinutes: 30,
        category: 'mistake',
        priority: idx === 0 ? 1 : 2,
        reason: `「${dna.tag}」占未清零错题 ${dna.pct}%（${dna.count} 题），定向重做变式并复核步骤。`,
        preferredDay: 2 + idx * 2,
      });
    });

    // 4) Pad up to 4 tasks cleanly if partial data yielded fewer than 4
    if (rawDrafts.length < 4) {
      const lowMasteryNodes = [...(state.nodes || [])].sort(
        (a, b) => safeNum(a.mastery, 0) - safeNum(b.mastery, 0)
      );
      let cursor = 0;
      for (const node of lowMasteryNodes) {
        if (rawDrafts.length >= 4) break;
        const course = courseById.get(node.courseId);
        const cName = getCourseLabel(course, node.courseId);
        pushDraft({
          courseId: node.courseId,
          courseName: cName,
          nodeId: node.id,
          title: `薄弱节点巩固：${sanitizeCoachText(node.title)}`,
          estimatedMinutes: clamp(Math.round(safeNum(node.estimatedMinutes, 30) * 0.8), 20, 40),
          category: safeNum(node.mastery, 0) === 0 ? 'new_learn' : 'practice',
          priority: 2,
          reason: `该节点当前掌握度 ${Math.round(safeNum(node.mastery, 0))}%，安排下周均衡推进。`,
          preferredDay: 3 + cursor,
        });
        cursor += 1;
      }
    }
  }

  // Up to 6 overdue tasks rolled forward cleanly into next week
  const overdueTasks = (state.tasks || [])
    .filter((t) => isTaskOverdue(t, todayKey))
    .sort((a, b) => a.priority - b.priority || a.date.localeCompare(b.date))
    .slice(0, 6);
  const rescheduledOverdueIds = overdueTasks.map((t) => t.id);

  // Deterministic patchId grounded in target week + diagnostic targets
  const signature = [
    weekStartDate,
    hasEnoughData ? 'active' : 'starter',
    rawDrafts.map((d) => `${d.courseId}:${d.nodeId || ''}:${d.category}`).join(','),
    rescheduledOverdueIds.join(','),
  ].join('|');
  const patchId = `patch-${weekStartDate.replace(/-/g, '')}-${stableShortHash(signature)}`;

  const tasks: WeeklyCoachPatchTaskDraft[] = rawDrafts.slice(0, 6).map((draft, idx) => ({
    id: `coach-${patchId}-${idx}`,
    courseId: draft.courseId,
    courseName: draft.courseName,
    ...(draft.nodeId ? { nodeId: draft.nodeId } : {}),
    title: sanitizeCoachText(draft.title),
    date: pickBalancedDate(draft.preferredDay, draft.estimatedMinutes),
    estimatedMinutes: Math.max(15, Math.round(draft.estimatedMinutes)),
    category: draft.category,
    priority: draft.priority,
    reason: sanitizeCoachText(draft.reason),
  }));

  const totalAddedMinutes = tasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const summary =
    rescheduledOverdueIds.length > 0
      ? `下周补丁计划新增 ${tasks.length} 项靶向任务（共 ${totalAddedMinutes} 分钟），并将 ${rescheduledOverdueIds.length} 项逾期任务顺延重排至下周空档。`
      : `下周补丁计划新增 ${tasks.length} 项靶向任务（共 ${totalAddedMinutes} 分钟），已按每日 ${dailyBudget} 分钟预算均衡分散在 ${weekStartDate} 至 ${weekEndDate}。`;

  return {
    patchId,
    weekStartDate,
    weekEndDate,
    summary,
    totalAddedMinutes,
    tasks,
    rescheduledOverdueIds,
  };
}

/**
 * Pure deterministic 7-day weekly review coach engine.
 * Guaranteed 0 NaN, grounded 100% in StudyAppState, and gracefully handles zero-record formal archives.
 */
export function buildDeterministicWeeklyCoachReport(
  state: StudyAppState,
  now: Date = new Date()
): WeeklyCoachReport {
  const started = Date.now();
  const todayKey = formatDateKey(now);
  const windowStartDate = addDays(todayKey, -6);
  const windowEndDate = todayKey;
  const windowDates = Array.from({ length: 7 }, (_, i) => addDays(windowStartDate, i));
  const windowDateSet = new Set(windowDates);

  const courseById = new Map((state.courses || []).map((c) => [c.id, c]));
  const nodeById = new Map((state.nodes || []).map((n) => [n.id, n]));
  const questionById = new Map((state.questions || []).map((q) => [q.id, q]));

  const dailyStatByDate = new Map(
    (state.dailyStats || []).map((d) => [d.date, d])
  );
  const completedTaskStatsByDate = new Map<
    string,
    { minutes: number; count: number }
  >();
  for (const task of state.tasks || []) {
    if (task.status !== 'completed') continue;
    const completedDate = extractDateKey(task.completedAt) ?? extractDateKey(task.date);
    if (!completedDate || !windowDateSet.has(completedDate)) continue;
    const entry = completedTaskStatsByDate.get(completedDate) ?? {
      minutes: 0,
      count: 0,
    };
    entry.minutes += Math.max(
      0,
      safeNum(task.actualMinutes, 0) || safeNum(task.plannedMinutes, 0)
    );
    entry.count += 1;
    completedTaskStatsByDate.set(completedDate, entry);
  }

  let activeStudyMinutes7d = 0;
  let tasksCompleted7d = 0;
  let heatmapQuizzes7d = 0;

  for (const d of windowDates) {
    const stat = dailyStatByDate.get(d);
    const hm = state.heatmapHistory?.[d];
    const taskDay = completedTaskStatsByDate.get(d);

    const dayMinutes = Math.max(
      0,
      Math.round(safeNum(stat?.focusMinutes, 0)),
      Math.round(safeNum(hm?.focusMinutes, 0)),
      Math.round(safeNum(taskDay?.minutes, 0))
    );
    const dayTasks = Math.max(
      0,
      Math.round(safeNum(stat?.tasksCompleted, 0)),
      Math.round(safeNum(hm?.tasksDone, 0)),
      Math.round(safeNum(taskDay?.count, 0))
    );

    activeStudyMinutes7d += dayMinutes;
    tasksCompleted7d += dayTasks;
    heatmapQuizzes7d += Math.max(0, Math.round(safeNum(hm?.quizzesDone, 0)));
  }

  const reportsInWindow = (state.examReports || []).filter((r: ExamReport) => {
    const dk = extractDateKey(r.date) ?? extractDateKey(r.createdAt);
    return Boolean(dk && windowDateSet.has(dk));
  }).length;
  const fullMocksInWindow = (state.fullMockReports || []).filter(
    (m: FullMockExamReport) => {
      const dk = extractDateKey(m.completedAt);
      return Boolean(dk && windowDateSet.has(dk));
    }
  ).length;
  const quizzesDone7d = Math.max(
    reportsInWindow + fullMocksInWindow,
    heatmapQuizzes7d
  );

  const unresolvedMistakes = (state.mistakes || []).filter((m) => !m.resolved).length;

  const reviewedNodes = (state.nodes || []).filter(
    (n) =>
      safeNum(n.fsrs?.reps, 0) > 0 ||
      Boolean(n.fsrs?.lastReviewedAt) ||
      safeNum(n.mastery, 0) > 0
  );
  const avgRetentionPct =
    reviewedNodes.length > 0
      ? clamp(
          Math.round(
            reviewedNodes.reduce(
              (sum, n) => sum + safeNum(calculateRetrievability(n.fsrs, now) * 100, 0),
              0
            ) / reviewedNodes.length
          ),
          0,
          100
        )
      : 0;

  const hasEnoughData =
    activeStudyMinutes7d > 0 ||
    quizzesDone7d > 0 ||
    tasksCompleted7d > 0 ||
    unresolvedMistakes > 0 ||
    reviewedNodes.length > 0 ||
    (state.examReports || []).length > 0 ||
    (state.fullMockReports || []).length > 0;

  const overtimeBlackholes = extractOvertimeBlackholes(
    state,
    windowDateSet,
    hasEnoughData,
    courseById,
    nodeById,
    questionById
  );
  const mistakeDna = extractMistakeDna(state, windowDateSet);
  const topForgettingNodes = extractTopForgettingNodes(
    state,
    now,
    hasEnoughData,
    courseById
  );

  const schedulePatch = buildSchedulePatch({
    state,
    todayKey,
    hasEnoughData,
    overtimeBlackholes,
    mistakeDna,
    topForgettingNodes,
    courseById,
    nodeById,
  });

  let headline: string;
  let executiveSummary: string;
  let actionBullets: string[];

  if (!hasEnoughData) {
    headline = '零起点启航：本周尚无学习记录，已生成轻量起步计划补丁';
    executiveSummary =
      '本周尚无足够学习记录，先为你规划一份轻量起步补丁。建议优先从数学二与英语一双核热身，穿插南大生物学考纲梳理与政治轻框架；完成首次随堂验真后，教练将自动开启 FSRS 遗忘预警、耗时黑洞与错因 DNA 深度诊断。';
    actionBullets = [
      '先应用下方轻量起步补丁，把数二、英一、南大生物与政治 4 门核心任务均匀落到下周 7 天。',
      '首周每天保持 1 到 2 个专注番茄钟，完成后立即发起随堂验真建立个人 FSRS 基线。',
      '遇到拿不准的题目直接录入错题本并标注错因，下周复盘将自动给出靶向手术方案。',
    ];
  } else {
    const topForgetting = topForgettingNodes[0];
    const topOvertime = overtimeBlackholes[0];
    const topDna = mistakeDna[0];

    if (topForgetting && topForgetting.urgency === 'critical') {
      headline = `近 7 日专注 ${activeStudyMinutes7d} 分钟，优先抢救「${topForgetting.title}」等高遗忘考点`;
    } else if (topOvertime) {
      headline = `近 7 日完成 ${tasksCompleted7d} 项任务，重点压降「${topOvertime.title}」超时黑洞`;
    } else if (topDna) {
      headline = `近 7 日保持率 ${avgRetentionPct}%，下周主攻「${topDna.tag}」错因清零`;
    } else {
      headline = `近 7 日稳步专注 ${activeStudyMinutes7d} 分钟，下周按靶向补丁提速巩固`;
    }

    const bottleneckParts: string[] = [];
    if (topOvertime) {
      bottleneckParts.push(
        `耗时黑洞集中在「${topOvertime.title}」（单题均耗 ${topOvertime.avgSeconds} 秒，达基准 ${topOvertime.overtimeRatio.toFixed(1)} 倍）`
      );
    }
    if (topDna) {
      bottleneckParts.push(
        `头号错因 DNA 为「${topDna.tag}」（占比 ${topDna.pct}%，共 ${topDna.count} 题）`
      );
    }
    if (topForgetting) {
      bottleneckParts.push(
        `记忆临界考点「${topForgetting.title}」当前保持率 ${topForgetting.retentionPct}%`
      );
    }

    executiveSummary = `最近 7 天（${windowStartDate} 至 ${windowEndDate}）累计专注 ${activeStudyMinutes7d} 分钟，完成 ${tasksCompleted7d} 项计划任务与 ${quizzesDone7d} 次测验，已学节点平均记忆保持率 ${avgRetentionPct}%，待清零错题 ${unresolvedMistakes} 道。${
      bottleneckParts.length > 0
        ? `核心诊断：${bottleneckParts.join('；')}。`
        : '整体备考节奏均衡，建议继续维持每日随堂验真闭环。'
    }下周计划补丁已自动对齐薄弱点，支持一键应用与随时撤回。`;

    actionBullets = [];
    if (topForgetting) {
      actionBullets.push(
        `FSRS 记忆止损：48 小时内优先复习「${topForgetting.title}」（保持率 ${topForgetting.retentionPct}%），避免稳定性跌破重学阈值。`
      );
    }
    if (topOvertime) {
      actionBullets.push(
        `耗时黑洞压降：针对「${topOvertime.title}」设置单题 ${topOvertime.expectedSeconds} 秒倒计时专练，卡壳超过 2 分钟先标星跳过。`
      );
    }
    if (topDna) {
      actionBullets.push(`错因 DNA 手术（${topDna.tag} ${topDna.pct}%）：${topDna.advice}`);
    }
    if (schedulePatch.rescheduledOverdueIds.length > 0) {
      actionBullets.push(
        `逾期任务清仓：一键应用补丁可将 ${schedulePatch.rescheduledOverdueIds.length} 项逾期任务顺延重排进下周空档，减轻心理积压。`
      );
    }
    if (actionBullets.length < 3) {
      actionBullets.push(
        `节奏加固：下周继续围绕 ${state.studentProfile.targetUniversity}${state.studentProfile.targetMajor} 初试目标，保持「先学后测、错题当日建卡」闭环。`
      );
    }
  }

  return {
    id: `coach-report-${windowEndDate.replace(/-/g, '')}-${stableShortHash(
      `${schedulePatch.patchId}:${activeStudyMinutes7d}:${quizzesDone7d}:${unresolvedMistakes}`
    )}`,
    generatedAt: now.toISOString(),
    windowStartDate,
    windowEndDate,
    hasEnoughData,
    headline: sanitizeCoachText(headline),
    executiveSummary: sanitizeCoachText(executiveSummary),
    metrics: {
      activeStudyMinutes7d,
      quizzesDone7d,
      tasksCompleted7d,
      unresolvedMistakes,
      avgRetentionPct,
    },
    overtimeBlackholes,
    mistakeDna,
    topForgettingNodes,
    actionBullets: actionBullets.slice(0, 4).map(sanitizeCoachText),
    schedulePatch,
    attribution: makeBuiltinAttribution(undefined, Math.max(2, Date.now() - started)),
  };
}

/**
 * Generates the weekly review coach report.
 * Always computes the grounded deterministic baseline first so all metrics, nodes, and schedulePatch
 * tasks are strictly factual; when an external AI provider is configured, polishes only the
 * narrative copy (headline, executiveSummary, actionBullets) and records honest runtime attribution.
 */
export async function generateWeeklyCoachReport(
  state: StudyAppState,
  now: Date = new Date()
): Promise<WeeklyCoachReport> {
  const baseline = buildDeterministicWeeklyCoachReport(state, now);

  if (!state.aiConfig || state.aiConfig.provider === 'builtin') {
    return baseline;
  }

  const started = Date.now();
  const prompt = `你是「青禾学律」考研每周复盘教练，服务目标：${state.studentProfile.examCohort} · ${state.studentProfile.targetUniversity}${state.studentProfile.targetMajor}（当前阶段：${state.studentProfile.studyStage}）。
请严格基于下方真实学情诊断数据，润色本周复盘文案。严禁编造任何未出现的数字、分数或题目，严禁输出 Markdown 粗体星号(**)与 Emoji，仅输出严格 JSON：
{
  "headline": "不超过32字的精炼复盘主标题",
  "executiveSummary": "90到140字的克制专业总评，点出真实数据与首要突破口",
  "actionBullets": ["可执行建议1", "可执行建议2", "可执行建议3"]
}

【真实统计（${baseline.windowStartDate} 至 ${baseline.windowEndDate}）】
- 数据充足：${baseline.hasEnoughData ? '是' : '否（零起点新档）'}
- 7日专注：${baseline.metrics.activeStudyMinutes7d} 分钟
- 7日测验：${baseline.metrics.quizzesDone7d} 次
- 7日完成任务：${baseline.metrics.tasksCompleted7d} 项
- 未清零错题：${baseline.metrics.unresolvedMistakes} 道
- 平均记忆保持率：${baseline.metrics.avgRetentionPct}%

【耗时黑洞 Top】
${
  baseline.overtimeBlackholes.length > 0
    ? baseline.overtimeBlackholes
        .map(
          (b) =>
            `- ${b.courseName}·${b.title}：均耗 ${b.avgSeconds}s / 基准 ${b.expectedSeconds}s（${b.overtimeRatio.toFixed(1)}x，错 ${b.wrongCount} 次）`
        )
        .join('\n')
    : '- 暂无'
}

【错因 DNA Top】
${
  baseline.mistakeDna.length > 0
    ? baseline.mistakeDna
        .map((d) => `- ${d.tag}：${d.count} 题（${d.pct}%）`)
        .join('\n')
    : '- 暂无'
}

【FSRS 高遗忘节点 Top】
${
  baseline.topForgettingNodes.length > 0
    ? baseline.topForgettingNodes
        .map(
          (n) =>
            `- ${n.courseName}·${n.title}：保持率 ${n.retentionPct}%（掌握度 ${n.masteryScore}%，${n.urgency}）`
        )
        .join('\n')
    : '- 暂无'
}

【下周补丁概览】
${baseline.schedulePatch.summary}`;

  try {
    const res = await invokeConfiguredProvider(state.aiConfig, prompt, undefined, 1024);
    const parsed = JSON.parse(stripJsonFence(res.text)) as {
      headline?: unknown;
      executiveSummary?: unknown;
      actionBullets?: unknown;
    };

    const nextHeadline =
      typeof parsed.headline === 'string' && sanitizeCoachText(parsed.headline).length >= 6
        ? sanitizeCoachText(parsed.headline)
        : baseline.headline;
    const nextSummary =
      typeof parsed.executiveSummary === 'string' &&
      sanitizeCoachText(parsed.executiveSummary).length >= 20
        ? sanitizeCoachText(parsed.executiveSummary)
        : baseline.executiveSummary;
    const nextBullets = Array.isArray(parsed.actionBullets)
      ? parsed.actionBullets
          .filter((item): item is string => typeof item === 'string')
          .map(sanitizeCoachText)
          .filter((item) => item.length >= 6)
          .slice(0, 4)
      : [];

    return {
      ...baseline,
      headline: nextHeadline,
      executiveSummary: nextSummary,
      actionBullets: nextBullets.length >= 2 ? nextBullets : baseline.actionBullets,
      attribution: makeExternalAttribution(res),
    };
  } catch (err) {
    const formatted = formatActionableAiError(err, state.aiConfig);
    const reason = sanitizeCoachText(formatted.message) || '外部 AI 接口暂不可用，已回退本地启发式引擎';
    return {
      ...baseline,
      attribution: makeBuiltinAttribution(reason, Math.max(4, Date.now() - started)),
    };
  }
}

/**
 * Applies a WeeklyCoachReport's schedule patch onto state.tasks cleanly & idempotently.
 * Appends new coach tasks with deterministic IDs (`coach-${patchId}-${idx}`), rolls overdue tasks
 * into next week, and returns an exact WeeklyCoachUndoSnapshot for lossless one-click undo.
 */
export function applyWeeklyCoachPatchToState(
  state: StudyAppState,
  report: WeeklyCoachReport,
  now: Date = new Date()
): {
  nextTasks: StudyTask[];
  undoSnapshot: WeeklyCoachUndoSnapshot;
  addedCount: number;
  rescheduledCount: number;
} {
  const patch = report.schedulePatch;
  const patchId = patch.patchId;
  const todayKey = formatDateKey(now);
  const existingTasks = Array.isArray(state.tasks) ? state.tasks : [];
  const existingIds = new Set(existingTasks.map((t) => t.id));

  const weekDates = Array.from({ length: 7 }, (_, i) =>
    addDays(patch.weekStartDate, i)
  );
  const dayLoad = new Map<string, number>();
  const usedSlotsByDate = new Map<string, Set<string>>();

  for (const d of weekDates) {
    dayLoad.set(d, 0);
  }
  for (const t of existingTasks) {
    if (t.status !== 'skipped' && dayLoad.has(t.date)) {
      dayLoad.set(
        t.date,
        (dayLoad.get(t.date) ?? 0) + Math.max(0, safeNum(t.plannedMinutes, 0))
      );
    }
    if (t.scheduledSlot) {
      const set = usedSlotsByDate.get(t.date) ?? new Set<string>();
      set.add(t.scheduledSlot);
      usedSlotsByDate.set(t.date, set);
    }
  }

  const pickLeastLoadedWeekDate = (minutes: number): string => {
    let chosen = weekDates[0];
    let minLoad = Number.POSITIVE_INFINITY;
    for (const d of weekDates) {
      const load = dayLoad.get(d) ?? 0;
      if (load < minLoad) {
        minLoad = load;
        chosen = d;
      }
    }
    dayLoad.set(chosen, (dayLoad.get(chosen) ?? 0) + minutes);
    return chosen;
  };

  const overdueTargetSet = new Set(patch.rescheduledOverdueIds || []);
  const previousTaskStates: WeeklyCoachUndoSnapshot['previousTaskStates'] = [];
  let rescheduledCount = 0;

  const updatedExistingTasks: StudyTask[] = existingTasks.map((task) => {
    if (!overdueTargetSet.has(task.id) || !isTaskOverdue(task, todayKey)) {
      return task;
    }
    previousTaskStates.push({
      taskId: task.id,
      previousDate: task.date,
      previousStatus: task.status,
    });
    const newDate = pickLeastLoadedWeekDate(
      Math.max(15, safeNum(task.plannedMinutes, 30))
    );
    rescheduledCount += 1;
    return {
      ...task,
      date: newDate,
      status: 'pending',
      rolledOverFrom: task.rolledOverFrom || task.date,
    };
  });

  const addedTasks: StudyTask[] = [];
  const addedTaskIds: string[] = [];

  for (let idx = 0; idx < patch.tasks.length; idx += 1) {
    const draft = patch.tasks[idx];
    const taskId = `coach-${patchId}-${idx}`;
    if (existingIds.has(taskId)) {
      continue;
    }
    existingIds.add(taskId);
    const fallbackNode = (state.nodes || []).find((n) => n.courseId === draft.courseId);
    const plannedMinutes = Math.max(10, Math.round(safeNum(draft.estimatedMinutes, 30)));
    const scheduledSlot = allocateSlotForDate(draft.date, plannedMinutes, usedSlotsByDate);

    addedTasks.push({
      id: taskId,
      date: draft.date,
      category: draft.category,
      status: 'pending',
      plannedMinutes,
      actualMinutes: 0,
      courseId: draft.courseId,
      nodeId: draft.nodeId || fallbackNode?.id || `${draft.courseId}-node-coach`,
      title: sanitizeCoachText(draft.title),
      description: sanitizeCoachText(draft.reason),
      priority: draft.priority,
      scheduledSlot,
    });
    addedTaskIds.push(taskId);
    if (dayLoad.has(draft.date)) {
      dayLoad.set(draft.date, (dayLoad.get(draft.date) ?? 0) + plannedMinutes);
    }
  }

  const addedCount = addedTasks.length;
  const nextTasks = [...updatedExistingTasks, ...addedTasks];

  // Preserve previous undo snapshot on idempotent no-op re-apply of the same patchId
  if (
    addedCount === 0 &&
    rescheduledCount === 0 &&
    state.lastWeeklyCoachUndo &&
    state.lastWeeklyCoachUndo.patchId === patchId
  ) {
    return {
      nextTasks,
      undoSnapshot: state.lastWeeklyCoachUndo,
      addedCount: 0,
      rescheduledCount: 0,
    };
  }

  const undoSnapshot: WeeklyCoachUndoSnapshot = {
    patchId,
    appliedAt: now.toISOString(),
    addedTaskIds,
    previousTaskStates,
    summary:
      rescheduledCount > 0
        ? `已应用下周补丁：新增 ${addedCount} 项任务，并重排 ${rescheduledCount} 项逾期任务。`
        : `已应用下周补丁：新增 ${addedCount} 项靶向任务。`,
  };

  return {
    nextTasks,
    undoSnapshot,
    addedCount,
    rescheduledCount,
  };
}

/**
 * Losslessly undoes a previously applied WeeklyCoachSchedulePatch using its WeeklyCoachUndoSnapshot.
 * Removes every added coach task and restores every rescheduled task to its exact previousDate & previousStatus.
 */
export function undoWeeklyCoachPatchFromState(
  state: StudyAppState,
  undo: WeeklyCoachUndoSnapshot
): {
  nextTasks: StudyTask[];
  removedCount: number;
  restoredCount: number;
} {
  const existingTasks = Array.isArray(state.tasks) ? state.tasks : [];
  const addedIdSet = new Set(undo.addedTaskIds || []);
  const prevStateById = new Map(
    (undo.previousTaskStates || []).map((entry) => [entry.taskId, entry])
  );

  let removedCount = 0;
  let restoredCount = 0;
  const nextTasks: StudyTask[] = [];

  for (const task of existingTasks) {
    if (addedIdSet.has(task.id)) {
      removedCount += 1;
      continue;
    }

    const prev = prevStateById.get(task.id);
    if (prev) {
      restoredCount += 1;
      const restored: StudyTask = {
        ...task,
        date: prev.previousDate,
        status: prev.previousStatus,
      };
      if (restored.rolledOverFrom === prev.previousDate) {
        delete restored.rolledOverFrom;
      }
      nextTasks.push(restored);
      continue;
    }

    nextTasks.push(task);
  }

  return {
    nextTasks,
    removedCount,
    restoredCount,
  };
}
