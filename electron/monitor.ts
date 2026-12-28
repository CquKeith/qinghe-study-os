import {
  execFile,
  spawn,
  type ChildProcessWithoutNullStreams,
} from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { BrowserWindow } from 'electron';
import {
  DEFAULT_STUDY_TITLE_WHITELIST as SHARED_STUDY_TITLE_WHITELIST,
  type ActiveWindowInfo,
  type EnforceFocusAction,
  type MonitorEventPayload,
  type SupervisionConfig,
  type WindowClassification,
} from '../src/types/index';

type ElectronRuntimeModule = typeof import('electron');

let cachedElectronRuntime: ElectronRuntimeModule | null | undefined;

function getElectronRuntime(): ElectronRuntimeModule | null {
  if (cachedElectronRuntime !== undefined) {
    return cachedElectronRuntime;
  }
  try {
    if (typeof require === 'function') {
      const mod = require('electron') as ElectronRuntimeModule | string;
      if (mod && typeof mod === 'object') {
        cachedElectronRuntime = mod;
        return mod;
      }
    }
  } catch {
    // Non-Electron runtime (e.g., Vitest unit tests)
  }
  cachedElectronRuntime = null;
  return null;
}

export const DEFAULT_STUDY_TITLE_WHITELIST: string[] = [
  ...SHARED_STUDY_TITLE_WHITELIST,
];

export interface RawActiveWindow {
  appName: string;
  windowTitle: string;
  pid?: number;
  bundleId?: string;
  url?: string;
  processPath?: string;
  timestamp: number;
}

interface WinAppRuleAlias {
  processes?: string[];
  titleKeywords?: string[];
}

export const HOSTS_START_MARKER = '# >>> QINGHE_STUDY_OS_BLOCK_START';
export const HOSTS_END_MARKER = '# <<< QINGHE_STUDY_OS_BLOCK_END';

const LEGACY_HOSTS_START_MARKER = '# >>> QINGHE-STUDY-OS-FOCUS-BLOCK-START >>>';
const LEGACY_HOSTS_END_MARKER = '# <<< QINGHE-STUDY-OS-FOCUS-BLOCK-END <<<';

const VALID_DOMAIN_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export const WIN32_DAEMON_POLL_INTERVAL_MS = 2000;
const DEFAULT_POLL_INTERVAL_MS = 3000;
const WIN32_DAEMON_BACKOFF_INITIAL_MS = 1000;
const WIN32_DAEMON_BACKOFF_MAX_MS = 15_000;
const WIN32_DAEMON_STALE_CACHE_MS = 6_000;

export const DEFAULT_WIN11_HOSTS_DOMAINS: string[] = [
  'bilibili.com',
  'douyin.com',
  'kuaishou.com',
  'weibo.com',
  'xiaohongshu.com',
  'zhihu.com',
  'tieba.baidu.com',
  'huya.com',
  'douyu.com',
  'store.steampowered.com',
];

const DOMAIN_KEYWORD_ALIASES: Record<string, string[]> = {
  'bilibili.com': ['bilibili', '哔哩哔哩', 'b站'],
  'douyin.com': ['douyin', '抖音'],
  'kuaishou.com': ['kuaishou', '快手'],
  'tiktok.com': ['tiktok'],
  'weibo.com': ['weibo', '微博'],
  'xiaohongshu.com': ['xiaohongshu', '小红书'],
  'youtube.com': ['youtube'],
  'iqiyi.com': ['iqiyi', '爱奇艺'],
  'youku.com': ['youku', '优酷'],
  'v.qq.com': ['腾讯视频', 'v.qq.com'],
  'huya.com': ['huya', '虎牙', '虎牙直播'],
  'douyu.com': ['douyu', '斗鱼', '斗鱼直播'],
  'twitch.tv': ['twitch'],
  'tieba.baidu.com': ['贴吧', '百度贴吧', 'tieba'],
  'nga.cn': ['nga'],
  'zhihu.com': ['知乎', 'zhihu'],
  'taobao.com': ['淘宝', 'taobao'],
  'jd.com': ['京东', 'jd.com'],
  '4399.com': ['4399'],
  'store.steampowered.com': ['steam', 'steamcommunity'],
  'channels.weixin.qq.com': ['视频号', '微信视频号', 'wechatchannels'],
};

// Cross-platform (Win11 + macOS) process, bundleId & window-title aliases for game & entertainment classification
const BILIBILI_ALIAS: WinAppRuleAlias = {
  processes: ['bilibili', 'bilibilidesktop', '哔哩哔哩', 'com.bilibili.bilibili'],
  titleKeywords: ['哔哩哔哩', 'bilibili', 'b站'],
};
const DOUYIN_ALIAS: WinAppRuleAlias = {
  processes: ['douyin', 'douyin_desktop', 'douyinlive', '抖音', 'com.bytedance.douyin'],
  titleKeywords: ['抖音', 'douyin'],
};
const KUAISHOU_ALIAS: WinAppRuleAlias = {
  processes: ['kuaishou', 'kwai', 'kuaishou_desktop', '快手'],
  titleKeywords: ['快手', 'kuaishou'],
};
const WEIBO_ALIAS: WinAppRuleAlias = {
  processes: ['weibo', '微博', 'com.sina.weibo'],
  titleKeywords: ['微博', 'weibo'],
};
const XIAOHONGSHU_ALIAS: WinAppRuleAlias = {
  processes: ['xiaohongshu', 'xhs', '小红书', 'com.xingin.discover'],
  titleKeywords: ['小红书', 'xiaohongshu'],
};
const ZHIHU_ALIAS: WinAppRuleAlias = {
  processes: ['zhihu', '知乎'],
  titleKeywords: ['知乎', 'zhihu'],
};
const TIEBA_ALIAS: WinAppRuleAlias = {
  processes: ['tieba'],
  titleKeywords: ['百度贴吧', '贴吧', 'tieba'],
};
const HUYA_ALIAS: WinAppRuleAlias = {
  processes: ['huya', 'huyaclient', 'hymini'],
  titleKeywords: ['虎牙直播', '虎牙', 'huya'],
};
const DOUYU_ALIAS: WinAppRuleAlias = {
  processes: ['douyu', 'douyuclient'],
  titleKeywords: ['斗鱼直播', '斗鱼', 'douyu'],
};
const YOUTUBE_ALIAS: WinAppRuleAlias = {
  processes: ['youtube', 'youtube music'],
  titleKeywords: ['youtube'],
};
const LEAGUE_ALIAS: WinAppRuleAlias = {
  processes: [
    'leagueclient',
    'leagueclientux',
    'leagueclientuxrender',
    'league of legends',
  ],
  titleKeywords: ['league of legends', '英雄联盟'],
};
const YUANSHEN_ALIAS: WinAppRuleAlias = {
  processes: [
    'yuanshen',
    'genshinimpact',
    'hyp',
    'starrail',
    'zenlesszonezero',
  ],
  titleKeywords: ['原神', 'genshin impact', '崩坏：星穹铁道'],
};
const WECHAT_CHANNELS_ALIAS: WinAppRuleAlias = {
  processes: ['wechatchannels'],
  titleKeywords: ['微信视频号', '视频号', 'wechat channels'],
};

const WIN11_APP_RULE_ALIASES: Record<string, WinAppRuleAlias> = {
  steam: {
    processes: [
      'steam',
      'steam_osx',
      'steamwebhelper',
      'gameoverlayui',
      'steamservice',
      'com.valvesoftware.steam',
    ],
    titleKeywords: ['steam'],
  },
  wegame: {
    processes: ['wegame', 'tgp_daemon', 'rail', 'wegame_launcher'],
    titleKeywords: ['wegame', '腾讯游戏'],
  },
  leagueclient: LEAGUE_ALIAS,
  '英雄联盟': LEAGUE_ALIAS,
  valorant: {
    processes: [
      'valorant',
      'valorant-win64-shipping',
      'riotclientux',
      'riotclientservices',
    ],
    titleKeywords: ['valorant', '无畏契约'],
  },
  yuanshen: YUANSHEN_ALIAS,
  '原神': YUANSHEN_ALIAS,
  bilibili: BILIBILI_ALIAS,
  '哔哩哔哩': BILIBILI_ALIAS,
  douyin: DOUYIN_ALIAS,
  '抖音': DOUYIN_ALIAS,
  kuaishou: KUAISHOU_ALIAS,
  '快手': KUAISHOU_ALIAS,
  weibo: WEIBO_ALIAS,
  '微博': WEIBO_ALIAS,
  xiaohongshu: XIAOHONGSHU_ALIAS,
  '小红书': XIAOHONGSHU_ALIAS,
  youtube: YOUTUBE_ALIAS,
  zhihu: ZHIHU_ALIAS,
  '知乎': ZHIHU_ALIAS,
  tieba: TIEBA_ALIAS,
  '贴吧': TIEBA_ALIAS,
  huya: HUYA_ALIAS,
  '虎牙': HUYA_ALIAS,
  douyu: DOUYU_ALIAS,
  '斗鱼': DOUYU_ALIAS,
  wechatchannels: WECHAT_CHANNELS_ALIAS,
  '微信视频号': WECHAT_CHANNELS_ALIAS,
};

