// ============================================================================
// 青禾学律 · QingHe StudyOS — LAN Mobile Companion Bidirectional Sync Service
// ============================================================================
// Pure snapshot builder & idempotent mutation applier shared by desktop store,
// LanSnapModal, and unit/integration tests. Zero side effects, zero DOM deps.
// ============================================================================

import type {
  Course,
  FlashcardDeckKind,
  FlashcardItem,
  KnowledgeNode,
  LanCompanionApplyResult,
  LanCompanionAudioItem,
  LanCompanionMistakeInterval,
  LanCompanionMistakeItem,
  LanCompanionSnapshot,
  LanCompanionSyncBatchEvent,
  LanCompanionTaskItem,
  MistakeItem,
  Question,
  StudyAppState,
  StudyTask,
} from '../types/index';
import { formatDateKey } from './planner';

export const LAN_COMPANION_MAX_MISTAKES = 40;
export const LAN_COMPANION_MAX_TASKS = 25;
export const LAN_COMPANION_MAX_AUDIO_ITEMS = 40;
export const LAN_COMPANION_MAX_SEEN_IDS = 5000;

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_MISTAKE_INTERVALS = new Set<LanCompanionMistakeInterval>([1, 3, 7, 21]);

function resolveTodayKey(todayKey?: string): string {
  if (typeof todayKey === 'string') {
    const trimmed = todayKey.trim();
    if (DATE_KEY_RE.test(trimmed)) {
      return trimmed;
    }
  }
  return formatDateKey(new Date());
}

export function extractCompanionDateKey(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (DATE_KEY_RE.test(trimmed)) return trimmed;
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return undefined;
  return formatDateKey(new Date(parsed));
}

function replaceLatexFractions(input: string): string {
  let text = input;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = text.replace(
      /\\(?:d|t)?frac\{([^{}]+)\}\{([^{}]+)\}/g,
      (_m, num: string, den: string) => `${num.trim()}/${den.trim()}`
    );
    if (next === text) break;
    text = next;
  }
  return text;
}

/**
 * Strip raw markdown syntax and noisy LaTeX wrappers so mobile cards always
 * display crisp plain text with zero broken tokens.
 */
export function cleanCompanionPlainText(raw: string | undefined, maxLen = 360): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';

  let text = raw.replace(/\r\n/g, '\n');

  // Code fences -> inner text
  text = text.replace(/```[a-zA-Z0-9_-]*\n?([\s\S]*?)```/g, ' $1 ');
  // Markdown images & links
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  // Headings, blockquotes, list markers
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  text = text.replace(/^\s*>\s?/gm, '');
  text = text.replace(/^\s*[-*+]\s+/gm, '');
  // Inline code backticks
  text = text.replace(/`([^`]*)`/g, '$1');
  // Bold / italic / strikethrough wrappers (preserve math underscores like K_m)
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/~~([^~]+)~~/g, '$1');
  text = text.replace(/(^|[\s(（【"'‘“])\*([^*\n]+)\*(?=$|[\s.,;:!?，。；：！？)）】"'’”])/g, '$1$2');

  // LaTeX delimiters
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, ' $1 ');
  text = text.replace(/\$([^$\n]+)\$/g, '$1');
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, ' $1 ');
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, '$1');

  // Common LaTeX macros -> readable Unicode/plain form
  text = replaceLatexFractions(text);
  text = text
    .replace(/\\(?:text|mathrm|mathbf|textbf|mathit|operatorname|rm)\{([^{}]+)\}/g, '$1')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\left|\\right/g, '')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\leq?/g, '≤')
    .replace(/\\geq?/g, '≥')
    .replace(/\\neq?/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\infty/g, '∞')
    .replace(/\\Rightarrow/g, '⇒')
    .replace(/\\(?:rightarrow|to)/g, '→')
    .replace(/\\sum/g, '∑')
    .replace(/\\int/g, '∫')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\delta/g, 'δ')
    .replace(/\\,/g, ' ')
    .replace(/\\\\/g, ' ');

  // Remove any remaining orphan markdown/latex tokens
  text = text.replace(/[*`~$]/g, '');
  text = text.replace(/[{}]/g, '');
  text = text.replace(/\\[a-zA-Z]+/g, '');
  text = text.replace(/\s+/g, ' ').trim();

  if (maxLen > 3 && text.length > maxLen) {
    return `${text.slice(0, maxLen - 1).trim()}…`;
  }
  return text;
}

