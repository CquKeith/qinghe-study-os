import {
  createDefaultAiConfig,
  createDefaultSupervisionConfig,
  createInitialFocusState,
  createSeedData,
} from '../data/seedData';
import type { StudyAppState } from '../types';
import { desktopBridge } from './desktopBridge';

export const LOCAL_STORAGE_KEY = 'qinghe_study_os_state_v2_kaoyan28';
export const CURRENT_SCHEMA_VERSION = 2;

function hydrateState(raw: Partial<StudyAppState> | null | undefined): StudyAppState | null {
  if (!raw || !Array.isArray(raw.courses) || !Array.isArray(raw.nodes)) {
    return null;
  }
  // Reject legacy v1 (pre-Kaoyan agronomy) persisted payloads so fresh launch
  // boots cleanly into the 28 Kaoyan Nanjing University Biology seed archive.
  if (typeof raw.version !== 'number' || raw.version < CURRENT_SCHEMA_VERSION) {
    return null;
  }

  const seed = createSeedData();
  return {
    ...seed,
    ...raw,
    version: CURRENT_SCHEMA_VERSION,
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
    },
    aiConfig: {
      ...createDefaultAiConfig(),
      ...(raw.aiConfig || {}),
    },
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
    lastSyncedAt: raw.lastSyncedAt || new Date().toISOString(),
  };
}

export async function loadPersistedState(): Promise<StudyAppState | null> {
  // 1) Try desktopBridge (Electron disk or browser fallback) first
  try {
    const bridgeState = await desktopBridge.loadState();
    const hydrated = hydrateState(bridgeState);
    if (hydrated) return hydrated;
  } catch {
    // Fallback to direct localStorage below
  }

  // 2) Fallback to browser localStorage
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

  try {
    await desktopBridge.saveState(payload);
  } catch {
    // Fallback direct localStorage write
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
      }
    } catch {
      // Ignore quota issues in private browsing
    }
  }
}

export function exportStateToJson(state: StudyAppState): string {
  return JSON.stringify(
    {
      ...state,
      version: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      app: 'QingHe StudyOS (28 Kaoyan NJU Biology)',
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
      window.localStorage.removeItem('qinghe_study_os_state_v1');
    }
  } catch {
    // Ignore
  }
}
