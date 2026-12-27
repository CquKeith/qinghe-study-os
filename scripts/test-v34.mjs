#!/usr/bin/env node
/**
 * Automated v3.4.0 Verification Suite (Wave 8: Local Gemini CLI Smart Setup +
 * Math II 3D Expansion & 10-Min Calc Speed Drill + 3 Blender Bio 3D Models +
 * Politics 150 Multi-Choice Traps & 5 Frameworks + 357-Day 51-Week Milestone
 * Calendar + Full-Site Button Audit Report):
 *
 * 1. 3 New Blender 5.3.0 Bio 3D `.glb` Specimens (`ribosome_80s`, `gpcr_complex`, `nucleosome`):
 *    - Verifies file existence, strict size <= 250 KB, glTF v2 binary magic header (`0x46546C67`),
 *      expected named sub-meshes inside the GLB JSON chunk, `BIO_3D_MODELS.length === 7`, and
 *      procedural fallback + responsive switcher bar in `Bio3dAnatomyLab.tsx`.
 * 2. Math II Calc Speed Drill Engine & 3D Lab Expansion (`calcDrillEngine.ts`, `CalcSpeedDrillModal.tsx`, `math3dExtraData.ts`):
 *    - Bundles and invokes `calcDrillEngine.ts` to verify all core exports, deterministic seeding,
 *      all 6 categories, exact rational grading, and zero raw `**` asterisks.
 *    - Bundles and invokes `math3dExtraData.ts` to verify Scenes 4 & 5 (`ALL_MATH_3D_SCENES.length === 5`)
 *      and finite analytical outputs (0 NaN).
 * 3. Politics 150 Multi-Choice Traps + 5 Analysis Frameworks Lazy Isolated Chunk (`politicsTraps150.ts`, `arsenal/index.ts`, `vite.config.ts`):
 *    - Verifies 150 deduplicated multi-choice questions (4 options, 2-4 sorted answers, 0 raw `**`),
 *      5 copyable analysis frameworks, 6-pack catalog, dynamic `import('./politicsTraps150')`,
 *      and isolated `dist-web/assets/arsenal-politics-traps-*.js` chunk when `dist-web/` is present.
 * 4. Cross-Platform Local Gemini CLI Setup (`electron/geminiCliSetup.ts`, `main.ts`, `preload.ts`, `AiEngineTab.tsx`):
 *    - Verifies macOS + Win11 augmented PATH building, strict `@google/gemini-cli` whitelist,
 *      3 IPC channels (`ai:inspect-gemini-cli`, `ai:install-gemini-cli`, `ai:launch-gemini-cli-login`),
 *      command/path injection rejection, secret log sanitization, and UI dual badges + wizard controls.
 * 5. 357-Day · 51-Week Preparation Milestone Calendar (`MilestoneCalendarCard.tsx`, `AnalyticsView.tsx`, `DashboardView.tsx`):
 *    - Live-bundles and invokes `computeMilestoneCalendarSummary` against formal zero-record state
 *      and active progress state to verify 51 weeks / 357 days, 4 phases, strict 0% zero-start, and 0 NaN.
 * 6. Extended Button E2E Audit Suite (`tests/e2e/button-audit.spec.mjs`) & Structured `docs/BUTTON_AUDIT_REPORT.md`:
 *    - Syntax-checks `button-audit.spec.mjs`, verifies v3.4.0 coverage markers, package/CI wiring,
 *      and validates `docs/BUTTON_AUDIT_REPORT.md` presence, completeness, 7-guard table, and 0 privacy leaks.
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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-v34-test-'));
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

function parseGlbJsonChunk(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.length >= 20, `GLB too short: ${filePath}`);
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  const totalLen = buf.readUInt32LE(8);
  assert.equal(magic, 0x46546c67, `${path.basename(filePath)} invalid glTF magic: 0x${magic.toString(16)}`);
  assert.equal(version, 2, `${path.basename(filePath)} expected glTF v2, got v${version}`);
  assert.equal(totalLen, buf.length, `${path.basename(filePath)} header length (${totalLen}) != file size (${buf.length})`);

  const chunk0Len = buf.readUInt32LE(12);
  const chunk0Type = buf.readUInt32LE(16);
  assert.equal(chunk0Type, 0x4e4f534a, `${path.basename(filePath)} first chunk is not JSON`);
  const jsonText = buf.subarray(20, 20 + chunk0Len).toString('utf8');
  return { byteLength: buf.length, gltf: JSON.parse(jsonText) };
}

// ===========================================================================
// Test 1: 3 New Blender Bio 3D `.glb` Specimens (<= 250 KB, magic, named meshes)
// ===========================================================================
await runTest(
  '1. Blender Bio 3D Models (ribosome_80s, gpcr_complex, nucleosome): <= 250 KB, glTF v2 magic & named sub-meshes',
  () => {
    const maxBytes = 250 * 1024;
    const specs = [
      {
        file: 'public/assets/3d/ribosome_80s.glb',
        distFile: 'dist-web/assets/3d/ribosome_80s.glb',
        requiredNames: [
          'Subunit_60S',
          'Subunit_40S',
          'mRNA_Strand',
          'Site_A_tRNA',
          'Site_P_tRNA',
          'Site_E_tRNA',
          'Nascent_Peptide',
        ],
      },
      {
        file: 'public/assets/3d/gpcr_complex.glb',
        distFile: 'dist-web/assets/3d/gpcr_complex.glb',
        requiredNames: [
          'Lipid_Bilayer',
          'TM_Helices_7',
          'Ligand_Pocket',
          'G_Alpha_Subunit',
          'G_BetaGamma_Dimer',
        ],
      },
      {
        file: 'public/assets/3d/nucleosome.glb',
        distFile: 'dist-web/assets/3d/nucleosome.glb',
        requiredNames: [
          'Histone_Octamer_Core',
          'DNA_Wrap_165',
          'Linker_Histone_H1',
          'Epigenetic_Tails',
        ],
      },
    ];

    const distWebExists = fs.existsSync(path.join(projectRoot, 'dist-web/assets/3d'));

    for (const spec of specs) {
      const fullPath = path.join(projectRoot, spec.file);
      assert.ok(fs.existsSync(fullPath), `Missing v3.4.0 GLB: ${spec.file}`);
      const { byteLength, gltf } = parseGlbJsonChunk(fullPath);
      assert.ok(byteLength > 10 * 1024, `${spec.file} unexpectedly small (${byteLength} B)`);
      assert.ok(
        byteLength <= maxBytes,
        `${spec.file} exceeds 250 KB budget (${(byteLength / 1024).toFixed(1)} KB > 250 KB)`
      );

      const allNodeNames = [
        ...(gltf.nodes || []).map((n) => n.name || ''),
        ...(gltf.meshes || []).map((m) => m.name || ''),
      ].join(' ');

      for (const reqName of spec.requiredNames) {
        assert.ok(
          allNodeNames.includes(reqName),
          `${spec.file} missing expected named sub-mesh/node "${reqName}"`
        );
      }

      if (distWebExists) {
        const distPath = path.join(projectRoot, spec.distFile);
        assert.ok(fs.existsSync(distPath), `Built dist-web missing ${spec.distFile}`);
        assert.equal(fs.statSync(distPath).size, byteLength, `Size mismatch for ${spec.distFile}`);
      }
    }

    const lab3dSrc = readText('src/data/lab3dData.ts');
    const bioLabSrc = readText('src/components/lab3d/Bio3dAnatomyLab.tsx');
    for (const id of ['ribosome_80s', 'gpcr_complex', 'nucleosome']) {
      assert.ok(lab3dSrc.includes(`'${id}'`), `lab3dData.ts missing specimen id ${id}`);
      assert.ok(bioLabSrc.includes(`'${id}'`), `Bio3dAnatomyLab.tsx missing procedural fallback for ${id}`);
    }
    assert.ok(bioLabSrc.includes('flex-wrap'), 'Bio3dAnatomyLab.tsx must use flex-wrap responsive specimen bar');
  }
);

// ===========================================================================
// Test 2: calcDrillEngine Exports + Live Deterministic Grading & Math3dLab Scenes 4-5
// ===========================================================================
await runTest(
  '2. calcDrillEngine Exports & Math3dLab Scenes 4-5: deterministic seeding, exact rational grading & 0 NaN',
  async () => {
    const calcModalSrc = readText('src/components/exam/CalcSpeedDrillModal.tsx');
    const examCenterSrc = readText('src/components/exam/ExamCenterView.tsx');
    assert.ok(
      /max-h-\[9[02]vh\]/.test(calcModalSrc) && /overflow-y-auto/.test(calcModalSrc),
      'CalcSpeedDrillModal.tsx must enforce short-screen max-h-[90/92vh] + overflow-y-auto'
    );
    assert.ok(examCenterSrc.includes('CalcSpeedDrillModal'), 'ExamCenterView.tsx must mount CalcSpeedDrillModal');

    const { mod: calcMod, cleanup: cleanupCalc } = await bundleTsModule('src/services/calcDrillEngine.ts');
    try {
      for (const expName of [
        'CALC_DRILL_CATEGORIES',
        'CALC_DRILL_CATEGORY_BY_ID',
        'mulberry32',
        'getDailyCalcSeed',
        'makeRational',
        'rationalToCanonical',
        'rationalToLatex',
        'generateCalcDrillQuestion',
        'generateCalcDrillBatch',
        'parseCalcAnswer',
        'gradeCalcAnswer',
      ]) {
        assert.ok(expName in calcMod, `calcDrillEngine.ts missing export "${expName}"`);
      }

      assert.equal(calcMod.CALC_DRILL_CATEGORIES.length, 6, 'Expected 6 Math II calc drill categories');

      // Deterministic generation across all 6 categories + exact grading checks
      for (let i = 0; i < calcMod.CALC_DRILL_CATEGORIES.length; i += 1) {
        const cat = calcMod.CALC_DRILL_CATEGORIES[i].id;
        const q1 = calcMod.generateCalcDrillQuestion(20261227 + i, cat);
        const q2 = calcMod.generateCalcDrillQuestion(20261227 + i, cat);
        assert.equal(q1.promptLatex, q2.promptLatex, `Non-deterministic prompt for category ${cat}`);
        assert.equal(q1.answerCanonical, q2.answerCanonical, `Non-deterministic answer for category ${cat}`);
        assert.ok(!q1.promptLatex.includes('**'), `Raw ** found in calcDrill prompt (${cat})`);
        assert.ok(
          Array.isArray(q1.explanationSteps) && q1.explanationSteps.length >= 2,
          `Missing explanationSteps for category ${cat}`
        );
        for (const step of q1.explanationSteps) {
          assert.ok(!step.includes('**'), `Raw ** found in calcDrill step (${cat})`);
        }

        const okGrade = calcMod.gradeCalcAnswer(q1.answerCanonical, q1);
        assert.equal(okGrade.parseValid, true);
        assert.equal(okGrade.isCorrect, true, `Canonical answer rejected for ${cat}: ${q1.answerCanonical}`);

        const badFormat = calcMod.gradeCalcAnswer('abc??', q1);
        assert.equal(badFormat.parseValid, false, 'Malformed input must return parseValid=false');
      }

      // Equivalent fraction / decimal check
      const r34 = calcMod.parseCalcAnswer('6/8');
      assert.equal(r34.ok, true);
      assert.equal(calcMod.rationalToCanonical(r34.rational), '3/4');
      const rDec = calcMod.parseCalcAnswer('-0.75');
      assert.equal(rDec.ok, true);
      assert.equal(calcMod.rationalToCanonical(rDec.rational), '-3/4');
    } finally {
      cleanupCalc();
    }

    // Verify Math3dLab Scenes 4 & 5 analytical engine
    const { mod: math3dMod, cleanup: cleanupMath3d } = await bundleTsModule('src/data/math3dExtraData.ts');
    try {
      assert.equal(math3dMod.ALL_MATH_3D_SCENES.length, 5, 'Expected 5 Math II 3D Lab scenes');
      assert.equal(math3dMod.LINEAR_PRESETS.length, 3, 'Expected 3 Scene 4 linear presets');
      assert.equal(math3dMod.TANGENT_SURFACE_PRESETS.length, 3, 'Expected 3 Scene 5 tangent surface presets');

      const lin = math3dMod.computeLinearEigenAnalysis('rot_sym', 2.2, 1.0, 0.5, 1.0);
      assert.equal(lin.isSymmetric, true);
      assert.ok(Number.isFinite(lin.detA) && Number.isFinite(lin.testDeflectionDeg));
      assert.ok(lin.eigenAxes.every((ax) => Math.abs(ax.deflectionDeg) < 1e-6), 'Eigenvector deflection must be 0 deg');

      const tan = math3dMod.computeTangentGradAnalysis('paraboloid', 0.8, 0.6, 30);
      assert.ok(
        Number.isFinite(tan.directionalDerivative) && Number.isFinite(tan.gradNorm) && tan.gradNorm > 0,
        'Scene 5 tangent analysis produced invalid numbers'
      );
    } finally {
      cleanupMath3d();
    }
  }
);

// ===========================================================================
// Test 3: politicsTraps150 Lazy-Loaded Isolated Chunk + 6-Pack Arsenal
// ===========================================================================
await runTest(
  '3. politicsTraps150 Lazy Chunk & 6-Pack Arsenal: 150 multi-choice traps, 5 frameworks & dist-web isolation',
  async () => {
    const arsenalIdxSrc = readText('src/data/arsenal/index.ts');
    const viteCfgSrc = readText('vite.config.ts');
    const modalSrc = readText('src/components/curriculum/ArsenalManagerModal.tsx');

    assert.ok(
      viteCfgSrc.includes("'/src/data/arsenal/politicsTraps150'") &&
        viteCfgSrc.includes("'arsenal-politics-traps'"),
      'vite.config.ts must split politicsTraps150 into manualChunk "arsenal-politics-traps"'
    );
    assert.ok(
      arsenalIdxSrc.includes("import('./politicsTraps150')"),
      'src/data/arsenal/index.ts must dynamically import ./politicsTraps150'
    );
    assert.ok(
      !/^\s*import\s+(?!type\b)[^;\n]*from\s+['"]\.\/politicsTraps150['"]/m.test(arsenalIdxSrc),
      'src/data/arsenal/index.ts must NOT statically value-import ./politicsTraps150'
    );
    assert.ok(
      modalSrc.includes('politics_traps_150') && modalSrc.includes('politics-frameworks-drawer'),
      'ArsenalManagerModal.tsx must integrate politics_traps_150 and 5 frameworks drawer'
    );

    const { mod: polMod, cleanup } = await bundleTsModule('src/data/arsenal/politicsTraps150.ts');
    try {
      const traps = polMod.POLITICS_ARSENAL_TRAPS_150;
      const frameworks = polMod.POLITICS_ANALYSIS_FRAMEWORKS;
      assert.ok(Array.isArray(traps) && traps.length === 150, `Expected 150 politics traps, got ${traps?.length}`);
      assert.ok(Array.isArray(frameworks) && frameworks.length === 5, `Expected 5 frameworks, got ${frameworks?.length}`);

      const seenPrompts = new Set();
      for (const q of traps) {
        assert.equal(q.type, 'multi', `Question ${q.id} must be multi-choice`);
        assert.equal(q.courseId, 'course-politics', `Question ${q.id} wrong courseId`);
        assert.ok(Array.isArray(q.options) && q.options.length === 4, `Question ${q.id} must have 4 options`);
        assert.ok(
          Array.isArray(q.correctAnswer) && q.correctAnswer.length >= 2 && q.correctAnswer.length <= 4,
          `Question ${q.id} must have 2-4 correctAnswer items`
        );
        assert.ok(!seenPrompts.has(q.prompt), `Duplicate prompt in politicsTraps150: ${q.id}`);
        seenPrompts.add(q.prompt);
        assert.ok(
          !q.prompt.includes('**') && !(q.explanation || '').includes('**'),
          `Raw ** leaked in ${q.id}`
        );
      }

      for (const fw of frameworks) {
        assert.ok(fw.id && fw.questionNumber && fw.title, `Incomplete framework entry: ${JSON.stringify(fw)}`);
        assert.ok(
          typeof fw.copyableTemplate === 'string' && fw.copyableTemplate.length > 80,
          `Framework ${fw.id} missing substantive copyableTemplate`
        );
        assert.ok(!fw.copyableTemplate.includes('**'), `Raw ** in framework ${fw.id}`);
      }
    } finally {
      cleanup();
    }

    // Verify built dist-web chunk isolation when dist-web exists
    const distAssetsDir = path.join(projectRoot, 'dist-web/assets');
    if (fs.existsSync(distAssetsDir)) {
      const files = fs.readdirSync(distAssetsDir);
      const politicsChunk = files.find((f) => /^arsenal-politics-traps-.*\.js$/.test(f));
      assert.ok(politicsChunk, 'dist-web/assets/ missing isolated arsenal-politics-traps-*.js chunk');

      const distIndexHtml = readText('dist-web/index.html');
      assert.ok(
        !distIndexHtml.includes('arsenal-politics-traps'),
        'dist-web/index.html must NOT preload arsenal-politics-traps chunk on first paint'
      );

      const mainEntryJs = files.find((f) => /^index-.*\.js$/.test(f));
      if (mainEntryJs) {
        const entryContent = fs.readFileSync(path.join(distAssetsDir, mainEntryJs), 'utf8');
        assert.ok(
          !entryContent.includes('官方扩展包·政治150道易混多选陷阱库'),
          'Main entry JS must NOT inline politicsTraps150 payload'
        );
      }
    }
  }
);

// ===========================================================================
// Test 4: electron/geminiCliSetup.ts Augmented PATH, 3 IPCs & Smart Wizard UI
// ===========================================================================
await runTest(
  '4. Local Gemini CLI Smart Setup (geminiCliSetup.ts + 3 IPCs + AiEngineTab): augmented PATH, whitelist & sanitization',
  async () => {
    const mainElecSrc = readText('electron/main.ts');
    const preloadSrc = readText('electron/preload.ts');
    const desktopBridgeSrc = readText('src/services/desktopBridge.ts');
    const aiTabSrc = readText('src/components/settings/tabs/AiEngineTab.tsx');
    readText('src/__tests__/geminiCliSetup.test.ts');

    for (const channel of [
      'ai:inspect-gemini-cli',
      'ai:install-gemini-cli',
      'ai:launch-gemini-cli-login',
    ]) {
      assert.ok(mainElecSrc.includes(channel), `electron/main.ts missing IPC handler "${channel}"`);
      assert.ok(preloadSrc.includes(channel), `electron/preload.ts missing IPC bridge "${channel}"`);
    }
    for (const method of ['inspectGeminiCli', 'installGeminiCli', 'launchGeminiCliLogin']) {
      assert.ok(desktopBridgeSrc.includes(method), `desktopBridge.ts missing "${method}"`);
    }

    for (const uiMarker of [
      '省钱推荐',
      '极速/识图',
      'gemini-cli-wizard',
      'cli-advanced-toggle',
      'gemini-cli-hybrid-image',
      '一键自动安装 Gemini CLI',
      '一键打开终端完成 Google 登录',
    ]) {
      assert.ok(aiTabSrc.includes(uiMarker), `AiEngineTab.tsx missing CLI wizard UI marker: ${uiMarker}`);
    }

    const { mod: cliMod, cleanup } = await bundleTsModule('electron/geminiCliSetup.ts');
    try {
      assert.deepEqual(Array.from(cliMod.ALLOWED_GEMINI_CLI_INSTALL_ARGS), [
        'install',
        '-g',
        '@google/gemini-cli',
      ]);

      // macOS augmented PATH test (no live shell spawn)
      const macPath = cliMod.buildAugmentedPath(
        'darwin',
        { PATH: '/usr/bin:/bin' },
        '/Users/mockstudent',
        {
          readdirNames: (dir) =>
            dir.endsWith('/.nvm/versions/node') ? ['v18.20.0', 'v22.14.0', 'v20.11.1'] : [],
          readLoginShellPath: () => '/opt/custom/bin:/usr/bin',
        }
      );
      assert.ok(macPath.includes('/opt/homebrew/bin'), 'macOS PATH missing /opt/homebrew/bin');
      assert.ok(macPath.includes('/usr/local/bin'), 'macOS PATH missing /usr/local/bin');
      assert.ok(macPath.includes('/Users/mockstudent/.npm-global/bin'), 'macOS PATH missing ~/.npm-global/bin');
      const idx22 = macPath.indexOf('v22.14.0');
      const idx20 = macPath.indexOf('v20.11.1');
      assert.ok(idx22 !== -1 && idx20 !== -1 && idx22 < idx20, 'macOS NVM versions must be sorted newest-first');

      // Win11 augmented PATH test
      const winPath = cliMod.buildAugmentedPath(
        'win32',
        {
          PATH: 'C:\\Windows\\System32',
          USERPROFILE: 'C:\\Users\\Student',
          APPDATA: 'C:\\Users\\Student\\AppData\\Roaming',
          LOCALAPPDATA: 'C:\\Users\\Student\\AppData\\Local',
        },
        'C:\\Users\\Student',
        { readdirNames: () => ['v22.12.0'] }
      );
      assert.ok(winPath.includes('C:\\Users\\Student\\AppData\\Roaming\\npm'), 'Win11 PATH missing %APPDATA%\\npm');
      assert.ok(winPath.includes('C:\\Program Files\\nodejs'), 'Win11 PATH missing C:\\Program Files\\nodejs');
      assert.ok(winPath.includes('C:\\Users\\Student\\.volta\\bin'), 'Win11 PATH missing .volta\\bin');

      // Injection guard & secret log sanitizer
      assert.equal(cliMod.isSafeCommandOrPath('gemini', 'darwin'), true);
      assert.equal(cliMod.isSafeCommandOrPath('gemini; rm -rf /', 'darwin'), false);
      assert.equal(cliMod.isSafeCommandOrPath('$(whoami)', 'darwin'), false);

      const sanitized = cliMod.truncateAndSanitizeCliLog(
        'key=AIzaSySecretToken1234567890 Authorization: Bearer eyJhbGciOi.test.sig'
      );
      assert.ok(!sanitized.includes('AIzaSySecretToken'), 'Sanitizer leaked AIza key');
      assert.ok(!sanitized.includes('eyJhbGciOi'), 'Sanitizer leaked Bearer token');
    } finally {
      cleanup();
    }
  }
);

// ===========================================================================
// Test 5: MilestoneCalendarCard (357-Day · 51-Week Calendar) & Zero-Start 0% / 0 NaN
// ===========================================================================
await runTest(
  '5. MilestoneCalendarCard (357-Day · 51-Week Calendar): 4 phases, zero-start 0% & 0 NaN',
  async () => {
    const analyticsSrc = readText('src/components/analytics/AnalyticsView.tsx');
    const dashboardSrc = readText('src/components/dashboard/DashboardView.tsx');
    assert.ok(analyticsSrc.includes('MilestoneCalendarCard'), 'AnalyticsView.tsx must render MilestoneCalendarCard');
    assert.ok(dashboardSrc.includes('MilestoneDashboardStrip'), 'DashboardView.tsx must render MilestoneDashboardStrip');

    // Bundle MilestoneCalendarCard.tsx with lightweight virtual stubs for UI deps so we can live-test computeMilestoneCalendarSummary
    const stubPlugin = {
      name: 'stub-ui-deps',
      setup(build) {
        build.onResolve({ filter: /^(react|@phosphor-icons\/react)$/ }, (args) => ({
          path: args.path,
          namespace: 'stub-ui',
        }));
        build.onResolve({ filter: /useStudyStore$/ }, (args) => ({
          path: args.path,
          namespace: 'stub-store',
        }));
        build.onLoad({ filter: /.*/, namespace: 'stub-ui' }, () => ({
          contents:
            'const noop = () => null; export default { createElement: noop }; export const useMemo = (fn) => fn(); export const useState = (v) => [typeof v === "function" ? v() : v, noop]; export const ArrowRight = noop, BookOpen = noop, CalendarBlank = noop, CheckCircle = noop, Clock = noop, Compass = noop, Flag = noop, Lightbulb = noop, Play = noop, Sparkle = noop, Target = noop, TrendUp = noop, Warning = noop;',
          loader: 'js',
        }));
        build.onLoad({ filter: /.*/, namespace: 'stub-store' }, () => ({
          contents: 'export const useStudyStore = () => ({});',
          loader: 'js',
        }));
      },
    };

    const { mod: calMod, cleanup } = await bundleTsModule(
      'src/components/analytics/MilestoneCalendarCard.tsx',
      [stubPlugin]
    );
    try {
      assert.equal(typeof calMod.computeMilestoneCalendarSummary, 'function');
      assert.equal(calMod.MILESTONE_PHASES.length, 4, 'Expected 4 preparation phases');
      const totalPhaseWeeks = calMod.MILESTONE_PHASES.reduce(
        (acc, p) => acc + (p.weekEnd - p.weekStart + 1),
        0
      );
      assert.equal(totalPhaseWeeks, 51, `Expected 4 phases summing to 51 weeks, got ${totalPhaseWeeks}`);

      // Formal zero-record state -> strict 0%, isZeroStart=true, 51 weeks, 0 NaN
      const zeroSummary = calMod.computeMilestoneCalendarSummary(
        {
          studentProfile: { examTargetDate: '2027-12-18' },
          supervision: { dailyBudgetMinutes: 240 },
          heatmapHistory: {},
          dailyStats: [],
          nodes: [
            { id: 'n1', mastery: 0 },
            { id: 'n2', mastery: 0 },
          ],
        },
        '2026-12-27'
      );
      assert.equal(zeroSummary.totalDays, 357);
      assert.equal(zeroSummary.totalWeeks, 51);
      assert.equal(zeroSummary.weeks.length, 51);
      assert.equal(zeroSummary.isZeroStart, true);
      assert.equal(zeroSummary.overallProgressPct, 0);
      assert.ok(!JSON.stringify(zeroSummary).includes('NaN'), 'Zero-start calendar summary leaked NaN');

      // Active study state -> real non-zero progress & valid pace counts
      const activeSummary = calMod.computeMilestoneCalendarSummary(
        {
          studentProfile: { examTargetDate: '2027-12-18' },
          supervision: { dailyBudgetMinutes: 240 },
          heatmapHistory: {
            '2026-12-27': { focusMinutes: 300, tasksDone: 3, quizzesDone: 1 },
          },
          dailyStats: [{ date: '2026-12-27', focusMinutes: 300, tasksCompleted: 3 }],
          nodes: [
            { id: 'n1', mastery: 85 },
            { id: 'n2', mastery: 80 },
            { id: 'n3', mastery: 40 },
          ],
        },
        '2026-12-27'
      );
      assert.equal(activeSummary.isZeroStart, false);
      assert.ok(activeSummary.overallProgressPct > 0 && activeSummary.overallProgressPct <= 100);
      assert.ok(!JSON.stringify(activeSummary).includes('NaN'), 'Active calendar summary leaked NaN');
    } finally {
      cleanup();
    }
  }
);

