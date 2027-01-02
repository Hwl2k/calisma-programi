// Bir arazi karosunun hesabı: yükseklik ağı ve zemin resmi. Çizim nesnesi üretmez; işçi çekirdekte de ana çekirdekte de aynı kod koşar.
import { clamp } from '../core/util.js';
import { hash2, mulberry32 } from '../core/rng.js';
import { canvas } from '../core/canvas.js';
import { sampleGroundHeight } from '../geo/dem.js';
import { loadTile, keyAt, tileIndex } from '../geo/buildingData.js';
import { enuToLatLon } from '../geo/enu.js';
import { troughStrips } from '../geo/underpasses.js';

export const GRID = 32;
/**
 * @param {object} J { x, z, size, res resim kenarı (piksel), sat: uydu parçası { im, x, z, w, h } ya da null }
 * @returns {{ P, No, T, H, b: [en alçak, en yüksek], cv }} cv: boyanmış çizim yüzeyi. Doku v ekseni resimle aynı yöndedir (çevrilmez).
 */
export function* groundTile(J, { route, dead = () => false }) {
  const { x, z, size } = J, N = GRID + 3, c = size / GRID, P = new Float32Array(N * N * 3), T = new Float32Array(N * N * 2), H = new Float32Array(N * N), No = new Int8Array(N * N * 4), b = [1e9, -1e9];
  for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { const X = x + (i - 1) * c, Z = z + (j - 1) * c; H[j * N + i] = sampleGroundHeight(X, Z); } if (j % 6 === 5) yield; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, sk = i === 0 || j === 0 || i === N - 1 || j === N - 1, u = clamp(i, 1, N - 2), v = clamp(j, 1, N - 2), q = v * N + u, y = H[q] - (sk ? size * .03 + 3 : 0); b[0] = Math.min(b[0], y); b[1] = Math.max(b[1], y); P[3 * k] = (u - 1) * c; P[3 * k + 1] = y; P[3 * k + 2] = (v - 1) * c; T[2 * k] = (u - 1) / GRID; T[2 * k + 1] = (v - 1) / GRID; const nx = (H[q - 1] - H[q + 1]) / (2 * c), nz = (H[q - N] - H[q + N]) / (2 * c), l = Math.hypot(nx, 1, nz); No[4 * k] = nx / l * 127; No[4 * k + 1] = 127 / l; No[4 * k + 2] = nz / l * 127; }
  yield; const keys = new Set(), data = []; if (size <= 1024) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]]) { const e = enuToLatLon(x + u * size, z + v * size), k = keyAt(e.lat, e.lon); if (tileIndex()[k]) keys.add(k); }
  if (keys.size) yield Promise.all([...keys].map(k => loadTile(k).then(r => { if (r) data.push(r); }, () => {}))); if (dead()) return null;
  const cv = canvas(J.res)[0]; yield* paintGround(cv, x, z, size, data, route, J.sat); if (dead()) return null;
  // alt geçit yarması: zemin resminde saydam bırakılır, çizimde o pikseller atılır
  const V = size <= 1024 ? troughStrips(x, z, x + size, z + size) : []; if (V.length) { const c = cv.getContext('2d'), k = J.res / size; c.globalCompositeOperation = 'destination-out'; c.lineCap = 'butt'; c.lineJoin = 'round'; c.strokeStyle = '#000'; for (const q of V) { c.beginPath(); q.p.forEach((p, i) => c[i ? 'lineTo' : 'moveTo']((p[0] - x) * k, (p[1] - z) * k)); c.lineWidth = q.w * k; c.stroke(); } c.globalCompositeOperation = 'source-over'; } return { P, No, T, H, b, cv, delik: V.length > 0 };
}

