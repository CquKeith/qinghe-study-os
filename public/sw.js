/* ============================================================================
 * 青禾学律 · QingHe StudyOS — Offline-First PWA Service Worker (v3.6.0)
 *
 * Caching policy:
 *  - Cache bucket: `qinghe-study-os-cache-v3.6.0`
 *  - Cleans up all stale `qinghe-study-os-cache-*` buckets on `activate`
 *  - Pre-caches app shell (`./`, `./index.html`, `./manifest.webmanifest`)
 *  - Runtime caches same-origin static assets, lazy `/assets/*.js` chunks &
 *    KaTeX fonts (cache-first for immutable hashed assets & fonts;
 *    network-first for HTML navigations)
 *  - STRICT BYPASS (never intercepted):
 *      * Any non-GET request (POST / PUT / DELETE / PATCH / WebDAV methods)
 *      * Any cross-origin request (Gemini / OpenAI / GitHub / WebDAV / Webhook)
 *      * Any 127.0.0.1 / localhost local bridge or Vite dev/API endpoint
 *  - Supports `{ type: 'SKIP_WAITING' }` postMessage for instant user updates
 * ============================================================================ */

const CACHE_PREFIX = 'qinghe-study-os-cache-';
const CACHE_NAME = 'qinghe-study-os-cache-v3.6.0';

const APP_SHELL_RELATIVE_URLS = ['./', './index.html', './manifest.webmanifest'];

const EXTERNAL_BYPASS_HOSTS = new Set([
  'generativelanguage.googleapis.com',
  'api.openai.com',
  'api.github.com',
  'github.com',
  'raw.githubusercontent.com',
  'open.feishu.cn',
  'open.larksuite.com',
  'qyapi.weixin.qq.com',
  'oapi.dingtalk.com',
  'dav.jianguoyun.com',
]);

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

const LOCAL_BRIDGE_PORTS = new Set(['47821', '47822', '11434']);

const STATIC_IMMUTABLE_EXT_RE =
  /\.(?:woff2?|ttf|eot|otf|js|mjs|css|svg|png|jpe?g|webp|ico|glb)$/i;

const LOCAL_BRIDGE_OR_DEV_PATH_RE =
  /^\/(?:api|bridge|lan-snap|health|status|focus|capture|v1beta|v1|@vite|@react-refresh|@fs|src|node_modules)(?:\/|$)/i;

function shouldBypassRequest(request, url) {
  // 1) Never intercept non-GET requests (POST/PUT/DELETE/PROPFIND/etc.)
  if (request.method !== 'GET') {
    return true;
  }

  // 2) Only handle http/https
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return true;
  }

  // 3) Strictly bypass all cross-origin requests (Gemini, OpenAI, GitHub, WebDAV, Webhook, cross-port local bridge)
  if (url.origin !== self.location.origin) {
    return true;
  }

  // 4) Defense-in-depth host check for external AI/Sync/Webhook APIs
  const hostname = url.hostname.toLowerCase();
  if (EXTERNAL_BYPASS_HOSTS.has(hostname)) {
    return true;
  }

  // 5) Strictly bypass 127.0.0.1 / localhost local bridge & dev server internal endpoints
  if (LOCAL_HOSTS.has(hostname)) {
    if (!LOCAL_HOSTS.has(self.location.hostname.toLowerCase())) {
      return true;
    }
    if (LOCAL_BRIDGE_PORTS.has(url.port) || LOCAL_BRIDGE_OR_DEV_PATH_RE.test(url.pathname)) {
      return true;
    }
  }

  // 6) Bypass byte-range requests (e.g., streaming .webm video seeks) since Cache API rejects 206 Partial Content
  if (request.headers && request.headers.has('range')) {
    return true;
  }

  return false;
}

function isNavigationRequest(request) {
  if (request.mode === 'navigate') return true;
  const accept = request.headers ? request.headers.get('accept') || '' : '';
  return accept.includes('text/html');
}

function isCacheableStaticAsset(url) {
  const path = url.pathname;
  return (
    path.includes('/assets/') ||
    path.includes('KaTeX') ||
    path.endsWith('/manifest.webmanifest') ||
    STATIC_IMMUTABLE_EXT_RE.test(path)
  );
}

function isCacheableResponse(response) {
  return Boolean(
    response &&
      response.ok &&
      response.status === 200 &&
      (response.type === 'basic' || response.type === 'cors')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const scopeUrl = self.registration ? self.registration.scope : self.location.href;
      await Promise.all(
        APP_SHELL_RELATIVE_URLS.map(async (rel) => {
          try {
            const absUrl = new URL(rel, scopeUrl).href;
            const res = await fetch(absUrl, { cache: 'no-cache' });
            if (isCacheableResponse(res)) {
              await cache.put(absUrl, res.clone());
            }
          } catch {
            // Keep install resilient if an optional shell URL fails while offline
          }
        })
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map((oldName) => caches.delete(oldName))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (data && data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldBypassRequest(request, url)) {
    return;
  }

  // Strategy 1: HTML Navigations -> Network-first with cached app shell fallback
  if (isNavigationRequest(request)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          const networkResponse = await fetch(request);
          if (isCacheableResponse(networkResponse)) {
            void cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const scopeUrl = self.registration ? self.registration.scope : self.location.href;
          const cachedExact = await cache.match(request);
          if (cachedExact) return cachedExact;
          const cachedIndex = await cache.match(new URL('./index.html', scopeUrl).href);
          if (cachedIndex) return cachedIndex;
          const cachedRoot = await cache.match(new URL('./', scopeUrl).href);
          if (cachedRoot) return cachedRoot;
          return new Response('当前处于离线模式，应用壳尚未完成首次缓存。', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })()
    );
    return;
  }

  // Strategy 2: KaTeX fonts, lazy `/assets/*.js` chunks & same-origin static assets -> Cache-first with network backfill
  if (isCacheableStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached =
          (await cache.match(request, { ignoreVary: true })) ||
          (await cache.match(url.href, { ignoreVary: true }));
        if (cached) {
          return cached;
        }
        try {
          const networkResponse = await fetch(request);
          if (isCacheableResponse(networkResponse)) {
            void cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          return new Response('', { status: 504, statusText: 'Offline Asset Unavailable' });
        }
      })()
    );
  }
});