function formatMistakePromptPreview(question: Question | undefined, mistake: MistakeItem): string {
  const stem = cleanCompanionPlainText(question?.prompt, 280);
  if (!stem) {
    return cleanCompanionPlainText(mistake.aiDiagnosis, 280) || '历史错题复刷卡片';
  }
  if (Array.isArray(question?.options) && question.options.length > 0 && stem.length < 220) {
    const compactOpts = question.options
      .slice(0, 4)
      .map((opt) => cleanCompanionPlainText(opt, 60))
      .filter(Boolean)
      .join(' / ');
    if (compactOpts) {
      return cleanCompanionPlainText(`${stem}（${compactOpts}）`, 360);
    }
  }
  return stem;
}

function formatMistakeAnswerPreview(question: Question | undefined): string {
  const raw = question?.correctAnswer;
  if (Array.isArray(raw)) {
    const joined = raw.map((item) => cleanCompanionPlainText(String(item), 120)).filter(Boolean).join('、');
    return joined || '参见解析';
  }
  const clean = cleanCompanionPlainText(raw, 240);
  if (!clean) return '参见解析';

  // If correct answer is a single option letter (e.g. "A"), enrich with matching option text
  if (/^[A-D]$/i.test(clean) && Array.isArray(question?.options)) {
    const letter = clean.toUpperCase();
    const matched = question.options.find((opt) =>
      new RegExp(`^\\s*${letter}\\s*[.．、:：)）]`, 'i').test(opt)
    );
    if (matched) {
      return cleanCompanionPlainText(matched, 240);
    }
  }
  return clean;
}

function formatMistakeExplanationPreview(
  mistake: MistakeItem,
  question: Question | undefined
): string {
  const diag = cleanCompanionPlainText(mistake.aiDiagnosis, 260);
  const exp = cleanCompanionPlainText(question?.explanation, 260);
  if (diag && exp && diag !== exp && !exp.includes(diag)) {
    return cleanCompanionPlainText(`${diag}｜${exp}`, 420);
  }
  return diag || exp || '复盘解题关键条件与易错步骤。';
}

function isMistakeDueOnDate(mistake: MistakeItem, todayKey: string): boolean {
  if (!mistake || mistake.resolved) return false;
  const nextDate = extractCompanionDateKey(mistake.nextReviewAt);
  if (!nextDate) return true;
  return nextDate <= todayKey;
}

function computeMistakeStabilityDays(mistake: MistakeItem): number {
  if (mistake.lastReviewedAt && mistake.nextReviewAt) {
    const lastMs = Date.parse(mistake.lastReviewedAt);
    const nextMs = Date.parse(mistake.nextReviewAt);
    if (Number.isFinite(lastMs) && Number.isFinite(nextMs) && nextMs > lastMs) {
      return Math.max(1, Math.min(365, Math.round((nextMs - lastMs) / MS_PER_DAY)));
    }
  }
  const stage =
    typeof mistake.fsrsStage === 'number' && Number.isFinite(mistake.fsrsStage)
      ? Math.max(0, Math.floor(mistake.fsrsStage))
      : 0;
  if (stage >= 4) return 21;
  if (stage === 3) return 7;
  if (stage === 2) return 3;
  return 1;
}

function isFlashcardDueOnDate(card: FlashcardItem, todayKey: string): boolean {
  const nextDate = extractCompanionDateKey(card.fsrs?.nextReviewAt);
  if (!nextDate) return true;
  return nextDate <= todayKey;
}

function flashcardUrgencyRank(card: FlashcardItem): number {
  const state = card.fsrs?.state;
  if (state === 'relearning') return 0;
  if (state === 'learning') return 1;
  if (state === 'review') return 2;
  return 3;
}

function resolveAudioBucket(
  card: FlashcardItem,
  course: Course | undefined
): 'english' | 'bio' | 'politics' | null {
  if (card.deck === 'math_formula') return null;
  if (card.deck === 'english_vocab' || course?.category === 'kaoyan_english') {
    return 'english';
  }
  if (card.deck === 'bio_term' || course?.category === 'kaoyan_major') {
    return 'bio';
  }
  if (
    course?.category === 'kaoyan_politics' ||
    card.courseId === 'course-politics' ||
    card.deck === 'custom'
  ) {
    return 'politics';
  }
  return null;
}

