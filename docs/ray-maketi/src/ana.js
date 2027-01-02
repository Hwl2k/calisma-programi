// Görüntüleyici: sahne, ışık, kamera görünümleri, parçalara ayırma, ölçü çizgileri ve dosya indirme.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { malzemeler } from './doku.js';
import { kur, TUR, ARA, ACIKLIK, W } from './hat.js';
import { cubuk, clamp } from './temel.js';

const $ = (i) => document.getElementById(i), mobil = matchMedia('(pointer: coarse)').matches, sakin = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sahneEl = $('sahne'), R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
R.shadowMap.enabled = true; R.shadowMap.autoUpdate = false; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; sahneEl.prepend(R.domElement);
const S = new THREE.Scene(), kam = new THREE.PerspectiveCamera(36, 1, .05, 120), ktr = new OrbitControls(kam, R.domElement); ktr.enableDamping = true; ktr.dampingFactor = .09; ktr.minDistance = .22; ktr.maxDistance = 34; ktr.maxPolarAngle = 1.62; ktr.zoomToCursor = !mobil;

// Işık: bulutlu gök küresinden yansıma + yumuşak güneş
{
  const G = new THREE.Scene(), kure = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = normalize( position ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }', fragmentShader: `varying vec3 d; void main(){ vec3 n = normalize( d ); float h = n.y; vec3 gok = mix( vec3( 1.02, 1.05, 1.06 ), vec3( .62, .78, 1.02 ), smoothstep( .05, .9, h ) ); vec3 yer = mix( vec3( .17, .2, .12 ), vec3( .1, .09, .075 ), smoothstep( 0., -.5, h ) ); vec3 c = mix( yer, gok, smoothstep( -.02, .1, h + .03 * sin( n.x * 9. ) ) ); float g = max( 0., dot( n, normalize( vec3( -.55, .72, .42 ) ) ) ); c += vec3( 1., .9, .74 ) * ( pow( g, 9. ) * 1.1 + pow( g, 90. ) * 7. ); gl_FragColor = vec4( c, 1. ); }` }));
  G.add(kure); const P = new THREE.PMREMGenerator(R); S.environment = P.fromScene(G, .015).texture; S.environmentIntensity = .62; P.dispose();
}
const gunes = new THREE.DirectionalLight('#fff0d8', 3.3); gunes.position.set(-7.2, 11, 7.4); gunes.castShadow = true; gunes.shadow.mapSize.set(mobil ? 3072 : 4096, mobil ? 3072 : 4096); Object.assign(gunes.shadow.camera, { left: -9.6, right: 9.6, top: 9.6, bottom: -9.6, near: 1, far: 34 }); gunes.shadow.bias = -.00025; gunes.shadow.normalBias = .004; gunes.shadow.radius = 2.2; S.add(gunes, gunes.target);
const taban = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .34 })); taban.receiveShadow = true; S.add(taban);

const M = malzemeler(), hazir = {}, KALDIR = { ray: 3.15, baglanti: 2.55, travers: 1.95, balast: 1.15, 'alt-balast': .55, zemin: 0, kaide: 0 };
let tur = 'beton', A = null, patlat = 0, olcu = false, olcek = 1, cevre = true, kirli = true, etiketler = [], golge = true;
const ciz = () => { kirli = true; };
ktr.addEventListener('change', ciz);

