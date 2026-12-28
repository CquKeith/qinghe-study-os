import React from 'react';
import {
  ArrowRight,
  ArrowsClockwise,
  Brain,
  Cards,
  CaretRight,
  Clock,
  Exam,
  Headphones,
  SkipForward,
  Sparkle,
  Target,
  Timer,
} from '@phosphor-icons/react';
import type { FocusSessionState, StudyStage } from '../../../types';
import { MathText } from '../../common/MathText';
import { formatHMS, formatMMSS, STAGE_OPTIONS } from './dashboardHelpers';
import type { DashboardNavigateFn, NextBestActionItem } from './types';

export interface MinimalFocusModePanelProps {
  examCountdownDays: number;
  remainingTodaySeconds: number;
  targetUniv: string;
  targetMajor: string;
  currentStage: StudyStage;
  primaryNextAction: NextBestActionItem | undefined;
  nextBestActionsCount: number;
  safeActionIndex: number;
  focus: FocusSessionState;
  focusRemainingSeconds: number;
  focusProgressPct: number;
  focusBlockMinutes: number;
  onLaunchNextBestFocus: () => void;
  onStartMemoryRescueDrill: () => void;
  onNavigate: DashboardNavigateFn;
  onCompleteAndQuiz: (taskId?: string) => void;
  onCycleNextAction: () => void;
  onSkipCurrentAction: () => void;
  onSwitchToFullMode: () => void;
}

