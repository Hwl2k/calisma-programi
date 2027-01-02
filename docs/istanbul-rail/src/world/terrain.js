// Arazi: dörtlü ağaç karoları. Zemin resmi her karo için Canvas'ta boyanır (uydu rengi + gerçek yol, kaldırım, park, bina gölgesi, ray yatağı).
import { THREE } from '../core/jsmRegistry.js';
import { clamp, lerp } from '../core/util.js';
import { hash2, mulberry32 } from '../core/rng.js';
import { sampleGroundHeight, MAP, water, seaMask } from '../geo/dem.js';
import { loadTile, keyAt, tileIndex } from '../geo/buildingData.js';
import { enuToLatLon } from '../geo/enu.js';
import { TEX, canvas, canvasTex } from './pbrTextureAtlas.js';
import { patch } from '../core/materials.js';
import { portals } from './track.js';

const ROOT = 8192, MIN = 256, GRID = 32;
let sat = null;
export async function loadSatellite(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('Uydu görüntüsü okunamadı (' + r.status + ')'); const im = new Image(), u = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'image/webp' })); im.src = u;
  try { await im.decode(); } catch { throw new Error('Uydu görüntüsü çözülemedi'); } finally { URL.revokeObjectURL(u); } sat = im;
}
export const satellite = () => sat;

