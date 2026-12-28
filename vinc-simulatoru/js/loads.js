// Vinçle taşınan yükler ve sapanları
import * as THREE from 'three';
import { placeBetween } from './helpers.js';

const _v = new THREE.Vector3();

export class Load {
  constructor(world, scene, M, { kind, mass, name, x, z, yaw = 0, sling = 2.4 }) {
    this.world = world; this.kind = kind; this.mass = mass; this.name = name;
    const { group, size } = world.makeLoadMesh(kind);
    this.mesh = group; this.size = size; // [en (x), yükseklik, derinlik (z)]
    this.slingLen = sling;
    this.yaw = yaw; this.yawVel = 0;
    this.pos = new THREE.Vector3(x, 0, z); // taban merkezi
    this.pos.y = this.support(Infinity);
    this.attached = false; this.resting = true;
    this.vy = 0;
    scene.add(group);
    // Sapanlar (4 kollu zincir/sapan)
    this.slings = [];
    const sm = new THREE.MeshStandardMaterial({ color: 0x1f5fbf, roughness: 0.7 });
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6), sm); m.castShadow = true; m.visible = false; scene.add(m); this.slings.push(m);
    }
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 16), M.darkSteel); this.ring.visible = false; scene.add(this.ring);
    this.sync();
  }
  corners(inset = 0.85) {
    const [w, , d] = this.size, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const out = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const lx = a * w / 2 * inset, lz = b * d / 2 * inset;
      out.push([this.pos.x + lx * c + lz * s, this.pos.z - lx * s + lz * c]);
    }
    return out;
  }
  // Yükün altındaki en yüksek destek (yalnızca altındaki yüzeyler)
  support(bottomY) {
    let h = -Infinity;
    for (const [x, z] of [...this.corners(0.95), [this.pos.x, this.pos.z]]) h = Math.max(h, this.world.heightAt(x, z, bottomY));
    return h;
  }
  topCenter(out) { return out.set(this.pos.x, this.pos.y + this.size[1], this.pos.z); }
  liftPoints() {
    const [w, h, d] = this.size; const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const ins = this.kind === 'bucket' ? 0 : 0.7;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      let lx = a * w / 2 * ins, lz = b * d / 2 * ins;
      if (this.kind === 'bucket') { lx = a * 0.74 * (b < 0 ? 1 : 0); lz = 0; }
      return new THREE.Vector3(this.pos.x + lx * c + lz * s, this.pos.y + h, this.pos.z - lx * s + lz * c);
    });
  }
  // Serbest yük: yerçekimiyle destek yüzeyine düşer
  updateFree(dt) {
    if (this.attached) return;
    const s = this.support(this.pos.y);
    if (this.pos.y > s + 0.001) { this.vy -= 9.81 * dt; this.pos.y += this.vy * dt; this.resting = false; if (this.pos.y <= s) { this.impact = Math.abs(this.vy); this.pos.y = s; this.vy = 0; this.resting = true; } }
    else { this.pos.y = s; this.vy = 0; this.resting = true; }
  }
  sync(hookPoint) {
    this.mesh.position.copy(this.pos); this.mesh.rotation.y = this.yaw;
    const show = this.attached && hookPoint;
    this.ring.visible = !!show;
    this.slings.forEach(s => s.visible = !!show);
    if (show) {
      this.ring.position.copy(hookPoint); this.ring.rotation.y = this.yaw;
      const pts = this.liftPoints();
      const n = this.kind === 'bucket' ? 2 : 4;
      pts.forEach((p, i) => { if (i < n) placeBetween(this.slings[i], hookPoint, p, 0.018); else this.slings[i].visible = false; });
    }
  }
}
