import { useCallback, useMemo, useRef } from 'react';
import type React from 'react';
import {
  askFeynmanFollowUpStream,
  generateFeynmanFollowUp,
} from '../../services/aiAgent';
import { desktopBridge } from '../../services/desktopBridge';
import {
  downloadPreExamFoldBooklet,
  exportMistakePaperHtml,
  exportNotesMarkdown,
  type MistakePaperExportResult,
  type NotesMarkdownExportResult,
} from '../../services/exportService';
import {
  isFlashcardDue,
  previewFlashcardIntervals,
  reviewFlashcard,
  scoreToFSRSRating,
  updateFSRSState,
  updateNodeMastery,
} from '../../services/fsrs';
import { formatDateKey, getVocabReviewedForDate } from '../../services/planner';
import type {
  AiRuntimeAttribution,
  AiStreamCallbacks,
  FeynmanFollowUpResult,
  FeynmanTurn,
  FlashcardDeckKind,
  FlashcardItem,
  FSRSRating,
  FSRSState,
  KnowledgeNode,
  LanFsrsApplyResult,
  LanFsrsDueCard,
  LanFsrsDueSnapshot,
  LanFsrsRatingKey,
  LanFsrsReviewItem,
  StudyAppState,
  VocabImportPreviewItem,
} from '../../types';
import {
  applyAiAttributionToConfig,
  makeId,
  patchHeatmapDay,
  recordQuizActivity,
  stripOuterLatexDelimiters,
  updateStreakOnActivity,
  type PushToastFn,
  type SetStudyStateFn,
} from './storeHelpers';

const MAX_PROCESSED_PHONE_REVIEW_IDS = 5000;
const LAN_FSRS_SNAPSHOT_CARD_LIMIT = 200;

export function mapLanFsrsRatingToNumeric(rating: LanFsrsRatingKey): FSRSRating {
  switch (rating) {
    case 'again':
      return 1;
    case 'hard':
      return 2;
    case 'good':
      return 3;
    case 'easy':
      return 4;
  }
}

function sortDueFlashcardsPriority(cards: FlashcardItem[]): FlashcardItem[] {
  const stateRank = (s: FSRSState['state']): number => {
    if (s === 'relearning') return 0;
    if (s === 'learning') return 1;
    if (s === 'review') return 2;
    return 3;
  };
  return [...cards].sort((a, b) => {
    const rankDiff = stateRank(a.fsrs.state) - stateRank(b.fsrs.state);
    if (rankDiff !== 0) return rankDiff;
    const freqDiff = (b.frequency ?? 3) - (a.frequency ?? 3);
    if (freqDiff !== 0) return freqDiff;
    return (
      new Date(a.fsrs.nextReviewAt).getTime() - new Date(b.fsrs.nextReviewAt).getTime()
    );
  });
}

// Retries affect the FSRS interval, but the daily target counts distinct cards.
function dailyCardCredit(card: FlashcardItem, dateKey: string): number {
  const last = card.fsrs.lastReviewedAt;
  return last && formatDateKey(new Date(last)) === dateKey ? 0 : 1;
}

function recordVocabReviews(state: StudyAppState, dateKey: string, count: number) {
  const history = patchHeatmapDay(state.heatmapHistory, dateKey, {});
  history[dateKey].vocabDone = getVocabReviewedForDate(state, dateKey) + count;
  return history;
}

