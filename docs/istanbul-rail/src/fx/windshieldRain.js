// Ön cam yağmuru. Üç doku birlikte çalışır:
//   wiperMaskRT (512×512): buğu, yapışan damla dolgusu, ince su filmi ve lastik izi, damla tohumu. Silecek bu dokuyu siler.
//   dropRT: kopup koşan damlaların eğimi ve örtüsü (her kare yeniden çizilir).
//   trailRT: arkada kalan ıslak izler (yerinde söner).
// Son görüntü, camın kendi geometrisine oturan "windshieldRainPlane" üzerinde hesaplanır: arkadaki görüntü her damlada ters döner ve kırılır.
import { THREE } from '../core/jsmRegistry.js';
import { clamp, lerp } from '../core/util.js';
import { mulberry32 } from '../core/rng.js';
import { U } from '../core/materials.js';

export const RAIN_MODES = [{ name: 'Kapalı', k: 0 }, { name: 'Çiseleme', k: .3 }, { name: 'Orta', k: .62 }, { name: 'Sağanak', k: 1 }];
const LEVEL = { 'Ultra': { n: 240, w: 2048, h: 1024, scene: true }, 'Yüksek': { n: 230, w: 1024, h: 512, scene: true }, 'Orta': { n: 160, w: 1024, h: 512, scene: true }, 'Düşük': { n: 80, w: 512, h: 256, scene: false } };
/** Hava akımının yerçekimine oranı: 20 km/sa'te 0,2; 42'de denge; 80'de 3,6. */
export const airflow = kmh => 1.7 * (kmh / 55) ** 2;

const QUAD = 'varying vec2 vU; void main() { vU = uv; gl_Position = vec4( position.xy, 0., 1. ); }';
const SWEEP = `uniform vec4 uW[ 2 ]; uniform vec3 uSw; uniform int uNW; uniform vec2 uO, uS;
 /* lastiğin bu karede geçtiği halka dilimi; d: dilimin önündeki uzaklık (m), rr: yarıçap */
 float sweep( vec2 p, int i, out float lead, out float rr ) { vec2 q = p - uW[ i ].xy; rr = length( q ); float an = atan( q.y, q.x ), hw = .005 / max( rr, .05 ); lead = ( uSw.z > 0. ? an - uSw.y : uSw.x - an ) * rr; return smoothstep( uW[ i ].z - .004, uW[ i ].z + .002, rr ) * smoothstep( uW[ i ].w + .004, uW[ i ].w - .002, rr ) * step( uSw.x - hw, an ) * step( an, uSw.y + hw ); }`;
const MASK = `varying vec2 vU; uniform sampler2D uPrev, uDrop; uniform float uDt, uRain, uAir, uSeed, uMove; ${SWEEP}
 float h2( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
 void main() { vec4 m = texture2D( uPrev, vU ); vec2 p = uO + vU * uS; float dry = 1. - min( uRain * 8., 1. ), air = min( uAir, 4. );
  float cap = .25 + .75 * uRain; m.r += uDt * ( m.r < cap ? uRain * ( .07 + .2 * uRain ) * ( 1. + air * .15 ) : 0. ) - uDt * dry * m.r * ( .05 + .05 * air );
  float gc = .42 + .58 * uRain - .1 * min( air, 2. ); m.g += uDt * ( m.g < gc ? uRain * ( .05 + .19 * uRain ) : m.g > gc + .02 ? - .05 * uRain : 0. ) - uDt * dry * ( .012 + .016 * air );
  m.b *= exp( - uDt * mix( .95, .16, smoothstep( .3, .8, m.b ) ) * ( 1. + dry + air * .3 ) );
  float c = texture2D( uDrop, vU ).a; m.r *= 1. - .8 * c; if ( c > .3 ) { m.g = 0.; m.a = h2( vU * 91.7 + uSeed ); }
  if ( uMove > .5 ) for ( int i = 0; i < 2; i ++ ) { if ( i >= uNW ) break; float ld, rr, k = sweep( p, i, ld, rr ), wet = clamp( m.r * 2. + m.g + uRain, 0., 1. );
   /* lastiğin önüne yığılan su: kol dönünce ve dış yayda ince bir boncuk olarak kalır */
   float inR = smoothstep( uW[ i ].z, uW[ i ].z + .03, rr ) * step( rr, uW[ i ].w + .002 ); m.b = max( m.b, wet * .95 * inR * step( 0., ld ) * smoothstep( .013, .004, ld ) );
   float ring = smoothstep( .009, .003, abs( rr - uW[ i ].w - .005 ) ) * step( - .01, - ld ) * step( - uW[ i ].w * ( uSw.y - uSw.x ) - .02, ld ); m.b = max( m.b, ring * wet * ( .5 + .5 * h2( floor( p * 160. ) ) ) );
   if ( k > 0. ) { float nick = pow( h2( vec2( floor( rr * 330. ), 3.7 ) ), 9. ); m.r *= 1. - k; m.g *= 1. - k; m.b = mix( m.b, wet * ( .13 + .55 * nick ), k ); m.a = mix( m.a, h2( floor( p * 400. ) * .013 + uSeed ), step( .5, k ) ); } }
  gl_FragColor = clamp( m, 0., 1. ); }`;
