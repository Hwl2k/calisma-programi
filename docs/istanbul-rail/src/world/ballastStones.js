// Üç boyutlu balast: kırma taşlar tek tek modellenir (köşeli, düz yüzlü, her biri ayrı boy, dönüş ve renkte).
// Taşlar 3 m'lik yamalar halinde ekseni izler; yalnız kameranın gördüğü yamalar çizilir. Menzil kalite basamağından gelir:
//   yakın yama: bütün taşlar, tam ayrıntı · uzak yama: aynı taşların büyükleri, sekiz yüzlü · daha ötesi: aynı görünümdeki balast dokusu.
import { THREE } from '../core/jsmRegistry.js';
import { mat } from '../core/materials.js';
import { mulberry32, poisson, range } from '../core/rng.js';
import { protos, stone, STONE_RANGE } from './stoneShapes.js';
import { KERB, kerbAt, viaAt } from './lineside.js';
import { tracksAt } from './proceduralScatter.js';

const TILE = 3, SLEEPER = .6, RAIL = .7535;
export const BED = -.232; // yatak üstü

const V = THREE.Vector3, PAS = [.17, .085, .05];
const TANE = `varying vec3 vTas; float th( vec3 p ) { p = fract( p * .3183099 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float tn( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3. - 2. * f ); return mix( mix( mix( th( i ), th( i + vec3( 1, 0, 0 ) ), f.x ), mix( th( i + vec3( 0, 1, 0 ) ), th( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( th( i + vec3( 0, 0, 1 ) ), th( i + vec3( 1, 0, 1 ) ), f.x ), mix( th( i + vec3( 0, 1, 1 ) ), th( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }\n`;
/** Yamadaki taşların listesi. ray: hattın altı (travers ve ray boşlukları bırakılır); ara: 1 m enli düz şerit. */
function layout(kind, seed, fine) {
  const r = mulberry32(seed), W = kind === 'ray' ? 3.44 : 1, L = [], put = (x, z, k, y) => { const q = stone(r, x, y, z, k); if (kind === 'ray') { const t = .42 * Math.exp(-(((Math.abs(x) - RAIL) / .24) ** 2)); q.c = q.c.map((v, i) => v + (PAS[i] - v) * t); } L.push(q); }; // rayın yanındaki taşlara pas tozu siner
  for (const [a, b] of poisson(r, W, TILE, fine ? .077 : .092, 14)) {
    const x = a - W / 2, z = b - TILE / 2, k = (fine ? .031 : .036) + .034 * r() ** 1.5; if (kind === 'ray') { const dr = Math.abs(Math.abs(x) - RAIL), q = ((z % SLEEPER) + SLEEPER) % SLEEPER, sl = Math.min(q, SLEEPER - q) < .118 + k * .6 /* yama ortası bir traversin üstündedir */ && Math.abs(x) < 1.3 + k * .7; if (sl) { if (r() < .035 && dr > .2) put(x, z, k * .75, (Math.abs(x) < .45 ? .016 : .066) + k * .45); continue; } if (dr < .1) { if (k < .05) put(x, z, k * .8, -.012); continue; } const lim = Math.abs(x) < RAIL ? .03 : .036; put(x, z, k, Math.min(lim, k * range(r, .2, .75))); } else put(x, z, k * 1.06, k * range(r, .1, .7)); }
  for (let i = 0; i < (kind === 'ray' ? 10 : 9); i++) { const x = range(r, -W / 2, W / 2), z = range(r, -1.45, 1.45); if (kind === 'ray' && Math.abs(Math.abs(x) - RAIL) < .22) continue; put(x, z, range(r, .04, .062), range(r, .05, .07)); } // üstte kalmış, dağınık taşlar
  const o = L.map(q => q.r).sort((a, b) => b - a), cut = o[Math.floor(o.length * .52)]; for (const q of L) q.big = q.r >= cut ? 1 : 0; return L;
}
function build(list, kind, far, seed) {
  const P = protos(kind, mulberry32(seed)), use = far ? list.filter(q => q.big) : list, nv = use.reduce((a, q) => a + P[q.id].p.length, 0), pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), ce = new Float32Array(nv * 4), ix = [], m = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v = new V(); let n = 0;
  for (const q of use) { const g = P[q.id], k = q.r * (far ? 1.16 : 1); m.compose(new V(q.x, q.y, q.z), q0.setFromEuler(q.e), new V(k * q.s[0], k * q.s[1], k * q.s[2])); for (const i of g.ix) ix.push(n + i); for (const p of g.p) { v.copy(p).applyMatrix4(m); const ao = .34 + .66 * Math.min(1, Math.max(0, (v.y + .035) / .085)); pos.set([v.x, v.y, v.z], n * 3); col.set(q.c.map(c => c * ao), n * 3); ce.set([q.x, q.y, q.z, q.big], n * 4); n++; } }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.BufferAttribute(col, 3)); G.setAttribute('aM', new THREE.BufferAttribute(ce, 4)); G.setIndex(ix); G.computeVertexNormals(); G.userData.stones = use.length; return G;
}

