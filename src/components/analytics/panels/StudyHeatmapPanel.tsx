import React, { useState } from 'react';
import { Fire } from '@phosphor-icons/react';
import { HEATMAP_LEVEL_META, WEEKDAY_SHORT } from './analyticsHelpers';
import type { AnalyticsPalette, HeatmapSummaryData } from './types';

export interface StudyHeatmapPanelProps {
  isDark: boolean;
  palette: AnalyticsPalette;
  heatmapData: HeatmapSummaryData;
}

export const StudyHeatmapPanel: React.FC<StudyHeatmapPanelProps> = ({
  isDark,
  palette,
  heatmapData,
}) => {
  const [pinnedDateKey, setPinnedDateKey] = useState<string | null>(null);
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);

  const activeHeatmapKey =
    hoveredDateKey ?? pinnedDateKey ?? heatmapData.defaultDateKey;
  const activeHeatmapDay =
    heatmapData.byKey.get(activeHeatmapKey) ??
    heatmapData.days[heatmapData.days.length - 1] ??
    null;

  return (
    <section className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
            <Fire size={18} weight="duotone" className="text-[var(--qh-accent)]" />
            <span>近 60 天考研专注热力图</span>
          </h2>
          <p className="mt-0.5 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
            {heatmapData.activeDays === 0 ? (
              <span>
                尚未点亮打卡格 · 完成今天第 1 个专注或背词任务即可开启连续打卡
              </span>
            ) : (
              <>
                60 天累计完成 {heatmapData.totalTasksDone} 项任务 ·{' '}
                {heatmapData.totalQuizzesDone} 次测验 ·{' '}
                {heatmapData.totalVocabDone} 张闪卡
                {heatmapData.peakDay
                  ? ` · 单日峰值 ${heatmapData.peakDay.entry.focusMinutes} 分钟（${heatmapData.peakDay.dateKey}）`
                  : ''}
              </>
            )}
          </p>
        </div>

        {/* 5-Level Botanical Emerald Legend */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--qh-ink-muted)]">
          <span>专注强度：少</span>
          <div className="flex items-center gap-1.5">
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                title={`${HEATMAP_LEVEL_META[lvl].label}（${HEATMAP_LEVEL_META[lvl].rangeLabel}）`}
                className="inline-block h-3.5 w-3.5 rounded-[4px] border"
                style={{
                  backgroundColor: palette.heatmap[lvl].bg,
                  borderColor: palette.heatmap[lvl].border,
                }}
              />
            ))}
          </div>
          <span>多 (240m+)</span>
        </div>
      </div>

      {/* Calendar Grid Container */}
      <div className="mt-4 overflow-x-auto pb-1">
        <div className="inline-flex min-w-full flex-col gap-1.5">
          {/* Month headers row */}
          <div className="flex items-center gap-2">
            <div className="w-8 shrink-0" />
            <div
              className="grid flex-1 gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${heatmapData.weeks.length}, minmax(30px, 1fr))`,
              }}
            >
              {heatmapData.weeks.map((week) => (
                <div
                  key={`m-${week.weekIndex}`}
                  className="h-4 whitespace-nowrap text-[11px] font-medium text-[var(--qh-ink-muted)] tabular-nums"
                >
                  {week.monthLabel ?? ''}
                </div>
              ))}
            </div>
          </div>

          {/* Weekday axis + 7-row CSS Grid */}
          <div className="flex items-stretch gap-2">
            <div className="grid w-8 shrink-0 grid-rows-7 gap-1.5 text-right text-[10.5px] leading-none text-[var(--qh-ink-muted)]">
              {WEEKDAY_SHORT.map((label, idx) => (
                <div key={label} className="flex items-center justify-end pr-1">
                  {idx === 1 || idx === 3 || idx === 5 ? label : ''}
                </div>
              ))}
            </div>

            <div
              className="grid flex-1 gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${heatmapData.weeks.length}, minmax(30px, 1fr))`,
              }}
              onMouseLeave={() => setHoveredDateKey(null)}
            >
              {heatmapData.weeks.map((week) => (
                <div
                  key={`w-${week.weekIndex}`}
                  className="grid grid-rows-7 gap-1.5"
                >
                  {week.cells.map((cell, rowIdx) => {
                    if (!cell) {
                      return (
                        <div
                          key={`empty-${week.weekIndex}-${rowIdx}`}
                          className="h-5 w-full rounded-[5px] opacity-0"
                          aria-hidden="true"
                        />
                      );
                    }
                    const tone = palette.heatmap[cell.level];
                    const isSelected = activeHeatmapDay?.dateKey === cell.dateKey;
                    const isPinned = pinnedDateKey === cell.dateKey;
                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        onMouseEnter={() => setHoveredDateKey(cell.dateKey)}
                        onFocus={() => setHoveredDateKey(cell.dateKey)}
                        onClick={() =>
                          setPinnedDateKey((prev) =>
                            prev === cell.dateKey ? null : cell.dateKey
                          )
                        }
                        aria-label={`${cell.dateKey} 专注 ${cell.entry.focusMinutes} 分钟，完成 ${cell.entry.tasksDone} 项任务`}
                        className="relative flex h-5 w-full items-center justify-center rounded-[5px] border transition-transform duration-100 hover:scale-[1.08]"
                        style={{
                          backgroundColor: tone.bg,
                          borderColor: isSelected
                            ? palette.accent
                            : tone.border,
                          boxShadow: isSelected
                            ? `0 0 0 2px ${isDark ? '#14201B' : '#FFFFFF'}, 0 0 0 3.5px ${palette.accent}`
                            : isPinned
                              ? `0 0 0 1.5px ${palette.accent}`
                              : undefined,
                        }}
                      >
                        {cell.entry.breakages > 0 && (
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: palette.danger }}
                            title={`当日破戒 ${cell.entry.breakages} 次`}
                          />
                        )}
                        {cell.isToday && cell.entry.breakages === 0 && (
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{
                              backgroundColor:
                                cell.level >= 3 ? '#FFFFFF' : palette.accent,
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Selected-Day Detail Bar */}
      {activeHeatmapDay && (
        <div className="mt-4 flex flex-col gap-3 rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-num text-xs font-bold text-[var(--qh-ink)] tabular-nums">
              {activeHeatmapDay.dateKey}
            </span>
            <span className="text-xs text-[var(--qh-ink-secondary)]">
              {WEEKDAY_SHORT[activeHeatmapDay.weekday]}
            </span>
            {activeHeatmapDay.isToday && (
              <span
                className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(46, 168, 123, 0.2)'
                    : '#E7F4EE',
                  color: palette.accent,
                }}
              >
                今天
              </span>
            )}
            <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
              {activeHeatmapDay.isToday && activeHeatmapDay.level === 0
                ? '今日待打卡'
                : HEATMAP_LEVEL_META[activeHeatmapDay.level].label}{' '}
              · {HEATMAP_LEVEL_META[activeHeatmapDay.level].rangeLabel}
            </span>
            <span className="text-[11px] text-[var(--qh-ink-muted)]">
              {pinnedDateKey === activeHeatmapDay.dateKey
                ? '（已锁定日期，再次点击取消）'
                : '（悬停预览 / 点击锁定任意日期）'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5">
              <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                专注时长
              </div>
              <div className="font-mono-num text-xs font-bold text-[var(--qh-ink)] tabular-nums">
                {activeHeatmapDay.entry.focusMinutes} 分钟
              </div>
            </div>
            <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5">
              <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                完成任务
              </div>
              <div className="font-mono-num text-xs font-bold text-[var(--qh-ink)] tabular-nums">
                {activeHeatmapDay.entry.tasksDone} 项
              </div>
            </div>
            <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5">
              <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                随堂/周测
              </div>
              <div className="font-mono-num text-xs font-bold text-[var(--qh-ink)] tabular-nums">
                {activeHeatmapDay.entry.quizzesDone} 次
              </div>
            </div>
            <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5">
              <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                背词闪卡
              </div>
              <div className="font-mono-num text-xs font-bold text-[var(--qh-ink)] tabular-nums">
                {activeHeatmapDay.entry.vocabDone} 张
              </div>
            </div>
            <div className="col-span-2 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 sm:col-span-1">
              <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                破戒记录
              </div>
              <div
                className="font-mono-num text-xs font-bold tabular-nums"
                style={{
                  color:
                    activeHeatmapDay.entry.breakages > 0
                      ? palette.danger
                      : palette.accent,
                }}
              >
                {activeHeatmapDay.entry.breakages > 0
                  ? `${activeHeatmapDay.entry.breakages} 次`
                  : '0 次'}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
