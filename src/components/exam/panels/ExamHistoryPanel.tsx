import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowsClockwise,
  ChartBar,
  CheckCircle,
  Clock,
  Target,
  Warning,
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
import { useStudyStore } from '../../../store/useStudyStore';
import type { ActiveRoute, ExamReport } from '../../../types';
import { MathText } from '../../common/MathText';
import {
  formatDuration,
  getExamChartPalette,
  QUIZ_MODE_LABELS,
} from './examShared';
import { renderExamAttributionPill } from './ExamSharedBlocks';

export interface ExamReportAnalyticsProps {
  report: ExamReport;
  compact?: boolean;
  rebalancedAdjustments?: string[];
  onRebalance: (reportId: string) => void;
  onNavigate?: (route: ActiveRoute) => void;
}

export function ExamReportAnalytics({
  report,
  compact = false,
  rebalancedAdjustments,
  onRebalance,
  onNavigate,
}: ExamReportAnalyticsProps) {
  const { state, theme } = useStudyStore();
  const {
    chartGridStroke,
    chartInkFill,
    chartMutedFill,
    chartAccent,
    chartWarn,
    chartTooltipStyle,
  } = getExamChartPalette(theme);

  const nodeMap = useMemo(
    () => new Map(state.nodes.map((n) => [n.id, n])),
    [state.nodes]
  );

  const chartData = report.courseBreakdown.map((item) => ({
    courseName: item.courseName,
    score: item.score,
    passLine: report.passThreshold,
    detail: `${item.correct}/${item.total}`,
  }));

  const appliedAdjustments =
    rebalancedAdjustments ||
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
          onClick={() => onRebalance(report.id)}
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
}

export interface ExamHistoryPanelProps {
  rebalancedIds: Record<string, string[]>;
  onRebalance: (reportId: string) => void;
  onNavigate?: (route: ActiveRoute) => void;
}

export function ExamHistoryPanel({
  rebalancedIds,
  onRebalance,
  onNavigate,
}: ExamHistoryPanelProps) {
  const { state } = useStudyStore();
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);

  return (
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
                onClick={() => setExpandedReportId(isOpen ? null : report.id)}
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
                  <ExamReportAnalytics
                    report={report}
                    compact={false}
                    rebalancedAdjustments={rebalancedIds[report.id]}
                    onRebalance={onRebalance}
                    onNavigate={onNavigate}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
