import React, { Suspense, useCallback, useEffect, useState } from 'react';
import {
  CheckCircle,
  Info,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { ViewFallback } from './components/common/ViewFallback';
import { DashboardView } from './components/dashboard/DashboardView';
import { EyeCareReminderBanner } from './components/focus/EyeCareReminderBanner';
import { FloatingHudView } from './components/hud/FloatingHudView';
import { AppShell } from './components/layout/AppShell';
import { ExamLockOverlay } from './components/lock/ExamLockOverlay';
import {
  type ExamSubTab,
  StudyProvider,
  useStudyStore,
} from './store/useStudyStore';
import type { ActiveRoute, ToastMessage } from './types';

// Lazy-loaded secondary main routes (Dashboard stays eager for instant first paint)
const LazyCurriculumView = React.lazy(() =>
  import('./components/curriculum/CurriculumView').then((m) => ({
    default: m.CurriculumView,
  }))
);
const LazyFlashcardView = React.lazy(() =>
  import('./components/flashcards/FlashcardView').then((m) => ({
    default: m.FlashcardView,
  }))
);
const LazyExamCenterView = React.lazy(() =>
  import('./components/exam/ExamCenterView').then((m) => ({
    default: m.ExamCenterView,
  }))
);
const LazyAnalyticsView = React.lazy(() =>
  import('./components/analytics/AnalyticsView').then((m) => ({
    default: m.AnalyticsView,
  }))
);
const LazySettingsView = React.lazy(() =>
  import('./components/settings/SettingsView').then((m) => ({
    default: m.SettingsView,
  }))
);

// Lazy-loaded heavy global modals (zero download until opened)
const LazyCommandPalette = React.lazy(() =>
  import('./components/common/CommandPalette').then((m) => ({
    default: m.CommandPalette,
  }))
);
const LazyFocusStudioModal = React.lazy(() =>
  import('./components/focus/FocusStudioModal').then((m) => ({
    default: m.FocusStudioModal,
  }))
);
const LazyDownloadModal = React.lazy(() =>
  import('./components/web/DownloadModal').then((m) => ({
    default: m.DownloadModal,
  }))
);
const LazyOnboardingWizard = React.lazy(() =>
  import('./components/onboarding/OnboardingWizard').then((m) => ({
    default: m.OnboardingWizard,
  }))
);

function checkIsHudHash(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hash || '';
  return h === '#/hud' || h.startsWith('#/hud?') || h.startsWith('#/hud/');
}

const TOAST_STYLES: Record<
  ToastMessage['kind'],
  { border: string; accent: string; iconBg: string; iconColor: string }
> = {
  info: {
    border: 'border-[#DCE5DF]',
    accent: 'bg-[#1B7F5C]',
    iconBg: 'bg-[#E7F4EE]',
    iconColor: 'text-[#1B7F5C]',
  },
  success: {
    border: 'border-[#B9DEC9]',
    accent: 'bg-[#1B7F5C]',
    iconBg: 'bg-[#E7F4EE]',
    iconColor: 'text-[#1B7F5C]',
  },
  warning: {
    border: 'border-[#F2D6A2]',
    accent: 'bg-[#B4690E]',
    iconBg: 'bg-[#FEF6E7]',
    iconColor: 'text-[#B4690E]',
  },
  danger: {
    border: 'border-[#F3BEBE]',
    accent: 'bg-[#C43131]',
    iconBg: 'bg-[#FCECEC]',
    iconColor: 'text-[#C43131]',
  },
};

function ToastViewport() {
  const {
    toasts,
    dismissToast,
    examLock,
    floatingHudOpen,
    isElectron,
    eyeCareReminderOpen,
  } = useStudyStore();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const onDrawerState = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;
      setDrawerOpen(Boolean(detail?.open));
    };
    window.addEventListener('qh:drawer-state', onDrawerState);
    return () => window.removeEventListener('qh:drawer-state', onDrawerState);
  }, []);

  if (toasts.length === 0 || examLock.active) return null;

  const visibleToasts = toasts.slice(-2);
  // Shift cleanly to bottom-left when a right-hand slide-over drawer or Eye-Care banner is open
  // so toasts never overlap drawer action footers or the 20-20-20 Eye-Care reminder.
  const positionClass =
    drawerOpen || eyeCareReminderOpen
      ? 'left-4 bottom-4'
      : floatingHudOpen && !isElectron
        ? 'right-4 bottom-[116px]'
        : 'right-4 bottom-4';

  return (
    <div
      className={`pointer-events-none fixed z-[80] flex w-full max-w-[380px] flex-col gap-2 ${positionClass}`}
      aria-live="polite"
    >
      {visibleToasts.map((toast) => {
        const tone = TOAST_STYLES[toast.kind];
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto relative flex items-start gap-2.5 overflow-hidden rounded-[12px] border bg-white/98 px-3.5 py-2.5 shadow-[0_10px_28px_-6px_rgba(20,36,30,0.16)] backdrop-blur-sm ${tone.border}`}
          >
            <span
              className={`absolute inset-y-0 left-0 w-1 ${tone.accent}`}
              aria-hidden="true"
            />
            <span
              className={`ml-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${tone.iconBg} ${tone.iconColor}`}
            >
              {toast.kind === 'success' ? (
                <CheckCircle size={16} weight="fill" />
              ) : toast.kind === 'warning' ? (
                <Warning size={16} weight="fill" />
              ) : toast.kind === 'danger' ? (
                <WarningCircle size={16} weight="fill" />
              ) : (
                <Info size={16} weight="fill" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#14241E]">
                {toast.title}
              </p>
              {toast.detail && (
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#52665E]">
                  {toast.detail}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="关闭通知"
              className="shrink-0 rounded-[6px] p-1 text-[#7C8F87] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function MainAppContent() {
  const {
    state,
    activeRoute,
    setActiveRoute,
    examSubTab,
    setExamSubTab,
    selectedCourseId,
    setSelectedCourseId,
    floatingHudOpen,
    toggleFloatingHud,
    commandPaletteOpen,
    setCommandPaletteOpen,
    focusStudioOpen,
    downloadModalOpen,
    examLock,
    isElectron,
    closeActiveQuiz,
    eyeCareReminderOpen,
    eyeCareCompletedMinutes,
    dismissEyeCareReminder,
  } = useStudyStore();

  // Global ⌘K / Ctrl+K shortcut to toggle the Command Palette
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (examLock.active) return;
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [commandPaletteOpen, setCommandPaletteOpen, examLock.active]);

  const handleNavigate = useCallback(
    (
      route: ActiveRoute,
      opts?: { examTab?: ExamSubTab; courseId?: string }
    ) => {
      if (opts?.examTab) {
        if (state.activeQuiz?.status === 'completed') {
          closeActiveQuiz(state.activeQuiz.id);
        }
        setExamSubTab(opts.examTab);
      }
      if (opts?.courseId) {
        setSelectedCourseId(opts.courseId);
      }
      setActiveRoute(route);
    },
    [
      state.activeQuiz?.status,
      state.activeQuiz?.id,
      closeActiveQuiz,
      setActiveRoute,
      setExamSubTab,
      setSelectedCourseId,
    ]
  );

  const handleToggleHud = useCallback(() => {
    void toggleFloatingHud();
  }, [toggleFloatingHud]);

  return (
    <>
      <AppShell
        activeRoute={activeRoute}
        onNavigate={(route) => handleNavigate(route)}
        floatingHudOpen={floatingHudOpen}
        onToggleFloatingHud={handleToggleHud}
      >
        {activeRoute === 'dashboard' && (
          <DashboardView
            onNavigate={handleNavigate}
            floatingHudOpen={floatingHudOpen}
            onToggleFloatingHud={handleToggleHud}
          />
        )}
        {activeRoute !== 'dashboard' && (
          <Suspense fallback={<ViewFallback />}>
            {activeRoute === 'curriculum' && (
              <LazyCurriculumView
                initialCourseId={selectedCourseId}
                onNavigate={handleNavigate}
              />
            )}
            {activeRoute === 'flashcards' && <LazyFlashcardView />}
            {activeRoute === 'exam' && (
              <LazyExamCenterView
                initialTab={examSubTab}
                onNavigate={(route) => handleNavigate(route)}
              />
            )}
            {activeRoute === 'analytics' && (
              <LazyAnalyticsView onNavigate={(route) => handleNavigate(route)} />
            )}
            {activeRoute === 'settings' && (
              <LazySettingsView onNavigate={(route) => handleNavigate(route)} />
            )}
          </Suspense>
        )}
      </AppShell>

      {/* Global ⌘K Quick Search & Command Palette (on-demand lazy chunk) */}
      {commandPaletteOpen && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在打开快捷命令面板..." />
          }
        >
          <LazyCommandPalette />
        </Suspense>
      )}

      {/* Fullscreen Immersive Focus Studio with Offline Web Audio Ambience */}
      {focusStudioOpen && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在进入沉浸专注舱..." />
          }
        >
          <LazyFocusStudioModal />
        </Suspense>
      )}

      {/* Desktop App & Web Edition Download / Cross-Device Sync Modal */}
      {downloadModalOpen && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在加载桌面端下载指引..." />
          }
        >
          <LazyDownloadModal />
        </Suspense>
      )}

      {/* First-Launch 3-Step Kaoyan Onboarding Wizard */}
      {!state.onboardingCompleted && !examLock.active && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在准备启航配置向导..." />
          }
        >
          <LazyOnboardingWizard open />
        </Suspense>
      )}

      {/* Optional in-app draggable Floating HUD in pure browser / web mode */}
      {!isElectron && floatingHudOpen && !examLock.active && (
        <FloatingHudView
          mode="in_app"
          onClose={() => void toggleFloatingHud(false)}
          onOpenExamCenter={() =>
            handleNavigate('exam', { examTab: 'after_class' })
          }
        />
      )}

      {/* Fullscreen Lv.3 Exam Lock Overlay */}
      {examLock.active && <ExamLockOverlay />}

      {/* Gentle 20-20-20 Eye-Care & Hydration Post-Pomodoro Reminder (never interrupts quizzes/exam lock) */}
      <EyeCareReminderBanner
        open={eyeCareReminderOpen && !examLock.active && !state.activeQuiz}
        completedMinutes={eyeCareCompletedMinutes}
        onDismiss={dismissEyeCareReminder}
      />

      {/* Clean Botanical Precision Toast Notifications */}
      <ToastViewport />
    </>
  );
}

export function App() {
  const [isHudWindow, setIsHudWindow] = useState<boolean>(() =>
    checkIsHudHash()
  );

  useEffect(() => {
    const syncHash = () => setIsHudWindow(checkIsHudHash());
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  useEffect(() => {
    if (isHudWindow) {
      document.body.classList.add('qh-hud-mode');
    } else {
      document.body.classList.remove('qh-hud-mode');
    }
    return () => {
      document.body.classList.remove('qh-hud-mode');
    };
  }, [isHudWindow]);

  if (isHudWindow) {
    return (
      <div className="h-screen w-screen overflow-hidden bg-transparent">
        <FloatingHudView mode="electron" />
      </div>
    );
  }

  return (
    <StudyProvider>
      <MainAppContent />
    </StudyProvider>
  );
}

export default App;
