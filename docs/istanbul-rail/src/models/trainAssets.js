// Tren parçaları: eski Peron 34 motorunun modelleri (modeller/*.glb). GLTFLoader + Meshopt ile açılır, parça adı → sınıf → geometri sözlüğü olur.
// Sınıf harfleri: ilk harf ortam (d dış, v vagon, k kabin), ikinci harf yüzey (g genel, a levha atlası, l LED, e ekran, c cam, f far).
import { hataMetni } from '../core/util.js';
import { THREE, gltfLoader } from '../core/jsmRegistry.js';
import { canvas, canvasTex } from '../world/pbrTextureAtlas.js';

const BASE = new URL('../../modeller/', import.meta.url), FILES = { MR: 'e32000.glb', M4: 'm4.glb', ortak: 'ortak.glb' };
export const ASSET = {}; const IMG = new Map();
const bytes = async f => { const r = await fetch(new URL(f, BASE)); if (!r.ok) throw new Error('Tren modeli okunamadı: ' + f); return r.arrayBuffer(); };
/** Boyalı burun ve levha atlası tuvale alınır; güzergâh şeridi gibi bölgeler sonradan yeniden çizilebilir. */
export async function atlas(name, { limit = 2048 } = {}) {
  if (IMG.has(name)) return IMG.get(name); const bmp = await createImageBitmap(new Blob([await bytes(name + '.webp')], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), w = Math.min(limit, bmp.width), [c, x] = canvas(w, w); x.drawImage(bmp, 0, 0, w, w); bmp.close && bmp.close();
  const t = canvasTex(c, { color: true, repeat: false, name }); t.flipY = false; t.needsUpdate = true; const e = { tex: t, c, x, w }; IMG.set(name, e); return e;
}
/** Yüklenmiş atlas (yoksa null). */
export const atlasNow = name => IMG.get(name) || null;
/** Kapı ortalarının ve koltukların araç içindeki yeri (m); kapı düzeni model dosyasından gelir. */
const DOORS = [-7.8, -2.6, 2.6, 7.8];
export const doorsOf = id => (ASSET[id] && ASSET[id].meta.kapilar) || DOORS;
/** Açılan kanadın yolu (m): gölgelendirici 64 cm'ye göre ölçekler. */
/** Salon ortasındaki direklerin yeri (m). */
export const polesOf = id => (ASSET[id] && ASSET[id].meta.direk) || [];
export const leafTravel = id => (ASSET[id] && ASSET[id].meta.kanat) || .64;
export function seatsOf(id) { // [x yönü, z]
  const o = []; for (const q of [1, -1]) { if (id === 'MR') { for (const c of [-5.85, -1.95, 1.95, 5.85]) for (let i = 0; i < 6; i++) o.push([q, c + (i - 2.5) * .4]); for (const e of [-1, 1]) for (let i = 0; i < 2; i++) o.push([q, e * (8.55 + (i + .5) * .4)]); /* kapılar arası altılı, uçta ikili */ } else { const w = (3.88 - .6) / 6; for (let g = 0; g < 3; g++) for (let i = 0; i < 6; i++) o.push([q, 7.14 - g * 5.2 - .3 - (i + .5) * w]); } } return o;
}
const full = a => { const n = a.count, k = a.itemSize, o = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) o[i * k + j] = a.getComponent(i, j); return o; };
const raw = (a, T) => { const n = a.count, k = a.itemSize, o = new T(n * k), src = a.isInterleavedBufferAttribute ? a.data.array : a.array, st = a.isInterleavedBufferAttribute ? a.data.stride : k, of = a.isInterleavedBufferAttribute ? a.offset : 0; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) o[i * k + j] = src[i * st + of + j]; return o; };
/** Nicemlenmiş öznitelikler metreye çevrilir; boya çeşitleri (_renk, _renk1, _renk2) ayrı tutulur. */
function unpack(mesh) {
  const u = mesh.userData.olcek ? mesh.userData : mesh.parent.userData, A = mesh.geometry.attributes, g = new THREE.BufferGeometry(), P = full(A.position), T = full(A.uv); for (let i = 0; i < P.length; i++) P[i] *= u.olcek; for (let i = 0; i < T.length; i++) T[i] *= u.uv;
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(full(A.normal), 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('_pbr', new THREE.BufferAttribute(raw(A._pbr, Uint8Array), 4, true)); g.setAttribute('_par', new THREE.BufferAttribute(raw(A._par, Uint8Array), 4)); g.setAttribute('_renk', new THREE.BufferAttribute(raw(A._renk, Uint8Array), 4, true));
  g.userData.renk = [0, 1, 2].map(i => A['_renk' + (i || '')] ? (i ? new THREE.BufferAttribute(raw(A['_renk' + i], Uint8Array), 4, true) : g.attributes._renk) : null); g.setIndex(mesh.geometry.index.clone()); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/** Gövde şeritleri: modelin kırmızı ve laciverti, referans görsellerdeki canlı tona çekilir (diğer renkler olduğu gibi kalır). */
const SERIT = [[[27, 42, 129], [38, 36, 178]], [[193, 29, 40], [210, 52, 44]]];
function boya(g) { for (const r of g.userData.renk) { if (!r) continue; const a = r.array; for (let i = 0; i < a.length; i += 4) for (const [e, y] of SERIT) if (Math.abs(a[i] - e[0]) + Math.abs(a[i + 1] - e[1]) + Math.abs(a[i + 2] - e[2]) < 14) { a[i] = y[0]; a[i + 1] = y[1]; a[i + 2] = y[2]; break; } } }
async function one(key, renderer) { const buf = await bytes(FILES[key]), gltf = await new Promise((ok, no) => gltfLoader(renderer).parse(buf, '', ok, e => no(new Error('Tren modeli çözülemedi: ' + hataMetni(e))))), parts = {}; gltf.scene.traverse(o => { if (!o.isMesh) return; const nm = (o.userData.olcek ? o.name : o.parent.name), [p, k] = nm.split('-'); (parts[p] = parts[p] || {})[k] = unpack(o); if (key === 'MR' && k === 'dg') boya(parts[p][k]); }); ASSET[key] = { parts, meta: gltf.parser.json.extras || (gltf.parser.json.asset || {}).extras || {}, bytes: buf.byteLength }; }
/** Bütün tren dosyaları: üç GLB ve boya atlasları. */
export async function loadTrainAssets(renderer) { await Promise.all(Object.keys(FILES).map(k => ASSET[k] ? 0 : one(k, renderer))); await Promise.all(['e32000-levha', 'e32000-burun', 'm4-levha', 'm4-burun-mavi'].map(n => atlas(n))); return ASSET; }
/** Boya çeşidine göre aynı geometrinin renkleri değişmiş kopyası (tamponlar paylaşılır). */
export function tinted(g, i) { if (!i || !g.userData.renk[i]) return g; const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setAttribute('_renk', g.userData.renk[i]); o.setIndex(g.index); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox; o.userData.renk = g.userData.renk; return o; }
/** Birden çok parçayı tek çizime indirir. */
export function fuse(list) { list = list.filter(Boolean); if (list.length < 2) return list[0]; let n = 0, m = 0; for (const g of list) { n += g.attributes.position.count; m += g.index.count; } const o = new THREE.BufferGeometry(), ix = new Uint32Array(m); for (const [k, s, T, z] of [['position', 3, Float32Array], ['normal', 3, Float32Array], ['uv', 2, Float32Array], ['_pbr', 4, Uint8Array, true], ['_par', 4, Uint8Array, false], ['_renk', 4, Uint8Array, true]]) { const a = new T(n * s); let q = 0; for (const g of list) { a.set(g.attributes[k].array, q); q += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(a, s, !!z)); } let a = 0, b = 0; for (const g of list) { const I = g.index.array; for (let i = 0; i < I.length; i++) ix[b + i] = I[i] + a; b += I.length; a += g.attributes.position.count; } o.setIndex(new THREE.BufferAttribute(ix, 1)); o.userData.renk = [o.attributes._renk]; o.computeBoundingSphere(); o.computeBoundingBox(); return o; }
