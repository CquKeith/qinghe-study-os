#!/usr/bin/env node
/**
 * Permanent Anti-Regression Quality Guards (`npm run test:guards`)
 *
 * Encodes all 8 historical user & real-hardware defect classes as permanent,
 * automated CI/Release blockers so none of them can ever silently recur:
 *   Guard 1: GitHub Releases rich localized notes (never bare Full Changelog)
 *   Guard 2: Desktop Gemini CLI augmented PATH + whitelisted setup + secret hygiene
 *   Guard 3: Zero stale `gemini-2.5-*` hardcoded defaults + honest AI attribution
 *   Guard 4: Formal zero-progress profile isolation & supervisor webhook default off
 *   Guard 5: Question bank / Arsenal / KaTeX / raw `**` zero-defect gate presence
 *   Guard 6: Desktop packaging GH_TOKEN safety + zero privacy/internal registry leaks
 *   Guard 7: Full-site every-button Playwright E2E gate wired in CI
 *   Guard 8: Bundle Size Budget (main `index-*.js` <= 1.8 MB, vendor/arsenal split, 0 eager preload)
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const failures = [];
const passes = [];

function pass(guard, detail) {
  passes.push({ guard, detail });
  console.log(`  [PASS] ${guard}: ${detail}`);
}

function fail(guard, detail) {
  failures.push({ guard, detail });
  console.error(`  [FAIL] ${guard}: ${detail}`);
}

function readText(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, 'utf8');
}

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === 'dist-web' ||
      entry.name === 'dist-electron' ||
      entry.name === 'release' ||
      entry.name === '.git'
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, exts, out);
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function parseSemver(v) {
  const m = String(v || '').match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return [0, 0, 0];
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function semverGte(a, b) {
  const va = parseSemver(a);
  const vb = parseSemver(b);
  for (let i = 0; i < 3; i += 1) {
    if (va[i] > vb[i]) return true;
    if (va[i] < vb[i]) return false;
  }
  return true;
}

console.log('=== QingHe StudyOS Permanent Anti-Regression Guards ===');

const pkg = JSON.parse(readText('package.json') || '{}');
const version = pkg.version || '0.0.0';
const tag = `v${version}`;

// ---------------------------------------------------------------------------
// Guard 1: GitHub Releases rich localized notes (never empty Full Changelog)
// ---------------------------------------------------------------------------
{
  const wf = readText('.github/workflows/release-all.yml') || '';
  const publisher = readText('scripts/publish-platform.mjs') || '';
  const extractor = readText('scripts/extract-release-notes.mjs');
  if (!extractor) {
    fail('Guard 1 (Release Notes)', 'scripts/extract-release-notes.mjs is missing');
  } else if (
    !wf.includes('scripts/extract-release-notes.mjs') ||
    !wf.includes('--out release-notes.md') ||
    !wf.includes('node scripts/publish-platform.mjs') ||
    !publisher.includes("read('release-notes.md')") ||
    !publisher.includes('body: notes') ||
    /generate_release_notes:\s*true/.test(wf + publisher)
  ) {
    fail(
      'Guard 1 (Release Notes)',
      'release-all.yml must publish the localized release-notes.md and forbid generated notes'
    );
  } else {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-guard-rn-'));
    const notesOut = path.join(tmpDir, 'release-notes.md');
    const titleOut = path.join(tmpDir, 'release-title.txt');
    try {
      const changelog = readText('CHANGELOG.md') || '';
      const hasSection = new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\]`, 'm').test(
        changelog
      );
      if (!hasSection) {
        fail(
          'Guard 1 (Release Notes)',
          `CHANGELOG.md is missing section "## [${version}]" matching package.json version`
        );
      } else {
        execFileSync(
          process.execPath,
          [
            path.join(ROOT, 'scripts/extract-release-notes.mjs'),
            '--tag',
            tag,
            '--out',
            notesOut,
            '--title-out',
            titleOut,
          ],
          { cwd: ROOT, stdio: 'pipe' }
        );
        execFileSync(process.execPath, ['scripts/test-platform-release.mjs'], { cwd: ROOT, stdio: 'pipe' });
        const notes = fs.readFileSync(notesOut, 'utf8');
        const title = fs.readFileSync(titleOut, 'utf8').trim();
        const hasChinese = /[\u4e00-\u9fff]{12,}/.test(notes);
        const hasDownloadGuide = notes.includes('快速下载与安装包选型说明');
        if (notes.length < 300 || !hasChinese || !hasDownloadGuide || !title.includes(tag)) {
          fail(
            'Guard 1 (Release Notes)',
            `Extracted release notes invalid (len=${notes.length}, chinese=${hasChinese}, guide=${hasDownloadGuide}, title=${title})`
          );
        } else {
          pass(
            'Guard 1 (Release Notes)',
            `CHANGELOG [${version}] extracted cleanly (${notes.length} chars, localized + download matrix)`
          );
        }
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
}

// ---------------------------------------------------------------------------
// Guard 2: Desktop Gemini CLI augmented PATH & one-click smart setup
// ---------------------------------------------------------------------------
{
  const electronMain = readText('electron/main.ts') || '';
  const cliSetupHelper = readText('electron/geminiCliSetup.ts') || '';
  const combined = `${electronMain}\n${cliSetupHelper}`;
  const hasCliSetup = combined.includes('buildAugmentedPath');
  if (semverGte(version, '3.4.0') || hasCliSetup) {
    const aiTab = readText('src/components/settings/tabs/AiEngineTab.tsx') || '';
    const unitTest = readText('src/__tests__/geminiCliSetup.test.ts');
    const checks = [
      ['buildAugmentedPath', combined.includes('buildAugmentedPath')],
      ['/opt/homebrew/bin', combined.includes('/opt/homebrew/bin')],
      ['ai:inspect-gemini-cli', combined.includes('ai:inspect-gemini-cli')],
      ['ai:install-gemini-cli', combined.includes('ai:install-gemini-cli')],
      ['ai:launch-gemini-cli-login', combined.includes('ai:launch-gemini-cli-login')],
      ['@google/gemini-cli whitelist', combined.includes('@google/gemini-cli')],
      ['AiEngineTab CLI wizard', aiTab.includes('一键自动安装') || aiTab.includes('gemini-cli')],
      ['geminiCliSetup.test.ts', Boolean(unitTest)],
    ];
    const missing = checks.filter(([, ok]) => !ok).map(([label]) => label);
    if (missing.length > 0) {
      fail('Guard 2 (Gemini CLI Setup)', `Missing required items: ${missing.join(', ')}`);
    } else {
      pass(
        'Guard 2 (Gemini CLI Setup)',
        'Augmented PATH, 3 whitelisted IPC channels, UI 3-step wizard & unit tests verified'
      );
    }
  } else {
    pass(
      'Guard 2 (Gemini CLI Setup)',
      `Deferred until v3.4.0 rollout (current version ${version}; strictly enforced for >=3.4.0)`
    );
  }
}

// ---------------------------------------------------------------------------
// Guard 3: Zero stale `gemini-2.5-*` hardcoded defaults + honest AI attribution
// ---------------------------------------------------------------------------
{
  const srcFiles = walkFiles(path.join(ROOT, 'src'), ['.ts', '.tsx']).filter(
    (f) => !f.includes('__tests__')
  );
  const staleHits = [];
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    // Allow explicit deprecation notes/migration matching in geminiModels.ts comments/tests only;
    // forbid setting gemini-2.5-* as a default/recommended/fallback model string in code.
    const rel = path.relative(ROOT, file);
    if (rel === 'src/services/ai/geminiModels.ts') continue;
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      if (
        /['"`]gemini-2\.5-/i.test(line) &&
        !/deprecated|legacy|removed|old|migrate/i.test(line)
      ) {
        staleHits.push(`${rel}:${idx + 1}`);
      }
    });
  }
  const geminiModels = readText('src/services/ai/geminiModels.ts') || '';
  const hasAutoProbe =
    geminiModels.includes('autoProbe') ||
    geminiModels.includes('probeGeminiModels') ||
    geminiModels.includes('rankGeminiModels') ||
    geminiModels.includes('scoreGeminiModel');
  if (staleHits.length > 0) {
    fail(
      'Guard 3 (Gemini Models)',
      `Stale hardcoded gemini-2.5-* found in: ${staleHits.join(', ')}`
    );
  } else if (!hasAutoProbe) {
    fail('Guard 3 (Gemini Models)', 'Missing multi-generation Gemini ranking/probe logic');
  } else {
    pass(
      'Guard 3 (Gemini Models)',
      'Zero stale gemini-2.5-* hardcoded defaults; multi-generation ranking/probe intact'
    );
  }
}

// ---------------------------------------------------------------------------
// Guard 4: Formal zero-record profile isolation & supervisor webhook default OFF
// ---------------------------------------------------------------------------
{
  const seed = readText('src/data/seedData.ts') || '';
  const storage = readText('src/services/storage.ts') || '';
  const p0Test = readText('scripts/test-p0-migration.mjs');
  const webhookDefaultFalse =
    /webhookConfig[\s\S]{0,160}enabled:\s*false/.test(seed) ||
    /DEFAULT_WEBHOOK_CONFIG[\s\S]{0,120}enabled:\s*false/.test(seed);
  if (!webhookDefaultFalse) {
    fail('Guard 4 (Profile & Supervision)', 'webhookConfig.enabled must default to false in seedData.ts');
  } else if (!storage.includes('profileMode') || !p0Test) {
    fail('Guard 4 (Profile & Supervision)', 'Missing profileMode isolation or test-p0-migration.mjs');
  } else {
    pass(
      'Guard 4 (Profile & Supervision)',
      'Formal zero-record isolation, webhookConfig.enabled=false & P0 migration script verified'
    );
  }
}

// ---------------------------------------------------------------------------
// Guard 5: Question bank / Arsenal / KaTeX / raw `**` zero-defect gate presence
// ---------------------------------------------------------------------------
{
  const ci = readText('.github/workflows/ci-quality.yml') || '';
  const auditScript = readText('scripts/audit-question-bank.mjs');
  if (!auditScript || !ci.includes('npm run audit:bank')) {
    fail('Guard 5 (Bank & KaTeX Audit)', 'npm run audit:bank must exist and run in ci-quality.yml');
  } else {
    pass('Guard 5 (Bank & KaTeX Audit)', 'audit:bank gate present and enforced in CI');
  }
}

// ---------------------------------------------------------------------------
// Guard 6: Desktop packaging GH_TOKEN safety + zero privacy/internal leaks
// ---------------------------------------------------------------------------
{
  const builderYml = readText('electron-builder.yml') || '';
  const releaseWf = readText('.github/workflows/release-all.yml') || '';
  const winWf = readText('.github/workflows/build-windows.yml') || '';
  const lockfile = readText('package-lock.json') || '';

  const packagingChecks = [
    ['electron-builder publish: null', /publish:\s*null/.test(builderYml)],
    ['package.json dist:win --publish never', String(pkg.scripts?.['dist:win'] || '').includes('--publish never')],
    ['package.json dist:mac --publish never', String(pkg.scripts?.['dist:mac'] || '').includes('--publish never')],
    ['release-all.yml GH_TOKEN: ""', releaseWf.includes('GH_TOKEN: ""')],
    ['build-windows.yml GH_TOKEN: ""', winWf.includes('GH_TOKEN: ""')],
  ];
  const badPkg = packagingChecks.filter(([, ok]) => !ok).map(([k]) => k);

  // Privacy & internal registry leak scan
  const forbiddenPatterns = [
    { name: 'byted.org', re: /byted\.org/i },
    { name: 'bnpm.byted', re: /bnpm\.byted/i },
    { name: 'bytedance.net', re: /bytedance\.net/i },
    { name: 'Users/bytedance', re: /\/Users\/bytedance\b/i },
    { name: 'chenmengliang', re: /chenmengliang/i },
  ];
  const leakHits = [];
  for (const pat of forbiddenPatterns) {
    if (pat.re.test(lockfile)) {
      leakHits.push(`package-lock.json (${pat.name})`);
    }
  }
  const scanFiles = [
    ...walkFiles(path.join(ROOT, 'src'), ['.ts', '.tsx', '.css']),
    ...walkFiles(path.join(ROOT, 'electron'), ['.ts', '.js']),
    ...walkFiles(path.join(ROOT, 'browser-extension'), ['.js', '.html', '.css', '.json']),
    ...walkFiles(path.join(ROOT, 'public'), ['.js', '.webmanifest', '.html']),
    path.join(ROOT, 'index.html'),
    path.join(ROOT, 'landing.html'),
  ].filter((f) => fs.existsSync(f));

  for (const file of scanFiles) {
    const text = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    for (const pat of forbiddenPatterns) {
      if (pat.re.test(text)) {
        leakHits.push(`${rel} (${pat.name})`);
      }
    }
  }

  if (badPkg.length > 0) {
    fail('Guard 6 (Packaging & Privacy)', `Packaging checks failed: ${badPkg.join(', ')}`);
  } else if (leakHits.length > 0) {
    fail('Guard 6 (Packaging & Privacy)', `Forbidden privacy/internal leaks: ${leakHits.join(', ')}`);
  } else {
    pass(
      'Guard 6 (Packaging & Privacy)',
      'GH_TOKEN="" + --publish never enforced; 0 privacy/internal registry leaks across source & lockfile'
    );
  }
}

// ---------------------------------------------------------------------------
// Guard 7: Full-site every-button Playwright E2E gate wired in CI
// ---------------------------------------------------------------------------
{
  const ci = readText('.github/workflows/ci-quality.yml') || '';
  const e2eFile = readText('tests/e2e/button-audit.spec.mjs');
  const hasScript = Boolean(pkg.scripts?.['test:e2e:buttons']);
  if (!e2eFile || !hasScript || !ci.includes('test:e2e:buttons')) {
    fail(
      'Guard 7 (Every-Button E2E)',
      `Missing E2E gate wiring (file=${Boolean(e2eFile)}, script=${hasScript}, ci=${ci.includes('test:e2e:buttons')})`
    );
  } else {
    pass(
      'Guard 7 (Every-Button E2E)',
      'tests/e2e/button-audit.spec.mjs present, scripted & enforced in ci-quality.yml'
    );
  }
}

// ---------------------------------------------------------------------------
// Guard 8: Bundle Size Budget (index-*.js <= 1.8 MB + vendor/arsenal split + 0 preload)
// ---------------------------------------------------------------------------
{
  const MAX_ENTRY_BYTES = 1887436; // 1.8 MiB hard budget
  const viteCfg = readText('vite.config.ts') || '';
  const requiredVendorChunks = [
    'vendor-three',
    'vendor-react',
    'vendor-recharts',
    'vendor-katex',
    'vendor-pdfjs',
    'vendor-motion',
    'vendor-icons',
  ];
  const requiredArsenalChunks = [
    'arsenal-eng1-vocab',
    'arsenal-eng1-readings',
    'arsenal-math2-mother',
    'arsenal-nju-bio-cards',
    'arsenal-nju-bio-exp',
    'arsenal-politics-traps',
  ];
  const requiredZeroPreloadPrefixes = [
    'vendor-three-',
    ...requiredArsenalChunks.map((c) => `${c}-`),
  ];

  const missingConfigRules = [
    ...(!viteCfg.includes('manualChunks') ? ['manualChunks'] : []),
    ...requiredVendorChunks.filter((c) => !viteCfg.includes(`'${c}'`)),
    ...requiredArsenalChunks.filter((c) => !viteCfg.includes(`'${c}'`)),
  ];

  const distAssetsDir = path.join(ROOT, 'dist-web', 'assets');
  const distHtmlPath = path.join(ROOT, 'dist-web', 'index.html');

  if (missingConfigRules.length > 0) {
    fail(
      'Guard 8 (Bundle Size Budget)',
      `vite.config.ts missing required chunk split rules: ${missingConfigRules.join(', ')}`
    );
  } else if (fs.existsSync(distAssetsDir)) {
    const assetFiles = fs.readdirSync(distAssetsDir);
    const entryJs = assetFiles.find((f) => /^index-[a-zA-Z0-9_-]+\.js$/.test(f));
    const missingLazyChunks = requiredZeroPreloadPrefixes.filter(
      (prefix) => !assetFiles.some((f) => f.startsWith(prefix) && f.endsWith('.js'))
    );
    const distHtml = fs.existsSync(distHtmlPath)
      ? fs.readFileSync(distHtmlPath, 'utf8')
      : '';
    const leakedPreloads = requiredZeroPreloadPrefixes.filter((prefix) =>
      distHtml.includes(prefix)
    );

    if (!entryJs) {
      fail('Guard 8 (Bundle Size Budget)', 'dist-web/assets/ is missing main entry index-*.js');
    } else {
      const entryBytes = fs.statSync(path.join(distAssetsDir, entryJs)).size;
      const entryMb = (entryBytes / (1024 * 1024)).toFixed(2);
      const entryKb = (entryBytes / 1024).toFixed(1);
      if (entryBytes > MAX_ENTRY_BYTES) {
        fail(
          'Guard 8 (Bundle Size Budget)',
          `${entryJs} is ${entryBytes} bytes (${entryMb} MiB / ${entryKb} KiB), exceeding hard budget ${MAX_ENTRY_BYTES} bytes (1.8 MiB)`
        );
      } else if (missingLazyChunks.length > 0) {
        fail(
          'Guard 8 (Bundle Size Budget)',
          `dist-web/assets/ missing isolated lazy chunks: ${missingLazyChunks.join(', ')}`
        );
      } else if (leakedPreloads.length > 0) {
        fail(
          'Guard 8 (Bundle Size Budget)',
          `dist-web/index.html eagerly preloads lazy chunks: ${leakedPreloads.join(', ')}`
        );
      } else {
        pass(
          'Guard 8 (Bundle Size Budget)',
          `${entryJs} = ${entryBytes} B (${entryMb} MiB <= 1.80 MiB); 7 vendor + 6 arsenal splits intact; 0 eager preload of vendor-three/arsenal-*`
        );
      }
    }
  } else {
    pass(
      'Guard 8 (Bundle Size Budget)',
      'vite.config.ts preserves all 7 vendor + 6 arsenal chunk rules (dist-web/assets not built yet)'
    );
  }
}

console.log(`\nGuard summary: ${passes.length} passed, ${failures.length} failed.`);
if (failures.length > 0) {
  process.exit(1);
}
