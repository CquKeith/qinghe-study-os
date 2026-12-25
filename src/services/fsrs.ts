import type {
  Course,
  FlashcardItem,
  FSRSRating,
  FSRSState,
  KnowledgeNode,
  MistakeItem,
  Question,
  QuizSession,
} from '../types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Convert a 0-100 exam/quiz score to an FSRS grade (1=Again, 2=Hard, 3=Good, 4=Easy).
 */
export function scoreToFSRSRating(score: number): FSRSRating {
  if (score < 60) return 1;
  if (score < 76) return 2;
  if (score < 92) return 3;
  return 4;
}

/**
 * FSRS power-law forgetting curve: R(t, S) = (1 + (19/81) * t / S)^(-0.5)
 * Returns estimated recall probability in [0, 1].
 */
export function calculateRetrievability(
  fsrs: FSRSState,
  now: Date = new Date()
): number {
  if (!fsrs.lastReviewedAt || fsrs.stability <= 0) {
    return fsrs.state === 'new' ? 0.5 : 0.35;
  }
  const elapsedDays = Math.max(
    0,
    (now.getTime() - new Date(fsrs.lastReviewedAt).getTime()) / MS_PER_DAY
  );
  const factor = 19 / 81;
  const r = Math.pow(1 + factor * (elapsedDays / Math.max(0.25, fsrs.stability)), -0.5);
  return Math.max(0, Math.min(1, Number(r.toFixed(4))));
}

/**
 * Calculate updated FSRS memory state after a review / quiz rating.
 * Inspired by FSRS v4.5 dynamics (difficulty mean-reversion + stability scaling).
 */
export function updateFSRSState(
  current: FSRSState,
  rating: FSRSRating,
  now: Date = new Date()
): FSRSState {
  const clamp = (v: number, min: number, max: number) =>
    Math.min(max, Math.max(min, v));

  const retrievability = calculateRetrievability(current, now);
  const baseDifficulty = current.difficultyScore || 5.5;

  const rawDeltaD = (3 - rating) * 0.72;
  const nextDifficulty = clamp(
    0.85 * (baseDifficulty + rawDeltaD) + 0.15 * 5.0,
    1.5,
    9.8
  );

  let nextStability = Math.max(0.5, current.stability || 1.0);
  let nextLapses = current.lapses;
  let nextState = current.state;

  if (rating === 1) {
    nextStability = clamp(nextStability * 0.38, 0.5, 2.0);
    nextLapses += 1;
    nextState = 'relearning';
  } else if (current.reps === 0 || current.state === 'new') {
    const initStabilityByRating: Record<FSRSRating, number> = {
      1: 0.5,
      2: 1.4,
      3: 3.1,
      4: 6.2,
    };
    nextStability = initStabilityByRating[rating];
    nextState = rating >= 3 ? 'review' : 'learning';
  } else {
    const difficultyFactor = Math.max(0.6, (11 - nextDifficulty) * 0.24);
    const forgettingBonus = Math.exp(0.8 * (1 - retrievability));
    const ratingMultiplier = rating === 2 ? 0.85 : rating === 3 ? 1.25 : 1.65;
    const growth = 1 + difficultyFactor * forgettingBonus * ratingMultiplier * 0.55;
    nextStability = clamp(nextStability * growth, 0.8, 120);
    nextState = 'review';
  }

  const intervalDays =
    rating === 1
      ? 0.5
      : rating === 2
        ? Math.max(1, Math.round(nextStability * 0.75 * 10) / 10)
        : Math.max(1, Math.round(nextStability * 10) / 10);

  const nextReviewDate = new Date(now.getTime() + intervalDays * MS_PER_DAY);

  return {
    stability: Number(nextStability.toFixed(2)),
    difficultyScore: Number(nextDifficulty.toFixed(2)),
    nextReviewAt: nextReviewDate.toISOString(),
    lastReviewedAt: now.toISOString(),
    reps: current.reps + 1,
    lapses: nextLapses,
    state: nextState,
  };
}

/**
 * Update mastery (0-100) smoothly using weighted blend of prior mastery and latest score.
 */
export function updateNodeMastery(
  currentMastery: number,
  quizScore: number,
  rating: FSRSRating
): number {
  const bonus = rating === 4 ? 4 : rating === 1 ? -6 : 0;
  const blended = Math.round(currentMastery * 0.55 + quizScore * 0.45 + bonus);
  return Math.max(8, Math.min(100, blended));
}

