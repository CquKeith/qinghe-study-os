import type { ProfileMode, StateBackupSnapshotInfo, StudyAppState } from '../types';

// ============================================================================
// 青禾学律 · QingHe StudyOS — Native Browser IndexedDB Persistence Engine
// Zero-dependency wrapper over IndexedDB (`qinghe_study_os_idb_v1`)
// Stores:
//   - `state`: primary StudyAppState (`primary`)
//   - `backups`: 7-day rolling daily backups (`qinghe-backup-YYYY-MM-DD`)
// ============================================================================

export const IDB_DATABASE_NAME = 'qinghe_study_os_idb_v1';
export const IDB_DATABASE_VERSION = 1;
export const IDB_STATE_STORE = 'state';
export const IDB_BACKUPS_STORE = 'backups';
export const IDB_PRIMARY_STATE_KEY = 'primary';
export const MAX_IDB_ROLLING_BACKUPS = 7;

const IDB_OPEN_TIMEOUT_MS = 4000;
const ROLLING_BACKUP_KEY_RE = /^qinghe-backup-(\d{4}-\d{2}-\d{2})(?:\.json)?$/;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface IdbRollingBackupRecord {
  id: string; // qinghe-backup-YYYY-MM-DD
  fileName: string; // qinghe-backup-YYYY-MM-DD.json
  dateKey: string; // YYYY-MM-DD
  savedAt: string;
  sizeBytes: number;
  streakDays: number;
  mistakesCount: number;
  questionsCount: number;
  profileMode: ProfileMode;
  state: StudyAppState;
}

let cachedDbPromise: Promise<IDBDatabase> | null = null;
let cachedDbFactory: IDBFactory | null = null;

function resolveIndexedDbFactory(): IDBFactory | null {
  try {
    if (typeof window !== 'undefined' && window && 'indexedDB' in window && window.indexedDB) {
      return window.indexedDB;
    }
  } catch {
    // Accessing window.indexedDB can throw SecurityError in restricted iframes
  }
  try {
    if (typeof globalThis !== 'undefined' && globalThis.indexedDB) {
      return globalThis.indexedDB;
    }
  } catch {
    // Ignore restricted environments
  }
  return null;
}

export function isIndexedDbAvailable(): boolean {
  const factory = resolveIndexedDbFactory();
  return Boolean(factory && typeof factory.open === 'function');
}

export function resetIdbConnectionCache(): void {
  if (cachedDbPromise) {
    void cachedDbPromise
      .then((db) => {
        try {
          db.close();
        } catch {
          // Ignore close error
        }
      })
      .catch(() => undefined);
  }
  cachedDbPromise = null;
  cachedDbFactory = null;
}

export function getLocalDateKey(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function estimateUtf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).byteLength;
  }
  return text.length * 2;
}

export function parseRollingBackupIdentifier(
  input: string
): { id: string; fileName: string; dateKey: string } | null {
  const clean = String(input ?? '').trim();
  const match = clean.match(ROLLING_BACKUP_KEY_RE);
  if (!match) return null;
  const dateKey = match[1];
  return {
    id: `qinghe-backup-${dateKey}`,
    fileName: `qinghe-backup-${dateKey}.json`,
    dateKey,
  };
}

function isValidStateCandidate(candidate: unknown): candidate is Partial<StudyAppState> {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }
  const obj = candidate as Partial<StudyAppState>;
  return Array.isArray(obj.courses) && Array.isArray(obj.nodes);
}

