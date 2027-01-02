// Hattın kurulması: iki çeşit (beton traversli düz hat, ahşap traversli kurp) ve dışa aktarma parçası aynı koddan çıkar.
import * as THREE from 'three';
import { Yol, rng, noise, mix, ss, clamp, cek, tam, birles, poisson, kutuUV, crease, soup, cubuk } from './temel.js';
import * as P from './parca.js';

/** Gerçek ölçüler (m). y = 0 travers üstü: beton traverste ray oturağı, ahşapta travers yüzü. */
export const TUR = {
  beton: { ad: 'Beton traversli', kesit: '60E1', rayTaban: .007, rayBoy: .172, mantar: .072, taban: .15, aralik: .6, travers: { boy: 2.6, en: .3, yuk: .214 }, balast: .3, altBalast: .2, kirb: -.055, tepe: .05, taslar: ['#66676b', '#54565b', '#737275', '#7d7a78', '#5f5859', '#696062', '#85817d', '#4b4d54', '#6e665e'] },
  ahsap: { ad: 'Ahşap traversli', kesit: '136RE', rayTaban: .016, rayBoy: .1857, mantar: .0746, taban: .1524, aralik: .495, travers: { boy: 2.591, en: .229, yuk: .178 }, balast: .3, altBalast: .2, kirb: -.022, tepe: .03, taslar: ['#8d7b68', '#7b6a59', '#a08f7b', '#675b50', '#8f7d6e', '#b5a998', '#6f6964', '#847059', '#574c45'] },
};
export const ARA = 4, ACIKLIK = 1.435, W = 5.75;
const COK = 14;

