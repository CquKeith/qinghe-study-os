import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  Camera,
  CheckCircle,
  DownloadSimple,
  Eraser,
  NotePencil,
  PenNib,
  Trash,
  X,
} from '@phosphor-icons/react';
import type { ThemeMode } from '../../types';

export type ScratchpadTool = 'pen' | 'eraser';
export type ScratchpadInkKey = 'ink' | 'emerald' | 'crimson';

interface ScratchpadPoint {
  x: number;
  y: number;
}

interface ScratchpadStroke {
  id: number;
  tool: ScratchpadTool;
  colorKey: ScratchpadInkKey;
  width: number;
  points: ScratchpadPoint[];
}

interface SheetHistorySnapshot {
  strokes: ScratchpadStroke[];
  undoStack: ScratchpadStroke[][];
  redoStack: ScratchpadStroke[][];
}

export interface ScratchpadCanvasProps {
  /** Active theme; falls back to document.documentElement.dataset.theme when omitted */
  theme?: ThemeMode;
  /** Whether platform is macOS (for Cmd vs Ctrl shortcut labels) */
  isMac?: boolean;
  /** Optional per-question sheet key to preserve strokes when switching questions or toggling panel */
  sheetKey?: string;
  /** Optional header title */
  title?: string;
  /** Optional subtitle badge (e.g., question index / subject) */
  subtitle?: string;
  /** Optional primary capture button label */
  captureLabel?: string;
  /** When provided (e.g., subjective questions), renders the primary attach-to-grading button */
  onCaptureImage?: (dataUrl: string) => void;
  /** Whether a scratchpad image is already attached to the current question */
  isAttached?: boolean;
  /** Optional close handler for docked panel */
  onClose?: () => void;
  /** Optional container className */
  className?: string;
  /** Optional height class for the drawing stage */
  canvasHeightClassName?: string;
}

interface InkColorOption {
  key: ScratchpadInkKey;
  label: string;
  lightHex: string;
  darkHex: string;
  exportHex: string;
}

const INK_COLOR_OPTIONS: InkColorOption[] = [
  {
    key: 'ink',
    label: '墨黑',
    lightHex: '#14241E',
    darkHex: '#EBF3EF',
    exportHex: '#14241E',
  },
  {
    key: 'emerald',
    label: '青禾绿',
    lightHex: '#1B7F5C',
    darkHex: '#2EA87B',
    exportHex: '#1B7F5C',
  },
  {
    key: 'crimson',
    label: '批注红',
    lightHex: '#C93B3B',
    darkHex: '#EB6464',
    exportHex: '#C93B3B',
  },
];

const STROKE_WIDTH_OPTIONS = [
  { id: 'thin', label: '细', width: 2, pxText: '2px', dotPx: 5 },
  { id: 'medium', label: '中', width: 3.5, pxText: '3.5px', dotPx: 7.5 },
  { id: 'thick', label: '粗', width: 5.5, pxText: '5.5px', dotPx: 10 },
] as const;

const MAX_HISTORY_STEPS = 60;
const MAX_CACHED_SHEETS = 32;

// Bounded session cache so toggling panel or switching questions keeps drawings intact
const sheetHistoryCache = new Map<string, SheetHistorySnapshot>();

function saveSheetToCache(key: string, snapshot: SheetHistorySnapshot): void {
  if (sheetHistoryCache.has(key)) {
    sheetHistoryCache.delete(key);
  }
  sheetHistoryCache.set(key, snapshot);
  while (sheetHistoryCache.size > MAX_CACHED_SHEETS) {
    const oldestKey = sheetHistoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      sheetHistoryCache.delete(oldestKey);
    } else {
      break;
    }
  }
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

function resolveInkHex(
  colorKey: ScratchpadInkKey,
  isDark: boolean,
  forExport: boolean
): string {
  const matched =
    INK_COLOR_OPTIONS.find((item) => item.key === colorKey) ??
    INK_COLOR_OPTIONS[0];
  if (forExport) return matched.exportHex;
  return isDark ? matched.darkHex : matched.lightHex;
}

