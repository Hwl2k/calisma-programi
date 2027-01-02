// Hattın parçaları: ray kesitleri, B70 beton ve ahşap travers, bağlantı elemanları, taş biçimleri, bitkiler, direk.
import * as THREE from 'three';
import { rng, mix, ss, loft, kutu, silindir, boru, cubuk, kutuUV, tam, birles, crease, soup, noise } from './temel.js';

/** Yarım ray kesiti (x ≥ 0), milimetre: tabandan mantara. Yaylar noktalara açılmıştır. */
const YARIM = {
  // 60E1: yükseklik 172, taban 150, mantar 72, gövde 16,5
  '60E1': [[0, 0], [73.5, 0], [75, 1.5], [75, 9.6], [73.6, 11.5], [56, 12.9], [38, 14.9], [28, 18], [19, 21.6], [13.2, 26.2], [10.2, 32.5], [8.9, 42], [8.3, 58], [8.25, 78], [8.6, 96], [9.6, 110], [11.6, 117.5], [15, 121.6], [20, 124.2], [34.3, 129.6], [35.9, 131.9], [36, 145], [35.6, 158], [34.4, 162.6], [31.6, 166.5], [27.4, 169.1], [22, 170.5], [14, 171.5], [7, 171.9], [0, 172]],
  // 136RE: yükseklik 185,7, taban 152,4, mantar 74,6, gövde 17,5
  '136RE': [[0, 0], [74.6, 0], [76.2, 1.6], [76.2, 9.4], [74.4, 11.6], [55, 15.4], [36, 20.2], [24, 24.2], [16, 29.6], [12, 37], [10, 47], [8.9, 66], [8.75, 88], [9.2, 108], [10.8, 122], [13.6, 130.5], [18, 134.6], [26, 137.3], [35.6, 139.9], [37.2, 142], [37.3, 156], [36.9, 171.6], [35.6, 176.2], [32.8, 180], [28.4, 182.7], [22, 184.2], [14, 185.2], [7, 185.6], [0, 185.7]],
};
export function rayKesiti(ad) { const h = YARIM[ad].map(([x, y]) => [x / 1000, y / 1000]), sol = h.slice(1, -1).reverse().map(([x, y]) => [-x, y]); return [...h, ...sol]; }