export class Terrain {
  constructor(root, queue, q) { this.group = new THREE.Group(); this.group.name = 'arazi'; root.add(this.group); this.queue = queue; this.nodes = new Map(); this.route = null; this.q = q; this.pending = 0; this.base = patchGround; this.index = this.makeIndex(); this.sea = makeSea(); this.group.add(this.sea); }
  /** Bu karoya değen tünel ağzı (en çok bir tane). */
  mouths(x, z, size) { const p = (this.ports || []).find(p => p.x > x - 70 && p.x < x + size + 70 && p.z > z - 70 && p.z < z + size + 70); return p ? { uAgA: { value: new THREE.Vector4(p.x - x, p.z - z, p.dx, p.dz) }, uAgB: { value: new THREE.Vector4(p.y, p.g, p.w, 0) } } : null; }
  setRoute(route) { this.route = route; this.ports = route ? portals(route) : []; this.clear(); }
  clear() { for (const n of this.nodes.values()) this.drop(n); this.nodes.clear(); }
  drop(n) { if (n.mesh) { this.group.remove(n.mesh); n.mesh.geometry.dispose(); n.mesh.material.map.dispose(); n.mesh.material.dispose(); } n.dead = true; }
  /** OSM verisi yenilenince ilgili karolar yeniden boyanır. */
  refresh(x0, z0, x1, z1) { for (const [k, n] of this.nodes) if (n.x < x1 && n.x + n.size > x0 && n.z < z1 && n.z + n.size > z0 && n.size <= 1024) { this.drop(n); this.nodes.delete(k); } }
  makeIndex() { const I = [], n = GRID + 3; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; (i + j) & 1 ? I.push(a, c, b, b, c, d) : I.push(a, c, d, a, d, b); } return new THREE.BufferAttribute(new Uint16Array(I), 1); }
  update(cx, cz, cy = 0) {
    const R = this.q.terrain, want = new Set(), t = performance.now(); this.show = []; const x0 = Math.floor((cx - R) / ROOT), x1 = Math.floor((cx + R) / ROOT), z0 = Math.floor((cz - R) / ROOT), z1 = Math.floor((cz + R) / ROOT);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) this.visit(i * ROOT, j * ROOT, ROOT, cx, cz, cy, want);
    for (const [k, n] of this.nodes) { if (want.has(k)) { n.t = t; continue; } if (n.mesh) n.mesh.visible = false; else if (n.busy) { n.dead = true; this.nodes.delete(k); continue; } if (t - n.t > 9000 && !n.busy) { this.drop(n); this.nodes.delete(k); } }
    this.sea.position.set(Math.round(cx / 50) * 50, .15, Math.round(cz / 50) * 50);
  }
  visit(x, z, size, cx, cz, cy, want) {
    const k = size + '_' + x + '_' + z; let n = this.nodes.get(k); want.add(k); if (!n) { n = { x, z, size, t: performance.now() }; this.nodes.set(k, n); } const dx = Math.max(x - cx, cx - x - size, 0), dz = Math.max(z - cz, cz - z - size, 0), d = Math.hypot(dx, dz, Math.max(0, cy - 60) * .8); n.d = d; n.t = performance.now();
    if (!n.mesh && !n.busy) this.build(n); let split = size > MIN && d < size * (size > 1024 ? .8 : .95), ok = split;
    if (split) { const h = size / 2, C = [[x, z], [x + h, z], [x, z + h], [x + h, z + h]]; for (const [a, b] of C) { const c = this.nodes.get(h + '_' + a + '_' + b); if (!c || !c.mesh) ok = false; } const save = this.show.length; for (const [a, b] of C) this.visit(a, b, h, cx, cz, cy, want); if (!ok) { for (const m of this.show.splice(save)) m.mesh.visible = false; } }
    if (n.mesh) { n.mesh.visible = !ok; if (!ok) this.show.push(n); }
  }
  build(n) { n.busy = true; this.pending++; const p = n.size >= 1024 ? n.d / 1e5 + 1 - n.size / 1e4 : 2 + n.d / 1000; /* önce kaba karolar */ this.queue.add(this.make(n), p).catch(() => {}).finally(() => { n.busy = false; this.pending--; }); }
  * make(n) {
    const { x, z, size } = n, N = GRID + 3, c = size / GRID, P = new Float32Array(N * N * 3), T = new Float32Array(N * N * 2), H = new Float32Array(N * N), No = new Int8Array(N * N * 4);
    for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { const X = x + (i - 1) * c, Z = z + (j - 1) * c; H[j * N + i] = sampleGroundHeight(X, Z); } if (j % 6 === 5) yield; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, sk = i === 0 || j === 0 || i === N - 1 || j === N - 1, a = clamp(i, 1, N - 2), b = clamp(j, 1, N - 2), q = b * N + a; P[3 * k] = (a - 1) * c; P[3 * k + 1] = H[q] - (sk ? size * .03 + 3 : 0); P[3 * k + 2] = (b - 1) * c; T[2 * k] = (a - 1) / GRID; T[2 * k + 1] = 1 - (b - 1) / GRID; const nx = (H[q - 1] - H[q + 1]) / (2 * c), nz = (H[q - N] - H[q + N]) / (2 * c), l = Math.hypot(nx, 1, nz); No[4 * k] = nx / l * 127; No[4 * k + 1] = 127 / l; No[4 * k + 2] = nz / l * 127; }
    yield; const keys = []; if (size <= 1024) { const s = new Set(); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]]) { const e = enuToLatLon(x + a * size, z + b * size); s.add(keyAt(e.lat, e.lon)); } for (const k of s) if (tileIndex()[k]) keys.push(k); }
    const data = []; if (keys.length) yield Promise.all(keys.map(k => loadTile(k).then(r => { if (r) data.push(r); }, () => {}))); if (n.dead) return;
    const res = size <= 512 ? this.q.ground : Math.max(256, this.q.ground / 2), cv = canvas(res)[0]; yield* paintGround(cv, x, z, size, data, this.route); if (n.dead) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(No, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setIndex(this.index); g.computeBoundingSphere(); g.computeBoundingBox();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = this.q.aniso; tex.name = 'zemin:map'; const m = new THREE.Mesh(g, groundMaterial(tex, size, this.mouths(x, z, size))); m.position.set(x, 0, z); m.visible = false; m.receiveShadow = size <= 512; m.name = 'arazi'; m.updateMatrixWorld(); this.group.add(m); n.mesh = m; n.H = H;
  }
}
const patchGround = null;
function groundMaterial(tex, size, ag) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: .95 }); m.name = 'zemin'; m.envMapIntensity = .8; const k = (size / 3.2).toFixed(1);
  return patch(m, { key: 'zemin' + k + (ag ? 'a' : ''), uniforms: { uGr: { value: TEX.grass.map }, uAs: { value: TEX.asphalt.map }, ...ag }, vertPars: 'varying vec2 vD;' + (ag ? 'varying vec3 vYer;' : ''), vert: `vD = uv * ${k};` + (ag ? 'vYer = position;' : ''), fragPars: 'uniform sampler2D uGr, uAs; varying vec2 vD;' + (ag ? 'varying vec3 vYer; uniform vec4 uAgA, uAgB;' : ''), frag: [['#include <map_fragment>', (ag ? 'vec2 ap = vYer.xz - uAgA.xy; float ad = dot( ap, uAgA.zw ), au = ap.x * uAgA.w - ap.y * uAgA.z; if ( ad > 0. && ad < 60. && abs( au ) < uAgB.z && vYer.y < uAgB.x + ad * uAgB.y && vYer.y > uAgB.x - 9. + ad * ( uAgB.y + .02 ) ) discard; /* tünel ağzı: örtünün altı boştur */\n' : '') + `vec4 base = texture2D( map, vMapUv ); float fd0 = length( vViewPosition ), nr = 1. - smoothstep( 25., 210., fd0 ), gre = clamp( ( base.g - max( base.r, base.b ) ) * 26., 0., 1. );
 if ( nr > .01 ) { vec3 g = texture2D( uGr, vD ).rgb * texture2D( uGr, vD * .173 ).rgb * 46., a = vec3( texture2D( uAs, vD * 1.3 ).g * 9.2 ); base.rgb *= mix( vec3( 1. ), mix( a, g, gre ), nr * mix( .5, .8, gre ) ); } diffuseColor *= base;`], ['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float mx = max( base.r, max( base.g, base.b ) ), mn = min( base.r, min( base.g, base.b ) ); totalEmissiveRadiance += diffuseColor.rgb * vec3( 1., .78, .5 ) * uNight * .2 * ( 1. - smoothstep( .10, .22, ( mx - mn ) / max( mx, .01 ) ) ); }']] });
}
function makeSea() {
  const g = new THREE.PlaneGeometry(60000, 60000, 1, 1).rotateX(-Math.PI / 2), m = new THREE.MeshStandardMaterial({ color: '#1b4b60', roughness: .16, metalness: 0 }); m.name = 'deniz'; m.envMapIntensity = 1.5;
  const k = seaMask(), tx = new THREE.DataTexture(k.a, k.w, k.h, THREE.RedFormat); tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.name = 'deniz-maskesi'; tx.needsUpdate = true; const at = { value: new THREE.Vector3() };
  patch(m, { key: 'deniz', uniforms: { uMsk: { value: tx }, uAt: at }, vertPars: 'varying vec3 vSea; uniform vec3 uAt;', vert: 'vSea = position + uAt;', fragPars: `varying vec3 vSea; uniform sampler2D uMsk; vec3 dalga( vec2 p, float t ) { vec2 d = vec2( 0. ); float a = 1.; for ( int i = 0; i < 5; i ++ ) { float an = float( i ) * 2.4 + .5; vec2 k = vec2( cos( an ), sin( an ) ) * ( .09 * pow( 1.9, float( i ) ) ); float q = dot( p, k ) + t * ( .5 + float( i ) * .35 ) + sin( dot( p.yx, k ) * .7 ) * 1.3; d += k * cos( q ) * a * 2.2; a *= .62; } return normalize( vec3( - d.x, 6., - d.y ) ); }`, frag: [['#include <color_fragment>', `#include <color_fragment>\n { vec2 mu = ( vSea.xz - vec2( ${MAP.x0.toFixed(1)}, ${(MAP.z1 - MAP.h).toFixed(1)} ) ) / vec2( ${MAP.w.toFixed(1)}, ${MAP.h.toFixed(1)} ); if ( mu == clamp( mu, 0., 1. ) && texture2D( uMsk, mu ).r < .004 ) discard; }`], ['#include <normal_fragment_maps>', 'float sf = 1. / ( 1. + length( vViewPosition ) * .004 ); vec3 wn = normalize( mix( vec3( 0., 1., 0. ), dalga( vSea.xz, uTime ), sf ) ); normal = normalize( ( viewMatrix * vec4( wn, 0. ) ).xyz );']] });
  const s = new THREE.Mesh(g, m); s.name = 'deniz'; s.frustumCulled = false; at.value = s.position; return s;
}

