// Stunt Ride (the finale): Lawanya puts on her helmet, then rides her scooter (top speed 18 mph) down a winding stunt
// track: ramps, cone slaloms, flying rings. At the end Big Pengu is waiting. Nothing can go wrong: bumps only slow you.
import * as THREE from 'three';
import { MiniBase, damp, rand } from './base.js';
import { M, makeScooter, makeSign, buildHome } from '../landmarks.js';
import { makeHelmetMesh } from '../pengu.js';
import { mergeParts } from '../util3d.js';
import { mulberry32, smoothstep } from '../layout.js';

const TW = 4.8;                 // half-width of the track
const UNIT = 0.64;              // game units per second for each mph  (18 mph = 11.5 u/s)
const MAX_MPH = 18;
const LEN = 330;
const PSCALE = 0.78;            // Lawanya's size on the scooter (so her flippers meet the handlebar)
const BOX = new THREE.BoxGeometry(1, 1, 1); BOX.userData.shared = true;

// ramps span the WHOLE track, so there is no way around them
const RAMPS = [
  { z0: 40, len: 4, h: 1.3 }, { z0: 112, len: 5, h: 1.8 }, { z0: 176, len: 6, h: 2.4 }, { z0: 246, len: 7, h: 2.8 }, { z0: 296, len: 5, h: 1.7 },
];
const SLALOM = [[58, 6, 2.3], [130, 7, 2.5], [196, 7, 2.5]];                           // [start z, count, sideways offset]
const HOOPS = [{ z: 49, y: 2.1 }, { z: 122, y: 2.8 }, { z: 187, y: 3.5 }, { z: 257, y: 3.9 }, { z: 303, y: 2.8 }];

// the track winds left and right, but straightens out around every ramp
export const bendAmp = (z) => {
  let a = 1;
  for (const r of RAMPS) { const d = Math.max(r.z0 - 8 - z, z - (r.z0 + r.len + 8), 0); a = Math.min(a, smoothstep(0, 12, d)); }
  return Math.min(a, smoothstep(24, 48, z), 1 - smoothstep(LEN - 40, LEN - 14, z));
};
export const centre = (z) => bendAmp(z) * (4.6 * Math.sin(z / 29) + 2.2 * Math.sin(z / 12.5 + 1));
const heading = (z) => Math.atan((centre(z + 0.6) - centre(z - 0.6)) / 1.2);
export const groundHeight = (z) => { for (const r of RAMPS) if (z >= r.z0 && z <= r.z0 + r.len) return (r.h * (z - r.z0)) / r.len; return 0; };

