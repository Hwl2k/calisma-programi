// Boji çözümü: her araç, rayın s_ön ve s_arka noktalarındaki iki bojiye oturur; gövde ikisinin arasına gerilir, bojiler teğete bağımsız döner.
import { THREE } from '../core/jsmRegistry.js';

const V = () => new THREE.Vector3(), M = () => new THREE.Matrix4();
const _x = V(), _y = V(), _z = V(), _p = V();
/** Dünya matrisi: yerel −z gidiş yönü, +x sağ, +y yukarı; başlangıç ray üstü düzleminde. */
export function trackFrame(R, s, dir, u0, out, o = {}) { // dever: kendi hat ekseni çevresinde
  R.at(s, o); const ch = Math.cos(o.h), sh = Math.sin(o.h), g = o.g, l = 1 / Math.hypot(1, g); _z.set(-sh * l * dir, -g * l * dir, ch * l * dir); const c = o.c; _x.set(ch * Math.cos(c) * dir, -Math.sin(c) * dir, sh * Math.cos(c) * dir); _y.crossVectors(_z, _x).normalize(); _x.crossVectors(_y, _z).normalize(); out.makeBasis(_x, _y, _z).setPosition(o.x + ch * u0, o.y, o.z + sh * u0); return out;
}
/**
 * Tren dizisi: araçların ve bojilerin dünya matrislerini her kare yeniden hesaplar.
 * units: [{ cab: −1 ön kabin, +1 arka kabin, 0 ara araç; z: trenin önünden uzaklık (araç ortası) }]
 */
export class Kinematics {
  constructor(line, n) {
    this.line = line; this.n = n; this.cars = []; const set = Math.min(n, line.unit), hb = line.bodyLen / 2; let z = hb + line.nose; // s, trenin burun ucudur
    for (let i = 0; i < n; i++) { const k = i % set, cab = k === 0 ? -1 : k === set - 1 ? 1 : 0; if (i && k === 0) z += line.coupling; this.cars.push({ i, z, cab, m: M(), fb: M(), rb: M(), hf: 0, hr: 0 }); z += line.carLen; }
    this.len = z - line.carLen + hb + line.nose; this.gaps = []; for (let i = 0; i < n - 1; i++) this.gaps.push({ i, coupler: this.cars[i].cab === 1 }); this.o = {}; this.wheel = 0; this.maxErr = 0;
  }
  /** s: trenin ön ucunun yay uzunluğu; dir ±1. Dönüş: boji merkezinin raydan en büyük sapması (m). */
  update(R, s, dir, ds = 0) {
    const L = this.line, b = L.bogie; this.s = s; this.dir = dir; this.wheel = (this.wheel + ds / L.wheelR) % (Math.PI * 2); let err = 0;
    for (const c of this.cars) { const sc = R.along(s, -dir * c.z, dir), sf = R.along(s, -dir * (c.z - b), dir), sr = R.along(s, -dir * (c.z + b), dir), uf = R.trackU(sf, dir), ur = R.trackU(sr, dir); trackFrame(R, sf, dir, uf, c.fb, this.o); c.hf = this.o.h; trackFrame(R, sr, dir, ur, c.rb, this.o); c.hr = this.o.h; c.s = sc; const A = c.fb.elements, B = c.rb.elements; _z.set(B[12] - A[12], B[13] - A[13], B[14] - A[14]).normalize(); _y.set(A[4] + B[4], A[5] + B[5], A[6] + B[6]).normalize(); _x.crossVectors(_y, _z).normalize(); _y.crossVectors(_z, _x); _p.set((A[12] + B[12]) / 2, (A[13] + B[13]) / 2, (A[14] + B[14]) / 2); c.m.makeBasis(_x, _y, _z).setPosition(_p); const d = Math.hypot(A[12] - B[12], A[13] - B[13], A[14] - B[14]); err = Math.max(err, Math.abs(d - 2 * b)); }
    this.maxErr = err; return err;
  }
  /** Körük uçlarındaki çerçeveler: i. aracın arka alnı ve i+1. aracın ön alnı. */
  gapFrames(i, half, A, B) { A.copy(this.cars[i].m).multiply(_t.makeTranslation(0, 0, half)); B.copy(this.cars[i + 1].m).multiply(_t.makeTranslation(0, 0, -half)); }
}
const _t = M();
/** Teker flanşı ile ray iç yüzü arasındaki boşluk: aks, bojinin teğetinde durduğundan kurpta kiriş payı kadar daralır. */
export const flangeGap = (R, s, wheelbase = 2.1) => .0095 - Math.abs(R.val(R.K, s)) * (wheelbase / 2) ** 2 / 2;
