// Ortak araçlar: rastgele sayı, döşenebilir gürültü, yol (düz / kurp) ve geometri kurucuları. Birim: metre.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export const rng = (a) => () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Kenarları birleşen gürültü: u,v 0..1 arası; px, py ilk kattaki hücre sayısı. */
export function noise(seed, px, py, oct = 4) {
  const r = rng(seed), K = [];
  for (let o = 0; o < oct; o++) { const w = px << o, h = py << o; K.push({ w, h, d: Float32Array.from({ length: w * h }, r) }); }
  return (u, v) => {
    let s = 0, a = .5, n = 0;
    for (const { w, h, d } of K) {
      const x = (u - Math.floor(u)) * w, y = (v - Math.floor(v)) * h, i = Math.floor(x) % w, j = Math.floor(y) % h, i1 = (i + 1) % w, j1 = (j + 1) % h;
      let fx = x - Math.floor(x), fy = y - Math.floor(y); fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy);
      s += a * mix(mix(d[j * w + i], d[j * w + i1], fx), mix(d[j1 * w + i], d[j1 * w + i1], fx), fy); n += a; a *= .5;
    }
    return s / n;
  };
}

/** Kenarları birleşen hücre deseni (taneler): [en yakın uzaklık, ikinciyle fark, tane kimliği]. */
export function cells(seed, n) {
  const r = rng(seed), P = Array.from({ length: n * n }, () => [r(), r(), r()]);
  return (u, v) => {
    const x = (u - Math.floor(u)) * n, y = (v - Math.floor(v)) * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0;
    for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) {
      const c = P[((j + q + n) % n) * n + (i + p + n) % n], d = Math.hypot(i + p + c[0] - x, j + q + c[1] - y);
      if (d < a) { b = a; a = d; id = c[2]; } else if (d < b) b = d;
    }
    return [a, b - a, id];
  };
}

/** Hattın ekseni. s: hat boyunca (0 = ön kesit), u: eksenden sağa, v: yukarı. R verilirse sola kurp. */
export class Yol {
  constructor(L, R = 0) {
    this.L = L; this.R = R; this.dx = 0; this.dz = L / 2;
    if (R) { const a = L / R; this.dx = R * (1 - Math.cos(a)) / 2; this.dz = R * Math.sin(a) / 2; }
  }
  nokta(s, u, v, out = new THREE.Vector3()) {
    if (!this.R) return out.set(u, v, this.dz - s);
    const a = s / this.R; return out.set(-this.R + (this.R + u) * Math.cos(a) + this.dx, v, this.dz - (this.R + u) * Math.sin(a));
  }
  aci(s) { return this.R ? s / this.R : 0; }
  /** Yerel parçayı (x sağ, y yukarı, z geriye) hat üstüne koyan matris. */
  matris(s, u, v, q = null, k = null) {
    const m = new THREE.Matrix4(), d = _q.setFromAxisAngle(_y, this.aci(s)).clone(); if (q) d.multiply(q);
    return m.compose(this.nokta(s, u, v, _p), d, k || _bir);
  }
  /** Düz uzayda (z = -s) kurulmuş geometriyi hatta uydurur. */
  buk(g) {
    const P = g.attributes.position, N = g.attributes.normal, p = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      const s = -P.getZ(i), a = this.aci(s); this.nokta(s, P.getX(i), P.getY(i), p); P.setXYZ(i, p.x, p.y, p.z);
      if (N && a) { const x = N.getX(i), z = N.getZ(i); N.setXYZ(i, x * Math.cos(a) + z * Math.sin(a), N.getY(i), -x * Math.sin(a) + z * Math.cos(a)); }
    }
    return g;
  }
}
const _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _bir = new THREE.Vector3(1, 1, 1);

