import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  ArrowsClockwise,
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  ClockCountdown,
  Lightning,
  Sparkle,
  Trophy,
  WarningCircle,
  X,
  XCircle,
} from '@phosphor-icons/react';
import {
  MISTAKE_FSRS_RATINGS,
  MISTAKE_VARIANT_CLEAR_THRESHOLD,
  formatMistakeNextReviewBadge,
  generateMistakeVariants,
  gradeMistakeVariantAnswer,
  type MistakeVariantBundle,
  type MistakeVariantGradeResult,
  type MistakeVariantQuestion,
} from '../../services/mistakeVariantEngine';
import { useStudyStore } from '../../store/useStudyStore';
import type { FSRSRating, MistakeItem } from '../../types';
import { MathText } from '../common/MathText';
import { formatAnswerDisplay } from './panels/examShared';
import { renderExamAttributionPill } from './panels/ExamSharedBlocks';

export interface MistakeVariantModalProps {
  open: boolean;
  mistake: MistakeItem | null;
  onClose: () => void;
}

interface VariantAttemptState {
  answer: string | string[];
  grade: MistakeVariantGradeResult | null;
}

export function MistakeVariantModal({
  open,
  mistake,
  onClose,
}: MistakeVariantModalProps) {
  const {
    state,
    reviewMistakeFsrs,
    recordMistakeVariantPass,
  } = useStudyStore();

  const [bundle, setBundle] = useState<MistakeVariantBundle | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [roundOffset, setRoundOffset] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showOriginalDetail, setShowOriginalDetail] = useState(true);
  const [attempts, setAttempts] = useState<Record<string, VariantAttemptState>>(
    {}
  );
  const [hasClaimedPass, setHasClaimedPass] = useState(false);
  const [scheduledLabel, setScheduledLabel] = useState<string | null>(null);

  // Live mistake object from store (reflects updated fsrsStage / variantPassedCount / resolved)
  const liveMistake = useMemo(() => {
    if (!mistake) return null;
    return state.mistakes.find((m) => m.id === mistake.id) ?? mistake;
  }, [mistake, state.mistakes]);

  const sourceQuestion = useMemo(() => {
    if (!liveMistake) return undefined;
    return state.questions.find((q) => q.id === liveMistake.questionId);
  }, [liveMistake, state.questions]);

  const course = useMemo(() => {
    if (!liveMistake) return undefined;
    return state.courses.find((c) => c.id === liveMistake.courseId);
  }, [liveMistake, state.courses]);

  const node = useMemo(() => {
    if (!liveMistake) return undefined;
    return state.nodes.find((n) => n.id === liveMistake.nodeId);
  }, [liveMistake, state.nodes]);

  const fsrsBadge = useMemo(() => {
    if (!liveMistake) return null;
    return formatMistakeNextReviewBadge(liveMistake);
  }, [liveMistake]);

  // Reset per-mistake round when switching mistakes or reopening
  useEffect(() => {
    if (!open || !mistake) return;
    setRoundOffset(0);
    setActiveIndex(0);
    setAttempts({});
    setHasClaimedPass(false);
    setScheduledLabel(null);
    setShowOriginalDetail(true);
  }, [open, mistake?.id]);

  // Generate 3 isomorphic variants whenever modal opens or roundOffset changes
  useEffect(() => {
    if (!open || !mistake) return;
    let cancelled = false;

    setIsLoading(true);
    setLoadError(null);

    void generateMistakeVariants(
      mistake,
      sourceQuestion,
      state.questions,
      state.aiConfig,
      { nodes: state.nodes, roundOffset }
    )
      .then((res) => {
        if (cancelled) return;
        setBundle(res);
        setActiveIndex(0);
        setAttempts({});
        setIsLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : '变式题生成失败，请重试'
        );
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // Depend on stable mistake id & roundOffset rather than live store array mutations
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mistake?.id, roundOffset]);

  // ESC closes modal cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const variants = bundle?.variants ?? [];
  const activeVariant: MistakeVariantQuestion | null =
    variants[activeIndex] ?? variants[0] ?? null;

  const activeAttempt: VariantAttemptState = activeVariant
    ? attempts[activeVariant.id] ?? {
        answer: activeVariant.type === 'multi' ? [] : '',
        grade: null,
      }
    : { answer: '', grade: null };

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    for (const v of variants) {
      const att = attempts[v.id];
      if (att?.grade) {
        answered += 1;
        if (att.grade.isCorrect) correct += 1;
      }
    }
    return { answered, correct, total: variants.length || 3 };
  }, [variants, attempts]);

  const canClaimVariantPass = stats.correct >= MISTAKE_VARIANT_CLEAR_THRESHOLD;

  const handleSelectSingle = useCallback(
    (variant: MistakeVariantQuestion, letter: string) => {
      const grade = gradeMistakeVariantAnswer(variant, letter);
      setAttempts((prev) => ({
        ...prev,
        [variant.id]: { answer: letter, grade },
      }));
    },
    []
  );

  const handleToggleMulti = useCallback(
    (variant: MistakeVariantQuestion, letter: string) => {
      setAttempts((prev) => {
        const cur = prev[variant.id];
        if (cur?.grade) return prev;
        const arr = Array.isArray(cur?.answer) ? cur.answer : [];
        const next = arr.includes(letter)
          ? arr.filter((x) => x !== letter)
          : [...arr, letter].sort();
        return {
          ...prev,
          [variant.id]: { answer: next, grade: null },
        };
      });
    },
    []
  );

  const handleShortAnswerChange = useCallback(
    (variant: MistakeVariantQuestion, value: string) => {
      setAttempts((prev) => ({
        ...prev,
        [variant.id]: { answer: value, grade: null },
      }));
    },
    []
  );

  const handleSubmitActiveVariant = useCallback(() => {
    if (!activeVariant) return;
    const cur = attempts[activeVariant.id];
    const ans = cur?.answer ?? (activeVariant.type === 'multi' ? [] : '');
    const grade = gradeMistakeVariantAnswer(activeVariant, ans);
    setAttempts((prev) => ({
      ...prev,
      [activeVariant.id]: { answer: ans, grade },
    }));
  }, [activeVariant, attempts]);

  const handleRetryActiveVariant = useCallback(() => {
    if (!activeVariant) return;
    setAttempts((prev) => ({
      ...prev,
      [activeVariant.id]: {
        answer: activeVariant.type === 'multi' ? [] : '',
        grade: null,
      },
    }));
  }, [activeVariant]);

  const handleClaimVariantPass = useCallback(() => {
    if (!liveMistake || !canClaimVariantPass || hasClaimedPass) return;
    recordMistakeVariantPass(liveMistake.id, stats.correct);
    setHasClaimedPass(true);
  }, [
    canClaimVariantPass,
    hasClaimedPass,
    liveMistake,
    recordMistakeVariantPass,
    stats.correct,
  ]);

  const handleRateFsrs = useCallback(
    (rating: FSRSRating) => {
      if (!liveMistake) return;
      reviewMistakeFsrs(liveMistake.id, rating);
      const meta = MISTAKE_FSRS_RATINGS.find((r) => r.rating === rating);
      setScheduledLabel(
        meta ? `已排期：${meta.label}（${meta.intervalLabel}复刷）` : '已更新复刷计划'
      );
    },
    [liveMistake, reviewMistakeFsrs]
  );

  const handleInputKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
      if (event.key !== 'Escape') {
        event.stopPropagation();
      }
    },
    []
  );

  if (!open || !liveMistake) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2.5 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mistake-variant-modal-title"
      data-testid="mistake-variant-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex w-full max-w-4xl max-h-[92vh] sm:max-h-[90vh] flex-col overflow-hidden rounded-[16px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-2xl">
        {/* Header (shrink-0) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-[var(--qh-accent-tint)] text-[var(--qh-accent)]">
                <Sparkle size={16} weight="duotone" />
              </span>
              <h2
                id="mistake-variant-modal-title"
                className="truncate text-sm font-bold text-[var(--qh-ink)] sm:text-base"
              >
                一题三变 · 举一反三变式通关
              </h2>
              {course && (
                <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                  {course.shortName}
                </span>
              )}
              {bundle && renderExamAttributionPill(bundle.attribution)}
            </div>
            {node && (
              <p className="truncate text-[11.5px] text-[var(--qh-ink-secondary)]">
                考点：{node.chapter} · <MathText text={node.title} />
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                setRoundOffset((prev) => prev + 1);
                setHasClaimedPass(false);
              }}
              className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)] disabled:opacity-50"
            >
              <ArrowsClockwise size={14} weight="bold" />
              <span>换一组变式</span>
            </button>
            <button
              type="button"
              aria-label="关闭变式通关弹窗"
              onClick={onClose}
              className="qh-focus-ring inline-flex h-8 w-8 items-center justify-center rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-border-strong)] hover:text-[var(--qh-ink)]"
            >
              <X size={16} weight="bold" />
            </button>
          </div>
        </div>

        {/* Scrollable Body (flex-1 min-h-0 overflow-y-auto) */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-5 space-y-4">
          {/* Original Mistake & Diagnosis Card (Collapsible) */}
          <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-danger)]">
                  原错题 · {liveMistake.errorTag}
                </span>
                <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] text-[var(--qh-ink-secondary)]">
                  错 {liveMistake.wrongCount} 次
                </span>
                {fsrsBadge && (
                  <span
                    className={`font-mono-num rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      fsrsBadge.isDue
                        ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                        : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                    }`}
                  >
                    {fsrsBadge.label}
                  </span>
                )}
                {(liveMistake.variantPassedCount ?? 0) > 0 && (
                  <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                    历史变式通关 {liveMistake.variantPassedCount} 题
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowOriginalDetail((prev) => !prev)}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] px-2 py-1 text-[11.5px] font-medium text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface)] hover:text-[var(--qh-ink)]"
              >
                <span>{showOriginalDetail ? '收起原题诊断' : '展开原题诊断'}</span>
                {showOriginalDetail ? (
                  <CaretUp size={13} weight="bold" />
                ) : (
                  <CaretDown size={13} weight="bold" />
                )}
              </button>
            </div>

            {showOriginalDetail && (
              <div className="mt-3 space-y-2.5 border-t border-[var(--qh-border)] pt-3">
                {sourceQuestion && (
                  <div className="text-[13px] font-medium leading-relaxed text-[var(--qh-ink)]">
                    <MathText text={sourceQuestion.prompt} />
                  </div>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-[9px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-3 py-2 text-xs">
                    <span className="font-semibold text-[var(--qh-danger)]">
                      上次错解：
                    </span>
                    <span className="ml-1 text-[var(--qh-ink)]">
                      <MathText text={formatAnswerDisplay(liveMistake.wrongAnswer)} />
                    </span>
                  </div>
                  {sourceQuestion && (
                    <div className="rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-2 text-xs">
                      <span className="font-semibold text-[var(--qh-accent-ink)]">
                        原题正解：
                      </span>
                      <span className="ml-1 text-[var(--qh-ink)]">
                        <MathText
                          text={formatAnswerDisplay(sourceQuestion.correctAnswer)}
                        />
                      </span>
                    </div>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                  <span className="font-semibold text-[var(--qh-ink)]">
                    错因诊断：
                  </span>
                  <MathText text={liveMistake.aiDiagnosis} />
                </p>
              </div>
            )}
          </div>

          {/* Strategy Note */}
          {bundle?.strategyNote && (
            <div className="flex items-start gap-2 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-3 py-2 text-xs text-[var(--qh-ink-secondary)]">
              <Lightning
                size={14}
                weight="fill"
                className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
              />
              <span className="leading-relaxed">{bundle.strategyNote}</span>
            </div>
          )}

          {/* 3-Variant Stepper Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div
              role="tablist"
              aria-label="三道同考点变式题切换"
              className="flex flex-wrap items-center gap-2"
            >
              {variants.map((variant, idx) => {
                const att = attempts[variant.id];
                const active = idx === activeIndex;
                const status = !att?.grade
                  ? 'pending'
                  : att.grade.isCorrect
                    ? 'correct'
                    : 'wrong';
                return (
                  <button
                    key={variant.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`variant-tab-${idx + 1}`}
                    onClick={() => setActiveIndex(idx)}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs'
                        : status === 'correct'
                          ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                          : status === 'wrong'
                            ? 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                            : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                    }`}
                  >
                    {status === 'correct' ? (
                      <CheckCircle size={14} weight="fill" />
                    ) : status === 'wrong' ? (
                      <XCircle size={14} weight="fill" />
                    ) : (
                      <span className="font-mono-num inline-flex h-4 w-4 items-center justify-center rounded-full border border-current text-[10px]">
                        {idx + 1}
                      </span>
                    )}
                    <span>变式 {idx + 1}</span>
                    <span className="hidden sm:inline text-[11px] font-normal opacity-85">
                      · {variant.variantLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="font-mono-num text-xs font-semibold text-[var(--qh-ink-secondary)]">
              已答对{' '}
              <span className="text-[var(--qh-accent-ink)]">
                {stats.correct}
              </span>{' '}
              / {stats.total} 题
            </div>
          </div>

          {/* Active Variant Workspace */}
          {isLoading ? (
            <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-8 text-center">
              <p className="text-sm font-medium text-[var(--qh-ink)]">
                正在生成 3 道同考点变式题...
              </p>
              <p className="mt-1 text-xs text-[var(--qh-ink-muted)]">
                数学二采用离线参数化精确求解，其余科目优先按配置调用 AI 或高关联题库变式。
              </p>
            </div>
          ) : loadError ? (
            <div className="rounded-[12px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] p-5 text-center space-y-2">
              <WarningCircle
                size={24}
                weight="duotone"
                className="mx-auto text-[var(--qh-danger)]"
              />
              <p className="text-sm font-medium text-[var(--qh-danger)]">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => setRoundOffset((prev) => prev + 1)}
                className="rounded-[9px] bg-[var(--qh-accent)] px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                重新生成变式
              </button>
            </div>
          ) : activeVariant ? (
            <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                    变式 {activeVariant.variantIndex} · {activeVariant.variantLabel}
                  </span>
                  <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--qh-ink-secondary)]">
                    {activeVariant.type === 'multi'
                      ? '多项选择'
                      : activeVariant.type === 'single'
                        ? '单项选择'
                        : '简答自测'}
                  </span>
                </div>
                {activeAttempt.grade && (
                  <button
                    type="button"
                    onClick={handleRetryActiveVariant}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                  >
                    <ArrowCounterClockwise size={12} weight="bold" />
                    <span>重做本题</span>
                  </button>
                )}
              </div>

              {/* Variant Stem */}
              <div className="text-sm font-medium leading-relaxed text-[var(--qh-ink)]">
                <MathText text={activeVariant.prompt} />
              </div>

              {/* Answer Input Area */}
              {(activeVariant.type === 'single' ||
                activeVariant.type === 'multi') &&
              Array.isArray(activeVariant.options) &&
              activeVariant.options.length > 0 ? (
                <div className="space-y-2">
                  {activeVariant.options.map((opt, oIdx) => {
                    const letter =
                      opt.trim().match(/^([A-D])\b/i)?.[1]?.toUpperCase() ||
                      (['A', 'B', 'C', 'D'][oIdx] ?? 'A');
                    const isSelected =
                      activeVariant.type === 'multi'
                        ? Array.isArray(activeAttempt.answer) &&
                          activeAttempt.answer.includes(letter)
                        : activeAttempt.answer === letter;
                    const expectedLetters = Array.isArray(
                      activeVariant.correctAnswer
                    )
                      ? activeVariant.correctAnswer.map((s) =>
                          String(s).trim().toUpperCase().slice(0, 1)
                        )
                      : String(activeVariant.correctAnswer || '')
                          .split(/[,，、\s]+/)
                          .map((s) => s.trim().toUpperCase().slice(0, 1))
                          .filter(Boolean);
                    const isCorrectOption = expectedLetters.includes(letter);
                    const graded = Boolean(activeAttempt.grade);

                    let optionStyle =
                      'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-surface)]';
                    if (graded) {
                      if (isCorrectOption) {
                        optionStyle =
                          'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-ink)]';
                      } else if (isSelected && !isCorrectOption) {
                        optionStyle =
                          'border-[var(--qh-danger)] bg-[var(--qh-danger-bg)] text-[var(--qh-ink)]';
                      }
                    } else if (isSelected) {
                      optionStyle =
                        'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-ink)] ring-1 ring-[var(--qh-accent)]';
                    }

                    return (
                      <button
                        key={`${activeVariant.id}-${letter}-${oIdx}`}
                        type="button"
                        disabled={graded && activeVariant.type === 'single'}
                        data-testid={`variant-option-${letter}`}
                        onClick={() => {
                          if (activeVariant.type === 'single') {
                            handleSelectSingle(activeVariant, letter);
                          } else {
                            handleToggleMulti(activeVariant, letter);
                          }
                        }}
                        className={`flex w-full items-start gap-2.5 rounded-[10px] border px-3.5 py-2.5 text-left text-[13px] leading-relaxed transition ${optionStyle}`}
                      >
                        <span
                          className={`font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                            graded && isCorrectOption
                              ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                              : graded && isSelected && !isCorrectOption
                                ? 'border-[var(--qh-danger)] bg-[var(--qh-danger)] text-white'
                                : isSelected
                                  ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                                  : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)]'
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="min-w-0 flex-1">
                          <MathText text={opt.replace(/^[A-D][.．、]\s*/i, '')} />
                        </span>
                      </button>
                    );
                  })}

                  {activeVariant.type === 'multi' && !activeAttempt.grade && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleSubmitActiveVariant}
                        disabled={
                          !Array.isArray(activeAttempt.answer) ||
                          activeAttempt.answer.length === 0
                        }
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] disabled:opacity-45"
                      >
                        <Check size={14} weight="bold" />
                        <span>提交多选判分</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <textarea
                    rows={3}
                    value={
                      typeof activeAttempt.answer === 'string'
                        ? activeAttempt.answer
                        : ''
                    }
                    onChange={(e) =>
                      handleShortAnswerChange(activeVariant, e.target.value)
                    }
                    onKeyDown={handleInputKeyDown}
                    placeholder="写下你的核心推导步骤、关键术语或最终结果..."
                    className="w-full rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-2 text-xs leading-relaxed text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:outline-none"
                  />
                  {!activeAttempt.grade && (
                    <button
                      type="button"
                      onClick={handleSubmitActiveVariant}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                    >
                      <Check size={14} weight="bold" />
                      <span>提交本题判分</span>
                    </button>
                  )}
                </div>
              )}

              {/* Instant Grading & KaTeX Explanation */}
              {activeAttempt.grade && (
                <div
                  data-testid="variant-grade-feedback"
                  className={`rounded-[10px] border p-3.5 space-y-2 ${
                    activeAttempt.grade.isCorrect
                      ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]'
                      : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {activeAttempt.grade.isCorrect ? (
                        <>
                          <CheckCircle
                            size={16}
                            weight="fill"
                            className="text-[var(--qh-accent)]"
                          />
                          <span className="text-[var(--qh-accent-ink)]">
                            判分通过：{activeAttempt.grade.feedback}
                          </span>
                        </>
                      ) : (
                        <>
                          <XCircle
                            size={16}
                            weight="fill"
                            className="text-[var(--qh-danger)]"
                          />
                          <span className="text-[var(--qh-danger)]">
                            {activeAttempt.grade.feedback}
                          </span>
                        </>
                      )}
                    </div>

                    {activeIndex < variants.length - 1 && (
                      <button
                        type="button"
                        onClick={() => setActiveIndex((prev) => prev + 1)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] bg-[var(--qh-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--qh-ink)] border border-[var(--qh-border)] transition hover:border-[var(--qh-accent-border)]"
                      >
                        <span>下一道变式</span>
                        <ArrowRight size={12} weight="bold" />
                      </button>
                    )}
                  </div>

                  <div className="rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                    <div className="mb-1 font-semibold text-[var(--qh-ink)]">
                      逐步解析（参考答案：
                      <MathText
                        text={formatAnswerDisplay(activeVariant.correctAnswer)}
                      />
                      ）
                    </div>
                    <MathText text={activeVariant.explanation} />
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Fixed Footer (shrink-0) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-4 py-3 sm:px-5">
          {/* FSRS 1/3/7/21-Day Quick Scheduling */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--qh-ink-secondary)]">
              <ClockCountdown
                size={14}
                weight="duotone"
                className="text-[var(--qh-accent)]"
              />
              <span>FSRS 复刷排期：</span>
            </span>
            {MISTAKE_FSRS_RATINGS.map((item) => (
              <button
                key={item.rating}
                type="button"
                data-testid={`mistake-fsrs-rate-${item.rating}`}
                title={item.hint}
                onClick={() => handleRateFsrs(item.rating)}
                className="font-mono-num whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)] hover:bg-[var(--qh-accent-tint)] hover:text-[var(--qh-accent-ink)] active:scale-[0.98]"
              >
                {item.shortLabel}
              </button>
            ))}
            {scheduledLabel && (
              <span className="text-[11px] font-medium text-[var(--qh-accent-ink)]">
                {scheduledLabel}
              </span>
            )}
          </div>

          {/* Primary Variant-Pass Clear Action */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="claim-variant-pass-btn"
              disabled={!canClaimVariantPass || hasClaimedPass}
              onClick={handleClaimVariantPass}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] px-4 py-2 text-xs font-semibold transition active:scale-[0.98] ${
                hasClaimedPass
                  ? 'border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                  : canClaimVariantPass
                    ? 'bg-[var(--qh-accent)] text-white shadow-xs hover:bg-[var(--qh-accent-hover)]'
                    : 'border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)] cursor-not-allowed'
              }`}
            >
              <Trophy size={15} weight="duotone" />
              <span>
                {hasClaimedPass
                  ? '已变式通关 · 错题已清零'
                  : canClaimVariantPass
                    ? '变式通关 · 真清零错题'
                    : `答对 ${MISTAKE_VARIANT_CLEAR_THRESHOLD} 道变式解锁真清零（${stats.correct}/${stats.total}）`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
