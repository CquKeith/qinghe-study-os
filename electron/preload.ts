import { contextBridge, ipcRenderer } from 'electron';
import type { IpcRendererEvent } from 'electron';
import type {
  BrowserBridgeFocusState,
  BrowserNoteCapturePayload,
  CloudSyncHttpRequest,
  DesktopBridgeAPI,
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

function subscribe<T>(
  channel: string,
  cb: (payload: T) => void
): () => void {
  const listener = (_event: IpcRendererEvent, payload: T) => {
    cb(payload);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const desktopBridgeApi: DesktopBridgeAPI = {
  isElectron: () => true,

  getPlatform: () => ipcRenderer.invoke('desktop:get-platform'),

  getActiveWindow: () => ipcRenderer.invoke('monitor:get-active-window'),

  startMonitoring: (config: SupervisionConfig) =>
    ipcRenderer.invoke('monitor:start', config),

  stopMonitoring: () => ipcRenderer.invoke('monitor:stop'),

  onMonitorEvent: (cb: (event: MonitorEventPayload) => void) =>
    subscribe<MonitorEventPayload>('monitor:event', cb),

  toggleFloatingHud: (open?: boolean) =>
    ipcRenderer.invoke('hud:toggle', open),

  syncHudState: (payload: HudStatePayload) =>
    ipcRenderer.invoke('hud:sync-state', payload),

  onHudState: (cb: (payload: HudStatePayload) => void) =>
    subscribe<HudStatePayload>('hud:state', cb),

  enterExamLock: (payload: ExamLockPayload) =>
    ipcRenderer.invoke('exam-lock:enter', payload),

  exitExamLock: () => ipcRenderer.invoke('exam-lock:exit'),

  onTriggerExamLock: (cb: (payload: ExamLockPayload) => void) =>
    subscribe<ExamLockPayload>('exam-lock:trigger', cb),

  onEmergencyEscape: (cb: () => void) => {
    const listener = () => {
      cb();
    };
    ipcRenderer.on('exam-lock:emergency-escape', listener);
    return () => {
      ipcRenderer.removeListener('exam-lock:emergency-escape', listener);
    };
  },

  loadState: () => ipcRenderer.invoke('state:load'),

  saveState: (state: StudyAppState) => ipcRenderer.invoke('state:save', state),

  runGeminiCli: (
    prompt: string,
    commandOrOptions?: string | GeminiCliRunOptions
  ) => ipcRenderer.invoke('ai:run-gemini-cli', prompt, commandOrOptions),

  inspectGeminiCli: (command?: string) =>
    ipcRenderer.invoke('ai:inspect-gemini-cli', command),

  installGeminiCli: () => ipcRenderer.invoke('ai:install-gemini-cli'),

  launchGeminiCliLogin: (command?: string) =>
    ipcRenderer.invoke('ai:launch-gemini-cli-login', command),

  enforceFocusAction: (action: EnforceFocusAction) =>
    ipcRenderer.invoke('monitor:enforce-action', action),

  setAutoLaunch: (enabled: boolean) =>
    ipcRenderer.invoke('set-auto-launch', enabled),

  toggleHostsBlock: (enabled: boolean, domains?: string[]) =>
    ipcRenderer.invoke('toggle-hosts-block', enabled, domains),

  selectLocalFolder: () => ipcRenderer.invoke('vault:select-folder'),

  scanLocalFolder: (folderPath: string) =>
    ipcRenderer.invoke('vault:scan-folder', folderPath),

  readLocalFile: (absolutePath: string) =>
    ipcRenderer.invoke('vault:read-file', absolutePath),

  writeLocalMarkdown: (
    folderPath: string,
    relativeFileName: string,
    content: string
  ) =>
    ipcRenderer.invoke(
      'vault:write-markdown',
      folderPath,
      relativeFileName,
      content
    ),

  openPathInExplorer: (targetPath: string) =>
    ipcRenderer.invoke('vault:open-explorer', targetPath),

  sendWebhookRequest: (
    url: string,
    body: unknown,
    headers?: Record<string, string>
  ) => ipcRenderer.invoke('webhook:send', url, body, headers),

  showDesktopNotification: (payload: DesktopNotificationPayload) =>
    ipcRenderer.invoke('notify:show', payload),

  cloudSyncRequest: (req: CloudSyncHttpRequest) =>
    ipcRenderer.invoke('cloud:request', req),

  getSystemIdleSeconds: () => ipcRenderer.invoke('system:get-idle-seconds'),

  onSystemPowerEvent: (cb: (event: SystemPowerEventType) => void) =>
    subscribe<SystemPowerEventType>('system:power-event', cb),

  listStateBackups: () => ipcRenderer.invoke('state:list-backups'),

  restoreStateBackup: (fileName: string) =>
    ipcRenderer.invoke('state:restore-backup', fileName),

  startLanSnapSession: (targetKind: LanSnapTargetKind) =>
    ipcRenderer.invoke('lan-snap:start', targetKind),

  stopLanSnapSession: (sessionId?: string) =>
    ipcRenderer.invoke('lan-snap:stop', sessionId),

  onLanSnapPhotoReceived: (cb: (payload: LanSnapPhotoPayload) => void) =>
    subscribe<LanSnapPhotoPayload>('lan-snap:photo-received', cb),

  syncLanFsrsDueCards: (snapshot: LanFsrsDueSnapshot) =>
    ipcRenderer.invoke('lanSnap:syncDueCards', snapshot),

  onLanFsrsReviewed: (cb: (payload: LanFsrsReviewedEvent) => void) =>
    subscribe<LanFsrsReviewedEvent>('lanSnap:onFsrsReviewed', cb),

  syncLanCompanionSnapshot: (snapshot: LanCompanionSnapshot) =>
    ipcRenderer.invoke('lanSnap:syncCompanionSnapshot', snapshot),

  onLanCompanionMutation: (cb: (payload: LanCompanionSyncBatchEvent) => void) =>
    subscribe<LanCompanionSyncBatchEvent>('lanSnap:onCompanionMutation', cb),

  setMinimizeToTray: (enabled: boolean) =>
    ipcRenderer.invoke('tray:set-minimize-to-tray', enabled),

  getTrayStatus: () => ipcRenderer.invoke('tray:get-status'),

  onTrayAction: (cb: (action: TrayActionType) => void) =>
    subscribe<TrayActionType>('tray:action', cb),

  triggerScreenSnip: (
    suggestedTarget?: 'paper_mistake' | 'scratchpad_grade'
  ) => ipcRenderer.invoke('capture:trigger-snip', suggestedTarget),

  getScreenSnipStatus: () => ipcRenderer.invoke('capture:get-status'),

  setScreenSnipShortcut: (shortcut: string) =>
    ipcRenderer.invoke('capture:set-shortcut', shortcut),

  onScreenSnipCaptured: (cb: (payload: ScreenSnipPayload) => void) =>
    subscribe<ScreenSnipPayload>('capture:snip-completed', cb),

  getBrowserBridgeStatus: () => ipcRenderer.invoke('browser-bridge:status'),

  regenerateBrowserBridgeToken: () =>
    ipcRenderer.invoke('browser-bridge:regenerate-token'),

  syncBrowserBridgeFocusState: (payload: BrowserBridgeFocusState) =>
    ipcRenderer.invoke('browser-bridge:sync-focus', payload),

  onBrowserNoteCaptured: (cb: (payload: BrowserNoteCapturePayload) => void) =>
    subscribe<BrowserNoteCapturePayload>('browser-bridge:note-captured', cb),
};

contextBridge.exposeInMainWorld('qingheDesktop', desktopBridgeApi);
