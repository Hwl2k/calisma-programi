// Ray maketinin (docs/ray-maketi) oyuna uyarlanmış parçaları: 60E1 ray kesiti, B70 beton travers, W14 bağlantı.
// Ölçüler gerçektir (metre). Ray üstü v = 0; ray oturağı SEAT kotundadır. Yakın, orta ve uzak için ayrı ayrıntı düzeyi vardır.
import { THREE, mergeGeometries, toCreasedNormals } from '../core/jsmRegistry.js';
import { lerp, smooth } from '../core/util.js';

export const SEAT = -.179, RAIL_U = .7535; // ray boyu 172 mm + 7 mm ped; ray ekseni (mantar ortası)
const RUST = [.8, .56, .4], lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };

/** Yarım kesit (mm): x dışa, y tabandan yukarı. */
const WEB = [[73.6, 11.5], [38, 14.9], [19, 21.6], [10.2, 32.5], [8.3, 58], [8.6, 96], [11.6, 117.5], [20, 124.2], [34.3, 129.6]], SIDE = [[36, 132], [35.6, 158], [34.4, 162.6], [31.6, 166.5], [27.4, 169.1]], FOOT = [[75, 0], [75, 9.6], [73.6, 11.5]], BAND = [[27.4, 169.1], [20, 170.8], [10, 171.7], [0, 172]];
/** Ray kesiti, track.js'teki sweep() için. side: −1 sol, +1 sağ ray; 1/40 içe eğiktir. → { head: parlak yuvarlanma şeridi, body: paslı yüzeyler } */
export function railStrips(side) {
  const P = (k, [x, y]) => { const u = k * x / 1000, v = y / 1000 - .172; return [side * RAIL_U + u - side * v / 40, v + side * u / 40]; }, both = (L, o) => [{ ...o, p: L.map(q => P(-1, q)) }, { ...o, p: L.slice().reverse().map(q => P(1, q)) }];
  return { head: [{ p: [...BAND.map(q => P(-1, q)), ...BAND.slice(0, -1).reverse().map(q => P(1, q))], smooth: true, c: [.95, .96, 1] }], body: [...both(FOOT, { c: [1.2, 1.02, .9] }), ...both(WEB, { smooth: true, c: [1.12, .98, .88] }), ...both([WEB[WEB.length - 1], SIDE[0]], { c: [.8, .72, .66] }), ...both(SIDE, { smooth: true, c: [.95, .84, .76] })] };
}

/** Üçgen listesini oyunun köşe düzenine çevirir (position, normal, uv, color; dizinli). */
function pack(pos, color, { crease = .5, uv = .9 } = {}) {
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g = toCreasedNormals(g, crease); const P = g.attributes.position, N = g.attributes.normal, n = P.count, T = new Float32Array(n * 2), C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.abs(N.getX(i)), b = Math.abs(N.getY(i)), c = Math.abs(N.getZ(i)); T.set(b >= a && b >= c ? [x * uv, z * uv] : a > c ? [z * uv, y * uv] : [x * uv, y * uv], i * 2); C.set(typeof color === 'function' ? color(x, y, z) : color, i * 3); }
  g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
}
const soupOf = g => { const q = g.index ? g.toNonIndexed() : g; return Array.from(q.attributes.position.array); };
/** x boyunca değişen kesit: st = [[x, [[z, y]…]]…]. Alınlar kapanır. */
function loftX(st) {
  const o = [], q = (x, p) => o.push(x, p[1], p[0]); for (let i = 0; i < st.length - 1; i++) { const [a, A] = st[i], [b, B] = st[i + 1]; for (let k = 0; k < A.length - 1; k++) { q(a, A[k]); q(b, B[k + 1]); q(b, B[k]); q(a, A[k]); q(a, A[k + 1]); q(b, B[k + 1]); } }
  for (const [e, r] of [[0, 1], [st.length - 1, 0]]) { const [x, A] = st[e]; for (let k = 1; k < A.length - 1; k++) { q(x, A[0]); q(x, A[r ? k + 1 : k]); q(x, A[r ? k : k + 1]); } } return o;
}
/** Üst kenarı pahlı kutu; merkezi (x, z), altı y. */
function slab(x, y, z, w, h, d, p = .003) {
  const o = [], R = (k, v) => [[-w / 2 + k, v, -d / 2 + k], [w / 2 - k, v, -d / 2 + k], [w / 2 - k, v, d / 2 - k], [-w / 2 + k, v, d / 2 - k]].map(a => [a[0] + x, a[1] + y, a[2] + z]), L = [R(0, 0), R(0, h - p), R(p, h)];
  for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; o.push(...L[i][k], ...L[i + 1][k], ...L[i + 1][l], ...L[i][k], ...L[i + 1][l], ...L[i][l]); } for (const k of [0, 2, 1, 0, 3, 2]) o.push(...L[2][k]); return o;
}

