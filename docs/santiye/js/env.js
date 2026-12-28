// Gökyüzü, güneş, hava durumu ve parçacıklar (toz, egzoz, toprak, yağmur)
import * as THREE from "three";
import { Sky } from '../vendor/jsm/objects/Sky.js';
import { groundUniforms } from './terrain.js';

// Yükseklikle seyrelen, güneşe doğru ısınan hava perspektifi (tüm ışıklı malzemelerde)
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fgF=1.-exp(-pow(fogDensity*vFogDepth,1.35)); vec3 fgC=fogColor;
  #if defined(STANDARD) && NUM_DIR_LIGHTS > 0
    float fgS=max(dot(normalize(-vViewPosition),directionalLights[0].direction),0.); fgC+=directionalLights[0].color*(.012*pow(fgS,3.)+.03*pow(fgS,14.));
  #endif
  if(!(dot(gl_FragColor.rgb,vec3(1.))<1e5)||!(dot(gl_FragColor.rgb,vec3(1.))>=0.)) gl_FragColor.rgb=fogColor;
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fgC,fgF*.96);
#endif`;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export class Environment {
  constructor(renderer, scene, q) {
    this.r = renderer; this.scene = scene; this.q = q; this.hour = 9.2; this.weather = 'clear'; this.k = { cloud: .32, rain: 0, haze: 0 }; this.wind = new THREE.Vector3(1.6, 0, .7);
    const sky = this.sky = new Sky(); sky.scale.setScalar(4500); const m = sky.material; m.depthWrite = false;
    Object.assign(m.uniforms, { uT: { value: 0 }, uCloud: { value: .3 }, uNight: { value: 0 }, uGain: { value: 1 }, uSunC: { value: new THREE.Color() }, uGrey: { value: 0 } });
    m.fragmentShader = 'uniform float uT,uCloud,uNight,uGain,uGrey; uniform vec3 uSunC;\n' + `
      float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}\n` + m.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', `
      vec3 dir=normalize(vWorldPosition-cameraPosition); vec3 col=retColor*uGain; float up=max(dir.y,0.);
      col=mix(col,vec3(dot(col,vec3(.33)))*vec3(.95,1.,1.06),uGrey*.8);
      vec3 nightC=mix(vec3(.045,.062,.11),vec3(.012,.02,.045),up); vec2 sp=dir.xz/(abs(dir.y)+.2)*160.; float st=step(.9965,h2(floor(sp)))*smoothstep(.45,.0,length(fract(sp)-.5));
      col=mix(col,nightC+st*vec3(.8,.85,1.)*smoothstep(.02,.3,dir.y),uNight);
      if(dir.y>.015){ vec2 p=dir.xz/(dir.y+.12)*1.15+uT*vec2(.006,.003); float d=fb(p+fb(p*1.7)*.35); float c=smoothstep(1.-uCloud*.95,1.32-uCloud*.75,d+.3);
        float d2=fb(p+normalize(vSunDirection.xz+1e-4)*.16+fb(p*1.7)*.35); float li=clamp(.62+(d-d2)*2.4,.12,1.25); float sd=max(dot(dir,vSunDirection),0.);
        vec3 cc=mix(vec3(.42,.46,.53),vec3(1.05),li)*(uSunC*.85+vec3(.12,.14,.18))*mix(1.,.5,uGrey)+uSunC*pow(sd,18.)*.7*(1.-c*.6); cc=mix(cc,vec3(.02,.025,.04),uNight*.93);
        col=mix(col,cc,c*smoothstep(.015,.16,dir.y)*.93); }
      gl_FragColor=vec4(col,1.);`).replace('#include <tonemapping_fragment>', 'if(false){}\n#include <tonemapping_fragment>');
    m.uniforms.up.value.set(0, 1, 0); scene.add(sky);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); const s = this.sun; s.castShadow = true; s.shadow.mapSize.setScalar(q.shadow); s.shadow.bias = -.0005; s.shadow.normalBias = .045; s.shadow.radius = 2.2; scene.add(s, s.target);
    this.hemi = new THREE.HemisphereLight(0xbfd6ff, 0x6b5a45, .25); scene.add(this.hemi);
    this.pm = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); this.fog = scene.fog = new THREE.FogExp2(0xbcc8d6, .0007); this.sunDir = new THREE.Vector3(); this.lastEnv = -99; this.t = 0; this.flash = 0;
    this.update(0, new THREE.Vector3(), 50, true);
  }
  setWeather(w) { this.weather = w; }
  get night() { return this._night; }
  update(dt, focus, radius, force) {
    this.t += dt; const T = { clear: [.42, 0, 0], cloudy: [.8, 0, .35], rain: [1.02, 1, .8], dust: [.45, 0, .55] }[this.weather], f = force ? 1 : 1 - Math.exp(-dt * .35), k = this.k;
    k.cloud = lerp(k.cloud, T[0], f); k.rain = lerp(k.rain, T[1], f); k.haze = lerp(k.haze, T[2], f); k.dust = lerp(k.dust || 0, this.weather === 'dust' ? 1 : 0, f);
    const a = (this.hour - 5.6) / 14 * Math.PI, el = Math.sin(a) * 1.02; const d = this.sunDir.set(Math.cos(a) * .9, el, .42 + .15 * Math.cos(a)).normalize();
    const day = clamp((d.y + .06) / .2, 0, 1), night = this._night = 1 - clamp((d.y + .12) / .16, 0, 1), low = 1 - clamp(d.y / .38, 0, 1); const grey = clamp((k.cloud - .45) / .5, 0, 1) * (1 - k.dust);
    const u = this.sky.material.uniforms; u.turbidity.value = 2.2 + k.haze * 6 + low * 2; u.rayleigh.value = 1.25 + low * 1.4; u.mieCoefficient.value = .0035 + k.haze * .006; u.mieDirectionalG.value = .82; u.sunPosition.value.copy(d); u.uT.value = this.t; u.uCloud.value = k.cloud; u.uNight.value = night; u.uGrey.value = grey; u.uGain.value = lerp(.62, .85, grey) * (.12 + .88 * day);
    const sc = u.uSunC.value.setRGB(1, lerp(.95, .5, low * low), lerp(.86, .24, low * low)); const moon = night > .85;
    const sd = moon ? this._moon ??= new THREE.Vector3(-.45, .75, .35).normalize() : d; this.sun.color.copy(moon ? new THREE.Color(.55, .68, 1) : sc); this.sun.intensity = moon ? .85 : 4.4 * day * (1 - .88 * grey) * (1 - k.dust * .45);
    this.hemi.intensity = lerp(.35, .55, night); this.scene.environmentIntensity = lerp(1.05, 1.5, night);
    const R = radius, tx = R * 2 / this.q.shadow, s = this.sun, c = s.shadow.camera; if (c.right !== R) { c.left = c.bottom = -R; c.right = c.top = R; c.near = 10; c.far = 520; c.updateProjectionMatrix(); }
    // gölge haritasını piksele kilitle (titremesin)
    const m = this._m ??= new THREE.Matrix4(), v = this._v ??= new THREE.Vector3(); m.lookAt(sd, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)); const inv = m.clone().invert(); v.copy(focus).applyMatrix4(inv); v.x = Math.round(v.x / tx) * tx; v.y = Math.round(v.y / tx) * tx; v.applyMatrix4(m);
    s.target.position.copy(v); s.position.copy(v).addScaledVector(sd, 260); s.target.updateMatrixWorld();
    const hz = this.fog.color.setRGB(lerp(.56, .8, low), lerp(.67, .56, low), lerp(.82, .42, low)); hz.lerp(new THREE.Color(.52, .55, .6), grey * .9); hz.lerp(new THREE.Color(.72, .55, .36), k.dust * .8); hz.multiplyScalar(lerp(.05, .8, Math.max(day * .95, .02)) * (night > 0 ? 1 - night * .7 : 1));
    this.fog.density = .00062 + low * .00022 + k.haze * .0011 + k.rain * .0011 + k.dust * .0045;
    const wet = groundUniforms.uWet; wet.value = clamp(wet.value + (k.rain > .5 ? dt / 14 : -dt / 60), 0, 1); groundUniforms.uTime.value = this.t;
    this.flash = Math.max(0, this.flash - dt * 4); if (this.weather === 'rain' && Math.random() < dt * .025) { this.flash = 1; this.onThunder?.(); } if (this.flash > 0) this.sun.intensity += this.flash * 3 * Math.random();
    const key = this.hour * 4 + k.cloud * 14 + k.haze * 10 + k.dust * 8; if (force || Math.abs(key - this.lastEnv) > 1) { this.lastEnv = key; this.refreshEnv(); }
    this.sky.position.copy(focus);
  }
  refreshEnv() {
    const p = this.sky.position.clone(); this.sky.position.set(0, 0, 0); u0(this.sky); this.envScene.add(this.sky); this.ground ??= (() => { const m = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial()); m.position.y = -30; this.envScene.add(m); return m; })();
    this.ground.material.color.copy(this.fog.color).multiply(new THREE.Color(.5, .42, .33)); const old = this.rt; this.rt = this.pm.fromScene(this.envScene, 0, 1, 9000); this.scene.environment = this.rt.texture; old?.dispose(); this.scene.add(this.sky); this.sky.position.copy(p);
    function u0(s) { s.updateMatrixWorld(); }
  }
}

// ---------------------------------------------------------------- parçacıklar
function puffAtlas() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const h = S / 2;
  for (let q = 0; q < 4; q++) { g.save(); g.beginPath(); g.rect((q % 2) * h, (q >> 1) * h, h, h); g.clip(); g.translate((q % 2) * h + h / 2, (q >> 1) * h + h / 2); for (let i = 0; i < 95; i++) { const a = Math.random() * 7, d = Math.pow(Math.random(), .8) * h * .27, r = h * (.05 + Math.random() * .14); const x = Math.cos(a) * d, y = Math.sin(a) * d, sh = 175 + Math.random() * 80 - y * .35 | 0; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${sh},${sh},${sh},.16)`); gr.addColorStop(1, `rgba(${sh},${sh},${sh},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class Particles {
  constructor(scene, max, env, heightAt) {
    this.max = max; this.env = env; this.hAt = heightAt; this.p = []; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); for (const x of [this.a, this.b, this.c]) x.setUsage(THREE.DynamicDrawUsage); g.setAttribute('A', this.a); g.setAttribute('B', this.b); g.setAttribute('D', this.c); g.instanceCount = 0; this.g = g;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: puffAtlas() }, L: { value: new THREE.Color() }, F: { value: new THREE.Color() }, fd: { value: 0 } },
      vertexShader: `attribute vec4 A,B; attribute vec2 D; varying vec2 u; varying vec4 c; varying float z; void main(){ float s=sin(D.x),k=cos(D.x); vec2 p=mat2(k,s,-s,k)*position.xy*A.w; vec4 m=viewMatrix*vec4(A.xyz,1.); m.xy+=p; z=-m.z; gl_Position=projectionMatrix*m; u=(position.xy*.5+.5)*.5+vec2(mod(D.y,2.),floor(D.y/2.))*.5; c=B; c.a*=smoothstep(.6,3.5,z); }`,
      fragmentShader: `uniform sampler2D t; uniform vec3 L,F; uniform float fd; varying vec2 u; varying vec4 c; varying float z; void main(){ vec4 x=texture2D(t,u); float f=1.-exp(-fd*fd*z*z); gl_FragColor=vec4(mix(c.rgb*x.rgb*L,F,f),x.a*c.a); if(gl_FragColor.a<.004)discard; #include <tonemapping_fragment>\n#include <colorspace_fragment>\n }`.replace('; #include', ';\n#include') });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
    // toprak parçaları
    const cg = new THREE.IcosahedronGeometry(1, 1), P = cg.attributes.position; for (let i = 0; i < P.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(P, i), k = .7 + .5 * Math.abs(Math.sin(v.x * 7 + v.y * 11 + v.z * 5)); P.setXYZ(i, v.x * k, v.y * k * .8, v.z * k); } cg.computeVertexNormals();
    this.nc = Math.min(420, max); this.clods = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), this.nc); this.clods.castShadow = true; this.clods.frustumCulled = false; this.cl = []; this.clods.count = 0; scene.add(this.clods); this.clods.setColorAt(0, new THREE.Color()); 
    // yağmur
    const rn = this.rn = Math.min(6000, max * 8), rg = new THREE.InstancedBufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); rg.setIndex([0, 1, 2, 0, 2, 3]); const ro = new Float32Array(rn * 3); for (let i = 0; i < ro.length; i++) ro[i] = Math.random(); rg.setAttribute('O', new THREE.InstancedBufferAttribute(ro, 3)); rg.instanceCount = rn;
    this.rain = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { T: { value: 0 }, C: { value: new THREE.Vector3() }, I: { value: 0 }, L: { value: 1 } }, vertexShader: `attribute vec3 O; uniform float T; uniform vec3 C; varying float a; void main(){ vec3 B=vec3(44.,26.,44.); vec3 p=O*B; p.y-=T*22.*(.85+O.x*.3); p.x+=T*2.; p=mod(p-C+B*.5,B)-B*.5+C; vec3 d=normalize(vec3(-.09,1.,-.03)); vec3 s=normalize(cross(d,cameraPosition-p)); p+=d*position.y*.75+s*position.x*.007; a=position.y; vec4 m=viewMatrix*vec4(p,1.); a*=smoothstep(.4,2.5,-m.z); gl_Position=projectionMatrix*m; }`, fragmentShader: `uniform float I,L; varying float a; void main(){ gl_FragColor=vec4(vec3(.72,.78,.86)*L,.34*I*a); }` })); this.rain.frustumCulled = false; this.rain.renderOrder = 6; scene.add(this.rain);
  }
  // o: {vx,vy,vz,s0,s1,life,a,c:[r,g,b],drag,g}
  puff(x, y, z, o) { if (this.p.length >= this.max) this.p.shift(); this.p.push({ x, y, z, vx: 0, vy: 0, vz: 0, s0: .3, s1: 1.5, life: 2, a: .4, c: [.55, .45, .33], drag: 1.2, g: -.05, t: 0, r: Math.random() * 7, w: (Math.random() - .5) * .8, q: Math.random() * 4 | 0, ...o }); }
  dust(x, y, z, n, pow = 1, col) { const wet = groundUniforms.uWet.value; if (wet > .35) { if (Math.random() < .3) this.puff(x, y + .1, z, { vx: (Math.random() - .5) * 2 * pow, vy: 1.5 * pow, vz: (Math.random() - .5) * 2 * pow, s0: .1, s1: .5, life: .5, a: .25, c: [.42, .37, .31], g: -6 }); return; } for (let i = 0; i < n; i++) { const q = Math.random; this.puff(x + (q() - .5) * .7, y + .1, z + (q() - .5) * .7, { vx: (q() - .5) * 1.6 * pow, vy: (.35 + q() * .8) * pow, vz: (q() - .5) * 1.6 * pow, s0: .25 + q() * .25, s1: (1.3 + q() * 1.9) * Math.sqrt(pow), life: 1.8 + q() * 2.4, a: (.2 + q() * .2) * Math.min(1.2, pow), c: col || [.62 + q() * .06, .5, .37] }); } }
  smoke(x, y, z, k, vx = 0, vz = 0) { const q = Math.random, s = .16 - .1 * k; this.puff(x, y, z, { vx: vx + (q() - .5) * .3, vy: 1.4 + k * 1.8, vz: vz + (q() - .5) * .3, s0: .07, s1: .6 + k * .9, life: 1 + q() * .8, a: .035 + k * .15, c: [s, s, s * 1.05], drag: 1, g: .25 }); }
  clod(x, y, z, vx, vy, vz, s, c = [.32, .22, .14]) { if (this.cl.length >= this.nc) this.cl.shift(); this.cl.push({ x, y, z, vx, vy, vz, s, c, r: Math.random() * 7, t: 0, rest: 0 }); }
  update(dt, cam) {
    const w = this.env.wind, k = this.env.k; let n = 0; const A = this.a.array, B = this.b.array, D = this.c.array; const L = this.p; let m = 0;
    for (const p of L) { p.t += dt; if (p.t >= p.life) continue; const f = Math.exp(-p.drag * dt); p.vx = w.x * .5 + (p.vx - w.x * .5) * f; p.vz = w.z * .5 + (p.vz - w.z * .5) * f; p.vy = p.vy * f + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const u = p.t / p.life, o = n * 4; A[o] = p.x; A[o + 1] = p.y; A[o + 2] = p.z; A[o + 3] = p.s0 + (p.s1 - p.s0) * Math.sqrt(u); B[o] = p.c[0]; B[o + 1] = p.c[1]; B[o + 2] = p.c[2]; B[o + 3] = p.a * Math.min(1, u * 8) * (1 - u) * (1 - u * .3); D[n * 2] = p.r + p.w * p.t; D[n * 2 + 1] = p.q; n++; L[m++] = p; } L.length = m;
    this.g.instanceCount = n; for (const a of [this.a, this.b, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    const s = this.env.sun, e = 1 - this.env.night; this.mat.uniforms.L.value.copy(s.color).multiplyScalar(.12 + s.intensity * .2).addScalar(.4 * e + .02); this.mat.uniforms.F.value.copy(this.env.fog.color); this.mat.uniforms.fd.value = this.env.fog.density;
    const M = this._m ??= new THREE.Matrix4(), Q = this._q ??= new THREE.Quaternion(), E = this._e ??= new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(); let i = 0, j = 0;
    for (const c of this.cl) { c.t += dt; if (c.t > 3.2) continue; if (!c.rest) { c.vy -= 9.81 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; const h = this.hAt(c.x, c.z); if (c.y < h + c.s * .3) { c.y = h + c.s * .3; if (Math.abs(c.vy) > 2.5) { c.vy *= -.18; c.vx *= .5; c.vz *= .5; } else c.rest = 1; } c.r += dt * 5; } const sc = c.s * Math.min(1, (3.2 - c.t) * 2); E.set(c.r, c.r * 1.3, 0); M.compose(V.set(c.x, c.y, c.z), Q.setFromEuler(E), S.setScalar(sc)); this.clods.setMatrixAt(i, M); this.clods.setColorAt(i, C.setRGB(...c.c)); i++; this.cl[j++] = c; } this.cl.length = j; this.clods.count = i; this.clods.instanceMatrix.needsUpdate = true; this.clods.instanceColor.needsUpdate = true;
    const u = this.rain.material.uniforms; u.T.value = this.env.t; u.C.value.copy(cam.position); u.I.value = k.rain; u.L.value = .16 + .7 * e + this.env.flash; this.rain.visible = k.rain > .03;
    if (k.dust > .2 && Math.random() < dt * 24) { const a = Math.random() * 6.3, r = 8 + Math.random() * 40, x = cam.position.x + Math.cos(a) * r, z = cam.position.z + Math.sin(a) * r; this.puff(x, this.hAt(x, z) + .5, z, { vx: w.x * 3, vz: w.z * 3, vy: .5, s0: 1.5, s1: 6, life: 3.5, a: .22 * k.dust, c: [.66, .52, .36], drag: .2 }); }
  }
}
