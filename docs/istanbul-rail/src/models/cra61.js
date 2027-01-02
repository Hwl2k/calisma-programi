// CRA61MCF1 ekleri: gövde modeline dokunmadan üstüne gelen parçalar. Ön camın altındaki kırmızı-lacivert V, araç kodları, Türk bayrağı, çatı kenarı şeridi,
// alüminyum kapı eşiği, sarı uyarı şeritleri, Rotem / CRA61 başlığı ve kabin bölmesindeki yangın tüpü. Çıkartmalar gövdenin gerçek üçgenlerinden kesilir, yüzeye tam oturur.
import { THREE } from '../core/jsmRegistry.js';
import { Geo } from './partsKit.js';
import { canvas, canvasTex } from '../world/pbrTextureAtlas.js';

export const CRA61 = { id: 'CRA61MCF1', width: 2.95, height: 4.05, lead: 20.80, middle: 19.60, floor: 1.15, ceiling: 2.18, door: [.78, 1.92], gangway: [1.56, 2.08], wheel: .86, wheelbase: 2.20, pole: 2.10 };
const RED = '#c81e2b', NAVY = '#1c2e8a', W = 1024, V0 = [-1.05, 1.05, 1.5, 2.12]; // ön bölge: x, y (m)
// atlas bölgeleri (piksel): ön V, ön kod, bayrak, araç kodu 1–2, düz kırmızı, geçit ve kabin başlığı, yan logo
const A = { v: [0, 0, 1024, 302], on: [0, 310, 420, 130], bayrak: [440, 310, 300, 200], kod: [[752, 310, 264, 69], [752, 390, 264, 69]], duz: [10, 470, 60, 60], bas: [0, 660, 1024, 128], logo: [0, 796, 1024, 222] };
const uvOf = (r, a, b) => [(r[0] + a * r[2]) / W, (r[1] + b * r[3]) / W];

/** Türk bayrağı (2:3): ay ve yıldız yasa ölçülerinde. */
function flag(x, X, Y, h) { const w = h * 1.5; x.fillStyle = '#e30a17'; x.fillRect(X, Y, w, h); const c = Y + h / 2; x.fillStyle = '#fff'; x.beginPath(); x.arc(X + h * .5, c, h * .25, 0, 7); x.fill(); x.fillStyle = '#e30a17'; x.beginPath(); x.arc(X + h * .5625, c, h * .2, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = Math.PI + i * Math.PI / 5, r = h * .125 * (i % 2 ? .382 : 1); x[i ? 'lineTo' : 'moveTo'](X + h * (.5625 - .2 + 1 / 3 + .125) + Math.cos(a) * r, c + Math.sin(a) * r); } x.fill(); }
let TEX = null;
export function decalTex() {
  if (TEX) return TEX; const [c, x] = canvas(W, W); x.clearRect(0, 0, W, W); const px = X => (V0[1] - X) / (V0[1] - V0[0]) * A.v[2], py = y => (V0[3] - y) / (V0[3] - V0[2]) * A.v[3]; // önden bakışta sol = +x
  // V: cam çerçevesinin alt kenarını izler; sol kol kırmızı, sağ kol lacivert, uçta sivri buluşur
  const kol = (s, renk, t) => { x.fillStyle = renk; x.beginPath(); x.moveTo(px(s * 1.03), py(2.11)); x.bezierCurveTo(px(s * .93), py(1.93), px(s * .62), py(1.70), px(s * -.10), py(1.655)); x.lineTo(px(s * -.16), py(1.652 - t * .35)); x.bezierCurveTo(px(s * .30), py(1.64 - t), px(s * .80), py(1.74 - t), px(s * 1.05), py(2.075)); x.closePath(); x.fill(); };
  kol(-1, NAVY, .045); kol(1, RED, .062); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#f4f6f8'; x.font = '700 66px Arial, sans-serif'; x.fillText('E 32002', px(0), py(1.86));
  x.font = 'italic 800 104px Arial, sans-serif'; x.fillText('CRA61', A.on[0] + A.on[2] / 2, A.on[1] + A.on[3] / 2 + 6, 400);
  flag(x, A.bayrak[0], A.bayrak[1], A.bayrak[3]); x.textAlign = 'center'; A.kod.forEach((r, i) => { x.fillStyle = '#12161c'; x.fillRect(...r); x.fillStyle = '#f2f5f8'; x.fillRect(r[0] + 4, r[1] + 4, r[2] - 8, r[3] - 8); x.fillStyle = '#11151a'; x.font = '800 44px Arial, sans-serif'; x.fillText('CRA61MCF' + (i + 1), r[0] + r[2] / 2, r[1] + r[3] / 2 + 2, r[2] - 26); });
  x.fillStyle = RED; x.fillRect(A.duz[0] - 8, A.duz[1] - 8, A.duz[2] + 16, A.duz[3] + 16);
  // başlık: sarı Rotem plakası, sigara içilmez, CRA61.
  const baslik = r => { x.save(); x.translate(r[0], r[1]); x.fillStyle = '#eef2f5'; x.fillRect(0, 0, r[2], r[3]); const w = r[2], h = r[3], c = h / 2; x.fillStyle = '#1c5ea8'; x.fillRect(h * .3, h * .08, h * 1.75, h * .84); x.fillStyle = '#f2c400'; x.fillRect(h * .35, h * .13, h * 1.65, h * .74); x.textAlign = 'center'; x.fillStyle = '#12151a'; x.font = `900 ${h * .42}px Arial, sans-serif`; x.fillText('Rotem', h * 1.175, h * .38); x.fillStyle = '#1c5ea8'; x.font = `700 ${h * .2}px Arial, sans-serif`; x.fillText('MFD IN 2013', h * 1.175, h * .71, h * 1.5); x.fillStyle = '#161b22'; x.fillRect(w / 2 - h * .2, c - h * .05, h * .36, h * .1); x.strokeStyle = '#d91e2a'; x.lineWidth = h * .085; x.beginPath(); x.arc(w / 2, c, h * .34, 0, 7); x.moveTo(w / 2 - h * .24, c - h * .24); x.lineTo(w / 2 + h * .24, c + h * .24); x.stroke(); x.textAlign = 'right'; x.fillStyle = '#161b22'; x.font = `800 ${h * .58}px Arial, sans-serif`; x.fillText('CRA61', w - h * .35, c + h * .04); x.restore(); };
  baslik(A.bas);
  // yan logo: üstü kırmızı, altı lacivert
  const l = A.logo, gr = x.createLinearGradient(0, l[1] + 48, 0, l[1] + 182); gr.addColorStop(0, '#d61e2c'); gr.addColorStop(.55, RED); gr.addColorStop(.56, NAVY); gr.addColorStop(1, '#16246d'); x.textAlign = 'left'; x.fillStyle = gr; x.font = 'italic 900 156px Arial, sans-serif'; x.fillText('Marmaray', 14, l[1] + 108, 690); x.fillStyle = NAVY; x.font = '800 58px Arial, sans-serif'; x.fillText('TCDD', 738, l[1] + 84); x.font = '800 34px Arial, sans-serif'; x.fillText('HYUNDAI ROTEM', 738, l[1] + 138, 276);
  TEX = canvasTex(c, { color: true, repeat: false, name: 'cra61-çıkartma' }); TEX.flipY = false; TEX.needsUpdate = true; return TEX;
}

