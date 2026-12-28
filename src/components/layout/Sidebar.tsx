import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowSquareOut,
  Bell,
  BookOpenText,
  Books,
  Cards,
  CaretDown,
  CaretUp,
  ChartLineUp,
  Compass,
  Cpu,
  Exam,
  Fire,
  GitBranch,
  GlobeHemisphereWest,
  Leaf,
  LockKey,
  MagnifyingGlass,
  MicrophoneStage,
  MoonStars,
  PictureInPicture,
  ShieldWarning,
  SlidersHorizontal,
  Sparkle,
  SpeakerSlash,
  SquaresFour,
  Sun,
  WarningOctagon,
  Waveform,
} from '@phosphor-icons/react';
import { formatDateKey } from '../../services/planner';
import {
  CURRENT_APP_VERSION,
  checkLatestGitHubRelease,
  getCachedReleaseUpdate,
  subscribeReleaseUpdate,
  type ReleaseUpdateInfo,
} from '../../services/updateChecker';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  ActiveRoute,
  AiConfig,
  AmbientSoundType,
  StudyStage,
  SupervisionLevel,
} from '../../types';

export interface SidebarProps {
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
  floatingHudOpen: boolean;
  onToggleFloatingHud: () => void;
  onOpenQuickstartGuide?: () => void;
}

export interface MobileTopBarProps {
  activeRoute: ActiveRoute;
  onOpenQuickstartGuide?: () => void;
}

export interface MobileBottomNavProps {
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
}

interface PrimaryNavItem {
  route: ActiveRoute;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'duotone' }>;
  badge?: number;
  mobileBadge?: number;
  badgeTone?: 'default' | 'accent' | 'warning';
}

const ROUTE_SHORT_TITLE: Record<ActiveRoute, string> = {
  dashboard: '今日督学',
  curriculum: '课程与资料库',
  flashcards: '闪卡背词',
  exam: '测评与错题',
  analytics: '学情档案',
  settings: '督学与设置',
};

function usePrimaryNavItems(): PrimaryNavItem[] {
  const { state, todayTasks, unresolvedMistakes, dueFlashcardsByDeck } = useStudyStore();

  const pendingTodayCount = todayTasks.filter(
    (t) => t.status !== 'completed' && t.status !== 'skipped'
  ).length;
  const unresolvedMistakeCount = unresolvedMistakes.length;
  const totalDueFlashcards = useMemo(
    () =>
      (dueFlashcardsByDeck.english_vocab?.length ?? 0) +
      (dueFlashcardsByDeck.math_formula?.length ?? 0) +
      (dueFlashcardsByDeck.bio_term?.length ?? 0) +
      (dueFlashcardsByDeck.custom?.length ?? 0),
    [dueFlashcardsByDeck]
  );

  return useMemo(
    () => [
      {
        route: 'dashboard',
        label: '今日督学',
        mobileLabel: '督学',
        icon: Compass,
        badge: pendingTodayCount > 0 ? pendingTodayCount : undefined,
        mobileBadge: pendingTodayCount > 0 ? pendingTodayCount : undefined,
        badgeTone: 'default',
      },
      {
        route: 'curriculum',
        label: '课程与资料库',
        mobileLabel: '课程',
        icon: Books,
        badge: state.courses.length,
        badgeTone: 'default',
      },
      {
        route: 'flashcards',
        label: '闪卡背词',
        mobileLabel: '闪卡',
        icon: Cards,
        badge: totalDueFlashcards > 0 ? totalDueFlashcards : undefined,
        mobileBadge: totalDueFlashcards > 0 ? totalDueFlashcards : undefined,
        badgeTone: 'accent',
      },
      {
        route: 'exam',
        label: '测评与错题',
        mobileLabel: '测评',
        icon: Exam,
        badge: unresolvedMistakeCount > 0 ? unresolvedMistakeCount : undefined,
        mobileBadge: unresolvedMistakeCount > 0 ? unresolvedMistakeCount : undefined,
        badgeTone: 'warning',
      },
      {
        route: 'analytics',
        label: '学情档案',
        mobileLabel: '档案',
        icon: ChartLineUp,
      },
      {
        route: 'settings',
        label: '督学与设置',
        mobileLabel: '设置',
        icon: SlidersHorizontal,
      },
    ],
    [pendingTodayCount, state.courses.length, totalDueFlashcards, unresolvedMistakeCount]
  );
}

const QingHeLeafMark: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => (
  <div
    className={
      size === 'sm'
        ? 'w-7 h-7 rounded-[8px] bg-[#1B7F5C] flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(27,127,92,0.28)]'
        : 'w-9 h-9 rounded-[10px] bg-[#1B7F5C] flex items-center justify-center shrink-0 shadow-[0_1px_3px_rgba(27,127,92,0.28)]'
    }
    aria-hidden="true"
  >
    <svg
      width={size === 'sm' ? '16' : '20'}
      height={size === 'sm' ? '16' : '20'}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M12 20V5"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M12 14.5C8.5 14.5 6 12 6 8.5C9.5 8.5 12 11 12 14.5Z"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />
      <path
        d="M12 11C15.5 11 18 8.5 18 5C14.5 5 12 7.5 12 11Z"
        fill="#FFFFFF"
        fillOpacity="0.65"
      />
      <circle cx="12" cy="4.2" r="1.3" fill="#FFFFFF" />
    </svg>
  </div>
);

