import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SNIP_SHORTCUT_MAC,
  DEFAULT_SNIP_SHORTCUT_WIN,
  ScreenSnipController,
  canTriggerScreenSnip,
  clampCropRect,
  sanitizeSnipShortcut,
} from '../../electron/ipc/screenCapture';
import {
  WIN11_FIREWALL_CLEANUP_COMMAND,
  buildWin11FirewallRuleCommand,
} from '../components/exam/LanSnapModal';
import { createFreshFormalStudyState } from '../data/seedData';
import { migrateAndHydrateState } from '../services/storage';
import type { StudyAppState } from '../types';

// ============================================================================
// 1. Global Screen-Snip Accelerator Sanitizer (electron/ipc/screenCapture.ts)
// ============================================================================

describe('v4.1.0 Screen-Snip — sanitizeSnipShortcut', () => {
  it('exposes expected Windows and macOS default shortcut constants', () => {
    expect(DEFAULT_SNIP_SHORTCUT_WIN).toBe('Alt+Shift+Q');
    expect(DEFAULT_SNIP_SHORTCUT_MAC).toBe('CommandOrControl+Shift+Alt+Q');
  });

  it('accepts and canonicalizes valid Electron accelerator presets', () => {
    expect(sanitizeSnipShortcut('Alt+Shift+Q', 'win32')).toBe('Alt+Shift+Q');
    expect(sanitizeSnipShortcut('Ctrl+Shift+Q', 'win32')).toBe('Ctrl+Shift+Q');
    expect(sanitizeSnipShortcut('CmdOrCtrl+Shift+Alt+Q', 'darwin')).toBe(
      'CmdOrCtrl+Shift+Alt+Q'
    );
    expect(sanitizeSnipShortcut('CommandOrControl+Shift+Alt+Q', 'darwin')).toBe(
      'CommandOrControl+Shift+Alt+Q'
    );
    expect(sanitizeSnipShortcut(' alt + shift + q ', 'win32')).toBe(
      'Alt+Shift+Q'
    );
    expect(sanitizeSnipShortcut('ctrl+f9', 'win32')).toBe('Ctrl+F9');
    expect(sanitizeSnipShortcut('Command+Shift+4', 'darwin')).toBe(
      'Command+Shift+4'
    );
  });

  it('falls back to platform defaults on empty, malformed, modifier-only, or unsafe inputs', () => {
    const invalidInputs = [
      '',
      '   ',
      'Q',
      'F5',
      'Alt+Shift',
      'Ctrl+Alt',
      'Alt+Shift+Q+W',
      'Alt+Alt+Q',
      'Alt+Option+Q',
      'Ctrl+CommandOrControl+Q',
      'Alt++Q',
      'Alt+Shift+;',
      'Ctrl+Shift+<script>',
      'Alt+Shift+Q\nrm -rf /',
      'Q+Alt',
      'A'.repeat(80),
    ];

    for (const raw of invalidInputs) {
      expect(sanitizeSnipShortcut(raw, 'win32')).toBe(DEFAULT_SNIP_SHORTCUT_WIN);
      expect(sanitizeSnipShortcut(raw, 'darwin')).toBe(
        DEFAULT_SNIP_SHORTCUT_MAC
      );
    }

    expect(
      sanitizeSnipShortcut(undefined as unknown as string, 'win32')
    ).toBe(DEFAULT_SNIP_SHORTCUT_WIN);
    expect(sanitizeSnipShortcut(null as unknown as string, 'darwin')).toBe(
      DEFAULT_SNIP_SHORTCUT_MAC
    );
  });
});

// ============================================================================
// 2. Crop Rectangle Boundary Clamping (electron/ipc/screenCapture.ts)
// ============================================================================

