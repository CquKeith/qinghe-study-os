import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  Backspace,
  BookmarkSimple,
  Calculator,
  Check,
  CheckCircle,
  ClockCountdown,
  Fire,
  FlagCheckered,
  Funnel,
  Lightning,
  NotePencil,
  Pause,
  Play,
  Shuffle,
  SkipForward,
  Trophy,
  WarningCircle,
  X,
  XCircle,
} from '@phosphor-icons/react';
import {
  CALC_DRILL_CATEGORIES,
  CALC_DRILL_CATEGORY_BY_ID,
  generateCalcDrillQuestion,
  getDailyCalcSeed,
  gradeCalcAnswer,
  type CalcDrillCategory,
  type CalcDrillQuestion,
  type CalcGradeResult,
} from '../../services/calcDrillEngine';
import { useStudyStore } from '../../store/useStudyStore';
import { MathText } from '../common/MathText';
import { ScratchpadCanvas } from './ScratchpadCanvas';

export interface CalcSpeedDrillModalProps {
  open: boolean;
  onClose: () => void;
}

interface DrillAttemptRecord {
  question: CalcDrillQuestion;
  userInput: string;
  skipped: boolean;
  grade: CalcGradeResult;
  elapsedSec: number;
}

const DRILL_DURATION_SECONDS = 10 * 60; // 10 minutes = 600s
const ALL_CATEGORY_IDS: CalcDrillCategory[] = CALC_DRILL_CATEGORIES.map(
  (c) => c.id
);

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function deriveQuestionSeed(baseSeed: number, index: number): number {
  return ((baseSeed + Math.imul(index + 1, 2654435761)) >>> 0) || index + 1;
}

