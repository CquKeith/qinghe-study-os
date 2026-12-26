// ============================================================================
// 青禾学律 · QingHe StudyOS Browser Companion — Popup Controller
// ============================================================================

const statusPill = document.getElementById('statusPill');
const statusText = document.getElementById('statusText');
const versionLabel = document.getElementById('versionLabel');
const focusGuardToggle = document.getElementById('focusGuardToggle');
const focusTaskTitle = document.getElementById('focusTaskTitle');
const focusMetaHint = document.getElementById('focusMetaHint');
const focusTimerValue = document.getElementById('focusTimerValue');

const videoTimestampBadge = document.getElementById('videoTimestampBadge');
const pageTitleDisplay = document.getElementById('pageTitleDisplay');
const pageUrlDisplay = document.getElementById('pageUrlDisplay');
const courseSelect = document.getElementById('courseSelect');
const noteInput = document.getElementById('noteInput');
const includeScreenshot = document.getElementById('includeScreenshot');
const previewFrameBtn = document.getElementById('previewFrameBtn');
const screenshotPreview = document.getElementById('screenshotPreview');
const captureBtn = document.getElementById('captureBtn');
const captureFeedback = document.getElementById('captureFeedback');

const togglePairBtn = document.getElementById('togglePairBtn');
const pairPanel = document.getElementById('pairPanel');
const baseUrlInput = document.getElementById('baseUrlInput');
const tokenInput = document.getElementById('tokenInput');
const toggleTokenVisibilityBtn = document.getElementById('toggleTokenVisibilityBtn');
const savePairBtn = document.getElementById('savePairBtn');
const pairFeedback = document.getElementById('pairFeedback');

let activeTab = null;
let inspectedPage = null;
let cachedPreviewDataUrl = undefined;
let pairExpanded = true;

function formatClock(seconds) {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function setFeedback(el, kind, message) {
  if (!message) {
    el.className = 'feedback-bar hidden';
    el.textContent = '';
    return;
  }
  el.className = `feedback-bar ${kind}`;
  el.textContent = message;
}

function setPairExpanded(expanded) {
  pairExpanded = expanded;
  if (expanded) {
    pairPanel.classList.remove('hidden');
    togglePairBtn.textContent = '收起设置';
  } else {
    pairPanel.classList.add('hidden');
    togglePairBtn.textContent = '展开设置';
  }
}

function renderBridgeStatus(config, health, focusState) {
  baseUrlInput.value = (config && config.baseUrl) || 'http://127.0.0.1:47821';
  tokenInput.value = (config && config.token) || '';
  focusGuardToggle.checked = !config || config.focusGuardEnabled !== false;

  if (!health || !health.ok) {
    statusPill.className = 'status-pill error';
    statusText.textContent = '未连接桌面端';
    versionLabel.textContent = (config && config.baseUrl) || 'http://127.0.0.1:47821';
    focusTaskTitle.textContent = '青禾桌面端离线';
    focusMetaHint.textContent = '请先启动青禾学律桌面客户端';
    focusTimerValue.textContent = '--:--';
    setPairExpanded(true);
    return;
  }

  versionLabel.textContent = `${health.app || 'QingHe StudyOS'} v${health.version || '3.1.0'}`;

  if (!config || !config.token || (focusState && focusState.unauthorized)) {
    statusPill.className = 'status-pill warn';
    statusText.textContent = '待校验令牌';
    focusTaskTitle.textContent = '已发现桌面端，待完成配对';
    focusMetaHint.textContent = '请在下方填入 32 位 X-QingHe-Token';
    focusTimerValue.textContent = '--:--';
    setPairExpanded(true);
    return;
  }

  statusPill.className = 'status-pill connected';
  statusText.textContent = '已配对回环';
  setPairExpanded(false);

  if (focusState && focusState.ok && focusState.active) {
    focusTaskTitle.textContent = focusState.taskTitle || '深度专注学习进行中';
    const domainCount = Array.isArray(focusState.blacklistDomains)
      ? focusState.blacklistDomains.length
      : 0;
    focusMetaHint.textContent = focusGuardToggle.checked
      ? `护航运行中 · 监测 ${domainCount} 个娱乐域名`
      : '已手动暂停标签页护航';
    focusTimerValue.textContent = formatClock(focusState.remainingSeconds);
  } else {
    focusTaskTitle.textContent = '桌面端当前未开启专注计时';
    focusMetaHint.textContent = '开启番茄专注后自动激活标签页级护航';
    focusTimerValue.textContent = '待机';
  }
}

async function queryActiveTabContext(includeFrame) {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs && tabs[0] ? tabs[0] : null;
  activeTab = tab;

  if (!tab || typeof tab.id !== 'number') {
    pageTitleDisplay.textContent = '未检测到活动标签页';
    pageUrlDisplay.textContent = '-';
    return null;
  }

  const fallbackContext = {
    ok: true,
    title: tab.title || '网页学习摘录',
    sourceUrl: tab.url || '',
    hasVideo: false,
    videoTimestampSec: undefined,
    videoTimestampLabel: undefined,
    selectionText: '',
    screenshotDataUrl: undefined,
    needsVisibleTabFallback: Boolean(includeFrame),
  };

  if (!/^https?:\/\//i.test(tab.url || '')) {
    return fallbackContext;
  }

  let response = null;
  try {
    response = await chrome.tabs.sendMessage(tab.id, {
      type: 'QH_INSPECT_PAGE',
      includeFrame: Boolean(includeFrame),
    });
  } catch {
    // Inject content script on demand if tab predates extension reload
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js'],
      });
      response = await chrome.tabs.sendMessage(tab.id, {
        type: 'QH_INSPECT_PAGE',
        includeFrame: Boolean(includeFrame),
      });
    } catch {
      response = null;
    }
  }

  const merged = response && response.ok ? response : fallbackContext;

  if (includeFrame && !merged.screenshotDataUrl && merged.needsVisibleTabFallback) {
    const visibleShot = await chrome.runtime.sendMessage({
      type: 'QH_CAPTURE_VISIBLE_TAB',
      windowId: tab.windowId,
    });
    if (visibleShot && visibleShot.ok && visibleShot.screenshotDataUrl) {
      merged.screenshotDataUrl = visibleShot.screenshotDataUrl;
    }
  }

  return merged;
}

