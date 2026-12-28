import React, { useMemo } from 'react';
import {
  Desktop,
  LockKey,
  MonitorPlay,
  ShieldCheck,
  ShieldWarning,
  Warning,
  WarningOctagon,
} from '@phosphor-icons/react';
import { formatDateKey } from '../../../services/planner';
import {
  DEFAULT_STUDY_TITLE_WHITELIST,
  type BreakageLog,
  type DailyStat,
  type FocusSessionState,
  type SupervisionConfig,
} from '../../../types';
import {
  getClassificationBadge,
  SUPERVISION_LEVEL_OPTIONS,
  SUPERVISION_RANK,
  SUPERVISION_SHORT_NAME,
} from './dashboardHelpers';

export interface SupervisionTakeoverCardPanelProps {
  isElectron: boolean;
  osShortLabel: string;
  supervision: SupervisionConfig;
  focus: FocusSessionState;
  breakageLogs: BreakageLog[];
  dailyStats: DailyStat[];
  todayHeatmapFocusMinutes: number;
  todayKey: string;
  isSimulatingDistraction: boolean;
  isSettingsLocked: boolean;
  onUpdateSettings: (patch: Partial<SupervisionConfig>) => void;
  onJumpToSupervisionSettings: () => void;
  onSimulateDistraction: (appName?: string, windowTitle?: string) => void;
  onSimulateBilibiliStudyAllowed: () => void;
  onCancelSimulatedDistraction: () => void;
  onTriggerExamLock: (
    reason?: string,
    appName?: string,
    windowTitle?: string
  ) => void;
}

export const SupervisionTakeoverCardPanel: React.FC<
  SupervisionTakeoverCardPanelProps
