// Veri kaynakları yöneticisi: gömülü paket → canlı OSM → 3D Tiles → sürüklenen dosyalar (.glb, .gltf, .geojson, Overpass .json, tileset.json). Hepsi aynı ENU çerçevesine girer.
import { hataMetni } from '../core/util.js';
import { loadLive, clearLive, liveState } from './overpass.js';
import { Tiles3D } from './tiles3d.js';
import { fromGeoJSON } from './buildingData.js';
import { loadModel, applyModel } from '../models/overrides.js';

/** Bilinen kamu veri kaynakları: adres belliyse menüden girilir; CORS izni olmayanlar tarayıcıda açılamaz. */
export const IBB_3D_SOURCES = [{ name: 'İBB Açık Veri Portalı (GeoJSON indirip sürükleyin)', type: 'geojson', page: 'data.ibb.gov.tr' }, { name: 'OpenStreetMap (canlı)', type: 'overpass' }, { name: 'Kendi 3D Tiles adresiniz', type: '3dtiles' }];
export class Sources {
  constructor(app) { this.app = app; this.tiles = new Tiles3D(app.engine.root, app.engine.renderer); this.local = []; this.busy = false; this.note = ''; this.offset = null; }
  /** Rozet metni. */
  get label() { const p = []; if (this.local.length) p.push('Yerel dosya'); if (this.tiles.status === 'açık' && this.tiles.count) p.push('3D Tiles'); if (liveState.status === 'canlı') p.push('Canlı OSM'); p.push('Gömülü OSM'); return p.join(' + '); }
  get live() { return liveState; }
  async refresh(force) { if (this.busy) return null; this.busy = true; try { if (force) clearLive(); const c = this.app.engine.camera.position, r = await loadLive(c.x, c.z, 700, { force, route: this.app.route }); if (r) { this.app.city.setOverride(r.data, r.box, 'canlı'); this.offset = r.offset; } return r; } finally { this.busy = false; } }
  async files(list) {
    const F = [...list]; if (!F.length) return []; const by = new Map(F.map(f => [f.name, f])), out = [], ts = F.find(f => /tileset.*\.json$/i.test(f.name)); if (ts) { const ok = await this.tiles.open(ts.name, by); out.push(ok ? '3D Tiles açıldı: ' + ts.name : this.tiles.error); if (ok) this.local.push(ts.name); return out; }
    for (const f of F) try { if (/\.(glb|gltf)$/i.test(f.name)) { const m = await loadModel(f, this.app.engine.renderer, this.app.train.line); applyModel(this.app.train, m); this.model = m; this.local.push(f.name); out.push(`Model giydirildi: ${f.name} (${Math.round(m.tris).toLocaleString('tr')} üçgen, ölçek ×${m.scale.toPrecision(3)})`); } else if (/\.(geojson|json)$/i.test(f.name)) { const j = JSON.parse(await f.text()); if (Array.isArray(j.elements)) { out.push(await this.app.koridor.json(j, f.name)); this.app.setCam(6); continue; } const d = fromGeoJSON(j); if (!d.b.length) throw new Error('bina poligonu bulunamadı'); const b = [1e9, 1e9, -1e9, -1e9]; for (const x of d.b) for (const [X, Z] of x.o) { b[0] = Math.min(b[0], X); b[1] = Math.min(b[1], Z); b[2] = Math.max(b[2], X); b[3] = Math.max(b[3], Z); } this.app.city.setOverride(d, [b[0], b[1], b[2] + .01, b[3] + .01], f.name); this.local.push(f.name); out.push(`${d.b.length} bina yüklendi: ${f.name}`); } else out.push('Bu tür desteklenmiyor: ' + f.name + ' (.glb, .gltf, .geojson, tileset.json)'); } catch (e) { out.push(f.name + ' açılamadı: ' + hataMetni(e)); } return out;
  }
  async openTiles(url) { const ok = await this.tiles.open(url); return ok ? '3D Tiles açıldı' : this.tiles.error; }
}
