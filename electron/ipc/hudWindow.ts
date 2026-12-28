// ============================================================================
// Floating Focus HUD Window Controller
// ============================================================================

import { BrowserWindow, screen } from 'electron';
import type { HudStatePayload } from '../../src/types/index';

export interface HudWindowControllerOptions {
  devServerUrl: string;
  getPreloadPath: () => string;
  getDistIndexPath: () => string;
  isExamLocked: () => boolean;
  onTrayRefreshNeeded: () => void;
}

export class HudWindowController {
  private hudWindow: BrowserWindow | null = null;
  private lastHudState: HudStatePayload | null = null;
  private wasOpenBeforeLock = false;

  constructor(private readonly opts: HudWindowControllerOptions) {}

  public getLastState(): HudStatePayload | null {
    return this.lastHudState;
  }

  public isOpen(): boolean {
    return Boolean(
      this.hudWindow && !this.hudWindow.isDestroyed() && this.hudWindow.isVisible()
    );
  }

  public syncState(payload: HudStatePayload): void {
    this.lastHudState = payload;
    this.send('hud:state', payload);
  }

  public send(channel: string, ...args: unknown[]): void {
    if (
      this.hudWindow &&
      !this.hudWindow.isDestroyed() &&
      !this.hudWindow.webContents.isDestroyed()
    ) {
      this.hudWindow.webContents.send(channel, ...args);
    }
  }

  public createOrShow(): BrowserWindow {
    if (this.hudWindow && !this.hudWindow.isDestroyed()) {
      if (!this.opts.isExamLocked()) {
        this.hudWindow.showInactive();
      }
      if (this.lastHudState) {
        this.send('hud:state', this.lastHudState);
      }
      return this.hudWindow;
    }

    const workArea = screen.getPrimaryDisplay().workArea;
    const width = 396;
    const height = 96;
    const x = Math.max(workArea.x + 16, workArea.x + workArea.width - width - 24);
    const y = workArea.y + 24;

    const hud = new BrowserWindow({
      width,
      height,
      x,
      y,
      frame: false,
      transparent: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      movable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      hasShadow: true,
      backgroundColor: '#00000000',
      show: false,
      webPreferences: {
        preload: this.opts.getPreloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    if (process.platform === 'darwin') {
      hud.setAlwaysOnTop(true, 'floating');
      hud.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    } else {
      hud.setAlwaysOnTop(true, 'screen-saver');
    }

    hud.once('ready-to-show', () => {
      if (!hud.isDestroyed() && !this.opts.isExamLocked()) {
        hud.showInactive();
      }
    });

    hud.webContents.on('did-finish-load', () => {
      if (this.lastHudState) {
        this.send('hud:state', this.lastHudState);
      }
    });

    hud.on('closed', () => {
      this.hudWindow = null;
      this.opts.onTrayRefreshNeeded();
    });

    if (this.opts.devServerUrl) {
      const cleanBase = this.opts.devServerUrl.replace(/\/+$/, '');
      void hud.loadURL(`${cleanBase}/#/hud`);
    } else {
      void hud.loadFile(this.opts.getDistIndexPath(), { hash: '/hud' });
    }

    this.hudWindow = hud;
    this.opts.onTrayRefreshNeeded();
    return hud;
  }

  public toggle(desiredOpen?: boolean): { ok: boolean; open: boolean } {
    const nextOpen =
      typeof desiredOpen === 'boolean' ? desiredOpen : !this.isOpen();

    if (nextOpen) {
      this.createOrShow();
      this.opts.onTrayRefreshNeeded();
      return { ok: true, open: true };
    }

    if (this.hudWindow && !this.hudWindow.isDestroyed()) {
      this.hudWindow.hide();
    }
    this.opts.onTrayRefreshNeeded();
    return { ok: true, open: false };
  }

  public hideForExamLock(alreadyLocked: boolean): void {
    if (!alreadyLocked && this.isOpen() && this.hudWindow) {
      this.wasOpenBeforeLock = true;
      this.hudWindow.hide();
    }
  }

  public restoreAfterExamLock(): void {
    if (this.wasOpenBeforeLock && this.hudWindow && !this.hudWindow.isDestroyed()) {
      this.hudWindow.showInactive();
    }
    this.wasOpenBeforeLock = false;
  }

  public closeIfOpen(): void {
    if (this.hudWindow && !this.hudWindow.isDestroyed()) {
      this.hudWindow.close();
      this.hudWindow = null;
    }
  }
}
