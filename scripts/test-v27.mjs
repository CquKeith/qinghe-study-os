#!/usr/bin/env node
/**
 * Automated v2.7.0 Verification Suite:
 * 1. electron/monitor.ts persistent Win32 daemon script shape, JSON parser & study-title whitelist invariants
 * 2. Rolling backup filename sanitizer (path-traversal rejection) & 7-day retention logic (Electron source + Web bridge)
 * 3. aiAgent.ts streaming Feynman follow-up & evaluation fallback produce incremental `onChunk` callbacks with honest `builtin` attribution & AbortSignal support
 * 4. Default `idlePauseMinutes: 5`, `multiMonitorLockMask: true`, and `dashboardMode: 'full'` on fresh formal state + safe migration hydration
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
    clear: () => {
      map.clear();
    },
    _map: map,
  };
}

function installBrowserMocks() {
  const storage = createMockStorage();
  const listeners = new Map();
  // Prevent Node's native BroadcastChannel from ref'ing the event loop when desktopBridge initializes
  globalThis.BroadcastChannel = undefined;
  globalThis.window = {
    localStorage: storage,
    sessionStorage: createMockStorage(),
    addEventListener: (event, fn) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
    },
    removeEventListener: (event, fn) => {
      listeners.get(event)?.delete(fn);
    },
    location: { hash: '', href: 'http://localhost/' },
  };
  globalThis.document = {
    visibilityState: 'visible',
    title: '青禾学律 · QingHe StudyOS',
    addEventListener: () => {},
    removeEventListener: () => {},
    documentElement: { dataset: { theme: 'light' } },
  };
  return storage;
}

async function loadBundledModules() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-v27-test-'));
  const entryPath = path.join(tmpDir, 'entry.ts');
  const outPath = path.join(tmpDir, 'bundle.mjs');

  const monitorImport = JSON.stringify(path.join(projectRoot, 'electron/monitor.ts'));
  const bridgeImport = JSON.stringify(path.join(projectRoot, 'src/services/desktopBridge.ts'));
  const aiImport = JSON.stringify(path.join(projectRoot, 'src/services/aiAgent.ts'));
  const seedImport = JSON.stringify(path.join(projectRoot, 'src/data/seedData.ts'));
  const storageImport = JSON.stringify(path.join(projectRoot, 'src/services/storage.ts'));

  fs.writeFileSync(
    entryPath,
    [
      `export * as monitor from ${monitorImport};`,
      `export * as bridge from ${bridgeImport};`,
      `export * as ai from ${aiImport};`,
      `export * as seed from ${seedImport};`,
      `export * as storage from ${storageImport};`,
    ].join('\n') + '\n',
    'utf8'
  );

  const mockElectronPlugin = {
    name: 'mock-electron',
    setup(build) {
      build.onResolve({ filter: /^electron$/ }, () => ({
        path: 'electron',
        namespace: 'mock-electron',
      }));
      build.onLoad({ filter: /.*/, namespace: 'mock-electron' }, () => ({
        contents: `
          export const app = { getPath: () => '/tmp' };
          export const BrowserWindow = class {};
          export const Notification = class { static isSupported() { return false; } };
          export const shell = { openExternal: async () => {} };
        `,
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
      plugins: [mockElectronPlugin],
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

const mockLocalStorage = installBrowserMocks();
const loaded = await loadBundledModules();

try {
  const { monitor, bridge, ai, seed, storage } = loaded;

  // -------------------------------------------------------------------------
  // Test 1: electron/monitor.ts persistent Win32 daemon script & whitelist
  // -------------------------------------------------------------------------
  await runTest('1. electron/monitor.ts persistent Win32 daemon script shape & study-title whitelist intact', () => {
    const monitorSource = fs.readFileSync(path.join(projectRoot, 'electron/monitor.ts'), 'utf8');

    assert.equal(monitor.WIN32_DAEMON_POLL_INTERVAL_MS, 2000, 'Win32 daemon poll interval must be 2000ms');

    const ps = monitor.WIN32_PERSISTENT_MONITOR_PS;
    assert.equal(typeof ps, 'string');
    assert.ok(ps.includes('UTF8'), 'Persistent daemon script must enforce UTF-8 output encoding');
    assert.ok(ps.includes('if (-not ("QingHeWin32Daemon" -as [type]))'), 'Daemon must compile Add-Type once');
    assert.ok(ps.includes('Add-Type -TypeDefinition'), 'Daemon must embed C# Win32 P/Invoke');
    assert.ok(ps.includes('GetForegroundWindow'), 'Daemon must query GetForegroundWindow');
    assert.ok(ps.includes('GetWindowText'), 'Daemon must query GetWindowText');
    assert.ok(ps.includes('GetWindowThreadProcessId'), 'Daemon must query GetWindowThreadProcessId');
    assert.ok(ps.includes('while ($true)'), 'Daemon must run persistent loop');
    assert.ok(ps.includes('ConvertTo-Json -Compress'), 'Daemon must emit single-line JSON');
    assert.ok(ps.includes('[Console]::WriteLine($json)'), 'Daemon must write line to stdout');
    assert.ok(ps.includes('[Console]::Out.Flush()'), 'Daemon must flush stdout');
    assert.ok(ps.includes('Start-Sleep -Milliseconds 2000'), 'Daemon must sleep 2000ms between samples');

    // Verify persistent spawn flags & clean teardown in source
    assert.ok(monitorSource.includes("spawn('powershell.exe', WIN32_DAEMON_SPAWN_ARGS"), 'Must spawn long-lived powershell.exe');
    assert.ok(monitorSource.includes("'-NoProfile'") && monitorSource.includes("'-NonInteractive'"), 'Must use -NoProfile -NonInteractive');
    assert.ok(monitorSource.includes("'-WindowStyle'") && monitorSource.includes("'Hidden'"), 'Must hide PowerShell console window');
    assert.ok(monitorSource.includes("'-ExecutionPolicy'") && monitorSource.includes("'Bypass'"), 'Must pass -ExecutionPolicy Bypass');
    assert.ok(monitorSource.includes("'-EncodedCommand'") && monitorSource.includes('WIN32_PERSISTENT_MONITOR_ENCODED'), 'Must pass persistent daemon script via -EncodedCommand');
    assert.ok(monitorSource.includes('this.win32Daemon.stop()'), 'Must stop Win32 daemon cleanly on stopMonitoring()');

    // Verify JSON stream parser handles UTF-8 BOM, valid rows, and rejects garbage
    const parsedGood = monitor.parseWin32MonitorJsonLine(
      '\uFEFF{"pid":4321,"processName":"msedge","title":"武忠祥高数基础班 - 哔哩哔哩","processPath":"C:\\\\msedge.exe"}',
      1700000000000
    );
    assert.ok(parsedGood, 'Valid daemon JSON line must parse');
    assert.equal(parsedGood.pid, 4321);
    assert.equal(parsedGood.appName, 'msedge');
    assert.equal(parsedGood.windowTitle, '武忠祥高数基础班 - 哔哩哔哩');
    assert.equal(parsedGood.processPath, 'C:\\msedge.exe');
    assert.equal(monitor.parseWin32MonitorJsonLine(''), null);
    assert.equal(monitor.parseWin32MonitorJsonLine('not-json'), null);
    assert.equal(monitor.parseWin32MonitorJsonLine('{"pid":0,"processName":"","title":""}'), null);

    // Verify study-title whitelist intact
    assert.ok(Array.isArray(monitor.DEFAULT_STUDY_TITLE_WHITELIST));
    assert.ok(monitor.DEFAULT_STUDY_TITLE_WHITELIST.length >= 20, 'Default study-title whitelist must retain >=20 keywords');
    for (const kw of ['高数', '线代', '数学二', '武忠祥', '考研英语', '南京大学']) {
      assert.ok(monitor.DEFAULT_STUDY_TITLE_WHITELIST.includes(kw), `Missing whitelist keyword: ${kw}`);
    }

    const formal = seed.createFreshFormalStudyState();
    const cfg = formal.supervision;

    // Bilibili math lecture -> whitelist
    const bilibiliStudy = monitor.classifyActiveWindow(
      {
        appName: 'msedge',
        windowTitle: '2028考研数学二 武忠祥高数基础班 — 哔哩哔哩',
        url: 'https://www.bilibili.com/video/BV1test',
        timestamp: Date.now(),
      },
      cfg
    );
    assert.equal(bilibiliStudy.classification, 'whitelist', 'Bilibili study lecture must be whitelisted');
    assert.ok(bilibiliStudy.matchedStudyKeyword, 'Whitelisted study window must record matchedStudyKeyword');

    // Bilibili entertainment homepage -> blacklist
    const bilibiliFun = monitor.classifyActiveWindow(
      {
        appName: 'msedge',
        windowTitle: '哔哩哔哩 (゜-゜)つロ 干杯~-bilibili 热门游戏混剪',
        url: 'https://www.bilibili.com/',
        timestamp: Date.now(),
      },
      cfg
    );
    assert.equal(bilibiliFun.classification, 'blacklist', 'Non-study Bilibili tab must stay blacklisted');

    // Standalone game client with fake study title -> strictly blacklist
    const fakeGame = monitor.classifyActiveWindow(
      {
        appName: 'LeagueClient',
        windowTitle: '武忠祥高数考研数学二 — League of Legends',
        timestamp: Date.now(),
      },
      cfg
    );
    assert.equal(fakeGame.classification, 'blacklist', 'Standalone game client must remain strictly blacklisted regardless of window title');
  });

  // -------------------------------------------------------------------------
  // Test 2: Rolling backup filename sanitizer & 7-day retention logic
  // -------------------------------------------------------------------------
  await runTest('2. Rolling backup filename sanitizer & 7-day retention logic (Electron source + Web bridge)', async () => {
    const mainSource = fs.readFileSync(path.join(projectRoot, 'electron/main.ts'), 'utf8');

    // Verify Electron main process rolling backup contracts
    assert.ok(
      mainSource.includes('const ROLLING_BACKUP_FILENAME_RE = /^qinghe-backup-\\d{4}-\\d{2}-\\d{2}\\.json$/;'),
      'electron/main.ts must enforce strict rolling backup filename regex'
    );
    assert.ok(mainSource.includes('const MAX_ROLLING_BACKUPS = 7;'), 'electron/main.ts must cap rolling backups to 7 days');
    assert.ok(mainSource.includes('recoverFromNewestRollingBackup'), 'electron/main.ts must auto-recover corrupt primary state');
    assert.ok(
      mainSource.includes("ipcMain.handle('state:list-backups'") &&
        mainSource.includes("ipcMain.handle('state:restore-backup'"),
      'electron/main.ts must expose state:list-backups and state:restore-backup IPC handlers'
    );
    assert.ok(
      mainSource.includes('isPathInsideRoot(canonicalTarget, canonicalBackupsDir)'),
      'electron/main.ts restore handler must verify realpath containment'
    );

    // Exercise Web bridge rolling backup retention & sanitizer directly
    mockLocalStorage.clear();
    const baseState = seed.createFreshFormalStudyState();
    const seededMap = {};

    // Seed 10 historical dates (2026-12-10 .. 2026-12-19) + malicious filenames
    for (let day = 10; day <= 19; day += 1) {
      const dateKey = `2026-12-${String(day).padStart(2, '0')}`;
      const fileName = `qinghe-backup-${dateKey}.json`;
      const stateCopy = {
        ...baseState,
        studentProfile: { ...baseState.studentProfile, streakDays: day },
        lastSyncedAt: `${dateKey}T21:00:00.000Z`,
      };
      seededMap[fileName] = {
        fileName,
        dateKey,
        savedAt: `${dateKey}T21:00:00.000Z`,
        state: stateCopy,
      };
    }
    // Inject invalid / path-traversal keys that sanitizer must drop
    seededMap['../qinghe-study-state.json'] = {
      fileName: '../qinghe-study-state.json',
      dateKey: '2026-12-30',
      savedAt: '2026-12-30T00:00:00.000Z',
      state: baseState,
    };
    seededMap['qinghe-backup-2026-12-25.json.bak'] = {
      fileName: 'qinghe-backup-2026-12-25.json.bak',
      dateKey: '2026-12-25',
      savedAt: '2026-12-25T00:00:00.000Z',
      state: baseState,
    };

    mockLocalStorage.setItem('qinghe_rolling_backups_v1', JSON.stringify(seededMap));

    // Upsert current-day snapshot -> should trigger strict 7-day retention prune
    const todayState = {
      ...baseState,
      studentProfile: { ...baseState.studentProfile, streakDays: 27 },
      lastSyncedAt: new Date().toISOString(),
    };
    bridge.upsertWebRollingBackup(todayState);

    const storedAfterUpsert = JSON.parse(mockLocalStorage.getItem('qinghe_rolling_backups_v1'));
    const storedKeys = Object.keys(storedAfterUpsert);
    assert.equal(storedKeys.length, 7, `Retention must prune strictly to 7 snapshots, got ${storedKeys.length}`);
    for (const k of storedKeys) {
      assert.match(k, /^qinghe-backup-\d{4}-\d{2}-\d{2}\.json$/, `Invalid key survived pruning: ${k}`);
    }
    assert.ok(!storedKeys.includes('../qinghe-study-state.json'), 'Traversal key must be stripped');
    assert.ok(!storedKeys.includes('qinghe-backup-2026-12-10.json'), 'Oldest snapshot must be pruned');

    const listed = await bridge.desktopBridge.listStateBackups();
    assert.equal(listed.length, 7, 'listStateBackups must return at most 7 snapshots');
    // Verify descending date order
    for (let i = 1; i < listed.length; i += 1) {
      assert.ok(listed[i - 1].dateKey >= listed[i].dateKey, 'Snapshots must be ordered newest-first');
    }
    assert.ok(listed[0].sizeBytes > 0, 'Snapshot info must report positive byte size');
    assert.ok(listed[0].questionsCount >= 220, 'Snapshot info must include full question count');

    // Reject path-traversal and malformed filenames on restore
    const badNames = [
      '',
      '../qinghe-study-state.json',
      '..\\qinghe-study-state.json',
      'qinghe-backup-2026-12-19.json/../../etc/passwd',
      'qinghe-backup-26-12-19.json',
      'qinghe-backup-2026-12-19.txt',
      'evil.json',
    ];
    for (const bad of badNames) {
      const res = await bridge.desktopBridge.restoreStateBackup(bad);
      assert.equal(res.ok, false, `Expected restoreStateBackup(${JSON.stringify(bad)}) to fail`);
      assert.ok(res.error, 'Rejected restore must return an error message');
    }

    // Valid restore succeeds and recovers exact snapshot state
    const validTarget = listed.find((s) => s.fileName === 'qinghe-backup-2026-12-19.json') ?? listed[0];
    const restored = await bridge.desktopBridge.restoreStateBackup(validTarget.fileName);
    assert.equal(restored.ok, true, `Valid restore for ${validTarget.fileName} must succeed`);
    assert.ok(restored.state, 'Restored response must include state object');
    assert.equal(restored.state.studentProfile.streakDays, validTarget.streakDays);
  });

  // -------------------------------------------------------------------------
  // Test 3: aiAgent.ts streaming Feynman fallback incremental onChunk + honest builtin attribution
  // -------------------------------------------------------------------------
  await runTest('3. aiAgent.ts streaming Feynman fallback emits incremental onChunk callbacks with honest builtin attribution', async () => {
    const formal = seed.createFreshFormalStudyState();
    const mathNode = formal.nodes.find((n) => n.courseId === 'course-math2');
    assert.ok(mathNode, 'Math II node must exist in seed data');

    // 3A. Builtin offline streaming follow-up
    const builtinConfig = { ...formal.aiConfig, provider: 'builtin' };
    const deltas = [];
    let lastAccumulated = '';
    const res1 = await ai.askFeynmanFollowUpStream(
      mathNode,
      [],
      '这步为什么不能用洛必达/换个思路？',
      builtinConfig,
      {
        onChunk: (delta, accumulated) => {
          assert.ok(delta.length > 0, 'Each streamed delta must be non-empty');
          assert.ok(accumulated.length > lastAccumulated.length, 'Accumulated text must strictly grow');
          assert.ok(accumulated.endsWith(delta), 'Accumulated text must end with emitted delta');
          deltas.push(delta);
          lastAccumulated = accumulated;
        },
      }
    );

    assert.ok(deltas.length >= 3, `Expected >=3 incremental streaming chunks, got ${deltas.length}`);
    assert.equal(lastAccumulated, res1.reply, 'Final accumulated text must equal returned reply');
    assert.ok(res1.reply.length > 60, 'Streaming reply must contain substantive guidance');
    assert.equal(res1.attribution.engine, 'builtin', 'Offline stream must honestly report builtin engine');
    assert.equal(res1.attribution.isLiveExternal, false, 'Offline stream must report isLiveExternal=false');

    // 3B. External provider misconfigured / missing key -> graceful fallback with honest attribution & fallbackReason
    const badExternalConfig = {
      ...formal.aiConfig,
      provider: 'gemini',
      apiKey: '',
      model: 'gemini-flash-latest',
    };
    const fallbackDeltas = [];
    const res2 = await ai.askFeynmanFollowUpStream(
      mathNode,
      [{ id: 't1', role: 'user', content: '换个直观例子', createdAt: new Date().toISOString() }],
      '考场最容易踩什么坑？',
      badExternalConfig,
      {
        onChunk: (delta) => {
          fallbackDeltas.push(delta);
        },
      }
    );
    assert.ok(fallbackDeltas.length >= 3, 'Fallback stream must still emit incremental chunks');
    assert.equal(res2.attribution.engine, 'builtin', 'Fallback must NEVER pretend external engine succeeded');
    assert.equal(res2.attribution.isLiveExternal, false, 'Fallback must report isLiveExternal=false');
    assert.ok(
      typeof res2.attribution.fallbackReason === 'string' && res2.attribution.fallbackReason.length > 0,
      'Fallback attribution must disclose explicit fallbackReason'
    );

    // 3C. evaluateFeynmanExplanation with streaming callbacks on builtin
    const evalDeltas = [];
    const evalRes = await ai.evaluateFeynmanExplanation(
      mathNode,
      [],
      '等价无穷小只适用于乘除因子，遇到加减相消必须用泰勒展开到首个非零系数阶数。',
      builtinConfig,
      {
        onChunk: (delta) => {
          evalDeltas.push(delta);
        },
      }
    );
    assert.ok(evalDeltas.length >= 3, 'Feynman evaluation fallback must stream incremental chunks');
    assert.equal(evalRes.attribution.engine, 'builtin');
    assert.equal(evalRes.attribution.isLiveExternal, false);

    // 3D. AbortSignal cancellation
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      () =>
        ai.askFeynmanFollowUpStream(mathNode, [], '出一道同类陷阱变式', builtinConfig, {
          signal: controller.signal,
        }),
      (err) => err instanceof Error && err.name === 'AbortError',
      'Aborted AbortSignal must reject with AbortError'
    );
  });

  // -------------------------------------------------------------------------
  // Test 4: Default v2.7 fields on fresh formal state + hydration preservation
  // -------------------------------------------------------------------------
  await runTest('4. Default idlePauseMinutes: 5, multiMonitorLockMask: true, dashboardMode: full on fresh formal state & safe hydration', () => {
    const formal = seed.createFreshFormalStudyState();
    assert.equal(formal.profileMode, 'formal');
    assert.equal(formal.supervision.idlePauseMinutes, 5, 'Fresh formal supervision.idlePauseMinutes must default to 5');
    assert.equal(formal.supervision.multiMonitorLockMask, true, 'Fresh formal supervision.multiMonitorLockMask must default to true');
    assert.equal(formal.dashboardMode, 'full', 'Fresh formal dashboardMode must default to full');

    const demo = seed.createDemoStudyState();
    assert.equal(demo.supervision.idlePauseMinutes, 5);
    assert.equal(demo.supervision.multiMonitorLockMask, true);
    assert.equal(demo.dashboardMode, 'full');

    // Legacy v3 state missing v2.7 fields -> backfills defaults safely without wiping user data
    const legacy = {
      ...formal,
      version: 3,
      studentProfile: { ...formal.studentProfile, streakDays: 12 },
      supervision: { ...formal.supervision },
    };
    delete legacy.supervision.idlePauseMinutes;
    delete legacy.supervision.multiMonitorLockMask;
    delete legacy.dashboardMode;

    const hydratedLegacy = storage.migrateAndHydrateState(legacy);
    assert.equal(hydratedLegacy.studentProfile.streakDays, 12, 'User streak must survive hydration');
    assert.equal(hydratedLegacy.supervision.idlePauseMinutes, 5, 'Legacy state must backfill idlePauseMinutes=5');
    assert.equal(hydratedLegacy.supervision.multiMonitorLockMask, true, 'Legacy state must backfill multiMonitorLockMask=true');
    assert.equal(hydratedLegacy.dashboardMode, 'full', 'Legacy state must backfill dashboardMode=full');

    // User explicit preferences (including idlePauseMinutes=0 disabled & focus_first) must be preserved
    const customized = {
      ...formal,
      dashboardMode: 'focus_first',
      supervision: {
        ...formal.supervision,
        idlePauseMinutes: 0,
        multiMonitorLockMask: false,
      },
    };
    const hydratedCustom = storage.migrateAndHydrateState(customized);
    assert.equal(hydratedCustom.supervision.idlePauseMinutes, 0, 'Explicit idlePauseMinutes=0 (disabled) must be preserved');
    assert.equal(hydratedCustom.supervision.multiMonitorLockMask, false, 'Explicit multiMonitorLockMask=false must be preserved');
    assert.equal(hydratedCustom.dashboardMode, 'focus_first', 'Explicit dashboardMode=focus_first must be preserved');
  });

  console.log(`\nALL ${passed}/4 v2.7.0 AUTOMATED VERIFICATION TESTS PASSED.`);
} finally {
  loaded.cleanup();
}
