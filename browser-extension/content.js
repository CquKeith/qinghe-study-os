// ============================================================================
// 青禾学律 · QingHe StudyOS Browser Companion — Content Script
// ============================================================================
// Detects active playing/largest <video> on Bilibili, YouTube, MOOC, and
// general lecture pages; computes ?t=N timestamped deep-link URL and captures
// crisp JPEG frame via canvas (with clean taint signaling for tab-capture fallback).
// ============================================================================

(() => {
  if (window.__QINGHE_CONTENT_SCRIPT_LOADED__) {
    return;
  }
  window.__QINGHE_CONTENT_SCRIPT_LOADED__ = true;

  function formatTimestampLabel(seconds) {
    const safe = Math.max(0, Math.floor(Number(seconds) || 0));
    const hrs = Math.floor(safe / 3600);
    const mins = Math.floor((safe % 3600) / 60);
    const secs = safe % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function findPrimaryVideoElement() {
    const videos = Array.from(document.querySelectorAll('video')).filter((v) => {
      const rect = v.getBoundingClientRect();
      return rect.width >= 120 && rect.height >= 80 && v.readyState >= 1;
    });
    if (videos.length === 0) return null;

    // Prefer actively playing video with largest visible area
    videos.sort((a, b) => {
      const aPlaying = !a.paused && !a.ended ? 1 : 0;
      const bPlaying = !b.paused && !b.ended ? 1 : 0;
      if (aPlaying !== bPlaying) return bPlaying - aPlaying;
      const aRect = a.getBoundingClientRect();
      const bRect = b.getBoundingClientRect();
      return bRect.width * bRect.height - aRect.width * aRect.height;
    });

    return videos[0];
  }

  function buildTimestampedUrl(rawHref, seconds) {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
      return rawHref;
    }
    try {
      const url = new URL(rawHref);
      const secInt = Math.floor(seconds);
      url.searchParams.set('t', String(secInt));
      return url.toString();
    } catch {
      return rawHref;
    }
  }

  function extractCleanPageTitle() {
    // Prefer Bilibili / YouTube explicit video title headings when available
    const selectors = [
      'h1.video-title',
      '.video-info-title h1',
      'ytd-watch-metadata h1 yt-formatted-string',
      'h1[class*="title"]',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.textContent && el.textContent.trim().length >= 2) {
        return el.textContent.trim().slice(0, 200);
      }
    }
    return (document.title || '网页学习摘录').trim().slice(0, 200);
  }

  function captureVideoFrameToDataUrl(video) {
    if (!video || !video.videoWidth || !video.videoHeight) {
      return { ok: false, tainted: false, reason: 'no_video_dimensions' };
    }
    try {
      const maxWidth = 1280;
      const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
      const width = Math.max(1, Math.round(video.videoWidth * scale));
      const height = Math.max(1, Math.round(video.videoHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { ok: false, tainted: false, reason: 'no_2d_context' };
      }
      ctx.drawImage(video, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/jpeg;base64,')) {
        return { ok: true, dataUrl, width, height };
      }
      return { ok: false, tainted: false, reason: 'empty_data_url' };
    } catch (err) {
      const name = err && err.name ? String(err.name) : '';
      return {
        ok: false,
        tainted: name === 'SecurityError',
        reason: name || 'canvas_error',
      };
    }
  }

  function collectPageContext(includeFrame) {
    const video = findPrimaryVideoElement();
    const hasVideo = Boolean(video);
    const videoTimestampSec =
      hasVideo && Number.isFinite(video.currentTime)
        ? Math.max(0, Math.floor(video.currentTime))
        : undefined;
    const videoTimestampLabel =
      videoTimestampSec !== undefined
        ? formatTimestampLabel(videoTimestampSec)
        : undefined;
    const sourceUrl =
      videoTimestampSec !== undefined
        ? buildTimestampedUrl(window.location.href, videoTimestampSec)
        : window.location.href;
    const selectionText = String(window.getSelection ? window.getSelection() : '').trim().slice(0, 1200);

    let frameResult = null;
    if (includeFrame && hasVideo) {
      frameResult = captureVideoFrameToDataUrl(video);
    }

    return {
      ok: true,
      title: extractCleanPageTitle(),
      sourceUrl,
      rawUrl: window.location.href,
      hasVideo,
      videoTimestampSec,
      videoTimestampLabel,
      selectionText,
      screenshotDataUrl: frameResult && frameResult.ok ? frameResult.dataUrl : undefined,
      needsVisibleTabFallback: Boolean(includeFrame && (!frameResult || !frameResult.ok)),
      frameCaptureReason: frameResult && !frameResult.ok ? frameResult.reason : undefined,
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== 'object') return false;

    if (message.type === 'QH_INSPECT_PAGE') {
      sendResponse(collectPageContext(Boolean(message.includeFrame)));
      return false;
    }

    return false;
  });
})();
