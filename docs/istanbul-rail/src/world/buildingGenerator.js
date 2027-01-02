// Bina üreteci: OSM tabanı + yükseklik → apartman, karma/ticari, sanayi, cami; ayrıca istasyon ve üst geçit yapıları.
// Her taban `sampleGroundHeight`ten kot alır, altına eteklik (temel duvarı) iner: yokuşta hiçbir bina havada kalmaz.
import { THREE } from '../core/jsmRegistry.js';
import { mulberry32, hash2, pick } from '../core/rng.js';
import { clamp, lerp } from '../core/util.js';
import { FACADE as F, TEX } from './pbrTextureAtlas.js';
import { patch } from '../core/materials.js';
import { sampleGroundHeight } from '../geo/dem.js';
import { triangulate } from '../models/partsKit.js';
import { ringArea } from '../geo/buildingData.js';

const PLASTER = ['#efe3c8', '#e9d3b0', '#f3ece0', '#e3c7a2', '#d9dcd6', '#cfd9dc', '#f0d9c4', '#e8c9b4', '#d8c8a8', '#f5f0e6', '#c9cdb8', '#e6b98f', '#dfb9a8', '#c8d2c4'].map(c => new THREE.Color(c));
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };

/** Tek çizimlik şehir malzemesi: doku dizisinden kat kat cephe; gece pencereleri hücre hücre yanar. */
export function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }); m.name = 'cephe'; m.envMapIntensity = .9;
  return patch(m, {
    key: 'cephe', uniforms: { uFc: { value: TEX.facade.map }, uFo: { value: TEX.facade.orm } },
    vertPars: 'attribute vec3 aF; varying vec3 vF; varying vec2 vG;', vert: 'vF = aF; vG = uv;',
    fragPars: `precision highp sampler2DArray; uniform sampler2DArray uFc, uFo; varying vec3 vF; varying vec2 vG; vec4 gFo; float gGl;
 float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
 vec3 yukNormal( vec3 sp, vec3 n, float h, float k ) { vec3 a = dFdx( sp ), b = dFdy( sp ), r1 = cross( b, n ), r2 = cross( n, a ); float d = dot( a, r1 ); vec3 g = sign( d ) * ( dFdx( h ) * k * r1 + dFdy( h ) * k * r2 ); return normalize( abs( d ) * n - g ); }`,
    frag: [['#include <map_fragment>', `
 float lay = vF.y < 0. ? vF.x : vG.y < 0. ? 11. : vG.y < 1. ? vF.y : vF.x; vec2 tv = vG * .5, gx = dFdx( tv ), gy = dFdy( tv );
 vec4 fc = textureGrad( uFc, vec3( tv, floor( lay + .5 ) ), gx, gy ); gFo = textureGrad( uFo, vec3( tv, floor( lay + .5 ) ), gx, gy );
 float tk = 1. - smoothstep( 0., .45, fc.a ); gGl = smoothstep( .58, .95, fc.a ); diffuseColor.rgb = fc.rgb * ( 1. - gGl * .35 );`],
    ['#include <color_fragment>', 'diffuseColor.rgb *= mix( vec3( 1. ), vColor.rgb, tk ); if ( vF.y >= 0. ) diffuseColor.rgb *= .72 + .28 * smoothstep( -.4, 1.1, vG.y );'],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = gFo.g;'],
    ['#include <normal_fragment_maps>', 'normal = yukNormal( - vViewPosition, normal, gFo.b, .035 * smoothstep( 160., 20., length( vViewPosition ) ) );'],
    ['#include <emissivemap_fragment>', `if ( gGl > .01 ) { vec2 cell = floor( vG ) + vF.z * 7.13; float r = h21( cell ), on = step( .48, r ) * step( -.5, vF.y ); vec3 w = mix( vec3( 1., .74, .42 ), vec3( .86, .92, 1. ), step( .86, r ) ); totalEmissiveRadiance += fc.rgb * w * gGl * on * uNight * ( 1.6 + 2.2 * fract( r * 31.7 ) ) + w * gGl * on * uNight * .12; }`],
    ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gFo.r; reflectedLight.indirectSpecular *= mix( .55, 1.5, gGl );']]
  });
}

