const VERSION = 'mon-deen-v13';
const BASE = new URL('./', self.location.href).href;
const ASSETS = [
  './', 'index.html', 'style.css', 'app.js?v=13', 'account.css?v=13', 'peer-demo.js?v=13', 'content.js', 'names.js', 'arabic.js', 'curriculum.js', 'dalail.js', 'reading.js', 'letter-audio.js', 'articulation.js', 'arabic-workshop.js', 'modules.css', 'workshop.css', 'manifest.json', 'practice-core.js?v=10', 'practice-store.js?v=10', 'practice.js?v=10', 'practice.css?v=10',
  'demo-sync.html', 'demo-sync.css?v=12', 'demo-sync-api.js?v=12', 'demo-sync.js?v=12', 'demo-records.json',
  'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png',
  'assets/fonts/fonts.css', 'assets/fonts/dm-0.woff2', 'assets/fonts/dm-1.woff2',
  'assets/fonts/dm-2.woff2', 'assets/fonts/dm-3.woff2', 'assets/fonts/NotoNaskhArabic.ttf'
].map(path => new URL(path, BASE).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('mon-deen-') && key !== VERSION).map(key => caches.delete(key)))),
    self.clients.claim()
  ]));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => {
      const page = new URL(request.url).pathname.endsWith('/demo-sync.html') ? 'demo-sync.html' : 'index.html';
      return caches.open(VERSION).then(cache => cache.match(new URL(page, BASE).href));
    }));
    return;
  }
  if (ASSETS.includes(request.url)) event.respondWith(caches.open(VERSION).then(cache => cache.match(request)).then(cached => cached || fetch(request)));
});
