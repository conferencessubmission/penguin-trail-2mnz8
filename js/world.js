// The world: a ribbon of terrain that follows the trail, streamed in chunks, with props,
// landmarks, floating cards (light beams), mini-game gates, ocean, and the home igloo at the end.
import * as THREE from 'three';
import { CONFIG, ZONES } from './config.js';
import { pathX, pathYaw, smoothstep, elevationAt, mulberry32, zoneBlend, zoneIndexAt } from './layout.js';
import { fbm, clamp, mix } from './util.js';
import { mergeParts, canvasTex } from './util3d.js';
import { M, buildLandmark, buildHome, makeSign, makeWaterMaterial, makeCanoe, makeBus, makeScooter } from './landmarks.js';
import { makeHelmetMesh } from './pengu.js';

const CORR = CONFIG.corridorHalf, CH = 64, SEA_Y = -1.6, SEA_FLOOR = -7;
export const WORLD = { CH, SEA_Y, CORR };

// ---------- shared prop geometry (merged, vertex-coloured) ----------
const cone = (r, h, seg = 9) => new THREE.ConeGeometry(r, h, seg);
const PINE = mergeParts([
  { geo: new THREE.CylinderGeometry(0.22, 0.3, 1.2, 7), color: 0x5a3b24, pos: [0, 0.6, 0] },
  { geo: cone(1.55, 2.2), color: 0x1f5a45, pos: [0, 2.0, 0] }, { geo: cone(1.2, 1.9), color: 0x246b50, pos: [0, 3.1, 0] }, { geo: cone(0.8, 1.6), color: 0x2a7a5a, pos: [0, 4.1, 0] },
  { geo: cone(1.4, 0.9), color: 0xeef4ff, pos: [0, 2.55, 0], scale: [1, 1, 1] }, { geo: cone(1.05, 0.8), color: 0xeef4ff, pos: [0, 3.55, 0] }, { geo: cone(0.62, 0.7), color: 0xffffff, pos: [0, 4.5, 0] },
]);
const ROCKG = (() => { const g = new THREE.IcosahedronGeometry(1, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.8 + ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.4; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k); } g.computeVertexNormals(); return g; })();
const CRYSTAL = mergeParts([
  { geo: new THREE.ConeGeometry(0.45, 3.2, 6), color: 0xa9d6ff, pos: [0, 1.5, 0] }, { geo: new THREE.ConeGeometry(0.3, 2.0, 6), color: 0xd7b6ff, pos: [0.6, 0.9, 0.2], rot: [0, 0, -0.35] }, { geo: new THREE.ConeGeometry(0.26, 1.6, 6), color: 0xffb6dc, pos: [-0.5, 0.7, -0.2], rot: [0, 0, 0.4] },
]);
const DRIFT = new THREE.SphereGeometry(1, 10, 6);
const BERG = (() => { const g = new THREE.IcosahedronGeometry(1, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 + 0.25 * Math.sin(i * 7.31) ; p.setXYZ(i, p.getX(i) * k, y > 0 ? y * 1.6 : y * 0.7, p.getZ(i) * k); } g.computeVertexNormals(); return g; })();
[PINE, ROCKG, CRYSTAL, DRIFT, BERG].forEach((g) => { g.userData.shared = true; });
const PINE_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
const ROCK_MAT = new THREE.MeshStandardMaterial({ color: 0x8a96ad, roughness: 0.95, flatShading: true });
const CRYSTAL_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, emissive: 0x4f7fff, emissiveIntensity: 0.9, flatShading: true });
const DRIFT_MAT = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.95 });
const BERG_MAT = new THREE.MeshStandardMaterial({ color: 0xcfeaff, roughness: 0.25, emissive: 0x3a74b8, emissiveIntensity: 0.25, flatShading: true });
[PINE_MAT, ROCK_MAT, CRYSTAL_MAT, DRIFT_MAT, BERG_MAT].forEach((m) => { m.userData.shared = true; });

