// Landmarks, vehicles and the water material. Each builder returns
// { group, glow?: {x,y,z,color,intensity,dist}, tick?: (t, dt) => void, colliders?: [{x,z,r}] } in local space.
import * as THREE from 'three';
import { mergeParts, canvasTex } from './util3d.js';
import { createPengu } from './pengu.js';

const std = (color, o = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o }); m.userData.shared = true; return m; };
const basic = (color, o = {}) => { const m = new THREE.MeshBasicMaterial({ color, ...o }); m.userData.shared = true; return m; };
const hot = (hex, k) => new THREE.Color(hex).multiplyScalar(k); // >1 so bloom picks it up

export const M = {
  snow: std(0xf2f6ff, { roughness: 0.9 }),
  snowBlue: std(0xdce8ff, { roughness: 0.9 }),
  ice: std(0xaee0ff, { roughness: 0.18, emissive: 0x2f6fae, emissiveIntensity: 0.35, transparent: true, opacity: 0.88 }),
  wood: std(0x8a5a34), woodDark: std(0x4c2f1b), woodLight: std(0xb98456),
  stone: std(0x8a96ad, { flatShading: true }),
  coal: std(0x15181f), carrot: std(0xff8a2e), scarf: std(0xff5fa8), red: std(0xc8323c), navy: std(0x1d2742),
  glowWarm: basic(hot(0xffc46b, 2.2)), glowWindow: basic(hot(0xffb35c, 2.6)),
  flameA: basic(hot(0xff7a1a, 1.8), { transparent: true, opacity: 0.92 }), flameB: basic(hot(0xffd45c, 2.2), { transparent: true, opacity: 0.95 }),
  crystalB: std(0x7fc4ff, { emissive: 0x3d9bff, emissiveIntensity: 1.5, roughness: 0.2, flatShading: true }),
  crystalP: std(0xe49bff, { emissive: 0xc05cff, emissiveIntensity: 1.5, roughness: 0.2, flatShading: true }),
  crystalK: std(0xff9ccd, { emissive: 0xff5fa8, emissiveIntensity: 1.4, roughness: 0.2, flatShading: true }),
  whale: std(0x2a3f5e, { roughness: 0.55 }),
  jeepBody: std(0xd9453d, { roughness: 0.5 }), jeepTrim: std(0xf6f0e6, { roughness: 0.6 }), tire: std(0x16181d), glass: std(0x9fd6ff, { roughness: 0.1, metalness: 0.3 }),
  canoe: std(0xd9453d, { roughness: 0.55 }), canoeIn: std(0xe9c28e, { roughness: 0.8 }),
};

const G = {
  sphere: new THREE.SphereGeometry(1, 20, 14), box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 14), cone: new THREE.ConeGeometry(1, 1, 8),
  dome: new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), dodeca: new THREE.DodecahedronGeometry(1, 0), torus: new THREE.TorusGeometry(1, 0.2, 8, 24),
};
Object.values(G).forEach((g) => { g.userData.shared = true; });

const mesh = (geo, mat, { p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0], cast = true } = {}) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.scale.set(...(typeof s === 'number' ? [s, s, s] : s)); m.rotation.set(...r); m.castShadow = cast; m.receiveShadow = true; return m;
};

let _glowTex = null;
function glowSprite(color, size) {
  if (!_glowTex) {
    _glowTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: _glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1); return s;
}

// ---------------- water ----------------
const WATER_VS = /* glsl */`
#include <fog_pars_vertex>
varying vec3 vWorld;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATER_FS = /* glsl */`
precision highp float;
#include <fog_pars_fragment>
varying vec3 vWorld;
uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSky; uniform vec3 uSun; uniform vec3 uSunDir;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec2 p = vWorld.xz;
  float t = uTime;
  float w = noise(p * 0.35 + vec2(t * 0.25, t * 0.15)) * 0.6 + noise(p * 0.9 - vec2(t * 0.35, -t * 0.2)) * 0.4;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vec3((w - 0.5) * 0.9, 1.0, (noise(p * 0.5 + 7.0 + t * 0.2) - 0.5) * 0.9));
  float fres = pow(1.0 - clamp(dot(V, N), 0.0, 1.0), 3.0);
  vec3 col = mix(uDeep, uShallow, w * 0.7);
  col = mix(col, uSky, clamp(fres * 0.85 + 0.12, 0.0, 1.0));
  vec3 R = reflect(-V, N);
  float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 140.0);
  float spark = step(0.86, noise(p * 3.2 + t * 0.9)) * 0.25;
  col += uSun * (spec * 1.8 + spark * 0.4);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function makeWaterMaterial({ deep = 0x0b3556, shallow = 0x2a8fb0 } = {}) {
  const m = new THREE.ShaderMaterial({
    vertexShader: WATER_VS, fragmentShader: WATER_FS, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uDeep: { value: new THREE.Color(deep) }, uShallow: { value: new THREE.Color(shallow) }, uSky: { value: new THREE.Color(0xbfd8ff) },
      uSun: { value: new THREE.Color(0xfff0d0) }, uSunDir: { value: new THREE.Vector3(0.3, 0.4, 0.8) },
    }]),
  });
  m.userData.shared = true; return m;
}