function defaultCourseNameForDeck(deck: FlashcardDeckKind): string {
  switch (deck) {
    case 'english_vocab':
      return '考研英语一';
    case 'bio_term':
      return '南大生物学';
    case 'math_formula':
      return '考研数学二';
    default:
      return '考研政治 / 自建';
  }
}

function buildAudioItemFromFlashcard(
  card: FlashcardItem,
  course: Course | undefined
): LanCompanionAudioItem {
  const courseName =
    course?.shortName || course?.name || defaultCourseNameForDeck(card.deck);
  const cleanFront = cleanCompanionPlainText(card.front, 120);
  const cleanBack = cleanCompanionPlainText(card.back, 220);
  const cleanExample = cleanCompanionPlainText(card.example, 220);
  const cleanExampleZh = cleanCompanionPlainText(card.exampleZh, 220);
  const cleanSecondary = cleanCompanionPlainText(card.secondaryMeaning, 140);
  const cleanMnemonic = cleanCompanionPlainText(card.mnemonic, 160);

  let speakText: string;
  let translation: string | undefined;

  if (card.deck === 'english_vocab') {
    speakText = cleanExample ? `${cleanFront}. ${cleanExample}` : cleanFront;
    const parts = [
      cleanBack,
      cleanSecondary ? `熟词僻义：${cleanSecondary}` : '',
      cleanExampleZh ? `例句：${cleanExampleZh}` : '',
    ].filter(Boolean);
    translation = parts.join('｜') || undefined;
  } else {
    speakText = cleanBack ? `${cleanFront}。${cleanBack}` : cleanFront;
    const parts = [
      cleanBack,
      cleanMnemonic ? `助记：${cleanMnemonic}` : '',
      cleanExampleZh || cleanExample,
    ].filter(Boolean);
    translation = parts.join('｜') || undefined;
  }

  return {
    id: card.id,
    deck: card.deck,
    courseName,
    title: cleanFront || '夜间听背词条',
    speakText: speakText || cleanFront || '夜间听背词条',
    ...(translation ? { translation } : {}),
    tags: Array.isArray(card.tags)
      ? card.tags
          .filter((t): t is string => typeof t === 'string' && Boolean(t.trim()))
          .map((t) => t.trim().slice(0, 32))
          .slice(0, 6)
      : [],
  };
}

/**
 * Build a complete, clean, phone-ready LAN Companion snapshot covering:
 *  - Due / unresolved mistakes (up to 40, prioritized by due/overdue date & wrongCount)
 *  - Today's tasks (up to 25)
 *  - Nighttime ear-training audio flashcards across English / Bio / Politics (up to 40)
 *  - Accurate live stats
 */
