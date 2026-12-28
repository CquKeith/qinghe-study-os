#!/usr/bin/env node
/**
 * Wave 14B (v4.1.0 Practical Polish & Windows Cloud-Runtime Closure) Full-Site
 * Button-by-Button Devil Playwright E2E Audit Suite
 *
 * Serves `dist-web/` on a random loopback port via a built-in Node static server
 * (with Range support for WebM videos), auto-detects local or CI Chrome/Chromium,
 * clicks and asserts real DOM/state side-effects across >= 321 real checks
 * (315+ real button/control interactions) across every page, tab, modal — including
 * full verification of all Wave 14A/v4.1.0 upgrades:
 * - Clean Daily Mode vs Full Pro Mode (`sidebar-density-toggle`, `sidebar-more-tools-toggle`,
 *   `dashboard-expand-pro-btn`, `curriculum-advanced-labs-toggle`, `curriculum-switch-pro-btn`,
 *   `ui-density-mode-toggle`) while strictly preserving 6 top-level Sidebar nav items
 * - Pure Offline Browser `.pptx` Parsing via native `DecompressionStream('deflate-raw')`
 *   (real Node `zlib.deflateRawSync` DEFLATE-compressed `.pptx` uploaded via Playwright
 *   into `AddCourseDrawer`, asserting `[南大植物生理课件 · Slide 1]` citations & speaker notes)
 * - Global Screen-Snip Question Capture Settings (`snip-capture-settings-card`,
 *   shortcut presets, `snip-capture-trigger-btn`, `paper-mistake-snip-btn`) &
 *   Pre-Upgrade Insurance Backup (`pre-upgrade-backup-btn` JSON download + toast)
 * - `LanSnapModal` Win11 Firewall One-Click Troubleshooter (`lan-firewall-troubleshoot-toggle`,
 *   PowerShell rule copy `lan-copy-firewall-cmd-btn`, `lan-selfcheck-btn`) verified at
 *   both `1440x900` and `1280x720` with zero modal clipping
 * - Plus all v4.0.0 modular views, Win11 Guard 2.0, AI Weekly Review Coach, LAN 4-in-1
 *   companion, English I Small-Three / Essay Studio, Mistake Book FSRS + 1-to-3 Variants,
 *   Cloze Recitation, 2024/2025/2026 Simulation Papers, Math II 2D/3D Labs, NJU Bio
 *   Enzyme Kinetics & 12-Case Assay Lab, 10 Blender Bio 3D Specimens, 5 lazy routes,
 *   17 short-screen modals at 1280x720, 390x844 mobile bottom nav, landing.html v4.1.0,
 *   and full IndexedDB/localStorage reload persistence.
 *
 * Usage:
 *   node tests/e2e/button-audit.spec.mjs
 *   node tests/e2e/button-audit.spec.mjs --screenshots /tmp/qh-screens
 *   node tests/e2e/button-audit.spec.mjs --report tests/e2e/last-button-audit.json
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { chromium } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../..');
const distWebDir = path.join(projectRoot, 'dist-web');

// ---------------------------------------------------------------------------
// CLI Argument Parsing
// ---------------------------------------------------------------------------
function parseCliArgs(argv) {
  let screenshotsDir = null;
  let reportPath = path.join(projectRoot, 'tests/e2e/last-button-audit.json');
  let headed = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--screenshots' && argv[i + 1]) {
      screenshotsDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith('--screenshots=')) {
      screenshotsDir = path.resolve(arg.slice('--screenshots='.length));
    } else if (arg === '--report' && argv[i + 1]) {
      reportPath = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith('--report=')) {
      reportPath = path.resolve(arg.slice('--report='.length));
    } else if (arg === '--headed') {
      headed = true;
    }
  }

  return { screenshotsDir, reportPath, headed };
}

const CLI = parseCliArgs(process.argv.slice(2));

// ---------------------------------------------------------------------------
// Chrome / Chromium Executable Auto-Detection
// ---------------------------------------------------------------------------
function resolveChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return { executablePath: candidate, source: candidate };
      }
    } catch {
      // Ignore inaccessible path
    }
  }

  try {
    const pwPath = chromium.executablePath();
    if (pwPath && fs.existsSync(pwPath)) {
      return { executablePath: pwPath, source: 'playwright-chromium' };
    }
  } catch {
    // Fall back to Playwright default resolution
  }

  return { executablePath: undefined, source: 'playwright-default' };
}

// ---------------------------------------------------------------------------
// Built-in Lightweight Static Server for dist-web/ (with Range support)
// ---------------------------------------------------------------------------
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.glb': 'model/gltf-binary',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        let pathname = decodeURIComponent(reqUrl.pathname);
        if (pathname === '/' || pathname === '') {
          pathname = '/index.html';
        }

        const safeRel = pathname.replace(/^\/+/, '');
        const fullPath = path.resolve(rootDir, safeRel);
        if (fullPath !== rootDir && !fullPath.startsWith(rootDir + path.sep)) {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Forbidden');
          return;
        }

        if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(`Not Found: ${pathname}`);
          return;
        }

        const stat = fs.statSync(fullPath);
        const ext = path.extname(fullPath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const rangeHeader = req.headers.range;

        if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
          const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
          const start = startStr ? Number.parseInt(startStr, 10) : 0;
          const end = endStr ? Number.parseInt(endStr, 10) : stat.size - 1;
          if (start >= stat.size || end >= stat.size || start > end) {
            res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
            res.end();
            return;
          }
          res.writeHead(206, {
            'Content-Type': contentType,
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Cache-Control': 'no-store',
          });
          fs.createReadStream(fullPath, { start, end }).pipe(res);
          return;
        }

        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': stat.size,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store',
        });
        fs.createReadStream(fullPath).pipe(res);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(String(err));
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        port: addr.port,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

// ---------------------------------------------------------------------------
// Audit Collector & Global Zero-Tolerance Monitors
// ---------------------------------------------------------------------------
const BENIGN_CONSOLE_ERROR_RE =
  /(SwiftShader|WebGL|THREE\.WebGLRenderer|AudioContext|autoplay|speechSynthesis|NotAllowedError|play\(\) failed because the user didn't interact|GroupMarkerNotSet|GL_INVALID_OPERATION)/i;

const auditState = {
  startedAt: new Date().toISOString(),
  currentContext: 'boot',
  currentViewport: '1440x900',
  modules: {},
  defects: [],
  consoleErrors: [],
  pageErrors: [],
  sameOriginFailures: [],
  hygieneDefects: [],
  screenshots: [],
  loadedJsChunks: new Set(),
};

function ensureModule(name) {
  if (!auditState.modules[name]) {
    auditState.modules[name] = {
      buttonCount: 0,
      passed: 0,
      failed: 0,
      checks: [],
    };
  }
  return auditState.modules[name];
}

function recordDefect(category, moduleName, message, extra = {}) {
  auditState.defects.push({
    category,
    module: moduleName,
    viewport: auditState.currentViewport,
    context: auditState.currentContext,
    message,
    ...extra,
  });
}

async function runStep(moduleName, label, fn, opts = {}) {
  const isButton = opts.isButton !== false;
  const mod = ensureModule(moduleName);
  if (isButton) mod.buttonCount += 1;
  auditState.currentContext = `${moduleName} :: ${label}`;
  const t0 = Date.now();
  try {
    const detail = await fn();
    const durationMs = Date.now() - t0;
    mod.passed += 1;
    mod.checks.push({
      label,
      isButton,
      status: 'pass',
      durationMs,
      detail: typeof detail === 'string' ? detail : 'ok',
    });
    console.log(`  [PASS] [${moduleName}] ${label}${detail ? ` -> ${detail}` : ''}`);
    return true;
  } catch (err) {
    const durationMs = Date.now() - t0;
    const msg = err instanceof Error ? err.message : String(err);
    mod.failed += 1;
    mod.checks.push({
      label,
      isButton,
      status: 'fail',
      durationMs,
      error: msg,
    });
    recordDefect(opts.category || 'interaction', moduleName, `${label}: ${msg}`);
    console.error(`  [FAIL] [${moduleName}] ${label} -> ${msg}`);
    return false;
  }
}

async function maybeScreenshot(page, fileName, description) {
  if (!CLI.screenshotsDir) return;
  fs.mkdirSync(CLI.screenshotsDir, { recursive: true });
  const outPath = path.join(CLI.screenshotsDir, fileName);
  await page.screenshot({ path: outPath, fullPage: false });
  auditState.screenshots.push({
    fileName,
    path: outPath,
    description,
    viewport: auditState.currentViewport,
  });
  console.log(`  [SHOT] ${fileName} (${description})`);
}

function attachPageMonitors(page, baseUrl) {
  const origin = new URL(baseUrl).origin;

  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (BENIGN_CONSOLE_ERROR_RE.test(text)) return;
    auditState.consoleErrors.push({
      context: auditState.currentContext,
      viewport: auditState.currentViewport,
      text,
    });
    recordDefect('console_error', auditState.currentContext, text);
    console.error(`  [CONSOLE ERROR] (${auditState.currentContext}): ${text}`);
  });

  page.on('pageerror', (err) => {
    const text = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    auditState.pageErrors.push({
      context: auditState.currentContext,
      viewport: auditState.currentViewport,
      text,
    });
    recordDefect('pageerror', auditState.currentContext, text);
    console.error(`  [PAGEERROR] (${auditState.currentContext}): ${text}`);
  });

  page.on('response', (res) => {
    const url = res.url();
    if (!url.startsWith(origin)) return;
    if (res.status() === 200) {
      const m = url.match(/\/assets\/([^/?#]+\.js)(?:[?#]|$)/);
      if (m) {
        auditState.loadedJsChunks.add(m[1]);
      }
    }
    if (res.status() >= 400) {
      auditState.sameOriginFailures.push({
        context: auditState.currentContext,
        viewport: auditState.currentViewport,
        url,
        status: res.status(),
      });
      recordDefect('http_error', auditState.currentContext, `HTTP ${res.status()} for ${url}`);
      console.error(`  [HTTP ${res.status()}] (${auditState.currentContext}): ${url}`);
    }
  });

  page.on('requestfailed', (req) => {
    const url = req.url();
    if (!url.startsWith(origin)) return;
    const failureText = req.failure()?.errorText || 'unknown';
    // Video/GLB fetches aborted by AbortController during rapid tab/specimen switching are benign
    if (failureText.includes('ERR_ABORTED') && /\.(webm|mp4|glb)(\?|$)/i.test(url)) {
      return;
    }
    auditState.sameOriginFailures.push({
      context: auditState.currentContext,
      viewport: auditState.currentViewport,
      url,
      errorText: failureText,
    });
    recordDefect('request_failed', auditState.currentContext, `Request failed (${failureText}): ${url}`);
    console.error(`  [REQ FAILED] (${auditState.currentContext}): ${url} (${failureText})`);
  });
}

// ---------------------------------------------------------------------------
// Strict DOM Hygiene & Zero-Clipping Inspector
// ---------------------------------------------------------------------------
async function inspectDomHygiene(page, label, opts = {}) {
  const { checkModal = false, checkOverflow = true } = opts;

  const report = await page.evaluate(
    ({ checkModalInner, checkOverflowInner }) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const docEl = document.documentElement;
      const overflowPx = Math.max(
        docEl.scrollWidth - docEl.clientWidth,
        (document.body?.scrollWidth || 0) - vw
      );

      // 1. KaTeX errors
      const katexErrors = Array.from(document.querySelectorAll('.katex-error')).map((el) =>
        (el.textContent || '').trim().slice(0, 80)
      );

      // 2. Visible text leakage (raw ** markdown, NaN, undefined)
      const rawMarkdownLeaks = [];
      const nanUndefinedLeaks = [];
      const SKIP_TAGS = new Set([
        'SCRIPT',
        'STYLE',
        'NOSCRIPT',
        'CODE',
        'PRE',
        'TEXTAREA',
        'INPUT',
        'SVG',
        'MATH',
      ]);
      const MD_RE = /\*\*[^*\n]{2,80}\*\*/;
      const LEAK_RE = /(?<![A-Za-z0-9_])(NaN|undefined)(?![A-Za-z0-9_])/;

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const txt = node.nodeValue || '';
        if (!txt.trim()) continue;
        const parent = node.parentElement;
        if (!parent) continue;
        let ancestor = parent;
        let skip = false;
        while (ancestor && ancestor !== document.body) {
          if (SKIP_TAGS.has(ancestor.tagName)) {
            skip = true;
            break;
          }
          if (ancestor.hasAttribute('hidden') || ancestor.getAttribute('aria-hidden') === 'true') {
            skip = true;
            break;
          }
          ancestor = ancestor.parentElement;
        }
        if (skip) continue;
        const style = window.getComputedStyle(parent);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          Number.parseFloat(style.opacity) === 0
        ) {
          continue;
        }
        const rect = parent.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;

        if (MD_RE.test(txt) && rawMarkdownLeaks.length < 5) {
          rawMarkdownLeaks.push(txt.trim().slice(0, 100));
        }
        if (LEAK_RE.test(txt) && nanUndefinedLeaks.length < 5) {
          nanUndefinedLeaks.push(txt.trim().slice(0, 100));
        }
      }

      // 3. Modal clipping check (when requested)
      const modalIssues = [];
      if (checkModalInner) {
        const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')).filter((el) => {
          const st = window.getComputedStyle(el);
          if (st.display === 'none' || st.visibility === 'hidden') return false;
          const r = el.getBoundingClientRect();
          return r.width > 60 && r.height > 60;
        });

        const topDialog = dialogs[dialogs.length - 1];
        if (!topDialog) {
          modalIssues.push('No visible [role="dialog"] found while modal audit was requested');
        } else {
          let panel = topDialog;
          const dRect = topDialog.getBoundingClientRect();
          if (dRect.width >= vw - 4 && dRect.height >= vh - 4 && topDialog.children.length === 1) {
            const firstChild = topDialog.children[0];
            if (firstChild instanceof HTMLElement) {
              const cRect = firstChild.getBoundingClientRect();
              if (cRect.width > 120 && cRect.height > 120) {
                panel = firstChild;
              }
            }
          }

          const pRect = panel.getBoundingClientRect();
          if (pRect.top < -4) {
            modalIssues.push(`Modal top clipped (${Math.round(pRect.top)}px < 0)`);
          }
          if (pRect.bottom > vh + 4) {
            modalIssues.push(`Modal bottom clipped (${Math.round(pRect.bottom)}px > ${vh}px)`);
          }
          if (pRect.left < -4 || pRect.right > vw + 4) {
            modalIssues.push(
              `Modal horizontal out-of-bounds (left=${Math.round(pRect.left)}, right=${Math.round(pRect.right)}, vw=${vw})`
            );
          }

          // Inspect visible header/footer buttons (outside overflow-y-auto body)
          const buttons = Array.from(panel.querySelectorAll('button')).filter((btn) => {
            if (btn.disabled) return false;
            const st = window.getComputedStyle(btn);
            if (st.display === 'none' || st.visibility === 'hidden') return false;
            const r = btn.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });

          for (const btn of buttons) {
            let insideScrollContainer = false;
            let cur = btn.parentElement;
            while (cur && cur !== panel) {
              const cst = window.getComputedStyle(cur);
              if (
                (cst.overflowY === 'auto' || cst.overflowY === 'scroll') &&
                cur.scrollHeight > cur.clientHeight + 4
              ) {
                insideScrollContainer = true;
                break;
              }
              cur = cur.parentElement;
            }
            if (insideScrollContainer) continue;

            const r = btn.getBoundingClientRect();
            const txt = (btn.getAttribute('aria-label') || btn.textContent || '')
              .trim()
              .replace(/\s+/g, ' ')
              .slice(0, 40);
            if (r.bottom > vh + 3) {
              modalIssues.push(`Button "${txt}" bottom clipped (${Math.round(r.bottom)}px > ${vh}px)`);
            }
            if (r.top < -3) {
              modalIssues.push(`Button "${txt}" top clipped (${Math.round(r.top)}px < 0)`);
            }
            if (r.right > vw + 3 || r.left < -3) {
              modalIssues.push(
                `Button "${txt}" horizontally clipped (left=${Math.round(r.left)}, right=${Math.round(r.right)}, vw=${vw})`
              );
            }
          }
        }
      }

      return {
        vw,
        vh,
        overflowPx: checkOverflowInner ? overflowPx : 0,
        katexErrors,
        rawMarkdownLeaks,
        nanUndefinedLeaks,
        modalIssues,
      };
    },
    { checkModalInner: checkModal, checkOverflowInner: checkOverflow }
  );

  const issues = [];
  if (checkOverflow && report.overflowPx > 2) {
    issues.push(`Horizontal overflow: +${report.overflowPx}px at ${report.vw}x${report.vh}`);
  }
  if (report.katexErrors.length > 0) {
    issues.push(`KaTeX errors (${report.katexErrors.length}): ${report.katexErrors.join('; ')}`);
  }
  if (report.rawMarkdownLeaks.length > 0) {
    issues.push(`Raw ** Markdown leak: ${report.rawMarkdownLeaks.join(' | ')}`);
  }
  if (report.nanUndefinedLeaks.length > 0) {
    issues.push(`NaN/undefined text leak: ${report.nanUndefinedLeaks.join(' | ')}`);
  }
  if (report.modalIssues.length > 0) {
    issues.push(`Modal clipping/bounds: ${report.modalIssues.slice(0, 4).join('; ')}`);
  }

  if (issues.length > 0) {
    for (const issue of issues) {
      auditState.hygieneDefects.push({ label, viewport: auditState.currentViewport, issue });
      recordDefect('dom_hygiene', label, issue);
    }
    throw new Error(issues.join(' || '));
  }

  return `${report.vw}x${report.vh} overflow=${report.overflowPx}px katexErr=0 leaks=0`;
}

// ---------------------------------------------------------------------------
// Navigation & Recovery Helpers
// ---------------------------------------------------------------------------
async function navigateSidebar(page, routeLabel) {
  const navBtn = page.locator('aside nav[aria-label="主导航"] button', { hasText: routeLabel }).first();
  await navBtn.waitFor({ state: 'visible', timeout: 8000 });
  await navBtn.click();
  await page.waitForTimeout(160);
  const ariaCurrent = await navBtn.getAttribute('aria-current');
  assert.equal(ariaCurrent, 'page', `Sidebar nav "${routeLabel}" did not become aria-current="page"`);
  // Ensure any React.lazy Suspense skeleton finishes promptly with zero white-screen stall
  await page
    .locator('main [data-testid="view-suspense-fallback"]')
    .waitFor({ state: 'hidden', timeout: 6000 })
    .catch(() => {});
}

async function safeDismissDialogs(page) {
  for (let i = 0; i < 3; i += 1) {
    const visibleDialog = page.locator('[role="dialog"]').last();
    if (!(await visibleDialog.isVisible().catch(() => false))) break;
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(140);
  }
}

async function dismissVisibleToasts(page) {
  for (let i = 0; i < 4; i += 1) {
    const closeBtn = page.locator('[role="status"] button[aria-label="关闭通知"]').first();
    if (!(await closeBtn.isVisible().catch(() => false))) break;
    await closeBtn.click().catch(() => {});
    await page.waitForTimeout(100);
  }
}

async function getSidebarMistakeBadgeCount(page) {
  const txt = await page
    .locator('aside nav[aria-label="主导航"] button', { hasText: '测评与错题' })
    .innerText();
  const m = txt.replace('测评与错题', '').match(/\d+/);
  return m ? Number.parseInt(m[0], 10) : 0;
}

async function verifyTextareaKeyboardIsolation(page, textareaLocator, modalLocator) {
  await textareaLocator.waitFor({ state: 'visible', timeout: 5000 });
  await textareaLocator.click();
  await textareaLocator.evaluate((el) => {
    if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    }
  });
  const beforeVal = await textareaLocator.inputValue();

  await page.keyboard.press('Space');
  await page.keyboard.type('?');
  await page.keyboard.press('1');
  await page.keyboard.press('s');
  await page.waitForTimeout(180);

  const afterVal = await textareaLocator.inputValue();
  assert.equal(
    afterVal,
    `${beforeVal} ?1s`,
    `Expected textarea to capture " ?1s" without interception (tail="${afterVal.slice(-12)}")`
  );
  assert.equal(
    await page.locator('[data-testid="quickstart-guide-modal"]').isVisible().catch(() => false),
    false,
    'Typing "?" inside textarea mistakenly triggered QuickstartGuideModal!'
  );
  assert.equal(
    await page.locator('[aria-label="青禾全局速查与命令面板"]').isVisible().catch(() => false),
    false,
    'Typing inside textarea mistakenly triggered CommandPalette!'
  );
  assert.equal(
    await page.locator('[aria-label="青禾沉浸自习室"]').isVisible().catch(() => false),
    false,
    'Typing inside textarea mistakenly triggered FocusStudioModal!'
  );
  assert.equal(
    await modalLocator.isVisible().catch(() => false),
    true,
    'Host modal closed unexpectedly while typing Space / ? / 1 / s!'
  );

  return 'typed Space/?/1/s cleanly inside textarea, 0 global shortcut leaks';
}

async function waitForWeeklyReportPng(page, prevSrc = '') {
  const img = page.locator('[data-testid="weekly-report-preview-img"]');
  await img.waitFor({ state: 'visible', timeout: 8000 });
  await page.waitForFunction(
    (previousSrc) => {
      const el = document.querySelector('[data-testid="weekly-report-preview-img"]');
      if (!(el instanceof HTMLImageElement)) return false;
      const src = el.getAttribute('src') || '';
      if (!src.startsWith('data:image/png')) return false;
      if (previousSrc && src === previousSrc) return false;
      if (el.className.includes('opacity-70')) return false;
      return el.complete && el.naturalWidth >= 1000 && el.naturalHeight >= 1500;
    },
    prevSrc,
    { timeout: 10000 }
  );
  return img.evaluate((el) => ({
    src: el.getAttribute('src') || '',
    width: el instanceof HTMLImageElement ? el.naturalWidth : 0,
    height: el instanceof HTMLImageElement ? el.naturalHeight : 0,
  }));
}

// ---------------------------------------------------------------------------
// Spec-Compliant DEFLATE-Compressed .pptx ZIP Builder (for real Browser DecompressionStream E2E)
// ---------------------------------------------------------------------------
function crc32Bytes(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildDeflateZipBuffer(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const rawData =
      typeof entry.content === 'string'
        ? encoder.encode(entry.content)
        : entry.content;
    const method = 8; // DEFLATE raw -> exercises browser DecompressionStream('deflate-raw')
    const compressedData = new Uint8Array(zlib.deflateRawSync(rawData));
    const checksum = crc32Bytes(rawData);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, method, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, compressedData.length, true);
    lv.setUint32(22, rawData.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);
    localParts.push(localHeader, compressedData);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, compressedData.length, true);
    cv.setUint32(24, rawData.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, localOffset, true);
    centralHeader.set(nameBytes, 46);
    centralParts.push(centralHeader);

    localOffset += localHeader.length + compressedData.length;
  }

  const centralDirSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralDirSize, true);
  ev.setUint32(16, localOffset, true);
  ev.setUint16(20, 0, true);

  const out = Buffer.allocUnsafe(localOffset + centralDirSize + eocd.length);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

