/* 保龄球道（Strike Lane 3D）Service Worker：预缓存 App 壳 + 全部原创资产（sw-assets.json），支持子路径部署与离线启动。 */
const VERSION = 'bowling-v1.1.0';
const SCOPE = self.registration.scope;
const abs = (p) => new URL(p, SCOPE).href;
const CORE = ['index.html', 'manifest.webmanifest', 'sw-assets.json', 'game-config.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      await Promise.all(CORE.map((p) => cache.add(abs(p)).catch(() => undefined)));
      // 构建产物（带 hash 的入口 JS / three chunk / CSS）不在 sw-assets.json 里：
      // 从 index.html 的 <script src> / <link href> 解析出 ./assets/*.js|css 一并预缓存，离线首屏才不缺脚本。
      try {
        const idx = await cache.match(abs('index.html'));
        const html = idx ? await idx.text() : '';
        const refs = new Set();
        for (const m of html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) refs.add(m[1]);
        await Promise.all([...refs].map((u) => cache.add(new URL(u, SCOPE).href).catch(() => undefined)));
      } catch {
        /* index.html 解析失败时仍尝试下面的资产清单 */
      }
      try {
        const res = await fetch(abs('sw-assets.json'), { cache: 'no-store' });
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list)) {
            await Promise.all(list.map((u) => cache.add(new URL(u, SCOPE).href).catch(() => undefined)));
          }
        }
      } catch {
        /* 离线包列表缺失时仍以壳层为准 */
      }
      // 0.11.0：首装（还没有 active worker）立即接管；已有旧版本在跑时进入 waiting，
      // 由页面 AppFeel 提示「立即更新」→ 用户确认后 postMessage SKIP_WAITING → activate → controllerchange reload
      if (!self.registration.active) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        const cached = (await cache.match(abs('index.html'))) || (await cache.match(abs('./')));
        if (cached) return cached;
        try {
          return await fetch(req);
        } catch {
          return Response.error();
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(VERSION);
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone()).catch(() => undefined);
        return res;
      } catch {
        return new Response('', { status: 504, statusText: 'offline' });
      }
    })(),
  );
});
