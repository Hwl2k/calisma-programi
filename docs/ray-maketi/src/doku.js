// Malzemeler: bütün dokular kodla üretilir (renk, pürüz + metal, yüzey kabartısı), dışarıdan resim yüklenmez.
import * as THREE from 'three';
import { noise, cells, mix, ss, clamp } from './temel.js';

const tuval = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/** fn(u, v, o) → o = [r, g, b, pürüz, metal, yükseklik]; kabarti: yükseklik farkının eğime çarpanı */
function doku(w, h, kabarti, fn, { tekrarU = true } = {}) {
  const A = tuval(w, h), B = tuval(w, h), C = tuval(w, h), ctx = [A, B, C].map(c => c.getContext('2d')), I = ctx.map(c => c.createImageData(w, h)), H = new Float32Array(w * h), o = [0, 0, 0, 1, 0, 0];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    fn((x + .5) / w, 1 - (y + .5) / h, o); const k = i * 4; I[0].data.set([o[0] * 255, o[1] * 255, o[2] * 255, 255], k); I[1].data.set([255, o[3] * 255, o[4] * 255, 255], k); H[i] = o[5];
  }
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const dx = (H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w]) * kabarti, dy = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * kabarti, n = 1 / Math.hypot(dx, dy, 1);
    I[2].data.set([(-dx * n * .5 + .5) * 255, (dy * n * .5 + .5) * 255, (n * .5 + .5) * 255, 255], i * 4);
  }
  ctx.forEach((c, i) => c.putImageData(I[i], 0, 0));
  return [A, B, C].map((c, i) => { const t = new THREE.CanvasTexture(c); t.wrapS = tekrarU ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (!i) t.colorSpace = THREE.SRGBColorSpace; t.userData.mimeType = 'image/jpeg'; return t; });
}
const malzeme = (ad, [map, orm, normalMap], ek = {}) => { const m = new THREE.MeshStandardMaterial({ map, roughnessMap: orm, metalnessMap: orm, normalMap, roughness: 1, metalness: 1, vertexColors: true, ...ek }); m.name = ad; return m; };
const set = (o, c, k, r, m, h) => { o[0] = clamp(c[0] * k); o[1] = clamp(c[1] * k); o[2] = clamp(c[2] * k); o[3] = r; o[4] = m; o[5] = h; };
const kar = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Ray: doku eni kesitin çevresidir (0.5 = mantarın ortası), boyu 2 m. bant: parlak yuvarlanma şeridinin yarı eni. */
function ray(seed, bant, pas1, pas2) {
  const a = noise(seed, 8, 16, 5), b = noise(seed + 1, 64, 4, 3), c = noise(seed + 2, 2, 9, 3), f = noise(seed + 3, 48, 96, 3);
  return doku(512, 1024, 2.2, (u, v, o) => {
    const n = a(u, v), g = f(u, v), e = Math.abs(u - .503) + (c(u, v) - .5) * .012, p = 1 - ss(bant * .82, bant * 1.12, e), pas = kar(pas1, pas2, clamp(n * 1.5 - .25)), cz = b(u, v), k = .72 + .5 * g;
    const kenar = ss(bant * 1.1, bant * 1.5, e) * (1 - ss(bant * 1.5, bant * 2.3, e)); // başın aşınmamış koyu kenarı
    const q = kar(pas.map(x => x * k * (1 - .25 * kenar)), [.66, .655, .65].map(x => x * (.9 + .16 * cz)), p); set(o, q, 1, mix(.9 - .15 * g, .2 + .17 * cz, p), mix(.12, 1, p), mix(n * .6 + g * .9, .8 + cz * .05, p));
  }, { tekrarU: true });
}
function beton() {
  const a = noise(21, 3, 3, 5), b = noise(22, 90, 90, 2), c = noise(23, 2, 14, 3), d = noise(24, 120, 120, 1);
  return doku(1024, 1024, 2.6, (u, v, o) => { const n = a(u, v), t = b(u, v), por = ss(.9, .97, d(u, v)) * ss(.45, .6, n), l = c(u, v), k = (.8 + .34 * n + .1 * (t - .5)) * (1 - .1 * ss(.58, .8, l)) * (1 - .42 * por); set(o, kar([.565, .545, .505], [.53, .525, .51], l), k, .86 + .1 * t, 0, n * .5 + t * .3 - por * 1.3); });
}
function ahsap() {
  const a = noise(31, 2, 48, 4), b = noise(32, 3, 30, 3), c = noise(33, 2, 3, 4), d = noise(34, 12, 160, 2), e = noise(35, 5, 5, 3);
  return doku(1024, 1024, 3.4, (u, v, o) => {
    const w = v + (c(u, v) - .5) * .035, g = a(u, w), i = d(u, w), y = b(u, w), cat = Math.max(0, 1 - Math.abs(y - .5) / .018) * ss(.42, .6, c(u + .3, v)), k = (.62 + .75 * g) * (.86 + .28 * i) * (1 - .78 * cat);
    set(o, kar([.325, .245, .19], [.375, .325, .285], ss(.35, .7, e(u, v))), k, .88, 0, g * 1.1 + i * .7 - cat * 2.4);
  });
}
function demir(seed, c1, c2, metal, pur) {
  const a = noise(seed, 5, 5, 5), b = noise(seed + 1, 60, 60, 2); return doku(256, 256, 1.6, (u, v, o) => { const n = a(u, v), t = b(u, v); set(o, kar(c1, c2, clamp(n * 1.8 - .4)), .8 + .4 * t, pur + .12 * t, metal, n * .6 + t * .6); });
}
function tane(seed, n, renk, derz, kab, kucuk) {
  const A = cells(seed, n), B = cells(seed + 1, Math.round(n * 2.3)), c = noise(seed + 2, 3, 3, 4), d = noise(seed + 3, 50, 50, 2);
  return doku(1024, 1024, kab, (u, v, o) => { const [x, y, id] = A(u, v), [x2, y2, id2] = B(u, v), g = ss(0, .32, y), g2 = ss(0, .3, y2), az = id > kucuk, t = az ? g : g2 * .6, r = renk[Math.floor((az ? id * 97 : id2 * 89) % renk.length)], k = mix(derz, 1, t) * (.78 + .3 * c(u, v) + .2 * (d(u, v) - .5)); set(o, r, k, .95, 0, az ? g * (1 - x * .6) * 2 : g2 * .7); });
}
function toprak() {
  const a = noise(51, 4, 7, 5), b = noise(52, 70, 70, 2), C = cells(53, 22), d = noise(54, 2, 9, 3);
  return doku(1024, 1024, 2.6, (u, v, o) => { const n = a(u, v), t = b(u, v), [x, y, id] = C(u, v), tas = id > .86 ? ss(.42, .3, x) : 0; const z = kar([.33, .235, .165], [.45, .335, .235], ss(.3, .7, d(u, v))); set(o, kar(z, [.55, .5, .44], tas * .8), .66 + .5 * n + .22 * (t - .5), .97, 0, n * 1.1 + t * .8 + tas * 1.4); });
}
function zemin() { const a = noise(61, 6, 6, 5), b = noise(62, 80, 80, 2); return doku(512, 512, 2.5, (u, v, o) => { const n = a(u, v), t = b(u, v); set(o, kar([.26, .235, .15], [.29, .34, .15], ss(.35, .65, n)), .7 + .6 * t, .98, 0, n + t); }); }

