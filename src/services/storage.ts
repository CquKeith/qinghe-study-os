import {
  OFFICIAL_CATALOG_REVISION,
  createDefaultAiConfig,
  createDefaultCloudSyncConfig,
  createDefaultDailyContractConfig,
  createDefaultSupervisionConfig,
  createDefaultWebhookConfig,
  createFreshFormalStudyState,
  createInitialFocusState,
  getOfficialCatalogResources,
} from '../data/seedData';
import {
  DEFAULT_STUDY_TITLE_WHITELIST,
  type AiConfig,
  type AiConnectionStatus,
  type BotanicalSpecies,
  type CloudSyncConfig,
  type CloudSyncProvider,
  type DailyContractConfig,
  type DashboardMode,
  type FullMockDraft,
  type FullMockExamReport,
  type FullMockSubject,
  type GreenhouseViewMode,
  type InterviewSessionRecord,
  type InterviewTrackId,
  type ProfileMode,
  type Question,
  type StudyAppState,
  type WebhookConfig,
  type WebhookDeliveryLog,
  type WebhookEventType,
  type WebhookProvider,
} from '../types';
import {
  DEFAULT_GEMINI_BASE_URL,
  enrichDiscoveredGeminiModels,
  normalizeGeminiBaseUrl,
} from './aiAgent';
import { desktopBridge } from './desktopBridge';
import { formatDateKey, getVocabReviewedForDate } from './planner';
import {
  CURRENT_SCHEMA_VERSION,
  MIN_MIGRATABLE_SCHEMA_VERSION,
  isSupportedStateVersion,
  isValidStudyAppStateObject,
} from './studyArchive';
import {
  clearIdbStores,
  deleteStateFromIdb,
  estimateUtf8ByteLength,
  getLocalDateKey,
  isIndexedDbAvailable,
  listIdbRollingBackups,
  loadIdbRollingBackup,
  parseRollingBackupIdentifier,
  readStateFromIdb,
  upsertIdbRollingBackup,
  writeStateToIdb,
} from './idbStorage';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const memoryFallbackStorageMap = new Map<string, string>();
const memoryFallbackStorage: StorageLike = {
  getItem: (key) => memoryFallbackStorageMap.get(key) ?? null,
  setItem: (key, value) => {
    memoryFallbackStorageMap.set(key, value);
  },
  removeItem: (key) => {
    memoryFallbackStorageMap.delete(key);
  },
};

function resolveStorage(override?: StorageLike): StorageLike {
  if (override) return override;
  if (typeof window !== 'undefined') {
    return window.localStorage;
  }
  return memoryFallbackStorage;
}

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
  const rawFallbackModel =
    typeof merged.geminiFallbackModel === 'string'
      ? merged.geminiFallbackModel.trim()
      : '';
  const normalizedGeminiFallbackModel =
    rawFallbackModel &&
    !RETIRED_GEMINI_MODELS.has(rawFallbackModel.toLowerCase()) &&
    rawFallbackModel.toLowerCase() !== normalizedGeminiModel.toLowerCase()
      ? rawFallbackModel
      : '';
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
    // Upgraded from legacy archive without connectionStatus: never claim connected until verified
    connectionStatus = 'untested';
  }

  const filteredDiscovered = Array.isArray(merged.discoveredModels)
    ? merged.discoveredModels.filter(
        (m) => m && typeof m.id === 'string' && m.id.trim().length > 0
      )
    : undefined;

  return {
    ...merged,
    geminiModel: normalizedGeminiModel,
    geminiFallbackModel: normalizedGeminiFallbackModel,
    geminiBaseUrl: normalizedGeminiBaseUrl,
    connectionStatus,
    lastTestedAt:
      typeof merged.lastTestedAt === 'string' ? merged.lastTestedAt : undefined,
    lastTestMessage:
      typeof merged.lastTestMessage === 'string' ? merged.lastTestMessage : undefined,
    discoveredModels:
      filteredDiscovered && filteredDiscovered.length > 0
        ? merged.provider === 'openai_compatible'
          ? filteredDiscovered
          : enrichDiscoveredGeminiModels(filteredDiscovered)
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

const VALID_FULL_MOCK_SUBJECTS = new Set<FullMockSubject>([
  'math2_150',
  'english1_100',
  'politics_100',
  'nju_bio_150',
]);

function hydrateMockDraft(draft: FullMockDraft | undefined, profileMode: ProfileMode) {
  if (!draft || draft.profileMode !== profileMode) return;
  const { paper, answers, images, flaggedIds, clock, currentIdx } = draft;
  if (
    !paper?.id || !VALID_FULL_MOCK_SUBJECTS.has(paper.subject) ||
    typeof paper.title !== 'string' || !Number.isFinite(paper.durationMinutes) || paper.durationMinutes <= 0 ||
    !Array.isArray(paper.questions) || !Number.isInteger(currentIdx) ||
    currentIdx < 0 || currentIdx >= paper.questions.length ||
    !paper.questions.every((q) => q?.id && typeof q.prompt === 'string') ||
    !Array.isArray(paper.sections) || !paper.sections.every((s) => Array.isArray(s?.questionIds)) ||
    !clock || typeof clock !== 'object' || !Number.isFinite('pausedMs' in clock ? clock.pausedMs : clock.deadline) ||
    !Array.isArray(flaggedIds) || !answers || typeof answers !== 'object' || !images || typeof images !== 'object'
  ) return;
  const ids = new Set(paper.questions.map((q) => q.id));
  if (
    !flaggedIds.every((id) => ids.has(id)) ||
    !Object.entries(answers).every(([id, value]) => ids.has(id) && (typeof value === 'string' ||
      (Array.isArray(value) && value.every((v) => typeof v === 'string')))) ||
    !Object.entries(images).every(([id, image]) => ids.has(id) && typeof image?.fileName === 'string' &&
      typeof image.dataUrl === 'string' && image.dataUrl.startsWith('data:image/'))
  ) return;
  return draft;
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
        VALID_FULL_MOCK_SUBJECTS.has(e.subject as FullMockSubject) &&
        typeof e.title === 'string' &&
        typeof e.completedAt === 'string' &&
        typeof e.scaledScore === 'number' &&
        typeof e.maxScore === 'number' &&
        Array.isArray(e.sectionScores)
      );
    })
    .slice(0, 30);
}

