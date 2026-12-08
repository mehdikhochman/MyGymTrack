/* Progress service worker: offline app shell.
   - Install: caches every app screen and the JS/CSS each one needs (found in the page HTML).
   - Pages: network first, cached copy when offline.
   - Hashed build assets (/_next/static): cache first (they never change).
   - Updates: a new version waits until the user taps "Update"; IndexedDB (user data) is never touched. */

const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const CACHE = `progress-${VERSION}`;
const ROUTES = [
  '/', '/onboarding', '/train', '/train/active', '/train/edit', '/train/summary',
  '/progress', '/progress/exercise', '/history', '/history/session', '/history/cardio', '/history/body', '/history/photos',
  '/profile', '/profile/exercises', '/profile/schedule', '/profile/goals', '/profile/targets', '/profile/coaching', '/profile/data', '/profile/install',
];
const STATIC = ['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const assets = new Set(STATIC);
    await Promise.allSettled(ROUTES.map(async (route) => {
      const res = await fetch(route, { cache: 'reload' });
      if (!res.ok) return;
      await cache.put(route, res.clone());
      const html = await res.text();
      for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) assets.add(m[0]);
    }));
    await Promise.allSettled([...assets].map((url) => cache.add(url)));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('progress-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Hashed build assets: cache first.
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
      return res;
    })));
    return;
  }

  // React Server Component payloads (client-side navigation): network, then cache; on failure Next.js
  // falls back to a full page load, which is served from the cached HTML below.
  if (req.headers.get('RSC') === '1' || url.searchParams.has('_rsc')) {
    event.respondWith(fetch(req).then((res) => {
      if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || Response.error())));
    return;
  }

  // Pages: network first, cached page when offline (query strings ignored: ?id=… pages share one shell).
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).then((res) => {
      if (res.ok) caches.open(CACHE).then((c) => c.put(url.pathname, res.clone()));
      return res;
    }).catch(async () => (await caches.match(url.pathname)) || (await caches.match('/')) || Response.error()));
    return;
  }

  // Everything else (icons, manifest, fonts): cached copy, refreshed in the background.
  event.respondWith(caches.match(req).then((hit) => {
    const network = fetch(req).then((res) => {
      if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
      return res;
    }).catch(() => hit || Response.error());
    return hit || network;
  }));
});
