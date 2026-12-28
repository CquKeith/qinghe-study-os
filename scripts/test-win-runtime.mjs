#!/usr/bin/env node
/**
 * QingHe StudyOS — Cross-Platform & Real Windows 11 Runtime Verification Suite
 *
 * Self-contained verification runnable on BOTH:
 *   - `win32` (GitHub Actions `windows-latest` & local Windows 11): executes LIVE
 *     PowerShell + C# Win32 P/Invoke foreground probe, live StudyMonitorEngine daemon
 *     lifecycle with 0 zombie PowerShell process verification, real Windows augmented
 *     PATH + `where.exe` + `inspectGeminiCli()`, live Windows TCP loopback bridges,
 *     and Win32 tray policy checks.
 *   - Non-`win32` (macOS / Linux): validates all Windows runtime contracts offline
 *     plus live loopback TCP stack checks (`LanSnapBridgeManager` + `BrowserBridgeManager`).
 *
 * 100% Real-User-Data-Safe:
 *   - Bundles `electron/{monitor,geminiCliSetup,lanSnapBridge,browserBridge,trayManager}.ts`
 *     into an isolated `os.tmpdir()/qinghe-win-runtime-*` directory cleaned in `finally`.
 *   - Never reads or writes real userData or real `~/.gemini`.
 *   - Snapshots real userData before & after and asserts it is 100% untouched.
 *
 * Usage:
 *   npm run test:win-runtime
 */

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const REAL_HOME = os.homedir();
const IS_WIN32 = process.platform === 'win32';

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
// Generic Utilities
// ---------------------------------------------------------------------------
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function encodePowerShellUtf16Le(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

function execFileAsync(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      {
        timeout: options.timeoutMs ?? 20_000,
        maxBuffer: 2 * 1024 * 1024,
        windowsHide: true,
        ...(options.env ? { env: options.env } : {}),
      },
      (error, stdout, stderr) => {
        if (error) {
          error.stdout = String(stdout ?? '');
          error.stderr = String(stderr ?? '');
          reject(error);
          return;
        }
        resolve({
          stdout: String(stdout ?? ''),
          stderr: String(stderr ?? ''),
        });
      }
    );
  });
}

async function assertPortClosed(host, port) {
  await new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`Port ${host}:${port} timed out instead of rejecting connection`));
    }, 5_000);

    socket.once('connect', () => {
      clearTimeout(timer);
      socket.destroy();
      reject(new Error(`Port ${host}:${port} is still accepting connections after stop()`));
    });

    socket.once('error', (err) => {
      clearTimeout(timer);
      socket.destroy();
      resolve(err.code || 'CLOSED');
    });
  });
}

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

function removeDirBestEffort(dirPath) {
  try {
    fs.rmSync(dirPath, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 150,
    });
  } catch (err) {
    if (!IS_WIN32) {
      throw err;
    }
    console.warn(`  [WARN] Non-fatal temp dir cleanup warning on win32: ${err?.message || err}`);
  }
}

