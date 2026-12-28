// 20 t sınıfı paletli ekskavatör: alt şasi + animasyonlu palet pabuçları, üst yapı, kabin,
// muz bom, arm, kova, gerçek 4 çubuk kova bağlantısı ve konumdan hesaplanan hidrolik silindirler
import * as THREE from 'three';
import { MemberBatch, box, cyl, V, clamp, approach, placeBetween } from './helpers.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export const EX = {
  boom: { min: -0.75, max: 1.05, rate: 0.32 },
  arm: { min: -2.55, max: -0.55, rate: 0.42 },
  bucket: { min: -2.1, max: 1.2, rate: 0.85 },
  swingMax: 0.85, swingAcc: 0.9, trackMax: 1.4, bucketCap: 1.0,
  boomPivot: V(0.35, 1.05, 0.12), boomLen: 5.7, armLen: 2.95,
};

// Hidrolik silindir: gövde A'dan, mil B'den
class Cylinder {
  constructor(parent, M, rBarrel, lBarrel, rRod, lRod) {
    this.g = new THREE.Group(); parent.add(this.g);
    this.barrel = new THREE.Mesh(new THREE.CylinderGeometry(rBarrel, rBarrel, 1, 16), M.exYellow); this.barrel.castShadow = true;
    this.rod = new THREE.Mesh(new THREE.CylinderGeometry(rRod, rRod, 1, 12), M.chrome); this.rod.castShadow = true;
    this.capA = new THREE.Mesh(new THREE.CylinderGeometry(rBarrel * 1.15, rBarrel * 1.15, 0.12, 16), M.darkSteel);
    this.capB = new THREE.Mesh(new THREE.CylinderGeometry(rRod * 1.6, rRod * 1.6, rBarrel * 1.6, 12), M.darkSteel);
    this.gland = new THREE.Mesh(new THREE.CylinderGeometry(rBarrel * 1.08, rBarrel * 1.08, 0.08, 16), M.darkSteel);
    this.g.add(this.barrel, this.rod, this.capA, this.capB, this.gland);
    this.lb = lBarrel; this.lr = lRod;
  }
  set(A, B) {
    _v.subVectors(B, A); const L = _v.length(); _v.normalize();
    _q.setFromUnitVectors(UP, _v);
    const lb = Math.min(this.lb, L - 0.05), lr = Math.min(this.lr, L - 0.1);
    this.barrel.quaternion.copy(_q); this.barrel.scale.set(1, lb, 1); this.barrel.position.copy(A).addScaledVector(_v, lb / 2);
    this.gland.quaternion.copy(_q); this.gland.position.copy(A).addScaledVector(_v, lb);
    this.rod.quaternion.copy(_q); this.rod.scale.set(1, lr, 1); this.rod.position.copy(B).addScaledVector(_v, -lr / 2);
    this.capA.quaternion.copy(_q); this.capA.position.copy(A);
    // mil gözü (pim yatay eksen)
    this.capB.position.copy(B); this.capB.rotation.set(Math.PI / 2, 0, 0);
    this.length = L;
  }
}

function extrude(points, depth, mat, bevel = 0.02) {
  const sh = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}

export class Excavator {
  constructor(scene, world, M, { x, z, yaw }) {
    this.scene = scene; this.world = world; this.M = M;
    this.pos = V(x, 0, z); this.yaw = yaw; this.pitch = 0; this.roll = 0;
    this.swing = 0; this.swingVel = 0;
    this.boom = 0.55; this.arm = -1.75; this.bucket = -1.3;
    this.vel = { boom: 0, arm: 0, bucket: 0 };
    this.fill = 0; this.trackL = 0; this.trackR = 0; this.trackOffL = 0; this.trackOffR = 0;
    this.rpm = 1000; this.load = 0; this.engineOn = true; this.mode = 'kazi';
    this.dug = 0; this.dumpedTruck = 0;
    this.root = new THREE.Group(); scene.add(this.root);
    this.buildUndercarriage(); this.buildUpper(); this.buildBoom(); this.buildArm(); this.buildBucket(); this.buildCylinders(); this.buildHoses();
    this.smoke = []; this.smokeT = 0;
    this.placeOnGround(); this.updatePose();
  }

