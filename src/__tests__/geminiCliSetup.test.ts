import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ALLOWED_GEMINI_CLI_INSTALL_ARGS,
  buildAugmentedPath,
  inspectGeminiCli,
  installGeminiCli,
  launchGeminiCliLogin,
  resetGeminiCliSetupCacheForTests,
  runGeminiCliBridge,
} from '../../electron/geminiCliSetup';
import { createFreshFormalStudyState } from '../data/seedData';
import { desktopBridge } from '../services/desktopBridge';
import {
  callGeminiCli,
  invokeConfiguredProvider,
  invokeConfiguredProviderStream,
  shouldUseHybridGeminiApiForImage,
} from '../services/ai/providers';
import { getConfiguredModelId } from '../services/ai/geminiModels';
import type { AiConfig } from '../types';

const TINY_VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TINY_VALID_PNG_DATA_URL = `data:image/png;base64,${TINY_VALID_PNG_BASE64}`;

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetGeminiCliSetupCacheForTests();
  vi.restoreAllMocks();
});

// ============================================================================
// 1. Cross-Platform Augmented PATH (macOS GUI .app + Win11)
// ============================================================================

describe('buildAugmentedPath cross-platform PATH healing', () => {
  it('merges macOS Homebrew, nvm (semver descending), volta/fnm/bun/local/npm-global & mocked login shell PATH without spawning real shell', () => {
    const mockLoginShell = vi.fn(
      () => '/Users/student/custom-bin:/opt/homebrew/bin:/usr/bin'
    );
    const mockReaddir = vi.fn((dirPath: string) => {
      if (dirPath === '/Users/student/.nvm/versions/node') {
        return ['v18.20.4', 'v22.2.0', 'v9.11.2', 'v22.14.0', 'v20.18.1'];
      }
      return [];
    });

    const result = buildAugmentedPath(
      'darwin',
      { PATH: '/usr/bin:/bin:/usr/sbin:/sbin' },
      '/Users/student',
      {
        readLoginShellPath: mockLoginShell,
        readdirNames: mockReaddir,
      }
    );

    expect(mockLoginShell).toHaveBeenCalledTimes(1);
    const parts = result.split(':');

    // Login shell custom dir + Homebrew + user global shims
    expect(parts).toContain('/Users/student/custom-bin');
    expect(parts).toContain('/opt/homebrew/bin');
    expect(parts).toContain('/usr/local/bin');
    expect(parts).toContain('/Users/student/.local/bin');
    expect(parts).toContain('/Users/student/.npm-global/bin');
    expect(parts).toContain('/Users/student/.volta/bin');
    expect(parts).toContain('/Users/student/.bun/bin');
    expect(parts).toContain('/Users/student/.fnm/current/bin');

    // NVM node versions MUST be sorted strictly descending by numeric semver (v22.14.0 > v22.2.0 > v20.18.1 > v18.20.4 > v9.11.2)
    const idx2214 = parts.indexOf('/Users/student/.nvm/versions/node/v22.14.0/bin');
    const idx2202 = parts.indexOf('/Users/student/.nvm/versions/node/v22.2.0/bin');
    const idx2018 = parts.indexOf('/Users/student/.nvm/versions/node/v20.18.1/bin');
    const idx1820 = parts.indexOf('/Users/student/.nvm/versions/node/v18.20.4/bin');
    const idx0911 = parts.indexOf('/Users/student/.nvm/versions/node/v9.11.2/bin');
    expect(idx2214).toBeGreaterThanOrEqual(0);
    expect(idx2214).toBeLessThan(idx2202);
    expect(idx2202).toBeLessThan(idx2018);
    expect(idx2018).toBeLessThan(idx1820);
    expect(idx1820).toBeLessThan(idx0911);

    // Deduplicated (no duplicate /opt/homebrew/bin or /usr/bin)
    expect(parts.filter((p) => p === '/opt/homebrew/bin')).toHaveLength(1);
    expect(parts.filter((p) => p === '/usr/bin')).toHaveLength(1);
  });

  it('handles macOS login shell timeout/null gracefully without throwing', () => {
    const result = buildAugmentedPath(
      'darwin',
      { PATH: '/usr/bin:/bin' },
      '/Users/student',
      {
        readLoginShellPath: () => null,
        readdirNames: () => [],
      }
    );
    const parts = result.split(':');
    expect(parts).toContain('/opt/homebrew/bin');
    expect(parts).toContain('/usr/local/bin');
    expect(parts).toContain('/Users/student/.npm-global/bin');
    expect(parts).toContain('/usr/bin');
  });

  it('merges Win11 AppData npm, Programs\\nodejs, Program Files\\nodejs, NVM_SYMLINK, nvm/*, volta, scoop & fnm/*', () => {
    const mockReaddir = vi.fn((dirPath: string) => {
      if (dirPath === 'C:\\Users\\Student\\AppData\\Local\\nvm') {
        return ['v18.19.0', 'v22.11.0', 'v20.17.0'];
      }
      if (dirPath === 'C:\\Users\\Student\\.fnm') {
        return ['aliases', 'current'];
      }
      if (dirPath === 'C:\\Users\\Student\\.fnm\\node-versions') {
        return ['v22.12.0'];
      }
      return [];
    });

    const result = buildAugmentedPath(
      'win32',
      {
        Path: 'C:\\Windows\\System32;C:\\Program Files\\nodejs\\',
        APPDATA: 'C:\\Users\\Student\\AppData\\Roaming',
        LOCALAPPDATA: 'C:\\Users\\Student\\AppData\\Local',
        USERPROFILE: 'C:\\Users\\Student',
        NVM_SYMLINK: 'C:\\Program Files\\nodejs-nvm-link',
      },
      'C:\\Users\\Student',
      { readdirNames: mockReaddir }
    );

    const parts = result.split(';');
    expect(parts).toContain('C:\\Users\\Student\\AppData\\Roaming\\npm');
    expect(parts).toContain('C:\\Users\\Student\\AppData\\Local\\Programs\\nodejs');
    expect(parts).toContain('C:\\Program Files\\nodejs');
    expect(parts).toContain('C:\\Program Files\\nodejs-nvm-link');
    expect(parts).toContain('C:\\Users\\Student\\.volta\\bin');
    expect(parts).toContain('C:\\Users\\Student\\scoop\\shims');
    expect(parts).toContain('C:\\Users\\Student\\.fnm\\current');
    expect(parts).toContain(
      'C:\\Users\\Student\\.fnm\\node-versions\\v22.12.0\\installation'
    );

    // Dynamic nvm versions descending
    const idx22 = parts.indexOf('C:\\Users\\Student\\AppData\\Local\\nvm\\v22.11.0');
    const idx20 = parts.indexOf('C:\\Users\\Student\\AppData\\Local\\nvm\\v20.17.0');
    const idx18 = parts.indexOf('C:\\Users\\Student\\AppData\\Local\\nvm\\v18.19.0');
    expect(idx22).toBeGreaterThanOrEqual(0);
    expect(idx22).toBeLessThan(idx20);
    expect(idx20).toBeLessThan(idx18);

    // Case-insensitive deduplication with trailing backslash normalization
    expect(
      parts.filter((p) => p.toLowerCase() === 'c:\\program files\\nodejs')
    ).toHaveLength(1);
    expect(parts).toContain('C:\\Windows\\System32');
  });
});

