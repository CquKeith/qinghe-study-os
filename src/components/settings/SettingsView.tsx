import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle,
  CloudCheck,
  Cpu,
  LockKey,
  Package,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
} from '@phosphor-icons/react';
import {
  CURRENT_APP_VERSION,
  checkLatestGitHubRelease,
  getCachedReleaseUpdate,
  subscribeReleaseUpdate,
  type ReleaseUpdateInfo,
} from '../../services/updateChecker';
import { useStudyStore } from '../../store/useStudyStore';
import type { ActiveRoute } from '../../types';
import { AiEngineTab } from './tabs/AiEngineTab';
import { AppearanceFocusTab } from './tabs/AppearanceFocusTab';
import { ProfileBackupUpdateTab } from './tabs/ProfileBackupUpdateTab';
import {
  getTabForSection,
  normalizeSectionId,
  type SettingsTabId,
} from './tabs/settingsHelpers';
import { SupervisionGuardTab } from './tabs/SupervisionGuardTab';
import { VaultCloudExtensionTab } from './tabs/VaultCloudExtensionTab';

export interface SettingsViewProps {
  onNavigate?: (route: ActiveRoute) => void;
  pendingSettingsSection?: string | null;
}

const SETTINGS_TABS: Array<{
  id: SettingsTabId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{
    size?: number;
    weight?: 'regular' | 'duotone' | 'bold' | 'fill';
    className?: string;
  }>;
}> = [
  {
    id: 'appearance',
    label: '外观与专注',
    subtitle: '双主题 · 白噪音 · 3D 与省电',
    icon: Palette,
  },
  {
    id: 'supervision',
    label: '自律与督学',
    subtitle: '强接管 · 防挂机 · 契约与名单',
    icon: ShieldCheck,
  },
  {
    id: 'ai',
    label: 'AI 与识图',
    subtitle: 'Gemini · 多模态批改 · 实测',
    icon: Cpu,
  },
  {
    id: 'vault_sync',
    label: '资料与云同步',
    subtitle: '本地目录 · 浏览器插件 · 云同步',
    icon: CloudCheck,
  },
  {
    id: 'profile_version',
    label: '档案与版本',
    subtitle: '7 天时间机器 · 正式档 · 更新',
    icon: Package,
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  onNavigate,
  pendingSettingsSection,
}) => {
  const {
    state,
    platform,
    isSettingsLocked,
    theme,
    reopenOnboarding,
  } = useStudyStore();

  const { supervision, aiConfig, cloudSyncConfig } = state;

  const [activeTab, setActiveTab] = useState<SettingsTabId>(() => {
    const propTarget = normalizeSectionId(pendingSettingsSection);
    const propTab = getTabForSection(propTarget);
    if (propTab) return propTab;
    try {
      const storedTarget = normalizeSectionId(
        sessionStorage.getItem('qh_settings_scroll_target')
      );
      const storedTab = getTabForSection(storedTarget);
      if (storedTab) return storedTab;
    } catch {
      // Ignore restricted storage access
    }
    if (typeof window !== 'undefined') {
      const hashTab = getTabForSection(normalizeSectionId(window.location.hash));
      if (hashTab) return hashTab;
    }
    return 'appearance';
  });

  const [pendingScrollTarget, setPendingScrollTarget] = useState<string | null>(
    null
  );
  const [pulsingSectionId, setPulsingSectionId] = useState<string | null>(null);
  const [releaseInfo, setReleaseInfo] = useState<ReleaseUpdateInfo | null>(() =>
    getCachedReleaseUpdate()
  );

  const routeToSection = useCallback((rawSectionId?: string | null) => {
    const normalized = normalizeSectionId(rawSectionId);
    if (!normalized) return;
    const matchedTab = getTabForSection(normalized);
    if (matchedTab) {
      setActiveTab(matchedTab);
    }
    setPendingScrollTarget(normalized);
  }, []);

  // Respond to prop deep-link updates
  useEffect(() => {
    if (pendingSettingsSection) {
      routeToSection(pendingSettingsSection);
    }
  }, [pendingSettingsSection, routeToSection]);

  // Deep-link listeners: CustomEvent, sessionStorage handoff, and window.location.hash
  useEffect(() => {
    const onScrollEvent = (event: Event) => {
      const target = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (target) {
        routeToSection(target);
      }
    };

    const onHashChange = () => {
      if (typeof window === 'undefined') return;
      const hashTarget = normalizeSectionId(window.location.hash);
      if (hashTarget && getTabForSection(hashTarget)) {
        routeToSection(hashTarget);
      }
    };

    window.addEventListener('qh:scroll-to-settings-section', onScrollEvent);
    window.addEventListener('hashchange', onHashChange);

    let initialTarget: string | null = null;
    try {
      initialTarget = normalizeSectionId(
        sessionStorage.getItem('qh_settings_scroll_target')
      );
      if (initialTarget) {
        sessionStorage.removeItem('qh_settings_scroll_target');
      }
    } catch {
      initialTarget = null;
    }

    if (!initialTarget && typeof window !== 'undefined') {
      const hashTarget = normalizeSectionId(window.location.hash);
      if (hashTarget && getTabForSection(hashTarget)) {
        initialTarget = hashTarget;
      }
    }

    if (initialTarget) {
      routeToSection(initialTarget);
    }

    return () => {
      window.removeEventListener('qh:scroll-to-settings-section', onScrollEvent);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [routeToSection]);

  // Execute smooth scroll + pulse highlight after the target tab finishes rendering
  useEffect(() => {
    if (!pendingScrollTarget) return;
    const targetId = pendingScrollTarget;
    const expectedTab = getTabForSection(targetId);
    if (expectedTab && activeTab !== expectedTab) {
      setActiveTab(expectedTab);
      return;
    }

    let pulseTimer: number | null = null;
    let fallbackTimer: number | null = null;
    let settled = false;

    const tryScroll = () => {
      if (settled) return;
      const el = document.getElementById(targetId);
      if (!el) return;
      settled = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setPulsingSectionId(targetId);
      setPendingScrollTarget(null);
      pulseTimer = window.setTimeout(() => {
        setPulsingSectionId((curr) => (curr === targetId ? null : curr));
      }, 1800);
    };

    const rafId = window.requestAnimationFrame(() => {
      tryScroll();
      if (!settled) {
        fallbackTimer = window.setTimeout(() => {
          tryScroll();
          if (!settled) {
            setPendingScrollTarget(null);
          }
        }, 80);
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      if (pulseTimer !== null) window.clearTimeout(pulseTimer);
    };
  }, [activeTab, pendingScrollTarget]);

  // Subscribe to session-cached GitHub release metadata for the tab badge & update card
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeReleaseUpdate((info) => {
      if (!cancelled) {
        setReleaseInfo(info);
      }
    });
    if (!getCachedReleaseUpdate()) {
      void checkLatestGitHubRelease().then((info) => {
        if (!cancelled) {
          setReleaseInfo(info);
        }
      });
    }
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const osShortLabel = platform === 'darwin' ? 'macOS' : 'Win11';

  return (
    <div className="space-y-6" data-active-settings-tab={activeTab}>
      {/* Page Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#14241E]">
            督学与 AI 智能体设置
          </h1>
          <p className="mt-1 text-[13px] text-[#52665E]">
            按五大分类管理外观主题、{osShortLabel} 强自律守卫、Gemini 多模态识图、云同步与本地 7 天时间机器
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={reopenOnboarding}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-white hover:bg-[#EFF4F0] border border-[#DCE5DF] text-[12.5px] font-medium text-[#14241E] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
          >
            <SlidersHorizontal size={14} weight="duotone" className="text-[#1B7F5C]" />
            <span>重新打开首次配置向导</span>
          </button>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#15694B] bg-[#E7F4EE] border border-[#B9DEC9] px-3 py-1.5 rounded-full">
            <CheckCircle size={14} weight="duotone" />
            <span>自动本地持久化</span>
          </span>
        </div>
      </header>

      {/* Anti-Cheating Lock Banner when focusing or exam-locked */}
      {isSettingsLocked && (
        <section
          role="status"
          className="rounded-[14px] border border-[#F2D6A2] bg-[#FEF6E7] px-5 py-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-[10px] bg-[#B4690E] text-white flex items-center justify-center shrink-0">
              <LockKey size={19} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-semibold text-[#7A4406]">
                  专注期防放水锁生效中：完成当前任务后方可调低强度
                </span>
              </div>
              <p className="mt-1 text-[12px] text-[#8C5514] leading-relaxed">
                当前正在专注计时或考评锁屏中。已锁定削弱类操作（不可从 Lv.3 降档、不可拉长宽限秒数、不可关闭防放水锁、不可删除黑名单条目）；提高严管强度与新增黑名单不受限制。
              </p>
            </div>
          </div>
          <span className="font-mono-num text-[11.5px] font-semibold px-2.5 py-1 rounded-full bg-white text-[#9A5507] border border-[#F2D6A2] shrink-0">
            防自我放水已锁定
          </span>
        </section>
      )}

      {/* 5-Tab Clean Categorized Settings Navigation Bar */}
      <nav
        role="tablist"
        aria-label="设置分类导航"
        className="qh-card p-1.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5"
      >
        {SETTINGS_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const badgeText =
            tab.id === 'appearance'
              ? theme === 'dark'
                ? '深林夜'
                : '浅色'
              : tab.id === 'supervision'
                ? supervision.level === 'exam_lock'
                  ? 'Lv.3'
                  : supervision.level === 'focus'
                    ? 'Lv.2'
                    : 'Lv.1'
                : tab.id === 'ai'
                  ? aiConfig.provider === 'builtin'
                    ? '离线'
                    : aiConfig.connectionStatus === 'connected'
                      ? '已连通'
                      : aiConfig.connectionStatus === 'error'
                        ? '异常'
                        : '待验证'
                  : tab.id === 'vault_sync'
                    ? cloudSyncConfig.provider === 'none'
                      ? '本机'
                      : '云同步'
                    : releaseInfo?.hasUpdate
                      ? '新版本'
                      : `v${CURRENT_APP_VERSION}`;

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-settings-tab={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`group flex flex-col justify-between gap-1.5 rounded-[11px] px-3.5 py-2.5 text-left transition active:scale-[0.99] qh-focus-ring ${
                isActive
                  ? 'bg-[var(--qh-accent)] text-white shadow-[0_3px_10px_-3px_rgba(27,127,92,0.42)]'
                  : 'bg-transparent text-[var(--qh-ink-secondary)] hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Icon
                    size={16}
                    weight={isActive ? 'fill' : 'duotone'}
                    className={
                      isActive ? 'text-white shrink-0' : 'text-[var(--qh-accent)] shrink-0'
                    }
                  />
                  <span
                    className={`truncate text-[13px] font-semibold ${
                      isActive ? 'text-white' : 'text-[var(--qh-ink)]'
                    }`}
                  >
                    {tab.label}
                  </span>
                </span>
                <span
                  className={`font-mono-num shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : tab.id === 'profile_version' && releaseInfo?.hasUpdate
                        ? 'border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : 'border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] text-[var(--qh-ink-muted)]'
                  }`}
                >
                  {badgeText}
                </span>
              </div>
              <div
                className={`truncate text-[11px] ${
                  isActive ? 'text-white/85' : 'text-[var(--qh-ink-muted)]'
                }`}
              >
                {tab.subtitle}
              </div>
            </button>
          );
        })}
      </nav>

      {/* Active Settings Tab Content */}
      {activeTab === 'appearance' && (
        <AppearanceFocusTab pulsingSectionId={pulsingSectionId} />
      )}
      {activeTab === 'supervision' && (
        <SupervisionGuardTab pulsingSectionId={pulsingSectionId} />
      )}
      {activeTab === 'ai' && (
        <AiEngineTab pulsingSectionId={pulsingSectionId} />
      )}
      {activeTab === 'vault_sync' && (
        <VaultCloudExtensionTab
          pulsingSectionId={pulsingSectionId}
          onNavigate={onNavigate}
        />
      )}
      {activeTab === 'profile_version' && (
        <ProfileBackupUpdateTab
          pulsingSectionId={pulsingSectionId}
          releaseInfo={releaseInfo}
          onReleaseInfoChange={setReleaseInfo}
        />
      )}
    </div>
  );
};
