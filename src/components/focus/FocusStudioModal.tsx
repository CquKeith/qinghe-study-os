import React, { useEffect, useMemo } from 'react';
import {
  Books,
  CheckCircle,
  Clock,
  CloudRain,
  Exam,
  Headphones,
  ListChecks,
  LockKey,
  MoonStars,
  Pause,
  Play,
  SpeakerHigh,
  SpeakerLow,
  SpeakerSlash,
  Stop,
  Sun,
  Tree,
  Waveform,
  X,
} from '@phosphor-icons/react';
import { useStudyStore } from '../../store/useStudyStore';
import type { AmbientSoundType } from '../../types';
import { MathText } from '../common/MathText';
import { BotanicalGreenhouseCard } from '../dashboard/BotanicalGreenhouseCard';

interface AmbientCardMeta {
  mode: AmbientSoundType;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ size?: number; weight?: 'regular' | 'duotone' }>;
}

const AMBIENT_MODES: AmbientCardMeta[] = [
  {
    mode: 'off',
    label: '静音',
    subtitle: '纯静默自习',
    icon: SpeakerSlash,
  },
  {
    mode: 'rain',
    label: '深夜雨声',
    subtitle: '粉红雨幕轻叩',
    icon: CloudRain,
  },
  {
    mode: 'library',
    label: '图书馆',
    subtitle: '温暖布朗底噪',
    icon: Books,
  },
  {
    mode: 'forest',
    label: '森林溪流',
    subtitle: '呼吸轻风泛音',
    icon: Tree,
  },
  {
    mode: 'alpha',
    label: 'Alpha 专注',
    subtitle: '10Hz 温和脑波',
    icon: Waveform,
  },
];

function formatMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const FocusStudioModal: React.FC = () => {
  const {
    state,
    focusStudioOpen,
    setFocusStudioOpen,
    todayTasks,
    ambientSound,
    ambientVolume,
    setAmbientSound,
    setAmbientVolume,
    startFocusTask,
    startQuickFocus,
    pauseFocus,
    resumeFocus,
    stopFocus,
    completeTaskAndStartQuiz,
    startMemoryRescueDrill,
    setActiveRoute,
    setExamSubTab,
    theme,
    toggleTheme,
    isSettingsLocked,
  } = useStudyStore();

  const courseMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c])),
    [state.courses]
  );

  const nodeMap = useMemo(
    () => new Map(state.nodes.map((n) => [n.id, n])),
    [state.nodes]
  );

  const switchableTasks = useMemo(() => {
    const activeFirst = [...todayTasks].sort((a, b) => {
      if (a.id === state.focus.taskId) return -1;
      if (b.id === state.focus.taskId) return 1;
      const rank = (s: string) =>
        s === 'in_progress' ? 0 : s === 'pending' ? 1 : 2;
      if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
      return a.priority - b.priority;
    });
    return activeFirst.slice(0, 6);
  }, [todayTasks, state.focus.taskId]);

  useEffect(() => {
    if (!focusStudioOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setFocusStudioOpen(false);
        return;
      }
      if (
        e.key === ' ' &&
        document.activeElement &&
        !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(
          document.activeElement.tagName
        )
      ) {
        e.preventDefault();
        if (!state.focus.isActive) {
          startQuickFocus();
        } else if (state.focus.isPaused) {
          resumeFocus();
        } else {
          pauseFocus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    focusStudioOpen,
    setFocusStudioOpen,
    state.focus.isActive,
    state.focus.isPaused,
    startQuickFocus,
    resumeFocus,
    pauseFocus,
  ]);

  if (!focusStudioOpen) return null;

  const targetSeconds = Math.max(60, (state.focus.targetMinutes || 45) * 60);
  const elapsedSeconds = state.focus.elapsedSeconds || 0;
  const remainingSeconds = Math.max(0, targetSeconds - elapsedSeconds);
  const progressRatio = state.focus.isActive
    ? Math.min(1, Math.max(0, elapsedSeconds / targetSeconds))
    : 0;
  const progressPct = Math.round(progressRatio * 100);

  // SVG Ring geometry
  const ringSize = 272;
  const strokeWidth = 10;
  const radius = (ringSize - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  const activeCourse = state.focus.courseId
    ? courseMap.get(state.focus.courseId)
    : undefined;
  const activeNode = state.focus.nodeId
    ? nodeMap.get(state.focus.nodeId)
    : undefined;

  const activeTitle =
    state.focus.taskTitle ||
    switchableTasks[0]?.title ||
    '28 考研沉浸自习 · 点击下方任务或立即开始专注';

  const handleTogglePlayPause = () => {
    if (!state.focus.isActive) {
      if (switchableTasks[0] && switchableTasks[0].status !== 'completed') {
        startFocusTask(switchableTasks[0].id);
      } else {
        startQuickFocus();
      }
    } else if (state.focus.isPaused) {
      resumeFocus();
    } else {
      pauseFocus();
    }
  };

  const handleFinishAndQuiz = () => {
    completeTaskAndStartQuiz(state.focus.taskId ?? undefined);
    setFocusStudioOpen(false);
    setExamSubTab('after_class');
    setActiveRoute('exam');
  };

  const volumePct = Math.round(ambientVolume * 100);

  return (
    <div
      className="fixed inset-0 z-[75] flex flex-col overflow-hidden bg-[var(--qh-canvas)] text-[var(--qh-ink)]"
      role="dialog"
      aria-modal="true"
      aria-label="青禾沉浸自习室"
      style={{
        backgroundImage:
          theme === 'dark'
            ? 'radial-gradient(circle at 50% 18%, rgba(46, 168, 123, 0.14), transparent 52%)'
            : 'radial-gradient(circle at 50% 18%, rgba(27, 127, 92, 0.08), transparent 54%)',
      }}
    >
      {/* Top Minimal Header */}
      <header className="shrink-0 w-full max-w-[1060px] mx-auto px-4 sm:px-6 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--qh-accent-tint)] border border-[var(--qh-accent-border)] text-[12px] font-semibold text-[var(--qh-accent-ink)]">
            <Headphones size={15} weight="duotone" />
            <span>沉浸自习室</span>
          </span>
          {activeCourse && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--qh-surface)] border border-[var(--qh-border)] text-[12px] font-medium text-[var(--qh-ink-secondary)]">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: activeCourse.color || '#1B7F5C' }}
              />
              <span>{activeCourse.shortName}</span>
            </span>
          )}
          {isSettingsLocked && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--qh-warn-bg)] border border-[var(--qh-warning-border)] text-[11.5px] font-semibold text-[var(--qh-warn)]">
              <LockKey size={12} weight="duotone" />
              <span>专注防放水锁生效</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <BotanicalGreenhouseCard
            compact={true}
            onActionMemoryRescue={() => {
              setFocusStudioOpen(false);
              startMemoryRescueDrill();
            }}
          />

          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[var(--qh-surface)] hover:bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] text-[12px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] transition qh-focus-ring"
          >
            {theme === 'dark' ? (
              <>
                <Sun size={15} weight="duotone" className="text-[var(--qh-accent)]" />
                <span>浅色学术</span>
              </>
            ) : (
              <>
                <MoonStars size={15} weight="duotone" className="text-[var(--qh-accent)]" />
                <span>深林护眼</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setFocusStudioOpen(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[var(--qh-surface)] hover:bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] text-[12.5px] font-medium text-[var(--qh-ink)] transition active:scale-[0.98] qh-focus-ring"
          >
            <X size={14} weight="bold" />
            <span>退出沉浸</span>
          </button>
        </div>
      </header>

      {/* Center Stage: Circular SVG Ring + Active Task + Controls */}
      <div className="min-h-0 flex-1 overflow-y-auto w-full">
        <div className="min-h-full w-full max-w-[1060px] mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-8 sm:pb-10 flex flex-col items-center justify-start sm:justify-center gap-5 sm:gap-7">
        {/* Ring & Active Task */}
        <div className="flex flex-col items-center text-center max-w-[680px]">
          <div className="relative flex items-center justify-center">
            <svg
              width={ringSize}
              height={ringSize}
              viewBox={`0 0 ${ringSize} ${ringSize}`}
              className="-rotate-90"
              aria-hidden="true"
            >
              {/* Soft Ambient Outer Track */}
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke="var(--qh-surface-subtle)"
                strokeWidth={strokeWidth}
              />
              {/* Botanical Emerald Progress Arc */}
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke="var(--qh-accent)"
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>

            {/* Center Telemetry */}
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border ${
                  state.focus.isActive && !state.focus.isPaused
                    ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border-[var(--qh-accent-border)]'
                    : state.focus.isPaused
                      ? 'bg-[var(--qh-warn-bg)] text-[var(--qh-warn)] border-[var(--qh-warning-border)]'
                      : 'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] border-[var(--qh-border)]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    state.focus.isActive && !state.focus.isPaused
                      ? 'bg-[var(--qh-accent)] qh-pulse-dot'
                      : state.focus.isPaused
                        ? 'bg-[var(--qh-warn)]'
                        : 'bg-[var(--qh-ink-muted)]'
                  }`}
                />
                <span>
                  {state.focus.isActive
                    ? state.focus.isPaused
                      ? '专注已暂停'
                      : '深度专注计时中'
                    : '自习室就绪'}
                </span>
              </span>

              <div className="mt-3 font-mono-num tabular-nums text-[54px] font-semibold tracking-tight leading-none text-[var(--qh-ink)]">
                {formatMMSS(state.focus.isActive ? remainingSeconds : targetSeconds)}
              </div>

              <div className="mt-2.5 flex items-center gap-2 text-[12px] font-mono-num text-[var(--qh-ink-secondary)]">
                <span>已专注 {formatMMSS(elapsedSeconds)}</span>
                <span>·</span>
                <span>目标 {state.focus.targetMinutes || 45}m</span>
                <span>·</span>
                <span className="font-semibold text-[var(--qh-accent-ink)]">
                  {progressPct}%
                </span>
              </div>
            </div>
          </div>

          {/* Active Task Title (KaTeX Supported) */}
          <div className="mt-5 space-y-1.5">
            <h1 className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-[var(--qh-ink)] leading-snug">
              <MathText text={activeTitle} />
            </h1>
            {activeNode && (
              <p className="text-[12.5px] text-[var(--qh-ink-secondary)]">
                {activeNode.chapter} · 当前掌握度{' '}
                <strong className="font-mono-num text-[var(--qh-accent-ink)]">
                  {activeNode.mastery}%
                </strong>
              </p>
            )}
          </div>

          {/* Main Focus Action Row */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleTogglePlayPause}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[11px] bg-[var(--qh-surface)] hover:bg-[var(--qh-surface-subtle)] border border-[var(--qh-border-strong)] text-[14px] font-semibold text-[var(--qh-ink)] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              {state.focus.isActive && !state.focus.isPaused ? (
                <>
                  <Pause size={16} weight="fill" className="text-[var(--qh-accent)]" />
                  <span>暂停专注</span>
                </>
              ) : (
                <>
                  <Play size={16} weight="fill" className="text-[var(--qh-accent)]" />
                  <span>{state.focus.isActive ? '继续专注' : '开始专注计时'}</span>
                </>
              )}
            </button>

            {state.focus.isActive && (
              <button
                type="button"
                onClick={stopFocus}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[11px] bg-[var(--qh-surface)] hover:bg-[var(--qh-danger-bg)] border border-[var(--qh-border)] hover:border-[var(--qh-danger-border)] text-[13.5px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-danger)] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <Stop size={15} weight="fill" />
                <span>结束本次</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleFinishAndQuiz}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[11px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[14px] font-semibold whitespace-nowrap shadow-[0_4px_14px_rgba(27,127,92,0.28)] transition active:scale-[0.98] qh-focus-ring"
            >
              <Exam size={17} weight="duotone" />
              <span>完成专注 · 进入随堂考</span>
            </button>
          </div>
        </div>

        {/* Bottom Dock: Procedural Ambient Audio + Inline Task Switcher */}
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Offline Web Audio Procedural Ambient Soundscape Panel */}
          <section className="lg:col-span-7 qh-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Waveform
                  size={18}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <div>
                  <h2 className="text-[14.5px] font-semibold text-[var(--qh-ink)]">
                    离线 Web Audio 合成白噪音
                  </h2>
                  <p className="text-[11.5px] text-[var(--qh-ink-secondary)]">
                    100% 本地实时声学合成，断网图书馆依然顺滑陪伴
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                  ambientSound !== 'off'
                    ? 'bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border-[var(--qh-accent-border)]'
                    : 'bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] border-[var(--qh-border)]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    ambientSound !== 'off'
                      ? 'bg-[var(--qh-accent)] qh-pulse-dot'
                      : 'bg-[var(--qh-ink-muted)]'
                  }`}
                />
                <span>
                  {ambientSound === 'off'
                    ? '已静音'
                    : `${AMBIENT_MODES.find((m) => m.mode === ambientSound)?.label} 播放中`}
                </span>
              </span>
            </div>

            {/* 5 Procedural Sound Mode Buttons */}
            <div
              className="grid grid-cols-2 sm:grid-cols-5 gap-2"
              role="radiogroup"
              aria-label="沉浸白噪音模式选择"
            >
              {AMBIENT_MODES.map((opt) => {
                const Icon = opt.icon;
                const selected = ambientSound === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setAmbientSound(opt.mode)}
                    className={`flex flex-col items-start gap-1.5 p-3 rounded-[11px] border text-left transition active:scale-[0.98] qh-focus-ring ${
                      selected
                        ? 'bg-[var(--qh-accent-tint)] border-[var(--qh-accent)] text-[var(--qh-accent-ink)]'
                        : 'bg-[var(--qh-canvas)] border-[var(--qh-border)] text-[var(--qh-ink-secondary)] hover:border-[var(--qh-border-strong)] hover:text-[var(--qh-ink)]'
                    }`}
                  >
                    <Icon
                      size={18}
                      weight={selected ? 'duotone' : 'regular'}
                    />
                    <div>
                      <div
                        className={`text-[12.5px] font-semibold leading-tight ${
                          selected ? 'text-[var(--qh-accent-ink)]' : 'text-[var(--qh-ink)]'
                        }`}
                      >
                        {opt.label}
                      </div>
                      <div className="text-[10.5px] text-[var(--qh-ink-muted)] mt-0.5 leading-tight">
                        {opt.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Volume Slider */}
            <div className="pt-1 flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setAmbientSound(ambientSound === 'off' ? 'rain' : 'off')
                }
                aria-label={ambientSound === 'off' ? '开启深夜雨声' : '静音'}
                className="p-1.5 rounded-[8px] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] transition"
              >
                {ambientSound === 'off' || volumePct === 0 ? (
                  <SpeakerSlash size={16} />
                ) : volumePct < 50 ? (
                  <SpeakerLow size={16} />
                ) : (
                  <SpeakerHigh size={16} />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={volumePct}
                aria-label="白噪音音量"
                onChange={(e) => setAmbientVolume(Number(e.target.value) / 100)}
                className="flex-1 qh-slider"
              />
              <span className="font-mono-num text-[12px] font-semibold text-[var(--qh-ink-secondary)] w-10 text-right">
                {volumePct}%
              </span>
            </div>
          </section>

          {/* Inline Today Task Switcher */}
          <section className="lg:col-span-5 qh-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ListChecks
                  size={18}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <h2 className="text-[14.5px] font-semibold text-[var(--qh-ink)]">
                  切换今日专注任务
                </h2>
              </div>
              <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                {todayTasks.filter((t) => t.status === 'completed').length}/
                {todayTasks.length} 已完成
              </span>
            </div>

            <div className="space-y-1.5 max-h-[168px] overflow-y-auto pr-1">
              {switchableTasks.length === 0 ? (
                <div className="py-6 text-center text-[12.5px] text-[var(--qh-ink-muted)]">
                  今日任务已全部完成，可直接开启自由番茄专注
                </div>
              ) : (
                switchableTasks.map((task) => {
                  const isCurrent =
                    state.focus.isActive && state.focus.taskId === task.id;
                  const isDone = task.status === 'completed';
                  const course = courseMap.get(task.courseId);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => startFocusTask(task.id)}
                      className={`w-full text-left px-3 py-2 rounded-[10px] border transition flex items-center justify-between gap-2.5 qh-focus-ring ${
                        isCurrent
                          ? 'bg-[var(--qh-accent-tint)] border-[var(--qh-accent)]'
                          : 'bg-[var(--qh-canvas)] border-[var(--qh-border)] hover:border-[var(--qh-border-strong)]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {isDone ? (
                          <CheckCircle
                            size={15}
                            weight="fill"
                            className="text-[var(--qh-accent)] shrink-0"
                          />
                        ) : (
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: course?.color || '#1B7F5C',
                            }}
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-[12.5px] font-medium truncate ${
                              isDone
                                ? 'line-through text-[var(--qh-ink-muted)]'
                                : 'text-[var(--qh-ink)]'
                            }`}
                          >
                            <MathText text={task.title} />
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono-num text-[11px] text-[var(--qh-ink-secondary)] shrink-0">
                        <Clock size={11} />
                        <span>{task.plannedMinutes}m</span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </div>
        </div>
      </div>
    </div>
  );
};