// ---------- card visuals ----------
const CARD = (() => {
  const tex = canvasTex(128, 160, (g, w, h) => {
    g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd6e8'; g.fillRect(10, 10, w - 20, w - 20);
    g.fillStyle = '#ff5fa8'; g.font = '700 74px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♥', w / 2, w / 2 + 6);
    g.fillStyle = '#b07a9a'; g.font = '700 22px system-ui'; g.fillText('for you', w / 2, h - 24);
  });
  const body = new THREE.BoxGeometry(0.95, 1.18, 0.05), face = new THREE.PlaneGeometry(0.95, 1.18);
  const beam = new THREE.CylinderGeometry(0.42, 0.85, 11, 16, 1, true);
  const cols = [], pos = beam.attributes.position;
  for (let i = 0; i < pos.count; i++) { const k = 1 - clamp((pos.getY(i) + 5.5) / 11, 0, 1); cols.push(1.1 * (1 - k) ** 1.6, 0.55 * (1 - k) ** 1.6, 0.8 * (1 - k) ** 1.6); }
  beam.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const ring = new THREE.RingGeometry(0.9, 1.35, 30);
  [body, face, beam, ring].forEach((g) => { g.userData.shared = true; });
  const m = {
    body: new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.7 }), face: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xff8fc0, emissiveMap: tex, emissiveIntensity: 0.35 }),
    beam: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    ring: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7eb6).multiplyScalar(1.6), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  };
  Object.values(m).forEach((x) => { x.userData.shared = true; });
  return { body, face, beam, ring, m };
})();

const FACES = new Map();
function faceMaterial(emoji) { // each floating card shows its own scene's emoji
  const key = emoji || '💌';
  if (!FACES.has(key)) {
    const tex = canvasTex(128, 160, (g, w, h) => {
      g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd6e8'; g.fillRect(10, 10, w - 20, w - 20);
      g.font = '66px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(key, w / 2, w / 2 + 4);
      g.fillStyle = '#b07a9a'; g.font = '700 22px system-ui'; g.fillText('for you', w / 2, h - 24);
    });
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xff8fc0, emissiveMap: tex, emissiveIntensity: 0.35 }); m.userData.shared = true; FACES.set(key, m);
  }
  return FACES.get(key);
}

function makeCardObject(idx, emoji) {
  const g = new THREE.Group();
  const card = new THREE.Group();
  const b = new THREE.Mesh(CARD.body, CARD.m.body); b.castShadow = true; card.add(b);
  const fm = faceMaterial(emoji);
  const f1 = new THREE.Mesh(CARD.face, fm); f1.position.z = 0.03; card.add(f1);
  const f2 = new THREE.Mesh(CARD.face, fm); f2.position.z = -0.03; f2.rotation.y = Math.PI; card.add(f2);
  card.position.y = 1.7; g.add(card);
  const beam = new THREE.Mesh(CARD.beam, CARD.m.beam); beam.position.y = 5.5; beam.frustumCulled = false; g.add(beam);
  const ring = new THREE.Mesh(CARD.ring, CARD.m.ring); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; g.add(ring);
  g.userData = { idx, card, ring, phase: idx * 0.73 };
  return g;
}

// ---------- gates ----------
function gateTexture(g) {
  return canvasTex(512, 160, (c, w, h) => {
    c.fillStyle = 'rgba(14,28,56,.88)'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8fd6ff'; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 70px "Caveat", cursive'; c.fillText(`${g.icon} ${g.title}`, w / 2, h / 2 - 8);
    c.font = '600 24px system-ui'; c.fillStyle = '#ffd6e8'; c.fillText('a little adventure', w / 2, h - 28);
  });
}
const PORTAL_TEX = canvasTex(64, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(160,220,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); for (let i = 0; i < 18; i++) { c.fillStyle = `rgba(255,255,255,${0.1 + (i % 3) * 0.08})`; c.fillRect(Math.random() * w, 0, 2, h); } });
PORTAL_TEX.wrapS = THREE.RepeatWrapping; PORTAL_TEX.wrapT = THREE.RepeatWrapping;