function buildSnapshotInfo(record: IdbRollingBackupRecord): StateBackupSnapshotInfo {
  let sizeBytes =
    typeof record.sizeBytes === 'number' && Number.isFinite(record.sizeBytes) && record.sizeBytes > 0
      ? Math.round(record.sizeBytes)
      : 0;
  if (sizeBytes <= 0) {
    try {
      sizeBytes = estimateUtf8ByteLength(JSON.stringify(record.state));
    } catch {
      sizeBytes = 0;
    }
  }
  return {
    fileName: record.fileName,
    dateKey: record.dateKey,
    savedAt: record.savedAt,
    sizeBytes,
    streakDays:
      typeof record.streakDays === 'number' && Number.isFinite(record.streakDays)
        ? record.streakDays
        : Number(record.state?.studentProfile?.streakDays) || 0,
    mistakesCount:
      typeof record.mistakesCount === 'number' && Number.isFinite(record.mistakesCount)
        ? record.mistakesCount
        : Array.isArray(record.state?.mistakes)
          ? record.state.mistakes.length
          : 0,
    questionsCount:
      typeof record.questionsCount === 'number' && Number.isFinite(record.questionsCount)
        ? record.questionsCount
        : Array.isArray(record.state?.questions)
          ? record.state.questions.length
          : 0,
    profileMode:
      record.profileMode === 'demo' || record.state?.profileMode === 'demo'
        ? 'demo'
        : 'formal',
  };
}

export function openIdbDatabase(): Promise<IDBDatabase> {
  const factory = resolveIndexedDbFactory();
  if (!factory || typeof factory.open !== 'function') {
    return Promise.reject(new Error('IndexedDB is unavailable in this environment'));
  }

  if (cachedDbPromise && cachedDbFactory === factory) {
    return cachedDbPromise;
  }

  if (cachedDbPromise && cachedDbFactory !== factory) {
    resetIdbConnectionCache();
  }

  cachedDbFactory = factory;
  const openPromise = new Promise<IDBDatabase>((resolve, reject) => {
    let settled = false;
    const timer =
      typeof setTimeout === 'function'
        ? setTimeout(() => {
            if (settled) return;
            settled = true;
            cachedDbPromise = null;
            cachedDbFactory = null;
            reject(new Error('IndexedDB open timed out'));
          }, IDB_OPEN_TIMEOUT_MS)
        : null;

    const cleanupTimer = () => {
      if (timer !== null && typeof clearTimeout === 'function') {
        clearTimeout(timer);
      }
    };

    let request: IDBOpenDBRequest;
    try {
      request = factory.open(IDB_DATABASE_NAME, IDB_DATABASE_VERSION);
    } catch (err) {
      cleanupTimer();
      cachedDbPromise = null;
      cachedDbFactory = null;
      reject(err);
      return;
    }

    request.onupgradeneeded = () => {
      try {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STATE_STORE)) {
          db.createObjectStore(IDB_STATE_STORE);
        }
        if (!db.objectStoreNames.contains(IDB_BACKUPS_STORE)) {
          db.createObjectStore(IDB_BACKUPS_STORE);
        }
      } catch (err) {
        if (!settled) {
          settled = true;
          cleanupTimer();
          cachedDbPromise = null;
          cachedDbFactory = null;
          reject(err);
        }
      }
    };

    request.onsuccess = () => {
      if (settled) {
        try {
          request.result.close();
        } catch {
          // Ignore
        }
        return;
      }
      settled = true;
      cleanupTimer();
      const db = request.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // Ignore
        }
        if (cachedDbPromise === openPromise) {
          cachedDbPromise = null;
          cachedDbFactory = null;
        }
      };
      db.onclose = () => {
        if (cachedDbPromise === openPromise) {
          cachedDbPromise = null;
          cachedDbFactory = null;
        }
      };
      resolve(db);
    };

    request.onerror = () => {
      if (settled) return;
      settled = true;
      cleanupTimer();
      cachedDbPromise = null;
      cachedDbFactory = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };

    request.onblocked = () => {
      if (settled) return;
      settled = true;
      cleanupTimer();
      cachedDbPromise = null;
      cachedDbFactory = null;
      reject(new Error('IndexedDB open blocked by another connection'));
    };
  });

  cachedDbPromise = openPromise;
  return openPromise;
}

function idbRequestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

// ============================================================================
// Primary State Store Operations (`state`)
// ============================================================================

export async function readStateFromIdb(
  key: string = IDB_PRIMARY_STATE_KEY
): Promise<Partial<StudyAppState> | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openIdbDatabase();
    const tx = db.transaction(IDB_STATE_STORE, 'readonly');
    const store = tx.objectStore(IDB_STATE_STORE);
    const result = await idbRequestToPromise<unknown>(store.get(key));
    if (isValidStateCandidate(result)) {
      return result;
    }
    return null;
  } catch {
    return null;
  }
}

export async function writeStateToIdb(
  state: StudyAppState,
  key: string = IDB_PRIMARY_STATE_KEY
): Promise<boolean> {
  if (!isIndexedDbAvailable()) return false;
  try {
    const db = await openIdbDatabase();
    const tx = db.transaction(IDB_STATE_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STATE_STORE);
    const donePromise = waitForTransaction(tx);
    store.put(state, key);
    await donePromise;
    return true;
  } catch {
    return false;
  }
}

export async function deleteStateFromIdb(
  key: string = IDB_PRIMARY_STATE_KEY
): Promise<boolean> {
  if (!isIndexedDbAvailable()) return false;
  try {
    const db = await openIdbDatabase();
    const tx = db.transaction(IDB_STATE_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STATE_STORE);
    const donePromise = waitForTransaction(tx);
    store.delete(key);
    await donePromise;
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// 7-Day Rolling Backups Store Operations (`backups`)
// Key convention: `qinghe-backup-YYYY-MM-DD`
// ============================================================================

export async function upsertIdbRollingBackup(
  state: StudyAppState,
  options?: {
    dateKey?: string;
    maxBackups?: number;
    precomputedSizeBytes?: number;
  }
): Promise<StateBackupSnapshotInfo | null> {
  if (!isIndexedDbAvailable() || !isValidStateCandidate(state)) return null;

  const rawDateKey = options?.dateKey?.trim() || getLocalDateKey();
  if (!DATE_KEY_RE.test(rawDateKey)) return null;

  const maxBackups = Math.max(1, options?.maxBackups ?? MAX_IDB_ROLLING_BACKUPS);
  const id = `qinghe-backup-${rawDateKey}`;
  const fileName = `qinghe-backup-${rawDateKey}.json`;
  const savedAt =
    typeof state.lastSyncedAt === 'string' && state.lastSyncedAt
      ? state.lastSyncedAt
      : new Date().toISOString();

  let sizeBytes =
    typeof options?.precomputedSizeBytes === 'number' &&
    Number.isFinite(options.precomputedSizeBytes) &&
    options.precomputedSizeBytes > 0
      ? Math.round(options.precomputedSizeBytes)
      : 0;
  if (sizeBytes <= 0) {
    try {
      sizeBytes = estimateUtf8ByteLength(JSON.stringify(state));
    } catch {
      sizeBytes = 0;
    }
  }

  const record: IdbRollingBackupRecord = {
    id,
    fileName,
    dateKey: rawDateKey,
    savedAt,
    sizeBytes,
    streakDays: Number(state.studentProfile?.streakDays) || 0,
    mistakesCount: Array.isArray(state.mistakes) ? state.mistakes.length : 0,
    questionsCount: Array.isArray(state.questions) ? state.questions.length : 0,
    profileMode: state.profileMode === 'demo' ? 'demo' : 'formal',
    state,
  };

  try {
    const db = await openIdbDatabase();
    const tx = db.transaction(IDB_BACKUPS_STORE, 'readwrite');
    const store = tx.objectStore(IDB_BACKUPS_STORE);
    const donePromise = waitForTransaction(tx);

    store.put(record, id);

    // Prune invalid keys and enforce strict 7-day rolling retention synchronously inside
    // IDBRequest.onsuccess so the transaction stays active across Chrome, Firefox & Safari.
    const keysReq = store.getAllKeys();
    keysReq.onsuccess = () => {
      const rawKeys = keysReq.result ?? [];
      const validByDate = new Map<string, { rawKey: IDBValidKey; id: string }>();

      for (const rawKey of rawKeys) {
        const keyStr = typeof rawKey === 'string' ? rawKey : String(rawKey);
        const parsed = parseRollingBackupIdentifier(keyStr);
        if (!parsed) {
          store.delete(rawKey);
          continue;
        }
        // If both `.json` and non-`.json` keys exist for the same date, prefer canonical `id`
        const existing = validByDate.get(parsed.dateKey);
        if (!existing) {
          validByDate.set(parsed.dateKey, { rawKey, id: parsed.id });
        } else if (keyStr === parsed.id) {
          store.delete(existing.rawKey);
          validByDate.set(parsed.dateKey, { rawKey, id: parsed.id });
        } else {
          store.delete(rawKey);
        }
      }

      const sortedDatesDesc = Array.from(validByDate.keys()).sort((a, b) =>
        b.localeCompare(a)
      );
      for (const obsoleteDate of sortedDatesDesc.slice(maxBackups)) {
        const entry = validByDate.get(obsoleteDate);
        if (entry) {
          store.delete(entry.rawKey);
        }
      }
    };

    await donePromise;
    return buildSnapshotInfo(record);
  } catch {
    return null;
  }
}

export async function listIdbRollingBackups(options?: {
  maxBackups?: number;
}): Promise<StateBackupSnapshotInfo[]> {
  if (!isIndexedDbAvailable()) return [];
  const maxBackups = Math.max(1, options?.maxBackups ?? MAX_IDB_ROLLING_BACKUPS);

  try {
    const db = await openIdbDatabase();
    const tx = db.transaction(IDB_BACKUPS_STORE, 'readonly');
    const store = tx.objectStore(IDB_BACKUPS_STORE);
    const donePromise = waitForTransaction(tx);

    const byDate = new Map<string, StateBackupSnapshotInfo>();
    const keysReq = store.getAllKeys();
    keysReq.onsuccess = () => {
      const keys = keysReq.result ?? [];
      for (const rawKey of keys) {
        const keyStr = typeof rawKey === 'string' ? rawKey : String(rawKey);
        const parsed = parseRollingBackupIdentifier(keyStr);
        if (!parsed) continue;
        const getReq = store.get(rawKey);
        getReq.onsuccess = () => {
          const entry: unknown = getReq.result;
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
          const rec = entry as Partial<IdbRollingBackupRecord>;
          if (!isValidStateCandidate(rec.state)) return;

          const normalized: IdbRollingBackupRecord = {
            id: parsed.id,
            fileName: parsed.fileName,
            dateKey: parsed.dateKey,
            savedAt:
              typeof rec.savedAt === 'string' && rec.savedAt
                ? rec.savedAt
                : typeof rec.state.lastSyncedAt === 'string' && rec.state.lastSyncedAt
                  ? rec.state.lastSyncedAt
                  : new Date().toISOString(),
            sizeBytes: typeof rec.sizeBytes === 'number' ? rec.sizeBytes : 0,
            streakDays:
              typeof rec.streakDays === 'number'
                ? rec.streakDays
                : Number(rec.state.studentProfile?.streakDays) || 0,
            mistakesCount:
              typeof rec.mistakesCount === 'number'
                ? rec.mistakesCount
                : Array.isArray(rec.state.mistakes)
                  ? rec.state.mistakes.length
                  : 0,
            questionsCount:
              typeof rec.questionsCount === 'number'
                ? rec.questionsCount
                : Array.isArray(rec.state.questions)
                  ? rec.state.questions.length
                  : 0,
            profileMode:
              rec.profileMode === 'demo' || rec.state.profileMode === 'demo'
                ? 'demo'
                : 'formal',
            state: rec.state as StudyAppState,
          };

          const existing = byDate.get(parsed.dateKey);
          if (!existing || keyStr === parsed.id) {
            byDate.set(parsed.dateKey, buildSnapshotInfo(normalized));
          }
        };
      }
    };

    await donePromise;

    return Array.from(byDate.values())
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .slice(0, maxBackups);
  } catch {
    return [];
  }
}

export async function loadIdbRollingBackup(fileNameOrKey: string): Promise<{
  ok: boolean;
  state?: StudyAppState;
  info?: StateBackupSnapshotInfo;
  error?: string;
}> {
  const parsed = parseRollingBackupIdentifier(fileNameOrKey);
  if (!parsed) {
    return { ok: false, error: '非法快照文件名，已拒绝恢复。' };
  }

  if (!isIndexedDbAvailable()) {
    return { ok: false, error: '当前环境不支持 IndexedDB 备份读取。' };
  }

  try {
    const db = await openIdbDatabase();
    const tx = db.transaction(IDB_BACKUPS_STORE, 'readonly');
    const store = tx.objectStore(IDB_BACKUPS_STORE);
    const donePromise = waitForTransaction(tx);

    let entry: unknown = undefined;
    const primaryReq = store.get(parsed.id);
    primaryReq.onsuccess = () => {
      if (primaryReq.result !== undefined) {
        entry = primaryReq.result;
        return;
      }
      const fallbackReq = store.get(parsed.fileName);
      fallbackReq.onsuccess = () => {
        entry = fallbackReq.result;
      };
    };

    await donePromise;

    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, error: '未找到指定日期的本地备份快照。' };
    }

    const rec = entry as Partial<IdbRollingBackupRecord>;
    if (!isValidStateCandidate(rec.state)) {
      return { ok: false, error: '快照数据结构损坏，无法恢复。' };
    }

    const normalized: IdbRollingBackupRecord = {
      id: parsed.id,
      fileName: parsed.fileName,
      dateKey: parsed.dateKey,
      savedAt:
        typeof rec.savedAt === 'string' && rec.savedAt
          ? rec.savedAt
          : typeof rec.state.lastSyncedAt === 'string' && rec.state.lastSyncedAt
            ? rec.state.lastSyncedAt
            : new Date().toISOString(),
      sizeBytes: typeof rec.sizeBytes === 'number' ? rec.sizeBytes : 0,
      streakDays:
        typeof rec.streakDays === 'number'
          ? rec.streakDays
          : Number(rec.state.studentProfile?.streakDays) || 0,
      mistakesCount:
        typeof rec.mistakesCount === 'number'
          ? rec.mistakesCount
          : Array.isArray(rec.state.mistakes)
            ? rec.state.mistakes.length
            : 0,
      questionsCount:
        typeof rec.questionsCount === 'number'
          ? rec.questionsCount
          : Array.isArray(rec.state.questions)
            ? rec.state.questions.length
            : 0,
      profileMode:
        rec.profileMode === 'demo' || rec.state.profileMode === 'demo'
          ? 'demo'
          : 'formal',
      state: rec.state as StudyAppState,
    };

    return {
      ok: true,
      state: normalized.state,
      info: buildSnapshotInfo(normalized),
    };
  } catch (err) {
    return {
      ok: false,
      error: `读取 IndexedDB 快照失败：${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function clearIdbStores(): Promise<boolean> {
  if (!isIndexedDbAvailable()) return false;
  try {
    const db = await openIdbDatabase();
    const tx = db.transaction([IDB_STATE_STORE, IDB_BACKUPS_STORE], 'readwrite');
    const donePromise = waitForTransaction(tx);
    tx.objectStore(IDB_STATE_STORE).clear();
    tx.objectStore(IDB_BACKUPS_STORE).clear();
    await donePromise;
    return true;
  } catch {
    return false;
  }
}
