// Bus 54 (Pittsburgh edition): Lawanya boards the 54, then drives it to the Office stop, steering around the hurdles.
// Wide lanes, plenty of room between rows, and a bump only knocks the hurdle flying: nothing is ever "game over".
import * as THREE from 'three';
import { MiniBase, damp, rand } from './base.js';
import { M, makeBus, makeSign } from '../landmarks.js';
import { mergeParts, canvasTex } from '../util3d.js';
import { mulberry32 } from '../layout.js';

const LANES = [-5.6, 0, 5.6];        // wide lanes
const BUS_SCALE = 0.85;
const BOX = new THREE.BoxGeometry(1, 1, 1); BOX.userData.shared = true;

// an athletics hurdle: two posts and a striped red/white bar, 3 units wide
const HURDLE_GEO = (() => {
  const parts = [{ geo: BOX, color: 0xe8e8ee, pos: [-1.45, 0.55, 0], scale: [0.14, 1.1, 0.14] }, { geo: BOX, color: 0xe8e8ee, pos: [1.45, 0.55, 0], scale: [0.14, 1.1, 0.14] }];
  for (let i = 0; i < 6; i++) parts.push({ geo: BOX, color: i % 2 ? 0xffffff : 0xe8383d, pos: [-1.25 + i * 0.5, 1.0, 0], scale: [0.5, 0.3, 0.12] });
  parts.push({ geo: BOX, color: 0xe8383d, pos: [0, 0.55, 0], scale: [3.0, 0.1, 0.1] });
  const g = mergeParts(parts); g.userData.shared = true; return g;
})();
const HURDLE_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true }); HURDLE_MAT.userData.shared = true;