const SUPERVISION_META: Record<
  SupervisionLevel,
  { label: string; shortTag: string; toneClass: string; icon: 'lock' | 'shield' | 'bell' }
> = {
  exam_lock: {
    label: 'Lv.3 随堂考解锁',
    shortTag: 'Lv.3',
    toneClass:
      'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border-[var(--qh-accent-border)]',
    icon: 'lock',
  },
  focus: {
    label: 'Lv.2 专注拦截',
    shortTag: 'Lv.2',
    toneClass:
      'bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] border-[var(--qh-warning-border)]',
    icon: 'shield',
  },
  gentle: {
    label: 'Lv.1 温和提醒',
    shortTag: 'Lv.1',
    toneClass:
      'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] border-[var(--qh-border)]',
    icon: 'bell',
  },
};

const STAGE_LABEL: Record<StudyStage, string> = {
  foundation: '基础',
  reinforcement: '强化',
  sprint: '冲刺',
};

const AMBIENT_SHORT_LABEL: Record<AmbientSoundType, string> = {
  off: '白噪音静音',
  rain: '深夜雨声',
  library: '图书馆',
  forest: '森林溪流',
  alpha: 'Alpha 专注',
};

interface SidebarAiStatusMeta {
  prefix: string;
  suffix: string;
  dotClass: string;
  containerClass: string;
  iconClass: string;
  tooltip: string;
  statusKey: 'builtin' | 'connected' | 'untested' | 'error';
}

