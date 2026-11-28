// The constellation: a heart of N stars. Lit star = card she has read. Tap/click a lit star to re-read it.
import { heartPoints, heartBounds } from './heart.js';
import { mulberry32 } from './layout.js';

export class ConstellationView {
  constructor({ root, canvas, tip, total, isRead, onPick, hintFor, emojiFor }) {
    this.emojiFor = emojiFor || (() => '★');
    this.root = root; this.canvas = canvas; this.tip = tip; this.N = total;
    this.isRead = isRead; this.onPick = onPick; this.hintFor = hintFor;
    this.ctx = canvas.getContext('2d');
    this.stars = heartPoints(total);
    this.bounds = heartBounds(this.stars);
    this.outline = this.stars.filter((s) => s.outline); // already in clockwise order
    const r = mulberry32(99);
    this.dust = Array.from({ length: 140 }, () => ({ x: r(), y: r(), s: 0.4 + r() * 1.2, p: r() * 6.28, f: 0.6 + r() * 1.8 }));
    this.hover = -1; this.last = 0; this.shoot = null; this.nextShoot = 2; this.visible = false;
    this.glow = this._makeGlow();
    this.t = 0; this.flash = 0;
    this.pos = []; // screen positions
    canvas.addEventListener('pointermove', (e) => this._move(e));
    canvas.addEventListener('pointerdown', (e) => { this._move(e); this._click(e); });
    canvas.addEventListener('pointerleave', () => { this.hover = -1; this.tip.classList.add('hidden'); });
    addEventListener('resize', () => this.visible && this.resize());
  }

