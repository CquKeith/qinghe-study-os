import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  CalendarBlank,
  CaretDown,
  CaretUp,
  Crosshair,
  Fire,
  GraduationCap,
  Headphones,
  ImageSquare,
  Leaf,
  MagnifyingGlass,
  Pause,
  PictureInPicture,
  Printer,
  SquaresFour,
  Stop,
} from '@phosphor-icons/react';
import { daysBetween } from '../../services/planner';
import { useStudyStore } from '../../store/useStudyStore';
import type { ActiveRoute, DashboardMode, StudyStage } from '../../types';
import { MilestoneDashboardStrip } from '../analytics/MilestoneCalendarCard';
import { RecoveryDialog } from '../common/RecoveryDialog';
import { ViewFallback } from '../common/ViewFallback';
import { BotanicalGreenhouseCard } from './BotanicalGreenhouseCard';
import { DailyStudy } from './DailyStudy';
import {
  computeNextBestActions,
  getGreetingByHour,
  getSecondsUntilEndOfDay,
  WEEKDAY_CN,
} from './panels/dashboardHelpers';
import { FlashcardsAndHeatmapPanel } from './panels/FlashcardsAndHeatmapPanel';
import { HeroTelemetryCardsPanel } from './panels/HeroTelemetryCardsPanel';
import { IdleAutoPauseBanner } from './panels/IdleAutoPauseBanner';
import { MinimalFocusModePanel } from './panels/MinimalFocusModePanel';
import { StudyContractAndRescuePanel } from './panels/StudyContractAndRescuePanel';
import { SupervisionTakeoverCardPanel } from './panels/SupervisionTakeoverCardPanel';
import { TodayTasksQueuePanel } from './panels/TodayTasksQueuePanel';
import type { CategoryFilter } from './panels/types';
import { WeeklyRhythmAndAssessmentsPanel } from './panels/WeeklyRhythmAndAssessmentsPanel';

const LazyWeeklyReportModal = React.lazy(() =>
  import('../analytics/WeeklyReportModal').then((m) => ({
    default: m.WeeklyReportModal,
  }))
);

