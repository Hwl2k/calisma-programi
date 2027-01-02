// Kırma taş kalıpları ve kuşbakışı izdüşümü: 3B taşlar (ballastStones.js) ile uzak zemin dokusu (pbrTextureAtlas.js) aynı kalıplardan çıkar.
import { THREE } from '../core/jsmRegistry.js';
import { poisson, range } from '../core/rng.js';

/** 3B taşların yakın / uzak menzili (m); altlarındaki zemin dokusu bu menzilde karartılır. */
export const STONE_RANGE = { value: new THREE.Vector2(10, 30) };
/** Taş rengi (sRGB): ray maketindeki kırma taş — gri, mavimsi koyu gri, morumsu ve kahverengi. */
export const STONE_RGB = [[146, 144, 141], [128, 127, 128], [108, 109, 113], [124, 116, 114], [90, 92, 98], [160, 155, 148], [113, 102, 101], [134, 123, 109]];
/** Kırma taş kalıpları: rastgele kırık düzlemlerin arasında kalan çok yüzlü gövdeler. kind: 20 yakın, 12 telefon, 8 uzak (sekiz yüzlü). → [{ ix, p }] */
export function protos(kind, r) {
  const V = THREE.Vector3; if (kind === 8) { const src = new THREE.OctahedronGeometry(1.18, 0), P = src.attributes.position, key = new Map(), pts = [], ix = []; for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => v.toFixed(3)).join(); if (!key.has(k)) { key.set(k, pts.length); pts.push(new V().fromBufferAttribute(P, i)); } ix.push(key.get(k)); } src.dispose(); return Array.from({ length: 9 }, () => ({ ix, p: pts.map(q => q.clone().multiplyScalar(range(r, .74, 1.2)).add(new V(range(r, -.16, .16), range(r, -.16, .16), range(r, -.16, .16)))) })); }
  return Array.from({ length: 9 }, () => crushed(r, kind === 20 ? 11 : 7));
}
function crushed(r, n) {
  const V = THREE.Vector3, D = [], F = [], p = [], ix = [], m = new THREE.Matrix3(); for (let t = 0; D.length < n && t < 400; t++) { const z = 2 * r() - 1, a = r() * 6.2832, q = Math.sqrt(1 - z * z), d = new V(q * Math.cos(a), z, q * Math.sin(a)); if (D.every(e => e.n.dot(d) < .76)) D.push({ n: d, d: range(r, .68, .98) }); } for (const a of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) D.push({ n: new V(...a), d: n > 8 ? 1.1 : .94 }); while (F.length < D.length) F.push([]);
  for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) for (let k = j + 1; k < D.length; k++) { const a = D[i], b = D[j], c = D[k]; m.set(...a.n.toArray(), ...b.n.toArray(), ...c.n.toArray()); if (Math.abs(m.determinant()) < 1e-4) continue; const v = new V(a.d, b.d, c.d).applyMatrix3(m.invert()); if (D.some(e => e.n.dot(v) > e.d + 1e-6)) continue; let id = p.findIndex(q => q.distanceToSquared(v) < 1e-8); if (id < 0) id = p.push(v) - 1; for (const f of [i, j, k]) if (!F[f].includes(id)) F[f].push(id); }
  F.forEach((L, f) => { if (L.length < 3) return; const c = L.reduce((s, i) => s.add(p[i]), new V()).multiplyScalar(1 / L.length), X = p[L[0]].clone().sub(c).normalize(), Y = D[f].n.clone().cross(X), g = i => { const w = p[i].clone().sub(c); return Math.atan2(w.dot(Y), w.dot(X)); }; L.sort((a, b) => g(a) - g(b)); for (let k = 1; k < L.length - 1; k++) ix.push(L[0], L[k], L[k + 1]); }); return { ix, p };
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