const GORUNUM = {
  genel: (a) => a.T === TUR.beton ? [[7.9, 5.1, 13.6], [.15, -.35, .6]] : [[6.8, 6.3, 13.9], [.15, -.6, .5]],
  foto: (a) => a.T === TUR.beton ? [[.12, 1.18, 8.1], [0, .1, 0]] : [[a.yol.nokta(0, .9, 0).x, 3.7, 8.6], [-.1, -.35, .9]],
  kesit: (a) => { const o = a.yol.nokta(0, 0, 0), y = a.seviye.altA + .28; return [[o.x + .3, y + 1.15, o.z + 9.6], [o.x, y + .45, o.z]]; },
  baglanti: (a) => { const s = a.seviye.s0 + a.T.aralik * (a.T === TUR.beton ? 2 : 3), p = a.yol.nokta(s, ARA / 2 - a.seviye.rx, .07), d = a.yol.nokta(s - .5, ARA / 2 - a.seviye.rx + .42, .46); return [d.toArray(), p.toArray()]; },
  tas: (a) => { const p = a.yol.nokta(2.3, .15, -.03), d = a.yol.nokta(1.35, -.28, .32); return [d.toArray(), p.toArray()]; },
};
let gecis = null;
function git(ad, ani = false) {
  const [p, h] = GORUNUM[ad](A), en = kam.aspect; let P1 = new THREE.Vector3(...p), H1 = new THREE.Vector3(...h); if (en < 1.25 && ad !== 'tas' && ad !== 'baglanti') P1 = H1.clone().add(P1.sub(H1).multiplyScalar(clamp(1.25 / en, 1, ad === 'foto' ? 1.25 : 2.1)));
  if (ad !== 'kesit' && patlat > .02) { H1.y += patlat * .95; P1 = H1.clone().add(P1.sub(H1).multiplyScalar(1 + .16 * patlat)); } document.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === ad));
  if (ani || sakin) { kam.position.copy(P1); ktr.target.copy(H1); ktr.update(); gecis = null; ciz(); return; }
  gecis = { t: 0, p0: kam.position.clone(), h0: ktr.target.clone(), P1, H1 };
}
ktr.addEventListener('start', () => { gecis = null; document.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', false)); });

function yerlestir() {
  for (const [ad, G] of Object.entries(A.K)) G.position.y = patlat * KALDIR[ad]; A.K.zemin.getObjectByName('cevre').visible = cevre; const d = A.K.zemin.getObjectByName('direkler'); if (d) d.visible = patlat < .03;
  const t = A.seviye.dipS - .17; taban.position.y = t - .002; golge = true; etiketle(); ciz();
}
function goster(t) {
  tur = t; if (A) S.remove(A.kok); if (!hazir[t]) hazir[t] = kur(t, M, { L: 12, R: t === 'ahsap' ? 26 : 0, sik: (mobil ? .055 : .047) * (t === 'ahsap' ? .9 : 1), kirik: mobil ? 9 : 14 }); A = hazir[t]; S.add(A.kok);
  document.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); $('tas').textContent = A.adet.toLocaleString('tr-TR'); tablo(); yerlestir();
}

// Ölçüler ve parça adları
const mm = (m) => { const v = m * 1000 / olcek; return v.toLocaleString('tr-TR', { maximumFractionDigits: v >= 1000 ? 0 : v < 10 ? 2 : 1 }) + ' mm'; };
const cizgiM = new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false, transparent: true, toneMapped: false }), cizgiG = new THREE.Group(); cizgiG.renderOrder = 9; S.add(cizgiG);
function etiket(p, yazi, sinif = '') { const e = document.createElement('div'); e.className = 'etiket ' + sinif; e.textContent = yazi; $('etiketler').append(e); etiketler.push({ p, e }); }
function etiketle() {
  for (const { e } of etiketler) e.remove(); etiketler = []; for (const c of cizgiG.children.slice()) { c.geometry.dispose(); cizgiG.remove(c); }
  const { T, yol, seviye: v } = A, N = (s, u, y) => yol.nokta(s, u, y), ust = T.rayTaban + T.rayBoy, t = ARA / 2;
  if (patlat > .35) { const k = (u, y, ad, ek) => etiket(N(0, u, y + patlat * KALDIR[ek]), ad, 'parca'), x = v.toe; k(t + v.rx, ust, `Ray · ${T.kesit}`, 'ray'); k(t + 1.1, 0, T === TUR.beton ? 'Bağlantı · W14, Skl 14 yay' : 'Bağlantı · plaka ve ray çivisi', 'baglanti'); k(t + 1.3, -.1, T === TUR.beton ? 'Travers · B70 beton' : 'Travers · kreozotlu ahşap', 'travers'); k(x - .5, v.altB + .1, 'Balast · 31,5–63 mm kırma taş', 'balast'); k(x + .2, v.altA + .1, 'Alt balast', 'alt-balast'); k(W - .6, v.altA, 'Zemin', 'zemin'); return; }
  if (!olcu) return;
  const cz = (a, b, ad, uc) => { const g = [cubuk(a.toArray(), b.toArray(), .006, 6)]; for (const p of [a, b]) g.push(cubuk(p.clone().addScaledVector(uc, -.055).toArray(), p.clone().addScaledVector(uc, .055).toArray(), .006, 6)); for (const q of g) { const m = new THREE.Mesh(q, cizgiM); m.renderOrder = 9; cizgiG.add(m); } etiket(a.clone().add(b).multiplyScalar(.5), ad); }, Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), f = -.14;
  cz(N(f, t - ACIKLIK / 2, ust + .1), N(f, t + ACIKLIK / 2, ust + .1), 'Hat açıklığı ' + mm(ACIKLIK), Y); cz(N(f, -t, ust + .42), N(f, t, ust + .42), 'Hat ekseni arası ' + mm(ARA), Y); cz(N(v.s0, -t - T.travers.boy / 2, .1), N(v.s0, -t + T.travers.boy / 2, .1), 'Travers ' + mm(T.travers.boy), Y);
  cz(N(f, t + v.rx + .17, T.rayTaban), N(f, t + v.rx + .17, ust), 'Ray ' + mm(T.rayBoy), X); cz(N(-.06, .1, v.altB), N(-.06, .1, -T.travers.yuk), 'Balast ' + mm(T.balast), X); cz(N(-.06, -1.9, v.altA), N(-.06, -1.9, v.altB), 'Alt balast ' + mm(T.altBalast), X);
  const s = v.s0 + T.aralik * 3; cz(N(s, t + 1.5, .1), N(s + T.aralik, t + 1.5, .1), 'Travers aralığı ' + mm(T.aralik), Y);
}
function tablo() {
  const T = TUR[tur], s = [['Ray kesiti', T.kesit, 1], ['Hat açıklığı', ACIKLIK], ['Ray yüksekliği', T.rayBoy], ['Mantar / taban genişliği', [T.mantar, T.taban]], ['Travers boyu', T.travers.boy], ['Travers tabanı', T.travers.en], ['Travers aralığı', T.aralik], ['Hat ekseni arası', ARA], ['Balast kalınlığı (travers altı)', T.balast], ['Alt balast', T.altBalast], ['Taş boyu', [.0315, .063]]];
  $('tablo').replaceChildren(...s.map(([a, b, yazi]) => { const r = document.createElement('tr'), h = document.createElement('th'), d = document.createElement('td'); h.scope = 'row'; h.textContent = a; d.textContent = yazi ? b : Array.isArray(b) ? b.map(x => mm(x).replace(' mm', '')).join(a === 'Taş boyu' ? '–' : ' / ') + ' mm' : mm(b); r.append(h, d); return r; }));
}