describe('v4.1.0 Screen-Snip — clampCropRect', () => {
  const screenBounds = { width: 1920, height: 1080 };

  it('preserves valid in-bounds rects and rounds fractional coordinates', () => {
    expect(
      clampCropRect({ x: 100, y: 200, width: 420, height: 180 }, screenBounds)
    ).toEqual({ x: 100, y: 200, width: 420, height: 180 });

    expect(
      clampCropRect(
        { x: 10.4, y: 20.6, width: 100.2, height: 50.4 },
        screenBounds
      )
    ).toEqual({ x: 10, y: 21, width: 101, height: 50 });

    // Exact 16x16 minimum accepted
    expect(
      clampCropRect({ x: 0, y: 0, width: 16, height: 16 }, { width: 16, height: 16 })
    ).toEqual({ x: 0, y: 0, width: 16, height: 16 });
  });

  it('returns null when width or height is below 16px or non-positive', () => {
    expect(
      clampCropRect({ x: 50, y: 50, width: 15, height: 100 }, screenBounds)
    ).toBeNull();
    expect(
      clampCropRect({ x: 50, y: 50, width: 100, height: 15 }, screenBounds)
    ).toBeNull();
    expect(
      clampCropRect({ x: 50, y: 50, width: 0, height: 100 }, screenBounds)
    ).toBeNull();
    expect(
      clampCropRect({ x: 50, y: 50, width: -80, height: 100 }, screenBounds)
    ).toBeNull();
  });

  it('clamps partially out-of-bounds rectangles cleanly and rejects tiny remainders', () => {
    // Negative top-left origin
    expect(
      clampCropRect({ x: -20, y: -10, width: 100, height: 80 }, screenBounds)
    ).toEqual({ x: 0, y: 0, width: 80, height: 70 });

    // Overflowing bottom-right edge
    expect(
      clampCropRect({ x: 1850, y: 1000, width: 200, height: 200 }, screenBounds)
    ).toEqual({ x: 1850, y: 1000, width: 70, height: 80 });

    // Overflowing right edge leaving < 16px
    expect(
      clampCropRect({ x: 1910, y: 100, width: 100, height: 100 }, screenBounds)
    ).toBeNull();

    // Completely outside display bounds
    expect(
      clampCropRect({ x: 2000, y: 1200, width: 100, height: 100 }, screenBounds)
    ).toBeNull();
  });

  it('returns null for non-finite coordinates or tiny display bounds', () => {
    expect(
      clampCropRect({ x: Number.NaN, y: 0, width: 100, height: 100 }, screenBounds)
    ).toBeNull();
    expect(
      clampCropRect(
        { x: 0, y: 0, width: Number.POSITIVE_INFINITY, height: 100 },
        screenBounds
      )
    ).toBeNull();
    expect(
      clampCropRect({ x: 0, y: 0, width: 20, height: 20 }, { width: 10, height: 10 })
    ).toBeNull();
  });
});

// ============================================================================
// 3. Lv.3 Exam Lock Strict Block Gatekeeper (electron/ipc/screenCapture.ts)
// ============================================================================

describe('v4.1.0 Screen-Snip — canTriggerScreenSnip & Node-safe controller', () => {
  it('STRICTLY blocks screen snipping while Lv.3 Exam Lock is active', () => {
    expect(
      canTriggerScreenSnip({ isExamLocked: true, isOverlayOpen: false })
    ).toEqual({
      allowed: false,
      reason: '随堂考锁屏期间已禁用截屏收题',
    });

    // Exam lock reason takes precedence even if overlay flag is true
    expect(
      canTriggerScreenSnip({ isExamLocked: true, isOverlayOpen: true })
    ).toEqual({
      allowed: false,
      reason: '随堂考锁屏期间已禁用截屏收题',
    });
  });

  it('blocks duplicate triggers when overlay is already open and allows idle unlocked capture', () => {
    const duplicateGate = canTriggerScreenSnip({
      isExamLocked: false,
      isOverlayOpen: true,
    });
    expect(duplicateGate.allowed).toBe(false);
    expect(duplicateGate.reason).toBeTruthy();

    expect(
      canTriggerScreenSnip({ isExamLocked: false, isOverlayOpen: false })
    ).toEqual({ allowed: true });
  });

  it('runs ScreenSnipController safely in pure Node/Vitest without Electron runtime', async () => {
    let locked = true;
    const onCaptured = vi.fn();
    const showAndFocusMainWindow = vi.fn();
    const controller = new ScreenSnipController({
      isExamLocked: () => locked,
      onCaptured,
      showAndFocusMainWindow,
      platform: 'win32',
    });

    expect(controller.getStatus()).toMatchObject({
      supported: false,
      shortcut: DEFAULT_SNIP_SHORTCUT_WIN,
      registered: false,
    });

    // Strictly blocked under Exam Lock even before Electron runtime check
    const lockedRes = await controller.triggerSnip('paper_mistake');
    expect(lockedRes).toEqual({
      ok: false,
      message: '随堂考锁屏期间已禁用截屏收题',
    });

    // Graceful downgrade when unlocked in non-Electron environment
    locked = false;
    const nodeRes = await controller.triggerSnip('paper_mistake');
    expect(nodeRes.ok).toBe(false);
    expect(nodeRes.message).toBeTruthy();

    // Shortcut registration sanitizes invalid input without throwing
    const statusAfterInvalid = controller.registerShortcut('bad;;input');
    expect(statusAfterInvalid.shortcut).toBe(DEFAULT_SNIP_SHORTCUT_WIN);
    expect(statusAfterInvalid.registered).toBe(false);

    expect(() => controller.dispose()).not.toThrow();
    expect(onCaptured).not.toHaveBeenCalled();
  });
});

