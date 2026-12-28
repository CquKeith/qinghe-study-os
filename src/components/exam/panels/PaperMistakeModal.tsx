import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  Camera,
  CheckCircle,
  ClipboardText,
  DeviceMobileCamera,
  GearSix,
  Image,
  Lightning,
  Notebook,
  Plus,
  Scissors,
  Sparkle,
  Trash,
  UploadSimple,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { useStudyStore } from '../../../store/useStudyStore';
import type { PaperMistakeIngestResult } from '../../../types';
import { MathText } from '../../common/MathText';
import {
  formatAnswerDisplay,
  type IncomingLanSnapPhoto,
  QUESTION_TYPE_LABELS,
} from './examShared';
import {
  MultimodalDisclosureBanner,
  renderExamAttributionPill,
} from './ExamSharedBlocks';

export interface PaperMistakeModalProps {
  open: boolean;
  initialCourseId: string;
  pasteShortcut: string;
  needsMultimodalSetup: boolean;
  lanSnapOpen: boolean;
  incomingLanSnap: IncomingLanSnapPhoto | null;
  onClose: () => void;
  onOpenLanSnap: () => void;
  onNavigateToAiSettings?: () => void;
}

export function PaperMistakeModal({
  open,
  initialCourseId,
  pasteShortcut,
  needsMultimodalSetup,
  lanSnapOpen,
  incomingLanSnap,
  onClose,
  onOpenLanSnap,
  onNavigateToAiSettings,
}: PaperMistakeModalProps) {
  const {
    state,
    platform,
    isIngestingPaperMistake,
    ingestPaperMistake,
    startVariantQuestionsQuiz,
    pendingSnipCapture,
    clearPendingSnipCapture,
    triggerScreenSnipCapture,
  } = useStudyStore();

  const snipShortcutLabel =
    state.supervision.snipCaptureShortcut ||
    (platform === 'darwin' ? '⌘+Shift+Option+Q' : 'Alt+Shift+Q');

  const [paperCourseId, setPaperCourseId] = useState<string>(
    () => initialCourseId || state.courses[0]?.id || 'course-math2'
  );
  const [paperImageDataUrl, setPaperImageDataUrl] = useState<string | null>(
    null
  );
  const [paperImageLabel, setPaperImageLabel] = useState<string | null>(null);
  const [receivedFromSnip, setReceivedFromSnip] = useState(false);
  const [paperHintText, setPaperHintText] = useState('');
  const [paperUserNote, setPaperUserNote] = useState('');
  const [paperError, setPaperError] = useState<string | null>(null);
  const [paperResult, setPaperResult] =
    useState<PaperMistakeIngestResult | null>(null);
  const [isDraggingPaperImg, setIsDraggingPaperImg] = useState(false);
  const paperFileInputRef = useRef<HTMLInputElement | null>(null);
  const prevOpenRef = useRef(false);
  const lastHandledLanSnapSeqRef = useRef(0);

  const readPaperImageFile = useCallback((file: File, label?: string) => {
    if (!file.type.startsWith('image/')) {
      setPaperError('仅支持 PNG / JPG / WebP 等常见图片格式的错题照片或截图');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPaperImageDataUrl(reader.result);
        setPaperImageLabel(label || file.name || '错题照片');
        setPaperError(null);
      }
    };
    reader.onerror = () => {
      setPaperError('读取图片失败，请重试或换一张图片');
    };
    reader.readAsDataURL(file);
  }, []);

  const resetPaperMistakeForm = useCallback(
    (preferredCourseId?: string) => {
      if (preferredCourseId) {
        setPaperCourseId(preferredCourseId);
      } else if (
        !state.courses.some((c) => c.id === paperCourseId) &&
        state.courses[0]
      ) {
        setPaperCourseId(state.courses[0].id);
      }
      setPaperImageDataUrl(null);
      setPaperImageLabel(null);
      setReceivedFromSnip(false);
      setPaperHintText('');
      setPaperUserNote('');
      setPaperError(null);
      setPaperResult(null);
      setIsDraggingPaperImg(false);
    },
    [paperCourseId, state.courses]
  );

  // Reset form cleanly whenever the modal opens
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      resetPaperMistakeForm(initialCourseId);
    }
    prevOpenRef.current = open;
  }, [open, initialCourseId, resetPaperMistakeForm]);

  // Consume global screen-snip / scanned-PDF capture payload once modal is open
  useEffect(() => {
    if (!open || !pendingSnipCapture) return;
    setPaperImageDataUrl(pendingSnipCapture.imageDataUrl);
    setPaperImageLabel(
      pendingSnipCapture.source === 'desktop_snip' &&
        pendingSnipCapture.width > 0 &&
        pendingSnipCapture.height > 0
        ? `随手框选截屏 (${pendingSnipCapture.width}×${pendingSnipCapture.height})`
        : '随手截屏 / 扫描 PDF 题目图片'
    );
    setReceivedFromSnip(true);
    setPaperResult(null);
    setPaperError(null);
    clearPendingSnipCapture();
  }, [open, pendingSnipCapture, clearPendingSnipCapture]);

  // Receive photo from LAN Phone Snap Bridge
  useEffect(() => {
    if (
      !incomingLanSnap ||
      incomingLanSnap.kind !== 'paper_mistake' ||
      incomingLanSnap.seq <= lastHandledLanSnapSeqRef.current
    ) {
      return;
    }
    lastHandledLanSnapSeqRef.current = incomingLanSnap.seq;
    setPaperImageDataUrl(incomingLanSnap.imageDataUrl);
    setPaperImageLabel(incomingLanSnap.fileName || '手机局域网扫码传题图');
    setPaperError(null);
  }, [incomingLanSnap]);

  // Shift any floating toast away from bottom-right CTA while Paper OCR modal is open
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('qh:drawer-state', { detail: { open } })
    );
    return () => {
      if (open) {
        window.dispatchEvent(
          new CustomEvent('qh:drawer-state', { detail: { open: false } })
        );
      }
    };
  }, [open]);

  // Escape key closes modal when idle and LAN Snap dialog is not active above it
  useEffect(() => {
    if (!open || isIngestingPaperMistake || lanSnapOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isIngestingPaperMistake, lanSnapOpen, onClose]);

  // Listen to Ctrl+V / Cmd+V clipboard image paste while paper mistake modal is open
  useEffect(() => {
    if (!open || paperResult || lanSnapOpen) return;
    const handleWindowPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.type.startsWith('image/')) {
            const blob = item.getAsFile();
            if (blob) {
              e.preventDefault();
              setReceivedFromSnip(false);
              readPaperImageFile(blob, `剪贴板粘贴图 (${pasteShortcut})`);
              return;
            }
          }
        }
      }
      const files = e.clipboardData?.files;
      if (files) {
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          if (file.type.startsWith('image/')) {
            e.preventDefault();
            setReceivedFromSnip(false);
            readPaperImageFile(file, `剪贴板粘贴图 (${pasteShortcut})`);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [open, paperResult, lanSnapOpen, pasteShortcut, readPaperImageFile]);

  const handleCloseModal = useCallback(() => {
    if (pendingSnipCapture) {
      clearPendingSnipCapture();
    }
    onClose();
  }, [pendingSnipCapture, clearPendingSnipCapture, onClose]);

  const handleIngestPaperMistake = async () => {
    if (!paperImageDataUrl && paperHintText.trim().length < 2) {
      setPaperError(
        `请先拍照/上传或按 ${pasteShortcut} 粘贴错题图片，或在下方输入题干文字/公式`
      );
      return;
    }
    setPaperError(null);
    try {
      const res = await ingestPaperMistake({
        courseId: paperCourseId,
        imageDataUrl: paperImageDataUrl || undefined,
        hintText: paperHintText.trim() || undefined,
        userNote: paperUserNote.trim() || undefined,
      });
      setPaperResult(res);
    } catch (err) {
      setPaperError(
        err instanceof Error ? err.message : '识别入库失败，请稍后重试'
      );
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14241E]/45 p-2.5 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="拍纸质错题入库"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isIngestingPaperMistake) {
          handleCloseModal();
        }
      }}
    >
      <div className="flex max-h-[92vh] sm:max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[16px] border border-[#DCE5DF] bg-white qh-float-shadow">
        {/* Modal Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 border-b border-[#DCE5DF] bg-[#F7F9F7] px-4 sm:px-6 py-3.5 sm:py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Camera
                size={19}
                weight="duotone"
                className="shrink-0 text-[#1B7F5C]"
              />
              <h2 className="text-[16px] font-semibold text-[#14241E]">
                拍纸质错题入库 · AI 识别并自动出变式题
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#52665E]">
              支持上传纸质书/真题错题照，或直接按{' '}
              <kbd className="font-mono-num rounded-[5px] border border-[#DCE5DF] bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#14241E]">
                {pasteShortcut}
              </kbd>{' '}
              粘贴微信 / QQ 拍的错题图，自动识别公式入库并生成 2 道同型巩固变式题
            </p>
          </div>
          <button
            type="button"
            disabled={isIngestingPaperMistake}
            onClick={handleCloseModal}
            aria-label="关闭纸质错题入库窗口"
            className="rounded-[8px] p-1.5 text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E] disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
          {!paperResult ? (
            <>
              {receivedFromSnip && (
                <div
                  data-testid="paper-mistake-snip-banner"
                  className="flex items-start gap-2.5 rounded-[12px] border border-[#B9DEC9] bg-[#E7F4EE] px-3.5 py-2.5 text-xs font-medium text-[#15694B]"
                >
                  <Scissors
                    size={16}
                    weight="duotone"
                    className="mt-0.5 shrink-0 text-[#1B7F5C]"
                  />
                  <span className="leading-relaxed">
                    已接收随手截屏 / 扫描 PDF 题目图片 — 可一键收进错题本或启动多模态 AI 解析
                  </span>
                </div>
              )}

              {needsMultimodalSetup && (
                <MultimodalDisclosureBanner
                  onNavigateToAiSettings={onNavigateToAiSettings}
                />
              )}

              {/* Step 1: Course Selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#14241E]">
                  1. 归属考研科目
                </label>
                <div className="flex flex-wrap gap-2">
                  {state.courses.map((course) => {
                    const selected = paperCourseId === course.id;
                    return (
                      <button
                        key={course.id}
                        type="button"
                        onClick={() => setPaperCourseId(course.id)}
                        className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                          selected
                            ? 'border-[#1B7F5C] bg-[#1B7F5C] text-white'
                            : 'border-[#DCE5DF] bg-[#F7F9F7] text-[#52665E] hover:border-[#B9DEC9] hover:bg-white hover:text-[#14241E]'
                        }`}
                      >
                        {course.shortName || course.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Image Upload, Phone LAN Snap, or Direct Ctrl+V / Cmd+V Paste */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#14241E]">
                    2. 拍照上传、手机扫码传题或 {pasteShortcut} 直接粘贴错题图
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="paper-mistake-snip-btn"
                      onClick={() => void triggerScreenSnipCapture('paper_mistake')}
                      className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#14241E] transition hover:border-[#B9DEC9] hover:bg-[#EFF4F0] active:scale-[0.98]"
                    >
                      <Scissors size={14} weight="duotone" className="text-[#1B7F5C]" />
                      <span>随手截屏收题 ({snipShortcutLabel})</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenLanSnap}
                      className="qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-3 py-1 text-[11.5px] font-semibold text-[var(--qh-accent-ink)] transition hover:bg-[var(--qh-accent)] hover:text-white active:scale-[0.98]"
                    >
                      <DeviceMobileCamera size={14} weight="duotone" />
                      <span>手机扫码传题</span>
                    </button>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2.5 py-0.5 text-[11px] font-medium text-[#15694B]">
                      <ClipboardText size={12} weight="duotone" />
                      <span>支持直接 {pasteShortcut} 贴图</span>
                    </span>
                  </div>
                </div>

                <input
                  ref={paperFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) readPaperImageFile(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {paperImageDataUrl ? (
                  <div className="rounded-[12px] border border-[#B9DEC9] bg-[#FAFDFB] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15694B]">
                        <CheckCircle size={15} weight="fill" />
                        <span>
                          已载入错题图：{paperImageLabel || '错题照片'}
                        </span>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => paperFileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#14241E] transition hover:bg-[#EFF4F0]"
                        >
                          <UploadSimple size={13} />
                          <span>更换图片</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPaperImageDataUrl(null);
                            setPaperImageLabel(null);
                            setReceivedFromSnip(false);
                          }}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-[8px] border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-1 text-[11.5px] font-medium text-[#B32626] transition hover:bg-[#F9DADA]"
                        >
                          <Trash size={13} />
                          <span>移除</span>
                        </button>
                      </div>
                    </div>
                    <img
                      src={paperImageDataUrl}
                      alt="待识别的纸质错题预览"
                      className="max-h-[220px] w-full rounded-[10px] border border-[#DCE5DF] bg-white object-contain"
                    />
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => paperFileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        paperFileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingPaperImg(true);
                    }}
                    onDragLeave={() => setIsDraggingPaperImg(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingPaperImg(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) readPaperImageFile(file);
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-[12px] border-2 border-dashed px-5 py-7 text-center transition ${
                      isDraggingPaperImg
                        ? 'border-[#1B7F5C] bg-[#E7F4EE]'
                        : 'border-[#C6D4CB] bg-[#F7F9F7] hover:border-[#1B7F5C] hover:bg-[#EFF4F0]'
                    }`}
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#B9DEC9] bg-[#E7F4EE] text-[#1B7F5C]">
                      <Image size={22} weight="duotone" />
                    </div>
                    <p className="mt-2.5 text-[13px] font-semibold text-[#14241E]">
                      点击上传纸质错题照、拖入图片，或直接按 {pasteShortcut}{' '}
                      粘贴微信/QQ 截图
                    </p>
                    <p className="mt-1 text-[11.5px] text-[#7C8F87]">
                      支持 PNG / JPG / WebP · 数学公式、英语阅读题干、专业课简答均可识别
                    </p>
                  </div>
                )}
              </div>

              {/* Step 3: Optional Hint Text & User Note */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="paper-mistake-hint"
                    className="text-xs font-semibold text-[#14241E]"
                  >
                    题干文字 / 关键词补充（可选）
                  </label>
                  <textarea
                    id="paper-mistake-hint"
                    rows={3}
                    value={paperHintText}
                    onChange={(e) => setPaperHintText(e.target.value)}
                    placeholder="无图测试或辅助识别可填，例如：求极限 $\lim_{x\to 0}\frac{\sin x - x}{x^3}$ 或「米氏方程竞争性抑制判断」"
                    className="qh-focus-ring w-full resize-none rounded-[10px] border border-[#DCE5DF] bg-white p-3 text-xs leading-relaxed text-[#14241E] placeholder:text-[#7C8F87]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="paper-mistake-note"
                    className="text-xs font-semibold text-[#14241E]"
                  >
                    个人错因备注（可选）
                  </label>
                  <textarea
                    id="paper-mistake-note"
                    rows={3}
                    value={paperUserNote}
                    onChange={(e) => setPaperUserNote(e.target.value)}
                    placeholder="例如：泰勒展开只展到二阶漏了三阶项、错把竞争性抑制当成非竞争性抑制..."
                    className="qh-focus-ring w-full resize-none rounded-[10px] border border-[#DCE5DF] bg-white p-3 text-xs leading-relaxed text-[#14241E] placeholder:text-[#7C8F87]"
                  />
                </div>
              </div>

              {paperError && (
                <div className="flex items-center gap-2 rounded-[10px] border border-[#F3BEBE] bg-[#FCECEC] px-3.5 py-2.5 text-xs font-medium text-[#B32626]">
                  <WarningCircle
                    size={16}
                    weight="fill"
                    className="shrink-0"
                  />
                  <span>{paperError}</span>
                </div>
              )}
            </>
          ) : (
            /* Structured Recognition Result + 2 Variant Questions */
            <div className="space-y-4">
              {/* Top Attribution & Summary Banner */}
              <div
                className={`rounded-[12px] border p-4 space-y-2 ${
                  paperResult.attribution.isLiveExternal
                    ? 'border-[#B9DEC9] bg-[#E7F4EE]'
                    : 'border-[var(--qh-warning-border)] bg-[var(--qh-warn-bg)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {paperResult.attribution.isLiveExternal ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15694B]">
                      <CheckCircle size={16} weight="fill" />
                      <span>纸质错题已入库，并生成 2 道同型变式题</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--qh-warn)]">
                      <Warning size={16} weight="fill" />
                      <span>已按离线规则兜底入库（未进行真实图片 OCR）</span>
                    </span>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full border border-[#F3BEBE] bg-[#FCECEC] px-2.5 py-0.5 text-[11px] font-semibold text-[#B32626]">
                      错因：{paperResult.mistake.errorTag}
                    </span>
                    {paperResult.attribution.isLiveExternal ? (
                      renderExamAttributionPill(paperResult.attribution)
                    ) : (
                      <span
                        data-ai-attribution="offline-ocr-fallback"
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--qh-warn)] whitespace-nowrap"
                      >
                        <WarningCircle
                          size={12}
                          weight="fill"
                          className="shrink-0"
                        />
                        <span>离线规则兜底（未进行真实图片 OCR）</span>
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-[#14241E]">
                  <MathText text={paperResult.ocrSummary} />
                </p>
                {!paperResult.attribution.isLiveExternal &&
                  onNavigateToAiSettings && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={onNavigateToAiSettings}
                        className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--qh-warning-border)] bg-[var(--qh-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--qh-warn)] transition hover:bg-[var(--qh-surface-subtle)]"
                      >
                        <GearSix size={13} weight="duotone" />
                        <span>前往「督学与设置」配置多模态视觉模型</span>
                      </button>
                    </div>
                  )}
              </div>

              {/* Extracted Main Problem & Solution */}
              <div className="rounded-[12px] border border-[#DCE5DF] bg-[#FAFDFB] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14241E]">
                    <Notebook
                      size={15}
                      weight="duotone"
                      className="text-[#1B7F5C]"
                    />
                    <span>识别归档原题与标准解析</span>
                  </span>
                  <span className="rounded-full border border-[#DCE5DF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#52665E]">
                    {QUESTION_TYPE_LABELS[paperResult.mainQuestion.type]}
                  </span>
                </div>

                <div className="rounded-[10px] border border-[#DCE5DF] bg-white p-3.5 text-[13.5px] leading-relaxed text-[#14241E]">
                  <MathText text={paperResult.mainQuestion.prompt} />
                  {paperResult.mainQuestion.options &&
                    paperResult.mainQuestion.options.length > 0 && (
                      <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {paperResult.mainQuestion.options.map((opt, idx) => (
                          <div
                            key={idx}
                            className="rounded-[8px] border border-[#DCE5DF] bg-[#F7F9F7] px-2.5 py-1.5 text-xs text-[#14241E]"
                          >
                            <MathText text={opt} />
                          </div>
                        ))}
                      </div>
                    )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-[10px] border border-[#B9DEC9] bg-[#E7F4EE]/55 p-3 text-xs">
                    <div className="font-semibold text-[#15694B]">参考答案</div>
                    <div className="mt-1 text-[#14241E] leading-relaxed">
                      <MathText
                        text={formatAnswerDisplay(
                          paperResult.mainQuestion.correctAnswer
                        )}
                      />
                    </div>
                  </div>
                  <div className="rounded-[10px] border border-[#DCE5DF] bg-white p-3 text-xs">
                    <div className="font-semibold text-[#14241E]">
                      AI 错因诊断
                    </div>
                    <div className="mt-1 text-[#52665E] leading-relaxed">
                      <MathText text={paperResult.mistake.aiDiagnosis} />
                    </div>
                  </div>
                </div>

                <div className="rounded-[10px] border border-[#DCE5DF] bg-white p-3 text-xs leading-relaxed text-[#52665E]">
                  <span className="font-semibold text-[#14241E]">
                    分步解析：
                  </span>
                  <MathText text={paperResult.mainQuestion.explanation} />
                </div>
              </div>

              {/* 2 Generated Variant Questions */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14241E]">
                    <Sparkle
                      size={15}
                      weight="fill"
                      className="text-[#1B7F5C]"
                    />
                    <span>
                      AI 同型变式巩固题（{paperResult.variantQuestions.length}{' '}
                      道）
                    </span>
                  </span>
                  <span className="text-[11px] text-[#7C8F87]">
                    点击右下角按钮立即开做，巩固薄弱考点
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {paperResult.variantQuestions.map((vq, idx) => (
                    <div
                      key={vq.id}
                      className="rounded-[12px] border border-[#DCE5DF] bg-white p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#15694B]">
                          变式题 {idx + 1}
                        </span>
                        <span className="font-mono-num text-[10.5px] text-[#7C8F87]">
                          {QUESTION_TYPE_LABELS[vq.type]} · 难度{' '}
                          {vq.difficulty}/5
                        </span>
                      </div>
                      <div className="text-xs leading-relaxed text-[#14241E]">
                        <MathText text={vq.prompt} />
                      </div>
                      {vq.options && vq.options.length > 0 && (
                        <div className="space-y-1 pt-1">
                          {vq.options.map((opt, optIdx) => (
                            <div
                              key={optIdx}
                              className="rounded-[7px] border border-[#DCE5DF] bg-[#F7F9F7] px-2 py-1 text-[11px] text-[#52665E]"
                            >
                              <MathText text={opt} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DCE5DF] bg-[#F7F9F7] px-4 sm:px-6 py-3 sm:py-3.5">
          {!paperResult ? (
            <>
              <button
                type="button"
                disabled={isIngestingPaperMistake}
                onClick={onClose}
                className="whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-4 py-2 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0] disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isIngestingPaperMistake}
                onClick={() => void handleIngestPaperMistake()}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#15694B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {isIngestingPaperMistake ? (
                  <>
                    <ArrowsClockwise size={15} className="animate-spin" />
                    <span>AI 正在识别错题并出变式题...</span>
                  </>
                ) : (
                  <>
                    <Sparkle size={15} weight="fill" />
                    <span>AI 识别入库并生成 2 道变式题</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => resetPaperMistakeForm(paperCourseId)}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-xs font-medium text-[#14241E] transition hover:bg-[#EFF4F0]"
                >
                  <Plus size={13} />
                  <span>继续拍下一道</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-3.5 py-2 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0]"
                >
                  返回错题本
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const courseObj = state.courses.find(
                    (c) => c.id === paperCourseId
                  );
                  const variantTitle = `纸质错题变式巩固 · ${
                    courseObj?.shortName || '考研专项'
                  }`;
                  startVariantQuestionsQuiz(
                    paperResult.variantQuestions,
                    variantTitle
                  );
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#15694B] active:scale-[0.98]"
              >
                <Lightning size={15} weight="fill" />
                <span>立即做这 2 道变式题巩固</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
