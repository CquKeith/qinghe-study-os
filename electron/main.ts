// ============================================================================
// 青禾学律 · QingHe StudyOS — Electron Main Process Lifecycle & IPC Router
// ============================================================================
// Orchestrates application windows (Main, Floating HUD, Fullscreen Exam Lock),
// system tray, power monitor, global shortcuts, and IPC routing. Cohesive
// subsystems (assets, exam-lock curtains/watchdog, HUD controller, atomic state
// store, local vault, network handlers, system controls) live under
// `electron/ipc/` with zero circular dependencies.
// ============================================================================

import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  powerMonitor,
  shell,
  Tray,
} from 'electron';
import path from 'node:path';
import {
  StudyMonitorEngine,
  enforceFocusActionOnSystem,
  restoreHostsFile,
  restoreHostsFileSync,
} from './monitor';
import { LanSnapBridgeManager } from './lanSnapBridge';
import { BrowserBridgeManager } from './browserBridge';
import {
  buildTrayMenuTemplate,
  shouldInterceptCloseToTray,
} from './trayManager';
import {
  inspectGeminiCli,
  installGeminiCli,
  launchGeminiCliLogin,
  runGeminiCliBridge,
} from './geminiCliSetup';
import {
  createEmeraldTrayIcon,
  loadAppIcon,
  setupMacAppMenu,
} from './ipc/appAssets';
import {
  ExamLockFocusWatchdog,
  destroyExamLockCurtains,
  lockMainWindowForExam,
  unlockMainWindowFromExam,
} from './ipc/examLockCurtains';
import { HudWindowController } from './ipc/hudWindow';
import {
  handleOpenPathInExplorer,
  handleReadLocalFile,
  handleScanLocalFolder,
  handleSelectLocalFolder,
  handleWriteLocalMarkdown,
  hydrateAuthorizedVaultRootsFromDisk,
  isPathInsideRoot,
} from './ipc/localVault';
import {
  handleCloudSyncRequest,
  handleSendWebhookRequest,
  handleShowDesktopNotification,
} from './ipc/networkHandlers';
import {
  getLastKnownMultiMonitorLockMask,
  handleListStateBackups,
  handleRestoreStateBackup,
  loadStateFromDisk,
  queueStateIO,
  recoverFromNewestRollingBackup,
  saveStateToDisk,
  setLastKnownMultiMonitorLockMask,
} from './ipc/stateStore';
import {
  handleSetAutoLaunch,
  handleToggleHostsBlock,
  resetHostsBlockActiveState,
} from './ipc/systemHandlers';
import { ScreenSnipController } from './ipc/screenCapture';
import type {
  BrowserBridgeFocusState,
  BrowserNoteCapturePayload,
  CloudSyncHttpRequest,
  DesktopNotificationPayload,
  EnforceFocusAction,
  ExamLockPayload,
  GeminiCliRunOptions,
  HudStatePayload,
  LanCompanionSnapshot,
  LanCompanionSyncBatchEvent,
  LanFsrsDueSnapshot,
  LanFsrsReviewedEvent,
  LanSnapPhotoPayload,
  LanSnapTargetKind,
  MonitorEventPayload,
  ScreenSnipPayload,
  StudyAppState,
  SupervisionConfig,
  SystemPowerEventType,
  TrayActionType,
} from '../src/types/index';

export { loadStateFromDisk, recoverFromNewestRollingBackup, saveStateToDisk };

const DEV_SERVER_URL = process.env.ELECTRON_START_URL?.trim() || '';
const ROLLING_BACKUP_FILENAME_RE = /^qinghe-backup-\d{4}-\d{2}-\d{2}\.json$/;
const MAX_ROLLING_BACKUPS = 7;
const EMERGENCY_SHORTCUT_PRIMARY = 'Control+Shift+Alt+E';
const EMERGENCY_SHORTCUT_MAC = 'Command+Shift+Alt+E';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isExamLocked = false;
let isForceQuitting = false;
let minimizeToTrayEnabled = true;
let isMinimizedToTray = false;
let powerMonitorRegistered = false;
let activeExamLockPayload: ExamLockPayload | null = null;

