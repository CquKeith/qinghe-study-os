import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowClockwise,
  Camera,
  Cards,
  Check,
  CheckCircle,
  ClipboardText,
  Clock,
  Copy,
  Desktop,
  DeviceMobile,
  Image as ImageIcon,
  QrCode,
  ShieldCheck,
  UploadSimple,
  WarningCircle,
  WifiHigh,
  X,
} from '@phosphor-icons/react';
import { desktopBridge } from '../../services/desktopBridge';
import { buildLanFsrsDueSnapshot } from '../../store/slices/flashcardsFeynmanSlice';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  LanFsrsRatingKey,
  LanFsrsReviewedEvent,
  LanSnapPhotoPayload,
  LanSnapSessionInfo,
  LanSnapTargetKind,
} from '../../types';

export interface LanSnapModalProps {
  open: boolean;
  targetKind: LanSnapTargetKind;
  onClose: () => void;
  onPhotoReceived: (payload: { imageDataUrl: string; fileName: string }) => void;
}

interface ReceivedPhotoPreview {
  imageDataUrl: string;
  fileName: string;
  sizeBytes: number;
  receivedAt: string;
  source: 'lan' | 'local';
}

interface PhoneFsrsSyncLogItem {
  reviewId: string;
  cardId: string;
  cardFront: string;
  rating: LanFsrsRatingKey;
  receivedAt: string;
}

const RATING_BADGE_META: Record<
  LanFsrsRatingKey,
  { label: string; className: string }
> = {
  again: {
    label: '重来',
    className:
      'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]',
  },
  hard: {
    label: '困难',
    className:
      'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]',
  },
  good: {
    label: '记得',
    className:
      'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]',
  },
  easy: {
    label: '简单',
    className:
      'border-[var(--qh-accent-border)] bg-[var(--qh-surface)] text-[var(--qh-accent-ink)]',
  },
};

const MAX_LOCAL_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_RESIZE_DIMENSION = 1600;

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatByteSize(sizeBytes: number): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return '0 KB';
  if (sizeBytes >= 1024 * 1024) {
    return `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
}

function formatReceivedTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '刚刚';
  return date.toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function buildSafeQrDataUri(qrSvg: string): string | null {
  const trimmed = qrSvg.trim();
  if (
    !trimmed.startsWith('<svg ') ||
    !trimmed.endsWith('</svg>') ||
    /<script\b/i.test(trimmed)
  ) {
    return null;
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(trimmed)}`;
}

async function prepareLocalImageDataUrl(
  file: File
): Promise<{ imageDataUrl: string; fileName: string; sizeBytes: number }> {
  if (file.size > MAX_LOCAL_IMAGE_BYTES) {
    throw new Error('图片体积超过 10 MB 上限，请压缩或裁剪后再上传。');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        resolve(reader.result);
      } else {
        reject(new Error('仅支持 JPG / PNG / WebP 等常见图片格式。'));
      }
    };
    reader.onerror = () => reject(new Error('读取本地图片失败，请重试。'));
    reader.readAsDataURL(file);
  });

  // Optimize oversized images via Canvas so OCR / multimodal grading stays crisp and fast
  try {
    const resized = await new Promise<string | null>((resolve) => {
      const img = new window.Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h || Math.max(w, h) <= MAX_RESIZE_DIMENSION) {
          resolve(null);
          return;
        }
        const scale = MAX_RESIZE_DIMENSION / Math.max(w, h);
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const jpeg = canvas.toDataURL('image/jpeg', 0.88);
        resolve(jpeg.startsWith('data:image/') ? jpeg : null);
      };
      img.onerror = () => resolve(null);
      img.src = rawDataUrl;
    });

    if (resized) {
      const base64Part = resized.split(',')[1] || '';
      const approxBytes = Math.round((base64Part.length * 3) / 4);
      const baseName = (file.name || 'local-photo').replace(/\.[^.]+$/, '');
      return {
        imageDataUrl: resized,
        fileName: `${baseName}.jpg`,
        sizeBytes: approxBytes,
      };
    }
  } catch {
    // Fall back to original Data URL if Canvas resize is unavailable
  }

  return {
    imageDataUrl: rawDataUrl,
    fileName: file.name || `photo-${Date.now()}.jpg`,
    sizeBytes: file.size,
  };
}

