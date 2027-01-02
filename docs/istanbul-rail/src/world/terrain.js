// Arazi: dörtlü ağaç karoları. Yükseklik ağı ve zemin resmi işçi çekirdeklerde hazırlanır (groundTile.js); burada yalnız çizime bağlanır.
import { THREE } from '../core/jsmRegistry.js';
import { MAP, seaMask } from '../geo/dem.js';
import { TEX } from './pbrTextureAtlas.js';
import { GRID, groundTile } from './groundTile.js';
import { patch } from '../core/materials.js';
import { portals } from './track.js';

const ROOT = 8192, MIN = 256;
let sat = null;
export async function loadSatellite(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('Uydu görüntüsü okunamadı (' + r.status + ')'); const im = new Image(), u = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'image/webp' })); im.src = u;
  try { await im.decode(); } catch { throw new Error('Uydu görüntüsü çözülemedi'); } finally { URL.revokeObjectURL(u); }
  sat = im; if (typeof createImageBitmap !== 'undefined') try { sat = await createImageBitmap(im); } catch { /* çözülmüş resim yoksa asıl resim kullanılır */ } // bir kez çözülür; her karoda yeniden çözülseydi parça başına 150 ms giderdi
}
export const satellite = () => sat;

export class Terrain {
  constructor(root, queue, q, isci) { this.isci = isci; this.group = new THREE.Group(); this.group.name = 'arazi'; root.add(this.group); this.queue = queue; this.nodes = new Map(); this.route = null; this.q = q; this.pending = 0; this.index = this.makeIndex(); this.sea = makeSea(); this.group.add(this.sea); }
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
  build(n) { n.busy = true; this.pending++; const p = n.size >= 1024 ? n.d / 1e5 + 1 - n.size / 1e4 : 2 + n.d / 1000; /* önce kaba karolar */ this.queue.add(this.make(n, p), p).catch(() => {}).finally(() => { n.busy = false; this.pending--; }); }
  /** Uydu resminin bu karoya düşen parçası: işçiye koca resim yerine yalnız o parça gider. */
  sat(x, z, size) { if (!sat) return null; const kx = sat.width / MAP.w, kz = sat.height / MAP.h; return { im: sat, x: (x - MAP.x0) * kx, z: (z - (MAP.z1 - MAP.h)) * kz, w: size * kx, h: size * kz }; }
  async cut(s) { if (!s) return null; const x0 = Math.max(0, Math.floor(s.x) - 2), z0 = Math.max(0, Math.floor(s.z) - 2), x1 = Math.min(s.im.width, Math.ceil(s.x + s.w) + 2), z1 = Math.min(s.im.height, Math.ceil(s.z + s.h) + 2); return x1 > x0 && z1 > z0 ? { ...s, im: await createImageBitmap(s.im, x0, z0, x1 - x0, z1 - z0), x: s.x - x0, z: s.z - z0 } : null; }
  * make(n, prio) {
    const { x, z, size } = n, res = size <= 512 ? this.q.ground : Math.max(256, this.q.ground / 2), J = { x, z, size, res, sat: null }, dead = () => !!n.dead, S = this.sat(x, z, size); let D = null, main = !this.isci.ok;
    if (!main) { yield this.cut(S).then(s => { J.sat = s; return this.isci.calis('zemin', J, prio, dead, s ? [s.im] : []); }).then(r => { D = r; }, () => { main = true; }); } if (n.dead) return; if (main) { J.sat = S; D = yield* groundTile(J, { route: this.route, dead }); } if (!D || n.dead) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(D.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(D.No, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(D.T, 2)); g.setIndex(this.index); g.boundingBox = new THREE.Box3(new THREE.Vector3(0, D.b[0], 0), new THREE.Vector3(size, D.b[1], size)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const tex = D.px ? pixelTexture(D.px, res) : new THREE.CanvasTexture(D.cv); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = this.q.aniso; tex.name = 'zemin:map'; const m = new THREE.Mesh(g, groundMaterial(tex, size, this.mouths(x, z, size), D.delik)); m.position.set(x, 0, z); m.visible = false; m.receiveShadow = size <= 512; m.name = 'arazi'; m.updateMatrixWorld(); this.group.add(m); n.mesh = m; n.H = D.H; yield res * res * 4;
  }
}
/** İşçiden gelen ham pikseller. Ekran kartına yüklenince ana bellekteki kopya bırakılır. */
function pixelTexture(px, res) { const t = new THREE.DataTexture(new Uint8Array(px.buffer), res, res); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; return t; }
function groundMaterial(tex, size, ag, delik) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: .95 }); m.name = 'zemin'; m.envMapIntensity = .8; const k = (size / 3.2).toFixed(1);
  return patch(m, { key: 'zemin' + k + (ag ? 'a' : '') + (delik ? 'd' : ''), uniforms: { uGr: { value: TEX.grass.map }, uAs: { value: TEX.asphalt.map }, ...ag }, vertPars: 'varying vec2 vD;' + (ag ? 'varying vec3 vYer;' : ''), vert: `vD = uv * ${k};` + (ag ? 'vYer = position;' : ''), fragPars: 'uniform sampler2D uGr, uAs; varying vec2 vD;' + (ag ? 'varying vec3 vYer; uniform vec4 uAgA, uAgB;' : ''), frag: [['#include <map_fragment>', (ag ? 'vec2 ap = vYer.xz - uAgA.xy; float ad = dot( ap, uAgA.zw ), au = ap.x * uAgA.w - ap.y * uAgA.z; if ( ad > 0. && ad < 60. && abs( au ) < uAgB.z && vYer.y < uAgB.x + ad * uAgB.y && vYer.y > uAgB.x - 9. + ad * ( uAgB.y + .02 ) ) discard; /* tünel ağzı: örtünün altı boştur */\n' : '') + `vec4 base = texture2D( map, vMapUv ); ${delik ? 'if ( base.a < .5 ) discard; /* alt geçit yarması */ base = vec4( base.rgb / base.a, 1. );' : ''} float fd0 = length( vViewPosition ), nr = 1. - smoothstep( 25., 210., fd0 ), gre = clamp( ( base.g - max( base.r, base.b ) ) * 26., 0., 1. );
 if ( nr > .01 ) { vec3 g = texture2D( uGr, vD ).rgb * texture2D( uGr, vD * .173 ).rgb * 46., a = vec3( texture2D( uAs, vD * 1.3 ).g * 9.2 ); base.rgb *= mix( vec3( 1. ), mix( a, g, gre ), nr * mix( .5, .8, gre ) ); } diffuseColor *= base;`], ['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float mx = max( base.r, max( base.g, base.b ) ), mn = min( base.r, min( base.g, base.b ) ); totalEmissiveRadiance += diffuseColor.rgb * vec3( 1., .78, .5 ) * uNight * .2 * ( 1. - smoothstep( .10, .22, ( mx - mn ) / max( mx, .01 ) ) ); }']] });
}
function makeSea() {
  const g = new THREE.PlaneGeometry(60000, 60000, 1, 1).rotateX(-Math.PI / 2), m = new THREE.MeshStandardMaterial({ color: '#1b4b60', roughness: .16, metalness: 0 }); m.name = 'deniz'; m.envMapIntensity = 1.5;
  const k = seaMask(), tx = new THREE.DataTexture(k.a, k.w, k.h, THREE.RedFormat); tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.name = 'deniz-maskesi'; tx.needsUpdate = true; const at = { value: new THREE.Vector3() };
  patch(m, { key: 'deniz', uniforms: { uMsk: { value: tx }, uAt: at }, vertPars: 'varying vec3 vSea; uniform vec3 uAt;', vert: 'vSea = position + uAt;', fragPars: `varying vec3 vSea; uniform sampler2D uMsk; vec3 dalga( vec2 p, float t ) { vec2 d = vec2( 0. ); float a = 1.; for ( int i = 0; i < 5; i ++ ) { float an = float( i ) * 2.4 + .5; vec2 k = vec2( cos( an ), sin( an ) ) * ( .09 * pow( 1.9, float( i ) ) ); float q = dot( p, k ) + t * ( .5 + float( i ) * .35 ) + sin( dot( p.yx, k ) * .7 ) * 1.3; d += k * cos( q ) * a * 2.2; a *= .62; } return normalize( vec3( - d.x, 6., - d.y ) ); }`, frag: [['#include <color_fragment>', `#include <color_fragment>\n { vec2 mu = ( vSea.xz - vec2( ${MAP.x0.toFixed(1)}, ${(MAP.z1 - MAP.h).toFixed(1)} ) ) / vec2( ${MAP.w.toFixed(1)}, ${MAP.h.toFixed(1)} ); if ( mu == clamp( mu, 0., 1. ) && texture2D( uMsk, mu ).r < .004 ) discard; }`], ['#include <normal_fragment_maps>', 'float sf = 1. / ( 1. + length( vViewPosition ) * .004 ); vec3 wn = normalize( mix( vec3( 0., 1., 0. ), dalga( vSea.xz, uTime ), sf ) ); normal = normalize( ( viewMatrix * vec4( wn, 0. ) ).xyz );']] });
  const s = new THREE.Mesh(g, m); s.name = 'deniz'; s.frustumCulled = false; at.value = s.position; return s;
}
