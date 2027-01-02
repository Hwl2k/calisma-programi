// Eski modellerin köşe verisini (renk, pürüz, metal, ışıma, ayrıntı katmanı, AO) Three.js PBR zincirine bağlayan malzemeler.
import { THREE } from '../core/jsmRegistry.js';
import { patch, glass } from '../core/materials.js';
import { detailArray } from '../world/pbrTextureAtlas.js';

const SRC = { 1: 0, 2: 1, 5: 2, 7: 3 }; // eski ayrıntı katmanı → dizi doku katmanı
export const UD = { uDet: { value: null }, uDt: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, 1, 0, 0)) } };
/** Ayrıntı tablosu: [katman, ölçek, renk payı, kabartma payı]. */
export function setDetail(list) { UD.uDet.value = UD.uDet.value || detailArray(); list.forEach((d, i) => UD.uDt.value[i].set(SRC[d[0]] ?? 0, d[1], d[0] === 0 ? 0 : d[2], d[3])); }

export const VERT_PARS = 'attribute vec4 _renk, _pbr, _par, aDur; varying vec3 vRk, vEk; varying vec4 vPb; varying vec2 vDu;\n';
/** Kapı kanadı: önce 75 mm dışarı, sonra gövde boyunca 64 cm. */
export const DOOR = 'if ( abs( _par.x - 1. ) < .5 ) { float op = _par.y < 2.5 ? aDur.x : aDur.y, sd = _par.y < 2.5 ? 1. : - 1., q = mod( _par.y, 2. ) > .5 ? - 1. : 1.; transformed.z += q * op * .64; transformed.x += sd * min( op * 6., 1.) * .075; }\n';
const VERT = 'vRk = _renk.rgb * _renk.rgb; vEk = vec3( _renk.a, _par.z / 200., _par.y ); vPb = _pbr; vDu = uv;\n' + DOOR;
const NO = 'if ( abs( _par.w - aDur.z ) > .5 ) transformed = vec3( 0., - 50., 0. );\n'; // araç numarası çeşidi
const FRAG_PARS = `varying vec3 vRk, vEk; varying vec4 vPb; varying vec2 vDu; uniform highp sampler2DArray uDet; uniform vec4 uDt[ 24 ]; uniform float uIs; vec2 gDn;
vec3 trainDetail( float dist, out float dr ) { float w = floor( vPb.w * 255. + .5 ), id = mod( w, 32. ); dr = 0.; gDn = vec2( 0. ); if ( id < .5 ) return vec3( 1. ); int i = int( id + .5 );
 if ( i < 24 ) { vec4 D = uDt[ i ]; if ( D.z <= 0. || dist > 40. ) return vec3( 1. ); vec4 t = texture( uDet, vec3( vDu * D.y, D.x ) ); float k = D.z * smoothstep( 40., 26., dist ); dr = ( t.g - .5 ) * .5 * D.z; gDn = ( t.ba - .5 ) * D.w * 2. / ( 1. + dist * .05 ); return vec3( 1. + ( t.r - .5 ) * 2. * k ); }
 if ( i == 24 ) { vec2 q = vDu / .62; q.y += .5 * mod( floor( q.x ), 2. ); vec2 c = fract( q ) - .5; float a1 = length( c * vec2( 1., 1.7 ) - vec2( - .08, - .1 ) ), a2 = length( c * vec2( 1.2, 1.5 ) - vec2( .12, .08 ) ), fw = fwidth( q.x ) * 1.2, l = min( abs( a1 - .34 ), abs( a2 - .22 ) ); l = min( l, abs( a1 - .16 ) ); return mix( vec3( .02 ), vec3( 1. ), smoothstep( .022 - fw, .022 + fw, l ) ); }
 if ( i == 25 ) { float a = vDu.x / .055, k = 1. - smoothstep( .3, .9, fwidth( a ) ); gDn = vec2( cos( a * 6.2832 ) * .5 * k, 0. ); return vec3( mix( 1., mix( .45, 1.08, sin( a * 6.2832 ) * .5 + .5 ), k * .7 ) ); }
 if ( i < 28 ) { bool h = i == 26; float P = h ? .045 : .03, gp = h ? .35 : .45, q = ( h ? vDu.y : vDu.x ) / P, fw = fwidth( q ), fr = fract( q ), e = smoothstep( gp - fw, gp + fw, fr ) * smoothstep( 1., 1. - fw * 1.5, fr ); e = mix( e, 1. - gp, smoothstep( .35, 1., fw ) ); gDn = h ? vec2( 0., ( fr - .7 ) * .5 * ( 1. - smoothstep( .3, 1., fw ) ) ) : vec2( ( fr - .7 ) * .5 * ( 1. - smoothstep( .3, 1., fw ) ), 0. ); return mix( vec3( .1 ), vec3( 1. ), e ); }
 float fr = fract( vDu.x / .0125 ), fw = fwidth( vDu.x ) / .0125, g = mix( smoothstep( .35, .5, abs( fr - .5 ) * 2. ), .5, smoothstep( .3, 1., fw ) ); return vec3( mix( .35, 1., g ) ); }
`;
const N_MOD = `#include <normal_fragment_maps>
 if ( dot( gDn, gDn ) > 0. ) { vec3 wn = inverseTransformDirection( normal, viewMatrix ), T = abs( wn.y ) > .8 ? vec3( 1., 0., 0. ) : normalize( cross( vec3( 0., 1., 0. ), wn ) ), B = cross( wn, T ); normal = normalize( normal + ( viewMatrix * vec4( T * gDn.x + B * gDn.y, 0. ) ).xyz ); }`;
