/* ============================================================================
 * 青禾学律 · QingHe StudyOS — Offline-First PWA Service Worker (v3.10.0)
 *
 * Caching policy:
 *  - Cache bucket: `qinghe-study-os-cache-v3.10.0` plus the Web build revision
 *  - Cleans up all stale `qinghe-study-os-cache-*` buckets on `activate`
 *  - Installs HTML, JS (including lazy chunks), styles and WOFF2 fonts together
 *  - Serves the matching app shell until an update activates. Other same-origin
 *    static assets are cached on demand.
 *  - STRICT BYPASS (never intercepted):
 *      * Any non-GET request (POST / PUT / DELETE / PATCH / WebDAV methods)
 *      * Any cross-origin request (Gemini / OpenAI / GitHub / WebDAV / Webhook)
 *      * Any 127.0.0.1 / localhost local bridge or Vite dev/API endpoint
 *  - Supports `{ type: 'SKIP_WAITING' }` postMessage for instant user updates
 * ============================================================================ */

const CACHE_PREFIX = 'qinghe-study-os-cache-';
const CACHE_NAME = 'qinghe-study-os-cache-v3.10.0';

const build = self.__QH_PRECACHE;
const buildCache = build ? `${CACHE_NAME}-${build.revision}` : CACHE_NAME;
const scope = self.registration.scope;
const indexUrl = new URL('index.html', scope).href;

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
  // addAll is atomic. Reject incomplete or mixed deployments so the last
  // working version remains active, even when an asset is rewritten to HTML.
  const requests = Object.entries(build?.files ?? { 'index.html': '' }).map(
    ([name, integrity]) => new Request(new URL(name, scope), {
      integrity,
      cache: name.endsWith('.html') ? 'no-cache' : 'default',
    })
  );
  requests.push(new Request(new URL('manifest.webmanifest', scope), { cache: 'no-cache' }));
  event.waitUntil(caches.open(buildCache).then((cache) => cache.addAll(requests)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== buildCache)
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

  // Keep installed HTML paired with its own chunk filenames during an update.
  if (isNavigationRequest(request)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(buildCache);
        const path = url.origin + url.pathname;
        const html = path === scope ? indexUrl : path;
        if (build && (html === indexUrl || html === new URL('landing.html', scope).href)) {
          const installed = await cache.match(html);
          if (installed) return installed;
        }
        try {
          const networkResponse = await fetch(request);
          if (isCacheableResponse(networkResponse)) {
            void cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cachedExact = await cache.match(request);
          if (cachedExact) return cachedExact;
          const cachedIndex = await cache.match(indexUrl);
          if (cachedIndex) return cachedIndex;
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
        const cache = await caches.open(buildCache);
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
