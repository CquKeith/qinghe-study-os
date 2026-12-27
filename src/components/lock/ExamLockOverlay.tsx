import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  BookOpenText,
  Brain,
  Camera,
  Check,
  CheckCircle,
  HourglassMedium,
  Image,
  ListChecks,
  LockKey,
  LockOpen,
  ShieldCheck,
  ShieldWarning,
  Sparkle,
  Timer,
  Warning,
  X,
  XCircle,
} from '@phosphor-icons/react';
import {
  type QuizSubmissionInput,
  useStudyStore,
} from '../../store/useStudyStore';
import type { Question, QuestionType } from '../../types';
import { MathText } from '../common/MathText';

const RECOMMENDED_LOCK_SECONDS = 5 * 60;
const ESCAPE_CONFIRMATION_PHRASE = 'NJU2028';
const DOUBLE_PRESS_WINDOW_MS = 2000;

const ESCAPE_REASON_PRESETS = [
  '突发重要电话 / 家庭事务',
  '电脑或网络紧急排障',
  '身体不适需临时中断',
];

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single: '单选题',
  multi: '多选题',
  short_answer: '简答 / 计算推导',
  feynman: '费曼 / 翻译写作',
};

function extractOptionLetter(optionText: string, index: number): string {
  const match = optionText.trim().match(/^([A-F])[.、\s]/i);
  if (match) return match[1].toUpperCase();
  return String.fromCharCode(65 + index);
}

function stripOptionPrefix(optionText: string): string {
  return optionText.trim().replace(/^[A-F][.、:\s]+/i, '').trim();
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, seconds);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatAnswerDisplay(ans: string | string[] | undefined): string {
  if (!ans) return '未作答';
  if (Array.isArray(ans)) return ans.length > 0 ? ans.join('、') : '未作答';
  return ans.trim() || '未作答';
}

function renderPassageSnippetParagraph(
  paragraph: string,
  highlightSentence?: string
): React.ReactNode {
  const target = highlightSentence?.trim();
  if (!target) return <MathText text={paragraph} />;
  let idx = paragraph.indexOf(target);
  if (idx === -1) {
    idx = paragraph.toLowerCase().indexOf(target.toLowerCase());
  }
  if (idx === -1) return <MathText text={paragraph} />;
  const before = paragraph.slice(0, idx);
  const matched = paragraph.slice(idx, idx + target.length);
  const after = paragraph.slice(idx + target.length);
  return (
    <>
      {before && <MathText text={before} />}
      <mark className="rounded-[4px] bg-[#E7F4EE] px-1 py-0.5 text-[#14241E] ring-1 ring-[#B9DEC9]">
        <MathText text={matched} />
      </mark>
      {after && <MathText text={after} />}
    </>
  );
}

