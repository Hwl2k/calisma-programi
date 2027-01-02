// .glb çıktısı: tek hatlı, uç uca dizilebilen parça. Her grup adlı bir düğüm, her malzeme tek örgüdür.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { kur, pisir, TUR } from './hat.js';

export async function glb(tur, M) {
  const L = TUR[tur].aralik * 10, { kok, K } = kur(tur, M, { L, izler: [0], donguSel: true, cevre: false, sik: .05 }), S = new THREE.Group(); S.name = `ray-${tur}-${Math.round(L * 1000)}mm`;
  for (const [ad, G] of Object.entries(K)) {
    const o = new THREE.Group(); o.name = ad; const mal = new Map();
    for (const m of G.children) { const tas = m.material === M.tas; let g; if (m.isInstancedMesh) g = pisir(m, tas); else { const im = new THREE.InstancedMesh(m.geometry, m.material, 1); im.setMatrixAt(0, new THREE.Matrix4()); g = pisir(im); } (mal.get(m.material) || mal.set(m.material, []).get(m.material)).push(tas ? mergeVertices(g, 1e-5) : g); }
    for (const [m, L2] of mal) { const e = new THREE.Mesh(m === M.tas ? mergeGeometries(L2) : mergeVertices(mergeGeometries(L2), 1e-5), m === M.tas ? new THREE.MeshStandardMaterial({ name: 'kırma taş', vertexColors: true, roughness: .92, flatShading: true }) : m); e.name = (ad + '-' + m.name).replace(/[()]/g, '').replace(/ /g, '-'); o.add(e); }
    if (o.children.length) S.add(o);
  }
  kok.traverse(o => o.isInstancedMesh && o.dispose());
  S.userData = { birim: 'metre', boy: L, hatAcikligi: 1.435, not: 'Z ekseninde boyu kadar kaydırıp art arda dizin. y = 0 travers üstüdür.' };
  return new Blob([await new GLTFExporter().parseAsync(S, { binary: true, maxTextureSize: 1024 })], { type: 'model/gltf-binary' });
}

/** Tek dosyalık, sıkıştırmasız .zip: sayfa yalnız belirli uzantıları kaydedebildiğinde kullanılır. */
async function zip(blob, name) {
  const d = new Uint8Array(await blob.arrayBuffer()), n = new TextEncoder().encode(name), T = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; T[i] = c >>> 0; } let c = ~0; for (let i = 0; i < d.length; i++) c = T[(c ^ d[i]) & 255] ^ c >>> 8; c = ~c >>> 0;
  const ortak = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, c, true); v.setUint32(o + 14, d.length, true); v.setUint32(o + 18, d.length, true); v.setUint16(o + 22, n.length, true); };
  const A = new DataView(new ArrayBuffer(30)), B = new DataView(new ArrayBuffer(46)), E = new DataView(new ArrayBuffer(22)); A.setUint32(0, 0x04034b50, true); ortak(A, 4); B.setUint32(0, 0x02014b50, true); B.setUint16(4, 20, true); ortak(B, 6); E.setUint32(0, 0x06054b50, true); E.setUint16(8, 1, true); E.setUint16(10, 1, true); E.setUint32(12, 46 + n.length, true); E.setUint32(16, 30 + n.length + d.length, true); return new Blob([A, n, d, B, n, E], { type: 'application/zip' });
}
/** claude.ai sayfasında izinli kaydetme (.zip içinde), başka yerde olağan indirme. Vazgeçilirse false. */
export async function kaydet(blob, ad) {
  if (window.claude?.use) { const D = await window.claude.use('downloads'); if (!D) throw new Error('Bu görünümde dosya kaydedilemiyor'); try { await D.save({ filename: ad.replace(/glb$/, 'zip'), data: await zip(blob, ad) }); return true; } catch (e) { if (e?.code === 'declined') return false; throw new Error('Dosya kaydedilemedi'); } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = ad; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); return true;
}