function stripBenignClixmlProgress(stderr) {
  return String(stderr ?? '')
    .replace(/^#<\s*CLIXML\r?\n?/i, '')
    .replace(/<Obj\s+S="progress"[\s\S]*?<\/Obj>/gi, '')
    .replace(/<Objs[^>]*>\s*<\/Objs>/gi, '')
    .trim();
}

async function queryChildPowerShellProcessesWin32(parentPid) {
  const psScript = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'Stop'
$procs = @(Get-CimInstance Win32_Process -Filter "ParentProcessId = ${parentPid}" | Where-Object {
  $_.ProcessId -ne $PID -and ($_.Name -ieq 'powershell.exe' -or $_.Name -ieq 'pwsh.exe')
})
$pids = @($procs | ForEach-Object { [int]$_.ProcessId })
[PSCustomObject]@{
  count = $procs.Count
  pids = $pids
} | ConvertTo-Json -Compress
`.trim();

  const { stdout, stderr } = await execFileAsync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-EncodedCommand',
      encodePowerShellUtf16Le(psScript),
    ],
    { timeoutMs: 15_000 }
  );

  assert.equal(
    stripBenignClixmlProgress(stderr),
    '',
    `Unexpected stderr while querying child PowerShell processes: ${stderr}`
  );
  const cleaned = stdout.replace(/^\uFEFF/, '').trim();
  const parsed = JSON.parse(cleaned);
  const pids = Array.isArray(parsed.pids)
    ? parsed.pids
    : typeof parsed.pids === 'number'
      ? [parsed.pids]
      : [];
  return {
    count: Number(parsed.count) || 0,
    pids,
  };
}

function buildTestSupervisionConfig(monitorMod, overrides = {}) {
  return {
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
    ...overrides,
  };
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
// Check 1 — Win32PersistentMonitorDaemon / PowerShell + C# Win32 P/Invoke
// ---------------------------------------------------------------------------
async function runCheck1Monitor(monitorMod) {
  await runCheck(
    'W1',
    IS_WIN32
      ? 'Live Win32 PowerShell C# P/Invoke probe, StudyMonitorEngine lifecycle & 0 zombie processes'
      : 'Win32 persistent daemon script markers, JSON parser edge cases & whitelistOnlyDuringFocus',
    async () => {
      // 1. Contract checks (run on ALL platforms)
      const psScript = monitorMod.WIN32_PERSISTENT_MONITOR_PS;
      assert.equal(typeof psScript, 'string', 'WIN32_PERSISTENT_MONITOR_PS must be exported');
      assert.equal(monitorMod.WIN32_DAEMON_POLL_INTERVAL_MS, 2000);

      const requiredMarkers = [
        '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
        'Add-Type',
        'QingHeWin32Daemon',
        'GetForegroundWindow',
        'GetWindowText',
        'GetWindowTextLength',
        'GetWindowThreadProcessId',
        'ConvertTo-Json -Compress',
        'Start-Sleep -Milliseconds 2000',
      ];
      for (const marker of requiredMarkers) {
        assert.ok(
          psScript.includes(marker),
          `WIN32_PERSISTENT_MONITOR_PS missing required marker: ${marker}`
        );
      }

      // parseWin32MonitorJsonLine edge cases (UTF-8 BOM, CJK titles, pid: 0, malformed lines)
      const ts = 1_760_000_000_000;
      const bomParsed = monitorMod.parseWin32MonitorJsonLine(
        '\uFEFF{"pid":4321,"processName":"Code","title":"monitor.ts - Visual Studio Code","processPath":"C:\\\\Program Files\\\\Microsoft VS Code\\\\Code.exe"}',
        ts
      );
      assert.ok(bomParsed, 'BOM-prefixed JSON line must parse cleanly');
      assert.equal(bomParsed.appName, 'Code');
      assert.equal(bomParsed.pid, 4321);
      assert.equal(bomParsed.windowTitle, 'monitor.ts - Visual Studio Code');
      assert.equal(bomParsed.processPath, 'C:\\Program Files\\Microsoft VS Code\\Code.exe');
      assert.equal(bomParsed.timestamp, ts);

      const cjkParsed = monitorMod.parseWin32MonitorJsonLine(
        '{"pid":8888,"processName":"msedge","title":"张宇高数极限精讲（28考研） - 哔哩哔哩","processPath":"C:\\\\Program Files (x86)\\\\Microsoft\\\\Edge\\\\Application\\\\msedge.exe"}',
        ts
      );
      assert.ok(cjkParsed, 'CJK JSON line must parse cleanly');
      assert.equal(cjkParsed.appName, 'msedge');
      assert.equal(cjkParsed.pid, 8888);
      assert.ok(cjkParsed.windowTitle.includes('张宇高数极限精讲（28考研）'));

      // pid: 0 with empty strings -> null cleanly
      assert.equal(
        monitorMod.parseWin32MonitorJsonLine(
          '{"pid":0,"processName":"","title":"","processPath":""}',
          ts
        ),
        null,
        'Empty pid:0 payload must return null without throwing'
      );

      // pid: 0 with non-empty title -> Unknown appName & undefined pid
      const pidZeroTitle = monitorMod.parseWin32MonitorJsonLine(
        '{"pid":0,"processName":"","title":"Desktop","processPath":""}',
        ts
      );
      assert.ok(pidZeroTitle);
      assert.equal(pidZeroTitle.appName, 'Unknown');
      assert.equal(pidZeroTitle.windowTitle, 'Desktop');
      assert.equal(pidZeroTitle.pid, undefined);

      // Noise / truncated lines
      assert.equal(monitorMod.parseWin32MonitorJsonLine('', ts), null);
      assert.equal(monitorMod.parseWin32MonitorJsonLine('   ', ts), null);
      assert.equal(monitorMod.parseWin32MonitorJsonLine('WARNING: harmless', ts), null);
      assert.equal(monitorMod.parseWin32MonitorJsonLine('{"pid":123', ts), null);

      // classifyWindow with whitelistOnlyDuringFocus
      const normalCfg = buildTestSupervisionConfig(monitorMod, { whitelistOnlyDuringFocus: false });
      const strictCfg = buildTestSupervisionConfig(monitorMod, { whitelistOnlyDuringFocus: true });

      assert.equal(
        monitorMod.classifyWindow(
          { appName: 'WeChat.exe', windowTitle: '微信', timestamp: ts },
          normalCfg
        ).classification,
        'neutral'
      );

      const wechatStrict = monitorMod.classifyWindow(
        { appName: 'WeChat.exe', windowTitle: '微信', timestamp: ts },
        strictCfg
      );
      assert.equal(wechatStrict.classification, 'blacklist');
      assert.equal(wechatStrict.matchedRule, 'whitelist-only-guard');

      const edgeNewsStrict = monitorMod.classifyWindow(
        { appName: 'msedge.exe', windowTitle: '热榜娱乐新闻 - Microsoft Edge', timestamp: ts },
        strictCfg
      );
      assert.equal(edgeNewsStrict.classification, 'blacklist');
      assert.equal(edgeNewsStrict.matchedRule, 'whitelist-only-guard');

      assert.equal(
        monitorMod.classifyWindow(
          { appName: 'msedge.exe', windowTitle: '张宇高数极限精讲 - bilibili', timestamp: ts },
          strictCfg
        ).classification,
        'whitelist'
      );
      assert.equal(
        monitorMod.classifyWindow(
          { appName: 'Obsidian.exe', windowTitle: '考研数学二笔记.md', timestamp: ts },
          strictCfg
        ).classification,
        'whitelist'
      );
      assert.equal(
        monitorMod.classifyWindow(
          { appName: 'QingHe StudyOS', windowTitle: '青禾学律', timestamp: ts },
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
          { appName: 'steam.exe', windowTitle: '张宇考研高数社区 - Steam', timestamp: ts },
          strictCfg
        ).classification,
        'blacklist'
      );

      if (!IS_WIN32) {
        return `offline Win32 contract verified (${requiredMarkers.length} PS markers, BOM/CJK/pid:0 parser, whitelistOnlyDuringFocus)`;
      }

      // 2. LIVE Windows 11 PowerShell + C# Add-Type Win32 P/Invoke single-shot probe
      // Reuse the exact production WIN32_PERSISTENT_MONITOR_PS C# type definition, failing fast if Add-Type errors
      // and exiting cleanly right after emitting the first foreground JSON record.
      const singleShotScript = `$ProgressPreference = 'SilentlyContinue'\n${psScript}`
        .replace(
          "$ErrorActionPreference = 'SilentlyContinue'",
          "$ErrorActionPreference = 'Stop'"
        )
        .replace(
          'while ($true) {',
          [
            'if (-not ("QingHeWin32Daemon" -as [type])) {',
            '  [Console]::Error.WriteLine("Add-Type failed to compile QingHeWin32Daemon")',
            '  exit 2',
            '}',
            "$ErrorActionPreference = 'SilentlyContinue'",
            'while ($true) {',
          ].join('\n')
        )
        .replace('Start-Sleep -Milliseconds 2000', 'break');

      assert.notEqual(
        singleShotScript,
        psScript,
        'Failed to derive single-shot probe from WIN32_PERSISTENT_MONITOR_PS'
      );

      const probeOut = await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-EncodedCommand',
          encodePowerShellUtf16Le(singleShotScript),
        ],
        { timeoutMs: 25_000 }
      );

      // PowerShell 5.1 on fresh Windows runners may emit benign CLIXML progress records
      // ("Preparing modules for first use") on stderr; strip progress-only CLIXML while
      // still failing loudly on any real C# Add-Type or runtime error stream output.
      assert.equal(
        stripBenignClixmlProgress(probeOut.stderr),
        '',
        `C# Add-Type Win32 probe produced non-empty stderr: ${probeOut.stderr}`
      );

      const jsonLine = probeOut.stdout
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line.startsWith('{'));
      assert.ok(
        jsonLine,
        `C# Add-Type Win32 probe did not emit valid JSON line (stdout=${JSON.stringify(probeOut.stdout)})`
      );

      const parsedProbe = JSON.parse(jsonLine);
      assert.equal(typeof parsedProbe.pid, 'number', 'Probe JSON missing numeric pid');
      assert.ok(
        Number.isFinite(parsedProbe.pid) && parsedProbe.pid >= 0,
        `Invalid probe pid: ${parsedProbe.pid}`
      );
      assert.equal(typeof parsedProbe.processName, 'string', 'Probe JSON missing string processName');
      assert.equal(typeof parsedProbe.title, 'string', 'Probe JSON missing string title');

      // Ensure parseWin32MonitorJsonLine handles the live Windows JSON cleanly (including pid: 0 on headless runners)
      const parsedRaw = monitorMod.parseWin32MonitorJsonLine(jsonLine);
      if (parsedProbe.processName || parsedProbe.title) {
        assert.ok(parsedRaw, 'Non-empty live Win32 JSON must parse into RawActiveWindow');
      } else {
        assert.equal(parsedRaw, null, 'Empty pid:0 live Win32 JSON must cleanly return null');
      }

      // 3. LIVE StudyMonitorEngine start -> 2.5s tick -> stop() + 0 zombie PowerShell processes
      const engineEvents = [];
      const engine = new monitorMod.StudyMonitorEngine({
        onEvent: (ev) => engineEvents.push(ev),
        getMainWindow: () => null,
      });

      let activeDaemonCount = 0;
      try {
        const startRes = engine.start(normalCfg);
        assert.equal(startRes.ok, true, 'StudyMonitorEngine.start() must return ok:true');

        await sleep(500);
        const midCheck = await queryChildPowerShellProcessesWin32(process.pid);
        activeDaemonCount = midCheck.count;
        assert.ok(
          activeDaemonCount >= 1,
          `Expected StudyMonitorEngine to spawn live PowerShell daemon child, found ${activeDaemonCount}`
        );

        await sleep(2_100);
      } finally {
        const stopRes = engine.stop();
        assert.equal(stopRes.ok, true, 'StudyMonitorEngine.stop() must return ok:true');
      }

      const monitorErrors = engineEvents.filter((ev) => ev.type === 'monitor_error');
      assert.deepEqual(
        monitorErrors,
        [],
        `StudyMonitorEngine emitted monitor_error events: ${JSON.stringify(monitorErrors)}`
      );

      // Verify 0 zombie PowerShell processes remain after stop()
      let zombieCheck = { count: -1, pids: [] };
      for (let attempt = 0; attempt < 8; attempt += 1) {
        await sleep(300);
        zombieCheck = await queryChildPowerShellProcessesWin32(process.pid);
        if (zombieCheck.count === 0) break;
      }
      assert.equal(
        zombieCheck.count,
        0,
        `Zombie PowerShell process(es) left after StudyMonitorEngine.stop(): PIDs=${JSON.stringify(zombieCheck.pids)}`
      );

      return `live C# Add-Type compiled (0 stderr, pid=${parsedProbe.pid}, proc="${parsedProbe.processName}"), daemon spawned(${activeDaemonCount}) -> 2.6s tick (${engineEvents.length} events, 0 errors) -> stop() left 0 zombies`;
    }
  );
}

