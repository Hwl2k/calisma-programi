// Karşı yönden gelen tren: kendi dinamiği ve duraklarıyla karşı hatta sürer; arkada kalınca ileride yeniden belirir.
import { Consist } from '../models/consist.js';
import { TrainDynamics } from '../kinematics/trainDynamics.js';
import { mulberry32 } from '../core/rng.js';

export class Traffic {
  constructor(root, q) { this.root = root; this.q = q; this.t = null; this.rng = mulberry32(5); this.on = true; }
  setRoute(R, line, livId, n) { if (this.t) this.t.dispose(this.root); this.R = R; this.line = line; this.t = new Consist(line, livId, n, this.q, this.root); this.dyn = new TrainDynamics(line, n); this.dyn.ato = true; this.s = null; this.dwell = 0; this.t.visible = false; }
  spawn(s, dir) { const d = -dir, R = this.R, a = s + dir * (1500 + this.rng() * 900); this.dir = d; this.dyn.reset(); this.dyn.ato = true; this.dwell = 0; this.t.door.L = 0; this.dyn.v = 12; this.s = a; if (a < 60 || a > R.len - 60) { this.s = null; this.t.visible = false; this.wait = 12; return; } this.t.setDest(d > 0 ? this.line.ends[1] : this.line.ends[0]); this.pick(); this.t.visible = true; }
  pick() { const n = this.R.next(this.s - this.dir * 0 - this.dir * this.t.len / 2, this.dir); this.next = n; this.stop = n ? n.s + this.dir * this.t.len / 2 : null; if (this.stop !== null && (this.stop - this.s) * this.dir < 40) { const m = this.R.next(n.s + this.dir * 3, this.dir); this.next = m; this.stop = m ? m.s + this.dir * this.t.len / 2 : null; } }
  update(dt, s, dir, cam) {
    if (!this.t || !this.on) return; if (this.s === null) { this.wait = (this.wait || 0) - dt; if (this.wait <= 0) this.spawn(s, dir); return; } const T = this.t, D = this.dyn, far = (this.s - s) * dir; if (far < -900 || far > 3200 || this.dir === dir) { this.spawn(s, dir); return; } let ds = 0;
    if (this.dwell > 0) { this.dwell -= dt; const open = this.dwell > 2.2 && this.dwell < 15; T.door.L += Math.max(-dt * .7, Math.min(dt * .7, (open ? 1 : 0) - T.door.L)); if (this.dwell <= 0) { T.door.L = 0; this.pick(); } } else { ds = D.step(dt, this.R, this.s, this.dir, { stop: this.stop }); this.s = this.R.along(this.s, this.dir * ds, this.dir); if (D.v < .02 && this.stop !== null && Math.abs(this.stop - this.s) < 2) this.dwell = 17; if (this.s < 30 || this.s > this.R.len - 30) { this.s = null; T.visible = false; this.wait = 8; return; } }
    const d = Math.min(...[0, .5, 1].map(k => { const p = this.R.at(this.R.along(this.s, -this.dir * T.len * k, this.dir)); return Math.hypot(p.x - cam.x, p.z - cam.z); })); T.visible = d < 2600; if (T.visible) T.update(this.R, this.s, this.dir, dt, { ds, v: D.v, acc: D.a, lod: d < 40 ? 1 : 0 }); this.v = D.v; this.d = d;
  }
}
