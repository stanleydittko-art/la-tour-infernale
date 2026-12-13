// Service Worker — cache hors-ligne.
// RÈGLE : à chaque ajout/suppression/mise à jour notable, incrémenter CACHE_NAME et tenir FILES à jour.
const CACHE_NAME = 'tour-infernale-cache-v10';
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
  './js/5-engine-panels.js',
  './js/6-bridge.js',
  './js/7-fx.js',
  './js/7-fx-scene.js',
  './js/8-ui.js',
  './js/8-ui-controls.js',
  './js/8-ui-save.js',
  './js/8-ui-panels.js',
  './js/8-ui-games.js',
  './js/9-main.js',
];

// Installation : on télécharge chaque fichier en contournant le cache HTTP (sinon on pourrait mettre en cache d'anciennes copies).
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then((c) => Promise.all(FILES.map((f) => fetch(f, { cache: 'reload' }).then((r) => {
        if (!r.ok) throw new Error(f + ' : ' + r.status);
        return c.put(f, r);
      }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Réseau d'abord (toujours la dernière version en ligne), cache en secours hors-ligne.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((r) => {
        if (r.ok) { const copy = r.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, copy)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
