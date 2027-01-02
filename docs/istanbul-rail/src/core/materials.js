// Malzeme fabrikası: MeshStandard/Physical üzerine "ortam" kavramı ekler.
// Her malzeme bir ortama bağlıdır: dis (güneşli), ic (tünel), durak (yeraltı durağı), tren, insan. Güneş, gök ışığı ve sis ortama göre kısılır;
// böylece portaldan dışarı bakınca şehir aydınlık, tünel karanlık kalır. Sis, ton eşlemeden ÖNCE uygulanır; son işleme açık ya da kapalı aynı görünür.
import { THREE } from './jsmRegistry.js';
import { TEX } from '../world/pbrTextureAtlas.js';

const V3 = (a, b, c) => ({ value: new THREE.Vector3(a, b, c) });
export const U = {
  lit: { dis: V3(1, 1, 0), ic: V3(0, .05, 0), durak: V3(0, .62, 0), tren: V3(1, 1, 0), insan: V3(1, 1, 0), vagon: V3(.15, .9, 0), kabin: V3(.25, .8, 0) }, // güneş, gök/ortam, nokta ışık
  fog: { dis: { value: new THREE.Vector4(.6, .7, .8, .00012) }, ic: { value: new THREE.Vector4(.008, .008, .009, .006) }, tren: { value: new THREE.Vector4(.6, .7, .8, .00012) } }, tun: { value: new THREE.Vector4(0, 1, 0, 0) }, // trenin ucu (yay, yön), lamba gücü, kabin ışığı
  sunDir: V3(.4, .7, .3), sunCol: V3(1, .9, .7), night: { value: 0 }, wet: { value: 0 }, time: { value: 0 }, lamp: { value: new THREE.Vector4(12, 2.05, 3.35, 2.1) }
};
const REG = []; export const materials = REG; let ROOM = null;
/** Kapalı ortamlar gökyüzünü değil iç mekân haritasını (jsm RoomEnvironment) yansıtır. */
export function setRoomEnv(t) { ROOM = t; for (const m of REG) if (m.userData.dom === 'ic' || m.userData.dom === 'durak') { m.envMap = t; m.needsUpdate = true; } }
/** Tren ve yolcu tünele girince yansıma kaynağı değişir. */
export function trainInside(on) { for (const m of REG) if ((m.userData.dom === 'tren' || m.userData.dom === 'insan') && (m.envMap === ROOM) !== on) { m.envMap = on ? ROOM : null; m.needsUpdate = true; } }

const FOG_PARS = 'uniform vec4 uFog; uniform vec3 uLit, uSunDir, uSunCol;\n';
// Sayı olmayan ya da aşırı parlak tek bir piksel, parlama geçişinde bütün ekrana yayılır; bu yüzden ışık burada sınırlanır.
const FOG = `if ( any( isnan( outgoingLight ) ) || any( isinf( outgoingLight ) ) ) outgoingLight = vec3( 0. ); outgoingLight = clamp( outgoingLight, 0., 48. ); { float fd = length( vViewPosition ), ff = 1. - exp( - fd * uFog.w ); vec3 fdir = - vViewPosition / max( fd, .001 ); vec3 sd = normalize( ( viewMatrix * vec4( uSunDir, 0. ) ).xyz ); float sg = pow( max( dot( fdir, sd ), 0. ), 9. ) * uLit.x; outgoingLight = mix( outgoingLight, uFog.rgb + uSunCol * sg * .05, ff ); }\n#include <opaque_fragment>`;

/**
 * Malzemeyi ortama bağlar.
 * @param {THREE.Material} m
 * @param {object} o { dom, facade, terrain, lamps, vert, vertPars, frag, fragPars, uniforms, key }
 */
