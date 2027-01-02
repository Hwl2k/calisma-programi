// Marmaray koridoru (Bostancı–Yunus): Overpass sorgusu, yerel JSON ve gömülü yedek → ortak koridor biçimi + tren rotaları. 1 birim = 1 metre.
// Biçim: { source, rails: [{ p:[[x,z]…], tunnel, layer, service, kind }], under: [{ p, w, layer, foot }], roads: [{ p, w, k, bridge }], buildings: [{ o, h, kind }], stations: [{ name, x, z, metro }] }
import { enuToLatLon, latLonToENU, tileX, tileY } from './enu.js';
import { fromTags, loadTile, ringArea } from './buildingData.js';
import { ENDPOINTS } from './overpass.js';
import { hataMetni, sleep } from '../core/util.js';

export const KORIDOR = { s: 40.870, w: 29.085, n: 40.962, e: 29.222, r: 150, name: 'Bostancı–Yunus' };
const DEPO = 'peron34-koridor', ANAHTAR = 'https://koridor.invalid/v2', TTL = 14 * 864e5;
/** Enlem/boylam → oyunun düzlemi: x doğu, z −kuzey, metre. */
export const latLonToXZ = (lat, lon) => { const e = latLonToENU(lat, lon); return { x: e.x, z: e.z }; };
export const koridorQuery = (b = KORIDOR) => { const q = `${b.s},${b.w},${b.n},${b.e}`, a = `(around.ray:${b.r})`; return `[out:json][timeout:60];rel["route"="train"]["name"~"Marmaray",i](${q})->.h;(way["railway"="rail"]["name"~"Marmaray",i](${q});way["railway"="rail"]["operator"~"TCDD",i](${q});way(r.h)["railway"="rail"](${q});)->.ray;(.ray;node["railway"="station"]${a};way["tunnel"="yes"]${a};way["layer"="-1"]${a};way["highway"]${a};way["building"]${a};);out tags geom;`; };

