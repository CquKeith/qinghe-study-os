import type {
  FlashcardDeckKind,
  LanCompanionAudioItem,
  LanCompanionMistakeInterval,
  LanCompanionMistakeItem,
  LanCompanionMistakeMutation,
  LanCompanionSnapshot,
  LanCompanionTaskItem,
  LanCompanionTaskMutation,
  LanFsrsDueCard,
  LanFsrsDueSnapshot,
  LanFsrsRatingKey,
  LanFsrsReviewItem,
  TaskCategory,
  TaskStatus,
} from '../../src/types/index';

export const LAN_SNAP_DEFAULT_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const LAN_SNAP_MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
export const LAN_FSRS_MAX_SYNC_BYTES = 256 * 1024; // 256 KB
export const LAN_FSRS_MAX_BATCH_REVIEWS = 200;
export const LAN_FSRS_MAX_DUE_CARDS = 200;
export const LAN_COMPANION_MAX_SYNC_BYTES = 256 * 1024; // 256 KB
export const LAN_COMPANION_MAX_MISTAKES = 40;
export const LAN_COMPANION_MAX_TASKS = 25;
export const LAN_COMPANION_MAX_AUDIO_ITEMS = 40;
export const LAN_COMPANION_MAX_BATCH_MUTATIONS = 200;
export const LAN_FSRS_MAX_DEDUPE_IDS = 5000;
export const LAN_COMPANION_MAX_DEDUPE_IDS = 5000;
const VALID_LAN_FSRS_RATINGS = new Set<LanFsrsRatingKey>([
  'again',
  'hard',
  'good',
  'easy',
]);
const VALID_COMPANION_INTERVALS = new Set<LanCompanionMistakeInterval>([
  1,
  3,
  7,
  21,
]);
const VALID_TASK_STATUSES = new Set<TaskStatus>([
  'pending',
  'in_progress',
  'completed',
  'skipped',
  'overdue',
]);
const VALID_TASK_CATEGORIES = new Set<TaskCategory>([
  'new_learn',
  'review',
  'practice',
  'mistake',
]);
const VALID_FLASHCARD_DECKS = new Set<FlashcardDeckKind>([
  'english_vocab',
  'math_formula',
  'bio_term',
  'custom',
]);

export function createEmptyFsrsSnapshot(): LanFsrsDueSnapshot {
  return {
    cards: [],
    totalDue: 0,
    reviewedToday: 0,
    dailyGoal: 30,
    streakDays: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeLanFsrsCard(raw: unknown): LanFsrsDueCard | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<LanFsrsDueCard>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 128) : '';
  const front = typeof obj.front === 'string' ? obj.front.trim().slice(0, 512) : '';
  const back = typeof obj.back === 'string' ? obj.back.trim().slice(0, 1024) : '';
  if (!id || !front || !back) return null;

  const validDecks = new Set(['english_vocab', 'math_formula', 'bio_term', 'custom']);
  const deck =
    typeof obj.deck === 'string' && validDecks.has(obj.deck)
      ? (obj.deck as LanFsrsDueCard['deck'])
      : 'custom';
  const validStates = new Set(['new', 'learning', 'review', 'relearning']);
  const state =
    typeof obj.state === 'string' && validStates.has(obj.state)
      ? (obj.state as LanFsrsDueCard['state'])
      : 'new';

  const cleanOpt = (val: unknown, maxLen: number): string | undefined => {
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim().slice(0, maxLen);
    return trimmed || undefined;
  };

  const tags = Array.isArray(obj.tags)
    ? obj.tags
        .filter((t): t is string => typeof t === 'string' && Boolean(t.trim()))
        .map((t) => t.trim().slice(0, 48))
        .slice(0, 6)
    : [];

  let intervals: Record<LanFsrsRatingKey, string> | undefined;
  if (obj.intervals && typeof obj.intervals === 'object' && !Array.isArray(obj.intervals)) {
    const rawInt = obj.intervals as Partial<Record<LanFsrsRatingKey, unknown>>;
    if (
      typeof rawInt.again === 'string' &&
      typeof rawInt.hard === 'string' &&
      typeof rawInt.good === 'string' &&
      typeof rawInt.easy === 'string'
    ) {
      intervals = {
        again: rawInt.again.trim().slice(0, 24),
        hard: rawInt.hard.trim().slice(0, 24),
        good: rawInt.good.trim().slice(0, 24),
        easy: rawInt.easy.trim().slice(0, 24),
      };
    }
  }

  return {
    id,
    deck,
    courseId: cleanOpt(obj.courseId, 64) || 'course-eng1',
    front,
    ...(cleanOpt(obj.phonetic, 96) ? { phonetic: cleanOpt(obj.phonetic, 96) } : {}),
    ...(cleanOpt(obj.pos, 48) ? { pos: cleanOpt(obj.pos, 48) } : {}),
    back,
    ...(cleanOpt(obj.secondaryMeaning, 320)
      ? { secondaryMeaning: cleanOpt(obj.secondaryMeaning, 320) }
      : {}),
    ...(cleanOpt(obj.mnemonic, 320) ? { mnemonic: cleanOpt(obj.mnemonic, 320) } : {}),
    ...(cleanOpt(obj.example, 512) ? { example: cleanOpt(obj.example, 512) } : {}),
    ...(cleanOpt(obj.exampleZh, 512) ? { exampleZh: cleanOpt(obj.exampleZh, 512) } : {}),
    ...(cleanOpt(obj.latex, 512) ? { latex: cleanOpt(obj.latex, 512) } : {}),
    tags,
    state,
    reps: Number.isFinite(obj.reps) ? Math.max(0, Math.floor(Number(obj.reps))) : 0,
    lapses: Number.isFinite(obj.lapses) ? Math.max(0, Math.floor(Number(obj.lapses))) : 0,
    ...(intervals ? { intervals } : {}),
  };
}