function renderInspectedPage(ctx) {
  inspectedPage = ctx;
  if (!ctx) return;

  pageTitleDisplay.textContent = ctx.title || '网页学习摘录';
  pageUrlDisplay.textContent = ctx.sourceUrl || '-';

  if (ctx.hasVideo && ctx.videoTimestampLabel) {
    videoTimestampBadge.textContent = `视频 ${ctx.videoTimestampLabel}`;
    videoTimestampBadge.classList.remove('hidden');
  } else {
    videoTimestampBadge.classList.add('hidden');
  }

  if (!noteInput.value.trim() && ctx.selectionText) {
    noteInput.value = ctx.selectionText;
  }
}

async function initPopup() {
  const [stateResp, pageCtx] = await Promise.all([
    chrome.runtime.sendMessage({ type: 'QH_GET_STATE' }),
    queryActiveTabContext(false),
  ]);

  if (stateResp && stateResp.ok) {
    renderBridgeStatus(stateResp.config, stateResp.health, stateResp.focusState);
  }
  if (pageCtx) {
    renderInspectedPage(pageCtx);
  }
}

togglePairBtn.addEventListener('click', () => {
  setPairExpanded(!pairExpanded);
});

toggleTokenVisibilityBtn.addEventListener('click', () => {
  const showing = tokenInput.type === 'text';
  tokenInput.type = showing ? 'password' : 'text';
  toggleTokenVisibilityBtn.textContent = showing ? '显示' : '隐藏';
});

savePairBtn.addEventListener('click', async () => {
  savePairBtn.disabled = true;
  setFeedback(pairFeedback, '', '');

  const res = await chrome.runtime.sendMessage({
    type: 'QH_SAVE_CONFIG',
    patch: {
      baseUrl: baseUrlInput.value.trim(),
      token: tokenInput.value.trim(),
    },
  });

  savePairBtn.disabled = false;

  if (!res || !res.ok) {
    setFeedback(pairFeedback, 'error', (res && res.error) || '保存配置失败。');
    return;
  }

  renderBridgeStatus(res.config, res.health, res.focusState);

  if (!res.health || !res.health.ok) {
    setFeedback(pairFeedback, 'error', (res.health && res.health.error) || '桌面端未运行。');
  } else if (res.focusState && res.focusState.unauthorized) {
    setFeedback(pairFeedback, 'warn', res.focusState.error || '令牌未通过校验，请核对 32 位令牌。');
  } else {
    setFeedback(pairFeedback, 'success', '本机回环配对成功，已同步桌面端专注状态。');
  }
});

