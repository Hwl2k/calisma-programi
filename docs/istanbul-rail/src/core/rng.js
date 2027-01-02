// Tohumlu rastgelelik: aynı tohum her açılışta aynı şehri verir.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** İki tam sayıdan tohum (karo, parça numarası…). */
export const hash2 = (x, y, k = 0) => { let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(k | 0, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return (h ^ (h >>> 13)) >>> 0; };
export const range = (r, a, b) => a + (b - a) * r();
export const pick = (r, list) => list[Math.min(list.length - 1, Math.floor(r() * list.length))];

/**
 * Izgara destekli Poisson dağılımı (Bridson benzeri, tek geçiş): w×h alanda en az `d` aralıklı noktalar.
 * @returns {number[][]} [x, y] listesi
 */
export function poisson(r, w, h, d, tries = 9) {
  const c = d / Math.SQRT2, nx = Math.ceil(w / c), ny = Math.ceil(h / c), G = new Int32Array(nx * ny).fill(-1), P = [];
  const fits = (x, y) => { const i = Math.floor(x / c), j = Math.floor(y / c); for (let b = Math.max(0, j - 2); b <= Math.min(ny - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(nx - 1, i + 2); a++) { const k = G[b * nx + a]; if (k >= 0 && (P[k][0] - x) ** 2 + (P[k][1] - y) ** 2 < d * d) return false; } return true; };
  const put = (x, y) => { G[Math.min(ny - 1, Math.floor(y / c)) * nx + Math.min(nx - 1, Math.floor(x / c))] = P.length; P.push([x, y]); };
  put(r() * w, r() * h); const act = [0];
  while (act.length) {
    const ai = Math.floor(r() * act.length), [px, py] = P[act[ai]]; let ok = false;
    for (let t = 0; t < tries; t++) { const a = r() * Math.PI * 2, q = d * (1 + r()), x = px + Math.cos(a) * q, y = py + Math.sin(a) * q; if (x < 0 || y < 0 || x >= w || y >= h || !fits(x, y)) continue; act.push(P.length); put(x, y); ok = true; break; }
    if (!ok) { act[ai] = act[act.length - 1]; act.pop(); }
  }
  return P;
}
