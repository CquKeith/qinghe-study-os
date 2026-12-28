import React, { Suspense, useMemo, useState } from 'react';
import {
  CalendarBlank,
  Database,
  FileText,
  Fire,
  GraduationCap,
  ImageSquare,
  NotePencil,
  Printer,
} from '@phosphor-icons/react';
import { useStudyStore } from '../../store/useStudyStore';
import type { ActiveRoute } from '../../types';
import { ViewFallback } from '../common/ViewFallback';
import { MilestoneCalendarCard } from './MilestoneCalendarCard';
import {
  buildHeatmapSummary,
  buildKpiMetrics,
  getAnalyticsPalette,
  STAGE_LABEL_MAP,
} from './panels/analyticsHelpers';
import { DisciplineTimelinePanel } from './panels/DisciplineTimelinePanel';
import { ExamGrowthCurvePanel } from './panels/ExamGrowthCurvePanel';
import { FsrsHealthPanel } from './panels/FsrsHealthPanel';
import { KpiOverviewStrip } from './panels/KpiOverviewStrip';
import { MistakeDnaAnalyticsPanel } from './panels/MistakeDnaAnalyticsPanel';
import { StudyHeatmapPanel } from './panels/StudyHeatmapPanel';
import { SubjectMasteryPanel } from './panels/SubjectMasteryPanel';

const LazyWeeklyReportModal = React.lazy(() =>
  import('./WeeklyReportModal').then((m) => ({ default: m.WeeklyReportModal }))
);

const LazyWeeklyCoachCard = React.lazy(() =>
  import('./WeeklyCoachCard').then((m) => ({ default: m.WeeklyCoachCard }))
);