export function kur(tur, M, { L = 12, R = 0, izler = [-ARA / 2, ARA / 2], donguSel = false, sik = .047, kirik = 14, cevre = true } = {}) {
  const T = TUR[tur], beton = tur === 'beton', yol = new Yol(L, R), kok = new THREE.Group(), K = {}, r = rng(77), Y = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), e = new THREE.Euler(), k3 = new THREE.Vector3();
  for (const n of ['ray', 'baglanti', 'travers', 'balast', 'alt-balast', 'zemin', 'kaide']) { K[n] = new THREE.Group(); K[n].name = n; kok.add(K[n]); }
  const ekle = (g, geo, mal, ad, golge = true) => { const m = new THREE.Mesh(geo, mal); m.name = ad; m.castShadow = golge; m.receiveShadow = true; K[g].add(m); return m; };
  const coklu = (g, geo, mal, ad, L2, renk = null, golge = true) => { const m = new THREE.InstancedMesh(geo, mal, L2.length); L2.forEach((a, i) => m.setMatrixAt(i, a)); if (renk) renk.forEach((c, i) => m.setColorAt(i, c)); m.name = ad; m.castShadow = golge; m.receiveShadow = true; m.frustumCulled = false; K[g].add(m); return m; };
  const adim = R ? .25 : L, bas = (ACIKLIK + T.mantar) / 2, rx = bas + T.rayBoy / 40, altB = -T.travers.yuk - T.balast, altA = altB - T.altBalast, dis = Math.max(...izler), ic = Math.min(...izler);

  // 1. Raylar: kesit 1/40 içe eğik. Ahşap hatta cebireli ek bulunur.
  const kes = P.rayKesiti(T.kesit), rayMal = beton ? M.rayBeton : M.rayAhsap, uc = donguSel ? 0 : .13, ekler = [];
  izler.forEach((t, j) => { for (const y of [-1, 1]) {
    const a = -y / 40, x0 = t + y * rx, ks = kes.map(([x, v]) => [x0 + x * Math.cos(a) * 1 + v * a, T.rayTaban + v - x * a]), ek = !beton && !donguSel ? L * (y < 0 ? .34 : .5) + j * 1.24 : 0, parcalar = ek ? [[-uc, ek - .004], [ek + .004, L + uc]] : [[-uc, L + uc]];
    for (const [s0, s1] of parcalar) { const { govde, alin } = cek(ks, s0, s1, adim, { alin: !donguSel, uvBoy: 2 }); ekle('ray', yol.buk(tam(govde)), rayMal, `ray-${j + 1}-${y < 0 ? 'sol' : 'sag'}`); if (alin) ekle('ray', yol.buk(tam(alin, [1.15, 1.1, 1.05])), M.direk, 'ray-alni'); }
    if (ek) ekler.push([x0, ek]);
  } });
  if (ekler.length) { const g = P.cebire(), A = []; for (const [x, s] of ekler) for (const y of [0, Math.PI]) A.push(yol.matris(s, x, T.rayTaban, q.setFromAxisAngle(Y, y).clone())); coklu('baglanti', g, M.pas, 'cebire', A); }

  // 2. Traversler ve bağlantılar
  const ns = Math.round((L - (donguSel ? 0 : .3)) / T.aralik), s0 = donguSel ? T.aralik / 2 : (L - (ns - 1) * T.aralik) / 2, sira = Array.from({ length: ns }, (_, i) => s0 + i * T.aralik), TR = [[], [], [], []], renk = [[], [], [], []], B = { yay: [], plaka: [], vida: [], pad: [], lev: [], civi: [] };
  for (const t of izler) for (const s of sira) {
    const v = beton ? 0 : Math.floor(r() * 4), dg = beton ? 0 : (r() - .5) * .022, kay = beton ? 0 : (r() - .5) * .05; if (!beton && r() < .5) q.setFromAxisAngle(Y, Math.PI + dg); else q.setFromAxisAngle(Y, dg); TR[v].push(yol.matris(s, t + kay, 0, q.clone())); const w = .92 + .14 * r(); renk[v].push(new THREE.Color(w, w * (.985 + .02 * r()), w * (.96 + .04 * r())));
    for (const y of [-1, 1]) {
      const x0 = t + y * rx;
      if (beton) { B.pad.push(yol.matris(s, x0, 0)); for (const d of [-1, 1]) { const m = yol.matris(s, x0 + d * .105, 0, q.setFromAxisAngle(Y, d > 0 ? Math.PI : 0).clone()); B.yay.push(m); B.plaka.push(m); B.vida.push(yol.matris(s, x0 + d * .105, 0, q.setFromAxisAngle(Y, r() * 6).clone())); } }
      else { const f = y < 0 ? Math.PI : 0; B.lev.push(yol.matris(s, x0, 0, q.setFromAxisAngle(Y, f).clone())); for (const d of [-1, 1]) for (const z of [-.055, .06]) { const h = r() * .012; B.civi.push(yol.matris(s + z * d, x0 + d * (.0855 + .002 * r()), h * .35, q.setFromEuler(e.set((r() - .5) * .08, (d > 0 ? 0 : Math.PI) + (r() - .5) * .25, (r() - .5) * .06)).clone())); } }
    }
  }
  for (let v = 0; v < (beton ? 1 : 4); v++) if (TR[v].length) coklu('travers', beton ? P.betonTravers() : P.ahsapTravers(300 + v * 7), beton ? M.beton : M.ahsap, 'travers' + (beton ? '-B70' : '-' + (v + 1)), TR[v], renk[v]);
  if (beton) { const w = P.w14(); coklu('baglanti', w.yay, M.yay, 'yay-Skl14', B.yay); coklu('baglanti', w.plaka, M.plastik, 'kilavuz-plaka', B.plaka); coklu('baglanti', w.vida, M.pas, 'tirfon', B.vida); coklu('baglanti', tam(P.pad(.15, .18, .007)), M.plastik, 'ray-pedi', B.pad); }
  else { coklu('baglanti', P.plaka136(), M.pas, 'baglama-plakasi', B.lev); coklu('baglanti', P.civi(), M.pas, 'ray-civisi', B.civi); }

  // 3. Balast yüzeyi: travers arası, hatlar arası sırt, omuz ve 1:1,5 şev
  const n1 = noise(5, Math.max(2, Math.round(W)), Math.max(2, Math.round(L / 2)), 3), omuz = 1.3 + .42, H = (u, s) => {
    let d = 9, t0 = 0; for (const t of izler) if (Math.abs(u - t) < d) { d = Math.abs(u - t); t0 = t; } const dista = (u > t0 && t0 === dis) || (u < t0 && t0 === ic), dal = (n1(u / (2 * W) + .5, s / L) - .5);
    let h = T.kirb + T.tepe * ss(1.1, 1.55, d) + dal * .035; if (!beton && !dista) h -= .03 * ss(1.5, 2, d); if (dista && d > omuz) h -= (d - omuz) / 1.5 + dal * .05; return Math.max(h, altB - .01);
  }, toe = dis + omuz + (T.kirb + T.tepe - altB) * 1.5, toeS = ic - omuz - (T.kirb + T.tepe - altB) * 1.5;
  const TAS = Array.from({ length: COK }, () => ({ m: [], c: [] })), pal = T.taslar.map(c => new THREE.Color(c)), pasR = new THREE.Color(beton ? '#6f5040' : '#6e4a33'), c = new THREE.Color();
  const tas = (s, u, v, k, kar = 1, yassi = 1) => {
    const i = Math.floor(r() * COK); q.setFromEuler(e.set(r() * 6.28, r() * 6.28, r() * 6.28)); k3.set(k * (.82 + .4 * r()), k * (.7 + .35 * r()) * yassi, k * (.85 + .45 * r())); TAS[i].m.push(yol.matris(s, u, v, q.clone(), k3.clone()));
    let d = 9; for (const t of izler) d = Math.min(d, Math.abs(Math.abs(u - t) - bas)); c.copy(pal[Math.floor(r() * pal.length)]).lerp(pasR, clamp((beton ? .34 : .42) * Math.exp(-((d / .26) ** 2)) + .1 * r())).multiplyScalar(kar * (.82 + .36 * r())); TAS[i].c.push(c.clone());
  };
  const te = T.travers.en / 2 - (beton ? .022 : 0), tb = T.travers.boy / 2, x0 = toeS - .12, gen = toe - toeS + .24, kSik = sik / .047;
  const traversUstu = (u, s, k) => { for (const t of izler) if (Math.abs(u - t) < tb + k * .55) { const z = Math.abs(((s - s0) % T.aralik + T.aralik) % T.aralik), a = Math.min(z, T.aralik - z), i = Math.round((s - s0) / T.aralik); if (a < te + k * .55 && (donguSel || i >= 0 && i < ns)) return true; } return false; };
  const rayAlti = (u) => { let d = 9; for (const t of izler) d = Math.min(d, Math.abs(Math.abs(u - t) - rx)); return d; };
  for (const [a, s] of poisson(9, gen, L, sik, donguSel)) {
    const u = a + x0, k = (.0235 + .0125 * r() ** 1.6) * kSik, h = H(u, s), dr = rayAlti(u), kenar = Math.max(u - toe, toeS - u); if (kenar > 0 && r() < .45 + kenar * 5) continue;
    if (traversUstu(u, s, k)) { if (r() < (beton ? .012 : .02) && dr > .22) { let x = 9; for (const t of izler) if (Math.abs(u - t) < Math.abs(x)) x = u - t; const ust = beton ? (Math.abs(x) < .45 ? -.037 : .012) : 0; tas(s, u, ust + k * .5, k * .78); } continue; }
    let v = h + k * mix(-.35, .3, r()); if (dr < .12) v = Math.min(v, T.rayTaban - k - .004); tas(s, u, v, k);
    if (dr > .15 && r() < .2) tas(clamp(s + (r() - .5) * .03, .02, L - .02), u + (r() - .5) * .03, h + k * (.55 + .5 * r()), k * (.75 + .4 * r()));
  }
  if (!donguSel) for (const [s, yon] of [[0, -1], [L, 1]]) for (const [a, b] of poisson(13, gen, .62, sik * .94)) { const u = a + x0, v = altB + b, k = (.0235 + .011 * r()) * kSik, h = H(u, s); if (v > h - .008 || v < altB + k * .5) continue; tas(s + yon * -.006, u, v, k, mix(.72, 1, ss(.3, 0, h - v))); } // ön ve arka kesitte görünen taşlar
  TAS.forEach((o, i) => { if (o.m.length) coklu('balast', P.tasBicimi(500 + i * 13, kirik), M.tas, 'tas-' + (i + 1), o.m, o.c); });
  let adet = 0; for (const o of TAS) adet += o.m.length;

  // 4. Katmanlar: balast gövdesi, alt balast, zemin
  const ust = []; for (let i = 0; i <= 60; i++) { const u = mix(toe - .02, toeS + .02, i / 60); ust.push([u, Math.max(altB + .004, H(u, L / 2) - .045)]); }
  const kat = (g, kesit, mal, ad, k) => { const { govde, alin } = cek(kesit, 0, L, donguSel ? L : .3, { alin: !donguSel, kUV: k }); ekle(g, yol.buk(tam(govde)), mal, ad); if (alin) ekle(g, yol.buk(tam(alin)), mal, ad + '-kesiti'); };
  kat('balast', [[toeS + .02, altB], [toe - .02, altB], ...ust], beton ? M.yatakGri : M.yatakBoz, 'balast-govdesi', 1.3);
  kat('alt-balast', [[toeS - .1, altA], [toe + .1, altA], [toe + .35, altB], [toeS - .35, altB]], M.altBalast, 'alt-balast', 1.5);
  if (donguSel) return { kok, K, adet, yol, T };

  const dipS = altA - .36, yan = altB + (beton ? .09 : .13); kat('zemin', [[-W, dipS], [W, dipS], [W, yan], [toe + .35, altB], [toe + .1, altA], [toeS - .1, altA], [toeS - .35, altB], [-W, yan]], M.toprak, 'zemin', .7);
  { const k = .03, w = W + .11, y = dipS, h = .17, { govde, alin } = cek([[-w, y - h], [w, y - h], [w, y - k], [w - k, y], [-w + k, y], [-w, y - k]], -.11, L + .11, .3, { aci: .3, kUV: 1 }); ekle('kaide', yol.buk(tam(govde)), M.kaide, 'kaide'); ekle('kaide', yol.buk(tam(alin)), M.kaide, 'kaide-alni'); }

  // 5. Kenar bitkileri, toprak örtüsü ve (beton hatta) elektrifikasyon direkleri
  const CV = new THREE.Group(); CV.name = 'cevre'; K.zemin.add(CV); const gz = noise(8, 4, 16, 4), ust2 = (y, a, s) => mix(altB, yan, a) + .012 + (gz(a * .4 + (y > 0 ? .5 : 0), s / L) - .35) * .13 * Math.sin(Math.PI * clamp(a, .02, 1)) ** .7 * ss(0, .25, s) * ss(0, .25, L - s), ic2 = toe + .2;
  for (const y of [-1, 1]) { const nu = 8, nsg = 60, pos = [], pt = (i, j) => { const a = i / nu, s = L * j / nsg; return [y * mix(ic2, W, a), ust2(y, a, s), -s]; }; for (let j = 0; j < nsg; j++) for (let i = 0; i < nu; i++) { const A = pt(i, j), B2 = pt(i + 1, j), C = pt(i + 1, j + 1), D = pt(i, j + 1); pos.push(...(y > 0 ? [A, B2, C, A, C, D] : [A, C, B2, A, D, C]).flat()); } const m = new THREE.Mesh(yol.buk(tam(kutuUV(crease(soup(pos), 1.2), .8))), M.zemin); m.receiveShadow = true; m.name = 'cim-topragi'; CV.add(m); }
  if (cevre) {
    const ekC = (geo, mal, ad, L2, renk, g = true) => { const m = coklu('zemin', geo, mal, ad, L2, renk, g); m.receiveShadow = ad !== 'atkuyrugu'; CV.add(m); return m; }, OT = [[], [], [], []], OC = [[], [], [], []], sec = sik > .05 ? .085 : .066;
    for (const y of [-1, 1]) for (const [a, s] of poisson(31 + y, W - ic2 + .25, L, sec)) {
      const u = ic2 - .25 + a, t = (u - ic2) / (W - ic2), seyrek = ss(-.25, .3, t + (gz(t * .3, s / L) - .5) * .9); if (r() > seyrek * .97 + .02 || u > W - .05 || s < .04 || s > L - .04) continue;
      const kuy = !beton && (y < 0 ? r() < .6 : r() < .25) && t > .12, i = kuy ? 3 : Math.floor(r() * 3), boy = kuy ? mix(.25, .55, r()) : mix(.1, beton ? .36 : .32, r() * ss(-.2, .7, t) + .06) * mix(.7, 1.25, gz(s / L, t * .5)), v = t > 0 ? ust2(y, t, s) - .015 : Math.max(H(y * u, s), altB); k3.set(boy * (kuy ? 1 : 1.1), boy, boy * (kuy ? 1 : 1.1)); OT[i].push(yol.matris(s, y * u, v, q.setFromAxisAngle(Y, r() * 6.28).clone(), k3.clone())); const w = .75 + .5 * r(), sari = gz(t, s / L + .3); OC[i].push(new THREE.Color(w * mix(.85, 1.25, sari), w, w * mix(1, .75, sari)));
    }
    const ren = beton ? [['#3c5220', '#a9b25a'], ['#46591f', '#c2b66d'], ['#344b1c', '#8ca648']] : [['#31521d', '#83ad45'], ['#2c4a1b', '#6c9a3c'], ['#3c5f20', '#9cc04f']];
    ren.forEach(([a, b], i) => ekC(P.ot(60 + i, a, b, sik > .05 ? 7 : 10), M.bitki, 'ot-' + (i + 1), OT[i], OC[i])); if (OT[3].length) ekC(P.atkuyrugu(70), M.bitki, 'atkuyrugu', OT[3], OC[3]);
    if (beton) {
      const DG = new THREE.Group(); DG.name = 'direkler'; CV.add(DG); const yr = T.rayTaban + T.rayBoy, sp = L * .7, koy = (g, m, ad) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.name = ad; DG.add(o); };
      for (const y of [-1, 1]) { const u = y * (W - .42), d = P.direk(-y, Math.abs(u) - ARA / 2, yr), m = yol.matris(sp, u, 0); koy(d.govde.applyMatrix4(m), M.beton, 'direk'); koy(d.metal.applyMatrix4(m), M.direk, 'konsol'); koy(d.izolator.applyMatrix4(m), M.seramik, 'izolator');
        const t = y * ARA / 2, tel = []; tel.push(cubuk([t, d.tel, L / 2], [t, d.tel, -L / 2], .0065, 6), cubuk([t, d.tas + .02, L / 2], [t, d.tas + .02, -L / 2], .0065, 6)); for (const s of [1.4, 4.6, 7.4, 10.4]) tel.push(cubuk([t, d.tel, L / 2 - s], [t, d.tas + .02, L / 2 - s], .003, 5)); koy(birles(tel), M.yay, 'katener-teli'); }
    }
  }
  return { kok, K, adet, yol, T, seviye: { altB, altA, dipS, toe, yan, omuz, rx, bas, s0 }, L, R };
}

