// Kırma taş kalıpları ve kuşbakışı izdüşümü: 3B taşlar (ballastStones.js) ile uzak zemin dokusu (pbrTextureAtlas.js) aynı kalıplardan çıkar.
import { THREE } from '../core/jsmRegistry.js';
import { poisson, range } from '../core/rng.js';

/** Taş rengi (sRGB): Atalar'daki balast — açık ve koyu gri, mavimsi, seyrek kahverengi. */
export const STONE_RGB = [[172, 169, 164], [150, 149, 147], [130, 131, 133], [108, 110, 115], [88, 91, 96], [160, 152, 141], [136, 123, 108]];
/** Birim küreye yakın, köşeleri tohumlu oynatılmış az yüzlü gövdeler. kind: 20, 12 ya da 8 üçgen. */
export function protos(kind, r) {
  const V = THREE.Vector3, src = kind === 20 ? new THREE.IcosahedronGeometry(1, 0) : kind === 12 ? new THREE.BoxGeometry(1.25, 1.25, 1.25) : new THREE.OctahedronGeometry(1.18, 0), P = src.attributes.position, key = new Map(), pts = [], map = []; for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => v.toFixed(3)).join(); if (!key.has(k)) { key.set(k, pts.length); pts.push(new V().fromBufferAttribute(P, i)); } map.push(key.get(k)); } const ix = src.index ? Array.from(src.index.array, i => map[i]) : map; src.dispose();
  return Array.from({ length: 9 }, () => ({ ix, p: pts.map(q => q.clone().multiplyScalar(range(r, .74, 1.2)).add(new V(range(r, -.16, .16), range(r, -.16, .16), range(r, -.16, .16)))) }));
}
/** Tek taşın rastgele boyu, dönüşü ve rengi (renk doğrusal uzayda). */
export function stone(r, x, y, z, k) { const c = STONE_RGB[Math.floor(r() ** 1.15 * STONE_RGB.length)], g = range(r, .84, 1.14); return { x, y, z, r: k, e: new THREE.Euler(r() * 6.3, r() * 6.3, r() * 6.3), s: [range(r, .85, 1.25), range(r, .62, .9), range(r, .85, 1.2)], c: c.map(v => (Math.min(255, v * g) / 255) ** 2.2), id: Math.floor(r() * 9), big: 0 }; }
/**
 * Döşenebilir taş yatağını yukarıdan çizer (z-tamponlu, kenarlardan sarar).
 * @returns {{ h: Float32Array, n: Float32Array, c: Float32Array }} yükseklik (m), yüz normali, renk (sRGB 0–1)
 */
export function stoneField(S, size, r) {
  const H = new Float32Array(S * S).fill(-.05), N = new Float32Array(S * S * 3), C = new Float32Array(S * S * 3), P = protos(20, r), L = [], m = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v = new THREE.Vector3(), px = S / size; for (let i = 0; i < S * S; i++) { N[3 * i + 1] = 1; C.set([.1, .095, .09], 3 * i); }
  for (const [d, y] of [[.085, -.03], [.092, 0]]) for (const [a, b] of poisson(r, size, size, d, 14)) { const k = .038 + .034 * r() ** 1.5; L.push(stone(r, a, y + k * range(r, 0, .7), b, k)); }
  for (const q of L) { const g = P[q.id]; m.compose(new THREE.Vector3(q.x, q.y, q.z), q0.setFromEuler(q.e), new THREE.Vector3(q.r * q.s[0], q.r * q.s[1], q.r * q.s[2])); const W = g.p.map(p => v.copy(p).applyMatrix4(m).toArray()), c = q.c.map(w => w ** (1 / 2.2));
    for (let t = 0; t < g.ix.length; t += 3) { const A = W[g.ix[t]], B = W[g.ix[t + 1]], D = W[g.ix[t + 2]], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = D[0] - A[0], wy = D[1] - A[1], wz = D[2] - A[2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (ny < .03) continue;
      const x0 = Math.floor(Math.min(A[0], B[0], D[0]) * px), x1 = Math.ceil(Math.max(A[0], B[0], D[0]) * px), z0 = Math.floor(Math.min(A[2], B[2], D[2]) * px), z1 = Math.ceil(Math.max(A[2], B[2], D[2]) * px), de = ux * wz - uz * wx; if (Math.abs(de) < 1e-9) continue;
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const X = (i + .5) / px - A[0], Z = (j + .5) / px - A[2], a = (X * wz - Z * wx) / de, b = (ux * Z - uz * X) / de; if (a < 0 || b < 0 || a + b > 1) continue; const y = A[1] + a * uy + b * wy, k = ((j % S + S) % S) * S + (i % S + S) % S; if (y > H[k]) { H[k] = y; N[3 * k] = nx; N[3 * k + 1] = ny; N[3 * k + 2] = nz; C[3 * k] = c[0]; C[3 * k + 1] = c[1]; C[3 * k + 2] = c[2]; } } } }
  return { h: H, n: N, c: C };
}