function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: ScratchpadStroke,
  isDark: boolean,
  forExport: boolean
): void {
  const { points } = stroke;
  if (points.length === 0) return;

  const isEraser = stroke.tool === 'eraser';
  const effectiveWidth = isEraser ? stroke.width * 4.5 + 4 : stroke.width;
  const color = isEraser
    ? 'rgba(0, 0, 0, 1)'
    : resolveInkHex(stroke.colorKey, isDark, forExport);

  ctx.save();
  ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = effectiveWidth;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, effectiveWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  if (points.length === 2) {
    ctx.lineTo(points[1].x, points[1].y);
  } else {
    for (let i = 1; i < points.length - 1; i += 1) {
      const midX = (points[i].x + points[i + 1].x) / 2;
      const midY = (points[i].y + points[i + 1].y) / 2;
      ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
  }
  ctx.stroke();
  ctx.restore();
}

export function ScratchpadCanvas({
  theme,
  isMac = false,
  sheetKey = 'default',
  title = '演草纸画板',
  subtitle,
  captureLabel = '截图附入演草纸批改',
  onCaptureImage,
  isAttached = false,
  onClose,
  className = '',
  canvasHeightClassName = 'h-[360px] sm:h-[400px] lg:h-[450px]',
}: ScratchpadCanvasProps) {
  const [domTheme, setDomTheme] = useState<ThemeMode>(() =>
    typeof document !== 'undefined' &&
    document.documentElement.dataset.theme === 'dark'
      ? 'dark'
      : 'light'
  );

  useEffect(() => {
    if (theme) return;
    if (typeof document === 'undefined') return;
    const sync = () => {
      setDomTheme(
        document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
      );
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, [theme]);

  const isDark = (theme ?? domTheme) === 'dark';
  const undoShortcutLabel = isMac ? '⌘Z' : 'Ctrl+Z';
  const redoShortcutLabel = isMac ? '⌘⇧Z' : 'Ctrl+Shift+Z';

  // Tool state
  const [tool, setTool] = useState<ScratchpadTool>('pen');
  const [inkKey, setInkKey] = useState<ScratchpadInkKey>('ink');
  const [strokeWidth, setStrokeWidth] = useState<number>(3.5);

  // Vector stroke history state (initialized from sheet cache)
  const initialSnapshot = sheetHistoryCache.get(sheetKey);
  const [strokes, setStrokes] = useState<ScratchpadStroke[]>(
    () => initialSnapshot?.strokes ?? []
  );
  const [undoStack, setUndoStack] = useState<ScratchpadStroke[][]>(
    () => initialSnapshot?.undoStack ?? []
  );
  const [redoStack, setRedoStack] = useState<ScratchpadStroke[][]>(
    () => initialSnapshot?.redoStack ?? []
  );
  const [isDrawing, setIsDrawing] = useState(false);
  const [justCaptured, setJustCaptured] = useState(false);

  // Mutable refs for 60–120Hz lag-free drawing without per-move React re-renders
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasSizeRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const strokesRef = useRef<ScratchpadStroke[]>(strokes);
  strokesRef.current = strokes;
  const undoStackRef = useRef<ScratchpadStroke[][]>(undoStack);
  undoStackRef.current = undoStack;
  const redoStackRef = useRef<ScratchpadStroke[][]>(redoStack);
  redoStackRef.current = redoStack;

  const activeStrokeRef = useRef<ScratchpadStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const nextStrokeIdRef = useRef<number>(1);
  const rafIdRef = useRef<number | null>(null);
  const captureTimerRef = useRef<number | null>(null);
  const mountedSheetKeyRef = useRef<string>(sheetKey);

  const hasVisibleInk = useMemo(
    () => strokes.some((s) => s.tool === 'pen'),
    [strokes]
  );
  const penStrokeCount = useMemo(
    () => strokes.filter((s) => s.tool === 'pen').length,
    [strokes]
  );

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr =
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const { width, height } = canvasSizeRef.current;
    if (width <= 0 || height <= 0) return;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    for (const s of strokesRef.current) {
      renderStroke(ctx, s, isDark, false);
    }
    if (activeStrokeRef.current) {
      renderStroke(ctx, activeStrokeRef.current, isDark, false);
    }
  }, [isDark]);

  const scheduleRedraw = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null;
      redrawCanvas();
    });
  }, [redrawCanvas]);

  // Sync sheet history when sheetKey changes (e.g., switching questions)
  useEffect(() => {
    if (mountedSheetKeyRef.current === sheetKey) return;
    mountedSheetKeyRef.current = sheetKey;
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setIsDrawing(false);
    setJustCaptured(false);

    const cached = sheetHistoryCache.get(sheetKey);
    const nextStrokes = cached?.strokes ?? [];
    const nextUndo = cached?.undoStack ?? [];
    const nextRedo = cached?.redoStack ?? [];
    strokesRef.current = nextStrokes;
    undoStackRef.current = nextUndo;
    redoStackRef.current = nextRedo;
    setStrokes(nextStrokes);
    setUndoStack(nextUndo);
    setRedoStack(nextRedo);
  }, [sheetKey]);

  // Persist current sheet into bounded session cache
  useEffect(() => {
    saveSheetToCache(sheetKey, { strokes, undoStack, redoStack });
  }, [sheetKey, strokes, undoStack, redoStack]);

  // Redraw when strokes or theme changes
  useEffect(() => {
    redrawCanvas();
  }, [strokes, redrawCanvas]);

  // Observe stage dimensions & maintain crisp HiDPI backing store
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const syncCanvasSize = () => {
      const rect = stage.getBoundingClientRect();
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);
      if (width <= 0 || height <= 0) return;

      const dpr =
        typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      const targetPixelW = Math.round(width * dpr);
      const targetPixelH = Math.round(height * dpr);

      if (
        canvasSizeRef.current.width !== width ||
        canvasSizeRef.current.height !== height ||
        canvas.width !== targetPixelW ||
        canvas.height !== targetPixelH
      ) {
        canvasSizeRef.current = { width, height };
        canvas.width = targetPixelW;
        canvas.height = targetPixelH;
        redrawCanvas();
      }
    };

    syncCanvasSize();
    const resizeObserver = new ResizeObserver(syncCanvasSize);
    resizeObserver.observe(stage);
    window.addEventListener('resize', syncCanvasSize);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [redrawCanvas]);

  useEffect(() => {
    return () => {
      if (captureTimerRef.current !== null) {
        window.clearTimeout(captureTimerRef.current);
      }
    };
  }, []);

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1];
    const nextUndo = stack.slice(0, -1);
    const nextRedo = [...redoStackRef.current, strokesRef.current].slice(
      -MAX_HISTORY_STEPS
    );
    strokesRef.current = previous;
    undoStackRef.current = nextUndo;
    redoStackRef.current = nextRedo;
    setStrokes(previous);
    setUndoStack(nextUndo);
    setRedoStack(nextRedo);
  }, []);

  const handleRedo = useCallback(() => {
    const stack = redoStackRef.current;
    if (stack.length === 0) return;
    const next = stack[stack.length - 1];
    const nextRedo = stack.slice(0, -1);
    const nextUndo = [...undoStackRef.current, strokesRef.current].slice(
      -MAX_HISTORY_STEPS
    );
    strokesRef.current = next;
    undoStackRef.current = nextUndo;
    redoStackRef.current = nextRedo;
    setStrokes(next);
    setUndoStack(nextUndo);
    setRedoStack(nextRedo);
  }, []);

  const handleClear = useCallback(() => {
    if (strokesRef.current.length === 0) return;
    const nextUndo = [...undoStackRef.current, strokesRef.current].slice(
      -MAX_HISTORY_STEPS
    );
    strokesRef.current = [];
    undoStackRef.current = nextUndo;
    redoStackRef.current = [];
    setStrokes([]);
    setUndoStack(nextUndo);
    setRedoStack([]);
    setJustCaptured(false);
  }, []);

  // Keyboard shortcuts: Ctrl+Z / Cmd+Z (Undo) and Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y (Redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeStrokeRef.current !== null) return;
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      if (
        isEditableElement(e.target) ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (undoStackRef.current.length > 0) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }
      if ((key === 'z' && e.shiftKey) || (key === 'y' && !isMac)) {
        if (redoStackRef.current.length > 0) {
          e.preventDefault();
          handleRedo();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, isMac]);

  const getLocalPoint = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): ScratchpadPoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Ignore secondary mouse buttons (right/middle click)
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Basic palm/multi-touch rejection while a stroke is active
    if (activePointerIdRef.current !== null) return;

    e.preventDefault();
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic events
    }

    const pt = getLocalPoint(e);
    activeStrokeRef.current = {
      id: nextStrokeIdRef.current++,
      tool,
      colorKey: inkKey,
      width: strokeWidth,
      points: [pt],
    };
    setIsDrawing(true);
    scheduleRedraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    const active = activeStrokeRef.current;
    if (!active) return;

    e.preventDefault();
    const pt = getLocalPoint(e);
    const prev = active.points[active.points.length - 1];
    if (prev) {
      const dx = pt.x - prev.x;
      const dy = pt.y - prev.y;
      if (dx * dx + dy * dy < 1.2) return;
    }

    active.points.push(pt);
    scheduleRedraw();
  };

  const finalizeActiveStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    setIsDrawing(false);

    if (!finished || finished.points.length === 0) return;

    const prevStrokes = strokesRef.current;
    const nextStrokes = [...prevStrokes, finished];
    const nextUndo = [...undoStackRef.current, prevStrokes].slice(
      -MAX_HISTORY_STEPS
    );

    strokesRef.current = nextStrokes;
    undoStackRef.current = nextUndo;
    redoStackRef.current = [];
    setStrokes(nextStrokes);
    setUndoStack(nextUndo);
    setRedoStack([]);
  };

  /**
   * Exports a clean, high-contrast white-paper PNG (2x HiDPI) optimized for
   * multimodal Vision AI handwriting OCR — even when drawn in Deep Forest Dark Mode.
   */
  const exportWhitePaperPng = useCallback((): string | null => {
    const currentStrokes = strokesRef.current;
    if (!currentStrokes.some((s) => s.tool === 'pen')) {
      return null;
    }

    let maxX = 0;
    let maxY = 0;
    for (const s of currentStrokes) {
      if (s.tool !== 'pen') continue;
      for (const pt of s.points) {
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y > maxY) maxY = pt.y;
      }
    }

    const logicalWidth = Math.min(
      2400,
      Math.max(
        Math.round(canvasSizeRef.current.width) || 640,
        Math.ceil(maxX + 28),
        320
      )
    );
    const logicalHeight = Math.min(
      2400,
      Math.max(
        Math.round(canvasSizeRef.current.height) || 400,
        Math.ceil(maxY + 28),
        240
      )
    );

    const exportScale = 2;
    const pixelW = logicalWidth * exportScale;
    const pixelH = logicalHeight * exportScale;

    // 1. Render strokes on transparent ink layer so destination-out erasers cut cleanly
    const inkCanvas = document.createElement('canvas');
    inkCanvas.width = pixelW;
    inkCanvas.height = pixelH;
    const inkCtx = inkCanvas.getContext('2d');
    if (!inkCtx) return null;
    inkCtx.setTransform(exportScale, 0, 0, exportScale, 0, 0);
    for (const s of currentStrokes) {
      renderStroke(inkCtx, s, false, true);
    }

    // 2. Composite crisp high-contrast dark strokes onto solid pure-white paper
    const outCanvas = document.createElement('canvas');
    outCanvas.width = pixelW;
    outCanvas.height = pixelH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return null;

    outCtx.fillStyle = '#FFFFFF';
    outCtx.fillRect(0, 0, pixelW, pixelH);
    outCtx.drawImage(inkCanvas, 0, 0);

    return outCanvas.toDataURL('image/png');
  }, []);

  const handleDownloadPng = useCallback(() => {
    const dataUrl = exportWhitePaperPng();
    if (!dataUrl) return;
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}${String(now.getDate()).padStart(2, '0')}-${String(
      now.getHours()
    ).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(
      now.getSeconds()
    ).padStart(2, '0')}`;
    const anchor = document.createElement('a');
    anchor.href = dataUrl;
    anchor.download = `qinghe-scratchpad-${stamp}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }, [exportWhitePaperPng]);

  const handleCaptureForGrading = useCallback(() => {
    if (!onCaptureImage) return;
    const dataUrl = exportWhitePaperPng();
    if (!dataUrl) return;
    onCaptureImage(dataUrl);
    setJustCaptured(true);
    if (captureTimerRef.current !== null) {
      window.clearTimeout(captureTimerRef.current);
    }
    captureTimerRef.current = window.setTimeout(() => {
      setJustCaptured(false);
    }, 3200);
  }, [exportWhitePaperPng, onCaptureImage]);

  const paperBackdropStyle: React.CSSProperties = {
    backgroundColor: isDark ? '#14201B' : '#FAFDFB',
    backgroundImage: `radial-gradient(circle, ${
      isDark ? '#273C33' : '#DCE5DF'
    } 1.25px, transparent 1.25px)`,
    backgroundSize: '20px 20px',
    backgroundPosition: '10px 10px',
  };

  return (
    <section
      aria-label={title}
      data-scratchpad-canvas="true"
      className={`qh-card flex min-w-0 flex-col overflow-hidden ${className}`}
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]">
            <NotePencil size={14} weight="duotone" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="truncate text-xs font-semibold text-[var(--qh-ink)]">
                {title}
              </h3>
              {subtitle && (
                <span className="font-mono-num truncate rounded-full border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--qh-ink-secondary)]">
                  {subtitle}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {isAttached && (
            <span
              data-scratchpad-attached-badge="true"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--qh-accent-ink)]"
            >
              <CheckCircle size={12} weight="fill" className="shrink-0" />
              <span>已附入本题批改</span>
            </span>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="收起演草纸画板 (S)"
              aria-label="收起演草纸画板"
              className="qh-focus-ring inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-transparent text-[var(--qh-ink-muted)] transition hover:border-[var(--qh-border)] hover:bg-[var(--qh-surface)] hover:text-[var(--qh-ink)]"
            >
              <X size={14} weight="bold" />
            </button>
          )}
        </div>
      </div>

      {/* Compact Multi-Row Responsive Toolbar (Zero Overflow) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--qh-border)] bg-[var(--qh-surface)] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Pen / Eraser Toggle */}
          <div
            role="group"
            aria-label="绘制工具"
            className="inline-flex items-center rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-0.5"
          >
            <button
              type="button"
              onClick={() => setTool('pen')}
              aria-pressed={tool === 'pen'}
              title="画笔"
              className={`qh-focus-ring inline-flex items-center gap-1 whitespace-nowrap rounded-[7px] px-2 py-1 text-[11.5px] font-medium transition ${
                tool === 'pen'
                  ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                  : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <PenNib size={13} weight={tool === 'pen' ? 'fill' : 'duotone'} />
              <span>画笔</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('eraser')}
              aria-pressed={tool === 'eraser'}
              title="橡皮擦"
              className={`qh-focus-ring inline-flex items-center gap-1 whitespace-nowrap rounded-[7px] px-2 py-1 text-[11.5px] font-medium transition ${
                tool === 'eraser'
                  ? 'bg-[var(--qh-accent)] text-white shadow-xs'
                  : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
              }`}
            >
              <Eraser
                size={13}
                weight={tool === 'eraser' ? 'fill' : 'duotone'}
              />
              <span>橡皮</span>
            </button>
          </div>

          {/* 3 Ink Colors */}
          <div
            role="group"
            aria-label="墨水颜色"
            className="inline-flex items-center gap-1 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-1.5 py-1"
          >
            {INK_COLOR_OPTIONS.map((opt) => {
              const selected = tool === 'pen' && inkKey === opt.key;
              const swatchColor = isDark ? opt.darkHex : opt.lightHex;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setInkKey(opt.key);
                    setTool('pen');
                  }}
                  title={`${opt.label}（导出白底 PNG 为 ${opt.exportHex}）`}
                  aria-label={`颜色：${opt.label}`}
                  aria-pressed={selected}
                  className={`qh-focus-ring inline-flex h-6 items-center gap-1 rounded-[6px] px-1.5 text-[11px] font-medium transition ${
                    selected
                      ? 'bg-[var(--qh-surface)] text-[var(--qh-ink)] ring-1 ring-[var(--qh-accent)]'
                      : 'text-[var(--qh-ink-secondary)] hover:bg-[var(--qh-surface)]/70'
                  }`}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-[var(--qh-border-strong)]"
                    style={{ backgroundColor: swatchColor }}
                  />
                  <span className="hidden 2xl:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* 3 Stroke Widths */}
          <div
            role="group"
            aria-label="笔触粗细"
            className="inline-flex items-center gap-0.5 rounded-[9px] border border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] p-0.5"
          >
            {STROKE_WIDTH_OPTIONS.map((opt) => {
              const active = strokeWidth === opt.width;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStrokeWidth(opt.width)}
                  title={`${opt.label} ${opt.pxText}`}
                  aria-label={`笔触 ${opt.label} ${opt.pxText}`}
                  aria-pressed={active}
                  className={`qh-focus-ring inline-flex items-center gap-1 whitespace-nowrap rounded-[7px] px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'bg-[var(--qh-surface)] text-[var(--qh-ink)] ring-1 ring-[var(--qh-accent)]'
                      : 'text-[var(--qh-ink-secondary)] hover:text-[var(--qh-ink)]'
                  }`}
                >
                  <span
                    className="shrink-0 rounded-full bg-current"
                    style={{ width: opt.dotPx, height: opt.dotPx }}
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* History & Export Actions */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            title={`撤销 (${undoShortcutLabel})`}
            aria-label={`撤销 (${undoShortcutLabel})`}
            className="qh-focus-ring inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-border-strong)] hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowCounterClockwise size={14} weight="bold" />
          </button>

          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            title={`重做 (${redoShortcutLabel})`}
            aria-label={`重做 (${redoShortcutLabel})`}
            className="qh-focus-ring inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-border-strong)] hover:bg-[var(--qh-surface-subtle)] hover:text-[var(--qh-ink)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowClockwise size={14} weight="bold" />
          </button>

          <button
            type="button"
            disabled={strokes.length === 0}
            onClick={handleClear}
            title="清空画板（可撤销）"
            aria-label="清空画板"
            className="qh-focus-ring inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 text-[11px] font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-danger-border)] hover:bg-[var(--qh-danger-bg)] hover:text-[var(--qh-danger)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash size={13} weight="duotone" />
            <span>清空</span>
          </button>

          <button
            type="button"
            disabled={!hasVisibleInk}
            onClick={handleDownloadPng}
            title="导出高对比度白底 PNG"
            aria-label="下载白底 PNG"
            className="qh-focus-ring inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-[8px] border border-[var(--qh-border)] bg-[var(--qh-surface)] px-2 text-[11px] font-medium text-[var(--qh-ink-secondary)] transition hover:border-[var(--qh-accent-border)] hover:bg-[var(--qh-accent-tint)] hover:text-[var(--qh-accent-ink)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <DownloadSimple size={13} weight="bold" />
            <span>导出 PNG</span>
          </button>
        </div>
      </div>

      {/* HiDPI Interactive Dot-Grid Canvas Stage */}
      <div
        ref={stageRef}
        style={paperBackdropStyle}
        className={`relative w-full min-w-0 select-none overflow-hidden ${canvasHeightClassName}`}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finalizeActiveStroke}
          onPointerCancel={finalizeActiveStroke}
          style={{ touchAction: 'none' }}
          className={`block h-full w-full touch-none ${
            tool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
          }`}
        />

        {/* Empty-Canvas Subtle Academic Hint */}
        {strokes.length === 0 && !isDrawing && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <div className="rounded-[10px] border border-[var(--qh-border)] bg-[var(--qh-surface)]/85 px-3.5 py-2 backdrop-blur-[2px]">
              <p className="text-xs font-medium text-[var(--qh-ink-secondary)]">
                数学公式推导 / 生物代谢通路演草区
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--qh-ink-muted)]">
                支持鼠标、触控板与手写笔 · 导出自动转为白底高清 PNG 便于多模态识图
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action & OCR Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--qh-border)] bg-[var(--qh-surface-subtle)] px-3.5 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-[11px] text-[var(--qh-ink-muted)]">
          <span className="font-mono-num">
            {penStrokeCount > 0 ? `已书写 ${penStrokeCount} 笔` : '空白演草纸'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">
            {tool === 'pen'
              ? `${
                  INK_COLOR_OPTIONS.find((o) => o.key === inkKey)?.label ??
                  '墨黑'
                } ${strokeWidth}px`
              : `橡皮 ${strokeWidth}px`}
          </span>
          <span aria-hidden="true" className="hidden sm:inline">
            ·
          </span>
          <span className="hidden sm:inline">白底高清导出</span>
        </div>

        {onCaptureImage && (
          <button
            type="button"
            disabled={!hasVisibleInk}
            onClick={handleCaptureForGrading}
            title={
              hasVisibleInk
                ? '生成高对比度白底 PNG 并附入本题演草纸批改'
                : '请先在演草纸上书写推导步骤'
            }
            className={`qh-focus-ring inline-flex items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 py-1.5 text-xs font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${
              justCaptured
                ? 'border border-[var(--qh-accent-border)] bg-[var(--qh-accent-tint)] text-[var(--qh-accent-ink)]'
                : 'bg-[var(--qh-accent)] text-white hover:bg-[var(--qh-accent-hover)]'
            }`}
          >
            {justCaptured ? (
              <>
                <CheckCircle size={14} weight="fill" />
                <span>已截图附入本题批改</span>
              </>
            ) : (
              <>
                <Camera size={14} weight="duotone" />
                <span>{captureLabel}</span>
              </>
            )}
          </button>
        )}
      </div>
    </section>
  );
}