/** Dizi büyütmeden hızlı köşe yazan tampon; parça bitince kesilip BufferGeometry olur. */
export class CityBuf {
  constructor(n = 24000) { this.n = 0; this.k = 0; this.cap = n; this.P = new Float32Array(n * 3); this.N = new Int8Array(n * 4); this.T = new Float32Array(n * 2); this.C = new Uint8Array(n * 4); this.F = new Float32Array(n * 3); this.I = new Uint32Array(n * 2); }
  room(v, i) { if (this.n + v > this.cap) { const c = this.cap = Math.max(this.cap * 2, this.n + v), g = (A, s) => { const B = new A.constructor(c * s); B.set(A); return B; }; this.P = g(this.P, 3); this.N = g(this.N, 4); this.T = g(this.T, 2); this.C = g(this.C, 4); this.F = g(this.F, 3); } if (this.k + i > this.I.length) { const B = new Uint32Array(Math.max(this.I.length * 2, this.k + i)); B.set(this.I); this.I = B; } }
  v(x, y, z, nx, ny, nz, u, t, c, a, b, s) { const n = this.n++; this.P[3 * n] = x; this.P[3 * n + 1] = y; this.P[3 * n + 2] = z; this.N[4 * n] = nx * 127; this.N[4 * n + 1] = ny * 127; this.N[4 * n + 2] = nz * 127; this.T[2 * n] = u; this.T[2 * n + 1] = t; this.C[4 * n] = c[0]; this.C[4 * n + 1] = c[1]; this.C[4 * n + 2] = c[2]; this.C[4 * n + 3] = 255; this.F[3 * n] = a; this.F[3 * n + 1] = b; this.F[3 * n + 2] = s; return n; }
  q(a, b, c, d, n, uv, col, up, gr, sd) { // dönüş yönü normale uymuyorsa düzeltilir: içi dışına dönmüş yüz kalmaz
    const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]; if ((e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2] < 0) { [b, d] = [d, b]; uv = [uv[0], uv[1], uv[6], uv[7], uv[4], uv[5], uv[2], uv[3]]; }
    this.room(4, 6); const k = this.n; [a, b, c, d].forEach((p, i) => this.v(p[0], p[1], p[2], n[0], n[1], n[2], uv[2 * i], uv[2 * i + 1], col, up, gr, sd)); const I = this.I, j = this.k; I[j] = k; I[j + 1] = k + 1; I[j + 2] = k + 2; I[j + 3] = k; I[j + 4] = k + 2; I[j + 5] = k + 3; this.k += 6; }
  box(M, x0, y0, z0, x1, y1, z1, col, lay = F.blank) { // M(x,y,z) → dünya; düz renkli küçük parça
    const P = (x, y, z) => M(x, y, z), o = M(0, 0, 0), ax = (x, y, z) => { const p = M(x, y, z); return [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; }, X = ax(1, 0, 0), Y = ax(0, 1, 0), Z = ax(0, 0, 1), ng = a => a.map(v => -v), uv = [.02, .06, .3, .06, .3, .2, .02, .2]; const f = (a, b, c, d, n) => this.q(a, b, c, d, n, uv, col, lay, -1, 0);
    f(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), Z); f(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), ng(Z)); f(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), X); f(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), ng(X)); f(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), Y); f(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), ng(Y));
  }
  /** İnce çubuk: önden ve arkadan birer yüz. */
  bar(M, x, y, z, w, h, col) { const o = M(0, 0, 0), p = M(0, 0, 1), n = [p[0] - o[0], 0, p[2] - o[2]], q = [M(x, y, z), M(x + w, y, z), M(x + w, y + h, z), M(x, y + h, z)], uv = [.02, .06, .3, .06, .3, .2, .02, .2]; this.q(...q, n, uv, col, F.blank, -1, 0); this.q(...q, n.map(v => -v), uv, col, F.blank, -1, 0); }
  poly(o, y, col, lay, sc, sd) { const T = triangulate(o), k = this.n; this.room(o.length, T.length * 3); for (const p of o) this.v(p[0], y, p[1], 0, 1, 0, p[0] / sc, p[1] / sc, col, lay, -1, sd); for (const t of T) { const a = o[t[0]], b = o[t[1]], c = o[t[2]], up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0; this.I[this.k++] = k + t[0]; this.I[this.k++] = k + t[up ? 1 : 2]; this.I[this.k++] = k + t[up ? 2 : 1]; } }
  geometry() {
    if (!this.k) return null; const g = new THREE.BufferGeometry(), n = this.n, A = (a, s, norm) => new THREE.BufferAttribute(a.slice(0, n * s), s, norm); g.setAttribute('position', A(this.P, 3)); g.setAttribute('normal', A(this.N, 4, true)); g.setAttribute('uv', A(this.T, 2)); g.setAttribute('color', A(this.C, 4, true)); g.setAttribute('aF', A(this.F, 3)); g.setIndex(new THREE.BufferAttribute(n > 65535 ? this.I.slice(0, this.k) : new Uint16Array(this.I.subarray(0, this.k)), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  reset() { this.n = this.k = 0; }
}

/** Kenarları içeri kaydırır (çekme kat). Sonuç bozulursa null. */
function inset(o, d) { const n = o.length, r = []; for (let i = 0; i < n; i++) { const a = o[(i + n - 1) % n], b = o[i], c = o[(i + 1) % n], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), n1 = [-u[1] / lu, u[0] / lu], n2 = [-v[1] / lv, v[0] / lv], k = 1 + n1[0] * n2[0] + n1[1] * n2[1]; if (k < .25) return null; r.push([b[0] + (n1[0] + n2[0]) * d / k, b[1] + (n1[1] + n2[1]) * d / k]); } const A = ringArea(o), B = ringArea(r); return A * B > 0 && Math.abs(B) > Math.abs(A) * .35 && Math.abs(B) < Math.abs(A) ? r : null; }
/** En küçük alanlı kaplayan dikdörtgen. */
export function minRect(o) { let best = null; for (let i = 0; i < o.length; i++) { const b = o[(i + 1) % o.length], dx = b[0] - o[i][0], dz = b[1] - o[i][1], l = Math.hypot(dx, dz); if (l < .5) continue; const ux = dx / l, uz = dz / l; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of o) { const a = p[0] * ux + p[1] * uz, c = -p[0] * uz + p[1] * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, c); b1 = Math.max(b1, c); } const A = (a1 - a0) * (b1 - b0); if (!best || A < best.A) best = { A, ux, uz, a0, a1, b0, b1 }; } return best; }