function getShortModelName(model?: string): string {
  const raw = (model || '').trim();
  if (!raw) return 'flash-latest';
  return raw.replace(/^models\//i, '').replace(/^gemini-/i, '');
}

function getSidebarAiStatusMeta(aiConfig: AiConfig): SidebarAiStatusMeta {
  const { provider, connectionStatus, lastVerifiedModel, geminiModel, openaiModel, lastErrorMessage } =
    aiConfig;

  if (provider === 'builtin') {
    return {
      prefix: '内置离线引擎',
      suffix: '',
      dotClass: 'bg-[var(--qh-ink-muted)]',
      containerClass:
        'bg-[var(--qh-surface)] border-[var(--qh-border)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-border-strong)] hover:text-[var(--qh-ink)]',
      iconClass: 'text-[var(--qh-ink-muted)]',
      tooltip: '当前使用内置离线引擎，点击前往配置外部 Gemini / OpenAI 大模型',
      statusKey: 'builtin',
    };
  }

  const effectiveStatus = connectionStatus ?? 'untested';
  const providerPrefix =
    provider === 'gemini_api'
      ? 'Gemini'
      : provider === 'gemini_cli'
        ? 'CLI'
        : 'OpenAI';

  if (effectiveStatus === 'connected') {
    const modelLabel =
      provider === 'gemini_api'
        ? `Gemini · ${getShortModelName(lastVerifiedModel || geminiModel)}`
        : provider === 'gemini_cli'
          ? 'CLI'
          : `OpenAI · ${getShortModelName(lastVerifiedModel || openaiModel || 'gpt-4o-mini')}`;
    return {
      prefix: modelLabel,
      suffix: '已连通',
      dotClass: 'bg-[var(--qh-accent)] qh-pulse-dot',
      containerClass:
        'bg-[var(--qh-accent-tint)] border-[var(--qh-accent-border)] text-[var(--qh-accent-ink)] hover:brightness-[0.98]',
      iconClass: 'text-[var(--qh-accent)]',
      tooltip: `已验证连通：${lastVerifiedModel || (provider === 'openai_compatible' ? openaiModel : geminiModel)}，点击管理 AI 设置`,
      statusKey: 'connected',
    };
  }

  if (effectiveStatus === 'error') {
    return {
      prefix: `${providerPrefix} 异常 · 走内置`,
      suffix: '',
      dotClass: 'bg-[var(--qh-danger)]',
      containerClass:
        'bg-[var(--qh-danger-bg)] border-[var(--qh-danger-border)] text-[var(--qh-danger)] hover:brightness-[0.98]',
      iconClass: 'text-[var(--qh-danger)]',
      tooltip: lastErrorMessage
        ? `外部 AI 调用异常（已回退内置）：${lastErrorMessage} — 点击前往排查`
        : '外部 AI 调用异常，当前已回退内置引擎，点击前往设置页排查',
      statusKey: 'error',
    };
  }

  return {
    prefix: `${providerPrefix} · 待验证`,
    suffix: '',
    dotClass: 'bg-[var(--qh-warn)]',
    containerClass:
      'bg-[var(--qh-warn-bg)] border-[var(--qh-warning-border)] text-[var(--qh-warn)] hover:brightness-[0.98]',
    iconClass: 'text-[var(--qh-warn)]',
    tooltip: '配置已变更但尚未通过实测对话验证，点击立即前往设置页验证连通性',
    statusKey: 'untested',
  };
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  onNavigate,
  floatingHudOpen,
  onToggleFloatingHud,
  onOpenQuickstartGuide,
}) => {
  const {
    state,
    isElectron,
    profileMode,
    platform,
    todayKey,
    theme,
    toggleTheme,
    uiDensityMode,
    setUiDensityMode,
    ambientSound,
    setCommandPaletteOpen,
    setFocusStudioOpen,
    isSimulatingDistraction,
    isSettingsLocked,
  } = useStudyStore();

  const [moreToolsOpen, setMoreToolsOpen] = useState(false);

  useEffect(() => {
    setMoreToolsOpen(false);
  }, [uiDensityMode]);

  const isMac =
    platform === 'darwin' ||
    (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform));
  const searchShortcutHint = isMac ? '⌘K' : 'Ctrl+K';

  const navItems = usePrimaryNavItems();

  const supervisionMeta = SUPERVISION_META[state.supervision.level];
  const isDistracted = state.focus.isDistracted || isSimulatingDistraction;

  const todayBreakageCount = (state.breakageLogs || []).filter((log) => {
    try {
      return formatDateKey(new Date(log.timestamp)) === todayKey;
    } catch {
      return log.timestamp.startsWith(todayKey);
    }
  }).length;

  const stageLabel = STAGE_LABEL[state.studentProfile.studyStage || 'foundation'];
  const examCohort = state.studentProfile.examCohort || '28 考研';
  const targetUniv = state.studentProfile.targetUniversity || '南京大学';
  const targetMajor = state.studentProfile.targetMajor || '生物学';
  const isAmbientPlaying = ambientSound !== 'off';
  const aiStatusMeta = useMemo(
    () => getSidebarAiStatusMeta(state.aiConfig),
    [state.aiConfig]
  );

  const [releaseInfo, setReleaseInfo] = useState<ReleaseUpdateInfo | null>(() =>
    getCachedReleaseUpdate()
  );

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeReleaseUpdate((info) => {
      if (!cancelled) {
        setReleaseInfo(info);
      }
    });

    void checkLatestGitHubRelease().then((info) => {
      if (!cancelled) {
        setReleaseInfo(info);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const handleJumpToAiSettings = () => {
    try {
      sessionStorage.setItem('qh_settings_scroll_target', 'ai-engine-settings');
    } catch {
      // Ignore storage restriction in private mode
    }
    onNavigate('settings');
    window.dispatchEvent(
      new CustomEvent('qh:scroll-to-settings-section', {
        detail: { id: 'ai-engine-settings' },
      })
    );
    window.setTimeout(() => {
      document
        .getElementById('ai-engine-settings')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  };

  const handleOpenQuickstartGuide = () => {
    if (onOpenQuickstartGuide) {
      onOpenQuickstartGuide();
      return;
    }
    window.dispatchEvent(new CustomEvent('qh:open-quickstart-guide'));
  };

  const handleOpenInterviewSim = () => {
    window.dispatchEvent(new CustomEvent('qh:open-interview-sim'));
  };

  const handleJumpToUpdateSettings = () => {
    try {
      sessionStorage.setItem('qh_settings_scroll_target', 'app-update-settings');
    } catch {
      // Ignore storage restriction in private mode
    }
    onNavigate('settings');
    window.dispatchEvent(
      new CustomEvent('qh:scroll-to-settings-section', {
        detail: { id: 'app-update-settings' },
      })
    );
    window.setTimeout(() => {
      document
        .getElementById('app-update-settings')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  };

  return (
    <aside
      data-ui-density-mode={uiDensityMode}
      className="hidden md:flex w-[244px] shrink-0 h-full bg-[var(--qh-surface)] border-r border-[var(--qh-border)] flex-col select-none"
    >
      {/* Brand Mark + Theme Toggle */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <QingHeLeafMark size="md" />
          <div className="min-w-0">
            <div className="text-[15.5px] font-semibold tracking-tight text-[var(--qh-ink)] leading-tight">
              青禾学律
            </div>
            <div className="text-[10px] font-medium tracking-[0.09em] text-[var(--qh-ink-muted)] uppercase mt-0.5">
              QingHe StudyOS
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? '切换浅色学术模式' : '切换护眼深林夜间模式'}
          aria-label={theme === 'dark' ? '切换浅色学术模式' : '切换护眼深林夜间模式'}
          className="w-8 h-8 rounded-[9px] flex items-center justify-center border border-[var(--qh-border)] bg-[var(--qh-canvas)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] transition active:scale-[0.96] shrink-0 qh-focus-ring"
        >
          {theme === 'dark' ? (
            <Sun size={16} weight="duotone" />
          ) : (
            <MoonStars size={16} weight="duotone" />
          )}
        </button>
      </div>

      {/* 28 Kaoyan Student Profile Card (Zero Truncation) */}
      <div className="mx-3.5 mb-2.5 px-3 py-2.5 rounded-[12px] bg-[var(--qh-canvas)] border border-[var(--qh-border)] space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            <span className="inline-flex items-center font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#1B7F5C] text-white whitespace-nowrap">
              {examCohort}
            </span>
            <span className="inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border border-[var(--qh-accent-border)] whitespace-nowrap">
              {stageLabel}阶段
            </span>
          </div>
          <span
            data-profile-mode={profileMode}
            title={
              profileMode === 'demo'
                ? '当前处于演示体验档案（含模拟数据），可在顶部条或设置中切回正式零记录档'
                : '当前处于正式备考档案，全部学习记录均来自本人真实学习'
            }
            className={`inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded-full border whitespace-nowrap ${
              profileMode === 'demo'
                ? 'bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] border-[var(--qh-warning-border)]'
                : 'bg-[var(--qh-surface)] text-[var(--qh-accent-ink)] border-[var(--qh-accent-border)]'
            }`}
          >
            {profileMode === 'demo' ? '演示档' : '正式档'}
          </span>
        </div>

        <div className="pt-0.5">
          <div className="text-[12.5px] font-semibold text-[var(--qh-ink)] leading-snug">
            {state.studentProfile.school} · {state.studentProfile.grade}
          </div>
          <div className="text-[11.5px] font-medium text-[var(--qh-ink-secondary)] leading-snug mt-0.5">
            目标：{targetUniv}
            {targetMajor}
          </div>
        </div>

        <div className="pt-1 border-t border-[var(--qh-border)] flex items-center justify-between gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-[var(--qh-ink-secondary)] whitespace-nowrap">
            <Fire size={13} weight="duotone" className="text-[var(--qh-accent)]" />
            <span>
              连续{' '}
              <strong className="font-mono-num text-[var(--qh-ink)]">
                {state.studentProfile.streakDays}
              </strong>{' '}
              天
            </span>
          </span>
          <span className="inline-flex items-center font-mono-num font-semibold text-[var(--qh-accent-ink)] bg-[var(--qh-accent-tint)] px-2 py-0.5 rounded-full whitespace-nowrap">
            自律 {state.studentProfile.disciplineScore}
          </span>
        </div>

        {todayBreakageCount > 0 && (
          <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-[8px] bg-[var(--qh-danger-bg)] border border-[var(--qh-danger-border)] text-[11px] font-semibold text-[var(--qh-danger)]">
            <span className="inline-flex items-center gap-1">
              <WarningOctagon size={13} weight="duotone" />
              <span>今日破戒</span>
            </span>
            <span className="font-mono-num">{todayBreakageCount} 次</span>
          </div>
        )}
      </div>

      {/* Crisp ⌘K / Ctrl+K Global Quick-Search Trigger */}
      <div className="px-3.5 mb-2.5">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] bg-[var(--qh-canvas)] hover:bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] hover:border-[var(--qh-border-strong)] text-[12px] text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)] transition active:scale-[0.99] qh-focus-ring"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <MagnifyingGlass size={14} weight="bold" className="text-[var(--qh-accent)] shrink-0" />
            <span className="truncate">速查公式 / 词汇 / 指令</span>
          </span>
          <kbd className="font-mono-num text-[10.5px] font-semibold px-1.5 py-0.5 rounded-[6px] bg-[var(--qh-surface)] border border-[var(--qh-border)] text-[var(--qh-ink-secondary)] shrink-0">
            {searchShortcutHint}
          </kbd>
        </button>
      </div>

      {/* Primary Navigation (All 6 Routes) */}
      <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto" aria-label="主导航">
        <div className="px-2.5 pb-1 text-[10.5px] font-medium tracking-wider text-[var(--qh-ink-muted)]">
          学律空间
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeRoute === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => onNavigate(item.route)}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-[13.5px] whitespace-nowrap transition-colors duration-75 active:scale-[0.98] qh-focus-ring ${
                isActive
                  ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] font-semibold'
                  : 'text-[var(--qh-ink-secondary)] font-medium hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]'
              }`}
            >
              {isActive && (
                <span
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-[var(--qh-accent)]"
                  aria-hidden="true"
                />
              )}
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon size={17} weight={isActive ? 'duotone' : 'regular'} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`font-mono-num text-[11px] font-semibold px-1.5 py-0.5 rounded-full leading-none shrink-0 ${
                    item.badgeTone === 'warning'
                      ? 'bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] border border-[var(--qh-warning-border)]'
                      : item.badgeTone === 'accent'
                        ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border border-[var(--qh-accent-border)]'
                        : isActive
                          ? 'bg-[var(--qh-surface)] text-[var(--qh-accent-ink)]'
                          : 'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Quick-Status Widget */}
      <div className="p-2.5 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] space-y-1.5">
        {/* Compact Clean Daily vs Full Pro Density Toggle (Outside Primary Nav) */}
        <button
          type="button"
          role="switch"
          aria-checked={uiDensityMode === 'clean'}
          aria-label={
            uiDensityMode === 'clean'
              ? '当前清爽日常模式，点击切回全功能模式'
              : '当前全功能模式，点击切换至清爽日常模式'
          }
          data-testid="sidebar-density-toggle"
          data-density-mode={uiDensityMode}
          onClick={() =>
            setUiDensityMode(uiDensityMode === 'clean' ? 'pro' : 'clean')
          }
          title={
            uiDensityMode === 'clean'
              ? '清爽日常模式：聚焦核心计划、闪卡与刷题，点击切回全功能'
              : '全功能模式：默认展示全部进阶实验室与工具，点击切换清爽日常'
          }
          className="w-full grid grid-cols-2 gap-1 p-0.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] text-[11px] font-semibold transition active:scale-[0.99] qh-focus-ring"
        >
          <span
            className={`inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[7px] whitespace-nowrap transition ${
              uiDensityMode === 'clean'
                ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                : 'text-[var(--qh-ink-secondary)]'
            }`}
          >
            <Leaf
              size={12}
              weight={uiDensityMode === 'clean' ? 'fill' : 'duotone'}
              className="shrink-0"
            />
            <span>清爽日常</span>
          </span>
          <span
            className={`inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[7px] whitespace-nowrap transition ${
              uiDensityMode === 'pro'
                ? 'bg-[var(--qh-surface)] text-[var(--qh-accent-ink)] border border-[var(--qh-accent-border)] shadow-xs'
                : 'text-[var(--qh-ink-secondary)]'
            }`}
          >
            <SquaresFour
              size={12}
              weight={uiDensityMode === 'pro' ? 'fill' : 'duotone'}
              className="shrink-0"
            />
            <span>全功能</span>
          </span>
        </button>

        {/* Ambient Sound Status Indicator -> Opens Focus Studio */}
        <button
          type="button"
          onClick={() => setFocusStudioOpen(true)}
          title="打开沉浸自习室与白噪音控制"
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[9px] border text-[11.5px] font-medium transition active:scale-[0.98] qh-focus-ring ${
            isAmbientPlaying
              ? 'bg-[var(--qh-accent-tint)] border-[var(--qh-accent-border)] text-[var(--qh-accent-ink)]'
              : 'bg-[var(--qh-surface)] border-[var(--qh-border)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-border-strong)] hover:text-[var(--qh-ink)]'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {isAmbientPlaying ? (
              <Waveform size={14} weight="duotone" className="text-[var(--qh-accent)] shrink-0" />
            ) : (
              <SpeakerSlash size={14} weight="regular" className="text-[var(--qh-ink-muted)] shrink-0" />
            )}
            <span className="truncate">{AMBIENT_SHORT_LABEL[ambientSound]}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0 text-[10.5px]">
            {isAmbientPlaying ? (
              <>
                <span className="font-mono-num">{Math.round(state.ambientVolume * 100)}%</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--qh-accent)] qh-pulse-dot" />
              </>
            ) : (
              <span className="text-[var(--qh-ink-muted)]">自习室</span>
            )}
          </span>
        </button>

        {/* Supervision Level Status Badge */}
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          title={
            isSettingsLocked
              ? '专注期防放水锁生效中'
              : '点击查看或切换电脑接管强度'
          }
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[9px] border text-[11.5px] font-medium transition hover:brightness-[0.98] active:scale-[0.98] qh-focus-ring ${
            isDistracted
              ? 'bg-[var(--qh-danger-bg)] text-[var(--qh-danger)] border-[var(--qh-danger-border)]'
              : supervisionMeta.toneClass
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {supervisionMeta.icon === 'lock' ? (
              <LockKey size={14} weight="duotone" className="shrink-0" />
            ) : supervisionMeta.icon === 'shield' ? (
              <ShieldWarning size={14} weight="duotone" className="shrink-0" />
            ) : (
              <Bell size={14} weight="duotone" className="shrink-0" />
            )}
            <span className="truncate">{supervisionMeta.label}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            {isSettingsLocked && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--qh-surface)] text-[var(--qh-accent-ink)]">
                已锁
              </span>
            )}
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isDistracted
                  ? 'bg-[var(--qh-danger)] qh-pulse-dot'
                  : 'bg-[var(--qh-accent)] qh-pulse-dot'
              }`}
            />
          </span>
        </button>

        {/* Honest Verified AI Engine Status */}
        <button
          type="button"
          onClick={handleJumpToAiSettings}
          title={aiStatusMeta.tooltip}
          data-ai-status={aiStatusMeta.statusKey}
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[9px] border text-[11.5px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${aiStatusMeta.containerClass}`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Cpu size={14} weight="duotone" className={`${aiStatusMeta.iconClass} shrink-0`} />
            <span className="truncate">{aiStatusMeta.prefix}</span>
            {aiStatusMeta.suffix && (
              <span className="shrink-0 font-semibold">
                {aiStatusMeta.suffix}
              </span>
            )}
          </span>
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${aiStatusMeta.dotClass}`}
            aria-hidden="true"
          />
        </button>

        {/* Pop-out Floating HUD Button */}
        <button
          type="button"
          onClick={onToggleFloatingHud}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-[10px] text-[12px] font-medium whitespace-nowrap border transition active:scale-[0.98] qh-focus-ring ${
            floatingHudOpen
              ? 'bg-[#1B7F5C] hover:bg-[#15694B] text-white border-[#1B7F5C]'
              : 'bg-[var(--qh-surface)] hover:bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] border-[var(--qh-border)]'
          }`}
        >
          <PictureInPicture
            size={15}
            weight={floatingHudOpen ? 'duotone' : 'regular'}
          />
          <span>{floatingHudOpen ? '收起悬浮督学条' : '呼出悬浮督学条'}</span>
        </button>

        {/* Utility Links: Full Pro preserves all buttons; Clean Daily gently folds low-frequency tools */}
        {uiDensityMode === 'pro' ? (
          <>
            {/* Utility Row: NJU Interview Simulator Cabin + 3-Minute Quickstart Guide */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleOpenInterviewSim}
                title="打开南大生物学 AI 语音复试模拟考官舱"
                data-testid="sidebar-interview-sim-btn"
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-[9px] bg-[var(--qh-accent-tint)] hover:bg-[#1B7F5C] border border-[var(--qh-accent-border)] hover:border-[#1B7F5C] text-[11.5px] font-semibold text-[var(--qh-accent-ink)] hover:text-white whitespace-nowrap transition active:scale-[0.98] qh-focus-ring group"
              >
                <MicrophoneStage
                  size={14}
                  weight="duotone"
                  className="text-[var(--qh-accent)] group-hover:text-white shrink-0 transition"
                />
                <span>南大复试舱</span>
              </button>

              <button
                type="button"
                onClick={handleOpenQuickstartGuide}
                title="新手引导与上手手册（快捷键 ?）"
                data-testid="sidebar-quickstart-guide-btn"
                className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-[9px] bg-[var(--qh-surface)] hover:bg-[var(--qh-accent-tint)] border border-[var(--qh-border)] hover:border-[var(--qh-accent-border)] text-[11.5px] font-medium text-[var(--qh-ink)] hover:text-[var(--qh-accent-ink)] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <span className="flex items-center gap-1 min-w-0">
                  <BookOpenText
                    size={14}
                    weight="duotone"
                    className="text-[var(--qh-accent)] shrink-0"
                  />
                  <span>新手引导</span>
                </span>
                <kbd className="font-mono-num text-[10px] font-semibold px-1 py-0.5 rounded-[5px] bg-[var(--qh-canvas)] border border-[var(--qh-border)] text-[var(--qh-ink-secondary)] leading-none shrink-0">
                  ?
                </kbd>
              </button>
            </div>

            {/* Subtle Standalone Product Showcase Link (Web Edition Only) */}
            {!isElectron && (
              <a
                href="./landing.html"
                target="_blank"
                rel="noopener noreferrer"
                data-testid="sidebar-landing-link"
                title="在新标签页打开青禾学律独立开源产品展示页 (landing.html)"
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1 rounded-[8px] border border-transparent hover:border-[var(--qh-border)] hover:bg-[var(--qh-surface)] text-[11px] font-medium text-[var(--qh-ink-muted)] hover:text-[var(--qh-accent-ink)] transition qh-focus-ring"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <GlobeHemisphereWest
                    size={13}
                    weight="duotone"
                    className="text-[var(--qh-accent)] shrink-0"
                  />
                  <span className="truncate">产品展示页</span>
                </span>
                <ArrowSquareOut size={12} weight="regular" className="shrink-0 opacity-75" />
              </a>
            )}
          </>
        ) : (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={handleOpenQuickstartGuide}
              title="新手引导与上手手册（快捷键 ?）"
              data-testid="sidebar-quickstart-guide-btn"
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[9px] bg-[var(--qh-surface)] hover:bg-[var(--qh-accent-tint)] border border-[var(--qh-border)] hover:border-[var(--qh-accent-border)] text-[11.5px] font-medium text-[var(--qh-ink)] hover:text-[var(--qh-accent-ink)] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <BookOpenText
                  size={14}
                  weight="duotone"
                  className="text-[var(--qh-accent)] shrink-0"
                />
                <span>新手引导</span>
              </span>
              <kbd className="font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded-[5px] bg-[var(--qh-canvas)] border border-[var(--qh-border)] text-[var(--qh-ink-secondary)] leading-none shrink-0">
                ?
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setMoreToolsOpen((v) => !v)}
              aria-expanded={moreToolsOpen}
              data-testid="sidebar-more-tools-toggle"
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] hover:bg-[var(--qh-surface)] hover:border-[var(--qh-accent-border)] text-[11.5px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <SlidersHorizontal
                  size={13}
                  weight="duotone"
                  className="text-[var(--qh-accent)] shrink-0"
                />
                <span className="truncate">
                  {moreToolsOpen ? '收起进阶入口' : '更多进阶入口'}
                </span>
              </span>
              {moreToolsOpen ? (
                <CaretUp size={13} weight="bold" className="shrink-0" />
              ) : (
                <CaretDown size={13} weight="bold" className="shrink-0" />
              )}
            </button>

            {moreToolsOpen && (
              <div
                data-testid="sidebar-more-tools-panel"
                className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] p-1.5 space-y-1"
              >
                <button
                  type="button"
                  onClick={handleOpenInterviewSim}
                  title="打开南大生物学 AI 语音复试模拟考官舱"
                  data-testid="sidebar-interview-sim-btn"
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] bg-[var(--qh-accent-tint)] hover:bg-[#1B7F5C] border border-[var(--qh-accent-border)] hover:border-[#1B7F5C] text-[11.5px] font-semibold text-[var(--qh-accent-ink)] hover:text-white whitespace-nowrap transition active:scale-[0.98] qh-focus-ring group"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <MicrophoneStage
                      size={14}
                      weight="duotone"
                      className="text-[var(--qh-accent)] group-hover:text-white shrink-0 transition"
                    />
                    <span className="truncate">南大复试舱</span>
                  </span>
                  <span className="text-[10px] opacity-80 shrink-0">进阶</span>
                </button>

                {!isElectron && (
                  <a
                    href="./landing.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="sidebar-landing-link"
                    title="在新标签页打开青禾学律独立开源产品展示页 (landing.html)"
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] border border-transparent hover:border-[var(--qh-border)] hover:bg-[var(--qh-surface)] text-[11px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] transition qh-focus-ring"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <GlobeHemisphereWest
                        size={13}
                        weight="duotone"
                        className="text-[var(--qh-accent)] shrink-0"
                      />
                      <span className="truncate">产品展示页</span>
                    </span>
                    <ArrowSquareOut size={12} weight="regular" className="shrink-0 opacity-75" />
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Version Label & Silent GitHub Release Update Pill */}
        <button
          type="button"
          onClick={handleJumpToUpdateSettings}
          title={
            releaseInfo?.hasUpdate
              ? `发现 GitHub 新版本 v${releaseInfo.latestVersion}，点击查看更新说明与下载链接`
              : `当前版本 v${CURRENT_APP_VERSION}，点击前往版本与在线检查更新`
          }
          data-app-version={CURRENT_APP_VERSION}
          data-has-update={releaseInfo?.hasUpdate ? 'true' : 'false'}
          className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-[8px] text-[11px] text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)] hover:bg-[var(--qh-surface)] transition qh-focus-ring"
        >
          <span className="inline-flex items-center gap-1.5 font-mono-num font-medium">
            <GitBranch size={12} weight="duotone" className="text-[var(--qh-accent)] shrink-0" />
            <span>v{CURRENT_APP_VERSION}</span>
          </span>
          {releaseInfo?.hasUpdate ? (
            <span className="inline-flex items-center gap-1 font-mono-num text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border border-[var(--qh-accent-border)] whitespace-nowrap">
              <Sparkle size={10} weight="fill" className="text-[var(--qh-accent)] shrink-0" />
              <span>新版 v{releaseInfo.latestVersion}</span>
            </span>
          ) : (
            <span className="text-[10.5px] text-[var(--qh-ink-muted)] whitespace-nowrap">
              检查更新
            </span>
          )}
        </button>
      </div>
    </aside>
  );
};

