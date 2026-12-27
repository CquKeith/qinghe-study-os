import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createFreshFormalStudyState } from '../data/seedData';
import {
  IDB_BACKUPS_STORE,
  IDB_DATABASE_NAME,
  IDB_PRIMARY_STATE_KEY,
  IDB_STATE_STORE,
  listIdbRollingBackups,
  loadIdbRollingBackup,
  readStateFromIdb,
  resetIdbConnectionCache,
  upsertIdbRollingBackup,
} from '../services/idbStorage';
import {
  SW_UPDATE_AVAILABLE_EVENT,
  applyPwaUpdate,
  hasPendingPwaUpdate,
  isEligibleForPwaServiceWorker,
  registerPwaServiceWorker,
  resetPwaServiceStateForTests,
} from '../services/pwaService';
import {
  LEGACY_V3_STORAGE_KEY,
  LOCAL_META_POINTER_KEY,
  LOCAL_STORAGE_KEY,
  LOCAL_STORAGE_MIRROR_LIMIT_BYTES,
  createWebRollingBackup,
  listWebRollingBackups,
  loadPersistedState,
  restoreWebRollingBackup,
  savePersistedState,
  type StorageLike,
} from '../services/storage';
import type { FlashcardItem, StudyAppState } from '../types';

// ============================================================================
// Lightweight In-Memory IndexedDB Shim (Zero External Dependencies)
// ============================================================================

interface MemoryIdbFaults {
  failOpen?: boolean;
  failRead?: boolean;
  failWrite?: boolean;
}

interface MemoryIdbHarness {
  factory: IDBFactory;
  faults: MemoryIdbFaults;
  databases: Map<string, { version: number; stores: Map<string, Map<string, unknown>> }>;
}

