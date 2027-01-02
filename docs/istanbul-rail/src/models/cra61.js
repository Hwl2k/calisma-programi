// CRA61MCF1 ekleri: gövde modeline dokunmadan üstüne gelen parçalar. Ön camın altındaki kırmızı-lacivert V, araç kodları, Türk bayrağı, çatı kenarı şeridi,
// alüminyum kapı eşiği, sarı uyarı şeritleri, Rotem / CRA61 başlığı ve kabin bölmesindeki yangın tüpü. Çıkartmalar gövdenin gerçek üçgenlerinden kesilir, yüzeye tam oturur.
import { THREE } from '../core/jsmRegistry.js';
import { Geo } from './partsKit.js';
import { canvas, canvasTex } from '../world/pbrTextureAtlas.js';

export const CRA61 = { id: 'CRA61MCF1', width: 2.95, height: 4.05, lead: 20.80, middle: 19.60, floor: 1.15, ceiling: 2.18, door: [.78, 1.92], gangway: [1.56, 2.08], wheel: .86, wheelbase: 2.20, pole: 2.10 };
const RED = '#c81e2b', NAVY = '#1c2e8a', W = 1024, V0 = [-1.05, 1.05, 1.5, 2.12]; // ön bölge: x, y (m)
// atlas bölgeleri (piksel): ön V, ön kod, yan kod 1–2 + bayrak, düz kırmızı, başlık
const A = { v: [0, 0, 1024, 302], on: [0, 310, 420, 130], yan: [[440, 310, 280, 330], [730, 310, 280, 330]], duz: [10, 470, 60, 60], bas: [0, 660, 1024, 128] };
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
  A.yan.forEach((r, i) => { flag(x, r[0] + 20, r[1] + 8, 160); x.fillStyle = NAVY; x.font = '800 50px Arial, sans-serif'; x.fillText('CRA61MCF' + (i + 1), r[0] + r[2] / 2, r[1] + 215, 232); x.fillStyle = '#3a4046'; x.font = '600 27px Arial, sans-serif'; x.fillText('TCDD Taşımacılık', r[0] + r[2] / 2, r[1] + 262, 214); });
  x.fillStyle = RED; x.fillRect(A.duz[0] - 8, A.duz[1] - 8, A.duz[2] + 16, A.duz[3] + 16); const b = A.bas; x.fillStyle = '#14181d'; x.fillRect(...b); x.fillStyle = RED; x.fillRect(b[0], b[1] + b[3] - 12, b[2], 12); x.fillStyle = '#f4f6f8'; x.textAlign = 'left'; x.font = '800 74px Arial, sans-serif'; x.fillText('ROTEM', 60, b[1] + 60); x.textAlign = 'right'; x.font = '700 70px Arial, sans-serif'; x.fillText('CRA61MCF1', 964, b[1] + 60);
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
  const kab = g('kabin', 'dg'), ucD = g('ucDis', 'dg'), gov = g('arac', 'dg'), o = {}, seri = (a, b) => [a - b[0], b[1] - b[0]];
  const on = drape([kab], 'z', -1, V0, (x, y) => uvOf(A.v, (V0[1] - x) / (V0[1] - V0[0]), (V0[3] - y) / (V0[3] - V0[2]))), B = [.60, .98, 3.04, 3.158], kod = drape([kab], 'z', -1, B, (x, y) => uvOf(A.on, (B[1] - x) / (B[1] - B[0]), (B[3] - y) / (B[3] - B[2]))); o.on = join([on, kod]);
  const S = [-9.09, -8.55, 2.20, 2.836], yan = []; for (const s of [1, -1]) for (const i of [0, 1]) yan.push(drape([kab], 'x', s, S, (z, y) => { const a = (z - S[0]) / (S[1] - S[0]); return uvOf(A.yan[i], s > 0 ? 1 - a : a, (S[3] - y) / (S[3] - S[2])); }, { no: i })); o.yan = join(yan);
  const kir = (src, z0, z1) => join([1, -1].map(s => drape([src], 'x', s, [z0, z1, 3.335, 3.395], () => uvOf(A.duz, .5, .5)))); o.cizgi = kir(gov, -8.5, 8.5); o.cizgiUc = kir(ucD, -9.79, -8.5); o.cizgiKabin = kir(kab, -9.2, -8.5); void seri;
  // kapı önleri: alüminyum eşik (tırtıllı) ve sarı uyarı şeridi
  const e = new Geo(), y = CRA61.floor; for (const d of doors) for (const s of [1, -1]) { const X = (a, b) => s > 0 ? [a, b] : [-b, -a], bx = (a, b, y0, y1, z) => { const [p, q] = X(a, b); e.box(p, y0, d - z, q, y1, d + z, { skip: '-y' }); }; e.color('#c9ced2'); bx(1.165, 1.285, y, y + .008, .70); e.color('#e6eaec'); for (let i = 0; i < 5; i++) bx(1.172 + i * .023, 1.184 + i * .023, y + .008, y + .0115, .695); e.color('#f2b705'); bx(1.035, 1.145, y, y + .004, .74); e.color('#1b1d1f'); for (let i = -6; i <= 6; i++) { const [p, q] = X(1.05, 1.13); e.box(p, y + .004, d + i * .112 - .012, q, y + .0052, d + i * .112 + .012, { skip: '-y' }); } }
  o.esik = e.build();
  const u = new Geo(); u.color('#f2b705').box(-.76, y, -9.40, .76, y + .006, -9.32, { skip: '-y' }); for (const s of [1, -1]) u.color('#f2b705').box(s * .765 - .012, y + .02, -9.43, s * .765 + .012, y + 1.95, -9.405); o.gecit = u.build(); // geçit eşiği ve kenar şeritleri
  o.baslikGecit = plate([[-.55, 3.238, -9.395], [.55, 3.238, -9.395], [.55, 3.318, -9.395], [-.55, 3.318, -9.395]], [0, 0, 1], A.bas); o.baslik = plate([[-.60, 3.105, -8.535], [.60, 3.105, -8.535], [.60, 3.255, -8.535], [-.60, 3.255, -8.535]], [0, 0, 1], A.bas);
  // kabin bölmesindeki yangın tüpü: askı, kelepçe, tüp, manometre, hortum
  const t = new Geo(), X = -.80, Y = 1.52, Z = -8.43; t.color('#8f979c').box(X - .05, Y + .05, -8.553, X + .05, Y + .56, -8.541).box(X - .085, Y - .012, -8.553, X + .085, Y, Z + .08); t.color('#c3121f').lathe([[.001, 0], [.066, 0], [.076, .014], [.078, .05], [.078, .43], [.068, .485], [.042, .518], [.024, .528], [.024, .55], [.001, .55]], X, Y, Z, 24); t.color('#f4f5f5').lathe([[.0785, .2], [.0785, .33]], X, Y, Z, 24); t.color('#c9a227').rbox(X, Y + .57, Z, .036, .045, .05, .008, 1); t.color('#1d1f21').rbox(X + .05, Y + .605, Z, .15, .014, .025, .005, 1).rbox(X + .04, Y + .645, Z, .15, .012, .022, .005, 1).tube([[X - .03, Y + .57, Z], [X - .09, Y + .55, Z + .01], [X - .108, Y + .44, Z + .015], [X - .104, Y + .2, Z + .015]], .011, 8).cyl([X - .104, Y + .2, Z + .015], [X - .102, Y + .1, Z + .013], .011, .022, 10); t.color('#e8eaea').cyl([X, Y + .57, Z + .025], [X, Y + .57, Z + .042], .02, .02, 16); for (const q of [.12, .37]) { const P = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2; P.push([X + Math.cos(a) * .082, Y + q, Z + Math.sin(a) * .082]); } t.color('#6f777c').tube(P, .006, 5); }
  o.tup = t.build(); const l = new Geo(); l.quad([X - .15, 2.30, -8.545], [X + .15, 2.30, -8.545], [X + .15, 2.60, -8.545], [X - .15, 2.60, -8.545], [0, 0, 1, 1], [0, 0, 1]); o.tupLevha = l.build(); return o;
}
/** Parçanın siyaha boyanmış eşi (pantograf kolları); tamponların gerisi paylaşılır. */
export function blackened(g) { const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); const a = g.attributes._renk.clone(); for (let i = 0; i < a.count; i++) { const l = (a.getX(i) + a.getY(i) + a.getZ(i)) / 3, v = .09 + l * .12; a.setXYZ(i, v, v, v * 1.04); } o.setAttribute('_renk', a); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox; return o; }
/** Boji: aks aralığı kadar boyuna uzatılmış eş. */
export function stretched(g, k) { const o = new THREE.BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(g.index); const p = g.attributes.position.clone(); for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * k); o.setAttribute('position', p); o.computeBoundingSphere(); o.computeBoundingBox(); return o; }
