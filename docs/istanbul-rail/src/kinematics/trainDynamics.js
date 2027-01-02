// Tren dinamiği: çekiş/fren kolu, Davis direnci, eğim, sarsıntı (jerk) sınırı, hız denetimi (ATP) ve otomatik sürüş (ATO).
import { clamp, lerp } from '../core/util.js';
import { STEP } from '../geo/spline.js';

/** Hız sınırı dizisi (m/s): kurp yarıçapı + dever, durak bölgesi; frenleme eğrisiyle iki yöne yumuşatılmış. */
export function speedProfile(R) {
  if (R._lim) return R._lim; const L = R.line, N = R.N, raw = new Float32Array(N), vl = L.vline / 3.6; for (let i = 0; i < N; i++) { const k = Math.abs(R.K[i]); raw[i] = k > 1e-5 ? Math.min(vl, Math.sqrt((.78 + 9.81 * Math.abs(Math.sin(R.C[i]))) / k)) : vl; } const M = raw.slice(), w = 30; for (let i = 0; i < N; i++) { let m = 99; for (let j = Math.max(0, i - w); j <= Math.min(N - 1, i + w); j += 5) m = Math.min(m, raw[j]); M[i] = Math.round(m * 3.6 / 5) * 5 / 3.6; }
  const f = M.slice(), b = M.slice(), a = .62; for (let i = N - 2; i >= 0; i--) f[i] = Math.min(f[i], Math.sqrt(f[i + 1] ** 2 + 2 * a * STEP)); for (let i = 1; i < N; i++) b[i] = Math.min(b[i], Math.sqrt(b[i - 1] ** 2 + 2 * a * STEP)); return R._lim = { sign: M, [1]: f, [-1]: b };
}
export class TrainDynamics {
  constructor(line, n) { this.line = line; this.n = n; this.reset(); }
  reset() { this.v = 0; this.a = 0; this.lever = 0; this.eb = false; this.ato = false; this.over = 0; this.brakeP = 1; this.power = 0; this.hold = true; this.warn = ''; }
  mass() { return this.n * (this.line.mass + 6500); }
  /** lever −1 … +1; s: tren ucu (eksen yay uzunluğu). Dönüş: bu karede hat boyunca gidilen yol (m). */
  step(dt, R, s, dir, { stop = null, locked = false } = {}) {
    const L = this.line, lim = speedProfile(R), at = A => A[clamp(Math.round(s / STEP), 0, R.N - 1)], vS = at(lim.sign), vP = Math.min(at(lim[dir]), L.vmax / 3.6); this.limit = vS; this.permit = vP; if (this.ato) this.lever = this.auto(s, dir, stop, vP, locked, dt);
    let lev = locked ? Math.min(this.lever, -.35) : this.lever; this.over = this.v - vS - 1.4; if (this.over > 0) { this.warn = 'HIZ SINIRI'; if (this.over > 1.9) lev = Math.min(lev, -.75); } else this.warn = ''; const M = this.mass(), v = this.v, g = R.val(R.G, s) * dir; let F = 0;
    if (!this.eb && lev > 0) F = Math.min(L.tractive * this.n * lev, L.power * this.n * lev / Math.max(v, .6)) * clamp((L.vmax / 3.6 + 1.5 - v) / 1.5, 0, 1); const br = this.eb ? 1.35 : lev < 0 ? -lev * L.brake : 0, res = M * (.0135 + .00042 * v) + 5.2 * v * v * (R.inTunnel(s) ? 1.5 : 1) * 1.1, want = F / M - br * (v > .02 ? 1 : 0) - 9.81 * g - (v > .02 ? res / M : 0);
    const jerk = this.eb ? 4 : 1.15; this.a += clamp(want - this.a, -jerk * dt, jerk * dt); if (lev >= 0 && !this.eb && v < .05 && lev < .02) this.a = Math.min(this.a, 0); let nv = v + this.a * dt; if (nv <= 0 || (v < .12 && br > 0)) { nv = 0; if (this.a < 0) this.a = 0; if (br > 0 && v < .12) this.a = 0; } this.v = nv; this.power = F > 0 ? F * v : -br * M * v * .7; this.brakeP = lerp(this.brakeP, this.eb ? 0 : 1 + Math.min(0, lev) * .35, Math.min(1, dt * 3)); this.brake = br; if (nv === 0 && this.eb && this.lever <= 0) this.ebStop = true; return (v + nv) / 2 * dt;
  }
  /** Otomatik sürüş: izin verilen hız eğrisini izler, durakta hedef noktaya ±0,3 m içinde durur. */
  auto(s, dir, stop, vP, locked, dt) { if (locked) return -.5; const L = this.line; let vt = vP - .55; if (stop !== null) { const d = (stop - s) * dir; if (d < 900) { const a = .58; vt = Math.min(vt, d <= .04 ? 0 : d < 1.2 ? Math.sqrt(2 * .34 * d) * .96 : Math.sqrt(Math.max(0, 2 * a * (d - .28)))); } if (d < .1 && this.v < .4) return -.6; } const e = vt - this.v; this.ie = clamp((this.ie || 0) * .995 + e * dt, -3, 3); const ff = stop !== null && vt < vP - .6 && vt > .2 ? -.58 / L.brake : 0; const u = clamp(ff + e * .62 + this.ie * .05, -.9, 1); return this.lever + clamp(u - this.lever, -2.6 * dt, 1.6 * dt); }
  get kmh() { return this.v * 3.6; }
}