export function ExamLockOverlay() {
  const {
    state,
    theme,
    platform,
    examLock,
    isGrading,
    saveDraftAnswer,
    submitQuiz,
    retryExamLockWithVariants,
    unlockExamLock,
    emergencyEscapeLock,
  } = useStudyStore();

  const isDark = theme === 'dark';

  const isMac = platform === 'darwin';
  const pasteShortcut = isMac ? '⌘V' : 'Ctrl+V';
  const emergencyShortcut = isMac ? '⌘+Shift+Option+E' : 'Ctrl+Shift+Alt+E';

  const session = examLock.session;
  const configuredCooldown = Math.max(
    0,
    state.supervision.emergencyCooldownSeconds ?? 30
  );

  const [draftAnswers, setDraftAnswers] = useState<
    Record<string, string | string[]>
  >({});
  const [draftImages, setDraftImages] = useState<
    Record<string, { dataUrl: string; fileName: string }>
  >({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isRetryingVariants, setIsRetryingVariants] = useState(false);

  // High-friction anti-self-sabotage emergency escape panel state
  const [escapePanelOpen, setEscapePanelOpen] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState<number>(configuredCooldown);
  const [escapeReason, setEscapeReason] = useState<string>(
    ESCAPE_REASON_PRESETS[0]
  );
  const [escapePhrase, setEscapePhrase] = useState<string>('');
  const [isEscaping, setIsEscaping] = useState(false);
  const [shortcutHintActive, setShortcutHintActive] = useState(false);

  const lastShortcutPressRef = useRef<number>(0);
  const escapeTriggeredRef = useRef(false);
  const imageInputsRef = useRef<Record<string, HTMLInputElement | null>>({});
  const draftAnswersRef = useRef<Record<string, string | string[]>>({});
  draftAnswersRef.current = draftAnswers;

  // Sync draft state when lock session changes (initial lock or variant retry)
  useEffect(() => {
    if (!session) {
      setDraftAnswers({});
      setDraftImages({});
      setEscapePanelOpen(false);
      setEscapePhrase('');
      setShortcutHintActive(false);
      return;
    }
    const nextAns: Record<string, string | string[]> = {};
    const nextImg: Record<string, { dataUrl: string; fileName: string }> = {};
    for (const q of session.questions) {
      const existing = session.answers[q.id];
      if (existing) {
        nextAns[q.id] = existing.userAnswer;
        if (existing.imageDataUrl) {
          nextImg[q.id] = {
            dataUrl: existing.imageDataUrl,
            fileName: '演草纸照片',
          };
        }
      } else {
        nextAns[q.id] = q.type === 'multi' ? [] : '';
      }
    }
    setDraftAnswers(nextAns);
    setDraftImages(nextImg);
    setElapsedSeconds(0);
    escapeTriggeredRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id]);

  // Live lock timer
  useEffect(() => {
    if (!examLock.active) return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [examLock.active]);

  // Live cooldown countdown while high-friction escape panel is open
  useEffect(() => {
    if (!escapePanelOpen || !examLock.active) return;
    if (cooldownLeft <= 0) return;
    const timer = setInterval(() => {
      setCooldownLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [escapePanelOpen, examLock.active, cooldownLeft]);

  const openEscapePanel = useCallback(() => {
    if (!escapePanelOpen) {
      setCooldownLeft(configuredCooldown);
      setEscapePhrase('');
      setEscapePanelOpen(true);
    }
  }, [configuredCooldown, escapePanelOpen]);

  // Safety shortcut Ctrl+Shift+Alt+E (or Cmd+Shift+Alt+E):
  // 1st press opens high-friction escape panel immediately;
  // 2nd press within 2 seconds force-escapes immediately so nobody can ever be trapped.
  useEffect(() => {
    if (!examLock.active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.altKey &&
        e.key.toLowerCase() === 'e'
      ) {
        e.preventDefault();
        const now = Date.now();
        if (
          lastShortcutPressRef.current > 0 &&
          now - lastShortcutPressRef.current <= DOUBLE_PRESS_WINDOW_MS
        ) {
          if (!escapeTriggeredRef.current) {
            escapeTriggeredRef.current = true;
            lastShortcutPressRef.current = 0;
            void emergencyEscapeLock(
              `2 秒内连续两次触发紧急快捷键 ${emergencyShortcut} 防误锁强制逃生`,
              'SHORTCUT_DOUBLE_PRESS'
            );
          }
          return;
        }
        lastShortcutPressRef.current = now;
        setShortcutHintActive(true);
        openEscapePanel();
        setTimeout(() => {
          setShortcutHintActive(false);
        }, DOUBLE_PRESS_WINDOW_MS + 200);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [examLock.active, emergencyEscapeLock, openEscapePanel, emergencyShortcut]);

  const courseMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c])),
    [state.courses]
  );

  if (!examLock.active) {
    return null;
  }

  const questions = session?.questions ?? [];
  const isCompleted = session?.status === 'completed';
  const passed = Boolean(session?.passed);
  const answeredCount = questions.filter((q) => {
    const a = draftAnswers[q.id];
    if (draftImages[q.id]?.dataUrl) return true;
    if (Array.isArray(a)) return a.length > 0;
    return typeof a === 'string' && a.trim().length > 0;
  }).length;

  const remainingRecommendedSec = Math.max(
    0,
    RECOMMENDED_LOCK_SECONDS - elapsedSeconds
  );

  const phraseMatches =
    escapePhrase.trim().toUpperCase() === ESCAPE_CONFIRMATION_PHRASE;
  const canConfirmEscape =
    cooldownLeft === 0 && phraseMatches && !isEscaping;
  const cooldownProgressPct =
    configuredCooldown > 0
      ? Math.round(
          ((configuredCooldown - cooldownLeft) / configuredCooldown) * 100
        )
      : 100;

  const handleSelectSingle = (qId: string, letter: string) => {
    if (isCompleted) return;
    setDraftAnswers((prev) => ({ ...prev, [qId]: letter }));
    saveDraftAnswer(qId, letter, draftImages[qId]?.dataUrl, true);
  };

  const handleToggleMulti = (qId: string, letter: string) => {
    if (isCompleted) return;
    const cur = Array.isArray(draftAnswers[qId])
      ? (draftAnswers[qId] as string[])
      : [];
    const next = cur.includes(letter)
      ? cur.filter((x) => x !== letter)
      : [...cur, letter].sort();
    setDraftAnswers((prev) => ({ ...prev, [qId]: next }));
    saveDraftAnswer(qId, next, draftImages[qId]?.dataUrl, true);
  };

  const handleTextChange = (qId: string, val: string) => {
    if (isCompleted) return;
    setDraftAnswers((prev) => ({ ...prev, [qId]: val }));
    saveDraftAnswer(qId, val, draftImages[qId]?.dataUrl, true);
  };

  const attachLockImageFile = (qId: string, file: File, label?: string) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setDraftImages((prev) => ({
        ...prev,
        [qId]: { dataUrl, fileName: label || file.name || '演草纸截图.png' },
      }));
      saveDraftAnswer(qId, draftAnswersRef.current[qId] ?? '', dataUrl, true);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadImage = (
    qId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    attachLockImageFile(qId, file);
    e.target.value = '';
  };

  const handlePasteLockImage = (
    qId: string,
    e: React.ClipboardEvent<HTMLElement>
  ) => {
    const items = e.clipboardData?.items;
    if (!items || items.length === 0) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          attachLockImageFile(qId, blob, '剪贴板演草纸截图.png');
          return;
        }
      }
    }
  };

  const handleRemoveImage = (qId: string) => {
    setDraftImages((prev) => {
      const next = { ...prev };
      delete next[qId];
      return next;
    });
    saveDraftAnswer(qId, draftAnswers[qId] ?? '', '', true);
  };

  const handleSubmitLockExam = async () => {
    if (!session) return;
    const payload: QuizSubmissionInput = {};
    for (const q of session.questions) {
      payload[q.id] = {
        userAnswer: draftAnswers[q.id] ?? (q.type === 'multi' ? [] : ''),
        imageDataUrl: draftImages[q.id]?.dataUrl || undefined,
      };
    }
    await submitQuiz(payload, true);
  };

  const handleRetryVariants = async () => {
    setIsRetryingVariants(true);
    try {
      await retryExamLockWithVariants();
    } finally {
      setIsRetryingVariants(false);
    }
  };

  const handleConfirmHighFrictionEscape = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirmEscape || escapeTriggeredRef.current) return;
    escapeTriggeredRef.current = true;
    setIsEscaping(true);
    try {
      await emergencyEscapeLock(
        escapeReason.trim() || '通过高摩擦冷静期确认破戒逃生',
        escapePhrase.trim().toUpperCase()
      );
      setEscapePanelOpen(false);
    } finally {
      setIsEscaping(false);
    }
  };

  const correctCount = session
    ? Object.values(session.answers).filter((a) => a.isCorrect).length
    : 0;

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-[#F7F9F7] text-[#14241E]"
      role="dialog"
      aria-modal="true"
      aria-label="Lv.3 随堂考锁屏考场"
    >
      {/* Crisp Single-Row Deep-Pine Top Status Strip (Light & Dark Forest Safe) */}
      <header
        className={`shrink-0 px-6 py-3.5 shadow-sm ${
          isDark
            ? 'border-b border-[#273C33] bg-[#08100D] text-[#EBF3EF]'
            : 'bg-[#14241E] text-white'
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#C43131] px-3 py-1 text-xs font-semibold text-white">
              <LockKey size={14} weight="fill" />
              <span>Lv.3 考研随堂考锁屏中</span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">
                {examLock.reason || '已进入 28 考研高强度随堂考核解锁模式'}
              </p>
              {examLock.appName && (
                <p className="truncate text-[11px] text-white/70">
                  触发来源：{examLock.appName}
                  {examLock.windowTitle ? ` · ${examLock.windowTitle}` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono-num whitespace-nowrap rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white">
              正确率 ≥ {examLock.passThreshold}% 方可解锁桌面
            </span>
            <div className="font-mono-num inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white">
              <Timer size={14} />
              <span>建议倒计时 {formatClock(remainingRecommendedSec)}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Center Scrollable Crisp White Exam Paper */}
      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {/* Exam Paper Header Card */}
          <div className="rounded-[14px] border border-[#DCE5DF] bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-semibold text-[#14241E]">
                  <MathText
                    text={
                      session?.title || '青禾学律 · 28 考研随堂考解锁验证卷'
                    }
                  />
                </h1>
                <p className="mt-0.5 text-xs text-[#52665E]">
                  抽题来源：当前待巩固考研数学二 / 英语一核心题与高频错题 · 本次共{' '}
                  <span className="font-mono-num font-semibold text-[#14241E]">
                    {questions.length} 题
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono-num rounded-full bg-[#EFF4F0] px-3 py-1 text-xs font-medium text-[#14241E]">
                  已用时 {formatClock(elapsedSeconds)}
                </span>
                {!isCompleted && (
                  <span className="font-mono-num rounded-full bg-[#E7F4EE] px-3 py-1 text-xs font-semibold text-[#1B7F5C]">
                    已答 {answeredCount} / {questions.length}
                  </span>
                )}
              </div>
            </div>

            {!isCompleted && (
              <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#EFF4F0]">
                <div
                  className="h-full rounded-full bg-[#1B7F5C] transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      (answeredCount / Math.max(1, questions.length)) * 100
                    )}%`,
                  }}
                />
              </div>
            )}
          </div>

          {/* Instant Grading Outcome Banner */}
          {isCompleted && session && (
            <div
              className={`rounded-[14px] border p-5 ${
                passed
                  ? 'border-[#B9DEC9] bg-[#E7F4EE]'
                  : 'border-[#F3BEBE] bg-[#FCECEC]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  {passed ? (
                    <ShieldCheck
                      size={28}
                      weight="duotone"
                      className="shrink-0 text-[#1B7F5C]"
                    />
                  ) : (
                    <ShieldWarning
                      size={28}
                      weight="duotone"
                      className="shrink-0 text-[#C43131]"
                    />
                  )}
                  <div>
                    <h2
                      className={`text-lg font-semibold ${
                        passed ? 'text-[#1B7F5C]' : 'text-[#C43131]'
                      }`}
                    >
                      {passed
                        ? `随堂考达标通关 · ${session.totalScore ?? 0} 分`
                        : `未达解锁分数线 · ${session.totalScore ?? 0} 分（需 ≥ ${session.passThreshold} 分）`}
                    </h2>
                    <p className="mt-1 text-xs text-[#14241E]">
                      {passed
                        ? `答对 ${correctCount} / ${questions.length} 题！知识点已即时巩固，FSRS 记忆参数已更新，点击右侧按钮立即解锁桌面。`
                        : `答对 ${correctCount} / ${questions.length} 题。请先阅读下方每道错题的精准解析，再点击「重抽变式题再考」完成解锁。`}
                    </p>
                  </div>
                </div>

                {passed ? (
                  <button
                    type="button"
                    onClick={() => void unlockExamLock()}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#15694B] active:scale-[0.98]"
                  >
                    <LockOpen size={17} weight="fill" />
                    <span>解锁桌面，回归专注</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isRetryingVariants}
                    onClick={() => void handleRetryVariants()}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#C43131] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#A62828] active:scale-[0.98] disabled:opacity-60"
                  >
                    <ArrowsClockwise
                      size={16}
                      weight="bold"
                      className={isRetryingVariants ? 'animate-spin' : ''}
                    />
                    <span>
                      {isRetryingVariants
                        ? '正在生成变式题...'
                        : '重抽变式题再考'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Exam Questions Stack (Crisp White Academic Paper with KaTeX) */}
          <div className="space-y-4">
            {questions.map((q: Question, idx: number) => {
              const course = courseMap.get(q.courseId);
              const record = isCompleted ? session?.answers[q.id] : undefined;
              const isCorrect = record?.isCorrect ?? false;

              return (
                <article
                  key={q.id}
                  className="rounded-[14px] border border-[#DCE5DF] bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono-num inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold text-white ${
                          !isCompleted
                            ? isDark
                              ? 'bg-[#2EA87B]'
                              : 'bg-[#14241E]'
                            : isCorrect
                              ? 'bg-[#1B7F5C]'
                              : 'bg-[#C43131]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
                        {QUESTION_TYPE_LABELS[q.type]}
                      </span>
                      {course && (
                        <span className="text-xs font-medium text-[#52665E]">
                          {course.shortName}
                        </span>
                      )}
                    </div>

                    {isCompleted && record && (
                      <div className="flex items-center gap-1.5">
                        {record.bandEstimate && (
                          <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#1B7F5C]">
                            {record.bandEstimate}
                          </span>
                        )}
                        <span
                          className={`font-mono-num inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            isCorrect
                              ? 'bg-[#E7F4EE] text-[#1B7F5C]'
                              : 'bg-[#FCECEC] text-[#C43131]'
                          }`}
                        >
                          {isCorrect ? (
                            <CheckCircle size={14} weight="fill" />
                          ) : (
                            <XCircle size={14} weight="fill" />
                          )}
                          <span>{record.score} 分</span>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Clean Passage Snippet if an English I Reading Question is Drawn */}
                  {q.passage && (
                    <div className="mt-3 rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE5DF] pb-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B7F5C]">
                          <BookOpenText size={14} weight="duotone" />
                          <span>{q.passage.title}</span>
                        </span>
                        <span className="rounded-full border border-[#DCE5DF] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#52665E]">
                          {q.passage.source}
                        </span>
                      </div>
                      <div className="max-h-48 space-y-2 overflow-y-auto pr-1 text-[13px] leading-[1.75] text-[#14241E]">
                        {q.passage.paragraphs.map((para, pIdx) => (
                          <p key={pIdx}>
                            {renderPassageSnippetParagraph(
                              para,
                              q.passage?.highlightSentence
                            )}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-3 overflow-x-auto text-sm font-semibold leading-relaxed text-[#14241E]">
                    <MathText text={q.prompt} />
                  </div>

                  {/* Interactive Question Body */}
                  {!isCompleted ? (
                    <div className="mt-4">
                      {(q.type === 'single' || q.type === 'multi') &&
                      q.options ? (
                        <div className="space-y-2">
                          {q.options.map((opt, optIdx) => {
                            const letter = extractOptionLetter(opt, optIdx);
                            const body = stripOptionPrefix(opt);
                            const val = draftAnswers[q.id];
                            const selected =
                              q.type === 'single'
                                ? val === letter
                                : Array.isArray(val) && val.includes(letter);

                            return (
                              <button
                                key={letter}
                                type="button"
                                onClick={() =>
                                  q.type === 'single'
                                    ? handleSelectSingle(q.id, letter)
                                    : handleToggleMulti(q.id, letter)
                                }
                                className={`flex w-full items-start gap-3 rounded-[10px] border p-3 text-left text-sm transition active:scale-[0.995] ${
                                  selected
                                    ? 'border-[#1B7F5C] bg-[#E7F4EE]/70 ring-1 ring-[#1B7F5C]/20'
                                    : 'border-[#DCE5DF] bg-[#F7F9F7] hover:border-[#B9DEC9] hover:bg-white'
                                }`}
                              >
                                <span
                                  className={`font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border text-[11px] font-semibold ${
                                    selected
                                      ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                                      : 'border-[#DCE5DF] bg-white text-[#52665E]'
                                  }`}
                                >
                                  {selected && q.type === 'multi' ? (
                                    <Check size={12} weight="bold" />
                                  ) : (
                                    letter
                                  )}
                                </span>
                                <span className="min-w-0 flex-1 overflow-x-auto leading-relaxed text-[#14241E]">
                                  <MathText text={body} />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div
                          className="space-y-3"
                          onPaste={(e) => handlePasteLockImage(q.id, e)}
                        >
                          {q.type === 'feynman' && (
                            <div className="flex items-center gap-2 rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/55 px-3 py-2 text-xs text-[#1B7F5C]">
                              <Brain size={15} weight="duotone" />
                              <span>
                                复述/写作提示：用清晰的逻辑讲明核心公式条件或完整句意。
                              </span>
                            </div>
                          )}
                          <textarea
                            rows={4}
                            value={
                              typeof draftAnswers[q.id] === 'string'
                                ? (draftAnswers[q.id] as string)
                                : ''
                            }
                            onChange={(e) =>
                              handleTextChange(q.id, e.target.value)
                            }
                            placeholder={`请输入你的核心推导步骤与答案（或截图演草纸后直接 ${pasteShortcut} 粘贴）...`}
                            className="qh-focus-ring w-full resize-y rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7]/50 p-3 text-sm leading-relaxed text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#7C8F87]">
                              <Camera size={14} />
                              {state.aiConfig.provider === 'builtin' || !state.aiConfig.enableMultimodalGrading
                                ? '请填写文字答案。图片会保留，仅交图片会得 0 分。'
                                : `支持上传演草纸照片或 ${pasteShortcut} 粘贴截图辅助 AI 批改`}
                            </span>
                            <div>
                              <input
                                ref={(el) => {
                                  imageInputsRef.current[q.id] = el;
                                }}
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleUploadImage(q.id, e)}
                                className="hidden"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  imageInputsRef.current[q.id]?.click()
                                }
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-xs font-medium text-[#52665E] transition hover:border-[#1B7F5C] hover:text-[#1B7F5C]"
                              >
                                <Image size={13} />
                                <span>
                                  {draftImages[q.id]
                                    ? '更换照片'
                                    : '上传演草纸照片'}
                                </span>
                              </button>
                            </div>
                          </div>
                          {draftImages[q.id] && (
                            <div className="flex items-center gap-2.5 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-2">
                              <img
                                src={draftImages[q.id].dataUrl}
                                alt="演草纸附件预览"
                                className="h-12 w-16 rounded-[6px] border border-[#DCE5DF] object-cover"
                              />
                              <span className="min-w-0 flex-1 truncate text-xs text-[#14241E]">
                                {draftImages[q.id].fileName}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveImage(q.id)}
                                className="rounded p-1 text-[#C43131] hover:bg-[#FCECEC]"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Post-Grading Feedback inside Lock Paper */
                    <div className="mt-4 space-y-2.5">
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div className="rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-3 text-xs">
                          <span className="font-semibold text-[#52665E]">
                            你的作答：
                          </span>
                          <div className="mt-1 text-[#14241E]">
                            <MathText
                              text={formatAnswerDisplay(record?.userAnswer)}
                            />
                          </div>
                        </div>
                        <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/55 p-3 text-xs">
                          <span className="font-semibold text-[#1B7F5C]">
                            正确答案：
                          </span>
                          <div className="mt-1 text-[#14241E]">
                            <MathText
                              text={formatAnswerDisplay(q.correctAnswer)}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="rounded-[10px] border border-[#DCE5DF] bg-white p-3 text-xs leading-relaxed text-[#52665E]">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#14241E]">
                          <Sparkle
                            size={13}
                            weight="fill"
                            className="text-[#1B7F5C]"
                          />
                          解析与 AI 评语：
                        </span>
                        <span className="ml-1">
                          <MathText
                            text={record?.aiFeedback || q.explanation}
                          />
                        </span>
                        {record?.stepBreakdown &&
                          record.stepBreakdown.length > 0 && (
                            <div className="mt-2 rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] p-2.5">
                              <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#14241E]">
                                <ListChecks
                                  size={12}
                                  className="text-[#1B7F5C]"
                                />
                                <span>步骤分核查</span>
                              </div>
                              <ul className="space-y-1">
                                {record.stepBreakdown.map((st, sIdx) => (
                                  <li
                                    key={sIdx}
                                    className="text-[11px] text-[#14241E]"
                                  >
                                    {sIdx + 1}. <MathText text={st} />
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Primary Submit Bar while Answering */}
          {!isCompleted && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#DCE5DF] bg-white px-5 py-4 shadow-xs">
              <div className="text-xs text-[#52665E]">
                当前已作答{' '}
                <strong className="font-mono-num text-[#14241E]">
                  {answeredCount} / {questions.length}
                </strong>{' '}
                题，达标线{' '}
                <strong className="font-mono-num text-[#1B7F5C]">
                  {examLock.passThreshold}%
                </strong>
              </div>
              <button
                type="button"
                disabled={isGrading}
                onClick={() => void handleSubmitLockExam()}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#15694B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {isGrading ? (
                  <>
                    <ArrowsClockwise size={16} className="animate-spin" />
                    <span>正在批改并校验解锁资格...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle size={17} weight="fill" />
                    <span>提交答卷 · 校验解锁</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </main>

      {/* High-Friction Anti-Self-Sabotage Emergency Escape Inline Drawer */}
      {escapePanelOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-[#14241E]/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="high-friction-escape-title"
        >
          <form
            onSubmit={handleConfirmHighFrictionEscape}
            className="w-full max-w-lg overflow-hidden rounded-[16px] border border-[#F3BEBE] bg-white shadow-2xl"
          >
            {/* Crimson Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#F3BEBE] bg-[#FCECEC] px-5 py-4">
              <div className="flex items-start gap-2.5">
                <ShieldWarning
                  size={22}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-[#C43131]"
                />
                <div>
                  <h2
                    id="high-friction-escape-title"
                    className="text-base font-semibold text-[#C43131]"
                  >
                    高摩擦防反悔 · 紧急破戒逃生审核
                  </h2>
                  <p className="mt-0.5 text-xs text-[#14241E]">
                    确认破戒将写入「破戒记录」并永久扣除今日{' '}
                    <strong className="font-mono-num text-[#C43131]">
                      15 自律分
                    </strong>
                    ，请冷静确认是否为真实紧急事务。
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEscapePanelOpen(false)}
                className="rounded-[8px] p-1.5 text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
                aria-label="关闭紧急逃生面板"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {/* Step 1: Mandatory Cooldown Countdown */}
              <div className="rounded-[12px] border border-[#F2D6A2] bg-[#FEF6E7]/65 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B4690E]">
                    <HourglassMedium size={15} weight="duotone" />
                    <span>步骤 1：冷静期倒计时</span>
                  </span>
                  <span
                    className={`font-mono-num rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      cooldownLeft > 0
                        ? 'bg-[#B4690E] text-white'
                        : 'bg-[#1B7F5C] text-white'
                    }`}
                  >
                    {cooldownLeft > 0
                      ? `剩余 ${cooldownLeft}s`
                      : '冷静期已完成'}
                  </span>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      cooldownLeft > 0 ? 'bg-[#B4690E]' : 'bg-[#1B7F5C]'
                    }`}
                    style={{ width: `${cooldownProgressPct}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-[#52665E]">
                  {cooldownLeft > 0
                    ? `请深呼吸等待 ${cooldownLeft} 秒；其实完成上方几道考研题通常只需 2 分钟，还能立刻巩固薄弱点。`
                    : '冷静倒计时已结束，输入下方确认短语后方可破戒解锁。'}
                </p>
              </div>

              {/* Step 2: Breakage Reason */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#14241E]">
                  步骤 2：填写破戒逃生原因（将写入自律档案）
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ESCAPE_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEscapeReason(preset)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        escapeReason === preset
                          ? 'border-[#C43131] bg-[#FCECEC] text-[#C43131]'
                          : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={escapeReason}
                  onChange={(e) => setEscapeReason(e.target.value)}
                  placeholder="简要说明必须中断学习的原因..."
                  className="qh-focus-ring w-full rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7]/50 px-3 py-2 text-xs text-[#14241E] focus:bg-white"
                />
              </div>

              {/* Step 3: Short Confirmation Phrase NJU2028 */}
              <div className="space-y-1.5">
                <label
                  htmlFor="escape-confirm-phrase"
                  className="flex items-center justify-between text-xs font-semibold text-[#14241E]"
                >
                  <span>
                    步骤 3：请输入确认短语{' '}
                    <code className="font-mono-num rounded bg-[#FCECEC] px-1.5 py-0.5 text-[#C43131]">
                      {ESCAPE_CONFIRMATION_PHRASE}
                    </code>
                  </span>
                  {phraseMatches && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1B7F5C]">
                      <CheckCircle size={12} weight="fill" />
                      短语已核验
                    </span>
                  )}
                </label>
                <input
                  id="escape-confirm-phrase"
                  type="text"
                  value={escapePhrase}
                  onChange={(e) => setEscapePhrase(e.target.value)}
                  placeholder={`输入 ${ESCAPE_CONFIRMATION_PHRASE} 确认破戒`}
                  autoComplete="off"
                  className="qh-focus-ring font-mono-num w-full rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2.5 text-sm tracking-wider text-[#14241E] uppercase placeholder:normal-case placeholder:tracking-normal placeholder:text-[#7C8F87]"
                />
              </div>

              {shortcutHintActive && (
                <div className="rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] px-3 py-2 text-[11px] font-medium text-[#B4690E]">
                  安全兜底提示：2 秒内再次按下 {emergencyShortcut} 将立即强制解锁（同样记入破戒记录）。
                </div>
              )}
            </div>

            {/* Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DCE5DF] bg-[#F7F9F7] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setEscapePanelOpen(false)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#15694B]"
              >
                <ShieldCheck size={14} weight="fill" />
                <span>放弃逃生，继续答题解锁</span>
              </button>

              <button
                type="submit"
                disabled={!canConfirmEscape}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#C43131] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#A62828] disabled:cursor-not-allowed disabled:bg-[#DCE5DF] disabled:text-[#7C8F87]"
              >
                <ShieldWarning size={14} weight="fill" />
                <span>
                  {cooldownLeft > 0
                    ? `冷静期剩余 ${cooldownLeft}s`
                    : !phraseMatches
                      ? `请输入 ${ESCAPE_CONFIRMATION_PHRASE}`
                      : '确认破戒解锁（扣 15 自律分）'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Discrete Footer with High-Friction Emergency Escape Trigger */}
      <footer className="shrink-0 border-t border-[#DCE5DF] bg-[#EFF4F0] px-6 py-3">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#52665E]">
            <Warning size={15} weight="duotone" className="text-[#B4690E]" />
            <span>
              防误锁兜底：紧急事务可申请冷静期逃生，或按{' '}
              <kbd className="font-mono-num rounded border border-[#C6D4CB] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#14241E]">
                {emergencyShortcut}
              </kbd>{' '}
              （2 秒连按两次强制脱困）
            </span>
          </div>

          <button
            type="button"
            onClick={openEscapePanel}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#F3BEBE] bg-white px-4 py-2 text-xs font-medium text-[#C43131] transition hover:bg-[#FCECEC] active:scale-[0.98]"
          >
            <ShieldWarning size={14} weight="duotone" />
            <span>申请紧急逃生（将记入破戒记录并扣 15 自律分）</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
