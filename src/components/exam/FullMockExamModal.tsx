import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  BookOpenText,
  Camera,
  ChartBar,
  Check,
  CheckCircle,
  ClockCountdown,
  Dna,
  Exam,
  Flag,
  FlagCheckered,
  GraduationCap,
  Image,
  Lightbulb,
  ListChecks,
  MathOperations,
  NotePencil,
  Pause,
  Play,
  Scales,
  Sparkle,
  Target,
  Translate,
  Trash,
  TrendUp,
  Trophy,
  Warning,
  WarningCircle,
  X,
  XCircle,
} from '@phosphor-icons/react';
import {
  buildFullMockExamReport,
  computeFourSubjectRadarSummary,
  NJU_BIOLOGY_BENCHMARKS,
} from '../../services/fsrs';
import { gradeQuizWithAi } from '../../services/aiAgent';
import {
  type QuizSubmissionInput,
  useStudyStore,
} from '../../store/useStudyStore';
import type {
  AnswerRecord,
  FullMockDraft,
  FullMockExamPaper,
  FullMockExamReport,
  FullMockSubject,
  Question,
  QuestionPassage,
  QuestionType,
  WordLookupResult,
} from '../../types';
import {
  createMockDraft,
  remainingMockMs,
  toggleMockClock,
} from '../../services/fullMockDraft';
import { MathText } from '../common/MathText';
import { ExamTimingReportCard } from './ExamTimingReportCard';
import { ScratchpadCanvas } from './ScratchpadCanvas';

export interface FullMockExamModalProps {
  customPaper?: FullMockExamPaper | null;
  onCloseCustomPaper?: () => void;
}

function msRecordToSecondsRecord(
  msMap: Record<string, number>
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [qId, ms] of Object.entries(msMap)) {
    if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 500) {
      out[qId] = Math.max(1, Math.round(ms / 1000));
    } else if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0) {
      out[qId] = 0;
    }
  }
  return out;
}

function getSubjectQuestionTypeLabel(
  subject: FullMockSubject,
  type: QuestionType
): string {
  if (type === 'single') return '单选题';
  if (type === 'multi') return '多选题';
  if (subject === 'politics_100') {
    return type === 'feynman' ? '时政综合分析' : '材料分析题';
  }
  if (subject === 'nju_bio_150') {
    return type === 'feynman' ? '实验设计压轴' : '综合简答 / 机理剖析';
  }
  if (subject === 'english1_100') {
    return type === 'feynman' ? '大小作文写作' : '长难句 / 英译汉';
  }
  return type === 'feynman' ? '证明与综合应用' : '计算 / 综合解答';
}

interface SubjectModalMeta {
  shortTitle: string;
  dayLabel: string;
  window: string;
  subjectiveLabel: string;
  getPlaceholder: (pasteShortcut: string) => string;
  renderIcon: (size: number) => React.ReactNode;
}

const SUBJECT_MODAL_META: Record<FullMockSubject, SubjectModalMeta> = {
  politics_100: {
    shortTitle: '考研政治',
    dayLabel: 'Day 1 上午',
    window: '08:30–11:30',
    subjectiveLabel: '政治材料分析题作答区（踩点分条作答 · 支持演草纸画板与贴图）',
    getPlaceholder: (pasteShortcut) =>
      `建议按“原理定位 → 结合材料 → 方法论/时政落点”分条作答，或开启演草纸画板列提纲 / 按 ${pasteShortcut} 粘贴手写稿...`,
    renderIcon: (size) => <Scales size={size} weight="duotone" />,
  },
  english1_100: {
    shortTitle: '考研英语一',
    dayLabel: 'Day 1 下午',
    window: '14:00–17:00',
    subjectiveLabel: '英语一翻译 / 大小作文作答区',
    getPlaceholder: (pasteShortcut) =>
      `请在此完成英译汉或大小作文段落写作（也支持手写拍照 ${pasteShortcut} 粘贴或演草纸起草）...`,
    renderIcon: (size) => <Translate size={size} weight="duotone" />,
  },
  math2_150: {
    shortTitle: '考研数学二',
    dayLabel: 'Day 2 上午',
    window: '08:30–11:30',
    subjectiveLabel: '数学二推导步骤与最终结论（支持 LaTeX、演草纸画板与贴图）',
    getPlaceholder: (pasteShortcut) =>
      `写出关键定理、计算步骤与最终结果，或开启演草纸画板 / 拍演草纸后按 ${pasteShortcut} 粘贴截图...`,
    renderIcon: (size) => <MathOperations size={size} weight="duotone" />,
  },
  nju_bio_150: {
    shortTitle: '南大生物学',
    dayLabel: 'Day 2 下午',
    window: '14:00–17:00',
    subjectiveLabel: '南大生物学综合简答与实验设计作答区（支持画板绘通路图与贴图）',
    getPlaceholder: (pasteShortcut) =>
      `请分点写清分子机理与限速酶调控，或按“科学假说 → 阳/阴性对照 → 实验技术 → 预期结果”作答，也可用演草纸画板绘制通路图或 ${pasteShortcut} 粘贴手写稿...`,
    renderIcon: (size) => <Dna size={size} weight="duotone" />,
  },
};

function extractOptionLetter(optionText: string, index: number): string {
  const match = optionText.trim().match(/^([A-F])[.、\s]/i);
  if (match) return match[1].toUpperCase();
  return String.fromCharCode(65 + index);
}