const ROADC = ['#55575b', '#585a5d', '#5c5e60', '#606263', '#656665', '#6b6b69', '#75736e'];
/** Zemin resmi. Uydu rengi 20 m/piksel; yakın ayrıntı gerçek OSM geometrisinden boyanır. */
function* paintGround(cv, x, z, size, data, route) {
  const c = cv.getContext('2d'), W = cv.width, k = W / size, X = v => (v - x) * k, Z = v => (v - z) * k, r = mulberry32(hash2(x, z, size)); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.fillStyle = '#7f8468'; c.fillRect(0, 0, W, W);
  if (sat) { const sx = (x - MAP.x0) / MAP.w * sat.width, sz = (z - (MAP.z1 - MAP.h)) / MAP.h * sat.height, sw = size / MAP.w * sat.width, sh = size / MAP.h * sat.height; try { c.drawImage(sat, sx, sz, sw, sh, 0, 0, W, W); } catch { /* harita dışı */ } c.fillStyle = 'rgba(255,246,226,.10)'; c.fillRect(0, 0, W, W); }
  if (size > 1024) return; yield; const urban = data.some(d => d.b.length > 60), hit = (p, m) => { let a = 1e9, b = -1e9, e = 1e9, f = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); e = Math.min(e, q[1]); f = Math.max(f, q[1]); } return a < x + size + m && b > x - m && e < z + size + m && f > z - m; }, path = (p, close) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(X(q[0]), Z(q[1])) : c.moveTo(X(q[0]), Z(q[1]))); if (close) c.closePath(); };
  if (urban) { c.fillStyle = 'rgba(158,150,134,.34)'; c.fillRect(0, 0, W, W); } c.lineJoin = c.lineCap = 'round';
  if (size <= 512) for (let i = 0; i < size * .7; i++) { const a = r() * W, b = r() * W, q = (2 + r() * 9) * k, e = r(); c.fillStyle = e < .55 ? `rgba(${98 + r() * 24 | 0},${116 + r() * 18 | 0},${62 + r() * 14 | 0},.20)` : `rgba(${140 + r() * 30 | 0},${124 + r() * 24 | 0},${98 + r() * 20 | 0},.16)`; c.beginPath(); c.ellipse(a, b, q, q * (.4 + r() * .6), r() * 3, 0, 7); c.fill(); }
  for (const d of data) for (const g of d.g) if (hit(g.p, 4)) { path(g.p, true); c.fillStyle = g.k === 4 ? '#6f8f4c' : g.k === 2 ? '#566b3c' : '#7b8f52'; c.globalAlpha = .88; c.fill(); c.globalAlpha = 1; } yield;
  const B = []; for (const d of data) for (const b of d.b) if (hit(b.o, 6)) B.push(b); if (size <= 512) { let n = 0; c.fillStyle = '#a9a294'; c.strokeStyle = 'rgba(172,164,148,.75)'; c.lineWidth = 5 * k; for (const b of B) { path(b.o, true); c.stroke(); if (++n % 160 === 0) yield; } } else { c.fillStyle = 'rgba(120,112,100,.5)'; for (const b of B) { path(b.o, true); c.fill(); } } yield;
  const RD = []; for (const d of data) for (const q of d.r) if (!q.bridge && hit(q.p, 20)) RD.push(q); RD.sort((a, b) => b.k - a.k);
  if (k > .9) { c.strokeStyle = '#b3aea2'; for (const q of RD) if (q.k < 6) { path(q.p); c.lineWidth = (q.w + 3.4) * k; c.stroke(); } c.strokeStyle = '#8d897f'; for (const q of RD) if (q.k < 6) { path(q.p); c.lineWidth = (q.w + .5) * k; c.stroke(); } } yield;
  for (const q of RD) { path(q.p); c.strokeStyle = ROADC[q.k]; c.lineWidth = Math.max(1, q.w * k); c.stroke(); } if (k > 1.4) { c.strokeStyle = 'rgba(40,40,42,.16)'; for (const q of RD) if (q.k < 6) { path(q.p); c.lineWidth = q.w * k * .28; c.setLineDash([30 * k * r() + 8, 60 * k * r() + 10]); c.stroke(); } c.setLineDash([]); c.strokeStyle = 'rgba(236,234,226,.85)'; c.lineCap = 'butt'; for (const q of RD) if (q.k < 5) { path(q.p); c.lineWidth = .16 * k; if (q.w > 9) { c.setLineDash([]); c.save(); c.stroke(); c.restore(); } c.setLineDash([3 * k, 5 * k]); c.stroke(); } c.setLineDash([]); c.lineCap = 'round'; } yield;
  if (k > .9) { let n = 0; c.strokeStyle = 'rgba(30,26,20,.20)'; for (const b of B) { path(b.o, true); c.lineWidth = 2.4 * k; c.stroke(); c.fillStyle = 'rgba(40,36,30,.55)'; c.fill(); if (++n % 160 === 0) yield; } c.strokeStyle = 'rgba(24,20,16,.26)'; for (const b of B) { path(b.o, true); c.lineWidth = .9 * k; c.stroke(); } } yield;
  if (route) { const S = [], R = size * .75; for (let i = 0; i < route.N; i += 3) { const px = route.X[i], pz = route.Z[i]; if (px > x - R && px < x + size + R && pz > z - R && pz < z + size + R && !route.inTunnel(i * 2)) S.push(i); } const strip = (w, col, off = 0) => { c.strokeStyle = col; c.lineWidth = w * k; c.lineCap = 'butt'; c.beginPath(); let last = -99; for (const i of S) { const h = route.H[i], a = X(route.X[i] + Math.cos(h) * off), b = Z(route.Z[i] + Math.sin(h) * off); i - last > 3 ? c.moveTo(a, b) : c.lineTo(a, b); last = i; } c.stroke(); }; if (S.length) { strip(34, 'rgba(112,120,78,.55)'); strip(27, 'rgba(122,118,88,.75)'); strip(19, '#8c8578', 1.4); } }
  void water; void lerp;
}
export { canvasTex as _ct };
