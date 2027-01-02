// Ray ekseni: ham OSM noktaları → merkezcil Catmull-Rom → 2 m'lik yay uzunluğu örnekleri → teğet yumuşatma → eğrilik, dever, eğim.
import { clamp, lerp, smooth, mod } from '../core/util.js';

export const STEP = 2; // örnek aralığı, metre

function centripetal(P, out) { // P: [x, y, z][]; ham aralık ~10 m, her parça 5'e bölünür
  const n = P.length, g = i => i < 0 ? P[0].map((v, k) => 2 * v - P[1][k]) : i >= n ? P[n - 1].map((v, k) => 2 * v - P[n - 2][k]) : P[i];
  const idx = [];
  for (let i = 0; i < n - 1; i++) {
    idx.push(out.length); const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
    const K = (p, q) => Math.max(1e-3, Math.sqrt(Math.hypot(p[0] - q[0], p[2] - q[2]))), t1 = K(a, b), t2 = t1 + K(b, c), t3 = t2 + K(c, d), m = Math.max(1, Math.round(Math.hypot(b[0] - c[0], b[2] - c[2]) / STEP));
    const L = (p, q, u, v, t) => [0, 1, 2].map(k => (p[k] * (v - t) + q[k] * (t - u)) / (v - u));
    for (let j = 0; j < m; j++) { const t = t1 + (t2 - t1) * j / m, A1 = L(a, b, 0, t1, t), A2 = L(b, c, t1, t2, t), A3 = L(c, d, t2, t3, t), B1 = L(A1, A2, 0, t2, t), B2 = L(A2, A3, t1, t3, t); out.push(L(B1, B2, t1, t2, t)); }
  }
  idx.push(out.length); out.push(P[n - 1].slice()); return idx;
}
/** Uçlarda yansıtmalı Gauss süzgeci; sigma örnek sayısı cinsinden. */
export function gauss(A, sigma) {
  const w = Math.ceil(sigma * 2.6), K = []; let sum = 0; for (let i = -w; i <= w; i++) { const v = Math.exp(-.5 * (i / sigma) ** 2); K.push(v); sum += v; }
  const n = A.length, o = new Float64Array(n), at = i => i < 0 ? 2 * A[0] - A[Math.min(n - 1, -i)] : i >= n ? 2 * A[n - 1] - A[Math.max(0, 2 * n - 2 - i)] : A[i];
  for (let i = 0; i < n; i++) { let s = 0; if (i >= w && i < n - w) for (let k = -w; k <= w; k++) s += A[i + k] * K[k + w]; else for (let k = -w; k <= w; k++) s += at(i + k) * K[k + w]; o[i] = s / sum; } return o;
}