> = ({
  isElectron,
  osShortLabel,
  supervision,
  focus,
  breakageLogs,
  dailyStats,
  todayHeatmapFocusMinutes,
  todayKey,
  isSimulatingDistraction,
  isSettingsLocked,
  onUpdateSettings,
  onJumpToSupervisionSettings,
  onSimulateDistraction,
  onSimulateBilibiliStudyAllowed,
  onCancelSimulatedDistraction,
  onTriggerExamLock,
}) => {
  const todayBreakageCount = useMemo(() => {
    return (breakageLogs || []).filter((log) => {
      try {
        return formatDateKey(new Date(log.timestamp)) === todayKey;
      } catch {
        return log.timestamp.startsWith(todayKey);
      }
    }).length;
  }, [breakageLogs, todayKey]);

  const todayStat = useMemo(
    () => dailyStats.find((d) => d.date === todayKey),
    [dailyStats, todayKey]
  );

  const activeWindow = focus.lastActiveWindow;
  const windowClassBadge = getClassificationBadge(
    activeWindow?.classification || 'whitelist'
  );
  const isDistracted = focus.isDistracted || isSimulatingDistraction;
  const graceSeconds = Math.max(10, supervision.distractionGraceSeconds);
  const studyTitleWhitelistCount = (
    supervision.studyTitleWhitelist ?? DEFAULT_STUDY_TITLE_WHITELIST
  ).length;
  const distractionPct = Math.min(
    100,
    Math.round((focus.distractionStreakSeconds / graceSeconds) * 100)
  );

  return (
    <section className="qh-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isDistracted ? (
            <ShieldWarning
              size={19}
              weight="duotone"
              className="text-[#C43131] shrink-0"
            />
          ) : (
            <ShieldCheck
              size={19}
              weight="duotone"
              className="text-[#1B7F5C] shrink-0"
            />
          )}
          <h2 className="text-[15px] font-semibold text-[#14241E] truncate">
            {osShortLabel} 强自律接管卡
          </h2>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${
            isDistracted
              ? 'bg-[#FCECEC] text-[#B32626] border-[#F3BEBE]'
              : 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isDistracted
                ? 'bg-[#C43131] qh-pulse-dot'
                : 'bg-[#1B7F5C] qh-pulse-dot'
            }`}
          />
          <span>{isDistracted ? '分心告警' : '监护运行中'}</span>
        </span>
      </div>

      {/* Key Discipline Badges: Lv.3 · 30s 严管, 防反悔锁, 今日破戒次数 */}
      <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-semibold text-[#14241E] font-mono-num">
            {SUPERVISION_SHORT_NAME[supervision.level]} ·{' '}
            {supervision.distractionGraceSeconds}s 严管
          </span>
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-mono-num font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
              todayBreakageCount > 0
                ? 'bg-[#FCECEC] text-[#B32626] border-[#F3BEBE]'
                : 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
            }`}
          >
            {todayBreakageCount > 0 && (
              <WarningOctagon size={12} weight="duotone" />
            )}
            <span>今日破戒 {todayBreakageCount} 次</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <span
            className={`inline-flex items-center gap-1 font-medium px-2 py-0.5 rounded-full border whitespace-nowrap ${
              isSettingsLocked
                ? 'bg-[#FEF6E7] text-[#9A5507] border-[#F2D6A2]'
                : supervision.strictLockDuringFocus
                  ? 'bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9]'
                  : 'bg-[#EFF4F0] text-[#52665E] border-[#DCE5DF]'
            }`}
          >
            <LockKey size={12} weight="duotone" />
            <span>
              专注期防反悔锁：
              {isSettingsLocked
                ? '已锁定'
                : supervision.strictLockDuringFocus
                  ? '已开启'
                  : '未开启'}
            </span>
          </span>
          <button
            type="button"
            onClick={onJumpToSupervisionSettings}
            className="text-[#15694B] hover:underline font-medium whitespace-nowrap"
          >
            规则设置
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-[#E7F4EE] text-[#15694B] border-[#B9DEC9] whitespace-nowrap">
            <MonitorPlay size={12} weight="duotone" className="shrink-0" />
            <span className="font-mono-num">
              B站网课白名单已启用 ({studyTitleWhitelistCount} 词)
            </span>
          </span>
        </div>
      </div>

      {/* Enforcement Level Selector Pill (Guards downgrade when settings locked) */}
      <div>
        <div className="flex items-center justify-between text-[11.5px] text-[#52665E] mb-1.5">
          <span>接管档位快捷切换</span>
          {isSettingsLocked && (
            <span className="text-[11px] font-medium text-[#9A5507]">
              专注中不可降档
            </span>
          )}
        </div>
        <div
          className="flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 rounded-[10px] bg-[#EFF4F0] border border-[#DCE5DF]"
          role="radiogroup"
          aria-label="电脑接管强度快捷切换"
        >
          {SUPERVISION_LEVEL_OPTIONS.map((opt) => {
            const selected = supervision.level === opt.level;
            const lockedDowngrade =
              isSettingsLocked &&
              SUPERVISION_RANK[opt.level] < SUPERVISION_RANK[supervision.level];
            return (
              <button
                key={opt.level}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={lockedDowngrade}
                title={
                  lockedDowngrade
                    ? '专注期防放水锁生效中，完成后方可调低强度'
                    : undefined
                }
                onClick={() => onUpdateSettings({ level: opt.level })}
                className={`${
                  opt.level === 'exam_lock' ? 'flex-[1.45]' : 'flex-1'
                } px-2 py-1.5 rounded-[8px] text-[11.5px] font-medium whitespace-nowrap transition text-center ${
                  selected
                    ? 'bg-[#1B7F5C] text-white shadow-[0_1px_2px_rgba(20,36,30,0.12)]'
                    : lockedDowngrade
                      ? 'text-[#9BAEA6] opacity-60 cursor-not-allowed'
                      : 'text-[#52665E] hover:text-[#14241E]'
                }`}
              >
                {opt.short}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Active Window Telemetry */}
      <div
        className={`rounded-[12px] border p-3.5 transition ${
          isDistracted
            ? 'bg-[#FCECEC]/75 border-[#F3BEBE]'
            : 'bg-[#F7F9F7] border-[#DCE5DF]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-[11.5px]">
          <span className="inline-flex items-center gap-1.5 text-[#52665E] font-medium">
            <Desktop size={14} weight="duotone" />
            <span>
              {isElectron
                ? `${osShortLabel} 前台窗口遥测`
                : '前台监控（演示遥测）'}
            </span>
          </span>
          <span
            className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${windowClassBadge.className}`}
          >
            {windowClassBadge.label}
          </span>
        </div>

        <div className="mt-2 text-[13.5px] font-semibold text-[#14241E] truncate">
          {activeWindow?.appName || 'QingHe StudyOS'}
        </div>
        <div className="text-[11.5px] text-[#52665E] truncate mt-0.5">
          {activeWindow?.windowTitle || '青禾学律 · 28考研督学工作台'}
        </div>

        {!isDistracted &&
          activeWindow?.classification === 'whitelist' &&
          (activeWindow.matchedStudyKeyword || activeWindow.reason) && (
            <div className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-[8px] border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-1 text-[11px] font-semibold text-[#15694B]">
              <MonitorPlay size={12} weight="duotone" className="shrink-0" />
              <span className="truncate">
                {activeWindow.reason ||
                  `网课白名单放行（命中「${activeWindow.matchedStudyKeyword}」）`}
              </span>
            </div>
          )}

        {/* Visible Warning Countdown Bar during Distraction / Demo */}
        {isDistracted && (
          <div className="mt-3 pt-2.5 border-t border-[#F3BEBE] space-y-1.5">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="font-mono-num font-semibold text-[#B32626]">
                宽限倒计时：{focus.distractionStreakSeconds}s / {graceSeconds}s
              </span>
              <button
                type="button"
                onClick={onCancelSimulatedDistraction}
                className="text-[11px] font-medium text-[#15694B] hover:underline whitespace-nowrap"
              >
                切回学习
              </button>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white overflow-hidden">
              <div
                className="h-full bg-[#C43131] rounded-full transition-all duration-300"
                style={{ width: `${Math.max(10, distractionPct)}%` }}
              />
            </div>
            <div className="text-[11px] text-[#9A2525]">
              满额将自动执行：
              {supervision.level === 'exam_lock'
                ? `Lv.3 全屏随堂考解锁（≥${supervision.passThreshold}%）`
                : supervision.level === 'focus'
                  ? 'Lv.2 自动最小化并扣自律分'
                  : 'Lv.1 桌面温和督学提醒'}
            </div>
          </div>
        )}
      </div>

      {/* Today's Focus vs Distraction KPI Split */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[10px] bg-[#F7F9F7] border border-[#DCE5DF] px-3 py-2.5">
          <div className="text-[11.5px] text-[#52665E]">今日专注</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="font-mono-num text-[20px] font-semibold text-[#1B7F5C] leading-none">
              {todayStat?.focusMinutes ?? todayHeatmapFocusMinutes}
            </span>
            <span className="text-[11.5px] text-[#52665E]">分钟</span>
          </div>
        </div>
        <div className="rounded-[10px] bg-[#F7F9F7] border border-[#DCE5DF] px-3 py-2.5">
          <div className="text-[11.5px] text-[#52665E]">今日摸鱼</div>
          <div className="mt-1 flex items-baseline gap-1">
            <span
              className={`font-mono-num text-[20px] font-semibold leading-none ${
                (todayStat?.distractionMinutes ?? 0) > 15
                  ? 'text-[#C43131]'
                  : (todayStat?.distractionMinutes ?? 0) > 0
                    ? 'text-[#B4690E]'
                    : 'text-[#14241E]'
              }`}
            >
              {todayStat?.distractionMinutes ?? 0}
            </span>
            <span className="text-[11.5px] text-[#52665E]">
              分钟（{todayStat?.distractionCount ?? 0}次）
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Demo Triggers */}
      <div className="space-y-2 pt-1">
        <button
          type="button"
          onClick={() => {
            if (isSimulatingDistraction) {
              onCancelSimulatedDistraction();
            } else {
              onSimulateDistraction(
                'Steam / Bilibili',
                'Steam 客户端 · 哔哩哔哩 (bilibili.com) 娱乐推荐'
              );
            }
          }}
          className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] hover:bg-[#FDECC8] text-[#9A5507] text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
        >
          <Warning size={16} weight="duotone" />
          <span>
            {isSimulatingDistraction
              ? '摸鱼告警倒计时中（点此取消）'
              : '模拟检测到摸鱼 (Steam/B站)'}
          </span>
        </button>

        <button
          type="button"
          onClick={onSimulateBilibiliStudyAllowed}
          className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE] hover:bg-[#D9EFE4] text-[#15694B] text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
        >
          <MonitorPlay size={16} weight="duotone" />
          <span>模拟 B站听高数课 (白名单放行)</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onTriggerExamLock(
              '主动体验 Lv.3 随堂考锁屏：请现场完成 28 考研核心随堂测验达标解锁',
              '随堂考锁屏演练',
              `青禾学律 · ${osShortLabel} 强制考评锁屏模式`
            )
          }
          className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC] hover:bg-[#F9DADA] text-[#B32626] text-[13px] font-medium whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
        >
          <LockKey size={16} weight="duotone" />
          <span>立即体验随堂考锁屏</span>
        </button>
      </div>
    </section>
  );
};
