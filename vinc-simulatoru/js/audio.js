// Sentezlenmiş ses: elektrik motorları, dizel motor, hidrolik, rüzgar, uyarı sesleri, korna
export class Sound {
  constructor() { this.ctx = null; this.on = false; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    let C; try { C = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    this.ctx = C; const m = C.createGain(); m.gain.value = 0.6; m.connect(C.destination); this.master = m;
    const noiseBuf = C.createBuffer(1, C.sampleRate * 2, C.sampleRate); const d = noiseBuf.getChannelData(0);
    let b = 0; for (let i = 0; i < d.length; i++) { b = 0.98 * b + 0.02 * (Math.random() * 2 - 1); d[i] = b * 6; }
    const white = C.createBuffer(1, C.sampleRate, C.sampleRate); const w = white.getChannelData(0); for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
    this.white = white;
    const src = (buf) => { const s = C.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    const osc = (type, f) => { const o = C.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
    const gain = (v = 0) => { const g = C.createGain(); g.gain.value = v; return g; };
    const lp = (f, q = 0.7) => { const x = C.createBiquadFilter(); x.type = 'lowpass'; x.frequency.value = f; x.Q.value = q; return x; };
    // Rüzgar
    this.windG = gain(); const wf = C.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = 0.6; this.windF = wf;
    src(noiseBuf).connect(wf); wf.connect(this.windG); this.windG.connect(m);
    // Vinç elektrik motorları (frekans konvertörü vınlaması)
    this.motor = [];
    for (let i = 0; i < 3; i++) {
      const o = osc('sawtooth', 100), o2 = osc('sine', 200), f = lp(900, 2), g = gain();
      o.connect(f); o2.connect(f); f.connect(g); g.connect(m); this.motor.push({ o, o2, g, f });
    }
    // Dizel motor
    this.dz = { o1: osc('sawtooth', 40), o2: osc('square', 20), f: lp(400, 1.5), g: gain(), n: gain(0.25) };
    this.dz.o1.connect(this.dz.f); const sq = gain(0.4); this.dz.o2.connect(sq); sq.connect(this.dz.f);
    const dn = src(noiseBuf); const dnf = lp(250); dn.connect(dnf); dnf.connect(this.dz.n); this.dz.n.connect(this.dz.f);
    // Silindir ateşlemesi modülasyonu
    this.dz.am = gain(1); this.dz.f.connect(this.dz.am); this.dz.am.connect(this.dz.g); this.dz.g.connect(m);
    this.dz.lfo = osc('sine', 45); const lg = gain(0.35); this.dz.lfo.connect(lg); lg.connect(this.dz.am.gain);
    // Turbo ıslığı + hidrolik pompa vınlaması
    this.turbo = { o: osc('sine', 3200), g: gain() }; this.turbo.o.connect(this.turbo.g); this.turbo.g.connect(m);
    this.hyd = { o: osc('triangle', 700), g: gain() }; const hf = lp(1500); this.hyd.o.connect(hf); hf.connect(this.hyd.g); this.hyd.g.connect(m);
    // Uyarı bipi, korna
    this.beep = { o: osc('square', 2600), g: gain() }; this.beep.o.connect(this.beep.g); this.beep.g.connect(m);
    this.horn = { a: osc('sawtooth', 415), b: osc('sawtooth', 523), g: gain(), f: lp(2200) };
    this.horn.a.connect(this.horn.f); this.horn.b.connect(this.horn.f); this.horn.f.connect(this.horn.g); this.horn.g.connect(m);
    this.on = true;
  }
  set(p, v, t = 0.08) { if (this.ctx) p.setTargetAtTime(v, this.ctx.currentTime, t); }
  click(vol = 0.2, f = 1800) {
    if (!this.ctx) return; const C = this.ctx; const s = C.createBufferSource(); s.buffer = this.white;
    const bf = C.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = f; bf.Q.value = 2;
    const g = C.createGain(); g.gain.setValueAtTime(vol, C.currentTime); g.gain.exponentialRampToValueAtTime(0.001, C.currentTime + 0.08);
    s.connect(bf); bf.connect(g); g.connect(this.master); s.start(); s.stop(C.currentTime + 0.1);
  }
  thud(vol = 0.5) {
    if (!this.ctx) return; const C = this.ctx; const o = C.createOscillator(); o.frequency.setValueAtTime(90, C.currentTime); o.frequency.exponentialRampToValueAtTime(30, C.currentTime + 0.3);
    const g = C.createGain(); g.gain.setValueAtTime(vol, C.currentTime); g.gain.exponentialRampToValueAtTime(0.001, C.currentTime + 0.4);
    o.connect(g); g.connect(this.master); o.start(); o.stop(C.currentTime + 0.45);
  }
  update(s) {
    if (!this.on) return;
    this.set(this.master.gain, s.muted ? 0 : 0.6);
    // Rüzgar: yükseklik ve hız
    const wv = s.wind;
    this.set(this.windG.gain, Math.min(0.5, (wv * wv) / 900 * (s.inCab ? 0.6 : 1) * (0.4 + s.height / 60)));
    this.set(this.windF.frequency, 300 + wv * 40);
    // Vinç motorları
    s.crane.forEach((v, i) => {
      const mo = this.motor[i]; const a = Math.abs(v);
      this.set(mo.o.frequency, 60 + a * (i === 2 ? 520 : 380) + i * 20); this.set(mo.o2.frequency, 2 * (60 + a * 380) + 7);
      this.set(mo.g.gain, Math.min(0.08, a * 0.09) * s.craneVol);
    });
    // Dizel
    const rpm = s.rpm; const fire = rpm / 60 * 3;
    this.set(this.dz.o1.frequency, fire); this.set(this.dz.o2.frequency, fire / 2); this.set(this.dz.lfo.frequency, fire / 2);
    this.set(this.dz.f.frequency, 250 + s.exLoad * 700);
    this.set(this.dz.g.gain, (rpm > 100 ? 0.16 + s.exLoad * 0.18 : 0) * s.exVol);
    this.set(this.turbo.g.gain, Math.max(0, (rpm - 1300) / 900) * 0.012 * s.exVol); this.set(this.turbo.o.frequency, 2400 + rpm);
    this.set(this.hyd.g.gain, Math.min(0.05, s.exFlow * 0.03) * s.exVol); this.set(this.hyd.o.frequency, 500 + s.exFlow * 300 + s.exLoad * 300);
    // Uyarılar
    const t = this.ctx.currentTime;
    const beepOn = s.overload ? 1 : s.pre ? ((t * 3) % 1 < 0.5 ? 1 : 0) : s.reverse ? ((t * 2) % 1 < 0.5 ? 1 : 0) : 0;
    this.set(this.beep.g.gain, beepOn * 0.05, 0.01);
    this.set(this.horn.g.gain, s.horn ? 0.12 : 0, 0.02);
  }
}