export function isNodeDue(node: KnowledgeNode, now: Date = new Date()): boolean {
  return new Date(node.fsrs.nextReviewAt).getTime() <= now.getTime();
}

/**
 * Review a FlashcardItem using the FSRS v4.5 algorithm and return the updated card.
 */
export function reviewFlashcard(
  card: FlashcardItem,
  rating: FSRSRating,
  now: Date = new Date()
): FlashcardItem {
  const nextFsrs = updateFSRSState(card.fsrs, rating, now);
  return {
    ...card,
    fsrs: nextFsrs,
  };
}

/**
 * Returns true if a flashcard is new or due for FSRS review at `now`.
 */
export function isFlashcardDue(card: FlashcardItem, now: Date = new Date()): boolean {
  if (card.fsrs.state === 'new' || card.fsrs.reps === 0) return true;
  const dueTs = new Date(card.fsrs.nextReviewAt).getTime();
  if (Number.isNaN(dueTs)) return true;
  return dueTs <= now.getTime();
}

/**
 * Preview human-readable next review intervals for FSRS rating buttons (1..4).
 */
export function previewFlashcardIntervals(
  fsrs: FSRSState,
  now: Date = new Date()
): Record<FSRSRating, string> {
  const formatInterval = (nextIso: string): string => {
    const diffHours = Math.max(
      1,
      Math.round((new Date(nextIso).getTime() - now.getTime()) / (60 * 60 * 1000))
    );
    if (diffHours < 24) return `${diffHours} 小时`;
    const days = Math.round((diffHours / 24) * 10) / 10;
    if (days >= 30) return `${Math.round(days / 30)} 个月`;
    return `${Number.isInteger(days) ? days : days.toFixed(1)} 天`;
  };

  return {
    1: formatInterval(updateFSRSState(fsrs, 1, now).nextReviewAt),
    2: formatInterval(updateFSRSState(fsrs, 2, now).nextReviewAt),
    3: formatInterval(updateFSRSState(fsrs, 3, now).nextReviewAt),
    4: formatInterval(updateFSRSState(fsrs, 4, now).nextReviewAt),
  };
}