// Strict system & self-process safety allowlist: NEVER minimize or kill these.
const PROTECTED_PROCESSES = new Set([
  'explorer',
  'system',
  'idle',
  'svchost',
  'csrss',
  'wininit',
  'winlogon',
  'lsass',
  'services',
  'smss',
  'dwm',
  'taskmgr',
  'taskhostw',
  'sihost',
  'ctfmon',
  'fontdrvhost',
  'searchhost',
  'shellexperiencehost',
  'startmenuexperiencehost',
  'applicationframehost',
  'runtimebroker',
  'conhost',
  'cmd',
  'powershell',
  'pwsh',
  'windowsterminal',
  'openconsole',
  'finder',
  'windowserver',
  'loginwindow',
  'dock',
  'systemuiserver',
  'controlcenter',
  'notificationcenter',
  'spotlight',
  'screencaptureui',
  'coreautha',
  'securityagent',
  'universalcontrol',
  'electron',
  'qinghe',
  'qinghe-study-os',
  'qinghe studyos',
  '青禾学律',
  '青禾学律 qinghe studyos',
]);

// Browsers & study tools that may hold active study tabs or unsaved notes:
// close_app MUST NEVER terminate them; safely degrade to minimize_app instead.
const NON_KILLABLE_BROWSER_OR_STUDY_PROCESSES = new Set([
  'chrome',
  'google chrome',
  'msedge',
  'microsoft edge',
  'firefox',
  'brave',
  'brave browser',
  'opera',
  'vivaldi',
  'arc',
  'safari',
  '360chrome',
  '360se',
  'qqbrowser',
  'quark',
  'sogouexplorer',
  'browser',
  'wechat',
  '微信',
  'qq',
  'dingtalk',
  'feishu',
  'lark',
  'wps',
  'wps office',
  'winword',
  'microsoft word',
  'excel',
  'microsoft excel',
  'powerpnt',
  'microsoft powerpoint',
  'acrobat',
  'foxitpdfreader',
  'preview',
  'notes',
  'books',
  'pages',
  'numbers',
  'keynote',
  'zotero',
  'obsidian',
  'notion',
  'anki',
  'onenote',
  'typora',
  'code',
  'visual studio code',
  'terminal',
  'iterm2',
  'node',
  'devenv',
  'idea64',
  'pycharm64',
]);

// Explicit standalone game & distraction clients eligible for hard close_app on Win11
const STANDALONE_TERMINATABLE_PROCESSES = new Set([
  'steam',
  'steamwebhelper',
  'gameoverlayui',
  'wegame',
  'tgp_daemon',
  'wegame_launcher',
  'leagueclient',
  'leagueclientux',
  'leagueclientuxrender',
  'league of legends',
  'valorant',
  'valorant-win64-shipping',
  'riotclientux',
  'yuanshen',
  'genshinimpact',
  'starrail',
  'zenlesszonezero',
  'hyp',
  'bilibilidesktop',
  'douyin',
  'douyin_desktop',
  'douyinlive',
  'kuaishou',
  'kuaishou_desktop',
  'huyaclient',
  'douyuclient',
  'epicgameslauncher',
  'battle.net',
  'cs2',
  'dota2',
  'tslgame',
  'pubg',
  'minecraft',
]);

// Strict standalone game launchers & game binaries: NEVER eligible for studyTitleWhitelist
// even if a lobby or window title happens to contain a study keyword (e.g. LeagueClient "高数战队").
const STANDALONE_GAME_BINARIES = new Set([
  'steam',
  'steam_osx',
  'steamwebhelper',
  'gameoverlayui',
  'steamservice',
  'com.valvesoftware.steam',
  'wegame',
  'tgp_daemon',
  'rail',
  'wegame_launcher',
  'leagueclient',
  'leagueclientux',
  'leagueclientuxrender',
  'league of legends',
  'valorant',
  'valorant-win64-shipping',
  'riotclientux',
  'riotclientservices',
  'yuanshen',
  'genshinimpact',
  'starrail',
  'zenlesszonezero',
  'hyp',
  'epicgameslauncher',
  'battle.net',
  'cs2',
  'dota2',
  'tslgame',
  'pubg',
  'minecraft',
]);

const STANDALONE_GAME_SUBSTRING_TOKENS = [
  'steam',
  'wegame',
  'leagueclient',
  'league of legends',
  'valorant',
  'riotclient',
  'yuanshen',
  'genshinimpact',
  'starrail',
  'zenlesszonezero',
  'epicgames',
  'battle.net',
  'tslgame',
  'minecraft',
  '英雄联盟',
  '原神',
  '无畏契约',
];

const GAME_ONLY_DOMAINS = new Set([
  'store.steampowered.com',
  'steamcommunity.com',
  'epicgames.com',
]);

function execFileAsync(
  file: string,
  args: string[],
  timeoutMs = 3000
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      {
        timeout: timeoutMs,
        maxBuffer: 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        if (error) {
          reject(error);
          return;
        }
        resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
      }
    );
  });
}

function encodePowerShellCommand(script: string): string {
  return Buffer.from(script, 'utf16le').toString('base64');
}

const WIN32_FOREGROUND_PS = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'SilentlyContinue'
if (-not ("QingHeWin32" -as [type])) {
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class QingHeWin32 {
  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
}
"@
}
$hwnd = [QingHeWin32]::GetForegroundWindow()
if ($hwnd -eq [IntPtr]::Zero) {
  Write-Output '{"appName":"","windowTitle":"","pid":0,"processPath":""}'
  exit 0
}
$len = [QingHeWin32]::GetWindowTextLength($hwnd)
$sb = New-Object System.Text.StringBuilder ([Math]::Max($len + 2, 256))
[void][QingHeWin32]::GetWindowText($hwnd, $sb, $sb.Capacity)
$title = $sb.ToString()
[uint32]$procId = 0
[void][QingHeWin32]::GetWindowThreadProcessId($hwnd, [ref]$procId)
$appName = ''
$procPath = ''
if ($procId -gt 0) {
  $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
  if ($proc) {
    $appName = $proc.ProcessName
    try { $procPath = $proc.MainModule.FileName } catch { $procPath = '' }
  }
}
$obj = [PSCustomObject]@{
  appName = $appName
  windowTitle = $title
  pid = [int]$procId
  processPath = $procPath
}
$obj | ConvertTo-Json -Compress
`.trim();

const WIN32_FOREGROUND_ENCODED = encodePowerShellCommand(WIN32_FOREGROUND_PS);

// Long-lived low-CPU Windows 11 foreground monitor daemon: compiles Win32 P/Invoke ONCE
// and streams single-line UTF-8 JSON `{ pid, processName, title, processPath }` every 2000ms.
export const WIN32_PERSISTENT_MONITOR_PS = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'SilentlyContinue'
if (-not ("QingHeWin32Daemon" -as [type])) {
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class QingHeWin32Daemon {
  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
}
"@
}
while ($true) {
  try {
    $hwnd = [QingHeWin32Daemon]::GetForegroundWindow()
    $title = ''
    $processName = ''
    $procPath = ''
    [uint32]$procId = 0
    if ($hwnd -ne [IntPtr]::Zero) {
      $len = [QingHeWin32Daemon]::GetWindowTextLength($hwnd)
      $sb = New-Object System.Text.StringBuilder ([Math]::Max($len + 2, 256))
      [void][QingHeWin32Daemon]::GetWindowText($hwnd, $sb, $sb.Capacity)
      $title = $sb.ToString()
      [void][QingHeWin32Daemon]::GetWindowThreadProcessId($hwnd, [ref]$procId)
      if ($procId -gt 0) {
        $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
        if ($proc) {
          $processName = $proc.ProcessName
          try { $procPath = $proc.MainModule.FileName } catch { $procPath = '' }
        }
      }
    }
    $json = [PSCustomObject]@{
      pid = [int]$procId
      processName = $processName
      title = $title
      processPath = $procPath
    } | ConvertTo-Json -Compress
    [Console]::WriteLine($json)
    [Console]::Out.Flush()
  } catch [System.IO.IOException] {
    break
  } catch {
    # Ignore transient Win32 window query errors and keep daemon alive
  }
  Start-Sleep -Milliseconds 2000
}
`.trim();

