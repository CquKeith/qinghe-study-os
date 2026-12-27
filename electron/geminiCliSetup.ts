// ============================================================================
// 青禾学律 · QingHe StudyOS — Cross-Platform Gemini CLI Setup & Execution Engine
// Solves macOS GUI .app & Win11 missing PATH, provides whitelisted one-click
// install, safe terminal OAuth login, zero-secret-leak inspection, and
// temporary PNG scratchpad attachment with guaranteed finally cleanup.
// ============================================================================

import { execFile, execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  GeminiCliAuthSource,
  GeminiCliInspectResult,
  GeminiCliInstallResult,
  GeminiCliLoginResult,
  GeminiCliResult,
  GeminiCliRunOptions,
} from '../src/types/index';

export const ALLOWED_GEMINI_CLI_INSTALL_ARGS = [
  'install',
  '-g',
  '@google/gemini-cli',
] as const;

export const GEMINI_CLI_INSTALL_TIMEOUT_MS = 180_000;
export const GEMINI_CLI_RUN_TIMEOUT_MS = 60_000;
export const GEMINI_CLI_INSPECT_TIMEOUT_MS = 5_000;
export const GEMINI_CLI_LOGIN_SHELL_TIMEOUT_MS = 2_000;
export const GEMINI_CLI_MAX_INSTALL_LOG_CHARS = 12_000;
export const GEMINI_CLI_MAX_IMAGE_BYTES = 15 * 1024 * 1024;

