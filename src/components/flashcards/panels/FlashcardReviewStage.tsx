import React, { useCallback, useMemo } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  BookOpenText,
  Brain,
  CaretLeft,
  CaretRight,
  CheckCircle,
  Eye,
  EyeSlash,
  Function as FunctionIcon,
  Lightbulb,
  Lightning,
  Plus,
  Repeat,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Star,
  Trophy,
  Warning,
} from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  FlashcardDeckKind,
  FlashcardItem,
  FSRSRating,
} from '../../../types';
import { MathText } from '../../common/MathText';
import {
  getFSRSStateMeta,
  parseMathPrompt,
  splitMathBack,
} from './flashcardHelpers';
import { SpellingDictationPanel } from './SpellingDictationPanel';
import type {
  DeckMeta,
  FlashcardStudyMode,
  SpeechAccent,
  SpellingCheckResult,
  SpellingTargetInfo,
} from './types';

export interface FlashcardReviewStageProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  spellingInputRef: React.RefObject<HTMLInputElement | null>;
  activeDeckMeta: DeckMeta;
  activeDeckCardCount: number;
  activeDeckDueCount: number;
  currentCard: FlashcardItem | null;
  studyMode: FlashcardStudyMode;
  isFlipped: boolean;
  accent: SpeechAccent;
  speechSupported: boolean;
  isSpeaking: boolean;
  showFormulaOnFront: boolean;
  isRequeuedCurrent: boolean;
  isPinnedOutsideQueue: boolean;
  validQueueLength: number;
  currentIndexDisplay: string | null;
  currentSpellingInfo: SpellingTargetInfo | null;
  spellingInput: string;
  spellingHintCount: number;
  spellingResult: SpellingCheckResult | null;
  predictedIntervals: Record<FSRSRating, string> | null;
  sessionDone: number;
  restoredDone: number;
  newlyCompleted: number;
  sessionGoodCount: number;
  vocabReviewedToday: number;
  dailyVocabGoal: number;
  extraCount: number;
  nextSuggestedDeck: DeckMeta | undefined;
  nextSuggestedDeckDueCount: number;
  onToggleShowFormulaOnFront: () => void;
  onSetShowFormulaOnFront: (show: boolean) => void;
  onSetAccent: (accent: SpeechAccent) => void;
  onSpeakText: (text: string, customAccent?: SpeechAccent | 'zh-CN') => void;
  onReturnToQueue: () => void;
  onStepQueue: (direction: 'prev' | 'next') => void;
  onSetFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  onRate: (rating: FSRSRating) => void;
  onSpellingInputChange: (value: string) => void;
  onSubmitSpelling: (e?: React.FormEvent, forceReveal?: boolean) => void;
  onSpellingHint: () => void;
  onRetrySpelling: () => void;
  onOpenCreateModal: () => void;
  onLoadExtraPractice: () => void;
  onBackToDashboard: () => void;
  onSelectDeck: (deck: FlashcardDeckKind) => void;
}