const ROADC = ['#55575b', '#585a5d', '#5c5e60', '#606263', '#656665', '#6b6b69', '#75736e'];
/** Zemin resmi. Uydu rengi 20 m/piksel; yakın ayrıntı gerçek OSM geometrisinden boyanır. */
function* paintGround(cv, x, z, size, data, route, sat) {
  const c = cv.getContext('2d'), W = cv.width, k = W / size, X = v => (v - x) * k, Z = v => (v - z) * k, r = mulberry32(hash2(x, z, size)); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.fillStyle = '#7f8468'; c.fillRect(0, 0, W, W);
  if (sat) { try { c.drawImage(sat.im, sat.x, sat.z, sat.w, sat.h, 0, 0, W, W); } catch { /* harita dışı */ } c.fillStyle = 'rgba(255,246,226,.10)'; c.fillRect(0, 0, W, W); }
  if (size > 1024) return; yield; const urban = data.some(d => d.b.length > 60), hit = (p, m) => { let a = 1e9, b = -1e9, e = 1e9, f = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); e = Math.min(e, q[1]); f = Math.max(f, q[1]); } return a < x + size + m && b > x - m && e < z + size + m && f > z - m; }, path = (p, close) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(X(q[0]), Z(q[1])) : c.moveTo(X(q[0]), Z(q[1]))); if (close) c.closePath(); };
  if (urban) { c.fillStyle = 'rgba(126,134,90,.44)'; c.fillRect(0, 0, W, W); } c.lineJoin = c.lineCap = 'round';
  if (size <= 512) for (let i = 0; i < size * 1.5; i++) { const a = r() * W, b = r() * W, q = (2 + r() * 9) * k, e = r(); c.fillStyle = e < .74 ? `rgba(${92 + r() * 26 | 0},${122 + r() * 22 | 0},${54 + r() * 16 | 0},.30)` : `rgba(${140 + r() * 30 | 0},${124 + r() * 24 | 0},${98 + r() * 20 | 0},.16)`; c.beginPath(); c.ellipse(a, b, q, q * (.4 + r() * .6), r() * 3, 0, 7); c.fill(); }
  for (const d of data) for (const g of d.g) if (hit(g.p, 4)) { path(g.p, true); c.fillStyle = g.k === 4 ? '#6f8f4c' : g.k === 2 ? '#566b3c' : '#7b8f52'; c.globalAlpha = .88; c.fill(); c.globalAlpha = 1; } yield;
  const B = []; for (const d of data) for (const b of d.b) if (hit(b.o, 6)) B.push(b); if (size <= 512) { let n = 0; c.fillStyle = '#a9a294'; c.strokeStyle = 'rgba(172,164,148,.75)'; c.lineWidth = 5 * k; for (const b of B) { path(b.o, true); c.stroke(); if (++n % 160 === 0) yield; } } else { c.fillStyle = 'rgba(120,112,100,.5)'; for (const b of B) { path(b.o, true); c.fill(); } } yield;
  const RD = []; for (const d of data) for (const q of d.r) if (!q.bridge && hit(q.p, 20)) RD.push(q); RD.sort((a, b) => b.k - a.k);
  if (k > .9) { c.strokeStyle = '#b3aea2'; for (const q of RD) if (q.k < 6) { path(q.p); c.lineWidth = (q.w + 3.4) * k; c.stroke(); } c.strokeStyle = '#8d897f'; for (const q of RD) if (q.k < 6) { path(q.p); c.lineWidth = (q.w + .5) * k; c.stroke(); } } yield;
  for (const q of RD) { path(q.p); c.strokeStyle = ROADC[q.k]; c.lineWidth = Math.max(1, q.w * k); c.stroke(); } if (k > 1.4) { c.strokeStyle = 'rgba(40,40,42,.16)'; for (const q of RD) if (q.k < 6) { path(q.p); c.lineWidth = q.w * k * .28; c.setLineDash([30 * k * r() + 8, 60 * k * r() + 10]); c.stroke(); } c.setLineDash([]); c.strokeStyle = 'rgba(236,234,226,.85)'; c.lineCap = 'butt'; for (const q of RD) if (q.k < 5) { path(q.p); c.lineWidth = .16 * k; if (q.w > 9) { c.setLineDash([]); c.save(); c.stroke(); c.restore(); } c.setLineDash([3 * k, 5 * k]); c.stroke(); } c.setLineDash([]); c.lineCap = 'round'; } yield;
  if (k > .9) { let n = 0; c.strokeStyle = 'rgba(30,26,20,.20)'; for (const b of B) { path(b.o, true); c.lineWidth = 2.4 * k; c.stroke(); c.fillStyle = 'rgba(40,36,30,.55)'; c.fill(); if (++n % 160 === 0) yield; } c.strokeStyle = 'rgba(24,20,16,.26)'; for (const b of B) { path(b.o, true); c.lineWidth = .9 * k; c.stroke(); } } yield;
  if (route) { const S = [], R = size * .75; for (let i = 0; i < route.N; i += 3) { const px = route.X[i], pz = route.Z[i]; if (px > x - R && px < x + size + R && pz > z - R && pz < z + size + R && !route.inTunnel(i * 2)) S.push(i); } const strip = (w, col, off = 0) => { c.strokeStyle = col; c.lineWidth = w * k; c.lineCap = 'butt'; c.beginPath(); let last = -99; for (const i of S) { const h = route.H[i], a = X(route.X[i] + Math.cos(h) * off), b = Z(route.Z[i] + Math.sin(h) * off); i - last > 3 ? c.moveTo(a, b) : c.lineTo(a, b); last = i; } c.stroke(); }; if (S.length) { strip(34, 'rgba(108,114,72,.6)'); strip(27, 'rgba(112,114,78,.72)'); strip(19, '#7d7a62', 1.4); } }
}