focusGuardToggle.addEventListener('change', async () => {
  const res = await chrome.runtime.sendMessage({
    type: 'QH_SAVE_CONFIG',
    patch: {
      focusGuardEnabled: focusGuardToggle.checked,
    },
  });
  if (res && res.ok) {
    renderBridgeStatus(res.config, res.health, res.focusState);
  }
});

previewFrameBtn.addEventListener('click', async () => {
  previewFrameBtn.disabled = true;
  setFeedback(captureFeedback, '', '');
  const ctx = await queryActiveTabContext(true);
  previewFrameBtn.disabled = false;

  if (ctx) {
    renderInspectedPage(ctx);
    if (ctx.screenshotDataUrl) {
      cachedPreviewDataUrl = ctx.screenshotDataUrl;
      screenshotPreview.src = ctx.screenshotDataUrl;
      screenshotPreview.classList.remove('hidden');
      setFeedback(
        captureFeedback,
        'success',
        ctx.videoTimestampLabel
          ? `已捕获视频画面（时间戳 ${ctx.videoTimestampLabel}）`
          : '已捕获当前页面画面。'
      );
    } else {
      setFeedback(captureFeedback, 'warn', '当前页面暂无法截取画面，仍可同步纯文字笔记。');
    }
  }
});

captureBtn.addEventListener('click', async () => {
  captureBtn.disabled = true;
  captureBtn.textContent = '正在截屏并同步至桌面端...';
  setFeedback(captureFeedback, '', '');

  try {
    const wantScreenshot = includeScreenshot.checked;
    const ctx = await queryActiveTabContext(wantScreenshot);
    if (ctx) {
      renderInspectedPage(ctx);
    }

    const screenshotDataUrl = wantScreenshot
      ? (ctx && ctx.screenshotDataUrl) || cachedPreviewDataUrl
      : undefined;

    if (screenshotDataUrl) {
      screenshotPreview.src = screenshotDataUrl;
      screenshotPreview.classList.remove('hidden');
    }

    const payload = {
      title: (ctx && ctx.title) || (activeTab && activeTab.title) || '网页学习摘录',
      sourceUrl: (ctx && ctx.sourceUrl) || (activeTab && activeTab.url) || '',
      ...(ctx && typeof ctx.videoTimestampSec === 'number'
        ? { videoTimestampSec: ctx.videoTimestampSec }
        : {}),
      ...(ctx && ctx.videoTimestampLabel
        ? { videoTimestampLabel: ctx.videoTimestampLabel }
        : {}),
      ...(courseSelect.value ? { courseId: courseSelect.value } : {}),
      noteText:
        noteInput.value.trim() ||
        (ctx && ctx.videoTimestampLabel
          ? `网课时间戳摘录（${ctx.videoTimestampLabel}）`
          : '来自青禾浏览器伴侣的网页学习摘录'),
      ...(screenshotDataUrl ? { screenshotDataUrl } : {}),
    };

    const result = await chrome.runtime.sendMessage({
      type: 'QH_CAPTURE_NOTE',
      payload,
    });

    if (!result || !result.ok) {
      setFeedback(
        captureFeedback,
        'error',
        (result && result.error) || '同步失败，请检查桌面端状态与令牌。'
      );
      return;
    }

    const tsSuffix = payload.videoTimestampLabel ? ` · ${payload.videoTimestampLabel}` : '';
    setFeedback(
      captureFeedback,
      'success',
      `已入库青禾笔记（${result.id}${tsSuffix}）`
    );
    noteInput.value = '';
    cachedPreviewDataUrl = undefined;
  } finally {
    captureBtn.disabled = false;
    captureBtn.textContent = '一键时间戳截图并同步至青禾笔记';
  }
});

void initPopup();