const ROAD_W = { motorway: 14, trunk: 11, primary: 9.5, secondary: 8.5, tertiary: 7.5, residential: 6, unclassified: 6, living_street: 5, service: 4, pedestrian: 4, footway: 2.4, path: 2, steps: 2.4, cycleway: 2.4, track: 3 };
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; }, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Overpass yanıtını okur: hem `out geom` hem de düğüm listeli `out body; >; out skel` biçimi. */
export function parseKoridor(j, source = 'dosya') {
  if (!j || !Array.isArray(j.elements)) throw new Error('Overpass biçiminde bir JSON değil'); const N = new Map(), seen = new Set(), out = { source, rails: [], under: [], roads: [], buildings: [], stations: [] };
  for (const e of j.elements) if (e.type === 'node' && Number.isFinite(e.lat) && Number.isFinite(e.lon)) N.set(e.id, e);
  for (const e of j.elements) {
    const t = e.tags; if (!t || seen.has(e.type + e.id)) continue;
    if (e.type === 'node') { if (t.railway === 'station' && Number.isFinite(e.lat)) { const { x, z } = latLonToXZ(e.lat, e.lon); seen.add(e.type + e.id); out.stations.push({ name: t.name || 'İstasyon', x, z, metro: t.station === 'subway' }); } continue; }
    if (e.type !== 'way') continue; const g = (e.geometry || (e.nodes || []).map(i => N.get(i))).filter(q => q && Number.isFinite(q.lat) && Number.isFinite(q.lon)); if (g.length < 2) continue; seen.add(e.type + e.id);
    const p = g.map(q => { const c = latLonToXZ(q.lat, q.lon); return [c.x, c.z]; }).filter((q, i, a) => !i || far(q, a[i - 1]) > .05), layer = Math.round(num(t.layer)), under = t.tunnel === 'yes' || t.tunnel === 'building_passage' || layer < 0; if (p.length < 2) continue;
    if (/^(rail|subway|light_rail)$/.test(t.railway || '')) out.rails.push({ p, tunnel: under, layer: layer || (under ? -1 : 0), service: !!t.service, kind: t.railway });
    else if (t.building && t.building !== 'no') { let o = far(p[0], p[p.length - 1]) < .5 ? p.slice(0, -1) : p; if (o.length < 3 || o.length > 400 || Math.abs(ringArea(o)) < 6) continue; if (ringArea(o) < 0) o = o.reverse(); const f = fromTags(t, o); out.buildings.push({ o, h: f.h, kind: f.kind }); }
    else if (under && !t.waterway && (t.highway || t.tunnel)) { const h = t.highway || 'service'; out.under.push({ p, w: num(t.width) || ROAD_W[h.replace('_link', '')] || 4, layer: layer || -1, foot: /footway|steps|path|pedestrian|cycleway/.test(h) }); }
    else if (t.highway && ROAD_W[t.highway.replace('_link', '')] && t.area !== 'yes') out.roads.push({ p, w: num(t.width) || ROAD_W[t.highway.replace('_link', '')], k: t.highway, bridge: t.bridge === 'yes' });
  } return out;
}
/** Ray çevresinde 24 m'lik ızgara: "raya r metreden yakın mı" sorusu için. */
function nearRails(rails, r) { const C = 50, G = new Map(); for (const w of rails) for (let i = 0; i + 1 < w.p.length; i++) { const a = w.p[i], b = w.p[i + 1], n = Math.max(1, Math.ceil(far(a, b) / 12)); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, q = Math.floor(x / C) + '_' + Math.floor(z / C), l = G.get(q); l ? l.push(x, z) : G.set(q, [x, z]); } } const m = Math.ceil(r / C); return (x, z) => { const ci = Math.floor(x / C), cj = Math.floor(z / C); for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) { const l = G.get((ci + i) + '_' + (cj + j)); if (l) for (let k = 0; k < l.length; k += 2) if ((l[k] - x) ** 2 + (l[k + 1] - z) ** 2 < r * r) return true; } return false; }; }
/** Binası ya da yolu eksik koridoru oyunun gömülü OSM karolarından tamamlar. */
async function fill(d, b = KORIDOR) {
  const near = nearRails(d.rails.filter(w => !w.service && w.kind === 'rail'), b.r), sw = latLonToXZ(b.s, b.w), ne = latLonToXZ(b.n, b.e), inB = (x, z) => x > sw.x && x < ne.x && z < sw.z && z > ne.z, B = !d.buildings.length, Y = !d.roads.some(q => !q.bridge), K0 = d.roads.length > 0; /* yedek dosyada yalnız köprüler vardır; kalan yollar karolardan gelir */ if (!B && !Y) return d; const K = []; for (let x = Math.floor(tileX(b.w)); x <= Math.floor(tileX(b.e)); x++) for (let y = Math.floor(tileY(b.n)); y <= Math.floor(tileY(b.s)); y++) K.push(x + '_' + y);
  for (const k of K) { const t = await loadTile(k).catch(() => null); if (!t) continue; if (B) for (const q of t.b) { let x = 0, z = 0; for (const c of q.o) { x += c[0] / q.o.length; z += c[1] / q.o.length; } if (inB(x, z) && near(x, z)) d.buildings.push({ o: q.o, h: q.h, kind: q.kind }); } if (Y) for (const q of t.r) { if (K0 && q.bridge) continue; let c = null; for (const s of q.p) { if (inB(s[0], s[1]) && near(s[0], s[1])) { if (!c) d.roads.push({ p: c = [], w: q.w, k: q.k, bridge: q.bridge }); c.push(s); } else c = null; } } } d.roads = d.roads.filter(r => r.p.length > 1); return d;
}
/** Oyunla gelen yedek: gerçek OSM kesiti. İnternet gerektirmez. */
export async function embeddedKoridor(base) { const r = await fetch(base + 'koridor.json'); if (!r.ok) throw new Error('Gömülü koridor okunamadı (' + r.status + ')'); return fill(parseKoridor(await r.json(), 'gömülü')); }
/** Kullanıcının seçtiği Overpass JSON'u. Yalnız ray içeriyorsa bina ve yollar gömülü karolardan gelir. */
export async function fileKoridor(j, name) { const d = parseKoridor(j, name); if (!d.rails.length) throw new Error('dosyada ray (railway=rail) yok'); return fill(d); }
const gecerli = d => d.rails.some(w => w.kind === 'rail' && !w.service);
async function cacheGet() { try { const c = await caches.open(DEPO), r = await c.match(ANAHTAR); if (!r || Date.now() - +r.headers.get('x-zaman') > TTL) return null; return await r.json(); } catch { return null; } }
async function cachePut(j) { try { const c = await caches.open(DEPO); await c.put(ANAHTAR, new Response(JSON.stringify(j), { headers: { 'content-type': 'application/json', 'x-zaman': String(Date.now()) } })); } catch { /* güvenli bağlam değil ya da yer yok */ } }
/** Canlı koridor: önbellek → dört Overpass sunucusu. Hiçbiri yanıt vermezse neden ile birlikte hata atar; çağıran eldeki veriyle sürer. */
export async function liveKoridor({ force = false, endpoints = ENDPOINTS, signal = null, ms = 45000, wait = 900, say = () => {} } = {}) {
  if (!force) { const c = await cacheGet(); if (c) { const d = parseKoridor(c, 'canlı'); if (gecerli(d)) return { ...await fill(d), cached: true }; } } if (navigator.onLine === false) throw new Error('internet yok'); let last = null;
  for (let i = 0; i < endpoints.length; i++) { const host = new URL(endpoints[i]).host; say(`OpenStreetMap: ${host} deneniyor`); const c = new AbortController(), t = setTimeout(() => c.abort(), ms), off = () => c.abort(); if (signal) { if (signal.aborted) throw new Error('durduruldu'); signal.addEventListener('abort', off); }
    try { const r = await fetch(endpoints[i], { method: 'POST', body: new URLSearchParams({ data: koridorQuery() }), signal: c.signal }); if (!r.ok) throw new Error(r.status === 429 || r.status === 504 ? 'sunucu meşgul' : 'sunucu hatası ' + r.status); const j = await r.json(), d = parseKoridor(j, 'canlı'); if (j.remark) throw new Error('sunucu meşgul'); /* süre dolunca yarım veri gelir */ if (!gecerli(d)) throw new Error('yanıtta ray yok'); await cachePut(j); d.host = host; return await fill(d); } catch (e) { last = e; if (signal && signal.aborted) throw new Error('durduruldu'); await sleep(wait * (i + 1)); } finally { clearTimeout(t); if (signal) signal.removeEventListener('abort', off); } }
  throw new Error(hataMetni(last));
}

