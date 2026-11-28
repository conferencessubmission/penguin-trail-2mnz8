// Atmosphere: sky dome (gradient, sun, stars, aurora), fog, sun/hemisphere lights and snowfall.
// Lighting is interpolated along the trail between zone presets (see ZONES in config.js).
import * as THREE from 'three';
import { ZONES } from './config.js';
import { zoneBlend } from './layout.js';

const SKY_VS = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FS = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom; uniform vec3 uSunDir; uniform vec3 uSunColor;
uniform float uStars; uniform float uAurora; uniform float uTime; uniform float uSunGlow;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = hash(i); float b = hash(i + vec2(1.0, 0.0)); float c = hash(i + vec2(0.0, 1.0)); float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
  col = mix(col, uBottom, 1.0 - smoothstep(-0.3, 0.0, h));

  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunColor * (pow(sd, 5.0) * 0.30 + pow(sd, 90.0) * 0.55 + pow(sd, 900.0) * 3.0) * uSunGlow;

  if (uStars > 0.001 && h > -0.02) {
    float lat = asin(clamp(d.y, -1.0, 1.0));
    vec2 uv = vec2(atan(d.z, d.x) * max(cos(lat), 0.25), lat) * 90.0;
    vec2 cell = floor(uv); vec2 f = fract(uv);
    float r = hash(cell);
    vec2 jit = vec2(hash(cell + 1.7), hash(cell + 9.2)) * 0.6 + 0.2;
    float dist = length(f - jit);
    float tw = 0.55 + 0.45 * sin(uTime * (1.0 + r * 3.0) + r * 40.0);
    float star = (1.0 - smoothstep(0.0, 0.09, dist)) * step(0.9, r) * tw;
    float fadeLow = smoothstep(-0.02, 0.18, h);
    col += vec3(0.85, 0.9, 1.0) * star * uStars * fadeLow * 1.6;
    col += vec3(0.25, 0.3, 0.55) * pow(fbm(uv * 0.06 + 3.0), 3.0) * 0.5 * uStars * fadeLow; // faint milky haze
  }

  if (uAurora > 0.001 && h > 0.03) {
    vec2 q = d.xz / (d.y + 0.3);
    float t = uTime * 0.04;
    float w = fbm(q * 1.1 + vec2(t, t * 0.6));
    float ribbon = 1.0 - smoothstep(0.0, 0.32, abs(q.y * 0.7 + (w - 0.5) * 1.5 - 0.15));
    float rays = 0.55 + 0.45 * sin(q.x * 13.0 + fbm(q * 3.5 + t * 3.0) * 7.0);
    float fade = smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.45, 0.98, h));
    vec3 ac = mix(vec3(0.10, 1.00, 0.55), vec3(0.50, 0.30, 1.00), smoothstep(0.12, 0.65, h));
    col += ac * ribbon * rays * fade * uAurora * 0.75;
  }

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SNOW_VS = /* glsl */`
attribute float aRand;
uniform float uTime; uniform vec3 uCam; uniform float uIntensity; uniform float uSize; uniform float uPR;
varying float vA;
void main() {
  vec3 box = vec3(70.0, 36.0, 70.0);
  vec3 p = position;
  p.y -= uTime * (2.0 + aRand * 2.5);
  p.x += sin(uTime * 0.6 + aRand * 40.0) * 1.2 + uTime * 0.9;
  p.z += cos(uTime * 0.5 + aRand * 25.0) * 1.0;
  p = mod(p - uCam + box * 0.5, box) - box * 0.5 + uCam;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float on = step(aRand, uIntensity);
  gl_PointSize = min(on * uSize * uPR * (0.6 + aRand) * (260.0 / max(1.0, -mv.z)), 14.0 * uPR);
  vA = on * (0.5 + 0.4 * aRand) * smoothstep(1.5, 8.0, -mv.z);
}`;
const SNOW_FS = /* glsl */`
precision mediump float;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(1.0, 1.0, 1.0, vA * (1.0 - smoothstep(0.15, 0.5, d)));
}`;

const c = (h) => new THREE.Color(h);
const _tmp = new THREE.Color();

