import { describe, expect, it } from 'vitest';
import { createFreshFormalStudyState } from '../data/seedData';
import {
  FOUR_SUBJECT_MOCK_ORDER,
  NJU_BIOLOGY_BENCHMARKS,
  assembleAfterClassQuiz,
  assembleExamLockQuiz,
  assembleFullMockExam,
  assembleMistakeDrillQuiz,
  assembleMonthlyExam,
  assembleWeeklyExam,
  buildFullMockExamReport,
  calculateRetrievability,
  computeFourSubjectRadarSummary,
  getCriticalMemoryNodes,
  isFlashcardDue,
  previewFlashcardIntervals,
  reviewFlashcard,
  scoreToFSRSRating,
  updateFSRSState,
  updateNodeMastery,
} from '../services/fsrs';
import {
  STAGE_SUBJECT_SHARES,
  addDays,
  applyStageCourseWeights,
  calculateWorkloadMetrics,
  daysBetween,
  formatDateKey,
  generateDailySchedule,
  getSevenDayWorkload,
} from '../services/planner';
import { patchHeatmapDay, updateStreakOnActivity } from '../store/slices/storeHelpers';
import type {
  AnswerRecord,
  FSRSState,
  FullMockExamReport,
  FullMockSubject,
  MistakeItem,
  StudyTask,
} from '../types';

