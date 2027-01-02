// Şehir akışı: kameranın çevresindeki OSM karolarını işçi çekirdeklere kurdurur (cityTile.js), gelen parçaları tek malzemeyle çizer.
import { THREE } from '../core/jsmRegistry.js';
import { clamp } from '../core/util.js';
import { tileIndex, keyAt } from '../geo/buildingData.js';
import { enuToLatLon } from '../geo/enu.js';
import { cityMesh, facadeMaterial } from './buildingGenerator.js';
import { blocked, cityTile } from './cityTile.js';
import { scatterStats } from './proceduralScatter.js';

export class City {
  constructor(root, queue, pools, q, isci) { this.isci = isci; this.group = new THREE.Group(); this.group.name = 'şehir'; root.add(this.group); this.queue = queue; this.pools = pools; this.q = q; this.tiles = new Map(); this.mat = facadeMaterial(); this.route = null; this.override = new Map(); this.stats = { buildings: 0, rejected: 0, live: 0 }; }
  setRoute(route) { this.route = route; this.clear(); }
  clear() { for (const k of [...this.tiles.keys()]) this.drop(k); this.stats.buildings = this.stats.rejected = 0; }
  drop(k) { const t = this.tiles.get(k); if (!t) return; t.dead = true; for (const m of t.mesh) { this.group.remove(m); m.geometry.dispose(); } this.pools.drop('k' + k + ':'); this.stats.buildings -= t.n || 0; this.stats.rejected -= t.rej || 0; this.tiles.delete(k); }
  /** Canlı ya da sürüklenen veri bir dikdörtgendeki gömülü binaların yerine geçer. */
  setOverride(data, box, name) { this.override.set(name, { data, box }); this.isci.ustune([...this.override.values()]); this.stats.live = [...this.override.values()].reduce((a, o) => a + o.data.b.length, 0); for (const [k, t] of this.tiles) if (t.x0 < box[2] && t.x1 > box[0] && t.z0 < box[3] && t.z1 > box[1]) this.drop(k); }
  blocks(o) { return blocked(this.route, o); }
  update(cx, cz, on = true) {
    this.group.visible = on; if (!on) return; const R = this.q.city, want = new Set(), t = performance.now(), idx = tileIndex(); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = cx + clamp(i * 925, -R, R), Z = cz + clamp(j * 925, -R, R), e = enuToLatLon(X, Z), k = keyAt(e.lat, e.lon); if (idx[k]) want.add(k); }
    for (const k of want) { let T = this.tiles.get(k); const [x0, n0, x1, n1] = idx[k]; if (!T) { T = { mesh: [], k, x0, x1, z0: -n1, z1: -n0 }; this.tiles.set(k, T); const d = Math.hypot(Math.max(x0 - cx, cx - x1, 0), Math.max(-n1 - cz, cz + n0, 0)); const p = 1 + d / 1000; this.queue.add(this.build(T, k, p), p).catch(e => { T.err = String(e); }); } T.t = t; for (const m of T.mesh) { const b = m.geometry.boundingBox, x = cx - m.position.x, z = cz - m.position.z, d = Math.hypot(Math.max(b.min.x - x, x - b.max.x, 0), Math.max(b.min.z - z, z - b.max.z, 0)); m.visible = d < (m.userData.det ? this.q.detay : R); m.castShadow = d < (m.userData.det ? Math.min(60, this.q.detay * .5) : 90); } }
    for (const [k, T] of this.tiles) if (!want.has(k) && t - T.t > 6000) this.drop(k);
  }
  * build(T, k, prio) {
    const J = { k, x0: T.x0, x1: T.x1, z0: T.z0, z1: T.z1, near: this.q.near }, dead = () => !!T.dead; let D = null, main = !this.isci.ok;
    if (!main) { yield this.isci.calis('sehir', J, prio, dead).then(r => { D = r; }, () => { main = true; }); } if (T.dead) return; if (main) D = yield* cityTile(J, { route: this.route, over: [...this.override.values()], dead }); if (!D || T.dead) return;
    // geometri ekran kartına azar azar verilir: aynı karede birkaç megabayttan çok yüklenmez
    for (const p of D.parts) { const m = cityMesh(p, this.mat); m.receiveShadow = true; m.name = ['bina:uzak', 'bina:yakın', 'bina:ayrıntı'][p.near]; m.userData.det = p.near === 2; m.updateMatrixWorld(); T.mesh.push(m); this.group.add(m); yield p.P.byteLength * 3.4; if (T.dead) return; }
    T.n = D.n; T.rej = D.rej; this.stats.buildings += D.n; this.stats.rejected += D.rej; scatterStats.urban += D.sn; scatterStats.masked += D.masked; for (const c of D.cells) this.pools.put('k' + k + ':' + c.k, c.x, c.z, c.o); T.ready = true;
  }
}
