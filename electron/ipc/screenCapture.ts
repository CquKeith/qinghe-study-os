// ============================================================================
// 青禾学律 · QingHe StudyOS — Global Screen-Snip Question Capture Controller
// ============================================================================
// Captures a frozen primary-display frame via Electron desktopCapturer, opens
// a strictly sandboxed fullscreen drag-to-crop overlay (zero Node APIs, zero
// preload coupling, title-channel protocol), crops the NativeImage with
// boundary clamping, and returns a PNG Data URL to PaperMistakeModal.
// Pure helpers are 100% Node/Vitest-safe via lazy Electron runtime loading.
// ============================================================================

import type { BrowserWindow, Display } from 'electron';
import type {
  ScreenSnipPayload,
  ScreenSnipStatus,
} from '../../src/types/index';

export const DEFAULT_SNIP_SHORTCUT_WIN = 'Alt+Shift+Q';
export const DEFAULT_SNIP_SHORTCUT_MAC = 'CommandOrControl+Shift+Alt+Q';
export const MIN_SNIP_CROP_PX = 16;

const SNIP_RECT_TITLE_PREFIX = 'QH_SNIP_RECT:';
const SNIP_CANCEL_TITLE = 'QH_SNIP_CANCEL';

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CropBounds {
  width: number;
  height: number;
}

type ElectronRuntimeModule = typeof import('electron');

let cachedElectronRuntime: ElectronRuntimeModule | null | undefined;

function getElectronRuntime(): ElectronRuntimeModule | null {
  if (cachedElectronRuntime !== undefined) {
    return cachedElectronRuntime;
  }
  try {
    if (typeof require === 'function') {
      const mod = require('electron') as ElectronRuntimeModule | string;
      if (mod && typeof mod === 'object') {
        cachedElectronRuntime = mod;
        return mod;
      }
    }
  } catch {
    // Non-Electron runtime (e.g., Vitest unit tests)
  }
  cachedElectronRuntime = null;
  return null;
}

const MODIFIER_LOOKUP: Record<string, { canonical: string; group: string }> = {
  command: { canonical: 'Command', group: 'cmd' },
  cmd: { canonical: 'Cmd', group: 'cmd' },
  control: { canonical: 'Control', group: 'ctrl' },
  ctrl: { canonical: 'Ctrl', group: 'ctrl' },
  commandorcontrol: { canonical: 'CommandOrControl', group: 'cmdorctrl' },
  cmdorctrl: { canonical: 'CmdOrCtrl', group: 'cmdorctrl' },
  alt: { canonical: 'Alt', group: 'alt' },
  option: { canonical: 'Option', group: 'alt' },
  altgr: { canonical: 'AltGr', group: 'altgr' },
  shift: { canonical: 'Shift', group: 'shift' },
  super: { canonical: 'Super', group: 'super' },
  meta: { canonical: 'Meta', group: 'meta' },
};

const NAMED_PRIMARY_KEYS: Record<string, string> = {
  space: 'Space',
  printscreen: 'PrintScreen',
  insert: 'Insert',
};

export function getDefaultSnipShortcut(platform?: string): string {
  const resolvedPlatform = platform ?? (typeof process !== 'undefined' ? process.platform : 'win32');
  return resolvedPlatform === 'darwin'
    ? DEFAULT_SNIP_SHORTCUT_MAC
    : DEFAULT_SNIP_SHORTCUT_WIN;
}

/**
 * Validates and canonicalizes an Electron globalShortcut accelerator string.
 * Requires 1..4 distinct modifiers followed by exactly 1 safe primary key.
 * Falls back to the platform default on empty, malformed, or unsafe input.
 */