const WIN32_PERSISTENT_MONITOR_ENCODED = encodePowerShellCommand(
  WIN32_PERSISTENT_MONITOR_PS
);

// Use -EncodedCommand (UTF-16LE Base64) rather than "-Command -" stdin piping,
// because Windows PowerShell 5.1 exits prematurely when multi-line @"..."@ here-strings
// are piped over stdin with EOF.
const WIN32_DAEMON_SPAWN_ARGS = [
  '-NoProfile',
  '-NonInteractive',
  '-WindowStyle',
  'Hidden',
  '-ExecutionPolicy',
  'Bypass',
  '-EncodedCommand',
  WIN32_PERSISTENT_MONITOR_ENCODED,
];

export function parseWin32MonitorJsonLine(
  rawLine: string,
  now = Date.now()
): RawActiveWindow | null {
  const cleaned = rawLine.replace(/^\uFEFF/, '').trim();
  if (!cleaned || !cleaned.startsWith('{')) return null;
  let parsed: {
    pid?: number;
    processName?: string;
    title?: string;
    appName?: string;
    windowTitle?: string;
    processPath?: string;
  };
  try {
    parsed = JSON.parse(cleaned) as typeof parsed;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;

  const appName = String(parsed.processName ?? parsed.appName ?? '').trim();
  const windowTitle = String(parsed.title ?? parsed.windowTitle ?? '').trim();
  if (!appName && !windowTitle) return null;

  const pid =
    typeof parsed.pid === 'number' && Number.isFinite(parsed.pid) && parsed.pid > 0
      ? Math.floor(parsed.pid)
      : undefined;
  const processPath =
    typeof parsed.processPath === 'string' && parsed.processPath.trim()
      ? parsed.processPath.trim()
      : undefined;

  return {
    appName: appName || 'Unknown',
    windowTitle,
    pid,
    processPath,
    timestamp: now,
  };
}

class Win32PersistentMonitorDaemon {
  private child: ChildProcessWithoutNullStreams | null = null;
  private running = false;
  private stdoutBuffer = '';
  private latestWindow: RawActiveWindow | null = null;
  private lastSampleAt = 0;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private restartAttempt = 0;
  private onSample: ((raw: RawActiveWindow | null) => void) | null = null;
  private onError: ((message: string) => void) | null = null;
  private exitHookBound = false;

  public start(
    onSample: (raw: RawActiveWindow | null) => void,
    onError: (message: string) => void
  ): void {
    this.onSample = onSample;
    this.onError = onError;
    if (process.platform !== 'win32') return;

    this.running = true;
    this.bindProcessExitHook();

    if (!this.child && !this.restartTimer) {
      this.spawnDaemon();
    }
  }

  public stop(): void {
    this.running = false;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    this.killChild();
    this.stdoutBuffer = '';
    this.latestWindow = null;
    this.lastSampleAt = 0;
    this.restartAttempt = 0;
  }

  public isRunning(): boolean {
    return this.running && this.child !== null && !this.child.killed;
  }

  public getFreshCachedWindow(
    maxAgeMs = WIN32_DAEMON_STALE_CACHE_MS
  ): RawActiveWindow | null {
    if (!this.latestWindow) return null;
    if (Date.now() - this.lastSampleAt > maxAgeMs) return null;
    return { ...this.latestWindow };
  }

  private bindProcessExitHook(): void {
    if (this.exitHookBound) return;
    this.exitHookBound = true;
    process.once('exit', () => {
      this.killChild();
    });
  }

  private spawnDaemon(): void {
    if (!this.running || process.platform !== 'win32') return;

    let child: ChildProcessWithoutNullStreams;
    try {
      child = spawn('powershell.exe', WIN32_DAEMON_SPAWN_ARGS, {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.onError?.(message);
      this.scheduleRestart();
      return;
    }

    this.child = child;
    this.stdoutBuffer = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (chunk: string) => {
      if (this.child !== child || !this.running) return;
      this.handleStdoutChunk(chunk);
    });

    child.stderr.on('data', () => {
      // Non-fatal PowerShell stderr lines are ignored to avoid disrupting polling
    });

    child.on('error', (error) => {
      if (this.child === child) {
        this.child = null;
      }
      this.onError?.(error.message);
      if (this.running) {
        this.scheduleRestart();
      }
    });

    child.on('exit', () => {
      if (this.child === child) {
        this.child = null;
      }
      if (this.running) {
        this.scheduleRestart();
      }
    });

    try {
      child.stdin.end();
    } catch {
      // Ignore stdin close error; script is delivered via -EncodedCommand
    }
  }

  private handleStdoutChunk(chunk: string): void {
    this.stdoutBuffer += chunk;
    if (this.stdoutBuffer.length > 65_536) {
      this.stdoutBuffer = this.stdoutBuffer.slice(-16_384);
    }

    const lines = this.stdoutBuffer.split(/\r?\n/);
    this.stdoutBuffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.replace(/^\uFEFF/, '').trim();
      if (!trimmed || !trimmed.startsWith('{')) continue;

      const now = Date.now();
      const parsed = parseWin32MonitorJsonLine(trimmed, now);
      this.lastSampleAt = now;
      this.restartAttempt = 0;
      this.latestWindow = parsed;
      this.onSample?.(parsed);
    }
  }

  private scheduleRestart(): void {
    if (!this.running || this.restartTimer) return;
    const delayMs = Math.min(
      WIN32_DAEMON_BACKOFF_MAX_MS,
      WIN32_DAEMON_BACKOFF_INITIAL_MS * Math.pow(2, Math.min(this.restartAttempt, 4))
    );
    this.restartAttempt += 1;
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      this.spawnDaemon();
    }, delayMs);
  }

  private killChild(): void {
    const active = this.child;
    this.child = null;
    if (!active) return;
    try {
      active.removeAllListeners('exit');
      active.removeAllListeners('error');
      active.stdin.destroy();
      active.stdout.destroy();
      active.stderr.destroy();
      active.kill();
    } catch {
      // Ignore cleanup errors on already exited child process
    }
  }
}

const DARWIN_FOREGROUND_APPLESCRIPT = `
set appName to ""
set bundleId to ""
set procPid to 0
set winTitle to ""
tell application "System Events"
  set frontProc to first application process whose frontmost is true
  try
    set appName to name of frontProc
  end try
  try
    set bundleId to bundle identifier of frontProc
  end try
  try
    set procPid to unix id of frontProc
  end try
  try
    if (count of windows of frontProc) > 0 then
      set winTitle to name of front window of frontProc
    end if
  on error
    set winTitle to ""
  end try
end tell
return appName & linefeed & bundleId & linefeed & (procPid as string) & linefeed & winTitle
`.trim();

function buildDarwinBrowserTabScript(browserAppName: string): string {
  if (browserAppName === 'Safari') {
    return `
set tabTitle to ""
set tabUrl to ""
try
  tell application "Safari"
    if (count of windows) > 0 then
      try
        set tabTitle to name of current tab of front window
      end try
      try
        set tabUrl to URL of current tab of front window
      end try
    end if
  end tell
end try
return tabTitle & linefeed & tabUrl
`.trim();
  }

  // Chromium-family & Arc share active tab title/URL AppleScript dictionary
  return `
set tabTitle to ""
set tabUrl to ""
try
  tell application "${browserAppName}"
    if (count of windows) > 0 then
      try
        set tabTitle to title of active tab of front window
      end try
      try
        set tabUrl to URL of active tab of front window
      end try
    end if
  end tell
end try
return tabTitle & linefeed & tabUrl
`.trim();
}

