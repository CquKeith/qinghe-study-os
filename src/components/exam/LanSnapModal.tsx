import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowClockwise,
  ArrowsLeftRight,
  Camera,
  Cards,
  CaretDown,
  Check,
  CheckCircle,
  ClipboardText,
  Clock,
  Copy,
  Desktop,
  DeviceMobile,
  Headphones,
  Image as ImageIcon,
  ListChecks,
  QrCode,
  ShieldCheck,
  TerminalWindow,
  UploadSimple,
  WarningCircle,
  WifiHigh,
  Wrench,
  X,
} from '@phosphor-icons/react';
import { desktopBridge } from '../../services/desktopBridge';
import {
  applyLanCompanionMutations,
  buildLanCompanionSnapshot,
} from '../../services/lanCompanionSync';
import { buildLanFsrsDueSnapshot } from '../../store/slices/flashcardsFeynmanSlice';
import { useStudyStore } from '../../store/useStudyStore';
import type {
  LanCompanionApplyResult,
  LanCompanionMistakeInterval,
  LanCompanionSyncBatchEvent,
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
  onCompanionMutationsReceived?: (
    batch: LanCompanionSyncBatchEvent,
    previewResult: LanCompanionApplyResult
  ) => void;
}

interface ReceivedPhotoPreview {
  imageDataUrl: string;
  fileName: string;
  sizeBytes: number;
  receivedAt: string;
  source: 'lan' | 'local';
}

