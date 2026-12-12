// Service Worker — cache hors-ligne.
// RÈGLE : à chaque ajout/suppression/mise à jour notable, incrémenter CACHE_NAME et tenir FILES à jour.
const CACHE_NAME = 'tour-infernale-cache-v3';
const FILES = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/1-config.js',
  './js/2-data.js',
  './js/3-state.js',
  './js/4-utils.js',
  './js/5-engine.js',
  './js/5-engine-puzzles.js',
  './js/6-bridge.js',
  './js/7-fx.js',
  './js/7-fx-scene.js',
  './js/8-ui.js',
  './js/8-ui-controls.js',
  './js/8-ui-save.js',
  './js/8-ui-panels.js',
  './js/9-main.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
