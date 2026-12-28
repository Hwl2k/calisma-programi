// Arazi: büyük harita (kaba ağ) + kazılabilir bölgeler (ince ağ) + zemin malzemesi
import * as THREE from 'three';

export const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const hash = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
export const fbm = (x, y, o = 5) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= .5; } return s; };

// ---------------------------------------------------------------- yol ağı
// [x0,z0,x1,z1,genişlik,tür]
export const ROADS = [];
const road = (x0, z0, x1, z1, w = 11, city = false) => ROADS.push({ x0, z0, x1, z1, w, city, len: Math.hypot(x1 - x0, z1 - z0) });
road(-620, 90, 820, 90, 12);
road(-620, -520, -620, 90, 11); road(-620, -520, 820, -520, 11); road(820, -520, 820, 370, 11);
road(-420, 90, -420, 134, 9); road(-620, 330, -700, 330, 9); road(-200, 90, -200, 60, 9);
for (const x of [260, 400, 540, 680]) road(x, -190, x, 370, 11, true);
for (const z of [-190, -50, 230, 370]) road(260, z, z === 370 ? 820 : 680, z, 11, true);
road(400, -520, 400, -190, 11); road(0, 90, 0, 58, 8);
road(120, 90, 120, 560, 9); road(-620, 560, 120, 560, 9); road(-620, 90, -620, 560, 10); road(-250, 90, -250, 560, 9); road(-620, 320, 120, 320, 9);
export const LAKE = { x: -900, z: -170, rx: 215, rz: 260, y: -2.2 };
// Tarlalar: [x0,z0,x1,z1,ürün,sıra yönü] · 1 buğday 2 sürülmüş 3 yeşil ekin 4 anız 5 ayçiçeği 6 çayır
export const FIELDS = [[-600, 112, -472, 300, 6, 0], [-368, 112, -268, 300, 1, 0], [-232, 112, -70, 298, 3, 1], [-52, 112, 102, 200, 5, 0], [-600, 340, -455, 542, 1, 1], [-437, 340, -268, 540, 4, 0], [-232, 420, -70, 542, 2, 1], [-52, 340, 102, 440, 1, 0], [-600, 580, -330, 740, 3, 0], [-310, 580, -90, 740, 1, 1], [-70, 580, 110, 740, 2, 0], [140, 400, 250, 620, 4, 1]];
export const VILLAGE = { x0: -236, z0: 326, x1: -70, z1: 414 }, FARM = { x: 60, z: 260 }, QUARRY = { x: -760, z: 330, r: 95 }, PETROL = { x: 185, z: 118 };
export const cropAt = (x, z) => { for (const f of FIELDS) if (x > f[0] && x < f[2] && z > f[1] && z < f[3]) return f; return null; };
export const lakeK = (x, z) => Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) + (noise(x * .011 + 3, z * .011) - .5) * .34;
export const CITY = { x0: 260, x1: 680, z0: -190, z1: 370 };
export const ZONES = { site: { x: 0, z: 0, s: 120 }, dump: { x: -420, z: 170, s: 80 }, field: { x: -352, z: 440, s: 100 } };
const FLATS = [[-75, -75, 75, 80], [-470, 120, -370, 220], [-250, 5, -150, 90], [235, -215, 705, 395], [-405, 385, -300, 495], [-236, 326, -70, 414], [0, 215, 105, 305], [150, 95, 225, 150], [-820, 280, -700, 380]];
const boxDist = (x, z, a, b, c, d) => Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d));
export function roadDist(x, z) {
  let m = 1e9;
  for (const r of ROADS) m = Math.min(m, boxDist(x, z, Math.min(r.x0, r.x1), Math.min(r.z0, r.z1), Math.max(r.x0, r.x1), Math.max(r.z0, r.z1)) - r.w / 2);
  return m;
}
function flatDist(x, z) { let m = roadDist(x, z) - 6; for (const f of FLATS) m = Math.min(m, boxDist(x, z, ...f)); return m; }

