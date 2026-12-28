// Şantiye ortamı: gökyüzü, ışık, zemin, yapı, malzeme sahası, çit, konteynerler, şehir
import * as THREE from 'three';
import { Sky } from 'three/addons/Sky.js';
import { MemberBatch, box, cyl, V, worker } from './helpers.js';
import { textTexture, windowTexture, rng } from './textures.js';
import { DigTerrain } from './terrain.js';

export const BUILDING = { x0: 16, x1: 40, z0: -9, z1: 9, floor: 3.5, floors: 4 };
export const DIG = { x0: -60, z0: 4, size: 34, cell: 0.25 };
export const SITE = { x0: -75, x1: 100, z0: -55, z1: 60 };
export const PIT = { x0: 30, x1: 58, z0: -50, z1: -30, depth: 6 };
export const TOWER = { x0: 66, x1: 86, z0: 8, z1: 26, floors: 15, fh: 3.2 };

export class World {
  constructor(scene, renderer, M, T, quality) {
    this.scene = scene; this.M = M; this.T = T;
    this.platforms = [];
    this.wind = { speed: 4, dir: new THREE.Vector2(1, 0.3).normalize(), base: 4, gust: 0, t: 0 };
    this.sunDir = new THREE.Vector3();
    this.blinkers = [];
    this.buildSky(renderer);
    this.buildLights(quality);
    this.buildGround();
    this.terrain = new DigTerrain(scene, M, T, DIG);
    this.buildBuilding();
    this.buildYard();
    this.buildSiteFurniture();
    this.buildTower();
    this.buildPit();
    this.buildPumpTruck();
    this.buildWorkshop();
    this.buildTraffic();
    this.buildCity();
  }