export function LanSnapModal({
  open,
  targetKind,
  onClose,
  onPhotoReceived,
}: LanSnapModalProps) {
  const { state, dueFlashcardsByDeck } = useStudyStore();
  const [session, setSession] = useState<LanSnapSessionInfo | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(15 * 60);
  const [receivedPhoto, setReceivedPhoto] = useState<ReceivedPhotoPreview | null>(
    null
  );
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isProcessingLocalFile, setIsProcessingLocalFile] = useState(false);
  const [syncedDueCount, setSyncedDueCount] = useState<number>(0);
  const [isSyncingDueCards, setIsSyncingDueCards] = useState(false);
  const [lastDueSyncAt, setLastDueSyncAt] = useState<string | null>(null);
  const [phoneSyncedCount, setPhoneSyncedCount] = useState<number>(0);
  const [phoneSyncLogs, setPhoneSyncLogs] = useState<PhoneFsrsSyncLogItem[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);
  const autoHandoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deliveredRef = useRef(false);
  const seenLogReviewIdsRef = useRef<Set<string>>(new Set());
  const stateRef = useRef(state);
  stateRef.current = state;
  const onPhotoReceivedRef = useRef(onPhotoReceived);
  onPhotoReceivedRef.current = onPhotoReceived;

  const isScratchpad = targetKind === 'scratchpad_grade';
  const isFsrsPrimary = targetKind === 'fsrs_flashcards';

  const totalDueFlashcardsCount = useMemo(
    () =>
      dueFlashcardsByDeck.english_vocab.length +
      dueFlashcardsByDeck.math_formula.length +
      dueFlashcardsByDeck.bio_term.length +
      dueFlashcardsByDeck.custom.length,
    [dueFlashcardsByDeck]
  );

  const pushDueCardsToBridge = useCallback(async () => {
    setIsSyncingDueCards(true);
    const snapshot = buildLanFsrsDueSnapshot(stateRef.current);
    try {
      const res = await desktopBridge.syncLanFsrsDueCards(snapshot);
      setSyncedDueCount(res.ok ? res.dueCount : snapshot.totalDue);
      setLastDueSyncAt(new Date().toISOString());
    } catch {
      setSyncedDueCount(snapshot.totalDue);
    } finally {
      setIsSyncingDueCards(false);
    }
  }, []);

  const clearAutoHandoffTimer = useCallback(() => {
    if (autoHandoffTimerRef.current) {
      clearTimeout(autoHandoffTimerRef.current);
      autoHandoffTimerRef.current = null;
    }
  }, []);

  const stopActiveSession = useCallback(async () => {
    const sid = activeSessionIdRef.current;
    activeSessionIdRef.current = null;
    if (!sid) return;
    try {
      await desktopBridge.stopLanSnapSession(sid);
    } catch {
      // Ignore cleanup errors during modal teardown
    }
  }, []);

  const deliverPhotoOnce = useCallback(
    (photo: { imageDataUrl: string; fileName: string }) => {
      if (deliveredRef.current) return;
      deliveredRef.current = true;
      clearAutoHandoffTimer();
      onPhotoReceivedRef.current(photo);
    },
    [clearAutoHandoffTimer]
  );

  const schedulePhotoConfirmation = useCallback(
    (preview: ReceivedPhotoPreview) => {
      clearAutoHandoffTimer();
      deliveredRef.current = false;
      setErrorMessage(null);
      setReceivedPhoto(preview);

      // Show instant thumbnail confirmation, then seamlessly hand off to parent
      autoHandoffTimerRef.current = setTimeout(() => {
        autoHandoffTimerRef.current = null;
        deliverPhotoOnce({
          imageDataUrl: preview.imageDataUrl,
          fileName: preview.fileName,
        });
      }, 1200);
    },
    [clearAutoHandoffTimer, deliverPhotoOnce]
  );

  const startFreshSession = useCallback(async () => {
    clearAutoHandoffTimer();
    deliveredRef.current = false;
    setIsStarting(true);
    setErrorMessage(null);
    setCopiedUrl(false);
    setReceivedPhoto(null);

    try {
      const result = await desktopBridge.startLanSnapSession(targetKind);
      if (!result.ok || !result.session) {
        setSession(null);
        activeSessionIdRef.current = null;
        setErrorMessage(
          result.error || '未能启动局域网扫码传图服务，请改用下方本地选图。'
        );
        return;
      }

      activeSessionIdRef.current = result.session.sessionId;
      setSession(result.session);
      void pushDueCardsToBridge();

      const expiresMs = Date.parse(result.session.expiresAt);
      if (Number.isFinite(expiresMs)) {
        setRemainingSeconds(Math.max(0, Math.floor((expiresMs - Date.now()) / 1000)));
      } else {
        setRemainingSeconds(15 * 60);
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setSession(null);
      activeSessionIdRef.current = null;
      setErrorMessage(`启动局域网扫码通道异常：${detail}`);
    } finally {
      setIsStarting(false);
    }
  }, [clearAutoHandoffTimer, pushDueCardsToBridge, targetKind]);

  // Keep modal due-card badge synchronized with store updates while open
  useEffect(() => {
    if (!open) return;
    setSyncedDueCount(totalDueFlashcardsCount);
  }, [open, totalDueFlashcardsCount]);

  // Lifecycle: start bridge + subscribe on open; clean up & destroy port on close/unmount
  useEffect(() => {
    if (!open) {
      clearAutoHandoffTimer();
      setReceivedPhoto(null);
      setErrorMessage(null);
      setCopiedUrl(false);
      setSession(null);
      setPhoneSyncedCount(0);
      setPhoneSyncLogs([]);
      seenLogReviewIdsRef.current.clear();
      void stopActiveSession();
      return;
    }

    let cancelled = false;
    const unsubscribePhoto = desktopBridge.onLanSnapPhotoReceived(
      (payload: LanSnapPhotoPayload) => {
        if (cancelled) return;
        const currentSid = activeSessionIdRef.current;
        if (currentSid && payload.sessionId && payload.sessionId !== currentSid) {
          return;
        }
        if (
          typeof payload.imageDataUrl !== 'string' ||
          !payload.imageDataUrl.startsWith('data:image/')
        ) {
          return;
        }
        schedulePhotoConfirmation({
          imageDataUrl: payload.imageDataUrl,
          fileName: payload.fileName || 'lan-snap.jpg',
          sizeBytes: payload.sizeBytes || 0,
          receivedAt: payload.receivedAt || new Date().toISOString(),
          source: 'lan',
        });
      }
    );

    const unsubscribeFsrs = desktopBridge.onLanFsrsReviewed(
      (payload: LanFsrsReviewedEvent) => {
        if (cancelled || !payload || !Array.isArray(payload.reviews)) return;
        const freshEntries: PhoneFsrsSyncLogItem[] = [];
        const cardMap = new Map(
          stateRef.current.flashcards.map((c) => [c.id, c.front])
        );
        for (const rev of payload.reviews) {
          if (!rev?.reviewId || seenLogReviewIdsRef.current.has(rev.reviewId)) {
            continue;
          }
          seenLogReviewIdsRef.current.add(rev.reviewId);
          freshEntries.push({
            reviewId: rev.reviewId,
            cardId: rev.cardId,
            cardFront: cardMap.get(rev.cardId) || rev.cardId,
            rating: rev.rating,
            receivedAt: payload.receivedAt || rev.reviewedAt || new Date().toISOString(),
          });
        }
        if (freshEntries.length > 0) {
          setPhoneSyncedCount((prev) => prev + freshEntries.length);
          setPhoneSyncLogs((prev) => [...freshEntries.reverse(), ...prev].slice(0, 6));
        }
      }
    );

    void pushDueCardsToBridge();
    void startFreshSession();

    return () => {
      cancelled = true;
      unsubscribePhoto();
      unsubscribeFsrs();
      clearAutoHandoffTimer();
      void stopActiveSession();
    };
  }, [
    open,
    pushDueCardsToBridge,
    startFreshSession,
    stopActiveSession,
    schedulePhotoConfirmation,
    clearAutoHandoffTimer,
  ]);

  // Live expiry countdown ticker for desktop live sessions
  useEffect(() => {
    if (!open || !session?.isDesktopLive) return;
    const expiresMs = Date.parse(session.expiresAt);
    if (!Number.isFinite(expiresMs)) return;

    const tick = () => {
      setRemainingSeconds(Math.max(0, Math.floor((expiresMs - Date.now()) / 1000)));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [open, session]);

  const handleClose = useCallback(() => {
    clearAutoHandoffTimer();
    void stopActiveSession();
    onClose();
  }, [clearAutoHandoffTimer, stopActiveSession, onClose]);

  // Escape key closes ONLY LanSnapModal (stops propagation to underlying modals)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, handleClose]);

  const handleLocalFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        setErrorMessage('请选择有效的图片文件（支持 JPG / PNG / WebP）。');
        return;
      }
      setIsProcessingLocalFile(true);
      setErrorMessage(null);
      try {
        const prepared = await prepareLocalImageDataUrl(file);
        schedulePhotoConfirmation({
          imageDataUrl: prepared.imageDataUrl,
          fileName: prepared.fileName,
          sizeBytes: prepared.sizeBytes,
          receivedAt: new Date().toISOString(),
          source: 'local',
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        setErrorMessage(detail);
      } finally {
        setIsProcessingLocalFile(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [schedulePhotoConfirmation]
  );

  // Support Ctrl+V / Cmd+V image paste directly while modal is open
  useEffect(() => {
    if (!open) return;
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items || items.length === 0) return;
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            event.preventDefault();
            event.stopPropagation();
            const ext = item.type.includes('png')
              ? 'png'
              : item.type.includes('webp')
                ? 'webp'
                : 'jpg';
            const file = new File([blob], `clipboard-${Date.now()}.${ext}`, {
              type: item.type,
            });
            void handleLocalFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste, true);
    return () => window.removeEventListener('paste', handlePaste, true);
  }, [open, handleLocalFile]);

  const handleCopyUrl = useCallback(async () => {
    if (!session?.url) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(session.url);
      } else {
        const input = document.createElement('input');
        input.value = session.url;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setErrorMessage('复制链接失败，请手动选中上方局域网地址复制。');
    }
  }, [session?.url]);

  const handleRetake = useCallback(() => {
    clearAutoHandoffTimer();
    deliveredRef.current = false;
    setReceivedPhoto(null);
    setErrorMessage(null);
  }, [clearAutoHandoffTimer]);

  const qrDataUri = useMemo(
    () => (session?.qrSvg ? buildSafeQrDataUri(session.qrSvg) : null),
    [session?.qrSvg]
  );

  if (!open) return null;

  const isExpired = Boolean(session?.isDesktopLive && remainingSeconds <= 0);
  const isLoopbackOnly = Boolean(
    session?.isDesktopLive && session.lanIp === '127.0.0.1'
  );

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0D1512]/55 p-3 sm:p-4 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lan-snap-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <div className="flex w-full max-w-[700px] max-h-[90vh] flex-col overflow-hidden rounded-[18px] border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] qh-float-shadow">
        {/* Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 border-b border-[var(--qh-border)] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)] sm:h-10 sm:w-10">
              <QrCode size={21} weight="duotone" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="lan-snap-modal-title"
                  className="text-[15.5px] font-bold tracking-tight text-[var(--qh-ink)] sm:text-[17px]"
                >
                  {isFsrsPrimary
                    ? '手机局域网伴侣 · 今日 FSRS 闪卡双向同步'
                    : isScratchpad
                      ? '手机局域网伴侣 · 演草纸秒传 & 今日 FSRS 闪卡'
                      : '手机局域网伴侣 · 拍照传错题 & 今日 FSRS 闪卡'}
                </h2>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                  <WifiHigh size={12} weight="bold" />
                  <span>{session?.isDesktopLive ? '局域网直连就绪' : '网页兼容模式'}</span>
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                {isScratchpad
                  ? '同 Wi-Fi 一码双用：既可拍摄手写演草纸秒传批改，也可在手机顶部切至「今日 FSRS 闪卡」随时刷词并实时回写记忆曲线。'
                  : '同 Wi-Fi 一码双用：既可拍摄纸质错题秒传电脑入库，也可在手机顶部切至「今日 FSRS 闪卡」随时翻卡评分并实时回写。'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="关闭局域网扫码窗口"
            className="qh-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-[var(--qh-ink-secondary)] transition-colors hover:border-[var(--qh-border)] hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        {/* Hidden file input shared by both Web fallback and Desktop secondary upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          className="hidden"
          onChange={(event) => {
            void handleLocalFile(event.target.files?.[0]);
          }}
        />

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-6 sm:py-5">
          {/* Dual-Mode Capability Strip */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex min-w-0 items-start gap-2.5 rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3 py-2.5">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] text-[var(--qh-accent-ink)]">
                <Camera size={15} weight="duotone" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[var(--qh-ink)]">
                  模式 1 · 拍照传错题 / 演草纸
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                  后置镜头拍照自动高清压缩，同 Wi-Fi 秒传回电脑内存（零云端、零落盘）。
                </p>
              </div>
            </div>

            <div className="flex min-w-0 items-start gap-2.5 rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-2.5">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] text-[var(--qh-accent-ink)]">
                <Cards size={15} weight="duotone" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[var(--qh-accent-ink)]">
                  模式 2 · 手机刷今日 FSRS 闪卡
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--qh-ink-secondary)]">
                  手机端翻卡听发音、4 档评分（重来/困难/记得/简单），0.5 秒内双向同步回电脑。
                </p>
              </div>
            </div>
          </div>

          {/* Live FSRS Bidirectional Sync Telemetry */}
          <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--qh-ink)]">
                  <Cards size={15} weight="duotone" className="text-[var(--qh-accent)]" />
                  <span>今日 FSRS 双向同步状态</span>
                </span>
                <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                  已同步至手机 {syncedDueCount} 张到期卡
                </span>
                <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-ink)]">
                  实时回传 {phoneSyncedCount} 条
                </span>
                <span className="font-mono-num text-[11px] text-[var(--qh-ink-secondary)]">
                  今日已刷 {state.vocabReviewedToday}/{state.dailyVocabGoal}
                </span>
              </div>

              <button
                type="button"
                disabled={isSyncingDueCards}
                onClick={() => void pushDueCardsToBridge()}
                className="qh-focus-ring inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-ink)] transition-colors hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)] disabled:opacity-60"
              >
                <ArrowClockwise
                  size={12}
                  weight="bold"
                  className={isSyncingDueCards ? 'animate-spin' : ''}
                />
                <span>{isSyncingDueCards ? '推送中...' : '刷新推送到期卡'}</span>
              </button>
            </div>

            {phoneSyncLogs.length > 0 ? (
              <div className="mt-2.5 space-y-1.5 border-t border-[var(--qh-border)] pt-2">
                {phoneSyncLogs.map((entry) => {
                  const badge = RATING_BADGE_META[entry.rating];
                  return (
                    <div
                      key={entry.reviewId}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[11.5px]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="font-mono-num shrink-0 text-[10.5px] text-[var(--qh-ink-muted)]">
                          {formatReceivedTime(entry.receivedAt)}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium text-[var(--qh-ink)]">
                          {entry.cardFront}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--qh-ink-muted)]">
                <span>
                  手机扫码后点击顶部「今日 FSRS 闪卡」，每次评分将实时回写并记录在此。
                </span>
                {lastDueSyncAt && (
                  <span className="font-mono-num shrink-0">
                    最近推送 {formatReceivedTime(lastDueSyncAt)}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-3.5 py-3 text-xs leading-relaxed text-[var(--qh-danger)]">
              <WarningCircle size={17} weight="fill" className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">{errorMessage}</div>
            </div>
          )}

          {/* Instant Thumbnail Confirmation Card */}
          {receivedPhoto ? (
            <div className="rounded-2xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div
                  className="flex h-36 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--qh-accent-border)] p-1.5 sm:w-44"
                  style={{ backgroundColor: '#FFFFFF' }}
                >
                  <img
                    src={receivedPhoto.imageDataUrl}
                    alt="已接收的照片缩略图"
                    className="max-h-full max-w-full rounded-lg object-contain"
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex items-center gap-2 text-[var(--qh-accent-ink)]">
                    <CheckCircle size={20} weight="fill" className="shrink-0" />
                    <span className="text-sm font-bold">
                      {receivedPhoto.source === 'lan'
                        ? '已收到手机回传照片 · 正在自动导入'
                        : '已载入本地照片 · 正在自动导入'}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-[var(--qh-ink-secondary)]">
                    <div className="truncate font-medium text-[var(--qh-ink)]">
                      {receivedPhoto.fileName}
                    </div>
                    <div className="font-mono-num flex flex-wrap items-center gap-3 text-[11px]">
                      <span>大小 {formatByteSize(receivedPhoto.sizeBytes)}</span>
                      <span>接收时间 {formatReceivedTime(receivedPhoto.receivedAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        deliverPhotoOnce({
                          imageDataUrl: receivedPhoto.imageDataUrl,
                          fileName: receivedPhoto.fileName,
                        })
                      }
                      className="qh-focus-ring inline-flex items-center gap-1.5 rounded-xl bg-[var(--qh-accent)] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--qh-accent-hover)]"
                    >
                      <Check size={15} weight="bold" />
                      <span>立即使用这张照片</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRetake}
                      className="qh-focus-ring inline-flex items-center gap-1.5 rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-2 text-xs font-medium text-[var(--qh-ink)] transition-colors hover:bg-[var(--qh-surface-subtle)]"
                    >
                      <ArrowClockwise size={14} weight="bold" />
                      <span>重新拍摄 / 换一张</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : isStarting ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] py-12 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                <WifiHigh size={22} weight="duotone" className="qh-pulse-dot" />
              </div>
              <div className="text-sm font-semibold text-[var(--qh-ink)]">
                正在初始化局域网临时传图通道...
              </div>
              <div className="text-xs text-[var(--qh-ink-secondary)]">
                自动分配空闲端口并生成一次性加密令牌与扫描二维码
              </div>
            </div>
          ) : session?.isDesktopLive ? (
            /* Desktop Live Mode: Crisp White-Framed QR + LAN URL Copy + Live Waiting Indicator */
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[216px_minmax(0,1fr)]">
              {/* Left Column: Crisp White-Framed Scannable QR Card */}
              <div className="flex min-w-0 flex-col items-center rounded-2xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3">
                <div
                  className="relative flex items-center justify-center rounded-xl border border-[#DCE5DF] p-2 shadow-sm"
                  style={{ backgroundColor: '#FFFFFF' }}
                >
                  {qrDataUri ? (
                    <img
                      src={qrDataUri}
                      alt="青禾学律局域网扫码伴侣二维码"
                      draggable={false}
                      className={`block h-[168px] w-[168px] select-none transition-opacity sm:h-[176px] sm:w-[176px] ${
                        isExpired ? 'opacity-20' : 'opacity-100'
                      }`}
                    />
                  ) : (
                    <div className="flex h-[168px] w-[168px] items-center justify-center text-xs text-[#52665E] sm:h-[176px] sm:w-[176px]">
                      二维码生成失败
                    </div>
                  )}

                  {isExpired && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-[#0D1512]/70 p-3 text-center">
                      <span className="text-xs font-semibold text-[#EBF3EF]">
                        本次扫码口令已过期
                      </span>
                      <button
                        type="button"
                        onClick={() => void startFreshSession()}
                        className="qh-focus-ring inline-flex items-center gap-1.5 rounded-lg bg-[#1B7F5C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#15694B]"
                      >
                        <ArrowClockwise size={13} weight="bold" />
                        <span>重新生成</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Countdown + Refresh */}
                <div className="mt-3 flex w-full items-center justify-between gap-2 px-1">
                  <div
                    className={`font-mono-num inline-flex items-center gap-1.5 text-xs font-medium ${
                      remainingSeconds <= 120
                        ? 'text-[var(--qh-warn)]'
                        : 'text-[var(--qh-ink-secondary)]'
                    }`}
                  >
                    <Clock size={14} weight="duotone" />
                    <span>
                      {isExpired
                        ? '已过期'
                        : `有效倒计时 ${formatCountdown(remainingSeconds)}`}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void startFreshSession()}
                    title="更换新令牌与二维码"
                    className="qh-focus-ring inline-flex items-center gap-1 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-1 text-[11px] font-medium text-[var(--qh-ink-secondary)] transition-colors hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)]"
                  >
                    <ArrowClockwise size={12} weight="bold" />
                    <span>刷新</span>
                  </button>
                </div>
              </div>

              {/* Right Column: Live Status, Steps, Copyable LAN URL & Local Fallback */}
              <div className="flex min-w-0 flex-col justify-between gap-3">
                {/* Live Waiting Status Indicator */}
                <div className="rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[var(--qh-accent-ink)]">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full bg-[var(--qh-accent)] ${
                          isExpired ? 'opacity-40' : 'qh-pulse-dot'
                        }`}
                      />
                      <span className="truncate">
                        {isExpired
                          ? '临时端口已自动关闭，请点击左侧刷新'
                          : '正在实时监听，等待手机拍照传图或刷闪卡回传...'}
                      </span>
                    </div>
                  </div>
                  <div className="font-mono-num mt-1 flex items-center gap-1.5 text-[11px] text-[var(--qh-ink-secondary)]">
                    <DeviceMobile size={13} weight="duotone" className="shrink-0" />
                    <span className="truncate">
                      局域网节点 {session.lanIp}:{session.port}
                    </span>
                  </div>
                </div>

                {isLoopbackOnly && (
                  <div className="flex items-start gap-2 rounded-xl border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--qh-warn)]">
                    <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
                    <span>
                      未检测到本机私网 Wi-Fi IPv4（当前回落为 127.0.0.1），请确认电脑已接入路由器 Wi-Fi 后点击「刷新」，或直接使用下方本地选图。
                    </span>
                  </div>
                )}

                {/* Concise 3-Step Guide */}
                <ol className="space-y-2 text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--qh-surface-subtle)] text-[10px] font-bold text-[var(--qh-ink)] border border-[var(--qh-border)]">
                      1
                    </span>
                    <span>
                      确认手机与电脑连接在
                      <strong className="font-semibold text-[var(--qh-ink)]"> 同一局域网 Wi-Fi </strong>
                      （手机个人热点同样支持）。
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--qh-surface-subtle)] text-[10px] font-bold text-[var(--qh-ink)] border border-[var(--qh-border)]">
                      2
                    </span>
                    <span>
                      使用手机原生相机或浏览器扫一扫左侧二维码，即可拍照直传或切换顶部「今日 FSRS 闪卡」开始刷卡。
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--qh-surface-subtle)] text-[10px] font-bold text-[var(--qh-ink)] border border-[var(--qh-border)]">
                      3
                    </span>
                    <span>
                      照片仅存本机内存不落盘；手机端 FSRS 评分 0.5 秒内自动回写电脑曲线与今日打卡连胜。
                    </span>
                  </li>
                </ol>

                {/* LAN URL + 1-Click Copy */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-[var(--qh-ink-muted)]">
                    局域网直传地址（若不便扫码可直接复制发送到手机浏览器打开）
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1.5">
                    <code className="font-mono-num min-w-0 flex-1 truncate text-[11.5px] text-[var(--qh-ink)]">
                      {session.url}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl()}
                      className="qh-focus-ring inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-ink)] transition-colors hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)]"
                    >
                      {copiedUrl ? (
                        <>
                          <Check size={13} weight="bold" className="text-[var(--qh-accent)]" />
                          <span className="text-[var(--qh-accent-ink)]">已复制</span>
                        </>
                      ) : (
                        <>
                          <Copy size={13} weight="bold" />
                          <span>复制链接</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Secondary Local Upload Convenience */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] pt-2.5 text-[11.5px] text-[var(--qh-ink-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <ClipboardText size={14} weight="duotone" />
                    <span>也支持 Ctrl+V / ⌘V 粘贴截图</span>
                  </span>
                  <button
                    type="button"
                    disabled={isProcessingLocalFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="qh-focus-ring inline-flex items-center gap-1.5 font-semibold text-[var(--qh-accent-ink)] hover:underline disabled:opacity-50"
                  >
                    <UploadSimple size={14} weight="bold" />
                    <span>改为选取电脑本地图片</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Web Fallback Mode: Graceful Desktop Notice + 1-Click Direct File/Photo Picker */
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] p-4">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] text-[var(--qh-warn)]">
                  <Desktop size={19} weight="duotone" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm font-bold text-[var(--qh-ink)]">
                    同 Wi-Fi 手机扫码秒传需使用青禾学律桌面端（Win11 / macOS）
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--qh-ink-secondary)]">
                    当前运行于浏览器网页版，受浏览器安全沙盒限制无法在本机监听局域网端口。桌面客户端内置零依赖本地局域网传图桥接，手机扫码即可 0.3 秒直传回电脑；在网页版中，您可以直接通过下方一键选图或剪贴板粘贴无缝完成相同识别流程。
                  </p>
                </div>
              </div>

              {/* Direct 1-Click File / Photo Picker Dropzone */}
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setIsDraggingFile(false);
                  const droppedFile = event.dataTransfer.files?.[0];
                  void handleLocalFile(droppedFile);
                }}
                className={`flex flex-col items-center justify-center gap-3.5 rounded-2xl border-2 border-dashed px-5 py-8 text-center transition-colors ${
                  isDraggingFile
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]'
                    : 'border-[var(--qh-accent-border)] bg-[var(--qh-surface-subtle)] hover:border-[var(--qh-accent)]'
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] text-[var(--qh-accent-ink)] shadow-sm">
                  <Camera size={24} weight="duotone" />
                </div>

                <div className="space-y-1">
                  <div className="text-sm font-bold text-[var(--qh-ink)]">
                    {isScratchpad
                      ? '直接上传手写演草纸照片或粘贴截图'
                      : '直接上传纸质错题照片或粘贴截图'}
                  </div>
                  <div className="text-xs text-[var(--qh-ink-secondary)]">
                    支持拖拽图片到此处、点击一键选择文件，或按{' '}
                    <kbd className="font-mono-num rounded border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--qh-ink)]">
                      Ctrl+V / ⌘V
                    </kbd>{' '}
                    直接粘贴
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={isProcessingLocalFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="qh-focus-ring inline-flex items-center gap-2 rounded-xl bg-[var(--qh-accent)] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--qh-accent-hover)] disabled:opacity-60"
                  >
                    <UploadSimple size={16} weight="bold" />
                    <span>
                      {isProcessingLocalFile
                        ? '正在处理图片...'
                        : '一键选择本地照片 / 手机已传图片'}
                    </span>
                  </button>
                </div>

                <div className="font-mono-num inline-flex items-center gap-1.5 text-[11px] text-[var(--qh-ink-muted)]">
                  <ImageIcon size={13} weight="duotone" />
                  <span>支持 JPG / PNG / WebP · 上限 10 MB · 自动缩放优化至 1600px 以内</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer with Mandatory Privacy Assurance Badge */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="inline-flex min-w-0 items-center gap-2 text-xs font-medium text-[var(--qh-accent-ink)]">
            <ShieldCheck size={17} weight="duotone" className="shrink-0" />
            <span className="truncate sm:whitespace-normal">
              纯局域网本地传输 · 不经第三方云端 · 关窗即销毁端口
            </span>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="qh-focus-ring shrink-0 rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition-colors hover:bg-[var(--qh-subtle-hover)]"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

export default LanSnapModal;