export function malzemeler() {
  const k = {}, pasli = demir(41, [.2, .125, .09], [.36, .215, .14], .25, .74);
  return {
    get rayBeton() { return k.a ??= malzeme('ray çeliği (60E1)', ray(11, .047, [.3, .19, .135], [.4, .27, .2])); },
    get rayAhsap() { return k.b ??= malzeme('ray çeliği (136RE)', ray(15, .043, [.27, .16, .11], [.43, .265, .175])); },
    get beton() { return k.c ??= malzeme('beton', beton()); },
    get ahsap() { return k.d ??= malzeme('kreozotlu ahşap', ahsap()); },
    get pas() { return k.e ??= malzeme('paslı çelik', pasli); },
    get yay() { return k.f ??= malzeme('yay çeliği', demir(43, [.13, .115, .11], [.27, .2, .165], .7, .42)); },
    get plastik() { return k.g ??= malzeme('poliamid ve lastik', demir(45, [.1, .1, .105], [.145, .145, .15], 0, .62)); },
    get altBalast() { return k.h ??= malzeme('alt balast', tane(47, 30, [[.62, .56, .47], [.5, .46, .41], [.7, .65, .57], [.55, .48, .4]], .42, 2.4, .45)); },
    get yatakGri() { return k.i ??= malzeme('balast gövdesi', tane(57, 17, [[.2, .2, .21], [.17, .17, .18], [.23, .22, .22]], .45, 2.2, .3)); },
    get yatakBoz() { return k.j ??= malzeme('balast gövdesi', tane(57, 17, [[.27, .235, .2], [.23, .2, .17], [.31, .27, .235]], .45, 2.2, .3)); },
    get toprak() { return k.l ??= malzeme('zemin', toprak()); },
    get zemin() { return k.m ??= malzeme('çim toprağı', zemin()); },
    get direk() { return k.n ??= malzeme('galvaniz', demir(49, [.5, .52, .53], [.62, .63, .63], .55, .48)); },
    get bitki() { return k.o ??= Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }), { name: 'bitki' }); },
    get seramik() { return k.p ??= Object.assign(new THREE.MeshStandardMaterial({ color: '#5a2f20', roughness: .25, vertexColors: true }), { name: 'izolatör' }); },
    get kaide() { return k.r ??= Object.assign(new THREE.MeshStandardMaterial({ color: '#17191a', roughness: .38, vertexColors: true }), { name: 'kaide' }); },
    get tas() { return k.s ??= tasMalzemesi(); },
  };
}

