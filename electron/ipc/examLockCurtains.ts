// ============================================================================
// Multi-Monitor Deep-Forest Curtain Shield for Exam Lock Mode
// ============================================================================

import { app, BrowserWindow, screen } from 'electron';

const EXAM_LOCK_WATCHDOG_MS = 800;
const examLockCurtainWindows = new Set<BrowserWindow>();

export interface CreateExamLockCurtainsOptions {
  maskEnabled: boolean;
  mainWindow: BrowserWindow | null;
  isExamLocked: () => boolean;
  isForceQuitting: () => boolean;
}

export function buildExamLockCurtainDataUrl(): string {
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>青禾学律 · 副屏专注锁屏保护</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #0D1512;
    color: #EBF3EF;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    user-select: none;
    -webkit-user-select: none;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .panel {
    max-width: 640px;
    padding: 36px 44px;
    border-radius: 18px;
    background: #14201B;
    border: 1px solid #273C33;
    text-align: center;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px;
    border-radius: 999px;
    background: #1B2B24;
    border: 1px solid #273C33;
    color: #2EA87B;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    margin-bottom: 18px;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #2EA87B;
  }
  .title {
    font-size: 18px;
    font-weight: 600;
    line-height: 1.65;
    color: #EBF3EF;
  }
  .hint {
    margin-top: 12px;
    font-size: 13px;
    line-height: 1.6;
    color: #A6BDB2;
  }
</style>
</head>
<body>
  <div class="panel">
    <div class="badge"><span class="dot"></span><span>QINGHE STUDYOS · FOCUS SHIELD</span></div>
    <p class="title">青禾学律 · 专注锁屏保护中 · 请在主屏完成随堂解锁（紧急逃生 Ctrl+Shift+Alt+E）</p>
    <p class="hint">已开启多显示器深林遮罩，副屏已暂时隔离干扰；主屏完成随堂测评后将自动恢复。</p>
  </div>
</body>
</html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

export function destroyExamLockCurtains(): void {
  const curtains = Array.from(examLockCurtainWindows);
  examLockCurtainWindows.clear();
  for (const curtain of curtains) {
    try {
      if (!curtain.isDestroyed()) {
        curtain.setClosable(true);
        curtain.setAlwaysOnTop(false);
        curtain.destroy();
      }
    } catch {
      // Ignore cleanup errors during window teardown
    }
  }
}

export function bringExamLockCurtainsToTop(): void {
  for (const curtain of examLockCurtainWindows) {
    if (!curtain.isDestroyed()) {
      curtain.setAlwaysOnTop(true, 'screen-saver');
    }
  }
}

export function createExamLockCurtains(options: CreateExamLockCurtainsOptions): void {
  destroyExamLockCurtains();

  if (!options.maskEnabled) {
    return;
  }

  let allDisplays: Electron.Display[];
  try {
    allDisplays = screen.getAllDisplays();
  } catch {
    return;
  }
  if (allDisplays.length <= 1) {
    return;
  }

  const hostDisplay =
    options.mainWindow && !options.mainWindow.isDestroyed()
      ? screen.getDisplayMatching(options.mainWindow.getBounds())
      : screen.getPrimaryDisplay();
  const secondaryDisplays = allDisplays.filter((d) => d.id !== hostDisplay.id);
  if (secondaryDisplays.length === 0) {
    return;
  }

  const curtainDataUrl = buildExamLockCurtainDataUrl();
  for (const display of secondaryDisplays) {
    try {
      const { x, y, width, height } = display.bounds;
      const curtain = new BrowserWindow({
        x,
        y,
        width,
        height,
        frame: false,
        transparent: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        closable: false,
        focusable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        hasShadow: false,
        backgroundColor: '#0D1512',
        show: false,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });

      curtain.setAlwaysOnTop(true, 'screen-saver');
      if (process.platform === 'darwin') {
        curtain.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      }
      curtain.setBounds({ x, y, width, height });

      curtain.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

      curtain.on('close', (event) => {
        if (options.isExamLocked() && !options.isForceQuitting()) {
          event.preventDefault();
        }
      });

      curtain.on('closed', () => {
        examLockCurtainWindows.delete(curtain);
      });

      curtain.once('ready-to-show', () => {
        if (!curtain.isDestroyed() && options.isExamLocked()) {
          curtain.setBounds({ x, y, width, height });
          curtain.showInactive();
        }
      });

      void curtain.loadURL(curtainDataUrl);
      examLockCurtainWindows.add(curtain);
    } catch {
      // Never block primary exam lock if a secondary display fails to spawn a curtain
    }
  }
}

export interface ExamLockWatchdogContext {
  getMainWindow: () => BrowserWindow | null;
  isExamLocked: () => boolean;
  isForceQuitting: () => boolean;
}

export class ExamLockFocusWatchdog {
  private watchdogTimer: ReturnType<typeof setInterval> | null = null;
  private blurReclaimTimer: ReturnType<typeof setTimeout> | null = null;
  private watchedWindow: BrowserWindow | null = null;

  constructor(private readonly ctx: ExamLockWatchdogContext) {}

  private readonly onWindowBlur = (): void => {
    if (!this.ctx.isExamLocked() || this.ctx.isForceQuitting()) return;
    if (this.blurReclaimTimer) {
      clearTimeout(this.blurReclaimTimer);
    }
    this.blurReclaimTimer = setTimeout(() => {
      this.blurReclaimTimer = null;
      this.reclaimFocus();
    }, 60);
  };

  private readonly onWindowMinimize = (): void => {
    if (!this.ctx.isExamLocked() || this.ctx.isForceQuitting()) return;
    this.reclaimFocus();
  };

  public reclaimFocus(): void {
    const mainWindow = this.ctx.getMainWindow();
    if (
      !this.ctx.isExamLocked() ||
      this.ctx.isForceQuitting() ||
      !mainWindow ||
      mainWindow.isDestroyed()
    ) {
      return;
    }
    try {
      if (process.platform === 'darwin') {
        app.focus({ steal: true });
      }
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      if (!mainWindow.isVisible()) {
        mainWindow.show();
      }
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
      if (process.platform === 'win32' && !mainWindow.isKiosk()) {
        mainWindow.setKiosk(true);
      }
      if (!mainWindow.isFullScreen()) {
        mainWindow.setFullScreen(true);
      }
      mainWindow.moveTop();
      mainWindow.focus();
      bringExamLockCurtainsToTop();
    } catch {
      // Ignore transient window-state transition errors
    }
  }

  public start(): void {
    this.stop();
    const mainWindow = this.ctx.getMainWindow();
    if (!mainWindow || mainWindow.isDestroyed()) return;

    this.watchedWindow = mainWindow;
    mainWindow.on('blur', this.onWindowBlur);
    mainWindow.on('minimize', this.onWindowMinimize);

    this.watchdogTimer = setInterval(() => {
      const win = this.ctx.getMainWindow();
      if (
        !this.ctx.isExamLocked() ||
        this.ctx.isForceQuitting() ||
        !win ||
        win.isDestroyed()
      ) {
        this.stop();
        return;
      }
      if (!win.isFocused() || !win.isVisible() || win.isMinimized()) {
        this.reclaimFocus();
      } else {
        win.setAlwaysOnTop(true, 'screen-saver');
        win.moveTop();
      }
    }, EXAM_LOCK_WATCHDOG_MS);
  }

  public stop(): void {
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.blurReclaimTimer) {
      clearTimeout(this.blurReclaimTimer);
      this.blurReclaimTimer = null;
    }
    if (this.watchedWindow && !this.watchedWindow.isDestroyed()) {
      this.watchedWindow.removeListener('blur', this.onWindowBlur);
      this.watchedWindow.removeListener('minimize', this.onWindowMinimize);
    }
    this.watchedWindow = null;
  }
}