function createMemoryIdbHarness(initialFaults: MemoryIdbFaults = {}): MemoryIdbHarness {
  const databases = new Map<
    string,
    { version: number; stores: Map<string, Map<string, unknown>> }
  >();
  const faults: MemoryIdbFaults = { ...initialFaults };

  const makeDomStringList = (getNames: () => string[]): DOMStringList => {
    const list = {
      get length() {
        return getNames().length;
      },
      contains(name: string) {
        return getNames().includes(name);
      },
      item(index: number) {
        return getNames()[index] ?? null;
      },
      [Symbol.iterator]() {
        return getNames()[Symbol.iterator]();
      },
    };
    return list as unknown as DOMStringList;
  };

  const makeRequest = <T>(): {
    req: IDBRequest<T>;
    succeed: (val: T) => void;
    fail: (err: Error) => void;
  } => {
    const req: Record<string, unknown> = {
      result: undefined,
      error: null,
      readyState: 'pending',
      onsuccess: null,
      onerror: null,
    };
    return {
      req: req as unknown as IDBRequest<T>,
      succeed: (val: T) => {
        req.result = val;
        req.readyState = 'done';
        if (typeof req.onsuccess === 'function') {
          (req.onsuccess as (ev: Event) => void)({ target: req } as unknown as Event);
        }
      },
      fail: (err: Error) => {
        req.error = err;
        req.readyState = 'done';
        if (typeof req.onerror === 'function') {
          (req.onerror as (ev: Event) => void)({ target: req } as unknown as Event);
        }
      },
    };
  };

  const cloneValue = <T>(val: T): T => {
    if (typeof structuredClone === 'function') {
      return structuredClone(val);
    }
    return JSON.parse(JSON.stringify(val)) as T;
  };

  const factory = {
    open(name: string, version = 1): IDBOpenDBRequest {
      const req: Record<string, unknown> = {
        result: undefined,
        error: null,
        readyState: 'pending',
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };

      queueMicrotask(() => {
        if (faults.failOpen) {
          req.error = new DOMException('Simulated IndexedDB open failure', 'SecurityError');
          req.readyState = 'done';
          if (typeof req.onerror === 'function') {
            (req.onerror as (ev: Event) => void)({ target: req } as unknown as Event);
          }
          return;
        }

        let dbEntry = databases.get(name);
        const needsUpgrade = !dbEntry || version > dbEntry.version;
        if (!dbEntry) {
          dbEntry = { version, stores: new Map() };
          databases.set(name, dbEntry);
        } else if (version > dbEntry.version) {
          dbEntry.version = version;
        }

        const entry = dbEntry;
        const dbObj: Record<string, unknown> = {
          name,
          version: entry.version,
          objectStoreNames: makeDomStringList(() => Array.from(entry.stores.keys())),
          onversionchange: null,
          onclose: null,
          createObjectStore(storeName: string) {
            if (!entry.stores.has(storeName)) {
              entry.stores.set(storeName, new Map());
            }
            return {};
          },
          close() {
            // No-op in memory shim
          },
          transaction(storeNames: string | string[], _mode: IDBTransactionMode = 'readonly') {
            const names = Array.isArray(storeNames) ? storeNames : [storeNames];
            let pendingOps = 0;
            let txFailed = false;
            let txCompleted = false;
            let completionScheduled = false;

            const scheduleTxCompleteCheck = () => {
              if (txFailed || txCompleted || completionScheduled) return;
              completionScheduled = true;
              queueMicrotask(() => {
                completionScheduled = false;
                if (pendingOps === 0 && !txFailed && !txCompleted) {
                  txCompleted = true;
                  if (typeof tx.oncomplete === 'function') {
                    (tx.oncomplete as (ev: Event) => void)({ target: tx } as unknown as Event);
                  }
                }
              });
            };

            const tx: Record<string, unknown> = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore(storeName: string) {
                if (!names.includes(storeName) || !entry.stores.has(storeName)) {
                  throw new DOMException(`Store not found: ${storeName}`, 'NotFoundError');
                }
                const storeMap = entry.stores.get(storeName)!;

                const scheduleOp = <T>(exec: () => T, isWrite: boolean): IDBRequest<T> => {
                  const { req: opReq, succeed, fail } = makeRequest<T>();
                  pendingOps += 1;
                  queueMicrotask(() => {
                    try {
                      if (isWrite && faults.failWrite) {
                        throw new DOMException('Simulated IDB write error', 'QuotaExceededError');
                      }
                      if (!isWrite && faults.failRead) {
                        throw new DOMException('Simulated IDB read error', 'UnknownError');
                      }
                      const out = exec();
                      succeed(out);
                    } catch (err) {
                      const errorObj = err instanceof Error ? err : new Error(String(err));
                      txFailed = true;
                      tx.error = errorObj;
                      fail(errorObj);
                      if (typeof tx.onerror === 'function') {
                        (tx.onerror as (ev: Event) => void)({ target: tx } as unknown as Event);
                      }
                    } finally {
                      pendingOps -= 1;
                      if (pendingOps === 0 && !txFailed) {
                        scheduleTxCompleteCheck();
                      }
                    }
                  });
                  return opReq;
                };

                return {
                  get(key: IDBValidKey) {
                    return scheduleOp(() => {
                      const raw = storeMap.get(String(key));
                      return raw === undefined ? undefined : cloneValue(raw);
                    }, false);
                  },
                  put(value: unknown, key: IDBValidKey) {
                    return scheduleOp(() => {
                      storeMap.set(String(key), cloneValue(value));
                      return key;
                    }, true);
                  },
                  delete(key: IDBValidKey) {
                    return scheduleOp(() => {
                      storeMap.delete(String(key));
                      return undefined;
                    }, true);
                  },
                  getAllKeys() {
                    return scheduleOp(() => Array.from(storeMap.keys()) as IDBValidKey[], false);
                  },
                  getAll() {
                    return scheduleOp(
                      () => Array.from(storeMap.values()).map((v) => cloneValue(v)),
                      false
                    );
                  },
                  clear() {
                    return scheduleOp(() => {
                      storeMap.clear();
                      return undefined;
                    }, true);
                  },
                };
              },
            };

            return tx as unknown as IDBTransaction;
          },
        };

        req.result = dbObj;
        if (needsUpgrade && typeof req.onupgradeneeded === 'function') {
          (req.onupgradeneeded as (ev: Event) => void)({ target: req } as unknown as Event);
        }
        req.readyState = 'done';
        if (typeof req.onsuccess === 'function') {
          (req.onsuccess as (ev: Event) => void)({ target: req } as unknown as Event);
        }
      });

      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  return { factory, faults, databases };
}

function createQuotaStorage(options?: {
  maxBytes?: number;
  alwaysThrowQuota?: boolean;
}): StorageLike & { _map: Map<string, string>; totalBytes: () => number } {
  const map = new Map<string, string>();
  const maxBytes = options?.maxBytes ?? 5 * 1024 * 1024;
  const encoder = new TextEncoder();

  const totalBytes = () => {
    let sum = 0;
    for (const [k, v] of map.entries()) {
      sum += encoder.encode(k).byteLength + encoder.encode(v).byteLength;
    }
    return sum;
  };

  return {
    getItem: (key) => (map.has(key) ? (map.get(key) ?? null) : null),
    setItem: (key, value) => {
      if (options?.alwaysThrowQuota) {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }
      const nextVal = String(value);
      const prevBytes = map.has(key)
        ? encoder.encode(key).byteLength + encoder.encode(map.get(key)!).byteLength
        : 0;
      const nextBytes = encoder.encode(key).byteLength + encoder.encode(nextVal).byteLength;
      if (totalBytes() - prevBytes + nextBytes > maxBytes) {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }
      map.set(key, nextVal);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    _map: map,
    totalBytes,
  };
}

function buildHeavyStateOver6MB(): {
  state: StudyAppState;
  expectedImageA: string;
  expectedImageB: string;
  serializedBytes: number;
} {
  const base = createFreshFormalStudyState();
  const extraCards: FlashcardItem[] = [];

  for (let i = 0; i < 1200; i += 1) {
    extraCards.push({
      id: `fc-eng1-pack-${i}`,
      deck: 'english_vocab',
      courseId: 'course-eng1',
      front: `ubiquitous_${i}`,
      phonetic: '/juːˈbɪkwɪtəs/',
      back: `无处不在的；考研英语一高频核心词第 ${i + 1} 条释义与真题语境例句解析。`,
      example: `Example sentence ${i}: The phenomenon appears ubiquitous across modern academic reading passages.`,
      tags: ['eng1_vocab_1200'],
      fsrs: { ...base.flashcards[0].fsrs },
    });
  }

  for (let i = 0; i < 500; i += 1) {
    extraCards.push({
      id: `fc-bio500-pack-${i}`,
      deck: 'bio_term',
      courseId: 'course-nju-bio',
      front: `NJU-Bio-Card-${i}: Oxidative Phosphorylation Complex`,
      back: `南大生物学 500 核心考点第 ${i + 1} 卡：质子梯度、ATP 合酶 F0F1 构象变化与实验对照设计要点。`,
      tags: ['nju_bio_500'],
      fsrs: { ...base.flashcards[0].fsrs },
    });
  }

  // Two large hand-written scratchpad base64 images (~2.8MB each -> total state > 6.2MB)
  const expectedImageA = `data:image/png;base64,${'A1B2C3D4'.repeat(350_000)}`;
  const expectedImageB = `data:image/png;base64,${'E5F6G7H8'.repeat(350_000)}`;

  const heavyState: StudyAppState = {
    ...base,
    theme: 'dark',
    profileMode: 'formal',
    onboardingCompleted: true,
    installedArsenalPacks: ['eng1_vocab_1200', 'nju_bio_500_cards'],
    studentProfile: {
      ...base.studentProfile,
      streakDays: 42,
      disciplineScore: 98,
    },
    flashcards: [...base.flashcards, ...extraCards],
    activeQuiz: {
      id: 'quiz-scratchpad-heavy',
      courseId: 'course-math2',
      title: '数学二演草纸拍照批改重压测',
      mode: 'after_class',
      nodeIds: [base.questions[0].nodeId, base.questions[1].nodeId],
      questions: [base.questions[0], base.questions[1]],
      passThreshold: 70,
      status: 'in_progress',
      startedAt: '2026-12-27T08:00:00.000Z',
      answers: {
        [base.questions[0].id]: {
          questionId: base.questions[0].id,
          userAnswer: '极限为 1/2',
          imageDataUrl: expectedImageA,
          isCorrect: true,
          score: 100,
          aiFeedback: '步骤完整',
          answeredAt: '2026-12-27T08:05:00.000Z',
        },
        [base.questions[1].id]: {
          questionId: base.questions[1].id,
          userAnswer: '收敛半径 R = 1',
          imageDataUrl: expectedImageB,
          isCorrect: true,
          score: 95,
          aiFeedback: '端点收敛性分析清晰',
          answeredAt: '2026-12-27T08:10:00.000Z',
        },
      },
    },
  };

  const serializedBytes = new TextEncoder().encode(JSON.stringify(heavyState)).byteLength;
  return { state: heavyState, expectedImageA, expectedImageB, serializedBytes };
}

const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalIndexedDbDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const originalDocumentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');

function restoreGlobal(name: string, desc: PropertyDescriptor | undefined) {
  if (desc) {
    Object.defineProperty(globalThis, name, desc);
  } else {
    delete (globalThis as Record<string, unknown>)[name];
  }
}

afterEach(() => {
  resetIdbConnectionCache();
  resetPwaServiceStateForTests();
  restoreGlobal('window', originalWindowDescriptor);
  restoreGlobal('indexedDB', originalIndexedDbDescriptor);
  restoreGlobal('navigator', originalNavigatorDescriptor);
  restoreGlobal('document', originalDocumentDescriptor);
});

describe('Wave 7 (v3.3.0) Native IndexedDB persistence engine (`qinghe_study_os_idb_v1`)', () => {
  it('persists and restores >6MB state losslessly in IDB without overflowing 5MB localStorage while preserving anti-flicker theme pointer', async () => {
    const idb = createMemoryIdbHarness();
    const local = createQuotaStorage({ maxBytes: 5 * 1024 * 1024 });

    Object.defineProperty(globalThis, 'indexedDB', {
      value: idb.factory,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: local, indexedDB: idb.factory },
      configurable: true,
      writable: true,
    });

    const { state: heavyState, expectedImageA, expectedImageB, serializedBytes } =
      buildHeavyStateOver6MB();

    expect(serializedBytes).toBeGreaterThan(6 * 1024 * 1024);
    expect(serializedBytes).toBeGreaterThan(LOCAL_STORAGE_MIRROR_LIMIT_BYTES);

    // Must not throw QuotaExceededError despite 5MB localStorage ceiling
    await expect(savePersistedState(heavyState)).resolves.toBeUndefined();

    // Verify IDB database & objectStores created properly
    const dbRecord = idb.databases.get(IDB_DATABASE_NAME);
    expect(dbRecord).toBeDefined();
    expect(dbRecord!.stores.has(IDB_STATE_STORE)).toBe(true);
    expect(dbRecord!.stores.has(IDB_BACKUPS_STORE)).toBe(true);
    expect(dbRecord!.stores.get(IDB_STATE_STORE)!.has(IDB_PRIMARY_STATE_KEY)).toBe(true);
    expect(dbRecord!.stores.get(IDB_BACKUPS_STORE)!.size).toBe(1);

    // Verify localStorage stays lightweight (< 2KB) and index.html anti-flicker script reads dark theme
    expect(local.totalBytes()).toBeLessThan(2048);
    const primaryRaw = local.getItem(LOCAL_STORAGE_KEY);
    const metaRaw = local.getItem(LOCAL_META_POINTER_KEY);
    expect(primaryRaw).not.toBeNull();
    expect(metaRaw).not.toBeNull();

    // Simulate exact index.html first-paint anti-flicker script
    const parsedForIndexHtml = JSON.parse(primaryRaw!) as {
      __qhIdbPointer?: boolean;
      theme?: string;
      profileMode?: string;
    };
    expect(parsedForIndexHtml.__qhIdbPointer).toBe(true);
    expect(parsedForIndexHtml.theme).toBe('dark');
    expect(parsedForIndexHtml.profileMode).toBe('formal');

    // Load back from IDB -> 100% lossless including 1,200+500+ cards & full base64 scratchpad images
    const loaded = await loadPersistedState();
    expect(loaded).not.toBeNull();
    expect(loaded!.theme).toBe('dark');
    expect(loaded!.studentProfile.streakDays).toBe(42);
    expect(loaded!.flashcards.length).toBeGreaterThanOrEqual(269 + 1200 + 500);
    expect(loaded!.installedArsenalPacks).toEqual(['eng1_vocab_1200', 'nju_bio_500_cards']);
    expect(loaded!.activeQuiz?.answers[heavyState.questions[0].id]?.imageDataUrl).toBe(
      expectedImageA
    );
    expect(loaded!.activeQuiz?.answers[heavyState.questions[1].id]?.imageDataUrl).toBe(
      expectedImageB
    );
  });

  it('does not replace the primary and today’s snapshot with stale v3 after a transient IDB read failure', async () => {
    const idb = createMemoryIdbHarness();
    const local = createQuotaStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: local, indexedDB: idb.factory },
      configurable: true,
    });
    const legacy = createFreshFormalStudyState();
    legacy.studentProfile.streakDays = 3;
    local.setItem(LEGACY_V3_STORAGE_KEY, JSON.stringify({ ...legacy, version: 3 }));
    const { state, expectedImageA, expectedImageB } = buildHeavyStateOver6MB();
    await savePersistedState(state);
    const [snapshot] = await listIdbRollingBackups();

    idb.faults.failRead = true;
    await expect(loadPersistedState().then((s) => s?.studentProfile.streakDays)).rejects.toThrow();
    idb.faults.failRead = false;

    const recovered = await loadPersistedState();
    const backup = await loadIdbRollingBackup(snapshot.fileName);
    for (const saved of [recovered, backup.state]) {
      expect(saved?.studentProfile.streakDays).toBe(42);
      expect(saved?.activeQuiz?.answers[state.questions[0].id]?.imageDataUrl).toBe(expectedImageA);
      expect(saved?.activeQuiz?.answers[state.questions[1].id]?.imageDataUrl).toBe(expectedImageB);
    }
  });

  it('distinguishes an empty database from a failed open, damaged primary or unsupported version', async () => {
    const idb = createMemoryIdbHarness({ failOpen: true });
    const local = createQuotaStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: local, indexedDB: idb.factory },
      configurable: true,
    });
    await expect(loadPersistedState()).rejects.toThrow();
    idb.faults.failOpen = false;
    await expect(loadPersistedState()).resolves.toBeNull();

    const primary = idb.databases.get(IDB_DATABASE_NAME)!.stores.get(IDB_STATE_STORE)!;
    local.setItem(LOCAL_STORAGE_KEY, JSON.stringify(createFreshFormalStudyState()));
    for (const damaged of [{ version: 4 }, { version: 5, courses: [], nodes: [] }]) {
      primary.set(IDB_PRIMARY_STATE_KEY, damaged);
      await expect(loadPersistedState().then((s) => s?.version)).rejects.toThrow();
      expect(primary.get(IDB_PRIMARY_STATE_KEY)).toEqual(damaged);
    }
  });

  it('lets a retry open IDB after the browser threw synchronously', async () => {
    const { factory } = createMemoryIdbHarness();
    const open = factory.open;
    factory.open = () => { throw new DOMException('Storage denied', 'SecurityError'); };
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: createQuotaStorage(), indexedDB: factory },
      configurable: true,
    });
    await expect(loadPersistedState()).rejects.toThrow();
    factory.open = open;
    await expect(loadPersistedState()).resolves.toBeNull();
  });

  it('does not use legacy v3 when a newer local archive is damaged or points to missing IDB data', async () => {
    const local = createQuotaStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: local },
      configurable: true,
    });
    local.setItem(LEGACY_V3_STORAGE_KEY, JSON.stringify({ ...createFreshFormalStudyState(), version: 3 }));
    for (const raw of ['{', '{"__qhIdbPointer":true}', '{"version":4}']) {
      local.setItem(LOCAL_STORAGE_KEY, raw);
      await expect(loadPersistedState().then((s) => s?.version)).rejects.toThrow();
      expect(local.getItem(LOCAL_STORAGE_KEY)).toBe(raw);
    }
  });

  it('does not substitute a browser mirror when Electron fails to read the primary file', async () => {
    const local = createQuotaStorage();
    local.setItem(LOCAL_STORAGE_KEY, JSON.stringify(createFreshFormalStudyState()));
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: local,
        qingheDesktop: {
          isElectron: () => true,
          loadState: async () => { throw new Error('disk read failed'); },
        },
      },
      configurable: true,
    });
    await expect(loadPersistedState().then((s) => s?.version)).rejects.toThrow('disk read failed');
  });

  it.each(['indexedDB', 'localStorage'])('stops when access to %s is denied', async (key) => {
    const restrictedWindow = { localStorage: createQuotaStorage() };
    Object.defineProperty(restrictedWindow, key, {
      get() { throw new DOMException('Storage denied', 'SecurityError'); },
    });
    Object.defineProperty(globalThis, 'window', { value: restrictedWindow, configurable: true });
    await expect(loadPersistedState()).rejects.toThrow();
  });

  it('auto-migrates legacy localStorage v3 and v4 archives losslessly into IDB when IDB is empty, then prioritizes IDB', async () => {
    const idb = createMemoryIdbHarness();
    const local = createQuotaStorage();

    Object.defineProperty(globalThis, 'indexedDB', {
      value: idb.factory,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: local, indexedDB: idb.factory },
      configurable: true,
      writable: true,
    });

    // 1) Seed legacy v3 archive in localStorage only (IDB empty)
    const formal = createFreshFormalStudyState();
    const v3Legacy: Record<string, unknown> = {
      ...formal,
      version: 3,
      theme: 'dark',
      onboardingCompleted: true,
      studentProfile: {
        ...formal.studentProfile,
        name: '旧版v3迁移考生',
        streakDays: 14,
      },
      aiConfig: {
        ...formal.aiConfig,
        provider: 'gemini_api',
        geminiApiKey: 'AIzaSy-MIGRATE-V3-TO-IDB',
        connectionStatus: 'connected',
      },
    };
    delete v3Legacy.profileMode;
    local.setItem(LEGACY_V3_STORAGE_KEY, JSON.stringify(v3Legacy));

    const migratedV3 = await loadPersistedState();
    expect(migratedV3).not.toBeNull();
    expect(migratedV3!.version).toBe(4);
    expect(migratedV3!.profileMode).toBe('formal');
    expect(migratedV3!.studentProfile.name).toBe('旧版v3迁移考生');
    expect(migratedV3!.studentProfile.streakDays).toBe(14);
    expect(migratedV3!.aiConfig.geminiApiKey).toBe('AIzaSy-MIGRATE-V3-TO-IDB');

    // Wipe localStorage completely -> state MUST now live safely in IDB
    local.removeItem(LEGACY_V3_STORAGE_KEY);
    local.removeItem(LOCAL_STORAGE_KEY);
    const fromIdbAfterV3 = await loadPersistedState();
    expect(fromIdbAfterV3).not.toBeNull();
    expect(fromIdbAfterV3!.studentProfile.streakDays).toBe(14);
    expect(fromIdbAfterV3!.aiConfig.geminiApiKey).toBe('AIzaSy-MIGRATE-V3-TO-IDB');

    // 2) Fresh IDB + legacy v4 archive in localStorage -> auto-migrates into IDB
    resetIdbConnectionCache();
    const idb2 = createMemoryIdbHarness();
    const local2 = createQuotaStorage();
    Object.defineProperty(globalThis, 'indexedDB', {
      value: idb2.factory,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: local2, indexedDB: idb2.factory },
      configurable: true,
      writable: true,
    });

    const v4State: StudyAppState = {
      ...formal,
      version: 4,
      theme: 'light',
      studentProfile: { ...formal.studentProfile, streakDays: 23 },
    };
    local2.setItem(LOCAL_STORAGE_KEY, JSON.stringify(v4State));

    const migratedV4 = await loadPersistedState();
    expect(migratedV4!.studentProfile.streakDays).toBe(23);

    // Verify IDB takes precedence over older localStorage payload
    const newerInIdb: StudyAppState = {
      ...v4State,
      studentProfile: { ...v4State.studentProfile, streakDays: 99 },
    };
    await savePersistedState(newerInIdb);
    // Deliberately write stale older data into localStorage
    local2.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify({ ...v4State, studentProfile: { ...v4State.studentProfile, streakDays: 5 } })
    );

    const prioritized = await loadPersistedState();
    expect(prioritized!.studentProfile.streakDays).toBe(99);
  });

  it('rotates 7-day rolling snapshots (`qinghe-backup-YYYY-MM-DD`) in IDB backups store, rejects traversal, and restores cleanly', async () => {
    const idb = createMemoryIdbHarness();
    const local = createQuotaStorage();

    Object.defineProperty(globalThis, 'indexedDB', {
      value: idb.factory,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: local, indexedDB: idb.factory },
      configurable: true,
      writable: true,
    });

    const base = createFreshFormalStudyState();

    // Seed 10 consecutive days (2026-12-10 .. 2026-12-19)
    for (let day = 10; day <= 19; day += 1) {
      const dateKey = `2026-12-${String(day).padStart(2, '0')}`;
      const dayState: StudyAppState = {
        ...base,
        studentProfile: { ...base.studentProfile, streakDays: day },
        lastSyncedAt: `${dateKey}T22:00:00.000Z`,
      };
      const snap = await createWebRollingBackup(dayState, dateKey);
      expect(snap).not.toBeNull();
      expect(snap!.dateKey).toBe(dateKey);
      expect(snap!.fileName).toBe(`qinghe-backup-${dateKey}.json`);
    }

    // Inject malformed/path-traversal key directly into IDB backups store to verify pruning
    const backupsMap = idb.databases.get(IDB_DATABASE_NAME)!.stores.get(IDB_BACKUPS_STORE)!;
    backupsMap.set('../evil-traversal.json', { state: base });

    // Upsert day 20 -> should prune malformed key + keep strictly newest 7 days (12-14 .. 12-20)
    await upsertIdbRollingBackup(
      {
        ...base,
        studentProfile: { ...base.studentProfile, streakDays: 20 },
        lastSyncedAt: '2026-12-20T22:00:00.000Z',
      },
      { dateKey: '2026-12-20' }
    );

    const remainingRawKeys = Array.from(backupsMap.keys()).sort();
    expect(remainingRawKeys).toEqual([
      'qinghe-backup-2026-12-14',
      'qinghe-backup-2026-12-15',
      'qinghe-backup-2026-12-16',
      'qinghe-backup-2026-12-17',
      'qinghe-backup-2026-12-18',
      'qinghe-backup-2026-12-19',
      'qinghe-backup-2026-12-20',
    ]);

    const listed = await listWebRollingBackups();
    expect(listed).toHaveLength(7);
    expect(listed.map((s) => s.dateKey)).toEqual([
      '2026-12-20',
      '2026-12-19',
      '2026-12-18',
      '2026-12-17',
      '2026-12-16',
      '2026-12-15',
      '2026-12-14',
    ]);
    expect(listed[0].streakDays).toBe(20);
    expect(listed[0].sizeBytes).toBeGreaterThan(0);

    // Malformed / traversal restore attempts must be strictly rejected
    for (const badName of [
      '',
      '../qinghe-study-state.json',
      '..\\qinghe-study-state.json',
      'qinghe-backup-2026-12-19.json/../../etc/passwd',
      'qinghe-backup-26-12-19.json',
      'qinghe-backup-2026-12-19.txt',
      'evil.json',
    ]) {
      const badRes = await restoreWebRollingBackup(badName);
      expect(badRes.ok).toBe(false);
      expect(badRes.error).toBeTruthy();
    }

    // Valid restore works with both `qinghe-backup-YYYY-MM-DD.json` and `qinghe-backup-YYYY-MM-DD`
    const restoredWithExt = await restoreWebRollingBackup('qinghe-backup-2026-12-16.json');
    expect(restoredWithExt.ok).toBe(true);
    expect(restoredWithExt.state?.studentProfile.streakDays).toBe(16);

    const restoredBare = await loadIdbRollingBackup('qinghe-backup-2026-12-18');
    expect(restoredBare.ok).toBe(true);
    expect(restoredBare.state?.studentProfile.streakDays).toBe(18);

    const directList = await listIdbRollingBackups();
    expect(directList).toHaveLength(7);
  });

  it('supports localStorage without IDB and stays immune to QuotaExceededError', async () => {
    // An unsupported API is distinct from a failed read of an existing database.
    const normalLocal = createQuotaStorage();

    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: normalLocal },
      configurable: true,
      writable: true,
    });

    const formal = createFreshFormalStudyState();
    const stateA: StudyAppState = {
      ...formal,
      theme: 'dark',
      studentProfile: { ...formal.studentProfile, streakDays: 11 },
    };

    await expect(savePersistedState(stateA)).resolves.toBeUndefined();
    const loadedFallback = await loadPersistedState();
    expect(loadedFallback).not.toBeNull();
    expect(loadedFallback!.studentProfile.streakDays).toBe(11);
    expect(loadedFallback!.theme).toBe('dark');

    // 2) IDB healthy + localStorage ALWAYS throws QuotaExceededError -> zero throw, zero data loss
    resetIdbConnectionCache();
    const healthyIdb = createMemoryIdbHarness();
    const fullQuotaLocal = createQuotaStorage({ alwaysThrowQuota: true });

    Object.defineProperty(globalThis, 'indexedDB', {
      value: healthyIdb.factory,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: fullQuotaLocal, indexedDB: healthyIdb.factory },
      configurable: true,
      writable: true,
    });

    // Both small (<3.5MB) and large (>6MB) states succeed cleanly via IDB despite localStorage QuotaExceededError
    const stateSmall: StudyAppState = {
      ...formal,
      studentProfile: { ...formal.studentProfile, streakDays: 31 },
    };
    await expect(savePersistedState(stateSmall)).resolves.toBeUndefined();
    const loadedSmall = await loadPersistedState();
    expect(loadedSmall!.studentProfile.streakDays).toBe(31);

    const { state: heavyState, expectedImageA } = buildHeavyStateOver6MB();
    await expect(savePersistedState(heavyState)).resolves.toBeUndefined();
    const loadedHeavy = await loadPersistedState();
    expect(loadedHeavy!.activeQuiz?.answers[heavyState.questions[0].id]?.imageDataUrl).toBe(
      expectedImageA
    );

    // Direct readStateFromIdb also confirms intact payload
    const rawIdb = await readStateFromIdb();
    expect(rawIdb?.studentProfile?.streakDays).toBe(42);

    // 3) Both IDB write fails AND localStorage throws QuotaExceededError -> still resolves gracefully
    healthyIdb.faults.failWrite = true;
    await expect(savePersistedState(stateSmall)).resolves.toBeUndefined();
  });
});

