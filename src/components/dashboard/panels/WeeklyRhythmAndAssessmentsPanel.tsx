import React, { useMemo } from 'react';
import {
  CaretRight,
  ChartBar,
  Exam,
  Play,
} from '@phosphor-icons/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  Course,
  DailyStat,
  KnowledgeNode,
  SupervisionConfig,
  ThemeMode,
} from '../../../types';
import {
  getDaysUntilMonthlyExam,
  getDaysUntilWeeklyExam,
  WEEKDAY_CN,
} from './dashboardHelpers';
import type {
  CourseMasterySummary,
  DashboardNavigateFn,
  WeeklyChartPoint,
} from './types';

export interface WeeklyRhythmAndAssessmentsPanelProps {
  dailyStats: DailyStat[];
  courses: Course[];
  nodes: KnowledgeNode[];
  supervision: SupervisionConfig;
  unresolvedMistakesCount: number;
  dueNodesCount: number;
  now: Date;
  theme: ThemeMode;
  onPrimaryFocusCta: () => void;
  onNavigate: DashboardNavigateFn;
}

export const WeeklyRhythmAndAssessmentsPanel: React.FC<
  WeeklyRhythmAndAssessmentsPanelProps
> = ({
  dailyStats,
  courses,
  nodes,
  supervision,
  unresolvedMistakesCount,
  dueNodesCount,
  now,
  theme,
  onPrimaryFocusCta,
  onNavigate,
}) => {
  const weeklyChartData: WeeklyChartPoint[] = useMemo(() => {
    return dailyStats.slice(-7).map((d) => {
      const parts = d.date.split('-');
      const label =
        parts.length === 3 ? `${Number(parts[1])}/${Number(parts[2])}` : d.date;
      return {
        label,
        focusMinutes: d.focusMinutes,
        distractionMinutes: d.distractionMinutes,
        targetMinutes: d.targetMinutes,
      };
    });
  }, [dailyStats]);

  const weeklyFocusTotal = useMemo(
    () => weeklyChartData.reduce((sum, d) => sum + d.focusMinutes, 0),
    [weeklyChartData]
  );

  const hasWeeklyActivity = useMemo(
    () =>
      weeklyChartData.some(
        (d) => d.focusMinutes > 0 || d.distractionMinutes > 0
      ),
    [weeklyChartData]
  );

  const courseMasterySummaries: CourseMasterySummary[] = useMemo(() => {
    return courses.slice(0, 4).map((c) => {
      const cNodes = nodes.filter((n) => n.courseId === c.id);
      const avg =
        cNodes.length > 0
          ? Math.round(cNodes.reduce((s, n) => s + n.mastery, 0) / cNodes.length)
          : 0;
      return { id: c.id, shortName: c.shortName, avg };
    });
  }, [courses, nodes]);

  const overallAvgMastery = useMemo(() => {
    if (nodes.length === 0) return 0;
    return Math.round(
      nodes.reduce((sum, n) => sum + n.mastery, 0) / nodes.length
    );
  }, [nodes]);

  const daysToWeeklyExam = getDaysUntilWeeklyExam(
    supervision.weeklyExamDay,
    now
  );
  const daysToMonthlyExam = getDaysUntilMonthlyExam(
    supervision.monthlyExamDay,
    now
  );

  return (
    <>
      {/* 2. Weekly Learning Rhythm & Mastery Mini Chart */}
      <section className="qh-card p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ChartBar
              size={18}
              weight="duotone"
              className="text-[#1B7F5C]"
            />
            <h2 className="text-[15px] font-semibold text-[#14241E]">
              本周学习节奏与掌握度
            </h2>
          </div>
          <span className="font-mono-num text-[12px] font-semibold text-[#15694B]">
            {weeklyFocusTotal} 分钟
          </span>
        </div>

        <div className="flex items-center justify-between text-[11.5px] text-[#52665E]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#1B7F5C]" />
              <span>专注时长</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-[#C4D3CB]" />
              <span>摸鱼时长</span>
            </span>
          </div>
          <span>
            总掌握度{' '}
            <strong className="font-mono-num text-[#14241E]">
              {overallAvgMastery}%
            </strong>
          </span>
        </div>

        {weeklyChartData.length === 0 || !hasWeeklyActivity ? (
          <div className="min-h-[164px] w-full rounded-[12px] border border-dashed border-[#DCE5DF] bg-[#F7F9F7] px-4 py-5 flex flex-col items-center justify-center text-center">
            <ChartBar
              size={24}
              weight="duotone"
              className="text-[#7C8F87]"
            />
            <div className="mt-2 text-[13px] font-semibold text-[#14241E]">
              本周尚无专注记录
            </div>
            <p className="mt-1 text-[11.5px] text-[#52665E] leading-relaxed">
              开启今天第 1 个专注任务后，将自动绘制近 7 日专注与分心对比柱图。
            </p>
            <button
              type="button"
              onClick={onPrimaryFocusCta}
              className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#E7F4EE] hover:bg-[#D9EFE4] border border-[#B9DEC9] text-[#15694B] text-[11.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              <Play size={12} weight="fill" />
              <span>开启首个专注</span>
            </button>
          </div>
        ) : (
          <div className="h-[164px] w-full">
            <ResponsiveContainer width="100%" height={164}>
              <BarChart
                data={weeklyChartData}
                margin={{ top: 6, right: 4, left: -24, bottom: 0 }}
                barGap={3}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={theme === 'dark' ? '#22362D' : '#E7EFEA'}
                />
                <XAxis
                  dataKey="label"
                  tick={{
                    fill: theme === 'dark' ? '#8EA89C' : '#7C8F87',
                    fontSize: 11,
                  }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{
                    fill: theme === 'dark' ? '#8EA89C' : '#7C8F87',
                    fontSize: 11,
                  }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{
                    fill:
                      theme === 'dark'
                        ? 'rgba(46,168,123,0.12)'
                        : '#EFF4F0',
                    opacity: 0.7,
                  }}
                  contentStyle={{
                    backgroundColor:
                      theme === 'dark' ? '#14201B' : '#FFFFFF',
                    border:
                      theme === 'dark'
                        ? '1px solid #273C33'
                        : '1px solid #DCE5DF',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: theme === 'dark' ? '#EBF3EF' : '#14241E',
                    boxShadow:
                      theme === 'dark'
                        ? '0 8px 24px rgba(0,0,0,0.45)'
                        : '0 4px 14px rgba(20,36,30,0.08)',
                  }}
                />
                <Bar
                  dataKey="focusMinutes"
                  name="专注(分)"
                  fill={theme === 'dark' ? '#2EA87B' : '#1B7F5C'}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={18}
                />
                <Bar
                  dataKey="distractionMinutes"
                  name="摸鱼(分)"
                  fill={theme === 'dark' ? '#3B564A' : '#C4D3CB'}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={12}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Per-course Mastery Micro Bars */}
        <div className="pt-2 border-t border-[#EFF4F0] space-y-2">
          {courseMasterySummaries.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between gap-3 text-[12px]"
            >
              <span className="text-[#52665E] truncate">{c.shortName}</span>
              <div className="flex items-center gap-2 shrink-0">
                <div className="w-24 h-1.5 rounded-full bg-[#EFF4F0] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1B7F5C]"
                    style={{ width: `${c.avg}%` }}
                  />
                </div>
                <span className="font-mono-num text-[11.5px] font-semibold text-[#14241E] w-8 text-right">
                  {c.avg}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Upcoming Assessments Reminder Card */}
      <section className="qh-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Exam size={18} weight="duotone" className="text-[#1B7F5C]" />
            <h2 className="text-[15px] font-semibold text-[#14241E]">
              近期测评提醒
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('exam')}
            className="text-[12px] font-medium text-[#15694B] hover:underline whitespace-nowrap"
          >
            测评中心
          </button>
        </div>

        <div className="space-y-2">
          {/* Weekly Test */}
          <button
            type="button"
            onClick={() => onNavigate('exam', { examTab: 'weekly' })}
            className="w-full text-left p-3 rounded-[10px] bg-[#F7F9F7] hover:bg-[#E7F4EE]/70 border border-[#DCE5DF] hover:border-[#B9DEC9] transition group qh-focus-ring"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#14241E]">
                周测（{WEEKDAY_CN[supervision.weeklyExamDay]}例行）
              </span>
              <span className="inline-flex items-center gap-1 font-mono-num text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap">
                <span>
                  {daysToWeeklyExam === 0
                    ? '今日可考'
                    : `剩 ${daysToWeeklyExam} 天`}
                </span>
                <CaretRight size={13} />
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-[#52665E]">
              60% 本周新学 + 30% 历史错题 + 10% 遗忘临界点
            </p>
          </button>

          {/* Monthly Mock Exam */}
          <button
            type="button"
            onClick={() => onNavigate('exam', { examTab: 'monthly' })}
            className="w-full text-left p-3 rounded-[10px] bg-[#F7F9F7] hover:bg-[#E7F4EE]/70 border border-[#DCE5DF] hover:border-[#B9DEC9] transition group qh-focus-ring"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#14241E]">
                月考综合模拟（每月 {supervision.monthlyExamDay} 日）
              </span>
              <span className="inline-flex items-center gap-1 font-mono-num text-[11.5px] font-semibold text-[#15694B] whitespace-nowrap">
                <span>
                  {daysToMonthlyExam === 0
                    ? '今日模拟'
                    : `剩 ${daysToMonthlyExam} 天`}
                </span>
                <CaretRight size={13} />
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-[#52665E]">
              数二 + 英一 + 南大生物学摸底 · 考后自动重排下月权重
            </p>
          </button>

          {/* Mistake Notebook & FSRS Due Nodes */}
          <button
            type="button"
            onClick={() => onNavigate('exam', { examTab: 'mistakes' })}
            className={`w-full text-left p-3 rounded-[10px] border transition qh-focus-ring ${
              unresolvedMistakesCount > 0
                ? 'bg-[#FEF6E7]/65 hover:bg-[#FEF6E7] border-[#F2D6A2]'
                : 'bg-[#F7F9F7] hover:bg-[#E7F4EE]/70 border-[#DCE5DF] hover:border-[#B9DEC9]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[13px] font-semibold ${
                  unresolvedMistakesCount > 0
                    ? 'text-[#9A5507]'
                    : 'text-[#14241E]'
                }`}
              >
                考研错题本与到期复盘
              </span>
              <span
                className={`inline-flex items-center gap-1 font-mono-num text-[11.5px] font-semibold whitespace-nowrap ${
                  unresolvedMistakesCount > 0
                    ? 'text-[#9A5507]'
                    : 'text-[#15694B]'
                }`}
              >
                <span>{unresolvedMistakesCount} 道待攻克</span>
                <CaretRight size={13} />
              </span>
            </div>
            <p
              className={`mt-1 text-[11.5px] ${
                unresolvedMistakesCount > 0
                  ? 'text-[#8C5514]'
                  : 'text-[#52665E]'
              }`}
            >
              {dueNodesCount > 0
                ? `另有 ${dueNodesCount} 个 FSRS 记忆节点到达最佳复习窗口`
                : unresolvedMistakesCount === 0
                  ? '暂无错题记录 · 随堂测答错或拍录纸质错题后将自动归档复盘'
                  : '当前无到期 FSRS 节点，优先清零上述错题'}
            </p>
          </button>
        </div>
      </section>
    </>
  );
};
