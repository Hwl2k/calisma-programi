// Rayların üstünden geçen gerçek karayolu köprüleri (data/ustyol.json; araclar/ustyol.mjs OSM'den çıkarır).
// Plan, genişlik ve sınıf OSM'dendir. OSM köprü kotu vermediği için tabliye kotu hesaplanmıştır: ray üstünden 7,45 m yol yüzeyi, %6 rampa.
import { clamp, smooth } from '../core/util.js';
export const DECK = { thick: 1.0, walk: .9, edge: .28 };
const C = 24; let RAW = null, L = [], G = new Map(), SP = [];
export async function loadOverpasses(base) {
  const r = await fetch(base + 'ustyol.json'); if (!r.ok) throw new Error('Üst yol verisi okunamadı (' + r.status + ')'); RAW = await r.json(); return setOverpasses(RAW);
}
/** Ham veri; işçi çekirdeğe olduğu gibi verilir. */
export const overpassData = () => RAW;
export function setOverpasses(j) {
  G = new Map(); L = j.yol.map((q, i) => { const P = []; for (let k = 0; k < q.p.length; k += 3) P.push([q.p[k], q.p[k + 1], q.p[k + 2]]); const o = { i, k: q.k, w: q.w, one: !!q.one, a: q.a, b: q.b, s: q.s, p: P, h: q.w / 2 + (q.k <= 5 ? DECK.walk : .2) + DECK.edge }; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const c of P) { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); z0 = Math.min(z0, c[2]); z1 = Math.max(z1, c[2]); } o.x = (x0 + x1) / 2; o.z = (z0 + z1) / 2; o.r = Math.hypot(x1 - x0, z1 - z0) / 2;
    for (let n = 0; n + 1 < P.length; n++) { const a = P[n], b = P[n + 1]; for (let u = Math.floor((Math.min(a[0], b[0]) - o.h) / C); u <= Math.floor((Math.max(a[0], b[0]) + o.h) / C); u++) for (let v = Math.floor((Math.min(a[2], b[2]) - o.h) / C); v <= Math.floor((Math.max(a[2], b[2]) + o.h) / C); v++) { const k = u + '_' + v, e = G.get(k); e ? e.push(o, n) : G.set(k, [o, n]); } } return o; }); return L;
}
export const overpasses = () => L;
/** (x, z) bir üst yolun ya da rampasının üstünde mi? Döner: { y yol yüzeyi, br köprü mü, tx, tz } ya da null. `pad`: kenardan taşma payı. */
export function deckAt(x, z, pad = 0) {
  const e = G.get(Math.floor(x / C) + '_' + Math.floor(z / C)); if (!e) return null; let best = null; for (let i = 0; i < e.length; i += 2) { const o = e[i], n = e[i + 1], a = o.p[n], b = o.p[n + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (l * l), 0, 1), d = Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z); if (d < o.h + pad && (!best || d < best.d)) best = { d, y: a[1] + (b[1] - a[1]) * t, br: n >= o.a && n < o.b, tx: dx / l, tz: dz / l }; } return best;
}
/** Hat değişince: her köprünün ray boyunca kapladığı aralık [s0, s1]; katener direği ve takip kamerası bunu kullanır. */
export function spanOverpasses(R) {
  SP = []; if (!R || R.line.id !== 'MR') return; for (const o of L) { let a = 1e9, b = -1e9; for (let n = 0; n < o.p.length; n++) { const c = o.p[n], e = o.p[Math.min(n + 1, o.p.length - 1)], f = o.p[Math.max(0, n - 1)], l = Math.hypot(e[0] - f[0], e[2] - f[2]) || 1, tx = (e[0] - f[0]) / l, tz = (e[2] - f[2]) / l; for (const k of [-o.h, o.h]) { const q = R.nearest(c[0] - tz * k, c[2] + tx * k, 40); if (q && Math.abs(q.u) < R.half[q.i] + 5 && Math.abs(q.s - o.s[0]) < 120) { a = Math.min(a, q.s); b = Math.max(b, q.s); } } } if (b > a) SP.push([a, b]); } SP.sort((a, b) => a[0] - b[0]);
}
/** s'nin en yakın köprü altına uzaklığı (m); altındaysa 0. */
export function underDeck(s) { let d = 1e9; for (const [a, b] of SP) { const e = s < a ? a - s : s > b ? s - b : 0; if (e < d) d = e; } return d; }
/** Taşıyıcı telin temas teline uzaklığı köprü altında daralır. */
export const wireRoom = s => smooth(2, 26, underDeck(s));
