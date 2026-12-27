import { performance } from 'node:perf_hooks';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { computeMilestoneCalendarSummary } from '../components/analytics/MilestoneCalendarCard';
import { ARSENAL_PACK_CATALOG, loadArsenalPack } from '../data/arsenal';
import { createFreshFormalStudyState } from '../data/seedData';
import {
  NJU_BIOLOGY_BENCHMARKS,
  calculateRetrievability,
  computeFourSubjectRadarSummary,
  isFlashcardDue,
  previewFlashcardIntervals,
  reviewFlashcard,
} from '../services/fsrs';
import {
  IDB_BACKUPS_STORE,
  IDB_DATABASE_NAME,
  IDB_STATE_STORE,
  resetIdbConnectionCache,
} from '../services/idbStorage';
import {
  buildLocalRagIndex,
  clearLocalRagIndex,
  formatRagContextForPrompt,
  getRagIndexStats,
  loadLocalRagIndex,
  saveLocalRagIndex,
  searchLocalRagIndex,
} from '../services/localRag';
import {
  MISTAKE_REASON_ORDER,
  assembleMistakeSurgeryQuestions,
  buildMistakeDnaClusters,
  getDominantMistakeCluster,
} from '../services/mistakeDna';
import { addDays } from '../services/planner';
import {
  LEGACY_V3_STORAGE_KEY,
  LOCAL_STORAGE_KEY,
  createWebRollingBackup,
  exportStateToJson,
  listWebRollingBackups,
  loadPersistedState,
  migrateAndHydrateState,
  parseImportedStateJson,
  restoreWebRollingBackup,
  savePersistedState,
  savePreSwitchBackup,
  type StorageLike,
} from '../services/storage';
import type {
  DailyStat,
  FSRSRating,
  FlashcardItem,
  FullMockExamReport,
  FullMockSubject,
  HeatmapDayEntry,
  LocalVaultFile,
  MistakeErrorTag,
  MistakeItem,
  MistakeReasonTag,
  Question,
  RagDocumentChunk,
  StudyAppState,
} from '../types';

// ============================================================================
// Recursive Zero-NaN / Zero-Infinity Deep Assertion Helper
// ============================================================================

function assertDeepNoNaN(value: unknown, path = 'root'): void {
  if (typeof value === 'number') {
    expect(Number.isNaN(value), `Unexpected NaN at ${path}`).toBe(false);
    expect(Number.isFinite(value), `Unexpected non-finite number at ${path}: ${value}`).toBe(true);
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertDeepNoNaN(value[i], `${path}[${i}]`);
    }
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      assertDeepNoNaN(v, `${path}.${k}`);
    }
  }
}

// ============================================================================
// In-Memory IndexedDB & Quota-Bounded localStorage Shims (Zero Dependencies)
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
          req.error = new DOMException('Simulated IDB open failure', 'SecurityError');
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
            // No-op
          },
          transaction(storeNames: string | string[]) {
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
                        throw new DOMException('Simulated IDB QuotaExceededError', 'QuotaExceededError');
                      }
                      if (!isWrite && faults.failRead) {
                        throw new DOMException('Simulated IDB read failure', 'UnknownError');
                      }
                      succeed(exec());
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
}): StorageLike & Storage & { _map: Map<string, string>; totalBytes: () => number } {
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
    get length() {
      return map.size;
    },
    key: (idx: number) => Array.from(map.keys())[idx] ?? null,
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? (map.get(key) ?? null) : null),
    setItem: (key: string, value: string) => {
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
    removeItem: (key: string) => {
      map.delete(key);
    },
    _map: map,
    totalBytes,
  };
}

// ============================================================================
// Realistic 357-Day Full-Load StudyAppState & 120-Chunk Bilingual RAG Corpus
// ============================================================================

const BENCHMARK_NOW = new Date('2027-12-10T10:00:00.000Z');
const PLAN_START_DATE = '2026-12-27'; // 357 days inclusive through 2027-12-18
const EXAM_TARGET_DATE = '2027-12-18';