export function sanitizeSnipShortcut(input: string, platform?: string): string {
  const fallback = getDefaultSnipShortcut(platform);
  if (typeof input !== 'string') {
    return fallback;
  }
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 64 || /[\r\n\0\t]/.test(trimmed)) {
    return fallback;
  }

  const rawParts = trimmed.split('+');
  if (rawParts.length < 2 || rawParts.length > 5) {
    return fallback;
  }

  const modifiers: string[] = [];
  const seenGroups = new Set<string>();

  for (let i = 0; i < rawParts.length - 1; i += 1) {
    const token = rawParts[i].trim();
    if (!token || /\s/.test(token)) {
      return fallback;
    }
    const mod = MODIFIER_LOOKUP[token.toLowerCase()];
    if (!mod) {
      return fallback;
    }
    if (seenGroups.has(mod.group)) {
      return fallback;
    }
    if (
      (mod.group === 'cmdorctrl' && (seenGroups.has('cmd') || seenGroups.has('ctrl'))) ||
      ((mod.group === 'cmd' || mod.group === 'ctrl') && seenGroups.has('cmdorctrl'))
    ) {
      return fallback;
    }
    seenGroups.add(mod.group);
    modifiers.push(mod.canonical);
  }

  if (modifiers.length === 0) {
    return fallback;
  }

  const lastToken = rawParts[rawParts.length - 1].trim();
  if (!lastToken || /\s/.test(lastToken)) {
    return fallback;
  }
  if (MODIFIER_LOOKUP[lastToken.toLowerCase()]) {
    return fallback;
  }

  let primaryKey: string | null = null;
  if (/^[A-Za-z]$/.test(lastToken)) {
    primaryKey = lastToken.toUpperCase();
  } else if (/^[0-9]$/.test(lastToken)) {
    primaryKey = lastToken;
  } else if (/^F([1-9]|1[0-9]|2[0-4])$/i.test(lastToken)) {
    primaryKey = lastToken.toUpperCase();
  } else {
    primaryKey = NAMED_PRIMARY_KEYS[lastToken.toLowerCase()] ?? null;
  }

  if (!primaryKey) {
    return fallback;
  }

  return [...modifiers, primaryKey].join('+');
}

/**
 * Clamps a drag-selected crop rectangle into the target image bounds.
 * Returns null if bounds or resulting crop width/height are below 16px,
 * or if any coordinate is non-finite or non-positive.
 */
export function clampCropRect(
  rect: CropRect,
  bounds: CropBounds
): CropRect | null {
  if (!rect || !bounds) return null;
  const { x, y, width, height } = rect;
  const { width: rawBoundsW, height: rawBoundsH } = bounds;

  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(rawBoundsW) ||
    !Number.isFinite(rawBoundsH)
  ) {
    return null;
  }

  const boundsW = Math.floor(rawBoundsW);
  const boundsH = Math.floor(rawBoundsH);
  if (boundsW < MIN_SNIP_CROP_PX || boundsH < MIN_SNIP_CROP_PX) {
    return null;
  }
  if (width <= 0 || height <= 0) {
    return null;
  }

  const left = Math.max(0, Math.min(boundsW, Math.round(x)));
  const top = Math.max(0, Math.min(boundsH, Math.round(y)));
  const right = Math.max(0, Math.min(boundsW, Math.round(x + width)));
  const bottom = Math.max(0, Math.min(boundsH, Math.round(y + height)));

  const clampedWidth = right - left;
  const clampedHeight = bottom - top;
  if (clampedWidth < MIN_SNIP_CROP_PX || clampedHeight < MIN_SNIP_CROP_PX) {
    return null;
  }

  return {
    x: left,
    y: top,
    width: clampedWidth,
    height: clampedHeight,
  };
}

/**
 * Gatekeeper that strictly prevents screen-snip capture during Lv.3 Exam Lock
 * or when a snip overlay is already open.
 */
export function canTriggerScreenSnip(opts: {
  isExamLocked: boolean;
  isOverlayOpen: boolean;
}): { allowed: boolean; reason?: string } {
  if (opts.isExamLocked === true) {
    return {
      allowed: false,
      reason: '随堂考锁屏期间已禁用截屏收题',
    };
  }
  if (opts.isOverlayOpen === true) {
    return {
      allowed: false,
      reason: '当前已有截屏框选窗口正在进行中',
    };
  }
  return { allowed: true };
}

function buildSnipOverlayHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>QH_SNIP_READY</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    user-select: none;
    -webkit-user-select: none;
    cursor: crosshair;
    background: #0A120F;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  }
  #backdrop {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: fill;
    pointer-events: none;
    display: block;
  }
  #scrim {
    position: fixed;
    inset: 0;
    background: rgba(10, 18, 15, 0.52);
    pointer-events: none;
  }
  #selection {
    position: fixed;
    display: none;
    border: 2px solid #2EA87B;
    background: transparent;
    box-shadow: 0 0 0 9999px rgba(10, 18, 15, 0.56);
    pointer-events: none;
  }
  #selection::before, #selection::after {
    content: "";
    position: absolute;
    width: 8px;
    height: 8px;
    background: #2EA87B;
    border: 1.5px solid #FFFFFF;
    border-radius: 2px;
  }
  #selection::before { top: -5px; left: -5px; }
  #selection::after { bottom: -5px; right: -5px; }
  #dims {
    position: fixed;
    display: none;
    padding: 3px 8px;
    border-radius: 6px;
    background: rgba(13, 21, 18, 0.9);
    border: 1px solid rgba(46, 168, 123, 0.75);
    color: #EBF3EF;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    font-weight: 600;
    pointer-events: none;
    white-space: nowrap;
  }
  #banner {
    position: fixed;
    top: 18px;
    left: 50%;
    transform: translateX(-50%);
    padding: 8px 16px;
    border-radius: 999px;
    background: rgba(13, 21, 18, 0.88);
    border: 1px solid rgba(46, 168, 123, 0.65);
    color: #EBF3EF;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.01em;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
    pointer-events: none;
    white-space: nowrap;
  }
  #banner kbd {
    display: inline-block;
    margin: 0 3px;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.14);
    border: 1px solid rgba(255, 255, 255, 0.25);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px;
  }