// yerinde sönme: hedef × alfa; silinen dilimde alfa sıfır
const FADE = `varying vec2 vU; uniform float uDt, uMove, uFade; ${SWEEP} void main() { vec2 p = uO + vU * uS; float e = 1.; if ( uMove > .5 ) for ( int i = 0; i < 2; i ++ ) { if ( i >= uNW ) break; float a, b; e *= 1. - sweep( p, i, a, b ); } gl_FragColor = vec4( 0., 0., 0., e * exp( - uDt * uFade ) ); }`;
const HEADV = `attribute vec4 aP, aQ; varying vec2 vL; varying vec3 vI; uniform vec2 uO, uS; void main() { float L = 1. + aQ.y; vec2 d = aQ.zw, n = vec2( - d.y, d.x ), c = position.xy; float al = c.y > 0. ? 1.25 : - L * 1.1; vL = vec2( c.x * 1.25, al * step( .01, abs( c.y ) ) ); vec2 p = aP.xy + ( n * vL.x + d * vL.y ) * aQ.x; vI = vec3( L, d ); gl_Position = vec4( ( p - uO ) / uS * 2. - 1., 0., 1. ); }`;
const HEADF = `varying vec2 vL; varying vec3 vI; void main() { float a = vL.y, t = a > 0. ? a : a / vI.x, w = a > 0. ? sqrt( max( 1. - a * a, 0. ) ) : pow( max( 1. + t, 0. ), .62 ) * ( 1. - .18 * sin( - t * 3.14 ) ); if ( w <= 0. ) discard; float b = vL.x / max( w, .001 ), e = max( abs( b ), a > 0. ? length( vL ) : abs( b ) ), aa = fwidth( vL.x ) / max( w, .15 ) * 1.3, c = smoothstep( 1., 1. - clamp( aa, .06, .7 ), e ); if ( c <= 0. ) discard; float sh = a > 0. ? 1. : 1. + t * .45; vec2 s = vec2( - vI.z, vI.y ) * b * sh + vI.yz * ( a > 0. ? a : t * .35 ); gl_FragColor = vec4( s * c, ( 1. - e * e ) * sh * c, c ); }`;
const TRAILV = `attribute vec4 aP, aQ; attribute float aB; varying vec2 vL; varying float vB, vR; uniform vec2 uO, uS; void main() { vec2 a = aP.xy, b = aP.zw, d = a - b; float l = length( d ); d = l > 1e-6 ? d / l : vec2( 0., 1. ); vec2 n = vec2( - d.y, d.x ); float R = aQ.x * aB; vec2 p = mix( b, a, step( 0., position.y ) ) + ( n * position.x + d * position.y ) * R; vL = vec2( position.x, 0. ); vB = aB; vR = position.y; gl_Position = vec4( ( p - uO ) / uS * 2. - 1., 0., 1. ); }`;
const TRAILF = `varying vec2 vL; varying float vB, vR; void main() { if ( vB <= 0. ) discard; float q = clamp( 1. - vL.x * vL.x, 0., 1. ); gl_FragColor = vec4( q * min( 1., .35 + vB * .75 ) ); }`;

