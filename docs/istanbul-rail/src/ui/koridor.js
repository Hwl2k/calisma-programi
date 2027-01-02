// Koridor görünümü [6]: veri kaynağı sırası (gömülü → canlı Overpass → kullanıcının JSON'u), katman düğmeleri ve rota dışa aktarma.
import { el } from './hud.js';
import { MapGroup, KATMAN } from '../world/mapGroup.js';
import { KORIDOR, embeddedKoridor, fileKoridor, latLonToXZ, liveKoridor, routesJSON } from '../geo/corridorMap.js';
import { sampleGroundHeight } from '../geo/dem.js';
import { hataMetni, clamp } from '../core/util.js';

export class Koridor {
  constructor(app, root, data) { this.app = app; this.base = data; this.map = new MapGroup(app.engine.root, app.queue, app.routes.MR); this.status = 'Hazırlanıyor'; this.busy = null; this.tried = false; this.stale = false; this.city = false; this.panel(root); }
  get mapGroup() { return this.map.group; }
  /** Tren ya da başka araçlar için ray rotaları: RailRoute.at(s) → { x, y, z, h }, metre. */
  get routes() { return this.map.routes; }
  exportRoutes() { return routesJSON(this.routes, this.map.data ? this.map.data.stations : [], this.source); }
  get source() { const d = this.map.data; return !d ? '' : d.source === 'canlı' ? 'canlı OpenStreetMap' : d.source === 'gömülü' ? 'gömülü OpenStreetMap' : d.source; }
  panel(root) {
    const P = this.box = el('div', 'kor pano kaydir'); P.hidden = true; const hd = el('button', 'kor-b', '<b>Marmaray koridoru</b><i></i>'), fold = v => { P.classList.toggle('kapali', v); hd.setAttribute('aria-expanded', String(!v)); }; hd.onclick = () => fold(!P.classList.contains('kapali')); P.append(hd, this.info = el('small', '', '')); fold(Math.min(innerWidth, innerHeight) < 500); const g = el('div', 'kor-k'); this.btn = {}; for (const [k, ad, renk] of KATMAN) { const b = this.btn[k] = el('button', 'sec', `<i style="background:${renk}"></i><span>${ad}</span><em></em>`, { 'aria-pressed': 'true' }); b.onclick = () => { const v = this.map.toggle(k); b.classList.toggle('sec', v); b.setAttribute('aria-pressed', String(v)); }; g.append(b); } P.append(g);
    const r = el('div', 'kor-d'), B = (t, f) => { const b = el('button', '', t); b.onclick = () => f(b); r.append(b); return b; }; this.bLive = B('Canlı veriyi çek', () => this.live(true)); const f = el('input', '', undefined, { type: 'file', accept: '.json,application/json', hidden: '', 'aria-label': 'Overpass JSON dosyası' }); f.onchange = async () => { const q = f.files[0]; f.value = ''; if (q) this.app.hud.say(await this.file(q), '', 4200); }; B('JSON aç', () => f.click()); this.bTrain = B('Rota treni', b => { const v = !(this.map.train && this.map.train.g.visible); this.map.setTrain(v); this.map.train.near = R => { const t = this.app.cams.orbit.target; let s = 0, d = 1e18; for (const p of R.points) { const e = (p.x - t.x) ** 2 + (p.z - t.z) ** 2; if (e < d) { d = e; s = p.s; } } return s; }; if (v) this.map.train.r = null; b.classList.toggle('sec', v); }); B('Rotayı indir', () => this.download()); P.append(r, f); root.append(P); this.draw();
  }
  draw() { this.info.textContent = `${KORIDOR.name}, rayın ${KORIDOR.r} m çevresi. ${this.status}`; for (const k in this.btn) this.btn[k].children[2].textContent = this.map.count[k] ?? '–'; this.bLive.disabled = !!this.busy; }
  say(t) { this.status = t; this.draw(); }
  show(on) { this.box.hidden = !on; this.map.show(on); if (on) this.open(); }
  async open() { if (this.opening) return this.opening; return this.opening = (async () => { try { if (!this.map.data) await this.set(await embeddedKoridor(this.base)); else if (this.stale) await this.set(this.map.data); } catch (e) { console.error(e); this.say('Gömülü veri açılamadı: ' + hataMetni(e) + '.'); } finally { this.opening = null; } if (!this.tried) { this.tried = true; this.live(false); } })(); }
  async set(d) { this.stale = false; if (!await this.map.build(d)) return false; this.say(`Kaynak: ${this.source}.`); return true; }
  /** Canlı veri gelmezse eldeki harita olduğu gibi kalır; nedeni panelde yazar. */
  async live(force) { if (this.busy) return this.busy; const had = this.map.data; return this.busy = (async () => { this.draw(); try { const d = await liveKoridor({ force, say: t => this.say(t), ...this.opts }); if (this.map.data !== had) return false; return await this.set(d); } catch (e) { this.say(`Canlı veri gelmedi (${hataMetni(e)}). Kaynak: ${this.source || 'yok'}.`); return false; } finally { this.busy = null; this.draw(); } })(); }
  async file(f) { try { return await this.json(JSON.parse(await f.text()), f.name); } catch (e) { return f.name + ' açılamadı: ' + hataMetni(e); } }
  async json(j, name) { const d = await fileKoridor(j, name); await this.set(d); if (this.app.cams.mode === 6) this.app.cams.fresh = true; return `Koridor açıldı: ${name} (${d.rails.length} ray, ${d.buildings.length} bina)`; }
  download() { if (!this.routes.length) return; const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify(this.exportRoutes())], { type: 'application/json' })); a.href = u; a.download = 'marmaray-rota.json'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); this.app.hud.say(`${this.routes.length} ray rotası indiriliyor`); }
  /** Kameranın ilk hedefi: tren koridordaysa tren, değilse Atalar. */
  start(s) { const A = this.app, q = A.route.at(s), sw = latLonToXZ(KORIDOR.s, KORIDOR.w), ne = latLonToXZ(KORIDOR.n, KORIDOR.e), D = this.map.data; if (D && D.source !== 'gömülü' && D.source !== 'canlı') { const p = D.rails[0].p[D.rails[0].p.length >> 1]; return { x: p[0], z: p[1], y: sampleGroundHeight(p[0], p[1]) }; } if (A.route.line.id === 'MR' && q.x > sw.x && q.x < ne.x && q.z < sw.z && q.z > ne.z) return { x: q.x, y: q.y, z: q.z }; const R = A.routes.MR, t = R.stations.find(k => k.name === 'Atalar') || R.stations[clamp(30, 0, R.stations.length - 1)]; return { x: t.x, y: sampleGroundHeight(t.x, t.z), z: t.z }; }
  update(dt) { this.map.update(dt); }
}
