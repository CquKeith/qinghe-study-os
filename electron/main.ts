import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  powerMonitor,
  screen,
  shell,
  Tray,
} from 'electron';
import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  DEFAULT_WIN11_HOSTS_DOMAINS,
  StudyMonitorEngine,
  applyHostsBlock,
  enforceFocusActionOnSystem,
  restoreHostsFile,
  restoreHostsFileSync,
} from './monitor';
import { LanSnapBridgeManager } from './lanSnapBridge';
import { BrowserBridgeManager } from './browserBridge';
import type {
  BrowserBridgeFocusState,
  BrowserNoteCapturePayload,
  CloudSyncHttpRequest,
  CloudSyncHttpResponse,
  DesktopNotificationPayload,
  EnforceFocusAction,
  ExamLockPayload,
  GeminiCliResult,
  HudStatePayload,
  LanFsrsDueSnapshot,
  LanFsrsReviewedEvent,
  LanSnapPhotoPayload,
  LanSnapTargetKind,
  LocalVaultFile,
  LocalVaultFileExt,
  LocalVaultReadResult,
  LocalVaultScanResult,
  MonitorEventPayload,
  StateBackupSnapshotInfo,
  StudyAppState,
  SupervisionConfig,
  SystemPowerEventType,
} from '../src/types/index';

const DEV_SERVER_URL = process.env.ELECTRON_START_URL?.trim() || '';
const STATE_FILENAME = 'qinghe-study-state.json';
const ROLLING_BACKUPS_DIRNAME = 'backups';
const ROLLING_BACKUP_FILENAME_RE = /^qinghe-backup-\d{4}-\d{2}-\d{2}\.json$/;
const MAX_ROLLING_BACKUPS = 7;
const EMERGENCY_SHORTCUT_PRIMARY = 'Control+Shift+Alt+E';
const EMERGENCY_SHORTCUT_MAC = 'Command+Shift+Alt+E';
const EXAM_LOCK_WATCHDOG_MS = 800;
const WEBHOOK_TIMEOUT_MS = 10_000;
const CLOUD_SYNC_TIMEOUT_MS = 20_000;
const CLOUD_SYNC_MAX_RESPONSE_BYTES = 15 * 1024 * 1024;
const CLOUD_SYNC_ALLOWED_METHODS = new Set<CloudSyncHttpRequest['method']>([
  'GET',
  'PUT',
  'POST',
  'PATCH',
  'MKCOL',
]);

let mainWindow: BrowserWindow | null = null;
let hudWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
const examLockCurtainWindows = new Set<BrowserWindow>();
const activeNotifications = new Set<Notification>();
const activeTaggedNotifications = new Map<string, Notification>();

let isExamLocked = false;
let isForceQuitting = false;
let hudWasOpenBeforeLock = false;
let hostsBlockCurrentlyActive = false;
let lastKnownMultiMonitorLockMask = true;
let powerMonitorRegistered = false;
let lastHudState: HudStatePayload | null = null;
let activeExamLockPayload: ExamLockPayload | null = null;

let examLockWatchdogTimer: ReturnType<typeof setInterval> | null = null;
let examLockBlurReclaimTimer: ReturnType<typeof setTimeout> | null = null;
let examLockWatchedWindow: BrowserWindow | null = null;

const monitorEngine = new StudyMonitorEngine({
  getMainWindow: () => mainWindow,
  onEvent: (event: MonitorEventPayload) => {
    sendToMain('monitor:event', event);

    const cfg = monitorEngine.getConfig();
    if (
      event.type === 'distraction_limit_reached' &&
      cfg?.level === 'exam_lock' &&
      !isExamLocked
    ) {
      const payload: ExamLockPayload = {
        reason:
          event.message ||
          `检测到分心窗口「${event.window.appName}」超过 ${event.graceSeconds} 秒，请完成随堂考解锁。`,
        appName: event.window.appName,
        windowTitle: event.window.windowTitle,
        questionCount: 2,
        passThreshold: cfg.passThreshold || 80,
        triggeredAt: new Date().toISOString(),
      };
      enterExamLockInternal(payload);
    }
  },
});

const lanSnapBridge = new LanSnapBridgeManager({
  onPhotoReceived: (payload: LanSnapPhotoPayload) => {
    sendToMain('lan-snap:photo-received', payload);
  },
  onFsrsReviewed: (payload: LanFsrsReviewedEvent) => {
    sendToMain('lanSnap:onFsrsReviewed', payload);
  },
});

const browserBridge = new BrowserBridgeManager({
  onNoteCaptured: (payload: BrowserNoteCapturePayload) => {
    sendToMain('browser-bridge:note-captured', payload);
  },
});

function getBrowserBridgeTokenFilePath(): string {
  return path.join(app.getPath('userData'), 'browser-bridge-token.json');
}

function getPreloadPath(): string {
  return path.join(__dirname, 'preload.cjs');
}

function getDistIndexPath(): string {
  return path.join(__dirname, '../dist/index.html');
}

function getStateFilePath(): string {
  return path.join(app.getPath('userData'), STATE_FILENAME);
}

function getRollingBackupsDir(): string {
  return path.join(app.getPath('userData'), ROLLING_BACKUPS_DIRNAME);
}

function getLocalDateKey(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function sendToMain(channel: string, ...args: unknown[]): void {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send(channel, ...args);
  }
}

function sendToHud(channel: string, ...args: unknown[]): void {
  if (hudWindow && !hudWindow.isDestroyed() && !hudWindow.webContents.isDestroyed()) {
    hudWindow.webContents.send(channel, ...args);
  }
}

// ============================================================================
// Pure-Node PNG Generator for Crisp Cross-Platform Botanical Emerald Tray Icon
// ============================================================================

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function loadAppIcon(): Electron.NativeImage | null {
  const candidates = [
    path.join(__dirname, '../build/icon.png'),
    path.join(process.resourcesPath || '', 'icon.png'),
  ];
  for (const iconPath of candidates) {
    try {
      if (iconPath && fsSync.existsSync(iconPath)) {
        const image = nativeImage.createFromPath(iconPath);
        if (!image.isEmpty()) {
          return image;
        }
      }
    } catch {
      // Ignore icon load failure and fall back gracefully
    }
  }
  return null;
}

function createEmeraldTrayIcon(): Electron.NativeImage {
  try {
    const isMac = process.platform === 'darwin';
    const size = isMac ? 36 : 22;
    const raw = Buffer.alloc(size * (1 + size * 4));
    const cx = (size - 1) / 2;
    const cy = (size - 1) / 2;
    const radius = size * 0.44;

    for (let y = 0; y < size; y += 1) {
      const rowOffset = y * (1 + size * 4);
      raw[rowOffset] = 0; // PNG filter type 0 (None)
      for (let x = 0; x < size; x += 1) {
        const pxOffset = rowOffset + 1 + x * 4;
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist <= radius) {
          // Botanical Emerald #1B7F5C with subtle soft border and white sprout mark
          const edgeAlpha =
            dist > radius - 1.2
              ? Math.max(0, Math.min(255, Math.round(((radius - dist) / 1.2) * 255)))
              : 255;
          const nx = (x - cx) / radius;
          const ny = (y - cy) / radius;
          const isStem = Math.abs(nx) < 0.12 && ny > -0.15 && ny < 0.52;
          const isLeftLeaf =
            nx >= -0.52 &&
            nx <= -0.02 &&
            ny >= -0.45 &&
            ny <= 0.08 &&
            Math.abs(nx + ny + 0.25) < 0.22;
          const isRightLeaf =
            nx >= 0.02 &&
            nx <= 0.52 &&
            ny >= -0.52 &&
            ny <= 0.02 &&
            Math.abs(nx - ny - 0.32) < 0.22;

          if (isStem || isLeftLeaf || isRightLeaf) {
            raw[pxOffset] = 247;
            raw[pxOffset + 1] = 251;
            raw[pxOffset + 2] = 248;
            raw[pxOffset + 3] = edgeAlpha;
          } else {
            raw[pxOffset] = 27;
            raw[pxOffset + 1] = 127;
            raw[pxOffset + 2] = 92;
            raw[pxOffset + 3] = edgeAlpha;
          }
        } else {
          raw[pxOffset] = 0;
          raw[pxOffset + 1] = 0;
          raw[pxOffset + 2] = 0;
          raw[pxOffset + 3] = 0;
        }
      }
    }

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const png = Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      makePngChunk('IHDR', ihdr),
      makePngChunk('IDAT', zlib.deflateSync(raw)),
      makePngChunk('IEND', Buffer.alloc(0)),
    ]);

    return isMac
      ? nativeImage.createFromBuffer(png, { scaleFactor: 2 })
      : nativeImage.createFromBuffer(png);
  } catch {
    return nativeImage.createEmpty();
  }
}

// ============================================================================
// Exam Lock Focus-Reclaim Watchdog (Hardened Against Alt+Tab / Win+D Bypass)
// ============================================================================

function reclaimExamLockFocus(): void {
  if (!isExamLocked || isForceQuitting || !mainWindow || mainWindow.isDestroyed()) {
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
    for (const curtain of examLockCurtainWindows) {
      if (!curtain.isDestroyed()) {
        curtain.setAlwaysOnTop(true, 'screen-saver');
      }
    }
  } catch {
    // Ignore transient window-state transition errors
  }
}