describe('Wave 7 (v3.3.0) PWA Service Worker & Manifest contracts', () => {
  it('guards Service Worker registration against file:/Electron and wires qh:sw-update-available + SKIP_WAITING', async () => {
    const projectRoot = path.resolve(__dirname, '../..');
    const swSource = fs.readFileSync(path.join(projectRoot, 'public/sw.js'), 'utf8');
    const manifestRaw = fs.readFileSync(
      path.join(projectRoot, 'public/manifest.webmanifest'),
      'utf8'
    );
    const manifest = JSON.parse(manifestRaw) as {
      name: string;
      display: string;
      icons: Array<{ sizes: string; purpose: string }>;
    };

    const pkg = JSON.parse(
      fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8')
    ) as { version: string };

    expect(swSource).toContain(`const CACHE_NAME = 'qinghe-study-os-cache-v${pkg.version}';`);
    expect(swSource).toContain('SKIP_WAITING');
    expect(swSource).toContain('127.0.0.1');
    expect(swSource).toContain('localhost');
    expect(swSource).toContain("request.method !== 'GET'");
    expect(swSource).toContain('url.origin !== self.location.origin');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    // Disallowed under file: protocol
    const events: string[] = [];
    const postedMessages: unknown[] = [];
    const mockWaitingWorker = {
      state: 'installed',
      postMessage: (msg: unknown) => postedMessages.push(msg),
    } as unknown as ServiceWorker;
    const mockRegistration = {
      waiting: mockWaitingWorker,
      installing: null,
      addEventListener: () => undefined,
      update: async () => undefined,
    } as unknown as ServiceWorkerRegistration;

    Object.defineProperty(globalThis, 'document', {
      value: { readyState: 'complete' },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        serviceWorker: {
          controller: {} as ServiceWorker,
          register: async () => mockRegistration,
          addEventListener: () => undefined,
        },
      },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {
        location: { protocol: 'file:', hash: '', reload: () => undefined },
        dispatchEvent: (ev: Event) => {
          events.push(ev.type);
          return true;
        },
        addEventListener: () => undefined,
      },
      configurable: true,
      writable: true,
    });

    expect(isEligibleForPwaServiceWorker()).toBe(false);
    expect(await registerPwaServiceWorker()).toBeNull();

    // Allowed on HTTPS web (non-Electron) -> emits qh:sw-update-available and applies SKIP_WAITING
    (globalThis.window as unknown as { location: { protocol: string; hash: string } }).location.protocol =
      'https:';
    expect(isEligibleForPwaServiceWorker()).toBe(true);

    const reg = await registerPwaServiceWorker();
    expect(reg).toBe(mockRegistration);
    expect(events).toContain(SW_UPDATE_AVAILABLE_EVENT);
    expect(hasPendingPwaUpdate()).toBe(true);

    expect(applyPwaUpdate()).toBe(true);
    expect(postedMessages).toEqual([{ type: 'SKIP_WAITING' }]);
  });
});
