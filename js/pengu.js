// Procedural penguins. Lawanya ("Pengu") wears a sweater dress that goes yellow -> pink.
// Big Pengu (the boyfriend) is chunky, red sweater, blue jeans. Everything faces +z, origin at the feet.
import * as THREE from 'three';

const ell = (rx, ry, rz, mat, x = 0, y = 0, z = 0, seg = 20) => {
  const m = new THREE.Mesh(SPHERE, mat); m.scale.set(rx, ry, rz); m.position.set(x, y, z); return m;
};
const SPHERE = new THREE.SphereGeometry(1, 24, 16);
SPHERE.userData.shared = true;

const MAT = {
  navy: new THREE.MeshStandardMaterial({ color: 0x1d2742, roughness: 0.6 }),
  white: new THREE.MeshStandardMaterial({ color: 0xfbfbff, roughness: 0.55 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xff9a2e, roughness: 0.5 }),
  eye: new THREE.MeshStandardMaterial({ color: 0x0a0d18, roughness: 0.15, metalness: 0.2 }),
  shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  blush: new THREE.MeshBasicMaterial({ color: 0xff8fb3, transparent: true, opacity: 0.78, depthWrite: false }),
  jeans: new THREE.MeshStandardMaterial({ color: 0x2c58a8, roughness: 0.85, side: THREE.DoubleSide }),
  cuff: new THREE.MeshStandardMaterial({ color: 0x5d8ad6, roughness: 0.85 }),
  pink: new THREE.MeshStandardMaterial({ color: 0xff6fae, roughness: 0.6 }),
};
Object.values(MAT).forEach((m) => { m.userData.shared = true; });

function lathe(fn, y0, y1, steps, mat, zScale = 0.92) {
  const pts = [];
  for (let i = 0; i <= steps; i++) { const y = y0 + (y1 - y0) * (i / steps); pts.push(new THREE.Vector2(Math.max(0.01, fn(y)), y)); }
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mat); m.scale.z = zScale; m.castShadow = true; return m;
}
const bodyR = (y) => 0.5 * Math.sqrt(Math.max(0, 1 - ((y - 0.58) / 0.58) ** 2));

const HELM = {
  shell: new THREE.MeshStandardMaterial({ color: 0x4fb7ff, roughness: 0.35, metalness: 0.1 }),
  stripe: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }),
  brim: new THREE.MeshStandardMaterial({ color: 0x1d2742, roughness: 0.6 }),
  strap: new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.8 }),
};
Object.values(HELM).forEach((m) => { m.userData.shared = true; });
// a cute sky-blue scooter helmet (used on Pengu's head and as the floating prop in the scooter task)
export function makeHelmetMesh() {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), HELM.shell); shell.scale.set(0.47, 0.42, 0.46); shell.castShadow = true; g.add(shell);
  const s1 = new THREE.Mesh(SPHERE, HELM.stripe); s1.scale.set(0.035, 0.425, 0.465); g.add(s1);
  const s2 = new THREE.Mesh(SPHERE, HELM.stripe); s2.scale.set(0.475, 0.04, 0.2); s2.position.y = 0.17; g.add(s2);
  const brim = new THREE.Mesh(SPHERE, HELM.brim); brim.scale.set(0.3, 0.035, 0.2); brim.position.set(0, 0.02, 0.4); g.add(brim);
  for (const x of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 6), HELM.strap); st.position.set(x * 0.4, -0.12, 0.04); g.add(st); }
  return g;
}

