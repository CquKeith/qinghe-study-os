import React from 'react';

export interface ViewFallbackProps {
  /** Layout variant matching the lazy boundary surface. */
  variant?: 'view' | 'panel' | 'modal';
  /** Accessible status message for screen readers and subtle hint display. */
  label?: string;
}

/**
 * Ultra-lightweight dual-theme (Light Botanical / Deep Forest Dark) Suspense fallback.
 * Uses only CSS custom properties (`--qh-*`) with zero extra icon/runtime dependencies
 * so route and modal code-splitting transitions never flash white.
 */
export const ViewFallback: React.FC<ViewFallbackProps> = ({
  variant = 'view',
  label = '正在加载模块...',
}) => {
  if (variant === 'modal') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="view-suspense-fallback"
        className="fixed inset-0 z-[70] flex items-center justify-center bg-black/25 backdrop-blur-[2px]"
      >
        <div className="flex items-center gap-3 rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-3 text-[var(--qh-ink)] shadow-[var(--qh-shadow-float)]">
          <span
            aria-hidden="true"
            className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--qh-accent-border)] border-t-[var(--qh-accent)]"
          />
          <span className="text-xs font-medium text-[var(--qh-ink-secondary)]">
            {label}
          </span>
        </div>
      </div>
    );
  }

  if (variant === 'panel') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="view-suspense-fallback"
        className="min-h-[240px] rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)]"
      >
        <div className="animate-pulse space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="h-5 w-44 rounded-[8px] bg-[var(--qh-surface-subtle)]" />
            <div className="h-5 w-24 rounded-full bg-[var(--qh-accent-tint)]" />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="h-28 rounded-[12px] bg-[var(--qh-surface-subtle)]" />
            <div className="h-28 rounded-[12px] bg-[var(--qh-surface-subtle)]" />
          </div>
          <div className="flex items-center gap-2 pt-1 text-xs text-[var(--qh-ink-muted)]">
            <span
              aria-hidden="true"
              className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--qh-accent-border)] border-t-[var(--qh-accent)]"
            />
            <span>{label}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="view-suspense-fallback"
      className="space-y-5 pb-8"
    >
      {/* Header skeleton */}
      <div className="animate-pulse space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-5 w-36 rounded-full bg-[var(--qh-accent-tint)]" />
          <div className="h-5 w-28 rounded-full bg-[var(--qh-surface-subtle)]" />
        </div>
        <div className="h-7 w-64 max-w-full rounded-[10px] bg-[var(--qh-surface-subtle)]" />
        <div className="h-4 w-96 max-w-full rounded-[8px] bg-[var(--qh-surface-subtle)]" />
      </div>

      {/* KPI cards skeleton */}
      <div className="grid animate-pulse grid-cols-1 gap-3.5 sm:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="h-24 rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 shadow-[var(--qh-shadow-card)]"
          >
            <div className="h-3.5 w-20 rounded bg-[var(--qh-surface-subtle)]" />
            <div className="mt-3 h-6 w-28 rounded bg-[var(--qh-surface-subtle)]" />
          </div>
        ))}
      </div>

      {/* Primary surface skeleton */}
      <div className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-5 shadow-[var(--qh-shadow-card)]">
        <div className="animate-pulse space-y-3">
          <div className="h-4 w-48 rounded bg-[var(--qh-surface-subtle)]" />
          <div className="h-36 rounded-[12px] bg-[var(--qh-surface-subtle)]" />
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-[var(--qh-ink-muted)]">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--qh-accent-border)] border-t-[var(--qh-accent)]"
          />
          <span>{label}</span>
        </div>
      </div>
    </div>
  );
};

export default ViewFallback;
