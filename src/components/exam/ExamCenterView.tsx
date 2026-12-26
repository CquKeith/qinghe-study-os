import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  BookOpenText,
  Brain,
  CalendarCheck,
  Camera,
  Cards,
  ChartBar,
  Check,
  CheckCircle,
  ClipboardText,
  Clock,
  ClockCountdown,
  Cpu,
  Crosshair,
  Database,
  DeviceMobileCamera,
  Dna,
  Exam,
  FirstAidKit,
  FlagCheckered,
  Funnel,
  GearSix,
  GraduationCap,
  Image,
  Keyboard,
  Lightbulb,
  Lightning,
  ListChecks,
  MagnifyingGlass,
  MathOperations,
  NotePencil,
  Notebook,
  Plus,
  Printer,
  QrCode,
  Repeat,
  Scales,
  Sparkle,
  Target,
  Timer,
  Translate,
  Trash,
  TrendUp,
  Trophy,
  UploadSimple,
  Warning,
  WarningCircle,
  X,
  XCircle,
} from '@phosphor-icons/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  calculateRetrievability,
  computeFourSubjectRadarSummary,
  getCriticalMemoryNodes,
  isNodeDue,
  NJU_BIOLOGY_BENCHMARKS,
} from '../../services/fsrs';
import {
  buildMistakeDnaClusters,
  getDominantMistakeCluster,
  MISTAKE_REASON_META,
  MISTAKE_REASON_ORDER,
  resolveMistakeReasonTag,
} from '../../services/mistakeDna';
import {
  type ExamSubTab,
  type QuizSubmissionInput,
  useStudyStore,
} from '../../store/useStudyStore';
import type {
  ActiveRoute,
  AiRuntimeAttribution,
  ExamReport,
  FullMockSubject,
  LanSnapTargetKind,
  MistakeErrorTag,
  MistakeReasonTag,
  PaperMistakeIngestResult,
  Question,
  QuestionPassage,
  QuestionType,
  QuizMode,
  WordLookupResult,
} from '../../types';
import { MathText } from '../common/MathText';
import { FullMockExamModal } from './FullMockExamModal';
import { LanSnapModal } from './LanSnapModal';
import { QuestionBankManagerModal } from './QuestionBankManagerModal';
import { ScratchpadCanvas } from './ScratchpadCanvas';

export interface ExamCenterViewProps {
  initialTab?: ExamSubTab;
  onNavigate?: (route: ActiveRoute) => void;
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single: '单选题',
  multi: '多选题',
  short_answer: '简答 / 计算推导',
  feynman: '费曼 / 翻译写作',
};

function formatExamAttributionLatency(latencyMs?: number): string {
  if (typeof latencyMs !== 'number' || !Number.isFinite(latencyMs) || latencyMs <= 0) {
    return '';
  }
  return latencyMs >= 1000
    ? ` · ${(latencyMs / 1000).toFixed(1)}s`
    : ` · ${Math.round(latencyMs)}ms`;
}

function getExamAttributionTitle(attr: AiRuntimeAttribution): string {
  if (attr.engine === 'gemini_api') return `真实 Gemini (${attr.model})`;
  if (attr.engine === 'gemini_cli') return `真实 Gemini CLI (${attr.model})`;
  if (attr.engine === 'openai_compatible') return `真实 OpenAI (${attr.model})`;
  return '内置离线引擎';
}

function renderExamAttributionPill(attr?: AiRuntimeAttribution) {
  if (!attr) return null;
  const latency = formatExamAttributionLatency(attr.latencyMs);
  if (attr.isLiveExternal) {
    return (
      <span
        data-ai-attribution="live"
        className="inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#15694B] whitespace-nowrap"
      >
        <Sparkle size={11} weight="fill" className="shrink-0" />
        <span>
          {getExamAttributionTitle(attr)}
          {latency}
        </span>
      </span>
    );
  }
  const reason = attr.fallbackReason?.trim();
  if (reason) {
    const shortReason = reason.length > 34 ? `${reason.slice(0, 34)}…` : reason;
    return (
      <span
        data-ai-attribution="fallback"
        title={reason}
        className="inline-flex items-center gap-1 rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-0.5 text-[11px] font-semibold text-[#B4690E] whitespace-nowrap"
      >
        <WarningCircle size={11} weight="fill" className="shrink-0" />
        <span>内置离线引擎（原因：{shortReason}）</span>
      </span>
    );
  }
  return (
    <span
      data-ai-attribution="builtin"
      className="inline-flex items-center gap-1 rounded-full border border-[#DCE5DF] bg-[#EFF4F0] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E] whitespace-nowrap"
    >
      <Cpu size={11} weight="duotone" className="shrink-0" />
      <span>内置离线引擎{latency}</span>
    </span>
  );
}

const QUIZ_MODE_LABELS: Record<QuizMode, string> = {
  after_class: '随堂练习',
  weekly: '闭环周测',
  monthly: '月考模拟',
  lock_penalty: '锁屏解锁考',
  mistake_drill: '错题专练',
};

const KAOYAN_MISTAKE_TAG_FILTERS: Array<{
  id: 'all' | MistakeErrorTag;
  label: string;
}> = [
  { id: 'all', label: '全部' },
  { id: '计算失误', label: '计算失误' },
  { id: '思路卡壳', label: '思路卡壳' },
  { id: '公式忘背', label: '公式忘背' },
  { id: '审题漏条件', label: '审题漏条件' },
  { id: '长难句拆解', label: '长难句拆解' },
  { id: '词汇辨析', label: '词汇辨析' },
];

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function extractOptionLetter(optionText: string, index: number): string {
  const match = optionText.trim().match(/^([A-F])[.、\s]/i);
  if (match) return match[1].toUpperCase();
  return String.fromCharCode(65 + index);
}

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

