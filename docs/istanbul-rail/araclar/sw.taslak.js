// Ana ekrana eklenen sürümün internetsiz çalışması. `node araclar/paketle.mjs` bu taslaktan sw.js üretir.
// Her dosya içeriğinin özetiyle saklanır: yeni sürümde yalnız değişen dosyalar iner, yarım kalan indirme sonraki açılışta sürer.
const DEPO = 'peron34', DOSYA = {/*LISTE*/};
const yol = u => { const p = new URL(u).pathname, k = new URL('./', self.location).pathname; return p.startsWith(k) ? decodeURI(p.slice(k.length)) || 'index.html' : null; };
const anahtar = ad => new URL('./' + encodeURI(ad) + '?v=' + DOSYA[ad], self.location).href;
async function indir() {
  const c = await caches.open(DEPO), var_ = new Set((await c.keys()).map(r => r.url)), sira = Object.keys(DOSYA).filter(a => !var_.has(anahtar(a)));
  const isci = async () => { for (let a; (a = sira.shift());) { let r = null; for (let i = 0; i < 3 && !(r && r.ok); i++) { try { r = await fetch(new Request('./' + encodeURI(a), { cache: 'no-cache' })); } catch { await new Promise(t => setTimeout(t, 800 * (i + 1))); } } if (!r || !r.ok) throw new Error('İndirilemedi: ' + a); await c.put(anahtar(a), new Response(await r.blob(), { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } })); } };
  await Promise.all(Array.from({ length: 6 }, isci));
}
self.addEventListener('install', e => e.waitUntil(indir()));
self.addEventListener('activate', e => e.waitUntil((async () => { const c = await caches.open(DEPO), gerek = new Set(Object.keys(DOSYA).map(anahtar)); for (const r of await c.keys()) if (!gerek.has(r.url)) await c.delete(r); await self.clients.claim(); })()));
self.addEventListener('message', e => { if (e.data === 'gec') self.skipWaiting(); }); // oyuncu duyurudan "Şimdi geç" dedi
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return; const ad = r.mode === 'navigate' ? 'index.html' : yol(r.url); if (!ad || !DOSYA[ad]) return;
  e.respondWith((async () => { const k = await (await caches.open(DEPO)).match(anahtar(ad)); return k || fetch(r); })());
});
