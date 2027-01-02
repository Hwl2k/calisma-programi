// Çizim motoru: WebGL2, kayan başlangıç noktası, ACES ton eşleme, jsm son işleme (bloom), kalite basamakları ve kare hızı bekçisi.
import { THREE, EffectComposer, RenderPass, UnrealBloomPass, OutputPass, WebGL } from './jsmRegistry.js';
import { quality, settings, auto } from '../config/settings.js';
import { U } from './materials.js';
import { clamp } from './util.js';

export class Engine {
  constructor(canvas) {
    if (!WebGL.isWebGL2Available()) throw new Error('Bu tarayıcıda WebGL2 yok. Safari 15 ya da daha yeni bir tarayıcı gerekli.');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false }); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.setClearColor('#9fb4c8');
    this.scene = new THREE.Scene(); this.root = new THREE.Group(); this.root.name = 'dünya'; this.scene.add(this.root); this.camera = new THREE.PerspectiveCamera(66, 1, .08, 42000); this.root.add(this.camera); this.origin = new THREE.Vector3(); this.q = quality(); this.fps = 60; this.ft = []; this.low = 0; this.onDowngrade = null; this.postOn = false; this.lost = false; this.scale = 1;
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
    if (this.composer && this.q.bloom) { const n = Math.max(dark, U.night.value); this.bloom.strength = .05 + .2 * n; this.bloom.threshold = 5 - 3.4 * n; this.composer.render(dt); } else r.render(this.scene, this.camera); this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles, geos: r.info.memory.geometries, tex: r.info.memory.textures };
  }
  canvasW() { return this.renderer.domElement.width; } canvasH() { return this.renderer.domElement.height; }
  /** Kare hızı bekçisi: önce çözünürlük, sonra son işleme, sonra kalite basamağı iner. */
  watch(dt) {
    const f = this.ft; f.push(dt); if (f.length > 50) f.shift(); const a = f.reduce((s, v) => s + v, 0) / f.length; this.fps = 1 / Math.max(a, 1e-3); if (f.length < 50 || document.hidden) return; if (this.fps < 25) this.low += dt; else this.low = Math.max(0, this.low - dt * 2); if (this.low < 3.5) return; this.low = 0; f.length = 0;
    if (this.scale > .72) { this.scale = clamp(this.scale - .14, .7, 1); this.resize(); this.note = 'Çözünürlük %' + Math.round(this.scale * 100); } else if (this.q.bloom) { this.q = { ...this.q, bloom: false }; this.disposePost(); this.note = 'Son işleme kapatıldı (düşük kare hızı)'; } else if (settings.quality === 'oto' && auto.level !== 'dusuk') { auto.level = auto.level === 'yuksek' ? 'orta' : 'dusuk'; this.scale = 1; this.note = 'Kalite ' + auto.level + ' yapıldı'; if (this.onDowngrade) this.onDowngrade(); }
  }
}
