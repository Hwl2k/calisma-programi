// Hat kenarı ölçüleri (Atalar fotoğrafına göre): taşı tutan beton kenar, alçak duvar üstünde panel çit, uyarı levhalı direk.
// Yüzeyler track.js içinde süpürülür, tek tek nesneler proceduralScatter.js ile serpilir; ikisi de yerleri buradan okur.
import { isViaduct, cutAt } from '../geo/dem.js';

export const KERB = { u: 2.5, w: .16, lift: .045 };            // beton kenarın iç yüzü (dış ray ekseninden), eni, taştan yüksekliği
export const WALL = { u: 6.4, w: .32, top: -.36 };             // çitin oturduğu alçak duvar
export const PANEL = { w: 2.5, h: 2, gap: .07, fold: [.34, 1.02, 1.7] }; // panel eni, boyu, duvardan boşluğu, tel bükümlerinin yüksekliği
export const MAST = { du: 3.35, step: 48, first: 24 };         // katener direği

/** Viyadük kararı 96 m'lik koridor parçasının ortasına göre verilir; yüzeyler ve serpilen nesneler aynı yerde başlar, biter. */
export const viaAt = s => isViaduct((Math.floor(s / 96 + 1e-6) + .5) * 96);
export const kerbAt = (R, s) => R.tunnelDepth(s) < -4 && !R.stationAt(s, 8) && !viaAt(s);
export const fenceAt = (R, s, sd) => cutAt(s, sd) < .2 && !R.stationAt(s, 8) && R.tunnelDepth(s) < -14 && !viaAt(s);
/** Çitin ekseni. ex: sağdaki üçüncü hattın payı (yoksa 0). */
export const fenceU = (R, s, sd, ex) => sd * (R.val(R.half, s) + (sd > 0 ? ex : 0) * .55 + WALL.u);