export const MinimalFocusModePanel: React.FC<MinimalFocusModePanelProps> = ({
  examCountdownDays,
  remainingTodaySeconds,
  targetUniv,
  targetMajor,
  currentStage,
  primaryNextAction,
  nextBestActionsCount,
  safeActionIndex,
  focus,
  focusRemainingSeconds,
  focusProgressPct,
  focusBlockMinutes,
  onLaunchNextBestFocus,
  onStartMemoryRescueDrill,
  onNavigate,
  onCompleteAndQuiz,
  onCycleNextAction,
  onSkipCurrentAction,
  onSwitchToFullMode,
}) => {
  return (
    <section
      aria-label="极简开工唯一优先行动"
      className="mx-auto max-w-[820px] pt-2 pb-6"
    >
      <div className="qh-card relative overflow-hidden p-7 sm:p-10">
        {/* Subtle top botanical accent rule */}
        <div
          className="absolute inset-x-0 top-0 h-[3px] bg-[var(--qh-accent)]"
          aria-hidden="true"
        />

        {/* Live Countdown Pill Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1 text-[12px] font-semibold text-[var(--qh-accent-ink)]">
              <Target size={14} weight="duotone" className="text-[var(--qh-accent)]" />
              <span>28 考研倒计时</span>
              <strong className="font-mono-num text-[13px]">{examCountdownDays}</strong>
              <span>天</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-1 font-mono-num text-[12px] font-medium text-[var(--qh-ink-secondary)]">
              <Clock size={13} weight="duotone" className="text-[var(--qh-accent)]" />
              <span>今日剩余 {formatHMS(remainingTodaySeconds)}</span>
            </span>
          </div>

          <span className="font-mono-num text-[11.5px] font-medium text-[var(--qh-ink-muted)]">
            {targetUniv} · {targetMajor} ·{' '}
            {STAGE_OPTIONS.find((s) => s.key === currentStage)?.label ?? '基础'}阶段
          </span>
        </div>

        {/* Single Next Best Action Content */}
        {primaryNextAction && (
          <div className="mt-8 space-y-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--qh-accent)] px-2.5 py-0.5 text-[11.5px] font-semibold text-white">
                  <Sparkle size={12} weight="fill" />
                  <span>{primaryNextAction.priorityBadge}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--qh-ink)]">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: primaryNextAction.subjectColor || '#1B7F5C',
                    }}
                  />
                  <span>{primaryNextAction.subject}</span>
                </span>
                <span className="inline-flex items-center gap-1 font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--qh-ink-secondary)]">
                  <Timer size={12} weight="duotone" className="text-[var(--qh-accent)]" />
                  <span>预计 {primaryNextAction.estimatedMinutes} 分钟</span>
                </span>
              </div>

              <h2 className="text-[24px] sm:text-[28px] font-semibold leading-snug tracking-tight text-[var(--qh-ink)]">
                <MathText text={primaryNextAction.title} />
              </h2>

              <p className="text-[14px] font-medium text-[var(--qh-ink-secondary)]">
                <MathText text={primaryNextAction.goal} />
              </p>
            </div>

            {/* Rationale Callout */}
            <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-4 py-3.5 text-[13px] leading-relaxed text-[var(--qh-ink-secondary)]">
              <span className="font-semibold text-[var(--qh-ink)]">为什么此刻先做这件事：</span>
              <MathText text={primaryNextAction.rationale} />
            </div>

            {/* Live Focus Progress Bar if a focus timer is already active */}
            {focus.isActive && (
              <div className="rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-4 py-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--qh-accent-ink)]">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        focus.isPaused
                          ? 'bg-[#B4690E]'
                          : 'bg-[var(--qh-accent)] qh-pulse-dot'
                      }`}
                    />
                    <span>
                      {focus.isPaused ? '专注计时已暂停' : '当前专注计时中'}
                    </span>
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--qh-ink)]">
                    剩余 {formatMMSS(focusRemainingSeconds)} · 已专注{' '}
                    {formatMMSS(focus.elapsedSeconds)} / {focus.targetMinutes}m
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-surface)]">
                  <div
                    className="h-full rounded-full bg-[var(--qh-accent)] transition-all duration-300"
                    style={{ width: `${Math.max(3, focusProgressPct)}%` }}
                  />
                </div>
              </div>
            )}

            {/* ONE Primary CTA */}
            <div className="pt-2 flex flex-col items-stretch sm:items-start gap-4">
              <button
                type="button"
                onClick={onLaunchNextBestFocus}
                className="inline-flex items-center justify-center gap-2.5 rounded-[12px] bg-[#1B7F5C] hover:bg-[#15694B] px-7 py-3.5 text-[15px] font-semibold text-white shadow-[0_6px_20px_-6px_rgba(27,127,92,0.45)] transition active:scale-[0.985] qh-focus-ring"
              >
                <Headphones size={19} weight="duotone" />
                <span>
                  {primaryNextAction.kind === 'active_focus'
                    ? focus.isPaused
                      ? `继续 ${focusBlockMinutes} 分钟沉浸专注`
                      : '进入沉浸自习室（计时中）'
                    : `立即开始 ${focusBlockMinutes} 分钟沉浸专注`}
                </span>
                <ArrowRight size={16} weight="bold" />
              </button>

              {/* Subtle Secondary Controls */}
              <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                {primaryNextAction.kind === 'memory_rescue' && (
                  <button
                    type="button"
                    onClick={onStartMemoryRescueDrill}
                    className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3 py-1.5 font-semibold text-[#9A5507] transition hover:opacity-90 qh-focus-ring"
                  >
                    <Brain size={14} weight="duotone" />
                    <span>直接 3 分钟遗忘抢救</span>
                  </button>
                )}

                {primaryNextAction.kind === 'morning_vocab' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('flashcards')}
                    className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1.5 font-semibold text-[var(--qh-accent-ink)] transition hover:opacity-90 qh-focus-ring"
                  >
                    <Cards size={14} weight="duotone" />
                    <span>直接前往闪卡背词台</span>
                  </button>
                )}

                {primaryNextAction.kind === 'pending_task' && primaryNextAction.taskId && (
                  <button
                    type="button"
                    onClick={() => onCompleteAndQuiz(primaryNextAction.taskId)}
                    className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-ink)] qh-focus-ring"
                  >
                    <Exam size={14} weight="duotone" />
                    <span>直接随堂验收</span>
                  </button>
                )}

                {nextBestActionsCount > 1 && (
                  <button
                    type="button"
                    onClick={onCycleNextAction}
                    className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 font-medium text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)] qh-focus-ring"
                  >
                    <ArrowsClockwise size={13} />
                    <span>
                      换一个建议（{safeActionIndex + 1}/{nextBestActionsCount}）
                    </span>
                  </button>
                )}

                {primaryNextAction.kind === 'pending_task' && (
                  <button
                    type="button"
                    onClick={onSkipCurrentAction}
                    className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 font-medium text-[var(--qh-ink-muted)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)] qh-focus-ring"
                  >
                    <SkipForward size={13} />
                    <span>暂时跳过此任务</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onSwitchToFullMode}
                  className="inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1.5 font-medium text-[var(--qh-ink-muted)] transition hover:text-[var(--qh-accent-ink)] qh-focus-ring"
                >
                  <span>查看全局作战台</span>
                  <CaretRight size={13} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
