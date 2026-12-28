import { describe, expect, it, vi } from 'vitest';
import {
  classifyActiveWindow,
  classifyWindow,
  type RawActiveWindow,
} from '../../electron/monitor';
import {
  buildTrayMenuTemplate,
  shouldInterceptCloseToTray,
} from '../../electron/trayManager';
import { shouldShowEyeCareReminder } from '../store/slices/supervisionSyncSlice';
import { DEFAULT_STUDY_TITLE_WHITELIST, type SupervisionConfig } from '../types';

function makeSupervisionConfig(
  overrides: Partial<SupervisionConfig> = {}
): SupervisionConfig {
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
    whitelistApps: ['Obsidian', 'Code', 'Anki', 'Zotero', 'WPS'],
    blacklistApps: ['Steam', 'LeagueClient', 'Douyin', 'Bilibili', 'WeChatChannels'],
    blacklistDomains: ['bilibili.com', 'douyin.com', 'weibo.com', 'zhihu.com'],
    studyTitleWhitelist: [...DEFAULT_STUDY_TITLE_WHITELIST],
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

function makeRawWindow(overrides: Partial<RawActiveWindow>): RawActiveWindow {
  return {
    appName: 'UnknownApp',
    windowTitle: 'Untitled',
    timestamp: 1_735_000_000_000,
    ...overrides,
  };
}

// ============================================================================
// 1. Whitelist-Only Mode During Focus (electron/monitor.ts)
// ============================================================================

describe('Win11 Guard 2.0 — classifyWindow / whitelistOnlyDuringFocus', () => {
  it('exports classifyWindow as an alias of classifyActiveWindow', () => {
    expect(classifyWindow).toBe(classifyActiveWindow);
  });

  it('preserves neutral classification for uncategorized apps when whitelistOnlyDuringFocus is false or undefined', () => {
    const cfgFalse = makeSupervisionConfig({ whitelistOnlyDuringFocus: false });
    const cfgUndefined = makeSupervisionConfig({
      whitelistOnlyDuringFocus: undefined,
    });

    const wechat = makeRawWindow({ appName: 'WeChat.exe', windowTitle: '微信' });
    const notion = makeRawWindow({ appName: 'Notion', windowTitle: 'Daily Notes' });
    const randomApp = makeRawWindow({
      appName: 'RandomReader.exe',
      windowTitle: 'Welcome',
    });

    for (const cfg of [cfgFalse, cfgUndefined]) {
      expect(classifyWindow(wechat, cfg).classification).toBe('neutral');
      expect(classifyWindow(notion, cfg).classification).toBe('neutral');
      expect(classifyWindow(randomApp, cfg).classification).toBe('neutral');
    }
  });

  it('marks unknown apps (WeChat.exe / Notion / random app / non-study Chrome tab) as blacklist with whitelist-only-guard when whitelistOnlyDuringFocus is true', () => {
    const cfg = makeSupervisionConfig({ whitelistOnlyDuringFocus: true });

    const cases: RawActiveWindow[] = [
      makeRawWindow({ appName: 'WeChat.exe', windowTitle: '微信' }),
      makeRawWindow({ appName: 'Notion', windowTitle: 'Weekend Travel Plans' }),
      makeRawWindow({ appName: 'RandomApp.exe', windowTitle: 'Idle Window' }),
      makeRawWindow({
        appName: 'Google Chrome',
        windowTitle: '今日热榜新闻 - Google Chrome',
      }),
    ];

    for (const raw of cases) {
      const result = classifyWindow(raw, cfg);
      expect(result.classification).toBe('blacklist');
      expect(result.matchedRule).toBe('whitelist-only-guard');
      expect(result.reason).toBe('专注白名单独占模式：当前窗口未在学习白名单中');
    }
  });

  it('allows QingHe StudyOS, Electron self process, whitelistApps, OS protected shells, and studyTitleWhitelist lectures when whitelistOnlyDuringFocus is true', () => {
    const cfg = makeSupervisionConfig({ whitelistOnlyDuringFocus: true });

    // (a) QingHe StudyOS / Electron self process
    const selfWin = classifyWindow(
      makeRawWindow({
        appName: 'QingHe StudyOS',
        windowTitle: '青禾学律 · 28考研',
      }),
      cfg
    );
    expect(selfWin.classification).toBe('whitelist');
    expect(selfWin.matchedRule).toBe('self:qinghe');

    const electronSelf = classifyWindow(
      makeRawWindow({
        appName: 'Electron',
        windowTitle: 'Dev Host',
      }),
      cfg
    );
    expect(electronSelf.classification).not.toBe('blacklist');

    // (b) OS protected system shells (Win11 Explorer/Taskbar + macOS Finder/Dock)
    for (const shellRaw of [
      makeRawWindow({ appName: 'explorer.exe', windowTitle: 'Program Manager' }),
      makeRawWindow({ appName: 'explorer', windowTitle: '任务栏' }),
      makeRawWindow({ appName: 'Finder', windowTitle: '桌面' }),
      makeRawWindow({ appName: 'Dock', windowTitle: '' }),
      makeRawWindow({
        appName: 'ShellExperienceHost.exe',
        windowTitle: 'Windows Shell Experience Host',
      }),
    ]) {
      const res = classifyWindow(shellRaw, cfg);
      expect(res.classification).not.toBe('blacklist');
      expect(res.classification).toBe('neutral');
    }

    // (c) Explicitly matched whitelistApps (Obsidian / Code)
    const obsidian = classifyWindow(
      makeRawWindow({ appName: 'Obsidian', windowTitle: '生物化学核心笔记.md' }),
      cfg
    );
    expect(obsidian.classification).toBe('whitelist');
    expect(obsidian.matchedRule).toBe('whitelist:Obsidian');

    const vscode = classifyWindow(
      makeRawWindow({
        appName: 'Code.exe',
        windowTitle: 'index.ts - Visual Studio Code',
      }),
      cfg
    );
    expect(vscode.classification).toBe('whitelist');
    expect(vscode.matchedRule).toBe('whitelist:Code');

    // (d) Chrome/Bilibili tabs whose windowTitle matches studyTitleWhitelist
    const bilibiliLecture = classifyWindow(
      makeRawWindow({
        appName: 'Google Chrome',
        windowTitle: '张宇高数极限精讲 - bilibili',
      }),
      cfg
    );
    expect(bilibiliLecture.classification).toBe('whitelist');
    expect(bilibiliLecture.matchedRule).toMatch(/^study_title:/);

    const edgeLecture = classifyWindow(
      makeRawWindow({
        appName: 'msedge.exe',
        windowTitle: '肖秀荣考研政治真题讲解 - Microsoft Edge',
      }),
      cfg
    );
    expect(edgeLecture.classification).toBe('whitelist');
    expect(edgeLecture.matchedRule).toMatch(/^study_title:/);
  });

  it('still blocks standalone game binaries even if window title mentions study keywords under whitelistOnlyDuringFocus', () => {
    const cfg = makeSupervisionConfig({ whitelistOnlyDuringFocus: true });
    const steamFakeTitle = classifyWindow(
      makeRawWindow({
        appName: 'steam.exe',
        windowTitle: '张宇考研高数社区 - Steam',
      }),
      cfg
    );
    expect(steamFakeTitle.classification).toBe('blacklist');
  });
});

// ============================================================================
// 2. Tray Close Interception Policy (electron/trayManager.ts)
// ============================================================================

describe('Win11 Guard 2.0 — shouldInterceptCloseToTray', () => {
  it('returns exam_lock when locked and not force-quitting', () => {
    expect(
      shouldInterceptCloseToTray({
        minimizeToTray: true,
        isExamLocked: true,
        isForceQuitting: false,
        hasTray: true,
      })
    ).toBe('exam_lock');

    expect(
      shouldInterceptCloseToTray({
        minimizeToTray: false,
        isExamLocked: true,
        isForceQuitting: false,
        hasTray: false,
      })
    ).toBe('exam_lock');
  });

  it('returns close when isForceQuitting is true regardless of tray or lock state', () => {
    expect(
      shouldInterceptCloseToTray({
        minimizeToTray: true,
        isExamLocked: true,
        isForceQuitting: true,
        hasTray: true,
      })
    ).toBe('close');

    expect(
      shouldInterceptCloseToTray({
        minimizeToTray: true,
        isExamLocked: false,
        isForceQuitting: true,
        hasTray: true,
      })
    ).toBe('close');
  });

  it('returns hide_to_tray when minimizeToTray && hasTray and unlocked', () => {
    expect(
      shouldInterceptCloseToTray({
        minimizeToTray: true,
        isExamLocked: false,
        isForceQuitting: false,
        hasTray: true,
      })
    ).toBe('hide_to_tray');
  });

  it('returns close when !minimizeToTray or !hasTray and unlocked', () => {
    expect(
      shouldInterceptCloseToTray({
        minimizeToTray: false,
        isExamLocked: false,
        isForceQuitting: false,
        hasTray: true,
      })
    ).toBe('close');

    expect(
      shouldInterceptCloseToTray({
        minimizeToTray: true,
        isExamLocked: false,
        isForceQuitting: false,
        hasTray: false,
      })
    ).toBe('close');
  });
});

// ============================================================================
// 3. Tray Context Menu Builder (electron/trayManager.ts)
// ============================================================================

describe('Win11 Guard 2.0 — buildTrayMenuTemplate', () => {
  it('builds complete unlocked tray menu with dynamic focus/HUD labels, tray checkbox, and clickable callbacks', () => {
    const callbacks = {
      onOpenMain: vi.fn(),
      onToggleFocus: vi.fn(),
      onToggleHud: vi.fn(),
      onTriggerExamLock: vi.fn(),
      onEmergencyEscape: vi.fn(),
      onToggleMinimizeToTray: vi.fn(),
      onQuit: vi.fn(),
    };

    const template = buildTrayMenuTemplate({
      statusText: '状态：专注中 · 数学二极限 (18m)',
      hudOpen: true,
      isExamLocked: false,
      isFocusActive: true,
      isFocusPaused: false,
      minimizeToTray: true,
      platform: 'win32',
      ...callbacks,
    });

    const statusItem = template.find((item) => item.id === 'tray-status');
    expect(statusItem?.label).toBe('状态：专注中 · 数学二极限 (18m)');
    expect(statusItem?.enabled).toBe(false);

    const openItem = template.find((item) => item.id === 'tray-open-main');
    expect(openItem?.label).toBe('打开主窗口');
    openItem?.click?.({} as never, undefined as never, {} as never);
    expect(callbacks.onOpenMain).toHaveBeenCalledTimes(1);

    const focusItem = template.find((item) => item.id === 'tray-toggle-focus');
    expect(focusItem?.label).toBe('暂停专注');
    expect(focusItem?.enabled).toBe(true);
    focusItem?.click?.({} as never, undefined as never, {} as never);
    expect(callbacks.onToggleFocus).toHaveBeenCalledTimes(1);

    const hudItem = template.find((item) => item.id === 'tray-toggle-hud');
    expect(hudItem?.label).toBe('隐藏悬浮自律条 (HUD)');
    expect(hudItem?.enabled).toBe(true);
    hudItem?.click?.({} as never, undefined as never, {} as never);
    expect(callbacks.onToggleHud).toHaveBeenCalledTimes(1);

    const trayCheckbox = template.find(
      (item) => item.id === 'tray-minimize-to-tray'
    );
    expect(trayCheckbox?.label).toBe('关闭主窗口时最小化至托盘保活');
    expect(trayCheckbox?.type).toBe('checkbox');
    expect(trayCheckbox?.checked).toBe(true);
    trayCheckbox?.click?.({ checked: false } as never, undefined as never, {} as never);
    expect(callbacks.onToggleMinimizeToTray).toHaveBeenCalledWith(false);

    const examLockItem = template.find((item) => item.id === 'tray-exam-lock');
    expect(examLockItem?.label).toBe('立即进入随堂考锁屏');
    examLockItem?.click?.({} as never, undefined as never, {} as never);
    expect(callbacks.onTriggerExamLock).toHaveBeenCalledTimes(1);

    const quitItem = template.find((item) => item.id === 'tray-quit');
    expect(quitItem?.label).toBe('退出青禾学律');
    expect(quitItem?.enabled).toBe(true);
    quitItem?.click?.({} as never, undefined as never, {} as never);
    expect(callbacks.onQuit).toHaveBeenCalledTimes(1);
  });

  it('switches focus label for idle & paused states and disables quit while exam-locked', () => {
    const noop = vi.fn();

    const idleMenu = buildTrayMenuTemplate({
      statusText: '状态：待命',
      hudOpen: false,
      isExamLocked: false,
      isFocusActive: false,
      isFocusPaused: false,
      minimizeToTray: false,
      platform: 'win32',
      onOpenMain: noop,
      onToggleFocus: noop,
      onToggleHud: noop,
      onTriggerExamLock: noop,
      onEmergencyEscape: noop,
      onToggleMinimizeToTray: noop,
      onQuit: noop,
    });
    expect(
      idleMenu.find((item) => item.id === 'tray-toggle-focus')?.label
    ).toBe('开始专注');
    expect(idleMenu.find((item) => item.id === 'tray-toggle-hud')?.label).toBe(
      '显示悬浮自律条 (HUD)'
    );
    expect(
      idleMenu.find((item) => item.id === 'tray-minimize-to-tray')?.checked
    ).toBe(false);

    const pausedMenu = buildTrayMenuTemplate({
      statusText: '状态：已暂停',
      hudOpen: false,
      isExamLocked: false,
      isFocusActive: true,
      isFocusPaused: true,
      minimizeToTray: true,
      platform: 'darwin',
      onOpenMain: noop,
      onToggleFocus: noop,
      onToggleHud: noop,
      onTriggerExamLock: noop,
      onEmergencyEscape: noop,
      onToggleMinimizeToTray: noop,
      onQuit: noop,
    });
    expect(
      pausedMenu.find((item) => item.id === 'tray-toggle-focus')?.label
    ).toBe('继续专注');

    const onEmergencyEscape = vi.fn();
    const lockedMenu = buildTrayMenuTemplate({
      statusText: '状态：随堂考锁屏中',
      hudOpen: false,
      isExamLocked: true,
      isFocusActive: true,
      isFocusPaused: true,
      minimizeToTray: true,
      platform: 'win32',
      onOpenMain: noop,
      onToggleFocus: noop,
      onToggleHud: noop,
      onTriggerExamLock: noop,
      onEmergencyEscape,
      onToggleMinimizeToTray: noop,
      onQuit: noop,
    });

    const quitItem = lockedMenu.find((item) => item.id === 'tray-quit');
    expect(quitItem?.label).toBe('退出青禾学律');
    expect(quitItem?.enabled).toBe(false);

    const escapeItem = lockedMenu.find(
      (item) => item.id === 'tray-emergency-escape'
    );
    expect(escapeItem?.label).toContain('Ctrl+Shift+Alt+E');
    escapeItem?.click?.({} as never, undefined as never, {} as never);
    expect(onEmergencyEscape).toHaveBeenCalledTimes(1);

    expect(
      lockedMenu.find((item) => item.id === 'tray-toggle-focus')?.enabled
    ).toBe(false);
    expect(
      lockedMenu.find((item) => item.id === 'tray-toggle-hud')?.enabled
    ).toBe(false);
  });
});

// ============================================================================
// 4. 20-20-20 Eye-Care Reminder Safety Guard (supervisionSyncSlice.ts)
// ============================================================================

describe('Win11 Guard 2.0 — shouldShowEyeCareReminder safety guard', () => {
  it('returns true only when enabled and neither quiz nor exam lock is active', () => {
    expect(
      shouldShowEyeCareReminder({
        enabled: true,
        hasActiveQuiz: false,
        hasExamLock: false,
      })
    ).toBe(true);
  });

  it('returns false when disabled', () => {
    expect(
      shouldShowEyeCareReminder({
        enabled: false,
        hasActiveQuiz: false,
        hasExamLock: false,
      })
    ).toBe(false);
  });

  it('strictly returns false whenever a quiz or exam lock is active', () => {
    expect(
      shouldShowEyeCareReminder({
        enabled: true,
        hasActiveQuiz: true,
        hasExamLock: false,
      })
    ).toBe(false);

    expect(
      shouldShowEyeCareReminder({
        enabled: true,
        hasActiveQuiz: false,
        hasExamLock: true,
      })
    ).toBe(false);

    expect(
      shouldShowEyeCareReminder({
        enabled: true,
        hasActiveQuiz: true,
        hasExamLock: true,
      })
    ).toBe(false);
  });
});