export function createPengu({ dress = 0xe8e486, big = false, baby = false, outfit: outfitKind, bow = true } = {}) {
  outfitKind = outfitKind || (big ? 'sweater' : (baby ? 'none' : 'dress'));
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  const body = new THREE.Group(); rig.add(body);
  const knit = new THREE.MeshStandardMaterial({ color: dress, roughness: 0.95 });
  const knitTrim = new THREE.MeshStandardMaterial({ color: dress, roughness: 0.95 });
  const red = new THREE.MeshStandardMaterial({ color: 0xd9262e, roughness: 0.95, side: THREE.DoubleSide });
  const redTrim = new THREE.MeshStandardMaterial({ color: 0xa81c24, roughness: 0.95 });

  const navy = baby ? new THREE.MeshStandardMaterial({ color: 0x6b7894, roughness: 0.7 }) : MAT.navy;
  const torso = ell(0.5, 0.58, 0.46, navy, 0, 0.58, 0); torso.castShadow = true; body.add(torso);
  const head = ell(0.4, 0.38, 0.38, navy, 0, 1.12, 0.04); head.castShadow = true; body.add(head);
  body.add(ell(0.28, 0.25, 0.17, MAT.white, 0, 1.1, 0.26));              // white face mask
  const beak = ell(0.075, 0.04, 0.09, MAT.orange, 0, 1.055, 0.4); body.add(beak);

  const eyes = new THREE.Group(); body.add(eyes);
  const bowParts = [];
  for (const s of [-1, 1]) {
    const e = ell(0.062, 0.075, 0.05, MAT.eye, s * 0.15, 1.17, 0.375); eyes.add(e);
    eyes.add(ell(0.02, 0.02, 0.02, MAT.shine, s * 0.15 + s * -0.015 + 0.012, 1.2, 0.418));
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.052, 14), MAT.blush); b.position.set(s * 0.225, 1.065, 0.372); b.rotation.y = s * 0.6; body.add(b);
  }
  // flippers (pivot at shoulder)
  const flips = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * 0.5, 0.82, 0); p.rotation.z = s * 0.32;
    p.add(ell(0.085, 0.27, 0.15, navy, 0, -0.2, 0));
    body.add(p); flips.push(p);
  }
  // feet
  const feet = [];
  for (const s of [-1, 1]) {
    const f = ell(0.13, 0.05, 0.2, MAT.orange, s * 0.19, 0.04, 0.12); rig.add(f); feet.push(f);
  }

  let dressInfo = null;
  if (outfitKind === 'dress') {
    // sweater dress
    const dr = lathe((y) => bodyR(y) * 1.07 + 0.025 + 0.11 * Math.max(0, 1 - (y - 0.14) / 0.45) ** 2, 0.14, 0.93, 16, knit);
    dr.material.side = THREE.DoubleSide; body.add(dr);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.055, 8, 28), knitTrim); collar.rotation.x = Math.PI / 2; collar.position.y = 0.93; collar.scale.set(1, 0.92, 1); body.add(collar);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.05, 8, 28), knitTrim); hem.rotation.x = Math.PI / 2; hem.position.y = 0.15; hem.scale.set(1, 0.92, 1); body.add(hem);
    flips.forEach((p) => { const sl = ell(0.115, 0.17, 0.18, knit, 0, -0.08, 0); p.add(sl); });
    dressInfo = { mats: [knit, knitTrim], dress };
    if (bow && !baby) {
      for (const s of [-1, 1]) { const w = ell(0.1, 0.07, 0.05, MAT.pink, s * 0.1, 1.5, 0.1); w.rotation.z = s * 0.4; body.add(w); bowParts.push(w); }
      const knot = ell(0.045, 0.045, 0.045, MAT.pink, 0, 1.5, 0.11); body.add(knot); bowParts.push(knot);
    }
  } else if (outfitKind === 'sweater') {
    // red sweater (top) + blue jeans (bottom)
    const sw = lathe((y) => bodyR(y) * 1.07 + 0.025 + 0.02 * Math.max(0, 1 - (y - 0.36) / 0.2), 0.36, 0.93, 14, red);
    body.add(sw);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 8, 28), redTrim); collar.rotation.x = Math.PI / 2; collar.position.y = 0.93; collar.scale.set(1, 0.92, 1); body.add(collar);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 28), redTrim); hem.rotation.x = Math.PI / 2; hem.position.y = 0.37; hem.scale.set(1, 0.92, 1); body.add(hem);
    const jn = lathe((y) => bodyR(y) * 1.06 + 0.02, 0.1, 0.4, 6, MAT.jeans); body.add(jn);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.2, 14), MAT.jeans); leg.position.set(s * 0.19, 0.17, 0.1); rig.add(leg);
      const cf = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.05, 14), MAT.cuff); cf.position.set(s * 0.19, 0.09, 0.1); rig.add(cf);
    }
    flips.forEach((p) => { p.add(ell(0.115, 0.17, 0.18, red, 0, -0.08, 0)); });
  }

  // soft blob shadow on the ground
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.62, 20), new THREE.MeshBasicMaterial({ color: 0x0a1430, transparent: true, opacity: 0.28, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; shadow.scale.set(big ? 1.5 : 1, 1, big ? 1.4 : 1); root.add(shadow);

  if (big) { rig.scale.set(1.22, 1.12, 1.18); }
  if (baby) { rig.scale.setScalar(0.5); }

  const api = {
    root, rig, body, flips, feet, eyes, shadow, phase: Math.random() * 6, blinkT: 2 + Math.random() * 3, lie: 0, wave: 0,
    setHelmet(on) { // helmet on: the bow tucks away under it
      if (on && !this.helmet) { this.helmet = makeHelmetMesh(); this.helmet.position.set(0, 1.27, 0.03); body.add(this.helmet); }
      if (this.helmet) this.helmet.visible = !!on; bowParts.forEach((b) => { b.visible = !on; });
    },
    setDress(hex) {
      if (!dressInfo) return;
      knit.color.setHex(hex);
      knitTrim.color.setHex(hex).lerp(new THREE.Color(0xffffff), 0.28);
    },
    // moving: 0..1 speed fraction; airborne: bool; lieTarget: 0..1
    update(dt, { moving = 0, airborne = false, lieTarget = 0, waving = false, t = 0 } = {}) {
      this.phase += dt * (6 + moving * 8) * (moving > 0.02 ? 1 : 0.0);
      const ph = this.phase, w = moving > 0.02 ? 1 : 0;
      this.lie += (lieTarget - this.lie) * (1 - Math.exp(-5 * dt));
      const lie = this.lie, up = 1 - lie;
      const bob = Math.abs(Math.sin(ph)) * 0.07 * moving * up;
      const idle = Math.sin(t * 2.2) * 0.012 * up;
      body.position.y = bob + idle; body.rotation.z = Math.sin(ph) * 0.11 * moving * up; body.rotation.x = (airborne ? -0.18 : 0.04 * moving) * up;
      feet[0].position.z = 0.12 + Math.sin(ph) * 0.15 * w; feet[1].position.z = 0.12 - Math.sin(ph) * 0.15 * w;
      feet[0].position.y = 0.04 + Math.max(0, Math.cos(ph)) * 0.07 * w; feet[1].position.y = 0.04 + Math.max(0, -Math.cos(ph)) * 0.07 * w;
      const sw = Math.sin(ph) * 0.55 * moving;
      flips[0].rotation.x = sw; flips[1].rotation.x = -sw;
      flips[0].rotation.z = -(0.32 + (airborne ? 0.9 : 0) + lie * 0.9); flips[1].rotation.z = 0.32 + (airborne ? 0.9 : 0) + lie * 0.9;
      // wave with the left flipper
      if (waving) { flips[1].rotation.z = 2.3 + Math.sin(t * 9) * 0.35; flips[1].rotation.x = 0; }
      // lying on back to stargaze
      rig.rotation.x = -lie * Math.PI / 2; rig.position.y = lie * 0.52; rig.position.z = lie * 0.12;
      shadow.visible = lie < 0.5; shadow.material.opacity = 0.28 * (airborne ? 0.55 : 1);
      // blink
      this.blinkT -= dt; if (this.blinkT < 0) this.blinkT = 2.5 + Math.random() * 3.5;
      eyes.scale.y = this.blinkT < 0.12 ? 0.1 : 1;
    },
  };
  return api;
}