export function buildLanFsrsDueSnapshot(
  state: StudyAppState,
  now: Date = new Date(),
  maxCards = LAN_FSRS_SNAPSHOT_CARD_LIMIT
): LanFsrsDueSnapshot {
  const dueCards = sortDueFlashcardsPriority(
    state.flashcards.filter((card) => isFlashcardDue(card, now))
  );
  const sliced = dueCards.slice(0, Math.max(1, maxCards));
  const cards: LanFsrsDueCard[] = sliced.map((card) => {
    const previews = previewFlashcardIntervals(card.fsrs, now);
    return {
      id: card.id,
      deck: card.deck,
      courseId: card.courseId,
      front: card.front,
      ...(card.phonetic ? { phonetic: card.phonetic } : {}),
      ...(card.pos ? { pos: card.pos } : {}),
      back: card.back,
      ...(card.secondaryMeaning ? { secondaryMeaning: card.secondaryMeaning } : {}),
      ...(card.mnemonic ? { mnemonic: card.mnemonic } : {}),
      ...(card.example ? { example: card.example } : {}),
      ...(card.exampleZh ? { exampleZh: card.exampleZh } : {}),
      ...(card.latex ? { latex: card.latex } : {}),
      tags: Array.isArray(card.tags) ? card.tags.slice(0, 6) : [],
      state: card.fsrs.state,
      reps: card.fsrs.reps,
      lapses: card.fsrs.lapses,
      intervals: {
        again: previews[1],
        hard: previews[2],
        good: previews[3],
        easy: previews[4],
      },
    };
  });

  return {
    cards,
    totalDue: dueCards.length,
    reviewedToday: getVocabReviewedForDate(state, formatDateKey(now)),
    dailyGoal: Math.max(1, state.dailyVocabGoal || 30),
    streakDays: state.studentProfile?.streakDays || 0,
    updatedAt: now.toISOString(),
  };
}

function applyFreshPhoneFsrsReviewsToState(
  prev: StudyAppState,
  freshReviews: LanFsrsReviewItem[],
  now: Date
): {
  nextState: StudyAppState;
  accepted: number;
  ignored: number;
  remainingDue: number;
  reviewedCardFronts: string[];
  justCompletedMorning: boolean;
} {
  if (freshReviews.length === 0) {
    const remainingDue = prev.flashcards.filter((c) => isFlashcardDue(c, now)).length;
    return {
      nextState: prev,
      accepted: 0,
      ignored: 0,
      remainingDue,
      reviewedCardFronts: [],
      justCompletedMorning: false,
    };
  }

  const cardMap = new Map<string, FlashcardItem>(
    prev.flashcards.map((card) => [card.id, card])
  );
  let accepted = 0;
  let ignored = 0;
  const reviewedCardFronts: string[] = [];
  const reviewsByDate = new Map<string, number>();

  for (const review of freshReviews) {
    const target = cardMap.get(review.cardId);
    if (!target) {
      ignored += 1;
      continue;
    }
    const parsedTs = Date.parse(review.reviewedAt);
    const reviewDate =
      Number.isFinite(parsedTs) && parsedTs <= now.getTime() + 60_000
        ? new Date(Math.min(parsedTs, now.getTime()))
        : now;
    const numericRating = mapLanFsrsRatingToNumeric(review.rating);
    const updatedCard = reviewFlashcard(target, numericRating, reviewDate);
    cardMap.set(review.cardId, updatedCard);
    const day = formatDateKey(reviewDate);
    reviewsByDate.set(day, (reviewsByDate.get(day) ?? 0) + dailyCardCredit(target, day));
    accepted += 1;
    if (!reviewedCardFronts.includes(target.front)) {
      reviewedCardFronts.push(target.front);
    }
  }

  if (accepted === 0) {
    const remainingDue = prev.flashcards.filter((c) => isFlashcardDue(c, now)).length;
    return {
      nextState: prev,
      accepted: 0,
      ignored,
      remainingDue,
      reviewedCardFronts,
      justCompletedMorning: false,
    };
  }

  const nextFlashcards = prev.flashcards.map((card) => cardMap.get(card.id) ?? card);
  const tKey = formatDateKey(now);
  const morningTarget = Math.max(1, prev.dailyContract.morningVocabTarget || 15);
  // An offline phone queue can span midnight. Only today's reviews count towards today's goal.
  let nextHeatmap = prev.heatmapHistory;
  for (const [day, count] of reviewsByDate) {
    nextHeatmap = recordVocabReviews({ ...prev, heatmapHistory: nextHeatmap }, day, count);
  }
  const updatedCount = nextHeatmap[tKey]?.vocabDone ?? getVocabReviewedForDate(prev, tKey);
  const justCompletedMorning =
    reviewsByDate.has(tKey) && updatedCount >= morningTarget &&
    prev.dailyContract.lastMorningCompletedDate !== tKey;
  const nextProfile = updateStreakOnActivity(
    prev.studentProfile,
    prev.heatmapHistory,
    nextHeatmap,
    tKey
  );

  const nextState: StudyAppState = {
    ...prev,
    studentProfile: nextProfile,
    flashcards: nextFlashcards,
    vocabReviewedToday: updatedCount,
    heatmapHistory: nextHeatmap,
    dailyContract: justCompletedMorning
      ? {
          ...prev.dailyContract,
          lastMorningCompletedDate: tKey,
        }
      : prev.dailyContract,
  };

  const remainingDue = nextFlashcards.filter((c) => isFlashcardDue(c, now)).length;

  return {
    nextState,
    accepted,
    ignored,
    remainingDue,
    reviewedCardFronts,
    justCompletedMorning,
  };
}

