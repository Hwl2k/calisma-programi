// Arazi: 128 m'lik gömülü yükseklik ızgarası + kıyı maskesi + ray koridoruna uydurma. Her şeyin zemini `sampleGroundHeight`ten gelir.
import { clamp, lerp, smooth } from '../core/util.js';
import { gauss } from './spline.js';

const X0 = -40329.6, N0 = -27762.5, CELL = 128, W = 81499.4, H = 57746;
export const MAP = { x0: X0, z1: -N0, w: W, h: H }; // harita penceresi (z1: güney kenar)
const D = { nx: 638, ny: 453, h: null, ww: 4096, wh: 2902, w: null, route: null, via: null };
export const inflate = async buf => new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());

export async function loadTerrain(base) {
  const get = async f => { const r = await fetch(base + f); if (!r.ok) throw new Error('Arazi dosyası okunamadı: ' + f); return inflate(await r.arrayBuffer()); };
  const [b, w] = await Promise.all([get('arazi.bin'), get('su.bin')]), { nx, ny } = D, n = nx * ny, h = new Float32Array(n);
  for (let i = 0; i < n; i++) h[i] = ((b[i] | b[n + i] << 8) << 16 >> 16) + (i % nx ? h[i - 1] : i >= nx ? h[i - nx] : 0); for (let i = 0; i < n; i++) h[i] /= 4; D.h = h; D.w = w;
}
/** İşçi çekirdeğe giden arazi verisi ve orada kurulması. */
export const terrainData = () => ({ h: D.h, w: D.w });
export function setTerrain(d) { D.h = d.h; D.w = d.w; }
const wat = (i, j) => { i = clamp(i, 0, D.ww - 1); j = clamp(j, 0, D.wh - 1); const k = j * D.ww + i; return D.w[k >> 3] >> (k & 7) & 1; };
/** Kaba deniz maskesi (4×4 hücrenin en büyüğü): deniz yüzeyi yalnız gerçek suyun olduğu yerde çizilir, deniz seviyesinin altındaki yarma suyla dolmaz. */
export function seaMask() { const w = D.ww >> 2, h = D.wh + 3 >> 2, a = new Uint8Array(w * h); for (let j = 0; j < D.wh; j++) for (let i = 0; i < D.ww; i++) { const k = j * D.ww + i; if (D.w[k >> 3] >> (k & 7) & 1) a[(j >> 2) * w + (i >> 2)] = 255; } return { a, w, h }; }
/** Su oranı 0–1, kıyıda yumuşak. Maske satır 0 = kuzey. */
export function water(x, z) { if (!D.w) return 0; const u = (x - X0) / W * D.ww - .5, v = (z + N0 + H) / H * D.wh - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return (wat(i, j) * (1 - f) + wat(i + 1, j) * f) * (1 - g) + (wat(i, j + 1) * (1 - f) + wat(i + 1, j + 1) * f) * g; }
/** Çıplak arazi (ray koridoru uydurulmadan). */
export function dem(x, z) {
  if (!D.h) return 0; const gx = clamp((x - X0) / CELL, 0, D.nx - 1.002), gy = clamp((-z - N0) / CELL, 0, D.ny - 1.002), i = gx | 0, j = gy | 0, f = gx - i, g = gy - j, k = j * D.nx + i, h = D.h;
  const y = (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + D.nx] * (1 - f) + h[k + D.nx + 1] * f) * g, w = water(x, z); return w > .02 ? lerp(Math.max(y, .9), -3.2, smooth(.25, .75, w)) : Math.max(y, .9);
}
/**
 * Yer üstü ray koridorunu araziye işler: iki yanda düz platform, 58 m'de doğal zemine karışan dolgu/yarma; derin yarmada istinat duvarı, alçak zeminde viyadük.
 */
export function conformTo(route) {
  D.route = route; if (!route) return; const n = route.N, via = D.via = new Uint8Array(n), low = new Uint8Array(n), run = (A, gap, min, out) => { for (let i = 0; i < n;) { if (!A[i]) { i++; continue; } let j = i, last = i; while (j < n && j - last <= gap) { if (A[j]) last = j; j++; } if (last - i >= min) for (let k = i; k <= last; k++) out[k] = 1; i = last + 1; } };
  for (let i = 0; i < n; i++) { const s = i * 2; if (!route.inTunnel(s, -30) && !route.stationAt(s, 40) && route.Y[i] - dem(route.X[i], route.Z[i]) > 5.2) low[i] = 1; } run(low, 20, 22, via);
  D.cut = [-1, 1].map(k => { const A = new Uint8Array(n), B = new Float64Array(n); for (let i = 0; i < n; i++) { const s = i * 2, h = route.H[i], u = k * (route.half[i] + 26); if (!route.inTunnel(s, -6) && !route.stationAt(s, 60) && !via[i] && dem(route.X[i] + Math.cos(h) * u, route.Z[i] + Math.sin(h) * u) - route.Y[i] > 2.4) A[i] = 1; } run(A, 14, 30, B); return gauss(B, 5); });
}
export const isViaduct = s => D.via ? D.via[clamp(Math.round(s / 2), 0, D.via.length - 1)] === 1 : false;
/** İstinat duvarı payı (0–1): yan −1 sol, +1 sağ. */
export const cutAt = (s, side) => D.cut ? D.cut[side < 0 ? 0 : 1][clamp(Math.round(s / 2), 0, D.cut[0].length - 1)] : 0;
export const CORRIDOR = { inner: 11, wall: 7.9, outer: 58, form: .92, roof: 7.6, lid: 18 };
/** Zemin yüksekliği: bina, ağaç, yol, direk, araba, arazi karosu; hepsi bunu kullanır. */
export function sampleGroundHeight(x, z) {
  const b = dem(x, z), r = D.route; if (!r) return b; const q = r.nearest(x, z, 64); if (!q) return b; const a = Math.abs(q.u); if (a >= CORRIDOR.outer) return b; const half = r.half[q.i], yr = r.Y[q.i], dep = r.tunnelDepth(q.s);
  if (dep > CORRIDOR.lid) return r.line.id === 'M4' ? b : Math.max(b, lerp(yr + CORRIDOR.roof, b, smooth(half + 7, CORRIDOR.outer, a))); // aç-kapa tünel örtüsü: tüp yüzeye çıkmaz
  const c = D.cut[q.u < 0 ? 0 : 1][q.i], inner = half + lerp(CORRIDOR.inner, CORRIDOR.wall + 8.5, c), outer = lerp(CORRIDOR.outer, half + CORRIDOR.wall + 17, c), w = smooth(inner, outer, a), y = yr - CORRIDOR.form; return D.via[q.i] ? Math.min(b, lerp(yr - 6, b, w)) : lerp(y, b, w);
}
export const slopeAt = (x, z, e = 6) => Math.hypot(sampleGroundHeight(x + e, z) - sampleGroundHeight(x - e, z), sampleGroundHeight(x, z + e) - sampleGroundHeight(x, z - e)) / (2 * e);
