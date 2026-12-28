import type {
  ActiveWindowInfo,
  BrowserBridgeFocusState,
  BrowserBridgeStatus,
  BrowserNoteCapturePayload,
  CloudSyncHttpRequest,
  CloudSyncHttpResponse,
  DesktopBridgeAPI,
  DesktopNotificationPayload,
  EnforceFocusAction,
  ExamLockPayload,
  GeminiCliInspectResult,
  GeminiCliInstallResult,
  GeminiCliLoginResult,
  GeminiCliResult,
  GeminiCliRunOptions,
  HudStatePayload,
  LanCompanionSnapshot,
  LanCompanionSyncBatchEvent,
  LanFsrsDueSnapshot,
  LanFsrsReviewedEvent,
  LanSnapPhotoPayload,
  LanSnapSessionInfo,
  LanSnapTargetKind,
  LocalVaultReadResult,
  LocalVaultScanResult,
  MonitorEventPayload,
  ScreenSnipPayload,
  ScreenSnipStatus,
  StateBackupSnapshotInfo,
  StudyAppState,
  SupervisionConfig,
  SystemPowerEventType,
  TrayActionType,
  TrayStatusInfo,
} from '../types/index';

const STORAGE_KEY = 'qinghe_study_os_state_v2_kaoyan28';
const V4_STATE_STORAGE_KEY = 'qinghe_study_os_state_v4_kaoyan28';
const ROLLING_BACKUPS_STORAGE_KEY = 'qinghe_rolling_backups_v1';
const ROLLING_BACKUP_FILENAME_RE = /^qinghe-backup-\d{4}-\d{2}-\d{2}\.json$/;
const MAX_ROLLING_BACKUPS = 7;
const HUD_STORAGE_KEY = 'qinghe_study_os_hud_v2_kaoyan28';
const HUD_CHANNEL_NAME = 'qinghe-study-os-hud';

interface WebRollingBackupRecord {
  fileName: string;
  dateKey: string;
  savedAt: string;
  state: StudyAppState;
}

function getLocalDateKey(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function estimateUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).byteLength;
  }
  return text.length * 2;
}

function isValidWebStateObject(candidate: unknown): candidate is StudyAppState {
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

function readWebRollingBackupsMap(): Record<string, WebRollingBackupRecord> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(ROLLING_BACKUPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, WebRollingBackupRecord> = {};
    for (const [key, entry] of Object.entries(
      parsed as Record<string, unknown>
    )) {
      if (!ROLLING_BACKUP_FILENAME_RE.test(key)) continue;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const rec = entry as Partial<WebRollingBackupRecord>;
      if (!isValidWebStateObject(rec.state)) continue;
      const dateMatch = key.match(/^qinghe-backup-(\d{4}-\d{2}-\d{2})\.json$/);
      if (!dateMatch) continue;
      result[key] = {
        fileName: key,
        dateKey: dateMatch[1],
        savedAt:
          typeof rec.savedAt === 'string' && rec.savedAt
            ? rec.savedAt
            : typeof rec.state.lastSyncedAt === 'string' && rec.state.lastSyncedAt
              ? rec.state.lastSyncedAt
              : new Date().toISOString(),
        state: rec.state,
      };
    }
    return result;
  } catch {
    return {};
  }
}

function writeWebRollingBackupsMap(
  records: Record<string, WebRollingBackupRecord>
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const sortedKeys = Object.keys(records)
    .filter((k) => ROLLING_BACKUP_FILENAME_RE.test(k))
    .sort((a, b) => b.localeCompare(a));

  let limit = Math.min(MAX_ROLLING_BACKUPS, sortedKeys.length);
  while (limit >= 1) {
    const pruned: Record<string, WebRollingBackupRecord> = {};
    for (const key of sortedKeys.slice(0, limit)) {
      pruned[key] = records[key];
    }
    try {
      window.localStorage.setItem(
        ROLLING_BACKUPS_STORAGE_KEY,
        JSON.stringify(pruned)
      );
      return;
    } catch {
      // Drop oldest snapshot on localStorage quota pressure and retry
      limit -= 1;
    }
  }
}

export function upsertWebRollingBackup(state: StudyAppState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (!isValidWebStateObject(state)) return;
  const dateKey = getLocalDateKey();
  const fileName = `qinghe-backup-${dateKey}.json`;
  const savedAt =
    typeof state.lastSyncedAt === 'string' && state.lastSyncedAt
      ? state.lastSyncedAt
      : new Date().toISOString();
  const current = readWebRollingBackupsMap();
  current[fileName] = {
    fileName,
    dateKey,
    savedAt,
    state,
  };
  writeWebRollingBackupsMap(current);
}

function syncCurrentWebStateIntoRollingBackups(): Record<
  string,
  WebRollingBackupRecord
> {
  const current = readWebRollingBackupsMap();
  if (typeof window === 'undefined' || !window.localStorage) return current;

  const todayKey = getLocalDateKey();
  const todayFile = `qinghe-backup-${todayKey}.json`;
  try {
    const rawPrimary =
      window.localStorage.getItem(V4_STATE_STORAGE_KEY) ||
      window.localStorage.getItem(STORAGE_KEY);
    if (rawPrimary) {
      const parsed: unknown = JSON.parse(rawPrimary);
      if (isValidWebStateObject(parsed)) {
        const savedAt =
          typeof parsed.lastSyncedAt === 'string' && parsed.lastSyncedAt
            ? parsed.lastSyncedAt
            : new Date().toISOString();
        const existing = current[todayFile];
        if (!existing || existing.savedAt !== savedAt) {
          current[todayFile] = {
            fileName: todayFile,
            dateKey: todayKey,
            savedAt,
            state: parsed,
          };
          writeWebRollingBackupsMap(current);
        }
      }
    }
  } catch {
    // Ignore parse failure on primary key when listing backups
  }
  return current;
}

function buildSnapshotInfoFromRecord(
  record: WebRollingBackupRecord
): StateBackupSnapshotInfo {
  let sizeBytes = 0;
  try {
    sizeBytes = estimateUtf8ByteLength(JSON.stringify(record.state));
  } catch {
    sizeBytes = 0;
  }
  return {
    fileName: record.fileName,
    dateKey: record.dateKey,
    savedAt: record.savedAt,
    sizeBytes,
    streakDays: Number(record.state.studentProfile?.streakDays) || 0,
    mistakesCount: Array.isArray(record.state.mistakes)
      ? record.state.mistakes.length
      : 0,
    questionsCount: Array.isArray(record.state.questions)
      ? record.state.questions.length
      : 0,
    profileMode: record.state.profileMode === 'demo' ? 'demo' : 'formal',
  };
}

