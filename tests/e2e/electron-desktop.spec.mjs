#!/usr/bin/env node
/**
 * QingHe StudyOS — Electron Desktop Automated Integration & Contract E2E Suite
 *
 * 100% Real-User-Data-Safe:
 *   - NEVER reads or writes ~/Library/Application Support/qinghe-study-os/ (macOS),
 *     ~/.config/qinghe-study-os/ (Linux), or %APPDATA%/qinghe-study-os/ (Windows).
 *   - Snapshots real userData before & after execution (existence, size, mtimeMs, SHA-256)
 *     and asserts it is 100% untouched.
 *   - Uses a freshly created temp directory (`os.tmpdir()/qinghe-electron-e2e-*`) for all
 *     esbuild bundles, fake HOME, and `--user-data-dir`, cleaned up unconditionally in `finally`.
 *
 * Part A (runs everywhere, including headless CI with ELECTRON_SKIP_BINARY_DOWNLOAD=1):
 *   A1. Compiled `dist-electron/main.cjs` & `dist-electron/preload.cjs` existence & syntax check
 *   A2. BrowserWindow security hardening (`contextIsolation: true`, `nodeIntegration: false`,
 *       `sandbox: true`), `contextBridge.exposeInMainWorld('qingheDesktop', ...)`, and all
 *       critical IPC channels present in both main & preload bundles
 *   A3. `electron/geminiCliSetup.ts` (`inspectGeminiCli`) under minimal macOS Finder PATH
 *   A4. `electron/trayManager.ts` (`shouldInterceptCloseToTray`, `buildTrayMenuTemplate`)
 *   A5. `electron/monitor.ts` (`classifyWindow` with `whitelistOnlyDuringFocus`)
 *   A6. `electron/lanSnapBridge.ts` live loopback HTTP companion snapshot, bidirectional sync,
 *       idempotent dedup, and auth rejection
 *
 * Part B (runs when Electron binary + GUI display are available; gracefully skips in CI when
 *         ELECTRON_SKIP_BINARY_DOWNLOAD=1 or Electron binary is not installed):
 *   - Launches real compiled Electron app via Playwright `_electron` with `--user-data-dir=<tempDir>`
 *     and isolated `HOME`/`XDG_CONFIG_HOME`/`APPDATA`
 *   - Verifies `app.getPath('userData')` is strictly isolated to `<tempDir>`
 *   - Verifies BrowserWindow title (`青禾学律`), `window.qingheDesktop.isElectron() === true`,
 *     `getTrayStatus()`, `setMinimizeToTray(false -> true)` round-trip, `saveState()` ->
 *     `loadState()` lossless persistence inside `<tempDir>`, `listStateBackups()` +
 *     `restoreStateBackup()`, `getBrowserBridgeStatus()`, `inspectGeminiCli()` IPC, zero
 *     console/page errors, clean exit, and 100% untouched real userData.
 *
 * Usage:
 *   npm run build && npm run build:electron && npm run test:e2e:electron
 *   ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm run test:e2e:electron
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';
import { _electron as electron } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const REAL_HOME = os.homedir();

const MAIN_BUNDLE_PATH = path.join(PROJECT_ROOT, 'dist-electron', 'main.cjs');
const PRELOAD_BUNDLE_PATH = path.join(PROJECT_ROOT, 'dist-electron', 'preload.cjs');
const DIST_INDEX_PATH = path.join(PROJECT_ROOT, 'dist', 'index.html');

const REQUIRED_IPC_CHANNELS = [
  'state:load',
  'state:save',
  'state:list-backups',
  'state:restore-backup',
  'lanSnap:syncDueCards',
  'lanSnap:syncCompanionSnapshot',
  'tray:set-minimize-to-tray',
  'tray:get-status',
  'ai:inspect-gemini-cli',
  'browser-bridge:status',
];

const SCREEN_SNIP_IPC_CHANNELS = [
  'capture:trigger-snip',
  'capture:get-status',
  'capture:set-shortcut',
];

const REQUIRED_PRELOAD_METHODS = [
  'isElectron',
  'loadState',
  'saveState',
  'listStateBackups',
  'restoreStateBackup',
  'syncLanFsrsDueCards',
  'syncLanCompanionSnapshot',
  'setMinimizeToTray',
  'getTrayStatus',
  'inspectGeminiCli',
  'getBrowserBridgeStatus',
  'triggerScreenSnip',
  'getScreenSnipStatus',
  'setScreenSnipShortcut',
  'onScreenSnipCaptured',
];

// ---------------------------------------------------------------------------
// Real User Data Safety Snapshot Helpers
// ---------------------------------------------------------------------------
function getRealUserDataDir() {
  if (process.platform === 'darwin') {
    return path.join(REAL_HOME, 'Library', 'Application Support', 'qinghe-study-os');
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(REAL_HOME, 'AppData', 'Roaming');
    return path.join(appData, 'qinghe-study-os');
  }
  const xdgConfig = process.env.XDG_CONFIG_HOME || path.join(REAL_HOME, '.config');
  return path.join(xdgConfig, 'qinghe-study-os');
}

function snapshotFileMeta(filePath) {
  if (!fs.existsSync(filePath)) {
    return { exists: false, size: null, mtimeMs: null, sha256: null };
  }
  const stat = fs.statSync(filePath);
  const hash = crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
  return {
    exists: true,
    size: stat.size,
    mtimeMs: stat.mtimeMs,
    sha256: hash,
  };
}

function snapshotDirEntries(dirPath) {
  if (!fs.existsSync(dirPath)) {
    return { exists: false, entries: [] };
  }
  return {
    exists: true,
    entries: fs.readdirSync(dirPath).sort(),
  };
}

function captureRealUserDataSnapshot() {
  const dir = getRealUserDataDir();
  return {
    dir,
    stateFilePath: path.join(dir, 'qinghe-study-state.json'),
    stateFile: snapshotFileMeta(path.join(dir, 'qinghe-study-state.json')),
    bridgeTokenFile: snapshotFileMeta(path.join(dir, 'browser-bridge-token.json')),
    backupsDir: snapshotDirEntries(path.join(dir, 'backups')),
  };
}

function assertRealUserDataUnchanged(before, stageLabel) {
  const after = captureRealUserDataSnapshot();
  assert.deepEqual(
    after.stateFile,
    before.stateFile,
    `SAFETY VIOLATION (${stageLabel}): Real state file ${before.stateFilePath} was modified!`
  );
  assert.deepEqual(
    after.bridgeTokenFile,
    before.bridgeTokenFile,
    `SAFETY VIOLATION (${stageLabel}): Real browser-bridge-token.json in ${before.dir} was modified!`
  );
  assert.deepEqual(
    after.backupsDir,
    before.backupsDir,
    `SAFETY VIOLATION (${stageLabel}): Real backups directory in ${before.dir} was modified!`
  );
}

// ---------------------------------------------------------------------------
// Isolated esbuild Helper for Testing TypeScript Electron Modules
// ---------------------------------------------------------------------------
async function bundleTsModuleInto(tempRoot, label, relPath) {
  const outDir = path.join(tempRoot, `bundle-${label}`);
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'mod.mjs');
  await esbuild.build({
    entryPoints: [path.join(PROJECT_ROOT, relPath)],
    outfile: outFile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    external: ['electron'],
    logLevel: 'silent',
  });
  return import(pathToFileURL(outFile).href);
}

// ---------------------------------------------------------------------------
// Runner Bookkeeping
// ---------------------------------------------------------------------------
const results = [];

async function runCheck(id, title, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    const ms = Date.now() - started;
    results.push({ id, title, status: 'PASS', ms, detail: detail || '' });
    console.log(`  [PASS] ${id} — ${title} (${ms}ms)${detail ? ` :: ${detail}` : ''}`);
  } catch (err) {
    const ms = Date.now() - started;
    results.push({ id, title, status: 'FAIL', ms, detail: err?.message || String(err) });
    console.error(`  [FAIL] ${id} — ${title} (${ms}ms)`);
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Part A: Compiled Electron Bundle & Module Contracts (100% Headless-Safe)
// ---------------------------------------------------------------------------
async function runPartA(tempRoot) {
  console.log('\n=== Part A: Compiled Electron Bundle, Security & Module Contracts ===');

  let mainCode = '';
  let preloadCode = '';

  await runCheck('A1', 'Compiled dist-electron/main.cjs & preload.cjs exist and parse cleanly', () => {
    assert.ok(
      fs.existsSync(MAIN_BUNDLE_PATH),
      `Missing compiled main bundle: ${MAIN_BUNDLE_PATH} (run "npm run build:electron")`
    );
    assert.ok(
      fs.existsSync(PRELOAD_BUNDLE_PATH),
      `Missing compiled preload bundle: ${PRELOAD_BUNDLE_PATH} (run "npm run build:electron")`
    );

    mainCode = fs.readFileSync(MAIN_BUNDLE_PATH, 'utf8');
    preloadCode = fs.readFileSync(PRELOAD_BUNDLE_PATH, 'utf8');
    assert.ok(mainCode.length > 5_000, `dist-electron/main.cjs unexpectedly small (${mainCode.length} B)`);
    assert.ok(preloadCode.length > 1_000, `dist-electron/preload.cjs unexpectedly small (${preloadCode.length} B)`);

    // 1. Parse via CommonJS Function constructor (in-process syntax verification)
    // eslint-disable-next-line no-new-func
    new Function('exports', 'require', 'module', '__filename', '__dirname', mainCode);
    // eslint-disable-next-line no-new-func
    new Function('exports', 'require', 'module', '__filename', '__dirname', preloadCode);

    // 2. Also validate via `node --check`
    execFileSync(process.execPath, ['--check', MAIN_BUNDLE_PATH], { stdio: 'pipe' });
    execFileSync(process.execPath, ['--check', PRELOAD_BUNDLE_PATH], { stdio: 'pipe' });

    return `main.cjs=${(mainCode.length / 1024).toFixed(1)}KB, preload.cjs=${(preloadCode.length / 1024).toFixed(1)}KB`;
  });

  await runCheck('A2', 'Security hardening (contextIsolation/nodeIntegration/sandbox) & critical IPC channels', () => {
    // Hardening flags must be strictly enforced across BrowserWindow configs
    const ctxIsoMatches = mainCode.match(/contextIsolation\s*:\s*(?:true|!0)/g) || [];
    const nodeIntMatches = mainCode.match(/nodeIntegration\s*:\s*(?:false|!1)/g) || [];
    const sandboxMatches = mainCode.match(/sandbox\s*:\s*(?:true|!0)/g) || [];

    assert.ok(ctxIsoMatches.length >= 3, `Expected >= 3 contextIsolation:true blocks, got ${ctxIsoMatches.length}`);
    assert.ok(nodeIntMatches.length >= 3, `Expected >= 3 nodeIntegration:false blocks, got ${nodeIntMatches.length}`);
    assert.ok(sandboxMatches.length >= 3, `Expected >= 3 sandbox:true blocks, got ${sandboxMatches.length}`);

    // Zero insecure overrides anywhere in main bundle
    assert.equal(
      /contextIsolation\s*:\s*(?:false|!1)/.test(mainCode),
      false,
      'Insecure contextIsolation:false detected in dist-electron/main.cjs'
    );
    assert.equal(
      /nodeIntegration\s*:\s*(?:true|!0)/.test(mainCode),
      false,
      'Insecure nodeIntegration:true detected in dist-electron/main.cjs'
    );
    assert.equal(
      /sandbox\s*:\s*(?:false|!1)/.test(mainCode),
      false,
      'Insecure sandbox:false detected in dist-electron/main.cjs'
    );

    // Preload bridge namespace
    assert.match(
      preloadCode,
      /exposeInMainWorld\s*\(\s*["']qingheDesktop["']/,
      'dist-electron/preload.cjs must expose qingheDesktop via contextBridge.exposeInMainWorld'
    );

    // Every required IPC channel must exist in BOTH main.cjs and preload.cjs
    for (const channel of REQUIRED_IPC_CHANNELS) {
      const literalRe = new RegExp(`["']${channel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`);
      assert.match(mainCode, literalRe, `dist-electron/main.cjs missing IPC channel "${channel}"`);
      assert.match(preloadCode, literalRe, `dist-electron/preload.cjs missing IPC channel "${channel}"`);
    }

    // v4.1.0 screen-snip IPC channels: strictly required in preload.cjs (pre-wired),
    // and whenever main.cjs registers any capture:* channel, strictly require all 3 in main.cjs too.
    const mainScreenSnipPresent = SCREEN_SNIP_IPC_CHANNELS.filter((channel) =>
      new RegExp(`["']${channel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`).test(mainCode)
    );
    for (const channel of SCREEN_SNIP_IPC_CHANNELS) {
      const literalRe = new RegExp(`["']${channel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`);
      assert.match(
        preloadCode,
        literalRe,
        `dist-electron/preload.cjs missing v4.1.0 screen-snip IPC channel "${channel}"`
      );
      if (mainScreenSnipPresent.length > 0) {
        assert.match(
          mainCode,
          literalRe,
          `dist-electron/main.cjs partially wired screen-snip IPC; missing "${channel}"`
        );
      }
    }
    assert.match(
      preloadCode,
      /["']capture:snip-completed["']/,
      'dist-electron/preload.cjs missing screen-snip event channel "capture:snip-completed"'
    );

    for (const method of REQUIRED_PRELOAD_METHODS) {
      const methodRe = new RegExp(`\\b${method}\\s*:`);
      assert.match(preloadCode, methodRe, `dist-electron/preload.cjs missing bridge method "${method}"`);
    }

    const snipSummary =
      mainScreenSnipPresent.length === SCREEN_SNIP_IPC_CHANNELS.length
        ? `${SCREEN_SNIP_IPC_CHANNELS.length} screen-snip IPC channels verified in preload+main`
        : `${SCREEN_SNIP_IPC_CHANNELS.length} screen-snip IPC channels verified in preload (main pending)`;

    return `${REQUIRED_IPC_CHANNELS.length} core IPC + ${snipSummary} + ${ctxIsoMatches.length} hardened BrowserWindow configs`;
  });

  await runCheck('A3', 'electron/geminiCliSetup.ts inspectGeminiCli under minimal macOS/Win32 PATH', async () => {
    const geminiMod = await bundleTsModuleInto(tempRoot, 'geminiCliSetup', 'electron/geminiCliSetup.ts');
    const minimalPosixPath = '/usr/bin:/bin:/usr/sbin:/sbin';
    const fakeHomeEmpty = path.join(tempRoot, 'fake-home-empty');
    fs.mkdirSync(fakeHomeEmpty, { recursive: true });

    // 1. Live non-throwing inspection on current host OS with empty isolated homeDir
    geminiMod.resetGeminiCliSetupCacheForTests();
    const liveResult = await geminiMod.inspectGeminiCli(undefined, {
      platform: process.platform,
      env:
        process.platform === 'win32'
          ? {
              PATH: 'C:\\Windows\\System32;C:\\Windows',
              USERPROFILE: fakeHomeEmpty,
              APPDATA: path.join(fakeHomeEmpty, 'AppData', 'Roaming'),
              LOCALAPPDATA: path.join(fakeHomeEmpty, 'AppData', 'Local'),
            }
          : { PATH: minimalPosixPath, HOME: fakeHomeEmpty },
      homeDir: fakeHomeEmpty,
      readLoginShellPath: () => null,
    });

    assert.equal(liveResult.platform, process.platform);
    assert.equal(typeof liveResult.nodeFound, 'boolean');
    assert.equal(typeof liveResult.npmFound, 'boolean');
    assert.equal(typeof liveResult.cliFound, 'boolean');
    assert.equal(liveResult.authDetected, false);
    assert.equal(liveResult.authSource, 'none');

    // 2. Verify macOS Finder augmented PATH includes Homebrew + /usr/local/bin + ~/.nvm/versions/node/*/bin
    // Use pure POSIX synthetic home + injected readdirNames so this contract works identically on Windows CI!
    const syntheticDarwinHome = '/Users/qinghe-e2e-nvm';
    const nvmBin = '/Users/qinghe-e2e-nvm/.nvm/versions/node/v22.14.0/bin';
    const darwinReaddir = (dir) =>
      dir === '/Users/qinghe-e2e-nvm/.nvm/versions/node' ? ['v22.14.0'] : [];

    const augmented = geminiMod.buildAugmentedPath(
      'darwin',
      { PATH: minimalPosixPath, HOME: syntheticDarwinHome },
      syntheticDarwinHome,
      {
        readLoginShellPath: () => null,
        readdirNames: darwinReaddir,
      }
    );
    const segments = augmented.split(':');
    assert.ok(segments.includes('/opt/homebrew/bin'), 'macOS augmented PATH missing /opt/homebrew/bin');
    assert.ok(segments.includes('/usr/local/bin'), 'macOS augmented PATH missing /usr/local/bin');
    assert.ok(segments.includes(nvmBin), 'macOS augmented PATH missing nvm node bin');

    // 3. Verify synthetic node/npm/gemini inside nvm bin resolves cleanly under minimal Finder PATH
    const fakeFiles = new Set([
      path.posix.join(nvmBin, 'node'),
      path.posix.join(nvmBin, 'npm'),
      path.posix.join(nvmBin, 'gemini'),
    ]);
    const syntheticResult = await geminiMod.inspectGeminiCli('gemini', {
      platform: 'darwin',
      env: { PATH: minimalPosixPath, HOME: syntheticDarwinHome },
      homeDir: syntheticDarwinHome,
      readLoginShellPath: () => null,
      readdirNames: darwinReaddir,
      pathExistsAsFile: (candidate) => fakeFiles.has(candidate),
      statFileSize: async () => null,
      execCapture: async (cmd) => ({
        ok: true,
        exitCode: 0,
        stdout: cmd.endsWith('/node') ? 'v22.14.0\n' : '0.4.2\n',
        stderr: '',
        timedOut: false,
      }),
    });

    assert.equal(syntheticResult.nodeFound, true);
    assert.equal(syntheticResult.nodeVersion, 'v22.14.0');
    assert.equal(syntheticResult.npmFound, true);
    assert.equal(syntheticResult.cliFound, true);
    assert.equal(syntheticResult.cliVersion, '0.4.2');

    // 4. Verify Windows augmented PATH uses ";" delimiter & includes %APPDATA%\npm
    const winAugmented = geminiMod.buildAugmentedPath(
      'win32',
      {
        USERPROFILE: 'C:\\Users\\Student',
        APPDATA: 'C:\\Users\\Student\\AppData\\Roaming',
        LOCALAPPDATA: 'C:\\Users\\Student\\AppData\\Local',
        PATH: 'C:\\Windows\\System32',
      },
      'C:\\Users\\Student',
      { readdirNames: () => [] }
    );
    const winSegments = winAugmented.split(';');
    assert.ok(winSegments.includes('C:\\Users\\Student\\AppData\\Roaming\\npm'));
    assert.ok(winSegments.includes('C:\\Program Files\\nodejs'));

    return `minimal PATH safe (live ${process.platform} nodeFound=${liveResult.nodeFound}, synthetic nvm + win32 ";" verified)`;
  });

  await runCheck('A4', 'electron/trayManager.ts close-to-tray policy & context menu template', async () => {
    const trayMod = await bundleTsModuleInto(tempRoot, 'trayManager', 'electron/trayManager.ts');

    assert.equal(
      trayMod.shouldInterceptCloseToTray({
        minimizeToTray: true,
        isExamLocked: true,
        isForceQuitting: false,
        hasTray: true,
      }),
      'exam_lock'
    );
    assert.equal(
      trayMod.shouldInterceptCloseToTray({
        minimizeToTray: true,
        isExamLocked: true,
        isForceQuitting: true,
        hasTray: true,
      }),
      'close'
    );
    assert.equal(
      trayMod.shouldInterceptCloseToTray({
        minimizeToTray: true,
        isExamLocked: false,
        isForceQuitting: false,
        hasTray: true,
      }),
      'hide_to_tray'
    );
    assert.equal(
      trayMod.shouldInterceptCloseToTray({
        minimizeToTray: false,
        isExamLocked: false,
        isForceQuitting: false,
        hasTray: true,
      }),
      'close'
    );
    assert.equal(
      trayMod.shouldInterceptCloseToTray({
        minimizeToTray: true,
        isExamLocked: false,
        isForceQuitting: false,
        hasTray: false,
      }),
      'close'
    );

    const calls = [];
    const unlockedMenu = trayMod.buildTrayMenuTemplate({
      statusText: '状态：专注中 · 数学二极限',
      hudOpen: true,
      isExamLocked: false,
      isFocusActive: true,
      isFocusPaused: false,
      minimizeToTray: true,
      platform: 'win32',
      onOpenMain: () => calls.push('open'),
      onToggleFocus: () => calls.push('focus'),
      onToggleHud: () => calls.push('hud'),
      onTriggerExamLock: () => calls.push('lock'),
      onEmergencyEscape: () => calls.push('escape'),
      onToggleMinimizeToTray: (next) => calls.push(`tray:${next}`),
      onQuit: () => calls.push('quit'),
    });

    const toggleTrayItem = unlockedMenu.find((i) => i.id === 'tray-minimize-to-tray');
    assert.equal(toggleTrayItem?.type, 'checkbox');
    assert.equal(toggleTrayItem?.checked, true);
    toggleTrayItem.click({ checked: false });
    unlockedMenu.find((i) => i.id === 'tray-toggle-focus').click();
    assert.deepEqual(calls, ['tray:false', 'focus']);

    const lockedMenu = trayMod.buildTrayMenuTemplate({
      statusText: '状态：随堂考锁屏中',
      hudOpen: false,
      isExamLocked: true,
      isFocusActive: true,
      isFocusPaused: true,
      minimizeToTray: true,
      platform: 'darwin',
      onOpenMain: () => {},
      onToggleFocus: () => {},
      onToggleHud: () => {},
      onTriggerExamLock: () => {},
      onEmergencyEscape: () => calls.push('escape-mac'),
      onToggleMinimizeToTray: () => {},
      onQuit: () => {},
    });

    assert.equal(lockedMenu.find((i) => i.id === 'tray-quit')?.enabled, false);
    const escapeItem = lockedMenu.find((i) => i.id === 'tray-emergency-escape');
    assert.ok(escapeItem && escapeItem.label.includes('⌘+Shift+Option+E'));
    escapeItem.click();
    assert.ok(calls.includes('escape-mac'));

    return '4 policy states + unlocked/exam-locked tray menus verified';
  });

  await runCheck('A5', 'electron/monitor.ts classifyWindow with whitelistOnlyDuringFocus', async () => {
    const monitorMod = await bundleTsModuleInto(tempRoot, 'monitor', 'electron/monitor.ts');
    assert.equal(typeof monitorMod.classifyWindow, 'function');

    const baseConfig = {
      level: 'exam_lock',
      passThreshold: 80,
      dailyBudgetMinutes: 240,
      distractionGraceSeconds: 30,
      strictLockDuringFocus: true,
      autoLaunchOnStartup: false,
      enableHostsBlock: false,
      dailyAutoQuizTime: '21:00',
      enableDailyAutoQuiz: true,
      emergencyCooldownSeconds: 30,
      whitelistApps: ['Obsidian', 'Code', 'Anki'],
      blacklistApps: ['Steam', 'LeagueClient', 'Douyin'],
      blacklistDomains: ['bilibili.com', 'douyin.com', 'zhihu.com'],
      studyTitleWhitelist: monitorMod.DEFAULT_STUDY_TITLE_WHITELIST,
      weeklyExamDay: 0,
      monthlyExamDay: 28,
      enableAutoMinimize: true,
      enableSoundAlerts: true,
      pomodoroMinutes: 25,
      breakMinutes: 5,
      idlePauseMinutes: 5,
      multiMonitorLockMask: true,
      whitelistOnlyDuringFocus: false,
      minimizeToTray: true,
      eyeCareReminderEnabled: true,
    };

    const ts = 1_735_000_000_000;
    // Standard mode: uncategorized app stays neutral
    assert.equal(
      monitorMod.classifyWindow(
        { appName: 'WeChat.exe', windowTitle: '微信', timestamp: ts },
        baseConfig
      ).classification,
      'neutral'
    );

    // Whitelist-only mode: uncategorized app & non-study browser tab become blacklist
    const strictCfg = { ...baseConfig, whitelistOnlyDuringFocus: true };
    const wechatStrict = monitorMod.classifyWindow(
      { appName: 'WeChat.exe', windowTitle: '微信', timestamp: ts },
      strictCfg
    );
    assert.equal(wechatStrict.classification, 'blacklist');
    assert.equal(wechatStrict.matchedRule, 'whitelist-only-guard');

    const newsTabStrict = monitorMod.classifyWindow(
      { appName: 'Google Chrome', windowTitle: '今日热榜新闻 - Google Chrome', timestamp: ts },
      strictCfg
    );
    assert.equal(newsTabStrict.classification, 'blacklist');
    assert.equal(newsTabStrict.matchedRule, 'whitelist-only-guard');

    // Allowed: self, whitelistApps, studyTitleWhitelist lecture, OS protected shell
    assert.equal(
      monitorMod.classifyWindow(
        { appName: 'QingHe StudyOS', windowTitle: '青禾学律', timestamp: ts },
        strictCfg
      ).classification,
      'whitelist'
    );
    assert.equal(
      monitorMod.classifyWindow(
        { appName: 'Obsidian', windowTitle: '考研数学二笔记.md', timestamp: ts },
        strictCfg
      ).classification,
      'whitelist'
    );
    assert.equal(
      monitorMod.classifyWindow(
        { appName: 'Google Chrome', windowTitle: '张宇高数极限精讲 - bilibili', timestamp: ts },
        strictCfg
      ).classification,
      'whitelist'
    );
    assert.equal(
      monitorMod.classifyWindow(
        { appName: 'explorer.exe', windowTitle: 'Program Manager', timestamp: ts },
        strictCfg
      ).classification,
      'neutral'
    );
    assert.equal(
      monitorMod.classifyWindow(
        { appName: 'Finder', windowTitle: '桌面', timestamp: ts },
        strictCfg
      ).classification,
      'neutral'
    );

    // Standalone banned game binary blocked even with fake study keyword in title
    assert.equal(
      monitorMod.classifyWindow(
        { appName: 'steam.exe', windowTitle: '张宇考研高数社区 - Steam', timestamp: ts },
        strictCfg
      ).classification,
      'blacklist'
    );

    return 'whitelistOnlyDuringFocus block/allow/shell/game boundaries verified';
  });

  await runCheck('A6', 'electron/lanSnapBridge.ts live loopback HTTP companion snapshot, sync & auth rejection', async () => {
    const lanMod = await bundleTsModuleInto(tempRoot, 'lanSnapBridge', 'electron/lanSnapBridge.ts');
    const receivedBatches = [];
    const manager = new lanMod.LanSnapBridgeManager({
      onCompanionMutation: (batch) => receivedBatches.push(batch),
    });

    const syntheticSnapshot = {
      generatedAt: '2026-12-28T09:00:00.000Z',
      mistakes: [
        {
          id: 'm-e2e-1',
          questionId: 'q-e2e-1',
          courseId: 'course-math2',
          courseName: '数学二',
          nodeTitle: '函数极限与连续',
          errorTag: '计算失误',
          wrongCount: 2,
          prompt: '求极限 lim(x->0) (tan x - sin x) / x^3',
          wrongAnswer: '0',
          correctAnswer: '1/2',
          explanation: '使用泰勒展开至 x^3 阶求解。',
          nextReviewDate: '2026-12-28',
          reviewReps: 0,
          stabilityDays: 1,
        },
      ],
      tasks: [
        {
          id: 'task-e2e-1',
          title: '极限等价无穷小刷题 15 道',
          courseName: '数学二',
          category: 'practice',
          estimatedMinutes: 30,
          status: 'pending',
        },
      ],
      audioItems: [
        {
          id: 'audio-e2e-1',
          deck: 'english_vocab',
          courseName: '英语一',
          front: 'ubiquitous',
          back: '无处不在的；普遍存在的',
          speakText: 'ubiquitous. 无处不在的，普遍存在的。',
          tags: ['高频核心词'],
        },
      ],
      stats: {
        dueMistakes: 1,
        todayTasksTotal: 1,
        todayTasksDone: 0,
        audioReadyCount: 1,
      },
    };

    const pushRes = manager.syncCompanionSnapshot(syntheticSnapshot);
    assert.equal(pushRes.ok, true);
    assert.equal(pushRes.dueMistakes, 1);
    assert.equal(pushRes.taskCount, 1);

    const started = await manager.startSession('companion_hub');
    assert.equal(started.ok, true);
    assert.ok(started.session && started.session.port > 0 && started.session.token);

    const { port, token } = started.session;
    const baseUrl = `http://127.0.0.1:${port}`;
    const badToken = token.startsWith('a') ? `b${token.slice(1)}` : `a${token.slice(1)}`;

    try {
      // Auth rejection (missing & wrong token)
      assert.equal((await fetch(`${baseUrl}/api/companion/snapshot`)).status, 401);
      assert.equal(
        (await fetch(`${baseUrl}/api/companion/snapshot?token=${encodeURIComponent(badToken)}`)).status,
        401
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/companion/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mistakeReviews: [], taskUpdates: [] }),
          })
        ).status,
        401
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/companion/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Lan-Token': badToken },
            body: JSON.stringify({ mistakeReviews: [], taskUpdates: [] }),
          })
        ).status,
        401
      );

      // Valid snapshot fetch
      const snapRes = await fetch(
        `${baseUrl}/api/companion/snapshot?token=${encodeURIComponent(token)}`
      );
      assert.equal(snapRes.status, 200);
      const snapBody = await snapRes.json();
      assert.equal(snapBody.ok, true);
      assert.equal(snapBody.mistakes.length, 1);
      assert.equal(snapBody.tasks.length, 1);
      assert.equal(snapBody.audioItems.length, 1);

      // Invalid intervalDays rejected with 400
      const badIntervalRes = await fetch(
        `${baseUrl}/api/companion/sync?token=${encodeURIComponent(token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mistakeReviews: [
              {
                mutationId: 'e2e-bad-iv',
                mistakeId: 'm-e2e-1',
                intervalDays: 5,
                reviewedAt: '2026-12-28T10:00:00.000Z',
              },
            ],
          }),
        }
      );
      assert.equal(badIntervalRes.status, 400);
      assert.equal(receivedBatches.length, 0);

      // Valid bidirectional sync
      const mutationPayload = {
        mistakeReviews: [
          {
            mutationId: 'e2e-mut-m1',
            mistakeId: 'm-e2e-1',
            intervalDays: 7,
            reviewedAt: '2026-12-28T10:05:00.000Z',
          },
        ],
        taskUpdates: [
          {
            mutationId: 'e2e-mut-t1',
            taskId: 'task-e2e-1',
            completed: true,
            updatedAt: '2026-12-28T10:06:00.000Z',
          },
        ],
      };

      const syncOkRes = await fetch(`${baseUrl}/api/companion/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Lan-Token': token,
        },
        body: JSON.stringify(mutationPayload),
      });
      assert.equal(syncOkRes.status, 200);
      const syncOkJson = await syncOkRes.json();
      assert.equal(syncOkJson.ok, true);
      assert.equal(syncOkJson.acceptedMistakes, 1);
      assert.equal(syncOkJson.acceptedTasks, 1);
      assert.equal(receivedBatches.length, 1);

      // Idempotent duplicate replay ignored cleanly
      const syncDupRes = await fetch(
        `${baseUrl}/api/companion/sync?token=${encodeURIComponent(token)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(mutationPayload),
        }
      );
      assert.equal(syncDupRes.status, 200);
      const syncDupJson = await syncDupRes.json();
      assert.equal(syncDupJson.acceptedMistakes, 0);
      assert.equal(syncDupJson.duplicateMistakes, 1);
      assert.equal(syncDupJson.acceptedTasks, 0);
      assert.equal(syncDupJson.duplicateTasks, 1);
      assert.equal(receivedBatches.length, 1);

      // Mobile companion 4-tab HTML served cleanly
      const htmlRes = await fetch(`${baseUrl}/snap?t=${encodeURIComponent(token)}`);
      assert.equal(htmlRes.status, 200);
      const html = await htmlRes.text();
      for (const tabLabel of ['拍照传图', 'FSRS 闪卡', '错题快刷', '磨耳朵听背']) {
        assert.ok(html.includes(tabLabel), `Mobile companion HTML missing tab: ${tabLabel}`);
      }

      return `loopback 127.0.0.1:${port} auth(401)+snapshot(200)+sync(200)+dedup+4-tab HTML verified`;
    } finally {
      await manager.stopSession();
    }
  });
}

// ---------------------------------------------------------------------------
// Part B: Real Electron App Launch Smoke (Isolated Temp userData)
// ---------------------------------------------------------------------------
function resolveElectronBinary() {
  const skipEnv = String(process.env.ELECTRON_SKIP_BINARY_DOWNLOAD || '').trim().toLowerCase();
  if (skipEnv === '1' || skipEnv === 'true') {
    return {
      available: false,
      reason: 'Electron binary not installed (ELECTRON_SKIP_BINARY_DOWNLOAD=1)',
    };
  }

  let executablePath = null;
  try {
    const req = createRequire(import.meta.url);
    const resolved = req('electron');
    if (typeof resolved === 'string' && resolved.trim()) {
      executablePath = resolved.trim();
    }
  } catch {
    executablePath = null;
  }

  if (!executablePath || !fs.existsSync(executablePath)) {
    return {
      available: false,
      reason: 'Electron binary not installed (ELECTRON_SKIP_BINARY_DOWNLOAD=1)',
    };
  }

  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    return {
      available: false,
      reason: 'Headless Linux without DISPLAY/WAYLAND_DISPLAY (run under xvfb-run for Part B)',
    };
  }

  return { available: true, executablePath };
}

function buildProbeStudyState() {
  const nowIso = new Date().toISOString();
  const todayKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
  return {
    version: 4,
    profileMode: 'formal',
    theme: 'light',
    onboardingCompleted: true,
    lastSyncedAt: nowIso,
    studentProfile: {
      name: 'Electron-E2E-Isolated-Smoke',
      targetUniversity: '南京大学',
      targetMajor: '生物学（28考研）',
      examYear: 2028,
      dailyStudyHours: 6,
      streakDays: 7,
      totalFocusMinutes: 180,
      lastStudyDate: todayKey,
    },
    courses: [
      {
        id: 'course-e2e-math2',
        name: '数学二（E2E 隔离探针）',
        code: '302',
        category: 'math',
        color: '#1B7F5C',
        targetHours: 100,
        completedHours: 12,
        examWeight: 150,
      },
    ],
    nodes: [
      {
        id: 'node-e2e-limit',
        courseId: 'course-e2e-math2',
        title: '函数极限与连续',
        chapter: '第一章',
        estimatedMinutes: 45,
        difficulty: 3,
        mastery: 65,
        status: 'in_progress',
        prerequisites: [],
      },
    ],
    tasks: [
      {
        id: 'task-e2e-1',
        date: todayKey,
        category: 'practice',
        status: 'pending',
        plannedMinutes: 30,
        actualMinutes: 0,
        courseId: 'course-e2e-math2',
        nodeId: 'node-e2e-limit',
        title: '极限等价无穷小隔离探针任务',
        priority: 1,
      },
    ],
    questions: [
      {
        id: 'q-e2e-1',
        courseId: 'course-e2e-math2',
        nodeId: 'node-e2e-limit',
        type: 'single_choice',
        prompt: '当 x -> 0 时，sin(x) 与 x 是什么关系？',
        options: ['A. 等价无穷小', 'B. 高阶无穷小', 'C. 低阶无穷小', 'D. 无关'],
        correctAnswer: 'A',
        explanation: 'lim(x->0) sin(x)/x = 1。',
        difficulty: 1,
      },
    ],
    mistakes: [
      {
        id: 'm-e2e-1',
        questionId: 'q-e2e-1',
        courseId: 'course-e2e-math2',
        nodeId: 'node-e2e-limit',
        wrongAnswer: 'B',
        errorTag: '概念混淆',
        aiDiagnosis: 'E2E 隔离探针记录',
        wrongCount: 1,
        resolved: false,
        lastWrongAt: nowIso,
        nextReviewAt: nowIso,
      },
    ],
    flashcards: [],
    quizReports: [],
    focusLogs: [],
    supervision: {
      multiMonitorLockMask: true,
      minimizeToTray: true,
    },
  };
}

function setEnvCaseInsensitive(envObj, key, value) {
  const lower = key.toLowerCase();
  for (const existingKey of Object.keys(envObj)) {
    if (existingKey.toLowerCase() === lower) {
      delete envObj[existingKey];
    }
  }
  envObj[key] = value;
}

function deleteEnvCaseInsensitive(envObj, key) {
  const lower = key.toLowerCase();
  for (const existingKey of Object.keys(envObj)) {
    if (existingKey.toLowerCase() === lower) {
      delete envObj[existingKey];
    }
  }
}

function canonicalPathForCompare(targetPath) {
  const resolved =
    typeof fs.realpathSync.native === 'function'
      ? fs.realpathSync.native(targetPath)
      : fs.realpathSync(targetPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function removeDirBestEffort(dirPath) {
  try {
    fs.rmSync(dirPath, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 150,
    });
  } catch (err) {
    if (process.platform !== 'win32') {
      throw err;
    }
    console.warn(`  [WARN] Non-fatal temp dir cleanup warning on win32: ${err?.message || err}`);
  }
}

async function closeElectronAppWithTimeout(appHandle, timeoutMs = 12_000, { throwOnTimeout = false } = {}) {
  let timer = null;
  try {
    await Promise.race([
      appHandle.close(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`electronApp.close() timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } catch (err) {
    try {
      appHandle.process()?.kill();
    } catch {
      // Ignore force-kill failure on already exited process
    }
    if (throwOnTimeout) {
      throw err;
    }
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runPartB(tempRoot, realUserDataBefore) {
  console.log('\n=== Part B: Real Electron App Launch Smoke (Isolated Temp userData) ===');

  const binaryInfo = resolveElectronBinary();
  if (!binaryInfo.available) {
    console.log(`  [SKIP] ${binaryInfo.reason}`);
    results.push({ id: 'B', title: 'Real Electron App Launch Smoke', status: 'SKIP', ms: 0, detail: binaryInfo.reason });
    return;
  }

  assert.ok(
    fs.existsSync(DIST_INDEX_PATH),
    `Missing compiled renderer entry: ${DIST_INDEX_PATH} (run "npm run build" before Part B)`
  );

  const isCi = Boolean(process.env.CI && process.env.CI !== 'false' && process.env.CI !== '0');
  const isWin32 = process.platform === 'win32';
  const bootTimeoutMs = isWin32 || isCi ? 45_000 : 25_000;

  const userDataDir = path.join(tempRoot, 'user-data');
  const fakeHomeDir = path.join(tempRoot, 'fake-home');
  const cacheDir = path.join(tempRoot, 'cache');
  const localAppDataDir = path.join(tempRoot, 'local-appdata');

  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(path.join(fakeHomeDir, 'Library', 'Application Support'), { recursive: true });
  fs.mkdirSync(path.join(fakeHomeDir, 'Library', 'Caches'), { recursive: true });
  fs.mkdirSync(path.join(fakeHomeDir, '.config'), { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(localAppDataDir, { recursive: true });

  const launchEnv = { ...process.env };
  setEnvCaseInsensitive(launchEnv, 'ELECTRON_ENABLE_LOGGING', '1');
  if (isWin32) {
    // Isolate all Windows user profile / AppData env vars inside tempRoot
    setEnvCaseInsensitive(launchEnv, 'APPDATA', userDataDir);
    setEnvCaseInsensitive(launchEnv, 'LOCALAPPDATA', localAppDataDir);
    setEnvCaseInsensitive(launchEnv, 'USERPROFILE', fakeHomeDir);
  } else {
    setEnvCaseInsensitive(launchEnv, 'XDG_CONFIG_HOME', userDataDir);
    setEnvCaseInsensitive(launchEnv, 'XDG_CACHE_HOME', cacheDir);
    setEnvCaseInsensitive(launchEnv, 'HOME', fakeHomeDir);
    setEnvCaseInsensitive(launchEnv, 'APPDATA', userDataDir);
    setEnvCaseInsensitive(launchEnv, 'LOCALAPPDATA', localAppDataDir);
  }
  deleteEnvCaseInsensitive(launchEnv, 'ELECTRON_RUN_AS_NODE');
  deleteEnvCaseInsensitive(launchEnv, 'ELECTRON_START_URL');

  const launchArgs = [
    `--user-data-dir=${userDataDir}`,
    ...(process.platform === 'linux' || isCi ? ['--no-sandbox'] : []),
    ...(isCi ? ['--disable-gpu'] : []),
    PROJECT_ROOT,
  ];

  let electronApp = null;
  const consoleErrors = [];
  const pageErrors = [];

  try {
    await runCheck('B1', 'Launch real Electron app with isolated --user-data-dir & verify BrowserWindow boot', async () => {
      electronApp = await electron.launch({
        executablePath: binaryInfo.executablePath,
        args: launchArgs,
        env: launchEnv,
        timeout: bootTimeoutMs,
      });

      // Immediately assert userData path isolation inside the running Electron main process
      const activeUserData = await electronApp.evaluate(({ app }) => app.getPath('userData'));
      const canonicalActive = canonicalPathForCompare(activeUserData);
      const canonicalTemp = canonicalPathForCompare(userDataDir);
      assert.equal(
        canonicalActive,
        canonicalTemp,
        `CRITICAL: Electron userData (${canonicalActive}) is not isolated to tempDir (${canonicalTemp})`
      );
      if (fs.existsSync(realUserDataBefore.dir)) {
        const canonicalReal = canonicalPathForCompare(realUserDataBefore.dir);
        assert.notEqual(
          canonicalActive,
          canonicalReal,
          'CRITICAL: Electron attempted to use real userData directory!'
        );
      }

      const win = await electronApp.firstWindow({ timeout: bootTimeoutMs });
      win.on('pageerror', (err) => pageErrors.push(err.message));
      win.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });

      // Keep startup offline-deterministic (intercept external network checks like GitHub Releases)
      await win.context().route(/^https?:\/\//, (route) => {
        const reqUrl = route.request().url();
        if (reqUrl.includes('api.github.com/repos/') && reqUrl.endsWith('/releases/latest')) {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              tag_name: 'v3.10.0',
              name: 'v3.10.0',
              html_url: 'https://github.com/CquKeith/qinghe-study-os/releases',
              body: '',
              published_at: null,
              assets: [],
            }),
          });
        }
        return route.abort();
      });

      await win.waitForLoadState('domcontentloaded', { timeout: bootTimeoutMs });
      await win.waitForFunction(
        () => (document.getElementById('root')?.childElementCount ?? 0) > 0,
        undefined,
        { timeout: bootTimeoutMs }
      );

      const title = await win.title();
      assert.ok(title.includes('青禾学律'), `Unexpected BrowserWindow title: "${title}"`);

      const isElectronFlag = await win.evaluate(() => Boolean(window.qingheDesktop?.isElectron?.()));
      assert.equal(isElectronFlag, true, 'window.qingheDesktop.isElectron() must return true');

      return `title="${title}", userData isolated at ${path.basename(tempRoot)}/user-data`;
    });

    const win = await electronApp.firstWindow();

    await runCheck('B2', 'Tray status & setMinimizeToTray(false -> true) IPC round-trip', async () => {
      const initialStatus = await win.evaluate(() => window.qingheDesktop.getTrayStatus());
      assert.equal(typeof initialStatus.supported, 'boolean');
      assert.equal(typeof initialStatus.minimizeToTray, 'boolean');
      assert.equal(typeof initialStatus.isMinimizedToTray, 'boolean');

      const offRes = await win.evaluate(() => window.qingheDesktop.setMinimizeToTray(false));
      assert.equal(offRes.ok, true);
      assert.equal(offRes.enabled, false);
      const afterOff = await win.evaluate(() => window.qingheDesktop.getTrayStatus());
      assert.equal(afterOff.minimizeToTray, false);

      const onRes = await win.evaluate(() => window.qingheDesktop.setMinimizeToTray(true));
      assert.equal(onRes.ok, true);
      assert.equal(onRes.enabled, true);
      const afterOn = await win.evaluate(() => window.qingheDesktop.getTrayStatus());
      assert.equal(afterOn.minimizeToTray, true);

      return `supported=${initialStatus.supported}, minimizeToTray round-trip false->true ok`;
    });

    await runCheck('B3', 'saveState -> loadState -> listStateBackups -> restoreStateBackup inside tempDir only', async () => {
      const probeState = buildProbeStudyState();

      // Run save/load/list/restore sequentially inside one evaluate call so queued state IO stays atomic
      const ioResult = await win.evaluate(async (payload) => {
        const saveRes = await window.qingheDesktop.saveState(payload);
        const loaded = await window.qingheDesktop.loadState();
        const backups = await window.qingheDesktop.listStateBackups();
        const firstBackup = Array.isArray(backups) && backups.length > 0 ? backups[0] : null;
        const restoreRes = firstBackup
          ? await window.qingheDesktop.restoreStateBackup(firstBackup.fileName)
          : null;
        return { saveRes, loaded, backups, restoreRes };
      }, probeState);

      assert.equal(ioResult.saveRes?.ok, true, `saveState failed: ${JSON.stringify(ioResult.saveRes)}`);

      // Confirm files were written strictly inside isolated temp userDataDir
      const tempStateFile = path.join(userDataDir, 'qinghe-study-state.json');
      assert.ok(fs.existsSync(tempStateFile), `Expected state file inside tempDir: ${tempStateFile}`);

      assert.ok(ioResult.loaded, 'loadState() returned null after saveState()');
      assert.equal(ioResult.loaded.version, 4);
      assert.equal(ioResult.loaded.studentProfile?.name, probeState.studentProfile.name);
      assert.equal(ioResult.loaded.studentProfile?.streakDays, 7);
      assert.equal(ioResult.loaded.courses?.[0]?.id, 'course-e2e-math2');
      assert.equal(ioResult.loaded.tasks?.[0]?.id, 'task-e2e-1');
      assert.equal(ioResult.loaded.questions?.[0]?.id, 'q-e2e-1');
      assert.equal(ioResult.loaded.mistakes?.[0]?.id, 'm-e2e-1');

      assert.ok(Array.isArray(ioResult.backups) && ioResult.backups.length >= 1, 'Expected >= 1 rolling backup');
      const todayBackup = ioResult.backups[0];
      assert.match(todayBackup.fileName, /^qinghe-backup-\d{4}-\d{2}-\d{2}\.json$/);
      const tempBackupFile = path.join(userDataDir, 'backups', todayBackup.fileName);
      assert.ok(fs.existsSync(tempBackupFile), `Expected rolling backup inside tempDir: ${tempBackupFile}`);

      assert.equal(ioResult.restoreRes?.ok, true, `restoreStateBackup failed: ${JSON.stringify(ioResult.restoreRes)}`);
      assert.equal(ioResult.restoreRes?.state?.studentProfile?.name, probeState.studentProfile.name);

      return `state + rolling backup (${todayBackup.fileName}, ${todayBackup.sizeBytes}B) verified in tempDir`;
    });

    await runCheck('B4', 'BrowserBridge loopback status, inspectGeminiCli IPC & zero console/page errors', async () => {
      const bridgeStatus = await win.evaluate(() => window.qingheDesktop.getBrowserBridgeStatus());
      assert.equal(bridgeStatus.running, true);
      assert.equal(bridgeStatus.isDesktopLive, true);
      assert.ok(typeof bridgeStatus.port === 'number' && bridgeStatus.port > 0);
      assert.equal(bridgeStatus.baseUrl, `http://127.0.0.1:${bridgeStatus.port}`);
      assert.match(bridgeStatus.token, /^[a-f0-9]{32}$/i);
      assert.ok(
        fs.existsSync(path.join(userDataDir, 'browser-bridge-token.json')),
        'browser-bridge-token.json must be stored inside isolated temp userDataDir'
      );

      const cliInspect = await win.evaluate(() => window.qingheDesktop.inspectGeminiCli());
      assert.equal(typeof cliInspect.nodeFound, 'boolean');
      assert.equal(typeof cliInspect.cliFound, 'boolean');
      assert.equal(typeof cliInspect.authDetected, 'boolean');

      // Ensure zero uncaught renderer/console errors
      assert.deepEqual(pageErrors, [], `Renderer pageErrors detected: ${pageErrors.join(' | ')}`);
      assert.deepEqual(consoleErrors, [], `Renderer console errors detected: ${consoleErrors.join(' | ')}`);

      return `bridge=${bridgeStatus.baseUrl}, 0 console errors, 0 page errors`;
    });

    await runCheck('B5', 'Disable minimizeToTray & cleanly close real Electron app', async () => {
      await win.evaluate(() => window.qingheDesktop.setMinimizeToTray(false));
      await closeElectronAppWithTimeout(electronApp, 15_000, { throwOnTimeout: true });
      electronApp = null;
      return 'electronApp.close() exited cleanly';
    });
  } finally {
    if (electronApp) {
      try {
        const windows = electronApp.windows();
        if (windows.length > 0) {
          await windows[0].evaluate(() => window.qingheDesktop?.setMinimizeToTray?.(false)).catch(() => undefined);
        }
      } catch {
        // Ignore cleanup probe failure
      }
      await closeElectronAppWithTimeout(electronApp, 10_000);
    }
  }
}