function getBrowserBridgeTokenFilePath(): string {
  return path.join(app.getPath('userData'), 'browser-bridge-token.json');
}

function getPreloadPath(): string {
  return path.join(__dirname, 'preload.cjs');
}

function getDistIndexPath(): string {
  return path.join(__dirname, '../dist/index.html');
}

function sendToMain(channel: string, ...args: unknown[]): void {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send(channel, ...args);
  }
}

const examLockWatchdog = new ExamLockFocusWatchdog({
  getMainWindow: () => mainWindow,
  isExamLocked: () => isExamLocked,
  isForceQuitting: () => isForceQuitting,
});

const hudController = new HudWindowController({
  devServerUrl: DEV_SERVER_URL,
  getPreloadPath,
  getDistIndexPath,
  isExamLocked: () => isExamLocked,
  onTrayRefreshNeeded: () => refreshTrayMenu(),
});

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
      enterExamLockInternal({
        reason:
          event.message ||
          `检测到分心窗口「${event.window.appName}」超过 ${event.graceSeconds} 秒，请完成随堂考解锁。`,
        appName: event.window.appName,
        windowTitle: event.window.windowTitle,
        questionCount: 2,
        passThreshold: cfg.passThreshold || 80,
        triggeredAt: new Date().toISOString(),
      });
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
  onCompanionMutation: (payload: LanCompanionSyncBatchEvent) => {
    sendToMain('lanSnap:onCompanionMutation', payload);
  },
});

const browserBridge = new BrowserBridgeManager({
  onNoteCaptured: (payload: BrowserNoteCapturePayload) => {
    sendToMain('browser-bridge:note-captured', payload);
  },
});

const screenSnipController = new ScreenSnipController({
  isExamLocked: () => isExamLocked,
  showAndFocusMainWindow: () => showAndFocusMainWindow(),
  onCaptured: (payload: ScreenSnipPayload) => {
    sendToMain('capture:snip-completed', payload);
  },
});

// ============================================================================
// Window Management: Main Window & Fullscreen Exam Lock
// ============================================================================

