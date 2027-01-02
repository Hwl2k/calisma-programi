// Dışarıdaki yağmur: kameranın çevresinde akan çizgiler. Göğün kapanması ve zeminin ıslanması sky.js ile materials.js içinde aynı sayıyı kullanır.
import { THREE } from '../core/jsmRegistry.js';
import { mulberry32 } from '../core/rng.js';
import { clamp, lerp, mod } from '../core/util.js';
import { U } from '../core/materials.js';

const BOX = [26, 16, 26], COUNT = { 'Ultra': 1500, 'Yüksek': 1500, 'Orta': 900, 'Düşük': 420 };
export class RainFall {
  constructor(root) {
    const n = 1500, r = mulberry32(77), P = new Float32Array(n * 6), E = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [r(), r(), r()]; P.set([...a, ...a], i * 6); E[2 * i + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.BufferAttribute(E, 1)); this.u = { uOff: { value: new THREE.Vector3() }, uRel: { value: new THREE.Vector3() }, uCol: { value: new THREE.Vector3() }, uNear: { value: 1.5 }, uK: { value: 0 } };
    this.mesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ name: 'yağmur-çizgisi', uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `attribute float aE; uniform vec3 uOff, uRel; uniform float uNear; varying float vA; void main() { vec3 B = vec3( ${BOX.map(v => v.toFixed(1)).join(', ')} ), p = ( fract( position - uOff ) - .5 ) * B; float d = length( p.xz ); vA = smoothstep( uNear, uNear + 1.5, d ) * smoothstep( B.x * .5, B.x * .32, d ) * ( .35 + .65 * aE ); p += uRel * ( aE - .5 ) * .022; gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1. ); }`, fragmentShader: 'uniform vec3 uCol; uniform float uK; varying float vA; void main() { gl_FragColor = vec4( uCol, vA * uK );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 40; this.mesh.name = 'yağmur'; root.add(this.mesh); this.t = new THREE.Vector3(); this.pc = new THREE.Vector3(); this.k = 0;
  }
  /** k: şiddet (0–1), cam: kamera konumu, cover: 0 açık – 1 kapalı (tünel, vagon içi) */
  update(dt, k, cam, cover, cab, q) {
    this.k += (k - this.k) * (1 - Math.exp(-dt / 1.2)); const a = this.k * (1 - cover), h = this.mesh; h.visible = a > .01; const v = _v.subVectors(cam, this.pc).divideScalar(Math.max(dt, 1e-3)); if (v.length() > 60) v.set(0, 0, 0); this.pc.copy(cam); if (!h.visible) return; const wx = 1.1, wy = -8.6, wz = .7; this.t.x = mod(this.t.x + wx * dt, 1e4); this.t.y = mod(this.t.y - wy * dt, 1e4); this.t.z = mod(this.t.z + wz * dt, 1e4); const o = this.u; o.uOff.value.set(mod((cam.x - this.t.x) / BOX[0], 1), mod((cam.y + this.t.y) / BOX[1], 1), mod((cam.z - this.t.z) / BOX[2], 1)); o.uRel.value.set(wx - v.x, wy - v.y, wz - v.z); const f = U.fog.dis.value, n = U.night.value; o.uCol.value.set(lerp(f.x * 1.9, .1, n), lerp(f.y * 1.9, .11, n), lerp(f.z * 1.9, .13, n)); o.uK.value = clamp(a, 0, 1) * (cab ? .2 : .26); o.uNear.value = cab ? 2.6 : 1.2; h.position.copy(cam); h.geometry.setDrawRange(0, 2 * Math.round((COUNT[q] || 900) * (.35 + .65 * this.k)));
  }
}
const _v = new THREE.Vector3();