function wedge(w, len, h) {
  const hw = w / 2, v = [[-hw, 0, 0], [hw, 0, 0], [-hw, 0, len], [hw, 0, len], [-hw, h, len], [hw, h, len]];
  const tris = [[0, 5, 1], [0, 4, 5], [2, 3, 5], [2, 5, 4], [0, 2, 4], [1, 5, 3], [0, 1, 3], [0, 3, 2]], pos = [];   // slope, back, both sides, underside
  tris.forEach((t) => t.forEach((i) => pos.push(...v[i])));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
// a ribbon that follows the winding centre line: x from off0 to off1 around the centre
function ribbon(z0, z1, step, off0, off1, y, mat) {
  const pos = [], idx = []; let rows = 0;
  for (let z = z0; z <= z1; z += step, rows++) { const c = centre(z); pos.push(c + off0, y, z, c + off1, y, z); }
  for (let r = 0; r < rows - 1; r++) { const i0 = r * 2; idx.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; return m;
}

export class Scooter extends MiniBase {
  constructor(env) {
    super(env, 10);
    const L = (this.L = LEN), scene = this.scene, rnd = mulberry32(18);
    // snow, the winding track and its neon edges
    const snow = new THREE.Mesh(new THREE.PlaneGeometry(600, L + 500), new THREE.MeshStandardMaterial({ color: 0xdde8ff, roughness: 0.95 })); snow.rotation.x = -Math.PI / 2; snow.position.set(0, -0.04, L / 2); snow.receiveShadow = true; scene.add(snow);
    scene.add(ribbon(-30, L + 90, 3, -TW, TW, 0, new THREE.MeshStandardMaterial({ color: 0x343b50, roughness: 0.8 })));
    const neon = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.1) });
    scene.add(ribbon(-30, L + 90, 3, -TW - 0.32, -TW - 0.06, 0.06, neon(0xff5fa8))); scene.add(ribbon(-30, L + 90, 3, TW + 0.06, TW + 0.32, 0.06, neon(0x35e6d0)));
    const stripes = []; for (let z = 6; z < L + 40; z += 8) stripes.push({ geo: BOX, color: z % 16 === 6 ? 0x6a74a0 : 0x535c82, pos: [centre(z), 0.014, z], rot: [0, heading(z), 0], scale: [TW * 2, 0.01, 0.3] });
    scene.add(new THREE.Mesh(mergeParts(stripes), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
    const deco = []; for (let z = 10; z < L + 60; z += 20) for (const s of [-1, 1]) { const x = centre(z) + s * (TW + 1.5); deco.push({ geo: BOX, color: 0x20242c, pos: [x, 1.7, z], scale: [0.14, 3.4, 0.14] }); deco.push({ geo: BOX, color: s > 0 ? 0x7ff3e4 : 0xff9cc9, pos: [x, 3.5, z], scale: [0.5, 0.3, 0.5] }); }
    scene.add(new THREE.Mesh(mergeParts(deco), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0x222233 })));
    for (let i = 0; i < 22; i++) for (const s of [-1, 1]) { const z = i * 21 + rnd() * 10, m = new THREE.Mesh(new THREE.ConeGeometry(rand(10, 20), rand(14, 40), 5), M.snowBlue); m.position.set(centre(z) + s * rand(30, 62), 6, z); scene.add(m); }

    // ramps (solid from every side)
    const rampMat = new THREE.MeshStandardMaterial({ color: 0xff8fb0, roughness: 0.5, emissive: 0x5a1f3a, side: THREE.DoubleSide });
    for (const r of RAMPS) { const m = new THREE.Mesh(wedge(TW * 2 + 0.6, r.len, r.h), rampMat); m.position.set(centre(r.z0 + r.len / 2), 0, r.z0); m.castShadow = true; scene.add(m); }
    // cones (the left-right slalom sections)
    const coneGeo = mergeParts([{ geo: new THREE.ConeGeometry(0.4, 1.0, 10), color: 0xff7a1a, pos: [0, 0.5, 0] }, { geo: new THREE.CylinderGeometry(0.22, 0.25, 0.14, 10), color: 0xffffff, pos: [0, 0.45, 0] }, { geo: BOX, color: 0x2a2f3a, pos: [0, 0.03, 0], scale: [0.9, 0.06, 0.9] }]);
    this.cones = [];
    for (const [z0, n, off] of SLALOM) for (let i = 0; i < n; i++) {
      const z = z0 + i * 5.2, o = i % 2 ? off : -off, m = new THREE.Mesh(coneGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); m.position.set(centre(z) + o, 0, z); m.castShadow = true; scene.add(m);
      this.cones.push({ mesh: m, off: o, z, hit: false, vx: 0, vy: 0, t: 0 });
    }
    // flying rings
    this.hoops = HOOPS.map((h, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.14, 10, 36), neon(i % 2 ? 0x35e6d0 : 0xff5fa8)); m.position.set(centre(h.z), h.y, h.z); m.rotation.y = heading(h.z); scene.add(m); return { mesh: m, z: h.z, y: h.y, got: false };
    });
    // finish arch and the igloo with Big Pengu waiting
    const fin = makeSign('PHINNISH ♥', 3.4); fin.position.set(0, 0, L); fin.rotation.y = Math.PI; scene.add(fin);
    this.home = buildHome(); this.home.group.position.set(0, 0, L + 36); this.home.group.rotation.y = Math.PI; scene.add(this.home.group);

    // the scooter, an under-glow so it stands out on the dark track, Lawanya, and a floating helmet
    this.scooter = makeScooter(); scene.add(this.scooter);
    this.glow = new THREE.Mesh(new THREE.CircleGeometry(1.25, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5fa8).multiplyScalar(1.6), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false })); this.glow.rotation.x = -Math.PI / 2; this.glow.visible = false; scene.add(this.glow);
    this.pengu.root.scale.setScalar(PSCALE); this.pengu.root.position.set(-1.9, 0, -0.3); this.pengu.root.rotation.y = 0.75;
    this.helmet = makeHelmetMesh(); this.helmet.scale.setScalar(1.7); this.helmet.position.set(-1.9, 2.9, -0.3); scene.add(this.helmet);
    this.phase = 'helmet'; this.t0 = 0; this.countT = 0; this.lastCount = '';
    this.mph = 0; this.speed = 0; this.rel = 0; this.z = 0; this.y = 0; this.vx = 0; this.vy = 0; this.air = false; this.spinning = false; this.spinT = 0; this.hitT = 0; this.prevSlope = 0;
    this.rings = 0; this.tricks = 0; this.shownMph = -1; this.shownHint = ''; this.faceCam = false;
    this.camera.position.set(3.6, 2.6, -6.6); this.camLook = new THREE.Vector3(-0.5, 1.3, 0);
    env.input.clearTaken();
    env.ui.miniCam(() => { this.faceCam = !this.faceCam; });
    env.ui.miniPrompt('Put on your helmet ⛑️', () => this.wear()); env.ui.miniHint('Safety first, penguin! Then we ride.');
  }

  wear() {
    if (this.phase !== 'helmet') return;
    this.phase = 'wear'; this.t0 = 0; this.env.ui.miniPrompt(null); this.env.audio.pop(); this.helmetFrom = this.helmet.position.clone();
  }
  mount() { // hop onto the scooter, hands on the handlebar
    this.scooter.add(this.pengu.root); this.pengu.root.position.set(0, 0.34, 0.0); this.pengu.root.scale.setScalar(PSCALE); this.pengu.root.rotation.set(0, 0, 0);
    this.phase = 'count'; this.countT = 0; this.lastCount = ''; this.faceCam = true; // see her face for the countdown
  }
  x() { return centre(this.z) + this.rel; }

  update(dt, t) {
    const input = this.env.input, ax = input.axis, ui = this.env.ui, jump = this.jumpPressed();
    if (this.phase === 'helmet') {
      this.helmet.position.y = 2.9 + Math.sin(t * 2.4) * 0.16; this.helmet.rotation.y = t * 1.3;
      this.pengu.update(dt, { moving: 0, waving: true, t });
      if (input.take('interact', 'a', 'jump', 'confirm')) this.wear();
      this.camera.position.lerp(new THREE.Vector3(3.6, 2.6, -6.6), damp(4, dt)); this.camLook.lerp(new THREE.Vector3(-0.5, 1.3, 0), damp(6, dt));
    } else if (this.phase === 'wear') {
      this.t0 += dt; const k = Math.min(1, this.t0 / 0.6), e = k * k * (3 - 2 * k), p = this.pengu.root.position, to = new THREE.Vector3(p.x, 1.27 * PSCALE, p.z + 0.03 * PSCALE);
      this.helmet.position.lerpVectors(this.helmetFrom, to, e); this.helmet.scale.setScalar(1.7 + (PSCALE - 1.7) * e); this.helmet.rotation.y *= 1 - e;
      this.pengu.update(dt, { moving: 0, waving: false, t });
      if (this.t0 >= 0.6 && this.helmet.visible) {
        this.helmet.visible = false; this.pengu.setHelmet(true); this.env.audio.chime(3); ui.miniHint('Looking good! ♥');
        this.bursts.burst(p.x, 1.3, p.z, { count: 40, speed: 3, up: 4, colors: [0x4fb7ff, 0xffffff, 0xff5fa8] });
      }
      if (this.t0 >= 1.3) this.mount();
    } else if (this.phase === 'count') {
      this.countT += dt; const n = Math.floor(this.countT), txt = n < 3 ? String(3 - n) : 'GO!';
      if (txt !== this.lastCount) { this.lastCount = txt; ui.miniCount(txt); this.env.audio.pop(); if (txt === 'GO!') { ui.miniHint('Hold W to go full speed: 18 mph!'); ui.speedo(0); } }
      this.pengu.update(dt, { moving: 0, t });
      if (this.countT >= 3.0) { this.phase = 'ride'; this.faceCam = false; setTimeout(() => ui.miniCount(''), 700); }
    } else { this.ride(dt, t, ax, jump); }

    // visuals shared by every phase
    const riding = this.phase === 'ride' || this.phase === 'finish' || this.phase === 'count';
    if (riding) {
      const gz = (d) => groundHeight(this.z + d);
      const slope = this.air ? -this.vy * 0.05 : -((gz(0.6) - gz(-0.6)) / 1.2) * 0.8;
      const yaw = heading(this.z) + (this.spinning ? (this.spinT / 0.7) * Math.PI * 2 : 0) - this.vx * 0.03;
      this.scooter.position.set(this.x(), this.y, this.z); this.scooter.rotation.set(Math.max(-0.7, Math.min(0.7, slope)), yaw, -this.vx * 0.035, 'YXZ');
      this.scooter.userData.wheels.forEach((w) => { w.rotation.x += (this.speed * dt) / 0.25; });
      const f = this.pengu.flips; f[0].rotation.x = f[1].rotation.x = -1.2; f[0].rotation.z = -0.45; f[1].rotation.z = 0.45;
      const shown = Math.round(this.mph); if (shown !== this.shownMph) { this.shownMph = shown; this.scooter.userData.setSpeed(shown); }
      this.glow.visible = true; this.glow.position.set(this.x(), groundHeight(this.z) + 0.05, this.z);
    } else this.scooter.position.set(0, 0, 0);
    this.home.tick(t, dt);
    this.focus.set(this.x(), this.y, this.z);
    if (riding) {
      if (this.faceCam) { // camera in front of her, looking back at her face
        const h = heading(this.z), px = this.x(), fy = this.y * 0.8;
        this.camera.position.lerp(new THREE.Vector3(px + Math.sin(h) * 5.0, fy + 1.9, this.z + Math.cos(h) * 5.0), damp(6, dt));
        this.camLook.lerp(new THREE.Vector3(px, fy + 1.1, this.z), damp(9, dt));
      } else {
        const cy = this.y * 0.6, cx = centre(this.z - 6.5) + this.rel * 0.5, lx = centre(this.z + 9) + this.rel * 0.5;
        this.camera.position.lerp(new THREE.Vector3(cx, cy + 3.0, this.z - 7.2), damp(5.5, dt));
        this.camLook.lerp(new THREE.Vector3(lx, cy + 1.2, this.z + 9), damp(7.5, dt));
      }
    }
    this.camera.lookAt(this.camLook);
    this.baseUpdate(dt, t);
  }

  ride(dt, t, ax, jump) {
    const ui = this.env.ui, finishing = this.phase === 'finish';
    this.hitT = Math.max(0, this.hitT - dt);
    if (this.phase === 'ride' && this.env.input.take('cam')) this.faceCam = !this.faceCam;
    const target = finishing ? 0 : (ax.y > 0.3 ? MAX_MPH : ax.y < -0.3 ? 6 : 12);
    this.mph += (target - this.mph) * damp(finishing ? 1.2 : 1.6, dt); this.mph = Math.min(MAX_MPH, Math.max(0, this.mph));
    this.speed = this.mph * UNIT * (this.hitT > 0 ? 0.55 : 1);
    ui.speedo(this.mph);
    this.vx += (-ax.x * 8 * (this.air ? 0.55 : 1) - this.vx) * damp(6.5, dt);
    this.rel = Math.max(-(TW - 0.8), Math.min(TW - 0.8, this.rel + this.vx * dt));
    if (jump && !finishing) {                                                        // hop, or a spin trick in the air
      if (!this.air) { this.air = true; this.vy = 4.4; this.env.audio.jump(); }
      else if (!this.spinning) { this.spinning = true; this.spinT = 0; this.env.audio.whoosh(); }
    }
    const nz = this.z + this.speed * dt;
    if (!this.air) {
      const g1 = groundHeight(nz);
      if (g1 < this.y - 0.2) { this.air = true; this.vy = Math.max(1.5, this.prevSlope * this.speed) + 2.6; } // off the end of a ramp: launch!
      else { this.prevSlope = (g1 - this.y) / Math.max(0.001, this.speed * dt); this.y = g1; }
    }
    if (this.air) {
      this.vy -= 13 * dt; this.y += this.vy * dt; if (this.spinning) this.spinT += dt;
      const g = groundHeight(nz);
      if (this.y <= g && this.vy < 0) {
        this.y = g; this.air = false; this.vy = 0; this.env.audio.step();
        if (this.spinning) { this.tricks++; this.bursts.burst(this.x(), g + 0.8, nz, { count: 36, speed: 4, up: 5, colors: [0xff5fa8, 0xffd54a, 0x35e6d0, 0xffffff] }); this.env.audio.chime(this.tricks); }
        this.spinning = false; this.spinT = 0;
      }
    }
    this.y = Math.max(this.y, groundHeight(nz));                                      // never below the surface (no clipping into a ramp)
    this.z = nz;
    for (const c of this.cones) {
      if (!c.hit && Math.abs(this.z - c.z) < 0.8 && Math.abs(this.rel - c.off) < 0.85 && this.y < 0.9) { c.hit = true; c.vx = (c.off - this.rel) * 5 + (Math.random() - 0.5) * 2; c.vy = 5; this.hitT = 0.5; this.bonk(); }
      if (c.hit) { c.t += dt; c.vy -= 16 * dt; const p = c.mesh.position; p.x += c.vx * dt; p.y = Math.max(0, p.y + c.vy * dt); p.z += 3 * dt; c.mesh.rotation.z += 8 * dt; if (c.t > 2) c.mesh.visible = false; }
    }
    for (const h of this.hoops) {
      if (!h.got && Math.abs(this.z - h.z) < 0.9 && Math.hypot(this.rel, this.y + 0.9 - h.y) < 2.0) {
        h.got = true; this.rings++; h.mesh.visible = false; this.env.audio.chime(this.rings + 2);
        this.bursts.burst(centre(h.z), h.y, h.z, { count: 50, speed: 5, up: 3, colors: [0xff5fa8, 0x35e6d0, 0xffd54a, 0xffffff] });
      }
      if (!h.got) h.mesh.rotation.z += dt * 0.8;
    }
    const hint = this.phase === 'ride' && this.mph > 0 ? `Rings ${this.rings}/${this.hoops.length}  ·  Tricks ${this.tricks}  ·  Space in the air = trick!` : '';
    if (hint && hint !== this.shownHint) { this.shownHint = hint; ui.miniHint(hint); }
    this.setProgress(this.z / this.L);
    if (this.phase === 'ride' && this.z >= this.L) { this.phase = 'finish'; this.faceCam = true; ui.miniHint('You made it! Big Pengu is waiting ♥'); this.env.audio.win(); }
    if (finishing && !this.done && (this.speed < 0.5 || this.z > this.L + 15)) this.complete();
  }
}