export const WORLD = 3200, CELL = 10, GN = WORLD / CELL + 1;
const base = new Float32Array(GN * GN);
function rawHeight(x, z) {
  const d = flatDist(x, z); let h = 0;
  if (d > 0) {
    const far = smooth(620, 1500, Math.hypot(x + 90, z - 90)), m = smooth(0, 210, d), agri = smooth(60, 0, boxDist(x, z, -640, 90, 260, 760));
    const w = fbm(x * .0016 + 11, z * .0016 + 2, 3) * 2.2, r1 = 1 - Math.abs(2 * fbm(x * .0013 + 5 + w * .22, z * .0013 + 3 - w * .2, 5) - 1), r2 = 1 - Math.abs(2 * fbm(x * .0061 + 1, z * .0061 + 7, 4) - 1);
    const mt = far * far * (22 + 330 * Math.pow(r1, 2.6) + 95 * r1 * r2 * r2 + 34 * (fbm(x * .021, z * .021, 3) - .5) * r1);
    h = m * ((fbm(x * .006, z * .006, 4) - .38) * (34 - 22 * agri) + mt) + smooth(0, 20, d) * (noise(x * .05, z * .05) - .5) * 1.1;
  }
  const lk = lakeK(x, z); if (lk < 1.5) { const q = smooth(1.45, .98, lk); h = h * (1 - q) + (LAKE.y + .4 - 9 * smooth(1.02, .35, lk)) * q; }
  const qd = Math.hypot(x - QUARRY.x + 60, z - QUARRY.z); if (qd < 260 && x < QUARRY.x + 20) h += smooth(260, 120, qd) * smooth(60, 160, Math.hypot(x - QUARRY.x, z - QUARRY.z)) * (Math.floor(noise(x * .02, z * .02) * 5) * 7 + 16);
  return h;
}
for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) base[j * GN + i] = rawHeight(i * CELL - WORLD / 2, j * CELL - WORLD / 2);
export function baseHeight(x, z) {
  const u = (x + WORLD / 2) / CELL, v = (z + WORLD / 2) / CELL, i = Math.min(GN - 2, Math.max(0, Math.floor(u))), j = Math.min(GN - 2, Math.max(0, Math.floor(v)));
  const f = Math.min(1, Math.max(0, u - i)), g = Math.min(1, Math.max(0, v - j)), k = j * GN + i;
  // üçgen bölünmesiyle aynı enterpolasyon
  const a = base[k], b = base[k + 1], c = base[k + GN], d = base[k + GN + 1];
  return f + g <= 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);
}

