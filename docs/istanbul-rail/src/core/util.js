// Küçük matematik ve zaman dilimleme yardımcıları.
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const mod = (a, n) => ((a % n) + n) % n;

/** Ekranda gösterilecek hata metni: kendi iletilerimiz olduğu gibi, tarayıcı ve kitaplık iletileri Türkçe karşılığıyla. */
export function hataMetni(e) {
  const m = String(e && e.message || e || ''), ad = e && e.name || '';
  if (ad === 'AbortError' || ad === 'TimeoutError') return 'yanıt zamanında gelmedi'; if (ad === 'SyntaxError') return 'dosya biçimi bozuk'; if (ad === 'RangeError') return 'dosya eksik ya da bozuk';
  if (/fetch|network|load failed|connection/i.test(m)) return 'bağlantı kurulamadı'; if (/THREE\.|Invalid|Unexpected|Unsupported|DataView|decode/i.test(m)) return 'dosya eksik, bozuk ya da desteklenmeyen biçimde';
  return ad && ad !== 'Error' ? 'beklenmeyen bir sorun oluştu' : m || 'bilinmeyen sorun';
}

/** Kritik sönümlü yay: dt'den bağımsız, taşma yapmaz. */
export class Spring {
  constructor(x = 0, omega = 8) { this.x = x; this.v = 0; this.w = omega; }
  to(target, dt) { const w = this.w, f = 1 + 2 * dt * w, oo = w * w, hoo = dt * oo, det = 1 / (f + dt * hoo), x = (f * this.x + dt * this.v + dt * hoo * target) * det; this.v = (this.v + hoo * (target - this.x)) * det; this.x = x; return x; }
  set(x) { this.x = x; this.v = 0; return x; }
}

/**
 * Uzun işler üreteç (generator) olarak yazılır; kuyruk her karede yalnız `budget` ms çalışır, sürüş takılmaz.
 */
export class WorkQueue {
  constructor() { this.waiting = 0; this.jobs = []; this.budget = 4; this.errors = []; }
  /** @param {Generator} gen @param {number} prio küçük olan önce */
  add(gen, prio = 0) { return new Promise((ok, no) => this.put({ gen, prio, ok, no })); }
  put(j) { let i = this.jobs.length; while (i > 0 && this.jobs[i - 1].prio > j.prio) i--; this.jobs.splice(i, 0, j); }
  /** @param {number} ms süre bütçesi @param {number} bytes ekran kartına bir karede verilecek en çok veri: iş, yüklediği bayt sayısını yield eder */
  run(ms = this.budget, bytes = Infinity) {
    const t0 = performance.now(); let sent = 0;
    while (this.jobs.length && performance.now() - t0 < ms && sent < bytes) {
      const j = this.jobs[0];
      try { const r = j.gen.next(); if (r.done) { this.jobs.splice(this.jobs.indexOf(j), 1); j.ok(r.value); } else if (typeof r.value === 'number') sent += r.value; else if (r.value && r.value.then) { this.jobs.splice(this.jobs.indexOf(j), 1); this.waiting++; const go = () => { this.waiting--; this.put(j); }; r.value.then(go, go); } } // dosya bekleyen iş kenara alınır, sıra boşa dönmez
      catch (e) { this.jobs.splice(this.jobs.indexOf(j), 1); this.errors.push(String(e && e.stack || e).slice(0, 400)); console.error(e); j.no(e); }
    }
  }
  get size() { return this.jobs.length + this.waiting; }
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const fmt = (x, n = 1) => x.toFixed(n).replace('.', ',');
export const fmtKm = m => m >= 950 ? fmt(m / 1000, 1) + ' km' : Math.round(m / 10) * 10 + ' m';

/** Tek dosyalık, sıkıştırmasız .zip (sayfa yalnız belirli uzantıları kaydedebildiğinde). */
export async function zipOf(blob, name) {
  const d = new Uint8Array(await blob.arrayBuffer()), n = new TextEncoder().encode(name), T = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; T[i] = c >>> 0; } let c = ~0; for (let i = 0; i < d.length; i++) c = T[(c ^ d[i]) & 255] ^ c >>> 8; c = ~c >>> 0;
  const ortak = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, c, true); v.setUint32(o + 14, d.length, true); v.setUint32(o + 18, d.length, true); v.setUint16(o + 22, n.length, true); };
  const A = new DataView(new ArrayBuffer(30)), B = new DataView(new ArrayBuffer(46)), E = new DataView(new ArrayBuffer(22)); A.setUint32(0, 0x04034b50, true); ortak(A, 4); B.setUint32(0, 0x02014b50, true); B.setUint16(4, 20, true); ortak(B, 6); E.setUint32(0, 0x06054b50, true); E.setUint16(8, 1, true); E.setUint16(10, 1, true); E.setUint32(12, 46 + n.length, true); E.setUint32(16, 30 + n.length + d.length, true); return new Blob([A, n, d, B, n, E], { type: 'application/zip' });
}
/** Dosyayı kullanıcıya verir: claude.ai sayfasında izinli kaydetme, başka yerde olağan indirme. */
export async function saveFile(blob, name) {
  if (window.claude && window.claude.use) { const D = await window.claude.use('downloads'); if (!D) throw new Error('Bu görünümde dosya kaydedilemiyor. Oyunu dosyadan ya da kendi adresinden açın'); const glb = /\.glb$/.test(name); try { await D.save({ filename: glb ? name.replace(/glb$/, 'zip') : name, data: glb ? await zipOf(blob, name) : blob }); } catch (e) { if (e && e.code === 'declined') return false; throw new Error('Dosya kaydedilemedi' + (e && e.code === 'rate_limited' ? ', biraz sonra yeniden deneyin' : '')); } return true; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); return true;
}
