import {cacheName} from './entry-preload-cache.js';

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('warm-house-entry-') && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET' || request.mode === 'navigate' ||
      request.headers.has('range') || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    let asset;
    try {
      const cache = await caches.open(cacheName);
      asset = await cache.match(request, {ignoreVary:true});
    } catch {
      // Storage can be disabled or cleared while a page is open.
    }
    return asset || fetch(request);
  })());
});
