import React, {
  Suspense,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useStudyStore } from '../../store/useStudyStore';
import type { FlashcardDeckKind, FlashcardItem } from '../../types';
import { ViewFallback } from '../common/ViewFallback';
import { AddFlashcardModal } from './panels/AddFlashcardModal';
import { DeckOverviewHeader } from './panels/DeckOverviewHeader';
import {
  cleanTextForSpeech,
  DECK_LIST,
  DECK_META_MAP,
  parseMathPrompt,
} from './panels/flashcardHelpers';
import { FlashcardReviewStage } from './panels/FlashcardReviewStage';
import {
  FlashcardShortcutRibbon,
  FlashcardToolsPanel,
} from './panels/FlashcardToolsPanel';
import type { FlashcardStudyMode, SpeechAccent } from './panels/types';
import { useEarTrainingPlayer } from './panels/useEarTrainingPlayer';
import { useFlashcardKeyboard } from './panels/useFlashcardKeyboard';
import { useFlashcardQueue } from './panels/useFlashcardQueue';
import { useSpellingSession } from './panels/useSpellingSession';
import { VocabBankTablePanel } from './panels/VocabBankTablePanel';

const LazyArsenalManagerModal = React.lazy(() =>
  import('../curriculum/ArsenalManagerModal').then((m) => ({
    default: m.ArsenalManagerModal,
  }))
);
const LazyVocabImportModal = React.lazy(() =>
  import('./VocabImportModal').then((m) => ({ default: m.VocabImportModal }))
);
const LazyClozeRecitationModal = React.lazy(() =>
  import('./ClozeRecitationModal').then((m) => ({
    default: m.ClozeRecitationModal,
  }))
);

export interface FlashcardViewProps {
  initialDeck?: FlashcardDeckKind;
}

