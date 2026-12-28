import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createDemoStudyState,
  createFreshFormalStudyState,
} from '../data/seedData';
import * as aiProviders from '../services/ai/providers';
import {
  applyWeeklyCoachPatchToState,
  buildDeterministicWeeklyCoachReport,
  generateWeeklyCoachReport,
  undoWeeklyCoachPatchFromState,
} from '../services/ai/weeklyCoach';
import { addDays, formatDateKey } from '../services/planner';
import type { ExamReport, MistakeItem, StudyAppState, StudyTask } from '../types';

const RAW_BOLD_RE = /\*\*[^*]+\*\*/;
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function assertNoNaNOrDirtyText(value: unknown, path = 'root'): void {
  if (typeof value === 'number') {
    expect(Number.isFinite(value), `Non-finite number at ${path}: ${value}`).toBe(
      true
    );
    return;
  }
  if (typeof value === 'string') {
    expect(value.includes('NaN'), `String contains NaN at ${path}: ${value}`).toBe(
      false
    );
    expect(
      RAW_BOLD_RE.test(value),
      `Raw markdown bold at ${path}: ${value}`
    ).toBe(false);
    expect(EMOJI_RE.test(value), `Emoji found at ${path}: ${value}`).toBe(false);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoNaNOrDirtyText(item, `${path}[${idx}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, val] of Object.entries(value)) {
      assertNoNaNOrDirtyText(val, `${path}.${key}`);
    }
  }
}

describe('v3.10.0 AI Weekly Review Coach & Schedule Patch Engine', () => {
  const fixedNow = new Date('2026-12-28T10:00:00.000Z');

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('handles formal zero-record archive honestly with 0 NaN and valid starter patch', () => {
    const freshState = createFreshFormalStudyState(fixedNow);
    const report = buildDeterministicWeeklyCoachReport(freshState, fixedNow);

    assertNoNaNOrDirtyText(report);

    expect(report.hasEnoughData).toBe(false);
    expect(report.metrics.activeStudyMinutes7d).toBe(0);
    expect(report.metrics.quizzesDone7d).toBe(0);
    expect(report.metrics.tasksCompleted7d).toBe(0);
    expect(report.metrics.unresolvedMistakes).toBe(0);
    expect(report.metrics.avgRetentionPct).toBe(0);

    expect(report.executiveSummary).toContain('本周尚无足够学习记录');
    expect(report.overtimeBlackholes).toHaveLength(0);
    expect(report.mistakeDna).toHaveLength(0);
    expect(report.topForgettingNodes).toHaveLength(0);

    // Starter patch spans core Kaoyan courses across next 7 days
    expect(report.schedulePatch.tasks.length).toBeGreaterThanOrEqual(4);
    expect(report.schedulePatch.tasks.length).toBeLessThanOrEqual(6);
    expect(report.schedulePatch.totalAddedMinutes).toBeGreaterThan(0);
    const coveredCourses = new Set(
      report.schedulePatch.tasks.map((t) => t.courseId)
    );
    expect(coveredCourses.size).toBeGreaterThanOrEqual(4);

    for (const task of report.schedulePatch.tasks) {
      expect(task.date >= report.schedulePatch.weekStartDate).toBe(true);
      expect(task.date <= report.schedulePatch.weekEndDate).toBe(true);
      expect(task.estimatedMinutes).toBeGreaterThanOrEqual(15);
    }

    expect(report.attribution.engine).toBe('builtin');
    expect(report.attribution.isLiveExternal).toBe(false);
  });

  it('diagnoses overtime blackholes, mistake DNA, FSRS top-5 forgetting nodes, and next-week patch on a rich 7-day archive', () => {
    const base = createDemoStudyState(fixedNow);
    const todayKey = formatDateKey(fixedNow);

    const qMath1 = base.questions.find((q) => q.courseId === 'course-math2');
    const qEng1 = base.questions.find((q) => q.courseId === 'course-eng1');
    const qBio1 = base.questions.find((q) => q.courseId === 'course-nju-bio');
    expect(qMath1 && qEng1 && qBio1).toBeTruthy();

    const overtimeReport: ExamReport = {
      id: 'exam-overtime-1',
      mode: 'weekly',
      title: '近 7 日数二英一生化综合验真卷',
      date: addDays(todayKey, -1),
      createdAt: new Date(fixedNow.getTime() - 24 * 3600 * 1000).toISOString(),
      totalQuestions: 3,
      correctCount: 1,
      score: 62,
      passed: false,
      passThreshold: 75,
      durationSeconds: 1580,
      courseBreakdown: [],
      weakNodeIds: [qMath1!.nodeId, qEng1!.nodeId],
      aiSummary: '综合验真完成。',
      planAdjustments: [],
      questionTimeSpentSec: {
        [qMath1!.id]: 780, // severe overtime blackhole
        [qEng1!.id]: 420, // clear overtime
        [qBio1!.id]: 380, // overtime
      },
    };

    const customMistakes: MistakeItem[] = [
      {
        id: 'm-dna-1',
        questionId: qMath1!.id,
        courseId: qMath1!.courseId,
        nodeId: qMath1!.nodeId,
        wrongAnswer: 'A',
        errorTag: '计算失误',
        aiDiagnosis: '泰勒展开系数正负号写反。',
        wrongCount: 3,
        resolved: false,
        lastWrongAt: fixedNow.toISOString(),
        nextReviewAt: fixedNow.toISOString(),
      },
      {
        id: 'm-dna-2',
        questionId: qMath1!.id,
        courseId: qMath1!.courseId,
        nodeId: qMath1!.nodeId,
        wrongAnswer: 'C',
        errorTag: '计算失误',
        aiDiagnosis: '积分上限代换遗漏系数。',
        wrongCount: 2,
        resolved: false,
        lastWrongAt: fixedNow.toISOString(),
        nextReviewAt: fixedNow.toISOString(),
      },
      {
        id: 'm-dna-3',
        questionId: qEng1!.id,
        courseId: qEng1!.courseId,
        nodeId: qEng1!.nodeId,
        wrongAnswer: 'B',
        errorTag: '长难句拆解',
        aiDiagnosis: '倒装主干定位偏差。',
        wrongCount: 2,
        resolved: false,
        lastWrongAt: fixedNow.toISOString(),
        nextReviewAt: fixedNow.toISOString(),
      },
      {
        id: 'm-dna-4',
        questionId: qBio1!.id,
        courseId: qBio1!.courseId,
        nodeId: qBio1!.nodeId,
        wrongAnswer: 'D',
        errorTag: '概念混淆',
        aiDiagnosis: '竞争性与非竞争性抑制 Km 变化混淆。',
        wrongCount: 1,
        resolved: false,
        lastWrongAt: fixedNow.toISOString(),
        nextReviewAt: fixedNow.toISOString(),
      },
    ];

    // Force varied FSRS retention states so critical / warning / watch ordering is verified
    const tunedNodes = base.nodes.map((node, idx) => {
      if (idx === 0) {
        return {
          ...node,
          mastery: 38,
          fsrs: {
            ...node.fsrs,
            reps: 3,
            stability: 0.6,
            lastReviewedAt: new Date(
              fixedNow.getTime() - 12 * 24 * 3600 * 1000
            ).toISOString(),
            state: 'relearning' as const,
          },
        };
      }
      if (idx === 1) {
        return {
          ...node,
          mastery: 55,
          fsrs: {
            ...node.fsrs,
            reps: 2,
            stability: 2.0,
            lastReviewedAt: new Date(
              fixedNow.getTime() - 7 * 24 * 3600 * 1000
            ).toISOString(),
            state: 'review' as const,
          },
        };
      }
      return node;
    });

    const overdueTasks: StudyTask[] = [
      {
        id: 'task-overdue-1',
        date: addDays(todayKey, -3),
        category: 'review',
        status: 'overdue',
        plannedMinutes: 30,
        actualMinutes: 0,
        courseId: 'course-math2',
        nodeId: qMath1!.nodeId,
        title: '逾期任务：中值定理二刷',
        priority: 1,
      },
      {
        id: 'task-overdue-2',
        date: addDays(todayKey, -2),
        category: 'practice',
        status: 'pending',
        plannedMinutes: 25,
        actualMinutes: 0,
        courseId: 'course-eng1',
        nodeId: qEng1!.nodeId,
        title: '逾期任务：真题阅读精读',
        priority: 2,
      },
    ];

    const richState: StudyAppState = {
      ...base,
      nodes: tunedNodes,
      mistakes: customMistakes,
      examReports: [overtimeReport, ...base.examReports],
      tasks: [...overdueTasks, ...base.tasks],
    };

    const report = buildDeterministicWeeklyCoachReport(richState, fixedNow);
    assertNoNaNOrDirtyText(report);

    expect(report.hasEnoughData).toBe(true);
    expect(report.metrics.activeStudyMinutes7d).toBeGreaterThan(0);
    expect(report.metrics.quizzesDone7d).toBeGreaterThan(0);
    expect(report.metrics.tasksCompleted7d).toBeGreaterThan(0);
    expect(report.metrics.unresolvedMistakes).toBe(4);
    expect(report.metrics.avgRetentionPct).toBeGreaterThan(0);
    expect(report.metrics.avgRetentionPct).toBeLessThanOrEqual(100);

    // Overtime blackholes identified & ordered
    expect(report.overtimeBlackholes.length).toBeGreaterThanOrEqual(2);
    expect(report.overtimeBlackholes.length).toBeLessThanOrEqual(3);
    for (const bh of report.overtimeBlackholes) {
      expect(bh.avgSeconds).toBeGreaterThan(bh.expectedSeconds);
      expect(bh.overtimeRatio).toBeGreaterThan(1.1);
    }

    // Mistake DNA top tags + exact 100% total for <= 4 tags
    expect(report.mistakeDna.length).toBe(3);
    expect(report.mistakeDna[0].tag).toBe('计算失误');
    expect(report.mistakeDna[0].count).toBe(2);
    expect(report.mistakeDna[0].pct).toBe(50);
    const pctSum = report.mistakeDna.reduce((sum, item) => sum + item.pct, 0);
    expect(pctSum).toBe(100);
    for (const dna of report.mistakeDna) {
      expect(dna.advice.length).toBeGreaterThan(10);
    }

    // FSRS top-5 forgetting nodes sorted ascending by retentionPct
    expect(report.topForgettingNodes).toHaveLength(5);
    for (let i = 1; i < report.topForgettingNodes.length; i += 1) {
      expect(report.topForgettingNodes[i].retentionPct).toBeGreaterThanOrEqual(
        report.topForgettingNodes[i - 1].retentionPct
      );
    }
    expect(report.topForgettingNodes[0].urgency).toBe('critical');
    expect(report.topForgettingNodes[0].retentionPct).toBeLessThan(60);

    // Schedule patch has 4-6 tasks + captures overdue IDs
    expect(report.schedulePatch.tasks.length).toBeGreaterThanOrEqual(4);
    expect(report.schedulePatch.tasks.length).toBeLessThanOrEqual(6);
    expect(report.schedulePatch.rescheduledOverdueIds).toContain('task-overdue-1');
    expect(report.schedulePatch.rescheduledOverdueIds).toContain('task-overdue-2');
  });

  it('applies schedule patch idempotently and undoes losslessly restoring dates & statuses', () => {
    const base = createFreshFormalStudyState(fixedNow);
    const todayKey = formatDateKey(fixedNow);
    const overdueA: StudyTask = {
      id: 'task-od-a',
      date: addDays(todayKey, -4),
      category: 'review',
      status: 'overdue',
      plannedMinutes: 30,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-1',
      title: '逾期：极限专题复盘',
      priority: 1,
    };
    const overdueB: StudyTask = {
      id: 'task-od-b',
      date: addDays(todayKey, -1),
      category: 'practice',
      status: 'in_progress',
      plannedMinutes: 25,
      actualMinutes: 10,
      courseId: 'course-eng1',
      nodeId: 'node-e1-1',
      title: '逾期：长难句未完成',
      priority: 2,
    };

    const initialState: StudyAppState = {
      ...base,
      tasks: [overdueA, overdueB, ...base.tasks],
    };
    const originalTaskCount = initialState.tasks.length;
    const report = buildDeterministicWeeklyCoachReport(initialState, fixedNow);

    // First apply
    const applied = applyWeeklyCoachPatchToState(initialState, report, fixedNow);
    expect(applied.addedCount).toBe(report.schedulePatch.tasks.length);
    expect(applied.rescheduledCount).toBe(2);
    expect(applied.nextTasks.length).toBe(
      originalTaskCount + report.schedulePatch.tasks.length
    );

    // Clean deterministic coach task IDs
    for (let idx = 0; idx < report.schedulePatch.tasks.length; idx += 1) {
      const expectedId = `coach-${report.schedulePatch.patchId}-${idx}`;
      expect(applied.undoSnapshot.addedTaskIds).toContain(expectedId);
      expect(applied.nextTasks.some((t) => t.id === expectedId)).toBe(true);
    }

    // Overdue tasks moved into next week with pending status
    const movedA = applied.nextTasks.find((t) => t.id === 'task-od-a');
    const movedB = applied.nextTasks.find((t) => t.id === 'task-od-b');
    expect(movedA?.status).toBe('pending');
    expect(movedB?.status).toBe('pending');
    expect(movedA!.date >= report.schedulePatch.weekStartDate).toBe(true);
    expect(movedB!.date >= report.schedulePatch.weekStartDate).toBe(true);

    // Idempotent second apply of the exact same report
    const stateAfterApply: StudyAppState = {
      ...initialState,
      tasks: applied.nextTasks,
      lastWeeklyCoachUndo: applied.undoSnapshot,
    };
    const reapplied = applyWeeklyCoachPatchToState(
      stateAfterApply,
      report,
      fixedNow
    );
    expect(reapplied.addedCount).toBe(0);
    expect(reapplied.rescheduledCount).toBe(0);
    expect(reapplied.nextTasks.length).toBe(applied.nextTasks.length);
    expect(reapplied.undoSnapshot.addedTaskIds).toEqual(
      applied.undoSnapshot.addedTaskIds
    );
    expect(reapplied.undoSnapshot.previousTaskStates).toEqual(
      applied.undoSnapshot.previousTaskStates
    );

    // Lossless undo
    const undone = undoWeeklyCoachPatchFromState(
      stateAfterApply,
      applied.undoSnapshot
    );
    expect(undone.removedCount).toBe(applied.addedCount);
    expect(undone.restoredCount).toBe(2);
    expect(undone.nextTasks.length).toBe(originalTaskCount);

    const restoredA = undone.nextTasks.find((t) => t.id === 'task-od-a');
    const restoredB = undone.nextTasks.find((t) => t.id === 'task-od-b');
    expect(restoredA?.date).toBe(overdueA.date);
    expect(restoredA?.status).toBe('overdue');
    expect(restoredB?.date).toBe(overdueB.date);
    expect(restoredB?.status).toBe('in_progress');
    expect(
      undone.nextTasks.some((t) =>
        t.id.startsWith(`coach-${report.schedulePatch.patchId}-`)
      )
    ).toBe(false);
  });

  it('falls back honestly to builtin attribution when external provider fails', async () => {
    const base = createFreshFormalStudyState(fixedNow);
    const brokenExternalState: StudyAppState = {
      ...base,
      aiConfig: {
        ...base.aiConfig,
        provider: 'gemini_api',
        geminiApiKey: '',
      },
    };

    const report = await generateWeeklyCoachReport(brokenExternalState, fixedNow);
    assertNoNaNOrDirtyText(report);
    expect(report.attribution.engine).toBe('builtin');
    expect(report.attribution.isLiveExternal).toBe(false);
    expect(report.attribution.fallbackReason).toBeTruthy();
    expect(report.schedulePatch.tasks.length).toBeGreaterThanOrEqual(4);
  });

  it('polishes copy via external provider while keeping metrics & schedulePatch 100% deterministic and sanitized', async () => {
    const demo = createDemoStudyState(fixedNow);
    const liveState: StudyAppState = {
      ...demo,
      aiConfig: {
        ...demo.aiConfig,
        provider: 'gemini_api',
        geminiApiKey: 'test-key-123',
        geminiModel: 'gemini-flash-latest',
      },
    };
    const baseline = buildDeterministicWeeklyCoachReport(liveState, fixedNow);

    vi.spyOn(aiProviders, 'invokeConfiguredProvider').mockResolvedValueOnce({
      text: JSON.stringify({
        headline: '**冲刺提速**：优先抢救高遗忘考点 🚀',
        executiveSummary:
          '本周保持了稳定的 **数二与英一** 复习节奏 🔥，建议下周继续聚焦薄弱节点与错因手术。',
        actionBullets: [
          '**48 小时内** 完成高遗忘节点 FSRS 复测 ✅',
          '对超时黑洞题型设置单题倒计时专练 🎯',
          '每日保留 15 分钟复核错因 DNA 清单',
        ],
      }),
      provider: 'gemini_api',
      model: 'gemini-flash-latest',
      httpStatus: 200,
      latencyMs: 312,
    });

    const report = await generateWeeklyCoachReport(liveState, fixedNow);
    assertNoNaNOrDirtyText(report);

    expect(report.attribution.engine).toBe('gemini_api');
    expect(report.attribution.model).toBe('gemini-flash-latest');
    expect(report.attribution.isLiveExternal).toBe(true);
    expect(report.headline).toContain('冲刺提速');
    expect(report.headline).not.toContain('**');
    expect(report.metrics).toEqual(baseline.metrics);
    expect(report.schedulePatch).toEqual(baseline.schedulePatch);
    expect(report.topForgettingNodes).toEqual(baseline.topForgettingNodes);
    expect(report.overtimeBlackholes).toEqual(baseline.overtimeBlackholes);
  });

  it('caps rescheduled overdue tasks at 6 and resists corrupt NaN fields', () => {
    const base = createFreshFormalStudyState(fixedNow);
    const todayKey = formatDateKey(fixedNow);
    const manyOverdue: StudyTask[] = Array.from({ length: 9 }, (_, i) => ({
      id: `od-cap-${i}`,
      date: addDays(todayKey, -(i + 1)),
      category: 'review',
      status: 'overdue',
      plannedMinutes: 25,
      actualMinutes: 0,
      courseId: 'course-math2',
      nodeId: 'node-m2-1',
      title: `逾期复盘 ${i + 1}`,
      priority: ((i % 3) + 1) as 1 | 2 | 3,
    }));

    const corruptState: StudyAppState = {
      ...base,
      tasks: [...manyOverdue, ...base.tasks],
      dailyStats: [
        {
          date: todayKey,
          focusMinutes: Number.NaN,
          targetMinutes: 240,
          tasksCompleted: Number.NaN,
          tasksPlanned: 4,
          distractionCount: 0,
          distractionMinutes: 0,
          quizAvgScore: null,
          masteryDelta: 0,
        },
      ],
      nodes: base.nodes.map((n, idx) =>
        idx === 0
          ? {
              ...n,
              mastery: Number.NaN,
              fsrs: { ...n.fsrs, stability: Number.NaN, reps: 1 },
            }
          : n
      ),
    };

    const report = buildDeterministicWeeklyCoachReport(corruptState, fixedNow);
    assertNoNaNOrDirtyText(report);
    expect(report.schedulePatch.rescheduledOverdueIds.length).toBe(6);
  });
});