export function sanitizeLanFsrsSnapshot(
  input: Partial<LanFsrsDueSnapshot> | null | undefined
): LanFsrsDueSnapshot {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return createEmptyFsrsSnapshot();
  }
  const cards: LanFsrsDueCard[] = [];
  const seenIds = new Set<string>();
  if (Array.isArray(input.cards)) {
    for (const raw of input.cards) {
      if (cards.length >= LAN_FSRS_MAX_DUE_CARDS) break;
      const clean = sanitizeLanFsrsCard(raw);
      if (!clean || seenIds.has(clean.id)) continue;
      seenIds.add(clean.id);
      cards.push(clean);
    }
  }

  const totalDue =
    typeof input.totalDue === 'number' && Number.isFinite(input.totalDue)
      ? Math.max(cards.length, Math.floor(input.totalDue))
      : cards.length;
  const reviewedToday =
    typeof input.reviewedToday === 'number' && Number.isFinite(input.reviewedToday)
      ? Math.max(0, Math.floor(input.reviewedToday))
      : 0;
  const dailyGoal =
    typeof input.dailyGoal === 'number' && Number.isFinite(input.dailyGoal)
      ? Math.max(1, Math.min(500, Math.floor(input.dailyGoal)))
      : 30;
  const streakDays =
    typeof input.streakDays === 'number' && Number.isFinite(input.streakDays)
      ? Math.max(0, Math.floor(input.streakDays))
      : 0;
  const updatedAt =
    typeof input.updatedAt === 'string' && Number.isFinite(Date.parse(input.updatedAt))
      ? input.updatedAt
      : new Date().toISOString();

  return {
    cards,
    totalDue,
    reviewedToday,
    dailyGoal,
    streakDays,
    updatedAt,
  };
}

