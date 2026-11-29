// Keyboard + touch input. Emits one-shot actions and exposes continuous axis/run state.
export class Input {
  constructor() {
    this.keys = new Set();
    this.joy = { x: 0, y: 0 };
    this.runToggle = false;
    this.aHeld = false;
    this.enabled = true;
    this.listeners = {};
    this._taken = {};
    this.isTouch = false;
    this._bindKeys();
    this._bindTouch();
    if (matchMedia('(pointer: coarse)').matches) this._setTouch(true);
  }

  on(name, fn) { (this.listeners[name] ||= []).push(fn); return this; }
  emit(name) { if (!this.enabled && name !== 'menu' && name !== 'mute') return; this._taken[name] = (this._taken[name] || 0) + 1; (this.listeners[name] || []).forEach((f) => f()); }
  // true once per key press / button tap (for "press Enter to ..." prompts inside the mini-games)
  take(...names) { if (names.some((n) => this._taken[n] > 0)) { this._taken = {}; return true; } return false; }
  clearTaken() { this._taken = {}; }

  clear() { this.keys.clear(); this.joy.x = this.joy.y = 0; this.aHeld = false; this._joyReset && this._joyReset(); }

  get axis() {
    if (!this.enabled) return { x: 0, y: 0 };
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    x += this.joy.x; y += this.joy.y;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    return { x, y };
  }
  get run() { return this.enabled && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.runToggle); }
  get jumpHeld() { return this.enabled && (this.keys.has('Space') || this.aHeld); }

  _setTouch(v) {
    this.isTouch = v; document.body.classList.toggle('touch', v);
    document.getElementById('touch')?.classList.toggle('hidden', !v);
  }

  _bindKeys() {
    const block = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
    addEventListener('keydown', (e) => {
      if (/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return;
      if (block.has(e.code)) e.preventDefault();
      if (e.repeat) { if (!['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) return; }
      this.keys.add(e.code);
      switch (e.code) {
        case 'Space': this.emit('jump'); this.emit('confirm'); break;
        case 'Enter': case 'KeyE': this.emit('interact'); this.emit('confirm'); break;
        case 'KeyU': this.emit('stars'); break;
        case 'Escape': this.emit('menu'); break;
        case 'KeyM': this.emit('mute'); break;
        case 'KeyC': this.emit('cam'); break;
        case 'Digit1': this.emit('k1'); break; case 'Digit2': this.emit('k2'); break; case 'Digit3': this.emit('k3'); break;
        case 'KeyP': this.emit('menu'); break;
        default: break;
      }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); });
  }

  _bindTouch() {
    const zone = document.getElementById('joyZone'), joy = document.getElementById('joy'), knob = document.getElementById('joyKnob');
    const R = 52; let pid = null, ox = 0, oy = 0;
    const home = () => { joy.style.left = ''; joy.style.bottom = ''; knob.style.transform = ''; };
    this._joyReset = () => { pid = null; this.joy.x = this.joy.y = 0; home(); };
    zone.addEventListener('pointerdown', (e) => {
      this._setTouch(true);
      if (pid !== null) return;
      pid = e.pointerId; zone.setPointerCapture(pid);
      const r = zone.getBoundingClientRect();
      ox = e.clientX; oy = e.clientY;
      joy.style.left = Math.max(10, ox - r.left - 62) + 'px';
      joy.style.bottom = Math.max(10, r.bottom - oy - 62) + 'px';
      e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      let dx = e.clientX - ox, dy = e.clientY - oy; const m = Math.hypot(dx, dy);
      if (m > R) { dx = dx / m * R; dy = dy / m * R; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const nx = dx / R, ny = -dy / R, mag = Math.hypot(nx, ny);
      if (mag < 0.14) { this.joy.x = this.joy.y = 0; } else { this.joy.x = nx; this.joy.y = ny; }
    });
    const end = (e) => { if (e.pointerId === pid) this._joyReset(); };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);

    const btn = (id, down, up) => {
      const el = document.getElementById(id); if (!el) return;
      el.addEventListener('pointerdown', (e) => { this._setTouch(true); e.preventDefault(); el.setPointerCapture(e.pointerId); down && down(el); });
      const u = () => up && up(el); el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u);
    };
    btn('tbA', () => { this.aHeld = true; this.emit('a'); }, () => { this.aHeld = false; });
    btn('tbStars', () => this.emit('stars'));
    btn('tbRun', (el) => { this.runToggle = !this.runToggle; el.classList.toggle('on', this.runToggle); });
    addEventListener('touchstart', () => this._setTouch(true), { passive: true, once: true });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }
}
