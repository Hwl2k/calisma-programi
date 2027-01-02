// Duyurular: oyun açılınca görülmemiş yenilikleri gösterir; oyun açıkken yayınlanan yeni sürümü haber verir ve isteyince ona geçer.
import { el } from './hud.js';
import { DUYURULAR } from '../config/duyurular.js';
const KEY = 'istanbul-rail:duyuru:v1', ARA = 10 * 60e3, kacis = t => String(t).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
const son = L => L.reduce((m, d) => Math.max(m, d.no | 0), 0);
/** Ağdan gelen listeyi denetler: yalnız beklenen alanlar, metin olarak. */
export const oku = j => (Array.isArray(j) ? j : []).filter(d => d && Number.isInteger(d.no) && typeof d.baslik === 'string').slice(0, 20).map(d => ({ no: d.no, tarih: String(d.tarih || '').slice(0, 40), baslik: d.baslik.slice(0, 120), maddeler: (Array.isArray(d.maddeler) ? d.maddeler : []).slice(0, 8).map(m => String(m).slice(0, 200)) }));

export class Duyuru {
  constructor(app, root) { this.app = app; this.root = root; this.gorulen = 0; try { this.gorulen = +localStorage.getItem(KEY) || 0; } catch { /* özel pencere */ } this.haber = son(DUYURULAR); this.reg = null; }
  liste(L = DUYURULAR) { return L.map(d => `<section><b>${kacis(d.baslik)}</b><small>${kacis(d.tarih)}</small><ul>${d.maddeler.map(m => `<li>${kacis(m)}</li>`).join('')}</ul></section>`).join(''); }
  gorduk() { this.gorulen = son(DUYURULAR); try { localStorage.setItem(KEY, String(this.gorulen)); } catch { /* özel pencere */ } }
  /** Açılış ekranında, daha önce görülmemiş duyurular: tek satır, dokununca açılır. Sürüş başlayınca görülmüş sayılır. */
  acilis(k) { const Y = DUYURULAR.filter(d => d.no > this.gorulen); if (!Y.length) return; k.append(el('details', 'yeni', `<summary><em>Yeni</em> ${kacis(Y[0].baslik)}</summary>${this.liste(Y.slice(0, 3))}`)); }
  /** Menüdeki bütün liste. */
  menu(k) { k.append(el('div', 'yeni', this.liste())); this.gorduk(); }
  /** Oyun açıkken yeni sürümü izler. Tek dosyalık oyunda ve yerelde ağ yoktur, sessizce durur. */
  izle() {
    if (window.__tek || location.protocol !== 'https:') return; const bak = () => this.bak().catch(() => {}); setTimeout(bak, 20e3); setInterval(bak, ARA); document.addEventListener('visibilitychange', () => { if (!document.hidden) bak(); });
  }
  async bak(url = './duyurular.json') { if (this.bekleyen || this.t && Date.now() - this.t < 60e3) return false; this.t = Date.now(); const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) return false; const L = oku(await r.json()).filter(d => d.no > this.haber); if (!L.length) return false; this.haber = son(L); if (this.reg) this.reg.update().catch(() => {}); this.duyur(L[0]); return true; }
  /** Ekranın altından geçen duyuru: sürüşü durdurmaz. */
  duyur(d) {
    if (this.kart) this.kart.remove(); const c = this.kart = el('div', 'duyuru pano', `<small>Yeni güncelleme</small><b>${kacis(d.baslik)}</b>`, { role: 'status' }), s = el('div', 'sira'), a = el('button', 'sec-d sec', 'Şimdi geç'), b = el('button', 'sec-d', 'Sonra'); a.onclick = () => { a.disabled = true; a.textContent = 'İndiriliyor'; this.gec(); }; b.onclick = () => { c.remove(); this.kart = null; }; s.append(a, b); c.append(s); this.root.append(c); this.app.audio.click();
  }
  /** Yeni sürüm tamamen inince ona geçer; ana ekran uygulaması yoksa sayfayı yeniler. */
  async gec() { const R = this.reg, yenile = () => location.reload(); if (!R || !navigator.serviceWorker.controller) return yenile(); navigator.serviceWorker.addEventListener('controllerchange', yenile, { once: true }); try { await R.update(); } catch { /* ağ koptu: eldekiyle sürer */ } const w = R.waiting || R.installing; if (!w) return yenile(); const ol = () => { if (w.state === 'installed') w.postMessage('gec'); else if (w.state === 'redundant') yenile(); }; w.addEventListener('statechange', ol); ol(); }
}
