// ============================================================================
// 青禾学律 · QingHe StudyOS Browser Companion — Blocked Interstitial Logic
// ============================================================================

const params = new URLSearchParams(window.location.search);
const originalUrl = params.get('url') || '';
const blockedDomain = params.get('domain') || '';
const initialTask = params.get('task') || '深度专注学习';
let remainingSeconds = Math.max(0, Number(params.get('remaining')) || 0);

const taskTitleEl = document.getElementById('blockedTaskTitle');
const domainEl = document.getElementById('blockedDomainLabel');
const countdownEl = document.getElementById('blockedCountdown');
const statusBarEl = document.getElementById('blockedStatusBar');
const returnStudyBtn = document.getElementById('returnStudyBtn');
const checkResumeBtn = document.getElementById('checkResumeBtn');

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

function isSafeHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function showStatus(kind, msg) {
  statusBarEl.className = `feedback-bar ${kind}`;
  statusBarEl.textContent = msg;
}

taskTitleEl.textContent = initialTask;
domainEl.textContent = blockedDomain
  ? `已拦截域名：${blockedDomain}`
  : '已拦截娱乐域名';
countdownEl.textContent = formatClock(remainingSeconds);

const tickTimer = setInterval(() => {
  if (remainingSeconds > 0) {
    remainingSeconds -= 1;
    countdownEl.textContent = formatClock(remainingSeconds);
  }
}, 1000);

async function checkFocusStatus(allowRedirect) {
  try {
    const resp = await chrome.runtime.sendMessage({ type: 'QH_REFRESH_FOCUS' });
    const fs = resp && resp.focusState;
    if (fs && fs.ok && fs.active) {
      remainingSeconds = Math.max(0, Math.floor(Number(fs.remainingSeconds) || 0));
      countdownEl.textContent = formatClock(remainingSeconds);
      if (fs.taskTitle) {
        taskTitleEl.textContent = fs.taskTitle;
      }
      if (allowRedirect) {
        showStatus('warn', '桌面端专注计时仍在进行中，完成后将自动解除护航。');
      }
      return;
    }

    // Focus ended or guard disabled
    clearInterval(tickTimer);
    countdownEl.textContent = '00:00';
    showStatus('success', '本轮专注已结束，正在恢复原网页访问...');
    if (allowRedirect && isSafeHttpUrl(originalUrl)) {
      window.location.replace(originalUrl);
    }
  } catch {
    if (allowRedirect) {
      showStatus('warn', '暂无法连接青禾桌面端，请确认桌面应用运行状态。');
    }
  }
}

// Periodically sync remaining timer with desktop app
setInterval(() => {
  void checkFocusStatus(false);
}, 8000);

returnStudyBtn.addEventListener('click', () => {
  if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.getCurrent) {
    chrome.tabs.getCurrent((tab) => {
      if (tab && typeof tab.id === 'number') {
        chrome.tabs.remove(tab.id);
      } else {
        window.close();
      }
    });
  } else {
    window.close();
  }
});

checkResumeBtn.addEventListener('click', () => {
  void checkFocusStatus(true);
});
