import React, { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  DownloadSimple,
  GlobeHemisphereWest,
  ShieldCheck,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  SW_UPDATE_AVAILABLE_EVENT,
  applyPwaUpdate,
  hasPendingPwaUpdate,
} from '../../services/pwaService';
import { useStudyStore } from '../../store/useStudyStore';
import type { ActiveRoute } from '../../types';
import { ViewFallback } from '../common/ViewFallback';
import { FirstLesson } from '../guide/FirstLesson';
import { MobileBottomNav, MobileTopBar, Sidebar } from './Sidebar';

const LazyQuickstartGuideModal = React.lazy(() =>
  import('../guide/QuickstartGuideModal').then((m) => ({
    default: m.QuickstartGuideModal,
  }))
);
const LazyInterviewSimulatorModal = React.lazy(() =>
  import('../exam/InterviewSimulatorModal').then((m) => ({
    default: m.InterviewSimulatorModal,
  }))
);

export interface AppShellProps {
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
  floatingHudOpen: boolean;
  onToggleFloatingHud: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeRoute,
  onNavigate,
  floatingHudOpen,
  onToggleFloatingHud,
  children,
}) => {
  const {
    state,
    isElectron,
    profileMode,
    hasPreSwitchBackup,
    resetToFormalProfile,
    restorePreSwitchBackup,
    setDownloadModalOpen,
    commandPaletteOpen,
    focusStudioOpen,
    downloadModalOpen,
    examLock,
  } = useStudyStore();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [activeRoute]);
  const [quickstartOpen, setQuickstartOpen] = useState(false);
  const [interviewSimOpen, setInterviewSimOpen] = useState(false);
  const [swUpdateAvailable, setSwUpdateAvailable] = useState<boolean>(() =>
    hasPendingPwaUpdate()
  );
  const [swUpdateDismissed, setSwUpdateDismissed] = useState(false);
  const [swUpdating, setSwUpdating] = useState(false);

  // Listen for PWA Service Worker new-version events (`qh:sw-update-available`)
  useEffect(() => {
    const onSwUpdateAvailable = () => {
      setSwUpdateAvailable(true);
      setSwUpdateDismissed(false);
      setSwUpdating(false);
    };
    window.addEventListener(SW_UPDATE_AVAILABLE_EVENT, onSwUpdateAvailable);
    return () => {
      window.removeEventListener(SW_UPDATE_AVAILABLE_EVENT, onSwUpdateAvailable);
    };
  }, []);

  const handleApplySwUpdate = useCallback(() => {
    setSwUpdating(true);
    const applied = applyPwaUpdate();
    if (!applied) {
      setSwUpdating(false);
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    }
  }, []);

  // Listen for custom open events from Sidebar / QuickstartGuide / CommandPalette / external triggers
  useEffect(() => {
    const onOpenQuickstart = () => {
      if (examLock.active) return;
      setQuickstartOpen(true);
    };
    const onOpenInterviewSim = () => {
      if (examLock.active) return;
      setQuickstartOpen(false);
      setInterviewSimOpen(true);
    };
    window.addEventListener('qh:open-quickstart-guide', onOpenQuickstart);
    window.addEventListener('qh:open-interview-sim', onOpenInterviewSim);
    return () => {
      window.removeEventListener('qh:open-quickstart-guide', onOpenQuickstart);
      window.removeEventListener('qh:open-interview-sim', onOpenInterviewSim);
    };
  }, [examLock.active]);

  // Global '?' shortcut (strictly ignored when typing or when another modal/lock/onboarding is active)
  useEffect(() => {
    const isEditableNode = (node: EventTarget | null): boolean => {
      if (!(node instanceof HTMLElement)) return false;
      const tag = node.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (node.isContentEditable) return true;
      return Boolean(
        node.closest(
          'input, textarea, select, [contenteditable="true"], [contenteditable=""]'
        )
      );
    };

    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.repeat) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== '?') return;
      if (isEditableNode(e.target) || isEditableNode(document.activeElement)) {
        return;
      }
      if (
        examLock.active ||
        !state.onboardingCompleted ||
        commandPaletteOpen ||
        focusStudioOpen ||
        downloadModalOpen ||
        interviewSimOpen
      ) {
        return;
      }
      if (!quickstartOpen) {
        if (
          typeof document !== 'undefined' &&
          document.querySelector('[role="dialog"][aria-modal="true"]')
        ) {
          return;
        }
        e.preventDefault();
        setQuickstartOpen(true);
      } else {
        e.preventDefault();
        setQuickstartOpen(false);
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [
    examLock.active,
    state.onboardingCompleted,
    commandPaletteOpen,
    focusStudioOpen,
    downloadModalOpen,
    interviewSimOpen,
    quickstartOpen,
  ]);

  const handleQuickstartNavigate = useCallback(
    (route: ActiveRoute, settingsAnchor?: string) => {
      setQuickstartOpen(false);
      const normalizedAnchor = settingsAnchor?.trim().replace(/^#/, '');

      if (route === 'settings' && normalizedAnchor) {
        try {
          sessionStorage.setItem('qh_settings_scroll_target', normalizedAnchor);
        } catch {
          // Ignore storage restriction in private mode
        }
        if (
          typeof window !== 'undefined' &&
          !window.location.hash.startsWith('#/hud')
        ) {
          try {
            window.history.replaceState(null, '', `#${normalizedAnchor}`);
          } catch {
            // Ignore history restriction on restricted schemes
          }
        }
        onNavigate('settings');
        window.dispatchEvent(
          new CustomEvent('qh:scroll-to-settings-section', {
            detail: { id: normalizedAnchor },
          })
        );
        window.setTimeout(() => {
          document
            .getElementById(normalizedAnchor)
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 140);
        return;
      }

      onNavigate(route);
    },
    [onNavigate]
  );

  return (
    <div className="h-screen w-full max-w-full flex bg-[var(--qh-canvas)] text-[var(--qh-ink)] overflow-hidden">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        floatingHudOpen={floatingHudOpen}
        onToggleFloatingHud={onToggleFloatingHud}
        onOpenQuickstartGuide={() => setQuickstartOpen(true)}
      />

      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden bg-[var(--qh-canvas)]">
        {/* Compact Mobile Top Header (< md) */}
        <MobileTopBar
          activeRoute={activeRoute}
          onOpenQuickstartGuide={() => setQuickstartOpen(true)}
        />

        {/* PWA Service Worker Update Available Strip */}
        {swUpdateAvailable && !swUpdateDismissed && (
          <div
            role="status"
            aria-live="polite"
            aria-label="发现新版本提示"
            data-testid="pwa-update-banner"
            className="shrink-0 border-b border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 md:px-5 py-2 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0 text-[12px] text-[var(--qh-ink)]">
              <ArrowsClockwise
                size={15}
                weight="duotone"
                className={`text-[var(--qh-accent)] shrink-0 ${swUpdating ? 'animate-spin' : ''}`}
              />
              <span className="font-semibold truncate">
                发现新版本 · 点击立即更新至最新离线缓存
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={swUpdating}
                onClick={handleApplySwUpdate}
                data-testid="pwa-update-apply-btn"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[11.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-60 qh-focus-ring"
              >
                <ArrowsClockwise
                  size={13}
                  weight="bold"
                  className={swUpdating ? 'animate-spin' : ''}
                />
                <span>{swUpdating ? '正在更新...' : '立即更新'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSwUpdateDismissed(true)}
                aria-label="关闭更新提示"
                className="w-6 h-6 rounded-[7px] flex items-center justify-center text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] hover:bg-[var(--qh-surface)]/70 transition"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        {/* Explicit Demo Profile Mode Strip (Always Visible While in Demo Mode) */}
        {profileMode === 'demo' && (
          <div
            role="status"
            aria-label="演示体验档案提示"
            data-testid="demo-profile-banner"
            className="shrink-0 border-b border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3.5 md:px-5 py-2 flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 min-w-0 text-[12px] text-[var(--qh-ink)]">
              <WarningCircle
                size={15}
                weight="duotone"
                className="text-[var(--qh-warn)] shrink-0"
              />
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] text-[10.5px] font-semibold text-[var(--qh-warn)] shrink-0">
                演示档
              </span>
              <span className="font-semibold truncate">
                当前处于演示体验档案（含模拟打卡与示例成绩）
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasPreSwitchBackup && (
                <button
                  type="button"
                  onClick={() => restorePreSwitchBackup()}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[11.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                >
                  <ArrowCounterClockwise size={13} weight="bold" />
                  <span>恢复我的正式存档</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => resetToFormalProfile({ preserveConfig: true })}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[8px] text-[11.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
                  hasPreSwitchBackup
                    ? 'bg-[var(--qh-surface)] hover:bg-[var(--qh-surface-subtle)] border border-[var(--qh-warning-border)] text-[var(--qh-ink)]'
                    : 'bg-[#1B7F5C] hover:bg-[#15694B] text-white'
                }`}
              >
                <ShieldCheck size={13} weight="bold" />
                <span>切换为正式零记录新档</span>
              </button>
            </div>
          </div>
        )}

        {/* Web Edition Top Thin Banner (Dismissible, Browser-Only) */}
        {!isElectron && !bannerDismissed && (
          <div
            role="region"
            aria-label="网页体验版提示"
            className="shrink-0 border-b border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 md:px-5 py-2 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0 text-[12px] text-[var(--qh-ink)]">
              <GlobeHemisphereWest
                size={15}
                weight="duotone"
                className="text-[var(--qh-accent)] shrink-0"
              />
              <span className="font-medium truncate">
                在线网页体验版 · 数据存于本机浏览器
              </span>
              <span className="hidden md:inline text-[var(--qh-ink-secondary)]">
                支持全量 28 考研题库、闪卡背词与离线白噪音；桌面端可解锁系统级防摸鱼接管
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDownloadModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[11.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <DownloadSimple size={13} weight="bold" />
                <span className="sm:hidden">获取桌面版</span>
                <span className="hidden sm:inline">获取 Mac / Win11 桌面防摸鱼版</span>
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="关闭网页体验版提示"
                className="w-6 h-6 rounded-[7px] flex items-center justify-center text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] hover:bg-[var(--qh-surface)]/70 transition"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        <main ref={mainRef} className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden bg-[var(--qh-canvas)]">
          <div className="max-w-[1240px] mx-auto px-3.5 py-4 pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] md:px-7 md:py-6 md:pb-28">
            <FirstLesson />
            {children}
          </div>
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation (< md) */}
      {!examLock.active && (
        <MobileBottomNav activeRoute={activeRoute} onNavigate={onNavigate} />
      )}

      {/* Interactive 3-Minute Quickstart Guide Modal (Triggered by Sidebar / ? / CommandPalette) */}
      {quickstartOpen && !examLock.active && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在加载 3 分钟上手指南..." />
          }
        >
          <LazyQuickstartGuideModal
            open
            onClose={() => setQuickstartOpen(false)}
            onNavigateToRoute={handleQuickstartNavigate}
          />
        </Suspense>
      )}

      {/* NJU Biology AI Voice Re-Exam Interview Simulator Cabin (Triggered by Sidebar / QuickstartGuide) */}
      {interviewSimOpen && !examLock.active && (
        <Suspense
          fallback={
            <ViewFallback variant="modal" label="正在加载南大复试模拟舱..." />
          }
        >
          <LazyInterviewSimulatorModal
            open
            onClose={() => setInterviewSimOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