export class BallastStones {
  constructor(root, q) {
    this.group = new THREE.Group(); this.group.name = 'balast-taşları'; root.add(this.group); this.R = null; this.C = new Map(); this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sp = new THREE.Sphere(new V(), 2.5); this.u = { uTas: STONE_RANGE }; this.stats = { stones: 0, tiles: 0 };
    this.mat = mat({ vc: true, rough: .93, name: 'balast-taşı', patch: { key: 'tas', uniforms: this.u, vertPars: 'attribute vec4 aM; uniform vec2 uTas; varying vec3 vTas;', vert: '{ float td = length( ( modelViewMatrix * instanceMatrix * vec4( aM.xyz, 1. ) ).xyz ), tk = 1. - smoothstep( uTas.y * .68, uTas.y * .97, td ); if ( aM.w < .5 ) tk *= 1. - smoothstep( uTas.x * .6, uTas.x * .95, td ); transformed = aM.xyz + ( transformed - aM.xyz ) * tk; vTas = position - aM.xyz + fract( aM.xyz * 7.31 ) * 9.; }', fragPars: TANE, frag: [['#include <color_fragment>', `#include <color_fragment>
 float tasUz = length( vViewPosition ); if ( tasUz < 9. ) { float ty = 1. - smoothstep( 3., 9., tasUz ), ta = tn( vTas * 34. ), ti = tn( vTas * 190. ); diffuseColor.rgb *= mix( 1., ( .78 + .44 * ta ) * ( .66 + .68 * ti ), ty ); } // yakında kırık yüzün tane deseni`]] } }); this.mat.flatShading = true; this.set(q);
  }
  set(q) {
    this.q = q; const [a, b] = q.tas, kind = q.tas[0] > 12 ? 20 : 12; this.near = a; this.far = b; this.u.uTas.value.set(Math.max(a, .1), b); if (this.kind === kind && this.cap === b) return; this.kind = kind; this.cap = b; for (const m of this.group.children.slice()) { m.geometry.dispose(); m.dispose(); this.group.remove(m); } this.M = {};
    for (const [n, k] of [['ray', 0], ['ray', 1], ['ara', 0], ['ara', 1]]) { const L = layout(n, 411 + k * 7 + (n === 'ara' ? 50 : 0), kind === 20); for (const far of [0, 1]) { const g = build(L, far ? 8 : kind, far, 91 + k), cap = Math.ceil(b * 2 / TILE) * (n === 'ray' ? 3 : 12), h = new THREE.InstancedMesh(g, this.mat, cap); h.instanceMatrix.setUsage(THREE.DynamicDrawUsage); h.frustumCulled = false; h.receiveShadow = true; h.name = 'balast-taşı:' + n + (far ? ':uzak' : ''); h.count = 0; h.visible = false; this.group.add(h); this.M[n + k + far] = h; } }
  }
  setRoute(R) { this.R = R; this.C.clear(); }
  /** Bir yama dizisinin (3 m) şeritleri: { tür, matris, merkez }. */
  tiles(k) {
    let L = this.C.get(k); if (L) return L; L = []; this.C.set(k, L); const R = this.R, s = (k + .5) * TILE; if (s < 2 || s > R.len - 2 || R.inTunnel(s, -2)) return L; const h = R.val(R.half, s), T = tracksAt(R, s), x = T.length > 2 ? T[2] - h : 0, e = 1.72 * Math.sin(R.val(R.C, s)), i = h - 1.72;
    const add = (t, u, v, tr, sx = 1, dv = 0) => { const a = R.point(s, u, v, tr, [0, 0, 0]), b = R.point(s, u + .5, v + dv * .5, tr, [0, 0, 0]), f = R.point(s + TILE / 2, u, v, tr, [0, 0, 0]), g = R.point(s - TILE / 2, u, v, tr, [0, 0, 0]), X = new V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), Z = new V(g[0] - f[0], g[1] - f[1], g[2] - f[2]), sz = Z.length() / TILE; Z.normalize(); const Y = Z.clone().cross(X).normalize(), va = (k * 7 + L.length * 3) % 4; if (va & 1) { X.negate(); Z.negate(); } L.push({ t: t + (va >> 1), c: new V(...a), m: new THREE.Matrix4().makeBasis(X.multiplyScalar(sx), Y, Z.multiplyScalar(sz)) }); };
    for (const t of T) add('ray', t, BED, t); const strip = (a, b, v) => { const w = b - a; if (w < .2) return; if (w <= 1.05) return add('ara', (a + b) / 2, v, null, w); const n = Math.ceil(w - .02); for (let j = 0; j < n; j++) add('ara', a + .5 + (w - 1) * j / (n - 1), v, null); };
    if (h <= 3.4) strip(-i, i, BED - .035); else { strip(-i + .78, i - .78, -.63); for (const k of [-1, 1]) add('ara', k * (i - .39), -.435, null, .8, k * .5); } /* durak yaklaşımında hatlar arası çukurdur */ if (x) strip(h + 1.72, h + x - 1.72, BED); if (kerbAt(R, s)) { strip(-(h + KERB.u - .02), -(h + 1.72), BED - .015 + e); strip(h + x + 1.72, h + x + KERB.u - .02, BED - .015 - e); } else if (!viaAt(s)) { add('ara', -(h + 2.4), -.6, null, 1.12, .6); add('ara', h + x + 2.4, -.6, null, 1.12, -.6); } /* kenarsız yerde şev */ return L;
  }
  update(cam, on) {
    const R = this.R; this.group.visible = false; if (!on || !R) return; cam.updateMatrixWorld(); const p = cam.position, q = R.nearest(p.x, p.z, 90); if (!q || Math.abs(q.u) > this.far + 9) return; const M = this.M, ox = Math.round(p.x / 50) * 50, oz = Math.round(p.z / 50) * 50, k0 = Math.floor((q.s - this.far) / TILE), k1 = Math.ceil((q.s + this.far) / TILE); if (this.C.size > 400) this.C.clear();
    const wp = _v.setFromMatrixPosition(cam.matrixWorld), dx = wp.x - p.x, dz = wp.z - p.z; this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const k in M) M[k].count = 0; let st = 0, nt = 0;
    for (let k = k0; k <= k1; k++) for (const t of this.tiles(k)) { const d = t.c.distanceTo(p); if (d > this.far + 1.5) continue; this.sp.center.set(t.c.x + dx, t.c.y, t.c.z + dz); if (!this.fr.intersectsSphere(this.sp)) continue; const h = M[t.t + (d < this.near + 2 ? 0 : 1)], n = h.count; if (n >= h.instanceMatrix.count) continue; const A = h.instanceMatrix.array; A.set(t.m.elements, n * 16); A[16 * n + 12] = t.c.x - ox; A[16 * n + 13] = t.c.y; A[16 * n + 14] = t.c.z - oz; h.count = n + 1; st += h.geometry.userData.stones; nt++; }
    for (const k in M) { const h = M[k]; h.visible = h.count > 0; if (!h.visible) continue; h.position.set(ox, 0, oz); h.instanceMatrix.clearUpdateRanges(); h.instanceMatrix.addUpdateRange(0, h.count * 16); h.instanceMatrix.needsUpdate = true; } this.group.visible = nt > 0; this.stats.stones = st; this.stats.tiles = nt;
  }
  /** Öz denetim: ray üstüne en çok yaklaşan taş (v = 0 ray üstü) ve kalınlığı sıfır taş var mı. */
  check() { let hi = -1; for (const k of ['ray00', 'ray10']) { const P = this.M[k].geometry.attributes.position; for (let i = 0; i < P.count; i++) hi = Math.max(hi, P.getY(i) + BED); } return { top: hi, stones: this.stats.stones }; }
}
const _v = new V();
