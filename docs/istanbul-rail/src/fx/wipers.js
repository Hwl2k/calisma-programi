// Cam sileceği: mil çevresinde gerçekten dönen kol ve lastik. Her köşe ön camın eğri yüzeyine oturtulur; süpürülen açı aralığı
// yağmur maskesine aynen verilir, bu yüzden temizlenen iz lastiğin geçtiği yerle birebir aynıdır.
import { THREE } from '../core/jsmRegistry.js';
import { clamp } from '../core/util.js';

/** piv: mil yerleri (aracın yerel x, y'si); r0–r1: lastiğin yarıçap aralığı; a0–a1: park ve dönüş açısı (radyan, +x'ten saat yönünün tersine). */
export const WIPER = {
  MR: { piv: [[-.709, 2.115], [.019, 2.115]], r0: .07, r1: .765, a0: .075, a1: 1.72 },
  M4: { piv: [[0, 1.66]], r0: .36, r1: 1.24, a0: .6, a1: 2.54 }
};
export const WIPER_MODES = [{ name: 'Kapalı', T: 1.5, wait: 0 }, { name: 'Fasılalı', T: 1.4, wait: 3.4 }, { name: 'Yavaş', T: 1.5, wait: 0 }, { name: 'Hızlı', T: .84, wait: 0 }];

/** Ön camın dış yüzeyi için pürüzsüz z = f(x, y). Köşelere en küçük kareler yöntemiyle oturtulur; cam dışına da (mil yatağı) düzgün uzar. */
export function glassSurface(geo) {
  const P = geo.attributes.position, I = geo.index, pts = new Set(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < I.count; i += 3) { const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; a.fromBufferAttribute(P, t[0]); b.fromBufferAttribute(P, t[1]); c.fromBufferAttribute(P, t[2]); n.subVectors(b, a).cross(c.clone().sub(a)); const l = n.length(); if (l > 1e-9 && n.z / l < -.3) t.forEach(k => pts.add(k)); }
  const B = (x, y) => { const v = y - 2.4, q = x * x; return [1, v, v * v, q, q * v, q * q, q * q * q]; }, N = 7, M = Array.from({ length: N }, () => new Float64Array(N + 1)); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (const k of pts) { const x = P.getX(k), y = P.getY(k), z = P.getZ(k), e = B(x, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let i = 0; i < N; i++) { for (let j = 0; j < N; j++) M[i][j] += e[i] * e[j]; M[i][N] += e[i] * z; } }
  for (let i = 0; i < N; i++) { M[i][i] += 1e-7; let p = i; for (let j = i + 1; j < N; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; for (let j = 0; j < N; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k <= N; k++) M[j][k] -= f * M[i][k]; } }
  const C = M.map((r, i) => r[N] / r[i]), f = (x, y) => { const e = B(x, y); let s = 0; for (let i = 0; i < N; i++) s += C[i] * e[i]; return s; }; let err = 0; for (const k of pts) err = Math.max(err, Math.abs(f(P.getX(k), P.getY(k)) - P.getZ(k)));
  return { f, err, x0, x1, y0, y1, grad: (x, y) => { const h = 1e-3; return [(f(x + h, y) - f(x - h, y)) / (2 * h), (f(x, y + h) - f(x, y - h)) / (2 * h)]; } };
}

