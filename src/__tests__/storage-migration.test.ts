import { afterEach, describe, expect, it } from 'vitest';
import {
  OFFICIAL_CATALOG_REVISION,
  createDemoStudyState,
  createFreshFormalStudyState,
  createInitialStudyState,
  createSeedData,
} from '../data/seedData';
import { SUPPLEMENT_QUESTIONS } from '../data/supplementBank';
import {
  LEGACY_V3_STORAGE_KEY,
  clearPreSwitchBackup,
  hasMeaningfulUserProgress,
  hasPreSwitchBackup,
  loadPersistedState,
  loadPreSwitchBackup,
  migrateAndHydrateState,
  parseImportedStateJson,
  readPreSwitchSnapshot,
  savePreSwitchBackup,
  trySavePersistedState,
  type StorageLike,
} from '../services/storage';
import type {
  FullMockExamReport,
  InterviewSessionRecord,
  StudyAppState,
} from '../types';

function createMockStorage(): StorageLike & { _map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => (map.has(key) ? (map.get(key) ?? null) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
    _map: map,
  };
}

const originalWindow = (globalThis as { window?: unknown }).window;

afterEach(() => {
  if (originalWindow === undefined) {
    delete (globalThis as { window?: unknown }).window;
  } else {
    (globalThis as { window?: unknown }).window = originalWindow;
  }
});

