// ============================================================================
// Atomic JSON State Persistence & 7-Day Rolling Daily Backups
// ============================================================================

import { app } from 'electron';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  isSupportedStateVersion,
  isValidStudyAppStateObject,
} from '../../src/services/studyArchive';
import type {
  StateBackupSnapshotInfo,
  StudyAppState,
} from '../../src/types/index';
import { isPathInsideRoot, registerAuthorizedVaultRoot } from './localVault';

export const STATE_FILENAME = 'qinghe-study-state.json';
export const ROLLING_BACKUPS_DIRNAME = 'backups';
export const DEFAULT_ROLLING_BACKUP_FILENAME_RE =
  /^qinghe-backup-\d{4}-\d{2}-\d{2}\.json$/;
export const DEFAULT_MAX_ROLLING_BACKUPS = 7;

export interface RestoreBackupOptions {
  filenamePattern?: RegExp;
  verifyContainment?: (
    canonicalTarget: string,
    canonicalBackupsDir: string
  ) => boolean;
}

export interface ListBackupsOptions {
  filenamePattern?: RegExp;
  maxBackups?: number;
}

let lastKnownMultiMonitorLockMask = true;

export function getLastKnownMultiMonitorLockMask(): boolean {
  return lastKnownMultiMonitorLockMask;
}

export function setLastKnownMultiMonitorLockMask(enabled: boolean): void {
  lastKnownMultiMonitorLockMask = enabled;
}

export function getStateFilePath(): string {
  return path.join(app.getPath('userData'), STATE_FILENAME);
}

export function getRollingBackupsDir(): string {
  return path.join(app.getPath('userData'), ROLLING_BACKUPS_DIRNAME);
}

export function getLocalDateKey(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function parseRecoverableState(content: string): StudyAppState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return null;
  }
  // A newer archive must never be replaced by a snapshot from an older release.
  if (
    parsed &&
    typeof parsed === 'object' &&
    'version' in parsed &&
    !isSupportedStateVersion(parsed.version)
  ) {
    throw new Error('当前版本不支持此学习档案，请使用匹配的版本打开。');
  }
  return isValidStudyAppStateObject(parsed) ? parsed : null;
}

// A load may recover the primary. Keep it ordered with restores, saves and their daily snapshots.
let pendingStateIO = Promise.resolve();

export function queueStateIO<T>(operation: () => Promise<T>): Promise<T> {
  const result = pendingStateIO.then(operation);
  pendingStateIO = result.then(() => undefined, () => undefined);
  return result;
}