const rgb = c => [lin(c[0]) * 255, lin(c[1]) * 255, lin(c[2]) * 255], tint = (k, m) => [clamp(k.r * m, 0, 1) * 255, clamp(k.g * m, 0, 1) * 255, clamp(k.b * m, 0, 1) * 255];
const WHITE = [235, 233, 228], STEEL = [96, 104, 110], DARK = [40, 42, 44];

function hipRoof(B, R, ox, oz, y, col, near) { // R: minRect; saçaklı kırma çatı
  const e = .55, a0 = R.a0 - e, a1 = R.a1 + e, b0 = R.b0 - e, b1 = R.b1 + e, P = (a, b, h) => [a * R.ux - b * R.uz - ox, h, a * R.uz + b * R.ux - oz], La = a1 - a0, Lb = b1 - b0, hz = Math.min(La, Lb) / 2, H = hz * .44, am = (a0 + a1) / 2, bm = (b0 + b1) / 2, long = La >= Lb, s = Math.hypot(hz, H), T = 4.6; y -= .05;
  const r0 = long ? P(a0 + hz, bm, y + H) : P(am, b0 + hz, y + H), r1 = long ? P(a1 - hz, bm, y + H) : P(am, b1 - hz, y + H), c = [P(a0, b0, y), P(a1, b0, y), P(a1, b1, y), P(a0, b1, y)];
  const nrm = (p, q, r) => { const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map(w => w / l); };
  const trap = (p, q, t, w, L) => { let n = nrm(p, q, t), A = [p, q, t, w], uv = [0, 0, L / T, 0, (L - (L > 2 * hz + .01 ? hz : L / 2)) / T, s / T, (L > 2 * hz + .01 ? hz : L / 2) / T, s / T]; if (n[1] < 0) { A = [q, p, w, t]; n = n.map(v => -v); uv = [L / T, 0, 0, 0, uv[6], uv[7], uv[4], uv[5]]; } B.q(A[0], A[1], A[2], A[3], n, uv, col, F.tile, -1, 0); };
  if (long) { trap(c[1], c[0], r0, r1, La); trap(c[3], c[2], r1, r0, La); trap(c[0], c[3], r0, r0, Lb); trap(c[2], c[1], r1, r1, Lb); } else { trap(c[1], c[0], r0, r0, La); trap(c[3], c[2], r1, r1, La); trap(c[0], c[3], r1, r0, Lb); trap(c[2], c[1], r0, r1, Lb); }
  if (near) { const M = (x, h, z) => P(x, z, h); for (const [p0, q0, p1, q1] of [[a0, b0, a1, b0 + .12], [a0, b1 - .12, a1, b1], [a0, b0, a0 + .12, b1], [a1 - .12, b0, a1, b1]]) B.box((x, h, z) => M(x, h, z), p0, y - .22, q0, p1, y + .03, q1, WHITE); B.q(P(a0, b0, y - .04), P(a1, b0, y - .04), P(a1, b1, y - .04), P(a0, b1, y - .04), [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1], [150, 145, 138], F.blank, -1, 0); B.box(M, am + hz * .3, y + H * .3, bm + hz * .25, am + hz * .3 + .7, y + H + .9, bm + hz * .25 + .7, [190, 150, 130]); }
}

/**
 * Bir binayı tampona yazar.
 * @param {CityBuf} B @param {CityBuf} Y yalnız yakından çizilen ayrıntı (balkon, klima, tente, çatı eşyası) @param {object} b ortak biçimli bina @param {number} ox,oz parça başlangıcı @param {number} near 0 uzak, 1 raya yakın (balkon, klima, çatı eşyası)
 */
