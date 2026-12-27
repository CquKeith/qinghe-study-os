import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowCounterClockwise,
  Article,
  BookOpenText,
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  ClockCountdown,
  ClockCounterClockwise,
  Copy,
  Cpu,
  ListChecks,
  Pause,
  PenNib,
  Play,
  Quotes,
  Sparkle,
  StopCircle,
  Trash,
  Trophy,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { ENG1_ESSAY_TEMPLATES_EXTRA } from '../../data/eng1EssaysExtra';
import {
  ESSAY_SAMPLE_DRAFTS,
  analyzeEnglishEssay,
  gradeEnglishEssayStream,
  type EssayDimensionScore,
  type EssayGradingResult,
  type EssayKind,
} from '../../services/ai/essayGrader';
import { isAbortError } from '../../services/aiAgent';
import {
  MAX_ESSAY_ARCHIVE_ITEMS,
  createEssayArchiveEntryFromResult,
  deleteEssayArchiveEntry,
  loadEssayArchive,
  saveEssayArchiveEntry,
  type EssayArchiveEntry,
} from '../../services/essayArchive';
import { useStudyStore } from '../../store/useStudyStore';
import type { AiRuntimeAttribution, EssayTemplateItem } from '../../types';

export interface EssayWritingStudioModalProps {
  open: boolean;
  onClose: () => void;
  initialKind?: EssayKind;
  initialTemplateId?: string;
}

const DURATION_BY_KIND: Record<EssayKind, number> = {
  part_a: 15 * 60, // 15 minutes
  part_b: 35 * 60, // 35 minutes
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatArchiveTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function formatAttributionLatency(latencyMs?: number): string {
  if (
    typeof latencyMs !== 'number' ||
    !Number.isFinite(latencyMs) ||
    latencyMs <= 0
  ) {
    return '';
  }
  if (latencyMs >= 1000) {
    return ` · ${(latencyMs / 1000).toFixed(1)}s`;
  }
  return ` · ${Math.round(latencyMs)}ms`;
}

function getAttributionEngineName(attr: AiRuntimeAttribution): string {
  if (attr.engine === 'gemini_api') return `真实 Gemini (${attr.model})`;
  if (attr.engine === 'gemini_cli') return `真实 Gemini CLI (${attr.model})`;
  if (attr.engine === 'openai_compatible') return `真实 OpenAI (${attr.model})`;
  return '青禾离线精批引擎';
}

function renderAttributionBadge(attr?: AiRuntimeAttribution) {
  if (!attr) return null;
  const latency = formatAttributionLatency(attr.latencyMs);

  if (attr.isLiveExternal) {
    return (
      <span
        data-ai-attribution="live"
        className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]"
        title={`实时调用外部大模型：${attr.model}${latency}`}
      >
        <Sparkle size={11} weight="fill" className="shrink-0" />
        <span className="truncate max-w-[230px]">
          {getAttributionEngineName(attr)}
          {latency}
        </span>
      </span>
    );
  }

  const reason = attr.fallbackReason?.trim();
  if (reason) {
    const shortReason = reason.length > 26 ? `${reason.slice(0, 26)}...` : reason;
    return (
      <span
        data-ai-attribution="fallback"
        className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-warn)]"
        title={`外部 AI 调用失败，已诚实降级为离线规则引擎（原因：${reason}）`}
      >
        <WarningCircle size={11} weight="fill" className="shrink-0" />
        <span className="truncate max-w-[260px]">
          离线精批降级（{shortReason}）
        </span>
      </span>
    );
  }

  return (
    <span
      data-ai-attribution="builtin"
      className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]"
      title="当前处于内置离线规则精批引擎（未调用外部 API）"
    >
      <Cpu size={11} weight="duotone" className="shrink-0" />
      <span>内置离线规则精批{latency}</span>
    </span>
  );
}

function getDimensionBarColor(band: number): string {
  if (band >= 4) return 'bg-[var(--qh-accent)]';
  if (band === 3) return 'bg-[var(--qh-warn)]';
  return 'bg-[var(--qh-danger)]';
}

function getIssueCategoryLabel(
  category: 'chinglish' | 'spelling' | 'redundancy' | 'register'
): string {
  if (category === 'spelling') return '拼写错误';
  if (category === 'chinglish') return '中式表达';
  if (category === 'redundancy') return '语义冗余';
  return '语域偏低';
}

