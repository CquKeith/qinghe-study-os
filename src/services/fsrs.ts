import type {
  AnswerRecord,
  Course,
  FlashcardItem,
  FSRSRating,
  FSRSState,
  FullMockExamPaper,
  FullMockExamReport,
  FullMockSection,
  FullMockSectionScore,
  FullMockSubject,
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

// ============================================================================
// v2.4.0 / v2.9.0 Full 3-Hour Kaoyan 4-Subject Mock Exam & NJU Biology Benchmarks
// ============================================================================

export const FOUR_SUBJECT_MOCK_ORDER: readonly FullMockSubject[] = [
  'politics_100',
  'english1_100',
  'math2_150',
  'nju_bio_150',
] as const;

export const NJU_BIOLOGY_BENCHMARKS = {
  overall: {
    university: '南京大学',
    major: '生物学',
    maxScore: 500,
    passLine: 340,
    safeLine: 375,
    label: '340+ 复试线 / 375+ 稳进线',
    politicsTarget: '72+',
    majorCourseTarget: '120+',
  },
  politics_100: {
    subject: 'politics_100' as FullMockSubject,
    courseId: 'course-politics',
    title: '考研政治全真模拟（100 分 · 180 分钟）',
    shortTitle: '考研政治',
    dayLabel: 'Day 1 上午',
    dayGroup: 1 as const,
    scheduleOrder: 1,
    maxScore: 100,
    passLine: 55,
    safeLine: 72,
    durationMinutes: 180,
    examWindowLabel: 'Day 1 08:30–11:30',
    window: '08:30–11:30',
    sectionsSummary: '单选 30 · 多选 35 · 材料分析 35',
  },
  english1_100: {
    subject: 'english1_100' as FullMockSubject,
    courseId: 'course-eng1',
    title: '考研英语一全真模拟（100 分 · 180 分钟）',
    shortTitle: '考研英语一',
    dayLabel: 'Day 1 下午',
    dayGroup: 1 as const,
    scheduleOrder: 2,
    maxScore: 100,
    passLine: 55,
    safeLine: 72,
    durationMinutes: 180,
    examWindowLabel: 'Day 1 14:00–17:00',
    window: '14:00–17:00',
    sectionsSummary: '词汇完形 15 · 阅读 40 · 翻译 15 · 作文 30',
  },
  math2_150: {
    subject: 'math2_150' as FullMockSubject,
    courseId: 'course-math2',
    title: '考研数学二全真模拟（150 分 · 180 分钟）',
    shortTitle: '考研数学二',
    dayLabel: 'Day 2 上午',
    dayGroup: 2 as const,
    scheduleOrder: 3,
    maxScore: 150,
    passLine: 90,
    safeLine: 115,
    durationMinutes: 180,
    examWindowLabel: 'Day 2 08:30–11:30',
    window: '08:30–11:30',
    sectionsSummary: '单选 50 · 多选辨析 30 · 综合解答 70',
  },
  nju_bio_150: {
    subject: 'nju_bio_150' as FullMockSubject,
    courseId: 'course-nju-bio',
    title: '南京大学生物学专业课全真模拟（150 分 · 180 分钟）',
    shortTitle: '南大生物学',
    dayLabel: 'Day 2 下午',
    dayGroup: 2 as const,
    scheduleOrder: 4,
    maxScore: 150,
    passLine: 90,
    safeLine: 120,
    durationMinutes: 180,
    examWindowLabel: 'Day 2 14:00–17:00',
    window: '14:00–17:00',
    sectionsSummary: '单选 45 · 多选 35 · 简答实验 70',
  },
} as const;

function pickDiverseQuestions(
  candidates: Question[],
  seen: Set<string>,
  limit: number,
  nodeMasteryMap: Map<string, number>
): Question[] {
  if (limit <= 0) return [];
  const available = candidates.filter((q) => !seen.has(q.id));
  if (available.length === 0) return [];

  // Sort primarily by lower mastery (high ROI practice) with slight jitter for fresh papers
  const ranked = available
    .map((q) => ({
      q,
      rank: (nodeMasteryMap.get(q.nodeId) ?? 72) + Math.random() * 14,
    }))
    .sort((a, b) => a.rank - b.rank)
    .map((item) => item.q);

  const picked: Question[] = [];
  const usedNodes = new Set<string>();

  // First pass: maximize chapter/node diversity
  for (const q of ranked) {
    if (picked.length >= limit) break;
    if (usedNodes.has(q.nodeId)) continue;
    usedNodes.add(q.nodeId);
    seen.add(q.id);
    picked.push(q);
  }

  // Second pass: fill remaining slots if needed
  if (picked.length < limit) {
    for (const q of ranked) {
      if (picked.length >= limit) break;
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      picked.push(q);
    }
  }

  return picked;
}

/**
 * Assemble a realistic 3-hour full-scale Kaoyan mock exam paper for any of the 4 subjects:
 * - Day 1 AM: Politics (100 pts / 180 min / 08:30–11:30)
 * - Day 1 PM: English I (100 pts / 180 min / 14:00–17:00)
 * - Day 2 AM: Math II (150 pts / 180 min / 08:30–11:30)
 * - Day 2 PM: NJU Biology (150 pts / 180 min / 14:00–17:00)
 */
export function assembleFullMockExam(
  subject: FullMockSubject,
  questions: Question[],
  nodes: KnowledgeNode[]
): FullMockExamPaper {
  const benchmark = NJU_BIOLOGY_BENCHMARKS[subject];
  const nodeMasteryMap = new Map(nodes.map((n) => [n.id, n.mastery]));
  const seen = new Set<string>();

  if (subject === 'politics_100') {
    const polPool = questions.filter(
      (q) => q.subjectKind === 'politics' || q.courseId === 'course-politics'
    );
    const pool = polPool.length > 0 ? polPool : questions;

    const singlePool = pool.filter((q) => q.type === 'single');
    const multiPool = pool.filter((q) => q.type === 'multi');
    const analysisPool = pool.filter(
      (q) => q.type === 'short_answer' || q.type === 'feynman'
    );

    const sec1Qs = pickDiverseQuestions(singlePool, seen, 6, nodeMasteryMap);
    if (sec1Qs.length < 6) {
      sec1Qs.push(
        ...pickDiverseQuestions(pool, seen, 6 - sec1Qs.length, nodeMasteryMap)
      );
    }

    const sec2Qs = pickDiverseQuestions(multiPool, seen, 6, nodeMasteryMap);
    if (sec2Qs.length < 6) {
      sec2Qs.push(
        ...pickDiverseQuestions(pool, seen, 6 - sec2Qs.length, nodeMasteryMap)
      );
    }

    const sec3Qs = pickDiverseQuestions(analysisPool, seen, 3, nodeMasteryMap);
    if (sec3Qs.length < 3) {
      sec3Qs.push(
        ...pickDiverseQuestions(pool, seen, 3 - sec3Qs.length, nodeMasteryMap)
      );
    }

    const sections: FullMockSection[] = [
      {
        id: 'sec-pol-single',
        label: '第一部分 · 单项选择题',
        weightPoints: 30,
        questionIds: sec1Qs.map((q) => q.id),
      },
      {
        id: 'sec-pol-multi',
        label: '第二部分 · 多项选择题',
        weightPoints: 35,
        questionIds: sec2Qs.map((q) => q.id),
      },
      {
        id: 'sec-pol-analysis',
        label: '第三部分 · 材料分析题',
        weightPoints: 35,
        questionIds: sec3Qs.map((q) => q.id),
      },
    ];

    return {
      id: makeId('fmock-pol'),
      subject: 'politics_100',
      title: benchmark.title,
      examWindowLabel: benchmark.examWindowLabel,
      durationMinutes: benchmark.durationMinutes,
      maxScore: benchmark.maxScore,
      passLine: benchmark.passLine,
      safeLine: benchmark.safeLine,
      sections,
      questions: [...sec1Qs, ...sec2Qs, ...sec3Qs],
    };
  }

  if (subject === 'nju_bio_150') {
    const bioPool = questions.filter(
      (q) => q.subjectKind === 'biology' || q.courseId === 'course-nju-bio'
    );
    const pool = bioPool.length > 0 ? bioPool : questions;

    const singlePool = pool.filter((q) => q.type === 'single');
    const multiPool = pool.filter((q) => q.type === 'multi');
    const subjPool = pool.filter(
      (q) => q.type === 'short_answer' || q.type === 'feynman'
    );

    const sec1Qs = pickDiverseQuestions(singlePool, seen, 6, nodeMasteryMap);
    if (sec1Qs.length < 6) {
      sec1Qs.push(
        ...pickDiverseQuestions(pool, seen, 6 - sec1Qs.length, nodeMasteryMap)
      );
    }

    const sec2Qs = pickDiverseQuestions(multiPool, seen, 4, nodeMasteryMap);
    if (sec2Qs.length < 4) {
      sec2Qs.push(
        ...pickDiverseQuestions(pool, seen, 4 - sec2Qs.length, nodeMasteryMap)
      );
    }

    const sec3Qs = pickDiverseQuestions(subjPool, seen, 4, nodeMasteryMap);
    if (sec3Qs.length < 4) {
      sec3Qs.push(
        ...pickDiverseQuestions(pool, seen, 4 - sec3Qs.length, nodeMasteryMap)
      );
    }

    const sections: FullMockSection[] = [
      {
        id: 'sec-bio-single',
        label: '第一部分 · 基础概念与定量单选',
        weightPoints: 45,
        questionIds: sec1Qs.map((q) => q.id),
      },
      {
        id: 'sec-bio-multi',
        label: '第二部分 · 分子与代谢机理多选',
        weightPoints: 35,
        questionIds: sec2Qs.map((q) => q.id),
      },
      {
        id: 'sec-bio-subjective',
        label: '第三部分 · 综合简答与实验设计压轴',
        weightPoints: 70,
        questionIds: sec3Qs.map((q) => q.id),
      },
    ];

    return {
      id: makeId('fmock-bio'),
      subject: 'nju_bio_150',
      title: benchmark.title,
      examWindowLabel: benchmark.examWindowLabel,
      durationMinutes: benchmark.durationMinutes,
      maxScore: benchmark.maxScore,
      passLine: benchmark.passLine,
      safeLine: benchmark.safeLine,
      sections,
      questions: [...sec1Qs, ...sec2Qs, ...sec3Qs],
    };
  }

  if (subject === 'math2_150') {
    const mathPool = questions.filter(
      (q) => q.subjectKind === 'math2' || q.courseId === 'course-math2'
    );
    const pool = mathPool.length > 0 ? mathPool : questions;

    const singlePool = pool.filter((q) => q.type === 'single');
    const multiPool = pool.filter((q) => q.type === 'multi');
    const subjPool = pool.filter(
      (q) => q.type === 'short_answer' || q.type === 'feynman'
    );

    const sec1Qs = pickDiverseQuestions(singlePool, seen, 6, nodeMasteryMap);
    if (sec1Qs.length < 6) {
      sec1Qs.push(
        ...pickDiverseQuestions(pool, seen, 6 - sec1Qs.length, nodeMasteryMap)
      );
    }

    const sec2Qs = pickDiverseQuestions(multiPool, seen, 4, nodeMasteryMap);
    if (sec2Qs.length < 4) {
      sec2Qs.push(
        ...pickDiverseQuestions(pool, seen, 4 - sec2Qs.length, nodeMasteryMap)
      );
    }

    const sec3Qs = pickDiverseQuestions(subjPool, seen, 4, nodeMasteryMap);
    if (sec3Qs.length < 4) {
      sec3Qs.push(
        ...pickDiverseQuestions(pool, seen, 4 - sec3Qs.length, nodeMasteryMap)
      );
    }

    const sections: FullMockSection[] = [
      {
        id: 'sec-m2-single',
        label: '第一部分 · 单选题',
        weightPoints: 50,
        questionIds: sec1Qs.map((q) => q.id),
      },
      {
        id: 'sec-m2-multi',
        label: '第二部分 · 多选与概念辨析',
        weightPoints: 30,
        questionIds: sec2Qs.map((q) => q.id),
      },
      {
        id: 'sec-m2-subjective',
        label: '第三部分 · 综合解答与证明',
        weightPoints: 70,
        questionIds: sec3Qs.map((q) => q.id),
      },
    ];

    return {
      id: makeId('fmock-m2'),
      subject: 'math2_150',
      title: benchmark.title,
      examWindowLabel: benchmark.examWindowLabel,
      durationMinutes: benchmark.durationMinutes,
      maxScore: benchmark.maxScore,
      passLine: benchmark.passLine,
      safeLine: benchmark.safeLine,
      sections,
      questions: [...sec1Qs, ...sec2Qs, ...sec3Qs],
    };
  }

  // English I (100 pts, 180 min, 14:00–17:00)
  const engPool = questions.filter(
    (q) => q.subjectKind === 'english1' || q.courseId === 'course-eng1'
  );
  const pool = engPool.length > 0 ? engPool : questions;

  // Section 2: Reading comprehension (2 full passages, 6-8 Qs) - pick passages first so they remain cohesive
  const passageGroupsMap = new Map<string, Question[]>();
  for (const q of pool) {
    const pTitle = q.passage?.title?.trim();
    if (!pTitle) continue;
    const list = passageGroupsMap.get(pTitle) ?? [];
    list.push(q);
    passageGroupsMap.set(pTitle, list);
  }

  const rankedPassages = Array.from(passageGroupsMap.entries())
    .map(([title, qs]) => {
      const avgMastery =
        qs.reduce((acc, q) => acc + (nodeMasteryMap.get(q.nodeId) ?? 72), 0) /
        Math.max(1, qs.length);
      return {
        title,
        qs,
        score: avgMastery + Math.random() * 18 - (qs.length >= 3 && qs.length <= 4 ? 10 : 0),
      };
    })
    .sort((a, b) => a.score - b.score);

  const sec2Qs: Question[] = [];
  for (const entry of rankedPassages.slice(0, 2)) {
    for (const q of entry.qs) {
      if (sec2Qs.length >= 8) break;
      if (!seen.has(q.id)) {
        seen.add(q.id);
        sec2Qs.push(q);
      }
    }
  }
  if (sec2Qs.length < 6) {
    const fallbackReading = pool.filter(
      (q) => Boolean(q.passage) || q.nodeId === 'node-e1-3' || q.nodeId === 'node-e1-4'
    );
    sec2Qs.push(
      ...pickDiverseQuestions(fallbackReading, seen, 6 - sec2Qs.length, nodeMasteryMap)
    );
  }

  // Section 1: Vocabulary & cloze discrimination (4 Qs -> 15 pts)
  const vocabPrimary = pool.filter(
    (q) => !q.passage && q.nodeId === 'node-e1-1'
  );
  const vocabSecondary = pool.filter(
    (q) =>
      !q.passage &&
      (q.nodeId === 'node-e1-5' ||
        ((q.type === 'single' || q.type === 'multi') &&
          q.nodeId !== 'node-e1-7' &&
          q.nodeId !== 'node-e1-8'))
  );
  const sec1Qs = pickDiverseQuestions(vocabPrimary, seen, 3, nodeMasteryMap);
  if (sec1Qs.length < 4) {
    sec1Qs.push(
      ...pickDiverseQuestions(
        [...vocabPrimary, ...vocabSecondary],
        seen,
        4 - sec1Qs.length,
        nodeMasteryMap
      )
    );
  }

  // Section 3: Long sentences & English-to-Chinese translation (2 Qs -> 15 pts)
  const transPrimary = pool.filter(
    (q) =>
      !q.passage &&
      (q.nodeId === 'node-e1-6' || q.nodeId === 'node-e1-2') &&
      (q.type === 'short_answer' || q.type === 'feynman')
  );
  const transSecondary = pool.filter(
    (q) => !q.passage && (q.nodeId === 'node-e1-6' || q.nodeId === 'node-e1-2')
  );
  const sec3Qs = pickDiverseQuestions(transPrimary, seen, 2, nodeMasteryMap);
  if (sec3Qs.length < 2) {
    sec3Qs.push(
      ...pickDiverseQuestions(
        transSecondary,
        seen,
        2 - sec3Qs.length,
        nodeMasteryMap
      )
    );
  }

  // Section 4: Part A & Part B Essay Writing (2 Qs -> 30 pts)
  const partAWriting = pool.filter(
    (q) => q.nodeId === 'node-e1-7' && (q.type === 'short_answer' || q.type === 'feynman')
  );
  const partBWriting = pool.filter(
    (q) => q.nodeId === 'node-e1-8' && (q.type === 'feynman' || q.type === 'short_answer')
  );
  const writingFallback = pool.filter(
    (q) =>
      q.nodeId === 'node-e1-7' ||
      q.nodeId === 'node-e1-8' ||
      q.type === 'short_answer' ||
      q.type === 'feynman'
  );
  const sec4Qs: Question[] = [];
  sec4Qs.push(...pickDiverseQuestions(partAWriting, seen, 1, nodeMasteryMap));
  sec4Qs.push(...pickDiverseQuestions(partBWriting, seen, 1, nodeMasteryMap));
  if (sec4Qs.length < 2) {
    sec4Qs.push(
      ...pickDiverseQuestions(
        writingFallback,
        seen,
        2 - sec4Qs.length,
        nodeMasteryMap
      )
    );
  }

  const sections: FullMockSection[] = [
    {
      id: 'sec-e1-vocab',
      label: 'Section I · 词汇与完形辨析',
      weightPoints: 15,
      questionIds: sec1Qs.map((q) => q.id),
    },
    {
      id: 'sec-e1-reading',
      label: 'Section II · 阅读理解',
      weightPoints: 40,
      questionIds: sec2Qs.map((q) => q.id),
    },
    {
      id: 'sec-e1-translation',
      label: 'Section III · 长难句与英译汉',
      weightPoints: 15,
      questionIds: sec3Qs.map((q) => q.id),
    },
    {
      id: 'sec-e1-writing',
      label: 'Section IV · 大小作文写作',
      weightPoints: 30,
      questionIds: sec4Qs.map((q) => q.id),
    },
  ];

  return {
    id: makeId('fmock-e1'),
    subject: 'english1_100',
    title: benchmark.title,
    examWindowLabel: benchmark.examWindowLabel,
    durationMinutes: benchmark.durationMinutes,
    maxScore: benchmark.maxScore,
    passLine: benchmark.passLine,
    safeLine: benchmark.safeLine,
    sections,
    questions: [...sec1Qs, ...sec2Qs, ...sec3Qs, ...sec4Qs],
  };
}

/**
 * Compute exact scaled section scores, NJU Biology benchmark gap diagnostics,
 * and Top-3 ROI topics for a completed 3-hour Full Mock Exam.
 */
export function buildFullMockExamReport(
  paper: FullMockExamPaper,
  answers: Record<string, AnswerRecord>,
  nodes: KnowledgeNode[],
  durationUsedMinutes: number
): FullMockExamReport {
  const questionMap = new Map(paper.questions.map((q) => [q.id, q]));
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const sectionScores: FullMockSectionScore[] = [];
  const topicLostPoints = new Map<string, { title: string; lostPoints: number }>();

  for (const section of paper.sections) {
    const qIds = section.questionIds;
    const count = Math.max(1, qIds.length);
    const pointsPerQuestion = section.weightPoints / count;

    let scoreSum = 0;
    for (const qId of qIds) {
      const rec = answers[qId];
      const qScore = rec ? Math.max(0, Math.min(100, rec.score)) : 0;
      scoreSum += qScore;

      const lost = ((100 - qScore) / 100) * pointsPerQuestion;
      if (lost > 0.05) {
        const q = questionMap.get(qId);
        const node = q ? nodeMap.get(q.nodeId) : undefined;
        const topicKey = q?.nodeId || section.id;
        const topicTitle = node?.title || section.label;
        const existing = topicLostPoints.get(topicKey) ?? {
          title: topicTitle,
          lostPoints: 0,
        };
        existing.lostPoints += lost;
        topicLostPoints.set(topicKey, existing);
      }
    }

    const avgPct = qIds.length > 0 ? scoreSum / qIds.length : 0;
    const accuracy = Math.round(avgPct);
    const earned = Math.min(
      section.weightPoints,
      Math.max(0, Math.round((avgPct / 100) * section.weightPoints * 10) / 10)
    );

    sectionScores.push({
      label: section.label,
      earned,
      total: section.weightPoints,
      accuracy,
    });
  }

  const rawScaledTotal = sectionScores.reduce((acc, s) => acc + s.earned, 0);
  const scaledScore = Math.min(
    paper.maxScore,
    Math.max(0, Math.round(rawScaledTotal * 10) / 10)
  );

  // Top-3 ROI topics ranked by weighted points recoverable
  const rankedLost = Array.from(topicLostPoints.values())
    .sort((a, b) => b.lostPoints - a.lostPoints)
    .slice(0, 3)
    .map((item) => `${item.title}（可提分 +${item.lostPoints.toFixed(1)}）`);

  const topRoiTopics =
    rankedLost.length > 0
      ? rankedLost
      : paper.questions
          .map((q) => nodeMap.get(q.nodeId))
          .filter((n): n is KnowledgeNode => Boolean(n))
          .sort((a, b) => a.mastery - b.mastery)
          .filter((n, idx, arr) => arr.findIndex((x) => x.id === n.id) === idx)
          .slice(0, 3)
          .map((n) => `${n.title}（高分巩固防遗忘）`);

  const subjectShort =
    NJU_BIOLOGY_BENCHMARKS[paper.subject]?.shortTitle ?? '考研科目';
  const weakestSection = [...sectionScores].sort(
    (a, b) => a.accuracy - b.accuracy
  )[0];
  const overallBench = NJU_BIOLOGY_BENCHMARKS.overall;

  let njuGapSummary: string;
  if (scaledScore >= paper.safeLine) {
    const surplus = (scaledScore - paper.safeLine).toFixed(1);
    njuGapSummary = `已超南京大学生物学${subjectShort}稳进线（${paper.safeLine} 分）+${surplus} 分，进入初试总分 ${overallBench.label} 的稳进梯队！建议保持 ${paper.examWindowLabel} 限时节奏，重点守住「${weakestSection?.label || '高权重板块'}」细节分。`;
  } else if (scaledScore >= paper.passLine) {
    const overPass = (scaledScore - paper.passLine).toFixed(1);
    const toSafe = (paper.safeLine - scaledScore).toFixed(1);
    njuGapSummary = `已站稳南京大学生物学${subjectShort}复试线（${paper.passLine} 分，高出 ${overPass} 分），距离稳进线（${paper.safeLine} 分）尚差 ${toSafe} 分；优先突破「${weakestSection?.label || '薄弱板块'}」与 Top-3 提分专题，即可有力支撑总分 ${overallBench.safeLine}+ 稳进目标。`;
  } else {
    const toPass = (paper.passLine - scaledScore).toFixed(1);
    const toSafe = (paper.safeLine - scaledScore).toFixed(1);
    njuGapSummary = `距南京大学生物学${subjectShort}复试线（${paper.passLine} 分）尚差 ${toPass} 分（距稳进线 ${paper.safeLine} 分差 ${toSafe} 分）。当前最急迫提分区在「${weakestSection?.label || '核心失分板块'}」（正确率 ${weakestSection?.accuracy ?? 0}%），建议立即针对 Top-3 高 ROI 专题强化训练，先守住初试 ${overallBench.passLine}+ 复试底线。`;
  }

  return {
    id: makeId('fmock-rpt'),
    subject: paper.subject,
    title: paper.title,
    completedAt: new Date().toISOString(),
    durationUsedMinutes: Math.max(1, Math.round(durationUsedMinutes)),
    scaledScore,
    maxScore: paper.maxScore,
    passLine: paper.passLine,
    safeLine: paper.safeLine,
    sectionScores,
    njuGapSummary,
    topRoiTopics,
  };
}

// ============================================================================
// v2.9.0 Four-Subject 500-Point NJU Biology Radar & 10-Hour ROI Diagnostics
// ============================================================================

export interface FourSubjectMockSlotSummary {
  subject: FullMockSubject;
  courseId: string;
  shortTitle: string;
  title: string;
  dayLabel: string;
  dayGroup: 1 | 2;
  examWindowLabel: string;
  window: string;
  sectionsSummary: string;
  maxScore: number;
  passLine: number;
  safeLine: number;
  attempts: number;
  latestScore: number | null;
  bestScore: number | null;
  latestCompletedAt: string | null;
  latestReport: FullMockExamReport | null;
  /** Normalized 0-100 score percentage for 4-axis RadarChart (0 when untested) */
  latestPct: number;
  /** Normalized 0-100 safeLine percentage for RadarChart target polygon */
  safeLinePct: number;
  /** Normalized 0-100 passLine percentage for RadarChart pass reference */
  passLinePct: number;
  /** Positive gap to reach NJU safeLine (0 if already >= safeLine; null if untested) */
  gapToSafeLine: number | null;
  /** Positive gap to reach NJU passLine (0 if already >= passLine; null if untested) */
  gapToPassLine: number | null;
  /** Estimated raw points recoverable in 10 focused hours (0 if untested or capped) */
  estimated10hGain: number;
  status: 'untested' | 'below_pass' | 'above_pass' | 'safe';
}

export interface FourSubjectRoiRecommendation {
  subject: FullMockSubject;
  shortTitle: string;
  dayLabel: string;
  currentScore: number;
  safeLine: number;
  passLine: number;
  maxScore: number;
  gapToSafeLine: number;
  gapToPassLine: number;
  estimated10hGain: number;
  urgency: 'critical_pass_line' | 'safe_line_push' | 'top_tier_polish';
  reason: string;
  focusAction: string;
}

export interface FourSubjectRadarSummary {
  totalReports: number;
  completedSubjectCount: number;
  hasAnyMock: boolean;
  isAllFourCompleted: boolean;
  subjects: FourSubjectMockSlotSummary[];
  bySubject: Record<FullMockSubject, FourSubjectMockSlotSummary>;
  /** Sum of latest real mock scores across completed subjects (0 when empty; exact 500-pt sum when 4/4 done) */
  compositeTotal: number;
  /** Sum of best real mock scores across completed subjects (0 when empty) */
  bestCompositeTotal: number;
  /** Sum of maxScore across completed subjects only (0 when empty, 500 when 4/4 done) */
  completedMaxTotal: number;
  /** 500-point projection: null when empty; equals compositeTotal when 4/4 done; uses single-subject passLine baseline for untested subjects when 1-3 done */
  projectedTotal: number | null;
  maxTotal: number;
  passLine: number;
  safeLine: number;
  /** Remaining points from compositeTotal to 340 passLine (null when empty, 0 if reached) */
  gapToPassLine: number | null;
  /** Remaining points from compositeTotal to 375 safeLine (null when empty, 0 if reached) */
  gapToSafeLine: number | null;
  /** Remaining points from projectedTotal to 375 safeLine (null when empty, 0 if reached) */
  projectedGapToSafeLine: number | null;
  compositeStatus: 'empty' | 'below_pass' | 'above_pass' | 'safe';
  /** Highest 10-hour ROI subject recommendation among tested subjects (null when reports.length === 0) */
  highestRoiSubject: FourSubjectRoiRecommendation | null;
}

const SUBJECT_ROI_META: Record<
  FullMockSubject,
  { yieldFactor: number; actionHint: string }
> = {
  politics_100: {
    yieldFactor: 1.15,
    actionHint: '集中二刷马原/毛中特高频多选陷阱，并背诵材料分析采分模板与时政热点',
  },
  english1_100: {
    yieldFactor: 0.82,
    actionHint: '优先拉满大小作文结构模板与高频翻译句型，再精拆阅读干扰项同义替换',
  },
  math2_150: {
    yieldFactor: 1.12,
    actionHint: '重点突破中值定理、二重积分与线代特征值综合解答题，演草纸限时练步骤分',
  },
  nju_bio_150: {
    yieldFactor: 1.25,
    actionHint: '紧扣生化代谢限速酶调控与分子/细胞实验设计 5 步采分词，高频大题抢分最快',
  },
};

function roundOneDecimal(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

function safeTimestamp(iso: string | undefined): number {
  if (!iso) return 0;
  const ts = new Date(iso).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

/**
 * Compute 4-subject latest/best mock scores, 500-point NJU Biology composite gauge
 * (passLine 340 / safeLine 375), per-subject gap-to-safe-line, and highest 10-hour ROI
 * subject recommendation. Strictly 0 / null safe with ZERO NaN when `reports.length === 0`.
 */
export function computeFourSubjectRadarSummary(
  reports: FullMockExamReport[]
): FourSubjectRadarSummary {
  const safeReports = Array.isArray(reports)
    ? reports.filter(
        (r): r is FullMockExamReport =>
          Boolean(r) &&
          typeof r.subject === 'string' &&
          FOUR_SUBJECT_MOCK_ORDER.includes(r.subject as FullMockSubject) &&
          typeof r.scaledScore === 'number' &&
          Number.isFinite(r.scaledScore)
      )
    : [];

  const overallBench = NJU_BIOLOGY_BENCHMARKS.overall;

  const slots: FourSubjectMockSlotSummary[] = FOUR_SUBJECT_MOCK_ORDER.map(
    (subject) => {
      const bench = NJU_BIOLOGY_BENCHMARKS[subject];
      const safeMax = Math.max(1, bench.maxScore);
      const subjectReports = safeReports
        .filter((r) => r.subject === subject)
        .sort(
          (a, b) => safeTimestamp(b.completedAt) - safeTimestamp(a.completedAt)
        );

      const safeLinePct = Math.round((bench.safeLine / safeMax) * 100);
      const passLinePct = Math.round((bench.passLine / safeMax) * 100);

      if (subjectReports.length === 0) {
        return {
          subject,
          courseId: bench.courseId,
          shortTitle: bench.shortTitle,
          title: bench.title,
          dayLabel: bench.dayLabel,
          dayGroup: bench.dayGroup,
          examWindowLabel: bench.examWindowLabel,
          window: bench.window,
          sectionsSummary: bench.sectionsSummary,
          maxScore: bench.maxScore,
          passLine: bench.passLine,
          safeLine: bench.safeLine,
          attempts: 0,
          latestScore: null,
          bestScore: null,
          latestCompletedAt: null,
          latestReport: null,
          latestPct: 0,
          safeLinePct,
          passLinePct,
          gapToSafeLine: null,
          gapToPassLine: null,
          estimated10hGain: 0,
          status: 'untested',
        };
      }

      const latestReport = subjectReports[0];
      const clampedScores = subjectReports.map((r) =>
        roundOneDecimal(Math.max(0, Math.min(bench.maxScore, r.scaledScore)))
      );
      const latestScore = clampedScores[0] ?? 0;
      const bestScore = roundOneDecimal(Math.max(...clampedScores));
      const latestPct = Math.max(
        0,
        Math.min(100, Math.round((latestScore / safeMax) * 100))
      );
      const gapToSafeLine = roundOneDecimal(
        Math.max(0, bench.safeLine - latestScore)
      );
      const gapToPassLine = roundOneDecimal(
        Math.max(0, bench.passLine - latestScore)
      );

      const headroom = Math.max(0, bench.maxScore - latestScore);
      const aboveSafeRoom = Math.max(
        0,
        bench.maxScore - Math.max(latestScore, bench.safeLine)
      );
      const belowPassBoost = latestScore < bench.passLine ? 1.35 : 1.0;
      const { yieldFactor } = SUBJECT_ROI_META[subject];
      const rawGain =
        (gapToSafeLine * 0.28 + aboveSafeRoom * 0.06) *
        yieldFactor *
        belowPassBoost;
      const estimated10hGain = roundOneDecimal(
        Math.min(headroom, bench.maxScore * 0.14, Math.max(0, rawGain))
      );

      const status: FourSubjectMockSlotSummary['status'] =
        latestScore >= bench.safeLine
          ? 'safe'
          : latestScore >= bench.passLine
            ? 'above_pass'
            : 'below_pass';

      return {
        subject,
        courseId: bench.courseId,
        shortTitle: bench.shortTitle,
        title: bench.title,
        dayLabel: bench.dayLabel,
        dayGroup: bench.dayGroup,
        examWindowLabel: bench.examWindowLabel,
        window: bench.window,
        sectionsSummary: bench.sectionsSummary,
        maxScore: bench.maxScore,
        passLine: bench.passLine,
        safeLine: bench.safeLine,
        attempts: subjectReports.length,
        latestScore,
        bestScore,
        latestCompletedAt: latestReport.completedAt,
        latestReport,
        latestPct,
        safeLinePct,
        passLinePct,
        gapToSafeLine,
        gapToPassLine,
        estimated10hGain,
        status,
      };
    }
  );

  const bySubject = slots.reduce(
    (acc, slot) => {
      acc[slot.subject] = slot;
      return acc;
    },
    {} as Record<FullMockSubject, FourSubjectMockSlotSummary>
  );

  const completedSlots = slots.filter((s) => s.latestScore !== null);
  const completedSubjectCount = completedSlots.length;
  const hasAnyMock = completedSubjectCount > 0;
  const isAllFourCompleted = completedSubjectCount === FOUR_SUBJECT_MOCK_ORDER.length;

  const compositeTotal = roundOneDecimal(
    completedSlots.reduce((sum, s) => sum + (s.latestScore ?? 0), 0)
  );
  const bestCompositeTotal = roundOneDecimal(
    completedSlots.reduce((sum, s) => sum + (s.bestScore ?? 0), 0)
  );
  const completedMaxTotal = completedSlots.reduce(
    (sum, s) => sum + s.maxScore,
    0
  );

  const projectedTotal = hasAnyMock
    ? roundOneDecimal(
        slots.reduce(
          (sum, s) =>
            sum + (s.latestScore !== null ? s.latestScore : s.passLine),
          0
        )
      )
    : null;

  const gapToPassLine = hasAnyMock
    ? roundOneDecimal(Math.max(0, overallBench.passLine - compositeTotal))
    : null;
  const gapToSafeLine = hasAnyMock
    ? roundOneDecimal(Math.max(0, overallBench.safeLine - compositeTotal))
    : null;
  const projectedGapToSafeLine =
    projectedTotal !== null
      ? roundOneDecimal(Math.max(0, overallBench.safeLine - projectedTotal))
      : null;

  const referenceTotalForStatus = isAllFourCompleted
    ? compositeTotal
    : (projectedTotal ?? 0);
  const compositeStatus: FourSubjectRadarSummary['compositeStatus'] = !hasAnyMock
    ? 'empty'
    : referenceTotalForStatus >= overallBench.safeLine
      ? 'safe'
      : referenceTotalForStatus >= overallBench.passLine
        ? 'above_pass'
        : 'below_pass';

  let highestRoiSubject: FourSubjectRoiRecommendation | null = null;
  if (completedSlots.length > 0) {
    const ranked = [...completedSlots].sort((a, b) => {
      if (b.estimated10hGain !== a.estimated10hGain) {
        return b.estimated10hGain - a.estimated10hGain;
      }
      const gapDiff = (b.gapToSafeLine ?? 0) - (a.gapToSafeLine ?? 0);
      if (gapDiff !== 0) return gapDiff;
      return b.maxScore - a.maxScore;
    });
    const top = ranked[0];
    const currentScore = top.latestScore ?? 0;
    const topGapSafe = top.gapToSafeLine ?? 0;
    const topGapPass = top.gapToPassLine ?? 0;
    const urgency: FourSubjectRoiRecommendation['urgency'] =
      topGapPass > 0
        ? 'critical_pass_line'
        : topGapSafe > 0
          ? 'safe_line_push'
          : 'top_tier_polish';

    const reason =
      urgency === 'critical_pass_line'
        ? `${top.shortTitle}当前 ${currentScore}/${top.maxScore} 分，低于南大单科复试线 ${top.passLine} 分（差 ${topGapPass} 分），属于一票否决级瓶颈；投入 10 小时预计可追回 +${top.estimated10hGain} 分。`
        : urgency === 'safe_line_push'
          ? `${top.shortTitle}距南大稳录线（${top.safeLine} 分）仍有 ${topGapSafe} 分高性价比空间，结合 ${top.maxScore} 分制杠杆，10 小时专项攻坚预计净增 +${top.estimated10hGain} 分。`
          : `已考科目均达南大稳录线！${top.shortTitle}（${currentScore}/${top.maxScore}）仍有最优拔高空间，投入 10 小时可继续拉开总分优势（约 +${top.estimated10hGain} 分）。`;

    highestRoiSubject = {
      subject: top.subject,
      shortTitle: top.shortTitle,
      dayLabel: top.dayLabel,
      currentScore,
      safeLine: top.safeLine,
      passLine: top.passLine,
      maxScore: top.maxScore,
      gapToSafeLine: topGapSafe,
      gapToPassLine: topGapPass,
      estimated10hGain: top.estimated10hGain,
      urgency,
      reason,
      focusAction: SUBJECT_ROI_META[top.subject].actionHint,
    };
  }

  return {
    totalReports: safeReports.length,
    completedSubjectCount,
    hasAnyMock,
    isAllFourCompleted,
    subjects: slots,
    bySubject,
    compositeTotal,
    bestCompositeTotal,
    completedMaxTotal,
    projectedTotal,
    maxTotal: overallBench.maxScore,
    passLine: overallBench.passLine,
    safeLine: overallBench.safeLine,
    gapToPassLine,
    gapToSafeLine,
    projectedGapToSafeLine,
    compositeStatus,
    highestRoiSubject,
  };
}