async function buildFullLoad357DayFixture(): Promise<{
  state: StudyAppState;
  ragChunks: RagDocumentChunk[];
}> {
  const base = createFreshFormalStudyState();

  // Load all 6 official Arsenal packs to mirror a real fully-loaded 357-day candidate archive
  const [
    vocabPack,
    readingsPack,
    mathMotherPack,
    bioCardsPack,
    bioExpPack,
    politicsTrapsPack,
  ] = await Promise.all([
    loadArsenalPack('eng1_vocab_1200'),
    loadArsenalPack('eng1_readings_20'),
    loadArsenalPack('math2_mother_120'),
    loadArsenalPack('nju_bio_500_cards'),
    loadArsenalPack('nju_bio_exp_20'),
    loadArsenalPack('politics_traps_150'),
  ]);

  expect(vocabPack.packId).toBe('eng1_vocab_1200');
  expect(readingsPack.packId).toBe('eng1_readings_20');
  expect(mathMotherPack.packId).toBe('math2_mother_120');
  expect(bioCardsPack.packId).toBe('nju_bio_500_cards');
  expect(bioExpPack.packId).toBe('nju_bio_exp_20');
  expect(politicsTrapsPack.packId).toBe('politics_traps_150');

  // 1) Merge real questions from base + all question arsenal packs
  const questionMap = new Map<string, Question>();
  const addQuestions = (items: Question[]) => {
    for (const q of items) {
      if (!questionMap.has(q.id)) {
        questionMap.set(q.id, q);
      }
    }
  };
  addQuestions(base.questions);
  if (readingsPack.packId === 'eng1_readings_20') addQuestions(readingsPack.questions);
  if (mathMotherPack.packId === 'math2_mother_120') addQuestions(mathMotherPack.questions);
  if (politicsTrapsPack.packId === 'politics_traps_150') addQuestions(politicsTrapsPack.questions);
  const allQuestions = Array.from(questionMap.values());

  // 2) Build exact 2,000 FSRS flashcards across all 4 decks & all 4 FSRS states
  const rawFlashcards: FlashcardItem[] = [...base.flashcards];
  const seenCardIds = new Set(rawFlashcards.map((c) => c.id));
  const pushArsenalCards = (seeds: Omit<FlashcardItem, 'fsrs'>[]) => {
    for (const seed of seeds) {
      if (seenCardIds.has(seed.id)) continue;
      seenCardIds.add(seed.id);
      rawFlashcards.push({
        ...seed,
        fsrs: {
          stability: 3.5,
          difficultyScore: 5.0,
          nextReviewAt: BENCHMARK_NOW.toISOString(),
          reps: 1,
          lapses: 0,
          state: 'review',
        },
      });
    }
  };
  if (vocabPack.packId === 'eng1_vocab_1200') pushArsenalCards(vocabPack.flashcards);
  if (bioCardsPack.packId === 'nju_bio_500_cards') pushArsenalCards(bioCardsPack.flashcards);

  // Pad cleanly to exact 2,000 cards with custom Kaoyan formula/bio cards
  let padIdx = 1;
  while (rawFlashcards.length < 2000) {
    const id = `fc-full-load-pad-${padIdx}`;
    rawFlashcards.push({
      id,
      deck: padIdx % 2 === 0 ? 'math_formula' : 'custom',
      courseId: padIdx % 2 === 0 ? 'course-math2' : 'course-nju-bio',
      front:
        padIdx % 2 === 0
          ? `数学二二级结论速记卡 #${padIdx}`
          : `南大生物学高频实验对照卡 #${padIdx}`,
      back:
        padIdx % 2 === 0
          ? `区间再现、Wallis 点火公式与特征值迹/行列式关系第 ${padIdx} 条。`
          : `分子生物学敲除回补、Co-IP 阳性/阴性对照规范第 ${padIdx} 条。`,
      tags: ['full_load_357', padIdx % 2 === 0 ? 'math2' : 'nju_bio'],
      fsrs: {
        stability: 4.2,
        difficultyScore: 5.2,
        nextReviewAt: BENCHMARK_NOW.toISOString(),
        reps: 2,
        lapses: 0,
        state: 'review',
      },
    });
    padIdx += 1;
  }

  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const flashcards: FlashcardItem[] = rawFlashcards.slice(0, 2000).map((card, idx) => {
    const bucket = idx % 10;
    // 45% due (new / learning / relearning / overdue review), 55% future review
    if (bucket === 0) {
      return {
        ...card,
        fsrs: {
          stability: 0,
          difficultyScore: 5.4,
          nextReviewAt: new Date(BENCHMARK_NOW.getTime() - 2 * MS_PER_DAY).toISOString(),
          reps: 0,
          lapses: 0,
          state: 'new',
        },
      };
    }
    if (bucket === 1) {
      return {
        ...card,
        fsrs: {
          stability: 1.4,
          difficultyScore: 6.2,
          lastReviewedAt: new Date(BENCHMARK_NOW.getTime() - 2 * MS_PER_DAY).toISOString(),
          nextReviewAt: new Date(BENCHMARK_NOW.getTime() - 6 * 3600 * 1000).toISOString(),
          reps: 2,
          lapses: 0,
          state: 'learning',
        },
      };
    }
    if (bucket === 2) {
      return {
        ...card,
        fsrs: {
          stability: 0.9,
          difficultyScore: 7.4,
          lastReviewedAt: new Date(BENCHMARK_NOW.getTime() - 1 * MS_PER_DAY).toISOString(),
          nextReviewAt: new Date(BENCHMARK_NOW.getTime() - 3 * 3600 * 1000).toISOString(),
          reps: 4,
          lapses: 2,
          state: 'relearning',
        },
      };
    }
    if (bucket === 3 || bucket === 4) {
      return {
        ...card,
        fsrs: {
          stability: 6.5 + (idx % 12),
          difficultyScore: 4.8 + (idx % 4) * 0.4,
          lastReviewedAt: new Date(BENCHMARK_NOW.getTime() - (8 + (idx % 7)) * MS_PER_DAY).toISOString(),
          nextReviewAt: new Date(BENCHMARK_NOW.getTime() - (1 + (idx % 3)) * MS_PER_DAY).toISOString(),
          reps: 5 + (idx % 4),
          lapses: idx % 5 === 0 ? 1 : 0,
          state: 'review',
        },
      };
    }
    return {
      ...card,
      fsrs: {
        stability: 14 + (idx % 40),
        difficultyScore: 3.6 + (idx % 5) * 0.5,
        lastReviewedAt: new Date(BENCHMARK_NOW.getTime() - (2 + (idx % 5)) * MS_PER_DAY).toISOString(),
        nextReviewAt: new Date(BENCHMARK_NOW.getTime() + (3 + (idx % 25)) * MS_PER_DAY).toISOString(),
        reps: 6 + (idx % 6),
        lapses: 0,
        state: 'review',
      },
    };
  });

  // 3) Build exact 357 consecutive days of heatmapHistory + dailyStats
  const heatmapHistory: Record<string, HeatmapDayEntry> = {};
  const dailyStats: DailyStat[] = [];
  for (let d = 0; d < 357; d += 1) {
    const dateKey = addDays(PLAN_START_DATE, d);
    const wave = d % 7;
    // Mix ahead/on_track/behind weekly rhythms naturally across 51 weeks
    const weekIdx = Math.floor(d / 7);
    const weekFactor = weekIdx % 6 === 5 ? 0.68 : weekIdx % 3 === 0 ? 1.2 : 0.96;
    const focusMinutes =
      wave === 6 ? Math.round(110 * weekFactor) : Math.round((215 + (d % 5) * 18) * weekFactor);
    const tasksDone = wave === 6 ? 2 : 4 + (d % 3);
    const quizzesDone = d % 2 === 0 ? 1 : 2;
    const vocabDone = 35 + (d % 6) * 5;
    const breakages = d % 47 === 0 ? 1 : 0;

    heatmapHistory[dateKey] = {
      focusMinutes,
      tasksDone,
      quizzesDone,
      vocabDone,
      breakages,
    };
    dailyStats.push({
      date: dateKey,
      focusMinutes,
      targetMinutes: 240,
      tasksCompleted: tasksDone,
      tasksPlanned: tasksDone + (d % 4 === 0 ? 1 : 0),
      distractionCount: d % 9 === 0 ? 2 : 0,
      distractionMinutes: d % 9 === 0 ? 6 : 0,
      quizAvgScore: 76 + (d % 21),
      masteryDelta: 1 + (d % 3),
    });
  }

  // 4) Build exact 300 mistakes covering all 4 courses and all 5 Mistake DNA tags
  const byCourseQuestions: Record<string, Question[]> = {
    'course-math2': allQuestions.filter((q) => q.courseId === 'course-math2'),
    'course-eng1': allQuestions.filter((q) => q.courseId === 'course-eng1'),
    'course-nju-bio': allQuestions.filter((q) => q.courseId === 'course-nju-bio'),
    'course-politics': allQuestions.filter((q) => q.courseId === 'course-politics'),
  };
  const courseOrder = ['course-math2', 'course-eng1', 'course-nju-bio', 'course-politics'] as const;
  const tagToErrorTag: Record<MistakeReasonTag, MistakeErrorTag> = {
    concept_gap: '概念混淆',
    calculation_slip: '计算失误',
    misread_condition: '审题漏条件',
    stuck_strategy: '思路卡壳',
    memory_lapse: '公式忘背',
  };
  const tagDistribution: MistakeReasonTag[] = [
    ...Array<MistakeReasonTag>(72).fill('calculation_slip'),
    ...Array<MistakeReasonTag>(66).fill('concept_gap'),
    ...Array<MistakeReasonTag>(60).fill('misread_condition'),
    ...Array<MistakeReasonTag>(54).fill('stuck_strategy'),
    ...Array<MistakeReasonTag>(48).fill('memory_lapse'),
  ];
  expect(tagDistribution).toHaveLength(300);

  const mistakes: MistakeItem[] = tagDistribution.map((reasonTag, idx) => {
    const courseId = courseOrder[idx % 4];
    const pool = byCourseQuestions[courseId];
    const q = pool[idx % pool.length];
    const resolved = idx % 10 >= 7; // 70% unresolved (210), 30% resolved (90)
    // Mix explicit reasonTag (80%) and heuristic auto-inference (20%) to exercise both branches
    const explicitTag = idx % 5 !== 0 ? reasonTag : undefined;
    return {
      id: `m-357-${String(idx + 1).padStart(3, '0')}`,
      questionId: q.id,
      courseId: q.courseId,
      nodeId: q.nodeId,
      wrongAnswer: q.type === 'multi' ? ['A', 'C'] : 'B',
      errorTag: tagToErrorTag[reasonTag],
      ...(explicitTag ? { reasonTag: explicitTag } : {}),
      aiDiagnosis: `第 ${idx + 1} 题归因复盘：对应「${tagToErrorTag[reasonTag]}」高频失分模式。`,
      wrongCount: 1 + (idx % 5),
      resolved,
      lastWrongAt: new Date(BENCHMARK_NOW.getTime() - (idx % 45) * MS_PER_DAY).toISOString(),
      nextReviewAt: new Date(BENCHMARK_NOW.getTime() + ((idx % 9) - 4) * MS_PER_DAY).toISOString(),
    };
  });

  // 5) Build exact 30 four-subject full mock exam reports across all 4 subjects
  const subjectCycle: FullMockSubject[] = [
    'politics_100',
    'english1_100',
    'math2_150',
    'nju_bio_150',
  ];
  const fullMockReports: FullMockExamReport[] = Array.from({ length: 30 }, (_, idx) => {
    const subject = subjectCycle[idx % 4];
    const bench = NJU_BIOLOGY_BENCHMARKS[subject];
    const progressRatio = 0.64 + (idx / 29) * 0.24; // gradual upward trajectory across 357 days
    const scaledScore = Math.round(bench.maxScore * progressRatio * 10) / 10;
    const dayOffset = Math.min(350, 20 + idx * 11);
    const completedDate = addDays(PLAN_START_DATE, dayOffset);

    return {
      id: `fmock-357-${String(idx + 1).padStart(2, '0')}`,
      subject,
      title: `${bench.shortTitle}全真模考 #${idx + 1}`,
      completedAt: `${completedDate}T11:30:00.000Z`,
      durationUsedMinutes: 158 + (idx % 20),
      scaledScore,
      maxScore: bench.maxScore,
      passLine: bench.passLine,
      safeLine: bench.safeLine,
      sectionScores: [
        {
          label: '客观选择模块',
          earned: Math.round(scaledScore * 0.52 * 10) / 10,
          total: Math.round(bench.maxScore * 0.52),
          accuracy: Math.min(100, Math.round(progressRatio * 100)),
        },
        {
          label: '主观综合解答模块',
          earned: Math.round(scaledScore * 0.48 * 10) / 10,
          total: Math.round(bench.maxScore * 0.48),
          accuracy: Math.min(100, Math.round((progressRatio - 0.03) * 100)),
        },
      ],
      njuGapSummary:
        scaledScore >= bench.safeLine
          ? `高于南大稳录线 ${(scaledScore - bench.safeLine).toFixed(1)} 分`
          : `距南大稳录线尚差 ${(bench.safeLine - scaledScore).toFixed(1)} 分`,
      topRoiTopics: [bench.shortTitle, '核心高频错题复盘'],
    };
  });

  // 6) Mark realistic node progress across all 38 nodes
  const nodes = base.nodes.map((node, idx) => ({
    ...node,
    mastery: 66 + ((idx * 7) % 31), // 66..96 (many >= 75 mastered)
    fsrs: {
      stability: 8 + (idx % 18),
      difficultyScore: 4.5 + (idx % 4) * 0.5,
      lastReviewedAt: new Date(BENCHMARK_NOW.getTime() - (idx % 9) * MS_PER_DAY).toISOString(),
      nextReviewAt: new Date(BENCHMARK_NOW.getTime() + ((idx % 11) - 3) * MS_PER_DAY).toISOString(),
      reps: 5 + (idx % 8),
      lapses: idx % 7 === 0 ? 1 : 0,
      state: 'review' as const,
    },
  }));

  // 7) Local vault metadata + 120 realistic bilingual RAG document chunks
  const localVaultFiles: LocalVaultFile[] = Array.from({ length: 24 }, (_, idx) => ({
    id: `vault-file-${idx + 1}`,
    name: `考研核心讲义_${String(idx + 1).padStart(2, '0')}.md`,
    relativePath: `kaoyan28/notes/note-${idx + 1}.md`,
    absolutePath: `/Users/student/KaoyanVault/notes/note-${idx + 1}.md`,
    folderGroup: ['数学二', '英语一', '南大生物', '考研政治'][idx % 4],
    ext: 'md',
    sizeBytes: 18_400 + idx * 512,
    modifiedAt: BENCHMARK_NOW.toISOString(),
  }));

  const topicTemplates = [
    {
      file: '高数强化讲义.pdf',
      rel: 'math2/高数强化讲义.pdf',
      body: (i: number) =>
        `第 ${i} 节 中值定理与泰勒展开。利用带佩亚诺余项的泰勒公式求解 0/0 型极限时，按分母最低阶展开并检验系数消去；二重积分极坐标变换务必乘雅可比因子 r，利用区域对称性与轮换对称性化简运算。Taylor expansion convergence and Lagrange mean value theorem proof strategy #${i}.`,
    },
    {
      file: '南大生物化学核心笔记.md',
      rel: 'bio/南大生物化学核心笔记.md',
      body: (i: number) =>
        `第 ${i} 节 糖酵解、三羧酸循环与氧化磷酸化偶联机制。己糖激酶、磷酸果糖激酶 PFK-1 与丙酮酸激酶为糖酵解三大不可逆限速酶；呼吸链复合物 I/III/IV 泵出质子建立电化学梯度驱动 F0F1 ATP synthase 旋转催化。Mitochondrial chemiosmotic coupling and enzyme kinetics Km Vmax analysis #${i}.`,
    },
    {
      file: '考研英语一外刊精读笔记.md',
      rel: 'eng1/考研英语一外刊精读笔记.md',
      body: (i: number) =>
        `Passage ${i}: Academic reading comprehension focuses on identifying author attitude, concession clauses, and synonym paraphrasing. Transgenerational epigenetic priming in crops relies on chromatin remodeling and transcriptional memory under abiotic drought stress. 长难句先剥离插入语与非限制性定语从句抓取主干。`,
    },
    {
      file: '考研政治肖八肖四框架.md',
      rel: 'politics/考研政治肖八肖四框架.md',
      body: (i: number) =>
        `专题 ${i} 马克思主义基本原理与近代史纲要易混多选陷阱梳理。区分根本原因、直接原因、首要任务与主体地位，警惕绝对化表述偷换概念；材料分析题遵循原理阐释加材料映射加方法论启示三段式采分结构。`,
    },
  ];

  const ragChunks: RagDocumentChunk[] = Array.from({ length: 120 }, (_, idx) => {
    const tpl = topicTemplates[idx % 4];
    const seq = idx + 1;
    // Plant 3 distinct high-signal bilingual needle chunks for Top-5 precision verification
    if (idx === 17) {
      return {
        id: `rag-chunk-${seq}`,
        fileName: '南大生物化学核心笔记.md',
        relativePath: 'bio/南大生物化学核心笔记.md',
        pageOrSection: '§氧化磷酸化与寡霉素阻断机制',
        text: '寡霉素 Oligomycin 特异性结合线粒体 ATP 合酶 F0 亚基质子通道，直接阻断质子回流并导致氧化磷酸化与电子传递耗氧速率同步骤降；加入解偶联剂 DNP 后电子传递耗氧迅速恢复但能量以热能散失。',
        updatedAt: BENCHMARK_NOW.toISOString(),
      };
    }
    if (idx === 53) {
      return {
        id: `rag-chunk-${seq}`,
        fileName: '高数强化讲义.pdf',
        relativePath: 'math2/高数强化讲义.pdf',
        pageOrSection: 'P.88',
        text: '拉格朗日中值定理与柯西中值定理综合证明核心技巧：遇到双中值问题先区间拆分再用还原法构造辅助函数，遇到高阶导数不等式优先在端点处展开二阶带拉格朗日余项的泰勒公式并做差消去一阶导项。',
        updatedAt: BENCHMARK_NOW.toISOString(),
      };
    }
    if (idx === 91) {
      return {
        id: `rag-chunk-${seq}`,
        fileName: 'Nature_CRISPR_Review.md',
        relativePath: 'eng1/Nature_CRISPR_Review.md',
        pageOrSection: '§Prime Editing Off-Target Assay',
        text: 'Prime editing uses a catalytically impaired Cas9 nickase fused to an engineered reverse transcriptase programmed by a pegRNA, substantially minimizing double-strand breaks and bystander indels in crop genome engineering.',
        updatedAt: BENCHMARK_NOW.toISOString(),
      };
    }

    return {
      id: `rag-chunk-${seq}`,
      fileName: tpl.file,
      relativePath: tpl.rel,
      pageOrSection: idx % 4 === 0 ? `P.${seq}` : `§核心考点-${seq}`,
      text: tpl.body(seq),
      updatedAt: BENCHMARK_NOW.toISOString(),
    };
  });

  const allSixArsenalIds = ARSENAL_PACK_CATALOG.map((p) => p.id);
  expect(allSixArsenalIds).toHaveLength(6);

  const state: StudyAppState = {
    ...base,
    version: 4,
    profileMode: 'formal',
    onboardingCompleted: true,
    theme: 'dark',
    studentProfile: {
      ...base.studentProfile,
      name: '南大28考研满载压测档案',
      streakDays: 357,
      disciplineScore: 96,
      examTargetDate: EXAM_TARGET_DATE,
      studyStage: 'sprint',
    },
    nodes,
    questions: allQuestions,
    flashcards,
    mistakes,
    fullMockReports,
    heatmapHistory,
    dailyStats,
    installedArsenalPacks: [...allSixArsenalIds],
    localVaultPath: '/Users/student/KaoyanVault',
    localVaultFiles,
    localVaultSyncedAt: BENCHMARK_NOW.toISOString(),
    vocabReviewedToday: 60,
    lastSyncedAt: BENCHMARK_NOW.toISOString(),
  };

  return { state, ragChunks };
}