export function EssayWritingStudioModal({
  open,
  onClose,
  initialKind,
  initialTemplateId,
}: EssayWritingStudioModalProps) {
  const { state, pushToast } = useStudyStore();

  // Merge store essay templates with extra 8 templates (dedup by id -> exact 16 templates)
  const allTemplates = useMemo<EssayTemplateItem[]>(() => {
    const map = new Map<string, EssayTemplateItem>();
    for (const tpl of state.essayTemplates) {
      map.set(tpl.id, tpl);
    }
    for (const tpl of ENG1_ESSAY_TEMPLATES_EXTRA) {
      if (!map.has(tpl.id)) {
        map.set(tpl.id, tpl);
      }
    }
    return Array.from(map.values());
  }, [state.essayTemplates]);

  const partATemplates = useMemo(
    () => allTemplates.filter((t) => t.kind === 'part_a'),
    [allTemplates]
  );
  const partBTemplates = useMemo(
    () => allTemplates.filter((t) => t.kind === 'part_b'),
    [allTemplates]
  );

  // Studio navigation & writing state
  const [studioView, setStudioView] = useState<'workspace' | 'archive'>(
    'workspace'
  );
  const [kind, setKind] = useState<EssayKind>(initialKind ?? 'part_b');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [promptTitle, setPromptTitle] = useState<string>('');
  const [promptScenario, setPromptScenario] = useState<string>('');
  const [essayText, setEssayText] = useState<string>('');
  const [showTemplateHints, setShowTemplateHints] = useState<boolean>(false);

  // Timer state
  const [secondsLeft, setSecondsLeft] = useState<number>(
    DURATION_BY_KIND[initialKind ?? 'part_b']
  );
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  // Grading & streaming state
  const [isGrading, setIsGrading] = useState<boolean>(false);
  const [streamPreview, setStreamPreview] = useState<string>('');
  const [gradingResult, setGradingResult] =
    useState<EssayGradingResult | null>(null);
  const [copiedUpgraded, setCopiedUpgraded] = useState<boolean>(false);

  // Local archive state
  const [archiveEntries, setArchiveEntries] = useState<EssayArchiveEntry[]>(
    () => loadEssayArchive()
  );

  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const templatesForKind = kind === 'part_a' ? partATemplates : partBTemplates;
  const activeTemplate = useMemo(
    () =>
      templatesForKind.find((t) => t.id === selectedTemplateId) ??
      templatesForKind[0] ??
      null,
    [templatesForKind, selectedTemplateId]
  );

  // Sync initial template & fresh archive whenever modal opens
  useEffect(() => {
    if (!open) return;
    setArchiveEntries(loadEssayArchive());
    setStudioView('workspace');

    const requestedTemplate = initialTemplateId
      ? allTemplates.find((t) => t.id === initialTemplateId)
      : undefined;
    const targetKind: EssayKind =
      requestedTemplate?.kind ?? initialKind ?? kind;
    const pool = targetKind === 'part_a' ? partATemplates : partBTemplates;
    const chosen = requestedTemplate ?? pool[0] ?? null;

    if (initialKind || initialTemplateId) {
      setKind(targetKind);
      setSecondsLeft(DURATION_BY_KIND[targetKind]);
      setTimerRunning(false);
    }
    if (chosen && (!selectedTemplateId || initialTemplateId || initialKind)) {
      setSelectedTemplateId(chosen.id);
      setPromptTitle(chosen.title);
      setPromptScenario(chosen.scenario);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialKind, initialTemplateId]);

  // Ensure a valid default template is bound if none selected
  useEffect(() => {
    if (!open) return;
    if (!selectedTemplateId && activeTemplate) {
      setSelectedTemplateId(activeTemplate.id);
      setPromptTitle((prev) => prev || activeTemplate.title);
      setPromptScenario((prev) => prev || activeTemplate.scenario);
    }
  }, [open, selectedTemplateId, activeTemplate]);

  // Countdown tick
  useEffect(() => {
    if (!open || !timerRunning) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          pushToast({
            kind: 'warning',
            title: `${kind === 'part_a' ? 'Part A（15 分钟）' : 'Part B（35 分钟）'}限时结束`,
            detail: '可立即点击「提交精批」查看考研五档估分与逐句升格报告。',
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, timerRunning, kind, pushToast]);

  // Abort active stream on close or unmount
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      setIsGrading(false);
    }
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [open]);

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

  const liveAnalysis = useMemo(
    () => analyzeEnglishEssay(essayText, kind),
    [essayText, kind]
  );

  const handleSwitchKind = useCallback(
    (nextKind: EssayKind) => {
      if (nextKind === kind) return;
      abortRef.current?.abort();
      setIsGrading(false);
      setKind(nextKind);
      setSecondsLeft(DURATION_BY_KIND[nextKind]);
      setTimerRunning(false);
      setGradingResult(null);
      setStreamPreview('');
      setShowTemplateHints(false);
      const nextPool = nextKind === 'part_a' ? partATemplates : partBTemplates;
      const first = nextPool[0];
      if (first) {
        setSelectedTemplateId(first.id);
        setPromptTitle(first.title);
        setPromptScenario(first.scenario);
      }
    },
    [kind, partATemplates, partBTemplates]
  );

  const handleSelectTemplate = useCallback(
    (tplId: string) => {
      const found = templatesForKind.find((t) => t.id === tplId);
      if (!found) return;
      setSelectedTemplateId(found.id);
      setPromptTitle(found.title);
      setPromptScenario(found.scenario);
    },
    [templatesForKind]
  );

  const handleFillSampleDraft = useCallback(() => {
    const sample = ESSAY_SAMPLE_DRAFTS[kind];
    setPromptTitle(sample.title);
    setPromptScenario(sample.scenario);
    setEssayText(sample.draft);
    setGradingResult(null);
    setStreamPreview('');
    setStudioView('workspace');
    textareaRef.current?.focus();
  }, [kind]);

  const handleLoadModelEssay = useCallback(() => {
    if (!activeTemplate) return;
    setPromptTitle(activeTemplate.title);
    setPromptScenario(activeTemplate.scenario);
    setEssayText(activeTemplate.sampleEssay);
    setGradingResult(null);
    setStreamPreview('');
    setStudioView('workspace');
    textareaRef.current?.focus();
  }, [activeTemplate]);

  const handleClearDraft = useCallback(() => {
    abortRef.current?.abort();
    setIsGrading(false);
    setEssayText('');
    setGradingResult(null);
    setStreamPreview('');
    textareaRef.current?.focus();
  }, []);

  const handleResetTimer = useCallback(() => {
    setTimerRunning(false);
    setSecondsLeft(DURATION_BY_KIND[kind]);
  }, [kind]);

  const handleSubmitGrading = useCallback(async () => {
    const trimmed = essayText.trim();
    if (trimmed.length < 15 || liveAnalysis.wordCount < 5) {
      pushToast({
        kind: 'warning',
        title: '请先输入英文作文正文',
        detail: '可手动写作，或点击「填入示例草稿」立即体验四维评分与逐句升格。',
      });
      textareaRef.current?.focus();
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsGrading(true);
    setTimerRunning(false);
    setStreamPreview('');
    setStudioView('workspace');

    const elapsedSeconds = Math.max(0, DURATION_BY_KIND[kind] - secondsLeft);
    const gradingInput = {
      essayText: trimmed,
      kind,
      promptTitle: promptTitle || activeTemplate?.title,
      promptScenario: promptScenario || activeTemplate?.scenario,
      elapsedSeconds,
    };

    try {
      const result = await gradeEnglishEssayStream(
        gradingInput,
        state.aiConfig,
        {
          signal: controller.signal,
          onChunk: (_delta, accumulated) => {
            setStreamPreview(accumulated);
          },
        }
      );

      if (controller.signal.aborted) return;
      setGradingResult(result);

      const archiveItem = createEssayArchiveEntryFromResult(
        gradingInput,
        result,
        selectedTemplateId || undefined
      );
      const updatedArchive = saveEssayArchiveEntry(archiveItem);
      setArchiveEntries(updatedArchive);
    } catch (err) {
      if (isAbortError(err)) {
        pushToast({
          kind: 'info',
          title: '已停止本次精批生成',
          detail: '草稿正文已完整保留，可继续修改后重新提交。',
        });
      } else {
        pushToast({
          kind: 'danger',
          title: '作文精批遇到异常',
          detail:
            err instanceof Error ? err.message : '请检查草稿内容后重试。',
        });
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsGrading(false);
    }
  }, [
    essayText,
    liveAnalysis.wordCount,
    kind,
    secondsLeft,
    promptTitle,
    promptScenario,
    activeTemplate,
    state.aiConfig,
    selectedTemplateId,
    pushToast,
  ]);

  const handleStopGrading = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGrading(false);
  }, []);

  const handleCopyUpgradedEssay = useCallback(async () => {
    const text = gradingResult?.upgradedEssay?.trim();
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedUpgraded(true);
      window.setTimeout(() => setCopiedUpgraded(false), 1800);
      pushToast({
        kind: 'success',
        title: '已复制五档升格全文',
        detail: '可直接粘贴至笔记或背诵复习。',
      });
    } catch {
      pushToast({
        kind: 'warning',
        title: '复制失败',
        detail: '当前环境未授予剪贴板权限，请手动选中复制。',
      });
    }
  }, [gradingResult, pushToast]);

  const handleRestoreArchiveEntry = useCallback(
    (entry: EssayArchiveEntry) => {
      abortRef.current?.abort();
      setIsGrading(false);
      setKind(entry.kind);
      setPromptTitle(entry.title);
      setPromptScenario(entry.scenario ?? '');
      if (entry.templateId) {
        setSelectedTemplateId(entry.templateId);
      }
      setEssayText(entry.originalEssay);
      setTimerRunning(false);
      setSecondsLeft(
        Math.max(0, DURATION_BY_KIND[entry.kind] - entry.elapsedSeconds)
      );

      const restoredAnalysis = analyzeEnglishEssay(
        entry.originalEssay,
        entry.kind
      );
      setGradingResult({
        kind: entry.kind,
        maxScore: entry.maxScore,
        estimatedScore: entry.estimatedScore,
        overallBand: entry.overallBand,
        overallBandLabel: entry.overallBandLabel,
        dimensions: entry.dimensions,
        summary: entry.summary,
        strengths: entry.strengths,
        priorities: entry.priorities,
        sentenceUpgrades: entry.sentenceUpgrades,
        upgradedEssay: entry.upgradedEssay,
        analysis: restoredAnalysis,
        attribution: entry.attribution,
      });
      setStreamPreview('');
      setStudioView('workspace');
    },
    []
  );

  const handleDeleteArchiveEntry = useCallback((id: string) => {
    const next = deleteEssayArchiveEntry(id);
    setArchiveEntries(next);
  }, []);

  // Stop non-Escape keys inside form controls from leaking to any outer shortcut handler
  const handleEditableKeyDown = useCallback(
    (ev: React.KeyboardEvent<HTMLElement>) => {
      if (ev.key !== 'Escape') {
        ev.stopPropagation();
      }
    },
    []
  );

  if (!open) return null;

  const totalDuration = DURATION_BY_KIND[kind];
  const timePct = Math.max(
    0,
    Math.min(100, (secondsLeft / totalDuration) * 100)
  );
  const timeBarColor =
    secondsLeft <= 60
      ? 'bg-[var(--qh-danger)]'
      : secondsLeft <= 180
        ? 'bg-[var(--qh-warn)]'
        : 'bg-[var(--qh-accent)]';

  // Word ruler geometry: ruler spans 0 .. targetMax * 1.25
  const rulerCeiling = Math.round(liveAnalysis.targetMax * 1.25);
  const minZonePct = (liveAnalysis.targetMin / rulerCeiling) * 100;
  const maxZonePct = (liveAnalysis.targetMax / rulerCeiling) * 100;
  const currentWordPct = Math.min(
    100,
    (liveAnalysis.wordCount / rulerCeiling) * 100
  );

  const wordFillClass =
    liveAnalysis.wordCount === 0
      ? 'bg-[var(--qh-border-strong)]'
      : liveAnalysis.wordBand === 'ideal'
        ? 'bg-[var(--qh-accent)]'
        : liveAnalysis.wordBand === 'over'
          ? 'bg-[var(--qh-warn)]'
          : 'bg-[var(--qh-danger)]';

  const wordPillClass =
    liveAnalysis.wordCount === 0
      ? 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
      : liveAnalysis.wordBand === 'ideal'
        ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
        : liveAnalysis.wordBand === 'over'
          ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
          : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]';

  const dimensionList: EssayDimensionScore[] = gradingResult
    ? [
        gradingResult.dimensions.content,
        gradingResult.dimensions.grammar,
        gradingResult.dimensions.vocabulary,
        gradingResult.dimensions.cohesion,
      ]
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14241E]/55 p-2 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="考研英语一 30 分作文限时精批与逐句升格工作台"
      data-testid="essay-writing-studio-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[92vh] sm:max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-[16px] border border-[var(--qh-border)] bg-[var(--qh-surface)] qh-float-shadow">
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
              <PenNib size={19} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="truncate text-[15px] sm:text-base font-semibold text-[var(--qh-ink)]">
                  考研英语一 · 30 分作文限时精批与逐句升格工作台
                </h2>
                <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-accent-ink)]">
                  {allTemplates.length} 套五档母题
                </span>
              </div>
              <p className="truncate text-[11px] sm:text-xs text-[var(--qh-ink-secondary)]">
                词数红绿标尺 · 中式表达实时预警 · 四维五档评分 · 逐句升格与本地练习归档
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Part A / Part B Mode Switch */}
            <div
              role="tablist"
              aria-label="大小作文题型切换"
              className="inline-flex items-center rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={kind === 'part_a'}
                data-testid="essay-kind-part-a"
                onClick={() => handleSwitchKind('part_a')}
                className={`whitespace-nowrap rounded-[8px] px-2.5 py-1 text-xs font-semibold transition ${
                  kind === 'part_a'
                    ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                    : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                Part A (15m)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={kind === 'part_b'}
                data-testid="essay-kind-part-b"
                onClick={() => handleSwitchKind('part_b')}
                className={`whitespace-nowrap rounded-[8px] px-2.5 py-1 text-xs font-semibold transition ${
                  kind === 'part_b'
                    ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                    : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                Part B (35m)
              </button>
            </div>

            {/* Live Countdown Controls */}
            <div className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-1">
              <ClockCountdown
                size={15}
                weight="duotone"
                className={
                  secondsLeft <= 60
                    ? 'text-[var(--qh-danger)]'
                    : secondsLeft <= 180
                      ? 'text-[var(--qh-warn)]'
                      : 'text-[var(--qh-accent)]'
                }
              />
              <span
                data-testid="essay-timer-clock"
                className="font-mono-num text-xs sm:text-sm font-bold text-[var(--qh-ink)]"
              >
                {formatClock(secondsLeft)}
              </span>
              <button
                type="button"
                data-testid="essay-timer-toggle"
                onClick={() => setTimerRunning((v) => !v)}
                aria-label={timerRunning ? '暂停倒计时' : '开始倒计时'}
                className="rounded-md p-1 text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
                title={timerRunning ? '暂停计时' : '开始限时计时'}
              >
                {timerRunning ? (
                  <Pause size={13} weight="fill" />
                ) : (
                  <Play size={13} weight="fill" />
                )}
              </button>
              <button
                type="button"
                data-testid="essay-timer-reset"
                onClick={handleResetTimer}
                aria-label="复位倒计时"
                className="rounded-md p-1 text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
                title="复位倒计时"
              >
                <ArrowCounterClockwise size={13} weight="bold" />
              </button>
            </div>

            {/* History Archive Toggle */}
            <button
              type="button"
              data-testid="essay-toggle-archive-btn"
              onClick={() =>
                setStudioView((v) =>
                  v === 'workspace' ? 'archive' : 'workspace'
                )
              }
              className={`qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border px-2.5 py-1.5 text-xs font-medium transition ${
                studioView === 'archive'
                  ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                  : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <ClockCounterClockwise size={14} weight="duotone" />
              <span>历史归档</span>
              <span className="font-mono-num rounded-full bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                {archiveEntries.length}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭作文精批工作台"
              data-testid="essay-modal-close-btn"
              className="rounded-[8px] p-1.5 text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Main Content */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 sm:px-5 py-4">
          {studioView === 'archive' ? (
            /* ============================================================
             * ARCHIVE VIEW: Local Essay Practice History (max 30)
             * ============================================================ */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-4 py-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[var(--qh-ink)]">
                    本地作文精批归档（保留最近 {MAX_ESSAY_ARCHIVE_ITEMS} 篇）
                  </h3>
                  <p className="text-xs text-[var(--qh-ink-secondary)]">
                    自动持久化于本机浏览器存储，支持随时回看原文、四维评分与逐句升格对照。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStudioView('workspace')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--qh-accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                >
                  <PenNib size={13} weight="duotone" />
                  <span>返回写作台</span>
                </button>
              </div>

              {archiveEntries.length === 0 ? (
                <div className="rounded-[14px] border border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-canvas)] px-6 py-12 text-center">
                  <ClockCounterClockwise
                    size={32}
                    weight="duotone"
                    className="mx-auto text-[var(--qh-ink-muted)]"
                  />
                  <p className="mt-2.5 text-sm font-semibold text-[var(--qh-ink)]">
                    暂无历史作文精批记录
                  </p>
                  <p className="mt-1 text-xs text-[var(--qh-ink-secondary)]">
                    返回写作台输入英文作文（或点击「填入示例草稿」）并提交精批，系统会自动保存至本地归档。
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {archiveEntries.map((entry) => (
                    <article
                      key={entry.id}
                      data-testid="essay-archive-item"
                      className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 transition hover:border-[var(--qh-accent-border)]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-accent-ink)]">
                              {entry.kind === 'part_a'
                                ? 'Part A 小作文'
                                : 'Part B 大作文'}
                            </span>
                            <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                              {formatArchiveTime(entry.createdAt)}
                            </span>
                            <span className="font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                              · {entry.wordCount} 词
                            </span>
                            {entry.elapsedSeconds > 0 && (
                              <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                                · 用时 {formatClock(entry.elapsedSeconds)}
                              </span>
                            )}
                            {renderAttributionBadge(entry.attribution)}
                          </div>
                          <h4 className="truncate text-sm font-semibold text-[var(--qh-ink)]">
                            {entry.title}
                          </h4>
                          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                            {entry.summary}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-1.5 text-right">
                            <div className="font-mono-num text-sm font-bold text-[var(--qh-accent-ink)]">
                              {entry.estimatedScore.toFixed(1)} / {entry.maxScore}
                            </div>
                            <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                              第 {entry.overallBand} 档
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRestoreArchiveEntry(entry)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-2 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent)] hover:text-white"
                          >
                            <span>回看精批</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteArchiveEntry(entry.id)}
                            aria-label={`删除归档 ${entry.title}`}
                            className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2 text-[var(--qh-ink-muted)] transition hover:border-[var(--qh-danger-border)] hover:bg-[var(--qh-danger-bg)] hover:text-[var(--qh-danger)]"
                          >
                            <Trash size={14} />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* ============================================================
             * WORKSPACE VIEW: Split Writing Editor + Real-time Diagnostics & Grading
             * ============================================================ */
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* LEFT 7 COLS: Prompt Picker + Word Ruler + Editor + Live Diagnostics */}
              <div className="min-w-0 space-y-3.5 lg:col-span-7">
                {/* Prompt Picker Card */}
                <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="essay-template-select"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]"
                    >
                      <Article
                        size={14}
                        weight="duotone"
                        className="text-[var(--qh-accent)]"
                      />
                      <span>
                        载入母题题干（
                        {kind === 'part_a'
                          ? `Part A · ${partATemplates.length} 篇`
                          : `Part B · ${partBTemplates.length} 篇`}
                        ）
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="essay-fill-sample-draft"
                        onClick={handleFillSampleDraft}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent)] hover:text-white"
                      >
                        <Sparkle size={12} weight="duotone" />
                        <span>填入示例草稿</span>
                      </button>

                      {activeTemplate && (
                        <button
                          type="button"
                          data-testid="essay-load-model-btn"
                          onClick={handleLoadModelEssay}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]"
                        >
                          <BookOpenText size={12} weight="duotone" />
                          <span>载入高分范文</span>
                        </button>
                      )}

                      {essayText.length > 0 && (
                        <button
                          type="button"
                          data-testid="essay-clear-btn"
                          onClick={handleClearDraft}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-1 text-[11px] font-medium text-[var(--qh-ink-muted)] transition hover:border-[var(--qh-danger-border)] hover:text-[var(--qh-danger)]"
                        >
                          <span>清空</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <select
                    id="essay-template-select"
                    value={activeTemplate?.id ?? ''}
                    onChange={(e) => handleSelectTemplate(e.target.value)}
                    onKeyDown={handleEditableKeyDown}
                    className="qh-focus-ring w-full rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs font-medium text-[var(--qh-ink)]"
                  >
                    {templatesForKind.map((tpl, idx) => (
                      <option key={tpl.id} value={tpl.id}>
                        {String(idx + 1).padStart(2, '0')}. {tpl.title}
                      </option>
                    ))}
                  </select>

                  {promptScenario && (
                    <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                      <span className="font-semibold text-[var(--qh-ink)]">
                        审题要点：
                      </span>
                      {promptScenario}
                    </p>
                  )}

                  {activeTemplate && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowTemplateHints((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--qh-accent-ink)] hover:underline"
                      >
                        <ListChecks size={13} weight="duotone" />
                        <span>
                          {showTemplateHints
                            ? '收起谋篇框架与亮点句提示'
                            : '展开谋篇框架与亮点句提示（卡壳时参考）'}
                        </span>
                        {showTemplateHints ? (
                          <CaretUp size={12} />
                        ) : (
                          <CaretDown size={12} />
                        )}
                      </button>

                      {showTemplateHints && (
                        <div className="mt-2.5 space-y-2 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3 text-xs">
                          <div className="space-y-1">
                            <div className="font-semibold text-[var(--qh-ink)]">
                              段落谋篇结构：
                            </div>
                            <ol className="list-decimal space-y-1 pl-4 text-[var(--qh-ink-secondary)]">
                              {activeTemplate.structure.map((s, idx) => (
                                <li key={idx}>{s}</li>
                              ))}
                            </ol>
                          </div>
                          <div className="space-y-1 border-t border-[var(--qh-border)] pt-2">
                            <div className="font-semibold text-[var(--qh-ink)]">
                              五档亮点句参考（前 3 句）：
                            </div>
                            <ul className="space-y-1 text-[var(--qh-ink-secondary)]">
                              {activeTemplate.highScoreSentences
                                .slice(0, 3)
                                .map((sent, idx) => (
                                  <li key={idx} className="leading-relaxed">
                                    {idx + 1}. {sent}
                                  </li>
                                ))}
                            </ul>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Word Count Red/Green Progress Ruler */}
                <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-sm font-bold text-[var(--qh-ink)]">
                        {liveAnalysis.wordCount} 词
                      </span>
                      <span
                        data-testid="essay-word-band-pill"
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${wordPillClass}`}
                      >
                        {liveAnalysis.wordBandLabel}
                      </span>
                    </div>
                    <div className="font-mono-num flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--qh-ink-secondary)]">
                      <span>{liveAnalysis.sentenceCount} 句</span>
                      <span>句均 {liveAnalysis.avgWordsPerSentence} 词</span>
                      <span>多样度 {liveAnalysis.lexicalDiversityPct}%</span>
                    </div>
                  </div>

                  {/* Ruler Track with Ideal Golden Zone Highlight */}
                  <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle)]">
                    {/* Shaded Ideal Band */}
                    <div
                      className="absolute inset-y-0 bg-[var(--qh-accent-tint)] border-x border-[var(--qh-accent-border)]"
                      style={{
                        left: `${minZonePct}%`,
                        width: `${Math.max(4, maxZonePct - minZonePct)}%`,
                      }}
                      title={`黄金词数区间：${liveAnalysis.targetMin}–${liveAnalysis.targetMax} 词`}
                    />
                    {/* Active Word Progress Bar */}
                    <div
                      className={`relative h-full rounded-full transition-all duration-200 ${wordFillClass}`}
                      style={{ width: `${currentWordPct}%` }}
                    />
                  </div>

                  <div className="font-mono-num flex items-center justify-between text-[10.5px] text-[var(--qh-ink-muted)]">
                    <span>0</span>
                    <span>
                      下限 {liveAnalysis.targetMin} 词 · 上限{' '}
                      {liveAnalysis.targetMax} 词
                    </span>
                    <span>{rulerCeiling}+</span>
                  </div>

                  {/* Cohesive & Advanced Structure Chips */}
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--qh-border)] pt-2 text-[11px]">
                    <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[var(--qh-ink-secondary)]">
                      衔接词命中 {liveAnalysis.cohesiveDevicesHit.length}
                    </span>
                    <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[var(--qh-ink-secondary)]">
                      高阶句式 {liveAnalysis.advancedStructuresHit.length}
                    </span>
                    {liveAnalysis.chinglishIssues.length > 0 ? (
                      <span className="font-mono-num inline-flex items-center gap-1 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2 py-0.5 font-semibold text-[var(--qh-warn)]">
                        <Warning size={11} weight="fill" />
                        <span>
                          拼写/中式表达预警 {liveAnalysis.chinglishIssues.length}{' '}
                          处
                        </span>
                      </span>
                    ) : liveAnalysis.wordCount > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 font-medium text-[var(--qh-accent-ink)]">
                        <CheckCircle size={11} weight="fill" />
                        <span>0 处拼写/中式表达预警</span>
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Writing Textarea */}
                <div className="space-y-1.5">
                  <textarea
                    ref={textareaRef}
                    data-testid="essay-editor-textarea"
                    value={essayText}
                    onChange={(e) => setEssayText(e.target.value)}
                    onKeyDown={handleEditableKeyDown}
                    rows={11}
                    spellCheck={false}
                    placeholder={
                      kind === 'part_a'
                        ? '在此撰写考研英语一 Part A 应用文（目标 80–120 词，建议 15 分钟内完成）...\n可点击上方「填入示例草稿」立即体验四维精批与逐句升格。'
                        : '在此撰写考研英语一 Part B 图画/图表大作文（目标 160–200 词，建议 35 分钟内完成）...\n可点击上方「填入示例草稿」立即体验四维精批与逐句升格。'
                    }
                    className="qh-focus-ring w-full resize-y rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-4 py-3 text-[13.5px] leading-[1.8] text-[var(--qh-ink)] placeholder:text-[var(--qh-ink-muted)]"
                  />
                  <p className="text-[11.5px] text-[var(--qh-ink-secondary)]">
                    {liveAnalysis.readinessHint}
                  </p>
                </div>

                {/* Live Chinglish & Spelling Alert List */}
                {liveAnalysis.chinglishIssues.length > 0 && (
                  <div
                    data-testid="essay-chinglish-panel"
                    className="rounded-[12px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-warn)]">
                        <Warning size={14} weight="fill" />
                        <span>
                          实时拼写与中式表达（Chinglish）诊断（
                          {liveAnalysis.chinglishIssues.length} 处）
                        </span>
                      </span>
                      <span className="text-[11px] text-[var(--qh-ink-secondary)]">
                        提交精批时将自动完成逐句改写
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {liveAnalysis.chinglishIssues.slice(0, 6).map((issue) => (
                        <div
                          key={issue.id}
                          className="rounded-[9px] border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-[var(--qh-danger-bg)] px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-[var(--qh-danger)]">
                              {issue.matched}
                            </span>
                            <span className="text-[var(--qh-ink-muted)]">
                              →
                            </span>
                            <span className="rounded bg-[var(--qh-accent-tint)] px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                              {issue.suggestion}
                            </span>
                            <span className="ml-auto rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--qh-ink-secondary)]">
                              {getIssueCategoryLabel(issue.category)}
                            </span>
                          </div>
                          <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                            {issue.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT 5 COLS: Grading Report, 4-Dimension Bars & Sentence Upgrades */}
              <div className="min-w-0 space-y-3.5 lg:col-span-5">
                {isGrading ? (
                  <div
                    data-testid="essay-grading-streaming"
                    className="rounded-[14px] border border-[var(--qh-accent-border)] bg-[var(--qh-canvas)] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--qh-accent-ink)]">
                        <span className="h-2 w-2 rounded-full bg-[var(--qh-accent)] qh-pulse-dot" />
                        <span>正在按考研英语一五档标准流式精批...</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleStopGrading}
                        className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-danger)]"
                      >
                        <StopCircle size={13} weight="fill" />
                        <span>停止生成</span>
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3 font-mono-num text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                      {streamPreview ||
                        '正在核验词数标尺、句法结构、词汇多样度与逐句升格方案...'}
                    </div>
                  </div>
                ) : gradingResult ? (
                  <div
                    data-testid="essay-grading-report"
                    className="space-y-3.5"
                  >
                    {/* Overall Score & Honest Attribution Card */}
                    <div className="rounded-[14px] border border-[var(--qh-accent-border)] bg-[var(--qh-canvas)] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                          <Trophy
                            size={15}
                            weight="duotone"
                            className="text-[var(--qh-accent)]"
                          />
                          <span>考研英语一五档精批结论</span>
                        </span>
                        {renderAttributionBadge(gradingResult.attribution)}
                      </div>

                      <div className="flex flex-wrap items-baseline justify-between gap-3 rounded-[11px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-3">
                        <div>
                          <div className="text-[11px] text-[var(--qh-ink-muted)]">
                            预估考研折算得分
                          </div>
                          <div
                            data-testid="essay-estimated-score"
                            className="font-mono-num mt-0.5 text-2xl font-bold text-[var(--qh-accent-ink)]"
                          >
                            {gradingResult.estimatedScore.toFixed(1)}
                            <span className="ml-1 text-sm font-medium text-[var(--qh-ink-muted)]">
                              / {gradingResult.maxScore} 分
                            </span>
                          </div>
                        </div>
                        <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-1 text-xs font-semibold text-[var(--qh-accent-ink)]">
                          {gradingResult.overallBandLabel}
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                        {gradingResult.summary}
                      </p>

                      {/* 4-Dimension 1-5 Band Bars */}
                      <div className="space-y-2.5 border-t border-[var(--qh-border)] pt-3">
                        <div className="text-xs font-semibold text-[var(--qh-ink)]">
                          四维 1–5 档精细剖析
                        </div>
                        {dimensionList.map((dim) => (
                          <div
                            key={dim.key}
                            data-testid={`essay-dim-${dim.key}`}
                            className="space-y-1 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-[var(--qh-ink)]">
                                {dim.label}
                              </span>
                              <span className="font-mono-num font-bold text-[var(--qh-accent-ink)]">
                                {dim.band} / {dim.maxBand} 档
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle)]">
                              <div
                                className={`h-full rounded-full transition-all ${getDimensionBarColor(dim.band)}`}
                                style={{ width: `${dim.scorePct}%` }}
                              />
                            </div>
                            <p className="text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                              {dim.comment}
                            </p>
                          </div>
                        ))}
                      </div>

                      {/* Strengths & Priorities */}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/55 p-2.5 space-y-1">
                          <div className="text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                            亮点保留
                          </div>
                          <ul className="space-y-1 text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                            {gradingResult.strengths.map((item, idx) => (
                              <li key={idx}>• {item}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="rounded-[10px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] p-2.5 space-y-1">
                          <div className="text-[11px] font-semibold text-[var(--qh-warn)]">
                            优先提分动作
                          </div>
                          <ul className="space-y-1 text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                            {gradingResult.priorities.map((item, idx) => (
                              <li key={idx}>• {item}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>

                    {/* Sentence-by-Sentence Upgrade Cards */}
                    <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                          <Quotes
                            size={14}
                            weight="duotone"
                            className="text-[var(--qh-accent)]"
                          />
                          <span>
                            逐句升格对照修改（
                            {gradingResult.sentenceUpgrades.length} 句）
                          </span>
                        </h3>
                      </div>

                      <div className="space-y-2.5">
                        {gradingResult.sentenceUpgrades.map((item, idx) => (
                          <div
                            key={idx}
                            data-testid="essay-sentence-upgrade-card"
                            className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3 space-y-2 text-xs"
                          >
                            <div className="space-y-1">
                              <span className="font-mono-num rounded bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--qh-ink-muted)]">
                                原句 0{idx + 1}
                              </span>
                              <p className="break-words text-[12px] leading-relaxed text-[var(--qh-ink-secondary)]">
                                {item.original}
                              </p>
                            </div>
                            <div className="space-y-1 rounded-[8px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/50 p-2.5">
                              <span className="font-mono-num text-[10px] font-semibold text-[var(--qh-accent-ink)]">
                                五档升格
                              </span>
                              <p className="break-words text-[12.5px] font-medium leading-relaxed text-[var(--qh-ink)]">
                                {item.upgraded}
                              </p>
                            </div>
                            <p className="text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                              <span className="font-semibold text-[var(--qh-ink)]">
                                升格点评：
                              </span>
                              {item.tip}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Full Upgraded Essay + One-Click Copy */}
                    <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                          <BookOpenText
                            size={14}
                            weight="duotone"
                            className="text-[var(--qh-accent)]"
                          />
                          <span>完整五档升格范文</span>
                        </h3>
                        <button
                          type="button"
                          data-testid="essay-copy-upgraded-btn"
                          onClick={() => void handleCopyUpgradedEssay()}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[var(--qh-accent)] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                        >
                          {copiedUpgraded ? (
                            <>
                              <Check size={12} weight="bold" />
                              <span>已复制升格全文</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>复制升格全文</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="whitespace-pre-line break-words rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-3 text-[12.5px] leading-[1.85] text-[var(--qh-ink)]">
                        {gradingResult.upgradedEssay}
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Initial Ready State before Grading */
                  <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-5 space-y-4">
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                        <Sparkle size={12} weight="fill" />
                        <span>四维五档精批 · 诚实 AI / 离线双擎</span>
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--qh-ink)]">
                        提交作文后，这里将即时生成完整精批报告
                      </h3>
                      <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                        支持已配置的真实 Gemini API / Gemini CLI / OpenAI 兼容模型流式精批；未配置外部 AI 时自动切换严谨离线规则精批引擎并诚实标注来源。
                      </p>
                    </div>

                    <div className="space-y-2 text-xs text-[var(--qh-ink-secondary)]">
                      <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2">
                        1. 四维 1–5 档打分（内容切题 / 语法结构 / 词汇多样 / 篇章衔接）与 10/20 分制折算
                      </div>
                      <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2">
                        2. 逐句升格对照卡：精准消灭中式表达、连词叠用与拼写硬伤
                      </div>
                      <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2">
                        3. 完整五档升格范文一键复制，并自动沉淀至本地历史归档（最多 30 篇）
                      </div>
                    </div>

                    {liveAnalysis.advancedStructuresHit.length > 0 && (
                      <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/45 p-3 space-y-1.5">
                        <div className="text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                          当前正文已命中高阶句式（
                          {liveAnalysis.advancedStructuresHit.length} 类）：
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {liveAnalysis.advancedStructuresHit.map((hit, i) => (
                            <span
                              key={i}
                              className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-accent-ink)]"
                            >
                              {hit.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Modal Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--qh-border)] bg-[var(--qh-canvas)] px-3.5 sm:px-5 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--qh-ink-secondary)]">
            <span className="font-mono-num">
              {kind === 'part_a'
                ? 'Part A 应用文 · 10 分制'
                : 'Part B 图画/图表 · 20 分制'}
            </span>
            <span className="hidden sm:inline text-[var(--qh-ink-muted)]">
              · 按 ESC 可随时关闭弹窗
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs sm:text-sm font-medium text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
            >
              关闭
            </button>

            {studioView === 'workspace' &&
              (isGrading ? (
                <button
                  type="button"
                  onClick={handleStopGrading}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--qh-danger)] transition hover:opacity-90"
                >
                  <StopCircle size={16} weight="fill" />
                  <span>停止精批生成</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="essay-submit-grade-btn"
                  onClick={() => void handleSubmitGrading()}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
                >
                  <Sparkle size={16} weight="duotone" />
                  <span>提交精批 · 四维评分与逐句升格</span>
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