export function emitBuilding(B, b, ox, oz, near, street = 0, Y = B) {
  const o = b.o, n = o.length, r = mulberry32(hash2(Math.round(o[0][0] * 10), Math.round(o[0][1] * 10), b.seed)); let lo = 1e9, av = 0, hi = -1e9; for (const p of o) { const g = sampleGroundHeight(p[0], p[1]); lo = Math.min(lo, g); hi = Math.max(hi, g); av += g / n; }
  const y0 = Math.min(av + .25, hi + .1), foot = lo - 1.4, A = Math.abs(ringArea(o)), H = clamp(b.h, 3, 190), nf = Math.max(1, Math.round((H - .5) / 3.05)), fh = H / nf, sd = r(); let up, gr, col = tint(pick(r, PLASTER), .86 + r() * .18);
  if (b.kind === 4) { up = F.industrial; gr = r() < .5 ? F.industrial : F.shutter; col = tint(pick(r, PLASTER), .95); } else if (b.kind === 3 || H > 46) { up = H > 46 ? (r() < .55 ? F.curtain : F.tower) : r() < .5 ? F.office : F.curtain; gr = F.shop; } else if (H > 27) { up = r() < .6 ? F.tower : F.panel; gr = street ? F.shop : F.entrance; } else { up = nf < 2 ? F.apt : pick(r, [F.apt, F.aptBalcony, F.aptBalcony, F.aptBalcony, F.brick, F.panel]); gr = nf < 2 ? F.entrance : r() < (street ? .8 : .22) ? F.shop : r() < .25 ? F.shutter : F.entrance; }
  const roofC = rgb(b.c), red = b.c[0] > b.c[1] * 1.2, R = n >= 4 && n <= 14 && H < 27 && b.kind !== 4 ? minRect(o) : null, hip = R && red && A / R.A > .8 && Math.min(R.a1 - R.a0, R.b1 - R.b0) > 3.2 && Math.min(R.a1 - R.a0, R.b1 - R.b0) < 26, L = o.map((p, i) => [p[0] - ox, p[1] - oz]);
  const attic = near && !hip && nf >= 4 && n <= 8 && r() < .5 ? inset(L, -1.5 * Math.sign(ringArea(L)) * -1) : null, blind = n === 4 && nf > 1 && r() < .45 ? 1 + 2 * Math.floor(r() * 2) : -1; const wall = (Q, ya, yb, fa, fb, parapet) => {
    for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); if (l < .1) continue; const nx = dz / l, nz = -dx / l, s = Math.max(1, Math.round(l / 3.3)), blank = l < 2.2 || i === blind, u0 = (i * 5 + Math.floor(sd * 8)) % 8, a = blank ? F.blank : up, g = blank ? F.blank : gr;
      B.q([p[0], ya, p[1]], [q[0], ya, q[1]], [q[0], yb, q[1]], [p[0], yb, p[1]], [nx, 0, nz], [u0 + s, fa, u0, fa, u0, fb, u0 + s, fb], col, a, g, sd); if (parapet) { const t = .22, ix = -nx * t, iz = -nz * t; B.q([q[0] + ix, yb - parapet, q[1] + iz], [p[0] + ix, yb - parapet, p[1] + iz], [p[0] + ix, yb, p[1] + iz], [q[0] + ix, yb, q[1] + iz], [-nx, 0, -nz], [0, .02, s, .02, s, .25, 0, .25], col, F.blank, -1, sd); B.q([p[0], yb, p[1]], [q[0], yb, q[1]], [q[0] + ix, yb, q[1] + iz], [p[0] + ix, yb, p[1] + iz], [0, 1, 0], [0, .02, s, .02, s, .1, 0, .1], WHITE, F.blank, -1, sd); }
      if (near && !blank) detail(Y, b, p, dx / l, dz / l, nx, nz, l, s, y0, fh, nf - (attic ? 1 : 0), up, gr, u0, r, col, fa); } };
  // kontur hep aynı yöne çevrilir (alan > 0); dış normal o zaman (dz, −dx) olur
  const Q = ringArea(L) > 0 ? L : L.slice().reverse(); const top = y0 + H, flatT = b.kind === 4 ? F.metal : r() < .6 ? F.tar : F.membrane, flatC = red ? [176, 168, 158] : roofC.map(v => clamp(v * 1.15 + 14, 40, 235)), par = near && !hip && b.kind !== 4 ? .8 : 0;
  if (attic) { const A2 = ringArea(attic) > 0 ? attic : attic.slice().reverse(), yt = top - fh; wall(Q, foot, yt + .95, (foot - y0) / fh, nf - 1 + .22, .95); B.poly(L, yt, [196, 186, 172], F.tar, 6, sd); const save = [gr, blind]; wall(A2, yt, top, nf - 1, nf, 0); gr = save[0]; B.poly(attic, top + .01, red ? roofC : flatC, red ? F.tile : flatT, red ? 4.6 : 6, sd); roofStuff(Y, attic, top, r, near); }
  else { wall(Q, foot, top + par, (foot - y0) / fh, nf + par / fh * .5, par); if (hip) hipRoof(B, R, ox, oz, top, [clamp(roofC[0] * 1.5, 120, 235), clamp(roofC[1] * 1.5, 40, 150), clamp(roofC[2] * 1.5, 26, 120)], near); else { B.poly(L, top, flatC, flatT, 6, sd); if (near && b.kind !== 4) roofStuff(Y, L, top, r, near); } }
  if (b.kind === 2) mosque(B, L, y0, H, A, r);
}
/** Cephe ayrıntıları: balkon, korkuluk, klima, tente, tabela bandı, kolonat, silme. */
function detail(B, b, p, ux, uz, nx, nz, l, s, y0, fh, nf, up, gr, u0, r, col, fa) {
  const M = (x, y, z) => [p[0] + ux * x + nx * z, y, p[1] + uz * x + nz * z], w = l / s; if (fa > 1) return;
  if (b.kind !== 4) B.box(M, -.06, y0 - .2, -.02, l + .06, y0 + .75, .07, [150, 142, 130]);
  if (up === F.aptBalcony && l > 6) { const rail = r() < .5 ? [226, 228, 228] : [70, 74, 78], solid = r() < .4; for (let i = 0; i < s; i++) { if (((u0 + s - 1 - i) & 1) === 0) continue; const a = i * w + w * .06, e = (i + 1) * w - w * .06; for (let f = 1; f < nf; f++) { const y = y0 + f * fh; B.box(M, a, y - .16, 0, e, y, 1.15, WHITE); if (solid) { B.box(M, a, y, 1.05, e, y + .95, 1.15, col); B.box(M, a, y, 0, a + .1, y + .95, 1.15, col); B.box(M, e - .1, y, 0, e, y + .95, 1.15, col); } else { B.box(M, a, y + .9, 1.06, e, y + .97, 1.13, rail); B.box(M, a, y + .45, 1.08, e, y + .49, 1.11, rail); for (const x of [a, e - .05]) { B.box(M, x, y, 1.07, x + .05, y + .9, 1.12, rail); B.box(M, x, y + .9, 0, x + .05, y + .96, 1.1, rail); } for (let k = 1; k < 7; k++) B.bar(M, a + (e - a) * k / 7, y, 1.1, .03, .9, rail); } } } }
  if (b.kind !== 4 && up < F.office) for (let f = 1; f < nf; f++) for (let i = 0; i < s; i++) if (r() < .13) { const x = (i + 1) * w - w * (.08 + r() * .1) - .82, y = y0 + f * fh + .25; B.box(M, x, y, .05, x + .82, y + .56, .36, [224, 226, 224]); B.box(M, x + .1, y + .08, .36, x + .5, y + .48, .375, [90, 96, 98]); }
  if (gr === F.shop && l > 4) { B.box(M, 0, y0 + fh * .98, 0, l, y0 + fh * .98 + .2, .34, [120, 122, 122]); const C = [[186, 44, 40], [30, 92, 150], [24, 120, 78], [214, 160, 40], [236, 232, 224]]; for (let i = 0; i < s; i++) if (r() < .5) { const c = pick(r, C), x0 = i * w + .1, x1 = (i + 1) * w - .1, y = y0 + fh * .74; B.q(M(x0, y - .42, 1.35), M(x1, y - .42, 1.35), M(x1, y, .04), M(x0, y, .04), [nx * .35, .93, nz * .35], [.02, .06, .3, .06, .3, .2, .02, .2], c, F.blank, -1, 0); B.q(M(x1, y - .44, 1.35), M(x0, y - .44, 1.35), M(x0, y - .02, .04), M(x1, y - .02, .04), [-nx * .35, -.93, -nz * .35], [.02, .06, .3, .06, .3, .2, .02, .2], c, F.blank, -1, 0); B.box(M, x0, y - .62, 1.33, x1, y - .42, 1.36, c); } }
  if (b.kind === 3 && l > 12) for (let i = 0; i <= s; i += 2) B.box(M, i * w - .22, y0, .1, i * w + .22, y0 + fh, .55, [176, 174, 168]);
  if (up === F.panel || up === F.brick) for (let f = 2; f < nf; f += 2) B.box(M, 0, y0 + f * fh - .1, -.02, l, y0 + f * fh + .06, .08, WHITE);
}
/** Çatı eşyası: su deposu, güneş paneli, çanak, baca, merdiven kulesi. */
function roofStuff(B, o, y, r, near) {
  if (!near) return; let cx = 0, cz = 0; for (const p of o) { cx += p[0] / o.length; cz += p[1] / o.length; } const e = o[1], a = Math.atan2(e[1] - o[0][1], e[0] - o[0][0]), c = Math.cos(a), s = Math.sin(a), S = Math.sqrt(Math.abs(ringArea(o))); if (S < 7) return; const at = (x, z) => (X, Y, Z) => [cx + (x + X) * c - (z + Z) * s, y + Y, cz + (x + X) * s + (z + Z) * c];
  B.box(at(0, 0), -1.5, 0, -1.9, 1.5, 2.5, 1.9, [206, 200, 190]); B.box(at(0, 0), -1.7, 2.5, -2.1, 1.7, 2.66, 2.1, [150, 146, 140]);
  const k = 1 + Math.floor(r() * 3); for (let i = 0; i < k; i++) { const M = at((r() - .5) * S * .62, (r() < .5 ? -1 : 1) * S * (.2 + r() * .12)); if (r() < .55) { tank(B, M, .62, .9); } else { B.q(M(-1, .35, .8), M(1, .35, .8), M(1, 1.2, -.5), M(-1, 1.2, -.5), (() => { const a = M(0, 0, 0), b = M(0, .84, .55); return [b[0] - a[0], .84, b[2] - a[2]]; })(), [.1, .1, .9, .1, .9, .8, .1, .8], [70, 90, 150], F.curtain, -1, 0); B.box(M, -.9, 0, -.5, -.84, 1.15, -.44, STEEL); B.box(M, .84, 0, -.5, .9, 1.15, -.44, STEEL); tank(B, (x, h, z) => M(x, h + .75, z - .85), .3, .9, true); } }
  if (r() < .7) { const M = at(S * .3, -S * .28); B.box(M, -.02, 0, -.02, .03, 1.5, .03, STEEL); B.box(M, -.34, 1.1, .05, .34, 1.72, .1, [200, 202, 204]); }
}
function tank(B, M, R, h, lay) { const n = 10, col = [200, 206, 210], o = M(0, 0, 0), d = (x, y, z) => { const p = M(x, y, z); return [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; }; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, P = (q, t) => lay ? M((t - .5) * h * 1.6, R + Math.sin(q) * R, Math.cos(q) * R) : M(Math.cos(q) * R, .35 + t * h * 1.5, Math.sin(q) * R), m = (a + b) / 2; lay ? B.q(P(b, 0), P(b, 1), P(a, 1), P(a, 0), d(0, Math.sin(m), Math.cos(m)), [.02, .06, .3, .06, .3, .2, .02, .2], col, F.metal, -1, 0) : B.q(P(b, 0), P(a, 0), P(a, 1), P(b, 1), d(Math.cos(m), 0, Math.sin(m)), [.02, .06, .3, .06, .3, .2, .02, .2], col, F.metal, -1, 0); if (!lay) { const C = M(0, .35 + h * 1.5 + R * .25, 0); B.q(P(b, 1), P(a, 1), C, C, d(Math.cos(m) * .3, .95, Math.sin(m) * .3), [.02, .06, .3, .06, .2, .2, .2, .2], col, F.metal, -1, 0); } } if (!lay) for (const [x, z] of [[-.4, -.4], [.4, -.4], [.4, .4], [-.4, .4]]) B.box(M, x * R * 1.4 - .03, 0, z * R * 1.4 - .03, x * R * 1.4 + .03, .36, z * R * 1.4 + .03, STEEL); }
function mosque(B, o, y0, H, A, r) { // kubbe ve minare
  let cx = 0, cz = 0; for (const p of o) { cx += p[0] / o.length; cz += p[1] / o.length; } const R = clamp(Math.sqrt(A) * .36, 2.5, 15), y = y0 + H, col = [132, 146, 152], n = 18, m = 7; const ring = (rad, h, q) => [cx + Math.cos(q) * rad, h, cz + Math.sin(q) * rad];
  const revolve = (pts, x, z, c, lay) => { for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, q = (a + b) / 2, [r0, h0] = pts[j], [r1, h1] = pts[j + 1], P = (rad, h, t) => [x + Math.cos(t) * rad, h, z + Math.sin(t) * rad], l = Math.hypot(h1 - h0, r0 - r1) || 1; B.q(P(r0, h0, b), P(r0, h0, a), P(r1, h1, a), P(r1, h1, b), [Math.cos(q) * (h1 - h0) / l, (r0 - r1) / l, Math.sin(q) * (h1 - h0) / l], [i / 4, j / 4, (i + 1) / 4, j / 4, (i + 1) / 4, (j + 1) / 4, i / 4, (j + 1) / 4], c, lay, -1, 0); } };
  const D = [[R * 1.04, y - .4], [R * 1.04, y + R * .28]]; for (let j = 0; j <= m; j++) { const t = j / m * Math.PI / 2; D.push([Math.cos(t) * R + .001, y + R * .28 + Math.sin(t) * R * .82]); } revolve(D, cx, cz, col, F.metal); revolve([[.12, y + R * 1.08], [.05, y + R * 1.08 + 2]], cx, cz, [214, 176, 70], F.metal);
  const k = A > 700 ? 2 : 1; for (let i = 0; i < k; i++) { const p = o[i ? Math.floor(o.length / 2) : 0], q = .93, x = cx + (p[0] - cx) * q, z = cz + (p[1] - cz) * q, mh = clamp(H * 2.1 + 9, 20, 52), g = y0 - 1; revolve([[1.25, g], [1.25, y0 + mh * .2], [.95, y0 + mh * .24], [.9, y0 + mh * .62], [1.5, y0 + mh * .645], [1.5, y0 + mh * .68], [.82, y0 + mh * .68], [.78, y0 + mh * .82], [.95, y0 + mh * .825], [.02, y0 + mh]], x, z, [226, 222, 212], F.blank); }
}