/** B70 tipi beton travers: boy 2600, taban 300, ray oturağı 214, orta 175 mm. y = 0 ray oturağıdır. */
export function betonTravers() {
  const yarim = [[0, .175, .077, .112], [.18, .1755, .077, .113], [.34, .18, .08, .128], [.47, .196, .084, .146], [.56, .221, .086, .15], [.6, .233, .087, .15], [.612, .233, .087, .15], [.6205, .214, .089, .15], [.66, .214, .089, .15], [.7, .214, .089, .15], [.807, .214, .089, .15], [.85, .214, .089, .15], [.8865, .214, .089, .15], [.895, .233, .087, .15], [.91, .234, .087, .15], [.97, .23, .087, .15], [1.1, .217, .086, .15], [1.24, .203, .085, .149], [1.285, .197, .082, .146], [1.3, .186, .074, .138]];
  const kes = (h, t, b) => [[-b + .006, 0], [-b, .008], [-mix(b, t, .5) - .004, h * .52], [-t - .007, h - .013], [-t + .006, h], [t - .006, h], [t + .007, h - .013], [mix(b, t, .5) + .004, h * .52], [b, .008], [b - .006, 0]];
  const ist = [...yarim.slice(1).reverse().map(([x, ...k]) => [-x, kes(...k)]), ...yarim.map(([x, ...k]) => [x, kes(...k)])];
  const g = tam(kutuUV(loft(ist, .42), .9)), P = g.attributes.position, C = g.attributes.color;
  for (let i = 0; i < P.count; i++) { const d = Math.abs(Math.abs(P.getX(i)) - .757), y = P.getY(i), k = .36 * Math.exp(-((d / .17) ** 2)), t = mix(.62, 1, ss(.06, .19, y)); C.setXYZ(i, t * mix(1, .8, k), t * mix(1, .58, k), t * mix(1, .42, k)); }
  const L = [g]; for (const e of [-1, 1]) for (const y of [.055, .135]) for (const z of [-.045, .045]) { const d = new THREE.CircleGeometry(.009, 10); d.rotateY(e * Math.PI / 2).translate(e * 1.3005, y, z); L.push(tam(d, [.16, .12, .1])); } // öngerme çeliği uçları
  return birles(L).translate(0, -.214, 0);
}
/** Ahşap travers (7" x 9" x 8'6"): 178 x 229 x 2591 mm; köşeler aşınmış, uçlar çatlak. y = 0 üst yüz. */
export function ahsapTravers(seed) {
  const r = rng(seed), n = 27, n1 = noise(seed, 5, 2, 3), ist = [], kayma = r() * 9; const H = .178, B = .1145;
  for (let i = 0; i < n; i++) { const t = i / (n - 1), x = mix(-1.2955, 1.2955, t), e = Math.min(t, 1 - t) < .01 ? .006 : 0, j = (k) => (n1(t * .97, k / 11) - .5) * .014, p = .011 + .006 * r(); ist.push([x, [[-B + e, -H], [-B + j(1) * .5 + e, -p * 1.2], [-B + p + e, j(2) * .5 - e], [-.035, j(3) * .55 - e], [.035, j(4) * .55 - e], [B - p - e, j(5) * .5 - e], [B + j(6) * .5 - e, -p * 1.2], [B - e, -H]]]); }
  const g = tam(loft(ist, .7)), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, k0 = .86 + .24 * r();
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (Math.abs(N.getX(i)) > .7) U.setXY(i, y * .35 + kayma, z * .9 + kayma); else U.setXY(i, x / 2.6 + kayma, (Math.abs(N.getY(i)) > .6 ? z : y + .3) * 1.25 + kayma * 1.7); const d = Math.abs(Math.abs(x) - .76), k = .45 * Math.exp(-((d / .2) ** 2)), t = k0 * mix(.55, 1, ss(-.1, -.01, y)); C.setXYZ(i, t * mix(1, .8, k), t * mix(1, .62, k), t * mix(1, .5, k)); }
  return g;
}

/** W14 bağlantısının bir yanı: ray +x yönündedir, y = 0 ray oturağı, merkez tirfon ekseni. */
export function w14() {
  const yay = (() => { const y = [[-.005, .0265, .0225], [-.022, .026, .0245], [-.0335, .0265, .034], [-.031, .0265, .0465], [-.018, .028, .054], [.002, .034, .0565], [.022, .0375, .0565], [.038, .034, .054], [.0475, .0295, .046], [.0485, .0282, .034]], on = [[.0115, .0285, .0205], [.0265, .0325, .0165], [.0345, .0345, 0]], sag = [...on.slice().reverse(), ...y], P = [...sag.slice(1).reverse().map(([a, b, c]) => [a, b, -c]), ...sag]; const t = boru(P, .0066, 74, 8), L = [t]; for (const q of [P[0], P[P.length - 1]]) L.push(new THREE.SphereGeometry(.0066, 8, 6).translate(...q)); return birles(L.map(g => tam(g))); })();
  kutuUV(yay, 6);
  const plaka = birles([kutu(.0575, .0135, .116, .003), kutu(.014, .0215, .116, .004).translate(-.0215, 0, 0), kutu(.012, .018, .03, .003).translate(.0225, 0, .043), kutu(.012, .018, .03, .003).translate(.0225, 0, -.043)].map(g => tam(kutuUV(g, 6))));
  const altig = crease(new THREE.CylinderGeometry(.0195, .0205, .024, 6).toNonIndexed(), .5), vida = birles([silindir(.0115, .0115, .03, 12, .008), silindir(.0245, .0235, .0045, 20, .0335), altig.translate(0, .05, 0), silindir(.0125, .0095, .005, 12, .062)].map(g => tam(kutuUV(g.index ? g.toNonIndexed() : g, 6))));
  return { yay, plaka, vida };
}
export const pad = (w, d, h) => kutuUV(kutu(w, h, d, .001), 6);

