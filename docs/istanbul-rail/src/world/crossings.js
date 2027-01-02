// Üst yollar: rayın üstünden geçen gerçek karayolu köprüleri ve rampaları. Kirişli betonarme tabliye, ayaklar, istinatlı rampa, korkuluk, şerit çizgileri, lamba ve araçlar.
import { THREE } from '../core/jsmRegistry.js';
import { mat } from '../core/materials.js';
import { lerp } from '../core/util.js';
import { mulberry32, hash2 } from '../core/rng.js';
import { Geo } from '../models/partsKit.js';
import { sampleGroundHeight } from '../geo/dem.js';
import { DECK, overpasses } from '../geo/overpasses.js';
import { Scatter } from './pools.js';

let M = null;
const mats = () => M = M || { yol: mat({ set: 'asphalt', vc: true, gece: .2, name: 'üstyol-asfalt' }), beton: mat({ set: 'concrete', vc: true, gece: .16, name: 'üstyol-beton' }), boya: mat({ vc: true, rough: .7, gece: .3, po: -2, name: 'üstyol-çizgi' }), celik: mat({ vc: true, rough: .45, metal: .6, name: 'üstyol-çelik' }) };
const ARAC = [[.9, .9, .92], [.5, .52, .55], [.05, .05, .06], [.42, .05, .06], [.06, .13, .32], [.68, .7, .72]].map(c => c.map(v => v ** 1.7));

