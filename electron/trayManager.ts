// ============================================================================
// 青禾学律 · QingHe StudyOS — System Tray Persistence Policy & Menu Builder
// Pure TypeScript helpers (zero runtime Electron dependency) for main.ts + Vitest
// ============================================================================

import type { MenuItemConstructorOptions } from 'electron';

export interface CloseToTrayPolicyOptions {
  minimizeToTray: boolean;
  isExamLocked: boolean;
  isForceQuitting: boolean;
  hasTray: boolean;
}

export type CloseToTrayDecision = 'exam_lock' | 'hide_to_tray' | 'close';

export interface TrayMenuTemplateOptions {
  statusText: string;
  hudOpen: boolean;
  isExamLocked: boolean;
  isFocusActive: boolean;
  isFocusPaused: boolean;
  minimizeToTray: boolean;
  platform: string;
  onOpenMain: () => void;
  onToggleFocus: () => void;
  onToggleHud: () => void;
  onTriggerExamLock: () => void;
  onEmergencyEscape: () => void;
  onToggleMinimizeToTray: (next: boolean) => void;
  onQuit: () => void;
}

/**
 * Pure close-button interception policy for Win11/macOS main window:
 * 1. Explicit quit (`isForceQuitting`) always closes cleanly.
 * 2. Active exam lock (`isExamLocked`) blocks closing and reclaims lock focus.
 * 3. When `minimizeToTray` is enabled and a tray icon is alive (`hasTray`),
 *    closing the main window hides it to the system tray to preserve focus guard.
 * 4. Otherwise allow normal close.
 */
export function shouldInterceptCloseToTray(
  opts: CloseToTrayPolicyOptions
): CloseToTrayDecision {
  if (opts.isForceQuitting) {
    return 'close';
  }
  if (opts.isExamLocked) {
    return 'exam_lock';
  }
  if (opts.minimizeToTray && opts.hasTray) {
    return 'hide_to_tray';
  }
  return 'close';
}

export function getTrayFocusToggleLabel(
  isFocusActive: boolean,
  isFocusPaused: boolean
): '开始专注' | '继续专注' | '暂停专注' {
  if (!isFocusActive) {
    return '开始专注';
  }
  return isFocusPaused ? '继续专注' : '暂停专注';
}

export function buildTrayMenuTemplate(
  opts: TrayMenuTemplateOptions
): MenuItemConstructorOptions[] {
  const focusLabel = getTrayFocusToggleLabel(
    opts.isFocusActive,
    opts.isFocusPaused
  );
  const emergencyShortcutLabel =
    opts.platform === 'darwin'
      ? '紧急逃生解锁 (⌘+Shift+Option+E)'
      : '紧急逃生解锁 (Ctrl+Shift+Alt+E)';

  return [
    {
      id: 'tray-status',
      label: opts.statusText || '状态：待命 · 青禾学律 28考研督学',
      enabled: false,
    },
    { type: 'separator' },
    {
      id: 'tray-open-main',
      label: '打开主窗口',
      click: () => {
        opts.onOpenMain();
      },
    },
    {
      id: 'tray-toggle-focus',
      label: focusLabel,
      enabled: !opts.isExamLocked,
      click: () => {
        opts.onToggleFocus();
      },
    },
    {
      id: 'tray-toggle-hud',
      label: opts.hudOpen ? '隐藏悬浮自律条 (HUD)' : '显示悬浮自律条 (HUD)',
      enabled: !opts.isExamLocked,
      click: () => {
        opts.onToggleHud();
      },
    },
    { type: 'separator' },
    {
      id: 'tray-minimize-to-tray',
      label: '关闭主窗口时最小化至托盘保活',
      type: 'checkbox',
      checked: Boolean(opts.minimizeToTray),
      enabled: !opts.isExamLocked,
      click: (menuItem) => {
        const next =
          typeof menuItem?.checked === 'boolean'
            ? menuItem.checked
            : !opts.minimizeToTray;
        opts.onToggleMinimizeToTray(next);
      },
    },
    opts.isExamLocked
      ? {
          id: 'tray-emergency-escape',
          label: emergencyShortcutLabel,
          click: () => {
            opts.onEmergencyEscape();
          },
        }
      : {
          id: 'tray-exam-lock',
          label: '立即进入随堂考锁屏',
          click: () => {
            opts.onTriggerExamLock();
          },
        },
    { type: 'separator' },
    {
      id: 'tray-quit',
      label: '退出青禾学律',
      enabled: !opts.isExamLocked,
      click: () => {
        opts.onQuit();
      },
    },
  ];
}