/** Bağlama plakası (356 x 197 mm) ve kare başlı ray çivileri; merkez ray ekseni, y = 0 travers üstü. */
export function plaka136() {
  const g = [kutu(.356, .016, .197, .003).translate(.008, 0, 0), kutu(.02, .0285, .197, .005).translate(.0885, 0, 0), kutu(.02, .0285, .197, .005).translate(-.0885, 0, 0)];
  return birles(g.map(q => tam(kutuUV(q, 5))));
}
export function civi() { const b = kutu(.033, .0105, .031, .0042).translate(-.0055, .028, 0), s = kutu(.0165, .032, .0165, .001); return birles([b, s].map(q => tam(kutuUV(q, 8)))); } // başı -x yönünde, ray tabanının üstüne taşar
/** Cebire: ray ekinin bir yanındaki altı delikli bağlama lamı; +x dışa bakar. */
export function cebire() {
  const k = [[.0105, .03], [.05, .0195], [.053, .024], [.03, .037], [.0245, .05], [.0245, .11], [.033, .131], [.0285, .1345], [.0115, .1285], [.0105, .11]], ist = [-.457, .457].map(x => [x, k.slice().reverse()]), g = loft(ist, .5).rotateY(-Math.PI / 2); // boyu z'ye döner
  const P = g.attributes.position; let sx = 0; for (let i = 0; i < P.count; i++) sx += P.getX(i); if (sx < 0) { g.rotateY(Math.PI); } const L = [tam(kutuUV(g, 4))];
  [-.38, -.241, -.09, .09, .241, .38].forEach((z, i) => { const so = i % 2, h = crease(new THREE.CylinderGeometry(so ? .021 : .0235, so ? .021 : .0235, so ? .024 : .016, so ? 4 : 6).toNonIndexed(), .5), w = silindir(.027, .027, .004, 16); for (const q of [h.translate(0, so ? .016 : .012, 0), w]) { q.rotateZ(-Math.PI / 2).translate(.0245, .08, z); L.push(tam(kutuUV(q.index ? q.toNonIndexed() : q, 8))); } const c = silindir(.0125, .0125, .03, 10).rotateZ(-Math.PI / 2).translate(.03, .08, z); L.push(tam(kutuUV(c.toNonIndexed(), 8))); });
  return birles(L);
}

/** Kırma taş biçimi: rastgele kırık düzlemlerin arasında kalan çok yüzlü. Yarıçapı yaklaşık 1. */
export function tasBicimi(seed, n = 14) {
  const r = rng(seed), D = [], V = THREE.Vector3;
  for (let t = 0; D.length < n && t < 400; t++) { const z = 2 * r() - 1, a = r() * 6.2832, q = Math.sqrt(1 - z * z), d = new V(q * Math.cos(a), z, q * Math.sin(a)); if (D.every(e => e.n.dot(d) < .78)) D.push({ n: d, d: .66 + .3 * r() }); }
  for (const a of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) D.push({ n: new V(...a), d: 1.12 });
  const F = D.map(() => []), m = new THREE.Matrix3();
  for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) for (let k = j + 1; k < D.length; k++) { const a = D[i], b = D[j], c = D[k]; m.set(...a.n.toArray(), ...b.n.toArray(), ...c.n.toArray()); if (Math.abs(m.determinant()) < 1e-4) continue; const p = new V(a.d, b.d, c.d).applyMatrix3(m.invert()); if (D.every(e => e.n.dot(p) < e.d + 1e-6)) for (const q of [i, j, k]) F[q].push(p); }
  const pos = []; F.forEach((L, i) => { if (L.length < 3) return; const c = L.reduce((a, p) => a.add(p), new V()).multiplyScalar(1 / L.length), N = D[i].n, X = L[0].clone().sub(c).normalize(), Y = N.clone().cross(X), ang = (p) => Math.atan2(p.clone().sub(c).dot(Y), p.clone().sub(c).dot(X)); L.sort((a, b) => ang(a) - ang(b)); for (let k = 1; k < L.length - 1; k++) for (const p of [L[0], L[k], L[k + 1]]) pos.push(p.x, p.y, p.z); });
  const g = soup(pos); g.computeVertexNormals(); return g;
}

