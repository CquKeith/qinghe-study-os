import React, { useMemo, useState } from 'react';
import {
  ArrowsClockwise,
  CalendarCheck,
  ClockCountdown,
  Dna,
  Exam,
  FlagCheckered,
  GraduationCap,
  Lightning,
  MathOperations,
  Scales,
  Sparkle,
  Target,
  Translate,
  TrendUp,
} from '@phosphor-icons/react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  computeFourSubjectRadarSummary,
  NJU_BIOLOGY_BENCHMARKS,
} from '../../../services/fsrs';
import { useStudyStore } from '../../../store/useStudyStore';
import type {
  FullMockExamPaper,
  FullMockSubject,
  Question,
} from '../../../types';
import type { MockYearId } from '../../../data/mockYearPapers';
import { MathText } from '../../common/MathText';
import { getExamChartPalette } from './examShared';

export interface FullMockHubPanelProps {
  pasteShortcut: string;
  onStartYearFullMock?: (paper: FullMockExamPaper) => void;
  onStartYearComprehensiveQuiz?: (params: {
    title: string;
    courseId: string;
    questions: Question[];
    sourceTag?: string;
  }) => void;
}

type YearPaperScope = 'all' | FullMockSubject;

interface YearPaperSummaryCardMeta {
  year: MockYearId;
  title: string;
  styleBadge: string;
  difficultyLabel: string;
  recommendedMinutes: number;
  summary: string;
  subjectCountsLabel: string;
}

// Lightweight UI metadata only — actual 36 questions stay strictly inside lazy chunk `arsenal-mock-papers`
const YEAR_PAPER_SUMMARIES: YearPaperSummaryCardMeta[] = [
  {
    year: '2024',
    title: '2024 风格稳扎基础卷',
    styleBadge: '基础稳健 · 规范拿分',
    difficultyLabel: '难度 3.5/5',
    recommendedMinutes: 75,
    summary:
      '聚焦极限展开、对称定积分、实对称对角化、反竞争抑制、PFK-1 调控与认识论材料题等稳健核心基石。',
    subjectCountsLabel: '数二 3 · 英一 3 · 南大生物 3 · 政治 3',
  },
  {
    year: '2025',
    title: '2025 风格压轴综合卷',
    styleBadge: '高区分度 · 反模板压轴',
    difficultyLabel: '难度 4.4/5',
    recommendedMinutes: 90,
    summary:
      '强化导数连续边界、卷积积分方程、偏心圆二重积分、寡霉素-DNP、DSB 修复与 ChIP/EMSA 压轴实验设计。',
    subjectCountsLabel: '数二 3 · 英一 3 · 南大生物 3 · 政治 3',
  },
  {
    year: '2026',
    title: '2026 风格交叉创新卷',
    styleBadge: '前沿交叉 · 建模新趋势',
    difficultyLabel: '难度 4.3/5',
    recommendedMinutes: 90,
    summary:
      '融合生物发酵极值建模、双罗尔定理证明、AI 蛋白结构前沿阅读、K48/K63 泛素链与新质生产力时政分析。',
    subjectCountsLabel: '数二 3 · 英一 3 · 南大生物 3 · 政治 3',
  },
];

const YEAR_SCOPE_OPTIONS: Array<{ id: YearPaperScope; label: string }> = [
  { id: 'all', label: '四科综合 (12题)' },
  { id: 'math2_150', label: '数学二 (3题)' },
  { id: 'english1_100', label: '英语一 (3题)' },
  { id: 'nju_bio_150', label: '南大生物 (3题)' },
  { id: 'politics_100', label: '考研政治 (3题)' },
];

const SCOPE_COURSE_ID: Record<FullMockSubject, string> = {
  math2_150: 'course-math2',
  english1_100: 'course-eng1',
  nju_bio_150: 'course-nju-bio',
  politics_100: 'course-politics',
};

function renderFullMockSubjectIcon(
  subject: FullMockSubject,
  size = 15
): React.ReactNode {
  if (subject === 'politics_100') {
    return <Scales size={size} weight="duotone" />;
  }
  if (subject === 'english1_100') {
    return <Translate size={size} weight="duotone" />;
  }
  if (subject === 'math2_150') {
    return <MathOperations size={size} weight="duotone" />;
  }
  return <Dna size={size} weight="duotone" />;
}

