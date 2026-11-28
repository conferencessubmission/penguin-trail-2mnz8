// Frozen Lake Dash: run down the ice and hop the blocks. Bumps only slow you down, nothing is ever "game over".
import * as THREE from 'three';
import { MiniBase, damp, instanced, rand } from './base.js';
import { createPengu } from '../pengu.js';
import { M, makeSign } from '../landmarks.js';
import { PROPS } from '../world.js';

export class Hurdles extends MiniBase {
  constructor(env) {
    super(env, 1);
    const L = (this.L = 240);
    const ice = new THREE.Mesh(new THREE.PlaneGeometry(92, L + 240), new THREE.MeshStandardMaterial({ color: 0xaee0ff, roughness: 0.16, metalness: 0.12 }));
    ice.rotation.x = -Math.PI / 2; ice.position.set(0, 0, L / 2); ice.receiveShadow = true; this.scene.add(ice);
    const snow = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.95 });
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(80, 3, L + 260), snow); b.position.set(s * (5.6 + 40), 0.1, L / 2); b.receiveShadow = true; this.scene.add(b); }
    const pines = []; for (let i = 0; i < 90; i++) { const s = Math.random() < 0.5 ? -1 : 1; pines.push([s * rand(10, 62), 1.6, rand(-50, L + 100), rand(0.9, 1.8)]); }
    this.scene.add(instanced(PROPS.PINE, PROPS.PINE_MAT, pines));
    // blocks
    this.blocks = [];
    for (let i = 0; i < 14; i++) {
      const w = rand(2.6, 4.2), b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.95, 0.8), M.ice); b.position.set(rand(-3.2, 3.2), 0.48, 26 + i * 14.5); b.castShadow = true; this.scene.add(b);
      this.blocks.push({ mesh: b, w, hit: false });
    }
    // cheering baby penguins on the banks
    this.fans = [];
    for (let i = 0; i < 18; i++) {
      const s = i % 2 ? 1 : -1, p = createPengu({ baby: true, outfit: 'none', bow: false }); p.root.position.set(s * 7.6, 1.6, 10 + Math.floor(i / 2) * 26); p.root.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; p.root.scale.setScalar(1.5); this.scene.add(p.root); this.fans.push(p);
    }
    const fin = makeSign('FINISH ♥', 1.7); fin.position.set(0, 0, L); fin.rotation.y = Math.PI; this.scene.add(fin);
    for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(1.1, 7, 6), M.crystalK); c.position.set(s * 5.4, 3.5, L); this.scene.add(c); }
    this.x = 0; this.z = 0; this.hop = 0; this.vy = 0; this.stumble = 0; this.speed = 0; this.pengu.root.position.set(0, 0, 0);
    this.camera.position.set(0, 4.3, -9); this.camLook = new THREE.Vector3(0, 1.3, 6);
  }

  update(dt, t) {
    const input = this.env.input, ax = input.axis;
    if (!this.done) {
      const target = (9 + (ax.y > 0.3 ? 2.5 : 0) + (ax.y < -0.3 ? -3.5 : 0)) * (this.stumble > 0 ? 0.35 : 1);
      this.speed += (target - this.speed) * damp(5, dt);
      this.x = Math.max(-4.6, Math.min(4.6, this.x - ax.x * 6.2 * dt)); this.z += this.speed * dt;
      if (this.jumpPressed() && this.hop <= 0.02) { this.vy = 7.6; this.env.audio.jump(); }
      this.vy -= 21 * dt; this.hop = Math.max(0, this.hop + this.vy * dt); if (this.hop <= 0) this.vy = 0;
      this.stumble = Math.max(0, this.stumble - dt);
      for (const b of this.blocks) {
        if (b.hit) continue; const p = b.mesh.position;
        if (Math.abs(this.z - p.z) < 0.9 && Math.abs(this.x - p.x) < b.w / 2 + 0.45 && this.hop < 0.95) { b.hit = true; this.stumble = 0.7; this.z -= 1.4; this.bonk(); b.mesh.material = M.crystalK; this.bursts.burst(this.x, 0.8, this.z + 1, { count: 18, speed: 3, up: 3, colors: [0xaee0ff, 0xffffff] }); }
      }
      this.setProgress(this.z / this.L);
      if (this.z >= this.L) this.complete();
    } else { this.speed *= 0.94; this.z += this.speed * dt; }
    const pr = this.pengu.root; pr.position.set(this.x, this.hop, this.z); pr.rotation.y = this.stumble > 0 ? Math.sin(t * 40) * 0.3 : 0;
    this.pengu.update(dt, { moving: Math.min(1, this.speed / 9), airborne: this.hop > 0.1, t });
    this.fans.forEach((f, i) => { f.root.position.y = 1.6 + Math.max(0, Math.sin(t * 5 + i)) * 0.35; f.update(dt, { moving: 0, waving: false, t }); });
    this.focus.set(this.x, 0, this.z);
    this.camera.position.lerp(new THREE.Vector3(this.x * 0.7, 4.4, this.z - 9), damp(6, dt)); this.camLook.lerp(new THREE.Vector3(this.x * 0.7, 1.4, this.z + 7), damp(8, dt)); this.camera.lookAt(this.camLook);
    this.baseUpdate(dt, t);
  }
}
