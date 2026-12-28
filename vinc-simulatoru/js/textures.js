// Prosedürel dokular: kendi içinde üretilir, dışarıdan resim yüklenmez.
import * as THREE from 'three';

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Döşenebilir fraktal değer gürültüsü (0..1)
export function fbm(size, seed, octaves = 5, base = 4) {
  const r = rng(seed);
  const out = new Float32Array(size * size);
  let amp = 1, tot = 0;
  for (let o = 0; o < octaves; o++) {
    const g = base << o;
    const grid = new Float32Array(g * g);
    for (let i = 0; i < g * g; i++) grid[i] = r();
    for (let y = 0; y < size; y++) {
      const gy = y / size * g, y0 = Math.floor(gy), fy = gy - y0, y1 = (y0 + 1) % g;
      const sy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < size; x++) {
        const gx = x / size * g, x0 = Math.floor(gx), fx = gx - x0, x1 = (x0 + 1) % g;
        const sx = fx * fx * (3 - 2 * fx);
        const a = grid[y0 * g + x0], b = grid[y0 * g + x1], c = grid[y1 * g + x0], d = grid[y1 * g + x1];
        out[y * size + x] += amp * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy);
      }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

function toTexture(canvas, srgb, repeat) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}

function normalFromHeight(h, size, strength) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d'); const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const l = h[y * size + (x - 1 + size) % size], r = h[y * size + (x + 1) % size];
    const u = h[((y - 1 + size) % size) * size + x], d = h[((y + 1) % size) * size + x];
    let nx = (l - r) * strength, ny = (u - d) * strength, nz = 1;
    const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
    const i = (y * size + x) * 4;
    img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
    img.data[i + 2] = (nz * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * color(h, x, y, rand) -> [r,g,b] 0..255 ; heightFn opsiyonel yükseklik düzeltmesi
 */
export function proceduralTexture({ size = 512, seed = 1, octaves = 6, base = 4, color, normal = 2, repeat = [1, 1], heightFn, overlay }) {
  const h = fbm(size, seed, octaves, base);
  const r = rng(seed * 7 + 3);
  if (heightFn) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = heightFn(h[y * size + x], x, y, r);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const ctx = c.getContext('2d'); const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x; const col = color(h[i], x, y, r);
    img.data[i * 4] = col[0]; img.data[i * 4 + 1] = col[1]; img.data[i * 4 + 2] = col[2]; img.data[i * 4 + 3] = col[3] ?? 255;
  }
  ctx.putImageData(img, 0, 0);
  if (overlay) overlay(ctx, size, r);
  const map = toTexture(c, true, repeat);
  const normalMap = normal ? toTexture(normalFromHeight(h, size, normal * size / 128), false, repeat) : null;
  return { map, normalMap, canvas: c };
}

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function makeTextures() {
  const T = {};
  T.dirt = proceduralTexture({
    seed: 11, repeat: [60, 60], normal: 3,
    heightFn: (h, x, y, r) => h + (r() < 0.04 ? r() * 0.35 : 0),
    color: (h, x, y, r) => {
      const n = r() * 0.12; const t = clamp(h * 1.4 - 0.2 + n, 0, 1);
      return [mix(96, 150, t), mix(78, 122, t), mix(58, 92, t)];
    }
  });
  T.soil = proceduralTexture({
    seed: 23, repeat: [16, 16], normal: 4,
    heightFn: (h, x, y, r) => h + (r() < 0.06 ? r() * 0.5 : 0),
    color: (h, x, y, r) => {
      const t = clamp(h * 1.5 - 0.25 + r() * 0.15, 0, 1);
      return [mix(70, 124, t), mix(52, 92, t), mix(36, 62, t)];
    }
  });
  T.gravel = proceduralTexture({
    seed: 5, repeat: [40, 40], normal: 5, octaves: 7, base: 8,
    heightFn: (h, x, y, r) => h + r() * 0.25,
    color: (h, x, y, r) => {
      const t = clamp(h + r() * 0.3 - 0.15, 0, 1); const g = mix(95, 175, t);
      return [g * 1.02, g * 0.98, g * 0.92];
    }
  });
  T.asphalt = proceduralTexture({
    seed: 9, repeat: [8, 80], normal: 1.5, octaves: 7, base: 8,
    color: (h, x, y, r) => { const g = mix(38, 70, h) + r() * 14; return [g, g, g * 1.02]; }
  });
  T.grass = proceduralTexture({
    seed: 31, repeat: [80, 80], normal: 2,
    color: (h, x, y, r) => {
      const t = clamp(h + r() * 0.25 - 0.1, 0, 1);
      return [mix(62, 112, t), mix(84, 128, t), mix(40, 62, t)];
    }
  });
  T.concrete = proceduralTexture({
    seed: 17, repeat: [1, 1], normal: 0.8, octaves: 6,
    heightFn: (h, x, y, r) => h - (r() < 0.003 ? 0.4 : 0),
    color: (h, x, y, r) => { const g = mix(150, 196, h) + r() * 10 - 5; return [g, g * 0.99, g * 0.95]; },
    overlay: (ctx, s, r) => {
      // Kalıp izleri ve tij delikleri
      ctx.strokeStyle = 'rgba(90,90,90,0.25)'; ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, i * s / 4); ctx.lineTo(s, i * s / 4); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s); ctx.stroke();
      ctx.fillStyle = 'rgba(60,60,60,0.5)';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { ctx.beginPath(); ctx.arc(s / 4 + j * s / 2, s / 8 + i * s / 4, 3, 0, 7); ctx.fill(); }
      for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(80,75,70,${r() * 0.12})`; ctx.fillRect(r() * s, r() * s, r() * 40, r() * 8); }
    }
  });
  T.paint = proceduralTexture({
    seed: 41, size: 256, repeat: [2, 2], normal: 0.4,
    color: (h, x, y, r) => { const v = 225 + h * 30 + r() * 6; return [v, v, v]; },
    overlay: (ctx, s, r) => {
      for (let i = 0; i < 30; i++) { ctx.fillStyle = `rgba(110,80,50,${0.05 + r() * 0.12})`; ctx.beginPath(); ctx.arc(r() * s, r() * s, r() * 6, 0, 7); ctx.fill(); }
    }
  });
  T.rust = proceduralTexture({
    seed: 43, size: 256, repeat: [1, 1], normal: 1.5,
    color: (h, x, y, r) => { const t = clamp(h + r() * 0.2, 0, 1); return [mix(80, 140, t), mix(48, 74, t), mix(30, 42, t)]; }
  });
  T.corrugated = proceduralTexture({
    seed: 3, size: 256, repeat: [1, 1], normal: 6, octaves: 3,
    heightFn: (h, x) => Math.sin(x / 256 * Math.PI * 2 * 24) * 0.5 + 0.5 + h * 0.05,
    color: (h, x, y, r) => { const v = 205 + h * 40 + r() * 6; return [v, v, v]; }
  });
  T.wood = proceduralTexture({
    seed: 13, size: 256, repeat: [1, 1], normal: 1, octaves: 4,
    heightFn: (h, x, y) => (Math.sin((y + h * 60) * 0.25) * 0.5 + 0.5) * 0.5 + h * 0.5,
    color: (h) => [mix(150, 205, h), mix(108, 160, h), mix(62, 100, h)]
  });
  T.tread = proceduralTexture({
    seed: 19, size: 256, repeat: [1, 1], normal: 3, octaves: 3,
    heightFn: (h, x, y) => ((Math.floor(x / 16) + Math.floor(y / 16)) % 2 ? 0.6 : 0.2) + h * 0.1,
    color: (h) => { const v = 40 + h * 40; return [v, v, v]; }
  });
  // Izgara (geçit) dokusu: alfa kesimli
  {
    const c = document.createElement('canvas'); c.width = c.height = 128; const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128); ctx.fillStyle = '#9a9a96';
    for (let i = 0; i < 128; i += 16) { ctx.fillRect(i, 0, 3, 128); ctx.fillRect(0, i, 128, 2); }
    T.grating = toTexture(c, true, [1, 1]);
  }
  // Tel çit dokusu
  {
    const c = document.createElement('canvas'); c.width = c.height = 128; const ctx = c.getContext('2d');
    ctx.strokeStyle = '#c8ccce'; ctx.lineWidth = 1.6;
    for (let i = -128; i < 256; i += 10) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 128, 128); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i + 128, 0); ctx.lineTo(i, 128); ctx.stroke(); }
    T.mesh = toTexture(c, true, [1, 1]);
  }
  return T;
}

// Yazılı levha dokusu (yük tabelası, uyarı levhaları)
export function textTexture(lines, { w = 512, h = 256, bg = '#f2c500', fg = '#111', font = 'bold 72px Arial', stripe = false, border = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  if (stripe) {
    ctx.fillStyle = '#111';
    for (let i = -h; i < w; i += 40) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 20, 0); ctx.lineTo(i + 20 + h, h); ctx.lineTo(i + h, h); ctx.fill(); }
  }
  if (border) { ctx.strokeStyle = fg; ctx.lineWidth = Math.max(4, h * 0.04); ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth); }
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font;
  lines.forEach((l, i) => ctx.fillText(l, w / 2, h * (i + 1) / (lines.length + 1)));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Bina pencere dokusu (uzaktaki şehir)
export function windowTexture(seed) {
  const r = rng(seed); const c = document.createElement('canvas'); c.width = 128; c.height = 256; const ctx = c.getContext('2d');
  ctx.fillStyle = `hsl(${30 + r() * 30},${8 + r() * 10}%,${55 + r() * 20}%)`; ctx.fillRect(0, 0, 128, 256);
  for (let y = 8; y < 256; y += 32) for (let x = 8; x < 128; x += 30) {
    const v = 30 + r() * 50; ctx.fillStyle = `rgb(${v},${v + 10},${v + 25})`; ctx.fillRect(x, y, 20, 20);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
