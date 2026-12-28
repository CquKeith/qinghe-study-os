import { describe, expect, it } from 'vitest';
import {
  LAN_COMPANION_MAX_AUDIO_ITEMS,
  LAN_COMPANION_MAX_MISTAKES,
  LAN_COMPANION_MAX_SYNC_BYTES,
  LAN_COMPANION_MAX_TASKS,
  LanSnapBridgeManager,
} from '../../electron/lanSnapBridge';
import {
  createDemoStudyState,
  createFreshFormalStudyState,
} from '../data/seedData';
import {
  applyLanCompanionMutations,
  buildLanCompanionSnapshot,
  cleanCompanionPlainText,
} from '../services/lanCompanionSync';
import type {
  FlashcardItem,
  LanCompanionSyncBatchEvent,
  MistakeItem,
  StudyAppState,
  StudyTask,
} from '../types';

function makeDateAtNoon(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

describe('LAN Mobile Companion All-in-One Bidirectional Sync', () => {
  describe('buildLanCompanionSnapshot', () => {
    it('prioritizes due/overdue unresolved mistakes, cleans markdown/LaTeX, caps at 40, and computes accurate stats', () => {
      const todayKey = '2026-12-28';
      const base = createDemoStudyState(makeDateAtNoon(todayKey));

      // Inject a rich set of synthetic mistakes: 1 resolved, 2 overdue, 1 due today, 1 future, plus markdown/LaTeX noise
      const customQuestions = [
        ...base.questions,
        {
          id: 'q-clean-md',
          courseId: 'course-math2',
          nodeId: 'node-m2-1',
          type: 'short_answer' as const,
          prompt:
            '### 求极限 **重点**：$\\lim_{x \\to 0} \\frac{\\tan x - \\sin x}{x^3}$ 并参考 [泰勒展开](https://example.com)',
          correctAnswer: '$\\frac{1}{2}$',
          explanation:
            '> 使用 `泰勒公式` 展开至 $x^3$ 阶，**切忌**直接等价替换相减。',
          difficulty: 3 as const,
        },
      ];

      const syntheticMistakes: MistakeItem[] = [
        {
          id: 'm-resolved',
          questionId: 'q-m2-1',
          courseId: 'course-math2',
          nodeId: 'node-m2-1',
          wrongAnswer: 'B',
          errorTag: '计算失误',
          aiDiagnosis: '已掌握',
          wrongCount: 9,
          resolved: true,
          lastWrongAt: '2026-12-20T08:00:00.000Z',
          nextReviewAt: '2026-12-21T08:00:00.000Z',
        },
        {
          id: 'm-future',
          questionId: 'q-m2-11',
          courseId: 'course-math2',
          nodeId: 'node-m2-3',
          wrongAnswer: 'C',
          errorTag: '思路卡壳',
          aiDiagnosis: '未来到期题',
          wrongCount: 5,
          resolved: false,
          lastWrongAt: '2026-12-27T08:00:00.000Z',
          nextReviewAt: '2027-01-05T08:00:00.000Z',
        },
        {
          id: 'm-due-today-high',
          questionId: 'q-clean-md',
          courseId: 'course-math2',
          nodeId: 'node-m2-1',
          wrongAnswer: '0',
          errorTag: '计算失误',
          aiDiagnosis: '```math\n\\frac{1}{2}\n``` **注意** $\\tan x - \\sin x$',
          wrongCount: 4,
          resolved: false,
          lastWrongAt: '2026-12-27T09:00:00.000Z',
          nextReviewAt: '2026-12-28T06:00:00.000Z',
        },
        {
          id: 'm-overdue-oldest',
          questionId: 'q-e1-2',
          courseId: 'course-eng1',
          nodeId: 'node-e1-3',
          wrongAnswer: 'A',
          errorTag: '词汇辨析',
          aiDiagnosis: '超期最早的错题',
          wrongCount: 2,
          resolved: false,
          lastWrongAt: '2026-12-23T08:00:00.000Z',
          nextReviewAt: '2026-12-25T08:00:00.000Z',
        },
        {
          id: 'm-due-today-low',
          questionId: 'q-bio-4',
          courseId: 'course-nju-bio',
          nodeId: 'node-bio-2',
          wrongAnswer: 'B',
          errorTag: '概念混淆',
          aiDiagnosis: '今天到期但错次较少',
          wrongCount: 1,
          resolved: false,
          lastWrongAt: '2026-12-26T08:00:00.000Z',
          nextReviewAt: '2026-12-28T06:00:00.000Z',
        },
      ];

      // Also add 45 extra future unresolved mistakes to test the 40-item cap
      for (let i = 0; i < 45; i += 1) {
        syntheticMistakes.push({
          id: `m-extra-${i}`,
          questionId: 'q-m2-1',
          courseId: 'course-math2',
          nodeId: 'node-m2-1',
          wrongAnswer: 'A',
          errorTag: '公式忘背',
          aiDiagnosis: `扩展错题 ${i}`,
          wrongCount: 1,
          resolved: false,
          lastWrongAt: '2026-12-20T08:00:00.000Z',
          nextReviewAt: '2027-01-10T08:00:00.000Z',
        });
      }

      const state: StudyAppState = {
        ...base,
        questions: customQuestions,
        mistakes: syntheticMistakes,
      };

      const snapshot = buildLanCompanionSnapshot(state, todayKey);
      expect(snapshot.mistakes.length).toBe(LAN_COMPANION_MAX_MISTAKES);
      expect(snapshot.mistakes.some((m) => m.id === 'm-resolved')).toBe(false);

      // Ordering: overdue oldest -> due today higher wrongCount -> due today lower wrongCount -> future
      expect(snapshot.mistakes[0].id).toBe('m-overdue-oldest');
      expect(snapshot.mistakes[1].id).toBe('m-due-today-high');
      expect(snapshot.mistakes[2].id).toBe('m-due-today-low');
      expect(snapshot.mistakes[3].id).toBe('m-future');

      // Accurate due count (only the 3 due/overdue unresolved ones)
      expect(snapshot.stats.dueMistakes).toBe(3);

      // Clean plain preview: zero broken markdown/latex tokens
      const cleanedItem = snapshot.mistakes[1];
      expect(cleanedItem.prompt).not.toMatch(/[*`$#]|https?:\/\/|\\frac/);
      expect(cleanedItem.correctAnswer).toContain('1/2');
      expect(cleanedItem.correctAnswer).not.toMatch(/[$\\]/);
      expect(cleanedItem.explanation).not.toMatch(/```|\*\*|`|\$/);

      // Direct plain text cleaner sanity
      expect(cleanCompanionPlainText('**Hello** `$x$` [link](http://a.b)')).toBe(
        'Hello x link'
      );
    });

    it('extracts up to 25 today tasks and balanced nighttime audio items across English, Bio, and Politics decks', () => {
      const todayKey = '2026-12-28';
      const base = createFreshFormalStudyState(makeDateAtNoon(todayKey));

      const tasks: StudyTask[] = [];
      for (let i = 0; i < 30; i += 1) {
        tasks.push({
          id: `task-today-${i}`,
          date: todayKey,
          category: i % 2 === 0 ? 'review' : 'practice',
          status: i < 5 ? 'completed' : 'pending',
          plannedMinutes: 30,
          actualMinutes: i < 5 ? 30 : 0,
          courseId: i % 2 === 0 ? 'course-math2' : 'course-eng1',
          nodeId: 'node-m2-1',
          title: `今日任务 ${i}`,
          priority: i < 10 ? 1 : 2,
        });
      }
      // Skipped & other-day tasks must be excluded
      tasks.push({
        id: 'task-skipped',
        date: todayKey,
        category: 'review',
        status: 'skipped',
        plannedMinutes: 20,
        actualMinutes: 0,
        courseId: 'course-math2',
        nodeId: 'node-m2-1',
        title: '已跳过任务',
        priority: 1,
      });
      tasks.push({
        id: 'task-tomorrow',
        date: '2026-12-29',
        category: 'new_learn',
        status: 'pending',
        plannedMinutes: 45,
        actualMinutes: 0,
        courseId: 'course-nju-bio',
        nodeId: 'node-bio-1',
        title: '明日任务',
        priority: 1,
      });

      const politicsCard: FlashcardItem = {
        id: 'fc-politics-1',
        deck: 'custom',
        courseId: 'course-politics',
        front: '矛盾的普遍性与特殊性辩证关系',
        back: '共性寓于个性之中，并通过个性表现出来；二者在一定条件下相互转化。',
        mnemonic: '共性在个性里，互相转化',
        tags: ['马原', '唯物辩证法'],
        frequency: 5,
        fsrs: {
          stability: 1.5,
          difficultyScore: 5.5,
          nextReviewAt: '2026-12-28T06:00:00.000Z',
          reps: 1,
          lapses: 0,
          state: 'review',
        },
      };

      const state: StudyAppState = {
        ...base,
        tasks,
        flashcards: [...base.flashcards, politicsCard],
      };

      const snapshot = buildLanCompanionSnapshot(state, todayKey);

      // Today tasks capped at 25, pending sorted before completed, accurate stats for all 30 non-skipped tasks
      expect(snapshot.tasks.length).toBe(LAN_COMPANION_MAX_TASKS);
      expect(snapshot.tasks.some((t) => t.id === 'task-skipped')).toBe(false);
      expect(snapshot.tasks.some((t) => t.id === 'task-tomorrow')).toBe(false);
      expect(snapshot.tasks[0].status).toBe('pending');
      expect(snapshot.tasks[0].estimatedMinutes).toBe(30);
      expect(snapshot.tasks[0].courseName).toBeTruthy();
      expect(snapshot.stats.todayTasksTotal).toBe(30);
      expect(snapshot.stats.todayTasksDone).toBe(5);

      // Audio items <= 40, exclude math_formula, include English + Bio + Politics
      expect(snapshot.audioItems.length).toBeGreaterThan(0);
      expect(snapshot.audioItems.length).toBeLessThanOrEqual(
        LAN_COMPANION_MAX_AUDIO_ITEMS
      );
      expect(snapshot.stats.audioReadyCount).toBe(snapshot.audioItems.length);
      expect(snapshot.audioItems.some((a) => a.deck === 'math_formula')).toBe(false);
      expect(snapshot.audioItems.some((a) => a.deck === 'english_vocab')).toBe(true);
      expect(snapshot.audioItems.some((a) => a.deck === 'bio_term')).toBe(true);
      expect(snapshot.audioItems.some((a) => a.id === 'fc-politics-1')).toBe(true);
      for (const item of snapshot.audioItems) {
        expect(item.speakText.length).toBeGreaterThan(0);
        expect(item.courseName.length).toBeGreaterThan(0);
        expect(Array.isArray(item.tags)).toBe(true);
      }
    });
  });

  describe('applyLanCompanionMutations', () => {
    it('updates mistake intervals (1/3/7/21), resolves accurately, toggles tasks, and stays strictly idempotent', () => {
      const todayKey = '2026-12-28';
      const base = createDemoStudyState(makeDateAtNoon(todayKey));
      const m1 = base.mistakes[0];
      const m2 = base.mistakes[1];
      const m3 = base.mistakes[2];
      const m4 = base.mistakes[3];
      const pendingTask = base.tasks.find(
        (t) => t.date === todayKey && t.status !== 'completed'
      )!;
      expect(pendingTask).toBeTruthy();

      // Prepare m2 with fsrsStage=1 so a 21-day review reaches reviewReps=2 and auto-resolves
      const seededMistakes = base.mistakes.map((m) =>
        m.id === m2.id
          ? { ...m, fsrsStage: 1, resolved: false }
          : m.id === m1.id
            ? { ...m, fsrsStage: 0, resolved: false }
            : m.id === m3.id
              ? { ...m, fsrsStage: 0, resolved: false }
              : m.id === m4.id
                ? { ...m, fsrsStage: 0, resolved: false }
                : m
      );
      const state: StudyAppState = { ...base, mistakes: seededMistakes };

      const batch1: LanCompanionSyncBatchEvent = {
        sessionId: 'lan-test-1',
        receivedAt: '2026-12-28T10:00:00.000Z',
        mistakeReviews: [
          {
            mutationId: 'mut-m1-1d',
            mistakeId: m1.id,
            intervalDays: 1,
            reviewedAt: '2026-12-28T10:00:00.000Z',
          },
          {
            mutationId: 'mut-m2-21d',
            mistakeId: m2.id,
            intervalDays: 21,
            reviewedAt: '2026-12-28T10:00:00.000Z',
          },
          {
            mutationId: 'mut-m3-7d',
            mistakeId: m3.id,
            intervalDays: 7,
            reviewedAt: '2026-12-28T10:00:00.000Z',
          },
          {
            mutationId: 'mut-m4-3d-resolved',
            mistakeId: m4.id,
            intervalDays: 3,
            markResolved: true,
            reviewedAt: '2026-12-28T10:00:00.000Z',
          },
          {
            mutationId: 'mut-missing',
            mistakeId: 'non-existent-mistake',
            intervalDays: 3,
            reviewedAt: '2026-12-28T10:00:00.000Z',
          },
        ],
        taskUpdates: [
          {
            mutationId: 'mut-t1-done',
            taskId: pendingTask.id,
            completed: true,
            updatedAt: '2026-12-28T10:05:00.000Z',
          },
        ],
      };

      const seen = new Set<string>();
      const pass1 = applyLanCompanionMutations(state, batch1, seen, todayKey);
      expect(pass1.result.mistakesAccepted).toBe(4);
      expect(pass1.result.mistakesDuplicate).toBe(0);
      expect(pass1.result.tasksAccepted).toBe(1);
      expect(pass1.result.tasksDuplicate).toBe(0);
      expect(pass1.result.ignored).toBe(1);
      expect(pass1.updatedSeenIds).toContain('mut-m1-1d');
      expect(pass1.updatedSeenIds).toContain('mut-t1-done');

      const updatedM1 = pass1.nextMistakes.find((m) => m.id === m1.id)!;
      const updatedM2 = pass1.nextMistakes.find((m) => m.id === m2.id)!;
      const updatedM3 = pass1.nextMistakes.find((m) => m.id === m3.id)!;
      const updatedM4 = pass1.nextMistakes.find((m) => m.id === m4.id)!;

      expect(updatedM1.fsrsStage).toBe(1);
      expect(updatedM1.resolved).toBe(false);
      expect(updatedM1.lastReviewedAt).toBe('2026-12-28T10:00:00.000Z');
      expect(updatedM1.nextReviewAt).toBe('2026-12-29T10:00:00.000Z');

      // m2 had stage 1 -> stage 2 with intervalDays=21 => auto-resolved!
      expect(updatedM2.fsrsStage).toBe(2);
      expect(updatedM2.resolved).toBe(true);
      expect(updatedM2.nextReviewAt).toBe('2027-01-18T10:00:00.000Z');

      // First review (stage 0 -> 1) with intervalDays=21 and without markResolved stays unresolved until rep 2
      const firstRep21 = applyLanCompanionMutations(
        state,
        {
          sessionId: 'lan-test-rep1',
          receivedAt: '2026-12-28T10:00:00.000Z',
          mistakeReviews: [
            {
              mutationId: 'mut-first-21',
              mistakeId: m1.id,
              intervalDays: 21,
              reviewedAt: '2026-12-28T10:00:00.000Z',
            },
          ],
          taskUpdates: [],
        },
        new Set<string>(),
        todayKey
      );
      const m1AfterFirst21 = firstRep21.nextMistakes.find((m) => m.id === m1.id)!;
      expect(m1AfterFirst21.fsrsStage).toBe(1);
      expect(m1AfterFirst21.resolved).toBe(false);

      // m3 intervalDays=7, stage 1 => unresolved
      expect(updatedM3.fsrsStage).toBe(1);
      expect(updatedM3.resolved).toBe(false);
      expect(updatedM3.nextReviewAt).toBe('2027-01-04T10:00:00.000Z');

      // m4 markResolved=true => resolved even with intervalDays=3
      expect(updatedM4.resolved).toBe(true);
      expect(updatedM4.nextReviewAt).toBe('2026-12-31T10:00:00.000Z');

      // Verify snapshot reflects updated nextReviewDate, reviewReps & stabilityDays
      const nextState: StudyAppState = {
        ...state,
        mistakes: pass1.nextMistakes,
        tasks: pass1.nextTasks,
      };
      const postSnap = buildLanCompanionSnapshot(nextState, todayKey);
      const snapM3 = postSnap.mistakes.find((m) => m.id === m3.id)!;
      expect(snapM3.nextReviewDate).toBe('2027-01-04');
      expect(snapM3.reviewReps).toBe(1);
      expect(snapM3.stabilityDays).toBe(7);

      // Task marked completed with completedAt
      const completedTask = pass1.nextTasks.find((t) => t.id === pendingTask.id)!;
      expect(completedTask.status).toBe('completed');
      expect(completedTask.completedAt).toBe('2026-12-28T10:05:00.000Z');

      // Replay exact same batch -> 100% idempotent duplicate skip
      const pass2 = applyLanCompanionMutations(
        nextState,
        batch1,
        new Set(pass1.updatedSeenIds),
        todayKey
      );
      expect(pass2.result.mistakesAccepted).toBe(0);
      expect(pass2.result.mistakesDuplicate).toBe(4);
      expect(pass2.result.tasksAccepted).toBe(0);
      expect(pass2.result.tasksDuplicate).toBe(1);
      expect(pass2.nextMistakes.find((m) => m.id === m1.id)!.fsrsStage).toBe(1);

      // Toggle task back to pending cleanly
      const pass3 = applyLanCompanionMutations(
        nextState,
        {
          sessionId: 'lan-test-1',
          receivedAt: '2026-12-28T10:10:00.000Z',
          mistakeReviews: [],
          taskUpdates: [
            {
              mutationId: 'mut-t1-undo',
              taskId: pendingTask.id,
              completed: false,
              updatedAt: '2026-12-28T10:10:00.000Z',
            },
          ],
        },
        new Set(pass1.updatedSeenIds),
        todayKey
      );
      expect(pass3.result.tasksAccepted).toBe(1);
      const reopenedTask = pass3.nextTasks.find((t) => t.id === pendingTask.id)!;
      expect(reopenedTask.status).toBe('pending');
      expect(reopenedTask.completedAt).toBeUndefined();
    });
  });

  describe('LanSnapBridgeManager HTTP integration', () => {
    it('serves /api/companion/snapshot, /api/companion/sync with auth/dedupe/413, and 4-tab mobile HTML', async () => {
      const receivedBatches: LanCompanionSyncBatchEvent[] = [];
      const manager = new LanSnapBridgeManager({
        onCompanionMutation: (batch) => receivedBatches.push(batch),
      });

      const todayKey = '2026-12-28';
      const demo = createDemoStudyState(makeDateAtNoon(todayKey));
      const snapshot = buildLanCompanionSnapshot(demo, todayKey);
      expect(snapshot.mistakes.length).toBeGreaterThan(0);
      expect(snapshot.tasks.length).toBeGreaterThan(0);
      expect(snapshot.audioItems.length).toBeGreaterThan(0);

      const syncMeta = manager.syncCompanionSnapshot(snapshot);
      expect(syncMeta.ok).toBe(true);
      expect(syncMeta.dueMistakes).toBe(snapshot.stats.dueMistakes);
      expect(syncMeta.taskCount).toBe(snapshot.tasks.length);

      const started = await manager.startSession('companion_hub');
      expect(started.ok).toBe(true);
      expect(started.session?.targetKind).toBe('companion_hub');
      const session = started.session!;
      const baseUrl = `http://127.0.0.1:${session.port}`;
      const badToken = session.token.startsWith('a')
        ? `b${session.token.slice(1)}`
        : `a${session.token.slice(1)}`;

      try {
        // --- 1. GET /api/companion/snapshot auth checks ---
        const snapMissing = await fetch(`${baseUrl}/api/companion/snapshot`);
        expect(snapMissing.status).toBe(401);

        const snapBad = await fetch(
          `${baseUrl}/api/companion/snapshot?token=${encodeURIComponent(badToken)}`
        );
        expect(snapBad.status).toBe(401);

        const snapValid = await fetch(
          `${baseUrl}/api/companion/snapshot?token=${encodeURIComponent(session.token)}`
        );
        expect(snapValid.status).toBe(200);
        const snapJson = (await snapValid.json()) as {
          ok: boolean;
          mistakes: unknown[];
          tasks: unknown[];
          audioItems: unknown[];
          stats: { dueMistakes: number; todayTasksTotal: number; audioReadyCount: number };
        };
        expect(snapJson.ok).toBe(true);
        expect(snapJson.mistakes.length).toBe(snapshot.mistakes.length);
        expect(snapJson.tasks.length).toBe(snapshot.tasks.length);
        expect(snapJson.audioItems.length).toBe(snapshot.audioItems.length);
        expect(snapJson.stats.dueMistakes).toBe(snapshot.stats.dueMistakes);

        // --- 2. POST /api/companion/sync auth + oversize + validation ---
        const firstMistake = snapshot.mistakes[0];
        const firstPendingTask =
          snapshot.tasks.find((t) => t.status !== 'completed') ?? snapshot.tasks[0];

        const syncNoToken = await fetch(`${baseUrl}/api/companion/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mistakeReviews: [], taskUpdates: [] }),
        });
        expect(syncNoToken.status).toBe(401);

        const syncBadHeaderToken = await fetch(`${baseUrl}/api/companion/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Lan-Token': badToken,
          },
          body: JSON.stringify({ mistakeReviews: [], taskUpdates: [] }),
        });
        expect(syncBadHeaderToken.status).toBe(401);

        const syncBadBodyToken = await fetch(`${baseUrl}/api/companion/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: badToken,
            mistakeReviews: [],
            taskUpdates: [],
          }),
        });
        expect(syncBadBodyToken.status).toBe(401);

        const oversizedBody = JSON.stringify({
          mistakeReviews: [],
          taskUpdates: [],
          padding: 'p'.repeat(LAN_COMPANION_MAX_SYNC_BYTES + 2048),
        });
        const syncOversized = await fetch(
          `${baseUrl}/api/companion/sync?token=${encodeURIComponent(session.token)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: oversizedBody,
          }
        );
        expect(syncOversized.status).toBe(413);

        const syncInvalidInterval = await fetch(
          `${baseUrl}/api/companion/sync?token=${encodeURIComponent(session.token)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mistakeReviews: [
                {
                  mutationId: 'bad-iv-1',
                  mistakeId: firstMistake.id,
                  intervalDays: 5,
                  reviewedAt: '2026-12-28T11:00:00.000Z',
                },
              ],
            }),
          }
        );
        expect(syncInvalidInterval.status).toBe(400);
        expect(receivedBatches).toHaveLength(0);

        // --- 3. Valid POST /api/companion/sync merge + duplicate mutationId ignored ---
        const payload = {
          token: session.token,
          mistakeReviews: [
            {
              mutationId: 'http-mut-m1',
              mistakeId: firstMistake.id,
              intervalDays: 7,
              reviewedAt: '2026-12-28T11:00:00.000Z',
            },
          ],
          taskUpdates: [
            {
              mutationId: 'http-mut-t1',
              taskId: firstPendingTask.id,
              completed: true,
              updatedAt: '2026-12-28T11:01:00.000Z',
            },
          ],
        };

        const syncOk1 = await fetch(`${baseUrl}/api/companion/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        expect(syncOk1.status).toBe(200);
        const okJson1 = (await syncOk1.json()) as {
          ok: boolean;
          acceptedMistakes: number;
          duplicateMistakes: number;
          acceptedTasks: number;
          duplicateTasks: number;
        };
        expect(okJson1.ok).toBe(true);
        expect(okJson1.acceptedMistakes).toBe(1);
        expect(okJson1.duplicateMistakes).toBe(0);
        expect(okJson1.acceptedTasks).toBe(1);
        expect(okJson1.duplicateTasks).toBe(0);
        expect(receivedBatches).toHaveLength(1);
        expect(receivedBatches[0].mistakeReviews[0].mistakeId).toBe(firstMistake.id);
        expect(receivedBatches[0].taskUpdates[0].taskId).toBe(firstPendingTask.id);

        // Cached snapshot reflects merged mutations immediately
        const cachedAfter = manager.getCompanionSnapshot();
        expect(cachedAfter.mistakes.some((m) => m.id === firstMistake.id)).toBe(
          false
        );
        expect(
          cachedAfter.tasks.find((t) => t.id === firstPendingTask.id)?.status
        ).toBe('completed');

        // Re-sending identical mutationIds must be ignored cleanly
        const syncDup = await fetch(
          `${baseUrl}/api/companion/sync?token=${encodeURIComponent(session.token)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mistakeReviews: payload.mistakeReviews,
              taskUpdates: payload.taskUpdates,
            }),
          }
        );
        expect(syncDup.status).toBe(200);
        const dupJson = (await syncDup.json()) as {
          ok: boolean;
          acceptedMistakes: number;
          duplicateMistakes: number;
          acceptedTasks: number;
          duplicateTasks: number;
        };
        expect(dupJson.ok).toBe(true);
        expect(dupJson.acceptedMistakes).toBe(0);
        expect(dupJson.duplicateMistakes).toBe(1);
        expect(dupJson.acceptedTasks).toBe(0);
        expect(dupJson.duplicateTasks).toBe(1);
        expect(receivedBatches).toHaveLength(1);

        // --- 4. Mobile HTML contains all 4 tabs cleanly with valid JS ---
        const htmlRes = await fetch(
          `${baseUrl}/snap?t=${encodeURIComponent(session.token)}`
        );
        expect(htmlRes.status).toBe(200);
        const html = await htmlRes.text();
        expect(html).toContain('拍照传图');
        expect(html).toContain('FSRS 闪卡');
        expect(html).toContain('错题快刷');
        expect(html).toContain('磨耳朵听背');
        expect(html).toContain('今日任务快勾');
        expect(html).toContain('1天重练');
        expect(html).toContain('3天巩固');
        expect(html).toContain('7天掌握');
        expect(html).toContain('21天已斩');
        expect(html).toContain('0.85×');
        expect(html).toContain('1.0×');
        expect(html).toContain('1.25×');
        expect(html).toContain('15m');
        expect(html).toContain('30m');
        expect(html).toContain('/api/companion/snapshot?token=');
        expect(html).toContain('/api/companion/sync?token=');
        expect(html).toContain('speechSynthesis');
        expect(html).toContain('var DEFAULT_TAB = "mistakes"');

        // Embedded mobile <script> must parse with zero JS syntax errors and zero Emoji in HTML
        const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
        expect(scriptMatch?.[1]).toBeTruthy();
        expect(() => new Function(scriptMatch![1])).not.toThrow();
        expect(/\p{Extended_Pictographic}/u.test(html)).toBe(false);

        // Header-auth snapshot & method guard
        const snapHeaderOk = await fetch(`${baseUrl}/api/companion/snapshot`, {
          method: 'GET',
          headers: { 'X-Lan-Token': session.token },
        });
        expect(snapHeaderOk.status).toBe(200);
        const snapWrongMethod = await fetch(
          `${baseUrl}/api/companion/snapshot?token=${encodeURIComponent(session.token)}`,
          { method: 'POST' }
        );
        expect(snapWrongMethod.status).toBe(405);

        // Tab query override (?tab=audio)
        const audioHtmlRes = await fetch(
          `${baseUrl}/snap?t=${encodeURIComponent(session.token)}&tab=audio`
        );
        expect(audioHtmlRes.status).toBe(200);
        expect(await audioHtmlRes.text()).toContain('var DEFAULT_TAB = "audio"');
      } finally {
        await manager.stopSession();
      }
    });
  });
});
