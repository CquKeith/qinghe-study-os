import {
  createDefaultAiConfig,
  createDefaultCloudSyncConfig,
  createDefaultDailyContractConfig,
  createDefaultSupervisionConfig,
  createDefaultWebhookConfig,
  createInitialFocusState,
  createSeedData,
} from '../data/seedData';
import {
  DEFAULT_STUDY_TITLE_WHITELIST,
  type AiConfig,
  type AiConnectionStatus,
  type CloudSyncConfig,
  type CloudSyncProvider,
  type DailyContractConfig,
  type FullMockExamReport,
  type StudyAppState,
  type WebhookConfig,
  type WebhookDeliveryLog,
  type WebhookEventType,
  type WebhookProvider,
} from '../types';
import { DEFAULT_GEMINI_BASE_URL, normalizeGeminiBaseUrl } from './aiAgent';
import { desktopBridge } from './desktopBridge';

const RETIRED_GEMINI_MODELS = new Set([
  'gemini-1.5-pro',
  'gemini-1.5-pro-latest',
  'gemini-1.5-flash',
  'gemini-1.5-flash-latest',
  'gemini-1.5-flash-8b',
  'gemini-2.0-flash',
  'gemini-2.0-flash-exp',
  'gemini-2.0-flash-lite',
  'gemini-pro',
  'gemini-1.0-pro',
]);

function normalizeHydratedAiConfig(rawAiConfig?: Partial<AiConfig>): AiConfig {
  const merged: AiConfig = {
    ...createDefaultAiConfig(),
    ...(rawAiConfig || {}),
  };

  const trimmedModel = (merged.geminiModel || '').trim();
  const isRetired =
    !trimmedModel || RETIRED_GEMINI_MODELS.has(trimmedModel.toLowerCase());
  const normalizedGeminiModel = isRetired ? 'gemini-flash-latest' : trimmedModel;
  const normalizedGeminiBaseUrl = normalizeGeminiBaseUrl(
    merged.geminiBaseUrl || DEFAULT_GEMINI_BASE_URL
  );

  let connectionStatus: AiConnectionStatus;
  if (merged.provider === 'builtin') {
    connectionStatus = 'connected';
  } else if (isRetired && merged.provider === 'gemini_api') {
    connectionStatus = 'untested';
  } else if (
    merged.connectionStatus === 'connected' ||
    merged.connectionStatus === 'error' ||
    merged.connectionStatus === 'untested'
  ) {
    // Guard against fake-green connected state when credentials are missing
    const missingCreds =
      (merged.provider === 'gemini_api' && !merged.geminiApiKey?.trim()) ||
      (merged.provider === 'openai_compatible' && !merged.openaiApiKey?.trim());
    connectionStatus =
      merged.connectionStatus === 'connected' && missingCreds
        ? 'untested'
        : merged.connectionStatus;
  } else {
    // Upgraded from v2.0 without connectionStatus: never claim connected until verified
    connectionStatus = 'untested';
  }

  return {
    ...merged,
    geminiModel: normalizedGeminiModel,
    geminiBaseUrl: normalizedGeminiBaseUrl,
    connectionStatus,
    discoveredModels: Array.isArray(merged.discoveredModels)
      ? merged.discoveredModels.filter(
          (m) => m && typeof m.id === 'string' && m.id.trim().length > 0
        )
      : undefined,
  };
}

const VALID_WEBHOOK_PROVIDERS = new Set<WebhookProvider>([
  'feishu',
  'wecom',
  'dingtalk',
  'custom',
]);

const VALID_WEBHOOK_EVENTS = new Set<WebhookEventType>([
  'test',
  'daily_report',
  'breakage_alert',
  'idle_reminder',
]);