// ---------------- vehicles ----------------
export function makeCanoe() {
  const g = new THREE.Group();
  const hull = mesh(G.sphere, M.canoe, { s: [0.62, 0.34, 1.9], p: [0, 0.25, 0] }); g.add(hull);
  const inner = mesh(G.sphere, M.canoeIn, { s: [0.5, 0.26, 1.7], p: [0, 0.38, 0] }); g.add(inner);
  for (const z of [-0.6, 0.55]) g.add(mesh(G.box, M.woodLight, { s: [0.95, 0.07, 0.14], p: [0, 0.5, z], cast: false }));
  const paddle = new THREE.Group(); paddle.add(mesh(G.cyl, M.wood, { s: [0.035, 1.5, 0.035], r: [0, 0, Math.PI / 2.4] })); paddle.add(mesh(G.box, M.woodLight, { s: [0.28, 0.04, 0.5], p: [0.62, -0.32, 0], r: [0, 0, 0.4] }));
  paddle.position.set(0.15, 0.85, 0.2); g.add(paddle); g.userData.paddle = paddle;
  return g;
}

export function makeJeep() {
  const g = new THREE.Group();
  const body = mergeParts([
    { geo: G.box, color: 0xd9453d, pos: [0, 0.75, 0], scale: [1.7, 0.7, 3.2] },
    { geo: G.box, color: 0xd9453d, pos: [0, 1.32, -0.15], scale: [1.55, 0.55, 1.7] },
    { geo: G.box, color: 0xf6f0e6, pos: [0, 1.62, -0.15], scale: [1.6, 0.08, 1.8] },
    { geo: G.box, color: 0x9fd6ff, pos: [0, 1.33, 0.72], scale: [1.4, 0.45, 0.06] },
    { geo: G.box, color: 0xffe9a8, pos: [0.55, 0.8, 1.62], scale: [0.3, 0.2, 0.06] }, { geo: G.box, color: 0xffe9a8, pos: [-0.55, 0.8, 1.62], scale: [0.3, 0.2, 0.06] },
    { geo: G.box, color: 0xf6f0e6, pos: [0, 0.42, 1.65], scale: [1.8, 0.16, 0.2] }, { geo: G.box, color: 0xf6f0e6, pos: [0, 0.42, -1.65], scale: [1.8, 0.16, 0.2] },
  ]);
  const bm = new THREE.Mesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true })); bm.castShadow = true; g.add(bm);
  g.userData.wheels = [];
  for (const [x, z] of [[0.95, 1.05], [-0.95, 1.05], [0.95, -1.05], [-0.95, -1.05]]) {
    const w = new THREE.Group(); w.position.set(x, 0.48, z);
    const t = mesh(G.cyl, M.tire, { s: [0.48, 0.34, 0.48], r: [0, 0, Math.PI / 2] }); w.add(t); w.add(mesh(G.cyl, M.jeepTrim, { s: [0.25, 0.36, 0.25], r: [0, 0, Math.PI / 2], cast: false }));
    g.add(w); g.userData.wheels.push(w);
  }
  g.add(glowSprite(0xfff1c2, 2.2)).position.set(0, 0.8, 2.4);
  return g;
}