export async function writeFileAtomically(
  filePath: string,
  content: string
): Promise<void> {
  const dir = path.dirname(filePath);
  const tempPath = `${filePath}.tmp.${crypto.randomUUID()}`;
  await fs.mkdir(dir, { recursive: true });
  try {
    await fs.writeFile(tempPath, content, 'utf8');
    await fs.rename(tempPath, filePath);
  } catch (error) {
    await fs.unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

export async function writeRollingDailyBackup(
  serializedState: string,
  maxRollingBackups = DEFAULT_MAX_ROLLING_BACKUPS,
  filenamePattern = DEFAULT_ROLLING_BACKUP_FILENAME_RE
): Promise<void> {
  const backupsDir = getRollingBackupsDir();
  const todayFile = `qinghe-backup-${getLocalDateKey()}.json`;
  const targetPath = path.join(backupsDir, todayFile);

  await writeFileAtomically(targetPath, serializedState);

  const entries = await fs.readdir(backupsDir);
  const backupFiles = entries
    .filter((name) => filenamePattern.test(name))
    .sort((a, b) => b.localeCompare(a));

  if (backupFiles.length > maxRollingBackups) {
    const toDelete = backupFiles.slice(maxRollingBackups);
    for (const staleFile of toDelete) {
      await fs.unlink(path.join(backupsDir, staleFile)).catch(() => undefined);
    }
  }
}

export async function recoverFromNewestRollingBackup(
  primaryFilePath: string,
  preservePrimary: boolean,
  filenamePattern = DEFAULT_ROLLING_BACKUP_FILENAME_RE
): Promise<StudyAppState | null> {
  const backupsDir = getRollingBackupsDir();
  let entries: string[];
  try {
    entries = await fs.readdir(backupsDir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    entries = [];
  }

  const backupFiles = entries
    .filter((name) => filenamePattern.test(name))
    .sort((a, b) => b.localeCompare(a));

  if (!preservePrimary && backupFiles.length === 0) return null;
  for (const fileName of backupFiles) {
    const canonicalBackupsDir = await fs.realpath(backupsDir);
    const candidatePath = await fs.realpath(path.join(backupsDir, fileName));
    if (!isPathInsideRoot(candidatePath, canonicalBackupsDir)) continue;
    const content = await fs.readFile(candidatePath, 'utf8');
    const parsed = parseRecoverableState(content);
    if (!parsed) continue;

    // Keep the primary in place until a valid replacement and a safety copy both exist.
    if (preservePrimary) {
      const backupPath = `${primaryFilePath}.corrupt.${Date.now()}.bak`;
      await fs.copyFile(primaryFilePath, backupPath, fsSync.constants.COPYFILE_EXCL);
    }
    await writeFileAtomically(primaryFilePath, content);
    return parsed;
  }

  throw new Error('学习档案已损坏，未找到可用的本地备份，已停止自动保存。');
}

export async function handleListStateBackups(
  options: ListBackupsOptions = {}
): Promise<StateBackupSnapshotInfo[]> {
  const filenamePattern =
    options.filenamePattern ?? DEFAULT_ROLLING_BACKUP_FILENAME_RE;
  const maxBackups = options.maxBackups ?? DEFAULT_MAX_ROLLING_BACKUPS;
  const backupsDir = getRollingBackupsDir();
  let entries: string[];
  try {
    entries = await fs.readdir(backupsDir);
  } catch {
    return [];
  }

  const backupFiles = entries
    .filter((name) => filenamePattern.test(name))
    .sort((a, b) => b.localeCompare(a))
    .slice(0, maxBackups);

  const snapshots: StateBackupSnapshotInfo[] = [];
  for (const fileName of backupFiles) {
    const match = fileName.match(/^qinghe-backup-(\d{4}-\d{2}-\d{2})\.json$/);
    if (!match) continue;
    const fullPath = path.join(backupsDir, fileName);
    try {
      const [stat, content] = await Promise.all([
        fs.stat(fullPath),
        fs.readFile(fullPath, 'utf8'),
      ]);
      if (!stat.isFile()) continue;
      const parsed: unknown = JSON.parse(content);
      if (!isValidStudyAppStateObject(parsed)) continue;

      snapshots.push({
        fileName,
        dateKey: match[1],
        savedAt:
          typeof parsed.lastSyncedAt === 'string' && parsed.lastSyncedAt
            ? parsed.lastSyncedAt
            : stat.mtime.toISOString(),
        sizeBytes: stat.size,
        streakDays: Number(parsed.studentProfile?.streakDays) || 0,
        mistakesCount: Array.isArray(parsed.mistakes)
          ? parsed.mistakes.length
          : 0,
        questionsCount: Array.isArray(parsed.questions)
          ? parsed.questions.length
          : 0,
        profileMode: parsed.profileMode === 'demo' ? 'demo' : 'formal',
      });
    } catch {
      // Skip unreadable or malformed backup files
    }
  }

  return snapshots;
}

export async function handleRestoreStateBackup(
  fileName: string,
  options: RestoreBackupOptions = {}
): Promise<{ ok: boolean; state?: StudyAppState; error?: string }> {
  const filenamePattern =
    options.filenamePattern ?? DEFAULT_ROLLING_BACKUP_FILENAME_RE;
  const verifyContainment = options.verifyContainment ?? isPathInsideRoot;
  const cleanName = String(fileName ?? '').trim();
  if (!filenamePattern.test(cleanName)) {
    return {
      ok: false,
      error: '非法快照文件名，已拒绝恢复请求。',
    };
  }

  const backupsDir = getRollingBackupsDir();
  const candidatePath = path.join(backupsDir, cleanName);
  if (!isPathInsideRoot(candidatePath, backupsDir)) {
    return {
      ok: false,
      error: '安全策略拦截：快照路径超出备份目录范围。',
    };
  }

  let canonicalBackupsDir: string;
  let canonicalTarget: string;
  try {
    canonicalBackupsDir = await fs.realpath(backupsDir);
    canonicalTarget = await fs.realpath(candidatePath);
  } catch {
    return {
      ok: false,
      error: '指定的本地快照文件不存在或已被移除。',
    };
  }

  if (!verifyContainment(canonicalTarget, canonicalBackupsDir)) {
    return {
      ok: false,
      error: '安全策略拦截：快照符号链接指向备份目录之外。',
    };
  }

  try {
    const content = await fs.readFile(canonicalTarget, 'utf8');
    const parsed: unknown = JSON.parse(content);
    if (!isValidStudyAppStateObject(parsed)) {
      return {
        ok: false,
        error: '该快照文件内容不完整或已损坏，无法恢复。',
      };
    }

    // The renderer first combines the snapshot with current device settings.
    // Only its validated save may replace the primary, never the raw snapshot.
    return { ok: true, state: parsed };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      error: `读取或恢复本地快照失败：${message}`,
    };
  }
}

export async function readStateFromDisk(): Promise<StudyAppState | null> {
  const filePath = getStateFilePath();
  let content: string | null = null;
  try {
    content = await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const primary = content === null ? null : parseRecoverableState(content);
  const parsed =
    primary ?? (await recoverFromNewestRollingBackup(filePath, content !== null));
  if (!parsed) return null;
  if (typeof parsed.supervision?.multiMonitorLockMask === 'boolean') {
    lastKnownMultiMonitorLockMask = parsed.supervision.multiMonitorLockMask;
  }
  if (typeof parsed.localVaultPath === 'string' && parsed.localVaultPath.trim()) {
    await registerAuthorizedVaultRoot(parsed.localVaultPath);
  }
  return parsed;
}

export function loadStateFromDisk(): Promise<StudyAppState | null> {
  return queueStateIO(readStateFromDisk);
}

export async function saveStateToDisk(
  state: StudyAppState
): Promise<{ ok: boolean; error?: string }> {
  if (!isValidStudyAppStateObject(state)) {
    return { ok: false, error: '学习档案结构或版本无效，已保留原存档。' };
  }
  const filePath = getStateFilePath();
  try {
    const multiMonitorLockMask = state.supervision?.multiMonitorLockMask;
    const serialized = JSON.stringify(state, null, 2);
    await queueStateIO(async () => {
      await writeFileAtomically(filePath, serialized);
      if (typeof multiMonitorLockMask === 'boolean') {
        lastKnownMultiMonitorLockMask = multiMonitorLockMask;
      }
      await writeRollingDailyBackup(serialized).catch(() => undefined);
    });
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
}
