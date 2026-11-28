// Coastal Drive: arcade-drive the jeep through glowing rings on a snowy headland.
import * as THREE from 'three';
import { MiniBase, damp, instanced, rand } from './base.js';
import { M, makeJeep, makeWaterMaterial } from '../landmarks.js';
import { PROPS } from '../world.js';
import { smoothstep } from '../layout.js';

const gh = (x, z) => (2.2 * Math.sin(x / 23) * Math.cos(z / 31) + 0.7 * Math.sin(x / 9 + z / 13) - smoothstep(96, 150, x) * 9);
const RINGS = [[0, 46], [26, 96], [-8, 150], [-52, 108], [-76, 44], [-40, -8], [14, -42], [62, -12]];

export class Drive extends MiniBase {
  constructor(env) {
    super(env, 7);
    const S = 480, g = new THREE.PlaneGeometry(S, S, 120, 120); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), h = gh(x, z); p.setY(i, h); c.setHex(h < -1.5 ? 0x3a5878 : 0xf6f1f3).lerp(new THREE.Color(0xd7e4f6), THREE.MathUtils.clamp(0.5 + Math.sin(x * 0.07 + z * 0.05) * 0.5, 0, 1) * 0.5); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); ground.receiveShadow = true; this.scene.add(ground);
    this.water = makeWaterMaterial(); const sea = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), this.water); sea.rotation.x = -Math.PI / 2; sea.position.set(300, -2.4, 0); this.scene.add(sea);
    const avoid = (x, z) => RINGS.some(([rx, rz]) => Math.hypot(x - rx, z - rz) < 14) || Math.hypot(x, z) < 12;
    const pines = [], rocks = [];
    for (let i = 0; i < 260 && pines.length < 120; i++) { const x = rand(-220, 92), z = rand(-220, 220); if (!avoid(x, z)) pines.push([x, gh(x, z), z, rand(0.9, 1.9)]); }
    for (let i = 0; i < 160 && rocks.length < 50; i++) { const x = rand(-200, 90), z = rand(-200, 200); if (!avoid(x, z)) rocks.push([x, gh(x, z) + 0.2, z, rand(0.8, 2.4)]); }
    this.scene.add(instanced(PROPS.PINE, PROPS.PINE_MAT, pines)); this.scene.add(instanced(PROPS.ROCKG, PROPS.ROCK_MAT, rocks));
    // rings
    this.rings = RINGS.map(([x, z], i) => {
      const prev = i ? RINGS[i - 1] : [0, 0], yaw = Math.atan2(x - prev[0], z - prev[1]);
      const m = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.38, 10, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8fd6ff).multiplyScalar(1.3), transparent: true, opacity: 0.7 }));
      m.position.set(x, gh(x, z) + 5.2, z); m.rotation.y = yaw; this.scene.add(m); return { m, x, z, done: false };
    });
    this.next = 0;
    this.jeep = makeJeep(); this.scene.add(this.jeep); this.pengu.root.scale.setScalar(0.62); this.jeep.add(this.pengu.root); this.pengu.root.position.set(0, 1.28, -0.15);
    this.x = 0; this.z = 0; this.h = 0; this.v = 0; this.sprayT = 0; this.pitch = 0;
    this.camera.position.set(0, 5, -10); this.camLook = new THREE.Vector3(0, 1.5, 6);
  }

  update(dt, t) {
    const ax = this.env.input.axis;
    if (!this.done) {
      const thr = ax.y;
      this.v += (thr > 0 ? thr * 17 : thr * 11) * dt - this.v * (thr === 0 ? 1.4 : 0.55) * dt;
      this.v = Math.max(-6, Math.min(21, this.v));
      this.h += -ax.x * 1.9 * THREE.MathUtils.clamp(this.v / 8, -1, 1) * dt;
      let nx = this.x + Math.sin(this.h) * this.v * dt, nz = this.z + Math.cos(this.h) * this.v * dt;
      if (nx > 92) { nx = 92; this.v *= 0.9; } if (Math.hypot(nx, nz) > 215) { nx = this.x; nz = this.z; this.v *= 0.6; this.bonk(); }
      this.x = nx; this.z = nz;
      const r = this.rings[this.next];
      if (r && Math.hypot(this.x - r.x, this.z - r.z) < 6.4) {
        r.done = true; r.m.visible = false; this.next++; this.env.audio.chime(this.next); this.bursts.burst(r.x, r.m.position.y, r.z, { count: 50, speed: 6, up: 5, colors: [0x8fd6ff, 0xff5fa8, 0xffd54a, 0xffffff] });
        this.setProgress(this.next / this.rings.length); if (this.next >= this.rings.length) this.complete();
      }
    } else this.v *= 0.96;
    this.rings.forEach((r, i) => { if (r.done) return; const act = i === this.next; r.m.material.opacity = act ? 0.95 : 0.28; r.m.material.color.setHex(act ? 0xff7eb6 : 0x8fd6ff).multiplyScalar(act ? 2.1 : 1); r.m.scale.setScalar(act ? 1 + 0.08 * Math.sin(t * 5) : 0.9); });
    const y = gh(this.x, this.z), fx = Math.sin(this.h), fz = Math.cos(this.h), pit = Math.atan2(gh(this.x + fx * 1.6, this.z + fz * 1.6) - gh(this.x - fx * 1.6, this.z - fz * 1.6), 3.2);
    this.pitch += (pit - this.pitch) * damp(8, dt);
    this.jeep.position.set(this.x, y + 0.08, this.z); this.jeep.rotation.set(-this.pitch, this.h, -(ax.x) * 0.06 * Math.min(1, Math.abs(this.v) / 12), 'YXZ');
    this.jeep.userData.wheels.forEach((w) => { w.rotation.x += this.v * dt / 0.48; });
    this.pengu.update(dt, { moving: 0, t }); this.pengu.flips[0].rotation.z = -1.2 - Math.sin(t * 4) * 0.1; this.pengu.flips[1].rotation.z = 1.2 + Math.sin(t * 4) * 0.1;
    this.sprayT -= dt; if (Math.abs(this.v) > 7 && this.sprayT <= 0) { this.sprayT = 0.06; this.bursts.burst(this.x - fx * 1.8, y + 0.3, this.z - fz * 1.8, { count: 3, speed: 2, up: 1.6, life: 0.9, colors: [0xffffff, 0xdce8ff] }); }
    this.focus.set(this.x, y, this.z);
    const cam = new THREE.Vector3(this.x - fx * 9.8, y + 4.8 + Math.abs(this.v) * 0.04, this.z - fz * 9.8); const gm = gh(cam.x, cam.z) + 1.4; if (cam.y < gm) cam.y = gm;
    this.camera.position.lerp(cam, damp(4.2, dt)); this.camLook.lerp(new THREE.Vector3(this.x + fx * 6, y + 1.6, this.z + fz * 6), damp(7, dt)); this.camera.lookAt(this.camLook);
    this.water.uniforms.uTime.value = t; this.water.uniforms.uSky.value.copy(this.atmo.cur.hor); this.water.uniforms.uSunDir.value.copy(this.atmo.skyMat.uniforms.uSunDir.value); this.water.uniforms.uSun.value.copy(this.atmo.cur.sunC);
    this.baseUpdate(dt, t);
  }
  dispose() { this.water.dispose(); super.dispose(); }
}
