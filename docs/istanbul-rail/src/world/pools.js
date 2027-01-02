// Örnek havuzları: her nesne türü için tek InstancedMesh. Hücreler (128 m) kameraya yakınlığa göre toplanır; uzak tür için ayrı ayrıntı düzeyi.
import { THREE } from '../core/threeCore.js';

export const CELL = 128;
export class Pools {
  constructor(root) { this.group = new THREE.Group(); this.group.name = 'serpiştirme'; root.add(this.group); this.types = new Map(); this.cells = new Map(); this.dirty = true; this.lx = 1e9; this.lz = 0; this.scale = 1; }
  /** @param {string} name @param {object} o { geo, mat, r yarıçap, r0 iç yarıçap, cap, color, shadow, dom } */
  type(name, o) { const m = new THREE.InstancedMesh(o.geo, o.mat, o.cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = !!o.shadow; m.receiveShadow = o.receive !== false; m.name = 'havuz:' + name; if (o.color) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(o.cap * 3).fill(1), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); } this.group.add(m); this.types.set(name, { ...o, name, mesh: m, wanted: 0 }); return m; }
  /** Bir katmanın hücresini yazar. lists: { tür: { m: Float32Array(16n) hücre köşesine göre, c?: Float32Array(3n) } } */
  put(key, x, z, lists) { this.cells.set(key, { x, z, lists }); this.dirty = true; }
  drop(prefix) { for (const k of this.cells.keys()) if (k.startsWith(prefix)) this.cells.delete(k); this.dirty = true; }
  has(key) { return this.cells.has(key); }
  update(cx, cz, fx = 0, fz = 0, force = false) {
    if (!force && !this.dirty && Math.hypot(cx - this.lx, cz - this.lz) < 7 && Math.hypot(fx - (this.fx || 0), fz - (this.fz || 0)) < .35) return; this.dirty = false; this.lx = cx; this.lz = cz; this.fx = fx; this.fz = fz; const ox = Math.round(cx / 64) * 64, oz = Math.round(cz / 64) * 64, C = [];
    for (const c of this.cells.values()) { const dx = Math.max(c.x - cx, cx - c.x - CELL, 0), dz = Math.max(c.z - cz, cz - c.z - CELL, 0); c.d = Math.hypot(dx, dz); const mx = c.x + CELL / 2 - cx, mz = c.z + CELL / 2 - cz; c.back = (mx * fx + mz * fz) < -130; C.push(c); } C.sort((a, b) => a.d - b.d);
    for (const t of this.types.values()) { const R = t.r * (t.fixed ? 1 : this.scale), r0 = (t.r0 || 0) /* yakın tür her basamakta aynı menzilde biter */, A = t.mesh.instanceMatrix.array, K = t.mesh.instanceColor && t.mesh.instanceColor.array; let n = 0, w = 0; const R2 = R * R, r2 = r0 * r0; for (const c of C) { if (c.d > R) break; if (c.d < r0 || c.back && c.d > 40) continue; const L = c.lists[t.src || t.name]; if (!L) continue; const q = L.m.length / 16; if (c.d < 130) { /* yakın hücre: örnekler tek tek elenir, arkadaki ve menzil dışındaki çizilmez */
        const B = L.m, X = c.x - ox, Z = c.z - oz, X0 = c.x - cx, Z0 = c.z - cz, back = t.shadow ? -34 : -11; for (let j = 0; j < q; j++) { const a = B[16 * j + 12] + X0, b = B[16 * j + 14] + Z0, d = a * a + b * b; if (d > R2 || d < r2 || a * fx + b * fz < back) continue; w++; if (n >= t.cap) continue; for (let i = 0; i < 16; i++) A[16 * n + i] = B[16 * j + i]; A[16 * n + 12] += X; A[16 * n + 14] += Z; if (K && L.c) { K[3 * n] = L.c[3 * j]; K[3 * n + 1] = L.c[3 * j + 1]; K[3 * n + 2] = L.c[3 * j + 2]; } n++; } continue; }
      w += q; const e = Math.min(q, t.cap - n); if (e <= 0) continue; A.set(e === q ? L.m : L.m.subarray(0, e * 16), n * 16); const X = c.x - ox, Z = c.z - oz; for (let i = n; i < n + e; i++) { A[16 * i + 12] += X; A[16 * i + 14] += Z; } if (K && L.c) K.set(e === q ? L.c : L.c.subarray(0, e * 3), n * 3); n += e; } t.mesh.count = n; t.wanted = w; t.mesh.visible = n > 0; t.mesh.position.set(ox, 0, oz); t.mesh.instanceMatrix.clearUpdateRanges(); t.mesh.instanceMatrix.addUpdateRange(0, n * 16); t.mesh.instanceMatrix.needsUpdate = true; if (K) { t.mesh.instanceColor.clearUpdateRanges(); t.mesh.instanceColor.addUpdateRange(0, n * 3); t.mesh.instanceColor.needsUpdate = true; } }
  }
  stats() { let n = 0, over = []; for (const t of this.types.values()) { n += t.mesh.count; if (t.wanted > t.cap) over.push(t.name + ' ' + t.wanted + '/' + t.cap); } return { types: this.types.size, instances: n, over }; }
}
/** Hücrelere bölen toplayıcı: dünya konumuyla eklenir, hücre köşesine göre saklanır. */
export class Scatter {
  constructor() { this.cells = new Map(); this.m = new THREE.Matrix4(); this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.s = new THREE.Vector3(); this.n = 0; }
  add(type, x, y, z, { ry = 0, rx = 0, rz = 0, s = 1, sx, sy, sz, c = null } = {}) { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = i + '_' + j; let C = this.cells.get(k); if (!C) this.cells.set(k, C = { x: i * CELL, z: j * CELL, L: {} }); const L = C.L[type] || (C.L[type] = { m: [], c: [] }); this.m.compose(this.p.set(x - C.x, y, z - C.z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.s.set(sx ?? s, sy ?? s, sz ?? s)); for (let t = 0; t < 16; t++) L.m.push(this.m.elements[t]); if (c) L.c.push(c[0], c[1], c[2]); this.n++; }
  /** Hücreler düz dizilere çevrilmiş olarak; işçi çekirdekten ana çekirdeğe bu biçimde geçer. */
  lists() { return [...this.cells].map(([k, C]) => { const o = {}; for (const t in C.L) o[t] = { m: new Float32Array(C.L[t].m), c: C.L[t].c.length ? new Float32Array(C.L[t].c) : null }; return { k, x: C.x, z: C.z, o }; }); }
  commit(pools, prefix) { for (const c of this.lists()) pools.put(prefix + c.k, c.x, c.z, c.o); }
}
