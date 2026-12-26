// ============================================================================
// 青禾学律 · QingHe StudyOS Browser Companion — MV3 Background Service Worker
// ============================================================================
// 1. Strict 127.0.0.1 loopback-only bridge communication (never sends tokens to
//    any non-loopback origin).
// 2. Admin-free tab-level Focus Guard: polls GET /api/focus-state during active
//    focus sessions, respects studyTitleWhitelist for Bilibili/MOOC lectures,
//    and gently redirects distracted blacklisted tabs to blocked.html (zero
//    system Hosts file modification).
// 3. Coordinates 1-click video timestamp screenshot & note capture with fallback
//    to chrome.tabs.captureVisibleTab when cross-origin video canvas is tainted.
// ============================================================================

const CONFIG_STORAGE_KEY = 'qh_bridge_config_v1';
const FOCUS_CACHE_STORAGE_KEY = 'qh_focus_state_cache_v1';
const ALARM_NAME_POLL = 'qh_focus_poll_alarm';
const DEFAULT_BASE_URL = 'http://127.0.0.1:47821';
const FOCUS_STALE_MS = 5000;

let activePollTimer = null;

function generateClientId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return 'ext-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function normalizeLoopbackBaseUrl(raw) {
  const fallback = DEFAULT_BASE_URL;
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1') {
      return null;
    }
    const port = parsed.port ? Number(parsed.port) : 47821;
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return null;
    }
    return `http://127.0.0.1:${port}`;
  } catch {
    return null;
  }
}

async function getConfig() {
  const stored = await chrome.storage.local.get(CONFIG_STORAGE_KEY);
  const existing = stored[CONFIG_STORAGE_KEY] || {};
  const clientId =
    typeof existing.clientId === 'string' && existing.clientId.trim()
      ? existing.clientId.trim()
      : generateClientId();
  const baseUrl = normalizeLoopbackBaseUrl(existing.baseUrl) || DEFAULT_BASE_URL;
  const config = {
    baseUrl,
    token: typeof existing.token === 'string' ? existing.token.trim() : '',
    clientId,
    focusGuardEnabled: existing.focusGuardEnabled !== false,
  };
  if (!existing.clientId) {
    await chrome.storage.local.set({ [CONFIG_STORAGE_KEY]: config });
  }
  return config;
}

async function saveConfig(patch) {
  const current = await getConfig();
  const candidateBaseUrl =
    patch.baseUrl !== undefined ? normalizeLoopbackBaseUrl(patch.baseUrl) : current.baseUrl;
  if (!candidateBaseUrl) {
    return {
      ok: false,
      error: '仅允许连接本机回环地址 http://127.0.0.1:<端口>。',
    };
  }
  const next = {
    baseUrl: candidateBaseUrl,
    token:
      patch.token !== undefined ? String(patch.token).trim() : current.token,
    clientId: current.clientId,
    focusGuardEnabled:
      patch.focusGuardEnabled !== undefined
        ? Boolean(patch.focusGuardEnabled)
        : current.focusGuardEnabled,
  };
  await chrome.storage.local.set({ [CONFIG_STORAGE_KEY]: next });
  return { ok: true, config: next };
}

async function getCachedFocusState() {
  const stored = await chrome.storage.local.get(FOCUS_CACHE_STORAGE_KEY);
  return stored[FOCUS_CACHE_STORAGE_KEY] || null;
}

async function setCachedFocusState(state) {
  await chrome.storage.local.set({ [FOCUS_CACHE_STORAGE_KEY]: state });
}

async function checkBridgeHealth(baseUrl) {
  const safeBaseUrl = normalizeLoopbackBaseUrl(baseUrl);
  if (!safeBaseUrl) {
    return { ok: false, error: '无效的 127.0.0.1 地址。' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${safeBaseUrl}/api/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, status: res.status, error: data.error || `HTTP ${res.status}` };
    }
    return {
      ok: true,
      app: data.app || 'QingHe StudyOS',
      version: data.version || '3.1.0',
    };
  } catch {
    return {
      ok: false,
      error: '无法连接到青禾学律桌面端（请确认桌面客户端已启动）。',
    };
  }
}