/**
 * Compact Mobile Header Bar (< md / < 768px)
 * Provides brand identity, active route context, global quick-search, quickstart guide & theme toggle.
 */
export const MobileTopBar: React.FC<MobileTopBarProps> = ({
  activeRoute,
  onOpenQuickstartGuide,
}) => {
  const {
    profileMode,
    theme,
    toggleTheme,
    uiDensityMode,
    setUiDensityMode,
    setCommandPaletteOpen,
  } = useStudyStore();

  const handleOpenGuide = () => {
    if (onOpenQuickstartGuide) {
      onOpenQuickstartGuide();
      return;
    }
    window.dispatchEvent(new CustomEvent('qh:open-quickstart-guide'));
  };

  return (
    <header
      data-testid="mobile-top-bar"
      className="md:hidden shrink-0 h-[52px] w-full max-w-full px-3.5 bg-[var(--qh-surface)]/95 backdrop-blur-md border-b border-[var(--qh-border)] flex items-center justify-between gap-2 select-none"
    >
      <div className="flex items-center gap-2 min-w-0">
        <QingHeLeafMark size="sm" />
        <div className="min-w-0 flex items-center gap-1.5">
          <span className="text-[14.5px] font-semibold tracking-tight text-[var(--qh-ink)] whitespace-nowrap">
            青禾学律
          </span>
          <span className="text-[11px] text-[var(--qh-ink-muted)] truncate">
            · {ROUTE_SHORT_TITLE[activeRoute]}
          </span>
          {profileMode === 'demo' && (
            <span className="inline-flex items-center text-[9.5px] font-semibold px-1.5 py-0.5 rounded-full border bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] border-[var(--qh-warning-border)] whitespace-nowrap shrink-0">
              演示
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() =>
            setUiDensityMode(uiDensityMode === 'clean' ? 'pro' : 'clean')
          }
          title={
            uiDensityMode === 'clean'
              ? '当前清爽日常模式，点击切回全功能'
              : '当前全功能模式，点击切换清爽日常'
          }
          aria-label={
            uiDensityMode === 'clean'
              ? '切回全功能模式'
              : '切换清爽日常模式'
          }
          data-testid="mobile-density-btn"
          className={`w-8 h-8 rounded-[9px] flex items-center justify-center border transition active:scale-[0.95] qh-focus-ring ${
            uiDensityMode === 'clean'
              ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
              : 'border-[var(--qh-border)] bg-[var(--qh-canvas)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)]'
          }`}
        >
          {uiDensityMode === 'clean' ? (
            <Leaf size={15} weight="duotone" />
          ) : (
            <SquaresFour size={15} weight="duotone" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title="全局速查公式 / 词汇 / 指令"
          aria-label="全局速查"
          data-testid="mobile-search-btn"
          className="w-8 h-8 rounded-[9px] flex items-center justify-center border border-[var(--qh-border)] bg-[var(--qh-canvas)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] transition active:scale-[0.95] qh-focus-ring"
        >
          <MagnifyingGlass size={15} weight="bold" />
        </button>

        <button
          type="button"
          onClick={handleOpenGuide}
          title="打开新手引导"
          aria-label="打开新手引导"
          data-testid="mobile-guide-btn"
          className="w-8 h-8 rounded-[9px] flex items-center justify-center border border-[var(--qh-border)] bg-[var(--qh-canvas)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] transition active:scale-[0.95] qh-focus-ring"
        >
          <BookOpenText size={15} weight="duotone" />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? '切换浅色学术模式' : '切换护眼深林夜间模式'}
          aria-label={theme === 'dark' ? '切换浅色学术模式' : '切换护眼深林夜间模式'}
          data-testid="mobile-theme-btn"
          className="w-8 h-8 rounded-[9px] flex items-center justify-center border border-[var(--qh-border)] bg-[var(--qh-canvas)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-accent-ink)] hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] transition active:scale-[0.95] qh-focus-ring"
        >
          {theme === 'dark' ? (
            <Sun size={15} weight="duotone" />
          ) : (
            <MoonStars size={15} weight="duotone" />
          )}
        </button>
      </div>
    </header>
  );
};

/**
 * Fixed Mobile Bottom Navigation Bar (< md / < 768px)
 * Touch-friendly 6-route navigation bar with safe-area padding and capped live badges.
 */
export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeRoute,
  onNavigate,
}) => {
  const navItems = usePrimaryNavItems();

  return (
    <nav
      aria-label="移动端主导航"
      data-testid="mobile-bottom-nav"
      className="fixed bottom-0 inset-x-0 z-40 md:hidden w-full max-w-full bg-[var(--qh-surface)]/95 backdrop-blur-md border-t border-[var(--qh-border)] shadow-[0_-4px_16px_rgba(20,36,30,0.06)] pb-[env(safe-area-inset-bottom,0px)] select-none"
    >
      <div className="grid grid-cols-6 items-stretch h-[60px] px-1 max-w-full">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeRoute === item.route;
          const badgeValue =
            item.mobileBadge !== undefined && item.mobileBadge > 0
              ? item.mobileBadge > 99
                ? '99+'
                : String(item.mobileBadge)
              : null;

          return (
            <button
              key={item.route}
              type="button"
              onClick={() => onNavigate(item.route)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={item.label}
              data-testid={`mobile-nav-${item.route}`}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-w-0 rounded-[10px] mx-0.5 my-1 transition active:scale-[0.95] qh-focus-ring ${
                isActive
                  ? 'text-[var(--qh-accent-ink)] bg-[var(--qh-accent-tint)]/75 font-semibold'
                  : 'text-[var(--qh-ink-secondary)] font-medium hover:text-[var(--qh-ink)]'
              }`}
            >
              {isActive && (
                <span
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-5 h-[2.5px] rounded-b-full bg-[var(--qh-accent)]"
                  aria-hidden="true"
                />
              )}
              <span className="relative inline-flex items-center justify-center">
                <Icon size={19} weight={isActive ? 'duotone' : 'regular'} />
                {badgeValue && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full font-mono-num text-[9px] font-bold leading-none flex items-center justify-center border ${
                      item.badgeTone === 'warning'
                        ? 'bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] border-[var(--qh-warning-border)]'
                        : 'bg-[#1B7F5C] text-white border-[var(--qh-surface)]'
                    }`}
                  >
                    {badgeValue}
                  </span>
                )}
              </span>
              <span className="text-[10.5px] leading-tight truncate max-w-full px-0.5">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