function resolveDarwinSupportedBrowser(
  appName: string,
  bundleId?: string
): string | null {
  const lowerName = appName.trim().toLowerCase();
  const lowerBundle = (bundleId ?? '').trim().toLowerCase();

  if (lowerName === 'google chrome' || lowerBundle === 'com.google.chrome') {
    return 'Google Chrome';
  }
  if (lowerName === 'safari' || lowerBundle === 'com.apple.safari') {
    return 'Safari';
  }
  if (lowerName === 'arc' || lowerBundle === 'company.thebrowser.browser') {
    return 'Arc';
  }
  if (lowerName === 'microsoft edge' || lowerBundle === 'com.microsoft.edgemac') {
    return 'Microsoft Edge';
  }
  if (lowerName === 'brave browser' || lowerBundle === 'com.brave.browser') {
    return 'Brave Browser';
  }
  return null;
}

async function queryDarwinActiveBrowserTab(
  appName: string,
  bundleId?: string
): Promise<{ title: string; url: string } | null> {
  const supportedBrowser = resolveDarwinSupportedBrowser(appName, bundleId);
  if (!supportedBrowser) return null;

  try {
    const script = buildDarwinBrowserTabScript(supportedBrowser);
    const { stdout } = await execFileAsync('osascript', ['-e', script], 1200);
    const lines = stdout.replace(/\r/g, '').split('\n');
    const title = (lines[0] ?? '').trim();
    const url = (lines[1] ?? '').trim();
    if (!title && !url) return null;
    return { title, url };
  } catch {
    // Never fail or spam errors if macOS Automation permission is not granted yet
    return null;
  }
}

export async function queryRawActiveWindow(): Promise<RawActiveWindow | null> {
  const now = Date.now();

  if (process.platform === 'win32') {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-EncodedCommand',
        WIN32_FOREGROUND_ENCODED,
      ],
      3500
    );
    return parseWin32MonitorJsonLine(stdout, now);
  }

  if (process.platform === 'darwin') {
    const { stdout } = await execFileAsync(
      'osascript',
      ['-e', DARWIN_FOREGROUND_APPLESCRIPT],
      2500
    );
    const lines = stdout.replace(/\r/g, '').split('\n');
    const appName = (lines[0] ?? '').trim();
    const bundleId = (lines[1] ?? '').trim() || undefined;
    const pidParsed = Number.parseInt((lines[2] ?? '').trim(), 10);
    let windowTitle = lines.slice(3).join(' ').trim();
    let url: string | undefined;

    if (appName) {
      const browserTab = await queryDarwinActiveBrowserTab(appName, bundleId);
      if (browserTab) {
        if (browserTab.url) {
          url = browserTab.url;
        }
        if (browserTab.title) {
          if (!windowTitle) {
            windowTitle = browserTab.title;
          } else if (
            !windowTitle.toLowerCase().includes(browserTab.title.toLowerCase())
          ) {
            windowTitle = `${browserTab.title} — ${windowTitle}`;
          }
        }
      }
    }

    if (!appName && !windowTitle) return null;
    return {
      appName: appName || 'Unknown',
      windowTitle,
      bundleId,
      url,
      pid: Number.isFinite(pidParsed) && pidParsed > 0 ? pidParsed : undefined,
      timestamp: now,
    };
  }

  return null;
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeProcessName(appName?: string): string {
  return normalizeToken(appName ?? '').replace(/\.exe$/i, '');
}

function isSelfPid(pid?: number): boolean {
  return (
    typeof pid === 'number' &&
    (pid <= 4 || pid === process.pid || pid === process.ppid)
  );
}

function isSelfWindow(raw: RawActiveWindow): boolean {
  if (typeof raw.pid === 'number' && raw.pid === process.pid) {
    return true;
  }

  const haystack = [
    raw.appName,
    raw.windowTitle,
    raw.bundleId ?? '',
    raw.processPath ?? '',
  ]
    .join(' ')
    .toLowerCase();

  return (
    haystack.includes('qinghe') ||
    haystack.includes('青禾学律') ||
    haystack.includes('com.qinghe.studyos')
  );
}

function getDomainMatchTokens(domainEntry: string): string[] {
  const clean = normalizeToken(domainEntry)
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];
  if (!clean) return [];

  const tokens = new Set<string>([clean]);
  const rootLabel = clean.split('.')[0];
  if (rootLabel && rootLabel.length >= 3) {
    tokens.add(rootLabel);
  }
  const aliases = DOMAIN_KEYWORD_ALIASES[clean];
  if (aliases) {
    for (const alias of aliases) {
      tokens.add(alias.toLowerCase());
    }
  }
  return Array.from(tokens);
}

function matchesAppRule(
  appRule: string,
  appNameBase: string,
  titleLower: string,
  pathLower: string,
  bundleLower: string
): boolean {
  const rule = normalizeToken(appRule);
  if (!rule) return false;
  const ruleBase = rule.replace(/\.exe$/i, '');

  // Special handling for WeChat Channels (微信视频号): runs inside WeChatAppEx / WeChat
  // so only match when title explicitly indicates Video Channels / Live / Mini-Game, never normal chat.
  if (ruleBase === 'wechatchannels' || ruleBase === '微信视频号' || ruleBase === '视频号') {
    const isWeChatHost =
      appNameBase === 'wechatappex' ||
      appNameBase === 'wechat' ||
      appNameBase === '微信' ||
      bundleLower.includes('xinwechat');
    const channelTitleHit =
      titleLower.includes('视频号') ||
      titleLower.includes('wechat channels') ||
      (isWeChatHost &&
        (titleLower.includes('直播') ||
          titleLower.includes('channels') ||
          titleLower.includes('小游戏')));
    return appNameBase === 'wechatchannels' || channelTitleHit;
  }

  if (
    appNameBase === rule ||
    appNameBase === ruleBase ||
    appNameBase.includes(ruleBase) ||
    pathLower.includes(ruleBase) ||
    bundleLower.includes(ruleBase) ||
    (ruleBase.length >= 3 && titleLower.includes(ruleBase))
  ) {
    return true;
  }

  const alias = WIN11_APP_RULE_ALIASES[ruleBase];
  if (!alias) return false;

  if (alias.processes) {
    for (const procToken of alias.processes) {
      if (
        appNameBase === procToken ||
        appNameBase.includes(procToken) ||
        pathLower.includes(procToken) ||
        bundleLower.includes(procToken)
      ) {
        return true;
      }
    }
  }

  if (alias.titleKeywords) {
    for (const kw of alias.titleKeywords) {
      if (kw && titleLower.includes(kw)) {
        return true;
      }
    }
  }

  return false;
}

function isStandaloneBannedGameBinary(
  appNameBase: string,
  pathLower: string,
  bundleLower: string
): boolean {
  if (appNameBase && STANDALONE_GAME_BINARIES.has(appNameBase)) {
    return true;
  }

  const pathBase = pathLower
    ? (pathLower.split(/[\\/]/).pop() ?? '').replace(/\.exe$/i, '')
    : '';
  if (pathBase && STANDALONE_GAME_BINARIES.has(pathBase)) {
    return true;
  }

  for (const token of STANDALONE_GAME_SUBSTRING_TOKENS) {
    if (
      (appNameBase && appNameBase.includes(token)) ||
      (bundleLower && bundleLower.includes(token)) ||
      (pathBase && pathBase.includes(token))
    ) {
      return true;
    }
  }

  return false;
}

export function findMatchedStudyTitleKeyword(
  windowTitle: string,
  studyTitleWhitelist?: string[]
): string | undefined {
  const titleLower = normalizeToken(windowTitle);
  if (!titleLower) return undefined;

  const keywords = Array.isArray(studyTitleWhitelist)
    ? studyTitleWhitelist
    : DEFAULT_STUDY_TITLE_WHITELIST;

  let bestKeyword: string | undefined;
  let bestIndex = Number.POSITIVE_INFINITY;
  let bestLength = -1;

  for (const rawKw of keywords) {
    const trimmed = rawKw.trim();
    if (!trimmed) continue;
    const kwLower = trimmed.toLowerCase();
    const idx = titleLower.indexOf(kwLower);
    if (idx === -1) continue;
    if (idx < bestIndex || (idx === bestIndex && kwLower.length > bestLength)) {
      bestIndex = idx;
      bestLength = kwLower.length;
      bestKeyword = trimmed;
    }
  }

  return bestKeyword;
}

