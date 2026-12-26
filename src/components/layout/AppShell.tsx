import React, { useState } from 'react';
import {
  ArrowCounterClockwise,
  DownloadSimple,
  GlobeHemisphereWest,
  ShieldCheck,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { useStudyStore } from '../../store/useStudyStore';
import type { ActiveRoute } from '../../types';
import { Sidebar } from './Sidebar';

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
    isElectron,
    profileMode,
    hasPreSwitchBackup,
    resetToFormalProfile,
    restorePreSwitchBackup,
    setDownloadModalOpen,
  } = useStudyStore();
  const [bannerDismissed, setBannerDismissed] = useState(false);

  return (
    <div className="h-screen w-screen flex bg-[var(--qh-canvas)] text-[var(--qh-ink)] overflow-hidden">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        floatingHudOpen={floatingHudOpen}
        onToggleFloatingHud={onToggleFloatingHud}
      />

      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden bg-[var(--qh-canvas)]">
        {/* Explicit Demo Profile Mode Strip (Always Visible While in Demo Mode) */}
        {profileMode === 'demo' && (
          <div
            role="status"
            aria-label="演示体验档案提示"
            data-testid="demo-profile-banner"
            className="shrink-0 border-b border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-5 py-2 flex flex-wrap items-center justify-between gap-2.5"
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
            className="shrink-0 border-b border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-5 py-2 flex flex-wrap items-center justify-between gap-2.5"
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
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[11.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <DownloadSimple size={13} weight="bold" />
                <span>获取 Mac / Win11 桌面防摸鱼版</span>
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

        <main className="flex-1 min-w-0 overflow-y-auto bg-[var(--qh-canvas)]">
          <div className="max-w-[1240px] mx-auto px-7 py-6 pb-28">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};