interface BidirectionalSyncLogItem {
  id: string;
  kind: 'fsrs' | 'mistake' | 'task';
  kindLabel: string;
  title: string;
  badgeLabel: string;
  badgeClassName: string;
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

const MISTAKE_INTERVAL_BADGE_META: Record<
  LanCompanionMistakeInterval,
  { label: string; className: string }
> = {
  1: {
    label: '1天重练',
    className:
      'border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] text-[var(--qh-danger)]',
  },
  3: {
    label: '3天巩固',
    className:
      'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]',
  },
  7: {
    label: '7天掌握',
    className:
      'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]',
  },
  21: {
    label: '21天已斩',
    className:
      'border-[var(--qh-accent-border)] bg-[var(--qh-surface)] text-[var(--qh-accent-ink)]',
  },
};

const MAX_LOCAL_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_RESIZE_DIMENSION = 1600;

export const WIN11_FIREWALL_RULE_DISPLAY_NAME = 'QingHe StudyOS LAN Companion';
export const WIN11_FIREWALL_CLEANUP_COMMAND = `Remove-NetFirewallRule -DisplayName "${WIN11_FIREWALL_RULE_DISPLAY_NAME}"`;

/**
 * Pure helper generating a safe temporary Windows 11 PowerShell inbound TCP
 * allow rule scoped strictly to Private network profiles for the active LAN
 * Companion port. Invalid ports safely fall back to 47821.
 */
export function buildWin11FirewallRuleCommand(port: number): string {
  const safePort =
    typeof port === 'number' &&
    Number.isFinite(port) &&
    Number.isInteger(port) &&
    port >= 1 &&
    port <= 65535
      ? port
      : 47821;
  return `New-NetFirewallRule -DisplayName "${WIN11_FIREWALL_RULE_DISPLAY_NAME}" -Direction Inbound -Protocol TCP -LocalPort ${safePort} -Profile Private -Action Allow`;
}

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
  onCompanionMutationsReceived,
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
  const [isPushingCompanion, setIsPushingCompanion] = useState(false);
  const [lastSyncPushAt, setLastSyncPushAt] = useState<string | null>(null);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [phoneSyncedCount, setPhoneSyncedCount] = useState<number>(0);
  const [syncLogs, setSyncLogs] = useState<BidirectionalSyncLogItem[]>([]);
  const [firewallDrawerOpen, setFirewallDrawerOpen] = useState(false);
  const [copiedFirewallCmd, setCopiedFirewallCmd] = useState(false);
  const [isSelfChecking, setIsSelfChecking] = useState(false);
  const [selfCheckResult, setSelfCheckResult] = useState<{
    status: 'pass' | 'warn' | 'info';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeSessionIdRef = useRef<string | null>(null);
  const autoHandoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deliveredRef = useRef(false);
  const seenLogIdsRef = useRef<Set<string>>(new Set());
  const seenCompanionApplyIdsRef = useRef<Set<string>>(new Set());
  const stateRef = useRef(state);
  stateRef.current = state;
  const onPhotoReceivedRef = useRef(onPhotoReceived);
  onPhotoReceivedRef.current = onPhotoReceived;
  const onCompanionMutationsReceivedRef = useRef(onCompanionMutationsReceived);
  onCompanionMutationsReceivedRef.current = onCompanionMutationsReceived;

  const isScratchpad = targetKind === 'scratchpad_grade';
  const isFsrsPrimary = targetKind === 'fsrs_flashcards';
  const isCompanionHub = targetKind === 'companion_hub';

  const totalDueFlashcardsCount = useMemo(
    () =>
      dueFlashcardsByDeck.english_vocab.length +
      dueFlashcardsByDeck.math_formula.length +
      dueFlashcardsByDeck.bio_term.length +
      dueFlashcardsByDeck.custom.length,
    [dueFlashcardsByDeck]
  );

  const companionPreviewSnapshot = useMemo(
    () => (open ? buildLanCompanionSnapshot(state) : null),
    [open, state]
  );

  const dueMistakesCount = companionPreviewSnapshot?.stats.dueMistakes ?? 0;
  const companionMistakesCount = companionPreviewSnapshot?.mistakes.length ?? 0;
  const todayTasksDone = companionPreviewSnapshot?.stats.todayTasksDone ?? 0;
  const todayTasksTotal = companionPreviewSnapshot?.stats.todayTasksTotal ?? 0;
  const audioReadyCount = companionPreviewSnapshot?.stats.audioReadyCount ?? 0;

  const pushAllSnapshotsToBridge = useCallback(async (isManual = false) => {
    setIsPushingCompanion(true);
    const currentState = stateRef.current;
    const fsrsSnapshot = buildLanFsrsDueSnapshot(currentState);
    const companionSnapshot = buildLanCompanionSnapshot(currentState);
    try {
      const [fsrsRes, companionRes] = await Promise.all([
        desktopBridge.syncLanFsrsDueCards(fsrsSnapshot).catch(() => ({
          ok: false,
          dueCount: fsrsSnapshot.totalDue,
        })),
        desktopBridge.syncLanCompanionSnapshot(companionSnapshot).catch(() => ({
          ok: false,
          dueMistakes: companionSnapshot.mistakes.length,
          taskCount: companionSnapshot.tasks.length,
        })),
      ]);
      setSyncedDueCount(fsrsRes.ok ? fsrsRes.dueCount : fsrsSnapshot.totalDue);
      const nowIso = new Date().toISOString();
      setLastSyncPushAt(nowIso);
      if (isManual) {
        const mCount = companionSnapshot.mistakes.length;
        const tCount = companionRes.ok
          ? companionRes.taskCount
          : companionSnapshot.tasks.length;
        setPushFeedback(
          `已推送 ${mCount} 道可刷错题（今日到期 ${companionSnapshot.stats.dueMistakes}）、${tCount} 项今日任务与 ${companionSnapshot.stats.audioReadyCount} 条听背词条`
        );
      }
    } catch {
      setSyncedDueCount(fsrsSnapshot.totalDue);
    } finally {
      setIsPushingCompanion(false);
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
          result.error || '未能启动局域网扫码伴侣服务，请改用下方本地选图。'
        );
        return;
      }

      activeSessionIdRef.current = result.session.sessionId;
      setSession(result.session);
      void pushAllSnapshotsToBridge(false);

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
  }, [clearAutoHandoffTimer, pushAllSnapshotsToBridge, targetKind]);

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
      setPushFeedback(null);
      setPhoneSyncedCount(0);
      setSyncLogs([]);
      setFirewallDrawerOpen(false);
      setCopiedFirewallCmd(false);
      setIsSelfChecking(false);
      setSelfCheckResult(null);
      seenLogIdsRef.current.clear();
      seenCompanionApplyIdsRef.current.clear();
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
        const freshEntries: BidirectionalSyncLogItem[] = [];
        const cardMap = new Map(
          stateRef.current.flashcards.map((c) => [c.id, c.front])
        );
        for (const rev of payload.reviews) {
          const logKey = `fsrs:${rev?.reviewId || ''}`;
          if (!rev?.reviewId || seenLogIdsRef.current.has(logKey)) {
            continue;
          }
          seenLogIdsRef.current.add(logKey);
          const badge = RATING_BADGE_META[rev.rating];
          freshEntries.push({
            id: logKey,
            kind: 'fsrs',
            kindLabel: 'FSRS 闪卡',
            title: cardMap.get(rev.cardId) || rev.cardId,
            badgeLabel: badge.label,
            badgeClassName: badge.className,
            receivedAt: payload.receivedAt || rev.reviewedAt || new Date().toISOString(),
          });
        }
        if (freshEntries.length > 0) {
          setPhoneSyncedCount((prev) => prev + freshEntries.length);
          setSyncLogs((prev) => [...freshEntries.reverse(), ...prev].slice(0, 8));
        }
      }
    );

    const unsubscribeCompanion = desktopBridge.onLanCompanionMutation(
      (batch: LanCompanionSyncBatchEvent) => {
        if (cancelled || !batch) return;
        const currentState = stateRef.current;
        const questionMap = new Map(
          currentState.questions.map((q) => [q.id, q.prompt])
        );
        const mistakeTitleMap = new Map(
          currentState.mistakes.map((m) => [
            m.id,
            questionMap.get(m.questionId) || m.errorTag || m.id,
          ])
        );
        const taskTitleMap = new Map(
          currentState.tasks.map((t) => [t.id, t.title])
        );

        const freshEntries: BidirectionalSyncLogItem[] = [];
        if (Array.isArray(batch.mistakeReviews)) {
          for (const rev of batch.mistakeReviews) {
            const logKey = `mistake:${rev?.mutationId || ''}`;
            if (!rev?.mutationId || seenLogIdsRef.current.has(logKey)) continue;
            seenLogIdsRef.current.add(logKey);
            const meta =
              MISTAKE_INTERVAL_BADGE_META[rev.intervalDays] ||
              MISTAKE_INTERVAL_BADGE_META[1];
            freshEntries.push({
              id: logKey,
              kind: 'mistake',
              kindLabel: '错题快刷',
              title: mistakeTitleMap.get(rev.mistakeId) || rev.mistakeId,
              badgeLabel: rev.markResolved ? '已斩归档' : meta.label,
              badgeClassName: meta.className,
              receivedAt: batch.receivedAt || rev.reviewedAt || new Date().toISOString(),
            });
          }
        }

        if (Array.isArray(batch.taskUpdates)) {
          for (const upd of batch.taskUpdates) {
            const logKey = `task:${upd?.mutationId || ''}`;
            if (!upd?.mutationId || seenLogIdsRef.current.has(logKey)) continue;
            seenLogIdsRef.current.add(logKey);
            freshEntries.push({
              id: logKey,
              kind: 'task',
              kindLabel: '今日任务',
              title: taskTitleMap.get(upd.taskId) || upd.taskId,
              badgeLabel: upd.completed ? '已勾选完成' : '恢复待办',
              badgeClassName: upd.completed
                ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                : 'border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[var(--qh-ink-secondary)]',
              receivedAt: batch.receivedAt || upd.updatedAt || new Date().toISOString(),
            });
          }
        }

        if (freshEntries.length > 0) {
          setPhoneSyncedCount((prev) => prev + freshEntries.length);
          setSyncLogs((prev) => [...freshEntries.reverse(), ...prev].slice(0, 8));
        }

        if (onCompanionMutationsReceivedRef.current) {
          const applied = applyLanCompanionMutations(
            currentState,
            batch,
            seenCompanionApplyIdsRef.current
          );
          onCompanionMutationsReceivedRef.current(batch, applied.result);
        }
      }
    );

    void pushAllSnapshotsToBridge(false);
    void startFreshSession();

    return () => {
      cancelled = true;
      unsubscribePhoto();
      unsubscribeFsrs();
      unsubscribeCompanion();
      clearAutoHandoffTimer();
      void stopActiveSession();
    };
  }, [
    open,
    pushAllSnapshotsToBridge,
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

  const activeFirewallPort = session?.isDesktopLive && session.port ? session.port : 47821;
  const win11FirewallCmd = useMemo(
    () => buildWin11FirewallRuleCommand(activeFirewallPort),
    [activeFirewallPort]
  );

  const handleCopyFirewallCommand = useCallback(async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(win11FirewallCmd);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = win11FirewallCmd;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedFirewallCmd(true);
      setTimeout(() => setCopiedFirewallCmd(false), 2000);
    } catch {
      setErrorMessage('复制 PowerShell 防火墙命令失败，请手动选中上方命令复制。');
    }
  }, [win11FirewallCmd]);

  const handleRunLanSelfCheck = useCallback(async () => {
    if (isSelfChecking) return;
    setIsSelfChecking(true);
    try {
      if (!session?.isDesktopLive) {
        const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
        setSelfCheckResult({
          status: online ? 'info' : 'warn',
          message: online
            ? '浏览器网络连接正常，但网页版受沙盒限制无法监听本地 LAN 端口。安装 Win11 / macOS 桌面端即可开启同 Wi-Fi 扫码直连；网页版可直接选图或 Ctrl+V 粘贴。'
            : '当前浏览器处于离线状态且网页版不支持监听局域网端口，请恢复网络或使用桌面端纯离线局域网直连。',
        });
        return;
      }

      if (session.lanIp === '127.0.0.1') {
        setSelfCheckResult({
          status: 'warn',
          message: `当前仅检测到本机回环地址 127.0.0.1:${session.port}，尚未发现私网 Wi-Fi IPv4。请确认电脑已连接路由器 Wi-Fi 或手机热点，然后点击二维码下方「刷新」。`,
        });
        return;
      }

      const probeUrl = `http://${session.lanIp}:${session.port}/api/companion/snapshot?t=${encodeURIComponent(
        session.token
      )}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);
      const startedAt = Date.now();
      try {
        await fetch(probeUrl, {
          method: 'GET',
          mode: 'no-cors',
          cache: 'no-store',
          signal: controller.signal,
        });
        const elapsedMs = Math.max(1, Date.now() - startedAt);
        setSelfCheckResult({
          status: 'pass',
          message: `本机监听自检通过（${session.lanIp}:${session.port} 可达，耗时 ${elapsedMs}ms）。若手机扫码仍超时，多为 Win11 专用防火墙拦截或校园网/路由器开启了 AP 隔离，请用管理员 PowerShell 执行上方放行规则，或改连手机热点。`,
        });
      } catch {
        setSelfCheckResult({
          status: 'warn',
          message: `本机访问 ${session.lanIp}:${session.port} 超时或被拦截。请先以管理员身份在 PowerShell 中运行上方临时放行命令，或将电脑网络配置切换为「专用网络」后点击「刷新」重试。`,
        });
      } finally {
        clearTimeout(timeoutId);
      }
    } finally {
      setIsSelfChecking(false);
    }
  }, [isSelfChecking, session]);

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

  const modalTitle = isCompanionHub
    ? '手机局域网全能伴侣 · 拍照 / 闪卡 / 错题 / 听背'
    : isFsrsPrimary
      ? '手机局域网全能伴侣 · FSRS 闪卡与错题双向同步'
      : isScratchpad
        ? '手机局域网全能伴侣 · 演草纸秒传与四合一伴侣'
        : '手机局域网全能伴侣 · 拍照传题与错题任务同步';

  const modalSubtitle = isScratchpad
    ? '同 Wi-Fi 一码四用：可拍摄手写演草纸直传批改，也可切换 FSRS 闪卡、错题快刷（含今日任务快勾）与夜间磨耳朵听背。'
    : '同 Wi-Fi 一码四用：集拍照传图、FSRS 闪卡、错题快刷与今日任务双向同步、夜间磨耳朵听背于一体，零云端直连。';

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
      <div className="flex w-full max-w-[740px] max-h-[90vh] flex-col overflow-hidden rounded-[18px] border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink)] qh-float-shadow">
        {/* Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 border-b border-[var(--qh-border)] px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
              <QrCode size={20} weight="duotone" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="lan-snap-modal-title"
                  className="text-[15px] font-bold tracking-tight text-[var(--qh-ink)] sm:text-[16.5px]"
                >
                  {modalTitle}
                </h2>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                  <WifiHigh size={12} weight="bold" />
                  <span>{session?.isDesktopLive ? '局域网直连就绪' : '网页兼容模式'}</span>
                </span>
              </div>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                {modalSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="关闭局域网扫码窗口"
            className="qh-focus-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-[var(--qh-ink-secondary)] transition-colors hover:border-[var(--qh-border)] hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)]"
          >
            <X size={17} weight="bold" />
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

        {/* Scrollable Body — compact for 1280x720 with zero clipping */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-4 py-3.5 sm:px-5 sm:py-4">
          {/* 4-in-1 Companion Tabs Strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="flex min-w-0 items-start gap-2 rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-2">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] text-[var(--qh-accent-ink)]">
                <Camera size={14} weight="duotone" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] font-bold text-[var(--qh-ink)]">
                  1. 拍照传图
                </div>
                <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--qh-ink-secondary)]">
                  错题 / 演草纸直传内存
                </p>
              </div>
            </div>

            <div className="flex min-w-0 items-start gap-2 rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-2">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] text-[var(--qh-accent-ink)]">
                <Cards size={14} weight="duotone" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] font-bold text-[var(--qh-ink)]">
                  2. FSRS 闪卡
                </div>
                <p className="font-mono-num mt-0.5 truncate text-[10.5px] leading-snug text-[var(--qh-ink-secondary)]">
                  {syncedDueCount} 张到期 · 实时回写
                </p>
              </div>
            </div>

            <div className="flex min-w-0 items-start gap-2 rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-2">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] text-[var(--qh-accent-ink)]">
                <ListChecks size={14} weight="duotone" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] font-bold text-[var(--qh-accent-ink)]">
                  3. 错题快刷
                </div>
                <p className="font-mono-num mt-0.5 truncate text-[10.5px] leading-snug text-[var(--qh-ink-secondary)]">
                  错题 {companionMistakesCount} · 任务 {todayTasksDone}/{todayTasksTotal}
                </p>
              </div>
            </div>

            <div className="flex min-w-0 items-start gap-2 rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-2">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] text-[var(--qh-accent-ink)]">
                <Headphones size={14} weight="duotone" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] font-bold text-[var(--qh-accent-ink)]">
                  4. 夜间磨耳朵听背
                </div>
                <p className="font-mono-num mt-0.5 truncate text-[10.5px] leading-snug text-[var(--qh-ink-secondary)]">
                  听背 {audioReadyCount} 条 · 定时停
                </p>
              </div>
            </div>
          </div>

          {/* Live Bidirectional Companion Telemetry & Sync Log Card */}
          <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--qh-ink)]">
                  <ArrowsLeftRight
                    size={15}
                    weight="duotone"
                    className="text-[var(--qh-accent)]"
                  />
                  <span>双向同步实况</span>
                </span>
                <span className="font-mono-num rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                  可刷错题 {companionMistakesCount}{dueMistakesCount > 0 ? ` · 到期 ${dueMistakesCount}` : ''}
                </span>
                <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-ink)]">
                  今日任务 {todayTasksDone}/{todayTasksTotal}
                </span>
                <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-ink)]">
                  听背词条 {audioReadyCount}
                </span>
                <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)]">
                  实时回传 {phoneSyncedCount} 条
                </span>
              </div>

              <button
                type="button"
                data-testid="lan-companion-push-btn"
                disabled={isPushingCompanion}
                onClick={() => void pushAllSnapshotsToBridge(true)}
                className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-accent-ink)] transition-colors hover:bg-[var(--qh-accent-tint)] disabled:opacity-60"
              >
                <ArrowClockwise
                  size={12}
                  weight="bold"
                  className={isPushingCompanion ? 'animate-spin' : ''}
                />
                <span>
                  {isPushingCompanion ? '推送中...' : '推送最新错题与任务'}
                </span>
              </button>
            </div>

            {pushFeedback && (
              <div className="mt-1.5 text-[11px] font-medium text-[var(--qh-accent-ink)]">
                {pushFeedback}
              </div>
            )}

            {syncLogs.length > 0 ? (
              <div className="mt-2 max-h-28 space-y-1.5 overflow-y-auto border-t border-[var(--qh-border)] pt-2">
                {syncLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2.5 py-1.5 text-[11.5px]"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="font-mono-num shrink-0 text-[10.5px] text-[var(--qh-ink-muted)]">
                        {formatReceivedTime(entry.receivedAt)}
                      </span>
                      <span className="shrink-0 rounded border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--qh-ink-secondary)]">
                        {entry.kindLabel}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium text-[var(--qh-ink)]">
                        {entry.title}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold ${entry.badgeClassName}`}
                    >
                      {entry.badgeLabel}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-[var(--qh-border)] pt-1.5 text-[11px] text-[var(--qh-ink-muted)]">
                <span>
                  手机端在「FSRS 闪卡」「错题快刷」或「今日任务快勾」操作后，实时同步日志将展示在此。
                </span>
                {lastSyncPushAt && (
                  <span className="font-mono-num shrink-0">
                    最近推送 {formatReceivedTime(lastSyncPushAt)}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--qh-danger-border)] bg-[var(--qh-danger-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--qh-danger)]">
              <WarningCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">{errorMessage}</div>
            </div>
          )}

          {/* Instant Thumbnail Confirmation Card */}
          {receivedPhoto ? (
            <div className="rounded-2xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] p-3.5">
              <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center">
                <div
                  className="flex h-32 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--qh-accent-border)] p-1.5 sm:w-40"
                  style={{ backgroundColor: '#FFFFFF' }}
                >
                  <img
                    src={receivedPhoto.imageDataUrl}
                    alt="已接收的照片缩略图"
                    className="max-h-full max-w-full rounded-lg object-contain"
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center gap-2 text-[var(--qh-accent-ink)]">
                    <CheckCircle size={19} weight="fill" className="shrink-0" />
                    <span className="text-sm font-bold">
                      {receivedPhoto.source === 'lan'
                        ? '已收到手机回传照片 · 正在自动导入'
                        : '已载入本地照片 · 正在自动导入'}
                    </span>
                  </div>

                  <div className="space-y-0.5 text-xs text-[var(--qh-ink-secondary)]">
                    <div className="truncate font-medium text-[var(--qh-ink)]">
                      {receivedPhoto.fileName}
                    </div>
                    <div className="font-mono-num flex flex-wrap items-center gap-3 text-[11px]">
                      <span>大小 {formatByteSize(receivedPhoto.sizeBytes)}</span>
                      <span>接收时间 {formatReceivedTime(receivedPhoto.receivedAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        deliverPhotoOnce({
                          imageDataUrl: receivedPhoto.imageDataUrl,
                          fileName: receivedPhoto.fileName,
                        })
                      }
                      className="qh-focus-ring inline-flex items-center gap-1.5 rounded-xl bg-[var(--qh-accent)] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--qh-accent-hover)]"
                    >
                      <Check size={14} weight="bold" />
                      <span>立即使用这张照片</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRetake}
                      className="qh-focus-ring inline-flex items-center gap-1.5 rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-1.5 text-xs font-medium text-[var(--qh-ink)] transition-colors hover:bg-[var(--qh-surface-subtle)]"
                    >
                      <ArrowClockwise size={13} weight="bold" />
                      <span>重新拍摄 / 换一张</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : isStarting ? (
            <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] py-10 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
                <WifiHigh size={20} weight="duotone" className="qh-pulse-dot" />
              </div>
              <div className="text-sm font-semibold text-[var(--qh-ink)]">
                正在初始化局域网全能伴侣通道...
              </div>
              <div className="text-xs text-[var(--qh-ink-secondary)]">
                自动分配空闲端口并生成一次性加密令牌与扫描二维码
              </div>
            </div>
          ) : session?.isDesktopLive ? (
            /* Desktop Live Mode: Crisp White-Framed QR + LAN URL Copy + Live Waiting Indicator */
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-[204px_minmax(0,1fr)]">
              {/* Left Column: Crisp White-Framed Scannable QR Card */}
              <div className="flex min-w-0 flex-col items-center rounded-2xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-2.5">
                <div
                  className="relative flex items-center justify-center rounded-xl border border-[#DCE5DF] p-2 shadow-sm"
                  style={{ backgroundColor: '#FFFFFF' }}
                >
                  {qrDataUri ? (
                    <img
                      src={qrDataUri}
                      alt="青禾学律局域网扫码伴侣二维码"
                      draggable={false}
                      className={`block h-[156px] w-[156px] select-none transition-opacity sm:h-[164px] sm:w-[164px] ${
                        isExpired ? 'opacity-20' : 'opacity-100'
                      }`}
                    />
                  ) : (
                    <div className="flex h-[156px] w-[156px] items-center justify-center text-xs text-[#52665E] sm:h-[164px] sm:w-[164px]">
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
                <div className="mt-2.5 flex w-full items-center justify-between gap-2 px-1">
                  <div
                    className={`font-mono-num inline-flex items-center gap-1 text-[11.5px] font-medium ${
                      remainingSeconds <= 120
                        ? 'text-[var(--qh-warn)]'
                        : 'text-[var(--qh-ink-secondary)]'
                    }`}
                  >
                    <Clock size={13} weight="duotone" />
                    <span>
                      {isExpired
                        ? '已过期'
                        : `有效 ${formatCountdown(remainingSeconds)}`}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void startFreshSession()}
                    title="更换新令牌与二维码"
                    className="qh-focus-ring inline-flex items-center gap-1 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--qh-ink-secondary)] transition-colors hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)]"
                  >
                    <ArrowClockwise size={11} weight="bold" />
                    <span>刷新</span>
                  </button>
                </div>
              </div>

              {/* Right Column: Live Status, Steps, Copyable LAN URL & Local Fallback */}
              <div className="flex min-w-0 flex-col justify-between gap-2.5">
                {/* Live Waiting Status Indicator */}
                <div className="rounded-xl border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[var(--qh-accent-ink)]">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full bg-[var(--qh-accent)] ${
                        isExpired ? 'opacity-40' : 'qh-pulse-dot'
                      }`}
                    />
                    <span className="truncate">
                      {isExpired
                        ? '临时端口已自动关闭，请点击左侧刷新'
                        : '正在实时监听手机拍照、闪卡、错题与任务回传...'}
                    </span>
                  </div>
                  <div className="font-mono-num mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--qh-ink-secondary)]">
                    <DeviceMobile size={13} weight="duotone" className="shrink-0" />
                    <span className="truncate">
                      局域网节点 {session.lanIp}:{session.port}
                    </span>
                  </div>
                </div>

                {isLoopbackOnly && (
                  <div className="flex items-start gap-2 rounded-xl border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] px-3 py-1.5 text-[11px] leading-relaxed text-[var(--qh-warn)]">
                    <WarningCircle size={14} weight="fill" className="mt-0.5 shrink-0" />
                    <span>
                      未检测到本机私网 Wi-Fi IPv4（当前回落 127.0.0.1），请确认电脑已接入路由器 Wi-Fi 后点击「刷新」。
                    </span>
                  </div>
                )}

                {/* Concise 3-Step Guide */}
                <ol className="space-y-1.5 text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[10px] font-bold text-[var(--qh-ink)]">
                      1
                    </span>
                    <span>
                      确认手机与电脑处于
                      <strong className="font-semibold text-[var(--qh-ink)]"> 同一局域网 Wi-Fi </strong>
                      （手机热点同样可用），扫码即打开四合一手机伴侣。
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[10px] font-bold text-[var(--qh-ink)]">
                      2
                    </span>
                    <span>
                      可在手机端自由切换：拍照传图、FSRS 闪卡、错题快刷与今日任务勾选、以及睡前磨耳朵循环听背。
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono-num mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] text-[10px] font-bold text-[var(--qh-ink)]">
                      3
                    </span>
                    <span>
                      离线队列按 mutationId 幂等去重，回传电脑端实时更新错题排期、任务状态与记忆曲线。
                    </span>
                  </li>
                </ol>

                {/* LAN URL + 1-Click Copy */}
                <div className="space-y-1">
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
                          <Check size={12} weight="bold" className="text-[var(--qh-accent)]" />
                          <span className="text-[var(--qh-accent-ink)]">已复制</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} weight="bold" />
                          <span>复制链接</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Secondary Local Upload Convenience */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] pt-2 text-[11px] text-[var(--qh-ink-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <ClipboardText size={13} weight="duotone" />
                    <span>也支持 Ctrl+V / ⌘V 粘贴截图</span>
                  </span>
                  <button
                    type="button"
                    disabled={isProcessingLocalFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="qh-focus-ring inline-flex items-center gap-1.5 font-semibold text-[var(--qh-accent-ink)] hover:underline disabled:opacity-50"
                  >
                    <UploadSimple size={13} weight="bold" />
                    <span>改为选取电脑本地图片</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Web Fallback Mode: Graceful Desktop Notice + 1-Click Direct File/Photo Picker */
            <div className="space-y-3">
              <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] p-3.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] text-[var(--qh-warn)]">
                  <Desktop size={18} weight="duotone" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-bold text-[var(--qh-ink)]">
                    同 Wi-Fi 手机扫码四合一伴侣需使用青禾学律桌面端（Win11 / macOS）
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-[var(--qh-ink-secondary)]">
                    当前运行于浏览器网页版，受沙盒限制无法监听本地局域网端口。桌面端开启后即可通过二维码直连手机拍照、FSRS 闪卡、错题快刷与磨耳朵听背；网页版可直接通过下方选图或剪贴板粘贴完成识别。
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
                className={`flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                  isDraggingFile
                    ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]'
                    : 'border-[var(--qh-accent-border)] bg-[var(--qh-surface-subtle)] hover:border-[var(--qh-accent)]'
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--qh-accent-border)] bg-[var(--qh-surface)] text-[var(--qh-accent-ink)] shadow-sm">
                  <Camera size={21} weight="duotone" />
                </div>

                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-[var(--qh-ink)]">
                    {isScratchpad
                      ? '直接上传手写演草纸照片或粘贴截图'
                      : '直接上传纸质错题照片或粘贴截图'}
                  </div>
                  <div className="text-[11.5px] text-[var(--qh-ink-secondary)]">
                    支持拖拽图片到此处、点击一键选择文件，或按{' '}
                    <kbd className="font-mono-num rounded border border-[var(--qh-border-strong)] bg-[var(--qh-surface)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--qh-ink)]">
                      Ctrl+V / ⌘V
                    </kbd>{' '}
                    直接粘贴
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isProcessingLocalFile}
                  onClick={() => fileInputRef.current?.click()}
                  className="qh-focus-ring inline-flex items-center gap-2 rounded-xl bg-[var(--qh-accent)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--qh-accent-hover)] disabled:opacity-60"
                >
                  <UploadSimple size={15} weight="bold" />
                  <span>
                    {isProcessingLocalFile
                      ? '正在处理图片...'
                      : '一键选择本地照片 / 手机已传图片'}
                  </span>
                </button>

                <div className="font-mono-num inline-flex items-center gap-1.5 text-[10.5px] text-[var(--qh-ink-muted)]">
                  <ImageIcon size={13} weight="duotone" />
                  <span>支持 JPG / PNG / WebP · 上限 10 MB · 自动优化至 1600px 以内</span>
                </div>
              </div>
            </div>
          )}

          {/* Collapsible Win11 Firewall Troubleshooter Drawer (collapsed by default for 1280x720 zero-clipping) */}
          <div className="rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)]">
            <button
              type="button"
              data-testid="lan-firewall-troubleshoot-toggle"
              aria-expanded={firewallDrawerOpen}
              onClick={() => setFirewallDrawerOpen((prev) => !prev)}
              className="qh-focus-ring flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-[var(--qh-ink)] transition-colors hover:bg-[var(--qh-subtle-hover)] rounded-xl"
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <Wrench
                  size={14}
                  weight="duotone"
                  className="shrink-0 text-[var(--qh-accent)]"
                />
                <span className="truncate">连不上手机？Win11 防火墙一键排障</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-2">
                <span className="font-mono-num rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                  {session?.isDesktopLive
                    ? `${session.lanIp}:${session.port}`
                    : '网页预览说明'}
                </span>
                <CaretDown
                  size={13}
                  weight="bold"
                  className={`text-[var(--qh-ink-secondary)] transition-transform ${
                    firewallDrawerOpen ? 'rotate-180' : ''
                  }`}
                />
              </span>
            </button>

            {firewallDrawerOpen && (
              <div
                data-testid="lan-firewall-troubleshoot-panel"
                className="space-y-2.5 border-t border-[var(--qh-border)] px-3 py-2.5 text-[11.5px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[var(--qh-ink-secondary)] leading-relaxed">
                    {session?.isDesktopLive ? (
                      <>
                        当前桌面监听地址：
                        <code className="font-mono-num mx-1 rounded border border-[var(--qh-border)] bg-[var(--qh-surface)] px-1.5 py-0.5 font-semibold text-[var(--qh-ink)]">
                          {session.lanIp}:{session.port}
                        </code>
                        （若 Win11 将当前 Wi-Fi 识别为公用网络或拦截入站端口，手机会提示连接超时）
                      </>
                    ) : (
                      <>
                        当前处于网页预览模式，未开启本地 LAN 监听端口；在 Windows 11 桌面端启动后，下方命令会自动填入当次动态端口（示例占位端口{' '}
                        <code className="font-mono-num font-semibold text-[var(--qh-ink)]">
                          {activeFirewallPort}
                        </code>
                        ）。
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid="lan-selfcheck-btn"
                    disabled={isSelfChecking}
                    onClick={() => void handleRunLanSelfCheck()}
                    className="qh-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-accent-ink)] transition-colors hover:bg-[var(--qh-accent)] hover:text-white disabled:opacity-60"
                  >
                    <WifiHigh size={13} weight="bold" />
                    <span>{isSelfChecking ? '正在自检...' : '自检本机连通性'}</span>
                  </button>
                </div>

                {selfCheckResult && (
                  <div
                    role="status"
                    data-testid="lan-selfcheck-result"
                    className={`rounded-lg border px-2.5 py-2 text-[11px] leading-relaxed ${
                      selfCheckResult.status === 'pass'
                        ? 'border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                        : selfCheckResult.status === 'warn'
                          ? 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)] text-[var(--qh-warn)]'
                          : 'border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)]'
                    }`}
                  >
                    {selfCheckResult.message}
                  </div>
                )}

                <div className="space-y-1.5 rounded-lg border border-[var(--qh-border)] bg-[var(--qh-surface)] p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--qh-ink)]">
                      <TerminalWindow
                        size={13}
                        weight="duotone"
                        className="text-[var(--qh-accent)]"
                      />
                      <span>PowerShell 临时专用网络放行规则（管理员运行）</span>
                    </span>
                    <button
                      type="button"
                      data-testid="lan-copy-firewall-cmd-btn"
                      onClick={() => void handleCopyFirewallCommand()}
                      className="qh-focus-ring inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--qh-ink)] transition-colors hover:border-[var(--qh-accent-border)] hover:text-[var(--qh-accent-ink)]"
                    >
                      {copiedFirewallCmd ? (
                        <>
                          <Check size={11} weight="bold" className="text-[var(--qh-accent)]" />
                          <span className="text-[var(--qh-accent-ink)]">已复制命令</span>
                        </>
                      ) : (
                        <>
                          <Copy size={11} weight="bold" />
                          <span>一键复制放行命令</span>
                        </>
                      )}
                    </button>
                  </div>

                  <pre className="font-mono-num overflow-x-auto whitespace-pre-wrap break-words rounded-md border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-2.5 py-1.5 text-[10.5px] leading-relaxed text-[var(--qh-ink)]">
                    {win11FirewallCmd}
                  </pre>

                  <p className="text-[10.5px] leading-relaxed text-[var(--qh-ink-muted)]">
                    用完如需清理规则，可执行：
                    <code className="font-mono-num ml-1 text-[var(--qh-ink-secondary)]">
                      {WIN11_FIREWALL_CLEANUP_COMMAND}
                    </code>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer with Mandatory Privacy Assurance Badge */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-4 py-2.5 sm:px-5 sm:py-3">
          <div className="inline-flex min-w-0 items-center gap-2 text-[11.5px] font-medium text-[var(--qh-accent-ink)]">
            <ShieldCheck size={16} weight="duotone" className="shrink-0" />
            <span className="truncate sm:whitespace-normal">
              纯局域网本地传输 · 不经第三方云端 · 关窗即销毁端口
            </span>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="qh-focus-ring shrink-0 rounded-xl border border-[var(--qh-border)] bg-[var(--qh-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--qh-ink)] transition-colors hover:bg-[var(--qh-subtle-hover)]"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}

export default LanSnapModal;