export function parseAndValidateFsrsSyncReviews(
  rawReviews: unknown
): { ok: true; reviews: LanFsrsReviewItem[] } | { ok: false; error: string } {
  if (!Array.isArray(rawReviews)) {
    return { ok: false, error: '请求体缺少有效的 reviews 数组。' };
  }
  if (rawReviews.length > LAN_FSRS_MAX_BATCH_REVIEWS) {
    return {
      ok: false,
      error: `单次同步记录数超过上限（最多 ${LAN_FSRS_MAX_BATCH_REVIEWS} 条）。`,
    };
  }

  const normalized: LanFsrsReviewItem[] = [];
  for (let i = 0; i < rawReviews.length; i += 1) {
    const item = rawReviews[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `reviews[${i}] 格式无效，必须为对象。` };
    }
    const rec = item as Record<string, unknown>;
    const reviewId = typeof rec.reviewId === 'string' ? rec.reviewId.trim() : '';
    const cardId = typeof rec.cardId === 'string' ? rec.cardId.trim() : '';
    const rating = rec.rating;
    const reviewedAt = typeof rec.reviewedAt === 'string' ? rec.reviewedAt.trim() : '';

    if (!reviewId || reviewId.length > 128) {
      return { ok: false, error: `reviews[${i}].reviewId 缺失或超过长度限制。` };
    }
    if (!cardId || cardId.length > 128) {
      return { ok: false, error: `reviews[${i}].cardId 缺失或超过长度限制。` };
    }
    if (
      typeof rating !== 'string' ||
      !VALID_LAN_FSRS_RATINGS.has(rating as LanFsrsRatingKey)
    ) {
      return {
        ok: false,
        error: `reviews[${i}].rating 无效，仅允许 again / hard / good / easy。`,
      };
    }
    const parsedTs = Date.parse(reviewedAt);
    if (!reviewedAt || !Number.isFinite(parsedTs)) {
      return {
        ok: false,
        error: `reviews[${i}].reviewedAt 必须为合法 ISO 时间字符串。`,
      };
    }

    normalized.push({
      reviewId,
      cardId,
      rating: rating as LanFsrsRatingKey,
      reviewedAt: new Date(parsedTs).toISOString(),
    });
  }

  return { ok: true, reviews: normalized };
}

export function createEmptyCompanionSnapshot(): LanCompanionSnapshot {
  return {
    mistakes: [],
    tasks: [],
    audioItems: [],
    stats: {
      dueMistakes: 0,
      todayTasksDone: 0,
      todayTasksTotal: 0,
      audioReadyCount: 0,
      streakDays: 0,
    },
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeLanCompanionMistake(raw: unknown): LanCompanionMistakeItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<LanCompanionMistakeItem>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 128) : '';
  const prompt = typeof obj.prompt === 'string' ? obj.prompt.trim().slice(0, 600) : '';
  if (!id || !prompt) return null;

  const cleanStr = (val: unknown, fallback: string, maxLen: number): string => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim().slice(0, maxLen);
    return trimmed || fallback;
  };

  const nextReviewDate =
    typeof obj.nextReviewDate === 'string' && obj.nextReviewDate.trim()
      ? obj.nextReviewDate.trim().slice(0, 32)
      : undefined;
  const stabilityDays =
    typeof obj.stabilityDays === 'number' && Number.isFinite(obj.stabilityDays)
      ? Math.max(1, Math.min(365, Math.floor(obj.stabilityDays)))
      : undefined;
  const reviewReps =
    typeof obj.reviewReps === 'number' && Number.isFinite(obj.reviewReps)
      ? Math.max(0, Math.floor(obj.reviewReps))
      : undefined;

  return {
    id,
    courseId: cleanStr(obj.courseId, 'course-general', 64),
    courseName: cleanStr(obj.courseName, '错题复刷', 64),
    nodeTitle: cleanStr(obj.nodeTitle, '核心考点', 128),
    prompt,
    correctAnswer: cleanStr(obj.correctAnswer, '参见解析', 400),
    explanation: cleanStr(obj.explanation, '复盘关键解题思路与易错条件。', 800),
    errorTag: cleanStr(obj.errorTag, '易错点', 48),
    wrongCount:
      typeof obj.wrongCount === 'number' && Number.isFinite(obj.wrongCount)
        ? Math.max(1, Math.floor(obj.wrongCount))
        : 1,
    ...(nextReviewDate ? { nextReviewDate } : {}),
    ...(stabilityDays !== undefined ? { stabilityDays } : {}),
    ...(reviewReps !== undefined ? { reviewReps } : {}),
    resolved: Boolean(obj.resolved),
  };
}