function hasElectronBridge(): boolean {
  return typeof window !== 'undefined' && Boolean(window.qingheDesktop);
}

function getBrowserPlatform(): string {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('win')) return 'web-win32';
  if (ua.includes('mac')) return 'web-darwin';
  if (ua.includes('linux')) return 'web-linux';
  return 'web';
}

function createBrowserFallbackBridge(): DesktopBridgeAPI {
  let monitorTimer: ReturnType<typeof setInterval> | null = null;
  let monitorConfig: SupervisionConfig | null = null;
  let distractionSeconds = 0;
  let lastTickAt = 0;
  let wasHidden = false;
  let limitReached = false;
  let examLockActive = false;
  let floatingHudOpen = false;
  let lastHudPayload: HudStatePayload | null = null;

  const monitorListeners = new Set<(event: MonitorEventPayload) => void>();
  const hudListeners = new Set<(payload: HudStatePayload) => void>();
  const triggerExamLockListeners = new Set<(payload: ExamLockPayload) => void>();
  const emergencyEscapeListeners = new Set<() => void>();
  const powerEventListeners = new Set<(event: SystemPowerEventType) => void>();

  let lastUserActivityAt = Date.now();
  let activityListenersBound = false;
  const ensureActivityTrackingBound = (): void => {
    if (activityListenersBound || typeof window === 'undefined') return;
    activityListenersBound = true;
    const markActive = (): void => {
      lastUserActivityAt = Date.now();
    };
    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('pointermove', markActive, { passive: true });
    window.addEventListener('keydown', markActive, { passive: true });
    window.addEventListener('wheel', markActive, { passive: true });
    window.addEventListener('touchstart', markActive, { passive: true });
    window.addEventListener('focus', markActive, { passive: true });
  };

  let powerFallbackBound = false;
  let lastPowerVisibilityHidden =
    typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const ensurePowerFallbackBound = (): void => {
    if (powerFallbackBound || typeof document === 'undefined') return;
    powerFallbackBound = true;
    lastPowerVisibilityHidden = document.visibilityState === 'hidden';
    document.addEventListener('visibilitychange', () => {
      const hidden = document.visibilityState === 'hidden';
      if (hidden === lastPowerVisibilityHidden) return;
      lastPowerVisibilityHidden = hidden;
      const evt: SystemPowerEventType = hidden ? 'suspend' : 'resume';
      if (!hidden) {
        lastUserActivityAt = Date.now();
      }
      powerEventListeners.forEach((cb) => {
        try {
          cb(evt);
        } catch {
          // Ignore listener error
        }
      });
    });
  };
  ensureActivityTrackingBound();

  let broadcastChannel: BroadcastChannel | null = null;
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    try {
      broadcastChannel = new BroadcastChannel(HUD_CHANNEL_NAME);
      broadcastChannel.onmessage = (event: MessageEvent<HudStatePayload>) => {
        if (!event.data || typeof event.data !== 'object') return;
        lastHudPayload = event.data;
        hudListeners.forEach((cb) => cb(event.data));
      };
    } catch {
      broadcastChannel = null;
    }
  }

  let hotkeyBound = false;
  const ensureEmergencyHotkeyBound = (): void => {
    if (hotkeyBound || typeof window === 'undefined') return;
    hotkeyBound = true;
    window.addEventListener('keydown', (event: KeyboardEvent) => {
      const hasPrimaryModifier = event.ctrlKey || event.metaKey;
      if (
        hasPrimaryModifier &&
        event.shiftKey &&
        event.altKey &&
        event.key.toLowerCase() === 'e'
      ) {
        event.preventDefault();
        examLockActive = false;
        emergencyEscapeListeners.forEach((cb) => cb());
      }
    });
  };

  const buildSimulatedWindow = (isHidden: boolean): ActiveWindowInfo => {
    const now = Date.now();
    if (isHidden) {
      return {
        appName: 'Browser (后台标签页)',
        windowTitle: '已切换离开青禾学律学习标签页',
        timestamp: now,
        classification: 'blacklist',
        matchedRule: 'browser:tab_hidden',
      };
    }
    return {
      appName: 'QingHe StudyOS (Web)',
      windowTitle:
        typeof document !== 'undefined' && document.title
          ? document.title
          : '青禾学律 · QingHe StudyOS',
      timestamp: now,
      classification: 'whitelist',
      matchedRule: 'self:browser',
    };
  };

  const emitMonitorEvent = (event: MonitorEventPayload): void => {
    monitorListeners.forEach((cb) => {
      try {
        cb(event);
      } catch {
        // Ignore subscriber error to keep monitor loop stable
      }
    });
  };

  const pollBrowserVisibility = (): void => {
    if (!monitorConfig || typeof document === 'undefined') return;
    const now = Date.now();
    const deltaSeconds =
      lastTickAt > 0
        ? Math.max(1, Math.min(6, Math.round((now - lastTickAt) / 1000)))
        : 3;
    lastTickAt = now;

    const graceSeconds = Math.max(10, monitorConfig.distractionGraceSeconds || 30);
    const isHidden = document.visibilityState === 'hidden';
    const currentWindow = buildSimulatedWindow(isHidden);

    if (examLockActive) {
      emitMonitorEvent({
        type: 'tick',
        window: currentWindow,
        distractionSeconds: 0,
        graceSeconds,
      });
      return;
    }

    if (isHidden) {
      distractionSeconds += deltaSeconds;
      wasHidden = true;

      if (distractionSeconds >= graceSeconds && !limitReached) {
        limitReached = true;
        const message = `检测到离开学习页面已达 ${distractionSeconds} 秒（超过 ${graceSeconds} 秒宽限期）。`;
        emitMonitorEvent({
          type: 'distraction_limit_reached',
          window: currentWindow,
          distractionSeconds,
          graceSeconds,
          message,
        });
        return;
      }

      emitMonitorEvent({
        type: 'distraction_warning',
        window: currentWindow,
        distractionSeconds,
        graceSeconds,
        message: `已切离学习标签页 ${distractionSeconds} 秒，请尽快返回。`,
      });
      return;
    }

    if (wasHidden) {
      distractionSeconds = 0;
      wasHidden = false;
      limitReached = false;
      emitMonitorEvent({
        type: 'focus_restored',
        window: currentWindow,
        distractionSeconds: 0,
        graceSeconds,
        message: '已返回学习页面，专注计时恢复。',
      });
      return;
    }

    emitMonitorEvent({
      type: 'tick',
      window: currentWindow,
      distractionSeconds: 0,
      graceSeconds,
    });
  };

  const handleVisibilityChange = (): void => {
    pollBrowserVisibility();
  };

  return {
    isElectron: () => false,

    getPlatform: async () => getBrowserPlatform(),

    getActiveWindow: async () => {
      const isHidden =
        typeof document !== 'undefined' && document.visibilityState === 'hidden';
      return buildSimulatedWindow(isHidden);
    },

    startMonitoring: async (config: SupervisionConfig) => {
      ensureEmergencyHotkeyBound();
      monitorConfig = { ...config };
      if (!monitorTimer) {
        lastTickAt = Date.now();
        monitorTimer = setInterval(pollBrowserVisibility, 3000);
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', handleVisibilityChange);
        }
        pollBrowserVisibility();
      }
      return { ok: true };
    },

    stopMonitoring: async () => {
      if (monitorTimer) {
        clearInterval(monitorTimer);
        monitorTimer = null;
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      distractionSeconds = 0;
      wasHidden = false;
      limitReached = false;
      lastTickAt = 0;
      return { ok: true };
    },

    onMonitorEvent: (cb) => {
      monitorListeners.add(cb);
      return () => {
        monitorListeners.delete(cb);
      };
    },

    toggleFloatingHud: async (open?: boolean) => {
      const next = typeof open === 'boolean' ? open : !floatingHudOpen;
      floatingHudOpen = next;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('qinghe:hud-toggle', { detail: { open: next } })
        );
      }
      return { ok: true, open: next };
    },

    syncHudState: async (payload: HudStatePayload) => {
      lastHudPayload = payload;
      hudListeners.forEach((cb) => cb(payload));
      try {
        broadcastChannel?.postMessage(payload);
      } catch {
        // Ignore broadcast error
      }
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(HUD_STORAGE_KEY, JSON.stringify(payload));
        }
      } catch {
        // Ignore storage quota error
      }
    },

    onHudState: (cb) => {
      hudListeners.add(cb);
      if (lastHudPayload) {
        cb(lastHudPayload);
      } else if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const cached = window.localStorage.getItem(HUD_STORAGE_KEY);
          if (cached) {
            cb(JSON.parse(cached) as HudStatePayload);
          }
        } catch {
          // Ignore malformed cached HUD payload
        }
      }
      return () => {
        hudListeners.delete(cb);
      };
    },

    enterExamLock: async (payload: ExamLockPayload) => {
      ensureEmergencyHotkeyBound();
      examLockActive = true;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('qinghe:exam-lock', { detail: { active: true, payload } })
        );
      }
      return { ok: true };
    },

    exitExamLock: async () => {
      examLockActive = false;
      distractionSeconds = 0;
      wasHidden = false;
      limitReached = false;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('qinghe:exam-lock', { detail: { active: false } })
        );
      }
      return { ok: true };
    },

    onTriggerExamLock: (cb) => {
      ensureEmergencyHotkeyBound();
      triggerExamLockListeners.add(cb);
      return () => {
        triggerExamLockListeners.delete(cb);
      };
    },

    onEmergencyEscape: (cb) => {
      ensureEmergencyHotkeyBound();
      emergencyEscapeListeners.add(cb);
      return () => {
        emergencyEscapeListeners.delete(cb);
      };
    },

    loadState: async () => {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        return JSON.parse(raw) as StudyAppState;
      } catch {
        return null;
      }
    },

    saveState: async (state: StudyAppState) => {
      if (typeof window === 'undefined' || !window.localStorage) {
        return { ok: false, error: 'localStorage unavailable' };
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        upsertWebRollingBackup(state);
        return { ok: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { ok: false, error: message };
      }
    },

    runGeminiCli: async (
      _prompt: string,
      _commandOrOptions?: string | GeminiCliRunOptions
    ): Promise<GeminiCliResult> => {
      return {
        ok: false,
        error:
          '当前为浏览器预览模式，无法直接调用本机 Gemini CLI。请下载青禾学律桌面端（Win11 .exe / macOS .dmg），或在「设置」中配置 Gemini API Key / 内置智能引擎。',
      };
    },

    inspectGeminiCli: async (
      _command?: string
    ): Promise<GeminiCliInspectResult> => ({
      nodeFound: false,
      nodePath: null,
      nodeVersion: null,
      npmFound: false,
      npmPath: null,
      cliFound: false,
      cliPath: null,
      cliVersion: null,
      authDetected: false,
      authSource: 'none',
      platform: getBrowserPlatform(),
    }),

    installGeminiCli: async (): Promise<GeminiCliInstallResult> => ({
      ok: false,
      code: 'unsupported_web',
      message:
        '当前为浏览器预览模式，无法自动安装本机 Gemini CLI。请下载青禾学律桌面端（Win11 / macOS）后使用一键配置向导。',
      logs: '',
    }),

    launchGeminiCliLogin: async (
      _command?: string
    ): Promise<GeminiCliLoginResult> => ({
      ok: false,
      message:
        '当前为浏览器预览模式，无法唤起本机终端完成 Google 登录。请下载青禾学律桌面端（Win11 / macOS）。',
    }),

    enforceFocusAction: async (action: EnforceFocusAction) => {
      if (typeof window === 'undefined') return { ok: true };
      try {
        if (action.type === 'bring_to_front') {
          window.focus();
        } else if (
          action.type === 'notify' &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          new Notification(action.title || '青禾学律 · 督学提醒', {
            body: action.body || '检测到偏离学习页面，请尽快返回。',
          });
        }
        return { ok: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { ok: false, error: message };
      }
    },

    setAutoLaunch: async (enabled: boolean) => {
      const next = Boolean(enabled);
      return {
        ok: true,
        enabled: next,
        message: next
          ? '浏览器预览模式已记录「开机自启」偏好；在 Windows 11 桌面版 .exe 中将写入系统登录启动项。'
          : '已关闭「开机自启」偏好。',
      };
    },

    toggleHostsBlock: async (enabled: boolean, domains?: string[]) => {
      const next = Boolean(enabled);
      const count = Array.isArray(domains) ? domains.length : 0;
      return {
        ok: true,
        active: next,
        message: next
          ? `浏览器预览模式已模拟启用域名屏蔽（${count > 0 ? `${count} 个娱乐站点` : '默认娱乐站点'}）；在 Windows 11 桌面版 .exe 中右键「以管理员身份运行」可写入系统 hosts。`
          : '已关闭浏览器预览模式下的域名屏蔽模拟。',
      };
    },

    selectLocalFolder: async () => ({
      ok: false,
      canceled: false,
      message:
        '当前为浏览器模式，请通过页面中的本地目录选择器挂载学习资料文件夹；在桌面端可唤起原生系统目录选择窗。',
    }),

    scanLocalFolder: async (
      folderPath: string
    ): Promise<LocalVaultScanResult> => ({
      ok: false,
      rootPath: folderPath || '',
      files: [],
      scannedAt: new Date().toISOString(),
      message:
        '浏览器模式不支持按磁盘路径重扫，请使用页面文件夹选择器重新载入目录。',
    }),

    readLocalFile: async (
      absolutePath: string
    ): Promise<LocalVaultReadResult> => {
      const cleanPath = String(absolutePath ?? '');
      const fileName = cleanPath.split(/[\\/]/).pop() || '';
      const dotIndex = fileName.lastIndexOf('.');
      const ext =
        dotIndex >= 0 ? fileName.slice(dotIndex + 1).toLowerCase() : '';
      return {
        ok: false,
        fileName,
        ext,
        sizeBytes: 0,
        message:
          '浏览器模式无法通过本地磁盘路径直接读取文件，请通过页面挂载的文件句柄读取。',
      };
    },

    writeLocalMarkdown: async (
      _folderPath: string,
      relativeFileName: string,
      _content: string
    ) => ({
      ok: false,
      message: `浏览器模式无法直接写入磁盘文件（${relativeFileName || 'note.md'}），将自动改为浏览器导出下载。`,
    }),

    openPathInExplorer: async (_targetPath: string) => ({
      ok: false,
      message:
        '浏览器模式不支持直接唤起本地文件管理器，请在桌面版客户端中使用此功能。',
    }),

    sendWebhookRequest: async (
      url: string,
      body: unknown,
      headers?: Record<string, string>
    ): Promise<{ ok: boolean; status?: number; message: string }> => {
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

      const fetchFn =
        typeof window !== 'undefined' && typeof window.fetch === 'function'
          ? window.fetch.bind(window)
          : typeof fetch === 'function'
            ? fetch
            : null;
      if (!fetchFn) {
        return {
          ok: false,
          message:
            '当前浏览器环境不支持 fetch，请使用青禾学律桌面端（.exe / macOS）发送 Webhook。',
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

      const requestHeaders: Record<string, string> = {
        'Content-Type': 'application/json; charset=utf-8',
      };
      if (headers && typeof headers === 'object') {
        for (const [rawKey, rawVal] of Object.entries(headers)) {
          const key = String(rawKey ?? '').trim();
          if (!key || /[\r\n\0]/.test(key) || typeof rawVal !== 'string') {
            continue;
          }
          if (key.toLowerCase() === 'content-type') {
            delete requestHeaders['Content-Type'];
          }
          requestHeaders[key] = rawVal.replace(/[\r\n\0]/g, '').trim();
        }
      }

      const controller =
        typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutTimer = controller
        ? setTimeout(() => controller.abort(), 10_000)
        : null;

      try {
        const response = await fetchFn(parsedUrl.toString(), {
          method: 'POST',
          headers: requestHeaders,
          body: serializedBody,
          ...(controller ? { signal: controller.signal } : {}),
        });

        const rawText = await response.text().catch(() => '');
        let parsed: Record<string, unknown> | null = null;
        try {
          const trimmed = rawText.trim();
          if (trimmed.startsWith('{')) {
            const candidate: unknown = JSON.parse(trimmed);
            if (
              candidate &&
              typeof candidate === 'object' &&
              !Array.isArray(candidate)
            ) {
              parsed = candidate as Record<string, unknown>;
            }
          }
        } catch {
          parsed = null;
        }

        const extractDetail = (): string => {
          if (parsed) {
            for (const item of [
              parsed.msg,
              parsed.errmsg,
              parsed.StatusMessage,
              parsed.message,
              parsed.error,
            ]) {
              if (typeof item === 'string' && item.trim()) {
                return item.trim();
              }
            }
          }
          return rawText.trim().replace(/\s+/g, ' ').slice(0, 180) || '未知响应错误';
        };

        if (!response.ok) {
          return {
            ok: false,
            status: response.status,
            message: `HTTP ${response.status} ${response.statusText || ''}：${extractDetail()}`.trim(),
          };
        }

        if (parsed) {
          const getNonZero = (val: unknown): number | null => {
            if (typeof val === 'number' && Number.isFinite(val) && val !== 0) {
              return val;
            }
            if (typeof val === 'string' && /^-?\d+$/.test(val.trim())) {
              const num = Number(val.trim());
              if (Number.isFinite(num) && num !== 0) return num;
            }
            return null;
          };

          const feishuCode = getNonZero(parsed.code);
          if (feishuCode !== null) {
            return {
              ok: false,
              status: response.status,
              message: `飞书/Webhook 返回错误（code=${feishuCode}）：${extractDetail()}`,
            };
          }

          const feishuLegacyCode = getNonZero(parsed.StatusCode);
          if (feishuLegacyCode !== null) {
            return {
              ok: false,
              status: response.status,
              message: `飞书 Webhook 返回错误（StatusCode=${feishuLegacyCode}）：${extractDetail()}`,
            };
          }

          const botErrCode = getNonZero(parsed.errcode);
          if (botErrCode !== null) {
            return {
              ok: false,
              status: response.status,
              message: `企业微信/钉钉 Webhook 返回错误（errcode=${botErrCode}）：${extractDetail()}`,
            };
          }

          if (parsed.ok === false) {
            return {
              ok: false,
              status: response.status,
              message: `Webhook 接收端拒绝请求：${extractDetail()}`,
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
            message:
              'Webhook 请求超时（超过 10 秒），请检查网络连接或 Webhook 地址。',
          };
        }
        const detail = error instanceof Error ? error.message : String(error);
        const likelyCors =
          error instanceof TypeError ||
          /failed to fetch|load failed|networkerror|cors/i.test(detail);
        return {
          ok: false,
          message: likelyCors
            ? `浏览器预览模式可能被跨域策略（CORS）拦截，无法直连飞书 / 企业微信 / 钉钉 Webhook。请改用青禾学律桌面端（.exe / macOS）通过原生无跨域通道发送，或配置支持 CORS 的中转地址。（${detail}）`
            : `Webhook 发送失败（浏览器模式）：${detail}。建议在桌面端使用原生无跨域通道重试。`,
        };
      } finally {
        if (timeoutTimer) {
          clearTimeout(timeoutTimer);
        }
      }
    },

    showDesktopNotification: async (
      payload: DesktopNotificationPayload
    ): Promise<{ ok: boolean }> => {
      if (
        typeof window === 'undefined' ||
        typeof Notification === 'undefined'
      ) {
        return { ok: false };
      }
      try {
        const title =
          String(payload?.title ?? '').trim() || '青禾学律 · 督学提醒';
        const body = String(payload?.body ?? '').trim();
        const tag =
          typeof payload?.tag === 'string' && payload.tag.trim()
            ? payload.tag.trim()
            : undefined;

        let permission = Notification.permission;
        if (
          permission === 'default' &&
          typeof Notification.requestPermission === 'function'
        ) {
          permission = await Notification.requestPermission();
        }
        if (permission !== 'granted') {
          return { ok: false };
        }

        const notification = new Notification(title, {
          body,
          ...(tag ? { tag } : {}),
        });
        notification.onclick = () => {
          try {
            window.focus();
          } catch {
            // Ignore focus error in browser
          }
        };
        return { ok: true };
      } catch {
        return { ok: false };
      }
    },

    cloudSyncRequest: async (
      req: CloudSyncHttpRequest
    ): Promise<CloudSyncHttpResponse> => {
      const ALLOWED_METHODS = new Set<CloudSyncHttpRequest['method']>([
        'GET',
        'PUT',
        'POST',
        'PATCH',
        'MKCOL',
      ]);
      const MAX_RESPONSE_BYTES = 15 * 1024 * 1024;
      const TIMEOUT_MS = 20_000;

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
          (parsedUrl.protocol !== 'https:' &&
            parsedUrl.protocol !== 'http:') ||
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
      if (!ALLOWED_METHODS.has(normalizedMethod)) {
        return {
          ok: false,
          status: 0,
          bodyText: '',
          message: `不支持的云同步 HTTP 方法（${String(req.method ?? '')}），仅允许 GET / PUT / POST / PATCH / MKCOL。`,
        };
      }

      const fetchFn = typeof fetch === 'function' ? fetch : null;
      if (!fetchFn) {
        return {
          ok: false,
          status: 0,
          bodyText: '',
          message: '当前浏览器环境不支持 fetch，请改用青禾学律桌面端同步。',
        };
      }

      const FORBIDDEN_BROWSER_HEADERS = new Set([
        'user-agent',
        'host',
        'origin',
        'referer',
      ]);
      const requestHeaders: Record<string, string> = {};
      if (req.headers && typeof req.headers === 'object') {
        for (const [rawKey, rawVal] of Object.entries(req.headers)) {
          const key = String(rawKey ?? '').trim();
          if (
            !key ||
            /[\r\n\0]/.test(key) ||
            typeof rawVal !== 'string' ||
            FORBIDDEN_BROWSER_HEADERS.has(key.toLowerCase())
          ) {
            continue;
          }
          requestHeaders[key] = rawVal.replace(/[\r\n\0]/g, '').trim();
        }
      }

      const canAttachBody =
        (normalizedMethod === 'PUT' ||
          normalizedMethod === 'POST' ||
          normalizedMethod === 'PATCH') &&
        typeof req.body === 'string';

      const controller =
        typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutTimer = controller
        ? setTimeout(() => controller.abort(), TIMEOUT_MS)
        : null;

      try {
        const response = await fetchFn(parsedUrl.toString(), {
          method: normalizedMethod,
          headers: requestHeaders,
          mode: 'cors',
          credentials: 'omit',
          cache: 'no-store',
          ...(canAttachBody ? { body: req.body } : {}),
          ...(controller ? { signal: controller.signal } : {}),
        });

        const contentLengthHeader = response.headers.get('content-length');
        if (contentLengthHeader) {
          const declaredBytes = Number(contentLengthHeader);
          if (
            Number.isFinite(declaredBytes) &&
            declaredBytes > MAX_RESPONSE_BYTES
          ) {
            try {
              await response.body?.cancel();
            } catch {
              // Ignore body cancel failure
            }
            return {
              ok: false,
              status: response.status,
              bodyText: '',
              message: '云端响应体积超过 15 MB 安全上限，已中止读取。',
            };
          }
        }

        let bodyText = '';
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
              if (totalBytes > MAX_RESPONSE_BYTES) {
                await reader.cancel().catch(() => undefined);
                return {
                  ok: false,
                  status: response.status,
                  bodyText: '',
                  message: '云端响应体积超过 15 MB 安全上限，已中止读取。',
                };
              }
              chunks.push(value);
            }
          } finally {
            reader.releaseLock();
          }

          if (chunks.length > 0) {
            const merged = new Uint8Array(totalBytes);
            let offset = 0;
            for (const chunk of chunks) {
              merged.set(chunk, offset);
              offset += chunk.byteLength;
            }
            bodyText = new TextDecoder('utf-8').decode(merged);
          }
        } else {
          bodyText = await response.text().catch(() => '');
          const byteLen =
            typeof TextEncoder !== 'undefined'
              ? new TextEncoder().encode(bodyText).byteLength
              : bodyText.length * 2;
          if (byteLen > MAX_RESPONSE_BYTES) {
            return {
              ok: false,
              status: response.status,
              bodyText: '',
              message: '云端响应体积超过 15 MB 安全上限，已中止读取。',
            };
          }
        }

        if (!response.ok) {
          let detail = '';
          const trimmed = bodyText.trim();
          if (trimmed.startsWith('{')) {
            try {
              const parsed: unknown = JSON.parse(trimmed);
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                const record = parsed as Record<string, unknown>;
                for (const item of [
                  record.message,
                  record.error_description,
                  record.error,
                  record.msg,
                ]) {
                  if (typeof item === 'string' && item.trim()) {
                    detail = item.trim();
                    break;
                  }
                }
              }
            } catch {
              // Fall back to plain snippet
            }
          }
          if (!detail) {
            detail = bodyText
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 180);
          }
          const statusPart = `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`;
          return {
            ok: false,
            status: response.status,
            bodyText,
            message: detail ? `${statusPart}：${detail}` : statusPart,
          };
        }

        return {
          ok: true,
          status: response.status,
          bodyText,
          message: `请求成功（HTTP ${response.status}）`,
        };
      } catch (error) {
        const isAbort =
          typeof error === 'object' &&
          error !== null &&
          'name' in error &&
          (error as { name?: unknown }).name === 'AbortError';
        if (isAbort) {
          return {
            ok: false,
            status: 0,
            bodyText: '',
            message: '云同步请求超时（超过 20 秒），请检查网络连接或服务端地址。',
          };
        }

        const detail = error instanceof Error ? error.message : String(error);
        const likelyCors =
          error instanceof TypeError ||
          /failed to fetch|load failed|networkerror|cors/i.test(detail);
        const isGitHubApi = parsedUrl.hostname.toLowerCase() === 'api.github.com';
        const isLikelyWebDav =
          !isGitHubApi &&
          (normalizedMethod === 'MKCOL' ||
            normalizedMethod === 'PUT' ||
            /jianguoyun|webdav|\/dav(\/|$)/i.test(cleanUrl));

        if (likelyCors && isLikelyWebDav) {
          return {
            ok: false,
            status: 0,
            bodyText: '',
            message: `浏览器预览模式被跨域策略（CORS）拦截，坚果云 / WebDAV 服务器不支持网页直接跨域读写。请改用青禾学律桌面端（.exe / macOS，内置无跨域原生同步通道），或在浏览器模式下切换为「GitHub 私有 Gist」直接同步。（${detail}）`,
          };
        }

        if (likelyCors && isGitHubApi) {
          return {
            ok: false,
            status: 0,
            bodyText: '',
            message: `浏览器连接 GitHub Gist API 失败，请检查网络连接或代理配置后重试，或使用桌面端同步。（${detail}）`,
          };
        }

        return {
          ok: false,
          status: 0,
          bodyText: '',
          message: likelyCors
            ? `浏览器预览模式可能被目标服务器跨域策略（CORS）拦截。请改用青禾学律桌面端（内置无跨域同步通道），或使用支持浏览器直连的「GitHub 私有 Gist」。（${detail}）`
            : `云同步请求失败（浏览器模式）：${detail}`,
        };
      } finally {
        if (timeoutTimer) {
          clearTimeout(timeoutTimer);
        }
      }
    },

    getSystemIdleSeconds: async (): Promise<number> => {
      ensureActivityTrackingBound();
      return Math.max(0, Math.floor((Date.now() - lastUserActivityAt) / 1000));
    },

    onSystemPowerEvent: (cb: (event: SystemPowerEventType) => void) => {
      ensurePowerFallbackBound();
      powerEventListeners.add(cb);
      return () => {
        powerEventListeners.delete(cb);
      };
    },

    listStateBackups: async (): Promise<StateBackupSnapshotInfo[]> => {
      const records = syncCurrentWebStateIntoRollingBackups();
      return Object.values(records)
        .sort((a, b) => b.fileName.localeCompare(a.fileName))
        .slice(0, MAX_ROLLING_BACKUPS)
        .map(buildSnapshotInfoFromRecord);
    },

    restoreStateBackup: async (
      fileName: string
    ): Promise<{ ok: boolean; state?: StudyAppState; error?: string }> => {
      const cleanName = String(fileName ?? '').trim();
      if (!ROLLING_BACKUP_FILENAME_RE.test(cleanName)) {
        return { ok: false, error: '非法快照文件名，已拒绝恢复。' };
      }
      const records = syncCurrentWebStateIntoRollingBackups();
      const target = records[cleanName];
      if (!target || !isValidWebStateObject(target.state)) {
        return { ok: false, error: '未找到指定日期的本地备份快照。' };
      }
      // Save only after restoreStudyProgress has merged the current device settings.
      return { ok: true, state: target.state };
    },

    startLanSnapSession: async (
      targetKind: LanSnapTargetKind
    ): Promise<{ ok: boolean; session?: LanSnapSessionInfo; error?: string }> => {
      const nowMs = Date.now();
      const safeKind: LanSnapTargetKind =
        targetKind === 'scratchpad_grade' || targetKind === 'fsrs_flashcards'
          ? targetKind
          : 'paper_mistake';
      return {
        ok: true,
        session: {
          sessionId: `web-fallback-${nowMs}`,
          url: '',
          lanIp: '',
          port: 0,
          token: '',
          targetKind: safeKind,
          startedAt: new Date(nowMs).toISOString(),
          expiresAt: new Date(nowMs + 15 * 60 * 1000).toISOString(),
          qrSvg: '',
          isDesktopLive: false,
        },
      };
    },

    stopLanSnapSession: async (_sessionId?: string): Promise<{ ok: boolean }> => ({
      ok: true,
    }),

    onLanSnapPhotoReceived: (
      _cb: (payload: LanSnapPhotoPayload) => void
    ): (() => void) => {
      return () => {
        // No-op in Web fallback mode
      };
    },

    syncLanFsrsDueCards: async (
      snapshot: LanFsrsDueSnapshot
    ): Promise<{ ok: boolean; dueCount: number }> => ({
      ok: true,
      dueCount:
        typeof snapshot?.totalDue === 'number' && Number.isFinite(snapshot.totalDue)
          ? Math.max(0, Math.floor(snapshot.totalDue))
          : Array.isArray(snapshot?.cards)
            ? snapshot.cards.length
            : 0,
    }),

    onLanFsrsReviewed: (
      _cb: (payload: LanFsrsReviewedEvent) => void
    ): (() => void) => {
      return () => {
        // No-op in Web fallback mode
      };
    },

    syncLanCompanionSnapshot: async (
      snapshot: LanCompanionSnapshot
    ): Promise<{ ok: boolean; dueMistakes: number; taskCount: number }> => ({
      ok: true,
      dueMistakes: Array.isArray(snapshot?.mistakes) ? snapshot.mistakes.length : 0,
      taskCount: Array.isArray(snapshot?.tasks) ? snapshot.tasks.length : 0,
    }),

    onLanCompanionMutation: (
      _cb: (payload: LanCompanionSyncBatchEvent) => void
    ): (() => void) => {
      return () => {
        // No-op in Web fallback mode
      };
    },

    setMinimizeToTray: async (
      enabled: boolean
    ): Promise<{ ok: boolean; enabled: boolean }> => ({
      ok: true,
      enabled: Boolean(enabled),
    }),

    getTrayStatus: async (): Promise<TrayStatusInfo> => ({
      supported: false,
      minimizeToTray: false,
      isMinimizedToTray: false,
    }),

    onTrayAction: (_cb: (action: TrayActionType) => void): (() => void) => {
      return () => {
        // No-op in Web fallback mode
      };
    },

    triggerScreenSnip: async (): Promise<{
      ok: boolean;
      canceled?: boolean;
      message?: string;
    }> => ({
      ok: false,
      message:
        '网页版不支持系统级跨窗口框选截屏；你可以直接用系统截图后按 Ctrl+V / ⌘+V 粘贴到收题弹窗，或在 Win11 / macOS 桌面端使用全局快捷键 Alt+Shift+Q。',
    }),

    getScreenSnipStatus: async (): Promise<ScreenSnipStatus> => ({
      supported: false,
      shortcut: 'Alt+Shift+Q',
      registered: false,
      message: '网页版请使用系统截屏 + Ctrl+V 粘贴图片收题。',
    }),

    setScreenSnipShortcut: async (shortcut: string): Promise<ScreenSnipStatus> => ({
      supported: false,
      shortcut: shortcut || 'Alt+Shift+Q',
      registered: false,
      message: '全局快捷键设置仅在 Win11 / macOS 桌面端生效。',
    }),

    onScreenSnipCaptured: (
      _cb: (payload: ScreenSnipPayload) => void
    ): (() => void) => {
      return () => {
        // No-op in Web fallback mode
      };
    },

    getBrowserBridgeStatus: async (): Promise<BrowserBridgeStatus> => ({
      running: false,
      port: 47821,
      baseUrl: 'http://127.0.0.1:47821',
      token: '',
      connectedExtensions: 0,
      capturedNotesCount: 0,
      isDesktopLive: false,
    }),

    regenerateBrowserBridgeToken: async (): Promise<BrowserBridgeStatus> => ({
      running: false,
      port: 47821,
      baseUrl: 'http://127.0.0.1:47821',
      token: '',
      connectedExtensions: 0,
      capturedNotesCount: 0,
      isDesktopLive: false,
    }),

    syncBrowserBridgeFocusState: async (
      _payload: BrowserBridgeFocusState
    ): Promise<{ ok: boolean }> => ({
      ok: true,
    }),

    onBrowserNoteCaptured: (
      _cb: (payload: BrowserNoteCapturePayload) => void
    ): (() => void) => {
      return () => {
        // No-op in Web fallback mode
      };
    },
  };
}