function normalizeTimeHHMM(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

function normalizeHydratedWebhookConfig(
  raw?: Partial<WebhookConfig>
): WebhookConfig {
  const defaults = createDefaultWebhookConfig();
  const merged = { ...defaults, ...(raw || {}) };
  const provider: WebhookProvider = VALID_WEBHOOK_PROVIDERS.has(
    merged.provider as WebhookProvider
  )
    ? (merged.provider as WebhookProvider)
    : defaults.provider;

  return {
    enabled: typeof merged.enabled === 'boolean' ? merged.enabled : defaults.enabled,
    provider,
    webhookUrl: typeof merged.webhookUrl === 'string' ? merged.webhookUrl : '',
    guardianName:
      typeof merged.guardianName === 'string' && merged.guardianName.trim().length > 0
        ? merged.guardianName.trim()
        : defaults.guardianName,
    notifyOnBreakage:
      typeof merged.notifyOnBreakage === 'boolean'
        ? merged.notifyOnBreakage
        : defaults.notifyOnBreakage,
    notifyDailyReport:
      typeof merged.notifyDailyReport === 'boolean'
        ? merged.notifyDailyReport
        : defaults.notifyDailyReport,
    dailyReportTime: normalizeTimeHHMM(
      merged.dailyReportTime,
      defaults.dailyReportTime
    ),
    notifyIdleReminder:
      typeof merged.notifyIdleReminder === 'boolean'
        ? merged.notifyIdleReminder
        : defaults.notifyIdleReminder,
    idleReminderTime: normalizeTimeHHMM(
      merged.idleReminderTime,
      defaults.idleReminderTime
    ),
  };
}

function normalizeHydratedWebhookLogs(raw: unknown): WebhookDeliveryLog[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is WebhookDeliveryLog => {
      if (!entry || typeof entry !== 'object') return false;
      const e = entry as Partial<WebhookDeliveryLog>;
      return (
        typeof e.id === 'string' &&
        typeof e.timestamp === 'string' &&
        VALID_WEBHOOK_EVENTS.has(e.eventType as WebhookEventType) &&
        VALID_WEBHOOK_PROVIDERS.has(e.provider as WebhookProvider) &&
        typeof e.ok === 'boolean' &&
        typeof e.summary === 'string'
      );
    })
    .slice(0, 50);
}

function normalizeHydratedDailyContract(
  raw?: Partial<DailyContractConfig>
): DailyContractConfig {
  const defaults = createDefaultDailyContractConfig();
  const merged = { ...defaults, ...(raw || {}) };
  return {
    enableMorningVocab:
      typeof merged.enableMorningVocab === 'boolean'
        ? merged.enableMorningVocab
        : defaults.enableMorningVocab,
    morningVocabTarget:
      typeof merged.morningVocabTarget === 'number' &&
      Number.isFinite(merged.morningVocabTarget)
        ? Math.max(5, Math.min(200, Math.round(merged.morningVocabTarget)))
        : defaults.morningVocabTarget,
    enableEveningQuiz:
      typeof merged.enableEveningQuiz === 'boolean'
        ? merged.enableEveningQuiz
        : defaults.enableEveningQuiz,
    eveningQuizTime: normalizeTimeHHMM(
      merged.eveningQuizTime,
      defaults.eveningQuizTime
    ),
    enableMemoryRescueAlerts:
      typeof merged.enableMemoryRescueAlerts === 'boolean'
        ? merged.enableMemoryRescueAlerts
        : defaults.enableMemoryRescueAlerts,
    memoryRescueThreshold:
      typeof merged.memoryRescueThreshold === 'number' &&
      Number.isFinite(merged.memoryRescueThreshold)
        ? Math.max(40, Math.min(95, Math.round(merged.memoryRescueThreshold)))
        : defaults.memoryRescueThreshold,
    lastMorningCompletedDate:
      typeof merged.lastMorningCompletedDate === 'string'
        ? merged.lastMorningCompletedDate
        : undefined,
    lastEveningCompletedDate:
      typeof merged.lastEveningCompletedDate === 'string'
        ? merged.lastEveningCompletedDate
        : undefined,
    lastDailyReportSentDate:
      typeof merged.lastDailyReportSentDate === 'string'
        ? merged.lastDailyReportSentDate
        : undefined,
    lastIdleReminderSentDate:
      typeof merged.lastIdleReminderSentDate === 'string'
        ? merged.lastIdleReminderSentDate
        : undefined,
    lastEveningNotifiedDate:
      typeof merged.lastEveningNotifiedDate === 'string'
        ? merged.lastEveningNotifiedDate
        : undefined,
    lastMemoryRescueNotifiedAt:
      typeof merged.lastMemoryRescueNotifiedAt === 'string'
        ? merged.lastMemoryRescueNotifiedAt
        : undefined,
  };
}

