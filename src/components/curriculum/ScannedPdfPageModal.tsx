import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  CaretLeft,
  CaretRight,
  FilePdf,
  Info,
  Sparkle,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  renderPdfPageToPngDataUrl,
  type RenderedPdfPagePng,
} from '../../services/documentParser';

export interface ScannedPdfPageModalProps {
  open: boolean;
  fileName: string;
  pageCount: number;
  pdfSource: File | ArrayBuffer | Uint8Array | null;
  avgCharsPerPage?: number;
  diagnosticNote?: string;
  onClose: () => void;
  onSendToAiIngest: (
    pngDataUrl: string,
    pageNum: number,
    meta?: { width: number; height: number }
  ) => void;
}

export const ScannedPdfPageModal: React.FC<ScannedPdfPageModalProps> = ({
  open,
  fileName,
  pageCount,
  pdfSource,
  avgCharsPerPage,
  diagnosticNote,
  onClose,
  onSendToAiIngest,
}) => {
  const [resolvedPageCount, setResolvedPageCount] = useState(
    Math.max(1, pageCount || 1)
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [rendered, setRendered] = useState<RenderedPdfPagePng | null>(null);
  const renderSeqRef = useRef(0);

  const safeTotalPages = Math.max(1, resolvedPageCount, pageCount || 1);

  // Reset state whenever modal opens for a new file
  useEffect(() => {
    if (!open) return;
    setResolvedPageCount(Math.max(1, pageCount || 1));
    setCurrentPage(1);
    setPageInput('1');
    setRenderError(null);
    setRendered(null);
  }, [open, fileName, pageCount, pdfSource]);

  // Capture-phase ESC close so nested drawers stay untouched when modal dismisses
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose]);

  const executeRender = useCallback(
    async (pageNum: number) => {
      if (!pdfSource) {
        setRendered(null);
        setRenderError(
          '未检测到原始 PDF 二进制数据（浏览器刷新后会重置本地文件句柄，请重新上传该 PDF 或在桌面端本地资料库中直接打开）。'
        );
        return;
      }

      const seq = renderSeqRef.current + 1;
      renderSeqRef.current = seq;
      setIsRendering(true);
      setRenderError(null);

      try {
        const result = await renderPdfPageToPngDataUrl(pdfSource, pageNum, {
          scale: 1.8,
          maxWidth: 1800,
        });
        if (renderSeqRef.current !== seq) return;
        setRendered(result);
        setResolvedPageCount(Math.max(1, result.pageCount));
      } catch (err) {
        if (renderSeqRef.current !== seq) return;
        setRendered(null);
        setRenderError(
          err instanceof Error
            ? err.message
            : '渲染当前 PDF 页面为高清 PNG 失败，请重试。'
        );
      } finally {
        if (renderSeqRef.current === seq) {
          setIsRendering(false);
        }
      }
    },
    [pdfSource]
  );

  useEffect(() => {
    if (!open) return;
    void executeRender(currentPage);
  }, [open, currentPage, executeRender]);

  const goToPage = (target: number) => {
    const clamped = Math.max(
      1,
      Math.min(safeTotalPages, Math.floor(Number.isFinite(target) ? target : 1))
    );
    setCurrentPage(clamped);
    setPageInput(String(clamped));
  };

  const commitPageInput = () => {
    const parsed = Number.parseInt(pageInput.trim(), 10);
    if (!Number.isFinite(parsed)) {
      setPageInput(String(currentPage));
      return;
    }
    goToPage(parsed);
  };

  if (!open) return null;

  return (
    <div
      data-testid="scanned-pdf-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanned-pdf-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#14241E]/55 p-3 sm:p-5 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[min(92vh,680px)] w-full max-w-[820px] flex-col overflow-hidden rounded-[16px] border border-[#DCE5DF] bg-white shadow-2xl">
        {/* Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 border-b border-[#DCE5DF] px-4 sm:px-5 py-3.5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <FilePdf
                size={19}
                weight="duotone"
                className="shrink-0 text-[#B4690E]"
              />
              <h2
                id="scanned-pdf-modal-title"
                className="text-sm sm:text-base font-semibold text-[#14241E]"
              >
                扫描版 PDF 逐页转高清图并送入 AI 识题
              </h2>
              <span className="font-mono-num rounded-full border border-[#F2D6A2] bg-[#FEF6E7] px-2 py-0.5 text-[10.5px] font-semibold text-[#B4690E] whitespace-nowrap">
                共 {safeTotalPages} 页
                {typeof avgCharsPerPage === 'number'
                  ? ` · 均 ${avgCharsPerPage} 字/页`
                  : ''}
              </span>
            </div>
            <p
              className="truncate text-xs text-[#52665E]"
              title={fileName}
            >
              当前文件：{fileName}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭扫描版 PDF 转图弹窗"
            className="shrink-0 rounded-[9px] p-1.5 text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Page Navigation + Honest Multimodal Disclosure Bar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-b border-[#DCE5DF] bg-[#F7F9F7] px-4 sm:px-5 py-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isRendering || currentPage <= 1}
              onClick={() => goToPage(currentPage - 1)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#14241E] transition hover:border-[#B9DEC9] hover:bg-[#E7F4EE] hover:text-[#15694B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CaretLeft size={14} weight="bold" />
              <span>上一页</span>
            </button>

            <div className="flex items-center gap-1.5 rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1 text-xs text-[#52665E]">
              <span>第</span>
              <input
                type="number"
                min={1}
                max={safeTotalPages}
                aria-label="目标页码"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={commitPageInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitPageInput();
                  }
                }}
                className="font-mono-num w-14 rounded border border-[#DCE5DF] bg-[#F7F9F7] px-1.5 py-0.5 text-center text-xs font-semibold text-[#14241E] focus:border-[#1B7F5C] focus:bg-white focus:outline-none"
              />
              <span className="font-mono-num">/ {safeTotalPages} 页</span>
            </div>

            <button
              type="button"
              disabled={isRendering || currentPage >= safeTotalPages}
              onClick={() => goToPage(currentPage + 1)}
              className="inline-flex items-center gap-1 rounded-[8px] border border-[#DCE5DF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#14241E] transition hover:border-[#B9DEC9] hover:bg-[#E7F4EE] hover:text-[#15694B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>下一页</span>
              <CaretRight size={14} weight="bold" />
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DEC9] bg-[#E7F4EE] px-3 py-1 text-[11px] font-medium text-[#15694B]">
            <Info size={13} weight="fill" className="shrink-0" />
            <span>需要配置多模态 AI 模型或本机 Gemini CLI 完成图文拆题</span>
          </div>
        </div>

        {/* Preview Canvas Body */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-[#F7F9F7] px-4 sm:px-5 py-4 space-y-3">
          {diagnosticNote && (
            <div className="flex items-start gap-2 rounded-[10px] border border-[#F2D6A2] bg-[#FEF6E7] px-3 py-2 text-[11.5px] leading-relaxed text-[#9A5507]">
              <WarningCircle
                size={15}
                weight="fill"
                className="mt-0.5 shrink-0 text-[#B4690E]"
              />
              <span>{diagnosticNote}</span>
            </div>
          )}

          {isRendering ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-2.5 rounded-[12px] border border-[#DCE5DF] bg-white p-6 text-center">
              <ArrowsClockwise
                size={24}
                className="animate-spin text-[#1B7F5C]"
              />
              <p className="text-xs font-medium text-[#14241E]">
                正在以白底高清分辨率渲染第 {currentPage} 页 PNG...
              </p>
              <p className="text-[11px] text-[#7C8F87]">
                纯本地离线渲染，原卷不会离开你的设备
              </p>
            </div>
          ) : renderError ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-[12px] border border-[#F3BEBE] bg-[#FCECEC] p-6 text-center">
              <WarningCircle
                size={24}
                weight="fill"
                className="text-[#C43131]"
              />
              <p className="max-w-md text-xs leading-relaxed text-[#C43131]">
                {renderError}
              </p>
              {pdfSource && (
                <button
                  type="button"
                  onClick={() => void executeRender(currentPage)}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#F3BEBE] bg-white px-3 py-1.5 text-xs font-medium text-[#C43131] transition hover:bg-[#FCECEC]"
                >
                  <ArrowsClockwise size={13} />
                  <span>重新渲染第 {currentPage} 页</span>
                </button>
              )}
            </div>
          ) : rendered ? (
            <div className="space-y-2">
              <div
                style={{ backgroundColor: '#FFFFFF' }}
                className="flex items-center justify-center rounded-[12px] border border-[#DCE5DF] p-3 shadow-xs"
              >
                <img
                  src={rendered.dataUrl}
                  alt={`${fileName} 第 ${currentPage} 页高清 PNG 预览`}
                  className="max-h-[340px] w-auto max-w-full rounded-[6px] border border-[#EFF4F0] object-contain"
                />
              </div>
              <div className="font-mono-num flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52665E]">
                <span>
                  第 {currentPage} / {safeTotalPages} 页 · 白底高清 PNG
                </span>
                <span>
                  分辨率：{rendered.width} × {rendered.height} px
                </span>
              </div>
            </div>
          ) : null}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#DCE5DF] bg-white px-4 sm:px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-[10px] border border-[#DCE5DF] bg-white px-4 py-2 text-xs font-medium text-[#52665E] transition hover:bg-[#EFF4F0] hover:text-[#14241E]"
          >
            取消（ESC）
          </button>

          <button
            type="button"
            data-testid="scanned-pdf-send-btn"
            disabled={isRendering || !rendered?.dataUrl}
            onClick={() => {
              if (!rendered?.dataUrl) return;
              onSendToAiIngest(rendered.dataUrl, currentPage, {
                width: rendered.width,
                height: rendered.height,
              });
            }}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#1B7F5C] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#15694B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 qh-focus-ring"
          >
            <Sparkle size={15} weight="fill" />
            <span>送入拍纸质错题 / AI 识题</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ScannedPdfPageModal;