// ============================================================================
// 2. Inspection & OAuth Zero Plaintext Secret Leakage
// ============================================================================

describe('inspectGeminiCli & OAuth zero plaintext secret hygiene', () => {
  it('detects node/npm/gemini versions and OAuth presence without EVER reading or leaking secret tokens', async () => {
    const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-cli-inspect-'));
    const geminiDir = path.join(tmpHome, '.gemini');
    fs.mkdirSync(geminiDir, { recursive: true });

    const SECRET_OAUTH_TOKEN = 'ya29.TOP_SECRET_OAUTH_ACCESS_TOKEN_987654321';
    const SECRET_REFRESH_TOKEN = '1//0gSUPER_SECRET_REFRESH_TOKEN_123456';
    const SECRET_ENV_KEY = 'AIzaSyTopSecretEnvKeyShouldNeverLeak999';

    fs.writeFileSync(
      path.join(geminiDir, 'oauth_creds.json'),
      JSON.stringify({
        access_token: SECRET_OAUTH_TOKEN,
        refresh_token: SECRET_REFRESH_TOKEN,
      }),
      'utf8'
    );

    const readFileSpy = vi.spyOn(fs.promises, 'readFile');
    const readFileSyncSpy = vi.spyOn(fs, 'readFileSync');

    try {
      const existingBins = new Set([
        '/opt/homebrew/bin/node',
        '/opt/homebrew/bin/npm',
        '/opt/homebrew/bin/gemini',
      ]);

      const inspected = await inspectGeminiCli('gemini', {
        platform: 'darwin',
        homeDir: tmpHome,
        env: {
          PATH: '/usr/bin:/bin',
          GEMINI_API_KEY: SECRET_ENV_KEY,
        },
        readLoginShellPath: () => null,
        readdirNames: () => [],
        pathExistsAsFile: (candidate) => existingBins.has(candidate),
        execCapture: async (filePath, args) => {
          if (filePath.endsWith('/node') && args[0] === '--version') {
            return { ok: true, code: 0, stdout: 'v22.14.0', stderr: '' };
          }
          if (filePath.endsWith('/gemini') && args[0] === '--version') {
            return { ok: true, code: 0, stdout: '0.5.2', stderr: '' };
          }
          return { ok: false, code: 1, stdout: '', stderr: 'unexpected' };
        },
      });

      expect(inspected.nodeFound).toBe(true);
      expect(inspected.nodePath).toBe('/opt/homebrew/bin/node');
      expect(inspected.nodeVersion).toBe('v22.14.0');
      expect(inspected.npmFound).toBe(true);
      expect(inspected.npmPath).toBe('/opt/homebrew/bin/npm');
      expect(inspected.cliFound).toBe(true);
      expect(inspected.cliPath).toBe('/opt/homebrew/bin/gemini');
      expect(inspected.cliVersion).toBe('0.5.2');
      expect(inspected.authDetected).toBe(true);
      expect(inspected.authSource).toBe('oauth_creds');
      expect(inspected.platform).toBe('darwin');

      // Security invariant: NEVER read ~/.gemini/* contents & NEVER return secret values
      expect(readFileSpy).not.toHaveBeenCalled();
      expect(readFileSyncSpy).not.toHaveBeenCalled();
      const serialized = JSON.stringify(inspected);
      expect(serialized).not.toContain(SECRET_OAUTH_TOKEN);
      expect(serialized).not.toContain(SECRET_REFRESH_TOKEN);
      expect(serialized).not.toContain(SECRET_ENV_KEY);
    } finally {
      fs.rmSync(tmpHome, { recursive: true, force: true });
    }
  });

  it('probes authSource fallback priority cleanly (google_accounts -> env_api_key -> settings -> none)', async () => {
    const baseDeps = {
      platform: 'darwin' as const,
      homeDir: '/Users/student',
      readLoginShellPath: () => null,
      readdirNames: () => [],
      pathExistsAsFile: () => false,
    };

    const withAccounts = await inspectGeminiCli('gemini', {
      ...baseDeps,
      env: { PATH: '/usr/bin' },
      statFileSize: async (p) => (p.endsWith('google_accounts.json') ? 64 : null),
    });
    expect(withAccounts.authDetected).toBe(true);
    expect(withAccounts.authSource).toBe('google_accounts');

    const withEnvKey = await inspectGeminiCli('gemini', {
      ...baseDeps,
      env: { PATH: '/usr/bin', GEMINI_API_KEY: 'AIzaSyOnlyPresenceChecked' },
      statFileSize: async () => null,
    });
    expect(withEnvKey.authDetected).toBe(true);
    expect(withEnvKey.authSource).toBe('env_api_key');
    expect(JSON.stringify(withEnvKey)).not.toContain('AIzaSyOnlyPresenceChecked');

    const withSettings = await inspectGeminiCli('gemini', {
      ...baseDeps,
      env: { PATH: '/usr/bin' },
      statFileSize: async (p) => (p.endsWith('settings.json') ? 32 : null),
    });
    expect(withSettings.authDetected).toBe(true);
    expect(withSettings.authSource).toBe('settings');

    const withNone = await inspectGeminiCli('gemini', {
      ...baseDeps,
      env: { PATH: '/usr/bin' },
      statFileSize: async () => null,
    });
    expect(withNone.authDetected).toBe(false);
    expect(withNone.authSource).toBe('none');
  });
});

