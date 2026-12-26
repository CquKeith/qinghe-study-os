import './landing.css';

type ThemeMode = 'light' | 'dark';

const LANDING_THEME_KEY = 'qh_landing_theme_v1';

function readCurrentTheme(): ThemeMode {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function applyTheme(mode: ThemeMode, persist: boolean): void {
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;

  const toggleBtn = document.getElementById('theme-toggle');
  if (toggleBtn) {
    const isDark = mode === 'dark';
    toggleBtn.setAttribute('aria-pressed', String(isDark));
    const label = toggleBtn.querySelector<HTMLElement>('[data-theme-label]');
    if (label) {
      label.textContent = isDark ? '浅色学术' : '深林夜间';
    }
  }

  if (persist) {
    try {
      window.localStorage.setItem(LANDING_THEME_KEY, mode);
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }
}

function initThemeToggle(): void {
  applyTheme(readCurrentTheme(), false);

  const toggleBtn = document.getElementById('theme-toggle');
  toggleBtn?.addEventListener('click', () => {
    const next: ThemeMode = readCurrentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
  });

  window.addEventListener('storage', (event) => {
    if (event.key === LANDING_THEME_KEY && (event.newValue === 'light' || event.newValue === 'dark')) {
      applyTheme(event.newValue, false);
    }
  });
}

function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function safePlay(video: HTMLVideoElement): void {
  const result = video.play();
  if (result && typeof result.catch === 'function') {
    result.catch(() => {
      // Autoplay may be deferred by browser policy; manual controls remain active
    });
  }
}

function initShowcaseVideo(): void {
  const video = document.getElementById('showcase-video') as HTMLVideoElement | null;
  const toggleBtn = document.getElementById('video-toggle') as HTMLButtonElement | null;
  const restartBtn = document.getElementById('video-restart') as HTMLButtonElement | null;
  const scrubber = document.getElementById('video-scrubber') as HTMLInputElement | null;
  const timeDisplay = document.getElementById('video-time');
  const fallback = document.getElementById('showcase-fallback');
  const chapterButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-seek]'));

  if (!video) return;

  const updatePlayButtonState = () => {
    if (!toggleBtn) return;
    const isPlaying = !video.paused && !video.ended;
    toggleBtn.setAttribute('aria-pressed', String(isPlaying));
    const label = toggleBtn.querySelector<HTMLElement>('[data-video-toggle-label]');
    if (label) {
      label.textContent = isPlaying ? '暂停' : '播放';
    }
  };

  const updateChapterHighlight = (currentSec: number) => {
    if (chapterButtons.length === 0) return;
    let activeIdx = 0;
    for (let i = 0; i < chapterButtons.length; i += 1) {
      const start = Number.parseFloat(chapterButtons[i].dataset.seek || '0');
      if (Number.isFinite(start) && currentSec >= start - 0.15) {
        activeIdx = i;
      }
    }
    chapterButtons.forEach((btn, idx) => {
      btn.classList.toggle('is-active', idx === activeIdx);
    });
  };

  const syncTimeline = () => {
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 30;
    const current = Number.isFinite(video.currentTime) ? video.currentTime : 0;

    if (scrubber) {
      scrubber.max = String(duration);
      scrubber.value = String(Math.min(current, duration));
    }
    if (timeDisplay) {
      timeDisplay.textContent = `${formatClock(current)} / ${formatClock(duration)}`;
    }
    updateChapterHighlight(current);
  };

  video.addEventListener('loadedmetadata', syncTimeline);
  video.addEventListener('timeupdate', syncTimeline);
  video.addEventListener('play', updatePlayButtonState);
  video.addEventListener('pause', updatePlayButtonState);

  video.addEventListener('error', () => {
    if (fallback) {
      fallback.hidden = false;
    }
  });

  toggleBtn?.addEventListener('click', () => {
    if (video.paused || video.ended) {
      safePlay(video);
    } else {
      video.pause();
    }
  });

  restartBtn?.addEventListener('click', () => {
    video.currentTime = 0;
    safePlay(video);
    syncTimeline();
  });

  scrubber?.addEventListener('input', () => {
    const target = Number.parseFloat(scrubber.value);
    if (Number.isFinite(target)) {
      video.currentTime = target;
      syncTimeline();
    }
  });

  chapterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number.parseFloat(btn.dataset.seek || '0');
      if (Number.isFinite(target)) {
        video.currentTime = target;
        safePlay(video);
        syncTimeline();
      }
    });
  });

  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (prefersReducedMotion) {
    video.pause();
  } else {
    safePlay(video);
  }

  updatePlayButtonState();
  syncTimeline();
}

