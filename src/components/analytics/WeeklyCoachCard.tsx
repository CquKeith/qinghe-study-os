import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  Brain,
  CalendarCheck,
  CaretDown,
  CaretUp,
  CheckCircle,
  Clock,
  Dna,
  Lightning,
  Sparkle,
  Target,
  Timer,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  applyWeeklyCoachPatchToState,
  generateWeeklyCoachReport,
  sanitizeCoachText,
  undoWeeklyCoachPatchFromState,
} from '../../services/ai/weeklyCoach';
import { formatTimingDuration } from '../../services/examTimingAnalytics';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  TaskCategory,
  WeeklyCoachForgettingNode,
  WeeklyCoachReport,
  WeeklyCoachUndoSnapshot,
} from '../../types';

export interface WeeklyCoachCardProps {
  report?: WeeklyCoachReport | null;
  undoSnapshot?: WeeklyCoachUndoSnapshot | null;
  onSaveReport?: (report: WeeklyCoachReport) => void;
  onApplyPatch?: (report: WeeklyCoachReport) => void;
  onUndoPatch?: () => void;
}

const CATEGORY_META: Record<
  TaskCategory,
  { label: string; badgeClass: string }
> = {
  new_learn: {
    label: '新知精学',
    badgeClass:
      'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]',
  },
  review: {
    label: 'FSRS 复习',
    badgeClass:
      'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]',
  },
  practice: {
    label: '限时专练',
    badgeClass:
      'border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)]',
  },
  mistake: {
    label: '错因手术',
    badgeClass:
      'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]',
  },
};

const URGENCY_META: Record<
  WeeklyCoachForgettingNode['urgency'],
  { label: string; className: string }
> = {
  critical: {
    label: '紧急',
    className:
      'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]',
  },
  warning: {
    label: '预警',
    className:
      'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]',
  },
  watch: {
    label: '关注',
    className:
      'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]',
  },
};

