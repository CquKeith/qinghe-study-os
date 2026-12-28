import React, { useMemo } from 'react';
import {
  ArrowRight,
  ChartLineUp,
  Exam,
  TrendUp,
} from '@phosphor-icons/react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ActiveRoute, ExamReport } from '../../../types';
import { formatDateMD, getExamModeLabel } from './analyticsHelpers';
import type { AnalyticsPalette, ScorePoint } from './types';

export interface ExamGrowthCurvePanelProps {
  isDark: boolean;
  palette: AnalyticsPalette;
  examReports: ExamReport[];
  passThresholdConfig: number;
  onNavigate: (route: ActiveRoute) => void;
}

export const ExamGrowthCurvePanel: React.FC<ExamGrowthCurvePanelProps> = ({
  isDark,
  palette,
  examReports,
  passThresholdConfig,
  onNavigate,
}) => {
  const examCurveData = useMemo(() => {
    const sorted = [...examReports].sort((a, b) => {
      const da = new Date(a.date || a.createdAt).getTime();
      const db = new Date(b.date || b.createdAt).getTime();
      if (da !== db) return da - db;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    const points: ScorePoint[] = sorted.map((r, idx) => ({
      id: r.id,
      label: `${formatDateMD(r.date)} · ${r.mode === 'monthly' ? '月考' : r.mode === 'weekly' ? '周测' : `第${idx + 1}次`}`,
      fullTitle: r.title,
      date: r.date,
      modeLabel: getExamModeLabel(r.mode),
      score: r.score,
      passThreshold: r.passThreshold || passThresholdConfig || 80,
      passed: r.passed,
      correctCount: r.correctCount,
      totalQuestions: r.totalQuestions,
    }));

    const firstScore = points[0]?.score ?? null;
    const latestScore = points[points.length - 1]?.score ?? null;
    const delta =
      points.length >= 2 && firstScore !== null && latestScore !== null
        ? latestScore - firstScore
        : null;
    const passCount = points.filter((p) => p.passed).length;
    const passThreshold = passThresholdConfig || 80;

    return {
      points,
      firstScore,
      latestScore,
      delta,
      passCount,
      passThreshold,
    };
  }, [examReports, passThresholdConfig]);

  return (
    <div className="flex flex-col rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)] lg:col-span-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
            <ChartLineUp
              size={18}
              weight="duotone"
              className="text-[var(--qh-accent)]"
            />
            <span>周测 / 月考成绩成长曲线</span>
          </h2>
          <p className="mt-0.5 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
            {examCurveData.points.length === 0
              ? `暂无周测与月考记录 · 达标线 ${examCurveData.passThreshold} 分`
              : `累计 ${examCurveData.points.length} 次正式测评 · 达标 ${examCurveData.passCount} 次（达标线 ${examCurveData.passThreshold} 分）`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {examCurveData.delta !== null && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor:
                  examCurveData.delta >= 0
                    ? isDark
                      ? 'rgba(46, 168, 123, 0.18)'
                      : '#E7F4EE'
                    : isDark
                      ? 'rgba(226, 161, 59, 0.16)'
                      : '#FEF6E7',
                color:
                  examCurveData.delta >= 0 ? palette.accent : palette.warn,
              }}
            >
              <TrendUp size={13} weight="bold" />
              <span>
                {examCurveData.delta >= 0
                  ? `+${examCurveData.delta}`
                  : examCurveData.delta}{' '}
                分
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={() => onNavigate('exam')}
            className="qh-focus-ring inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
          >
            <span>去模考</span>
            <ArrowRight size={12} />
          </button>
        </div>
      </div>

      {examCurveData.points.length === 0 ? (
        <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/55 px-4 py-10 text-center">
          <Exam size={28} weight="duotone" className="text-[var(--qh-ink-muted)]" />
          <p className="mt-2.5 text-xs font-semibold text-[var(--qh-ink)]">
            暂无周测与月考记录 · 完成首次测验后将绘制成长曲线
          </p>
          <p className="mt-1 max-w-sm text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
            支持随堂验真、每周例行周测、月考模拟与 3 小时全真模考，每次成绩会自动沉淀于此。
          </p>
          <button
            type="button"
            onClick={() => onNavigate('exam')}
            className="qh-focus-ring mt-3.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--qh-accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
          >
            <span>前往测评中心开始首测</span>
            <ArrowRight size={12} />
          </button>
        </div>
      ) : (
        <>
          <div className="mt-4 h-[250px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart
                data={examCurveData.points}
                margin={{ top: 14, right: 76, left: -10, bottom: 4 }}
              >
                <defs>
                  <linearGradient
                    id="qhScoreAreaGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="5%"
                      stopColor={palette.accent}
                      stopOpacity={isDark ? 0.34 : 0.22}
                    />
                    <stop
                      offset="95%"
                      stopColor={palette.accent}
                      stopOpacity={0.01}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={palette.gridStroke}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: palette.tickSecondary, fontSize: 11 }}
                  axisLine={{ stroke: palette.axisLine }}
                  tickLine={false}
                />
                <YAxis
                  domain={[40, 100]}
                  ticks={[40, 60, 80, 100]}
                  tick={{ fill: palette.tickMuted, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) {
                      return null;
                    }
                    const point = payload[0].payload as ScorePoint;
                    return (
                      <div
                        className="rounded-[10px] border px-3 py-2.5 text-xs shadow-lg"
                        style={{
                          backgroundColor: palette.tooltipBg,
                          borderColor: palette.tooltipBorder,
                          color: palette.tooltipText,
                        }}
                      >
                        <div className="font-semibold">{point.fullTitle}</div>
                        <div
                          className="mt-1 flex items-center gap-2 text-[11px] tabular-nums"
                          style={{ color: palette.tooltipMuted }}
                        >
                          <span>{point.date}</span>
                          <span>·</span>
                          <span>{point.modeLabel}</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-4 border-t border-[var(--qh-border)] pt-1.5 tabular-nums">
                          <span
                            className="font-mono-num text-sm font-bold"
                            style={{
                              color: point.passed
                                ? palette.accent
                                : palette.warn,
                            }}
                          >
                            {point.score} 分
                          </span>
                          <span
                            className="text-[11px]"
                            style={{ color: palette.tooltipMuted }}
                          >
                            答对 {point.correctCount}/{point.totalQuestions} 题
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <ReferenceLine
                  y={examCurveData.passThreshold}
                  stroke={palette.accent}
                  strokeDasharray="5 4"
                  strokeWidth={1.5}
                  strokeOpacity={0.9}
                  label={{
                    value: `达标线 ${examCurveData.passThreshold}`,
                    position: 'right',
                    fill: palette.accent,
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke={palette.accent}
                  strokeWidth={2.5}
                  fill="url(#qhScoreAreaGradient)"
                  dot={(dotProps) => {
                    const { cx, cy, payload } = dotProps as {
                      cx?: number;
                      cy?: number;
                      payload?: ScorePoint;
                    };
                    if (typeof cx !== 'number' || typeof cy !== 'number') {
                      return <g key="empty-dot" />;
                    }
                    const passed = payload?.passed ?? false;
                    return (
                      <circle
                        key={payload?.id ?? `${cx}-${cy}`}
                        cx={cx}
                        cy={cy}
                        r={5}
                        fill={passed ? palette.accent : palette.warn}
                        stroke={palette.tooltipBg}
                        strokeWidth={2}
                      />
                    );
                  }}
                  activeDot={{
                    r: 6.5,
                    fill: palette.accent,
                    stroke: palette.tooltipBg,
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Chronological score pills strip */}
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--qh-border)] pt-3">
            {examCurveData.points.map((pt, idx) => (
              <div
                key={pt.id}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-1 text-[11.5px] tabular-nums"
              >
                <span className="text-[var(--qh-ink-muted)]">
                  #{idx + 1} {formatDateMD(pt.date)}
                </span>
                <span
                  className="font-mono-num font-bold"
                  style={{
                    color: pt.passed ? palette.accent : palette.warn,
                  }}
                >
                  {pt.score}分
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