// ---------------------------------------------------------------------------
// Check 2 — Windows buildAugmentedPath() & Gemini CLI Probe
// ---------------------------------------------------------------------------
async function runCheck2GeminiCli(geminiMod, tempRoot) {
  await runCheck(
    'W2',
    IS_WIN32
      ? 'Real Windows buildAugmentedPath(;), where.exe node & inspectGeminiCli() probe'
      : 'Windows buildAugmentedPath(;) contract & safe inspectGeminiCli() execution',
    async () => {
      geminiMod.resetGeminiCliSetupCacheForTests();

      const fakeHome = path.join(tempRoot, 'fake-home-gemini');
      fs.mkdirSync(fakeHome, { recursive: true });

      // 1. Synthetic Windows buildAugmentedPath() & executable resolver check (ALL platforms)
      const syntheticWinEnv = {
        USERPROFILE: 'C:\\Users\\Student',
        APPDATA: 'C:\\Users\\Student\\AppData\\Roaming',
        LOCALAPPDATA: 'C:\\Users\\Student\\AppData\\Local',
        ProgramFiles: 'C:\\Program Files',
        NVM_SYMLINK: 'C:\\nvm4w\\nodejs',
        PATH: 'C:\\Windows\\System32;C:\\Windows',
      };

      const syntheticWinPath = geminiMod.buildAugmentedPath(
        'win32',
        syntheticWinEnv,
        'C:\\Users\\Student',
        {
          readdirNames: (dir) => {
            if (dir === 'C:\\Users\\Student\\AppData\\Local\\nvm') {
              return ['v20.18.0', 'v22.14.0'];
            }
            return [];
          },
        }
      );

      assert.ok(syntheticWinPath.includes(';'), 'Windows augmented PATH must use ";" delimiter');
      const winSegments = syntheticWinPath.split(';');
      assert.ok(winSegments.every((seg) => seg.length > 0), 'Windows augmented PATH must have no empty segments');
      assert.ok(
        winSegments.includes('C:\\Users\\Student\\AppData\\Roaming\\npm'),
        'Windows augmented PATH missing %APPDATA%\\npm'
      );
      assert.ok(
        winSegments.includes('C:\\Users\\Student\\AppData\\Local\\Programs\\nodejs'),
        'Windows augmented PATH missing %LOCALAPPDATA%\\Programs\\nodejs'
      );
      assert.ok(
        winSegments.includes('C:\\Program Files\\nodejs'),
        'Windows augmented PATH missing C:\\Program Files\\nodejs'
      );
      assert.ok(
        winSegments.includes('C:\\nvm4w\\nodejs'),
        'Windows augmented PATH missing NVM_SYMLINK'
      );
      assert.ok(
        winSegments.indexOf('C:\\Users\\Student\\AppData\\Local\\nvm\\v22.14.0') <
          winSegments.indexOf('C:\\Users\\Student\\AppData\\Local\\nvm\\v20.18.0'),
        'Windows nvm versions must be sorted newest semver first'
      );

      // Verify .exe/.cmd resolution on win32
      const fakeWinFiles = new Set([
        'C:\\Program Files\\nodejs\\node.exe',
        'C:\\Program Files\\nodejs\\npm.cmd',
        'C:\\Users\\Student\\AppData\\Roaming\\npm\\gemini.cmd',
      ]);
      const syntheticInspect = await geminiMod.inspectGeminiCli('gemini', {
        platform: 'win32',
        env: syntheticWinEnv,
        homeDir: 'C:\\Users\\Student',
        readdirNames: () => [],
        pathExistsAsFile: (candidate) => fakeWinFiles.has(candidate),
        statFileSize: async () => null,
        execCapture: async (cmd) => ({
          ok: true,
          code: 0,
          stdout: cmd.toLowerCase().endsWith('node.exe') ? 'v24.0.0\n' : '0.4.2\n',
          stderr: '',
          timedOut: false,
        }),
      });
      assert.equal(syntheticInspect.platform, 'win32');
      assert.equal(syntheticInspect.nodeFound, true);
      assert.equal(syntheticInspect.nodeVersion, 'v24.0.0');
      assert.equal(syntheticInspect.npmFound, true);
      assert.equal(syntheticInspect.cliFound, true);
      assert.equal(syntheticInspect.cliPath, 'C:\\Users\\Student\\AppData\\Roaming\\npm\\gemini.cmd');
      assert.equal(syntheticInspect.authDetected, false);
      assert.equal(syntheticInspect.authSource, 'none');

      // Sanitized live env (strip GEMINI_API_KEY so auth check stays isolated to empty temp fakeHome)
      const sanitizedEnv = { ...process.env };
      for (const k of Object.keys(sanitizedEnv)) {
        if (k.toLowerCase() === 'gemini_api_key') {
          delete sanitizedEnv[k];
        }
      }

      if (IS_WIN32) {
        const getEnvCI = (envObj, key) => {
          const target = key.toLowerCase();
          for (const [k, v] of Object.entries(envObj)) {
            if (k.toLowerCase() === target && typeof v === 'string') return v;
          }
          return undefined;
        };

        // 2. LIVE Windows real APPDATA / LOCALAPPDATA / ProgramFiles PATH augmentation
        const realWinAugmented = geminiMod.buildAugmentedPath('win32', sanitizedEnv, fakeHome);
        assert.ok(realWinAugmented.includes(';'), 'Real Windows augmented PATH must use ";" delimiter');
        const realSegmentsLower = realWinAugmented.split(';').map((s) => s.toLowerCase());

        const realUserProfile = getEnvCI(sanitizedEnv, 'USERPROFILE') || fakeHome;
        const realAppData =
          getEnvCI(sanitizedEnv, 'APPDATA') || path.win32.join(realUserProfile, 'AppData', 'Roaming');
        const realLocalAppData =
          getEnvCI(sanitizedEnv, 'LOCALAPPDATA') || path.win32.join(realUserProfile, 'AppData', 'Local');
        const realProgramFiles = getEnvCI(sanitizedEnv, 'ProgramFiles') || 'C:\\Program Files';

        const expectedAppDataNpm = path.win32.join(realAppData, 'npm').toLowerCase();
        const expectedLocalNode = path.win32.join(realLocalAppData, 'Programs', 'nodejs').toLowerCase();
        const expectedProgramFilesNode = path.win32.join(realProgramFiles, 'nodejs').toLowerCase();
        assert.ok(
          realSegmentsLower.includes(expectedAppDataNpm),
          `Real Windows augmented PATH missing ${expectedAppDataNpm}`
        );
        assert.ok(
          realSegmentsLower.includes(expectedLocalNode),
          `Real Windows augmented PATH missing ${expectedLocalNode}`
        );
        assert.ok(
          realSegmentsLower.includes('c:\\program files\\nodejs') ||
            realSegmentsLower.includes(expectedProgramFilesNode),
          `Real Windows augmented PATH missing ${expectedProgramFilesNode}`
        );

        // 3. LIVE where.exe probe under augmented Windows env
        const { env: augmentedWinEnv } = geminiMod.buildAugmentedEnv('win32', sanitizedEnv, fakeHome);
        const whereRes = await execFileAsync('where.exe', ['node'], {
          env: augmentedWinEnv,
          timeoutMs: 10_000,
        });
        const whereLines = whereRes.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        assert.ok(
          whereLines.some((l) => /node\.exe$/i.test(l)),
          `where.exe node failed to locate node.exe (stdout=${JSON.stringify(whereRes.stdout)})`
        );

        // 4. LIVE inspectGeminiCli() on Windows 11 with isolated empty fakeHome
        const liveInspect = await geminiMod.inspectGeminiCli(undefined, {
          env: sanitizedEnv,
          homeDir: fakeHome,
        });
        assert.equal(liveInspect.platform, 'win32');
        assert.equal(liveInspect.nodeFound, true, 'Live Windows inspectGeminiCli must locate node');
        assert.ok(
          typeof liveInspect.nodeVersion === 'string' && /^v\d+\./.test(liveInspect.nodeVersion),
          `Unexpected live nodeVersion: ${liveInspect.nodeVersion}`
        );
        assert.equal(liveInspect.npmFound, true, 'Live Windows inspectGeminiCli must locate npm');
        assert.equal(typeof liveInspect.cliFound, 'boolean');
        assert.equal(liveInspect.authDetected, false);
        assert.equal(liveInspect.authSource, 'none');

        return `real Win32 PATH (${realSegmentsLower.length} entries), where.exe -> ${whereLines[0]}, inspectGeminiCli(node=${liveInspect.nodeVersion}, npm=${liveInspect.npmFound}, cli=${liveInspect.cliFound})`;
      }

      // Non-win32 live safe execution (isolated fakeHome, zero crash)
      const livePosixInspect = await geminiMod.inspectGeminiCli(undefined, {
        env: sanitizedEnv,
        homeDir: fakeHome,
        readLoginShellPath: () => null,
      });
      assert.equal(livePosixInspect.platform, process.platform);
      assert.equal(typeof livePosixInspect.nodeFound, 'boolean');
      assert.equal(typeof livePosixInspect.npmFound, 'boolean');
      assert.equal(typeof livePosixInspect.cliFound, 'boolean');
      assert.equal(livePosixInspect.authDetected, false);
      assert.equal(livePosixInspect.authSource, 'none');

      return `Win32 ";" PATH + .cmd/.exe resolver verified; live ${process.platform} inspect safe (nodeFound=${livePosixInspect.nodeFound})`;
    }
  );
}

