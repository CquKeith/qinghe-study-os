#!/usr/bin/env node
/**
 * Automated v3.1.0 Verification Suite:
 * 1. Live `BrowserBridgeManager` (`127.0.0.1` loopback) HTTP & Security Test:
 *    - Strictly binds `127.0.0.1` (NEVER `0.0.0.0`), persists 32-hex crypto token
 *    - `GET /api/health` -> 200 `{ ok: true, app: 'QingHe StudyOS', version }`
 *    - CORS rejects non-extension Origin (`https://evil.example.com` -> 403), allows `chrome-extension://` & `edge-extension://`
 *    - Missing / wrong `X-QingHe-Token` on `/api/focus-state` & `/api/capture-note` -> 401
 *    - Valid token `GET /api/focus-state` -> 200 with live synced focus state & whitelist/blacklist
 *    - Valid token `POST /api/capture-note` with Bilibili `?t=842` timestamp + real PNG dataUrl fires `onNoteCaptured` callback -> 200 (invalid magic bytes -> 400)
 *    - `regenerateToken()` rotates token cleanly; `stop()` closes port cleanly (`ECONNREFUSED`)
 * 2. Chrome / Edge Manifest V3 Companion Extension Validation & Zip Packaging:
 *    - Validates `browser-extension/manifest.json` (MV3, permissions, host_permissions `http://127.0.0.1/*`, icons PNG magic headers, JS syntax via `node --check`, zero emojis)
 *    - Packages `browser-extension/` into `release/QingHe-StudyOS-browser-extension-v3.1.0.zip` and verifies archive magic & contents
 * 3. Pure Offline Bilingual BM25 Local Study RAG (`src/services/localRag.ts`):
 *    - Paragraph/page chunking (`--- 第 X 页 ---` & Markdown headings), `[fileName · P.X]` / `[fileName · §Section]` citations
 *    - CJK + English stemmed BM25 top-1 ranking accuracy
 *    - Quota-safe `localStorage` save/load round-trip (`getRagIndexStats`) & `formatRagContextForPrompt`
 * 4. Lazy Arsenal Chunk Isolation, Storage Hydration, CI Release Zip & Evergreen `>= 3.1.0` Hygiene:
 *    - `vite.config.ts` isolates all 5 `arsenal-*` chunks + `vendor-three`
 *    - `dist-web/assets/` (and `dist/assets/` when built) emit all 5 lazy `arsenal-*` chunks with ZERO eager `<script>`/`<link>` preload in `index.html` and zero eager payload in main entry bundle
 *    - `installedArsenalPacks` defaults cleanly (`[]`, formal zero-start preserved) and survives `migrateAndHydrateState`
 *    - `.github/workflows/release-all.yml` packages `QingHe-StudyOS-browser-extension-${TAG}.zip` into `release-artifacts/`
 *    - `package.json`, `package-lock.json`, `updateChecker.ts`, and `browser-extension/manifest.json` align on semver `>= 3.1.0` with 0 `byted.org` URLs
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

// Valid 1x1 emerald PNG for live screenshot capture verification
const TINY_VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TINY_VALID_PNG_DATA_URL = `data:image/png;base64,${TINY_VALID_PNG_BASE64}`;

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

function installLightBrowserGlobals() {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.localStorage = mockStorage;
  globalThis.sessionStorage = mockStorage;
  globalThis.BroadcastChannel = undefined;
  globalThis.window = {
    localStorage: mockStorage,
    sessionStorage: mockStorage,
    addEventListener: () => {},
    removeEventListener: () => {},
    location: { hash: '', href: 'http://localhost/' },
  };
  globalThis.document = {
    compatMode: 'CSS1Compat',
    visibilityState: 'visible',
    title: '青禾学律 · QingHe StudyOS',
    addEventListener: () => {},
    removeEventListener: () => {},
    documentElement: { dataset: { theme: 'light' } },
  };
}

async function loadBundledModules() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-v31-test-'));
  const entryPath = path.join(tmpDir, 'entry.ts');
  const outPath = path.join(tmpDir, 'bundle.mjs');

  const bridgeImport = JSON.stringify(path.join(projectRoot, 'electron/browserBridge.ts'));
  const ragImport = JSON.stringify(path.join(projectRoot, 'src/services/localRag.ts'));
  const seedImport = JSON.stringify(path.join(projectRoot, 'src/data/seedData.ts'));
  const storageImport = JSON.stringify(path.join(projectRoot, 'src/services/storage.ts'));
  const updaterImport = JSON.stringify(path.join(projectRoot, 'src/services/updateChecker.ts'));

  fs.writeFileSync(
    entryPath,
    [
      `export * as browserBridge from ${bridgeImport};`,
      `export * as localRag from ${ragImport};`,
      `export * as seed from ${seedImport};`,
      `export * as storage from ${storageImport};`,
      `export * as updater from ${updaterImport};`,
    ].join('\n') + '\n',
    'utf8'
  );

  try {
    await esbuild.build({
      entryPoints: [entryPath],
      outfile: outPath,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      logLevel: 'silent',
    });

    const mod = await import(pathToFileURL(outPath).href);
    return {
      ...mod,
      cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
    };
  } catch (err) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    throw err;
  }
}

function createExtensionZip(extDirName, outZipPath) {
  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  if (fs.existsSync(outZipPath)) {
    fs.unlinkSync(outZipPath);
  }

  // Prefer native `zip` CLI on macOS/Linux; fall back to Python `zipfile` on Windows/minimal envs
  try {
    execFileSync(
      'zip',
      ['-rq', outZipPath, extDirName, '-x', '*.DS_Store', '*__MACOSX*'],
      { cwd: projectRoot, stdio: 'pipe' }
    );
    return;
  } catch {
    // Fallback to python3 zipfile
  }

  const pyScript = `
import os, sys, zipfile
root_dir, ext_dir, out_zip = sys.argv[1], sys.argv[2], sys.argv[3]
src_abs = os.path.join(root_dir, ext_dir)
with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED) as zf:
    for dirpath, _, filenames in os.walk(src_abs):
        for fname in sorted(filenames):
            if fname == '.DS_Store':
                continue
            full = os.path.join(dirpath, fname)
            arc = os.path.relpath(full, root_dir).replace(os.sep, '/')
            zf.write(full, arc)
`;
  execFileSync('python3', ['-c', pyScript, projectRoot, extDirName, outZipPath], {
    stdio: 'pipe',
  });
}

function listZipEntries(zipPath) {
  try {
    const out = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    const out = execFileSync(
      'python3',
      ['-c', 'import sys, zipfile; z=zipfile.ZipFile(sys.argv[1]); print("\\n".join(z.namelist()))', zipPath],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
    return out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

let passed = 0;
async function runTest(name, fn) {
  await fn();
  passed += 1;
  console.log(`[PASS] ${name}`);
}

installLightBrowserGlobals();
const loaded = await loadBundledModules();

try {
  const { browserBridge, localRag, seed, storage, updater } = loaded;

  // -------------------------------------------------------------------------
  // Test 1: Live BrowserBridgeManager Loopback (127.0.0.1) HTTP & Security Test
  // -------------------------------------------------------------------------
  await runTest(
    '1. Live BrowserBridgeManager (127.0.0.1 loopback): /api/health 200, CORS guard, 401 auth, /api/focus-state 200, /api/capture-note Bilibili callback + stop()',
    async () => {
      const tmpTokenDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-bridge-token-'));
      const tokenFilePath = path.join(tmpTokenDir, 'browser-bridge-token.json');
      const capturedEvents = [];
      const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));

      const manager = new browserBridge.BrowserBridgeManager({
        preferredPort: 0,
        tokenFilePath,
        appVersion: pkg.version,
        onNoteCaptured: (payload) => {
          capturedEvents.push(payload);
        },
      });

      try {
        const status = await manager.start();
        assert.equal(status.running, true, 'BrowserBridgeManager must report running=true');
        assert.ok(status.port > 0, `Expected bound loopback port > 0, got ${status.port}`);
        assert.equal(
          status.baseUrl,
          `http://127.0.0.1:${status.port}`,
          `BrowserBridgeManager must bind strictly to 127.0.0.1 (got ${status.baseUrl})`
        );
        assert.match(status.token, /^[a-f0-9]{32}$/, 'Token must be 32 lowercase hex chars');
        assert.equal(manager.hasTokenFileOnDisk(), true, 'Token file must persist to disk');

        // 1A. GET /api/health -> 200
        const healthRes = await fetch(`${status.baseUrl}/api/health`);
        assert.equal(healthRes.status, 200, 'GET /api/health must return 200');
        const healthBody = await healthRes.json();
        assert.equal(healthBody.ok, true);
        assert.equal(healthBody.app, 'QingHe StudyOS');
        assert.equal(healthBody.version, pkg.version);

        // 1B. CORS rejection for non-extension origin + allowance for chrome-extension:// & edge-extension://
        const evilCorsRes = await fetch(`${status.baseUrl}/api/health`, {
          headers: { Origin: 'https://evil.example.com' },
        });
        assert.equal(evilCorsRes.status, 403, 'Non-extension Origin must be rejected with 403');

        const chromeOrigin = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
        const chromeCorsRes = await fetch(`${status.baseUrl}/api/health`, {
          headers: { Origin: chromeOrigin },
        });
        assert.equal(chromeCorsRes.status, 200, 'chrome-extension:// origin must be allowed');
        assert.equal(chromeCorsRes.headers.get('access-control-allow-origin'), chromeOrigin);

        const edgeOrigin = 'edge-extension://zyxwvutsrqponmlkzyxwvutsrqponmlk';
        const edgePreflightRes = await fetch(`${status.baseUrl}/api/capture-note`, {
          method: 'OPTIONS',
          headers: { Origin: edgeOrigin },
        });
        assert.equal(edgePreflightRes.status, 204, 'OPTIONS preflight for edge-extension:// must return 204');
        assert.equal(edgePreflightRes.headers.get('access-control-allow-origin'), edgeOrigin);

        // 1C. Missing & wrong X-QingHe-Token -> 401
        const noTokenFocus = await fetch(`${status.baseUrl}/api/focus-state`);
        assert.equal(noTokenFocus.status, 401, 'Missing token on /api/focus-state must return 401');

        const wrongTokenFocus = await fetch(`${status.baseUrl}/api/focus-state`, {
          headers: { 'X-QingHe-Token': '0'.repeat(32) },
        });
        assert.equal(wrongTokenFocus.status, 401, 'Wrong token on /api/focus-state must return 401');

        const noTokenCapture = await fetch(`${status.baseUrl}/api/capture-note`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Unauthorized capture', noteText: 'Should reject' }),
        });
        assert.equal(noTokenCapture.status, 401, 'Missing token on /api/capture-note must return 401');

        // 1D. Sync focus state & read with valid token -> 200
        const syncRes = manager.syncFocusState({
          active: true,
          remainingSeconds: 1845,
          taskTitle: '数学二极坐标二重积分强化',
          blacklistDomains: ['bilibili.com', 'douyin.com'],
          studyTitleWhitelist: ['高数', '武忠祥', '生物化学'],
        });
        assert.equal(syncRes.ok, true);

        const validFocusRes = await fetch(`${status.baseUrl}/api/focus-state`, {
          headers: {
            Origin: chromeOrigin,
            'X-QingHe-Token': status.token,
            'X-QingHe-Client-Id': 'ext-test-client-1',
          },
        });
        assert.equal(validFocusRes.status, 200, 'Valid token /api/focus-state must return 200');
        const focusBody = await validFocusRes.json();
        assert.equal(focusBody.ok, true);
        assert.equal(focusBody.active, true);
        assert.equal(focusBody.remainingSeconds, 1845);
        assert.equal(focusBody.taskTitle, '数学二极坐标二重积分强化');
        assert.deepEqual(focusBody.blacklistDomains, ['bilibili.com', 'douyin.com']);
        assert.deepEqual(focusBody.studyTitleWhitelist, ['高数', '武忠祥', '生物化学']);

        // 1E. Invalid image magic bytes -> 400
        const badImageRes = await fetch(`${status.baseUrl}/api/capture-note`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-QingHe-Token': status.token,
          },
          body: JSON.stringify({
            title: 'Fake PNG test',
            sourceUrl: 'https://www.bilibili.com/video/BV1xx411c7mD?t=842',
            noteText: 'Invalid magic bytes',
            screenshotDataUrl: `data:image/png;base64,${Buffer.from('NOT_A_PNG_FILE').toString('base64')}`,
          }),
        });
        assert.equal(badImageRes.status, 400, 'Fake PNG magic bytes must be rejected with 400');

        // 1F. Valid /api/capture-note with Bilibili timestamp + valid PNG fires callback -> 200
        const captureRes = await fetch(`${status.baseUrl}/api/capture-note`, {
          method: 'POST',
          headers: {
            Origin: chromeOrigin,
            'Content-Type': 'application/json',
            'X-QingHe-Token': status.token,
          },
          body: JSON.stringify({
            title: '武忠祥高数强化 · 二重积分对称性与极坐标',
            sourceUrl: 'https://www.bilibili.com/video/BV1xx411c7mD?t=842',
            videoTimestampSec: 842,
            courseId: 'course-math2',
            nodeId: 'node-m2-8',
            noteText: '极坐标面积微元务必乘雅可比因子 r，积分限按射线穿入穿出确定。',
            screenshotDataUrl: TINY_VALID_PNG_DATA_URL,
          }),
        });
        assert.equal(captureRes.status, 200, 'Valid /api/capture-note must return 200');
        const captureBody = await captureRes.json();
        assert.equal(captureBody.ok, true);
        assert.ok(typeof captureBody.id === 'string' && captureBody.id.startsWith('bn-'));
        assert.equal(capturedEvents.length, 1, 'onNoteCaptured callback must fire once');
        assert.equal(capturedEvents[0].videoTimestampSec, 842);
        assert.equal(capturedEvents[0].videoTimestampLabel, '14:02');
        assert.equal(capturedEvents[0].sourceUrl, 'https://www.bilibili.com/video/BV1xx411c7mD?t=842');
        assert.equal(capturedEvents[0].screenshotDataUrl, TINY_VALID_PNG_DATA_URL);
        assert.equal(manager.getStatus().capturedNotesCount, 1);
        assert.ok(manager.getStatus().connectedExtensions >= 1);

        // 1G. Token rotation invalidates previous token and authorizes new token
        const oldToken = status.token;
        const rotated = await manager.regenerateToken();
        assert.notEqual(rotated.token, oldToken, 'regenerateToken must issue a fresh token');
        const oldTokenRes = await fetch(`${status.baseUrl}/api/focus-state`, {
          headers: { 'X-QingHe-Token': oldToken },
        });
        assert.equal(oldTokenRes.status, 401, 'Old token must return 401 after rotation');
        const newTokenRes = await fetch(`${status.baseUrl}/api/focus-state`, {
          headers: { 'X-QingHe-Token': rotated.token },
        });
        assert.equal(newTokenRes.status, 200, 'New token must return 200 after rotation');

        // 1H. Clean stop() releases port cleanly
        const stopRes = await manager.stop();
        assert.equal(stopRes.ok, true);
        assert.equal(manager.getStatus().running, false);
        assert.equal(manager.getStatus().port, 0);

        let fetchFailedAfterStop = false;
        try {
          await fetch(`${status.baseUrl}/api/health`);
        } catch {
          fetchFailedAfterStop = true;
        }
        assert.equal(fetchFailedAfterStop, true, 'Loopback HTTP server must refuse connections after stop()');
      } finally {
        await manager.stop();
        fs.rmSync(tmpTokenDir, { recursive: true, force: true });
      }
    }
  );

  // -------------------------------------------------------------------------
  // Test 2: browser-extension/manifest.json MV3 Validation & Zip Packaging
  // -------------------------------------------------------------------------
  await runTest(
    '2. Chrome/Edge MV3 companion extension validation + release/QingHe-StudyOS-browser-extension-v3.1.0.zip packaging',
    () => {
      const extDir = path.join(projectRoot, 'browser-extension');
      const manifestPath = path.join(extDir, 'manifest.json');
      assert.ok(fs.existsSync(manifestPath), 'Missing browser-extension/manifest.json');

      const manifestText = fs.readFileSync(manifestPath, 'utf8');
      assert.ok(!EMOJI_RE.test(manifestText), 'manifest.json must contain 0 emojis');
      const manifest = JSON.parse(manifestText);
      const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));

      assert.equal(manifest.manifest_version, 3, 'Extension must use Manifest V3');
      assert.equal(manifest.version, pkg.version, `Extension version (${manifest.version}) must match package.json (${pkg.version})`);
      assert.ok(Array.isArray(manifest.permissions) && manifest.permissions.includes('storage'), 'MV3 permissions must include storage');
      assert.ok(manifest.permissions.includes('tabs') && manifest.permissions.includes('activeTab'), 'MV3 permissions must include tabs & activeTab');
      assert.ok(
        Array.isArray(manifest.host_permissions) && manifest.host_permissions.includes('http://127.0.0.1/*'),
        'MV3 host_permissions must include http://127.0.0.1/*'
      );
      assert.equal(manifest.background?.service_worker, 'background.js');
      assert.equal(manifest.action?.default_popup, 'popup.html');

      const requiredFiles = [
        'manifest.json',
        'background.js',
        'content.js',
        'popup.html',
        'popup.js',
        'popup.css',
        'blocked.html',
        'blocked.js',
        'README.md',
        'icons/icon16.png',
        'icons/icon48.png',
        'icons/icon128.png',
      ];
      for (const rel of requiredFiles) {
        const full = path.join(extDir, rel);
        assert.ok(fs.existsSync(full), `Missing browser-extension/${rel}`);
        if (rel.endsWith('.js')) {
          execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
        } else if (rel.endsWith('.png')) {
          const buf = fs.readFileSync(full);
          assert.ok(buf.length > 50, `Icon ${rel} unexpectedly tiny`);
          assert.equal(buf.readUInt32BE(0), 0x89504e47, `Icon ${rel} missing PNG signature`);
        } else if (rel.endsWith('.html') || rel.endsWith('.css')) {
          const txt = fs.readFileSync(full, 'utf8');
          assert.ok(!EMOJI_RE.test(txt), `browser-extension/${rel} must contain 0 emojis`);
        }
      }

      // Package into release/QingHe-StudyOS-browser-extension-v<version>.zip (v3.1.0)
      const outZipName = `QingHe-StudyOS-browser-extension-v${pkg.version}.zip`;
      const outZipPath = path.join(projectRoot, 'release', outZipName);
      createExtensionZip('browser-extension', outZipPath);

      assert.ok(fs.existsSync(outZipPath), `Expected extension zip at ${outZipPath}`);
      const zipStat = fs.statSync(outZipPath);
      assert.ok(zipStat.size > 4_000, `Extension zip unexpectedly small (${zipStat.size} bytes)`);
      const zipHead = Buffer.alloc(4);
      const fd = fs.openSync(outZipPath, 'r');
      try {
        fs.readSync(fd, zipHead, 0, 4, 0);
      } finally {
        fs.closeSync(fd);
      }
      assert.equal(zipHead.readUInt32BE(0), 0x504b0304, 'Extension zip missing PKZIP magic header');

      const entries = listZipEntries(outZipPath);
      for (const rel of requiredFiles) {
        assert.ok(
          entries.includes(`browser-extension/${rel}`),
          `Extension zip missing browser-extension/${rel} (found: ${entries.slice(0, 12).join(', ')})`
        );
      }
    }
  );

  // -------------------------------------------------------------------------
  // Test 3: localRag.ts Pure Offline CJK + English BM25 Indexing & Citations
  // -------------------------------------------------------------------------
  await runTest(
    '3. localRag.ts pure offline bilingual (CJK + English) BM25 chunking, citation ranking, persistence & prompt formatting',
    () => {
      const sampleDocs = [
        {
          fileName: '高数强化讲义.pdf',
          relativePath: 'math2/高数强化讲义.pdf',
          text: [
            '--- 第 41 页 ---',
            '第三讲 中值定理与泰勒展开。利用带佩亚诺余项的泰勒公式处理 0/0 型极限时，需先按分母阶数展开至同阶，常见展开包含 $\\sin x = x - \\frac{x^3}{6} + o(x^3)$、$\\tan x = x + \\frac{x^3}{3} + o(x^3)$ 与 $\\ln(1+x) = x - \\frac{x^2}{2} + \\frac{x^3}{3} + o(x^3)$。对于拉格朗日中值定理与柯西中值定理证明题，优先构造辅助函数并检验区间端点连续性与开区间可导性，考场中切忌直接对加减项局部替换等价无穷小，务必确认系数相消后是否需要继续展开高阶项。',
            '--- 第 42 页 ---',
            '第八讲 极坐标二重积分与对称性。当积分区域为圆域、扇形或偏心圆环时，令 $x = r\\cos\\theta, y = r\\sin\\theta$，面积微元必须乘雅可比行列式 $d\\sigma = r\\,dr\\,d\\theta$，先积 $r$ 后积 $\\theta$。确定极径上下限时从原点沿极角射线穿入穿出；若被积函数满足奇偶对称性或关于 $y = x$ 的轮换对称性，可大幅化简计算量并显著降低考场算错概率。',
          ].join('\n\n'),
        },
        {
          fileName: '南大生化核心笔记.md',
          relativePath: 'bio/南大生化核心笔记.md',
          text: [
            '## 氧化磷酸化与 ATP 合酶偶联',
            '线粒体内膜呼吸链复合物 I、III、IV 传递电子并跨膜泵出质子 $H^+$ 建立跨膜质子动力势 $\\Delta p$（由跨膜电位 $\\Delta\\psi$ 与 $\\Delta\\text{pH}$ 共同组成）。寡霉素 Oligomycin 特异性阻断 $F_0$ 质子通道使电子传递耗氧与 ATP 合成同时骤降；解偶联剂 2,4-DNP 破坏质子梯度导致耗氧飙升、产热剧增但 ATP 合成骤降；氰化物与一氧化碳阻断复合物 IV 细胞色素 c 氧化酶。',
            '## 酶动力学抑制类型',
            '竞争性抑制剂与底物结构类似并可逆竞争酶活性中心，提高底物浓度可消除抑制，使表观 $K_m$ 增大而 $V_{max}$ 保持不变，Lineweaver-Burk 双倒数直线交于纵轴；非竞争性抑制剂结合活性中心以外变构位点，降低有效催化酶量使 $V_{max}$ 下降而 $K_m$ 不变，双倒数直线交于横轴；反竞争性抑制仅结合 $ES$ 复合物使 $K_m$ 与 $V_{max}$ 按同比例下降。',
          ].join('\n\n'),
        },
        {
          fileName: 'Nature_Epigenetics_Review.md',
          relativePath: 'eng1/Nature_Epigenetics_Review.md',
          text: [
            '## Epigenetic Inheritance and Crop Priming',
            'Recent agronomic experiments demonstrate that transgenerational epigenetic priming in crops relies on DNA methylation remodeling and histone H3K27me3 reprogramming under prolonged drought stress. Whole-genome bisulfite sequencing distinguishes stably methylated cytosines from transient chromatin accessibility shifts across successive seed generations.',
          ].join('\n\n'),
        },
      ];

      // 3A. Chunking & Index Build
      const index = localRag.buildLocalRagIndex(sampleDocs);
      const stats = localRag.getRagIndexStats(index);
      assert.equal(stats.totalFiles, 3, 'Expected 3 unique indexed files');
      assert.ok(stats.totalChunks >= 4, `Expected >= 4 chunks across 3 docs, got ${stats.totalChunks}`);
      assert.ok(typeof stats.lastIndexedAt === 'string' && stats.lastIndexedAt.length > 10);

      // 3B. Page-marker CJK query ranks Math II P.42 #1
      const mathHits = localRag.searchLocalRagIndex(index, '极坐标 二重积分 雅可比', 3);
      assert.ok(mathHits.length >= 1, 'Math II BM25 query must return >= 1 hit');
      assert.equal(mathHits[0].citation, '[高数强化讲义.pdf · P.42]', `Expected P.42 citation first, got ${mathHits[0].citation}`);
      assert.ok(mathHits[0].score > 0);

      // 3C. Bilingual CJK+English Bio query ranks OxPhos section #1
      const bioHits = localRag.searchLocalRagIndex(index, '氧化磷酸化 Oligomycin 质子梯度', 3);
      assert.ok(bioHits.length >= 1, 'NJU Bio BM25 query must return >= 1 hit');
      assert.equal(
        bioHits[0].citation,
        '[南大生化核心笔记.md · §氧化磷酸化与 ATP 合酶偶联]',
        `Expected OxPhos section citation first, got ${bioHits[0].citation}`
      );

      // 3D. English stemmed query (`methylating` -> `methylate` / `epigenetics` -> `epigenetic`) ranks Nature review #1
      const engHits = localRag.searchLocalRagIndex(index, 'epigenetic methylation drought crops', 3);
      assert.ok(engHits.length >= 1, 'English BM25 query must return >= 1 hit');
      assert.equal(engHits[0].chunk.fileName, 'Nature_Epigenetics_Review.md');
      assert.ok(engHits[0].citation.includes('Nature_Epigenetics_Review.md'));

      // 3E. Quota-safe localStorage round-trip persistence
      const saved = localRag.saveLocalRagIndex(index);
      assert.equal(saved.ok, true, 'saveLocalRagIndex must succeed');
      assert.equal(saved.storedChunks, stats.totalChunks);

      const reloaded = localRag.loadLocalRagIndex();
      const reloadedStats = localRag.getRagIndexStats(reloaded);
      assert.equal(reloadedStats.totalFiles, 3);
      assert.equal(reloadedStats.totalChunks, stats.totalChunks);
      const reloadedHits = localRag.searchLocalRagIndex(reloaded, '极坐标 二重积分', 2);
      assert.equal(reloadedHits[0]?.citation, '[高数强化讲义.pdf · P.42]');

      // 3F. Prompt context formatting retains citation tags & balanced inline `$`
      const promptCtx = localRag.formatRagContextForPrompt([mathHits[0], bioHits[0]], 1600);
      assert.ok(promptCtx.includes('[高数强化讲义.pdf · P.42]'), 'Prompt context must include Math II P.42 citation');
      assert.ok(promptCtx.includes('[南大生化核心笔记.md · §氧化磷酸化与 ATP 合酶偶联]'), 'Prompt context must include Bio citation');
      localRag.clearLocalRagIndex();
    }
  );

  // -------------------------------------------------------------------------
  // Test 4: Lazy Arsenal Chunk Isolation, Hydration, CI Release & >= 3.1.0 Hygiene
  // -------------------------------------------------------------------------
  await runTest(
    '4. Lazy Arsenal chunk isolation in dist-web/assets/, installedArsenalPacks hydration, CI extension zip & semver >= 3.1.0 alignment',
    () => {
      // 4A. vite.config.ts isolates vendor-three + all 5 arsenal lazy chunks
      const viteCfg = fs.readFileSync(path.join(projectRoot, 'vite.config.ts'), 'utf8');
      for (const expectedChunk of [
        'vendor-three',
        'arsenal-eng1-vocab',
        'arsenal-eng1-readings',
        'arsenal-math2-mother',
        'arsenal-nju-bio-cards',
        'arsenal-nju-bio-exp',
      ]) {
        assert.ok(
          viteCfg.includes(expectedChunk),
          `vite.config.ts manualChunks must isolate "${expectedChunk}"`
        );
      }

      // 4B. Verify isolated lazy chunks in built dist-web/assets/ (and dist/assets/ if built)
      const builtDirs = ['dist-web', 'dist'].filter((d) =>
        fs.existsSync(path.join(projectRoot, d, 'assets'))
      );
      assert.ok(builtDirs.includes('dist-web'), 'dist-web/assets/ must exist to verify lazy Arsenal chunk isolation');

      for (const outDirName of builtDirs) {
        const assetsDir = path.join(projectRoot, outDirName, 'assets');
        const htmlPath = path.join(projectRoot, outDirName, 'index.html');
        const assetFiles = fs.readdirSync(assetsDir);

        const requiredLazyPrefixes = [
          'vendor-three-',
          'arsenal-eng1-vocab-',
          'arsenal-eng1-readings-',
          'arsenal-math2-mother-',
          'arsenal-nju-bio-cards-',
          'arsenal-nju-bio-exp-',
        ];
        for (const prefix of requiredLazyPrefixes) {
          const matched = assetFiles.find((f) => f.startsWith(prefix) && f.endsWith('.js'));
          assert.ok(matched, `${outDirName}/assets/ missing isolated lazy chunk "${prefix}*.js"`);
        }

        const indexHtml = fs.readFileSync(htmlPath, 'utf8');
        for (const prefix of requiredLazyPrefixes) {
          assert.ok(
            !indexHtml.includes(prefix),
            `${outDirName}/index.html must NOT eagerly load or preload lazy chunk "${prefix}"`
          );
        }

        // Main entry chunk must NOT statically inline the 1,200-word vocab or 500 bio flashcard datasets
        const entryJs = assetFiles.find((f) => /^index-[a-zA-Z0-9_-]+\.js$/.test(f));
        assert.ok(entryJs, `${outDirName}/assets/ missing main entry index-*.js`);
        const entryContent = fs.readFileSync(path.join(assetsDir, entryJs), 'utf8');
        assert.ok(
          !entryContent.includes('ars-eng1-v1200') && !entryContent.includes('fc-ars-bio-500'),
          `${outDirName}/assets/${entryJs} must NOT eagerly inline Arsenal datasets`
        );
      }

      // 4C. Storage hydration & P0 formal zero-start preservation for installedArsenalPacks
      const formal = seed.createFreshFormalStudyState();
      assert.deepEqual(formal.installedArsenalPacks || [], [], 'Fresh formal state must have empty installedArsenalPacks');
      assert.equal(formal.studentProfile.streakDays, 0);
      assert.equal(formal.mistakes.length, 0);

      const hydrated = storage.migrateAndHydrateState({
        ...formal,
        installedArsenalPacks: ['eng1_vocab_1200', 'nju_bio_exp_20', 'eng1_vocab_1200'],
      });
      assert.deepEqual(
        hydrated.installedArsenalPacks,
        ['eng1_vocab_1200', 'nju_bio_exp_20'],
        'migrateAndHydrateState must preserve and deduplicate installedArsenalPacks'
      );

      // 4D. CI workflow packages browser-extension zip into release-artifacts/ before SHA256SUMS.txt
      const workflowText = fs.readFileSync(
        path.join(projectRoot, '.github', 'workflows', 'release-all.yml'),
        'utf8'
      );
      const extZipIdx = workflowText.indexOf('QingHe-StudyOS-browser-extension-${TAG}.zip');
      const shaIdx = workflowText.indexOf('sha256sum "${FILES[@]}" > SHA256SUMS.txt');
      assert.ok(extZipIdx > 0, 'release-all.yml must package QingHe-StudyOS-browser-extension-${TAG}.zip');
      assert.ok(shaIdx > extZipIdx, 'release-all.yml must package extension zip BEFORE generating SHA256SUMS.txt');

      // 4E. Evergreen semver >= 3.1.0 + 3-way version equality + 0 byted.org URLs
      const pkgText = fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8');
      const lockText = fs.readFileSync(path.join(projectRoot, 'package-lock.json'), 'utf8');
      const pkg = JSON.parse(pkgText);
      const lock = JSON.parse(lockText);
      const extManifest = JSON.parse(
        fs.readFileSync(path.join(projectRoot, 'browser-extension', 'manifest.json'), 'utf8')
      );

      assert.ok(
        updater.compareSemver(pkg.version, '3.1.0') >= 0,
        `package.json version must be >= 3.1.0 (got ${pkg.version})`
      );
      assert.equal(pkg.scripts['test:v31'], 'node scripts/test-v31.mjs', 'package.json must register test:v31');
      assert.equal(lock.version, pkg.version, 'package-lock.json version must match package.json');
      assert.equal(lock.packages?.['']?.version, pkg.version, 'package-lock.json root package version must match package.json');
      assert.equal(updater.CURRENT_APP_VERSION, pkg.version, 'CURRENT_APP_VERSION must match package.json');
      assert.equal(extManifest.version, pkg.version, 'browser-extension/manifest.json version must match package.json');
      assert.ok(!/byted\.org/i.test(pkgText), 'package.json must contain 0 byted.org URLs');
      assert.ok(!/byted\.org/i.test(lockText), 'package-lock.json must contain 0 byted.org URLs');
    }
  );

  console.log(`\nAll ${passed} v3.1.0 verification suites PASSED.`);
} finally {
  loaded.cleanup();
}