function recordProcessedReviewId(seenSet: Set<string>, reviewId: string): void {
  seenSet.add(reviewId);
  if (seenSet.size > MAX_PROCESSED_PHONE_REVIEW_IDS) {
    const oldest = seenSet.values().next().value;
    if (typeof oldest === 'string') {
      seenSet.delete(oldest);
    }
  }
}

export function applyPhoneFsrsReviewsPure(
  prev: StudyAppState,
  reviews: LanFsrsReviewItem[],
  processedReviewIds: Set<string>,
  now: Date = new Date()
): {
  nextState: StudyAppState;
  result: LanFsrsApplyResult;
  justCompletedMorning: boolean;
} {
  const validRatings = new Set<LanFsrsRatingKey>(['again', 'hard', 'good', 'easy']);
  const freshReviews: LanFsrsReviewItem[] = [];
  let duplicate = 0;
  let malformedIgnored = 0;

  if (Array.isArray(reviews)) {
    for (const item of reviews) {
      if (
        !item ||
        typeof item.reviewId !== 'string' ||
        !item.reviewId.trim() ||
        typeof item.cardId !== 'string' ||
        !item.cardId.trim() ||
        !validRatings.has(item.rating)
      ) {
        malformedIgnored += 1;
        continue;
      }
      const reviewId = item.reviewId.trim();
      if (processedReviewIds.has(reviewId)) {
        duplicate += 1;
        continue;
      }
      recordProcessedReviewId(processedReviewIds, reviewId);
      freshReviews.push({
        reviewId,
        cardId: item.cardId.trim(),
        rating: item.rating,
        reviewedAt: item.reviewedAt,
      });
    }
  }

  const applied = applyFreshPhoneFsrsReviewsToState(prev, freshReviews, now);
  return {
    nextState: applied.nextState,
    justCompletedMorning: applied.justCompletedMorning,
    result: {
      accepted: applied.accepted,
      duplicate,
      ignored: applied.ignored + malformedIgnored,
      remainingDue: applied.remainingDue,
      reviewedToday: getVocabReviewedForDate(applied.nextState, formatDateKey(now)),
      reviewedCardFronts: applied.reviewedCardFronts,
    },
  };
}

export interface FlashcardsFeynmanSliceDeps {
  state: StudyAppState;
  stateRef: React.MutableRefObject<StudyAppState>;
  setState: SetStudyStateFn;
  pushToast: PushToastFn;
}

