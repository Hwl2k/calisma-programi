// Klavye (orantılı rampa), oyun kolu ve dokunmatik joystick girişi
const KEYS = {
  lx: [['KeyA'], ['KeyD']], ly: [['KeyS'], ['KeyW']],
  rx: [['ArrowLeft'], ['ArrowRight']], ry: [['ArrowDown'], ['ArrowUp']],
  rot: [['KeyZ'], ['KeyX']],
};

export class Input {
  constructor(el) {
    this.down = new Set(); this.pressed = new Set();
    this.kb = { lx: 0, ly: 0, rx: 0, ry: 0, rot: 0 };
    this.touch = { lx: 0, ly: 0, rx: 0, ry: 0 };
    this.out = { lx: 0, ly: 0, rx: 0, ry: 0, rot: 0, fine: false };
    this.mouse = { dx: 0, dy: 0, wheel: 0, drag: false };
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    // Fare: sürükleyerek bakış, tekerlek yakınlaştırma
    el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { this.mouse.drag = true; this.mx = e.clientX; this.my = e.clientY; } });
    addEventListener('pointerup', e => { if (e.pointerType === 'mouse') this.mouse.drag = false; });
    addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse' && this.mouse.drag) { this.mouse.dx += e.clientX - this.mx; this.mouse.dy += e.clientY - this.my; this.mx = e.clientX; this.my = e.clientY; }
    });
    el.addEventListener('wheel', e => { e.preventDefault(); this.mouse.wheel += Math.sign(e.deltaY); }, { passive: false });
    // Dokunmatik ekranda tek parmakla kamera
    this.camTouch = null;
    el.addEventListener('touchstart', e => { const t = e.changedTouches[0]; this.camTouch = { id: t.identifier, x: t.clientX, y: t.clientY }; }, { passive: true });
    el.addEventListener('touchmove', e => { for (const t of e.changedTouches) if (this.camTouch && t.identifier === this.camTouch.id) { this.mouse.dx += t.clientX - this.camTouch.x; this.mouse.dy += t.clientY - this.camTouch.y; this.camTouch.x = t.clientX; this.camTouch.y = t.clientY; } }, { passive: true });
    el.addEventListener('touchend', () => { this.camTouch = null; }, { passive: true });
    this.setupSticks();
  }
  setupSticks() {
    for (const [id, ax, ay] of [['stickL', 'lx', 'ly'], ['stickR', 'rx', 'ry']]) {
      const base = document.getElementById(id); if (!base) continue;
      const knob = base.querySelector('i');
      let pid = null;
      const set = (e) => {
        const r = base.getBoundingClientRect(); const R = r.width / 2;
        let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
        const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
        this.touch[ax] = Math.abs(x) < 0.12 ? 0 : x; this.touch[ay] = Math.abs(y) < 0.12 ? 0 : -y;
        knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`;
      };
      base.addEventListener('pointerdown', e => { pid = e.pointerId; base.setPointerCapture(pid); set(e); e.stopPropagation(); });
      base.addEventListener('pointermove', e => { if (e.pointerId === pid) set(e); });
      const end = e => { if (e.pointerId !== pid) return; pid = null; this.touch[ax] = 0; this.touch[ay] = 0; knob.style.transform = ''; };
      base.addEventListener('pointerup', end); base.addEventListener('pointercancel', end);
    }
    document.querySelectorAll('[data-key]').forEach(b => {
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.pressed.add(b.dataset.key); this.down.add(b.dataset.key); });
      const up = () => this.down.delete(b.dataset.key);
      b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up);
    });
  }
  was(code) { return this.pressed.has(code); }
  update(dt) {
    const fine = this.down.has('ShiftLeft') || this.down.has('ShiftRight') || this.down.has('Fine');
    // Klavye: joystick'i yumuşak rampayla sür (orantılı kumanda hissi)
    for (const a in KEYS) {
      const [neg, pos] = KEYS[a];
      const t = (pos.some(k => this.down.has(k)) ? 1 : 0) - (neg.some(k => this.down.has(k)) ? 1 : 0);
      const rate = t === 0 ? 5 : (Math.sign(t) !== Math.sign(this.kb[a]) && this.kb[a] !== 0 ? 6 : 1.6);
      this.kb[a] += Math.max(-rate * dt, Math.min(rate * dt, t - this.kb[a]));
    }
    // Oyun kolu
    let gp = null;
    try { gp = [...(navigator.getGamepads?.() || [])].find(g => g && g.connected); } catch (e) { gp = null; }
    const dz = v => Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88;
    const g = gp ? { lx: dz(gp.axes[0] || 0), ly: -dz(gp.axes[1] || 0), rx: dz(gp.axes[2] || 0), ry: -dz(gp.axes[3] || 0) } : { lx: 0, ly: 0, rx: 0, ry: 0 };
    if (gp) {
      this.gpPrev = this.gpPrev || [];
      const map = { 0: 'KeyB', 1: 'KeyM', 2: 'KeyH', 3: 'KeyC', 8: 'Tab', 9: 'KeyP' };
      gp.buttons.forEach((b, i) => { if (b.pressed && !this.gpPrev[i] && map[i]) this.pressed.add(map[i]); this.gpPrev[i] = b.pressed; });
      this.gpFine = gp.buttons[4]?.pressed || gp.buttons[5]?.pressed;
      this.gpRot = (gp.buttons[7]?.value || 0) - (gp.buttons[6]?.value || 0);
      this.gpHorn = gp.buttons[2]?.pressed;
    }
    const pick = (a) => { const v = [this.kb[a], g[a], this.touch[a]]; return v.reduce((m, x) => Math.abs(x) > Math.abs(m) ? x : m, 0); };
    const o = this.out;
    o.lx = pick('lx'); o.ly = pick('ly'); o.rx = pick('rx'); o.ry = pick('ry');
    o.rot = Math.abs(this.kb.rot) > Math.abs(this.gpRot || 0) ? this.kb.rot : (this.gpRot || 0);
    o.fine = fine || !!this.gpFine;
    o.horn = this.down.has('KeyH') || !!this.gpHorn;
    o.gamepad = !!gp;
    return o;
  }
  endFrame() { this.pressed.clear(); this.mouse.dx = 0; this.mouse.dy = 0; this.mouse.wheel = 0; }
}