export class World {
  constructor(scene, layout, { quality = 'high', isRead, gateDone, emojiFor }) {
    this.emojiFor = emojiFor || (() => null);
    this.scene = scene; this.layout = layout; this.quality = quality; this.isRead = isRead; this.gateDone = gateDone;
    this.root = new THREE.Group(); scene.add(this.root);
    this.chunks = new Map(); this.t = 0; this.pendingBuild = [];
    this.cards = new Map(); this.gateObjs = new Map(); this.homeObj = null; this.glows = []; this.ticks = [];
    this.waterMat = makeWaterMaterial();
    this.terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
    // sheared grid offsets across the trail: dense near the path, coarse far out
    const us = [0]; let u = 0, st = 1.5;
    while (u < 158) { u += st; us.push(u); if (u > 26) st *= 1.14; }
    this.us = [...us.slice(1).reverse().map((v) => -v), ...us]; this.cols = this.us.length; this.rows = Math.ceil(CH / 2.4) + 1;
    const idx = [], R = this.rows, C = this.cols;
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { const i0 = r * C + c, i1 = i0 + 1, i2 = i0 + C, i3 = i2 + 1; idx.push(i0, i2, i1, i1, i2, i3); }
    this.index = new THREE.BufferAttribute(new Uint16Array(idx), 1);
    // lookups by chunk
    this.cardsByChunk = new Map(); this.lmByChunk = new Map(); this.gateByChunk = new Map();
    const add = (map, ci, v) => { if (!map.has(ci)) map.set(ci, []); map.get(ci).push(v); };
    for (const c of layout.cards) if (c && c.kind === 'world') add(this.cardsByChunk, Math.floor(c.z / CH), c);
    layout.landmarks.forEach((l, i) => add(this.lmByChunk, Math.floor(l.z / CH), { ...l, i }));
    for (const g of layout.gates) add(this.gateByChunk, Math.floor(g.z / CH), g);
    this.waterMeshes = [];
    this._buildSea();
    this.glowPool = [];
  }

  // ---------- terrain ----------
  oceanW(z) { const { a, b, t } = zoneBlend(this.layout, z); const w = (i) => (i === 7 || i === 8 ? 1 : 0); return w(a) * (1 - t) + w(b) * t; }
  heightAt(x, z) {
    const px = pathX(z), d = Math.abs(x - px);
    const base = elevationAt(this.layout, z);
    const inC = 1 - smoothstep(CORR - 2, CORR + 14, d);
    const start = 1 - smoothstep(0, 40, z); // calm start area
    const dunes = (fbm(x * 0.035, z * 0.035, 3, 1) - 0.5) * 3.2 * (0.25 + 0.75 * inC) * (1 - 0.7 * start);
    const fine = (fbm(x * 0.18, z * 0.18, 2, 5) - 0.5) * 0.5 * inC;
    const mt = smoothstep(CORR + 4, CORR + 70, d);
    const rocky = this._rocky(z);
    const mountains = mt * (12 + 64 * Math.pow(fbm(x * 0.011 + 7, z * 0.011 - 3, 4, 9), 1.7)) * rocky;
    const slope = smoothstep(CORR, CORR + 40, d) * (d - CORR) * 0.2;
    let h = base + dunes + fine + mountains + slope;
    const ow = this.oceanW(z);
    if (ow > 0.001) { const side = smoothstep(CORR + 2, CORR + 18, d); h = mix(h, SEA_FLOOR + fbm(x * 0.05, z * 0.05, 2, 3) * 2.5, ow * side); }
    return h;
  }
  _rocky(z) { const { a, b, t } = zoneBlend(this.layout, z); return 0.5 + 0.9 * mix(ZONES[a].props.rock, ZONES[b].props.rock, t); }

  _groundColor(x, z, h, ny, out, d, row) {
    const { a, b, t } = row;
    const A = ZONES[a], B = ZONES[b];
    out.setHex(A.ground).lerp(_c2.setHex(B.ground), t);
    _c3.setHex(A.shade).lerp(_c2.setHex(B.shade), t);
    const n = fbm(x * 0.22, z * 0.22, 2, 11);
    out.multiplyScalar(0.94 + n * 0.1);
    // valleys/steep ground take the zone's shade colour, very steep becomes rock
    out.lerp(_c3, clamp((1 - ny) * 2.2, 0, 0.75));
    out.lerp(_c2.setHex(0x70809c), smoothstep(0.34, 0.62, 1 - ny) * 0.8);
    // packed trail down the middle
    out.lerp(_c2.setHex(0xc5d3ea), (1 - smoothstep(1.6, 4.6, d)) * 0.5);
    // frozen lake (zone 1)
    const lake = (a === 1 ? 1 - t : 0) + (b === 1 ? t : 0);
    if (lake > 0.01) out.lerp(_c2.setHex(0xb4e4ff), lake * (1 - smoothstep(CORR - 2, CORR + 4, d)) * 0.85);
    if (h < SEA_Y + 0.5) out.lerp(_c2.setHex(0x3a5878), clamp((SEA_Y + 0.5 - h) / 2, 0, 1));
    return out;
  }

