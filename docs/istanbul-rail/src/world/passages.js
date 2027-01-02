// Alt geçitler ve yaya köprüleri: rayların altından geçen yolun yarması (istinat duvarı, harpuşta, korkuluk), ray tabliyesi, yol çizgileri, lamba ve araçlar.
import { THREE } from '../core/jsmRegistry.js';
import { mat, glass } from '../core/materials.js';
import { lerp } from '../core/util.js';
import { mulberry32, hash2 } from '../core/rng.js';
import { Geo } from '../models/partsKit.js';
import { sampleGroundHeight } from '../geo/dem.js';
import { underDeck } from '../geo/overpasses.js';
import { UNDER, underpasses, footbridges } from '../geo/underpasses.js';
import { footbridge, stairs } from './buildingGenerator.js';
import { Scatter } from './pools.js';

let M = null;
const mats = () => M = M || { yol: mat({ set: 'asphalt', vc: true, gece: .2, name: 'altyol-asfalt' }), beton: mat({ set: 'concrete', vc: true, gece: .16, name: 'altyol-beton' }), boya: mat({ vc: true, rough: .7, gece: .3, po: -2, name: 'altyol-çizgi' }), celik: mat({ vc: true, rough: .45, metal: .6, name: 'altyol-çelik' }), cam: glass({ opacity: .3, dom: 'dis', name: 'yaya-köprüsü-camı' }) };
const ARAC = [[.9, .9, .92], [.5, .52, .55], [.05, .05, .06], [.42, .05, .06], [.06, .13, .32], [.68, .7, .72]].map(c => c.map(v => v ** 1.7));