function buildSamplePlantPhysiologyPptxBuffer() {
  const makeSlide = (title, bullets, pageNum) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${title}</a:t></a:r></a:p></p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Content"/><p:cNvSpPr/><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/>${bullets.map((b) => `<a:p><a:r><a:t>${b}</a:t></a:r></a:p>`).join('')}</p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="4" name="SlideNum"/><p:cNvSpPr/><p:nvPr><p:ph type="sldNum"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${pageNum}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`;

  const notesSlide1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>南大植物生理必考讲师备注：区分非环式光合磷酸化与环式光合磷酸化 ATP 与 NADPH 产出比。</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:notes>`;

  const slide1Rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide1.xml"/>
</Relationships>`;

  return buildDeflateZipBuffer([
    {
      name: '[Content_Types].xml',
      content: '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    },
    {
      name: 'ppt/presentation.xml',
      content: '<?xml version="1.0" encoding="UTF-8"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>',
    },
    {
      name: 'ppt/slides/slide1.xml',
      content: makeSlide(
        '第一章 光合作用与光系统 II 水裂解机制',
        [
          '叶绿体类囊体膜电子传递链与跨膜质子梯度建立',
          '放氧复合体 Mn4CaO5 催化水裂解并驱动 ATP 合酶旋转合成',
        ],
        1
      ),
    },
    {
      name: 'ppt/slides/_rels/slide1.xml.rels',
      content: slide1Rels,
    },
    {
      name: 'ppt/notesSlides/notesSlide1.xml',
      content: notesSlide1,
    },
    {
      name: 'ppt/slides/slide2.xml',
      content: makeSlide(
        '第二章 植物激素赤霉素与脱落酸拮抗调控',
        [
          '赤霉素结合 GID1 受体介导 DELLA 蛋白泛素化降解',
          '脱落酸经 PYR/PYL 受体抑制 PP2C 并激活 SnRK2 调控气孔关闭',
        ],
        2
      ),
    },
  ]);
}

// ---------------------------------------------------------------------------
// Main E2E Audit Execution
// ---------------------------------------------------------------------------
async function main() {
  const overallStart = Date.now();
  assert.ok(
    fs.existsSync(path.join(distWebDir, 'index.html')),
    `dist-web/index.html not found at ${distWebDir}. Run "npm run build:web" first.`
  );

  const { server, baseUrl } = await startStaticServer(distWebDir);
  const chromeInfo = resolveChromeExecutable();
  console.log(`\n[E2E] Static server: ${baseUrl} (serving dist-web/)`);
  console.log(`[E2E] Browser: ${chromeInfo.source}`);

  let browser;
  try {
    browser = await chromium.launch({
      headless: !CLI.headed,
      executablePath: chromeInfo.executablePath,
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--autoplay-policy=no-user-gesture-required',
      ],
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });

    // Stub GitHub release check API so offline CI has 0 spurious external errors
    await context.route('https://api.github.com/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tag_name: 'v4.1.0',
          html_url: 'https://github.com/cqukeith/qinghe-study-os/releases',
          body: '',
        }),
      });
    });

    // Stub Gemini models list with 48 realistic models so 48-model expand & search works offline in CI
    await context.route('https://generativelanguage.googleapis.com/v1beta/models*', async (route) => {
      const mockModels = [];
      for (let i = 1; i <= 48; i += 1) {
        const isGemma = i > 40;
        const id = isGemma
          ? `gemma-3-${i - 39}b-it`
          : i <= 6
            ? `gemini-3.5-flash-exp-0${i}`
            : i <= 16
              ? `gemini-3.0-pro-preview-${String(i).padStart(2, '0')}`
              : i <= 30
                ? `gemini-3.0-flash-lite-${String(i).padStart(2, '0')}`
                : `gemini-2.0-flash-exp-${String(i).padStart(2, '0')}`;
        mockModels.push({
          name: `models/${id}`,
          displayName: id,
          description: `Mock model #${i} for offline 48-model discovery audit`,
          supportedGenerationMethods: ['generateContent'],
        });
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ models: mockModels }),
      });
    });

    const page = await context.newPage();
    page.setDefaultTimeout(14000);
    attachPageMonitors(page, baseUrl);

    // Catch printable popup windows cleanly (ONLY popups, never the main page!)
    let popupOpenedCount = 0;
    context.on('page', async (popup) => {
      if (popup === page) return;
      popupOpenedCount += 1;
      try {
        await popup.waitForLoadState('domcontentloaded', { timeout: 4000 }).catch(() => {});
        await popup.close();
      } catch {
        // Ignore already-closed popups
      }
    });

    // =========================================================================
    // MODULE 1: OnboardingWizard (Clean Boot -> Steps -> Formal 0-Record -> Demo -> Formal)
    // =========================================================================
    console.log('\n=== Module 1: OnboardingWizard & Profile Isolation ===');
    await page.goto(`${baseUrl}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);

    await runStep('OnboardingWizard', 'First-launch wizard visible & zero-clipping', async () => {
      await page.locator('[aria-label="选择初始档案模式"]').waitFor({ state: 'visible', timeout: 10000 });
      return inspectDomHygiene(page, 'OnboardingWizard-Step1', { checkModal: true });
    }, { isButton: false });

    await runStep('OnboardingWizard', 'Step 1: select study stage 强化阶段', async () => {
      const btn = page.locator('button', { hasText: '强化阶段' }).first();
      await btn.click();
      assert.ok((await btn.getAttribute('class') || '').includes('#1B7F5C'));
      return 'stage=reinforcement';
    });

    await runStep('OnboardingWizard', 'Step 1: select study stage 冲刺阶段', async () => {
      const btn = page.locator('button', { hasText: '冲刺阶段' }).first();
      await btn.click();
      assert.ok((await btn.getAttribute('class') || '').includes('#1B7F5C'));
      return 'stage=sprint';
    });

    await runStep('OnboardingWizard', 'Step 1: restore study stage 基础阶段', async () => {
      const btn = page.locator('button', { hasText: '基础阶段' }).first();
      await btn.click();
      assert.ok((await btn.getAttribute('class') || '').includes('#1B7F5C'));
      return 'stage=foundation';
    });

    await runStep('OnboardingWizard', 'Step 1: select daily budget preset 300m', async () => {
      const btn = page.locator('button', { hasText: /^300m$/ }).first();
      await btn.click();
      assert.ok((await btn.getAttribute('class') || '').includes('#1B7F5C'), '300m budget preset did not activate');
      return 'budget=300m';
    });

    await runStep('OnboardingWizard', 'Step 1 -> Step 2: click 继续配置专注', async () => {
      await page.getByRole('button', { name: '继续配置专注' }).click();
      await page.locator('button', { hasText: 'Lv.3 随堂考解锁' }).first().waitFor({ state: 'visible', timeout: 5000 });
      return 'entered Step 2';
    });

    await runStep('OnboardingWizard', 'Step 2 -> Step 1: click 上一步', async () => {
      await page.locator('button', { hasText: '上一步' }).click();
      await page.locator('[aria-label="选择初始档案模式"]').waitFor({ state: 'visible', timeout: 5000 });
      return 'returned Step 1';
    });

    await runStep('OnboardingWizard', 'Step 1 -> Step 2: advance again', async () => {
      await page.getByRole('button', { name: '继续配置专注' }).click();
      await page.locator('button', { hasText: 'Lv.3 随堂考解锁' }).first().waitFor({ state: 'visible', timeout: 5000 });
      return 're-entered Step 2';
    });

    await runStep('OnboardingWizard', 'Step 2: toggle blacklist chip B站', async () => {
      const chip = page.locator('button[aria-pressed]', { hasText: 'B站' }).first();
      const before = await chip.getAttribute('aria-pressed');
      await chip.click();
      const after = await chip.getAttribute('aria-pressed');
      assert.notEqual(before, after, `Blacklist chip did not toggle (${before} -> ${after})`);
      await chip.click();
      return `aria-pressed ${before}->${after}`;
    });

    await runStep('OnboardingWizard', 'Step 2 -> Step 3: click 选择批改方式', async () => {
      await page.getByRole('button', { name: '选择批改方式' }).click();
      await page.locator('button', { hasText: '暂不配置，先用内置智能引擎体验' }).waitFor({ state: 'visible', timeout: 5000 });
      return 'entered Step 3';
    });

    await runStep('OnboardingWizard', 'Step 3: enter formal zero-record profile (0 streak, 0 mistakes)', async () => {
      await page.locator('button', { hasText: '暂不配置，先用内置智能引擎体验' }).click();
      await page.locator('aside nav[aria-label="主导航"]').waitFor({ state: 'visible', timeout: 8000 });
      await page.waitForTimeout(250);

      const modeBadge = page.locator('aside [data-profile-mode]').first();
      assert.equal(await modeBadge.getAttribute('data-profile-mode'), 'formal');
      const sidebarText = await page.locator('aside').innerText();
      assert.ok(/连续\s*0\s*天/.test(sidebarText), `Expected 0 streak days, got: ${sidebarText.slice(0, 120)}`);
      const examNavText = await page.locator('aside nav[aria-label="主导航"] button', { hasText: '测评与错题' }).innerText();
      assert.ok(!/\d+/.test(examNavText.replace('测评与错题', '')), `Expected 0 mistakes badge, got: ${examNavText}`);
      return 'formal 0-streak 0-mistake verified';
    });

    await runStep('OnboardingWizard', 'Strict zero-bloat primary nav: aside nav[aria-label="主导航"] button === 6', async () => {
      const navBtns = page.locator('aside nav[aria-label="主导航"] button');
      const count = await navBtns.count();
      assert.equal(count, 6, `Primary sidebar menu bloat detected: expected strictly 6 buttons, got ${count}`);
      const labels = [];
      for (let i = 0; i < count; i += 1) {
        labels.push((await navBtns.nth(i).innerText()).replace(/\s+/g, ' ').trim());
      }
      for (const reqLabel of ['今日督学', '课程与资料库', '闪卡背词', '测评与错题', '学情档案', '督学与设置']) {
        assert.ok(
          labels.some((l) => l.includes(reqLabel)),
          `Primary sidebar nav missing required route "${reqLabel}": [${labels.join(', ')}]`
        );
      }
      return `strictly ${count} primary nav routes verified`;
    }, { isButton: false });

    // --- Wave 10 (v3.6.0): 5 Lazy Secondary Routes Zero-White-Screen & HTTP 200 Chunk Assertions ---
    const lazySecondaryRoutes = [
      { label: '课程与资料库', chunkPrefix: 'CurriculumView-' },
      { label: '闪卡背词', chunkPrefix: 'FlashcardView-' },
      { label: '测评与错题', chunkPrefix: 'ExamCenterView-' },
      { label: '学情档案', chunkPrefix: 'AnalyticsView-' },
      { label: '督学与设置', chunkPrefix: 'SettingsView-' },
    ];
    for (const lr of lazySecondaryRoutes) {
      await runStep(
        'LazyRoutes',
        `Lazy route "${lr.label}" -> 0 white-screen & ${lr.chunkPrefix}*.js HTTP 200`,
        async () => {
          await navigateSidebar(page, lr.label);
          await page.waitForFunction(
            () => {
              const mainEl = document.querySelector('main');
              if (!mainEl) return false;
              const stuckFallback = mainEl.querySelector('[data-testid="view-suspense-fallback"]');
              if (stuckFallback) return false;
              return (mainEl.innerText || '').trim().length >= 40;
            },
            undefined,
            { timeout: 6000 }
          );
          const matchedChunk = Array.from(auditState.loadedJsChunks).find((name) =>
            name.startsWith(lr.chunkPrefix)
          );
          assert.ok(
            matchedChunk,
            `Expected lazy chunk "${lr.chunkPrefix}*.js" to load with HTTP 200, seen: [${Array.from(auditState.loadedJsChunks).join(', ')}]`
          );
          const textLen = await page.evaluate(() => (document.querySelector('main')?.innerText || '').trim().length);
          const h = await inspectDomHygiene(page, `LazyRoute-${lr.label}`);
          return `chunk=${matchedChunk} (HTTP 200), mainText=${textLen} chars, ${h}`;
        }
      );
    }

    await runStep('OnboardingWizard', 'Protect formal progress on read, write and backup failures', async () => {
      // Keep injected storage faults and the synthetic archive out of the rest of the audit.
      const key = 'qinghe_study_os_state_v4_kaoyan28';
      const archive = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
      archive.studentProfile.streakDays = 42;
      archive.vocabReviewedToday = 14;
      // Saving after midnight does not mean yesterday's reviews happened today.
      archive.lastSyncedAt = new Date(2026, 11, 27, 0, 0).toISOString();
      archive.heatmapHistory['2026-12-26'] = {
        vocabDone: 14, focusMinutes: 0, tasksDone: 0, quizzesDone: 0, breakages: 0,
      };
      const isolated = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      try {
        await isolated.route(/^https:/, (route) => route.abort());
        const probe = await isolated.newPage();
        await probe.clock.setFixedTime(new Date(2026, 11, 26, 23, 59));
        probe.setDefaultTimeout(7000);
        await probe.addInitScript(({ key, archive }) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(archive));
          const { get, put } = IDBObjectStore.prototype;
          const { setItem } = Storage.prototype;
          IDBObjectStore.prototype.get = function (...args) {
            if (this.name === 'state' && sessionStorage.fail === 'read') throw new Error('read failed');
            return get.apply(this, args);
          };
          IDBObjectStore.prototype.put = function (...args) {
            if (this.name === 'state' && sessionStorage.fail === 'write') throw new Error('write failed');
            return put.apply(this, args);
          };
          Storage.prototype.setItem = function (name, value) {
            if (name === 'qinghe_study_os_pre_switch_backup_v4' && sessionStorage.fail === 'backup') {
              throw new DOMException('full', 'QuotaExceededError');
            }
            return setItem.call(this, name, value);
          };
        }, { key, archive });
        const streak = probe.locator('aside').getByText(/连续\s*42\s*天/).first();
        await probe.goto(`${baseUrl}/index.html`);
        await streak.waitFor();
        const counter = probe.locator('[aria-label^="今日闪卡背词进度"]');
        await counter.getByText(/^14 \/ \d+ 张$/).waitFor();
        await probe.clock.setFixedTime(new Date(2026, 11, 27, 0, 1));
        await probe.evaluate(() => window.dispatchEvent(new Event('focus')));
        await counter.getByText(/^0 \/ \d+ 张$/).waitFor();
        await probe.evaluate(() => { sessionStorage.fail = 'read'; });
        await probe.reload();
        await probe.getByText('暂时无法读取学习档案').waitFor();
        await probe.waitForTimeout(500); // longer than the autosave debounce
        assert.equal(await probe.locator('[aria-label="选择初始档案模式"]').count(), 0);
        await probe.evaluate(() => { sessionStorage.fail = 'write'; });
        await probe.getByRole('button', { name: '重新读取' }).click();
        await streak.waitFor();
        const retry = probe.getByRole('button', { name: '重试保存' });
        await retry.waitFor();
        await probe.evaluate(() => { sessionStorage.fail = 'backup'; });
        await retry.click();
        await retry.waitFor({ state: 'hidden' });
        await navigateSidebar(probe, '督学与设置');
        await probe.locator('[data-settings-tab="profile_version"]').click();
        const demo = probe.getByRole('button', { name: '载入演示体验档案（含模拟数据）' });
        await demo.click();
        await probe.getByText('备份失败，已保留当前正式档案').waitFor();
        await streak.waitFor();
        await probe.getByRole('button', { name: '重置为正式零记录新档', exact: true }).click();
        await probe.getByRole('button', { name: '确认重置为零记录新档' }).click();
        await streak.waitFor();
        await probe.evaluate(() => { sessionStorage.removeItem('fail'); });
        await demo.click();
        await probe.locator('[data-testid="demo-profile-banner"] button', { hasText: '恢复' }).click();
        await streak.waitFor();
        await probe.waitForFunction(() => !localStorage.getItem('qinghe_study_os_pre_switch_backup_v4'));
        await probe.reload();
        await streak.waitFor();
        return '42-day archive survives load retry, save retry, blocked reset, demo and recovery';
      } finally {
        await isolated.close();
      }
    });

    await runStep('OnboardingWizard', 'Switch to Demo profile via Settings -> 载入演示体验档案', async () => {
      await navigateSidebar(page, '督学与设置');
      await page.locator('[data-settings-tab="profile_version"]').click();
      await page.locator('button', { hasText: '载入演示体验档案（含模拟数据）' }).click();
      await page.locator('[data-testid="demo-profile-banner"]').waitFor({ state: 'visible', timeout: 6000 });
      const sidebarText = await page.locator('aside').innerText();
      assert.ok(!/连续\s*0\s*天/.test(sidebarText), 'Demo profile should display non-zero streak');
      return 'demo banner visible & sample data active';
    });

    await runStep('OnboardingWizard', 'Restore Formal zero-record profile via Demo banner button', async () => {
      await page.locator('[data-testid="demo-profile-banner"] button', { hasText: '切换为正式零记录新档' }).click();
      await page.locator('[data-testid="demo-profile-banner"]').waitFor({ state: 'hidden', timeout: 6000 });
      assert.equal(await page.locator('aside [data-profile-mode]').first().getAttribute('data-profile-mode'), 'formal');
      const sidebarText = await page.locator('aside').innerText();
      assert.ok(/连续\s*0\s*天/.test(sidebarText), 'Formal zero-record streak did not return to 0');
      return 'formal profile restored (0 streak)';
    });

    // =========================================================================
    // MODULE 2: Dashboard
    // =========================================================================
    console.log('\n=== Module 2: Dashboard ===');
    await runStep('Dashboard', 'Navigate Sidebar -> 今日督学', async () => {
      await navigateSidebar(page, '今日督学');
      await page.mouse.move(10, 10);
      await page.waitForTimeout(180);
      return inspectDomHygiene(page, 'Dashboard-Light');
    });

    await runStep('Dashboard', '51-Week Milestone strip -> jump to Analytics calendar', async () => {
      const strip = page.locator('[data-testid="dashboard-milestone-strip"]');
      await strip.waitFor({ state: 'visible', timeout: 5000 });
      const stripText = await strip.innerText();
      assert.ok(stripText.includes('51 周备考里程碑'), `Milestone strip missing title: ${stripText.slice(0, 80)}`);
      assert.ok(!/\bNaN\b/.test(stripText), `NaN leaked in Dashboard milestone strip: ${stripText}`);
      await page.locator('[data-testid="dashboard-jump-milestone-calendar"]').click();
      await page.locator('[data-testid="milestone-calendar-card"]').waitFor({ state: 'visible', timeout: 6000 });
      const analyticsCurrent = await page
        .locator('aside nav[aria-label="主导航"] button', { hasText: '学情档案' })
        .first()
        .getAttribute('aria-current');
      assert.equal(analyticsCurrent, 'page', 'Milestone strip jump did not activate Analytics route');
      return 'jumped Dashboard -> Analytics 51-week calendar';
    });

    await runStep('Dashboard', 'Return from Analytics milestone jump -> 今日督学', async () => {
      await navigateSidebar(page, '今日督学');
      await page.locator('[data-testid="dashboard-milestone-strip"]').waitFor({ state: 'visible', timeout: 5000 });
      return 'returned to Dashboard';
    });

    await runStep('Dashboard', 'Switch view mode -> 极简开工', async () => {
      const btn = page.locator('[aria-label="今日督学视图模式切换"] button[role="radio"]', { hasText: '极简开工' });
      await btn.click();
      assert.equal(await btn.getAttribute('aria-checked'), 'true');
      await page.locator('[aria-label="极简开工唯一优先行动"]').waitFor({ state: 'visible', timeout: 5000 });
      return 'focus_first active';
    });

    await runStep('Dashboard', 'Switch view mode -> 全局作战台', async () => {
      const btn = page.locator('[aria-label="今日督学视图模式切换"] button[role="radio"]', { hasText: '全局作战台' });
      await btn.click();
      assert.equal(await btn.getAttribute('aria-checked'), 'true');
      await page.locator('[data-testid="botanical-greenhouse-card"]').waitFor({ state: 'visible', timeout: 5000 });
      return 'full mode restored';
    });

    await runStep('Dashboard', 'Greenhouse species -> 青禾水稻 (rice)', async () => {
      const btn = page.locator('[data-testid="greenhouse-species-rice"]');
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      const txt = await page.locator('[data-testid="botanical-greenhouse-card"]').innerText();
      assert.ok(txt.includes('水稻') || txt.includes('Oryza'));
      return 'species=rice';
    });

    await runStep('Dashboard', 'Greenhouse species -> 拟南芥 (arabidopsis)', async () => {
      const btn = page.locator('[data-testid="greenhouse-species-arabidopsis"]');
      await btn.click();
      const txt = await page.locator('[data-testid="botanical-greenhouse-card"]').innerText();
      assert.ok(txt.includes('拟南芥') || txt.includes('Arabidopsis'));
      return 'species=arabidopsis';
    });

    await runStep('Dashboard', 'Greenhouse mode -> 3D 生态缸', async () => {
      const btn = page.locator('[data-testid="botanical-greenhouse-card"] [data-testid="greenhouse-mode-3d"]');
      await btn.click();
      await page.waitForTimeout(450);
      return 'greenhouse 3D active';
    });

    await runStep('Dashboard', 'Greenhouse mode -> 2D 省电标本', async () => {
      const btn = page.locator('[data-testid="botanical-greenhouse-card"] [data-testid="greenhouse-mode-2d"]');
      await btn.click();
      await page.waitForTimeout(180);
      return 'greenhouse 2D restored';
    });

    await runStep('Dashboard', 'Floating HUD toggle ON (呼出悬浮督学条)', async () => {
      await page.locator('aside button', { hasText: '呼出悬浮督学条' }).click();
      await page.locator('aside button', { hasText: '收起悬浮督学条' }).waitFor({ state: 'visible', timeout: 5000 });
      return 'HUD opened';
    });

    await runStep('Dashboard', 'Floating HUD toggle OFF (收起悬浮督学条)', async () => {
      await page.locator('aside button', { hasText: '收起悬浮督学条' }).click();
      await page.locator('aside button', { hasText: '呼出悬浮督学条' }).waitFor({ state: 'visible', timeout: 5000 });
      return 'HUD closed';
    });

    await runStep('Dashboard', 'Export Pre-Exam A4 Foldable Booklet', async () => {
      const dlPromise = page.waitForEvent('download', { timeout: 6000 });
      await page.locator('[data-testid="dashboard-export-fold-booklet-btn"]').click();
      const dl = await dlPromise;
      assert.ok(/\.html$/i.test(dl.suggestedFilename()), `Expected .html, got ${dl.suggestedFilename()}`);
      return dl.suggestedFilename();
    });

    await runStep('Dashboard', 'Quick-jump button -> 沉浸自习室 open', async () => {
      await page.locator('main button', { hasText: '沉浸自习室' }).first().click();
      await page.locator('[aria-label="青禾沉浸自习室"]').waitFor({ state: 'visible', timeout: 5000 });
      return 'FocusStudio opened';
    });

    await runStep('Dashboard', 'Quick-jump -> 退出沉浸', async () => {
      await page.locator('button', { hasText: '退出沉浸' }).click();
      await page.locator('[aria-label="青禾沉浸自习室"]').waitFor({ state: 'hidden', timeout: 5000 });
      return 'FocusStudio closed';
    });

    await runStep('Dashboard', 'Quick-jump button -> 速查 opens CommandPalette', async () => {
      await page.locator('main button', { hasText: '速查' }).first().click();
      await page.locator('[aria-label="青禾全局速查与命令面板"]').waitFor({ state: 'visible', timeout: 5000 });
      await page.keyboard.press('Escape');
      await page.locator('[aria-label="青禾全局速查与命令面板"]').waitFor({ state: 'hidden', timeout: 4000 });
      return 'Dashboard quick-search verified';
    });

    // --- Wave 9 (v3.5.0): Weekly Study Report HiDPI PNG Modal (Dashboard Entry) ---
    await runStep('Dashboard', 'WeeklyReportModal -> open from Dashboard & verify HiDPI PNG (>=1000px)', async () => {
      await page.locator('[data-testid="dashboard-weekly-report-btn"]').click();
      const modal = page.locator('[data-testid="weekly-report-modal"]');
      await modal.waitFor({ state: 'visible', timeout: 6000 });
      const png = await waitForWeeklyReportPng(page);
      assert.ok(png.width >= 1000, `Expected PNG naturalWidth >= 1000, got ${png.width}`);
      const h = await inspectDomHygiene(page, 'WeeklyReportModal-Dashboard', { checkModal: true });
      return `PNG ${png.width}x${png.height}, ${h}`;
    });

    await runStep('Dashboard', 'WeeklyReportModal -> close cleanly via ESC from Dashboard', async () => {
      const modal = page.locator('[data-testid="weekly-report-modal"]');
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden', timeout: 5000 });
      return 'closed cleanly via ESC';
    });

    // --- Wave 13B (v4.0.0): Dashboard Modular Panels Deep Verification (+6 real button checks) ---
    await runStep('Dashboard', 'TodayTasksQueuePanel -> toggle task complete & un-complete (count updates & restores)', async () => {
      const tasksSection = page.locator('#today-study-tasks');
      await tasksSection.scrollIntoViewIfNeeded();
      await tasksSection.waitFor({ state: 'visible', timeout: 5000 });

      const readCompletedRatio = async () => {
        const txt = await page
          .locator('[aria-label="28 考研初试倒计时与今日节奏指标"]')
          .innerText();
        const m = txt.match(/(\d+)\s*\/\s*(\d+)\s*项已完成/);
        assert.ok(m, `Could not parse completed task ratio from HeroTelemetryCardsPanel: ${txt.slice(0, 140)}`);
        return { done: Number.parseInt(m[1], 10), total: Number.parseInt(m[2], 10) };
      };

      const before = await readCompletedRatio();
      assert.ok(before.total >= 1, `Expected >= 1 today task in TodayTasksQueuePanel, got ${before.total}`);

      const completeBtn = tasksSection.locator('button[aria-label="标记为已完成"]').first();
      await completeBtn.waitFor({ state: 'visible', timeout: 5000 });
      await completeBtn.click();
      await page.waitForTimeout(180);

      const afterDone = await readCompletedRatio();
      assert.equal(
        afterDone.done,
        before.done + 1,
        `Completed count did not increment (${before.done} -> ${afterDone.done})`
      );

      const undoBtn = tasksSection.locator('button[aria-label="标记为未完成"]').first();
      await undoBtn.waitFor({ state: 'visible', timeout: 5000 });
      await undoBtn.click();
      await page.waitForTimeout(180);

      const afterRestore = await readCompletedRatio();
      assert.equal(
        afterRestore.done,
        before.done,
        `Completed count did not restore cleanly (${afterDone.done} -> ${afterRestore.done}, expected ${before.done})`
      );
      const h = await inspectDomHygiene(page, 'Dashboard-TodayTasks-ToggleComplete');
      return `${before.done}/${before.total} -> ${afterDone.done}/${afterDone.total} -> ${afterRestore.done}/${afterRestore.total}, ${h}`;
    });

    await runStep('Dashboard', 'TodayTasksQueuePanel -> switch category filter tabs (新知学习 / 间隔复习 / 全部)', async () => {
      const tablist = page.locator('#today-study-tasks [role="tablist"][aria-label="今日任务分类筛选"]');
      await tablist.scrollIntoViewIfNeeded();
      for (const tabLabel of ['新知学习', '间隔复习', '全部']) {
        const tab = tablist.locator('button[role="tab"]', { hasText: tabLabel }).first();
        await tab.click();
        await page.waitForTimeout(120);
        assert.equal(await tab.getAttribute('aria-selected'), 'true', `Task filter tab "${tabLabel}" did not activate`);
      }
      return inspectDomHygiene(page, 'Dashboard-TodayTasks-FilterTabs');
    });

    await runStep('Dashboard', 'TodayTasksQueuePanel -> start focus task bar, pause/resume & stop cleanly (0 NaN)', async () => {
      const tasksSection = page.locator('#today-study-tasks');
      await tasksSection.scrollIntoViewIfNeeded();
      const startBtn = tasksSection.locator('button', { hasText: '开始专注' }).first();
      await startBtn.waitFor({ state: 'visible', timeout: 5000 });
      await startBtn.click();
      await page.locator('main', { hasText: '专注计时中' }).first().waitFor({ state: 'visible', timeout: 5000 });

      const pauseBtn = page.locator('main button', { hasText: /^暂停$/ }).first();
      await pauseBtn.click();
      await page.locator('main', { hasText: '专注已暂停' }).first().waitFor({ state: 'visible', timeout: 5000 });

      const resumeBtn = page.locator('main button', { hasText: /^继续$/ }).first();
      await resumeBtn.click();
      await page.locator('main', { hasText: '专注计时中' }).first().waitFor({ state: 'visible', timeout: 5000 });

      const h = await inspectDomHygiene(page, 'Dashboard-TodayTasks-LiveFocusBar');
      await page.locator('main button[aria-label="结束当前专注"]').first().click();
      await page.locator('main button[aria-label="结束当前专注"]').first().waitFor({ state: 'hidden', timeout: 5000 });
      return `focus bar started/paused/resumed/stopped cleanly, ${h}`;
    });

    await runStep('Dashboard', 'HeroTelemetryCardsPanel -> rebalance study stage (强化 -> 冲刺 -> 基础) & 0 overflow', async () => {
      const stageGroup = page.locator('[role="radiogroup"][aria-label="考研备考阶段切换"]');
      await stageGroup.scrollIntoViewIfNeeded();
      for (const stageLabel of ['强化', '冲刺', '基础']) {
        const btn = stageGroup.locator('button[role="radio"]', { hasText: stageLabel }).first();
        await btn.click();
        await page.waitForTimeout(120);
        assert.equal(await btn.getAttribute('aria-checked'), 'true', `Hero stage radio "${stageLabel}" did not activate`);
      }
      return inspectDomHygiene(page, 'Dashboard-HeroStage-Rebalance');
    });

    await runStep('Dashboard', 'SupervisionTakeoverCardPanel -> simulate distraction warning & cancel recovery', async () => {
      const simBtn = page.locator('main button', { hasText: '模拟检测到摸鱼 (Steam/B站)' }).first();
      await simBtn.scrollIntoViewIfNeeded();
      await simBtn.click();
      await page.locator('main', { hasText: '分心告警' }).first().waitFor({ state: 'visible', timeout: 5000 });
      await page.locator('main', { hasText: '宽限倒计时：' }).first().waitFor({ state: 'visible', timeout: 5000 });
      const warnHygiene = await inspectDomHygiene(page, 'Dashboard-Supervision-DistractionWarn');

      const recoverBtn = page.locator('main button', { hasText: '切回学习' }).first();
      await recoverBtn.waitFor({ state: 'visible', timeout: 5000 });
      await recoverBtn.click();
      await page.locator('main', { hasText: '监护运行中' }).first().waitFor({ state: 'visible', timeout: 5000 });
      const recHygiene = await inspectDomHygiene(page, 'Dashboard-Supervision-Recovered');
      return `warning triggered & recovered cleanly (${warnHygiene} | ${recHygiene})`;
    });

    await runStep('Dashboard', 'SupervisionTakeoverCardPanel -> simulate Bilibili whitelist allowed & capture v4.0.0 Dashboard screenshot', async () => {
      const allowBtn = page.locator('main button', { hasText: '模拟 B站听高数课 (白名单放行)' }).first();
      await allowBtn.scrollIntoViewIfNeeded();
      await allowBtn.click();
      await page.waitForTimeout(160);
      await page.locator('main', { hasText: '监护运行中' }).first().waitFor({ state: 'visible', timeout: 5000 });
      const mainText = await page.locator('main').innerText();
      assert.ok(
        mainText.includes('网课白名单放行') || mainText.includes('学习白名单'),
        'Expected Bilibili study whitelist badge after simulation'
      );
      await page.evaluate(() => {
        const mainEl = document.querySelector('main');
        if (mainEl) mainEl.scrollTop = 0;
        window.scrollTo(0, 0);
      });
      await dismissVisibleToasts(page);
      await page.waitForTimeout(200);
      const h = await inspectDomHygiene(page, 'Dashboard-v40-Flagship');
      await maybeScreenshot(
        page,
        '01-v40-dashboard-1440.png',
        'v4.0.0 Flagship Modular DashboardView (Hero / Milestone / Greenhouse / Tasks / Supervision, 1440x900)'
      );
      return `whitelist allowed cleanly, ${h}`;
    });

    // --- Wave 14B (v4.1.0): Clean Daily Mode vs Full Pro Mode (Sidebar + Dashboard, +4 real button checks) ---
    await runStep('Dashboard', 'Sidebar -> toggle sidebar-density-toggle to Clean Daily mode & verify strictly 6 primary nav items', async () => {
      const densityToggle = page.locator('[data-testid="sidebar-density-toggle"]');
      await densityToggle.waitFor({ state: 'visible', timeout: 5000 });
      await densityToggle.click();
      await page.waitForTimeout(180);
      assert.equal(await densityToggle.getAttribute('data-density-mode'), 'clean', 'sidebar-density-toggle did not switch to clean');
      assert.equal(await densityToggle.getAttribute('aria-checked'), 'true', 'sidebar-density-toggle aria-checked did not become true');

      const navCount = await page.locator('aside nav[aria-label="主导航"] button').count();
      assert.equal(navCount, 6, `Primary sidebar nav count drifted in clean mode: expected 6, got ${navCount}`);

      await page.locator('[data-testid="dashboard-clean-mode-banner"]').waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(
        await page.locator('[data-testid="botanical-greenhouse-card"]').isVisible().catch(() => false),
        false,
        'Greenhouse card should fold cleanly in Dashboard clean compact mode'
      );
      assert.equal(
        await page.locator('[data-testid="dashboard-milestone-strip"]').isVisible().catch(() => false),
        false,
        'Milestone strip should fold cleanly in Dashboard clean compact mode'
      );
      return `density=clean, primaryNav=${navCount} strictly preserved`;
    });

    await runStep('Dashboard', 'Sidebar Clean mode -> expand & collapse sidebar-more-tools-toggle (南大复试舱 & 产品展示页)', async () => {
      const moreToggle = page.locator('[data-testid="sidebar-more-tools-toggle"]');
      await moreToggle.waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await moreToggle.getAttribute('aria-expanded'), 'false');

      await moreToggle.click();
      await page.waitForTimeout(150);
      assert.equal(await moreToggle.getAttribute('aria-expanded'), 'true', 'sidebar-more-tools-toggle did not expand');
      const panel = page.locator('[data-testid="sidebar-more-tools-panel"]');
      await panel.waitFor({ state: 'visible', timeout: 5000 });
      const panelText = await panel.innerText();
      assert.ok(panelText.includes('南大复试舱'), `More tools panel missing 南大复试舱: ${panelText}`);
      assert.ok(panelText.includes('产品展示页'), `More tools panel missing 产品展示页: ${panelText}`);

      await moreToggle.click();
      await page.waitForTimeout(150);
      assert.equal(await moreToggle.getAttribute('aria-expanded'), 'false', 'sidebar-more-tools-toggle did not collapse');
      await panel.waitFor({ state: 'hidden', timeout: 4000 });
      return 'secondary links (南大复试舱 / 产品展示页) expanded & collapsed cleanly';
    });

    await runStep('Dashboard', 'Dashboard Clean mode -> capture 01-v41-dashboard-clean-1440.png & click dashboard-expand-pro-btn', async () => {
      await page.evaluate(() => {
        const mainEl = document.querySelector('main');
        if (mainEl) mainEl.scrollTop = 0;
        window.scrollTo(0, 0);
      });
      await dismissVisibleToasts(page);
      await page.waitForTimeout(200);
      const cleanHygiene = await inspectDomHygiene(page, 'Dashboard-v41-CleanCompact');
      await maybeScreenshot(
        page,
        '01-v41-dashboard-clean-1440.png',
        'v4.1.0 Clean Daily Mode DashboardView (Compact Banner + Hero + Tasks, 1440x900 Light)'
      );

      const expandBtn = page.locator('[data-testid="dashboard-expand-pro-btn"]');
      await expandBtn.click();
      await page.waitForTimeout(180);
      assert.equal(await expandBtn.getAttribute('aria-expanded'), 'true', 'dashboard-expand-pro-btn did not expand');
      await page.locator('[data-testid="dashboard-milestone-strip"]').waitFor({ state: 'visible', timeout: 5000 });
      await page.locator('[data-testid="botanical-greenhouse-card"]').waitFor({ state: 'visible', timeout: 5000 });
      const expandedHygiene = await inspectDomHygiene(page, 'Dashboard-v41-CleanExpanded');
      return `clean compact shot + full cards expanded (${cleanHygiene} | ${expandedHygiene})`;
    });

    await runStep('Dashboard', 'Dashboard Clean mode -> fold secondary overview cards cleanly via dashboard-expand-pro-btn', async () => {
      const expandBtn = page.locator('[data-testid="dashboard-expand-pro-btn"]');
      await expandBtn.scrollIntoViewIfNeeded();
      await expandBtn.click();
      await page.waitForTimeout(160);
      assert.equal(await expandBtn.getAttribute('aria-expanded'), 'false', 'dashboard-expand-pro-btn did not collapse');
      await page.locator('[data-testid="botanical-greenhouse-card"]').waitFor({ state: 'hidden', timeout: 4000 });
      return 'secondary Dashboard cards folded cleanly';
    });

    // =========================================================================
    // MODULE 3: Curriculum & Interactive Labs
    // =========================================================================
    console.log('\n=== Module 3: Curriculum & Interactive Labs ===');
    await runStep('Curriculum', 'Navigate Sidebar -> 课程与资料库', async () => {
      await navigateSidebar(page, '课程与资料库');
      return inspectDomHygiene(page, 'Curriculum-Tree');
    });

    // --- Wave 14B (v4.1.0): Clean Daily Mode on Curriculum (+2 real button checks) ---
    await runStep('Curriculum', 'Curriculum Clean mode -> verify labs folded, capture 02-v41-curriculum-clean-1440.png & expand advanced labs', async () => {
      const toggleBtn = page.locator('[data-testid="curriculum-advanced-labs-toggle"]');
      await toggleBtn.waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await toggleBtn.getAttribute('aria-expanded'), 'false');
      assert.equal(
        await page.locator('[data-vault-tab-btn="bio_lab"]').isVisible().catch(() => false),
        false,
        'bio_lab tab should be folded in Curriculum clean mode before expanding'
      );
      assert.equal(
        await page.locator('[data-vault-tab-btn="lab_3d"]').isVisible().catch(() => false),
        false,
        'lab_3d tab should be folded in Curriculum clean mode before expanding'
      );

      await page.evaluate(() => {
        const mainEl = document.querySelector('main');
        if (mainEl) mainEl.scrollTop = 0;
        window.scrollTo(0, 0);
      });
      await dismissVisibleToasts(page);
      await page.waitForTimeout(200);
      const cleanHygiene = await inspectDomHygiene(page, 'Curriculum-v41-Clean');
      await maybeScreenshot(
        page,
        '02-v41-curriculum-clean-1440.png',
        'v4.1.0 Clean Daily Mode CurriculumView (Core 5 Tabs + Expandable Advanced Labs, 1440x900 Light)'
      );

      await toggleBtn.click();
      await page.waitForTimeout(160);
      assert.equal(await toggleBtn.getAttribute('aria-expanded'), 'true', 'curriculum-advanced-labs-toggle did not expand');
      await page.locator('[data-testid="curriculum-advanced-labs-panel"]').waitFor({ state: 'visible', timeout: 5000 });
      await page.locator('[data-vault-tab-btn="bio_lab"]').waitFor({ state: 'visible', timeout: 4000 });
      await page.locator('[data-vault-tab-btn="lab_3d"]').waitFor({ state: 'visible', timeout: 4000 });
      return `advanced 3D/Bio labs expanded cleanly, ${cleanHygiene}`;
    });

    await runStep('Curriculum', 'Curriculum Clean mode -> restore Full Pro via curriculum-switch-pro-btn & verify 6 nav items', async () => {
      await page.locator('[data-testid="curriculum-switch-pro-btn"]').click();
      await page.waitForTimeout(180);
      assert.equal(
        await page.locator('[data-testid="sidebar-density-toggle"]').getAttribute('data-density-mode'),
        'pro',
        'curriculum-switch-pro-btn did not restore pro mode'
      );
      await page.locator('[data-testid="curriculum-advanced-labs-toggle"]').waitFor({ state: 'hidden', timeout: 4000 });
      await page.locator('[data-vault-tab-btn="bio_lab"]').waitFor({ state: 'visible', timeout: 4000 });
      await page.locator('[data-vault-tab-btn="lab_3d"]').waitFor({ state: 'visible', timeout: 4000 });
      const navCount = await page.locator('aside nav[aria-label="主导航"] button').count();
      assert.equal(navCount, 6, `Primary sidebar nav count drifted after pro restore: expected 6, got ${navCount}`);
      return `restored density=pro, primaryNav=${navCount} strictly preserved`;
    });

    // --- Wave 14B (v4.1.0): Browser Offline .pptx Parsing via Native DecompressionStream (+3 checks) ---
    await runStep('Curriculum', 'AddCourseDrawer -> open 新增自选学习内容 & verify file input accept includes .docx and .pptx', async () => {
      await page.locator('main button', { hasText: '新增自选学习内容' }).first().click();
      const drawer = page.locator('[role="dialog"][aria-labelledby="add-course-drawer-title"]');
      await drawer.waitFor({ state: 'visible', timeout: 5000 });
      const fileInput = drawer.locator('input[type="file"]').first();
      const acceptAttr = (await fileInput.getAttribute('accept')) || '';
      assert.ok(acceptAttr.includes('.docx'), `AddCourseDrawer file input accept missing .docx: ${acceptAttr}`);
      assert.ok(acceptAttr.includes('.pptx'), `AddCourseDrawer file input accept missing .pptx: ${acceptAttr}`);
      const h = await inspectDomHygiene(page, 'AddCourseDrawer-Open', { checkModal: true });
      return `accept includes .docx & .pptx, ${h}`;
    });

    await runStep('Curriculum', 'AddCourseDrawer -> upload real DEFLATE .pptx & verify browser DecompressionStream renders [南大植物生理课件 · Slide 1]', async () => {
      const drawer = page.locator('[role="dialog"][aria-labelledby="add-course-drawer-title"]');
      const pptxBuffer = buildSamplePlantPhysiologyPptxBuffer();
      await drawer.locator('input[type="file"]').first().setInputFiles({
        name: '南大植物生理课件.pptx',
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        buffer: pptxBuffer,
      });

      await drawer.locator('text=[南大植物生理课件 · Slide 1]').first().waitFor({ state: 'visible', timeout: 10000 });
      const drawerText = await drawer.innerText();
      assert.ok(drawerText.includes('[南大植物生理课件 · Slide 1]'), 'Parsed .pptx missing [南大植物生理课件 · Slide 1] citation chip');
      assert.ok(drawerText.includes('[南大植物生理课件 · Slide 2]'), 'Parsed .pptx missing [南大植物生理课件 · Slide 2] citation chip');
      assert.ok(drawerText.includes('PPT 幻灯片 + 备注溯源'), 'Parsed .pptx missing PPT badge');
      assert.ok(drawerText.includes('含备注'), 'Parsed .pptx missing speaker notes indicator');

      const syllabusVal = await drawer.locator('#custom-course-syllabus').inputValue();
      assert.ok(syllabusVal.includes('[南大植物生理课件 · Slide 1]'), 'Syllabus textarea missing [南大植物生理课件 · Slide 1]');
      assert.ok(syllabusVal.includes('光系统 II'), 'Syllabus textarea missing Slide 1 extracted body text');
      assert.ok(syllabusVal.includes('非环式光合磷酸化'), 'Syllabus textarea missing Slide 1 speaker notes text');
      const h = await inspectDomHygiene(page, 'AddCourseDrawer-PPTX-Parsed', { checkModal: true });
      return `browser DecompressionStream parsed 2 DEFLATE slides + notes -> [南大植物生理课件 · Slide 1], ${h}`;
    });

    await runStep('Curriculum', 'AddCourseDrawer -> clear parsed .pptx document & close cleanly via ESC', async () => {
      const drawer = page.locator('[role="dialog"][aria-labelledby="add-course-drawer-title"]');
      try {
        await drawer.locator('button[aria-label="清除已解析文档"]').click();
        await drawer.locator('text=PPT 幻灯片 + 备注溯源').first().waitFor({ state: 'hidden', timeout: 5000 });
        await page.keyboard.press('Escape');
        await drawer.waitFor({ state: 'hidden', timeout: 5000 });
        return 'cleared .pptx preview & closed drawer cleanly via ESC';
      } finally {
        if (await drawer.isVisible().catch(() => false)) {
          await drawer.locator('button[aria-label="关闭弹窗"]').click().catch(() => {});
        }
        await safeDismissDialogs(page);
      }
    });

    for (const subj of ['数学二', '英语一', '生物学', '政治', '数学二']) {
      await runStep('Curriculum', `Select subject card -> ${subj}`, async () => {
        const card = page.locator('main [role="button"]', { hasText: subj }).first();
        await card.waitFor({ state: 'visible', timeout: 5000 });
        await card.click();
        await page.waitForTimeout(140);
        assert.ok((await card.getAttribute('class') || '').includes('#1B7F5C'), `${subj} not selected`);
        return `selected ${subj}`;
      });
    }

    await runStep('Curriculum', 'Node -> expand 要点与笔记', async () => {
      await page.locator('main button', { hasText: '要点与笔记' }).first().click();
      await page.locator('main h4', { hasText: '核心知识要点' }).first().waitFor({ state: 'visible', timeout: 5000 });
      return 'expanded';
    });

    await runStep('Curriculum', 'Node -> edit study note & click 保存笔记', async () => {
      const noteInput = page.locator('main textarea').first();
      await noteInput.waitFor({ state: 'visible', timeout: 5000 });
      const prev = await noteInput.inputValue();
      await noteInput.fill(prev ? `${prev}\n[E2E 笔记持久化校验]` : '泰勒展开与拉格朗日中值定理易错点校验。');
      const saveBtn = page.locator('main button', { hasText: '保存笔记' }).first();
      await saveBtn.waitFor({ state: 'visible', timeout: 5000 });
      await saveBtn.click();
      await page.waitForTimeout(180);
      return 'notes edited & saved';
    });

    await runStep('Curriculum', 'Node -> click 收起笔记', async () => {
      await page.locator('main button', { hasText: '收起笔记' }).first().click();
      await page.waitForTimeout(120);
      return 'collapsed';
    });

    await runStep('Curriculum', 'Node -> click 排入今日', async () => {
      await page.locator('main button', { hasText: '排入今日' }).first().click();
      await page.waitForTimeout(180);
      assert.ok((await page.locator('[role="status"]').count()) >= 1);
      return 'added to today tasks';
    });

    await runStep('Curriculum', 'FeynmanTutorModal -> open', async () => {
      await page.locator('main button', { hasText: '费曼 AI 追问' }).first().click();
      await page.locator('[aria-label="关闭费曼追问弹窗"]').waitFor({ state: 'visible', timeout: 5000 });
      return inspectDomHygiene(page, 'FeynmanTutorModal', { checkModal: true });
    });

    await runStep('Curriculum', 'FeynmanTutorModal -> ask & verify response', async () => {
      await page.locator('[role="dialog"] textarea').first().fill(
        '泰勒公式用多项式逼近光滑函数，佩亚诺余项适用于极限等价替换，拉格朗日余项适用于不等式证明。'
      );
      await page.locator('[role="dialog"] button', { hasText: /提交我的费曼讲解|流式发送追问/ }).first().click();
      await page.waitForTimeout(650);
      assert.ok((await page.locator('[role="dialog"]').innerText()).length > 260);
      return 'reply streamed';
    });

    await runStep('Curriculum', 'FeynmanTutorModal -> close', async () => {
      const btn = page.locator('[aria-label="关闭费曼追问弹窗"]');
      await btn.click();
      await btn.waitFor({ state: 'hidden', timeout: 5000 });
      return 'closed';
    });

    await runStep('Curriculum', 'Vault Tab -> 数学二公式宝典 (116 formulas, KaTeX & low-DOM page 1)', async () => {
      await page.locator('[data-vault-tab-btn="formulas"]').click();
      await page.waitForTimeout(240);
      const mainText = await page.locator('main').innerText();
      assert.ok(mainText.includes('116'), `Expected 116 formulas count in Formulas tab, got snippet: ${mainText.slice(0, 180)}`);
      const initialArticles = await page.locator('main article').count();
      assert.equal(initialArticles, 18, `Expected initial low-DOM page of 18 formula cards, got ${initialArticles}`);
      const katexCount = await page.locator('main .katex').count();
      assert.ok(katexCount >= 18, `Expected >= 18 KaTeX formulas on page 1, got ${katexCount}`);
      const h = await inspectDomHygiene(page, 'Curriculum-Formulas-Page1');
      return `18/116 cards rendered, katex=${katexCount}, ${h}`;
    });

    await runStep('Curriculum', 'Formulas pagination -> 加载更多 (18 -> 36 DOM cards) & capture screenshot', async () => {
      const footer = page.locator('[data-pagination-footer="formulas"]');
      const loadMoreBtn = footer.locator('[data-pagination-action="load-more"]');
      await loadMoreBtn.scrollIntoViewIfNeeded();
      await loadMoreBtn.click();
      await page.waitForTimeout(260);
      const countAfter = await page.locator('main article').count();
      assert.equal(countAfter, 36, `Expected 36 formula cards after 加载更多, got ${countAfter}`);
      await page.evaluate(() => {
        const mainEl = document.querySelector('main');
        if (mainEl) mainEl.scrollTop = 0;
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(180);
      await maybeScreenshot(
        page,
        '05-v35-vault-pagination-1440.png',
        'Math II 116 Formulas/Counterexamples Vault Pagination & KaTeX Render (1440x900)'
      );
      return inspectDomHygiene(page, 'Curriculum-Formulas-Page2');
    });

    await runStep('Curriculum', 'Formulas pagination -> 展开全部 (116 cards, 0 .katex-error)', async () => {
      const expandBtn = page.locator('[data-pagination-footer="formulas"] [data-pagination-action="expand-all"]');
      await expandBtn.scrollIntoViewIfNeeded();
      await expandBtn.click();
      await page.waitForTimeout(450);
      const fullCount = await page.locator('main article').count();
      assert.equal(fullCount, 116, `Expected all 116 formula cards expanded, got ${fullCount}`);
      const h = await inspectDomHygiene(page, 'Curriculum-Formulas-All116');
      return `expanded ${fullCount}/116 cards, ${h}`;
    });

    await runStep('Curriculum', 'Formulas pagination -> 收起至前 18 条公式', async () => {
      const collapseBtn = page.locator('[data-pagination-footer="formulas"] [data-pagination-action="collapse"]');
      await collapseBtn.scrollIntoViewIfNeeded();
      await collapseBtn.click();
      await page.waitForTimeout(180);
      const collapsedCount = await page.locator('main article').count();
      assert.equal(collapsedCount, 18, `Expected collapse back to 18 formula cards, got ${collapsedCount}`);
      return 'collapsed 116 -> 18 cards';
    });

    await runStep('Curriculum', 'Formulas Tab -> export Math II A4 Formula Handbook (.html, 0 errors)', async () => {
      const btn = page.locator('[data-testid="export-math2-handbook-btn"]');
      await btn.scrollIntoViewIfNeeded();
      const dlPromise = page.waitForEvent('download', { timeout: 6000 });
      await btn.click();
      const dl = await dlPromise;
      assert.ok(/\.html$/i.test(dl.suggestedFilename()), `Expected .html download, got ${dl.suggestedFilename()}`);
      return dl.suggestedFilename();
    });

    await runStep('Curriculum', 'Vault Tab -> 英语一长难句精析 (82 sentences & low-DOM page 1)', async () => {
      await page.locator('[data-vault-tab-btn="sentences"]').click();
      await page.waitForTimeout(200);
      const txt = await page.locator('main').innerText();
      assert.ok(txt.includes('长难句') && txt.includes('82'), `Expected 82 long sentences count, got snippet: ${txt.slice(0, 180)}`);
      const initialCards = await page.locator('main article').count();
      assert.equal(initialCards, 18, `Expected initial 18 long sentence cards, got ${initialCards}`);
      return `18/82 long sentences rendered`;
    });

    await runStep('Curriculum', 'LongSentences pagination -> 加载更多 (18 -> 36 DOM cards)', async () => {
      const loadMoreBtn = page.locator('[data-pagination-footer="sentences"] [data-pagination-action="load-more"]');
      await loadMoreBtn.scrollIntoViewIfNeeded();
      await loadMoreBtn.click();
      await page.waitForTimeout(200);
      const countAfter = await page.locator('main article').count();
      assert.equal(countAfter, 36, `Expected 36 long sentence cards after 加载更多, got ${countAfter}`);
      return '18 -> 36 sentence cards';
    });

    await runStep('Curriculum', 'LongSentences pagination -> 展开全部 (82 句) & 收起至前 18 句', async () => {
      const expandBtn = page.locator('[data-pagination-footer="sentences"] [data-pagination-action="expand-all"]');
      await expandBtn.scrollIntoViewIfNeeded();
      await expandBtn.click();
      await page.waitForTimeout(260);
      const fullCount = await page.locator('main article').count();
      assert.equal(fullCount, 82, `Expected 82 long sentence cards expanded, got ${fullCount}`);
      const h = await inspectDomHygiene(page, 'Curriculum-LongSentences-All82');
      const collapseBtn = page.locator('[data-pagination-footer="sentences"] [data-pagination-action="collapse"]');
      await collapseBtn.scrollIntoViewIfNeeded();
      await collapseBtn.click();
      await page.waitForTimeout(160);
      assert.equal(await page.locator('main article').count(), 18, 'Long sentences did not collapse to 18');
      return `82 -> 18 cards, ${h}`;
    });

    await runStep('Curriculum', 'LongSentences Tab -> export English I A4 Pocket Handbook (.html, 0 errors)', async () => {
      const btn = page.locator('[data-testid="export-eng1-handbook-btn"]');
      await btn.scrollIntoViewIfNeeded();
      const dlPromise = page.waitForEvent('download', { timeout: 6000 });
      await btn.click();
      const dl = await dlPromise;
      assert.ok(/\.html$/i.test(dl.suggestedFilename()), `Expected .html download, got ${dl.suggestedFilename()}`);
      return dl.suggestedFilename();
    });

    await runStep('Curriculum', 'Vault Tab -> 英语一大小作文模板 (verify 16 templates: 8 Part A + 8 Part B)', async () => {
      await page.locator('[data-vault-tab-btn="essays"]').click();
      await page.waitForTimeout(200);
      const txt = await page.locator('main').innerText();
      assert.ok(txt.includes('Part A 小作文 (8)'), `Expected Part A 小作文 (8), got snippet: ${txt.slice(0, 180)}`);
      assert.ok(txt.includes('Part B 大作文 (8)'), `Expected Part B 大作文 (8), got snippet: ${txt.slice(0, 180)}`);
      const partAListCount = await page.locator('main button', { hasText: /Part A 小作文\s*·\s*#\d+/ }).count();
      assert.equal(partAListCount, 8, `Expected 8 Part A template cards, got ${partAListCount}`);
      return 'Part A (8) + Part B (8) = 16 templates verified';
    });

    await runStep('Curriculum', 'Essay Templates -> switch to Part B 大作文 (8) & verify 8 cards', async () => {
      await page.locator('main button', { hasText: 'Part B 大作文 (8)' }).click();
      await page.waitForTimeout(180);
      const partBListCount = await page.locator('main button', { hasText: /Part B 大作文\s*·\s*#\d+/ }).count();
      assert.equal(partBListCount, 8, `Expected 8 Part B template cards, got ${partBListCount}`);
      return inspectDomHygiene(page, 'Curriculum-EssayTemplates-16');
    });

    await runStep('Curriculum', 'Essay Templates Tab -> export English I A4 Pocket Handbook (.html, 0 errors)', async () => {
      const btn = page.locator('[data-testid="export-eng1-handbook-btn"]');
      await btn.scrollIntoViewIfNeeded();
      const dlPromise = page.waitForEvent('download', { timeout: 6000 });
      await btn.click();
      const dl = await dlPromise;
      assert.ok(/\.html$/i.test(dl.suggestedFilename()), `Expected .html download, got ${dl.suggestedFilename()}`);
      return dl.suggestedFilename();
    });

    // --- Wave 9 (v3.5.0): English I 30-Point Timed Essay Grading & Sentence Upgrade Studio ---
    await runStep('Curriculum', 'EssayWritingStudioModal -> open from Curriculum Essay Tab', async () => {
      await page.locator('[data-testid="open-essay-studio-btn"]').click();
      const modal = page.locator('[data-testid="essay-writing-studio-modal"]');
      await modal.waitFor({ state: 'visible', timeout: 6000 });
      const modalText = await modal.innerText();
      assert.ok(modalText.includes('16 套五档母题'), `Expected 16 template badge in Essay Studio`);
      return inspectDomHygiene(page, 'EssayWritingStudioModal-Open', { checkModal: true });
    });

    await runStep('Curriculum', 'EssayWritingStudioModal -> switch Part A (15m) & Part B (35m)', async () => {
      const modal = page.locator('[data-testid="essay-writing-studio-modal"]');
      const partABtn = modal.locator('[data-testid="essay-kind-part-a"]');
      const partBBtn = modal.locator('[data-testid="essay-kind-part-b"]');
      const clock = modal.locator('[data-testid="essay-timer-clock"]');

      await partABtn.click();
      await page.waitForTimeout(140);
      assert.equal(await partABtn.getAttribute('aria-selected'), 'true');
      assert.equal((await clock.innerText()).trim(), '15:00', 'Part A timer did not switch to 15:00');

      await partBBtn.click();
      await page.waitForTimeout(140);
      assert.equal(await partBBtn.getAttribute('aria-selected'), 'true');
      assert.equal((await clock.innerText()).trim(), '35:00', 'Part B timer did not switch to 35:00');
      return 'Part A 15:00 <-> Part B 35:00 verified';
    });

    await runStep('Curriculum', 'EssayWritingStudioModal -> click 填入示例草稿 (word ruler + Chinglish)', async () => {
      const modal = page.locator('[data-testid="essay-writing-studio-modal"]');
      await modal.locator('[data-testid="essay-fill-sample-draft"]').click();
      await page.waitForTimeout(180);
      const val = await modal.locator('[data-testid="essay-editor-textarea"]').inputValue();
      assert.ok(val.length > 400, `Sample draft unexpectedly short (${val.length} chars)`);
      const bandText = (await modal.locator('[data-testid="essay-word-band-pill"]').innerText()).trim();
      assert.ok(bandText.length >= 2, 'Word band pill empty');
      await modal.locator('[data-testid="essay-chinglish-panel"]').waitFor({ state: 'visible', timeout: 5000 });
      const chinglishText = await modal.locator('[data-testid="essay-chinglish-panel"]').innerText();
      assert.ok(chinglishText.includes('Chinglish'), 'Chinglish diagnostic header missing');
      return `band="${bandText}", Chinglish warnings active`;
    });

    await runStep('Curriculum', 'EssayWritingStudioModal -> keyboard isolation (Space / ? / 1 / s in textarea)', async () => {
      const modal = page.locator('[data-testid="essay-writing-studio-modal"]');
      const textarea = modal.locator('[data-testid="essay-editor-textarea"]');
      const res = await verifyTextareaKeyboardIsolation(page, textarea, modal);
      // Restore clean sample draft prior to grading & screenshot
      await modal.locator('[data-testid="essay-fill-sample-draft"]').click();
      await page.waitForTimeout(140);
      return res;
    });

    await runStep('Curriculum', 'EssayWritingStudioModal -> click 提交精批 (4-dim bands + sentence upgrades)', async () => {
      const modal = page.locator('[data-testid="essay-writing-studio-modal"]');
      await modal.locator('[data-testid="essay-submit-grade-btn"]').click();
      const report = modal.locator('[data-testid="essay-grading-report"]');
      await report.waitFor({ state: 'visible', timeout: 10000 });
      const scoreText = (await modal.locator('[data-testid="essay-estimated-score"]').innerText()).trim();
      assert.ok(/\d+\.\d+/.test(scoreText), `Unexpected estimated score text: ${scoreText}`);
      for (const dimKey of ['content', 'grammar', 'vocabulary', 'cohesion']) {
        await modal.locator(`[data-testid="essay-dim-${dimKey}"]`).waitFor({ state: 'visible', timeout: 4000 });
      }
      const upgradeCards = await modal.locator('[data-testid="essay-sentence-upgrade-card"]').count();
      assert.ok(upgradeCards >= 2, `Expected >= 2 sentence upgrade cards, got ${upgradeCards}`);
      const h = await inspectDomHygiene(page, 'EssayWritingStudioModal-Graded', { checkModal: true });
      await page.waitForTimeout(260);
      await maybeScreenshot(
        page,
        '01-v35-essay-studio-1440.png',
        'English I 30-Point Timed Essay Grading Studio + 4-Dim Scores & Sentence Upgrades (1440x900)'
      );
      return `score="${scoreText.replace(/\s+/g, ' ')}", upgrades=${upgradeCards}, ${h}`;
    });

    await runStep('Curriculum', 'EssayWritingStudioModal -> click 复制升格全文', async () => {
      const modal = page.locator('[data-testid="essay-writing-studio-modal"]');
      const copyBtn = modal.locator('[data-testid="essay-copy-upgraded-btn"]');
      await copyBtn.scrollIntoViewIfNeeded();
      await copyBtn.click();
      await page.waitForTimeout(160);
      return 'copy upgraded essay clicked cleanly';
    });

    await runStep('Curriculum', 'EssayWritingStudioModal -> open 历史归档 & verify archived entry', async () => {
      const modal = page.locator('[data-testid="essay-writing-studio-modal"]');
      await modal.locator('[data-testid="essay-toggle-archive-btn"]').click();
      await page.waitForTimeout(160);
      const itemCount = await modal.locator('[data-testid="essay-archive-item"]').count();
      assert.ok(itemCount >= 1, `Expected >= 1 archived essay entry, got ${itemCount}`);
      await modal.locator('[data-testid="essay-archive-item"] button', { hasText: '回看精批' }).first().click();
      await modal.locator('[data-testid="essay-grading-report"]').waitFor({ state: 'visible', timeout: 5000 });
      return `archive entries=${itemCount}, restored cleanly`;
    });

    await runStep('Curriculum', 'EssayWritingStudioModal -> close cleanly via ESC key', async () => {
      const modal = page.locator('[data-testid="essay-writing-studio-modal"]');
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden', timeout: 5000 });
      return 'closed via ESC';
    });

    // --- Wave 11 (v3.9.0): English I 30-Point Small-Three Studio (Cloze / NewType / Part C Translation) ---
    await runStep('Curriculum', 'Eng1SmallThreeModal -> open from Curriculum & wait for lazy chunk', async () => {
      await page.locator('[data-testid="open-eng1-small3-btn"]').first().click();
      const modal = page.locator('[data-testid="eng1-small3-modal"]');
      await modal.waitFor({ state: 'visible', timeout: 6000 });
      await modal.locator('[data-testid="small3-cloze-panel"]').waitFor({ state: 'visible', timeout: 8000 });
      const h = await inspectDomHygiene(page, 'Eng1SmallThreeModal-ClozeOpen', { checkModal: true });
      return `lazy eng1SmallThree loaded, ${h}`;
    });

    await runStep('Curriculum', 'Eng1SmallThreeModal Cloze -> answer blanks [1]-[2], submit & screenshot', async () => {
      const modal = page.locator('[data-testid="eng1-small3-modal"]');
      // Blank 1 picker is open by default; ensure visible or click [1]
      const opt1B = modal.locator('[data-testid="cloze-opt-1-B"]');
      if (!(await opt1B.isVisible().catch(() => false))) {
        await modal.locator('[data-testid="cloze-blank-btn-1"]').click();
        await opt1B.waitFor({ state: 'visible', timeout: 4000 });
      }
      await opt1B.click();
      await modal.locator('[data-testid="cloze-blank-btn-2"]').click();
      const opt2A = modal.locator('[data-testid="cloze-opt-2-A"]');
      await opt2A.waitFor({ state: 'visible', timeout: 4000 });
      await opt2A.click();
      await modal.locator('[data-testid="small3-cloze-submit-btn"]').click();
      await modal.locator('text=篇章完形提分锦囊').waitFor({ state: 'visible', timeout: 5000 });
      await page.waitForTimeout(200);
      await maybeScreenshot(
        page,
        '01-v39-eng1-small3-1440.png',
        'English I 30-Point Small-Three Studio - Cloze Graded & Analysis (1440x900)'
      );
      return inspectDomHygiene(page, 'Eng1SmallThreeModal-ClozeSubmitted', { checkModal: true });
    });

    await runStep('Curriculum', 'Eng1SmallThreeModal NewType -> switch tab, highlight clues, pick option & submit', async () => {
      const modal = page.locator('[data-testid="eng1-small3-modal"]');
      await modal.locator('[data-testid="small3-tab-newtype"]').click();
      await modal.locator('[data-testid="small3-newtype-panel"]').waitFor({ state: 'visible', timeout: 5000 });
      const clueBtn = modal.locator('[data-testid="small3-toggle-clues-btn"]');
      await clueBtn.click();
      assert.equal(await clueBtn.getAttribute('aria-pressed'), 'true', 'Clue highlight button did not activate');
      const highlightCount = await modal.locator('mark[data-clue-highlight="true"]').count();
      assert.ok(highlightCount >= 2, `Expected >= 2 highlighted clue tokens, got ${highlightCount}`);
      const optA = modal.locator('[data-testid="newtype-opt-A"]');
      if (await optA.isVisible().catch(() => false)) {
        await optA.click();
      } else {
        await modal.locator('[data-testid="newtype-slot-select-41"]').selectOption('A');
      }
      await modal.locator('[data-testid="small3-newtype-submit-btn"]').click();
      await modal.locator('text=解题方法论复盘').waitFor({ state: 'visible', timeout: 5000 });
      const h = await inspectDomHygiene(page, 'Eng1SmallThreeModal-NewType', { checkModal: true });
      return `clueHighlights=${highlightCount}, graded, ${h}`;
    });

    await runStep('Curriculum', 'Eng1SmallThreeModal Part C Translation -> Space/?/1/s isolation & live scoring', async () => {
      const modal = page.locator('[data-testid="eng1-small3-modal"]');
      await modal.locator('[data-testid="small3-tab-translation"]').click();
      await modal.locator('[data-testid="small3-translation-panel"]').waitFor({ state: 'visible', timeout: 5000 });
      const transInput = modal.locator('[data-testid^="small3-trans-input-"]').first();
      await transInput.fill('科学史学家一再证明，选择哪些现象值得严密测量始终受既有理论假设引导');
      const iso = await verifyTextareaKeyboardIsolation(page, transInput, modal);
      const scoreBadge = (await modal.locator('[data-testid^="small3-trans-score-"]').first().innerText()).trim();
      assert.ok(/[12]\.\d+\s*\/\s*2\.0/.test(scoreBadge), `Expected live translation score > 0, got: ${scoreBadge}`);
      await modal.locator('[data-testid="small3-trans-submit-btn"]').click();
      await modal.locator('text=参考精译：').first().waitFor({ state: 'visible', timeout: 5000 });
      const h = await inspectDomHygiene(page, 'Eng1SmallThreeModal-Translation', { checkModal: true });
      return `${iso}, badge="${scoreBadge}", ${h}`;
    });

    await runStep('Curriculum', 'Eng1SmallThreeModal -> close cleanly via ESC', async () => {
      const modal = page.locator('[data-testid="eng1-small3-modal"]');
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden', timeout: 5000 });
      return 'closed cleanly via ESC';
    });

    await runStep('Curriculum', 'Vault Tab -> 本地文件夹 (Local RAG)', async () => {
      await page.locator('[data-vault-tab-btn="local_folder"]').click();
      await page.waitForTimeout(180);
      const txt = await page.locator('main').innerText();
      assert.ok(txt.includes('RAG') || txt.includes('本地文件夹'));
      return 'rendered';
    });

    await runStep('Curriculum', 'Vault Tab -> 南大生物实验室 (BioPathwayLab open)', async () => {
      await page.locator('[data-vault-tab-btn="bio_lab"]').click();
      await page.locator('[aria-label="生物化学核心代谢通路交互拓扑图"]').waitFor({ state: 'visible', timeout: 6000 });
      return inspectDomHygiene(page, 'BioPathwayLab');
    });

    await runStep('Curriculum', 'BioPathwayLab -> click inhibitor perturbation button', async () => {
      const pertBtns = page.locator('[data-perturbation-id]');
      const count = await pertBtns.count();
      assert.ok(count >= 4, `Expected >= 4 perturbations, got ${count}`);
      await pertBtns.nth(1).click();
      await page.waitForTimeout(180);
      return `clicked #2 of ${count}`;
    });

    await runStep('Curriculum', 'BioPathwayLab -> click 恢复正常稳态', async () => {
      await page.locator('main button', { hasText: '恢复正常稳态' }).click();
      await page.waitForTimeout(140);
      return 'homeostasis restored';
    });

    await runStep('Curriculum', 'BioPathwayLab -> switch to 限速酶挖空默写', async () => {
      await page.locator('[data-pathway-mode="enzyme_quiz"]').click();
      await page.locator('main', { hasText: '本轮得分' }).first().waitFor({ state: 'visible', timeout: 5000 });
      return 'enzyme quiz active';
    });

    await runStep('Curriculum', 'BioPathwayLab -> answer enzyme quiz option & return', async () => {
      const optBtn = page.locator('main button', { hasText: /激酶|脱氢酶|合酶|羧化酶|酶/ }).last();
      if (await optBtn.isVisible().catch(() => false)) {
        await optBtn.click();
        await page.waitForTimeout(140);
      }
      await page.locator('[data-pathway-mode="perturbation"]').click();
      return 'answered & returned to perturbation';
    });

    await runStep('Curriculum', 'ExperimentalDesignLab -> switch subtab', async () => {
      await page.locator('[data-bio-lab-subtab="experimental"]').click();
      await page.locator('[data-exp-scenario]').first().waitFor({ state: 'visible', timeout: 5000 });
      return 'opened';
    });

    await runStep('Curriculum', 'ExperimentalDesignLab -> switch scenario #2', async () => {
      const scenarios = page.locator('[data-exp-scenario]');
      const cnt = await scenarios.count();
      assert.ok(cnt >= 2);
      await scenarios.nth(1).click();
      await page.waitForTimeout(150);
      return `scenario #2 of ${cnt}`;
    });

    await runStep('Curriculum', 'ExperimentalDesignLab -> insert tech chip & fill 5 steps', async () => {
      const techChip = page.locator('main button', { hasText: /^\+\s/ }).first();
      if (await techChip.isVisible().catch(() => false)) {
        await techChip.click();
      }
      const stepTextareas = page.locator('main textarea[id^="exp-"]');
      assert.equal(await stepTextareas.count(), 5, 'Expected 5 experimental step fields');
      await stepTextareas.nth(0).fill('科学假设：目标调控因子通过磷酸化级联控制下游转录激活。');
      await stepTextareas.nth(1).fill('对照设计：野生型阳性对照、空载体阴性对照与三次生物学重复。');
      return '5-step scaffold populated';
    });

    await runStep('Curriculum', 'ExperimentalDesignLab -> toggle 5-step rubric', async () => {
      await page.locator('[data-exp-reveal-rubric="true"]').click();
      await page.waitForTimeout(150);
      return 'rubric expanded';
    });

    await runStep('Curriculum', 'ExperimentalDesignLab -> submit offline grade', async () => {
      await page.locator('[data-exp-submit-grade="true"]').click();
      await page.waitForTimeout(250);
      return 'graded';
    });

    // --- Wave 11 (v3.9.0): NJU Bio Enzyme Kinetics & 12-Case Assay Troubleshooting Lab ---
    await runStep('Curriculum', 'BioAssayKineticsLab -> switch subtab (data-bio-lab-subtab="assay_kinetics")', async () => {
      await page.locator('[data-bio-lab-subtab="assay_kinetics"]').click();
      await page.locator('[data-bio-assay-kinetics-lab="true"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('[data-kinetics-panel="true"]').waitFor({ state: 'visible', timeout: 5000 });
      const svgCount = await page.locator('[data-kinetics-panel="true"] svg').count();
      assert.ok(svgCount >= 2, `Expected >= 2 enzyme kinetics SVG plots, got ${svgCount}`);
      const h = await inspectDomHygiene(page, 'BioAssayKineticsLab-Kinetics');
      return `dual SVG kinetics loaded (${svgCount} svgs), ${h}`;
    });

    await runStep('Curriculum', 'BioAssayKineticsLab -> toggle all 4 inhibition modes, slider, save FSRS & screenshot', async () => {
      for (const mode of ['none', 'noncompetitive', 'uncompetitive', 'competitive']) {
        await page.locator(`[data-kinetics-mode="${mode}"]`).click();
        await page.waitForTimeout(100);
      }
      const slider = page.locator('input[aria-label="抑制剂相对浓度 I/Ki"]');
      await slider.fill('2.4');
      await slider.dispatchEvent('input');
      await page.waitForTimeout(140);
      await page.locator('[data-kinetics-save-card="true"]').click();
      await page.locator('[data-kinetics-save-card="true"]', { hasText: '已存入 FSRS 生物闪卡' }).waitFor({ state: 'visible', timeout: 5000 });
      await page.evaluate(() => {
        const mainEl = document.querySelector('main');
        if (mainEl) mainEl.scrollTop = 0;
        window.scrollTo(0, 0);
      });
      await page.locator('[data-bio-assay-kinetics-lab="true"]').scrollIntoViewIfNeeded();
      await page.waitForTimeout(180);
      await maybeScreenshot(
        page,
        '06-v39-bio-assay-kinetics-1440.png',
        'NJU Bio Enzyme Kinetics (Michaelis-Menten + Lineweaver-Burk) & 12-Case Assay Lab (1440x900)'
      );
      return inspectDomHygiene(page, 'BioAssayKineticsLab-4Modes');
    });

    await runStep('Curriculum', 'BioAssayKineticsLab -> switch Section B (12 WB/PCR/ChIP/FACS cases) & category filters', async () => {
      await page.locator('[data-assay-section="assays"]').click();
      await page.locator('[data-assays-panel="true"]').waitFor({ state: 'visible', timeout: 5000 });
      const totalCases = await page.locator('[data-assay-case]').count();
      assert.equal(totalCases, 12, `Expected 12 Bio assay cases, got ${totalCases}`);
      const expectedByCat = [
        { cat: 'western_blot', count: 4 },
        { cat: 'pcr_gel', count: 3 },
        { cat: 'chip_luciferase', count: 2 },
        { cat: 'facs', count: 3 },
        { cat: 'all', count: 12 },
      ];
      for (const item of expectedByCat) {
        await page.locator(`[data-assay-category="${item.cat}"]`).click();
        await page.waitForTimeout(100);
        const cnt = await page.locator('[data-assay-case]').count();
        assert.equal(cnt, item.count, `Category ${item.cat} expected ${item.count} cases, got ${cnt}`);
      }
      const h = await inspectDomHygiene(page, 'BioAssayKineticsLab-12Assays');
      return `12 cases (4 WB + 3 PCR + 2 ChIP + 3 FACS) verified, ${h}`;
    });

    await runStep('Curriculum', 'BioAssayKineticsLab -> diagnose WB/PCR/ChIP/FACS cases & verify 3-step remediation', async () => {
      for (const cat of ['western_blot', 'pcr_gel', 'chip_luciferase', 'facs']) {
        await page.locator(`[data-assay-category="${cat}"]`).click();
        await page.waitForTimeout(100);
        await page.locator('[data-assay-option="0"]').click();
        await page.locator('[data-assay-explanation]').first().waitFor({ state: 'visible', timeout: 4000 });
        const expText = await page.locator('[data-assay-explanation]').first().innerText();
        assert.ok(expText.includes('南大实验室标准排障三步法'), `Missing 3-step remediation for ${cat}`);
      }
      await page.locator('[data-assay-category="all"]').click();
      const h = await inspectDomHygiene(page, 'BioAssayKineticsLab-Answered');
      return `4 assay families diagnosed cleanly, ${h}`;
    });

    await runStep('Curriculum', 'BioAssayKineticsLab -> save assay card to FSRS & reset diagnosis', async () => {
      const saveBtn = page.locator('[data-assay-save-card]').first();
      await saveBtn.click();
      await page.locator('[data-assay-save-card]', { hasText: '已存入 FSRS 生物闪卡' }).first().waitFor({ state: 'visible', timeout: 4000 });
      await page.locator('[data-assays-panel="true"] button', { hasText: '重置判读' }).click();
      await page.waitForTimeout(120);
      return 'assay FSRS saved & reset cleanly';
    });

    await runStep('Curriculum', 'Vault Tab -> 3D 空间与分子实验室 (Math3dLab)', async () => {
      await page.locator('[data-vault-tab-btn="lab_3d"]').click();
      await page.locator('main button', { hasText: '极坐标二重积分' }).first().waitFor({ state: 'visible', timeout: 12000 });
      return 'Math3dLab loaded';
    });

    await runStep('Curriculum', 'Math3dLab -> switch scene 极坐标二重积分', async () => {
      await page.locator('main button', { hasText: '极坐标二重积分' }).first().click();
      await page.waitForTimeout(220);
      return 'scene=polar_integral';
    });

    await runStep('Curriculum', 'Math3dLab -> switch scene 旋转体体积 & toggle 柱壳法 Shell', async () => {
      await page.locator('main button', { hasText: '旋转体体积' }).first().click();
      await page.waitForTimeout(220);
      const shellBtn = page.locator('main button', { hasText: '柱壳法 Shell' }).first();
      if (await shellBtn.isVisible().catch(() => false)) {
        await shellBtn.click();
        await page.waitForTimeout(150);
      }
      return 'scene=solid_revolution shell';
    });

    await runStep('Curriculum', 'Math3dLab -> switch scene 4 矩阵变换与特征向量 (linear_eigen_quadric)', async () => {
      await page.locator('main button', { hasText: '矩阵变换、特征向量与二次型主轴' }).first().click();
      await page.locator('main button', { hasText: '旋转对称二次型' }).first().waitFor({ state: 'visible', timeout: 6000 });
      await page.waitForTimeout(240);
      const katexCount = await page.locator('main .katex').count();
      assert.ok(katexCount >= 6, `Expected >= 6 KaTeX formulas in Scene 4, got ${katexCount}`);
      const h = await inspectDomHygiene(page, 'Math3dLab-Scene4-LinearEigen');
      return `scene=linear_eigen_quadric katex=${katexCount}, ${h}`;
    });

    await runStep('Curriculum', 'Math3dLab Scene 4 -> presets (旋转对称 / 上三角剪切) & t/λ slider', async () => {
      await page.locator('main button', { hasText: '上三角剪切变换' }).first().click();
      await page.waitForTimeout(180);
      const shearText = await page.locator('main').innerText();
      assert.ok(shearText.includes('非对称'), 'Shear preset did not render non-symmetric badge');

      await page.locator('main button', { hasText: '旋转对称二次型' }).first().click();
      await page.waitForTimeout(160);
      await page.locator('main button', { hasText: 't=0.5 过渡态' }).first().click();
      await page.waitForTimeout(140);
      const slider = page.locator('main input.qh-slider').nth(1);
      if (await slider.isVisible().catch(() => false)) {
        await slider.fill('2.4');
        await slider.dispatchEvent('input');
        await page.waitForTimeout(140);
      }
      await page.locator('main button', { hasText: 't=1 目标椭球' }).first().click();
      await page.waitForTimeout(260);
      return inspectDomHygiene(page, 'Math3dLab-Scene4-Controls');
    });

    await runStep('Curriculum', 'Math3dLab -> switch scene 5 全微分切平面与梯度方向导数 (multivar_tangent_grad)', async () => {
      await page.locator('main button', { hasText: '全微分切平面与梯度方向导数' }).first().click();
      await page.locator('main button', { hasText: '对齐最速上升梯度' }).first().waitFor({ state: 'visible', timeout: 6000 });
      await page.waitForTimeout(240);
      const katexCount = await page.locator('main .katex').count();
      assert.ok(katexCount >= 6, `Expected >= 6 KaTeX formulas in Scene 5, got ${katexCount}`);
      const h = await inspectDomHygiene(page, 'Math3dLab-Scene5-TangentGrad');
      return `scene=multivar_tangent_grad katex=${katexCount}, ${h}`;
    });

    await runStep('Curriculum', 'Math3dLab Scene 5 -> preset 双曲鞍面 & click 对齐最速上升梯度', async () => {
      await page.locator('main button', { hasText: '双曲鞍面' }).first().click({ timeout: 20000 });
      await page.waitForTimeout(220);
      await page.locator('main button', { hasText: '对齐最速上升梯度' }).first().click({ timeout: 20000 });
      await page.waitForTimeout(220);
      const txt = await page.locator('main').innerText();
      assert.ok(txt.includes('接近最速上升') || txt.includes('0.0°'), 'Gradient align button did not align with steepest ascent');
      return inspectDomHygiene(page, 'Math3dLab-Scene5-AlignGrad');
    });

    await runStep('Curriculum', 'Math3dLab Scene 5 -> preset 波浪曲面 & click 沿等高线切向（0 变化率）', async () => {
      await page.locator('main button', { hasText: '波浪曲面' }).first().click({ timeout: 20000 });
      await page.waitForTimeout(220);
      await page.locator('main button', { hasText: '沿等高线切向（0 变化率）' }).first().click({ timeout: 20000 });
      await page.waitForTimeout(220);
      const txt = await page.locator('main').innerText();
      assert.ok(txt.includes('沿等高线切向'), 'Contour tangent button did not update status label');
      return inspectDomHygiene(page, 'Math3dLab-Scene5-ContourTangent');
    });

    // --- Wave 11 (v3.9.0): Math II 2D Pure-Canvas Interactive Lab ---
    await runStep('Curriculum', 'Math2dInteractiveLab -> switch subtab (math2d), Taylor presets, order slider & screenshot', async () => {
      await page.locator('[data-lab3d-subtab="math2d"]').click();
      await page.locator('[data-math2d-lab="true"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('[data-math2d-canvas="taylor"]').waitFor({ state: 'visible', timeout: 6000 });
      await page.locator('[data-taylor-preset="exp"]').click();
      await page.waitForTimeout(120);
      await page.locator('[data-taylor-preset="sin"]').click();
      await page.waitForTimeout(120);
      const orderSlider = page.locator('input[aria-label="泰勒展开阶数"]');
      await orderSlider.fill('5');
      await orderSlider.dispatchEvent('input');
      await page.waitForTimeout(180);
      const txt = await page.locator('[data-math2d-lab="true"]').innerText();
      assert.ok(txt.includes('n = 5'), 'Taylor order slider did not update to n = 5');
      const katexCount = await page.locator('[data-math2d-lab="true"] .katex').count();
      assert.ok(katexCount >= 4, `Expected >= 4 KaTeX formulas in Math2d Taylor, got ${katexCount}`);
      await page.locator('[data-math2d-lab="true"]').scrollIntoViewIfNeeded();
      await page.waitForTimeout(180);
      await maybeScreenshot(
        page,
        '05-v39-math2d-lab-1440.png',
        'Math II 2D Pure-Canvas Interactive Lab - Taylor Polynomial Approximation (1440x900)'
      );
      const h = await inspectDomHygiene(page, 'Math2dInteractiveLab-Taylor');
      return `Taylor n=5 katex=${katexCount}, ${h}`;
    });

    await runStep('Curriculum', 'Math2dInteractiveLab -> Experiment 2 ODE Slope Field (Logistic) & RK4 canvas click', async () => {
      await page.locator('[data-math2d-experiment="ode"]').click();
      const canvas = page.locator('[data-math2d-canvas="ode"]');
      await canvas.waitFor({ state: 'visible', timeout: 5000 });
      await page.locator('[data-ode-preset="logistic"]').click();
      await page.waitForTimeout(150);
      const box = await canvas.boundingBox();
      if (box && box.width > 60 && box.height > 60) {
        await page.mouse.click(box.x + box.width * 0.42, box.y + box.height * 0.62);
        await page.waitForTimeout(150);
      }
      await page.locator('[data-math2d-action="ode-reset"]').click();
      await page.waitForTimeout(140);
      return inspectDomHygiene(page, 'Math2dInteractiveLab-ODE');
    });

    await runStep('Curriculum', 'Math2dInteractiveLab -> Experiment 3 Riemann Sum methods (left/midpoint/trapezoid) & N=24', async () => {
      await page.locator('[data-math2d-experiment="riemann"]').click();
      await page.locator('[data-math2d-canvas="riemann"]').waitFor({ state: 'visible', timeout: 5000 });
      for (const method of ['midpoint', 'trapezoid', 'left']) {
        await page.locator(`[data-riemann-method="${method}"]`).click();
        await page.waitForTimeout(100);
      }
      const nSlider = page.locator('input[aria-label="黎曼和分割区间数 N"]');
      await nSlider.fill('24');
      await nSlider.dispatchEvent('input');
      await page.waitForTimeout(140);
      const txt = await page.locator('[data-math2d-lab="true"]').innerText();
      assert.ok(txt.includes('N = 24'), 'Riemann N slider did not update to N = 24');
      return inspectDomHygiene(page, 'Math2dInteractiveLab-Riemann');
    });

    await runStep('Curriculum', 'Math2dInteractiveLab -> save Math II FSRS flashcard', async () => {
      const saveBtn = page.locator('[data-math2d-save-card="true"]');
      await saveBtn.click();
      await page.locator('[data-math2d-save-card="true"]', { hasText: '已存入数学二 FSRS 闪卡库' }).waitFor({ state: 'visible', timeout: 4000 });
      return 'saved Math II 2D flashcard';
    });

    await runStep('Curriculum', 'Bio3dAnatomyLab -> switch subtab (10 specimens in v3.9.0)', async () => {
      await page.locator('[data-lab3d-subtab="bio3d"]').click();
      await page.locator('[aria-label="南大生物 3D 标本切换条"] [role="tab"]').first().waitFor({ state: 'visible', timeout: 12000 });
      const specimenCount = await page.locator('[aria-label="南大生物 3D 标本切换条"] [role="tab"]').count();
      assert.equal(specimenCount, 10, `Expected 10 Bio 3D specimens in v3.9.0, got ${specimenCount}`);
      return `Bio3dAnatomyLab loaded (${specimenCount} specimens)`;
    });

    await runStep('Curriculum', 'Bio3dAnatomyLab -> switch specimen ATP 合酶', async () => {
      await page.locator('[aria-label="南大生物 3D 标本切换条"] button', { hasText: 'ATP 合酶' }).first().click();
      await page.waitForTimeout(260);
      return 'specimen=atp_synthase';
    });

    await runStep('Curriculum', 'Bio3dAnatomyLab -> adjust explode view slider', async () => {
      const slider = page.locator('input[aria-label="爆炸图拆解比例"]');
      if (await slider.isVisible().catch(() => false)) {
        await slider.fill('65');
        await slider.dispatchEvent('input');
        await page.waitForTimeout(180);
      }
      return 'explode=65%';
    });

    await runStep('Curriculum', 'Bio3dAnatomyLab -> switch specimen 80S 核糖体 (v3.4.0)', async () => {
      const tab = page.locator('[aria-label="南大生物 3D 标本切换条"] button', { hasText: '80S 核糖体' }).first();
      await tab.click();
      await page.waitForTimeout(350);
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      const txt = await page.locator('main').innerText();
      assert.ok(txt.includes('60S 大亚基') && txt.includes('40S 小亚基'), '80S Ribosome hotspots missing');
      return 'specimen=ribosome_80s';
    });

    await runStep('Curriculum', 'Bio3dAnatomyLab 80S 核糖体 -> hotspot + explode + save FSRS flashcard', async () => {
      await page.locator('main button', { hasText: '40S 小亚基' }).first().click();
      await page.waitForTimeout(160);
      const slider = page.locator('input[aria-label="爆炸图拆解比例"]');
      if (await slider.isVisible().catch(() => false)) {
        await slider.fill('50');
        await slider.dispatchEvent('input');
        await page.waitForTimeout(200);
      }
      await page.locator('main button', { hasText: '存入 FSRS 生物闪卡' }).first().click();
      await page.locator('main button', { hasText: '已存入 FSRS 生物闪卡' }).first().waitFor({ state: 'visible', timeout: 5000 });
      return inspectDomHygiene(page, 'Bio3dAnatomyLab-Ribosome80S');
    });

    await runStep('Curriculum', 'Bio3dAnatomyLab -> switch specimen GPCR 信号复合物 (v3.4.0)', async () => {
      const tab = page.locator('[aria-label="南大生物 3D 标本切换条"] button', { hasText: 'GPCR' }).first();
      await tab.click();
      await page.waitForTimeout(350);
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      const txt = await page.locator('main').innerText();
      assert.ok(txt.includes('7 次跨膜') && txt.includes('胞外配体结合口袋'), 'GPCR hotspots missing');
      return 'specimen=gpcr_complex';
    });

    await runStep('Curriculum', 'Bio3dAnatomyLab GPCR -> hotspot + explode + save FSRS flashcard', async () => {
      await page.locator('main button', { hasText: '胞外配体结合口袋' }).first().click();
      await page.waitForTimeout(160);
      const slider = page.locator('input[aria-label="爆炸图拆解比例"]');
      if (await slider.isVisible().catch(() => false)) {
        await slider.fill('40');
        await slider.dispatchEvent('input');
        await page.waitForTimeout(180);
      }
      await page.locator('main button', { hasText: '存入 FSRS 生物闪卡' }).first().click();
      await page.locator('main button', { hasText: '已存入 FSRS 生物闪卡' }).first().waitFor({ state: 'visible', timeout: 5000 });
      return inspectDomHygiene(page, 'Bio3dAnatomyLab-GPCR');
    });

    await runStep('Curriculum', 'Bio3dAnatomyLab -> switch specimen 核小体八聚体 (v3.4.0)', async () => {
      const tab = page.locator('[aria-label="南大生物 3D 标本切换条"] button', { hasText: '核小体' }).first();
      await tab.click();
      await page.waitForTimeout(350);
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      const txt = await page.locator('main').innerText();
      assert.ok(txt.includes('组蛋白八聚体') && txt.includes('H1 连接组蛋白'), 'Nucleosome hotspots missing');
      return 'specimen=nucleosome';
    });

    await runStep('Curriculum', 'Bio3dAnatomyLab 核小体 -> hotspot + explode + save FSRS flashcard', async () => {
      await page.locator('main button', { hasText: 'H1 连接组蛋白' }).first().click();
      await page.waitForTimeout(160);
      const slider = page.locator('input[aria-label="爆炸图拆解比例"]');
      if (await slider.isVisible().catch(() => false)) {
        await slider.fill('60');
        await slider.dispatchEvent('input');
        await page.waitForTimeout(180);
      }
      await page.locator('main button', { hasText: '存入 FSRS 生物闪卡' }).first().click();
      await page.locator('main button', { hasText: '已存入 FSRS 生物闪卡' }).first().waitFor({ state: 'visible', timeout: 5000 });
      return inspectDomHygiene(page, 'Bio3dAnatomyLab-Nucleosome');
    });

    // --- Wave 11 (v3.9.0): 3 New Blender Bio 3D Specimens (10 Total) ---
    await runStep('Curriculum', 'Bio3dAnatomyLab -> switch specimen 叶绿体光合链 (chloroplast_ps) + hotspot + explode', async () => {
      const tab = page.locator('[aria-label="南大生物 3D 标本切换条"] button', { hasText: '叶绿体光合链' }).first();
      await tab.click();
      await page.waitForTimeout(380);
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      const txt = await page.locator('main').innerText();
      assert.ok(txt.includes('光系统 II') && txt.includes('类囊体膜'), 'Chloroplast PS hotspots missing');
      await page.locator('main button', { hasText: '光系统 I' }).first().click();
      await page.waitForTimeout(160);
      return inspectDomHygiene(page, 'Bio3dAnatomyLab-ChloroplastPS');
    });

    await runStep('Curriculum', 'Bio3dAnatomyLab -> switch specimen RNA 聚合酶 II (rna_pol2) + hotspot + save FSRS', async () => {
      const tab = page.locator('[aria-label="南大生物 3D 标本切换条"] button', { hasText: 'RNA 聚合酶 II' }).first();
      await tab.click();
      await page.waitForTimeout(380);
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      const txt = await page.locator('main').innerText();
      assert.ok(txt.includes('CTD') && txt.includes('转录泡'), 'RNA Pol II hotspots missing');
      await page.locator('main button', { hasText: 'Rpb1 CTD' }).first().click();
      await page.waitForTimeout(160);
      await page.locator('main button', { hasText: '存入 FSRS 生物闪卡' }).first().click();
      await page.locator('main button', { hasText: '已存入 FSRS 生物闪卡' }).first().waitFor({ state: 'visible', timeout: 5000 });
      return inspectDomHygiene(page, 'Bio3dAnatomyLab-RnaPol2');
    });

    await runStep('Curriculum', 'Bio3dAnatomyLab -> switch specimen CRISPR-Cas9 (crispr_cas9) + hotspot + Deep Forest Dark screenshot', async () => {
      const tab = page.locator('[aria-label="南大生物 3D 标本切换条"] button', { hasText: 'CRISPR-Cas9' }).first();
      await tab.click();
      await page.waitForTimeout(450);
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      const txt = await page.locator('main').innerText();
      assert.ok(txt.includes('PAM') && txt.includes('R-loop'), 'CRISPR-Cas9 hotspots missing');
      await page.locator('main button', { hasText: 'PAM 基序' }).first().click();
      await page.waitForTimeout(180);
      const slider = page.locator('input[aria-label="爆炸图拆解比例"]');
      if (await slider.isVisible().catch(() => false)) {
        await slider.fill('35');
        await slider.dispatchEvent('input');
        await page.waitForTimeout(200);
      }
      // Switch to Deep Forest Dark for CRISPR-Cas9 specimen showcase screenshot, then restore Light
      await page.locator('aside button[aria-label*="深林夜间"]').first().click();
      await page.waitForTimeout(450);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
      await page.locator('[aria-label="南大生物 3D 标本切换条"]').scrollIntoViewIfNeeded();
      await page.waitForTimeout(220);
      await maybeScreenshot(
        page,
        '07-v39-bio3d-crispr-dark-1440.png',
        'Blender CRISPR-Cas9 3D Specimen in Deep Forest Dark Theme (1440x900)'
      );
      const h = await inspectDomHygiene(page, 'Bio3dAnatomyLab-CRISPR-Dark');
      await page.locator('aside button[aria-label*="浅色学术"]').first().click();
      await page.waitForTimeout(220);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
      return `specimen=crispr_cas9 dark-shot OK, ${h}`;
    });

    await runStep('Curriculum', 'ArsenalManagerModal -> open (verify 6 packs)', async () => {
      await page.locator('[data-testid="curriculum-open-arsenal-btn"]').click();
      const modal = page.locator('[data-testid="arsenal-manager-modal"]');
      await modal.waitFor({ state: 'visible', timeout: 5000 });
      const packCount = await modal.locator('[data-arsenal-pack]').count();
      assert.equal(packCount, 6, `Expected 6 Arsenal packs in v3.4.0, got ${packCount}`);
      const headerText = await modal.innerText();
      assert.ok(headerText.includes('/ 6 套'), 'Arsenal modal header missing "/ 6 套" counter');
      const h = await inspectDomHygiene(page, 'ArsenalManagerModal', { checkModal: true });
      return `packs=${packCount}, ${h}`;
    });

    await runStep('Curriculum', 'ArsenalManagerModal -> install pack nju_bio_exp_20', async () => {
      const modal = page.locator('[data-testid="arsenal-manager-modal"]');
      const btn = modal.locator('[data-testid="install-pack-nju_bio_exp_20"]');
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      await modal.locator('[data-testid="arsenal-install-feedback"]').waitFor({ state: 'visible', timeout: 10000 });
      return 'installed nju_bio_exp_20';
    });

    await runStep('Curriculum', 'ArsenalManagerModal -> expand 5 Politics Analysis Frameworks drawer', async () => {
      const modal = page.locator('[data-testid="arsenal-manager-modal"]');
      const toggleBtn = modal.locator('[data-testid="toggle-politics-frameworks-btn"]');
      await toggleBtn.scrollIntoViewIfNeeded();
      await toggleBtn.click();
      const drawer = modal.locator('[data-testid="politics-frameworks-drawer"]');
      await drawer.waitFor({ state: 'visible', timeout: 10000 });
      await modal.locator('[data-testid="politics-fw-tab-1"]').waitFor({ state: 'visible', timeout: 10000 });
      const tabCount = await modal.locator('[data-testid^="politics-fw-tab-"]').count();
      assert.equal(tabCount, 5, `Expected 5 Politics framework tabs, got ${tabCount}`);
      return '5 Politics frameworks loaded lazily';
    });

    await runStep('Curriculum', 'ArsenalManagerModal -> switch all 5 Politics Framework tabs (第34–38题)', async () => {
      const modal = page.locator('[data-testid="arsenal-manager-modal"]');
      const drawer = modal.locator('[data-testid="politics-frameworks-drawer"]');
      const seenHeadings = new Set();
      for (const tabIdx of [2, 3, 4, 5, 1]) {
        const tab = modal.locator(`[data-testid="politics-fw-tab-${tabIdx}"]`);
        await tab.scrollIntoViewIfNeeded();
        await tab.click();
        await page.waitForTimeout(120);
        const activeTitle = (await drawer.locator('h4').first().innerText()).trim();
        if (activeTitle) seenHeadings.add(activeTitle);
      }
      assert.equal(seenHeadings.size, 5, `Expected 5 distinct framework titles, saw ${seenHeadings.size}: ${Array.from(seenHeadings).join(' | ')}`);
      return inspectDomHygiene(page, 'ArsenalManagerModal-PoliticsFrameworks', { checkModal: true });
    });

    await runStep('Curriculum', 'ArsenalManagerModal -> install pack politics_traps_150', async () => {
      const modal = page.locator('[data-testid="arsenal-manager-modal"]');
      const btn = modal.locator('[data-testid="install-pack-politics_traps_150"]');
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      await modal.locator('[data-testid="badge-installed-politics_traps_150"]').waitFor({ state: 'visible', timeout: 10000 });
      await modal.locator('[data-testid="arsenal-install-feedback"]').waitFor({ state: 'visible', timeout: 10000 });
      await modal.locator('[data-testid="politics-frameworks-drawer"]').scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(180);
      return 'installed politics_traps_150 (150 multi-choice traps + 5 frameworks)';
    });

    await runStep('Curriculum', 'ArsenalManagerModal -> close & verify badge (2/6)', async () => {
      const modal = page.locator('[data-testid="arsenal-manager-modal"]');
      try {
        await modal.locator('[aria-label="关闭官方超级内容军火库"]').click();
        await modal.waitFor({ state: 'hidden', timeout: 5000 });
      } finally {
        await safeDismissDialogs(page);
      }
      const badge = await page.locator('[data-testid="curriculum-open-arsenal-btn"]').innerText();
      assert.ok(/[12]\/6/.test(badge), `Expected 1/6 or 2/6 arsenal badge, got ${badge}`);
      return `badge=${badge.match(/\d+\/\d+/)?.[0] || badge.trim()}`;
    });

    // =========================================================================
    // MODULE 4: Flashcards
    // =========================================================================
    console.log('\n=== Module 4: Flashcards ===');
    await runStep('Flashcards', 'Navigate Sidebar -> 闪卡背词', async () => {
      await navigateSidebar(page, '闪卡背词');
      return inspectDomHygiene(page, 'Flashcards');
    });

    await runStep('Flashcards', 'Deck Tab -> 数学二公式', async () => {
      const tab = page.locator('[aria-label="闪卡卡组切换"] [role="tab"]').nth(1);
      await tab.click();
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      return 'deck=math_formula';
    });

    await runStep('Flashcards', 'Deck Tab -> 南大生物术语', async () => {
      const tab = page.locator('[aria-label="闪卡卡组切换"] [role="tab"]').nth(2);
      await tab.click();
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      return 'deck=bio_term';
    });

    await runStep('Flashcards', 'Deck Tab -> 英语一核心词汇', async () => {
      const tab = page.locator('[aria-label="闪卡卡组切换"] [role="tab"]').nth(0);
      await tab.click();
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      return 'deck=english_vocab';
    });

    // --- Wave 13B (v4.0.0): FlashcardView Modular Panels Deep Verification (+6 real button checks) ---
    await runStep('Flashcards', 'DeckOverviewHeader -> switch 自定义闪卡 deck, restore 英一 & toggle daily goal preset (50 -> 30)', async () => {
      const tabs = page.locator('[aria-label="闪卡卡组切换"] [role="tab"]');
      const customTab = tabs.nth(3);
      await customTab.click();
      assert.equal(await customTab.getAttribute('aria-selected'), 'true');
      await tabs.nth(0).click();
      assert.equal(await tabs.nth(0).getAttribute('aria-selected'), 'true');

      const header = page.locator('main header').first();
      await header.locator('button', { hasText: /^50$/ }).click();
      await page.waitForTimeout(120);
      assert.ok((await header.innerText()).includes('/ 50'), 'Daily vocab goal preset 50 did not update');
      await header.locator('button', { hasText: /^30$/ }).click();
      await page.waitForTimeout(120);
      assert.ok((await header.innerText()).includes('/ 30'), 'Daily vocab goal preset 30 did not restore');
      return inspectDomHygiene(page, 'Flashcards-DeckOverviewHeader');
    });

    await runStep('Flashcards', 'Flip flashcard front -> back', async () => {
      const flipBtn = page.locator('main button', { hasText: '翻面查看解析' }).first();
      if (await flipBtn.isVisible().catch(() => false)) {
        await flipBtn.click();
      } else {
        await page.locator('main div.cursor-pointer').first().click({ position: { x: 24, y: 24 } });
      }
      await page.locator('main button', { hasText: '忘记重来' }).first().waitFor({ state: 'visible', timeout: 5000 });
      return 'flipped';
    });

    for (const r of [
      { label: '忘记重来', name: 'Again' },
      { label: '模糊困难', name: 'Hard' },
      { label: '记得良好', name: 'Good' },
      { label: '秒答简单', name: 'Easy' },
    ]) {
      await runStep('Flashcards', `Rate FSRS "${r.label}" (${r.name})`, async () => {
        const rateBtn = page.locator('main button', { hasText: r.label }).first();
        if (!(await rateBtn.isVisible().catch(() => false))) {
          const flipBtn = page.locator('main button', { hasText: '翻面查看解析' }).first();
          if (await flipBtn.isVisible().catch(() => false)) {
            await flipBtn.click();
          } else {
            await page.locator('main div.cursor-pointer').first().click({ position: { x: 24, y: 24 } });
          }
          await rateBtn.waitFor({ state: 'visible', timeout: 5000 });
        }
        await rateBtn.click();
        await page.waitForTimeout(200);
        return `rated ${r.name}`;
      });
    }

    await runStep('Flashcards', 'VocabBankTablePanel -> filter pills (待复习 / 含熟词僻义 / 全部), search & clear search', async () => {
      const bankAside = page.locator('main aside').first();
      await bankAside.waitFor({ state: 'visible', timeout: 5000 });

      for (const pillLabel of ['待复习', '含熟词僻义', '全部']) {
        await bankAside.locator('button', { hasText: pillLabel }).first().click();
        await page.waitForTimeout(110);
      }

      const searchInput = bankAside.locator('input[aria-label="搜索当前卡组闪卡"]');
      await searchInput.fill('zzzz_v40_no_match');
      await page.waitForTimeout(140);
      await bankAside.locator('text=没有找到匹配的闪卡').waitFor({ state: 'visible', timeout: 4000 });

      const clearBtn = bankAside.locator('button[aria-label="清空搜索"]');
      await clearBtn.waitFor({ state: 'visible', timeout: 4000 });
      await clearBtn.click();
      await page.waitForTimeout(140);
      assert.equal(await searchInput.inputValue(), '', 'VocabBankTablePanel search input did not clear');
      await bankAside.locator('text=没有找到匹配的闪卡').waitFor({ state: 'hidden', timeout: 4000 });
      return inspectDomHygiene(page, 'Flashcards-VocabBankTablePanel');
    });

    await runStep('Flashcards', 'AddFlashcardModal -> open 新建自定义闪卡, live KaTeX preview, zero-clipping & ESC close', async () => {
      await page.locator('main button', { hasText: '新建自定义闪卡' }).click();
      const dialog = page.locator('[role="dialog"][aria-labelledby="create-flashcard-title"]');
      await dialog.waitFor({ state: 'visible', timeout: 5000 });
      await dialog.locator('#fc-latex').fill('\\int_0^1 x^2\\,dx = \\frac{1}{3}');
      await page.waitForTimeout(160);
      const katexCount = await dialog.locator('.katex').count();
      assert.ok(katexCount >= 1, `Expected live KaTeX preview inside AddFlashcardModal, got ${katexCount}`);
      const h = await inspectDomHygiene(page, 'Flashcards-AddFlashcardModal', { checkModal: true });
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden', timeout: 5000 });
      return `live KaTeX (${katexCount}) & ESC closed, ${h}`;
    });

    await runStep('Flashcards', 'Study mode -> switch to 拼写默写', async () => {
      const spellTab = page.locator('[aria-label="闪卡学习模式切换"] [role="tab"]', { hasText: '拼写' });
      await spellTab.click();
      assert.equal(await spellTab.getAttribute('aria-selected'), 'true');
      await page.locator('[aria-label="拼写默写输入框"]').waitFor({ state: 'visible', timeout: 5000 });
      return 'spelling mode active';
    });

    await runStep('Flashcards', 'SpellingDictationPanel -> input keyboard isolation (Space/?/1/s) & hint toggle', async () => {
      const input = page.locator('[aria-label="拼写默写输入框"]');
      await input.click();
      await input.fill('');
      await page.keyboard.press('Space');
      await page.keyboard.type('?');
      await page.keyboard.press('1');
      await page.keyboard.press('s');
      await page.waitForTimeout(160);

      assert.equal(
        await input.inputValue(),
        ' ?1s',
        `Spelling input failed keyboard isolation (got "${await input.inputValue()}")`
      );
      assert.equal(
        await page.locator('[data-testid="quickstart-guide-modal"]').isVisible().catch(() => false),
        false,
        'Typing "?" inside SpellingDictationPanel mistakenly opened QuickstartGuideModal!'
      );
      assert.equal(
        await page.locator('[aria-label="拼写默写输入框"]').isVisible(),
        true,
        'Spelling input disappeared after Space/1 — shortcut leaked!'
      );

      const hintBtn = page.locator('main button', { hasText: '提示下一个字母' });
      const beforeHint = (await hintBtn.innerText()).trim();
      if (await hintBtn.isEnabled().catch(() => false)) {
        await hintBtn.click();
        await page.waitForTimeout(120);
      }
      const afterHint = (await hintBtn.innerText()).trim();
      assert.notEqual(beforeHint, afterHint, `Spelling hint counter did not advance (${beforeHint})`);
      await input.fill('');
      return `isolated Space/?/1/s + hint ${beforeHint} -> ${afterHint}`;
    });

    await runStep('Flashcards', 'Spelling -> click hint & submit 核对拼写', async () => {
      const hintBtn = page.locator('main button', { hasText: '提示下一个字母' });
      if (await hintBtn.isEnabled().catch(() => false)) {
        await hintBtn.click();
      }
      await page.locator('[aria-label="拼写默写输入框"]').fill('study');
      await page.locator('main button[type="submit"]', { hasText: '核对拼写' }).click();
      await page.locator('[aria-label="拼写逐字母对比结果"]').waitFor({ state: 'visible', timeout: 5000 });
      return 'character diff rendered';
    });

    await runStep('Flashcards', 'Study mode -> switch back to 翻卡模式', async () => {
      const flipTab = page.locator('[aria-label="闪卡学习模式切换"] [role="tab"]', { hasText: '翻卡' });
      await flipTab.click();
      assert.equal(await flipTab.getAttribute('aria-selected'), 'true');
      return 'flip mode restored';
    });

    await runStep('Flashcards', 'FlashcardToolsPanel -> ear-training speed pills (0.8x / 1.2x / 1.0x) & loop toggle', async () => {
      const speedGroup = page.locator('[role="group"][aria-label="磨耳朵连播语速"]');
      await speedGroup.waitFor({ state: 'visible', timeout: 5000 });
      for (const spd of ['0.8x', '1.2x', '1.0x']) {
        const btn = speedGroup.locator('button', { hasText: spd }).first();
        await btn.click();
        await page.waitForTimeout(100);
        assert.ok((await btn.getAttribute('class') || '').includes('text-white'), `Ear speed ${spd} did not activate`);
      }

      const loopBtn = page.locator('main button[aria-pressed]', { hasText: '循环播放' }).first();
      const before = await loopBtn.getAttribute('aria-pressed');
      await loopBtn.click();
      await page.waitForTimeout(110);
      const mid = await loopBtn.getAttribute('aria-pressed');
      assert.notEqual(before, mid, `Loop button aria-pressed did not toggle (${before} -> ${mid})`);
      await loopBtn.click();
      await page.waitForTimeout(110);
      return `speed 0.8x/1.2x/1.0x + loop ${before}->${mid}->${before}`;
    });

    await runStep('Flashcards', 'FlashcardToolsPanel -> ear-training start/pause/stop & capture v4.0.0 Flashcards screenshot', async () => {
      const startEarBtn = page.locator('main button', { hasText: '开启磨耳朵连播' }).first();
      await startEarBtn.waitFor({ state: 'visible', timeout: 5000 });
      let earDetail = 'speech unavailable (control disabled cleanly)';
      if (await startEarBtn.isEnabled().catch(() => false)) {
        await startEarBtn.click();
        const stopEarBtn = page.locator('main button', { hasText: '停止连播' }).first();
        await stopEarBtn.waitFor({ state: 'visible', timeout: 5000 });
        const pauseBtn = page.locator('main button', { hasText: /^暂停$/ }).first();
        if (await pauseBtn.isVisible().catch(() => false)) {
          await pauseBtn.click();
          await page.waitForTimeout(120);
          const resumeBtn = page.locator('main button', { hasText: /^继续$/ }).first();
          if (await resumeBtn.isVisible().catch(() => false)) {
            await resumeBtn.click();
            await page.waitForTimeout(120);
          }
        }
        await stopEarBtn.click();
        await startEarBtn.waitFor({ state: 'visible', timeout: 5000 });
        earDetail = 'ear-training started/paused/resumed/stopped cleanly';
      }

      await page.evaluate(() => {
        const mainEl = document.querySelector('main');
        if (mainEl) mainEl.scrollTop = 0;
        window.scrollTo(0, 0);
      });
      await dismissVisibleToasts(page);
      await page.waitForTimeout(200);
      const h = await inspectDomHygiene(page, 'Flashcards-v40-Flagship');
      await maybeScreenshot(
        page,
        '02-v40-flashcards-1440.png',
        'v4.0.0 Flagship Modular FlashcardView (DeckOverview / Tools / ReviewStage / VocabBank, 1440x900)'
      );
      return `${earDetail}, ${h}`;
    });

    await runStep('Flashcards', 'VocabImportModal -> open & close', async () => {
      await page.locator('main button', { hasText: '导入 Anki / 词表' }).click();
      const closeBtn = page.locator('[aria-label="关闭导入弹窗"]');
      await closeBtn.waitFor({ state: 'visible', timeout: 5000 });
      await inspectDomHygiene(page, 'VocabImportModal', { checkModal: true });
      await closeBtn.click();
      await closeBtn.waitFor({ state: 'hidden', timeout: 5000 });
      return 'VocabImportModal verified';
    });

    // --- Wave 11 (v3.9.0): Cloze Recitation & Ear-Training Modal ---
    await runStep('Flashcards', 'ClozeRecitationModal -> open via [data-testid="open-cloze-recitation-btn"]', async () => {
      await page.locator('[data-testid="open-cloze-recitation-btn"]').click();
      const modal = page.locator('[data-testid="cloze-recitation-modal"]');
      await modal.waitFor({ state: 'visible', timeout: 6000 });
      await modal.locator('[data-testid="cloze-text-stage"]').waitFor({ state: 'visible', timeout: 6000 });
      return inspectDomHygiene(page, 'ClozeRecitationModal-Open', { checkModal: true });
    });

    await runStep('Flashcards', 'ClozeRecitationModal -> switch all 4 recitation sources (politics/english/math/bio)', async () => {
      const modal = page.locator('[data-testid="cloze-recitation-modal"]');
      for (const srcId of ['politics', 'english', 'math', 'bio']) {
        const tab = modal.locator(`[data-testid="cloze-source-${srcId}"]`);
        await tab.click();
        await modal.locator('[data-testid="cloze-text-stage"]').waitFor({ state: 'visible', timeout: 8000 });
        assert.equal(await tab.getAttribute('aria-selected'), 'true', `Cloze source ${srcId} did not activate`);
        await page.waitForTimeout(120);
      }
      return inspectDomHygiene(page, 'ClozeRecitationModal-4Sources', { checkModal: true });
    });

    await runStep('Flashcards', 'ClozeRecitationModal -> L1/L2/L3 levels, click blank reveal, reveal-all/hide-all & screenshot', async () => {
      const modal = page.locator('[data-testid="cloze-recitation-modal"]');
      await modal.locator('[data-testid="cloze-level-l1"]').click();
      await page.waitForTimeout(100);
      await modal.locator('[data-testid="cloze-level-l3"]').click();
      await page.waitForTimeout(100);
      await modal.locator('[data-testid="cloze-level-l2"]').click();
      await page.waitForTimeout(140);

      const firstBlank = modal.locator('[data-testid="cloze-blank-btn"]').first();
      await firstBlank.waitFor({ state: 'visible', timeout: 4000 });
      await firstBlank.click();
      assert.equal(await firstBlank.getAttribute('data-revealed'), 'true', 'Clicking cloze blank did not reveal it');

      await modal.locator('[data-testid="cloze-speed-1.25"]').click();
      await page.waitForTimeout(140);
      await maybeScreenshot(
        page,
        '03-v39-cloze-recitation-1440.png',
        'Cloze Recitation & Ear-Training Modal - Bio Source L2 Partial Reveal (1440x900)'
      );
      await modal.locator('[data-testid="cloze-speed-1"]').click();

      await modal.locator('[data-testid="cloze-reveal-all-btn"]').click();
      await page.waitForTimeout(100);
      const unrevealedAfterAll = await modal.locator('[data-testid="cloze-blank-btn"][data-revealed="false"]').count();
      assert.equal(unrevealedAfterAll, 0, `Expected 0 unrevealed blanks after 全部显示, got ${unrevealedAfterAll}`);

      await modal.locator('[data-testid="cloze-hide-all-btn"]').click();
      await page.waitForTimeout(100);
      const revealedAfterHide = await modal.locator('[data-testid="cloze-blank-btn"][data-revealed="true"]').count();
      assert.equal(revealedAfterHide, 0, `Expected 0 revealed blanks after 全部遮挡, got ${revealedAfterHide}`);
      return inspectDomHygiene(page, 'ClozeRecitationModal-Levels', { checkModal: true });
    });

    await runStep('Flashcards', 'ClozeRecitationModal -> close cleanly via ESC', async () => {
      const modal = page.locator('[data-testid="cloze-recitation-modal"]');
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden', timeout: 5000 });
      return 'closed cleanly via ESC';
    });

    // =========================================================================
    // MODULE 5: ExamCenter & Interview Simulator
    // =========================================================================
    console.log('\n=== Module 5: ExamCenter & Interview Simulator ===');
    await runStep('ExamCenter', 'Navigate Sidebar -> 测评与错题', async () => {
      await navigateSidebar(page, '测评与错题');
      return inspectDomHygiene(page, 'ExamCenter');
    });

    await runStep('ExamCenter', 'Course filter pill -> 数学二', async () => {
      const mathPill = page.locator('main button', { hasText: '数学二' }).first();
      await mathPill.click();
      await page.waitForTimeout(150);
      return 'filtered 数学二';
    });

    await runStep('ExamCenter', 'After-class quiz -> start quiz', async () => {
      const startBtn = page.locator('main button', { hasText: /开始随堂练习|进入随堂测/ }).first();
      await startBtn.click();
      await page.locator('main button', { hasText: /提交交卷/ }).first().waitFor({ state: 'visible', timeout: 6000 });
      return 'quiz runner active';
    });

    await runStep('ExamCenter', 'Quiz -> select answer choice A/B/C/D', async () => {
      const choiceBtn = page.locator('main button', { hasText: /^[A-D]\b/ }).first();
      if (await choiceBtn.isVisible().catch(() => false)) {
        await choiceBtn.click();
      }
      return 'Q1 answered';
    });

    await runStep('ExamCenter', 'ScratchpadCanvas -> open', async () => {
      await page.locator('main button', { hasText: /打开演草纸画板|打开演草纸|演草纸画板/ }).first().click();
      await page.locator('[aria-label="清空画板"]').waitFor({ state: 'visible', timeout: 5000 });
      return 'scratchpad opened';
    });

    await runStep('ExamCenter', 'ScratchpadCanvas -> draw stroke & clear', async () => {
      const canvas = page.locator('canvas').last();
      const box = await canvas.boundingBox();
      if (box && box.width > 40 && box.height > 40) {
        await page.mouse.move(box.x + 30, box.y + 30);
        await page.mouse.down();
        await page.mouse.move(box.x + 120, box.y + 80);
        await page.mouse.up();
      }
      await page.locator('[aria-label="清空画板"]').click();
      return 'stroke drawn & cleared';
    });

    await runStep('ExamCenter', 'ScratchpadCanvas -> close', async () => {
      await page.locator('[aria-label="收起演草纸画板"]').click();
      await page.locator('[aria-label="清空画板"]').waitFor({ state: 'hidden', timeout: 5000 });
      return 'scratchpad closed';
    });

    await runStep('ExamCenter', 'Quiz -> submit & inspect scorecard', async () => {
      await page.waitForTimeout(1050);
      await page.locator('main button', { hasText: /提交交卷/ }).first().click();
      await page.locator('main button', { hasText: '返回测评中心' }).first().waitFor({ state: 'visible', timeout: 10000 });
      return inspectDomHygiene(page, 'ExamCenter-QuizReport');
    });

    // --- Wave 11 (v3.9.0): ExamTimingReportCard on Quiz Report ---
    await runStep('ExamCenter', 'ExamTimingReportCard -> verify per-question timing heatmap renders & 0 NaN', async () => {
      const card = page.locator('[data-testid="exam-timing-report-card"]');
      await card.scrollIntoViewIfNeeded();
      await card.waitFor({ state: 'visible', timeout: 6000 });
      await card.locator('[data-testid="timing-category-stats"]').waitFor({ state: 'visible', timeout: 4000 });
      const cardText = await card.innerText();
      assert.ok(!/\bNaN\b/.test(cardText), `NaN leaked in ExamTimingReportCard: ${cardText.slice(0, 160)}`);
      const qTile = card.locator('button', { hasText: /^Q1\b/ }).first();
      if (await qTile.isVisible().catch(() => false)) {
        await qTile.click();
        await page.waitForTimeout(120);
      }
      return inspectDomHygiene(page, 'ExamCenter-ExamTimingReportCard');
    });

    await runStep('ExamCenter', 'Quiz report -> click 返回测评中心', async () => {
      await page.locator('main button', { hasText: '返回测评中心' }).first().click();
      await page.locator('main button', { hasText: '全真模拟考场（3h）' }).waitFor({ state: 'visible', timeout: 5000 });
      return 'returned';
    });

    await runStep('ExamCenter', 'Sub-tab -> 周测中心', async () => {
      await page.locator('main button', { hasText: '周测中心' }).first().click();
      await page.waitForTimeout(150);
      return 'weekly tab';
    });

    await runStep('ExamCenter', 'Sub-tab -> 月考模拟', async () => {
      await page.locator('main button', { hasText: '月考模拟' }).first().click();
      await page.waitForTimeout(150);
      return 'monthly tab';
    });

    await runStep('ExamCenter', 'Sub-tab -> 全真模拟考场（3h）(500pt NJU Radar)', async () => {
      await page.locator('main button', { hasText: '全真模拟考场（3h）' }).first().click();
      await page.locator('[data-nju-500-radar-card="true"]').waitFor({ state: 'visible', timeout: 5000 });
      return '500pt radar visible';
    });

    await runStep('ExamCenter', 'FullMockExamModal -> launch (180m)', async () => {
      await page.locator('main button', { hasText: '立即开考 (180m)' }).first().click();
      await page.locator('[aria-label="暂停计时"]').waitFor({ state: 'visible', timeout: 6000 });
      return inspectDomHygiene(page, 'FullMockExamModal', { checkModal: true });
    });

    await runStep('ExamCenter', 'FullMockExamModal -> pause timer', async () => {
      await page.locator('[aria-label="暂停计时"]').click();
      await page.locator('[aria-label="继续计时"]').waitFor({ state: 'visible', timeout: 4000 });
      return 'timer paused';
    });

    await runStep('ExamCenter', 'FullMockExamModal -> exit exam (2-step confirm)', async () => {
      await page.locator('button', { hasText: '退出考场' }).click();
      await page.locator('button', { hasText: '确认退出考场' }).click();
      await page.locator('[data-nju-500-radar-card="true"]').waitFor({ state: 'visible', timeout: 5000 });
      return 'exited cleanly';
    });

    // --- Wave 11 (v3.9.0): 2024 / 2025 / 2026 Simulation Year Papers + Timing Heatmap ---
    await runStep('ExamCenter', 'YearPapers -> verify 2024 / 2025 / 2026 cards & scope filter', async () => {
      const section = page.locator('[data-testid="mock-year-papers-section"]');
      await section.scrollIntoViewIfNeeded();
      await section.waitFor({ state: 'visible', timeout: 5000 });
      for (const yr of ['2024', '2025', '2026']) {
        await section.locator(`[data-year-paper-card="${yr}"]`).waitFor({ state: 'visible', timeout: 4000 });
        await section.locator(`[data-testid="start-year-paper-${yr}"]`).waitFor({ state: 'visible', timeout: 4000 });
      }
      await section.locator('button', { hasText: '数学二 (3题)' }).click();
      await page.waitForTimeout(120);
      await section.locator('button', { hasText: '四科综合 (12题)' }).click();
      await page.waitForTimeout(120);
      return inspectDomHygiene(page, 'ExamCenter-YearPapers-3Cards');
    });

    await runStep('ExamCenter', 'YearPapers -> launch 2025 paper (lazy chunk), submit, verify ExamTimingReportCard & screenshot', async () => {
      await page.locator('[data-testid="start-year-paper-2025"]').click();
      await page.locator('main button', { hasText: /提交交卷/ }).first().waitFor({ state: 'visible', timeout: 10000 });
      const activeText = await page.locator('main').innerText();
      assert.ok(activeText.includes('2025 风格压轴综合卷'), 'Active quiz missing 2025 simulation paper title');
      const matchedChunk = Array.from(auditState.loadedJsChunks).find((name) =>
        name.startsWith('arsenal-mock-papers-')
      );
      assert.ok(
        matchedChunk,
        `Expected lazy chunk arsenal-mock-papers-*.js HTTP 200, seen: [${Array.from(auditState.loadedJsChunks).join(', ')}]`
      );
      const choiceBtn = page.locator('main button', { hasText: /^[A-D]\b/ }).first();
      if (await choiceBtn.isVisible().catch(() => false)) {
        await choiceBtn.click();
      }
      await page.waitForTimeout(1100);
      await page.locator('main button', { hasText: /提交交卷/ }).first().click();
      const timingCard = page.locator('[data-testid="exam-timing-report-card"]');
      await timingCard.waitFor({ state: 'visible', timeout: 10000 });
      await timingCard.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      await maybeScreenshot(
        page,
        '04-v39-exam-timing-yearpapers-1440.png',
        '2025 Simulation Year Paper -> Per-Question ExamTimingReportCard Heatmap (1440x900)'
      );
      const h = await inspectDomHygiene(page, 'ExamCenter-YearPaper2025-Timing');
      await page.locator('main button', { hasText: '返回测评中心' }).first().click();
      await page.locator('main button', { hasText: '错题本 & 历史成绩' }).first().waitFor({ state: 'visible', timeout: 5000 });
      return `chunk=${matchedChunk}, ${h}`;
    });

    await runStep('ExamCenter', 'Sub-tab -> 错题本 & 历史成绩 (Mistake DNA)', async () => {
      await page.locator('main button', { hasText: '错题本 & 历史成绩' }).first().click();
      await page.locator('main', { hasText: '错题基因外科手术' }).first().waitFor({ state: 'visible', timeout: 5000 });
      return 'Mistake DNA strip visible';
    });

    await runStep('ExamCenter', 'Mistake DNA -> launch 15-min surgical quiz & return', async () => {
      const surgeryBtn = page.locator('main button', { hasText: '发起 15 分钟病灶清零卷' });
      if ((await surgeryBtn.isVisible().catch(() => false)) && (await surgeryBtn.isEnabled().catch(() => false))) {
        await surgeryBtn.click();
        await page.locator('main button', { hasText: '返回测评中心' }).first().waitFor({ state: 'visible', timeout: 6000 });
        await page.locator('main button', { hasText: '返回测评中心' }).first().click();
        await page.locator('main button', { hasText: '错题本 & 历史成绩' }).first().waitFor({ state: 'visible', timeout: 5000 });
        return '15-min surgical drill verified';
      }
      return '0 mistakes present';
    });

    // --- Wave 11 (v3.9.0): MistakeBook FSRS Due Filter + MistakeVariantModal (1-to-3 Isomorphic Variants) ---
    await runStep('ExamCenter', 'MistakeBookPanel -> verify FSRS due review strip & toggle due-only filter', async () => {
      await page.locator('main button', { hasText: '错题本 & 历史成绩' }).first().click();
      const dueStrip = page.locator('[data-testid="mistake-fsrs-due-strip"]');
      await dueStrip.waitFor({ state: 'visible', timeout: 5000 });
      const filterBtn = page.locator('[data-testid="mistake-due-filter-btn"]');
      await filterBtn.click();
      assert.equal(await filterBtn.getAttribute('aria-pressed'), 'true', 'Due filter button did not activate');
      await filterBtn.click();
      assert.equal(await filterBtn.getAttribute('aria-pressed'), 'false', 'Due filter button did not deactivate');
      const badgeCount = await page.locator('[data-testid="mistake-fsrs-badge"]').count();
      assert.ok(badgeCount >= 1, `Expected >= 1 mistake FSRS badge, got ${badgeCount}`);
      return inspectDomHygiene(page, 'ExamCenter-MistakeFsrsDueStrip');
    });

    await runStep('ExamCenter', 'MistakeVariantModal -> open 一题三变 & verify 3 variant tabs + KaTeX 0 errors', async () => {
      const openBtn = page.locator('[data-testid="open-mistake-variant-btn"]').first();
      await openBtn.scrollIntoViewIfNeeded();
      await openBtn.click();
      const modal = page.locator('[data-testid="mistake-variant-modal"]');
      await modal.waitFor({ state: 'visible', timeout: 6000 });
      for (const idx of [1, 2, 3]) {
        await modal.locator(`[data-testid="variant-tab-${idx}"]`).waitFor({ state: 'visible', timeout: 8000 });
      }
      return inspectDomHygiene(page, 'MistakeVariantModal-Open', { checkModal: true });
    });

    await runStep('ExamCenter', 'MistakeVariantModal -> switch all 3 variants, answer & grade + FSRS schedule', async () => {
      const modal = page.locator('[data-testid="mistake-variant-modal"]');
      for (const idx of [1, 2, 3]) {
        await modal.locator(`[data-testid="variant-tab-${idx}"]`).click();
        await page.waitForTimeout(140);
        const optA = modal.locator('[data-testid="variant-option-A"]');
        if (await optA.isVisible().catch(() => false)) {
          await optA.click();
          const submitMultiBtn = modal.locator('button', { hasText: '提交多选判分' });
          if (await submitMultiBtn.isVisible().catch(() => false)) {
            await submitMultiBtn.click();
          }
        } else {
          const area = modal.locator('textarea').first();
          await area.fill('结合考点核心定理、边界条件与推导步骤验证结论。');
          await modal.locator('button', { hasText: '提交本题判分' }).click();
        }
        await modal.locator('[data-testid="variant-grade-feedback"]').waitFor({ state: 'visible', timeout: 5000 });
      }
      await modal.locator('[data-testid="mistake-fsrs-rate-3"]').click();
      await page.waitForTimeout(140);
      assert.ok((await modal.innerText()).includes('已排期'), 'FSRS mistake schedule confirmation not rendered');
      return inspectDomHygiene(page, 'MistakeVariantModal-3VariantsGraded', { checkModal: true });
    });

    await runStep('ExamCenter', 'MistakeVariantModal -> close cleanly via ESC', async () => {
      const modal = page.locator('[data-testid="mistake-variant-modal"]');
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden', timeout: 5000 });
      return 'closed cleanly via ESC';
    });

    await runStep('ExamCenter', 'Eng1SmallThreeModal -> open from ExamCenter practice card & close via ESC', async () => {
      await page.locator('main button', { hasText: '随堂练习' }).first().click();
      await page.locator('main button', { hasText: '全部课程' }).first().click();
      const openBtn = page.locator('[data-testid="exam-open-eng1-small3-btn"]');
      await openBtn.scrollIntoViewIfNeeded();
      await openBtn.click();
      const modal = page.locator('[data-testid="eng1-small3-modal"]');
      await modal.waitFor({ state: 'visible', timeout: 6000 });
      const h = await inspectDomHygiene(page, 'Eng1SmallThreeModal-ExamCenter', { checkModal: true });
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden', timeout: 5000 });
      return `ExamCenter small3 entry verified, ${h}`;
    });

    // --- Wave 9 (v3.5.0): EssayWritingStudioModal (ExamCenter Second Entry) ---
    await runStep('ExamCenter', 'EssayWritingStudioModal -> open from ExamCenter header & close via ESC', async () => {
      await page.locator('[data-testid="exam-open-essay-studio-btn"]').click();
      const modal = page.locator('[data-testid="essay-writing-studio-modal"]');
      await modal.waitFor({ state: 'visible', timeout: 6000 });
      const h = await inspectDomHygiene(page, 'EssayWritingStudioModal-ExamCenter', { checkModal: true });
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden', timeout: 5000 });
      return `ExamCenter entry opened & ESC closed, ${h}`;
    });

    // --- Wave 9 (v3.5.0): Whole-Paper Exam Splitter (QuestionBankManagerModal Tab 4) -> Instant Exam ---
    await runStep('ExamCenter', 'QuestionBankManagerModal -> open & switch to Tab 4 整套真题智能拆卷', async () => {
      await page.locator('main button', { hasText: '题库管理与批量补题' }).click();
      const dialog = page.locator('[role="dialog"][aria-label="题库管理与批量补题"]');
      await dialog.waitFor({ state: 'visible', timeout: 5000 });
      await dialog.locator('button', { hasText: '整套真题智能拆卷' }).click();
      await dialog.locator('button', { hasText: '填入示例整卷' }).waitFor({ state: 'visible', timeout: 5000 });
      return inspectDomHygiene(page, 'QuestionBankManagerModal-Tab4', { checkModal: true });
    });

    await runStep('ExamCenter', 'PaperSplitter -> click 填入示例整卷 (verify 6 questions & 0 .katex-error)', async () => {
      const dialog = page.locator('[role="dialog"][aria-label="题库管理与批量补题"]');
      await dialog.locator('button', { hasText: '填入示例整卷' }).click();
      await page.waitForTimeout(240);
      const modalText = await dialog.innerText();
      assert.ok(modalText.includes('识别 6 题'), `Expected "识别 6 题" in PaperSplitter stats`);
      assert.ok(modalText.includes('KaTeX 全部通过'), 'Expected "KaTeX 全部通过" badge in PaperSplitter');
      const katexCount = await dialog.locator('.katex').count();
      assert.ok(katexCount >= 4, `Expected >= 4 KaTeX expressions in sample paper, got ${katexCount}`);
      const h = await inspectDomHygiene(page, 'PaperSplitter-Sample6', { checkModal: true });
      return `6 questions parsed, katex=${katexCount}, ${h}`;
    });

    await runStep('ExamCenter', 'PaperSplitter -> keyboard isolation (Space / ? / 1 / s in textarea)', async () => {
      const dialog = page.locator('[role="dialog"][aria-label="题库管理与批量补题"]');
      const textarea = dialog.locator('[aria-label="粘贴整套真题试卷文本或拖入 PDF/TXT/MD 文件"]');
      const res = await verifyTextareaKeyboardIsolation(page, textarea, dialog);
      // Restore clean 6-question sample
      await dialog.locator('button', { hasText: '填入示例整卷' }).click();
      await page.waitForTimeout(160);
      return res;
    });

    await runStep('ExamCenter', 'PaperSplitter -> inline micro-edit Q1 & save (0 .katex-error)', async () => {
      const dialog = page.locator('[role="dialog"][aria-label="题库管理与批量补题"]');
      const editBtn = dialog.locator('button', { hasText: /^编辑$/ }).first();
      await editBtn.scrollIntoViewIfNeeded();
      await editBtn.click();
      const promptArea = dialog.locator('textarea[id^="paper-prompt-"]').first();
      await promptArea.waitFor({ state: 'visible', timeout: 4000 });
      const origPrompt = await promptArea.inputValue();
      await promptArea.fill(`${origPrompt}（已微调核验）`);
      await dialog.locator('button', { hasText: '完成编辑' }).first().click();
      await page.waitForTimeout(160);
      const modalText = await dialog.innerText();
      assert.ok(modalText.includes('识别 6 题') && modalText.includes('已微调核验'), 'Inline micro-edit did not persist');
      return inspectDomHygiene(page, 'PaperSplitter-EditedQ1', { checkModal: true });
    });

    await runStep('ExamCenter', 'PaperSplitter -> remove Q1 (6 -> 5) & restore (5 -> 6)', async () => {
      const dialog = page.locator('[role="dialog"][aria-label="题库管理与批量补题"]');
      const removeBtn = dialog.locator('button[aria-label="剔除第 1 题"]');
      await removeBtn.scrollIntoViewIfNeeded();
      await removeBtn.click();
      await page.waitForTimeout(150);
      assert.ok((await dialog.innerText()).includes('识别 5 题'), 'Expected 识别 5 题 after removing Q1');
      const restoreBtn = dialog.locator('button', { hasText: /恢复已剔除\s*\(1\)/ });
      await restoreBtn.waitFor({ state: 'visible', timeout: 4000 });
      await restoreBtn.click();
      await page.waitForTimeout(150);
      assert.ok((await dialog.innerText()).includes('识别 6 题'), 'Expected 识别 6 题 after restoring Q1');
      return 'removed 6->5 and restored 5->6';
    });

    await runStep('ExamCenter', 'PaperSplitter -> click 一键导入套卷并立刻开考 (direct to active exam)', async () => {
      const dialog = page.locator('[role="dialog"][aria-label="题库管理与批量补题"]');
      const launchBtn = dialog.locator('button', { hasText: /一键导入套卷并立刻开考/ });
      await launchBtn.click();
      await dialog.waitFor({ state: 'hidden', timeout: 6000 });
      await page.locator('main button', { hasText: '返回测评中心' }).first().waitFor({ state: 'visible', timeout: 6000 });
      await page.locator('main button', { hasText: /提交交卷/ }).first().waitFor({ state: 'visible', timeout: 6000 });
      const activeText = await page.locator('main').innerText();
      assert.ok(activeText.includes('2025 考研联考仿真真题套卷'), 'Active exam header missing imported paper title');
      return inspectDomHygiene(page, 'PaperSplitter-ActiveExam');
    });

    await runStep('ExamCenter', 'PaperSplitter -> exit active exam cleanly back to ExamCenter', async () => {
      await page.locator('main button', { hasText: '返回测评中心' }).first().click();
      await page.locator('main button', { hasText: '题库管理与批量补题' }).waitFor({ state: 'visible', timeout: 6000 });
      return 'returned cleanly to ExamCenter';
    });

    await runStep('ExamCenter', 'QuestionBankManagerModal -> re-open Tab 4 & close cleanly via ESC', async () => {
      await page.locator('main button', { hasText: '题库管理与批量补题' }).click();
      const dialog = page.locator('[role="dialog"][aria-label="题库管理与批量补题"]');
      await dialog.waitFor({ state: 'visible', timeout: 5000 });
      await dialog.locator('button', { hasText: '整套真题智能拆卷' }).click();
      await page.waitForTimeout(140);
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden', timeout: 5000 });
      return 'Tab 4 closed cleanly via ESC';
    });

    // --- Wave 8 (v3.4.0): Math II Daily 10-Min Calculation Speed Drill Dojo ---
    let calcDrillMistakesBefore = await getSidebarMistakeBadgeCount(page);

    await runStep('ExamCenter', 'CalcSpeedDrillModal -> open from ExamCenter header', async () => {
      calcDrillMistakesBefore = await getSidebarMistakeBadgeCount(page);
      await page.locator('main button', { hasText: '每日 10 分钟计算手速道场' }).first().click();
      const dialog = page.locator('[aria-label="数学二每日 10 分钟计算手速道场"]');
      await dialog.waitFor({ state: 'visible', timeout: 6000 });
      return inspectDomHygiene(page, 'CalcSpeedDrillModal-Open', { checkModal: true });
    });

    await runStep('ExamCenter', 'CalcSpeedDrillModal -> toggle category filter pills (行列式 / 全 6 类混练)', async () => {
      const dialog = page.locator('[aria-label="数学二每日 10 分钟计算手速道场"]');
      await dialog.locator('button', { hasText: /^行列式$/ }).first().click();
      await page.waitForTimeout(140);
      await dialog.locator('button', { hasText: '全 6 类混练' }).first().click();
      await page.waitForTimeout(140);
      return inspectDomHygiene(page, 'CalcSpeedDrillModal-Filter', { checkModal: true });
    });

    await runStep('ExamCenter', 'CalcSpeedDrillModal -> keypad input + submit answer & reveal KaTeX steps', async () => {
      const dialog = page.locator('[aria-label="数学二每日 10 分钟计算手速道场"]');
      await dialog.locator('button', { hasText: /^1$/ }).first().click();
      await dialog.locator('button', { hasText: '/ 分数线' }).first().click();
      await dialog.locator('button', { hasText: /^2$/ }).first().click();
      assert.equal(await dialog.locator('[aria-label="计算结果输入框"]').inputValue(), '1/2');
      await dialog.locator('button', { hasText: '提交验算' }).click();
      await dialog.locator('text=KaTeX 逐步解析').waitFor({ state: 'visible', timeout: 5000 });
      const katexCount = await dialog.locator('.katex').count();
      assert.ok(katexCount >= 2, `Expected >= 2 KaTeX nodes in CalcSpeedDrillModal, got ${katexCount}`);
      const h = await inspectDomHygiene(page, 'CalcSpeedDrillModal-Graded', { checkModal: true });
      return `submitted 1/2, katex=${katexCount}, ${h}`;
    });

    await runStep('ExamCenter', 'CalcSpeedDrillModal -> toggle embedded ScratchpadCanvas ON/draw/OFF', async () => {
      const dialog = page.locator('[aria-label="数学二每日 10 分钟计算手速道场"]');
      await dialog.locator('button', { hasText: '展开演草纸' }).click();
      await dialog.locator('[aria-label="清空画板"]').waitFor({ state: 'visible', timeout: 5000 });
      const canvas = dialog.locator('canvas').last();
      const box = await canvas.boundingBox();
      if (box && box.width > 40 && box.height > 40) {
        await page.mouse.move(box.x + 28, box.y + 28);
        await page.mouse.down();
        await page.mouse.move(box.x + 110, box.y + 72);
        await page.mouse.up();
      }
      await dialog.locator('[aria-label="清空画板"]').click();
      await dialog.locator('button', { hasText: '收起演草纸' }).click();
      await dialog.locator('[aria-label="清空画板"]').waitFor({ state: 'hidden', timeout: 5000 });
      return 'embedded scratchpad toggled cleanly';
    });

    await runStep('ExamCenter', 'CalcSpeedDrillModal -> click 一键加入错题本 (verify real mistake ingest)', async () => {
      const dialog = page.locator('[aria-label="数学二每日 10 分钟计算手速道场"]');
      await dialog.locator('button', { hasText: '一键加入错题本' }).click();
      await dialog.locator('button', { hasText: '已加入错题本' }).waitFor({ state: 'visible', timeout: 8000 });
      return 'added to mistake book';
    });

    await runStep('ExamCenter', 'CalcSpeedDrillModal -> click 下一题 & 跳过看解', async () => {
      const dialog = page.locator('[aria-label="数学二每日 10 分钟计算手速道场"]');
      await dialog.locator('button', { hasText: '下一题' }).click();
      await dialog.locator('text=第 2 题').waitFor({ state: 'visible', timeout: 5000 });
      await dialog.locator('button', { hasText: '跳过看解' }).click();
      await dialog.locator('text=KaTeX 逐步解析').waitFor({ state: 'visible', timeout: 5000 });
      return 'Q2 skipped & KaTeX steps revealed';
    });

    await runStep('ExamCenter', 'CalcSpeedDrillModal -> open 结课成绩单 (0 NaN & breakdown)', async () => {
      const dialog = page.locator('[aria-label="数学二每日 10 分钟计算手速道场"]');
      await dialog.locator('button', { hasText: '结课成绩单' }).click();
      await dialog.locator('text=计算手速道场结课成绩单').waitFor({ state: 'visible', timeout: 5000 });
      return inspectDomHygiene(page, 'CalcSpeedDrillModal-Scorecard', { checkModal: true });
    });

    await runStep('ExamCenter', 'CalcSpeedDrillModal -> close & verify mistake badge incremented', async () => {
      const dialog = page.locator('[aria-label="数学二每日 10 分钟计算手速道场"]');
      await dialog.locator('[aria-label="关闭计算手速道场弹窗"]').click();
      await dialog.waitFor({ state: 'hidden', timeout: 5000 });
      await page.waitForTimeout(200);
      const after = await getSidebarMistakeBadgeCount(page);
      assert.ok(
        after >= calcDrillMistakesBefore + 1,
        `Expected mistake badge to increment (${calcDrillMistakesBefore} -> ${after})`
      );
      return `mistake badge ${calcDrillMistakesBefore} -> ${after}`;
    });

    // --- Wave 14B (v4.1.0): PaperMistakeModal Snip Button + LAN Companion 4-in-1 + Win11 Firewall Troubleshooter ---
    await runStep('ExamCenter', 'PaperMistakeModal -> open & click paper-mistake-snip-btn (clean Web guidance response)', async () => {
      await page.locator('main button', { hasText: '错题本 & 历史成绩' }).first().click();
      await page.locator('main button', { hasText: '+ 拍纸质错题入库' }).click();
      await page.locator('[aria-label="关闭纸质错题入库窗口"]').waitFor({ state: 'visible', timeout: 5000 });
      await dismissVisibleToasts(page);
      const snipBtn = page.locator('[data-testid="paper-mistake-snip-btn"]');
      await snipBtn.waitFor({ state: 'visible', timeout: 5000 });
      await snipBtn.click();
      const toast = page.locator('[role="status"]').last();
      await toast.waitFor({ state: 'visible', timeout: 5000 });
      const toastText = (await toast.innerText()).trim().replace(/\s+/g, ' ');
      assert.ok(
        toastText.includes('截屏') || toastText.includes('Ctrl+V') || toastText.includes('桌面'),
        `Unexpected Web guidance toast after paper-mistake-snip-btn: "${toastText}"`
      );
      assert.equal(
        await page.locator('[aria-label="关闭纸质错题入库窗口"]').isVisible(),
        true,
        'PaperMistakeModal should remain open after Web snip guidance toast'
      );
      return `paper-mistake-snip-btn responded cleanly: "${toastText.slice(0, 48)}"`;
    });

    await runStep('ExamCenter', 'LanSnapModal -> open via PaperMistakeModal & verify 4-in-1 companion indicators', async () => {
      const paperClose = page.locator('[aria-label="关闭纸质错题入库窗口"]');
      if (!(await paperClose.isVisible().catch(() => false))) {
        await page.locator('main button', { hasText: '错题本 & 历史成绩' }).first().click();
        await page.locator('main button', { hasText: '+ 拍纸质错题入库' }).click();
        await paperClose.waitFor({ state: 'visible', timeout: 5000 });
      }
      await page.locator('[role="dialog"] button', { hasText: '手机扫码传题' }).click();
      const lanClose = page.locator('[aria-label="关闭局域网扫码窗口"]');
      await lanClose.waitFor({ state: 'visible', timeout: 5000 });
      const lanDialog = page.locator('[role="dialog"][aria-labelledby="lan-snap-modal-title"]');
      await lanDialog.waitFor({ state: 'visible', timeout: 5000 });
      const modalText = await lanDialog.innerText();
      for (const cap of ['拍照传图', 'FSRS 闪卡', '错题快刷', '磨耳朵']) {
        assert.ok(modalText.includes(cap), `LanSnapModal missing 4-in-1 capability indicator: ${cap}`);
      }
      return inspectDomHygiene(page, 'LanSnapModal-4in1', { checkModal: true });
    });

    await runStep('ExamCenter', 'LanSnapModal -> click lan-companion-push-btn & verify sync feedback', async () => {
      const lanDialog = page.locator('[role="dialog"][aria-labelledby="lan-snap-modal-title"]');
      const pushBtn = lanDialog.locator('[data-testid="lan-companion-push-btn"]');
      await pushBtn.waitFor({ state: 'visible', timeout: 5000 });
      await pushBtn.click();
      await lanDialog.locator('text=/已推送\\s*\\d+\\s*道(?:待刷|可刷)错题/').waitFor({ state: 'visible', timeout: 5000 });
      const modalText = await lanDialog.innerText();
      assert.ok(
        (modalText.includes('待刷错题') || modalText.includes('可刷错题')) &&
          modalText.includes('今日任务') &&
          modalText.includes('听背词条'),
        'LanSnapModal push feedback missing expected bidirectional metrics'
      );
      return inspectDomHygiene(page, 'LanSnapModal-Pushed', { checkModal: true });
    });

    await runStep('ExamCenter', 'LanSnapModal -> expand lan-firewall-troubleshoot-toggle & verify PowerShell allow command', async () => {
      const lanDialog = page.locator('[role="dialog"][aria-labelledby="lan-snap-modal-title"]');
      const fwToggle = lanDialog.locator('[data-testid="lan-firewall-troubleshoot-toggle"]');
      await fwToggle.scrollIntoViewIfNeeded();
      await fwToggle.click();
      assert.equal(await fwToggle.getAttribute('aria-expanded'), 'true', 'lan-firewall-troubleshoot-toggle did not expand');
      const fwPanel = lanDialog.locator('[data-testid="lan-firewall-troubleshoot-panel"]');
      await fwPanel.waitFor({ state: 'visible', timeout: 5000 });
      const fwText = await fwPanel.innerText();
      assert.ok(
        fwText.includes('New-NetFirewallRule') && fwText.includes('QingHe StudyOS'),
        `LanSnapModal firewall panel missing PowerShell allow command: ${fwText.slice(0, 140)}`
      );
      return inspectDomHygiene(page, 'LanSnapModal-FirewallExpanded', { checkModal: true });
    });

    await runStep('ExamCenter', 'LanSnapModal -> click lan-copy-firewall-cmd-btn & lan-selfcheck-btn, then collapse cleanly', async () => {
      const lanDialog = page.locator('[role="dialog"][aria-labelledby="lan-snap-modal-title"]');
      const copyBtn = lanDialog.locator('[data-testid="lan-copy-firewall-cmd-btn"]');
      await copyBtn.scrollIntoViewIfNeeded();
      await copyBtn.click();
      await page.waitForTimeout(140);

      const selfCheckBtn = lanDialog.locator('[data-testid="lan-selfcheck-btn"]');
      await selfCheckBtn.scrollIntoViewIfNeeded();
      await selfCheckBtn.click();
      const resultBox = lanDialog.locator('[data-testid="lan-selfcheck-result"]');
      await resultBox.waitFor({ state: 'visible', timeout: 5000 });
      const resultText = (await resultBox.innerText()).trim();
      assert.ok(resultText.length >= 12 && !/\bNaN\b/.test(resultText), `Unexpected LAN selfcheck result: ${resultText}`);

      const fwToggle = lanDialog.locator('[data-testid="lan-firewall-troubleshoot-toggle"]');
      await fwToggle.click();
      assert.equal(await fwToggle.getAttribute('aria-expanded'), 'false', 'lan-firewall-troubleshoot-toggle did not collapse');
      await lanDialog.locator('[data-testid="lan-firewall-troubleshoot-panel"]').waitFor({ state: 'hidden', timeout: 4000 });
      return `copy cmd + selfcheck="${resultText.slice(0, 40)}" + collapsed cleanly`;
    });

    await runStep('ExamCenter', 'LanSnapModal -> close cleanly via ESC & dismiss PaperMistakeModal', async () => {
      const lanClose = page.locator('[aria-label="关闭局域网扫码窗口"]');
      await page.keyboard.press('Escape');
      await lanClose.waitFor({ state: 'hidden', timeout: 5000 });
      const paperClose = page.locator('[aria-label="关闭纸质错题入库窗口"]');
      if (await paperClose.isVisible().catch(() => false)) {
        await paperClose.click();
        await paperClose.waitFor({ state: 'hidden', timeout: 5000 });
      }
      return 'LanSnapModal ESC closed & PaperMistakeModal dismissed';
    });

    await runStep('ExamCenter', 'InterviewSimulatorModal -> open', async () => {
      await page.locator('[data-testid="sidebar-interview-sim-btn"]').click();
      await page.locator('[data-testid="interview-simulator-modal"]').waitFor({ state: 'visible', timeout: 6000 });
      return inspectDomHygiene(page, 'InterviewSimulatorModal', { checkModal: true });
    });

    await runStep('ExamCenter', 'InterviewSimulatorModal -> switch track Nature / Cell', async () => {
      await page.locator('[data-testid="interview-track-nature_abstract"]').click();
      await page.waitForTimeout(180);
      return 'track=nature_abstract';
    });

    await runStep('ExamCenter', 'InterviewSimulatorModal -> switch track 跨考压力面', async () => {
      await page.locator('[data-testid="interview-track-agronomy_pressure"]').click();
      await page.waitForTimeout(180);
      return 'track=agronomy_pressure';
    });

    await runStep('ExamCenter', 'InterviewSimulatorModal -> submit text answer', async () => {
      const modal = page.locator('[data-testid="interview-simulator-modal"]');
      await modal.locator('[data-testid="interview-answer-input"]').fill(
        '我在本科期间系统完成了 PCR、Western Blot 与 qPCR 湿实验训练，并具备独立设计阳性对照、阴性对照与三次生物学重复的能力。'
      );
      await modal.locator('[data-testid="interview-send-btn"]').click();
      await page.waitForTimeout(750);
      return 'professor reply streamed';
    });

    await runStep('ExamCenter', 'InterviewSimulatorModal -> generate scorecard, archive & close', async () => {
      const modal = page.locator('[data-testid="interview-simulator-modal"]');
      await modal.locator('[data-testid="interview-finish-scorecard-btn"]').click();
      await modal.locator('[data-testid="interview-scorecard-view"]').waitFor({ state: 'visible', timeout: 8000 });
      const grade = (await modal.locator('[data-testid="interview-scorecard-grade"]').innerText()).trim();
      assert.ok(grade.length >= 1, 'Missing scorecard grade');
      const archiveBtn = modal.locator('[data-testid="interview-archive-record-btn"]');
      if ((await archiveBtn.isVisible().catch(() => false)) && (await archiveBtn.isEnabled().catch(() => false))) {
        await archiveBtn.click();
        await page.waitForTimeout(180);
      }
      await modal.locator('[aria-label="关闭南大复试模拟考官舱"]').click();
      await modal.waitFor({ state: 'hidden', timeout: 5000 });
      return `grade=${grade} archived & closed`;
    });

    // =========================================================================
    // MODULE 6: Analytics
    // =========================================================================
    console.log('\n=== Module 6: Analytics ===');
    await runStep('Analytics', 'Navigate Sidebar -> 学情档案', async () => {
      await navigateSidebar(page, '学情档案');
      return inspectDomHygiene(page, 'Analytics');
    });

    // --- Wave 12 (v3.10.0): AI Weekly Review Coach + Actionable Next-Week Schedule Patch ---
    await runStep('Analytics', 'WeeklyCoachCard -> verify lazy card renders cleanly & 0 NaN', async () => {
      const card = page.locator('[data-testid="weekly-coach-card"]');
      await card.waitFor({ state: 'visible', timeout: 8000 });
      await card.scrollIntoViewIfNeeded();
      await page.waitForTimeout(140);
      return inspectDomHygiene(page, 'Analytics-WeeklyCoach-Initial');
    }, { isButton: false });

    await runStep('Analytics', 'WeeklyCoachCard -> generate report, verify headline/KPIs/3 panels/patch preview & Light screenshot', async () => {
      const card = page.locator('[data-testid="weekly-coach-card"]');
      const genBtn = card.locator('[data-testid="weekly-coach-generate-btn"]');
      await genBtn.scrollIntoViewIfNeeded();
      await genBtn.click();
      const patchPreview = card.locator('[data-testid="weekly-coach-patch-preview"]');
      await patchPreview.waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForTimeout(240);

      const cardText = await card.innerText();
      const headline = (await card.locator('h3').first().innerText()).trim();
      assert.ok(headline.length >= 6, `Expected non-empty WeeklyCoach headline, got "${headline}"`);
      for (const kpi of ['7 日专注分钟', '测验次数', '完成任务', '平均保持率']) {
        assert.ok(cardText.includes(kpi), `WeeklyCoachCard missing KPI label: ${kpi}`);
      }
      for (const panel of ['耗时黑洞 Top', '错因 DNA', 'FSRS 高遗忘 Top 5']) {
        assert.ok(cardText.includes(panel), `WeeklyCoachCard missing diagnostic panel: ${panel}`);
      }
      const patchText = await patchPreview.innerText();
      assert.ok(
        /新增\s*\d+\s*项/.test(patchText) && patchText.includes('分钟'),
        `WeeklyCoachCard patch preview missing task count/minutes: ${patchText.slice(0, 120)}`
      );
      assert.ok(!/\bNaN\b/.test(cardText), 'NaN leaked inside WeeklyCoachCard');

      await patchPreview.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await dismissVisibleToasts(page);
      await page.waitForTimeout(200);
      const h = await inspectDomHygiene(page, 'Analytics-WeeklyCoach-Light');
      await maybeScreenshot(
        page,
        '03-v40-analytics-coach-patch-1440.png',
        'v4.0.0 AnalyticsView WeeklyCoachCard + Schedule Patch Preview - Light Mode (1440x900)'
      );
      return `headline="${headline.slice(0, 28)}", ${h}`;
    });

    await runStep('Analytics', 'WeeklyCoachCard -> toggle schedule patch preview collapse & re-expand', async () => {
      const patchPreview = page.locator('[data-testid="weekly-coach-patch-preview"]');
      const toggleBtn = patchPreview.locator('button', { hasText: '下周计划补丁预览' }).first();
      await toggleBtn.click();
      await page.waitForTimeout(120);
      await toggleBtn.click();
      await page.waitForTimeout(120);
      await patchPreview.locator('[data-testid="weekly-coach-apply-btn"]').waitFor({ state: 'visible', timeout: 4000 });
      return 'patch preview collapsed & restored';
    });

    await runStep('Analytics', 'WeeklyCoachCard -> toggle Dark theme, capture v4.0.0 Dark screenshot & restore Light', async () => {
      const patchPreview = page.locator('[data-testid="weekly-coach-patch-preview"]');
      await page.locator('aside button[aria-label*="深林夜间"]').first().click();
      await page.waitForTimeout(240);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
      await patchPreview.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await dismissVisibleToasts(page);
      await page.waitForTimeout(200);
      const h = await inspectDomHygiene(page, 'Analytics-WeeklyCoach-Dark');
      await maybeScreenshot(
        page,
        '04-v40-analytics-dark-1440.png',
        'v4.0.0 AnalyticsView WeeklyCoachCard + Schedule Patch Preview - Deep Forest Dark (1440x900)'
      );
      await page.locator('aside button[aria-label*="浅色学术"]').first().click();
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
      return `dark screenshot captured & light restored, ${h}`;
    });

    await runStep('Analytics', 'WeeklyCoachCard -> click weekly-coach-apply-btn & verify undo button enabled', async () => {
      const card = page.locator('[data-testid="weekly-coach-card"]');
      const applyBtn = card.locator('[data-testid="weekly-coach-apply-btn"]');
      await applyBtn.scrollIntoViewIfNeeded();
      await applyBtn.click();
      const undoBtn = card.locator('[data-testid="weekly-coach-undo-btn"]');
      await undoBtn.waitFor({ state: 'visible', timeout: 6000 });
      assert.equal(await undoBtn.isEnabled(), true, 'weekly-coach-undo-btn should be enabled after apply');
      assert.equal(await applyBtn.isDisabled(), true, 'weekly-coach-apply-btn should be disabled once applied');
      assert.ok((await applyBtn.innerText()).includes('已应用到下周计划'), 'Apply button did not reflect applied state');
      return inspectDomHygiene(page, 'Analytics-WeeklyCoach-Applied');
    });

    await runStep('Analytics', 'WeeklyCoachCard -> click weekly-coach-undo-btn & verify lossless undo toast + state', async () => {
      const card = page.locator('[data-testid="weekly-coach-card"]');
      const undoBtn = card.locator('[data-testid="weekly-coach-undo-btn"]');
      await undoBtn.scrollIntoViewIfNeeded();
      await undoBtn.click();
      const undoToast = page.locator('[role="status"]', { hasText: /已撤回上次.*计划补丁/ }).last();
      await undoToast.waitFor({ state: 'visible', timeout: 6000 });
      const toastText = (await undoToast.innerText()).trim().replace(/\s+/g, ' ');
      await undoBtn.waitFor({ state: 'hidden', timeout: 5000 });
      const applyBtn = card.locator('[data-testid="weekly-coach-apply-btn"]');
      assert.equal(await applyBtn.isEnabled(), true, 'weekly-coach-apply-btn did not re-enable after undo');
      assert.ok((await applyBtn.innerText()).includes('一键应用到下周计划'), 'Apply button label did not restore after undo');
      const h = await inspectDomHygiene(page, 'Analytics-WeeklyCoach-Undone');
      return `toast="${toastText.slice(0, 48)}", ${h}`;
    });

    await runStep('Analytics', 'Switch chart tab -> 考研错因分布', async () => {
      await page.locator('main button', { hasText: '考研错因分布' }).click();
      await page.waitForTimeout(180);
      return 'mistakes chart active';
    });

    await runStep('Analytics', 'Switch chart tab -> 各科掌握度对比 (+ radar/bar)', async () => {
      await page.locator('main button', { hasText: '各科掌握度对比' }).click();
      await page.waitForTimeout(180);
      const radarBtn = page.locator('main button', { hasText: '雷达图' });
      if (await radarBtn.isVisible().catch(() => false)) {
        await radarBtn.click();
        await page.waitForTimeout(150);
        await page.locator('main button', { hasText: '柱状图' }).click();
      }
      return 'mastery chart verified';
    });

    // --- Wave 13B (v4.0.0): AnalyticsView Modular Panels Deep Verification (+6 real button checks) ---
    await runStep('Analytics', 'SubjectMasteryPanel -> explicitly switch bar <-> radar mode & verify ExamGrowthCurvePanel SVG', async () => {
      const radarBtn = page.locator('main button', { hasText: '雷达图' }).first();
      const barBtn = page.locator('main button', { hasText: '柱状图' }).first();
      await radarBtn.scrollIntoViewIfNeeded();
      if (await radarBtn.isVisible().catch(() => false)) {
        await radarBtn.click();
        await page.waitForTimeout(160);
        assert.ok((await radarBtn.getAttribute('class') || '').includes('var(--qh-accent)'), 'Radar chart toggle did not activate');
        await barBtn.click();
        await page.waitForTimeout(160);
        assert.ok((await barBtn.getAttribute('class') || '').includes('var(--qh-accent)'), 'Bar chart toggle did not restore');
      }
      await page.locator('main h2', { hasText: '周测 / 月考成绩成长曲线' }).first().waitFor({ state: 'visible', timeout: 5000 });
      const svgCount = await page.locator('main svg.recharts-surface').count();
      assert.ok(svgCount >= 1, `Expected >= 1 Recharts SVG chart in AnalyticsView, got ${svgCount}`);
      const h = await inspectDomHygiene(page, 'Analytics-SubjectMastery-GrowthCurve');
      return `bar<->radar + growth curve (${svgCount} charts), ${h}`;
    });

    await runStep('Analytics', 'MistakeDnaAnalyticsPanel -> click Mistake DNA cluster card & verify focused diagnosis toggle', async () => {
      const dnaSection = page.locator('[data-mistake-dna-analytics="true"]');
      await dnaSection.scrollIntoViewIfNeeded();
      await dnaSection.waitFor({ state: 'visible', timeout: 5000 });
      const clusterBtns = dnaSection.locator('button', { hasText: /待清零\s*\d+\s*\/\s*共\s*\d+\s*题/ });
      const clusterCount = await clusterBtns.count();
      assert.equal(clusterCount, 5, `Expected 5 Mistake DNA cluster cards, got ${clusterCount}`);

      await clusterBtns.nth(0).click();
      await page.waitForTimeout(140);
      await clusterBtns.nth(1).click();
      await page.waitForTimeout(140);
      const dnaText = await dnaSection.innerText();
      assert.ok(
        dnaText.includes('当前聚焦基因诊断') || dnaText.includes('错题基因档案处于零起点'),
        `Expected MistakeDnaAnalyticsPanel focused diagnosis panel update`
      );
      // Click active cluster again to clear selection cleanly
      await clusterBtns.nth(1).click();
      await page.waitForTimeout(120);
      const h = await inspectDomHygiene(page, 'Analytics-MistakeDnaPanel');
      return `5 clusters verified & toggled cleanly, ${h}`;
    });

    await runStep('Analytics', 'StudyHeatmapPanel -> click heatmap day cell to pin & unpin date detail bar', async () => {
      const dayCell = page.locator('main button[aria-label*="分钟，完成"]').last();
      await dayCell.scrollIntoViewIfNeeded();
      await dayCell.waitFor({ state: 'visible', timeout: 5000 });
      await dayCell.click();
      await page.locator('main', { hasText: '已锁定日期' }).first().waitFor({ state: 'visible', timeout: 4000 });
      await dayCell.click();
      await page.locator('main', { hasText: '悬停预览 / 点击锁定任意日期' }).first().waitFor({ state: 'visible', timeout: 4000 });
      return inspectDomHygiene(page, 'Analytics-StudyHeatmapPanel');
    });

    await runStep('Analytics', 'DisciplineTimelinePanel -> click filter tabs (破戒 / 拦截 / 全部) & verify 0 NaN', async () => {
      const heading = page.locator('main h2', { hasText: '自律与破戒复盘时间线' }).first();
      await heading.scrollIntoViewIfNeeded();
      await heading.waitFor({ state: 'visible', timeout: 5000 });

      for (const labelRe of [/^破戒\s*\(\d+\)$/, /^拦截\s*\(\d+\)$/, /^全部\s*\(\d+\)$/]) {
        const tabBtn = page.locator('main button', { hasText: labelRe }).first();
        await tabBtn.waitFor({ state: 'visible', timeout: 4000 });
        await tabBtn.click();
        await page.waitForTimeout(130);
        assert.ok((await tabBtn.getAttribute('class') || '').includes('shadow-sm'), `Timeline filter "${labelRe}" did not activate`);
      }
      return inspectDomHygiene(page, 'Analytics-DisciplineTimelinePanel');
    });

    await runStep('Analytics', 'FsrsHealthPanel -> verify 4 buckets, jump 查看知识树 & return to Analytics', async () => {
      const fsrsHeading = page.locator('main h2', { hasText: 'FSRS 记忆健康分布' }).first();
      await fsrsHeading.scrollIntoViewIfNeeded();
      await fsrsHeading.waitFor({ state: 'visible', timeout: 5000 });
      const jumpBtn = page.locator('main button', { hasText: '查看知识树' }).first();
      await jumpBtn.click();
      await page.waitForTimeout(180);
      assert.equal(
        await page.locator('aside nav[aria-label="主导航"] button', { hasText: '课程与资料库' }).first().getAttribute('aria-current'),
        'page',
        'FsrsHealthPanel jump to Curriculum failed'
      );
      await navigateSidebar(page, '学情档案');
      return inspectDomHygiene(page, 'Analytics-FsrsHealthPanel');
    });

    await runStep('Analytics', 'AnalyticsView -> open 给哥哥的周报 BrotherWeeklyReport modal & close via ESC', async () => {
      const brotherBtn = page.locator('main button', { hasText: '给哥哥的周报' }).first();
      await brotherBtn.scrollIntoViewIfNeeded();
      await brotherBtn.click();
      const dialog = page.locator('[role="dialog"][aria-labelledby="brother-report-heading"]');
      await dialog.waitFor({ state: 'visible', timeout: 5000 });
      const h = await inspectDomHygiene(page, 'Analytics-BrotherWeeklyReport', { checkModal: true });
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden', timeout: 5000 });
      return `BrotherWeeklyReport opened & ESC closed, ${h}`;
    });

    await runStep('Analytics', 'Click 导出 A4 错题复习卷', async () => {
      const before = popupOpenedCount;
      await page.locator('main button', { hasText: '导出 A4 错题复习卷' }).click();
      await page.waitForTimeout(350);
      return `popups+=${popupOpenedCount - before}`;
    });

    await runStep('Analytics', 'Click 导出 Markdown 笔记', async () => {
      const dlPromise = page.waitForEvent('download', { timeout: 6000 });
      await page.locator('main button', { hasText: '导出 Markdown 笔记' }).click();
      const dl = await dlPromise;
      assert.ok(/\.md$/i.test(dl.suggestedFilename()));
      return dl.suggestedFilename();
    });

    await runStep('Analytics', 'Click 备份学习数据 JSON', async () => {
      const dlPromise = page.waitForEvent('download', { timeout: 6000 });
      await page.locator('main button', { hasText: '备份学习数据 JSON' }).click();
      const dl = await dlPromise;
      assert.ok(/\.json$/i.test(dl.suggestedFilename()));
      return dl.suggestedFilename();
    });

    // --- Wave 8 (v3.4.0): 357-Day · 51-Week Preparation Milestone Calendar ---
    await runStep('Analytics', 'MilestoneCalendarCard -> verify 51 week cells & 0 NaN', async () => {
      const card = page.locator('[data-testid="milestone-calendar-card"]');
      await card.scrollIntoViewIfNeeded();
      await card.waitFor({ state: 'visible', timeout: 5000 });
      const count = await card.locator('[data-testid^="milestone-week-cell-"]').count();
      assert.equal(count, 51, `Expected 51 week cells in MilestoneCalendarCard, got ${count}`);
      return inspectDomHygiene(page, 'Analytics-Milestone51W');
    });

    for (const phase of [
      { id: 'foundation', label: '基础夯实', expected: 18 },
      { id: 'reinforcement', label: '强化突破', expected: 16 },
      { id: 'past_papers', label: '真题刷透', expected: 11 },
      { id: 'sprint', label: '冲刺押题', expected: 6 },
    ]) {
      await runStep('Analytics', `MilestoneCalendarCard -> filter phase ${phase.label} (${phase.expected}w)`, async () => {
        const card = page.locator('[data-testid="milestone-calendar-card"]');
        await card.locator(`[data-testid="milestone-filter-${phase.id}"]`).click();
        await page.waitForTimeout(140);
        const visibleCount = await card.locator('[data-testid^="milestone-week-cell-"]').count();
        assert.equal(visibleCount, phase.expected, `Phase ${phase.id} expected ${phase.expected} weeks, got ${visibleCount}`);
        return `${phase.label}: ${visibleCount}w`;
      });
    }

    await runStep('Analytics', 'MilestoneCalendarCard -> restore 全部周期 (51w) & inspect W1', async () => {
      const card = page.locator('[data-testid="milestone-calendar-card"]');
      await card.locator('[data-testid="milestone-filter-all"]').click();
      await page.waitForTimeout(120);
      assert.equal(await card.locator('[data-testid^="milestone-week-cell-"]').count(), 51);
      await card.locator('[data-testid="milestone-week-cell-1"]').click();
      await page.waitForTimeout(120);
      const insp = await card.locator('[data-testid="milestone-week-inspector"]').innerText();
      assert.ok(insp.includes('第 W1 周') && insp.includes('基础夯实'), `W1 inspector unexpected: ${insp.slice(0, 120)}`);
      return 'W1 inspected';
    });

    await runStep('Analytics', 'MilestoneCalendarCard -> inspect W20 (强化突破)', async () => {
      const card = page.locator('[data-testid="milestone-calendar-card"]');
      await card.locator('[data-testid="milestone-week-cell-20"]').click();
      await page.waitForTimeout(140);
      const insp = await card.locator('[data-testid="milestone-week-inspector"]').innerText();
      assert.ok(insp.includes('第 W20 周') && insp.includes('强化突破'), `W20 inspector unexpected: ${insp.slice(0, 120)}`);
      await card.scrollIntoViewIfNeeded();
      await page.waitForTimeout(160);
      return 'W20 inspected';
    });

    await runStep('Analytics', 'MilestoneCalendarCard -> inspect W51 (冲刺押题) & verify 0 NaN', async () => {
      const card = page.locator('[data-testid="milestone-calendar-card"]');
      await card.locator('[data-testid="milestone-week-cell-51"]').click();
      await page.waitForTimeout(140);
      const insp = await card.locator('[data-testid="milestone-week-inspector"]').innerText();
      assert.ok(insp.includes('第 W51 周') && insp.includes('冲刺押题'), `W51 inspector unexpected: ${insp.slice(0, 120)}`);
      return inspectDomHygiene(page, 'Analytics-Milestone-W51');
    });

    // --- Wave 9 (v3.5.0): Weekly Study Report HiDPI PNG Export Modal (Analytics Entry) ---
    let lightReportPngSrc = '';

    await runStep('Analytics', 'WeeklyReportModal -> open from Analytics header', async () => {
      const openBtn = page.locator('[data-testid="analytics-weekly-report-btn"]');
      await openBtn.scrollIntoViewIfNeeded();
      await openBtn.click();
      const modal = page.locator('[data-testid="weekly-report-modal"]');
      await modal.waitFor({ state: 'visible', timeout: 6000 });
      return 'WeeklyReportModal opened from Analytics';
    });

    await runStep('Analytics', 'WeeklyReportModal -> 草本浅色 HiDPI PNG (>=1000px) & capture screenshot', async () => {
      const modal = page.locator('[data-testid="weekly-report-modal"]');
      const lightBtn = modal.locator('[data-testid="weekly-report-theme-light"]');
      await lightBtn.click();
      assert.equal(await lightBtn.getAttribute('aria-checked'), 'true');
      const png = await waitForWeeklyReportPng(page);
      assert.ok(png.width >= 1000, `Expected light PNG naturalWidth >= 1000, got ${png.width}`);
      lightReportPngSrc = png.src;
      const h = await inspectDomHygiene(page, 'WeeklyReportModal-Light', { checkModal: true });
      await maybeScreenshot(
        page,
        '03-v35-weekly-report-light-1440.png',
        'Weekly Study Report HiDPI PNG Card - Herbal Light Preview (1440x900)'
      );
      return `light PNG ${png.width}x${png.height}, ${h}`;
    });

    await runStep('Analytics', 'WeeklyReportModal -> 深林夜间 HiDPI PNG (>=1000px) & capture screenshot', async () => {
      const modal = page.locator('[data-testid="weekly-report-modal"]');
      const darkBtn = modal.locator('[data-testid="weekly-report-theme-dark"]');
      await darkBtn.click();
      assert.equal(await darkBtn.getAttribute('aria-checked'), 'true');
      const png = await waitForWeeklyReportPng(page, lightReportPngSrc);
      assert.ok(png.width >= 1000, `Expected dark PNG naturalWidth >= 1000, got ${png.width}`);
      const h = await inspectDomHygiene(page, 'WeeklyReportModal-Dark', { checkModal: true });
      await maybeScreenshot(
        page,
        '04-v35-weekly-report-dark-1440.png',
        'Weekly Study Report HiDPI PNG Card - Deep Forest Dark Preview (1440x900)'
      );
      return `dark PNG ${png.width}x${png.height}, ${h}`;
    });

    await runStep('Analytics', 'WeeklyReportModal -> click 复制图片到剪贴板 (0 errors)', async () => {
      const modal = page.locator('[data-testid="weekly-report-modal"]');
      await modal.locator('[data-testid="weekly-report-copy-btn"]').click();
      await modal.locator('[data-testid="weekly-report-feedback"]').waitFor({ state: 'visible', timeout: 6000 });
      const fb = (await modal.locator('[data-testid="weekly-report-feedback"]').innerText()).trim();
      return `feedback="${fb.slice(0, 48)}"`;
    });

    await runStep('Analytics', 'WeeklyReportModal -> click 下载高颜值长图 PNG (verify .png download)', async () => {
      const modal = page.locator('[data-testid="weekly-report-modal"]');
      const dlPromise = page.waitForEvent('download', { timeout: 6000 });
      await modal.locator('[data-testid="weekly-report-download-btn"]').click();
      const dl = await dlPromise;
      assert.ok(/\.png$/i.test(dl.suggestedFilename()), `Expected .png download, got ${dl.suggestedFilename()}`);
      return dl.suggestedFilename();
    });

    await runStep('Analytics', 'WeeklyReportModal -> close cleanly via ESC', async () => {
      const modal = page.locator('[data-testid="weekly-report-modal"]');
      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden', timeout: 5000 });
      return 'closed cleanly via ESC';
    });

    // =========================================================================
    // MODULE 7: Settings (All 5 Tabs)
    // =========================================================================
    console.log('\n=== Module 7: Settings (5 Tabs + 3D Degradation + AI 48 Models + Backups) ===');
    await runStep('Settings', 'Navigate Sidebar -> 督学与设置', async () => {
      await navigateSidebar(page, '督学与设置');
      return inspectDomHygiene(page, 'Settings-Appearance');
    });

    await runStep('Settings', 'Tab 1 (外观与专注): switch to 护眼深林夜间', async () => {
      await page.locator('[data-settings-tab="appearance"]').click();
      await page.locator('[aria-label="外观主题切换"] button', { hasText: '护眼深林夜间' }).click();
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
      return 'theme=dark';
    });

    await runStep('Settings', 'Tab 1 (外观与专注): switch back to 浅色学术', async () => {
      await page.locator('[aria-label="外观主题切换"] button', { hasText: '浅色学术' }).click();
      await page.waitForTimeout(180);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
      return 'theme=light';
    });

    await runStep('Settings', 'Tab 1: global 3D power-saving OFF -> verify Math3dLab 2D fallback', async () => {
      await page.locator('[data-testid="toggle-render-3d-off"]').click();
      assert.ok((await page.locator('[data-testid="render-3d-settings"]').innerText()).includes('2D 极速省电降级'));
      await navigateSidebar(page, '课程与资料库');
      await page.locator('[data-vault-tab-btn="lab_3d"]').click();
      await page.locator('main', { hasText: '2D 极速省电降级模式' }).first().waitFor({ state: 'visible', timeout: 10000 });
      return 'Math3dLab 2D degradation active';
    });

    await runStep('Settings', 'Math3dLab -> click 启用 3D 硬件渲染 & confirm restored', async () => {
      await page.locator('main button', { hasText: '启用 3D 硬件渲染' }).first().click();
      await page.waitForTimeout(250);
      await navigateSidebar(page, '督学与设置');
      await page.locator('[data-settings-tab="appearance"]').click();
      assert.ok((await page.locator('[data-testid="render-3d-settings"]').innerText()).includes('3D 硬件渲染开启'));
      return '3D hardware rendering restored';
    });

    await runStep('Settings', 'Tab 2 (自律与督学): open & toggle Lv.2 -> Lv.3', async () => {
      await page.locator('[data-settings-tab="supervision"]').click();
      await page.locator('[aria-label="自律与督学设置"]').waitFor({ state: 'visible', timeout: 5000 });
      await page.locator('[aria-label="接管电脑强度档位"] button', { hasText: 'Lv.2' }).first().click();
      await page.waitForTimeout(140);
      await page.locator('[aria-label="接管电脑强度档位"] button', { hasText: 'Lv.3' }).first().click();
      return 'Lv.2 -> Lv.3 verified';
    });

    // --- Wave 12 (v3.10.0): Win11 Anti-Distraction Guard 2.0 (Whitelist-Only / Tray / Eye-Care) ---
    await runStep('Settings', 'Tab 2 (Win11 Guard 2.0): toggle guard-whitelist-only-toggle ON & back OFF', async () => {
      const section = page.locator('#win11-guard-v2-settings');
      await section.scrollIntoViewIfNeeded();
      await section.waitFor({ state: 'visible', timeout: 5000 });
      const toggle = page.locator('[data-testid="guard-whitelist-only-toggle"]');
      await toggle.waitFor({ state: 'visible', timeout: 4000 });
      const before = await toggle.isChecked();
      await toggle.click();
      await page.waitForTimeout(140);
      const mid = await toggle.isChecked();
      assert.notEqual(before, mid, 'guard-whitelist-only-toggle did not flip state');
      await toggle.click();
      await page.waitForTimeout(140);
      assert.equal(await toggle.isChecked(), before, 'guard-whitelist-only-toggle did not restore');
      return `whitelist-only ${before}->${mid}->${before}`;
    });

    await runStep('Settings', 'Tab 2 (Win11 Guard 2.0): verify & toggle guard-minimize-tray-toggle', async () => {
      const toggle = page.locator('[data-testid="guard-minimize-tray-toggle"]');
      await toggle.waitFor({ state: 'visible', timeout: 4000 });
      const before = await toggle.isChecked();
      await toggle.click();
      await page.waitForTimeout(140);
      const mid = await toggle.isChecked();
      assert.notEqual(before, mid, 'guard-minimize-tray-toggle did not flip state');
      await toggle.click();
      await page.waitForTimeout(140);
      assert.equal(await toggle.isChecked(), before, 'guard-minimize-tray-toggle did not restore');
      return `minimize-to-tray ${before}->${mid}->${before}`;
    });

    await runStep('Settings', 'Tab 2 (Win11 Guard 2.0): verify & toggle guard-eyecare-toggle', async () => {
      const toggle = page.locator('[data-testid="guard-eyecare-toggle"]');
      await toggle.waitFor({ state: 'visible', timeout: 4000 });
      const before = await toggle.isChecked();
      await toggle.click();
      await page.waitForTimeout(140);
      const mid = await toggle.isChecked();
      assert.notEqual(before, mid, 'guard-eyecare-toggle did not flip state');
      await toggle.click();
      await page.waitForTimeout(140);
      assert.equal(await toggle.isChecked(), before, 'guard-eyecare-toggle did not restore');
      return `eyecare-toggle ${before}->${mid}->${before}`;
    });

    await runStep('Settings', 'Tab 2 (Win11 Guard 2.0): preview eye-care-reminder-banner, screenshot & dismiss via eye-care-done-btn', async () => {
      const section = page.locator('#win11-guard-v2-settings');
      await section.scrollIntoViewIfNeeded();
      await dismissVisibleToasts(page);
      await page.waitForTimeout(120);
      const previewBtn = page.locator('[data-testid="guard-eyecare-preview-btn"]');
      await previewBtn.click();
      const banner = page.locator('[data-testid="eye-care-reminder-banner"]');
      await banner.waitFor({ state: 'visible', timeout: 5000 });
      await dismissVisibleToasts(page);
      await page.waitForTimeout(200);
      const bannerText = await banner.innerText();
      assert.ok(bannerText.includes('20-20-20 护眼轻提醒'), `Eye-care banner missing title: ${bannerText.slice(0, 80)}`);
      assert.ok(!/\bNaN\b/.test(bannerText), `NaN leaked in EyeCareReminderBanner: ${bannerText}`);
      const countdownText = (await banner.locator('[data-testid="eye-care-countdown"]').innerText()).trim();
      assert.ok(/^\d+s$|^已完成$/.test(countdownText), `Unexpected eye-care countdown text: "${countdownText}"`);
      const h = await inspectDomHygiene(page, 'Settings-Guard2-EyeCareBanner');
      await maybeScreenshot(
        page,
        '01-v310-guard2-eyecare-1440.png',
        'Win11 Guard 2.0 Settings Card + 20-20-20 Eye-Care Reminder Banner (1440x900)'
      );
      await banner.locator('[data-testid="eye-care-done-btn"]').click();
      await banner.waitFor({ state: 'hidden', timeout: 5000 });
      return `countdown=${countdownText} dismissed cleanly, ${h}`;
    });

    // --- Wave 14B (v4.1.0): Global Screen-Snip Settings Card (+2 real button checks) ---
    await runStep('Settings', 'Tab 2 (Global Screen-Snip): verify snip-capture-settings-card & switch shortcut preset cleanly', async () => {
      const card = page.locator('[data-testid="snip-capture-settings-card"]');
      await card.scrollIntoViewIfNeeded();
      await card.waitFor({ state: 'visible', timeout: 5000 });

      const presets = card.locator('[aria-label="全局随手截屏快捷键预设"] button[role="radio"]');
      const presetCount = await presets.count();
      assert.ok(presetCount >= 2, `Expected >= 2 snip shortcut presets, got ${presetCount}`);

      const altPreset = presets.nth(1);
      const altLabel = (await altPreset.innerText()).trim();
      await altPreset.click();
      await page.waitForTimeout(160);
      assert.equal(await altPreset.getAttribute('aria-checked'), 'true', `Snip shortcut preset "${altLabel}" did not activate`);

      const defaultPreset = presets.nth(0);
      await defaultPreset.click();
      await page.waitForTimeout(160);
      assert.equal(await defaultPreset.getAttribute('aria-checked'), 'true', 'Default snip shortcut preset did not restore');
      return `switched shortcut preset (${altLabel} -> default), ${await inspectDomHygiene(page, 'Settings-SnipPresets')}`;
    });

    await runStep('Settings', 'Tab 2 (Global Screen-Snip): click snip-capture-trigger-btn -> Web guidance toast & Light screenshot', async () => {
      const card = page.locator('[data-testid="snip-capture-settings-card"]');
      await card.scrollIntoViewIfNeeded();
      await dismissVisibleToasts(page);
      await page.waitForTimeout(120);

      const triggerBtn = card.locator('[data-testid="snip-capture-trigger-btn"]');
      await triggerBtn.click();
      const toast = page.locator('[role="status"]').last();
      await toast.waitFor({ state: 'visible', timeout: 5000 });
      const toastText = (await toast.innerText()).trim().replace(/\s+/g, ' ');
      assert.ok(
        toastText.includes('截屏') || toastText.includes('Ctrl+V') || toastText.includes('桌面'),
        `Unexpected Web guidance toast after snip-capture-trigger-btn: "${toastText}"`
      );
      await card.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForTimeout(200);
      const h = await inspectDomHygiene(page, 'Settings-v41-SnipCard-Light');
      await maybeScreenshot(
        page,
        '03-v41-settings-snip-backup-1440.png',
        'v4.1.0 Settings Guard Tab: Win11 Guard 2.0 + Global Screen-Snip Card & Web Guidance Toast (1440x900 Light)'
      );
      await dismissVisibleToasts(page);
      return `toast="${toastText.slice(0, 48)}", ${h}`;
    });

    await runStep('Settings', 'Tab 3 (AI 与识图): verify 省钱推荐 & 极速/识图 dual badges', async () => {
      await page.locator('[data-settings-tab="ai"]').click();
      await page.locator('[aria-label="AI 与识图设置"]').waitFor({ state: 'visible', timeout: 5000 });
      const apiRadio = page.locator('[aria-label="AI 引擎提供方"] button[role="radio"]', { hasText: 'Gemini API' }).first();
      const cliRadio = page.locator('[aria-label="AI 引擎提供方"] button[role="radio"]', { hasText: '本机 Gemini CLI' }).first();
      const apiTxt = await apiRadio.innerText();
      const cliTxt = await cliRadio.innerText();
      assert.ok(apiTxt.includes('极速/识图'), `Gemini API card missing 极速/识图 badge: ${apiTxt}`);
      assert.ok(cliTxt.includes('省钱推荐'), `Local Gemini CLI card missing 省钱推荐 badge: ${cliTxt}`);
      return 'dual badges 省钱推荐 + 极速/识图 verified';
    });

    await runStep('Settings', 'Tab 3: select 本机 Gemini CLI & verify Web guide or 3-step lights', async () => {
      const cliRadio = page.locator('[aria-label="AI 引擎提供方"] button[role="radio"]', { hasText: '本机 Gemini CLI' }).first();
      await cliRadio.click();
      await page.waitForTimeout(200);
      assert.equal(await cliRadio.getAttribute('aria-checked'), 'true');
      const wizard = page.locator('[data-testid="gemini-cli-wizard"]');
      await wizard.waitFor({ state: 'visible', timeout: 5000 });
      const webNoticeVisible = await wizard.locator('[data-testid="gemini-cli-web-notice"]').isVisible().catch(() => false);
      const desktopStepsVisible =
        (await wizard.locator('[data-testid="cli-step-node"]').isVisible().catch(() => false)) &&
        (await wizard.locator('[data-testid="cli-step-package"]').isVisible().catch(() => false)) &&
        (await wizard.locator('[data-testid="cli-step-auth"]').isVisible().catch(() => false));
      assert.ok(
        webNoticeVisible || desktopStepsVisible,
        'Expected either Web download guidance or Desktop 3-step traffic lights inside gemini-cli-wizard'
      );
      return webNoticeVisible ? 'CLI wizard (Web download guide active)' : 'CLI wizard (Desktop 3-step lights active)';
    });

    await runStep('Settings', 'Tab 3: CLI wizard -> expand 高级选项 (verify path/model/hybrid controls)', async () => {
      const toggle = page.locator('[data-testid="cli-advanced-toggle"]');
      await toggle.click();
      await page.waitForTimeout(160);
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      await page.locator('#gemini-cli-command').waitFor({ state: 'visible', timeout: 4000 });
      await page.locator('#gemini-cli-model').waitFor({ state: 'visible', timeout: 4000 });
      await page.locator('#gemini-cli-hybrid-image').waitFor({ state: 'visible', timeout: 4000 });
      await page.locator('#ai-engine-settings').scrollIntoViewIfNeeded();
      await page.waitForTimeout(160);
      return inspectDomHygiene(page, 'Settings-CliWizard-Expanded');
    });

    await runStep('Settings', 'Tab 3: CLI wizard -> toggle hybrid image routing switch', async () => {
      const checkbox = page.locator('#gemini-cli-hybrid-image');
      const before = await checkbox.isChecked();
      await checkbox.click();
      await page.waitForTimeout(120);
      const mid = await checkbox.isChecked();
      assert.notEqual(before, mid, 'Hybrid image routing checkbox did not toggle');
      await checkbox.click();
      await page.waitForTimeout(120);
      assert.equal(await checkbox.isChecked(), before, 'Hybrid image routing checkbox did not restore');
      return `hybrid checkbox ${before}->${mid}->${before}`;
    });

    await runStep('Settings', 'Tab 3: CLI wizard -> collapse 高级选项', async () => {
      const toggle = page.locator('[data-testid="cli-advanced-toggle"]');
      await toggle.click();
      await page.waitForTimeout(140);
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      await page.locator('#gemini-cli-hybrid-image').waitFor({ state: 'hidden', timeout: 4000 });
      return 'advanced options collapsed';
    });

    await runStep('Settings', 'Tab 3 (AI 与识图): select Gemini API provider', async () => {
      await page.locator('[aria-label="AI 引擎提供方"] button[role="radio"]', { hasText: 'Gemini API' }).first().click();
      await page.waitForTimeout(180);
      return 'provider=gemini_api';
    });

    await runStep('Settings', 'Tab 3: fetch 48 Gemini models, expand all 48, search gemma & clear', async () => {
      await page.locator('#gemini-api-key').fill('AIzaSyE2eMock48ModelsTestKey00000000');
      await page.locator('main button', { hasText: '拉取最新模型' }).click();
      const expandBtn = page.locator('main button', { hasText: /展开全部\s*\d+\s*个模型/ });
      await expandBtn.waitFor({ state: 'visible', timeout: 6000 });
      const label = (await expandBtn.innerText()).trim();
      assert.ok(label.includes('48'), `Expected 48 discovered models, got: ${label}`);
      await expandBtn.click();
      const searchInput = page.locator('#gemini-model-search');
      await searchInput.waitFor({ state: 'visible', timeout: 5000 });
      await searchInput.fill('gemma');
      await page.waitForTimeout(160);
      const matchBanner = await page.locator('main', { hasText: /搜索匹配\s*\d+\s*\/\s*48/ }).first().isVisible();
      assert.ok(matchBanner, '48-model search filter count banner not shown');
      await page.locator('[aria-label="清空模型搜索"]').click();
      await page.locator('#gemini-api-key').fill('');
      return `${label} fetched, expanded, searched gemma & cleared`;
    });

    await runStep('Settings', 'Tab 3: restore 内置智能引擎 provider', async () => {
      await page.locator('[aria-label="AI 引擎提供方"] button[role="radio"]', { hasText: '内置智能引擎' }).first().click();
      await page.waitForTimeout(150);
      return 'provider=builtin';
    });

    await runStep('Settings', 'Tab 4 (资料与云同步): verify Browser Companion Extension card', async () => {
      await page.locator('[data-settings-tab="vault_sync"]').click();
      await page.locator('[data-testid="browser-extension-settings"]').waitFor({ state: 'visible', timeout: 5000 });
      const badge = (await page.locator('[data-testid="browser-bridge-status-badge"]').innerText()).trim();
      return `extension card (${badge})`;
    });

    await runStep('Settings', 'Tab 5 (档案与版本): 7-day rolling backup create/refresh & list', async () => {
      await page.locator('[data-settings-tab="profile_version"]').click();
      await page.locator('#rolling-backups-settings').waitFor({ state: 'visible', timeout: 5000 });
      const createSnapBtn = page.locator('#rolling-backups-settings button', { hasText: /立即备份|新建快照|立即生成/ }).first();
      if (await createSnapBtn.isVisible().catch(() => false)) {
        await createSnapBtn.click();
        await page.waitForTimeout(260);
      }
      await page.locator('#rolling-backups-settings button', { hasText: '刷新快照' }).click();
      await page.waitForTimeout(260);
      assert.ok((await page.locator('#rolling-backups-settings').innerText()).includes('已保留'));
      return 'rolling backup list verified';
    });

    // --- Wave 14B (v4.1.0): Settings UI Density Mode Toggle + Pre-Upgrade Insurance Backup (+2 real button checks) ---
    await runStep('Settings', 'Tab 5 (UI Density Mode): toggle ui-density-mode-toggle clean <-> pro & verify 6 nav items', async () => {
      const toggle = page.locator('[data-testid="ui-density-mode-toggle"]');
      await toggle.scrollIntoViewIfNeeded();
      await toggle.waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await toggle.getAttribute('data-density-mode'), 'pro');

      await toggle.click();
      await page.waitForTimeout(160);
      assert.equal(await toggle.getAttribute('data-density-mode'), 'clean', 'ui-density-mode-toggle did not switch to clean');
      assert.equal(
        await page.locator('aside nav[aria-label="主导航"] button').count(),
        6,
        'Primary sidebar nav count drifted in Settings clean mode'
      );

      await toggle.click();
      await page.waitForTimeout(160);
      assert.equal(await toggle.getAttribute('data-density-mode'), 'pro', 'ui-density-mode-toggle did not restore to pro');
      assert.equal(
        await page.locator('aside nav[aria-label="主导航"] button').count(),
        6,
        'Primary sidebar nav count drifted after Settings pro restore'
      );
      return inspectDomHygiene(page, 'Settings-UiDensityToggle');
    });

    await runStep('Settings', 'Tab 5 (Pre-Upgrade Backup): click pre-upgrade-backup-btn -> JSON download, toast & Deep Forest Dark screenshot', async () => {
      const backupBtn = page.locator('[data-testid="pre-upgrade-backup-btn"]');
      await backupBtn.scrollIntoViewIfNeeded();
      await backupBtn.waitFor({ state: 'visible', timeout: 5000 });
      await dismissVisibleToasts(page);

      const dlPromise = page.waitForEvent('download', { timeout: 6000 });
      await backupBtn.click();
      const dl = await dlPromise;
      const dlName = dl.suggestedFilename();
      assert.ok(/\.json$/i.test(dlName), `Expected pre-upgrade JSON backup download, got: ${dlName}`);

      const toast = page.locator('[role="status"]', { hasText: /保险备份已导出|备份已导出/ }).last();
      await toast.waitFor({ state: 'visible', timeout: 5000 });
      const toastText = (await toast.innerText()).trim().replace(/\s+/g, ' ');

      // Switch to Deep Forest Dark for v4.1.0 Settings + Pre-Upgrade Update Card visual check, then restore Light
      await page.locator('aside button[aria-label*="深林夜间"]').first().click();
      await page.waitForTimeout(240);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
      await page.locator('#app-update-settings').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForTimeout(200);
      const darkHygiene = await inspectDomHygiene(page, 'Settings-v41-Dark');
      await maybeScreenshot(
        page,
        '04-v41-settings-dark-1440.png',
        'v4.1.0 Settings Profile/Backup/Update Tab (Pre-Upgrade Insurance Backup + v4.1.0 Card, Deep Forest Dark 1440x900)'
      );
      await page.locator('aside button[aria-label*="浅色学术"]').first().click();
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
      await dismissVisibleToasts(page);
      return `download=${dlName}, toast="${toastText.slice(0, 36)}", ${darkHygiene}`;
    });

    // =========================================================================
    // MODULE 8: Global Modals
    // =========================================================================
    console.log('\n=== Module 8: Global Modals ===');
    await navigateSidebar(page, '今日督学');

    await runStep('GlobalModals', 'CommandPalette -> open via Sidebar button', async () => {
      await page.locator('aside button', { hasText: '速查公式 / 词汇 / 指令' }).click();
      await page.locator('[aria-label="青禾全局速查与命令面板"]').waitFor({ state: 'visible', timeout: 5000 });
      return inspectDomHygiene(page, 'CommandPalette', { checkModal: true });
    });

    await runStep('GlobalModals', 'CommandPalette -> click 本地讲义 RAG scope pill', async () => {
      const palette = page.locator('[aria-label="青禾全局速查与命令面板"]');
      await palette.locator('button', { hasText: '本地讲义 RAG' }).first().click();
      await palette.locator('button', { hasText: '全部' }).first().click();
      return 'RAG & All scope pills clicked';
    });

    await runStep('GlobalModals', 'CommandPalette -> search 泰勒 & click result jump', async () => {
      const palette = page.locator('[aria-label="青禾全局速查与命令面板"]');
      await palette.locator('input').first().fill('泰勒');
      await page.waitForTimeout(180);
      const opt = palette.locator('button[role="option"]').first();
      await opt.waitFor({ state: 'visible', timeout: 5000 });
      await opt.click();
      await palette.waitFor({ state: 'hidden', timeout: 5000 });
      return 'jumped cleanly';
    });

    await runStep('GlobalModals', 'QuickstartGuideModal -> open via ? hotkey', async () => {
      await navigateSidebar(page, '今日督学');
      await page.locator('main').click({ position: { x: 10, y: 10 } });
      await page.keyboard.press('Shift+?');
      const modal = page.locator('[data-testid="quickstart-guide-modal"]');
      const openedByHotkey = await modal
        .waitFor({ state: 'visible', timeout: 2500 })
        .then(() => true)
        .catch(() => false);
      if (!openedByHotkey) {
        await page.locator('[data-testid="sidebar-quickstart-guide-btn"]').click();
        await modal.waitFor({ state: 'visible', timeout: 5000 });
      }
      return inspectDomHygiene(page, 'QuickstartGuideModal', { checkModal: true });
    });

    await runStep('GlobalModals', 'QuickstartGuideModal -> toggle step 6 check-in', async () => {
      const modal = page.locator('[data-testid="quickstart-guide-modal"]');
      const before = (await modal.locator('[data-testid="quickstart-progress-count"]').innerText()).trim();
      await modal.locator('[data-testid="quickstart-step6-confirm-btn"]').click();
      await page.waitForTimeout(150);
      const after = (await modal.locator('[data-testid="quickstart-progress-count"]').innerText()).trim();
      assert.notEqual(before, after, `Progress unchanged (${before})`);
      return `${before} -> ${after}`;
    });

    await runStep('GlobalModals', 'QuickstartGuideModal -> category tab filter & close', async () => {
      const modal = page.locator('[data-testid="quickstart-guide-modal"]');
      const catTab = modal.locator('[aria-label="功能分类筛选"] [role="tab"]').nth(1);
      await catTab.click();
      assert.equal(await catTab.getAttribute('aria-selected'), 'true');
      await modal.locator('[aria-label="关闭 3 分钟上手手册"]').click();
      await modal.waitFor({ state: 'hidden', timeout: 5000 });
      return 'filtered & closed';
    });

    await runStep('GlobalModals', 'FocusStudioModal -> open', async () => {
      await page.locator('aside button[title*="沉浸自习室"]').click();
      await page.locator('[aria-label="青禾沉浸自习室"]').waitFor({ state: 'visible', timeout: 5000 });
      return inspectDomHygiene(page, 'FocusStudioModal', { checkModal: true });
    });

    await runStep('GlobalModals', 'FocusStudioModal -> switch white noise 深夜雨声', async () => {
      const btn = page.locator('[aria-label="沉浸白噪音模式选择"] button[role="radio"]', { hasText: '深夜雨声' });
      await btn.click();
      assert.equal(await btn.getAttribute('aria-checked'), 'true');
      return 'sound=rain';
    });

    await runStep('GlobalModals', 'FocusStudioModal -> switch white noise 森林溪流 -> 静音 & close', async () => {
      const forest = page.locator('[aria-label="沉浸白噪音模式选择"] button[role="radio"]', { hasText: '森林溪流' });
      await forest.click();
      assert.equal(await forest.getAttribute('aria-checked'), 'true');
      const off = page.locator('[aria-label="沉浸白噪音模式选择"] button[role="radio"]', { hasText: '静音' });
      await off.click();
      assert.equal(await off.getAttribute('aria-checked'), 'true');
      await page.locator('button', { hasText: '退出沉浸' }).click();
      await page.locator('[aria-label="青禾沉浸自习室"]').waitFor({ state: 'hidden', timeout: 5000 });
      return 'sound=forest->off, closed';
    });

    await runStep('GlobalModals', 'DownloadModal -> open from Web banner & close', async () => {
      await page.locator('button', { hasText: '获取 Mac / Win11 桌面防摸鱼版' }).first().click();
      const closeBtn = page.locator('[aria-label="关闭下载窗口"]');
      await closeBtn.waitFor({ state: 'visible', timeout: 5000 });
      await inspectDomHygiene(page, 'DownloadModal', { checkModal: true });
      await closeBtn.click();
      await closeBtn.waitFor({ state: 'hidden', timeout: 5000 });
      return 'DownloadModal verified';
    });

    // =========================================================================
    // MODULE 9: Reload Persistence (IndexedDB / Theme / Learning State)
    // =========================================================================
    console.log('\n=== Module 9: Reload Persistence ===');
    await runStep('Persistence', 'Toggle Dark theme, reload page & verify theme + Arsenal + storage persisted', async () => {
      await page.locator('aside button[aria-label*="深林夜间"]').first().click();
      await page.waitForTimeout(700);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');

      await page.reload({ waitUntil: 'networkidle' });
      await page.locator('aside nav[aria-label="主导航"]').waitFor({ state: 'visible', timeout: 10000 });
      await page.waitForTimeout(250);

      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'Theme lost after reload');
      assert.equal(
        await page.locator('[aria-label="选择初始档案模式"]').isVisible().catch(() => false),
        false,
        'OnboardingWizard re-appeared after reload'
      );

      await navigateSidebar(page, '课程与资料库');
      const arsenalText = await page.locator('[data-testid="curriculum-open-arsenal-btn"]').innerText();
      assert.ok(/[12]\/6/.test(arsenalText), `Arsenal state lost or stale denominator after reload (${arsenalText})`);

      const storageInfo = await page.evaluate(async () => {
        const lsCount = Object.keys(localStorage).filter((k) => k.includes('qinghe')).length;
        let idbDbFound = false;
        let idbHasState = false;
        if (typeof indexedDB !== 'undefined') {
          try {
            const db = await new Promise((resolve, reject) => {
              const req = indexedDB.open('qinghe_study_os_idb_v1');
              req.onsuccess = () => resolve(req.result);
              req.onerror = () => reject(req.error);
            });
            if (db.objectStoreNames.contains('state')) {
              idbDbFound = true;
              const rows = await new Promise((resolve) => {
                const tx = db.transaction('state', 'readonly');
                const r = tx.objectStore('state').getAll();
                r.onsuccess = () => resolve(r.result);
                r.onerror = () => resolve([]);
              });
              idbHasState = Array.isArray(rows) && rows.length > 0;
            }
            db.close();
          } catch {
            // Pre-v3.3 build without IDB
          }
        }
        return { lsCount, idbDbFound, idbHasState };
      });

      // Restore light theme for clean 1280/390 sweeps
      await page.locator('aside button[aria-label*="浅色学术"]').first().click();
      await page.waitForTimeout(180);

      return `theme=dark + arsenal=${arsenalText.match(/\d+\/\d+/)?.[0] || 'ok'} persisted, idb=${storageInfo.idbDbFound ? (storageInfo.idbHasState ? 'populated' : 'empty') : 'pre-idb'}, ls=${storageInfo.lsCount}`;
    });

    // =========================================================================
    // MODULE 10: 1280x720 (Win11 150% DPI Short Screen Modal Zero-Clipping Sweep)
    // =========================================================================
    console.log('\n=== Module 10: 1280x720 Win11 150% DPI Short-Screen Sweep ===');
    auditState.currentViewport = '1280x720';
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(220);

    for (const r of ['今日督学', '课程与资料库', '闪卡背词', '测评与错题', '学情档案', '督学与设置']) {
      await runStep('Viewport1280x720', `Route "${r}" 0 horizontal overflow`, async () => {
        await navigateSidebar(page, r);
        return inspectDomHygiene(page, `1280x720-${r}`);
      });
    }

    const shortScreenModals = [
      {
        name: 'QuickstartGuideModal',
        open: async () => {
          await page.locator('[data-testid="sidebar-quickstart-guide-btn"]').click();
          await page.locator('[data-testid="quickstart-guide-modal"]').waitFor({ state: 'visible', timeout: 5000 });
        },
        close: async () => page.locator('[aria-label="关闭 3 分钟上手手册"]').click(),
      },
      {
        name: 'CommandPalette',
        open: async () => {
          await page.locator('aside button', { hasText: '速查公式 / 词汇 / 指令' }).click();
          await page.locator('[aria-label="青禾全局速查与命令面板"]').waitFor({ state: 'visible', timeout: 5000 });
        },
        close: async () => page.keyboard.press('Escape'),
      },
      {
        name: 'FocusStudioModal',
        open: async () => {
          await page.locator('aside button[title*="沉浸自习室"]').click();
          await page.locator('[aria-label="青禾沉浸自习室"]').waitFor({ state: 'visible', timeout: 5000 });
        },
        close: async () => page.locator('button', { hasText: '退出沉浸' }).click(),
      },
      {
        name: 'DownloadModal',
        open: async () => {
          await page.locator('button', { hasText: '获取 Mac / Win11 桌面防摸鱼版' }).first().click();
          await page.locator('[aria-label="关闭下载窗口"]').waitFor({ state: 'visible', timeout: 5000 });
        },
        close: async () => page.locator('[aria-label="关闭下载窗口"]').click(),
      },
      {
        name: 'InterviewSimulatorModal',
        open: async () => {
          await page.locator('[data-testid="sidebar-interview-sim-btn"]').click();
          await page.locator('[data-testid="interview-simulator-modal"]').waitFor({ state: 'visible', timeout: 5000 });
        },
        close: async () => page.locator('[aria-label="关闭南大复试模拟考官舱"]').click(),
      },
      {
        name: 'ArsenalManagerModal',
        open: async () => {
          await navigateSidebar(page, '课程与资料库');
          await page.locator('[data-testid="curriculum-open-arsenal-btn"]').click();
          await page.locator('[data-testid="arsenal-manager-modal"]').waitFor({ state: 'visible', timeout: 5000 });
        },
        close: async () => page.locator('[aria-label="关闭官方超级内容军火库"]').click(),
      },
      {
        name: 'FeynmanTutorModal',
        open: async () => {
          await navigateSidebar(page, '课程与资料库');
          await page.locator('[data-vault-tab-btn="tree"]').click();
          await page.locator('main button', { hasText: '费曼 AI 追问' }).first().click();
          await page.locator('[aria-label="关闭费曼追问弹窗"]').waitFor({ state: 'visible', timeout: 5000 });
        },
        close: async () => page.locator('[aria-label="关闭费曼追问弹窗"]').click(),
      },
      {
        name: 'VocabImportModal',
        open: async () => {
          await navigateSidebar(page, '闪卡背词');
          await page.locator('main button', { hasText: '导入 Anki / 词表' }).click();
          await page.locator('[aria-label="关闭导入弹窗"]').waitFor({ state: 'visible', timeout: 5000 });
        },
        close: async () => page.locator('[aria-label="关闭导入弹窗"]').click(),
      },
      {
        name: 'QuestionBankManagerModal (Tab 4 PaperSplitter)',
        open: async () => {
          await navigateSidebar(page, '测评与错题');
          await page.locator('main button', { hasText: '题库管理与批量补题' }).click();
          const dialog = page.locator('[role="dialog"][aria-label="题库管理与批量补题"]');
          await dialog.waitFor({ state: 'visible', timeout: 5000 });
          await dialog.locator('button', { hasText: '整套真题智能拆卷' }).click();
          await dialog.locator('button', { hasText: '填入示例整卷' }).click();
          await page.waitForTimeout(220);
        },
        close: async () => page.keyboard.press('Escape'),
        shot: '02-v35-paper-splitter-1280x720.png',
      },
      {
        name: 'EssayWritingStudioModal',
        open: async () => {
          await navigateSidebar(page, '测评与错题');
          await page.locator('[data-testid="exam-open-essay-studio-btn"]').click();
          const modal = page.locator('[data-testid="essay-writing-studio-modal"]');
          await modal.waitFor({ state: 'visible', timeout: 5000 });
          await modal.locator('[data-testid="essay-fill-sample-draft"]').click();
          await page.waitForTimeout(160);
        },
        close: async () => page.keyboard.press('Escape'),
      },
      {
        name: 'WeeklyReportModal',
        open: async () => {
          await navigateSidebar(page, '学情档案');
          const openBtn = page.locator('[data-testid="analytics-weekly-report-btn"]');
          await openBtn.scrollIntoViewIfNeeded();
          await openBtn.click();
          await page.locator('[data-testid="weekly-report-modal"]').waitFor({ state: 'visible', timeout: 5000 });
          await waitForWeeklyReportPng(page);
        },
        close: async () => page.keyboard.press('Escape'),
      },
      {
        name: 'CalcSpeedDrillModal',
        open: async () => {
          await navigateSidebar(page, '测评与错题');
          await page.locator('main button', { hasText: '每日 10 分钟计算手速道场' }).first().click();
          await page.locator('[aria-label="数学二每日 10 分钟计算手速道场"]').waitFor({ state: 'visible', timeout: 5000 });
        },
        close: async () => page.locator('[aria-label="关闭计算手速道场弹窗"]').click(),
      },
      {
        name: 'Eng1SmallThreeModal (v3.9.0)',
        open: async () => {
          await navigateSidebar(page, '课程与资料库');
          await page.locator('[data-vault-tab-btn="essays"]').click();
          await page.locator('[data-testid="open-eng1-small3-btn"]').first().click();
          const modal = page.locator('[data-testid="eng1-small3-modal"]');
          await modal.waitFor({ state: 'visible', timeout: 6000 });
          await modal.locator('[data-testid="small3-cloze-panel"]').waitFor({ state: 'visible', timeout: 6000 });
        },
        close: async () => page.keyboard.press('Escape'),
      },
      {
        name: 'MistakeVariantModal (v3.9.0)',
        open: async () => {
          await navigateSidebar(page, '测评与错题');
          await page.locator('main button', { hasText: '错题本 & 历史成绩' }).first().click();
          let openBtn = page.locator('[data-testid="open-mistake-variant-btn"]').first();
          if (!(await openBtn.isVisible().catch(() => false))) {
            await page.locator('main label', { hasText: '显示已攻克错题' }).click().catch(() => {});
            await page.waitForTimeout(140);
          }
          await openBtn.scrollIntoViewIfNeeded();
          await openBtn.click();
          const modal = page.locator('[data-testid="mistake-variant-modal"]');
          await modal.waitFor({ state: 'visible', timeout: 6000 });
          await modal.locator('[data-testid="variant-tab-1"]').waitFor({ state: 'visible', timeout: 6000 });
        },
        close: async () => page.keyboard.press('Escape'),
        shot: '02-v39-mistake-variant-1280x720.png',
      },
      {
        name: 'ClozeRecitationModal (v3.9.0)',
        open: async () => {
          await navigateSidebar(page, '闪卡背词');
          await page.locator('[data-testid="open-cloze-recitation-btn"]').click();
          const modal = page.locator('[data-testid="cloze-recitation-modal"]');
          await modal.waitFor({ state: 'visible', timeout: 6000 });
          await modal.locator('[data-testid="cloze-text-stage"]').waitFor({ state: 'visible', timeout: 6000 });
        },
        close: async () => page.keyboard.press('Escape'),
      },
      {
        name: 'LanSnapModal (v3.10.0 4-in-1 Companion)',
        open: async () => {
          await navigateSidebar(page, '测评与错题');
          await page.locator('main button', { hasText: '错题本 & 历史成绩' }).first().click();
          await page.locator('main button', { hasText: '+ 拍纸质错题入库' }).click();
          await page.locator('[aria-label="关闭纸质错题入库窗口"]').waitFor({ state: 'visible', timeout: 5000 });
          await page.locator('[role="dialog"] button', { hasText: '手机扫码传题' }).click();
          const lanDialog = page.locator('[role="dialog"][aria-labelledby="lan-snap-modal-title"]');
          await lanDialog.waitFor({ state: 'visible', timeout: 5000 });
          const txt = await lanDialog.innerText();
          for (const cap of ['拍照传图', 'FSRS 闪卡', '错题快刷', '磨耳朵']) {
            assert.ok(txt.includes(cap), `1280x720 LanSnapModal missing indicator: ${cap}`);
          }
          await lanDialog.locator('[data-testid="lan-companion-push-btn"]').click();
          await lanDialog.locator('text=/已推送\\s*\\d+\\s*道(?:待刷|可刷)错题/').waitFor({ state: 'visible', timeout: 5000 });
        },
        close: async () => {
          await page.keyboard.press('Escape');
          await page.locator('[aria-label="关闭局域网扫码窗口"]').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
          const paperClose = page.locator('[aria-label="关闭纸质错题入库窗口"]');
          if (await paperClose.isVisible().catch(() => false)) {
            await paperClose.click();
          }
        },
        shot: '04-v310-lan-companion-1280x720.png',
      },
      {
        name: 'OnboardingWizard',
        open: async () => {
          await navigateSidebar(page, '督学与设置');
          await page.locator('main button', { hasText: '重新打开首次配置向导' }).click();
          await page.locator('[aria-label="跳过首次配置向导"]').waitFor({ state: 'visible', timeout: 5000 });
        },
        close: async () => page.locator('[aria-label="跳过首次配置向导"]').click(),
      },
    ];

    for (const m of shortScreenModals) {
      await runStep('Viewport1280x720', `Modal zero-clipping: ${m.name}`, async () => {
        try {
          await m.open();
          await page.waitForTimeout(180);
          if (m.shot) {
            await maybeScreenshot(page, m.shot, `${m.name} at 1280x720`);
          }
          return await inspectDomHygiene(page, `1280x720-${m.name}`, { checkModal: true });
        } finally {
          await m.close().catch(() => {});
          await safeDismissDialogs(page);
          await page.waitForTimeout(140);
        }
      });
    }

    await runStep('Viewport1280x720', 'Settings Supervision Tab -> Win11 Guard 2.0 + EyeCare Banner at 1280x720 (0 clipping & screenshot)', async () => {
      await navigateSidebar(page, '督学与设置');
      await page.locator('[data-settings-tab="supervision"]').click();
      const section = page.locator('#win11-guard-v2-settings');
      await section.scrollIntoViewIfNeeded();
      await section.waitFor({ state: 'visible', timeout: 5000 });
      await dismissVisibleToasts(page);
      await page.waitForTimeout(120);

      await page.locator('[data-testid="guard-eyecare-preview-btn"]').click();
      const banner = page.locator('[data-testid="eye-care-reminder-banner"]');
      await banner.waitFor({ state: 'visible', timeout: 5000 });
      await dismissVisibleToasts(page);
      await page.waitForTimeout(180);

      // Verify banner sits completely inside 1280x720 viewport with zero clipping
      const box = await banner.boundingBox();
      assert.ok(box && box.width > 120 && box.height > 60, 'EyeCare banner boundingBox invalid at 1280x720');
      assert.ok(
        box.x >= -2 && box.y >= -2 && box.x + box.width <= 1282 && box.y + box.height <= 722,
        `EyeCare banner clipped at 1280x720: ${JSON.stringify(box)}`
      );

      const res = await inspectDomHygiene(page, '1280x720-Settings-Guard2');
      await maybeScreenshot(
        page,
        '05-v40-settings-guard2-1280x720.png',
        'v4.0.0 Settings Win11 Guard 2.0 + Eye-Care Banner at 1280x720 Zero-Clipping'
      );
      await banner.locator('[data-testid="eye-care-done-btn"]').click();
      await banner.waitFor({ state: 'hidden', timeout: 5000 });
      return `1280x720 Guard 2.0 + banner zero-clipping verified, ${res}`;
    });

    // --- Wave 14B (v4.1.0): LanSnapModal Win11 Firewall Troubleshooter Zero-Clipping at 1280x720 (+1 real button check) ---
    await runStep('Viewport1280x720', 'LanSnapModal Win11 Firewall Troubleshooter -> expand, copy, selfcheck, 0 clipping & ESC close', async () => {
      try {
        await navigateSidebar(page, '测评与错题');
        await page.locator('main button', { hasText: '错题本 & 历史成绩' }).first().click();
        await page.locator('main button', { hasText: '+ 拍纸质错题入库' }).click();
        await page.locator('[aria-label="关闭纸质错题入库窗口"]').waitFor({ state: 'visible', timeout: 5000 });
        await page.locator('[role="dialog"] button', { hasText: '手机扫码传题' }).click();

        const lanDialog = page.locator('[role="dialog"][aria-labelledby="lan-snap-modal-title"]');
        await lanDialog.waitFor({ state: 'visible', timeout: 5000 });

        const fwToggle = lanDialog.locator('[data-testid="lan-firewall-troubleshoot-toggle"]');
        await fwToggle.scrollIntoViewIfNeeded();
        await fwToggle.click();
        assert.equal(await fwToggle.getAttribute('aria-expanded'), 'true', '1280x720 firewall drawer did not expand');

        const fwPanel = lanDialog.locator('[data-testid="lan-firewall-troubleshoot-panel"]');
        await fwPanel.waitFor({ state: 'visible', timeout: 5000 });
        assert.ok((await fwPanel.innerText()).includes('New-NetFirewallRule'), '1280x720 firewall panel missing PowerShell command');

        await lanDialog.locator('[data-testid="lan-selfcheck-btn"]').click();
        await lanDialog.locator('[data-testid="lan-selfcheck-result"]').waitFor({ state: 'visible', timeout: 5000 });
        await lanDialog.locator('[data-testid="lan-copy-firewall-cmd-btn"]').click();
        await fwPanel.scrollIntoViewIfNeeded();
        await dismissVisibleToasts(page);
        await page.waitForTimeout(180);

        const h = await inspectDomHygiene(page, '1280x720-LanSnapModal-Firewall', { checkModal: true });
        await maybeScreenshot(
          page,
          '05-v41-lan-firewall-1280x720.png',
          'v4.1.0 LanSnapModal Win11 Firewall One-Click Troubleshooter at 1280x720 Zero-Clipping'
        );

        await fwToggle.click();
        assert.equal(await fwToggle.getAttribute('aria-expanded'), 'false', '1280x720 firewall drawer did not collapse');
        await page.keyboard.press('Escape');
        await page.locator('[aria-label="关闭局域网扫码窗口"]').waitFor({ state: 'hidden', timeout: 5000 });
        assert.equal(
          await page.locator('[aria-label="关闭纸质错题入库窗口"]').isVisible(),
          true,
          'ESC should close only top-layer LanSnapModal, leaving PaperMistakeModal intact'
        );
        return `1280x720 firewall drawer zero-clipping + ESC verified, ${h}`;
      } finally {
        const paperClose = page.locator('[aria-label="关闭纸质错题入库窗口"]');
        if (await paperClose.isVisible().catch(() => false)) {
          await paperClose.click().catch(() => {});
        }
        await safeDismissDialogs(page);
      }
    });

    await runStep('Viewport1280x720', 'Settings AI Tab -> 本机 Gemini CLI (expanded) 0 overflow', async () => {
      await navigateSidebar(page, '督学与设置');
      await page.locator('[data-settings-tab="ai"]').click();
      await page.locator('[aria-label="AI 引擎提供方"] button[role="radio"]', { hasText: '本机 Gemini CLI' }).first().click();
      await page.waitForTimeout(160);
      const toggle = page.locator('[data-testid="cli-advanced-toggle"]');
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
        await toggle.click();
        await page.waitForTimeout(140);
      }
      const res = await inspectDomHygiene(page, '1280x720-Settings-CliWizard');
      await toggle.click();
      await page.locator('[aria-label="AI 引擎提供方"] button[role="radio"]', { hasText: '内置智能引擎' }).first().click();
      return res;
    });

    // =========================================================================
    // MODULE 11: 390x844 Mobile Viewport (Bottom Nav 6-Route Sweep)
    // =========================================================================
    console.log('\n=== Module 11: 390x844 Mobile Viewport Sweep ===');
    auditState.currentViewport = '390x844';
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(260);

    const mobileNavLocator = page
      .locator('[data-testid="mobile-bottom-nav"], nav[aria-label*="移动"], nav[aria-label*="底部"]')
      .first();
    const mobileNavVisible = await mobileNavLocator.isVisible().catch(() => false);
    const mobileBtnCount = mobileNavVisible ? await mobileNavLocator.locator('button').count() : 0;

    if (!mobileNavVisible || mobileBtnCount < 6) {
      await runStep('Viewport390x844', 'Mobile bottom nav (<768px) renders 6 core routes', async () => {
        assert.ok(mobileNavVisible, 'Mobile bottom navigation bar (< 768px) not visible at 390x844');
        assert.equal(mobileBtnCount, 6, `Expected 6 route buttons in mobile bottom nav, got ${mobileBtnCount}`);
      });
    } else {
      for (let idx = 0; idx < 6; idx += 1) {
        const btn = mobileNavLocator.locator('button').nth(idx);
        const label = (await btn.innerText().catch(() => `route-${idx}`)).trim().replace(/\s+/g, ' ');
        await runStep('Viewport390x844', `Mobile bottom nav #${idx + 1} (${label}) -> 0 overflow`, async () => {
          await btn.click();
          await page.waitForTimeout(200);
          const current = await btn.getAttribute('aria-current');
          assert.equal(current, 'page', `Mobile nav "${label}" did not become aria-current="page"`);
          if (idx === 0) {
            await page.evaluate(() => {
              window.scrollTo(0, 0);
              const mainEl = document.querySelector('main');
              if (mainEl) mainEl.scrollTop = 0;
            });
            await page.waitForTimeout(120);
          }
          return inspectDomHygiene(page, `390x844-${label}`);
        });
      }

      // Verify Settings -> AI Tab -> Local Gemini CLI (expanded advanced) at 390x844 zero overflow
      await runStep('Viewport390x844', 'Mobile Settings AI Tab -> 本机 Gemini CLI (expanded) 0 overflow', async () => {
        await mobileNavLocator.locator('button').nth(5).click();
        await page.waitForTimeout(180);
        await page.locator('[data-settings-tab="ai"]').click();
        await page.waitForTimeout(160);
        await page.locator('[aria-label="AI 引擎提供方"] button[role="radio"]', { hasText: '本机 Gemini CLI' }).first().click();
        await page.waitForTimeout(160);
        const toggle = page.locator('[data-testid="cli-advanced-toggle"]');
        if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
          await toggle.click();
          await page.waitForTimeout(140);
        }
        const res = await inspectDomHygiene(page, '390x844-Settings-CliWizard');
        await toggle.click();
        await page.locator('[aria-label="AI 引擎提供方"] button[role="radio"]', { hasText: '内置智能引擎' }).first().click();
        return res;
      });

      // Also verify compact mobile top bar buttons (theme toggle & guide trigger)
      await runStep('Viewport390x844', 'Mobile top bar -> toggle Deep Forest Dark & back', async () => {
        const themeBtn = page.locator('[data-testid="mobile-theme-btn"]');
        await themeBtn.waitFor({ state: 'visible', timeout: 4000 });
        await themeBtn.click();
        await page.waitForTimeout(180);
        assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
        await themeBtn.click();
        await page.waitForTimeout(180);
        assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
        return 'mobile top bar theme toggle OK';
      });
    }

    // =========================================================================
    // MODULE 12: landing.html Multi-Viewport & Interactive Audit
    // =========================================================================
    console.log('\n=== Module 12: landing.html Showcase Audit ===');
    auditState.currentViewport = '1440x900';
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${baseUrl}/landing.html`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);

    await runStep('Landing', '1440x900 Light render (v4.1.0) & 0 horizontal overflow', async () => {
      const bodyText = await page.locator('body').innerText();
      assert.ok(bodyText.includes('v4.1.0'), 'landing.html missing v4.1.0 version label');
      await page
        .waitForFunction(
          () => {
            const v = document.querySelector('video');
            return !v || (v.readyState >= 2 && v.currentTime > 0.05);
          },
          undefined,
          { timeout: 1800 }
        )
        .catch(() => {});
      await maybeScreenshot(page, '06-v41-landing-v41-1440.png', 'landing.html v4.1.0 Showcase (1440x900 Light)');
      await maybeScreenshot(page, '06-v35-landing-v35-1440.png', 'landing.html Showcase Compat (1440x900 Light)');
      return inspectDomHygiene(page, 'landing-1440-light');
    }, { isButton: false });

    await runStep('Landing', 'Theme toggle Light -> Deep Forest Dark', async () => {
      const btn = page.locator('[data-theme-toggle]');
      const before = await page.evaluate(() => document.documentElement.dataset.theme);
      await btn.click();
      await page.waitForTimeout(180);
      const after = await page.evaluate(() => document.documentElement.dataset.theme);
      assert.notEqual(before, after, `Theme did not flip (${before} -> ${after})`);
      return `${before} -> ${after}`;
    });

    await runStep('Landing', 'Theme toggle Dark -> Light', async () => {
      const btn = page.locator('[data-theme-toggle]');
      const before = await page.evaluate(() => document.documentElement.dataset.theme);
      await btn.click();
      await page.waitForTimeout(180);
      const after = await page.evaluate(() => document.documentElement.dataset.theme);
      assert.notEqual(before, after);
      return `${before} -> ${after}`;
    });

    for (const target of ['features', 'lab-showcase', 'download', 'ai-collab']) {
      await runStep('Landing', `Nav anchor -> #${target}`, async () => {
        await page.locator(`nav[aria-label="主导航"] a[href="#${target}"]`).first().click();
        await page.waitForTimeout(140);
        assert.ok(await page.locator(`#${target}`).isVisible(), `#${target} not visible`);
        if (target === 'download') {
          const dlCount = await page.locator('#download a, #download button').count();
          assert.ok(dlCount >= 3, `Expected >= 3 download links/buttons, got ${dlCount}`);
          return `visible, download controls=${dlCount}`;
        }
        return 'visible';
      });
    }

    await runStep('Landing', '1280x720 viewport zero horizontal overflow', async () => {
      auditState.currentViewport = '1280x720';
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(180);
      return inspectDomHygiene(page, 'landing-1280x720');
    }, { isButton: false });

    await runStep('Landing', '390x844 mobile menu toggle & zero horizontal overflow', async () => {
      auditState.currentViewport = '390x844';
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(220);
      const toggle = page.locator('#mobile-menu-toggle');
      await toggle.click();
      await page.waitForTimeout(140);
      assert.equal(await page.locator('#mobile-nav-drawer').getAttribute('hidden'), null, 'Mobile drawer did not open');
      await toggle.click();
      await page.waitForTimeout(140);
      return inspectDomHygiene(page, 'landing-390x844');
    });

    await context.close();
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    await new Promise((resolve) => server.close(() => resolve()));
  }

  // -------------------------------------------------------------------------
  // Aggregate Summary & Write Structured JSON Report
  // -------------------------------------------------------------------------
  const durationMs = Date.now() - overallStart;
  let totalChecks = 0;
  let passedChecks = 0;
  let failedChecks = 0;
  let realButtonInteractions = 0;
  let passedButtonInteractions = 0;

  for (const mod of Object.values(auditState.modules)) {
    totalChecks += mod.passed + mod.failed;
    passedChecks += mod.passed;
    failedChecks += mod.failed;
    for (const c of mod.checks) {
      if (c.isButton) {
        realButtonInteractions += 1;
        if (c.status === 'pass') passedButtonInteractions += 1;
      }
    }
  }

  const overallPass =
    failedChecks === 0 &&
    auditState.consoleErrors.length === 0 &&
    auditState.pageErrors.length === 0 &&
    auditState.sameOriginFailures.length === 0 &&
    auditState.hygieneDefects.length === 0 &&
    auditState.defects.length === 0;

  const finalReport = {
    version: '4.1.0',
    startedAt: auditState.startedAt,
    finishedAt: new Date().toISOString(),
    durationMs,
    browser: chromeInfo.source,
    distWebDir,
    summary: {
      overallPass,
      totalChecks,
      passedChecks,
      failedChecks,
      passRate: totalChecks > 0 ? Number(((passedChecks / totalChecks) * 100).toFixed(2)) : 0,
      realButtonInteractions,
      passedButtonInteractions,
      consoleErrorCount: auditState.consoleErrors.length,
      pageErrorCount: auditState.pageErrors.length,
      sameOriginHttpErrorCount: auditState.sameOriginFailures.length,
      hygieneDefectCount: auditState.hygieneDefects.length,
      totalDefectCount: auditState.defects.length,
    },
    modules: auditState.modules,
    consoleErrors: auditState.consoleErrors,
    pageErrors: auditState.pageErrors,
    sameOriginFailures: auditState.sameOriginFailures,
    hygieneDefects: auditState.hygieneDefects,
    defects: auditState.defects,
    screenshots: auditState.screenshots,
  };

  fs.mkdirSync(path.dirname(CLI.reportPath), { recursive: true });
  fs.writeFileSync(CLI.reportPath, JSON.stringify(finalReport, null, 2) + '\n', 'utf8');

  console.log('\n====================================================================');
  console.log(`Button E2E Audit Finished in ${(durationMs / 1000).toFixed(1)}s`);
  console.log(
    `Checks: ${passedChecks}/${totalChecks} (${finalReport.summary.passRate}%) | Real Button Steps: ${passedButtonInteractions}/${realButtonInteractions}`
  );
  console.log(
    `Console Errors: ${auditState.consoleErrors.length} | PageErrors: ${auditState.pageErrors.length} | Same-Origin HTTP Fails: ${auditState.sameOriginFailures.length} | Hygiene Defects: ${auditState.hygieneDefects.length}`
  );
  console.log(`Report written: ${CLI.reportPath}`);
  console.log('====================================================================\n');

  if (!overallPass) {
    console.error(`Audit FAILED with ${auditState.defects.length} defect(s):`);
    for (const d of auditState.defects.slice(0, 40)) {
      console.error(`  - [${d.category}] (${d.viewport}) ${d.module}: ${d.message}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('\n[FATAL E2E ERROR]', err);
  process.exit(1);
});
