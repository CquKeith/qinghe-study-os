import React from 'react';
import {
  Cards,
  Clock,
  ShieldCheck,
  ShieldWarning,
  TreeStructure,
} from '@phosphor-icons/react';
import type {
  AnalyticsPalette,
  HeatmapSummaryData,
  KpiMetricsData,
} from './types';

export interface KpiOverviewStripProps {
  isDark: boolean;
  palette: AnalyticsPalette;
  heatmapData: HeatmapSummaryData;
  kpiMetrics: KpiMetricsData;
  vocabReviewedToday: number;
  disciplineScore: number;
  breakageCount: number;
  distractionCount: number;
}

export const KpiOverviewStrip: React.FC<KpiOverviewStripProps> = ({
  isDark,
  palette,
  heatmapData,
  kpiMetrics,
  vocabReviewedToday,
  disciplineScore,
  breakageCount,
  distractionCount,
}) => {
  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {/* KPI 1: 累计专注时长 */}
      <div className="flex flex-col justify-between rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 shadow-[var(--qh-shadow-card)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--qh-ink-secondary)]">
            累计专注时长
          </span>
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-[10px]"
            style={{
              backgroundColor: isDark
                ? 'rgba(46, 168, 123, 0.16)'
                : '#E7F4EE',
              color: palette.accent,
            }}
          >
            <Clock size={17} weight="duotone" />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-mono-num text-[26px] font-bold leading-none text-[var(--qh-ink)] tabular-nums">
            {heatmapData.totalFocusHours.toFixed(1)}
          </span>
          <span className="text-xs font-medium text-[var(--qh-ink-muted)]">
            小时
          </span>
          <span
            className="ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
            style={{
              backgroundColor: isDark
                ? 'rgba(46, 168, 123, 0.16)'
                : '#E7F4EE',
              color: palette.accent,
            }}
          >
            近 7 天 {(kpiMetrics.recent7dFocusMinutes / 60).toFixed(1)}h
          </span>
        </div>
        <div className="mt-3 space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))]">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, Math.round((heatmapData.activeDays / 60) * 100))}%`,
                backgroundColor: palette.accent,
              }}
            />
          </div>
          <p className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-muted)] tabular-nums">
            <span>60 天活跃 {heatmapData.activeDays} 天</span>
            <span>
              {heatmapData.activeDays > 0
                ? `活跃日均 ${heatmapData.avgActiveMinutes} 分钟`
                : '待开启首个专注'}
            </span>
          </p>
        </div>
      </div>

      {/* KPI 2: 知识树掌握进度 */}
      <div className="flex flex-col justify-between rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 shadow-[var(--qh-shadow-card)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--qh-ink-secondary)]">
            知识树掌握进度
          </span>
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-[10px]"
            style={{
              backgroundColor: isDark
                ? 'rgba(46, 168, 123, 0.16)'
                : '#E7F4EE',
              color: palette.accent,
            }}
          >
            <TreeStructure size={17} weight="duotone" />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-mono-num text-[26px] font-bold leading-none text-[var(--qh-ink)] tabular-nums">
            {kpiMetrics.masteredNodes}
          </span>
          <span className="font-mono-num text-sm font-semibold text-[var(--qh-ink-muted)] tabular-nums">
            / {kpiMetrics.totalNodes}
          </span>
          <span className="text-xs text-[var(--qh-ink-muted)]">节点达标</span>
          <span
            className="ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
            style={{
              backgroundColor: isDark
                ? 'rgba(46, 168, 123, 0.16)'
                : '#E7F4EE',
              color: palette.accent,
            }}
          >
            均掌握 {kpiMetrics.avgMastery}%
          </span>
        </div>
        <div className="mt-3 space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))]">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${kpiMetrics.masteredNodesPct}%`,
                backgroundColor: palette.accent,
              }}
            />
          </div>
          <p className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-muted)] tabular-nums">
            <span>达标标准 ≥ 75%</span>
            <span>达标率 {kpiMetrics.masteredNodesPct}%</span>
          </p>
        </div>
      </div>

      {/* KPI 3: 闪卡背诵成果 */}
      <div className="flex flex-col justify-between rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 shadow-[var(--qh-shadow-card)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--qh-ink-secondary)]">
            闪卡背诵成果
          </span>
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-[10px]"
            style={{
              backgroundColor: isDark
                ? 'rgba(46, 168, 123, 0.16)'
                : '#E7F4EE',
              color: palette.accent,
            }}
          >
            <Cards size={17} weight="duotone" />
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-mono-num text-[26px] font-bold leading-none text-[var(--qh-ink)] tabular-nums">
            {kpiMetrics.reviewedFlashcards}
          </span>
          <span className="font-mono-num text-sm font-semibold text-[var(--qh-ink-muted)] tabular-nums">
            / {kpiMetrics.totalFlashcards}
          </span>
          <span className="text-xs text-[var(--qh-ink-muted)]">已激活</span>
          <span
            className="ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
            style={{
              backgroundColor: isDark
                ? 'rgba(46, 168, 123, 0.16)'
                : '#E7F4EE',
              color: palette.accent,
            }}
          >
            稳定 {kpiMetrics.masteredFlashcards} 张
          </span>
        </div>
        <div className="mt-3 space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))]">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${kpiMetrics.vocabTodayPct}%`,
                backgroundColor: palette.accent,
              }}
            />
          </div>
          <p className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-muted)] tabular-nums">
            <span>
              今日背词 {vocabReviewedToday} / {kpiMetrics.vocabGoal}
            </span>
            <span>待复习 {kpiMetrics.totalDueFlashcards} 张</span>
          </p>
        </div>
      </div>

      {/* KPI 4: 自律指数与破戒统计 */}
      <div className="flex flex-col justify-between rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 shadow-[var(--qh-shadow-card)]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--qh-ink-secondary)]">
            自律指数与破戒统计
          </span>
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-[10px]"
            style={{
              backgroundColor:
                breakageCount === 0
                  ? isDark
                    ? 'rgba(46, 168, 123, 0.16)'
                    : '#E7F4EE'
                  : isDark
                    ? 'rgba(235, 100, 100, 0.16)'
                    : '#FCECEC',
              color: breakageCount === 0 ? palette.accent : palette.danger,
            }}
          >
            {breakageCount === 0 ? (
              <ShieldCheck size={17} weight="duotone" />
            ) : (
              <ShieldWarning size={17} weight="duotone" />
            )}
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-mono-num text-[26px] font-bold leading-none text-[var(--qh-ink)] tabular-nums">
            {disciplineScore}
          </span>
          <span className="font-mono-num text-sm font-semibold text-[var(--qh-ink-muted)] tabular-nums">
            / 100
          </span>
          <span
            className="ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
            style={{
              backgroundColor:
                breakageCount === 0
                  ? isDark
                    ? 'rgba(46, 168, 123, 0.16)'
                    : '#E7F4EE'
                  : isDark
                    ? 'rgba(235, 100, 100, 0.16)'
                    : '#FCECEC',
              color: breakageCount === 0 ? palette.accent : palette.danger,
            }}
          >
            {breakageCount === 0 ? '零破戒' : `破戒 ${breakageCount} 次`}
          </span>
        </div>
        <div className="mt-3 space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))]">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.max(0, Math.min(100, disciplineScore))}%`,
                backgroundColor:
                  disciplineScore >= 85
                    ? palette.accent
                    : disciplineScore >= 70
                      ? palette.warn
                      : palette.danger,
              }}
            />
          </div>
          <p className="flex items-center justify-between text-[11.5px] text-[var(--qh-ink-muted)] tabular-nums">
            <span>应急破戒 {breakageCount} 次</span>
            <span>拦截分心 {distractionCount} 次</span>
          </p>
        </div>
      </div>
    </section>
  );
};