export function getCriticalMemoryNodes(
  nodes: KnowledgeNode[],
  now: Date = new Date()
): KnowledgeNode[] {
  return [...nodes].sort((a, b) => {
    const rA = calculateRetrievability(a.fsrs, now);
    const rB = calculateRetrievability(b.fsrs, now);
    const scoreA = rA * 0.65 + (a.fsrs.stability / 15) * 0.35;
    const scoreB = rB * 0.65 + (b.fsrs.stability / 15) * 0.35;
    return scoreA - scoreB;
  });
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function uniquePush(target: Question[], seen: Set<string>, candidates: Question[], limit: number): number {
  let added = 0;
  for (const q of candidates) {
    if (added >= limit) break;
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    target.push(q);
    added += 1;
  }
  return added;
}

/**
 * Assemble an after-class immediate mastery quiz targeting one knowledge node.
 */
export function assembleAfterClassQuiz(
  node: KnowledgeNode,
  allQuestions: Question[],
  passThreshold: number,
  taskId?: string
): QuizSession {
  const nodeQuestions = allQuestions.filter((q) => q.nodeId === node.id);
  const courseFallback = allQuestions.filter(
    (q) => q.courseId === node.courseId && q.nodeId !== node.id
  );

  const objectiveQs = nodeQuestions.filter(
    (q) => q.type === 'single' || q.type === 'multi'
  );
  const subjectiveQs = nodeQuestions.filter(
    (q) => q.type === 'short_answer' || q.type === 'feynman'
  );

  const selected: Question[] = [];
  const seen = new Set<string>();
  if (subjectiveQs.length > 0) {
    uniquePush(selected, seen, objectiveQs, 2);
    uniquePush(selected, seen, subjectiveQs, 1);
    if (selected.length < 3) {
      uniquePush(selected, seen, nodeQuestions, 3 - selected.length);
    }
  } else {
    uniquePush(selected, seen, nodeQuestions, 3);
  }
  if (selected.length < 3) {
    uniquePush(selected, seen, courseFallback, 3 - selected.length);
  }

  return {
    id: makeId('quiz-ac'),
    mode: 'after_class',
    title: `随堂验真 · ${node.title}`,
    courseId: node.courseId,
    nodeIds: [node.id],
    taskId,
    questions: selected,
    answers: {},
    passThreshold,
    startedAt: new Date().toISOString(),
    status: 'in_progress',
  };
}

/**
 * Assemble Weekly Exam strictly following 60% recent nodes + 30% unresolved mistakes + 10% forgetting-critical nodes.
 */
export function assembleWeeklyExam(
  nodes: KnowledgeNode[],
  questions: Question[],
  mistakes: MistakeItem[],
  passThreshold: number,
  totalCount = 10,
  now: Date = new Date()
): QuizSession {
  const targetRecent = Math.round(totalCount * 0.6); // 6 for 10
  const targetMistake = Math.round(totalCount * 0.3); // 3 for 10
  const targetCritical = Math.max(1, totalCount - targetRecent - targetMistake); // 1 for 10

  const selected: Question[] = [];
  const seen = new Set<string>();

  // 1) 30% Unresolved mistake pool
  const unresolvedMistakeIds = new Set(
    mistakes
      .filter((m) => !m.resolved)
      .sort((a, b) => b.wrongCount - a.wrongCount)
      .map((m) => m.questionId)
  );
  const mistakeQuestions = questions.filter((q) => unresolvedMistakeIds.has(q.id));
  const mistakeBucket: Question[] = [];
  uniquePush(mistakeBucket, seen, mistakeQuestions, targetMistake);

  // 2) 10% Forgetting-critical / lowest FSRS stability & retrievability nodes
  const criticalNodes = getCriticalMemoryNodes(nodes, now);
  const criticalNodeIds = new Set(criticalNodes.slice(0, 4).map((n) => n.id));
  const criticalCandidates = questions.filter((q) => criticalNodeIds.has(q.nodeId));
  const criticalBucket: Question[] = [];
  uniquePush(criticalBucket, seen, criticalCandidates, targetCritical);

  // 3) 60% Recent learned/reviewed nodes
  const recentNodes = [...nodes].sort((a, b) => {
    const tA = a.fsrs.lastReviewedAt ? new Date(a.fsrs.lastReviewedAt).getTime() : 0;
    const tB = b.fsrs.lastReviewedAt ? new Date(b.fsrs.lastReviewedAt).getTime() : 0;
    return tB - tA;
  });
  const recentCandidates: Question[] = [];
  for (const n of recentNodes) {
    recentCandidates.push(...questions.filter((q) => q.nodeId === n.id));
  }
  const recentBucket: Question[] = [];
  uniquePush(recentBucket, seen, recentCandidates, targetRecent);

  selected.push(...recentBucket, ...mistakeBucket, ...criticalBucket);
  if (selected.length < totalCount) {
    const remaining = totalCount - selected.length;
    const extra = uniquePush(selected, seen, questions, remaining);
    recentBucket.push(...selected.slice(selected.length - extra));
  }

  return {
    id: makeId('quiz-wk'),
    mode: 'weekly',
    title: '28 考研综合周测（60%新学 · 30%错题 · 10%遗忘临界点）',
    nodeIds: Array.from(new Set(selected.map((q) => q.nodeId))),
    questions: selected,
    answers: {},
    passThreshold,
    startedAt: now.toISOString(),
    status: 'in_progress',
    composition: {
      recentCount: recentBucket.length,
      mistakeCount: mistakeBucket.length,
      criticalCount: criticalBucket.length,
    },
  };
}

/**
 * Assemble Monthly Mock Exam covering all active courses proportionally by Kaoyan stage weight.
 */
export function assembleMonthlyExam(
  courses: Course[],
  nodes: KnowledgeNode[],
  questions: Question[],
  mistakes: MistakeItem[],
  passThreshold: number,
  totalCount = 12,
  now: Date = new Date()
): QuizSession {
  const selected: Question[] = [];
  const seen = new Set<string>();
  const activeCourses = courses.length > 0 ? [...courses].sort((a, b) => b.weight - a.weight) : [];
  const totalWeight = activeCourses.reduce((sum, c) => sum + Math.max(0.2, c.weight), 0) || 1;

  const unresolvedSet = new Set(
    mistakes.filter((m) => !m.resolved).map((m) => m.questionId)
  );
  const nodeMasteryMap = new Map(nodes.map((n) => [n.id, n.mastery]));

  for (const course of activeCourses) {
    const share = Math.max(1, Math.round((Math.max(0.2, course.weight) / totalWeight) * totalCount));
    const courseQs = questions
      .filter((q) => q.courseId === course.id)
      .sort((a, b) => {
        const aBoost = (unresolvedSet.has(a.id) ? -25 : 0) + (nodeMasteryMap.get(a.nodeId) ?? 70);
        const bBoost = (unresolvedSet.has(b.id) ? -25 : 0) + (nodeMasteryMap.get(b.nodeId) ?? 70);
        return aBoost - bBoost;
      });
    uniquePush(selected, seen, courseQs, share);
  }

  if (selected.length < totalCount) {
    uniquePush(selected, seen, questions, totalCount - selected.length);
  }

  return {
    id: makeId('quiz-mo'),
    mode: 'monthly',
    title: `${now.getMonth() + 1} 月 28 考研全科阶段模拟`,
    nodeIds: Array.from(new Set(selected.map((q) => q.nodeId))),
    questions: selected.slice(0, totalCount),
    answers: {},
    passThreshold,
    startedAt: now.toISOString(),
    status: 'in_progress',
  };
}

/**
 * Assemble Mistake Drill targeting unresolved mistakes (optionally filtered by course).
 */
export function assembleMistakeDrillQuiz(
  mistakes: MistakeItem[],
  questions: Question[],
  passThreshold: number,
  courseId?: string,
  maxCount = 6
): QuizSession {
  const targetMistakes = mistakes
    .filter((m) => !m.resolved && (!courseId || m.courseId === courseId))
    .sort((a, b) => b.wrongCount - a.wrongCount);

  const qMap = new Map(questions.map((q) => [q.id, q]));
  const selected: Question[] = [];
  const seen = new Set<string>();

  for (const m of targetMistakes) {
    const q = qMap.get(m.questionId);
    if (q && !seen.has(q.id)) {
      seen.add(q.id);
      selected.push(q);
      if (selected.length >= maxCount) break;
    }
  }

  if (selected.length === 0) {
    const fallback = questions.filter((q) => !courseId || q.courseId === courseId);
    uniquePush(selected, seen, fallback, Math.min(4, fallback.length));
  }

  return {
    id: makeId('quiz-md'),
    mode: 'mistake_drill',
    title: '28 考研错题专项攻坚训练',
    courseId,
    nodeIds: Array.from(new Set(selected.map((q) => q.nodeId))),
    questions: selected,
    answers: {},
    passThreshold,
    startedAt: new Date().toISOString(),
    status: 'in_progress',
  };
}

/**
 * Assemble Lv.3 Exam Lock unlock quiz (focused 3-question Kaoyan unlock challenge).
 */
export function assembleExamLockQuiz(
  nodes: KnowledgeNode[],
  questions: Question[],
  mistakes: MistakeItem[],
  passThreshold: number,
  reason: string,
  questionCount = 3,
  excludeQuestionIds: string[] = []
): QuizSession {
  const excluded = new Set(excludeQuestionIds);
  const unresolvedSet = new Set(
    mistakes.filter((m) => !m.resolved).map((m) => m.questionId)
  );
  const nodeMasteryMap = new Map(nodes.map((n) => [n.id, n.mastery]));

  // Prioritize Math II & English I core questions + unresolved mistakes + quick objective items for crisp lock UX
  const prioritized = [...questions]
    .filter((q) => !excluded.has(q.id))
    .sort((a, b) => {
      const aCore = a.subjectKind === 'math2' || a.subjectKind === 'english1' ? -18 : 0;
      const bCore = b.subjectKind === 'math2' || b.subjectKind === 'english1' ? -18 : 0;
      const scoreA =
        aCore +
        (unresolvedSet.has(a.id) ? -35 : 0) +
        (a.type === 'single' || a.type === 'multi' ? -15 : 0) +
        (nodeMasteryMap.get(a.nodeId) ?? 70);
      const scoreB =
        bCore +
        (unresolvedSet.has(b.id) ? -35 : 0) +
        (b.type === 'single' || b.type === 'multi' ? -15 : 0) +
        (nodeMasteryMap.get(b.nodeId) ?? 70);
      return scoreA - scoreB;
    });

  const selected: Question[] = [];
  const seen = new Set<string>();
  uniquePush(selected, seen, prioritized, questionCount);
  if (selected.length < questionCount) {
    uniquePush(selected, seen, questions, questionCount - selected.length);
  }

  return {
    id: makeId('quiz-lock'),
    mode: 'lock_penalty',
    title: 'Lv.3 随堂考解锁验证 · 28 考研',
    nodeIds: Array.from(new Set(selected.map((q) => q.nodeId))),
    questions: selected,
    answers: {},
    passThreshold,
    startedAt: new Date().toISOString(),
    status: 'in_progress',
    triggerReason: reason,
  };
}
