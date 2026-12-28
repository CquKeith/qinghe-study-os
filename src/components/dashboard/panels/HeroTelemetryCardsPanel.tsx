import React from 'react';
import {
  CheckCircle,
  Clock,
  Target,
  Warning,
} from '@phosphor-icons/react';
import type { StudyStage, WorkloadMetrics } from '../../../types';
import { formatHMS, STAGE_OPTIONS } from './dashboardHelpers';

export interface HeroTelemetryCardsPanelProps {
  examTargetDate: string;
  examCountdownDays: number;
  targetUniv: string;
  targetMajor: string;
  todayKey: string;
  currentStage: StudyStage;
  onSetStudyStage: (stage: StudyStage) => void;
  remainingTodaySeconds: number;
  todayWorkload: WorkloadMetrics;
  disciplineScore: number;
  completedTodayCount: number;
  todayTasksCount: number;
  overdueTasksCount: number;
  unresolvedMistakesCount: number;
  onOpenRecovery: () => void;
}

export const HeroTelemetryCardsPanel: React.FC<HeroTelemetryCardsPanelProps> = ({
  examTargetDate,
  examCountdownDays,
  targetUniv,
  targetMajor,
  todayKey,
  currentStage,
  onSetStudyStage,
  remainingTodaySeconds,
  todayWorkload,
  disciplineScore,
  completedTodayCount,
  todayTasksCount,
  overdueTasksCount,
  unresolvedMistakesCount,
  onOpenRecovery,
}) => {
  const budgetProgressPct = Math.min(
    100,
    Math.round(
      (todayWorkload.completedMinutes /
        Math.max(1, todayWorkload.budgetMinutes)) *
        100
    )
  );

  return (
    <section
      className="grid grid-cols-1 md:grid-cols-12 gap-4"
      aria-label="28 考研初试倒计时与今日节奏指标"
    >
      {/* 1. HERO: 28 Kaoyan Countdown + Stage Switcher */}
      <div className="md:col-span-5 qh-card border-l-[3px] border-l-[#1B7F5C] p-4 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#15694B]">
            <Target size={15} weight="duotone" className="text-[#1B7F5C]" />
            <span>28 考研初试倒计时</span>
          </span>
          <span className="text-[11px] font-mono-num font-medium text-[#52665E] bg-[#F7F9F7] border border-[#DCE5DF] px-2 py-0.5 rounded-full">
            初试 {examTargetDate}
          </span>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono-num text-[30px] font-semibold text-[#1B7F5C] leading-none tracking-tight">
              {examCountdownDays}{' '}
              <span className="text-[15px] font-medium text-[#14241E]">天</span>
            </div>
            <div className="mt-1.5 text-[12px] text-[#52665E]">
              目标：{targetUniv} · {targetMajor} |{' '}
              {todayKey >= '2026-12-26'
                ? '备考正式启程 · 每日稳步推进'
                : '明日正式起跑'}
            </div>
          </div>

          {/* Interactive Foundation / Reinforcement / Sprint Stage Switcher */}
          <div
            className="flex items-center gap-1 p-1 rounded-[10px] bg-[#EFF4F0] border border-[#DCE5DF] shrink-0"
            role="radiogroup"
            aria-label="考研备考阶段切换"
          >
            {STAGE_OPTIONS.map((opt) => {
              const active = currentStage === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={opt.hint}
                  onClick={() => onSetStudyStage(opt.key)}
                  className={`px-2.5 py-1 rounded-[7px] text-[12px] font-medium whitespace-nowrap transition qh-focus-ring ${
                    active
                      ? 'bg-[#1B7F5C] text-white shadow-[0_1px_2px_rgba(20,36,30,0.12)]'
                      : 'text-[#52665E] hover:text-[#14241E]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Live Ticking Today Remaining Usable Time */}
      <div className="md:col-span-4 qh-card p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#52665E]">
            <Clock size={15} weight="duotone" className="text-[#1B7F5C]" />
            <span>今日剩余可用时间</span>
          </span>
          <span className="text-[11px] font-mono-num text-[#7C8F87]">
            至 23:59:59
          </span>
        </div>

        <div className="mt-2 font-mono-num text-[26px] font-semibold tracking-tight text-[#14241E] leading-none">
          {formatHMS(remainingTodaySeconds)}
        </div>

        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11.5px] text-[#52665E]">
            <span>
              学习预算{' '}
              <strong className="font-mono-num text-[#14241E]">
                {todayWorkload.completedMinutes}
              </strong>{' '}
              / {todayWorkload.budgetMinutes} 分钟
            </span>
            <span className="font-mono-num font-semibold text-[#15694B]">
              {budgetProgressPct}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[#EFF4F0] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1B7F5C] transition-all duration-300"
              style={{ width: `${budgetProgressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* 3. Today Progress & Discipline Score */}
      <div className="md:col-span-3 qh-card p-4 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#52665E]">
            <CheckCircle size={15} weight="duotone" className="text-[#1B7F5C]" />
            <span>今日学律进度</span>
          </span>
          <span className="font-mono-num text-[11.5px] font-semibold px-2 py-0.5 rounded-full bg-[#E7F4EE] text-[#15694B] border border-[#B9DEC9]">
            自律 {disciplineScore}
          </span>
        </div>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="font-mono-num text-[26px] font-semibold text-[#14241E] leading-none">
            {completedTodayCount} / {todayTasksCount}
          </span>
          <span className="text-[12px] text-[#52665E]">项已完成</span>
        </div>

        <div className="mt-3 flex items-center justify-between text-[11.5px] gap-2">
          {overdueTasksCount > 0 ? (
            <button
              type="button"
              onClick={onOpenRecovery}
              className="inline-flex items-center gap-1 text-[#9A5507] hover:underline font-medium truncate"
            >
              <Warning size={13} weight="duotone" className="shrink-0" />
              <span className="truncate">{overdueTasksCount} 项逾期重排</span>
            </button>
          ) : (
            <span className="text-[#52665E] truncate">
              负荷{' '}
              <strong className="font-mono-num text-[#14241E]">
                {todayWorkload.utilizationPct}%
              </strong>
            </span>
          )}
          <span className="font-mono-num text-[#7C8F87] shrink-0">
            {unresolvedMistakesCount} 道错题
          </span>
        </div>
      </div>
    </section>
  );
};
