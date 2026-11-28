// River Paddle: steer the canoe down a winding glacier river. Banks and rocks just bump you back.
import * as THREE from 'three';
import { MiniBase, damp, instanced, rand } from './base.js';
import { M, makeCanoe, makeSign, makeWaterMaterial } from '../landmarks.js';
import { PROPS } from '../world.js';

const cx = (z) => 16 * Math.sin(z / 46) + 7 * Math.sin(z / 19 + 1);
const dcx = (z) => (16 / 46) * Math.cos(z / 46) + (7 / 19) * Math.cos(z / 19 + 1);
const HW = 8.5;

function ribbon(L, z0, offsets, heights, colors, mat, step = 4) {
  const rows = Math.ceil((L - z0) / step) + 1, C = offsets.length, pos = [], col = [], idx = [], c = new THREE.Color();
  for (let r = 0; r < rows; r++) { const z = z0 + r * step; for (let k = 0; k < C; k++) { pos.push(cx(z) + offsets[k], heights[k], z); c.setHex(colors ? colors[k] : 0xffffff); col.push(c.r, c.g, c.b); } }
  for (let r = 0; r < rows - 1; r++) for (let k = 0; k < C - 1; k++) { const i0 = r * C + k, i1 = i0 + 1, i2 = i0 + C, i3 = i2 + 1; idx.push(i0, i2, i1, i1, i2, i3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; return m;
}

export class Canoe extends MiniBase {
  constructor(env) {
    super(env, 3);
    const L = (this.L = 340);
    this.water = makeWaterMaterial({ deep: 0x0a4a72, shallow: 0x35b6c9 }); this.waterOwn = true;
    this.scene.add(ribbon(L + 40, -50, [-(HW + 1.4), HW + 1.4], [0, 0], null, this.water, 6));
    const bankMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    this.scene.add(ribbon(L + 40, -50, [-(HW + 70), -(HW + 14), -(HW + 3), -(HW + 0.8), -(HW - 1), (HW - 1), HW + 0.8, HW + 3, HW + 14, HW + 70], [6, 2.6, 1.0, -0.3, -1.6, -1.6, -0.3, 1.0, 2.6, 6], [0xf4f8ff, 0xf4f8ff, 0xeaf3ff, 0xbcdcf2, 0x6aa7c8, 0x6aa7c8, 0xbcdcf2, 0xeaf3ff, 0xf4f8ff, 0xf4f8ff], bankMat, 6));
    const pines = []; for (let i = 0; i < 130; i++) { const z = rand(-40, L + 60), s = Math.random() < 0.5 ? -1 : 1, off = HW + rand(5, 60); pines.push([cx(z) + s * off, 1.2 + (off - HW) * 0.04, z, rand(0.9, 1.9)]); }
    this.scene.add(instanced(PROPS.PINE, PROPS.PINE_MAT, pines));
    this.rocks = [];
    for (let i = 0; i < 13; i++) { const z = 40 + i * 22, x = cx(z) + rand(-4.8, 4.8), r = rand(1.0, 1.5); const m = new THREE.Mesh(PROPS.ROCKG, PROPS.ROCK_MAT); m.scale.setScalar(r); m.position.set(x, 0.1, z); m.castShadow = true; this.scene.add(m); this.rocks.push({ x, z, r: r * 0.95 }); }
    this.floes = []; for (let i = 0; i < 26; i++) { const z = rand(0, L), m = new THREE.Mesh(new THREE.BoxGeometry(rand(1.5, 3.2), 0.25, rand(1.5, 3.2)), M.snow); m.position.set(cx(z) + rand(-6, 6), 0.02, z); m.rotation.y = rand(0, 6); this.scene.add(m); this.floes.push(m); }
    const end = makeSign('Journey’s end ♥', 1.5); end.position.set(cx(L), 0.2, L); end.rotation.y = Math.PI; this.scene.add(end);
    this.canoe = makeCanoe(); this.scene.add(this.canoe); this.pengu.root.scale.setScalar(0.78); this.canoe.add(this.pengu.root); this.pengu.root.position.set(0, 0.34, 0.15);
    this.x = cx(0); this.z = 0; this.vx = 0; this.speed = 5; this.yaw = 0;
    this.camera.position.set(this.x, 4.5, -9); this.camLook = new THREE.Vector3(this.x, 1, 7);
  }

  update(dt, t) {
    const ax = this.env.input.axis;
    if (!this.done) {
      const target = ax.y > 0 ? 6 + 5.5 * ax.y : 6 + 3.2 * ax.y;
      this.speed += (target - this.speed) * damp(1.6, dt);
      this.vx += (-ax.x * 7.5 - this.vx) * damp(3.2, dt);
      this.x += (this.vx + dcx(this.z) * this.speed * 0.8) * dt; this.z += this.speed * dt;
      const rel = this.x - cx(this.z), lim = HW - 1.4;
      if (Math.abs(rel) > lim) { this.x = cx(this.z) + Math.sign(rel) * lim; this.vx *= -0.35; this.speed *= 0.86; this.bonk(); this.env.audio.splash(); }
      for (const r of this.rocks) { const dx = this.x - r.x, dz = this.z - r.z, d = Math.hypot(dx, dz), m = r.r + 0.85; if (d < m && d > 1e-4) { this.x += dx / d * (m - d); this.z += dz / d * (m - d) * 0.5; this.speed *= 0.7; this.bonk(); this.bursts.burst(this.x, 0.3, this.z, { count: 14, speed: 3, up: 3, colors: [0xcfeaff, 0xffffff] }); } }
      this.setProgress(this.z / (this.L - 8)); if (this.z >= this.L - 8) this.complete();
    } else { this.speed *= 0.95; this.z += this.speed * dt * 0.4; }
    const wob = Math.sin(t * 1.9) * 0.04, yawT = Math.atan2(this.vx + dcx(this.z) * this.speed * 0.8, Math.max(2, this.speed));
    this.yaw += (yawT - this.yaw) * damp(4, dt);
    this.canoe.position.set(this.x, 0.12 + wob, this.z); this.canoe.rotation.set(0, this.yaw, Math.sin(t * 1.4) * 0.04 - this.vx * 0.012);
    const pad = this.canoe.userData.paddle; pad.rotation.x = Math.sin(t * (4 + this.speed * 0.5)) * 0.5; pad.rotation.z = Math.sin(t * 2) * 0.15;
    this.pengu.update(dt, { moving: 0, t }); if (!this.done) this.pengu.flips[1].rotation.x = Math.sin(t * (4 + this.speed * 0.5)) * 0.8;
    if (Math.random() < dt * this.speed * 1.2) this.bursts.burst(this.x - Math.sin(this.yaw) * 1.5, 0.15, this.z - Math.cos(this.yaw) * 1.8, { count: 2, speed: 1.2, up: 1.4, life: 0.8, colors: [0xcfeaff, 0xffffff] });
    this.floes.forEach((f, i) => { f.position.y = 0.04 + Math.sin(t * 1.3 + i) * 0.03; });
    this.focus.set(this.x, 0, this.z);
    const cz = this.z - 9.5; this.camera.position.lerp(new THREE.Vector3(this.x * 0.75 + cx(this.z + 6) * 0.25, 4.6, cz), damp(4.5, dt)); this.camLook.lerp(new THREE.Vector3(this.x * 0.6 + cx(this.z + 14) * 0.4, 1.0, this.z + 7), damp(6, dt)); this.camera.lookAt(this.camLook);
    this.water.uniforms.uTime.value = t; this.water.uniforms.uSky.value.copy(this.atmo.cur.hor); this.water.uniforms.uSunDir.value.copy(this.atmo.skyMat.uniforms.uSunDir.value); this.water.uniforms.uSun.value.copy(this.atmo.cur.sunC);
    this.baseUpdate(dt, t);
  }
  dispose() { this.water.dispose(); super.dispose(); }
}