/** Çoklu nesneleri tek geometriye indirir: dışa aktarılan dosya her programda açılsın. */
export function pisir(im, sade = false) {
  const g = im.geometry.index ? im.geometry.toNonIndexed() : im.geometry, n = g.attributes.position.count, N = im.count, pos = new Float32Array(n * N * 3), nor = sade ? null : new Float32Array(n * N * 3), uv = sade ? null : new Float32Array(n * N * 2), col = new Uint8Array(n * N * 4), m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), c = new THREE.Color(1, 1, 1);
  for (let i = 0, k = 0; i < N; i++) { im.getMatrixAt(i, m); nm.getNormalMatrix(m); if (im.instanceColor) im.getColorAt(i, c); for (let j = 0; j < n; j++, k++) { v.fromBufferAttribute(g.attributes.position, j).applyMatrix4(m).toArray(pos, k * 3); if (!sade) { v.fromBufferAttribute(g.attributes.normal, j).applyMatrix3(nm).normalize().toArray(nor, k * 3); uv[k * 2] = g.attributes.uv.getX(j); uv[k * 2 + 1] = g.attributes.uv.getY(j); } const C = g.attributes.color; col[k * 4] = 255 * clamp(c.r * (C ? C.getX(j) : 1)); col[k * 4 + 1] = 255 * clamp(c.g * (C ? C.getY(j) : 1)); col[k * 4 + 2] = 255 * clamp(c.b * (C ? C.getZ(j) : 1)); col[k * 4 + 3] = 255; } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (!sade) { o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); } o.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); return o;
}