const BARE_COMMAND_RE = /^[a-zA-Z0-9._-]+$/;
const SAFE_MODEL_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,119}$/;
const DANGEROUS_PATH_CHARS_RE = /[\x00-\x1f\x7f;&|`$<>{}[\]*?~"'!^%\r\n]/;
const IMAGE_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i;

let cachedLoginShellPath: { value: string | null; expiresAt: number } | null =
  null;
const LOGIN_SHELL_CACHE_TTL_MS = 60_000;

let installInFlight = false;

export interface BuildAugmentedPathDeps {
  readdirNames?: (dirPath: string) => string[];
  readLoginShellPath?: () => string | null;
}

export interface ExecCaptureResult {
  ok: boolean;
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut?: boolean;
  errorMessage?: string;
}

export interface ExecCaptureOptions {
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  maxBuffer?: number;
  stdinText?: string;
  useWindowsShell?: boolean;
}

export type ExecCaptureFn = (
  filePath: string,
  args: readonly string[],
  options?: ExecCaptureOptions
) => Promise<ExecCaptureResult>;

export interface InspectGeminiCliDeps extends BuildAugmentedPathDeps {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  homeDir?: string;
  pathExistsAsFile?: (candidate: string, requireExecutable: boolean) => boolean;
  statFileSize?: (filePath: string) => Promise<number | null>;
  execCapture?: ExecCaptureFn;
}

export interface InstallGeminiCliDeps extends InspectGeminiCliDeps {
  installTimeoutMs?: number;
  maxLogChars?: number;
  runInstallProcess?: (
    npmPath: string,
    args: readonly string[],
    options: {
      env: NodeJS.ProcessEnv;
      timeoutMs: number;
      useWindowsShell: boolean;
    }
  ) => Promise<ExecCaptureResult>;
}

export interface LaunchGeminiCliLoginDeps extends InspectGeminiCliDeps {
  spawnTerminal?: (
    command: string,
    args: readonly string[],
    options: { env: NodeJS.ProcessEnv; detached?: boolean }
  ) => Promise<{ ok: boolean; errorMessage?: string }>;
}

export interface RunGeminiCliDeps extends InspectGeminiCliDeps {
  tmpDir?: string;
  timeoutMs?: number;
  writeTempImage?: (filePath: string, buffer: Buffer) => Promise<void>;
  unlinkFile?: (filePath: string) => Promise<void>;
}

// ============================================================================
// Pure Semver & Escaping Utilities
// ============================================================================

function parseSemverTuple(rawName: string): [number, number, number] {
  const m = rawName.trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/i);
  if (!m) return [-1, -1, -1];
  return [
    Number.parseInt(m[1], 10) || 0,
    m[2] ? Number.parseInt(m[2], 10) || 0 : 0,
    m[3] ? Number.parseInt(m[3], 10) || 0 : 0,
  ];
}

function compareSemverDesc(a: string, b: string): number {
  const va = parseSemverTuple(a);
  const vb = parseSemverTuple(b);
  for (let i = 0; i < 3; i += 1) {
    if (vb[i] !== va[i]) return vb[i] - va[i];
  }
  return b.localeCompare(a);
}

function safeReaddirNames(dirPath: string): string[] {
  try {
    return fsSync.readdirSync(dirPath);
  } catch {
    return [];
  }
}

function getEnvCaseInsensitive(
  env: NodeJS.ProcessEnv,
  key: string
): string | undefined {
  if (typeof env[key] === 'string') return env[key];
  const target = key.toLowerCase();
  for (const [k, v] of Object.entries(env)) {
    if (k.toLowerCase() === target && typeof v === 'string') {
      return v;
    }
  }
  return undefined;
}

function normalizePathEntry(entry: string, isWin: boolean): string {
  let cleaned = entry.trim();
  if (!cleaned) return '';
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (!cleaned) return '';
  if (isWin) {
    if (/^[a-zA-Z]:[\\/]?$/.test(cleaned)) {
      return `${cleaned[0]}:\\`;
    }
    return cleaned.replace(/[\\/]+$/, '');
  }
  if (cleaned === '/') return '/';
  return cleaned.replace(/\/+$/, '');
}

function readDarwinLoginShellPathDefault(): string | null {
  const now = Date.now();
  if (cachedLoginShellPath && cachedLoginShellPath.expiresAt > now) {
    return cachedLoginShellPath.value;
  }

  let shellPath: string | null = null;
  try {
    const zshBin = fsSync.existsSync('/bin/zsh') ? '/bin/zsh' : 'zsh';
    const stdout = execFileSync(zshBin, ['-lc', 'printf %s "$PATH"'], {
      timeout: GEMINI_CLI_LOGIN_SHELL_TIMEOUT_MS,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 256 * 1024,
    });
    const trimmed = String(stdout ?? '').trim();
    shellPath = trimmed || null;
  } catch {
    shellPath = null;
  }

  cachedLoginShellPath = {
    value: shellPath,
    expiresAt: now + LOGIN_SHELL_CACHE_TTL_MS,
  };
  return shellPath;
}

export function resetGeminiCliSetupCacheForTests(): void {
  cachedLoginShellPath = null;
  installInFlight = false;
}

export function isSafeCommandOrPath(
  candidate: string,
  platform: NodeJS.Platform = process.platform
): boolean {
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (trimmed.startsWith('-')) return false;
  if (DANGEROUS_PATH_CHARS_RE.test(trimmed)) return false;

  const isWin = platform === 'win32';
  const isAbs = isWin
    ? /^[a-zA-Z]:[\\/]/.test(trimmed) || trimmed.startsWith('\\\\')
    : trimmed.startsWith('/');
  if (isAbs) {
    return !trimmed.includes('..');
  }
  return BARE_COMMAND_RE.test(trimmed);
}

function normalizeRequestedCommand(
  raw?: string,
  platform: NodeJS.Platform = process.platform
): string {
  const trimmed = String(raw ?? '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
  if (!trimmed) return 'gemini';
  const isAbs =
    platform === 'win32'
      ? /^[a-zA-Z]:[\\/]/.test(trimmed) || trimmed.startsWith('\\\\')
      : trimmed.startsWith('/');
  if (isAbs) {
    return trimmed;
  }
  return trimmed.split(/\s+/)[0] || 'gemini';
}

export function isSafeGeminiModelId(model: string): boolean {
  const trimmed = model.trim();
  return Boolean(trimmed && SAFE_MODEL_RE.test(trimmed));
}

export function escapePosixSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function escapeAppleScriptString(value: string): string {
  return value
    .replace(/[\r\n\0]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
}

export function escapePowerShellSingleQuote(value: string): string {
  return value.replace(/[\r\n\0]/g, ' ').replace(/'/g, "''");
}

export function encodePowerShellCommandUtf16Le(script: string): string {
  return Buffer.from(script, 'utf16le').toString('base64');
}

export function truncateAndSanitizeCliLog(
  rawLog: string,
  maxChars = GEMINI_CLI_MAX_INSTALL_LOG_CHARS
): string {
  const sanitized = String(rawLog ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/AIza[0-9A-Za-z_-]{8,}/g, 'AIza***')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***')
    .replace(/(GEMINI_API_KEY\s*=\s*)[^\s"']+/gi, '$1***')
    .trim();

  if (sanitized.length <= maxChars) return sanitized;
  const notice = '[日志过长已截断，仅保留最新输出]\n';
  const keepLen = Math.max(200, maxChars - notice.length);
  return `${notice}${sanitized.slice(sanitized.length - keepLen)}`;
}

// ============================================================================
// Cross-Platform Augmented PATH Builder (macOS GUI .app + Win11)
// ============================================================================

export function buildAugmentedPath(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  homeDir: string = os.homedir(),
  deps?: BuildAugmentedPathDeps
): string {
  const readdirNames = deps?.readdirNames ?? safeReaddirNames;
  const isWin = platform === 'win32';
  const delimiter = isWin ? ';' : ':';
  const existingPath = getEnvCaseInsensitive(env, 'PATH') || '';
  const ordered: string[] = [];
  const seen = new Set<string>();

  const pushEntry = (raw: string | undefined): void => {
    if (!raw) return;
    const normalized = normalizePathEntry(raw, isWin);
    if (!normalized) return;
    const key = isWin ? normalized.toLowerCase() : normalized;
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push(normalized);
  };

  const pushSplitPath = (rawPathStr: string | null | undefined): void => {
    if (!rawPathStr) return;
    for (const part of rawPathStr.split(delimiter)) {
      pushEntry(part);
    }
  };

  if (isWin) {
    const pWin = path.win32;
    const userProfile =
      getEnvCaseInsensitive(env, 'USERPROFILE') || homeDir || 'C:\\Users\\Default';
    const appData =
      getEnvCaseInsensitive(env, 'APPDATA') ||
      pWin.join(userProfile, 'AppData', 'Roaming');
    const localAppData =
      getEnvCaseInsensitive(env, 'LOCALAPPDATA') ||
      pWin.join(userProfile, 'AppData', 'Local');
    const nvmSymlink = getEnvCaseInsensitive(env, 'NVM_SYMLINK');
    const nvmHome = getEnvCaseInsensitive(env, 'NVM_HOME');

    // High-priority npm global & managed Node runtimes on Win11
    pushEntry(pWin.join(appData, 'npm'));
    pushEntry(pWin.join(userProfile, '.volta', 'bin'));
    pushEntry(pWin.join(userProfile, 'scoop', 'shims'));
    if (nvmSymlink) {
      pushEntry(nvmSymlink);
    }
    pushEntry(pWin.join(localAppData, 'Programs', 'nodejs'));
    pushEntry('C:\\Program Files\\nodejs');

    // Dynamic scan %LOCALAPPDATA%\nvm\* (and NVM_HOME if distinct), newest semver first
    const nvmRoots = [pWin.join(localAppData, 'nvm')];
    if (
      nvmHome &&
      nvmHome.toLowerCase() !== pWin.join(localAppData, 'nvm').toLowerCase()
    ) {
      nvmRoots.unshift(nvmHome);
    }
    for (const nvmRoot of nvmRoots) {
      const entries = [...readdirNames(nvmRoot)]
        .filter((name) => name && !name.startsWith('.'))
        .sort(compareSemverDesc);
      for (const name of entries) {
        pushEntry(pWin.join(nvmRoot, name));
      }
    }

    // Dynamic scan %USERPROFILE%\.fnm\* (direct entries + aliases/default + node-versions/*/installation)
    const fnmRoot = pWin.join(userProfile, '.fnm');
    pushEntry(pWin.join(fnmRoot, 'aliases', 'default'));
    const fnmEntries = [...readdirNames(fnmRoot)]
      .filter((name) => name && !name.startsWith('.'))
      .sort(compareSemverDesc);
    for (const name of fnmEntries) {
      pushEntry(pWin.join(fnmRoot, name));
    }
    const fnmNodeVersionsDir = pWin.join(fnmRoot, 'node-versions');
    const fnmVersions = [...readdirNames(fnmNodeVersionsDir)]
      .filter((name) => name && !name.startsWith('.'))
      .sort(compareSemverDesc);
    for (const ver of fnmVersions) {
      pushEntry(pWin.join(fnmNodeVersionsDir, ver, 'installation'));
    }

    pushSplitPath(existingPath);
    return ordered.join(';');
  }

  // POSIX (macOS / Linux)
  const pPosix = path.posix;
  const cleanHome = normalizePathEntry(homeDir || '', false);

  if (platform === 'darwin') {
    const loginShellPath = deps?.readLoginShellPath
      ? deps.readLoginShellPath()
      : readDarwinLoginShellPathDefault();
    pushSplitPath(loginShellPath);
  } else if (deps?.readLoginShellPath) {
    pushSplitPath(deps.readLoginShellPath());
  }

  if (cleanHome) {
    // Dynamic scan ~/.nvm/versions/node/*/bin sorted by semver descending
    const nvmVersionsDir = pPosix.join(cleanHome, '.nvm', 'versions', 'node');
    const nvmVersions = [...readdirNames(nvmVersionsDir)]
      .filter((name) => name && !name.startsWith('.'))
      .sort(compareSemverDesc);
    for (const ver of nvmVersions) {
      pushEntry(pPosix.join(nvmVersionsDir, ver, 'bin'));
    }

    pushEntry(pPosix.join(cleanHome, '.fnm', 'current', 'bin'));
    pushEntry(pPosix.join(cleanHome, '.volta', 'bin'));
    pushEntry(pPosix.join(cleanHome, '.npm-global', 'bin'));
    pushEntry(pPosix.join(cleanHome, '.local', 'bin'));
    pushEntry(pPosix.join(cleanHome, '.bun', 'bin'));
  }

  if (platform === 'darwin') {
    pushEntry('/opt/homebrew/bin');
    pushEntry('/opt/homebrew/sbin');
  }
  pushEntry('/usr/local/bin');
  pushSplitPath(existingPath);
  pushEntry('/usr/bin');
  pushEntry('/bin');
  pushEntry('/usr/sbin');
  pushEntry('/sbin');

  return ordered.join(':');
}

export function buildAugmentedEnv(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  homeDir: string = os.homedir(),
  deps?: BuildAugmentedPathDeps
): { env: NodeJS.ProcessEnv; augmentedPath: string } {
  const augmentedPath = buildAugmentedPath(platform, env, homeDir, deps);
  const nextEnv: NodeJS.ProcessEnv = { ...env };
  if (platform === 'win32') {
    // Replace any existing case-variant of PATH cleanly so Windows child processes see a single Path
    for (const key of Object.keys(nextEnv)) {
      if (key.toLowerCase() === 'path') {
        delete nextEnv[key];
      }
    }
    nextEnv.Path = augmentedPath;
    nextEnv.PATH = augmentedPath;
  } else {
    nextEnv.PATH = augmentedPath;
  }
  return { env: nextEnv, augmentedPath };
}

// ============================================================================
// Executable Resolution & Safe Process Runners
// ============================================================================

function defaultPathExistsAsFile(
  candidate: string,
  requireExecutable: boolean
): boolean {
  try {
    const stat = fsSync.statSync(candidate);
    if (!stat.isFile()) return false;
    if (requireExecutable) {
      fsSync.accessSync(candidate, fsSync.constants.X_OK);
    }
    return true;
  } catch {
    return false;
  }
}

export function resolveExecutableInAugmentedPath(
  command: string,
  augmentedPath: string,
  platform: NodeJS.Platform = process.platform,
  pathExistsAsFile: (
    candidate: string,
    requireExecutable: boolean
  ) => boolean = defaultPathExistsAsFile
): string | null {
  const trimmed = command.trim();
  if (!isSafeCommandOrPath(trimmed, platform)) {
    return null;
  }

  const isWin = platform === 'win32';
  const pathLib = isWin ? path.win32 : path.posix;
  const requireExec = !isWin;
  const isAbs = isWin
    ? /^[a-zA-Z]:[\\/]/.test(trimmed) || trimmed.startsWith('\\\\')
    : trimmed.startsWith('/');

  if (isAbs) {
    if (pathExistsAsFile(trimmed, requireExec)) {
      return trimmed;
    }
    if (isWin && !/\.(exe|cmd|bat)$/i.test(trimmed)) {
      for (const ext of ['.exe', '.cmd', '.bat']) {
        const withExt = `${trimmed}${ext}`;
        if (pathExistsAsFile(withExt, false)) {
          return withExt;
        }
      }
    }
    return null;
  }

  const dirs = augmentedPath
    .split(isWin ? ';' : ':')
    .map((d) => d.trim())
    .filter(Boolean);

  if (isWin) {
    const hasExt = /\.(exe|cmd|bat|com)$/i.test(trimmed);
    const suffixes = hasExt ? [''] : ['.exe', '.cmd', '.bat'];
    for (const dir of dirs) {
      for (const ext of suffixes) {
        const candidate = pathLib.join(dir, `${trimmed}${ext}`);
        if (pathExistsAsFile(candidate, false)) {
          return candidate;
        }
      }
    }
    return null;
  }

  for (const dir of dirs) {
    const candidate = pathLib.join(dir, trimmed);
    if (pathExistsAsFile(candidate, requireExec)) {
      return candidate;
    }
  }
  return null;
}

export function defaultExecCapture(
  filePath: string,
  args: readonly string[],
  options?: ExecCaptureOptions
): Promise<ExecCaptureResult> {
  const timeoutMs = options?.timeoutMs ?? GEMINI_CLI_RUN_TIMEOUT_MS;
  const maxBuffer = options?.maxBuffer ?? 4 * 1024 * 1024;
  const env = options?.env ?? process.env;
  const useWindowsShell = Boolean(options?.useWindowsShell);

  if (useWindowsShell || typeof options?.stdinText === 'string') {
    return new Promise<ExecCaptureResult>((resolve) => {
      const child = useWindowsShell
        ? (() => {
            const comSpec = env.ComSpec || process.env.ComSpec || 'cmd.exe';
            const cmdLineParts = [
              `"${filePath}"`,
              ...args.map((arg) =>
                /[\s()]/.test(arg) ? `"${arg}"` : arg
              ),
            ];
            const wrappedCommand = `"${cmdLineParts.join(' ')}"`;
            return spawn(comSpec, ['/d', '/s', '/c', wrappedCommand], {
              env,
              shell: false,
              windowsHide: true,
              windowsVerbatimArguments: true,
              stdio: ['pipe', 'pipe', 'pipe'],
            });
          })()
        : spawn(filePath, [...args], {
            env,
            shell: false,
            windowsHide: true,
            stdio: ['pipe', 'pipe', 'pipe'],
          });

      let stdout = '';
      let stderr = '';
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          child.kill();
        } catch {
          // Ignore kill failure
        }
        resolve({
          ok: false,
          code: null,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          timedOut: true,
          errorMessage: `命令执行超时（超过 ${Math.round(timeoutMs / 1000)} 秒）`,
        });
      }, timeoutMs);

      child.stdout?.setEncoding('utf8');
      child.stderr?.setEncoding('utf8');
      child.stdout?.on('data', (chunk: string) => {
        if (stdout.length < maxBuffer) {
          stdout += chunk;
        }
      });
      child.stderr?.on('data', (chunk: string) => {
        if (stderr.length < maxBuffer) {
          stderr += chunk;
        }
      });

      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          ok: false,
          code: null,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          errorMessage: err.message,
        });
      });

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          ok: code === 0,
          code,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          ...(code !== 0
            ? {
                errorMessage:
                  stderr.trim() || `进程退出码异常 (${code ?? 'unknown'})`,
              }
            : {}),
        });
      });

      if (typeof options?.stdinText === 'string') {
        child.stdin?.write(options.stdinText, 'utf8');
      }
      child.stdin?.end();
    });
  }

  return new Promise<ExecCaptureResult>((resolve) => {
    execFile(
      filePath,
      [...args],
      {
        env,
        timeout: timeoutMs,
        maxBuffer,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const out = String(stdout ?? '').trim();
        const errText = String(stderr ?? '').trim();
        if (error) {
          const killed = Boolean(
            (error as NodeJS.ErrnoException & { killed?: boolean }).killed
          );
          resolve({
            ok: false,
            code: typeof error.code === 'number' ? error.code : null,
            stdout: out,
            stderr: errText,
            timedOut: killed,
            errorMessage: killed
              ? `命令执行超时（超过 ${Math.round(timeoutMs / 1000)} 秒）`
              : errText || error.message,
          });
          return;
        }
        resolve({
          ok: true,
          code: 0,
          stdout: out,
          stderr: errText,
        });
      }
    );
  });
}

async function defaultStatFileSize(filePath: string): Promise<number | null> {
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) return null;
    return stat.size;
  } catch {
    return null;
  }
}

function extractShortVersion(raw: string): string | null {
  const line = raw
    .replace(/\r/g, '')
    .split('\n')
    .map((s) => s.trim())
    .find(Boolean);
  if (!line) return null;
  const semverMatch = line.match(/v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?/);
  return semverMatch ? semverMatch[0] : line.slice(0, 48);
}

// ============================================================================
// 1. Inspect Gemini CLI (Zero Plaintext Secret Leakage)
// ============================================================================

export async function inspectGeminiCli(
  command?: string,
  deps?: InspectGeminiCliDeps
): Promise<GeminiCliInspectResult> {
  const platform = deps?.platform ?? process.platform;
  const env = deps?.env ?? process.env;
  const homeDir = deps?.homeDir ?? os.homedir();
  const pathExistsAsFile = deps?.pathExistsAsFile ?? defaultPathExistsAsFile;
  const statFileSize = deps?.statFileSize ?? defaultStatFileSize;
  const execCapture = deps?.execCapture ?? defaultExecCapture;
  const isWin = platform === 'win32';
  const pathLib = isWin ? path.win32 : path.posix;

  const { env: augmentedEnv, augmentedPath } = buildAugmentedEnv(
    platform,
    env,
    homeDir,
    deps
  );

  const nodePath = resolveExecutableInAugmentedPath(
    'node',
    augmentedPath,
    platform,
    pathExistsAsFile
  );
  const npmPath = resolveExecutableInAugmentedPath(
    'npm',
    augmentedPath,
    platform,
    pathExistsAsFile
  );

  const requestedCmd = normalizeRequestedCommand(command, platform);
  let cliPath = resolveExecutableInAugmentedPath(
    requestedCmd,
    augmentedPath,
    platform,
    pathExistsAsFile
  );
  if (!cliPath && requestedCmd !== 'gemini') {
    cliPath = resolveExecutableInAugmentedPath(
      'gemini',
      augmentedPath,
      platform,
      pathExistsAsFile
    );
  }

  // Probe versions in parallel (never fails the inspection if a version call times out)
  const [nodeVersion, cliVersion] = await Promise.all([
    nodePath
      ? execCapture(nodePath, ['--version'], {
          env: augmentedEnv,
          timeoutMs: GEMINI_CLI_INSPECT_TIMEOUT_MS,
          useWindowsShell: isWin && /\.(cmd|bat)$/i.test(nodePath),
        })
          .then((res) =>
            res.ok ? extractShortVersion(res.stdout || res.stderr) : null
          )
          .catch(() => null)
      : Promise.resolve(null),
    cliPath
      ? execCapture(cliPath, ['--version'], {
          env: augmentedEnv,
          timeoutMs: GEMINI_CLI_INSPECT_TIMEOUT_MS,
          useWindowsShell: isWin && /\.(cmd|bat)$/i.test(cliPath),
        })
          .then((res) =>
            res.ok ? extractShortVersion(res.stdout || res.stderr) : null
          )
          .catch(() => null)
      : Promise.resolve(null),
  ]);

  // Presence-only auth probing — NEVER read file contents or return env values!
  const geminiDir = pathLib.join(homeDir, '.gemini');
  const [oauthCredsSize, googleAccountsSize, settingsSize] = await Promise.all([
    statFileSize(pathLib.join(geminiDir, 'oauth_creds.json')),
    statFileSize(pathLib.join(geminiDir, 'google_accounts.json')),
    statFileSize(pathLib.join(geminiDir, 'settings.json')),
  ]);

  const envApiKeyPresent = Boolean(
    getEnvCaseInsensitive(env, 'GEMINI_API_KEY')?.trim()
  );

  let authDetected = false;
  let authSource: GeminiCliAuthSource = 'none';

  if (typeof oauthCredsSize === 'number' && oauthCredsSize > 0) {
    authDetected = true;
    authSource = 'oauth_creds';
  } else if (typeof googleAccountsSize === 'number' && googleAccountsSize > 0) {
    authDetected = true;
    authSource = 'google_accounts';
  } else if (envApiKeyPresent) {
    authDetected = true;
    authSource = 'env_api_key';
  } else if (typeof settingsSize === 'number' && settingsSize > 0) {
    authDetected = true;
    authSource = 'settings';
  }

  return {
    nodeFound: Boolean(nodePath),
    nodePath,
    nodeVersion,
    npmFound: Boolean(npmPath),
    npmPath,
    cliFound: Boolean(cliPath),
    cliPath,
    cliVersion,
    authDetected,
    authSource,
    platform,
  };
}

// ============================================================================
// 2. Whitelisted One-Click Install (`npm install -g @google/gemini-cli`)
// ============================================================================

function buildNodeMissingGuidance(platform: NodeJS.Platform): string {
  if (platform === 'win32') {
    return '未检测到 Node.js / npm 环境。请打开 Windows 终端（PowerShell）运行：winget install OpenJS.NodeJS.LTS，或前往 https://nodejs.org 下载安装 LTS 版本后点击「重新检测」。';
  }
  if (platform === 'darwin') {
    return '未检测到 Node.js / npm 环境。请在终端运行 brew install node，或前往 https://nodejs.org 下载安装 macOS LTS 安装包后点击「重新检测」。';
  }
  return '未检测到 Node.js / npm 环境。请前往 https://nodejs.org 安装 Node.js LTS（包含 npm）后点击「重新检测」。';
}

export async function installGeminiCli(
  deps?: InstallGeminiCliDeps
): Promise<GeminiCliInstallResult> {
  if (installInFlight) {
    return {
      ok: false,
      code: 'already_running',
      message: '已有 Gemini CLI 安装任务正在进行中，请等待当前任务完成。',
      logs: '',
    };
  }

  installInFlight = true;
  try {
    const platform = deps?.platform ?? process.platform;
    const env = deps?.env ?? process.env;
    const homeDir = deps?.homeDir ?? os.homedir();
    const timeoutMs = deps?.installTimeoutMs ?? GEMINI_CLI_INSTALL_TIMEOUT_MS;
    const maxLogChars = deps?.maxLogChars ?? GEMINI_CLI_MAX_INSTALL_LOG_CHARS;
    const isWin = platform === 'win32';

    const initialInspect = await inspectGeminiCli('gemini', deps);
    if (!initialInspect.nodeFound || !initialInspect.npmFound || !initialInspect.npmPath) {
      return {
        ok: false,
        code: 'node_missing',
        message: buildNodeMissingGuidance(platform),
        logs: '',
        inspect: initialInspect,
      };
    }

    const { env: augmentedEnv } = buildAugmentedEnv(platform, env, homeDir, deps);
    const useWindowsShell = isWin && /\.(cmd|bat)$/i.test(initialInspect.npmPath);

    // Strictly whitelisted command & arguments — never accepts arbitrary package/command input
    const execResult = deps?.runInstallProcess
      ? await deps.runInstallProcess(
          initialInspect.npmPath,
          ALLOWED_GEMINI_CLI_INSTALL_ARGS,
          {
            env: augmentedEnv,
            timeoutMs,
            useWindowsShell,
          }
        )
      : await (deps?.execCapture ?? defaultExecCapture)(
          initialInspect.npmPath,
          ALLOWED_GEMINI_CLI_INSTALL_ARGS,
          {
            env: augmentedEnv,
            timeoutMs,
            maxBuffer: 8 * 1024 * 1024,
            useWindowsShell,
          }
        );

    const combinedLogs = truncateAndSanitizeCliLog(
      [execResult.stdout, execResult.stderr, execResult.errorMessage]
        .filter(Boolean)
        .join('\n'),
      maxLogChars
    );

    if (execResult.timedOut) {
      return {
        ok: false,
        code: 'timeout',
        message: `安装超时（超过 ${Math.round(timeoutMs / 1000)} 秒），请检查网络连接或 npm 镜像/代理后重试。`,
        logs: combinedLogs,
        inspect: initialInspect,
      };
    }

    if (!execResult.ok) {
      return {
        ok: false,
        code: 'install_failed',
        message:
          '安装 @google/gemini-cli 失败，请查看下方日志（如遇权限问题，macOS 可配置 npm 全局用户目录，Windows 请检查网络或代理）。',
        logs: combinedLogs,
        inspect: initialInspect,
      };
    }

    // Re-inspect automatically to discover and backfill the freshly installed binary path
    const postInspect = await inspectGeminiCli('gemini', deps);
    if (!postInspect.cliFound || !postInspect.cliPath) {
      return {
        ok: false,
        code: 'install_failed',
        message:
          'npm 安装命令已退出（code=0），但暂未扫描到 gemini 可执行路径。请点击「重新检测」或在高级选项中手动指定路径。',
        logs: combinedLogs,
        inspect: postInspect,
      };
    }

    return {
      ok: true,
      code: 'installed',
      message: `已完成 @google/gemini-cli 安装${
        postInspect.cliVersion ? `（${postInspect.cliVersion}）` : ''
      }，并自动回填路径：${postInspect.cliPath}`,
      logs: combinedLogs,
      inspect: postInspect,
    };
  } finally {
    installInFlight = false;
  }
}

// ============================================================================
// 3. Cross-Platform Safe Terminal Login Launcher
// ============================================================================

function defaultSpawnTerminal(
  command: string,
  args: readonly string[],
  options: { env: NodeJS.ProcessEnv; detached?: boolean }
): Promise<{ ok: boolean; errorMessage?: string }> {
  return new Promise((resolve) => {
    try {
      const child = spawn(command, [...args], {
        env: options.env,
        shell: false,
        detached: Boolean(options.detached),
        windowsHide: command.toLowerCase().includes('powershell'),
        stdio: 'ignore',
      });

      let settled = false;
      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, errorMessage: err.message });
      });

      if (options.detached) {
        child.unref();
        setTimeout(() => {
          if (settled) return;
          settled = true;
          resolve({ ok: true });
        }, 120);
      } else {
        child.on('close', (code) => {
          if (settled) return;
          settled = true;
          if (code === 0) {
            resolve({ ok: true });
          } else {
            resolve({
              ok: false,
              errorMessage: `终端启动命令返回退出码 ${code ?? 'unknown'}`,
            });
          }
        });
      }
    } catch (error) {
      resolve({
        ok: false,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  });
}

export async function launchGeminiCliLogin(
  command?: string,
  deps?: LaunchGeminiCliLoginDeps
): Promise<GeminiCliLoginResult> {
  const platform = deps?.platform ?? process.platform;
  const env = deps?.env ?? process.env;
  const homeDir = deps?.homeDir ?? os.homedir();
  const spawnTerminal = deps?.spawnTerminal ?? defaultSpawnTerminal;

  const inspected = await inspectGeminiCli(command, deps);
  if (!inspected.cliFound || !inspected.cliPath) {
    return {
      ok: false,
      message:
        '尚未检测到本机 Gemini CLI，请先点击第 ② 步「一键自动安装 Gemini CLI」后再进行 Google 登录。',
    };
  }

  const cliPath = inspected.cliPath;
  if (!isSafeCommandOrPath(cliPath, platform)) {
    return {
      ok: false,
      message: '检测到的 Gemini CLI 路径包含非法字符，已拦截唤起操作。',
    };
  }

  const { env: augmentedEnv } = buildAugmentedEnv(platform, env, homeDir, deps);

  if (platform === 'darwin') {
    const extraDirs = [
      inspected.nodePath ? path.posix.dirname(inspected.nodePath) : '',
      path.posix.dirname(cliPath),
    ].filter(Boolean);
    const pathPrefix =
      extraDirs.length > 0
        ? `export PATH=${escapePosixSingleQuote(extraDirs.join(':'))}:"$PATH"; `
        : '';
    const shellCmd = `${pathPrefix}${escapePosixSingleQuote(cliPath)}`;
    const asScript = `do script "${escapeAppleScriptString(shellCmd)}"`;
    const osascriptBin =
      deps?.spawnTerminal || fsSync.existsSync('/usr/bin/osascript')
        ? '/usr/bin/osascript'
        : 'osascript';

    const launched = await spawnTerminal(
      osascriptBin,
      [
        '-e',
        'tell application "Terminal"',
        '-e',
        'activate',
        '-e',
        asScript,
        '-e',
        'end tell',
      ],
      { env: augmentedEnv, detached: false }
    );

    if (!launched.ok) {
      return {
        ok: false,
        cliPath,
        message: `无法自动唤起 macOS 终端（${launched.errorMessage || '权限受限'}）。请手动打开「终端」运行 ${cliPath} 完成 Google 登录。`,
      };
    }

    return {
      ok: true,
      cliPath,
      message:
        '已唤起 macOS 终端运行 Gemini CLI，请在弹出窗口中选择「Login with Google」完成浏览器授权，随后点击「已完成登录，重新检测」。',
    };
  }

  if (platform === 'win32') {
    const extraDirs = [
      inspected.nodePath ? path.win32.dirname(inspected.nodePath) : '',
      path.win32.dirname(cliPath),
    ].filter(Boolean);
    const pathPrefix =
      extraDirs.length > 0
        ? `$env:PATH = '${escapePowerShellSingleQuote(extraDirs.join(';'))};' + $env:PATH; `
        : '';
    const psInnerScript = `${pathPrefix}& '${escapePowerShellSingleQuote(cliPath)}'`;
    const encodedCmd = encodePowerShellCommandUtf16Le(psInnerScript);

    const launched = await spawnTerminal(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-WindowStyle',
        'Hidden',
        '-Command',
        `Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoExit','-EncodedCommand','${encodedCmd}'`,
      ],
      { env: augmentedEnv, detached: false }
    );

    if (!launched.ok) {
      return {
        ok: false,
        cliPath,
        message: `无法自动唤起 Windows PowerShell（${launched.errorMessage || '系统拦截'}）。请手动打开 PowerShell 运行 "${cliPath}" 完成 Google 登录。`,
      };
    }

    return {
      ok: true,
      cliPath,
      message:
        '已唤起 Windows PowerShell 交互窗口运行 Gemini CLI，请在窗口中完成 Google 账号登录授权，随后点击「已完成登录，重新检测」。',
    };
  }

  // Linux fallback
  const launched = await spawnTerminal(
    'x-terminal-emulator',
    ['-e', cliPath],
    { env: augmentedEnv, detached: true }
  );
  if (!launched.ok) {
    return {
      ok: false,
      cliPath,
      message: `请在系统终端手动运行 ${cliPath} 完成 Google 登录授权，完成后点击「已完成登录，重新检测」。`,
    };
  }
  return {
    ok: true,
    cliPath,
    message:
      '已唤起系统终端运行 Gemini CLI，请完成 Google 账号登录后点击「已完成登录，重新检测」。',
  };
}