export function classifyActiveWindow(
  raw: RawActiveWindow,
  config: SupervisionConfig | null
): ActiveWindowInfo {
  if (isSelfWindow(raw)) {
    return {
      ...raw,
      classification: 'whitelist',
      matchedRule: 'self:qinghe',
    };
  }

  if (!config) {
    return {
      ...raw,
      classification: 'neutral',
    };
  }

  const appNameBase = normalizeProcessName(raw.appName);
  const titleLower = normalizeToken(raw.windowTitle);
  const urlLower = normalizeToken(raw.url ?? '');
  const pathLower = normalizeToken(raw.processPath ?? '');
  const bundleLower = normalizeToken(raw.bundleId ?? '');
  const titleAndUrl = `${titleLower} ${urlLower}`;
  const standaloneGameBinary = isStandaloneBannedGameBinary(
    appNameBase,
    pathLower,
    bundleLower
  );
  const matchedStudyKeyword = standaloneGameBinary
    ? undefined
    : findMatchedStudyTitleKeyword(raw.windowTitle, config.studyTitleWhitelist);

  // 0. Standalone banned game binaries (Steam/LeagueClient/Valorant/YuanShen/WeGame, etc.)
  // MUST remain strictly blacklist even if the window title happens to mention a study keyword.
  if (standaloneGameBinary) {
    for (const appRule of config.blacklistApps ?? []) {
      if (matchesAppRule(appRule, appNameBase, titleAndUrl, pathLower, bundleLower)) {
        return {
          ...raw,
          classification: 'blacklist',
          matchedRule: `app:${appRule}`,
          reason: `独立游戏进程严格拦截（${appRule}）`,
        };
      }
    }
    return {
      ...raw,
      classification: 'blacklist',
      matchedRule: `game:${appNameBase || raw.appName}`,
      reason: `独立游戏进程严格拦截（${raw.appName}）`,
    };
  }

  // 1. Check blacklisted domains first (catches Bilibili/YouTube/Zhihu/Douyin/Kuaishou/Tieba inside browsers).
  // Before marking a browser/video window as blacklist, check config.studyTitleWhitelist.
  for (const domain of config.blacklistDomains ?? []) {
    const cleanDomain = normalizeToken(domain)
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];
    const tokens = getDomainMatchTokens(domain);
    for (const token of tokens) {
      if (token && titleAndUrl.includes(token)) {
        if (matchedStudyKeyword && !GAME_ONLY_DOMAINS.has(cleanDomain)) {
          return {
            ...raw,
            classification: 'whitelist',
            matchedRule: `study_title:${matchedStudyKeyword}`,
            matchedStudyKeyword,
            reason: `网课白名单放行（命中「${matchedStudyKeyword}」）`,
          };
        }
        return {
          ...raw,
          classification: 'blacklist',
          matchedRule: `domain:${domain}`,
          reason: `命中分心站点规则（${domain}）`,
        };
      }
    }
  }

  // 2. Check blacklisted entertainment applications (e.g. Bilibili Desktop, Zhihu, YouTube, Douyin).
  // Non-game video/knowledge clients also honor studyTitleWhitelist when windowTitle matches.
  for (const appRule of config.blacklistApps ?? []) {
    if (matchesAppRule(appRule, appNameBase, titleAndUrl, pathLower, bundleLower)) {
      if (matchedStudyKeyword) {
        return {
          ...raw,
          classification: 'whitelist',
          matchedRule: `study_title:${matchedStudyKeyword}`,
          matchedStudyKeyword,
          reason: `网课白名单放行（命中「${matchedStudyKeyword}」）`,
        };
      }
      return {
        ...raw,
        classification: 'blacklist',
        matchedRule: `app:${appRule}`,
        reason: `命中分心应用规则（${appRule}）`,
      };
    }
  }

  // 3. Check whitelisted study applications
  for (const whiteRule of config.whitelistApps ?? []) {
    const rule = normalizeToken(whiteRule);
    if (!rule) continue;
    const ruleBase = rule.replace(/\.exe$/i, '');
    if (
      appNameBase === rule ||
      appNameBase === ruleBase ||
      appNameBase.includes(ruleBase) ||
      pathLower.includes(ruleBase) ||
      bundleLower.includes(ruleBase)
    ) {
      return {
        ...raw,
        classification: 'whitelist',
        matchedRule: `whitelist:${whiteRule}`,
      };
    }
  }

  // 4. Non-blacklisted browser/video player windows matching studyTitleWhitelist
  if (matchedStudyKeyword) {
    return {
      ...raw,
      classification: 'whitelist',
      matchedRule: `study_title:${matchedStudyKeyword}`,
      matchedStudyKeyword,
      reason: `网课白名单放行（命中「${matchedStudyKeyword}」）`,
    };
  }

  // 5. Win11 Anti-Distraction Guard 2.0: Whitelist-Only Mode during focus.
  // Any window that is not self, OS protected system shell/desktop, explicit whitelistApps,
  // or a browser/video window matched by studyTitleWhitelist is classified as blacklist.
  if (config.whitelistOnlyDuringFocus === true) {
    if (isOsProtectedShellProcess(raw)) {
      return {
        ...raw,
        classification: 'neutral',
        matchedRule: 'system:protected-shell',
      };
    }
    return {
      ...raw,
      classification: 'blacklist',
      matchedRule: 'whitelist-only-guard',
      reason: '专注白名单独占模式：当前窗口未在学习白名单中',
    };
  }

  const classification: WindowClassification = 'neutral';
  return {
    ...raw,
    classification,
  };
}

export const classifyWindow = classifyActiveWindow;

const OS_PROTECTED_SHELL_NAMES = new Set([
  'windows explorer',
  'file explorer',
  '文件资源管理器',
  'program manager',
  'lockapp',
  'textinputhost',
  'searchapp',
  'searchui',
  'desktopwindowxaml',
  'com.apple.finder',
  'com.apple.dock',
  'com.apple.systemuiserver',
  'com.apple.controlcenter',
  'com.apple.notificationcenterui',
  'com.apple.spotlight',
  'com.apple.loginwindow',
  'com.apple.windowserver',
]);

function isOsProtectedShellProcess(raw: RawActiveWindow): boolean {
  if (isProtectedProcess(raw.appName)) {
    return true;
  }
  const appNameBase = normalizeProcessName(raw.appName);
  if (appNameBase && OS_PROTECTED_SHELL_NAMES.has(appNameBase)) {
    return true;
  }
  const bundleLower = normalizeToken(raw.bundleId ?? '');
  if (bundleLower && OS_PROTECTED_SHELL_NAMES.has(bundleLower)) {
    return true;
  }
  const pathLower = normalizeToken(raw.processPath ?? '');
  if (pathLower) {
    const pathBase = (pathLower.split(/[\\/]/).pop() ?? '').replace(/\.exe$/i, '');
    if (
      pathBase &&
      (PROTECTED_PROCESSES.has(pathBase) || OS_PROTECTED_SHELL_NAMES.has(pathBase))
    ) {
      return true;
    }
  }
  return false;
}

function isProtectedProcess(appName?: string): boolean {
  if (!appName) return false;
  const clean = normalizeProcessName(appName);
  if (!clean) return true;
  if (PROTECTED_PROCESSES.has(clean)) return true;
  return (
    clean.includes('qinghe') ||
    clean.includes('青禾') ||
    clean.includes('electron')
  );
}

function isNonKillableBrowserOrStudyProcess(appName?: string): boolean {
  if (!appName) return false;
  const clean = normalizeProcessName(appName);
  if (!clean) return true;
  return NON_KILLABLE_BROWSER_OR_STUDY_PROCESSES.has(clean);
}

function isExplicitStandaloneDistractionProcess(appName?: string): boolean {
  if (!appName) return false;
  const clean = normalizeProcessName(appName);
  if (!clean) return false;
  if (STANDALONE_TERMINATABLE_PROCESSES.has(clean)) return true;
  // Also allow matching known Win11 game/entertainment alias process tokens
  for (const alias of Object.values(WIN11_APP_RULE_ALIASES)) {
    if (alias.processes?.some((proc) => clean === proc || clean.includes(proc))) {
      return true;
    }
  }
  return false;
}

function sanitizeWindowsProcessName(appName: string): string {
  return appName.replace(/[^a-zA-Z0-9._\-\u4e00-\u9fa5 ]/g, '').trim();
}

