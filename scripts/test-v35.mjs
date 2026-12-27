#!/usr/bin/env node
/**
 * Automated v3.5.0 Verification Suite (Wave 9: English I 30-Point Timed Essay
 * Grading Studio + Whole-Paper Exam Splitter -> Instant Exam + Weekly Report
 * HiDPI PNG Card + 116 Math II Formulas / 82 Eng1 Long Sentences / 16 Essay
 * Templates Low-DOM Pagination + Loopback Bridge & 357-Day Full-Load Perf +
 * Strict 6-Item Primary Sidebar Nav + 225+ Full-Site Button Audit):
 *
 * 1. Vault Knowledge Expansion & Low-DOM Pagination:
 *    - Live-bundles `math2Bank.ts` & `english1Bank.ts` to assert exact 116 Math II
 *      formulas/counterexamples (pure `.latex` without `$`, 0 raw `**`), 82 English I
 *      long sentences (100% deduplicated, 0 raw `**`), and 16 high-score essay templates
 *      (8 Part A + 8 Part B, 0 raw `**`), plus pagination controls in `ResourceVaultPanels.tsx`
 *      and `MistakeBookPanel.tsx`.
 * 2. English I 30-Point Timed Essay Grading & Sentence Upgrade Engine (`essayGrader.ts`):
 *    - Verifies exports (`analyzeEnglishEssay`, `countEnglishWords`, `buildOfflineEssayGrade`,
 *      `gradeEnglishEssayStream`, `ESSAY_SAMPLE_DRAFTS`), live word-ruler + Chinglish detection,
 *      honest offline 4-dimension 1-5 band scoring + sentence upgrades, archive service,
 *      `EssayWritingStudioModal.tsx` short-screen & keyboard-isolation contract, and unit tests.
 * 3. Whole-Paper Exam Splitter -> Instant Exam Launch (`questionBankImport.ts`):
 *    - Verifies `parseWholeExamPaper`, `SAMPLE_WHOLE_EXAM_PAPER`, `revalidateParsedPaperItem`,
 *      `computeWholeExamPaperStats`, `convertParsedPaperItemsToQuestions`, live parsing of the
 *      6-question mixed sample with 0 KaTeX errors, `startCustomPaperQuiz` store wiring, Tab 4 UI
 *      in `QuestionBankManagerModal.tsx`, and `paperSplitter.test.ts`.
 * 4. Weekly Study Report HiDPI PNG Card (`reportCardCanvas.ts` + `WeeklyReportModal.tsx`):
 *    - Verifies `computeWeeklyReportMetrics`, `renderWeeklyReportToCanvas`, `exportWeeklyReportPng`,
 *      `downloadWeeklyReportPng`, `copyWeeklyReportToClipboard`, 1080x1840 HiDPI geometry,
 *      zero-start 0 NaN calculation, Dashboard & Analytics dual entries, and `reportCardCanvas.test.ts`.
 * 5. Real Loopback BrowserBridge & 357-Day Full-Load Perf Tests + Strict 6-Item Sidebar Nav:
 *    - Verifies `src/__tests__/browserBridge.test.ts` and `src/__tests__/fullLoadPerf.test.ts`
 *      exist with real loopback/357-day/chaos coverage, and asserts `Sidebar.tsx` `usePrimaryNavItems`
 *      defines strictly 6 primary routes (zero menu bloat).
 * 6. Extended v3.5.0 Button E2E Spec (>= 225 checks / >= 220 buttons), CI Wiring & Report:
 *    - Syntax-checks `tests/e2e/button-audit.spec.mjs`, verifies v3.5.0 coverage markers,
 *      package/CI wiring, and validates `docs/BUTTON_AUDIT_REPORT.md` completeness & 0 privacy leaks.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function readText(relPath) {
  const full = path.join(projectRoot, relPath);
  assert.ok(fs.existsSync(full), `Required file missing: ${relPath}`);
  return fs.readFileSync(full, 'utf8');
}

let passed = 0;
async function runTest(name, fn) {
  await fn();
  passed += 1;
  console.log(`[PASS] ${name}`);
}

async function bundleTsModule(relPath, extraPlugins = []) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-v35-test-'));
  const outPath = path.join(tmpDir, 'mod.mjs');
  try {
    await esbuild.build({
      entryPoints: [path.join(projectRoot, relPath)],
      outfile: outPath,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      external: ['electron'],
      plugins: extraPlugins,
      logLevel: 'silent',
    });
    const mod = await import(pathToFileURL(outPath).href);
    return {
      mod,
      cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
    };
  } catch (err) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    throw err;
  }
}

// ===========================================================================
// Test 1: 116 Formulas / 82 Long Sentences / 16 Essay Templates & Pagination
// ===========================================================================
await runTest(
  '1. Vault Knowledge Expansion (116 Formulas / 82 Long Sentences / 16 Essay Templates) & Low-DOM Pagination',
  async () => {
    const vaultPanelsSrc = readText('src/components/curriculum/panels/ResourceVaultPanels.tsx');
    const mistakePanelSrc = readText('src/components/exam/panels/MistakeBookPanel.tsx');

    for (const marker of [
      'VAULT_PAGE_SIZE',
      'data-pagination-footer',
      'data-pagination-action="load-more"',
      'data-pagination-action="expand-all"',
      'data-pagination-action="collapse"',
      'open-essay-studio-btn',
    ]) {
      assert.ok(vaultPanelsSrc.includes(marker), `ResourceVaultPanels.tsx missing marker: ${marker}`);
    }
    assert.ok(
      mistakePanelSrc.includes('加载更多') || mistakePanelSrc.includes('PAGE_SIZE'),
      'MistakeBookPanel.tsx missing low-DOM pagination controls'
    );

    const { mod: mathMod, cleanup: cleanupMath } = await bundleTsModule('src/data/math2Bank.ts');
    try {
      const formulas = mathMod.MATH2_FORMULAS;
      assert.ok(Array.isArray(formulas), 'MATH2_FORMULAS must be an array');
      assert.equal(formulas.length, 116, `Expected exact 116 Math II formulas, got ${formulas.length}`);

      const seenFormulaIds = new Set();
      for (const f of formulas) {
        assert.ok(f.id && !seenFormulaIds.has(f.id), `Duplicate or missing formula id: ${f.id}`);
        seenFormulaIds.add(f.id);
        assert.ok(typeof f.latex === 'string' && f.latex.trim().length > 0, `Empty latex in ${f.id}`);
        assert.ok(!f.latex.includes('$'), `Formula ${f.id}.latex must be pure LaTeX without "$" delimiters`);
        assert.ok(
          !f.name.includes('**') && !(f.usageTip || '').includes('**') && !(f.pitfall || '').includes('**'),
          `Raw ** Markdown leaked in formula ${f.id}`
        );
      }
    } finally {
      cleanupMath();
    }

    const { mod: engMod, cleanup: cleanupEng } = await bundleTsModule('src/data/english1Bank.ts');
    try {
      const sentences = engMod.ENG1_LONG_SENTENCES;
      const essays = engMod.ENG1_ESSAY_TEMPLATES;
      assert.ok(Array.isArray(sentences), 'ENG1_LONG_SENTENCES must be an array');
      assert.equal(sentences.length, 82, `Expected exact 82 Eng1 long sentences, got ${sentences.length}`);
      assert.ok(Array.isArray(essays), 'ENG1_ESSAY_TEMPLATES must be an array');
      assert.equal(essays.length, 16, `Expected exact 16 Eng1 essay templates, got ${essays.length}`);

      const seenSentIds = new Set();
      const seenSentTexts = new Set();
      for (const s of sentences) {
        assert.ok(s.id && !seenSentIds.has(s.id), `Duplicate sentence id: ${s.id}`);
        seenSentIds.add(s.id);
        const norm = s.sentence.trim().toLowerCase();
        assert.ok(!seenSentTexts.has(norm), `Duplicate sentence text in ${s.id}`);
        seenSentTexts.add(norm);
        assert.ok(
          !s.sentence.includes('**') && !s.translation.includes('**') && !s.mainClause.includes('**'),
          `Raw ** leaked in long sentence ${s.id}`
        );
      }

      const partA = essays.filter((e) => e.kind === 'part_a');
      const partB = essays.filter((e) => e.kind === 'part_b');
      assert.equal(partA.length, 8, `Expected 8 Part A templates, got ${partA.length}`);
      assert.equal(partB.length, 8, `Expected 8 Part B templates, got ${partB.length}`);
      const seenEssayIds = new Set();
      for (const e of essays) {
        assert.ok(e.id && !seenEssayIds.has(e.id), `Duplicate essay id: ${e.id}`);
        seenEssayIds.add(e.id);
        assert.ok(
          !e.title.includes('**') && !e.scenario.includes('**') && !e.sampleEssay.includes('**'),
          `Raw ** leaked in essay template ${e.id}`
        );
      }
    } finally {
      cleanupEng();
    }
  }
);

// ===========================================================================
// Test 2: analyzeEnglishEssay, Essay Grader & EssayWritingStudioModal
// ===========================================================================
await runTest(
  '2. English I 30-Point Essay Studio (analyzeEnglishEssay, offline 4-dim grading, keyboard isolation & archive)',
  async () => {
    const modalSrc = readText('src/components/curriculum/EssayWritingStudioModal.tsx');
    const archiveSrc = readText('src/services/essayArchive.ts');
    readText('src/__tests__/essayGrader.test.ts');

    assert.ok(
      /max-h-\[9[02]vh\]/.test(modalSrc) && /overflow-y-auto/.test(modalSrc),
      'EssayWritingStudioModal.tsx must enforce short-screen max-h-[90/92vh] + overflow-y-auto'
    );
    assert.ok(modalSrc.includes('stopPropagation'), 'EssayWritingStudioModal.tsx must isolate form keydown events');
    assert.ok(modalSrc.includes("'Escape'"), 'EssayWritingStudioModal.tsx must support Escape key dismissal');
    assert.ok(archiveSrc.includes('qh_essay_practice_archive_v1'), 'essayArchive.ts missing storage key');

    const { mod: essayMod, cleanup } = await bundleTsModule('src/services/ai/essayGrader.ts');
    try {
      for (const expName of [
        'ESSAY_SAMPLE_DRAFTS',
        'countEnglishWords',
        'analyzeEnglishEssay',
        'buildOfflineEssayGrade',
        'gradeEnglishEssayStream',
      ]) {
        assert.ok(expName in essayMod, `essayGrader.ts missing export "${expName}"`);
      }

      const partAAnalysis = essayMod.analyzeEnglishEssay(essayMod.ESSAY_SAMPLE_DRAFTS.part_a.draft, 'part_a');
      const partBAnalysis = essayMod.analyzeEnglishEssay(essayMod.ESSAY_SAMPLE_DRAFTS.part_b.draft, 'part_b');
      assert.ok(partAAnalysis.wordCount >= 70 && partAAnalysis.chinglishIssues.length >= 2, 'Part A sample analysis failed');
      assert.ok(partBAnalysis.wordCount >= 130 && partBAnalysis.chinglishIssues.length >= 3, 'Part B sample analysis failed');
      assert.ok(!JSON.stringify(partBAnalysis).includes('NaN'), 'analyzeEnglishEssay leaked NaN');

      const offlineGrade = essayMod.buildOfflineEssayGrade(
        {
          essayText: essayMod.ESSAY_SAMPLE_DRAFTS.part_b.draft,
          kind: 'part_b',
          promptTitle: essayMod.ESSAY_SAMPLE_DRAFTS.part_b.title,
        },
        partBAnalysis,
        { engine: 'builtin', model: 'offline-rule-engine', isLiveExternal: false }
      );
      assert.equal(offlineGrade.maxScore, 20);
      assert.equal(offlineGrade.attribution.isLiveExternal, false);
      assert.ok(offlineGrade.estimatedScore > 0 && offlineGrade.estimatedScore <= 20);
      assert.ok(offlineGrade.sentenceUpgrades.length >= 2, 'Expected >= 2 sentence upgrades');
      for (const key of ['content', 'grammar', 'vocabulary', 'cohesion']) {
        const dim = offlineGrade.dimensions[key];
        assert.ok(dim && dim.band >= 1 && dim.band <= 5, `Invalid dimension band for ${key}`);
      }
      assert.ok(!JSON.stringify(offlineGrade).includes('NaN'), 'Offline essay grade leaked NaN');
    } finally {
      cleanup();
    }
  }
);

// ===========================================================================
// Test 3: parseWholeExamPaper & Whole-Paper Exam Splitter -> Instant Exam
// ===========================================================================
await runTest(
  '3. Whole-Paper Exam Splitter (parseWholeExamPaper, 6-question sample, 0 KaTeX errors & startCustomPaperQuiz)',
  async () => {
    const modalSrc = readText('src/components/exam/QuestionBankManagerModal.tsx');
    const storeSrc = readText('src/store/useStudyStore.tsx');
    readText('src/__tests__/paperSplitter.test.ts');

    for (const marker of [
      '整套真题智能拆卷',
      '填入示例整卷',
      '一键导入套卷并立刻开考',
      'startCustomPaperQuiz',
    ]) {
      assert.ok(modalSrc.includes(marker), `QuestionBankManagerModal.tsx missing marker: ${marker}`);
    }
    assert.ok(storeSrc.includes('startCustomPaperQuiz'), 'useStudyStore.tsx must expose startCustomPaperQuiz');

    const { mod: importMod, cleanup } = await bundleTsModule('src/services/questionBankImport.ts');
    try {
      for (const expName of [
        'SAMPLE_WHOLE_EXAM_PAPER',
        'parseWholeExamPaper',
        'revalidateParsedPaperItem',
        'computeWholeExamPaperStats',
        'convertParsedPaperItemsToQuestions',
      ]) {
        assert.ok(expName in importMod, `questionBankImport.ts missing export "${expName}"`);
      }

      const parsed = importMod.parseWholeExamPaper(importMod.SAMPLE_WHOLE_EXAM_PAPER, {});
      assert.equal(parsed.items.length, 6, `Expected 6 questions from SAMPLE_WHOLE_EXAM_PAPER, got ${parsed.items.length}`);
      assert.equal(parsed.stats.total, 6);
      assert.equal(parsed.stats.katexErrorCount, 0, 'Sample paper must have 0 KaTeX errors');
      assert.ok(parsed.stats.single >= 2 && parsed.stats.multi >= 1 && parsed.stats.subjective >= 2);

      const converted = importMod.convertParsedPaperItemsToQuestions(parsed.items, {
        sourceTag: parsed.paperTitle || '2025 考研联考仿真真题套卷',
      });
      assert.equal(converted.length, 6, 'Converted question count mismatch');
      for (const q of converted) {
        assert.ok(!q.prompt.includes('**') && !q.explanation.includes('**'), `Raw ** in parsed question ${q.id}`);
      }
    } finally {
      cleanup();
    }
  }
);

// ===========================================================================
// Test 4: computeWeeklyReportMetrics & WeeklyReportModal HiDPI PNG Export
// ===========================================================================
await runTest(
  '4. Weekly Study Report HiDPI PNG Card (computeWeeklyReportMetrics, 1080x1840 canvas & dual entries)',
  async () => {
    const modalSrc = readText('src/components/analytics/WeeklyReportModal.tsx');
    const dashSrc = readText('src/components/dashboard/DashboardView.tsx');
    const analyticsSrc = readText('src/components/analytics/AnalyticsView.tsx');
    readText('src/__tests__/reportCardCanvas.test.ts');

    assert.ok(dashSrc.includes('dashboard-weekly-report-btn'), 'DashboardView.tsx missing WeeklyReportModal trigger');
    assert.ok(analyticsSrc.includes('analytics-weekly-report-btn'), 'AnalyticsView.tsx missing WeeklyReportModal trigger');
    assert.ok(
      modalSrc.includes('weekly-report-theme-light') &&
        modalSrc.includes('weekly-report-theme-dark') &&
        modalSrc.includes('weekly-report-preview-img'),
      'WeeklyReportModal.tsx missing required theme/preview testids'
    );

    const { mod: reportMod, cleanup: cleanupReport } = await bundleTsModule('src/services/reportCardCanvas.ts');
    const { mod: seedMod, cleanup: cleanupSeed } = await bundleTsModule('src/data/seedData.ts');
    try {
      for (const expName of [
        'REPORT_CANVAS_LOGICAL_WIDTH',
        'REPORT_CANVAS_LOGICAL_HEIGHT',
        'REPORT_CANVAS_SCALE',
        'computeWeeklyReportMetrics',
        'renderWeeklyReportToCanvas',
        'exportWeeklyReportPng',
        'downloadWeeklyReportPng',
        'copyWeeklyReportToClipboard',
      ]) {
        assert.ok(expName in reportMod, `reportCardCanvas.ts missing export "${expName}"`);
      }

      assert.equal(reportMod.REPORT_CANVAS_LOGICAL_WIDTH * reportMod.REPORT_CANVAS_SCALE, 1080);
      assert.equal(reportMod.REPORT_CANVAS_LOGICAL_HEIGHT * reportMod.REPORT_CANVAS_SCALE, 1840);

      const freshState = seedMod.createFreshFormalStudyState();
      const metrics = reportMod.computeWeeklyReportMetrics(freshState, new Date('2026-12-27T12:00:00.000Z'));
      assert.equal(metrics.isZeroStart, true);
      assert.equal(metrics.totalWeeks, 51);
      assert.ok(metrics.subjectMasteries.length >= 4, 'Expected >= 4 subject mastery slots');
      assert.ok(metrics.nextWeekTopAction?.title?.length > 0, 'Missing nextWeekTopAction title');
      assert.ok(!JSON.stringify(metrics).includes('NaN'), 'computeWeeklyReportMetrics leaked NaN');
    } finally {
      cleanupReport();
      cleanupSeed();
    }
  }
);

// ===========================================================================
// Test 5: browserBridge.test.ts, fullLoadPerf.test.ts & Strict 6-Item Sidebar
// ===========================================================================
await runTest(
  '5. Real Loopback Bridge & 357-Day Full-Load Perf Suites + Strict 6-Item Primary Sidebar Nav',
  () => {
    const bridgeTestSrc = readText('src/__tests__/browserBridge.test.ts');
    const perfTestSrc = readText('src/__tests__/fullLoadPerf.test.ts');
    const sidebarSrc = readText('src/components/layout/Sidebar.tsx');

    assert.ok(
      bridgeTestSrc.includes('BrowserBridgeManager') && bridgeTestSrc.includes('127.0.0.1'),
      'browserBridge.test.ts must exercise real BrowserBridgeManager on 127.0.0.1'
    );
    assert.ok(
      perfTestSrc.includes('357') &&
        perfTestSrc.includes('2000') &&
        perfTestSrc.includes('QuotaExceededError'),
      'fullLoadPerf.test.ts must exercise 357-day, 2,000-card & QuotaExceededError chaos coverage'
    );

    // Extract usePrimaryNavItems() array and verify strictly 6 primary routes
    const fnMatch = sidebarSrc.match(/function usePrimaryNavItems\(\)[\s\S]*?return useMemo\(\s*\(\)\s*=>\s*\[([\s\S]*?)\],\s*\[/);
    assert.ok(fnMatch, 'Could not locate usePrimaryNavItems() primary nav list in Sidebar.tsx');
    const routeMatches = [...fnMatch[1].matchAll(/route:\s*'([^']+)'/g)].map((m) => m[1]);
    assert.deepEqual(
      routeMatches,
      ['dashboard', 'curriculum', 'flashcards', 'exam', 'analytics', 'settings'],
      `Primary sidebar routes drifted from strict 6-item contract: [${routeMatches.join(', ')}]`
    );
  }
);

// ===========================================================================
// Test 6: Extended v3.5.0 Button E2E Spec, CI Gate & docs/BUTTON_AUDIT_REPORT.md
// ===========================================================================
await runTest(
  '6. Extended Button E2E Spec (v3.5.0 >= 225 checks), CI Gate & docs/BUTTON_AUDIT_REPORT.md Completeness',
  () => {
    const e2ePath = path.join(projectRoot, 'tests/e2e/button-audit.spec.mjs');
    const e2eSrc = readText('tests/e2e/button-audit.spec.mjs');
    const reportSrc = readText('docs/BUTTON_AUDIT_REPORT.md');
    const pkg = JSON.parse(readText('package.json'));
    const ciYml = readText('.github/workflows/ci-quality.yml');

    // Valid JS syntax check
    execFileSync(process.execPath, ['--check', e2ePath], { stdio: 'pipe' });

    // Verify all v3.5.0 E2E coverage markers
    for (const marker of [
      'aside nav[aria-label="主导航"] button',
      'essay-writing-studio-modal',
      'essay-fill-sample-draft',
      'essay-submit-grade-btn',
      'essay-sentence-upgrade-card',
      'exam-open-essay-studio-btn',
      '整套真题智能拆卷',
      '填入示例整卷',
      '一键导入套卷并立刻开考',
      'weekly-report-modal',
      'weekly-report-theme-light',
      'weekly-report-theme-dark',
      'naturalWidth >= 1000',
      'data-pagination-footer="formulas"',
      'data-pagination-footer="sentences"',
      '01-v35-essay-studio-1440.png',
      '02-v35-paper-splitter-1280x720.png',
      '03-v35-weekly-report-light-1440.png',
      '04-v35-weekly-report-dark-1440.png',
      '05-v35-vault-pagination-1440.png',
      '06-v35-landing-v35-1440.png',
    ]) {
      assert.ok(e2eSrc.includes(marker), `tests/e2e/button-audit.spec.mjs missing v3.5.0 marker: ${marker}`);
    }

    // Verify docs/BUTTON_AUDIT_REPORT.md completeness & zero privacy leaks
    assert.ok(
      reportSrc.length >= 4500,
      `docs/BUTTON_AUDIT_REPORT.md unexpectedly brief (${reportSrc.length} chars)`
    );
    for (const requiredSection of [
      'v3.5.0',
      'v3.4.0',
      '1440×900',
      '1280×720',
      '390×844',
      'EssayWritingStudioModal',
      'QuestionBankManagerModal',
      'WeeklyReportModal',
      'CalcSpeedDrillModal',
      'MilestoneCalendarCard',
      '116',
      '82',
      '16',
      '357',
      'Guard 1',
      'Guard 7',
      'test:v35',
      'test:guards',
      'test:e2e:buttons',
    ]) {
      assert.ok(
        reportSrc.includes(requiredSection),
        `docs/BUTTON_AUDIT_REPORT.md missing required section/marker: "${requiredSection}"`
      );
    }

    for (const forbidden of [/\/Users\/bytedance\b/i, /byted\.org/i, /bytedance\.net/i, /chenmengliang/i]) {
      assert.ok(!forbidden.test(reportSrc), `Privacy/internal pattern ${forbidden} leaked in docs/BUTTON_AUDIT_REPORT.md`);
    }

    // Package & CI check (strict when bumped to >= 3.5.0)
    if (String(pkg.version || '').startsWith('3.5.')) {
      assert.equal(pkg.scripts['test:v35'], 'node scripts/test-v35.mjs');
      assert.ok(ciYml.includes('npm run test:v35'), '.github/workflows/ci-quality.yml missing npm run test:v35');
    }
  }
);

console.log(`\nAll ${passed} v3.5.0 automated checks PASSED!\n`);
