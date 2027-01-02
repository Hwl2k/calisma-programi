// İşçi çekirdek: şehir ve arazi karolarını sürüşten ayrı bir çekirdekte hesaplar, sonucu kopyalamadan ana çekirdeğe devreder.
import { RouteSpline } from '../geo/spline.js';
import { setTerrain, conformTo } from '../geo/dem.js';
import { setIndex } from '../geo/buildingData.js';
import { setOverpasses } from '../geo/overpasses.js';
import { setSurroundings, fitUnderpasses } from '../geo/underpasses.js';
import { cityTile } from '../world/cityTile.js';
import { groundTile } from '../world/groundTile.js';

let route = null, over = []; const bekle = new Map(); let sira = 0;
/** Tek dosyalık oyunda veri sayfanın içindedir: dosya ana çekirdekten istenir. */
const vekil = url => new Promise((ok, no) => { const n = ++sira; bekle.set(n, b => b ? ok(new Response(b)) : no(new Error('Dosya okunamadı'))); postMessage({ tur: 'al', n, url: String(url) }); });
let sure = 0; // yalnız hesap süresi; dosya beklerken geçen süre sayılmaz
const kos = async g => { for (;;) { const t = performance.now(), r = g.next(); sure += performance.now() - t; if (r.done) return r.value; if (r.value && r.value.then) await r.value; } };
const IS = {
  async sehir(J) { const D = await kos(cityTile(J, { route, over })), T = []; if (D) { for (const p of D.parts) T.push(p.P.buffer, p.N.buffer, p.T.buffer, p.C.buffer, p.F.buffer, p.I.buffer); for (const c of D.cells) for (const t in c.o) { T.push(c.o[t].m.buffer); if (c.o[t].c) T.push(c.o[t].c.buffer); } } return [D, T]; },
  async zemin(J) { const D = await kos(groundTile(J, { route })); if (J.sat) J.sat.im.close(); if (!D) return [null, []]; const { cv, ...K } = D; K.px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; cv.width = cv.height = 1; return [K, [K.P.buffer, K.No.buffer, K.T.buffer, K.H.buffer, K.px.buffer]]; }
};
onmessage = async ({ data: m }) => {
  if (m.tur === 'is') { try { const [r, T] = await IS[m.ad](m.J); postMessage({ tur: 'bitti', n: m.n, r, ms: sure }, T); sure = 0; } catch (e) { postMessage({ tur: 'hata', n: m.n, e: String(e && e.stack || e).slice(0, 400) }); } }
  else if (m.tur === 'hat') { route = m.R && Object.assign(Object.create(RouteSpline.prototype), m.R); conformTo(route); fitUnderpasses(route); }
  else if (m.tur === 'ustune') over = m.L;
  else if (m.tur === 'dosya') { const f = bekle.get(m.n); bekle.delete(m.n); f(m.b); }
  else if (m.tur === 'kur') { if (m.vekil) self.fetch = vekil; new OffscreenCanvas(2, 2).getContext('2d').getImageData(0, 0, 1, 1); /* çizim yüzeyi yoksa burada hata verir, iş ana çekirdekte kalır */ setTerrain(m.arazi); setIndex(m.dizin, m.kok, 14); setOverpasses(m.ustyol); setSurroundings(m.cevre); postMessage({ tur: 'hazir' }); }
};
