// Summit Climb: hold forward to climb the ice wall, slide sideways to dodge falling icicles.
import * as THREE from 'three';
import { MiniBase, damp, rand } from './base.js';
import { M, makeSign } from '../landmarks.js';
import { fbm } from '../util.js';

export class Climb extends MiniBase {
  constructor(env) {
    super(env, 5);
    const H = (this.H = 130);
    const g = new THREE.PlaneGeometry(52, H + 40, 52, 130); const p = g.attributes.position, col = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i) + (H + 40) / 2 - 20, n = fbm(x * 0.14, y * 0.14, 3, 4);
      p.setXYZ(i, x, y, (n - 0.5) * 2.4 + Math.sin(y * 0.3 + x * 0.1) * 0.25);
      const k = 0.78 + n * 0.3; c.setRGB(k * 0.78, k * 0.9, Math.min(1.2, k * 1.12)); col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const wall = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide })); wall.rotation.y = Math.PI; wall.receiveShadow = true; this.scene.add(wall);
    // flanking mountains + hand-holds
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.ConeGeometry(rand(12, 20), rand(40, 90), 5), M.snowBlue); m.position.set(s * rand(30, 55), rand(10, 60), rand(8, 26)); this.scene.add(m); }
    for (let i = 0; i < 140; i++) { const cr = new THREE.Mesh(new THREE.ConeGeometry(0.28, rand(0.8, 1.5), 6), [M.crystalB, M.crystalP, M.crystalK][i % 3]); cr.position.set(rand(-21, 21), rand(2, H + 6), -1.0); cr.rotation.x = -Math.PI / 2; this.scene.add(cr); }
    const sum = makeSign('SUMMIT ♥', 1.7); sum.position.set(0, H - 1.2, -1.2); sum.rotation.y = Math.PI; sum.scale.setScalar(1.4); this.scene.add(sum);
    this.icicles = []; this.iceMat = new THREE.MeshStandardMaterial({ color: 0xcfeaff, emissive: 0xff5fa8, emissiveIntensity: 0.9, roughness: 0.2 }); this.iceMat.userData.shared = false;
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2, 6), this.iceMat); m.rotation.x = Math.PI; m.visible = false; this.scene.add(m); this.icicles.push({ mesh: m, active: false, vy: 0 }); }
    this.x = 0; this.y = 0; this.hit = 0; this.spawnT = 1.2; this.climbing = false;
    this.pengu.root.rotation.y = 0; this.camera.position.set(0, 4, -13); this.camLook = new THREE.Vector3(0, 4, 0);
  }

  update(dt, t) {
    const input = this.env.input, ax = input.axis;
    this.climbing = !this.done && (ax.y > 0.25 || input.jumpHeld);
    if (!this.done) {
      this.x = Math.max(-17, Math.min(17, this.x - ax.x * 6.5 * dt));
      this.hit = Math.max(0, this.hit - dt);
      if (this.hit > 0) this.y = Math.max(0, this.y - 6 * dt); else if (this.climbing) this.y += 5.2 * dt;
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = rand(0.55, 1.1); const ic = this.icicles.find((q) => !q.active);
        if (ic) { ic.active = true; ic.vy = rand(13, 19); ic.mesh.visible = true; ic.mesh.position.set(Math.random() < 0.6 ? this.x + rand(-4, 4) : rand(-17, 17), this.y + 24, -1.2); }
      }
      for (const ic of this.icicles) {
        if (!ic.active) continue; ic.mesh.position.y -= ic.vy * dt;
        if (this.hit <= 0 && Math.abs(ic.mesh.position.x - this.x) < 1.05 && Math.abs(ic.mesh.position.y - (this.y + 1)) < 1.5) { this.hit = 0.8; this.bonk(); ic.active = false; ic.mesh.visible = false; this.bursts.burst(this.x, this.y + 1.2, -1.5, { count: 22, speed: 3, up: 3, colors: [0xcfeaff, 0xff9ccd, 0xffffff] }); }
        if (ic.mesh.position.y < this.y - 14) { ic.active = false; ic.mesh.visible = false; }
      }
      this.setProgress(this.y / (this.H - 4)); if (this.y >= this.H - 4) this.complete();
    }
    const pr = this.pengu.root; pr.position.set(this.x, this.y, -0.55); pr.rotation.set(0, 0, this.hit > 0 ? Math.sin(t * 30) * 0.2 : 0);
    this.pengu.update(dt, { moving: 0, t });
    const ph = t * (this.climbing ? 9 : 2), f = this.pengu.flips;
    f[0].rotation.z = -(2.5 + Math.sin(ph) * 0.45); f[1].rotation.z = 2.5 - Math.sin(ph) * 0.45; f[0].rotation.x = f[1].rotation.x = 0;
    this.pengu.feet[0].position.y = 0.04 + Math.max(0, Math.sin(ph)) * 0.18; this.pengu.feet[1].position.y = 0.04 + Math.max(0, -Math.sin(ph)) * 0.18;
    this.focus.set(this.x, this.y, 0);
    this.camera.position.lerp(new THREE.Vector3(this.x * 0.35, this.y + 3.4, -13), damp(5, dt)); this.camLook.lerp(new THREE.Vector3(this.x * 0.35, this.y + 4.2, 0), damp(7, dt)); this.camera.lookAt(this.camLook);
    this.baseUpdate(dt, t);
  }
  dispose() { this.iceMat.dispose(); super.dispose(); }
}
