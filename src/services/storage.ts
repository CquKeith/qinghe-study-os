import {
  createDefaultAiConfig,
  createDefaultSupervisionConfig,
  createInitialFocusState,
  createSeedData,
} from '../data/seedData';
import {
  DEFAULT_STUDY_TITLE_WHITELIST,
  type AiConfig,
  type AiConnectionStatus,
  type StudyAppState,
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
    examReports: state.examReports.slice(0, 20),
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