// ---------------------------------------------------------------------------
// Check 3 — Windows TCP Stack: LanSnapBridgeManager + BrowserBridgeManager
// ---------------------------------------------------------------------------
async function runCheck3TcpBridges(lanMod, browserMod, tempRoot) {
  await runCheck(
    'W3A',
    'LanSnapBridgeManager (4-in-1 Companion + FSRS due) live TCP auth, sync, dedup & port close',
    async () => {
      const receivedBatches = [];
      const manager = new lanMod.LanSnapBridgeManager({
        onCompanionMutation: (batch) => receivedBatches.push(batch),
      });

      const companionSync = manager.syncCompanionSnapshot({
        updatedAt: '2026-12-28T09:00:00.000Z',
        mistakes: [
          {
            id: 'm-win-1',
            questionId: 'q-win-1',
            courseId: 'course-math2',
            courseName: '数学二',
            nodeTitle: '多元函数微分学',
            errorTag: '链式法则漏项',
            wrongCount: 1,
            prompt: '设 z = f(x^2 + y, xy)，求 ∂z/∂x',
            wrongAnswer: '2xf_1',
            correctAnswer: '2xf_1 + yf_2',
            explanation: '复合函数求偏导需对每个中间变量分别求偏导再相加。',
            nextReviewDate: '2026-12-28',
            reviewReps: 0,
            stabilityDays: 1,
          },
        ],
        tasks: [
          {
            id: 'task-win-1',
            title: '高数多元微分强化 12 题',
            courseName: '数学二',
            category: 'practice',
            estimatedMinutes: 35,
            status: 'pending',
          },
        ],
        audioItems: [
          {
            id: 'audio-win-1',
            deck: 'english_vocab',
            courseName: '英语一',
            front: 'pragmatic',
            back: '务实的；实用主义的',
            speakText: 'pragmatic. 务实的，实用主义的。',
            tags: ['高频核心词'],
          },
        ],
        stats: {
          dueMistakes: 1,
          todayTasksTotal: 1,
          todayTasksDone: 0,
          audioReadyCount: 1,
        },
      });
      assert.equal(companionSync.ok, true);
      assert.equal(companionSync.dueMistakes, 1);

      const fsrsSync = manager.syncDueCards({
        cards: [
          {
            id: 'card-win-1',
            deck: 'english_vocab',
            courseId: 'course-eng1',
            front: 'ephemeral',
            back: '短暂的；转瞬即逝的',
            tags: ['考研高频'],
            state: 'review',
            reps: 3,
            lapses: 0,
          },
        ],
        totalDue: 1,
        reviewedToday: 5,
        dailyGoal: 30,
        streakDays: 12,
        updatedAt: '2026-12-28T09:00:00.000Z',
      });
      assert.equal(fsrsSync.ok, true);
      assert.equal(fsrsSync.dueCount, 1);

      const started = await manager.startSession('companion_hub');
      assert.equal(started.ok, true);
      assert.ok(started.session && started.session.port > 0 && started.session.token);

      const { port, token } = started.session;
      const baseUrl = `http://127.0.0.1:${port}`;
      const badToken = token.startsWith('0') ? `1${token.slice(1)}` : `0${token.slice(1)}`;

      try {
        // GET /api/companion/snapshot -> 401 without token, 200 with token
        assert.equal((await fetch(`${baseUrl}/api/companion/snapshot`)).status, 401);
        assert.equal(
          (await fetch(`${baseUrl}/api/companion/snapshot?token=${encodeURIComponent(badToken)}`)).status,
          401
        );

        const snapRes = await fetch(
          `${baseUrl}/api/companion/snapshot?token=${encodeURIComponent(token)}`
        );
        assert.equal(snapRes.status, 200);
        const snapJson = await snapRes.json();
        assert.equal(snapJson.ok, true);
        assert.equal(snapJson.mistakes.length, 1);
        assert.equal(snapJson.tasks.length, 1);
        assert.equal(snapJson.audioItems.length, 1);

        // POST /api/companion/sync -> 401 without token, 200 merge, idempotent duplicate ignore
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

        const syncPayload = {
          mistakeReviews: [
            {
              mutationId: 'win-mut-m1',
              mistakeId: 'm-win-1',
              intervalDays: 3,
              reviewedAt: '2026-12-28T09:10:00.000Z',
            },
          ],
          taskUpdates: [
            {
              mutationId: 'win-mut-t1',
              taskId: 'task-win-1',
              completed: true,
              updatedAt: '2026-12-28T09:11:00.000Z',
            },
          ],
        };

        const firstSyncRes = await fetch(`${baseUrl}/api/companion/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Lan-Token': token,
          },
          body: JSON.stringify(syncPayload),
        });
        assert.equal(firstSyncRes.status, 200);
        const firstSyncJson = await firstSyncRes.json();
        assert.equal(firstSyncJson.ok, true);
        assert.equal(firstSyncJson.acceptedMistakes, 1);
        assert.equal(firstSyncJson.acceptedTasks, 1);
        assert.equal(firstSyncJson.duplicateMistakes, 0);
        assert.equal(firstSyncJson.duplicateTasks, 0);
        assert.equal(receivedBatches.length, 1);

        // Idempotent duplicate replay
        const dupSyncRes = await fetch(`${baseUrl}/api/companion/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Lan-Token': token,
          },
          body: JSON.stringify(syncPayload),
        });
        assert.equal(dupSyncRes.status, 200);
        const dupSyncJson = await dupSyncRes.json();
        assert.equal(dupSyncJson.ok, true);
        assert.equal(dupSyncJson.acceptedMistakes, 0);
        assert.equal(dupSyncJson.duplicateMistakes, 1);
        assert.equal(dupSyncJson.acceptedTasks, 0);
        assert.equal(dupSyncJson.duplicateTasks, 1);
        assert.equal(receivedBatches.length, 1);

        // GET /api/fsrs/due -> 401 without token, 403 wrong token, 200 with valid token
        assert.equal((await fetch(`${baseUrl}/api/fsrs/due`)).status, 401);
        assert.equal(
          (await fetch(`${baseUrl}/api/fsrs/due?token=${encodeURIComponent(badToken)}`)).status,
          403
        );
        const dueRes = await fetch(`${baseUrl}/api/fsrs/due?token=${encodeURIComponent(token)}`);
        assert.equal(dueRes.status, 200);
        const dueJson = await dueRes.json();
        assert.equal(dueJson.ok, true);
        assert.equal(dueJson.cards.length, 1);
        assert.equal(dueJson.cards[0].id, 'card-win-1');
        assert.equal(dueJson.totalDue, 1);
      } finally {
        await manager.stopSession();
      }

      assert.equal(manager.getActiveSession(), null);
      await assertPortClosed('127.0.0.1', port);

      return `127.0.0.1:${port} snapshot(401/200) + sync(merge/dedup) + fsrs/due(200) + port closed verified`;
    }
  );

  await runCheck(
    'W3B',
    'BrowserBridgeManager temp token file, /api/health, auth/CORS & clean stop()',
    async () => {
      const tokenFilePath = path.join(tempRoot, 'browser-bridge-token.json');
      const capturedNotes = [];
      const bridge = new browserMod.BrowserBridgeManager({
        preferredPort: 0,
        tokenFilePath,
        appVersion: '4.1.0-win-runtime',
        onNoteCaptured: (note) => capturedNotes.push(note),
      });

      const status = await bridge.start();
      assert.equal(status.running, true);
      assert.ok(status.port > 0, `Expected ephemeral port > 0, got ${status.port}`);
      assert.equal(status.baseUrl, `http://127.0.0.1:${status.port}`);
      assert.match(status.token, /^[a-f0-9]{32}$/i);
      assert.ok(fs.existsSync(tokenFilePath), `Expected temp token file at ${tokenFilePath}`);

      bridge.syncFocusState({
        active: true,
        remainingSeconds: 1500,
        taskTitle: '高数二极限冲刺',
        blacklistDomains: ['bilibili.com', 'douyin.com'],
        studyTitleWhitelist: ['张宇', '考研'],
      });

      const { port, token, baseUrl } = status;
      const badToken = token.startsWith('0') ? `1${token.slice(1)}` : `0${token.slice(1)}`;

      try {
        // GET /api/health
        const healthRes = await fetch(`${baseUrl}/api/health`);
        assert.equal(healthRes.status, 200);
        const healthJson = await healthRes.json();
        assert.equal(healthJson.ok, true);
        assert.equal(healthJson.app, 'QingHe StudyOS');
        assert.equal(healthJson.version, '4.1.0-win-runtime');

        // Auth & CORS guards on /api/focus-state
        assert.equal((await fetch(`${baseUrl}/api/focus-state`)).status, 401);
        assert.equal(
          (
            await fetch(`${baseUrl}/api/focus-state`, {
              headers: { 'X-QingHe-Token': badToken },
            })
          ).status,
          401
        );
        assert.equal(
          (
            await fetch(`${baseUrl}/api/focus-state`, {
              headers: {
                'X-QingHe-Token': token,
                Origin: 'https://evil.example.com',
              },
            })
          ).status,
          403
        );

        const allowedOrigin = 'chrome-extension://qinghewinruntimetestid';
        const focusRes = await fetch(`${baseUrl}/api/focus-state`, {
          headers: {
            'X-QingHe-Token': token,
            Origin: allowedOrigin,
          },
        });
        assert.equal(focusRes.status, 200);
        assert.equal(focusRes.headers.get('access-control-allow-origin'), allowedOrigin);
        const focusJson = await focusRes.json();
        assert.equal(focusJson.ok, true);
        assert.equal(focusJson.active, true);
        assert.equal(focusJson.remainingSeconds, 1500);

        // Authorized POST /api/capture-note
        const noteRes = await fetch(`${baseUrl}/api/capture-note`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-QingHe-Token': token,
            Origin: allowedOrigin,
          },
          body: JSON.stringify({
            title: '洛必达法则适用条件',
            noteText: '0/0 或 ∞/∞ 型且导数比极限存在或为无穷。',
            sourceUrl: 'https://www.bilibili.com/video/BV1test',
            videoTimestampSec: 125,
          }),
        });
        assert.equal(noteRes.status, 200);
        assert.equal(capturedNotes.length, 1);
        assert.equal(capturedNotes[0].title, '洛必达法则适用条件');
      } finally {
        await bridge.stop();
      }

      assert.equal(bridge.getStatus().running, false);
      await assertPortClosed('127.0.0.1', port);

      return `127.0.0.1:${port} health(200) + auth(401) + CORS(403/200) + capture-note(200) + port closed verified`;
    }
  );
}