/** Ot öbeği: eğilen yapraklar, dipte koyu uçta açık. */
export function ot(seed, dip, uc, n = 9) {
  const r = rng(seed), pos = [], col = [], A = new THREE.Color(dip), B = new THREE.Color(uc), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const a = r() * 6.283, h = .45 + .55 * r(), e = .15 + .5 * r(), w = .016 + .014 * r(), x0 = (r() - .5) * .28, z0 = (r() - .5) * .28, px = -Math.sin(a) * w, pz = Math.cos(a) * w, K = 3, pt = (t) => [x0 + Math.cos(a) * e * t * t * h, h * t * (1 - .22 * e * t), z0 + Math.sin(a) * e * t * t * h, 1 - t ** 1.6]; for (let k = 0; k < K; k++) { const P = pt(k / K), Q = pt((k + 1) / K), T = [[P, 1], [P, -1], [Q, 1], [Q, 1], [P, -1], [Q, -1]].slice(0, k === K - 1 ? 3 : 6); for (const [p, s] of T) { pos.push(p[0] + px * s * p[3], p[1], p[2] + pz * s * p[3]); c.copy(A).lerp(B, p[1]); col.push(c.r, c.g, c.b); } } }
  return yukariNormal(pos, col);
}
/** Atkuyruğu: dik sap ve halka halka ince dallar (ilk fotoğraftaki açık yeşil bitki). */
export function atkuyrugu(seed) {
  const r = rng(seed), pos = [], col = [], c = new THREE.Color(), A = new THREE.Color('#4f8030'), B = new THREE.Color('#b9dd6a'); const ucg = (a, b, d, t) => { pos.push(...a, ...b, ...d); c.copy(A).lerp(B, t); for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b); };
  ucg([-.008, 0, 0], [.008, 0, 0], [0, 1, 0], .2); ucg([0, 0, -.008], [0, 0, .008], [0, 1, 0], .2);
  for (let k = 1; k < 9; k++) { const y = .12 + k * .1, R = .3 * (1 - .085 * k), o = r() * 6; for (let i = 0; i < 9; i++) { const a = o + i * .698, x = Math.cos(a), z = Math.sin(a), w = .011; ucg([-z * w, y, x * w], [z * w, y, -x * w], [x * R, y + .05 + .05 * r(), z * R], .35 + .08 * k * r()); } } return yukariNormal(pos, col);
}
function yukariNormal(pos, col) { const g = soup(pos), n = pos.length / 3, N = new Float32Array(pos.length); for (let i = 0; i < n; i++) { const x = pos[i * 3] * .9, z = pos[i * 3 + 2] * .9, l = Math.hypot(x, 1, z); N.set([x / l, 1 / l, z / l], i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; }

/** Elektrifikasyon direği: beton gövde, konsol, izolatörler. yon: hatta doğru (+1 / -1). Yükseklik ray üstüne göre. */
export function direk(yon, mesafe, yRay) {
  const X = (x) => x * yon, t = mesafe, c = [silindir(.155, .105, 7.9, 20, -.95)], g = [], s = [];
  const tel = yRay + 5.3, tas = yRay + 6.5, iz = (a, b) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); for (let i = 0; i < 6; i++) s.push(new THREE.CylinderGeometry(.05, .062, .022, 14).applyQuaternion(q).translate(...A.clone().addScaledVector(d, (i + .5) / 6).toArray())); s.push(cubuk(a, b, .028)); void L; };
  iz([X(.16), yRay + 5.55, 0], [X(.5), yRay + 5.62, 0]); iz([X(.15), yRay + 6.75, 0], [X(.5), yRay + 6.72, 0]);
  g.push(cubuk([X(.5), yRay + 5.62, 0], [X(t), tas, 0], .03), cubuk([X(.5), yRay + 6.72, 0], [X(t + .05), tas + .04, 0], .022), cubuk([X(.9), yRay + 5.74, 0], [X(t + .5), yRay + 5.66, 0], .02), cubuk([X(t + .45), yRay + 5.66, 0], [X(t), tel + .02, 0], .012)); for (const y of [5.55, 6.75]) g.push(new THREE.CylinderGeometry(.145, .145, .09, 20).translate(0, yRay + y, 0));
  return { govde: kutuUV(birles(c.map(q => tam(q))), .9), metal: kutuUV(birles(g.map(q => tam(q))), 3), izolator: birles(s.map(q => tam(q))), tel, tas };
}