const B70 = [[0, .175, .077, .112], [.25, .1765, .079, .118], [.4, .187, .083, .137], [.54, .217, .086, .15], [.6, .233, .087, .15], [.6125, .233, .087, .15], [.6205, .214, .089, .15], [.8865, .214, .089, .15], [.895, .233, .087, .15], [.95, .232, .087, .15], [1.1, .217, .086, .15], [1.285, .197, .082, .146], [1.3, .186, .074, .138]];
const b70Color = (x, y) => { const d = Math.abs(Math.abs(x) - .757), k = .34 * Math.exp(-((d / .17) ** 2)), t = lerp(.62, 1, smooth(.05, .17, y - SEAT + .214)); return [.9 * t * lerp(1, RUST[0], k), .875 * t * lerp(1, RUST[1], k), .83 * t * lerp(1, RUST[2], k)]; };
/** B70 beton travers: boy 2600, taban 300, ray oturağı 214, orta 175 mm. far: uzak düzey, bağlantılar kutu olarak içindedir. */
export function sleeperB70(far = false) {
  const use = far ? [0, 3, 7, 11].map(i => B70[i]) : B70, sec = far ? (h, t, b) => [[-b, 0], [-t, h], [t, h], [b, 0]] : (h, t, b) => [[-b, 0], [-lerp(b, t, .5) - .004, h * .52], [-t - .007, h - .013], [-t + .006, h], [t - .006, h], [t + .007, h - .013], [lerp(b, t, .5) + .004, h * .52], [b, 0]], y0 = SEAT - .214;
  const st = [...use.slice(1).reverse().map(([x, ...k]) => [-x, k]), ...use.map(([x, ...k]) => [x, k])].map(([x, k]) => [x, sec(...k).map(([z, y]) => [z, y + y0])]), g = pack(loftX(st), b70Color, { crease: .42 }); return far ? mergeGeometries([g, fastenFar()]) : g;
}
/** Tünelde betona gömülü oturak: ray başına bir blok ve iki omuz. */
export function slabSeat(far = false) {
  const o = []; for (const r of [-1, 1]) { o.push(...slab(r * RAIL_U, -.3, 0, .6, SEAT + .3, .32, .012)); if (!far) for (const k of [-1, 1]) o.push(...slab(r * RAIL_U + k * .168, SEAT - .01, 0, .05, .029, .2, .008)); } const g = pack(o, x => { const k = .4 * Math.exp(-(((Math.abs(x) - RAIL_U) / .16) ** 2)); return [.62 * lerp(1, RUST[0], k), .6 * lerp(1, RUST[1], k), .565 * lerp(1, RUST[2], k)]; }); return far ? mergeGeometries([g, fastenFar()]) : g;
}

const each = f => { const L = []; for (const r of [-1, 1]) for (const k of [-1, 1]) L.push(f(r * (RAIL_U + .0043) + k * .105, -k)); return L; }; // her rayın iki yanı; yön raya doğrudur
/** W14 bağlantı, yakın düzey: Skl 14 yay, kılavuz plaka, tirfon ve ped; dört takım tek geometri. */
export function fastenW14() {
  const half = [[.0345, .0345, 0], [.0265, .0325, .0165], [.0115, .0285, .0205], [-.005, .0265, .0225], [-.022, .026, .0245], [-.0335, .0265, .034], [-.031, .0265, .0465], [-.018, .028, .054], [.002, .034, .0565], [.022, .0375, .0565], [.038, .034, .054], [.0475, .0295, .046], [.0485, .0282, .034]], pts = [...half.slice(1).reverse().map(([a, b, c]) => [a, b, -c]), ...half].map(p => new THREE.Vector3(...p)), clip = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 38, .0066, 5);
  const hex = new THREE.CylinderGeometry(.0195, .0205, .026, 6).translate(0, .051, 0), wash = new THREE.CylinderGeometry(.0235, .0245, .0045, 10).translate(0, .0358, 0), C = lin('#3b322d'), K = lin('#1d1e20'), B = lin('#6b402c');
  const flip = (a, d) => { if (d > 0) return a.slice(); const o = a.slice(); for (let i = 0; i < o.length; i += 3) { o[i] = -o[i]; o[i + 2] = -o[i + 2]; } return o; }, mv = (a, x) => { for (let i = 0; i < a.length; i += 3) { a[i] += x; a[i + 1] += SEAT; } return a; };
  const parts = [[soupOf(clip), C, 1.2], [[...slab(0, 0, 0, .0575, .0135, .116), ...slab(-.0215, 0, 0, .014, .0215, .116, .004)], K, .4], [[...soupOf(hex), ...soupOf(wash)], B, .5]], L = each((x, d) => parts.map(([a, c, cr]) => pack(mv(flip(a, d), x), c, { crease: cr, uv: 6 }))).flat();
  for (const r of [-1, 1]) L.push(pack(slab(r * (RAIL_U + .0043), SEAT, 0, .15, .0068, .18, .001), K)); return mergeGeometries(L);
}
/** Orta ve uzak düzey: plaka ve tirfon başı, kutu olarak. */
export function fastenMid(h = 1) { const o = [], t = []; each(x => { o.push(...slab(x, SEAT, 0, .07, .034 * h, .115, .008)); t.push(...slab(x, SEAT + .034 * h, 0, .034, .024, .034, .004)); return 0; }); return mergeGeometries([pack(o, lin('#2c2725')), pack(t, lin('#5c3a2a'))]); }
/** En uzak düzey: her yanda tek düz kutu. */
function fastenFar() { const o = []; each(x => { const a = slab(x, SEAT, 0, .06, .04, .1, 0); o.push(...a.slice(0, 72), ...a.slice(144)); return 0; }); return pack(o, lin('#33291f')); }
