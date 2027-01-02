// Çizim motoru: WebGL2, kayan başlangıç noktası, ACES ton eşleme, jsm son işleme (bloom), kalite basamakları ve kare hızı bekçisi.
import { THREE, EffectComposer, RenderPass, UnrealBloomPass, OutputPass, WebGL } from './jsmRegistry.js';
import { quality, settings, auto, autoLower, autoProven } from '../config/settings.js';
import { U } from './materials.js';
import { clamp } from './util.js';

export class Engine {
  constructor(canvas) {
    if (!WebGL.isWebGL2Available()) throw new Error('Bu tarayıcıda WebGL2 yok. Safari 15 ya da daha yeni bir tarayıcı gerekli.');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false }); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.setClearColor('#9fb4c8');
    this.scene = new THREE.Scene(); this.root = new THREE.Group(); this.root.name = 'dünya'; this.scene.add(this.root); this.camera = new THREE.PerspectiveCamera(66, 1, .08, 42000); this.root.add(this.camera); this.origin = new THREE.Vector3(); this.q = quality(); this.fps = 60; this.ft = []; this.low = 0; this.onDowngrade = null; this.postOn = false; this.lost = false; this.scale = 1; this.calm = 0; this.mute = 0; this.trial = 0;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => location.reload()); this.applyQuality(); addEventListener('resize', () => this.resize());
  }
  /** Bütün dünya koordinatları ENU metresidir; kök grup kameraya göre kaydırılır, GPU'da küçük sayılar kalır. */
  recenter(p) { if (Math.abs(p.x - this.origin.x) < 800 && Math.abs(p.z - this.origin.z) < 800) return; this.origin.set(Math.round(p.x / 100) * 100, 0, Math.round(p.z / 100) * 100); this.root.position.set(-this.origin.x, 0, -this.origin.z); this.root.updateMatrixWorld(true); }
  applyQuality() { const q = this.q = quality(); this.renderer.shadowMap.enabled = q.shadow > 0; this.disposePost(); this.resize(); this.scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); return q; }
  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), q = this.q; let d = Math.min(devicePixelRatio || 1, q.dpr, 2); d = Math.min(d, Math.sqrt(q.px / (w * h))) * this.scale; this.dpr = Math.max(.5, d); this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h, false); this.w = w; this.h = h; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (this.composer) { this.composer.setPixelRatio(this.dpr); this.composer.setSize(w, h); }
  }
  makePost() { const q = this.q, t = new THREE.WebGLRenderTarget(this.w * this.dpr, this.h * this.dpr, { type: THREE.HalfFloatType, samples: q.msaa }); const c = this.composer = new EffectComposer(this.renderer, t); c.setPixelRatio(this.dpr); c.setSize(this.w, this.h); c.addPass(this.rp = new RenderPass(this.scene, this.camera)); c.addPass(this.bloom = new UnrealBloomPass(new THREE.Vector2(this.w / 2, this.h / 2), .32, .55, 1.15)); c.addPass(this.out = new OutputPass()); this.postOn = true; }
  disposePost() { if (!this.composer) { this.postOn = false; return; } for (const p of this.composer.passes) p.dispose && p.dispose(); this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose(); this.composer = null; this.postOn = false; }
  /** dark: 0 dışarısı, 1 tünel. Bloom tünelde LED ve farlar için güçlenir. */
  render(dt, dark = 0) {
    const r = this.renderer; if (this.lost) return; r.info.reset(); U.time.value = (U.time.value + dt) % 3600; if (this.q.bloom && !this.composer) { try { this.makePost(); } catch (e) { this.q = { ...this.q, bloom: false }; console.warn('Son işleme kapatıldı:', e.message); } }
    if (this.composer && this.q.bloom) { const n = Math.max(dark, U.night.value); this.bloom.strength = .05 + .2 * n; this.bloom.threshold = 7.6 - 6 * n; /* gündüz göğü en çok 7'dir: parlama yalnız gerçek parıltıda, şehrin üstünde beyaz perde yapmaz */ this.composer.render(dt); } else r.render(this.scene, this.camera); this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles, geos: r.info.memory.geometries, tex: r.info.memory.textures };
  }
  canvasW() { return this.renderer.domElement.width; } canvasH() { return this.renderer.domElement.height; }
  /**
   * Kare hızı bekçisi: hedef 60. Ortalama 54'ün altında kalırsa önce çözünürlük %8'lik adımlarla iner, sonra parlama kapanır, en son kalite basamağı düşer.
   * Uzun süre rahat giderse çözünürlük geri çıkar; yeniden takılırsa o sınır akılda tutulur. Ekranın kendisi 30'a kilitliyse (Düşük Güç Modu) görüntü boşuna bozulmaz.
   */
  watch(dt) {
    if (this.mute > 0) { this.mute -= dt; this.ft.length = 0; this.low = this.calm = 0; return; } // basamak yeni değişti: geçiş takılması sayılmaz
    const f = this.ft; f.push(dt); if (f.length > 40) f.shift(); let a = 0; for (const v of f) a += v; a /= f.length; this.fps = 1 / Math.max(a, 1e-3); if (f.length < 40 || document.hidden) return; const H = this.hold = this.hold || { top: 1, good: 0, base: 0, tries: 0, target: 60 };
    this.calm = this.fps > 57.9 && this.scale === 1 && H.top === 1 && this.q.bloom === quality().bloom ? this.calm + dt : 0; if (auto.trial && (this.trial += dt) > 45) autoProven();
    if (this.fps < H.target * .9) { this.low += dt; H.good = 0; } else { this.low = Math.max(0, this.low - dt * 2); H.good += dt; }
    if (H.good > 9 && this.scale < H.top - .001 && this.fps > H.target * .965) { H.good = 0; H.up = this.scale; this.setScale(this.scale + .08); return; }
    if (this.low < 1.3) return; this.low = 0; f.length = 0; if (auto.trial && settings.quality === 'oto') return this.down(); if (H.up) { H.top = H.up; H.up = 0; this.setScale(H.top); return; }
    // üç adımda hiçbir kazanç yok ve hız 30'a yapışık: sınır ekranda, çizimde değil
    if (H.tries === 0) H.base = this.fps; if (H.target === 60 && ++H.tries >= 3 && this.fps > 27.5 && this.fps < 31.5 && Math.abs(this.fps - H.base) < 1.2) { H.target = 30; H.tries = 0; H.top = 1; this.setScale(1); this.note = 'Ekran 30 kare/sn ile sınırlı. Telefonda Düşük Güç Modu açık olabilir.'; return; }
    if (this.scale > .66) this.setScale(this.scale - .08); else if (this.q.bloom) { this.q = { ...this.q, bloom: false }; this.disposePost(); this.note = 'Parlama kapatıldı (60 kare için)'; } else if (settings.quality === 'oto' && auto.level !== 'dusuk') this.down();
  }
  down() { autoLower(); this.scale = 1; this.hold = null; this.mute = 3; if (this.onDowngrade) this.onDowngrade(); this.note = 'Kalite ' + quality().name + ' yapıldı (60 kare için)'; }
  /** 25 saniyedir tam çözünürlükte 60 kare: bir üst kalite denenebilir. */
  roomy() { return this.calm > 25 && settings.quality === 'oto' && !auto.trial; }
  setScale(v) { this.scale = clamp(v, .6, 1); this.resize(); }
}