const VALID_CLOUD_SYNC_PROVIDERS = new Set<CloudSyncProvider>([
  'none',
  'webdav',
  'github_gist',
]);

function normalizeHydratedCloudSyncConfig(
  raw?: Partial<CloudSyncConfig>
): CloudSyncConfig {
  const defaults = createDefaultCloudSyncConfig();
  const merged = { ...defaults, ...(raw || {}) };
  const provider: CloudSyncProvider = VALID_CLOUD_SYNC_PROVIDERS.has(
    merged.provider as CloudSyncProvider
  )
    ? (merged.provider as CloudSyncProvider)
    : defaults.provider;

  return {
    provider,
    webdavUrl:
      typeof merged.webdavUrl === 'string' && merged.webdavUrl.trim().length > 0
        ? merged.webdavUrl.trim()
        : defaults.webdavUrl,
    webdavUsername:
      typeof merged.webdavUsername === 'string' ? merged.webdavUsername : '',
    webdavPassword:
      typeof merged.webdavPassword === 'string' ? merged.webdavPassword : '',
    webdavFilePath:
      typeof merged.webdavFilePath === 'string' && merged.webdavFilePath.trim().length > 0
        ? merged.webdavFilePath.trim()
        : defaults.webdavFilePath,
    githubToken:
      typeof merged.githubToken === 'string' ? merged.githubToken : '',
    gistId: typeof merged.gistId === 'string' ? merged.gistId.trim() : '',
    lastSyncAt:
      typeof merged.lastSyncAt === 'string' ? merged.lastSyncAt : undefined,
    lastSyncDirection:
      merged.lastSyncDirection === 'push' || merged.lastSyncDirection === 'pull'
        ? merged.lastSyncDirection
        : undefined,
    lastSyncStatus:
      merged.lastSyncStatus === 'ok' || merged.lastSyncStatus === 'error'
        ? merged.lastSyncStatus
        : undefined,
    lastSyncMessage:
      typeof merged.lastSyncMessage === 'string'
        ? merged.lastSyncMessage
        : undefined,
  };
}

function normalizeHydratedFullMockReports(
  raw: unknown,
  fallback: FullMockExamReport[]
): FullMockExamReport[] {
  if (!Array.isArray(raw)) return fallback;
  return raw
    .filter((entry): entry is FullMockExamReport => {
      if (!entry || typeof entry !== 'object') return false;
      const e = entry as Partial<FullMockExamReport>;
      return (
        typeof e.id === 'string' &&
        (e.subject === 'math2_150' || e.subject === 'english1_100') &&
        typeof e.title === 'string' &&
        typeof e.completedAt === 'string' &&
        typeof e.scaledScore === 'number' &&
        typeof e.maxScore === 'number' &&
        Array.isArray(e.sectionScores)
      );
    })
    .slice(0, 30);
}

export const LOCAL_STORAGE_KEY = 'qinghe_study_os_state_v3_kaoyan28';
export const CURRENT_SCHEMA_VERSION = 3;

const LEGACY_STORAGE_KEYS = [
  'qinghe_study_os_state_v2_kaoyan28',
  'qinghe_study_os_state_v1',
];