export function sanitizeLanCompanionTask(raw: unknown): LanCompanionTaskItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<LanCompanionTaskItem>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 128) : '';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 200) : '';
  if (!id || !title) return null;

  const status: TaskStatus =
    typeof obj.status === 'string' && VALID_TASK_STATUSES.has(obj.status as TaskStatus)
      ? (obj.status as TaskStatus)
      : 'pending';
  const category: TaskCategory =
    typeof obj.category === 'string' &&
    VALID_TASK_CATEGORIES.has(obj.category as TaskCategory)
      ? (obj.category as TaskCategory)
      : 'review';

  return {
    id,
    courseId:
      typeof obj.courseId === 'string' && obj.courseId.trim()
        ? obj.courseId.trim().slice(0, 64)
        : 'course-general',
    courseName:
      typeof obj.courseName === 'string' && obj.courseName.trim()
        ? obj.courseName.trim().slice(0, 64)
        : '今日学习',
    title,
    date:
      typeof obj.date === 'string' && obj.date.trim()
        ? obj.date.trim().slice(0, 32)
        : new Date().toISOString().slice(0, 10),
    estimatedMinutes:
      typeof obj.estimatedMinutes === 'number' && Number.isFinite(obj.estimatedMinutes)
        ? Math.max(5, Math.min(480, Math.floor(obj.estimatedMinutes)))
        : 25,
    status,
    category,
  };
}

export function sanitizeLanCompanionAudioItem(raw: unknown): LanCompanionAudioItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<LanCompanionAudioItem>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 128) : '';
  const speakText =
    typeof obj.speakText === 'string' ? obj.speakText.trim().slice(0, 600) : '';
  if (!id || !speakText) return null;

  const deck: FlashcardDeckKind =
    typeof obj.deck === 'string' &&
    VALID_FLASHCARD_DECKS.has(obj.deck as FlashcardDeckKind)
      ? (obj.deck as FlashcardDeckKind)
      : 'custom';
  const title =
    typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim().slice(0, 160)
      : speakText.slice(0, 64);
  const translation =
    typeof obj.translation === 'string' && obj.translation.trim()
      ? obj.translation.trim().slice(0, 600)
      : undefined;
  const tags = Array.isArray(obj.tags)
    ? obj.tags
        .filter((t): t is string => typeof t === 'string' && Boolean(t.trim()))
        .map((t) => t.trim().slice(0, 48))
        .slice(0, 6)
    : [];

  return {
    id,
    deck,
    courseName:
      typeof obj.courseName === 'string' && obj.courseName.trim()
        ? obj.courseName.trim().slice(0, 64)
        : '夜间听背',
    title,
    speakText,
    ...(translation ? { translation } : {}),
    tags,
  };
}

