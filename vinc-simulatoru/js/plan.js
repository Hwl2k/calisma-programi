// Proje paftaları: vaziyet planı ve hafriyat paftası (çizilebilir kazı alanları)
// + ekskavatör makine kontrol (kesit) göstergesi
import { BUILDING, DIG, SITE, PIT, TOWER } from './world.js';
import { CRANE } from './crane.js';

const fmt = (v, d = 1) => v.toFixed(d).replace('.', ',');
const BLUE = '#0f2c4c', LINE = '#e8f1ff', CYAN = '#7fd3ff', DIM = 'rgba(232,241,255,.55)', YEL = '#ffd23f';

export class PlanView {
  constructor(canvas, ctx) {
    this.c = canvas; this.ctx = ctx; this.view = 'site'; this.drawMode = false; this.pending = null; this.drag = null;
    this.c.addEventListener('pointerdown', e => this.down(e));
    this.c.addEventListener('pointermove', e => this.move(e));
    addEventListener('pointerup', e => this.up(e));
  }
  fit() {
    const r = this.c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio);
    this.c.width = Math.max(10, r.width * dpr); this.c.height = Math.max(10, r.height * dpr); this.dpr = dpr;
    const b = this.view === 'site' ? { x0: SITE.x0 - 8, x1: SITE.x1 + 8, z0: SITE.z0 - 10, z1: SITE.z1 + 8 } : { x0: DIG.x0 - 2, x1: DIG.x0 + DIG.size + 2, z0: DIG.z0 - 2, z1: DIG.z0 + DIG.size + 2 };
    const s = Math.min(this.c.width / (b.x1 - b.x0), this.c.height / (b.z1 - b.z0));
    this.s = s; this.ox = (this.c.width - (b.x1 - b.x0) * s) / 2 - b.x0 * s; this.oz = (this.c.height - (b.z1 - b.z0) * s) / 2 - b.z0 * s;
  }
  P(x, z) { return [this.ox + x * this.s, this.oz + z * this.s]; }
  W(px, pz) { return [(px - this.ox) / this.s, (pz - this.oz) / this.s]; }
  ev(e) { const r = this.c.getBoundingClientRect(); return this.W((e.clientX - r.left) * this.dpr, (e.clientY - r.top) * this.dpr); }
  snap(v) { return Math.round(v * 2) / 2; }
  clampDig(x, z) { return [Math.min(DIG.x0 + DIG.size - 1, Math.max(DIG.x0 + 1, x)), Math.min(DIG.z0 + DIG.size - 1, Math.max(DIG.z0 + 1, z))]; }
  down(e) {
    if (!this.drawMode) return;
    let [x, z] = this.ev(e); [x, z] = this.clampDig(this.snap(x), this.snap(z));
    this.drag = { x0: x, z0: z, x1: x, z1: z }; this.c.setPointerCapture(e.pointerId); this.draw();
  }
  move(e) {
    const [x, z] = this.ev(e); this.cursor = [x, z];
    if (this.drag) { const [a, b] = this.clampDig(this.snap(x), this.snap(z)); this.drag.x1 = a; this.drag.z1 = b; }
    this.draw();
  }
  up() {
    if (!this.drag) return;
    const d = this.drag; this.drag = null;
    if (Math.abs(d.x1 - d.x0) >= 1 && Math.abs(d.z1 - d.z0) >= 1) { this.pending = d; this.onPending?.(d); }
    this.draw();
  }

  draw() {
    const { ctx: S } = this; const x = this.c.getContext('2d'); const dpr = this.dpr || 1;
    const W = this.c.width, H = this.c.height, P = (a, b) => this.P(a, b), s = this.s;
    x.fillStyle = BLUE; x.fillRect(0, 0, W, H);
    // 5 m ve 10 m kareleme
    const step = this.view === 'site' ? 10 : 2;
    x.lineWidth = 1 * dpr;
    for (let gx = Math.ceil((-this.ox / s) / step) * step; gx < (W - this.ox) / s; gx += step) { const [px] = P(gx, 0); x.strokeStyle = gx % (step * 5) === 0 ? 'rgba(127,211,255,.22)' : 'rgba(127,211,255,.09)'; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, H); x.stroke(); }
    for (let gz = Math.ceil((-this.oz / s) / step) * step; gz < (H - this.oz) / s; gz += step) { const [, pz] = P(0, gz); x.strokeStyle = gz % (step * 5) === 0 ? 'rgba(127,211,255,.22)' : 'rgba(127,211,255,.09)'; x.beginPath(); x.moveTo(0, pz); x.lineTo(W, pz); x.stroke(); }
    const rect = (x0, z0, x1, z1, stroke, fill, lw = 2, dash) => {
      const [a, b] = P(x0, z0), [c, d] = P(x1, z1);
      if (fill) { x.fillStyle = fill; x.fillRect(a, b, c - a, d - b); }
      x.setLineDash(dash ? dash.map(v => v * dpr) : []); x.strokeStyle = stroke; x.lineWidth = lw * dpr; x.strokeRect(a, b, c - a, d - b); x.setLineDash([]);
    };
    const label = (t, wx, wz, size = 13, col = LINE, align = 'center') => { const [a, b] = P(wx, wz); x.fillStyle = col; x.font = `600 ${size * dpr}px Barlow, sans-serif`; x.textAlign = align; x.textBaseline = 'middle'; x.fillText(t, a, b); };
    const hatch = (x0, z0, x1, z1, col) => {
      const [a, b] = P(x0, z0), [c, d] = P(x1, z1); x.save(); x.beginPath(); x.rect(a, b, c - a, d - b); x.clip();
      x.strokeStyle = col; x.lineWidth = 1 * dpr; for (let i = -(d - b); i < c - a; i += 8 * dpr) { x.beginPath(); x.moveTo(a + i, d); x.lineTo(a + i + (d - b), b); x.stroke(); } x.restore();
    };
    const dimLine = (x0, z0, x1, z1, off, text) => {
      const horiz = z0 === z1; const [a, b] = P(x0 + (horiz ? 0 : off), z0 + (horiz ? off : 0)), [c, d] = P(x1 + (horiz ? 0 : off), z1 + (horiz ? off : 0));
      x.strokeStyle = DIM; x.lineWidth = 1 * dpr; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke();
      for (const [p, q] of [[a, b], [c, d]]) { x.beginPath(); x.moveTo(p - 4 * dpr, q + 4 * dpr); x.lineTo(p + 4 * dpr, q - 4 * dpr); x.stroke(); }
      x.save(); x.translate((a + c) / 2, (b + d) / 2); if (!horiz) x.rotate(-Math.PI / 2);
      x.fillStyle = DIM; x.font = `500 ${11 * dpr}px Barlow`; x.textAlign = 'center'; x.fillText(text, 0, -5 * dpr); x.restore();
    };
    const { world, missions, crane, crane2, ex, truck } = S;

    if (this.view === 'site') {
      rect(SITE.x0, SITE.z0, SITE.x1, SITE.z1, LINE, null, 2.5, [10, 5]);
      dimLine(SITE.x0, SITE.z0, SITE.x1, SITE.z0, -5, `${SITE.x1 - SITE.x0},00 m`);
      dimLine(SITE.x1, SITE.z0, SITE.x1, SITE.z1, 5, `${SITE.z1 - SITE.z0},00 m`);
      // Yol
      const [ra, rb] = P(-260, -66), [rc, rd] = P(260, -58); x.fillStyle = 'rgba(232,241,255,.08)'; x.fillRect(ra, rb, rc - ra, rd - rb);
      label('ANA CADDE', -40, -62, 12, DIM);
      // Hafriyat sahası
      hatch(DIG.x0, DIG.z0, DIG.x0 + DIG.size, DIG.z0 + DIG.size, 'rgba(255,210,63,.25)'); rect(DIG.x0, DIG.z0, DIG.x0 + DIG.size, DIG.z0 + DIG.size, YEL, null, 1.5);
      label('HAFRİYAT SAHASI', DIG.x0 + DIG.size / 2, DIG.z0 + DIG.size + 3, 12, YEL);
      // A Blok + aks sistemi
      const B = BUILDING; rect(B.x0, B.z0, B.x1, B.z1, LINE, 'rgba(232,241,255,.12)', 2.5);
      const axX = 'ABCDE'; let i = 0;
      for (let ax = B.x0; ax <= B.x1 + 0.01; ax += 6, i++) { const [a, b] = P(ax, B.z0 - 3), [, d] = P(ax, B.z1 + 1); x.strokeStyle = 'rgba(127,211,255,.5)'; x.setLineDash([6 * dpr, 3 * dpr, 1 * dpr, 3 * dpr]); x.lineWidth = dpr; x.beginPath(); x.moveTo(a, b); x.lineTo(a, d); x.stroke(); x.setLineDash([]); x.beginPath(); x.arc(a, b, 7 * dpr, 0, 7); x.stroke(); label(axX[i], ax, B.z0 - 3, 10, CYAN); }
      i = 1; for (let az = B.z0; az <= B.z1 + 0.01; az += 6, i++) { const [a, b] = P(B.x1 + 3, az); x.beginPath(); x.arc(a, b, 7 * dpr, 0, 7); x.strokeStyle = 'rgba(127,211,255,.5)'; x.stroke(); label(String(i), B.x1 + 3, az, 10, CYAN); }
      for (let ax = B.x0; ax <= B.x1 + 0.01; ax += 6) for (let az = B.z0; az <= B.z1 + 0.01; az += 6) { const [a, b] = P(ax - 0.25, az - 0.25); x.fillStyle = LINE; x.fillRect(a, b, 0.5 * s, 0.5 * s); }
      label('A BLOK · B+5', (B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2, 14);
      dimLine(B.x0, B.z1, B.x1, B.z1, 2.5, `${B.x1 - B.x0},00`); dimLine(B.x0, B.z0, B.x0, B.z1, -2.5, `${B.z1 - B.z0},00`);
      // B Blok
      rect(TOWER.x0, TOWER.z0, TOWER.x1, TOWER.z1, LINE, 'rgba(232,241,255,.12)', 2.5); label('B BLOK · 15 KAT', (TOWER.x0 + TOWER.x1) / 2, (TOWER.z0 + TOWER.z1) / 2, 13);
      // Temel çukuru
      hatch(PIT.x0, PIT.z0, PIT.x1, PIT.z1, 'rgba(232,241,255,.18)'); rect(PIT.x0, PIT.z0, PIT.x1, PIT.z1, LINE, null, 2);
      label('C BLOK TEMEL ÇUKURU · −6,00', (PIT.x0 + PIT.x1) / 2, (PIT.z0 + PIT.z1) / 2, 12);
      // Vinçler: çalışma yarıçapları
      for (const [cr, nm] of [[crane, 'KV-1'], [crane2, 'KV-2']]) {
        if (!cr) continue; const p = cr.root.position; const [a, b] = P(p.x, p.z);
        x.strokeStyle = 'rgba(255,210,63,.55)'; x.lineWidth = 1.5 * dpr; x.setLineDash([8 * dpr, 6 * dpr]); x.beginPath(); x.arc(a, b, cr.C.rMax * s, 0, 7); x.stroke(); x.setLineDash([]);
        x.beginPath(); x.arc(a, b, (-cr.C.cjEnd) * s, 0, 7); x.strokeStyle = 'rgba(255,210,63,.3)'; x.stroke();
        rect(p.x - 2.3, p.z - 2.3, p.x + 2.3, p.z + 2.3, YEL, 'rgba(255,210,63,.3)', 1.5);
        const ca = Math.cos(cr.slew), sa = -Math.sin(cr.slew);
        x.strokeStyle = YEL; x.lineWidth = 4 * dpr; x.beginPath(); x.moveTo(a - ca * -cr.C.cjEnd * s, b - sa * -cr.C.cjEnd * s); x.lineTo(a + ca * cr.C.jibTip * s, b + sa * cr.C.jibTip * s); x.stroke();
        label(`${nm} · R ${cr.C.rMax} m`, p.x, p.z + 4.5, 11, YEL);
      }
      // Ofis, atölye, otopark
      rect(-41, -31.3, -28.6, -28.7, LINE, 'rgba(232,241,255,.1)', 1.5); label('ŞANTİYE OFİSİ', -35, -34, 10, DIM);
      rect(-12.3, 42.6, 0.3, 51.4, LINE, null, 1.5, [4, 3]); label('DEMİR ATÖLYESİ', -6, 47, 10, DIM);
      rect(-72, -47, -49, -43, DIM, null, 1, [3, 3]); label('OTOPARK', -60, -49, 10, DIM);
      label('GİRİŞ', 0, -52, 11, CYAN);
    } else {
      // Hafriyat paftası: mevcut zemin kotları (renkli) + kazı alanları
      const T = world.terrain, step2 = 0.5;
      for (let zz = DIG.z0; zz < DIG.z0 + DIG.size; zz += step2) for (let xx = DIG.x0; xx < DIG.x0 + DIG.size; xx += step2) {
        const h = T.heightAt(xx + step2 / 2, zz + step2 / 2) - T.natural(xx + step2 / 2, zz + step2 / 2); if (Math.abs(h) < 0.04) continue;
        const [a, b] = P(xx, zz); x.fillStyle = h < 0 ? `rgba(255,${Math.max(60, 200 + h * 60)},80,${Math.min(0.85, -h * 0.35 + 0.15)})` : `rgba(127,211,255,${Math.min(0.8, h * 0.5)})`;
        x.fillRect(a, b, step2 * s + 1, step2 * s + 1);
      }
      rect(DIG.x0, DIG.z0, DIG.x0 + DIG.size, DIG.z0 + DIG.size, YEL, null, 2);
      dimLine(DIG.x0, DIG.z0, DIG.x0 + DIG.size, DIG.z0, -1.2, `${DIG.size},00 m`);
      // Makine ve kamyon
      const drawBox = (px, pz, yaw, l, w, col) => { const [a, b] = P(px, pz); x.save(); x.translate(a, b); x.rotate(-yaw); x.strokeStyle = col; x.lineWidth = 2 * dpr; x.strokeRect(-l / 2 * s, -w / 2 * s, l * s, w * s); x.restore(); };
      drawBox(ex.pos.x, ex.pos.z, ex.yaw, 4.4, 2.8, LINE); drawBox(truck.pos.x, truck.pos.z, truck.yaw, 9, 2.5, DIM);
      const [ea, eb] = P(ex.pos.x, ex.pos.z); const ta = ex.yaw + ex.swing; x.strokeStyle = YEL; x.lineWidth = 3 * dpr; x.beginPath(); x.moveTo(ea, eb); x.lineTo(ea + Math.cos(ta) * 7 * s, eb - Math.sin(ta) * 7 * s); x.stroke();
      label('EX-210', ex.pos.x, ex.pos.z + 2.6, 11, LINE); label('KAMYON', truck.pos.x, truck.pos.z, 10, DIM);
      // Lejant
      x.textAlign = 'left'; x.font = `500 ${11 * dpr}px Barlow`; x.fillStyle = DIM;
      x.fillText('Turuncu: kazılmış (koyu = derin) · Mavi: dolgu/yığın · Kare: 2 m', 10 * dpr, H - 12 * dpr);
    }
    // Kazı alanları (proje)
    for (const z of missions.zones) {
      rect(z.x0, z.z0, z.x1, z.z1, z.done ? '#5be38d' : '#ff6b5b', 'rgba(255,107,91,.12)', 2);
      label(`${z.name}  −${fmt(z.depth, 2)}`, (z.x0 + z.x1) / 2, (z.z0 + z.z1) / 2, this.view === 'site' ? 9 : 12, '#ffd0c8');
      if (this.view === 'dig') { dimLine(z.x0, z.z0, z.x1, z.z0, -0.7, fmt(z.x1 - z.x0, 2)); dimLine(z.x0, z.z0, z.x0, z.z1, -0.7, fmt(z.z1 - z.z0, 2)); }
    }
    const d = this.drag || this.pending;
    if (d) { rect(d.x0, d.z0, d.x1, d.z1, YEL, 'rgba(255,210,63,.2)', 2.5, [6, 4]); dimLine(Math.min(d.x0, d.x1), Math.min(d.z0, d.z1), Math.max(d.x0, d.x1), Math.min(d.z0, d.z1), -0.8, fmt(Math.abs(d.x1 - d.x0), 2) + ' m'); dimLine(Math.min(d.x0, d.x1), Math.min(d.z0, d.z1), Math.min(d.x0, d.x1), Math.max(d.z0, d.z1), -0.8, fmt(Math.abs(d.z1 - d.z0), 2) + ' m'); }
    if (this.drawMode && this.cursor && !this.drag) { const [a, b] = P(this.snap(this.cursor[0]), this.snap(this.cursor[1])); x.strokeStyle = YEL; x.lineWidth = dpr; x.beginPath(); x.moveTo(a - 9 * dpr, b); x.lineTo(a + 9 * dpr, b); x.moveTo(a, b - 9 * dpr); x.lineTo(a, b + 9 * dpr); x.stroke(); }
    // Kuzey oku + antet
    x.save(); x.translate(W - 40 * dpr, 46 * dpr); x.strokeStyle = LINE; x.fillStyle = LINE; x.lineWidth = 1.5 * dpr; x.beginPath(); x.arc(0, 0, 20 * dpr, 0, 7); x.stroke();
    x.beginPath(); x.moveTo(0, 18 * dpr); x.lineTo(7 * dpr, 8 * dpr); x.lineTo(0, -18 * dpr); x.lineTo(-7 * dpr, 8 * dpr); x.closePath(); x.fill(); x.font = `700 ${12 * dpr}px Barlow`; x.textAlign = 'center'; x.fillText('K', 0, 32 * dpr); x.restore();
    const tw = 230 * dpr, th = 64 * dpr, tx = W - tw - 10 * dpr, ty = H - th - 10 * dpr;
    x.fillStyle = 'rgba(15,44,76,.92)'; x.fillRect(tx, ty, tw, th); x.strokeStyle = LINE; x.lineWidth = 1.5 * dpr; x.strokeRect(tx, ty, tw, th);
    x.beginPath(); x.moveTo(tx, ty + 24 * dpr); x.lineTo(tx + tw, ty + 24 * dpr); x.moveTo(tx + tw * 0.55, ty + 24 * dpr); x.lineTo(tx + tw * 0.55, ty + th); x.stroke();
    x.fillStyle = LINE; x.textAlign = 'left'; x.font = `700 ${12 * dpr}px Barlow`; x.fillText('KONUT PROJESİ · ŞANTİYE PLANI', tx + 8 * dpr, ty + 16 * dpr);
    x.font = `500 ${11 * dpr}px Barlow`; x.fillText(this.view === 'site' ? 'Pafta VP-01 · Vaziyet' : 'Pafta HF-02 · Hafriyat', tx + 8 * dpr, ty + 40 * dpr);
    x.fillText(this.view === 'site' ? 'Ölçek 1/1000' : 'Ölçek 1/250', tx + 8 * dpr, ty + 56 * dpr);
    x.fillText('Kotlar ±0,00 = saha', tx + tw * 0.55 + 8 * dpr, ty + 40 * dpr); x.fillText('Birim: m', tx + tw * 0.55 + 8 * dpr, ty + 56 * dpr);
  }
}

