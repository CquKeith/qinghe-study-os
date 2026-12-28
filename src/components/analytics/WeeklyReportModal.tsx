import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarBlank,
  Check,
  CheckCircle,
  Copy,
  DownloadSimple,
  Fire,
  ImageSquare,
  MoonStars,
  Plant,
  Sparkle,
  Sun,
  Warning,
  X,
} from '@phosphor-icons/react';
import {
  REPORT_CANVAS_LOGICAL_HEIGHT,
  REPORT_CANVAS_LOGICAL_WIDTH,
  REPORT_CANVAS_SCALE,
  computeWeeklyReportMetrics,
  copyWeeklyReportToClipboard,
  downloadWeeklyReportPng,
  exportWeeklyReportPng,
  type ReportCardTheme,
  type WeeklyReportPngArtifact,
} from '../../services/reportCardCanvas';
import { useStudyStore } from '../../store/useStudyStore';
import { BrotherWeeklyReport } from './BrotherWeeklyReport';

export interface WeeklyReportModalProps {
  open: boolean;
  onClose: () => void;
  initialTheme?: ReportCardTheme;
  audience?: 'personal' | 'brother';
}

interface ActionFeedback {
  tone: 'success' | 'warning' | 'info';
  text: string;
}

export const WeeklyReportModal: React.FC<WeeklyReportModalProps> = ({
  open,
  onClose,
  initialTheme,
  audience = 'personal',
}) => {
  const { state, theme: appTheme, pushToast } = useStudyStore();
  const [cardTheme, setCardTheme] = useState<ReportCardTheme>(
    initialTheme ?? (appTheme === 'dark' ? 'dark' : 'light')
  );
  const [artifact, setArtifact] = useState<WeeklyReportPngArtifact | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [feedback, setFeedback] = useState<ActionFeedback | null>(null);

  // Sync preferred theme & clear transient feedback when modal opens
  useEffect(() => {
    if (!open) return;
    setCardTheme(initialTheme ?? (appTheme === 'dark' ? 'dark' : 'light'));
    setFeedback(null);
    setCopiedRecently(false);
    setRenderError(null);
  }, [open, initialTheme, appTheme]);

  // ESC key handler
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const metrics = useMemo(
    () => (open ? computeWeeklyReportMetrics(state) : null),
    [open, state]
  );

  // Live HiDPI Canvas -> PNG preview rendering whenever modal opens, state changes, or theme toggles
  useEffect(() => {
    if (!open || !metrics || audience === 'brother') return;
    let cancelled = false;
    setIsRendering(true);
    setRenderError(null);

    exportWeeklyReportPng(metrics, cardTheme)
      .then((rendered) => {
        if (cancelled) return;
        setArtifact(rendered);
        setIsRendering(false);
      })
      .catch(() => {
        if (cancelled) return;
        setArtifact(null);
        setIsRendering(false);
        setRenderError('本地 Canvas 渲染异常，请稍后重试或刷新页面。');
      });

    return () => {
      cancelled = true;
    };
  }, [open, metrics, cardTheme, audience]);

  if (!open || !metrics) return null;
  if (audience === 'brother') {
    return <BrotherWeeklyReport metrics={metrics} onClose={onClose} />;
  }

  const outputWidth = REPORT_CANVAS_LOGICAL_WIDTH * REPORT_CANVAS_SCALE;
  const outputHeight = REPORT_CANVAS_LOGICAL_HEIGHT * REPORT_CANVAS_SCALE;

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const currentArtifact =
        artifact && artifact.theme === cardTheme ? artifact : null;
      const result = await downloadWeeklyReportPng(
        metrics,
        cardTheme,
        currentArtifact
      );
      setFeedback({
        tone: result.ok ? 'success' : 'warning',
        text: result.message,
      });
      pushToast({
        kind: result.ok ? 'success' : 'warning',
        title: result.ok ? '本周备考战报 PNG 已下载' : '战报下载提示',
        detail: result.message,
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyClipboard = async () => {
    if (copying) return;
    setCopying(true);
    try {
      const currentArtifact =
        artifact && artifact.theme === cardTheme ? artifact : null;
      const result = await copyWeeklyReportToClipboard(
        metrics,
        cardTheme,
        currentArtifact
      );
      setFeedback({
        tone: result.ok ? 'success' : 'warning',
        text: result.message,
      });
      if (result.ok) {
        setCopiedRecently(true);
        setTimeout(() => setCopiedRecently(false), 2600);
      }
      pushToast({
        kind: result.ok ? 'success' : 'warning',
        title: result.ok
          ? '已复制个人战报长图'
          : '请改用「下载高颜值长图 PNG」',
        detail: result.message,
      });
    } finally {
      setCopying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/55 backdrop-blur-[3px] p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="本周备考战报高颜值长图导出"
      data-testid="weekly-report-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[820px] max-h-[92vh] sm:max-h-[90vh] rounded-[16px] bg-[var(--qh-surface)] border border-[var(--qh-border)] qh-float-shadow flex flex-col overflow-hidden">
        {/* Sticky Header */}
        <header className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-[var(--qh-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-[10px] bg-[var(--qh-accent-tint)] border border-[var(--qh-accent-border)] text-[var(--qh-accent)] flex items-center justify-center shrink-0">
              <ImageSquare size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-tight text-[var(--qh-ink)]">
                  本周备考战报长图
                </h2>
                <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)] whitespace-nowrap">
                  {metrics.weekBadgeLabel}
                </span>
              </div>
              <p className="mt-0.5 text-[11.5px] sm:text-[12px] text-[var(--qh-ink-secondary)]">
                个人复盘用图 · 含个人资料和自律记录 · 仅在本机生成
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Light / Dark Poster Theme Switcher */}
            <div
              role="radiogroup"
              aria-label="战报长图主题风格切换"
              className="inline-flex items-center gap-1 rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={cardTheme === 'light'}
                data-testid="weekly-report-theme-light"
                onClick={() => setCardTheme('light')}
                className={`inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap transition qh-focus-ring ${
                  cardTheme === 'light'
                    ? 'bg-[var(--qh-surface)] text-[var(--qh-ink)] shadow-[0_1px_2px_rgba(20,36,30,0.1)]'
                    : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <Sun
                  size={13}
                  weight={cardTheme === 'light' ? 'fill' : 'duotone'}
                  className={cardTheme === 'light' ? 'text-[var(--qh-accent)]' : ''}
                />
                <span>草本浅色</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={cardTheme === 'dark'}
                data-testid="weekly-report-theme-dark"
                onClick={() => setCardTheme('dark')}
                className={`inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap transition qh-focus-ring ${
                  cardTheme === 'dark'
                    ? 'bg-[#1B7F5C] text-white shadow-[0_1px_2px_rgba(27,127,92,0.25)]'
                    : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                }`}
              >
                <MoonStars
                  size={13}
                  weight={cardTheme === 'dark' ? 'fill' : 'duotone'}
                />
                <span>深林夜间</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭本周战报预览"
              data-testid="weekly-report-close-btn"
              className="p-1.5 rounded-[8px] text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)] hover:bg-[var(--qh-surface-subtle)] transition qh-focus-ring"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        {/* Scrollable Preview & Summary Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 bg-[var(--qh-canvas)]">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Left / Center: Live HiDPI PNG Poster Preview */}
            <div className="md:col-span-7 flex flex-col items-center min-w-0">
              <div className="w-full max-w-[380px] rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-2.5 shadow-[var(--qh-shadow-card)]">
                {renderError ? (
                  <div className="aspect-[540/920] w-full rounded-[10px] border border-dashed border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] flex flex-col items-center justify-center p-6 text-center gap-2">
                    <Warning size={26} weight="duotone" className="text-[var(--qh-warn)]" />
                    <p className="text-[13px] font-semibold text-[var(--qh-ink)]">
                      {renderError}
                    </p>
                  </div>
                ) : artifact?.dataUrl ? (
                  <img
                    src={artifact.dataUrl}
                    alt={`${metrics.targetHeadline} ${metrics.weekBadgeLabel} 备考战报长图预览`}
                    data-testid="weekly-report-preview-img"
                    className={`block w-full h-auto rounded-[10px] border border-[var(--qh-border)] transition-opacity duration-150 ${
                      isRendering ? 'opacity-70' : 'opacity-100'
                    }`}
                  />
                ) : (
                  <div className="aspect-[540/920] w-full rounded-[10px] bg-[var(--qh-surface)] flex items-center justify-center text-[12.5px] text-[var(--qh-ink-muted)]">
                    正在绘制 2× 超清战报长图...
                  </div>
                )}
              </div>
              <p className="mt-2 font-mono-num text-[11px] text-[var(--qh-ink-muted)] text-center">
                {cardTheme === 'light' ? '草本宣纸浅色' : '深林夜间高对比'} ·{' '}
                {outputWidth} × {outputHeight} px · 纯本地离线生成
              </p>
            </div>

            {/* Right: Concise Weekly Telemetry Highlights & Action Prescription Recap */}
            <div className="md:col-span-5 space-y-3 min-w-0">
              <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--qh-ink)]">
                    <CalendarBlank
                      size={15}
                      weight="duotone"
                      className="text-[var(--qh-accent)]"
                    />
                    <span>本期战报速览</span>
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                    距初试 {metrics.daysUntilExam} 天
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-2.5 py-2">
                    <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                      本周累计专注
                    </div>
                    <div className="mt-0.5 font-mono-num text-[15px] font-bold text-[var(--qh-ink)]">
                      {metrics.weeklyFocusHours.toFixed(1)} 小时
                    </div>
                  </div>
                  <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-2.5 py-2">
                    <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                      连续打卡
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 font-mono-num text-[15px] font-bold text-[var(--qh-ink)]">
                      <Fire size={14} weight="duotone" className="text-[var(--qh-accent)]" />
                      <span>{metrics.streakDays} 天</span>
                    </div>
                  </div>
                  <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-2.5 py-2">
                    <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                      本周闪卡复习
                    </div>
                    <div className="mt-0.5 font-mono-num text-[15px] font-bold text-[var(--qh-ink)]">
                      {metrics.flashcardsReviewedThisWeek} 张
                    </div>
                  </div>
                  <div className="rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-canvas)] px-2.5 py-2">
                    <div className="text-[10.5px] text-[var(--qh-ink-muted)]">
                      错题清零 / 待清
                    </div>
                    <div className="mt-0.5 font-mono-num text-[15px] font-bold text-[var(--qh-ink)]">
                      {metrics.mistakesCleared} / {metrics.mistakesPending}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-[12px] border border-[var(--qh-border)] bg-[var(--qh-surface)] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--qh-ink)]">
                    <Plant
                      size={15}
                      weight="duotone"
                      className="text-[var(--qh-accent)]"
                    />
                    <span>青禾成长标本</span>
                  </span>
                  <span className="font-mono-num text-[11px] text-[var(--qh-ink-muted)]">
                    {metrics.botanical.speciesName} · Stage {metrics.botanical.stageRoman}
                  </span>
                </div>
                <p className="text-[13px] font-semibold text-[var(--qh-accent-ink)]">
                  {metrics.botanical.stageName}（{metrics.botanical.vitalityLabel}）
                </p>
                <p className="text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                  {metrics.botanical.stageNote}
                </p>
              </div>

              <div className="rounded-[12px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--qh-accent-ink)]">
                    <Sparkle size={14} weight="fill" />
                    <span>下周 Top-1 提分处方</span>
                  </span>
                  <span className="rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-accent-ink)]">
                    {metrics.nextWeekTopAction.badge}
                  </span>
                </div>
                <p className="text-[13px] font-semibold leading-snug text-[var(--qh-ink)]">
                  {metrics.nextWeekTopAction.title}
                </p>
                <p className="text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                  {metrics.nextWeekTopAction.detail}
                </p>
              </div>

              {feedback && (
                <div
                  role="status"
                  data-testid="weekly-report-feedback"
                  className={`rounded-[11px] border px-3 py-2.5 text-[12px] leading-relaxed flex items-start gap-2 ${
                    feedback.tone === 'success'
                      ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                      : 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                  }`}
                >
                  {feedback.tone === 'success' ? (
                    <CheckCircle size={15} weight="fill" className="shrink-0 mt-0.5" />
                  ) : (
                    <Warning size={15} weight="fill" className="shrink-0 mt-0.5" />
                  )}
                  <span className="min-w-0 break-words">{feedback.text}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <footer className="shrink-0 px-4 sm:px-5 py-3 border-t border-[var(--qh-border)] bg-[var(--qh-surface)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <span className="text-[11.5px] text-[var(--qh-ink-muted)] hidden sm:inline">
            按 ESC 关闭 · 图片全程仅在本地生成，不上传任何服务器
          </span>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleCopyClipboard}
              disabled={copying || isRendering}
              data-testid="weekly-report-copy-btn"
              className="qh-focus-ring inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)] hover:border-[var(--qh-accent)] hover:text-[var(--qh-accent-ink)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--qh-ink)] transition disabled:opacity-60"
            >
              {copiedRecently ? (
                <>
                  <Check size={15} weight="bold" className="text-[var(--qh-accent)]" />
                  <span>已复制到剪贴板</span>
                </>
              ) : (
                <>
                  <Copy size={15} weight="duotone" className="text-[var(--qh-accent)]" />
                  <span>{copying ? '正在复制...' : '复制个人长图'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading || isRendering}
              data-testid="weekly-report-download-btn"
              className="qh-focus-ring inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[var(--qh-accent)] hover:bg-[var(--qh-accent-hover)] px-4 py-2 text-[12.5px] font-semibold text-white shadow-[0_1px_2px_rgba(27,127,92,0.22)] transition disabled:opacity-60"
            >
              <DownloadSimple size={15} weight="bold" />
              <span>{downloading ? '正在导出...' : '下载高颜值长图 PNG'}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