const fallbackBridge = createBrowserFallbackBridge();

export const desktopBridge: DesktopBridgeAPI = {
  isElectron: () => (hasElectronBridge() ? window.qingheDesktop!.isElectron() : false),

  getPlatform: () =>
    hasElectronBridge()
      ? window.qingheDesktop!.getPlatform()
      : fallbackBridge.getPlatform(),

  getActiveWindow: () =>
    hasElectronBridge()
      ? window.qingheDesktop!.getActiveWindow()
      : fallbackBridge.getActiveWindow(),

  startMonitoring: (config) =>
    hasElectronBridge()
      ? window.qingheDesktop!.startMonitoring(config)
      : fallbackBridge.startMonitoring(config),

  stopMonitoring: () =>
    hasElectronBridge()
      ? window.qingheDesktop!.stopMonitoring()
      : fallbackBridge.stopMonitoring(),

  onMonitorEvent: (cb) =>
    hasElectronBridge()
      ? window.qingheDesktop!.onMonitorEvent(cb)
      : fallbackBridge.onMonitorEvent(cb),

  toggleFloatingHud: (open) =>
    hasElectronBridge()
      ? window.qingheDesktop!.toggleFloatingHud(open)
      : fallbackBridge.toggleFloatingHud(open),

  syncHudState: (payload) =>
    hasElectronBridge()
      ? window.qingheDesktop!.syncHudState(payload)
      : fallbackBridge.syncHudState(payload),

  onHudState: (cb) =>
    hasElectronBridge()
      ? window.qingheDesktop!.onHudState(cb)
      : fallbackBridge.onHudState(cb),

  enterExamLock: (payload) =>
    hasElectronBridge()
      ? window.qingheDesktop!.enterExamLock(payload)
      : fallbackBridge.enterExamLock(payload),

  exitExamLock: () =>
    hasElectronBridge()
      ? window.qingheDesktop!.exitExamLock()
      : fallbackBridge.exitExamLock(),

  onTriggerExamLock: (cb) =>
    hasElectronBridge()
      ? window.qingheDesktop!.onTriggerExamLock(cb)
      : fallbackBridge.onTriggerExamLock(cb),

  onEmergencyEscape: (cb) =>
    hasElectronBridge()
      ? window.qingheDesktop!.onEmergencyEscape(cb)
      : fallbackBridge.onEmergencyEscape(cb),

  loadState: () =>
    hasElectronBridge()
      ? window.qingheDesktop!.loadState()
      : fallbackBridge.loadState(),

  saveState: (state) =>
    hasElectronBridge()
      ? window.qingheDesktop!.saveState(state)
      : fallbackBridge.saveState(state),

  runGeminiCli: (prompt, commandOrOptions) =>
    hasElectronBridge()
      ? window.qingheDesktop!.runGeminiCli(prompt, commandOrOptions)
      : fallbackBridge.runGeminiCli(prompt, commandOrOptions),

  inspectGeminiCli: (command) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.inspectGeminiCli === 'function'
      ? window.qingheDesktop!.inspectGeminiCli(command)
      : fallbackBridge.inspectGeminiCli(command),

  installGeminiCli: () =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.installGeminiCli === 'function'
      ? window.qingheDesktop!.installGeminiCli()
      : fallbackBridge.installGeminiCli(),

  launchGeminiCliLogin: (command) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.launchGeminiCliLogin === 'function'
      ? window.qingheDesktop!.launchGeminiCliLogin(command)
      : fallbackBridge.launchGeminiCliLogin(command),

  enforceFocusAction: (action) =>
    hasElectronBridge()
      ? window.qingheDesktop!.enforceFocusAction(action)
      : fallbackBridge.enforceFocusAction(action),

  setAutoLaunch: (enabled) =>
    hasElectronBridge()
      ? window.qingheDesktop!.setAutoLaunch(enabled)
      : fallbackBridge.setAutoLaunch(enabled),

  toggleHostsBlock: (enabled, domains) =>
    hasElectronBridge()
      ? window.qingheDesktop!.toggleHostsBlock(enabled, domains)
      : fallbackBridge.toggleHostsBlock(enabled, domains),

  selectLocalFolder: () =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.selectLocalFolder === 'function'
      ? window.qingheDesktop!.selectLocalFolder()
      : fallbackBridge.selectLocalFolder(),

  scanLocalFolder: (folderPath) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.scanLocalFolder === 'function'
      ? window.qingheDesktop!.scanLocalFolder(folderPath)
      : fallbackBridge.scanLocalFolder(folderPath),

  readLocalFile: (absolutePath) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.readLocalFile === 'function'
      ? window.qingheDesktop!.readLocalFile(absolutePath)
      : fallbackBridge.readLocalFile(absolutePath),

  writeLocalMarkdown: (folderPath, relativeFileName, content) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.writeLocalMarkdown === 'function'
      ? window.qingheDesktop!.writeLocalMarkdown(
          folderPath,
          relativeFileName,
          content
        )
      : fallbackBridge.writeLocalMarkdown(
          folderPath,
          relativeFileName,
          content
        ),

  openPathInExplorer: (targetPath) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.openPathInExplorer === 'function'
      ? window.qingheDesktop!.openPathInExplorer(targetPath)
      : fallbackBridge.openPathInExplorer(targetPath),

  sendWebhookRequest: (url, body, headers) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.sendWebhookRequest === 'function'
      ? window.qingheDesktop!.sendWebhookRequest(url, body, headers)
      : fallbackBridge.sendWebhookRequest(url, body, headers),

  showDesktopNotification: (payload) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.showDesktopNotification === 'function'
      ? window.qingheDesktop!.showDesktopNotification(payload)
      : fallbackBridge.showDesktopNotification(payload),

  cloudSyncRequest: (req) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.cloudSyncRequest === 'function'
      ? window.qingheDesktop!.cloudSyncRequest(req)
      : fallbackBridge.cloudSyncRequest(req),

  getSystemIdleSeconds: () =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.getSystemIdleSeconds === 'function'
      ? window.qingheDesktop!.getSystemIdleSeconds()
      : fallbackBridge.getSystemIdleSeconds(),

  onSystemPowerEvent: (cb) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.onSystemPowerEvent === 'function'
      ? window.qingheDesktop!.onSystemPowerEvent(cb)
      : fallbackBridge.onSystemPowerEvent(cb),

  listStateBackups: () =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.listStateBackups === 'function'
      ? window.qingheDesktop!.listStateBackups()
      : fallbackBridge.listStateBackups(),

  restoreStateBackup: (fileName) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.restoreStateBackup === 'function'
      ? window.qingheDesktop!.restoreStateBackup(fileName)
      : fallbackBridge.restoreStateBackup(fileName),

  startLanSnapSession: (targetKind) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.startLanSnapSession === 'function'
      ? window.qingheDesktop!.startLanSnapSession(targetKind)
      : fallbackBridge.startLanSnapSession(targetKind),

  stopLanSnapSession: (sessionId) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.stopLanSnapSession === 'function'
      ? window.qingheDesktop!.stopLanSnapSession(sessionId)
      : fallbackBridge.stopLanSnapSession(sessionId),

  onLanSnapPhotoReceived: (cb) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.onLanSnapPhotoReceived === 'function'
      ? window.qingheDesktop!.onLanSnapPhotoReceived(cb)
      : fallbackBridge.onLanSnapPhotoReceived(cb),

  syncLanFsrsDueCards: (snapshot) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.syncLanFsrsDueCards === 'function'
      ? window.qingheDesktop!.syncLanFsrsDueCards(snapshot)
      : fallbackBridge.syncLanFsrsDueCards(snapshot),

  onLanFsrsReviewed: (cb) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.onLanFsrsReviewed === 'function'
      ? window.qingheDesktop!.onLanFsrsReviewed(cb)
      : fallbackBridge.onLanFsrsReviewed(cb),

  syncLanCompanionSnapshot: (snapshot) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.syncLanCompanionSnapshot === 'function'
      ? window.qingheDesktop!.syncLanCompanionSnapshot(snapshot)
      : fallbackBridge.syncLanCompanionSnapshot(snapshot),

  onLanCompanionMutation: (cb) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.onLanCompanionMutation === 'function'
      ? window.qingheDesktop!.onLanCompanionMutation(cb)
      : fallbackBridge.onLanCompanionMutation(cb),

  setMinimizeToTray: (enabled) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.setMinimizeToTray === 'function'
      ? window.qingheDesktop!.setMinimizeToTray(enabled)
      : fallbackBridge.setMinimizeToTray(enabled),

  getTrayStatus: () =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.getTrayStatus === 'function'
      ? window.qingheDesktop!.getTrayStatus()
      : fallbackBridge.getTrayStatus(),

  onTrayAction: (cb) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.onTrayAction === 'function'
      ? window.qingheDesktop!.onTrayAction(cb)
      : fallbackBridge.onTrayAction(cb),

  triggerScreenSnip: (suggestedTarget) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.triggerScreenSnip === 'function'
      ? window.qingheDesktop!.triggerScreenSnip(suggestedTarget)
      : fallbackBridge.triggerScreenSnip(suggestedTarget),

  getScreenSnipStatus: () =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.getScreenSnipStatus === 'function'
      ? window.qingheDesktop!.getScreenSnipStatus()
      : fallbackBridge.getScreenSnipStatus(),

  setScreenSnipShortcut: (shortcut) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.setScreenSnipShortcut === 'function'
      ? window.qingheDesktop!.setScreenSnipShortcut(shortcut)
      : fallbackBridge.setScreenSnipShortcut(shortcut),

  onScreenSnipCaptured: (cb) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.onScreenSnipCaptured === 'function'
      ? window.qingheDesktop!.onScreenSnipCaptured(cb)
      : fallbackBridge.onScreenSnipCaptured(cb),

  getBrowserBridgeStatus: () =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.getBrowserBridgeStatus === 'function'
      ? window.qingheDesktop!.getBrowserBridgeStatus()
      : fallbackBridge.getBrowserBridgeStatus(),

  regenerateBrowserBridgeToken: () =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.regenerateBrowserBridgeToken === 'function'
      ? window.qingheDesktop!.regenerateBrowserBridgeToken()
      : fallbackBridge.regenerateBrowserBridgeToken(),

  syncBrowserBridgeFocusState: (payload) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.syncBrowserBridgeFocusState === 'function'
      ? window.qingheDesktop!.syncBrowserBridgeFocusState(payload)
      : fallbackBridge.syncBrowserBridgeFocusState(payload),

  onBrowserNoteCaptured: (cb) =>
    hasElectronBridge() &&
    typeof window.qingheDesktop!.onBrowserNoteCaptured === 'function'
      ? window.qingheDesktop!.onBrowserNoteCaptured(cb)
      : fallbackBridge.onBrowserNoteCaptured(cb),
};

export default desktopBridge;