export class Passages {
  constructor(root, queue, pools, q) { this.group = new THREE.Group(); this.group.name = 'alt-geçitler'; root.add(this.group); this.queue = queue; this.pools = pools; this.q = q; this.on = new Map(); this.route = null; this.L = []; }
  setRoute(R) {
    for (const k of [...this.on.keys()]) this.drop(k); this.route = R && R.line.id === 'MR' ? R : null; this.L = []; if (!this.route) return;
    for (const o of underpasses()) this.L.push({ id: 'a' + o.n, x: o.x, z: o.z, r: o.r, f: n => this.under(o, n, 'a' + o.n) });
    for (const [i, [x, z, u0, u1]] of footbridges().entries()) { const q = R.nearest(x, z, 64); if (!q) continue; const s = q.s; if (underDeck(s) < 14 || R.stationAt(s, 70) || R.tunnelDepth(s) > -40) continue; const p = R.point(s, 0, 0); this.L.push({ id: 'y' + i, x: p[0], z: p[2], r: 30, f: n => this.foot(s, u0, u1, n) }); }
  }
  drop(i) { const e = this.on.get(i); e.dead = true; if (e.g) { this.group.remove(e.g); e.g.traverse(o => o.geometry && o.geometry.dispose()); } this.pools.drop('g' + i + ':'); this.on.delete(i); }
  update(x, z, vis = true) { this.group.visible = vis && !!this.route; if (!this.group.visible) return; const R = Math.min(1100, this.q.city * .8 + 200); for (const o of this.L) { const d = Math.hypot(o.x - x, o.z - z) - o.r, e = this.on.get(o.id); if (d < R) { if (!e) { const n = {}; this.on.set(o.id, n); this.queue.add(o.f(n), 1 + d / 1000).catch(er => { n.err = String(er); }); } else if (e.g) e.g.visible = true; } else if (e) { if (d > R + 400) this.drop(o.id); else if (e.g) e.g.visible = false; } } }
  * put(org, list, slot, ad) { const g = new THREE.Group(); g.name = ad; g.position.set(...org); for (const [G, ma, sh] of list) { if (!G.nv) continue; yield; if (slot.dead) return; const h = new THREE.Mesh(G.build(), ma); h.name = ma.name; h.castShadow = !!sh; h.receiveShadow = true; g.add(h); } slot.g = g; this.group.add(g); }
  * under(o, slot, id) {
    const m = mats(), { p: P, t: F, y: Y, A, i0, i1, a, b, h: H } = o, w = o.w / 2, org = [Math.round(o.x), Math.round(o.yr), Math.round(o.z)], yol = new Geo(), bet = new Geo(), boya = new Geo(), cel = new Geo(), dark = .62;
    const at = (i, u, v) => [P[i][0] - F[i][1] * u - org[0], v - org[1], P[i][1] + F[i][0] * u - org[2]], gr = (i, u) => sampleGroundHeight(P[i][0] - F[i][1] * u, P[i][1] + F[i][0] * u), sof = o.yr - UNDER.soffit, ic = i => i >= a && i < b;
    const strip = (G, i, [u0, v0, v0b], [u1, v1, v1b], n, c, k = 1, s = 1 / 3) => { G.color(c); G.col = G.col.map(q => q * k); const d = Math.hypot(u1 - u0, v1 - v0) || .1; G.quad(at(i, u0, v0), at(i, u1, v1), at(i + 1, u1, v1b), at(i + 1, u0, v0b), [0, A[i] * s, d * s, A[i] * s, d * s, A[i + 1] * s, 0, A[i + 1] * s], [-F[i][1] * n[0], n[1], F[i][0] * n[0]]); };
    for (let i = i0; i < i1; i++) {
      const k = ic(i) ? dark : 1, j = i + 1, kal = o.w > 7 ? 1.1 : .5; strip(yol, i, [-w, Y[i], Y[j]], [w, Y[i], Y[j]], [0, 1], '#8b8b8b', k, .2);
      for (const s of [1, -1]) {
        const x = s * w, xi = s * (w - kal), ust = [i, j].map(q => ic(i) ? sof : Math.max(gr(q, s * H), Y[q]) + .34); strip(bet, i, [xi, Y[i], Y[j]], [xi, Y[i] + .15, Y[j] + .15], [-s, 0], '#b9b5aa', k); strip(bet, i, [xi, Y[i] + .15, Y[j] + .15], [x, Y[i] + .15, Y[j] + .15], [0, 1], '#aaa79d', k);
        strip(bet, i, [x, Y[i], Y[j]], [x, ust[0], ust[1]], [-s, 0], '#c2bdb1', ic(i) ? .74 : .95); if (ic(i)) continue;
        strip(bet, i, [x, ust[0], ust[1]], [s * H, ust[0], ust[1]], [0, 1], '#d2cdc1'); strip(bet, i, [s * H, ust[0] - 1, ust[1] - 1], [s * H, ust[0], ust[1]], [s, 0], '#b5b0a4');
        if (ust[0] - Y[i] > 1.3) { const q = s * (w + UNDER.edge / 2); for (const v of [.55, 1]) cel.color('#7f888d').cyl(at(i, q, ust[0] + v), at(j, q, ust[1] + v), .03, .03, 5, false); cel.cyl(at(i, q, ust[0]), at(i, q, ust[0] + 1), .03, .03, 5, false); }
      } if (i % 10 === 9) { yield; if (slot.dead) return; }
    }
    // ray tabliyesi: alt yüz, kirişler, iki alın ve korkuluk
    for (let i = a; i < b; i++) { strip(bet, i, [-w, sof, sof], [w, sof, sof], [0, -1], '#8f8b82', .7); const n = Math.max(2, Math.round(o.w / 1.9)); for (let k = 1; k < n; k++) { const u = lerp(-w, w, k / n); for (const s of [1, -1]) strip(bet, i, [u + s * .2, sof - .38, sof - .38], [u + s * .2, sof, sof], [s, 0], '#98948a', .66); strip(bet, i, [u - .2, sof - .38, sof - .38], [u + .2, sof - .38, sof - .38], [0, -1], '#86827a', .7); } }
    yield; if (slot.dead) return;
    for (const [i, d] of [[a, -1], [b, 1]]) {
      const tp = Math.max(gr(i, -H), gr(i, 0), gr(i, H)) + .3, N = [F[i][0] * d, 0, F[i][1] * d], f = (t, u, v) => { const q = at(i, u, v); return [q[0] + N[0] * t, q[1], q[2] + N[2] * t]; }, lo = sof - .38;
      bet.color('#cbc6ba').quad(f(.34, -H, lo), f(.34, H, lo), f(.34, H, tp), f(.34, -H, tp), [0, 0, H * .66, (tp - lo) / 3], N).quad(f(.34, -H, tp), f(.34, H, tp), f(-.3, H, tp), f(-.3, -H, tp), [0, 0, H * .66, .2], [0, 1, 0]).quad(f(-.3, -H, lo), f(-.3, H, lo), f(.34, H, lo), f(.34, -H, lo), [0, 0, H * .66, .2], [0, -1, 0]).quad(f(-.3, -H, tp - .6), f(-.3, H, tp - .6), f(-.3, H, tp), f(-.3, -H, tp), [0, 0, H * .66, .2], N.map(v => -v)); for (const u of [-H, H]) bet.quad(f(-.3, u, lo), f(.34, u, lo), f(.34, u, tp), f(-.3, u, tp), [0, 0, .2, 1], [-F[i][1] * Math.sign(u), 0, F[i][0] * Math.sign(u)]);
      boya.color('#e3b52a').quad(f(.35, -w, lo + .04), f(.35, w, lo + .04), f(.35, w, lo + .3), f(.35, -w, lo + .3), [0, 0, 1, 1], N); boya.color('#1d1d1d'); for (let u = -w + .1; u < w - .5; u += .8) boya.quad(f(.356, u, lo + .04), f(.356, u + .36, lo + .04), f(.356, u + .5, lo + .3), f(.356, u + .14, lo + .3), [0, 0, 1, 1], N); // yükseklik uyarısı
      for (const v of [.55, 1.05]) cel.color('#7f888d').cyl(f(.1, -H, tp + v), f(.1, H, tp + v), .035, .035, 6, false); const n = Math.max(2, Math.ceil(H)); for (let k = 0; k <= n; k++) { const u = lerp(-H, H, k / n); cel.cyl(f(.1, u, tp), f(.1, u, tp + 1.05), .03, .03, 5, false); }
    }
    const yo = w - (o.w > 7 ? 1.1 : .5), lanes = Math.max(2, Math.round(yo * 2 / 3.3)), pt = s => { let i = i0; while (i < i1 - 1 && A[i + 1] < s) i++; return [i, (s - A[i]) / (A[i + 1] - A[i] || 1)]; }, mix = (s, u, v) => { const [i, f] = pt(s), p = at(i, u, Y[i] + v), q = at(i + 1, u, Y[i + 1] + v); return p.map((e, n) => lerp(e, q[n], f)); };
    if (o.w >= 5.5) for (let k = 1; k < lanes; k++) { const u = -yo + yo * 2 * k / lanes, orta = k * 2 === lanes && o.w > 9; for (let s = A[i0] + .5; s + 3 < A[i1]; s += orta ? 3 : 8) boya.color('#e9e7df').quad(mix(s, u - .07, .012), mix(s, u + .07, .012), mix(s + 2.99, u + .07, .012), mix(s + 2.99, u - .07, .012), [0, 0, 1, 1], [0, 1, 0]); }
    const S = new Scatter(), r = mulberry32(hash2(Math.round(o.x), Math.round(o.z), 7)); for (let k = 0; k < lanes; k++) { const u = -yo + yo * 2 * (k + .5) / lanes, back = u < 0; for (let s = A[i0] + 4 + r() * 24; s < A[i1] - 4; s += 13 + r() * 40) { const [i] = pt(s), q = mix(s, u, .02), t = r(), d = (Y[i + 1] - Y[i]) / (A[i + 1] - A[i] || 1); S.add('car' + (t < .55 ? 0 : t < .9 ? 1 : 2), q[0] + org[0], q[1] + org[1], q[2] + org[2], { ry: Math.atan2(-F[i][0], -F[i][1]) + (back ? Math.PI : 0), rx: Math.atan(d) * (back ? -1 : 1), c: ARAC[Math.floor(r() * ARAC.length)] }); } }
    yield; if (slot.dead) return; S.commit(this.pools, 'g' + id + ':'); yield* this.put(org, [[yol, m.yol, 0], [bet, m.beton, 1], [boya, m.boya, 0], [cel, m.celik, 0]], slot, 'alt-geçit');
  }
  /** Hattı aşan yaya köprüsü: camlı kafes geçit ve iki ucunda merdiven. */
  * foot(s, u0, u1, slot) {
    const R = this.route, m = mats(), q0 = R.point(s, 0, 0), yr = q0[1], org = [Math.round(q0[0]), Math.round(yr), Math.round(q0[2])], G = { stone: new Geo(), metal: new Geo(), glass: new Geo() }, h = R.val(R.half, s), uL = Math.max(-26, Math.min(u0, -(h + 10.5))), uR = Math.min(28, Math.max(u1, h + UNDER.side + 10.5)), o = {}, P = (sx, u, v) => { const p = R.point(sx, u, 0, null, [0, 0, 0], o); return [p[0] - org[0], yr + v - org[1], p[2] - org[2]]; };
    const y = footbridge(G, P, s, uL, uR, 0, 8.7); yield; if (slot.dead) return; for (const [u, k] of [[uL + 1.2, 1], [uR - 1.2, -1]]) { const e = R.point(s + k * 22, u, 0), g = sampleGroundHeight(e[0], e[2]) - yr; stairs(G, P, s + k * 22, s + k * 2.1, u - 1.1, u + 1.1, g, y, { steps: 44 }); for (const d of [9, 15]) { const p = R.point(s + k * d, u, 0), b = sampleGroundHeight(p[0], p[2]) - yr - .6; G.stone.color('#b3afa5').cyl(P(s + k * d, u, b), P(s + k * d, u, lerp(y, g, (d - 2.1) / 19.9) - .3), .24, .24, 10); } yield; if (slot.dead) return; }
    yield* this.put(org, [[G.stone, m.beton, 1], [G.metal, m.celik, 1], [G.glass, m.cam, 0]], slot, 'yaya-köprüsü');
  }
}
