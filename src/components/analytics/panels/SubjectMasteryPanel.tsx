import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bug,
  ChartBar,
  ChartPolar,
  CheckCircle,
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
import type {
  ActiveRoute,
  Course,
  KnowledgeNode,
  MistakeErrorTag,
  MistakeItem,
} from '../../../types';
import type {
  AnalyticsPalette,
  MasteryChartKind,
  MistakeTagDatum,
  SubjectMasteryDatum,
  SubjectTabMode,
} from './types';

export interface SubjectMasteryPanelProps {
  palette: AnalyticsPalette;
  courses: Course[];
  nodes: KnowledgeNode[];
  questionsCount: number;
  mistakes: MistakeItem[];
  examReportsCount: number;
  onNavigate: (route: ActiveRoute) => void;
}

export const SubjectMasteryPanel: React.FC<SubjectMasteryPanelProps> = ({
  palette,
  courses,
  nodes,
  questionsCount,
  mistakes,
  examReportsCount,
  onNavigate,
}) => {
  const [subjectTab, setSubjectTab] = useState<SubjectTabMode>('mastery');
  const [masteryChartKind, setMasteryChartKind] = useState<MasteryChartKind>('bar');

  const subjectMasteryData = useMemo<SubjectMasteryDatum[]>(() => {
    return courses.map((course) => {
      const courseNodes = nodes.filter((n) => n.courseId === course.id);
      const nodeCount = courseNodes.length;
      const masteredCount = courseNodes.filter((n) => n.mastery >= 75).length;
      const avgMastery =
        nodeCount > 0
          ? Math.round(
              courseNodes.reduce((sum, n) => sum + n.mastery, 0) / nodeCount
            )
          : 0;
      const unresolvedMistakes = mistakes.filter(
        (m) => m.courseId === course.id && !m.resolved
      ).length;

      return {
        courseId: course.id,
        shortName: course.shortName || course.name,
        fullName: course.name,
        avgMastery,
        targetMastery: course.targetMastery || 80,
        nodeCount,
        masteredCount,
        unresolvedMistakes,
      };
    });
  }, [courses, nodes, mistakes]);

  const mistakeTagData = useMemo<MistakeTagDatum[]>(() => {
    const map = new Map<
      MistakeErrorTag,
      { count: number; unresolvedCount: number; resolvedCount: number }
    >();

    for (const m of mistakes) {
      const prev = map.get(m.errorTag) ?? {
        count: 0,
        unresolvedCount: 0,
        resolvedCount: 0,
      };
      prev.count += 1;
      if (m.resolved) {
        prev.resolvedCount += 1;
      } else {
        prev.unresolvedCount += 1;
      }
      map.set(m.errorTag, prev);
    }

    const total = Math.max(1, mistakes.length);
    return Array.from(map.entries())
      .map(([tag, info]) => ({
        tag,
        count: info.count,
        unresolvedCount: info.unresolvedCount,
        resolvedCount: info.resolvedCount,
        sharePct: Math.round((info.count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count || b.unresolvedCount - a.unresolvedCount);
  }, [mistakes]);

  return (
    <div className="flex flex-col rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)] lg:col-span-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--qh-ink)]">
            {subjectTab === 'mastery' ? (
              <ChartBar
                size={18}
                weight="duotone"
                className="text-[var(--qh-accent)]"
              />
            ) : (
              <Bug
                size={18}
                weight="duotone"
                className="text-[var(--qh-accent)]"
              />
            )}
            <span>四大学科掌握度与错因画像</span>
          </h2>
          <p className="mt-0.5 text-xs text-[var(--qh-ink-secondary)] tabular-nums">
            {subjectTab === 'mastery'
              ? `覆盖 ${courses.length} 门考研核心科目 · 共 ${nodes.length} 个知识节点`
              : `累计归档 ${mistakes.length} 道典型错题 · 精准定位高频失分原因`}
          </p>
        </div>

        {/* Toggle Tabs */}
        <div className="inline-flex items-center rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] p-0.5">
          <button
            type="button"
            onClick={() => setSubjectTab('mastery')}
            className={`whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold transition ${
              subjectTab === 'mastery'
                ? 'bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-sm'
                : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
            }`}
          >
            各科掌握度对比
          </button>
          <button
            type="button"
            onClick={() => setSubjectTab('mistakes')}
            className={`whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[11.5px] font-semibold transition ${
              subjectTab === 'mistakes'
                ? 'bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-sm'
                : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
            }`}
          >
            考研错因分布
          </button>
        </div>
      </div>

      {subjectTab === 'mastery' ? (
        <>
          {subjectMasteryData.every((d) => d.avgMastery === 0) ? (
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/55 px-4 py-8 text-center min-h-[220px]">
              <ChartBar
                size={28}
                weight="duotone"
                className="text-[var(--qh-ink-muted)]"
              />
              <p className="mt-2.5 text-xs font-semibold text-[var(--qh-ink)]">
                四科知识点均处于零起点待激活状态
              </p>
              <p className="mt-1 max-w-sm text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                已完整预置 {courses.length} 门课程、{nodes.length}{' '}
                个考研知识节点与 {questionsCount}{' '}
                道全量题库；完成首次随堂测或复习后将绘制各科掌握度对比图。
              </p>
              <button
                type="button"
                onClick={() => onNavigate('curriculum')}
                className="qh-focus-ring mt-3.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
              >
                <BookOpen size={13} weight="duotone" />
                <span>前往课程与资料库开启首学</span>
              </button>
            </div>
          ) : (
            <>
              {/* Inner Bar / Radar sub-toggle */}
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-[11.5px] text-[var(--qh-ink-muted)]">
                  绿色表示达标（≥ 75%），琥珀色表示建议重点加固
                </span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setMasteryChartKind('bar')}
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[7px] border px-2 py-0.5 text-[11px] font-medium transition ${
                      masteryChartKind === 'bar'
                        ? 'border-[var(--qh-accent)] text-[var(--qh-accent)]'
                        : 'border-[var(--qh-border)] text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)]'
                    }`}
                  >
                    <ChartBar size={12} />
                    <span>柱状图</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMasteryChartKind('radar')}
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[7px] border px-2 py-0.5 text-[11px] font-medium transition ${
                      masteryChartKind === 'radar'
                        ? 'border-[var(--qh-accent)] text-[var(--qh-accent)]'
                        : 'border-[var(--qh-border)] text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)]'
                    }`}
                  >
                    <ChartPolar size={12} />
                    <span>雷达图</span>
                  </button>
                </div>
              </div>

              <div className="mt-2 h-[220px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  {masteryChartKind === 'bar' ? (
                    <BarChart
                      data={subjectMasteryData}
                      margin={{ top: 12, right: 64, left: -10, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={palette.gridStroke}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="shortName"
                        tick={{ fill: palette.tickPrimary, fontSize: 12 }}
                        axisLine={{ stroke: palette.axisLine }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        ticks={[0, 25, 50, 75, 100]}
                        tick={{ fill: palette.tickMuted, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload || payload.length === 0) {
                            return null;
                          }
                          const d = payload[0].payload as SubjectMasteryDatum;
                          return (
                            <div
                              className="rounded-[10px] border px-3 py-2.5 text-xs shadow-lg"
                              style={{
                                backgroundColor: palette.tooltipBg,
                                borderColor: palette.tooltipBorder,
                                color: palette.tooltipText,
                              }}
                            >
                              <div className="font-semibold">{d.fullName}</div>
                              <div className="mt-1.5 space-y-1 text-[11.5px] tabular-nums">
                                <div className="flex justify-between gap-4">
                                  <span style={{ color: palette.tooltipMuted }}>
                                    平均掌握度
                                  </span>
                                  <span
                                    className="font-mono-num font-bold"
                                    style={{
                                      color:
                                        d.avgMastery >= 75
                                          ? palette.accent
                                          : palette.warn,
                                    }}
                                  >
                                    {d.avgMastery}%
                                  </span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span style={{ color: palette.tooltipMuted }}>
                                    达标节点数
                                  </span>
                                  <span className="font-mono-num font-semibold">
                                    {d.masteredCount} / {d.nodeCount}
                                  </span>
                                </div>
                                <div className="flex justify-between gap-4">
                                  <span style={{ color: palette.tooltipMuted }}>
                                    待攻克错题
                                  </span>
                                  <span className="font-mono-num font-semibold">
                                    {d.unresolvedMistakes} 道
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <ReferenceLine
                        y={75}
                        stroke={palette.accent}
                        strokeDasharray="4 4"
                        strokeOpacity={0.85}
                        label={{
                          value: '掌握线 75%',
                          position: 'right',
                          fill: palette.accent,
                          fontSize: 11,
                        }}
                      />
                      <Bar
                        dataKey="avgMastery"
                        radius={[7, 7, 0, 0]}
                        maxBarSize={42}
                      >
                        {subjectMasteryData.map((entry) => (
                          <Cell
                            key={entry.courseId}
                            fill={
                              entry.avgMastery >= 75
                                ? palette.accent
                                : palette.warn
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  ) : (
                    <RadarChart
                      data={subjectMasteryData}
                      cx="50%"
                      cy="52%"
                      outerRadius="72%"
                    >
                      <PolarGrid stroke={palette.gridStroke} />
                      <PolarAngleAxis
                        dataKey="shortName"
                        tick={{ fill: palette.tickPrimary, fontSize: 12 }}
                      />
                      <PolarRadiusAxis
                        angle={90}
                        domain={[0, 100]}
                        tick={{ fill: palette.tickMuted, fontSize: 10 }}
                        axisLine={false}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload || payload.length === 0) {
                            return null;
                          }
                          const d = payload[0].payload as SubjectMasteryDatum;
                          return (
                            <div
                              className="rounded-[10px] border px-3 py-2 text-xs shadow-lg tabular-nums"
                              style={{
                                backgroundColor: palette.tooltipBg,
                                borderColor: palette.tooltipBorder,
                                color: palette.tooltipText,
                              }}
                            >
                              <div className="font-semibold">{d.fullName}</div>
                              <div className="mt-1 text-[11.5px]">
                                平均掌握度：
                                <span
                                  className="font-mono-num font-bold"
                                  style={{ color: palette.accent }}
                                >
                                  {d.avgMastery}%
                                </span>{' '}
                                （{d.masteredCount}/{d.nodeCount} 节点达标）
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Radar
                        name="平均掌握度"
                        dataKey="avgMastery"
                        stroke={palette.accent}
                        strokeWidth={2}
                        fill={palette.radarFill}
                      />
                    </RadarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </>
          )}

          {/* 4-Subject compact node count strip */}
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--qh-border)] pt-3 sm:grid-cols-4">
            {subjectMasteryData.map((item) => (
              <div
                key={item.courseId}
                className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-1.5"
              >
                <div className="truncate text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                  {item.shortName}
                </div>
                <div className="mt-0.5 flex items-baseline justify-between tabular-nums">
                  <span
                    className="font-mono-num text-sm font-bold"
                    style={{
                      color:
                        item.avgMastery >= 75
                          ? palette.accent
                          : item.avgMastery > 0
                            ? palette.warn
                            : palette.tickMuted,
                    }}
                  >
                    {item.avgMastery}%
                  </span>
                  <span className="text-[10.5px] text-[var(--qh-ink-muted)]">
                    {item.masteredCount}/{item.nodeCount} 节
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : mistakeTagData.length === 0 ? (
        <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]/55 px-4 py-10 text-center">
          <CheckCircle
            size={28}
            weight="duotone"
            className="text-[var(--qh-accent)]"
          />
          <p className="mt-2.5 text-xs font-semibold text-[var(--qh-ink)]">
            {examReportsCount === 0
              ? '暂无错题归档记录'
              : '目前没有未解决的错因记录，继续保持高精度做题节奏'}
          </p>
          <p className="mt-1 max-w-sm text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
            完成随堂测验或拍录纸质错题后，系统将自动按概念不清、计算失误、长难句误读等标签统计高频失分点。
          </p>
        </div>
      ) : (
        <>
          <div className="mt-3 h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={mistakeTagData}
                layout="vertical"
                margin={{ top: 6, right: 32, left: 10, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={palette.gridStroke}
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: palette.tickMuted, fontSize: 11 }}
                  axisLine={{ stroke: palette.axisLine }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="tag"
                  width={78}
                  tick={{ fill: palette.tickPrimary, fontSize: 11.5 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) {
                      return null;
                    }
                    const d = payload[0].payload as MistakeTagDatum;
                    return (
                      <div
                        className="rounded-[10px] border px-3 py-2 text-xs shadow-lg tabular-nums"
                        style={{
                          backgroundColor: palette.tooltipBg,
                          borderColor: palette.tooltipBorder,
                          color: palette.tooltipText,
                        }}
                      >
                        <div className="font-semibold">{d.tag}</div>
                        <div className="mt-1 space-y-0.5 text-[11.5px]">
                          <div>
                            错题总量：
                            <span className="font-mono-num font-bold">
                              {d.count} 题
                            </span>{' '}
                            （占比 {d.sharePct}%）
                          </div>
                          <div style={{ color: palette.warn }}>
                            待攻克：{d.unresolvedCount} 题
                          </div>
                          <div style={{ color: palette.accent }}>
                            已攻克：{d.resolvedCount} 题
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={22}>
                  {mistakeTagData.map((entry, idx) => (
                    <Cell
                      key={entry.tag}
                      fill={
                        palette.mistakeColors[
                          idx % palette.mistakeColors.length
                        ]
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {mistakeTagData.slice(0, 3).map((item) => (
                <span
                  key={item.tag}
                  className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)] tabular-nums"
                >
                  {item.tag} {item.count}题 ({item.sharePct}%)
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('exam')}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--qh-accent)] transition hover:border-[var(--qh-accent)]"
            >
              <span>去错题本重练</span>
              <ArrowRight size={12} />
            </button>
          </div>
        </>
      )}
    </div>
  );
};