function formatShortMonthDay(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[1]}-${parts[2]}`;
}

function safeMetricInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

export const WeeklyCoachCard: React.FC<WeeklyCoachCardProps> = ({
  report,
  undoSnapshot,
  onSaveReport,
  onApplyPatch,
  onUndoPatch,
}) => {
  const { state, theme, pushToast } = useStudyStore();
  const isDark = theme === 'dark';

  const [localReport, setLocalReport] = useState<WeeklyCoachReport | null>(null);
  const [localUndo, setLocalUndo] = useState<WeeklyCoachUndoSnapshot | null>(
    null
  );
  const [localAppliedPatchId, setLocalAppliedPatchId] = useState<string | null>(
    null
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [patchExpanded, setPatchExpanded] = useState(true);

  useEffect(() => {
    setLocalReport(null);
    setLocalUndo(null);
    setLocalAppliedPatchId(null);
  }, [state.profileMode]);

  const activeReport =
    report !== undefined
      ? report
      : (localReport ?? state.lastWeeklyCoachReport ?? null);
  const activeUndo =
    undoSnapshot !== undefined
      ? undoSnapshot
      : (localUndo ?? state.lastWeeklyCoachUndo ?? null);

  const engineBadge = useMemo(() => {
    if (activeReport) {
      if (activeReport.attribution.isLiveExternal) {
        return {
          label: sanitizeCoachText(activeReport.attribution.model || '外部 AI 模型'),
          isExternal: true,
          detail: activeReport.attribution.fallbackReason,
        };
      }
      return {
        label: '本地启发式引擎',
        isExternal: false,
        detail: activeReport.attribution.fallbackReason,
      };
    }

    const cfg = state.aiConfig;
    if (cfg.provider === 'gemini_api') {
      return {
        label: cfg.geminiModel?.trim() || 'Gemini API',
        isExternal: true,
        detail: undefined,
      };
    }
    if (cfg.provider === 'gemini_cli') {
      return {
        label: cfg.geminiCliModel?.trim()
          ? `Gemini CLI (${cfg.geminiCliModel.trim()})`
          : 'Gemini CLI',
        isExternal: true,
        detail: undefined,
      };
    }
    if (cfg.provider === 'openai_compatible') {
      return {
        label: cfg.openaiModel?.trim() || 'OpenAI 兼容模型',
        isExternal: true,
        detail: undefined,
      };
    }
    return {
      label: '本地启发式引擎',
      isExternal: false,
      detail: undefined,
    };
  }, [activeReport, state.aiConfig]);

  const isCurrentPatchApplied = useMemo(() => {
    if (!activeReport) return false;
    const patch = activeReport.schedulePatch;
    if (activeUndo && activeUndo.patchId === patch.patchId) return true;
    if (localAppliedPatchId === patch.patchId) return true;
    if (patch.tasks.length > 0) {
      const existingIds = new Set((state.tasks || []).map((t) => t.id));
      const allPresent = patch.tasks.every((_, idx) =>
        existingIds.has(`coach-${patch.patchId}-${idx}`)
      );
      if (allPresent) return true;
    }
    return false;
  }, [activeReport, activeUndo, localAppliedPatchId, state.tasks]);

  const handleGenerate = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    try {
      const generated = await generateWeeklyCoachReport(state);
      setLocalReport(generated);
      setPatchExpanded(true);
      onSaveReport?.(generated);
      pushToast({
        kind: 'success',
        title: '每周复盘诊断与下周补丁已生成',
        detail: generated.attribution.isLiveExternal
          ? `已结合 ${generated.attribution.model} 润色诊断结论，可在下方预览并一键应用补丁。`
          : generated.attribution.fallbackReason
            ? `外部模型暂不可用，已自动回退本地启发式引擎完成诊断。`
            : '已完成近 7 日学情诊断，可直接预览并应用下周靶向补丁。',
      });
    } catch {
      pushToast({
        kind: 'danger',
        title: '复盘生成失败',
        detail: '请稍后重试，当前学习档案未受影响。',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyPatch = () => {
    if (!activeReport) return;
    if (onApplyPatch) {
      onApplyPatch(activeReport);
      setLocalAppliedPatchId(activeReport.schedulePatch.patchId);
      return;
    }
    const result = applyWeeklyCoachPatchToState(state, activeReport);
    setLocalUndo(result.undoSnapshot);
    setLocalAppliedPatchId(activeReport.schedulePatch.patchId);
    pushToast({
      kind: 'success',
      title: '已应用下周计划补丁',
      detail: result.undoSnapshot.summary,
    });
  };

  const handleUndoPatch = () => {
    if (!activeUndo) return;
    if (onUndoPatch) {
      onUndoPatch();
      setLocalAppliedPatchId(null);
      setLocalUndo(null);
      return;
    }
    const result = undoWeeklyCoachPatchFromState(state, activeUndo);
    setLocalUndo(null);
    setLocalAppliedPatchId(null);
    pushToast({
      kind: 'info',
      title: '已撤回上次计划补丁',
      detail: `已移除 ${result.removedCount} 项补丁任务并还原 ${result.restoredCount} 项原定计划。`,
    });
  };

  return (
    <section
      data-testid="weekly-coach-card"
      className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)]"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: isDark
                  ? 'rgba(46, 168, 123, 0.16)'
                  : '#E7F4EE',
                borderColor: isDark ? 'rgba(46, 168, 123, 0.35)' : '#B9DEC9',
                color: 'var(--qh-accent)',
              }}
            >
              <Sparkle size={13} weight="duotone" />
              <span>AI 每周复盘教练</span>
            </span>
            <span
              title={engineBadge.detail || engineBadge.label}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]"
            >
              <Lightning
                size={12}
                weight="duotone"
                className="shrink-0 text-[var(--qh-accent)]"
              />
              <span className="truncate">{engineBadge.label}</span>
            </span>
            {activeReport && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                <CalendarCheck size={12} weight="duotone" />
                <span>
                  {activeReport.windowStartDate} 至 {activeReport.windowEndDate}
                </span>
              </span>
            )}
          </div>

          <h2 className="flex items-center gap-2 text-[16px] font-bold tracking-tight text-[var(--qh-ink)] sm:text-[17px]">
            <CalendarCheck
              size={20}
              weight="duotone"
              className="shrink-0 text-[var(--qh-accent)]"
            />
            <span className="min-w-0">
              AI 每周复盘教练 · 诊断与下周计划补丁
            </span>
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
            聚合近 7 日专注时长、耗时黑洞、错因 DNA 与 FSRS 遗忘临界点，生成可预览、可一键应用且随时可撤回的下周学习补丁。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          {!activeReport && activeUndo && (
            <button
              type="button"
              data-testid="weekly-coach-undo-btn"
              onClick={handleUndoPatch}
              className="qh-focus-ring inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-danger)] hover:text-[var(--qh-danger)]"
            >
              <ArrowCounterClockwise size={15} weight="duotone" />
              <span>撤回上次补丁</span>
            </button>
          )}
          <button
            type="button"
            data-testid="weekly-coach-generate-btn"
            disabled={isGenerating}
            onClick={handleGenerate}
            className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Sparkle
              size={15}
              weight="duotone"
              className={isGenerating ? 'animate-spin' : undefined}
            />
            <span>
              {isGenerating
                ? '正在诊断近 7 日学情...'
                : activeReport
                  ? '重新生成本周复盘'
                  : '一键生成本周复盘'}
            </span>
          </button>
        </div>
      </div>

      {/* Empty pre-generate invitation */}
      {!activeReport ? (
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-[12px] border border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] p-4 sm:grid-cols-3">
          <div className="flex items-start gap-2.5">
            <Timer
              size={18}
              weight="duotone"
              className="mt-0.5 shrink-0 text-[var(--qh-warn)]"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--qh-ink)]">
                耗时黑洞定位
              </p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                识别超出基准配速的高耗考点，给出定时提速专练建议。
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Dna
              size={18}
              weight="duotone"
              className="mt-0.5 shrink-0 text-[var(--qh-danger)]"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--qh-ink)]">
                错因 DNA 归因
              </p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                聚类高频失误标签占比，对症匹配考研专项清零动作。
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Brain
              size={18}
              weight="duotone"
              className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--qh-ink)]">
                FSRS 遗忘抢救与补丁
              </p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                自动排出下周 4–6 项靶向任务，支持一键写入与无损撤回。
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Executive Brief + 4 KPI Pills */}
          <div className="rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                <Target size={12} weight="duotone" />
                <span>
                  {activeReport.hasEnoughData ? '近 7 日真实学情诊断' : '零起点轻量起步建议'}
                </span>
              </span>
              {activeReport.attribution.fallbackReason && (
                <span className="text-[11px] text-[var(--qh-ink-muted)]">
                  回退说明：{sanitizeCoachText(activeReport.attribution.fallbackReason)}
                </span>
              )}
            </div>

            <h3 className="mt-2 text-[15px] font-bold leading-snug text-[var(--qh-ink)]">
              {sanitizeCoachText(activeReport.headline)}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--qh-ink-secondary)] sm:text-[13px]">
              {sanitizeCoachText(activeReport.executiveSummary)}
            </p>

            {/* 4 KPI Pills */}
            <div className="mt-3.5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2.5">
                <span className="flex items-center gap-1 text-[11px] text-[var(--qh-ink-muted)]">
                  <Clock size={12} weight="duotone" />
                  <span>7 日专注分钟</span>
                </span>
                <p className="mt-1 text-base font-bold text-[var(--qh-ink)] tabular-nums">
                  {safeMetricInt(activeReport.metrics.activeStudyMinutes7d)} 分钟
                </p>
              </div>
              <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2.5">
                <span className="flex items-center gap-1 text-[11px] text-[var(--qh-ink-muted)]">
                  <Target size={12} weight="duotone" />
                  <span>测验次数</span>
                </span>
                <p className="mt-1 text-base font-bold text-[var(--qh-ink)] tabular-nums">
                  {safeMetricInt(activeReport.metrics.quizzesDone7d)} 次
                </p>
              </div>
              <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2.5">
                <span className="flex items-center gap-1 text-[11px] text-[var(--qh-ink-muted)]">
                  <CheckCircle size={12} weight="duotone" />
                  <span>完成任务</span>
                </span>
                <p className="mt-1 text-base font-bold text-[var(--qh-ink)] tabular-nums">
                  {safeMetricInt(activeReport.metrics.tasksCompleted7d)} 项
                </p>
              </div>
              <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2.5">
                <span className="flex items-center gap-1 text-[11px] text-[var(--qh-ink-muted)]">
                  <Brain size={12} weight="duotone" />
                  <span>平均保持率</span>
                </span>
                <p className="mt-1 text-base font-bold text-[var(--qh-accent)] tabular-nums">
                  {safeMetricInt(activeReport.metrics.avgRetentionPct)}%
                </p>
              </div>
            </div>

            {activeReport.actionBullets.length > 0 && (
              <ul className="mt-3.5 space-y-1.5 border-t border-[var(--qh-accent-border)] pt-3">
                {activeReport.actionBullets.map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs leading-relaxed text-[var(--qh-ink)]"
                  >
                    <ArrowRight
                      size={13}
                      weight="bold"
                      className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
                    />
                    <span className="min-w-0 break-words">
                      {sanitizeCoachText(bullet)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 3 Compact Diagnostic Columns */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Column 1: 耗时黑洞 Top */}
            <div className="flex flex-col rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-[var(--qh-ink)]">
                  <Timer
                    size={16}
                    weight="duotone"
                    className="text-[var(--qh-warn)]"
                  />
                  <span>耗时黑洞 Top</span>
                </h3>
                <span className="text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                  {activeReport.overtimeBlackholes.length} 项
                </span>
              </div>

              {activeReport.overtimeBlackholes.length === 0 ? (
                <p className="my-auto rounded-[10px] border border-dashed border-[var(--qh-border)] bg-[var(--qh-surface)] p-3 text-xs leading-relaxed text-[var(--qh-ink-muted)]">
                  近 7 日暂无明显超时黑洞；完成限时测验或全真模拟后将自动聚合逐题耗时。
                </p>
              ) : (
                <div className="space-y-2.5">
                  {activeReport.overtimeBlackholes.map((node) => (
                    <div
                      key={node.nodeId}
                      className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-block rounded bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                            {sanitizeCoachText(node.courseName)}
                          </span>
                          <p className="mt-1 truncate text-xs font-semibold text-[var(--qh-ink)]">
                            {sanitizeCoachText(node.title)}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--qh-warn)] tabular-nums">
                          {Number.isFinite(node.overtimeRatio)
                            ? node.overtimeRatio.toFixed(1)
                            : '0.0'}
                          x
                        </span>
                      </div>
                      <p className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                        <span>
                          均耗 {formatTimingDuration(node.avgSeconds)} / 基准{' '}
                          {formatTimingDuration(node.expectedSeconds)}
                        </span>
                        {node.wrongCount > 0 && (
                          <span className="font-medium text-[var(--qh-danger)]">
                            失分 {safeMetricInt(node.wrongCount)} 次
                          </span>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Column 2: 错因 DNA */}
            <div className="flex flex-col rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-[var(--qh-ink)]">
                  <Dna
                    size={16}
                    weight="duotone"
                    className="text-[var(--qh-danger)]"
                  />
                  <span>错因 DNA</span>
                </h3>
                <span className="text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                  待清零 {safeMetricInt(activeReport.metrics.unresolvedMistakes)} 题
                </span>
              </div>

              {activeReport.mistakeDna.length === 0 ? (
                <p className="my-auto rounded-[10px] border border-dashed border-[var(--qh-border)] bg-[var(--qh-surface)] p-3 text-xs leading-relaxed text-[var(--qh-ink-muted)]">
                  当前暂无未清零错题记录，继续保持学后随堂验真节奏即可。
                </p>
              ) : (
                <div className="space-y-2.5">
                  {activeReport.mistakeDna.map((item) => (
                    <div
                      key={item.tag}
                      className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--qh-ink)]">
                          {sanitizeCoachText(item.tag)}
                        </span>
                        <span className="text-[11px] font-semibold text-[var(--qh-danger)] tabular-nums">
                          {safeMetricInt(item.count)} 题 · {safeMetricInt(item.pct)}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle)]">
                        <div
                          className="h-full rounded-full bg-[var(--qh-danger)] transition-all"
                          style={{
                            width: `${Math.min(100, Math.max(4, safeMetricInt(item.pct)))}%`,
                          }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                        {sanitizeCoachText(item.advice)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Column 3: FSRS 高遗忘 Top 5 */}
            <div className="flex flex-col rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-[var(--qh-ink)]">
                  <Brain
                    size={16}
                    weight="duotone"
                    className="text-[var(--qh-accent)]"
                  />
                  <span>FSRS 高遗忘 Top 5</span>
                </h3>
                <span className="text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                  {activeReport.topForgettingNodes.length} 个节点
                </span>
              </div>

              {activeReport.topForgettingNodes.length === 0 ? (
                <p className="my-auto rounded-[10px] border border-dashed border-[var(--qh-border)] bg-[var(--qh-surface)] p-3 text-xs leading-relaxed text-[var(--qh-ink-muted)]">
                  完成首次随堂测验后将建立 FSRS 记忆曲线，并自动标出最容易遗忘的 5 个考点。
                </p>
              ) : (
                <div className="space-y-2">
                  {activeReport.topForgettingNodes.map((node) => {
                    const urgency = URGENCY_META[node.urgency] ?? URGENCY_META.watch;
                    return (
                      <div
                        key={node.nodeId}
                        className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--qh-ink)]">
                            {sanitizeCoachText(node.title)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                            {sanitizeCoachText(node.courseName)} · 掌握度{' '}
                            {safeMetricInt(node.masteryScore)}%
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="text-xs font-bold text-[var(--qh-ink)] tabular-nums">
                            {safeMetricInt(node.retentionPct)}%
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${urgency.className}`}
                          >
                            {urgency.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Schedule Patch Preview */}
          <div
            data-testid="weekly-coach-patch-preview"
            className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setPatchExpanded((prev) => !prev)}
                className="qh-focus-ring flex min-w-0 items-center gap-2 rounded-lg text-left"
              >
                <CalendarCheck
                  size={17}
                  weight="duotone"
                  className="shrink-0 text-[var(--qh-accent)]"
                />
                <span className="text-sm font-bold text-[var(--qh-ink)]">
                  下周计划补丁预览（{activeReport.schedulePatch.weekStartDate} 至{' '}
                  {activeReport.schedulePatch.weekEndDate}）
                </span>
                {patchExpanded ? (
                  <CaretUp
                    size={14}
                    className="shrink-0 text-[var(--qh-ink-muted)]"
                  />
                ) : (
                  <CaretDown
                    size={14}
                    className="shrink-0 text-[var(--qh-ink-muted)]"
                  />
                )}
              </button>

              <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 font-semibold text-[var(--qh-accent-ink)]">
                  新增 {activeReport.schedulePatch.tasks.length} 项 · 共{' '}
                  {safeMetricInt(activeReport.schedulePatch.totalAddedMinutes)} 分钟
                </span>
                {activeReport.schedulePatch.rescheduledOverdueIds.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2.5 py-0.5 font-semibold text-[var(--qh-warn)]">
                    <WarningCircle size={12} weight="duotone" />
                    <span>
                      顺延重排{' '}
                      {activeReport.schedulePatch.rescheduledOverdueIds.length}{' '}
                      项逾期任务
                    </span>
                  </span>
                )}
              </div>
            </div>

            <p className="mt-1.5 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
              {sanitizeCoachText(activeReport.schedulePatch.summary)}
            </p>

            {patchExpanded && (
              <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {activeReport.schedulePatch.tasks.map((task) => {
                  const cat =
                    CATEGORY_META[task.category] ?? CATEGORY_META.practice;
                  return (
                    <div
                      key={task.id}
                      className="flex flex-col justify-between rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[var(--qh-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--qh-ink)] tabular-nums">
                            {formatShortMonthDay(task.date)}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${cat.badgeClass}`}
                          >
                            {cat.label}
                          </span>
                          <span className="rounded bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10.5px] text-[var(--qh-ink-secondary)]">
                            {sanitizeCoachText(task.courseName)}
                          </span>
                        </div>
                        <span className="shrink-0 text-xs font-bold text-[var(--qh-ink)] tabular-nums">
                          {safeMetricInt(task.estimatedMinutes)} 分钟
                        </span>
                      </div>

                      <p className="mt-2 text-xs font-semibold text-[var(--qh-ink)]">
                        {sanitizeCoachText(task.title)}
                      </p>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                        {sanitizeCoachText(task.reason)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Action Bar */}
            <div className="mt-4 flex flex-col gap-2.5 border-t border-[var(--qh-border)] pt-3.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11.5px] leading-relaxed text-[var(--qh-ink-muted)] tabular-nums">
                {activeUndo
                  ? `已记录最近一次补丁快照（新增 ${activeUndo.addedTaskIds.length} 项 / 重排 ${activeUndo.previousTaskStates.length} 项），可随时无损撤回。`
                  : '应用后将直接写入下周计划清单，并保留完整快照支持一键撤回。'}
              </p>

              <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                {activeUndo && (
                  <button
                    type="button"
                    data-testid="weekly-coach-undo-btn"
                    onClick={handleUndoPatch}
                    className="qh-focus-ring inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-danger)] hover:text-[var(--qh-danger)]"
                  >
                    <ArrowCounterClockwise size={15} weight="duotone" />
                    <span>撤回上次补丁</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="weekly-coach-apply-btn"
                  disabled={isCurrentPatchApplied}
                  onClick={handleApplyPatch}
                  className="qh-focus-ring inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <CheckCircle size={15} weight="duotone" />
                  <span>
                    {isCurrentPatchApplied
                      ? '已应用到下周计划'
                      : '一键应用到下周计划'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