export function CalcSpeedDrillModal({
  open,
  onClose,
}: CalcSpeedDrillModalProps) {
  const {
    theme,
    platform,
    ingestPaperMistake,
    isIngestingPaperMistake,
    pushToast,
  } = useStudyStore();

  const isMac = platform === 'darwin';

  // Session & filter state
  const [baseSeed, setBaseSeed] = useState<number>(() => getDailyCalcSeed());
  const [selectedCategories, setSelectedCategories] = useState<
    CalcDrillCategory[]
  >(() => [...ALL_CATEGORY_IDS]);
  const [questionIndex, setQuestionIndex] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(
    DRILL_DURATION_SECONDS
  );
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [sessionFinished, setSessionFinished] = useState<boolean>(false);
  const [showScratchpad, setShowScratchpad] = useState<boolean>(false);

  // Per-question answer & combo state
  const [answerInput, setAnswerInput] = useState<string>('');
  const [currentResult, setCurrentResult] = useState<{
    grade: CalcGradeResult;
    skipped: boolean;
  } | null>(null);
  const [attempts, setAttempts] = useState<DrillAttemptRecord[]>([]);
  const [combo, setCombo] = useState<number>(0);
  const [bestCombo, setBestCombo] = useState<number>(0);
  const [addedMistakeIds, setAddedMistakeIds] = useState<
    Record<string, boolean>
  >({});
  const [addingMistakeId, setAddingMistakeId] = useState<string | null>(null);
  const [batchAddingMistakes, setBatchAddingMistakes] =
    useState<boolean>(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const questionStartRef = useRef<number>(Date.now());
  const sessionIdRef = useRef<number>(1);

  const activeCategoryPool = useMemo(
    () =>
      selectedCategories.length > 0 ? selectedCategories : ALL_CATEGORY_IDS,
    [selectedCategories]
  );

  // Deterministic question for current (baseSeed, questionIndex, activeCategoryPool)
  const currentQuestion = useMemo(() => {
    const qSeed = deriveQuestionSeed(baseSeed, questionIndex);
    const chosenCat =
      activeCategoryPool[questionIndex % activeCategoryPool.length];
    return generateCalcDrillQuestion(qSeed, chosenCat, activeCategoryPool);
  }, [baseSeed, questionIndex, activeCategoryPool]);

  const resetSession = useCallback(
    (nextSeed?: number, nextCategories?: CalcDrillCategory[]) => {
      sessionIdRef.current += 1;
      if (typeof nextSeed === 'number') {
        setBaseSeed(nextSeed);
      }
      if (nextCategories && nextCategories.length > 0) {
        setSelectedCategories(nextCategories);
      }
      setQuestionIndex(0);
      setSecondsLeft(DRILL_DURATION_SECONDS);
      setIsPaused(false);
      setSessionFinished(false);
      setAnswerInput('');
      setCurrentResult(null);
      setAttempts([]);
      setCombo(0);
      setBestCombo(0);
      setAddedMistakeIds({});
      questionStartRef.current = Date.now();
    },
    []
  );

  // Reset question timer when modal opens or moves to next question
  useEffect(() => {
    if (!open) return;
    questionStartRef.current = Date.now();
    if (!sessionFinished && !currentResult) {
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
    }
  }, [open, questionIndex, sessionFinished, currentResult]);

  // 10-minute countdown timer
  useEffect(() => {
    if (!open || isPaused || sessionFinished) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setSessionFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, isPaused, sessionFinished]);

  // Escape key closes modal cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const toggleCategory = useCallback((catId: CalcDrillCategory) => {
    setSelectedCategories((prev) => {
      const exists = prev.includes(catId);
      if (exists) {
        if (prev.length === 1) return prev; // Keep at least 1 category active
        return prev.filter((id) => id !== catId);
      }
      return [...prev, catId];
    });
    setCurrentResult(null);
    setAnswerInput('');
    questionStartRef.current = Date.now();
  }, []);

  const selectAllCategories = useCallback(() => {
    setSelectedCategories([...ALL_CATEGORY_IDS]);
    setCurrentResult(null);
    setAnswerInput('');
    questionStartRef.current = Date.now();
  }, []);

  const handleSubmitAnswer = useCallback(() => {
    if (sessionFinished || currentResult) return;
    const grade = gradeCalcAnswer(answerInput, currentQuestion);
    if (!grade.parseValid) {
      setCurrentResult(null);
      pushToast({
        kind: 'warning',
        title: '答案格式待修正',
        detail: grade.feedback,
      });
      inputRef.current?.focus();
      return;
    }

    const elapsedSec = Math.max(
      1,
      Math.round((Date.now() - questionStartRef.current) / 1000)
    );
    setCurrentResult({ grade, skipped: false });
    setAttempts((prev) => [
      ...prev,
      {
        question: currentQuestion,
        userInput: answerInput.trim(),
        skipped: false,
        grade,
        elapsedSec,
      },
    ]);

    if (grade.isCorrect) {
      setCombo((c) => {
        const next = c + 1;
        setBestCombo((b) => Math.max(b, next));
        return next;
      });
    } else {
      setCombo(0);
    }
  }, [answerInput, currentQuestion, currentResult, pushToast, sessionFinished]);

  const handleSkipQuestion = useCallback(() => {
    if (sessionFinished || currentResult) return;
    const elapsedSec = Math.max(
      1,
      Math.round((Date.now() - questionStartRef.current) / 1000)
    );
    const skipGrade: CalcGradeResult = {
      isCorrect: false,
      parseValid: true,
      normalizedUserAnswer: '',
      feedback: `已跳过本题，标准答案为 ${currentQuestion.answerCanonical}。建议先看下方逐步推导，再顺手加入错题本。`,
    };
    setCurrentResult({ grade: skipGrade, skipped: true });
    setAttempts((prev) => [
      ...prev,
      {
        question: currentQuestion,
        userInput: '',
        skipped: true,
        grade: skipGrade,
        elapsedSec,
      },
    ]);
    setCombo(0);
  }, [currentQuestion, currentResult, sessionFinished]);

  const handleNextQuestion = useCallback(() => {
    if (sessionFinished) return;
    setQuestionIndex((idx) => idx + 1);
    setAnswerInput('');
    setCurrentResult(null);
    questionStartRef.current = Date.now();
  }, [sessionFinished]);

  const handleAppendSymbol = useCallback(
    (token: string) => {
      if (currentResult || sessionFinished) return;
      if (token === 'CLEAR') {
        setAnswerInput('');
      } else if (token === 'BACK') {
        setAnswerInput((prev) => prev.slice(0, -1));
      } else if (token === 'NEG') {
        setAnswerInput((prev) =>
          prev.startsWith('-') ? prev.slice(1) : `-${prev}`
        );
      } else {
        setAnswerInput((prev) => `${prev}${token}`);
      }
      inputRef.current?.focus();
    },
    [currentResult, sessionFinished]
  );

  const handleAddToMistakeBook = useCallback(
    async (question: CalcDrillQuestion, userAns: string) => {
      if (addedMistakeIds[question.id] || addingMistakeId === question.id) {
        return;
      }
      setAddingMistakeId(question.id);
      try {
        const cleanUser = userAns.trim();
        await ingestPaperMistake({
          courseId: 'course-math2',
          nodeId: question.nodeId,
          hintText: `【数二计算手速道场 · ${question.categoryLabel}】${question.promptLatex}（标准答案：$${question.answerLatex}$）`,
          userNote: cleanUser
            ? `计算失误：手速道场填写「${cleanUser}」，正确答案为 ${question.answerCanonical}。${question.mistakeTip}`
            : `计算失误：手速道场跳过/未作出，正确答案为 ${question.answerCanonical}。${question.mistakeTip}`,
        });
        setAddedMistakeIds((prev) => ({ ...prev, [question.id]: true }));
        pushToast({
          kind: 'success',
          title: '已一键加入考研错题本',
          detail: `归档至「${question.categoryLabel}」并纳入 FSRS 错题回测队列。`,
        });
      } catch {
        pushToast({
          kind: 'danger',
          title: '错题入库失败',
          detail: '请稍后重试加入错题本。',
        });
      } finally {
        setAddingMistakeId(null);
      }
    },
    [addedMistakeIds, addingMistakeId, ingestPaperMistake, pushToast]
  );

  const stats = useMemo(() => {
    const total = attempts.length;
    const correct = attempts.filter((a) => a.grade.isCorrect).length;
    const accuracyPct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const elapsedTotal = DRILL_DURATION_SECONDS - secondsLeft;
    const avgSec =
      total > 0
        ? attempts.reduce((sum, item) => sum + item.elapsedSec, 0) / total
        : 0;

    const byCategory = CALC_DRILL_CATEGORIES.map((meta) => {
      const list = attempts.filter((a) => a.question.category === meta.id);
      const ok = list.filter((a) => a.grade.isCorrect).length;
      const acc = list.length > 0 ? Math.round((ok / list.length) * 100) : null;
      return {
        ...meta,
        total: list.length,
        correct: ok,
        accuracy: acc,
      };
    });

    const wrongAttempts = attempts.filter((a) => !a.grade.isCorrect);
    const weakCategories = byCategory
      .filter((c) => c.total > 0 && (c.accuracy ?? 100) < 75)
      .map((c) => c.id);

    let gradeLetter: 'S' | 'A' | 'B' | 'C' = 'C';
    if (total >= 8 && accuracyPct >= 90) gradeLetter = 'S';
    else if (total >= 5 && accuracyPct >= 80) gradeLetter = 'A';
    else if (total >= 3 && accuracyPct >= 60) gradeLetter = 'B';

    return {
      total,
      correct,
      accuracyPct,
      elapsedTotal,
      avgSec,
      byCategory,
      wrongAttempts,
      weakCategories,
      gradeLetter,
    };
  }, [attempts, secondsLeft]);

  const handleAddAllWrongToMistakes = useCallback(async () => {
    const pending = stats.wrongAttempts.filter(
      (item) => !addedMistakeIds[item.question.id]
    );
    if (pending.length === 0 || batchAddingMistakes) return;
    setBatchAddingMistakes(true);
    let addedCount = 0;
    try {
      for (const item of pending) {
        await ingestPaperMistake({
          courseId: 'course-math2',
          nodeId: item.question.nodeId,
          hintText: `【数二计算手速道场 · ${item.question.categoryLabel}】${item.question.promptLatex}（标准答案：$${item.question.answerLatex}$）`,
          userNote: item.userInput
            ? `计算失误：手速道场填写「${item.userInput}」，正确答案为 ${item.question.answerCanonical}。${item.question.mistakeTip}`
            : `计算失误：手速道场跳过/未作出，正确答案为 ${item.question.answerCanonical}。${item.question.mistakeTip}`,
        });
        addedCount += 1;
        setAddedMistakeIds((prev) => ({
          ...prev,
          [item.question.id]: true,
        }));
      }
      pushToast({
        kind: 'success',
        title: `已批量收录 ${addedCount} 道错题至错题本`,
        detail: '均已打上计算失误标签并同步生成同源变式题。',
      });
    } finally {
      setBatchAddingMistakes(false);
    }
  }, [
    addedMistakeIds,
    batchAddingMistakes,
    ingestPaperMistake,
    pushToast,
    stats.wrongAttempts,
  ]);

  if (!open) return null;

  const timePct = Math.max(
    0,
    Math.min(100, (secondsLeft / DRILL_DURATION_SECONDS) * 100)
  );
  const timeBarColor =
    secondsLeft <= 30
      ? 'bg-[var(--qh-danger)]'
      : secondsLeft <= 120
        ? 'bg-[var(--qh-warn)]'
        : 'bg-[var(--qh-accent)]';

  const isAllSelected = selectedCategories.length === ALL_CATEGORY_IDS.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14241E]/55 p-2 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="数学二每日 10 分钟计算手速道场"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[92vh] sm:max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-[16px] border border-[var(--qh-border)] bg-[var(--qh-surface)] qh-float-shadow">
        {/* Top Countdown Progress Hairline */}
        <div className="h-1 w-full shrink-0 bg-[var(--qh-surface-subtle)]">
          <div
            className={`h-full transition-all duration-500 ${timeBarColor}`}
            style={{ width: `${timePct}%` }}
          />
        </div>

        {/* Sticky Modal Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--qh-border)] bg-[var(--qh-canvas)] px-3.5 sm:px-5 py-3">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
              <Calculator size={19} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="truncate text-[15px] sm:text-base font-semibold text-[var(--qh-ink)]">
                  数学二 · 每日 10 分钟计算手速道场
                </h2>
                <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                  Seed #{baseSeed}
                </span>
              </div>
              <p className="truncate text-[11px] sm:text-xs text-[var(--qh-ink-secondary)]">
                六大高频计算基本功 · 精确有理数判分 · KaTeX 逐步推导与演草纸联动
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Live Timer Pill */}
            <div
              className={`font-mono-num inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-xs sm:text-sm font-bold ${
                secondsLeft <= 30
                  ? 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                  : secondsLeft <= 120
                    ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                    : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
              }`}
            >
              <ClockCountdown size={15} weight="duotone" />
              <span>{formatClock(secondsLeft)}</span>
            </div>

            {!sessionFinished && (
              <>
                <button
                  type="button"
                  onClick={() => setIsPaused((v) => !v)}
                  className="qh-focus-ring inline-flex items-center gap-1 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:text-[var(--qh-ink)]"
                >
                  {isPaused ? (
                    <Play size={13} weight="fill" />
                  ) : (
                    <Pause size={13} weight="fill" />
                  )}
                  <span className="hidden sm:inline">
                    {isPaused ? '继续' : '暂停'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowScratchpad((v) => !v)}
                  className={`qh-focus-ring inline-flex items-center gap-1 rounded-[9px] border px-2.5 py-1 text-xs font-medium transition ${
                    showScratchpad
                      ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                      : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  <NotePencil size={14} weight="duotone" />
                  <span>{showScratchpad ? '收起演草纸' : '展开演草纸'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSessionFinished(true)}
                  className="qh-focus-ring inline-flex items-center gap-1 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)]"
                >
                  <FlagCheckered size={14} weight="duotone" />
                  <span>结课成绩单</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭计算手速道场弹窗"
              className="rounded-[8px] p-1.5 text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Compact Telemetry & Category Filter Strip (Active Mode) */}
        {!sessionFinished && (
          <div className="shrink-0 space-y-2 border-b border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 sm:px-5 py-2.5">
            {/* KPIs */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <span className="inline-flex items-center gap-1 font-medium text-[var(--qh-ink)]">
                  <Fire
                    size={15}
                    weight="fill"
                    className={
                      combo >= 3
                        ? 'text-[var(--qh-warn)]'
                        : 'text-[var(--qh-ink-muted)]'
                    }
                  />
                  <span>连击</span>
                  <strong className="font-mono-num text-[var(--qh-accent-ink)]">
                    x{combo}
                  </strong>
                  <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                    (最高 {bestCombo})
                  </span>
                </span>

                <span className="font-mono-num text-[var(--qh-ink-secondary)]">
                  正确率{' '}
                  <strong className="text-[var(--qh-ink)]">
                    {stats.total > 0 ? `${stats.accuracyPct}%` : '--'}
                  </strong>{' '}
                  ({stats.correct}/{stats.total})
                </span>

                <span className="font-mono-num hidden sm:inline text-[var(--qh-ink-muted)]">
                  均速{' '}
                  {stats.total > 0 ? `${stats.avgSec.toFixed(1)}s/题` : '--'}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    resetSession(
                      ((baseSeed + Math.floor(Date.now() % 9973) + 17) >>> 0) ||
                        1
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]"
                  title="更换随机种子并重开 10 分钟"
                >
                  <Shuffle size={12} weight="bold" />
                  <span>换随机种子</span>
                </button>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--qh-ink-muted)] mr-0.5">
                <Funnel size={12} />
                题型：
              </span>
              <button
                type="button"
                onClick={selectAllCategories}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                  isAllSelected
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                全 6 类混练
              </button>
              {CALC_DRILL_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                      active
                        ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)]'
                    }`}
                  >
                    {cat.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Scrollable Workspace */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 sm:px-5 py-4">
          {sessionFinished ? (
            /* ================= Session Scorecard View ================= */
            <div className="mx-auto max-w-4xl space-y-5">
              {/* Top Grade Banner */}
              <div className="rounded-2xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="font-mono-num flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--qh-accent)] text-2xl font-bold text-white shadow-sm">
                      {stats.gradeLetter}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                          <Trophy size={12} weight="fill" />
                          计算手速道场结课成绩单
                        </span>
                        <span className="font-mono-num text-xs text-[var(--qh-ink-secondary)]">
                          Seed #{baseSeed}
                        </span>
                      </div>
                      <h3 className="mt-1 text-lg font-semibold text-[var(--qh-ink)]">
                        {stats.total === 0
                          ? '本轮尚未提交题目，随时可重新开练'
                          : stats.accuracyPct >= 85
                            ? '数二基本功手速稳健，保持每日 10 分钟手感！'
                            : '发现可提速的薄弱计算环节，建议把错题收录后专项复练'}
                      </h3>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        resetSession(
                          ((baseSeed + 101) >>> 0) || 1,
                          ALL_CATEGORY_IDS
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                    >
                      <ArrowCounterClockwise size={14} weight="bold" />
                      <span>再来 10 分钟（新种子）</span>
                    </button>
                    {stats.weakCategories.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          resetSession(
                            ((baseSeed + 313) >>> 0) || 1,
                            stats.weakCategories
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-warn)] transition hover:opacity-90"
                      >
                        <Lightning size={14} weight="fill" />
                        <span>专练本场薄弱题型 ({stats.weakCategories.length})</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 4 KPI Summary Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3.5">
                  <div className="text-[11px] text-[var(--qh-ink-muted)]">
                    完成题数 / 答对
                  </div>
                  <div className="font-mono-num mt-1 text-xl font-bold text-[var(--qh-ink)]">
                    {stats.correct} / {stats.total}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3.5">
                  <div className="text-[11px] text-[var(--qh-ink-muted)]">
                    总体精确命中率
                  </div>
                  <div className="font-mono-num mt-1 text-xl font-bold text-[var(--qh-accent-ink)]">
                    {stats.total > 0 ? `${stats.accuracyPct}%` : '--'}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3.5">
                  <div className="text-[11px] text-[var(--qh-ink-muted)]">
                    最高连击 Combo
                  </div>
                  <div className="font-mono-num mt-1 text-xl font-bold text-[var(--qh-warn)]">
                    x{bestCombo}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3.5">
                  <div className="text-[11px] text-[var(--qh-ink-muted)]">
                    有效用时 / 单题均速
                  </div>
                  <div className="font-mono-num mt-1 text-base sm:text-lg font-bold text-[var(--qh-ink)]">
                    {formatClock(stats.elapsedTotal)} ·{' '}
                    {stats.total > 0 ? `${stats.avgSec.toFixed(1)}s` : '--'}
                  </div>
                </div>
              </div>

              {/* 6-Category Breakdown */}
              <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-[var(--qh-ink)]">
                    数二六大计算基本功分项战绩
                  </h4>
                  <span className="text-[11px] text-[var(--qh-ink-muted)]">
                    低于 75% 自动标红预警
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {stats.byCategory.map((row) => {
                    const pct = row.accuracy ?? 0;
                    const isWeak = row.total > 0 && pct < 75;
                    return (
                      <div
                        key={row.id}
                        className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[var(--qh-ink)]">
                            {row.label}
                          </span>
                          <span
                            className={`font-mono-num font-semibold ${
                              row.total === 0
                                ? 'text-[var(--qh-ink-muted)]'
                                : isWeak
                                  ? 'text-[var(--qh-danger)]'
                                  : 'text-[var(--qh-accent-ink)]'
                            }`}
                          >
                            {row.total > 0
                              ? `${row.correct}/${row.total} (${pct}%)`
                              : '未抽测'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface)]">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isWeak
                                ? 'bg-[var(--qh-danger)]'
                                : 'bg-[var(--qh-accent)]'
                            }`}
                            style={{ width: `${row.total > 0 ? pct : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Wrong Attempts Review + One-Click Mistake Ingest */}
              {stats.wrongAttempts.length > 0 && (
                <div className="rounded-xl border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)]/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <WarningCircle
                        size={17}
                        weight="duotone"
                        className="text-[var(--qh-danger)]"
                      />
                      <h4 className="text-sm font-semibold text-[var(--qh-ink)]">
                        本场失分题复盘（{stats.wrongAttempts.length} 题）
                      </h4>
                    </div>
                    <button
                      type="button"
                      disabled={
                        batchAddingMistakes ||
                        isIngestingPaperMistake ||
                        stats.wrongAttempts.every(
                          (item) => addedMistakeIds[item.question.id]
                        )
                      }
                      onClick={handleAddAllWrongToMistakes}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--qh-accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] disabled:opacity-50"
                    >
                      <BookmarkSimple size={14} weight="fill" />
                      <span>
                        {batchAddingMistakes
                          ? '正在批量入库...'
                          : stats.wrongAttempts.every(
                                (item) => addedMistakeIds[item.question.id]
                              )
                            ? '全部错题已入错题本'
                            : '全部失分题一键加入错题本'}
                      </span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {stats.wrongAttempts.map((item) => {
                      const alreadyAdded = Boolean(
                        addedMistakeIds[item.question.id]
                      );
                      return (
                        <div
                          key={item.question.id}
                          className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3.5 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 font-medium text-[var(--qh-ink-secondary)]">
                                {item.question.categoryLabel}
                              </span>
                              <span className="font-mono-num text-[var(--qh-danger)]">
                                你的作答：{item.skipped ? '跳过' : item.userInput}
                              </span>
                              <span className="font-mono-num text-[var(--qh-accent-ink)] font-semibold">
                                正解：{item.question.answerCanonical}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={
                                alreadyAdded ||
                                addingMistakeId === item.question.id ||
                                isIngestingPaperMistake
                              }
                              onClick={() =>
                                handleAddToMistakeBook(
                                  item.question,
                                  item.userInput
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                                alreadyAdded
                                  ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                                  : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] hover:border-[var(--qh-accent)]'
                              }`}
                            >
                              {alreadyAdded ? (
                                <Check size={13} weight="bold" />
                              ) : (
                                <BookmarkSimple size={13} weight="duotone" />
                              )}
                              <span>
                                {alreadyAdded
                                  ? '已加入错题本'
                                  : addingMistakeId === item.question.id
                                    ? '入库中...'
                                    : '加入错题本'}
                              </span>
                            </button>
                          </div>
                          <div className="overflow-x-auto text-sm text-[var(--qh-ink)]">
                            <MathText text={item.question.promptLatex} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* ================= Active Speed Drill View ================= */
            <div
              className={
                showScratchpad
                  ? 'grid grid-cols-1 gap-4 lg:grid-cols-12 items-start'
                  : 'mx-auto max-w-3xl space-y-4'
              }
            >
              {/* Left / Main Question & Input Column */}
              <div
                className={
                  showScratchpad ? 'lg:col-span-7 space-y-4 min-w-0' : 'space-y-4'
                }
              >
                {/* Paused Banner */}
                {isPaused && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-4 py-2.5 text-xs text-[var(--qh-warn)]">
                    <span>计时已暂停（当前倒计时冻结，点击恢复后继续手速挑战）</span>
                    <button
                      type="button"
                      onClick={() => setIsPaused(false)}
                      className="rounded-lg bg-[var(--qh-warn)] px-3 py-1 font-semibold text-white"
                    >
                      继续计时
                    </button>
                  </div>
                )}

                {/* Question Prompt Card */}
                <div className="rounded-2xl border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num rounded-full bg-[var(--qh-accent)] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        第 {questionIndex + 1} 题
                      </span>
                      <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                        {currentQuestion.categoryLabel}
                      </span>
                      <span className="text-[11px] text-[var(--qh-ink-muted)]">
                        {
                          CALC_DRILL_CATEGORY_BY_ID[currentQuestion.category]
                            .chapterLabel
                        }
                      </span>
                    </div>
                    <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                      难度 {currentQuestion.difficulty}/5
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-4 text-sm sm:text-[15px] leading-relaxed text-[var(--qh-ink)]">
                    <MathText text={currentQuestion.promptLatex} />
                  </div>

                  {/* Answer Input Row */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (currentResult) {
                        handleNextQuestion();
                      } else {
                        handleSubmitAnswer();
                      }
                    }}
                    className="space-y-2.5"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        ref={inputRef}
                        type="text"
                        value={answerInput}
                        disabled={Boolean(currentResult)}
                        onChange={(e) => setAnswerInput(e.target.value)}
                        placeholder="输入精确结果，如 -3/4、0.5 或 12..."
                        aria-label="计算结果输入框"
                        className="qh-focus-ring font-mono-num min-w-0 flex-1 rounded-[10px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-base font-semibold text-[var(--qh-ink)] placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:text-[var(--qh-ink-muted)] disabled:opacity-75"
                      />

                      {!currentResult ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="submit"
                            className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
                          >
                            <CheckCircle size={16} weight="fill" />
                            <span>提交验算</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleSkipQuestion}
                            className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-warning-border)] hover:text-[var(--qh-warn)]"
                          >
                            <SkipForward size={14} weight="bold" />
                            <span>跳过看解</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="submit"
                          className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
                        >
                          <span>下一题</span>
                          <ArrowRight size={15} weight="bold" />
                        </button>
                      )}
                    </div>

                    {/* Quick Math Symbol & Digit Keypad */}
                    {!currentResult && (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { label: '± 负号', token: 'NEG' },
                            { label: '/ 分数线', token: '/' },
                            { label: '. 小数点', token: '.' },
                            { label: '0', token: '0' },
                            { label: '1', token: '1' },
                            { label: '2', token: '2' },
                            { label: '3', token: '3' },
                            { label: '4', token: '4' },
                            { label: '5', token: '5' },
                            { label: '6', token: '6' },
                            { label: '7', token: '7' },
                            { label: '8', token: '8' },
                            { label: '9', token: '9' },
                          ].map((k) => (
                            <button
                              key={k.token}
                              type="button"
                              onClick={() => handleAppendSymbol(k.token)}
                              className="font-mono-num rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] active:scale-[0.96]"
                            >
                              {k.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => handleAppendSymbol('BACK')}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]"
                            aria-label="退格"
                          >
                            <Backspace size={13} weight="bold" />
                            <span>退格</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAppendSymbol('CLEAR')}
                            className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-danger)]"
                          >
                            清空
                          </button>
                        </div>
                        <p className="text-[11px] text-[var(--qh-ink-muted)]">
                          支持整数、精确分数（如 -3/4 或 6/8 自动约分比对）及等价有限小数（如 -0.75）；按 Enter 快速提交与切题。
                        </p>
                      </div>
                    )}
                  </form>
                </div>

                {/* Instant Graded Result + KaTeX Step-by-Step Solution + One-Click Mistake Ingest */}
                {currentResult && (
                  <div
                    className={`rounded-2xl border p-4 space-y-3 ${
                      currentResult.grade.isCorrect
                        ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/75'
                        : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)]/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {currentResult.grade.isCorrect ? (
                          <CheckCircle
                            size={20}
                            weight="fill"
                            className="text-[var(--qh-accent)] shrink-0"
                          />
                        ) : (
                          <XCircle
                            size={20}
                            weight="fill"
                            className="text-[var(--qh-danger)] shrink-0"
                          />
                        )}
                        <div>
                          <div className="text-sm font-semibold text-[var(--qh-ink)]">
                            {currentResult.grade.isCorrect
                              ? `回答正确！当前连击 x${combo}`
                              : currentResult.skipped
                                ? '已查看本题解析'
                                : '计算结果有误，核对下方推导'}
                          </div>
                          <p className="text-xs text-[var(--qh-ink-secondary)]">
                            {currentResult.grade.feedback}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1 text-xs">
                          <span className="text-[var(--qh-ink-muted)] mr-1.5">
                            标准答案
                          </span>
                          <span className="font-semibold text-[var(--qh-accent-ink)]">
                            <MathText text={`$${currentQuestion.answerLatex}$`} />
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={
                            Boolean(addedMistakeIds[currentQuestion.id]) ||
                            addingMistakeId === currentQuestion.id ||
                            isIngestingPaperMistake
                          }
                          onClick={() =>
                            handleAddToMistakeBook(
                              currentQuestion,
                              answerInput
                            )
                          }
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                            addedMistakeIds[currentQuestion.id]
                              ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                              : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface)] text-[var(--qh-ink)] hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent-ink)]'
                          }`}
                        >
                          {addedMistakeIds[currentQuestion.id] ? (
                            <Check size={14} weight="bold" />
                          ) : (
                            <BookmarkSimple size={14} weight="duotone" />
                          )}
                          <span>
                            {addedMistakeIds[currentQuestion.id]
                              ? '已加入错题本'
                              : addingMistakeId === currentQuestion.id
                                ? '正在入库...'
                                : '一键加入错题本'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Step-by-Step KaTeX Explanation */}
                    <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3.5 space-y-2">
                      <div className="text-xs font-semibold text-[var(--qh-ink)]">
                        KaTeX 逐步解析
                      </div>
                      <ol className="space-y-1.5 text-xs sm:text-[13px] leading-relaxed text-[var(--qh-ink)]">
                        {currentQuestion.explanationSteps.map((step, idx) => (
                          <li key={idx} className="overflow-x-auto">
                            <MathText text={step} />
                          </li>
                        ))}
                      </ol>
                      <div className="border-t border-[var(--qh-border)] pt-2 text-xs text-[var(--qh-ink-secondary)]">
                        <span className="font-semibold text-[var(--qh-warn)] mr-1">
                          考场提速提醒：
                        </span>
                        <MathText text={currentQuestion.mistakeTip} />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Collapsible Scratchpad Canvas */}
              {showScratchpad && (
                <div className="lg:col-span-5 min-w-0">
                  <ScratchpadCanvas
                    theme={theme}
                    isMac={isMac}
                    sheetKey={`calc-drill-${sessionIdRef.current}-${currentQuestion.id}`}
                    title="手速道场演草纸"
                    subtitle={`第 ${questionIndex + 1} 题 · ${currentQuestion.categoryLabel}`}
                    canvasHeightClassName="h-[260px] sm:h-[320px] lg:h-[380px]"
                    onClose={() => setShowScratchpad(false)}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default CalcSpeedDrillModal;