export function makeBus() {
  // Pittsburgh Regional Transit look: white body, PRT blue and gold stripes, amber destination sign
  const g = new THREE.Group(), BLUE = 0x0b4f9e, GOLD = 0xffc72c, WHITE = 0xf5f7fa;
  const body = mergeParts([
    { geo: G.box, color: WHITE, pos: [0, 0.95, 0], scale: [2.7, 1.1, 7.6] },
    { geo: G.box, color: BLUE, pos: [0, 0.62, 0], scale: [2.72, 0.42, 7.62] },
    { geo: G.box, color: GOLD, pos: [0, 0.98, 0], scale: [2.73, 0.12, 7.63] },
    { geo: G.box, color: WHITE, pos: [0, 1.42, 0], scale: [2.72, 0.16, 7.62] },
    { geo: G.box, color: 0xe6ebf2, pos: [0, 2.64, 0], scale: [2.8, 0.14, 7.7] },
    { geo: G.box, color: BLUE, pos: [0, 2.74, 0], scale: [2.6, 0.05, 7.5] },
    { geo: G.box, color: WHITE, pos: [0, 2.05, -3.78], scale: [2.7, 1.2, 0.1] },
    { geo: G.box, color: BLUE, pos: [0, 1.2, -3.8], scale: [2.7, 0.4, 0.1] },
    { geo: G.box, color: 0x3a3f4d, pos: [0, 1.52, 0], scale: [2.5, 0.08, 7.3] },
    { geo: G.box, color: 0xff5a5f, pos: [0.9, 1.8, -3.86], scale: [0.35, 0.5, 0.05] }, { geo: G.box, color: 0xff5a5f, pos: [-0.9, 1.8, -3.86], scale: [0.35, 0.5, 0.05] },
    { geo: G.box, color: 0xfff1b8, pos: [0.85, 0.9, 3.84], scale: [0.4, 0.22, 0.06] }, { geo: G.box, color: 0xfff1b8, pos: [-0.85, 0.9, 3.84], scale: [0.4, 0.22, 0.06] },
    { geo: G.box, color: 0x20242c, pos: [0, 0.4, 3.85], scale: [2.6, 0.26, 0.12] },
    ...[-1, 1].flatMap((x) => [-3.6, -1.2, 1.2, 3.6].map((z) => ({ geo: G.box, color: 0xdfe6f2, pos: [x * 1.34, 2.08, z], scale: [0.12, 1.2, 0.12] }))),
    ...[-1, 1].flatMap((x) => [-2.6, -1.2, 0.2].map((z) => ({ geo: G.box, color: 0x2f6fb8, pos: [x * 0.72, 1.82, z], scale: [0.7, 0.55, 0.5] }))),
  ]);
  const bm = new THREE.Mesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true })); bm.castShadow = true; g.add(bm);
  const glass = new THREE.Mesh(G.box, new THREE.MeshStandardMaterial({ color: 0x9fd6ff, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.26, depthWrite: false }));
  glass.scale.set(2.62, 1.1, 7.3); glass.position.y = 2.08; g.add(glass);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.46), new THREE.MeshBasicMaterial({ map: canvasTex(320, 70, (c, w, h) => {
    c.fillStyle = '#10131a'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffb02e'; c.textBaseline = 'middle';
    c.font = '700 54px ui-monospace, Menlo, monospace'; c.textAlign = 'left'; c.fillText('54', 14, h / 2 + 2);
    c.font = '700 21px ui-monospace, Menlo, monospace'; c.fillText('NORTH SIDE-OAKLAND', 98, 24); c.fillText('-SOUTH SIDE', 98, 50);
  }) }));
  sign.position.set(0, 2.46, 3.88); g.add(sign);
  const side = canvasTex(256, 96, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#0b4f9e'; c.font = '700 64px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PRT', w / 2, h / 2); c.fillStyle = '#ffc72c'; c.fillRect(w * 0.2, h - 12, w * 0.6, 7); });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.56), new THREE.MeshBasicMaterial({ map: side, transparent: true })); p.position.set(s * 1.375, 1.0, -0.6); p.rotation.y = s * Math.PI / 2; g.add(p); }
  g.userData.wheels = [];
  for (const [x, z] of [[1.4, 2.5], [-1.4, 2.5], [1.4, -2.4], [-1.4, -2.4]]) {
    const w = new THREE.Group(); w.position.set(x, 0.5, z);
    w.add(mesh(G.cyl, M.tire, { s: [0.5, 0.36, 0.5], r: [0, 0, Math.PI / 2] })); w.add(mesh(G.cyl, M.jeepTrim, { s: [0.28, 0.38, 0.28], r: [0, 0, Math.PI / 2], cast: false }));
    g.add(w); g.userData.wheels.push(w);
  }
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 20), new THREE.MeshStandardMaterial({ color: 0x20242c })); wheel.position.set(-0.62, 2.0, 3.15); wheel.rotation.x = -0.9; g.add(wheel); g.userData.steer = wheel;
  g.userData.seat = new THREE.Vector3(-0.62, 1.56, 2.55);
  g.add(glowSprite(0xfff1c2, 2.4)).position.set(0, 0.9, 4.4);
  return g;
}

