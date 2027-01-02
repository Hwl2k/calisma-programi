// Koridor akışı: kameranın bulunduğu yay uzunluğuna göre ray parçalarını ve durakları kurar, bırakır.
import { THREE } from '../core/jsmRegistry.js';
import { CHUNK, scatterTrack, scatterLamps } from './proceduralScatter.js';
import { buildTrackChunk, TUBE } from './track.js';
import { buildStation } from './station.js';

const free = g => g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.name === 'tabela') o.material.dispose(); });
export class Corridor {
  constructor(root, queue, pools, q) { this.group = new THREE.Group(); this.group.name = 'hat'; root.add(this.group); this.queue = queue; this.pools = pools; this.q = q; this.chunks = new Map(); this.stations = new Map(); this.route = null; }
  setRoute(R) { for (const c of this.chunks.values()) this.rm(c); for (const c of this.stations.values()) this.rm(c); this.chunks.clear(); this.stations.clear(); this.pools.drop('r'); this.pools.drop('l'); this.route = R; }
  rm(c) { c.dead = true; if (c.g) { this.group.remove(c.g); free(c.g); } }
  /** dir: bakılan yön (+1 / −1 / 0). */
  update(s, dir = 0, span = 1) {
    const R = this.route; if (!R) return; const a = (dir > 0 ? 2 : dir < 0 ? 5 : 4) * span, b = (dir > 0 ? 6 : dir < 0 ? 2 : 4) * span, i0 = Math.max(0, Math.floor(s / CHUNK - a)), i1 = Math.min(Math.floor(R.len / CHUNK), Math.floor(s / CHUNK + b)), t = performance.now();
    for (let i = i0; i <= i1; i++) { let c = this.chunks.get(i); if (!c) { c = {}; this.chunks.set(i, c); const d = Math.abs((i + .5) * CHUNK - s); this.queue.add(this.chunk(c, i), d / 1e4).catch(() => {}); } c.t = t; if (c.g) c.g.visible = true; }
    for (const [i, c] of this.chunks) if (i < i0 || i > i1) { if (c.g) c.g.visible = false; if (t - c.t > 5000 || this.chunks.size > 26) { this.rm(c); this.chunks.delete(i); this.pools.drop('r' + i + ':'); this.pools.drop('l' + i + ':'); } }
    for (const st of R.stations) { const d = Math.abs(st.s - s), want = d < 760 * Math.max(1, span * .8); let c = this.stations.get(st.i); if (want) { if (!c) { c = {}; this.stations.set(st.i, c); this.queue.add(this.station(c, st), d / 2e4).catch(() => {}); } if (c.g) c.g.visible = true; } else if (c && d > 1100 * span) { this.rm(c); this.stations.delete(st.i); } else if (c && c.g) c.g.visible = false; }
  }
  * chunk(c, i) { const g = yield* buildTrackChunk(this.route, i, this.q); if (c.dead) return free(g); c.g = g; this.group.add(g); yield; scatterTrack(this.pools, this.route, i); yield; scatterLamps(this.pools, this.route, i, TUBE[this.route.line.id].lamp); }
  * station(c, st) { const g = yield* buildStation(this.route, st, this.q); if (c.dead) return free(g); c.g = g; this.group.add(g); }
  /** Kameranın çevresi hazır mı? (açılışta yükleme çubuğu bunu bekler) */
  ready(s) { const R = this.route, i = Math.floor(s / CHUNK); for (const k of [i - 1, i, i + 1, i + 2]) if (k >= 0 && k * CHUNK < R.len && !(this.chunks.get(k) || {}).g) return false; for (const st of R.stations) if (Math.abs(st.s - s) < 300 && !(this.stations.get(st.i) || {}).g) return false; return true; }
}
