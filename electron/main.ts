import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  shell,
  Tray,
} from 'electron';
import { execFile, spawn } from 'node:child_process';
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
import type {
  EnforceFocusAction,
  ExamLockPayload,
  GeminiCliResult,
  HudStatePayload,
  MonitorEventPayload,
  StudyAppState,
  SupervisionConfig,
} from '../src/types/index';

const DEV_SERVER_URL = process.env.ELECTRON_START_URL?.trim() || '';
const STATE_FILENAME = 'qinghe-study-state.json';
const EMERGENCY_SHORTCUT_PRIMARY = 'Control+Shift+Alt+E';
const EMERGENCY_SHORTCUT_MAC = 'Command+Shift+Alt+E';
const EXAM_LOCK_WATCHDOG_MS = 800;

let mainWindow: BrowserWindow | null = null;
let hudWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

let isExamLocked = false;
let isForceQuitting = false;
let hudWasOpenBeforeLock = false;
let hostsBlockCurrentlyActive = false;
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

function getPreloadPath(): string {
  return path.join(__dirname, 'preload.cjs');
}

function getDistIndexPath(): string {
  return path.join(__dirname, '../dist/index.html');
}

function getStateFilePath(): string {
  return path.join(app.getPath('userData'), STATE_FILENAME);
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
// Atomic JSON State Persistence
// ============================================================================

async function loadStateFromDisk(): Promise<StudyAppState | null> {
  const filePath = getStateFilePath();
  try {
    const content = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(content) as StudyAppState;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    return parsed;
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err.code === 'ENOENT') {
      return null;
    }
    // Backup corrupted state file rather than crashing startup
    try {
      const backupPath = `${filePath}.corrupt.${Date.now()}.bak`;
      await fs.rename(filePath, backupPath);
    } catch {
      // ignore backup failure
    }
    return null;
  }
}

async function saveStateToDisk(
  state: StudyAppState
): Promise<{ ok: boolean; error?: string }> {
  const filePath = getStateFilePath();
  const dir = path.dirname(filePath);
  const tempPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;

  try {
    await fs.mkdir(dir, { recursive: true });
    const serialized = JSON.stringify(state, null, 2);
    await fs.writeFile(tempPath, serialized, 'utf8');
    try {
      await fs.rename(tempPath, filePath);
    } catch {
      // Fallback for Windows transient AV lock during atomic replace
      await fs.copyFile(tempPath, filePath);
      await fs.unlink(tempPath).catch(() => undefined);
    }
    return { ok: true };
  } catch (error) {
    await fs.unlink(tempPath).catch(() => undefined);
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
// IPC Registration
// ============================================================================

function registerIpcHandlers(): void {
  ipcMain.handle('desktop:get-platform', () => process.platform);

  ipcMain.handle('monitor:get-active-window', async () => {
    return monitorEngine.getActiveWindow();
  });

  ipcMain.handle('monitor:start', (_event, config: SupervisionConfig) => {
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
    monitorEngine.stop();
    restoreHostsFileSync();
    void restoreHostsFile().catch(() => undefined);
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    stopExamLockWatchdog();
    monitorEngine.stop();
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
    monitorEngine.stop();
    restoreHostsFileSync();
    app.quit();
  };

  process.on('SIGINT', handleSignalExit);
  process.on('SIGTERM', handleSignalExit);
}
