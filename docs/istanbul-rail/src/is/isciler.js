// İşçi çekirdek havuzu: kurulum işlerini telefonun boştaki çekirdeklerine dağıtır. Tarayıcı izin vermezse ya da bir işçi durursa `ok` düşer, aynı iş ana çekirdekte yapılır.
import { clamp } from '../core/util.js';
import { isPhone } from '../config/settings.js';
import { terrainData } from '../geo/dem.js';
import { tileIndex } from '../geo/buildingData.js';
import { overpassData } from '../geo/overpasses.js';
import { surroundingsData } from '../geo/underpasses.js';

const ELDE = 2; // bir işçinin elindeki en çok iş: biri biterken sıradaki hazır bekler
export class Isciler {
  constructor() { this.W = []; this.Q = []; this.n = 0; this.tik = 0; this.stats = { is: 0, ms: 0, ana: 0 }; this.neden = ''; }
  get ok() { return this.W.some(w => w.hazir); }
  get sayi() { return this.W.reduce((a, w) => a + (w.hazir ? 1 : 0), 0); }
  get bilgi() { return this.ok ? `1 sürüş ve çizim + ${this.sayi} kurulum çekirdeği` : 'tek çekirdek' + (this.neden ? ` (${this.neden})` : ''); }
  /** İşçileri açar; en çok 5 sn bekler. Geç hazır olan işçi sonradan katılır. */
  async kur(kok) {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') { this.neden = 'tarayıcı eski'; return false; }
    const adet = clamp((navigator.hardwareConcurrency || 4) - 2, 1, isPhone ? 2 : 3), tek = !!window.__tek; let url, tur;
    try { url = tek ? URL.createObjectURL(new Blob([await (await fetch(kok + 'isci.js')).text()], { type: 'text/javascript' })) : new URL('./isci.js', import.meta.url); tur = tek ? {} : { type: 'module' }; } catch { this.neden = 'işçi dosyası yok'; return false; }
    const ilk = { tur: 'kur', vekil: tek, kok: new URL(kok, location.href).href, arazi: terrainData(), dizin: tileIndex(), ustyol: overpassData(), cevre: surroundingsData() };
    const acilis = Array.from({ length: adet }, () => new Promise(bitti => {
      let w; try { w = new Worker(url, tur); } catch { this.neden = 'sayfa izin vermiyor'; return bitti(); } const e = { w, el: new Map(), hazir: false, bitti }; this.W.push(e);
      w.onmessage = ({ data: m }) => this.gelen(e, m); w.onerror = ev => { ev.preventDefault && ev.preventDefault(); this.dur(e, 'işçi açılamadı'); }; w.onmessageerror = () => this.dur(e, 'ileti bozuk'); w.postMessage(ilk);
    }));
    setInterval(() => { if (document.hidden) return; this.tik++; for (const e of [...this.W]) for (const j of e.el.values()) if (this.tik - j.tik > 5) { this.dur(e, 'işçi yanıt vermedi'); break; } }, 5000);
    await Promise.race([Promise.all(acilis), new Promise(r => setTimeout(r, 5000))]); return this.ok;
  }
  gelen(e, m) {
    if (m.tur === 'hazir') { e.hazir = true; e.bitti(); this.dagit(); return; }
    if (m.tur === 'al') { fetch(m.url).then(r => r.ok ? r.arrayBuffer() : null, () => null).then(b => e.w.postMessage({ tur: 'dosya', n: m.n, b }, b ? [b] : [])); return; }
    const j = e.el.get(m.n); if (!j) return; e.el.delete(m.n); if (m.tur === 'bitti') { this.stats.is++; this.stats.ms += m.ms; j.ok(m.r); } else { this.stats.ana++; console.warn('İşçi:', m.e); j.no(new Error(m.e)); } this.dagit();
  }
  /** İşçi durdu: elindeki işler ana çekirdeğe döner. */
  dur(e, neden) { const i = this.W.indexOf(e); if (i < 0) return; this.W.splice(i, 1); this.neden = neden; e.w.terminate(); e.bitti(); for (const j of e.el.values()) { this.stats.ana++; j.no(new Error(neden)); } e.el.clear(); if (!this.ok) for (const j of this.Q.splice(0)) { this.stats.ana++; j.no(new Error(neden)); } else this.dagit(); }
  /** Hat değişince işçilerdeki kopya da değişir; sonraki işler yeni hattı görür. */
  hat(R) { const o = {}; if (R) for (const k of Object.keys(R)) if (typeof R[k] !== 'function' && k !== 'raw' && k[0] !== '_') o[k] = R[k]; for (const e of this.W) e.w.postMessage({ tur: 'hat', R: R ? o : null }); }
  ustune(L) { for (const e of this.W) e.w.postMessage({ tur: 'ustune', L }); }
  /** İşi sıraya koyar. @param {number} prio küçük olan önce @param {() => boolean} olu iş artık gerekmiyorsa true: null döner */
  calis(ad, J, prio, olu, devir = []) { if (!this.ok) return Promise.reject(new Error(this.neden)); return new Promise((ok, no) => { const j = { ad, J, prio, olu, devir, ok, no, n: ++this.n }; let i = this.Q.length; while (i > 0 && this.Q[i - 1].prio > prio) i--; this.Q.splice(i, 0, j); this.dagit(); }); }
  dagit() {
    while (this.Q.length) {
      if (this.Q[0].olu()) { const j = this.Q.shift(); for (const d of j.devir) d.close && d.close(); j.ok(null); continue; }
      let e = null; for (const w of this.W) if (w.hazir && w.el.size < ELDE && (!e || w.el.size < e.el.size)) e = w; if (!e) return;
      const j = this.Q.shift(); j.tik = this.tik; e.el.set(j.n, j); e.w.postMessage({ tur: 'is', n: j.n, ad: j.ad, J: j.J }, j.devir);
    }
  }
}