  _buildChunk(ci) {
    const group = new THREE.Group(), z0 = ci * CH, R = this.rows, C = this.cols;
    const pos = new Float32Array(R * C * 3), nor = new Float32Array(R * C * 3), col = new Float32Array(R * C * 3), e = 0.9;
    for (let r = 0; r < R; r++) {
      const z = z0 + (r / (R - 1)) * CH, px = pathX(z), row = zoneBlend(this.layout, z);
      for (let c = 0; c < C; c++) {
        const x = px + this.us[c], h = this.heightAt(x, z), i = (r * C + c) * 3;
        const hx = this.heightAt(x - e, z) - this.heightAt(x + e, z), hz = this.heightAt(x, z - e) - this.heightAt(x, z + e);
        const l = Math.hypot(hx, 2 * e, hz);
        pos[i] = x; pos[i + 1] = h; pos[i + 2] = z; nor[i] = hx / l; nor[i + 1] = 2 * e / l; nor[i + 2] = hz / l;
        this._groundColor(x, z, h, nor[i + 1], _c1, Math.abs(this.us[c]), row);
        col[i] = _c1.r; col[i + 1] = _c1.g; col[i + 2] = _c1.b;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(this.index);
    geo.computeBoundingSphere();
    const terrain = new THREE.Mesh(geo, this.terrainMat); terrain.receiveShadow = true; group.add(terrain);

    const chunk = { ci, group, colliders: [], ticks: [], glows: [], cardObjs: [], extra: [], instanced: [] };
    this._addProps(chunk);
    this._addEntities(chunk);
    this.root.add(group); this.chunks.set(ci, chunk);
    return chunk;
  }

  _addProps(chunk) {
    const ci = chunk.ci, z0 = ci * CH, rnd = mulberry32(ci * 7919 + 13), zmid = z0 + CH / 2, zi = zoneIndexAt(this.layout, zmid);
    const { a, b, t } = zoneBlend(this.layout, zmid), pr = (k) => mix(ZONES[a].props[k], ZONES[b].props[k], t);
    const low = this.quality === 'low' ? 0.55 : 1;
    // keep props away from cards / landmarks / gates in this chunk and its neighbours
    const keepOut = [];
    for (const k of [ci - 1, ci, ci + 1]) {
      (this.cardsByChunk.get(k) || []).forEach((c) => keepOut.push([c.x, c.z, 2.6]));
      (this.lmByChunk.get(k) || []).forEach((l) => keepOut.push([l.x, l.z, 5.5]));
      (this.gateByChunk.get(k) || []).forEach((g) => keepOut.push([g.x, g.z, 24]));
    }
    keepOut.push([this.layout.home.x, this.layout.home.z, 22], [0, 10, 14]);
    const blocked = (x, z, r) => keepOut.some(([kx, kz, kr]) => (x - kx) ** 2 + (z - kz) ** 2 < (kr + r) ** 2);
    const spots = (count, minU, maxU, accept) => {
      const out = [];
      for (let n = 0; n < count * 3 && out.length < count; n++) {
        const z = z0 + rnd() * CH, uu = (minU + Math.pow(rnd(), 0.8) * (maxU - minU)) * (rnd() < 0.5 ? -1 : 1), x = pathX(z) + uu, h = this.heightAt(x, z);
        if (h < SEA_Y + 0.6 || blocked(x, z, 1.5) || (accept && !accept(x, z, h))) continue;
        out.push([x, h, z]);
      }
      return out;
    };
    const place = (geo, mat, list, { scale = [0.8, 1.4], shadow = true, collide = 0, yoff = 0, tilt = 0, squash = 1 } = {}) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), eu = new THREE.Euler();
      list.forEach(([x, h, z], i) => {
        const k = scale[0] + rnd() * (scale[1] - scale[0]);
        eu.set((rnd() - 0.5) * tilt, rnd() * 6.28, (rnd() - 0.5) * tilt); q.setFromEuler(eu); s.set(k, k * squash * (0.9 + rnd() * 0.3), k); p.set(x, h + yoff * k, z); m.compose(p, q, s); im.setMatrixAt(i, m);
        if (collide) chunk.colliders.push({ x, z, r: collide * k });
      });
      im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; chunk.group.add(im); chunk.instanced.push(im);
    };
    place(PINE, PINE_MAT, spots(Math.round(70 * pr('pine') * low), 7, CORR + 85), { scale: [0.8, 1.7], collide: 0.7 });
    place(ROCKG, ROCK_MAT, spots(Math.round(34 * pr('rock') * low), 6, CORR + 90), { scale: [0.7, 2.6], collide: 0.8, yoff: 0.3, tilt: 0.5 });
    place(CRYSTAL, CRYSTAL_MAT, spots(Math.round(26 * pr('crystal') * low), 9, CORR + 60), { scale: [0.8, 2.2], collide: 0.7, shadow: false });
    place(DRIFT, DRIFT_MAT, spots(Math.round(26 * pr('drift') * low), 4, CORR + 40), { scale: [0.9, 2.6], shadow: false, squash: 0.35, yoff: -0.15 });
    const ow = this.oceanW(zmid);
    if (ow > 0.3) place(BERG, BERG_MAT, (() => { const out = []; for (let n = 0; n < 16 && out.length < 8; n++) { const z = z0 + rnd() * CH, uu = (CORR + 14 + rnd() * 90) * (rnd() < 0.5 ? -1 : 1), x = pathX(z) + uu; out.push([x, SEA_Y - 0.4, z]); } return out; })(), { scale: [2, 7], shadow: false, yoff: 0 });
  }

