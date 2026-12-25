import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowsOutCardinal,
  Exam,
  Pause,
  Play,
  X,
} from '@phosphor-icons/react';
import { desktopBridge } from '../../services/desktopBridge';
import { useStudyStore } from '../../store/useStudyStore';
import type { HudStatePayload, SupervisionLevel } from '../../types';
import { MathText } from '../common/MathText';

export interface FloatingHudViewProps {
  mode?: 'electron' | 'in_app';
  onClose?: () => void;
  onOpenExamCenter?: () => void;
}

function formatTimerMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getLevelShortLabel(level: SupervisionLevel): string {
  if (level === 'exam_lock') return 'Lv.3 考评锁';
  if (level === 'focus') return 'Lv.2 拦截';
  return 'Lv.1 提醒';
}

interface HudCardProps {
  payload: HudStatePayload;
  isElectronWindow: boolean;
  onTogglePause: () => void;
  onQuickExam: () => void;
  onClose: () => void;
  onDragPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
}

const HudCard: React.FC<HudCardProps> = ({
  payload,
  isElectronWindow,
  onTogglePause,
  onQuickExam,
  onClose,
  onDragPointerDown,
}) => {
  const targetSeconds = Math.max(60, (payload.targetMinutes || 45) * 60);
  const remainingSeconds = Math.max(0, targetSeconds - payload.elapsedSeconds);
  const progressPct = Math.min(
    100,
    Math.round((payload.elapsedSeconds / targetSeconds) * 100)
  );

  const statusDotClass = payload.isDistracted
    ? 'bg-[var(--qh-danger)] qh-pulse-dot'
    : payload.isActive && !payload.isPaused
      ? 'bg-[var(--qh-accent)] qh-pulse-dot'
      : payload.isPaused
        ? 'bg-[var(--qh-warn)]'
        : 'bg-[var(--qh-ink-muted)]';

  const displayTime = payload.isActive
    ? formatTimerMMSS(remainingSeconds)
    : formatTimerMMSS(targetSeconds);

  return (
    <div
      onPointerDown={onDragPointerDown}
      className={`${
        isElectronWindow
          ? 'w-full h-full electron-drag'
          : 'w-[396px] h-[94px] cursor-grab active:cursor-grabbing'
      } rounded-[14px] bg-[var(--qh-surface)] backdrop-blur-md border px-3.5 py-2.5 flex flex-col justify-between select-none ${
        payload.isDistracted
          ? isElectronWindow
            ? 'border-[var(--qh-danger-border)]'
            : 'border-[var(--qh-danger-border)] qh-float-shadow ring-1 ring-[#C43131]/20'
          : isElectronWindow
            ? 'border-[var(--qh-border)]'
            : 'border-[var(--qh-border)] qh-float-shadow'
      }`}
    >
      {/* Top row: status dot, task title, level badge, close */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`}
            aria-hidden="true"
          />
          {!isElectronWindow && (
            <ArrowsOutCardinal
              size={12}
              className="text-[var(--qh-ink-muted)] shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="text-[12.5px] font-semibold text-[var(--qh-ink)] truncate">
            <MathText text={payload.taskTitle || '28考研 · 待开启今日专注'} />
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 electron-no-drag">
          <span
            className={`text-[10.5px] font-mono-num font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
              payload.isDistracted
                ? 'bg-[var(--qh-danger-bg)] text-[var(--qh-danger)] border-[var(--qh-danger-border)]'
                : 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border-[var(--qh-accent-border)]'
            }`}
          >
            {getLevelShortLabel(payload.supervisionLevel)}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="关闭悬浮督学条"
            className="w-5 h-5 rounded-[6px] flex items-center justify-center text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)] hover:bg-[var(--qh-surface-subtle)] transition"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Middle slim progress track */}
      <div className="h-[3px] w-full rounded-full bg-[var(--qh-surface-subtle)] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            payload.isDistracted ? 'bg-[var(--qh-danger)]' : 'bg-[var(--qh-accent)]'
          }`}
          style={{ width: `${Math.max(payload.isActive ? 4 : 0, progressPct)}%` }}
        />
      </div>

      {/* Bottom row: countdown + course/status + controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2 min-w-0 flex-1">
          <span
            className={`font-mono-num text-[18.5px] font-semibold leading-none tracking-tight shrink-0 ${
              payload.isDistracted
                ? 'text-[var(--qh-danger)]'
                : 'text-[var(--qh-ink)]'
            }`}
          >
            {displayTime}
          </span>
          {payload.isDistracted ? (
            <span className="text-[11.5px] text-[var(--qh-danger)] font-medium font-mono-num whitespace-nowrap truncate">
              分心 {payload.distractionSeconds}s/{payload.graceSeconds}s
            </span>
          ) : (
            <div className="flex items-center gap-1 min-w-0 text-[11.5px] text-[var(--qh-ink-secondary)]">
              <span className="truncate">
                {payload.isActive && payload.courseName
                  ? payload.courseName
                  : '28考研督学'}
              </span>
              <span className="shrink-0 whitespace-nowrap font-mono-num text-[var(--qh-accent-ink)] font-medium">
                · 今日 {payload.todayProgressPct}%
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 electron-no-drag">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePause();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] hover:bg-[var(--qh-surface-subtle)] text-[var(--qh-ink)] text-[11.5px] font-medium whitespace-nowrap transition active:scale-[0.98]"
          >
            {payload.isActive && !payload.isPaused ? (
              <>
                <Pause size={12} weight="fill" />
                <span>暂停</span>
              </>
            ) : (
              <>
                <Play size={12} weight="fill" />
                <span>{payload.isActive ? '继续' : '专注'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickExam();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[11.5px] font-medium whitespace-nowrap transition active:scale-[0.98]"
          >
            <Exam size={12} weight="duotone" />
            <span>随堂考</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const DEFAULT_ELECTRON_HUD: HudStatePayload = {
  isActive: false,
  isPaused: false,
  taskTitle: '青禾学律 · 28考研桌面督学浮窗',
  courseName: '28考研督学',
  elapsedSeconds: 0,
  targetMinutes: 45,
  supervisionLevel: 'exam_lock',
  isDistracted: false,
  distractionSeconds: 0,
  graceSeconds: 30,
  examLockActive: false,
  todayProgressPct: 0,
};

/**
 * Standalone Electron always-on-top mini window (`#/hud`).
 * Operates cleanly even when mounted outside <StudyProvider> and syncs persisted Light/Dark theme.
 */
const ElectronFloatingHud: React.FC<{
  onClose?: () => void;
  onOpenExamCenter?: () => void;
}> = ({ onClose, onOpenExamCenter }) => {
  const [payload, setPayload] = useState<HudStatePayload>(DEFAULT_ELECTRON_HUD);

  useEffect(() => {
    document.body.classList.add('qh-hud-mode');
    return () => {
      document.body.classList.remove('qh-hud-mode');
    };
  }, []);

  useEffect(() => {
    const unsub = desktopBridge.onHudState((incoming) => {
      setPayload(incoming);
    });

    const syncPersisted = () => {
      void desktopBridge.loadState().then((saved) => {
        if (!saved) return;
        const resolvedTheme = saved.theme === 'dark' ? 'dark' : 'light';
        document.documentElement.dataset.theme = resolvedTheme;
        document.documentElement.style.colorScheme = resolvedTheme;

        const activeCourse = saved.courses.find(
          (c) => c.id === saved.focus.courseId
        );
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const todayItems = saved.tasks.filter((t) => t.date === todayStr);
        const completedCount = todayItems.filter(
          (t) => t.status === 'completed'
        ).length;
        const computedPct =
          todayItems.length > 0
            ? Math.round((completedCount / todayItems.length) * 100)
            : 0;
        setPayload((prev) => ({
          ...prev,
          isActive: saved.focus.isActive,
          isPaused: saved.focus.isPaused,
          taskTitle: saved.focus.taskTitle || prev.taskTitle,
          courseName: activeCourse?.shortName || '28考研督学',
          elapsedSeconds: saved.focus.elapsedSeconds,
          targetMinutes: saved.focus.targetMinutes || 45,
          supervisionLevel: saved.supervision.level,
          isDistracted: saved.focus.isDistracted,
          distractionSeconds: saved.focus.distractionStreakSeconds,
          graceSeconds: saved.supervision.distractionGraceSeconds,
          examLockActive: saved.focus.examLockActive,
          todayProgressPct: computedPct,
        }));
      });
    };

    syncPersisted();
    const themePoll = setInterval(syncPersisted, 10000);

    return () => {
      unsub();
      clearInterval(themePoll);
    };
  }, []);

  // Local smooth 1s tick when active in standalone HUD window
  useEffect(() => {
    if (!payload.isActive || payload.isPaused || payload.examLockActive) return;
    const timer = setInterval(() => {
      setPayload((prev) => ({
        ...prev,
        elapsedSeconds: prev.elapsedSeconds + 1,
      }));
    }, 1000);
    return () => clearInterval(timer);
  }, [payload.isActive, payload.isPaused, payload.examLockActive]);

  const handleTogglePause = () => {
    const next: HudStatePayload = payload.isActive
      ? { ...payload, isPaused: !payload.isPaused }
      : { ...payload, isActive: true, isPaused: false };
    setPayload(next);
    void desktopBridge.syncHudState(next);
  };

  const handleQuickExam = () => {
    if (onOpenExamCenter) {
      onOpenExamCenter();
    } else {
      void desktopBridge.enterExamLock({
        reason: '从桌面悬浮督学条主动发起随堂考检验',
        appName: '青禾悬浮督学条',
        windowTitle: payload.taskTitle,
        questionCount: 3,
        passThreshold: 80,
        triggeredAt: new Date().toISOString(),
      });
    }
  };

  const handleClose = () => {
    void desktopBridge.toggleFloatingHud(false);
    onClose?.();
  };

  return (
    <div className="w-screen h-screen flex items-center justify-center bg-transparent p-[2px] overflow-hidden">
      <HudCard
        payload={payload}
        isElectronWindow
        onTogglePause={handleTogglePause}
        onQuickExam={handleQuickExam}
        onClose={handleClose}
      />
    </div>
  );
};

/**
 * Draggable in-app Floating HUD widget for web demo & main window overlay.
 */
const InAppFloatingHud: React.FC<{
  onClose?: () => void;
  onOpenExamCenter?: () => void;
}> = ({ onClose, onOpenExamCenter }) => {
  const {
    hudPayload,
    startQuickFocus,
    pauseFocus,
    resumeFocus,
    completeTaskAndStartQuiz,
    toggleFloatingHud,
  } = useStudyStore();

  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 24, y: 24 };
    return {
      x: Math.max(20, window.innerWidth - 420),
      y: Math.max(20, window.innerHeight - 120),
    };
  });

  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!dragOffsetRef.current) return;
      const maxX = Math.max(12, window.innerWidth - 408);
      const maxY = Math.max(12, window.innerHeight - 106);
      const nextX = Math.min(
        maxX,
        Math.max(12, e.clientX - dragOffsetRef.current.dx)
      );
      const nextY = Math.min(
        maxY,
        Math.max(12, e.clientY - dragOffsetRef.current.dy)
      );
      setPosition({ x: nextX, y: nextY });
    };

    const handlePointerUp = () => {
      dragOffsetRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    dragOffsetRef.current = {
      dx: e.clientX - position.x,
      dy: e.clientY - position.y,
    };
  };

  const handleTogglePause = () => {
    if (!hudPayload.isActive) {
      startQuickFocus();
    } else if (hudPayload.isPaused) {
      resumeFocus();
    } else {
      pauseFocus();
    }
  };

  const handleQuickExam = () => {
    completeTaskAndStartQuiz();
    onOpenExamCenter?.();
  };

  const handleClose = () => {
    if (onClose) {
      onClose();
    } else {
      void toggleFloatingHud(false);
    }
  };

  return (
    <div
      className="fixed z-40"
      style={{ left: `${position.x}px`, top: `${position.y}px` }}
      role="region"
      aria-label="悬浮督学条"
    >
      <HudCard
        payload={hudPayload}
        isElectronWindow={false}
        onTogglePause={handleTogglePause}
        onQuickExam={handleQuickExam}
        onClose={handleClose}
        onDragPointerDown={handlePointerDown}
      />
    </div>
  );
};

export const FloatingHudView: React.FC<FloatingHudViewProps> = ({
  mode,
  onClose,
  onOpenExamCenter,
}) => {
  const resolvedMode: 'electron' | 'in_app' =
    mode ??
    (typeof window !== 'undefined' && window.location.hash === '#/hud'
      ? 'electron'
      : 'in_app');

  if (resolvedMode === 'electron') {
    return (
      <ElectronFloatingHud
        onClose={onClose}
        onOpenExamCenter={onOpenExamCenter}
      />
    );
  }

  return (
    <InAppFloatingHud onClose={onClose} onOpenExamCenter={onOpenExamCenter} />
  );
};