export const FlashcardReviewStage: React.FC<FlashcardReviewStageProps> = ({
  stageRef,
  spellingInputRef,
  activeDeckMeta,
  activeDeckCardCount,
  activeDeckDueCount,
  currentCard,
  studyMode,
  isFlipped,
  accent,
  speechSupported,
  isSpeaking,
  showFormulaOnFront,
  isRequeuedCurrent,
  isPinnedOutsideQueue,
  validQueueLength,
  currentIndexDisplay,
  currentSpellingInfo,
  spellingInput,
  spellingHintCount,
  spellingResult,
  predictedIntervals,
  sessionDone,
  restoredDone,
  newlyCompleted,
  sessionGoodCount,
  vocabReviewedToday,
  dailyVocabGoal,
  extraCount,
  nextSuggestedDeck,
  nextSuggestedDeckDueCount,
  onToggleShowFormulaOnFront,
  onSetShowFormulaOnFront,
  onSetAccent,
  onSpeakText,
  onReturnToQueue,
  onStepQueue,
  onSetFlipped,
  onRate,
  onSpellingInputChange,
  onSubmitSpelling,
  onSpellingHint,
  onRetrySpelling,
  onOpenCreateModal,
  onLoadExtraPractice,
  onBackToDashboard,
  onSelectDeck,
}) => {
  const parsedMathFront = useMemo(
    () =>
      currentCard?.deck === 'math_formula'
        ? parseMathPrompt(currentCard.front)
        : null,
    [currentCard]
  );

  const parsedMathBack = useMemo(
    () =>
      currentCard?.deck === 'math_formula'
        ? splitMathBack(currentCard.back)
        : null,
    [currentCard]
  );

  const shouldRenderSeparateMnemonic = useMemo(() => {
    if (!currentCard?.mnemonic) return false;
    if (currentCard.deck === 'math_formula') {
      const normalizedMnemonic = currentCard.mnemonic.trim();
      if (!normalizedMnemonic) return false;
      if (currentCard.back.includes(normalizedMnemonic)) return false;
    }
    return true;
  }, [currentCard]);

  const handleCardSurfaceClick = useCallback(() => {
    if (!currentCard) return;
    const sel =
      typeof window !== 'undefined' ? window.getSelection()?.toString() : '';
    if (sel && sel.length > 0) return;
    onSetFlipped((prev) => !prev);
  }, [currentCard, onSetFlipped]);
  if (currentCard) {
    const stateMeta = getFSRSStateMeta(currentCard.fsrs.state, currentCard.deck);
    const DeckIcon = activeDeckMeta.icon;

    return (
      <div
        id="lesson-flashcard"
        ref={stageRef}
        tabIndex={-1}
        className="qh-card flex scroll-mt-3 flex-col overflow-hidden"
      >
        {/* Crisp Card Stage Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Deck Pill */}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--qh-accent-ink)]">
              <DeckIcon size={13} weight="duotone" />
              {activeDeckMeta.label}
            </span>

            {/* FSRS Card State Badge */}
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${stateMeta.className}`}
            >
              {stateMeta.label}
            </span>

            {/* Frequency Stars */}
            {typeof currentCard.frequency === 'number' && (
              <span
                title={`考研考频 ${currentCard.frequency} / 5`}
                className="inline-flex items-center gap-0.5 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5"
              >
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    size={11}
                    weight={star <= (currentCard.frequency ?? 0) ? 'fill' : 'regular'}
                    className={
                      star <= (currentCard.frequency ?? 0)
                        ? 'text-[var(--qh-warn)]'
                        : 'text-[var(--qh-border-strong)]'
                    }
                  />
                ))}
              </span>
            )}

            {isRequeuedCurrent && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-danger)]">
                <Repeat size={11} weight="bold" />
                本轮复现
              </span>
            )}
          </div>

          {/* Right controls: Index + Speech (English) / Formula Preview (Math) */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Math Formula Front Mode Toggle */}
            {currentCard.deck === 'math_formula' && currentCard.latex && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleShowFormulaOnFront();
                }}
                className={`inline-flex items-center gap-1 rounded-[8px] border px-2.5 py-1 text-[11px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                  showFormulaOnFront
                    ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                {showFormulaOnFront ? <Eye size={13} /> : <EyeSlash size={13} />}
                {showFormulaOnFront ? '看式辨析' : '默写模式'}
              </button>
            )}

            {/* Web Speech API Pronunciation Controls (English Vocab) */}
            {currentCard.deck === 'english_vocab' && (
              <div
                className="inline-flex items-center gap-1 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-0.5"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => onSetAccent('en-GB')}
                  className={`rounded-[6px] px-2 py-0.5 text-[11px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                    accent === 'en-GB'
                      ? 'bg-[var(--qh-accent)] text-white'
                      : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  英式
                </button>
                <button
                  type="button"
                  onClick={() => onSetAccent('en-US')}
                  className={`rounded-[6px] px-2 py-0.5 text-[11px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                    accent === 'en-US'
                      ? 'bg-[var(--qh-accent)] text-white'
                      : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  美式
                </button>
                <button
                  type="button"
                  onClick={() => onSpeakText(currentCard.front)}
                  disabled={!speechSupported}
                  title={
                    speechSupported
                      ? `朗读发音 (${accent}) · 快捷键 R`
                      : '当前浏览器不支持 Web Speech API'
                  }
                  className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 py-0.5 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50 ${
                    !speechSupported
                      ? 'cursor-not-allowed text-[var(--qh-ink-muted)] opacity-50'
                      : isSpeaking
                        ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : 'text-[var(--qh-accent-ink)] hover:bg-[var(--qh-accent-tint)]'
                  }`}
                >
                  {speechSupported ? (
                    <SpeakerHigh
                      size={13}
                      weight={isSpeaking ? 'fill' : 'bold'}
                      className={isSpeaking ? 'animate-pulse' : ''}
                    />
                  ) : (
                    <SpeakerSlash size={13} />
                  )}
                  朗读
                </button>
              </div>
            )}

            {/* Card Progress Index Pill */}
            <div className="inline-flex items-center gap-1">
              {isPinnedOutsideQueue ? (
                <button
                  type="button"
                  onClick={onReturnToQueue}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)] hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                >
                  <ArrowCounterClockwise size={11} weight="bold" />
                  返回队列
                </button>
              ) : (
                <div className="inline-flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onStepQueue('prev')}
                    disabled={validQueueLength <= 1}
                    aria-label="上一张卡片"
                    className="rounded-[6px] p-1 text-[var(--qh-ink-muted)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)] disabled:opacity-35 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                  >
                    <CaretLeft size={13} weight="bold" />
                  </button>
                  <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--qh-ink-secondary)]">
                    {currentIndexDisplay}
                  </span>
                  <button
                    type="button"
                    onClick={() => onStepQueue('next')}
                    disabled={validQueueLength <= 1}
                    aria-label="跳过到下一张卡片"
                    className="rounded-[6px] p-1 text-[var(--qh-ink-muted)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)] disabled:opacity-35 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                  >
                    <CaretRight size={13} weight="bold" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Stage Body & Footer: 拼写默写模式 vs 翻卡复习模式 */}
        {studyMode === 'spelling' && currentSpellingInfo ? (
          <SpellingDictationPanel
            currentCard={currentCard}
            currentSpellingInfo={currentSpellingInfo}
            parsedMathBack={parsedMathBack}
            speechSupported={speechSupported}
            isSpeaking={isSpeaking}
            accent={accent}
            spellingInput={spellingInput}
            spellingHintCount={spellingHintCount}
            spellingResult={spellingResult}
            spellingInputRef={spellingInputRef}
            predictedIntervals={predictedIntervals}
            onSpellingInputChange={onSpellingInputChange}
            onSpeakText={onSpeakText}
            onSubmitSpelling={onSubmitSpelling}
            onSpellingHint={onSpellingHint}
            onRetrySpelling={onRetrySpelling}
            onRate={onRate}
          />
        ) : (
          <>
            {/* Flip Stage Body */}
            <div
              className="relative flex min-h-[395px] cursor-pointer flex-col justify-between px-6 py-7 sm:px-9 sm:py-8"
              style={{ perspective: '1200px' }}
              onClick={handleCardSurfaceClick}
            >
              <AnimatePresence mode="wait" initial={false}>
                {!isFlipped ? (
                  /* ================= FRONT FACE ================= */
                  <motion.div
                    key={`${currentCard.id}-front`}
                    initial={{ opacity: 0, rotateY: -12, scale: 0.985 }}
                    animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                    exit={{ opacity: 0, rotateY: 12, scale: 0.985 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-1 flex-col items-center justify-center py-4 text-center"
                  >
                    {currentCard.deck === 'english_vocab' && (
                      <>
                        <div className="select-text text-[40px] font-bold leading-tight tracking-tight text-[var(--qh-ink)] sm:text-[48px]">
                          <MathText text={currentCard.front} />
                        </div>

                        <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5">
                          {currentCard.pos && (
                            <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                              {currentCard.pos}
                            </span>
                          )}
                          {currentCard.phonetic && (
                            <span className="font-mono-num select-text text-[15px] text-[var(--qh-ink-secondary)]">
                              {currentCard.phonetic}
                            </span>
                          )}
                          {speechSupported && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSpeakText(currentCard.front);
                              }}
                              aria-label="点击朗读单词发音"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-accent-ink)] transition hover:border-[var(--qh-accent)] hover:bg-[var(--qh-accent-tint)]"
                            >
                              <SpeakerHigh
                                size={14}
                                weight={isSpeaking ? 'fill' : 'bold'}
                              />
                            </button>
                          )}
                        </div>

                        {currentCard.secondaryMeaning && (
                          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3 py-1 text-[11.5px] font-semibold text-[var(--qh-warn)]">
                            <Lightbulb size={13} weight="fill" />
                            含考研真题熟词僻义 · 请重点回忆
                          </span>
                        )}
                      </>
                    )}

                    {currentCard.deck === 'math_formula' && parsedMathFront && (
                      <div className="w-full max-w-[600px] space-y-4">
                        {parsedMathFront.chapter && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-1 text-xs font-semibold text-[var(--qh-ink-secondary)]">
                            <FunctionIcon
                              size={13}
                              weight="duotone"
                              className="text-[var(--qh-accent)]"
                            />
                            {parsedMathFront.chapter}
                          </span>
                        )}

                        <h2 className="select-text text-[24px] font-bold leading-snug text-[var(--qh-ink)] sm:text-[28px]">
                          <MathText text={parsedMathFront.title} />
                        </h2>

                        {showFormulaOnFront && currentCard.latex ? (
                          <div
                            className="w-full text-left"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface-elevated)] px-4 py-3 text-[15px] text-[var(--qh-ink)]">
                              <MathText text={`$$${currentCard.latex}$$`} />
                            </div>
                            <p className="mt-2 text-center text-xs text-[var(--qh-ink-muted)]">
                              请口述该公式的适用前提、解题套路与考场易错点
                            </p>
                          </div>
                        ) : (
                          <div className="mx-auto max-w-[440px] rounded-[12px] border border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-surface-elevated)] px-5 py-4">
                            <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                              请在草稿纸上完整默写公式推导形式，并尝试口述适用条件与易错陷阱。
                            </p>
                            {currentCard.latex && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSetShowFormulaOnFront(true);
                                }}
                                className="mt-2.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--qh-accent-ink)] hover:underline"
                              >
                                <Eye size={13} />
                                切换为「看式辨析」显示公式
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {(currentCard.deck === 'bio_term' ||
                      currentCard.deck === 'custom') && (
                      <div className="w-full max-w-[580px] space-y-3.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-0.5 text-xs font-medium text-[var(--qh-ink-secondary)]">
                          {currentCard.pos ||
                            (currentCard.deck === 'bio_term'
                              ? '南大生物学 · 名词解释'
                              : '自定义闪卡')}
                        </span>

                        <h2 className="select-text text-[28px] font-bold leading-snug text-[var(--qh-ink)] sm:text-[34px]">
                          <MathText text={currentCard.front} />
                        </h2>

                        {currentCard.phonetic && (
                          <p className="font-mono-num text-sm text-[var(--qh-ink-secondary)]">
                            {currentCard.phonetic}
                          </p>
                        )}

                        {currentCard.deck === 'custom' &&
                          currentCard.latex &&
                          showFormulaOnFront && (
                            <div
                              className="pt-1 text-left"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MathText text={`$$${currentCard.latex}$$`} />
                            </div>
                          )}
                      </div>
                    )}

                    {/* Tags row on Front */}
                    {currentCard.tags.length > 0 && (
                      <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
                        {currentCard.tags.slice(0, 4).map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] text-[var(--qh-ink-muted)]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Bottom Flip Hint */}
                    <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 py-1.5 text-xs text-[var(--qh-ink-secondary)]">
                      <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                        Space
                      </kbd>
                      <span>按 Space 键或点击卡片翻面查看解析</span>
                    </div>
                  </motion.div>
                ) : (
                  /* ================= BACK FACE ================= */
                  <motion.div
                    key={`${currentCard.id}-back`}
                    initial={{ opacity: 0, rotateY: 12, scale: 0.985 }}
                    animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                    exit={{ opacity: 0, rotateY: -12, scale: 0.985 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-1 flex-col gap-4 text-left"
                  >
                    {/* Mini Front Reference Header */}
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--qh-border)] pb-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <h2 className="select-text text-[22px] font-bold leading-snug text-[var(--qh-ink)]">
                            <MathText
                              text={
                                parsedMathFront
                                  ? parsedMathFront.title
                                  : currentCard.front
                              }
                            />
                          </h2>
                          {currentCard.pos && (
                            <span className="rounded-full bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                              {currentCard.pos}
                            </span>
                          )}
                          {currentCard.phonetic && (
                            <span className="font-mono-num text-xs text-[var(--qh-ink-secondary)]">
                              {currentCard.phonetic}
                            </span>
                          )}
                        </div>
                        {parsedMathFront?.chapter && (
                          <p className="mt-0.5 text-[11.5px] text-[var(--qh-ink-muted)]">
                            {parsedMathFront.chapter}
                          </p>
                        )}
                      </div>

                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {currentCard.deck === 'english_vocab' && speechSupported && (
                          <button
                            type="button"
                            onClick={() => onSpeakText(currentCard.front)}
                            className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent-border)]"
                          >
                            <SpeakerHigh size={13} weight="bold" />
                            再听一遍
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSetFlipped(false)}
                          className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]"
                        >
                          <ArrowCounterClockwise size={12} />
                          翻回正面
                        </button>
                      </div>
                    </div>

                    {/* KaTeX Equation Display (whenever card.latex is present) */}
                    {currentCard.latex && (
                      <div
                        className="rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface-elevated)] px-4 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--qh-accent-ink)]">
                          <FunctionIcon size={13} weight="bold" />
                          核心公式表达式
                        </div>
                        <div className="select-text text-[15px] text-[var(--qh-ink)]">
                          <MathText text={`$$${currentCard.latex}$$`} />
                        </div>
                      </div>
                    )}

                    {/* Core Meaning / Explanation */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--qh-ink-muted)]">
                        {currentCard.deck === 'math_formula'
                          ? '解题用法与适用条件'
                          : '核心释义'}
                      </div>
                      <div className="select-text whitespace-pre-line text-[15.5px] font-medium leading-relaxed text-[var(--qh-ink)]">
                        <MathText
                          text={
                            parsedMathBack ? parsedMathBack.core : currentCard.back
                          }
                        />
                      </div>
                    </div>

                    {/* Prominent Amber Callout: 真题熟词僻义 (whenever secondaryMeaning is present) */}
                    {currentCard.secondaryMeaning && (
                      <div className="relative overflow-hidden rounded-[12px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-4 py-3.5">
                        <span
                          className="absolute inset-y-0 left-0 w-1 bg-[var(--qh-warn)]"
                          aria-hidden="true"
                        />
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--qh-warn)]">
                          <Lightbulb size={15} weight="fill" />
                          <span>
                            {currentCard.deck === 'bio_term'
                              ? '真题熟词僻义 · 南大高频考点延展'
                              : '真题熟词僻义'}
                          </span>
                        </div>
                        <div className="mt-1.5 select-text text-[13.5px] font-medium leading-relaxed text-[var(--qh-ink)]">
                          <MathText text={currentCard.secondaryMeaning} />
                        </div>
                      </div>
                    )}

                    {/* Math Pitfall Amber Callout (if present in math_formula back) */}
                    {parsedMathBack?.pitfall && (
                      <div className="relative overflow-hidden rounded-[12px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-4 py-3.5">
                        <span
                          className="absolute inset-y-0 left-0 w-1 bg-[var(--qh-warn)]"
                          aria-hidden="true"
                        />
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--qh-warn)]">
                          <Warning size={15} weight="fill" />
                          <span>易错警示 · 考场避坑</span>
                        </div>
                        <div className="mt-1.5 select-text text-[13.5px] leading-relaxed text-[var(--qh-ink)]">
                          <MathText text={parsedMathBack.pitfall} />
                        </div>
                      </div>
                    )}

                    {/* Root / Affix / Mnemonic Block */}
                    {shouldRenderSeparateMnemonic && currentCard.mnemonic && (
                      <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-4 py-3">
                        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--qh-accent-ink)]">
                          <Brain size={14} weight="duotone" />
                          <span>
                            {currentCard.deck === 'english_vocab'
                              ? '词根词缀 · 记忆锚点'
                              : '记忆口诀 · 原理锚点'}
                          </span>
                        </div>
                        <div className="mt-1 select-text text-[13px] leading-relaxed text-[var(--qh-ink-secondary)]">
                          <MathText text={currentCard.mnemonic} />
                        </div>
                      </div>
                    )}

                    {/* Academic Example + Chinese Translation */}
                    {currentCard.example && (
                      <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 py-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--qh-ink-muted)]">
                            <BookOpenText
                              size={13}
                              weight="duotone"
                              className="text-[var(--qh-accent)]"
                            />
                            学术真题风格例句
                          </span>
                          {speechSupported && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSpeakText(currentCard.example ?? '');
                              }}
                              className="inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent-tint)]"
                            >
                              <SpeakerHigh size={12} weight="bold" />
                              朗读例句
                            </button>
                          )}
                        </div>
                        <p className="mt-1.5 select-text border-l-2 border-[var(--qh-accent)] pl-3 text-[13.5px] leading-relaxed text-[var(--qh-ink)]">
                          <MathText text={currentCard.example} />
                        </p>
                        {currentCard.exampleZh && (
                          <p className="mt-1.5 select-text pl-3.5 text-[12.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                            <MathText text={currentCard.exampleZh} />
                          </p>
                        )}
                      </div>
                    )}

                    {/* Tags + FSRS telemetry footer */}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[var(--qh-ink-muted)]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {currentCard.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                      <span className="font-mono-num">
                        已复习 {currentCard.fsrs.reps} 次 · 记忆稳定度{' '}
                        {currentCard.fsrs.stability} 天
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Card Action Footer: Flip CTA OR 4-Grade FSRS Rating Bar */}
            <div className="border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-5 py-4">
              {!isFlipped ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-[var(--qh-ink-secondary)]">
                    先在脑中检索答案，再翻面进行 FSRS 诚实评分。
                  </p>
                  <button
                    type="button"
                    onClick={() => onSetFlipped(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-[var(--qh-accent)] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                  >
                    翻面查看解析
                    <kbd className="font-mono-num rounded-[5px] bg-white/20 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                      Space
                    </kbd>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-secondary)]">
                    <span className="font-medium">
                      根据回忆流畅度选择 FSRS 评分（自动调度下次复习间隔）：
                    </span>
                    <span className="font-mono-num hidden text-[var(--qh-ink-muted)] sm:inline">
                      快捷键 1-4 或 A / S / D / F
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {/* [1 / A] Again */}
                    <button
                      type="button"
                      onClick={() => onRate(1)}
                      className="group flex flex-col items-start gap-1 rounded-[11px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-3.5 py-2.5 text-left transition hover:border-[var(--qh-danger)] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="text-[13px] font-bold text-[var(--qh-danger)]">
                          忘记重来
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-danger-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-danger)]">
                            1
                          </kbd>
                          <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-danger-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-danger)] opacity-85">
                            A
                          </kbd>
                        </span>
                      </div>
                      <span className="font-mono-num text-[11px] text-[var(--qh-danger)] opacity-90">
                        {predictedIntervals?.[1] ?? '12 小时'} · 本轮复测
                      </span>
                    </button>

                    {/* [2 / S] Hard */}
                    <button
                      type="button"
                      onClick={() => onRate(2)}
                      className="group flex flex-col items-start gap-1 rounded-[11px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3.5 py-2.5 text-left transition hover:border-[var(--qh-warn)] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="text-[13px] font-bold text-[var(--qh-warn)]">
                          模糊困难
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-warn)]">
                            2
                          </kbd>
                          <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-warn)] opacity-85">
                            S
                          </kbd>
                        </span>
                      </div>
                      <span className="font-mono-num text-[11px] text-[var(--qh-warn)] opacity-90">
                        下次：{predictedIntervals?.[2] ?? '1 天'}
                      </span>
                    </button>

                    {/* [3 / D] Good */}
                    <button
                      type="button"
                      onClick={() => onRate(3)}
                      className="group flex flex-col items-start gap-1 rounded-[11px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2.5 text-left transition hover:border-[var(--qh-accent)] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="text-[13px] font-bold text-[var(--qh-accent-ink)]">
                          记得良好
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-accent-ink)]">
                            3
                          </kbd>
                          <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-accent-ink)] opacity-85">
                            D
                          </kbd>
                        </span>
                      </div>
                      <span className="font-mono-num text-[11px] text-[var(--qh-accent-ink)] opacity-90">
                        下次：{predictedIntervals?.[3] ?? '3 天'}
                      </span>
                    </button>

                    {/* [4 / F] Easy */}
                    <button
                      type="button"
                      onClick={() => onRate(4)}
                      className="group flex flex-col items-start gap-1 rounded-[11px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-left transition hover:border-[var(--qh-accent)] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B7F5C]/50"
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="text-[13px] font-bold text-[var(--qh-ink)]">
                          秒答简单
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-ink)]">
                            4
                          </kbd>
                          <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--qh-ink-secondary)]">
                            F
                          </kbd>
                        </span>
                      </div>
                      <span className="font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                        下次：{predictedIntervals?.[4] ?? '6 天'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  if (activeDeckCardCount === 0) {
    /* ================= EMPTY CUSTOM DECK STATE ================= */
    return (
      <div className="qh-card flex min-h-[340px] sm:min-h-[465px] flex-col items-center justify-center p-6 sm:p-10 text-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
          <Sparkle size={28} weight="duotone" />
        </span>
        <h2 className="mt-4 text-lg font-bold text-[var(--qh-ink)]">
          「{activeDeckMeta.label}」暂无闪卡
        </h2>
        <p className="mt-2 max-w-[420px] text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
          把刷题遇到的高频熟词僻义、容易遗忘的数二中值定理变形或南大生物名词录入专属卡组，系统将自动纳入 FSRS 间隔复习计划。
        </p>
        <button
          type="button"
          onClick={onOpenCreateModal}
          className="mt-6 inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)]"
        >
          <Plus size={15} weight="bold" />
          新建第一张自定义闪卡
        </button>
      </div>
    );
  }

  /* ================= DECK ROUND COMPLETION CELEBRATION ================= */
  return (
    <div
      id="lesson-flashcard"
      tabIndex={-1}
      className="qh-card flex min-h-[340px] scroll-mt-3 sm:min-h-[465px] flex-col items-center justify-center p-6 text-center sm:p-10"
    >
      <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
        <Trophy size={34} weight="duotone" />
      </span>

      <span className="mt-4 inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-0.5 text-[11.5px] font-semibold text-[var(--qh-accent-ink)]">
        <CheckCircle size={13} weight="fill" />
        {activeDeckMeta.label}
      </span>

      <h2 className="mt-3 text-[22px] font-bold tracking-tight text-[var(--qh-ink)]">
        {sessionDone
          ? `本轮完成 ${sessionDone} 张`
          : `「${activeDeckMeta.label}」暂时不用复习`}
      </h2>
      <p className="mt-1.5 max-w-[460px] text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
        {activeDeckDueCount > 0
          ? `这个卡组还有 ${activeDeckDueCount} 张待学。可以先回今日督学，也可以继续下一轮。`
          : '下次到期的卡片会优先出现。现在可以回今日督学，或再巩固一轮。'}
      </p>

      {/* Session Summary Metrics */}
      <div className="mt-6 grid w-full max-w-[460px] grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3 py-3">
          <div className="font-mono-num text-xl font-bold text-[var(--qh-ink)]">
            {sessionDone}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--qh-ink-muted)]">
            本轮完成张数
          </div>
        </div>
        <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3 py-3">
          <div className="font-mono-num text-xl font-bold text-[var(--qh-accent-ink)]">
            {newlyCompleted > 0
              ? `${Math.round((sessionGoodCount / newlyCompleted) * 100)}%`
              : '—'}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--qh-ink-muted)]">
            {restoredDone ? '续练良好 / 秒答率' : '良好 / 秒答率'}
          </div>
        </div>
        <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3 py-3">
          <div className="font-mono-num text-xl font-bold text-[var(--qh-ink)]">
            {vocabReviewedToday}/{dailyVocabGoal}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--qh-ink-muted)]">
            今日目标累计
          </div>
        </div>
      </div>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onLoadExtraPractice}
          className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--qh-accent)] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)]"
        >
          <Lightning size={15} weight="fill" />
          {activeDeckDueCount ? '继续学习' : '巩固复习'} {extraCount} 张
        </button>
        <button
          type="button"
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-4 py-2.5 text-xs font-semibold text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent)]"
        >
          返回今日督学
          <ArrowRight size={13} weight="bold" />
        </button>

        {nextSuggestedDeck && (
          <button
            type="button"
            onClick={() => onSelectDeck(nextSuggestedDeck.id)}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)]"
          >
            切换至 {nextSuggestedDeck.label} ({nextSuggestedDeckDueCount})
            <ArrowRight size={13} weight="bold" />
          </button>
        )}
      </div>
    </div>
  );
};
