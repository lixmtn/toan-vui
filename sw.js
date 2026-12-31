const V = 'toan-vui-v2';
const AV = 'toan-vui-audio-v1'; // giọng thu sẵn: giữ qua các bản, chỉ thêm file mới
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'audio/vi/index.json'];
async function cacheAudio() {
  const c = await caches.open(AV);
  const idx = await (await caches.match('audio/vi/index.json')).json();
  const have = new Set((await c.keys()).map(r => new URL(r.url).pathname.split('/').pop()));
  const todo = Object.keys(idx).map(h => h + '.mp3').filter(f => !have.has(f));
  for (let i = 0; i < todo.length; i += 40) await Promise.allSettled(todo.slice(i, i + 40).map(f => c.add('audio/vi/' + f)));
}
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== AV).map(k => caches.delete(k)))).then(() => self.clients.claim()));
  cacheAudio().catch(() => {});
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const audio = /\/audio\/vi\/[0-9a-f]{8}\.mp3$/.test(new URL(e.request.url).pathname);
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(res => {
    if (audio && res.ok) { const copy = res.clone(); caches.open(AV).then(c => c.put(e.request, copy)); }
    return res;
  })));
});