</style>
</head>
<body>
  <img id="backdrop" alt="" draggable="false" />
  <div id="scrim"></div>
  <div id="selection"></div>
  <div id="dims"></div>
  <div id="banner">拖拽框选题目区域 · 松开自动收入错题本 · 按 <kbd>ESC</kbd> 或右键取消</div>
<script>
(() => {
  const backdrop = document.getElementById('backdrop');
  const scrim = document.getElementById('scrim');
  const selection = document.getElementById('selection');
  const dims = document.getElementById('dims');
  const banner = document.getElementById('banner');

  window.__setBackdrop = (dataUrl) => {
    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
      backdrop.src = dataUrl;
    }
  };

  let dragging = false;
  let startX = 0;
  let startY = 0;
  let curX = 0;
  let curY = 0;
  let finalized = false;

  const cancel = () => {
    if (finalized) return;
    finalized = true;
    document.title = '${SNIP_CANCEL_TITLE}';
  };

  const updateBox = () => {
    const x = Math.min(startX, curX);
    const y = Math.min(startY, curY);
    const w = Math.abs(curX - startX);
    const h = Math.abs(curY - startY);
    scrim.style.display = 'none';
    selection.style.display = 'block';
    selection.style.left = x + 'px';
    selection.style.top = y + 'px';
    selection.style.width = w + 'px';
    selection.style.height = h + 'px';

    dims.style.display = 'block';
    dims.textContent = Math.round(w) + ' x ' + Math.round(h) + ' px';
    const dimsTop = y >= 34 ? y - 28 : Math.min(window.innerHeight - 28, y + h + 8);
    const dimsLeft = Math.max(8, Math.min(window.innerWidth - 130, x));
    dims.style.left = dimsLeft + 'px';
    dims.style.top = dimsTop + 'px';
  };

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    }
  }, true);

  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    cancel();
  });

  window.addEventListener('mousedown', (e) => {
    if (finalized || e.button !== 0) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    curX = e.clientX;
    curY = e.clientY;
    updateBox();
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging || finalized) return;
    curX = e.clientX;
    curY = e.clientY;
    updateBox();
  });

  window.addEventListener('mouseup', (e) => {
    if (!dragging || finalized) return;
    dragging = false;
    curX = e.clientX;
    curY = e.clientY;
    const x = Math.min(startX, curX);
    const y = Math.min(startY, curY);
    const width = Math.abs(curX - startX);
    const height = Math.abs(curY - startY);
    if (width < ${MIN_SNIP_CROP_PX} || height < ${MIN_SNIP_CROP_PX}) {
      selection.style.display = 'none';
      dims.style.display = 'none';
      scrim.style.display = 'block';
      banner.textContent = '框选区域需不小于 16 x 16 px · 请重新拖拽或按 ESC 取消';
      return;
    }
    finalized = true;
    const payload = {
      x: Math.round(x),
      y: Math.round(y),
      width: Math.round(width),
      height: Math.round(height),
      vw: window.innerWidth || 1,
      vh: window.innerHeight || 1,
      dpr: window.devicePixelRatio || 1,
    };
    document.title = '${SNIP_RECT_TITLE_PREFIX}' + JSON.stringify(payload);
  });
})();
</script>
</body>
</html>`;
}

export interface ScreenSnipControllerOptions {
  isExamLocked: () => boolean;
  onCaptured: (payload: ScreenSnipPayload) => void;
  showAndFocusMainWindow: () => void;
  platform?: string;
}

export class ScreenSnipController {
  private readonly platform: string;
  private currentShortcut: string;
  private registered = false;
  private lastMessage?: string;
  private overlayWindow: BrowserWindow | null = null;
  private activeResolve:
    | ((res: { ok: boolean; canceled?: boolean; message?: string }) => void)
    | null = null;

  constructor(private readonly opts: ScreenSnipControllerOptions) {
    this.platform =
      opts.platform ?? (typeof process !== 'undefined' ? process.platform : 'win32');
    this.currentShortcut = getDefaultSnipShortcut(this.platform);
  }

  public getStatus(): ScreenSnipStatus {
    const electron = getElectronRuntime();
    return {
      supported: Boolean(electron),
      shortcut: this.currentShortcut,
      registered: this.registered,
      message: this.lastMessage,
    };
  }

  public registerShortcut(shortcut?: string): ScreenSnipStatus {
    const nextShortcut = sanitizeSnipShortcut(
      shortcut ?? this.currentShortcut,
      this.platform
    );
    const electron = getElectronRuntime();
    if (!electron) {
      this.currentShortcut = nextShortcut;
      this.registered = false;
      this.lastMessage = '当前非桌面端运行环境，全局截屏快捷键不可用。';
      return this.getStatus();
    }

    if (this.registered && this.currentShortcut) {
      try {
        electron.globalShortcut.unregister(this.currentShortcut);
      } catch {
        // Ignore stale unregister error
      }
      this.registered = false;
    }

    try {
      const ok = electron.globalShortcut.register(nextShortcut, () => {
        void this.triggerSnip('paper_mistake');
      });
      this.currentShortcut = nextShortcut;
      this.registered = Boolean(ok);
      this.lastMessage = ok
        ? `全局截屏快捷键 ${nextShortcut} 已注册就绪`
        : `快捷键 ${nextShortcut} 与系统或其他软件冲突，可在设置中切换预设组合键`;
    } catch {
      this.currentShortcut = nextShortcut;
      this.registered = false;
      this.lastMessage = `快捷键 ${nextShortcut} 注册失败，已自动降级为按钮触发模式`;
    }

    return this.getStatus();
  }

  public closeOverlayIfOpen(result?: {
    ok: boolean;
    canceled?: boolean;
    message?: string;
  }): void {
    const win = this.overlayWindow;
    this.overlayWindow = null;
    const resolve = this.activeResolve;
    this.activeResolve = null;

    if (win && !win.isDestroyed()) {
      try {
        win.destroy();
      } catch {
        // Ignore teardown failure
      }
    }
    if (resolve) {
      resolve(result ?? { ok: false, canceled: true });
    }
  }

  public async triggerSnip(
    suggestedTarget: 'paper_mistake' | 'scratchpad_grade' = 'paper_mistake'
  ): Promise<{ ok: boolean; canceled?: boolean; message?: string }> {
    const isOverlayOpen = Boolean(
      this.overlayWindow && !this.overlayWindow.isDestroyed()
    );
    const gate = canTriggerScreenSnip({
      isExamLocked: this.opts.isExamLocked(),
      isOverlayOpen,
    });
    if (!gate.allowed) {
      return { ok: false, message: gate.reason };
    }

    const electron = getElectronRuntime();
    if (!electron) {
      return {
        ok: false,
        message: '仅桌面端支持系统级全局框选截屏收题。',
      };
    }

    let primaryDisplay: Display;
    try {
      primaryDisplay = electron.screen.getPrimaryDisplay();
    } catch {
      return { ok: false, message: '无法读取主显示器尺寸信息。' };
    }

    const displayBounds = primaryDisplay.bounds;
    const scaleFactor =
      typeof primaryDisplay.scaleFactor === 'number' &&
      primaryDisplay.scaleFactor > 0
        ? primaryDisplay.scaleFactor
        : 1;
    const captureWidth = Math.max(1, Math.round(displayBounds.width * scaleFactor));
    const captureHeight = Math.max(1, Math.round(displayBounds.height * scaleFactor));

    let thumbnail: Electron.NativeImage;
    try {
      const sources = await electron.desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: captureWidth, height: captureHeight },
      });
      if (!sources || sources.length === 0) {
        return {
          ok: false,
          message: '未检测到可截取的屏幕源，请检查系统录屏权限后重试。',
        };
      }
      const matched =
        sources.find((s) => String(s.display_id) === String(primaryDisplay.id)) ??
        sources[0];
      thumbnail = matched.thumbnail;
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        message: `屏幕捕获失败（请确认已授予屏幕录制权限）：${detail}`,
      };
    }

    if (!thumbnail || thumbnail.isEmpty()) {
      return {
        ok: false,
        message: '屏幕帧为空，请在系统设置中允许青禾学律屏幕录制权限后重试。',
      };
    }

    const thumbSize = thumbnail.getSize();
    if (thumbSize.width < MIN_SNIP_CROP_PX || thumbSize.height < MIN_SNIP_CROP_PX) {
      return { ok: false, message: '捕获的屏幕尺寸异常，无法裁剪。' };
    }

    // Re-check exam lock after async capture before presenting overlay
    if (this.opts.isExamLocked()) {
      return { ok: false, message: '随堂考锁屏期间已禁用截屏收题' };
    }

    const previewDataUrl = `data:image/jpeg;base64,${thumbnail.toJPEG(88).toString('base64')}`;

    return new Promise((resolve) => {
      this.activeResolve = resolve;
      let settled = false;
      const finish = (res: { ok: boolean; canceled?: boolean; message?: string }) => {
        if (settled) return;
        settled = true;
        this.closeOverlayIfOpen(res);
      };

      const overlayWin = new electron.BrowserWindow({
        x: displayBounds.x,
        y: displayBounds.y,
        width: displayBounds.width,
        height: displayBounds.height,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        hasShadow: false,
        backgroundColor: '#00000000',
        show: false,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });

      this.overlayWindow = overlayWin;
      overlayWin.setAlwaysOnTop(true, 'screen-saver');
      if (this.platform === 'darwin') {
        overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      }
      overlayWin.setBounds(displayBounds);

      overlayWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      overlayWin.webContents.on('will-navigate', (event) => {
        event.preventDefault();
      });

      overlayWin.webContents.on('page-title-updated', (event, title) => {
        event.preventDefault();
        if (settled) return;

        if (title === SNIP_CANCEL_TITLE) {
          finish({ ok: false, canceled: true });
          return;
        }

        if (!title.startsWith(SNIP_RECT_TITLE_PREFIX)) {
          return;
        }

        try {
          const parsed = JSON.parse(
            title.slice(SNIP_RECT_TITLE_PREFIX.length)
          ) as {
            x?: number;
            y?: number;
            width?: number;
            height?: number;
            vw?: number;
            vh?: number;
            dpr?: number;
          };

          const vw =
            typeof parsed.vw === 'number' && parsed.vw > 0
              ? parsed.vw
              : displayBounds.width;
          const vh =
            typeof parsed.vh === 'number' && parsed.vh > 0
              ? parsed.vh
              : displayBounds.height;
          const scaleX = thumbSize.width / vw;
          const scaleY = thumbSize.height / vh;

          const clamped = clampCropRect(
            {
              x: Number(parsed.x) * scaleX,
              y: Number(parsed.y) * scaleY,
              width: Number(parsed.width) * scaleX,
              height: Number(parsed.height) * scaleY,
            },
            thumbSize
          );

          if (!clamped) {
            finish({
              ok: false,
              canceled: true,
              message: '框选区域过小，已取消截屏。',
            });
            return;
          }

          if (this.opts.isExamLocked()) {
            finish({ ok: false, message: '随堂考锁屏期间已禁用截屏收题' });
            return;
          }

          const cropped = thumbnail.crop(clamped);
          const imageDataUrl = cropped.toDataURL();
          finish({ ok: true });
          this.opts.showAndFocusMainWindow();
          this.opts.onCaptured({
            imageDataUrl,
            width: clamped.width,
            height: clamped.height,
            capturedAt: new Date().toISOString(),
            source: 'desktop_snip',
            suggestedTarget,
          });
        } catch {
          finish({
            ok: false,
            canceled: true,
            message: '截屏选区解析失败，请重新框选。',
          });
        }
      });

      overlayWin.webContents.once('did-finish-load', () => {
        if (overlayWin.isDestroyed() || settled) return;
        void overlayWin.webContents
          .executeJavaScript(`window.__setBackdrop(${JSON.stringify(previewDataUrl)});`)
          .catch(() => undefined)
          .finally(() => {
            if (!overlayWin.isDestroyed() && !settled) {
              overlayWin.setBounds(displayBounds);
              overlayWin.show();
              overlayWin.focus();
            }
          });
      });

      overlayWin.on('closed', () => {
        if (!settled) {
          finish({ ok: false, canceled: true });
        }
      });

      const overlayUrl = `data:text/html;charset=utf-8,${encodeURIComponent(
        buildSnipOverlayHtml()
      )}`;
      void overlayWin.loadURL(overlayUrl).catch(() => {
        finish({ ok: false, message: '无法加载截屏框选遮罩窗口。' });
      });
    });
  }

  public dispose(): void {
    const electron = getElectronRuntime();
    if (electron && this.registered && this.currentShortcut) {
      try {
        electron.globalShortcut.unregister(this.currentShortcut);
      } catch {
        // Ignore cleanup error during quit
      }
    }
    this.registered = false;
    this.closeOverlayIfOpen({ ok: false, canceled: true });
  }
}