// Çizim: yalnız bir şey değişince; hareket ağırlaşırsa çözünürlük geçici olarak iner
const tamDpr = Math.min(devicePixelRatio || 1, 2); let dpr = tamDpr, hareketli = tamDpr, son = 0, durgun = 0, olcum = [];
function boyut() { const r = sahneEl.getBoundingClientRect(); R.setSize(r.width, r.height); kam.aspect = r.width / r.height; const p = $('panel'); let x = 0, y = 0; if (olcu) { const q = p.getBoundingClientRect(); if (r.width > 700) x = (q.width + 20) / 2; else y = (q.height + 10) / 2; } kam.setViewOffset(r.width, r.height, x, y, r.width, r.height); ciz(); }
const _v = new THREE.Vector3();
function kare(z) {
  requestAnimationFrame(kare); const dt = Math.min(.05, (z - son) / 1000); const ham = z - son; son = z;
  if (gecis) { gecis.t = Math.min(1, gecis.t + dt / 1.1); const k = gecis.t < .5 ? 4 * gecis.t ** 3 : 1 - (-2 * gecis.t + 2) ** 3 / 2; kam.position.lerpVectors(gecis.p0, gecis.P1, k); ktr.target.lerpVectors(gecis.h0, gecis.H1, k); ciz(); if (gecis.t >= 1) gecis = null; }
  ktr.update();
  if (!kirli) { if (dpr !== tamDpr && ++durgun > 8) { dpr = tamDpr; R.setPixelRatio(dpr); kirli = true; } else { olcum = []; return; } } else { durgun = 0; olcum.push(ham); if (olcum.length > 14) { const o = olcum.slice(3).sort((a, b) => a - b)[5]; if (o > 30 && hareketli > .8) hareketli = Math.max(.8, hareketli * .82); olcum = []; } if (dpr !== hareketli) { dpr = hareketli; R.setPixelRatio(dpr); } }
  kirli = false; if (golge) { R.shadowMap.needsUpdate = true; golge = false; } kam.near = clamp(kam.position.distanceTo(ktr.target) * .05, .02, .3); kam.updateProjectionMatrix(); R.render(S, kam);
  const w = R.domElement.clientWidth, h = R.domElement.clientHeight, D = []; if (olcu) { const a = sahneEl.getBoundingClientRect(), q = $('panel').getBoundingClientRect(); D.push([q.left - a.left, q.top - a.top, q.right - a.left, q.bottom - a.top]); }
  for (const q of etiketler) { // üst üste binen etiketlerden önemlisi kalır
    _v.copy(q.p).project(kam); const x = (_v.x * .5 + .5) * w, y = (-_v.y * .5 + .5) * h; q.g ||= q.e.offsetWidth; const K = [x - q.g / 2 - 3, y - 14, x + q.g / 2 + 3, y + 14], gizli = _v.z > 1 || K[0] < 0 || K[2] > w || K[1] < 0 || K[3] > h || D.some(d => K[0] < d[2] && K[2] > d[0] && K[1] < d[3] && K[3] > d[1]);
    q.e.style.transform = `translate(${x}px,${y}px)`; q.e.style.visibility = gizli ? 'hidden' : ''; if (!gizli) D.push(K);
  }
}