  // ---------- MODEL ----------
  buildUndercarriage() {
    const { M } = this; const u = new THREE.Group(); this.root.add(u); this.under = u;
    this.gauge = 1.0; // palet merkezleri ±1.0 m (2.0 m iz genişliği)
    const half = 1.82, R = 0.42, yc = 0.47;
    this.track = { half, R, yc, P: 4 * half + 2 * Math.PI * R };
    this.shoeN = Math.round(this.track.P / 0.19);
    const shoeGeo = new THREE.BoxGeometry(0.18, 0.04, 0.6), grouser = new THREE.BoxGeometry(0.03, 0.05, 0.6), link = new THREE.BoxGeometry(0.19, 0.08, 0.06);
    this.shoes = []; this.grousers = []; this.links = [];
    for (const side of [-1, 1]) {
      const z = side * this.gauge;
      // Palet şasisi
      box(3.3, 0.42, 0.34, M.black, 0, yc, z, u);
      box(3.0, 0.08, 0.5, M.black, 0, yc + 0.24, z, u);
      // Zincir dişlisi (arka), avare (ön), alt makaralar, üst taşıyıcı makaralar
      const spr = new THREE.Group(); spr.position.set(-half, yc, z); u.add(spr);
      cyl(0.37, 0.37, 0.2, M.darkSteel, 11, spr, { rx: Math.PI / 2 });
      cyl(0.22, 0.22, 0.32, M.black, 16, spr, { rx: Math.PI / 2 });
      for (let i = 0; i < 6; i++) { const b = cyl(0.025, 0.025, 0.34, M.steel, 6, spr, { rx: Math.PI / 2, x: Math.cos(i) * 0.15, y: Math.sin(i) * 0.15 }); }
      cyl(0.3, 0.3, 0.3, M.black, 18, spr, { rx: Math.PI / 2, z: -side * 0.25 }); // yürüyüş motoru
      const idl = cyl(0.36, 0.36, 0.22, M.darkSteel, 24, u, { x: half, y: yc, z, rx: Math.PI / 2 });
      const rollers = [];
      for (let i = 0; i < 7; i++) rollers.push(cyl(0.12, 0.12, 0.24, M.darkSteel, 12, u, { x: -1.4 + i * 0.467, y: 0.2, z, rx: Math.PI / 2 }));
      for (const xr of [-0.7, 0.7]) rollers.push(cyl(0.08, 0.08, 0.2, M.darkSteel, 10, u, { x: xr, y: yc + 0.36, z, rx: Math.PI / 2 }));
      if (side < 0) { this.sprL = spr; this.rollersL = rollers; this.idlL = idl; } else { this.sprR = spr; this.rollersR = rollers; this.idlR = idl; }
      const s = new THREE.InstancedMesh(shoeGeo, M.darkSteel, this.shoeN); const gr = new THREE.InstancedMesh(grouser, M.darkSteel, this.shoeN); const lk = new THREE.InstancedMesh(link, M.black, this.shoeN * 2);
      s.castShadow = gr.castShadow = true; s.receiveShadow = true;
      u.add(s, gr, lk); this.shoes.push(s); this.grousers.push(gr); this.links.push(lk);
    }
    // Orta şasi + döner tabla yatağı
    box(1.6, 0.5, 1.7, M.black, 0, 0.62, 0, u);
    box(0.8, 0.35, 2.2, M.black, 0, 0.6, 0, u);
    cyl(0.85, 0.85, 0.22, M.darkSteel, 32, u, { y: 0.95 });
    const sr = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.03, 6, 48), M.steel); sr.rotation.x = Math.PI / 2; sr.position.y = 0.98; u.add(sr);
    this.updateTracks();
  }

  updateTracks() {
    const { half, R, yc, P } = this.track;
    const at = (s) => { // palet halka parametrik konumu
      s = ((s % P) + P) % P;
      const top = 2 * half, arc = Math.PI * R;
      if (s < top) return [half - s, yc + R, Math.PI];                       // üst (önden arkaya)
      s -= top; if (s < arc) { const a = Math.PI / 2 + s / R; return [-half + Math.cos(a) * R, yc + Math.sin(a) * R, Math.PI + s / R]; }
      s -= arc; if (s < top) return [-half + s, yc - R, 0];                   // alt
      s -= top; const a = -Math.PI / 2 + s / R; return [half + Math.cos(a) * R, yc + Math.sin(a) * R, s / R];
    };
    [this.trackOffL, this.trackOffR].forEach((off, k) => {
      const z = (k ? 1 : -1) * this.gauge;
      for (let i = 0; i < this.shoeN; i++) {
        const [x, y, a] = at(i * P / this.shoeN + off);
        // normal dışa doğru
        _q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
        const nx = -Math.sin(a), ny = Math.cos(a); // (0,1) döndürülmüş → dışa: alt düz için a=0 → dış normal (0,-1)
        _s.set(1, 1, 1);
        _m.compose(_v.set(x - nx * 0.0, y - ny * 0.02 * 0, z), _q, _s);
        // pabuç dış yüzde: dış normal = -(nx,ny)
        _m.compose(_v.set(x - nx * 0.03, y - ny * 0.03, z), _q, _s); this.shoes[k].setMatrixAt(i, _m);
        _m.compose(_v.set(x - nx * 0.07, y - ny * 0.07, z), _q, _s); this.grousers[k].setMatrixAt(i, _m);
        _m.compose(_v.set(x + nx * 0.03, y + ny * 0.03, z - 0.12), _q, _s); this.links[k].setMatrixAt(i * 2, _m);
        _m.compose(_v.set(x + nx * 0.03, y + ny * 0.03, z + 0.12), _q, _s); this.links[k].setMatrixAt(i * 2 + 1, _m);
      }
      this.shoes[k].instanceMatrix.needsUpdate = true; this.grousers[k].instanceMatrix.needsUpdate = true; this.links[k].instanceMatrix.needsUpdate = true;
      this.shoes[k].computeBoundingSphere(); this.grousers[k].computeBoundingSphere(); this.links[k].computeBoundingSphere();
    });
  }

  buildUpper() {
    const { M } = this; const up = new THREE.Group(); up.position.y = 1.06; this.under.add(up); this.upper = up;
    // Taban plakası ve ön boyun (bom ayağı)
    box(3.0, 0.22, 2.5, M.black, -0.6, 0.11, 0, up);
    const neck = extrude([[0.05, 0.2], [0.75, 0.2], [0.75, 0.55], [0.55, 1.35], [0.05, 1.35]], 0.62, M.exYellow);
    neck.rotation.y = 0; neck.position.set(-0.15, 0, EX.boomPivot.z); up.add(neck);
    // Motor kaputu (sağ arka) – havalandırma ızgaralı
    box(1.75, 0.95, 1.2, M.exYellow, -1.25, 0.7, 0.62, up);
    for (let i = 0; i < 8; i++) box(0.9, 0.012, 0.03, M.black, -1.35, 1.18, 0.2 + i * 0.12, up);
    for (let i = 0; i < 6; i++) box(0.02, 0.5, 0.8, M.black, -0.72 - i * 0.08, 0.7, 1.23, up);
    // Yakıt/hidrolik tankı + takım kutusu (sağ ön)
    box(0.95, 0.95, 0.9, M.exYellow, 0.3, 0.7, 0.8, up);
    box(0.4, 0.08, 0.4, M.black, 0.35, 1.2, 0.95, up);
    cyl(0.07, 0.07, 0.06, M.darkSteel, 10, up, { x: 0.2, y: 1.22, z: 0.75 });
    // Karşı ağırlık (eğri)
    const cws = new THREE.Shape(); const a0 = Math.PI - 0.62, a1 = Math.PI + 0.62;
    for (let i = 0; i <= 24; i++) { const a = a0 + (a1 - a0) * i / 24; const x = 0.55 + Math.cos(a) * 2.7, z = Math.sin(a) * 2.7; i ? cws.lineTo(x, -z) : cws.moveTo(x, -z); }
    cws.lineTo(-1.65, -1.25); cws.lineTo(-1.65, 1.25); cws.closePath();
    const cwg = new THREE.ExtrudeGeometry(cws, { depth: 0.95, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }); cwg.rotateX(-Math.PI / 2);
    const cw = new THREE.Mesh(cwg, M.exYellow); cw.position.y = 0.15; cw.castShadow = cw.receiveShadow = true; up.add(cw);
    box(0.08, 0.06, 2.0, M.darkSteel, -2.18, 1.12, 0, up);
    // Egzoz bacası + hava filtresi
    cyl(0.05, 0.05, 0.6, M.darkSteel, 10, up, { x: -0.75, y: 1.45, z: 0.85 });
    cyl(0.055, 0.055, 0.06, M.black, 10, up, { x: -0.75, y: 1.77, z: 0.85 });
    this.exhaust = V(-0.75, 1.8, 0.85);
    cyl(0.12, 0.12, 0.35, M.black, 12, up, { x: -0.5, y: 1.3, z: 0.25 });
    // Korkuluklar (üst yapı)
    const hr = new MemberBatch(M.exYellow, { seg: 6 });
    hr.add(V(-2.0, 1.17, 1.15), V(0.75, 1.17, 1.15), 0.0001);
    for (const x of [-1.9, -0.6, 0.7]) hr.add(V(x, 1.17, 1.2), V(x, 1.8, 1.2), 0.022);
    hr.add(V(-1.9, 1.8, 1.2), V(0.7, 1.8, 1.2), 0.022);
    up.add(hr.build());
    // Basamaklar
    for (let i = 0; i < 2; i++) box(0.35, 0.03, 0.25, M.grating, 0.9, 0.35 + i * 0.35, 1.05, up);
    // Kabin (sol ön, ROPS)
    const cab = new THREE.Group(); cab.position.set(-0.05, 0.22, -0.8); up.add(cab); this.cab = cab;
    const CL = 1.65, CW = 1.0, CH = 1.65;
    const frame = new MemberBatch(M.black, { box: true });
    for (const [x, z] of [[-0.75, -0.48], [-0.75, 0.48]]) frame.add(V(x, 0, z), V(x, CH, z), 0.04);
    for (const z of [-0.48, 0.48]) { frame.add(V(0.85, 0, z), V(0.62, CH, z), 0.035); frame.add(V(-0.75, CH, z), V(0.62, CH, z), 0.035); frame.add(V(-0.75, 0.95, z), V(0.75, 0.95, z), 0.02); }
    frame.add(V(0.62, CH, -0.48), V(0.62, CH, 0.48), 0.035); frame.add(V(-0.75, CH, -0.48), V(-0.75, CH, 0.48), 0.035);
    cab.add(frame.build());
    box(1.5, 0.05, 1.0, M.exYellow, -0.06, CH + 0.03, 0, cab);
    box(0.04, CH, 0.98, M.exYellow, -0.77, CH / 2, 0, cab);
    box(1.6, 0.06, 1.0, M.black, 0.03, 0.03, 0, cab);
    const gl = (w, h, x, y, z, ry, rz = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.glass); m.position.set(x, y, z); m.rotation.set(0, ry, rz); m.renderOrder = 2; cab.add(m); };
    gl(1.0, CH - 0.05, 0.735, CH / 2, 0, Math.PI / 2, 0); // ön (hafif eğik)
    cab.children[cab.children.length - 1].rotation.set(0, Math.PI / 2, 0); cab.children[cab.children.length - 1].rotateX(-0.14);
    for (const z of [-0.49, 0.49]) gl(1.5, CH - 0.06, 0.02, CH / 2, z, 0);
    // Koltuk + kumanda kolları + monitör
    const seat = new THREE.Group(); seat.position.set(-0.3, 0, 0); cab.add(seat);
    box(0.5, 0.12, 0.5, M.seat, 0, 0.5, 0, seat); box(0.1, 0.7, 0.5, M.seat, -0.27, 0.9, 0, seat).rotation.z = 0.12;
    this.levers = [];
    for (const s of [-1, 1]) {
      box(0.5, 0.25, 0.16, M.black, 0.08, 0.6, s * 0.34, seat);
      const p = new THREE.Group(); p.position.set(0.25, 0.74, s * 0.34); seat.add(p);
      cyl(0.012, 0.012, 0.16, M.chrome, 8, p, { y: 0.08 });
      const k = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.06, 4, 10), M.black); k.position.y = 0.18; p.add(k);
      this.levers.push(p);
    }
    // Yürüyüş pedal/kolları
    this.travelLevers = [];
    for (const s of [-0.1, 0.1]) { const p = new THREE.Group(); p.position.set(0.55, 0.12, s); cab.add(p); cyl(0.012, 0.012, 0.5, M.chrome, 8, p, { y: 0.25 }); box(0.05, 0.03, 0.08, M.black, 0, 0.5, 0, p); this.travelLevers.push(p); }
    box(0.03, 0.13, 0.2, M.black, 0.62, 0.92, 0.4, cab).rotation.y = -0.6;
    // Aynalar, çalışma lambaları, tepe lambası (döner ikaz)
    for (const [x, y, z] of [[0.85, 1.2, -1.36], [0.95, 1.0, 1.25]]) { cyl(0.012, 0.012, 0.3, M.black, 6, up, { x, y: y + 0.22, z }); box(0.03, 0.25, 0.18, M.black, x, y + 0.45, z, up); }
    box(0.14, 0.1, 0.1, M.whiteLight, 0.55, CH - 0.02 + 0.06, -0.3, cab); box(0.14, 0.1, 0.1, M.whiteLight, 0.55, CH + 0.06, 0.3, cab);
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 12), M.amberLight); this.beacon.position.set(-0.6, CH + 0.12, 0.3); cab.add(this.beacon);
    this.eye = V(-0.2, 1.38, 0.0); // kabin yerel göz
    // Kabin altı yaşam alanı korunma paneli
    const plate = box(0.04, 0.4, 0.98, M.exYellow, 0.78, 0.2, 0, cab);
  }

  buildBoom() {
    const { M } = this; const b = new THREE.Group(); b.position.copy(EX.boomPivot); this.upper.add(b); this.boomG = b;
    // Muz bom profili (yerel: x bom kirişi boyunca, y yukarı)
    const prof = [[-0.25, -0.22], [0.6, -0.12], [2.7, 0.55], [4.6, 0.12], [5.6, -0.22], [5.85, 0.0], [5.75, 0.3], [4.7, 0.55], [2.85, 1.18], [0.5, 0.36], [-0.25, 0.28]];
    const bm = extrude(prof, 0.56, M.exYellow, 0.03); b.add(bm);
    // Kaynak dikiş çizgileri / takviye levhaları
    for (const z of [-0.29, 0.29]) { const pl = extrude([[2.2, 0.5], [3.3, 0.5], [3.3, 1.0], [2.2, 0.85]], 0.015, M.exYellow, 0.005); pl.position.z = z; b.add(pl); }
    // Pim yatakları
    cyl(0.14, 0.14, 0.7, M.darkSteel, 16, b, { rx: Math.PI / 2 });
    cyl(0.12, 0.12, 0.66, M.darkSteel, 16, b, { x: EX.boomLen, rx: Math.PI / 2 });
    // Bom silindiri bağlantı kulakları (alt) ve arm silindiri kulağı (üst)
    this.boomCylRod = V(2.35, 0.22, 0); this.armCylBase = V(2.9, 1.42, 0);
    for (const z of [-0.31, 0.31]) box(0.36, 0.32, 0.05, M.exYellow, 2.35, 0.18, z, b);
    box(0.5, 0.34, 0.3, M.exYellow, 2.9, 1.3, 0, b);
    cyl(0.07, 0.07, 0.95, M.darkSteel, 12, b, { x: 2.35, y: 0.22, rx: Math.PI / 2 });
    cyl(0.07, 0.07, 0.4, M.darkSteel, 12, b, { x: 2.9, y: 1.42, rx: Math.PI / 2 });
    // Bom çalışma lambası
    box(0.16, 0.12, 0.1, M.whiteLight, 1.6, 0.85, -0.32, b);
  }

  buildArm() {
    const { M } = this; const a = new THREE.Group(); a.position.set(EX.boomLen, 0, 0); this.boomG.add(a); this.armG = a;
    // Arm profili: topuk (-0.7) → kova pimi (2.95); +y tarafı silindir tarafı
    const prof = [[-0.72, 0.05], [-0.55, 0.42], [0.2, 0.55], [2.35, 0.26], [2.98, 0.12], [2.98, -0.12], [2.4, -0.2], [0.2, -0.32], [-0.35, -0.26]];
    const am = extrude(prof, 0.4, M.exYellow, 0.025); a.add(am);
    cyl(0.1, 0.1, 0.5, M.darkSteel, 14, a, { x: EX.armLen, rx: Math.PI / 2 });
    this.armCylRod = V(-0.6, 0.45, 0);
    cyl(0.07, 0.07, 0.36, M.darkSteel, 12, a, { x: -0.6, y: 0.45, rx: Math.PI / 2 });
    // Kova silindiri tabanı + bağlantı noktaları
    this.bkCylBase = V(0.15, 0.62, 0); this.linkPivot = V(2.55, 0.2, 0);
    box(0.35, 0.22, 0.24, M.exYellow, 0.15, 0.55, 0, a);
    cyl(0.06, 0.06, 0.34, M.darkSteel, 12, a, { x: 0.15, y: 0.62, rx: Math.PI / 2 });
    cyl(0.06, 0.06, 0.52, M.darkSteel, 12, a, { x: 2.55, y: 0.2, rx: Math.PI / 2 });
    // Gres noktaları
    for (const x of [0.5, 1.4]) cyl(0.012, 0.012, 0.05, M.steel, 6, a, { x, y: 0.5, z: 0.21, rx: Math.PI / 2 });
  }

  buildBucket() {
    const { M } = this; const k = new THREE.Group(); k.position.set(EX.armLen, 0, 0); this.armG.add(k); this.bucketG = k;
    // Kova yan profili (yerel: x pimden dişe doğru). Sırt +y tarafında
    const W = 1.05;
    const side = [[-0.25, 0.25], [0.1, 0.5], [0.6, 0.55], [1.05, 0.35], [1.32, 0.0], [1.3, -0.12], [0.95, -0.1], [0.2, -0.1], [-0.18, 0.0]];
    for (const z of [-W / 2, W / 2]) { const s = extrude(side, 0.025, M.exYellow, 0.008); s.position.z = z; k.add(s); }
    // Sırt sacı (eğri)
    const curve = new THREE.CatmullRomCurve3([V(0.0, 0.48, 0), V(0.55, 0.55, 0), V(1.0, 0.36, 0), V(1.28, 0.02, 0)]);
    const pts = curve.getPoints(14);
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; const seg = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, W), M.exYellow); seg.castShadow = true; seg.position.addVectors(a, b).multiplyScalar(0.5); seg.scale.x = a.distanceTo(b) + 0.01; seg.rotation.z = Math.atan2(b.y - a.y, b.x - a.x); k.add(seg); }
    // Ağız kesici bıçak + dişler + yan kesiciler
    box(0.3, 0.04, W + 0.04, M.darkSteel, 1.17, -0.06, 0, k).rotation.z = 0.35;
    this.teeth = [];
    for (let i = 0; i < 5; i++) {
      const z = -W / 2 + 0.1 + i * (W - 0.2) / 4;
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 4), M.darkSteel); t.rotation.z = -Math.PI / 2 + 0.35; t.position.set(1.4, -0.03, z); t.castShadow = true; k.add(t);
      box(0.12, 0.08, 0.1, M.darkSteel, 1.28, -0.02, z, k).rotation.z = 0.35;
    }
    this.tipLocal = V(1.48, -0.05, 0);
    // Kova kulakları + bağlantı pimi
    this.bucketLink = V(-0.12, 0.42, 0);
    for (const z of [-0.22, 0.22]) box(0.4, 0.4, 0.05, M.darkSteel, -0.02, 0.25, z, k);
    // Kovadaki toprak (dolum oranına göre ölçeklenir)
    const sg = new THREE.SphereGeometry(0.5, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    this.soil = new THREE.Mesh(sg, M.soilLoad); this.soil.rotation.z = Math.PI / 2 + 0.35; this.soil.position.set(0.62, 0.0, 0); this.soil.castShadow = true; k.add(this.soil);
    this.soil.visible = false;
  }

  buildCylinders() {
    const { M } = this;
    this.cylBoom = [new Cylinder(this.upper, M, 0.085, 1.25, 0.05, 1.45), new Cylinder(this.upper, M, 0.085, 1.25, 0.05, 1.45)];
    this.cylArm = new Cylinder(this.boomG, M, 0.09, 1.75, 0.055, 1.75);
    this.cylBucket = new Cylinder(this.armG, M, 0.075, 1.35, 0.045, 1.25);
    // Bağlantı çubukları (rocker: arm'da, link: kovaya)
    this.rocker = []; this.linkBar = [];
    for (const z of [-0.18, 0.18]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.04), M.darkSteel); r.castShadow = true; this.armG.add(r); r.userData.z = z; this.rocker.push(r);
      const l = new THREE.Mesh(new THREE.BoxGeometry(1, 0.12, 0.045), M.exYellow); l.castShadow = true; this.armG.add(l); l.userData.z = z * 1.25; this.linkBar.push(l);
    }
    this.jointPin = cyl(0.05, 0.05, 0.5, M.darkSteel, 10, this.armG, { rx: Math.PI / 2 });
  }

  buildHoses() {
    // Bom üzerinde hidrolik hortumlar (bom grubuna bağlı, sabit)
    const mat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 });
    for (const z of [-0.12, -0.04, 0.04, 0.12]) {
      const c = new THREE.CatmullRomCurve3([V(0.3, 0.45, z), V(1.5, 0.95, z), V(2.85, 1.3, z), V(4.5, 0.65, z), V(5.4, 0.35, z)]);
      const h = new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.022, 6), mat); h.castShadow = true; this.boomG.add(h);
    }
    for (const z of [-0.06, 0.06]) {
      const c = new THREE.CatmullRomCurve3([V(-0.4, 0.52, z), V(0.5, 0.7, z), V(1.0, 0.62, z)]);
      const h = new THREE.Mesh(new THREE.TubeGeometry(c, 16, 0.02, 6), mat); this.armG.add(h);
    }
  }

  // ---------- KİNEMATİK ----------
  updatePose() {
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.yaw, 0, 'YXZ');
    this.root.rotateZ(this.pitch); this.root.rotateX(this.roll);
    this.upper.rotation.y = this.swing;
    this.boomG.rotation.z = this.boom;
    this.armG.rotation.z = this.arm;
    this.bucketG.rotation.z = this.bucket;
    this.root.updateMatrixWorld(true);
    // Bom silindirleri: üst yapıda taban, bomda mil ucu
    const rodW = this.boomG.localToWorld(this.boomCylRod.clone());
    for (let i = 0; i < 2; i++) {
      const z = (i ? 1 : -1) * 0.34 + EX.boomPivot.z;
      const A = V(1.12, 0.32, z), B = this.upper.worldToLocal(rodW.clone()); B.z = z;
      this.cylBoom[i].set(A, B);
    }
    // Arm silindiri: bomda taban, arm topuğunda mil
    const armRod = this.boomG.worldToLocal(this.armG.localToWorld(this.armCylRod.clone()));
    this.cylArm.set(this.armCylBase, armRod);
    // Kova 4-çubuk mekanizması (arm yerel düzlemi)
    const Pc = this.armG.worldToLocal(this.bucketG.localToWorld(this.bucketLink.clone()));
    const Pl = this.linkPivot, r1 = 0.5, r2 = 0.58;
    const dx = Pc.x - Pl.x, dy = Pc.y - Pl.y; let d = Math.hypot(dx, dy); d = clamp(d, Math.abs(r1 - r2) + 1e-3, r1 + r2 - 1e-3);
    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    const ux = dx / d, uy = dy / d;
    const mx = Pl.x + a * ux, my = Pl.y + a * uy;
    let J = V(mx - h * uy, my + h * ux, 0); const J2 = V(mx + h * uy, my - h * ux, 0);
    if (J2.y > J.y) J = J2;
    this.cylBucket.set(this.bkCylBase, J);
    this.jointPin.position.set(J.x, J.y, 0);
    for (const r of this.rocker) this.bar(r, Pl, J, r.userData.z);
    for (const l of this.linkBar) this.bar(l, J, Pc, l.userData.z);
  }
  bar(m, a, b, z) { m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, z); m.scale.x = Math.hypot(b.x - a.x, b.y - a.y) + 0.1; m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x); }

  tip(out) { return this.bucketG.localToWorld(out.copy(this.tipLocal)); }
  placeOnGround() {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const sample = (lx, lz) => this.world.ground(this.pos.x + lx * c + lz * s, this.pos.z - lx * s + lz * c);
    const fl = sample(1.6, -1), fr = sample(1.6, 1), bl = sample(-1.6, -1), br = sample(-1.6, 1);
    const f = (fl + fr) / 2, b = (bl + br) / 2, l = (fl + bl) / 2, r = (fr + br) / 2;
    const lift = this.lift || 0, sw = this.swing;
    const ty = Math.max(f, b, l, r) - Math.abs(f - b) * 0.25 - Math.abs(l - r) * 0.25 + lift * 1.4;
    this.pos.y += (ty - this.pos.y) * 0.3;
    this.pitch += (Math.atan2(f - b, 3.2) + lift * Math.cos(sw) - this.pitch) * 0.25;
    this.roll += (Math.atan2(l - r, 2.0) + lift * Math.sin(sw) - this.roll) * 0.25;
  }

  // Zemin katmanı sertliği (bitkisel toprak / kil / çakıllı sert zemin)
  hardness(y) { return y > -0.5 ? 0.45 : y > -2.0 ? 0.85 : 1.45; }

  update(dt, input, fine, truck) {
    const k = fine ? 0.35 : 1;
    const prev = { boom: this.boom, arm: this.arm, bucket: this.bucket, swing: this.swing };
    const anyInput = Math.abs(input.lx) + Math.abs(input.ly) + Math.abs(input.rx) + Math.abs(input.ry) > 0.05;
    // Motor: güç modu / eko mod, otomatik rölanti (4 sn hareketsizlikte)
    this.idleT = anyInput ? 0 : (this.idleT || 0) + dt;
    this.autoIdle = this.idleT > 4;
    const rated = this.power === 'eko' ? 1700 : 2000;
    const resist = this.resist || 0;
    const rpmTarget = !this.engineOn ? 0 : this.autoIdle ? 1000 : rated - 380 * resist - 120 * Math.min(1, (this.flow || 0) * 0.5);
    this.rpm = approach(this.rpm, rpmTarget, (rpmTarget > this.rpm ? 700 : 900) * dt);
    // Hidrolik pompa debisi: devirle orantılı; talepler toplamı aşarsa paylaştırılır (öncelik yok)
    const travel = this.mode === 'yuruyus';
    const dem = {
      boom: Math.abs(input.ry), arm: travel ? 0 : Math.abs(input.ly), bucket: Math.abs(input.rx) * 0.6,
      swing: travel ? 0 : Math.abs(input.lx) * 0.7, tracks: travel ? (Math.abs(input.ly) + Math.abs(input.lx)) * 0.9 : 0,
    };
    const sum = dem.boom + dem.arm + dem.bucket + dem.swing + dem.tracks;
    const cap = 2.3 * (this.rpm / 2000) * (this.power === 'eko' ? 0.88 : 1);
    const share = sum > cap ? cap / sum : 1;
    this.share = share;
    const payload = this.fill * 1.6; // gevşek toprak ~1,6 t/m³
    const r1 = 1 - resist * 0.85; // kazı direnci altında yavaşlama
    if (travel) {
      const f = input.ly, t = input.lx;
      this.trackL = approach(this.trackL, clamp(f + t, -1, 1) * EX.trackMax * k * share, 1.5 * dt);
      this.trackR = approach(this.trackR, clamp(f - t, -1, 1) * EX.trackMax * k * share, 1.5 * dt);
      this.swingVel = approach(this.swingVel, 0, EX.swingAcc * dt);
      this.vel.arm = approach(this.vel.arm, 0, 2 * dt);
    } else {
      this.trackL = approach(this.trackL, 0, 2 * dt); this.trackR = approach(this.trackR, 0, 2 * dt);
      // Kule dönüşü: kova yüküyle atalet artar
      const sAcc = EX.swingAcc / (1 + payload * 0.25);
      this.swingVel = approach(this.swingVel, input.lx * EX.swingMax * k * share, sAcc * dt * (input.lx ? 1 : 1.4));
      // ISO: sol kol ileri/geri = arm, sağ kol ileri/geri = bom, sağ kol sağ/sol = kova
      this.vel.arm = approach(this.vel.arm, input.ly * EX.arm.rate * k * share * (input.ly < 0 ? r1 : 1), 1.6 * dt);
    }
    const boomUp = input.ry > 0 ? 1 - payload * 0.12 : 1.1; // yüklü kaldırma yavaş, indirme ağırlıkla hızlı
    this.vel.boom = approach(this.vel.boom, input.ry * EX.boom.rate * k * share * boomUp * (input.ry < 0 ? r1 : 1), 1.2 * dt);
    this.vel.bucket = approach(this.vel.bucket, input.rx * EX.bucket.rate * k * share * (input.rx < 0 ? r1 : 1), 3 * dt);
    this.swing -= this.swingVel * dt;
    this.boom = clamp(this.boom + this.vel.boom * dt, EX.boom.min, EX.boom.max);
    this.arm = clamp(this.arm + this.vel.arm * dt, EX.arm.min, EX.arm.max);
    this.bucket = clamp(this.bucket + this.vel.bucket * dt, EX.bucket.min, EX.bucket.max);
    const flow = Math.abs(this.vel.boom) / EX.boom.rate + Math.abs(this.vel.arm) / EX.arm.rate + Math.abs(this.vel.bucket) / EX.bucket.rate * 0.5 + Math.abs(this.swingVel) / EX.swingMax + (Math.abs(this.trackL) + Math.abs(this.trackR)) / EX.trackMax * 0.6;
    // Paletler
    const v = (this.trackL + this.trackR) / 2, w = (this.trackR - this.trackL) / (2 * this.gauge);
    if (Math.abs(v) > 1e-4 || Math.abs(w) > 1e-4) {
      const nx = this.pos.x + Math.cos(this.yaw) * v * dt, nz = this.pos.z - Math.sin(this.yaw) * v * dt;
      if (!this.world.blocked(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
      this.yaw += w * dt;
      this.trackOffL += this.trackL * dt; this.trackOffR += this.trackR * dt;
      this.updateTracks();
      for (const [sp, r, idl, off] of [[this.sprL, this.rollersL, this.idlL, this.trackL], [this.sprR, this.rollersR, this.idlR, this.trackR]]) {
        sp.rotation.z -= off * dt / 0.37; idl.rotation.y += off * dt / 0.36; r.forEach(x => x.rotation.y += off * dt / 0.12);
      }
    }
    this.placeOnGround();
    this.updatePose();
    // Kazı / çarpışma
    const tipW = this.tip(new THREE.Vector3());
    const T = this.world.terrain;
    const gnd = this.world.ground(tipW.x, tipW.z);
    this.digging = false; let res = 0, stalled = false;
    if (tipW.y < gnd - 0.02) {
      const hard = this.hardness(tipW.y);
      res = clamp((gnd - tipW.y) * hard * 1.6, 0, 0.92);
      if (T.inside(tipW.x, tipW.z) && this.fill < EX.bucketCap) {
        const lat = this.bucketG.localToWorld(V(0, 0, 1)).sub(this.bucketG.localToWorld(V(0, 0, 0))).normalize();
        const opening = this.openingDir();
        const scoop = opening.y > -0.3; // ağız aşağı bakmıyorsa toprak kovaya girer
        // Kesme hacmi = bıçağın ağız yönündeki hızı × genişlik × kesme kalınlığı / sertlik
        const mv = _w.subVectors(tipW, this.prevTip || tipW);
        const cut = (Math.max(0, mv.dot(opening)) * 1.0 * clamp(gnd - tipW.y, 0.05, 0.45) * 1.8 + 0.0003) / hard;
        const swell = 1.25; // kabarma: yerinde 1 m³ → kovada 1,25 m³
        const vol = T.dig(tipW, lat, 1.0, Math.min(cut, (EX.bucketCap - this.fill) / swell * (scoop ? 1 : 0.05)));
        this.fill += scoop ? vol * swell : 0;
        this.dug += vol;
        this.digging = vol > 0.0004;
      } else if (!T.inside(tipW.x, tipW.z)) res = 0.92; // sıkıştırılmış saha zemini / beton
      const after = this.tip(new THREE.Vector3());
      const g2 = this.world.ground(after.x, after.z);
      const penA = g2 - after.y, penP = this.pen || 0;
      if ((penA > 0.4 && penA > penP + 0.003) || (!T.inside(after.x, after.z) && penA > 0.05 && penA > penP + 0.003)) {
        Object.assign(this, prev); this.vel.arm *= 0.3; this.swingVel *= 0.3; this.updatePose();
        stalled = true;
      }
    }
    // Bomu yere bastırınca makinenin önü kalkar (gerçek ekskavatör davranışı)
    if (stalled && input.ry < -0.2 && !travel) this.lift = Math.min(0.13, (this.lift || 0) + dt * 0.12 * -input.ry);
    else this.lift = Math.max(0, (this.lift || 0) - dt * (input.ry > 0 ? 0.25 : 0.06));
    if (this.lift > 0 && stalled) this.vel.boom = Math.min(0, this.vel.boom);
    else if (stalled) this.vel.boom = Math.max(0, this.vel.boom);
    this.resist = approach(this.resist || 0, stalled ? 1 : res, dt * 4);
    { const tp = this.tip(_w); this.pen = Math.max(0, this.world.ground(tp.x, tp.z) - tp.y); }
    this.stalled = stalled;
    this.prevTip = this.tip(this.prevTip || new THREE.Vector3());
    if (truck && truck.hitTest(this.tip(_w))) { Object.assign(this, prev); this.vel.boom = Math.max(0, this.vel.boom); this.updatePose(); }
    // Boşaltma
    this.spilling = false;
    const od = this.openingDir();
    if (this.fill > 0.001 && od.y < -0.25) {
      const rate = Math.min(this.fill, (-od.y - 0.2) * 1.6 * dt);
      this.fill -= rate; this.spilling = true;
      const c = this.bucketG.localToWorld(V(0.7, 0.1, 0));
      if (truck && truck.inBed(c)) { truck.add(rate); this.dumpedTruck += rate; }
      else if (T.inside(c.x, c.z)) T.deposit(c.x, c.z, rate / 1.25);
      this.spillPos = c;
    }
    this.soil.visible = this.fill > 0.02;
    if (this.soil.visible) { const s = Math.cbrt(this.fill / EX.bucketCap); this.soil.scale.set(0.9 * s + 0.1, 0.9 * s + 0.1, 0.95); }
    // Göstergeler: basınç (emniyet valfi 343 bar), yük, yakıt, saat, soğutma suyu
    this.flow = flow;
    this.load = approach(this.load, Math.min(1, flow * 0.35 + this.resist * 0.7), dt * 2);
    this.pressure = this.stalled ? 343 : 35 + 300 * Math.min(1, this.resist * 0.9 + flow * 0.18 + payload * 0.04);
    this.hours = (this.hours ?? 4812.3) + dt / 3600;
    this.fuel = Math.max(0, (this.fuel ?? 78) - dt * (0.0008 + this.load * 0.004) * (this.rpm / 2000));
    this.coolant = approach(this.coolant ?? 62, 84 + this.load * 8, dt * 0.4);
    this.payload = payload;
    const dz = this.world.design?.(tipW.x, tipW.z);
    this.designDiff = dz == null ? null : tipW.y - dz;
    // Kollar
    this.levers[0].rotation.set(-input.lx * 0.3, 0, (travel ? 0 : input.ly) * -0.3);
    this.levers[1].rotation.set(-input.rx * 0.3, 0, -input.ry * 0.3);
    this.travelLevers[0].rotation.z = -this.trackL * 0.3; this.travelLevers[1].rotation.z = -this.trackR * 0.3;
    this.beacon.rotation.y += dt * 8;
    this.beacon.material.emissiveIntensity = 2 + Math.sin(performance.now() / 90) * 2;
  }
  openingDir() { // kova ağzının baktığı dünya yönü (yerel -y)
    const o = this.bucketG.localToWorld(V(0, 0, 0)); return this.bucketG.localToWorld(V(-0.25, -1, 0)).sub(o).normalize();
  }
  exhaustWorld(out) { return this.upper.localToWorld(out.copy(this.exhaust)); }
  cabWorldMatrix() { return this.cab.matrixWorld; }
}

// Damperli kamyon (6x4)
export class DumpTruck {
  constructor(scene, M, { x, z, yaw }) {
    this.M = M; this.home = V(x, 0, z); this.pos = V(x, 0, z); this.yaw = yaw; this.vol = 0; this.cap = 12; this.state = 'bekle'; this.t = 0;
    const g = new THREE.Group(); scene.add(g); this.g = g;
    const red = M.craneRed.clone(); red.color.set(0xb3261e);
    box(8.4, 0.32, 0.95, M.black, 0, 1.0, 0, g); // şasi
    // Kabin
    box(2.0, 1.9, 2.45, M.white, 3.4, 2.15, 0, g);
    box(2.05, 0.3, 2.5, red, 3.4, 1.25, 0, g);
    const wg = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.95), M.glass); wg.position.set(4.41, 2.55, 0); wg.rotation.y = Math.PI / 2; g.add(wg);
    for (const s of [-1, 1]) { const sw = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), M.glass); sw.position.set(3.6, 2.55, s * 1.235); g.add(sw); }
    box(0.05, 0.4, 2.2, M.darkSteel, 4.43, 1.45, 0, g); // ızgara
    for (const s of [-0.85, 0.85]) box(0.06, 0.16, 0.36, M.whiteLight, 4.43, 1.25, s, g);
    box(0.1, 0.18, 2.5, M.darkSteel, 4.5, 0.85, 0, g); // tampon
    // Tekerlekler (3 dingil, arka çift)
    this.wheels = [];
    for (const [ax, dual] of [[3.4, false], [-1.4, true], [-2.8, true]]) for (const s of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(ax, 0.55, s * (dual ? 0.95 : 1.05)); g.add(w);
      cyl(0.55, 0.55, dual ? 0.6 : 0.34, M.rubber, 24, w, { rx: Math.PI / 2 });
      cyl(0.3, 0.3, dual ? 0.62 : 0.36, M.steel, 12, w, { rx: Math.PI / 2 });
      this.wheels.push(w);
    }
    for (const ax of [-1.4, -2.8]) box(0.5, 0.06, 2.4, M.black, ax, 1.15, 0, g);
    // Damper kasası (pivot arkada)
    this.bed = new THREE.Group(); this.bed.position.set(-3.9, 1.25, 0); g.add(this.bed);
    const L = 5.6, W = 2.4, H = 1.35;
    box(L, 0.1, W, red, L / 2, 0.05, 0, this.bed);
    for (const s of [-1, 1]) box(L, H, 0.08, red, L / 2, H / 2, s * W / 2, this.bed);
    box(0.08, H, W, red, 0.04, H / 2, 0, this.bed); box(0.1, H + 0.4, W, red, L, (H + 0.4) / 2, 0, this.bed);
    box(1.0, 0.08, W, red, L + 0.5, H + 0.38, 0, this.bed); // kabin koruma siperi
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) box(0.08, H, 0.06, red, 0.6 + i * 1.1, H / 2, s * (W / 2 + 0.05), this.bed);
    this.bedL = L; this.bedW = W; this.bedH = H;
    // Kasa içi toprak
    this.soil = new THREE.Mesh(new THREE.BoxGeometry(L - 0.2, 1, W - 0.2, 8, 1, 4), M.soilLoad);
    this.soil.position.set(L / 2, 0.1, 0); this.soil.visible = false; this.bed.add(this.soil);
    const p = this.soil.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, 0.5 + Math.sin(p.getX(i) * 2) * 0.05 + Math.cos(p.getZ(i) * 3) * 0.05 - Math.abs(p.getX(i)) * 0.05);
    p.needsUpdate = true; this.soil.geometry.computeVertexNormals(); this.soil.geometry.translate(0, 0.5, 0);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.sync();
  }
  sync() { this.g.position.copy(this.pos); this.g.rotation.y = this.yaw; this.g.updateMatrixWorld(true); }
  toLocal(p) { return this.bed.worldToLocal(p.clone()); }
  inBed(p) { const l = this.toLocal(p); return l.x > 0 && l.x < this.bedL && Math.abs(l.z) < this.bedW / 2 + 0.3 && l.y > -0.2 && l.y < 4 && this.state === 'bekle'; }
  hitTest(p) {
    const l = this.g.worldToLocal(p.clone());
    if (l.x > 2.4 && l.x < 4.5 && Math.abs(l.z) < 1.3 && l.y < 3.1) return true; // kabin
    const b = this.toLocal(p);
    const level = 0.1 + Math.min(1, this.vol / this.cap) * 1.1;
    return b.x > -0.1 && b.x < this.bedL + 0.1 && Math.abs(b.z) < this.bedW / 2 + 0.05 && b.y < level && b.y > -1.4;
  }
  add(v) { this.vol = Math.min(this.cap * 1.1, this.vol + v); }
  update(dt) {
    const f = Math.min(1, this.vol / this.cap);
    this.soil.visible = this.vol > 0.05; this.soil.scale.y = Math.max(0.05, f * 1.15);
    if (this.state === 'cik') { // dolu kamyon şantiyeden çıkar
      this.t += dt; const v = Math.min(4, this.t * 1.2);
      this.pos.x += Math.cos(this.yaw) * v * dt; this.pos.z -= Math.sin(this.yaw) * v * dt;
      this.wheels.forEach(w => w.rotation.z -= v * dt / 0.55);
      if (this.t > 10) { this.state = 'gel'; this.t = 0; this.vol = 0; this.pos.copy(this.home).add(V(Math.cos(this.yaw) * 35, 0, -Math.sin(this.yaw) * 35)); }
    } else if (this.state === 'gel') { // boş kamyon geri gelir
      this.t += dt; const d = this.pos.distanceTo(this.home); const v = Math.min(4, d * 0.5 + 0.2);
      const dir = this.home.clone().sub(this.pos).normalize(); this.pos.addScaledVector(dir, Math.min(d, v * dt));
      this.wheels.forEach(w => w.rotation.z += v * dt / 0.55); this.reversing = true;
      if (d < 0.05) { this.state = 'bekle'; this.pos.copy(this.home); this.reversing = false; }
    }
    this.sync();
  }
  dispatch() { if (this.state === 'bekle') { this.state = 'cik'; this.t = 0; } }
}