// Lawanya's scooter: dark frame, grey grips, red wheels / cable / fender, LED display on the handlebar (matches her real one)
export function makeScooter() {
  const g = new THREE.Group();
  const dark = std(0x3a404c, { roughness: 0.45 }), grey = std(0xa7abb3, { roughness: 0.85 }), red = std(0xe8383d, { roughness: 0.45 }), tire = std(0x1b1d22, { roughness: 0.95 });
  g.add(mesh(G.box, dark, { s: [0.36, 0.08, 1.05], p: [0, 0.3, -0.08] }));
  g.add(mesh(G.box, basic(hot(0xff3b3b, 1.8)), { s: [0.3, 0.025, 0.07], p: [0, 0.255, -0.6], cast: false }));          // rear red light strip
  g.add(mesh(G.box, red, { s: [0.22, 0.05, 0.4], p: [0, 0.58, -0.66], r: [0.25, 0, 0] }));                           // rear fender
  g.add(mesh(G.box, dark, { s: [0.2, 0.035, 0.36], p: [0, 0.57, 0.66], r: [-0.25, 0, 0] }));                         // front fender
  g.userData.wheels = [];
  for (const z of [0.64, -0.66]) {
    const w = new THREE.Group(); w.position.set(0, 0.25, z);
    w.add(mesh(G.cyl, tire, { s: [0.25, 0.11, 0.25], r: [0, 0, Math.PI / 2] }));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 8, 22), red); rim.rotation.y = Math.PI / 2; w.add(rim);
    w.add(mesh(G.cyl, grey, { s: [0.06, 0.13, 0.06], r: [0, 0, Math.PI / 2], cast: false }));
    for (let i = 0; i < 5; i++) w.add(mesh(G.box, grey, { s: [0.04, 0.3, 0.015], r: [(i * Math.PI) / 5, 0, 0], cast: false })); // spokes
    g.add(w); g.userData.wheels.push(w);
  }
  // stem leans back from the front wheel to the handlebar (bar height = Lawanya's flippers; bar is wide so the grips show beside her)
  const BAR_Y = 0.9, BAR_Z = 0.36;
  g.add(mesh(G.cyl, dark, { s: [0.045, 0.6, 0.045], p: [0, 0.62, 0.46], r: [-0.35, 0, 0] }));
  g.add(mesh(G.cyl, dark, { s: [0.035, 1.06, 0.035], p: [0, BAR_Y, BAR_Z], r: [0, 0, Math.PI / 2] }));
  for (const x of [-1, 1]) g.add(mesh(G.cyl, grey, { s: [0.055, 0.22, 0.055], p: [x * 0.46, BAR_Y, BAR_Z], r: [0, 0, Math.PI / 2] }));
  g.add(mesh(G.box, dark, { s: [0.12, 0.035, 0.22], p: [-0.34, BAR_Y + 0.05, BAR_Z + 0.02], r: [0, 0, 0.2] }));       // brake lever
  const cable = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.014, 6, 18), red); cable.position.set(-0.06, 0.66, 0.44); cable.rotation.y = Math.PI / 2; g.add(cable);
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const cx = cv.getContext('2d'); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (v) => { cx.fillStyle = '#05070a'; cx.fillRect(0, 0, 128, 64); cx.fillStyle = '#35ff9a'; cx.font = '700 46px ui-monospace, Menlo, monospace'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(String(Math.round(v)), 64, 34); cx.fillStyle = '#e8383d'; cx.fillRect(10, 56, 108, 4); tex.needsUpdate = true; };
  draw(0);
  g.add(mesh(G.box, dark, { s: [0.2, 0.09, 0.07], p: [0, BAR_Y + 0.07, BAR_Z + 0.03], cast: false }));
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.085), new THREE.MeshBasicMaterial({ map: tex })); disp.position.set(0, BAR_Y + 0.075, BAR_Z - 0.008); disp.rotation.y = Math.PI; g.add(disp);
  g.add(mesh(G.cyl, basic(hot(0xfff1c2, 2.2)), { s: [0.05, 0.03, 0.05], p: [0, 0.75, 0.56], r: [Math.PI / 2, 0, 0], cast: false })); // headlight
  g.userData.setSpeed = draw; g.userData.bar = { y: BAR_Y, z: BAR_Z };
  return g;
}