function hydrateState(raw: Partial<StudyAppState> | null | undefined): StudyAppState | null {
  if (!raw || !Array.isArray(raw.courses) || !Array.isArray(raw.nodes)) {
    return null;
  }
  // Reject legacy v1/v2 payloads so fresh v3 launch boots cleanly into the expanded
  // 28 Kaoyan Nanjing University Biology archive (38+ nodes, 250+ flashcards, 50+ formulas, 60-day heatmap).
  if (typeof raw.version !== 'number' || raw.version < CURRENT_SCHEMA_VERSION) {
    return null;
  }

  const seed = createSeedData();
  const validTheme = raw.theme === 'dark' || raw.theme === 'light' ? raw.theme : seed.theme;
  const validAmbient =
    raw.ambientSound === 'off' ||
    raw.ambientSound === 'rain' ||
    raw.ambientSound === 'library' ||
    raw.ambientSound === 'forest' ||
    raw.ambientSound === 'alpha'
      ? raw.ambientSound
      : seed.ambientSound;

  return {
    ...seed,
    ...raw,
    version: CURRENT_SCHEMA_VERSION,
    theme: validTheme,
    onboardingCompleted:
      typeof raw.onboardingCompleted === 'boolean'
        ? raw.onboardingCompleted
        : seed.onboardingCompleted,
    // Electron startup always cleans stale hosts block rules; never assume active on cold boot
    hostsBlockActive: false,
    studentProfile: {
      ...seed.studentProfile,
      ...(raw.studentProfile || {}),
    },
    supervision: {
      ...createDefaultSupervisionConfig(),
      ...(raw.supervision || {}),
      studyTitleWhitelist: Array.isArray(raw.supervision?.studyTitleWhitelist)
        ? raw.supervision.studyTitleWhitelist
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .map((item) => item.trim())
        : [...DEFAULT_STUDY_TITLE_WHITELIST],
    },
    aiConfig: normalizeHydratedAiConfig(raw.aiConfig),
    webhookConfig: normalizeHydratedWebhookConfig(raw.webhookConfig),
    webhookLogs: normalizeHydratedWebhookLogs(raw.webhookLogs),
    dailyContract: normalizeHydratedDailyContract(raw.dailyContract),
    cloudSyncConfig: normalizeHydratedCloudSyncConfig(raw.cloudSyncConfig),
    localVaultPath:
      typeof raw.localVaultPath === 'string' && raw.localVaultPath.trim().length > 0
        ? raw.localVaultPath.trim()
        : undefined,
    localVaultFiles: Array.isArray(raw.localVaultFiles)
      ? raw.localVaultFiles
      : undefined,
    localVaultSyncedAt:
      typeof raw.localVaultSyncedAt === 'string'
        ? raw.localVaultSyncedAt
        : undefined,
    lastAiAttribution:
      raw.lastAiAttribution && typeof raw.lastAiAttribution === 'object'
        ? raw.lastAiAttribution
        : undefined,
    focus: {
      ...createInitialFocusState(),
      ...(raw.focus || {}),
      // Never lock a user out on cold restart from stale persisted state
      examLockActive: false,
      examLockReason: null,
      isDistracted: false,
      distractionStreakSeconds: 0,
    },
    activeQuiz: raw.activeQuiz ?? null,
    examLockQuiz: null,
    courses: raw.courses,
    nodes: raw.nodes,
    tasks: Array.isArray(raw.tasks) ? raw.tasks : seed.tasks,
    questions: Array.isArray(raw.questions) ? raw.questions : seed.questions,
    mistakes: Array.isArray(raw.mistakes) ? raw.mistakes : seed.mistakes,
    examReports: Array.isArray(raw.examReports) ? raw.examReports : seed.examReports,
    fullMockReports: normalizeHydratedFullMockReports(
      raw.fullMockReports,
      seed.fullMockReports
    ),
    distractionLogs: Array.isArray(raw.distractionLogs)
      ? raw.distractionLogs
      : seed.distractionLogs,
    breakageLogs: Array.isArray(raw.breakageLogs)
      ? raw.breakageLogs
      : seed.breakageLogs,
    dailyStats: Array.isArray(raw.dailyStats) ? raw.dailyStats : seed.dailyStats,
    flashcards:
      Array.isArray(raw.flashcards) && raw.flashcards.length > 0
        ? raw.flashcards
        : seed.flashcards,
    formulas:
      Array.isArray(raw.formulas) && raw.formulas.length > 0
        ? raw.formulas
        : seed.formulas,
    longSentences:
      Array.isArray(raw.longSentences) && raw.longSentences.length > 0
        ? raw.longSentences
        : seed.longSentences,
    essayTemplates:
      Array.isArray(raw.essayTemplates) && raw.essayTemplates.length > 0
        ? raw.essayTemplates
        : seed.essayTemplates,
    dailyVocabGoal:
      typeof raw.dailyVocabGoal === 'number' && raw.dailyVocabGoal >= 5
        ? Math.min(200, Math.round(raw.dailyVocabGoal))
        : seed.dailyVocabGoal,
    vocabReviewedToday:
      typeof raw.vocabReviewedToday === 'number' && raw.vocabReviewedToday >= 0
        ? Math.round(raw.vocabReviewedToday)
        : seed.vocabReviewedToday,
    heatmapHistory:
      raw.heatmapHistory && typeof raw.heatmapHistory === 'object'
        ? { ...seed.heatmapHistory, ...raw.heatmapHistory }
        : seed.heatmapHistory,
    ambientSound: validAmbient,
    ambientVolume:
      typeof raw.ambientVolume === 'number' && Number.isFinite(raw.ambientVolume)
        ? Math.max(0, Math.min(1, raw.ambientVolume))
        : seed.ambientVolume,
    lastSyncedAt: raw.lastSyncedAt || new Date().toISOString(),
  };
}