  _addEntities(chunk) {
    const ci = chunk.ci;
    // landmarks
    for (const l of this.lmByChunk.get(ci) || []) {
      const px = pathX(l.z);
      const far = l.type === 'whaleTail';
      const x = far ? px + (l.x >= px ? 1 : -1) * 36 : l.x, z = l.z;
      const ctx = { i: l.i, r: 3.2 + (l.i % 3) * 0.4, face: Math.PI + clamp((px - x) * 0.05, -0.8, 0.8) + (l.rot - Math.PI) * 0.08, pond: l.zone === 3, waterMat: this.waterMat };
      const lm = buildLandmark(l.type, ctx), y = far ? SEA_Y : this.heightAt(x, z);
      lm.group.position.set(x, y, z); if (!lm.group.rotation.y) lm.group.rotation.y = l.type === 'igloo' || l.type === 'cabin' ? ctx.face : l.rot * 0.15;
      chunk.group.add(lm.group);
      (lm.colliders || []).forEach((c) => chunk.colliders.push({ x: x + c.x, z: z + c.z, r: c.r }));
      if (lm.glow) chunk.glows.push({ x: x + lm.glow.x, y: y + lm.glow.y, z: z + lm.glow.z, color: lm.glow.color, intensity: lm.glow.intensity, dist: lm.glow.dist });
      if (lm.tick) chunk.ticks.push(lm.tick);
    }
    // cards
    for (const c of this.cardsByChunk.get(ci) || []) {
      if (this.isRead(c.idx)) continue;
      const o = makeCardObject(c.idx, this.emojiFor(c.idx)); o.position.set(c.x, this.heightAt(c.x, c.z), c.z); chunk.group.add(o); this.cards.set(c.idx, { obj: o, x: c.x, z: c.z, chunk });
    }
    // gates
    for (const g of this.gateByChunk.get(ci) || []) this._buildGate(chunk, g);
    // start sign + home
    if (ci === 0) {
      const s = makeSign('Happy 2nd\nAnniversary ♥', 1.5), y = this.heightAt(-9, 10); s.position.set(-9, y, 10); s.rotation.y = Math.PI - 0.5; chunk.group.add(s); chunk.colliders.push({ x: -9, z: 10, r: 1.8 });
    }
    const hz = this.layout.home.z;
    if (Math.floor(hz / CH) === ci) {
      const home = buildHome(), hx = this.layout.home.x, y = this.heightAt(hx, hz);
      home.group.position.set(hx, y, hz); home.group.rotation.y = Math.PI + clamp(pathYaw(hz) * 0.5, -0.4, 0.4); chunk.group.add(home.group);
      chunk.colliders.push({ x: hx, z: hz, r: 5.4 }); chunk.glows.push({ x: hx, y: y + 2.2, z: hz - 8, color: home.glow.color, intensity: home.glow.intensity, dist: home.glow.dist });
      chunk.ticks.push(home.tick); this.homeObj = { ...home, x: hx, z: hz, y, chunk };
    }
  }