  buildSky(renderer) {
    const sky = new Sky(); sky.scale.setScalar(4500);
    const u = sky.material.uniforms;
    u.turbidity.value = 2.2; u.rayleigh.value = 1.1; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
    const phi = THREE.MathUtils.degToRad(90 - 38), theta = THREE.MathUtils.degToRad(215);
    this.sunDir.setFromSphericalCoords(1, phi, theta);
    u.sunPosition.value.copy(this.sunDir);
    this.scene.add(sky);
    // Ortam ışığı (IBL) gökyüzünden
    const pm = new THREE.PMREMGenerator(renderer);
    const sc = new THREE.Scene(); const sky2 = new Sky(); sky2.scale.setScalar(1000);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) sky2.material.uniforms[k].value = u[k].value;
    sky2.material.uniforms.sunPosition.value.copy(this.sunDir);
    sc.add(sky2);
    const gnd = new THREE.Mesh(new THREE.CircleGeometry(900, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6b604f }));
    gnd.position.y = -2; sc.add(gnd);
    this.scene.environment = pm.fromScene(sc, 0.02).texture;
    this.scene.fog = new THREE.Fog(0xaebfd0, 220, 1500);
  }

  buildLights(quality) {
    const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6a5a45, 0.55); this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1dc, 3.0);
    sun.position.copy(this.sunDir).multiplyScalar(200);
    sun.castShadow = true;
    const s = quality === 'high' ? 4096 : 2048;
    sun.shadow.mapSize.set(s, s);
    const c = sun.shadow.camera; c.left = -85; c.right = 85; c.top = 85; c.bottom = -85; c.near = 10; c.far = 450;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    sun.target.position.set(-8, 0, 10);
    this.scene.add(sun, sun.target);
    this.sun = sun;
  }

  addPlatform(x0, x1, z0, z1, top) { this.platforms.push({ x0, x1, z0, z1, top }); }

  buildGround() {
    const { M, T } = this;
    // Dış zemin: çim (şantiye alanında delik)
    const outer = new THREE.Shape([V(-900, -900, 0), V(900, -900, 0), V(900, 900, 0), V(-900, 900, 0)].map(v => new THREE.Vector2(v.x, v.y)));
    const rectPts = (x0, z0, x1, z1) => [[x0, -z0], [x1, -z0], [x1, -z1], [x0, -z1]].map(([x, y]) => new THREE.Vector2(x, y));
    const site = new THREE.Path(rectPts(SITE.x0, SITE.z0, SITE.x1, SITE.z1));
    outer.holes.push(site);
    const grass = new THREE.Mesh(new THREE.ShapeGeometry(outer).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T.grass.map, normalMap: T.grass.normalMap, roughness: 1 }));
    grass.material.map.repeat.set(0.25, 0.25); grass.material.normalMap.repeat.set(0.25, 0.25);
    grass.receiveShadow = true; grass.position.y = -0.02;
    this.fixUV(grass.geometry, 1);
    this.scene.add(grass);
    // Şantiye zemini (kazı alanında delik)
    const sh = new THREE.Shape(rectPts(SITE.x0, SITE.z0, SITE.x1, SITE.z1));
    sh.holes.push(new THREE.Path(rectPts(PIT.x0, PIT.z0, PIT.x1, PIT.z1)));
    const d = DIG; // ShapeGeometry XY düzlemi → X,-Z
    sh.holes.push(new THREE.Path([[d.x0, -(d.z0)], [d.x0, -(d.z0 + d.size)], [d.x0 + d.size, -(d.z0 + d.size)], [d.x0 + d.size, -d.z0]].map(([x, y]) => new THREE.Vector2(x, y))));
    const g = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2);
    this.fixUV(g, 0.25);
    const dirtMat = new THREE.MeshStandardMaterial({ map: T.dirt.map.clone(), normalMap: T.dirt.normalMap.clone(), roughness: 1 });
    dirtMat.map.repeat.set(1, 1); dirtMat.normalMap.repeat.set(1, 1); dirtMat.map.needsUpdate = dirtMat.normalMap.needsUpdate = true;
    const ground = new THREE.Mesh(g, dirtMat); ground.receiveShadow = true; this.scene.add(ground);
    // Asfalt giriş yolu ve sıkıştırılmış mıcır yollar
    const road = (x, z, w, l, mat, rot = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), mat); m.position.set(x, 0.015, z); m.rotation.y = rot; m.receiveShadow = true;
      m.material.polygonOffset = true; m.material.polygonOffsetFactor = -2; this.scene.add(m); return m;
    };
    const asphalt = new THREE.MeshStandardMaterial({ map: T.asphalt.map, normalMap: T.asphalt.normalMap, roughness: 0.85 });
    road(0, -120, 12, 130, asphalt); // dış yol
    const asphalt2 = asphalt.clone(); asphalt2.map = T.asphalt.map.clone(); asphalt2.map.repeat.set(80, 8); asphalt2.map.needsUpdate = true;
    road(0, -62, 400, 12, asphalt2, 0);
    const gravel = new THREE.MeshStandardMaterial({ map: T.gravel.map.clone(), normalMap: T.gravel.normalMap.clone(), roughness: 0.95 });
    gravel.map.repeat.set(3, 18); gravel.normalMap.repeat.set(3, 18); gravel.map.needsUpdate = gravel.normalMap.needsUpdate = true;
    road(-14, -20, 8, 70, gravel);
    const gravel2 = gravel.clone(); gravel2.map = T.gravel.map.clone(); gravel2.map.repeat.set(14, 3); gravel2.map.needsUpdate = true;
    road(-38, -2, 50, 7, gravel2);
    road(4, 22, 26, 18, gravel2); // malzeme sahası
    // Şeritler
    const lineM = new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.6 });
    for (let x = -190; x < 200; x += 9) { const l = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.18).rotateX(-Math.PI / 2), lineM); l.position.set(x, 0.03, -62); this.scene.add(l); }
  }
  fixUV(g, s) { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * s / 4, p.getZ(i) * s / 4); uv.needsUpdate = true; }

  buildBuilding() {
    const { M, scene } = this; const B = BUILDING;
    const conc = M.concrete;
    const g = new THREE.Group(); scene.add(g);
    const xs = [], zs = [];
    for (let x = B.x0; x <= B.x1 + 0.01; x += 6) xs.push(x);
    for (let z = B.z0; z <= B.z1 + 0.01; z += 6) zs.push(z);
    const slabT = 0.3, colW = 0.5;
    // Bodrum perdesi / temel
    box(B.x1 - B.x0 + 1.2, 0.6, B.z1 - B.z0 + 1.2, M.concreteDark, (B.x0 + B.x1) / 2, 0.3, 0, g);
    this.addPlatform(B.x0 - 0.6, B.x1 + 0.6, B.z0 - 0.6, B.z1 + 0.6, 0.6);
    const colGeo = new THREE.BoxGeometry(colW, 1, colW);
    const cols = [];
    for (let f = 0; f < B.floors; f++) {
      const y0 = f === 0 ? 0.6 : f * B.floor, y1 = (f + 1) * B.floor - slabT;
      for (const x of xs) for (const z of zs) cols.push([x, (y0 + y1) / 2, z, y1 - y0]);
      // Döşeme (kenar kirişiyle)
      const top = (f + 1) * B.floor;
      const slab = box(B.x1 - B.x0 + 0.8, slabT, B.z1 - B.z0 + 0.8, conc, (B.x0 + B.x1) / 2, top - slabT / 2, 0, g);
      slab.material = conc;
      // Kenar kirişleri
      for (const z of zs) box(B.x1 - B.x0, 0.45, 0.35, conc, (B.x0 + B.x1) / 2, top - slabT - 0.22, z, g);
      for (const x of xs) box(0.35, 0.45, B.z1 - B.z0, conc, x, top - slabT - 0.22, 0, g);
      this.addPlatform(B.x0 - 0.4, B.x1 + 0.4, B.z0 - 0.4, B.z1 + 0.4, top);
    }
    // 5. kat kısmi: kolonlar + kısmi döşeme (x0..x0+12) ve kalıp
    const top5 = (B.floors + 1) * B.floor;
    for (const x of xs.filter(x => x <= B.x0 + 12)) for (const z of zs) cols.push([x, (B.floors * B.floor + top5 - slabT) / 2, z, top5 - slabT - B.floors * B.floor]);
    box(12.8, slabT, B.z1 - B.z0 + 0.8, conc, B.x0 + 6, top5 - slabT / 2, 0, g);
    this.addPlatform(B.x0 - 0.4, B.x0 + 12.4, B.z0 - 0.4, B.z1 + 0.4, top5);
    const colMesh = new THREE.InstancedMesh(colGeo, conc, cols.length);
    const m4 = new THREE.Matrix4();
    cols.forEach(([x, y, z, h], i) => { m4.makeScale(1, h, 1); m4.setPosition(x, y, z); colMesh.setMatrixAt(i, m4); });
    colMesh.castShadow = colMesh.receiveShadow = true; g.add(colMesh);
    // Filiz demirleri: 4. kat üstündeki kolonlarda (x > x0+12)
    const reb = new MemberBatch(M.rebar, { seg: 5 });
    for (const x of xs.filter(x => x > B.x0 + 12)) for (const z of zs) {
      for (const [dx, dz] of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17], [0, -.17], [0, .17], [-.17, 0], [.17, 0]])
        reb.add(V(x + dx, B.floors * B.floor, z + dz), V(x + dx, B.floors * B.floor + 1.4, z + dz), 0.014);
      for (let k = 0; k < 4; k++) { const y = B.floors * B.floor + 0.25 + k * 0.3; reb.add(V(x - .19, y, z - .19), V(x + .19, y, z - .19), 0.006); reb.add(V(x - .19, y, z + .19), V(x + .19, y, z + .19), 0.006); reb.add(V(x - .19, y, z - .19), V(x - .19, y, z + .19), 0.006); reb.add(V(x + .19, y, z - .19), V(x + .19, y, z + .19), 0.006); }
    }
    // 5. kat döşemesinden çıkan filizler
    for (const x of xs.filter(x => x <= B.x0 + 12)) for (const z of zs)
      for (const [dx, dz] of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]]) reb.add(V(x + dx, top5, z + dz), V(x + dx, top5 + 1.2, z + dz), 0.014);
    g.add(reb.build());
    // Kat korkulukları (güvenlik)
    const rail = new MemberBatch(M.galv, { seg: 6 });
    const toe = [];
    const railLevel = (y, xa, xb, za, zb) => {
      const edges = [[xa, za, xb, za], [xb, za, xb, zb], [xb, zb, xa, zb], [xa, zb, xa, za]];
      for (const [ax, az, bx, bz] of edges) {
        const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 2);
        for (let i = 0; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; rail.add(V(x, y, z), V(x, y + 1.1, z), 0.025); }
        rail.add(V(ax, y + 1.05, az), V(bx, y + 1.05, bz), 0.022); rail.add(V(ax, y + 0.55, az), V(bx, y + 0.55, bz), 0.02);
        toe.push([ax, az, bx, bz, y]);
      }
    };
    for (let f = 1; f <= B.floors; f++) railLevel(f * B.floor, B.x0 - 0.35, f === B.floors ? B.x1 + 0.35 : B.x1 + 0.35, B.z0 - 0.35, B.z1 + 0.35);
    railLevel(top5, B.x0 - 0.35, B.x0 + 12.35, B.z0 - 0.35, B.z1 + 0.35);
    g.add(rail.build());
    for (const [ax, az, bx, bz, y] of toe) {
      const L = Math.hypot(bx - ax, bz - az); const b = box(L, 0.15, 0.03, M.hiVis, (ax + bx) / 2, y + 0.08, (az + bz) / 2, g); b.rotation.y = -Math.atan2(bz - az, bx - ax);
    }
    // Merdiven/asansör çekirdeği
    for (let f = 0; f <= B.floors; f++) {
      const y0 = f * B.floor + (f ? 0 : 0.6), h = B.floor - (f ? 0.3 : 0.9);
      box(0.25, h, 5, conc, B.x0 + 3, y0 + h / 2, -1.5, g); box(0.25, h, 5, conc, B.x0 + 8, y0 + h / 2, -1.5, g); box(5, h, 0.25, conc, B.x0 + 5.5, y0 + h / 2, -4, g);
    }
    // Kalıp sistemi (5. kat üst uç): kalıp masaları, dikmeler
    const prop = new MemberBatch(M.galv, { seg: 6 });
    for (let x = B.x0 + 13; x < B.x0 + 23; x += 1.5) for (let z = B.z0 + 0.5; z < B.z1; z += 1.5) prop.add(V(x, B.floors * B.floor, z), V(x, top5 - 0.45, z), 0.03);
    g.add(prop.build());
    for (let x = B.x0 + 13; x < B.x0 + 23; x += 2.5) box(2.4, 0.2, B.z1 - B.z0, M.wood, x + 1.2, top5 - 0.4, 0, g);
    for (let x = B.x0 + 13; x < B.x0 + 23; x += 2.5) box(2.44, 0.02, B.z1 - B.z0 + 0.4, M.plywood, x + 1.2, top5 - 0.29, 0, g);
    // Cephe iskelesi (güney yüzü) – boru-kelepçe
    const sc = new MemberBatch(M.galv, { seg: 6 });
    const zf = B.z0 - 1.6;
    for (let x = B.x0; x <= B.x1; x += 2.5) for (const z of [zf, zf + 1.0]) sc.add(V(x, 0, z), V(x, 17, z), 0.024);
    for (let y = 2; y <= 17; y += 2) for (const z of [zf, zf + 1.0]) sc.add(V(B.x0, y, z), V(B.x1, y, z), 0.024);
    for (let x = B.x0; x < B.x1; x += 5) { sc.add(V(x, 0, zf), V(x + 2.5, 17, zf), 0.02); }
    for (let y = 2; y <= 17; y += 2) for (let x = B.x0; x <= B.x1; x += 2.5) sc.add(V(x, y, zf), V(x, y, zf + 1.0), 0.022);
    g.add(sc.build());
    for (let y = 2; y <= 16; y += 2) { const p = box(B.x1 - B.x0, 0.05, 0.95, M.wood, (B.x0 + B.x1) / 2, y + 0.03, zf + 0.5, g); }
    // İskele filesi
    const net = new THREE.Mesh(new THREE.PlaneGeometry(B.x1 - B.x0, 17), new THREE.MeshStandardMaterial({ color: 0x2f7a4a, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    net.position.set((B.x0 + B.x1) / 2, 8.5, zf - 0.05); g.add(net);
    // İnşaat asansörü (cephe)
    const hoistG = new THREE.Group(); hoistG.position.set(B.x1 + 1.8, 0, 2); g.add(hoistG);
    const hm = new MemberBatch(M.craneYellow, { box: true });
    for (let y = 0; y < 18; y += 1.5) for (const [a, b] of [[V(-.3, y, -.3), V(-.3, y + 1.5, -.3)], [V(.3, y, -.3), V(.3, y + 1.5, -.3)], [V(-.3, y, .3), V(-.3, y + 1.5, .3)], [V(.3, y, .3), V(.3, y + 1.5, .3)], [V(-.3, y, -.3), V(.3, y + 1.5, -.3)], [V(-.3, y, .3), V(.3, y + 1.5, .3)]]) hm.add(a, b, 0.03);
    hoistG.add(hm.build());
    const cage = box(1.6, 2.3, 1.4, M.galv, 1.2, 9, 0, hoistG); cage.material = M.corrWhite;

    // Uyarı levhaları
    const sign = (txt, x, y, z, ry, w = 2.4, h = 1.2, bg = '#ffffff', fg = '#c2121c') => {
      const t = textTexture(txt, { bg, fg, font: 'bold 54px Arial', w: 512, h: 256 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
      m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
    };
    sign(['DİKKAT!', 'ASKIDA YÜK ALTINDA', 'DURMAYINIZ'], B.x0 + 6, 2.2, B.z0 - 1.71, Math.PI);
    sign(['BARET', 'TAKMADAN GİRMEYİNİZ'], -2, 2.3, -54.8, 0, 2.6, 1.3, '#1550a8', '#ffffff');
  }

  // Taşınabilir yükler (görev nesneleri) için mesh üreticiler
  makeLoadMesh(kind) {
    const { M } = this; const g = new THREE.Group();
    let size;
    if (kind === 'rebar') {
      size = [6, 0.42, 0.5];
      const b = new MemberBatch(M.rebar, { seg: 6 });
      for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) b.add(V(-3, 0.06 + j * 0.1, -0.2 + i * 0.1), V(3, 0.06 + j * 0.1, -0.2 + i * 0.1), 0.022);
      g.add(b.build());
      for (const x of [-2.2, 0, 2.2]) { box(0.06, 0.46, 0.54, M.darkSteel, x, 0.21, 0, g); }
      for (const x of [-2.6, 2.6]) box(0.12, 0.05, 0.6, M.wood, x, 0.02, 0, g);
    } else if (kind === 'beam') {
      size = [8, 0.5, 0.36];
      const sm = M.darkSteel.clone(); sm.color.set(0x6d4a3a); sm.map = this.T.rust.map;
      box(8, 0.03, 0.36, sm, 0, 0.015, 0, g); box(8, 0.03, 0.36, sm, 0, 0.485, 0, g); box(8, 0.44, 0.02, sm, 0, 0.25, 0, g);
      for (const x of [-3.9, 3.9]) for (const s of [-1, 1]) box(0.06, 0.44, 0.15, sm, x, 0.25, s * 0.09, g);
      for (const x of [-3.2, 3.2]) { const l = cyl(0.04, 0.04, 0.12, M.steel, 8, g, { x, y: 0.56 }); }
    } else if (kind === 'bricks') {
      size = [1.2, 1.15, 1.0];
      box(1.2, 0.14, 1.0, M.wood, 0, 0.07, 0, g);
      box(1.14, 0.98, 0.96, M.brick, 0, 0.64, 0, g);
      const wrap = new THREE.Mesh(new THREE.BoxGeometry(1.17, 1.0, 0.98), new THREE.MeshStandardMaterial({ color: 0xdfe8ef, transparent: true, opacity: 0.25, roughness: 0.1, depthWrite: false }));
      wrap.position.y = 0.64; g.add(wrap);
      for (const z of [-0.3, 0.3]) box(1.18, 0.02, 0.04, M.blue, 0, 1.14, z, g);
    } else if (kind === 'generator') {
      size = [3.2, 1.9, 1.3];
      box(3.2, 0.18, 1.3, M.darkSteel, 0, 0.09, 0, g);
      const gm = M.white.clone(); gm.color.set(0x2a6d4a);
      box(3.1, 1.6, 1.25, gm, 0, 1.0, 0, g);
      for (let i = 0; i < 9; i++) box(0.04, 0.9, 1.27, M.darkSteel, -1.2 + i * 0.12, 1.1, 0, g);
      cyl(0.08, 0.08, 0.5, M.darkSteel, 10, g, { x: 1.2, y: 2.0 });
      for (const [x, z] of [[-1.4, -.5], [1.4, -.5], [-1.4, .5], [1.4, .5]]) { const e = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 6, 12), M.steel); e.position.set(x, 1.86, z); g.add(e); }
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.35), new THREE.MeshStandardMaterial({ map: textTexture(['JENERATÖR 500 kVA', '6.0 t'], { bg: '#ffffff', fg: '#111', font: 'bold 60px Arial', w: 512, h: 200 }) }));
      pl.position.set(0.2, 1.3, 0.63); g.add(pl);
    } else if (kind === 'bucket') {
      size = [1.5, 1.9, 1.5];
      const k = cyl(0.72, 0.4, 1.4, M.craneYellow.clone(), 20, g, { y: 1.05 }); k.material.color.set(0x9a9a9a);
      cyl(0.66, 0.66, 0.05, new THREE.MeshStandardMaterial({ color: 0x8d8b85, roughness: 1 }), 20, g, { y: 1.7 });
      for (const [x, z] of [[-.55, -.55], [.55, -.55], [-.55, .55], [.55, .55]]) box(0.08, 0.35, 0.08, M.darkSteel, x, 0.17, z, g);
      box(0.06, 0.7, 0.06, M.darkSteel, 0.75, 0.5, 0, g);
      cyl(0.1, 0.1, 0.5, M.darkSteel, 8, g, { y: 0.2 });
      for (const s of [-1, 1]) box(0.08, 0.16, 0.08, M.darkSteel, s * 0.74, 1.8, 0, g);
    } else if (kind === 'formwork') {
      size = [2.4, 1.0, 2.4];
      for (let i = 0; i < 6; i++) { box(2.4, 0.03, 2.4, M.plywood, 0, 0.06 + i * 0.16, 0, g); box(2.4, 0.12, 0.08, M.craneYellow, 0, 0.12 + i * 0.16, -1.1, g); box(2.4, 0.12, 0.08, M.craneYellow, 0, 0.12 + i * 0.16, 1.1, g); }
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return { group: g, size };
  }

  buildYard() {
    const { M, scene } = this;
    // Dekoratif malzeme yığınları (görev dışı)
    const deco = (kind, x, z, ry = 0, stack = 1) => {
      for (let s = 0; s < stack; s++) {
        const { group, size } = this.makeLoadMesh(kind);
        group.position.set(x, s * size[1], z); group.rotation.y = ry; scene.add(group);
      }
    };
    deco('rebar', -2, 30, 0, 3); deco('rebar', -2, 31.4, 0, 2);
    deco('bricks', 12, 29, 0, 2); deco('bricks', 13.5, 29, 0, 2); deco('bricks', 15, 29, 0.05, 1);
    deco('formwork', 12, 17, 0, 1); deco('formwork', 12, 14, 0.1, 2);
    deco('beam', 4, 33, 0, 1); deco('beam', 4, 33.5, 0, 1);
    this.addPlatform(-5, 1, 29.6, 32, 1.26); this.addPlatform(11.2, 16, 28.4, 29.6, 2.3);
    // Kum yığını
    const sand = new THREE.Mesh(new THREE.ConeGeometry(4, 2.4, 24, 4), M.sand); sand.position.set(-16, 1.2, 40); sand.castShadow = sand.receiveShadow = true;
    sand.geometry.attributes.position.array.forEach((v, i, a) => { if (i % 3 === 1 && v < 1.1 && v > -1.1) { a[i - 1] *= 1 + Math.sin(i) * 0.05; } });
    scene.add(sand);
    // Ahşap kalas yığınları
    for (let k = 0; k < 6; k++) box(4, 0.1, 1.2, M.wood, 22, 0.05 + k * 0.11, 26 + (k % 2) * 0.02, scene);
    // İşçiler
    const w1 = worker(M); w1.position.set(5, 0, 18); w1.rotation.y = 2.2; scene.add(w1); // işaretçi
    const w2 = worker(M, { helmet: 'hiVisG' }); w2.position.set(20, 14, -2); w2.rotation.y = -0.6; scene.add(w2);
    const w3 = worker(M); w3.position.set(23, 14, 3); w3.rotation.y = 1.9; scene.add(w3);
    const w4 = worker(M, { vest: 'hiVisG' }); w4.position.set(-28, 0, 10); w4.rotation.y = 0.4; scene.add(w4);
    const w5 = worker(M); w5.position.set(18, 17.5, 4); w5.rotation.y = 3.4; scene.add(w5);
  }

  buildSiteFurniture() {
    const { M, scene } = this;
    // Konteyner ofisler (2 katlı)
    const cont = (x, y, z, ry, mat) => {
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
      box(6.06, 2.6, 2.44, mat, 0, 1.3, 0, g);
      box(6.1, 0.12, 2.48, M.darkSteel, 0, 2.6, 0, g); box(6.1, 0.12, 2.48, M.darkSteel, 0, 0.06, 0, g);
      for (const xx of [-3, 3]) for (const zz of [-1.2, 1.2]) box(0.16, 2.6, 0.16, M.darkSteel, xx, 1.3, zz, g);
      for (const xx of [-1.6, 1.4]) { const w = box(1.1, 0.9, 0.05, M.glass, xx, 1.6, 1.23, g); w.castShadow = false; box(1.2, 1.0, 0.03, M.white, xx, 1.6, 1.215, g); }
      box(0.9, 2.0, 0.05, M.white, 0.2, 1.05, 1.24, g);
      const ac = box(0.8, 0.5, 0.3, M.white, -2.2, 2.0, -1.38, g);
      return g;
    };
    cont(-38, 0, -30, 0, M.corrWhite); cont(-38, 2.66, -30, 0, M.corrWhite);
    cont(-31.6, 0, -30, 0, M.corrBlue); cont(-31.6, 2.66, -30, 0, M.corrWhite);
    cont(-50, 0, -22, Math.PI / 2, M.corrRed);
    // Merdiven + sahanlık (ofis)
    const st = new MemberBatch(M.galv, { seg: 6 });
    for (let i = 0; i < 12; i++) { const y = i * 0.23, x = -42 + i * 0.27; box(0.27, 0.04, 1.0, M.grating, x, y, -28.3, scene); }
    st.add(V(-42, 0, -27.8), V(-38.8, 2.7, -27.8), 0.03); st.add(V(-42, 1.0, -27.8), V(-38.8, 3.7, -27.8), 0.025);
    scene.add(st.build());
    // Portatif tuvaletler
    for (let i = 0; i < 3; i++) { const t = box(1.1, 2.3, 1.1, M.blue, -55 + i * 1.25, 1.15, -40, scene); box(1.12, 0.12, 1.12, M.white, -55 + i * 1.25, 2.33, -40, scene); }
    // Çit: panel + beton ayak
    const fenceSeg = [];
    const P = [[SITE.x0, SITE.z0], [SITE.x1, SITE.z0], [SITE.x1, SITE.z1], [SITE.x0, SITE.z1]];
    for (let e = 0; e < 4; e++) {
      const [ax, az] = P[e], [bx, bz] = P[(e + 1) % 4];
      const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 3.5);
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, x = ax + (bx - ax) * (t0 + t1) / 2, z = az + (bz - az) * (t0 + t1) / 2;
        if (e === 0 && Math.abs(x) < 7) continue; // giriş kapısı
        fenceSeg.push([x, z, Math.atan2(bz - az, bx - ax), L / n]);
      }
    }
    const fg = new THREE.PlaneGeometry(1, 2.0); const fm = new THREE.InstancedMesh(fg, M.fenceMesh, fenceSeg.length);
    const feet = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.14, 0.22), M.concreteDark, fenceSeg.length);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 2.1, 6), M.galv, fenceSeg.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    fenceSeg.forEach(([x, z, a, L], i) => {
      q.setFromAxisAngle(V(0, 1, 0), -a);
      sc.set(L, 1, 1); p.set(x, 1.1, z); m4.compose(p, q, sc); fm.setMatrixAt(i, m4);
      const ex = x - Math.cos(a) * L / 2, ez = z - Math.sin(a) * L / 2;
      sc.set(1, 1, 1); p.set(ex, 0.07, ez); m4.compose(p, q, sc); feet.setMatrixAt(i, m4);
      p.set(ex, 1.1, ez); m4.compose(p, q, sc); posts.setMatrixAt(i, m4);
    });
    for (const o of [fm, feet, posts]) { o.castShadow = true; o.receiveShadow = true; scene.add(o); }
    // Şantiye kapısı tabelası
    const tt = textTexture(['ŞANTİYE ALANI', 'KONUT PROJESİ · BLOK A'], { bg: '#103a6b', fg: '#ffffff', font: 'bold 52px Arial', w: 1024, h: 256 });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.MeshStandardMaterial({ map: tt, roughness: 0.5 }));
    board.position.set(-14, 4.2, -55.3); scene.add(board);
    for (const x of [-18, -10]) cyl(0.08, 0.08, 5.3, M.galv, 8, scene, { x, y: 2.65, z: -55.35 });
    // Işık kuleleri
    for (const [x, z] of [[-60, -40], [60, 45], [-60, 50]]) {
      const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
      box(1.4, 1.1, 2.6, M.craneYellow, 0, 0.75, 0, g); cyl(0.06, 0.1, 8, M.galv, 8, g, { y: 5 });
      for (let i = 0; i < 4; i++) { const l = box(0.5, 0.35, 0.12, M.whiteLight, -0.75 + i * 0.5, 9, 0, g); }
    }
    // Hazır beton mikseri (park)
    this.buildMixer(28, -30, Math.PI * 0.1);
    // Ağaçlar (dışarıda)
    const r = rng(77);
    const trunkG = new THREE.CylinderGeometry(0.18, 0.25, 3, 6), crownG = new THREE.IcosahedronGeometry(2.2, 1);
    const trunkM = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 }), crownM = new THREE.MeshStandardMaterial({ color: 0x3f6a33, roughness: 1, flatShading: true });
    const N = 90; const tr = new THREE.InstancedMesh(trunkG, trunkM, N), cr = new THREE.InstancedMesh(crownG, crownM, N);
    for (let i = 0; i < N; i++) {
      let x, z; do { x = (r() - 0.5) * 400; z = (r() - 0.5) * 400; } while ((x > -85 && x < 110 && z > -70 && z < 70) || Math.abs(x) < 9);
      const s = 0.7 + r() * 0.8; m4.makeScale(s, s, s); m4.setPosition(x, 1.5 * s, z); tr.setMatrixAt(i, m4);
      m4.makeScale(s, s * (0.9 + r() * 0.4), s); m4.setPosition(x, 4.2 * s, z); cr.setMatrixAt(i, m4);
    }
    tr.castShadow = cr.castShadow = true; scene.add(tr, cr);
  }

  buildMixer(x, z, ry) {
    const { M, scene } = this; const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    box(8.5, 0.35, 1.0, M.darkSteel, 0, 1.0, 0, g);
    const cab = box(2.2, 2.0, 2.45, M.white, 3.4, 2.2, 0, g);
    box(0.05, 0.9, 2.1, M.glass, 4.51, 2.6, 0, g);
    for (const ax of [3.6, -1.2, -2.6]) for (const s of [-1, 1]) cyl(0.52, 0.52, 0.4, M.rubber, 20, g, { x: ax, y: 0.52, z: s * 1.05, rx: Math.PI / 2 });
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.25, 5, 20).rotateZ(Math.PI / 2 - 0.2), M.hiVis); drum.position.set(-0.7, 2.6, 0); drum.castShadow = true; g.add(drum);
    for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.TorusGeometry(1.0 + i * 0.03, 0.03, 4, 24), M.white); sp.rotation.y = Math.PI / 2; sp.rotation.x = 0.2; sp.position.set(-2.6 + i * 0.75, 2.6 - (-2.6 + i * 0.75 + 0.7) * 0.2, 0); g.add(sp); }
  }


  // ---------- Kule B: 15 katlı yüksek blok (giydirme cephe + üst katlar karkas) ----------
  buildTower() {
    const { M, scene } = this; const B = TOWER; const g = new THREE.Group(); scene.add(g);
    const W = B.x1 - B.x0, D = B.z1 - B.z0, cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2, fh = B.fh;
    const clad = 10; // giydirme cephesi biten kat sayısı
    // Giydirme cephe dokusu: koyu yansıtıcı cam + alüminyum dikmeler + kat bantları
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#8fb0c4'); gr.addColorStop(1, '#4f6f84');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    x.fillStyle = '#b8bec3'; x.fillRect(0, 0, 256, 18); for (let i = 0; i < 256; i += 64) x.fillRect(i, 0, 5, 256);
    x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(5, 18, 59, 238);
    const ct = new THREE.CanvasTexture(c); ct.colorSpace = THREE.SRGBColorSpace; ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.anisotropy = 8;
    const glassMat = (w) => { const m = new THREE.MeshStandardMaterial({ map: ct.clone(), metalness: 0.55, roughness: 0.12, envMapIntensity: 1.6 }); m.map.repeat.set(w / 6, clad); m.map.needsUpdate = true; return m; };
    const top = new THREE.MeshStandardMaterial({ color: 0x5b5f63, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, clad * fh, D), [glassMat(D), glassMat(D), top, top, glassMat(W), glassMat(W)]);
    body.position.set(cx, clad * fh / 2, cz); body.castShadow = body.receiveShadow = true; g.add(body);
    // Zemin kat girişi: sundurma
    box(8, 0.3, 3, M.darkSteel, cx, 4.2, B.z0 - 1.5, g);
    // Karkas üst katlar
    const cols = [];
    for (let f = clad; f < B.floors; f++) {
      const y0 = f * fh, topY = (f + 1) * fh;
      if (f < B.floors - 1 || true) box(W + 0.6, 0.3, D + 0.6, M.concrete, cx, topY - 0.15, cz, g);
      for (let xx = B.x0; xx <= B.x1 + 0.01; xx += 5) for (let zz = B.z0; zz <= B.z1 + 0.01; zz += 6) cols.push([xx, (y0 + topY - 0.3) / 2, zz, fh - 0.3]);
      this.addPlatform(B.x0 - 0.3, B.x1 + 0.3, B.z0 - 0.3, B.z1 + 0.3, topY);
    }
    const cm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 1, 0.6), M.concrete, cols.length); const m4 = new THREE.Matrix4();
    cols.forEach(([a, b, cc, h], i) => { m4.makeScale(1, h, 1); m4.setPosition(a, b, cc); cm.setMatrixAt(i, m4); }); cm.castShadow = cm.receiveShadow = true; g.add(cm);
    // Çekirdek perde (asansör/merdiven) + tırmanır kalıp platformu
    const H = B.floors * fh;
    box(7, H + 3.5, 6, M.concreteDark, cx, (H + 3.5) / 2, cz, g);
    const cf = new MemberBatch(M.craneYellow, { box: true });
    for (const [ax, az] of [[-4, -3.5], [4, -3.5], [4, 3.5], [-4, 3.5]]) cf.add(V(cx + ax, H + 1, cz + az), V(cx + ax, H + 6.5, cz + az), 0.08);
    for (const y of [H + 1.2, H + 3.6, H + 6.4]) for (const [a, b] of [[[-4, -3.5], [4, -3.5]], [[4, -3.5], [4, 3.5]], [[4, 3.5], [-4, 3.5]], [[-4, 3.5], [-4, -3.5]]]) cf.add(V(cx + a[0], y, cz + a[1]), V(cx + b[0], y, cz + b[1]), 0.05);
    g.add(cf.build());
    box(8.2, 0.1, 7.2, M.grating, cx, H + 1.2, cz, g);
    const wrapM = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.6, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    for (const [px, pz, ry, w] of [[0, -3.6, 0, 8], [0, 3.6, 0, 8], [-4.05, 0, Math.PI / 2, 7], [4.05, 0, Math.PI / 2, 7]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.8), wrapM); p.position.set(cx + px, H + 4.6, cz + pz); p.rotation.y = ry; g.add(p); }
    // Kenar koruma ekranları (üst 2 kat, sarı perde)
    const scr = new THREE.MeshStandardMaterial({ map: textTexture(['GÜVENLİK EKRANI'], { w: 512, h: 128, bg: '#f2b705', fg: '#111', font: 'bold 44px Arial', border: false }), roughness: 0.6, side: THREE.DoubleSide });
    for (const [px, pz, ry, w] of [[0, -D / 2 - 0.6, 0, W + 1.2], [0, D / 2 + 0.6, 0, W + 1.2], [-W / 2 - 0.6, 0, Math.PI / 2, D + 1.2], [W / 2 + 0.6, 0, Math.PI / 2, D + 1.2]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 2 * fh), scr); p.position.set(cx + px, (B.floors - 1) * fh + 0.4, cz + pz); p.rotation.y = ry; g.add(p);
    }
    // Cephe asansörü
    const hm = new MemberBatch(M.craneYellow, { box: true });
    for (let y = 0; y < H + 3; y += 1.5) for (const [a, b] of [[V(-.3, y, -.3), V(-.3, y + 1.5, -.3)], [V(.3, y, -.3), V(.3, y + 1.5, -.3)], [V(-.3, y, .3), V(-.3, y + 1.5, .3)], [V(.3, y, .3), V(.3, y + 1.5, .3)], [V(-.3, y, -.3), V(.3, y + 1.5, -.3)]]) hm.add(a.add(V(B.x0 - 1.4, 0, cz)), b.add(V(B.x0 - 1.4, 0, cz)), 0.03);
    g.add(hm.build());
    const cage = box(1.4, 2.3, 1.6, M.corrWhite, B.x0 - 2.6, 22, cz, g); this.towerLift = cage;
    // Çatı ikaz lambası
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), M.redLight); l.position.set(cx, H + 3.8, cz); g.add(l); this.blinkers.push(l);
  }

  // ---------- 2. etap temel çukuru: palplanş perde, kuşak kirişi, köşe payandaları ----------
  buildPit() {
    const { M, T, scene } = this; const P = PIT, d = P.depth; const g = new THREE.Group(); scene.add(g);
    const W = P.x1 - P.x0, D = P.z1 - P.z0, cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2;
    const pile = new THREE.MeshStandardMaterial({ color: 0x5a4a3e, map: T.corrugated.map.clone(), normalMap: T.corrugated.normalMap.clone(), roughness: 0.6, metalness: 0.6, side: THREE.DoubleSide });
    pile.map.repeat.set(6, 1); pile.normalMap.repeat.set(6, 1); pile.map.needsUpdate = pile.normalMap.needsUpdate = true;
    for (const [px, pz, ry, w] of [[0, -D / 2, 0, W], [0, D / 2, Math.PI, W], [-W / 2, 0, Math.PI / 2, D], [W / 2, 0, -Math.PI / 2, D]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d + 0.6), pile); m.position.set(cx + px, -d / 2 + 0.3, cz + pz); m.rotation.y = ry; m.receiveShadow = true; g.add(m);
      const cap = box(w, 0.3, 0.5, M.concreteDark, cx + px * 1.02, 0.15, cz + pz * 1.02, g); cap.rotation.y = ry;
      for (const y of [-1.6, -4.0]) { const wl = box(w - 0.2, 0.45, 0.35, M.darkSteel, cx + px * 0.985, y, cz + pz * 0.985, g); wl.rotation.y = ry; }
    }
    // Köşe payandaları (boru)
    const st = new MemberBatch(M.craneRed, { seg: 10 });
    for (const y of [-1.6, -4.0]) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const a = V(cx + sx * (W / 2 - 0.3), y, cz + sz * (D / 2 - 6)), b = V(cx + sx * (W / 2 - 6), y, cz + sz * (D / 2 - 0.3)); st.add(a, b, 0.2);
    }
    g.add(st.build());
    // Taban: grobeton + iki kat hasır donatı (alfa dokulu)
    box(W, 0.2, D, M.concreteDark, cx, -d - 0.1, cz, g);
    const rc = document.createElement('canvas'); rc.width = rc.height = 128; const rx = rc.getContext('2d');
    rx.strokeStyle = '#7b4a2e'; rx.lineWidth = 3; for (let i = 0; i <= 128; i += 16) { rx.beginPath(); rx.moveTo(i, 0); rx.lineTo(i, 128); rx.stroke(); rx.beginPath(); rx.moveTo(0, i); rx.lineTo(128, i); rx.stroke(); }
    const rt = new THREE.CanvasTexture(rc); rt.wrapS = rt.wrapT = THREE.RepeatWrapping; rt.repeat.set(W * 0.6 / 1.6, D / 1.6); rt.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map: rt, alphaTest: 0.5, transparent: false, roughness: 0.7, metalness: 0.4, side: THREE.DoubleSide });
    for (const y of [0.08, 0.6]) { const r = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.6, D - 1).rotateX(-Math.PI / 2), mat); r.position.set(P.x0 + W * 0.3 + 0.5, -d + y, cz); g.add(r); }
    const chairs = new MemberBatch(M.rebar, { seg: 4 });
    for (let xx = P.x0 + 1; xx < P.x0 + W * 0.6; xx += 1.6) for (let zz = P.z0 + 1; zz < P.z1 - 1; zz += 1.6) chairs.add(V(xx, -d + 0.08, zz), V(xx, -d + 0.6, zz), 0.012);
    g.add(chairs.build());
    // Merdiven kulesi (köşe)
    const sc = new MemberBatch(M.galv, { seg: 6 }); const sx0 = P.x1 - 3.2, sz0 = P.z0 + 0.6;
    for (const [a, b] of [[0, 0], [2.5, 0], [0, 2.5], [2.5, 2.5]]) sc.add(V(sx0 + a, -d, sz0 + b), V(sx0 + a, 1.1, sz0 + b), 0.03);
    for (let y = -d; y <= 1; y += 2) { sc.add(V(sx0, y, sz0), V(sx0 + 2.5, y, sz0), 0.025); sc.add(V(sx0, y, sz0 + 2.5), V(sx0 + 2.5, y, sz0 + 2.5), 0.025); }
    g.add(sc.build());
    for (let y = -d; y < 0; y += 1) { const s = box(2.4, 0.05, 1.1, M.grating, sx0 + 1.25, y + 0.5, sz0 + (Math.round(y) % 2 ? 0.6 : 1.9), g); s.rotation.z = Math.round(y) % 2 ? 0.38 : -0.38; }
    // Drenaj pompası + hortum
    box(0.6, 0.5, 0.4, M.blue, P.x0 + 1.2, -d + 0.25, P.z1 - 1.2, g);
    const hc = new THREE.CatmullRomCurve3([V(P.x0 + 1.2, -d + 0.5, P.z1 - 1.2), V(P.x0 + 0.6, -3, P.z1 - 0.6), V(P.x0 + 0.3, 0.2, P.z1 - 0.3), V(P.x0 - 2, 0.1, P.z1 + 1)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(hc, 30, 0.06, 6), M.black));
    // Kenar korkuluğu ve uyarı levhası
    const rail = new MemberBatch(M.craneRed, { seg: 6 });
    const E = [[P.x0 - 1, P.z0 - 1], [P.x1 + 1, P.z0 - 1], [P.x1 + 1, P.z1 + 1], [P.x0 - 1, P.z1 + 1]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = E[i], [bx, bz] = E[(i + 1) % 4]; const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 2.2);
      for (let k = 0; k <= n; k++) { const t = k / n; rail.add(V(ax + (bx - ax) * t, 0, az + (bz - az) * t), V(ax + (bx - ax) * t, 1.1, az + (bz - az) * t), 0.025); }
      rail.add(V(ax, 1.05, az), V(bx, 1.05, bz), 0.025); rail.add(V(ax, 0.55, az), V(bx, 0.55, bz), 0.02);
    }
    g.add(rail.build());
    const t = textTexture(['DİKKAT!', 'DERİN KAZI', '−6,00 m'], { bg: '#ffd000', fg: '#111', font: 'bold 56px Arial' });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), new THREE.MeshStandardMaterial({ map: t })); sg.position.set(cx, 1.4, P.z1 + 1.05); g.add(sg);
    const sg2 = sg.clone(); sg2.position.set(cx, 1.4, P.z0 - 1.05); sg2.rotation.y = Math.PI; g.add(sg2);
  }

  // ---------- Beton pompası (açık bom) ----------
  buildPumpTruck() {
    const { M, scene } = this; const g = new THREE.Group(); g.position.set(23, 0, -21); g.rotation.y = 0; scene.add(g);
    const white = M.white, red = M.craneRed;
    box(1.0, 0.35, 10, M.black, 0, 1.0, 0, g);
    box(2.5, 2.0, 2.2, white, 0, 2.2, -4.6, g); box(2.2, 0.9, 0.05, M.glass, 0, 2.6, -5.72, g);
    for (const z of [-4.4, 0.5, 1.9, 3.3]) for (const s of [-1, 1]) cyl(0.52, 0.52, 0.42, M.rubber, 20, g, { x: s * 1.1, y: 0.52, z, rz: Math.PI / 2 });
    box(2.4, 1.2, 6.5, white, 0, 1.8, 1.0, g);
    box(1.6, 0.9, 1.4, M.darkSteel, 0, 1.0, 4.6, g); // hazne
    // Ayaklar (açık)
    for (const [sx, z, a] of [[-1, -2.5, -0.5], [1, -2.5, 0.5], [-1, 3.2, -1.0], [1, 3.2, 1.0]]) {
      const L = 4.2; const ex = sx * L * Math.cos(Math.abs(a) > 0.7 ? 0.5 : 0.3), ez = Math.sign(z) * L * 0.5 * (Math.abs(a) > 0.7 ? 1 : 0.6);
      const leg = new MemberBatch(red, { box: true }); leg.add(V(0, 1.3, z), V(ex, 1.1, z + ez), 0.14); leg.add(V(ex, 1.1, z + ez), V(ex, 0.25, z + ez), 0.1); g.add(leg.build());
      box(0.8, 0.12, 0.8, M.wood, ex, 0.06, z + ez, g);
    }
    // Döner kule + 4 parçalı bom (binanın üstüne doğru)
    const tur = cyl(0.7, 0.8, 0.9, red, 16, g, { y: 2.9, z: -2.6 });
    const pts = [V(0, 3.4, -2.6)]; let a = 0; const segs = [[11, 80], [9, 25], [8, 8], [1.0, -55]];
    for (const [L, deg] of segs) { const r = deg * Math.PI / 180; const p = pts[pts.length - 1]; pts.push(V(0, p.y + Math.sin(r) * L, p.z + Math.cos(r) * L)); }
    const bm = new MemberBatch(red, { box: true }), pipe = new MemberBatch(M.galv, { seg: 8 });
    for (let i = 0; i < pts.length - 1; i++) { const w = 0.32 - i * 0.05; bm.add(pts[i], pts[i + 1], w); pipe.add(pts[i].clone().add(V(0.32, 0.15, 0)), pts[i + 1].clone().add(V(0.32, 0.15, 0)), 0.07); }
    g.add(bm.build(), pipe.build());
    for (let i = 1; i < pts.length - 1; i++) cyl(0.3, 0.3, 0.8, M.darkSteel, 12, g, { x: 0, y: pts[i].y, z: pts[i].z, rz: Math.PI / 2 });
    const end = pts[pts.length - 1];
    const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.8, 8), M.black); hose.position.set(0, end.y - 0.4, end.z); g.add(hose);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const wk = worker(M); wk.position.set(0.6, 17.5, end.z + 0.5); wk.rotation.y = 1.2; g.add(wk);
  }

  // ---------- Demir atölyesi + otopark ----------
  buildWorkshop() {
    const { M, scene } = this; const g = new THREE.Group(); g.position.set(-6, 0, 47); scene.add(g);
    for (const x of [-6, 0, 6]) for (const z of [-4, 4]) box(0.2, 4.2, 0.2, M.darkSteel, x, 2.1, z, g);
    const roof = box(12.6, 0.12, 8.8, M.corrWhite, 0, 4.25, 0, g); roof.rotation.x = 0.05;
    box(5, 0.9, 1.2, M.galv, -2, 0.45, 0, g); box(0.9, 1.0, 0.9, M.blue, 2.5, 0.5, 0, g);
    const rb = new MemberBatch(M.rebar, { seg: 5 });
    for (let i = 0; i < 14; i++) rb.add(V(-5, 0.95, -0.4 + i * 0.06), V(1, 0.95, -0.4 + i * 0.06), 0.012);
    for (let i = 0; i < 30; i++) rb.add(V(-5.5, 0.1 + (i % 5) * 0.05, -3 + Math.floor(i / 5) * 0.06), V(5.5, 0.1 + (i % 5) * 0.05, -3 + Math.floor(i / 5) * 0.06), 0.014);
    g.add(rb.build());
    const w1 = worker(M); w1.position.set(-2, 0, 1.1); w1.rotation.y = -1.57; g.add(w1);
    // Otopark (personel araçları)
    const r = rng(55);
    for (let i = 0; i < 7; i++) { const c = this.makeCar(r); c.g.position.set(-70 + i * 3.0, 0, -45); c.g.rotation.y = Math.PI / 2; }
    // Yürüyen işçiler
    this.walkers = [];
    const addW = (a, b, v) => { const wk = worker(M); scene.add(wk); this.walkers.push({ g: wk, a, b, v, t: Math.random() * 6 }); };
    addW(V(-30, 0, -24), V(-12, 0, -24), 0.12); addW(V(8, 0, 12), V(8, 0, 28), 0.1); addW(V(18, 14, -6), V(38, 14, -6), 0.08); addW(V(34, -6, -46), V(50, -6, -34), 0.07);
  }

  makeCar(r, bus = false) {
    const { M, scene } = this; const g = new THREE.Group(); scene.add(g);
    const cols = [0xd7d9dc, 0x1d1f22, 0x8b1e1e, 0x2a4f8a, 0xe8e6e0, 0x5d6266, 0x7a6a4f];
    const paint = new THREE.MeshStandardMaterial({ color: bus ? 0x1a6bb0 : cols[Math.floor(r() * cols.length)], metalness: 0.6, roughness: 0.3 });
    const L = bus ? 11 : 4.3, Wd = bus ? 2.5 : 1.8;
    box(L, bus ? 2.4 : 0.7, Wd, paint, 0, bus ? 1.6 : 0.62, 0, g);
    if (!bus) { box(2.3, 0.62, Wd - 0.12, paint, -0.2, 1.25, 0, g); box(2.32, 0.46, Wd - 0.08, M.black, -0.2, 1.25, 0, g); }
    else box(L - 0.4, 0.9, Wd + 0.02, M.black, 0, 2.1, 0, g);
    const wheels = [];
    for (const x of [-L / 2 + 0.85, L / 2 - 0.85]) for (const s of [-1, 1]) wheels.push(cyl(0.33, 0.33, 0.24, M.rubber, 14, g, { x, y: 0.33, z: s * (Wd / 2 - 0.05), rx: Math.PI / 2 }));
    box(0.05, 0.12, 0.3, M.whiteLight, L / 2, 0.7, 0.6, g); box(0.05, 0.12, 0.3, M.whiteLight, L / 2, 0.7, -0.6, g);
    box(0.05, 0.12, 0.3, M.redLight, -L / 2, 0.75, 0.6, g); box(0.05, 0.12, 0.3, M.redLight, -L / 2, 0.75, -0.6, g);
    return { g, wheels };
  }

  buildTraffic() {
    const r = rng(9); this.cars = [];
    for (let i = 0; i < 12; i++) {
      const c = this.makeCar(r, i === 5); const dir = i % 2 ? 1 : -1;
      c.v = dir * (9 + r() * 6); c.g.position.set(-250 + r() * 500, 0, dir > 0 ? -64.2 : -59.8); c.g.rotation.y = dir > 0 ? 0 : Math.PI;
      if (dir < 0) c.v = -Math.abs(c.v);
      this.cars.push(c);
    }
  }

  buildCity() {
    const { scene } = this; const r = rng(101);
    const mats = [0, 1, 2, 3, 4].map(i => { const t = windowTexture(200 + i); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }); });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 70; i++) {
      let x, z; do { x = (r() - 0.5) * 700; z = (r() - 0.5) * 700; } while (Math.hypot(x, z) < 160);
      const w = 14 + r() * 20, d = 12 + r() * 18, h = 9 + r() * (Math.hypot(x, z) < 260 ? 30 : 60);
      const mat = mats[i % 5].clone(); mat.map = mats[i % 5].map.clone(); mat.map.repeat.set(w / 6, h / 12); mat.map.needsUpdate = true;
      const b = new THREE.Mesh(geo, mat); b.scale.set(w, h, d); b.position.set(x, h / 2, z); b.rotation.y = r() * 0.3; scene.add(b);
    }
    // Uzak tepeler
    const hillM = new THREE.MeshStandardMaterial({ color: 0x6f7f66, roughness: 1, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2 + r() * 0.2, R = 900 + r() * 200;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(160 + r() * 140, 60 + r() * 90, 7), hillM);
      hill.position.set(Math.cos(a) * R, 20, Math.sin(a) * R); scene.add(hill);
    }
  }

  // Zemin yüksekliği (kazı alanı dahil)
  ground(x, z) {
    if (this.terrain.inside(x, z)) return this.terrain.heightAt(x, z);
    if (x > PIT.x0 && x < PIT.x1 && z > PIT.z0 && z < PIT.z1) return -PIT.depth;
    return 0;
  }
  // Paletli araçların giremeyeceği yerler
  blocked(x, z) {
    const inR = (x0, x1, z0, z1) => x > x0 && x < x1 && z > z0 && z < z1;
    return x < SITE.x0 + 3 || x > SITE.x1 - 3 || z < SITE.z0 + 3 || z > SITE.z1 - 3 || inR(-7, 7, -7, 7) || inR(14, 42, -11.5, 11) ||
      inR(TOWER.x0 - 3, TOWER.x1 + 3, TOWER.z0 - 3, TOWER.z1 + 3) || inR(PIT.x0 - 2, PIT.x1 + 2, PIT.z0 - 2, PIT.z1 + 2) || inR(55, 69, 25, 39);
  }
  // Yük destek yüksekliği: zemin + platformlar (döşemeler vb.) + ekstra (kamyon kasası vb.)
  heightAt(x, z, below = Infinity) {
    let h = this.ground(x, z);
    for (const p of this.platforms) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && p.top > h && p.top <= below + 0.5) h = p.top;
    return h;
  }

  update(dt, t) {
    const w = this.wind; w.t += dt;
    // Rüzgar: ortalama hız + rastgele hamleler (sinüs toplamı)
    const g = Math.sin(w.t * 0.13) * 0.5 + Math.sin(w.t * 0.37 + 1.3) * 0.3 + Math.sin(w.t * 1.1 + 0.4) * 0.2;
    w.gust = Math.max(0, g) * w.base * 0.8;
    w.speed = Math.max(0, w.base * (0.85 + Math.sin(w.t * 0.05) * 0.15) + w.gust);
    const a = Math.atan2(w.dir.y, w.dir.x) + Math.sin(w.t * 0.02) * 0.002;
    w.dir.set(Math.cos(a), Math.sin(a));
    this.terrain.sync();
    for (const c of this.cars) {
      c.g.position.x += c.v * dt; if (c.g.position.x > 260) c.g.position.x = -260; if (c.g.position.x < -260) c.g.position.x = 260;
      for (const wh of c.wheels) wh.rotation.y -= c.v * dt / 0.33;
    }
    for (const wk of this.walkers) {
      wk.t += dt * wk.v; const k = (Math.sin(wk.t) + 1) / 2, dir = Math.cos(wk.t) > 0 ? 1 : -1;
      wk.g.position.lerpVectors(wk.a, wk.b, k); wk.g.position.y = wk.a.y + Math.abs(Math.sin(wk.t * 9)) * 0.04;
      wk.g.rotation.y = Math.atan2(-(wk.b.z - wk.a.z) * dir, (wk.b.x - wk.a.x) * dir);
      wk.g.children[0].rotation.z = Math.sin(wk.t * 9) * 0.5; wk.g.children[2].rotation.z = -Math.sin(wk.t * 9) * 0.5;
    }
  }
}
