// Bir şehir karosunun hesabı: ray boşluğu denetimi, 16 parçaya bölme, bina geometrisi, sokak eşyası. Çizim nesnesi üretmez;
// işçi çekirdekte baştan sona, işçi yoksa ana çekirdekte dilim dilim koşar. İki yol aynı kodu kullanır, sonuç aynıdır.
import { clamp } from '../core/util.js';
import { loadTile } from '../geo/buildingData.js';
import { deckAt } from '../geo/overpasses.js';
import { inTrough } from '../geo/underpasses.js';
import { CityBuf, emitBuilding } from './cityGeometry.js';
import { scatterUrban } from './proceduralScatter.js';

const SUB = 4;
/** Ray ve peron zarfına giren taban: true ise çizilmez. */
export function blocked(R, o) {
  if (!R) return false; if (R.line.id === 'MR' && o.some(p => deckAt(p[0], p[1], .2) || inTrough(p[0], p[1], .2))) return true; if (!R.nearest(o[0][0], o[0][1], 260)) return false;
  for (let i = 0; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(l / 5)); for (let t = 0; t < n; t++) { const e = R.nearest(p[0] + (q[0] - p[0]) * t / n, p[1] + (q[1] - p[1]) * t / n, 32); if (!e || R.inTunnel(e.s, 12)) continue; const st = R.stationAt(e.s, 12); if (Math.abs(e.u) < R.half[e.i] + (st ? 8.5 : 7.2)) return true; } } return false;
}
const centre = o => { let x = 0, z = 0; for (const p of o) { x += p[0] / o.length; z += p[1] / o.length; } return [x, z]; }, inside = (p, q) => p[0] >= q[0] && p[0] < q[2] && p[1] >= q[1] && p[1] < q[3];

/**
 * @param {object} J { k karo anahtarı, x0, x1, z0, z1, near ayrıntı uzaklığı }
 * @param {object} O { route, over: gömülü binaların yerine geçen canlı veri [{ data, box }], dead: iptal denetimi }
 * @returns {{ parts: object[], n: number, rej: number, cells: object[], sn: number, masked: number } | null}
 */
export function* cityTile(J, { route: R, over = [], dead = () => false }) {
  let D = null; yield loadTile(J.k).then(r => { D = r; }); if (!D || dead()) return null; let list = D.b;
  for (const { data, box } of over) list = list.filter(b => !inside(centre(b.o), box)).concat(data.b.filter(b => { const p = centre(b.o); return inside(p, [J.x0, J.z0, J.x1, J.z1]); })); yield;
  const cells = Array.from({ length: SUB * SUB }, () => []), w = (J.x1 - J.x0) / SUB, h = (J.z1 - J.z0) / SUB, kept = [], parts = []; let i = 0, rej = 0;
  for (const b of list) { const [x, z] = centre(b.o); if (blocked(R, b.o)) { rej++; continue; } const q = R && R.nearest(x, z, 200); b.near = q && !R.inTunnel(q.s, 25) && Math.abs(q.u) < J.near + 25 ? 1 : 0; b.mid = q && !b.near && !R.inTunnel(q.s, 25) && Math.abs(q.u) < J.near + 110; b.cx = x; b.cz = z; kept.push(b); cells[clamp(Math.floor((z - J.z0) / h), 0, SUB - 1) * SUB + clamp(Math.floor((x - J.x0) / w), 0, SUB - 1)].push(b); if (++i % 60 === 0) yield; }
  const main = new Set(), cell = (x, z) => Math.floor(x / 30) + '_' + Math.floor(z / 30); for (const r of D.r) if (r.k < 5) for (const p of r.p) main.add(cell(p[0], p[1]));
  for (let c = 0; c < cells.length; c++) {
    if (!cells[c].length) continue; const ox = J.x0 + (c % SUB + .5) * w, oz = J.z0 + (Math.floor(c / SUB) + .5) * h, B = new CityBuf(cells[c].length * 46), F = new CityBuf(2000), det = new Map(); let n = 0;
    for (const b of cells[c]) { const st = main.has(cell(b.cx, b.cz)) ? 1 : 0; let Y = B; if (b.near) { const k = Math.floor(b.cx / 58) + '_' + Math.floor(b.cz / 58); Y = det.get(k); if (!Y) det.set(k, Y = new CityBuf(1500)); } emitBuilding(b.near ? F : B, b, ox, oz, b.near, st, Y); if (++n % (b.near ? 5 : 26) === 0) { yield; if (dead()) return null; } }
    for (const [buf, near] of [[B, 0], [F, 1], ...[...det.values()].map(y => [y, 2])]) { const p = buf.parts(); if (p) parts.push(Object.assign(p, { near, ox, oz })); } yield;
  }
  const S = yield* scatterUrban(J, { b: kept, r: D.r, g: D.g }, R); return { parts, n: kept.length, rej, cells: S.cells, sn: S.n, masked: S.masked };
}