describe('P0 formal zero-start vs explicit demo profile isolation', () => {
  it('protects a first unfinished quiz and never silently strips its photo to fit a quota', () => {
    const state = createFreshFormalStudyState();
    const storage = createMockStorage();
    expect(savePreSwitchBackup(state, storage)).toBe(true);
    const previous = new Map(storage._map);
    const q = state.questions[0];
    state.activeQuiz = {
      id: 'initial-quiz', title: '首测', mode: 'after_class', status: 'in_progress',
      nodeIds: [q.nodeId], questions: [q], passThreshold: 70, startedAt: new Date().toISOString(),
      answers: {
        [q.id]: {
          questionId: q.id, userAnswer: '', imageDataUrl: 'data:image/png;base64,PHOTO',
          isCorrect: false, score: 0, aiFeedback: '', answeredAt: new Date().toISOString(),
        },
      },
    };
    expect(hasMeaningfulUserProgress(state)).toBe(true);
    const write = storage.setItem;
    storage.setItem = (key, data) => {
      if (data.includes('base64,PHOTO')) throw new DOMException('full', 'QuotaExceededError');
      write(key, data);
    };
    expect(savePreSwitchBackup(state, storage)).toBe(false);
    expect(storage._map).toEqual(previous);
  });

  it('does not clear a newer backup if the previous restore finishes late', () => {
    const state = createFreshFormalStudyState();
    const storage = createMockStorage();
    expect(savePreSwitchBackup(state, storage)).toBe(true);
    const first = readPreSwitchSnapshot(storage)!;
    state.studentProfile.streakDays = 42;
    expect(savePreSwitchBackup(state, storage)).toBe(true);
    first.clearIfUnchanged();
    expect(loadPreSwitchBackup(storage)?.studentProfile.streakDays).toBe(42);
  });

  it('rejects a broken or unsupported import before replacing the current profile', () => {
    const state = createFreshFormalStudyState();
    for (const candidate of [
      { version: 4, courses: [], nodes: [] },
      { ...state, version: 5 },
      { ...state, version: '4' },
      { ...state, nodes: [{}] },
    ]) {
      expect(parseImportedStateJson(JSON.stringify(candidate)).ok).toBe(false);
    }
  });

  it('does not turn a delayed autosave after midnight into a new day of reviews', async () => {
    const state = createFreshFormalStudyState(new Date(2025, 0, 2));
    state.vocabReviewedToday = 14;
    state.heatmapHistory['2025-01-02'] = {
      focusMinutes: 0, tasksDone: 0, quizzesDone: 0, vocabDone: 14, breakages: 0,
    };
    (globalThis as { window?: unknown }).window = { localStorage: createMockStorage() };
    expect(await trySavePersistedState(state)).toBe(true);
    const restored = await loadPersistedState();
    expect(restored?.vocabReviewedToday).toBe(0);
    expect(restored?.heatmapHistory['2025-01-02']?.vocabDone).toBe(14);
  });

  it('reports an unsuccessful primary save and preserves the previous full copy', async () => {
    const localStorage = createMockStorage();
    const state = createFreshFormalStudyState();
    const browser = { localStorage };
    (globalThis as { window?: unknown }).window = browser;
    expect(await trySavePersistedState(state)).toBe(true);
    const previous = new Map(localStorage._map);
    localStorage.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
    expect(await trySavePersistedState(state)).toBe(false);
    expect(localStorage._map).toEqual(previous);
    (globalThis as { window?: unknown }).window = {
      localStorage: createMockStorage(),
      qingheDesktop: { isElectron: () => true, saveState: async () => ({ ok: false }) },
    };
    expect(await trySavePersistedState(state)).toBe(false);
  });

  it('starts brand-new formal profiles with zero fabricated history and complete study catalog', () => {
    const formal = createFreshFormalStudyState();
    const initial = createInitialStudyState();
    const aliasSeed = createSeedData();

    expect(formal.version).toBe(4);
    expect(formal.profileMode).toBe('formal');
    expect(initial.profileMode).toBe('formal');
    expect(aliasSeed.profileMode).toBe('formal');
    expect(formal.catalogRevision).toBe(OFFICIAL_CATALOG_REVISION);
    expect(formal.onboardingCompleted).toBe(false);

    // Zero fabricated history
    expect(formal.studentProfile.streakDays).toBe(0);
    expect(formal.studentProfile.disciplineScore).toBe(100);
    expect(formal.mistakes).toHaveLength(0);
    expect(formal.examReports).toHaveLength(0);
    expect(formal.fullMockReports).toHaveLength(0);
    expect(formal.distractionLogs).toHaveLength(0);
    expect(formal.breakageLogs).toHaveLength(0);
    expect(Object.keys(formal.heatmapHistory)).toHaveLength(0);
    expect(formal.webhookConfig.enabled).toBe(false);
    expect(formal.render3dEnabled).toBe(true);
    expect(formal.greenhouseViewMode).toBe('2d');
    expect(formal.installedArsenalPacks ?? []).toEqual([]);
    expect(formal.interviewRecords ?? []).toEqual([]);

    // Complete resource catalog intact
    expect(formal.courses).toHaveLength(4);
    expect(formal.nodes).toHaveLength(38);
    expect(formal.flashcards).toHaveLength(269);
    expect(formal.formulas).toHaveLength(116);
    expect(formal.longSentences).toHaveLength(82);
    expect(formal.essayTemplates).toHaveLength(16);
    expect(formal.questions.length).toBeGreaterThanOrEqual(220);
    expect(new Set(formal.questions.map((q) => q.id)).size).toBe(formal.questions.length);

    expect(hasMeaningfulUserProgress(formal)).toBe(false);
  });

  it('isolates explicit demo profile with showcase history and webhook strictly disabled', () => {
    const demo = createDemoStudyState();
    const formal = createFreshFormalStudyState();

    expect(demo.version).toBe(4);
    expect(demo.profileMode).toBe('demo');
    expect(demo.onboardingCompleted).toBe(true);
    expect(demo.studentProfile.streakDays).toBe(28);
    expect(demo.mistakes).toHaveLength(8);
    expect(demo.examReports).toHaveLength(4);
    expect(demo.fullMockReports).toHaveLength(1);
    expect(demo.fullMockReports[0].scaledScore).toBe(102.5);
    expect(Object.keys(demo.heatmapHistory)).toHaveLength(60);
    expect(demo.webhookConfig.enabled).toBe(false);
    expect(demo.questions).toHaveLength(formal.questions.length);
  });
});

