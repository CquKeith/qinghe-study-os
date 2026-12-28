import type { CloudSyncConfig } from '../types';
import { desktopBridge } from './desktopBridge';

export const GITHUB_GIST_BACKUP_FILENAME = 'qinghe-study-os-backup.json';
export const DEFAULT_WEBDAV_URL = 'https://dav.jianguoyun.com/dav/';
export const DEFAULT_WEBDAV_FILE_PATH = 'QingHeStudyOS/study-state.json';

function encodeUtf8Base64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function normalizeHttpUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

function isValidHttpUrl(url: string): boolean {
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(url);
}

function normalizeWebDavPathSegments(rawPath: string): string[] {
  const cleaned = (rawPath || DEFAULT_WEBDAV_FILE_PATH)
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
  const segments = cleaned
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '.' && s !== '..');
  if (segments.length === 0) {
    return DEFAULT_WEBDAV_FILE_PATH.split('/');
  }
  return segments;
}

function extractGistId(rawGistId: string): string {
  const trimmed = rawGistId.trim();
  if (!trimmed) return '';
  // Allow users to paste a full gist.github.com URL or just the raw Gist ID
  const urlMatch = trimmed.match(/gist\.github\.com\/(?:[^/]+\/)?([a-f0-9]+)/i);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }
  return trimmed.replace(/^\/+|\/+$/g, '');
}

function buildWebDavAuthHeader(username: string, password: string): string {
  return `Basic ${encodeUtf8Base64(`${username}:${password}`)}`;
}

function buildGitHubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json; charset=utf-8',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'QingHe-StudyOS',
  };
}

function parseGitHubErrorMessage(bodyText: string, status: number): string {
  try {
    const parsed = JSON.parse(bodyText) as { message?: string };
    if (parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message.trim();
    }
  } catch {
    // Ignore non-JSON error body
  }
  return `HTTP ${status}`;
}

async function ensureWebDavParentFolders(
  baseUrl: string,
  segments: string[],
  authHeader: string
): Promise<{ ok: boolean; message?: string }> {
  if (segments.length <= 1) return { ok: true };

  for (let i = 0; i < segments.length - 1; i += 1) {
    const encodedDir = segments
      .slice(0, i + 1)
      .map((s) => encodeURIComponent(s))
      .join('/');
    const dirUrl = `${baseUrl}/${encodedDir}/`;
    const res = await desktopBridge.cloudSyncRequest({
      url: dirUrl,
      method: 'MKCOL',
      headers: {
        Authorization: authHeader,
      },
    });

    // WebDAV MKCOL: 201 Created, 200/204 OK, 405 Method Not Allowed (already exists),
    // 409 Conflict (already exists on some servers), 301/302 redirect for existing dir
    const tolerable =
      res.ok ||
      res.status === 200 ||
      res.status === 201 ||
      res.status === 204 ||
      res.status === 301 ||
      res.status === 405 ||
      res.status === 409;

    if (!tolerable) {
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          message: `WebDAV 鉴权失败（HTTP ${res.status}），请确认账号与坚果云「应用专用密码」填写正确。`,
        };
      }
      if (res.status === 0) {
        return {
          ok: false,
          message: res.message || 'WebDAV 网络请求失败，请检查网络连接或在桌面客户端中使用。',
        };
      }
      return {
        ok: false,
        message: `创建 WebDAV 目录失败（HTTP ${res.status}）：${res.message || dirUrl}`,
      };
    }
  }

  return { ok: true };
}

/**
 * Push serialized StudyAppState JSON snapshot to WebDAV (e.g. Jianguoyun) or GitHub Private Gist.
 */
