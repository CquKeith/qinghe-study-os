#!/usr/bin/env node
/**
 * Automated P0 Verification Suite:
 * 1. Fresh Formal Zero-Start Profile contract (zero fake history, full resource catalog)
 * 2. Explicit Opt-In Demo Profile contract (60-day heatmap, 28d streak, 8 mistakes, 102.5 mock)
 * 3. Non-Destructive v3 -> v4 Real-User Migration + Official Catalog Merge + Web v3 Key Fallback
 * 4. Pre-Switch Safety Backup Save / Load / Restore + Meaningful Progress Detection
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

async function loadBundledModules() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-p0-test-'));
  const entryPath = path.join(tmpDir, 'entry.ts');
  const outPath = path.join(tmpDir, 'bundle.mjs');

  const seedImport = JSON.stringify(path.join(projectRoot, 'src/data/seedData.ts'));
  const storageImport = JSON.stringify(path.join(projectRoot, 'src/services/storage.ts'));
  const suppImport = JSON.stringify(path.join(projectRoot, 'src/data/supplementBank.ts'));

  fs.writeFileSync(
    entryPath,
    `export * as seed from ${seedImport};\nexport * as storage from ${storageImport};\nexport * as supplement from ${suppImport};\n`,
    'utf8'
  );

  try {
    await esbuild.build({
      entryPoints: [entryPath],
      outfile: outPath,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      logLevel: 'silent',
    });

    const mod = await import(pathToFileURL(outPath).href);
    return {
      ...mod,
      cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
    };
  } catch (err) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    throw err;
  }
}

function createMockStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
    _map: map,
  };
}

let passed = 0;
async function runTest(name, fn) {
  await fn();
  passed += 1;
  console.log(`[PASS] ${name}`);
}

const loaded = await loadBundledModules();
try {
  const { seed, storage, supplement } = loaded;

  await runTest('1. Brand-new createFreshFormalStudyState() has zero fabricated history and full resource library', () => {
    const formal = seed.createFreshFormalStudyState();
    const initial = seed.createInitialStudyState();
    const aliasSeed = seed.createSeedData();

    assert.equal(formal.version, 4);
    assert.equal(formal.profileMode, 'formal');
    assert.equal(initial.profileMode, 'formal');
    assert.equal(aliasSeed.profileMode, 'formal');
    assert.equal(formal.catalogRevision, seed.OFFICIAL_CATALOG_REVISION);
    assert.equal(formal.onboardingCompleted, false);

    // Zero fabricated personal history
    assert.equal(formal.studentProfile.streakDays, 0);
    assert.equal(formal.studentProfile.disciplineScore, 100);
    assert.equal(formal.mistakes.length, 0);
    assert.equal(formal.examReports.length, 0);
    assert.equal(formal.fullMockReports.length, 0);
    assert.equal(formal.distractionLogs.length, 0);
    assert.equal(formal.breakageLogs.length, 0);
    assert.equal(formal.webhookLogs.length, 0);
    assert.equal(formal.dailyStats.length, 0);
    assert.equal(Object.keys(formal.heatmapHistory).length, 0);
    assert.equal(formal.vocabReviewedToday, 0);
    assert.equal(formal.webhookConfig.enabled, false);

    // Starter tasks are fresh pending tasks for today only, zero overdue
    assert.ok(formal.tasks.length > 0, 'formal state should include starter tasks for today');
    for (const task of formal.tasks) {
      assert.equal(task.status, 'pending', `starter task ${task.id} must be pending`);
      assert.equal(task.actualMinutes, 0, `starter task ${task.id} must have actualMinutes === 0`);
    }

    // Complete study resource library preserved
    assert.equal(formal.courses.length, 4);
    assert.equal(formal.nodes.length, 38);
    assert.equal(formal.flashcards.length, 269);
    assert.equal(formal.formulas.length, 116);
    assert.equal(formal.longSentences.length, 82);
    assert.equal(formal.essayTemplates.length, 16);
    assert.ok(
      formal.questions.length >= 220,
      `Expected >= 220 official questions, got ${formal.questions.length}`
    );

    // All official question IDs unique
    const qIds = new Set(formal.questions.map((q) => q.id));
    assert.equal(qIds.size, formal.questions.length, 'Official question IDs must be unique');

    // All 38 nodes reset to mastery 0 & fresh FSRS `new` state
    for (const node of formal.nodes) {
      assert.equal(node.mastery, 0, `Node ${node.id} mastery must be 0`);
      assert.equal(node.fsrs.reps, 0, `Node ${node.id} reps must be 0`);
      assert.equal(node.fsrs.lapses, 0, `Node ${node.id} lapses must be 0`);
      assert.equal(node.fsrs.stability, 0, `Node ${node.id} stability must be 0`);
      assert.equal(node.fsrs.state, 'new', `Node ${node.id} state must be new`);
      assert.equal(node.fsrs.lastReviewedAt, undefined, `Node ${node.id} lastReviewedAt must be undefined`);
      assert.ok(!Number.isNaN(new Date(node.fsrs.nextReviewAt).getTime()), `Node ${node.id} nextReviewAt must be valid ISO`);
    }

    // All 269 flashcards reset to fresh FSRS `new` state
    for (const card of formal.flashcards) {
      assert.equal(card.fsrs.reps, 0, `Flashcard ${card.id} reps must be 0`);
      assert.equal(card.fsrs.lapses, 0, `Flashcard ${card.id} lapses must be 0`);
      assert.equal(card.fsrs.stability, 0, `Flashcard ${card.id} stability must be 0`);
      assert.equal(card.fsrs.state, 'new', `Flashcard ${card.id} state must be new`);
      assert.equal(card.fsrs.lastReviewedAt, undefined, `Flashcard ${card.id} lastReviewedAt must be undefined`);
      assert.ok(!Number.isNaN(new Date(card.fsrs.nextReviewAt).getTime()), `Flashcard ${card.id} nextReviewAt must be valid ISO`);
    }

    // Fresh formal state must NOT trigger meaningful user progress guard
    assert.equal(storage.hasMeaningfulUserProgress(formal), false);
  });

  await runTest('2. Explicit createDemoStudyState() has showcase data and webhook strictly disabled', () => {
    const demo = seed.createDemoStudyState();
    const formal = seed.createFreshFormalStudyState();

    assert.equal(demo.version, 4);
    assert.equal(demo.profileMode, 'demo');
    assert.equal(demo.catalogRevision, seed.OFFICIAL_CATALOG_REVISION);
    assert.equal(demo.onboardingCompleted, true);
    assert.equal(demo.studentProfile.streakDays, 28);
    assert.equal(demo.mistakes.length, 8);
    assert.equal(demo.examReports.length, 4);
    assert.equal(demo.fullMockReports.length, 1);
    assert.equal(demo.fullMockReports[0].scaledScore, 102.5);
    assert.equal(Object.keys(demo.heatmapHistory).length, 60);
    assert.equal(demo.webhookConfig.enabled, false);
    assert.equal(demo.questions.length, formal.questions.length);
    assert.ok(demo.nodes.some((n) => n.mastery > 0), 'Demo nodes must retain staggered mastery');
  });

  await runTest('3. Non-destructive v3 -> v4 real-user migration preserves 100% user data and merges SUPPLEMENT_QUESTIONS', () => {
    const formalNow = seed.createFreshFormalStudyState();
    const supplementIds = new Set(supplement.SUPPLEMENT_QUESTIONS.map((q) => q.id));
    assert.ok(supplementIds.size >= 64, `Expected >= 64 supplement questions, got ${supplementIds.size}`);

    // Simulate legacy v3 user payload (older 156-question bank, no profileMode, no catalogRevision)
    const legacyQuestions = formalNow.questions.filter((q) => !supplementIds.has(q.id));
    assert.equal(legacyQuestions.length, formalNow.questions.length - supplementIds.size);

    const customCourse = {
      id: 'course-custom-nju852',
      name: '南京大学852细胞生物学强化专题',
      shortName: '852细胞强化',
      category: 'kaoyan_major',
      color: '#1B7F5C',
      description: '自建真题实验专题课程',
      examDate: '2027-12-19',
      targetMastery: 88,
      weight: 1.25,
      dailyMinutes: 45,
      createdAt: '2026-12-01T08:00:00.000Z',
    };

    const customNodeNotes = '我的极限手写批注：加减项展开到 x^3 阶绝不直接等价替换！';
    const v3Nodes = formalNow.nodes.map((n) =>
      n.id === 'node-m2-1'
        ? {
            ...n,
            mastery: 78,
            notes: customNodeNotes,
            fsrs: {
              stability: 9.4,
              difficultyScore: 5.1,
              nextReviewAt: '2026-12-30T08:00:00.000Z',
              lastReviewedAt: '2026-12-24T08:00:00.000Z',
              reps: 5,
              lapses: 1,
              state: 'review',
            },
          }
        : n
    );
    v3Nodes.push({
      id: 'node-custom-852-1',
      courseId: 'course-custom-nju852',
      chapter: '第1章',
      title: 'GPCR 与 RTK 信号级联对比',
      summary: '自定义实验题整理节点',
      keyPoints: ['cAMP/PKA 路径', 'Ras-Raf-MEK-ERK 级联'],
      notes: '重点记磷酸化位点',
      mastery: 62,
      difficulty: 4,
      estimatedMinutes: 40,
      tags: ['南大真题'],
      fsrs: {
        stability: 4.2,
        difficultyScore: 5.8,
        nextReviewAt: '2026-12-28T08:00:00.000Z',
        lastReviewedAt: '2026-12-24T08:00:00.000Z',
        reps: 2,
        lapses: 0,
        state: 'review',
      },
    });

    const realMistakes = [
      {
        id: 'mistake-user-1',
        questionId: 'q-m2-1',
        courseId: 'course-math2',
        nodeId: 'node-m2-1',
        wrongAnswer: 'C',
        errorTag: '计算失误',
        aiDiagnosis: '实测错题记录 1',
        wrongCount: 2,
        resolved: false,
        lastWrongAt: '2026-12-23T10:00:00.000Z',
        nextReviewAt: '2026-12-27T10:00:00.000Z',
      },
      {
        id: 'mistake-user-2',
        questionId: 'q-e1-1',
        courseId: 'course-eng1',
        nodeId: 'node-e1-3',
        wrongAnswer: 'B',
        errorTag: '词汇辨析',
        aiDiagnosis: '实测错题记录 2',
        wrongCount: 1,
        resolved: false,
        lastWrongAt: '2026-12-24T10:00:00.000Z',
        nextReviewAt: '2026-12-28T10:00:00.000Z',
      },
      {
        id: 'mistake-user-3',
        questionId: 'q-bio-1',
        courseId: 'course-nju-bio',
        nodeId: 'node-bio-1',
        wrongAnswer: 'D',
        errorTag: '概念混淆',
        aiDiagnosis: '实测错题记录 3',
        wrongCount: 1,
        resolved: false,
        lastWrongAt: '2026-12-25T10:00:00.000Z',
        nextReviewAt: '2026-12-29T10:00:00.000Z',
      },
    ];

    const customFlashcard = {
      id: 'fc-custom-user-1',
      deck: 'custom',
      courseId: 'course-custom-nju852',
      front: 'Ubiquitin-Proteasome Pathway',
      back: '泛素-蛋白酶体降解途径（E1激活、E2结合、E3连接酶识别底物）',
      tags: ['南大分子'],
      fsrs: {
        stability: 3.5,
        difficultyScore: 5.0,
        nextReviewAt: '2026-12-29T08:00:00.000Z',
        lastReviewedAt: '2026-12-25T08:00:00.000Z',
        reps: 2,
        lapses: 0,
        state: 'review',
      },
    };

    const realHeatmap = {
      '2026-12-21': { focusMinutes: 120, tasksDone: 3, quizzesDone: 1, vocabDone: 25, breakages: 0 },
      '2026-12-22': { focusMinutes: 150, tasksDone: 4, quizzesDone: 1, vocabDone: 30, breakages: 0 },
      '2026-12-23': { focusMinutes: 95, tasksDone: 2, quizzesDone: 0, vocabDone: 20, breakages: 0 },
      '2026-12-24': { focusMinutes: 180, tasksDone: 4, quizzesDone: 2, vocabDone: 35, breakages: 0 },
      '2026-12-25': { focusMinutes: 140, tasksDone: 3, quizzesDone: 1, vocabDone: 28, breakages: 0 },
    };

    const v3Payload = {
      ...formalNow,
      version: 3,
      onboardingCompleted: true,
      studentProfile: {
        ...formalNow.studentProfile,
        name: '真实备考同学',
        streakDays: 5,
        disciplineScore: 94,
      },
      courses: [...formalNow.courses, customCourse],
      nodes: v3Nodes,
      questions: legacyQuestions,
      mistakes: realMistakes,
      flashcards: [...formalNow.flashcards, customFlashcard],
      heatmapHistory: realHeatmap,
      dailyStats: [
        {
          date: '2026-12-25',
          focusMinutes: 140,
          targetMinutes: 240,
          tasksCompleted: 3,
          tasksPlanned: 4,
          distractionCount: 0,
          distractionMinutes: 0,
          quizAvgScore: 88,
          masteryDelta: 3,
        },
      ],
      aiConfig: {
        ...formalNow.aiConfig,
        provider: 'gemini_api',
        geminiApiKey: 'AIzaSy-REAL-USER-KEY-DO-NOT-WIPE',
        geminiModel: 'gemini-2.5-pro',
        connectionStatus: 'connected',
      },
      cloudSyncConfig: {
        ...formalNow.cloudSyncConfig,
        provider: 'webdav',
        webdavUsername: 'student@example.com',
      },
      localVaultPath: '/study/kaoyan28-notes',
    };
    delete v3Payload.profileMode;
    delete v3Payload.catalogRevision;

    const migrated = storage.migrateAndHydrateState(v3Payload);
    assert.ok(migrated, 'v3 payload must migrate cleanly without returning null');
    assert.equal(migrated.version, 4);
    assert.equal(migrated.profileMode, 'formal');
    assert.equal(migrated.catalogRevision, seed.OFFICIAL_CATALOG_REVISION);

    // 100% preservation assertions
    assert.equal(migrated.studentProfile.name, '真实备考同学');
    assert.equal(migrated.studentProfile.streakDays, 5);
    assert.equal(migrated.courses.length, 5);
    assert.ok(migrated.courses.some((c) => c.id === 'course-custom-nju852'));

    const m2Node = migrated.nodes.find((n) => n.id === 'node-m2-1');
    assert.ok(m2Node);
    assert.equal(m2Node.mastery, 78);
    assert.equal(m2Node.notes, customNodeNotes);
    assert.equal(m2Node.fsrs.reps, 5);
    assert.equal(m2Node.fsrs.stability, 9.4);
    assert.ok(migrated.nodes.some((n) => n.id === 'node-custom-852-1'));

    assert.equal(migrated.mistakes.length, 3);
    assert.deepEqual(
      migrated.mistakes.map((m) => m.id),
      ['mistake-user-1', 'mistake-user-2', 'mistake-user-3']
    );

    assert.ok(migrated.flashcards.some((c) => c.id === 'fc-custom-user-1'));
    assert.equal(Object.keys(migrated.heatmapHistory).length, 5, 'Must NOT inject fake 60-day demo heatmap');
    assert.equal(migrated.heatmapHistory['2026-12-24'].focusMinutes, 180);

    assert.equal(migrated.aiConfig.provider, 'gemini_api');
    assert.equal(migrated.aiConfig.geminiApiKey, 'AIzaSy-REAL-USER-KEY-DO-NOT-WIPE');
    assert.equal(migrated.aiConfig.geminiModel, 'gemini-2.5-pro');
    assert.equal(migrated.cloudSyncConfig.webdavUsername, 'student@example.com');
    assert.equal(migrated.localVaultPath, '/study/kaoyan28-notes');

    // Official catalog merge assertions: all SUPPLEMENT_QUESTIONS merged cleanly, zero duplicates
    assert.equal(migrated.questions.length, formalNow.questions.length);
    for (const supQ of supplement.SUPPLEMENT_QUESTIONS) {
      assert.ok(
        migrated.questions.some((q) => q.id === supQ.id),
        `Missing merged supplement question ${supQ.id}`
      );
    }
    const migratedQIds = new Set(migrated.questions.map((q) => q.id));
    assert.equal(migratedQIds.size, migrated.questions.length, 'Merged questions must have zero duplicate IDs');

    // JSON import path also migrates v3 cleanly
    const importedRes = storage.parseImportedStateJson(JSON.stringify(v3Payload));
    assert.equal(importedRes.ok, true);
    assert.equal(importedRes.state.version, 4);
    assert.equal(importedRes.state.mistakes.length, 3);
    assert.equal(importedRes.state.questions.length, formalNow.questions.length);
  });

  await runTest('4. Pre-switch safety backup save/load/restore & Web v3 localStorage fallback work seamlessly', async () => {
    const mockStorage = createMockStorage();
    assert.equal(storage.hasPreSwitchBackup(mockStorage), false);

    const formal = seed.createFreshFormalStudyState();
    assert.equal(storage.hasMeaningfulUserProgress(formal), false);

    // Simulate real study progression in formal mode
    const progressed = {
      ...formal,
      onboardingCompleted: true,
      studentProfile: {
        ...formal.studentProfile,
        streakDays: 1,
      },
      vocabReviewedToday: 2,
      heatmapHistory: {
        '2026-12-26': {
          focusMinutes: 25,
          tasksDone: 1,
          quizzesDone: 1,
          vocabDone: 2,
          breakages: 0,
        },
      },
      mistakes: [
        {
          id: 'mistake-live-1',
          questionId: formal.questions[0].id,
          courseId: formal.questions[0].courseId,
          nodeId: formal.questions[0].nodeId,
          wrongAnswer: 'A',
          errorTag: '计算失误',
          aiDiagnosis: '真实做题错题记录',
          wrongCount: 1,
          resolved: false,
          lastWrongAt: '2026-12-26T08:00:00.000Z',
          nextReviewAt: '2026-12-27T08:00:00.000Z',
        },
      ],
    };

    assert.equal(storage.hasMeaningfulUserProgress(progressed), true);
    assert.equal(storage.savePreSwitchBackup(progressed, mockStorage), true);
    assert.equal(storage.hasPreSwitchBackup(mockStorage), true);

    const restored = storage.loadPreSwitchBackup(mockStorage);
    assert.ok(restored);
    assert.equal(restored.version, 4);
    assert.equal(restored.profileMode, 'formal');
    assert.equal(restored.studentProfile.streakDays, 1);
    assert.equal(restored.vocabReviewedToday, 2);
    assert.equal(restored.mistakes.length, 1);
    assert.equal(restored.mistakes[0].id, 'mistake-live-1');
    assert.equal(restored.heatmapHistory['2026-12-26'].focusMinutes, 25);

    storage.clearPreSwitchBackup(mockStorage);
    assert.equal(storage.hasPreSwitchBackup(mockStorage), false);
    assert.equal(storage.loadPreSwitchBackup(mockStorage), null);

    // Verify loadPersistedState reads legacy v3 key when v4 key is absent
    const webStorage = createMockStorage();
    const v3WebPayload = { ...progressed, version: 3 };
    delete v3WebPayload.profileMode;
    webStorage.setItem(storage.LEGACY_V3_STORAGE_KEY, JSON.stringify(v3WebPayload));

    const prevWindow = globalThis.window;
    globalThis.window = { localStorage: webStorage };
    try {
      const loadedFromV3 = await storage.loadPersistedState();
      assert.ok(loadedFromV3, 'loadPersistedState must seamlessly read legacy v3 localStorage key');
      assert.equal(loadedFromV3.version, 4);
      assert.equal(loadedFromV3.profileMode, 'formal');
      assert.equal(loadedFromV3.mistakes.length, 1);
      assert.equal(loadedFromV3.mistakes[0].id, 'mistake-live-1');
    } finally {
      globalThis.window = prevWindow;
    }
  });

  console.log(`\nALL ${passed} P0 MIGRATION & PROFILE SEPARATION TESTS PASSED!`);
} finally {
  loaded.cleanup();
}