// ---------------------------------------------------------------- zemin malzemesi
export const groundUniforms = { uWet: { value: 0 }, uTime: { value: 0 }, uSnow: { value: 205 }, uF: { value: FIELDS.map(f => new THREE.Vector4(f[0], f[1], f[2], f[3])) }, uFt: { value: FIELDS.map(f => new THREE.Vector2(f[4], f[5])) }, tCol: { value: null }, tNrm: { value: null } };
export async function loadGround(url, size, aniso, onPart) {
  const L = ['lawn', 'dirt', 'gravel', 'mud', 'asphalt'];
  const col = new Uint8Array(size * size * 4 * L.length), nrm = new Uint8Array(size * size * 4 * L.length);
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true });
  await Promise.all(L.flatMap((k, i) => [['c', col], ['n', nrm]].map(async ([s, arr]) => {
    const im = new Image(); im.src = `${url}g_${k}_${s}.webp`; await im.decode(); g.drawImage(im, 0, 0, size, size);
    arr.set(g.getImageData(0, 0, size, size).data, size * size * 4 * i); onPart?.();
  })));
  const mk = (d, srgb) => { const t = new THREE.DataArrayTexture(d, size, size, L.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  groundUniforms.tCol.value = mk(col, true); groundUniforms.tNrm.value = mk(nrm, false);
}
const GLSL_COMMON = `
uniform sampler2DArray tCol; uniform sampler2DArray tNrm; uniform float uWet; uniform float uTime;
varying vec3 vGP; varying vec3 vGN; varying vec4 vSplat; varying vec2 vRoad;
float gh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y);}
vec3 gNrm; float gRough; float gPud; uniform vec4 uF[${FIELDS.length}]; uniform vec2 uFt[${FIELDS.length}]; uniform float uSnow;
void field(vec3 p,inout vec3 C,inout vec3 N,float w){ if(w<.02||p.x<-640.||p.x>260.||p.z<100.||p.z>750.)return; for(int i=0;i<${FIELDS.length};i++){ vec4 r=uF[i]; vec2 e=min(p.xz-r.xy,r.zw-p.xz); float q=min(e.x,e.y)+(gn(p.xz*.7)-.5)*1.4; if(q<=0.)continue; float ty=uFt[i].x; bool sw=uFt[i].y>.5; float u=sw?p.x:p.z, l=sw?p.z:p.x; float fw=fwidth(u); float k=smoothstep(0.,.9,q)*w; float n1=gn(p.xz*vec2(.045,.05)),n2=gn(p.xz*3.1);
  float per=ty>1.5&&ty<2.5?.85:ty>4.5?.8:.42; float row=.5+.5*sin(u*6.2832/per); float vis=1.-smoothstep(.12,.5,fw/per); row=mix(.5,row,vis); float tr=smoothstep(1.05,.8,abs(mod(u,21.)-10.5))*smoothstep(.25,.5,abs(mod(u,21.)-10.5)); tr*=1.-smoothstep(.5,3.,fw); vec3 a;
  if(ty<1.5) a=mix(vec3(.29,.20,.075),vec3(.52,.38,.15),row*.6+n2*.4)*mix(.82,1.12,n1); else if(ty<2.5){ a=mix(vec3(.075,.045,.028),vec3(.19,.12,.075),row)*mix(.75,1.15,n1)*(.75+.5*n2); N.xy+=(sw?vec2(1.,0.):vec2(0.,1.))*cos(u*6.2832/per)*.9*vis; } else if(ty<3.5) a=mix(vec3(.12,.085,.05),vec3(.085,.155,.03)*mix(.85,1.3,n2),smoothstep(.3,.62,row+n2*.3)*mix(1.,.85,vis))*mix(.8,1.15,n1); else if(ty<4.5) a=mix(vec3(.21,.155,.085),vec3(.42,.33,.18),row*.55+n2*.45)*mix(.8,1.1,n1); else if(ty<5.5) a=mix(vec3(.07,.10,.025),vec3(.40,.29,.03),smoothstep(.45,.8,n2*.6+row*.5))*mix(.85,1.1,n1); else a=mix(vec3(.10,.155,.035),vec3(.17,.2,.06),n1)*(.7+.6*n2);
  a*=1.-.38*tr; C=mix(C,a,k); return; } }
void layer(float id,vec2 uv,vec2 dx,vec2 dy,float w,inout vec3 c,inout vec3 n,float bump){
  if(w<.012)return; vec3 a=textureGrad(tCol,vec3(uv,id),dx,dy).rgb; vec2 u2=mat2(.8,.6,-.6,.8)*uv*.23+.37;
  vec3 b=textureGrad(tCol,vec3(u2,id),dx*.23,dy*.23).rgb; a=mix(a,b,.42);
  vec3 t=textureGrad(tNrm,vec3(uv,id),dx,dy).xyz; c+=a*w; n+=vec3((t.xy*2.-1.)*bump,t.z)*w; }
`;
export function groundMaterial(kind, opt = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: .8, ...opt });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, groundUniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${kind === 'terrain' ? 'attribute vec4 splat;' : 'attribute vec2 road;'} varying vec3 vGP; varying vec3 vGN; varying vec4 vSplat; varying vec2 vRoad;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vGP=(modelMatrix*vec4(position,1.)).xyz; vGN=normal; ${kind === 'terrain' ? 'vSplat=splat; vRoad=vec2(0.);' : 'vSplat=vec4(0.); vRoad=road;'}`);
    const terrain = `
      float w0=clamp(1.-vSplat.x-vSplat.y-vSplat.z,0.,1.); float nz=gn(vGP.xz*.55)*.6+gn(vGP.xz*2.7)*.4;
      vec4 W=vec4(w0,vSplat.x,vSplat.y,vSplat.z); W=pow(max(W,0.),vec4(1.6))*(.35+vec4(nz,1.-nz,gn(vGP.zx*1.9),nz)); 
      float slope=1.-normalize(vGN).y;  W/=(W.x+W.y+W.z+W.w+1e-5);
      vec2 uv=vGP.xz*.26; if(slope>.45) uv=vec2(vGP.x+vGP.z,vGP.y)*.26;
      vec2 dx=dFdx(vGP.xz*.26),dy=dFdy(vGP.xz*.26);
      layer(0.,uv*1.3,dx*1.3,dy*1.3,W.x,C,N,.8); layer(1.,uv,dx,dy,W.y,C,N,1.5); layer(2.,uv*1.2,dx*1.2,dy*1.2,W.z,C,N,1.2); layer(3.,uv*.8,dx*.8,dy*.8,W.w,C,N,1.7);
      float macro=gn(vGP.xz*.021)*.6+gn(vGP.xz*.11)*.4;
      vec3 grass=mix(vec3(.40,.47,.27),vec3(.74,.68,.42),macro)*mix(.8,1.1,gn(vGP.xz*.0063+9.));
      vec3 tint=grass*W.x*.86+vec3(.84,.75,.64)*W.y+vec3(.62,.585,.53)*W.z+vec3(.50,.35,.235)*W.w;
      C*=tint*mix(.8,1.12,macro); field(vGP,C,N,W.x);
      float alt=vGP.y, rk=smoothstep(.12,.34,slope+(gn(vGP.xz*.03)-.5)*.16)*smoothstep(12.,45.,alt); if(rk>.01){ vec3 an=abs(normalize(vGN)); vec2 ru=an.x>an.z?vGP.zy:vGP.xy; vec3 r1=textureGrad(tCol,vec3(ru*.045,2.),dFdx(vGP.xz)*.05,dFdy(vGP.xz)*.05).rgb, r2=textureGrad(tCol,vec3(ru*.011+.3,1.),dFdx(vGP.xz)*.012,dFdy(vGP.xz)*.012).rgb; float st=gn(vec2(vGP.y*.11+gn(vGP.xz*.013)*6.,vGP.x*.003)), cr=gn(ru*.035)*.5+gn(ru*.11+5.)*.3+gn(ru*.37)*.2, gl=smoothstep(.32,.6,gn(vec2(dot(vGP.xz,normalize(vGN.zx*vec2(1.,-1.)+1e-4))*.07,vGP.y*.01))); vec3 rc=mix(vec3(.17,.155,.14),vec3(.29,.265,.235),st*.6+cr*.4)*mix(.72,1.12,cr)*mix(.8,1.04,gl)*(.85+.4*r1.g); C=mix(C,rc,rk); N.xy+=(vec2(gn(ru*.21),gn(ru*.21+17.))-.5)*2.6*rk+(vec2(gn(ru*.9),gn(ru*.9+17.))-.5)*1.2*rk; }
      float cr2=gn(vGP.xz*.06+vGP.y*.05); float sn=smoothstep(uSnow,uSnow+55.,alt+(gn(vGP.xz*.02)-.5)*90.-slope*38.+(cr2-.5)*30.); C=mix(C,vec3(.78,.82,.88),sn);
      float sh=smoothstep(1.9,.2,vGP.y+2.6)*step(vGP.x,-560.); C=mix(C,vec3(.23,.19,.13)*(.8+.4*nz),sh);
      float tr=vSplat.w; C*=mix(1.,.66,tr); N.xy*=mix(1.,.55,tr);
      gPud=smoothstep(.55,.8,gn(vGP.xz*.33)*.65+gn(vGP.xz*1.3)*.2+tr*.25)*step(slope,.06)*(1.-W.x*.9);`;
    const roadG = `
      vec2 uv=vGP.xz*.22; layer(4.,uv,dFdx(uv),dFdy(uv),1.,C,N,1.); float macro=gn(vGP.xz*.07)*.5+gn(vGP.xz*.6)*.5; C*=mix(.62,.98,macro);
      float hw=vRoad.x; float a=abs(vRoad.x); ${opt.userData?.plain ? 'float line=0.;' : `
      float W2=vSplat.x; float edge=smoothstep(.09,.05,abs(a-ROADW)); float dash=smoothstep(.09,.05,a)*step(fract(vRoad.y/9.),.42); float line=max(edge,dash);`}
      float wear=smoothstep(.25,.75,gn(vGP.xz*4.)*.6+gn(vGP.xz*19.)*.4); C=mix(C,vec3(.62,.61,.57),line*(.55+.4*wear));
      float lane=smoothstep(.75,.0,abs(abs(a-2.8)-.85)); C*=1.-.16*lane; 
      float dust=smoothstep(.3,.8,gn(vGP.xz*.05))*.25*(1.-uWet); C=mix(C,vec3(.3,.25,.19),dust*.5);
      gPud=smoothstep(.62,.8,gn(vGP.xz*.21)*.75+gn(vGP.xz*1.1)*.25);`;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_COMMON + (opt.userData?.w ? `\n#define ROADW ${opt.userData.w.toFixed(2)}` : ''))
      .replace('#include <map_fragment>', `vec3 C=vec3(0.),N=vec3(0.); ${kind === 'terrain' ? terrain : roadG}
        gPud*=uWet; C*=mix(1.,.5,uWet); C=mix(C,C*.55,gPud); gNrm=vec3(N.xy*(1.-gPud*.95),1.); gRough=mix(mix(clamp(N.z,.55,1.),.5,uWet*.75),.04,gPud);
        diffuseColor.rgb=C;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <normal_fragment_maps>', `{ vec3 wn=normalize(vGN); vec3 T=normalize(cross(wn,vec3(0.,0.,1.))+vec3(1e-4,0.,0.)); vec3 B=cross(T,wn);
        vec3 rp=vec3(0.); if(gPud>.02){float t=uTime*3.; rp.x=(gn(vGP.xz*9.+t)-.5)*.12*uWet; rp.y=(gn(vGP.zx*9.-t)-.5)*.12*uWet;}
        vec3 w=normalize(wn+T*(gNrm.x+rp.x)-B*(gNrm.y+rp.y)); normal=normalize((viewMatrix*vec4(w,0.)).xyz); }`);
  };
  const obc = m.onBeforeCompile; m.onBeforeCompile = s => { obc(s); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n float sW=max(uWet*.7,gPud); material.specularColor*=mix(.3,1.,sW); material.specularF90=mix(.12,1.,sW);'); };
  m.customProgramCacheKey = () => kind + (opt.userData ? JSON.stringify(opt.userData) : '');
  return m;
}

// ---------------------------------------------------------------- kaba arazi
export function buildTerrain(mat) {
  const pos = new Float32Array(GN * GN * 3), nor = new Float32Array(GN * GN * 3), spl = new Float32Array(GN * GN * 4), idx = [];
  const H = (i, j) => base[Math.min(GN - 1, Math.max(0, j)) * GN + Math.min(GN - 1, Math.max(0, i))];
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const k = j * GN + i, x = i * CELL - WORLD / 2, z = j * CELL - WORLD / 2; pos.set([x, base[k], z], k * 3);
    const n = new THREE.Vector3(H(i - 1, j) - H(i + 1, j), 2 * CELL, H(i, j - 1) - H(i, j + 1)).normalize(); nor.set([n.x, n.y, n.z], k * 3);
    spl.set(splatAt(x, z), k * 4);
  }
  const inZone = (x, z) => Object.values(ZONES).some(o => Math.abs(x - o.x) < o.s / 2 && Math.abs(z - o.z) < o.s / 2);
  const chunk = 40, group = new THREE.Group();
  const A = { p: new THREE.BufferAttribute(pos, 3), n: new THREE.BufferAttribute(nor, 3), s: new THREE.BufferAttribute(spl, 4) };
  for (let cj = 0; cj < GN - 1; cj += chunk) for (let ci = 0; ci < GN - 1; ci += chunk) {
    const id = []; let lo = 1e9, hi = -1e9;
    for (let j = cj; j < cj + chunk; j++) for (let i = ci; i < ci + chunk; i++) {
      const x = i * CELL - WORLD / 2 + CELL / 2, z = j * CELL - WORLD / 2 + CELL / 2; if (inZone(x, z)) continue;
      const a = j * GN + i, b = a + 1, c = a + GN, d = c + 1; id.push(a, c, b, b, c, d); lo = Math.min(lo, base[a]); hi = Math.max(hi, base[a]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', A.p); g.setAttribute('normal', A.n); g.setAttribute('splat', A.s); g.setIndex(id);
    const w = chunk * CELL, cx = ci * CELL - WORLD / 2 + w / 2, cz = cj * CELL - WORLD / 2 + w / 2;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (lo + hi) / 2, cz), Math.hypot(w * .72, (hi - lo) / 2 + 10));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; group.add(m);
  }
  return group;
}
export function splatAt(x, z) {
  const rd = roadDist(x, z), sd = boxDist(x, z, -62, -62, 62, 88), dd = boxDist(x, z, -460, 130, -380, 210), pd = boxDist(x, z, -235, 25, -165, 90);
  let dirt = Math.max(smooth(26, 0, sd), smooth(22, 0, dd), smooth(18, 0, pd)); let grav = Math.max(smooth(3.2, .3, rd) * .75, smooth(150, 80, Math.hypot(x - QUARRY.x, z - QUARRY.z) + (noise(x * .05, z * .05) - .5) * 40) * .95); dirt = Math.max(dirt, smooth(20, 0, boxDist(x, z, 5, 222, 98, 300)) * .8, smooth(14, 0, boxDist(x, z, 152, 100, 222, 146)), smooth(40, 0, boxDist(x, z, -830, 285, -700, 375)));
  const b = baseHeight(x, z); dirt = Math.max(dirt, smooth(110, 230, b) * .5);
  return [Math.max(0, dirt - grav * .5), grav * (dirt > .5 ? .4 : 1), 0, 0];
}

// ---------------------------------------------------------------- kazılabilir bölge
export class DeformZone {
  constructor({ x, z, s }, res, mat) {
    this.cx = x; this.cz = z; this.s = s; this.res = res; const n = this.n = Math.round(s / res) + 1; this.x0 = x - s / 2; this.z0 = z - s / 2;
    this.h = new Float32Array(n * n); this.fresh = new Float32Array(n * n); this.ref = new Float32Array(n * n);
    const pos = this.pos = new Float32Array(n * n * 3), nor = this.nor = new Float32Array(n * n * 3), spl = this.spl = new Float32Array(n * n * 4), idx = new Uint32Array((n - 1) * (n - 1) * 6);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, wx = this.x0 + i * res, wz = this.z0 + j * res, e = Math.min(i, j, n - 1 - i, n - 1 - j) * res;
      this.h[k] = this.ref[k] = smooth(0, 5, e) * ((noise(wx * .16, wz * .16) - .5) * .32 + (noise(wx * .9, wz * .9) - .5) * .09);
      pos[k * 3] = wx; pos[k * 3 + 1] = this.h[k]; pos[k * 3 + 2] = wz; const q = splatAt(wx, wz);
      q[1] = Math.max(q[1], smooth(5, 2.5, Math.abs(wx)) * smooth(26, 40, wz) * .8); spl.set(q, k * 4);
    }
    let t = 0; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], t); t += 6; }
    const g = this.geo = new THREE.BufferGeometry(); this.aP = new THREE.BufferAttribute(pos, 3); this.aN = new THREE.BufferAttribute(nor, 3); this.aS = new THREE.BufferAttribute(spl, 4);
    for (const a of [this.aP, this.aN, this.aS]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aP); g.setAttribute('normal', this.aN); g.setAttribute('splat', this.aS); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, 0, z), s * .75);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.receiveShadow = this.mesh.castShadow = true; this.act = null; this.actT = 0; this.markAll(); this.flush();
  }
  inside(x, z, m = 0) { return Math.abs(x - this.cx) < this.s / 2 - m && Math.abs(z - this.cz) < this.s / 2 - m; }
  markAll() { this.d = [0, 0, this.n - 1, this.n - 1]; }
  mark(i0, j0, i1, j1) { const d = this.d, n = this.n - 1; i0 = Math.max(0, i0 - 1); j0 = Math.max(0, j0 - 1); i1 = Math.min(n, i1 + 1); j1 = Math.min(n, j1 + 1); if (!d) this.d = [i0, j0, i1, j1]; else { d[0] = Math.min(d[0], i0); d[1] = Math.min(d[1], j0); d[2] = Math.max(d[2], i1); d[3] = Math.max(d[3], j1); } }
  height(x, z) {
    const u = (x - this.x0) / this.res, v = (z - this.z0) / this.res, n = this.n, i = Math.min(n - 2, Math.max(0, u | 0)), j = Math.min(n - 2, Math.max(0, v | 0)), f = u - i, g = v - j, k = j * n + i, h = this.h;
    return (h[k] * (1 - f) + h[k + 1] * f) * (1 - g) + (h[k + n] * (1 - f) + h[k + n + 1] * f) * g;
  }
  each(x, z, r, fn) {
    const { res, n } = this, i0 = Math.max(3, Math.ceil((x - r - this.x0) / res)), i1 = Math.min(n - 4, Math.floor((x + r - this.x0) / res)), j0 = Math.max(3, Math.ceil((z - r - this.z0) / res)), j1 = Math.min(n - 4, Math.floor((z + r - this.z0) / res));
    if (i1 < i0 || j1 < j0) return; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * n + i, this.x0 + i * res - x, this.z0 + j * res - z); this.mark(i0, j0, i1, j1);
  }
  // Kova ağzı: (x,z) merkez, (fx,fz) yatay yön, w yarı genişlik, l yarı uzunluk, y diş yüksekliği
  dig(x, z, fx, fz, w, l, y, maxVol) {
    const A = this.res * this.res; let vol = 0; const list = [];
    this.each(x, z, w + l, (k, dx, dz) => { const v = dx * fx + dz * fz, u = dx * -fz + dz * fx; if (Math.abs(u) > w || Math.abs(v) > l) return; const t = y + .12 * Math.abs(v) / l, e = this.h[k] - t; if (e > 0) { vol += e * A; list.push(k, e); } });
    if (!list.length) return 0; const f = Math.min(1, maxVol / vol);
    for (let q = 0; q < list.length; q += 2) { const k = list[q]; this.h[k] -= list[q + 1] * f; this.fresh[k] = Math.max(this.fresh[k], .35); this.paint(k, .9, 2); this.spl[k * 4 + 3] *= .5; }
    this.wake(x, z, w + l + 2); return vol * f;
  }
  paint(k, v, ch) { const s = this.spl, o = k * 4; s[o + ch] += (v - s[o + ch]) * .5; for (let c = 0; c < 3; c++) if (c !== ch) s[o + c] *= .6; }
  deposit(x, z, vol, r = 1.1, ch = 2) {
    let sum = 0; const list = []; this.each(x, z, r * 2, (k, dx, dz) => { const g = Math.exp(-(dx * dx + dz * dz) / (r * r)); if (g > .02) { sum += g; list.push(k, g); } });
    if (!sum) return; const A = vol / (sum * this.res * this.res); for (let q = 0; q < list.length; q += 2) { const k = list[q]; this.h[k] += A * list[q + 1]; if (list[q + 1] > .15) { this.fresh[k] = 1; this.paint(k, .95, ch); this.spl[k * 4 + 3] *= .7; } } this.wake(x, z, r * 2 + 3);
  }
  wake(x, z, r) { const a = [x - r, z - r, x + r, z + r]; if (!this.act || this.actT <= 0) this.act = a; else { const b = this.act; this.act = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; if (this.act[2] - this.act[0] > 22 || this.act[3] - this.act[1] > 22) this.act = a; } this.actT = 1.2; }
  // Şev kayması: gevşek toprak doğal şev açısına oturur
  relax(dt) {
    if (this.actT <= 0) return; this.actT -= dt; const { res, n, h, fresh } = this, [ax, az, bx, bz] = this.act;
    const i0 = Math.max(3, ((ax - this.x0) / res) | 0), i1 = Math.min(n - 4, ((bx - this.x0) / res) | 0), j0 = Math.max(3, ((az - this.z0) / res) | 0), j1 = Math.min(n - 4, ((bz - this.z0) / res) | 0), nb = [1, -1, n, -n];
    for (let it = 0; it < 2; it++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i; const T = (fresh[k] > .6 ? .68 : 2.4) * res; for (const o of nb) { const d = h[k] - h[k + o]; if (d > T) { const m = (d - T) * .22; h[k] -= m; h[k + o] += m; if (fresh[k] > .6 && fresh[k + o] < .7) { fresh[k + o] = Math.min(.7, fresh[k + o] + .2); this.paint(k + o, .8, 2); } } }
    }
    this.mark(i0, j0, i1, j1);
  }
  // Tekerlek / palet izi
  press(x, z, r, depth) {
    if (!this.inside(x, z, 1.5)) return; const s = this.spl;
    this.each(x, z, r, (k, dx, dz) => { const q = 1 - (dx * dx + dz * dz) / (r * r); if (q <= 0) return; const o = k * 4 + 3, room = 1 - s[o]; if (room <= .03) return; const a = Math.min(room, q * .5); s[o] += a; this.h[k] -= depth * a * (1 + 2.5 * this.fresh[k]); this.fresh[k] *= .8; });
  }
  // Silindir: düzelt + sıkıştır
  // Diskaro: (x,z) orta, (fx,fz) ilerleme, w yarı genişlik
  plow(x, z, fx, fz, w) { let n = 0; this.each(x, z, w + .4, (k, dx, dz) => { const v = dx * fx + dz * fz, u = dx * -fz + dz * fx; if (Math.abs(u) > w || Math.abs(v) > .4) return; const t = this.ref[k] + Math.sin(u * 6.2832 / .52) * .075 - .02 + (noise(dx + x * 9, dz + z * 9) - .5) * .09; if (this.spl[k * 4 + 1] < .85) n++; this.h[k] += (t - this.h[k]) * .7; this.fresh[k] = Math.max(this.fresh[k], .75); this.paint(k, .97, 1); this.spl[k * 4 + 3] *= .4; }); return n * this.res * this.res; }
  roll(x, z, r) { let s = 0, c = 0; this.each(x, z, r, k => { s += this.h[k]; c++; }); if (!c) return; const m = s / c; this.each(x, z, r, k => { this.h[k] += (m - .01 - this.h[k]) * .3; this.fresh[k] = 0; this.spl[k * 4 + 3] += (.45 - this.spl[k * 4 + 3]) * .3; }); }
  flush() {
    const d = this.d; if (!d) return; this.d = null; const { n, h, pos, nor, res } = this, [i0, j0, i1, j1] = d;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i; pos[k * 3 + 1] = h[k]; const a = h[i ? k - 1 : k], b = h[i < n - 1 ? k + 1 : k], c = h[j ? k - n : k], e = h[j < n - 1 ? k + n : k];
      let x = a - b, z = c - e, y = 2 * res, l = 1 / Math.sqrt(x * x + y * y + z * z); nor[k * 3] = x * l; nor[k * 3 + 1] = y * l; nor[k * 3 + 2] = z * l;
    }
    for (const [a, s] of [[this.aP, 3], [this.aN, 3], [this.aS, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(j0 * n * s, (j1 - j0 + 1) * n * s); a.needsUpdate = true; }
  }
  rect(x0, z0, x1, z1, fn) { const { n, res } = this; for (let j = 3; j < n - 3; j++) for (let i = 3; i < n - 3; i++) { const x = this.x0 + i * res, z = this.z0 + j * res; if (x >= x0 && x <= x1 && z >= z0 && z <= z1) fn(j * n + i, x, z); } this.markAll(); }
}