export async function pushStateToCloud(
  config: CloudSyncConfig,
  serializedStateJson: string
): Promise<{ ok: boolean; gistId?: string; message: string }> {
  if (config.provider === 'none') {
    return {
      ok: false,
      message: '当前云同步模式为「仅存本机」，请先选择 WebDAV（坚果云）或 GitHub 私有 Gist。',
    };
  }

  if (config.provider === 'webdav') {
    const baseUrl = normalizeHttpUrl(config.webdavUrl || '');
    const username = (config.webdavUsername || '').trim();
    const password = (config.webdavPassword || '').trim();

    if (!isValidHttpUrl(baseUrl)) {
      return {
        ok: false,
        message: 'WebDAV 服务器地址无效，请填写以 https:// 开头的地址（如坚果云 https://dav.jianguoyun.com/dav/）。',
      };
    }
    if (!username || !password) {
      return {
        ok: false,
        message: '请先完整填写 WebDAV 账号与应用专用密码。',
      };
    }

    const segments = normalizeWebDavPathSegments(config.webdavFilePath);
    const encodedPath = segments.map((s) => encodeURIComponent(s)).join('/');
    const fileUrl = `${baseUrl}/${encodedPath}`;
    const authHeader = buildWebDavAuthHeader(username, password);

    const folderCheck = await ensureWebDavParentFolders(baseUrl, segments, authHeader);
    if (!folderCheck.ok) {
      return {
        ok: false,
        message: folderCheck.message || 'WebDAV 目录初始化失败。',
      };
    }

    const putRes = await desktopBridge.cloudSyncRequest({
      url: fileUrl,
      method: 'PUT',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: serializedStateJson,
    });

    const putOk =
      putRes.ok ||
      putRes.status === 200 ||
      putRes.status === 201 ||
      putRes.status === 204;

    if (!putOk) {
      if (putRes.status === 401 || putRes.status === 403) {
        return {
          ok: false,
          message: `WebDAV 上传鉴权失败（HTTP ${putRes.status}），请检查账号及应用专用密码权限。`,
        };
      }
      if (putRes.status === 0) {
        return {
          ok: false,
          message: putRes.message || 'WebDAV 上传受阻，请检查网络或切换至桌面版客户端执行同步。',
        };
      }
      return {
        ok: false,
        message: `WebDAV 上传失败（HTTP ${putRes.status}）：${putRes.message || '请稍后重试'}`,
      };
    }

    const sizeKb = Math.max(1, Math.round(new TextEncoder().encode(serializedStateJson).length / 1024));
    return {
      ok: true,
      message: `已上传学习快照至 WebDAV（${segments.join('/')} · ${sizeKb} KB）。`,
    };
  }

  // GitHub Private Gist
  const token = (config.githubToken || '').trim();
  if (!token) {
    return {
      ok: false,
      message: '请先填写具有 gist 权限的 GitHub Personal Access Token。',
    };
  }

  const existingGistId = extractGistId(config.gistId || '');
  const isUpdate = existingGistId.length > 0;
  const endpoint = isUpdate
    ? `https://api.github.com/gists/${encodeURIComponent(existingGistId)}`
    : 'https://api.github.com/gists';

  const payload = isUpdate
    ? {
        description: '青禾学律 QingHe StudyOS · 28 考研学习档案私有云快照',
        files: {
          [GITHUB_GIST_BACKUP_FILENAME]: {
            content: serializedStateJson,
          },
        },
      }
    : {
        description: '青禾学律 QingHe StudyOS · 28 考研学习档案私有云快照',
        public: false,
        files: {
          [GITHUB_GIST_BACKUP_FILENAME]: {
            content: serializedStateJson,
          },
        },
      };

  const res = await desktopBridge.cloudSyncRequest({
    url: endpoint,
    method: isUpdate ? 'PATCH' : 'POST',
    headers: buildGitHubHeaders(token),
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    if (res.status === 401) {
      return {
        ok: false,
        message: 'GitHub Token 无效或已过期，请重新生成包含 gist 权限的 PAT。',
      };
    }
    if (res.status === 403) {
      return {
        ok: false,
        message: 'GitHub 拒绝访问（HTTP 403），请确认 Token 已勾选 gist 权限且未超出速率限制。',
      };
    }
    if (res.status === 404 && isUpdate) {
      return {
        ok: false,
        message: `未找到 Gist（${existingGistId}），请核对 Gist ID 或将其清空以自动创建新的私有 Gist。`,
      };
    }
    if (res.status === 0) {
      return {
        ok: false,
        message: res.message || '连接 GitHub API 失败，请检查网络连接。',
      };
    }
    return {
      ok: false,
      message: `GitHub Gist 上传失败（${parseGitHubErrorMessage(res.bodyText, res.status)}）。`,
    };
  }

  let resolvedGistId = existingGistId;
  try {
    const parsed = JSON.parse(res.bodyText) as { id?: string };
    if (parsed && typeof parsed.id === 'string' && parsed.id.trim()) {
      resolvedGistId = parsed.id.trim();
    }
  } catch {
    // Keep existingGistId if response JSON parsing fails
  }

  const sizeKb = Math.max(1, Math.round(new TextEncoder().encode(serializedStateJson).length / 1024));
  return {
    ok: true,
    gistId: resolvedGistId || undefined,
    message: isUpdate
      ? `已更新 GitHub 私有 Gist 快照（${resolvedGistId.slice(0, 10)}… · ${sizeKb} KB）。`
      : `已创建 GitHub 私有 Gist 快照（ID：${resolvedGistId} · ${sizeKb} KB），跨设备填写此 ID 即可拉取。`,
  };
}

/**
 * Pull serialized StudyAppState JSON snapshot from WebDAV or GitHub Private Gist.
 */
export async function pullStateFromCloud(
  config: CloudSyncConfig
): Promise<{ ok: boolean; rawJson?: string; message: string }> {
  if (config.provider === 'none') {
    return {
      ok: false,
      message: '当前云同步模式为「仅存本机」，请先选择 WebDAV（坚果云）或 GitHub 私有 Gist。',
    };
  }

  if (config.provider === 'webdav') {
    const baseUrl = normalizeHttpUrl(config.webdavUrl || '');
    const username = (config.webdavUsername || '').trim();
    const password = (config.webdavPassword || '').trim();

    if (!isValidHttpUrl(baseUrl)) {
      return {
        ok: false,
        message: 'WebDAV 服务器地址无效，请填写以 https:// 开头的服务器地址。',
      };
    }
    if (!username || !password) {
      return {
        ok: false,
        message: '请先完整填写 WebDAV 账号与应用专用密码。',
      };
    }

    const segments = normalizeWebDavPathSegments(config.webdavFilePath);
    const encodedPath = segments.map((s) => encodeURIComponent(s)).join('/');
    const fileUrl = `${baseUrl}/${encodedPath}`;
    const authHeader = buildWebDavAuthHeader(username, password);

    const getRes = await desktopBridge.cloudSyncRequest({
      url: fileUrl,
      method: 'GET',
      headers: {
        Authorization: authHeader,
        Accept: 'application/json',
      },
    });

    if (!getRes.ok) {
      if (getRes.status === 404) {
        return {
          ok: false,
          message: `云端尚未找到快照文件（${segments.join('/')}），请先在源设备执行「上传到云端快照」。`,
        };
      }
      if (getRes.status === 401 || getRes.status === 403) {
        return {
          ok: false,
          message: `WebDAV 拉取鉴权失败（HTTP ${getRes.status}），请检查账号与应用专用密码。`,
        };
      }
      if (getRes.status === 0) {
        return {
          ok: false,
          message: getRes.message || 'WebDAV 拉取受阻，请检查网络或切换至桌面版客户端执行同步。',
        };
      }
      return {
        ok: false,
        message: `WebDAV 拉取失败（HTTP ${getRes.status}）：${getRes.message || '请稍后重试'}`,
      };
    }

    if (!getRes.bodyText || !getRes.bodyText.trim()) {
      return {
        ok: false,
        message: '云端 WebDAV 文件内容为空，无法恢复学习档案。',
      };
    }

    return {
      ok: true,
      rawJson: getRes.bodyText,
      message: `已从 WebDAV 拉取云端快照（${segments.join('/')}）。`,
    };
  }

  // GitHub Private Gist
  const token = (config.githubToken || '').trim();
  const gistId = extractGistId(config.gistId || '');

  if (!token) {
    return {
      ok: false,
      message: '请先填写具有 gist 权限的 GitHub Personal Access Token。',
    };
  }
  if (!gistId) {
    return {
      ok: false,
      message: '请先填写要恢复的 GitHub Gist ID（或先在源设备上传一次以生成 Gist ID）。',
    };
  }

  const endpoint = `https://api.github.com/gists/${encodeURIComponent(gistId)}`;
  const res = await desktopBridge.cloudSyncRequest({
    url: endpoint,
    method: 'GET',
    headers: buildGitHubHeaders(token),
  });

  if (!res.ok) {
    if (res.status === 401) {
      return {
        ok: false,
        message: 'GitHub Token 无效或已过期，请检查 PAT 配置。',
      };
    }
    if (res.status === 403) {
      return {
        ok: false,
        message: 'GitHub 拒绝读取（HTTP 403），请确认 Token 已授予 gist 权限。',
      };
    }
    if (res.status === 404) {
      return {
        ok: false,
        message: `未找到 Gist（${gistId}），请检查 Gist ID 是否正确以及 Token 是否有权访问该私有 Gist。`,
      };
    }
    if (res.status === 0) {
      return {
        ok: false,
        message: res.message || '连接 GitHub API 失败，请检查网络连接。',
      };
    }
    return {
      ok: false,
      message: `GitHub Gist 拉取失败（${parseGitHubErrorMessage(res.bodyText, res.status)}）。`,
    };
  }

  let parsedGist: {
    files?: Record<
      string,
      { filename?: string; content?: string; truncated?: boolean; raw_url?: string }
    >;
  };
  try {
    parsedGist = JSON.parse(res.bodyText);
  } catch {
    return {
      ok: false,
      message: 'GitHub Gist 返回数据格式异常，无法解析 JSON。',
    };
  }

  const filesMap = parsedGist?.files || {};
  const targetFile =
    filesMap[GITHUB_GIST_BACKUP_FILENAME] ||
    Object.values(filesMap).find((f) => f?.filename?.endsWith('.json')) ||
    Object.values(filesMap)[0];

  if (!targetFile) {
    return {
      ok: false,
      message: `该 Gist（${gistId}）中未找到 ${GITHUB_GIST_BACKUP_FILENAME} 备份文件。`,
    };
  }

  let rawJson = targetFile.content || '';
  // Handle GitHub Gist truncation for larger snapshots (>1MB)
  if (targetFile.truncated) {
    let rawUrl: URL;
    try {
      rawUrl = new URL(targetFile.raw_url || '');
    } catch {
      return { ok: false, message: 'GitHub 返回的完整备份地址无效。' };
    }
    if (rawUrl.origin !== 'https://gist.githubusercontent.com' || rawUrl.username || rawUrl.password) {
      return { ok: false, message: '完整备份地址不属于 GitHub Gist，已停止拉取。' };
    }
    const rawRes = await desktopBridge.cloudSyncRequest({
      url: rawUrl.href,
      method: 'GET',
      headers: {
        'User-Agent': 'QingHe-StudyOS',
      },
    });
    if (!rawRes.ok || !rawRes.bodyText.trim()) {
      return {
        ok: false,
        message: `拉取完整 Gist 原始备份文件失败（HTTP ${rawRes.status}）。`,
      };
    }
    rawJson = rawRes.bodyText;
  }

  if (!rawJson.trim()) {
    return {
      ok: false,
      message: 'GitHub Gist 备份文件内容为空，无法恢复。',
    };
  }

  return {
    ok: true,
    rawJson,
    message: `已从 GitHub 私有 Gist（${gistId.slice(0, 10)}…）拉取学习档案快照。`,
  };
}