const VALID_INTERVIEW_TRACK_IDS = new Set<InterviewTrackId>([
  'en_intro',
  'nature_abstract',
  'agronomy_pressure',
]);

function normalizeHydratedInterviewRecords(
  raw: unknown
): InterviewSessionRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is InterviewSessionRecord => {
      if (!entry || typeof entry !== 'object') return false;
      const e = entry as Partial<InterviewSessionRecord>;
      return (
        typeof e.id === 'string' &&
        e.id.trim().length > 0 &&
        VALID_INTERVIEW_TRACK_IDS.has(e.trackId as InterviewTrackId) &&
        typeof e.trackTitle === 'string' &&
        typeof e.createdAt === 'string' &&
        Array.isArray(e.turns) &&
        Boolean(e.scorecard) &&
        typeof e.scorecard === 'object' &&
        typeof e.scorecard.overallScore === 'number'
      );
    })
    .slice(0, 50);
}

export const LOCAL_STORAGE_KEY = 'qinghe_study_os_state_v4_kaoyan28';
export const LEGACY_V3_STORAGE_KEY = 'qinghe_study_os_state_v3_kaoyan28';
export const LOCAL_META_POINTER_KEY = 'qinghe_study_os_meta_v4';
export const PRE_SWITCH_BACKUP_KEY = 'qinghe_study_os_pre_switch_backup_v4';
export { CURRENT_SCHEMA_VERSION };
/** Best-effort localStorage mirror ceiling (3.5 MiB) to avoid 5MB browser quota overflow */
export const LOCAL_STORAGE_MIRROR_LIMIT_BYTES = Math.floor(3.5 * 1024 * 1024);

const LEGACY_WEB_ROLLING_BACKUPS_KEY = 'qinghe_rolling_backups_v1';

export interface LocalStorageMetaPointer {
  __qhIdbPointer: true;
  storage: 'idb';
  version: number;
  theme: StudyAppState['theme'];
  profileMode: ProfileMode;
  lastSyncedAt: string;
  sizeBytes: number;
}

const LEGACY_UNMIGRATABLE_KEYS = [
  'qinghe_study_os_state_v2_kaoyan28',
  'qinghe_study_os_state_v1',
];

