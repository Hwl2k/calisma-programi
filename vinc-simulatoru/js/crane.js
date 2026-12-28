// Sivri tepesiz (flat-top) kule vinç: kafes kule, bom, karşı bom, kabin, araba, kanca bloğu
// Fizik: dönüş / araba / kaldırma sürücüleri ivme sınırlı, yük sarkacı Verlet + halat kısıtı, rüzgar, yük momenti sınırlayıcı
import * as THREE from 'three';
import { MemberBatch, box, cyl, V, clamp, approach, placeBetween } from './helpers.js';
import { textTexture } from './textures.js';

export const CRANE = {
  H: 45.4, JY: 1.0, jibTip: 58.8, rMin: 3.5, rMax: 56, cjEnd: -18.3,
  maxLoad: 8.0, // t
  slewMax: 0.075, slewAcc: 0.022, trolleyMax: 1.0, trolleyAcc: 0.35, hoistMax: 1.6, hoistAcc: 0.8,
};
// Yük diyagramı: yarıçapa göre izin verilen en büyük yük (t)
export function loadChart(r) { return Math.min(CRANE.maxLoad, CRANE.maxLoad * 16 / Math.max(r, 1)); }

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);

export class TowerCrane {
  constructor(scene, world, M, opts = {}) {
    this.scene = scene; this.world = world; this.M = M;
    this.C = { ...CRANE, ...opts }; this.label = opts.label || ['VT-550 FLAT-TOP', '8 t · 56 m'];
    this.root = new THREE.Group(); if (opts.pos) this.root.position.copy(opts.pos); scene.add(this.root); this.root.updateMatrixWorld(true);
    this.slew = 0.6; this.slewVel = 0; this.r = 22; this.rVel = 0; this.L = 20; this.Lvel = 0;
    this.hoistDrum = 0; this.wheelRot = 0; this.anemo = 0;
    this.load = null; this.resting = false; this.impact = 0;
    this.limit = { overload: false, twoBlock: false, rOut: false, rIn: false, wind: false };
    this.cmd = { slew: 0, trolley: 0, hoist: 0 };
    this.buildBase(); this.buildMast(); this.buildSlewing(); this.buildJib(); this.buildCounterJib(); this.buildCab(); this.buildTrolley(); this.buildHook(); this.buildRopes();
    this.updateTransforms();
    // Sarkacı askıda başlat
    this.anchor(_a);
    this.Q = _a.clone().add(V(0, -(this.L + this.extra()), 0)); this.Qp = this.Q.clone();
  }

