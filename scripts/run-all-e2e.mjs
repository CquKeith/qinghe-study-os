#!/usr/bin/env node
/**
 * QingHe StudyOS — Unified Playwright E2E Suite Runner
 *
 * Modes:
 *   - `--specialized-only`: runs all 6 specialized Playwright E2E journey specs
 *       1. first-week.spec.mjs
 *       2. daily-study.spec.mjs
 *       3. quiz-journey.spec.mjs
 *       4. exam-recovery.spec.mjs
 *       5. backup-weekly.spec.mjs
 *       6. pwa-offline.spec.mjs
 *   - default (full mode): runs all 6 specialized specs + `button-audit.spec.mjs` (7 suites total)
 *
 * Optional flags:
 *   - `--bail`: stop immediately on first failing suite
 *
 * Usage:
 *   npm run test:e2e:specialized
 *   npm run test:e2e:all
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const E2E_DIR = path.join(PROJECT_ROOT, 'tests', 'e2e');
const DIST_WEB_INDEX = path.join(PROJECT_ROOT, 'dist-web', 'index.html');

const SPECIALIZED_SUITES = [
  'first-week.spec.mjs',
  'daily-study.spec.mjs',
  'quiz-journey.spec.mjs',
  'exam-recovery.spec.mjs',
  'backup-weekly.spec.mjs',
  'pwa-offline.spec.mjs',
];

const FULL_SUITES = [...SPECIALIZED_SUITES, 'button-audit.spec.mjs'];

function parseArgs(argv) {
  let specializedOnly = false;
  let bail = false;
  for (const arg of argv) {
    if (arg === '--specialized-only') {
      specializedOnly = true;
    } else if (arg === '--bail') {
      bail = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/run-all-e2e.mjs [--specialized-only] [--bail]');
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return { specializedOnly, bail };
}

function formatDuration(ms) {
  return `${(ms / 1000).toFixed(2)}s`;
}

function runSingleSuite(specFile) {
  const fullPath = path.join(E2E_DIR, specFile);
  if (!fs.existsSync(fullPath)) {
    return Promise.resolve({
      specFile,
      ok: false,
      exitCode: 1,
      durationMs: 0,
      error: `Spec file not found: ${fullPath}`,
    });
  }

  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [fullPath], {
      cwd: PROJECT_ROOT,
      env: process.env,
      stdio: 'inherit',
    });

    child.on('error', (err) => {
      resolve({
        specFile,
        ok: false,
        exitCode: 1,
        durationMs: Date.now() - started,
        error: err.message,
      });
    });

    child.on('close', (code, signal) => {
      const durationMs = Date.now() - started;
      const ok = code === 0 && !signal;
      resolve({
        specFile,
        ok,
        exitCode: code ?? 1,
        signal: signal || null,
        durationMs,
      });
    });
  });
}

function printSummaryTable(modeLabel, results, totalDurationMs) {
  const colSuite = 30;
  const colStatus = 10;
  const colDuration = 12;
  const divider = '-'.repeat(colSuite + colStatus + colDuration + 4);
  const border = '='.repeat(colSuite + colStatus + colDuration + 4);

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;

  console.log(`\n${border}`);
  console.log(`  QingHe StudyOS E2E Summary (${modeLabel}: ${results.length} suites)`);
  console.log(border);
  console.log(
    `  ${'Suite'.padEnd(colSuite)} ${'Status'.padEnd(colStatus)} ${'Duration'.padStart(colDuration)}`
  );
  console.log(`  ${divider.slice(2)}`);

  for (const r of results) {
    const statusLabel = r.ok ? 'PASS' : `FAIL(${r.signal || r.exitCode})`;
    console.log(
      `  ${r.specFile.padEnd(colSuite)} ${statusLabel.padEnd(colStatus)} ${formatDuration(r.durationMs).padStart(colDuration)}`
    );
  }

  console.log(`  ${divider.slice(2)}`);
  const overallLabel = failed === 0 ? 'PASS' : 'FAIL';
  const totalSummary = `TOTAL (${passed}/${results.length} passed, ${failed} failed)`;
  console.log(
    `  ${totalSummary.padEnd(colSuite)} ${overallLabel.padEnd(colStatus)} ${formatDuration(totalDurationMs).padStart(colDuration)}`
  );
  console.log(`${border}\n`);
}

async function main() {
  const { specializedOnly, bail } = parseArgs(process.argv.slice(2));
  const suites = specializedOnly ? SPECIALIZED_SUITES : FULL_SUITES;
  const modeLabel = specializedOnly ? 'specialized-only' : 'all-web-e2e';

  if (!fs.existsSync(DIST_WEB_INDEX)) {
    console.error(
      `[ERROR] Missing ${DIST_WEB_INDEX}. Run "npm run build:web" before running E2E suites.`
    );
    process.exit(1);
  }

  console.log(
    `\n=== QingHe StudyOS Unified E2E Runner (${modeLabel}: ${suites.length} suites) ===`
  );

  const overallStart = Date.now();
  const results = [];

  for (let i = 0; i < suites.length; i += 1) {
    const specFile = suites[i];
    console.log(`\n--- [${i + 1}/${suites.length}] Running tests/e2e/${specFile} ---`);
    const res = await runSingleSuite(specFile);
    results.push(res);

    if (!res.ok) {
      console.error(
        `[FAIL] ${specFile} exited with ${res.signal || res.exitCode} in ${formatDuration(res.durationMs)}`
      );
      if (bail) {
        break;
      }
    } else {
      console.log(`[OK] ${specFile} passed in ${formatDuration(res.durationMs)}`);
    }
  }

  const totalDurationMs = Date.now() - overallStart;
  printSummaryTable(modeLabel, results, totalDurationMs);

  const anyFailed = results.some((r) => !r.ok);
  process.exit(anyFailed ? 1 : 0);
}

await main();
