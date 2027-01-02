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
  run(ms = this.budget) {
    const t0 = performance.now();
    while (this.jobs.length && performance.now() - t0 < ms) {
      const j = this.jobs[0];
      try { const r = j.gen.next(); if (r.done) { this.jobs.splice(this.jobs.indexOf(j), 1); j.ok(r.value); } else if (r.value && r.value.then) { this.jobs.splice(this.jobs.indexOf(j), 1); this.waiting++; const go = () => { this.waiting--; this.put(j); }; r.value.then(go, go); } } // dosya bekleyen iş kenara alınır, sıra boşa dönmez
      catch (e) { this.jobs.splice(this.jobs.indexOf(j), 1); this.errors.push(String(e && e.stack || e).slice(0, 400)); console.error(e); j.no(e); }
    }
  }
  get size() { return this.jobs.length + this.waiting; }
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const fmt = (x, n = 1) => x.toFixed(n).replace('.', ',');
export const fmtKm = m => m >= 950 ? fmt(m / 1000, 1) + ' km' : Math.round(m / 10) * 10 + ' m';
