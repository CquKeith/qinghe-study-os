import React, { useMemo } from 'react';
import {
  Bell,
  Books,
  Cards,
  ChartLineUp,
  Compass,
  Cpu,
  Exam,
  Fire,
  LockKey,
  MagnifyingGlass,
  MoonStars,
  PictureInPicture,
  ShieldWarning,
  SlidersHorizontal,
  SpeakerSlash,
  Sun,
  WarningOctagon,
  Waveform,
} from '@phosphor-icons/react';
import { formatDateKey } from '../../services/planner';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  ActiveRoute,
  AiProvider,
  AmbientSoundType,
  StudyStage,
  SupervisionLevel,
} from '../../types';

export interface SidebarProps {
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
  floatingHudOpen: boolean;
  onToggleFloatingHud: () => void;
}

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

function getAiEngineLabel(provider: AiProvider, geminiModel: string): string {
  switch (provider) {
    case 'gemini_api':
      return `Gemini · ${geminiModel.replace('gemini-', '')}`;
    case 'gemini_cli':
      return '本机 Gemini CLI';
    case 'openai_compatible':
      return 'OpenAI 兼容引擎';
    case 'builtin':
    default:
      return '内置智能引擎';
  }
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  onNavigate,
  floatingHudOpen,
  onToggleFloatingHud,
}) => {
  const {
    state,
    platform,
    todayKey,
    todayTasks,
    unresolvedMistakes,
    dueFlashcardsByDeck,
    theme,
    toggleTheme,
    ambientSound,
    setCommandPaletteOpen,
    setFocusStudioOpen,
    isSimulatingDistraction,
    isSettingsLocked,
  } = useStudyStore();

  const isMac =
    platform === 'darwin' ||
    (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform));
  const searchShortcutHint = isMac ? '⌘K' : 'Ctrl+K';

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

  const navItems: Array<{
    route: ActiveRoute;
    label: string;
    icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'duotone' }>;
    badge?: number;
    badgeTone?: 'default' | 'accent' | 'warning';
  }> = [
    {
      route: 'dashboard',
      label: '今日督学',
      icon: Compass,
      badge: pendingTodayCount > 0 ? pendingTodayCount : undefined,
      badgeTone: 'default',
    },
    {
      route: 'curriculum',
      label: '课程与资料库',
      icon: Books,
      badge: state.courses.length,
      badgeTone: 'default',
    },
    {
      route: 'flashcards',
      label: '闪卡背词',
      icon: Cards,
      badge: totalDueFlashcards > 0 ? totalDueFlashcards : undefined,
      badgeTone: 'accent',
    },
    {
      route: 'exam',
      label: '测评与错题',
      icon: Exam,
      badge: unresolvedMistakeCount > 0 ? unresolvedMistakeCount : undefined,
      badgeTone: 'warning',
    },
    {
      route: 'analytics',
      label: '学情档案',
      icon: ChartLineUp,
    },
    {
      route: 'settings',
      label: '督学与设置',
      icon: SlidersHorizontal,
    },
  ];

  return (
    <aside className="w-[244px] shrink-0 h-full bg-[var(--qh-surface)] border-r border-[var(--qh-border)] flex flex-col select-none">
      {/* Brand Mark + Theme Toggle */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-[10px] bg-[#1B7F5C] flex items-center justify-center shrink-0 shadow-[0_1px_3px_rgba(27,127,92,0.28)]"
            aria-hidden="true"
          >
            <svg
              width="20"
              height="20"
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
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center font-mono-num text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#1B7F5C] text-white whitespace-nowrap">
            {examCohort}
          </span>
          <span className="inline-flex items-center text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border border-[var(--qh-accent-border)] whitespace-nowrap">
            {stageLabel}阶段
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
              className={`group relative w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] text-[13.5px] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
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
      <div className="p-3 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] space-y-2">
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

        {/* Active AI Engine Status */}
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[9px] bg-[var(--qh-surface)] border border-[var(--qh-border)] text-[11.5px] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-border-strong)] hover:text-[var(--qh-ink)] transition qh-focus-ring"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Cpu size={14} weight="duotone" className="text-[var(--qh-accent)] shrink-0" />
            <span className="truncate">
              {getAiEngineLabel(state.aiConfig.provider, state.aiConfig.geminiModel)}
            </span>
          </span>
          <span className="text-[10.5px] font-medium text-[var(--qh-accent-ink)] shrink-0">
            就绪
          </span>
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
      </div>
    </aside>
  );
};