/** Ray boyunca yol alan her şeyin kullanabileceği rota: metre cinsinden yay uzunluğu → konum ve yön. */
export class RailRoute {
  constructor(name, pts, tunnels, heightAt) {
    this.name = name; this.heightAt = heightAt; this.tunnels = tunnels; const P = pts, A = [0]; for (let i = 1; i < P.length; i++) A.push(A[i - 1] + far(P[i], P[i - 1])); const L = A[A.length - 1], n = Math.max(2, Math.round(L / 5) + 1), q = []; for (let i = 0, j = 0; i < n; i++) { const s = L * i / (n - 1); while (j < A.length - 2 && A[j + 1] < s) j++; const f = (s - A[j]) / (A[j + 1] - A[j] || 1); q.push([P[j][0] + (P[j + 1][0] - P[j][0]) * f, P[j][1] + (P[j + 1][1] - P[j][1]) * f]); }
    // 5 m'lik örnekler hafifçe yumuşatılır: karo birleşim yerlerindeki yarım metrelik kırıklar araç sarsmaz
    for (let k = 0; k < 20; k++) { const o = q.map(c => c.slice()); for (let i = 1; i < q.length - 1; i++) for (const a of [0, 1]) q[i][a] = (o[i - 1][a] + 2 * o[i][a] + o[i + 1][a]) / 4; } this.points = []; let s = 0; for (let i = 0; i < q.length; i++) { if (i) s += far(q[i], q[i - 1]); this.points.push({ s, x: q[i][0], y: 0, z: q[i][1] }); } this.length = s; const N = this.points.length; this.points.forEach((p, i) => { const a = this.points[Math.max(0, i - 2)], b = this.points[Math.min(N - 1, i + 2)]; p.h = Math.atan2(b.x - a.x, -(b.z - a.z)); }); this.lift();
  }
  /** Zemin değişince (hat değişimi) yükseklikler yeniden okunur. */
  lift() { const Y = this.points.map(p => this.heightAt(p.x, p.z)); for (let k = 0; k < 8; k++) for (let i = 1; i < Y.length - 1; i++) Y[i] = (Y[i - 1] + 2 * Y[i] + Y[i + 1]) / 4; this.points.forEach((p, i) => { p.y = Y[i]; }); }
  /** s metresindeki konum; h: kuzeyden saat yönünde yön (radyan). */
  at(s, o = {}) { const P = this.points, t = Math.min(Math.max(s, 0), this.length); let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; P[m].s <= t ? a = m : b = m; } const p = P[a], q = P[b], f = (t - p.s) / (q.s - p.s || 1); o.x = p.x + (q.x - p.x) * f; o.y = p.y + (q.y - p.y) * f; o.z = p.z + (q.z - p.z) * f; o.h = p.h + Math.atan2(Math.sin(q.h - p.h), Math.cos(q.h - p.h)) * f; o.s = t; return o; }
}
/** Uç uca gelen ana hat parçalarını en düz devam eden komşuyla birleştirip batıdan doğuya sıralı rotalar çıkarır. */
export function railRoutes(rails, heightAt) {
  const W = rails.filter(w => w.kind === 'rail' && !w.service).map(w => ({ p: w.p.slice(), t: w.tunnel ? [w.p] : [] })), dir = (a, b) => { const l = far(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  for (;;) { let best = null; for (let i = 0; i < W.length; i++) for (let j = 0; j < W.length; j++) { if (i === j) continue; for (const e of [0, 1]) for (const g of [0, 1]) { const A = e ? W[i].p.slice().reverse() : W[i].p, C = g ? W[j].p.slice().reverse() : W[j].p, a = A[A.length - 1], d = far(a, C[0]); if (d > 2) continue; const u = dir(A[A.length - 2], a), v = dir(C[0], C[1]), k = u[0] * v[0] + u[1] * v[1]; if (k > .94 && (!best || k - d * .01 > best.k)) best = { k: k - d * .01, i, j, p: A.concat(C.slice(1)) }; } } if (!best) break; const t = W[best.i].t.concat(W[best.j].t); W[best.i] = { p: best.p, t }; W.splice(best.j, 1); }
  const len = p => p.reduce((a, q, i) => i ? a + far(q, p[i - 1]) : 0, 0); return W.filter(w => len(w.p) > 400).sort((a, b) => len(b.p) - len(a.p)).map((w, i) => { const p = w.p[0][0] <= w.p[w.p.length - 1][0] ? w.p : w.p.slice().reverse(); return new RailRoute('Ray ' + (i + 1), p, w.t.length, heightAt); });
}
/** Rotaların dışa aktarılan hali: metre (x, y, z) ve enlem/boylam birlikte. */
export function routesJSON(routes, stations, source) { const r2 = v => Math.round(v * 100) / 100, r6 = v => Math.round(v * 1e6) / 1e6, L = (x, z) => { const q = enuToLatLon(x, z); return [r6(q.lat), r6(q.lon)]; }; return { ad: 'Marmaray koridoru: ' + KORIDOR.name, birim: 'metre', olcek: 1, eksen: 'x doğu, y deniz seviyesinden yukarı (ray üstü), z −kuzey', merkez: { lat: 41.03, lon: 28.98 }, kaynak: source, lisans: '© OpenStreetMap katkıcıları, ODbL', rotalar: routes.map(r => ({ ad: r.name, uzunluk: r2(r.length), xyz: r.points.map(p => [r2(p.x), r2(p.y), r2(p.z)]), enlemBoylam: r.points.map(p => L(p.x, p.z)) })), istasyonlar: stations.map(s => ({ ad: s.name, x: r2(s.x), z: r2(s.z), enlemBoylam: L(s.x, s.z) })) }; }