describe('Non-destructive v3 -> v4 migration & Web legacy key fallback', () => {
  it('preserves 100% of real user progress, custom courses/notes/keys and merges SUPPLEMENT_QUESTIONS without duplicates', () => {
    const formalNow = createFreshFormalStudyState();
    const supplementIds = new Set(SUPPLEMENT_QUESTIONS.map((q) => q.id));
    const legacyQuestions = formalNow.questions.filter((q) => !supplementIds.has(q.id));

    const customNote = '实测笔记：泰勒展开加减项切勿盲目等价替换！';
    const v3Payload: Record<string, unknown> = {
      ...formalNow,
      version: 3,
      onboardingCompleted: true,
      studentProfile: {
        ...formalNow.studentProfile,
        name: '南大28考研实测号',
        streakDays: 7,
        disciplineScore: 96,
      },
      courses: [
        ...formalNow.courses,
        {
          id: 'course-custom-bio852',
          name: '南大 852 细胞专题',
          shortName: '852专题',
          category: 'kaoyan_major',
          color: '#1B7F5C',
          description: '自建专题',
          targetMastery: 90,
          weight: 1.2,
          dailyMinutes: 45,
          createdAt: '2026-12-01T08:00:00.000Z',
        },
      ],
      nodes: formalNow.nodes.map((n) =>
        n.id === 'node-m2-1'
          ? {
              ...n,
              mastery: 81,
              notes: customNote,
              fsrs: { ...n.fsrs, reps: 6, stability: 11.2, state: 'review' },
            }
          : n
      ),
      questions: legacyQuestions,
      mistakes: [
        {
          id: 'm-v3-1',
          questionId: 'q-m2-1',
          courseId: 'course-math2',
          nodeId: 'node-m2-1',
          wrongAnswer: 'C',
          errorTag: '计算失误',
          aiDiagnosis: '旧版真实错题',
          wrongCount: 2,
          resolved: false,
          lastWrongAt: '2026-12-23T10:00:00.000Z',
          nextReviewAt: '2026-12-27T10:00:00.000Z',
        },
      ],
      heatmapHistory: {
        '2026-12-24': { focusMinutes: 160, tasksDone: 3, quizzesDone: 1, vocabDone: 30, breakages: 0 },
        '2026-12-25': { focusMinutes: 190, tasksDone: 4, quizzesDone: 2, vocabDone: 40, breakages: 0 },
      },
      aiConfig: {
        ...formalNow.aiConfig,
        provider: 'gemini_api',
        geminiApiKey: 'AIzaSy-KEEP-USER-KEY-INTACT',
        geminiModel: 'gemini-4-helium',
        connectionStatus: 'connected',
      },
    };
    delete v3Payload.profileMode;
    delete v3Payload.catalogRevision;

    const migrated = migrateAndHydrateState(v3Payload);
    expect(migrated).not.toBeNull();
    expect(migrated!.version).toBe(4);
    expect(migrated!.profileMode).toBe('formal');
    expect(migrated!.catalogRevision).toBe(OFFICIAL_CATALOG_REVISION);
    expect(migrated!.studentProfile.name).toBe('南大28考研实测号');
    expect(migrated!.studentProfile.streakDays).toBe(7);
    expect(migrated!.courses.some((c) => c.id === 'course-custom-bio852')).toBe(true);

    const m2Node = migrated!.nodes.find((n) => n.id === 'node-m2-1')!;
    expect(m2Node.mastery).toBe(81);
    expect(m2Node.notes).toBe(customNote);
    expect(m2Node.fsrs.stability).toBe(11.2);

    expect(migrated!.mistakes).toHaveLength(1);
    expect(Object.keys(migrated!.heatmapHistory)).toHaveLength(2);
    expect(migrated!.aiConfig.geminiApiKey).toBe('AIzaSy-KEEP-USER-KEY-INTACT');
    expect(migrated!.questions).toHaveLength(formalNow.questions.length);
    expect(new Set(migrated!.questions.map((q) => q.id)).size).toBe(migrated!.questions.length);

    // JSON import path also migrates seamlessly
    const imported = parseImportedStateJson(JSON.stringify(v3Payload));
    expect(imported.ok).toBe(true);
    expect(imported.state?.version).toBe(4);
    expect(imported.state?.questions).toHaveLength(formalNow.questions.length);
  });

  it('loads legacy v3 localStorage key seamlessly when v4 key is absent', async () => {
    const formal = createFreshFormalStudyState();
    const mockStorage = createMockStorage();
    const v3Payload: Record<string, unknown> = {
      ...formal,
      version: 3,
      studentProfile: { ...formal.studentProfile, streakDays: 4 },
    };
    delete v3Payload.profileMode;
    mockStorage.setItem(LEGACY_V3_STORAGE_KEY, JSON.stringify(v3Payload));

    (globalThis as { window?: unknown }).window = { localStorage: mockStorage };
    const loaded = await loadPersistedState();
    expect(loaded).not.toBeNull();
    expect(loaded!.version).toBe(4);
    expect(loaded!.profileMode).toBe('formal');
    expect(loaded!.studentProfile.streakDays).toBe(4);
  });
});