// ---------------------------------------------------------------------------
// Check 4 — Win32 Tray Policy & Shortcut Labels
// ---------------------------------------------------------------------------
async function runCheck4Tray(trayMod) {
  await runCheck(
    'W4',
    'Win32 tray close interception policy, Ctrl+Shift+Alt+E label & exam-lock quit guard',
    () => {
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

      assert.equal(trayMod.getTrayFocusToggleLabel(false, false), '开始专注');
      assert.equal(trayMod.getTrayFocusToggleLabel(true, false), '暂停专注');
      assert.equal(trayMod.getTrayFocusToggleLabel(true, true), '继续专注');

      const calls = [];
      const lockedWinMenu = trayMod.buildTrayMenuTemplate({
        statusText: '状态：随堂考锁屏中 (Steam)',
        hudOpen: false,
        isExamLocked: true,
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

      const escapeItem = lockedWinMenu.find((item) => item.id === 'tray-emergency-escape');
      assert.ok(escapeItem, 'Exam-locked Win32 tray menu must expose tray-emergency-escape');
      assert.ok(
        escapeItem.label.includes('Ctrl+Shift+Alt+E'),
        `Win32 emergency escape label must include Ctrl+Shift+Alt+E, got: ${escapeItem.label}`
      );
      assert.equal(
        escapeItem.label.includes('⌘'),
        false,
        `Win32 emergency escape label must not include macOS ⌘ symbol: ${escapeItem.label}`
      );

      const quitLocked = lockedWinMenu.find((item) => item.id === 'tray-quit');
      assert.equal(quitLocked?.enabled, false, 'Win32 tray-quit must be disabled during exam lock');
      assert.equal(lockedWinMenu.find((item) => item.id === 'tray-toggle-focus')?.enabled, false);
      assert.equal(lockedWinMenu.find((item) => item.id === 'tray-toggle-hud')?.enabled, false);
      assert.equal(lockedWinMenu.find((item) => item.id === 'tray-minimize-to-tray')?.enabled, false);

      escapeItem.click();
      assert.deepEqual(calls, ['escape']);

      const unlockedWinMenu = trayMod.buildTrayMenuTemplate({
        statusText: '状态：专注中 · 数学二',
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

      assert.equal(unlockedWinMenu.find((item) => item.id === 'tray-quit')?.enabled, true);
      assert.ok(unlockedWinMenu.find((item) => item.id === 'tray-exam-lock'));
      assert.equal(unlockedWinMenu.find((item) => item.id === 'tray-emergency-escape'), undefined);
      const trayToggle = unlockedWinMenu.find((item) => item.id === 'tray-minimize-to-tray');
      assert.equal(trayToggle?.type, 'checkbox');
      assert.equal(trayToggle?.checked, true);
      trayToggle.click({ checked: false });
      assert.deepEqual(calls, ['escape', 'tray:false']);

      return '5 close-policy states + Win32 Ctrl+Shift+Alt+E + exam-lock quit disabled verified';
    }
  );
}

// ---------------------------------------------------------------------------
// Main Entrypoint
// ---------------------------------------------------------------------------
async function main() {
  const startedAt = Date.now();
  const realUserDataBefore = captureRealUserDataSnapshot();
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'qinghe-win-runtime-'));

  console.log('========================================================================');
  console.log(
    `  QingHe StudyOS — Windows 11 Runtime Verification Suite (${IS_WIN32 ? 'LIVE win32' : `Offline Win32 Contract + Live TCP on ${process.platform}`})`
  );
  console.log('========================================================================');
  console.log(`  Isolated Temp Dir : ${tempRoot}`);
  console.log(
    `  Real UserData Guard: ${realUserDataBefore.stateFilePath} (exists=${realUserDataBefore.stateFile.exists}, size=${realUserDataBefore.stateFile.size ?? 0}B)`
  );

  let exitError = null;
  try {
    const [monitorMod, geminiMod, lanMod, browserMod, trayMod] = await Promise.all([
      bundleTsModuleInto(tempRoot, 'monitor', 'electron/monitor.ts'),
      bundleTsModuleInto(tempRoot, 'geminiCliSetup', 'electron/geminiCliSetup.ts'),
      bundleTsModuleInto(tempRoot, 'lanSnapBridge', 'electron/lanSnapBridge.ts'),
      bundleTsModuleInto(tempRoot, 'browserBridge', 'electron/browserBridge.ts'),
      bundleTsModuleInto(tempRoot, 'trayManager', 'electron/trayManager.ts'),
    ]);

    await runCheck1Monitor(monitorMod);
    await runCheck2GeminiCli(geminiMod, tempRoot);
    await runCheck3TcpBridges(lanMod, browserMod, tempRoot);
    await runCheck4Tray(trayMod);

    assertRealUserDataUnchanged(realUserDataBefore, 'after all checks');
  } catch (err) {
    exitError = err;
  } finally {
    removeDirBestEffort(tempRoot);
    try {
      assertRealUserDataUnchanged(realUserDataBefore, 'final cleanup');
    } catch (safetyErr) {
      exitError = exitError || safetyErr;
    }
  }

  const totalSec = ((Date.now() - startedAt) / 1000).toFixed(2);
  const passedCount = results.filter((r) => r.status === 'PASS').length;
  const failedCount = results.filter((r) => r.status === 'FAIL').length;

  console.log('\n------------------------------------------------------------------------');
  console.log(
    `  Summary: ${passedCount} PASS, ${failedCount} FAIL | ${totalSec}s | Platform: ${process.platform} | Real UserData: 100% UNTOUCHED`
  );
  console.log('------------------------------------------------------------------------');

  if (exitError) {
    console.error('\n[ERROR] Windows runtime verification failed:', exitError);
    process.exit(1);
  }
}

await main();