  _makeGlow() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.18, 'rgba(255,236,190,.85)'); grd.addColorStop(0.45, 'rgba(255,170,210,.25)'); grd.addColorStop(1, 'rgba(255,150,200,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64); return c;
  }

  show(lastRead) { this.visible = true; this.root.classList.remove('hidden'); this.lastRead = lastRead || 0; this.resize(); this.flash = 1; }
  setLast(n) { this.lastRead = n; this.flash = 1; }
  hide() { this.visible = false; this.root.classList.add('hidden'); this.tip.classList.add('hidden'); }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    this.canvas.width = W * dpr; this.canvas.height = H * dpr; this.W = W; this.H = H; this.dpr = dpr;
    const b = this.bounds, top = Math.max(86, H * 0.16), bottom = 54, side = 24;
    const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
    const scale = Math.min((W - side * 2) / bw, (H - top - bottom) / bh);
    const cx = W / 2 - ((b.minX + b.maxX) / 2) * scale, cy = top + (H - top - bottom) / 2 + ((b.minY + b.maxY) / 2) * scale;
    this.pos = this.stars.map((s) => ({ x: cx + s.x * scale, y: cy - s.y * scale }));
    this.scale = scale;
  }

  _nearest(e, onlyLit) {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = -1, bd = (e.pointerType === 'touch' ? 26 : 16) ** 2;
    for (let i = 0; i < this.pos.length; i++) {
      if (onlyLit && !this.isRead(i + 1)) continue;
      const d = (this.pos[i].x - x) ** 2 + (this.pos[i].y - y) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return { i: best, x, y };
  }

  _move(e) {
    const { i } = this._nearest(e, false);
    this.hover = i;
    if (i < 0) { this.tip.classList.add('hidden'); return; }
    const lit = this.isRead(i + 1), hint = this.hintFor ? this.hintFor(i + 1) : '';
    this.tip.textContent = lit ? `${this.emojiFor(i + 1)} Reason #${i + 1} · tap to read it again` : `Reason #${i + 1} · tap to read it now (or find it ${hint})`;
    this.tip.style.left = this.pos[i].x + 'px'; this.tip.style.top = this.pos[i].y + 'px';
    this.tip.classList.remove('hidden');
  }

  _click(e) {
    const { i } = this._nearest(e, false);
    if (i >= 0) this.onPick(i + 1); // lit or not: she can always read it
  }

  update(dt) {
    if (!this.visible) return;
    this.t += dt; this.flash = Math.max(0, this.flash - dt * 0.6);
    this.nextShoot -= dt;
    if (!this.shoot && this.nextShoot <= 0) {
      this.shoot = { x: Math.random() * this.W * 0.7 + this.W * 0.1, y: Math.random() * this.H * 0.3, vx: 520 + Math.random() * 240, vy: 200 + Math.random() * 120, life: 0 };
      this.nextShoot = 3 + Math.random() * 5;
    }
    this._draw(dt);
  }

  _draw(dt) {
    const c = this.ctx, dpr = this.dpr, W = this.W, H = this.H, t = this.t;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    // dust
    for (const d of this.dust) {
      const a = 0.25 + 0.35 * Math.sin(t * d.f + d.p) ** 2;
      c.fillStyle = `rgba(220,232,255,${a})`; c.beginPath(); c.arc(d.x * W, d.y * H, d.s, 0, 6.283); c.fill();
    }
    // outline lines between lit neighbours
    const ol = this.outline;
    c.lineWidth = 1; c.strokeStyle = 'rgba(190,205,255,.11)'; c.beginPath(); // faint full outline so the heart always reads
    for (let k = 0; k < ol.length; k++) { const a = ol[k], b = ol[(k + 1) % ol.length], pa = this.pos[a.n - 1], pb = this.pos[b.n - 1]; c.moveTo(pa.x, pa.y); c.lineTo(pb.x, pb.y); }
    c.stroke();
    c.strokeStyle = 'rgba(255,200,230,.3)'; c.beginPath();
    for (let k = 0; k < ol.length; k++) {
      const a = ol[k], b = ol[(k + 1) % ol.length];
      if (this.isRead(a.n) && this.isRead(b.n)) { const pa = this.pos[a.n - 1], pb = this.pos[b.n - 1]; c.moveTo(pa.x, pa.y); c.lineTo(pb.x, pb.y); }
    }
    c.stroke();
    // stars
    const complete = this.stars.every((s) => this.isRead(s.n));
    const pulse = complete ? 1 + 0.12 * Math.sin(t * 2) : 1;
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.stars.length; i++) {
      const p = this.pos[i], n = i + 1, lit = this.isRead(n);
      if (!lit) {
        c.fillStyle = i === this.hover ? 'rgba(255,230,245,.95)' : 'rgba(175,195,245,.55)'; c.beginPath(); c.arc(p.x, p.y, i === this.hover ? 3.4 : 2.0, 0, 6.283); c.fill();
        if (i === this.hover) { c.strokeStyle = 'rgba(255,214,235,.7)'; c.lineWidth = 1.2; c.beginPath(); c.arc(p.x, p.y, 9, 0, 6.283); c.stroke(); }
        continue;
      }
      const tw = 0.75 + 0.25 * Math.sin(t * (1.4 + (n % 7) * 0.25) + n);
      const sz = (this.scale * 0.032 + 6) * tw * pulse * (n === this.lastRead ? 1.5 + 0.4 * Math.sin(t * 5) : 1) * (i === this.hover ? 1.5 : 1);
      c.globalAlpha = 0.9; c.drawImage(this.glow, p.x - sz, p.y - sz, sz * 2, sz * 2);
      c.globalAlpha = 1; c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x, p.y, 1.5 + tw * 0.9, 0, 6.283); c.fill();
      if (sz > 8) { // four-point sparkle
        c.strokeStyle = 'rgba(255,240,210,.55)'; c.lineWidth = 1; c.beginPath();
        c.moveTo(p.x - sz * 0.9, p.y); c.lineTo(p.x + sz * 0.9, p.y); c.moveTo(p.x, p.y - sz * 0.9); c.lineTo(p.x, p.y + sz * 0.9); c.stroke();
      }
    }
    c.globalAlpha = 1;
    // opening flash sweep
    if (this.flash > 0) { c.fillStyle = `rgba(255,220,240,${this.flash * 0.08})`; c.fillRect(0, 0, W, H); }
    // shooting star
    if (this.shoot) {
      const s = this.shoot; s.life += dt; s.x += s.vx * dt; s.y += s.vy * dt;
      const g = c.createLinearGradient(s.x, s.y, s.x - s.vx * 0.16, s.y - s.vy * 0.16);
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.strokeStyle = g; c.lineWidth = 2; c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - s.vx * 0.16, s.y - s.vy * 0.16); c.stroke();
      if (s.x > W + 50 || s.y > H + 50) this.shoot = null;
    }
    c.globalCompositeOperation = 'source-over';
  }
}