function initLabVideos(): void {
  const labVideos = Array.from(document.querySelectorAll<HTMLVideoElement>('[data-lab-video]'));
  if (labVideos.length === 0) return;

  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const vid = entry.target as HTMLVideoElement;
        if (entry.isIntersecting) {
          safePlay(vid);
        } else if (!vid.paused) {
          vid.pause();
        }
      }
    },
    { threshold: 0.25 }
  );

  for (const vid of labVideos) {
    observer.observe(vid);
  }
}

function initNavigation(): void {
  const nav = document.getElementById('top-nav');
  const mobileBtn = document.getElementById('mobile-menu-toggle');
  const drawer = document.getElementById('mobile-nav-drawer');
  const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-nav-target]'));

  const updateScrollShadow = () => {
    nav?.classList.toggle('is-scrolled', window.scrollY > 12);
  };
  updateScrollShadow();
  window.addEventListener('scroll', updateScrollShadow, { passive: true });

  const setDrawerOpen = (open: boolean) => {
    if (!drawer || !mobileBtn) return;
    drawer.hidden = !open;
    mobileBtn.setAttribute('aria-expanded', String(open));
  };

  mobileBtn?.addEventListener('click', () => {
    if (!drawer) return;
    setDrawerOpen(drawer.hidden);
  });

  drawer?.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setDrawerOpen(false));
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drawer && !drawer.hidden) {
      setDrawerOpen(false);
    }
  });

  if (navLinks.length > 0 && typeof IntersectionObserver !== 'undefined') {
    const sections = navLinks
      .map((link) => {
        const id = link.dataset.navTarget;
        return id ? document.getElementById(id) : null;
      })
      .filter((el): el is HTMLElement => el !== null);

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        const activeId = visible.target.id;
        navLinks.forEach((link) => {
          link.classList.toggle('is-active', link.dataset.navTarget === activeId);
        });
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: [0.1, 0.35, 0.6] }
    );

    sections.forEach((sec) => observer.observe(sec));
  }
}

function initCopyCommand(): void {
  const copyBtn = document.getElementById('copy-cli-btn') as HTMLButtonElement | null;
  const snippet = document.getElementById('cli-snippet');
  if (!copyBtn || !snippet) return;

  const label = copyBtn.querySelector<HTMLElement>('[data-copy-label]');
  let resetTimer: number | null = null;

  const flashCopied = () => {
    if (label) {
      label.textContent = '已复制';
    }
    if (resetTimer !== null) {
      window.clearTimeout(resetTimer);
    }
    resetTimer = window.setTimeout(() => {
      if (label) {
        label.textContent = '复制命令';
      }
      resetTimer = null;
    }, 1800);
  };

  copyBtn.addEventListener('click', () => {
    const text = (snippet.textContent || '').trim();
    if (!text) return;

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard
        .writeText(text)
        .then(flashCopied)
        .catch(() => {
          // Fallback selection copy
          const textarea = document.createElement('textarea');
          textarea.value = text;
          textarea.setAttribute('readonly', 'true');
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.select();
          document.execCommand('copy');
          document.body.removeChild(textarea);
          flashCopied();
        });
    }
  });
}

function bootstrap(): void {
  initThemeToggle();
  initShowcaseVideo();
  initLabVideos();
  initNavigation();
  initCopyCommand();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