// ——— istasyon ve üst geçit yapıları: koridor Geo'suna yazar. P(s, u, v) → yerel nokta ———
/** Kavisli nervürlü peron saçağı (ada peron, orta direkli). */
export function stationCanopy(G, P, s0, s1, floor, { width = 8.4, h = 3.55, bay = 8 } = {}) {
  const prof = []; for (let i = 0; i <= 12; i++) { const t = i / 12 * 2 - 1, u = t * width / 2; prof.push([u, floor + h + .95 - .78 * (1 - t * t) * 1]); } const n = Math.max(1, Math.round((s1 - s0) / 4));
  const ring = (off) => { const R = []; for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; R.push(prof.map(([u, v]) => P(s, u, v + off))); } return R; };
  G.roof.color('#e3e5e4'); G.roof.loft(ring(.1), { uvf: (i, j) => [i * .8, j / 6], flip: false }); G.roof.color('#cfd2d1'); G.roof.loft(ring(0), { uvf: (i, j) => [i * .8, j / 6], flip: true });
  for (const e of [0, 12]) { const [u, v] = prof[e]; for (let i = 0; i < n; i++) { const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n; beam(G.metal, P, a, b, u, v - .06, .07, .13, '#aeb4b6'); } }
  for (let s = s0 + bay / 2; s < s1; s += bay) { G.metal.color('#c9ced0'); for (let i = 0; i < 12; i++) { const a = prof[i], b = prof[i + 1]; slab(G.metal, P, s, .07, a, b, .16); } const top = prof[6][1]; G.metal.color('#b4babd'); G.metal.cyl(P(s, 0, floor), P(s, 0, top - .1), .13, .11, 12); G.metal.cyl(P(s, 0, floor), P(s, 0, floor + .25), .2, .17, 12); for (const k of [-1, 1]) G.metal.cyl(P(s, 0, top - .95), P(s, k * 1.75, prof[6 + k * 3][1] - .1), .055, .05, 8); }
}
const beam = (G, P, a, b, u, v, w, h, col) => { G.color(col); const q = (s, x, y) => P(s, u + x * w, v + y * h); G.quad(q(b, -1, -1), q(a, -1, -1), q(a, -1, 1), q(b, -1, 1)); G.quad(q(a, 1, -1), q(b, 1, -1), q(b, 1, 1), q(a, 1, 1)); G.quad(q(a, -1, 1), q(a, 1, 1), q(b, 1, 1), q(b, -1, 1)); G.quad(q(b, -1, -1), q(b, 1, -1), q(a, 1, -1), q(a, -1, -1)); };
const slab = (G, P, s, t, a, b, d) => { const q = (ds, p, o) => P(s + ds * t, p[0], p[1] - o); G.quad(q(-1, a, d), q(-1, b, d), q(-1, b, 0), q(-1, a, 0)); G.quad(q(1, b, d), q(1, a, d), q(1, a, 0), q(1, b, 0)); G.quad(q(-1, b, d), q(-1, a, d), q(1, a, d), q(1, b, d)); };
export { beam as edgeBeam };
/** Korkuluklu basamaklı merdiven ya da yürüyen merdiven gövdesi: s0'dan s1'e, v0'dan v1'e çıkar. */
export function stairs(G, P, s0, s1, u0, u1, v0, v1, { escalator = false, steps = 0 } = {}) {
  const n = steps || Math.max(3, Math.round(Math.abs(v1 - v0) / .165)), d = (s1 - s0) / n, h = (v1 - v0) / n, dir = Math.sign(s1 - s0); G.stone.color(escalator ? '#5a5f63' : '#c9c5bc');
  const A0 = P(s0, (u0 + u1) / 2, 0), A1 = P(s1, (u0 + u1) / 2, 0), al = Math.hypot(A1[0] - A0[0], A1[2] - A0[2]) || 1, nr = [(A0[0] - A1[0]) / al * Math.sign(h), 0, (A0[2] - A1[2]) / al * Math.sign(h)]; void dir;
  for (let i = 0; i < n; i++) { const a = s0 + d * i, b = a + d, y = v0 + h * i, t = y + h; G.stone.quad(P(a, u1, y), P(a, u0, y), P(a, u0, t), P(a, u1, t), [0, 0, 1, .1], nr); G.stone.quad(P(a, u0, t), P(a, u1, t), P(b, u1, t), P(b, u0, t), [0, 0, 1, .2], [0, 1, 0]); }
  for (const u of [u0, u1]) { const s = u === u0 ? -1 : 1; G.metal.color(escalator ? '#9aa3a8' : '#8d9599'); const w = .05, A = (sA, o, x) => P(sA, u + x * w, lerp(v0, v1, (sA - s0) / (s1 - s0)) + o); for (const x of [-1, 1]) { const q = [A(s0, -.35, x), A(s1, -.35, x), A(s1, escalator ? .95 : .12, x), A(s0, escalator ? .95 : .12, x)]; x * dir > 0 ? G.metal.quad(...q) : G.metal.quad(q[1], q[0], q[3], q[2]); } G.metal.color('#2a2c2e').cyl(P(s0, u, v0 + 1), P(s1, u, v1 + 1), .04, .04, 8); if (!escalator) for (let i = 0; i <= 6; i++) { const t = i / 6, sx = lerp(s0, s1, t); G.metal.color('#8d9599').cyl(P(sx, u, lerp(v0, v1, t)), P(sx, u, lerp(v0, v1, t) + 1), .02, .02, 6); } void s; }
}
/** Raylı hattı aşan kapalı yaya üst geçidi: kafes kiriş, cam cephe, iki uçta ayak. */
export function footbridge(G, P, s, u0, u1, floor, clear = 6.6) {
  const w = 2.1, y = floor + clear - 1, h = 2.9; G.stone.color('#b9b5ab'); const bx = (g, sa, sb, ua, ub, va, vb, c) => { g.color(c); const q = (a, b, e) => P(a ? sb : sa, b ? ub : ua, e ? vb : va); g.quad(q(0, 0, 0), q(0, 1, 0), q(0, 1, 1), q(0, 0, 1)); g.quad(q(1, 1, 0), q(1, 0, 0), q(1, 0, 1), q(1, 1, 1)); g.quad(q(0, 1, 0), q(1, 1, 0), q(1, 1, 1), q(0, 1, 1)); g.quad(q(1, 0, 0), q(0, 0, 0), q(0, 0, 1), q(1, 0, 1)); g.quad(q(0, 0, 1), q(0, 1, 1), q(1, 1, 1), q(1, 0, 1)); g.quad(q(1, 0, 0), q(1, 1, 0), q(0, 1, 0), q(0, 0, 0)); };
  bx(G.stone, s - w, s + w, u0, u1, y - .35, y, '#bdb9af'); bx(G.metal, s - w - .1, s + w + .1, u0 - .3, u1 + .3, y + h, y + h + .18, '#7e868a'); const n = Math.round((u1 - u0) / 2.4); for (const k of [-1, 1]) { const sk = s + k * w; for (let i = 0; i < n; i++) { const a = lerp(u0, u1, i / n), b = lerp(u0, u1, (i + 1) / n); G.metal.color('#8f979b').cyl(P(sk, a, y), P(sk, a, y + h), .06, .06, 6); G.metal.cyl(P(sk, a, i & 1 ? y : y + h), P(sk, b, i & 1 ? y + h : y), .035, .035, 6); const q = [P(sk, a, y + .1), P(sk, b, y + .1), P(sk, b, y + h - .1), P(sk, a, y + h - .1)]; k < 0 ? G.glass.quad(...q) : G.glass.quad(q[1], q[0], q[3], q[2]); } for (const v of [y + .05, y + h]) G.metal.cyl(P(sk, u0, v), P(sk, u1, v), .08, .08, 6); }
  for (const u of [u0 + .8, u1 - .8]) for (const k of [-1, 1]) G.stone.color('#b3afa5').cyl(P(s + k * (w - .5), u, -4), P(s + k * (w - .5), u, y - .3), .34, .34, 12); return y;
}
/** Giriş portalı: cam kutu + kırmızı-lacivert alınlık. */
export function entrancePortal(G, P, s, u, v, w, d, col = '#1f3f95') {
  const bx = (g, sa, sb, ua, ub, va, vb, c) => { g.color(c); const q = (a, b, e) => P(a ? sb : sa, b ? ub : ua, e ? vb : va); g.quad(q(0, 0, 0), q(0, 1, 0), q(0, 1, 1), q(0, 0, 1)); g.quad(q(1, 1, 0), q(1, 0, 0), q(1, 0, 1), q(1, 1, 1)); g.quad(q(0, 1, 0), q(1, 1, 0), q(1, 1, 1), q(0, 1, 1)); g.quad(q(1, 0, 0), q(0, 0, 0), q(0, 0, 1), q(1, 0, 1)); g.quad(q(0, 0, 1), q(0, 1, 1), q(1, 1, 1), q(1, 0, 1)); g.quad(q(1, 0, 0), q(1, 1, 0), q(0, 1, 0), q(0, 0, 0)); };
  bx(G.metal, s - w / 2 - .4, s + w / 2 + .4, u - d / 2 - .4, u + d / 2 + .4, v + 3.1, v + 3.5, '#d7dadb'); bx(G.metal, s - w / 2 - .42, s + w / 2 + .42, u - d / 2 - .46, u - d / 2 - .38, v + 3.05, v + 3.55, col); for (const a of [-1, 1]) for (const b of [-1, 1]) G.metal.color('#9aa2a6').cyl(P(s + a * w / 2, u + b * d / 2, v), P(s + a * w / 2, u + b * d / 2, v + 3.1), .09, .09, 8); for (const a of [-1, 1]) { const S = s + a * w / 2, q = [P(S, u - d / 2, v), P(S, u + d / 2, v), P(S, u + d / 2, v + 3), P(S, u - d / 2, v + 3)]; a < 0 ? G.glass.quad(...q) : G.glass.quad(q[1], q[0], q[3], q[2]); }
}
export const _detailColors = { WHITE, STEEL, DARK };