describe('v2.9–v3.2 extended state persistence & pre-switch safety backup', () => {
  it('persists 4-subject full mocks, botanicalSpecies, render3dEnabled, installedArsenalPacks & interviewRecords', () => {
    const formal = createFreshFormalStudyState();

    const fourMocks: FullMockExamReport[] = [
      {
        id: 'fm-pol',
        subject: 'politics_100',
        title: '考研政治全真模拟',
        completedAt: '2026-12-25T11:30:00.000Z',
        durationUsedMinutes: 160,
        scaledScore: 73,
        maxScore: 100,
        passLine: 55,
        safeLine: 72,
        sectionScores: [],
        njuGapSummary: '稳线达标',
        topRoiTopics: [],
      },
      {
        id: 'fm-eng',
        subject: 'english1_100',
        title: '考研英语一全真模拟',
        completedAt: '2026-12-25T17:00:00.000Z',
        durationUsedMinutes: 175,
        scaledScore: 74,
        maxScore: 100,
        passLine: 55,
        safeLine: 72,
        sectionScores: [],
        njuGapSummary: '稳线达标',
        topRoiTopics: [],
      },
      {
        id: 'fm-m2',
        subject: 'math2_150',
        title: '考研数学二全真模拟',
        completedAt: '2026-12-26T11:30:00.000Z',
        durationUsedMinutes: 178,
        scaledScore: 121,
        maxScore: 150,
        passLine: 90,
        safeLine: 115,
        sectionScores: [],
        njuGapSummary: '高于稳录线',
        topRoiTopics: [],
      },
      {
        id: 'fm-bio',
        subject: 'nju_bio_150',
        title: '南大生物学专业课全真模拟',
        completedAt: '2026-12-26T17:00:00.000Z',
        durationUsedMinutes: 172,
        scaledScore: 124,
        maxScore: 150,
        passLine: 90,
        safeLine: 120,
        sectionScores: [],
        njuGapSummary: '高于稳录线',
        topRoiTopics: [],
      },
    ];

    const sampleInterview: InterviewSessionRecord = {
      id: 'int-rec-01',
      trackId: 'agronomy_pressure',
      trackTitle: '西南大学农学跨考南大生物学压力面试',
      createdAt: '2026-12-26T18:00:00.000Z',
      turns: [
        {
          id: 'turn-1',
          role: 'professor',
          content: '你本科是农学方向，如何补齐南大分子生物学湿实验差距？',
          createdAt: '2026-12-26T18:00:10.000Z',
        },
        {
          id: 'turn-2',
          role: 'candidate',
          content: '我已在本科完成 PCR、Western Blot 与拟南芥遗传转化，并系统复盘 20 套实验设计范式。',
          createdAt: '2026-12-26T18:01:00.000Z',
        },
      ],
      scorecard: {
        fluencyScore: 88,
        depthScore: 86,
        logicScore: 90,
        overallScore: 88,
        grade: 'A',
        strengths: ['实验对照意识清晰', '农学背景转化为模式植物优势'],
        weaknesses: ['可补充定量误差排除细节'],
        polishTips: [
          {
            original: '我做过 PCR 和 Western Blot',
            improved: '我在本科课题中独立完成了梯度 qPCR 与双内参 Western Blot 验证',
            reason: '用具体定量细节展示湿实验熟练度',
          },
        ],
        summary: '逻辑自洽，具备进入南大生命科学学院实验室的扎实基础。',
        attribution: {
          engine: 'builtin',
          model: 'qinghe-builtin-interview-v32',
          isLiveExternal: false,
          timestamp: '2026-12-26T18:02:00.000Z',
        },
      },
    };

    const hydrated = migrateAndHydrateState({
      ...formal,
      fullMockReports: fourMocks,
      botanicalSpecies: 'rice',
      render3dEnabled: false,
      greenhouseViewMode: '3d',
      installedArsenalPacks: ['eng1_vocab_1200', 'math2_mother_40', 'eng1_vocab_1200'],
      interviewRecords: [sampleInterview],
    });

    expect(hydrated).not.toBeNull();
    expect(hydrated!.fullMockReports).toHaveLength(4);
    expect(hydrated!.fullMockReports.map((r) => r.subject).sort()).toEqual([
      'english1_100',
      'math2_150',
      'nju_bio_150',
      'politics_100',
    ]);
    expect(hydrated!.botanicalSpecies).toBe('rice');
    expect(hydrated!.render3dEnabled).toBe(false);
    expect(hydrated!.greenhouseViewMode).toBe('3d');
    expect(hydrated!.installedArsenalPacks).toEqual(['eng1_vocab_1200', 'math2_mother_40']);
    expect(hydrated!.interviewRecords).toHaveLength(1);
    expect(hydrated!.interviewRecords?.[0].id).toBe('int-rec-01');
    expect(hydrated!.interviewRecords?.[0].scorecard.grade).toBe('A');
  });

  it('saves, detects, restores, and clears pre-switch safety backups cleanly', () => {
    const mockStorage = createMockStorage();
    expect(hasPreSwitchBackup(mockStorage)).toBe(false);

    const formal = createFreshFormalStudyState();
    const progressed: StudyAppState = {
      ...formal,
      onboardingCompleted: true,
      studentProfile: { ...formal.studentProfile, streakDays: 3 },
      vocabReviewedToday: 12,
      heatmapHistory: {
        '2026-12-26': { focusMinutes: 90, tasksDone: 2, quizzesDone: 1, vocabDone: 12, breakages: 0 },
      },
    };

    expect(hasMeaningfulUserProgress(progressed)).toBe(true);
    expect(savePreSwitchBackup(progressed, mockStorage)).toBe(true);
    expect(hasPreSwitchBackup(mockStorage)).toBe(true);

    const restored = loadPreSwitchBackup(mockStorage);
    expect(restored).not.toBeNull();
    expect(restored!.profileMode).toBe('formal');
    expect(restored!.studentProfile.streakDays).toBe(3);
    expect(restored!.vocabReviewedToday).toBe(12);
    expect(restored!.heatmapHistory['2026-12-26'].focusMinutes).toBe(90);

    clearPreSwitchBackup(mockStorage);
    expect(hasPreSwitchBackup(mockStorage)).toBe(false);
    expect(loadPreSwitchBackup(mockStorage)).toBeNull();
  });
});