export const FlashcardView: React.FC<FlashcardViewProps> = ({
  initialDeck = 'english_vocab',
}) => {
  const {
    state,
    todayKey,
    setActiveRoute,
    dueFlashcardsByDeck,
    reviewFlashcardCard,
    addCustomFlashcard,
    setDailyVocabGoal,
    commandPaletteOpen,
    focusStudioOpen,
    downloadModalOpen,
    examLock,
    installedArsenalPacks,
    pushToast,
  } = useStudyStore();

  const [activeDeck, setActiveDeck] = useState<FlashcardDeckKind>(initialDeck);
  const [studyMode, setStudyMode] = useState<FlashcardStudyMode>('flip');
  const [isFlipped, setIsFlipped] = useState(false);
  const [accent, setAccent] = useState<SpeechAccent>('en-GB');
  const [showFormulaOnFront, setShowFormulaOnFront] = useState(false);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [arsenalModalOpen, setArsenalModalOpen] = useState(false);
  const [clozeModalOpen, setClozeModalOpen] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const stopAudioRef = useRef<() => void>(() => {});
  const stopEarModeRef = useRef<() => void>(() => {});
  const resetSpellingRef = useRef<() => void>(() => {});

  const cardById = useMemo(() => {
    const map = new Map<string, FlashcardItem>();
    for (const c of state.flashcards) map.set(c.id, c);
    return map;
  }, [state.flashcards]);

  const cardsByDeck = useMemo<Record<FlashcardDeckKind, FlashcardItem[]>>(() => {
    const grouped: Record<FlashcardDeckKind, FlashcardItem[]> = {
      english_vocab: [],
      math_formula: [],
      bio_term: [],
      custom: [],
    };
    for (const card of state.flashcards) {
      if (grouped[card.deck]) grouped[card.deck].push(card);
      else grouped.custom.push(card);
    }
    return grouped;
  }, [state.flashcards]);

  const activeDeckCards = cardsByDeck[activeDeck];
  const activeDeckDueCards = dueFlashcardsByDeck[activeDeck];

  const handleStopAudioProxy = useCallback(() => stopAudioRef.current(), []);
  const handleStopEarModeProxy = useCallback(() => stopEarModeRef.current(), []);
  const handleResetSpellingProxy = useCallback(() => resetSpellingRef.current(), []);
  const handleCloseCreateModal = useCallback(() => setCreateModalOpen(false), []);

  const queue = useFlashcardQueue({
    activeDeck,
    setActiveDeck,
    todayKey,
    totalFlashcardCount: state.flashcards.length,
    cardById,
    activeDeckCards,
    activeDeckDueCards,
    dueFlashcardsByDeck,
    reviewFlashcardCard,
    addCustomFlashcard,
    setIsFlipped,
    onStopAudio: handleStopAudioProxy,
    onStopEarMode: handleStopEarModeProxy,
    onResetSpelling: handleResetSpellingProxy,
    onCloseCreateModal: handleCloseCreateModal,
  });

  const handlePrepareEarStart = useCallback(() => {
    setStudyMode('flip');
    resetSpellingRef.current();
    queue.setPinnedCardId(null);
  }, [queue]);

  const ear = useEarTrainingPlayer({
    accent,
    activeDeckCards,
    cardById,
    validQueueIds: queue.validQueueIds,
    pinnedCardId: queue.pinnedCardId,
    pushToast,
    flashFeedback: queue.flashFeedback,
    onInitPracticePlaylist: queue.handleInitPracticePlaylist,
    onPrepareEarStart: handlePrepareEarStart,
    onFocusPlaylistCard: queue.handleFocusPlaylistCard,
    onSetFlipped: setIsFlipped,
  });

  stopEarModeRef.current = ear.stopEarMode;
  stopAudioRef.current = ear.earModeActive ? ear.stopEarMode : ear.stopSpeaking;

  const anyLocalModalOpen =
    createModalOpen || importModalOpen || arsenalModalOpen || clozeModalOpen;

  const spelling = useSpellingSession({
    currentCard: queue.currentCard,
    studyMode,
    accent,
    speechSupported: ear.speechSupported,
    anyModalOpen: anyLocalModalOpen,
    speakText: ear.speakText,
  });

  resetSpellingRef.current = spelling.resetSpelling;

  const speakCurrentCard = useCallback(() => {
    const card = queue.currentCard;
    if (!card) return;
    if (card.deck === 'english_vocab') {
      ear.speakText(card.front, accent);
      return;
    }
    if (card.deck === 'bio_term') {
      const raw = isFlipped ? card.back : card.front;
      ear.speakText(cleanTextForSpeech(raw), 'zh-CN');
      return;
    }
    if (card.deck === 'math_formula') {
      ear.speakText(cleanTextForSpeech(parseMathPrompt(card.front).title), 'zh-CN');
      return;
    }
    const cleanedFront = cleanTextForSpeech(card.front);
    const isPureEnglish = /^[A-Za-z0-9\s,'"-]+$/.test(cleanedFront);
    ear.speakText(cleanedFront, isPureEnglish ? accent : 'zh-CN');
  }, [accent, ear, isFlipped, queue.currentCard]);

  const handleSwitchStudyMode = useCallback(
    (nextMode: FlashcardStudyMode) => {
      if (nextMode === studyMode) return;
      if (nextMode === 'spelling' && ear.earModeActive) ear.stopEarMode();
      setIsFlipped(false);
      spelling.resetSpelling();
      setStudyMode(nextMode);
    },
    [ear, spelling, studyMode]
  );

  const handleCloseLocalModals = useCallback(() => {
    setCreateModalOpen(false);
    setImportModalOpen(false);
    setArsenalModalOpen(false);
    setClozeModalOpen(false);
  }, []);

  const handleToggleFlip = useCallback(() => setIsFlipped((prev) => !prev), []);

  useFlashcardKeyboard({
    anyLocalModalOpen,
    globalOverlayBlocked:
      commandPaletteOpen ||
      focusStudioOpen ||
      downloadModalOpen ||
      examLock.active ||
      !state.onboardingCompleted,
    currentCard: queue.currentCard,
    studyMode,
    isFlipped,
    spellingResult: spelling.spellingResult,
    onCloseLocalModals: handleCloseLocalModals,
    onToggleFlip: handleToggleFlip,
    onSpeakCurrentCard: speakCurrentCard,
    onRate: queue.handleRate,
    onStepQueue: queue.handleStepQueue,
  });

  const goalPct =
    state.dailyVocabGoal > 0
      ? Math.min(100, Math.round((state.vocabReviewedToday / state.dailyVocabGoal) * 100))
      : 0;
  const isDailyGoalReached = state.vocabReviewedToday >= state.dailyVocabGoal;
  const nextSuggestedDeck = useMemo(
    () =>
      DECK_LIST.find(
        (d) => d.id !== activeDeck && dueFlashcardsByDeck[d.id].length > 0
      ),
    [activeDeck, dueFlashcardsByDeck]
  );
  const activeDeckMeta = DECK_META_MAP[activeDeck];

  return (
    <div className="space-y-5">
      <DeckOverviewHeader
        activeDeck={activeDeck}
        studyMode={studyMode}
        hasCurrentCard={Boolean(queue.currentCard)}
        sessionDone={queue.sessionDone}
        requeuedCount={queue.requeuedCount}
        vocabReviewedToday={state.vocabReviewedToday}
        dailyVocabGoal={state.dailyVocabGoal}
        goalPct={goalPct}
        isDailyGoalReached={isDailyGoalReached}
        installedArsenalCount={installedArsenalPacks.length}
        cardsByDeck={cardsByDeck}
        dueFlashcardsByDeck={dueFlashcardsByDeck}
        onFocusStage={() => {
          stageRef.current?.scrollIntoView({ block: 'start' });
          (studyMode === 'spelling' && spelling.spellingInputRef.current
            ? spelling.spellingInputRef.current
            : stageRef.current
          )?.focus({ preventScroll: true });
        }}
        onSetDailyVocabGoal={setDailyVocabGoal}
        onOpenClozeModal={() => {
          if (ear.earModeActive) ear.stopEarMode();
          setClozeModalOpen(true);
        }}
        onOpenArsenalModal={() => setArsenalModalOpen(true)}
        onOpenImportModal={() => setImportModalOpen(true)}
        onOpenCreateModal={() => setCreateModalOpen(true)}
        onSelectDeck={setActiveDeck}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,64fr)_minmax(0,36fr)] lg:items-start">
        <section className="flex min-w-0 flex-col gap-3.5">
          <FlashcardToolsPanel
            activeDeck={activeDeck}
            studyMode={studyMode}
            speechSupported={ear.speechSupported}
            spellingAutoSpeak={spelling.spellingAutoSpeak}
            earModeActive={ear.earModeActive}
            earPaused={ear.earPaused}
            earSpeed={ear.earSpeed}
            earLoop={ear.earLoop}
            earPhaseLabel={ear.earPhaseLabel}
            earProgressText={ear.earProgressText}
            activeDeckCardCount={activeDeckCards.length}
            onSwitchStudyMode={handleSwitchStudyMode}
            onToggleSpellingAutoSpeak={() =>
              spelling.setSpellingAutoSpeak((prev) => !prev)
            }
            onSetEarSpeed={ear.setEarSpeed}
            onToggleEarLoop={() => ear.setEarLoop((prev) => !prev)}
            onToggleEarPause={ear.toggleEarPause}
            onStartEarMode={ear.startEarMode}
            onStopEarMode={ear.stopEarMode}
          />

          <FlashcardReviewStage
            stageRef={stageRef}
            spellingInputRef={spelling.spellingInputRef}
            activeDeckMeta={activeDeckMeta}
            activeDeckCardCount={activeDeckCards.length}
            activeDeckDueCount={activeDeckDueCards.length}
            currentCard={queue.currentCard}
            studyMode={studyMode}
            isFlipped={isFlipped}
            accent={accent}
            speechSupported={ear.speechSupported}
            isSpeaking={ear.isSpeaking}
            showFormulaOnFront={showFormulaOnFront}
            isRequeuedCurrent={queue.isRequeuedCurrent}
            isPinnedOutsideQueue={queue.isPinnedOutsideQueue}
            validQueueLength={queue.validQueueIds.length}
            currentIndexDisplay={queue.currentIndexDisplay}
            currentSpellingInfo={spelling.currentSpellingInfo}
            spellingInput={spelling.spellingInput}
            spellingHintCount={spelling.spellingHintCount}
            spellingResult={spelling.spellingResult}
            predictedIntervals={queue.predictedIntervals}
            sessionDone={queue.sessionDone}
            restoredDone={queue.restoredDone}
            newlyCompleted={queue.newlyCompleted}
            sessionGoodCount={queue.sessionGoodCount}
            vocabReviewedToday={state.vocabReviewedToday}
            dailyVocabGoal={state.dailyVocabGoal}
            extraCount={queue.extraCount}
            nextSuggestedDeck={nextSuggestedDeck}
            nextSuggestedDeckDueCount={
              nextSuggestedDeck
                ? dueFlashcardsByDeck[nextSuggestedDeck.id].length
                : 0
            }
            onToggleShowFormulaOnFront={() =>
              setShowFormulaOnFront((prev) => !prev)
            }
            onSetShowFormulaOnFront={setShowFormulaOnFront}
            onSetAccent={setAccent}
            onSpeakText={ear.speakText}
            onReturnToQueue={() => {
              queue.setPinnedCardId(null);
              setIsFlipped(false);
            }}
            onStepQueue={queue.handleStepQueue}
            onSetFlipped={setIsFlipped}
            onRate={queue.handleRate}
            onSpellingInputChange={spelling.setSpellingInput}
            onSubmitSpelling={spelling.handleSubmitSpelling}
            onSpellingHint={spelling.handleSpellingHint}
            onRetrySpelling={spelling.handleRetrySpelling}
            onOpenCreateModal={() => setCreateModalOpen(true)}
            onLoadExtraPractice={queue.handleLoadExtraPractice}
            onBackToDashboard={() => setActiveRoute('dashboard')}
            onSelectDeck={setActiveDeck}
          />

          <FlashcardShortcutRibbon
            studyMode={studyMode}
            hasCurrentCard={Boolean(queue.currentCard)}
            isFlipped={isFlipped}
            lastRatedHint={queue.lastRatedHint}
            remainingDueAfterBatch={queue.remainingDueAfterBatch}
            activeDeckDescription={activeDeckMeta.description}
          />
        </section>

        <VocabBankTablePanel
          activeDeck={activeDeck}
          todayKey={todayKey}
          activeDeckCards={activeDeckCards}
          validQueueIds={queue.validQueueIds}
          extraCount={queue.extraCount}
          currentCardId={queue.currentCard?.id ?? null}
          studyMode={studyMode}
          isFlipped={isFlipped}
          spellingResult={spelling.spellingResult}
          onLoadExtraPractice={queue.handleLoadExtraPractice}
          onSelectCard={queue.handleSelectCard}
        />
      </div>

      <AddFlashcardModal
        open={createModalOpen}
        initialDeck={activeDeck}
        onClose={handleCloseCreateModal}
        onCreateCard={queue.handleCreateCard}
      />

      {importModalOpen && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在加载词表批量导入工具..." />
          }
        >
          <LazyVocabImportModal
            open
            initialDeck={activeDeck}
            onClose={() => setImportModalOpen(false)}
            onImported={queue.handleAfterVocabImport}
          />
        </Suspense>
      )}

      {arsenalModalOpen && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在加载官方超级军火库..." />
          }
        >
          <LazyArsenalManagerModal
            open
            initialHighlightPack={
              activeDeck === 'bio_term' ? 'nju_bio_500_cards' : 'eng1_vocab_1200'
            }
            onClose={() => setArsenalModalOpen(false)}
            onInstalled={(res) => {
              if (res.addedFlashcards > 0) {
                const targetDeck: FlashcardDeckKind =
                  res.packId === 'nju_bio_500_cards'
                    ? 'bio_term'
                    : 'english_vocab';
                queue.scheduleDeckSync(targetDeck, res.message);
              }
            }}
          />
        </Suspense>
      )}

      {clozeModalOpen && (
        <Suspense
          fallback={
            <ViewFallback
              variant="modal"
              label="正在加载沉浸挖空带背工作台..."
            />
          }
        >
          <LazyClozeRecitationModal
            open
            initialSource={
              activeDeck === 'bio_term'
                ? 'bio'
                : activeDeck === 'math_formula'
                  ? 'math'
                  : activeDeck === 'english_vocab'
                    ? 'english'
                    : 'politics'
            }
            onClose={() => setClozeModalOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