function normalizePromptSignature(prompt: string): string {
  return (prompt || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

let cachedCatalogFingerprints: {
  courseIds: Set<string>;
  nodeIds: Set<string>;
  nodeDefaultNotes: Map<string, string>;
  flashcardIds: Set<string>;
} | null = null;

function getOfficialCatalogFingerprints() {
  if (cachedCatalogFingerprints) return cachedCatalogFingerprints;
  const catalog = getOfficialCatalogResources();
  cachedCatalogFingerprints = {
    courseIds: new Set(catalog.courses.map((c) => c.id)),
    nodeIds: new Set(catalog.nodes.map((n) => n.id)),
    nodeDefaultNotes: new Map(
      catalog.nodes.map((n) => [n.id, (n.notes || '').trim()])
    ),
    flashcardIds: new Set(catalog.flashcards.map((c) => c.id)),
  };
  return cachedCatalogFingerprints;
}

/**
 * Checks whether a study state contains any meaningful user progress or customization
 * (completed tasks, focus minutes, mistakes, exam/mock reports, reviewed flashcards/nodes,
 * custom courses/notes/questions, or non-zero heatmap days).
 * Guaranteed to return `false` for a brand-new `createFreshFormalStudyState()`.
 */
export function hasMeaningfulUserProgress(state: StudyAppState): boolean {
  if (!state) return false;

  if (state.activeQuiz || state.fullMockDraft || state.examLockQuiz || state.installedArsenalPacks?.length) return true;
  if ((state.studentProfile?.streakDays ?? 0) > 0) return true;
  if ((state.vocabReviewedToday ?? 0) > 0) return true;
  if (Array.isArray(state.mistakes) && state.mistakes.length > 0) return true;
  if (Array.isArray(state.examReports) && state.examReports.length > 0) return true;
  if (Array.isArray(state.fullMockReports) && state.fullMockReports.length > 0) return true;
  if (Array.isArray(state.interviewRecords) && state.interviewRecords.length > 0) return true;
  if (Array.isArray(state.distractionLogs) && state.distractionLogs.length > 0) return true;
  if (Array.isArray(state.breakageLogs) && state.breakageLogs.length > 0) return true;

  if (
    Array.isArray(state.tasks) &&
    state.tasks.some((t) => t.status === 'completed' || (t.actualMinutes ?? 0) > 0)
  ) {
    return true;
  }

  if (
    Array.isArray(state.dailyStats) &&
    state.dailyStats.some(
      (d) =>
        (d.focusMinutes ?? 0) > 0 ||
        (d.tasksCompleted ?? 0) > 0 ||
        d.quizAvgScore !== null
    )
  ) {
    return true;
  }

  if (state.heatmapHistory && typeof state.heatmapHistory === 'object') {
    for (const entry of Object.values(state.heatmapHistory)) {
      if (
        entry &&
        ((entry.focusMinutes ?? 0) > 0 ||
          (entry.tasksDone ?? 0) > 0 ||
          (entry.quizzesDone ?? 0) > 0 ||
          (entry.vocabDone ?? 0) > 0 ||
          (entry.breakages ?? 0) > 0)
      ) {
        return true;
      }
    }
  }

  const fp = getOfficialCatalogFingerprints();

  if (
    Array.isArray(state.courses) &&
    state.courses.some((c) => !fp.courseIds.has(c.id))
  ) {
    return true;
  }

  if (
    Array.isArray(state.nodes) &&
    state.nodes.some((n) => {
      if (!fp.nodeIds.has(n.id)) return true;
      if ((n.mastery ?? 0) > 0) return true;
      if (
        n.fsrs &&
        ((n.fsrs.reps ?? 0) > 0 ||
          (n.fsrs.lapses ?? 0) > 0 ||
          n.fsrs.state !== 'new' ||
          Boolean(n.fsrs.lastReviewedAt))
      ) {
        return true;
      }
      const defaultNotes = fp.nodeDefaultNotes.get(n.id) ?? '';
      if ((n.notes || '').trim() !== defaultNotes) return true;
      return false;
    })
  ) {
    return true;
  }

  if (
    Array.isArray(state.flashcards) &&
    state.flashcards.some(
      (c) =>
        !fp.flashcardIds.has(c.id) ||
        c.deck === 'custom' ||
        (c.fsrs &&
          ((c.fsrs.reps ?? 0) > 0 ||
            (c.fsrs.lapses ?? 0) > 0 ||
            c.fsrs.state !== 'new' ||
            Boolean(c.fsrs.lastReviewedAt)))
    )
  ) {
    return true;
  }

  if (
    Array.isArray(state.questions) &&
    state.questions.some(
      (q) =>
        q.addedByUser === true ||
        q.source === 'imported' ||
        q.source === 'ai_generated' ||
        q.source === 'mistake_variant'
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Safely infers `profileMode` for legacy v3 states that predate v4.
 * NEVER wipes any user records regardless of inferred mode.
 */
function inferLegacyProfileMode(raw: Partial<StudyAppState>): ProfileMode {
  if (raw.profileMode === 'formal' || raw.profileMode === 'demo') {
    return raw.profileMode;
  }

  const fp = getOfficialCatalogFingerprints();
  const hasCustomCourse =
    Array.isArray(raw.courses) && raw.courses.some((c) => !fp.courseIds.has(c.id));
  const hasCustomFlashcard =
    Array.isArray(raw.flashcards) &&
    raw.flashcards.some((c) => !fp.flashcardIds.has(c.id) || c.deck === 'custom');
  const hasCustomMistake =
    Array.isArray(raw.mistakes) &&
    raw.mistakes.some((m) => !m.id.startsWith('mistake-seed-'));
  const hasEditedNodeNotes =
    Array.isArray(raw.nodes) &&
    raw.nodes.some(
      (n) =>
        !fp.nodeIds.has(n.id) ||
        (n.notes || '').trim() !== (fp.nodeDefaultNotes.get(n.id) ?? '')
    );
  const hasUserQuestions =
    Array.isArray(raw.questions) &&
    raw.questions.some(
      (q) =>
        q.addedByUser === true ||
        q.source === 'imported' ||
        q.source === 'ai_generated' ||
        q.source === 'mistake_variant'
    );

  // If the user has customized anything or already completed onboarding, classify as 'formal'
  if (
    raw.onboardingCompleted === true ||
    hasCustomCourse ||
    hasCustomFlashcard ||
    hasCustomMistake ||
    hasEditedNodeNotes ||
    hasUserQuestions
  ) {
    return 'formal';
  }

  // Only classify as 'demo' when an untouched legacy v3 pre-onboarding seed is clearly detected
  const hasLegacySeedMistake =
    Array.isArray(raw.mistakes) &&
    raw.mistakes.some((m) => m.id === 'mistake-seed-1');
  const hasLegacySeedMock =
    Array.isArray(raw.fullMockReports) &&
    raw.fullMockReports.some((r) => r.id === 'fmock-seed-1');

  if (raw.onboardingCompleted === false && hasLegacySeedMistake && hasLegacySeedMock) {
    return 'demo';
  }

  return 'formal';
}

function appendMissingById<T extends { id: string }>(
  existing: T[],
  official: T[]
): T[] {
  const seen = new Set(existing.map((item) => item.id));
  const additions = official.filter((item) => !seen.has(item.id));
  return additions.length > 0 ? [...existing, ...additions] : existing;
}

function appendMissingQuestions(
  existing: Question[],
  official: Question[]
): Question[] {
  const seenIds = new Set(existing.map((q) => q.id));
  const seenPrompts = new Set(existing.map((q) => normalizePromptSignature(q.prompt)));
  const additions: Question[] = [];
  for (const q of official) {
    if (seenIds.has(q.id)) continue;
    const promptKey = normalizePromptSignature(q.prompt);
    if (promptKey && seenPrompts.has(promptKey)) continue;
    seenIds.add(q.id);
    if (promptKey) seenPrompts.add(promptKey);
    additions.push(q);
  }
  return additions.length > 0 ? [...existing, ...additions] : existing;
}

/**
 * Non-destructive v3 -> v4 migration & hydration guard.
 * - Preserves 100% of existing user progress, edits, custom courses/notes/cards,
 *   mistakes, exam/mock reports, heatmap, stats, AI keys, webhook & cloud configs.
 * - Appends any newly added official catalog resources (nodes, questions, flashcards,
 *   formulas, long sentences, essay templates) whose IDs are missing without modifying
 *   any existing user items.
 */
export function migrateAndHydrateState(
  raw: Partial<StudyAppState> | null | undefined
): StudyAppState | null {
  if (!raw || !Array.isArray(raw.courses) || !Array.isArray(raw.nodes)) {
    return null;
  }

  if (typeof raw.version !== 'number' || raw.version < MIN_MIGRATABLE_SCHEMA_VERSION ||
      raw.version > CURRENT_SCHEMA_VERSION) {
    return null;
  }

  const baseFormal = createFreshFormalStudyState();
  const officialCatalog = getOfficialCatalogResources();
  const profileMode = inferLegacyProfileMode(raw);

  const validTheme =
    raw.theme === 'dark' || raw.theme === 'light' ? raw.theme : baseFormal.theme;
  const validDashboardMode: DashboardMode =
    raw.dashboardMode === 'focus_first' || raw.dashboardMode === 'full'
      ? raw.dashboardMode
      : 'full';
  const validUiDensityMode: 'clean' | 'pro' =
    raw.uiDensityMode === 'clean' ? 'clean' : 'pro';
  const validBotanicalSpecies: BotanicalSpecies =
    raw.botanicalSpecies === 'rice' ? 'rice' : 'arabidopsis';
  const validRender3dEnabled =
    typeof raw.render3dEnabled === 'boolean' ? raw.render3dEnabled : true;
  const validGreenhouseViewMode: GreenhouseViewMode =
    raw.greenhouseViewMode === '3d' ? '3d' : '2d';
  const validAmbient =
    raw.ambientSound === 'off' ||
    raw.ambientSound === 'rain' ||
    raw.ambientSound === 'library' ||
    raw.ambientSound === 'forest' ||
    raw.ambientSound === 'alpha'
      ? raw.ambientSound
      : baseFormal.ambientSound;

  const existingCourseIds = new Set(raw.courses.map((c) => c.id));

  // Non-destructive catalog merge: append only missing official IDs for courses the user still keeps
  const eligibleOfficialNodes = officialCatalog.nodes.filter((n) =>
    existingCourseIds.has(n.courseId)
  );
  const mergedNodes = appendMissingById(raw.nodes, eligibleOfficialNodes);

  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
  const eligibleOfficialQuestions = officialCatalog.questions.filter((q) =>
    existingCourseIds.has(q.courseId)
  );
  const mergedQuestions =
    rawQuestions.length > 0
      ? appendMissingQuestions(rawQuestions, eligibleOfficialQuestions)
      : officialCatalog.questions;

  const rawFlashcards = Array.isArray(raw.flashcards) ? raw.flashcards : [];
  const eligibleOfficialFlashcards = officialCatalog.flashcards.filter((c) =>
    existingCourseIds.has(c.courseId)
  );
  const mergedFlashcards =
    rawFlashcards.length > 0
      ? appendMissingById(rawFlashcards, eligibleOfficialFlashcards)
      : officialCatalog.flashcards;

  const mergedFormulas =
    Array.isArray(raw.formulas) && raw.formulas.length > 0
      ? appendMissingById(raw.formulas, officialCatalog.formulas)
      : officialCatalog.formulas;

  const mergedLongSentences =
    Array.isArray(raw.longSentences) && raw.longSentences.length > 0
      ? appendMissingById(raw.longSentences, officialCatalog.longSentences)
      : officialCatalog.longSentences;

  const mergedEssayTemplates =
    Array.isArray(raw.essayTemplates) && raw.essayTemplates.length > 0
      ? appendMissingById(raw.essayTemplates, officialCatalog.essayTemplates)
      : officialCatalog.essayTemplates;

  return {
    ...baseFormal,
    ...raw,
    version: CURRENT_SCHEMA_VERSION,
    profileMode,
    catalogRevision: OFFICIAL_CATALOG_REVISION,
    theme: validTheme,
    dashboardMode: validDashboardMode,
    uiDensityMode: validUiDensityMode,
    botanicalSpecies: validBotanicalSpecies,
    render3dEnabled: validRender3dEnabled,
    greenhouseViewMode: validGreenhouseViewMode,
    onboardingCompleted:
      typeof raw.onboardingCompleted === 'boolean'
        ? raw.onboardingCompleted
        : baseFormal.onboardingCompleted,
    // Electron startup always cleans stale hosts block rules; never assume active on cold boot
    hostsBlockActive: false,
    studentProfile: {
      ...baseFormal.studentProfile,
      ...(raw.studentProfile || {}),
    },
    supervision: {
      ...createDefaultSupervisionConfig(),
      ...(raw.supervision || {}),
      idlePauseMinutes:
        typeof raw.supervision?.idlePauseMinutes === 'number' &&
        Number.isFinite(raw.supervision.idlePauseMinutes) &&
        raw.supervision.idlePauseMinutes >= 0
          ? Math.min(120, Math.round(raw.supervision.idlePauseMinutes))
          : 5,
      multiMonitorLockMask:
        typeof raw.supervision?.multiMonitorLockMask === 'boolean'
          ? raw.supervision.multiMonitorLockMask
          : true,
      whitelistOnlyDuringFocus:
        typeof raw.supervision?.whitelistOnlyDuringFocus === 'boolean'
          ? raw.supervision.whitelistOnlyDuringFocus
          : false,
      minimizeToTray:
        typeof raw.supervision?.minimizeToTray === 'boolean'
          ? raw.supervision.minimizeToTray
          : true,
      eyeCareReminderEnabled:
        typeof raw.supervision?.eyeCareReminderEnabled === 'boolean'
          ? raw.supervision.eyeCareReminderEnabled
          : true,
      snipCaptureShortcut:
        typeof raw.supervision?.snipCaptureShortcut === 'string' &&
        raw.supervision.snipCaptureShortcut.trim().length > 0
          ? raw.supervision.snipCaptureShortcut.trim()
          : 'Alt+Shift+Q',
      studyTitleWhitelist: Array.isArray(raw.supervision?.studyTitleWhitelist)
        ? raw.supervision.studyTitleWhitelist
            .filter(
              (item): item is string =>
                typeof item === 'string' && item.trim().length > 0
            )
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
    installedArsenalPacks: Array.isArray(raw.installedArsenalPacks)
      ? Array.from(
          new Set(
            raw.installedArsenalPacks
              .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
              .map((id) => id.trim())
          )
        )
      : [],
    interviewRecords: normalizeHydratedInterviewRecords(raw.interviewRecords),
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
    activeQuiz: raw.activeQuiz?.status === 'grading'
      ? { ...raw.activeQuiz, status: 'in_progress' }
      : raw.activeQuiz ?? null,
    fullMockDraft: hydrateMockDraft(raw.fullMockDraft, profileMode),
    examLockQuiz: null,
    courses: raw.courses,
    nodes: mergedNodes,
    tasks: Array.isArray(raw.tasks) ? raw.tasks : baseFormal.tasks,
    questions: mergedQuestions,
    mistakes: Array.isArray(raw.mistakes) ? raw.mistakes : [],
    examReports: Array.isArray(raw.examReports) ? raw.examReports : [],
    fullMockReports: normalizeHydratedFullMockReports(raw.fullMockReports, []),
    distractionLogs: Array.isArray(raw.distractionLogs) ? raw.distractionLogs : [],
    breakageLogs: Array.isArray(raw.breakageLogs) ? raw.breakageLogs : [],
    dailyStats: Array.isArray(raw.dailyStats) ? raw.dailyStats : [],
    flashcards: mergedFlashcards,
    formulas: mergedFormulas,
    longSentences: mergedLongSentences,
    essayTemplates: mergedEssayTemplates,
    dailyVocabGoal:
      typeof raw.dailyVocabGoal === 'number' && raw.dailyVocabGoal >= 5
        ? Math.min(200, Math.round(raw.dailyVocabGoal))
        : baseFormal.dailyVocabGoal,
    vocabReviewedToday:
      typeof raw.vocabReviewedToday === 'number' && raw.vocabReviewedToday >= 0
        ? Math.round(raw.vocabReviewedToday)
        : 0,
    // Strictly preserve user's exact heatmap without injecting demo dates
    heatmapHistory:
      raw.heatmapHistory && typeof raw.heatmapHistory === 'object'
        ? { ...raw.heatmapHistory }
        : {},
    ambientSound: validAmbient,
    ambientVolume:
      typeof raw.ambientVolume === 'number' && Number.isFinite(raw.ambientVolume)
        ? Math.max(0, Math.min(1, raw.ambientVolume))
        : baseFormal.ambientVolume,
    lastSyncedAt: raw.lastSyncedAt || new Date().toISOString(),
  };
}

// ============================================================================
// Pre-Switch Safety Snapshot Helpers (Formal Archive Protection)
// ============================================================================

interface PreSwitchBackupEnvelope {
  savedAt: string;
  version: number;
  state: StudyAppState;
}

export function savePreSwitchBackup(
  state: StudyAppState,
  storageOverride?: StorageLike
): boolean {
  try {
    const store = resolveStorage(storageOverride);
    const envelope: PreSwitchBackupEnvelope = {
      savedAt: new Date().toISOString(),
      version: CURRENT_SCHEMA_VERSION,
      state: { ...state, version: CURRENT_SCHEMA_VERSION, profileMode: 'formal' },
    };
    // A truncated snapshot must never authorize replacing the live profile.
    store.setItem(PRE_SWITCH_BACKUP_KEY, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}

export function readPreSwitchSnapshot(
  storageOverride?: StorageLike
): { state: StudyAppState; clearIfUnchanged: () => void } | null {
  try {
    const store = resolveStorage(storageOverride);
    const raw = store.getItem(PRE_SWITCH_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as
      | Partial<PreSwitchBackupEnvelope>
      | Partial<StudyAppState>;
    const candidate =
      parsed &&
      typeof parsed === 'object' &&
      'state' in parsed &&
      parsed.state &&
      typeof parsed.state === 'object'
        ? (parsed.state as Partial<StudyAppState>)
        : (parsed as Partial<StudyAppState>);
    const hydrated = hydrateStoredState({
      ...candidate,
      profileMode: 'formal',
    });
    return {
      state: hydrated,
      clearIfUnchanged: () => {
        try {
          if (store.getItem(PRE_SWITCH_BACKUP_KEY) === raw) clearPreSwitchBackup(store);
        } catch {
          // Retain the snapshot if we cannot verify its identity after saving.
        }
      },
    };
  } catch {
    return null;
  }
}

export function loadPreSwitchBackup(storageOverride?: StorageLike): StudyAppState | null {
  return readPreSwitchSnapshot(storageOverride)?.state ?? null;
}

export function hasPreSwitchBackup(storageOverride?: StorageLike): boolean {
  return loadPreSwitchBackup(storageOverride) !== null;
}

export function clearPreSwitchBackup(storageOverride?: StorageLike): void {
  try {
    const store = resolveStorage(storageOverride);
    store.removeItem(PRE_SWITCH_BACKUP_KEY);
  } catch {
    // Ignore
  }
}

// ============================================================================
// Primary Persistence API
// - Electron: native local JSON file (`qinghe-study-state.json`) via IPC
// - Web: native IndexedDB (`qinghe_study_os_idb_v1`) primary + 7-day rolling
//   backups (`backups` store) + best-effort <3.5MB localStorage mirror &
//   lightweight theme/profile pointer for index.html first-paint anti-flicker
// ============================================================================

function getBrowserLocalStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore SecurityError in restricted storage environments
  }
  return null;
}

function buildLocalMetaPointer(
  state: StudyAppState,
  sizeBytes: number
): LocalStorageMetaPointer {
  return {
    __qhIdbPointer: true,
    storage: 'idb',
    version: CURRENT_SCHEMA_VERSION,
    theme: state.theme === 'dark' ? 'dark' : 'light',
    profileMode: state.profileMode === 'demo' ? 'demo' : 'formal',
    lastSyncedAt: state.lastSyncedAt || new Date().toISOString(),
    sizeBytes,
  };
}

function writeLightweightMetaPointer(
  store: StorageLike,
  state: StudyAppState,
  sizeBytes: number,
  options?: { updatePrimaryKey?: boolean }
): void {
  const pointerJson = JSON.stringify(buildLocalMetaPointer(state, sizeBytes));
  try {
    store.setItem(LOCAL_META_POINTER_KEY, pointerJson);
  } catch {
    // Gracefully swallow QuotaExceededError
  }
  if (options?.updatePrimaryKey) {
    try {
      store.setItem(LOCAL_STORAGE_KEY, pointerJson);
    } catch {
      // Gracefully swallow QuotaExceededError
    }
  }
}

function syncAntiFlickerPointerOnLoad(state: StudyAppState): void {
  const store = getBrowserLocalStorage();
  if (!store) return;

  try {
    const existingPrimaryRaw = store.getItem(LOCAL_STORAGE_KEY);
    let shouldUpdatePrimary = !existingPrimaryRaw;
    if (existingPrimaryRaw) {
      try {
        const parsed = JSON.parse(existingPrimaryRaw) as Partial<LocalStorageMetaPointer> & {
          theme?: string;
        };
        if (parsed && parsed.__qhIdbPointer) {
          shouldUpdatePrimary = parsed.theme !== state.theme;
        } else if (parsed && parsed.theme !== state.theme) {
          // Ensure index.html anti-flicker script never reads a stale theme
          shouldUpdatePrimary = true;
        }
      } catch {
        shouldUpdatePrimary = true;
      }
    }
    writeLightweightMetaPointer(store, state, 0, {
      updatePrimaryKey: shouldUpdatePrimary,
    });
  } catch {
    // Ignore storage restriction
  }
}

export function hydrateStoredState(raw: Partial<StudyAppState>): StudyAppState {
  if (!isSupportedStateVersion(raw?.version)) {
    throw new Error('学习档案版本缺失或当前版本不支持。');
  }
  if (!isValidStudyAppStateObject(raw)) {
    throw new Error('学习档案缺少有效的个人资料、课程、知识点、任务或题库。');
  }
  const hydrated = migrateAndHydrateState(raw);
  if (!hydrated) throw new Error('学习档案结构无效。');
  hydrated.vocabReviewedToday = getVocabReviewedForDate(hydrated, formatDateKey());
  return hydrated;
}

function readLegacyLocalStorageState(store: StorageLike): StudyAppState | null {
  // A damaged v4 archive or a dangling IDB pointer cannot be superseded by an older v3.
  const raw = store.getItem(LOCAL_STORAGE_KEY) ?? store.getItem(LEGACY_V3_STORAGE_KEY);
  if (raw === null) return null;
  let parsed: Partial<StudyAppState> & { __qhIdbPointer?: boolean };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('本地学习档案 JSON 已损坏。');
  }
  if (parsed?.__qhIdbPointer) {
    throw new Error('未找到本地索引指向的 IndexedDB 学习档案。');
  }
  return hydrateStoredState(parsed);
}

export async function loadPersistedState(): Promise<StudyAppState | null> {
  // 1) In Electron runtime, load directly from disk JSON (`qinghe-study-state.json`) via IPC
  if (desktopBridge.isElectron()) {
    const bridgeState = await desktopBridge.loadState();
    if (bridgeState !== null) return hydrateStoredState(bridgeState);
  }

  // 2) In Web/Browser runtime, prioritize native IndexedDB (`qinghe_study_os_idb_v1`)
  const idbAvailable = isIndexedDbAvailable({ throwOnAccessError: true });
  if (idbAvailable) {
    const idbRaw = await readStateFromIdb();
    if (idbRaw !== null) {
      const hydratedIdb = hydrateStoredState(idbRaw);
      syncAntiFlickerPointerOnLoad(hydratedIdb);
      return hydratedIdb;
    }
  }

  // 3) IDB confirmed empty or unsupported: only now consider legacy v4/v3 archives.
  const store = getBrowserLocalStorage();
  if (!store) throw new Error('无法访问浏览器本地存储。');

  const migratedFromLocal = readLegacyLocalStorageState(store);
  if (!migratedFromLocal) return null;

  if (idbAvailable) {
    try {
      const wroteIdb = await writeStateToIdb(migratedFromLocal);
      if (wroteIdb) {
        let sizeBytes = 0;
        try {
          sizeBytes = estimateUtf8ByteLength(JSON.stringify(migratedFromLocal));
        } catch {
          sizeBytes = 0;
        }
        await upsertIdbRollingBackup(migratedFromLocal, {
          precomputedSizeBytes: sizeBytes > 0 ? sizeBytes : undefined,
        }).catch(() => null);
        writeLightweightMetaPointer(store, migratedFromLocal, sizeBytes, {
          updatePrimaryKey: sizeBytes >= LOCAL_STORAGE_MIRROR_LIMIT_BYTES,
        });
      }
    } catch {
      // Return hydrated state even if IDB migration write fails
    }
  }

  return migratedFromLocal;
}

export async function savePersistedState(state: StudyAppState): Promise<void> {
  await trySavePersistedState(state);
}

/** Only the store read first at the next launch can confirm a successful save. */
export async function trySavePersistedState(state: StudyAppState): Promise<boolean> {
  const now = new Date();
  const payload: StudyAppState = {
    ...state,
    version: CURRENT_SCHEMA_VERSION,
    catalogRevision: state.catalogRevision ?? OFFICIAL_CATALOG_REVISION,
    vocabReviewedToday: getVocabReviewedForDate(state, formatDateKey(now)),
    lastSyncedAt: now.toISOString(),
  };

  try {
    if (desktopBridge.isElectron()) {
      return (await desktopBridge.saveState(payload)).ok === true;
    }

    const serialized = JSON.stringify(payload);
    const store = getBrowserLocalStorage();
    if (!isIndexedDbAvailable({ throwOnAccessError: true })) {
      if (!store) return false;
      store.setItem(LOCAL_STORAGE_KEY, serialized);
      return true;
    }

    if (!(await writeStateToIdb(payload))) return false;
    const sizeBytes = estimateUtf8ByteLength(serialized);
    await upsertIdbRollingBackup(payload, { precomputedSizeBytes: sizeBytes }).catch(() => null);

    // A pointer is safe only after the lossless IndexedDB transaction has committed.
    if (store) {
      let mirrored = false;
      if (sizeBytes < LOCAL_STORAGE_MIRROR_LIMIT_BYTES) {
        try {
          store.setItem(LOCAL_STORAGE_KEY, serialized);
          mirrored = true;
        } catch {
          // The complete archive is already in IndexedDB.
        }
      }
      writeLightweightMetaPointer(store, payload, sizeBytes, { updatePrimaryKey: !mirrored });
    }
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// Web 7-Day Rolling Backups (IDB `backups` store + legacy localStorage fallback)
// ============================================================================

async function migrateLegacyLocalRollingBackupsToIdb(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const store = getBrowserLocalStorage();
  if (!store) return;

  try {
    const raw = store.getItem(LEGACY_WEB_ROLLING_BACKUPS_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;

    const existing = await listIdbRollingBackups();
    const existingDates = new Set(existing.map((s) => s.dateKey));

    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const idInfo = parseRollingBackupIdentifier(key);
      if (!idInfo || existingDates.has(idInfo.dateKey)) continue;
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const rec = value as { state?: Partial<StudyAppState>; savedAt?: string };
      const hydrated = migrateAndHydrateState(rec.state);
      if (!hydrated) continue;
      await upsertIdbRollingBackup(
        {
          ...hydrated,
          lastSyncedAt:
            typeof rec.savedAt === 'string' && rec.savedAt
              ? rec.savedAt
              : hydrated.lastSyncedAt,
        },
        { dateKey: idInfo.dateKey }
      );
    }
  } catch {
    // Ignore malformed legacy rolling backup map
  }
}

export async function createWebRollingBackup(
  state: StudyAppState,
  dateKey?: string
): Promise<import('../types').StateBackupSnapshotInfo | null> {
  if (isIndexedDbAvailable()) {
    const created = await upsertIdbRollingBackup(state, { dateKey });
    if (created) return created;
  }
  return null;
}

export async function listWebRollingBackups(
  currentState?: StudyAppState
): Promise<import('../types').StateBackupSnapshotInfo[]> {
  if (isIndexedDbAvailable()) {
    try {
      let list = await listIdbRollingBackups();
      if (list.length === 0) {
        await migrateLegacyLocalRollingBackupsToIdb();
        list = await listIdbRollingBackups();
      }
      if (currentState) {
        const todayKey = getLocalDateKey();
        const todaySnap = list.find((s) => s.dateKey === todayKey);
        if (!todaySnap || (currentState.lastSyncedAt && todaySnap.savedAt !== currentState.lastSyncedAt)) {
          await upsertIdbRollingBackup(currentState, { dateKey: todayKey });
          list = await listIdbRollingBackups();
        }
      }
      if (list.length > 0) {
        return list;
      }
    } catch {
      // Fallback to desktopBridge below
    }
  }

  try {
    const fallback = await desktopBridge.listStateBackups();
    return Array.isArray(fallback) ? fallback : [];
  } catch {
    return [];
  }
}

export async function restoreWebRollingBackup(
  fileNameOrKey: string
): Promise<{ ok: boolean; state?: StudyAppState; error?: string }> {
  const parsed = parseRollingBackupIdentifier(fileNameOrKey);
  if (!parsed) {
    return { ok: false, error: '非法快照文件名，已拒绝恢复。' };
  }

  if (isIndexedDbAvailable()) {
    const idbRes = await loadIdbRollingBackup(parsed.id);
    if (idbRes.ok && idbRes.state) {
      return { ok: true, state: idbRes.state };
    }
  }

  return desktopBridge.restoreStateBackup(parsed.fileName);
}

// Endpoints, commands and credentials belong to one device. Never mix an
// imported endpoint with a local key, even for legacy, previously full exports.
function portableProgress(state: Partial<StudyAppState>): Partial<StudyAppState> {
  const copy = { ...state };
  delete copy.aiConfig;
  delete copy.lastAiAttribution;
  delete copy.cloudSyncConfig;
  delete copy.webhookConfig;
  delete copy.webhookLogs;
  delete copy.localVaultPath;
  delete copy.localVaultFiles;
  delete copy.localVaultSyncedAt;
  return copy;
}

// Old snapshots also embedded provider errors in individual answers and
// interview scorecards. Those errors may echo a key or a credential-bearing URL.
const privateBackupFields = new Set([
  'geminiApiKey', 'openaiApiKey', 'apiKey', 'githubToken', 'webdavPassword',
  'webhookUrl', 'geminiCliCommand', 'geminiBaseUrl', 'openaiBaseUrl', 'webdavUrl',
  'fallbackReason', 'rawErrorSnippet', 'lastErrorMessage', 'errorMessage', 'lastTestMessage',
]);

function omitPrivateBackupField(key: string, value: unknown) {
  return typeof value === 'string' && privateBackupFields.has(key) ? undefined : value;
}

export function restoreStudyProgress(raw: Partial<StudyAppState>, local?: StudyAppState): StudyAppState {
  const progress = hydrateStoredState(portableProgress(raw));
  if (!local) return progress;
  return {
    ...progress,
    aiConfig: local.aiConfig,
    cloudSyncConfig: local.cloudSyncConfig,
    webhookConfig: { ...local.webhookConfig, enabled: false },
    localVaultPath: local.localVaultPath,
    localVaultFiles: local.localVaultFiles,
    localVaultSyncedAt: local.localVaultSyncedAt,
  };
}

export function exportStateToJson(state: StudyAppState): string {
  return JSON.stringify(
    {
      ...portableProgress(state),
      version: CURRENT_SCHEMA_VERSION,
      catalogRevision: state.catalogRevision ?? OFFICIAL_CATALOG_REVISION,
      exportedAt: new Date().toISOString(),
      app: 'QingHe StudyOS v4 (28 Kaoyan NJU Biology)',
    },
    omitPrivateBackupField,
    2
  );
}

export function parseImportedStateJson(raw: string, local?: StudyAppState): {
  ok: boolean;
  state?: StudyAppState;
  error?: string;
} {
  try {
    const parsed = JSON.parse(raw, omitPrivateBackupField) as Partial<StudyAppState>;
    // Manual import also supports complete v1/v2 exports. Never downgrade a newer archive.
    if (parsed?.version === 1 || parsed?.version === 2) {
      parsed.version = CURRENT_SCHEMA_VERSION;
    }
    return { ok: true, state: restoreStudyProgress(parsed, local) };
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
      window.localStorage.removeItem(LEGACY_V3_STORAGE_KEY);
      window.localStorage.removeItem(LOCAL_META_POINTER_KEY);
      for (const legacyKey of LEGACY_UNMIGRATABLE_KEYS) {
        window.localStorage.removeItem(legacyKey);
      }
    }
  } catch {
    // Ignore
  }
  void deleteStateFromIdb().catch(() => false);
}

export async function clearPersistedStateAndIdb(): Promise<void> {
  clearPersistedState();
  await clearIdbStores().catch(() => false);
}