export function lockMainWindowForExam(
  mainWindow: BrowserWindow,
  maskEnabled: boolean,
  isExamLocked: () => boolean,
  isForceQuitting: () => boolean
): void {
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setClosable(false);
  mainWindow.setMinimizable(false);

  if (process.platform === 'darwin') {
    try {
      app.focus({ steal: true });
    } catch {
      // ignore focus steal failure
    }
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    if (!mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(true);
    }
  } else {
    if (!mainWindow.isKiosk()) {
      mainWindow.setKiosk(true);
    }
    if (!mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(true);
    }
  }

  createExamLockCurtains({
    maskEnabled,
    mainWindow,
    isExamLocked,
    isForceQuitting,
  });
  mainWindow.moveTop();
  mainWindow.focus();
}

export function unlockMainWindowFromExam(mainWindow: BrowserWindow): void {
  mainWindow.setClosable(true);
  mainWindow.setMinimizable(true);
  mainWindow.setAlwaysOnTop(false);
  if (mainWindow.isKiosk()) {
    mainWindow.setKiosk(false);
  }
  if (mainWindow.isFullScreen()) {
    mainWindow.setFullScreen(false);
  }
  if (process.platform === 'darwin') {
    mainWindow.setVisibleOnAllWorkspaces(false);
  }
}