  // ---------- MODEL ----------
  buildBase() {
    // Çapraz şasi (X taban) + beton balast blokları + payandalar (referans: flat-top şehir vinçleri)
    const { M } = this; const g = this.root;
    const beam = M.craneYellow;
    for (const rot of [0, Math.PI / 2]) {
      const b = box(9.2, 0.6, 0.55, beam, 0, 0.5, 0, g); b.rotation.y = rot;
      for (const s of [-1, 1]) {
        const ex = Math.cos(rot) * s * 4.4, ez = -Math.sin(rot) * s * 4.4;
        box(1.3, 0.25, 1.3, M.concreteDark, ex, 0.12, ez, g); // beton ayak
        box(0.9, 0.06, 0.9, M.darkSteel, ex, 0.27, ez, g);    // çelik yayma plakası
        for (const [dx, dz] of [[-.32, -.32], [.32, -.32], [-.32, .32], [.32, .32]]) cyl(0.03, 0.03, 0.1, M.chrome, 6, g, { x: ex + dx, y: 0.33, z: ez + dz });
      }
    }
    box(2.1, 0.8, 2.1, beam, 0, 0.6, 0, g); // merkez düğüm
    // Balast blokları (iki taraf, iki sıra)
    for (const sx of [-1, 1]) for (let k = 0; k < 2; k++) for (const sz of [-1, 1]) {
      const bl = box(1.15, 0.95, 1.6, M.concrete, sx * 2.15, 1.27 + k * 0.97, sz * 0.82, g);
      const lug = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 6, 10), M.steel); lug.position.set(sx * 2.15, 1.76 + k * 0.97, sz * 0.82); lug.rotation.x = Math.PI / 2; g.add(lug);
    }
    this.world.addPlatform(-4.6, 4.6, -4.6, 4.6, 0.8);
    this.world.addPlatform(-2.75, -1.55, -1.65, 1.65, 2.72); this.world.addPlatform(1.55, 2.75, -1.65, 1.65, 2.72);
    // Payandalar: kollardan kuleye
    const st = new MemberBatch(M.craneYellow, { box: true });
    for (const [x, z] of [[3.4, 0], [-3.4, 0], [0, 3.4], [0, -3.4]]) st.add(V(x, 0.8, z), V(Math.sign(x) * 0.85, 5.2, Math.sign(z) * 0.85), 0.075);
    g.add(st.build());
    // Temel çevresi bariyer + elektrik panosu
    const rail = new MemberBatch(M.craneRed, { seg: 6 });
    for (const [ax, az, bx, bz] of [[-5.6, -5.6, 5.6, -5.6], [5.6, -5.6, 5.6, 5.6], [5.6, 5.6, -5.6, 5.6], [-5.6, 5.6, -5.6, -5.6]]) {
      for (let t = 0; t <= 1.001; t += 0.25) rail.add(V(ax + (bx - ax) * t, 0, az + (bz - az) * t), V(ax + (bx - ax) * t, 1.1, az + (bz - az) * t), 0.03);
      rail.add(V(ax, 1.05, az), V(bx, 1.05, bz), 0.03); rail.add(V(ax, 0.55, az), V(bx, 0.55, bz), 0.025);
    }
    g.add(rail.build());
    box(0.8, 1.6, 0.4, M.galv, 3.6, 0.8, -5.3, g);
    box(0.7, 0.25, 0.42, M.craneRed, 3.6, 1.65, -5.3, g);
  }

  buildMast() {
    const { M } = this; const C = this.C, w = 0.85, y0 = 0.9;
    const chords = new MemberBatch(M.craneYellow, { box: true }), lac = new MemberBatch(M.craneYellow, { seg: 6 });
    const corners = [[-w, -w], [w, -w], [w, w], [-w, w]];
    const nSec = Math.round((C.H - y0) / 3);
    const plates = [];
    for (let s = 0; s < nSec; s++) {
      const ya = y0 + s * 3, yb = ya + 3, ym = ya + 1.5;
      for (const [x, z] of corners) chords.add(V(x, ya, z), V(x, yb, z), 0.085);
      for (let f = 0; f < 4; f++) {
        const [x1, z1] = corners[f], [x2, z2] = corners[(f + 1) % 4];
        // Yatay + Z çapraz (zikzak) örgü
        lac.add(V(x1, ya + 0.12, z1), V(x2, ya + 0.12, z2), 0.045);
        lac.add(V(x1, ym, z1), V(x2, ym, z2), 0.032);
        lac.add(V(x1, ya + 0.12, z1), V(x2, ym, z2), 0.04);
        lac.add(V(x2, ym, z2), V(x1, yb - 0.12, z1), 0.04);
      }
      // iç yatay çapraz (diyafram)
      if (s % 3 === 0) lac.add(V(-w, ya + 0.12, -w), V(w, ya + 0.12, w), 0.03);
      for (const [x, z] of corners) plates.push([x, ya, z]);
    }
    this.root.add(chords.build(), lac.build());
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.32, 0.26), M.craneYellow, plates.length);
    const bm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 6), M.darkSteel, plates.length * 2);
    const m4 = new THREE.Matrix4();
    plates.forEach(([x, y, z], i) => {
      m4.makeTranslation(x, y, z); pm.setMatrixAt(i, m4);
      m4.makeRotationZ(Math.PI / 2); m4.setPosition(x, y + 0.08, z + Math.sign(z) * 0.14); bm.setMatrixAt(i * 2, m4);
      m4.makeRotationX(Math.PI / 2); m4.setPosition(x + Math.sign(x) * 0.14, y - 0.08, z); bm.setMatrixAt(i * 2 + 1, m4);
    });
    pm.castShadow = bm.castShadow = true; this.root.add(pm, bm);
    // İç merdiven, sırt kafesi, dinlenme sahanlıkları
    const lad = new MemberBatch(M.galv, { seg: 5 });
    const lx = -0.55, lz = 0.6;
    lad.add(V(lx - 0.22, y0, lz), V(lx - 0.22, C.H, lz), 0.022); lad.add(V(lx + 0.22, y0, lz), V(lx + 0.22, C.H, lz), 0.022);
    for (let y = y0 + 0.3; y < C.H; y += 0.3) lad.add(V(lx - 0.22, y, lz), V(lx + 0.22, y, lz), 0.014);
    for (let y = y0 + 2.5; y < C.H; y += 1.0) {
      const pts = 8; for (let i = 0; i < pts; i++) { const a0 = Math.PI * i / pts, a1 = Math.PI * (i + 1) / pts; lad.add(V(lx - Math.cos(a0) * 0.35, y, lz - Math.sin(a0) * 0.6), V(lx - Math.cos(a1) * 0.35, y, lz - Math.sin(a1) * 0.6), 0.012); }
    }
    this.root.add(lad.build());
    for (let y = y0 + 9; y < C.H; y += 9) { const p = box(1.5, 0.04, 1.5, M.grating, 0, y, 0, this.root); p.castShadow = false; }
    box(2.0, 0.4, 2.0, M.craneYellow, 0, C.H - 0.2, 0, this.root);
    // Kule kimlik levhası (mavi)
    const t = textTexture([this.label[0].split(' ')[0], this.label[1]], { w: 256, h: 512, bg: '#1550a8', fg: '#ffffff', font: 'bold 50px Arial' });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.5), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }));
    sign.position.set(0, C.H - 9, w + 0.1); this.root.add(sign);
    const s2 = sign.clone(); s2.position.z = -w - 0.1; s2.rotation.y = Math.PI; this.root.add(s2);
  }

  buildSlewing() {
    const { M } = this; const C = this.C;
    this.slewG = new THREE.Group(); this.slewG.position.y = C.H; this.root.add(this.slewG);
    const g = this.slewG;
    cyl(1.15, 1.15, 0.28, M.darkSteel, 40, g, { y: 0.14 });
    const gear = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.05, 6, 80), M.steel); gear.rotation.x = Math.PI / 2; gear.position.y = 0.12; g.add(gear);
    box(2.6, 0.5, 2.6, M.craneYellow, 0, 0.53, 0, g);
    // Döner motor-redüktörler
    for (const [x, z] of [[0.95, 0.95], [-0.95, -0.95]]) {
      cyl(0.17, 0.17, 0.5, M.steel, 14, g, { x, y: 0.2, z });
      cyl(0.21, 0.21, 0.55, M.craneRed, 14, g, { x, y: 1.06, z });
      cyl(0.13, 0.13, 0.12, M.darkSteel, 10, g, { x, y: 1.4, z });
    }
    // Merkez çatkı (bom ve karşı bomu bağlar)
    const fr = new MemberBatch(M.craneYellow, { box: true });
    const top = C.JY + 1.75;
    for (const [x, z] of [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]]) fr.add(V(x, 0.78, z), V(x * 0.6, top, 0), 0.08);
    fr.add(V(-1.3, top, 0), V(1.3, top, 0), 0.09);
    g.add(fr.build());
    // Anemometre direği
    cyl(0.03, 0.03, 1.6, M.galv, 6, g, { x: -1.0, y: top + 0.8, z: 0 });
    this.anemoG = new THREE.Group(); this.anemoG.position.set(-1.0, top + 1.62, 0); g.add(this.anemoG);
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2; const arm = box(0.28, 0.012, 0.012, M.black, Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14, this.anemoG); arm.rotation.y = -a;
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6, 0, Math.PI), M.black); cup.position.set(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28); cup.rotation.y = -a; this.anemoG.add(cup);
    }
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), M.redLight); tl.position.set(-1.0, top + 1.85, 0); g.add(tl);
    this.lights = [tl];
  }

  buildJib() {
    const { M } = this; const C = this.C, g = this.slewG, y = C.JY, hz = 0.8, ht = 1.75, x0 = 1.3, x1 = C.jibTip, P = 2.5;
    const ch = new MemberBatch(M.craneYellow, { box: true }), lac = new MemberBatch(M.craneYellow, { seg: 6 });
    ch.add(V(x0, y, -hz), V(x1, y, -hz), 0.1); ch.add(V(x0, y, hz), V(x1, y, hz), 0.1);
    ch.add(V(x0 - 0.1, y + ht, 0), V(x1 - 1.25, y + ht, 0), 0.09);
    // uç burun
    lac.add(V(x1 - 1.25, y + ht, 0), V(x1, y, -hz), 0.06); lac.add(V(x1 - 1.25, y + ht, 0), V(x1, y, hz), 0.06);
    const n = Math.round((x1 - x0) / P);
    for (let i = 0; i <= n; i++) {
      const xa = x0 + i * P, xm = xa + P / 2, xb = xa + P;
      lac.add(V(xa, y, -hz), V(xa, y, hz), 0.045);
      if (i < n) {
        lac.add(V(xa, y, -hz), V(xb, y, hz), 0.035); // alt düzlem çaprazı
        if (xm < x1 - 1.25) for (const z of [-hz, hz]) { lac.add(V(xa, y, z), V(xm, y + ht, 0), 0.042); lac.add(V(xm, y + ht, 0), V(xb, y, z), 0.042); }
      }
    }
    g.add(ch.build(), lac.build());
    // Bakım geçidi ızgarası + korkuluk teli
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 2, 0.6).rotateX(-Math.PI / 2), M.grating);
    walk.material = M.grating.clone(); walk.material.map = M.grating.map.clone(); walk.material.map.repeat.set((x1 - x0) / 1.2, 0.5); walk.material.map.needsUpdate = true;
    walk.position.set((x0 + x1) / 2 - 1, y + 0.06, 0); g.add(walk);
    const lifeline = new MemberBatch(M.steel, { seg: 4 });
    lifeline.add(V(x0, y + 1.0, 0.25), V(x1 - 3, y + 1.0, 0.25), 0.008);
    g.add(lifeline.build());
    // Uç: ikaz lambası, kırmızı-beyaz uç
    box(0.3, 0.4, 1.8, M.craneRed, x1 + 0.1, y + 0.1, 0, g);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), M.redLight); tl.position.set(x1 + 0.1, y + 0.45, 0); g.add(tl); this.lights.push(tl);
    // Yük diyagramı tabelaları (bom üzerinde)
    for (const r of [15, 25, 35, 45, 56].filter(r => r < C.jibTip - 1)) {
      const t = textTexture([`${loadChart(r).toFixed(1).replace('.', ',')} t`, `${r} m`], { w: 256, h: 256, bg: '#ffffff', fg: '#c40f0f', font: 'bold 78px Arial' });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.6 }));
      pl.position.set(r, y + 0.95, hz + 0.08); g.add(pl);
      const pl2 = pl.clone(); pl2.position.z = -hz - 0.08; pl2.rotation.y = Math.PI; g.add(pl2);
    }
    // Model levhası
    const brand = textTexture(this.label, { w: 1024, h: 256, bg: '#f2b705', fg: '#111111', font: 'bold 92px Arial', border: false });
    const bp = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.3), new THREE.MeshStandardMaterial({ map: brand, side: THREE.DoubleSide, roughness: 0.5 }));
    bp.position.set(-7, C.JY + 1.25, 1.17); this.brand = bp;
  }

  buildCounterJib() {
    const { M } = this; const C = this.C, g = this.slewG, y = C.JY, x0 = -1.3, x1 = C.cjEnd;
    const ch = new MemberBatch(M.craneYellow, { box: true }), lac = new MemberBatch(M.craneYellow, { seg: 6 });
    for (const z of [-1.0, 1.0]) { ch.add(V(x0, y, z), V(x1, y, z), 0.16); ch.add(V(x0, y + 0.6, z), V(x1 + 2, y + 0.6, z), 0.07); }
    for (let x = x0; x >= x1 - 0.01; x -= 1.7) {
      lac.add(V(x, y, -1.0), V(x, y, 1.0), 0.06);
      for (const z of [-1, 1]) lac.add(V(x, y, z), V(x, y + 0.6, z), 0.04);
    }
    // Karşı bom → tepe bağlantı çubukları (flat-top: kısa askı)
    for (const z of [-1, 1]) lac.add(V(-1.0, y + 1.75, 0), V(-8, y + 0.6, z), 0.06);
    g.add(ch.build(), lac.build());
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(x0 - x1, 1.9).rotateX(-Math.PI / 2), M.grating.clone());
    deck.material.map = M.grating.map.clone(); deck.material.map.repeat.set(12, 1.5); deck.material.map.needsUpdate = true;
    deck.position.set((x0 + x1) / 2, y + 0.17, 0); g.add(deck);
    // Korkuluk (karşı bom iki yanı)
    const hr = new MemberBatch(M.craneYellow, { seg: 6 });
    for (const z of [-1.1, 1.1]) {
      for (let x = x0; x >= x1 + 3; x -= 1.7) hr.add(V(x, y + 0.17, z), V(x, y + 1.25, z), 0.022);
      hr.add(V(x0, y + 1.25, z), V(x1 + 3, y + 1.25, z), 0.022); hr.add(V(x0, y + 0.7, z), V(x1 + 3, y + 0.7, z), 0.018);
    }
    g.add(hr.build());
    // Kaldırma vinci: motor + redüktör + tambur
    box(1.6, 0.25, 1.6, M.darkSteel, -6.5, y + 0.3, 0, g);
    this.drum = cyl(0.42, 0.42, 1.2, M.darkSteel, 24, g, { x: -6.5, y: y + 0.9, z: 0, rx: Math.PI / 2 });
    for (const z of [-0.65, 0.65]) cyl(0.55, 0.55, 0.06, M.craneYellow, 24, g, { x: -6.5, y: y + 0.9, z, rx: Math.PI / 2 });
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.15, 24, 1), new THREE.MeshStandardMaterial({ color: 0x3a3c40, metalness: 0.8, roughness: 0.4, normalMap: this.world.T.corrugated.normalMap }));
    wrap.rotation.x = Math.PI / 2; this.drum.add(wrap); wrap.rotation.x = 0;
    cyl(0.33, 0.33, 0.9, M.blue, 18, g, { x: -6.5, y: y + 0.9, z: -1.2, rx: Math.PI / 2 });
    box(0.6, 0.7, 0.55, M.darkSteel, -6.5, y + 0.85, 0.95, g);
    // Elektrik dolabı (frekans konvertörleri)
    box(1.4, 1.5, 0.7, M.galv, -3.8, y + 0.92, 0.55, g);
    box(1.42, 0.1, 0.72, M.craneYellow, -3.8, y + 1.7, 0.55, g);
    // Karşı ağırlık blokları (beton)
    for (let i = 0; i < 5; i++) {
      const x = x1 + 0.4 + i * 0.62;
      box(0.58, 2.6, 2.3, M.concreteDark, x, y - 0.9, 0, g);
      for (const z of [-0.6, 0.6]) { const lug = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 10), M.steel); lug.position.set(x, y + 0.45, z); lug.rotation.y = Math.PI / 2; g.add(lug); }
    }
    box(3.4, 0.2, 2.6, M.craneYellow, x1 + 1.6, y - 2.25, 0, g);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), M.redLight); tl.position.set(x1, y + 0.75, 0); g.add(tl); this.lights.push(tl);
    g.add(this.brand);
    const bp2 = this.brand.clone(); bp2.position.z = -1.17; bp2.rotation.y = Math.PI; g.add(bp2);
  }

  buildCab() {
    const { M } = this;
    const cab = new THREE.Group(); cab.position.set(0.15, -1.55, 1.75); this.slewG.add(cab); this.cab = cab;
    const L = 2.0, W = 1.5, H = 2.25;
    // Taşıyıcı platform + korkuluk
    box(2.6, 0.12, 2.6, M.grating, 0.9, -0.06, -0.2, cab).castShadow = false;
    const st = new MemberBatch(M.craneYellow, { box: true }); st.add(V(-0.3, 0, -0.8), V(-0.3, 2.2, -1.4), 0.06); st.add(V(1.8, 0, -0.8), V(1.6, 2.2, -1.4), 0.06); cab.add(st.build());
    // Gövde: arka duvar, çatı, yan alt paneller, ön ve yan camlar
    const shell = M.white.clone(); shell.color.set(0xf4f1e8);
    box(0.06, H, W, shell, 0, H / 2, 0, cab);
    box(L + 0.1, 0.08, W + 0.06, M.craneYellow, L / 2, H, 0, cab);
    box(L, 0.08, W, M.darkSteel, L / 2, 0.04, 0, cab);
    for (const z of [-W / 2, W / 2]) box(L * 0.55, 0.85, 0.04, shell, L * 0.27, 0.45, z, cab);
    // çerçeve dikmeleri
    for (const [x, z] of [[0, -W / 2], [0, W / 2], [L, -W / 2], [L, W / 2]]) box(0.06, H, 0.06, M.darkSteel, x - (x ? 0.03 : -0.03), H / 2, z, cab);
    for (const z of [-W / 2, W / 2]) box(L, 0.05, 0.05, M.darkSteel, L / 2, 0.9, z, cab);
    const glass = (w, h, x, y, z, ry = 0, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.glass); m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); m.renderOrder = 2; cab.add(m); return m; };
    glass(W, H - 0.1, L, H / 2, 0, Math.PI / 2);
    for (const z of [-W / 2, W / 2]) glass(L, H - 0.95, L / 2, 0.9 + (H - 0.95) / 2, z, 0);
    glass(L * 0.45, 0.85, L * 0.77, 0.45, -W / 2); glass(L * 0.45, 0.85, L * 0.77, 0.45, W / 2);
    // Zemin camı (aşağı bakış)
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.1).rotateX(-Math.PI / 2), M.glass); fg.position.set(1.6, 0.085, 0); cab.add(fg);
    // Silecek
    const wip = box(0.015, 0.55, 0.015, M.black, L + 0.03, 0.4, 0.2, cab); wip.rotation.x = 1.35;
    // Koltuk
    const seatG = new THREE.Group(); seatG.position.set(0.85, 0, 0); cab.add(seatG);
    cyl(0.06, 0.08, 0.42, M.darkSteel, 10, seatG, { y: 0.29 });
    box(0.52, 0.12, 0.5, M.seat, 0, 0.55, 0, seatG);
    box(0.1, 0.75, 0.5, M.seat, -0.27, 0.95, 0, seatG).rotation.z = 0.15;
    box(0.08, 0.2, 0.3, M.seat, -0.33, 1.42, 0, seatG);
    // Kumanda konsolları (kolçak) + joystickler
    this.sticks = [];
    for (const s of [-1, 1]) {
      box(0.6, 0.12, 0.18, M.black, 0.15, 0.72, s * 0.36, seatG);
      box(0.18, 0.06, 0.16, M.darkSteel, 0.32, 0.8, s * 0.36, seatG);
      const piv = new THREE.Group(); piv.position.set(0.32, 0.83, s * 0.36); seatG.add(piv);
      cyl(0.035, 0.05, 0.05, M.rubber, 10, piv, { y: 0.02 });
      cyl(0.014, 0.014, 0.16, M.chrome, 8, piv, { y: 0.1 });
      const knob = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.07, 4, 10), M.black); knob.position.y = 0.21; piv.add(knob);
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), M.craneRed); btn.position.set(0.0, 0.27, 0); piv.add(btn);
      this.sticks.push(piv);
      // Düğme sıraları
      for (let i = 0; i < 3; i++) { const b = cyl(0.012, 0.012, 0.01, i ? M.amberLight : M.craneRed, 8, seatG, { x: 0.0 + i * 0.08, y: 0.785, z: s * 0.36 }); }
    }
    // LMI ekranı (canlı doku)
    const c = document.createElement('canvas'); c.width = 512; c.height = 320; this.screenCanvas = c;
    this.screenTex = new THREE.CanvasTexture(c); this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const scrM = new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.225), scrM);
    scr.position.set(1.42, 0.98, 0.5); scr.rotation.set(-0.35, -Math.PI / 2 - 0.75, 0, 'YXZ'); cab.add(scr);
    const sb = box(0.4, 0.26, 0.04, M.black, 0, 0, 0, cab); sb.position.copy(scr.position); sb.rotation.copy(scr.rotation); sb.translateZ(-0.025);
    cyl(0.015, 0.015, 0.25, M.darkSteel, 6, cab, { x: 1.46, y: 0.8, z: 0.54 });
    // Tavan: güneşlik, klima, telsiz
    box(0.5, 0.03, 1.2, M.black, 1.8, H - 0.12, 0, cab).rotation.z = 0.3;
    box(0.4, 0.16, 0.5, M.white, 0.3, H - 0.14, 0, cab);
    box(0.14, 0.2, 0.06, M.black, 0.1, 1.6, -0.6, cab);
    // Kabin dış klima
    box(0.4, 0.55, 0.9, M.white, -0.24, 1.5, 0, cab);
    this.cabEye = V(0.95, 1.38, 0);
  }

  buildTrolley() {
    const { M } = this; const C = this.C;
    const t = new THREE.Group(); this.slewG.add(t); this.trolley = t;
    box(1.7, 0.2, 0.25, M.craneYellow, 0, -0.2, -0.65, t); box(1.7, 0.2, 0.25, M.craneYellow, 0, -0.2, 0.65, t);
    box(0.25, 0.18, 1.3, M.craneYellow, -0.7, -0.22, 0, t); box(0.25, 0.18, 1.3, M.craneYellow, 0.7, -0.22, 0, t);
    for (const z of [-0.8, 0.8]) for (const x of [-0.65, 0.65]) box(0.12, 0.35, 0.08, M.craneYellow, x, -0.05, z - Math.sign(z) * 0.08, t);
    this.wheels = [];
    for (const z of [-0.8, 0.8]) for (const x of [-0.65, 0.65]) { const w = cyl(0.14, 0.14, 0.07, M.darkSteel, 16, t, { x, y: 0.22, z: z - Math.sign(z) * 0.0, rx: Math.PI / 2 }); this.wheels.push(w); }
    // Halat makaraları
    this.sheaves = [];
    for (const x of [-0.3, 0.3]) { const s = cyl(0.25, 0.25, 0.08, M.craneRed, 20, t, { x, y: -0.5, rx: Math.PI / 2 }); this.sheaves.push(s); box(0.6, 0.06, 0.14, M.craneYellow, x, -0.32, 0, t); }
    // Bakım sepeti
    const bk = new MemberBatch(M.craneYellow, { seg: 5 });
    for (const [x, z] of [[-0.6, 0.9], [0.6, 0.9], [-0.6, 1.6], [0.6, 1.6]]) bk.add(V(x, -0.2, z), V(x, -1.4, z), 0.02);
    for (const yy of [-0.8, -1.4]) { bk.add(V(-0.6, yy, 0.9), V(0.6, yy, 0.9), 0.02); bk.add(V(-0.6, yy, 1.6), V(0.6, yy, 1.6), 0.02); bk.add(V(-0.6, yy, 0.9), V(-0.6, yy, 1.6), 0.02); bk.add(V(0.6, yy, 0.9), V(0.6, yy, 1.6), 0.02); }
    t.add(bk.build());
    box(1.2, 0.04, 0.7, M.grating, 0, -1.4, 1.25, t);
    // Kanca kamerası
    box(0.18, 0.14, 0.24, M.black, 0, -0.42, -0.45, t);
  }

  buildHook() {
    const { M } = this;
    const h = new THREE.Group(); this.scene.add(h); this.hook = h;
    this.blockSheave = cyl(0.3, 0.3, 0.12, M.darkSteel, 24, h, { rx: Math.PI / 2 });
    for (const z of [-0.13, 0.13]) {
      const shp = new THREE.Shape(); shp.moveTo(-0.42, 0.18); shp.lineTo(0.42, 0.18); shp.lineTo(0.42, -0.6); shp.lineTo(0.2, -0.82); shp.lineTo(-0.2, -0.82); shp.lineTo(-0.42, -0.6); shp.closePath();
      const geo = new THREE.ExtrudeGeometry(shp, { depth: 0.05, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 });
      geo.translate(0, 0, -0.025);
      const pl = new THREE.Mesh(geo, M.craneYellow); pl.position.z = z; pl.castShadow = true; h.add(pl);
      // kırmızı-beyaz uyarı şeritleri
      const st = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.22), new THREE.MeshStandardMaterial({ map: textTexture([''], { w: 256, h: 64, bg: '#ffffff', stripe: true, border: false }), roughness: 0.6 }));
      st.position.set(0, -0.45, z + Math.sign(z) * 0.037); if (z < 0) st.rotation.y = Math.PI; h.add(st);
      const lb = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.16), new THREE.MeshStandardMaterial({ map: textTexture(['SWL 8 t'], { w: 256, h: 80, bg: '#f2b705', fg: '#111', font: 'bold 52px Arial', border: false }) }));
      lb.position.set(0, -0.12, z + Math.sign(z) * 0.037); if (z < 0) lb.rotation.y = Math.PI; h.add(lb);
    }
    cyl(0.05, 0.05, 0.34, M.chrome, 10, h, { rx: Math.PI / 2 });
    box(0.36, 0.14, 0.26, M.darkSteel, 0, -0.88, 0, h);
    cyl(0.06, 0.06, 0.22, M.steel, 12, h, { y: -1.03 });
    // Kanca (dövme) – yay + uç
    const hk = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.055, 10, 24, Math.PI * 1.45), M.darkSteel);
    hk.position.set(0, -1.28, 0); hk.rotation.z = Math.PI * 0.72; hk.castShadow = true; h.add(hk);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 10), M.darkSteel); tip.position.set(0.16, -1.14, 0); tip.rotation.z = -0.3; h.add(tip);
    const latch = box(0.012, 0.2, 0.04, M.chrome, 0.07, -1.12, 0, h); latch.rotation.z = -0.9;
    this.hookTipLocal = V(0, -1.4, 0);
  }

  buildRopes() {
    const mk = (r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6), this.M.rope); m.castShadow = true; m.userData.r = r; return m; };
    this.falls = [mk(0.011), mk(0.011)]; this.falls.forEach(f => this.scene.add(f));
    this.jibRopes = [mk(0.01), mk(0.01), mk(0.007), mk(0.007)]; this.jibRopes.forEach(r => this.slewG.add(r));
    this.cjRope = mk(0.01); this.slewG.add(this.cjRope);
  }

  // ---------- FİZİK ----------
  extra() { // halat ucundan sistem kütle merkezine uzaklık
    if (!this.load) return 0.5;
    const l = this.load, mb = 0.5, ml = l.mass;
    const dLoad = 1.36 + l.slingLen + l.size[1] * 0.5;
    return (mb * 0.5 + ml * dLoad) / (mb + ml);
  }
  bottomBelowQ() { // Q noktasından en alt noktaya düşey mesafe
    if (!this.load) return 1.4 - 0.5;
    return 1.36 + this.load.slingLen + this.load.size[1] - this.extra();
  }
  anchor(out) { return this.slewG.localToWorld(out.set(this.r, CRANE.JY - 0.5, 0)); }
  hangingMass() { return this.load && !this.resting ? this.load.mass : 0; }
  loadPct() { return this.hangingMass() / loadChart(this.r) * 100; }

  update(dt, input, fine) {
    const C = this.C, w = this.world.wind;
    const k = fine ? 0.3 : 1;
    let cs = input.slew, ct = input.trolley, ch = input.hoist;
    // Limitler
    const pct = this.loadPct();
    this.limit.overload = pct > 100;
    this.limit.pre = pct > 90;
    this.limit.wind = w.speed > 20;
    if (this.limit.overload) { if (ch > 0) ch = 0; if (ct > 0) ct = 0; }
    if (this.limit.wind) { cs *= 0.3; }
    this.limit.twoBlock = this.L <= 2.6 && ch > 0;
    if (this.L <= 2.6 && ch > 0) ch = 0;
    if (this.r >= C.rMax - 0.05 && ct > 0) ct = 0;
    if (this.r <= C.rMin + 0.05 && ct < 0) ct = 0;
    this.cmd.slew = cs; this.cmd.trolley = ct; this.cmd.hoist = ch;
    // Sürücüler (frekans konvertörlü rampa)
    const lf = this.hangingMass() / C.maxLoad;
    this.slewVel = approach(this.slewVel, cs * C.slewMax * k * (1 - 0.25 * lf), C.slewAcc * dt * (cs === 0 ? 0.8 : 1));
    this.rVel = approach(this.rVel, ct * C.trolleyMax * k, C.trolleyAcc * dt);
    const hv = C.hoistMax * (1 - 0.55 * lf) * k;
    this.Lvel = approach(this.Lvel, -ch * hv, C.hoistAcc * dt);
    this.slew += this.slewVel * dt;
    this.r = clamp(this.r + this.rVel * dt, C.rMin, C.rMax); if (this.r === C.rMin || this.r === C.rMax) this.rVel = 0;
    this.L = clamp(this.L + this.Lvel * dt, 2.5, 75); if (this.L === 2.5) this.Lvel = Math.max(0, this.Lvel);
    this.updateTransforms();
    // Sarkaç (alt adımlar)
    const sub = 4, h = dt / sub;
    const A = this.anchor(_a);
    const Ls = this.L + this.extra();
    const mass = (0.5 + (this.load ? this.load.mass : 0)) * 1000;
    const area = 0.35 + (this.load ? this.load.size[0] * this.load.size[1] * 0.6 + this.load.size[2] * this.load.size[1] * 0.4 : 0);
    const wy = Math.max(1, this.Q.y);
    const vw = w.speed * Math.pow(wy / 10, 0.14);
    const Fw = 0.613 * vw * vw * 1.2 * area;
    const ax = w.dir.x * Fw / mass, az = w.dir.y * Fw / mass;
    this.impact = 0; let rest = false;
    for (let s = 0; s < sub; s++) {
      const vx = (this.Q.x - this.Qp.x) * (1 - 0.06 * h), vy = (this.Q.y - this.Qp.y) * (1 - 0.06 * h), vz = (this.Q.z - this.Qp.z) * (1 - 0.06 * h);
      this.Qp.copy(this.Q);
      this.Q.x += vx + ax * h * h; this.Q.y += vy - 9.81 * h * h; this.Q.z += vz + az * h * h;
      // Halat kısıtı (yalnızca gerilme, gevşeyebilir)
      _b.subVectors(this.Q, A); const d = _b.length();
      if (d > Ls) this.Q.copy(A).addScaledVector(_b, Ls / d);
      // Zemin/döşeme teması
      const bOff = this.bottomBelowQ();
      let sup;
      if (this.load) { this.load.pos.set(this.Q.x, this.Q.y - bOff + 0.0, this.Q.z); sup = this.load.support(this.Q.y - bOff); }
      else sup = this.world.heightAt(this.Q.x, this.Q.z, this.Q.y - bOff);
      const minY = sup + bOff;
      if (this.Q.y <= minY + 0.002) {
        const vimp = (this.Qp.y - this.Q.y) / h;
        if (this.Q.y < minY) { this.impact = Math.max(this.impact, vimp); this.Q.y = minY; }
        this.Qp.y = this.Q.y;
        // Sürtünme: yere oturan yük kaymaz
        this.Qp.x += (this.Q.x - this.Qp.x) * 0.6; this.Qp.z += (this.Q.z - this.Qp.z) * 0.6;
        rest = true;
      }
    }
    // Gevşek halat: yük destekte, halat gerilmesi yok
    _b.subVectors(this.Q, A);
    this.slack = _b.length() < Ls - 0.05;
    this.resting = rest || (this.slack && this.load && this.load.resting);
    if (this.load) {
      this.load.resting = rest;
      // Kılavuz halat (yer ekibi) ile döndürme + rüzgar momenti
      this.load.yawVel += (input.rotate * 0.25 - this.load.yawVel * 0.8 + Math.sin(w.t * 0.7) * w.gust * 0.002) * dt;
      if (rest) this.load.yawVel *= 0.9;
      this.load.yaw += this.load.yawVel * dt;
    }
    this.syncHook(A, Ls);
    // Animasyonlar
    this.drum.rotation.y += this.Lvel * dt / 0.45 * 2;
    for (const wh of this.wheels) wh.rotation.y += this.rVel * dt / 0.14;
    for (const s of this.sheaves) s.rotation.y += this.Lvel * dt / 0.25;
    this.blockSheave.rotation.y += this.Lvel * dt / 0.3;
    this.anemoG.rotation.y -= w.speed * dt * 1.4;
    this.sticks[0].rotation.set(-cs * 0.35, 0, -ct * 0.35);
    this.sticks[1].rotation.set(0, 0, ch * 0.35);
  }

  updateTransforms() {
    this.slewG.rotation.y = this.slew;
    this.trolley.position.set(this.r, CRANE.JY, 0);
    this.slewG.updateMatrixWorld(true);
  }

  syncHook(A, Ls) {
    const dir = _b.subVectors(this.Q, A); const d = dir.length(); dir.multiplyScalar(1 / Math.max(d, 1e-4));
    const ex = this.extra();
    if (this.slack) dir.set(0, -1, 0);
    // halat ucu (blok makara merkezi)
    const P = _c.copy(this.Q).addScaledVector(dir, -ex);
    this.hook.position.copy(P);
    _q.setFromUnitVectors(_up, dir.clone().negate());
    this.hook.quaternion.copy(_q).multiply(new THREE.Quaternion().setFromAxisAngle(_up, this.slew));
    this.hook.updateMatrixWorld(true);
    // halat düşüşleri
    for (let i = 0; i < 2; i++) {
      const top = this.slewG.localToWorld(new THREE.Vector3(this.r + (i ? 0.3 : -0.3), CRANE.JY - 0.5, 0));
      const bot = this.hook.localToWorld(new THREE.Vector3(i ? 0.3 : -0.3, 0, 0));
      placeBetween(this.falls[i], top, bot, 0.011);
    }
    // Bom boyunca halatlar (yerel)
    const y = CRANE.JY - 0.15;
    placeBetween(this.jibRopes[0], V(1.3, y, 0), V(this.r - 0.3, y, 0), 0.01);
    placeBetween(this.jibRopes[1], V(this.r + 0.3, y, 0), V(this.C.jibTip, y, 0), 0.01);
    placeBetween(this.jibRopes[2], V(1.3, CRANE.JY - 0.05, 0.3), V(this.r - 0.8, CRANE.JY - 0.05, 0.3), 0.007);
    placeBetween(this.jibRopes[3], V(this.r + 0.8, CRANE.JY - 0.05, 0.3), V(this.C.jibTip, CRANE.JY - 0.05, 0.3), 0.007);
    placeBetween(this.cjRope, V(-6.5, CRANE.JY + 1.3, 0), V(1.3, y, 0), 0.01);
    // Yük
    const hp = this.hookPoint(new THREE.Vector3());
    if (this.load) {
      const l = this.load;
      l.pos.set(this.Q.x, this.Q.y - this.bottomBelowQ(), this.Q.z);
      if (!this.slack) { // askıda: kanca noktası altında
        l.pos.x = hp.x + dir.x * (l.slingLen + l.size[1]); l.pos.z = hp.z + dir.z * (l.slingLen + l.size[1]);
      }
      l.sync(hp);
    }
  }
  hookPoint(out) { return this.hook.localToWorld(out.copy(this.hookTipLocal)); }

  tryAttach(loads) {
    if (this.load) {
      if (!this.resting) return { ok: false, msg: 'Yük askıda – önce yere/döşemeye indirin' };
      const l = this.load; l.attached = false; l.resting = true; l.yawVel = 0; l.sync(null);
      this.load = null;
      const A = this.anchor(_a);
      this.Q.copy(this.hook.position).add(V(0, -0.5, 0)); this.Qp.copy(this.Q);
      this.L = Math.max(2.5, A.distanceTo(this.hook.position));
      return { ok: true, detached: l, msg: `${l.name} çözüldü` };
    }
    const hp = this.hookPoint(new THREE.Vector3());
    let best = null, bd = 1e9;
    for (const l of loads) {
      if (l.attached || l.done) continue;
      const top = l.topCenter(new THREE.Vector3());
      const dh = Math.hypot(hp.x - top.x, hp.z - top.z), dv = hp.y - top.y;
      if (dh < 1.4 && dv > 0.6 && dv < 4.2 && dh < bd) { best = l; bd = dh; }
    }
    if (!best) return { ok: false, msg: 'Bağlanacak yük yok – kancayı yükün 1–4 m üstüne getirin' };
    const l = best; l.attached = true; this.load = l;
    l.slingLen = clamp(hp.y - (l.pos.y + l.size[1]) - 0.05, 0.6, 4.0);
    const A = this.anchor(_a);
    this.Q.set(l.pos.x, l.pos.y + this.bottomBelowQ(), l.pos.z); this.Qp.copy(this.Q);
    const ex = this.extra();
    this.L = clamp(A.distanceTo(this.Q) - ex, 2.5, 75);
    this.resting = true;
    return { ok: true, attached: l, msg: `${l.name} bağlandı (${l.mass.toFixed(1)} t)` };
  }

  // Kabin ekranı (LMI)
  drawScreen(wind) {
    const c = this.screenCanvas, x = c.getContext('2d');
    x.fillStyle = '#06131b'; x.fillRect(0, 0, 512, 320);
    x.fillStyle = '#2fd1ff'; x.font = 'bold 26px Arial'; x.fillText('YÜK MOMENT SINIRLAYICI', 18, 36);
    const pct = this.loadPct();
    const rows = [['Yük', `${this.hangingMass().toFixed(2)} t`], ['Yarıçap', `${this.r.toFixed(1)} m`], ['Maks.', `${loadChart(this.r).toFixed(2)} t`], ['Kanca', `${this.hook.position.y.toFixed(1)} m`], ['Rüzgar', `${(wind.speed * 3.6).toFixed(0)} km/s`]];
    x.font = '24px Arial';
    rows.forEach(([a, b], i) => { x.fillStyle = '#8fb4c4'; x.fillText(a, 18, 78 + i * 36); x.fillStyle = '#ffffff'; x.fillText(b, 150, 78 + i * 36); });
    x.fillStyle = '#132a36'; x.fillRect(330, 60, 60, 240);
    const hgt = Math.min(1.1, pct / 100) * 240 / 1.1;
    x.fillStyle = pct > 100 ? '#ff2a2a' : pct > 90 ? '#ffb000' : '#28d86a'; x.fillRect(330, 300 - hgt, 60, hgt);
    x.fillStyle = '#fff'; x.fillRect(326, 300 - 240 / 1.1, 68, 3);
    x.font = 'bold 30px Arial'; x.fillText(`%${pct.toFixed(0)}`, 404, 190);
    this.screenTex.needsUpdate = true;
  }
}
