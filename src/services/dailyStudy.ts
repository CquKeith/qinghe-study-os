import type { FocusSessionState, StudyAppState, StudyTask } from '../types';
import { addDays, createSlotAllocator, formatDateKey } from './planner';

export function dailyWork(tasks: StudyTask[], focus: FocusSessionState) {
  const planned = tasks.filter(t => t.status !== 'skipped');
  const pending = planned.filter(t => t.status !== 'completed');
  const rank = (task: StudyTask) =>
    focus.isActive && task.id === focus.taskId ? 0 :
    task.status === 'in_progress' || task.actualMinutes > 0 ? 1 :
    task.reviewQuestionIds?.length ? 2 : 3;
  pending.sort((a, b) =>
    rank(a) - rank(b) || a.priority - b.priority ||
    (a.scheduledSlot ?? '99').localeCompare(b.scheduledSlot ?? '99')
  );
  return {
    first: pending[0],
    count: planned.length,
    pending,
    total: planned.reduce((sum, t) => sum + t.plannedMinutes, 0),
    remaining: pending.reduce((sum, t) => sum + Math.max(0, t.plannedMinutes - t.actualMinutes), 0),
  };
}

type ReviewTask = Omit<StudyTask, 'id' | 'actualMinutes' | 'status'> & { reviewQuestionIds: string[] };

/** Pick one short review from the last seven local dates. A new node's zero mastery is not evidence. */
export function tomorrowReview(state: StudyAppState, today: string): ReviewTask | undefined {
  const tomorrow = addDays(today, 1);
  const since = addDays(today, -6);
  const booked = state.tasks.filter(t => t.date === tomorrow && t.status !== 'skipped');
  if (booked.some(t => t.reviewQuestionIds?.length)) return;
  const recent = (date: string) => date >= since && date <= today;
  const bank = new Map(state.questions.map(q => [q.id, q]));
  const mistakes = state.mistakes
    .filter(m => !m.resolved && recent(formatDateKey(new Date(m.lastWrongAt))) &&
      bank.get(m.questionId)?.nodeId === m.nodeId)
    .sort((a, b) => Date.parse(b.lastWrongAt) - Date.parse(a.lastWrongAt) || b.wrongCount - a.wrongCount);
  const weak = new Set(state.examReports.filter(r => recent(r.date)).flatMap(r => r.weakNodeIds));
  // A recent successful correction supersedes a previous low score for this node.
  const resolved = new Set(state.mistakes
    .filter(m => m.resolved && recent(formatDateKey(new Date(m.lastWrongAt))))
    .map(m => m.nodeId));
  const nodes = new Map(state.nodes.map(n => [n.id, n]));
  const weakNodes = state.nodes
    .filter(n => weak.has(n.id) && !resolved.has(n.id) && n.mastery < state.supervision.passThreshold)
    .sort((a, b) => a.mastery - b.mastery);
  const order = new Set([...mistakes.map(m => m.nodeId), ...weakNodes.map(n => n.id)]);
  const inProgress = new Set(state.tasks.filter(t =>
    t.reviewQuestionIds?.length && t.status !== 'completed' && t.status !== 'skipped'
  ).map(t => t.nodeId));
  const used = booked.reduce((sum, t) => sum + t.plannedMinutes, 0);
  for (const id of order) {
    const node = nodes.get(id);
    if (!node || inProgress.has(id)) continue;
    const wrong = mistakes.filter(m => m.nodeId === id);
    const category = wrong.length ? 'mistake' : 'review';
    if (booked.some(t => t.nodeId === id && t.category === category)) continue;
    const ids = wrong.length ? wrong.map(m => m.questionId)
      : state.questions.filter(q => q.nodeId === node.id).map(q => q.id);
    const reviewQuestionIds = [...new Set(ids)].slice(0, 5);
    if (!reviewQuestionIds.length) continue;
    const plannedMinutes = Math.max(5, reviewQuestionIds.length * 3);
    const scheduledSlot = used + plannedMinutes <= state.supervision.dailyBudgetMinutes
      ? createSlotAllocator(booked)(tomorrow, plannedMinutes) : undefined;
    return {
      date: tomorrow, category, nodeId: node.id, courseId: node.courseId,
      title: `定向复习 · ${node.title}`,
      description: wrong.length
        ? `近 7 天有 ${wrong.length} 道错题待练，先巩固「${wrong[0].errorTag}」。`
        : `近 7 天测验中的薄弱点，当前掌握度 ${node.mastery}%。`,
      priority: 1, reviewQuestionIds, plannedMinutes, scheduledSlot,
    };
  }
}