export function sanitizeLanCompanionSnapshot(
  input: Partial<LanCompanionSnapshot> | null | undefined
): LanCompanionSnapshot {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return createEmptyCompanionSnapshot();
  }

  const mistakes: LanCompanionMistakeItem[] = [];
  const seenMistakeIds = new Set<string>();
  if (Array.isArray(input.mistakes)) {
    for (const raw of input.mistakes) {
      if (mistakes.length >= LAN_COMPANION_MAX_MISTAKES) break;
      const clean = sanitizeLanCompanionMistake(raw);
      if (!clean || seenMistakeIds.has(clean.id)) continue;
      seenMistakeIds.add(clean.id);
      mistakes.push(clean);
    }
  }

  const tasks: LanCompanionTaskItem[] = [];
  const seenTaskIds = new Set<string>();
  if (Array.isArray(input.tasks)) {
    for (const raw of input.tasks) {
      if (tasks.length >= LAN_COMPANION_MAX_TASKS) break;
      const clean = sanitizeLanCompanionTask(raw);
      if (!clean || seenTaskIds.has(clean.id)) continue;
      seenTaskIds.add(clean.id);
      tasks.push(clean);
    }
  }

  const audioItems: LanCompanionAudioItem[] = [];
  const seenAudioIds = new Set<string>();
  if (Array.isArray(input.audioItems)) {
    for (const raw of input.audioItems) {
      if (audioItems.length >= LAN_COMPANION_MAX_AUDIO_ITEMS) break;
      const clean = sanitizeLanCompanionAudioItem(raw);
      if (!clean || seenAudioIds.has(clean.id)) continue;
      seenAudioIds.add(clean.id);
      audioItems.push(clean);
    }
  }

  const rawStats =
    input.stats && typeof input.stats === 'object' && !Array.isArray(input.stats)
      ? input.stats
      : undefined;
  const completedInTasks = tasks.filter((t) => t.status === 'completed').length;
  const dueMistakes =
    typeof rawStats?.dueMistakes === 'number' && Number.isFinite(rawStats.dueMistakes)
      ? Math.max(0, Math.floor(rawStats.dueMistakes))
      : mistakes.filter((m) => !m.resolved).length;
  const todayTasksTotal =
    typeof rawStats?.todayTasksTotal === 'number' &&
    Number.isFinite(rawStats.todayTasksTotal)
      ? Math.max(tasks.length, Math.floor(rawStats.todayTasksTotal))
      : tasks.length;
  const todayTasksDone =
    typeof rawStats?.todayTasksDone === 'number' &&
    Number.isFinite(rawStats.todayTasksDone)
      ? Math.max(0, Math.min(todayTasksTotal, Math.floor(rawStats.todayTasksDone)))
      : completedInTasks;
  const audioReadyCount =
    typeof rawStats?.audioReadyCount === 'number' &&
    Number.isFinite(rawStats.audioReadyCount)
      ? Math.max(audioItems.length, Math.floor(rawStats.audioReadyCount))
      : audioItems.length;
  const streakDays =
    typeof rawStats?.streakDays === 'number' && Number.isFinite(rawStats.streakDays)
      ? Math.max(0, Math.floor(rawStats.streakDays))
      : 0;
  const updatedAt =
    typeof input.updatedAt === 'string' && Number.isFinite(Date.parse(input.updatedAt))
      ? input.updatedAt
      : new Date().toISOString();

  return {
    mistakes,
    tasks,
    audioItems,
    stats: {
      dueMistakes,
      todayTasksDone,
      todayTasksTotal,
      audioReadyCount,
      streakDays,
    },
    updatedAt,
  };
}

