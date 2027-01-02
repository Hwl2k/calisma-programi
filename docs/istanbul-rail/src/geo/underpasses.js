// Rayların altından geçen gerçek yollar, hattı aşan yaya köprüleri ve haritadaki tek tek ağaçlar (data/cevre.json; Overture Maps / OpenStreetMap, ODbL).
// Plan ve genişlik haritadandır. Harita alt geçit kotu vermediği için yol kotu hesaplanır: tabliye altında 4,1 m açıklık, iki yana rampa.
import { clamp } from '../core/util.js';
import { sampleGroundHeight, isViaduct } from './dem.js';

export const UNDER = { soffit: 1.9, road: 6, edge: .45, env: 7.4, side: 4.75 }; // ray üstünden: tabliye altı, yol yüzü; kenar duvarı; çitin dışına kadar tabliye payı; sağdaki üçüncü hat
const C = 24; let RAW = null, L = [], G = new Map(), T = new Map();
export async function loadSurroundings(base) { const r = await fetch(base + 'cevre.json'); if (!r.ok) throw new Error('Çevre verisi okunamadı (' + r.status + ')'); return setSurroundings(await r.json()); }
/** Ham veri; işçi çekirdeğe olduğu gibi verilir. */
export const surroundingsData = () => RAW;
export function setSurroundings(j) { RAW = j; T = new Map(); for (let i = 0; i < j.agac.length; i += 2) { const k = (j.agac[i] >> 8) + '_' + (j.agac[i + 1] >> 8), e = T.get(k); e ? e.push([j.agac[i], j.agac[i + 1]]) : T.set(k, [[j.agac[i], j.agac[i + 1]]]); } return j; }
/** Haritada tek tek işaretli ağaçlar (x, z). */
export function mappedTrees(x0, z0, x1, z1) { const o = []; for (let u = x0 >> 8; u <= x1 >> 8; u++) for (let v = z0 >> 8; v <= z1 >> 8; v++) for (const p of T.get(u + '_' + v) || []) if (p[0] >= x0 && p[0] < x1 && p[1] >= z0 && p[1] < z1) o.push(p); return o; }
export const footbridges = () => RAW ? RAW.yaya : [];
export const underpasses = () => L;

/** Rayın altında kalan (tabliyeli) kısım mı? */
function covered(R, x, z) { const q = R.nearest(x, z, 64); if (!q || R.inTunnel(q.s)) return false; const h = R.half[q.i] + UNDER.env + (R.stationAt(q.s, 6) ? 2.4 : 0); return q.u > -h && q.u < h + UNDER.side; }
/** Hat ve zemin belli olunca yol kotlarını hesaplar. Ana çekirdekte ve işçide aynı sonucu verir; conformTo'dan sonra çağrılır. */
export function fitUnderpasses(R) {
  L = []; G = new Map(); if (!RAW || !R || R.line.id !== 'MR') return L;
  for (const [n, q] of RAW.alt.entries()) {
    const P = []; for (let i = 0; i < q.p.length; i += 2) P.push([q.p[i], q.p[i + 1]]); const N = P.length, c = R.nearest(P[q.j][0], P[q.j][1], 64); if (!c || N < 8 || R.tunnelDepth(c.s) > -60 || isViaduct(c.s)) continue;
    const w = q.w / 2, A = [0], F = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }); for (let i = 1; i < N; i++) A.push(A[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const cov = P.map((p, i) => [-w, 0, w].some(u => covered(R, p[0] - F[i][1] * u, p[1] + F[i][0] * u))); let a = q.j, b = q.j; while (a > 0 && cov[a - 1]) a--; while (b < N - 1 && cov[b + 1]) b++; a = Math.max(0, a - 1); b = Math.min(N - 1, b + 1); if (b - a < 3 || b - a > 30) continue;
    const yr = R.Y[c.i], y0 = yr - UNDER.road, g = P.map(p => sampleGroundHeight(p[0], p[1])), side = k => clamp(5.4 / Math.max(6, (k ? A[N - 1] - A[b] : A[a]) - 8), .08, .22), sl = [side(0), side(1)], y = P.map((_, i) => i >= a && i <= b ? y0 : Math.min(g[i], y0 + Math.max(0, (i < a ? (A[a] - A[i]) : (A[i] - A[b])) - 3) * sl[i < a ? 0 : 1]));
    for (let k = 0; k < 3; k++) { const o = y.slice(); for (let i = 1; i < N - 1; i++) if (i < a || i > b) y[i] = Math.min(g[i], (o[i - 1] + 2 * o[i] + o[i + 1]) / 4); } let i0 = a, i1 = b; while (i0 > 0 && g[i0] - y[i0] > .06) i0--; while (i1 < N - 1 && g[i1] - y[i1] > .06) i1++;
    const o = { n, k: q.k, w: q.w, s: c.s, yr, p: P, t: F, y, g, A, a, b, i0, i1, h: w + UNDER.edge }; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = i0; i <= i1; i++) { x0 = Math.min(x0, P[i][0]); x1 = Math.max(x1, P[i][0]); z0 = Math.min(z0, P[i][1]); z1 = Math.max(z1, P[i][1]); } o.x = (x0 + x1) / 2; o.z = (z0 + z1) / 2; o.r = Math.hypot(x1 - x0, z1 - z0) / 2 + o.h; L.push(o);
    for (let i = i0; i < i1; i++) { const e = P[i], f = P[i + 1]; for (let u = Math.floor((Math.min(e[0], f[0]) - o.h) / C); u <= Math.floor((Math.max(e[0], f[0]) + o.h) / C); u++) for (let v = Math.floor((Math.min(e[1], f[1]) - o.h) / C); v <= Math.floor((Math.max(e[1], f[1]) + o.h) / C); v++) { const k = u + '_' + v, l = G.get(k); l ? l.push(o, i) : G.set(k, [o, i]); } }
  } return L;
}
/** (x, z) bir alt geçit yarmasının içinde mi? */
export function inTrough(x, z, pad = 0) { const e = G.get(Math.floor(x / C) + '_' + Math.floor(z / C)); if (e) for (let i = 0; i < e.length; i += 2) { const o = e[i], a = o.p[e[i + 1]], b = o.p[e[i + 1] + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < o.h + pad) return true; } return false; }
/** Zemin resminde boş bırakılacak şeritler: yarmanın tabliye dışında kalan iki kolu. */
export function troughStrips(x0, z0, x1, z1) { const o = []; for (const q of L) if (q.x + q.r > x0 && q.x - q.r < x1 && q.z + q.r > z0 && q.z - q.r < z1) for (const [a, b] of [[q.i0, q.a], [q.b, q.i1]]) if (b > a) o.push({ w: q.w + .3, p: q.p.slice(a, b + 1) }); return o; }