export interface AnalyticsViewProps {
  onNavigate?: (route: ActiveRoute) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ onNavigate }) => {
  const {
    state,
    profileMode,
    theme,
    todayKey,
    daysUntilExam,
    dueFlashcardsByDeck,
    setActiveRoute,
    setExamSubTab,
    startMistakeSurgeryQuiz,
    exportMistakePaper,
    exportMarkdownNotes,
    exportStateJson,
    saveWeeklyCoachReport,
    applyWeeklyCoachPatch,
    undoWeeklyCoachPatch,
    pushToast,
  } = useStudyStore();

  const isDark = theme === 'dark';

  const navigate = (route: ActiveRoute) => {
    if (onNavigate) {
      onNavigate(route);
    } else {
      setActiveRoute(route);
    }
  };

  const [weeklyReport, setWeeklyReport] = useState<'personal' | 'brother' | null>(null);

  // Theme-reactive visual tokens for SVG charts & 5-level Botanical Emerald heatmap
  const palette = useMemo(() => getAnalyticsPalette(isDark), [isDark]);

  // 1. 60-Day Heatmap Calendar Matrix & Summary Metrics
  const heatmapData = useMemo(
    () => buildHeatmapSummary(state.heatmapHistory, todayKey),
    [state.heatmapHistory, todayKey]
  );

  // 2. KPI Metrics: Nodes, Flashcards, Discipline
  const totalDueFlashcards = useMemo(
    () =>
      Object.values(dueFlashcardsByDeck).reduce(
        (sum, list) => sum + list.length,
        0
      ),
    [dueFlashcardsByDeck]
  );

  const kpiMetrics = useMemo(
    () =>
      buildKpiMetrics({
        nodes: state.nodes,
        flashcards: state.flashcards,
        dailyVocabGoal: state.dailyVocabGoal,
        vocabReviewedToday: state.vocabReviewedToday,
        dailyStats: state.dailyStats,
        heatmapData,
        totalDueFlashcards,
      }),
    [
      state.nodes,
      state.flashcards,
      state.dailyVocabGoal,
      state.vocabReviewedToday,
      state.dailyStats,
      heatmapData,
      totalDueFlashcards,
    ]
  );

  // Export Handlers
  const handleExportMistakePaper = () => {
    exportMistakePaper(true);
  };

  const handleExportMarkdown = () => {
    exportMarkdownNotes();
  };

  const handleExportJsonBackup = () => {
    const rawJson = exportStateJson();
    const blob = new Blob([rawJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const fileName = `qinghe-study-backup-${dateStamp}.json`;
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    pushToast({
      kind: 'success',
      title: '学习档案 JSON 备份已导出',
      detail: `已保存 ${fileName}（可在任意设备导入恢复全部学习进度）`,
    });
  };

  const { studentProfile } = state;

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-5">
      {/* =================================================================== */}
      {/* 1. Header & One-Click Study Archive Exports                         */}
      {/* =================================================================== */}
      <section className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(46, 168, 123, 0.16)'
                    : '#E7F4EE',
                  borderColor: isDark ? 'rgba(46, 168, 123, 0.35)' : '#B9DEC9',
                  color: palette.accent,
                }}
              >
                <GraduationCap size={13} weight="duotone" />
                <span>{STAGE_LABEL_MAP[studentProfile.studyStage]}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)] tabular-nums">
                <CalendarBlank size={12} weight="duotone" />
                <span>距离初试 {daysUntilExam} 天</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-2.5 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)] tabular-nums">
                <Fire size={12} weight="duotone" className="text-[var(--qh-accent)]" />
                <span>连续打卡 {studentProfile.streakDays} 天</span>
              </span>
              {profileMode === 'demo' && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-warn)]">
                  <span>演示体验档案</span>
                </span>
              )}
            </div>

            <h1 className="text-xl font-bold tracking-tight text-[var(--qh-ink)] sm:text-[22px]">
              学情档案与 {studentProfile.examCohort} 复盘
            </h1>
            <p className="mt-1 text-xs text-[var(--qh-ink-secondary)] sm:text-[13px] tabular-nums">
              目标：{studentProfile.targetUniversity}
              {studentProfile.targetMajor} · {studentProfile.examTargetDate} 初试
            </p>
          </div>

          {/* Responsive zero-overflow export action strip */}
          <div className="flex flex-wrap items-center gap-2 lg:max-w-[55%] lg:justify-end">
            <button
              type="button"
              onClick={() => setWeeklyReport('brother')}
              className="qh-focus-ring inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent)]"
            >
              <NotePencil size={15} weight="duotone" />
              给哥哥的周报
            </button>
            <button
              type="button"
              data-testid="analytics-weekly-report-btn"
              onClick={() => setWeeklyReport('personal')}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--qh-accent-hover)]"
            >
              <ImageSquare size={15} weight="duotone" />
              <span>生成本周战报长图</span>
            </button>
            <button
              type="button"
              onClick={handleExportMistakePaper}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-accent-ink)] transition hover:border-[var(--qh-accent)]"
            >
              <Printer size={15} weight="duotone" />
              <span>导出 A4 错题复习卷</span>
            </button>
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--qh-ink)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent)]"
            >
              <FileText size={15} weight="duotone" />
              <span>导出 Markdown 笔记</span>
            </button>
            <button
              type="button"
              onClick={handleExportJsonBackup}
              className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle,var(--qh-subtle,#EFF4F0))] px-3.5 py-2 text-xs font-semibold text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent)] hover:text-[var(--qh-ink)]"
            >
              <Database size={15} weight="duotone" />
              <span>备份学习数据 JSON</span>
            </button>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2. 4-Card KPI Overview Strip                                        */}
      {/* =================================================================== */}
      <KpiOverviewStrip
        isDark={isDark}
        palette={palette}
        heatmapData={heatmapData}
        kpiMetrics={kpiMetrics}
        vocabReviewedToday={state.vocabReviewedToday}
        disciplineScore={studentProfile.disciplineScore}
        breakageCount={state.breakageLogs.length}
        distractionCount={state.distractionLogs.length}
      />

      {/* =================================================================== */}
      {/* 2a. AI Weekly Review Coach + Actionable Next-Week Schedule Patch    */}
      {/* =================================================================== */}
      <Suspense
        fallback={
          <ViewFallback variant="panel" label="正在加载 AI 每周复盘教练..." />
        }
      >
        <LazyWeeklyCoachCard
          report={state.lastWeeklyCoachReport}
          undoSnapshot={state.lastWeeklyCoachUndo}
          onSaveReport={saveWeeklyCoachReport}
          onApplyPatch={applyWeeklyCoachPatch}
          onUndoPatch={undoWeeklyCoachPatch}
        />
      </Suspense>

      {/* =================================================================== */}
      {/* 2b. 357-Day · 51-Week Preparation Milestone Calendar (v3.4.0)       */}
      {/* =================================================================== */}
      <MilestoneCalendarCard onNavigate={navigate} />

      {/* =================================================================== */}
      {/* 3. GitHub-Style 60-Day Study Heatmap Card                           */}
      {/* =================================================================== */}
      <StudyHeatmapPanel
        isDark={isDark}
        palette={palette}
        heatmapData={heatmapData}
      />

      {/* =================================================================== */}
      {/* 4. Dual Analytical Charts (Recharts)                                */}
      {/* =================================================================== */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <ExamGrowthCurvePanel
          isDark={isDark}
          palette={palette}
          examReports={state.examReports}
          passThresholdConfig={state.supervision.passThreshold}
          onNavigate={navigate}
        />
        <SubjectMasteryPanel
          palette={palette}
          courses={state.courses}
          nodes={state.nodes}
          questionsCount={state.questions.length}
          mistakes={state.mistakes}
          examReportsCount={state.examReports.length}
          onNavigate={navigate}
        />
      </section>

      {/* =================================================================== */}
      {/* 4b. Mistake DNA 5-Dimension Cognitive Attribution Card (v2.8.0)     */}
      {/* =================================================================== */}
      <MistakeDnaAnalyticsPanel
        isDark={isDark}
        palette={palette}
        mistakes={state.mistakes}
        questions={state.questions}
        courses={state.courses}
        nodes={state.nodes}
        onStartMistakeSurgeryQuiz={startMistakeSurgeryQuiz}
        onOpenMistakeBook={() => {
          setExamSubTab('mistakes');
          navigate('exam');
        }}
        onNavigate={navigate}
      />

      {/* =================================================================== */}
      {/* 5. Bottom Split: FSRS Memory Health + Discipline & Breakage Timeline */}
      {/* =================================================================== */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <FsrsHealthPanel
          isDark={isDark}
          palette={palette}
          nodes={state.nodes}
          flashcards={state.flashcards}
          courses={state.courses}
          totalDueFlashcards={kpiMetrics.totalDueFlashcards}
          onNavigate={navigate}
        />
        <DisciplineTimelinePanel
          isDark={isDark}
          palette={palette}
          breakageLogs={state.breakageLogs}
          distractionLogs={state.distractionLogs}
          disciplineScore={studentProfile.disciplineScore}
          onNavigate={navigate}
        />
      </section>

      {weeklyReport && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在生成每周备考战报..." />
          }
        >
          <LazyWeeklyReportModal
            open
            audience={weeklyReport}
            onClose={() => setWeeklyReport(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