export interface DashboardViewProps {
  onNavigate: (
    route: ActiveRoute,
    opts?: {
      examTab?: 'after_class' | 'weekly' | 'monthly' | 'mistakes';
      courseId?: string;
    }
  ) => void;
  floatingHudOpen: boolean;
  onToggleFloatingHud: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  floatingHudOpen,
  onToggleFloatingHud,
}) => {
  const {
    state,
    isElectron,
    platform,
    isSimulatingDistraction,
    isSettingsLocked,
    daysUntilExam,
    todayKey,
    todayTasks,
    todayWorkload,
    overdueTasks,
    unresolvedMistakes,
    dueNodes,
    dueFlashcardsByDeck,
    morningContractDone,
    eveningContractDone,
    memoryRescueItems,
    theme,
    dashboardMode,
    setDashboardMode,
    uiDensityMode,
    setUiDensityMode,
    systemIdleSeconds,
    isIdlePaused,
    resumeFromIdlePause,
    setFocusStudioOpen,
    setCommandPaletteOpen,
    setStudyStage,
    startFocusTask,
    startQuickFocus,
    pauseFocus,
    resumeFocus,
    stopFocus,
    toggleTaskComplete,
    skipTask,
    completeTaskAndStartQuiz: handleCompleteAndQuiz,
    startMemoryRescueDrill,
    simulateDistraction,
    simulateBilibiliStudyAllowed,
    cancelSimulatedDistraction,
    triggerExamLock,
    updateSettings,
    exportPreExamBooklet,
  } = useStudyStore();

  const [now, setNow] = useState<Date>(() => new Date());
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [recovering, setRecovering] = useState(false);
  const [actionCycleIndex, setActionCycleIndex] = useState(0);
  const [weeklyReportOpen, setWeeklyReportOpen] = useState(false);
  const [cleanExpanded, setCleanExpanded] = useState(false);

  useEffect(() => {
    if (uiDensityMode !== 'clean') {
      setCleanExpanded(false);
    }
  }, [uiDensityMode]);

  const isCleanCompact = uiDensityMode === 'clean' && !cleanExpanded;

  const activeDashboardMode: DashboardMode =
    dashboardMode ?? state.dashboardMode ?? 'full';
  const focusBlockMinutes = Math.max(
    15,
    Math.round(state.supervision.pomodoroMinutes || 45)
  );
  const isMac =
    platform === 'darwin' ||
    (typeof navigator !== 'undefined' &&
      /Mac|iPhone|iPad/i.test(navigator.platform));
  const osShortLabel = !isElectron ? '网页版' : isMac ? 'macOS' : 'Windows';
  const cmdShortcutLabel = isMac ? '⌘K' : 'Ctrl+K';

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const courseMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c])),
    [state.courses]
  );
  const nodeMap = useMemo(
    () => new Map(state.nodes.map((n) => [n.id, n])),
    [state.nodes]
  );

  const remainingTodaySeconds = getSecondsUntilEndOfDay(now);
  const greeting = getGreetingByHour(now.getHours());
  const formattedDate = `${now.getMonth() + 1}月${now.getDate()}日 ${WEEKDAY_CN[now.getDay()]}`;

  const examTargetDate = state.studentProfile.examTargetDate || '2027-12-18';
  const examCountdownDays = useMemo(() => {
    if (typeof daysUntilExam === 'number' && Number.isFinite(daysUntilExam)) {
      return Math.max(0, daysUntilExam);
    }
    return Math.max(0, daysBetween(todayKey, examTargetDate));
  }, [daysUntilExam, todayKey, examTargetDate]);

  const currentStage: StudyStage =
    state.studentProfile.studyStage || 'foundation';

  const completedTodayCount = useMemo(
    () => todayTasks.filter((t) => t.status === 'completed').length,
    [todayTasks]
  );

  const focusTargetSeconds = Math.max(60, state.focus.targetMinutes * 60);
  const focusRemainingSeconds = Math.max(
    0,
    focusTargetSeconds - state.focus.elapsedSeconds
  );
  const focusProgressPct = Math.min(
    100,
    Math.round((state.focus.elapsedSeconds / focusTargetSeconds) * 100)
  );

  const vocabReviewedToday = state.vocabReviewedToday ?? 0;

  const hasReviewedMemoryUnits = useMemo(
    () =>
      state.nodes.some((n) => n.fsrs.reps > 0) ||
      state.flashcards.some((c) => c.fsrs.reps > 0),
    [state.nodes, state.flashcards]
  );

  const handlePrimaryFocusCta = () => {
    if (!state.focus.isActive) {
      startQuickFocus();
    } else if (state.focus.isPaused) {
      resumeFocus();
    } else {
      pauseFocus();
    }
  };

  const handleJumpToSettingsSection = (sectionId: string) => {
    try {
      sessionStorage.setItem('qh_settings_scroll_target', sectionId);
    } catch {
      // Ignore storage access errors in restricted environments
    }
    onNavigate('settings');
    window.dispatchEvent(
      new CustomEvent('qh:scroll-to-settings-section', {
        detail: { id: sectionId },
      })
    );
  };

  const nextBestActions = useMemo(
    () =>
      computeNextBestActions({
        focus: state.focus,
        memoryRescueItems,
        dailyContract: state.dailyContract,
        morningContractDone,
        vocabReviewedToday,
        todayTasks,
        courses: state.courses,
        nodes: state.nodes,
        courseMap,
        nodeMap,
        pomodoroMinutes: focusBlockMinutes,
      }),
    [
      state.focus,
      memoryRescueItems,
      state.dailyContract,
      morningContractDone,
      vocabReviewedToday,
      todayTasks,
      state.courses,
      state.nodes,
      courseMap,
      nodeMap,
      focusBlockMinutes,
    ]
  );

  const safeActionIndex =
    nextBestActions.length > 0 ? actionCycleIndex % nextBestActions.length : 0;
  const primaryNextAction =
    nextBestActions[safeActionIndex] ?? nextBestActions[0];

  const handleLaunchNextBestFocus = () => {
    if (!primaryNextAction) {
      startQuickFocus();
      setFocusStudioOpen(true);
      return;
    }
    if (primaryNextAction.kind === 'active_focus') {
      if (isIdlePaused) {
        resumeFromIdlePause();
      } else if (state.focus.isPaused) {
        resumeFocus();
      }
      setFocusStudioOpen(true);
      return;
    }
    if (primaryNextAction.taskId) {
      startFocusTask(primaryNextAction.taskId);
      setFocusStudioOpen(true);
      return;
    }
    startQuickFocus(primaryNextAction.courseId);
    setFocusStudioOpen(true);
  };

  const handleCycleNextAction = () => {
    if (nextBestActions.length <= 1) return;
    setActionCycleIndex((prev) => (prev + 1) % nextBestActions.length);
  };

  const handleSkipCurrentAction = () => {
    if (primaryNextAction?.taskId && primaryNextAction.kind === 'pending_task') {
      skipTask(primaryNextAction.taskId);
      setActionCycleIndex(0);
    } else {
      handleCycleNextAction();
    }
  };

  const targetUniv = state.studentProfile.targetUniversity || '南京大学';
  const targetMajor = state.studentProfile.targetMajor || '生物学';
  const examCohort = state.studentProfile.examCohort || '28 考研';

  return (
    <div
      className="space-y-6"
      data-dashboard-mode={activeDashboardMode}
      data-ui-density-mode={uiDensityMode}
    >
      {/* Top Header Row */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#52665E]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#15694B] bg-[#E7F4EE] border border-[#B9DEC9] px-2.5 py-0.5 rounded-full">
              <GraduationCap size={14} weight="duotone" />
              <span>
                {examCohort} · {state.studentProfile.school} ·{' '}
                {state.studentProfile.grade} → {targetUniv}
                {targetMajor}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono-num text-[#52665E]">
              <CalendarBlank size={14} />
              <span>{formattedDate}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[#52665E]">
              <Fire size={14} weight="duotone" className="text-[#1B7F5C]" />
              <span>
                <strong className="font-mono-num text-[#14241E]">
                  {state.studentProfile.streakDays}
                </strong>{' '}
                天连续打卡
              </span>
            </span>
          </div>
          <h1 className="mt-2 text-[24px] font-semibold tracking-tight text-[#14241E]">
            {greeting}，{state.studentProfile.name}
          </h1>
          <p className="mt-0.5 text-[13px] text-[#52665E]">
            {state.studentProfile.motto}
          </p>
        </div>

        {activeDashboardMode === 'full' && (
          <DailyStudy onRecover={() => setRecovering(true)} />
        )}

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {/* Segmented Dashboard Mode Switch: 全局作战台 vs 极简开工 */}
          <div
            role="radiogroup"
            aria-label="今日督学视图模式切换"
            className="inline-flex items-center gap-1 rounded-[11px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-1"
          >
            <button
              type="button"
              role="radio"
              aria-checked={activeDashboardMode === 'full'}
              onClick={() => setDashboardMode('full')}
              className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[12.5px] font-semibold whitespace-nowrap transition qh-focus-ring ${
                activeDashboardMode === 'full'
                  ? 'bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-[0_1px_2px_rgba(20,36,30,0.08)]'
                  : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <SquaresFour
                size={14}
                weight={activeDashboardMode === 'full' ? 'fill' : 'duotone'}
                className={
                  activeDashboardMode === 'full' ? 'text-[var(--qh-accent)]' : ''
                }
              />
              <span>全局作战台</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={activeDashboardMode === 'focus_first'}
              onClick={() => setDashboardMode('focus_first')}
              className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[12.5px] font-semibold whitespace-nowrap transition qh-focus-ring ${
                activeDashboardMode === 'focus_first'
                  ? 'bg-[var(--qh-accent)] text-white shadow-[0_1px_2px_rgba(27,127,92,0.22)]'
                  : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <Crosshair
                size={14}
                weight={activeDashboardMode === 'focus_first' ? 'bold' : 'duotone'}
              />
              <span>极简开工</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] text-[#14241E] border border-[#DCE5DF] text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
          >
            <MagnifyingGlass size={15} weight="bold" className="text-[#1B7F5C]" />
            <span className="font-mono-num">{cmdShortcutLabel}</span>
            <span>速查</span>
          </button>

          {activeDashboardMode === 'full' && (
            <>
              <button
                type="button"
                onClick={() => setWeeklyReportOpen(true)}
                data-testid="dashboard-weekly-report-btn"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[var(--qh-surface)] hover:bg-[var(--qh-accent-tint)] text-[var(--qh-ink)] hover:text-[var(--qh-accent-ink)] border border-[var(--qh-border)] hover:border-[var(--qh-accent-border)] text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <ImageSquare
                  size={15}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <span>本周战报长图</span>
              </button>

              <button
                type="button"
                onClick={exportPreExamBooklet}
                data-testid="dashboard-export-fold-booklet-btn"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-[var(--qh-surface)] hover:bg-[var(--qh-accent-tint)] text-[var(--qh-ink)] hover:text-[var(--qh-accent-ink)] border border-[var(--qh-border)] hover:border-[var(--qh-accent-border)] text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <Printer
                  size={15}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <span>导出考前 A4 折叠错题小册</span>
              </button>

              <button
                type="button"
                onClick={() => setFocusStudioOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#E7F4EE] hover:bg-[#D9EFE4] text-[#15694B] border border-[#B9DEC9] text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <Headphones size={16} weight="duotone" />
                <span>沉浸自习室</span>
              </button>

              {state.focus.isActive && !state.focus.isPaused && (
                <button
                  type="button"
                  onClick={pauseFocus}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[13.5px] font-medium qh-focus-ring"
                >
                  <Pause size={16} weight="fill" />
                  <span>暂停专注</span>
                </button>
              )}

              {state.focus.isActive && (
                <button
                  type="button"
                  onClick={stopFocus}
                  className="qh-focus-ring inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-[13.5px] font-medium text-[#52665E] hover:bg-[#FCECEC] hover:text-[#B32626]"
                >
                  <Stop size={15} weight="fill" />
                  结束专注
                </button>
              )}

              <button
                type="button"
                onClick={onToggleFloatingHud}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#EFF4F0] text-[#14241E] border border-[#DCE5DF] text-[13.5px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <PictureInPicture
                  size={16}
                  weight="duotone"
                  className="text-[#1B7F5C]"
                />
                <span>
                  {floatingHudOpen ? '收起悬浮督学条' : '呼出悬浮督学条'}
                </span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Live AFK / System Idle Auto-Pause Banner (shown in both modes when triggered) */}
      {recovering && <RecoveryDialog onClose={() => setRecovering(false)} />}
      {isIdlePaused && (
        <IdleAutoPauseBanner
          systemIdleSeconds={systemIdleSeconds}
          idlePauseMinutes={state.supervision.idlePauseMinutes}
          onResumeFromIdlePause={resumeFromIdlePause}
        />
      )}

      {activeDashboardMode === 'focus_first' ? (
        <MinimalFocusModePanel
          examCountdownDays={examCountdownDays}
          remainingTodaySeconds={remainingTodaySeconds}
          targetUniv={targetUniv}
          targetMajor={targetMajor}
          currentStage={currentStage}
          primaryNextAction={primaryNextAction}
          nextBestActionsCount={nextBestActions.length}
          safeActionIndex={safeActionIndex}
          focus={state.focus}
          focusRemainingSeconds={focusRemainingSeconds}
          focusProgressPct={focusProgressPct}
          focusBlockMinutes={focusBlockMinutes}
          onLaunchNextBestFocus={handleLaunchNextBestFocus}
          onStartMemoryRescueDrill={() => startMemoryRescueDrill()}
          onNavigate={onNavigate}
          onCompleteAndQuiz={handleCompleteAndQuiz}
          onCycleNextAction={handleCycleNextAction}
          onSkipCurrentAction={handleSkipCurrentAction}
          onSwitchToFullMode={() => setDashboardMode('full')}
        />
      ) : (
        <>
          {uiDensityMode === 'clean' && (
            <div
              data-testid="dashboard-clean-mode-banner"
              className="flex flex-wrap items-center justify-between gap-2.5 rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)]/65 px-3.5 py-2.5"
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--qh-accent-ink)]">
                  <Leaf
                    size={13}
                    weight="duotone"
                    className="text-[var(--qh-accent)] shrink-0"
                  />
                  <span>清爽日常模式 · 聚焦今日计划/闪卡/刷题</span>
                </span>
                <span className="text-[12px] text-[var(--qh-ink-secondary)]">
                  {cleanExpanded
                    ? '已临时展开全部作战台卡片，可随时一键收起'
                    : '已温和收起里程碑条、植物温室与周节奏概览，每日开工更专注'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="dashboard-expand-pro-btn"
                  aria-expanded={cleanExpanded}
                  onClick={() => setCleanExpanded((v) => !v)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] hover:bg-[var(--qh-accent)] hover:text-white px-3 py-1.5 text-[12px] font-semibold text-[var(--qh-accent-ink)] transition active:scale-[0.98] qh-focus-ring"
                >
                  {cleanExpanded ? (
                    <>
                      <CaretUp size={13} weight="bold" />
                      <span>收起次要概览卡片</span>
                    </>
                  ) : (
                    <>
                      <CaretDown size={13} weight="bold" />
                      <span>展开全部作战台卡片</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  data-testid="dashboard-switch-pro-btn"
                  onClick={() => setUiDensityMode('pro')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--qh-ink-secondary)] transition active:scale-[0.98] qh-focus-ring"
                >
                  <SquaresFour size={13} weight="duotone" />
                  <span>切回全功能</span>
                </button>
              </div>
            </div>
          )}

          <HeroTelemetryCardsPanel
            examTargetDate={examTargetDate}
            examCountdownDays={examCountdownDays}
            targetUniv={targetUniv}
            targetMajor={targetMajor}
            todayKey={todayKey}
            currentStage={currentStage}
            onSetStudyStage={setStudyStage}
            remainingTodaySeconds={remainingTodaySeconds}
            todayWorkload={todayWorkload}
            disciplineScore={state.studentProfile.disciplineScore}
            completedTodayCount={completedTodayCount}
            todayTasksCount={todayTasks.length}
            overdueTasksCount={overdueTasks.length}
            unresolvedMistakesCount={unresolvedMistakes.length}
            onOpenRecovery={() => setRecovering(true)}
          />

          {/* Compact 51-Week Preparation Milestone Progress Strip (v3.4.0) */}
          {!isCleanCompact && (
            <MilestoneDashboardStrip
              onOpenCalendar={() => onNavigate('analytics')}
            />
          )}

          {/* Botanical Precision Plant Growth Greenhouse (Arabidopsis / Oryza sativa) */}
          {!isCleanCompact && (
            <BotanicalGreenhouseCard
              onActionMemoryRescue={() => startMemoryRescueDrill()}
            />
          )}

          <FlashcardsAndHeatmapPanel
            vocabReviewedToday={vocabReviewedToday}
            dailyVocabGoal={state.dailyVocabGoal}
            dueFlashcardsByDeck={dueFlashcardsByDeck}
            heatmapHistory={state.heatmapHistory}
            now={now}
            theme={theme}
            onNavigate={onNavigate}
          />

          <StudyContractAndRescuePanel
            dailyContract={state.dailyContract}
            morningContractDone={morningContractDone}
            eveningContractDone={eveningContractDone}
            vocabReviewedToday={vocabReviewedToday}
            webhookConfig={state.webhookConfig}
            memoryRescueItems={memoryRescueItems}
            hasReviewedMemoryUnits={hasReviewedMemoryUnits}
            onJumpToWebhookSettings={() =>
              handleJumpToSettingsSection('webhook-settings')
            }
            onNavigate={onNavigate}
            onStartMemoryRescueDrill={() => startMemoryRescueDrill()}
          />

          {/* Main 2-Column Workspace (~65% Left / ~35% Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <TodayTasksQueuePanel
              focus={state.focus}
              focusRemainingSeconds={focusRemainingSeconds}
              focusProgressPct={focusProgressPct}
              isSettingsLocked={isSettingsLocked}
              todayTasks={todayTasks}
              todayWorkload={todayWorkload}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              courseMap={courseMap}
              nodeMap={nodeMap}
              onNavigate={onNavigate}
              onStartFocusTask={startFocusTask}
              onPauseFocus={pauseFocus}
              onResumeFocus={resumeFocus}
              onStopFocus={stopFocus}
              onOpenFocusStudio={() => setFocusStudioOpen(true)}
              onToggleTaskComplete={toggleTaskComplete}
              onCompleteAndQuiz={handleCompleteAndQuiz}
            />

            {/* RIGHT RAIL (~35%): High-Discipline Supervision Card + Weekly Chart + Assessments */}
            <div className="lg:col-span-4 space-y-5">
              <SupervisionTakeoverCardPanel
                isElectron={isElectron}
                osShortLabel={osShortLabel}
                supervision={state.supervision}
                focus={state.focus}
                breakageLogs={state.breakageLogs}
                dailyStats={state.dailyStats}
                todayHeatmapFocusMinutes={
                  state.heatmapHistory?.[todayKey]?.focusMinutes ?? 0
                }
                todayKey={todayKey}
                isSimulatingDistraction={isSimulatingDistraction}
                isSettingsLocked={isSettingsLocked}
                onUpdateSettings={updateSettings}
                onJumpToSupervisionSettings={() =>
                  handleJumpToSettingsSection('supervision-settings')
                }
                onSimulateDistraction={simulateDistraction}
                onSimulateBilibiliStudyAllowed={simulateBilibiliStudyAllowed}
                onCancelSimulatedDistraction={cancelSimulatedDistraction}
                onTriggerExamLock={triggerExamLock}
              />

              {!isCleanCompact && (
                <WeeklyRhythmAndAssessmentsPanel
                  dailyStats={state.dailyStats}
                  courses={state.courses}
                  nodes={state.nodes}
                  supervision={state.supervision}
                  unresolvedMistakesCount={unresolvedMistakes.length}
                  dueNodesCount={dueNodes.length}
                  now={now}
                  theme={theme}
                  onPrimaryFocusCta={handlePrimaryFocusCta}
                  onNavigate={onNavigate}
                />
              )}
            </div>
          </div>
        </>
      )}

      {weeklyReportOpen && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在生成每周备考战报..." />
          }
        >
          <LazyWeeklyReportModal
            open
            onClose={() => setWeeklyReportOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
