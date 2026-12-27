import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadStateFromDisk, saveStateToDisk } from '../../electron/main';
import { createDemoStudyState, createFreshFormalStudyState } from '../data/seedData';

let userData: string;
let primary: string;
let snapshot: string;

// Run the disk loader without starting Electron, its OS services or the IPC bridge.
vi.mock('electron', () => ({
  app: {
    requestSingleInstanceLock: () => false,
    quit: () => {},
    getPath: () => userData,
  },
}));

beforeEach(async () => {
  userData = await fs.mkdtemp(path.join(os.tmpdir(), 'qh-desktop-state-'));
  primary = path.join(userData, 'qinghe-study-state.json');
  snapshot = path.join(userData, 'backups', 'qinghe-backup-2026-12-26.json');
  await fs.mkdir(path.dirname(snapshot));
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(userData, { recursive: true, force: true });
});

describe('Desktop archive safety', () => {
  it('keeps the last save in the primary and daily snapshot when switching profiles in one millisecond', async () => {
    const demo = createDemoStudyState();
    const formal = createFreshFormalStudyState();
    formal.studentProfile.streakDays = 42;
    vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    const writes = await Promise.all([demo, formal, demo, formal].map(saveStateToDisk));
    expect(writes.every((result) => result.ok)).toBe(true);
    const [daily] = await fs.readdir(path.dirname(snapshot));
    for (const file of [primary, path.join(path.dirname(snapshot), daily)]) {
      const saved = JSON.parse(await fs.readFile(file, 'utf8'));
      expect(saved.profileMode).toBe('formal');
      expect(saved.studentProfile.streakDays).toBe(42);
    }
  });

  it('preserves the previous archive on failed replacement and accepts the next save', async () => {
    const original = JSON.stringify(createFreshFormalStudyState());
    await fs.writeFile(primary, original);
    vi.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('rename failed'));
    const state = createDemoStudyState();
    expect((await saveStateToDisk(state)).ok).toBe(false);
    expect(await fs.readFile(primary, 'utf8')).toBe(original);
    expect((await saveStateToDisk(state)).ok).toBe(true);
    expect((await loadStateFromDisk())?.profileMode).toBe('demo');
  });

  it('distinguishes a new install from a damaged archive without a usable snapshot', async () => {
    await expect(loadStateFromDisk()).resolves.toBeNull();
    await fs.writeFile(primary, '{"version":4');
    await expect(loadStateFromDisk()).rejects.toThrow();
    await fs.writeFile(snapshot, '{"version":4,"courses":[],"nodes":[]}');
    await expect(loadStateFromDisk()).rejects.toThrow();
    expect(await fs.readFile(primary, 'utf8')).toBe('{"version":4');
  });

  it('does not roll back a readable archive after a transient disk error', async () => {
    const current = createFreshFormalStudyState();
    await fs.writeFile(snapshot, JSON.stringify(current));
    current.studentProfile.streakDays = 42;
    await fs.writeFile(primary, JSON.stringify(current));
    vi.spyOn(fs, 'readFile').mockRejectedValueOnce(Object.assign(new Error('I/O error'), { code: 'EIO' }));
    await expect(loadStateFromDisk()).rejects.toThrow();
    expect((await loadStateFromDisk())?.studentProfile.streakDays).toBe(42);
  });

  it('leaves a newer schema intact even when an older valid backup exists', async () => {
    const state = createFreshFormalStudyState();
    const future = JSON.stringify({ ...state, version: 5 });
    await fs.writeFile(primary, future);
    await fs.writeFile(snapshot, JSON.stringify(state));
    await expect(loadStateFromDisk()).rejects.toThrow();
    expect(await fs.readFile(primary, 'utf8')).toBe(future);
  });

  it('does not replace a damaged archive when its safety copy fails', async () => {
    await fs.writeFile(primary, '{"version":4');
    await fs.writeFile(snapshot, JSON.stringify(createFreshFormalStudyState()));
    vi.spyOn(fs, 'copyFile').mockRejectedValueOnce(new Error('copy failed'));
    await expect(loadStateFromDisk()).rejects.toThrow('copy failed');
    expect(await fs.readFile(primary, 'utf8')).toBe('{"version":4');
  });

  it('recovers a missing primary from a usable snapshot', async () => {
    const archive = JSON.stringify(createFreshFormalStudyState());
    await fs.writeFile(snapshot, archive);
    await expect(loadStateFromDisk()).resolves.not.toBeNull();
    expect(await fs.readFile(primary, 'utf8')).toBe(archive);
  });

  it.each([3, 4])('restores a v%i snapshot and retains the damaged original', async (version) => {
    const archive = JSON.stringify({ ...createFreshFormalStudyState(), version });
    await fs.writeFile(primary, '{"version":4');
    await fs.writeFile(snapshot, archive);
    expect((await loadStateFromDisk())?.version).toBe(version);
    expect(await fs.readFile(primary, 'utf8')).toBe(archive);
    const preserved = (await fs.readdir(userData)).find((name) => name.endsWith('.bak'));
    expect(await fs.readFile(path.join(userData, preserved!), 'utf8')).toBe('{"version":4');
  });
});
