import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  BatteryCharging,
  FilmSlate,
  Pause,
  Play,
  Sparkle,
  SpeakerSlash,
  Warning,
} from '@phosphor-icons/react';
import { MECHANISM_VIDEO_BY_NODE } from '../../data/lab3dData';
import { useStudyStore } from '../../store/useStudyStore';
import { MathText } from '../common/MathText';

export interface MechanismVideoCardProps {
  nodeId: string;
  className?: string;
}

function formatBlockFormula(latex?: string): string | null {
  if (typeof latex !== 'string') return null;
  const trimmed = latex.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('$$') && trimmed.endsWith('$$')) {
    return trimmed;
  }
  const stripped = trimmed.replace(/^\$+|\$+$/g, '').trim();
  return stripped ? `$$${stripped}$$` : null;
}

/**
 * Embedded Botanical Precision Mechanism Micro-Animation Card.
 * Looks up looping VP9 `.webm` animations from `MECHANISM_VIDEO_BY_NODE` by knowledge node ID.
 * Automatically pauses when tab is hidden or scrolled off-screen, and respects global 2D power-saving mode.
 */
export const MechanismVideoCard: React.FC<MechanismVideoCardProps> = ({
  nodeId,
  className = '',
}) => {
  const meta = MECHANISM_VIDEO_BY_NODE[nodeId];
  const { render3dEnabled, setRender3dEnabled } = useStudyStore();

  const containerRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const inViewRef = useRef<boolean>(true);
  const userPausedRef = useRef<boolean>(false);

  const [tempOverride, setTempOverride] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [videoLoaded, setVideoLoaded] = useState(false);

  const canRenderVideo = render3dEnabled || tempOverride;

  // Reset per-node local playback state cleanly whenever nodeId switches
  useEffect(() => {
    setTempOverride(false);
    setIsPlaying(false);
    setVideoError(false);
    setVideoLoaded(false);
    userPausedRef.current = false;
  }, [nodeId]);

  // Clear temporary override if global 3D/animation rendering is re-enabled
  useEffect(() => {
    if (render3dEnabled && tempOverride) {
      setTempOverride(false);
    }
  }, [render3dEnabled, tempOverride]);

  const attemptPlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        setIsPlaying(false);
      });
    }
  }, []);

  // Power-safe playback lifecycle: pause on document.hidden or out-of-viewport
  useEffect(() => {
    if (!meta || !canRenderVideo || videoError) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const syncVisibilityPlayback = () => {
      const video = videoRef.current;
      if (!video) return;
      const isVisible =
        typeof document !== 'undefined' &&
        !document.hidden &&
        inViewRef.current;

      if (!isVisible) {
        if (!video.paused) {
          video.pause();
        }
        return;
      }

      if (!userPausedRef.current && (!prefersReducedMotion || tempOverride)) {
        attemptPlay();
      }
    };

    const handleVisibilityChange = () => {
      syncVisibilityPlayback();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    let observer: IntersectionObserver | null = null;
    if (
      typeof IntersectionObserver !== 'undefined' &&
      containerRef.current
    ) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          inViewRef.current = Boolean(entry?.isIntersecting);
          syncVisibilityPlayback();
        },
        { threshold: 0.15 }
      );
      observer.observe(containerRef.current);
    } else {
      inViewRef.current = true;
    }

    syncVisibilityPlayback();

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (observer) {
        observer.disconnect();
      }
      const video = videoRef.current;
      if (video && !video.paused) {
        video.pause();
      }
    };
  }, [meta, canRenderVideo, videoError, tempOverride, attemptPlay]);

  if (!meta) return null;

  const blockFormula = formatBlockFormula(meta.keyFormulaLatex);

  const handleTogglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      userPausedRef.current = false;
      attemptPlay();
    } else {
      userPausedRef.current = true;
      video.pause();
    }
  };

  const handleReplay = () => {
    const video = videoRef.current;
    if (!video) return;
    userPausedRef.current = false;
    video.currentTime = 0;
    attemptPlay();
  };

  const handleEnableTempPlay = () => {
    userPausedRef.current = false;
    setVideoError(false);
    setTempOverride(true);
  };

  return (
    <section
      ref={containerRef}
      data-testid={`mechanism-video-card-${nodeId}`}
      data-mechanism-video-card="true"
      aria-label={`考点机制微动画：${meta.title}`}
      className={`rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-4 shadow-[var(--qh-shadow-card)] space-y-3.5 ${className}`}
    >
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-[9px] bg-[var(--qh-accent-tint)] border border-[var(--qh-accent-border)] text-[var(--qh-accent)] flex items-center justify-center shrink-0">
            <FilmSlate size={16} weight="duotone" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h4 className="text-[13.5px] font-semibold text-[var(--qh-ink)] tracking-tight">
                {meta.title}
              </h4>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] border border-[var(--qh-accent-border)] whitespace-nowrap">
                {meta.subjectLabel}
              </span>
              <span className="font-mono-num inline-flex items-center px-1.5 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)] border border-[var(--qh-border)] whitespace-nowrap">
                {meta.durationLabel}
              </span>
            </div>
            <p className="text-[11.5px] text-[var(--qh-ink-secondary)] truncate mt-0.5">
              <MathText text={meta.subtitle} />
            </p>
          </div>
        </div>

        {/* Playback Controls (when active video is mounted & healthy) */}
        {canRenderVideo && !videoError && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="mechanism-video-toggle"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? '暂停机制微动画' : '播放机制微动画'}
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] hover:bg-[var(--qh-accent)] hover:text-white px-2.5 py-1 text-[11.5px] font-semibold text-[var(--qh-accent-ink)] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              {isPlaying ? (
                <>
                  <Pause size={12} weight="fill" />
                  <span>暂停</span>
                </>
              ) : (
                <>
                  <Play size={12} weight="fill" />
                  <span>播放</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleReplay}
              title="从头重播"
              aria-label="从头重播机制微动画"
              className="inline-flex items-center justify-center rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] hover:border-[var(--qh-border-strong)] p-1.5 text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] transition qh-focus-ring"
            >
              <ArrowCounterClockwise size={13} weight="bold" />
            </button>

            {!render3dEnabled && tempOverride && (
              <button
                type="button"
                onClick={() => setTempOverride(false)}
                className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] hover:border-[var(--qh-border-strong)] px-2 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] whitespace-nowrap transition qh-focus-ring"
              >
                <BatteryCharging size={12} weight="duotone" />
                <span>恢复省电</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Responsive Media Viewport + KaTeX Takeaway Body */}
      <div className="flex flex-wrap items-start gap-3.5">
        {/* Left/Top: Video Player OR Power-Saving Static Placeholder */}
        <div className="w-full flex-1 basis-[280px] min-w-0">
          {!canRenderVideo ? (
            <div
              data-testid="mechanism-video-power-saving"
              className="rounded-[10px] border border-dashed border-[var(--qh-border-strong)] bg-[var(--qh-surface-elevated)] p-4 flex flex-col justify-between gap-3 min-h-[178px]"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-ink-secondary)]">
                  <BatteryCharging
                    size={13}
                    weight="duotone"
                    className="text-[var(--qh-accent)]"
                  />
                  <span>2D 省电模式 · 已暂停机制动画</span>
                </span>
                <span className="font-mono-num text-[10.5px] text-[var(--qh-ink-muted)]">
                  VP9 · {meta.durationLabel}
                </span>
              </div>

              <p className="text-[12px] leading-relaxed text-[var(--qh-ink-secondary)]">
                当前全局处于 2D 极速省电降级状态，未自动解码机制视频以保护笔记本续航。可按需单次临时播放此微动画，或恢复全局 3D 与动画渲染。
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="mechanism-video-temp-play"
                  onClick={handleEnableTempPlay}
                  className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1B7F5C] hover:bg-[#15694B] px-3 py-1.5 text-[12px] font-semibold text-white whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
                >
                  <Play size={13} weight="fill" />
                  <span>临时播放此微动画</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRender3dEnabled(true)}
                  className="inline-flex items-center gap-1 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface)] hover:bg-[var(--qh-surface-subtle)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)] whitespace-nowrap transition qh-focus-ring"
                >
                  <span>恢复全局 3D/动画</span>
                </button>
              </div>
            </div>
          ) : videoError ? (
            <div
              data-testid="mechanism-video-fallback"
              className="rounded-[10px] border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] p-4 flex flex-col justify-between gap-2.5 min-h-[168px]"
            >
              <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--qh-warn)]">
                <Warning size={15} weight="duotone" />
                <span>微动画文件暂未就绪或当前浏览器不支持 VP9 解码</span>
              </div>
              <p className="text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                已自动切换为静态机理要点与 KaTeX 公式卡片，不影响核心考点复习。
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setVideoError(false);
                    setVideoLoaded(false);
                    userPausedRef.current = false;
                  }}
                  className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--qh-ink)] hover:bg-[var(--qh-surface-subtle)] transition qh-focus-ring"
                >
                  <ArrowCounterClockwise size={12} weight="bold" />
                  <span>重试载入</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)]">
              <video
                ref={videoRef}
                src={meta.videoUrl}
                loop
                muted
                playsInline
                preload="metadata"
                onClick={handleTogglePlay}
                onLoadedData={() => setVideoLoaded(true)}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onError={() => {
                  setVideoError(true);
                  setIsPlaying(false);
                }}
                className="block w-full aspect-video object-contain bg-[var(--qh-canvas)] cursor-pointer"
                aria-label={`${meta.title} 机制循环动画`}
              />

              {/* Slim Laboratory Status Bar below video frame (100% unobstructed WebM frame) */}
              <div className="flex items-center justify-between gap-2 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isPlaying
                        ? 'bg-[var(--qh-accent)]'
                        : 'bg-[var(--qh-ink-muted)]'
                    }`}
                  />
                  <span>
                    {isPlaying
                      ? '循环演示中'
                      : videoLoaded
                        ? '已暂停'
                        : '待播放'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10.5px] font-mono-num text-[var(--qh-ink-muted)]">
                  <SpeakerSlash size={11} />
                  <span>静音循环 · 点击画面可切换</span>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right/Bottom: KaTeX Takeaway & High-Yield Exam Note */}
        <div className="w-full flex-1 basis-[250px] min-w-0 space-y-2.5">
          {blockFormula && (
            <div className="rounded-[10px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-2 text-[12.5px] text-[var(--qh-ink)] overflow-x-auto">
              <MathText text={blockFormula} />
            </div>
          )}

          <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
              <Sparkle size={12} weight="fill" className="text-[var(--qh-accent)]" />
              <span>核心机理一句话结论</span>
            </div>
            <p className="text-[12px] leading-relaxed text-[var(--qh-ink)]">
              <MathText text={meta.takeaway} />
            </p>
          </div>

          {meta.examTip && (
            <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
              <span className="font-semibold text-[var(--qh-ink)] mr-1">
                高频避坑：
              </span>
              <MathText text={meta.examTip} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default MechanismVideoCard;
