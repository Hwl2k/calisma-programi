// Şehir malzemesi, istasyon ve üst geçit yapıları. Bina geometrisi cityGeometry.js dosyasındadır.
import { THREE } from '../core/jsmRegistry.js';
import { lerp } from '../core/util.js';
import { TEX } from './pbrTextureAtlas.js';
import { patch } from '../core/materials.js';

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
    ['#include <color_fragment>', 'diffuseColor.rgb *= mix( vec3( 1. ), vColor.rgb, tk ); diffuseColor.rgb = max( mix( vec3( dot( diffuseColor.rgb, vec3( .25, .6, .15 ) ) ), diffuseColor.rgb, 1. + .35 * tk ), 0. ); if ( vF.y >= 0. ) diffuseColor.rgb *= .72 + .28 * smoothstep( -.4, 1.1, vG.y );'],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = gFo.g;'],
    ['#include <normal_fragment_maps>', 'normal = yukNormal( - vViewPosition, normal, gFo.b, .035 * smoothstep( 160., 20., length( vViewPosition ) ) );'],
    ['#include <emissivemap_fragment>', `if ( gGl > .01 ) { vec2 cell = floor( vG + .0005 ) + floor( vF.z * 512. + .5 ) * .0139; /* aradeğer hatası pencereyi karıncalandırmasın */ float r = h21( cell ), on = step( .48, r ) * step( -.5, vF.y ); vec3 w = mix( vec3( 1., .74, .42 ), vec3( .86, .92, 1. ), step( .86, r ) ); totalEmissiveRadiance += fc.rgb * w * gGl * on * uNight * ( 1.6 + 2.2 * fract( r * 31.7 ) ) + w * gGl * on * uNight * .12; }`],
    ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gFo.r; reflectedLight.indirectSpecular *= mix( .55, 1.5, gGl );']]
  });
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
/** Hazır dizilerden çizilebilir geometri; sınırlar işçiden gelir, ana çekirdek köşeleri yeniden taramaz. */
export function cityMesh(p, material) {
  const g = new THREE.BufferGeometry(), A = (a, s, norm) => new THREE.BufferAttribute(a, s, norm); g.setAttribute('position', A(p.P, 3)); g.setAttribute('normal', A(p.N, 4, true)); g.setAttribute('uv', A(p.T, 2)); g.setAttribute('color', A(p.C, 4, true)); g.setAttribute('aF', A(p.F, 3)); g.setIndex(A(p.I, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...p.b.slice(0, 3)), new THREE.Vector3(...p.b.slice(3))); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, material); m.position.set(p.ox, 0, p.oz); return m;
}