// ============================================================================
// 4. Win11 LAN Firewall Rule Command Builder (LanSnapModal.tsx)
// ============================================================================

describe('v4.1.0 LAN Troubleshooter — buildWin11FirewallRuleCommand', () => {
  it('generates exact Private-profile inbound TCP allow PowerShell command for valid ports', () => {
    expect(buildWin11FirewallRuleCommand(51234)).toBe(
      'New-NetFirewallRule -DisplayName "QingHe StudyOS LAN Companion" -Direction Inbound -Protocol TCP -LocalPort 51234 -Profile Private -Action Allow'
    );
    expect(buildWin11FirewallRuleCommand(1)).toContain('-LocalPort 1 ');
    expect(buildWin11FirewallRuleCommand(65535)).toContain('-LocalPort 65535 ');
    expect(WIN11_FIREWALL_CLEANUP_COMMAND).toBe(
      'Remove-NetFirewallRule -DisplayName "QingHe StudyOS LAN Companion"'
    );
  });

  it('sanitizes out-of-range, non-integer, or non-finite ports safely to 47821', () => {
    const expectedFallback =
      'New-NetFirewallRule -DisplayName "QingHe StudyOS LAN Companion" -Direction Inbound -Protocol TCP -LocalPort 47821 -Profile Private -Action Allow';

    for (const badPort of [0, -1, 65536, 99999, 8080.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(buildWin11FirewallRuleCommand(badPort)).toBe(expectedFallback);
    }
  });
});

// ============================================================================
// 5. UI Density Mode Hydration (src/services/storage.ts)
// ============================================================================

describe('v4.1.0 UI Density Mode — storage.ts hydration', () => {
  it('preserves explicit clean and pro modes on hydration', () => {
    const cleanSeed: StudyAppState = {
      ...createFreshFormalStudyState(),
      uiDensityMode: 'clean',
    };
    const hydratedClean = migrateAndHydrateState(cleanSeed);
    expect(hydratedClean?.uiDensityMode).toBe('clean');

    const proSeed: StudyAppState = {
      ...createFreshFormalStudyState(),
      uiDensityMode: 'pro',
    };
    const hydratedPro = migrateAndHydrateState(proSeed);
    expect(hydratedPro?.uiDensityMode).toBe('pro');
  });

  it('defaults legacy archives without uiDensityMode and corrupt values to pro', () => {
    const legacyState = {
      ...createFreshFormalStudyState(),
    } as Partial<StudyAppState>;
    delete legacyState.uiDensityMode;

    const hydratedLegacy = migrateAndHydrateState(legacyState);
    expect(hydratedLegacy?.uiDensityMode).toBe('pro');

    const corruptState = {
      ...createFreshFormalStudyState(),
      uiDensityMode: 'ultra_minimal' as unknown as StudyAppState['uiDensityMode'],
    };
    const hydratedCorrupt = migrateAndHydrateState(corruptState);
    expect(hydratedCorrupt?.uiDensityMode).toBe('pro');
  });
});
