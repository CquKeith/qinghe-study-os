import React, { useEffect, useState } from 'react';
import { CheckCircle, Drop, Eye, X } from '@phosphor-icons/react';

export const EYE_CARE_COUNTDOWN_SECONDS = 20;

export interface EyeCareReminderBannerProps {
  open: boolean;
  onDismiss: () => void;
  completedMinutes?: number;
}

export const EyeCareReminderBanner: React.FC<EyeCareReminderBannerProps> = ({
  open,
  onDismiss,
  completedMinutes,
}) => {
  const [remainingSeconds, setRemainingSeconds] = useState(
    EYE_CARE_COUNTDOWN_SECONDS
  );

  // Reset and run 20-second countdown cleanly whenever the banner opens
  useEffect(() => {
    if (!open) return;
    setRemainingSeconds(EYE_CARE_COUNTDOWN_SECONDS);

    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [open]);

  // Dismiss cleanly on Escape key
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onDismiss]);

  if (!open) {
    return null;
  }

  const safeCompletedMinutes =
    typeof completedMinutes === 'number' &&
    Number.isFinite(completedMinutes) &&
    completedMinutes > 0
      ? Math.round(completedMinutes)
      : null;

  const safeRemaining = Number.isFinite(remainingSeconds)
    ? Math.max(0, Math.min(EYE_CARE_COUNTDOWN_SECONDS, Math.floor(remainingSeconds)))
    : 0;
  const elapsedSeconds = EYE_CARE_COUNTDOWN_SECONDS - safeRemaining;
  const progressPct = Math.round(
    (elapsedSeconds / EYE_CARE_COUNTDOWN_SECONDS) * 100
  );
  const countdownComplete = safeRemaining === 0;

  return (
    <aside
      data-testid="eye-care-reminder-banner"
      role="status"
      aria-live="polite"
      aria-label="20-20-20 护眼与补水轻提醒"
      className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 z-50 w-auto sm:w-full max-w-sm overflow-hidden rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-[var(--qh-shadow-float)]"
    >
      {/* Top Botanical Emerald accent rail */}
      <div className="h-1 w-full bg-[#1B7F5C]" aria-hidden="true" />

      <div className="p-4 space-y-3.5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-soft)] text-[#1B7F5C]">
              <Eye size={19} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-[14px] font-semibold leading-snug text-[var(--qh-ink)]">
                  20-20-20 护眼轻提醒
                </h3>
                {safeCompletedMinutes !== null && (
                  <span className="font-mono-num inline-flex items-center rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-accent-ink)] whitespace-nowrap">
                    已完成 {safeCompletedMinutes}m 专注
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--qh-ink-secondary)]">
                远眺 6 米 · 眨眼补水，给眼睛 20 秒缓冲
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="关闭护眼轻提醒"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--qh-ink-muted)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)] qh-focus-ring"
          >
            <X size={15} weight="bold" />
          </button>
        </div>

        {/* Countdown & progress block */}
        <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--qh-ink-secondary)] min-w-0">
              <Drop
                size={15}
                weight="duotone"
                className="shrink-0 text-[#1B7F5C]"
              />
              <span className="truncate">
                {countdownComplete
                  ? '20 秒远眺补水已完成，视疲劳已缓解'
                  : '望向 6 米外远处 · 轻眨眼并喝口温水'}
              </span>
            </div>
            <span
              data-testid="eye-care-countdown"
              className="font-mono-num shrink-0 text-[13px] font-bold text-[#1B7F5C]"
            >
              {countdownComplete ? '已完成' : `${safeRemaining}s`}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="20 秒护眼远眺进度"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPct}
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--qh-border)]"
          >
            <div
              className="h-full rounded-full bg-[#1B7F5C] transition-all duration-500 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] text-[var(--qh-ink-muted)]">
            按 ESC 可随时收起
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              data-testid="eye-care-skip-btn"
              onClick={onDismiss}
              className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--qh-ink-secondary)] transition hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)] qh-focus-ring"
            >
              稍后再说
            </button>
            <button
              type="button"
              data-testid="eye-care-done-btn"
              onClick={onDismiss}
              className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1B7F5C] px-3 py-1.5 text-[12px] font-semibold text-white transition hover:bg-[#15694B] qh-focus-ring"
            >
              <CheckCircle size={14} weight="duotone" />
              <span>已完成放松</span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