// ===========================================================================
// Test 6: Extended Button E2E Spec, CI Wiring & docs/BUTTON_AUDIT_REPORT.md
// ===========================================================================
await runTest(
  '6. Extended Button E2E Spec (v3.4.0), CI Gate & docs/BUTTON_AUDIT_REPORT.md Completeness',
  () => {
    const e2ePath = path.join(projectRoot, 'tests/e2e/button-audit.spec.mjs');
    const e2eSrc = readText('tests/e2e/button-audit.spec.mjs');
    const reportSrc = readText('docs/BUTTON_AUDIT_REPORT.md');
    const pkg = JSON.parse(readText('package.json'));
    const ciYml = readText('.github/workflows/ci-quality.yml');

    // Valid JS syntax check
    execFileSync(process.execPath, ['--check', e2ePath], { stdio: 'pipe' });

    // Verify all v3.4.0 E2E coverage markers
    for (const marker of [
      '省钱推荐',
      '极速/识图',
      'gemini-cli-wizard',
      'cli-advanced-toggle',
      'gemini-cli-hybrid-image',
      'linear_eigen_quadric',
      'multivar_tangent_grad',
      '对齐最速上升梯度',
      '80S 核糖体',
      'GPCR',
      '核小体',
      'CalcSpeedDrillModal',
      '每日 10 分钟计算手速道场',
      'politics_traps_150',
      'politics-frameworks-drawer',
      'milestone-calendar-card',
      'milestone-week-cell-51',
      'dashboard-jump-milestone-calendar',
    ]) {
      assert.ok(e2eSrc.includes(marker), `tests/e2e/button-audit.spec.mjs missing v3.4.0 marker: ${marker}`);
    }

    // Verify docs/BUTTON_AUDIT_REPORT.md exists, is rich, covers all modules & 7 guards, and leaks 0 secrets/personal paths
    assert.ok(
      reportSrc.length >= 3000,
      `docs/BUTTON_AUDIT_REPORT.md unexpectedly brief (${reportSrc.length} chars)`
    );
    for (const requiredSection of [
      'v3.4.0',
      '1440×900',
      '1280×720',
      '390×844',
      'OnboardingWizard',
      'Dashboard',
      'Curriculum',
      'Flashcards',
      'ExamCenter',
      'Analytics',
      'Settings',
      'CalcSpeedDrillModal',
      'MilestoneCalendarCard',
      'Guard 1',
      'Guard 7',
      'test:guards',
      'test:e2e:buttons',
    ]) {
      assert.ok(
        reportSrc.includes(requiredSection),
        `docs/BUTTON_AUDIT_REPORT.md missing required section/marker: "${requiredSection}"`
      );
    }

    // Privacy check on report & test-v34
    for (const forbidden of [/\/Users\/bytedance\b/i, /byted\.org/i, /bytedance\.net/i, /chenmengliang/i]) {
      assert.ok(!forbidden.test(reportSrc), `Privacy/internal pattern ${forbidden} leaked in docs/BUTTON_AUDIT_REPORT.md`);
    }

    // Package & CI check (strict when bumped to >= 3.4.0)
    if (String(pkg.version || '').startsWith('3.4.')) {
      assert.equal(pkg.scripts['test:v34'], 'node scripts/test-v34.mjs');
      assert.ok(ciYml.includes('npm run test:v34'), '.github/workflows/ci-quality.yml missing npm run test:v34');
    }
  }
);

console.log(`\nAll ${passed} v3.4.0 automated checks PASSED!\n`);
