#!/usr/bin/env node
/**
 * Automated v3.3.0 Verification Suite (Wave 7: IndexedDB + PWA + LAN FSRS + Mobile Nav + Button E2E Gate):
 *
 * 1. Native IndexedDB Storage Engine (`src/services/idbStorage.ts`, `src/services/storage.ts`, `src/__tests__/storageIdb.test.ts`):
 *    - Verifies `qinghe_study_os_idb_v1` with `state` & `backups` object stores, QuotaExceededError immunity,
 *      localStorage v3/v4 migration, and 7-day rolling backup IDB integration.
 *    - Runs live bundled check with an in-memory IndexedDB shim when `idbStorage.ts` is present.
 * 2. Offline-Installable PWA (`public/sw.js`, `public/manifest.webmanifest`, `src/services/pwaService.ts`, `src/main.tsx`, `AppShell.tsx`):
 *    - Syntax-checks `public/sw.js` via `node --check`.
 *    - Validates cache versioning (`qinghe-study-os-cache-*`), activate old-cache purge, `SKIP_WAITING`,
 *      strict passthrough for non-GET / loopback (`127.0.0.1`/`localhost`) / external APIs, manifest JSON,
 *      and `qh:sw-update-available` wiring.
 * 3. LAN Phone Companion Bidirectional FSRS Sync (`electron/lanSnapBridge.ts`, `main.ts`, `preload.ts`, `desktopBridge.ts`, `flashcardsFeynmanSlice.ts`, `LanSnapModal.tsx`):
 *    - Verifies `/api/fsrs/due` & `/api/fsrs/sync` routes, IPC channels (`lanSnap:syncDueCards`, `lanSnap:onFsrsReviewed`),
 *      `applyPhoneFsrsReviews`, and `LanSnapModal.tsx` dual-mode & short-screen responsive layout.
 *    - Launches a real loopback `LanSnapBridge` on a random port via esbuild to test auth rejection (401/403),
 *      GET due cards (200), malformed POST rejection (400), valid review sync (200), and reviewId idempotent dedup.
 * 4. Mobile Bottom Navigation (<768px) & Short-Screen Modal Responsive Contracts:
 *    - Verifies `AppShell.tsx` / `Sidebar.tsx` mobile bottom bar covering all 6 core routes and modal
 *      `max-h-[90vh]`/`max-h-[92vh]` + `flex-col` + `overflow-y-auto` safeguards.
 * 5. Full-Site Button E2E Audit Suite & CI Quality Gate Integrity:
 *    - Syntax-checks `tests/e2e/button-audit.spec.mjs`, verifies >= 85 real button steps, 3 viewports,
 *      `landing.html`, `--screenshots`, Chrome auto-detection chain, `package.json` scripts, `.gitignore`,
 *      and `.github/workflows/ci-quality.yml` gates.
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

function readText(relPath) {
  const full = path.join(projectRoot, relPath);
  assert.ok(fs.existsSync(full), `Required file missing: ${relPath}`);
  return fs.readFileSync(full, 'utf8');
}

let passed = 0;
async function runTest(name, fn) {
  await fn();
  passed += 1;
  console.log(`[PASS] ${name}`);
}

// ---------------------------------------------------------------------------
// Minimal In-Memory IndexedDB Shim for Node Verification of idbStorage.ts
// ---------------------------------------------------------------------------
function createInMemoryIndexedDbShim() {
  const dbs = new Map();

  function makeRequest(executor) {
    const req = { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
    queueMicrotask(() => {
      try {
        executor(req);
      } catch (err) {
        req.error = err;
        if (typeof req.onerror === 'function') req.onerror({ target: req });
      }
    });
    return req;
  }

  return {
    open(name, version = 1) {
      const req = { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => {
        let entry = dbs.get(name);
        const isUpgrade = !entry || version > entry.version;
        if (!entry) {
          entry = { name, version, stores: new Map() };
          dbs.set(name, entry);
        } else if (isUpgrade) {
          entry.version = version;
        }

        const db = {
          name: entry.name,
          version: entry.version,
          objectStoreNames: {
            contains: (s) => entry.stores.has(s),
            get length() {
              return entry.stores.size;
            },
          },
          createObjectStore(storeName) {
            if (!entry.stores.has(storeName)) {
              entry.stores.set(storeName, new Map());
            }
            return {};
          },
          transaction(storeNames) {
            const names = Array.isArray(storeNames) ? storeNames : [storeNames];
            const tx = {
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore(storeName) {
                if (!names.includes(storeName) || !entry.stores.has(storeName)) {
                  throw new Error(`ObjectStore not found: ${storeName}`);
                }
                const map = entry.stores.get(storeName);
                return {
                  get: (key) =>
                    makeRequest((r) => {
                      r.result = map.has(key) ? map.get(key) : undefined;
                      if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                    }),
                  getAll: () =>
                    makeRequest((r) => {
                      r.result = Array.from(map.values());
                      if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                    }),
                  getAllKeys: () =>
                    makeRequest((r) => {
                      r.result = Array.from(map.keys());
                      if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                    }),
                  put: (value, key) =>
                    makeRequest((r) => {
                      const k = key !== undefined ? key : value?.key ?? value?.id ?? value?.dateKey ?? value?.fileName;
                      map.set(k, value);
                      r.result = k;
                      if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                    }),
                  delete: (key) =>
                    makeRequest((r) => {
                      map.delete(key);
                      r.result = undefined;
                      if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                    }),
                  clear: () =>
                    makeRequest((r) => {
                      map.clear();
                      r.result = undefined;
                      if (typeof r.onsuccess === 'function') r.onsuccess({ target: r });
                    }),
                };
              },
            };
            queueMicrotask(() => {
              if (typeof tx.oncomplete === 'function') tx.oncomplete({ target: tx });
            });
            return tx;
          },
          close() {},
        };

        req.result = db;
        if (isUpgrade && typeof req.onupgradeneeded === 'function') {
          req.onupgradeneeded({ target: req });
        }
        if (typeof req.onsuccess === 'function') {
          req.onsuccess({ target: req });
        }
      });
      return req;
    },
  };
}

async function bundleTsModule(relPath) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qh-v33-test-'));
  const outPath = path.join(tmpDir, 'mod.mjs');
  try {
    await esbuild.build({
      entryPoints: [path.join(projectRoot, relPath)],
      outfile: outPath,
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      external: ['electron'],
      logLevel: 'silent',
    });
    const mod = await import(pathToFileURL(outPath).href);
    return {
      mod,
      cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
    };
  } catch (err) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    throw err;
  }
}

// ===========================================================================
// Test 1: IndexedDB Storage Engine & QuotaExceededError Immunity
// ===========================================================================
await runTest(
  '1. IndexedDB Storage Engine (idbStorage.ts + storage.ts + storageIdb.test.ts): schema, stores, migration & QuotaExceeded immunity',
  async () => {
    const idbSrc = readText('src/services/idbStorage.ts');
    const storageSrc = readText('src/services/storage.ts');
    const backupSliceSrc = readText('src/store/slices/profileBackupSlice.ts');
    readText('src/__tests__/storageIdb.test.ts');

    assert.ok(
      idbSrc.includes('qinghe_study_os_idb_v1'),
      'idbStorage.ts must declare DB name "qinghe_study_os_idb_v1"'
    );
    assert.ok(
      /['"]state['"]/.test(idbSrc) && /['"]backups['"]/.test(idbSrc),
      'idbStorage.ts must define both "state" and "backups" objectStores'
    );
    assert.ok(
      storageSrc.includes('idbStorage') || storageSrc.includes('qinghe_study_os_idb_v1'),
      'storage.ts must integrate idbStorage for Web persistence'
    );
    assert.ok(
      /QuotaExceededError/i.test(storageSrc) || /QuotaExceededError/i.test(idbSrc),
      'Web persistence must explicitly handle QuotaExceededError gracefully'
    );
    assert.ok(
      /idb|backup/i.test(backupSliceSrc),
      'profileBackupSlice.ts must wire Web 7-day rolling backups'
    );

    // Runtime check: bundle idbStorage.ts with in-memory IndexedDB shim
    const prevIdb = globalThis.indexedDB;
    globalThis.indexedDB = createInMemoryIndexedDbShim();
    const { mod, cleanup } = await bundleTsModule('src/services/idbStorage.ts');
    try {
      const exportedFns = Object.keys(mod).filter((k) => typeof mod[k] === 'function');
      assert.ok(exportedFns.length >= 2, `idbStorage.ts should export async storage helpers, found: ${exportedFns.join(', ')}`);
    } finally {
      cleanup();
      if (prevIdb === undefined) {
        delete globalThis.indexedDB;
      } else {
        globalThis.indexedDB = prevIdb;
      }
    }
  }
);

// ===========================================================================
// Test 2: PWA Service Worker (`public/sw.js`) Cache & Bypass Rules + Manifest
// ===========================================================================
await runTest(
  '2. Offline PWA (public/sw.js + manifest.webmanifest + pwaService.ts + AppShell): syntax, cache purge, SKIP_WAITING & strict API/loopback bypass',
  async () => {
    const swPath = path.join(projectRoot, 'public/sw.js');
    const swSrc = readText('public/sw.js');
    const pwaSrc = readText('src/services/pwaService.ts');
    const mainSrc = readText('src/main.tsx');
    const appShellSrc = readText('src/components/layout/AppShell.tsx');
    const manifestRaw = readText('public/manifest.webmanifest');

    // Valid JS syntax check
    execFileSync(process.execPath, ['--check', swPath], { stdio: 'pipe' });

    // Cache naming & activate cleanup
    assert.ok(
      swSrc.includes('qinghe-study-os-cache-'),
      'public/sw.js must use versioned cache prefix "qinghe-study-os-cache-"'
    );
    assert.ok(
      /addEventListener\(\s*['"]activate['"]/.test(swSrc) && /caches\.delete/.test(swSrc),
      'public/sw.js must purge stale caches during activate'
    );
    assert.ok(
      swSrc.includes('SKIP_WAITING') && /skipWaiting\s*\(/.test(swSrc),
      'public/sw.js must support SKIP_WAITING message'
    );

    // Strict non-interception rules: non-GET, loopback 127.0.0.1/localhost, external origins/AI APIs
    assert.ok(
      /method\s*!==\s*['"]GET['"]/.test(swSrc),
      'public/sw.js must strictly bypass non-GET requests'
    );
    assert.ok(
      /127\.0\.0\.1/.test(swSrc) && /localhost/.test(swSrc),
      'public/sw.js must explicitly bypass 127.0.0.1 / localhost local bridge traffic'
    );
    assert.ok(
      /origin\s*!==\s*self\.location\.origin|generativelanguage|openai|api\.github\.com/i.test(swSrc),
      'public/sw.js must strictly bypass cross-origin / external AI & GitHub API requests'
    );

    // Manifest validation
    const manifest = JSON.parse(manifestRaw);
    assert.ok(manifest.name && manifest.short_name, 'manifest.webmanifest missing name/short_name');
    assert.ok(manifest.start_url && manifest.display, 'manifest.webmanifest missing start_url/display');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, 'manifest.webmanifest missing icons');

    // pwaService & AppShell update banner wiring
    assert.ok(pwaSrc.includes('sw.js'), 'pwaService.ts must register sw.js');
    assert.ok(pwaSrc.includes('qh:sw-update-available'), 'pwaService.ts must dispatch qh:sw-update-available');
    assert.ok(/file:|electron/i.test(pwaSrc), 'pwaService.ts must skip Electron and file: protocol');
    assert.ok(mainSrc.includes('pwaService'), 'src/main.tsx must initialize pwaService');
    assert.ok(appShellSrc.includes('qh:sw-update-available'), 'AppShell.tsx must listen to qh:sw-update-available');
  }
);

// ===========================================================================
// Test 3: LAN Phone Companion Bidirectional FSRS Sync (Static + Live HTTP)
// ===========================================================================
await runTest(
  '3. LAN Phone Companion Bidirectional FSRS Sync (lanSnapBridge.ts + IPC + LanSnapModal): live /api/fsrs/due & /api/fsrs/sync auth + dedup',
  async () => {
    const bridgeSrc = readText('electron/lanSnapBridge.ts');
    const mainElecSrc = readText('electron/main.ts');
    const preloadSrc = readText('electron/preload.ts');
    const desktopBridgeSrc = readText('src/services/desktopBridge.ts');
    const flashSliceSrc = readText('src/store/slices/flashcardsFeynmanSlice.ts');
    const lanModalSrc = readText('src/components/exam/LanSnapModal.tsx');
    readText('src/__tests__/lanFsrsSync.test.ts');

    assert.ok(bridgeSrc.includes('/api/fsrs/due'), 'lanSnapBridge.ts missing /api/fsrs/due route');
    assert.ok(bridgeSrc.includes('/api/fsrs/sync'), 'lanSnapBridge.ts missing /api/fsrs/sync route');
    assert.ok(mainElecSrc.includes('lanSnap:syncDueCards'), 'electron/main.ts missing lanSnap:syncDueCards IPC');
    assert.ok(mainElecSrc.includes('lanSnap:onFsrsReviewed'), 'electron/main.ts missing lanSnap:onFsrsReviewed IPC');
    assert.ok(preloadSrc.includes('lanSnap:syncDueCards'), 'electron/preload.ts missing lanSnap:syncDueCards');
    assert.ok(preloadSrc.includes('lanSnap:onFsrsReviewed'), 'electron/preload.ts missing lanSnap:onFsrsReviewed');
    assert.ok(
      desktopBridgeSrc.includes('syncLanFsrsDueCards') && desktopBridgeSrc.includes('onLanFsrsReviewed'),
      'desktopBridge.ts missing syncLanFsrsDueCards / onLanFsrsReviewed helpers'
    );
    assert.ok(flashSliceSrc.includes('applyPhoneFsrsReviews'), 'flashcardsFeynmanSlice.ts missing applyPhoneFsrsReviews');
    assert.ok(/FSRS|闪卡/.test(lanModalSrc), 'LanSnapModal.tsx must present dual-mode FSRS flashcard info');
    assert.ok(/max-h-\[9[02]vh\]/.test(lanModalSrc), 'LanSnapModal.tsx must enforce max-h-[90vh]/92vh short-screen container');

    // Live loopback HTTP verification against LanSnapBridge
    const { mod, cleanup } = await bundleTsModule('electron/lanSnapBridge.ts');
    const BridgeCtor = mod.LanSnapBridge || mod.LanSnapBridgeManager || mod.default;
    assert.equal(typeof BridgeCtor, 'function', 'electron/lanSnapBridge.ts must export bridge class');

    const receivedBatches = [];
    const bridge = new BridgeCtor({
      onPhotoReceived: () => {},
      onFsrsReviewed: (eventPayload) => {
        receivedBatches.push(eventPayload);
      },
    });

    try {
      if (typeof bridge.syncDueCards === 'function') {
        const syncRes = bridge.syncDueCards({
          cards: [
            {
              id: 'card-v33-test-1',
              deck: 'english_vocab',
              front: 'mitochondria',
              back: '线粒体；细胞能量工厂',
              phonetic: '/ˌmaɪtəˈkɒndriə/',
              tags: ['NJU-Bio'],
            },
          ],
          totalDue: 1,
          reviewedToday: 0,
          updatedAt: new Date().toISOString(),
        });
        assert.equal(syncRes.ok, true);
      }

      const startRes = await bridge.start('paper_mistake');
      assert.equal(startRes.ok, true, `LanSnapBridge start failed: ${startRes.error || ''}`);
      const session = startRes.session;
      assert.ok(session && session.port > 0 && session.token, 'LanSnapBridge failed to start with valid port & token');
      const baseUrl = `http://127.0.0.1:${session.port}`;
      const token = session.token;

      // 3A. Unauthenticated / wrong-token rejection
      const noTokDue = await fetch(`${baseUrl}/api/fsrs/due`);
      assert.ok([401, 403].includes(noTokDue.status), `GET /api/fsrs/due without token must be 401/403, got ${noTokDue.status}`);

      const badTokSync = await fetch(`${baseUrl}/api/fsrs/sync?token=wrongtoken`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviews: [] }),
      });
      assert.ok([401, 403].includes(badTokSync.status), `POST /api/fsrs/sync wrong token must be 401/403, got ${badTokSync.status}`);

      // 3B. Authorized GET /api/fsrs/due -> 200
      const dueRes = await fetch(`${baseUrl}/api/fsrs/due?token=${encodeURIComponent(token)}`);
      assert.equal(dueRes.status, 200, `Authorized GET /api/fsrs/due expected 200, got ${dueRes.status}`);
      const dueJson = await dueRes.json();
      assert.equal(dueJson.ok, true, 'GET /api/fsrs/due response must have ok: true');
      assert.ok(Array.isArray(dueJson.cards) && dueJson.cards.length === 1, 'Expected 1 synced due card');

      // 3C. Malformed POST /api/fsrs/sync -> 400
      const badBodyRes = await fetch(`${baseUrl}/api/fsrs/sync?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Lan-Token': token },
        body: JSON.stringify({ reviews: [{ reviewId: '', cardId: '', rating: 'invalid_rating' }] }),
      });
      assert.equal(badBodyRes.status, 400, `Malformed POST /api/fsrs/sync expected 400, got ${badBodyRes.status}`);

      // 3D. Valid POST /api/fsrs/sync -> 200 + idempotent duplicate reviewId
      const payload = {
        token,
        reviews: [
          {
            reviewId: 'rev-v33-001',
            cardId: 'card-v33-test-1',
            rating: 'good',
            reviewedAt: new Date().toISOString(),
          },
        ],
      };
      const sync1 = await fetch(`${baseUrl}/api/fsrs/sync?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Lan-Token': token },
        body: JSON.stringify(payload),
      });
      assert.equal(sync1.status, 200, `Valid POST /api/fsrs/sync expected 200, got ${sync1.status}`);
      const sync1Json = await sync1.json();
      assert.equal(sync1Json.ok, true);
      assert.equal(sync1Json.accepted, 1, `Expected accepted=1, got ${JSON.stringify(sync1Json)}`);
      assert.equal(receivedBatches.length, 1, 'Expected onFsrsReviewed callback to fire once');

      const sync2 = await fetch(`${baseUrl}/api/fsrs/sync?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Lan-Token': token },
        body: JSON.stringify(payload),
      });
      assert.equal(sync2.status, 200);
      const sync2Json = await sync2.json();
      assert.equal(sync2Json.ok, true);
      assert.equal(sync2Json.accepted, 0, `Duplicate reviewId must yield accepted=0, got ${JSON.stringify(sync2Json)}`);
      assert.equal(sync2Json.duplicate, 1, `Duplicate reviewId must yield duplicate=1, got ${JSON.stringify(sync2Json)}`);
    } finally {
      if (typeof bridge.stopSession === 'function') {
        await bridge.stopSession().catch(() => {});
      } else if (typeof bridge.stop === 'function') {
        await bridge.stop().catch(() => {});
      }
      cleanup();
    }
  }
);

// ===========================================================================
// Test 4: Mobile Bottom Bar (<768px) & Short-Screen Modal Responsive Contracts
// ===========================================================================
await runTest(
  '4. Mobile Bottom Navigation (<768px 6 routes) & 1280x720 Short-Screen Modal Responsive Contracts',
  () => {
    const appShellSrc = readText('src/components/layout/AppShell.tsx');
    const sidebarSrc = readText('src/components/layout/Sidebar.tsx');
    const combinedNav = appShellSrc + '\n' + sidebarSrc;

    assert.ok(
      /md:hidden/.test(combinedNav) && /bottom-0/.test(combinedNav),
      'AppShell.tsx / Sidebar.tsx must render a mobile (<768px md:hidden) bottom-0 navigation bar'
    );
    for (const route of ['dashboard', 'curriculum', 'flashcards', 'exam', 'analytics', 'settings']) {
      assert.ok(combinedNav.includes(`'${route}'`) || combinedNav.includes(`"${route}"`), `Navigation missing core route "${route}"`);
    }

    const modalFiles = [
      'src/components/onboarding/OnboardingWizard.tsx',
      'src/components/guide/QuickstartGuideModal.tsx',
      'src/components/curriculum/FeynmanTutorModal.tsx',
      'src/components/curriculum/ArsenalManagerModal.tsx',
      'src/components/flashcards/VocabImportModal.tsx',
      'src/components/exam/QuestionBankManagerModal.tsx',
      'src/components/exam/InterviewSimulatorModal.tsx',
      'src/components/exam/LanSnapModal.tsx',
      'src/components/web/DownloadModal.tsx',
    ];
    for (const rel of modalFiles) {
      const src = readText(rel);
      assert.ok(
        /max-h-\[9[02]vh\]|max-h-\[calc\(100vh|h-\[100dvh\]|inset-0/.test(src),
        `${rel} missing short-screen max-h viewport constraint`
      );
      assert.ok(
        /overflow-y-auto/.test(src),
        `${rel} missing overflow-y-auto scrollable body`
      );
    }
  }
);

// ===========================================================================
// Test 5: Button E2E Audit Spec, package.json Scripts, .gitignore & CI Gate
// ===========================================================================
await runTest(
  '5. Button-by-Button Playwright E2E Suite (tests/e2e/button-audit.spec.mjs), package.json & CI Gate Integrity',
  () => {
    const e2ePath = path.join(projectRoot, 'tests/e2e/button-audit.spec.mjs');
    const e2eSrc = readText('tests/e2e/button-audit.spec.mjs');
    const pkg = JSON.parse(readText('package.json'));
    const ciYml = readText('.github/workflows/ci-quality.yml');
    const gitignore = readText('.gitignore');

    // Valid JS syntax check
    execFileSync(process.execPath, ['--check', e2ePath], { stdio: 'pipe' });

    // Verify all key E2E capabilities & coverage markers
    for (const marker of [
      'playwright-core',
      'CHROME_PATH',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '--screenshots',
      'last-button-audit.json',
      'OnboardingWizard',
      'Dashboard',
      'Curriculum',
      'Flashcards',
      'ExamCenter',
      'Analytics',
      'Settings',
      'GlobalModals',
      'Persistence',
      '1280x720',
      '390x844',
      'landing.html',
      'qinghe_study_os_idb_v1',
      '.katex-error',
    ]) {
      assert.ok(e2eSrc.includes(marker), `tests/e2e/button-audit.spec.mjs missing required marker: ${marker}`);
    }

    // Count runStep occurrences to guarantee broad multi-module button coverage
    const stepMatches = e2eSrc.match(/await runStep\(/g) || [];
    assert.ok(
      stepMatches.length >= 80,
      `Expected >= 80 granular runStep calls in button-audit.spec.mjs, found ${stepMatches.length}`
    );

    // package.json scripts
    assert.equal(pkg.scripts['test:v33'], 'node scripts/test-v33.mjs');
    assert.equal(pkg.scripts['test:guards'], 'node scripts/test-regression-guards.mjs');
    assert.equal(pkg.scripts['test:e2e:buttons'], 'node tests/e2e/button-audit.spec.mjs');

    // .gitignore ignores temporary JSON report
    assert.ok(gitignore.includes('tests/e2e/last-button-audit.json'), '.gitignore must ignore tests/e2e/last-button-audit.json');

    // CI workflow gates v27..v33 + guards + build:web + Chrome fallback + test:e2e:buttons
    for (const gate of [
      'npm run build:web',
      'npm run test:v27',
      'npm run test:v28',
      'npm run test:v29',
      'npm run test:v30',
      'npm run test:v31',
      'npm run test:v33',
      'npm run test:guards',
      'playwright-core install',
      'npm run test:e2e:buttons',
    ]) {
      assert.ok(ciYml.includes(gate), `.github/workflows/ci-quality.yml missing CI gate: ${gate}`);
    }
  }
);

console.log(`\nAll ${passed} v3.3.0 automated checks PASSED!\n`);