function handleExamLockWindowBlur(): void {
  if (!isExamLocked || isForceQuitting) return;
  if (examLockBlurReclaimTimer) {
    clearTimeout(examLockBlurReclaimTimer);
  }
  examLockBlurReclaimTimer = setTimeout(() => {
    examLockBlurReclaimTimer = null;
    reclaimExamLockFocus();
  }, 60);
}

function handleExamLockWindowMinimize(): void {
  if (!isExamLocked || isForceQuitting) return;
  reclaimExamLockFocus();
}

function stopExamLockWatchdog(): void {
  if (examLockWatchdogTimer) {
    clearInterval(examLockWatchdogTimer);
    examLockWatchdogTimer = null;
  }
  if (examLockBlurReclaimTimer) {
    clearTimeout(examLockBlurReclaimTimer);
    examLockBlurReclaimTimer = null;
  }
  if (examLockWatchedWindow && !examLockWatchedWindow.isDestroyed()) {
    examLockWatchedWindow.removeListener('blur', handleExamLockWindowBlur);
    examLockWatchedWindow.removeListener('minimize', handleExamLockWindowMinimize);
  }
  examLockWatchedWindow = null;
}

function startExamLockWatchdog(): void {
  stopExamLockWatchdog();
  if (!mainWindow || mainWindow.isDestroyed()) return;

  examLockWatchedWindow = mainWindow;
  mainWindow.on('blur', handleExamLockWindowBlur);
  mainWindow.on('minimize', handleExamLockWindowMinimize);

  examLockWatchdogTimer = setInterval(() => {
    if (!isExamLocked || isForceQuitting) {
      stopExamLockWatchdog();
      return;
    }
    if (!mainWindow || mainWindow.isDestroyed()) {
      stopExamLockWatchdog();
      return;
    }
    if (
      !mainWindow.isFocused() ||
      !mainWindow.isVisible() ||
      mainWindow.isMinimized()
    ) {
      reclaimExamLockFocus();
    } else {
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
      mainWindow.moveTop();
    }
  }, EXAM_LOCK_WATCHDOG_MS);
}

// ============================================================================
// Window Management: Main Window, Floating HUD, Fullscreen Exam Lock
// ============================================================================

function createMainWindow(): BrowserWindow {
  const appIcon = loadAppIcon();
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    title: '青禾学律 · QingHe StudyOS',
    backgroundColor: '#F7F9F7',
    ...(appIcon ? { icon: appIcon } : {}),
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'default' as const }
      : { autoHideMenuBar: true }),
    show: false,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) {
      win.show();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.on('close', (event) => {
    if (isExamLocked && !isForceQuitting) {
      event.preventDefault();
      reclaimExamLockFocus();
      return;
    }
  });

  win.on('closed', () => {
    stopExamLockWatchdog();
    destroyExamLockCurtains();
    lanSnapBridge.stopSync();
    mainWindow = null;
    if (hudWindow && !hudWindow.isDestroyed()) {
      hudWindow.close();
      hudWindow = null;
    }
  });

  if (DEV_SERVER_URL) {
    void win.loadURL(DEV_SERVER_URL);
  } else {
    void win.loadFile(getDistIndexPath());
  }

  return win;
}

function showAndFocusMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow();
    return;
  }
  if (process.platform === 'darwin') {
    try {
      app.focus({ steal: true });
    } catch {
      // ignore focus steal failure
    }
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
  mainWindow.moveTop();
}

