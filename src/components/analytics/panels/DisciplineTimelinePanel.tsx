import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle,
  Lightbulb,
  LockKey,
  ShieldCheck,
  Warning,
  WarningOctagon,
} from '@phosphor-icons/react';
import type { ActiveRoute, BreakageLog, DistractionLog } from '../../../types';
import {
  formatDateTimeShort,
  getDisciplineTipForEvent,
  getSeverityMeta,
} from './analyticsHelpers';
import type { AnalyticsPalette, TimelineEntry, TimelineFilter } from './types';

export interface DisciplineTimelinePanelProps {
  isDark: boolean;
  palette: AnalyticsPalette;
  breakageLogs: BreakageLog[];
  distractionLogs: DistractionLog[];
  disciplineScore: number;
  onNavigate: (route: ActiveRoute) => void;
}

export const DisciplineTimelinePanel: React.FC<DisciplineTimelinePanelProps> = ({
  isDark,
  palette,
  breakageLogs,
  distractionLogs,
  disciplineScore,
  onNavigate,
}) => {
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');

  const timelineData = useMemo(() => {
    const combined: TimelineEntry[] = [
      ...breakageLogs.map((b) => ({
        id: `brk-${b.id}`,
        kind: 'breakage' as const,
        timestamp: b.timestamp,
        tsMs: new Date(b.timestamp).getTime() || 0,
        breakage: b,
      })),
      ...distractionLogs.map((d) => ({
        id: `dst-${d.id}`,
        kind: 'distraction' as const,
        timestamp: d.timestamp,
        tsMs: new Date(d.timestamp).getTime() || 0,
        distraction: d,
      })),
    ].sort((a, b) => b.tsMs - a.tsMs);

    const filtered =
      timelineFilter === 'all'
        ? combined
        : timelineFilter === 'breakages'
          ? combined.filter((item) => item.kind === 'breakage')
          : combined.filter((item) => item.kind === 'distraction');

    const totalPenaltyPoints = breakageLogs.reduce(
      (sum, b) => sum + b.penaltyPoints,
      0
    );

    return {
      allCount: combined.length,
      breakageCount: breakageLogs.length,
      distractionCount: distractionLogs.length,
      totalPenaltyPoints,
      filtered: filtered.slice(0, 12),
    };
  }, [breakageLogs, distractionLogs, timelineFilter]);

  return (
    <div className="flex flex-col rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)] lg:col-span-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
            <LockKey
              size={18}
              weight="duotone"
              className="text-[var(--qh-accent)]"
            />
            <span>自律与破戒复盘时间线</span>
          </h2>
          <p className="mt-0.5 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
            破戒 {timelineData.breakageCount} 次（累计扣{' '}
            {timelineData.totalPenaltyPoints} 分） · 拦截分心{' '}
            {timelineData.distractionCount} 次
          </p>
        </div>

        {/* Timeline Filter Pills */}
        <div className="inline-flex items-center rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] p-0.5">
          {(
            [
              { key: 'all', label: `全部 (${timelineData.allCount})` },
              {
                key: 'breakages',
                label: `破戒 (${timelineData.breakageCount})`,
              },
              {
                key: 'distractions',
                label: `拦截 (${timelineData.distractionCount})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setTimelineFilter(tab.key)}
              className={`whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[11px] font-semibold transition tabular-nums ${
                timelineFilter === tab.key
                  ? 'bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-sm'
                  : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Zero-Breakage Celebration Strip (always clean & constructive when 0 breakages) */}
      {timelineData.breakageCount === 0 && (
        <div
          className="mt-4 rounded-[12px] border p-3.5"
          style={{
            backgroundColor: isDark
              ? 'rgba(46, 168, 123, 0.12)'
              : '#F2FAF6',
            borderColor: isDark ? 'rgba(46, 168, 123, 0.3)' : '#C3E3D3',
          }}
        >
          <div className="flex items-start gap-2.5">
            <ShieldCheck
              size={20}
              weight="duotone"
              className="mt-0.5 shrink-0"
              style={{ color: palette.accent }}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[var(--qh-ink)]">
                  零应急破戒记录 · 自律护盾保持完好
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums"
                  style={{
                    backgroundColor: isDark
                      ? 'rgba(46, 168, 123, 0.22)'
                      : '#E7F4EE',
                    color: palette.accent,
                  }}
                >
                  自律分 {disciplineScore} / 100
                </span>
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                {timelineData.distractionCount === 0
                  ? '当前保持零破戒、零分心记录，自律护盾已就绪。建议继续保持「先完成 45 分钟核心任务，再进行 10 分钟离开屏幕休整」的节律开启今日学习。'
                  : '你尚未触发任何应急逃生破戒操作，所有分心拦截均已通过 Lv.3 随堂考或主动拉回化解。建议继续保持「先完成 45 分钟核心任务，再进行 10 分钟离开屏幕休整」的节律。'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Chronological Timeline List */}
      {timelineData.filtered.length === 0 ? (
        <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--qh-border)] px-5 py-8 text-center">
          <CheckCircle
            size={30}
            weight="duotone"
            style={{ color: palette.accent }}
          />
          <p className="mt-2.5 text-sm font-semibold text-[var(--qh-ink)]">
            {timelineFilter === 'breakages'
              ? '暂无破戒档案，保持零破戒记录'
              : '当前筛选下暂无异常分心记录'}
          </p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
            当遇到高难度数学推导或长难句卡壳时，推荐使用沉浸自习室白噪音与费曼追问稳住心流，避免切屏打断专注周期。
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
            >
              <span>查看督学拦截规则</span>
              <ArrowRight size={12} />
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1 max-h-[380px]">
          {timelineData.filtered.map((item) => {
            const tip = getDisciplineTipForEvent(item);

            if (item.kind === 'breakage' && item.breakage) {
              const b = item.breakage;
              return (
                <div
                  key={item.id}
                  className="relative rounded-[12px] border p-3.5"
                  style={{
                    backgroundColor: isDark
                      ? 'rgba(235, 100, 100, 0.08)'
                      : '#FEF8F8',
                    borderColor: isDark
                      ? 'rgba(235, 100, 100, 0.3)'
                      : '#F3BEBE',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                        style={{
                          backgroundColor: isDark
                            ? 'rgba(235, 100, 100, 0.2)'
                            : '#FCECEC',
                          color: palette.danger,
                        }}
                      >
                        <WarningOctagon size={12} weight="fill" />
                        <span>应急破戒逃生</span>
                      </span>
                      <span
                        className="font-mono-num text-xs font-bold tabular-nums"
                        style={{ color: palette.danger }}
                      >
                        -{b.penaltyPoints} 自律分
                      </span>
                    </div>
                    <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                      {formatDateTimeShort(b.timestamp)}
                    </span>
                  </div>

                  <p className="mt-2 text-xs font-semibold text-[var(--qh-ink)]">
                    破戒说明：{b.reason}
                  </p>

                  {b.confirmationPhrase && (
                    <p className="mt-1 rounded-[7px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[11.5px] text-[var(--qh-ink-secondary)]">
                      手打承诺词：「{b.confirmationPhrase}」
                    </p>
                  )}

                  <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                    <Lightbulb
                      size={14}
                      weight="duotone"
                      className="mt-0.5 shrink-0"
                      style={{ color: palette.warn }}
                    />
                    <span>{tip}</span>
                  </p>
                </div>
              );
            }

            if (item.distraction) {
              const d = item.distraction;
              const sev = getSeverityMeta(d.severity);
              const sevColor =
                sev.tone === 'danger'
                  ? palette.danger
                  : sev.tone === 'warn'
                    ? palette.warn
                    : palette.slate;
              const sevBg =
                sev.tone === 'danger'
                  ? isDark
                    ? 'rgba(235, 100, 100, 0.16)'
                    : '#FCECEC'
                  : sev.tone === 'warn'
                    ? isDark
                      ? 'rgba(226, 161, 59, 0.16)'
                      : '#FEF6E7'
                    : isDark
                      ? 'rgba(111, 137, 125, 0.16)'
                      : '#EFF4F0';

              return (
                <div
                  key={item.id}
                  className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                        style={{ backgroundColor: sevBg, color: sevColor }}
                      >
                        <Warning size={12} weight="fill" />
                        <span>{sev.label}</span>
                      </span>
                      <span className="rounded-[6px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-ink)]">
                        {d.appName}
                      </span>
                      <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                        停留 {d.durationSeconds}s
                      </span>
                    </div>
                    <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)] tabular-nums">
                      {formatDateTimeShort(d.timestamp)}
                    </span>
                  </div>

                  <p
                    className="mt-1.5 truncate text-xs font-medium text-[var(--qh-ink)]"
                    title={d.windowTitle}
                  >
                    窗口标题：{d.windowTitle}
                  </p>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                    <span className="text-[var(--qh-ink-secondary)]">
                      处置结果：{d.actionTaken}
                    </span>
                    <span
                      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                      style={{
                        backgroundColor: d.resolved
                          ? isDark
                            ? 'rgba(46, 168, 123, 0.16)'
                            : '#E7F4EE'
                          : isDark
                            ? 'rgba(226, 161, 59, 0.16)'
                            : '#FEF6E7',
                        color: d.resolved ? palette.accent : palette.warn,
                      }}
                    >
                      <CheckCircle size={11} weight="fill" />
                      <span>{d.resolved ? '已拉回专注' : '待复盘'}</span>
                    </span>
                  </div>

                  <p className="mt-2 flex items-start gap-1.5 border-t border-[var(--qh-border)] pt-2 text-[11px] leading-relaxed text-[var(--qh-ink-muted)]">
                    <Lightbulb
                      size={13}
                      weight="duotone"
                      className="mt-0.5 shrink-0"
                      style={{ color: palette.accent }}
                    />
                    <span>{tip}</span>
                  </p>
                </div>
              );
            }

            return null;
          })}
        </div>
      )}
    </div>
  );
};