function stripOptionPrefix(optionText: string): string {
  return optionText.trim().replace(/^[A-F][.、:\s]+/i, '').trim();
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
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
  if (!target) {
    return <MathText text={paragraph} />;
  }
  let idx = paragraph.indexOf(target);
  if (idx === -1) {
    idx = paragraph.toLowerCase().indexOf(target.toLowerCase());
  }
  if (idx === -1) {
    return <MathText text={paragraph} />;
  }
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

function extractSentenceContainingWord(
  paragraph: string,
  word: string
): string {
  const sentences = paragraph
    .split(/(?<=[.!?。！？])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const lower = word.toLowerCase();
  const matched = sentences.find((s) => s.toLowerCase().includes(lower));
  return matched || paragraph.slice(0, 260);
}

interface PassageReaderCardProps {
  passage: QuestionPassage;
  onLookupWord: (
    word: string,
    contextSentence?: string
  ) => Promise<WordLookupResult>;
  onSaveToFlashcards: (lookup: WordLookupResult) => { added: boolean };
}

function PassageReaderCard({
  passage,
  onLookupWord,
  onSaveToFlashcards,
}: PassageReaderCardProps) {
  const [activeWord, setActiveWord] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<WordLookupResult | null>(
    null
  );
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
      if (!/^[A-Za-z][A-Za-z'-]{2,24}$/.test(trimmed)) {
        return;
      }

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

  const handleSaveCurrentLookup = () => {
    if (!lookupResult) return;
    onSaveToFlashcards(lookupResult);
    setSavedToDeck(true);
  };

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
    <div className="qh-card flex flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE5DF] bg-[#F7F9F7] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
            <BookOpenText size={14} weight="duotone" />
            <span>考研英语一 · 阅读理解原文</span>
          </span>
          <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
            {passage.source}
          </span>
        </div>
        <span className="text-[11px] text-[#7C8F87]">
          双栏精读 · 双击或划选英文词即查并加闪卡
        </span>
      </div>

      <div
        className={`${
          showLookupDock ? 'max-h-[450px]' : 'max-h-[580px]'
        } space-y-4 overflow-y-auto px-6 py-5 transition-all`}
      >
        <h3 className="text-base font-semibold leading-snug text-[#14241E]">
          {passage.title}
        </h3>
        <div className="space-y-3.5">
          {passage.paragraphs.map((para, pIdx) => (
            <div key={pIdx} className="flex items-start gap-3">
              <span className="font-mono-num mt-1 inline-flex shrink-0 rounded-[5px] border border-[#DCE5DF] bg-[#F7F9F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#7C8F87]">
                P{pIdx + 1}
              </span>
              <p
                onMouseUp={() => handleParagraphSelection(para)}
                onDoubleClick={() => handleParagraphSelection(para)}
                className="cursor-text select-text text-[14.5px] leading-[1.85] text-[#14241E]"
              >
                {renderPassageParagraph(para, passage.highlightSentence)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {showLookupDock && (
        <div
          data-reading-word-dock="true"
          className="border-t border-[#B9DEC9] bg-[#FAFDFB] px-5 py-3.5"
        >
          {lookupLoading ? (
            <div className="flex items-center justify-between gap-2 text-xs text-[#52665E]">
              <span className="inline-flex items-center gap-2">
                <ArrowsClockwise
                  size={14}
                  className="animate-spin text-[#1B7F5C]"
                />
                <span>
                  正在查询「
                  <strong className="font-mono-num text-[#14241E]">
                    {activeWord}
                  </strong>
                  」的考研释义与熟词僻义...
                </span>
              </span>
              <button
                type="button"
                onClick={handleCloseLookup}
                aria-label="关闭划词查词卡片"
                className="rounded-[7px] p-1 text-[#7C8F87] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
              >
                <X size={14} />
              </button>
            </div>
          ) : lookupError ? (
            <div className="flex items-center justify-between gap-2 text-xs text-[#B32626]">
              <span className="inline-flex items-center gap-1.5">
                <WarningCircle size={14} weight="fill" className="shrink-0" />
                <span>{lookupError}</span>
              </span>
              <button
                type="button"
                onClick={handleCloseLookup}
                aria-label="关闭划词查词卡片"
                className="rounded-[7px] p-1 text-[#7C8F87] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
              >
                <X size={14} />
              </button>
            </div>
          ) : lookupResult ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-[15px] font-bold text-[#14241E]">
                    {lookupResult.word}
                  </span>
                  {lookupResult.phonetic && (
                    <span className="font-mono-num text-xs text-[#52665E]">
                      {lookupResult.phonetic}
                    </span>
                  )}
                  {lookupResult.pos && (
                    <span className="rounded-full border border-[#DCE5DF] bg-[#EFF4F0] px-2 py-0.5 text-[10.5px] font-semibold text-[#52665E]">
                      {lookupResult.pos}
                    </span>
                  )}
                  {lookupResult.attribution?.isLiveExternal &&
                    renderExamAttributionPill(lookupResult.attribution)}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {savedToDeck || lookupResult.alreadyInDeck ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-1 text-[11.5px] font-semibold text-[#15694B]">
                      <CheckCircle size={13} weight="fill" />
                      <span>已在闪卡库</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSaveCurrentLookup}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] bg-[#1B7F5C] px-2.5 py-1 text-[11.5px] font-semibold text-white transition hover:bg-[#15694B] active:scale-[0.98]"
                    >
                      <Cards size={13} weight="duotone" />
                      <span>+ 加入英语闪卡库</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCloseLookup}
                    aria-label="关闭划词查词卡片"
                    className="rounded-[7px] p-1 text-[#7C8F87] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              <div className="text-[13px] font-medium leading-relaxed text-[#14241E]">
                {lookupResult.meaning}
              </div>

              {lookupResult.secondaryMeaning && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-[8px] border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-1.5 text-xs text-[#9A5507]">
                  <span className="rounded-[5px] border border-[#F2D6A2] bg-white px-1.5 py-0.5 text-[10.5px] font-bold text-[#B4690E]">
                    熟词僻义
                  </span>
                  <span className="font-medium">
                    {lookupResult.secondaryMeaning}
                  </span>
                </div>
              )}

              {lookupResult.example && (
                <div className="rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-1.5 text-[11.5px] leading-relaxed text-[#52665E]">
                  <div className="text-[#14241E]">{lookupResult.example}</div>
                  {lookupResult.exampleZh && (
                    <div className="mt-0.5 text-[#52665E]">
                      {lookupResult.exampleZh}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function ExamCenterView({ initialTab, onNavigate }: ExamCenterViewProps) {
  const {
    state,
    theme,
    platform,
    examSubTab,
    setExamSubTab,
    isGrading,
    isIngestingPaperMistake,
    activeFullMock,
    focusStudioOpen,
    commandPaletteOpen,
    downloadModalOpen,
    examLock,
    unresolvedMistakes,
    startAfterClassQuiz,
    startExam,
    startFullMockExam,
    startMistakeDrill,
    startMistakeSurgeryQuiz,
    ingestPaperMistake,
    startVariantQuestionsQuiz,
    lookupReadingWord,
    saveWordLookupToFlashcards,
    saveDraftAnswer,
    submitQuiz,
    closeActiveQuiz,
    markMistakeResolved,
    updateMistakeReasonTag,
    applyExamRebalance,
    exportMistakePaper,
  } = useStudyStore();

  const isDark = theme === 'dark';
  const chartGridStroke = isDark ? '#273C33' : '#DCE5DF';
  const chartInkFill = isDark ? '#EBF3EF' : '#14241E';
  const chartMutedFill = isDark ? '#A6BDB2' : '#7C8F87';
  const chartAccent = isDark ? '#2EA87B' : '#1B7F5C';
  const chartWarn = isDark ? '#E2A13B' : '#B4690E';
  const chartTooltipStyle: React.CSSProperties = {
    borderRadius: '10px',
    border: `1px solid ${chartGridStroke}`,
    backgroundColor: isDark ? '#14201B' : '#FFFFFF',
    color: chartInkFill,
    fontSize: '12px',
  };

  const isMac = platform === 'darwin';
  const pasteShortcut = isMac ? '⌘V' : 'Ctrl+V';

  useEffect(() => {
    if (initialTab) {
      setExamSubTab(initialTab);
    }
  }, [initialTab, setExamSubTab]);

  // Filter states for sub-tabs
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [nodeSearch, setNodeSearch] = useState<string>('');
  const [mistakeTagFilter, setMistakeTagFilter] = useState<
    'all' | MistakeErrorTag
  >('all');
  const [mistakeReasonFilter, setMistakeReasonFilter] = useState<
    'all' | MistakeReasonTag
  >('all');
  const [showResolvedMistakes, setShowResolvedMistakes] = useState(false);
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [rebalancedIds, setRebalancedIds] = useState<Record<string, string[]>>(
    {}
  );

  // Dedicated English I 6-Passage Split-View Reading Drill state
  const [activePassageTitle, setActivePassageTitle] = useState<string | null>(
    null
  );

  // Question Bank Manager (Batch Import / SourceTag Drills / Export) Modal state
  const [bankModalOpen, setBankModalOpen] = useState(false);

  // LAN Phone Snap Bridge Modal state (Paper Mistake or Subjective Scratchpad)
  const [lanSnapTarget, setLanSnapTarget] = useState<{
    kind: LanSnapTargetKind;
    questionId?: string;
  } | null>(null);

  const needsMultimodalSetup =
    state.aiConfig.provider === 'builtin' ||
    !state.aiConfig.enableMultimodalGrading;

  const navigateToAiSettings = useCallback(() => {
    try {
      sessionStorage.setItem('qh_settings_scroll_target', 'ai-engine-settings');
    } catch {
      // Ignore storage access restrictions
    }
    setPaperModalOpen(false);
    onNavigate?.('settings');
    window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('qh:scroll-to-settings-section', {
          detail: { id: 'ai-engine-settings' },
        })
      );
    }, 60);
  }, [onNavigate]);

  const renderMultimodalDisclosureBanner = (compact?: boolean) => (
    <div
      data-multimodal-warning="true"
      className={`flex flex-wrap items-start justify-between gap-3 rounded-[10px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] ${
        compact ? 'px-3 py-2.5' : 'px-3.5 py-3'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <Warning
          size={16}
          weight="fill"
          className="mt-0.5 shrink-0 text-[var(--qh-warn)]"
        />
        <p className="text-[11.5px] leading-relaxed text-[var(--qh-ink)]">
          <span className="font-semibold text-[var(--qh-warn)]">
            未启用外部多模态视觉识图：
          </span>
          当前未配置支持多模态视觉的外部模型（如 Gemini API），无法真正读取图片内容；若直接提交，系统将仅使用本地规则/文本提示做演示兜底。如需真实拍照识题，请先到「督学与设置」配置多模态模型。
        </p>
      </div>
      {onNavigate && (
        <button
          type="button"
          onClick={navigateToAiSettings}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--qh-warn)] transition hover:bg-[var(--qh-surface-subtle)] active:scale-[0.98]"
        >
          <GearSix size={13} weight="duotone" />
          <span>前往「督学与设置」配置</span>
        </button>
      )}
    </div>
  );

  // Paper Mistake Photo / Ctrl+V Quick Ingest Modal state
  const [paperModalOpen, setPaperModalOpen] = useState(false);
  const [paperCourseId, setPaperCourseId] = useState<string>(
    () => state.courses[0]?.id || 'course-math2'
  );
  const [paperImageDataUrl, setPaperImageDataUrl] = useState<string | null>(
    null
  );
  const [paperImageLabel, setPaperImageLabel] = useState<string | null>(null);
  const [paperHintText, setPaperHintText] = useState('');
  const [paperUserNote, setPaperUserNote] = useState('');
  const [paperError, setPaperError] = useState<string | null>(null);
  const [paperResult, setPaperResult] =
    useState<PaperMistakeIngestResult | null>(null);
  const [isDraggingPaperImg, setIsDraggingPaperImg] = useState(false);
  const paperFileInputRef = useRef<HTMLInputElement | null>(null);

  const readPaperImageFile = useCallback((file: File, label?: string) => {
    if (!file.type.startsWith('image/')) {
      setPaperError('仅支持 PNG / JPG / WebP 等常见图片格式的错题照片或截图');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPaperImageDataUrl(reader.result);
        setPaperImageLabel(label || file.name || '错题照片');
        setPaperError(null);
      }
    };
    reader.onerror = () => {
      setPaperError('读取图片失败，请重试或换一张图片');
    };
    reader.readAsDataURL(file);
  }, []);

  const resetPaperMistakeForm = useCallback(
    (preferredCourseId?: string) => {
      if (preferredCourseId) {
        setPaperCourseId(preferredCourseId);
      } else if (
        !state.courses.some((c) => c.id === paperCourseId) &&
        state.courses[0]
      ) {
        setPaperCourseId(state.courses[0].id);
      }
      setPaperImageDataUrl(null);
      setPaperImageLabel(null);
      setPaperHintText('');
      setPaperUserNote('');
      setPaperError(null);
      setPaperResult(null);
      setIsDraggingPaperImg(false);
    },
    [paperCourseId, state.courses]
  );

  const openPaperMistakeModal = useCallback(() => {
    const targetCourseId =
      courseFilter !== 'all'
        ? courseFilter
        : state.courses[0]?.id || 'course-math2';
    resetPaperMistakeForm(targetCourseId);
    setPaperModalOpen(true);
  }, [courseFilter, resetPaperMistakeForm, state.courses]);

  // Shift any floating toast away from bottom-right CTA while Paper OCR modal is open
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('qh:drawer-state', { detail: { open: paperModalOpen } })
    );
    return () => {
      if (paperModalOpen) {
        window.dispatchEvent(
          new CustomEvent('qh:drawer-state', { detail: { open: false } })
        );
      }
    };
  }, [paperModalOpen]);

  // Listen to Ctrl+V / Cmd+V clipboard image paste while paper mistake modal is open
  useEffect(() => {
    if (!paperModalOpen || paperResult) return;
    const handleWindowPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            readPaperImageFile(blob, `剪贴板粘贴图 (${pasteShortcut})`);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [paperModalOpen, paperResult, pasteShortcut, readPaperImageFile]);

  const handleIngestPaperMistake = async () => {
    if (!paperImageDataUrl && paperHintText.trim().length < 2) {
      setPaperError(
        `请先拍照/上传或按 ${pasteShortcut} 粘贴错题图片，或在下方输入题干文字/公式`
      );
      return;
    }
    setPaperError(null);
    try {
      const res = await ingestPaperMistake({
        courseId: paperCourseId,
        imageDataUrl: paperImageDataUrl || undefined,
        hintText: paperHintText.trim() || undefined,
        userNote: paperUserNote.trim() || undefined,
      });
      setPaperResult(res);
    } catch (err) {
      setPaperError(
        err instanceof Error ? err.message : '识别入库失败，请稍后重试'
      );
    }
  };
  const [passageQuestionIdx, setPassageQuestionIdx] = useState(0);
  const [passageDraftAnswers, setPassageDraftAnswers] = useState<
    Record<string, string>
  >({});
  const [passageSubmitted, setPassageSubmitted] = useState(false);
  const [passageElapsedSec, setPassageElapsedSec] = useState(0);

  // Interactive quiz local draft state (synced with activeQuiz)
  const activeQuiz = state.activeQuiz;
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [draftAnswers, setDraftAnswers] = useState<
    Record<string, string | string[]>
  >({});
  const [draftImages, setDraftImages] = useState<
    Record<
      string,
      {
        dataUrl: string;
        fileName: string;
        source?: 'upload' | 'paste' | 'scratchpad' | 'lan_snap';
      }
    >
  >({});
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [justSubmittedReport, setJustSubmittedReport] =
    useState<ExamReport | null>(null);

  const imageInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const draftAnswersRef = useRef<Record<string, string | string[]>>({});
  draftAnswersRef.current = draftAnswers;
  const draftImagesRef = useRef(draftImages);
  draftImagesRef.current = draftImages;
  const pasteNoticeTimerRef = useRef<number | null>(null);

  const flashAttachNotice = useCallback((message: string, durationMs = 4200) => {
    setPasteNotice(message);
    if (pasteNoticeTimerRef.current !== null) {
      window.clearTimeout(pasteNoticeTimerRef.current);
    }
    pasteNoticeTimerRef.current = window.setTimeout(() => {
      setPasteNotice((cur) => (cur === message ? null : cur));
      pasteNoticeTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (pasteNoticeTimerRef.current !== null) {
        window.clearTimeout(pasteNoticeTimerRef.current);
      }
    };
  }, []);

  // Reset local runner state whenever a new quiz session starts
  useEffect(() => {
    if (!activeQuiz) {
      setDraftAnswers({});
      setDraftImages({});
      setPasteNotice(null);
      setScratchpadOpen(false);
      setActiveQuestionIdx(0);
      setElapsedSec(0);
      setJustSubmittedReport(null);
      return;
    }
    const initAnswers: Record<string, string | string[]> = {};
    const initImages: Record<
      string,
      {
        dataUrl: string;
        fileName: string;
        source?: 'upload' | 'paste' | 'scratchpad' | 'lan_snap';
      }
    > = {};
    for (const q of activeQuiz.questions) {
      const existing = activeQuiz.answers[q.id];
      if (existing) {
        initAnswers[q.id] = existing.userAnswer;
        if (existing.imageDataUrl) {
          initImages[q.id] = {
            dataUrl: existing.imageDataUrl,
            fileName: '演草纸 / 手写解答照片',
            source: 'upload',
          };
        }
      } else {
        initAnswers[q.id] = q.type === 'multi' ? [] : '';
      }
    }
    setDraftAnswers(initAnswers);
    setDraftImages(initImages);
    setPasteNotice(null);
    setActiveQuestionIdx(0);
    setElapsedSec(
      Math.max(
        0,
        Math.round(
          (Date.now() - new Date(activeQuiz.startedAt).getTime()) / 1000
        )
      )
    );
    if (activeQuiz.status === 'in_progress') {
      setJustSubmittedReport(null);
    }
    // Only reset when activeQuiz id changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuiz?.id]);

  // Live timer while quiz is in progress
  useEffect(() => {
    if (!activeQuiz || activeQuiz.status !== 'in_progress') return;
    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeQuiz]);

  const activeCurrentQuestion: Question | undefined = activeQuiz
    ? activeQuiz.questions[activeQuestionIdx] ?? activeQuiz.questions[0]
    : undefined;

  const isSubjectiveActive = Boolean(
    activeQuiz &&
      activeQuiz.status === 'in_progress' &&
      activeCurrentQuestion &&
      (activeCurrentQuestion.type === 'short_answer' ||
        activeCurrentQuestion.type === 'feynman')
  );

  const attachImageFile = useCallback(
    (questionId: string, file: File, source: 'upload' | 'paste') => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        const now = new Date();
        const stamp = `${String(now.getHours()).padStart(2, '0')}${String(
          now.getMinutes()
        ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
        const displayName =
          source === 'paste'
            ? `剪贴板演草纸截图_${stamp}.png`
            : file.name || `演草纸照片_${stamp}.png`;

        setDraftImages((prev) => ({
          ...prev,
          [questionId]: { dataUrl, fileName: displayName, source },
        }));
        saveDraftAnswer(
          questionId,
          draftAnswersRef.current[questionId] ?? '',
          dataUrl,
          false
        );
        if (source === 'paste') {
          flashAttachNotice(
            `已通过 ${pasteShortcut} 粘贴演草纸截图，交卷后自动按步骤分批改`
          );
        }
      };
      reader.readAsDataURL(file);
    },
    [saveDraftAnswer, pasteShortcut, flashAttachNotice]
  );

  const handleAttachScratchpadImage = useCallback(
    (questionId: string, dataUrl: string) => {
      if (!dataUrl) return;
      const now = new Date();
      const stamp = `${String(now.getHours()).padStart(2, '0')}${String(
        now.getMinutes()
      ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      const displayName = `数字演草纸_${stamp}.png`;

      setDraftImages((prev) => ({
        ...prev,
        [questionId]: { dataUrl, fileName: displayName, source: 'scratchpad' },
      }));
      saveDraftAnswer(
        questionId,
        draftAnswersRef.current[questionId] ?? '',
        dataUrl,
        false
      );
      flashAttachNotice(
        '已将演草纸画板白底 PNG 附入本题答卷，交卷后自动按考研步骤分批改'
      );
    },
    [saveDraftAnswer, flashAttachNotice]
  );

  const handleLanSnapPhotoReceived = useCallback(
    (payload: { imageDataUrl: string; fileName: string }) => {
      if (!payload?.imageDataUrl || !lanSnapTarget) return;
      if (lanSnapTarget.kind === 'paper_mistake') {
        setPaperImageDataUrl(payload.imageDataUrl);
        setPaperImageLabel(payload.fileName || '手机局域网扫码传题图');
        setPaperError(null);
        setLanSnapTarget(null);
        return;
      }
      if (
        lanSnapTarget.kind === 'scratchpad_grade' &&
        lanSnapTarget.questionId
      ) {
        const qId = lanSnapTarget.questionId;
        const displayName = payload.fileName || '手机扫码演草纸.jpg';
        setDraftImages((prev) => ({
          ...prev,
          [qId]: {
            dataUrl: payload.imageDataUrl,
            fileName: displayName,
            source: 'lan_snap',
          },
        }));
        saveDraftAnswer(
          qId,
          draftAnswersRef.current[qId] ?? '',
          payload.imageDataUrl,
          false
        );
        flashAttachNotice(
          '已接收手机局域网扫码传回的演草纸照片，交卷后自动按步骤分批改'
        );
        setLanSnapTarget(null);
      }
    },
    [lanSnapTarget, saveDraftAnswer, flashAttachNotice]
  );

  const renderLanSnapModal = () => (
    <LanSnapModal
      open={Boolean(lanSnapTarget)}
      targetKind={lanSnapTarget?.kind ?? 'paper_mistake'}
      onClose={() => setLanSnapTarget(null)}
      onPhotoReceived={handleLanSnapPhotoReceived}
    />
  );

  // Real window-level Ctrl+V clipboard image paste listener for subjective questions
  useEffect(() => {
    if (!isSubjectiveActive || !activeCurrentQuestion) return;
    const qId = activeCurrentQuestion.id;

    const handleWindowPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items || items.length === 0) return;

      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            attachImageFile(qId, blob, 'paste');
            return;
          }
        }
      }
    };

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [isSubjectiveActive, activeCurrentQuestion, attachImageFile]);

  const handleContainerPaste = (
    questionId: string,
    e: React.ClipboardEvent<HTMLDivElement>
  ) => {
    const items = e.clipboardData?.items;
    if (!items || items.length === 0) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          e.stopPropagation();
          attachImageFile(questionId, blob, 'paste');
          return;
        }
      }
    }
  };

  const courseMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c])),
    [state.courses]
  );
  const nodeMap = useMemo(
    () => new Map(state.nodes.map((n) => [n.id, n])),
    [state.nodes]
  );
  const questionMap = useMemo(
    () => new Map(state.questions.map((q) => [q.id, q])),
    [state.questions]
  );

  // Weekly exam transparent preview (60% recent + 30% mistakes + 10% critical memory)
  const weeklyPreview = useMemo(() => {
    const recentNodes = [...state.nodes]
      .sort((a, b) => {
        const tA = a.fsrs.lastReviewedAt
          ? new Date(a.fsrs.lastReviewedAt).getTime()
          : 0;
        const tB = b.fsrs.lastReviewedAt
          ? new Date(b.fsrs.lastReviewedAt).getTime()
          : 0;
        return tB - tA;
      })
      .slice(0, 4);
    const criticalNodes = getCriticalMemoryNodes(state.nodes).slice(0, 3);
    return {
      recentNodes,
      criticalNodes,
      mistakeCount: unresolvedMistakes.length,
    };
  }, [state.nodes, unresolvedMistakes.length]);

  const latestComprehensiveReport = useMemo(() => {
    const monthly = state.examReports.find((r) => r.mode === 'monthly');
    return monthly || state.examReports[0] || null;
  }, [state.examReports]);

  // Live timer while dedicated English I reading passage drill is active
  useEffect(() => {
    if (!activePassageTitle || passageSubmitted || activeQuiz) return;
    const timer = setInterval(() => {
      setPassageElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [activePassageTitle, passageSubmitted, activeQuiz]);

  const readingPassages = useMemo(() => {
    const map = new Map<
      string,
      {
        title: string;
        source: string;
        passage: QuestionPassage;
        questions: Question[];
        primaryNodeId: string;
      }
    >();
    for (const q of state.questions) {
      if (!q.passage) continue;
      const existing = map.get(q.passage.title);
      if (existing) {
        existing.questions.push(q);
      } else {
        map.set(q.passage.title, {
          title: q.passage.title,
          source: q.passage.source,
          passage: q.passage,
          questions: [q],
          primaryNodeId: q.nodeId,
        });
      }
    }
    return Array.from(map.values());
  }, [state.questions]);

  const activeReadingPassage = useMemo(
    () =>
      activePassageTitle
        ? readingPassages.find((p) => p.title === activePassageTitle) ?? null
        : null,
    [readingPassages, activePassageTitle]
  );

  const openReadingPassage = useCallback((title: string) => {
    setActivePassageTitle(title);
    setPassageQuestionIdx(0);
    setPassageDraftAnswers({});
    setPassageSubmitted(false);
    setPassageElapsedSec(0);
  }, []);

  const filteredNodes = useMemo(() => {
    const q = nodeSearch.trim().toLowerCase();
    return state.nodes.filter((n) => {
      if (courseFilter !== 'all' && n.courseId !== courseFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.chapter.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [state.nodes, courseFilter, nodeSearch]);

  const filteredQuestionCount = useMemo(() => {
    const allowedNodeIds = new Set(filteredNodes.map((n) => n.id));
    return state.questions.filter((q) => allowedNodeIds.has(q.nodeId)).length;
  }, [filteredNodes, state.questions]);

  const mistakeTagCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    for (const m of state.mistakes) {
      if (!showResolvedMistakes && m.resolved) continue;
      if (courseFilter !== 'all' && m.courseId !== courseFilter) continue;
      counts.all += 1;
      counts[m.errorTag] = (counts[m.errorTag] || 0) + 1;
    }
    return counts;
  }, [state.mistakes, showResolvedMistakes, courseFilter]);

  const mistakeDnaClusters = useMemo(
    () =>
      buildMistakeDnaClusters(
        state.mistakes,
        state.questions,
        state.courses,
        state.nodes
      ),
    [state.mistakes, state.questions, state.courses, state.nodes]
  );

  const dominantDnaCluster = useMemo(
    () => getDominantMistakeCluster(mistakeDnaClusters),
    [mistakeDnaClusters]
  );

  const filteredMistakes = useMemo(() => {
    return state.mistakes.filter((m) => {
      if (!showResolvedMistakes && m.resolved) return false;
      if (courseFilter !== 'all' && m.courseId !== courseFilter) return false;
      if (mistakeTagFilter !== 'all' && m.errorTag !== mistakeTagFilter)
        return false;
      if (mistakeReasonFilter !== 'all') {
        const resolvedReason = resolveMistakeReasonTag(
          m,
          questionMap.get(m.questionId)
        );
        if (resolvedReason !== mistakeReasonFilter) return false;
      }
      return true;
    });
  }, [
    state.mistakes,
    showResolvedMistakes,
    courseFilter,
    mistakeTagFilter,
    mistakeReasonFilter,
    questionMap,
  ]);

  const avgExamScore = useMemo(() => {
    if (state.examReports.length === 0) return null;
    const sum = state.examReports.reduce((s, r) => s + r.score, 0);
    return Math.round(sum / state.examReports.length);
  }, [state.examReports]);

  const handleSelectSingle = useCallback(
    (questionId: string, letter: string) => {
      setDraftAnswers((prev) => ({ ...prev, [questionId]: letter }));
      saveDraftAnswer(
        questionId,
        letter,
        draftImagesRef.current[questionId]?.dataUrl,
        false
      );
    },
    [saveDraftAnswer]
  );

  const handleToggleMulti = useCallback(
    (questionId: string, letter: string) => {
      const current = Array.isArray(draftAnswersRef.current[questionId])
        ? (draftAnswersRef.current[questionId] as string[])
        : [];
      const next = current.includes(letter)
        ? current.filter((x) => x !== letter)
        : [...current, letter].sort();
      setDraftAnswers((prev) => ({ ...prev, [questionId]: next }));
      saveDraftAnswer(
        questionId,
        next,
        draftImagesRef.current[questionId]?.dataUrl,
        false
      );
    },
    [saveDraftAnswer]
  );

  const handleTextChange = (questionId: string, text: string) => {
    setDraftAnswers((prev) => ({ ...prev, [questionId]: text }));
    saveDraftAnswer(questionId, text, draftImages[questionId]?.dataUrl, false);
  };

  // Close scratchpad cleanly when quiz finishes grading
  useEffect(() => {
    if (activeQuiz?.status === 'completed') {
      setScratchpadOpen(false);
    }
  }, [activeQuiz?.status]);

  // Clear transient attachment notice when navigating to another question
  useEffect(() => {
    setPasteNotice(null);
  }, [activeQuestionIdx]);

  const hasBlockingModalOpen =
    bankModalOpen ||
    paperModalOpen ||
    Boolean(lanSnapTarget) ||
    focusStudioOpen ||
    commandPaletteOpen ||
    downloadModalOpen ||
    examLock.active ||
    Boolean(activeFullMock);

  // Active quiz keyboard flow: 1-4 select A-D, Left/Right navigate, S toggle scratchpad
  useEffect(() => {
    if (!activeQuiz || activeQuiz.status !== 'in_progress' || isGrading) {
      return;
    }

    const handleRunnerKeyDown = (e: KeyboardEvent) => {
      if (hasBlockingModalOpen) return;
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        isEditableEventTarget(e.target) ||
        isEditableEventTarget(document.activeElement)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }

      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setScratchpadOpen((prev) => !prev);
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveQuestionIdx((prev) => Math.max(0, prev - 1));
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveQuestionIdx((prev) =>
          Math.min(activeQuiz.questions.length - 1, prev + 1)
        );
        return;
      }

      if (
        (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') &&
        activeCurrentQuestion &&
        (activeCurrentQuestion.type === 'single' ||
          activeCurrentQuestion.type === 'multi') &&
        activeCurrentQuestion.options &&
        activeCurrentQuestion.options.length > 0
      ) {
        const optionIndex = Number(e.key) - 1;
        const targetOption = activeCurrentQuestion.options[optionIndex];
        if (!targetOption) return;
        e.preventDefault();
        const letter = extractOptionLetter(targetOption, optionIndex);
        if (activeCurrentQuestion.type === 'single') {
          handleSelectSingle(activeCurrentQuestion.id, letter);
        } else {
          handleToggleMulti(activeCurrentQuestion.id, letter);
        }
      }
    };

    window.addEventListener('keydown', handleRunnerKeyDown);
    return () => window.removeEventListener('keydown', handleRunnerKeyDown);
  }, [
    activeQuiz,
    isGrading,
    hasBlockingModalOpen,
    activeCurrentQuestion,
    handleSelectSingle,
    handleToggleMulti,
  ]);

  const handleUploadImage = (
    questionId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    attachImageFile(questionId, file, 'upload');
    e.target.value = '';
  };

  const handleRemoveImage = (questionId: string) => {
    setDraftImages((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    const currentAns = draftAnswers[questionId] ?? '';
    saveDraftAnswer(questionId, currentAns, '', false);
  };

  const handleSubmitActiveQuiz = async () => {
    if (!activeQuiz) return;
    const payload: QuizSubmissionInput = {};
    for (const q of activeQuiz.questions) {
      payload[q.id] = {
        userAnswer: draftAnswers[q.id] ?? (q.type === 'multi' ? [] : ''),
        imageDataUrl: draftImages[q.id]?.dataUrl || undefined,
      };
    }
    const { report } = await submitQuiz(payload, false);
    if (report) {
      setJustSubmittedReport(report);
    }
  };

  const handleRebalance = (reportId: string) => {
    const adjustments = applyExamRebalance(reportId);
    setRebalancedIds((prev) => ({ ...prev, [reportId]: adjustments }));
  };

  const renderReportAnalytics = (report: ExamReport, compact = false) => {
    const chartData = report.courseBreakdown.map((item) => ({
      courseName: item.courseName,
      score: item.score,
      passLine: report.passThreshold,
      detail: `${item.correct}/${item.total}`,
    }));
    const appliedAdjustments =
      rebalancedIds[report.id] ||
      (report.planAdjustments.length > 0 ? report.planAdjustments : null);

    return (
      <div className="space-y-5">
        {/* Top Score Summary Strip */}
        <div
          className={`flex flex-wrap items-center justify-between gap-4 rounded-[14px] border p-5 ${
            report.passed
              ? 'border-[#B9DEC9] bg-[#E7F4EE]/70'
              : 'border-[#F2D6A2] bg-[#FEF6E7]'
          }`}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-xs font-medium text-[#52665E]">
                {QUIZ_MODE_LABELS[report.mode]}
              </span>
              <span className="font-mono-num text-xs text-[#52665E]">
                {report.date} · 用时 {formatDuration(report.durationSeconds)}
              </span>
              {renderExamAttributionPill(report.attribution)}
            </div>
            <h3 className="text-lg font-semibold text-[#14241E]">
              {report.title}
            </h3>
            <div className="max-w-2xl text-xs leading-relaxed text-[#52665E]">
              <MathText text={report.aiSummary} />
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="font-mono-num text-3xl font-bold text-[#14241E]">
                {report.score}
                <span className="ml-1 text-sm font-normal text-[#52665E]">
                  分
                </span>
              </div>
              <div className="font-mono-num text-xs text-[#52665E]">
                答对 {report.correctCount}/{report.totalQuestions} 题 · 及格线{' '}
                {report.passThreshold}
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                report.passed
                  ? 'bg-[#1B7F5C] text-white'
                  : 'bg-[#B4690E] text-white'
              }`}
            >
              {report.passed ? '测评达标' : '待强化复测'}
            </span>
          </div>
        </div>

        {/* Charts: Subject Mastery Radar + Score Bar */}
        {!compact && chartData.length > 0 && (
          <div
            className={`grid grid-cols-1 gap-4 ${
              chartData.length >= 3 ? 'lg:grid-cols-2' : ''
            }`}
          >
            {chartData.length >= 3 && (
              <div className="rounded-[14px] border border-[#DCE5DF] bg-white p-4">
                <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-[#14241E]">
                  <Target
                    size={16}
                    weight="duotone"
                    className="text-[#1B7F5C]"
                  />
                  <span>考研四科掌握度雷达图</span>
                </h4>
                <div className="h-60 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <RadarChart data={chartData} outerRadius="72%">
                      <PolarGrid stroke={chartGridStroke} />
                      <PolarAngleAxis
                        dataKey="courseName"
                        tick={{ fill: chartInkFill, fontSize: 12 }}
                      />
                      <PolarRadiusAxis
                        angle={30}
                        domain={[0, 100]}
                        tick={{ fill: chartMutedFill, fontSize: 10 }}
                      />
                      <Radar
                        name="掌握得分"
                        dataKey="score"
                        stroke={chartAccent}
                        fill={chartAccent}
                        fillOpacity={0.22}
                        strokeWidth={2}
                      />
                      <Tooltip
                        formatter={(value) => [`${value ?? 0} 分`, '本场得分']}
                        contentStyle={chartTooltipStyle}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="rounded-[14px] border border-[#DCE5DF] bg-white p-4">
              <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-[#14241E]">
                <ChartBar
                  size={16}
                  weight="duotone"
                  className="text-[#1B7F5C]"
                />
                <span>各科得分对比（达标线 {report.passThreshold} 分）</span>
              </h4>
              <div className="h-60 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={chartData}
                    margin={{ top: 12, right: 68, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={chartGridStroke}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="courseName"
                      tick={{ fill: chartInkFill, fontSize: 12 }}
                      axisLine={{ stroke: chartGridStroke }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fill: chartMutedFill, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value) => [`${value ?? 0} 分`, '学科得分']}
                      contentStyle={chartTooltipStyle}
                    />
                    <ReferenceLine
                      y={report.passThreshold}
                      stroke={chartAccent}
                      strokeDasharray="4 4"
                      strokeOpacity={0.85}
                      label={{
                        value: `达标线 ${report.passThreshold}`,
                        position: 'right',
                        fill: chartAccent,
                        fontSize: 11,
                      }}
                    />
                    <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={44}>
                      {chartData.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={
                            entry.score >= report.passThreshold
                              ? chartAccent
                              : chartWarn
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Weak Nodes & One-Click Rebalance CTA */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border border-[#DCE5DF] bg-[#F7F9F7] p-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#14241E]">
              <Warning size={15} weight="duotone" className="text-[#B4690E]" />
              <span>
                识别薄弱知识点（{report.weakNodeIds.length} 项）与下阶段调权建议
              </span>
            </div>
            {report.weakNodeIds.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {report.weakNodeIds.map((nId) => {
                  const n = nodeMap.get(nId);
                  return (
                    <span
                      key={nId}
                      className="rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2.5 py-0.5 text-xs font-medium text-[#B4690E]"
                    >
                      <MathText text={n ? n.title : nId} />
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#52665E]">
                本场未出现明显薄弱节点，重排将保持当前稳定复习节奏。
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleRebalance(report.id)}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#15694B] active:scale-[0.98]"
          >
            <ArrowsClockwise size={15} weight="bold" />
            <span>一键根据薄弱点重排下阶段计划</span>
          </button>
        </div>

        {/* Applied Plan Adjustments Feedback */}
        {appliedAdjustments && appliedAdjustments.length > 0 && (
          <div className="rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE]/60 p-3.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1B7F5C]">
                <CheckCircle size={15} weight="fill" />
                下阶段动态调权与排期结果
              </span>
              <button
                type="button"
                onClick={() => onNavigate?.('curriculum')}
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[#1B7F5C] hover:underline"
              >
                <span>前往排期视图查看</span>
                <ArrowRight size={12} />
              </button>
            </div>
            <ul className="space-y-1">
              {appliedAdjustments.map((adj, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs text-[#14241E]"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1B7F5C]" />
                  <span>
                    <MathText text={adj} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // Fullscreen 3-Hour Kaoyan Full Mock Exam Hall Overlay (v2.4.0)
  // ============================================================================
  if (activeFullMock) {
    return <FullMockExamModal />;
  }

  // ============================================================================
  // Dedicated English I Reading Comprehension 6-Passage Split-View Runner
  // ============================================================================
  if (!activeQuiz && activeReadingPassage) {
    const pQuestions = activeReadingPassage.questions;
    const pCurrentQ =
      pQuestions[passageQuestionIdx] ?? pQuestions[0];
    const pIndex = readingPassages.findIndex(
      (p) => p.title === activeReadingPassage.title
    );
    const nextPassage =
      readingPassages[(pIndex + 1) % Math.max(1, readingPassages.length)];
    const pAnsweredCount = pQuestions.filter((q) =>
      Boolean(passageDraftAnswers[q.id])
    ).length;
    const pCorrectCount = passageSubmitted
      ? pQuestions.filter((q) => {
          const expected = Array.isArray(q.correctAnswer)
            ? q.correctAnswer[0]
            : q.correctAnswer;
          return (
            (passageDraftAnswers[q.id] || '').toUpperCase() ===
            expected.trim().toUpperCase()
          );
        }).length
      : 0;
    const pScore = Math.round(
      (pCorrectCount / Math.max(1, pQuestions.length)) * 100
    );

    return (
      <div className="space-y-5 pb-8">
        {/* Top Bar */}
        <div className="qh-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActivePassageTitle(null)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
            >
              <ArrowLeft size={14} />
              <span>返回测评中心</span>
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B7F5C]">
                  英语一阅读专项 · Text {pIndex + 1} / {readingPassages.length}
                </span>
                <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] text-[#52665E]">
                  {activeReadingPassage.source}
                </span>
              </div>
              <h1 className="mt-1 text-base font-semibold text-[#14241E]">
                {activeReadingPassage.title}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="font-mono-num flex items-center gap-1.5 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs font-semibold text-[#14241E]">
              <Timer size={15} className="text-[#1B7F5C]" />
              <span>{formatDuration(passageElapsedSec)}</span>
            </div>
            <div className="font-mono-num rounded-[10px] bg-[#E7F4EE] px-3 py-1.5 text-xs font-semibold text-[#1B7F5C]">
              {passageSubmitted
                ? `正确 ${pCorrectCount}/${pQuestions.length} · ${pScore} 分`
                : `已答 ${pAnsweredCount} / ${pQuestions.length}`}
            </div>
          </div>
        </div>

        {/* Split-View: Left 7 cols Passage + Right 5 cols Questions/Review */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <PassageReaderCard
              passage={pCurrentQ?.passage || activeReadingPassage.passage}
              onLookupWord={lookupReadingWord}
              onSaveToFlashcards={saveWordLookupToFlashcards}
            />
          </div>

          <div className="space-y-4 lg:col-span-5">
            {!passageSubmitted && pCurrentQ ? (
              <>
                <div className="qh-card p-5">
                  <div className="flex items-center justify-between gap-2 border-b border-[#DCE5DF] pb-3">
                    <span className="font-mono-num rounded-full bg-[#1B7F5C] px-2.5 py-0.5 text-xs font-semibold text-white">
                      第 {passageQuestionIdx + 1} / {pQuestions.length} 题
                    </span>
                    <span className="font-mono-num text-xs text-[#7C8F87]">
                      难度 {pCurrentQ.difficulty}/5
                    </span>
                  </div>

                  <h2 className="mt-4 text-sm font-semibold leading-relaxed text-[#14241E]">
                    <MathText text={pCurrentQ.prompt} />
                  </h2>

                  <div className="mt-4 space-y-2.5">
                    {(pCurrentQ.options || []).map((opt, optIdx) => {
                      const letter = extractOptionLetter(opt, optIdx);
                      const body = stripOptionPrefix(opt);
                      const isSelected =
                        passageDraftAnswers[pCurrentQ.id] === letter;
                      return (
                        <button
                          key={letter}
                          type="button"
                          onClick={() =>
                            setPassageDraftAnswers((prev) => ({
                              ...prev,
                              [pCurrentQ.id]: letter,
                            }))
                          }
                          className={`flex w-full items-start gap-3 rounded-[12px] border p-3 text-left transition active:scale-[0.995] ${
                            isSelected
                              ? 'border-[#1B7F5C] bg-[#E7F4EE]/70 ring-1 ring-[#1B7F5C]/20'
                              : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9] hover:bg-[#F7F9F7]'
                          }`}
                        >
                          <span
                            className={`font-mono-num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border text-xs font-semibold ${
                              isSelected
                                ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                                : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E]'
                            }`}
                          >
                            {letter}
                          </span>
                          <span className="text-xs leading-relaxed text-[#14241E]">
                            <MathText text={body} />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-[#DCE5DF] pt-4">
                    <button
                      type="button"
                      disabled={passageQuestionIdx === 0}
                      onClick={() =>
                        setPassageQuestionIdx((i) => Math.max(0, i - 1))
                      }
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0] disabled:opacity-45"
                    >
                      <ArrowLeft size={13} />
                      <span>上一题</span>
                    </button>

                    {passageQuestionIdx < pQuestions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPassageQuestionIdx((i) =>
                            Math.min(pQuestions.length - 1, i + 1)
                          )
                        }
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#15694B]"
                      >
                        <span>下一题</span>
                        <ArrowRight size={13} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPassageSubmitted(true)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#15694B]"
                      >
                        <CheckCircle size={14} weight="fill" />
                        <span>交卷核对精读解析</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Compact Passage Answer Sheet */}
                <div className="qh-card p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#14241E]">
                    <span>本篇题号导航</span>
                    <span className="font-mono-num text-[#52665E]">
                      {pAnsweredCount} / {pQuestions.length} 已作答
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {pQuestions.map((q, idx) => {
                      const hasAns = Boolean(passageDraftAnswers[q.id]);
                      const isCurrent = idx === passageQuestionIdx;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => setPassageQuestionIdx(idx)}
                          className={`font-mono-num flex h-9 items-center justify-center rounded-[10px] border text-xs font-semibold transition ${
                            isCurrent
                              ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B] ring-2 ring-[#1B7F5C]'
                              : hasAns
                                ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]'
                                : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E]'
                          }`}
                        >
                          Q{idx + 1}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPassageSubmitted(true)}
                    className="mt-3.5 flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#15694B]"
                  >
                    <Sparkle size={14} weight="fill" />
                    <span>立即核对答案与定位解析</span>
                  </button>
                </div>
              </>
            ) : (
              /* Submitted Reading Passage Review */
              <div className="space-y-3.5">
                <div
                  className={`rounded-[14px] border p-4 ${
                    pScore >= 75
                      ? 'border-[#B9DEC9] bg-[#E7F4EE]'
                      : 'border-[#F2D6A2] bg-[#FEF6E7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#14241E]">
                        精读验收完成 · 答对 {pCorrectCount} / {pQuestions.length}{' '}
                        题
                      </p>
                      <p className="mt-0.5 text-xs text-[#52665E]">
                        点击任意题号可联动左侧原文高亮对应定位句。
                      </p>
                    </div>
                    <span className="font-mono-num text-2xl font-bold text-[#1B7F5C]">
                      {pScore} 分
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {nextPassage &&
                      nextPassage.title !== activeReadingPassage.title && (
                        <button
                          type="button"
                          onClick={() => openReadingPassage(nextPassage.title)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] bg-[#1B7F5C] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#15694B]"
                        >
                          <span>刷下一篇阅读</span>
                          <ArrowRight size={13} />
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => {
                        const targetNode = activeReadingPassage.primaryNodeId;
                        setActivePassageTitle(null);
                        startAfterClassQuiz(targetNode);
                      }}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0]"
                    >
                      <Lightning size={13} weight="fill" className="text-[#1B7F5C]" />
                      <span>做节点随堂考写入 FSRS</span>
                    </button>
                  </div>
                </div>

                {pQuestions.map((q, idx) => {
                  const userAns = passageDraftAnswers[q.id] || '';
                  const expected = Array.isArray(q.correctAnswer)
                    ? q.correctAnswer[0]
                    : q.correctAnswer;
                  const isOk =
                    userAns.toUpperCase() === expected.trim().toUpperCase();
                  return (
                    <div
                      key={q.id}
                      onClick={() => setPassageQuestionIdx(idx)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPassageQuestionIdx(idx);
                        }
                      }}
                      className={`qh-card cursor-pointer space-y-2 p-4 transition ${
                        passageQuestionIdx === idx
                          ? 'border-[#1B7F5C] ring-1 ring-[#1B7F5C]/25'
                          : 'hover:border-[#B9DEC9]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num text-xs font-semibold text-[#14241E]">
                          Q{idx + 1} · 你的选择：{userAns || '未选'} / 正解：
                          {expected}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            isOk
                              ? 'bg-[#E7F4EE] text-[#1B7F5C]'
                              : 'bg-[#FCECEC] text-[#C43131]'
                          }`}
                        >
                          {isOk ? '正确' : '错误'}
                        </span>
                      </div>
                      <p className="text-xs font-medium leading-relaxed text-[#14241E]">
                        <MathText text={q.prompt} />
                      </p>
                      <div className="rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] p-2.5 text-xs leading-relaxed text-[#52665E]">
                        <MathText text={q.explanation} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // Interactive Quiz Runner & Completed Grading Review Mode
  // ============================================================================
  if (activeQuiz) {
    const currentQuestion: Question | undefined = activeCurrentQuestion;
    const hasSplitPassage = Boolean(currentQuestion?.passage);

    const answeredCount = activeQuiz.questions.filter((q) => {
      const a = draftAnswers[q.id];
      const hasImg = Boolean(draftImages[q.id]?.dataUrl);
      if (hasImg) return true;
      if (Array.isArray(a)) return a.length > 0;
      return typeof a === 'string' && a.trim().length > 0;
    }).length;

    const isCompleted = activeQuiz.status === 'completed';
    const displayReport =
      justSubmittedReport ||
      state.examReports.find(
        (r) =>
          (activeQuiz.submittedAt && r.createdAt === activeQuiz.submittedAt) ||
          r.title === activeQuiz.title
      ) ||
      null;

    const renderAnswerSheetCard = (compactHorizontal = false) => (
      <div className="qh-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#14241E]">答题卡导航</h3>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#7C8F87]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[3px] border border-[#1B7F5C] bg-white ring-1 ring-[#1B7F5C]" />
              当前题
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[3px] border border-[#B9DEC9] bg-[#E7F4EE]" />
              已作答
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[3px] border border-[#DCE5DF] bg-[#F7F9F7]" />
              未作答
            </span>
          </div>
        </div>

        <div
          className={`mt-3.5 grid gap-2 ${
            compactHorizontal ? 'grid-cols-6 sm:grid-cols-8' : 'grid-cols-5'
          }`}
        >
          {activeQuiz.questions.map((q, idx) => {
            const a = draftAnswers[q.id];
            const hasAns =
              Boolean(draftImages[q.id]?.dataUrl) ||
              (Array.isArray(a)
                ? a.length > 0
                : typeof a === 'string' && a.trim().length > 0);
            const isCurrent = idx === activeQuestionIdx;

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setActiveQuestionIdx(idx)}
                className={`font-mono-num flex h-9 items-center justify-center rounded-[10px] border text-xs font-semibold transition ${
                  isCurrent
                    ? hasAns
                      ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#15694B] ring-2 ring-[#1B7F5C] ring-offset-1'
                      : 'border-[#1B7F5C] bg-white text-[#14241E] ring-2 ring-[#1B7F5C] ring-offset-1'
                    : hasAns
                      ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]'
                      : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:bg-white'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        <div className="mt-4 space-y-2 border-t border-[#DCE5DF] pt-4">
          <div className="flex items-center justify-between text-xs text-[#52665E]">
            <span>作答进度</span>
            <span className="font-mono-num font-semibold text-[#14241E]">
              {answeredCount} / {activeQuiz.questions.length}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF4F0]">
            <div
              className="h-full rounded-full bg-[#1B7F5C] transition-all"
              style={{
                width: `${Math.round(
                  (answeredCount / Math.max(1, activeQuiz.questions.length)) *
                    100
                )}%`,
              }}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={isGrading}
          onClick={() => void handleSubmitActiveQuiz()}
          className="mt-4 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#15694B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-65"
        >
          {isGrading ? (
            <>
              <ArrowsClockwise size={16} className="animate-spin" />
              <span>AI 导师逐题批改中...</span>
            </>
          ) : (
            <>
              <Sparkle size={16} weight="fill" />
              <span>提交交卷 · 立即评分</span>
            </>
          )}
        </button>
      </div>
    );

    const renderActiveQuestionCard = (q: Question) => (
      <div className="qh-card p-6">
        {/* Question Metadata */}
        <div className="space-y-2 border-b border-[#DCE5DF] pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-num rounded-full bg-[#1B7F5C] px-2.5 py-0.5 text-xs font-semibold text-white">
                第 {activeQuestionIdx + 1} / {activeQuiz.questions.length} 题
              </span>
              <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-xs font-medium text-[#14241E]">
                {QUESTION_TYPE_LABELS[q.type]}
              </span>
              {courseMap.get(q.courseId) && (
                <span className="rounded-full border border-[#DCE5DF] bg-white px-2.5 py-0.5 text-xs font-medium text-[#52665E]">
                  {courseMap.get(q.courseId)?.shortName}
                </span>
              )}
            </div>

            <span className="font-mono-num text-xs text-[#7C8F87]">
              难度 {q.difficulty}/5
            </span>
          </div>

          {nodeMap.get(q.nodeId) && (
            <div className="text-xs font-medium text-[#52665E]">
              <span className="text-[#7C8F87]">考点：</span>
              <MathText text={nodeMap.get(q.nodeId)?.title ?? ''} />
            </div>
          )}
        </div>

        {/* Feynman / Translation / Writing Guidance Banner */}
        {q.type === 'feynman' && (
          <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE]/70 p-3.5 text-xs text-[#14241E]">
            <Brain
              size={18}
              weight="duotone"
              className="mt-0.5 shrink-0 text-[#1B7F5C]"
            />
            <div>
              <p className="font-semibold text-[#1B7F5C]">
                {q.subjectKind === 'english1'
                  ? '考研英语一 · 翻译 / 写作五档评阅模式'
                  : '费曼复述模式 · 以教促学'}
              </p>
              <p className="mt-0.5 text-[#52665E]">
                {q.subjectKind === 'english1'
                  ? '请完整写出英文句意译文或提纲段落；Gemini 将按考研英语一 1~5 档评分标准给出采分点与润色建议。'
                  : '请用“因为…所以…关键公式/条件…”的完整逻辑讲清推导过程；AI 将按考研步骤采分点逐项评分。'}
              </p>
            </div>
          </div>
        )}

        {/* Question Prompt (KaTeX) */}
        <h2 className="mt-5 text-base font-semibold leading-relaxed text-[#14241E]">
          <MathText text={q.prompt} />
        </h2>

        {/* Answer Controls */}
        <div className="mt-5">
          {(q.type === 'single' || q.type === 'multi') && q.options ? (
            <div className="space-y-2.5">
              {q.options.map((opt, optIdx) => {
                const letter = extractOptionLetter(opt, optIdx);
                const body = stripOptionPrefix(opt);
                const val = draftAnswers[q.id];
                const isSelected =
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
                    className={`flex w-full items-start gap-3 rounded-[12px] border p-3.5 text-left transition active:scale-[0.995] ${
                      isSelected
                        ? 'border-[#1B7F5C] bg-[#E7F4EE]/70 ring-1 ring-[#1B7F5C]/20'
                        : 'border-[#DCE5DF] bg-white hover:border-[#B9DEC9] hover:bg-[#F7F9F7]'
                    }`}
                  >
                    <span
                      className={`font-mono-num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border text-xs font-semibold transition ${
                        isSelected
                          ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                          : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E]'
                      }`}
                    >
                      {isSelected && q.type === 'multi' ? (
                        <Check size={13} weight="bold" />
                      ) : (
                        letter
                      )}
                    </span>
                    <span className="text-sm leading-relaxed text-[#14241E]">
                      <MathText text={body} />
                    </span>
                  </button>
                );
              })}
              {q.type === 'multi' && (
                <p className="text-xs text-[#7C8F87]">
                  本题为多选题，可勾选多个正确选项。
                </p>
              )}
            </div>
          ) : (
            /* Short Answer & Feynman Subjective Area + Math II Scratch-Paper Photo + Ctrl+V Paste */
            <div
              className="space-y-4"
              onPaste={(e) => handleContainerPaste(q.id, e)}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor={`ans-${q.id}`}
                    className="text-xs font-semibold text-[#14241E]"
                  >
                    {q.type === 'feynman'
                      ? q.subjectKind === 'english1'
                        ? '你的译文 / 写作作答'
                        : '你的费曼讲解 / 推导稿'
                      : '推导步骤与最终答案'}
                  </label>
                  <span className="font-mono-num text-[11px] text-[#7C8F87]">
                    {typeof draftAnswers[q.id] === 'string'
                      ? (draftAnswers[q.id] as string).length
                      : 0}{' '}
                    字
                  </span>
                </div>
                <textarea
                  id={`ans-${q.id}`}
                  rows={6}
                  value={
                    typeof draftAnswers[q.id] === 'string'
                      ? (draftAnswers[q.id] as string)
                      : ''
                  }
                  onChange={(e) => handleTextChange(q.id, e.target.value)}
                  placeholder={
                    q.subjectKind === 'english1'
                      ? `输入译文或英文段落，也可以手写拍照后 ${pasteShortcut} 直接粘贴...`
                      : `写出关键推导步骤、公式（支持 LaTeX），或直接拍摄演草纸 ${pasteShortcut} 粘贴截图...`
                  }
                  className="qh-focus-ring w-full resize-y rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7]/50 p-3.5 text-sm leading-relaxed text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
                />
              </div>

              {/* Math II Scratch-Paper Photo + Ctrl+V Clipboard Paste Zone */}
              <div
                tabIndex={0}
                onPaste={(e) => handleContainerPaste(q.id, e)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file && file.type.startsWith('image/')) {
                    attachImageFile(q.id, file, 'upload');
                  }
                }}
                className="qh-focus-ring rounded-[12px] border border-dashed border-[#B9DEC9] bg-[#F7F9F7] p-4 transition hover:border-[#1B7F5C] hover:bg-[#E7F4EE]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Camera
                      size={18}
                      weight="duotone"
                      className="mt-0.5 shrink-0 text-[#1B7F5C]"
                    />
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#14241E]">
                        支持上传演草纸照片，或微信/QQ 截图后直接{' '}
                        <kbd className="font-mono-num rounded border border-[#B9DEC9] bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#1B7F5C]">
                          {pasteShortcut}
                        </kbd>{' '}
                        粘贴
                        {needsMultimodalSetup
                          ? '（当前为离线规则兜底，配置多模态 API 后启用真实识图批改）'
                          : ' → 多模态模型按考研步骤分逐行批改'}
                      </p>
                      <p className="text-[11px] text-[#52665E]">
                        {!needsMultimodalSetup && state.aiConfig.provider === 'gemini_api'
                          ? state.aiConfig.connectionStatus === 'connected'
                            ? `已连通 ${state.aiConfig.lastVerifiedModel || state.aiConfig.geminiModel} 多模态视觉批改，自动定位推导错步并给出考研步骤分。`
                            : state.aiConfig.connectionStatus === 'error'
                              ? `当前 Gemini 接口异常，提交时将尝试重连并在失败后回退内置采分规则评阅。`
                              : `已配置 ${state.aiConfig.geminiModel}（待设置页验证连通性），支持按 ${pasteShortcut} 粘贴截图进行多模态批改。`
                          : !needsMultimodalSetup
                            ? `已启用外部模型多模态视觉批改，支持直接按 ${pasteShortcut} 粘贴截图按步骤分评阅。`
                            : `支持粘贴截图留档；当前未配置外部多模态视觉模型，交卷后仅按上方文字与采分规则兜底。`}
                        {q.gradingRubric && q.gradingRubric.length > 0
                          ? `（本题含 ${q.gradingRubric.length} 项考研采分步骤）`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={(el) => {
                        imageInputRefs.current[q.id] = el;
                      }}
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadImage(q.id, e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setScratchpadOpen((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
                        scratchpadOpen
                          ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                          : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface)] text-[var(--qh-ink)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)]'
                      }`}
                    >
                      <NotePencil size={14} weight="duotone" />
                      <span>{scratchpadOpen ? '收起演草纸画板' : '打开演草纸画板'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLanSnapTarget({
                          kind: 'scratchpad_grade',
                          questionId: q.id,
                        })
                      }
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent)] hover:text-white active:scale-[0.98]"
                    >
                      <QrCode size={14} weight="duotone" />
                      <span>手机扫码传演草纸</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => imageInputRefs.current[q.id]?.click()}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#1B7F5C] bg-white px-3 py-1.5 text-xs font-medium text-[#1B7F5C] transition hover:bg-[#E7F4EE] active:scale-[0.98]"
                    >
                      <Image size={14} weight="duotone" />
                      <span>
                        {draftImages[q.id] ? '更换演草纸照片' : '上传演草纸照片'}
                      </span>
                    </button>
                  </div>
                </div>

                {needsMultimodalSetup && (
                  <div className="mt-3">{renderMultimodalDisclosureBanner(true)}</div>
                )}

                {pasteNotice && (
                  <div className="mt-2.5 flex items-center gap-1.5 rounded-[8px] border border-[#B9DEC9] bg-[#E7F4EE] px-3 py-1.5 text-[11px] font-medium text-[#1B7F5C]">
                    <CheckCircle size={13} weight="fill" />
                    <span>{pasteNotice}</span>
                  </div>
                )}

                {draftImages[q.id] && (
                  <div className="mt-3 flex items-center gap-3 rounded-[10px] border border-[#DCE5DF] bg-white p-2.5">
                    <img
                      src={draftImages[q.id].dataUrl}
                      alt="演草纸照片预览"
                      className="h-16 w-24 rounded-[8px] border border-[#DCE5DF] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-xs font-medium text-[#14241E]">
                          {draftImages[q.id].fileName}
                        </p>
                        <span className="rounded-full bg-[#E7F4EE] px-2 py-0.5 text-[10px] font-semibold text-[#1B7F5C]">
                          {draftImages[q.id].source === 'scratchpad'
                            ? '演草纸画板附入'
                            : draftImages[q.id].source === 'lan_snap'
                              ? '手机扫码传图'
                              : draftImages[q.id].source === 'paste'
                                ? `${pasteShortcut} 剪贴板粘贴`
                                : '本地上传'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#52665E]">
                        已附加到本题答卷，交卷时自动送审按考研步骤分批改
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(q.id)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-1 text-xs font-medium text-[#C43131] transition hover:bg-[#F9DADA]"
                    >
                      <X size={12} />
                      <span>移除</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Prev / Next Navigation inside Card */}
        <div className="mt-6 flex items-center justify-between border-t border-[#DCE5DF] pt-4">
          <button
            type="button"
            disabled={activeQuestionIdx === 0}
            onClick={() => setActiveQuestionIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ArrowLeft size={14} />
            <span>上一题</span>
          </button>

          {activeQuestionIdx < activeQuiz.questions.length - 1 ? (
            <button
              type="button"
              onClick={() =>
                setActiveQuestionIdx((i) =>
                  Math.min(activeQuiz.questions.length - 1, i + 1)
                )
              }
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#15694B]"
            >
              <span>下一题</span>
              <ArrowRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              disabled={isGrading}
              onClick={() => void handleSubmitActiveQuiz()}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-5 py-2 text-xs font-medium text-white transition hover:bg-[#15694B] disabled:opacity-60"
            >
              {isGrading ? (
                <>
                  <ArrowsClockwise size={14} className="animate-spin" />
                  <span>AI 正在批改...</span>
                </>
              ) : (
                <>
                  <CheckCircle size={15} weight="fill" />
                  <span>提交交卷 · AI 智能批改</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );

    return (
      <div className="space-y-5 pb-8">
        {/* Quiz Top Bar */}
        <div className="qh-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={closeActiveQuiz}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
            >
              <ArrowLeft size={14} />
              <span>返回测评中心</span>
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-medium text-[#1B7F5C]">
                  {QUIZ_MODE_LABELS[activeQuiz.mode]}
                </span>
                {activeQuiz.composition && (
                  <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] text-[#52665E]">
                    60% 新学({activeQuiz.composition.recentCount}题) · 30% 错题(
                    {activeQuiz.composition.mistakeCount}题) · 10% 临界(
                    {activeQuiz.composition.criticalCount}题)
                  </span>
                )}
              </div>
              <h1 className="mt-1 text-lg font-semibold text-[#14241E]">
                <MathText text={activeQuiz.title} />
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isCompleted && (
              <button
                type="button"
                aria-pressed={scratchpadOpen}
                onClick={() => setScratchpadOpen((prev) => !prev)}
                className={`qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition active:scale-[0.98] ${
                  scratchpadOpen
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs hover:bg-[var(--qh-accent-hover)]'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)]'
                }`}
              >
                <NotePencil
                  size={15}
                  weight={scratchpadOpen ? 'fill' : 'duotone'}
                  className={scratchpadOpen ? 'text-white' : 'text-[var(--qh-accent)]'}
                />
                <span>演草纸画板</span>
                <kbd
                  className={`font-mono-num rounded-[5px] border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                    scratchpadOpen
                      ? 'border-white/30 bg-white/15 text-white'
                      : 'border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
                  }`}
                >
                  S
                </kbd>
              </button>
            )}
            <div className="font-mono-num flex items-center gap-1.5 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs font-semibold text-[#14241E]">
              <Timer size={15} className="text-[#1B7F5C]" />
              <span>{formatDuration(elapsedSec)}</span>
            </div>
            <div className="font-mono-num rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3 py-1.5 text-xs text-[#52665E]">
              及格线{' '}
              <strong className="text-[#14241E]">
                {activeQuiz.passThreshold} 分
              </strong>
            </div>
            {!isCompleted && (
              <div className="font-mono-num rounded-[10px] bg-[#E7F4EE] px-3 py-1.5 text-xs font-semibold text-[#1B7F5C]">
                已答 {answeredCount} / {activeQuiz.questions.length}
              </div>
            )}
          </div>
        </div>

        {/* Completed Exam Summary & Structured Grading Review */}
        {isCompleted ? (
          <div className="space-y-6">
            {/* Explicit Post-Grading AI Engine Attribution Banner */}
            {(() => {
              const gradingAttr: AiRuntimeAttribution =
                activeQuiz.attribution ??
                displayReport?.attribution ??
                Object.values(activeQuiz.answers).find((r) => r.attribution)
                  ?.attribution ?? {
                  engine: 'builtin',
                  model: 'builtin-rubric',
                  isLiveExternal: false,
                  timestamp: activeQuiz.submittedAt || new Date().toISOString(),
                };
              const latency = formatExamAttributionLatency(gradingAttr.latencyMs);
              const isFallback = !gradingAttr.isLiveExternal && Boolean(gradingAttr.fallbackReason);
              return (
                <div
                  data-ai-attribution-banner={
                    gradingAttr.isLiveExternal
                      ? 'live'
                      : isFallback
                        ? 'fallback'
                        : 'builtin'
                  }
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-xs ${
                    gradingAttr.isLiveExternal
                      ? 'border-[#B9DEC9] bg-[#E7F4EE] text-[#15694B]'
                      : isFallback
                        ? 'border-[#F2D6A2] bg-[#FEF6E7] text-[#B4690E]'
                        : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {gradingAttr.isLiveExternal ? (
                      <Sparkle size={16} weight="fill" className="shrink-0" />
                    ) : isFallback ? (
                      <WarningCircle size={16} weight="fill" className="shrink-0" />
                    ) : (
                      <Cpu size={16} weight="duotone" className="shrink-0" />
                    )}
                    <span className="font-semibold">
                      {gradingAttr.isLiveExternal
                        ? `本次阅卷引擎：${getExamAttributionTitle(gradingAttr)}${latency}`
                        : isFallback
                          ? `本次阅卷引擎：内置离线引擎（原因：${gradingAttr.fallbackReason}）`
                          : `本次阅卷引擎：内置离线引擎（考研采分规则评阅）${latency}`}
                    </span>
                  </div>
                  {!gradingAttr.isLiveExternal && onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('settings')}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-current/25 bg-white px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-90"
                    >
                      <span>{isFallback ? '前往排查 Gemini 设置' : '配置真实 Gemini 阅卷'}</span>
                    </button>
                  )}
                </div>
              );
            })()}

            {displayReport ? (
              renderReportAnalytics(displayReport, false)
            ) : (
              <div className="qh-card flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <h2 className="text-lg font-semibold text-[#14241E]">
                    本次测评已完成批改
                  </h2>
                  <p className="text-xs text-[#52665E]">
                    FSRS 间隔参数与考研错题本已同步更新。
                  </p>
                </div>
                <div className="font-mono-num text-3xl font-bold text-[#1B7F5C]">
                  {activeQuiz.totalScore ?? 0} 分
                </div>
              </div>
            )}

            {/* Question-by-Question AI Graded Review */}
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[#14241E]">
                <ClipboardText
                  size={18}
                  weight="duotone"
                  className="text-[#1B7F5C]"
                />
                <span>逐题 AI 考研步骤分批改与解析</span>
              </h3>

              {activeQuiz.questions.map((q, idx) => {
                const record = activeQuiz.answers[q.id];
                const course = courseMap.get(q.courseId);
                const node = nodeMap.get(q.nodeId);
                const isCorrect = record?.isCorrect ?? false;

                return (
                  <div key={q.id} className="qh-card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-mono-num inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold text-white ${
                            isCorrect ? 'bg-[#1B7F5C]' : 'bg-[#C43131]'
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
                        {node && (
                          <span className="text-xs text-[#7C8F87]">
                            · <MathText text={node.title} />
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {record?.bandEstimate && (
                          <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B7F5C]">
                            {record.bandEstimate}
                          </span>
                        )}
                        {!isCorrect && record?.errorTag && (
                          <span className="rounded-full border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-0.5 text-[11px] font-semibold text-[#C43131]">
                            错因：{record.errorTag}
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
                          <span>{record?.score ?? 0} 分</span>
                        </span>
                      </div>
                    </div>

                    {q.passage && (
                      <details className="mt-3 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] px-3.5 py-2.5 text-xs">
                        <summary className="cursor-pointer font-medium text-[#1B7F5C]">
                          展开阅读原文：{q.passage.title}（{q.passage.source}）
                        </summary>
                        <div className="mt-2.5 space-y-2 leading-relaxed text-[#14241E]">
                          {q.passage.paragraphs.map((p, pIdx) => (
                            <p key={pIdx}>
                              {renderPassageParagraph(
                                p,
                                q.passage?.highlightSentence
                              )}
                            </p>
                          ))}
                        </div>
                      </details>
                    )}

                    <div className="mt-3 text-sm font-medium leading-relaxed text-[#14241E]">
                      <MathText text={q.prompt} />
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-3 text-xs">
                        <span className="font-semibold text-[#52665E]">
                          你的作答：
                        </span>
                        <div className="mt-1 whitespace-pre-wrap leading-relaxed text-[#14241E]">
                          <MathText
                            text={formatAnswerDisplay(record?.userAnswer)}
                          />
                        </div>
                        {record?.imageDataUrl && (
                          <div className="mt-2">
                            <img
                              src={record.imageDataUrl}
                              alt="已提交的演草纸照片"
                              className="max-h-36 rounded-[8px] border border-[#DCE5DF] object-contain"
                            />
                          </div>
                        )}
                      </div>

                      <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/45 p-3 text-xs">
                        <span className="font-semibold text-[#1B7F5C]">
                          参考答案：
                        </span>
                        <div className="mt-1 whitespace-pre-wrap leading-relaxed text-[#14241E]">
                          <MathText
                            text={formatAnswerDisplay(q.correctAnswer)}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Structured Step-by-Step Feedback & AI Diagnosis */}
                    <div className="mt-3 space-y-2.5 rounded-[10px] border border-[#DCE5DF] bg-white p-3.5 text-xs leading-relaxed text-[#14241E]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#1B7F5C]">
                            <Sparkle size={13} weight="fill" />
                            AI 考研导师批改评语与解析：
                          </span>
                          {renderExamAttributionPill(record?.attribution)}
                        </div>
                        {record?.bandEstimate && (
                          <span className="font-mono-num text-[11px] font-medium text-[#52665E]">
                            评定档位：{record.bandEstimate}
                          </span>
                        )}
                      </div>
                      <div className="text-[#52665E]">
                        <MathText text={record?.aiFeedback || q.explanation} />
                      </div>

                      {record?.stepBreakdown &&
                        record.stepBreakdown.length > 0 && (
                          <div className="mt-2 rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] p-2.5">
                            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#14241E]">
                              <ListChecks
                                size={13}
                                weight="duotone"
                                className="text-[#1B7F5C]"
                              />
                              <span>步骤分 / 采分点逐行核查</span>
                            </div>
                            <ul className="space-y-1">
                              {record.stepBreakdown.map((step, sIdx) => (
                                <li
                                  key={sIdx}
                                  className="flex items-start gap-2 text-[11.5px] text-[#14241E]"
                                >
                                  <span className="font-mono-num mt-0.5 text-[10px] font-semibold text-[#1B7F5C]">
                                    {sIdx + 1}.
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <MathText text={step} />
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Actions */}
            <div className="flex flex-wrap items-center justify-end gap-3">
              {unresolvedMistakes.length > 0 && (
                <button
                  type="button"
                  onClick={() => startMistakeDrill()}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC] px-4 py-2 text-sm font-medium text-[#C43131] transition hover:bg-[#F9DADA]"
                >
                  <Repeat size={15} />
                  <span>一键刷错题</span>
                </button>
              )}
              <button
                type="button"
                onClick={closeActiveQuiz}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-5 py-2 text-sm font-medium text-white transition hover:bg-[#15694B]"
              >
                <span>完成复盘，返回测评中心</span>
              </button>
            </div>
          </div>
        ) : hasSplitPassage && currentQuestion?.passage ? (
          /* English I Split-View Reading Comprehension Layout (lg:grid-cols-12, 7 + 5) */
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left 7 Cols: Scrollable English Passage Card */}
              <div className="min-w-0 lg:col-span-7">
                <PassageReaderCard
                  passage={currentQuestion.passage}
                  onLookupWord={lookupReadingWord}
                  onSaveToFlashcards={saveWordLookupToFlashcards}
                />
              </div>

              {/* Right 5 Cols: Question & Choices + Compact Answer Sheet */}
              <div className="min-w-0 space-y-4 lg:col-span-5">
                {renderActiveQuestionCard(currentQuestion)}
                {renderAnswerSheetCard(true)}
              </div>
            </div>

            {scratchpadOpen && (
              <ScratchpadCanvas
                theme={theme}
                isMac={isMac}
                sheetKey={`${activeQuiz.id}:${currentQuestion.id}`}
                subtitle={`第 ${activeQuestionIdx + 1} 题 · ${
                  courseMap.get(currentQuestion.courseId)?.shortName || '演草纸'
                }`}
                onCaptureImage={
                  currentQuestion.type === 'short_answer' ||
                  currentQuestion.type === 'feynman'
                    ? (dataUrl) =>
                        handleAttachScratchpadImage(currentQuestion.id, dataUrl)
                    : undefined
                }
                isAttached={
                  draftImages[currentQuestion.id]?.source === 'scratchpad'
                }
                onClose={() => setScratchpadOpen(false)}
                canvasHeightClassName="h-[340px] sm:h-[380px]"
              />
            )}
          </div>
        ) : scratchpadOpen && currentQuestion ? (
          /* Side-by-Side Scratchpad Layout on wide screens (xl: 7 + 5), neatly docked below question on narrow screens */
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 xl:grid-rows-[auto_1fr] xl:items-start">
            <div className="min-w-0 xl:col-span-7">
              {renderActiveQuestionCard(currentQuestion)}
            </div>

            <div className="min-w-0 xl:col-span-5 xl:row-span-2 xl:sticky xl:top-4">
              <ScratchpadCanvas
                theme={theme}
                isMac={isMac}
                sheetKey={`${activeQuiz.id}:${currentQuestion.id}`}
                subtitle={`第 ${activeQuestionIdx + 1} 题 · ${
                  courseMap.get(currentQuestion.courseId)?.shortName || '演草纸'
                }`}
                onCaptureImage={
                  currentQuestion.type === 'short_answer' ||
                  currentQuestion.type === 'feynman'
                    ? (dataUrl) =>
                        handleAttachScratchpadImage(currentQuestion.id, dataUrl)
                    : undefined
                }
                isAttached={
                  draftImages[currentQuestion.id]?.source === 'scratchpad'
                }
                onClose={() => setScratchpadOpen(false)}
              />
            </div>

            <div className="min-w-0 xl:col-span-7">
              {renderAnswerSheetCard(true)}
            </div>
          </div>
        ) : (
          /* Standard Active Quiz Layout (8 + 4) */
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="min-w-0 space-y-4 lg:col-span-8">
              {currentQuestion && renderActiveQuestionCard(currentQuestion)}
            </div>

            <div className="min-w-0 space-y-4 lg:col-span-4">
              {renderAnswerSheetCard(false)}

              <div className="rounded-[14px] border border-[#DCE5DF] bg-[#F7F9F7] p-4 text-xs text-[#52665E]">
                <div className="flex items-center gap-1.5 font-semibold text-[#14241E]">
                  <Lightbulb
                    size={15}
                    weight="duotone"
                    className="text-[#1B7F5C]"
                  />
                  <span>考研闭环验收机制</span>
                </div>
                <p className="mt-1.5 leading-relaxed">
                  交卷后自动更新每个知识点的 FSRS 稳定度与掌握度；答错题自动归入考研错题本并标注错因标签，纳入周测 30% 回测池。
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Compact Keyboard Shortcut Hint Strip inside Active Runner */}
        {!isCompleted && (
          <div
            data-exam-keyboard-hints="true"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-2.5 text-[11.5px] text-[var(--qh-ink-secondary)]"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--qh-ink)]">
                <Keyboard
                  size={14}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <span>键盘流快捷键</span>
              </span>

              <span
                className={`inline-flex items-center gap-1.5 ${
                  currentQuestion &&
                  (currentQuestion.type === 'single' ||
                    currentQuestion.type === 'multi')
                    ? 'text-[var(--qh-ink)]'
                    : 'opacity-55'
                }`}
              >
                <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                  1
                </kbd>
                <span className="text-[var(--qh-ink-muted)]">–</span>
                <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                  4
                </kbd>
                <span>选择 A–D 选项</span>
              </span>

              <span className="inline-flex items-center gap-1.5">
                <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                  ←
                </kbd>
                <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                  →
                </kbd>
                <span>切题</span>
              </span>

              <span className="inline-flex items-center gap-1.5">
                <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                  S
                </kbd>
                <span>{scratchpadOpen ? '收起演草纸' : '打开演草纸'}</span>
              </span>

              {scratchpadOpen && (
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="font-mono-num rounded-[5px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                    {isMac ? '⌘Z' : 'Ctrl+Z'}
                  </kbd>
                  <span>撤销演草笔画</span>
                </span>
              )}
            </div>

            <span className="text-[11px] text-[var(--qh-ink-muted)]">
              输入框打字或弹窗打开时自动暂停单键快捷键
            </span>
          </div>
        )}
        {renderLanSnapModal()}
      </div>
    );
  }

  // ============================================================================
  // 5-Tab Exam Center Hub View
  // ============================================================================
  const SUB_TABS: Array<{
    id: ExamSubTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'after_class',
      label: '随堂练习',
      icon: <Lightning size={16} weight="duotone" />,
    },
    {
      id: 'weekly',
      label: '周测中心',
      icon: <Exam size={16} weight="duotone" />,
    },
    {
      id: 'monthly',
      label: '月考模拟',
      icon: <Trophy size={16} weight="duotone" />,
    },
    {
      id: 'full_mock',
      label: '全真模拟考场（3h）',
      icon: <ClockCountdown size={16} weight="duotone" />,
      badge: state.fullMockReports.length,
    },
    {
      id: 'mistakes',
      label: '错题本 & 历史成绩',
      icon: <Notebook size={16} weight="duotone" />,
      badge: unresolvedMistakes.length,
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-medium text-[#1B7F5C]">
              <Exam size={14} weight="duotone" />
              28 考研高强度测评闭环
            </span>
            <span className="font-mono-num text-xs text-[#7C8F87]">
              达标及格线 {state.supervision.passThreshold}% · 题库共{' '}
              {state.questions.length} 题
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14241E]">
            考研测评中心与智能错题本
          </h1>
          <p className="text-sm text-[#52665E]">
            四科 500 分两天全真模拟 · 演草纸画板与拍照步骤分批改 · 英语一双栏阅读与写作评阅 · 周测 60/30/10 黄金配比。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setBankModalOpen(true)}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-sm font-medium text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] active:scale-[0.98]"
          >
            <Database
              size={16}
              weight="duotone"
              className="text-[var(--qh-accent)]"
            />
            <span>题库管理与批量补题</span>
            <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
              {state.questions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => startMistakeDrill()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC] px-3.5 py-2 text-sm font-medium text-[#C43131] transition hover:bg-[#F9DADA] active:scale-[0.98]"
          >
            <Repeat size={16} weight="bold" />
            <span>一键刷错题</span>
            {unresolvedMistakes.length > 0 && (
              <span className="font-mono-num rounded-full bg-[#C43131] px-1.5 py-0.5 text-[11px] font-semibold text-white">
                {unresolvedMistakes.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => startExam('weekly')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#15694B] active:scale-[0.98]"
          >
            <Exam size={16} weight="fill" />
            <span>立即开启周测</span>
          </button>
        </div>
      </div>

      {/* 4 Sub-Tabs Navigation Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#DCE5DF] pb-3">
        {SUB_TABS.map((tab) => {
          const active = examSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setExamSubTab(tab.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border px-4 py-2 text-sm font-medium transition active:scale-[0.98] ${
                active
                  ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white shadow-xs'
                  : 'border-[#DCE5DF] bg-white text-[#52665E] hover:border-[#B9DEC9] hover:text-[#14241E]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span
                  className={`font-mono-num rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-[#FCECEC] text-[#C43131]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: 随堂练习 (after_class)                                        */}
      {/* ==================================================================== */}
      {examSubTab === 'after_class' && (
        <div className="space-y-5">
          {/* Course Filter + Fast Search across all 38 nodes / 156 questions */}
          <div className="qh-card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#52665E]">
                  <Funnel size={14} />
                  按考研科目筛选：
                </span>
                <button
                  type="button"
                  onClick={() => setCourseFilter('all')}
                  className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                    courseFilter === 'all'
                      ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                      : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                  }`}
                >
                  全部课程 ({state.questions.length} 题)
                </button>
                {state.courses.map((c) => {
                  const qCount = state.questions.filter(
                    (q) => q.courseId === c.id
                  ).length;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCourseFilter(c.id)}
                      className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                        courseFilter === c.id
                          ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                          : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                      }`}
                    >
                      {c.shortName} ({qCount})
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-64">
                <MagnifyingGlass
                  size={14}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#7C8F87]"
                />
                <input
                  type="text"
                  value={nodeSearch}
                  onChange={(e) => setNodeSearch(e.target.value)}
                  placeholder="快速检索节点 / 考点..."
                  className="qh-focus-ring w-full rounded-[9px] border border-[#DCE5DF] bg-[#F7F9F7] py-1.5 pr-3 pl-8 text-xs text-[#14241E] placeholder:text-[#7C8F87] focus:bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7C8F87]">
              <span>
                每节随堂练含单选 / 多选 / 演草纸计算推导或英语阅读写作
              </span>
              <span className="font-mono-num">
                当前显示 {filteredNodes.length} 个考点节点 · 共{' '}
                {filteredQuestionCount} 道考题
              </span>
            </div>
          </div>

          {/* English I Reading Comprehension 6-Passage Quick-Launch Card */}
          {(courseFilter === 'all' || courseFilter === 'course-eng1') &&
            readingPassages.length > 0 && (
              <section className="qh-card p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
                        <BookOpenText size={14} weight="duotone" />
                        <span>双栏沉浸精读 · 同义替换定位</span>
                      </span>
                      <span className="font-mono-num text-xs text-[#7C8F87]">
                        {readingPassages.length} 篇全真风格文章 ·{' '}
                        {readingPassages.reduce(
                          (sum, p) => sum + p.questions.length,
                          0
                        )}{' '}
                        道阅读真题风精编题
                      </span>
                    </div>
                    <h2 className="mt-1.5 text-base font-semibold text-[#14241E]">
                      英语一阅读专项（{readingPassages.length} 篇全真风格文章）
                    </h2>
                  </div>
                  <span className="text-xs text-[#52665E]">
                    点击任意篇章直接进入左文右题双栏精读与定位句高亮解析
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {readingPassages.map((item, idx) => (
                    <div
                      key={item.title}
                      className="flex flex-col justify-between rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3.5 transition hover:border-[#B9DEC9] hover:bg-white"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#1B7F5C]">
                            Text {idx + 1}
                          </span>
                          <span className="font-mono-num text-[11px] text-[#7C8F87]">
                            {item.passage.paragraphs.length} 段 ·{' '}
                            {item.questions.length} 题
                          </span>
                        </div>
                        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-[#14241E]">
                          {item.title}
                        </h3>
                        <p className="truncate text-[11px] text-[#52665E]">
                          {item.source}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => openReadingPassage(item.title)}
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[#B9DEC9] bg-white px-3 py-1.5 text-xs font-medium text-[#1B7F5C] transition hover:bg-[#1B7F5C] hover:text-white active:scale-[0.98]"
                      >
                        <BookOpenText size={13} weight="duotone" />
                        <span>进入双栏精读</span>
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {filteredNodes.map((node) => {
              const course = courseMap.get(node.courseId);
              const due = isNodeDue(node);
              const retPct = Math.round(
                calculateRetrievability(node.fsrs) * 100
              );
              const nodeQs = state.questions.filter(
                (q) => q.nodeId === node.id
              );
              const hasReadingPassage = nodeQs.some((q) => Boolean(q.passage));
              const hasSubjective = nodeQs.some(
                (q) => q.type === 'short_answer' || q.type === 'feynman'
              );

              return (
                <div
                  key={node.id}
                  className="qh-card flex flex-col justify-between p-4 transition hover:border-[#B9DEC9]"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
                          {course?.shortName || '课程'}
                        </span>
                        <span className="text-[11px] text-[#7C8F87]">
                          {node.chapter}
                        </span>
                        {hasReadingPassage && (
                          <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10px] font-medium text-[#1B7F5C]">
                            双栏阅读
                          </span>
                        )}
                        {hasSubjective && (
                          <span className="rounded-full border border-[#DCE5DF] bg-white px-2 py-0.5 text-[10px] font-medium text-[#52665E]">
                            支持演草纸批改
                          </span>
                        )}
                      </div>
                      {due ? (
                        <span className="rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2 py-0.5 text-[11px] font-medium text-[#B4690E]">
                          FSRS 到期复测
                        </span>
                      ) : (
                        <span className="font-mono-num text-[11px] text-[#7C8F87]">
                          留存率 {retPct}%
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-semibold text-[#14241E]">
                      <MathText text={node.title} />
                    </h3>
                    <div className="line-clamp-2 text-xs text-[#52665E]">
                      <MathText text={node.summary} />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#DCE5DF] pt-3">
                    <div className="flex items-center gap-2.5">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#EFF4F0]">
                        <div
                          className={`h-full rounded-full ${
                            node.mastery >= 60 ? 'bg-[#1B7F5C]' : 'bg-[#B4690E]'
                          }`}
                          style={{ width: `${node.mastery}%` }}
                        />
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-[#14241E]">
                        掌握 {node.mastery}%
                      </span>
                      <span className="font-mono-num text-[11px] text-[#7C8F87]">
                        · {nodeQs.length} 题
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => startAfterClassQuiz(node.id)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#15694B] active:scale-[0.98]"
                    >
                      <Lightning size={13} weight="fill" />
                      <span>开始随堂练习</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: 周测中心 (weekly — Explicit 60% / 30% / 10% Composition)      */}
      {/* ==================================================================== */}
      {examSubTab === 'weekly' && (
        <div className="space-y-5">
          <div className="qh-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
                    透明组卷公式 · 60% / 30% / 10%
                  </span>
                  <span className="text-xs text-[#7C8F87]">
                    固定周测日：每
                    {WEEKDAY_NAMES[state.supervision.weeklyExamDay] || '周日'}
                  </span>
                </div>
                <h2 className="text-xl font-semibold text-[#14241E]">
                  28 考研本周闭环综合周测（共 10 题）
                </h2>
                <p className="text-xs text-[#52665E]">
                  严格依照遗忘规律与薄弱点比例自动抽取数二、英语一与专业课核心题，支持演草纸 {pasteShortcut} 粘贴步骤分批改。
                </p>
              </div>

              <button
                type="button"
                onClick={() => startExam('weekly')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#15694B] active:scale-[0.98]"
              >
                <Exam size={17} weight="fill" />
                <span>开始本周周测（10 题）</span>
              </button>
            </div>

            {/* Visual 60 / 30 / 10 Stacked Bar */}
            <div className="mt-6 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-[#52665E]">
                <span>本次周测抽题结构占比</span>
                <span className="font-mono-num text-[#14241E]">
                  6 题新学 + 3 题错题 + 1 题遗忘临界 = 10 题
                </span>
              </div>
              <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#EFF4F0]">
                <div
                  className="bg-[#1B7F5C] transition-all"
                  style={{ width: '60%' }}
                  title="60% 本周新学与近期节点"
                />
                <div
                  className="bg-[#C43131] transition-all"
                  style={{ width: '30%' }}
                  title="30% 历史错题回归"
                />
                <div
                  className="bg-[#B4690E] transition-all"
                  style={{ width: '10%' }}
                  title="10% 遗忘临界点抢救"
                />
              </div>
            </div>

            {/* 3 Transparent Breakdown Cards */}
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* 60% */}
              <div className="rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE]/45 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1B7F5C]">
                    本周新学与近期节点
                  </span>
                  <span className="font-mono-num rounded-full bg-[#1B7F5C] px-2.5 py-0.5 text-xs font-bold text-white">
                    60% · 6 题
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#52665E]">
                  优先覆盖近 7 天主攻的数学二、英语一及核心节点：
                </p>
                <ul className="mt-2.5 space-y-1.5">
                  {weeklyPreview.recentNodes.slice(0, 3).map((n) => (
                    <li
                      key={n.id}
                      className="flex items-center justify-between gap-2 text-xs text-[#14241E]"
                    >
                      <span className="truncate">
                        • <MathText text={n.title} />
                      </span>
                      <span className="font-mono-num shrink-0 text-[11px] text-[#1B7F5C]">
                        {n.mastery}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 30% */}
              <div className="rounded-[12px] border border-[#F3BEBE] bg-[#FCECEC]/75 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#C43131]">
                    历史错题回归检验
                  </span>
                  <span className="font-mono-num rounded-full bg-[#C43131] px-2.5 py-0.5 text-xs font-bold text-white">
                    30% · 3 题
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#52665E]">
                  从当前{' '}
                  <strong className="font-mono-num text-[#C43131]">
                    {weeklyPreview.mistakeCount} 道
                  </strong>{' '}
                  未攻克考研错题中按错次优先抽取回测：
                </p>
                <ul className="mt-2.5 space-y-1.5">
                  {unresolvedMistakes.slice(0, 3).map((m) => {
                    const n = nodeMap.get(m.nodeId);
                    return (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-2 text-xs text-[#14241E]"
                      >
                        <span className="truncate">
                          • <MathText text={n?.title || '高频错题'} />
                        </span>
                        <span className="font-mono-num shrink-0 text-[11px] text-[#C43131]">
                          错 {m.wrongCount} 次
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* 10% */}
              <div className="rounded-[12px] border border-[#F2D6A2] bg-[#FEF6E7]/65 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#B4690E]">
                    FSRS 遗忘临界点抢救
                  </span>
                  <span className="font-mono-num rounded-full bg-[#B4690E] px-2.5 py-0.5 text-xs font-bold text-white">
                    10% · 1 题
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#52665E]">
                  精准定位记忆留存概率最低的临界节点进行抢救提取：
                </p>
                <ul className="mt-2.5 space-y-1.5">
                  {weeklyPreview.criticalNodes.slice(0, 3).map((n) => (
                    <li
                      key={n.id}
                      className="flex items-center justify-between gap-2 text-xs text-[#14241E]"
                    >
                      <span className="truncate">
                        • <MathText text={n.title} />
                      </span>
                      <span className="font-mono-num shrink-0 text-[11px] text-[#B4690E]">
                        R={Math.round(calculateRetrievability(n.fsrs) * 100)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Weekly Exam History */}
          {state.examReports.filter((r) => r.mode === 'weekly').length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[#14241E]">
                近期周测成绩分析
              </h3>
              {state.examReports
                .filter((r) => r.mode === 'weekly')
                .slice(0, 2)
                .map((report) => (
                  <div key={report.id} className="qh-card p-5">
                    {renderReportAnalytics(report, true)}
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: 月考模拟 (monthly — Cross-Course + Radar/Bar + Rebalance)     */}
      {/* ==================================================================== */}
      {examSubTab === 'monthly' && (
        <div className="space-y-5">
          {/* Monthly Mock Launch Card */}
          <div className="qh-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B7F5C]">
                    28 考研全科综合模考
                  </span>
                  <span className="font-mono-num text-xs text-[#7C8F87]">
                    每月 {state.supervision.monthlyExamDay} 日定期综合模考
                  </span>
                </div>
                <h2 className="text-xl font-semibold text-[#14241E]">
                  月度考研全科综合模拟考（12 题 · 计时验收）
                </h2>
                <p className="max-w-2xl text-xs leading-relaxed text-[#52665E]">
                  按当前阶段权重覆盖全部 {state.courses.length}{' '}
                  门科目（数二、英语一、南大生物学专业课与政治），考后生成雷达/得分柱图并支持一键重排下阶段权重。
                </p>
              </div>

              <button
                type="button"
                onClick={() => startExam('monthly')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#15694B] active:scale-[0.98]"
              >
                <Trophy size={17} weight="fill" />
                <span>开启跨学科月考模拟</span>
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3">
                <span className="text-[11px] text-[#7C8F87]">覆盖考研科目</span>
                <p className="font-mono-num mt-1 text-lg font-semibold text-[#14241E]">
                  {state.courses.length} 门
                </p>
              </div>
              <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3">
                <span className="text-[11px] text-[#7C8F87]">标准题量</span>
                <p className="font-mono-num mt-1 text-lg font-semibold text-[#14241E]">
                  12 题
                </p>
              </div>
              <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3">
                <span className="text-[11px] text-[#7C8F87]">达标线</span>
                <p className="font-mono-num mt-1 text-lg font-semibold text-[#1B7F5C]">
                  ≥ {state.supervision.passThreshold} 分
                </p>
              </div>
              <div className="rounded-[12px] border border-[#DCE5DF] bg-[#F7F9F7] p-3">
                <span className="text-[11px] text-[#7C8F87]">多模态批改</span>
                <p className="mt-1 text-sm font-semibold text-[#14241E]">
                  演草纸 {pasteShortcut} 识图
                </p>
              </div>
            </div>
          </div>

          {/* Latest Monthly / Comprehensive Transcript & Subject Mastery Charts */}
          {latestComprehensiveReport && (
            <div className="qh-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-semibold text-[#14241E]">
                  <ChartBar
                    size={18}
                    weight="duotone"
                    className="text-[#1B7F5C]"
                  />
                  <span>最近一次综合考成绩单与学科掌握度分析</span>
                </h3>
                <span className="font-mono-num text-xs text-[#7C8F87]">
                  记录编号 {latestComprehensiveReport.id}
                </span>
              </div>
              {renderReportAnalytics(latestComprehensiveReport, false)}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3.5: 考研两天四场模拟周 · 500 分南大录线雷达 (full_mock)          */}
      {/* ==================================================================== */}
      {examSubTab === 'full_mock' && (() => {
        const sortedFullMocks = [...state.fullMockReports].sort(
          (a, b) =>
            new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
        );
        const radarSummary = computeFourSubjectRadarSummary(state.fullMockReports);
        const day1Slots = radarSummary.subjects.filter((s) => s.dayGroup === 1);
        const day2Slots = radarSummary.subjects.filter((s) => s.dayGroup === 2);

        const renderFullMockSubjectIcon = (
          subject: FullMockSubject,
          size = 15
        ): React.ReactNode => {
          if (subject === 'politics_100') {
            return <Scales size={size} weight="duotone" />;
          }
          if (subject === 'english1_100') {
            return <Translate size={size} weight="duotone" />;
          }
          if (subject === 'math2_150') {
            return <MathOperations size={size} weight="duotone" />;
          }
          return <Dna size={size} weight="duotone" />;
        };

        const radarChartData = radarSummary.subjects.map((slot) => ({
          axis: `${slot.shortTitle}(${slot.maxScore})`,
          shortTitle: slot.shortTitle,
          actualPct: slot.latestPct,
          safePct: slot.safeLinePct,
          latestScore: slot.latestScore,
          bestScore: slot.bestScore,
          safeLine: slot.safeLine,
          passLine: slot.passLine,
          maxScore: slot.maxScore,
          gapToSafeLine: slot.gapToSafeLine,
        }));

        const maxTotal = Math.max(1, radarSummary.maxTotal);
        const actualTotalPct = Math.max(
          0,
          Math.min(100, (radarSummary.compositeTotal / maxTotal) * 100)
        );
        const projectedTotalPct =
          radarSummary.projectedTotal !== null
            ? Math.max(
                0,
                Math.min(100, (radarSummary.projectedTotal / maxTotal) * 100)
              )
            : 0;
        const totalPassPct = (radarSummary.passLine / maxTotal) * 100;
        const totalSafePct = (radarSummary.safeLine / maxTotal) * 100;

        const gaugeFillClass = !radarSummary.hasAnyMock
          ? 'bg-[var(--qh-border-strong)]'
          : radarSummary.compositeStatus === 'safe'
            ? 'bg-[var(--qh-accent)]'
            : radarSummary.compositeStatus === 'above_pass'
              ? 'bg-[var(--qh-warn)]'
              : 'bg-[var(--qh-danger)]';

        const renderScheduleDayCard = (
          dayTitle: string,
          daySubtitle: string,
          dayPointsLabel: string,
          slots: typeof day1Slots
        ) => (
          <div className="qh-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--qh-border)] pb-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                  <CalendarCheck size={13} weight="duotone" />
                  <span>{dayTitle}</span>
                </span>
                <span className="text-xs font-medium text-[var(--qh-ink-secondary)]">
                  {daySubtitle}
                </span>
              </div>
              <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-ink-muted)]">
                {dayPointsLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {slots.map((slot) => {
                const isTopRoi =
                  radarSummary.highestRoiSubject?.subject === slot.subject;
                const scorePillClass =
                  slot.status === 'safe'
                    ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                    : slot.status === 'above_pass'
                      ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                      : slot.status === 'below_pass'
                        ? 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)]';

                return (
                  <div
                    key={slot.subject}
                    data-mock-subject-card={slot.subject}
                    className={`flex flex-col justify-between rounded-[12px] border p-3.5 space-y-3 transition ${
                      isTopRoi
                        ? 'border-[var(--qh-accent)] bg-[var(--qh-surface-elevated)] ring-1 ring-[var(--qh-accent)]/20'
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] hover:border-[var(--qh-accent-border)]'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono-num text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                          {slot.dayLabel} · {slot.window}
                        </span>
                        <span className="font-mono-num rounded-[6px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                          {slot.maxScore} 分
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                            {renderFullMockSubjectIcon(slot.subject, 16)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h3 className="truncate text-sm font-semibold text-[var(--qh-ink)]">
                                {slot.shortTitle}
                              </h3>
                              {isTopRoi && (
                                <span className="shrink-0 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--qh-accent-ink)]">
                                  高 ROI
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`font-mono-num shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${scorePillClass}`}
                        >
                          {slot.latestScore !== null
                            ? `${slot.latestScore} 分`
                            : '待首考'}
                        </span>
                      </div>

                      <p className="text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                        {slot.sectionsSummary}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[10.5px] font-mono-num">
                        <span className="text-[var(--qh-warn)]">
                          复试 {slot.passLine}+
                        </span>
                        <span className="text-[var(--qh-accent-ink)]">
                          稳录 {slot.safeLine}+
                        </span>
                        <span className="text-[var(--qh-ink-muted)]">
                          {slot.attempts > 0 ? `已考 ${slot.attempts} 场` : '180m 闭卷'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => startFullMockExam(slot.subject)}
                      className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--qh-accent)] px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
                    >
                      <FlagCheckered size={14} weight="fill" />
                      <span>立即开考 (180m)</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );

        return (
          <div className="space-y-5">
            {/* Block 1: Real 2-Day 4-Subject Kaoyan Mock Timetable */}
            <section
              data-four-subject-timetable="true"
              className="space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                    <ClockCountdown size={14} weight="duotone" />
                    <span>考研两天四场模拟周</span>
                  </span>
                  <span className="text-xs text-[var(--qh-ink-secondary)]">
                    完全还原初试两天四科 180 分钟实考节奏，支持内置演草纸画板与 {pasteShortcut} 贴图步骤分批改
                  </span>
                </div>
                <span className="font-mono-num text-xs font-semibold text-[var(--qh-ink-muted)]">
                  总分 500 分制 · 已完成 {radarSummary.completedSubjectCount} / 4 科
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {renderScheduleDayCard(
                  'Day 1 · 第一天',
                  '公共课联考（政治 + 英语一）',
                  '合计 200 分',
                  day1Slots
                )}
                {renderScheduleDayCard(
                  'Day 2 · 第二天',
                  '业务课核心（数学二 + 南大生物学）',
                  '合计 300 分',
                  day2Slots
                )}
              </div>
            </section>

            {/* Block 2: 500-Point NJU Biology Admission Radar + 340/375 Gauge + 10h ROI */}
            <section
              data-nju-500-radar-card="true"
              className="qh-card p-5 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                      <GraduationCap size={14} weight="fill" />
                      <span>500 分南大生物学录线对照雷达</span>
                    </span>
                    <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                      四科进度 {radarSummary.completedSubjectCount} / 4 · 累计 {radarSummary.totalReports} 场实考
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[var(--qh-ink)]">
                    四科均衡度雷达 · 340 复试线 / 375 稳录线进度与 10 小时 ROI 提分诊断
                  </h3>
                </div>

                {/* Single-Subject & Composite Threshold Pills */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-num">
                  <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 font-medium text-[var(--qh-ink-secondary)]">
                    政治 55/72
                  </span>
                  <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 font-medium text-[var(--qh-ink-secondary)]">
                    英一 55/72
                  </span>
                  <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 font-medium text-[var(--qh-ink-secondary)]">
                    数二 90/115
                  </span>
                  <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 font-medium text-[var(--qh-ink-secondary)]">
                    生物 90/120
                  </span>
                  <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 font-semibold text-[var(--qh-accent-ink)]">
                    总分 340 / 375
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
                {/* Left 5 Cols: 4-Axis Recharts RadarChart */}
                <div className="flex flex-col justify-between rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 lg:col-span-5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--qh-ink)]">
                      四科得分率 vs 南大稳录线雷达（%）
                    </span>
                    <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                      归一化 0–100%
                    </span>
                  </div>

                  <div className="mt-1 w-full min-w-0" style={{ height: 240 }}>
                    <ResponsiveContainer width="100%" height={240} minWidth={0}>
                      <RadarChart
                        data={radarChartData}
                        cx="50%"
                        cy="52%"
                        outerRadius="70%"
                      >
                        <PolarGrid stroke={chartGridStroke} />
                        <PolarAngleAxis
                          dataKey="axis"
                          tick={{ fill: chartInkFill, fontSize: 11.5 }}
                        />
                        <PolarRadiusAxis
                          angle={45}
                          domain={[0, 100]}
                          tickCount={5}
                          tick={{ fill: chartMutedFill, fontSize: 10 }}
                        />
                        <Radar
                          name="南大稳录线基准"
                          dataKey="safePct"
                          stroke={chartWarn}
                          fill={chartWarn}
                          fillOpacity={0.08}
                          strokeWidth={1.75}
                          strokeDasharray="4 4"
                        />
                        <Radar
                          name="实考得分率"
                          dataKey="actualPct"
                          stroke={chartAccent}
                          fill={chartAccent}
                          fillOpacity={radarSummary.hasAnyMock ? 0.28 : 0.04}
                          strokeWidth={2.2}
                        />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload || payload.length === 0) {
                              return null;
                            }
                            const row = payload[0]?.payload as
                              | (typeof radarChartData)[number]
                              | undefined;
                            if (!row) return null;
                            return (
                              <div
                                style={chartTooltipStyle}
                                className="space-y-1 px-3 py-2 shadow-md"
                              >
                                <div className="font-semibold text-[var(--qh-ink)]">
                                  {row.shortTitle}（满分 {row.maxScore}）
                                </div>
                                <div className="font-mono-num text-[11.5px] text-[var(--qh-accent-ink)]">
                                  最近实考：
                                  {row.latestScore !== null
                                    ? `${row.latestScore} 分（${row.actualPct}%）`
                                    : '待首考摸底'}
                                </div>
                                {row.bestScore !== null && (
                                  <div className="font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                                    历史最高：{row.bestScore} 分
                                  </div>
                                )}
                                <div className="font-mono-num text-[11px] text-[var(--qh-warn)]">
                                  南大复试线 {row.passLine} · 稳录线 {row.safeLine}（
                                  {row.safePct}%）
                                </div>
                                {row.gapToSafeLine !== null && (
                                  <div className="font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                                    {row.gapToSafeLine === 0
                                      ? '已达南大稳录线'
                                      : `距稳录线还差 ${row.gapToSafeLine} 分`}
                                  </div>
                                )}
                              </div>
                            );
                          }}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-2 border-t border-[var(--qh-border)] pt-2.5">
                    <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-[var(--qh-ink-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[var(--qh-accent)]" />
                        <span>实考得分率</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-0 w-3.5 border-t-2 border-dashed border-[var(--qh-warn)]" />
                        <span>南大稳录线基准</span>
                      </span>
                    </div>
                    {!radarSummary.hasAnyMock && (
                      <p className="text-center text-[11px] text-[var(--qh-ink-muted)]">
                        正式档零记录起跑 · 完成任一科 3h 模拟后即点亮实测雷达多边形
                      </p>
                    )}
                  </div>
                </div>

                {/* Right 7 Cols: 500-Point Gauge + 4-Subject Gap Cards + 10h ROI Card */}
                <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
                  {/* 500-Point Composite Progress Gauge */}
                  <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[var(--qh-ink)]">
                          南大生物学初试 500 分总分录线进度
                        </div>
                        <div className="text-[11px] text-[var(--qh-ink-muted)]">
                          {!radarSummary.hasAnyMock
                            ? '尚无实考成绩，完成全部 4 科即呈现真实 500 分总分'
                            : radarSummary.isAllFourCompleted
                              ? `四科全部实测完成 · 历史最佳四科总分 ${radarSummary.bestCompositeTotal} / 500`
                              : `已实测 ${radarSummary.completedSubjectCount}/4 科（${radarSummary.compositeTotal}/${radarSummary.completedMaxTotal} 分）；未考科目按复试底线推演约 ${radarSummary.projectedTotal} / 500 分`}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 font-mono-num">
                        <span className="text-2xl font-bold tracking-tight text-[var(--qh-ink)]">
                          {radarSummary.hasAnyMock
                            ? radarSummary.compositeTotal
                            : 0}
                        </span>
                        <span className="text-xs text-[var(--qh-ink-muted)]">
                          / {radarSummary.maxTotal}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            !radarSummary.hasAnyMock
                              ? 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)]'
                              : radarSummary.compositeStatus === 'safe'
                                ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                                : radarSummary.compositeStatus === 'above_pass'
                                  ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                                  : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                          }`}
                        >
                          {!radarSummary.hasAnyMock
                            ? '待首考摸底'
                            : radarSummary.isAllFourCompleted
                              ? radarSummary.compositeTotal >=
                                radarSummary.safeLine
                                ? `超稳录线 +${(
                                    radarSummary.compositeTotal -
                                    radarSummary.safeLine
                                  ).toFixed(1)}`
                                : radarSummary.compositeTotal >=
                                    radarSummary.passLine
                                  ? `过复试线 · 距稳录 -${(
                                      radarSummary.safeLine -
                                      radarSummary.compositeTotal
                                    ).toFixed(1)}`
                                  : `距复试线 -${(
                                      radarSummary.passLine -
                                      radarSummary.compositeTotal
                                    ).toFixed(1)}`
                              : `推演 ${radarSummary.projectedTotal} / 500`}
                        </span>
                      </div>
                    </div>

                    {/* Dual-Layer 500-Point Gauge (Solid Actual + Subtle Projected Extension when partial) */}
                    <div className="relative h-3.5 w-full overflow-visible rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]">
                      {radarSummary.hasAnyMock &&
                        !radarSummary.isAllFourCompleted &&
                        projectedTotalPct > actualTotalPct && (
                          <div
                            className="absolute inset-y-0 left-0 rounded-full bg-[var(--qh-accent)]/25 transition-all duration-500"
                            style={{ width: `${projectedTotalPct}%` }}
                            title={`含未考科目复试底线推演 ${radarSummary.projectedTotal} 分`}
                          />
                        )}
                      <div
                        className={`relative h-full rounded-full transition-all duration-500 ${gaugeFillClass}`}
                        style={{
                          width: `${radarSummary.hasAnyMock ? actualTotalPct : 0}%`,
                        }}
                      />
                      <div
                        className="absolute -top-1 -bottom-1 w-0.5 bg-[var(--qh-warn)]"
                        style={{ left: `${totalPassPct}%` }}
                        title={`南大复试线 ${radarSummary.passLine}`}
                      />
                      <div
                        className="absolute -top-1 -bottom-1 w-0.5 bg-[var(--qh-accent)]"
                        style={{ left: `${totalSafePct}%` }}
                        title={`南大稳录线 ${radarSummary.safeLine}`}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[var(--qh-ink-secondary)]">
                      <span>0 分</span>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-[var(--qh-warn)]" />
                          <span>复试线 {radarSummary.passLine}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-[var(--qh-accent)]" />
                          <span>稳录线 {radarSummary.safeLine}</span>
                        </span>
                      </div>
                      <span>500 分</span>
                    </div>
                  </div>

                  {/* Per-Subject Gap-to-Safe-Line 4-Column Strip */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {radarSummary.subjects.map((slot) => (
                      <div
                        key={slot.subject}
                        className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-2.5 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--qh-ink-secondary)]">
                          <span className="truncate font-semibold text-[var(--qh-ink)]">
                            {slot.shortTitle}
                          </span>
                          <span className="font-mono-num text-[10px] text-[var(--qh-ink-muted)]">
                            稳 {slot.safeLine}
                          </span>
                        </div>
                        <div className="font-mono-num text-base font-bold text-[var(--qh-ink)]">
                          {slot.latestScore !== null ? slot.latestScore : '--'}
                          <span className="text-[11px] font-normal text-[var(--qh-ink-muted)]">
                            /{slot.maxScore}
                          </span>
                        </div>
                        <div
                          className={`font-mono-num text-[10.5px] font-semibold ${
                            slot.status === 'safe'
                              ? 'text-[var(--qh-accent-ink)]'
                              : slot.status === 'above_pass'
                                ? 'text-[var(--qh-warn)]'
                                : slot.status === 'below_pass'
                                  ? 'text-[var(--qh-danger)]'
                                  : 'text-[var(--qh-ink-muted)]'
                          }`}
                        >
                          {slot.status === 'untested'
                            ? '待首考'
                            : slot.status === 'safe'
                              ? `已达稳线 +${(
                                  (slot.latestScore ?? 0) - slot.safeLine
                                ).toFixed(1)}`
                              : slot.status === 'above_pass'
                                ? `距稳线 -${slot.gapToSafeLine}`
                                : `低复试线 -${slot.gapToPassLine}`}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 10-Hour Highest ROI Subject Diagnosis Card */}
                  {radarSummary.highestRoiSubject ? (
                    <div
                      data-roi-diagnosis="true"
                      className={`rounded-[12px] border p-4 space-y-2.5 ${
                        radarSummary.highestRoiSubject.urgency ===
                        'critical_pass_line'
                          ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)]'
                          : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-bold ${
                              radarSummary.highestRoiSubject.urgency ===
                              'critical_pass_line'
                                ? 'text-[var(--qh-warn)]'
                                : 'text-[var(--qh-accent-ink)]'
                            }`}
                          >
                            <Lightning size={15} weight="fill" />
                            <span>
                              10 小时最高 ROI 提分科目：
                              {radarSummary.highestRoiSubject.shortTitle}
                            </span>
                          </span>
                          <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-bold text-[var(--qh-accent-ink)]">
                            预计 10h 提分 +
                            {radarSummary.highestRoiSubject.estimated10hGain} 分
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            startFullMockExam(
                              radarSummary.highestRoiSubject!.subject
                            )
                          }
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] bg-[var(--qh-accent)] px-3 py-1 text-[11.5px] font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
                        >
                          <FlagCheckered size={13} weight="fill" />
                          <span>立即开考该科 (180m)</span>
                        </button>
                      </div>

                      <p className="text-xs leading-relaxed text-[var(--qh-ink)]">
                        {radarSummary.highestRoiSubject.reason}
                      </p>
                      <p className="text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                        <strong className="text-[var(--qh-ink)]">
                          10h 攻坚动作：
                        </strong>
                        {radarSummary.highestRoiSubject.focusAction}
                      </p>
                    </div>
                  ) : (
                    <div
                      data-roi-diagnosis="empty"
                      className="rounded-[12px] border border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] p-4 space-y-3"
                    >
                      <div className="flex items-start gap-2.5">
                        <Target
                          size={18}
                          weight="duotone"
                          className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
                        />
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-[var(--qh-ink)]">
                            10 小时最高 ROI 提分科目诊断（待首考激活）
                          </div>
                          <p className="text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                            当前尚无全真模考基线，系统严格保持零虚构记录。完成任意 1 场 180 分钟模拟卷后，即自动按 500 分权重与稳线差距计算最具性价比的 10 小时攻坚科目。
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startFullMockExam('politics_100')}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)]"
                        >
                          <Scales size={13} weight="duotone" />
                          <span>按考程从 Day 1 政治开考</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startFullMockExam('nju_bio_150')}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[var(--qh-accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                        >
                          <Dna size={13} weight="duotone" />
                          <span>直攻 150 分南大生物摸底</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Block 3: Recent Full Mock Reports & Top-3 ROI Topics */}
              <div className="space-y-3 border-t border-[var(--qh-border)] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--qh-ink)]">
                    <TrendUp
                      size={16}
                      weight="duotone"
                      className="text-[var(--qh-accent)]"
                    />
                    <span>
                      近期 3 小时全真模拟档案与 Top-3 高 ROI 提分靶点（共{' '}
                      {sortedFullMocks.length} 场）
                    </span>
                  </h4>
                  <span className="text-[11px] text-[var(--qh-ink-muted)]">
                    每次交卷自动更新 FSRS 稳定度、错题本与 500 分录线雷达
                  </span>
                </div>

                {sortedFullMocks.length === 0 ? (
                  <div className="rounded-[12px] border border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] p-5 text-center text-xs text-[var(--qh-ink-secondary)]">
                    暂无 3 小时全真模拟记录。点击上方 Day 1 / Day 2 任意科目卡片的「立即开考 (180m)」即可进入闭卷考场，交卷后自动生成南大目标线诊断与 Top-3 提分靶点。
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {sortedFullMocks.slice(0, 8).map((report) => {
                      const bench = NJU_BIOLOGY_BENCHMARKS[report.subject];
                      const subjectTitle = bench?.shortTitle ?? '考研模拟';
                      const dayTag = bench?.dayLabel;
                      const pct = Math.max(
                        0,
                        Math.min(
                          100,
                          (report.scaledScore / Math.max(1, report.maxScore)) * 100
                        )
                      );
                      const passPct = Math.max(
                        0,
                        Math.min(
                          100,
                          (report.passLine / Math.max(1, report.maxScore)) * 100
                        )
                      );
                      const safePct = Math.max(
                        0,
                        Math.min(
                          100,
                          (report.safeLine / Math.max(1, report.maxScore)) * 100
                        )
                      );

                      return (
                        <div
                          key={report.id}
                          className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 space-y-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                                  {renderFullMockSubjectIcon(report.subject, 12)}
                                  <span>{subjectTitle}</span>
                                </span>
                                {dayTag && (
                                  <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                                    {dayTag}
                                  </span>
                                )}
                                <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                                  {report.completedAt.slice(0, 10)} · 实考{' '}
                                  {report.durationUsedMinutes} 分钟
                                </span>
                              </div>
                              <div className="text-sm font-semibold text-[var(--qh-ink)]">
                                {report.title}
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                              <div className="text-right font-mono-num">
                                <span className="text-xl font-bold text-[var(--qh-ink)]">
                                  {report.scaledScore}
                                </span>
                                <span className="text-xs text-[var(--qh-ink-muted)]">
                                  {' '}
                                  / {report.maxScore}
                                </span>
                              </div>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                                  report.scaledScore >= report.safeLine
                                    ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                                    : report.scaledScore >= report.passLine
                                      ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                                      : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                                }`}
                              >
                                {report.scaledScore >= report.safeLine
                                  ? '达稳进线'
                                  : report.scaledScore >= report.passLine
                                    ? '过复试线'
                                    : '未过复试线'}
                              </span>
                            </div>
                          </div>

                          {/* Visual Benchmark Track */}
                          <div className="relative h-2.5 w-full overflow-visible rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]">
                            <div
                              className={`h-full rounded-full ${
                                report.scaledScore >= report.safeLine
                                  ? 'bg-[var(--qh-accent)]'
                                  : report.scaledScore >= report.passLine
                                    ? 'bg-[var(--qh-warn)]'
                                    : 'bg-[var(--qh-danger)]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                            <div
                              className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-[var(--qh-warn)]"
                              style={{ left: `${passPct}%` }}
                              title={`复试线 ${report.passLine}`}
                            />
                            <div
                              className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-[var(--qh-accent)]"
                              style={{ left: `${safePct}%` }}
                              title={`稳进线 ${report.safeLine}`}
                            />
                          </div>

                          {/* Section Accuracy Pills */}
                          {report.sectionScores.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                              {report.sectionScores.map((sec) => (
                                <span
                                  key={sec.label}
                                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] text-[var(--qh-ink-secondary)]"
                                >
                                  <span>{sec.label}</span>
                                  <strong className="font-mono-num text-[var(--qh-ink)]">
                                    {sec.earned}/{sec.total}
                                  </strong>
                                  <span className="font-mono-num text-[var(--qh-ink-muted)]">
                                    ({sec.accuracy}%)
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}

                          {/* NJU Gap Diagnosis + Top-3 ROI Topics */}
                          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                            <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--qh-ink-secondary)] md:col-span-6">
                              <span className="font-semibold text-[var(--qh-ink)]">
                                南大目标线诊断：
                              </span>
                              <MathText text={report.njuGapSummary} />
                            </div>
                            <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2.5 md:col-span-6">
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                                <Target size={13} weight="fill" />
                                <span>Top-3 高 ROI 提分靶点</span>
                              </div>
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {report.topRoiTopics.map((topic, tIdx) => (
                                  <span
                                    key={`${topic}-${tIdx}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink)]"
                                  >
                                    <span className="font-mono-num font-bold text-[var(--qh-accent-ink)]">
                                      #{tIdx + 1}
                                    </span>
                                    <MathText text={topic} />
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        );
      })()}

      {/* ==================================================================== */}
      {/* TAB 4: 考研错题本 & 历史成绩 (mistakes)                               */}
      {/* ==================================================================== */}
      {examSubTab === 'mistakes' && (
        <div className="space-y-6">
          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
            <div className="qh-card p-4">
              <span className="text-xs text-[#52665E]">待攻克错题</span>
              <p className="font-mono-num mt-1 text-2xl font-bold text-[#C43131]">
                {unresolvedMistakes.length}
              </p>
              <span className="text-[11px] text-[#7C8F87]">
                自动纳入周测 30% 题池
              </span>
            </div>
            <div className="qh-card p-4">
              <span className="text-xs text-[#52665E]">已攻克归档</span>
              <p className="font-mono-num mt-1 text-2xl font-bold text-[#1B7F5C]">
                {state.mistakes.filter((m) => m.resolved).length}
              </p>
              <span className="text-[11px] text-[#7C8F87]">
                重测达 85 分以上自动销账
              </span>
            </div>
            <div className="qh-card p-4">
              <span className="text-xs text-[#52665E]">历史测评均分</span>
              <p className="font-mono-num mt-1 text-2xl font-bold text-[#14241E]">
                {avgExamScore !== null ? `${avgExamScore} 分` : '--'}
              </p>
              <span className="text-[11px] text-[#7C8F87]">
                累计 {state.examReports.length} 份成绩单
              </span>
            </div>
            <div className="qh-card p-4">
              <span className="text-xs text-[#52665E]">快速提分行动</span>
              <button
                type="button"
                onClick={() =>
                  startMistakeDrill(
                    courseFilter === 'all' ? undefined : courseFilter
                  )
                }
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-3 py-2 text-xs font-medium text-white transition hover:bg-[#15694B]"
              >
                <Repeat size={14} weight="bold" />
                <span>一键刷错题</span>
              </button>
            </div>
          </div>

          {/* Mistake DNA Surgical Drill Summary Strip */}
          <div
            data-mistake-dna-strip="true"
            className="qh-card p-5 space-y-3.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                    <Dna size={13} weight="duotone" />
                    <span>错题基因外科手术</span>
                  </span>
                  {dominantDnaCluster && unresolvedMistakes.length > 0 && (
                    <span className="font-mono-num rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-warn)]">
                      头号病灶：{dominantDnaCluster.label}（
                      {dominantDnaCluster.unresolvedCount} 题 ·{' '}
                      {dominantDnaCluster.sharePct}%）
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                  {dominantDnaCluster && unresolvedMistakes.length > 0
                    ? `靶向处方：${dominantDnaCluster.prescription}`
                    : '当前暂无待清零的错题病灶。完成随堂测、周测或拍录纸质错题后，系统将自动聚类 5 维错因基因并支持一键发起 15 分钟靶向清零手术卷。'}
                </p>
              </div>

              <button
                type="button"
                disabled={unresolvedMistakes.length === 0}
                onClick={() =>
                  startMistakeSurgeryQuiz(
                    mistakeReasonFilter !== 'all'
                      ? mistakeReasonFilter
                      : dominantDnaCluster?.reasonTag
                  )
                }
                className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(20,36,30,0.12)] transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <FirstAidKit size={15} weight="duotone" />
                <span>发起 15 分钟病灶清零卷</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--qh-border)] pt-3">
              <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--qh-ink-secondary)]">
                <Crosshair size={13} weight="duotone" />
                <span>按基因靶点筛选：</span>
              </span>
              <button
                type="button"
                onClick={() => setMistakeReasonFilter('all')}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition ${
                  mistakeReasonFilter === 'all'
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white'
                    : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <span>全部基因</span>
                <span className="font-mono-num text-[10.5px] opacity-85">
                  {state.mistakes.length}
                </span>
              </button>
              {mistakeDnaClusters.map((cluster) => {
                const active = mistakeReasonFilter === cluster.reasonTag;
                const meta = MISTAKE_REASON_META[cluster.reasonTag];
                return (
                  <button
                    key={cluster.reasonTag}
                    type="button"
                    onClick={() =>
                      setMistakeReasonFilter((prev) =>
                        prev === cluster.reasonTag ? 'all' : cluster.reasonTag
                      )
                    }
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition ${
                      active
                        ? `${meta.accentClass} ring-1 ring-current`
                        : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                    }`}
                  >
                    <span>{cluster.label}</span>
                    <span className="font-mono-num text-[10.5px] font-semibold">
                      {cluster.unresolvedCount}题
                    </span>
                    <span className="font-mono-num text-[10px] opacity-75">
                      {cluster.sharePct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mistake Notebook Controls: Course Filter + Kaoyan Error Tag Pills */}
          <div className="space-y-3 rounded-[14px] border border-[#DCE5DF] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#52665E]">
                  科目：
                </span>
                <button
                  type="button"
                  onClick={() => setCourseFilter('all')}
                  className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                    courseFilter === 'all'
                      ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                      : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                  }`}
                >
                  全部课程
                </button>
                {state.courses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCourseFilter(c.id)}
                    className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                      courseFilter === c.id
                        ? 'border-[#1B7F5C] bg-[#E7F4EE] text-[#1B7F5C]'
                        : 'border-[#DCE5DF] bg-white text-[#52665E] hover:bg-[#EFF4F0]'
                    }`}
                  >
                    {c.shortName}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={openPaperMistakeModal}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(20,36,30,0.12)] transition hover:bg-[#15694B] active:scale-[0.98] qh-focus-ring"
                >
                  <Camera size={14} weight="duotone" />
                  <span>+ 拍纸质错题入库</span>
                </button>

                <button
                  type="button"
                  onClick={() => exportMistakePaper(true)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] px-3 py-1.5 text-xs font-semibold text-[#1B7F5C] transition hover:bg-[#1B7F5C] hover:text-white active:scale-[0.98]"
                >
                  <Printer size={14} weight="duotone" />
                  <span>导出 A4 错题卷（打印/PDF）</span>
                </button>

                <label className="inline-flex items-center gap-2 text-xs text-[#52665E]">
                  <input
                    type="checkbox"
                    checked={showResolvedMistakes}
                    onChange={(e) => setShowResolvedMistakes(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#1B7F5C]"
                  />
                  <span>显示已攻克错题</span>
                </label>
              </div>
            </div>

            {/* Kaoyan Error Tag Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 border-t border-[#DCE5DF] pt-3">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#52665E]">
                <Funnel size={13} />
                考研错因标签：
              </span>
              {KAOYAN_MISTAKE_TAG_FILTERS.map((tag) => {
                const active = mistakeTagFilter === tag.id;
                const count = mistakeTagCounts[tag.id] ?? 0;
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => setMistakeTagFilter(tag.id)}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
                      active
                        ? tag.id === 'all'
                          ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                          : 'border-[#C43131] bg-[#FCECEC] text-[#C43131]'
                        : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:border-[#B9DEC9] hover:bg-white'
                    }`}
                  >
                    <span>{tag.label}</span>
                    {count > 0 && (
                      <span
                        className={`font-mono-num rounded-full px-1.5 py-0 text-[10px] font-semibold ${
                          active && tag.id === 'all'
                            ? 'bg-white/20 text-white'
                            : 'bg-white text-[#52665E]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mistakes List */}
          <div className="space-y-3">
            {filteredMistakes.length === 0 ? (
              <div className="qh-card p-8 text-center">
                <CheckCircle
                  size={32}
                  weight="duotone"
                  className="mx-auto text-[#1B7F5C]"
                />
                <p className="mt-2 text-sm font-medium text-[#14241E]">
                  当前筛选条件下暂无待攻克错题
                </p>
                <p className="mt-1 text-xs text-[#7C8F87]">
                  可切换上方错因标签或保持随堂练与周测节奏巩固掌握度。
                </p>
              </div>
            ) : (
              filteredMistakes.map((mistake) => {
                const question = questionMap.get(mistake.questionId);
                const course = courseMap.get(mistake.courseId);
                const node = nodeMap.get(mistake.nodeId);
                const reviewDue =
                  new Date(mistake.nextReviewAt).getTime() <= Date.now();
                const activeReasonTag = resolveMistakeReasonTag(
                  mistake,
                  question
                );

                return (
                  <div
                    key={mistake.id}
                    className={`qh-card p-5 ${
                      mistake.resolved ? 'opacity-75' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-0.5 text-[11px] font-semibold text-[#C43131]">
                          {mistake.errorTag}
                        </span>
                        <span className="font-mono-num rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-0.5 text-[11px] text-[#52665E]">
                          错 {mistake.wrongCount} 次
                        </span>
                        {course && (
                          <span className="text-xs font-medium text-[#14241E]">
                            {course.shortName}
                          </span>
                        )}
                        {node && (
                          <span className="text-xs text-[#7C8F87]">
                            · <MathText text={node.title} />
                          </span>
                        )}
                        {!mistake.resolved && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              reviewDue
                                ? 'bg-[#FEF6E7] text-[#B4690E]'
                                : 'bg-[#EFF4F0] text-[#52665E]'
                            }`}
                          >
                            {reviewDue ? 'FSRS 待重刷' : '已排重刷'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startAfterClassQuiz(mistake.nodeId)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3 py-1.5 text-xs font-medium text-[#14241E] transition hover:border-[#1B7F5C] hover:text-[#1B7F5C]"
                        >
                          <Lightning size={13} weight="fill" />
                          <span>重测本节点</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            markMistakeResolved(mistake.id, !mistake.resolved)
                          }
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] border px-3 py-1.5 text-xs font-medium transition ${
                            mistake.resolved
                              ? 'border-[#DCE5DF] bg-[#EFF4F0] text-[#52665E]'
                              : 'border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C] hover:bg-[#1B7F5C] hover:text-white'
                          }`}
                        >
                          <CheckCircle size={13} />
                          <span>
                            {mistake.resolved ? '移回待刷' : '标记已掌握'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {question && (
                      <div className="mt-3 text-sm font-medium leading-relaxed text-[#14241E]">
                        <MathText text={question.prompt} />
                      </div>
                    )}

                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC]/75 p-3 text-xs">
                        <span className="font-semibold text-[#C43131]">
                          上次错误作答：
                        </span>
                        <div className="mt-1 text-[#14241E]">
                          <MathText
                            text={formatAnswerDisplay(mistake.wrongAnswer)}
                          />
                        </div>
                      </div>
                      {question && (
                        <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/45 p-3 text-xs">
                          <span className="font-semibold text-[#1B7F5C]">
                            正确参考答案：
                          </span>
                          <div className="mt-1 text-[#14241E]">
                            <MathText
                              text={formatAnswerDisplay(question.correctAnswer)}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 rounded-[10px] border border-[#DCE5DF] bg-[#F7F9F7] p-3 text-xs leading-relaxed text-[#52665E]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#14241E]">
                        <Sparkle
                          size={13}
                          weight="fill"
                          className="text-[#1B7F5C]"
                        />
                        AI 错因诊断：
                      </span>
                      <span className="ml-1">
                        <MathText text={mistake.aiDiagnosis} />
                      </span>
                    </div>

                    {/* 1-Click 5-Tag MistakeReasonTag Re-classification Strip */}
                    <div
                      data-mistake-reason-selector="true"
                      className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] pt-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--qh-ink-secondary)]">
                          <Dna
                            size={13}
                            weight="duotone"
                            className="text-[var(--qh-accent)]"
                          />
                          <span>错因基因：</span>
                        </span>
                        {MISTAKE_REASON_ORDER.map((reasonTag) => {
                          const meta = MISTAKE_REASON_META[reasonTag];
                          const selected = activeReasonTag === reasonTag;
                          return (
                            <button
                              key={reasonTag}
                              type="button"
                              aria-pressed={selected}
                              data-mistake-reason-pill={reasonTag}
                              onClick={() =>
                                updateMistakeReasonTag(mistake.id, reasonTag)
                              }
                              className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition active:scale-[0.98] ${
                                selected
                                  ? `${meta.accentClass} font-semibold`
                                  : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                              }`}
                            >
                              {meta.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                      <span className="text-[10.5px] text-[var(--qh-ink-muted)]">
                        点击标签可 1 秒重分错因基因
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Historical Exam Reports */}
          <div className="space-y-3 pt-2">
            <h3 className="flex items-center gap-2 text-base font-semibold text-[#14241E]">
              <Clock size={18} weight="duotone" className="text-[#1B7F5C]" />
              <span>历史测评成绩单（{state.examReports.length}）</span>
            </h3>

            <div className="space-y-2.5">
              {state.examReports.map((report) => {
                const isOpen = expandedReportId === report.id;
                return (
                  <div key={report.id} className="qh-card overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedReportId(isOpen ? null : report.id)
                      }
                      className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-[#F7F9F7]"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="rounded-full border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-0.5 text-[11px] font-medium text-[#52665E]">
                          {QUIZ_MODE_LABELS[report.mode]}
                        </span>
                        <span className="text-sm font-semibold text-[#14241E]">
                          {report.title}
                        </span>
                        <span className="font-mono-num text-xs text-[#7C8F87]">
                          {report.date}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-mono-num text-xs text-[#52665E]">
                          {report.correctCount}/{report.totalQuestions} 题
                        </span>
                        <span
                          className={`font-mono-num rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            report.passed
                              ? 'bg-[#E7F4EE] text-[#1B7F5C]'
                              : 'bg-[#FEF6E7] text-[#B4690E]'
                          }`}
                        >
                          {report.score} 分
                        </span>
                        <span className="text-xs font-medium text-[#1B7F5C]">
                          {isOpen ? '收起' : '查看诊断'}
                        </span>
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-[#DCE5DF] bg-white p-5">
                        {renderReportAnalytics(report, false)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Paper Mistake Photo / Ctrl+V Quick Ingest + Auto Variant Generator Modal */}
      {paperModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14241E]/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="拍纸质错题入库"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isIngestingPaperMistake) {
              setPaperModalOpen(false);
            }
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[16px] border border-[#DCE5DF] bg-white qh-float-shadow">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#DCE5DF] bg-[#F7F9F7] px-6 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Camera
                    size={19}
                    weight="duotone"
                    className="shrink-0 text-[#1B7F5C]"
                  />
                  <h2 className="text-[16px] font-semibold text-[#14241E]">
                    拍纸质错题入库 · AI 识别并自动出变式题
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#52665E]">
                  支持上传纸质书/真题错题照，或直接按{' '}
                  <kbd className="font-mono-num rounded-[5px] border border-[#DCE5DF] bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#14241E]">
                    {pasteShortcut}
                  </kbd>{' '}
                  粘贴微信 / QQ 拍的错题图，自动识别公式入库并生成 2 道同型巩固变式题
                </p>
              </div>
              <button
                type="button"
                disabled={isIngestingPaperMistake}
                onClick={() => setPaperModalOpen(false)}
                aria-label="关闭纸质错题入库窗口"
                className="rounded-[8px] p-1.5 text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E] disabled:opacity-40"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {!paperResult ? (
                <>
                  {needsMultimodalSetup && renderMultimodalDisclosureBanner()}

                  {/* Step 1: Course Selector */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#14241E]">
                      1. 归属考研科目
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {state.courses.map((course) => {
                        const selected = paperCourseId === course.id;
                        return (
                          <button
                            key={course.id}
                            type="button"
                            onClick={() => setPaperCourseId(course.id)}
                            className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                              selected
                                ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                                : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:border-[#B9DEC9] hover:bg-white hover:text-[#14241E]'
                            }`}
                          >
                            {course.shortName || course.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: Image Upload, Phone LAN Snap, or Direct Ctrl+V / Cmd+V Paste */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#14241E]">
                        2. 拍照上传、手机扫码传题或 {pasteShortcut} 直接粘贴错题图
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setLanSnapTarget({ kind: 'paper_mistake' })
                          }
                          className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1 text-[11.5px] font-semibold text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent)] hover:text-white active:scale-[0.98]"
                        >
                          <DeviceMobileCamera size={14} weight="duotone" />
                          <span>手机扫码传题</span>
                        </button>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-medium text-[#15694B]">
                          <ClipboardText size={12} weight="duotone" />
                          <span>支持直接 {pasteShortcut} 贴图</span>
                        </span>
                      </div>
                    </div>

                    <input
                      ref={paperFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) readPaperImageFile(file);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />

                    {paperImageDataUrl ? (
                      <div className="rounded-[12px] border border-[#B9DEC9] bg-[#FAFDFB] p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15694B]">
                            <CheckCircle size={15} weight="fill" />
                            <span>
                              已载入错题图：{paperImageLabel || '错题照片'}
                            </span>
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => paperFileInputRef.current?.click()}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#14241E] transition hover:bg-[#EFF4F0]"
                            >
                              <UploadSimple size={13} />
                              <span>更换图片</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPaperImageDataUrl(null);
                                setPaperImageLabel(null);
                              }}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-1 text-[11.5px] font-medium text-[#B32626] transition hover:bg-[#F9DADA]"
                            >
                              <Trash size={13} />
                              <span>移除</span>
                            </button>
                          </div>
                        </div>
                        <img
                          src={paperImageDataUrl}
                          alt="待识别的纸质错题预览"
                          className="max-h-[220px] w-full rounded-[10px] border border-[#DCE5DF] bg-white object-contain"
                        />
                      </div>
                    ) : (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => paperFileInputRef.current?.click()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            paperFileInputRef.current?.click();
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingPaperImg(true);
                        }}
                        onDragLeave={() => setIsDraggingPaperImg(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingPaperImg(false);
                          const file = e.dataTransfer.files?.[0];
                          if (file) readPaperImageFile(file);
                        }}
                        className={`flex cursor-pointer flex-col items-center justify-center rounded-[12px] border-2 border-dashed px-5 py-7 text-center transition ${
                          isDraggingPaperImg
                            ? 'border-[#1B7F5C] bg-[#E7F4EE]'
                            : 'border-[#C6D4CB] bg-[#F7F9F7] hover:border-[#1B7F5C] hover:bg-[#EFF4F0]'
                        }`}
                      >
                        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
                          <Image size={22} weight="duotone" />
                        </div>
                        <p className="mt-2.5 text-[13px] font-semibold text-[#14241E]">
                          点击上传纸质错题照、拖入图片，或直接按 {pasteShortcut}{' '}
                          粘贴微信/QQ 截图
                        </p>
                        <p className="mt-1 text-[11.5px] text-[#7C8F87]">
                          支持 PNG / JPG / WebP · 数学公式、英语阅读题干、专业课简答均可识别
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Step 3: Optional Hint Text & User Note */}
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="paper-mistake-hint"
                        className="text-xs font-semibold text-[#14241E]"
                      >
                        题干文字 / 关键词补充（可选）
                      </label>
                      <textarea
                        id="paper-mistake-hint"
                        rows={3}
                        value={paperHintText}
                        onChange={(e) => setPaperHintText(e.target.value)}
                        placeholder="无图测试或辅助识别可填，例如：求极限 $\lim_{x\to 0}\frac{\sin x - x}{x^3}$ 或「米氏方程竞争性抑制判断」"
                        className="qh-focus-ring w-full resize-none rounded-[10px] border border-[#DCE5DF] bg-white p-3 text-xs leading-relaxed text-[#14241E] placeholder:text-[#7C8F87]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="paper-mistake-note"
                        className="text-xs font-semibold text-[#14241E]"
                      >
                        个人错因备注（可选）
                      </label>
                      <textarea
                        id="paper-mistake-note"
                        rows={3}
                        value={paperUserNote}
                        onChange={(e) => setPaperUserNote(e.target.value)}
                        placeholder="例如：泰勒展开只展到二阶漏了三阶项、错把竞争性抑制当成非竞争性抑制..."
                        className="qh-focus-ring w-full resize-none rounded-[10px] border border-[#DCE5DF] bg-white p-3 text-xs leading-relaxed text-[#14241E] placeholder:text-[#7C8F87]"
                      />
                    </div>
                  </div>

                  {paperError && (
                    <div className="flex items-center gap-2 rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC] px-3.5 py-2.5 text-xs font-medium text-[#B32626]">
                      <WarningCircle
                        size={16}
                        weight="fill"
                        className="shrink-0"
                      />
                      <span>{paperError}</span>
                    </div>
                  )}
                </>
              ) : (
                /* Structured Recognition Result + 2 Variant Questions */
                <div className="space-y-4">
                  {/* Top Attribution & Summary Banner */}
                  <div
                    className={`rounded-[12px] border p-4 space-y-2 ${
                      paperResult.attribution.isLiveExternal
                        ? 'border-[#B9DEC9] bg-[#E7F4EE]'
                        : 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {paperResult.attribution.isLiveExternal ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15694B]">
                          <CheckCircle size={16} weight="fill" />
                          <span>纸质错题已入库，并生成 2 道同型变式题</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-warn)]">
                          <Warning size={16} weight="fill" />
                          <span>已按离线规则兜底入库（未进行真实图片 OCR）</span>
                        </span>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-0.5 text-[11px] font-semibold text-[#B32626]">
                          错因：{paperResult.mistake.errorTag}
                        </span>
                        {paperResult.attribution.isLiveExternal ? (
                          renderExamAttributionPill(paperResult.attribution)
                        ) : (
                          <span
                            data-ai-attribution="offline-ocr-fallback"
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-warn)] whitespace-nowrap"
                          >
                            <WarningCircle size={12} weight="fill" className="shrink-0" />
                            <span>离线规则兜底（未进行真实图片 OCR）</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-[#14241E]">
                      <MathText text={paperResult.ocrSummary} />
                    </p>
                    {!paperResult.attribution.isLiveExternal && onNavigate && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={navigateToAiSettings}
                          className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-warn)] transition hover:bg-[var(--qh-surface-subtle)]"
                        >
                          <GearSix size={13} weight="duotone" />
                          <span>前往「督学与设置」配置多模态视觉模型</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Extracted Main Problem & Solution */}
                  <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14241E]">
                        <Notebook
                          size={15}
                          weight="duotone"
                          className="text-[#1B7F5C]"
                        />
                        <span>识别归档原题与标准解析</span>
                      </span>
                      <span className="rounded-full border border-[#DCE5DF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#52665E]">
                        {QUESTION_TYPE_LABELS[paperResult.mainQuestion.type]}
                      </span>
                    </div>

                    <div className="rounded-[10px] border border-[#DCE5DF] bg-white p-3.5 text-[13.5px] leading-relaxed text-[#14241E]">
                      <MathText text={paperResult.mainQuestion.prompt} />
                      {paperResult.mainQuestion.options &&
                        paperResult.mainQuestion.options.length > 0 && (
                          <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {paperResult.mainQuestion.options.map((opt, idx) => (
                              <div
                                key={idx}
                                className="rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-1.5 text-xs text-[#14241E]"
                              >
                                <MathText text={opt} />
                              </div>
                            ))}
                          </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/55 p-3 text-xs">
                        <div className="font-semibold text-[#15694B]">
                          参考答案
                        </div>
                        <div className="mt-1 text-[#14241E] leading-relaxed">
                          <MathText
                            text={formatAnswerDisplay(
                              paperResult.mainQuestion.correctAnswer
                            )}
                          />
                        </div>
                      </div>
                      <div className="rounded-[10px] border border-[#DCE5DF] bg-white p-3 text-xs">
                        <div className="font-semibold text-[#14241E]">
                          AI 错因诊断
                        </div>
                        <div className="mt-1 text-[#52665E] leading-relaxed">
                          <MathText text={paperResult.mistake.aiDiagnosis} />
                        </div>
                      </div>
                    </div>

                    <div className="rounded-[10px] border border-[#DCE5DF] bg-white p-3 text-xs leading-relaxed text-[#52665E]">
                      <span className="font-semibold text-[#14241E]">
                        分步解析：
                      </span>
                      <MathText text={paperResult.mainQuestion.explanation} />
                    </div>
                  </div>

                  {/* 2 Generated Variant Questions */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14241E]">
                        <Sparkle
                          size={15}
                          weight="fill"
                          className="text-[#1B7F5C]"
                        />
                        <span>
                          AI 同型变式巩固题（{paperResult.variantQuestions.length}{' '}
                          道）
                        </span>
                      </span>
                      <span className="text-[11px] text-[#7C8F87]">
                        点击右下角按钮立即开做，巩固薄弱考点
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {paperResult.variantQuestions.map((vq, idx) => (
                        <div
                          key={vq.id}
                          className="rounded-[12px] border border-[#DCE5DF] bg-white p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#15694B]">
                              变式题 {idx + 1}
                            </span>
                            <span className="font-mono-num text-[10.5px] text-[#7C8F87]">
                              {QUESTION_TYPE_LABELS[vq.type]} · 难度{' '}
                              {vq.difficulty}/5
                            </span>
                          </div>
                          <div className="text-xs leading-relaxed text-[#14241E]">
                            <MathText text={vq.prompt} />
                          </div>
                          {vq.options && vq.options.length > 0 && (
                            <div className="space-y-1 pt-1">
                              {vq.options.map((opt, optIdx) => (
                                <div
                                  key={optIdx}
                                  className="rounded-[7px] border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-1 text-[11px] text-[#52665E]"
                                >
                                  <MathText text={opt} />
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DCE5DF] bg-[#F7F9F7] px-6 py-3.5">
              {!paperResult ? (
                <>
                  <button
                    type="button"
                    disabled={isIngestingPaperMistake}
                    onClick={() => setPaperModalOpen(false)}
                    className="whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-4 py-2 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0] disabled:opacity-50"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={isIngestingPaperMistake}
                    onClick={() => void handleIngestPaperMistake()}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#15694B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-65"
                  >
                    {isIngestingPaperMistake ? (
                      <>
                        <ArrowsClockwise size={15} className="animate-spin" />
                        <span>AI 正在识别错题并出变式题...</span>
                      </>
                    ) : (
                      <>
                        <Sparkle size={15} weight="fill" />
                        <span>AI 识别入库并生成 2 道变式题</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => resetPaperMistakeForm(paperCourseId)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0]"
                    >
                      <Plus size={13} />
                      <span>继续拍下一道</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaperModalOpen(false)}
                      className="whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0]"
                    >
                      返回错题本
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const courseObj = state.courses.find(
                        (c) => c.id === paperCourseId
                      );
                      const variantTitle = `纸质错题变式巩固 · ${
                        courseObj?.shortName || '考研专项'
                      }`;
                      startVariantQuestionsQuiz(
                        paperResult.variantQuestions,
                        variantTitle
                      );
                      setPaperModalOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#15694B] active:scale-[0.98]"
                  >
                    <Lightning size={15} weight="fill" />
                    <span>立即做这 2 道变式题巩固</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sustainable Question-Bank Manager (JSON / Markdown / CSV Batch Import + SourceTag Drills + Export) */}
      <QuestionBankManagerModal
        open={bankModalOpen}
        onClose={() => setBankModalOpen(false)}
      />

      {/* Same-Wi-Fi Phone LAN Snap Bridge Modal */}
      {renderLanSnapModal()}
    </div>
  );
}