  _buildGate(chunk, g) {
    const done = this.gateDone(g.id), grp = new THREE.Group(), y = this.heightAt(g.x, g.z), yaw = pathYaw(g.z);
    grp.position.set(g.x, y, g.z); grp.rotation.y = yaw;
    const W = CORR - 3;
    for (const s of [-1, 1]) {
      const pil = new THREE.Group(); pil.position.set(s * W, 0, 0);
      [[0, 4.2, 1.3], [0.7 * s, 2.4, 0.9], [-0.6 * s, 1.8, 0.8]].forEach(([dx, h, r], i) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h * 2, 6), i === 0 ? M.crystalB : M.crystalP); m.position.set(dx, h, i * 0.3); m.rotation.z = -s * 0.08 * i; m.castShadow = true; pil.add(m); });
      grp.add(pil);
    }
    const arc = new THREE.Mesh(new THREE.TorusGeometry(W, 0.35, 8, 40, Math.PI), M.ice); arc.position.y = 4.4; arc.scale.y = 0.55; arc.castShadow = true; grp.add(arc);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.8), new THREE.MeshBasicMaterial({ map: gateTexture(g), transparent: true, side: THREE.DoubleSide })); board.position.set(0, 7.2, 0); grp.add(board);
    let portal = null;
    if (!done) {
      portal = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, 7), new THREE.MeshBasicMaterial({ map: PORTAL_TEX.clone(), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(0xa8dcff).multiplyScalar(1.3) }));
      portal.material.map.needsUpdate = true; portal.material.map.repeat.set(10, 1); portal.position.y = 3.5; grp.add(portal);
    }
    // themed decor in front of the gate
    const dz = -12;
    const world = (lx, lz) => ({ x: g.x + (lx * Math.cos(yaw) + lz * Math.sin(yaw)), z: g.z + (-lx * Math.sin(yaw) + lz * Math.cos(yaw)) });
    if (g.id === 'bus') { const b = makeBus(); b.position.set(-6.5, 0, dz); b.rotation.y = 0.35; grp.add(b); const p = world(-6.5, dz); chunk.colliders.push({ x: p.x, z: p.z, r: 3.6 }, { x: p.x + 2.2 * Math.sin(yaw), z: p.z + 2.2 * Math.cos(yaw), r: 3.2 }, { x: p.x - 2.2 * Math.sin(yaw), z: p.z - 2.2 * Math.cos(yaw), r: 3.2 }); }
    if (g.id === 'canoe') { const c = makeCanoe(); c.position.set(-5, 0.2, dz); c.rotation.y = 0.4; grp.add(c); }
    if (g.id === 'scooter') {
      const sc = makeScooter(); sc.position.set(-5.5, 0, dz); sc.rotation.y = 0.5; sc.scale.setScalar(1.5); grp.add(sc);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.4, 8), M.woodDark); post.position.set(-3.2, 0.7, dz - 1); grp.add(post);
      const hm = makeHelmetMesh(); hm.scale.setScalar(1.6); hm.position.set(-3.2, 1.55, dz - 1); grp.add(hm); chunk.ticks.push((t) => { hm.rotation.y = t * 0.9; });
      const p = world(-5.5, dz); chunk.colliders.push({ x: p.x, z: p.z, r: 1.4 });
    }
    chunk.group.add(grp);
    this.gateObjs.set(g.id, { group: grp, portal, gate: g, chunk });
    chunk.ticks.push((t) => { if (portal && portal.parent) { portal.material.map.offset.y = -t * 0.08; portal.material.opacity = 0.7 + 0.15 * Math.sin(t * 2); } });
  }

  openGate(id) {
    const o = this.gateObjs.get(id); if (!o || !o.portal) return;
    o.group.remove(o.portal); o.portal.material.dispose(); o.portal = null;
  }
  gateSpot(g) { return { x: pathX(g.z - 8), z: g.z - 8 }; }

  _buildSea() {
    const { zones } = this.layout, z0 = zones[7].z0 - 80, z1 = zones[8].z1 + 80, zc = (z0 + z1) / 2;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(900, z1 - z0), this.waterMat); m.rotation.x = -Math.PI / 2; m.position.set(pathX(zc), SEA_Y, zc);
    m.frustumCulled = false; this.root.add(m); this.sea = m;
  }

  // ---------- streaming / update ----------
  update(px, pz, dt, t, atmo) {
    this.t = t;
    const lo = Math.floor((pz - 110) / CH), hi = Math.floor((pz + 360) / CH), maxCi = Math.floor(this.layout.length / CH) + 1;
    let built = 0;
    for (let ci = Math.max(0, lo); ci <= Math.min(hi, maxCi); ci++) {
      if (!this.chunks.has(ci) && built < 1) { this._buildChunk(ci); built++; }
    }
    for (const [ci, ch] of this.chunks) {
      if (ci < lo - 1 || ci > hi + 1) { this._disposeChunk(ci, ch); continue; }
      for (const f of ch.ticks) f(t, dt);
    }
    // cards bob & spin
    for (const [, c] of this.cards) {
      const u = c.obj.userData, k = t * 2 + u.phase;
      u.card.position.y = 1.75 + Math.sin(k) * 0.16; u.card.rotation.y = t * 1.1 + u.phase; u.ring.scale.setScalar(1 + 0.12 * Math.sin(k * 1.3));
    }
    this.waterMat.uniforms.uTime.value = t;
    if (atmo) { this.waterMat.uniforms.uSky.value.copy(atmo.cur.hor); this.waterMat.uniforms.uSunDir.value.copy(atmo.skyMat.uniforms.uSunDir.value); this.waterMat.uniforms.uSun.value.copy(atmo.cur.sunC); this.waterMat.uniforms.uDeep.value.copy(atmo.cur.top).multiplyScalar(0.35); }
  }
  prewarm(px, pz) { const lo = Math.floor((pz - 60) / CH), hi = Math.floor((pz + 200) / CH); for (let ci = Math.max(0, lo); ci <= hi; ci++) if (!this.chunks.has(ci)) this._buildChunk(ci); }

  _disposeChunk(ci, ch) {
    this.root.remove(ch.group);
    ch.group.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
    for (const [idx, c] of this.cards) if (c.chunk === ch) this.cards.delete(idx);
    for (const [id, o] of this.gateObjs) if (o.chunk === ch) this.gateObjs.delete(id);
    if (this.homeObj && this.homeObj.chunk === ch) this.homeObj = null;
    this.chunks.delete(ci);
  }

  // ---------- gameplay queries ----------
  collide(p, rad) {
    const ci = Math.floor(p.z / CH);
    for (let k = ci - 1; k <= ci + 1; k++) {
      const ch = this.chunks.get(k); if (!ch) continue;
      for (const c of ch.colliders) {
        const dx = p.x - c.x, dz = p.z - c.z, rr = c.r + rad, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), push = rr - d; p.x += (dx / d) * push; p.z += (dz / d) * push; }
      }
    }
  }
  takeCard(idx) { const c = this.cards.get(idx); if (!c) return null; c.obj.parent && c.obj.parent.remove(c.obj); this.cards.delete(idx); return c; }
  cardNear(px, pz, r) {
    for (const [idx, c] of this.cards) { const dx = c.x - px, dz = c.z - pz; if (dx * dx + dz * dz < r * r) return idx; }
    return 0;
  }
  nearestUnread(px, pz) {
    let best = 0, bd = Infinity;
    for (const c of this.layout.cards) {
      if (!c || c.kind !== 'world' || this.isRead(c.idx)) continue;
      const d = (c.x - px) ** 2 + (c.z - pz) ** 2; if (d < bd) { bd = d; best = c; }
    }
    return best ? { card: best, dist: Math.sqrt(bd) } : null;
  }
  loadedGlows() { const out = []; for (const [, ch] of this.chunks) for (const g of ch.glows) out.push(g); return out; }
}

const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color();
export const PROPS = { PINE, PINE_MAT, ROCKG, ROCK_MAT, CRYSTAL, CRYSTAL_MAT, DRIFT, DRIFT_MAT };