// ============================================================================
// 3. Whitelisted Install & Concurrency Lock
// ============================================================================

describe('installGeminiCli strict whitelist & concurrency lock', () => {
  it('executes ONLY detected npm with strictly whitelisted ["install", "-g", "@google/gemini-cli"], enforces concurrency lock, truncates logs, and auto re-inspects', async () => {
    let installedOnDisk = false;
    let releaseFirstInstall!: () => void;
    const firstInstallBarrier = new Promise<void>((resolve) => {
      releaseFirstInstall = resolve;
    });

    const recordedCalls: Array<{ npmPath: string; args: readonly string[] }> = [];

    const deps = {
      platform: 'darwin' as const,
      homeDir: '/Users/student',
      env: { PATH: '/usr/bin:/bin' },
      readLoginShellPath: () => null,
      readdirNames: () => [],
      statFileSize: async () => null,
      pathExistsAsFile: (candidate: string) => {
        if (
          candidate === '/opt/homebrew/bin/node' ||
          candidate === '/opt/homebrew/bin/npm'
        ) {
          return true;
        }
        if (candidate === '/opt/homebrew/bin/gemini') {
          return installedOnDisk;
        }
        return false;
      },
      execCapture: async (filePath: string, args: readonly string[]) => {
        if (filePath.endsWith('/node') && args[0] === '--version') {
          return { ok: true, code: 0, stdout: 'v22.14.0', stderr: '' };
        }
        if (filePath.endsWith('/gemini') && args[0] === '--version') {
          return { ok: true, code: 0, stdout: '0.6.0', stderr: '' };
        }
        return { ok: false, code: 1, stdout: '', stderr: '' };
      },
      maxLogChars: 400,
      runInstallProcess: async (npmPath: string, args: readonly string[]) => {
        recordedCalls.push({ npmPath, args: [...args] });
        await firstInstallBarrier;
        installedOnDisk = true;
        return {
          ok: true,
          code: 0,
          stdout: `${'npm warn verbose line\n'.repeat(40)}added 142 packages in 9s`,
          stderr: '',
        };
      },
    };

    // Start first install
    const firstPromise = installGeminiCli(deps);
    // Allow microtasks to enter the lock
    await new Promise((r) => setTimeout(r, 15));

    // Concurrent second install MUST be rejected immediately by the concurrency lock
    const concurrentRes = await installGeminiCli(deps);
    expect(concurrentRes.ok).toBe(false);
    expect(concurrentRes.code).toBe('already_running');
    expect(recordedCalls).toHaveLength(1);

    // Release first install and verify post-install auto re-inspection & strict whitelist args
    releaseFirstInstall();
    const firstRes = await firstPromise;
    expect(firstRes.ok).toBe(true);
    expect(firstRes.code).toBe('installed');
    expect(recordedCalls).toEqual([
      {
        npmPath: '/opt/homebrew/bin/npm',
        args: [...ALLOWED_GEMINI_CLI_INSTALL_ARGS],
      },
    ]);
    expect(recordedCalls[0].args).toEqual([
      'install',
      '-g',
      '@google/gemini-cli',
    ]);
    expect(firstRes.inspect?.cliFound).toBe(true);
    expect(firstRes.inspect?.cliPath).toBe('/opt/homebrew/bin/gemini');
    expect(firstRes.inspect?.cliVersion).toBe('0.6.0');
    // Log truncation check
    expect(firstRes.logs.length).toBeLessThanOrEqual(400);
    expect(firstRes.logs).toContain('added 142 packages');

    // Lock MUST be released in finally so a subsequent call is permitted
    const afterUnlock = await installGeminiCli({
      ...deps,
      runInstallProcess: async () => ({
        ok: true,
        code: 0,
        stdout: 'up to date',
        stderr: '',
      }),
    });
    expect(afterUnlock.ok).toBe(true);
  });

  it('returns clear platform-specific guidance when Node.js / npm is missing (Win11 winget & macOS brew)', async () => {
    const winRes = await installGeminiCli({
      platform: 'win32',
      homeDir: 'C:\\Users\\Student',
      env: { Path: 'C:\\Windows\\System32' },
      readdirNames: () => [],
      statFileSize: async () => null,
      pathExistsAsFile: () => false,
    });
    expect(winRes.ok).toBe(false);
    expect(winRes.code).toBe('node_missing');
    expect(winRes.message).toContain('winget install OpenJS.NodeJS.LTS');

    const macRes = await installGeminiCli({
      platform: 'darwin',
      homeDir: '/Users/student',
      env: { PATH: '/usr/bin' },
      readLoginShellPath: () => null,
      readdirNames: () => [],
      statFileSize: async () => null,
      pathExistsAsFile: () => false,
    });
    expect(macRes.ok).toBe(false);
    expect(macRes.code).toBe('node_missing');
    expect(macRes.message).toContain('brew install node');
  });
});