function createOrShowHudWindow(): BrowserWindow {
  if (hudWindow && !hudWindow.isDestroyed()) {
    if (!isExamLocked) {
      hudWindow.showInactive();
    }
    if (lastHudState) {
      sendToHud('hud:state', lastHudState);
    }
    return hudWindow;
  }

  const display = screen.getPrimaryDisplay();
  const workArea = display.workArea;
  const width = 396;
  const height = 96;
  const x = Math.max(workArea.x + 16, workArea.x + workArea.width - width - 24);
  const y = workArea.y + 24;

  const hud = new BrowserWindow({
    width,
    height,
    x,
    y,
    frame: false,
    transparent: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: true,
    backgroundColor: '#00000000',
    show: false,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (process.platform === 'darwin') {
    hud.setAlwaysOnTop(true, 'floating');
    hud.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  } else {
    hud.setAlwaysOnTop(true, 'screen-saver');
  }

  hud.once('ready-to-show', () => {
    if (!hud.isDestroyed() && !isExamLocked) {
      hud.showInactive();
    }
  });

  hud.webContents.on('did-finish-load', () => {
    if (lastHudState) {
      sendToHud('hud:state', lastHudState);
    }
  });

  hud.on('closed', () => {
    hudWindow = null;
    refreshTrayMenu();
  });

  if (DEV_SERVER_URL) {
    const cleanBase = DEV_SERVER_URL.replace(/\/+$/, '');
    void hud.loadURL(`${cleanBase}/#/hud`);
  } else {
    void hud.loadFile(getDistIndexPath(), { hash: '/hud' });
  }

  hudWindow = hud;
  refreshTrayMenu();
  return hud;
}

function toggleFloatingHudInternal(desiredOpen?: boolean): { ok: boolean; open: boolean } {
  const currentlyOpen = Boolean(hudWindow && !hudWindow.isDestroyed() && hudWindow.isVisible());
  const nextOpen = typeof desiredOpen === 'boolean' ? desiredOpen : !currentlyOpen;

  if (nextOpen) {
    createOrShowHudWindow();
    refreshTrayMenu();
    return { ok: true, open: true };
  }

  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.hide();
  }
  refreshTrayMenu();
  return { ok: true, open: false };
}

function buildExamLockCurtainDataUrl(): string {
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

function destroyExamLockCurtains(): void {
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

function createExamLockCurtains(): void {
  destroyExamLockCurtains();

  const cfg = monitorEngine.getConfig();
  const maskEnabled =
    cfg?.multiMonitorLockMask !== undefined
      ? cfg.multiMonitorLockMask !== false
      : lastKnownMultiMonitorLockMask !== false;
  if (!maskEnabled) {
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
    mainWindow && !mainWindow.isDestroyed()
      ? screen.getDisplayMatching(mainWindow.getBounds())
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
        if (isExamLocked && !isForceQuitting) {
          event.preventDefault();
        }
      });

      curtain.on('closed', () => {
        examLockCurtainWindows.delete(curtain);
      });

      curtain.once('ready-to-show', () => {
        if (!curtain.isDestroyed() && isExamLocked) {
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

function enterExamLockInternal(payload: ExamLockPayload): { ok: boolean } {
  const alreadyLocked = isExamLocked;
  isExamLocked = true;
  activeExamLockPayload = payload;
  monitorEngine.setExamLockActive(true);

  if (!alreadyLocked && hudWindow && !hudWindow.isDestroyed() && hudWindow.isVisible()) {
    hudWasOpenBeforeLock = true;
    hudWindow.hide();
  }

  showAndFocusMainWindow();

  if (mainWindow && !mainWindow.isDestroyed()) {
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
    createExamLockCurtains();
    mainWindow.moveTop();
    mainWindow.focus();
    startExamLockWatchdog();
  }

  refreshTrayMenu();
  return { ok: true };
}

function exitExamLockInternal(): { ok: boolean } {
  isExamLocked = false;
  activeExamLockPayload = null;
  stopExamLockWatchdog();
  destroyExamLockCurtains();
  monitorEngine.setExamLockActive(false);

  if (mainWindow && !mainWindow.isDestroyed()) {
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

  if (hudWasOpenBeforeLock && hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.showInactive();
  }
  hudWasOpenBeforeLock = false;

  refreshTrayMenu();
  return { ok: true };
}

function triggerEmergencyEscape(): void {
  exitExamLockInternal();
  sendToMain('exam-lock:emergency-escape');
}

// ============================================================================
// Auto-Launch & System Hosts Controls
// ============================================================================

function handleSetAutoLaunch(enabled: boolean): {
  ok: boolean;
  enabled: boolean;
  message?: string;
} {
  if (process.platform !== 'win32' && process.platform !== 'darwin') {
    return {
      ok: false,
      enabled: false,
      message: '当前操作系统不支持通过桌面端设置开机自启动。',
    };
  }

  try {
    const nextEnabled = Boolean(enabled);
    app.setLoginItemSettings(
      process.platform === 'darwin'
        ? { openAtLogin: nextEnabled, openAsHidden: false }
        : { openAtLogin: nextEnabled }
    );
    return {
      ok: true,
      enabled: nextEnabled,
      message: nextEnabled
        ? process.platform === 'darwin'
          ? '已开启 macOS 登录自动启动青禾学律（28 考研自律版）。'
          : '已开启系统开机自动启动青禾学律（28 考研自律版）。'
        : '已关闭开机自动启动。',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      enabled: false,
      message: `设置开机自启动失败：${message}`,
    };
  }
}

async function handleToggleHostsBlock(
  enabled: boolean,
  domains?: string[]
): Promise<{ ok: boolean; active: boolean; message?: string }> {
  if (enabled) {
    const targetDomains =
      Array.isArray(domains) && domains.length > 0
        ? domains
        : (monitorEngine.getConfig()?.blacklistDomains ??
          DEFAULT_WIN11_HOSTS_DOMAINS);
    const res = await applyHostsBlock(targetDomains);
    if (res.ok) {
      hostsBlockCurrentlyActive = true;
      return {
        ok: true,
        active: true,
        message: `已开启系统 hosts 域名屏蔽（${res.blockedCount ?? targetDomains.length} 个娱乐站点），退出软件或重启时将自动恢复网络。`,
      };
    }
    hostsBlockCurrentlyActive = false;
    return {
      ok: false,
      active: false,
      message:
        res.error ||
        '启用系统 hosts 屏蔽失败（需要管理员权限，已自动保持窗口级督学）。',
    };
  }

  const res = await restoreHostsFile();
  if (res.ok) {
    hostsBlockCurrentlyActive = false;
    return {
      ok: true,
      active: false,
      message: '已关闭系统 hosts 屏蔽并恢复所有网站正常访问。',
    };
  }

  return {
    ok: false,
    active: hostsBlockCurrentlyActive,
    message: res.error || '恢复系统 hosts 文件失败，请以管理员身份运行后重试。',
  };
}

// ============================================================================
// System Tray
// ============================================================================

function getTrayStatusLabel(): string {
  if (isExamLocked) {
    return `状态：随堂考锁屏中${activeExamLockPayload?.appName ? ` (${activeExamLockPayload.appName})` : ''}`;
  }
  if (lastHudState?.isActive) {
    if (lastHudState.isDistracted) {
      return `状态：分心警告 (${lastHudState.distractionSeconds}s/${lastHudState.graceSeconds}s)`;
    }
    const mins = Math.floor(lastHudState.elapsedSeconds / 60);
    return `状态：专注中 · ${lastHudState.taskTitle.slice(0, 14)} (${mins}m)`;
  }
  return '状态：待命 · 青禾学律 28考研督学';
}

function refreshTrayMenu(): void {
  if (!tray || tray.isDestroyed()) return;

  const hudOpen = Boolean(hudWindow && !hudWindow.isDestroyed() && hudWindow.isVisible());
  const statusText = getTrayStatusLabel();
  tray.setToolTip(`青禾学律 · QingHe StudyOS\n${statusText}`);

  const menu = Menu.buildFromTemplate([
    { label: statusText, enabled: false },
    { type: 'separator' },
    {
      label: '打开主窗口',
      click: () => {
        showAndFocusMainWindow();
      },
    },
    {
      label: hudOpen ? '隐藏悬浮自律条 (HUD)' : '显示悬浮自律条 (HUD)',
      enabled: !isExamLocked,
      click: () => {
        toggleFloatingHudInternal(!hudOpen);
      },
    },
    ...(isExamLocked
      ? [
          {
            label:
              process.platform === 'darwin'
                ? '紧急逃生解锁 (⌘+Shift+Option+E)'
                : '紧急逃生解锁 (Ctrl+Shift+Alt+E)',
            click: () => {
              triggerEmergencyEscape();
            },
          },
        ]
      : [
          {
            label: '立即进入随堂考锁屏',
            click: () => {
              const cfg = monitorEngine.getConfig();
              const payload: ExamLockPayload = {
                reason: '通过系统托盘主动开启随堂考专注锁定',
                appName: 'QingHe Tray',
                windowTitle: '主动自律锁屏',
                questionCount: 2,
                passThreshold: cfg?.passThreshold || 80,
                triggeredAt: new Date().toISOString(),
              };
              enterExamLockInternal(payload);
              sendToMain('exam-lock:trigger', payload);
            },
          },
        ]),
    { type: 'separator' },
    {
      label: '退出青禾学律',
      enabled: !isExamLocked,
      click: () => {
        isForceQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
}

function setupMacAppMenu(): void {
  if (process.platform !== 'darwin') return;
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: '青禾学律',
      submenu: [
        { role: 'about', label: '关于青禾学律 QingHe StudyOS' },
        { type: 'separator' },
        { role: 'hide', label: '隐藏青禾学律' },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        { role: 'quit', label: '退出青禾学律' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '拷贝' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '窗口',
      submenu: [
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
        { role: 'close', label: '关闭窗口' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function setupTray(): void {
  try {
    const icon = createEmeraldTrayIcon();
    tray = new Tray(icon);
    if (process.platform !== 'darwin') {
      tray.on('click', () => {
        showAndFocusMainWindow();
      });
    }
    refreshTrayMenu();
  } catch {
    tray = null;
  }
}

// ============================================================================
// Atomic JSON State Persistence & 7-Day Rolling Daily Backups
// ============================================================================

function isValidStudyAppStateObject(
  candidate: unknown
): candidate is StudyAppState {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }
  const obj = candidate as Partial<StudyAppState>;
  return (
    typeof obj.version === 'number' ||
    Array.isArray(obj.courses) ||
    Array.isArray(obj.nodes)
  );
}

async function writeFileAtomically(
  filePath: string,
  content: string
): Promise<void> {
  const dir = path.dirname(filePath);
  const tempPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  await fs.mkdir(dir, { recursive: true });
  try {
    await fs.writeFile(tempPath, content, 'utf8');
    try {
      await fs.rename(tempPath, filePath);
    } catch {
      // Fallback for Windows transient AV lock during atomic replace
      await fs.copyFile(tempPath, filePath);
      await fs.unlink(tempPath).catch(() => undefined);
    }
  } catch (error) {
    await fs.unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

async function writeRollingDailyBackup(serializedState: string): Promise<void> {
  const backupsDir = getRollingBackupsDir();
  const todayFile = `qinghe-backup-${getLocalDateKey()}.json`;
  const targetPath = path.join(backupsDir, todayFile);

  await writeFileAtomically(targetPath, serializedState);

  const entries = await fs.readdir(backupsDir);
  const backupFiles = entries
    .filter((name) => ROLLING_BACKUP_FILENAME_RE.test(name))
    .sort((a, b) => b.localeCompare(a));

  if (backupFiles.length > MAX_ROLLING_BACKUPS) {
    const toDelete = backupFiles.slice(MAX_ROLLING_BACKUPS);
    for (const staleFile of toDelete) {
      await fs.unlink(path.join(backupsDir, staleFile)).catch(() => undefined);
    }
  }
}

async function recoverFromNewestRollingBackup(
  primaryFilePath: string
): Promise<StudyAppState | null> {
  const backupsDir = getRollingBackupsDir();
  let entries: string[];
  try {
    entries = await fs.readdir(backupsDir);
  } catch {
    return null;
  }

  const backupFiles = entries
    .filter((name) => ROLLING_BACKUP_FILENAME_RE.test(name))
    .sort((a, b) => b.localeCompare(a));

  for (const fileName of backupFiles) {
    const candidatePath = path.join(backupsDir, fileName);
    try {
      const content = await fs.readFile(candidatePath, 'utf8');
      const parsed: unknown = JSON.parse(content);
      if (!isValidStudyAppStateObject(parsed)) continue;

      await writeFileAtomically(primaryFilePath, content).catch(() => undefined);
      if (typeof parsed.supervision?.multiMonitorLockMask === 'boolean') {
        lastKnownMultiMonitorLockMask = parsed.supervision.multiMonitorLockMask;
      }
      if (
        typeof parsed.localVaultPath === 'string' &&
        parsed.localVaultPath.trim()
      ) {
        await registerAuthorizedVaultRoot(parsed.localVaultPath);
      }
      return parsed;
    } catch {
      // Skip corrupt backup and continue to next newest snapshot
    }
  }

  return null;
}

async function handleListStateBackups(): Promise<StateBackupSnapshotInfo[]> {
  const backupsDir = getRollingBackupsDir();
  let entries: string[];
  try {
    entries = await fs.readdir(backupsDir);
  } catch {
    return [];
  }

  const backupFiles = entries
    .filter((name) => ROLLING_BACKUP_FILENAME_RE.test(name))
    .sort((a, b) => b.localeCompare(a))
    .slice(0, MAX_ROLLING_BACKUPS);

  const snapshots: StateBackupSnapshotInfo[] = [];
  for (const fileName of backupFiles) {
    const match = fileName.match(/^qinghe-backup-(\d{4}-\d{2}-\d{2})\.json$/);
    if (!match) continue;
    const fullPath = path.join(backupsDir, fileName);
    try {
      const [stat, content] = await Promise.all([
        fs.stat(fullPath),
        fs.readFile(fullPath, 'utf8'),
      ]);
      if (!stat.isFile()) continue;
      const parsed: unknown = JSON.parse(content);
      if (!isValidStudyAppStateObject(parsed)) continue;

      snapshots.push({
        fileName,
        dateKey: match[1],
        savedAt:
          typeof parsed.lastSyncedAt === 'string' && parsed.lastSyncedAt
            ? parsed.lastSyncedAt
            : stat.mtime.toISOString(),
        sizeBytes: stat.size,
        streakDays: Number(parsed.studentProfile?.streakDays) || 0,
        mistakesCount: Array.isArray(parsed.mistakes)
          ? parsed.mistakes.length
          : 0,
        questionsCount: Array.isArray(parsed.questions)
          ? parsed.questions.length
          : 0,
        profileMode: parsed.profileMode === 'demo' ? 'demo' : 'formal',
      });
    } catch {
      // Skip unreadable or malformed backup files
    }
  }

  return snapshots;
}

async function handleRestoreStateBackup(
  fileName: string
): Promise<{ ok: boolean; state?: StudyAppState; error?: string }> {
  const cleanName = String(fileName ?? '').trim();
  if (!ROLLING_BACKUP_FILENAME_RE.test(cleanName)) {
    return {
      ok: false,
      error: '非法快照文件名，已拒绝恢复请求。',
    };
  }

  const backupsDir = getRollingBackupsDir();
  const candidatePath = path.join(backupsDir, cleanName);
  if (!isPathInsideRoot(candidatePath, backupsDir)) {
    return {
      ok: false,
      error: '安全策略拦截：快照路径超出备份目录范围。',
    };
  }

  let canonicalBackupsDir: string;
  let canonicalTarget: string;
  try {
    canonicalBackupsDir = await fs.realpath(backupsDir);
    canonicalTarget = await fs.realpath(candidatePath);
  } catch {
    return {
      ok: false,
      error: '指定的本地快照文件不存在或已被移除。',
    };
  }

  if (!isPathInsideRoot(canonicalTarget, canonicalBackupsDir)) {
    return {
      ok: false,
      error: '安全策略拦截：快照符号链接指向备份目录之外。',
    };
  }

  try {
    const content = await fs.readFile(canonicalTarget, 'utf8');
    const parsed: unknown = JSON.parse(content);
    if (!isValidStudyAppStateObject(parsed)) {
      return {
        ok: false,
        error: '该快照文件内容不完整或已损坏，无法恢复。',
      };
    }

    await writeFileAtomically(getStateFilePath(), content);
    if (typeof parsed.supervision?.multiMonitorLockMask === 'boolean') {
      lastKnownMultiMonitorLockMask = parsed.supervision.multiMonitorLockMask;
    }
    if (
      typeof parsed.localVaultPath === 'string' &&
      parsed.localVaultPath.trim()
    ) {
      await registerAuthorizedVaultRoot(parsed.localVaultPath);
    }
    return { ok: true, state: parsed };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      error: `读取或恢复本地快照失败：${message}`,
    };
  }
}

async function loadStateFromDisk(): Promise<StudyAppState | null> {
  const filePath = getStateFilePath();
  let content: string;
  try {
    content = await fs.readFile(filePath, 'utf8');
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err.code === 'ENOENT') {
      return null;
    }
    return recoverFromNewestRollingBackup(filePath);
  }

  try {
    const parsed: unknown = JSON.parse(content);
    if (!isValidStudyAppStateObject(parsed)) {
      throw new Error('Primary state JSON does not match expected schema');
    }
    if (typeof parsed.supervision?.multiMonitorLockMask === 'boolean') {
      lastKnownMultiMonitorLockMask = parsed.supervision.multiMonitorLockMask;
    }
    if (
      typeof parsed.localVaultPath === 'string' &&
      parsed.localVaultPath.trim()
    ) {
      await registerAuthorizedVaultRoot(parsed.localVaultPath);
    }
    return parsed;
  } catch {
    // Backup corrupted state file rather than crashing startup, then auto-recover from newest rolling backup
    try {
      const backupPath = `${filePath}.corrupt.${Date.now()}.bak`;
      await fs.rename(filePath, backupPath);
    } catch {
      // ignore backup rename failure
    }
    return recoverFromNewestRollingBackup(filePath);
  }
}

async function saveStateToDisk(
  state: StudyAppState
): Promise<{ ok: boolean; error?: string }> {
  const filePath = getStateFilePath();
  try {
    if (typeof state.supervision?.multiMonitorLockMask === 'boolean') {
      lastKnownMultiMonitorLockMask = state.supervision.multiMonitorLockMask;
    }
    const serialized = JSON.stringify(state, null, 2);
    await writeFileAtomically(filePath, serialized);
    // Maintain 7-day rolling daily backup snapshots in userData/backups/
    await writeRollingDailyBackup(serialized).catch(() => undefined);
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
}

// ============================================================================
// Gemini CLI Bridge
// ============================================================================

const SAFE_COMMAND_RE = /^[a-zA-Z0-9._:/\\ -]+$/;

function resolveExecutableOnPath(cmd: string): Promise<string | null> {
  return new Promise((resolve) => {
    const trimmed = cmd.trim();
    if (!trimmed || !SAFE_COMMAND_RE.test(trimmed)) {
      resolve(null);
      return;
    }

    const locator = process.platform === 'win32' ? 'where.exe' : 'which';
    execFile(
      locator,
      [trimmed],
      { timeout: 3000, windowsHide: true },
      (error, stdout) => {
        if (error || !stdout) {
          resolve(null);
          return;
        }
        const candidates = stdout
          .replace(/\r/g, '')
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);
        if (candidates.length === 0) {
          resolve(null);
          return;
        }
        if (process.platform === 'win32') {
          const preferred =
            candidates.find((c) => /\.exe$/i.test(c)) ??
            candidates.find((c) => /\.(cmd|bat)$/i.test(c)) ??
            candidates[0];
          resolve(preferred);
          return;
        }
        resolve(candidates[0]);
      }
    );
  });
}

async function runGeminiCliBridge(
  prompt: string,
  command?: string
): Promise<GeminiCliResult> {
  const cleanPrompt = String(prompt ?? '').trim();
  if (!cleanPrompt) {
    return { ok: false, error: 'Prompt 不能为空。' };
  }

  const requestedCmd = (command?.trim() || 'gemini').split(/\s+/)[0];
  if (!SAFE_COMMAND_RE.test(requestedCmd)) {
    return {
      ok: false,
      error: `不合法的 CLI 命令名：${requestedCmd}`,
    };
  }

  let resolvedPath = await resolveExecutableOnPath(requestedCmd);
  if (!resolvedPath && path.isAbsolute(requestedCmd)) {
    try {
      await fs.access(requestedCmd);
      resolvedPath = requestedCmd;
    } catch {
      resolvedPath = null;
    }
  }

  if (!resolvedPath) {
    return {
      ok: false,
      error: `未在系统 PATH 中检测到「${requestedCmd}」命令。请先安装 @google/gemini-cli 并完成登录，或在设置中改用 Gemini API Key / 内置引擎。`,
    };
  }

  const isWinBatch =
    process.platform === 'win32' && /\.(cmd|bat)$/i.test(resolvedPath);

  if (isWinBatch) {
    // Pipe prompt through stdin to avoid Windows cmd.exe quoting & length hazards
    return new Promise<GeminiCliResult>((resolve) => {
      const child = spawn(resolvedPath as string, [], {
        shell: true,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill();
        resolve({
          ok: false,
          error: 'Gemini CLI 执行超时（超过 45 秒），已自动取消。',
        });
      }, 45000);

      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => {
        stdout += chunk;
      });
      child.stderr.on('data', (chunk: string) => {
        stderr += chunk;
      });

      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ ok: false, error: err.message });
      });

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const out = stdout.trim();
        if (code === 0 && out) {
          resolve({ ok: true, output: out });
        } else {
          resolve({
            ok: false,
            output: out || undefined,
            error:
              stderr.trim() ||
              `Gemini CLI 退出码异常 (${code ?? 'unknown'})`,
          });
        }
      });

      child.stdin.write(cleanPrompt, 'utf8');
      child.stdin.end();
    });
  }

  return new Promise<GeminiCliResult>((resolve) => {
    execFile(
      resolvedPath as string,
      ['-p', cleanPrompt],
      {
        timeout: 45000,
        maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const out = String(stdout ?? '').trim();
        const errText = String(stderr ?? '').trim();
        if (error) {
          resolve({
            ok: false,
            output: out || undefined,
            error:
              (error as NodeJS.ErrnoException & { killed?: boolean }).killed
                ? 'Gemini CLI 执行超时（超过 45 秒），已自动取消。'
                : errText || error.message,
          });
          return;
        }
        resolve({ ok: true, output: out });
      }
    );
  });
}

// ============================================================================
// Local PC Study Folder Vault (Mount, Scan, Safe Read, Markdown Sync, Reveal)
// ============================================================================

const authorizedVaultRoots = new Set<string>();

const MAX_VAULT_SCAN_DEPTH = 5;
const MAX_VAULT_SCAN_FILES = 500;
const MAX_VAULT_TEXT_READ_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_VAULT_BINARY_READ_BYTES = 25 * 1024 * 1024; // 25 MB
const VAULT_SYNC_NOTES_DIR = '青禾同步笔记';

const VAULT_TEXT_EXTS = new Set<LocalVaultFileExt>(['md', 'markdown', 'txt']);
const VAULT_BINARY_EXTS = new Set<LocalVaultFileExt>([
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
]);
const VAULT_ALLOWED_EXTS = new Set<LocalVaultFileExt>([
  ...VAULT_TEXT_EXTS,
  ...VAULT_BINARY_EXTS,
]);
const VAULT_IGNORED_ENTRIES = new Set([
  '.git',
  'node_modules',
  '.DS_Store',
  '__MACOSX',
]);
const INVALID_FILENAME_CHARS_RE = /[<>:"|?*\x00-\x1f]/;

function normalizePathForCompare(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

async function resolveCanonicalPath(targetPath: string): Promise<string> {
  const resolved = path.resolve(targetPath);
  try {
    return await fs.realpath(resolved);
  } catch {
    return resolved;
  }
}

function isPathInsideRoot(candidatePath: string, rootPath: string): boolean {
  const normalizedCandidate = normalizePathForCompare(candidatePath);
  const normalizedRoot = normalizePathForCompare(rootPath);
  if (normalizedCandidate === normalizedRoot) return true;
  const rel = path.relative(normalizedRoot, normalizedCandidate);
  if (!rel) return true;
  if (
    rel === '..' ||
    rel.startsWith(`..${path.sep}`) ||
    rel.startsWith('../')
  ) {
    return false;
  }
  return !path.isAbsolute(rel);
}

function isInsideAuthorizedVault(candidatePath: string): boolean {
  for (const root of authorizedVaultRoots) {
    if (isPathInsideRoot(candidatePath, root)) {
      return true;
    }
  }
  return false;
}

async function registerAuthorizedVaultRoot(
  folderPath: string
): Promise<string | null> {
  const trimmed = String(folderPath ?? '').trim();
  if (!trimmed) return null;
  try {
    const resolved = path.resolve(trimmed);
    const canonical = await fs.realpath(resolved);
    const stat = await fs.stat(canonical);
    if (!stat.isDirectory()) return null;
    authorizedVaultRoots.add(canonical);
    return canonical;
  } catch {
    return null;
  }
}

async function hydrateAuthorizedVaultRootsFromDisk(): Promise<void> {
  try {
    const savedState = await loadStateFromDisk();
    if (
      savedState?.localVaultPath &&
      typeof savedState.localVaultPath === 'string'
    ) {
      await registerAuthorizedVaultRoot(savedState.localVaultPath);
    }
  } catch {
    // Ignore startup hydration errors
  }
}

function createVaultFileId(rootPath: string, relativePath: string): string {
  const digest = crypto
    .createHash('sha1')
    .update(`${normalizePathForCompare(rootPath)}::${relativePath}`)
    .digest('hex')
    .slice(0, 12);
  return `vault_${digest}`;
}

async function handleSelectLocalFolder(): Promise<{
  ok: boolean;
  path?: string;
  canceled?: boolean;
  message?: string;
}> {
  try {
    const dialogOptions: Electron.OpenDialogOptions = {
      title: '选择本地学习资料文件夹（如 28考研资料）',
      properties: ['openDirectory', 'createDirectory'],
    };
    const result =
      mainWindow && !mainWindow.isDestroyed()
        ? await dialog.showOpenDialog(mainWindow, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

    if (result.canceled || result.filePaths.length === 0) {
      return {
        ok: false,
        canceled: true,
        message: '已取消选择文件夹。',
      };
    }

    const selected = result.filePaths[0];
    const canonical = await registerAuthorizedVaultRoot(selected);
    if (!canonical) {
      return {
        ok: false,
        message: '所选路径无法访问或不是有效目录，请重新选择。',
      };
    }

    return {
      ok: true,
      path: canonical,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: `打开系统文件夹选择窗口失败：${message}`,
    };
  }
}

async function handleScanLocalFolder(
  folderPath: string
): Promise<LocalVaultScanResult> {
  const scannedAt = new Date().toISOString();
  const rawInput = String(folderPath ?? '').trim();
  if (!rawInput) {
    return {
      ok: false,
      rootPath: '',
      files: [],
      scannedAt,
      message: '未提供有效的本地学习资料文件夹路径。',
    };
  }

  const canonicalRoot = await registerAuthorizedVaultRoot(rawInput);
  if (!canonicalRoot) {
    return {
      ok: false,
      rootPath: rawInput,
      files: [],
      scannedAt,
      message: '目标文件夹不存在、已被移动或当前无访问权限。',
    };
  }

  const files: LocalVaultFile[] = [];
  const visitedDirs = new Set<string>();
  let truncated = false;

  const collectFile = (
    fullPath: string,
    name: string,
    stat: fsSync.Stats
  ): void => {
    const rawExt = path.extname(name).slice(1).toLowerCase();
    if (!VAULT_ALLOWED_EXTS.has(rawExt as LocalVaultFileExt)) {
      return;
    }
    const ext = rawExt as LocalVaultFileExt;
    const relativePath = path
      .relative(canonicalRoot, fullPath)
      .split(path.sep)
      .join('/');
    const segments = relativePath.split('/').filter(Boolean);
    const folderGroup = segments.length > 1 ? segments[0] : '根目录';

    files.push({
      id: createVaultFileId(canonicalRoot, relativePath),
      name,
      relativePath,
      absolutePath: fullPath,
      folderGroup,
      ext,
      sizeBytes: stat.size,
      modifiedAt: stat.mtime.toISOString(),
    });
  };

  const walkDirectory = async (
    currentDir: string,
    depth: number
  ): Promise<void> => {
    if (files.length >= MAX_VAULT_SCAN_FILES) {
      truncated = true;
      return;
    }

    let canonicalDir: string;
    try {
      canonicalDir = await fs.realpath(currentDir);
    } catch {
      return;
    }

    if (!isPathInsideRoot(canonicalDir, canonicalRoot)) {
      return;
    }

    const dirKey = normalizePathForCompare(canonicalDir);
    if (visitedDirs.has(dirKey)) {
      return;
    }
    visitedDirs.add(dirKey);

    let entries: fsSync.Dirent[];
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (files.length >= MAX_VAULT_SCAN_FILES) {
        truncated = true;
        break;
      }

      const name = entry.name;
      if (
        !name ||
        VAULT_IGNORED_ENTRIES.has(name) ||
        name.startsWith('~$')
      ) {
        continue;
      }

      const fullPath = path.join(currentDir, name);

      if (entry.isDirectory()) {
        if (name.startsWith('.')) {
          continue;
        }
        if (depth < MAX_VAULT_SCAN_DEPTH) {
          await walkDirectory(fullPath, depth + 1);
        }
        continue;
      }

      if (entry.isSymbolicLink()) {
        if (name.startsWith('.')) {
          continue;
        }
        try {
          const linkRealPath = await fs.realpath(fullPath);
          if (!isPathInsideRoot(linkRealPath, canonicalRoot)) {
            continue;
          }
          const linkStat = await fs.stat(linkRealPath);
          if (linkStat.isDirectory()) {
            if (depth < MAX_VAULT_SCAN_DEPTH) {
              await walkDirectory(fullPath, depth + 1);
            }
          } else if (linkStat.isFile()) {
            collectFile(fullPath, name, linkStat);
          }
        } catch {
          // Skip broken or inaccessible symlinks
        }
        continue;
      }

      if (entry.isFile()) {
        if (name.startsWith('.')) {
          continue;
        }
        const rawExt = path.extname(name).slice(1).toLowerCase();
        if (!VAULT_ALLOWED_EXTS.has(rawExt as LocalVaultFileExt)) {
          continue;
        }
        try {
          const stat = await fs.stat(fullPath);
          if (stat.isFile()) {
            collectFile(fullPath, name, stat);
          }
        } catch {
          // Skip unreadable files
        }
      }
    }
  };

  await walkDirectory(canonicalRoot, 0);

  files.sort((a, b) => {
    const groupCmp = a.folderGroup.localeCompare(b.folderGroup, 'zh-CN');
    if (groupCmp !== 0) return groupCmp;
    const timeCmp = Date.parse(b.modifiedAt) - Date.parse(a.modifiedAt);
    if (timeCmp !== 0) return timeCmp;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  return {
    ok: true,
    rootPath: canonicalRoot,
    files,
    scannedAt: new Date().toISOString(),
    ...(truncated
      ? {
          message: `已扫描前 ${MAX_VAULT_SCAN_FILES} 个学习资料文件（达到单次扫描上限）。`,
        }
      : {}),
  };
}

async function handleReadLocalFile(
  absolutePath: string
): Promise<LocalVaultReadResult> {
  const rawInput = String(absolutePath ?? '').trim();
  const fallbackName = rawInput ? path.basename(rawInput) : '';
  const fallbackExt = fallbackName
    ? path.extname(fallbackName).slice(1).toLowerCase()
    : '';

  if (!rawInput) {
    return {
      ok: false,
      fileName: '',
      ext: '',
      sizeBytes: 0,
      message: '未提供有效的文件路径。',
    };
  }

  if (authorizedVaultRoots.size === 0) {
    await hydrateAuthorizedVaultRootsFromDisk();
  }

  if (authorizedVaultRoots.size === 0) {
    return {
      ok: false,
      fileName: fallbackName,
      ext: fallbackExt,
      sizeBytes: 0,
      message: '尚未挂载本地学习资料文件夹，无法读取本地文件。',
    };
  }

  const resolvedPath = path.resolve(rawInput);
  if (!isInsideAuthorizedVault(resolvedPath)) {
    return {
      ok: false,
      fileName: fallbackName,
      ext: fallbackExt,
      sizeBytes: 0,
      message: '安全策略拦截：目标文件不在已挂载的本地学习资料文件夹范围内。',
    };
  }

  let canonicalFile: string;
  try {
    canonicalFile = await fs.realpath(resolvedPath);
  } catch {
    return {
      ok: false,
      fileName: fallbackName,
      ext: fallbackExt,
      sizeBytes: 0,
      message: '文件不存在或已被移除，请刷新扫描文件夹。',
    };
  }

  if (!isInsideAuthorizedVault(canonicalFile)) {
    return {
      ok: false,
      fileName: fallbackName,
      ext: fallbackExt,
      sizeBytes: 0,
      message: '安全策略拦截：符号链接指向已挂载学习资料文件夹之外。',
    };
  }

  const fileName = path.basename(canonicalFile);
  const ext = path.extname(fileName).slice(1).toLowerCase();

  let stat: fsSync.Stats;
  try {
    stat = await fs.stat(canonicalFile);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      fileName,
      ext,
      sizeBytes: 0,
      message: `无法读取文件元信息：${message}`,
    };
  }

  if (!stat.isFile()) {
    return {
      ok: false,
      fileName,
      ext,
      sizeBytes: 0,
      message: '目标路径是文件夹而非文件。',
    };
  }

  if (VAULT_TEXT_EXTS.has(ext as LocalVaultFileExt)) {
    if (stat.size > MAX_VAULT_TEXT_READ_BYTES) {
      return {
        ok: false,
        fileName,
        ext,
        sizeBytes: stat.size,
        message: '文本文件超过 2 MB 安全读取上限，请拆分后再导入。',
      };
    }
    try {
      const text = await fs.readFile(canonicalFile, 'utf8');
      return {
        ok: true,
        fileName,
        ext,
        text,
        sizeBytes: stat.size,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        fileName,
        ext,
        sizeBytes: stat.size,
        message: `读取文本文件失败：${message}`,
      };
    }
  }

  if (VAULT_BINARY_EXTS.has(ext as LocalVaultFileExt)) {
    if (stat.size > MAX_VAULT_BINARY_READ_BYTES) {
      return {
        ok: false,
        fileName,
        ext,
        sizeBytes: stat.size,
        message: 'PDF 或图片文件超过 25 MB 安全读取上限。',
      };
    }
    try {
      const buffer = await fs.readFile(canonicalFile);
      return {
        ok: true,
        fileName,
        ext,
        base64: buffer.toString('base64'),
        sizeBytes: stat.size,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        fileName,
        ext,
        sizeBytes: stat.size,
        message: `读取文件数据失败：${message}`,
      };
    }
  }

  return {
    ok: false,
    fileName,
    ext,
    sizeBytes: stat.size,
    message: `暂不支持读取此文件格式 (.${ext || 'unknown'})。`,
  };
}

async function handleWriteLocalMarkdown(
  folderPath: string,
  relativeFileName: string,
  content: string
): Promise<{ ok: boolean; savedPath?: string; message?: string }> {
  const rawFolder = String(folderPath ?? '').trim();
  const rawRelative = String(relativeFileName ?? '').trim();

  if (!rawFolder) {
    return { ok: false, message: '未指定要同步的本地学习资料文件夹。' };
  }
  if (!rawRelative) {
    return { ok: false, message: '未指定 Markdown 文件名。' };
  }

  if (authorizedVaultRoots.size === 0) {
    await hydrateAuthorizedVaultRootsFromDisk();
  }

  let canonicalFolder: string;
  try {
    canonicalFolder = await fs.realpath(path.resolve(rawFolder));
    const stat = await fs.stat(canonicalFolder);
    if (!stat.isDirectory()) {
      return { ok: false, message: '目标同步路径不是有效文件夹。' };
    }
  } catch {
    return { ok: false, message: '目标本地学习资料文件夹不存在或无法访问。' };
  }

  if (!isInsideAuthorizedVault(canonicalFolder)) {
    return {
      ok: false,
      message: '安全策略拦截：目标文件夹未经过用户授权挂载。',
    };
  }

  if (
    rawRelative.includes('\0') ||
    path.isAbsolute(rawRelative) ||
    /^[a-zA-Z]:/.test(rawRelative) ||
    rawRelative.startsWith('/') ||
    rawRelative.startsWith('\\')
  ) {
    return {
      ok: false,
      message: '安全策略拦截：文件名不得为绝对路径或包含非法字符。',
    };
  }

  const rawSegments = rawRelative.replace(/\\/g, '/').split('/');
  if (rawSegments.some((seg) => seg === '..' || seg === '.')) {
    return {
      ok: false,
      message: '安全策略拦截：禁止在相对文件名中使用路径穿越片段（..）。',
    };
  }

  const segments = rawSegments.filter(Boolean);
  if (segments[0] === VAULT_SYNC_NOTES_DIR) {
    segments.shift();
  }

  if (segments.length === 0) {
    return { ok: false, message: 'Markdown 文件名不能为空。' };
  }

  for (const seg of segments) {
    if (seg === '.' || seg === '..' || INVALID_FILENAME_CHARS_RE.test(seg)) {
      return {
        ok: false,
        message: `文件名包含不合法字符：${seg}`,
      };
    }
  }

  const lastIdx = segments.length - 1;
  const lastExt = path.extname(segments[lastIdx]).toLowerCase();
  if (!lastExt) {
    segments[lastIdx] = `${segments[lastIdx]}.md`;
  } else if (lastExt !== '.md' && lastExt !== '.markdown') {
    return {
      ok: false,
      message: '仅允许向同步目录写入 Markdown（.md / .markdown）笔记文件。',
    };
  }

  const syncRootDir = path.join(canonicalFolder, VAULT_SYNC_NOTES_DIR);
  const targetPath = path.resolve(syncRootDir, ...segments);

  if (
    !isPathInsideRoot(targetPath, syncRootDir) ||
    normalizePathForCompare(targetPath) === normalizePathForCompare(syncRootDir)
  ) {
    return {
      ok: false,
      message: '安全策略拦截：目标文件路径超出「青禾同步笔记」目录范围。',
    };
  }

  const targetDir = path.dirname(targetPath);
  const tempPath = `${targetPath}.tmp.${process.pid}.${Date.now()}`;

  try {
    await fs.mkdir(targetDir, { recursive: true });
    const canonicalTargetDir = await fs.realpath(targetDir);
    if (!isPathInsideRoot(canonicalTargetDir, canonicalFolder)) {
      return {
        ok: false,
        message: '安全策略拦截：同步笔记目录指向挂载目录之外。',
      };
    }

    await fs.writeFile(tempPath, String(content ?? ''), 'utf8');
    try {
      await fs.rename(tempPath, targetPath);
    } catch {
      // Fallback for Windows transient AV lock during atomic replace
      await fs.copyFile(tempPath, targetPath);
      await fs.unlink(tempPath).catch(() => undefined);
    }

    return {
      ok: true,
      savedPath: targetPath,
      message: `已同步笔记到 ${targetPath}`,
    };
  } catch (error) {
    await fs.unlink(tempPath).catch(() => undefined);
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: `写入本地 Markdown 笔记失败：${message}`,
    };
  }
}

async function handleOpenPathInExplorer(
  targetPath: string
): Promise<{ ok: boolean; message?: string }> {
  const rawInput = String(targetPath ?? '').trim();
  if (!rawInput) {
    return { ok: false, message: '未提供要打开的路径。' };
  }

  if (authorizedVaultRoots.size === 0) {
    await hydrateAuthorizedVaultRootsFromDisk();
  }

  let canonicalTarget: string;
  try {
    canonicalTarget = await fs.realpath(path.resolve(rawInput));
  } catch {
    return { ok: false, message: '目标文件或文件夹不存在。' };
  }

  const canonicalUserData = await resolveCanonicalPath(app.getPath('userData'));
  const isAllowed =
    isInsideAuthorizedVault(canonicalTarget) ||
    isPathInsideRoot(canonicalTarget, canonicalUserData);

  if (!isAllowed) {
    return {
      ok: false,
      message: '安全策略拦截：仅允许打开已挂载学习资料目录或应用数据目录。',
    };
  }

  try {
    const stat = await fs.stat(canonicalTarget);
    if (stat.isDirectory()) {
      const errMsg = await shell.openPath(canonicalTarget);
      if (errMsg) {
        return { ok: false, message: `打开文件夹失败：${errMsg}` };
      }
      return { ok: true, message: `已打开文件夹：${canonicalTarget}` };
    }
    shell.showItemInFolder(canonicalTarget);
    return { ok: true, message: `已在文件管理器中定位：${canonicalTarget}` };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, message: `唤起系统文件管理器失败：${message}` };
  }
}

// ============================================================================
// v2.3.0 CORS-Free Node Webhook Delivery & Native Desktop Notifications
// ============================================================================

function parseJsonObjectSafe(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function getNonZeroNumericCode(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value !== 0) {
    return value;
  }
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
    const num = Number(value.trim());
    if (Number.isFinite(num) && num !== 0) {
      return num;
    }
  }
  return null;
}

function extractWebhookErrorDetail(
  parsed: Record<string, unknown> | null,
  rawText: string
): string {
  if (parsed) {
    const candidates = [
      parsed.msg,
      parsed.errmsg,
      parsed.StatusMessage,
      parsed.message,
      parsed.error,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
  }
  const snippet = rawText.trim().replace(/\s+/g, ' ').slice(0, 180);
  return snippet || '未知响应错误';
}

function sanitizeWebhookHeaders(
  headers?: Record<string, string>
): Record<string, string> {
  const result: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'User-Agent': 'QingHe-StudyOS/2.3.0',
  };
  if (!headers || typeof headers !== 'object') {
    return result;
  }
  for (const [rawKey, rawVal] of Object.entries(headers)) {
    const key = String(rawKey ?? '').trim();
    if (!key || /[\r\n\0]/.test(key) || typeof rawVal !== 'string') {
      continue;
    }
    const val = rawVal.replace(/[\r\n\0]/g, '').trim();
    if (key.toLowerCase() === 'content-type') {
      delete result['Content-Type'];
    }
    result[key] = val;
  }
  return result;
}

async function handleSendWebhookRequest(
  url: string,
  body: unknown,
  headers?: Record<string, string>
): Promise<{ ok: boolean; status?: number; message: string }> {
  const cleanUrl = String(url ?? '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    return {
      ok: false,
      message: 'Webhook URL 必须以 https:// 或 http:// 开头。',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(cleanUrl);
    if (
      (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') ||
      !parsedUrl.hostname
    ) {
      return {
        ok: false,
        message: 'Webhook URL 格式不合法，请检查完整地址。',
      };
    }
  } catch {
    return {
      ok: false,
      message: 'Webhook URL 格式不合法，请检查完整地址。',
    };
  }

  let serializedBody: string;
  try {
    serializedBody =
      typeof body === 'string' ? body : JSON.stringify(body ?? {});
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: `Webhook 请求体序列化失败：${detail}`,
    };
  }

  const controller = new AbortController();
  const timeoutTimer = setTimeout(() => {
    controller.abort();
  }, WEBHOOK_TIMEOUT_MS);

  try {
    const response = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: sanitizeWebhookHeaders(headers),
      body: serializedBody,
      signal: controller.signal,
    });

    const rawText = await response.text().catch(() => '');
    const parsed = parseJsonObjectSafe(rawText);

    if (!response.ok) {
      const detail = extractWebhookErrorDetail(parsed, rawText);
      return {
        ok: false,
        status: response.status,
        message: `HTTP ${response.status} ${response.statusText || ''}：${detail}`.trim(),
      };
    }

    if (parsed) {
      // Feishu v2 (`code !== 0`), Feishu legacy (`StatusCode !== 0`), WeCom/DingTalk (`errcode !== 0`)
      const feishuCode = getNonZeroNumericCode(parsed.code);
      if (feishuCode !== null) {
        const detail = extractWebhookErrorDetail(parsed, rawText);
        return {
          ok: false,
          status: response.status,
          message: `飞书/Webhook 返回错误（code=${feishuCode}）：${detail}`,
        };
      }

      const feishuLegacyCode = getNonZeroNumericCode(parsed.StatusCode);
      if (feishuLegacyCode !== null) {
        const detail = extractWebhookErrorDetail(parsed, rawText);
        return {
          ok: false,
          status: response.status,
          message: `飞书 Webhook 返回错误（StatusCode=${feishuLegacyCode}）：${detail}`,
        };
      }

      const botErrCode = getNonZeroNumericCode(parsed.errcode);
      if (botErrCode !== null) {
        const detail = extractWebhookErrorDetail(parsed, rawText);
        return {
          ok: false,
          status: response.status,
          message: `企业微信/钉钉 Webhook 返回错误（errcode=${botErrCode}）：${detail}`,
        };
      }

      if (parsed.ok === false) {
        const detail = extractWebhookErrorDetail(parsed, rawText);
        return {
          ok: false,
          status: response.status,
          message: `Webhook 接收端拒绝请求：${detail}`,
        };
      }
    }

    return {
      ok: true,
      status: response.status,
      message: `推送成功（HTTP ${response.status}）`,
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        ok: false,
        message: 'Webhook 请求超时（超过 10 秒），请检查网络连接或 Webhook 地址。',
      };
    }
    const baseMessage = error instanceof Error ? error.message : String(error);
    const causeObj =
      error instanceof Error && 'cause' in error
        ? (error as Error & { cause?: unknown }).cause
        : undefined;
    const causeMessage =
      causeObj instanceof Error
        ? causeObj.message
        : typeof causeObj === 'string'
          ? causeObj
          : '';
    const detail =
      causeMessage && !baseMessage.includes(causeMessage)
        ? `${baseMessage} (${causeMessage})`
        : baseMessage;
    return {
      ok: false,
      message: `Webhook 发送失败：${detail}`,
    };
  } finally {
    clearTimeout(timeoutTimer);
  }
}

function handleShowDesktopNotification(
  payload: DesktopNotificationPayload
): { ok: boolean } {
  if (!Notification.isSupported()) {
    return { ok: false };
  }

  try {
    const title = String(payload?.title ?? '').trim() || '青禾学律 · 督学提醒';
    const body = String(payload?.body ?? '').trim();
    const tag =
      typeof payload?.tag === 'string' && payload.tag.trim()
        ? payload.tag.trim()
        : undefined;

    if (tag) {
      const existing = activeTaggedNotifications.get(tag);
      if (existing) {
        try {
          existing.close();
        } catch {
          // Ignore close error on already dismissed notification
        }
        activeNotifications.delete(existing);
        activeTaggedNotifications.delete(tag);
      }
    }

    const notification = new Notification({
      title,
      body,
      silent: false,
    });

    const cleanup = (): void => {
      activeNotifications.delete(notification);
      if (tag && activeTaggedNotifications.get(tag) === notification) {
        activeTaggedNotifications.delete(tag);
      }
    };

    const cleanupTimer = setTimeout(cleanup, 5 * 60 * 1000);
    cleanupTimer.unref();

    activeNotifications.add(notification);
    if (tag) {
      activeTaggedNotifications.set(tag, notification);
    }

    notification.on('click', () => {
      showAndFocusMainWindow();
      clearTimeout(cleanupTimer);
      cleanup();
    });
    notification.on('close', () => {
      clearTimeout(cleanupTimer);
      cleanup();
    });
    notification.on('failed', () => {
      clearTimeout(cleanupTimer);
      cleanup();
    });

    notification.show();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

// ============================================================================
// v2.4.0 CORS-Free Cloud Sync HTTP Channel (WebDAV & GitHub Private Gist)
// ============================================================================

function sanitizeCloudSyncHeaders(
  headers?: Record<string, string>
): Record<string, string> {
  const result: Record<string, string> = {};
  let hasUserAgent = false;

  if (headers && typeof headers === 'object') {
    for (const [rawKey, rawVal] of Object.entries(headers)) {
      const key = String(rawKey ?? '').trim();
      if (!key || /[\r\n\0]/.test(key) || typeof rawVal !== 'string') {
        continue;
      }
      const val = rawVal.replace(/[\r\n\0]/g, '').trim();
      if (key.toLowerCase() === 'user-agent') {
        hasUserAgent = true;
      }
      result[key] = val;
    }
  }

  if (!hasUserAgent) {
    result['User-Agent'] = 'QingHe-StudyOS/2.4.0';
  }
  return result;
}

function extractCloudSyncErrorDetail(rawText: string): string {
  const parsed = parseJsonObjectSafe(rawText);
  if (parsed) {
    const candidates = [
      parsed.message,
      parsed.error_description,
      parsed.error,
      parsed.msg,
      parsed.errmsg,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
  }
  return rawText
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

function isAbortLikeError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

async function readResponseTextWithCap(
  response: Awaited<ReturnType<typeof fetch>>,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      try {
        await response.body?.cancel();
      } catch {
        // Ignore stream cancel errors
      }
      return {
        ok: false,
        message: '云端响应体积超过 15 MB 安全上限，已中止读取。',
      };
    }
  }

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => undefined);
          return {
            ok: false,
            message: '云端响应体积超过 15 MB 安全上限，已中止读取。',
          };
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    if (chunks.length === 0) {
      return { ok: true, text: '' };
    }
    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return {
      ok: true,
      text: new TextDecoder('utf-8').decode(merged),
    };
  }

  const rawText = await response.text().catch(() => '');
  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return {
      ok: false,
      message: '云端响应体积超过 15 MB 安全上限，已中止读取。',
    };
  }
  return { ok: true, text: rawText };
}

async function handleCloudSyncRequest(
  req: CloudSyncHttpRequest
): Promise<CloudSyncHttpResponse> {
  if (!req || typeof req !== 'object') {
    return {
      ok: false,
      status: 0,
      bodyText: '',
      message: '云同步请求参数不合法。',
    };
  }

  const cleanUrl = String(req.url ?? '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    return {
      ok: false,
      status: 0,
      bodyText: '',
      message: '云同步请求地址必须以 https:// 或 http:// 开头。',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(cleanUrl);
    if (
      (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') ||
      !parsedUrl.hostname
    ) {
      return {
        ok: false,
        status: 0,
        bodyText: '',
        message: '云同步请求地址格式不合法，请检查完整 URL。',
      };
    }
  } catch {
    return {
      ok: false,
      status: 0,
      bodyText: '',
      message: '云同步请求地址格式不合法，请检查完整 URL。',
    };
  }

  const normalizedMethod = String(req.method ?? '')
    .trim()
    .toUpperCase() as CloudSyncHttpRequest['method'];
  if (!CLOUD_SYNC_ALLOWED_METHODS.has(normalizedMethod)) {
    return {
      ok: false,
      status: 0,
      bodyText: '',
      message: `不支持的云同步 HTTP 方法（${String(req.method ?? '')}），仅允许 GET / PUT / POST / PATCH / MKCOL。`,
    };
  }

  const canAttachBody =
    (normalizedMethod === 'PUT' ||
      normalizedMethod === 'POST' ||
      normalizedMethod === 'PATCH') &&
    typeof req.body === 'string';

  const controller = new AbortController();
  const timeoutTimer = setTimeout(() => {
    controller.abort();
  }, CLOUD_SYNC_TIMEOUT_MS);

  try {
    const response = await fetch(parsedUrl.toString(), {
      method: normalizedMethod,
      headers: sanitizeCloudSyncHeaders(req.headers),
      ...(canAttachBody ? { body: req.body } : {}),
      signal: controller.signal,
    });

    const capped = await readResponseTextWithCap(
      response,
      CLOUD_SYNC_MAX_RESPONSE_BYTES
    );
    if (!capped.ok) {
      return {
        ok: false,
        status: response.status,
        bodyText: '',
        message: capped.message,
      };
    }

    if (!response.ok) {
      const detail = extractCloudSyncErrorDetail(capped.text);
      const statusPart = `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`;
      return {
        ok: false,
        status: response.status,
        bodyText: capped.text,
        message: detail ? `${statusPart}：${detail}` : statusPart,
      };
    }

    return {
      ok: true,
      status: response.status,
      bodyText: capped.text,
      message: `请求成功（HTTP ${response.status}）`,
    };
  } catch (error) {
    if (isAbortLikeError(error)) {
      return {
        ok: false,
        status: 0,
        bodyText: '',
        message: '云同步请求超时（超过 20 秒），请检查网络连接或服务端地址。',
      };
    }
    const baseMessage = error instanceof Error ? error.message : String(error);
    const causeObj =
      error instanceof Error && 'cause' in error
        ? (error as Error & { cause?: unknown }).cause
        : undefined;
    const causeMessage =
      causeObj instanceof Error
        ? causeObj.message
        : typeof causeObj === 'string'
          ? causeObj
          : '';
    const detail =
      causeMessage && !baseMessage.includes(causeMessage)
        ? `${baseMessage} (${causeMessage})`
        : baseMessage;
    return {
      ok: false,
      status: 0,
      bodyText: '',
      message: `云同步网络请求失败：${detail}`,
    };
  } finally {
    clearTimeout(timeoutTimer);
  }
}

// ============================================================================
// IPC Registration
// ============================================================================

function registerIpcHandlers(): void {
  ipcMain.handle('desktop:get-platform', () => process.platform);

  ipcMain.handle('monitor:get-active-window', async () => {
    return monitorEngine.getActiveWindow();
  });

  ipcMain.handle('monitor:start', (_event, config: SupervisionConfig) => {
    if (typeof config?.multiMonitorLockMask === 'boolean') {
      lastKnownMultiMonitorLockMask = config.multiMonitorLockMask;
    }
    return monitorEngine.start(config);
  });

  ipcMain.handle('monitor:stop', () => {
    return monitorEngine.stop();
  });

  ipcMain.handle('hud:toggle', (_event, open?: boolean) => {
    return toggleFloatingHudInternal(open);
  });

  ipcMain.handle('hud:sync-state', (_event, payload: HudStatePayload) => {
    lastHudState = payload;
    sendToHud('hud:state', payload);
    refreshTrayMenu();
  });

  ipcMain.handle('exam-lock:enter', (_event, payload: ExamLockPayload) => {
    return enterExamLockInternal(payload);
  });

  ipcMain.handle('exam-lock:exit', () => {
    return exitExamLockInternal();
  });

  ipcMain.handle('state:load', async () => {
    return loadStateFromDisk();
  });

  ipcMain.handle('state:save', async (_event, state: StudyAppState) => {
    return saveStateToDisk(state);
  });

  ipcMain.handle(
    'ai:run-gemini-cli',
    async (_event, prompt: string, command?: string) => {
      return runGeminiCliBridge(prompt, command);
    }
  );

  ipcMain.handle(
    'monitor:enforce-action',
    async (_event, action: EnforceFocusAction) => {
      return enforceFocusActionOnSystem(action, mainWindow);
    }
  );

  ipcMain.handle('set-auto-launch', (_event, enabled: boolean) => {
    return handleSetAutoLaunch(enabled);
  });

  ipcMain.handle(
    'toggle-hosts-block',
    async (_event, enabled: boolean, domains?: string[]) => {
      return handleToggleHostsBlock(enabled, domains);
    }
  );

  ipcMain.handle('vault:select-folder', async () => {
    return handleSelectLocalFolder();
  });

  ipcMain.handle('vault:scan-folder', async (_event, folderPath: string) => {
    return handleScanLocalFolder(folderPath);
  });

  ipcMain.handle('vault:read-file', async (_event, absolutePath: string) => {
    return handleReadLocalFile(absolutePath);
  });

  ipcMain.handle(
    'vault:write-markdown',
    async (
      _event,
      folderPath: string,
      relativeFileName: string,
      content: string
    ) => {
      return handleWriteLocalMarkdown(folderPath, relativeFileName, content);
    }
  );

  ipcMain.handle('vault:open-explorer', async (_event, targetPath: string) => {
    return handleOpenPathInExplorer(targetPath);
  });

  ipcMain.handle(
    'webhook:send',
    async (
      _event,
      url: string,
      body: unknown,
      headers?: Record<string, string>
    ) => {
      return handleSendWebhookRequest(url, body, headers);
    }
  );

  ipcMain.handle(
    'notify:show',
    (_event, payload: DesktopNotificationPayload) => {
      return handleShowDesktopNotification(payload);
    }
  );

  ipcMain.handle('cloud:request', async (_event, req: CloudSyncHttpRequest) => {
    return handleCloudSyncRequest(req);
  });

  ipcMain.handle('system:get-idle-seconds', () => {
    try {
      const idle = powerMonitor.getSystemIdleTime();
      return typeof idle === 'number' && Number.isFinite(idle) && idle >= 0
        ? Math.floor(idle)
        : 0;
    } catch {
      return 0;
    }
  });

  ipcMain.handle('state:list-backups', async () => {
    return handleListStateBackups();
  });

  ipcMain.handle('state:restore-backup', async (_event, fileName: string) => {
    return handleRestoreStateBackup(fileName);
  });

  ipcMain.handle(
    'lan-snap:start',
    async (_event, targetKind: LanSnapTargetKind) => {
      const safeKind: LanSnapTargetKind =
        targetKind === 'scratchpad_grade' || targetKind === 'fsrs_flashcards'
          ? targetKind
          : 'paper_mistake';
      return lanSnapBridge.startSession(safeKind);
    }
  );

  ipcMain.handle('lan-snap:stop', async (_event, sessionId?: string) => {
    const safeSessionId =
      typeof sessionId === 'string' && sessionId.trim()
        ? sessionId.trim()
        : undefined;
    return lanSnapBridge.stopSession(safeSessionId);
  });

  ipcMain.handle(
    'lanSnap:syncDueCards',
    async (_event, snapshot: LanFsrsDueSnapshot) => {
      return lanSnapBridge.syncDueCards(snapshot);
    }
  );

  ipcMain.handle('browser-bridge:status', async () => {
    const status = browserBridge.getStatus();
    if (!status.running) {
      return browserBridge.start({
        tokenFilePath: getBrowserBridgeTokenFilePath(),
        appVersion: app.getVersion() || '3.1.0',
      });
    }
    return status;
  });

  ipcMain.handle('browser-bridge:regenerate-token', async () => {
    return browserBridge.regenerateToken();
  });

  ipcMain.handle(
    'browser-bridge:sync-focus',
    (_event, payload: BrowserBridgeFocusState) => {
      return browserBridge.syncFocusState(payload);
    }
  );
}

function registerPowerMonitorEvents(): void {
  if (powerMonitorRegistered) return;
  powerMonitorRegistered = true;

  const emitPowerEvent = (eventType: SystemPowerEventType): void => {
    sendToMain('system:power-event', eventType);
  };

  powerMonitor.on('suspend', () => emitPowerEvent('suspend'));
  powerMonitor.on('resume', () => emitPowerEvent('resume'));
  powerMonitor.on('lock-screen', () => emitPowerEvent('lock-screen'));
  powerMonitor.on('unlock-screen', () => emitPowerEvent('unlock-screen'));
}

// ============================================================================
// Global Shortcuts & App Lifecycle
// ============================================================================

function registerEmergencyShortcuts(): void {
  try {
    globalShortcut.register(EMERGENCY_SHORTCUT_PRIMARY, () => {
      triggerEmergencyEscape();
    });
  } catch {
    // Ignore registration conflict on host OS
  }

  if (process.platform === 'darwin') {
    try {
      globalShortcut.register(EMERGENCY_SHORTCUT_MAC, () => {
        triggerEmergencyEscape();
      });
    } catch {
      // Ignore registration conflict
    }
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showAndFocusMainWindow();
  });

  app.whenReady().then(async () => {
    // Crash recovery: automatically restore any leftover QingHe hosts block from an unclean exit
    await restoreHostsFile().catch(() => undefined);
    hostsBlockCurrentlyActive = false;

    // Re-authorize previously persisted local study vault root on startup
    await hydrateAuthorizedVaultRootsFromDisk();

    if (process.platform === 'darwin') {
      setupMacAppMenu();
      const dockIcon = loadAppIcon();
      if (dockIcon && app.dock) {
        try {
          app.dock.setIcon(dockIcon);
        } catch {
          // Ignore dock icon failure
        }
      }
    }

    registerIpcHandlers();
    registerPowerMonitorEvents();
    void browserBridge
      .start({
        tokenFilePath: getBrowserBridgeTokenFilePath(),
        appVersion: app.getVersion() || '3.1.0',
      })
      .catch(() => undefined);
    setupTray();
    registerEmergencyShortcuts();
    mainWindow = createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      } else {
        showAndFocusMainWindow();
      }
    });
  });

  app.on('before-quit', (event) => {
    if (isExamLocked && !isForceQuitting) {
      event.preventDefault();
      reclaimExamLockFocus();
      return;
    }
    isForceQuitting = true;
    stopExamLockWatchdog();
    destroyExamLockCurtains();
    monitorEngine.stop();
    lanSnapBridge.stopSync();
    browserBridge.stopSync();
    restoreHostsFileSync();
    void restoreHostsFile().catch(() => undefined);
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    stopExamLockWatchdog();
    destroyExamLockCurtains();
    monitorEngine.stop();
    lanSnapBridge.stopSync();
    browserBridge.stopSync();
    restoreHostsFileSync();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  const handleSignalExit = (): void => {
    isExamLocked = false;
    isForceQuitting = true;
    stopExamLockWatchdog();
    destroyExamLockCurtains();
    monitorEngine.stop();
    lanSnapBridge.stopSync();
    browserBridge.stopSync();
    restoreHostsFileSync();
    app.quit();
  };

  process.on('SIGINT', handleSignalExit);
  process.on('SIGTERM', handleSignalExit);
}