// ============================================================================
// 4. Upgraded Gemini CLI Bridge (Augmented PATH + `-m <model>` + Temp PNG Cleanup)
// ============================================================================

function decodeImageDataUrlToBuffer(imageDataUrl: string): Buffer {
  const trimmed = String(imageDataUrl ?? '').trim();
  const match = trimmed.match(IMAGE_DATA_URL_RE);
  if (!match) {
    throw new Error('图片数据格式不受支持，仅支持 PNG/JPEG/WEBP/GIF Base64 图像。');
  }
  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.byteLength === 0) {
    throw new Error('图片内容为空，无法保存临时识图附件。');
  }
  if (buffer.byteLength > GEMINI_CLI_MAX_IMAGE_BYTES) {
    throw new Error('图片体积超过 15 MB 安全上限，请压缩后再试。');
  }
  return buffer;
}

export async function runGeminiCliBridge(
  prompt: string,
  commandOrOptions?: string | GeminiCliRunOptions,
  deps?: RunGeminiCliDeps
): Promise<GeminiCliResult> {
  const cleanPrompt = String(prompt ?? '').trim();
  if (!cleanPrompt) {
    return { ok: false, error: 'Prompt 不能为空。' };
  }

  const opts: GeminiCliRunOptions =
    typeof commandOrOptions === 'string'
      ? { command: commandOrOptions }
      : commandOrOptions || {};

  const platform = deps?.platform ?? process.platform;
  const env = deps?.env ?? process.env;
  const homeDir = deps?.homeDir ?? os.homedir();
  const tmpDir = deps?.tmpDir ?? os.tmpdir();
  const timeoutMs = deps?.timeoutMs ?? GEMINI_CLI_RUN_TIMEOUT_MS;
  const pathExistsAsFile = deps?.pathExistsAsFile ?? defaultPathExistsAsFile;
  const execCapture = deps?.execCapture ?? defaultExecCapture;
  const writeTempImage =
    deps?.writeTempImage ??
    (async (filePath: string, buffer: Buffer) => {
      await fs.writeFile(filePath, buffer, { mode: 0o600 });
    });
  const unlinkFile =
    deps?.unlinkFile ??
    (async (filePath: string) => {
      await fs.unlink(filePath);
    });

  const requestedCmd = normalizeRequestedCommand(opts.command, platform);
  if (!isSafeCommandOrPath(requestedCmd, platform)) {
    return {
      ok: false,
      error: `不合法的 CLI 命令名或路径：${requestedCmd}`,
    };
  }

  const cleanModel = opts.model?.trim() || '';
  if (cleanModel && !isSafeGeminiModelId(cleanModel)) {
    return {
      ok: false,
      error: `不合法的 Gemini CLI 模型名称：${cleanModel}`,
    };
  }

  const { env: augmentedEnv, augmentedPath } = buildAugmentedEnv(
    platform,
    env,
    homeDir,
    deps
  );

  const resolvedPath = resolveExecutableInAugmentedPath(
    requestedCmd,
    augmentedPath,
    platform,
    pathExistsAsFile
  );

  if (!resolvedPath) {
    return {
      ok: false,
      error: `未在增强 PATH 中检测到「${requestedCmd}」命令。请前往「设置 → AI 与识图 → 本机 Gemini CLI」点击「一键自动安装 Gemini CLI」并完成 Google 登录。`,
    };
  }

  let tempImagePath: string | null = null;
  let effectivePrompt = cleanPrompt;

  try {
    if (opts.imageDataUrl && opts.imageDataUrl.trim()) {
      const imageBuffer = decodeImageDataUrlToBuffer(opts.imageDataUrl);
      const uniqueName = `qinghe-cli-snap-${crypto.randomUUID()}.png`;
      tempImagePath = path.join(tmpDir, uniqueName);
      await writeTempImage(tempImagePath, imageBuffer);
      effectivePrompt = `${cleanPrompt}\n\n[演草纸/题目图片附件：@${tempImagePath}（本地临时图片文件：${tempImagePath}），请读取该图片并结合文字要求完成精确识图与分步批改。]`;
    }

    const isWinBatch =
      platform === 'win32' && /\.(cmd|bat)$/i.test(resolvedPath);
    const modelArgs = cleanModel ? ['-m', cleanModel] : [];

    const execResult = isWinBatch
      ? // Pipe prompt through stdin on Windows .cmd/.bat to avoid cmd.exe quoting & length hazards
        await execCapture(resolvedPath, modelArgs, {
          env: augmentedEnv,
          timeoutMs,
          maxBuffer: 4 * 1024 * 1024,
          stdinText: effectivePrompt,
          useWindowsShell: true,
        })
      : await execCapture(resolvedPath, [...modelArgs, '-p', effectivePrompt], {
          env: augmentedEnv,
          timeoutMs,
          maxBuffer: 4 * 1024 * 1024,
          useWindowsShell: false,
        });

    if (!execResult.ok || !execResult.stdout) {
      const rawErr =
        execResult.stderr || execResult.errorMessage || 'Gemini CLI 未返回输出';
      const isAuthFailure =
        /not logged in|oauth|unauthenticated|credentials|login|GEMINI_API_KEY/i.test(
          rawErr
        );
      return {
        ok: false,
        output: execResult.stdout || undefined,
        resolvedPath,
        ...(cleanModel ? { modelUsed: cleanModel } : {}),
        error: execResult.timedOut
          ? `Gemini CLI 执行超时（超过 ${Math.round(timeoutMs / 1000)} 秒），已自动取消。`
          : isAuthFailure
            ? `Gemini CLI 尚未完成 Google 账号登录授权，请在设置页点击「一键打开终端完成 Google 登录」后再试。（${rawErr.slice(0, 160)}）`
            : rawErr,
      };
    }

    return {
      ok: true,
      output: execResult.stdout,
      resolvedPath,
      ...(cleanModel ? { modelUsed: cleanModel } : {}),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      resolvedPath,
      ...(cleanModel ? { modelUsed: cleanModel } : {}),
      error: message,
    };
  } finally {
    if (tempImagePath) {
      await unlinkFile(tempImagePath).catch(() => undefined);
    }
  }
}