export class Crossings {
  constructor(root, queue, pools, q) { this.group = new THREE.Group(); this.group.name = 'üst-yollar'; root.add(this.group); this.queue = queue; this.pools = pools; this.q = q; this.on = new Map(); this.route = null; }
  setRoute(R) { for (const k of [...this.on.keys()]) this.drop(k); this.route = R && R.line.id === 'MR' ? R : null; }
  drop(i) { const e = this.on.get(i); e.dead = true; if (e.g) { this.group.remove(e.g); e.g.traverse(o => o.geometry && o.geometry.dispose()); } this.pools.drop('u' + i + ':'); this.on.delete(i); }
  update(x, z, vis = true) { this.group.visible = vis && !!this.route; if (!this.group.visible) return; const R = Math.min(1500, this.q.city * .9 + 300); for (const o of overpasses()) { const d = Math.hypot(o.x - x, o.z - z) - o.r, e = this.on.get(o.i); if (d < R) { if (!e) { const n = {}; this.on.set(o.i, n); this.queue.add(this.build(o, n), 1 + d / 1000).catch(er => { n.err = String(er); }); } else if (e.g) e.g.visible = true; } else if (e) { if (d > R + 500) this.drop(o.i); else if (e.g) e.g.visible = false; } } }
  * build(o, slot) {
    const m = mats(), P = o.p, N = P.length, org = [Math.round(o.x), Math.round(P[N >> 1][1]), Math.round(o.z)], R = this.route, yol = new Geo(), bet = new Geo(), boya = new Geo(), cel = new Geo(), A = [0]; for (let i = 1; i < N; i++) A.push(A[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]));
    // her noktada: sağ yön, iki kenarın zemini, köprü mü rampa mı (ray zarfının içi hep köprüdür)
    const X = P.map((c, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, tx = (b[0] - a[0]) / l, tz = (b[2] - a[2]) / l, q = R.nearest(c[0], c[2], 60), zarf = !!q && !R.inTunnel(q.s) && Math.abs(q.u) < R.half[q.i] + 6; return { c, tx, tz, zarf, br: i >= o.a && i <= o.b || zarf }; }), at = (i, u, v) => { const e = X[i]; return [e.c[0] - e.tz * u - org[0], e.c[1] + v - org[1], e.c[2] + e.tx * u - org[2]]; }, gr = (i, u) => { const e = X[i]; return sampleGroundHeight(e.c[0] - e.tz * u, e.c[2] + e.tx * u) - e.c[1]; };
    const w = o.w / 2, H = o.h, walk = o.k <= 5 ? .16 : .04, wi = H - DECK.edge, T = DECK.thick; yield; if (slot.dead) return;
    const strip = (G, i, u0, v0, u1, v1, n, c, s = 1 / 3, f = null) => { const a = f ? f(i) : [v0, v1], b = f ? f(i + 1) : a; if (a[1] - a[0] < .01 && b[1] - b[0] < .01 && f) return; G.color(c); const e = X[i], W = [-e.tz * n[0], n[1], e.tx * n[0]], d = Math.hypot(u1 - u0, v1 - v0) || Math.max(a[1] - a[0], 1); G.quad(at(i, u0, a[0]), at(i, u1, a[1]), at(i + 1, u1, b[1]), at(i + 1, u0, b[0]), [0, A[i] * s, d * s, A[i] * s, d * s, A[i + 1] * s, 0, A[i + 1] * s], W); };
    for (let i = 0; i < N - 1; i++) {
      const br = X[i].br && X[i + 1].br, lo = Math.min(-gr(i, 0), -gr(i + 1, 0)), rail = lo > .55 || br; strip(yol, i, -w, 0, w, 0, [0, 1], '#8b8b8b', .2);
      for (const s of [1, -1]) { // kaldırım, bordür, korkuluk duvarı ve boru
        strip(bet, i, s * w, 0, s * w, walk, [-s, 0], '#b9b5aa', 1 / 3, () => [0, walk]); strip(bet, i, s * w, walk, s * wi, walk, [0, 1], '#aaa79d'); const t = rail ? .82 : walk + .06;
        strip(bet, i, s * wi, walk, s * wi, t, [-s, 0], '#c3beb2', 1 / 3, () => [walk, t]); strip(bet, i, s * wi, t, s * H, t, [0, 1], '#cbc6ba'); if (rail) { cel.color('#8b9499').cyl(at(i, s * (H - .14), 1.14), at(i + 1, s * (H - .14), 1.14), .045, .045, 6, false).cyl(at(i, s * (H - .14), .8), at(i, s * (H - .14), 1.14), .03, .03, 5, false); }
        if (br) { strip(bet, i, s * H, -T, s * H, t, [s, 0], '#bdb8ac', 1 / 3, () => [-T, t]); } else strip(bet, i, s * H, 0, s * H, 0, [s, 0], '#a9a498', 1 / 3, k => [Math.min(gr(k, s * H) - .8, t - .02), t]);
      }
      if (br) { strip(bet, i, -H, -T, H, -T, [0, -1], '#8f8b82'); const n = Math.max(2, Math.round(o.w / 2.6)); for (let k = 0; k <= n; k++) { const u = lerp(-H + .7, H - .7, k / n); for (const s of [1, -1]) strip(bet, i, u + s * .22, -T - .42, u + s * .22, -T, [s, 0], '#98948a', 1 / 3, () => [-T - .42, -T]); strip(bet, i, u - .22, -T - .42, u + .22, -T - .42, [0, -1], '#86827a'); } }
      // kenar ayağı: köprü ile rampa arasındaki alın duvarı
      if (X[i].br !== X[i + 1].br) { const k = X[i].br ? i : i + 1, j = X[i].br ? 1 : -1, e = X[k], g = Math.min(gr(k, -H), gr(k, 0), gr(k, H)) - .8; bet.color('#a5a095').quad(at(k, -H, g), at(k, H, g), at(k, H, -T), at(k, -H, -T), [0, 0, H * .66, (-T - g) / 3], [-e.tx * j, 0, -e.tz * j]); }
      if (i % 12 === 11) { yield; if (slot.dead) return; }
    }
    // orta ayaklar: ray zarfının dışında, yaklaşık 22 m'de bir, başlık kirişiyle
    let last = -1e9; for (let i = 1; i < N - 1; i++) { const e = X[i]; if (!e.br || e.zarf || X[i - 1].zarf || X[i + 1].zarf || A[i] - last < 20 || !X[i - 1].br || !X[i + 1].br) { if (e.zarf) last = A[i] - 15; continue; } if (-gr(i, 0) < 3.4) continue; last = A[i]; const k = Math.max(2, Math.round(H * 2 / 5.5)), cap = (a, b, c2, d) => { const f = (t, u, v) => { const p = at(i, u, v); return [p[0] + e.tx * t, p[1], p[2] + e.tz * t]; }; bet.quad(f(-.55, a, c2), f(-.55, b, c2), f(-.55, b, d), f(-.55, a, d), [0, 0, (b - a) / 3, .3], [-e.tx, 0, -e.tz]).quad(f(.55, a, c2), f(.55, b, c2), f(.55, b, d), f(.55, a, d), [0, 0, (b - a) / 3, .3], [e.tx, 0, e.tz]).quad(f(-.55, a, c2), f(-.55, b, c2), f(.55, b, c2), f(.55, a, c2), [0, 0, (b - a) / 3, .3], [0, -1, 0]); for (const u of [a, b]) bet.quad(f(-.55, u, c2), f(.55, u, c2), f(.55, u, d), f(-.55, u, d), [0, 0, .3, .3], [-e.tz * Math.sign(u), 0, e.tx * Math.sign(u)]); }; bet.color('#a19c91'); cap(-H + .5, H - .5, -T - 1.15, -T - .42); for (let q = 0; q < k; q++) { const u = lerp(-H + 1.5, H - 1.5, k > 1 ? q / (k - 1) : .5); bet.color('#9a958a').cyl(at(i, u, gr(i, u) - .8), at(i, u, -T - 1.1), .46, .46, 16, false); } }
    yield; if (slot.dead) return;
    // şerit çizgileri: kenarlar sürekli, aralar 3 m dolu 5 m boş
    const pt = s => { let i = 0; while (i < N - 2 && A[i + 1] < s) i++; const f = (s - A[i]) / (A[i + 1] - A[i] || 1); return [i, f]; }, line = (u, wd, s0, s1, c) => { const [i, f] = pt(s0), [j, g] = pt(s1), mix = (i0, f0, x) => { const a = at(i0, x, .012), b = at(i0 + 1, x, .012); return [lerp(a[0], b[0], f0), lerp(a[1], b[1], f0), lerp(a[2], b[2], f0)]; }; boya.color(c).quad(mix(i, f, u - wd), mix(i, f, u + wd), mix(j, g, u + wd), mix(j, g, u - wd), [0, 0, 1, 1], [0, 1, 0]); };
    if (o.k <= 4) for (const s of [1, -1]) for (let i = 0; i < N - 1; i++) line(s * (w - .28), .07, A[i] + .001, A[i + 1] - .001, '#e9e7df'); const lanes = Math.max(o.one ? 1 : 2, Math.round(o.w / 3.4)); if (o.w >= 5.5) for (let k = 1; k < lanes; k++) { const u = -w + o.w * k / lanes, orta = !o.one && k * 2 === lanes; for (let s = 1; s + 3 < A[N - 1]; s += orta && o.k < 3 ? 3 : 8) line(u, .07, s, s + 3, '#e9e7df'); }
    const g = new THREE.Group(); g.name = 'üst-yol' + o.i; g.position.set(...org); for (const [G, ma, sh] of [[yol, m.yol, 1], [bet, m.beton, 1], [boya, m.boya, 0], [cel, m.celik, 0]]) { if (!G.nv) continue; yield; if (slot.dead) return; const h = new THREE.Mesh(G.build(), ma); h.name = ma.name; h.castShadow = !!sh; h.receiveShadow = true; g.add(h); }
    // lambalar ve araçlar: şehir sokaklarıyla aynı havuzdan
    const S = new Scatter(), r = mulberry32(hash2(Math.round(o.x), Math.round(o.z), 5)); for (let s = 14, k = 0; s < A[N - 1] - 8; s += 30, k++) { const [i, f] = pt(s), e = X[i], sd = o.one || k % 2 ? 1 : -1, u = sd * (wi - .25), x = lerp(P[i][0], P[i + 1][0], f) - e.tz * u, z = lerp(P[i][2], P[i + 1][2], f) + e.tx * u; if (!e.zarf) S.add('street', x, lerp(P[i][1], P[i + 1][1], f) + walk, z, { ry: Math.atan2(e.tx * sd, e.tz * sd) }); }
    if (o.k < 6) for (let k = 0; k < lanes; k++) { const u = -w + o.w * (k + .5) / lanes, back = !o.one && u < 0; for (let s = 6 + r() * 26; s < A[N - 1] - 6; s += 14 + r() * 46) { const [i, f] = pt(s), e = X[i], t = r(), d = (P[i + 1][1] - P[i][1]) / (A[i + 1] - A[i] || 1); S.add('car' + (t < .55 ? 0 : t < .9 ? 1 : 2), lerp(P[i][0], P[i + 1][0], f) - e.tz * u, lerp(P[i][1], P[i + 1][1], f) + .02, lerp(P[i][2], P[i + 1][2], f) + e.tx * u, { ry: Math.atan2(-e.tx, -e.tz) + (back ? Math.PI : 0), rx: Math.atan(d) * (back ? -1 : 1), c: ARAC[Math.floor(r() * ARAC.length)] }); } }
    S.commit(this.pools, 'u' + o.i + ':'); slot.g = g; this.group.add(g);
  }
}