export class RouteSpline {
  /**
   * @param {object} d hat.json girdisi { s0, ds, p, tunel, ist }
   * @param {object} line config/lines.js kaydı
   */
  constructor(d, line) {
    this.line = line; const raw = []; let x = 0, n = 0, h = 0;
    for (let i = 0; i < d.p.length; i += 3) { x += d.p[i]; n += d.p[i + 1]; h += d.p[i + 2]; raw.push([x / 10, h / 100, -n / 10]); }
    // hattın ucunda yinelenen noktalar varsa (son durakta peronun yarısı) teğet doğrultusunda uzatılır
    const ext = A => { let k = 0; while (k < A.length - 9 && Math.hypot(A[k][0] - A[k + 1][0], A[k][2] - A[k + 1][2]) < 2) k++; if (!k) return; const a = A[k], b = A[k + 8], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; for (let i = k - 1; i >= 0; i--) { const q = (k - i) * d.ds; A[i] = [a[0] - (b[0] - a[0]) / l * q, a[1], a[2] - (b[2] - a[2]) / l * q]; } }; ext(raw); raw.reverse(); ext(raw); raw.reverse();
    // son durakların ardında en az 340 m kuyruk: dizinin tamamı perona yanaşabilsin diye hat, ucundaki teğetle düz uzatılır
    const S = d.ist.map(q => q.s), e0 = Math.min(...S) - d.s0, e1 = d.s0 + (raw.length - 1) * d.ds - Math.max(...S), tail = need => { const k = Math.ceil(Math.max(0, need) / d.ds); if (!k) return 0; const a = raw[raw.length - 1], b = raw[raw.length - 1 - Math.round(80 / d.ds)], l = Math.hypot(a[0] - b[0], a[2] - b[2]) || 1; for (let i = 1; i <= k; i++) raw.push([a[0] + (a[0] - b[0]) / l * i * d.ds, a[1], a[2] + (a[2] - b[2]) / l * i * d.ds]); return k; };
    tail(340 - e1); raw.reverse(); const k0 = tail(340 - e0); raw.reverse(); if (k0) d = { ...d, s0: d.s0 - k0 * d.ds }; this.tail = k0;
    this.raw = raw; this.build(raw, d);
  }
  build(raw, d) {
    const F = [], idx = centripetal(raw, F), arc = [0]; for (let i = 1; i < F.length; i++) arc.push(arc[i - 1] + Math.hypot(F[i][0] - F[i - 1][0], F[i][2] - F[i - 1][2]));
    const len = arc[arc.length - 1]; let N = Math.floor(len / STEP) + 1; const X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N);
    for (let i = 0, j = 0; i < N; i++) { const s = i * STEP; while (j < arc.length - 2 && arc[j + 1] < s) j++; const f = (s - arc[j]) / (arc[j + 1] - arc[j] || 1); X[i] = lerp(F[j][0], F[j + 1][0], f); Y[i] = lerp(F[j][1], F[j + 1][1], f); Z[i] = lerp(F[j][2], F[j + 1][2], f); }
    this.N = N; this.len = (N - 1) * STEP; const sm = 6; // 12 m: izleme pürüzü gider, kurp yerinde kalır
    this.X = gauss(X, sm); this.Z = gauss(Z, sm); this.Y = gauss(Y, 18);
    // izlemedeki kırıklar: 300 m'den dar kurplar yerel olarak gevşetilir (ağırlıklı geniş süzgeç), hattın geri kalanı yerinde kalır
    this.relaxed = 0; for (let pass = 0; pass < 14; pass++) { const W = new Float64Array(N); let bad = 0; for (let i = 2; i < N - 2; i++) { const a = Math.atan2(this.X[i] - this.X[i - 2], -(this.Z[i] - this.Z[i - 2])), b = Math.atan2(this.X[i + 2] - this.X[i], -(this.Z[i + 2] - this.Z[i])), k = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) / (2 * STEP); if (k > 1 / 300) { W[i] = 1; bad++; } } if (!bad) break; this.relaxed = pass + 1; for (let i = 1; i < N; i++) W[i] = Math.max(W[i], W[i - 1] - .016); for (let i = N - 2; i >= 0; i--) W[i] = Math.max(W[i], W[i + 1] - .016); const gx = gauss(this.X, 26), gz = gauss(this.Z, 26), w = gauss(W, 8); for (let i = 0; i < N; i++) if (w[i] > 1e-4) { this.X[i] = lerp(this.X[i], gx[i], Math.min(1, w[i])); this.Z[i] = lerp(this.Z[i], gz[i], Math.min(1, w[i])); } }
    // yumuşatma yay uzunluğunu az da olsa değiştirir: ikinci kez eşit 2 m'ye örneklenir (boji aralığı ve hız doğru kalsın)
    const A2 = new Float64Array(N); for (let i = 1; i < N; i++) A2[i] = A2[i - 1] + Math.hypot(this.X[i] - this.X[i - 1], this.Z[i] - this.Z[i - 1]); const n2 = Math.floor(A2[N - 1] / STEP) + 1, r2 = A => { const o = new Float64Array(n2); for (let i = 0, j = 0; i < n2; i++) { const s = i * STEP; while (j < N - 2 && A2[j + 1] < s) j++; o[i] = lerp(A[j], A[j + 1], clamp((s - A2[j]) / (A2[j + 1] - A2[j] || 1), 0, 1)); } return o; }; this.X = r2(this.X); this.Y = r2(this.Y); this.Z = r2(this.Z); const s2 = s => { const t = clamp(s / STEP, 0, N - 1.0001), i = t | 0; return lerp(A2[i], A2[i + 1], t - i); }; N = this.N = n2; this.len = (N - 1) * STEP;
    // yön, eğrilik: eğrilik 24 m ile yumuşatılır, böylece doğrudan kurba klotoit benzeri geçilir
    const H = new Float64Array(N); for (let i = 0; i < N; i++) { const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1); H[i] = Math.atan2(this.X[b] - this.X[a], -(this.Z[b] - this.Z[a])); }
    for (let i = 1; i < N; i++) H[i] = H[i - 1] + Math.atan2(Math.sin(H[i] - H[i - 1]), Math.cos(H[i] - H[i - 1]));
    this.H = gauss(H, 5); const K = new Float64Array(N); for (let i = 1; i < N - 1; i++) K[i] = (this.H[i + 1] - this.H[i - 1]) / (2 * STEP); K[0] = K[1]; K[N - 1] = K[N - 2]; this.K = gauss(K, 12);
    const G = new Float64Array(N); for (let i = 1; i < N - 1; i++) G[i] = (this.Y[i + 1] - this.Y[i - 1]) / (2 * STEP); G[0] = G[1]; G[N - 1] = G[N - 2]; this.G = G;
    // ham parametre (eski kilometraj) → yay uzunluğu; duraklar ve tünel ağızları eksene oturur
    const toArc = s => { const t = clamp((s - d.s0) / d.ds, 0, raw.length - 1.0001), i = Math.floor(t), a = arc[idx[i]], b = arc[idx[Math.min(raw.length - 1, i + 1)]]; return clamp(lerp(a, b, t - i), 0, this.len); };
    this.toArc = toArc; this.stations = d.ist.map((q, i) => ({ i, name: q.ad, s: toArc(q.s), transfers: q.tr, under: !!q.yer }));
    this.tunnels = d.tunel.map(([a, b]) => [a < -1e3 ? -1 : toArc(a), b > 5e5 ? this.len + 1 : toArc(b)]);
    for (const st of this.stations) { const i = Math.round(st.s / STEP); st.x = this.X[i]; st.y = this.Y[i]; st.z = this.Z[i]; }
    // dever: hat hızında dengeleyici dever, en çok 110 mm; duraklarda sıfırlanır, geçişi eğrilikle birlikte yumuşar
    const C = new Float64Array(N), v = this.line.vline / 3.6; for (let i = 0; i < N; i++) { const s = i * STEP, e = clamp(this.K[i] * v * v / 9.81 * 1.5 * .55, -.11, .11); let w = 1; for (const st of this.stations) { const a = Math.abs(s - st.s); if (a < this.line.platform / 2 + 90) { w = smooth(this.line.platform / 2 + 5, this.line.platform / 2 + 90, a); break; } } C[i] = Math.asin(e * w / 1.5); } this.C = gauss(C, 10);
    this.half = new Float64Array(N); for (let i = 0; i < N; i++) this.half[i] = this._half(i * STEP); this.half = gauss(this.half, 14);
    this.grid = new Map(); for (let i = 0; i < N; i += 4) { const k = this._key(this.X[i], this.Z[i]); const l = this.grid.get(k); l ? l.push(i) : this.grid.set(k, [i]); }
    return this;
  }
  _key(x, z) { return Math.floor(x / 64) * 65536 + Math.floor(z / 64); }
  _half(s) { // iki hattın ekseninden uzaklığı: durakta ada peron için açılır
    const L = this.line; if (L.halfConst) return L.halfConst; const T = this.inTunnel(s), base = T ? L.halfTunnel : L.half; let h = base, near = 1e9, st = null; for (const q of this.stations) { const a = Math.abs(q.s - s); if (a < near) { near = a; st = q; } }
    const wide = st && (st.under ? L.halfUnder : L.halfStation); h = lerp(wide, base, smooth(L.platform / 2 + 12, L.platform / 2 + 170, near));
    if (!T) for (const [a, b] of this.tunnels) { const e = Math.min(Math.abs(s - a), Math.abs(s - b)); if (e < 220) h = Math.max(h, lerp(L.halfTunnel, L.half, smooth(20, 220, e))); } return h;
  }
  inTunnel(s, m = 0) { for (const [a, b] of this.tunnels) if (s > a + m && s < b - m) return true; return false; }
  /** En yakın tünel ağzına işaretli uzaklık: içeride +, dışarıda −. */
  tunnelDepth(s) { let d = -1e9; for (const [a, b] of this.tunnels) d = Math.max(d, Math.min(s - a, b - s)); return d; }
  stationAt(s, pad = 0) { for (const q of this.stations) if (Math.abs(q.s - s) <= this.line.platform / 2 + pad) return q; return null; }
  val(A, s) { const t = clamp(s / STEP, 0, this.N - 1.0001), i = t | 0, f = t - i; return A[i] + (A[i + 1] - A[i]) * f; }
  /** Eksenin s noktasındaki durumu. Uçların dışında teğet boyunca uzar. */
  at(s, o = {}) {
    const q = clamp(s, 0, this.len), t = Math.min(q / STEP, this.N - 1.0001), i = t | 0, f = t - i, j = i + 1;
    // konum: komşu teğetlerle kübik Hermite; 2 m'lik kirişler gözle görülmez
    const h = o.h = this.H[i] + (this.H[j] - this.H[i]) * f, f2 = f * f, f3 = f2 * f, a = 2 * f3 - 3 * f2 + 1, b = f3 - 2 * f2 + f, c = 3 * f2 - 2 * f3, d = f3 - f2;
    o.x = a * this.X[i] + b * STEP * Math.sin(this.H[i]) + c * this.X[j] + d * STEP * Math.sin(this.H[j]); o.z = a * this.Z[i] - b * STEP * Math.cos(this.H[i]) + c * this.Z[j] - d * STEP * Math.cos(this.H[j]);
    o.y = this.Y[i] + (this.Y[j] - this.Y[i]) * f; o.k = this.K[i] + (this.K[j] - this.K[i]) * f; o.c = this.C[i] + (this.C[j] - this.C[i]) * f; o.g = this.G[i] + (this.G[j] - this.G[i]) * f; o.half = this.half[i] + (this.half[j] - this.half[i]) * f; o.s = s;
    if (s !== q) { const e = s - q; o.x += Math.sin(h) * e; o.z -= Math.cos(h) * e; o.y += o.g * e; } return o;
  }
  /** (s, u, v) → dünya: u sağa, v ray üstünden yukarı; dever kendi hattının ekseni çevresinde döner. */
  point(s, u, v, track = null, out = [0, 0, 0], o = this._o || (this._o = {})) {
    this.at(s, o); const u0 = track === null ? 0 : track, du = u - u0, k = track === null ? 0 : o.c /* dever her hattın kendi yatağındadır; peron, duvar, çit düz durur */, cc = Math.cos(k), sc = Math.sin(k), w = u0 + du * cc + v * sc * 1, y = v * cc - du * sc; out[0] = o.x + Math.cos(o.h) * w; out[1] = o.y + y; out[2] = o.z + Math.sin(o.h) * w; return out;
  }
  trackU(s, dir) { return dir * this.val(this.half, s); }
  /** Her hattın kendi yay uzunluğu (kurpta dış ray daha uzundur): vagon aralıkları buna göre sabit kalır. */
  trackArc(dir) { const k = dir > 0 ? 'TA1' : 'TA0'; if (this[k]) return this[k]; const A = new Float64Array(this.N); let px = 0, py = 0, pz = 0; for (let i = 0; i < this.N; i++) { const u = dir * this.half[i], x = this.X[i] + Math.cos(this.H[i]) * u, z = this.Z[i] + Math.sin(this.H[i]) * u, y = this.Y[i]; if (i) A[i] = A[i - 1] + Math.hypot(x - px, y - py, z - pz); px = x; py = y; pz = z; } return this[k] = A; }
  /** s'den (eksen) başlayıp hat boyunca `dist` metre giden noktanın eksen yay uzunluğu. */
  along(s, dist, dir) { const A = this.trackArc(dir), t = clamp(s / STEP, 0, this.N - 1.0001), i0 = t | 0, want = A[i0] + (A[i0 + 1] - A[i0]) * (t - i0) + dist; let i = clamp(i0 + Math.trunc(dist / STEP), 0, this.N - 2); while (i < this.N - 2 && A[i + 1] < want) i++; while (i > 0 && A[i] > want) i--; return (i + (want - A[i]) / (A[i + 1] - A[i])) * STEP; }
  /** Haritadaki bir noktaya en yakın yay uzunluğu ve yanal uzaklık (sağ +). `r` metreden uzaksa null. */
  nearest(x, z, r = 64) {
    let b = -1, bd = r * r; const ci = Math.floor(x / 64), cj = Math.floor(z / 64), m = Math.ceil(r / 64);
    for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) { const L = this.grid.get((ci + i) * 65536 + cj + j); if (L) for (const k of L) { const d = (this.X[k] - x) ** 2 + (this.Z[k] - z) ** 2; if (d < bd) { bd = d; b = k; } } }
    if (b < 0) return null; const h = this.H[b], dx = x - this.X[b], dz = z - this.Z[b], ds = dx * Math.sin(h) - dz * Math.cos(h), s = clamp(b * STEP + ds, 0, this.len), i = Math.min(this.N - 1, Math.round(s / STEP)), hh = this.H[i];
    return { s, u: (x - this.X[i]) * Math.cos(hh) + (z - this.Z[i]) * Math.sin(hh), i, d: Math.sqrt(bd) };
  }
  /** Dünya noktası → (s, u), yerel adımla kesinleştirilir. */
  project(x, z, s0) { let s = s0; const o = {}; for (let k = 0; k < 5; k++) { this.at(s, o); s = clamp(s + ((x - o.x) * Math.sin(o.h) - (z - o.z) * Math.cos(o.h)) / Math.max(.3, 1 - o.k * ((x - o.x) * Math.cos(o.h) + (z - o.z) * Math.sin(o.h))), 0, this.len); } this.at(s, o); return { s, u: (x - o.x) * Math.cos(o.h) + (z - o.z) * Math.sin(o.h) }; }
  next(s, dir) { let b = null; for (const q of this.stations) if ((q.s - s) * dir > 2 && (!b || (q.s - b.s) * dir < 0)) b = q; return b; }
}
/** Ham noktaların yumuşatılmış eksene uzaklığı: [ortanca, %99, en çok]. */
export function rawOffsets(spline, pts) { const D = []; for (const [x, , z] of pts) { const q = spline.nearest(x, z, 200); if (q) D.push(Math.abs(spline.project(x, z, q.s).u)); } D.sort((a, b) => a - b); const at = f => D.length ? D[Math.min(D.length - 1, Math.floor(D.length * f))] : 0; return { median: at(.5), p99: at(.99), max: at(1), n: D.length }; }
export const wrapPi = a => mod(a + Math.PI, 2 * Math.PI) - Math.PI;
