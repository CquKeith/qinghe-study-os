import React, { useMemo, useState } from 'react';
import {
  CheckCircle,
  ClockCountdown,
  Compass,
  Fire,
  Gauge,
  Lightning,
  Timer,
  WarningOctagon,
} from '@phosphor-icons/react';
import {
  analyzeExamTiming,
  formatTimingDuration,
  type QuestionTimingItem,
  type TimingSpeedRating,
} from '../../services/examTimingAnalytics';
import type { AnswerRecord, Question } from '../../types';

export interface ExamTimingReportCardProps {
  questions: Question[];
  timeSpentById?: Record<string, number> | null;
  answers?: Record<string, AnswerRecord> | null;
  title?: string;
  compact?: boolean;
}

const RATING_LABEL: Record<TimingSpeedRating, string> = {
  fast: '高效提速',
  normal: '节奏稳健',
  slow: '偏慢预警',
  blackhole: '超时黑洞',
};

function getRatingBadgeClass(rating: TimingSpeedRating): string {
  if (rating === 'blackhole') {
    return 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]';
  }
  if (rating === 'slow') {
    return 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]';
  }
  if (rating === 'fast') {
    return 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]';
  }
  return 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]';
}

function getHeatTileClass(
  item: QuestionTimingItem,
  selected: boolean
): string {
  const ring = selected
    ? 'ring-2 ring-[var(--qh-accent)] ring-offset-1 ring-offset-[var(--qh-surface)]'
    : '';
  if (!item.isTracked) {
    return `border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-muted)] ${ring}`;
  }
  if (item.rating === 'blackhole') {
    return `border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)] ${ring}`;
  }
  if (item.rating === 'slow') {
    return `border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] ${ring}`;
  }
  if (item.rating === 'fast') {
    return `border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] ${ring}`;
  }
  return `border-[var(--qh-border-strong)] bg-[var(--qh-surface-elevated)] text-[var(--qh-ink)] ${ring}`;
}

function getHeatBarSegmentColor(rating: TimingSpeedRating, tracked: boolean): string {
  if (!tracked) return 'bg-[var(--qh-border)]';
  if (rating === 'blackhole') return 'bg-[var(--qh-danger)]';
  if (rating === 'slow') return 'bg-[var(--qh-warn)]';
  if (rating === 'fast') return 'bg-[var(--qh-accent)]';
  return 'bg-[var(--qh-accent)]/60';
}