// ============================================================================
// 4. Cross-Platform Safe Terminal Login Launcher
// ============================================================================

describe('launchGeminiCliLogin cross-platform terminal launcher', () => {
  it('opens macOS Terminal via osascript with safely escaped absolute path', async () => {
    const terminalCalls: Array<{ cmd: string; args: readonly string[] }> = [];
    const cliBin = '/opt/homebrew/bin/gemini';

    const res = await launchGeminiCliLogin('gemini', {
      platform: 'darwin',
      homeDir: '/Users/student',
      env: { PATH: '/usr/bin' },
      readLoginShellPath: () => null,
      readdirNames: () => [],
      statFileSize: async () => null,
      pathExistsAsFile: (p) =>
        p === cliBin || p === '/opt/homebrew/bin/node',
      execCapture: async () => ({
        ok: true,
        code: 0,
        stdout: '0.5.0',
        stderr: '',
      }),
      spawnTerminal: async (cmd, args) => {
        terminalCalls.push({ cmd, args: [...args] });
        return { ok: true };
      },
    });

    expect(res.ok).toBe(true);
    expect(res.cliPath).toBe(cliBin);
    expect(terminalCalls).toHaveLength(1);
    expect(terminalCalls[0].cmd).toContain('osascript');
    expect(terminalCalls[0].args.join(' ')).toContain('Terminal');
    expect(terminalCalls[0].args.join(' ')).toContain(cliBin);
  });

  it('opens Win11 interactive PowerShell window via Start-Process -EncodedCommand', async () => {
    const terminalCalls: Array<{ cmd: string; args: readonly string[] }> = [];
    const winCli = 'C:\\Users\\Student\\AppData\\Roaming\\npm\\gemini.cmd';
    const winNode = 'C:\\Program Files\\nodejs\\node.exe';

    const res = await launchGeminiCliLogin('gemini', {
      platform: 'win32',
      homeDir: 'C:\\Users\\Student',
      env: {
        Path: 'C:\\Windows\\System32',
        APPDATA: 'C:\\Users\\Student\\AppData\\Roaming',
        LOCALAPPDATA: 'C:\\Users\\Student\\AppData\\Local',
        USERPROFILE: 'C:\\Users\\Student',
      },
      readdirNames: () => [],
      statFileSize: async () => null,
      pathExistsAsFile: (p) => p === winCli || p === winNode,
      execCapture: async () => ({
        ok: true,
        code: 0,
        stdout: '0.5.0',
        stderr: '',
      }),
      spawnTerminal: async (cmd, args) => {
        terminalCalls.push({ cmd, args: [...args] });
        return { ok: true };
      },
    });

    expect(res.ok).toBe(true);
    expect(res.cliPath).toBe(winCli);
    expect(terminalCalls).toHaveLength(1);
    expect(terminalCalls[0].cmd).toBe('powershell.exe');
    const joined = terminalCalls[0].args.join(' ');
    expect(joined).toContain('Start-Process');
    expect(joined).toContain('-EncodedCommand');
    const b64Match = joined.match(/'-EncodedCommand','([A-Za-z0-9+/=]+)'/);
    expect(b64Match).toBeTruthy();
    const decoded = Buffer.from(b64Match![1], 'base64').toString('utf16le');
    expect(decoded).toContain(winCli);
  });
});