async function fetchFocusStateFromBridge(configOverride) {
  const config = configOverride || (await getConfig());
  const safeBaseUrl = normalizeLoopbackBaseUrl(config.baseUrl);
  if (!safeBaseUrl || !config.token) {
    return {
      ok: false,
      unauthorized: !config.token,
      error: !config.token ? '尚未配置配对令牌。' : '回环地址不合法。',
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${safeBaseUrl}/api/focus-state`, {
      method: 'GET',
      headers: {
        'X-QingHe-Token': config.token,
        'X-QingHe-Client-Id': config.clientId,
      },
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);

    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      await setCachedFocusState({
        ok: false,
        unauthorized: true,
        active: false,
        remainingSeconds: 0,
        taskTitle: '',
        blacklistDomains: [],
        studyTitleWhitelist: [],
        fetchedAt: Date.now(),
      });
      return {
        ok: false,
        status: 401,
        unauthorized: true,
        error: data.error || '配对令牌无效或已重置，请重新粘贴桌面端令牌。',
      };
    }

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        status: res.status,
        error: data.error || `HTTP ${res.status}`,
      };
    }

    const focusState = {
      ok: true,
      unauthorized: false,
      active: Boolean(data.active),
      remainingSeconds: Number(data.remainingSeconds) || 0,
      taskTitle: typeof data.taskTitle === 'string' ? data.taskTitle : '',
      blacklistDomains: Array.isArray(data.blacklistDomains) ? data.blacklistDomains : [],
      studyTitleWhitelist: Array.isArray(data.studyTitleWhitelist) ? data.studyTitleWhitelist : [],
      updatedAt: data.updatedAt || new Date().toISOString(),
      fetchedAt: Date.now(),
    };
    await setCachedFocusState(focusState);
    updateBadgeFromFocusState(focusState, config.focusGuardEnabled);
    scheduleShortIntervalPolling(focusState.active && config.focusGuardEnabled);
    return focusState;
  } catch {
    updateBadgeFromFocusState(null, config.focusGuardEnabled);
    scheduleShortIntervalPolling(false);
    return {
      ok: false,
      error: '桌面端未响应，暂无法同步专注状态。',
    };
  }
}

function updateBadgeFromFocusState(focusState, guardEnabled) {
  try {
    if (!focusState || !focusState.ok) {
      chrome.action.setBadgeText({ text: '' });
      return;
    }
    if (focusState.active && guardEnabled) {
      const mins = Math.max(1, Math.ceil((focusState.remainingSeconds || 0) / 60));
      chrome.action.setBadgeText({ text: mins > 99 ? '99+' : `${mins}m` });
      chrome.action.setBadgeBackgroundColor({ color: '#1B7F5C' });
    } else {
      chrome.action.setBadgeText({ text: '' });
    }
  } catch {
    // Ignore badge update errors in transient worker states
  }
}

function scheduleShortIntervalPolling(shouldPollFast) {
  if (activePollTimer) {
    clearInterval(activePollTimer);
    activePollTimer = null;
  }
  if (!shouldPollFast) return;
  activePollTimer = setInterval(() => {
    void pollAndGuardActiveTabs();
  }, 6000);
}

function normalizeHost(hostname) {
  return String(hostname || '')
    .toLowerCase()
    .replace(/^www\./, '')
    .trim();
}

function matchBlacklistDomain(tabUrl, blacklistDomains) {
  if (!tabUrl || !Array.isArray(blacklistDomains) || blacklistDomains.length === 0) {
    return null;
  }
  let parsed;
  try {
    parsed = new URL(tabUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  const host = normalizeHost(parsed.hostname);
  if (!host || host === '127.0.0.1' || host === 'localhost') {
    return null;
  }

  for (const rawDomain of blacklistDomains) {
    const clean = String(rawDomain || '')
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/^www\./, '')
      .trim();
    if (!clean) continue;
    if (host === clean || host.endsWith(`.${clean}`)) {
      return clean;
    }
  }
  return null;
}

function matchesStudyTitleWhitelist(tabTitle, studyTitleWhitelist) {
  if (!tabTitle || !Array.isArray(studyTitleWhitelist) || studyTitleWhitelist.length === 0) {
    return false;
  }
  const lowerTitle = String(tabTitle).toLowerCase();
  for (const kw of studyTitleWhitelist) {
    const clean = String(kw || '').trim().toLowerCase();
    if (clean && lowerTitle.includes(clean)) {
      return true;
    }
  }
  return false;
}

function buildBlockedPageUrl(tab, matchedDomain, focusState) {
  const blockedBase = chrome.runtime.getURL('blocked.html');
  const params = new URLSearchParams({
    url: tab.url || '',
    title: tab.title || '',
    domain: matchedDomain || '',
    task: focusState.taskTitle || '深度专注学习',
    remaining: String(Math.max(0, Math.floor(focusState.remainingSeconds || 0))),
  });
  return `${blockedBase}?${params.toString()}`;
}

async function evaluateTabForFocusGuard(tab, focusState, config) {
  if (!config.focusGuardEnabled) return false;
  if (!focusState || !focusState.ok || !focusState.active) return false;
  if (!tab || typeof tab.id !== 'number' || !tab.url) return false;

  const blockedPrefix = chrome.runtime.getURL('blocked.html');
  if (tab.url.startsWith(blockedPrefix)) return false;

  const matchedDomain = matchBlacklistDomain(tab.url, focusState.blacklistDomains);
  if (!matchedDomain) return false;

  // Respect study title whitelist (e.g. Bilibili / YouTube Kaoyan lectures)
  if (matchesStudyTitleWhitelist(tab.title || '', focusState.studyTitleWhitelist)) {
    return false;
  }

  const targetUrl = buildBlockedPageUrl(tab, matchedDomain, focusState);
  try {
    await chrome.tabs.update(tab.id, { url: targetUrl });
    return true;
  } catch {
    return false;
  }
}

async function pollAndGuardActiveTabs() {
  const config = await getConfig();
  if (!config.token) return;
  const focusState = await fetchFocusStateFromBridge(config);
  if (!focusState || !focusState.ok || !focusState.active || !config.focusGuardEnabled) {
    return;
  }
  try {
    const activeTabs = await chrome.tabs.query({ active: true });
    for (const tab of activeTabs) {
      await evaluateTabForFocusGuard(tab, focusState, config);
    }
  } catch {
    // Ignore tab query errors
  }
}

async function ensureFreshFocusState(config) {
  const cached = await getCachedFocusState();
  if (cached && typeof cached.fetchedAt === 'number' && Date.now() - cached.fetchedAt < FOCUS_STALE_MS) {
    return cached;
  }
  return fetchFocusStateFromBridge(config);
}

async function postNoteCaptureToBridge(payload) {
  const config = await getConfig();
  const safeBaseUrl = normalizeLoopbackBaseUrl(config.baseUrl);
  if (!safeBaseUrl) {
    return { ok: false, error: '回环地址无效。' };
  }
  if (!config.token) {
    return { ok: false, error: '请先在上方填写桌面端 32 位配对令牌。' };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(`${safeBaseUrl}/api/capture-note`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-QingHe-Token': config.token,
        'X-QingHe-Client-Id': config.clientId,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      return {
        ok: false,
        status: 401,
        error: data.error || '令牌校验失败（401），请重新从青禾桌面端复制最新令牌。',
      };
    }
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        status: res.status,
        error: data.error || `同步失败（HTTP ${res.status}）`,
      };
    }
    return {
      ok: true,
      id: data.id,
      capturedAt: data.capturedAt,
    };
  } catch {
    return {
      ok: false,
      error: '无法连接到青禾学律桌面端，请确认桌面应用正在运行。',
    };
  }
}

async function captureVisibleTabFallback(windowId) {
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
      format: 'jpeg',
      quality: 82,
    });
    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
      return { ok: true, screenshotDataUrl: dataUrl };
    }
    return { ok: false, error: '标签页截图返回为空。' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '标签页可见区域截图失败。',
    };
  }
}

// ============================================================================
// Lifecycle & Tab Navigation Listeners
// ============================================================================

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME_POLL, { periodInMinutes: 1 });
  void pollAndGuardActiveTabs();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_NAME_POLL, { periodInMinutes: 1 });
  void pollAndGuardActiveTabs();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME_POLL) {
    void pollAndGuardActiveTabs();
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!tab || !tab.url) return;
  // Wait for page title or completion so studyTitleWhitelist has accurate title on Bilibili/YouTube
  if (changeInfo.status !== 'complete' && !changeInfo.title) {
    return;
  }
  void (async () => {
    const config = await getConfig();
    if (!config.focusGuardEnabled || !config.token) return;
    const focusState = await ensureFreshFocusState(config);
    await evaluateTabForFocusGuard(tab, focusState, config);
  })();
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  void (async () => {
    const config = await getConfig();
    if (!config.focusGuardEnabled || !config.token) return;
    const focusState = await ensureFreshFocusState(config);
    if (!focusState || !focusState.ok || !focusState.active) return;
    try {
      const tab = await chrome.tabs.get(activeInfo.tabId);
      await evaluateTabForFocusGuard(tab, focusState, config);
    } catch {
      // Ignore closed/inaccessible tab
    }
  })();
});

// ============================================================================
// Runtime Messaging (Popup & Blocked Page <-> Background Worker)
// ============================================================================

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'QH_GET_STATE') {
    void (async () => {
      const config = await getConfig();
      const health = await checkBridgeHealth(config.baseUrl);
      const focusState = config.token
        ? await fetchFocusStateFromBridge(config)
        : { ok: false, unauthorized: true, active: false, remainingSeconds: 0 };
      sendResponse({ ok: true, config, health, focusState });
    })();
    return true;
  }

  if (message.type === 'QH_SAVE_CONFIG') {
    void (async () => {
      const saved = await saveConfig(message.patch || {});
      if (!saved.ok) {
        sendResponse(saved);
        return;
      }
      const health = await checkBridgeHealth(saved.config.baseUrl);
      const focusState = saved.config.token
        ? await fetchFocusStateFromBridge(saved.config)
        : { ok: false, unauthorized: true, active: false, remainingSeconds: 0 };
      sendResponse({ ok: true, config: saved.config, health, focusState });
    })();
    return true;
  }

  if (message.type === 'QH_CAPTURE_NOTE') {
    void (async () => {
      const result = await postNoteCaptureToBridge(message.payload || {});
      sendResponse(result);
    })();
    return true;
  }

  if (message.type === 'QH_CAPTURE_VISIBLE_TAB') {
    void (async () => {
      const res = await captureVisibleTabFallback(message.windowId);
      sendResponse(res);
    })();
    return true;
  }

  if (message.type === 'QH_REFRESH_FOCUS') {
    void (async () => {
      const config = await getConfig();
      const focusState = await fetchFocusStateFromBridge(config);
      sendResponse({ ok: true, focusState, config });
    })();
    return true;
  }

  return false;
});
