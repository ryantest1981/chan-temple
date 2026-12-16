/* =====================================================================
   禅意佛堂 · 生产 Service Worker（Vercel / Netlify）
   ---------------------------------------------------------------------
   · 导航请求：network-first（3.5s 超时回退缓存），保证发布后能拿到新 HTML
   · runtime-config.js：network-first，避免切换后端域名后读到旧配置
   · /vendor /icons /do-transport.js：stale-while-revalidate，弱网秒开
   · /api /inst /ws /matchmake /socket.io 一律不缓存，避免脏读
   · 构建脚本会替换 __BUILD_VERSION__
   ===================================================================== */
const VERSION = '__BUILD_VERSION__';
const CACHE = 'chan-temple-' + VERSION;
const RUNTIME = 'chan-runtime-' + VERSION;

const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/vendor/three.module.js',
  '/vendor/colyseus.browser.mjs',
  '/vendor/socket.io.esm.min.js',
  '/do-transport.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

const NEVER_CACHE = /^\/(api|inst|ws|matchmake|socket\.io)(\/|$)/;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'reload' });
        if (res && res.ok) await cache.put(url, res);
      } catch (_) { }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE && k !== RUNTIME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function isStaticAsset(pathname) {
  return pathname.startsWith('/vendor/')
    || pathname.startsWith('/icons/')
    || pathname === '/do-transport.js'
    || pathname === '/manifest.webmanifest'
    || /\.(?:css|js|mjs|png|jpg|jpeg|webp|svg|woff2?)$/.test(pathname);
}

async function networkFirst(request, cacheName, timeoutMs) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request).then((res) => {
    if (res && res.ok) cache.put(request, res.clone()).catch(() => { });
    return res;
  }).catch(() => null);
  if (cached) {
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs));
    const fresh = await Promise.race([network, timeout]);
    return fresh || cached;
  }
  return (await network) || Response.error();
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request).then((res) => {
    if (res && res.ok) cache.put(request, res.clone()).catch(() => { });
    return res;
  }).catch(() => null);
  return cached || (await network) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }

  // 跨域（API 域名 / CDN）交给浏览器；仅缓存同源静态资源
  if (url.origin !== self.location.origin) return;
  if (NEVER_CACHE.test(url.pathname)) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return await networkFirst(req, CACHE, 3500);
      } catch (_) {
        const cache = await caches.open(CACHE);
        return (await cache.match('/index.html')) || (await cache.match('/')) || Response.error();
      }
    })());
    return;
  }

  if (url.pathname === '/runtime-config.js') {
    event.respondWith(networkFirst(req, RUNTIME, 1500));
    return;
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith(staleWhileRevalidate(req, CACHE));
    return;
  }

  event.respondWith((async () => {
    try { return await fetch(req); }
    catch (_) {
      const cache = await caches.open(CACHE);
      return (await cache.match(req)) || Response.error();
    }
  })());
});