document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { if (b.dataset.t === tur) return; const d = $('durum'); d.textContent = 'Kuruluyor…'; d.hidden = !!hazir[b.dataset.t]; setTimeout(() => { goster(b.dataset.t); d.hidden = true; git('genel', true); }, 40); });
document.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { if (b.dataset.g !== 'genel' && b.dataset.g !== 'kesit' && patlat) { patlat = 0; $('ayir').value = 0; yerlestir(); } git(b.dataset.g); });
$('ayir').oninput = (e) => { const once = patlat; patlat = e.target.value / 100; yerlestir(); if ((once > .02) !== (patlat > .02) || patlat === 1) git('genel'); };
$('olcu').onclick = () => { olcu = !olcu; $('olcu').setAttribute('aria-pressed', olcu); $('panel').hidden = !olcu; etiketle(); boyut(); };
$('cevre').onclick = () => { cevre = !cevre; $('cevre').setAttribute('aria-pressed', cevre); yerlestir(); };
$('olcek').onchange = (e) => { olcek = +e.target.value; tablo(); etiketle(); ciz(); };
$('indir').onclick = async () => { const b = $('indir'), y = b.textContent, d = $('durum'); b.disabled = true; b.textContent = 'Hazırlanıyor…'; try { await new Promise(r => setTimeout(r, 40)); const { glb, kaydet } = await import('./aktar.js'); await kaydet(await glb(tur, M), `ray-${tur}.glb`); } catch (e) { d.textContent = e.message; d.hidden = false; setTimeout(() => { d.hidden = true; }, 5000); } b.disabled = false; b.textContent = y; };

new ResizeObserver(boyut).observe(sahneEl); R.setPixelRatio(tamDpr); boyut();
setTimeout(() => { goster('beton'); git('genel', true); $('durum').hidden = true; requestAnimationFrame(kare); document.body.dataset.hazir = '1'; }, 30);
window.maket = { git, goster, M, R, S, kam, ktr, get A() { return A; } };
