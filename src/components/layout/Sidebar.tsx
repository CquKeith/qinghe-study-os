import React from 'react';
import {
  Bell,
  Books,
  Compass,
  Cpu,
  Exam,
  Fire,
  LockKey,
  PictureInPicture,
  ShieldWarning,
  SlidersHorizontal,
  WarningOctagon,
} from '@phosphor-icons/react';
import { formatDateKey } from '../../services/planner';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  ActiveRoute,
  AiProvider,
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
    toneClass: 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]',
    icon: 'lock',
  },
  focus: {
    label: 'Lv.2 专注拦截',
    shortTag: 'Lv.2',
    toneClass: 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]',
    icon: 'shield',
  },
  gentle: {
    label: 'Lv.1 温和提醒',
    shortTag: 'Lv.1',
    toneClass: 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]',
    icon: 'bell',
  },
};

const STAGE_LABEL: Record<StudyStage, string> = {
  foundation: '基础',
  reinforcement: '强化',
  sprint: '冲刺',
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
    todayKey,
    todayTasks,
    unresolvedMistakes,
    isSimulatingDistraction,
    isSettingsLocked,
  } = useStudyStore();

  const pendingTodayCount = todayTasks.filter(
    (t) => t.status !== 'completed' && t.status !== 'skipped'
  ).length;
  const unresolvedMistakeCount = unresolvedMistakes.length;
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

  const navItems: Array<{
    route: ActiveRoute;
    label: string;
    icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'duotone' }>;
    badge?: number;
    badgeTone?: 'default' | 'warning';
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
      label: '考研课程与排期',
      icon: Books,
      badge: state.courses.length,
      badgeTone: 'default',
    },
    {
      route: 'exam',
      label: '测评与错题本',
      icon: Exam,
      badge: unresolvedMistakeCount > 0 ? unresolvedMistakeCount : undefined,
      badgeTone: 'warning',
    },
    {
      route: 'settings',
      label: '督学与 AI 设置',
      icon: SlidersHorizontal,
    },
  ];

  return (
    <aside className="w-[240px] shrink-0 h-full bg-white border-r border-[#DCE5DF] flex flex-col select-none">
      {/* Brand Mark */}
      <div className="px-5 pt-5 pb-4 flex items-center gap-3">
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
          <div className="text-[16px] font-semibold tracking-tight text-[#14241E] leading-tight">
            青禾学律
          </div>
          <div className="text-[10px] font-medium tracking-[0.09em] text-[#7C8F87] uppercase mt-0.5">
            QingHe StudyOS
          </div>
        </div>
      </div>

      {/* 28 Kaoyan Student Profile Card (Zero Truncation) */}
      <div className="mx-3.5 mb-4 px-3 py-2.5 rounded-[12px] bg-[#F7F9F7] border border-[#DCE5DF] space-y-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center font-mono-num text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#1B7F5C] text-white whitespace-nowrap">
            {examCohort}
          </span>
          <span className="inline-flex items-center text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9] whitespace-nowrap">
            {stageLabel}阶段
          </span>
        </div>

        <div className="pt-0.5">
          <div className="text-[12.5px] font-semibold text-[#14241E] leading-snug">
            {state.studentProfile.school} · {state.studentProfile.grade}
          </div>
          <div className="text-[11.5px] font-medium text-[#52665E] leading-snug mt-0.5">
            目标：{targetUniv}
            {targetMajor}
          </div>
        </div>

        <div className="pt-1 border-t border-[#E4EDE7] flex items-center justify-between gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-[#52665E] whitespace-nowrap">
            <Fire size={13} weight="duotone" className="text-[#1B7F5C]" />
            <span>
              连续{' '}
              <strong className="font-mono-num text-[#14241E]">
                {state.studentProfile.streakDays}
              </strong>{' '}
              天
            </span>
          </span>
          <span className="inline-flex items-center font-mono-num font-semibold text-[#15694B] bg-[#E7F4EE] px-2 py-0.5 rounded-full whitespace-nowrap">
            自律 {state.studentProfile.disciplineScore}
          </span>
        </div>

        {todayBreakageCount > 0 && (
          <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-[8px] bg-[#FCECEC] border border-[#F3BEBE] text-[11px] font-semibold text-[#B32626]">
            <span className="inline-flex items-center gap-1">
              <WarningOctagon size={13} weight="duotone" />
              <span>今日破戒</span>
            </span>
            <span className="font-mono-num">{todayBreakageCount} 次</span>
          </div>
        )}
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 px-3 space-y-1 overflow-y-auto" aria-label="主导航">
        <div className="px-2.5 pb-1.5 text-[11px] font-medium tracking-wider text-[#7C8F87]">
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
              className={`group relative w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[10px] text-[13.5px] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring ${
                isActive
                  ? 'bg-[#E7F4EE] text-[#15694B] font-semibold'
                  : 'text-[#52665E] font-medium hover:bg-[#EFF4F0] hover:text-[#14241E]'
              }`}
            >
              {isActive && (
                <span
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-[#1B7F5C]"
                  aria-hidden="true"
                />
              )}
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon size={18} weight={isActive ? 'duotone' : 'regular'} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className={`font-mono-num text-[11px] font-semibold px-1.5 py-0.5 rounded-full leading-none shrink-0 ${
                    item.badgeTone === 'warning'
                      ? 'bg-[#FEF6E7] text-[#9A5507] border border-[#F2D6A2]'
                      : isActive
                        ? 'bg-white/90 text-[#15694B]'
                        : 'bg-[#EFF4F0] text-[#52665E]'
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
      <div className="p-3.5 border-t border-[#DCE5DF] bg-[#FAFDFB] space-y-2.5">
        {/* Supervision Level Status Badge */}
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          title={
            isSettingsLocked
              ? '专注期防放水锁生效中'
              : '点击查看或切换电脑接管强度'
          }
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] border text-[12px] font-medium transition hover:brightness-[0.98] active:scale-[0.98] qh-focus-ring ${
            isDistracted
              ? 'bg-[#FCECEC] text-[#B32626] border-[#F3BEBE]'
              : supervisionMeta.toneClass
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {supervisionMeta.icon === 'lock' ? (
              <LockKey size={15} weight="duotone" className="shrink-0" />
            ) : supervisionMeta.icon === 'shield' ? (
              <ShieldWarning size={15} weight="duotone" className="shrink-0" />
            ) : (
              <Bell size={15} weight="duotone" className="shrink-0" />
            )}
            <span className="truncate">{supervisionMeta.label}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 shrink-0">
            {isSettingsLocked && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/80 text-[#15694B]">
                已锁
              </span>
            )}
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isDistracted
                  ? 'bg-[#C43131] qh-pulse-dot'
                  : 'bg-[#1B7F5C] qh-pulse-dot'
              }`}
            />
          </span>
        </button>

        {/* Active AI Engine Status */}
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[10px] bg-white border border-[#DCE5DF] text-[11.5px] text-[#52665E] hover:border-[#C6D4CB] hover:text-[#14241E] transition qh-focus-ring"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Cpu size={14} weight="duotone" className="text-[#1B7F5C] shrink-0" />
            <span className="truncate">
              {getAiEngineLabel(state.aiConfig.provider, state.aiConfig.geminiModel)}
            </span>
          </span>
          <span className="text-[10.5px] font-medium text-[#15694B] shrink-0">
            就绪
          </span>
        </button>

        {/* Pop-out Floating HUD Button */}
        <button
          type="button"
          onClick={onToggleFloatingHud}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-[10px] text-[12.5px] font-medium whitespace-nowrap border transition active:scale-[0.98] qh-focus-ring ${
            floatingHudOpen
              ? 'bg-[#1B7F5C] hover:bg-[#15694B] text-white border-[#1B7F5C]'
              : 'bg-white hover:bg-[#EFF4F0] text-[#14241E] border-[#DCE5DF]'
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