export function buildLanCompanionSnapshot(
  state: StudyAppState,
  todayKey?: string
): LanCompanionSnapshot {
  const resolvedToday = resolveTodayKey(todayKey);

  const courseMap = new Map<string, Course>();
  if (Array.isArray(state.courses)) {
    for (const c of state.courses) {
      if (c?.id) courseMap.set(c.id, c);
    }
  }

  const nodeMap = new Map<string, KnowledgeNode>();
  if (Array.isArray(state.nodes)) {
    for (const n of state.nodes) {
      if (n?.id) nodeMap.set(n.id, n);
    }
  }

  const questionMap = new Map<string, Question>();
  if (Array.isArray(state.questions)) {
    for (const q of state.questions) {
      if (q?.id) questionMap.set(q.id, q);
    }
  }

  // 1. Due / unresolved mistakes (up to 40)
  const unresolvedMistakes = Array.isArray(state.mistakes)
    ? state.mistakes.filter((m) => m && !m.resolved)
    : [];
  const dueMistakesCount = unresolvedMistakes.filter((m) =>
    isMistakeDueOnDate(m, resolvedToday)
  ).length;

  const sortedMistakes = [...unresolvedMistakes].sort((a, b) => {
    const dueA = isMistakeDueOnDate(a, resolvedToday) ? 0 : 1;
    const dueB = isMistakeDueOnDate(b, resolvedToday) ? 0 : 1;
    if (dueA !== dueB) return dueA - dueB;

    const dateA = extractCompanionDateKey(a.nextReviewAt) ?? '0000-00-00';
    const dateB = extractCompanionDateKey(b.nextReviewAt) ?? '0000-00-00';
    if (dateA !== dateB) return dateA.localeCompare(dateB);

    const wcDiff = (Number(b.wrongCount) || 1) - (Number(a.wrongCount) || 1);
    if (wcDiff !== 0) return wcDiff;

    const lastA = Date.parse(a.lastWrongAt || '') || 0;
    const lastB = Date.parse(b.lastWrongAt || '') || 0;
    return lastB - lastA;
  });

  const mistakes: LanCompanionMistakeItem[] = sortedMistakes
    .slice(0, LAN_COMPANION_MAX_MISTAKES)
    .map((m) => {
      const course = courseMap.get(m.courseId);
      const node = nodeMap.get(m.nodeId);
      const question = questionMap.get(m.questionId);
      const nextReviewDate = extractCompanionDateKey(m.nextReviewAt);
      const reviewReps =
        typeof m.fsrsStage === 'number' && Number.isFinite(m.fsrsStage) && m.fsrsStage >= 0
          ? Math.floor(m.fsrsStage)
          : 0;

      return {
        id: m.id,
        courseId: m.courseId,
        courseName: course?.shortName || course?.name || '错题复刷',
        nodeTitle: cleanCompanionPlainText(node?.title, 96) || '核心考点',
        prompt: formatMistakePromptPreview(question, m),
        correctAnswer: formatMistakeAnswerPreview(question),
        explanation: formatMistakeExplanationPreview(m, question),
        errorTag: cleanCompanionPlainText(m.errorTag, 32) || '易错点',
        wrongCount: Math.max(1, Math.floor(Number(m.wrongCount) || 1)),
        ...(nextReviewDate ? { nextReviewDate } : {}),
        stabilityDays: computeMistakeStabilityDays(m),
        reviewReps,
        resolved: Boolean(m.resolved),
      };
    });

  // 2. Today's tasks (up to 25)
  const todayTasksAll = Array.isArray(state.tasks)
    ? state.tasks.filter(
        (t) => t && t.date === resolvedToday && t.status !== 'skipped'
      )
    : [];
  const todayTasksTotal = todayTasksAll.length;
  const todayTasksDone = todayTasksAll.filter(
    (t) => t.status === 'completed'
  ).length;

  const sortedTasks = [...todayTasksAll].sort((a, b) => {
    const doneA = a.status === 'completed' ? 1 : 0;
    const doneB = b.status === 'completed' ? 1 : 0;
    if (doneA !== doneB) return doneA - doneB;

    const prioDiff = (a.priority || 2) - (b.priority || 2);
    if (prioDiff !== 0) return prioDiff;

    const slotA = a.scheduledSlot || '99:99';
    const slotB = b.scheduledSlot || '99:99';
    return slotA.localeCompare(slotB);
  });

  const tasks: LanCompanionTaskItem[] = sortedTasks
    .slice(0, LAN_COMPANION_MAX_TASKS)
    .map((t) => {
      const course = courseMap.get(t.courseId);
      return {
        id: t.id,
        courseId: t.courseId,
        courseName: course?.shortName || course?.name || '今日计划',
        title: cleanCompanionPlainText(t.title, 160) || '学习任务',
        date: t.date,
        estimatedMinutes: Math.max(5, Math.floor(Number(t.plannedMinutes) || 25)),
        status: t.status,
        category: t.category,
      };
    });

  // 3. Nighttime ear-training audio items (up to 40, balanced across English / Bio / Politics)
  const buckets: Record<'english' | 'bio' | 'politics', FlashcardItem[]> = {
    english: [],
    bio: [],
    politics: [],
  };

  if (Array.isArray(state.flashcards)) {
    for (const card of state.flashcards) {
      if (!card || !card.id || !card.front) continue;
      if (!isFlashcardDueOnDate(card, resolvedToday)) continue;
      const bucket = resolveAudioBucket(card, courseMap.get(card.courseId));
      if (!bucket) continue;
      buckets[bucket].push(card);
    }
  }

  const sortBucket = (cards: FlashcardItem[]): FlashcardItem[] =>
    cards.sort((a, b) => {
      const rankDiff = flashcardUrgencyRank(a) - flashcardUrgencyRank(b);
      if (rankDiff !== 0) return rankDiff;
      const freqDiff = (b.frequency ?? 3) - (a.frequency ?? 3);
      if (freqDiff !== 0) return freqDiff;
      const tsA = Date.parse(a.fsrs?.nextReviewAt || '') || 0;
      const tsB = Date.parse(b.fsrs?.nextReviewAt || '') || 0;
      return tsA - tsB;
    });

  sortBucket(buckets.english);
  sortBucket(buckets.bio);
  sortBucket(buckets.politics);

  const selectedAudioCards: FlashcardItem[] = [];
  const bucketOrder: Array<'english' | 'bio' | 'politics'> = [
    'english',
    'bio',
    'politics',
  ];
  const cursors = { english: 0, bio: 0, politics: 0 };

  while (selectedAudioCards.length < LAN_COMPANION_MAX_AUDIO_ITEMS) {
    let pickedAny = false;
    for (const key of bucketOrder) {
      if (selectedAudioCards.length >= LAN_COMPANION_MAX_AUDIO_ITEMS) break;
      const list = buckets[key];
      if (cursors[key] < list.length) {
        selectedAudioCards.push(list[cursors[key]]);
        cursors[key] += 1;
        pickedAny = true;
      }
    }
    if (!pickedAny) break;
  }

  const audioItems: LanCompanionAudioItem[] = selectedAudioCards.map((card) =>
    buildAudioItemFromFlashcard(card, courseMap.get(card.courseId))
  );

  return {
    mistakes,
    tasks,
    audioItems,
    stats: {
      dueMistakes: dueMistakesCount,
      todayTasksDone,
      todayTasksTotal,
      audioReadyCount: audioItems.length,
      streakDays: Math.max(
        0,
        Math.floor(Number(state.studentProfile?.streakDays) || 0)
      ),
    },
    updatedAt: new Date().toISOString(),
  };
}

