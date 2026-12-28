// ============================================================================
// 青禾学律 · QingHe StudyOS — GitHub Releases Online Update Checker (v3.10.0)
// Silent session-cached update discovery that NEVER throws or blocks startup.
// ============================================================================

export const CURRENT_APP_VERSION = '3.10.0';
export const GITHUB_REPO_SLUG = 'CquKeith/qinghe-study-os';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_SLUG}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;
export const GITHUB_AGENTS_DOC_URL = `${GITHUB_REPO_URL}/blob/main/AGENTS.md`;
export const GITHUB_CONTRIBUTING_AI_URL = `${GITHUB_REPO_URL}/blob/main/CONTRIBUTING_WITH_AI.md`;
export const WEB_APP_URL = 'https://cqukeith.github.io/qinghe-study-os/';

const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO_SLUG}/releases/latest`;
const UPDATE_CHECK_TIMEOUT_MS = 8_000;
const SESSION_CACHE_KEY = 'qh_github_latest_release_cache_v310';

export interface ReleaseAssetInfo {
  name: string;
  browserDownloadUrl: string;
  size: number;
  contentType: string;
}

export type ReleaseCheckStatus =
  | 'up_to_date'
  | 'update_available'
  | 'no_release_yet'
  | 'error';

export interface ReleaseUpdateInfo {
  ok: boolean;
  status: ReleaseCheckStatus;
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseName: string;
  htmlUrl: string;
  body: string;
  publishedAt: string | null;
  assets: ReleaseAssetInfo[];
  winPortableAsset?: ReleaseAssetInfo;
  winInstallerAsset?: ReleaseAssetInfo;
  winZipAsset?: ReleaseAssetInfo;
  macDmgAsset?: ReleaseAssetInfo;
  macZipAsset?: ReleaseAssetInfo;
  browserExtensionZipAsset?: ReleaseAssetInfo;
  checkedAt: string;
  fromCache: boolean;
  errorMessage?: string;
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

interface RawGitHubAsset {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
  content_type?: unknown;
}

interface RawGitHubRelease {
  tag_name?: unknown;
  name?: unknown;
  html_url?: unknown;
  body?: unknown;
  published_at?: unknown;
  assets?: unknown;
}

type ReleaseUpdateListener = (info: ReleaseUpdateInfo) => void;

const listeners = new Set<ReleaseUpdateListener>();
let memoryCachedRelease: ReleaseUpdateInfo | null = null;
let inFlightCheck: Promise<ReleaseUpdateInfo> | null = null;

function parseSemver(raw: string): ParsedSemver {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/^v+/i, '')
    .split('+')[0];
  const [corePart = '', prePart = ''] = cleaned.split('-', 2);
  const parts = corePart.split('.');
  const toNonNegInt = (val: string | undefined): number => {
    if (!val) return 0;
    const n = Number.parseInt(val, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  return {
    major: toNonNegInt(parts[0]),
    minor: toNonNegInt(parts[1]),
    patch: toNonNegInt(parts[2]),
    prerelease: prePart ? prePart.split('.').filter(Boolean) : [],
  };
}

/**
 * Compares two semantic version strings (with or without leading `v`).
 * Returns `1` if `a > b`, `-1` if `a < b`, and `0` if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);

  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;

  // Stable release outranks prerelease on identical major.minor.patch
  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;

  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i += 1) {
    const idA = pa.prerelease[i];
    const idB = pb.prerelease[i];
    if (idA === undefined) return -1;
    if (idB === undefined) return 1;
    if (idA === idB) continue;

    const numA = /^\d+$/.test(idA) ? Number.parseInt(idA, 10) : null;
    const numB = /^\d+$/.test(idB) ? Number.parseInt(idB, 10) : null;
    if (numA !== null && numB !== null) {
      return numA > numB ? 1 : -1;
    }
    if (numA !== null) return -1;
    if (numB !== null) return 1;
    return idA > idB ? 1 : -1;
  }
  return 0;
}

export function formatReleaseAssetSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function normalizeTagToVersion(tagName: string): string {
  return String(tagName || '')
    .trim()
    .replace(/^v+/i, '');
}

function classifyReleaseAssets(assets: ReleaseAssetInfo[]): {
  winPortableAsset?: ReleaseAssetInfo;
  winInstallerAsset?: ReleaseAssetInfo;
  winZipAsset?: ReleaseAssetInfo;
  macDmgAsset?: ReleaseAssetInfo;
  macZipAsset?: ReleaseAssetInfo;
  browserExtensionZipAsset?: ReleaseAssetInfo;
} {
  const winPortableAsset =
    assets.find((a) => /portable.*\.exe$/i.test(a.name)) ||
    assets.find((a) => /\.exe$/i.test(a.name) && !/nsis/i.test(a.name));
  const winInstallerAsset = assets.find((a) => /nsis.*\.exe$/i.test(a.name));
  const winZipAsset = assets.find((a) => /win.*\.zip$/i.test(a.name));
  const macDmgAsset = assets.find((a) => /\.dmg$/i.test(a.name));
  const macZipAsset = assets.find((a) => /mac.*\.zip$/i.test(a.name));
  const browserExtensionZipAsset = assets.find((a) =>
    /browser-extension.*\.zip$/i.test(a.name)
  );

  return {
    winPortableAsset,
    winInstallerAsset,
    winZipAsset,
    macDmgAsset,
    macZipAsset,
    browserExtensionZipAsset,
  };
}

function parseAssets(rawAssets: unknown): ReleaseAssetInfo[] {
  if (!Array.isArray(rawAssets)) return [];
  const list: ReleaseAssetInfo[] = [];
  for (const item of rawAssets) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as RawGitHubAsset;
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    const url =
      typeof raw.browser_download_url === 'string'
        ? raw.browser_download_url.trim()
        : '';
    if (!name || !/^https:\/\//i.test(url)) continue;
    list.push({
      name,
      browserDownloadUrl: url,
      size: typeof raw.size === 'number' && Number.isFinite(raw.size) ? raw.size : 0,
      contentType:
        typeof raw.content_type === 'string' ? raw.content_type : 'application/octet-stream',
    });
  }
  return list;
}

function readSessionCache(): ReleaseUpdateInfo | null {
  if (memoryCachedRelease) {
    return { ...memoryCachedRelease, fromCache: true };
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ReleaseUpdateInfo;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.currentVersion !== CURRENT_APP_VERSION ||
      typeof parsed.checkedAt !== 'string'
    ) {
      return null;
    }
    memoryCachedRelease = parsed;
    return { ...parsed, fromCache: true };
  } catch {
    return null;
  }
}

function writeSessionCache(info: ReleaseUpdateInfo): void {
  memoryCachedRelease = info;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(info));
    } catch {
      // Ignore storage quota or private-mode restriction
    }
  }
  for (const listener of listeners) {
    try {
      listener(info);
    } catch {
      // Never let a subscriber break update broadcast
    }
  }
}

export function getCachedReleaseUpdate(): ReleaseUpdateInfo | null {
  return readSessionCache();
}

export function subscribeReleaseUpdate(
  listener: ReleaseUpdateListener
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function makeErrorResult(errorMessage: string): ReleaseUpdateInfo {
  return {
    ok: false,
    status: 'error',
    hasUpdate: false,
    currentVersion: CURRENT_APP_VERSION,
    latestVersion: CURRENT_APP_VERSION,
    tagName: `v${CURRENT_APP_VERSION}`,
    releaseName: `v${CURRENT_APP_VERSION}`,
    htmlUrl: GITHUB_RELEASES_URL,
    body: '',
    publishedAt: null,
    assets: [],
    checkedAt: new Date().toISOString(),
    fromCache: false,
    errorMessage,
  };
}

async function fetchLatestGitHubReleaseInternal(): Promise<ReleaseUpdateInfo> {
  const controller = new AbortController();
  const timerId = globalThis.setTimeout(() => {
    controller.abort();
  }, UPDATE_CHECK_TIMEOUT_MS);

  try {
    const response = await fetch(GITHUB_LATEST_RELEASE_API, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
    });

    if (response.status === 404) {
      const noRelease: ReleaseUpdateInfo = {
        ok: true,
        status: 'no_release_yet',
        hasUpdate: false,
        currentVersion: CURRENT_APP_VERSION,
        latestVersion: CURRENT_APP_VERSION,
        tagName: `v${CURRENT_APP_VERSION}`,
        releaseName: `v${CURRENT_APP_VERSION}`,
        htmlUrl: GITHUB_RELEASES_URL,
        body: '',
        publishedAt: null,
        assets: [],
        checkedAt: new Date().toISOString(),
        fromCache: false,
      };
      writeSessionCache(noRelease);
      return noRelease;
    }

    if (response.status === 403 || response.status === 429) {
      const rateLimited = makeErrorResult(
        'GitHub API 匿名请求频率已达临时上限，请稍后再试或直接打开 GitHub Releases 查看。'
      );
      writeSessionCache(rateLimited);
      return rateLimited;
    }

    if (!response.ok) {
      const httpErr = makeErrorResult(
        `检查更新失败（GitHub 返回 HTTP ${response.status}），请稍后重试或直接访问 Releases 页面。`
      );
      writeSessionCache(httpErr);
      return httpErr;
    }

    const raw = (await response.json()) as RawGitHubRelease;
    const tagName =
      typeof raw.tag_name === 'string' && raw.tag_name.trim()
        ? raw.tag_name.trim()
        : `v${CURRENT_APP_VERSION}`;
    const latestVersion = normalizeTagToVersion(tagName) || CURRENT_APP_VERSION;
    const hasUpdate = compareSemver(latestVersion, CURRENT_APP_VERSION) > 0;
    const assets = parseAssets(raw.assets);
    const classified = classifyReleaseAssets(assets);
    const htmlUrl =
      typeof raw.html_url === 'string' && /^https:\/\//i.test(raw.html_url.trim())
        ? raw.html_url.trim()
        : GITHUB_RELEASES_URL;

    const result: ReleaseUpdateInfo = {
      ok: true,
      status: hasUpdate ? 'update_available' : 'up_to_date',
      hasUpdate,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion,
      tagName,
      releaseName:
        typeof raw.name === 'string' && raw.name.trim()
          ? raw.name.trim()
          : `青禾学律 ${tagName}`,
      htmlUrl,
      body: typeof raw.body === 'string' ? raw.body.trim() : '',
      publishedAt:
        typeof raw.published_at === 'string' && raw.published_at.trim()
          ? raw.published_at.trim()
          : null,
      assets,
      ...classified,
      checkedAt: new Date().toISOString(),
      fromCache: false,
    };

    writeSessionCache(result);
    return result;
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || /abort/i.test(err.message));
    const message = isAbort
      ? '连接 GitHub Releases 超时（8 秒），当前可能处于离线或弱网环境，不影响本地复习。'
      : '暂时无法连接 GitHub Releases，请检查网络或直接访问仓库发布页。';
    const fallback = makeErrorResult(message);
    writeSessionCache(fallback);
    return fallback;
  } finally {
    globalThis.clearTimeout(timerId);
  }
}

/**
 * Checks `CquKeith/qinghe-study-os` GitHub Releases for a newer semantic version.
 * Uses `sessionStorage` cache by default so route switches never spam GitHub API.
 * Pass `{ force: true }` when the user explicitly clicks "检查新版本".
 * Guaranteed never to reject or throw.
 */
export async function checkLatestGitHubRelease(options?: {
  force?: boolean;
}): Promise<ReleaseUpdateInfo> {
  const force = Boolean(options?.force);

  if (!force) {
    const cached = readSessionCache();
    if (cached) {
      return cached;
    }
    if (inFlightCheck) {
      return inFlightCheck;
    }
  }

  const promise = fetchLatestGitHubReleaseInternal().finally(() => {
    if (inFlightCheck === promise) {
      inFlightCheck = null;
    }
  });
  inFlightCheck = promise;
  return promise;
}