/** Kırma taş: düz kırık yüzler + taşın içine işleyen ince tane deseni; taşların arası kararır. */
function tasMalzemesi() {
  const m = new THREE.MeshStandardMaterial({ roughness: .9 }); m.name = 'kırma taş';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTas; varying float vUst;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float olcek = length( instanceMatrix[ 0 ].xyz ); vTas = position * olcek * 1.0 + fract( instanceMatrix[ 3 ].xyz * 7.31 ) * 9.0; vUst = normalize( mat3( instanceMatrix ) * normal ).y;
      #else
        vTas = position; vUst = normal.y;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vTas; varying float vUst;
      float th( vec3 p ) { p = fract( p * .3183099 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
      float tn( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3. - 2. * f ); return mix( mix( mix( th( i ), th( i + vec3( 1, 0, 0 ) ), f.x ), mix( th( i + vec3( 0, 1, 0 ) ), th( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( th( i + vec3( 0, 0, 1 ) ), th( i + vec3( 1, 0, 1 ) ), f.x ), mix( th( i + vec3( 0, 1, 1 ) ), th( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
      float tasDesen;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float tuzak = 1. - smoothstep( 2.5, 9., length( vViewPosition ) ); // ince tane yalnız yakında
      tasDesen = mix( .5, tn( vTas * 95. ) * .55 + tn( vTas * 240. ) * .45, tuzak ); float damar = tn( vTas * 34. );
      diffuseColor.rgb *= ( .8 + .4 * damar ) * ( .58 + .84 * tasDesen ); diffuseColor.rgb *= mix( .3, 1., smoothstep( -.75, .55, vUst ) );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float yuk = ( tasDesen * .0009 + damar * .0026 ) * tuzak; vec3 dpx = dFdx( - vViewPosition ), dpy = dFdy( - vViewPosition ); vec3 r1 = cross( dpy, normal ), r2 = cross( normal, dpx ); float det = dot( dpx, r1 ); vec3 gr = sign( det ) * ( dFdx( yuk ) * r1 + dFdy( yuk ) * r2 ); normal = normalize( abs( det ) * normal - gr ); }`);
  };
  return m;
}