// ---------------- landmarks ----------------
function signTexture(text) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#b98456'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(80,45,20,${0.06 + (i % 3) * 0.03})`; g.fillRect(0, i * 29 + 6, w, 3); }
    g.strokeStyle = '#5a361d'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
    g.fillStyle = '#fff6e6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = 'rgba(60,30,10,.7)'; g.shadowBlur = 6;
    const lines = text.split('\n'), size = lines.length > 1 ? 58 : 66; g.font = `700 ${size}px "Caveat", "Bradley Hand", "Segoe Print", cursive`;
    lines.forEach((ln, i) => g.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * (size + 6)));
  });
}
export function makeSign(text, scale = 1) {
  const g = new THREE.Group();
  g.add(mesh(G.cyl, M.woodDark, { s: [0.09, 2.6, 0.09], p: [-0.9 * scale, 1.3, 0] })); g.add(mesh(G.cyl, M.woodDark, { s: [0.09, 2.6, 0.09], p: [0.9 * scale, 1.3, 0] }));
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.3 * scale, 1.15 * scale, 0.12), [M.woodDark, M.woodDark, M.woodDark, M.woodDark, new THREE.MeshStandardMaterial({ map: signTexture(text), roughness: 0.8 }), M.woodDark]);
  board.position.y = 2.2 * scale; board.castShadow = true; g.add(board);
  g.add(mesh(G.dome, M.snow, { s: [1.2 * scale, 0.14, 0.2], p: [0, 2.8 * scale, 0], cast: false }));
  return g;
}
const SIGNS = ['Lawanya’s\nTrail ♥', 'Penguin\nCrossing', 'Hot cocoa\nahead ☕', 'Snack\nbreak →', 'Almost\nthere…', 'You are\nso loved', 'Keep going,\nPengu ♥', 'Cold nose,\nwarm heart'];

