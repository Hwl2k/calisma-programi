// Ortak yardımcılar: kafes (lattice) eleman toplayıcı, basit şekiller, malzemeler
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _d = new THREE.Vector3(), _mid = new THREE.Vector3(), _s = new THREE.Vector3();

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const approach = (v, target, rate) => v < target ? Math.min(target, v + rate) : Math.max(target, v - rate);

// Çok sayıda çubuk elemanı tek InstancedMesh içinde toplar
export class MemberBatch {
  constructor(material, { box = false, seg = 8 } = {}) {
    this.items = []; this.mat = material; this.box = box;
    this.geo = box ? new THREE.BoxGeometry(1, 1, 1) : new THREE.CylinderGeometry(1, 1, 1, seg, 1);
  }
  add(a, b, r) { this.items.push([a.clone(), b.clone(), r]); return this; }
  build() {
    const m = new THREE.InstancedMesh(this.geo, this.mat, this.items.length);
    this.items.forEach(([a, b, r], i) => {
      _d.subVectors(b, a); const len = _d.length(); _d.normalize();
      _q.setFromUnitVectors(UP, _d);
      _mid.addVectors(a, b).multiplyScalar(0.5);
      _s.set(this.box ? r * 2 : r, len, this.box ? r * 2 : r);
      _m.compose(_mid, _q, _s); m.setMatrixAt(i, _m);
    });
    m.castShadow = true; m.receiveShadow = true;
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.computeBoundingBox();
    return m;
  }
}

// Konumlanabilir çubuk (dinamik halat, silindir vb.) – birim silindiri iki nokta arasına yerleştirir
export function placeBetween(mesh, a, b, r) {
  _d.subVectors(b, a); const len = Math.max(1e-4, _d.length()); _d.multiplyScalar(1 / len);
  mesh.quaternion.setFromUnitVectors(UP, _d);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.scale.set(r, len, r);
}

export function box(w, h, d, mat, x = 0, y = 0, z = 0, parent, { cast = true, recv = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv;
  if (parent) parent.add(m);
  return m;
}

export function cyl(rt, rb, h, mat, seg = 16, parent, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, open = false } = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

export function makeMaterials(T) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const M = {
    craneYellow: std({ color: 0xf2b705, roughness: 0.45, metalness: 0.25, map: T.paint.map }),
    craneRed: std({ color: 0xc0261b, roughness: 0.45, metalness: 0.2 }),
    exYellow: std({ color: 0xf0a800, roughness: 0.38, metalness: 0.3, map: T.paint.map }),
    darkSteel: std({ color: 0x2b2d30, roughness: 0.55, metalness: 0.75 }),
    steel: std({ color: 0x8c9096, roughness: 0.35, metalness: 0.85 }),
    chrome: std({ color: 0xd9dde2, roughness: 0.12, metalness: 1.0 }),
    galv: std({ color: 0xaab0b4, roughness: 0.5, metalness: 0.7 }),
    black: std({ color: 0x151515, roughness: 0.7, metalness: 0.2 }),
    rubber: std({ color: 0x1a1a1a, roughness: 0.92, metalness: 0.0, normalMap: T.tread.normalMap }),
    rope: std({ color: 0x55585c, roughness: 0.45, metalness: 0.8 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x8fb3c4, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.22, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide }),
    concrete: std({ map: T.concrete.map, normalMap: T.concrete.normalMap, roughness: 0.9, color: 0xffffff }),
    concreteDark: std({ map: T.concrete.map, normalMap: T.concrete.normalMap, roughness: 0.92, color: 0xb8b4ad }),
    rebar: std({ map: T.rust.map, normalMap: T.rust.normalMap, roughness: 0.75, metalness: 0.5, color: 0xffffff }),
    wood: std({ map: T.wood.map, normalMap: T.wood.normalMap, roughness: 0.8, color: 0xffffff }),
    plywood: std({ color: 0xc23b22, roughness: 0.6, metalness: 0.05 }),
    brick: std({ color: 0xa4553a, roughness: 0.9 }),
    grating: std({ map: T.grating, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.6, color: 0xffffff }),
    fenceMesh: std({ map: T.mesh, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6, transparent: false }),
    seat: std({ color: 0x2a2a2e, roughness: 0.85 }),
    screen: std({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: 1.0, roughness: 0.3 }),
    redLight: std({ color: 0x400000, emissive: 0xff1a00, emissiveIntensity: 3 }),
    amberLight: std({ color: 0x402000, emissive: 0xffa000, emissiveIntensity: 3 }),
    whiteLight: std({ color: 0xeeeeee, emissive: 0xfff2d0, emissiveIntensity: 2 }),
    hiVis: std({ color: 0xff6a00, roughness: 0.7, emissive: 0x331100 }),
    hiVisG: std({ color: 0xc8f000, roughness: 0.7 }),
    white: std({ color: 0xf3f3f0, roughness: 0.5 }),
    blue: std({ color: 0x1f4f8f, roughness: 0.5, metalness: 0.3 }),
    green: std({ color: 0x2f6b3a, roughness: 0.7 }),
    corrBlue: std({ color: 0x2c5c8c, map: T.corrugated.map, normalMap: T.corrugated.normalMap, roughness: 0.55, metalness: 0.4 }),
    corrWhite: std({ color: 0xe6e6e0, map: T.corrugated.map, normalMap: T.corrugated.normalMap, roughness: 0.55, metalness: 0.3 }),
    corrRed: std({ color: 0x8c2f22, map: T.corrugated.map, normalMap: T.corrugated.normalMap, roughness: 0.6, metalness: 0.3 }),
    skin: std({ color: 0xc69173, roughness: 0.7 }),
    denim: std({ color: 0x2c3a52, roughness: 0.85 }),
    soilLoad: std({ map: T.soil.map, normalMap: T.soil.normalMap, roughness: 1, color: 0xffffff }),
    sand: std({ color: 0xcdb27f, roughness: 1, normalMap: T.dirt.normalMap }),
    targetOk: new THREE.MeshBasicMaterial({ color: 0x31e06a, transparent: true, opacity: 0.35, depthWrite: false }),
    targetIdle: new THREE.MeshBasicMaterial({ color: 0xffd000, transparent: true, opacity: 0.28, depthWrite: false }),
    stripe: std({ color: 0xffffff, roughness: 0.6 }),
  };
  M.soilLoad.map = T.soil.map.clone(); M.soilLoad.map.repeat.set(1, 1);
  return M;
}

// İnsan figürü (işçi) – ölçek için
export function worker(M, { vest = 'hiVis', helmet = 'white' } = {}) {
  const g = new THREE.Group();
  const legMat = M.denim;
  for (const s of [-0.11, 0.11]) {
    box(0.15, 0.82, 0.17, legMat, 0, 0.45, s, g);
    box(0.28, 0.1, 0.14, M.black, 0.05, 0.05, s, g);
  }
  box(0.26, 0.6, 0.44, M[vest], 0, 1.16, 0, g);
  box(0.27, 0.06, 0.45, M.stripe, 0, 1.05, 0, g);
  box(0.27, 0.06, 0.45, M.stripe, 0, 1.3, 0, g);
  for (const s of [-0.27, 0.27]) box(0.12, 0.58, 0.11, M[vest], 0, 1.15, s, g);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), M.skin); head.position.y = 1.62; head.castShadow = true; g.add(head);
  const hel = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M[helmet]); hel.position.y = 1.65; hel.castShadow = true; g.add(hel);
  const brim = cyl(0.17, 0.17, 0.015, M[helmet], 20, g, { y: 1.655, x: 0.03 });
  brim.scale.set(1, 1, 0.9);
  return g;
}
