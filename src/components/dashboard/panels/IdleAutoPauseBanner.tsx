import React from 'react';
import { ClockCountdown, Play } from '@phosphor-icons/react';
import { formatIdleDuration } from './dashboardHelpers';

export interface IdleAutoPauseBannerProps {
  systemIdleSeconds: number;
  idlePauseMinutes: number | undefined;
  onResumeFromIdlePause: () => void;
}

export const IdleAutoPauseBanner: React.FC<IdleAutoPauseBannerProps> = ({
  systemIdleSeconds,
  idlePauseMinutes,
  onResumeFromIdlePause,
}) => {
  return (
    <section
      role="alert"
      aria-label="空闲防挂机自动暂停提醒"
      className="rounded-[14px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-[0_2px_8px_rgba(180,105,14,0.08)]"
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#B4690E] text-white mt-0.5">
          <ClockCountdown size={19} weight="duotone" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-semibold text-[#7A4406]">
              检测到系统空闲或锁屏，已自动暂停专注计时
            </span>
            <span className="font-mono-num rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-semibold text-[#9A5507]">
              空闲 {formatIdleDuration(systemIdleSeconds)}
            </span>
          </div>
          <p className="mt-0.5 text-[12px] text-[#8C5514] leading-relaxed">
            空闲防挂机阈值（{idlePauseMinutes ?? 5} 分钟）已生效，自动暂停以保障真实有效学习时长。回到座位后点击右侧按钮即可无缝续计。
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onResumeFromIdlePause}
        className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] px-4 py-2 text-[13px] font-semibold text-white whitespace-nowrap transition active:scale-[0.98] qh-focus-ring shrink-0"
      >
        <Play size={14} weight="fill" />
        <span>回到座位 · 恢复计时</span>
      </button>
    </section>
  );
};