function assertNoNaNDeep(value: unknown, path = 'root'): void {
  if (typeof value === 'number') {
    expect(Number.isNaN(value), `Unexpected NaN at ${path}`).toBe(false);
    expect(Number.isFinite(value), `Unexpected non-finite number at ${path}`).toBe(true);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoNaNDeep(item, `${path}[${idx}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, val] of Object.entries(value)) {
      assertNoNaNDeep(val, `${path}.${key}`);
    }
  }
}

describe('FSRS memory scheduling & retention curve', () => {
  const fixedNow = new Date('2026-12-26T08:00:00.000Z');

  it('maps exam scores to FSRS ratings (1=Again .. 4=Easy) accurately', () => {
    expect(scoreToFSRSRating(0)).toBe(1);
    expect(scoreToFSRSRating(59)).toBe(1);
    expect(scoreToFSRSRating(60)).toBe(2);
    expect(scoreToFSRSRating(75)).toBe(2);
    expect(scoreToFSRSRating(76)).toBe(3);
    expect(scoreToFSRSRating(91)).toBe(3);
    expect(scoreToFSRSRating(92)).toBe(4);
    expect(scoreToFSRSRating(100)).toBe(4);
  });

  it('computes monotonically decaying retrievability bounded in [0, 1]', () => {
    const newState: FSRSState = {
      stability: 0,
      difficultyScore: 5.5,
      nextReviewAt: fixedNow.toISOString(),
      reps: 0,
      lapses: 0,
      state: 'new',
    };
    expect(calculateRetrievability(newState, fixedNow)).toBe(0.5);

    const reviewed: FSRSState = {
      stability: 10,
      difficultyScore: 5.0,
      lastReviewedAt: fixedNow.toISOString(),
      nextReviewAt: new Date(fixedNow.getTime() + 10 * 86_400_000).toISOString(),
      reps: 3,
      lapses: 0,
      state: 'review',
    };

    const rDay0 = calculateRetrievability(reviewed, fixedNow);
    const rDay5 = calculateRetrievability(reviewed, new Date(fixedNow.getTime() + 5 * 86_400_000));
    const rDay10 = calculateRetrievability(reviewed, new Date(fixedNow.getTime() + 10 * 86_400_000));
    const rDay40 = calculateRetrievability(reviewed, new Date(fixedNow.getTime() + 40 * 86_400_000));

    expect(rDay0).toBe(1);
    expect(rDay5).toBeLessThan(rDay0);
    expect(rDay10).toBeLessThan(rDay5);
    expect(rDay10).toBeCloseTo(0.9, 2);
    expect(rDay40).toBeLessThan(rDay10);
    expect(rDay40).toBeGreaterThan(0);
  });

  it('updates FSRS card and node states cleanly across ratings and lapses', () => {
    const formal = createFreshFormalStudyState();
    const card = formal.flashcards[0];

    expect(isFlashcardDue(card, fixedNow)).toBe(true);

    const previews = previewFlashcardIntervals(card.fsrs, fixedNow);
    expect(previews[1]).toContain('小时');
    expect(previews[3]).toContain('天');
    expect(previews[4]).toContain('天');

    const hardCard = reviewFlashcard(card, 2, fixedNow);
    const goodCard = reviewFlashcard(card, 3, fixedNow);
    const easyCard = reviewFlashcard(card, 4, fixedNow);

    expect(goodCard.fsrs.reps).toBe(1);
    expect(goodCard.fsrs.lapses).toBe(0);
    expect(goodCard.fsrs.state).toBe('review');
    expect(goodCard.fsrs.stability).toBeGreaterThan(hardCard.fsrs.stability);
    expect(easyCard.fsrs.stability).toBeGreaterThan(goodCard.fsrs.stability);
    expect(isFlashcardDue(goodCard, fixedNow)).toBe(false);

    // Subsequent review after 3 days grows stability; lapse resets to relearning
    const threeDaysLater = new Date(fixedNow.getTime() + 3 * 86_400_000);
    const secondGood = updateFSRSState(goodCard.fsrs, 3, threeDaysLater);
    expect(secondGood.reps).toBe(2);
    expect(secondGood.stability).toBeGreaterThan(goodCard.fsrs.stability);

    const lapsed = updateFSRSState(secondGood, 1, threeDaysLater);
    expect(lapsed.state).toBe('relearning');
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.stability).toBeLessThanOrEqual(2.0);
    expect(lapsed.stability).toBeGreaterThanOrEqual(0.5);

    // Mastery blend respects [8, 100] bounds
    expect(updateNodeMastery(0, 95, 4)).toBeGreaterThan(40);
    expect(updateNodeMastery(10, 0, 1)).toBe(8);
    expect(updateNodeMastery(100, 100, 4)).toBe(100);
  });

  it('orders forgetting-critical nodes and assembles targeted quiz sessions', () => {
    const formal = createFreshFormalStudyState();
    const nodes = formal.nodes.map((node, idx) =>
      idx === 0
        ? {
            ...node,
            fsrs: {
              stability: 0.6,
              difficultyScore: 8.5,
              lastReviewedAt: new Date(fixedNow.getTime() - 14 * 86_400_000).toISOString(),
              nextReviewAt: new Date(fixedNow.getTime() - 10 * 86_400_000).toISOString(),
              reps: 2,
              lapses: 2,
              state: 'relearning' as const,
            },
          }
        : {
            ...node,
            fsrs: {
              stability: 20,
              difficultyScore: 4.0,
              lastReviewedAt: fixedNow.toISOString(),
              nextReviewAt: new Date(fixedNow.getTime() + 20 * 86_400_000).toISOString(),
              reps: 5,
              lapses: 0,
              state: 'review' as const,
            },
          }
    );

    const critical = getCriticalMemoryNodes(nodes, fixedNow);
    expect(critical[0].id).toBe(formal.nodes[0].id);

    const afterClass = assembleAfterClassQuiz(nodes[0], formal.questions, 80, 'task-1');
    expect(afterClass.mode).toBe('after_class');
    expect(afterClass.questions.length).toBe(3);

    const mistakes: MistakeItem[] = formal.questions.slice(0, 4).map((q, i) => ({
      id: `m-fsrs-${i}`,
      questionId: q.id,
      courseId: q.courseId,
      nodeId: q.nodeId,
      wrongAnswer: 'A',
      errorTag: '概念混淆',
      aiDiagnosis: '测试错题',
      wrongCount: 4 - i,
      lastWrongAt: fixedNow.toISOString(),
      nextReviewAt: fixedNow.toISOString(),
      resolved: false,
    }));

    const weekly = assembleWeeklyExam(nodes, formal.questions, mistakes, 75, 10, fixedNow);
    expect(weekly.questions.length).toBe(10);
    expect(new Set(weekly.questions.map((q) => q.id)).size).toBe(10);
    expect(weekly.composition?.mistakeCount).toBe(3);
    expect(
      (weekly.composition?.recentCount ?? 0) +
        (weekly.composition?.mistakeCount ?? 0) +
        (weekly.composition?.criticalCount ?? 0)
    ).toBe(10);

    const monthly = assembleMonthlyExam(
      formal.courses,
      nodes,
      formal.questions,
      mistakes,
      75,
      12,
      fixedNow
    );
    expect(monthly.questions.length).toBe(12);

    const drill = assembleMistakeDrillQuiz(mistakes, formal.questions, 80, undefined, 6);
    expect(drill.questions.length).toBe(4);
    expect(drill.questions[0].id).toBe(mistakes[0].questionId);

    const lockQuiz = assembleExamLockQuiz(
      nodes,
      formal.questions,
      mistakes,
      80,
      '测试触发',
      3,
      [mistakes[0].questionId]
    );
    expect(lockQuiz.questions.length).toBe(3);
    expect(lockQuiz.questions.some((q) => q.id === mistakes[0].questionId)).toBe(false);
  });
});

describe('4-subject 500pt Full Mock assembly & NJU Biology radar ROI', () => {
  it('assembles all 4 Kaoyan full mock exams with exact section weights and report scaling', () => {
    const formal = createFreshFormalStudyState();

    const expected: Record<
      FullMockSubject,
      { maxScore: number; passLine: number; safeLine: number }
    > = {
      politics_100: { maxScore: 100, passLine: 55, safeLine: 72 },
      english1_100: { maxScore: 100, passLine: 55, safeLine: 72 },
      math2_150: { maxScore: 150, passLine: 90, safeLine: 115 },
      nju_bio_150: { maxScore: 150, passLine: 90, safeLine: 120 },
    };

    expect(FOUR_SUBJECT_MOCK_ORDER).toEqual([
      'politics_100',
      'english1_100',
      'math2_150',
      'nju_bio_150',
    ]);
    expect(NJU_BIOLOGY_BENCHMARKS.overall.maxScore).toBe(500);

    for (const subject of FOUR_SUBJECT_MOCK_ORDER) {
      const paper = assembleFullMockExam(subject, formal.questions, formal.nodes);
      const spec = expected[subject];

      expect(paper.subject).toBe(subject);
      expect(paper.durationMinutes).toBe(180);
      expect(paper.maxScore).toBe(spec.maxScore);
      expect(paper.passLine).toBe(spec.passLine);
      expect(paper.safeLine).toBe(spec.safeLine);
      expect(paper.questions.length).toBeGreaterThanOrEqual(10);

      const weightSum = paper.sections.reduce((acc, s) => acc + s.weightPoints, 0);
      expect(weightSum).toBe(spec.maxScore);

      const qIds = new Set(paper.questions.map((q) => q.id));
      expect(qIds.size).toBe(paper.questions.length);

      const resultsMap: Record<string, AnswerRecord> = {};
      for (const q of paper.questions) {
        resultsMap[q.id] = {
          questionId: q.id,
          userAnswer: q.correctAnswer,
          isCorrect: true,
          score: 80,
          aiFeedback: 'ok',
          answeredAt: '2026-12-26T10:00:00.000Z',
        };
      }
      const report = buildFullMockExamReport(paper, resultsMap, formal.nodes, 165);
      expect(report.scaledScore).toBe(Math.round(spec.maxScore * 0.8 * 10) / 10);
      expect(report.maxScore).toBe(spec.maxScore);
      expect(report.njuGapSummary.length).toBeGreaterThan(8);
    }
  });

  it('computes 0-NaN empty radar summary and accurate 500pt composite + 10h ROI diagnosis', () => {
    const emptyRadar = computeFourSubjectRadarSummary([]);
    assertNoNaNDeep(emptyRadar, 'emptyRadar');
    expect(emptyRadar.hasAnyMock).toBe(false);
    expect(emptyRadar.isAllFourCompleted).toBe(false);
    expect(emptyRadar.completedSubjectCount).toBe(0);
    expect(emptyRadar.compositeTotal).toBe(0);
    expect(emptyRadar.projectedTotal).toBeNull();
    expect(emptyRadar.gapToPassLine).toBeNull();
    expect(emptyRadar.gapToSafeLine).toBeNull();
    expect(emptyRadar.highestRoiSubject).toBeNull();
    expect(emptyRadar.compositeStatus).toBe('empty');
    expect(emptyRadar.subjects).toHaveLength(4);

    const makeReport = (
      id: string,
      subject: FullMockSubject,
      scaledScore: number,
      completedAt: string
    ): FullMockExamReport => {
      const bench = NJU_BIOLOGY_BENCHMARKS[subject];
      return {
        id,
        subject,
        title: bench.title,
        completedAt,
        durationUsedMinutes: 170,
        scaledScore,
        maxScore: bench.maxScore,
        passLine: bench.passLine,
        safeLine: bench.safeLine,
        sectionScores: [],
        njuGapSummary: 'test',
        topRoiTopics: [],
      };
    };

    // Politics has 2 attempts (older higher 74, newer 68); NJU Bio is below 90 passLine -> critical ROI
    const reports: FullMockExamReport[] = [
      makeReport('r-pol-1', 'politics_100', 74, '2026-12-20T10:00:00.000Z'),
      makeReport('r-pol-2', 'politics_100', 68, '2026-12-25T10:00:00.000Z'),
      makeReport('r-eng-1', 'english1_100', 72, '2026-12-25T15:00:00.000Z'),
      makeReport('r-m2-1', 'math2_150', 118, '2026-12-26T10:00:00.000Z'),
      makeReport('r-bio-1', 'nju_bio_150', 82, '2026-12-26T15:00:00.000Z'),
    ];

    const summary = computeFourSubjectRadarSummary(reports);
    assertNoNaNDeep(summary, 'populatedRadar');
    expect(summary.isAllFourCompleted).toBe(true);
    expect(summary.completedSubjectCount).toBe(4);
    expect(summary.completedMaxTotal).toBe(500);
    // Latest sum: 68 + 72 + 118 + 82 = 340
    expect(summary.compositeTotal).toBe(340);
    // Best sum: 74 + 72 + 118 + 82 = 346
    expect(summary.bestCompositeTotal).toBe(346);
    expect(summary.projectedTotal).toBe(340);
    expect(summary.gapToPassLine).toBe(0);
    expect(summary.gapToSafeLine).toBe(35);
    expect(summary.compositeStatus).toBe('above_pass');

    expect(summary.bySubject.politics_100.attempts).toBe(2);
    expect(summary.bySubject.politics_100.latestScore).toBe(68);
    expect(summary.bySubject.politics_100.bestScore).toBe(74);
    expect(summary.bySubject.nju_bio_150.status).toBe('below_pass');
    expect(summary.highestRoiSubject?.subject).toBe('nju_bio_150');
    expect(summary.highestRoiSubject?.urgency).toBe('critical_pass_line');
    expect((summary.highestRoiSubject?.estimated10hGain ?? 0) > 0).toBe(true);
  });
});

describe('Stage-aware Kaoyan planner (planner.ts)', () => {
  it('restarts a broken streak and counts a given date only once even after undo/redo', () => {
    const { studentProfile, heatmapHistory } = createFreshFormalStudyState();
    const last = patchHeatmapDay(heatmapHistory, '2026-12-30', { focusMinutes: 10 });
    const profile = { ...studentProfile, streakDays: 8 };
    const today = '2027-01-01';
    const done = patchHeatmapDay(last, today, { setTasksDone: 1 });
    const first = updateStreakOnActivity(profile, last, done, today);
    expect(first.streakDays).toBe(1);
    const undone = updateStreakOnActivity(first, done, last, today);
    expect(undone.streakDays).toBe(0);
    const redone = updateStreakOnActivity(undone, last, done, today);
    expect(redone.streakDays).toBe(1);
    const another = patchHeatmapDay(done, today, { quizzesDone: 1 });
    expect(updateStreakOnActivity(redone, done, another, today).streakDays).toBe(1);
  });

  it('preserves a legacy streak when old daily entries are missing', () => {
    const { studentProfile, heatmapHistory } = createFreshFormalStudyState();
    const profile = { ...studentProfile, streakDays: 8 };
    const today = '2027-01-01';
    const done = patchHeatmapDay(heatmapHistory, today, { vocabDone: 1 });
    const first = updateStreakOnActivity(profile, heatmapHistory, done, today);
    expect(first.streakDays).toBe(8);
    expect(updateStreakOnActivity(first, done, heatmapHistory, today).streakDays).toBe(8);
    const tomorrow = addDays(today, 1);
    const next = patchHeatmapDay(done, tomorrow, { focusMinutes: 1 });
    expect(updateStreakOnActivity(first, done, next, tomorrow).streakDays).toBe(9);
  });

  it('fills a seven-day plan around starter tasks and meal breaks without double booking', () => {
    const now = new Date(2026, 11, 26);
    const formal = createFreshFormalStudyState(now);
    const { tasks, addedCount } = generateDailySchedule(
      applyStageCourseWeights(formal.courses, 'foundation'),
      formal.nodes,
      formal.mistakes,
      formal.tasks,
      { ...formal.supervision, dailyBudgetMinutes: 360 },
      formatDateKey(now),
      7,
      'foundation'
    );
    expect(addedCount).toBeGreaterThan(0);
    expect(tasks).toEqual(expect.arrayContaining(formal.tasks));
    const minutes = (time: string) => {
      const [hours, mins] = time.split(':').map(Number);
      return hours * 60 + mins;
    };
    for (const date of new Set(tasks.map((task) => task.date))) {
      const day = tasks.filter((task) => task.date === date)
        .sort((a, b) => a.scheduledSlot!.localeCompare(b.scheduledSlot!));
      let previousEnd = minutes('08:30');
      for (const task of day) {
        const [start, end] = task.scheduledSlot!.split('-').map(minutes);
        expect(start, `${date} ${task.scheduledSlot}`).toBeGreaterThanOrEqual(previousEnd);
        expect(end - start).toBe(task.plannedMinutes);
        expect(end <= minutes('12:00') || start >= minutes('14:00')).toBe(true);
        expect(end <= minutes('17:30') || start >= minutes('19:00')).toBe(true);
        expect(end).toBeLessThanOrEqual(minutes('22:30'));
        previousEnd = end;
      }
    }
  });

  it('enforces stage share sums and rebalances course weights across foundation / reinforcement / sprint', () => {
    for (const stage of ['foundation', 'reinforcement', 'sprint'] as const) {
      const s = STAGE_SUBJECT_SHARES[stage];
      const total = s.kaoyan_math + s.kaoyan_english + s.kaoyan_major + s.kaoyan_politics;
      expect(total).toBeCloseTo(1.0, 5);
    }

    const formal = createFreshFormalStudyState();
    const foundationCourses = applyStageCourseWeights(formal.courses, 'foundation');
    const sprintCourses = applyStageCourseWeights(formal.courses, 'sprint');

    const mathFound = foundationCourses.find((c) => c.id === 'course-math2')!;
    const polFound = foundationCourses.find((c) => c.id === 'course-politics')!;
    const polSprint = sprintCourses.find((c) => c.id === 'course-politics')!;
    const bioFound = foundationCourses.find((c) => c.id === 'course-nju-bio')!;
    const bioSprint = sprintCourses.find((c) => c.id === 'course-nju-bio')!;

    expect(mathFound.weight).toBeGreaterThan(polFound.weight);
    expect(polSprint.dailyMinutes).toBeGreaterThan(polFound.dailyMinutes ?? 0);
    expect(bioSprint.weight).toBeGreaterThan(bioFound.weight);
  });

  it('computes calendar helpers, workload metrics, 7-day load and budget-bounded schedules', () => {
    expect(formatDateKey(new Date(2026, 11, 26))).toBe('2026-12-26');
    expect(addDays('2026-12-26', 6)).toBe('2027-01-01');
    expect(daysBetween('2026-12-26', '2027-01-01')).toBe(6);

    const formal = createFreshFormalStudyState();
    const startDate = '2026-12-26';
    const budget = 240;

    const sampleTasks: StudyTask[] = [
      {
        id: 't-overdue',
        date: '2026-12-24',
        category: 'review',
        status: 'pending',
        plannedMinutes: 30,
        actualMinutes: 0,
        courseId: 'course-math2',
        nodeId: 'node-m2-1',
        title: '逾期复习',
        priority: 1,
      },
      {
        id: 't-done',
        date: startDate,
        category: 'new_learn',
        status: 'completed',
        plannedMinutes: 60,
        actualMinutes: 60,
        courseId: 'course-math2',
        nodeId: 'node-m2-2',
        title: '已完成新学',
        priority: 1,
      },
    ];

    const metrics = calculateWorkloadMetrics(
      sampleTasks,
      formal.nodes,
      formal.mistakes,
      budget,
      startDate
    );
    assertNoNaNDeep(metrics, 'workloadMetrics');
    expect(metrics.overdueCount).toBe(1);
    expect(metrics.plannedMinutes).toBe(60);
    expect(metrics.completedMinutes).toBe(60);
    expect(metrics.remainingMinutes).toBe(0);
    expect(metrics.utilizationPct).toBe(25);

    const sevenDay = getSevenDayWorkload(sampleTasks, budget, startDate);
    expect(sevenDay).toHaveLength(7);
    expect(sevenDay[0].label).toBe('今天');
    expect(sevenDay[1].label).toBe('明天');
    expect(sevenDay[0].overloaded).toBe(false);

    const scheduleResult = generateDailySchedule(
      formal.courses,
      formal.nodes,
      [
        {
          id: 'm-plan-1',
          questionId: formal.questions[0].id,
          courseId: 'course-math2',
          nodeId: 'node-m2-1',
          wrongAnswer: 'B',
          errorTag: '计算失误',
          aiDiagnosis: '测试错题排程',
          wrongCount: 2,
          lastWrongAt: '2026-12-25T10:00:00.000Z',
          nextReviewAt: '2026-12-26T10:00:00.000Z',
          resolved: false,
        },
      ],
      [],
      { ...formal.supervision, dailyBudgetMinutes: budget },
      startDate,
      5,
      'sprint'
    );

    expect(scheduleResult.addedCount).toBeGreaterThan(0);
    expect(scheduleResult.tasks.some((t) => t.category === 'mistake')).toBe(true);

    // Every scheduled day strictly obeys dailyBudgetMinutes
    const dayTotals = new Map<string, number>();
    for (const task of scheduleResult.tasks) {
      dayTotals.set(task.date, (dayTotals.get(task.date) ?? 0) + task.plannedMinutes);
    }
    for (const [, totalMinutes] of dayTotals.entries()) {
      expect(totalMinutes).toBeLessThanOrEqual(budget);
    }
  });
});
