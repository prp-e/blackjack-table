'use strict';

const scope = self.registration.scope;
const cachePrefix = 'blackjack-table:' + scope + ':';
const cacheName = cachePrefix + 'v5';
const cardFaces = [...'A234567890JQK'].flatMap(rank =>
  [...'CDHS'].map(suit => 'cards/' + rank + suit + '.svg')
);
const files = [
  './', 'index.html', 'style.css', 'game.js', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'art/felt.webp', 'art/rules.webp', 'art/dealer-portrait.webp', 'art/play-on-mobile.png', 'cards/back.svg', ...cardFaces
];
const urls = new Set(files.map(file => new URL(file, scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...urls].map(url => new Request(url, { cache: 'reload' })))
  ).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(cachePrefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  if (!urls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(url.href) || fetch(request);
  })());
});