/** Üçgen listesinden geometri. */
export function soup(pos, uv) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
export const crease = (g, a = .6) => toCreasedNormals(g, a);
/** Bütün geometriler aynı özniteliklerle birleşsin: position, normal, uv, color. */
export function tam(g, renk = [1, 1, 1]) {
  if (g.index) g = g.toNonIndexed(); if (!g.attributes.normal) g.computeVertexNormals(); const n = g.attributes.position.count;
  if (!g.attributes.uv) kutuUV(g, 1); if (!g.attributes.color) { const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(renk, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
export const birles = (L) => mergeGeometries(L.map(g => tam(g)));
/** Yüzün baktığı yöne göre düzlemsel kaplama; k: 1 m'deki doku sayısı. */
export function kutuUV(g, k = 1) {
  if (!g.attributes.normal) g.computeVertexNormals(); const P = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const x = Math.abs(N.getX(i)), y = Math.abs(N.getY(i)), z = Math.abs(N.getZ(i)), a = P.getX(i), b = P.getY(i), c = P.getZ(i);
    uv.set(y >= x && y >= z ? [a * k, c * k] : x > z ? [c * k, b * k] : [a * k, b * k], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
/** Kapalı kesiti (saat yönünün tersine [x,y]) z boyunca çeker: z = -s0 ... -s1. Alınlar kapanır. */
export function cek(kesit, s0, s1, adim, { alin = true, uvBoy = 1, aci = .55, kUV = null } = {}) {
  const n = kesit.length, arc = [0]; for (let i = 0; i < n; i++) { const a = kesit[i], b = kesit[(i + 1) % n]; arc.push(arc[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const T = arc[n], m = Math.max(1, Math.round((s1 - s0) / adim)), pos = [], uv = [];
  for (let j = 0; j < m; j++) { const za = mix(s0, s1, j / m), zb = mix(s0, s1, (j + 1) / m); for (let i = 0; i < n; i++) { const a = kesit[i], b = kesit[(i + 1) % n], ua = arc[i] / T, ub = arc[i + 1] / T; pos.push(a[0], a[1], -za, a[0], a[1], -zb, b[0], b[1], -zb, a[0], a[1], -za, b[0], b[1], -zb, b[0], b[1], -za); uv.push(ua, za / uvBoy, ua, zb / uvBoy, ub, zb / uvBoy, ua, za / uvBoy, ub, zb / uvBoy, ub, za / uvBoy); } }
  const govde = crease(soup(pos, uv), aci); if (kUV) kutuUV(govde, kUV); if (!alin) return { govde };
  const F = THREE.ShapeUtils.triangulateShape(kesit.map(p => new THREE.Vector2(...p)), []), A = []; for (const [a, b, c] of F) { for (const q of [a, b, c]) A.push(...kesit[q], -s0); for (const q of [a, c, b]) A.push(...kesit[q], -s1); }
  const al = soup(A); al.computeVertexNormals(); kutuUV(al, kUV || 1); return { govde, alin: al };
}
/** x boyunca değişen kesit (travers gövdesi): istasyon = [x, [[z,y]...]] */
export function loft(ist, aci = .5) {
  const pos = [], q = (x, p) => pos.push(x, p[1], p[0]);
  for (let i = 0; i < ist.length - 1; i++) { const [xa, A] = ist[i], [xb, B] = ist[i + 1], n = A.length; for (let k = 0; k < n; k++) { const l = (k + 1) % n; q(xa, A[k]); q(xb, B[l]); q(xb, B[k]); q(xa, A[k]); q(xa, A[l]); q(xb, B[l]); } }
  for (const [e, ters] of [[0, 1], [ist.length - 1, 0]]) { const [x, A] = ist[e]; for (let k = 1; k < A.length - 1; k++) { q(x, A[0]); q(x, A[ters ? k + 1 : k]); q(x, A[ters ? k : k + 1]); } }
  return crease(soup(pos), aci);
}
/** Kesik kenarlı kutu (pahlı): merkez altta. */
export function kutu(w, h, d, p = .002) {
  const y = (k) => [[-w / 2 + k, -d / 2 + k], [w / 2 - k, -d / 2 + k], [w / 2 - k, d / 2 - k], [-w / 2 + k, d / 2 - k]], pos = [], H = [[0, 0], [h - p, 0], [h, p]];
  for (let i = 0; i < 2; i++) { const A = y(H[i][1]), B = y(H[i + 1][1]); for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; pos.push(A[k][0], H[i][0], A[k][1], B[k][0], H[i + 1][0], B[k][1], B[l][0], H[i + 1][0], B[l][1], A[k][0], H[i][0], A[k][1], B[l][0], H[i + 1][0], B[l][1], A[l][0], H[i][0], A[l][1]); } }
  const T = y(p); for (const k of [0, 2, 1, 0, 3, 2]) pos.push(T[k][0], h, T[k][1]); const g = soup(pos); g.computeVertexNormals(); return g;
}
export function silindir(r0, r1, h, n = 12, y = 0) { const g = new THREE.CylinderGeometry(r1, r0, h, n); g.translate(0, y + h / 2, 0); return g; }
export function boru(P, r, n = 40, k = 7, kapali = false) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(...p)), kapali, 'centripetal'), n, r, k, kapali); }
/** İki nokta arasında düz boru. */
export function cubuk(a, b, r, k = 8) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), k); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_y, d.normalize())); return g.translate(...A.add(B).multiplyScalar(.5).toArray()); }

/** Eşit dağılmış noktalar (Poisson). per: z yönünde döşenebilir. */
export function poisson(seed, W, H, r, per = false, dene = 9) {
  const R = rng(seed), c = r / Math.SQRT2, gw = Math.ceil(W / c), gh = per ? Math.floor(H / c) : Math.ceil(H / c), ch = per ? H / gh : c, G = new Int32Array(gw * gh).fill(-1), P = [], A = [];
  const koy = (x, y) => { const i = Math.min(gw - 1, Math.floor(x / c)), j = Math.min(gh - 1, Math.floor(y / ch)); G[j * gw + i] = P.length; A.push(P.length); P.push([x, y]); }; koy(W * R(), H * R());
  while (A.length) {
    const k = Math.floor(R() * A.length), p = P[A[k]]; let ok = false;
    for (let t = 0; t < dene; t++) {
      const a = R() * 6.2832, d = r * (1 + .35 * R()), x = p[0] + d * Math.cos(a); let y = p[1] + d * Math.sin(a); if (x < 0 || x >= W) continue; if (per) y = (y + H) % H; else if (y < 0 || y >= H) continue;
      const i = Math.floor(x / c), j = Math.floor(y / ch); let bos = true;
      for (let v = -2; v <= 2 && bos; v++) for (let u = -2; u <= 2; u++) { const ii = i + u; let jj = j + v; if (ii < 0 || ii >= gw) continue; if (per) jj = (jj + gh) % gh; else if (jj < 0 || jj >= gh) continue; const q = G[jj * gw + ii]; if (q < 0) continue; let dy = Math.abs(P[q][1] - y); if (per) dy = Math.min(dy, H - dy); if ((P[q][0] - x) ** 2 + dy * dy < r * r) { bos = false; break; } }
      if (bos) { koy(x, y); ok = true; break; }
    }
    if (!ok) { A[k] = A[A.length - 1]; A.pop(); }
  }
  return P;
}