// Makine kontrol göstergesi: bom doğrultusunda kesit, zemin, tasarım kotu, kova ucu
export function drawGuide(canvas, ex, world) {
  const x = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  x.clearRect(0, 0, W, H); x.fillStyle = '#0b1218'; x.fillRect(0, 0, W, H);
  const yaw = ex.yaw + ex.swing, dx = Math.cos(yaw), dz = -Math.sin(yaw);
  const o = ex.root.position;
  const d0 = -2, d1 = 11, yTop = 7, yBot = -4;
  const X = d => (d - d0) / (d1 - d0) * W, Y = y => (yTop - y) / (yTop - yBot) * H;
  // Zemin profili
  x.beginPath(); x.moveTo(X(d0), H);
  for (let d = d0; d <= d1; d += 0.25) x.lineTo(X(d), Y(world.ground(o.x + dx * d, o.z + dz * d)));
  x.lineTo(X(d1), H); x.closePath(); x.fillStyle = '#5a4532'; x.fill();
  x.strokeStyle = '#c9a77a'; x.lineWidth = 2; x.beginPath();
  for (let d = d0; d <= d1; d += 0.25) { const y = Y(world.ground(o.x + dx * d, o.z + dz * d)); d === d0 ? x.moveTo(X(d), y) : x.lineTo(X(d), y); } x.stroke();
  // Tasarım yüzeyi
  x.strokeStyle = '#3cf08a'; x.lineWidth = 2.5; x.setLineDash([8, 5]); x.beginPath(); let on = false;
  for (let d = d0; d <= d1; d += 0.25) { const v = world.design?.(o.x + dx * d, o.z + dz * d); if (v == null) { on = false; continue; } const y = Y(v); on ? x.lineTo(X(d), y) : x.moveTo(X(d), y); on = true; }
  x.stroke(); x.setLineDash([]);
  // Makine kesiti: bom, arm, kova
  const proj = (v) => [X((v.x - o.x) * dx + (v.z - o.z) * dz), Y(v.y)];
  const V3 = (g, a, b) => g.localToWorld(a.clone ? a.clone() : a);
  const pts = [ex.boomG.localToWorld(ex.boomG.position.clone().set(0, 0, 0)), ex.armG.localToWorld(ex.armG.position.clone().set(0, 0, 0)), ex.bucketG.localToWorld(ex.bucketG.position.clone().set(0, 0, 0)), ex.tip(ex.bucketG.position.clone())];
  x.strokeStyle = '#f0a800'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); pts.forEach((p, i) => { const [a, b] = proj(p); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke();
  const [ma, mb] = proj(o); x.fillStyle = '#f0a800'; x.fillRect(ma - 22, mb - 34, 30, 22); x.fillStyle = '#222'; x.fillRect(ma - 26, mb - 12, 44, 12);
  const [ta, tb] = proj(pts[3]); x.fillStyle = '#ff3b2f'; x.beginPath(); x.arc(ta, tb, 5, 0, 7); x.fill();
  // Fark metni
  const diff = ex.designDiff;
  x.font = '700 30px "Barlow Condensed", sans-serif'; x.textAlign = 'right';
  if (diff == null) { x.fillStyle = '#8d949b'; x.fillText('Tasarım alanı dışında', W - 10, 32); }
  else {
    const ok = Math.abs(diff) <= 0.05; x.fillStyle = ok ? '#3cf08a' : diff > 0 ? '#ff6b5b' : '#6fb2ff';
    x.fillText((ok ? 'KOTTA ' : diff > 0 ? '▼ KAZ ' : '▲ DOLDUR ') + (diff > 0 ? '+' : '') + fmt(diff, 2) + ' m', W - 10, 32);
  }
  x.font = '500 18px Barlow'; x.fillStyle = '#8d949b'; x.textAlign = 'left'; x.fillText(`Kova ucu kotu ${fmt(pts[3].y, 2)} m`, 10, H - 10);
}