export class Bus extends MiniBase {
  constructor(env) {
    super(env, 1);
    const L = (this.L = 330), rnd = mulberry32(54), scene = this.scene;
    const road = (w, color, y, rough = 0.9) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, L + 420), new THREE.MeshStandardMaterial({ color, roughness: rough })); m.rotation.x = -Math.PI / 2; m.position.set(0, y, L / 2); m.receiveShadow = true; scene.add(m); };
    road(560, 0xf1f6ff, -0.03, 0.95); road(17.6, 0x3a3f4d, 0.01);
    const trim = [];
    for (const s of [-1, 1]) trim.push({ geo: BOX, color: 0xcfd6e4, pos: [s * 9.0, 0.14, L / 2], scale: [0.5, 0.28, L + 420] });
    for (let z = -80; z < L + 160; z += 7) for (const x of [-2.8, 2.8]) trim.push({ geo: BOX, color: 0xf4f6fb, pos: [x, 0.03, z], scale: [0.16, 0.02, 3.2] });
    scene.add(new THREE.Mesh(mergeParts(trim), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
    // city: lit-window buildings on both sides, street lamps
    const pastel = [0xf2b8c6, 0xb8d8f2, 0xf2e2b0, 0xc9e8c4, 0xd9c8f2, 0xf6c9a8], b = [];
    for (let i = 0; i < 28; i++) for (const s of [-1, 1]) {
      const w = rand(8, 13), d = rand(8, 11), h = rand(9, 28), z = -40 + i * 15.5 + rnd() * 3, x = s * (16.5 + w / 2 + rnd() * 5);
      b.push({ geo: BOX, color: pastel[(i + (s > 0 ? 3 : 0)) % pastel.length], pos: [x, h / 2, z], scale: [w, h, d] });
      const rows = Math.floor(h / 3.4), cols = Math.floor(d / 2.8);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) b.push({ geo: BOX, color: rnd() < 0.35 ? 0xffe6a0 : 0x8fb6dc, pos: [x - s * (w / 2 + 0.03), 2.2 + r * 3.2, z - d / 2 + 1.5 + c * 2.8], scale: [0.08, 1.4, 1.5] });
    }
    for (let z = -20; z < L + 80; z += 26) for (const s of [-1, 1]) { b.push({ geo: BOX, color: 0x2a2f3a, pos: [s * 9.8, 2.4, z], scale: [0.16, 4.8, 0.16] }); b.push({ geo: BOX, color: 0xfff1b8, pos: [s * 9.2, 4.9, z], scale: [1.2, 0.18, 0.4] }); }
    scene.add(new THREE.Mesh(mergeParts(b), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));

    // Pittsburgh: a gold ("Aztec gold") arch bridge to drive under
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe9a90f, roughness: 0.45, metalness: 0.25 });
    for (const z of [150, 158]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(11.5, 0.6, 8, 44, Math.PI), goldMat); arch.position.set(0, 0, z); arch.castShadow = true; scene.add(arch);
      const hang = []; for (let x = -10; x <= 10; x += 2.5) { const h = Math.sqrt(Math.max(0, 11.5 * 11.5 - x * x)); hang.push({ geo: BOX, color: 0xe9a90f, pos: [x, h / 2, z], scale: [0.14, h, 0.14] }); }
      scene.add(new THREE.Mesh(mergeParts(hang), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 })));
    }
    for (const x of [-8, -4, 0, 4, 8]) { const h = Math.sqrt(11.5 * 11.5 - x * x), beam = new THREE.Mesh(BOX, goldMat); beam.scale.set(0.3, 0.3, 8); beam.position.set(x, h, 154); scene.add(beam); }
    const sgn = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.3), new THREE.MeshBasicMaterial({ map: canvasTex(512, 104, (c, w, h) => { c.fillStyle = '#14161c'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffc72c'; c.font = '700 58px "Caveat", cursive'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PITTSBURGH ♥', w / 2, h / 2 + 3); }) }));
    sgn.position.set(0, 12.9, 149.6); sgn.rotation.y = Math.PI; scene.add(sgn);

    // bus stop (start) + the Office (finish)
    const mkStop = (x, z, label) => { const p = makeSign(label, 1.2); p.position.set(x, 0.2, z); p.rotation.y = Math.PI / 2 + 0.2; scene.add(p); };
    mkStop(-10.8, 8, 'Bus 54\nstop ♥'); mkStop(-10.8, L + 4, 'Office\nstop ♥');
    const office = new THREE.Mesh(BOX, new THREE.MeshStandardMaterial({ color: 0xcfd9ee, roughness: 0.6 })); office.scale.set(18, 30, 14); office.position.set(16, 15, L + 16); scene.add(office);
    const sgn2 = makeSign('OFFICE', 2.6); sgn2.position.set(14, 14, L + 8.6); sgn2.rotation.y = Math.PI; sgn2.scale.setScalar(2.2); scene.add(sgn2);

    // hurdles: 24 units apart; some rows block one lane, some two
    this.hurdles = []; let prev = 1;
    for (let i = 0; i < 10; i++) {
      let open = Math.floor(rnd() * 3); if (open === prev) open = (open + 1 + Math.floor(rnd() * 2)) % 3; prev = open;
      const blockTwo = i % 2 === 1, blocked = [0, 1, 2].filter((li) => li !== open); if (!blockTwo) blocked.splice(rnd() < 0.5 ? 0 : 1, 1);
      for (const li of blocked) {
        const m = new THREE.Mesh(HURDLE_GEO, HURDLE_MAT); m.position.set(LANES[li], 0, 78 + i * 24); m.castShadow = true; scene.add(m);
        this.hurdles.push({ mesh: m, x: LANES[li], z: m.position.z, hit: false, vx: 0, vy: 0, vz: 0, t: 0 });
      }
    }

    // the bus, parked at the stop; Lawanya waits on the pavement
    this.bus = makeBus(); this.bus.scale.setScalar(BUS_SCALE); this.bus.position.set(-5.6, 0.02, 0); scene.add(this.bus);
    this.pengu.root.scale.setScalar(0.6); this.pengu.root.position.set(-11.4, 0, 3.2); this.pengu.root.rotation.y = 1.3;
    this.phase = 'board'; this.t0 = 0; this.countT = 0; this.lastCount = '';
    this.x = -5.6; this.z = 0; this.speed = 0; this.vx = 0; this.hitT = 0; this.sh = 0;
    this.camera.position.set(2.5, 3.6, -10.5); this.camLook = new THREE.Vector3(-7, 1.8, 3);
    env.input.clearTaken();
    env.ui.miniPrompt('Get on bus 54 🚌', () => this.board()); env.ui.miniHint('Your bus is here! Hop on and take it to the Office.');
  }

  board() {
    if (this.phase !== 'board') return;
    this.phase = 'boarding'; this.t0 = 0; this.env.ui.miniPrompt(null); this.env.audio.pop();
    this.bus.updateMatrixWorld(true); this.seatW = this.bus.localToWorld(this.bus.userData.seat.clone()); this.fromW = this.pengu.root.position.clone();
  }

  update(dt, t) {
    const input = this.env.input, ui = this.env.ui, ax = input.axis;
    if (this.phase === 'board') {
      this.pengu.update(dt, { moving: 0, waving: true, t });
      if (input.take('interact', 'a', 'jump', 'confirm')) this.board();
    } else if (this.phase === 'boarding') {
      this.t0 += dt; const k = Math.min(1, this.t0 / 1.1), e = k * k * (3 - 2 * k), p = this.pengu.root.position;
      p.lerpVectors(this.fromW, this.seatW, e); p.y += Math.sin(Math.PI * k) * 2.3; this.pengu.root.rotation.y = 1.3 * (1 - e);
      this.pengu.update(dt, { moving: 1, airborne: k < 1, t });
      if (k >= 1) { // she's in the driver's seat
        this.bus.add(this.pengu.root); this.pengu.root.position.copy(this.bus.userData.seat); this.pengu.root.scale.setScalar(0.6 / BUS_SCALE); this.pengu.root.rotation.set(0, 0, 0);
        this.phase = 'count'; this.countT = 0; this.lastCount = ''; this.env.audio.chime(2); ui.miniHint('Next stop: the Office. Steer around the hurdles!');
      }
    } else if (this.phase === 'count') {
      this.countT += dt; const n = Math.floor(this.countT), txt = n < 3 ? String(3 - n) : 'GO!';
      if (txt !== this.lastCount) { this.lastCount = txt; ui.miniCount(txt); this.env.audio.pop(); }
      this.pengu.update(dt, { moving: 0, t });
      if (this.countT >= 3) { this.phase = 'ride'; setTimeout(() => ui.miniCount(''), 700); }
    } else this.drive(dt, t, ax);

    const driving = this.phase === 'ride' || this.phase === 'count' || this.phase === 'boarding' && this.pengu.root.parent === this.bus;
    this.bus.position.set(this.x, 0.02 + Math.sin(t * 22) * 0.012 * Math.min(1, this.speed / 8), this.z); this.bus.rotation.set(0, -this.vx * 0.018, this.sh);
    this.bus.userData.wheels.forEach((w) => { w.rotation.x += (this.speed * dt) / 0.5; });
    this.bus.userData.steer.rotation.z = -this.vx * 0.1;
    if (this.pengu.root.parent === this.bus) { const f = this.pengu.flips; f[0].rotation.x = f[1].rotation.x = -1.15; }
    for (const h of this.hurdles) if (h.hit) {
      h.t += dt; h.vy -= 20 * dt; const p = h.mesh.position; p.x += h.vx * dt; p.y = Math.max(0, p.y + h.vy * dt); p.z += h.vz * dt; h.mesh.rotation.x += 6 * dt; h.mesh.rotation.z += h.vx * dt;
      if (h.t > 2.5) h.mesh.visible = false;
    }
    this.focus.set(this.x, 0, this.z);
    if (this.phase === 'board' || this.phase === 'boarding') {
      this.camera.position.lerp(new THREE.Vector3(2.5, 3.6, -10.5), damp(4, dt)); this.camLook.lerp(new THREE.Vector3(-7, 1.8, 3), damp(6, dt));
    } else {
      this.camera.position.lerp(new THREE.Vector3(this.x * 0.55, 5.4, this.z - 12), damp(4.5, dt)); this.camLook.lerp(new THREE.Vector3(this.x * 0.45, 2.0, this.z + 12), damp(7, dt));
    }
    this.camera.lookAt(this.camLook);
    this.baseUpdate(dt, t);
  }

  drive(dt, t, ax) {
    this.hitT = Math.max(0, this.hitT - dt);
    if (!this.done) {
      let target = 11 + (ax.y > 0.3 ? 4 : 0) - (ax.y < -0.3 ? 5 : 0); if (this.hitT > 0) target *= 0.4;
      this.speed += (target - this.speed) * damp(2.6, dt);
      this.vx += (-ax.x * 10.5 - this.vx) * damp(7, dt);
      this.x = Math.max(-6.6, Math.min(6.6, this.x + this.vx * dt)); this.z += this.speed * dt;
      for (const h of this.hurdles) {
        if (h.hit) continue;
        if (Math.abs(this.z - h.z) < 3.3 && Math.abs(this.x - h.x) < 2.7) {          // generous: the bus is narrow compared with a lane
          h.hit = true; h.vx = (Math.random() - 0.5) * 6 + (h.x - this.x) * 1.4; h.vy = 7 + Math.random() * 3; h.vz = 6; this.hitT = 0.8; this.bonk();
          this.bursts.burst(h.x, 1, this.z + 3.2, { count: 20, speed: 4, up: 4, colors: [0xffffff, 0xe8383d, 0xffd54a] });
        }
      }
      this.setProgress(this.z / (this.L - 6)); if (this.z >= this.L - 6) this.complete();
    } else { this.speed *= 0.93; this.z += this.speed * dt; }
    this.sh += (-this.vx * 0.012 - this.sh) * damp(6, dt);
  }
}