/**
 * Yüzeye giydirme: kaynak ağın, b kutusu içinde kalan ve yönü uyan üçgenlerini kutuya göre keser, 3 mm dışarı alır.
 * axis 'z': ön yüz (düzlem x,y) · 'x': yan yüz (düzlem z,y). b: [a0, a1, y0, y1]; uv(a, y) → [u, v]. Öznitelikler korunur.
 */
export function drape(list, axis, sign, b, uv, { off = .003, no = 0 } = {}) {
  const P = [], N = [], T = [], K = [], ia = axis === 'z' ? 0 : 2, in_ = axis === 'z' ? 2 : 0, H = [v => v[ia] - b[0], v => b[1] - v[ia], v => v[1] - b[2], v => b[3] - v[1]];
  for (const g of list) { if (!g) continue; const p = g.attributes.position, n = g.attributes.normal, r = g.attributes._renk, d = g.attributes._par, I = g.index; for (let t = 0; t < I.count; t += 3) { const q = [0, 1, 2].map(k => I.getX(t + k)); if (d.getX(q[0]) > .5) continue; let L = q.map(i => [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), r.getW(i)]); if (L.some(v => v[3 + in_] * sign < .25)) continue; if (L.every(v => v[in_] * sign < 1)) continue;
    for (const h of H) { const o = []; for (let i = 0; i < L.length; i++) { const a = L[i], e = L[(i + 1) % L.length], ha = h(a), he = h(e); if (ha >= 0) o.push(a); if (ha > 0 && he < 0 || ha < 0 && he > 0) { const k = ha / (ha - he); o.push(a.map((v, j) => v + (e[j] - v) * k)); } } L = o; if (L.length < 3) break; }
    for (let i = 1; i < L.length - 1; i++) for (const v of [L[0], L[i], L[i + 1]]) { const l = Math.hypot(v[3], v[4], v[5]) || 1; P.push(v[0] + v[3] / l * off, v[1] + v[4] / l * off, v[2] + v[5] / l * off); N.push(v[3] / l, v[4] / l, v[5] / l); T.push(...uv(v[ia], v[1])); K.push(v[6]); } } }
  return pack(P, N, T, K, no);
}
function pack(P, N, T, K, no = 0, pbr = [82, 0, 0, 32]) { const n = P.length / 3; if (!n) return null; const g = new THREE.BufferGeometry(), R = new Uint8Array(n * 4).fill(255), B = new Uint8Array(n * 4), Q = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { R[i * 4 + 3] = K ? Math.round(K[i] * 255) : 255; B.set(pbr, i * 4); Q.set([0, 0, 200, no], i * 4); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T), 2)); g.setAttribute('_pbr', new THREE.BufferAttribute(B, 4, true)); g.setAttribute('_par', new THREE.BufferAttribute(Q, 4)); g.setAttribute('_renk', new THREE.BufferAttribute(R, 4, true)); g.setIndex(Array.from({ length: n }, (_, i) => i)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
const join = L => { const P = [], N = [], T = [], K = [], Q = []; for (const g of L) { if (!g) continue; const a = g.attributes; P.push(...a.position.array); N.push(...a.normal.array); T.push(...a.uv.array); for (let i = 0; i < a._renk.count; i++) { K.push(a._renk.getW(i)); Q.push(a._par.getW(i)); } } const g = pack(P, N, T, K); if (g) Q.forEach((v, i) => g.attributes._par.setW(i, v)); return g; };
/** Düz levha: dört köşe, atlas bölgesi. */
const plate = (c, n, r) => { const u = [[0, 1], [1, 1], [1, 0], [0, 0]].map(([a, b]) => uvOf(r, a, b)), P = [], N = [], T = []; for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...c[i]); N.push(...n); T.push(...u[i]); } return pack(P, N, T, null); };