function stripOptionPrefix(optionText: string): string {
  return optionText.trim().replace(/^[A-F][.、:\s]+/i, '').trim();
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatAnswerDisplay(ans: string | string[] | undefined): string {
  if (!ans) return '未作答';
  if (Array.isArray(ans)) {
    return ans.length > 0 ? ans.join('、') : '未作答';
  }
  return ans.trim() || '未作答';
}

function renderPassageParagraph(
  paragraph: string,
  highlightSentence?: string
): React.ReactNode {
  const target = highlightSentence?.trim();
  if (!target) return paragraph;
  const idx = paragraph.toLowerCase().indexOf(target.toLowerCase());
  if (idx === -1) return paragraph;
  const before = paragraph.slice(0, idx);
  const matched = paragraph.slice(idx, idx + target.length);
  const after = paragraph.slice(idx + target.length);
  return (
    <>
      {before}
      <mark className="rounded-[4px] bg-[var(--qh-warn-bg)] px-1 py-0.5 text-[var(--qh-ink)] underline decoration-[var(--qh-warn)] decoration-2 underline-offset-2">
        {matched}
      </mark>
      {after}
    </>
  );
}

function extractSentenceContainingWord(paragraph: string, word: string): string {
  const sentences = paragraph
    .split(/(?<=[.!?。！？])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const lower = word.toLowerCase();
  const matched = sentences.find((s) => s.toLowerCase().includes(lower));
  return matched || paragraph.slice(0, 260);
}

interface MockPassagePanelProps {
  passage: QuestionPassage;
  onLookupWord: (
    word: string,
    contextSentence?: string
  ) => Promise<WordLookupResult>;
  onSaveToFlashcards: (lookup: WordLookupResult) => { added: boolean };
}

const MockPassagePanel: React.FC<MockPassagePanelProps> = ({
  passage,
  onLookupWord,
  onSaveToFlashcards,
}) => {
  const [activeWord, setActiveWord] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<WordLookupResult | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [savedToDeck, setSavedToDeck] = useState(false);
  const lookupSeqRef = useRef(0);
  const lastTriggerRef = useRef<{ word: string; at: number }>({
    word: '',
    at: 0,
  });

  useEffect(() => {
    lookupSeqRef.current += 1;
    setActiveWord(null);
    setLookupLoading(false);
    setLookupResult(null);
    setLookupError(null);
    setSavedToDeck(false);
  }, [passage.title]);

  const handleParagraphSelection = useCallback(
    (paragraph: string) => {
      const raw = window.getSelection()?.toString() ?? '';
      const trimmed = raw.trim().replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
      if (!/^[A-Za-z][A-Za-z'-]{2,24}$/.test(trimmed)) return;

      const now = Date.now();
      const lower = trimmed.toLowerCase();
      if (
        lastTriggerRef.current.word === lower &&
        now - lastTriggerRef.current.at < 300
      ) {
        return;
      }
      lastTriggerRef.current = { word: lower, at: now };

      const seq = ++lookupSeqRef.current;
      const contextSentence = extractSentenceContainingWord(paragraph, trimmed);

      setActiveWord(trimmed);
      setLookupLoading(true);
      setLookupError(null);
      setSavedToDeck(false);

      void onLookupWord(trimmed, contextSentence)
        .then((res) => {
          if (lookupSeqRef.current !== seq) return;
          setLookupResult(res);
          setSavedToDeck(Boolean(res.alreadyInDeck));
        })
        .catch((err) => {
          if (lookupSeqRef.current !== seq) return;
          setLookupResult(null);
          setLookupError(
            err instanceof Error ? err.message : '查词失败，请重试'
          );
        })
        .finally(() => {
          if (lookupSeqRef.current === seq) {
            setLookupLoading(false);
          }
        });
    },
    [onLookupWord]
  );

  const handleCloseLookup = () => {
    lookupSeqRef.current += 1;
    setActiveWord(null);
    setLookupLoading(false);
    setLookupResult(null);
    setLookupError(null);
    setSavedToDeck(false);
  };

  const showLookupDock = Boolean(
    activeWord || lookupLoading || lookupResult || lookupError
  );

  return (
    <div className="qh-card flex h-full min-h-[420px] flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
            <BookOpenText size={13} weight="duotone" />
            <span>考研英语一 · 阅读原文</span>
          </span>
          <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
            {passage.source}
          </span>
        </div>
        <span className="text-[11px] text-[var(--qh-ink-muted)]">
          双击或划选单词即查并收进闪卡
        </span>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <h3 className="text-[15px] font-semibold leading-snug text-[var(--qh-ink)]">
          {passage.title}
        </h3>
        <div className="space-y-3.5">
          {passage.paragraphs.map((para, pIdx) => (
            <div key={pIdx} className="flex items-start gap-2.5">
              <span className="font-mono-num mt-1 inline-flex shrink-0 rounded-[5px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--qh-ink-muted)]">
                P{pIdx + 1}
              </span>
              <p
                onMouseUp={() => handleParagraphSelection(para)}
                onDoubleClick={() => handleParagraphSelection(para)}
                className="cursor-text select-text text-[14px] leading-[1.82] text-[var(--qh-ink)]"
              >
                {renderPassageParagraph(para, passage.highlightSentence)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {showLookupDock && (
        <div className="border-t border-[var(--qh-accent-border)] bg-[var(--qh-surface-elevated)] px-4 py-3">
          {lookupLoading ? (
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--qh-ink-secondary)]">
              <span className="inline-flex items-center gap-2">
                <ArrowsClockwise
                  size={14}
                  className="animate-spin text-[var(--qh-accent)]"
                />
                <span>
                  正在查询「
                  <strong className="font-mono-num text-[var(--qh-ink)]">
                    {activeWord}
                  </strong>
                  」的考研释义...
                </span>
              </span>
              <button
                type="button"
                onClick={handleCloseLookup}
                aria-label="关闭划词查词卡片"
                className="rounded-[7px] p-1 text-[var(--qh-ink-muted)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
              >
                <X size={14} />
              </button>
            </div>
          ) : lookupError ? (
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--qh-danger)]">
              <span className="inline-flex items-center gap-1.5">
                <WarningCircle size={14} weight="fill" className="shrink-0" />
                <span>{lookupError}</span>
              </span>
              <button
                type="button"
                onClick={handleCloseLookup}
                className="rounded-[7px] p-1 text-[var(--qh-ink-muted)] hover:bg-[var(--qh-surface-subtle)]"
              >
                <X size={14} />
              </button>
            </div>
          ) : lookupResult ? (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-num text-sm font-bold text-[var(--qh-ink)]">
                    {lookupResult.word}
                  </span>
                  {lookupResult.phonetic && (
                    <span className="font-mono-num text-xs text-[var(--qh-ink-muted)]">
                      {lookupResult.phonetic}
                    </span>
                  )}
                  {lookupResult.pos && (
                    <span className="rounded-[5px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                      {lookupResult.pos}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savedToDeck}
                    onClick={() => {
                      onSaveToFlashcards(lookupResult);
                      setSavedToDeck(true);
                    }}
                    className={`inline-flex items-center gap-1 rounded-[7px] border px-2 py-1 text-[11px] font-semibold transition ${
                      savedToDeck
                        ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white hover:bg-[var(--qh-accent-hover)]'
                    }`}
                  >
                    <Check size={12} weight="bold" />
                    <span>{savedToDeck ? '已收入闪卡' : '收入生词闪卡'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseLookup}
                    aria-label="关闭划词释义"
                    className="rounded-[7px] p-1 text-[var(--qh-ink-muted)] hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[var(--qh-ink)]">
                {lookupResult.meaning}
              </p>
              {lookupResult.secondaryMeaning && (
                <p className="text-[11.5px] leading-relaxed text-[var(--qh-warn)]">
                  熟词僻义：{lookupResult.secondaryMeaning}
                </p>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};

interface BenchmarkBarProps {
  score: number;
  maxScore: number;
  passLine: number;
  safeLine: number;
}

const BenchmarkProgressBar: React.FC<BenchmarkBarProps> = ({
  score,
  maxScore,
  passLine,
  safeLine,
}) => {
  const safeMax = Math.max(1, maxScore);
  const scorePct = Math.max(0, Math.min(100, (score / safeMax) * 100));
  const passPct = Math.max(0, Math.min(100, (passLine / safeMax) * 100));
  const safeLinePct = Math.max(0, Math.min(100, (safeLine / safeMax) * 100));

  const barColor =
    score >= safeLine
      ? 'bg-[var(--qh-accent)]'
      : score >= passLine
        ? 'bg-[var(--qh-warn)]'
        : 'bg-[var(--qh-danger)]';

  return (
    <div className="space-y-2">
      <div className="relative h-3.5 w-full overflow-visible rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${scorePct}%` }}
        />
        {/* Pass Line Marker */}
        <div
          className="absolute -top-1 -bottom-1 w-0.5 bg-[var(--qh-warn)]"
          style={{ left: `${passPct}%` }}
          title={`南大复试线 ${passLine}`}
        />
        {/* Safe Line Marker */}
        <div
          className="absolute -top-1 -bottom-1 w-0.5 bg-[var(--qh-accent)]"
          style={{ left: `${safeLinePct}%` }}
          title={`南大稳进线 ${safeLine}`}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--qh-ink-secondary)]">
        <span className="font-mono-num">0 分</span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 font-mono-num">
            <span className="inline-block h-2 w-2 rounded-full bg-[var(--qh-warn)]" />
            复试线 {passLine}
          </span>
          <span className="inline-flex items-center gap-1 font-mono-num">
            <span className="inline-block h-2 w-2 rounded-full bg-[var(--qh-accent)]" />
            稳进线 {safeLine}
          </span>
        </div>
        <span className="font-mono-num">{maxScore} 分</span>
      </div>
    </div>
  );
};

export const FullMockExamModal: React.FC<FullMockExamModalProps> = ({
  customPaper = null,
  onCloseCustomPaper,
}) => {
  const {
    state,
    theme,
    platform,
    activeFullMock: storeActiveFullMock,
    lastFullMockGradedAnswers: storeGradedAnswers,
    isGrading: storeIsGrading,
    startFullMockExam,
    updateFullMockDraft,
    discardFullMockDraft,
    commandPaletteOpen,
    examLock,
    pushToast,
    closeFullMockExam,
    submitFullMockExam,
    lookupReadingWord,
    saveWordLookupToFlashcards,
  } = useStudyStore();

  const isCustomMode = Boolean(customPaper && !storeActiveFullMock);
  const activeFullMock = storeActiveFullMock ?? customPaper ?? null;

  const [customDraft, setCustomDraft] = useState<FullMockDraft | null>(() =>
    customPaper ? createMockDraft(customPaper, state.profileMode) : null
  );
  const [customIsGrading, setCustomIsGrading] = useState(false);
  const [customSubmittedReport, setCustomSubmittedReport] =
    useState<FullMockExamReport | null>(null);
  const [customGradedAnswers, setCustomGradedAnswers] = useState<
    Record<string, AnswerRecord>
  >({});
  const [submittedTimingSec, setSubmittedTimingSec] = useState<
    Record<string, number>
  >({});
  const [liveCurrentQuestionSec, setLiveCurrentQuestionSec] = useState(0);

  const isMac = platform === 'darwin';
  const pasteShortcut = isMac ? '⌘V' : 'Ctrl+V';
  const needsMultimodalSetup =
    state.aiConfig.provider === 'builtin' ||
    !state.aiConfig.enableMultimodalGrading;

  const draft = isCustomMode ? customDraft : state.fullMockDraft;
  const isGrading = isCustomMode ? customIsGrading : storeIsGrading;
  const lastFullMockGradedAnswers = isCustomMode
    ? customGradedAnswers
    : storeGradedAnswers;
  const [now, setNow] = useState(Date.now);
  const currentIdx = draft?.currentIdx ?? 0;
  const draftAnswers = draft?.answers ?? {};
  const draftImages = draft?.images ?? {};
  const flaggedIds = useMemo(() => new Set(draft?.flaggedIds), [draft?.flaggedIds]);
  const isPaused = Boolean(draft && 'pausedMs' in draft.clock);
  const remainingSeconds = draft ? Math.ceil(remainingMockMs(draft, now) / 1000) : 0;
  const expired = Boolean(draft && !remainingSeconds);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const updateDraft = useCallback(
    (update: (prev: FullMockDraft) => FullMockDraft) => {
      if (!activeFullMock) return;
      if (isCustomMode) {
        setCustomDraft((prev) => (prev ? update(prev) : prev));
        return;
      }
      updateFullMockDraft(activeFullMock.id, update);
    },
    [activeFullMock, isCustomMode, updateFullMockDraft]
  );
  const setCurrentIdx = (index: number) => updateDraft((prev) => ({ ...prev, currentIdx: index }));
  const setDraftImages = useCallback((update: (images: FullMockDraft['images']) => FullMockDraft['images']) => {
    updateDraft((prev) => ({ ...prev, images: update(prev.images) }));
  }, [updateDraft]);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const submittedReport = isCustomMode
    ? customSubmittedReport
    : draft
      ? null
      : state.fullMockReports[0];
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong'>('all');

  const handleCloseModal = useCallback(() => {
    if (isCustomMode) {
      onCloseCustomPaper?.();
      return;
    }
    closeFullMockExam();
  }, [closeFullMockExam, isCustomMode, onCloseCustomPaper]);

  const handleDiscardModalDraft = useCallback(() => {
    if (isCustomMode) {
      if (
        customDraft &&
        !window.confirm(
          `确定放弃《${customDraft.paper.title}》吗？全部答案、图片和标记将被清除，不计成绩。`
        )
      ) {
        return;
      }
      setCustomDraft(null);
      onCloseCustomPaper?.();
      return;
    }
    discardFullMockDraft();
  }, [customDraft, discardFullMockDraft, isCustomMode, onCloseCustomPaper]);

  useEffect(() => {
    if (commandPaletteOpen || examLock.active || isGrading) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (submittedReport) handleCloseModal();
      else if (confirmSubmitOpen) setConfirmSubmitOpen(false);
      else setConfirmExitOpen((open) => !open);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commandPaletteOpen, confirmSubmitOpen, examLock.active, handleCloseModal, isGrading, submittedReport]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pasteTimerRef = useRef<number | null>(null);
  const questionTimeMsRef = useRef<Record<string, number>>({});
  const trackedQuestionIdRef = useRef<string | null>(null);
  const segmentStartMsRef = useRef<number | null>(null);

  const flushQuestionTiming = useCallback(
    (nowMs = Date.now()): Record<string, number> => {
      const qId = trackedQuestionIdRef.current;
      const startedMs = segmentStartMsRef.current;
      if (qId && startedMs !== null) {
        const deltaMs = Math.max(0, nowMs - startedMs);
        questionTimeMsRef.current[qId] =
          (questionTimeMsRef.current[qId] ?? 0) + deltaMs;
        segmentStartMsRef.current = null;
      }
      return msRecordToSecondsRecord(questionTimeMsRef.current);
    },
    []
  );

  // Reset per-question timer maps when switching to a brand-new paper id
  useEffect(() => {
    questionTimeMsRef.current = {};
    trackedQuestionIdRef.current = null;
    segmentStartMsRef.current = null;
    setLiveCurrentQuestionSec(0);
    setSubmittedTimingSec({});
  }, [activeFullMock?.id]);

  // Track real per-question dwell time across question switches, pauses, and page visibility changes
  useEffect(() => {
    flushQuestionTiming(Date.now());
    if (
      !activeFullMock ||
      submittedReport ||
      isPaused ||
      expired ||
      isGrading
    ) {
      trackedQuestionIdRef.current = null;
      segmentStartMsRef.current = null;
      return;
    }

    const activeQ =
      activeFullMock.questions[currentIdx] ?? activeFullMock.questions[0];
    if (!activeQ) {
      trackedQuestionIdRef.current = null;
      segmentStartMsRef.current = null;
      return;
    }

    trackedQuestionIdRef.current = activeQ.id;
    const isHidden =
      typeof document !== 'undefined' && document.visibilityState === 'hidden';
    segmentStartMsRef.current = isHidden ? null : Date.now();
    setLiveCurrentQuestionSec(
      Math.round((questionTimeMsRef.current[activeQ.id] ?? 0) / 1000)
    );

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushQuestionTiming(Date.now());
      } else if (
        trackedQuestionIdRef.current &&
        segmentStartMsRef.current === null
      ) {
        segmentStartMsRef.current = Date.now();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushQuestionTiming(Date.now());
    };
  }, [
    activeFullMock?.id,
    currentIdx,
    submittedReport,
    isPaused,
    expired,
    isGrading,
    flushQuestionTiming,
  ]);

  const fourSubjectSummary = useMemo(
    () => computeFourSubjectRadarSummary(state.fullMockReports),
    [state.fullMockReports]
  );


  // Clear paste notice timer on unmount
  useEffect(() => {
    return () => {
      if (pasteTimerRef.current !== null) {
        window.clearTimeout(pasteTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!activeFullMock || submittedReport || isPaused || expired || isGrading) return;
    const timer = window.setInterval(() => {
      const nowMs = Date.now();
      setNow(nowMs);
      const qId = trackedQuestionIdRef.current;
      if (qId) {
        const baseMs = questionTimeMsRef.current[qId] ?? 0;
        const deltaMs =
          segmentStartMsRef.current !== null
            ? Math.max(0, nowMs - segmentStartMsRef.current)
            : 0;
        setLiveCurrentQuestionSec(Math.round((baseMs + deltaMs) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeFullMock, submittedReport, isPaused, expired, isGrading]);

  const currentQuestion: Question | undefined = activeFullMock
    ? activeFullMock.questions[currentIdx] ?? activeFullMock.questions[0]
    : undefined;

  const isSubjectiveCurrent = Boolean(
    activeFullMock &&
      !submittedReport && !expired && !isGrading && !isPaused &&
      currentQuestion &&
      (currentQuestion.type === 'short_answer' ||
        currentQuestion.type === 'feynman')
  );

  // Map question id -> index & section lookup
  const questionIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!activeFullMock) return map;
    activeFullMock.questions.forEach((q, idx) => map.set(q.id, idx));
    return map;
  }, [activeFullMock]);

  const activeSection = useMemo(() => {
    if (!activeFullMock || !currentQuestion) return null;
    return (
      activeFullMock.sections.find((sec) =>
        sec.questionIds.includes(currentQuestion.id)
      ) ?? activeFullMock.sections[0] ?? null
    );
  }, [activeFullMock, currentQuestion]);

  const isQuestionAnswered = useCallback(
    (qId: string): boolean => {
      if (draftImages[qId]?.dataUrl) return true;
      const val = draftAnswers[qId];
      if (Array.isArray(val)) return val.length > 0;
      return typeof val === 'string' && val.trim().length > 0;
    },
    [draftAnswers, draftImages]
  );

  const answeredCount = useMemo(() => {
    if (!activeFullMock) return 0;
    return activeFullMock.questions.filter((q) => isQuestionAnswered(q.id))
      .length;
  }, [activeFullMock, isQuestionAnswered]);

  const attachScratchImage = useCallback(
    (questionId: string, file: File, source: 'upload' | 'paste') => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        const now = new Date();
        const stamp = `${String(now.getHours()).padStart(2, '0')}${String(
          now.getMinutes()
        ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
        const fileName =
          source === 'paste'
            ? `演草纸截图_${stamp}.png`
            : file.name || `演草纸照片_${stamp}.png`;

        setDraftImages((prev) => ({
          ...prev,
          [questionId]: { dataUrl, fileName, source },
        }));

        if (source === 'paste') {
          setPasteNotice(
            `已通过 ${pasteShortcut} 粘贴演草纸截图。建议同时填写文字答案。`
          );
          if (pasteTimerRef.current !== null) {
            window.clearTimeout(pasteTimerRef.current);
          }
          pasteTimerRef.current = window.setTimeout(() => {
            setPasteNotice(null);
          }, 4200);
        }
      };
      reader.readAsDataURL(file);
    },
    [pasteShortcut, setDraftImages]
  );

  const attachScratchpadCanvasPng = useCallback(
    (questionId: string, dataUrl: string) => {
      if (!dataUrl) return;
      const now = new Date();
      const stamp = `${String(now.getHours()).padStart(2, '0')}${String(
        now.getMinutes()
      ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      setDraftImages((prev) => ({
        ...prev,
        [questionId]: {
          dataUrl,
          fileName: `演草纸画板_${stamp}.png`,
          source: 'scratchpad',
        },
      }));
      setPasteNotice('已将演草纸附入本题。建议同时填写文字答案。');
      if (pasteTimerRef.current !== null) {
        window.clearTimeout(pasteTimerRef.current);
      }
      pasteTimerRef.current = window.setTimeout(() => {
        setPasteNotice(null);
      }, 4200);
    },
    [setDraftImages]
  );

  // Global Ctrl+V / Cmd+V scratch-paper image paste listener for subjective questions
  useEffect(() => {
    if (!isSubjectiveCurrent || !currentQuestion) return;
    const handleWindowPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            attachScratchImage(currentQuestion.id, blob, 'paste');
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [attachScratchImage, currentQuestion, isSubjectiveCurrent]);

  const handleContainerPaste = useCallback(
    (questionId: string, e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            attachScratchImage(questionId, blob, 'paste');
            return;
          }
        }
      }
    },
    [attachScratchImage]
  );

  const setAnswer = (qId: string, answer: string | string[]) =>
    updateDraft((prev) => ({ ...prev, answers: { ...prev.answers, [qId]: answer } }));

  const handleToggleMulti = (qId: string, letter: string) => {
    const selected = draftAnswers[qId];
    const current = Array.isArray(selected) ? selected : [];
    setAnswer(qId, current.includes(letter)
      ? current.filter((item) => item !== letter)
      : [...current, letter].sort());
  };

  const handleToggleFlag = (qId: string) => {
    updateDraft((prev) => ({
      ...prev,
      flaggedIds: prev.flaggedIds.includes(qId)
        ? prev.flaggedIds.filter((id) => id !== qId)
        : [...prev.flaggedIds, qId],
    }));
  };

  const handleSubmitExam = async () => {
    if (!activeFullMock || !draft || isGrading) return;
    setConfirmSubmitOpen(false);
    const finalTimingSec = flushQuestionTiming(Date.now());
    setSubmittedTimingSec(finalTimingSec);

    const totalSeconds = activeFullMock.durationMinutes * 60;
    const usedSeconds = Math.max(60, totalSeconds - remainingMockMs(draft) / 1000);
    const durationUsedMinutes = Math.max(1, Math.round(usedSeconds / 60));

    const payload: QuizSubmissionInput = {};
    for (const q of activeFullMock.questions) {
      payload[q.id] = {
        userAnswer: draftAnswers[q.id] ?? (q.type === 'multi' ? [] : ''),
        imageDataUrl: draftImages[q.id]?.dataUrl,
      };
    }

    if (isCustomMode) {
      setCustomIsGrading(true);
      try {
        const normalizedInputs: Record<
          string,
          { userAnswer: string | string[]; imageDataUrl?: string }
        > = {};
        for (const q of activeFullMock.questions) {
          normalizedInputs[q.id] = {
            userAnswer: payload[q.id]?.userAnswer ?? '',
            imageDataUrl: payload[q.id]?.imageDataUrl,
          };
        }
        const passPct = Math.round(
          (activeFullMock.passLine / Math.max(1, activeFullMock.maxScore)) * 100
        );
        const gradingSummary = await gradeQuizWithAi(
          activeFullMock.questions,
          normalizedInputs,
          state.aiConfig,
          passPct
        );
        const report = buildFullMockExamReport(
          activeFullMock,
          gradingSummary.answers,
          state.nodes,
          durationUsedMinutes
        );
        setCustomGradedAnswers(gradingSummary.answers);
        setCustomSubmittedReport({
          ...report,
          questionTimeSpentSec: finalTimingSec,
        });
        setCustomDraft(null);
        pushToast({
          kind:
            report.scaledScore >= report.safeLine
              ? 'success'
              : report.scaledScore >= report.passLine
                ? 'info'
                : 'warning',
          title: `仿真套卷折算得分：${report.scaledScore} / ${report.maxScore}`,
          detail: '已生成南大目标线对照与考场单题耗时热力体检报告。',
        });
      } catch {
        pushToast({
          kind: 'warning',
          title: '本次交卷未完成',
          detail: '请确认当前考卷后重试。',
        });
      } finally {
        setCustomIsGrading(false);
      }
      return;
    }

    try {
      await submitFullMockExam(payload, durationUsedMinutes);
    } catch {
      pushToast({ kind: 'warning', title: '本次交卷未完成', detail: '请确认当前考卷后重试。' });
    }
  };

  if (!activeFullMock) return null;

  const totalQuestions = activeFullMock.questions.length;
  const unansweredCount = totalQuestions - answeredCount;
  const subjectMeta = SUBJECT_MODAL_META[activeFullMock.subject];
  const isLowTime = remainingSeconds <= 30 * 60 && remainingSeconds > 10 * 60;
  const isCriticalTime = remainingSeconds <= 10 * 60;
  const hasSplitPassage = Boolean(!submittedReport && currentQuestion?.passage);

  // ============================================================================
  // Render Fullscreen 3-Hour Exam Hall Overlay
  // ============================================================================
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeFullMock.title}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[var(--qh-canvas)] text-[var(--qh-ink)]"
    >
      {/* Deep Forest Exam Hall Header Strip */}
      <header className="shrink-0 border-b border-[#1E4033] bg-[#0F261E] px-4 py-3 text-[#EBF3EF] sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          {/* Left: Subject Identity + Title */}
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#2EA87B]/40 bg-[#183C2F] text-[#5AD4A4]">
              {subjectMeta.renderIcon(20)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#2EA87B]/40 bg-[#173A2D] px-2.5 py-0.5 text-[11px] font-semibold text-[#6EE2B6] whitespace-nowrap">
                  <GraduationCap size={12} weight="fill" />
                  <span className="font-mono-num">
                    {subjectMeta.dayLabel} · {subjectMeta.window} · 南大生物学仿真场
                  </span>
                </span>
                <span className="font-mono-num hidden rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] text-[#B8CEC4] md:inline-flex">
                  复试线 {activeFullMock.passLine} / 稳进线 {activeFullMock.safeLine}
                </span>
              </div>
              <h1 className="mt-0.5 truncate text-sm font-semibold tracking-tight text-white sm:text-base">
                {activeFullMock.title}
              </h1>
            </div>
          </div>

          {/* Right: Live 180:00 Countdown + Scratchpad + Progress + Submit / Exit */}
          <div className="flex flex-wrap items-center gap-2.5">
            {!submittedReport && (
              <>
                <button
                  type="button"
                  onClick={() => setScratchpadOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-medium transition ${
                    scratchpadOpen
                      ? 'border-[#5AD4A4] bg-[#1F4A3A] text-[#A8F1D2]'
                      : 'border-[#2B5646] bg-[#16342A] text-[#CFE2D9] hover:border-[#3F7A63] hover:text-white'
                  }`}
                >
                  <NotePencil size={15} weight="duotone" className="text-[#5AD4A4]" />
                  <span>{scratchpadOpen ? '收起演草纸' : '演草纸画板'}</span>
                </button>
                <div
                  className={`inline-flex items-center gap-2 rounded-[10px] border px-3 py-1.5 ${
                    isCriticalTime
                      ? 'border-[#EB6464]/60 bg-[#3B1818] text-[#FCA5A5]'
                      : isLowTime
                        ? 'border-[#E2A13B]/55 bg-[#362610] text-[#FCD38D]'
                        : 'border-[#2B5646] bg-[#16342A] text-[#EBF3EF]'
                  }`}
                >
                  <ClockCountdown
                    size={16}
                    weight="duotone"
                    className={
                      isCriticalTime
                        ? 'animate-pulse text-[#F87171]'
                        : isLowTime
                          ? 'text-[#F0B759]'
                          : 'text-[#5AD4A4]'
                    }
                  />
                  <span className="text-[11px] text-[#A6BDB2]">倒计时</span>
                  <span className="font-mono-num text-sm font-bold tracking-wider">
                    {formatCountdown(remainingSeconds)}
                  </span>
                  <button
                    type="button"
                    disabled={expired || isGrading}
                    onClick={() => {
                      const time = Date.now();
                      setNow(time);
                      updateDraft((prev) => toggleMockClock(prev, time));
                    }}
                    title={isPaused ? '继续计时' : '暂停计时'}
                    aria-label={isPaused ? '继续计时' : '暂停计时'}
                    className="ml-0.5 rounded-[6px] border border-white/15 bg-white/10 p-1 text-white/85 transition hover:bg-white/20"
                  >
                    {isPaused ? (
                      <Play size={11} weight="fill" />
                    ) : (
                      <Pause size={11} weight="fill" />
                    )}
                  </button>
                </div>

                <span className="font-mono-num hidden items-center gap-1.5 rounded-[10px] border border-[#2B5646] bg-[#16342A] px-3 py-1.5 text-xs font-medium text-[#CFE2D9] sm:inline-flex">
                  <ListChecks size={15} weight="duotone" className="text-[#5AD4A4]" />
                  <span>
                    已答 {answeredCount} / {totalQuestions}
                  </span>
                </span>

                <button
                  type="button"
                  disabled={isGrading}
                  onClick={() => {
                    setConfirmExitOpen(false);
                    if (unansweredCount > 0) {
                      setConfirmSubmitOpen(true);
                    } else {
                      void handleSubmitExam();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#2EA87B] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#3BBD8D] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-65 sm:text-sm"
                >
                  {isGrading ? (
                    <>
                      <ArrowsClockwise size={15} className="animate-spin" />
                      <span>批改评卷中...</span>
                    </>
                  ) : (
                    <>
                      <FlagCheckered size={15} weight="fill" />
                      <span>交卷并对照南大线</span>
                    </>
                  )}
                </button>
              </>
            )}

            <button
              type="button"
              disabled={isGrading}
              onClick={() => {
                if (submittedReport) {
                  handleCloseModal();
                } else {
                  setConfirmSubmitOpen(false);
                  setConfirmExitOpen(true);
                }
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-[#EBF3EF] transition hover:bg-white/20 disabled:opacity-50"
            >
              <X size={14} weight="bold" />
              <span>{submittedReport ? '返回测评中心' : '退出考场'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Section Navigator Pills Strip (Exam Mode) */}
      {!submittedReport && (
        <div className="shrink-0 border-b border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2.5 sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {activeFullMock.sections.map((sec, sIdx) => {
                const isCurrentSec = activeSection?.id === sec.id;
                const secAnswered = sec.questionIds.filter((id) =>
                  isQuestionAnswered(id)
                ).length;
                const firstQIdx =
                  questionIndexMap.get(sec.questionIds[0]) ?? 0;

                return (
                  <button
                    key={sec.id}
                    disabled={isPaused || expired || isGrading}
                    type="button"
                    onClick={() => setCurrentIdx(firstQIdx)}
                    className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition active:scale-[0.98] ${
                      isCurrentSec
                        ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                    }`}
                  >
                    <span>
                      {sec.label.trim().startsWith('第')
                        ? sec.label
                        : `第 ${sIdx + 1} 部分 · ${sec.label}`}
                    </span>
                    <span
                      className={`font-mono-num rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold ${
                        isCurrentSec
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-muted)]'
                      }`}
                    >
                      {secAnswered}/{sec.questionIds.length} · {sec.weightPoints}分
                    </span>
                  </button>
                );
              })}
            </div>

            {expired ? (
              <span className="text-xs font-semibold text-[var(--qh-danger)]">时间到，答案已锁定，请交卷。</span>
            ) : isPaused ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-warn)]">
                <Pause size={12} weight="fill" />
                <span>计时已暂停，点击继续计时后作答</span>
              </span>
            ) : (
              <span className="text-xs text-[var(--qh-ink-secondary)]">自动保存作答 · 刷新后仍计时</span>
            )}
          </div>
        </div>
      )}

      {/* Inline Confirm Banners (Submit / Exit) */}
      {confirmSubmitOpen && !submittedReport && (
        <div className="shrink-0 border-b border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-4 py-2.5 sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--qh-warn)]">
              <Warning size={16} weight="fill" className="shrink-0" />
              <span>
                当前仍有{' '}
                <strong className="font-mono-num">{unansweredCount}</strong>{' '}
                道题未作答，确认立即交卷并生成南京大学生物学目标分数线对照诊断报告吗？
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]"
              >
                继续作答
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitExam()}
                className="rounded-[8px] bg-[var(--qh-accent)] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[var(--qh-accent-hover)]"
              >
                确认交卷评阅
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmExitOpen && !submittedReport && (
        <div className="shrink-0 border-b border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-4 py-2.5 sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--qh-danger)]">
              <WarningCircle size={16} weight="fill" className="shrink-0" />
              <span>
                退出会保存答卷并暂停计时，可在测评中心继续。放弃本卷会清除答案，不计成绩。
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(false)}
                className="rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1 text-xs font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]"
              >
                留在考场
              </button>
              <button
                type="button"
                onClick={handleDiscardModalDraft}
                className="rounded-[8px] px-2 py-1 text-xs font-semibold text-[var(--qh-danger)] hover:underline"
              >
                放弃本卷
              </button>
              <button
                type="button"
                onClick={handleCloseModal}
                className="rounded-[8px] bg-[var(--qh-accent)] px-3 py-1 text-xs font-semibold text-white hover:opacity-90"
              >
                保存并确认退出考场
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* Main Scrollable Content Area                                         */}
      {/* ==================================================================== */}
      <main inert={isGrading || expired || isPaused} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-5">
        <div className="mx-auto max-w-[1440px]">
          {submittedReport ? (
            /* ============================================================== */
            /* POST-SUBMIT: Instant NJU Biology Benchmark Diagnostic Report   */
            /* ============================================================== */
            <div className="space-y-6 pb-8">
              {/* Hero Score & NJU Target Gap Card */}
              <section className="qh-card overflow-hidden">
                <div className="border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                        {subjectMeta.renderIcon(14)}
                        <span>
                          {subjectMeta.shortTitle} · {subjectMeta.dayLabel} · 南大生物学目标线诊断
                        </span>
                      </span>
                      <span className="font-mono-num text-xs text-[var(--qh-ink-muted)]">
                        实考耗时 {submittedReport.durationUsedMinutes} /{' '}
                        {activeFullMock.durationMinutes} 分钟
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${
                        submittedReport.scaledScore >= submittedReport.safeLine
                          ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                          : submittedReport.scaledScore >= submittedReport.passLine
                            ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                            : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                      }`}
                    >
                      {submittedReport.scaledScore >= submittedReport.safeLine ? (
                        <>
                          <Trophy size={13} weight="fill" />
                          <span>已达南大稳进线</span>
                        </>
                      ) : submittedReport.scaledScore >= submittedReport.passLine ? (
                        <>
                          <CheckCircle size={13} weight="fill" />
                          <span>已过复试线 · 冲刺稳进线</span>
                        </>
                      ) : (
                        <>
                          <Target size={13} weight="fill" />
                          <span>暂未过复试线 · 聚焦高 ROI 提分</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12 lg:items-center">
                  {/* Left: Scaled Score Readout */}
                  <div className="space-y-2 lg:col-span-4">
                    <div className="text-xs font-medium text-[var(--qh-ink-secondary)]">
                      本场折算总分（满分 {submittedReport.maxScore} 分）
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono-num text-5xl font-bold tracking-tight text-[var(--qh-ink)]">
                        {submittedReport.scaledScore}
                      </span>
                      <span className="font-mono-num text-base font-medium text-[var(--qh-ink-muted)]">
                        / {submittedReport.maxScore}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                      <span
                        className={`font-mono-num rounded-full border px-2.5 py-0.5 font-semibold ${
                          submittedReport.scaledScore >= submittedReport.passLine
                            ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                            : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                        }`}
                      >
                        较复试线{' '}
                        {submittedReport.scaledScore - submittedReport.passLine >= 0
                          ? `+${(
                              submittedReport.scaledScore -
                              submittedReport.passLine
                            ).toFixed(1)}`
                          : (
                              submittedReport.scaledScore -
                              submittedReport.passLine
                            ).toFixed(1)}
                      </span>
                      <span
                        className={`font-mono-num rounded-full border px-2.5 py-0.5 font-semibold ${
                          submittedReport.scaledScore >= submittedReport.safeLine
                            ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                            : 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                        }`}
                      >
                        较稳进线{' '}
                        {submittedReport.scaledScore - submittedReport.safeLine >= 0
                          ? `+${(
                              submittedReport.scaledScore -
                              submittedReport.safeLine
                            ).toFixed(1)}`
                          : (
                              submittedReport.scaledScore -
                              submittedReport.safeLine
                            ).toFixed(1)}
                      </span>
                    </div>
                  </div>

                  {/* Right: Horizontal Benchmark Progress + Gap Summary */}
                  <div className="space-y-4 lg:col-span-8">
                    <BenchmarkProgressBar
                      score={submittedReport.scaledScore}
                      maxScore={submittedReport.maxScore}
                      passLine={submittedReport.passLine}
                      safeLine={submittedReport.safeLine}
                    />
                    <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-4 py-3 text-xs leading-relaxed text-[var(--qh-ink)]">
                      <div className="mb-1 flex items-center gap-1.5 font-semibold text-[var(--qh-accent-ink)]">
                        <Sparkle size={14} weight="fill" />
                        <span>南京大学生物学初试差距诊断（总分参考 {NJU_BIOLOGY_BENCHMARKS.overall.label}）</span>
                      </div>
                      <p className="text-[var(--qh-ink-secondary)]">
                        <MathText text={submittedReport.njuGapSummary} />
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] pt-2.5 text-[11px] text-[var(--qh-ink-secondary)]">
                        <span className="font-mono-num">
                          已同步四科 500 分录线雷达：已完成{' '}
                          <strong className="text-[var(--qh-ink)]">
                            {fourSubjectSummary.completedSubjectCount} / 4
                          </strong>{' '}
                          科 · 实测累计{' '}
                          <strong className="text-[var(--qh-ink)]">
                            {fourSubjectSummary.compositeTotal}
                          </strong>{' '}
                          / {fourSubjectSummary.maxTotal} 分
                        </span>
                        {fourSubjectSummary.highestRoiSubject && (
                          <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 font-semibold text-[var(--qh-accent-ink)]">
                            10h 最高 ROI：{fourSubjectSummary.highestRoiSubject.shortTitle}（预计 +
                            {fourSubjectSummary.highestRoiSubject.estimated10hGain} 分）
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Section Scores + Top-3 ROI Topics */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Per-section score breakdown */}
                <section className="qh-card p-5 lg:col-span-7">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--qh-ink)]">
                      <ChartBar
                        size={17}
                        weight="duotone"
                        className="text-[var(--qh-accent)]"
                      />
                      <span>各大题得分折算与正确率</span>
                    </h2>
                    <span className="font-mono-num text-xs text-[var(--qh-ink-muted)]">
                      共 {submittedReport.sectionScores.length} 大模块
                    </span>
                  </div>

                  <div className="space-y-3.5">
                    {submittedReport.sectionScores.map((sec) => {
                      const pct = Math.max(0, Math.min(100, sec.accuracy));
                      const tone =
                        pct >= 75
                          ? 'bg-[var(--qh-accent)]'
                          : pct >= 55
                            ? 'bg-[var(--qh-warn)]'
                            : 'bg-[var(--qh-danger)]';
                      return (
                        <div
                          key={sec.label}
                          className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[var(--qh-ink)]">
                              {sec.label}
                            </span>
                            <div className="flex items-center gap-2.5 font-mono-num">
                              <span className="font-semibold text-[var(--qh-ink)]">
                                {sec.earned} / {sec.total} 分
                              </span>
                              <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] text-[var(--qh-ink-secondary)]">
                                得分率 {pct}%
                              </span>
                            </div>
                          </div>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle)]">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${tone}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Top-3 ROI Topics */}
                <section className="qh-card flex flex-col justify-between p-5 lg:col-span-5">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--qh-ink)]">
                      <TrendUp
                        size={17}
                        weight="duotone"
                        className="text-[var(--qh-accent)]"
                      />
                      <span>Top-3 高 ROI 提分靶点</span>
                    </h2>
                    <p className="mt-1 text-xs text-[var(--qh-ink-secondary)]">
                      已自动同步错题本与 FSRS 记忆稳定度，优先回刷以下失分最集中的考点可最快拉升至南大稳进线：
                    </p>

                    <div className="mt-4 space-y-2.5">
                      {submittedReport.topRoiTopics.length > 0 ? (
                        submittedReport.topRoiTopics.map((topic, idx) => (
                          <div
                            key={`${topic}-${idx}`}
                            className="flex items-start gap-3 rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-3"
                          >
                            <span className="font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--qh-accent)] text-[11px] font-bold text-white">
                              {idx + 1}
                            </span>
                            <div className="text-xs font-medium leading-relaxed text-[var(--qh-ink)]">
                              <MathText text={topic} />
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-4 text-xs text-[var(--qh-accent-ink)]">
                          本场全题模块表现均衡稳定，建议继续保持计时演练与限时手感。
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--qh-border)] pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        if (isCustomMode && customPaper) {
                          questionTimeMsRef.current = {};
                          trackedQuestionIdRef.current = null;
                          segmentStartMsRef.current = null;
                          setLiveCurrentQuestionSec(0);
                          setSubmittedTimingSec({});
                          setCustomGradedAnswers({});
                          setCustomSubmittedReport(null);
                          setCustomDraft(
                            createMockDraft(customPaper, state.profileMode)
                          );
                        } else {
                          startFullMockExam(activeFullMock.subject);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-surface-subtle)]"
                    >
                      <ArrowsClockwise size={14} weight="bold" />
                      <span>
                        {isCustomMode ? '重刷本套仿真卷' : '再组一套同科 3h 模拟卷'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseModal}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                    >
                      <CheckCircle size={15} weight="fill" />
                      <span>完成复盘，返回测评中心</span>
                    </button>
                  </div>
                </section>
              </div>

              {/* Per-Question Timing Heatmap & Blackhole Diagnostic Report */}
              <ExamTimingReportCard
                questions={activeFullMock.questions}
                timeSpentById={
                  submittedReport.questionTimeSpentSec ?? submittedTimingSec
                }
                answers={lastFullMockGradedAnswers}
                title={`全真考场单题耗时热力图体检 · ${activeFullMock.title}`}
              />

              {/* Per-Question Detailed Grading Review */}
              <section className="qh-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--qh-ink)]">
                    <Exam
                      size={17}
                      weight="duotone"
                      className="text-[var(--qh-accent)]"
                    />
                    <span>逐题评分、演草纸步骤反馈与标准解析</span>
                  </h2>
                  <div className="inline-flex items-center gap-1 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-0.5">
                    <button
                      type="button"
                      onClick={() => setReviewFilter('all')}
                      className={`rounded-[7px] px-3 py-1 text-xs font-medium transition ${
                        reviewFilter === 'all'
                          ? 'bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-xs'
                          : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                      }`}
                    >
                      全部题目 ({totalQuestions})
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewFilter('wrong')}
                      className={`rounded-[7px] px-3 py-1 text-xs font-medium transition ${
                        reviewFilter === 'wrong'
                          ? 'bg-[var(--qh-surface)] text-[var(--qh-danger)] shadow-xs'
                          : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                      }`}
                    >
                      仅看失分题 (
                      {
                        activeFullMock.questions.filter((q) => {
                          const rec = lastFullMockGradedAnswers[q.id];
                          return !rec || !rec.isCorrect || rec.score < 85;
                        }).length
                      }
                      )
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {activeFullMock.questions.map((q, idx) => {
                    const rec = lastFullMockGradedAnswers[q.id];
                    const isPass = Boolean(rec?.isCorrect && (rec?.score ?? 0) >= 85);
                    if (reviewFilter === 'wrong' && isPass) return null;
                    const sec = activeFullMock.sections.find((s) =>
                      s.questionIds.includes(q.id)
                    );

                    return (
                      <div
                        key={q.id}
                        className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num rounded-[6px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-xs font-semibold text-[var(--qh-ink)]">
                              Q{idx + 1}
                            </span>
                            {sec && (
                              <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                                {sec.label}
                              </span>
                            )}
                            <span className="text-[11px] text-[var(--qh-ink-muted)]">
                              {getSubjectQuestionTypeLabel(
                                activeFullMock.subject,
                                q.type
                              )}
                            </span>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-num text-xs font-semibold ${
                              rec?.isCorrect
                                ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                                : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                            }`}
                          >
                            {rec?.isCorrect ? (
                              <CheckCircle size={13} weight="fill" />
                            ) : (
                              <XCircle size={13} weight="fill" />
                            )}
                            <span>{rec ? `${rec.score} / 100` : '未评阅'}</span>
                          </span>
                        </div>

                        <div className="text-sm font-medium leading-relaxed text-[var(--qh-ink)]">
                          <MathText text={q.prompt} />
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 text-xs md:grid-cols-2">
                          <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3">
                            <div className="text-[11px] font-semibold text-[var(--qh-ink-muted)]">
                              你的作答
                            </div>
                            <div className="mt-1 whitespace-pre-wrap leading-relaxed text-[var(--qh-ink)]">
                              <MathText
                                text={formatAnswerDisplay(rec?.userAnswer)}
                              />
                            </div>
                            {rec?.imageDataUrl && (
                              <img
                                src={rec.imageDataUrl}
                                alt="演草纸作答照片"
                                className="mt-2 max-h-32 rounded-[8px] border border-[var(--qh-border)] object-contain"
                              />
                            )}
                          </div>

                          <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-3">
                            <div className="text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                              标准答案
                            </div>
                            <div className="mt-1 whitespace-pre-wrap leading-relaxed text-[var(--qh-ink)]">
                              <MathText
                                text={formatAnswerDisplay(q.correctAnswer)}
                              />
                            </div>
                          </div>
                        </div>

                        {rec?.aiFeedback && (
                          <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                            <span className="font-semibold text-[var(--qh-ink)]">
                              批改点评：
                            </span>
                            <MathText text={rec.aiFeedback} />
                          </div>
                        )}

                        {rec?.bandEstimate && (
                          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                            <span>作文分档评估：{rec.bandEstimate}</span>
                          </div>
                        )}

                        {rec?.stepBreakdown && rec.stepBreakdown.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {rec.stepBreakdown.map((stepLine, rbIdx) => (
                              <span
                                key={rbIdx}
                                className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] text-[var(--qh-ink-secondary)]"
                              >
                                <MathText text={stepLine} />
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--qh-accent-ink)]">
                            <Lightbulb size={13} weight="duotone" />
                            解析：
                          </span>{' '}
                          <MathText text={q.explanation} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          ) : currentQuestion ? (
            /* ============================================================== */
            /* EXAM TAKING MODE (Split-View Reading OR Math/Standard + Map)   */
            /* ============================================================== */
            <div
              className={
                hasSplitPassage
                  ? 'grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-start'
                  : 'grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_310px] lg:items-start'
              }
            >
              {/* Left Split Reading Passage when English Reading question is active */}
              {hasSplitPassage && currentQuestion.passage && (
                <div className="lg:sticky lg:top-0 lg:max-h-[calc(100vh-175px)]">
                  <MockPassagePanel
                    passage={currentQuestion.passage}
                    onLookupWord={lookupReadingWord}
                    onSaveToFlashcards={saveWordLookupToFlashcards}
                  />
                </div>
              )}

              {/* Active Question Workspace */}
              <section className="space-y-4 min-w-0">
                <div className="qh-card p-5 sm:p-6">
                  {/* Question Metadata Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--qh-border)] pb-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num rounded-[7px] bg-[var(--qh-accent)] px-2.5 py-0.5 text-xs font-bold text-white">
                        第 {currentIdx + 1} / {totalQuestions} 题
                      </span>
                      {activeSection && (
                        <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                          {activeSection.label}（{activeSection.weightPoints} 分）
                        </span>
                      )}
                      <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                        {getSubjectQuestionTypeLabel(
                          activeFullMock.subject,
                          currentQuestion.type
                        )}
                      </span>
                      <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                        难度 {currentQuestion.difficulty}/5
                      </span>
                      <span
                        data-testid="fullmock-question-timer"
                        className="font-mono-num inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]"
                      >
                        <ClockCountdown
                          size={12}
                          className="text-[var(--qh-accent)]"
                        />
                        <span>本题 {formatCountdown(liveCurrentQuestionSec)}</span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleFlag(currentQuestion.id)}
                      className={`inline-flex items-center gap-1 rounded-[8px] border px-2.5 py-1 text-xs font-medium transition ${
                        flaggedIds.has(currentQuestion.id)
                          ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                          : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-warning-border)] hover:text-[var(--qh-warn)]'
                      }`}
                    >
                      <Flag
                        size={13}
                        weight={flaggedIds.has(currentQuestion.id) ? 'fill' : 'regular'}
                      />
                      <span>
                        {flaggedIds.has(currentQuestion.id) ? '已标记存疑' : '标记存疑'}
                      </span>
                    </button>
                  </div>

                  {/* KaTeX Question Prompt */}
                  <h2 className="mt-5 text-[15.5px] font-semibold leading-relaxed text-[var(--qh-ink)]">
                    <MathText text={currentQuestion.prompt} />
                  </h2>

                  {/* Answer Input Area */}
                  <div className="mt-5">
                    {(currentQuestion.type === 'single' ||
                      currentQuestion.type === 'multi') &&
                    currentQuestion.options ? (
                      <div className="space-y-2.5">
                        {currentQuestion.options.map((opt, optIdx) => {
                          const letter = extractOptionLetter(opt, optIdx);
                          const body = stripOptionPrefix(opt);
                          const val = draftAnswers[currentQuestion.id];
                          const isSelected =
                            currentQuestion.type === 'single'
                              ? val === letter
                              : Array.isArray(val) && val.includes(letter);

                          return (
                            <button
                              key={letter}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() =>
                                currentQuestion.type === 'single'
                                  ? setAnswer(currentQuestion.id, letter)
                                  : handleToggleMulti(currentQuestion.id, letter)
                              }
                              className={`flex w-full items-start gap-3 rounded-[12px] border p-3.5 text-left transition active:scale-[0.995] ${
                                isSelected
                                  ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] ring-1 ring-[var(--qh-accent)]/25'
                                  : 'border-[var(--qh-border)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-surface-elevated)]'
                              }`}
                            >
                              <span
                                className={`font-mono-num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border text-xs font-semibold transition ${
                                  isSelected
                                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                                    : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
                                }`}
                              >
                                {isSelected && currentQuestion.type === 'multi' ? (
                                  <Check size={13} weight="bold" />
                                ) : (
                                  letter
                                )}
                              </span>
                              <span className="text-sm leading-relaxed text-[var(--qh-ink)]">
                                <MathText text={body} />
                              </span>
                            </button>
                          );
                        })}
                        {currentQuestion.type === 'multi' && (
                          <p className="text-xs text-[var(--qh-ink-muted)]">
                            本题为多选题，可勾选多个选项。
                          </p>
                        )}
                      </div>
                    ) : (
                      /* Subjective / Calculation / Translation / Essay + Ctrl+V Scratch-Paper Paste */
                      <div
                        className="space-y-4"
                        onPaste={(e) => handleContainerPaste(currentQuestion.id, e)}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor={`fullmock-ans-${currentQuestion.id}`}
                              className="text-xs font-semibold text-[var(--qh-ink)]"
                            >
                              {subjectMeta.subjectiveLabel}
                            </label>
                            <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                              {typeof draftAnswers[currentQuestion.id] === 'string'
                                ? (draftAnswers[currentQuestion.id] as string).length
                                : 0}{' '}
                              字
                            </span>
                          </div>
                          <textarea
                            id={`fullmock-ans-${currentQuestion.id}`}
                            onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}
                            rows={7}
                            value={
                              typeof draftAnswers[currentQuestion.id] === 'string'
                                ? (draftAnswers[currentQuestion.id] as string)
                                : ''
                            }
                            onChange={(e) =>
                              setAnswer(currentQuestion.id, e.target.value)
                            }
                            placeholder={subjectMeta.getPlaceholder(pasteShortcut)}
                            className="qh-focus-ring w-full resize-y rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-3.5 text-sm leading-relaxed text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)] focus:border-[var(--qh-accent)] focus:bg-[var(--qh-surface)]"
                          />
                        </div>

                        {needsMultimodalSetup && (
                          <div
                            data-multimodal-warning="true"
                            className="flex items-start gap-2 rounded-[10px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3 py-2 text-[11px] leading-relaxed text-[var(--qh-ink)]"
                          >
                            <Warning
                              size={15}
                              weight="fill"
                              className="mt-0.5 shrink-0 text-[var(--qh-warn)]"
                            />
                            <span>
                              <strong className="text-[var(--qh-warn)]">
                                请填写文字答案。
                              </strong>
                              当前只按文字评分，图片会保留，仅交图片会得 0 分。
                            </span>
                          </div>
                        )}

                        {/* Subjective Scratch-Paper Ctrl+V Paste, Canvas & Upload Dropzone */}
                        <div
                          tabIndex={0}
                          onPaste={(e) =>
                            handleContainerPaste(currentQuestion.id, e)
                          }
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            const file = e.dataTransfer.files?.[0];
                            if (file && file.type.startsWith('image/')) {
                              attachScratchImage(currentQuestion.id, file, 'upload');
                            }
                          }}
                          className="qh-focus-ring rounded-[12px] border border-dashed border-[var(--qh-accent-border)] bg-[var(--qh-surface-subtle)] p-4 transition hover:border-[var(--qh-accent)] hover:bg-[var(--qh-accent-tint)]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-start gap-2.5">
                              <Camera
                                size={18}
                                weight="duotone"
                                className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
                              />
                              <div className="space-y-1">
                                <p className="text-xs font-semibold text-[var(--qh-ink)]">
                                  演草纸手写解题区：支持内置画板绘图、拖拽上传，或截图后按{' '}
                                  <kbd className="font-mono-num rounded border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                                    {pasteShortcut}
                                  </kbd>{' '}
                                  粘贴照片
                                </p>
                                <p className="text-[11px] text-[var(--qh-ink-secondary)]">
                                  {!needsMultimodalSetup &&
                                  state.aiConfig.connectionStatus === 'connected'
                                    ? `已连通 ${state.aiConfig.lastVerifiedModel || state.aiConfig.geminiModel || state.aiConfig.openaiModel} 视觉批改，交卷后自动按考研步骤分逐行评分。`
                                    : '图片会随本卷保存。未启用识图时只按文字评分，请同时填写文字答案。'}
                                  {currentQuestion.gradingRubric &&
                                  currentQuestion.gradingRubric.length > 0
                                    ? `（本题含 ${currentQuestion.gradingRubric.length} 项采分点）`
                                    : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setScratchpadOpen((v) => !v)}
                                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition active:scale-[0.98] ${
                                  scratchpadOpen
                                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)]'
                                }`}
                              >
                                <NotePencil size={14} weight="duotone" />
                                <span>{scratchpadOpen ? '收起演草纸画板' : '打开演草纸画板'}</span>
                              </button>
                              <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    attachScratchImage(
                                      currentQuestion.id,
                                      file,
                                      'upload'
                                    );
                                  }
                                  e.target.value = '';
                                }}
                                className="hidden"
                              />
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent-tint)] active:scale-[0.98]"
                              >
                                <Image size={14} weight="duotone" />
                                <span>
                                  {draftImages[currentQuestion.id]
                                    ? '更换演草纸照片'
                                    : '上传演草纸照片'}
                                </span>
                              </button>
                            </div>
                          </div>

                          {pasteNotice && (
                            <div className="mt-2.5 flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1.5 text-[11px] font-medium text-[var(--qh-accent-ink)]">
                              <CheckCircle size={13} weight="fill" />
                              <span>{pasteNotice}</span>
                            </div>
                          )}

                          {draftImages[currentQuestion.id] && (
                            <div className="mt-3 flex items-center justify-between gap-3 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5">
                              <div className="flex min-w-0 items-center gap-3">
                                <img
                                  src={draftImages[currentQuestion.id].dataUrl}
                                  alt="已附卷的演草纸解答"
                                  className="h-14 w-20 shrink-0 rounded-[7px] border border-[var(--qh-border)] object-cover"
                                />
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-semibold text-[var(--qh-ink)]">
                                    {draftImages[currentQuestion.id].fileName}
                                  </div>
                                  <div className="text-[11px] text-[var(--qh-ink-muted)]">
                                    {draftImages[currentQuestion.id].source ===
                                    'paste'
                                      ? `剪贴板 ${pasteShortcut} 粘贴就绪`
                                      : draftImages[currentQuestion.id].source ===
                                          'scratchpad'
                                        ? '内置演草纸画板已附卷'
                                        : '本地演草纸照片已附卷'}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftImages((prev) => {
                                    const next = { ...prev };
                                    delete next[currentQuestion.id];
                                    return next;
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-danger)] transition hover:opacity-90"
                              >
                                <Trash size={12} />
                                <span>移除</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Prev / Next Navigation Footer */}
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--qh-border)] pt-4">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx(Math.max(0, currentIdx - 1))}
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-ink)] transition hover:bg-[var(--qh-surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ArrowLeft size={14} weight="bold" />
                      <span>上一题</span>
                    </button>

                    <div className="flex items-center gap-2">
                      {currentIdx < totalQuestions - 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setCurrentIdx(Math.min(totalQuestions - 1, currentIdx + 1))
                          }
                          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
                        >
                          <span>下一题</span>
                          <ArrowRight size={14} weight="bold" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isGrading}
                          onClick={() => {
                            if (unansweredCount > 0) {
                              setConfirmSubmitOpen(true);
                            } else {
                              void handleSubmitExam();
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
                        >
                          <FlagCheckered size={14} weight="fill" />
                          <span>交卷查看南大对照报告</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Built-in Exam Hall Scratchpad Canvas (Math II / NJU Bio / Politics / English Outline) */}
                {scratchpadOpen && (
                  <ScratchpadCanvas
                    theme={theme}
                    isMac={isMac}
                    sheetKey={`${activeFullMock.id}:${currentQuestion.id}`}
                    title="考场内置演草纸画板"
                    subtitle={`${subjectMeta.shortTitle} · 第 ${currentIdx + 1} 题`}
                    captureLabel="截图附入本题步骤批改"
                    onCaptureImage={
                      isSubjectiveCurrent
                        ? (dataUrl) =>
                            attachScratchpadCanvasPng(currentQuestion.id, dataUrl)
                        : undefined
                    }
                    isAttached={
                      draftImages[currentQuestion.id]?.source === 'scratchpad'
                    }
                    onClose={() => setScratchpadOpen(false)}
                    canvasHeightClassName="h-[320px] sm:h-[360px]"
                  />
                )}

                {/* Compact Question Strip below split-view reading right column */}
                {hasSplitPassage && (
                  <div className="qh-card p-4">
                    <div className="mb-2.5 flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--qh-ink)]">
                        快速切题（全卷 {totalQuestions} 题）
                      </span>
                      <span className="font-mono-num text-[var(--qh-ink-muted)]">
                        已答 {answeredCount}/{totalQuestions}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeFullMock.questions.map((q, idx) => {
                        const answered = isQuestionAnswered(q.id);
                        const flagged = flaggedIds.has(q.id);
                        const active = idx === currentIdx;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => setCurrentIdx(idx)}
                            className={`font-mono-num relative h-8 w-8 rounded-[8px] border text-xs font-semibold transition ${
                              active
                                ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs'
                                : answered
                                  ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                                  : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)]'
                            } ${flagged ? 'ring-2 ring-[var(--qh-warn)]/60' : ''}`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Right Sidebar: Section-Grouped Answer Sheet + NJU Benchmark Reference */}
              {!hasSplitPassage && (
                <aside className="space-y-4 lg:sticky lg:top-0">
                  <div className="qh-card p-4 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                        <ListChecks
                          size={15}
                          weight="duotone"
                          className="text-[var(--qh-accent)]"
                        />
                        <span>全真模拟答题卡</span>
                      </span>
                      <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                        {answeredCount}/{totalQuestions} 已答
                      </span>
                    </div>

                    <div className="space-y-3">
                      {activeFullMock.sections.map((sec) => (
                        <div key={sec.id} className="space-y-2">
                          <div className="flex items-center justify-between text-[11px] text-[var(--qh-ink-secondary)]">
                            <span className="font-medium truncate">
                              {sec.label}
                            </span>
                            <span className="font-mono-num shrink-0 text-[var(--qh-ink-muted)]">
                              {sec.weightPoints}分
                            </span>
                          </div>
                          <div className="grid grid-cols-5 gap-1.5">
                            {sec.questionIds.map((qId) => {
                              const idx = questionIndexMap.get(qId) ?? 0;
                              const answered = isQuestionAnswered(qId);
                              const flagged = flaggedIds.has(qId);
                              const active = idx === currentIdx;
                              return (
                                <button
                                  key={qId}
                                  type="button"
                                  onClick={() => setCurrentIdx(idx)}
                                  className={`font-mono-num h-8 rounded-[8px] border text-xs font-semibold transition ${
                                    active
                                      ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs'
                                      : answered
                                        ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                                        : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)]'
                                  } ${flagged ? 'ring-2 ring-[var(--qh-warn)]/70' : ''}`}
                                >
                                  {idx + 1}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 border-t border-[var(--qh-border)] pt-3 text-[11px] text-[var(--qh-ink-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--qh-accent)]" />
                        当前
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-[3px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]" />
                        已答
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-[3px] border border-[var(--qh-warn)] bg-[var(--qh-warn-bg)]" />
                        存疑
                      </span>
                    </div>
                  </div>

                  {/* NJU Biology Target Reference Card */}
                  <div className="qh-card-subtle p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--qh-accent-ink)]">
                        <GraduationCap size={15} weight="duotone" />
                        <span>{subjectMeta.shortTitle} · 南大标尺</span>
                      </div>
                      <span className="font-mono-num text-[10.5px] text-[var(--qh-ink-muted)]">
                        满分 {activeFullMock.maxScore}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5">
                        <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                          复试达标线
                        </div>
                        <div className="font-mono-num mt-0.5 text-base font-bold text-[var(--qh-warn)]">
                          {activeFullMock.passLine}+
                        </div>
                      </div>
                      <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5">
                        <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                          一志愿稳进线
                        </div>
                        <div className="font-mono-num mt-0.5 text-base font-bold text-[var(--qh-accent-ink)]">
                          {activeFullMock.safeLine}+
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                      按考研真实考场节奏（{activeFullMock.examWindowLabel}）完成 180 分钟闭卷限时模拟，交卷后自动更新错题本与 FSRS 稳定度。
                    </p>
                  </div>
                </aside>
              )}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
};
