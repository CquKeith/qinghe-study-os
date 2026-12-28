import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import {
  calculateRetrievability,
  previewFlashcardIntervals,
} from '../../../services/fsrs';
import type {
  FlashcardDeckKind,
  FlashcardItem,
  FSRSRating,
} from '../../../types';
import { buildFlashcardRound, ROUND_SIZE } from '../flashcardRound';
import { DECK_META_MAP } from './flashcardHelpers';
import type { CustomCardFormState } from './types';

export interface UseFlashcardQueueOptions {
  activeDeck: FlashcardDeckKind;
  setActiveDeck: React.Dispatch<React.SetStateAction<FlashcardDeckKind>>;
  todayKey: string;
  totalFlashcardCount: number;
  cardById: Map<string, FlashcardItem>;
  activeDeckCards: FlashcardItem[];
  activeDeckDueCards: FlashcardItem[];
  dueFlashcardsByDeck: Record<FlashcardDeckKind, FlashcardItem[]>;
  reviewFlashcardCard: (
    cardId: string,
    rating: FSRSRating
  ) => FlashcardItem | null | undefined;
  addCustomFlashcard: (input: {
    deck: FlashcardDeckKind;
    courseId: string;
    front: string;
    phonetic?: string;
    pos?: string;
    latex?: string;
    back: string;
    secondaryMeaning?: string;
    mnemonic?: string;
    example?: string;
    exampleZh?: string;
    frequency?: 1 | 2 | 3 | 4 | 5;
    tags: string[];
  }) => FlashcardItem;
  setIsFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  onStopAudio: () => void;
  onStopEarMode: () => void;
  onResetSpelling: () => void;
  onCloseCreateModal: () => void;
}