async function minimizeWin32Process(
  targetPid: number,
  safeName: string
): Promise<void> {
  const escapedName = safeName.replace(/'/g, "''");
  const ps = `
$ErrorActionPreference = 'SilentlyContinue'
if (-not ("QingHeWin32Act" -as [type])) {
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class QingHeWin32Act {
  [DllImport("user32.dll")]
  public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")]
  public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
}
"@
}
$SW_MINIMIZE = 6
$fgHwnd = [QingHeWin32Act]::GetForegroundWindow()
[uint32]$fgPid = 0
if ($fgHwnd -ne [IntPtr]::Zero) {
  [void][QingHeWin32Act]::GetWindowThreadProcessId($fgHwnd, [ref]$fgPid)
}
$procs = @()
if (${targetPid} -gt 4) {
  $p = Get-Process -Id ${targetPid} -ErrorAction SilentlyContinue
  if ($p) { $procs += $p }
} elseif ('${escapedName}' -ne '') {
  $procs = Get-Process -Name '${escapedName}' -ErrorAction SilentlyContinue
}
foreach ($proc in $procs) {
  if ($proc.Id -eq ${process.pid} -or $proc.Id -le 4) { continue }
  if ($proc.MainWindowHandle -ne [IntPtr]::Zero) {
    [void][QingHeWin32Act]::ShowWindow($proc.MainWindowHandle, $SW_MINIMIZE)
    [void][QingHeWin32Act]::ShowWindowAsync($proc.MainWindowHandle, $SW_MINIMIZE)
  }
  if ($fgHwnd -ne [IntPtr]::Zero -and [int]$fgPid -eq $proc.Id) {
    [void][QingHeWin32Act]::ShowWindow($fgHwnd, $SW_MINIMIZE)
  }
}
`.trim();

  await execFileAsync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-EncodedCommand',
      encodePowerShellCommand(ps),
    ],
    3500
  );
}