/** g(parça, sınıf): araç modelinin geometrileri; doors: kapı ortaları. Dönen her geometri örneklemeye hazırdır. */
export function craParts(g, doors) {
  const kab = g('kabin', 'dg'), ucD = g('ucDis', 'dg'), gov = g('arac', 'dg'), o = {};
  const on = drape([kab], 'z', -1, V0, (x, y) => uvOf(A.v, (V0[1] - x) / (V0[1] - V0[0]), (V0[3] - y) / (V0[3] - V0[2]))), B = [.60, .98, 3.04, 3.158], kod = drape([kab], 'z', -1, B, (x, y) => uvOf(A.on, (B[1] - x) / (B[1] - B[0]), (B[3] - y) / (B[3] - B[2]))); o.on = join([on, kod]);
  // ilk kapının arkasındaki panel: bayrak ve çerçeveli araç kodu (yalnız kabinli araçta); orta panel: Marmaray logosu (her araçta)
  const pano = (r, z, y, w, h, no = 0) => [1, -1].map(s => { const b = [z - w / 2, z + w / 2, y - h / 2, y + h / 2]; return drape([gov], 'x', s, b, (q, v) => { const a = (q - b[0]) / w; return uvOf(r, s > 0 ? 1 - a : a, (b[3] - v) / h); }, { no }); });
  // bayrak, açık kapı kanatlarının örtmediği aralıktadır
  o.bayrak = join(pano(A.bayrak, -6.1, 1.755, .81, .54)); o.yan = join([0, 1].flatMap(i => pano(A.kod[i], -5.1, 1.755, .99, .2587, i))); o.logo = join(pano(A.logo, 1.95, 1.755, 2.3, .4986));
  const kir = (src, z0, z1) => join([1, -1].map(s => drape([src], 'x', s, [z0, z1, 3.335, 3.395], () => uvOf(A.duz, .5, .5)))); o.cizgi = kir(gov, -8.5, 8.5); o.cizgiUc = kir(ucD, -9.79, -8.5); o.cizgiKabin = kir(kab, -9.2, -8.5);
  // kapı önleri: alüminyum eşik (tırtıllı) ve sarı uyarı şeridi
  const e = new Geo(), y = CRA61.floor; for (const d of doors) for (const s of [1, -1]) { const X = (a, b) => s > 0 ? [a, b] : [-b, -a], bx = (a, b, y0, y1, z) => { const [p, q] = X(a, b); e.box(p, y0, d - z, q, y1, d + z, { skip: '-y' }); }; e.color('#c9ced2'); bx(1.165, 1.285, y, y + .008, .70); e.color('#e6eaec'); for (let i = 0; i < 5; i++) bx(1.172 + i * .023, 1.184 + i * .023, y + .008, y + .0115, .695); e.color('#f2b705'); bx(1.035, 1.145, y, y + .004, .74); e.color('#1b1d1f'); for (let i = -6; i <= 6; i++) { const [p, q] = X(1.05, 1.13); e.box(p, y + .004, d + i * .112 - .012, q, y + .0052, d + i * .112 + .012, { skip: '-y' }); } }
  o.esik = e.build();
  const u = new Geo(); u.color('#f2b705').box(-.76, y, -9.40, .76, y + .006, -9.32, { skip: '-y' }); for (const s of [1, -1]) u.color('#f2b705').box(s * .765 - .012, y + .02, -9.43, s * .765 + .012, y + 1.95, -9.405); o.gecit = u.build(); // geçit eşiği ve kenar şeritleri
  o.baslikGecit = plate([[-.60, 3.155, -9.404], [.60, 3.155, -9.404], [.60, 3.303, -9.3595], [-.60, 3.303, -9.3595]], [0, -.287, .958], A.bas); o.baslik = plate([[-.60, 3.105, -8.535], [.60, 3.105, -8.535], [.60, 3.255, -8.535], [-.60, 3.255, -8.535]], [0, 0, 1], A.bas);
  // kabin bölmesindeki yangın tüpü: askı, kelepçe, tüp, manometre, hortum
  const t = new Geo(), X = -.80, Y = 1.52, Z = -8.43; t.color('#8f979c').box(X - .05, Y + .05, -8.553, X + .05, Y + .56, -8.541).box(X - .085, Y - .012, -8.553, X + .085, Y, Z + .08); t.color('#c3121f').lathe([[.001, 0], [.066, 0], [.076, .014], [.078, .05], [.078, .43], [.068, .485], [.042, .518], [.024, .528], [.024, .55], [.001, .55]], X, Y, Z, 24); t.color('#f4f5f5').lathe([[.0785, .2], [.0785, .33]], X, Y, Z, 24); t.color('#c9a227').rbox(X, Y + .57, Z, .036, .045, .05, .008, 1); t.color('#1d1f21').rbox(X + .05, Y + .605, Z, .15, .014, .025, .005, 1).rbox(X + .04, Y + .645, Z, .15, .012, .022, .005, 1).tube([[X - .03, Y + .57, Z], [X - .09, Y + .55, Z + .01], [X - .108, Y + .44, Z + .015], [X - .104, Y + .2, Z + .015]], .011, 8).cyl([X - .104, Y + .2, Z + .015], [X - .102, Y + .1, Z + .013], .011, .022, 10); t.color('#e8eaea').cyl([X, Y + .57, Z + .025], [X, Y + .57, Z + .042], .02, .02, 16); for (const q of [.12, .37]) { const P = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2; P.push([X + Math.cos(a) * .082, Y + q, Z + Math.sin(a) * .082]); } t.color('#6f777c').tube(P, .006, 5); }
  o.tup = t.build(); const l = new Geo(); l.quad([X - .15, 2.30, -8.545], [X + .15, 2.30, -8.545], [X + .15, 2.60, -8.545], [X - .15, 2.60, -8.545], [0, 0, 1, 1], [0, 0, 1]); o.tupLevha = l.build(); return o;
}
/** Parçanın siyaha boyanmış eşi (pantograf kolları); tamponların gerisi paylaşılır. */
export function blackened(g) { const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); const a = g.attributes._renk.clone(); for (let i = 0; i < a.count; i++) { const l = (a.getX(i) + a.getY(i) + a.getZ(i)) / 3, v = .09 + l * .12; a.setXYZ(i, v, v, v * 1.04); } o.setAttribute('_renk', a); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox; return o; }
/** Boji: aks aralığı kadar boyuna uzatılmış eş. */
export function stretched(g, k) { const o = new THREE.BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(g.index); const p = g.attributes.position.clone(); for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * k); o.setAttribute('position', p); o.computeBoundingSphere(); o.computeBoundingBox(); return o; }
/** Parçanın rengini verilen sRGB renge çeker, üstündeki açık-koyu farkını korur. */
export function recolored(g, hex) { const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); const a = g.attributes._renk.clone(), L = i => (a.getX(i) + a.getY(i) + a.getZ(i)) / 3, c = new THREE.Color(hex); let m = 0; for (let i = 0; i < a.count; i++) m += L(i) / a.count; for (let i = 0; i < a.count; i++) { const k = L(i) / m; a.setXYZ(i, ...[c.r, c.g, c.b].map(v => Math.min(1, Math.sqrt(v) * k))); } o.setAttribute('_renk', a); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox; return o; }
/** Kutunun içine düşen üçgenleri çıkarır (yerine yenisi gelen çıkartma). */
export function without(g, in_) { const o = new THREE.BufferGeometry(), P = g.attributes.position, I = g.index, ix = []; for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); for (let t = 0; t < I.count; t += 3) { const q = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (!q.every(i => in_(P.getX(i), P.getY(i), P.getZ(i)))) ix.push(...q); } o.setIndex(ix); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox; return o; }