const GLASSV = `varying vec3 vL; void main() { vL = position; vec4 mv = modelViewMatrix * vec4( position, 1. ); gl_Position = projectionMatrix * mv; }`;
const GLASSF = `varying vec3 vL; uniform sampler2D uMask, uDrop, uTrail, uSc; uniform vec2 uO, uS, uRes, uTx; uniform vec3 uEye, uSky, uGnd; uniform vec4 uGp[ 4 ]; uniform vec3 uGc[ 4 ]; uniform float uAir, uHw, uFlip, uLens, uGlint;
 vec4 h4( vec2 p ) { vec4 q = fract( vec4( p.xyxy ) * vec4( .1031, .1030, .0973, .1099 ) ); q += dot( q, q.wzxy + 33.33 ); return fract( ( q.xxyz + q.yzzw ) * q.zywx ); }
 /* yerçekimi + hava akımı: 20 km/sa altında aşağı, 42'nin üstünde camın ortasından yukarı ve dışarı */
 vec2 force( vec2 p ) { vec2 c = ( p - uO ) / uS * 2. - 1.; return normalize( vec2( c.x * 1.3, .8 + .35 * c.y ) ) * uAir - vec2( 0., 1. ); }
 /* tek katman yapışan damla: hücre, doluluk ve tohum damlanın merkezinden okunur; böylece damla ya bütündür ya yoktur */
 void stuck( vec2 p, float of, float cs, float rm, float den, float rot, vec2 F, inout vec2 s, inout float cov, inout float ht, inout float pr ) {
  float sa = sin( rot ), ca = cos( rot ); mat2 M = mat2( ca, sa, - sa, ca ); vec2 g = M * ( p + of ) / cs, id = floor( g ); vec4 h = h4( id + rot * 57.3 ); vec2 ce = id + .5 + ( h.xy - .5 ) * .34, pc = ( ce * cs ) * M - of;
  vec2 uv = ( pc - uO ) / uS; if ( uv != clamp( uv, 0., 1. ) ) return; vec4 m = texelFetch( uMask, ivec2( uv * vec2( textureSize( uMask, 0 ) ) ), 0 ); float seed = fract( h.z + m.a * 7.31 ), gr = clamp( ( m.g - seed / den ) * 3.5, 0., 1. ); if ( gr <= 0. ) return;
  float sd2 = fract( h.w + m.a * 3.17 ); vec2 j = vec2( fract( seed * 17.3 + m.a * 5. ), fract( sd2 * 23.7 ) ) - .5; vec2 q = ( g - ce - j * .2 ) * cs, d = M * ( F / max( length( F ), .001 ) ); float fl = clamp( length( F ), 0., 3. ), R = rm * mix( .34, 1., sd2 * sd2 ) * ( .45 + .55 * gr ) * ( 1. - .12 * fl ), al = dot( q, d ), ac = dot( q, vec2( - d.y, d.x ) ), st = 1. + .22 * fl * sd2;
  al = al / st + R * .1 * fl; ac *= 1. + .3 * clamp( - al / R, - .6, 1. ) * min( fl, 1.5 ) * .7; vec2 e = vec2( ac, al ); float l = length( e ); if ( l > R * 1.5 ) return; vec2 u = e / max( l, 1e-6 ); float a1 = h.x * 6.28 + m.a * 9., rr = R * ( 1. + .11 * ( ( u.x * u.x - u.y * u.y ) * cos( a1 ) + 2. * u.x * u.y * sin( a1 ) ) + .07 * ( u.x * ( u.x * u.x - 3. * u.y * u.y ) ) * cos( a1 * 1.7 ) );
  float k = l / rr, aa = clamp( fwidth( p.x ) * 1.6 / rr, .04, .6 ), c = smoothstep( 1., 1. - aa, k ); if ( c <= cov * .5 ) return; vec2 w = u * min( k, 1. ); s = ( w.x * vec2( - d.y, d.x ) + w.y * d ) * M; /* cam eksenine geri */ cov = max( cov, c ); ht = 1. - k * k; pr = seed * 1.7 * smoothstep( .001, .005, rr ); }
 void main() { vec2 p = vL.xy, uv = ( p - uO ) / uS; vec4 m = texture2D( uMask, uv ); vec2 F = force( p ), s = vec2( 0. ); float c = 0., ht = 0., pr = 1.;
  #if KAT > 2
   stuck( p, 0., .0145, .0036, .95, .7, F, s, c, ht, pr );
  #endif
  stuck( p, 3.1, .029, .0068, .85, .31, F, s, c, ht, pr ); stuck( p, 7.7, .056, .0112, .62, .12, F, s, c, ht, pr );
  vec4 d = texture2D( uDrop, uv ); if ( d.a > .01 ) { float k = d.a; s = mix( s, d.rg / d.a, step( c * .5, k ) ); ht = mix( ht, d.b / d.a, k ); pr = mix( pr, 1.1, k ); c = max( c, k ); }
  /* ıslak iz ve film: yükseklikten eğim */
  float t = texture2D( uTrail, uv ).r; vec2 g = vec2( texture2D( uTrail, uv + vec2( uTx.x, 0. ) ).r - texture2D( uTrail, uv - vec2( uTx.x, 0. ) ).r, texture2D( uTrail, uv + vec2( 0., uTx.y ) ).r - texture2D( uTrail, uv - vec2( 0., uTx.y ) ).r );
  float tc = smoothstep( .14, .34, t ), fb = m.b; vec2 gb = vec2( dFdx( fb ), dFdy( fb ) ); vec2 fs = ( - g * 1.1 ) * tc * ( 1. - c ); float mist = m.r * ( 1. - tc * .9 ) * ( 1. - smoothstep( .1, .5, fb ) * .6 );
  vec2 vd = vec2( p.x - uEye.x, p.y - uEye.y ) / max( uEye.z - vL.z, .15 ); float r = length( s ), hf = c * ( 1. - r * r * .35 ); vec2 ns = mix( fs, s, c );
  float wob = h4( floor( p * 420. ) ).x;
 #if SAHNE
  vec2 su = gl_FragCoord.xy / uRes, ax = vec2( uRes.y / uRes.x * uFlip, 1. ); float lod = mist * 4.6; vec3 b0;
  if ( lod < .12 ) b0 = textureLod( uSc, su + fs * .03 * ax, 0. ).rgb; else { vec2 q = exp2( lod ) * .55 / uRes; b0 = .25 * ( textureLod( uSc, su + q * vec2( .7, .3 ), lod ).rgb + textureLod( uSc, su + q * vec2( - .3, .7 ), lod ).rgb + textureLod( uSc, su + q * vec2( - .7, - .3 ), lod ).rgb + textureLod( uSc, su + q * vec2( .3, - .7 ), lod ).rgb ); vec2 mw = ( vec2( wob, fract( wob * 7.7 ) ) - .5 ) * .012 * mist; b0 = mix( b0, textureLod( uSc, su + mw * ax, 1. ).rgb, .32 ); }
  vec3 col = mix( b0, b0 * .93 + uSky * .07, mist ); col *= 1. + length( fs ) * .25 * sign( fs.y );
  col = mix( col, col * .86 + uSky * .05, smoothstep( .35, .9, fb ) * .8 );
  vec2 rf = su - s * uLens * ax * ( .55 + .45 * r ); rf = 1. - abs( 1. - abs( rf ) ); vec3 rc = textureLod( uSc, rf, 2.2 ).rgb; rc *= mix( 1.08, .26, smoothstep( .58, 1., r ) ); rc += uSky * .10 * smoothstep( .1, .9, - s.y ) * smoothstep( 1., .6, r );
  float al = clamp( max( max( c, mist * 5. ), max( tc, fb * 4. ) ), 0., 1. ); col = mix( col, rc, c );
 #else
  vec3 rc = mix( uSky, uGnd, smoothstep( - .5, .6, s.y * ( uFlip > 0. ? 1. : - 1. ) ) ) * mix( 1.15, .16, smoothstep( .45, 1., r ) ), col = mix( uSky * .9, rc, clamp( c + tc * .3, 0., 1. ) ); float al = clamp( max( c * mix( .46, .94, smoothstep( .3, .95, r ) ), max( mist * .17 * ( .9 + .2 * wob ), max( tc * .16, fb * .2 ) ) ), 0., 1. );
 #endif
  /* parıltı: her ışık, merceğin ters çevirdiği noktada küçük ve keskin görünür */
  vec3 gl = vec3( 0. ); if ( c > .3 ) for ( int i = 0; i < 4; i ++ ) { if ( uGp[ i ].w <= 0. ) continue; vec3 L = uGp[ i ].xyz - vL; L.z = - L.z; vec2 dl = L.xy / max( L.z, length( L ) * .12 ) - vd; float q = length( dl ); vec2 sp = - dl * .75; float sl = length( sp ); sp *= min( 1., .7 / max( sl, .001 ) ); gl += uGc[ i ] * uGp[ i ].w * smoothstep( .3, .06, length( s - sp ) ) / ( 1. + q * q * .5 ); }
  gl *= uGlint * c * pr; col += gl; al = clamp( al + dot( gl, vec3( .3 ) ), 0., 1. ); if ( al < .004 ) discard; gl_FragColor = vec4( col, al );
 #if SAHNE == 0
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 #endif
 }`;

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
export class WindshieldRain {
  constructor(engine) {
    this.e = engine; this.r = engine.renderer; this.mode = 0; this.rain = 0; this.wet = 0; this.lag = 0; this.rng = mulberry32(3421); this.D = []; this.cap = 240; this.seed = 0; this.active = false; this.cam = new THREE.Camera(); this.stats = { drops: 0, ms: 0, scene: false };
    const A = (n, k) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage), ig = (pos, ix) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ix); g.setAttribute('aP', this.aP); g.setAttribute('aQ', this.aQ); g.setAttribute('aB', this.aB); g.instanceCount = 0; return g; }; this.aP = A(this.cap, 4); this.aQ = A(this.cap, 4); this.aB = A(this.cap, 1);
    const O = this.O = { value: new THREE.Vector2() }, S = this.Sz = { value: new THREE.Vector2(1, 1) }; this.sw = { uW: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uSw: { value: new THREE.Vector3() }, uNW: { value: 0 }, uMove: { value: 0 }, uO: O, uS: S };
    this.gHead = ig([-1, -1, 0, 1, -1, 0, 1, 0, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3, 3, 2, 4, 3, 4, 5]); this.gTrail = ig([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3]); const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2)); this.tri = tri;
    const sm = (v, f, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, ...o }), mk = (g, m) => { const h = new THREE.Mesh(g, m); h.frustumCulled = false; const s = new THREE.Scene(); s.add(h); s.matrixWorldAutoUpdate = false; return s; }, over = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };
    this.uM = { uPrev: { value: null }, uDrop: { value: null }, uDt: { value: 0 }, uRain: { value: 0 }, uAir: { value: 0 }, uSeed: { value: 0 }, ...this.sw }; this.sMask = mk(tri, sm(QUAD, MASK, this.uM)); this.uF = { uDt: this.uM.uDt, uFade: { value: .6 }, ...this.sw }; this.sFade = mk(tri, sm(QUAD, FADE, this.uF, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor })); this.sHead = mk(this.gHead, sm(HEADV, HEADF, { uO: O, uS: S }, over)); this.sTrail = mk(this.gTrail, sm(TRAILV, TRAILF, { uO: O, uS: S }, { transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    this.uG = { uMask: { value: null }, uDrop: { value: null }, uTrail: { value: null }, uSc: { value: null }, uO: O, uS: S, uRes: { value: new THREE.Vector2(1, 1) }, uTx: { value: new THREE.Vector2() }, uEye: { value: new THREE.Vector3() }, uSky: { value: new THREE.Vector3() }, uGnd: { value: new THREE.Vector3() }, uGp: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uGc: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uAir: this.uM.uAir, uHw: { value: 1 }, uFlip: { value: 1 }, uLens: { value: .3 }, uGlint: { value: 1 } };
    this.glassMat = (sc, kat) => { const k = sc + '|' + kat; this.mats = this.mats || {}; return this.mats[k] = this.mats[k] || new THREE.ShaderMaterial({ name: 'cam-yağmuru', vertexShader: GLASSV, fragmentShader: GLASSF, uniforms: this.uG, defines: { SAHNE: sc ? 1 : 0, KAT: kat }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: !sc }); };
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.glassMat(false, 2)); this.mesh.name = 'windshieldRainPlane'; this.mesh.renderOrder = 60; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.mesh.onBeforeRender = () => this.grab();
  }
  /** Kalite değişince hedefler yeniden kurulur. */
  quality(q) {
    const L = LEVEL[q.name] || LEVEL.Orta; if (this.L === L) return; this.L = L; this.free(); const half = this.r.extensions.has('EXT_color_buffer_float') || this.r.extensions.has('EXT_color_buffer_half_float'), o = { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }, rt = (w, h, n) => { const t = new THREE.WebGLRenderTarget(w, h, o); t.texture.name = n; return t; };
    this.maskA = rt(512, 512, 'wiperMaskRT'); this.maskB = rt(512, 512, 'wiperMaskRT-b'); this.dropRT = rt(L.w, L.h, 'dropRT'); this.trailRT = rt(L.w, L.h, 'trailRT'); this.uG.uTx.value.set(1.4 / L.w, 1.4 / L.h); this.half = half; this.wipe0();
  }
  free() { for (const k of ['maskA', 'maskB', 'dropRT', 'trailRT', 'sc']) if (this[k]) { this[k].dispose(); this[k] = null; } if (this.fb) { this.fb.dispose(); this.fb = null; } }
  /** Bütün dokuları sıfırlar: kuru cam. */
  wipe0() { const r = this.r, t = r.getRenderTarget(), c = new THREE.Color(), a = r.getClearAlpha(); r.getClearColor(c); r.setClearColor(0, 0); for (const k of ['maskA', 'maskB', 'dropRT', 'trailRT']) { r.setRenderTarget(this[k]); r.clear(true, false, false); } r.setRenderTarget(t); r.setClearColor(c, a); this.D.length = 0; }
  /** Camı trenin gerçek ön cam parçasından kurar; yalnız öne bakan yüzler alınır ve 4 mm dışarı kaydırılır. */
  setTrain(T) {
    this.T = T; const g = T.kit.g('oncam', 'dc'), P = g.attributes.position, I = g.index, pos = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(); for (let i = 0; i < I.count; i += 3) { a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)); c.fromBufferAttribute(P, I.getX(i + 2)); n.subVectors(b, a).cross(_v.subVectors(c, a)); const l = n.length(); if (l < 1e-9 || n.z / l > -.3) continue; n.multiplyScalar(.004 / l); for (const q of [a, b, c]) pos.push(q.x + n.x, q.y + n.y, q.z + n.z); }
    this.mesh.geometry.dispose(); const G = this.mesh.geometry = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); G.computeBoundingBox(); const B = this.box = G.boundingBox; this.O.value.set(B.min.x - .02, B.min.y - .02); this.Sz.value.set(B.max.x - B.min.x + .04, B.max.y - B.min.y + .04); this.cx = (B.min.x + B.max.x) / 2; this.hw = (B.max.x - B.min.x) / 2; this.cy = (B.min.y + B.max.y) / 2; this.hh = (B.max.y - B.min.y) / 2;
    const W = T.wip.d; this.sw.uNW.value = W.piv.length; W.piv.forEach((p, i) => this.sw.uW.value[i].set(p[0], p[1], W.r0, W.r1)); T.group.add(this.mesh); this.wet = 0; this.rain = 0; if (this.maskA) this.wipe0();
  }
  setMode(i) { this.mode = (i + RAIN_MODES.length) % RAIN_MODES.length; return RAIN_MODES[this.mode]; }
  get k() { return RAIN_MODES[this.mode].k; }
  /** Kuru cama bir anda su serper (yer altı hattına ıslak çıkan tren). */
  splash(k) { this.wet = 1; this.burst = Math.max(this.burst || 0, 5 * k); }
  force(x, y, air) { const a = (x - this.cx) / this.hw, b = (y - this.cy) / this.hh, dx = a * 1.3, dy = .8 + .35 * b, l = Math.hypot(dx, dy); return [dx / l * air, dy / l * air - 1]; }
  /** Koşan damlaların fiziği: yapışma, yerçekimi, hava akımı, salınım, birleşme, iz bırakma. */
  physics(dt, air, wip) {
    const D = this.D, R = this.rng, B = this.box, want = Math.round(Math.min(this.L.n, this.cap) * this.rain * clamp(.3 + air * .25, .3, 1)); let add = Math.min(want - D.length, Math.ceil(dt * 60 * (this.rain * (.25 + air * .35)) * (.3 + R() * 1.4) * .5)); if (this.rain < .02) add = 0; while (add-- > 0) D.push({ x: lerp(B.min.x, B.max.x, R()), y: lerp(B.min.y + .05, B.max.y, R() ** (air > 1 ? 1.4 : .7)), r: .0042 + R() ** 3 * .005, vx: 0, vy: 0, st: R() * 1.2, ph: R() * 6.28, w: 0, bd: 0, dx: 0, dy: -1, px: 0, py: 0 });
    const W = this.sw.uW.value, nw = this.sw.uNW.value, N = (x, y) => .5 + .25 * Math.sin(x * 61 + y * 23) + .25 * Math.sin(y * 87 - x * 37); let n = 0;
    for (let i = D.length - 1; i >= 0; i--) {
      const q = D[i]; q.px = q.x; q.py = q.y; q.st -= dt; q.r += this.rain * dt * .0006; const [fx, fy] = this.force(q.x, q.y, air), f = Math.hypot(fx, fy), rk = q.r / .006, ad = (.42 + .62 * N(q.x, q.y)) / Math.max(.5, rk), sp0 = Math.hypot(q.vx, q.vy), th = sp0 > .004 ? ad * .55 : ad; let vt = q.st > 0 || f < th ? 0 : (f - th) * .17 * (1 + Math.min(air, 6) * .3) * Math.min(1.9, rk); vt = Math.min(vt, 2.6); q.ph += dt * (1.3 + sp0 * 9); const wa = Math.sin(q.ph) * .55 + Math.sin(q.ph * 2.3 + 1) * .35, ms = .42 / (1 + sp0 * 3.2), ux = fx / (f || 1), uy = fy / (f || 1), tx = (ux - uy * wa * ms) * vt, ty = (uy + ux * wa * ms) * vt, k = 1 - Math.exp(-dt * (vt > sp0 ? 6 : 11)); q.vx += (tx - q.vx) * k; q.vy += (ty - q.vy) * k; q.x += q.vx * dt; q.y += q.vy * dt; const sp = Math.hypot(q.vx, q.vy), ds = sp * dt; if (sp > .002) { const e = 1 - Math.exp(-dt * 14); q.dx += (q.vx / sp - q.dx) * e; q.dy += (q.vy / sp - q.dy) * e; const l = Math.hypot(q.dx, q.dy) || 1; q.dx /= l; q.dy /= l; } q.r *= Math.exp(-ds * (.75 - .45 * this.rain)); q.w -= ds; if (q.w <= 0) { q.w = .006 + R() * .02; q.bd = R() < .24 ? 0 : .32 + R() * .5; } if (this.rain < .05) q.r -= dt * (.00006 + .00012 * Math.min(air, 4));
      let dead = q.r < .0028 || q.x < B.min.x - .03 || q.x > B.max.x + .03 || q.y < B.min.y - .02 || q.y > B.max.y + .03; if (wip.moved && !dead) for (let j = 0; j < nw; j++) { const a = q.x - W[j].x, b = q.y - W[j].y, rr = Math.hypot(a, b), an = Math.atan2(b, a); if (rr > W[j].z - .004 && rr < W[j].w + .004 && an > wip.lo - .012 / rr && an < wip.hi + .012 / rr) dead = true; } if (dead) { D[i] = D[D.length - 1]; D.pop(); continue; }
      for (let j = (i * 7 + this.tick) % 3; j < D.length; j += 3) { const o = D[j]; if (o === q || o.r > q.r) continue; const a = o.x - q.x, b = o.y - q.y, c = (o.r + q.r) * .85; if (a * a + b * b < c * c) { q.r = Math.min(.0125, Math.cbrt(q.r ** 3 + o.r ** 3)); q.st = Math.min(q.st, .05); o.r = 0; } }
    }
    if (wip.ev && this.rain + this.wet * .3 > .05) for (let j = 0; j < nw; j++) for (let i = Math.round(2 + 7 * this.rain); i > 0 && D.length < this.L.n; i--) { const an = (wip.ev === 'don' ? wip.d.a1 + .03 : wip.d.a0 - .03), rr = lerp(W[j].z, W[j].w, R()), x = W[j].x + Math.cos(an) * rr, y = W[j].y + Math.sin(an) * rr; if (y > B.min.y + .02) D.push({ x, y, r: .005 + R() * .004, vx: 0, vy: 0, st: R() * .5, ph: R() * 6, w: 0, bd: .5, dx: 0, dy: -1, px: x, py: y }); }
    const P = this.aP.array, Q = this.aQ.array, E = this.aB.array; for (const q of D) { if (n >= this.cap) break; const sp = Math.hypot(q.vx, q.vy); P[4 * n] = q.x; P[4 * n + 1] = q.y; P[4 * n + 2] = q.px; P[4 * n + 3] = q.py; Q[4 * n] = Math.max(0, q.r); Q[4 * n + 1] = .18 + Math.min(sp * 7, 7); Q[4 * n + 2] = q.dx; Q[4 * n + 3] = q.dy; E[n] = sp > .003 ? q.bd : 0; n++; } this.gHead.instanceCount = this.gTrail.instanceCount = n; this.aP.needsUpdate = this.aQ.needsUpdate = this.aB.needsUpdate = true; this.stats.drops = n; this.tick = (this.tick || 0) + 1;
  }
  /** o: { kmh, tunnel (0–1), cab, near, wip, lights:[{p (dünya), c:[r,g,b], k}], night } */
  update(dt, o) {
    const T = this.T, r = this.r; if (!T || !this.L) return; const t0 = performance.now(), goal = this.k * (1 - clamp(o.tunnel, 0, 1)); this.rain += (goal - this.rain) * (1 - Math.exp(-dt / 1.1)); if (this.rain < .002 && goal === 0) this.rain = 0; if (this.burst > 0) { this.burst -= dt * 5; this.rain = Math.max(this.rain, 1); } const air = airflow(o.kmh); this.wet = this.rain > .01 ? 1 : Math.max(0, this.wet - dt * (.011 + .012 * Math.min(air, 4)));
    if (this.wet <= 0) { if (this.active) { this.active = false; this.mesh.visible = false; this.wipe0(); } return; } this.active = true; if (!o.cab && !o.near) { this.lag = Math.min(20, this.lag + dt); this.mesh.visible = false; return; }
    const step = Math.min(dt + this.lag, 20), h = Math.min(dt, .05), big = this.lag > .5; this.lag = 0; this.physics(h, air, o.wip); const wr = this.burst > 0 ? 6 : 1, s = this.sw, rt = r.getRenderTarget(), ac = r.autoClear, tm = r.toneMapping; this.seed = (this.seed + .6180339) % 1; this.uM.uDt.value = big ? step : dt * wr; this.uM.uRain.value = this.rain; this.uM.uAir.value = air; this.uM.uSeed.value = this.seed * 10; s.uMove.value = o.wip.moved ? 1 : 0; s.uSw.value.set(o.wip.lo, o.wip.hi, o.wip.way); this.uF.uFade.value = this.rain > .05 ? .55 - .2 * this.rain : .35; r.autoClear = false;
    r.setRenderTarget(this.dropRT); const cc = r.getClearColor(_cc), ca = r.getClearAlpha(); r.setClearColor(0, 0); r.clear(true, false, false); r.setClearColor(cc, ca); r.render(this.sHead, this.cam); r.setRenderTarget(this.trailRT); r.render(this.sFade, this.cam); r.render(this.sTrail, this.cam); this.uM.uPrev.value = this.maskA.texture; this.uM.uDrop.value = this.dropRT.texture; r.setRenderTarget(this.maskB); r.render(this.sMask, this.cam); [this.maskA, this.maskB] = [this.maskB, this.maskA]; r.setRenderTarget(rt); r.autoClear = ac; void tm;
    const G = this.uG, M = this.mesh; G.uMask.value = this.maskA.texture; G.uDrop.value = this.dropRT.texture; G.uTrail.value = this.trailRT.texture; M.visible = true; M.matrix.copy(T.body[0]); M.matrixWorldNeedsUpdate = true; T.local(0, this.e.camera.position, G.uEye.value); G.uFlip.value = G.uEye.value.z > this.box.min.z + .1 ? 1 : -1; if (G.uFlip.value < 0) G.uEye.value.z = this.box.min.z + 2; const sc = this.L.scene && o.cab; this.stats.scene = sc; this.target(sc); M.material = this.glassMat(sc, this.L.scene ? 3 : 2);
    const f = U.fog.dis.value, k = lerp(1, .05, clamp(o.tunnel, 0, 1)); G.uSky.value.set(f.x, f.y, f.z).multiplyScalar(k * (sc && !this.hdr ? .55 : 1.1)); G.uGnd.value.set(f.x * .22, f.y * .22, f.z * .2).multiplyScalar(k); G.uGlint.value = sc && !this.hdr ? .8 : 1.4;
    for (let i = 0; i < 4; i++) { const l = o.lights[i], p = G.uGp.value[i]; if (!l) { p.w = 0; continue; } T.local(0, _w.copy(l.p), _w); p.set(_w.x, _w.y, _w.z, _w.z < this.box.min.z - .4 || G.uFlip.value < 0 ? l.k : 0); G.uGc.value[i].set(...l.c); } this.stats.ms = performance.now() - t0;
  }
  /** Arkadaki görüntünün kopyası için hedef: son işleme varsa HDR, yoksa ekran kopyası. */
  target(on) { const e = this.e, c = e.composer && e.q.bloom ? e.composer.renderTarget1 : null; this.hdr = !!c; if (!on) return; const w = c ? c.width : e.canvasW(), h = c ? c.height : e.canvasH(); this.uG.uRes.value.set(w, h); if (c) { if (!this.sc || this.sc.width !== w || this.sc.height !== h) { if (this.sc) this.sc.dispose(); this.sc = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.sc.texture.name = 'yağmur-sahne'; this.r.initRenderTarget(this.sc); } this.uG.uSc.value = this.sc.texture; } else { if (!this.fb || this.fb.image.width !== w || this.fb.image.height !== h) { if (this.fb) this.fb.dispose(); this.fb = new THREE.FramebufferTexture(w, h); this.fb.generateMipmaps = true; this.fb.minFilter = THREE.LinearMipmapLinearFilter; this.fb.magFilter = THREE.LinearFilter; this.fb.name = 'yağmur-ekran'; } this.uG.uSc.value = this.fb; } }
  /** Camdan hemen önce çizilmiş her şeyi dokuya alır (çok örnekli hedefte doğrudan çözülür). */
  grab() {
    if (this.mesh.material.defines.SAHNE !== 1) return; const r = this.r, cur = r.getRenderTarget(); if (!cur) { if (this.fb) r.copyFramebufferToTexture(this.fb); return; } if (!this.sc) return; const gl = r.getContext(), S = r.state, p = r.properties, a = p.get(cur), src = a.__webglMultisampledFramebuffer || a.__webglFramebuffer, dst = p.get(this.sc).__webglFramebuffer;
    S.bindFramebuffer(gl.READ_FRAMEBUFFER, src); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst); gl.blitFramebuffer(0, 0, cur.width, cur.height, 0, 0, this.sc.width, this.sc.height, gl.COLOR_BUFFER_BIT, gl.NEAREST); S.bindFramebuffer(gl.READ_FRAMEBUFFER, null); S.bindFramebuffer(gl.FRAMEBUFFER, src); S.activeTexture(gl.TEXTURE0); S.bindTexture(gl.TEXTURE_2D, p.get(this.sc.texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); S.unbindTexture();
  }
  /** Silme sınaması: tam ıslak bir maskede bütün yayı süpürür; yayın içi, dışı ve kenar boncuğu okunur. Görünen maskeye dokunmaz. */
  selfTest() {
    if (!this.L || !this.T) return null; const r = this.r, s = this.sw, W = this.T.wip.d, rt = r.getRenderTarget(), sv = [s.uMove.value, s.uSw.value.clone(), this.uM.uDt.value, this.uM.uRain.value, this.uM.uPrev.value]; if (!this.white) { this.white = new THREE.DataTexture(new Uint8Array([255, 255, 0, 128]), 1, 1); this.white.needsUpdate = true; } s.uMove.value = 1; s.uSw.value.set(W.a0, W.a1, 1); this.uM.uDt.value = 0; this.uM.uRain.value = 1; this.uM.uPrev.value = this.white; this.uM.uDrop.value = this.dropRT.texture; r.setRenderTarget(this.maskB); r.render(this.sMask, this.cam); r.setRenderTarget(rt); [s.uMove.value, , this.uM.uDt.value, this.uM.uRain.value, this.uM.uPrev.value] = sv; s.uSw.value.copy(sv[1]);
    const am = (W.a0 + W.a1) / 2, [px, py] = W.piv[W.piv.length - 1], at = (q, a = am) => this.probe(px + Math.cos(a) * q, py + Math.sin(a) * q, this.maskB); return { in: at((W.r0 + W.r1) / 2 + .1), out: at(W.r1 + .035), edge: at((W.r0 + W.r1) / 2 + .15, W.a1 + .007 / ((W.r0 + W.r1) / 2 + .15)) };
  }
  /** Maskeden tek nokta okur (öz denetim ve sınama). */
  probe(x, y, t = this.maskA) { const u = (x - this.O.value.x) / this.Sz.value.x, v = (y - this.O.value.y) / this.Sz.value.y, b = this.half ? new Uint16Array(4) : new Uint8Array(4); this.r.readRenderTargetPixels(t, Math.floor(u * 512), Math.floor(v * 512), 1, 1, b); return Array.from(b, q => this.half ? THREE.DataUtils.fromHalfFloat(q) : q / 255); }
}
const _cc = new THREE.Color();