const B = {};
B.igloo = (ctx) => {
  const g = new THREE.Group(), r = ctx.r || 3.2;
  g.add(mesh(G.dome, M.snow, { s: [r, r * 0.9, r] }));
  g.add(mesh(G.dome, M.snowBlue, { s: [r * 0.5, r * 0.45, r * 0.62], p: [0, 0, r * 0.88] }));
  const door = new THREE.Mesh(new THREE.CircleGeometry(r * 0.26, 18, 0, Math.PI), M.glowWarm); door.position.set(0, 0.02, r * 0.88 + r * 0.62 * 0.5 + 0.02); g.add(door); door.scale.y = 1.15;
  for (let i = 0; i < 3; i++) g.add(mesh(G.torus, M.snowBlue, { s: [r * (0.97 - i * 0.28), r * (0.97 - i * 0.28), 1.5], p: [0, 0.15 + i * r * 0.28, 0], r: [Math.PI / 2, 0, 0], cast: false }));
  return { group: g, glow: { x: 0, y: 1.2, z: r + 1.2, color: 0xffa95a, intensity: 14, dist: 22 }, colliders: [{ x: 0, z: 0, r: r * 0.95 }] };
};
B.snowman = (ctx) => {
  const g = new THREE.Group();
  g.add(mesh(G.sphere, M.snow, { s: 0.95, p: [0, 0.9, 0] })); g.add(mesh(G.sphere, M.snow, { s: 0.68, p: [0, 2.15, 0] })); g.add(mesh(G.sphere, M.snow, { s: 0.48, p: [0, 3.1, 0] }));
  for (const s of [-1, 1]) g.add(mesh(G.sphere, M.coal, { s: 0.07, p: [s * 0.17, 3.2, 0.42], cast: false }));
  g.add(mesh(G.cone, M.carrot, { s: [0.08, 0.5, 0.08], p: [0, 3.08, 0.6], r: [Math.PI / 2, 0, 0] }));
  g.add(mesh(G.torus, M.scarf, { s: [0.5, 0.5, 1.4], p: [0, 2.62, 0], r: [Math.PI / 2, 0, 0.1] }));
  for (const s of [-1, 1]) g.add(mesh(G.cyl, M.woodDark, { s: [0.04, 1.1, 0.04], p: [s * 0.95, 2.35, 0], r: [0, 0, s * 1.1] }));
  g.add(mesh(G.cyl, M.scarf, { s: [0.3, 0.3, 0.3], p: [0, 3.5, 0], cast: false }));
  g.add(mesh(G.sphere, M.snow, { s: 0.1, p: [0, 3.72, 0], cast: false }));
  g.rotation.y = ctx.face;
  return { group: g, colliders: [{ x: 0, z: 0, r: 1.0 }] };
};
B.campfire = () => {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; g.add(mesh(G.dodeca, M.stone, { s: [0.32, 0.24, 0.32], p: [Math.cos(a) * 1.15, 0.15, Math.sin(a) * 1.15] })); }
  for (let i = 0; i < 4; i++) g.add(mesh(G.cyl, M.woodDark, { s: [0.12, 1.5, 0.12], p: [0, 0.3, 0], r: [Math.PI / 2.3, i * Math.PI / 4, 0] }));
  const fl = [mesh(G.cone, M.flameA, { s: [0.5, 1.5, 0.5], p: [0, 0.95, 0], cast: false }), mesh(G.cone, M.flameB, { s: [0.3, 1.0, 0.3], p: [0.05, 0.8, 0], cast: false }), mesh(G.cone, M.flameA, { s: [0.28, 0.9, 0.28], p: [-0.2, 0.7, 0.1], cast: false })];
  fl.forEach((f) => g.add(f));
  for (let i = 0; i < 3; i++) { const a = 0.4 + i * 2.1; g.add(mesh(G.cyl, M.wood, { s: [0.28, 1.5, 0.28], p: [Math.cos(a) * 2.7, 0.3, Math.sin(a) * 2.7], r: [Math.PI / 2, 0, -a + Math.PI / 2] })); }
  g.add(glowSprite(0xff9a3a, 5).translateY(1.4));
  return { group: g, glow: { x: 0, y: 1.4, z: 0, color: 0xff8a2e, intensity: 18, dist: 24 }, colliders: [{ x: 0, z: 0, r: 1.5 }],
    tick: (t) => fl.forEach((f, i) => { f.scale.y = (i === 1 ? 1.0 : 1.5) * (0.85 + 0.25 * Math.sin(t * 11 + i * 2) + 0.1 * Math.sin(t * 23 + i)); f.rotation.y = t * 2 + i; }) };
};
B.penguinFamily = () => {
  const g = new THREE.Group(), kids = [];
  const mom = createPengu({ outfit: 'none', bow: false }); mom.root.position.set(0, 0, 0); mom.root.scale.setScalar(0.95); g.add(mom.root); kids.push(mom);
  [[-1.1, 0.6], [1.0, 0.9], [0.1, 1.5]].forEach(([x, z], i) => { const b = createPengu({ baby: true, outfit: 'none', bow: false }); b.root.position.set(x, 0, z); b.root.rotation.y = (i - 1) * 0.5; g.add(b.root); kids.push(b); });
  kids[0].root.rotation.y = 0.2;
  return { group: g, colliders: [{ x: 0, z: 0.7, r: 1.8 }], tick: (t, dt) => kids.forEach((k, i) => k.update(dt, { moving: 0, t: t + i * 1.3 })) };
};
B.lanternPost = () => {
  const g = new THREE.Group();
  g.add(mesh(G.cyl, M.woodDark, { s: [0.1, 3.4, 0.1], p: [0, 1.7, 0] }));
  g.add(mesh(G.box, M.glowWarm, { s: [0.5, 0.65, 0.5], p: [0, 3.5, 0], cast: false }));
  g.add(mesh(G.cone, M.woodDark, { s: [0.45, 0.35, 0.45], p: [0, 3.95, 0], r: [0, Math.PI / 4, 0] })); g.add(mesh(G.dome, M.snow, { s: [0.4, 0.12, 0.4], p: [0, 4.1, 0], cast: false }));
  g.add(glowSprite(0xffc46b, 4.2).translateY(3.5));
  return { group: g, glow: { x: 0, y: 3.4, z: 0, color: 0xffb35c, intensity: 7, dist: 15 } };
};
B.iceSculpture = () => {
  const g = new THREE.Group(), s = new THREE.Shape();
  s.moveTo(0, -1); s.bezierCurveTo(-1.6, 0.1, -1.1, 1.4, 0, 0.7); s.bezierCurveTo(1.1, 1.4, 1.6, 0.1, 0, -1);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.55, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 18 }); geo.center();
  const h = new THREE.Mesh(geo, M.ice); h.scale.setScalar(1.15); h.position.y = 3.2; h.castShadow = true; g.add(h);
  g.add(mesh(G.cyl, M.snowBlue, { s: [1.2, 1.2, 1.2], p: [0, 0.6, 0] })); g.add(mesh(G.cyl, M.snow, { s: [0.8, 1.1, 0.8], p: [0, 1.6, 0] }));
  g.add(glowSprite(0x8fd6ff, 4.5).translateY(3.2));
  return { group: g, colliders: [{ x: 0, z: 0, r: 1.3 }], glow: { x: 0, y: 3.2, z: 0, color: 0x7fcfff, intensity: 8, dist: 14 }, tick: (t) => { h.rotation.y = t * 0.6; h.position.y = 3.2 + Math.sin(t * 1.4) * 0.12; } };
};
B.woodSign = (ctx) => { const g = makeSign(SIGNS[ctx.i % SIGNS.length]); g.rotation.y = ctx.face; return { group: g, colliders: [{ x: 0, z: 0, r: 1.2 }] }; };
B.skateSign = (ctx) => { const g = makeSign('Skating\nthis way ⛸'); g.rotation.y = ctx.face; return { group: g, colliders: [{ x: 0, z: 0, r: 1.2 }] }; };
B.bench = (ctx) => {
  const g = new THREE.Group();
  g.add(mesh(G.box, M.woodLight, { s: [2.4, 0.14, 0.8], p: [0, 0.75, 0] })); g.add(mesh(G.box, M.woodLight, { s: [2.4, 0.7, 0.12], p: [0, 1.2, -0.38], r: [-0.12, 0, 0] }));
  for (const x of [-1, 1]) g.add(mesh(G.box, M.woodDark, { s: [0.12, 0.75, 0.7], p: [x * 1.05, 0.38, 0] }));
  g.add(mesh(G.box, M.red, { s: [1.4, 0.1, 0.62], p: [-0.3, 0.86, 0], cast: false }));
  for (const x of [0.65, 0.95]) g.add(mesh(G.cyl, M.snow, { s: [0.1, 0.16, 0.1], p: [x, 0.9, 0.05], cast: false }));
  g.add(mesh(G.dome, M.snow, { s: [1.1, 0.12, 0.45], p: [0.55, 0.82, 0], cast: false }));
  g.rotation.y = ctx.face;
  return { group: g, colliders: [{ x: 0, z: 0, r: 1.3 }] };
};
B.crystalCluster = (ctx) => {
  const g = new THREE.Group(), mats = [M.crystalB, M.crystalP, M.crystalK, M.crystalB];
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4 + ctx.i, d = i === 0 ? 0 : 0.6 + (i % 3) * 0.45, h = i === 0 ? 3.4 : 1.2 + (i * 0.37 % 1.6);
    g.add(mesh(new THREE.ConeGeometry(0.34 + (i % 2) * 0.1, h, 6), mats[i % 4], { p: [Math.cos(a) * d, h / 2 - 0.1, Math.sin(a) * d], r: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35] }));
  }
  g.add(glowSprite(0x9ab8ff, 5).translateY(1.6));
  return { group: g, colliders: [{ x: 0, z: 0, r: 1.5 }], glow: { x: 0, y: 1.8, z: 0, color: 0x8f9bff, intensity: 14, dist: 18 } };
};
B.flagCairn = (ctx) => {
  const g = new THREE.Group();
  [[0, 0.35, 0, 1.0], [0.1, 0.9, 0, 0.75], [-0.05, 1.35, 0.05, 0.5]].forEach(([x, y, z, s]) => g.add(mesh(G.dodeca, M.stone, { s: [s, s * 0.7, s], p: [x, y, z] })));
  g.add(mesh(G.cyl, M.woodLight, { s: [0.05, 3.2, 0.05], p: [0, 3.1, 0] }));
  const flagTex = canvasTex(128, 80, (c, w, h) => { c.fillStyle = '#ff5fa8'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '700 54px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('♥', w / 2, h / 2 + 3); });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.95), new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.9 })); flag.position.set(0.8, 4.2, 0); flag.castShadow = true; g.add(flag);
  return { group: g, colliders: [{ x: 0, z: 0, r: 1.1 }], tick: (t) => { flag.rotation.y = Math.sin(t * 3) * 0.25; flag.scale.x = 1 + Math.sin(t * 5) * 0.04; } };
};
B.cabin = (ctx) => {
  const g = new THREE.Group();
  g.add(mesh(G.box, M.wood, { s: [5.4, 2.9, 4.4], p: [0, 1.45, 0] }));
  for (let i = 0; i < 5; i++) g.add(mesh(G.box, M.woodDark, { s: [5.5, 0.07, 4.5], p: [0, 0.4 + i * 0.58, 0], cast: false }));
  g.add(mesh(G.cone, M.woodDark, { s: [4.5, 1.9, 4.5], p: [0, 3.85, 0], r: [0, Math.PI / 4, 0] })); g.add(mesh(G.cone, M.snow, { s: [4.6, 1.2, 4.6], p: [0, 4.2, 0], r: [0, Math.PI / 4, 0], cast: false }));
  g.add(mesh(G.box, M.stone, { s: [0.7, 1.9, 0.7], p: [1.5, 4.2, -1], cast: true })); g.add(mesh(G.dome, M.snow, { s: [0.6, 0.18, 0.6], p: [1.5, 5.15, -1], cast: false }));
  g.add(mesh(G.box, M.woodDark, { s: [1.0, 1.9, 0.1], p: [0, 0.95, 2.22] })); g.add(mesh(G.sphere, M.glowWarm, { s: 0.07, p: [0.3, 1, 2.3], cast: false }));
  for (const x of [-1.7, 1.7]) g.add(mesh(G.box, M.glowWindow, { s: [0.9, 0.8, 0.08], p: [x, 1.7, 2.22], cast: false }));
  g.add(mesh(G.box, M.red, { s: [1.3, 0.1, 0.5], p: [0, 1.15, 2.5], cast: false }));
  g.add(glowSprite(0xffb35c, 5).translateZ(2.8).translateY(1.5));
  g.rotation.y = ctx.face;
  return { group: g, colliders: [{ x: 0, z: 0, r: 3.4 }], glow: { x: 0, y: 1.6, z: 3.2, color: 0xffa94f, intensity: 14, dist: 22 } };
};
B.dock = (ctx) => {
  const g = new THREE.Group();
  if (ctx.pond) { const pond = new THREE.Mesh(new THREE.CircleGeometry(9, 30), ctx.waterMat); pond.rotation.x = -Math.PI / 2; pond.position.set(0, 0.07, 6); pond.userData.pond = true; g.add(pond); }
  for (let i = 0; i < 7; i++) g.add(mesh(G.box, M.woodLight, { s: [2.0, 0.12, 0.55], p: [0, 0.55, 1.6 + i * 0.62], cast: true }));
  for (const x of [-1, 1]) for (let i = 0; i < 4; i++) g.add(mesh(G.cyl, M.woodDark, { s: [0.1, 1.4, 0.1], p: [x * 1.0, 0.45, 1.8 + i * 1.3] }));
  const c = makeCanoe(); c.position.set(2.6, 0.18, 4.8); c.rotation.y = 0.2; g.add(c);
  g.rotation.y = ctx.face + Math.PI;
  return { group: g, colliders: [], tick: (t) => { c.position.y = 0.2 + Math.sin(t * 1.7) * 0.04; c.rotation.z = Math.sin(t * 1.3) * 0.04; } };
};
B.whaleTail = () => {
  const g = new THREE.Group(), tail = new THREE.Group();
  tail.add(mesh(G.cyl, M.whale, { s: [0.55, 4.5, 0.55], p: [0, 1.5, 0] }));
  for (const s of [-1, 1]) tail.add(mesh(G.sphere, M.whale, { s: [2.4, 0.2, 1.0], p: [s * 1.9, 4.0, 0], r: [0, s * -0.3, s * 0.35] }));
  g.add(tail);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.9, 28), new THREE.MeshBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; g.add(ring);
  return { group: g, tick: (t) => { const k = (Math.sin(t * 0.45) + 1) / 2; tail.position.y = -4.6 + k * 4.6; tail.rotation.z = Math.sin(t * 0.9) * 0.14; ring.scale.setScalar(0.8 + k * 1.6); ring.material.opacity = 0.5 * (1 - k * 0.6); } };
};

export function buildLandmark(type, ctx) {
  const b = B[type] || B.lanternPost; return b(ctx);
}

// Big Pengu's home: large igloo, string lights, cocoa, and Big Pengu waiting on his own scooter, waving. (Group faces +z.)
export function buildHome() {
  const g = new THREE.Group();
  const ig = B.igloo({ r: 5.4 }); g.add(ig.group);
  const big = createPengu({ big: true });
  const sc = makeScooter(); sc.scale.setScalar(1.35); sc.position.set(4.2, 0, 8.2); sc.rotation.y = 0.35; g.add(sc);   // his scooter, turned a little towards whoever arrives
  big.root.position.set(0, 0.34, 0); big.root.scale.setScalar(0.7); sc.add(big.root);
  sc.userData.setSpeed(0);
  const bulbs = [];
  for (let i = 0; i < 18; i++) { const a = -Math.PI * 0.42 + (i / 17) * Math.PI * 0.84, r = 5.7; const col = [0xff5fa8, 0xffd54a, 0x8fd6ff][i % 3];
    const b = mesh(G.sphere, basic(hot(col, 2.4)), { s: 0.16, p: [Math.sin(a) * r * 0.98, 3.3 + Math.cos(a * 2.4) * 0.5 + 1.6 * Math.cos(a), Math.cos(a) * r * 0.98 - 0.3], cast: false }); g.add(b); bulbs.push(b); }
  g.add(mesh(G.cyl, M.woodLight, { s: [0.9, 0.9, 0.9], p: [-3.4, 0.45, 8.0] }));
  for (const x of [-3.7, -3.1]) g.add(mesh(G.cyl, M.snow, { s: [0.13, 0.2, 0.13], p: [x, 1.0, 8.0], cast: false }));
  g.add(glowSprite(0xffb35c, 9).translateY(1.8).translateZ(7));
  let paused = false;
  return { group: g, big, scooter: sc, glow: { x: 0, y: 2.0, z: 8.5, color: 0xffa95a, intensity: 26, dist: 34 }, colliders: [{ x: 0, z: 0, r: 5.0 }], setPaused(v) { paused = v; },
    tick: (t, dt) => {
      if (!paused) { big.update(dt, { moving: 0, waving: true, t }); big.flips[0].rotation.x = -1.2; big.flips[0].rotation.z = -0.45; } // right flipper waves, left holds the handlebar
      bulbs.forEach((b, i) => { b.scale.setScalar(0.16 * (0.85 + 0.25 * Math.sin(t * 3 + i))); });
    } };
}