export function parseAndValidateCompanionMutations(
  rawMistakes: unknown,
  rawTasks: unknown
):
  | {
      ok: true;
      mistakeReviews: LanCompanionMistakeMutation[];
      taskUpdates: LanCompanionTaskMutation[];
    }
  | { ok: false; error: string } {
  if (rawMistakes === undefined && rawTasks === undefined) {
    return {
      ok: false,
      error: '请求体必须包含 mistakeReviews 或 taskUpdates 数组。',
    };
  }
  if (rawMistakes !== undefined && !Array.isArray(rawMistakes)) {
    return { ok: false, error: 'mistakeReviews 必须为数组。' };
  }
  if (rawTasks !== undefined && !Array.isArray(rawTasks)) {
    return { ok: false, error: 'taskUpdates 必须为数组。' };
  }

  const mistakesArr = Array.isArray(rawMistakes) ? rawMistakes : [];
  const tasksArr = Array.isArray(rawTasks) ? rawTasks : [];
  if (mistakesArr.length + tasksArr.length > LAN_COMPANION_MAX_BATCH_MUTATIONS) {
    return {
      ok: false,
      error: `单次伴侣同步记录数超过上限（最多 ${LAN_COMPANION_MAX_BATCH_MUTATIONS} 条）。`,
    };
  }

  const mistakeReviews: LanCompanionMistakeMutation[] = [];
  for (let i = 0; i < mistakesArr.length; i += 1) {
    const item = mistakesArr[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `mistakeReviews[${i}] 格式无效，必须为对象。` };
    }
    const rec = item as Record<string, unknown>;
    const mutationId =
      typeof rec.mutationId === 'string' ? rec.mutationId.trim() : '';
    const mistakeId =
      typeof rec.mistakeId === 'string' ? rec.mistakeId.trim() : '';
    const intervalDays = rec.intervalDays;
    const reviewedAt =
      typeof rec.reviewedAt === 'string' ? rec.reviewedAt.trim() : '';

    if (!mutationId || mutationId.length > 128) {
      return {
        ok: false,
        error: `mistakeReviews[${i}].mutationId 缺失或超过长度限制。`,
      };
    }
    if (!mistakeId || mistakeId.length > 128) {
      return {
        ok: false,
        error: `mistakeReviews[${i}].mistakeId 缺失或超过长度限制。`,
      };
    }
    if (
      typeof intervalDays !== 'number' ||
      !VALID_COMPANION_INTERVALS.has(intervalDays as LanCompanionMistakeInterval)
    ) {
      return {
        ok: false,
        error: `mistakeReviews[${i}].intervalDays 无效，仅允许 1 / 3 / 7 / 21。`,
      };
    }
    if (rec.markResolved !== undefined && typeof rec.markResolved !== 'boolean') {
      return {
        ok: false,
        error: `mistakeReviews[${i}].markResolved 必须为布尔值。`,
      };
    }
    const parsedTs = Date.parse(reviewedAt);
    if (!reviewedAt || !Number.isFinite(parsedTs)) {
      return {
        ok: false,
        error: `mistakeReviews[${i}].reviewedAt 必须为合法 ISO 时间字符串。`,
      };
    }

    mistakeReviews.push({
      mutationId,
      mistakeId,
      intervalDays: intervalDays as LanCompanionMistakeInterval,
      ...(typeof rec.markResolved === 'boolean'
        ? { markResolved: rec.markResolved }
        : {}),
      reviewedAt: new Date(parsedTs).toISOString(),
    });
  }

  const taskUpdates: LanCompanionTaskMutation[] = [];
  for (let i = 0; i < tasksArr.length; i += 1) {
    const item = tasksArr[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `taskUpdates[${i}] 格式无效，必须为对象。` };
    }
    const rec = item as Record<string, unknown>;
    const mutationId =
      typeof rec.mutationId === 'string' ? rec.mutationId.trim() : '';
    const taskId = typeof rec.taskId === 'string' ? rec.taskId.trim() : '';
    const completed = rec.completed;
    const updatedAt =
      typeof rec.updatedAt === 'string' ? rec.updatedAt.trim() : '';

    if (!mutationId || mutationId.length > 128) {
      return {
        ok: false,
        error: `taskUpdates[${i}].mutationId 缺失或超过长度限制。`,
      };
    }
    if (!taskId || taskId.length > 128) {
      return {
        ok: false,
        error: `taskUpdates[${i}].taskId 缺失或超过长度限制。`,
      };
    }
    if (typeof completed !== 'boolean') {
      return {
        ok: false,
        error: `taskUpdates[${i}].completed 必须为布尔值。`,
      };
    }
    const parsedTs = Date.parse(updatedAt);
    if (!updatedAt || !Number.isFinite(parsedTs)) {
      return {
        ok: false,
        error: `taskUpdates[${i}].updatedAt 必须为合法 ISO 时间字符串。`,
      };
    }

    taskUpdates.push({
      mutationId,
      taskId,
      completed,
      updatedAt: new Date(parsedTs).toISOString(),
    });
  }

  return { ok: true, mistakeReviews, taskUpdates };
}

export function rememberBoundedId(
  seenIds: Set<string>,
  id: string,
  maxSize: number
): void {
  seenIds.add(id);
  if (seenIds.size > maxSize) {
    const oldest = seenIds.values().next().value;
    if (typeof oldest === 'string') {
      seenIds.delete(oldest);
    }
  }
}

export function dedupeFsrsReviews(
  reviews: LanFsrsReviewItem[],
  processedIds: Set<string>
): { freshReviews: LanFsrsReviewItem[]; duplicate: number } {
  const freshReviews: LanFsrsReviewItem[] = [];
  let duplicate = 0;
  for (const review of reviews) {
    if (processedIds.has(review.reviewId)) {
      duplicate += 1;
      continue;
    }
    rememberBoundedId(processedIds, review.reviewId, LAN_FSRS_MAX_DEDUPE_IDS);
    freshReviews.push(review);
  }
  return { freshReviews, duplicate };
}

