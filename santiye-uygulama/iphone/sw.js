// Oyunu telefona indirir; sonra internetsiz açılır. SURUM ve DOSYALAR hazirla.sh ile dolar.
const AD = 'santiye-__SURUM__', DOSYALAR = __DOSYALAR__;
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(AD), sira = [...DOSYALAR];
  const isci = async () => { for (let f; (f = sira.shift());) { if (await c.match(f)) continue; const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f + ' ' + r.status); await c.put(f, r); } };
  await Promise.all([isci(), isci(), isci(), isci()]); await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('santiye-') && k !== AD) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(AD), r = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    return r || fetch(e.request);
  })());
});
