// Tek kollu pantograf (eski modelin taban, alt kol, üst kol ve başlığı): iki kol uzunluğu sabit kalacak biçimde çözülür, kömür başlık her an temas telinin yüksekliğindedir.
import { THREE } from '../core/jsmRegistry.js';
import { clamp, lerp } from '../core/util.js';

// s: alt mafsalın ve hs: başlığın araç ortasından ileri uzaklığı; yB: alt mafsal (ray üstünden); l1, l2: kol boyları; top: başlık merkezinden kömüre
export const PANTO = { s: .52, yB: 4.01, l1: 1.5, l2: 1.6, hs: .62, top: .102, fold: .05 };
const P = PANTO, set = (m, a, y, z) => m.makeRotationX(a).setPosition(0, y, z);
/** wire: telin ray üstünden yüksekliği, raise 0 inik – 1 kalkık. out.{low, up, head} araç eksenindeki matrislerdir; kömürün üst kotu döner. */
export function solvePanto(wire, raise, out) {
  const y = lerp(P.yB + P.fold, Math.max(wire - P.top, P.yB + P.fold), raise), dy = y - P.yB, dz = P.hs - P.s, d = clamp(Math.hypot(dy, dz), P.l2 - P.l1 + .002, P.l1 + P.l2 - .01), th = Math.atan2(dy, dz) + Math.acos(clamp((P.l1 ** 2 + d * d - P.l2 ** 2) / (2 * P.l1 * d), -1, 1)), ks = P.s + P.l1 * Math.cos(th), ky = P.yB + P.l1 * Math.sin(th);
  set(out.low, th - Math.PI, P.yB, -P.s); set(out.up, Math.atan2(y - ky, P.hs - ks), ky, -ks); set(out.head, 0, y, -P.hs); return y + P.top;
}
void THREE;
