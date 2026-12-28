// ============================================================================
// Local PC Study Folder Vault (Mount, Scan, Safe Read, Markdown Sync, Reveal)
// ============================================================================

import { app, dialog, shell, type BrowserWindow } from 'electron';
import crypto from 'node:crypto';
import type fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  LocalVaultFile,
  LocalVaultFileExt,
  LocalVaultReadResult,
  LocalVaultScanResult,
  StudyAppState,
} from '../../src/types/index';

export type VaultStateLoader = () => Promise<StudyAppState | null>;

const authorizedVaultRoots = new Set<string>();

const MAX_VAULT_SCAN_DEPTH = 5;
const MAX_VAULT_SCAN_FILES = 500;
const MAX_VAULT_TEXT_READ_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_VAULT_BINARY_READ_BYTES = 25 * 1024 * 1024; // 25 MB
const VAULT_SYNC_NOTES_DIR = '青禾同步笔记';

const VAULT_TEXT_EXTS = new Set<LocalVaultFileExt>(['md', 'markdown', 'txt']);
const VAULT_BINARY_EXTS = new Set<LocalVaultFileExt>([
  'pdf',
  'docx',
  'pptx',
  'png',
  'jpg',
  'jpeg',
  'webp',
]);
const VAULT_ALLOWED_EXTS = new Set<LocalVaultFileExt>([
  ...VAULT_TEXT_EXTS,
  ...VAULT_BINARY_EXTS,
]);
const VAULT_IGNORED_ENTRIES = new Set([
  '.git',
  'node_modules',
  '.DS_Store',
  '__MACOSX',
]);
const INVALID_FILENAME_CHARS_RE = /[<>:"|?*\x00-\x1f]/;

export function normalizePathForCompare(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export async function resolveCanonicalPath(targetPath: string): Promise<string> {
  const resolved = path.resolve(targetPath);
  try {
    return await fs.realpath(resolved);
  } catch {
    return resolved;
  }
}

export function isPathInsideRoot(candidatePath: string, rootPath: string): boolean {
  const normalizedCandidate = normalizePathForCompare(candidatePath);
  const normalizedRoot = normalizePathForCompare(rootPath);
  if (normalizedCandidate === normalizedRoot) return true;
  const rel = path.relative(normalizedRoot, normalizedCandidate);
  if (!rel) return true;
  if (
    rel === '..' ||
    rel.startsWith(`..${path.sep}`) ||
    rel.startsWith('../')
  ) {
    return false;
  }
  return !path.isAbsolute(rel);
}

export function isInsideAuthorizedVault(candidatePath: string): boolean {
  for (const root of authorizedVaultRoots) {
    if (isPathInsideRoot(candidatePath, root)) {
      return true;
    }
  }
  return false;
}

export async function registerAuthorizedVaultRoot(
  folderPath: string
): Promise<string | null> {
  const trimmed = String(folderPath ?? '').trim();
  if (!trimmed) return null;
  try {
    const resolved = path.resolve(trimmed);
    const canonical = await fs.realpath(resolved);
    const stat = await fs.stat(canonical);
    if (!stat.isDirectory()) return null;
    authorizedVaultRoots.add(canonical);
    return canonical;
  } catch {
    return null;
  }
}

export async function hydrateAuthorizedVaultRootsFromDisk(
  loadSavedState: VaultStateLoader
): Promise<void> {
  try {
    const savedState = await loadSavedState();
    if (
      savedState?.localVaultPath &&
      typeof savedState.localVaultPath === 'string'
    ) {
      await registerAuthorizedVaultRoot(savedState.localVaultPath);
    }
  } catch {
    // Ignore startup hydration errors
  }
}

function createVaultFileId(rootPath: string, relativePath: string): string {
  const digest = crypto
    .createHash('sha1')
    .update(`${normalizePathForCompare(rootPath)}::${relativePath}`)
    .digest('hex')
    .slice(0, 12);
  return `vault_${digest}`;
}

export async function handleSelectLocalFolder(
  getMainWindow: () => BrowserWindow | null
): Promise<{
  ok: boolean;
  path?: string;
  canceled?: boolean;
  message?: string;
}> {
  try {
    const dialogOptions: Electron.OpenDialogOptions = {
      title: '选择本地学习资料文件夹（如 28考研资料）',
      properties: ['openDirectory', 'createDirectory'],
    };
    const mainWindow = getMainWindow();
    const result =
      mainWindow && !mainWindow.isDestroyed()
        ? await dialog.showOpenDialog(mainWindow, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

    if (result.canceled || result.filePaths.length === 0) {
      return {
        ok: false,
        canceled: true,
        message: '已取消选择文件夹。',
      };
    }

    const selected = result.filePaths[0];
    const canonical = await registerAuthorizedVaultRoot(selected);
    if (!canonical) {
      return {
        ok: false,
        message: '所选路径无法访问或不是有效目录，请重新选择。',
      };
    }

    return {
      ok: true,
      path: canonical,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: `打开系统文件夹选择窗口失败：${message}`,
    };
  }
}

export async function handleScanLocalFolder(
  folderPath: string
): Promise<LocalVaultScanResult> {
  const scannedAt = new Date().toISOString();
  const rawInput = String(folderPath ?? '').trim();
  if (!rawInput) {
    return {
      ok: false,
      rootPath: '',
      files: [],
      scannedAt,
      message: '未提供有效的本地学习资料文件夹路径。',
    };
  }

  const canonicalRoot = await registerAuthorizedVaultRoot(rawInput);
  if (!canonicalRoot) {
    return {
      ok: false,
      rootPath: rawInput,
      files: [],
      scannedAt,
      message: '目标文件夹不存在、已被移动或当前无访问权限。',
    };
  }

  const files: LocalVaultFile[] = [];
  const visitedDirs = new Set<string>();
  let truncated = false;

  const collectFile = (
    fullPath: string,
    name: string,
    stat: fsSync.Stats
  ): void => {
    const rawExt = path.extname(name).slice(1).toLowerCase();
    if (!VAULT_ALLOWED_EXTS.has(rawExt as LocalVaultFileExt)) {
      return;
    }
    const ext = rawExt as LocalVaultFileExt;
    const relativePath = path
      .relative(canonicalRoot, fullPath)
      .split(path.sep)
      .join('/');
    const segments = relativePath.split('/').filter(Boolean);
    const folderGroup = segments.length > 1 ? segments[0] : '根目录';

    files.push({
      id: createVaultFileId(canonicalRoot, relativePath),
      name,
      relativePath,
      absolutePath: fullPath,
      folderGroup,
      ext,
      sizeBytes: stat.size,
      modifiedAt: stat.mtime.toISOString(),
    });
  };

  const walkDirectory = async (
    currentDir: string,
    depth: number
  ): Promise<void> => {
    if (files.length >= MAX_VAULT_SCAN_FILES) {
      truncated = true;
      return;
    }

    let canonicalDir: string;
    try {
      canonicalDir = await fs.realpath(currentDir);
    } catch {
      return;
    }

    if (!isPathInsideRoot(canonicalDir, canonicalRoot)) {
      return;
    }

    const dirKey = normalizePathForCompare(canonicalDir);
    if (visitedDirs.has(dirKey)) {
      return;
    }
    visitedDirs.add(dirKey);

    let entries: fsSync.Dirent[];
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (files.length >= MAX_VAULT_SCAN_FILES) {
        truncated = true;
        break;
      }

      const name = entry.name;
      if (
        !name ||
        VAULT_IGNORED_ENTRIES.has(name) ||
        name.startsWith('~$')
      ) {
        continue;
      }

      const fullPath = path.join(currentDir, name);

      if (entry.isDirectory()) {
        if (name.startsWith('.')) {
          continue;
        }
        if (depth < MAX_VAULT_SCAN_DEPTH) {
          await walkDirectory(fullPath, depth + 1);
        }
        continue;
      }

      if (entry.isSymbolicLink()) {
        if (name.startsWith('.')) {
          continue;
        }
        try {
          const linkRealPath = await fs.realpath(fullPath);
          if (!isPathInsideRoot(linkRealPath, canonicalRoot)) {
            continue;
          }
          const linkStat = await fs.stat(linkRealPath);
          if (linkStat.isDirectory()) {
            if (depth < MAX_VAULT_SCAN_DEPTH) {
              await walkDirectory(fullPath, depth + 1);
            }
          } else if (linkStat.isFile()) {
            collectFile(fullPath, name, linkStat);
          }
        } catch {
          // Skip broken or inaccessible symlinks
        }
        continue;
      }

      if (entry.isFile()) {
        if (name.startsWith('.')) {
          continue;
        }
        const rawExt = path.extname(name).slice(1).toLowerCase();
        if (!VAULT_ALLOWED_EXTS.has(rawExt as LocalVaultFileExt)) {
          continue;
        }
        try {
          const stat = await fs.stat(fullPath);
          if (stat.isFile()) {
            collectFile(fullPath, name, stat);
          }
        } catch {
          // Skip unreadable files
        }
      }
    }
  };

  await walkDirectory(canonicalRoot, 0);

  files.sort((a, b) => {
    const groupCmp = a.folderGroup.localeCompare(b.folderGroup, 'zh-CN');
    if (groupCmp !== 0) return groupCmp;
    const timeCmp = Date.parse(b.modifiedAt) - Date.parse(a.modifiedAt);
    if (timeCmp !== 0) return timeCmp;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  return {
    ok: true,
    rootPath: canonicalRoot,
    files,
    scannedAt: new Date().toISOString(),
    ...(truncated
      ? {
          message: `已扫描前 ${MAX_VAULT_SCAN_FILES} 个学习资料文件（达到单次扫描上限）。`,
        }
      : {}),
  };
}

export async function handleReadLocalFile(
  absolutePath: string,
  loadSavedState: VaultStateLoader
): Promise<LocalVaultReadResult> {
  const rawInput = String(absolutePath ?? '').trim();
  const fallbackName = rawInput ? path.basename(rawInput) : '';
  const fallbackExt = fallbackName
    ? path.extname(fallbackName).slice(1).toLowerCase()
    : '';

  if (!rawInput) {
    return {
      ok: false,
      fileName: '',
      ext: '',
      sizeBytes: 0,
      message: '未提供有效的文件路径。',
    };
  }

  if (authorizedVaultRoots.size === 0) {
    await hydrateAuthorizedVaultRootsFromDisk(loadSavedState);
  }

  if (authorizedVaultRoots.size === 0) {
    return {
      ok: false,
      fileName: fallbackName,
      ext: fallbackExt,
      sizeBytes: 0,
      message: '尚未挂载本地学习资料文件夹，无法读取本地文件。',
    };
  }

  const resolvedPath = path.resolve(rawInput);
  if (!isInsideAuthorizedVault(resolvedPath)) {
    return {
      ok: false,
      fileName: fallbackName,
      ext: fallbackExt,
      sizeBytes: 0,
      message: '安全策略拦截：目标文件不在已挂载的本地学习资料文件夹范围内。',
    };
  }

  let canonicalFile: string;
  try {
    canonicalFile = await fs.realpath(resolvedPath);
  } catch {
    return {
      ok: false,
      fileName: fallbackName,
      ext: fallbackExt,
      sizeBytes: 0,
      message: '文件不存在或已被移除，请刷新扫描文件夹。',
    };
  }

  if (!isInsideAuthorizedVault(canonicalFile)) {
    return {
      ok: false,
      fileName: fallbackName,
      ext: fallbackExt,
      sizeBytes: 0,
      message: '安全策略拦截：符号链接指向已挂载学习资料文件夹之外。',
    };
  }

  const fileName = path.basename(canonicalFile);
  const ext = path.extname(fileName).slice(1).toLowerCase();

  let stat: fsSync.Stats;
  try {
    stat = await fs.stat(canonicalFile);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      fileName,
      ext,
      sizeBytes: 0,
      message: `无法读取文件元信息：${message}`,
    };
  }

  if (!stat.isFile()) {
    return {
      ok: false,
      fileName,
      ext,
      sizeBytes: 0,
      message: '目标路径是文件夹而非文件。',
    };
  }

  if (VAULT_TEXT_EXTS.has(ext as LocalVaultFileExt)) {
    if (stat.size > MAX_VAULT_TEXT_READ_BYTES) {
      return {
        ok: false,
        fileName,
        ext,
        sizeBytes: stat.size,
        message: '文本文件超过 2 MB 安全读取上限，请拆分后再导入。',
      };
    }
    try {
      const text = await fs.readFile(canonicalFile, 'utf8');
      return {
        ok: true,
        fileName,
        ext,
        text,
        sizeBytes: stat.size,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        fileName,
        ext,
        sizeBytes: stat.size,
        message: `读取文本文件失败：${message}`,
      };
    }
  }

  if (VAULT_BINARY_EXTS.has(ext as LocalVaultFileExt)) {
    if (stat.size > MAX_VAULT_BINARY_READ_BYTES) {
      return {
        ok: false,
        fileName,
        ext,
        sizeBytes: stat.size,
        message: 'PDF、Office 文档（.docx / .pptx）或图片文件超过 25 MB 安全读取上限。',
      };
    }
    try {
      const buffer = await fs.readFile(canonicalFile);
      return {
        ok: true,
        fileName,
        ext,
        base64: buffer.toString('base64'),
        sizeBytes: stat.size,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        fileName,
        ext,
        sizeBytes: stat.size,
        message: `读取文件数据失败：${message}`,
      };
    }
  }

  return {
    ok: false,
    fileName,
    ext,
    sizeBytes: stat.size,
    message: `暂不支持读取此文件格式 (.${ext || 'unknown'})。`,
  };
}

export async function handleWriteLocalMarkdown(
  folderPath: string,
  relativeFileName: string,
  content: string,
  loadSavedState: VaultStateLoader
): Promise<{ ok: boolean; savedPath?: string; message?: string }> {
  const rawFolder = String(folderPath ?? '').trim();
  const rawRelative = String(relativeFileName ?? '').trim();

  if (!rawFolder) {
    return { ok: false, message: '未指定要同步的本地学习资料文件夹。' };
  }
  if (!rawRelative) {
    return { ok: false, message: '未指定 Markdown 文件名。' };
  }

  if (authorizedVaultRoots.size === 0) {
    await hydrateAuthorizedVaultRootsFromDisk(loadSavedState);
  }

  let canonicalFolder: string;
  try {
    canonicalFolder = await fs.realpath(path.resolve(rawFolder));
    const stat = await fs.stat(canonicalFolder);
    if (!stat.isDirectory()) {
      return { ok: false, message: '目标同步路径不是有效文件夹。' };
    }
  } catch {
    return { ok: false, message: '目标本地学习资料文件夹不存在或无法访问。' };
  }

  if (!isInsideAuthorizedVault(canonicalFolder)) {
    return {
      ok: false,
      message: '安全策略拦截：目标文件夹未经过用户授权挂载。',
    };
  }

  if (
    rawRelative.includes('\0') ||
    path.isAbsolute(rawRelative) ||
    /^[a-zA-Z]:/.test(rawRelative) ||
    rawRelative.startsWith('/') ||
    rawRelative.startsWith('\\')
  ) {
    return {
      ok: false,
      message: '安全策略拦截：文件名不得为绝对路径或包含非法字符。',
    };
  }

  const rawSegments = rawRelative.replace(/\\/g, '/').split('/');
  if (rawSegments.some((seg) => seg === '..' || seg === '.')) {
    return {
      ok: false,
      message: '安全策略拦截：禁止在相对文件名中使用路径穿越片段（..）。',
    };
  }

  const segments = rawSegments.filter(Boolean);
  if (segments[0] === VAULT_SYNC_NOTES_DIR) {
    segments.shift();
  }

  if (segments.length === 0) {
    return { ok: false, message: 'Markdown 文件名不能为空。' };
  }

  for (const seg of segments) {
    if (seg === '.' || seg === '..' || INVALID_FILENAME_CHARS_RE.test(seg)) {
      return {
        ok: false,
        message: `文件名包含不合法字符：${seg}`,
      };
    }
  }

  const lastIdx = segments.length - 1;
  const lastExt = path.extname(segments[lastIdx]).toLowerCase();
  if (!lastExt) {
    segments[lastIdx] = `${segments[lastIdx]}.md`;
  } else if (lastExt !== '.md' && lastExt !== '.markdown') {
    return {
      ok: false,
      message: '仅允许向同步目录写入 Markdown（.md / .markdown）笔记文件。',
    };
  }

  const syncRootDir = path.join(canonicalFolder, VAULT_SYNC_NOTES_DIR);
  const targetPath = path.resolve(syncRootDir, ...segments);

  if (
    !isPathInsideRoot(targetPath, syncRootDir) ||
    normalizePathForCompare(targetPath) === normalizePathForCompare(syncRootDir)
  ) {
    return {
      ok: false,
      message: '安全策略拦截：目标文件路径超出「青禾同步笔记」目录范围。',
    };
  }

  const targetDir = path.dirname(targetPath);
  const tempPath = `${targetPath}.tmp.${process.pid}.${Date.now()}`;

  try {
    await fs.mkdir(targetDir, { recursive: true });
    const canonicalTargetDir = await fs.realpath(targetDir);
    if (!isPathInsideRoot(canonicalTargetDir, canonicalFolder)) {
      return {
        ok: false,
        message: '安全策略拦截：同步笔记目录指向挂载目录之外。',
      };
    }

    await fs.writeFile(tempPath, String(content ?? ''), 'utf8');
    try {
      await fs.rename(tempPath, targetPath);
    } catch {
      // Fallback for Windows transient AV lock during atomic replace
      await fs.copyFile(tempPath, targetPath);
      await fs.unlink(tempPath).catch(() => undefined);
    }

    return {
      ok: true,
      savedPath: targetPath,
      message: `已同步笔记到 ${targetPath}`,
    };
  } catch (error) {
    await fs.unlink(tempPath).catch(() => undefined);
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: `写入本地 Markdown 笔记失败：${message}`,
    };
  }
}

export async function handleOpenPathInExplorer(
  targetPath: string,
  loadSavedState: VaultStateLoader
): Promise<{ ok: boolean; message?: string }> {
  const rawInput = String(targetPath ?? '').trim();
  if (!rawInput) {
    return { ok: false, message: '未提供要打开的路径。' };
  }

  if (authorizedVaultRoots.size === 0) {
    await hydrateAuthorizedVaultRootsFromDisk(loadSavedState);
  }

  let canonicalTarget: string;
  try {
    canonicalTarget = await fs.realpath(path.resolve(rawInput));
  } catch {
    return { ok: false, message: '目标文件或文件夹不存在。' };
  }

  const canonicalUserData = await resolveCanonicalPath(app.getPath('userData'));
  const isAllowed =
    isInsideAuthorizedVault(canonicalTarget) ||
    isPathInsideRoot(canonicalTarget, canonicalUserData);

  if (!isAllowed) {
    return {
      ok: false,
      message: '安全策略拦截：仅允许打开已挂载学习资料目录或应用数据目录。',
    };
  }

  try {
    const stat = await fs.stat(canonicalTarget);
    if (stat.isDirectory()) {
      const errMsg = await shell.openPath(canonicalTarget);
      if (errMsg) {
        return { ok: false, message: `打开文件夹失败：${errMsg}` };
      }
      return { ok: true, message: `已打开文件夹：${canonicalTarget}` };
    }
    shell.showItemInFolder(canonicalTarget);
    return { ok: true, message: `已在文件管理器中定位：${canonicalTarget}` };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, message: `唤起系统文件管理器失败：${message}` };
  }
}
