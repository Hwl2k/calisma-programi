// Görevler: vinç kaldırma işleri ve ekskavatör kazı/yükleme işleri, puanlama
import * as THREE from 'three';
import { Load } from './loads.js';
import { box } from './helpers.js';
import { textTexture } from './textures.js';

export const TRENCH = { x0: -41.25, x1: -38.75, z0: 23, z1: 27, depth: 1.2 };

const CRANE_JOBS = [
  { id: 'c1', title: 'Demir paketi → 4. kat döşemesi', brief: 'Ø16 nervürlü demir paketini malzeme sahasından alıp 4. kat döşemesindeki işaretli alana, uzun kenarı binaya paralel bırakın.',
    load: { kind: 'rebar', mass: 2.0, name: 'Demir paketi', x: 2, z: 20, yaw: 0.35 }, target: { x: 33, z: 5.5, yaw: 0, tol: 0.8, yawTol: 12 }, par: 240 },
  { id: 'c2', title: 'Tuğla paleti → 5. kat', brief: 'Tuğla paletini 5. kat döşemesindeki duvarcı ekibinin işaret ettiği alana indirin.',
    load: { kind: 'bricks', mass: 1.4, name: 'Tuğla paleti', x: 8, z: 22, yaw: 0 }, target: { x: 20, z: 5, yaw: null, tol: 0.6 }, par: 200 },
  { id: 'c3', title: 'Çelik I-kiriş → 37 m yarıçap', brief: 'HEA 300 çelik kirişi 4. kat döşemesinin uzak ucuna taşıyın. 37 m\'de izin verilen yük 3,46 t: moment sınırına yakın çalışacaksınız, yükü yavaş kaldırın.',
    load: { kind: 'beam', mass: 3.0, name: 'Çelik I-kiriş', x: -2, z: 25, yaw: 0.1 }, target: { x: 37, z: -1, yaw: Math.PI / 2, tol: 0.8, yawTol: 10 }, par: 300 },
  { id: 'c4', title: 'Jeneratör 6 t → yükleme alanı', brief: '6 t jeneratörü kısa yarıçapta kaldırın. Yük diyagramına göre 21 m\'nin ötesinde aşırı yük olur: arabayı içeride tutarak dönün ve yükleme alanına bırakın.',
    load: { kind: 'generator', mass: 6.0, name: 'Jeneratör', x: 11, z: 7, yaw: 0.2 }, target: { x: -12, z: -9, yaw: 0, tol: 0.7, yawTol: 15 }, ground: true, par: 260 },
  { id: 'c5', title: 'Beton kovası → kolon kalıbı', brief: 'Dolu beton kovasını 5. kat döşemesindeki kolon başına 40 cm hassasiyetle konumlandırın. Hassas mod (Shift) kullanın.',
    load: { kind: 'bucket', mass: 2.2, name: 'Beton kovası', x: 6, z: 13, yaw: 0 }, target: { x: 22, z: -3, yaw: null, tol: 0.4 }, par: 220 },
];

const EX_JOBS = [
  { id: 'e1', title: 'Temel hendeği kazısı', brief: `İşaretli hendeği 1,2 m derinliğe kazın (2,5 × 4 m). Hafriyatı hendeğin yanına veya kamyona dökün.`, kind: 'trench', par: 420 },
  { id: 'e2', title: 'Kamyon yükleme · 8 m³', brief: 'Damperli kamyona 8 m³ hafriyat yükleyin. Kovayı kasanın üstüne getirip açın; kasanın kenarlarına çarpmayın.', kind: 'truck', target: 8, par: 420 },
];