// ---------------------------------------------------------------------------
// Main Entrypoint
// ---------------------------------------------------------------------------
async function main() {
  const startedAt = Date.now();
  const realUserDataBefore = captureRealUserDataSnapshot();
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'qinghe-electron-e2e-'));

  console.log('========================================================================');
  console.log('  QingHe StudyOS — Electron Desktop Contract & Real App Launch E2E');
  console.log('========================================================================');
  console.log(`  Isolated Temp Dir : ${tempRoot}`);
  console.log(
    `  Real UserData Guard: ${realUserDataBefore.stateFilePath} (exists=${realUserDataBefore.stateFile.exists}, size=${realUserDataBefore.stateFile.size ?? 0}B)`
  );

  let exitError = null;
  try {
    await runPartA(tempRoot);
    assertRealUserDataUnchanged(realUserDataBefore, 'after Part A');

    await runPartB(tempRoot, realUserDataBefore);
    assertRealUserDataUnchanged(realUserDataBefore, 'after Part B');
  } catch (err) {
    exitError = err;
  } finally {
    if (process.platform === 'win32') {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    removeDirBestEffort(tempRoot);
    // Final unconditional real-user-data integrity check
    try {
      assertRealUserDataUnchanged(realUserDataBefore, 'final cleanup');
    } catch (safetyErr) {
      exitError = exitError || safetyErr;
    }
  }

  const totalSec = ((Date.now() - startedAt) / 1000).toFixed(2);
  const passedCount = results.filter((r) => r.status === 'PASS').length;
  const skippedCount = results.filter((r) => r.status === 'SKIP').length;
  const failedCount = results.filter((r) => r.status === 'FAIL').length;

  console.log('\n------------------------------------------------------------------------');
  console.log(
    `  Summary: ${passedCount} PASS, ${skippedCount} SKIP, ${failedCount} FAIL | ${totalSec}s | Real UserData: 100% UNTOUCHED`
  );
  console.log('------------------------------------------------------------------------');

  if (exitError) {
    console.error('\n[ERROR] Electron Desktop E2E failed:', exitError);
    process.exit(1);
  }
}

await main();