export function FullMockHubPanel({
  pasteShortcut,
  onStartYearFullMock,
  onStartYearComprehensiveQuiz,
}: FullMockHubPanelProps) {
  const {
    state,
    theme,
    startFullMockExam,
    startCustomPaperQuiz,
    pushToast,
  } = useStudyStore();
  const [selectedYearScope, setSelectedYearScope] =
    useState<YearPaperScope>('all');
  const [loadingYearKey, setLoadingYearKey] = useState<string | null>(null);

  const handleLaunchYearPaper = async (
    year: MockYearId,
    launchMode: 'default' | 'full_mock'
  ) => {
    const busyKey = `${year}:${launchMode}`;
    if (loadingYearKey) return;
    setLoadingYearKey(busyKey);
    try {
      const mod = await import('../../../data/mockYearPapers');
      const pack = mod.getMockYearPaperByYear(year);
      if (!pack) {
        pushToast({
          kind: 'warning',
          title: '未找到对应年份仿真套卷',
          detail: '请刷新页面后重试。',
        });
        return;
      }

      if (
        launchMode === 'full_mock' ||
        (selectedYearScope !== 'all' && onStartYearFullMock)
      ) {
        const paper = mod.buildFullMockPaperFromYear(year, selectedYearScope);
        if (onStartYearFullMock) {
          onStartYearFullMock(paper);
          return;
        }
      }

      const targetQuestions =
        selectedYearScope === 'all'
          ? pack.questions
          : pack.questions.filter(
              (q) => q.courseId === SCOPE_COURSE_ID[selectedYearScope]
            );

      const scopeLabel =
        selectedYearScope === 'all'
          ? '四科综合'
          : NJU_BIOLOGY_BENCHMARKS[selectedYearScope].shortTitle;
      const launchParams = {
        title: `${pack.title} · ${scopeLabel}`,
        courseId:
          selectedYearScope === 'all'
            ? 'course-math2'
            : SCOPE_COURSE_ID[selectedYearScope],
        questions: targetQuestions,
        sourceTag: `${pack.title}`,
      };

      if (onStartYearComprehensiveQuiz) {
        onStartYearComprehensiveQuiz(launchParams);
      } else {
        startCustomPaperQuiz(launchParams);
      }
    } catch {
      pushToast({
        kind: 'danger',
        title: '仿真套卷包加载失败',
        detail: '请检查本地资源完整性后重试。',
      });
    } finally {
      setLoadingYearKey(null);
    }
  };
  const {
    chartGridStroke,
    chartInkFill,
    chartMutedFill,
    chartAccent,
    chartWarn,
    chartTooltipStyle,
  } = getExamChartPalette(theme);

  const sortedFullMocks = useMemo(
    () =>
      [...state.fullMockReports].sort(
        (a, b) =>
          new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
      ),
    [state.fullMockReports]
  );

  const radarSummary = useMemo(
    () => computeFourSubjectRadarSummary(state.fullMockReports),
    [state.fullMockReports]
  );

  const day1Slots = radarSummary.subjects.filter((s) => s.dayGroup === 1);
  const day2Slots = radarSummary.subjects.filter((s) => s.dayGroup === 2);

  const radarChartData = radarSummary.subjects.map((slot) => ({
    axis: `${slot.shortTitle}(${slot.maxScore})`,
    shortTitle: slot.shortTitle,
    actualPct: slot.latestPct,
    safePct: slot.safeLinePct,
    latestScore: slot.latestScore,
    bestScore: slot.bestScore,
    safeLine: slot.safeLine,
    passLine: slot.passLine,
    maxScore: slot.maxScore,
    gapToSafeLine: slot.gapToSafeLine,
  }));

  const maxTotal = Math.max(1, radarSummary.maxTotal);
  const actualTotalPct = Math.max(
    0,
    Math.min(100, (radarSummary.compositeTotal / maxTotal) * 100)
  );
  const projectedTotalPct =
    radarSummary.projectedTotal !== null
      ? Math.max(
          0,
          Math.min(100, (radarSummary.projectedTotal / maxTotal) * 100)
        )
      : 0;
  const totalPassPct = (radarSummary.passLine / maxTotal) * 100;
  const totalSafePct = (radarSummary.safeLine / maxTotal) * 100;

  const gaugeFillClass = !radarSummary.hasAnyMock
    ? 'bg-[var(--qh-border-strong)]'
    : radarSummary.compositeStatus === 'safe'
      ? 'bg-[var(--qh-accent)]'
      : radarSummary.compositeStatus === 'above_pass'
        ? 'bg-[var(--qh-warn)]'
        : 'bg-[var(--qh-danger)]';

  const renderScheduleDayCard = (
    dayTitle: string,
    daySubtitle: string,
    dayPointsLabel: string,
    slots: typeof day1Slots
  ) => (
    <div className="qh-card p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--qh-border)] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
            <CalendarCheck size={13} weight="duotone" />
            <span>{dayTitle}</span>
          </span>
          <span className="text-xs font-medium text-[var(--qh-ink-secondary)]">
            {daySubtitle}
          </span>
        </div>
        <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-ink-muted)]">
          {dayPointsLabel}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {slots.map((slot) => {
          const isTopRoi =
            radarSummary.highestRoiSubject?.subject === slot.subject;
          const scorePillClass =
            slot.status === 'safe'
              ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
              : slot.status === 'above_pass'
                ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                : slot.status === 'below_pass'
                  ? 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                  : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)]';

          return (
            <div
              key={slot.subject}
              data-mock-subject-card={slot.subject}
              className={`flex flex-col justify-between rounded-[12px] border p-3.5 space-y-3 transition ${
                isTopRoi
                  ? 'border-[var(--qh-accent)] bg-[var(--qh-surface-elevated)] ring-1 ring-[var(--qh-accent)]/20'
                  : 'border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] hover:border-[var(--qh-accent-border)]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono-num text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                    {slot.dayLabel} · {slot.window}
                  </span>
                  <span className="font-mono-num rounded-[6px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                    {slot.maxScore} 分
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                      {renderFullMockSubjectIcon(slot.subject, 16)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate text-sm font-semibold text-[var(--qh-ink)]">
                          {slot.shortTitle}
                        </h3>
                        {isTopRoi && (
                          <span className="shrink-0 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--qh-accent-ink)]">
                            高 ROI
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`font-mono-num shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${scorePillClass}`}
                  >
                    {slot.latestScore !== null
                      ? `${slot.latestScore} 分`
                      : '待首考'}
                  </span>
                </div>

                <p className="text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                  {slot.sectionsSummary}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[10.5px] font-mono-num">
                  <span className="text-[var(--qh-warn)]">
                    复试 {slot.passLine}+
                  </span>
                  <span className="text-[var(--qh-accent-ink)]">
                    稳录 {slot.safeLine}+
                  </span>
                  <span className="text-[var(--qh-ink-muted)]">
                    {slot.attempts > 0 ? `已考 ${slot.attempts} 场` : '180m 闭卷'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => startFullMockExam(slot.subject)}
                className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--qh-accent)] px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
              >
                <FlagCheckered size={14} weight="fill" />
                <span>{state.fullMockDraft?.paper.subject === slot.subject ? '继续上次作答' : '立即开考 (180m)'}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Block 1: Real 2-Day 4-Subject Kaoyan Mock Timetable */}
      <section data-four-subject-timetable="true" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
              <ClockCountdown size={14} weight="duotone" />
              <span>考研两天四场模拟周</span>
            </span>
            <span className="text-xs text-[var(--qh-ink-secondary)]">
              完全还原初试两天四科 180 分钟实考节奏，支持内置演草纸画板与 {pasteShortcut} 贴图步骤分批改
            </span>
          </div>
          <span className="font-mono-num text-xs font-semibold text-[var(--qh-ink-muted)]">
            总分 500 分制 · 已完成 {radarSummary.completedSubjectCount} / 4 科
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {renderScheduleDayCard(
            'Day 1 · 第一天',
            '公共课联考（政治 + 英语一）',
            '合计 200 分',
            day1Slots
          )}
          {renderScheduleDayCard(
            'Day 2 · 第二天',
            '业务课核心（数学二 + 南大生物学）',
            '合计 300 分',
            day2Slots
          )}
        </div>
      </section>

      {/* Block 2: 500-Point NJU Biology Admission Radar + 340/375 Gauge + 10h ROI */}
      <section data-nju-500-radar-card="true" className="qh-card p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                <GraduationCap size={14} weight="fill" />
                <span>500 分南大生物学录线对照雷达</span>
              </span>
              <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                四科进度 {radarSummary.completedSubjectCount} / 4 · 累计{' '}
                {radarSummary.totalReports} 场实考
              </span>
            </div>
            <h3 className="text-base font-semibold text-[var(--qh-ink)]">
              四科均衡度雷达 · 340 复试线 / 375 稳录线进度与 10 小时 ROI 提分诊断
            </h3>
          </div>

          {/* Single-Subject & Composite Threshold Pills */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-num">
            <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 font-medium text-[var(--qh-ink-secondary)]">
              政治 55/72
            </span>
            <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 font-medium text-[var(--qh-ink-secondary)]">
              英一 55/72
            </span>
            <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 font-medium text-[var(--qh-ink-secondary)]">
              数二 90/115
            </span>
            <span className="rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 font-medium text-[var(--qh-ink-secondary)]">
              生物 90/120
            </span>
            <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 font-semibold text-[var(--qh-accent-ink)]">
              总分 340 / 375
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
          {/* Left 5 Cols: 4-Axis Recharts RadarChart */}
          <div className="flex flex-col justify-between rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 lg:col-span-5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--qh-ink)]">
                四科得分率 vs 南大稳录线雷达（%）
              </span>
              <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                归一化 0–100%
              </span>
            </div>

            <div className="mt-1 w-full min-w-0" style={{ height: 240 }}>
              <ResponsiveContainer width="100%" height={240} minWidth={0}>
                <RadarChart
                  data={radarChartData}
                  cx="50%"
                  cy="52%"
                  outerRadius="70%"
                >
                  <PolarGrid stroke={chartGridStroke} />
                  <PolarAngleAxis
                    dataKey="axis"
                    tick={{ fill: chartInkFill, fontSize: 11.5 }}
                  />
                  <PolarRadiusAxis
                    angle={45}
                    domain={[0, 100]}
                    tickCount={5}
                    tick={{ fill: chartMutedFill, fontSize: 10 }}
                  />
                  <Radar
                    name="南大稳录线基准"
                    dataKey="safePct"
                    stroke={chartWarn}
                    fill={chartWarn}
                    fillOpacity={0.08}
                    strokeWidth={1.75}
                    strokeDasharray="4 4"
                  />
                  <Radar
                    name="实考得分率"
                    dataKey="actualPct"
                    stroke={chartAccent}
                    fill={chartAccent}
                    fillOpacity={radarSummary.hasAnyMock ? 0.28 : 0.04}
                    strokeWidth={2.2}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) {
                        return null;
                      }
                      const row = payload[0]?.payload as
                        | (typeof radarChartData)[number]
                        | undefined;
                      if (!row) return null;
                      return (
                        <div
                          style={chartTooltipStyle}
                          className="space-y-1 px-3 py-2 shadow-md"
                        >
                          <div className="font-semibold text-[var(--qh-ink)]">
                            {row.shortTitle}（满分 {row.maxScore}）
                          </div>
                          <div className="font-mono-num text-[11.5px] text-[var(--qh-accent-ink)]">
                            最近实考：
                            {row.latestScore !== null
                              ? `${row.latestScore} 分（${row.actualPct}%）`
                              : '待首考摸底'}
                          </div>
                          {row.bestScore !== null && (
                            <div className="font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                              历史最高：{row.bestScore} 分
                            </div>
                          )}
                          <div className="font-mono-num text-[11px] text-[var(--qh-warn)]">
                            南大复试线 {row.passLine} · 稳录线 {row.safeLine}（
                            {row.safePct}%）
                          </div>
                          {row.gapToSafeLine !== null && (
                            <div className="font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                              {row.gapToSafeLine === 0
                                ? '已达南大稳录线'
                                : `距稳录线还差 ${row.gapToSafeLine} 分`}
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2 border-t border-[var(--qh-border)] pt-2.5">
              <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-[var(--qh-ink-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--qh-accent)]" />
                  <span>实考得分率</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0 w-3.5 border-t-2 border-dashed border-[var(--qh-warn)]" />
                  <span>南大稳录线基准</span>
                </span>
              </div>
              {!radarSummary.hasAnyMock && (
                <p className="text-center text-[11px] text-[var(--qh-ink-muted)]">
                  正式档零记录起跑 · 完成任一科 3h 模拟后即点亮实测雷达多边形
                </p>
              )}
            </div>
          </div>

          {/* Right 7 Cols: 500-Point Gauge + 4-Subject Gap Cards + 10h ROI Card */}
          <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
            {/* 500-Point Composite Progress Gauge */}
            <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--qh-ink)]">
                    南大生物学初试 500 分总分录线进度
                  </div>
                  <div className="text-[11px] text-[var(--qh-ink-muted)]">
                    {!radarSummary.hasAnyMock
                      ? '尚无实考成绩，完成全部 4 科即呈现真实 500 分总分'
                      : radarSummary.isAllFourCompleted
                        ? `四科全部实测完成 · 历史最佳四科总分 ${radarSummary.bestCompositeTotal} / 500`
                        : `已实测 ${radarSummary.completedSubjectCount}/4 科（${radarSummary.compositeTotal}/${radarSummary.completedMaxTotal} 分）；未考科目按复试底线推演约 ${radarSummary.projectedTotal} / 500 分`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 font-mono-num">
                  <span className="text-2xl font-bold tracking-tight text-[var(--qh-ink)]">
                    {radarSummary.hasAnyMock ? radarSummary.compositeTotal : 0}
                  </span>
                  <span className="text-xs text-[var(--qh-ink-muted)]">
                    / {radarSummary.maxTotal}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      !radarSummary.hasAnyMock
                        ? 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-muted)]'
                        : radarSummary.compositeStatus === 'safe'
                          ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                          : radarSummary.compositeStatus === 'above_pass'
                            ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                            : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                    }`}
                  >
                    {!radarSummary.hasAnyMock
                      ? '待首考摸底'
                      : radarSummary.isAllFourCompleted
                        ? radarSummary.compositeTotal >= radarSummary.safeLine
                          ? `超稳录线 +${(
                              radarSummary.compositeTotal -
                              radarSummary.safeLine
                            ).toFixed(1)}`
                          : radarSummary.compositeTotal >= radarSummary.passLine
                            ? `过复试线 · 距稳录 -${(
                                radarSummary.safeLine -
                                radarSummary.compositeTotal
                              ).toFixed(1)}`
                            : `距复试线 -${(
                                radarSummary.passLine -
                                radarSummary.compositeTotal
                              ).toFixed(1)}`
                        : `推演 ${radarSummary.projectedTotal} / 500`}
                  </span>
                </div>
              </div>

              {/* Dual-Layer 500-Point Gauge (Solid Actual + Subtle Projected Extension when partial) */}
              <div className="relative h-3.5 w-full overflow-visible rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]">
                {radarSummary.hasAnyMock &&
                  !radarSummary.isAllFourCompleted &&
                  projectedTotalPct > actualTotalPct && (
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-[var(--qh-accent)]/25 transition-all duration-500"
                      style={{ width: `${projectedTotalPct}%` }}
                      title={`含未考科目复试底线推演 ${radarSummary.projectedTotal} 分`}
                    />
                  )}
                <div
                  className={`relative h-full rounded-full transition-all duration-500 ${gaugeFillClass}`}
                  style={{
                    width: `${radarSummary.hasAnyMock ? actualTotalPct : 0}%`,
                  }}
                />
                <div
                  className="absolute -top-1 -bottom-1 w-0.5 bg-[var(--qh-warn)]"
                  style={{ left: `${totalPassPct}%` }}
                  title={`南大复试线 ${radarSummary.passLine}`}
                />
                <div
                  className="absolute -top-1 -bottom-1 w-0.5 bg-[var(--qh-accent)]"
                  style={{ left: `${totalSafePct}%` }}
                  title={`南大稳录线 ${radarSummary.safeLine}`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[var(--qh-ink-secondary)]">
                <span>0 分</span>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[var(--qh-warn)]" />
                    <span>复试线 {radarSummary.passLine}</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[var(--qh-accent)]" />
                    <span>稳录线 {radarSummary.safeLine}</span>
                  </span>
                </div>
                <span>500 分</span>
              </div>
            </div>

            {/* Per-Subject Gap-to-Safe-Line 4-Column Strip */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {radarSummary.subjects.map((slot) => (
                <div
                  key={slot.subject}
                  className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--qh-ink-secondary)]">
                    <span className="truncate font-semibold text-[var(--qh-ink)]">
                      {slot.shortTitle}
                    </span>
                    <span className="font-mono-num text-[10px] text-[var(--qh-ink-muted)]">
                      稳 {slot.safeLine}
                    </span>
                  </div>
                  <div className="font-mono-num text-base font-bold text-[var(--qh-ink)]">
                    {slot.latestScore !== null ? slot.latestScore : '--'}
                    <span className="text-[11px] font-normal text-[var(--qh-ink-muted)]">
                      /{slot.maxScore}
                    </span>
                  </div>
                  <div
                    className={`font-mono-num text-[10.5px] font-semibold ${
                      slot.status === 'safe'
                        ? 'text-[var(--qh-accent-ink)]'
                        : slot.status === 'above_pass'
                          ? 'text-[var(--qh-warn)]'
                          : slot.status === 'below_pass'
                            ? 'text-[var(--qh-danger)]'
                            : 'text-[var(--qh-ink-muted)]'
                    }`}
                  >
                    {slot.status === 'untested'
                      ? '待首考'
                      : slot.status === 'safe'
                        ? `已达稳线 +${(
                            (slot.latestScore ?? 0) - slot.safeLine
                          ).toFixed(1)}`
                        : slot.status === 'above_pass'
                          ? `距稳线 -${slot.gapToSafeLine}`
                          : `低复试线 -${slot.gapToPassLine}`}
                  </div>
                </div>
              ))}
            </div>

            {/* 10-Hour Highest ROI Subject Diagnosis Card */}
            {radarSummary.highestRoiSubject ? (
              <div
                data-roi-diagnosis="true"
                className={`rounded-[12px] border p-4 space-y-2.5 ${
                  radarSummary.highestRoiSubject.urgency === 'critical_pass_line'
                    ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)]'
                    : 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold ${
                        radarSummary.highestRoiSubject.urgency ===
                        'critical_pass_line'
                          ? 'text-[var(--qh-warn)]'
                          : 'text-[var(--qh-accent-ink)]'
                      }`}
                    >
                      <Lightning size={15} weight="fill" />
                      <span>
                        10 小时最高 ROI 提分科目：
                        {radarSummary.highestRoiSubject.shortTitle}
                      </span>
                    </span>
                    <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-bold text-[var(--qh-accent-ink)]">
                      预计 10h 提分 +
                      {radarSummary.highestRoiSubject.estimated10hGain} 分
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      startFullMockExam(radarSummary.highestRoiSubject!.subject)
                    }
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] bg-[var(--qh-accent)] px-3 py-1 text-[11.5px] font-semibold text-white transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98]"
                  >
                    <FlagCheckered size={13} weight="fill" />
                    <span>立即开考该科 (180m)</span>
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-[var(--qh-ink)]">
                  {radarSummary.highestRoiSubject.reason}
                </p>
                <p className="text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                  <strong className="text-[var(--qh-ink)]">
                    10h 攻坚动作：
                  </strong>
                  {radarSummary.highestRoiSubject.focusAction}
                </p>
              </div>
            ) : (
              <div
                data-roi-diagnosis="empty"
                className="rounded-[12px] border border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] p-4 space-y-3"
              >
                <div className="flex items-start gap-2.5">
                  <Target
                    size={18}
                    weight="duotone"
                    className="mt-0.5 shrink-0 text-[var(--qh-accent)]"
                  />
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[var(--qh-ink)]">
                      10 小时最高 ROI 提分科目诊断（待首考激活）
                    </div>
                    <p className="text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                      当前尚无全真模考基线，系统严格保持零虚构记录。完成任意 1 场 180 分钟模拟卷后，即自动按 500 分权重与稳线差距计算最具性价比的 10 小时攻坚科目。
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startFullMockExam('politics_100')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)]"
                  >
                    <Scales size={13} weight="duotone" />
                    <span>按考程从 Day 1 政治开考</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startFullMockExam('nju_bio_150')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-[var(--qh-accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
                  >
                    <Dna size={13} weight="duotone" />
                    <span>直攻 150 分南大生物摸底</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Block 3: Recent Full Mock Reports & Top-3 ROI Topics */}
        <div className="space-y-3 border-t border-[var(--qh-border)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--qh-ink)]">
              <TrendUp
                size={16}
                weight="duotone"
                className="text-[var(--qh-accent)]"
              />
              <span>
                近期 3 小时全真模拟档案与 Top-3 高 ROI 提分靶点（共{' '}
                {sortedFullMocks.length} 场）
              </span>
            </h4>
            <span className="text-[11px] text-[var(--qh-ink-muted)]">
              每次交卷自动更新 FSRS 稳定度、错题本与 500 分录线雷达
            </span>
          </div>

          {sortedFullMocks.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-surface-subtle)] p-5 text-center text-xs text-[var(--qh-ink-secondary)]">
              暂无 3 小时全真模拟记录。点击上方 Day 1 / Day 2 任意科目卡片的「立即开考 (180m)」即可进入闭卷考场，交卷后自动生成南大目标线诊断与 Top-3 提分靶点。
            </div>
          ) : (
            <div className="space-y-3.5">
              {sortedFullMocks.slice(0, 8).map((report) => {
                const bench = NJU_BIOLOGY_BENCHMARKS[report.subject];
                const subjectTitle = bench?.shortTitle ?? '考研模拟';
                const dayTag = bench?.dayLabel;
                const pct = Math.max(
                  0,
                  Math.min(
                    100,
                    (report.scaledScore / Math.max(1, report.maxScore)) * 100
                  )
                );
                const passPct = Math.max(
                  0,
                  Math.min(
                    100,
                    (report.passLine / Math.max(1, report.maxScore)) * 100
                  )
                );
                const safePct = Math.max(
                  0,
                  Math.min(
                    100,
                    (report.safeLine / Math.max(1, report.maxScore)) * 100
                  )
                );

                return (
                  <div
                    key={report.id}
                    className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                            {renderFullMockSubjectIcon(report.subject, 12)}
                            <span>{subjectTitle}</span>
                          </span>
                          {dayTag && (
                            <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                              {dayTag}
                            </span>
                          )}
                          <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                            {report.completedAt.slice(0, 10)} · 实考{' '}
                            {report.durationUsedMinutes} 分钟
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-[var(--qh-ink)]">
                          {report.title}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right font-mono-num">
                          <span className="text-xl font-bold text-[var(--qh-ink)]">
                            {report.scaledScore}
                          </span>
                          <span className="text-xs text-[var(--qh-ink-muted)]">
                            {' '}
                            / {report.maxScore}
                          </span>
                        </div>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                            report.scaledScore >= report.safeLine
                              ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                              : report.scaledScore >= report.passLine
                                ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                                : 'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]'
                          }`}
                        >
                          {report.scaledScore >= report.safeLine
                            ? '达稳进线'
                            : report.scaledScore >= report.passLine
                              ? '过复试线'
                              : '未过复试线'}
                        </span>
                      </div>
                    </div>

                    {/* Visual Benchmark Track */}
                    <div className="relative h-2.5 w-full overflow-visible rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]">
                      <div
                        className={`h-full rounded-full ${
                          report.scaledScore >= report.safeLine
                            ? 'bg-[var(--qh-accent)]'
                            : report.scaledScore >= report.passLine
                              ? 'bg-[var(--qh-warn)]'
                              : 'bg-[var(--qh-danger)]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                      <div
                        className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-[var(--qh-warn)]"
                        style={{ left: `${passPct}%` }}
                        title={`复试线 ${report.passLine}`}
                      />
                      <div
                        className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-[var(--qh-accent)]"
                        style={{ left: `${safePct}%` }}
                        title={`稳进线 ${report.safeLine}`}
                      />
                    </div>

                    {/* Section Accuracy Pills */}
                    {report.sectionScores.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {report.sectionScores.map((sec) => (
                          <span
                            key={sec.label}
                            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] text-[var(--qh-ink-secondary)]"
                          >
                            <span>{sec.label}</span>
                            <strong className="font-mono-num text-[var(--qh-ink)]">
                              {sec.earned}/{sec.total}
                            </strong>
                            <span className="font-mono-num text-[var(--qh-ink-muted)]">
                              ({sec.accuracy}%)
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* NJU Gap Diagnosis + Top-3 ROI Topics */}
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                      <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--qh-ink-secondary)] md:col-span-6">
                        <span className="font-semibold text-[var(--qh-ink)]">
                          南大目标线诊断：
                        </span>
                        <MathText text={report.njuGapSummary} />
                      </div>
                      <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2.5 md:col-span-6">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                          <Target size={13} weight="fill" />
                          <span>Top-3 高 ROI 提分靶点</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {report.topRoiTopics.map((topic, tIdx) => (
                            <span
                              key={`${topic}-${tIdx}`}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink)]"
                            >
                              <span className="font-mono-num font-bold text-[var(--qh-accent-ink)]">
                                #{tIdx + 1}
                              </span>
                              <MathText text={topic} />
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Block 4: Lazy-Loaded 2024 / 2025 / 2026 High-Simulation Year Papers */}
      <section
        data-testid="mock-year-papers-section"
        className="qh-card p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--qh-accent-ink)]">
                <Sparkle size={14} weight="fill" />
                <span>历年高仿真套卷精选（2024 / 2025 / 2026 风格）</span>
              </span>
              <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                独立懒加载 · 36 道原创四科精题
              </span>
            </div>
            <h3 className="text-base font-semibold text-[var(--qh-ink)]">
              按年份命题风格一键开考 · 交卷直出单题耗时热力体检
            </h3>
            <p className="text-xs text-[var(--qh-ink-secondary)]">
              每套覆盖数学二、英语一、南大生物学、考研政治四科原创高仿真题，点击开考时按需加载，不增加首屏体积。
            </p>
          </div>

          <div
            role="group"
            aria-label="仿真套卷科目范围切换"
            className="flex flex-wrap items-center gap-1.5"
          >
            {YEAR_SCOPE_OPTIONS.map((opt) => {
              const active = selectedYearScope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedYearScope(opt.id)}
                  className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-[var(--qh-accent)] bg-[var(--qh-accent)] text-white shadow-xs'
                      : 'border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {YEAR_PAPER_SUMMARIES.map((paperMeta) => {
            const isLoadingPrimary =
              loadingYearKey === `${paperMeta.year}:default`;
            const isLoadingFullMock =
              loadingYearKey === `${paperMeta.year}:full_mock`;
            const primaryLabel =
              selectedYearScope === 'all'
                ? '一键开考四科综合 (12题)'
                : `开考${NJU_BIOLOGY_BENCHMARKS[selectedYearScope].shortTitle}专场 (3题)`;

            return (
              <div
                key={paperMeta.year}
                data-year-paper-card={paperMeta.year}
                className="flex flex-col justify-between rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 space-y-3.5 transition hover:border-[var(--qh-accent-border)]"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--qh-accent-ink)]">
                      {paperMeta.year} 风格
                    </span>
                    <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                      {paperMeta.difficultyLabel} · 约{' '}
                      {paperMeta.recommendedMinutes}m
                    </span>
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-[var(--qh-ink)]">
                      {paperMeta.title}
                    </h4>
                    <div className="mt-1 inline-flex rounded-[6px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                      {paperMeta.styleBadge}
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                    {paperMeta.summary}
                  </p>

                  <div className="rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                    {paperMeta.subjectCountsLabel}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    data-testid={`start-year-paper-${paperMeta.year}`}
                    disabled={Boolean(loadingYearKey)}
                    onClick={() =>
                      void handleLaunchYearPaper(paperMeta.year, 'default')
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] bg-[var(--qh-accent)] px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--qh-accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isLoadingPrimary ? (
                      <>
                        <ArrowsClockwise size={13} className="animate-spin" />
                        <span>加载套卷中...</span>
                      </>
                    ) : (
                      <>
                        <Exam size={14} weight="fill" />
                        <span>{primaryLabel}</span>
                      </>
                    )}
                  </button>

                  {onStartYearFullMock && selectedYearScope === 'all' && (
                    <button
                      type="button"
                      data-testid={`start-year-mock-${paperMeta.year}`}
                      disabled={Boolean(loadingYearKey)}
                      onClick={() =>
                        void handleLaunchYearPaper(paperMeta.year, 'full_mock')
                      }
                      title="以全屏闭卷计时模式进入仿真考场"
                      className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-2 text-xs font-medium text-[var(--qh-ink)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isLoadingFullMock ? (
                        <ArrowsClockwise size={13} className="animate-spin" />
                      ) : (
                        <FlagCheckered size={13} weight="duotone" />
                      )}
                      <span>闭卷模考</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