export class Missions {
  constructor(world, scene, M) {
    this.world = world; this.scene = scene; this.M = M;
    this.loads = [];
    this.crane = CRANE_JOBS.map(j => ({ ...j, done: false, score: 0 }));
    this.ex = EX_JOBS.map(j => ({ ...j, done: false, score: 0 }));
    for (const j of this.crane) {
      j.obj = new Load(world, scene, M, j.load); this.loads.push(j.obj);
      j.marker = this.makeTarget(j);
    }
    this.makeTrench();
    this.active = { crane: 0, ex: 0 };
    this.stats = { t: 0, impacts: 0, overloads: 0 };
    this.log = [];
  }
  makeTarget(j) {
    const l = j.obj, [w, , d] = l.size; const t = j.target;
    const y = this.world.heightAt(t.x, t.z) + 0.03;
    t.y = y;
    const g = new THREE.Group(); g.position.set(t.x, y, t.z); g.rotation.y = t.yaw ?? 0; this.scene.add(g);
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(w + t.tol * 2, d + t.tol * 2).rotateX(-Math.PI / 2), this.M.targetIdle.clone()); g.add(fill);
    const stripe = new THREE.MeshStandardMaterial({ map: textTexture([''], { w: 256, h: 32, bg: '#ffd000', stripe: true, border: false }), roughness: 0.7 });
    const W = w + t.tol * 2, D = d + t.tol * 2;
    for (const [x, z, a, L] of [[0, -D / 2, 0, W], [0, D / 2, 0, W], [-W / 2, 0, Math.PI / 2, D], [W / 2, 0, Math.PI / 2, D]]) { const b = box(L, 0.04, 0.1, stripe, x, 0.02, z, g); b.rotation.y = a; }
    // Yön oku
    if (t.yaw != null) { const arr = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 3).rotateZ(-Math.PI / 2).rotateX(-Math.PI / 2), stripe); arr.position.set(W / 2 + 0.6, 0.05, 0); arr.rotation.x = 0; g.add(arr); }
    // Hedef direği (uzaktan görünür)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3, 6), new THREE.MeshBasicMaterial({ color: 0xffd000 })); pole.position.set(-W / 2, 1.5, -D / 2); g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), new THREE.MeshBasicMaterial({ color: 0xff3b1f, side: THREE.DoubleSide })); flag.position.set(-W / 2 + 0.3, 2.8, -D / 2); g.add(flag);
    g.visible = false; g.userData.fill = fill;
    return g;
  }
  makeTrench() {
    const T = TRENCH, M = this.M; const g = new THREE.Group(); this.scene.add(g); this.trench = g;
    const pts = [[T.x0, T.z0], [T.x1, T.z0], [T.x1, T.z1], [T.x0, T.z1]];
    const tape = new THREE.MeshStandardMaterial({ map: textTexture([''], { w: 256, h: 32, bg: '#ffffff', stripe: false, border: false }), color: 0xff2a1a, roughness: 0.6 });
    for (let i = 0; i < 4; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % 4];
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), M.wood); st.position.set(ax - Math.sign(T.x0 + T.x1 - 2 * ax) * 0.8 * 0 + (ax < -40 ? -0.8 : 0.8), 0.55, az + (az < 25 ? -0.8 : 0.8)); g.add(st);
    }
    const c = [[T.x0 - 0.8, T.z0 - 0.8], [T.x1 + 0.8, T.z0 - 0.8], [T.x1 + 0.8, T.z1 + 0.8], [T.x0 - 0.8, T.z1 + 0.8]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4]; const L = Math.hypot(bx - ax, bz - az);
      const b = box(L, 0.06, 0.01, tape, (ax + bx) / 2, 0.95, (az + bz) / 2, g, { cast: false }); b.rotation.y = -Math.atan2(bz - az, bx - ax);
    }
    // Zemine boya çizgisi (kireç)
    const lime = new THREE.MeshBasicMaterial({ color: 0xf0f0e8 });
    for (let i = 0; i < 4; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % 4]; const L = Math.hypot(bx - ax, bz - az);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.08).rotateX(-Math.PI / 2), lime); b.position.set((ax + bx) / 2, 0.09, (az + bz) / 2); b.rotation.y = -Math.atan2(bz - az, bx - ax); g.add(b);
    }
    this.limeLines = g.children.slice(-4);
  }
  current(kind) { const list = kind === 'crane' ? this.crane : this.ex; return list[this.active[kind]] || null; }
  select(kind, i) { this.active[kind] = i; this.startT = this.stats.t; this.stats.impacts = 0; this.stats.overloads = 0; this.showMarkers(kind); }
  showMarkers(kind) {
    this.crane.forEach((j, i) => j.marker.visible = kind === 'crane' && i === this.active.crane && !j.done);
  }
  // Döner: {event, msg}
  update(dt, vehicle, crane, ex, truck) {
    this.stats.t += dt;
    const out = [];
    if (vehicle === 'crane') {
      const j = this.current('crane'); if (!j || j.done) return out;
      const l = j.obj, t = j.target;
      const dx = l.pos.x - t.x, dz = l.pos.z - t.z;
      // Hedef çerçevesine göre konum hatası
      const ty = t.yaw ?? l.yaw;
      let yawErr = Math.abs(((l.yaw - ty) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2) * 180 / Math.PI;
      if (j.load.kind === 'bricks' || j.load.kind === 'bucket') yawErr = 0;
      const dist = Math.hypot(dx, dz);
      const heightOk = Math.abs(l.pos.y - (t.y - 0.03)) < 0.3;
      const ok = dist < t.tol && (t.yaw == null || yawErr < t.yawTol) && heightOk;
      j.marker.userData.fill.material = ok ? this.M.targetOk : this.M.targetIdle;
      j.live = { dist, yawErr, ok, heightOk };
      if (!l.attached && l.resting && ok && !l.done) {
        l.done = true; j.done = true;
        const time = this.stats.t - (this.startT || 0);
        let s = 1000 - Math.max(0, time - j.par) * 1.5 - dist / t.tol * 200 - (t.yaw != null ? yawErr / t.yawTol * 120 : 0) - this.stats.impacts * 80 - this.stats.overloads * 150;
        s = Math.max(100, Math.round(s)); j.score = s; j.time = time;
        j.marker.visible = false;
        out.push({ event: 'done', job: j, msg: `${j.title} tamamlandı · ${s} puan` });
      }
    } else {
      const j = this.current('ex'); if (!j || j.done) return out;
      if (j.kind === 'trench') {
        const p = this.world.terrain.progress(TRENCH.x0 + 0.2, TRENCH.z0 + 0.2, TRENCH.x1 - 0.2, TRENCH.z1 - 0.2, TRENCH.depth);
        j.progress = p;
        if (p >= 0.8) { j.done = true; out.push({ event: 'done', job: j }); }
      } else if (j.kind === 'truck') {
        j.progress = Math.min(1, truck.vol / j.target);
        if (truck.vol >= j.target) { j.done = true; truck.dispatch(); out.push({ event: 'done', job: j }); }
      }
      if (j.done) {
        const time = this.stats.t - (this.startT || 0);
        j.score = Math.max(100, Math.round(1000 - Math.max(0, time - j.par) * 1.2)); j.time = time;
        out[out.length - 1].msg = `${j.title} tamamlandı · ${j.score} puan`;
      }
    }
    return out;
  }
  total() { return [...this.crane, ...this.ex].reduce((a, j) => a + (j.done ? j.score : 0), 0); }
}
