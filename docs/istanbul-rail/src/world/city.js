// Şehir akışı: kameranın çevresindeki OSM karolarını yükler, ray boşluğunu denetler, 16 parçaya bölüp tek malzemeyle çizer.
import { THREE } from '../core/jsmRegistry.js';
import { clamp } from '../core/util.js';
import { loadTile, tileIndex, keyAt, ringArea } from '../geo/buildingData.js';
import { enuToLatLon } from '../geo/enu.js';
import { CityBuf, emitBuilding, facadeMaterial } from './buildingGenerator.js';
import { scatterUrban } from './proceduralScatter.js';
import { deckAt } from '../geo/overpasses.js';

const SUB = 4;
export class City {
  constructor(root, queue, pools, q) { this.group = new THREE.Group(); this.group.name = 'şehir'; root.add(this.group); this.queue = queue; this.pools = pools; this.q = q; this.tiles = new Map(); this.mat = facadeMaterial(); this.route = null; this.override = new Map(); this.stats = { buildings: 0, rejected: 0, live: 0 }; this.buf = new CityBuf(60000); this.fbuf = new CityBuf(60000); }
  setRoute(route) { this.route = route; this.clear(); }
  clear() { for (const k of [...this.tiles.keys()]) this.drop(k); this.stats.buildings = this.stats.rejected = 0; }
  drop(k) { const t = this.tiles.get(k); if (!t) return; t.dead = true; for (const m of t.mesh) { this.group.remove(m); m.geometry.dispose(); } this.pools.drop('k' + k + ':'); this.stats.buildings -= t.n || 0; this.stats.rejected -= t.rej || 0; this.tiles.delete(k); }
  /** Canlı ya da sürüklenen veri bir dikdörtgendeki gömülü binaların yerine geçer. */
  setOverride(data, box, name) { this.override.set(name, { data, box }); this.stats.live = [...this.override.values()].reduce((a, o) => a + o.data.b.length, 0); for (const [k, t] of this.tiles) if (t.x0 < box[2] && t.x1 > box[0] && t.z0 < box[3] && t.z1 > box[1]) this.drop(k); }
  /** Ray ve peron zarfına giren taban: true ise çizilmez. */
  blocks(o) { const R = this.route; if (!R) return false; if (R.line.id === 'MR' && o.some(p => deckAt(p[0], p[1], .2))) return true; let c = R.nearest(o[0][0], o[0][1], 260); if (!c) return false; for (let i = 0; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(l / 5)); for (let t = 0; t < n; t++) { const e = R.nearest(p[0] + (q[0] - p[0]) * t / n, p[1] + (q[1] - p[1]) * t / n, 32); if (!e || R.inTunnel(e.s, 12)) continue; const st = R.stationAt(e.s, 12); if (Math.abs(e.u) < R.half[e.i] + (st ? 8.5 : 7.2)) return true; } } return false; }
  update(cx, cz, on = true) {
    this.group.visible = on; if (!on) return; const R = this.q.city, want = new Set(), t = performance.now(), idx = tileIndex(); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = cx + clamp(i * 925, -R, R), Z = cz + clamp(j * 925, -R, R), e = enuToLatLon(X, Z), k = keyAt(e.lat, e.lon); if (idx[k]) want.add(k); }
    for (const k of want) { let T = this.tiles.get(k); const [x0, n0, x1, n1] = idx[k]; if (!T) { T = { mesh: [], k, x0, x1, z0: -n1, z1: -n0 }; this.tiles.set(k, T); const d = Math.hypot(Math.max(x0 - cx, cx - x1, 0), Math.max(-n1 - cz, cz + n0, 0)); this.queue.add(this.build(T, k), 1 + d / 1000).catch(e => { T.err = String(e); }); } T.t = t; for (const m of T.mesh) { const b = m.geometry.boundingBox, x = cx - m.position.x, z = cz - m.position.z, d = Math.hypot(Math.max(b.min.x - x, x - b.max.x, 0), Math.max(b.min.z - z, z - b.max.z, 0)); m.visible = d < (m.userData.det ? this.q.detay : R); m.castShadow = d < (m.userData.det ? Math.min(60, this.q.detay * .5) : 90); } }
    for (const [k, T] of this.tiles) if (!want.has(k) && t - T.t > 6000) this.drop(k);
  }
  * build(T, k) {
    let D = null; yield loadTile(k).then(r => { D = r; }, e => { T.err = String(e); }); if (T.dead || !D) return; let list = D.b, roads = D.r, green = D.g;
    for (const { data, box } of this.override.values()) { const c = b => { let x = 0, z = 0; for (const p of b.o) { x += p[0] / b.o.length; z += p[1] / b.o.length; } return [x, z]; }, inB = (p, q) => p[0] >= q[0] && p[0] < q[2] && p[1] >= q[1] && p[1] < q[3]; list = list.filter(b => !inB(c(b), box)).concat(data.b.filter(b => { const p = c(b); return inB(p, [T.x0, T.z0, T.x1, T.z1]); })); } yield;
    const R = this.route, cells = Array.from({ length: SUB * SUB }, () => []), w = (T.x1 - T.x0) / SUB, h = (T.z1 - T.z0) / SUB; let i = 0, rej = 0; const kept = [];
    for (const b of list) { let x = 0, z = 0; for (const p of b.o) { x += p[0] / b.o.length; z += p[1] / b.o.length; } if (this.blocks(b.o)) { rej++; continue; } const q = R && R.nearest(x, z, 200); b.near = q && !R.inTunnel(q.s, 25) && Math.abs(q.u) < this.q.near + 25 ? 1 : 0; b.cx = x; b.cz = z; kept.push(b); cells[clamp(Math.floor((z - T.z0) / h), 0, SUB - 1) * SUB + clamp(Math.floor((x - T.x0) / w), 0, SUB - 1)].push(b); if (++i % 60 === 0) yield; }
    const main = new Map(); for (const r of roads) if (r.k < 5) for (const p of r.p) main.set(Math.floor(p[0] / 30) + '_' + Math.floor(p[1] / 30), 1);
    for (let c = 0; c < cells.length; c++) { if (!cells[c].length) continue; const ox = T.x0 + (c % SUB + .5) * w, oz = T.z0 + (Math.floor(c / SUB) + .5) * h, B = new CityBuf(cells[c].length * 46), F = new CityBuf(2000), det = new Map(); let n = 0; for (const b of cells[c]) { const st = main.has(Math.floor(b.cx / 30) + '_' + Math.floor(b.cz / 30)) ? 1 : 0; let Y = B; if (b.near) { const k = Math.floor(b.cx / 58) + '_' + Math.floor(b.cz / 58); Y = det.get(k); if (!Y) det.set(k, Y = new CityBuf(1500)); } emitBuilding(b.near ? F : B, b, ox, oz, b.near, st, Y); if (++n % (b.near ? 5 : 26) === 0) { yield; if (T.dead) return; } } for (const [buf, near] of [[B, 0], [F, 1], ...[...det.values()].map(y => [y, 2])]) { const g = buf.geometry(); if (!g) continue; const m = new THREE.Mesh(g, this.mat); m.position.set(ox, 0, oz); m.receiveShadow = true; m.name = ['bina:uzak', 'bina:yakın', 'bina:ayrıntı'][near]; m.userData.det = near === 2; m.updateMatrixWorld(); T.mesh.push(m); this.group.add(m); } yield; }
    T.n = kept.length; T.rej = rej; this.stats.buildings += kept.length; this.stats.rejected += rej; yield; yield* scatterUrban(this.pools, 'k' + k + ':', T, { b: kept, r: roads, g: green }, R); T.ready = true; void ringArea;
  }
}