// ============================================================================
// Global Restoration Plumbing
// ============================================================================

const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalIndexedDbDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

function restoreGlobal(name: string, desc: PropertyDescriptor | undefined) {
  if (desc) {
    Object.defineProperty(globalThis, name, desc);
  } else {
    delete (globalThis as Record<string, unknown>)[name];
  }
}

let fullLoadState: StudyAppState;
let fullLoadRagChunks: RagDocumentChunk[];

beforeAll(async () => {
  const fixture = await buildFullLoad357DayFixture();
  fullLoadState = fixture.state;
  fullLoadRagChunks = fixture.ragChunks;
});

afterEach(() => {
  resetIdbConnectionCache();
  restoreGlobal('window', originalWindowDescriptor);
  restoreGlobal('indexedDB', originalIndexedDbDescriptor);
  restoreGlobal('localStorage', originalLocalStorageDescriptor);
});

describe('Wave 9 (v3.5.0) 357-Day Full-Load Performance & Chaos Resilience Benchmark', () => {
  it('validates the 357-day full-load archive dimensions (357d heatmap, 2,000 cards, 300 mistakes, 30 mocks, 6 arsenal packs, 120 RAG chunks)', () => {
    expect(Object.keys(fullLoadState.heatmapHistory)).toHaveLength(357);
    expect(fullLoadState.dailyStats).toHaveLength(357);
    expect(fullLoadState.flashcards).toHaveLength(2000);
    expect(fullLoadState.mistakes).toHaveLength(300);
    expect(fullLoadState.fullMockReports).toHaveLength(30);
    expect(fullLoadState.installedArsenalPacks).toHaveLength(6);
    expect(fullLoadRagChunks).toHaveLength(120);
  });

  it('persists & reads full-load state losslessly in IndexedDB shim and rotates 7-day rolling snapshots within perf budget', async () => {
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

    const tWrite0 = performance.now();
    await savePersistedState(fullLoadState);
    const idbWriteMs = performance.now() - tWrite0;

    const tRead0 = performance.now();
    const loaded = await loadPersistedState();
    const idbReadMs = performance.now() - tRead0;

    expect(loaded).not.toBeNull();
    expect(Object.keys(loaded!.heatmapHistory)).toHaveLength(357);
    expect(loaded!.flashcards).toHaveLength(2000);
    expect(loaded!.mistakes).toHaveLength(300);
    expect(loaded!.fullMockReports).toHaveLength(30);
    expect(loaded!.installedArsenalPacks).toHaveLength(6);
    expect(loaded!.studentProfile.streakDays).toBe(357);

    // 10-day rolling snapshot rotation -> strictly retains newest 7 days (2027-12-12 .. 2027-12-18)
    const tRotate0 = performance.now();
    for (let day = 9; day <= 18; day += 1) {
      const dateKey = `2027-12-${String(day).padStart(2, '0')}`;
      const daySnapshotState: StudyAppState = {
        ...fullLoadState,
        studentProfile: { ...fullLoadState.studentProfile, streakDays: 340 + day },
        lastSyncedAt: `${dateKey}T22:30:00.000Z`,
      };
      const snapInfo = await createWebRollingBackup(daySnapshotState, dateKey);
      expect(snapInfo).not.toBeNull();
      expect(snapInfo!.dateKey).toBe(dateKey);
    }
    const rolling10DaysMs = performance.now() - tRotate0;

    const backupsList = await listWebRollingBackups();
    expect(backupsList).toHaveLength(7);
    expect(backupsList.map((b) => b.dateKey)).toEqual([
      '2027-12-18',
      '2027-12-17',
      '2027-12-16',
      '2027-12-15',
      '2027-12-14',
      '2027-12-13',
      '2027-12-12',
    ]);

    const tRestore0 = performance.now();
    const restored = await restoreWebRollingBackup('qinghe-backup-2027-12-15.json');
    const restoreMs = performance.now() - tRestore0;
    expect(restored.ok).toBe(true);
    expect(restored.state).toBeDefined();
    expect(restored.state!.studentProfile.streakDays).toBe(355);
    expect(restored.state!.flashcards).toHaveLength(2000);
    expect(restored.state!.fullMockReports).toHaveLength(30);
    expect(Object.keys(restored.state!.heatmapHistory)).toHaveLength(357);

    const dbRecord = idb.databases.get(IDB_DATABASE_NAME);
    expect(dbRecord?.stores.get(IDB_STATE_STORE)?.size).toBe(1);
    expect(dbRecord?.stores.get(IDB_BACKUPS_STORE)?.size).toBe(7);

    console.info(
      `[perf:idb] write=${idbWriteMs.toFixed(2)}ms read=${idbReadMs.toFixed(2)}ms rotate10d=${rolling10DaysMs.toFixed(2)}ms restore=${restoreMs.toFixed(2)}ms`
    );

    expect(idbWriteMs).toBeLessThan(800);
    expect(idbReadMs).toBeLessThan(500);
    expect(rolling10DaysMs).toBeLessThan(2500);
    expect(restoreMs).toBeLessThan(500);
  });

  it('exports full-load JSON and hydrates/normalizes via migrateAndHydrateState & parseImportedStateJson losslessly', () => {
    const tExport0 = performance.now();
    const exportedJson = exportStateToJson(fullLoadState);
    const exportMs = performance.now() - tExport0;
    const sizeKB = Math.round(Buffer.byteLength(exportedJson, 'utf8') / 1024);

    const tImport0 = performance.now();
    const imported = parseImportedStateJson(exportedJson);
    const importHydrateMs = performance.now() - tImport0;

    expect(imported.ok).toBe(true);
    expect(imported.state).toBeDefined();
    const hydrated = imported.state!;

    // Direct migrateAndHydrateState timing on parsed object
    const parsedRaw = JSON.parse(exportedJson) as Partial<StudyAppState>;
    const tHydrateOnly0 = performance.now();
    const directHydrated = migrateAndHydrateState(parsedRaw);
    const hydrateOnlyMs = performance.now() - tHydrateOnly0;

    expect(directHydrated).not.toBeNull();
    expect(hydrated.version).toBe(4);
    expect(hydrated.fullMockReports).toHaveLength(30);
    expect(hydrated.fullMockReports.map((r) => r.id)).toEqual(
      fullLoadState.fullMockReports.map((r) => r.id)
    );
    expect(Object.keys(hydrated.heatmapHistory)).toHaveLength(357);
    expect(hydrated.heatmapHistory[PLAN_START_DATE]).toEqual(
      fullLoadState.heatmapHistory[PLAN_START_DATE]
    );
    expect(hydrated.heatmapHistory[EXAM_TARGET_DATE]).toEqual(
      fullLoadState.heatmapHistory[EXAM_TARGET_DATE]
    );
    expect(hydrated.flashcards).toHaveLength(2000);
    expect(hydrated.mistakes).toHaveLength(300);
    expect(hydrated.installedArsenalPacks).toEqual(fullLoadState.installedArsenalPacks);

    console.info(
      `[perf:json] payload=${sizeKB}KB export=${exportMs.toFixed(2)}ms parse+hydrate=${importHydrateMs.toFixed(2)}ms hydrateOnly=${hydrateOnlyMs.toFixed(2)}ms`
    );

    expect(sizeKB).toBeGreaterThan(500);
    expect(exportMs).toBeLessThan(300);
    expect(importHydrateMs).toBeLessThan(300);
    expect(hydrateOnlyMs).toBeLessThan(200);
  });

  it('filters 2,000 FSRS flashcards for due items and executes 200 batch reviewFlashcard updates with 0 NaN', () => {
    const tFilter0 = performance.now();
    const dueCards = fullLoadState.flashcards.filter((card) =>
      isFlashcardDue(card, BENCHMARK_NOW)
    );
    const retrievabilities = fullLoadState.flashcards.map((card) =>
      calculateRetrievability(card.fsrs, BENCHMARK_NOW)
    );
    const filterMs = performance.now() - tFilter0;

    expect(dueCards.length).toBeGreaterThanOrEqual(800);
    expect(retrievabilities).toHaveLength(2000);
    assertDeepNoNaN(retrievabilities, 'fsrs.retrievabilities');

    const batchTargets = dueCards.slice(0, 200);
    const ratings: FSRSRating[] = [1, 2, 3, 4];

    const tReview0 = performance.now();
    const updatedBatch: FlashcardItem[] = [];
    for (let i = 0; i < batchTargets.length; i += 1) {
      const card = batchTargets[i];
      const previews = previewFlashcardIntervals(card.fsrs, BENCHMARK_NOW);
      expect(previews[1]).toBeTruthy();
      expect(previews[4]).toBeTruthy();
      const rating = ratings[i % 4];
      updatedBatch.push(reviewFlashcard(card, rating, BENCHMARK_NOW));
    }
    const batch200Ms = performance.now() - tReview0;

    expect(updatedBatch).toHaveLength(200);
    for (let i = 0; i < updatedBatch.length; i += 1) {
      const before = batchTargets[i];
      const after = updatedBatch[i];
      const rating = ratings[i % 4];
      assertDeepNoNaN(after.fsrs, `fsrs.updated[${i}]`);
      expect(after.fsrs.reps).toBe(before.fsrs.reps + 1);
      expect(after.fsrs.stability).toBeGreaterThan(0);
      expect(after.fsrs.difficultyScore).toBeGreaterThanOrEqual(1.5);
      expect(after.fsrs.difficultyScore).toBeLessThanOrEqual(9.8);
      expect(Date.parse(after.fsrs.nextReviewAt)).not.toBeNaN();
      if (rating === 1) {
        expect(after.fsrs.state).toBe('relearning');
        expect(after.fsrs.lapses).toBe(before.fsrs.lapses + 1);
      } else {
        expect(isFlashcardDue(after, BENCHMARK_NOW)).toBe(false);
      }
    }

    console.info(
      `[perf:fsrs] filter2000+retrievability=${filterMs.toFixed(2)}ms due=${dueCards.length} batch200Review=${batch200Ms.toFixed(2)}ms`
    );

    expect(filterMs).toBeLessThan(100);
    expect(batch200Ms).toBeLessThan(150);
  });

  it('clusters 300 4-subject mistakes across all 5 Mistake DNA tags and assembles 15-min surgical drills with 0 NaN', () => {
    const tDna0 = performance.now();
    const clusters = buildMistakeDnaClusters(
      fullLoadState.mistakes,
      fullLoadState.questions,
      fullLoadState.courses,
      fullLoadState.nodes
    );
    const dominant = getDominantMistakeCluster(clusters);
    const clusterMs = performance.now() - tDna0;

    expect(clusters).toHaveLength(5);
    assertDeepNoNaN(clusters, 'mistakeDna.clusters');
    expect(clusters.reduce((sum, c) => sum + c.count, 0)).toBe(300);
    expect(clusters.every((c) => c.count > 0 && c.unresolvedCount > 0)).toBe(true);
    expect(clusters.every((c) => c.sharePct > 0 && c.sharePct <= 100)).toBe(true);
    expect(clusters.every((c) => c.topCourseIds.length >= 1 && c.topNodeTitles.length >= 1)).toBe(
      true
    );
    expect(dominant).not.toBeNull();
    expect(dominant!.reasonTag).toBe('calculation_slip');

    const tSurgery0 = performance.now();
    const allDrill = assembleMistakeSurgeryQuestions(
      fullLoadState.mistakes,
      fullLoadState.questions
    );
    const perTagDrills = MISTAKE_REASON_ORDER.map((tag) =>
      assembleMistakeSurgeryQuestions(fullLoadState.mistakes, fullLoadState.questions, tag)
    );
    const surgeryMs = performance.now() - tSurgery0;

    expect(allDrill.questions).toHaveLength(6);
    expect(new Set(allDrill.questions.map((q) => q.id)).size).toBe(6);

    for (const drill of perTagDrills) {
      expect(drill.questions.length).toBeGreaterThanOrEqual(4);
      expect(drill.questions.length).toBeLessThanOrEqual(6);
      expect(new Set(drill.questions.map((q) => q.id)).size).toBe(drill.questions.length);
    }

    console.info(
      `[perf:dna] cluster300=${clusterMs.toFixed(2)}ms surgery6Drills=${surgeryMs.toFixed(2)}ms dominant=${dominant!.reasonTag}`
    );

    expect(clusterMs).toBeLessThan(80);
    expect(surgeryMs).toBeLessThan(80);
  });

  it('computes 500-point 4-subject radar summary over 30 full mock reports with 0 NaN', () => {
    const tRadar0 = performance.now();
    const radar = computeFourSubjectRadarSummary(fullLoadState.fullMockReports);
    const radarMs = performance.now() - tRadar0;

    assertDeepNoNaN(radar, 'fourSubjectRadar');
    expect(radar.totalReports).toBe(30);
    expect(radar.completedSubjectCount).toBe(4);
    expect(radar.hasAnyMock).toBe(true);
    expect(radar.isAllFourCompleted).toBe(true);
    expect(radar.maxTotal).toBe(500);
    expect(radar.passLine).toBe(340);
    expect(radar.safeLine).toBe(375);
    expect(radar.compositeTotal).toBeGreaterThan(300);
    expect(radar.compositeTotal).toBeLessThanOrEqual(500);
    expect(radar.bestCompositeTotal).toBeGreaterThanOrEqual(radar.compositeTotal);
    expect(radar.highestRoiSubject).not.toBeNull();
    expect(radar.subjects).toHaveLength(4);
    for (const slot of radar.subjects) {
      expect(slot.attempts).toBeGreaterThanOrEqual(7);
      expect(slot.latestScore).not.toBeNull();
      expect(slot.bestScore).not.toBeNull();
    }

    console.info(
      `[perf:radar] 30mocks=${radarMs.toFixed(2)}ms composite=${radar.compositeTotal}/500 status=${radar.compositeStatus}`
    );

    expect(radarMs).toBeLessThan(50);
  });

  it('computes 51-week / 357-day milestone calendar summary across the full preparation cycle with 0 NaN', () => {
    const tCal0 = performance.now();
    const summaryMid = computeMilestoneCalendarSummary(fullLoadState, '2027-07-01');
    const summaryLate = computeMilestoneCalendarSummary(fullLoadState, '2027-12-10');
    const summaryExamDay = computeMilestoneCalendarSummary(fullLoadState, EXAM_TARGET_DATE);
    const calMs = performance.now() - tCal0;

    for (const [label, summary] of [
      ['mid', summaryMid],
      ['late', summaryLate],
      ['examDay', summaryExamDay],
    ] as const) {
      assertDeepNoNaN(summary, `milestone.${label}`);
      expect(summary.totalDays).toBe(357);
      expect(summary.totalWeeks).toBe(51);
      expect(summary.weeks).toHaveLength(51);
      expect(summary.isZeroStart).toBe(false);
      expect(summary.totalRecordedMinutes).toBeGreaterThan(50_000);
      expect(summary.overallProgressPct).toBeGreaterThan(0);
      expect(summary.overallProgressPct).toBeLessThanOrEqual(100);
    }

    expect(summaryLate.currentWeekNumber).toBe(50);
    expect(summaryLate.daysRemaining).toBe(8);
    expect(summaryExamDay.currentWeekNumber).toBe(51);
    expect(summaryExamDay.daysRemaining).toBe(0);
    expect(
      summaryExamDay.paceCounts.ahead +
        summaryExamDay.paceCounts.on_track +
        summaryExamDay.paceCounts.behind
    ).toBe(51);

    console.info(
      `[perf:milestone] 3x51w=${calMs.toFixed(2)}ms totalMins=${summaryExamDay.totalRecordedMinutes} progress=${summaryExamDay.overallProgressPct}%`
    );

    expect(calMs).toBeLessThan(100);
  });

  it('indexes 120 bilingual chunks in localRag BM25 and executes accurate Top-5 retrieval within budget', () => {
    const tIndex0 = performance.now();
    const index = buildLocalRagIndex(fullLoadRagChunks);
    const indexMs = performance.now() - tIndex0;

    const stats = getRagIndexStats(index);
    expect(stats.totalChunks).toBe(120);
    expect(stats.totalFiles).toBeGreaterThanOrEqual(4);

    const tSearch0 = performance.now();
    const bioHits = searchLocalRagIndex(index, '寡霉素 Oligomycin F0 质子通道 DNP', 5);
    const mathHits = searchLocalRagIndex(index, '拉格朗日中值定理 柯西中值定理 泰勒公式 辅助函数', 5);
    const engHits = searchLocalRagIndex(index, 'prime editing Cas9 nickase pegRNA reverse transcriptase', 5);
    const searchMs = performance.now() - tSearch0;

    for (const [label, hits] of [
      ['bio', bioHits],
      ['math', mathHits],
      ['eng', engHits],
    ] as const) {
      expect(hits.length).toBeGreaterThanOrEqual(1);
      expect(hits.length).toBeLessThanOrEqual(5);
      assertDeepNoNaN(hits, `rag.${label}`);
      for (let i = 1; i < hits.length; i += 1) {
        expect(hits[i - 1].score).toBeGreaterThanOrEqual(hits[i].score);
      }
    }

    expect(bioHits[0].citation).toBe('[南大生物化学核心笔记.md · §氧化磷酸化与寡霉素阻断机制]');
    expect(mathHits[0].citation).toBe('[高数强化讲义.pdf · P.88]');
    expect(engHits[0].citation).toBe('[Nature_CRISPR_Review.md · §Prime Editing Off-Target Assay]');

    const promptCtx = formatRagContextForPrompt(bioHits, 1800);
    expect(promptCtx).toContain('[南大生物化学核心笔记.md · §氧化磷酸化与寡霉素阻断机制]');

    console.info(
      `[perf:rag] index120=${indexMs.toFixed(2)}ms search3xTop5=${searchMs.toFixed(2)}ms terms=${Object.keys(index.invertedIndex).length}`
    );

    expect(indexMs).toBeLessThan(200);
    expect(searchMs).toBeLessThan(60);
  });

  it('survives chaos injection: truncated JSON, NaN/Infinity fields, missing keys, and QuotaExceededError with 100% graceful recovery', async () => {
    // 1. Truncated & malformed JSON inputs never throw
    const malformedInputs = [
      '',
      '   ',
      '{"version":4,"courses":[{"id":"course-math2"', // truncated mid-stream
      'null',
      '[]',
      '"plain-string"',
      '{"version":4}', // missing courses & nodes
      '{"version":4,"courses":"not-an-array","nodes":[]}',
    ];
    for (const raw of malformedInputs) {
      const parsed = parseImportedStateJson(raw);
      expect(parsed.ok).toBe(false);
      expect(parsed.error).toBeTruthy();
    }

    // Manual import can upgrade a complete legacy archive,
    // while direct localStorage migration rejects unmigratable v1/v2 keys cleanly
    const legacyImportHealed = parseImportedStateJson(
      JSON.stringify({ ...createFreshFormalStudyState(), version: 1 })
    );
    expect(parseImportedStateJson('{"version":1,"courses":[],"nodes":[]}').ok).toBe(false);
    expect(legacyImportHealed.ok).toBe(true);
    expect(legacyImportHealed.state?.version).toBe(4);
    expect(migrateAndHydrateState({ version: 1, courses: [], nodes: [] })).toBeNull();
    expect(migrateAndHydrateState({ version: 2, courses: [], nodes: [] })).toBeNull();

    // 2. Dirty NaN / Infinity / corrupted types fed directly into migrateAndHydrateState
    expect(migrateAndHydrateState(null)).toBeNull();
    expect(migrateAndHydrateState(undefined)).toBeNull();
    const healedNanVersion = migrateAndHydrateState({
      version: Number.NaN,
      courses: [],
      nodes: [],
    });
    expect(healedNanVersion).not.toBeNull();
    expect(healedNanVersion!.version).toBe(4);
    expect(Number.isFinite(healedNanVersion!.version)).toBe(true);

    const base = createFreshFormalStudyState();
    const dirtyRaw = {
      version: 4,
      courses: base.courses,
      nodes: base.nodes.map((n, idx) =>
        idx === 0 ? { ...n, mastery: Number.NaN } : n
      ),
      // Deliberately omit most top-level fields & poison numeric configs with NaN/Infinity
      dailyVocabGoal: Number.NaN,
      vocabReviewedToday: Number.NEGATIVE_INFINITY,
      ambientVolume: Number.NaN,
      supervision: {
        idlePauseMinutes: Number.NaN,
        dailyBudgetMinutes: 240,
        studyTitleWhitelist: [null, 42, '', '  高数  '] as unknown as string[],
      },
      dailyContract: {
        morningVocabTarget: Number.NaN,
        memoryRescueThreshold: Number.POSITIVE_INFINITY,
      },
      installedArsenalPacks: [null, 123, '', 'math2_mother_120', 'math2_mother_120'] as unknown as string[],
      mistakes: 'corrupted-not-array' as unknown as MistakeItem[],
      heatmapHistory: {
        '2027-12-01': {
          focusMinutes: Number.NaN,
          tasksDone: Number.NaN,
          quizzesDone: 0,
          vocabDone: 10,
          breakages: 0,
        },
      },
      fullMockReports: [
        {
          id: 'dirty-nan-mock',
          subject: 'math2_150',
          title: '脏 NaN 模考记录',
          completedAt: '2027-12-01T11:30:00.000Z',
          durationUsedMinutes: 180,
          scaledScore: Number.NaN,
          maxScore: 150,
          passLine: 90,
          safeLine: 115,
          sectionScores: [],
          njuGapSummary: '',
          topRoiTopics: [],
        },
        fullLoadState.fullMockReports[0],
        { broken: true } as unknown as FullMockExamReport,
      ],
    } as unknown as Partial<StudyAppState>;

    const healed = migrateAndHydrateState(dirtyRaw);
    expect(healed).not.toBeNull();
    expect(healed!.version).toBe(4);
    expect(Number.isFinite(healed!.dailyVocabGoal)).toBe(true);
    expect(healed!.dailyVocabGoal).toBeGreaterThanOrEqual(5);
    expect(Number.isFinite(healed!.vocabReviewedToday)).toBe(true);
    expect(healed!.vocabReviewedToday).toBe(0);
    expect(Number.isFinite(healed!.ambientVolume)).toBe(true);
    expect(healed!.supervision.idlePauseMinutes).toBe(5);
    expect(healed!.supervision.studyTitleWhitelist).toEqual(['高数']);
    expect(Number.isFinite(healed!.dailyContract.morningVocabTarget)).toBe(true);
    expect(Number.isFinite(healed!.dailyContract.memoryRescueThreshold)).toBe(true);
    expect(healed!.installedArsenalPacks).toEqual(['math2_mother_120']);
    expect(Array.isArray(healed!.mistakes)).toBe(true);
    expect(healed!.flashcards.length).toBeGreaterThanOrEqual(base.flashcards.length);
    expect(healed!.questions.length).toBeGreaterThanOrEqual(base.questions.length);

    // Downstream radar & milestone analytics stay strictly 0 NaN even on dirty hydrated data
    const healedRadar = computeFourSubjectRadarSummary(healed!.fullMockReports);
    assertDeepNoNaN(healedRadar, 'chaos.healedRadar');
    expect(healedRadar.totalReports).toBe(1); // dirty NaN mock filtered cleanly

    const healedCalendar = computeMilestoneCalendarSummary(healed!, '2027-12-10');
    assertDeepNoNaN(healedCalendar, 'chaos.healedCalendar');

    // 3. Unreadable local archives are not a fresh install. Leave them intact for recovery.
    const idbClean = createMemoryIdbHarness();
    const corruptLocal = createQuotaStorage();
    corruptLocal.setItem(LOCAL_STORAGE_KEY, '{"version":4,"courses":[{"id":"broken');
    corruptLocal.setItem(LEGACY_V3_STORAGE_KEY, '{corrupted_v3');
    Object.defineProperty(globalThis, 'indexedDB', {
      value: idbClean.factory,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: corruptLocal, indexedDB: idbClean.factory },
      configurable: true,
      writable: true,
    });
    await expect(loadPersistedState()).rejects.toThrow();
    expect(corruptLocal.getItem(LOCAL_STORAGE_KEY)).toBe('{"version":4,"courses":[{"id":"broken');
    expect(corruptLocal.getItem(LEGACY_V3_STORAGE_KEY)).toBe('{corrupted_v3');

    // 4. QuotaExceededError chaos: localStorage ALWAYS throws, IDB succeeds losslessly
    resetIdbConnectionCache();
    const idbHealthy = createMemoryIdbHarness();
    const quotaLocal = createQuotaStorage({ alwaysThrowQuota: true });
    Object.defineProperty(globalThis, 'indexedDB', {
      value: idbHealthy.factory,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: quotaLocal, indexedDB: idbHealthy.factory },
      configurable: true,
      writable: true,
    });

    await expect(savePersistedState(fullLoadState)).resolves.toBeUndefined();
    const recoveredFromIdb = await loadPersistedState();
    expect(recoveredFromIdb).not.toBeNull();
    expect(recoveredFromIdb!.flashcards).toHaveLength(2000);
    expect(recoveredFromIdb!.fullMockReports).toHaveLength(30);
    expect(Object.keys(recoveredFromIdb!.heatmapHistory)).toHaveLength(357);

    // Pre-switch backup returns false gracefully under QuotaExceededError (never throws)
    expect(savePreSwitchBackup(fullLoadState, quotaLocal)).toBe(false);

    // Dual fault: BOTH IDB write fails with QuotaExceededError AND localStorage throws -> still resolves safely
    idbHealthy.faults.failWrite = true;
    await expect(savePersistedState(fullLoadState)).resolves.toBeUndefined();

    // 5. localRag QuotaExceededError step-down truncation resilience
    const tightRagStorage = createQuotaStorage({ maxBytes: 24 * 1024 });
    Object.defineProperty(globalThis, 'localStorage', {
      value: tightRagStorage,
      configurable: true,
      writable: true,
    });
    const ragIndex = buildLocalRagIndex(fullLoadRagChunks);
    const savedTight = saveLocalRagIndex(ragIndex);
    expect(savedTight.ok).toBe(true);
    expect(savedTight.truncated).toBe(true);
    expect(savedTight.storedChunks).toBeGreaterThan(0);
    expect(savedTight.storedChunks).toBeLessThan(120);

    const reloadedTight = loadLocalRagIndex();
    expect(getRagIndexStats(reloadedTight).totalChunks).toBe(savedTight.storedChunks);

    // Corrupted JSON in RAG storage heals to empty index cleanly
    tightRagStorage.setItem('qh_local_rag_index_v1', '{"chunks":[broken');
    expect(getRagIndexStats(loadLocalRagIndex()).totalChunks).toBe(0);
    clearLocalRagIndex();
  });
});