const AO = '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= vEk.x; reflectedLight.indirectSpecular *= mix( vEk.x, 1., .35 ); reflectedLight.directDiffuse *= mix( 1., vEk.x, .35 );';
const SPEC = '#include <lights_physical_fragment>\n material.specularColorBlended *= mix( min( vEk.y, 1.3 ), 1., metalnessFactor );';
const COMMON = [['#include <aomap_fragment>', AO], ['#include <lights_physical_fragment>', SPEC]];

/** kind: g genel, a levha atlası (map), l LED, e ekran, f far; dom: tren | vagon | kabin */
export function trainMat(kind, dom, p = {}) {
  const phys = !!p.coat && kind !== 'l' && kind !== 'e', K = phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial, m = new K({ color: '#ffffff', roughness: 1, metalness: 1, side: p.side ?? THREE.FrontSide }); m.name = p.name || 'tren-' + kind; m.envMapIntensity = p.env ?? 1; if (phys) { m.clearcoat = 1; m.clearcoatRoughness = .07; } m.userData.kose = true; const uIs = { value: p.glow ?? 1 }; m.userData.uIs = uIs;
  const frag = [...COMMON]; if (phys) frag[1] = [frag[1][0], SPEC + '\n material.clearcoat *= step( 31.5, vPb.w * 255. ) * .55;'];
  frag.push(['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vPb.x + gDr, .04, 1. );'], ['#include <metalnessmap_fragment>', 'float metalnessFactor = vPb.y;']);
  if (kind === 'a' || kind === 'l' || kind === 'e') {
    m.map = null; const uT = { value: p.map }; m.userData.tex = uT; const t = kind === 'a' ? 'vec4 tx = texture2D( uTx, vDu ); if ( tx.a < .45 ) discard; float gDr = 0.; diffuseColor.rgb = tx.rgb * vRk; totalEmissive = diffuseColor.rgb * vPb.z * 10. * uIs;' : kind === 'l' ? 'float gDr = 0.; vec3 tx = texture2D( uTx, vDu ).rgb; vec2 q = vDu * uTs * .5, fr = abs( fract( q ) - .5 ); float fw = fwidth( q.x ); diffuseColor.rgb = vec3( .012 ); totalEmissive = tx * vPb.z * 10. * uIs * mix( smoothstep( .5, .3, max( fr.x, fr.y ) ), .75, smoothstep( .2, .8, fw ) );' : 'float gDr = 0.; vec3 tx = texture2D( uTx, vDu ).rgb; diffuseColor.rgb = vec3( .008 ); totalEmissive = tx * vPb.z * 10. * uIs;';
    frag.push(['#include <map_fragment>', 'vec3 totalEmissive; ' + t], ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += totalEmissive;']);
    const size = p.map && p.map.image ? new THREE.Vector2(p.map.image.width, p.map.image.height) : new THREE.Vector2(512, 256); return patch(m, { dom, train: true, key: 'eski-' + kind + (p.no ? 'n' : ''), vertPars: VERT_PARS, vert: VERT + (p.no ? NO : ''), fragPars: FRAG_PARS + 'uniform sampler2D uTx; uniform vec2 uTs;\n', frag, uniforms: { ...UD, uIs, uTx: uT, uTs: { value: size } } });
  }
  const lamp = kind === 'f' ? ' float on = vEk.z < 1.5 ? vDur.z : vDur.w; diffuseColor.rgb *= mix( ' + (p.lens ?? .2).toFixed(2) + ', 1., on ); float lampK = on;' : ' float lampK = 1.;';
  frag.push(['#include <map_fragment>', 'float gDr; vec3 dt = trainDetail( length( vViewPosition ), gDr ); diffuseColor.rgb = vRk * dt;' + lamp], ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += vRk * vPb.z * vPb.z * 10. * uIs * lampK;'], ['#include <normal_fragment_maps>', N_MOD]);
  const o = { dom, train: true, key: 'eski-' + kind + (p.key || '') + (p.lens || ''), vertPars: VERT_PARS + (kind === 'f' ? 'varying vec4 vDur;\n' : '') + (p.vertPars || ''), vert: VERT + (kind === 'f' ? 'vDur = aDur;\n' : '') + (p.vert || ''), norm: p.norm, fragPars: FRAG_PARS + (kind === 'f' ? 'varying vec4 vDur;\n' : ''), frag, uniforms: { ...UD, uIs, ...p.uniforms } }; return patch(m, o);
}
/** Araç camları: kapı camı kanatla birlikte kayar. */
export function trainGlass(p) { const m = glass({ train: true, side: THREE.DoubleSide, ...p }), o = m.userData.opt; o.vertPars = 'attribute vec4 _par, aDur;\n'; o.vert = DOOR; o.key = (o.key || '') + 'kapi'; m.customProgramCacheKey = () => 'ray|' + o.key; return m; }
/** Gölge geçişi için kapıları da kaydıran derinlik malzemesi. */
export function depthMat(extra = {}) { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, extra.uniforms || {}); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _par, aDur;\n' + (extra.pars || '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + DOOR + (extra.vert || '')); }; m.customProgramCacheKey = () => 'ray-golge' + (extra.key || ''); return m; }