export function useFlashcardsFeynmanSlice({
  state,
  stateRef,
  setState,
  pushToast,
}: FlashcardsFeynmanSliceDeps) {
  const processedPhoneReviewIdsRef = useRef<Set<string>>(new Set());
  const todayKey = formatDateKey();
  const dueFlashcardsByDeck = useMemo<Record<FlashcardDeckKind, FlashcardItem[]>>(() => {
    const now = new Date();
    const grouped: Record<FlashcardDeckKind, FlashcardItem[]> = {
      english_vocab: [],
      math_formula: [],
      bio_term: [],
      custom: [],
    };
    for (const card of state.flashcards) {
      if (!isFlashcardDue(card, now)) continue;
      if (grouped[card.deck]) {
        grouped[card.deck].push(card);
      } else {
        grouped.custom.push(card);
      }
    }
    const stateRank = (s: FSRSState['state']): number => {
      if (s === 'relearning') return 0;
      if (s === 'learning') return 1;
      if (s === 'review') return 2;
      return 3;
    };
    (Object.keys(grouped) as FlashcardDeckKind[]).forEach((deck) => {
      grouped[deck].sort((a, b) => {
        const rankDiff = stateRank(a.fsrs.state) - stateRank(b.fsrs.state);
        if (rankDiff !== 0) return rankDiff;
        const freqDiff = (b.frequency ?? 3) - (a.frequency ?? 3);
        if (freqDiff !== 0) return freqDiff;
        return (
          new Date(a.fsrs.nextReviewAt).getTime() - new Date(b.fsrs.nextReviewAt).getTime()
        );
      });
    });
    return grouped;
  }, [state.flashcards, todayKey]);

  const reviewFlashcardCard = useCallback(
    (cardId: string, rating: FSRSRating): FlashcardItem | null => {
      const current = stateRef.current;
      const target = current.flashcards.find((c) => c.id === cardId);
      if (!target) return null;
      const now = new Date();
      const updatedCard = reviewFlashcard(target, rating, now);
      const tKey = formatDateKey(now);
      const credit = dailyCardCredit(target, tKey);
      const morningTarget = Math.max(1, current.dailyContract.morningVocabTarget || 15);
      const nextVocabCount = getVocabReviewedForDate(current, tKey) + credit;
      const justCompletedMorning =
        current.dailyContract.lastMorningCompletedDate !== tKey &&
        nextVocabCount >= morningTarget;

      setState((prev) => {
        const nextHeatmap = recordVocabReviews(prev, tKey, credit);
        const updatedCount = nextHeatmap[tKey].vocabDone;
        const reachedMorning =
          updatedCount >= Math.max(1, prev.dailyContract.morningVocabTarget || 15);
        const nextProfile = updateStreakOnActivity(
          prev.studentProfile,
          prev.heatmapHistory,
          nextHeatmap,
          tKey
        );
        return {
          ...prev,
          studentProfile: nextProfile,
          flashcards: prev.flashcards.map((c) => (c.id === cardId ? updatedCard : c)),
          vocabReviewedToday: updatedCount,
          heatmapHistory: nextHeatmap,
          dailyContract:
            reachedMorning && prev.dailyContract.lastMorningCompletedDate !== tKey
              ? {
                  ...prev.dailyContract,
                  lastMorningCompletedDate: tKey,
                }
              : prev.dailyContract,
        };
      });

      if (justCompletedMorning && current.dailyContract.enableMorningVocab) {
        pushToast({
          kind: 'success',
          title: '早读背词契约已达成！',
          detail: `今日已完成 ${nextVocabCount} 张 FSRS 闪卡复习（目标 ${morningTarget} 词），状态已点亮。`,
        });
      }

      return updatedCard;
    },
    [pushToast, setState, stateRef]
  );

  const applyPhoneFsrsReviews = useCallback(
    (reviews: LanFsrsReviewItem[]): LanFsrsApplyResult => {
      const now = new Date();
      const current = stateRef.current;
      const validRatings = new Set<LanFsrsRatingKey>(['again', 'hard', 'good', 'easy']);
      const freshReviews: LanFsrsReviewItem[] = [];
      let duplicate = 0;
      let malformedIgnored = 0;

      if (Array.isArray(reviews)) {
        for (const item of reviews) {
          if (
            !item ||
            typeof item.reviewId !== 'string' ||
            !item.reviewId.trim() ||
            typeof item.cardId !== 'string' ||
            !item.cardId.trim() ||
            !validRatings.has(item.rating)
          ) {
            malformedIgnored += 1;
            continue;
          }
          const reviewId = item.reviewId.trim();
          if (processedPhoneReviewIdsRef.current.has(reviewId)) {
            duplicate += 1;
            continue;
          }
          recordProcessedReviewId(processedPhoneReviewIdsRef.current, reviewId);
          freshReviews.push({
            reviewId,
            cardId: item.cardId.trim(),
            rating: item.rating,
            reviewedAt: item.reviewedAt,
          });
        }
      }

      if (freshReviews.length === 0) {
        const remainingDue = current.flashcards.filter((c) =>
          isFlashcardDue(c, now)
        ).length;
        return {
          accepted: 0,
          duplicate,
          ignored: malformedIgnored,
          remainingDue,
          reviewedToday: getVocabReviewedForDate(current, formatDateKey(now)),
          reviewedCardFronts: [],
        };
      }

      const preview = applyFreshPhoneFsrsReviewsToState(current, freshReviews, now);

      if (preview.accepted > 0) {
        setState((prev) =>
          applyFreshPhoneFsrsReviewsToState(prev, freshReviews, now).nextState
        );

        // Immediately push updated remaining due cards back to LAN Bridge (<50ms round-trip)
        const nextSnapshot = buildLanFsrsDueSnapshot(preview.nextState, now);
        void desktopBridge.syncLanFsrsDueCards(nextSnapshot).catch(() => undefined);

        const frontsSummary =
          preview.reviewedCardFronts.length > 0
            ? `「${preview.reviewedCardFronts.slice(0, 2).join('、')}${preview.reviewedCardFronts.length > 2 ? ' 等' : ''}」`
            : '';
        const morningNote =
          preview.justCompletedMorning && current.dailyContract.enableMorningVocab
            ? '，并已达成今日早读背词契约！'
            : `，今日剩余到期 ${preview.remainingDue} 张。`;
        pushToast({
          kind: 'success',
          title: `手机闪卡已同步 ${preview.accepted} 条 FSRS 复习`,
          detail: frontsSummary
            ? `已更新 ${frontsSummary} 记忆曲线${morningNote}`
            : `FSRS 记忆曲线与今日连胜统计已刷新${morningNote}`,
        });
      }

      return {
        accepted: preview.accepted,
        duplicate,
        ignored: preview.ignored + malformedIgnored,
        remainingDue: preview.remainingDue,
        reviewedToday: getVocabReviewedForDate(preview.nextState, formatDateKey(now)),
        reviewedCardFronts: preview.reviewedCardFronts,
      };
    },
    [pushToast, setState, stateRef]
  );

  const addCustomFlashcard = useCallback(
    (
      cardInput: Omit<FlashcardItem, 'id' | 'fsrs'> & { id?: string; fsrs?: FSRSState }
    ): FlashcardItem => {
      const nowIso = new Date().toISOString();
      const created: FlashcardItem = {
        ...cardInput,
        id: cardInput.id || makeId('fc-custom'),
        deck: cardInput.deck || 'custom',
        courseId: cardInput.courseId || 'course-math2',
        tags: cardInput.tags && cardInput.tags.length > 0 ? cardInput.tags : ['自建闪卡'],
        fsrs: cardInput.fsrs || {
          stability: 1.0,
          difficultyScore: 5.5,
          nextReviewAt: nowIso,
          reps: 0,
          lapses: 0,
          state: 'new',
        },
      };

      setState((prev) => ({
        ...prev,
        flashcards: [created, ...prev.flashcards],
      }));

      pushToast({
        kind: 'success',
        title: '已添加自定义闪卡',
        detail: `「${created.front.replace(/\$\$?([^$]+)\$\$?/g, (_m, inner: string) => inner.replace(/\\text\{([^}]*)\}/g, '$1').replace(/\\[a-zA-Z]+/g, '').replace(/[{}^_]/g, '')).slice(0, 28)}」已加入 FSRS 记忆队列。`,
      });
      return created;
    },
    [pushToast, setState]
  );

  const importFlashcardsBatch = useCallback(
    (items: VocabImportPreviewItem[]): { added: number; skipped: number } => {
      if (!Array.isArray(items) || items.length === 0) {
        pushToast({
          kind: 'warning',
          title: '未检测到可导入的词卡',
          detail: '请检查导入文件格式或模板内容后重试。',
        });
        return { added: 0, skipped: 0 };
      }

      const normalizeFront = (raw: string) =>
        raw.trim().toLowerCase().replace(/\s+/g, ' ');

      const current = stateRef.current;
      const seenFronts = new Set<string>(
        current.flashcards.map((c) => normalizeFront(c.front))
      );
      const nowIso = new Date().toISOString();
      const toAdd: FlashcardItem[] = [];
      let skipped = 0;

      const deckToCourseId = (deck: FlashcardDeckKind): string => {
        if (deck === 'english_vocab') return 'course-eng1';
        if (deck === 'math_formula') return 'course-math2';
        if (deck === 'bio_term') return 'course-nju-bio';
        return current.courses[0]?.id || 'course-eng1';
      };

      const validDecks = new Set<FlashcardDeckKind>([
        'english_vocab',
        'math_formula',
        'bio_term',
        'custom',
      ]);

      items.forEach((item, idx) => {
        const front = (item.front || '').trim();
        const back = (item.back || '').trim();
        if (!front || !back) {
          skipped += 1;
          return;
        }
        const key = normalizeFront(front);
        if (seenFronts.has(key)) {
          skipped += 1;
          return;
        }
        seenFronts.add(key);

        const deck: FlashcardDeckKind = validDecks.has(item.deck)
          ? item.deck
          : 'custom';
        const cleanLatex = stripOuterLatexDelimiters(item.latex);

        toAdd.push({
          id: `${makeId('fc-imp')}-${idx}`,
          deck,
          courseId: deckToCourseId(deck),
          front,
          phonetic: item.phonetic?.trim() || undefined,
          back,
          secondaryMeaning: item.secondaryMeaning?.trim() || undefined,
          example: item.example?.trim() || undefined,
          latex: cleanLatex,
          tags: ['批量导入'],
          fsrs: {
            stability: 1.0,
            difficultyScore: 5.5,
            nextReviewAt: nowIso,
            reps: 0,
            lapses: 0,
            state: 'new',
          },
        });
      });

      if (toAdd.length > 0) {
        setState((prev) => ({
          ...prev,
          flashcards: [...toAdd, ...prev.flashcards],
        }));
      }

      if (toAdd.length > 0) {
        pushToast({
          kind: 'success',
          title: `已批量导入 ${toAdd.length} 张 FSRS 闪卡`,
          detail:
            skipped > 0
              ? `已自动跳过 ${skipped} 张重复或空白词卡，新卡均按全新状态排入记忆队列。`
              : '新卡均按全新 FSRS 状态排入记忆队列，可直接开始翻卡或拼写默写。',
        });
      } else {
        pushToast({
          kind: 'info',
          title: '全部词卡已存在于闪卡库中',
          detail: `本次共自动跳过 ${skipped} 条重复项。`,
        });
      }

      return { added: toAdd.length, skipped };
    },
    [pushToast, setState, stateRef]
  );

  const saveAiSnippetToFlashcard = useCallback(
    (input: {
      courseId: string;
      nodeId?: string;
      front: string;
      back: string;
      latex?: string;
      deck?: FlashcardItem['deck'];
    }): FlashcardItem => {
      const current = stateRef.current;
      const linkedNode = input.nodeId
        ? current.nodes.find((n) => n.id === input.nodeId)
        : undefined;
      const inferredDeck: FlashcardDeckKind =
        input.deck ||
        (input.courseId === 'course-math2'
          ? 'math_formula'
          : input.courseId === 'course-eng1'
            ? 'english_vocab'
            : input.courseId === 'course-nju-bio'
              ? 'bio_term'
              : 'custom');

      const cleanFront =
        input.front.trim() || linkedNode?.title || '费曼苏格拉底提炼卡';
      const cleanBack = input.back.trim();
      const cleanLatex = stripOuterLatexDelimiters(input.latex);
      const nowIso = new Date().toISOString();

      const created: FlashcardItem = {
        id: makeId('fc-feynman'),
        deck: inferredDeck,
        courseId: input.courseId || linkedNode?.courseId || 'course-math2',
        front: cleanFront,
        back: cleanBack,
        ...(cleanLatex ? { latex: cleanLatex } : {}),
        tags: linkedNode
          ? ['费曼提炼', linkedNode.chapter, linkedNode.title].slice(0, 3)
          : ['费曼提炼', 'AI 闪卡'],
        fsrs: {
          stability: 1.0,
          difficultyScore: 5.2,
          nextReviewAt: nowIso,
          reps: 0,
          lapses: 0,
          state: 'new',
        },
      };

      setState((prev) => ({
        ...prev,
        flashcards: [created, ...prev.flashcards],
      }));

      const plainFront = cleanFront
        .replace(/\$\$?([^$]+)\$\$?/g, (_m, inner: string) =>
          inner
            .replace(/\\text\{([^}]*)\}/g, '$1')
            .replace(/\\max\b/g, 'max')
            .replace(/\\min\b/g, 'min')
            .replace(/\\alpha\b/g, 'α')
            .replace(/\\beta\b/g, 'β')
            .replace(/\\[a-zA-Z]+/g, '')
            .replace(/[{}^_]/g, '')
        )
        .replace(/\s+/g, ' ')
        .trim();

      pushToast({
        kind: 'success',
        title: '已转为 FSRS 闪卡',
        detail: `「${plainFront.slice(0, 26)}${plainFront.length > 26 ? '…' : ''}」已加入 FSRS 间隔复习队列。`,
      });
      return created;
    },
    [pushToast, setState, stateRef]
  );

  const setDailyVocabGoal = useCallback(
    (goal: number) => {
      const normalized = Math.max(5, Math.min(200, Math.round(goal || 30)));
      setState((prev) => ({
        ...prev,
        dailyVocabGoal: normalized,
      }));
      pushToast({
        kind: 'info',
        title: `每日闪卡目标已更新为 ${normalized} 张`,
      });
    },
    [pushToast, setState]
  );

  const feynmanChat = useCallback(
    async (
      nodeId: string,
      history: FeynmanTurn[],
      studentInput: string,
      callbacks?: AiStreamCallbacks,
      options?: { ragContext?: string }
    ): Promise<FeynmanFollowUpResult> => {
      const current = stateRef.current;
      const node = current.nodes.find((n) => n.id === nodeId);
      if (!node) {
        return {
          teacherReply: '未找到对应知识点节点，请先在课程树中选择一个 28 考研专题。',
          probingQuestion: '',
          understandingScore: 0,
          masterTip: '请在课程目录中点选目标知识点后再启动费曼对练。',
          isComplete: true,
        };
      }

      const nodeForPrompt: KnowledgeNode = options?.ragContext?.trim()
        ? {
            ...node,
            summary: `${node.summary}\n\n${options.ragContext.trim()}`,
          }
        : node;

      const result = await generateFeynmanFollowUp(
        nodeForPrompt,
        history,
        studentInput,
        current.aiConfig,
        callbacks
      );

      if (result.isComplete) {
        const rating = scoreToFSRSRating(result.understandingScore);
        const tKey = formatDateKey();
        setState((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  mastery: updateNodeMastery(n.mastery, result.understandingScore, rating),
                  fsrs: updateFSRSState(n.fsrs, rating),
                }
              : n
          ),
          ...recordQuizActivity(prev, tKey),
          dailyContract:
            prev.dailyContract.lastEveningCompletedDate === tKey
              ? prev.dailyContract
              : {
                  ...prev.dailyContract,
                  lastEveningCompletedDate: tKey,
                },
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution ?? prev.lastAiAttribution,
        }));

        pushToast({
          kind: result.understandingScore >= 80 ? 'success' : 'info',
          title: `费曼验真完成 · ${result.understandingScore} 分`,
          detail: `「${node.title}」的掌握度与 FSRS 间隔复习周期已自动更新。`,
        });
      } else if (result.attribution) {
        setState((prev) => ({
          ...prev,
          aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
          lastAiAttribution: result.attribution ?? prev.lastAiAttribution,
        }));
      }

      return result;
    },
    [pushToast, setState, stateRef]
  );

  const feynmanFollowUpStream = useCallback(
    async (
      nodeId: string,
      history: FeynmanTurn[],
      userQuestion: string,
      callbacks?: AiStreamCallbacks,
      options?: { ragContext?: string }
    ): Promise<{ reply: string; attribution: AiRuntimeAttribution }> => {
      const current = stateRef.current;
      const node = current.nodes.find((n) => n.id === nodeId) || current.nodes[0];
      if (!node) {
        return {
          reply: '未找到对应知识点节点，请先在课程目录中选中目标专题后再发起追问。',
          attribution: {
            engine: 'builtin',
            model: '青禾内置 28 考研引擎',
            isLiveExternal: false,
            latencyMs: 2,
            timestamp: new Date().toISOString(),
          },
        };
      }

      const nodeForPrompt: KnowledgeNode = options?.ragContext?.trim()
        ? {
            ...node,
            summary: `${node.summary}\n\n${options.ragContext.trim()}`,
          }
        : node;

      const result = await askFeynmanFollowUpStream(
        nodeForPrompt,
        history,
        userQuestion,
        current.aiConfig,
        callbacks
      );

      setState((prev) => ({
        ...prev,
        aiConfig: applyAiAttributionToConfig(prev.aiConfig, result.attribution),
        lastAiAttribution: result.attribution,
      }));

      return result;
    },
    [setState, stateRef]
  );

  const exportMistakePaper = useCallback(
    (includeAnswers = true): MistakePaperExportResult => {
      const current = stateRef.current;
      const result = exportMistakePaperHtml(
        current.mistakes,
        current.questions,
        current.courses,
        current.studentProfile.name,
        { includeAnswers, triggerDownload: true }
      );
      pushToast({
        kind: 'success',
        title: `已导出 A4 错题重测卷（${result.questionCount} 题）`,
        detail: `${result.fileName}（打开即可直接打印或另存为 PDF）`,
      });
      return result;
    },
    [pushToast, stateRef]
  );

  const exportMarkdownNotes = useCallback((): NotesMarkdownExportResult => {
    const current = stateRef.current;
    const result = exportNotesMarkdown(
      current.courses,
      current.nodes,
      current.formulas,
      {
        studentName: current.studentProfile.name,
        targetLabel: `${current.studentProfile.examCohort} · ${current.studentProfile.targetUniversity}${current.studentProfile.targetMajor}`,
        longSentences: current.longSentences,
        essayTemplates: current.essayTemplates,
        triggerDownload: true,
      }
    );
    pushToast({
      kind: 'success',
      title: 'Obsidian 笔记归档已导出',
      detail: `${result.fileName}（含 ${result.nodeCount} 节点 · ${result.formulaCount} 条公式）`,
    });
    return result;
  }, [pushToast, stateRef]);

  const exportPreExamBooklet = useCallback(() => {
    const current = stateRef.current;
    downloadPreExamFoldBooklet(current);
    const hasMistakes = current.mistakes.some((m) =>
      current.questions.some((q) => q.id === m.questionId)
    );
    pushToast({
      kind: 'success',
      title: hasMistakes
        ? '已导出考前 A4 折叠错题小册'
        : '已导出考前 A4 折叠公式速查小册',
      detail: hasMistakes
        ? '已按未清零与 FSRS 最低保持率精选 Top-30 高危错题，打印后沿中线虚线对折即可盲测。'
        : '当前错题本为空，已自动汇总高频公式与核心考点，打印后沿中线虚线对折即可随身盲测。',
    });
  }, [pushToast, stateRef]);

  return useMemo(
    () => ({
      dueFlashcardsByDeck,
      reviewFlashcardCard,
      applyPhoneFsrsReviews,
      addCustomFlashcard,
      importFlashcardsBatch,
      saveAiSnippetToFlashcard,
      setDailyVocabGoal,
      feynmanChat,
      feynmanFollowUpStream,
      exportMistakePaper,
      exportMarkdownNotes,
      exportPreExamBooklet,
    }),
    [
      dueFlashcardsByDeck,
      reviewFlashcardCard,
      applyPhoneFsrsReviews,
      addCustomFlashcard,
      importFlashcardsBatch,
      saveAiSnippetToFlashcard,
      setDailyVocabGoal,
      feynmanChat,
      feynmanFollowUpStream,
      exportMistakePaper,
      exportMarkdownNotes,
      exportPreExamBooklet,
    ]
  );
}
