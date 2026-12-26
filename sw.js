const CACHE = 'rg-v32';
const FILES = [
  './',
  './index.html',
  './css/style.css',
  './manifest.json',
  './icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-180.png',
  './js/stats.js',
  './js/utils.js',
  './js/learning.js',
  './js/music.js',
  './js/audio.js',
  './js/voice-more.js',
  './js/voice-data.js',
  './js/sprites.js',
  './js/road.js',
  './js/tracks.js',
  './js/worlds.js',
  './js/race.js',
  './js/toys.js',
  './js/events.js',
  './js/bonus.js',
  './js/screens.js',
  './js/main.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(FILES.map(function (f) {
        return new Request(f, { cache: 'no-cache' }); // питаємо сервер про кожен файл: старе не потрапить, а незмінене не качаємо вдруге
      })); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  let hadVoice = false; // версії до v5 говорили системним голосом
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        hadVoice = keys.some(function (k) { return /^rg-v[1-4]$/.test(k); });
        // Сусідні ігри живуть на тій самій адресі: чистимо лише свої старі кеші.
        return Promise.all(keys.filter(function (k) { return k.indexOf('rg-') === 0 && k !== CACHE; })
          .map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
      .then(function () { return hadVoice ? self.clients.matchAll({ type: 'window' }) : []; })
      .then(function (pages) {
        // Відкриту стару версію перезавантажуємо одразу. Не чекаємо на navigate:
        // його запит сам чекає, поки завершиться ця активація.
        pages.forEach(function (c) { c.navigate(c.url).catch(function () {}); });
      })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (/\/v1\//.test(url.pathname)) return; // у попередньої версії свій sw.js і свій кеш
  e.respondWith(
    caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' }).then(function (cached) {
      if (cached) return cached;
      return fetch(e.request).then(function (res) {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(e.request, copy); });
        }
        return res;
      });
    })
  );
});
