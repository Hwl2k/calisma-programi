// Bina / yol / yeşil alan verisi: gömülü OSM karoları + canlı Overpass ya da GeoJSON. Hepsi aynı biçime çevrilir.
// Biçim: { b: [{ o:[[x,z]…], h, c:[r,g,b], kind, seed }], r: [{ k, w, bridge, oneway, p:[[x,z]…] }], g: [{ k, p }] } — dünya metresi, z = −kuzey.
import { inflate } from './dem.js';
import { latLonToENU, tileX, tileY } from './enu.js';

let index = null, BASE = ''; let KEEP = 26; const cache = new Map();
export async function loadIndex(base) { BASE = base + 'bina/'; const r = await fetch(BASE + 'dizin.json'); if (!r.ok) throw new Error('Bina dizini okunamadı'); index = await r.json(); return index; }
export const tileIndex = () => index;
/** İşçi çekirdek dizini ana çekirdekten hazır alır; daha az karo saklar (en çok `n`). */
export function setIndex(d, base, n) { index = d; BASE = base + 'bina/'; KEEP = n; }

function parse(u, x0, n0) {
  let i = 0, px = 0, py = 0; const vi = () => { let n = 0, s = 1, b; do { b = u[i++]; n += (b & 127) * s; s *= 128; } while (b > 127); return n; }, zz = () => { const n = vi(); return n & 1 ? -(n + 1) / 2 : n / 2; }, path = n => { const o = new Array(n); for (let k = 0; k < n; k++) { px += zz(); py += zz(); o[k] = [x0 + px / 10, -(n0 + py / 10)]; } return o; };
  const out = { b: [], r: [], g: [] }; for (let n = vi(); n--;) { const m = u[i++], h = u[i++] / 2, c = u[i++] | u[i++] << 8, k = u[i++]; out.b.push({ h, c: [(c >> 11) * 8.2, (c >> 5 & 63) * 4.05, (c & 31) * 8.2], kind: k & 15, seed: k >> 4, o: path(m) }); }
  for (let n = vi(); n--;) { const k = u[i++], w = u[i++] / 10, f = u[i++]; out.r.push({ k, w, bridge: !!(f & 1), oneway: !!(f & 2), p: path(vi()) }); } for (let n = vi(); n--;) { const k = u[i++]; out.g.push({ k, p: path(vi()) }); } return out;
}
/** Gömülü karo ("9500_6150" gibi). Bulunamazsa null. */
export async function loadTile(key) {
  if (!index || !index[key]) return null; if (cache.has(key)) return cache.get(key);
  const job = (async () => { const r = await fetch(BASE + key + '.bin'); if (!r.ok) throw new Error('Karo okunamadı: ' + key); return parse(await inflate(await r.arrayBuffer()), index[key][0], index[key][1]); })(); cache.set(key, job); if (cache.size > KEEP) cache.delete(cache.keys().next().value); try { return await job; } catch (e) { cache.delete(key); throw e; }
}
export const keyAt = (lat, lon) => Math.floor(tileX(lon)) + '_' + Math.floor(tileY(lat));

const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
export const ringArea = o => { let a = 0; for (let i = 0, j = o.length - 1; i < o.length; j = i++) a += (o[j][0] - o[i][0]) * (o[j][1] + o[i][1]); return a / 2; };
/** OSM etiketlerinden yükseklik ve tür; etiket yoksa taban alanına göre yedek değer. */
export function fromTags(t, ring) {
  const A = Math.abs(ringArea(ring)), x = ring[0][0], z = ring[0][1], q = hash(x, z), lv = num(t['building:levels']), type = t.building || t['building:part'] || 'yes';
  const h = num(t.height) || (lv ? lv * 3.05 + .9 : 0) || (A < 60 ? 3.7 : A < 130 ? 6.8 : A > 1600 ? 9.5 : 6.8 + Math.floor(q * 4) * 3.05);
  const kind = /industrial|warehouse|hangar|garage/.test(type) ? 4 : /retail|commercial|office|mall/.test(type) || t.shop || t.office ? 3 : /mosque/.test(type) || t.amenity === 'place_of_worship' ? 2 : A < 220 ? 1 : 0; return { h, kind, seed: Math.floor(q * 16), c: q < .5 ? [168, 98, 72] : [176, 170, 160] };
}
const ROAD = { motorway: [0, 14], trunk: [1, 11], primary: [2, 9.5], secondary: [3, 8.5], tertiary: [4, 7.5], residential: [5, 6], unclassified: [5, 6], living_street: [5, 5], service: [6, 4] };
function clean(o) { if (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < .05) o = o.slice(0, -1); return o.filter((p, i) => { const q = o[(i + 1) % o.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > .12; }); }
function feature(out, t, pts, closed) {
  if (closed && (t.building || t['building:part'])) { let o = clean(pts); if (o.length < 3 || o.length > 400) return; const A = ringArea(o); if (Math.abs(A) < 8) return; if (A < 0) o = o.reverse(); out.b.push({ o, ...fromTags(t, o) }); }
  else if (t.highway) { const k = ROAD[String(t.highway).replace('_link', '')]; if (k && t.tunnel !== 'yes' && pts.length > 1) out.r.push({ k: k[0], w: num(t.width) || k[1], bridge: t.bridge === 'yes', oneway: t.oneway === 'yes', p: pts }); }
  else if (closed && (t.leisure === 'park' || t.landuse === 'grass' || t.landuse === 'forest' || t.natural === 'wood')) out.g.push({ k: t.landuse === 'forest' || t.natural === 'wood' ? 2 : 1, p: pts });
}
/** Overpass `out geom` yanıtı → ortak biçim. */
export function fromOverpass(j) {
  const out = { b: [], r: [], g: [] }; const P = g => g.filter(Boolean).map(q => { const e = latLonToENU(q.lat, q.lon); return [e.x, e.z]; }), closed = p => p.length > 3 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < .5;
  for (const e of j.elements || []) { const t = e.tags || {}; if (e.type === 'way' && e.geometry) { const p = P(e.geometry); feature(out, t, p, closed(p)); } else if (e.type === 'relation' && e.members) { let cur = []; for (const m of e.members) if (m.type === 'way' && m.role !== 'inner' && m.geometry) { const p = P(m.geometry); if (!cur.length) cur = p; else { const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), l = cur[cur.length - 1]; cur = cur.concat(d(l, p[0]) <= d(l, p[p.length - 1]) ? p.slice(1) : p.slice(0, -1).reverse()); } if (closed(cur)) { feature(out, t, cur, true); cur = []; } } } } return out;
}
/** GeoJSON FeatureCollection → ortak biçim (sürükle-bırak için). */
export function fromGeoJSON(j) {
  const out = { b: [], r: [], g: [] }, E = c => c.map(q => { const e = latLonToENU(q[1], q[0]); return [e.x, e.z]; }); for (const f of j.type === 'FeatureCollection' ? j.features : [j]) { const g = f && f.geometry, t = { ...(f && f.properties || {}) }; if (!g) continue; const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : null; if (polys) { if (!t.building && !t.leisure && !t.landuse && !t.natural) t.building = 'yes'; for (const q of polys) feature(out, t, E(q[0]), true); } else if (g.type === 'LineString') feature(out, t, E(g.coordinates), false); else if (g.type === 'MultiLineString') for (const q of g.coordinates) feature(out, t, E(q), false); } return out;
}