export const ExamTimingReportCard: React.FC<ExamTimingReportCardProps> = ({
  questions,
  timeSpentById,
  answers,
  title = '考场单题耗时热力图体检报告',
  compact = false,
}) => {
  const analysis = useMemo(
    () => analyzeExamTiming(questions, timeSpentById, answers),
    [questions, timeSpentById, answers]
  );

  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(
    null
  );

  const selectedItem = useMemo(() => {
    if (!analysis.items.length) return null;
    if (selectedQuestionId) {
      const found = analysis.items.find(
        (item) => item.questionId === selectedQuestionId
      );
      if (found) return found;
    }
    if (analysis.blackholes.length > 0) {
      return (
        analysis.items.find(
          (item) => item.questionId === analysis.blackholes[0].questionId
        ) ?? analysis.items[0]
      );
    }
    return analysis.items[0];
  }, [analysis.blackholes, analysis.items, selectedQuestionId]);

  if (analysis.totalQuestions === 0) {
    return null;
  }

  return (
    <section
      data-testid="exam-timing-report-card"
      className="qh-card overflow-hidden"
    >
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
            <Gauge size={14} weight="duotone" />
            <span>单题耗时体检</span>
          </span>
          <h3 className="truncate text-sm font-semibold text-[var(--qh-ink)]">
            {title}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
            已采点 {analysis.trackedQuestions}/{analysis.totalQuestions} 题
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getRatingBadgeClass(
              analysis.overallRating
            )}`}
          >
            {analysis.overallRating === 'blackhole' ? (
              <WarningOctagon size={12} weight="fill" />
            ) : (
              <Timer size={12} weight="duotone" />
            )}
            <span>
              {analysis.hasTimingData
                ? RATING_LABEL[analysis.overallRating]
                : '待采集实考耗时'}
            </span>
          </span>
        </div>
      </div>

      <div className={compact ? 'space-y-4 p-4' : 'space-y-5 p-4 sm:p-5'}>
        {/* Top KPI 4-Grid */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-3">
            <div className="text-[11px] text-[var(--qh-ink-muted)]">
              单题有效总耗时
            </div>
            <div className="font-mono-num mt-1 text-base font-bold text-[var(--qh-ink)] sm:text-lg">
              {formatTimingDuration(analysis.totalActualSec)}
            </div>
            <div className="font-mono-num mt-0.5 text-[10.5px] text-[var(--qh-ink-secondary)]">
              参考基准 {formatTimingDuration(analysis.totalBenchmarkSec)}
            </div>
          </div>

          <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-3">
            <div className="text-[11px] text-[var(--qh-ink-muted)]">
              单题平均停留
            </div>
            <div className="font-mono-num mt-1 text-base font-bold text-[var(--qh-ink)] sm:text-lg">
              {formatTimingDuration(analysis.avgSecPerQuestion)}
            </div>
            <div className="font-mono-num mt-0.5 text-[10.5px] text-[var(--qh-ink-secondary)]">
              共 {analysis.totalQuestions} 道题
            </div>
          </div>

          <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-3">
            <div className="text-[11px] text-[var(--qh-ink-muted)]">
              整体配速倍率
            </div>
            <div className="font-mono-num mt-1 text-base font-bold text-[var(--qh-ink)] sm:text-lg">
              {analysis.hasTimingData
                ? `${analysis.overallPaceRatio.toFixed(2)}x`
                : '0.00x'}
            </div>
            <div className="font-mono-num mt-0.5 text-[10.5px] text-[var(--qh-ink-secondary)]">
              理想区间 0.75x–1.25x
            </div>
          </div>

          <div
            className={`rounded-[10px] border p-3 ${
              analysis.blackholeCount > 0
                ? 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)]'
                : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]'
            }`}
          >
            <div
              className={`text-[11px] font-medium ${
                analysis.blackholeCount > 0
                  ? 'text-[var(--qh-danger)]'
                  : 'text-[var(--qh-accent-ink)]'
              }`}
            >
              超时黑洞题
            </div>
            <div
              className={`font-mono-num mt-1 text-base font-bold sm:text-lg ${
                analysis.blackholeCount > 0
                  ? 'text-[var(--qh-danger)]'
                  : 'text-[var(--qh-accent-ink)]'
              }`}
            >
              {analysis.blackholeCount} 题
            </div>
            <div className="font-mono-num mt-0.5 text-[10.5px] text-[var(--qh-ink-secondary)]">
              偏慢 {analysis.slowCount} · 高效 {analysis.fastCount}
            </div>
          </div>
        </div>

        {/* Per-Question Timing Heatmap Strip + Proportional Time Share Bar */}
        <div className="space-y-3 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
              <ClockCountdown
                size={15}
                weight="duotone"
                className="text-[var(--qh-accent)]"
              />
              <span>单题耗时热力条（点击任意题号查看详细配速）</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-[10.5px] text-[var(--qh-ink-secondary)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[var(--qh-accent)]" />
                高效
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[var(--qh-border-strong)]" />
                稳健
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[var(--qh-warn)]" />
                偏慢
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[var(--qh-danger)]" />
                黑洞
              </span>
            </div>
          </div>

          {/* Proportional Stacked Distribution Bar */}
          <div className="flex h-2.5 w-full overflow-hidden rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]">
            {analysis.hasTimingData ? (
              analysis.items.map((item) => {
                const widthPct = Math.max(
                  item.sharePct > 0 ? 1.5 : 0,
                  item.sharePct
                );
                if (widthPct <= 0) return null;
                return (
                  <button
                    key={`bar-${item.questionId}`}
                    type="button"
                    onClick={() => setSelectedQuestionId(item.questionId)}
                    title={`Q${item.index} ${item.subjectLabel}${item.categoryLabel} · ${formatTimingDuration(item.actualSec)} (${item.sharePct}%)`}
                    aria-label={`第 ${item.index} 题耗时占比 ${item.sharePct}%`}
                    className={`h-full border-r border-[var(--qh-surface)] last:border-r-0 transition-opacity hover:opacity-85 ${getHeatBarSegmentColor(
                      item.rating,
                      item.isTracked
                    )}`}
                    style={{ width: `${widthPct}%` }}
                  />
                );
              })
            ) : (
              <div className="h-full w-full bg-[var(--qh-surface-subtle)]" />
            )}
          </div>

          {/* Responsive Heat Tile Grid (zero horizontal overflow at 390px and 1280px) */}
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-12">
            {analysis.items.map((item) => {
              const isSelected = selectedItem?.questionId === item.questionId;
              return (
                <button
                  key={item.questionId}
                  type="button"
                  onClick={() => setSelectedQuestionId(item.questionId)}
                  className={`flex min-w-0 flex-col items-center justify-center rounded-[9px] border px-1.5 py-2 text-center transition hover:opacity-90 ${getHeatTileClass(
                    item,
                    isSelected
                  )}`}
                >
                  <div className="flex items-center gap-1">
                    <span className="font-mono-num text-[11px] font-bold">
                      Q{item.index}
                    </span>
                    {item.isCorrect !== null && (
                      <span
                        title={item.isCorrect ? '作答正确' : '作答有误/未答'}
                        className={`font-mono-num text-[10px] font-extrabold leading-none ${
                          item.isCorrect
                            ? 'text-[var(--qh-accent)]'
                            : 'text-[var(--qh-danger)]'
                        }`}
                      >
                        {item.isCorrect ? '✓' : '×'}
                      </span>
                    )}
                  </div>
                  <span className="font-mono-num mt-0.5 truncate text-[10.5px] font-semibold">
                    {formatTimingDuration(item.actualSec)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Selected Question Inline Inspector */}
          {selectedItem && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2 text-xs">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono-num font-bold text-[var(--qh-ink)]">
                    第 {selectedItem.index} 题
                  </span>
                  <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                    {selectedItem.subjectLabel} · {selectedItem.categoryLabel}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${getRatingBadgeClass(
                      selectedItem.rating
                    )}`}
                  >
                    {selectedItem.isTracked
                      ? RATING_LABEL[selectedItem.rating]
                      : '未采集停留'}
                  </span>
                </div>
                <p className="truncate text-[11px] text-[var(--qh-ink-secondary)]">
                  {selectedItem.promptPreview}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                <span>
                  实耗{' '}
                  <strong className="text-[var(--qh-ink)]">
                    {formatTimingDuration(selectedItem.actualSec)}
                  </strong>
                </span>
                <span>
                  基准{' '}
                  <strong className="text-[var(--qh-ink)]">
                    {formatTimingDuration(selectedItem.benchmarkSec)}
                  </strong>
                </span>
                <span>
                  占比{' '}
                  <strong className="text-[var(--qh-ink)]">
                    {selectedItem.sharePct.toFixed(1)}%
                  </strong>
                </span>
                {selectedItem.score !== null && (
                  <span>
                    得分{' '}
                    <strong
                      className={
                        selectedItem.isCorrect
                          ? 'text-[var(--qh-accent-ink)]'
                          : 'text-[var(--qh-danger)]'
                      }
                    >
                      {selectedItem.score}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Two-Column Breakdown: Category Avg Timing + Top-3 Blackhole Alerts */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Category Timing Comparison */}
          <div
            data-testid="timing-category-stats"
            className="space-y-3 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-3.5 sm:p-4 lg:col-span-6"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--qh-ink)]">
                分题型均时对比（实测 vs 考场基准）
              </span>
              <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                {analysis.categoryStats.length} 类题型
              </span>
            </div>

            <div className="space-y-2.5">
              {analysis.categoryStats.map((cat) => {
                const scaleMax = Math.max(
                  cat.benchmarkSec * 2,
                  cat.avgActualSec,
                  1
                );
                const actualWidthPct = Math.max(
                  0,
                  Math.min(100, (cat.avgActualSec / scaleMax) * 100)
                );
                const benchLeftPct = Math.max(
                  0,
                  Math.min(100, (cat.benchmarkSec / scaleMax) * 100)
                );
                const barTone =
                  cat.rating === 'blackhole'
                    ? 'bg-[var(--qh-danger)]'
                    : cat.rating === 'slow'
                      ? 'bg-[var(--qh-warn)]'
                      : 'bg-[var(--qh-accent)]';

                return (
                  <div
                    key={cat.category}
                    className="space-y-1.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-[var(--qh-ink)]">
                          {cat.label}
                        </span>
                        <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                          {cat.questionCount} 题
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono-num text-[11px]">
                        <span className="font-semibold text-[var(--qh-ink)]">
                          均 {formatTimingDuration(cat.avgActualSec)}
                        </span>
                        <span className="text-[var(--qh-ink-muted)]">
                          / 基准 {formatTimingDuration(cat.benchmarkSec)}
                        </span>
                      </div>
                    </div>

                    <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle)]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barTone}`}
                        style={{ width: `${actualWidthPct}%` }}
                      />
                      <div
                        className="absolute inset-y-0 w-0.5 bg-[var(--qh-ink)]/55"
                        style={{ left: `${benchLeftPct}%` }}
                        title={`基准线 ${formatTimingDuration(cat.benchmarkSec)}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top-3 Blackhole Alert List */}
          <div
            data-testid="timing-blackhole-list"
            className="space-y-3 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-3.5 sm:p-4 lg:col-span-6"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-ink)]">
                <Fire
                  size={15}
                  weight="duotone"
                  className={
                    analysis.blackholes.length > 0
                      ? 'text-[var(--qh-danger)]'
                      : 'text-[var(--qh-accent)]'
                  }
                />
                <span>Top-3「超时黑洞题」警示</span>
              </span>
              <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                单题 ≥ 1.8x 基准触发标红
              </span>
            </div>

            {analysis.blackholes.length > 0 ? (
              <div className="space-y-2.5">
                {analysis.blackholes.map((bh, idx) => (
                  <button
                    key={bh.questionId}
                    type="button"
                    onClick={() => setSelectedQuestionId(bh.questionId)}
                    className="flex w-full items-start gap-2.5 rounded-[10px] border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] p-3 text-left transition hover:opacity-95"
                  >
                    <span className="font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--qh-danger)] text-[10.5px] font-bold text-white">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-semibold leading-relaxed text-[var(--qh-danger)]">
                        {bh.alertText}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                        <span>占本场总用时 {bh.sharePct.toFixed(1)}%</span>
                        <span>
                          基准 {formatTimingDuration(bh.benchmarkSec)}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-3.5 text-xs leading-relaxed text-[var(--qh-accent-ink)]">
                <CheckCircle
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                />
                <div>
                  <div className="font-semibold">
                    {analysis.hasTimingData
                      ? '本场未检测到「超时黑洞题」'
                      : '暂未采集到单题停留秒数'}
                  </div>
                  <p className="mt-0.5 text-[var(--qh-ink-secondary)]">
                    {analysis.hasTimingData
                      ? '各题停留时长均控制在合理安全区间内，未出现长时间陷入死胡同失血的情况。'
                      : '在后续测验中切题或提交时，系统将自动累计每道题真实停留秒数（切出页面自动暂停防虚高）。'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Next-Exam Actionable Pacing Strategies */}
        <div className="rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-3.5 sm:p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
            <Compass size={15} weight="duotone" />
            <span>下场提速分配策略（可直接执行的考场配速方案）</span>
          </div>
          <ul className="space-y-1.5">
            {analysis.strategies.map((tip, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs leading-relaxed text-[var(--qh-ink)]"
              >
                <span className="font-mono-num mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--qh-accent-ink)]">
                  <Lightning size={11} weight="fill" />
                  <span>0{idx + 1}</span>
                </span>
                <span className="min-w-0 flex-1">{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};
