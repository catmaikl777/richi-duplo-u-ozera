// sw.js — кэш статики и Three.js для оффлайн-работы после первого запуска
// Локальные файлы: network-first (свежие версии при онлайне, кэш — офлайн),
// CDN (Three.js, шрифт): cache-first.
const CACHE = 'richi-duplo-v2';

const LOCAL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/config.js',
  './js/rng.js',
  './js/textures.js',
  './js/models.js',
  './js/world.js',
  './js/entities.js',
  './js/ai.js',
  './js/systems.js',
  './js/render.js',
  './js/audio.js',
  './js/mobile.js',
  './js/input.js',
  './js/ui.js',
  './js/pwa.js',
  './js/main.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

const CDN_ASSETS = [
  'https://unpkg.com/three@0.160.0/build/three.module.js',
  'https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => {
      const jobs = LOCAL_ASSETS.concat(CDN_ASSETS).map((url) =>
        cache.add(url).catch(() => { /* один недоступный ресурс не ломает установку */ })
      );
      return Promise.all(jobs);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let sameOrigin = false;
  try {
    sameOrigin = (new URL(req.url)).origin === self.location.origin;
  } catch (e) { /* ignore */ }

  if (sameOrigin) {
    // Сеть — приоритет; кэш — запасной вариант офлайн
    event.respondWith(
      fetch(req).then((resp) => {
        try {
          const copy = resp.clone();
          if (resp.ok) caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        } catch (e) { /* ignore */ }
        return resp;
      }).catch(() => caches.match(req).then((hit) => {
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return new Response('', { status: 504, statusText: 'Offline' });
      }))
    );
  } else {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((resp) => {
          try {
            const copy = resp.clone();
            if (resp && (resp.ok || resp.type === 'opaque')) {
              caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
            }
          } catch (e) { /* ignore */ }
          return resp;
        });
      })
    );
  }
});