function createMainWindow(): BrowserWindow {
  const appIcon = loadAppIcon(__dirname);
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
    if (!win.isDestroyed()) win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  win.on('close', (event) => {
    const decision = shouldInterceptCloseToTray({
      minimizeToTray: minimizeToTrayEnabled,
      isExamLocked,
      isForceQuitting,
      hasTray: Boolean(tray && !tray.isDestroyed()),
    });
    if (decision === 'exam_lock') {
      event.preventDefault();
      examLockWatchdog.reclaimFocus();
      return;
    }
    if (decision === 'hide_to_tray') {
      event.preventDefault();
      isMinimizedToTray = true;
      win.hide();
      refreshTrayMenu();
    }
  });

  win.on('closed', () => {
    examLockWatchdog.stop();
    destroyExamLockCurtains();
    lanSnapBridge.stopSync();
    mainWindow = null;
    hudController.closeIfOpen();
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
  isMinimizedToTray = false;
  mainWindow.show();
  mainWindow.focus();
  mainWindow.moveTop();
  refreshTrayMenu();
}

function enterExamLockInternal(payload: ExamLockPayload): { ok: boolean } {
  const alreadyLocked = isExamLocked;
  isExamLocked = true;
  activeExamLockPayload = payload;
  screenSnipController.closeOverlayIfOpen({
    ok: false,
    message: '随堂考锁屏期间已禁用截屏收题',
  });
  monitorEngine.setExamLockActive(true);
  hudController.hideForExamLock(alreadyLocked);

  showAndFocusMainWindow();

  if (mainWindow && !mainWindow.isDestroyed()) {
    const cfg = monitorEngine.getConfig();
    const maskEnabled =
      cfg?.multiMonitorLockMask !== undefined
        ? cfg.multiMonitorLockMask !== false
        : getLastKnownMultiMonitorLockMask() !== false;
    lockMainWindowForExam(
      mainWindow,
      maskEnabled,
      () => isExamLocked,
      () => isForceQuitting
    );
    examLockWatchdog.start();
  }

  refreshTrayMenu();
  return { ok: true };
}

function exitExamLockInternal(): { ok: boolean } {
  isExamLocked = false;
  activeExamLockPayload = null;
  examLockWatchdog.stop();
  destroyExamLockCurtains();
  monitorEngine.setExamLockActive(false);

  if (mainWindow && !mainWindow.isDestroyed()) {
    unlockMainWindowFromExam(mainWindow);
  }

  hudController.restoreAfterExamLock();
  refreshTrayMenu();
  return { ok: true };
}

function triggerEmergencyEscape(): void {
  exitExamLockInternal();
  sendToMain('exam-lock:emergency-escape');
}

// ============================================================================
// System Tray
// ============================================================================

function getTrayStatusLabel(): string {
  if (isExamLocked) {
    return `状态：随堂考锁屏中${activeExamLockPayload?.appName ? ` (${activeExamLockPayload.appName})` : ''}`;
  }
  const hudState = hudController.getLastState();
  if (hudState?.isActive) {
    if (hudState.isDistracted) {
      return `状态：分心警告 (${hudState.distractionSeconds}s/${hudState.graceSeconds}s)`;
    }
    const mins = Math.floor(hudState.elapsedSeconds / 60);
    return `状态：专注中 · ${hudState.taskTitle.slice(0, 14)} (${mins}m)`;
  }
  return '状态：待命 · 青禾学律 28考研督学';
}

function refreshTrayMenu(): void {
  if (!tray || tray.isDestroyed()) return;

  const hudOpen = hudController.isOpen();
  const hudState = hudController.getLastState();
  const statusText = getTrayStatusLabel();
  tray.setToolTip(`青禾学律 · QingHe StudyOS\n${statusText}`);

  const menu = Menu.buildFromTemplate(
    buildTrayMenuTemplate({
      statusText,
      hudOpen,
      isExamLocked,
      isFocusActive: Boolean(hudState?.isActive),
      isFocusPaused: Boolean(hudState?.isPaused),
      minimizeToTray: minimizeToTrayEnabled,
      platform: process.platform,
      onOpenMain: () => showAndFocusMainWindow(),
      onToggleFocus: () => {
        const action: TrayActionType = 'toggle_focus';
        sendToMain('tray:action', action);
      },
      onToggleHud: () => {
        hudController.toggle(!hudOpen);
      },
      onTriggerExamLock: () => {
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
      onEmergencyEscape: () => triggerEmergencyEscape(),
      onToggleMinimizeToTray: (next: boolean) => {
        minimizeToTrayEnabled = Boolean(next);
        refreshTrayMenu();
      },
      onQuit: () => {
        isForceQuitting = true;
        app.quit();
      },
    })
  );

  tray.setContextMenu(menu);
}

function setupTray(): void {
  try {
    tray = new Tray(createEmeraldTrayIcon());
    if (process.platform !== 'darwin') {
      tray.on('click', () => showAndFocusMainWindow());
    }
    refreshTrayMenu();
  } catch {
    tray = null;
  }
}

// ============================================================================
// IPC Registration
// ============================================================================

function registerIpcHandlers(): void {
  ipcMain.handle('desktop:get-platform', () => process.platform);
  ipcMain.handle('monitor:get-active-window', async () => monitorEngine.getActiveWindow());
  ipcMain.handle('monitor:start', (_event, config: SupervisionConfig) => {
    if (typeof config?.multiMonitorLockMask === 'boolean') {
      setLastKnownMultiMonitorLockMask(config.multiMonitorLockMask);
    }
    return monitorEngine.start(config);
  });
  ipcMain.handle('monitor:stop', () => monitorEngine.stop());
  ipcMain.handle('monitor:enforce-action', async (_event, action: EnforceFocusAction) =>
    enforceFocusActionOnSystem(action, mainWindow)
  );

  ipcMain.handle('hud:toggle', (_event, open?: boolean) => hudController.toggle(open));
  ipcMain.handle('hud:sync-state', (_event, payload: HudStatePayload) => {
    hudController.syncState(payload);
    refreshTrayMenu();
  });

  ipcMain.handle('exam-lock:enter', (_event, payload: ExamLockPayload) =>
    enterExamLockInternal(payload)
  );
  ipcMain.handle('exam-lock:exit', () => exitExamLockInternal());

  ipcMain.handle('state:load', async () => loadStateFromDisk());
  ipcMain.handle('state:save', async (_event, state: StudyAppState) => saveStateToDisk(state));
  ipcMain.handle('state:list-backups', async () =>
    handleListStateBackups({
      filenamePattern: ROLLING_BACKUP_FILENAME_RE,
      maxBackups: MAX_ROLLING_BACKUPS,
    })
  );
  ipcMain.handle('state:restore-backup', async (_event, fileName: string) =>
    queueStateIO(() =>
      handleRestoreStateBackup(fileName, {
        filenamePattern: ROLLING_BACKUP_FILENAME_RE,
        verifyContainment: (canonicalTarget, canonicalBackupsDir) =>
          isPathInsideRoot(canonicalTarget, canonicalBackupsDir),
      })
    )
  );

  ipcMain.handle(
    'ai:run-gemini-cli',
    async (_event, prompt: string, commandOrOptions?: string | GeminiCliRunOptions) =>
      runGeminiCliBridge(prompt, commandOrOptions)
  );
  ipcMain.handle('ai:inspect-gemini-cli', async (_event, command?: string) =>
    inspectGeminiCli(command)
  );
  ipcMain.handle('ai:install-gemini-cli', async () => installGeminiCli());
  ipcMain.handle('ai:launch-gemini-cli-login', async (_event, command?: string) =>
    launchGeminiCliLogin(command)
  );

  ipcMain.handle('set-auto-launch', (_event, enabled: boolean) =>
    handleSetAutoLaunch(enabled)
  );
  ipcMain.handle(
    'toggle-hosts-block',
    async (_event, enabled: boolean, domains?: string[]) =>
      handleToggleHostsBlock(enabled, domains, monitorEngine.getConfig()?.blacklistDomains)
  );

  ipcMain.handle('vault:select-folder', async () =>
    handleSelectLocalFolder(() => mainWindow)
  );
  ipcMain.handle('vault:scan-folder', async (_event, folderPath: string) =>
    handleScanLocalFolder(folderPath)
  );
  ipcMain.handle('vault:read-file', async (_event, absolutePath: string) =>
    handleReadLocalFile(absolutePath, loadStateFromDisk)
  );
  ipcMain.handle(
    'vault:write-markdown',
    async (_event, folderPath: string, relativeFileName: string, content: string) =>
      handleWriteLocalMarkdown(folderPath, relativeFileName, content, loadStateFromDisk)
  );
  ipcMain.handle('vault:open-explorer', async (_event, targetPath: string) =>
    handleOpenPathInExplorer(targetPath, loadStateFromDisk)
  );

  ipcMain.handle(
    'webhook:send',
    async (_event, url: string, body: unknown, headers?: Record<string, string>) =>
      handleSendWebhookRequest(url, body, headers)
  );
  ipcMain.handle('notify:show', (_event, payload: DesktopNotificationPayload) =>
    handleShowDesktopNotification(payload, showAndFocusMainWindow)
  );
  ipcMain.handle('cloud:request', async (_event, req: CloudSyncHttpRequest) =>
    handleCloudSyncRequest(req)
  );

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

  ipcMain.handle('lan-snap:start', async (_event, targetKind: LanSnapTargetKind) => {
    const safeKind: LanSnapTargetKind =
      targetKind === 'scratchpad_grade' ||
      targetKind === 'fsrs_flashcards' ||
      targetKind === 'companion_hub'
        ? targetKind
        : 'paper_mistake';
    return lanSnapBridge.startSession(safeKind);
  });
  ipcMain.handle('lan-snap:stop', async (_event, sessionId?: string) => {
    const safeSessionId =
      typeof sessionId === 'string' && sessionId.trim() ? sessionId.trim() : undefined;
    return lanSnapBridge.stopSession(safeSessionId);
  });
  ipcMain.handle('lanSnap:syncDueCards', async (_event, snapshot: LanFsrsDueSnapshot) =>
    lanSnapBridge.syncDueCards(snapshot)
  );
  ipcMain.handle(
    'lanSnap:syncCompanionSnapshot',
    async (_event, snapshot: LanCompanionSnapshot) =>
      lanSnapBridge.syncCompanionSnapshot(snapshot)
  );

  ipcMain.handle('tray:set-minimize-to-tray', (_event, enabled: boolean) => {
    minimizeToTrayEnabled = Boolean(enabled);
    refreshTrayMenu();
    return { ok: true, enabled: minimizeToTrayEnabled };
  });
  ipcMain.handle('tray:get-status', () => ({
    supported: Boolean(tray && !tray.isDestroyed()),
    minimizeToTray: minimizeToTrayEnabled,
    isMinimizedToTray,
  }));

  ipcMain.handle(
    'capture:trigger-snip',
    async (_event, suggestedTarget?: 'paper_mistake' | 'scratchpad_grade') =>
      screenSnipController.triggerSnip(suggestedTarget)
  );
  ipcMain.handle('capture:get-status', () => screenSnipController.getStatus());
  ipcMain.handle('capture:set-shortcut', (_event, shortcut: string) =>
    screenSnipController.registerShortcut(shortcut)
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
  ipcMain.handle('browser-bridge:regenerate-token', async () =>
    browserBridge.regenerateToken()
  );
  ipcMain.handle('browser-bridge:sync-focus', (_event, payload: BrowserBridgeFocusState) =>
    browserBridge.syncFocusState(payload)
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
    globalShortcut.register(EMERGENCY_SHORTCUT_PRIMARY, () => triggerEmergencyEscape());
  } catch {
    // Ignore registration conflict on host OS
  }

  if (process.platform === 'darwin') {
    try {
      globalShortcut.register(EMERGENCY_SHORTCUT_MAC, () => triggerEmergencyEscape());
    } catch {
      // Ignore registration conflict
    }
  }
}

function teardownBackgroundServices(): void {
  examLockWatchdog.stop();
  destroyExamLockCurtains();
  screenSnipController.dispose();
  monitorEngine.stop();
  lanSnapBridge.stopSync();
  browserBridge.stopSync();
  restoreHostsFileSync();
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => showAndFocusMainWindow());

  app.whenReady().then(async () => {
    // Crash recovery: automatically restore any leftover QingHe hosts block from an unclean exit
    await restoreHostsFile().catch(() => undefined);
    resetHostsBlockActiveState();

    // Re-authorize previously persisted local study vault root on startup
    await hydrateAuthorizedVaultRootsFromDisk(loadStateFromDisk);

    if (process.platform === 'darwin') {
      setupMacAppMenu();
      const dockIcon = loadAppIcon(__dirname);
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
    const persistedForShortcut = await loadStateFromDisk().catch(() => null);
    screenSnipController.registerShortcut(
      persistedForShortcut?.supervision?.snipCaptureShortcut
    );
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
      examLockWatchdog.reclaimFocus();
      return;
    }
    isForceQuitting = true;
    teardownBackgroundServices();
    void restoreHostsFile().catch(() => undefined);
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    teardownBackgroundServices();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  const handleSignalExit = (): void => {
    isExamLocked = false;
    isForceQuitting = true;
    teardownBackgroundServices();
    app.quit();
  };

  process.on('SIGINT', handleSignalExit);
  process.on('SIGTERM', handleSignalExit);
}
