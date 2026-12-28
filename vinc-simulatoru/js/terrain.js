// Kazılabilir zemin: yükseklik haritası, kazma / dökme / şev (doğal yığılma açısı) çözümü
import * as THREE from 'three';

export class DigTerrain {
  constructor(scene, M, T, { x0, z0, size, cell }) {
    this.x0 = x0; this.z0 = z0; this.size = size; this.cell = cell;
    this.n = Math.round(size / cell) + 1;
    this.h = new Float32Array(this.n * this.n);
    // hafif doğal dalgalanma, kenarlar sıfır
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) {
      const e = Math.min(i, j, this.n - 1 - i, this.n - 1 - j) / 12;
      const w = Math.min(1, e);
      this.h[j * this.n + i] = w * (Math.sin(i * 0.11) * Math.cos(j * 0.09) * 0.08 + Math.sin(i * 0.031 + j * 0.05) * 0.06);
    }
    this.h0 = this.h.slice(); // doğal zemin (kazı/dolgu farkı için)
    const geo = new THREE.PlaneGeometry(size, size, this.n - 1, this.n - 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(x0 + size / 2, 0, z0 + size / 2);
    // Kaz/dök ile derinleşen yerler için renk (nemli, koyu toprak)
    const colors = new Float32Array(this.n * this.n * 3).fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geo = geo;
    const soil = T.soil.map.clone(); soil.repeat.set(size / 3, size / 3); soil.needsUpdate = true;
    const nrm = T.soil.normalMap.clone(); nrm.repeat.set(size / 3, size / 3); nrm.needsUpdate = true;
    this.mat = new THREE.MeshStandardMaterial({ map: soil, normalMap: nrm, vertexColors: true, roughness: 1 });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.receiveShadow = true; this.mesh.castShadow = false;
    scene.add(this.mesh);
    this.dirty = true; this.minI = 0; this.maxI = this.n - 1; this.minJ = 0; this.maxJ = this.n - 1;
    this.sync();
  }
  refreshAll() { this.mark(0, 0, this.n - 1, this.n - 1); }
  natural(x, z) { const i = Math.round((x - this.x0) / this.cell), j = Math.round((z - this.z0) / this.cell); return (i < 0 || j < 0 || i >= this.n || j >= this.n) ? 0 : this.h0[j * this.n + i]; }
  inside(x, z) { return x > this.x0 && z > this.z0 && x < this.x0 + this.size && z < this.z0 + this.size; }
  heightAt(x, z) {
    const fx = (x - this.x0) / this.cell, fz = (z - this.z0) / this.cell;
    const i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= this.n - 1 || j >= this.n - 1) return 0;
    const tx = fx - i, tz = fz - j, n = this.n, h = this.h;
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return (a + (b - a) * tx) * (1 - tz) + (c + (d - c) * tx) * tz;
  }
  mark(i0, j0, i1, j1) {
    if (!this.dirty) { this.minI = i0; this.maxI = i1; this.minJ = j0; this.maxJ = j1; }
    else { this.minI = Math.min(this.minI, i0); this.maxI = Math.max(this.maxI, i1); this.minJ = Math.min(this.minJ, j0); this.maxJ = Math.max(this.maxJ, j1); }
    this.dirty = true;
  }
  /**
   * Kesici kenar (bıçak) boyunca kazı: p ucu, dir yanal yön (bıçak genişliği), maxVol kalan kova kapasitesi
   * Dönen: kazılan hacim (m³)
   */
  dig(p, lateral, width, maxVol) {
    if (maxVol <= 0) return 0;
    const n = this.n, c = this.cell, area = c * c;
    let vol = 0;
    const steps = Math.ceil(width / c) + 1;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps - 0.5;
      const x = p.x + lateral.x * width * t, z = p.z + lateral.z * width * t;
      const ci = Math.round((x - this.x0) / c), cj = Math.round((z - this.z0) / c);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = ci + di, j = cj + dj;
        if (i < 2 || j < 2 || i > n - 3 || j > n - 3) continue;
        const k = j * n + i; const target = p.y - (Math.abs(di) + Math.abs(dj)) * 0.04;
        if (this.h[k] > target) {
          const dh = Math.min(this.h[k] - target, 0.12);
          const v = dh * area;
          if (vol + v > maxVol) continue;
          this.h[k] -= dh; vol += v;
        }
      }
      this.mark(ci - 4, cj - 4, ci + 4, cj + 4);
    }
    if (vol > 0) this.relax(p.x, p.z, 6);
    return vol;
  }
  deposit(x, z, vol) {
    const n = this.n, c = this.cell, area = c * c;
    const ci = Math.round((x - this.x0) / c), cj = Math.round((z - this.z0) / c);
    const R = 3; let wsum = 0; const ws = [];
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const w = Math.max(0, 1 - Math.hypot(di, dj) / (R + 0.5)); ws.push(w); wsum += w; }
    let q = 0;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++, q++) {
      const i = ci + di, j = cj + dj; if (i < 2 || j < 2 || i > n - 3 || j > n - 3) continue;
      this.h[j * n + i] += vol * ws[q] / wsum / area;
    }
    this.mark(ci - R - 6, cj - R - 6, ci + R + 6, cj + R + 6);
    this.relax(x, z, 10);
  }
  // Doğal şev açısı (~38°) aşılırsa malzeme kayar
  relax(x, z, R) {
    const n = this.n, c = this.cell, maxD = Math.tan(38 * Math.PI / 180) * c;
    const ci = Math.round((x - this.x0) / c), cj = Math.round((z - this.z0) / c);
    for (let it = 0; it < 3; it++) {
      for (let j = Math.max(1, cj - R); j < Math.min(n - 1, cj + R); j++) for (let i = Math.max(1, ci - R); i < Math.min(n - 1, ci + R); i++) {
        const k = j * n + i;
        for (const o of [1, n]) {
          const d = this.h[k] - this.h[k + o];
          if (Math.abs(d) > maxD) { const m = (Math.abs(d) - maxD) * 0.25 * Math.sign(d); this.h[k] -= m; this.h[k + o] += m; }
        }
      }
    }
    this.mark(ci - R - 1, cj - R - 1, ci + R + 1, cj + R + 1);
  }
  sync() {
    if (!this.dirty) return;
    const n = this.n, pos = this.geo.attributes.position, col = this.geo.attributes.color;
    const i0 = Math.max(0, this.minI), i1 = Math.min(n - 1, this.maxI), j0 = Math.max(0, this.minJ), j1 = Math.min(n - 1, this.maxJ);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * n + i; const h = this.h[k];
      pos.setY(k, h);
      // Zemin katmanları: bitkisel toprak → kil → çakıllı sert zemin
      let r = 1, g = 0.97, b = 0.95;
      if (h < -2.0) { r = 1.25; g = 1.18; b = 1.05; }
      else if (h < -0.5) { r = 1.22; g = 0.86; b = 0.66; }
      else if (h < -0.05) { r = 0.9; g = 0.86; b = 0.82; }
      else if (h > 0.15) { r = 1.1; g = 1.06; b = 1.0; }
      // Makine kontrol (3D tasarım yüzeyi) renklendirmesi
      if (this.showDesign && this.designFn) {
        const d = this.designFn(this.x0 + i * this.cell, this.z0 + j * this.cell);
        if (d != null) {
          const diff = h - d;
          if (diff > 0.08) { const t = Math.min(1, diff / 1.5); r = 1.3 + t * 0.4; g = 0.75 - t * 0.35; b = 0.55 - t * 0.25; }
          else if (diff < -0.08) { r = 0.55; g = 0.75; b = 1.6; }
          else { r = 0.55; g = 1.5; b = 0.6; }
        }
      }
      col.setXYZ(k, r, g, b);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
    this.dirty = false;
  }
  // Bir dikdörtgen bölgede hedef derinliğe ulaşılan oran
  progress(xa, za, xb, zb, depth) {
    let ok = 0, tot = 0; const c = this.cell;
    for (let z = za; z <= zb; z += c) for (let x = xa; x <= xb; x += c) { tot++; if (this.heightAt(x, z) <= -depth + 0.1) ok++; }
    return tot ? ok / tot : 0;
  }
}