/** Yağmurda yukarı bakan açık hava yüzeyleri koyulaşır ve parlar. */
const WETF = 'if ( uWet > .001 ) { float wu = uWet * smoothstep( .3, .9, inverseTransformDirection( normal, viewMatrix ).y ); material.diffuseColor *= 1. - .4 * wu; material.roughness = mix( material.roughness, .2, .7 * wu ); }\n';
export function patch(m, o = {}) {
  const dom = o.dom || 'dis', fog = o.fog || (dom === 'ic' || dom === 'durak' ? 'ic' : dom === 'dis' ? 'dis' : 'tren'); m.fog = false; m.userData.dom = dom; m.userData.opt = o; if (ROOM && (dom === 'ic' || dom === 'durak')) m.envMap = ROOM;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uFog: U.fog[fog], uLit: U.lit[dom], uSunDir: U.sunDir, uSunCol: U.sunCol, uNight: U.night, uWet: U.wet, uTime: U.time, uLamp: U.lamp, uTun: U.tun }, o.uniforms);
    let f = sh.fragmentShader, v = sh.vertexShader;
    const L = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= uLit.x;').replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color *= uLit.z;');
    f = f.replace('#include <lights_fragment_begin>', (dom === 'dis' && !o.train ? WETF : '') + L).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n irradiance *= uLit.y; radiance *= uLit.y; clearcoatRadiance *= uLit.y;').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + (o.train ? '' : ' reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( mix( 5., .9, uNight ) ) );\n')).replace('#include <opaque_fragment>', FOG).replace('#include <common>', '#include <common>\nuniform float uNight, uTime, uWet;\n' + FOG_PARS + (o.fragPars || ''));
    if (o.vertPars) v = v.replace('#include <common>', '#include <common>\nuniform float uTime;\n' + o.vertPars);
    if (o.vert) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vert);
    if (o.norm) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.norm);
    if (o.lamps) { // tünel lambaları: her `uLamp.x` metrede bir armatür; en yakın üçü çözümlemeli toplanır
      v = v.replace('#include <common>', '#include <common>\nattribute vec3 aT; varying vec3 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aT;');
      f = f.replace('#include <common>', '#include <common>\nvarying vec3 vT; uniform vec4 uLamp;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
 { float k0 = floor( vT.x / uLamp.x + .5 ), acc = 0.; for ( int i = -1; i <= 1; i ++ ) { float k = k0 + float( i ), sd = mod( k, 2. ) < .5 ? 1. : - 1.; vec3 d = vec3( k * uLamp.x - vT.x, sd * uLamp.y - vT.y, uLamp.z - vT.z ); float q = dot( d, d ); acc += 1. / ( .55 + q * .42 ); } reflectedLight.directDiffuse += material.diffuseColor * vec3( 1., .95, .84 ) * ( acc * uLamp.w ); }`);
    }
    if (o.train) { // tünel lambaları trenin üzerinden akar: aCar = (araç konumu z, yön, x, y)
      v = v.replace('#include <common>', '#include <common>\nattribute vec4 aCar; uniform vec4 uTun; varying vec3 vT, vTN, vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vLP = position; vT = vec3( uTun.x - uTun.y * ( aCar.x + aCar.y * position.z ), uTun.y * ( aCar.z + aCar.y * position.x ), aCar.w + position.y ); vTN = vec3( - uTun.y * aCar.y * normal.z, uTun.y * aCar.y * normal.x, normal.y );');
      f = f.replace('#include <common>', '#include <common>\nvarying vec3 vT, vTN, vLP; uniform vec4 uLamp, uTun;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
 if ( uTun.z > .001 ) { float k0 = floor( vT.x / uLamp.x + .5 ), acc = 0.; vec3 tn = normalize( vTN ) * ( gl_FrontFacing ? 1. : - 1. ); for ( int i = -1; i <= 1; i ++ ) { float k = k0 + float( i ), sd = mod( k, 2. ) < .5 ? 1. : - 1.; vec3 d = vec3( k * uLamp.x - vT.x, sd * uLamp.y - vT.y, uLamp.z - vT.z ); float q = dot( d, d ); acc += ( .12 + .88 * max( dot( d, tn ) / sqrt( q + .01 ), 0. ) ) / ( .55 + q * .42 ); } reflectedLight.directDiffuse += ( material.diffuseColor + .04 ) * vec3( 1., .95, .84 ) * ( acc * uLamp.w * uTun.z ); }`);
      if (o.grime) f = f.replace('#include <color_fragment>', '#include <color_fragment>\n { vec3 gp = floor( vLP * 46. ), gq = vLP * 3.1; float g1 = fract( sin( dot( gp, vec3( 12.9, 78.2, 37.7 ) ) ) * 43758.5 ), g2 = sin( gq.x * 2.1 + sin( gq.z * 1.3 ) ) * sin( gq.z * 1.7 + gq.y ) * .5 + .5; diffuseColor.rgb *= .86 + g1 * .07 + g2 * .12; }');
    }
    if (o.gece) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3( 1., .84, .62 ) * ( uNight * ${o.gece.toFixed(3)} * ( .3 + .7 * max( inverseTransformDirection( normal, viewMatrix ).y, 0. ) ) );`); // gece aydınlatması: peron ve cadde lambaları
    for (const [a, b] of o.frag || []) f = f.replace(a, b);
    for (const [a, b] of o.vertRep || []) v = v.replace(a, b);
    sh.fragmentShader = f; sh.vertexShader = v;
  };
  m.customProgramCacheKey = () => 'ray|' + (o.key || '') + '|' + (o.lamps ? 'L' : '') + (o.train ? 'T' : '') + (o.grime ? 'G' : '') + (o.gece ? 'N' + o.gece : ''); REG.push(m); return m;
}

/** Doku setinden standart malzeme. p: { set, dom, color, bump, rough, metal, env, tile, physical, lamps, … } */
export function mat(p = {}) {
  const s = p.set ? TEX[p.set] : null, K = p.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial, m = new K({ color: p.color || '#ffffff', roughness: p.rough ?? (s ? 1 : .8), metalness: p.metal ?? 0, vertexColors: !!p.vc, side: p.side ?? THREE.FrontSide });
  if (s) { m.map = s.map; if (s.orm) { m.roughnessMap = s.orm; if (p.ao !== false) m.aoMap = s.orm; } if (s.bump) { m.bumpMap = s.bump; m.bumpScale = p.bump ?? 1; } }
  if (p.map) m.map = p.map; if (p.emissive) { m.emissive = new THREE.Color(p.emissive); m.emissiveIntensity = p.ei ?? 1; } if (p.emissiveMap) m.emissiveMap = p.emissiveMap; if (p.alphaTest) m.alphaTest = p.alphaTest;
  if (p.transparent) { m.transparent = true; m.opacity = p.opacity ?? .3; m.depthWrite = false; } if (p.clearcoat) { m.clearcoat = p.clearcoat; m.clearcoatRoughness = p.ccr ?? .08; } m.envMapIntensity = p.env ?? 1; m.name = p.name || p.set || 'renk'; if (p.po) { m.polygonOffset = true; m.polygonOffsetFactor = p.po; m.polygonOffsetUnits = p.po * 2; }
  return patch(m, { dom: p.dom, lamps: p.lamps, train: p.train, grime: p.grime, gece: p.gece, fog: p.fogDom, ...(p.patch || {}), key: (p.patch && p.patch.key) || '' });
}

/** Cam: bakış açısına göre yansıtan (Fresnel), içini gösteren ince yüzey. */
export function glass(p = {}) {
  const m = new THREE.MeshStandardMaterial({ color: p.color || '#0b1216', roughness: p.rough ?? .04, metalness: 0, transparent: true, opacity: 1, side: p.side ?? THREE.FrontSide, depthWrite: false }); m.envMapIntensity = p.env ?? 1.15; m.name = p.name || 'cam';
  const base = (p.opacity ?? .32).toFixed(3); return patch(m, { dom: p.dom || 'tren', train: p.train, key: 'cam' + base + (p.out || ''), frag: [['#include <opaque_fragment>', `float fr = pow( 1. - abs( dot( normalize( vViewPosition ), normal ) ), 4. ); diffuseColor.a = mix( ${p.out ? `( gl_FrontFacing ? ${p.out.toFixed(3)} : ${base} )` : base}, .96, fr );\n` + '#include <opaque_fragment>']] });
}
export const emissive = (color, k = 1, p = {}) => mat({ color: '#000000', emissive: color, ei: k, rough: 1, env: 0, name: p.name || 'ışık', ...p });