// ============================================================================
// 5. Upgraded runGeminiCliBridge (-m model, Temp PNG Write & Guaranteed finally Cleanup)
// ============================================================================

describe('runGeminiCliBridge model selection & temp PNG guaranteed cleanup', () => {
  it('passes -m <model>, writes scratchpad PNG to tmpDir/qinghe-cli-snap-<uuid>.png during call, and deletes it in finally on success', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-snap-ok-'));
    const cliBin = '/opt/homebrew/bin/gemini';
    let observedTempPath: string | null = null;
    let existedDuringExec = false;
    let receivedArgs: readonly string[] = [];

    try {
      const res = await runGeminiCliBridge(
        '请批改这道考研数学二积分演草纸。',
        {
          command: 'gemini',
          model: 'gemini-flash-latest',
          imageDataUrl: TINY_VALID_PNG_DATA_URL,
        },
        {
          platform: 'darwin',
          homeDir: '/Users/student',
          env: { PATH: '/usr/bin' },
          tmpDir,
          readLoginShellPath: () => null,
          readdirNames: () => [],
          pathExistsAsFile: (p) => p === cliBin,
          execCapture: async (_filePath, args) => {
            receivedArgs = args;
            const promptArg = args[args.length - 1] || '';
            const match = promptArg.match(/qinghe-cli-snap-[0-9a-f-]+\.png/i);
            if (match) {
              observedTempPath = path.join(tmpDir, match[0]);
              existedDuringExec = fs.existsSync(observedTempPath);
            }
            return {
              ok: true,
              code: 0,
              stdout: '步骤正确，最终得分 95/100。',
              stderr: '',
            };
          },
        }
      );

      expect(res.ok).toBe(true);
      expect(res.output).toContain('95/100');
      expect(res.resolvedPath).toBe(cliBin);
      expect(res.modelUsed).toBe('gemini-flash-latest');
      expect(receivedArgs[0]).toBe('-m');
      expect(receivedArgs[1]).toBe('gemini-flash-latest');
      expect(receivedArgs[2]).toBe('-p');
      expect(observedTempPath).toBeTruthy();
      expect(existedDuringExec).toBe(true);
      // Temp PNG MUST be unlinked in finally after completion
      expect(fs.existsSync(observedTempPath!)).toBe(false);
      expect(fs.readdirSync(tmpDir)).toHaveLength(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('ALWAYS cleans up temporary PNG in finally even when CLI execution throws or returns error', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-snap-err-'));
    const cliBin = '/opt/homebrew/bin/gemini';
    let observedTempPath: string | null = null;

    try {
      const throwRes = await runGeminiCliBridge(
        '识图异常清理测试',
        {
          command: 'gemini',
          imageDataUrl: TINY_VALID_PNG_DATA_URL,
        },
        {
          platform: 'darwin',
          homeDir: '/Users/student',
          env: { PATH: '/usr/bin' },
          tmpDir,
          readLoginShellPath: () => null,
          readdirNames: () => [],
          pathExistsAsFile: (p) => p === cliBin,
          execCapture: async (_filePath, args) => {
            const promptArg = args[args.length - 1] || '';
            const match = promptArg.match(/qinghe-cli-snap-[0-9a-f-]+\.png/i);
            if (match) {
              observedTempPath = path.join(tmpDir, match[0]);
              expect(fs.existsSync(observedTempPath)).toBe(true);
            }
            throw new Error('Simulated subprocess crash');
          },
        }
      );

      expect(throwRes.ok).toBe(false);
      expect(throwRes.error).toContain('Simulated subprocess crash');
      expect(observedTempPath).toBeTruthy();
      // Guaranteed cleanup in finally even on thrown exception!
      expect(fs.existsSync(observedTempPath!)).toBe(false);
      expect(fs.readdirSync(tmpDir)).toHaveLength(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects unsafe command injection and invalid model flags', async () => {
    const badCmd = await runGeminiCliBridge('hello', {
      command: 'gemini; rm -rf /',
    });
    expect(badCmd.ok).toBe(false);
    expect(badCmd.error).toContain('不合法');

    const badModel = await runGeminiCliBridge(
      'hello',
      {
        command: 'gemini',
        model: '--dangerous-flag',
      },
      {
        platform: 'darwin',
        homeDir: '/Users/student',
        env: { PATH: '/usr/bin' },
        readLoginShellPath: () => null,
        readdirNames: () => [],
        pathExistsAsFile: () => true,
      }
    );
    expect(badModel.ok).toBe(false);
    expect(badModel.error).toContain('不合法');
  });

  it('supports Windows absolute .cmd paths containing spaces, pipes prompt via stdin, and cleans up temp PNG on non-zero exit', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-snap-win-'));
    const winCliWithSpace =
      'C:\\Users\\Li Ming\\AppData\\Roaming\\npm\\gemini.cmd';
    let capturedStdin = '';
    let capturedArgs: readonly string[] = [];
    let usedWindowsShell = false;
    let observedTempPath: string | null = null;

    try {
      const res = await runGeminiCliBridge(
        'Win11 演草纸识图测试',
        {
          command: winCliWithSpace,
          model: 'gemini-pro-latest',
          imageDataUrl: TINY_VALID_PNG_DATA_URL,
        },
        {
          platform: 'win32',
          homeDir: 'C:\\Users\\Li Ming',
          env: {
            Path: 'C:\\Windows\\System32',
            APPDATA: 'C:\\Users\\Li Ming\\AppData\\Roaming',
            LOCALAPPDATA: 'C:\\Users\\Li Ming\\AppData\\Local',
            USERPROFILE: 'C:\\Users\\Li Ming',
          },
          tmpDir,
          readdirNames: () => [],
          pathExistsAsFile: (p) => p === winCliWithSpace,
          execCapture: async (filePath, args, opts) => {
            expect(filePath).toBe(winCliWithSpace);
            capturedArgs = args;
            capturedStdin = opts?.stdinText || '';
            usedWindowsShell = Boolean(opts?.useWindowsShell);
            const match = capturedStdin.match(/qinghe-cli-snap-[0-9a-f-]+\.png/i);
            if (match) {
              observedTempPath = path.join(tmpDir, match[0]);
              expect(fs.existsSync(observedTempPath)).toBe(true);
            }
            return {
              ok: false,
              code: 1,
              stdout: '',
              stderr: 'Simulated CLI non-zero exit',
            };
          },
        }
      );

      expect(res.ok).toBe(false);
      expect(usedWindowsShell).toBe(true);
      expect(capturedArgs).toEqual(['-m', 'gemini-pro-latest']);
      expect(capturedStdin).toContain('Win11 演草纸识图测试');
      expect(observedTempPath).toBeTruthy();
      expect(fs.existsSync(observedTempPath!)).toBe(false);
      expect(fs.readdirSync(tmpDir)).toHaveLength(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

// ============================================================================
// 6. Hybrid Image Routing (`geminiCliHybridImageViaApi`) in providers.ts
// ============================================================================

describe('geminiCliHybridImageViaApi hybrid routing in providers.ts', () => {
  it('routes text-only prompts to free local Gemini CLI while routing image prompts to configured Gemini API when enabled', async () => {
    const formal = createFreshFormalStudyState();
    const hybridConfig: AiConfig = {
      ...formal.aiConfig,
      provider: 'gemini_cli',
      geminiCliCommand: '/opt/homebrew/bin/gemini',
      geminiCliModel: 'gemini-flash-latest',
      geminiCliHybridImageViaApi: true,
      geminiApiKey: 'AIzaSyMockHybridVisionKey000000',
      geminiModel: 'gemini-flash-latest',
      enableMultimodalGrading: true,
    };

    expect(getConfiguredModelId(hybridConfig)).toBe(
      'gemini-cli (gemini-flash-latest)'
    );
    expect(shouldUseHybridGeminiApiForImage(hybridConfig, undefined)).toBe(false);
    expect(
      shouldUseHybridGeminiApiForImage(hybridConfig, TINY_VALID_PNG_DATA_URL)
    ).toBe(true);

    const cliSpy = vi
      .spyOn(desktopBridge, 'runGeminiCli')
      .mockResolvedValue({
        ok: true,
        output: 'CLI_TEXT_RESPONSE',
        modelUsed: 'gemini-flash-latest',
      });

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: 'API_VISION_RESPONSE' }] } },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // 1) Text-only request -> MUST stay on free local Gemini CLI (zero API calls)
    const textRes = await invokeConfiguredProvider(
      hybridConfig,
      '解释罗尔定理的条件'
    );
    expect(textRes.provider).toBe('gemini_cli');
    expect(textRes.text).toBe('CLI_TEXT_RESPONSE');
    expect(cliSpy).toHaveBeenCalledTimes(1);
    expect(cliSpy).toHaveBeenCalledWith('解释罗尔定理的条件', {
      command: '/opt/homebrew/bin/gemini',
      model: 'gemini-flash-latest',
    });
    expect(fetchMock).not.toHaveBeenCalled();

    // 2) Image request with hybrid ON + API Key present -> MUST route to Gemini API
    const imgRes = await invokeConfiguredProvider(
      hybridConfig,
      '批改演草纸积分步骤',
      TINY_VALID_PNG_DATA_URL
    );
    expect(imgRes.provider).toBe('gemini_api');
    expect(imgRes.text).toBe('API_VISION_RESPONSE');
    expect(imgRes.fallbackNote).toContain('混合识图路由');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cliSpy).toHaveBeenCalledTimes(1); // still 1 — CLI not called for image!

    // 3) Streaming image request with hybrid ON -> ALSO routes to Gemini API stream
    const streamChunks: string[] = [];
    const streamRes = await invokeConfiguredProviderStream(
      hybridConfig,
      '流式批改演草纸',
      { onChunk: (d) => streamChunks.push(d) },
      { imageDataUrl: TINY_VALID_PNG_DATA_URL }
    );
    expect(streamRes.provider).toBe('gemini_api');
    expect(streamRes.text).toBe('API_VISION_RESPONSE');
    expect(streamChunks.length).toBeGreaterThanOrEqual(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sends imageDataUrl to local Gemini CLI temp-PNG bridge when hybrid routing is OFF or no Gemini API Key is set', async () => {
    const formal = createFreshFormalStudyState();
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const cliSpy = vi
      .spyOn(desktopBridge, 'runGeminiCli')
      .mockResolvedValue({
        ok: true,
        output: 'CLI_IMAGE_ATTACH_RESPONSE',
      });

    // Case A: Hybrid explicitly OFF even with API Key set
    const hybridOffConfig: AiConfig = {
      ...formal.aiConfig,
      provider: 'gemini_cli',
      geminiCliCommand: 'gemini',
      geminiCliHybridImageViaApi: false,
      geminiApiKey: 'AIzaSyMockUnusedKey000000',
      enableMultimodalGrading: true,
    };
    expect(
      shouldUseHybridGeminiApiForImage(hybridOffConfig, TINY_VALID_PNG_DATA_URL)
    ).toBe(false);

    const resOff = await invokeConfiguredProvider(
      hybridOffConfig,
      '用本机 CLI 识图',
      TINY_VALID_PNG_DATA_URL
    );
    expect(resOff.provider).toBe('gemini_cli');
    expect(resOff.text).toBe('CLI_IMAGE_ATTACH_RESPONSE');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(cliSpy).toHaveBeenLastCalledWith('用本机 CLI 识图', {
      command: 'gemini',
      imageDataUrl: TINY_VALID_PNG_DATA_URL,
    });

    // Case B: Hybrid ON but no Gemini API Key configured
    const noKeyConfig: AiConfig = {
      ...formal.aiConfig,
      provider: 'gemini_cli',
      geminiCliCommand: 'gemini',
      geminiCliHybridImageViaApi: true,
      geminiApiKey: '',
      enableMultimodalGrading: true,
    };
    expect(
      shouldUseHybridGeminiApiForImage(noKeyConfig, TINY_VALID_PNG_DATA_URL)
    ).toBe(false);

    const resNoKey = await callGeminiCli(
      noKeyConfig,
      '无 Key 本机 CLI 识图',
      TINY_VALID_PNG_DATA_URL
    );
    expect(resNoKey.text).toBe('CLI_IMAGE_ATTACH_RESPONSE');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
