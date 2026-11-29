// Shared scaffolding for the mini-games: own scene, camera, atmosphere (sky/fog/lights/snow),
// the player's Pengu, particle bursts, and fail-proof completion.
import * as THREE from 'three';
import { Atmosphere } from '../sky.js';
import { Bursts } from '../fx.js';
import { createPengu } from '../pengu.js';
import { dressColor } from '../config.js';

export const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const rand = (a, b) => a + Math.random() * (b - a);

export class MiniBase {
  constructor(env, zoneIndex) {
    this.env = env; this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(env.aspect < 1 ? 68 : 56, env.aspect, 0.3, 1600);
    this.atmo = new Atmosphere(this.scene, env.layout, { quality: env.quality });
    this.atmo.setPixelRatio(env.renderer && env.renderer.getPixelRatio ? env.renderer.getPixelRatio() : 1);
    this.zoneZ = env.layout.zones[zoneIndex].zc;
    this.bursts = new Bursts(this.scene, 260);
    this.pengu = createPengu({ dress: dressColor(env.progress) }); this.scene.add(this.pengu.root);
    this.focus = new THREE.Vector3(); this.time = 0; this.done = false; this.prevJump = false; this.bonkT = 0;
  }
  jumpPressed() { const h = this.env.input.jumpHeld; const p = h && !this.prevJump; this.prevJump = h; return p; }
  bonk() { if (this.bonkT > 0) return; this.bonkT = 0.5; this.env.audio.bonk(); }
  setProgress(p) { this.env.ui.miniProgress(p); }
  complete() {
    if (this.done) return; this.done = true; this.env.ui.miniProgress(1); this.env.ui.miniHint('You did it! ♥');
    this.env.audio.win(); const p = this.pengu.root.getWorldPosition(new THREE.Vector3());
    this.bursts.burst(p.x, p.y + 2, p.z, { count: 120, speed: 8, up: 9, life: 2.2 });
    setTimeout(() => this.env.finish('done'), 1900);
  }
  baseUpdate(dt, t) { this.time = t; this.bonkT = Math.max(0, this.bonkT - dt); this.atmo.update(this.zoneZ, this.camera, this.focus, t, dt); this.bursts.update(dt); }
  resize(a) { this.camera.aspect = a; this.camera.fov = a < 1 ? 68 : 56; this.camera.updateProjectionMatrix(); }
  dispose() {
    this.atmo.dispose();
    this.scene.traverse((o) => {
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach((m) => { if (!m.userData.shared) m.dispose(); });
    });
    this.scene.clear();
  }
}

// scatter helper: instanced props (pines etc.) from a list of [x, y, z, scale]
export function instanced(geo, mat, list, cast = true) {
  const im = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  list.forEach(([x, y, z, k], i) => { e.set(0, Math.random() * 6.28, 0); q.setFromEuler(e); s.set(k, k * (0.9 + Math.random() * 0.3), k); p.set(x, y, z); m.compose(p, q, s); im.setMatrixAt(i, m); });
  im.castShadow = cast; im.frustumCulled = false; return im;
}