export async function enforceFocusActionOnSystem(
  action: EnforceFocusAction,
  mainWindow: BrowserWindow | null
): Promise<{ ok: boolean; error?: string }> {
  const electronMod = getElectronRuntime();
  try {
    switch (action.type) {
      case 'bring_to_front': {
        if (process.platform === 'darwin' && electronMod?.app) {
          try {
            electronMod.app.focus({ steal: true });
          } catch {
            // ignore focus steal failure
          }
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) {
            mainWindow.restore();
          }
          mainWindow.show();
          mainWindow.focus();
          mainWindow.moveTop();
        }
        if (
          (action.title || action.body) &&
          electronMod?.Notification &&
          electronMod.Notification.isSupported()
        ) {
          const notification = new electronMod.Notification({
            title: action.title || '青禾学律 · 专注督学提醒',
            body: action.body || '已将学习窗口拉回前台。',
            silent: false,
          });
          notification.show();
        }
        return { ok: true };
      }

      case 'sound_alert': {
        electronMod?.shell?.beep();
        return { ok: true };
      }

      case 'notify': {
        if (electronMod?.Notification && electronMod.Notification.isSupported()) {
          const notification = new electronMod.Notification({
            title: action.title || '青禾学律 · 专注督学提醒',
            body: action.body || '检测到你偏离当前学习任务，请尽快回到学习窗口。',
            silent: false,
          });
          notification.on('click', () => {
            if (process.platform === 'darwin' && electronMod?.app) {
              try {
                electronMod.app.focus({ steal: true });
              } catch {
                // ignore focus steal failure
              }
            }
            if (mainWindow && !mainWindow.isDestroyed()) {
              if (mainWindow.isMinimized()) mainWindow.restore();
              mainWindow.show();
              mainWindow.focus();
              mainWindow.moveTop();
            }
          });
          notification.show();
        }
        return { ok: true };
      }

      case 'minimize_app': {
        if (isSelfPid(action.pid) || isProtectedProcess(action.appName)) {
          return {
            ok: false,
            error: 'Refused to minimize protected system or self process.',
          };
        }

        if (process.platform === 'win32') {
          const targetPid =
            typeof action.pid === 'number' &&
            Number.isInteger(action.pid) &&
            action.pid > 4
              ? action.pid
              : 0;
          const safeName = sanitizeWindowsProcessName(
            (action.appName ?? '').replace(/\.exe$/i, '')
          );
          if (targetPid === 0 && !safeName) {
            return { ok: false, error: 'Missing pid or appName for minimize_app.' };
          }
          await minimizeWin32Process(targetPid, safeName);
          return { ok: true };
        }

        if (process.platform === 'darwin' && action.appName) {
          const targetAppName = action.appName.replace(/[\r\n\0]/g, '').trim();
          if (!targetAppName || isProtectedProcess(targetAppName)) {
            return {
              ok: false,
              error: 'Refused to hide protected macOS system or self process.',
            };
          }
          const hideScript = `
on run argv
  set targetApp to item 1 of argv
  if targetApp is "" or targetApp is "Finder" or targetApp is "Electron" or targetApp is "Dock" or targetApp is "SystemUIServer" or targetApp is "ControlCenter" or targetApp is "loginwindow" or targetApp is "NotificationCenter" or targetApp is "Spotlight" then
    return
  end if
  try
    tell application "System Events"
      if exists process targetApp then
        set procRef to process targetApp
        try
          set procUnixId to unix id of procRef
          if procUnixId is equal to ${process.pid} or procUnixId is equal to ${process.ppid} then return
        end try
        set visible of procRef to false
      end if
    end tell
  end try
end run
`.trim();
          await execFileAsync('osascript', ['-e', hideScript, targetAppName], 2500);
          return { ok: true };
        }

        return { ok: true };
      }

      case 'close_app': {
        if (isSelfPid(action.pid) || isProtectedProcess(action.appName)) {
          return {
            ok: false,
            error: 'Refused to close protected system or self process.',
          };
        }

        // Strict browser/study-tab protection: NEVER terminate browsers or study apps via Stop-Process.
        // Safely fall back to minimizing the window and bringing QingHe to the front.
        if (
          isNonKillableBrowserOrStudyProcess(action.appName) ||
          !isExplicitStandaloneDistractionProcess(action.appName)
        ) {
          const minimizeRes = await enforceFocusActionOnSystem(
            {
              type: 'minimize_app',
              appName: action.appName,
              pid: action.pid,
            },
            mainWindow
          );
          await enforceFocusActionOnSystem(
            { type: 'bring_to_front' },
            mainWindow
          );
          return minimizeRes;
        }

        if (process.platform === 'win32') {
          const targetPid =
            typeof action.pid === 'number' &&
            Number.isInteger(action.pid) &&
            action.pid > 4
              ? action.pid
              : 0;
          const safeName = sanitizeWindowsProcessName(
            (action.appName ?? '').replace(/\.exe$/i, '')
          );
          if (targetPid === 0 && !safeName) {
            return { ok: false, error: 'Missing pid or appName for close_app.' };
          }
          const escapedName = safeName.replace(/'/g, "''");
          const runtimeDenyList = Array.from(
            new Set([
              ...PROTECTED_PROCESSES,
              ...NON_KILLABLE_BROWSER_OR_STUDY_PROCESSES,
            ])
          )
            .map((name) => `'${name.replace(/'/g, "''")}'`)
            .join(',');

          const ps = `
$ErrorActionPreference = 'SilentlyContinue'
$selfPid = ${process.pid}
$parentPid = ${process.ppid}
$denyNames = @(${runtimeDenyList})
$procs = @()
if (${targetPid} -gt 4) {
  $p = Get-Process -Id ${targetPid} -ErrorAction SilentlyContinue
  if ($p) { $procs += $p }
} elseif ('${escapedName}' -ne '') {
  $procs = Get-Process -Name '${escapedName}' -ErrorAction SilentlyContinue
}
foreach ($proc in $procs) {
  if ($proc.Id -le 4 -or $proc.Id -eq $selfPid -or $proc.Id -eq $parentPid) { continue }
  $pname = ($proc.ProcessName + '').ToLowerInvariant()
  if ($denyNames -contains $pname -or $pname -like '*qinghe*' -or $pname -like '*electron*') { continue }
  $closed = $false
  try { $closed = $proc.CloseMainWindow() } catch {}
  if ($closed) {
    Start-Sleep -Milliseconds 200
  }
  if (-not $proc.HasExited) {
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
  }
}
`.trim();
          await execFileAsync(
            'powershell.exe',
            [
              '-NoProfile',
              '-NonInteractive',
              '-ExecutionPolicy',
              'Bypass',
              '-EncodedCommand',
              encodePowerShellCommand(ps),
            ],
            4000
          );
          return { ok: true };
        }

        if (process.platform === 'darwin' && action.appName) {
          const targetAppName = action.appName.replace(/[\r\n\0]/g, '').trim();
          if (!targetAppName || isProtectedProcess(targetAppName)) {
            return {
              ok: false,
              error: 'Refused to close protected macOS system or self process.',
            };
          }
          const quitScript = `
on run argv
  set targetApp to item 1 of argv
  if targetApp is "" or targetApp is "Finder" or targetApp is "Electron" or targetApp is "Dock" then
    return
  end if
  try
    tell application targetApp to quit
  end try
end run
`.trim();
          await execFileAsync('osascript', ['-e', quitScript, targetAppName], 2500);
          return { ok: true };
        }

        return { ok: true };
      }

      default:
        return { ok: false, error: 'Unknown focus enforcement action.' };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
}

// ============================================================================
// Safe, Atomic Windows / macOS Hosts Blocker with Crash-Proof Cleanup
// ============================================================================

function getHostsFilePath(): string {
  if (process.platform === 'win32') {
    const systemRoot = process.env.SystemRoot || 'C:\\Windows';
    return path.join(systemRoot, 'System32', 'drivers', 'etc', 'hosts');
  }
  return '/etc/hosts';
}

function stripRangeByMarkers(
  content: string,
  startMarker: string,
  endMarker: string
): string {
  let result = content;
  while (true) {
    const startIdx = result.indexOf(startMarker);
    if (startIdx === -1) break;
    const endIdx = result.indexOf(endMarker, startIdx + startMarker.length);
    if (endIdx === -1) {
      // Malformed/truncated marker block: trim from startMarker to EOF safely
      result = result.slice(0, startIdx).replace(/\s+$/, '') + '\n';
      break;
    }
    const before = result.slice(0, startIdx).replace(/\s+$/, '');
    const after = result.slice(endIdx + endMarker.length).replace(/^\s+/, '');
    if (!before) {
      result = after ? `${after}\n` : '';
    } else if (!after) {
      result = `${before}\n`;
    } else {
      result = `${before}\n\n${after}\n`;
    }
  }
  return result;
}

function stripMarkedHostsBlock(content: string): string {
  let cleaned = stripRangeByMarkers(content, HOSTS_START_MARKER, HOSTS_END_MARKER);
  cleaned = stripRangeByMarkers(
    cleaned,
    LEGACY_HOSTS_START_MARKER,
    LEGACY_HOSTS_END_MARKER
  );
  return cleaned;
}

function containsQingHeHostsMarker(content: string): boolean {
  return (
    content.includes(HOSTS_START_MARKER) ||
    content.includes(LEGACY_HOSTS_START_MARKER)
  );
}

async function writeHostsAtomically(
  hostsPath: string,
  nextContent: string
): Promise<void> {
  const tempPath = `${hostsPath}.qinghe.tmp.${process.pid}.${Date.now()}`;
  try {
    await fs.writeFile(tempPath, nextContent, 'utf8');
    try {
      await fs.rename(tempPath, hostsPath);
    } catch {
      // Fallback when Windows Defender / OS handle prevents atomic rename on System32\drivers\etc\hosts
      await fs.writeFile(hostsPath, nextContent, 'utf8');
      await fs.unlink(tempPath).catch(() => undefined);
    }
  } catch (error) {
    await fs.unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

function flushDnsCacheBestEffort(): void {
  if (process.platform === 'win32') {
    void execFileAsync('ipconfig.exe', ['/flushdns'], 2000).catch(() => undefined);
  } else if (process.platform === 'darwin') {
    void execFileAsync('dscacheutil', ['-flushcache'], 2000).catch(() => undefined);
  }
}

/**
 * Apply OS-level hosts domain blocking during strict focus sessions.
 * Note: hosts blocking operates at the DNS layer (before window titles are available).
 * If the student relies on Bilibili for Kaoyan lectures, removing `bilibili.com` from
 * hosts block domains lets title-level filtering (`studyTitleWhitelist`) allow lecture
 * videos while still catching Bilibili homepage / gaming / entertainment cleanly.
 */
export async function applyHostsBlock(
  domains: string[]
): Promise<{
  ok: boolean;
  requiresAdmin?: boolean;
  blockedCount?: number;
  note?: string;
  error?: string;
}> {
  const sourceList = domains.length > 0 ? domains : DEFAULT_WIN11_HOSTS_DOMAINS;
  const validDomains = Array.from(
    new Set(
      sourceList
        .map((d) =>
          d
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//, '')
            .split('/')[0]
        )
        .filter((d) => VALID_DOMAIN_RE.test(d))
    )
  );

  if (validDomains.length === 0) {
    return { ok: true, blockedCount: 0 };
  }

  const includesBilibili = validDomains.some(
    (d) => d === 'bilibili.com' || d.endsWith('.bilibili.com')
  );
  const bilibiliHostsNote = includesBilibili
    ? '提示：当前 hosts 屏蔽包含 bilibili.com（DNS 层拦截早于窗口标题白名单生效）。若需在 B站 听考研网课，请将 bilibili.com 从 hosts 屏蔽域名中移除，改由网课标题白名单精准放行。'
    : undefined;

  const hostsPath = getHostsFilePath();
  try {
    const current = await fs.readFile(hostsPath, 'utf8');
    const cleaned = stripMarkedHostsBlock(current).trimEnd();
    const lines: string[] = [
      HOSTS_START_MARKER,
      '# Note: Remove bilibili.com from hosts block domains if you watch lectures on Bilibili so title-level filtering can handle it cleanly.',
    ];
    for (const domain of validDomains) {
      lines.push(`127.0.0.1 ${domain}`);
      lines.push(`::1 ${domain}`);
      if (!domain.startsWith('www.')) {
        lines.push(`127.0.0.1 www.${domain}`);
        lines.push(`::1 www.${domain}`);
      }
    }
    lines.push(HOSTS_END_MARKER);
    const eol = process.platform === 'win32' ? '\r\n' : '\n';
    const nextContent = `${cleaned}${eol}${eol}${lines.join(eol)}${eol}`;
    await writeHostsAtomically(hostsPath, nextContent);
    flushDnsCacheBestEffort();
    return {
      ok: true,
      blockedCount: validDomains.length,
      ...(bilibiliHostsNote ? { note: bilibiliHostsNote } : {}),
    };
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    const requiresAdmin = err.code === 'EACCES' || err.code === 'EPERM';
    return {
      ok: false,
      requiresAdmin,
      error: requiresAdmin
        ? process.platform === 'win32'
          ? '写入 Windows 系统 hosts 文件需要管理员权限。请右键青禾学律图标选择「以管理员身份运行」即可启用域名级屏蔽；当前已自动保持窗口级强自律监控。'
          : '写入系统 /etc/hosts 文件需要管理员权限；当前已自动保持窗口级强自律监控。'
        : err.message,
    };
  }
}

export async function restoreHostsFile(): Promise<{
  ok: boolean;
  restored?: boolean;
  requiresAdmin?: boolean;
  error?: string;
}> {
  const hostsPath = getHostsFilePath();
  try {
    const current = await fs.readFile(hostsPath, 'utf8');
    if (!containsQingHeHostsMarker(current)) {
      return { ok: true, restored: false };
    }
    const cleaned = stripMarkedHostsBlock(current);
    await writeHostsAtomically(hostsPath, cleaned);
    flushDnsCacheBestEffort();
    return { ok: true, restored: true };
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    const requiresAdmin = err.code === 'EACCES' || err.code === 'EPERM';
    return {
      ok: false,
      restored: false,
      requiresAdmin,
      error: requiresAdmin
        ? '恢复系统 hosts 文件需要管理员权限，请右键「以管理员身份运行」青禾学律后自动恢复。'
        : err.message,
    };
  }
}

export function restoreHostsFileSync(): boolean {
  const hostsPath = getHostsFilePath();
  try {
    const current = fsSync.readFileSync(hostsPath, 'utf8');
    if (!containsQingHeHostsMarker(current)) {
      return true;
    }
    const cleaned = stripMarkedHostsBlock(current);
    fsSync.writeFileSync(hostsPath, cleaned, 'utf8');
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// Study Monitor Engine (Win11 Persistent Low-CPU Daemon + macOS AppleScript)
// ============================================================================

export async function getActiveWindowInfo(
  config: SupervisionConfig | null = null
): Promise<ActiveWindowInfo | null> {
  try {
    const raw = await queryRawActiveWindow();
    if (!raw) return null;
    return classifyActiveWindow(raw, config);
  } catch {
    return null;
  }
}

export interface MonitorEngineCallbacks {
  onEvent: (event: MonitorEventPayload) => void;
  getMainWindow: () => BrowserWindow | null;
}

export class StudyMonitorEngine {
  private config: SupervisionConfig | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private readonly win32Daemon = new Win32PersistentMonitorDaemon();
  private inFlight = false;
  private distractionSeconds = 0;
  private lastTickAt = 0;
  private wasDistracted = false;
  private lastWarningAt = 0;
  private limitTriggeredForStreak = false;
  private examLockActive = false;
  private errorReported = false;
  private lastActiveWindow: ActiveWindowInfo | null = null;
  private readonly callbacks: MonitorEngineCallbacks;

  constructor(callbacks: MonitorEngineCallbacks) {
    this.callbacks = callbacks;
  }

  public getConfig(): SupervisionConfig | null {
    return this.config;
  }

  public getLastWindow(): ActiveWindowInfo | null {
    return this.lastActiveWindow;
  }

  public setExamLockActive(active: boolean): void {
    this.examLockActive = active;
    if (!active) {
      // Reset streak after user unlocks from exam lock
      this.distractionSeconds = 0;
      this.wasDistracted = false;
      this.limitTriggeredForStreak = false;
      this.lastWarningAt = 0;
    }
  }

  public async getActiveWindow(): Promise<ActiveWindowInfo | null> {
    try {
      if (process.platform === 'win32') {
        const cached = this.win32Daemon.getFreshCachedWindow();
        if (cached) {
          const classified = classifyActiveWindow(cached, this.config);
          this.lastActiveWindow = classified;
          return classified;
        }
      }
      const raw = await queryRawActiveWindow();
      if (!raw) return null;
      const classified = classifyActiveWindow(raw, this.config);
      this.lastActiveWindow = classified;
      return classified;
    } catch {
      return null;
    }
  }

  public async getActiveWindowInfo(): Promise<ActiveWindowInfo | null> {
    return this.getActiveWindow();
  }

  public start(config: SupervisionConfig): { ok: boolean; error?: string } {
    this.config = { ...config };
    this.errorReported = false;

    if (process.platform === 'win32') {
      if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
      }
      if (!this.win32Daemon.isRunning()) {
        this.lastTickAt = Date.now();
      }
      this.win32Daemon.start(
        (raw) => {
          void this.handleRawWindowSample(raw);
        },
        (message) => {
          this.reportMonitorError(message);
        }
      );
      return { ok: true };
    }

    if (!this.pollTimer) {
      this.lastTickAt = Date.now();
      this.pollTimer = setInterval(() => {
        void this.pollOnce();
      }, DEFAULT_POLL_INTERVAL_MS);
      void this.pollOnce();
    }

    return { ok: true };
  }

  public stop(): { ok: boolean } {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.win32Daemon.stop();
    this.distractionSeconds = 0;
    this.wasDistracted = false;
    this.limitTriggeredForStreak = false;
    this.lastWarningAt = 0;
    this.lastTickAt = 0;
    return { ok: true };
  }

  private reportMonitorError(message: string): void {
    if (this.errorReported) return;
    this.errorReported = true;
    const fallbackWindow: ActiveWindowInfo = {
      appName: 'System',
      windowTitle: '',
      timestamp: Date.now(),
      classification: 'neutral',
    };
    this.callbacks.onEvent({
      type: 'monitor_error',
      window: fallbackWindow,
      distractionSeconds: this.distractionSeconds,
      graceSeconds: this.config?.distractionGraceSeconds ?? 30,
      message:
        process.platform === 'darwin'
          ? `窗口采集降级运行（可在系统设置 → 隐私与安全性 → 辅助功能中授予权限）：${message}`
          : `活动窗口采集遇到异常，将在下一轮自动重试：${message}`,
    });
  }

  private async pollOnce(): Promise<void> {
    if (this.inFlight || !this.config) return;
    try {
      const raw = await queryRawActiveWindow();
      await this.handleRawWindowSample(raw);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.reportMonitorError(message);
    }
  }

  private async handleRawWindowSample(
    raw: RawActiveWindow | null
  ): Promise<void> {
    if (this.inFlight || !this.config) return;
    this.inFlight = true;

    try {
      const now = Date.now();
      const defaultStepSeconds = process.platform === 'win32' ? 2 : 3;
      const deltaSeconds =
        this.lastTickAt > 0
          ? Math.max(1, Math.min(6, Math.round((now - this.lastTickAt) / 1000)))
          : defaultStepSeconds;
      this.lastTickAt = now;

      if (!raw) {
        return;
      }

      const activeWindow = classifyActiveWindow(raw, this.config);
      this.lastActiveWindow = activeWindow;
      const graceSeconds = Math.max(10, this.config.distractionGraceSeconds || 30);

      if (this.examLockActive) {
        this.callbacks.onEvent({
          type: 'tick',
          window: activeWindow,
          distractionSeconds: 0,
          graceSeconds,
        });
        return;
      }

      if (activeWindow.classification === 'blacklist') {
        this.distractionSeconds += deltaSeconds;
        this.wasDistracted = true;

        if (this.distractionSeconds >= graceSeconds && !this.limitTriggeredForStreak) {
          this.limitTriggeredForStreak = true;
          const level = this.config.level;
          const message =
            level === 'exam_lock'
              ? `检测到停留在分心窗口「${activeWindow.appName}」已达 ${this.distractionSeconds} 秒，触发随堂考锁屏！`
              : level === 'focus'
                ? `检测到分心窗口「${activeWindow.appName}」超时（${this.distractionSeconds} 秒），执行强专注干预！`
                : `检测到在「${activeWindow.appName}」分心已达 ${this.distractionSeconds} 秒，请尽快返回学习。`;

          this.callbacks.onEvent({
            type: 'distraction_limit_reached',
            window: activeWindow,
            distractionSeconds: this.distractionSeconds,
            graceSeconds,
            message,
          });

          // Ensure immediate physical interruption on Win11 even if renderer is background-throttled
          if (level === 'focus') {
            if (this.config.enableSoundAlerts) {
              await enforceFocusActionOnSystem(
                { type: 'sound_alert' },
                this.callbacks.getMainWindow()
              );
            }
            if (this.config.enableAutoMinimize) {
              await enforceFocusActionOnSystem(
                {
                  type: 'minimize_app',
                  appName: activeWindow.appName,
                  pid: activeWindow.pid,
                },
                this.callbacks.getMainWindow()
              );
            }
            await enforceFocusActionOnSystem(
              { type: 'bring_to_front' },
              this.callbacks.getMainWindow()
            );
          }
          return;
        }

        const remaining = Math.max(0, graceSeconds - this.distractionSeconds);
        const shouldWarn =
          this.lastWarningAt === 0 ||
          now - this.lastWarningAt >= 12000 ||
          (remaining > 0 && remaining <= 12 && now - this.lastWarningAt >= 5000);

        if (shouldWarn && !this.limitTriggeredForStreak) {
          this.lastWarningAt = now;
          this.callbacks.onEvent({
            type: 'distraction_warning',
            window: activeWindow,
            distractionSeconds: this.distractionSeconds,
            graceSeconds,
            message: `正在浏览分心窗口「${activeWindow.appName}」，还有 ${remaining} 秒将触发督学干预。`,
          });
          return;
        }

        this.callbacks.onEvent({
          type: 'tick',
          window: activeWindow,
          distractionSeconds: this.distractionSeconds,
          graceSeconds,
        });
        return;
      }

      if (this.wasDistracted) {
        this.distractionSeconds = 0;
        this.wasDistracted = false;
        this.limitTriggeredForStreak = false;
        this.lastWarningAt = 0;

        this.callbacks.onEvent({
          type: 'focus_restored',
          window: activeWindow,
          distractionSeconds: 0,
          graceSeconds,
          message: activeWindow.matchedStudyKeyword
            ? `${activeWindow.reason ?? `网课白名单放行（命中「${activeWindow.matchedStudyKeyword}」）`}，专注计时继续。`
            : `已返回学习环境（${activeWindow.appName}），专注计时继续。`,
        });
        return;
      }

      this.callbacks.onEvent({
        type: 'tick',
        window: activeWindow,
        distractionSeconds: 0,
        graceSeconds,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.reportMonitorError(message);
    } finally {
      this.inFlight = false;
    }
  }
}