function rememberSeenId(seenSet: Set<string>, mutationId: string): void {
  seenSet.add(mutationId);
  if (seenSet.size > LAN_COMPANION_MAX_SEEN_IDS) {
    const oldest = seenSet.values().next().value;
    if (typeof oldest === 'string') {
      seenSet.delete(oldest);
    }
  }
}

/**
 * Pure, idempotent applier for bidirectional phone companion mutations:
 *  - Deduplicates every mistake review & task update by `mutationId`
 *  - Advances mistake `nextReviewAt` by `intervalDays` (1|3|7|21), bumps `fsrsStage`
 *    (reviewReps), updates `lastReviewedAt`, and resolves when `markResolved` or
 *    `intervalDays >= 21 && reviewReps >= 2`
 *  - Toggles task `status` cleanly between `'completed'` (with `completedAt`) and `'pending'`
 */
export function applyLanCompanionMutations(
  state: StudyAppState,
  batch: LanCompanionSyncBatchEvent,
  seenMutationIds?: Set<string>,
  todayKey?: string
): {
  nextMistakes: MistakeItem[];
  nextTasks: StudyTask[];
  result: LanCompanionApplyResult;
  updatedSeenIds: string[];
} {
  const workingSeen = seenMutationIds ?? new Set<string>();
  const refTodayKey =
    (typeof todayKey === 'string' && DATE_KEY_RE.test(todayKey.trim())
      ? todayKey.trim()
      : undefined) ||
    extractCompanionDateKey(batch?.receivedAt) ||
    formatDateKey(new Date());

  const nextMistakes: MistakeItem[] = Array.isArray(state.mistakes)
    ? [...state.mistakes]
    : [];
  const nextTasks: StudyTask[] = Array.isArray(state.tasks) ? [...state.tasks] : [];

  const mistakeIndexById = new Map<string, number>();
  for (let i = 0; i < nextMistakes.length; i += 1) {
    if (nextMistakes[i]?.id) {
      mistakeIndexById.set(nextMistakes[i].id, i);
    }
  }

  const taskIndexById = new Map<string, number>();
  for (let i = 0; i < nextTasks.length; i += 1) {
    if (nextTasks[i]?.id) {
      taskIndexById.set(nextTasks[i].id, i);
    }
  }

  let mistakesAccepted = 0;
  let mistakesDuplicate = 0;
  let tasksAccepted = 0;
  let tasksDuplicate = 0;
  let ignored = 0;

  const mistakeReviews = Array.isArray(batch?.mistakeReviews)
    ? batch.mistakeReviews
    : [];
  for (const rev of mistakeReviews) {
    if (
      !rev ||
      typeof rev.mutationId !== 'string' ||
      !rev.mutationId.trim() ||
      typeof rev.mistakeId !== 'string' ||
      !rev.mistakeId.trim() ||
      !VALID_MISTAKE_INTERVALS.has(rev.intervalDays)
    ) {
      ignored += 1;
      continue;
    }

    const mutationId = rev.mutationId.trim();
    if (workingSeen.has(mutationId)) {
      mistakesDuplicate += 1;
      continue;
    }

    const idx = mistakeIndexById.get(rev.mistakeId.trim());
    if (idx === undefined) {
      ignored += 1;
      continue;
    }

    rememberSeenId(workingSeen, mutationId);
    const current = nextMistakes[idx];
    const parsedReviewedMs = Date.parse(rev.reviewedAt || '');
    const reviewedMs = Number.isFinite(parsedReviewedMs)
      ? parsedReviewedMs
      : Date.now();
    const reviewedAtIso = new Date(reviewedMs).toISOString();
    const nextReviewAtIso = new Date(
      reviewedMs + rev.intervalDays * MS_PER_DAY
    ).toISOString();

    const prevReps =
      typeof current.fsrsStage === 'number' &&
      Number.isFinite(current.fsrsStage) &&
      current.fsrsStage >= 0
        ? Math.floor(current.fsrsStage)
        : 0;
    const nextReps = prevReps + 1;

    const shouldResolve =
      Boolean(rev.markResolved) || (rev.intervalDays >= 21 && nextReps >= 2);
    const nextResolved = shouldResolve
      ? true
      : rev.intervalDays === 1
        ? false
        : current.resolved;

    nextMistakes[idx] = {
      ...current,
      nextReviewAt: nextReviewAtIso,
      fsrsStage: nextReps,
      lastReviewedAt: reviewedAtIso,
      resolved: nextResolved,
    };
    mistakesAccepted += 1;
  }

  const taskUpdates = Array.isArray(batch?.taskUpdates) ? batch.taskUpdates : [];
  for (const upd of taskUpdates) {
    if (
      !upd ||
      typeof upd.mutationId !== 'string' ||
      !upd.mutationId.trim() ||
      typeof upd.taskId !== 'string' ||
      !upd.taskId.trim() ||
      typeof upd.completed !== 'boolean'
    ) {
      ignored += 1;
      continue;
    }

    const mutationId = upd.mutationId.trim();
    if (workingSeen.has(mutationId)) {
      tasksDuplicate += 1;
      continue;
    }

    const idx = taskIndexById.get(upd.taskId.trim());
    if (idx === undefined) {
      ignored += 1;
      continue;
    }

    rememberSeenId(workingSeen, mutationId);
    const current = nextTasks[idx];
    const parsedUpdatedMs = Date.parse(upd.updatedAt || '');
    const updatedAtIso = Number.isFinite(parsedUpdatedMs)
      ? new Date(parsedUpdatedMs).toISOString()
      : new Date().toISOString();

    if (upd.completed) {
      nextTasks[idx] = {
        ...current,
        status: 'completed',
        completedAt: updatedAtIso,
        actualMinutes:
          current.actualMinutes > 0
            ? current.actualMinutes
            : current.plannedMinutes,
      };
    } else {
      const reopened: StudyTask = {
        ...current,
        status: 'pending',
      };
      delete reopened.completedAt;
      nextTasks[idx] = reopened;
    }
    tasksAccepted += 1;
  }

  const remainingDueMistakes = nextMistakes.filter((m) =>
    isMistakeDueOnDate(m, refTodayKey)
  ).length;
  const todayTasks = nextTasks.filter(
    (t) => t && t.date === refTodayKey && t.status !== 'skipped'
  );
  const todayTasksTotal = todayTasks.length;
  const todayTasksDone = todayTasks.filter(
    (t) => t.status === 'completed'
  ).length;

  return {
    nextMistakes,
    nextTasks,
    result: {
      mistakesAccepted,
      mistakesDuplicate,
      tasksAccepted,
      tasksDuplicate,
      ignored,
      remainingDueMistakes,
      todayTasksDone,
      todayTasksTotal,
    },
    updatedSeenIds: Array.from(workingSeen),
  };
}