/**
 * Strip heavy base64 images from archived answers if browser localStorage hits quota limits.
 */
function compactPayloadForQuota(state: StudyAppState): StudyAppState {
  const stripQuizImages = (quiz: StudyAppState['activeQuiz']) => {
    if (!quiz) return null;
    const cleanedAnswers = Object.fromEntries(
      Object.entries(quiz.answers || {}).map(([k, rec]) => [
        k,
        rec.imageDataUrl ? { ...rec, imageDataUrl: undefined } : rec,
      ])
    );
    return { ...quiz, answers: cleanedAnswers };
  };

  return {
    ...state,
    activeQuiz: stripQuizImages(state.activeQuiz),
    examLockQuiz: null,
    distractionLogs: state.distractionLogs.slice(0, 30),
    breakageLogs: state.breakageLogs.slice(0, 30),
    webhookLogs: state.webhookLogs.slice(0, 20),
    examReports: state.examReports.slice(0, 20),
    fullMockReports: state.fullMockReports.slice(0, 20),
    localVaultFiles: Array.isArray(state.localVaultFiles)
      ? state.localVaultFiles.slice(0, 200)
      : undefined,
  };
}

export async function loadPersistedState(): Promise<StudyAppState | null> {
  // 1) In Electron runtime, load directly from disk JSON via IPC
  if (desktopBridge.isElectron()) {
    try {
      const bridgeState = await desktopBridge.loadState();
      const hydrated = hydrateState(bridgeState);
      if (hydrated) return hydrated;
    } catch {
      // Fallback to localStorage below
    }
  }

  // 2) In Web/Browser runtime (or Electron fallback), load from v3 localStorage key
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<StudyAppState>;
      return hydrateState(parsed);
    }
  } catch {
    return null;
  }

  return null;
}

export async function savePersistedState(state: StudyAppState): Promise<void> {
  const payload: StudyAppState = {
    ...state,
    version: CURRENT_SCHEMA_VERSION,
    lastSyncedAt: new Date().toISOString(),
  };

  if (desktopBridge.isElectron()) {
    try {
      await desktopBridge.saveState(payload);
      return;
    } catch {
      // Fall through to localStorage fallback
    }
  }

  if (typeof window === 'undefined' || !window.localStorage) return;

  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Handle QuotaExceededError cleanly by compacting transient images/logs and clearing legacy keys
    try {
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        window.localStorage.removeItem(legacyKey);
      }
      const compacted = compactPayloadForQuota(payload);
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(compacted));
    } catch {
      // Ignore quota issues in restricted private browsing environments
    }
  }
}

export function exportStateToJson(state: StudyAppState): string {
  return JSON.stringify(
    {
      ...state,
      version: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      app: 'QingHe StudyOS v3 (28 Kaoyan NJU Biology)',
    },
    null,
    2
  );
}

export function parseImportedStateJson(raw: string): {
  ok: boolean;
  state?: StudyAppState;
  error?: string;
} {
  try {
    const parsed = JSON.parse(raw) as Partial<StudyAppState>;
    if (!parsed || !Array.isArray(parsed.courses) || !Array.isArray(parsed.nodes)) {
      return {
        ok: false,
        error: 'JSON 结构无效：缺少 courses 或 nodes 学习数据字段。',
      };
    }
    const normalized: Partial<StudyAppState> = {
      ...parsed,
      version: Math.max(CURRENT_SCHEMA_VERSION, Number(parsed.version) || CURRENT_SCHEMA_VERSION),
    };
    const hydrated = hydrateState(normalized);
    if (!hydrated) {
      return {
        ok: false,
        error: 'JSON 结构无效：无法解析课程与知识点档案。',
      };
    }
    return { ok: true, state: hydrated };
  } catch (err) {
    return {
      ok: false,
      error: `JSON 解析失败：${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export function clearPersistedState(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY);
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        window.localStorage.removeItem(legacyKey);
      }
    }
  } catch {
    // Ignore
  }
}