export function dedupeCompanionMutations(
  mistakeReviews: LanCompanionMistakeMutation[],
  taskUpdates: LanCompanionTaskMutation[],
  processedIds: Set<string>
): {
  freshMistakes: LanCompanionMistakeMutation[];
  duplicateMistakes: number;
  freshTasks: LanCompanionTaskMutation[];
  duplicateTasks: number;
} {
  const freshMistakes: LanCompanionMistakeMutation[] = [];
  let duplicateMistakes = 0;
  for (const rev of mistakeReviews) {
    if (processedIds.has(rev.mutationId)) {
      duplicateMistakes += 1;
      continue;
    }
    rememberBoundedId(processedIds, rev.mutationId, LAN_COMPANION_MAX_DEDUPE_IDS);
    freshMistakes.push(rev);
  }

  const freshTasks: LanCompanionTaskMutation[] = [];
  let duplicateTasks = 0;
  for (const upd of taskUpdates) {
    if (processedIds.has(upd.mutationId)) {
      duplicateTasks += 1;
      continue;
    }
    rememberBoundedId(processedIds, upd.mutationId, LAN_COMPANION_MAX_DEDUPE_IDS);
    freshTasks.push(upd);
  }

  return { freshMistakes, duplicateMistakes, freshTasks, duplicateTasks };
}

export function applyFsrsReviewsToSnapshot(
  snapshot: LanFsrsDueSnapshot,
  freshReviews: LanFsrsReviewItem[],
  receivedAt: string
): LanFsrsDueSnapshot {
  const reviewedCardIds = new Set(freshReviews.map((r) => r.cardId));
  const prevLen = snapshot.cards.length;
  const nextCards = snapshot.cards.filter((card) => !reviewedCardIds.has(card.id));
  const removedCount = prevLen - nextCards.length;
  return {
    ...snapshot,
    cards: nextCards,
    totalDue: Math.max(nextCards.length, snapshot.totalDue - removedCount),
    reviewedToday: snapshot.reviewedToday + freshReviews.length,
    updatedAt: receivedAt,
  };
}

export function applyCompanionMutationsToSnapshot(
  snapshot: LanCompanionSnapshot,
  freshMistakes: LanCompanionMistakeMutation[],
  freshTasks: LanCompanionTaskMutation[],
  receivedAt: string
): LanCompanionSnapshot {
  let nextMistakes = snapshot.mistakes;
  let nextDueMistakes = snapshot.stats.dueMistakes;

  if (freshMistakes.length > 0) {
    const reviewedIds = new Set(freshMistakes.map((r) => r.mistakeId));
    const prevLen = nextMistakes.length;
    nextMistakes = nextMistakes.filter((m) => !reviewedIds.has(m.id));
    const removed = prevLen - nextMistakes.length;
    nextDueMistakes = Math.max(0, nextDueMistakes - removed);
  }

  let nextTasks = snapshot.tasks;
  let nextTasksDone = snapshot.stats.todayTasksDone;
  const tasksTotal = snapshot.stats.todayTasksTotal;

  if (freshTasks.length > 0) {
    const taskUpdateById = new Map<string, boolean>();
    for (const upd of freshTasks) {
      taskUpdateById.set(upd.taskId, upd.completed);
    }
    nextTasks = nextTasks.map((t) => {
      const desired = taskUpdateById.get(t.id);
      if (desired === undefined) return t;
      const wasDone = t.status === 'completed';
      if (desired && !wasDone) {
        nextTasksDone = Math.min(tasksTotal, nextTasksDone + 1);
      } else if (!desired && wasDone) {
        nextTasksDone = Math.max(0, nextTasksDone - 1);
      }
      return {
        ...t,
        status: desired ? 'completed' : 'pending',
      };
    });
  }

  return {
    ...snapshot,
    mistakes: nextMistakes,
    tasks: nextTasks,
    stats: {
      ...snapshot.stats,
      dueMistakes: nextDueMistakes,
      todayTasksDone: nextTasksDone,
    },
    updatedAt: receivedAt,
  };
}
