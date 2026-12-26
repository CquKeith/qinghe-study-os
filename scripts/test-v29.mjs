#!/usr/bin/env node
/**
 * Automated v2.9.0 Verification Suite:
 * 1. Four-Subject 3-Hour Full Mock Engine & 500-Point NJU Biology Radar:
 *    - All 4 subjects (politics_100, english1_100, math2_150, nju_bio_150) assemble valid non-empty papers
 *      with accurate section weights summing to exact maxScore (100 / 100 / 150 / 150) and pass/safe lines
 *    - buildFullMockExamReport succeeds cleanly for all 4 subjects
 *    - computeFourSubjectRadarSummary returns strictly 0 NaN & safe empty state when reports = []
 *    - computeFourSubjectRadarSummary computes exact 500-point total, best-vs-latest, pass/safe gaps & highest 10h ROI when populated
 *    - migrateAndHydrateState preserves all 4 mock subjects & botanicalSpecies across reload
 * 2. NJU Biology Lab Data Integrity (bioPathwayData.ts):
 *    - All 8 METABOLIC_PERTURBATIONS reference strictly valid METABOLIC_NODES IDs (blocked/accumulated/depleted/activated)
 *    - All METABOLIC_EDGES reference valid METABOLIC_NODES IDs
 *    - >= 10 ENZYME_QUIZ_SLOTS (12 slots), each referencing a valid node ID with valid correctOption in options
 *    - 6 authentic EXPERIMENTAL_DESIGN_SCENARIOS with complete 5-step modelAnswer & scoringKeywords
 *    - Strict KaTeX Rule B compliance on flashcardLatex (no outer $ / $$) & katex.renderToString({ throwOnError: true })
 * 3. Botanical Precision Greenhouse Growth Engine (computeBotanicalGrowth):
 *    - Formal zero-start returns hydrated `seed` stage at 0% with 0 NaN
 *    - Sustained study progress progresses smoothly through all 6 stages (`seed` -> `cotyledon` -> `rosette` -> `bolting` -> `flowering` -> `silique`)
 *    - Both species (`arabidopsis`, `rice`) produce distinct botanical notes
 *    - Vitality switches to `needs_water` when overdue FSRS rescue > 5 or emergency escape occurred within 48h
 * 4. Pre-Exam 7-Day A4 Foldable Pocket Booklet (exportPreExamFoldBookletHtml):
 *    - Formal zero-start falls back cleanly to formula/key-point A4 booklet with fold-line marker & KaTeX MathML (0 raw undefined/NaN)
 *    - Populated mistakes (>30) ranks Top-30 unresolved highest-risk mistakes with A4 portrait & fold-line marker (0 raw undefined/NaN)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';
import katex from 'katex';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function installLightBrowserGlobals() {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.BroadcastChannel = undefined;
  globalThis.window = {
    localStorage: mockStorage,
    sessionStorage: mockStorage,
    addEventListener: () => {},
    removeEventListener: () => {},
    location: { hash: '', href: 'http://localhost/' },
  };
  globalThis.document = {
    compatMode: 'CSS1Compat',
    visibilityState: 'visible',
    title: '青禾学律 · QingHe StudyOS',
    addEventListener: () => {},
    removeEventListener: () => {},
    documentElement: { dataset: { theme: 'light' } },
  };
}

function assertNoNaNDeep(obj, pathPrefix = 'root') {
  if (typeof obj === 'number') {
    assert.equal(Number.isNaN(obj), false, `Found NaN at ${pathPrefix}`);
    assert.equal(Number.isFinite(obj), true, `Found non-finite number at ${pathPrefix}`);
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => assertNoNaNDeep(item, `${pathPrefix}[${idx}]`));
    return;
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      assertNoNaNDeep(v, `${pathPrefix}.${k}`);
    }
  }
}

async function loadBundledModules() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-v29-test-'));
  const entryPath = path.join(tmpDir, 'entry.ts');
  const outPath = path.join(tmpDir, 'bundle.mjs');

  const fsrsImport = JSON.stringify(path.join(projectRoot, 'src/services/fsrs.ts'));
  const seedImport = JSON.stringify(path.join(projectRoot, 'src/data/seedData.ts'));
  const bioImport = JSON.stringify(path.join(projectRoot, 'src/data/bioPathwayData.ts'));
  const greenhouseImport = JSON.stringify(
    path.join(projectRoot, 'src/components/dashboard/BotanicalGreenhouseCard.tsx')
  );
  const exportImport = JSON.stringify(path.join(projectRoot, 'src/services/exportService.ts'));
  const storageImport = JSON.stringify(path.join(projectRoot, 'src/services/storage.ts'));

  fs.writeFileSync(
    entryPath,
    [
      `export * as fsrs from ${fsrsImport};`,
      `export * as seed from ${seedImport};`,
      `export * as bio from ${bioImport};`,
      `export { computeBotanicalGrowth, BOTANICAL_STAGES, BOTANICAL_SPECIES_META } from ${greenhouseImport};`,
      `export * as exporter from ${exportImport};`,
      `export * as storage from ${storageImport};`,
    ].join('\n') + '\n',
    'utf8'
  );

  // Stub Vite `?url` worker asset imports & browser-only pdfjs-dist (imported transitively via useStudyStore)
  const stubBrowserOnlyDepsPlugin = {
    name: 'stub-browser-only-deps',
    setup(build) {
      build.onResolve({ filter: /\?url$/ }, (args) => ({
        path: args.path,
        namespace: 'vite-url-stub',
      }));
      build.onLoad({ filter: /.*/, namespace: 'vite-url-stub' }, () => ({
        contents: 'export default "stub://worker.mjs";',
        loader: 'js',
      }));
      build.onResolve({ filter: /^pdfjs-dist(\/.*)?$/ }, (args) => ({
        path: args.path,
        namespace: 'pdfjs-stub',
      }));
      build.onLoad({ filter: /.*/, namespace: 'pdfjs-stub' }, () => ({
        contents:
          'export const GlobalWorkerOptions = {}; export const getDocument = () => { throw new Error("stub"); }; export default { GlobalWorkerOptions, getDocument };',
        loader: 'js',
      }));
    },
  };

  try {
    await esbuild.build({
      entryPoints: [entryPath],
      outfile: outPath,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      jsx: 'automatic',
      plugins: [stubBrowserOnlyDepsPlugin],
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

let passed = 0;
async function runTest(name, fn) {
  await fn();
  passed += 1;
  console.log(`[PASS] ${name}`);
}

installLightBrowserGlobals();
const loaded = await loadBundledModules();

try {
  const { fsrs, seed, bio, computeBotanicalGrowth, BOTANICAL_STAGES, exporter, storage } = loaded;

  // -------------------------------------------------------------------------
  // Test 1: 4-Subject Full Mock Assembly + 500pt NJU Radar + Storage Persistence
  // -------------------------------------------------------------------------
  await runTest(
    '1. 4-Subject Full Mock Engine: math2_150/english1_100/politics_100/nju_bio_150 assembly, 500pt NJU Radar (0-NaN empty + ROI populated) & reload persistence',
    () => {
      const formal = seed.createFreshFormalStudyState();

      const expectedSubjects = [
        { subject: 'math2_150', maxScore: 150, passLine: 90, safeLine: 115, minSections: 3 },
        { subject: 'english1_100', maxScore: 100, passLine: 55, safeLine: 72, minSections: 4 },
        { subject: 'politics_100', maxScore: 100, passLine: 55, safeLine: 72, minSections: 3 },
        { subject: 'nju_bio_150', maxScore: 150, passLine: 90, safeLine: 120, minSections: 3 },
      ];

      for (const spec of expectedSubjects) {
        const paper = fsrs.assembleFullMockExam(spec.subject, formal.questions, formal.nodes);
        assert.equal(paper.subject, spec.subject);
        assert.equal(paper.maxScore, spec.maxScore, `${spec.subject} maxScore must equal ${spec.maxScore}`);
        assert.equal(paper.passLine, spec.passLine, `${spec.subject} passLine mismatch`);
        assert.equal(paper.safeLine, spec.safeLine, `${spec.subject} safeLine mismatch`);
        assert.equal(paper.durationMinutes, 180, `${spec.subject} must be a 180-minute full mock`);
        assert.ok(paper.questions.length >= 10, `${spec.subject} must assemble non-empty questions (>=10)`);
        assert.ok(paper.sections.length >= spec.minSections, `${spec.subject} section count mismatch`);

        const sectionWeightSum = paper.sections.reduce((acc, s) => acc + s.weightPoints, 0);
        assert.equal(
          sectionWeightSum,
          spec.maxScore,
          `${spec.subject} section weightPoints must sum to ${spec.maxScore}, got ${sectionWeightSum}`
        );

        const uniqueQIds = new Set(paper.questions.map((q) => q.id));
        assert.equal(uniqueQIds.size, paper.questions.length, `${spec.subject} questions must be unique`);
        for (const sec of paper.sections) {
          assert.ok(sec.questionIds.length > 0, `${spec.subject} section ${sec.label} must not be empty`);
          for (const qid of sec.questionIds) {
            assert.ok(uniqueQIds.has(qid), `${spec.subject} section references missing question ${qid}`);
          }
        }

        // Verify report generation works cleanly for every subject
        const resultsMap = {};
        for (const q of paper.questions) {
          resultsMap[q.id] = { score: 80, isCorrect: true };
        }
        const report = fsrs.buildFullMockExamReport(paper, resultsMap, formal.nodes, 165);
        assert.equal(report.subject, spec.subject);
        assert.equal(report.maxScore, spec.maxScore);
        assert.equal(report.scaledScore, Math.round(spec.maxScore * 0.8 * 10) / 10);
        assert.ok(report.njuGapSummary.length > 10);
      }

      // Empty radar summary: strictly 0 NaN
      const emptyRadar = fsrs.computeFourSubjectRadarSummary([]);
      assertNoNaNDeep(emptyRadar, 'emptyRadar');
      assert.equal(emptyRadar.hasAnyMock, false);
      assert.equal(emptyRadar.isAllFourCompleted, false);
      assert.equal(emptyRadar.completedSubjectCount, 0);
      assert.equal(emptyRadar.compositeTotal, 0);
      assert.equal(emptyRadar.bestCompositeTotal, 0);
      assert.equal(emptyRadar.projectedTotal, null);
      assert.equal(emptyRadar.gapToPassLine, null);
      assert.equal(emptyRadar.gapToSafeLine, null);
      assert.equal(emptyRadar.highestRoiSubject, null);
      assert.equal(emptyRadar.compositeStatus, 'empty');
      assert.equal(emptyRadar.maxTotal, 500);
      assert.equal(emptyRadar.passLine, 340);
      assert.equal(emptyRadar.safeLine, 375);
      assert.equal(emptyRadar.subjects.length, 4);

      // Populated 4-subject radar summary (with multi-attempt Politics & Math II)
      const makeMockReport = (id, subject, scaledScore, maxScore, passLine, safeLine, completedAt) => ({
        id,
        subject,
        title: `Mock ${subject}`,
        completedAt,
        durationUsedMinutes: 170,
        scaledScore,
        maxScore,
        passLine,
        safeLine,
        sectionScores: [],
        njuGapSummary: 'summary',
        topRoiTopics: [],
      });

      const populatedReports = [
        // Politics: earlier 70, latest 68 -> best 70, latest 68
        makeMockReport('r-pol-1', 'politics_100', 70, 100, 55, 72, '2026-12-20T11:30:00.000Z'),
        makeMockReport('r-pol-2', 'politics_100', 68, 100, 55, 72, '2026-12-25T11:30:00.000Z'),
        // English I: 74 (above safe 72)
        makeMockReport('r-eng-1', 'english1_100', 74, 100, 55, 72, '2026-12-25T17:00:00.000Z'),
        // Math II: 108 (above pass 90, 7 below safe 115)
        makeMockReport('r-m2-1', 'math2_150', 108, 150, 90, 115, '2026-12-26T11:30:00.000Z'),
        // NJU Bio: 82 (below pass 90 -> critical pass-line bottleneck + highest 10h ROI!)
        makeMockReport('r-bio-1', 'nju_bio_150', 82, 150, 90, 120, '2026-12-26T17:00:00.000Z'),
      ];

      const fullRadar = fsrs.computeFourSubjectRadarSummary(populatedReports);
      assertNoNaNDeep(fullRadar, 'fullRadar');
      assert.equal(fullRadar.hasAnyMock, true);
      assert.equal(fullRadar.isAllFourCompleted, true);
      assert.equal(fullRadar.completedSubjectCount, 4);
      assert.equal(fullRadar.completedMaxTotal, 500);
      // 68 + 74 + 108 + 82 = 332
      assert.equal(fullRadar.compositeTotal, 332);
      // Best: 70 + 74 + 108 + 82 = 334
      assert.equal(fullRadar.bestCompositeTotal, 334);
      assert.equal(fullRadar.projectedTotal, 332);
      assert.equal(fullRadar.gapToPassLine, 8); // 340 - 332
      assert.equal(fullRadar.gapToSafeLine, 43); // 375 - 332
      assert.equal(fullRadar.compositeStatus, 'below_pass');
      assert.equal(fullRadar.bySubject.politics_100.attempts, 2);
      assert.equal(fullRadar.bySubject.politics_100.latestScore, 68);
      assert.equal(fullRadar.bySubject.politics_100.bestScore, 70);
      assert.ok(fullRadar.highestRoiSubject, 'Must compute highest 10h ROI recommendation');
      assert.equal(
        fullRadar.highestRoiSubject.subject,
        'nju_bio_150',
        'NJU Bio (82/150, below passLine 90) must rank #1 highest 10h ROI'
      );
      assert.equal(fullRadar.highestRoiSubject.urgency, 'critical_pass_line');
      assert.ok(fullRadar.highestRoiSubject.estimated10hGain > 0);

      // Verify storage hydration preserves all 4 mock subjects & botanicalSpecies
      const persistedLike = {
        ...formal,
        botanicalSpecies: 'rice',
        fullMockReports: populatedReports,
      };
      const hydrated = storage.migrateAndHydrateState(persistedLike);
      assert.equal(hydrated.botanicalSpecies, 'rice', 'botanicalSpecies must survive hydration');
      const hydratedSubjects = new Set(hydrated.fullMockReports.map((r) => r.subject));
      assert.ok(hydratedSubjects.has('politics_100'), 'politics_100 mock report must survive reload');
      assert.ok(hydratedSubjects.has('nju_bio_150'), 'nju_bio_150 mock report must survive reload');
      assert.ok(hydratedSubjects.has('math2_150'), 'math2_150 mock report must survive reload');
      assert.ok(hydratedSubjects.has('english1_100'), 'english1_100 mock report must survive reload');
    }
  );

  // -------------------------------------------------------------------------
  // Test 2: NJU Biology Lab Data Integrity (bioPathwayData.ts)
  // -------------------------------------------------------------------------
  await runTest(
    '2. bioPathwayData.ts integrity: valid node IDs across all 8 perturbations & edges, >=10 enzyme quiz slots, 6 exp scenarios & strict KaTeX checks',
    () => {
      const nodeIds = new Set();
      assert.ok(bio.METABOLIC_NODES.length >= 25, 'Must define comprehensive metabolic nodes');
      for (const node of bio.METABOLIC_NODES) {
        assert.ok(node.id && !nodeIds.has(node.id), `Duplicate or empty node ID: ${node.id}`);
        nodeIds.add(node.id);
        assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y));
        assert.ok(node.label.length > 0 && node.reactionSummary.length > 0);
      }

      assert.ok(bio.METABOLIC_EDGES.length >= 30, 'Must define comprehensive metabolic edges');
      for (const edge of bio.METABOLIC_EDGES) {
        assert.ok(nodeIds.has(edge.from), `Edge ${edge.id} references unknown from node: ${edge.from}`);
        assert.ok(nodeIds.has(edge.to), `Edge ${edge.id} references unknown to node: ${edge.to}`);
      }

      // All 8 perturbations
      assert.equal(bio.METABOLIC_PERTURBATIONS.length, 8, 'Must include all 8 classic NJU Bio perturbations');
      const pertIds = new Set();
      for (const p of bio.METABOLIC_PERTURBATIONS) {
        assert.ok(p.id && !pertIds.has(p.id), `Duplicate perturbation ID: ${p.id}`);
        pertIds.add(p.id);
        assert.ok(
          p.blockedNodeIds.length + p.activatedNodeIds.length > 0,
          `Perturbation ${p.id} must target at least one blocked or activated node`
        );
        for (const listName of [
          'blockedNodeIds',
          'accumulatedNodeIds',
          'depletedNodeIds',
          'activatedNodeIds',
        ]) {
          for (const nid of p[listName]) {
            assert.ok(
              nodeIds.has(nid),
              `Perturbation ${p.id}.${listName} references invalid node ID: ${nid}`
            );
          }
        }
        assert.ok(p.metrics.atp?.badge && p.metrics.nadh?.badge && p.metrics.o2?.badge && p.metrics.extra?.badge);
        assert.ok(p.flashcardFront.length > 0 && p.flashcardBack.length > 0);
        // KaTeX Rule B check on flashcardLatex (no outer $ or $$)
        assert.ok(
          typeof p.flashcardLatex === 'string' &&
            p.flashcardLatex.trim().length > 0 &&
            !p.flashcardLatex.trim().startsWith('$') &&
            !p.flashcardLatex.trim().endsWith('$'),
          `Perturbation ${p.id}.flashcardLatex must be raw LaTeX without outer $ (KaTeX Rule B)`
        );
        // Strict KaTeX compilation check
        const rendered = katex.renderToString(p.flashcardLatex.trim(), {
          throwOnError: true,
          displayMode: false,
        });
        assert.ok(rendered.includes('katex'), `KaTeX failed to render flashcardLatex for ${p.id}`);
      }

      // >= 10 enzyme quiz slots
      assert.ok(
        bio.ENZYME_QUIZ_SLOTS.length >= 10,
        `Expected >= 10 enzyme quiz slots, got ${bio.ENZYME_QUIZ_SLOTS.length}`
      );
      for (const slot of bio.ENZYME_QUIZ_SLOTS) {
        assert.ok(nodeIds.has(slot.nodeId), `Quiz slot ${slot.id} references invalid nodeId: ${slot.nodeId}`);
        assert.ok(Array.isArray(slot.options) && slot.options.length >= 4, `Quiz slot ${slot.id} needs >=4 options`);
        assert.ok(
          slot.options.includes(slot.correctOption),
          `Quiz slot ${slot.id} correctOption not found in options`
        );
      }

      // 6 experimental design scenarios
      assert.equal(
        bio.EXPERIMENTAL_DESIGN_SCENARIOS.length,
        6,
        'Must provide exactly 6 NJU Biology experimental design scenarios'
      );
      for (const sc of bio.EXPERIMENTAL_DESIGN_SCENARIOS) {
        assert.ok(sc.id && sc.title && sc.background && sc.targetQuestion);
        assert.ok(sc.recommendedTechniques.length >= 3);
        assert.ok(sc.scoringKeywords.length >= 6);
        for (const stepKey of [
          'hypothesis',
          'controls',
          'techniques',
          'expectedResults',
          'troubleshooting',
        ]) {
          assert.ok(
            typeof sc.modelAnswer[stepKey] === 'string' && sc.modelAnswer[stepKey].trim().length >= 30,
            `Scenario ${sc.id}.modelAnswer.${stepKey} must be detailed`
          );
        }
      }
    }
  );

  // -------------------------------------------------------------------------
  // Test 3: Botanical Precision Greenhouse Growth Engine
  // -------------------------------------------------------------------------
  await runTest(
    '3. computeBotanicalGrowth: hydrated seed on formal zero-start, smooth progression through all 6 stages to silique, species notes & vitality triggers',
    () => {
      const now = new Date('2026-12-26T16:00:00.000Z');
      const formal = seed.createFreshFormalStudyState();

      // 3A. Formal zero-start -> hydrated `seed` at 0%, 0 NaN
      const zeroGrowth = computeBotanicalGrowth(formal, now);
      assertNoNaNDeep(zeroGrowth, 'zeroGrowth');
      assert.equal(zeroGrowth.species, 'arabidopsis');
      assert.equal(zeroGrowth.stageId, 'seed');
      assert.equal(zeroGrowth.stageIndex, 0);
      assert.equal(zeroGrowth.vitality, 'hydrated');
      assert.equal(zeroGrowth.growthPoints, 0);
      assert.equal(zeroGrowth.progressToNextPct, 0);
      assert.equal(zeroGrowth.overallProgressPct, 0);
      assert.equal(zeroGrowth.overdueRescueCount, 0);
      assert.equal(zeroGrowth.hasRecentEmergencyEscape, false);

      // Species switch produces distinct rice note
      const riceZero = computeBotanicalGrowth({ ...formal, botanicalSpecies: 'rice' }, now);
      assert.equal(riceZero.species, 'rice');
      assert.notEqual(riceZero.stageNote, zeroGrowth.stageNote);

      // 3B. Monotonic stage progression through all 6 stages (seed -> cotyledon -> rosette -> bolting -> flowering -> silique)
      const stageFixtures = [
        { expected: 'seed', streakDays: 0, focusMinutes: 0, mastery: 0, tasks: 0, reports: 0, vocab: 0 },
        { expected: 'cotyledon', streakDays: 3, focusMinutes: 600, mastery: 10, tasks: 5, reports: 0, vocab: 0 },
        { expected: 'rosette', streakDays: 8, focusMinutes: 1800, mastery: 25, tasks: 15, reports: 1, vocab: 30 },
        { expected: 'bolting', streakDays: 16, focusMinutes: 3600, mastery: 45, tasks: 30, reports: 2, vocab: 60 },
        { expected: 'flowering', streakDays: 25, focusMinutes: 6000, mastery: 65, tasks: 50, reports: 4, vocab: 100 },
        { expected: 'silique', streakDays: 45, focusMinutes: 12000, mastery: 85, tasks: 80, reports: 8, vocab: 220 },
      ];

      let prevPoints = -1;
      for (const fx of stageFixtures) {
        const state = {
          ...formal,
          studentProfile: { ...formal.studentProfile, streakDays: fx.streakDays },
          nodes: formal.nodes.map((n) => ({ ...n, mastery: fx.mastery })),
          heatmapHistory:
            fx.focusMinutes > 0
              ? {
                  '2026-12-25': {
                    date: '2026-12-25',
                    focusMinutes: fx.focusMinutes,
                    tasksDone: fx.tasks,
                    quizzesDone: fx.reports,
                    vocabDone: fx.vocab,
                  },
                }
              : {},
        };
        const g = computeBotanicalGrowth(state, now);
        assertNoNaNDeep(g, `growth_${fx.expected}`);
        assert.equal(
          g.stageId,
          fx.expected,
          `Expected stage ${fx.expected} (points=${g.growthPoints}), got ${g.stageId}`
        );
        assert.ok(g.growthPoints >= prevPoints, 'Growth points must increase monotonically');
        prevPoints = g.growthPoints;
        if (fx.expected === 'silique') {
          assert.equal(g.nextStageId, null);
          assert.equal(g.progressToNextPct, 100);
          assert.equal(g.overallProgressPct, 100);
        }
      }

      assert.equal(BOTANICAL_STAGES.length, 6);

      // 3C. Vitality -> needs_water when emergency escape occurred within 48h
      const escapedState = {
        ...formal,
        focus: {
          ...formal.focus,
          emergencyEscapeUnlockedAt: '2026-12-26T10:00:00.000Z',
        },
      };
      const escapedGrowth = computeBotanicalGrowth(escapedState, now);
      assert.equal(escapedGrowth.hasRecentEmergencyEscape, true);
      assert.equal(escapedGrowth.vitality, 'needs_water');

      // 3D. Vitality -> needs_water when overdue FSRS rescue items > 5
      const overdueState = {
        ...formal,
        nodes: formal.nodes.map((n, idx) =>
          idx < 7
            ? {
                ...n,
                fsrs: {
                  ...n.fsrs,
                  reps: 3,
                  state: 'review',
                  stability: 1.0,
                  lastReviewedAt: '2026-10-01T00:00:00.000Z',
                },
              }
            : n
        ),
      };
      const overdueGrowth = computeBotanicalGrowth(overdueState, now);
      assert.ok(overdueGrowth.overdueRescueCount > 5);
      assert.equal(overdueGrowth.vitality, 'needs_water');
    }
  );

  // -------------------------------------------------------------------------
  // Test 4: Pre-Exam 7-Day A4 Foldable Pocket Booklet HTML
  // -------------------------------------------------------------------------
  await runTest(
    '4. exportPreExamFoldBookletHtml: valid A4 foldable HTML with fold-line marker on formal zero-start & populated mistakes (0 raw undefined/NaN)',
    () => {
      const formal = seed.createFreshFormalStudyState();

      // 4A. Formal zero-start -> fallback formula/key-point booklet
      const zeroHtml = exporter.exportPreExamFoldBookletHtml(formal);
      assert.ok(zeroHtml.startsWith('<!DOCTYPE html>'), 'Must output full HTML5 document');
      assert.ok(zeroHtml.includes('size: A4 portrait'), 'Must configure A4 portrait @page CSS');
      assert.ok(
        zeroHtml.includes('沿此虚线对折遮挡答案区'),
        'Must include center dashed fold-line marker'
      );
      assert.ok(
        zeroHtml.includes('考前高频核心公式与易错避坑速查小册'),
        'Formal zero-start must use formula fallback title'
      );
      assert.ok(zeroHtml.includes('<math'), 'Must render offline KaTeX MathML formulas');
      const zeroRowMatches = zeroHtml.match(/<article class="fold-row">/g) || [];
      assert.ok(
        zeroRowMatches.length >= 10 && zeroRowMatches.length <= 30,
        `Zero-start booklet must contain 10..30 rows, got ${zeroRowMatches.length}`
      );
      assert.ok(!/\bundefined\b/.test(zeroHtml), 'Zero-start HTML must contain zero raw "undefined"');
      assert.ok(!/\bNaN\b/.test(zeroHtml), 'Zero-start HTML must contain zero raw "NaN"');

      // 4B. Populated mistakes (>30 mistakes to assert Top-30 cap + unresolved prioritization)
      const manyMistakes = formal.questions.slice(0, 36).map((q, idx) => ({
        id: `m-booklet-${idx}`,
        questionId: q.id,
        courseId: q.courseId,
        nodeId: q.nodeId,
        wrongAnswer: 'A',
        errorTag: idx % 2 === 0 ? '计算失误' : '概念混淆',
        reasonTag: idx % 2 === 0 ? 'calculation_slip' : 'concept_gap',
        aiDiagnosis: `第 ${idx + 1} 题高频避坑提示：检查边界条件与关键公式推导。`,
        wrongCount: idx === 5 ? 9 : 1 + (idx % 4),
        lastWrongAt: '2026-12-25T10:00:00.000Z',
        nextReviewAt: '2026-12-24T10:00:00.000Z',
        resolved: idx < 4, // first 4 resolved, remaining 32 unresolved
      }));

      const mistakeState = {
        ...formal,
        mistakes: manyMistakes,
      };
      const mistakeHtml = exporter.exportPreExamFoldBookletHtml(mistakeState);
      assert.ok(mistakeHtml.startsWith('<!DOCTYPE html>'));
      assert.ok(mistakeHtml.includes('size: A4 portrait'));
      assert.ok(mistakeHtml.includes('沿此虚线对折遮挡答案区'));
      assert.ok(
        mistakeHtml.includes('考前 7 天 A4 折叠高危错题小册'),
        'Populated mistake state must use high-risk mistake booklet title'
      );
      const mistakeRows = mistakeHtml.match(/<article class="fold-row">/g) || [];
      assert.equal(mistakeRows.length, 30, 'Booklet must cap populated mistakes at Top-30');
      assert.ok(
        mistakeHtml.includes('高危 · 错 9 次'),
        'Highest wrongCount unresolved mistake must be included in Top-30'
      );
      assert.ok(!/\bundefined\b/.test(mistakeHtml), 'Mistake HTML must contain zero raw "undefined"');
      assert.ok(!/\bNaN\b/.test(mistakeHtml), 'Mistake HTML must contain zero raw "NaN"');
    }
  );

  console.log(`\nAll ${passed} v2.9.0 verification suites PASSED.`);
} finally {
  loaded.cleanup();
}
