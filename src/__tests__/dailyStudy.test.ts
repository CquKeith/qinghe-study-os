import { describe, expect, it } from 'vitest';
import { createFreshFormalStudyState } from '../data/seedData';
import { dailyWork, tomorrowReview } from '../services/dailyStudy';
import { addDays, generateDailySchedule, rescheduleOverdueTasks, scheduleCourseNodes } from '../services/planner';
import type { StudyTask } from '../types';

const now = new Date(2026, 11, 30, 16, 30);
const today = '2026-12-30';
const tomorrow = '2026-12-31';
function task(id: string, patch: Partial<StudyTask> = {}): StudyTask {
  return {
    id, title: id, date: '2026-12-25', nodeId: id, courseId: 'course-math2',
    category: 'review', status: 'pending', plannedMinutes: 25, actualMinutes: 0,
    priority: 1, ...patch,
  };
}

describe('daily study and targeted review', () => {
  it('shows planned and remaining minutes independently, continuing a partial task first', () => {
    const { focus } = createFreshFormalStudyState(now);
    const tasks = [
      task('done', { status: 'completed', actualMinutes: 40 }), task('next'),
      task('skipped', { status: 'skipped' }), task('partial', { actualMinutes: 10, priority: 3 }),
      task('review', { reviewQuestionIds: ['existing'] }),
    ];
    const day = dailyWork(tasks, focus);
    expect(day).toMatchObject({ count: 4, total: 100, remaining: 65, first: { id: 'partial' } });
    expect(day.pending.map(t => t.id)).toEqual(['partial', 'review', 'next']);
    expect(dailyWork(tasks, { ...focus, isActive: true, taskId: 'next' }).first.id).toBe('next');
  });

  it('keeps only recent unanswered mistakes with a real question, and never queues the same work twice', () => {
    const state = createFreshFormalStudyState(now);
    expect(tomorrowReview(state, today)).toBeUndefined();
    const [q, old, resolved] = state.questions;
    const item = {
      id: 'one', questionId: q.id, courseId: q.courseId, nodeId: q.nodeId, wrongAnswer: 'A',
      errorTag: '概念混淆' as const, aiDiagnosis: '', wrongCount: 2, resolved: false,
      lastWrongAt: now.toISOString(), nextReviewAt: new Date(2026, 11, 31).toISOString(),
    };
    state.mistakes = [
      { ...item, id: 'two', questionId: 'deleted' },
      { ...item, id: 'three', questionId: old.id, lastWrongAt: new Date(2026, 11, 23).toISOString() },
      { ...item, id: 'four', questionId: resolved.id, resolved: true }, item,
    ];
    state.tasks = [task('fixed', { date: tomorrow, scheduledSlot: '08:30-08:55' })];
    const review = tomorrowReview(state, today)!;
    expect(review).toMatchObject({ date: tomorrow, scheduledSlot: '08:55-09:00', category: 'mistake', reviewQuestionIds: [q.id] });
    state.tasks.push(task('saved', review));
    expect(tomorrowReview(state, today)).toBeUndefined();
    expect(tomorrowReview(state, tomorrow)).toBeUndefined();
  });

  it('targets a tested weak topic when the next day is full and permits practice without overbooking', () => {
    const state = createFreshFormalStudyState(now);
    const node = state.nodes.find(n => n.id === state.questions[0].nodeId)!;
    state.examReports = [{
      id: 'report', title: 'quiz', mode: 'after_class', date: today, createdAt: now.toISOString(),
      score: 50, passed: false, durationSeconds: 60, totalQuestions: 2, correctCount: 1,
      passThreshold: 80, courseBreakdown: [], aiSummary: '', planAdjustments: [], weakNodeIds: [node.id],
    }];
    state.tasks = [task('fixed', { date: tomorrow, plannedMinutes: state.supervision.dailyBudgetMinutes })];
    const review = tomorrowReview(state, today)!;
    expect(review.scheduledSlot).toBeUndefined();
    expect(review.category).toBe('review');
    expect(review.reviewQuestionIds.length).toBeGreaterThan(0);
    expect(review.reviewQuestionIds.every(id => state.questions.some(q => q.id === id && q.nodeId === node.id))).toBe(true);
    expect(tomorrowReview(state, addDays(today, 7))).toBeUndefined();
  });
});

describe('returning to a study plan', () => {
  it('spreads missed work over distinct days and preserves progress and every protected record', () => {
    const keep = [
      task('finished', { status: 'completed', completedAt: now.toISOString(), quizScore: 90 }),
      task('skip', { status: 'skipped' }), task('live', { status: 'in_progress' }),
      task('reserved', { date: today, scheduledSlot: '16:30-16:55' }),
    ];
    const overdue = [task('a', { actualMinutes: 10, rolledOverFrom: '2026-12-22' }), task('b'), task('c')];
    const before = [...keep, ...overdue];
    const result = rescheduleOverdueTasks(before, 180, today, 16 * 60 + 30);
    expect(result.movedCount).toBe(3);
    expect(result.tasks.slice(0, keep.length)).toEqual(keep);
    expect(result.tasks.slice(keep.length).map(t => t.date)).toEqual([today, tomorrow, '2027-01-01']);
    expect(result.tasks[keep.length]).toMatchObject({
      actualMinutes: 10, rolledOverFrom: '2026-12-22', scheduledSlot: '16:55-17:20',
    });
    expect(overdue[0].date).toBe('2026-12-25');
    expect(rescheduleOverdueTasks(result.tasks, 180, today).movedCount).toBe(0);
  });

  it('keeps the original dates when no slot fits and never borrows an extra minute', () => {
    const busy = Array.from({ length: 7 }, (_, i) => task('busy' + i, { date: addDays(today, i) }));
    const all = [...busy, task('no-room')];
    expect(rescheduleOverdueTasks(all, 30, today).tasks).toEqual(all);
    expect(rescheduleOverdueTasks([task('long')], 20, today).movedCount).toBe(0);
    const late = rescheduleOverdueTasks([task('late')], 25, today, 22 * 60 + 15);
    expect(late.tasks[0].date).toBe(tomorrow);
  });

  it('respects both daily capacity and existing custom-course tasks on repeated generation', () => {
    const state = createFreshFormalStudyState(now);
    const course = { ...state.courses[0], id: 'custom' };
    const nodes = state.nodes.slice(0, 3).map(n => ({ ...n, courseId: course.id }));
    const fixed = [task('fixed', { date: tomorrow, plannedMinutes: 60 })];
    const created = scheduleCourseNodes(course, nodes, fixed, 60, today);
    expect(created).toHaveLength(6);
    expect(created.some(t => t.date === tomorrow)).toBe(false);
    const generate = (tasks: StudyTask[]) => generateDailySchedule(
      [course], nodes, [], tasks, { ...state.supervision, dailyBudgetMinutes: 60 }, today, 7
    );
    const first = generate([...fixed, ...created]);
    expect(first.tasks.slice(0, 7)).toEqual([...fixed, ...created]);
    expect(generate(first.tasks).addedCount).toBe(0);
    for (const date of new Set(first.tasks.map(t => t.date))) {
      expect(first.tasks.filter(t => t.date === date).reduce((sum, t) => sum + t.plannedMinutes, 0)).toBeLessThanOrEqual(60);
    }
  });
});
