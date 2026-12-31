// Offline-first shell + stale-while-revalidate for weather APIs
const SHELL = 'skycast-shell-v1';
const DATA = 'skycast-data-v1';
const FILES = ['/', '/index.html', '/css/style.css', '/js/main.js', '/js/api.js', '/js/units.js', '/js/wmo.js',
  '/js/icons.js', '/js/sky.js', '/js/charts.js', '/js/insights.js', '/js/radar.js', '/icon.svg', '/manifest.webmanifest'];

self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => ![SHELL, DATA].includes(k)).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    // network-first so edits show up, fall back to cache offline
    e.respondWith(fetch(e.request).then(r => { caches.open(SHELL).then(c => c.put(e.request, r.clone())); return r; })
      .catch(() => caches.match(e.request)));
  } else if (/open-meteo\.com/.test(url.host)) {
    e.respondWith(caches.open(DATA).then(async c => {
      const hit = await c.match(e.request);
      const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
      return hit && !navigator.onLine ? hit : net;
    }));
  }
});