export class Wipers {
  /** old: eski modelin silecek parçası; boya ve malzeme verisi ondan alınır. */
  constructor(lineId, glass, old) {
    this.d = WIPER[lineId]; this.S = glassSurface(glass); this.mode = 0; this.phase = 0; this.wait = 0; this.a = this.d.a0; this.lo = this.hi = this.a; this.way = 1; this.ev = ''; this.moved = false; this.L = []; this.NL = []; this.W = []; this.I = []; this.build();
    const n = this.W.length, g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (const k in old.attributes) { if (g.attributes[k]) continue; const s = old.attributes[k], A = new s.array.constructor(n * s.itemSize); for (let i = 0; i < n; i++) for (let j = 0; j < s.itemSize; j++) A[i * s.itemSize + j] = s.array[j]; g.setAttribute(k, new THREE.BufferAttribute(A, s.itemSize, s.normalized)); }
    g.setIndex(this.I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.3, -11.2), 2); this.place();
  }
  /** Yerel kutular: r kol boyunca, w enine, h camdan uzaklık. */
  build() {
    const { piv, r0, r1 } = this.d, q = (w, c, n) => { const k = this.W.length, e = [c[1].map((v, i) => v - c[0][i]), c[3].map((v, i) => v - c[0][i])], x = [e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]], up = x[0] * n[0] + x[1] * n[1] + x[2] * n[2] > 0; for (const p of c) { this.L.push(p); this.NL.push(n); this.W.push(w); } this.I.push(...(up ? [k, k + 2, k + 1, k, k + 3, k + 2] : [k, k + 1, k + 2, k, k + 2, k + 3])); }; // (r, w, h) sol elli: dönüş yönü ters
    const bar = (w, a, b, n, wa, wb, h0a, h1a, h0b, h1b) => { const m = (x, y, t) => x + (y - x) * t; for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n, ra = m(a, b, t), rb = m(a, b, u), A = m(wa, wb, t) / 2, B = m(wa, wb, u) / 2, l0 = m(h0a, h0b, t), l1 = m(h0a, h0b, u), t0 = m(h1a, h1b, t), t1 = m(h1a, h1b, u); q(w, [[ra, -A, t0], [rb, -B, t1], [rb, B, t1], [ra, A, t0]], [0, 0, 1]); q(w, [[ra, -A, l0], [rb, -B, l1], [rb, B, l1], [ra, A, l0]], [0, 0, -1]); q(w, [[ra, A, l0], [rb, B, l1], [rb, B, t1], [ra, A, t0]], [0, 1, 0]); q(w, [[ra, -A, l0], [rb, -B, l1], [rb, -B, t1], [ra, -A, t0]], [0, -1, 0]); } q(w, [[a, -wa / 2, h0a], [a, wa / 2, h0a], [a, wa / 2, h1a], [a, -wa / 2, h1a]], [-1, 0, 0]); q(w, [[b, -wb / 2, h0b], [b, wb / 2, h0b], [b, wb / 2, h1b], [b, -wb / 2, h1b]], [1, 0, 0]); };
    piv.forEach((_, w) => { const mid = (r0 + r1) / 2; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, b = (i + 1) / 10 * 6.2832, R = .03, p = (t, h) => [Math.cos(t) * R, Math.sin(t) * R, h], c = (a + b) / 2; q(w, [p(a, -.01), p(b, -.01), p(b, .042), p(a, .042)], [Math.cos(c), Math.sin(c), 0]); q(w, [[0, 0, .042], p(a, .042), p(b, .042), [0, 0, .042]], [0, 0, 1]); } bar(w, -.02, mid, 7, .030, .016, .024, .040, .022, .034); bar(w, mid - .05, mid + .05, 1, .020, .020, .014, .034, .014, .034); bar(w, r0, r1, 14, .013, .013, .011, .020, .011, .020); bar(w, r0, r1, 14, .005, .005, .001, .012, .001, .012); });
  }
  /** Kolu o anki açıya göre cam yüzeyine yerleştirir. */
  place() { const P = this.geo.attributes.position, N = this.geo.attributes.normal, c = Math.cos(this.a), s = Math.sin(this.a), { f } = this.S; for (let i = 0; i < this.W.length; i++) { const v = this.d.piv[this.W[i]], [r, w, h] = this.L[i], n = this.NL[i], x = v[0] + r * c - w * s, y = v[1] + r * s + w * c, [gx, gy] = this.S.grad(x, y), l = 1 / Math.hypot(gx, gy, 1); P.setXYZ(i, x + gx * l * h, y + gy * l * h, f(x, y) - l * h); const tx = c * n[0] - s * n[1], ty = s * n[0] + c * n[1]; N.setXYZ(i, tx + gx * l * n[2], ty + gy * l * n[2], gx * tx + gy * ty - l * n[2]); } P.needsUpdate = N.needsUpdate = true; }
  /** Lastiğin ucu (öz denetim için gerçek köşe konumundan). */
  tip(w = 0) { const P = this.geo.attributes.position; let b = -1, bi = 0; for (let i = 0; i < this.W.length; i++) if (this.W[i] === w && this.L[i][0] > b) { b = this.L[i][0]; bi = i; } return [P.getX(bi), P.getY(bi)]; }
  get moving() { return this.phase > 0 || this.mode > 0 && this.wait <= 0; }
  update(dt) {
    const d = this.d, M = WIPER_MODES[this.mode]; this.ev = ''; this.lo = this.hi = this.a; this.moved = false; if (!this.mode && this.phase <= 0) { this.wait = 0; return; } if (this.phase <= 0 && this.wait > 0) { this.wait -= dt; return; }
    const o = this.phase, pa = this.a; this.phase += dt / (M.T || 1.5); let ex = null; if (o < .5 && this.phase >= .5) { ex = d.a1; this.ev = 'don'; } if (this.phase >= 1) { ex = d.a0; this.ev = 'park'; this.phase = this.mode && !M.wait ? this.phase % 1 : 0; this.wait = M.wait; }
    this.a = d.a0 + (d.a1 - d.a0) * (.5 - .5 * Math.cos(clamp(this.phase, 0, 1) * 6.28318)); this.way = this.phase < .5 ? 1 : -1; this.lo = Math.min(pa, this.a, ex ?? this.a); this.hi = Math.max(pa, this.a, ex ?? this.a); this.moved = true; this.place();
  }
}