export function useFlashcardQueue({
  activeDeck,
  setActiveDeck,
  todayKey,
  totalFlashcardCount,
  cardById,
  activeDeckCards,
  activeDeckDueCards,
  dueFlashcardsByDeck,
  reviewFlashcardCard,
  addCustomFlashcard,
  setIsFlipped,
  onStopAudio,
  onStopEarMode,
  onResetSpelling,
  onCloseCreateModal,
}: UseFlashcardQueueOptions) {
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [sessionDone, setSessionDone] = useState(0);
  const [restoredDone, setRestoredDone] = useState(0);
  const [sessionGoodCount, setSessionGoodCount] = useState(0);
  const [sessionMode, setSessionMode] = useState<'due' | 'practice'>('due');
  const [requeuedIds, setRequeuedIds] = useState<Set<string>>(() => new Set());
  const [pinnedCardId, setPinnedCardId] = useState<string | null>(null);
  const [lastRatedHint, setLastRatedHint] = useState<string | null>(null);

  const hintTimerRef = useRef<number | null>(null);
  const initializedDeckRef = useRef<string | null>(null);
  const pendingImportSyncDeckRef = useRef<FlashcardDeckKind | null>(null);

  const validQueueIds = useMemo(
    () => queueIds.filter((id) => cardById.has(id)),
    [queueIds, cardById]
  );

  const currentCard: FlashcardItem | null = useMemo(() => {
    if (pinnedCardId) {
      const pinned = cardById.get(pinnedCardId);
      if (pinned && pinned.deck === activeDeck) return pinned;
    }
    return validQueueIds.length > 0 ? cardById.get(validQueueIds[0]) ?? null : null;
  }, [pinnedCardId, validQueueIds, cardById, activeDeck]);

  const isPinnedOutsideQueue = Boolean(
    pinnedCardId &&
      currentCard &&
      currentCard.id === pinnedCardId &&
      validQueueIds[0] !== pinnedCardId
  );

  const isRequeuedCurrent = Boolean(
    currentCard && requeuedIds.has(currentCard.id)
  );

  const predictedIntervals = useMemo(
    () => (currentCard ? previewFlashcardIntervals(currentCard.fsrs) : null),
    [currentCard]
  );

  const flashFeedback = useCallback((message: string) => {
    setLastRatedHint(message);
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
    }
    hintTimerRef.current = window.setTimeout(() => {
      setLastRatedHint(null);
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
    };
  }, []);

  // Preserve the live order between ratings, but rebuild when the local day changes.
  useEffect(() => {
    const key = `${todayKey}:${activeDeck}`;
    if (initializedDeckRef.current === key) return;
    initializedDeckRef.current = key;

    onStopEarMode();
    const init = buildFlashcardRound(
      activeDeckCards,
      activeDeckDueCards,
      todayKey
    );
    setQueueIds(init.ids);
    setSessionTotal(init.done + init.ids.length);
    setSessionDone(init.done);
    setRestoredDone(init.done);
    setSessionGoodCount(0);
    setSessionMode('due');
    setRequeuedIds(new Set(init.retryIds));
    setPinnedCardId(null);
    setIsFlipped(false);
    onResetSpelling();
    setLastRatedHint(null);
  }, [
    activeDeck,
    activeDeckCards,
    activeDeckDueCards,
    onResetSpelling,
    onStopEarMode,
    setIsFlipped,
    todayKey,
  ]);

  // Sync newly imported flashcards into the active queue when import completes
  useEffect(() => {
    const syncDeck = pendingImportSyncDeckRef.current;
    if (!syncDeck || syncDeck !== activeDeck) return;
    pendingImportSyncDeckRef.current = null;
    const dueIds = dueFlashcardsByDeck[syncDeck].map((c) => c.id);
    if (dueIds.length === 0) return;
    setQueueIds((prev) => {
      const existingSet = new Set(prev);
      const fresh = dueIds.filter((id) => !existingSet.has(id));
      if (fresh.length === 0) return prev;
      const merged = [...fresh.slice(0, ROUND_SIZE), ...prev];
      setSessionTotal(merged.length + sessionDone);
      return merged;
    });
    setPinnedCardId(null);
    setIsFlipped(false);
    onResetSpelling();
  }, [
    activeDeck,
    dueFlashcardsByDeck,
    onResetSpelling,
    sessionDone,
    setIsFlipped,
    totalFlashcardCount,
  ]);

  const handleInitPracticePlaylist = useCallback((playlistIds: string[]) => {
    setQueueIds(playlistIds);
    setSessionTotal(playlistIds.length);
    setSessionDone(0);
    setRestoredDone(0);
    setSessionGoodCount(0);
    setSessionMode('practice');
  }, []);

  const handleFocusPlaylistCard = useCallback((reorderedQueue: string[]) => {
    setPinnedCardId(null);
    setQueueIds(reorderedQueue);
  }, []);

  const handleRate = useCallback(
    (rating: FSRSRating) => {
      if (!currentCard) return;
      onStopAudio();

      const updated = reviewFlashcardCard(currentCard.id, rating);
      const nextPreview = predictedIntervals?.[rating] ?? '已更新';
      setIsFlipped(false);
      onResetSpelling();

      if (isPinnedOutsideQueue) {
        setPinnedCardId(null);
        flashFeedback(
          rating === 1
            ? `已记录「忘记重来」· 下次间隔 ${nextPreview}`
            : `速查评分已同步 FSRS · 下次复习 ${nextPreview}`
        );
        return;
      }

      if (rating === 1) {
        setRequeuedIds((prev) => new Set(prev).add(currentCard.id));
        setQueueIds((prev) => {
          const remaining = prev.filter((id) => id !== currentCard.id);
          if (remaining.length === 0) return [currentCard.id];
          const next = [...remaining];
          next.splice(Math.min(3, remaining.length), 0, currentCard.id);
          return next;
        });
        flashFeedback('已标为「忘记重来」· 将在本轮稍后再次抽测');
      } else {
        setSessionDone((prev) => prev + 1);
        if (rating >= 3) setSessionGoodCount((prev) => prev + 1);
        setRequeuedIds((prev) => {
          if (!prev.has(currentCard.id)) return prev;
          const next = new Set(prev);
          next.delete(currentCard.id);
          return next;
        });
        setQueueIds((prev) => prev.filter((id) => id !== currentCard.id));
        const labelMap: Record<2 | 3 | 4, string> = {
          2: '模糊困难',
          3: '记得良好',
          4: '秒答简单',
        };
        flashFeedback(
          `已评「${labelMap[rating]}」· 下次复习 ${nextPreview}${
            updated ? `（稳定度 ${updated.fsrs.stability}d）` : ''
          }`
        );
      }
    },
    [
      currentCard,
      flashFeedback,
      isPinnedOutsideQueue,
      onResetSpelling,
      onStopAudio,
      predictedIntervals,
      reviewFlashcardCard,
      setIsFlipped,
    ]
  );

  const handleSelectCard = useCallback(
    (card: FlashcardItem) => {
      onStopAudio();
      setIsFlipped(false);
      onResetSpelling();
      if (validQueueIds.includes(card.id)) {
        setPinnedCardId(null);
        setQueueIds((prev) => [
          card.id,
          ...prev.filter((id) => id !== card.id),
        ]);
      } else {
        setPinnedCardId(card.id);
      }
    },
    [onResetSpelling, onStopAudio, setIsFlipped, validQueueIds]
  );

  const handleStepQueue = useCallback(
    (direction: 'prev' | 'next') => {
      onStopAudio();
      setIsFlipped(false);
      onResetSpelling();
      if (isPinnedOutsideQueue) {
        setPinnedCardId(null);
        return;
      }
      if (validQueueIds.length <= 1) return;
      setQueueIds((prev) => {
        const clean = prev.filter((id) => cardById.has(id));
        if (clean.length <= 1) return clean;
        return direction === 'next'
          ? [...clean.slice(1), clean[0]]
          : [clean[clean.length - 1], ...clean.slice(0, -1)];
      });
    },
    [
      cardById,
      isPinnedOutsideQueue,
      onResetSpelling,
      onStopAudio,
      setIsFlipped,
      validQueueIds.length,
    ]
  );

  const handleLoadExtraPractice = useCallback(() => {
    onStopAudio();
    const now = new Date();
    const remainingDue = dueFlashcardsByDeck[activeDeck];
    const nextMode: 'due' | 'practice' =
      remainingDue.length > 0 ? 'due' : 'practice';
    const nextBatch =
      remainingDue.length > 0
        ? remainingDue.slice(0, ROUND_SIZE)
        : [...activeDeckCards]
            .sort(
              (a, b) =>
                calculateRetrievability(a.fsrs, now) -
                calculateRetrievability(b.fsrs, now)
            )
            .slice(0, ROUND_SIZE);

    const ids = nextBatch.map((c) => c.id);
    setQueueIds(ids);
    setSessionTotal(ids.length);
    setSessionDone(0);
    setRestoredDone(0);
    setSessionGoodCount(0);
    setSessionMode(nextMode);
    setRequeuedIds(new Set());
    setPinnedCardId(null);
    setIsFlipped(false);
    onResetSpelling();

    if (ids.length > 0) {
      flashFeedback(
        nextMode === 'due'
          ? `已装载 ${ids.length} 张新卡 / 待复习卡，继续冲刺`
          : `已开启巩固复习模式 · 优先抽取遗忘风险最高的 ${ids.length} 张卡`
      );
    }
  }, [
    activeDeck,
    activeDeckCards,
    dueFlashcardsByDeck,
    flashFeedback,
    onResetSpelling,
    onStopAudio,
    setIsFlipped,
  ]);

  const scheduleDeckSync = useCallback(
    (targetDeck: FlashcardDeckKind, feedbackMessage: string) => {
      pendingImportSyncDeckRef.current = targetDeck;
      if (targetDeck !== activeDeck) {
        initializedDeckRef.current = null;
        setActiveDeck(targetDeck);
      }
      flashFeedback(feedbackMessage);
    },
    [activeDeck, flashFeedback, setActiveDeck]
  );

  const handleAfterVocabImport = useCallback(
    (result: { added: number; skipped: number; deck: FlashcardDeckKind }) => {
      if (result.added <= 0) return;
      scheduleDeckSync(
        result.deck,
        `已批量导入 ${result.added} 张新闪卡至「${DECK_META_MAP[result.deck].label}」${
          result.skipped > 0 ? `（跳过重复 ${result.skipped} 张）` : ''
        }`
      );
    },
    [scheduleDeckSync]
  );

  const handleCreateCard = useCallback(
    (form: CustomCardFormState) => {
      const targetDeck = form.deck;
      const meta = DECK_META_MAP[targetDeck];
      const created = addCustomFlashcard({
        deck: targetDeck,
        courseId: meta.courseId,
        front: form.front.trim(),
        phonetic: form.phonetic.trim() || undefined,
        pos: form.pos.trim() || undefined,
        latex: form.latex.trim() || undefined,
        back: form.back.trim(),
        secondaryMeaning: form.secondaryMeaning.trim() || undefined,
        mnemonic: form.mnemonic.trim() || undefined,
        example: form.example.trim() || undefined,
        exampleZh: form.exampleZh.trim() || undefined,
        frequency: 4,
        tags: [meta.shortLabel, '自建闪卡'],
      });

      onCloseCreateModal();
      if (targetDeck !== activeDeck) {
        initializedDeckRef.current = `${todayKey}:${targetDeck}`;
        setActiveDeck(targetDeck);
        setQueueIds([created.id]);
        setSessionTotal(1);
        setSessionDone(0);
        setRestoredDone(0);
        setSessionGoodCount(0);
        setSessionMode('due');
        setPinnedCardId(null);
      } else {
        setPinnedCardId(null);
        setQueueIds((prev) => [
          created.id,
          ...prev.filter((id) => id !== created.id),
        ]);
        setSessionTotal((prev) => Math.max(prev + 1, 1));
      }
      setIsFlipped(false);
    },
    [
      activeDeck,
      addCustomFlashcard,
      onCloseCreateModal,
      setActiveDeck,
      setIsFlipped,
      todayKey,
    ]
  );

  const currentIndexDisplay = useMemo(() => {
    if (!currentCard) return null;
    if (isPinnedOutsideQueue) return '速查直达';
    const total = Math.max(sessionTotal, sessionDone + validQueueIds.length);
    const currentPos = Math.min(total, sessionDone + 1);
    return `${currentPos} / ${total} ${
      sessionMode === 'practice' ? '巩固复习' : '待复习'
    }`;
  }, [
    currentCard,
    isPinnedOutsideQueue,
    sessionDone,
    sessionMode,
    sessionTotal,
    validQueueIds.length,
  ]);

  const dueIds = useMemo(
    () => new Set(activeDeckDueCards.map((card) => card.id)),
    [activeDeckDueCards]
  );
  const remainingDueAfterBatch =
    activeDeckDueCards.length -
    validQueueIds.filter((id) => dueIds.has(id)).length;
  const extraCount = Math.min(
    ROUND_SIZE,
    activeDeckDueCards.length || activeDeckCards.length
  );
  const newlyCompleted = sessionDone - restoredDone;

  return {
    validQueueIds,
    currentCard,
    isPinnedOutsideQueue,
    isRequeuedCurrent,
    predictedIntervals,
    sessionDone,
    restoredDone,
    newlyCompleted,
    sessionGoodCount,
    requeuedCount: requeuedIds.size,
    pinnedCardId,
    setPinnedCardId,
    lastRatedHint,
    currentIndexDisplay,
    remainingDueAfterBatch,
    extraCount,
    flashFeedback,
    handleInitPracticePlaylist,
    handleFocusPlaylistCard,
    handleRate,
    handleSelectCard,
    handleStepQueue,
    handleLoadExtraPractice,
    scheduleDeckSync,
    handleAfterVocabImport,
    handleCreateCard,
  };
}