export class Atmosphere {
  constructor(scene, layout, { quality = 'high' } = {}) {
    this.scene = scene; this.layout = layout; this.quality = quality;
    this.presets = ZONES.map((z) => ({ ...z.sky, topC: c(z.sky.top), horC: c(z.sky.horizon), fogC: c(z.sky.fog), sunC: c(z.sky.sunColor), hemiSkyC: c(z.sky.hemiSky), hemiGroundC: c(z.sky.hemiGround) }));
    this.cur = { top: new THREE.Color(), hor: new THREE.Color(), fog: new THREE.Color(), sunC: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color() };
    this.bloom = 0.5; this.snow = 0; this.aurora = 0; this.stars = 0; this.nightOverride = 0; // nightOverride: forces a clear starry sky (stargazing)

    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uBottom: { value: new THREE.Color(0x0a1224) }, uSunDir: { value: new THREE.Vector3(0, 0.3, 1) },
        uSunColor: { value: new THREE.Color() }, uStars: { value: 0 }, uAurora: { value: 0 }, uTime: { value: 0 }, uSunGlow: { value: 1 },
      },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), this.skyMat); this.sky.renderOrder = -10; this.sky.frustumCulled = false; scene.add(this.sky);

    scene.fog = new THREE.FogExp2(0xbfd8ff, 0.008);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.9); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5); scene.add(this.sun); scene.add(this.sun.target);
    const sh = quality === 'low' ? 1024 : 2048;
    if (quality !== 'off') {
      this.sun.castShadow = true; this.sun.shadow.mapSize.set(sh, sh);
      const cam = this.sun.shadow.camera; cam.left = -46; cam.right = 46; cam.top = 46; cam.bottom = -46; cam.near = 1; cam.far = 320;
      this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.6;
    }

    // snowfall
    const N = quality === 'low' ? 900 : 2200, pos = new Float32Array(N * 3), rnd = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 70; pos[i * 3 + 1] = Math.random() * 36; pos[i * 3 + 2] = (Math.random() - 0.5) * 70; rnd[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    this.snowMat = new THREE.ShaderMaterial({ vertexShader: SNOW_VS, fragmentShader: SNOW_FS, transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uIntensity: { value: 0.2 }, uSize: { value: 5.5 }, uPR: { value: 1 } } });
    this.snowPts = new THREE.Points(g, this.snowMat); this.snowPts.frustumCulled = false; scene.add(this.snowPts);
  }

  setPixelRatio(pr) { this.snowMat.uniforms.uPR.value = pr; }

  // blend two zone presets by t and push into the scene
  update(z, camera, focus, time, dt) {
    const { a, b, t } = zoneBlend(this.layout, z), A = this.presets[a], B = this.presets[b], L = (x, y) => x + (y - x) * t;
    const cur = this.cur;
    cur.top.copy(A.topC).lerp(B.topC, t); cur.hor.copy(A.horC).lerp(B.horC, t); cur.fog.copy(A.fogC).lerp(B.fogC, t);
    cur.sunC.copy(A.sunC).lerp(B.sunC, t); cur.hemiSky.copy(A.hemiSkyC).lerp(B.hemiSkyC, t); cur.hemiGround.copy(A.hemiGroundC).lerp(B.hemiGroundC, t);
    const sunEl = L(A.sunEl, B.sunEl), sunAz = L(A.sunAz, B.sunAz);
    let stars = L(A.stars, B.stars), aurora = L(A.aurora, B.aurora), snow = L(A.snow, B.snow);
    let fogD = L(A.fogDensity, B.fogDensity), sunInt = L(A.sunInt, B.sunInt), hemiInt = L(A.hemiInt, B.hemiInt);
    this.bloom = L(A.bloom, B.bloom);

    // stargazing: pull everything towards a deep clear night
    const n = this.nightOverride;
    if (n > 0.001) {
      stars = stars + (1 - stars) * n; aurora = aurora + (0.9 - aurora) * n; snow *= (1 - n * 0.8); fogD *= (1 - 0.45 * n);
      cur.top.lerp(_tmp.setHex(0x02030d), n); cur.hor.lerp(_tmp.setHex(0x10244a), n); cur.fog.lerp(_tmp.setHex(0x08122a), n);
      sunInt *= (1 - 0.5 * n); this.bloom += 0.2 * n;
    }
    this.stars = stars; this.aurora = aurora; this.snow = snow;

    const u = this.skyMat.uniforms; u.uTop.value.copy(cur.top); u.uHorizon.value.copy(cur.hor); u.uSunColor.value.copy(cur.sunC);
    u.uStars.value = stars; u.uAurora.value = aurora; u.uTime.value = time;
    const el = THREE.MathUtils.degToRad(sunEl), az = THREE.MathUtils.degToRad(sunAz);
    u.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    u.uSunGlow.value = THREE.MathUtils.smoothstep(sunEl, -8, 4) * (1 - n);
    this.sky.position.copy(camera.position);

    this.scene.fog.color.copy(cur.fog); this.scene.fog.density = fogD;
    this.hemi.color.copy(cur.hemiSky); this.hemi.groundColor.copy(cur.hemiGround); this.hemi.intensity = hemiInt;
    // light direction: never from below the horizon (moonlight when the sun is down)
    const lel = THREE.MathUtils.degToRad(Math.max(sunEl, 24)), lx = Math.sin(az) * Math.cos(lel), ly = Math.sin(lel), lz = Math.cos(az) * Math.cos(lel);
    this.sun.color.copy(cur.sunC); this.sun.intensity = sunInt;
    this.sun.position.set(focus.x + lx * 120, focus.y + ly * 120, focus.z + lz * 120); this.sun.target.position.copy(focus); this.sun.target.updateMatrixWorld();

    this.snowMat.uniforms.uTime.value = time; this.snowMat.uniforms.uCam.value.copy(camera.position); this.snowMat.uniforms.uIntensity.value = snow;
    this.snowPts.visible = snow > 0.01;
  }

  dispose() {
    this.sky.geometry.dispose(); this.skyMat.dispose(); this.snowPts.geometry.dispose(); this.snowMat.dispose();
    if (this.sun.shadow && this.sun.shadow.map) this.sun.shadow.map.dispose();
    this.scene.remove(this.sky, this.snowPts, this.hemi, this.sun, this.sun.target);
  }
}
