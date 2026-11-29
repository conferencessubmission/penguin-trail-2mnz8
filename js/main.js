// Pengu's Glacier Walk: boot, game loop and state machine.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG, ZONES, GATES, dressColor } from './config.js';
import { buildLayout, pathX, pathYaw, zoneIndexAt } from './layout.js';
import { SaveStore, makeCardIds } from './state.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { UI } from './ui.js';
import { ConstellationView } from './constellation.js';
import { Atmosphere } from './sky.js';
import { World } from './world.js';
import { createPengu } from './pengu.js';
import { Bursts } from './fx.js';
import { createMiniGame } from './minigames/index.js';
import { heroEmoji } from './art.js';

const params = new URLSearchParams(location.search);
const ui = new UI();
const seenErrors = new Set();
// The red error box is a developer aid: only on your own computer / local network (or with ?debug). She never sees it.
const DEV = ['localhost', '127.0.0.1'].includes(location.hostname) || /^(192\.168|10)\./.test(location.hostname || '') || params.has('debug');
const report = (msg) => { if (seenErrors.has(msg)) return; seenErrors.add(msg); console.error(msg); if (DEV) ui.showError(msg); };
addEventListener('error', (e) => {
  if (!e.filename && !e.lineno) { console.warn('ignored an error from another website\'s script (the YouTube player):', e.message); return; } // browsers hide the details of those ("Script error.")
  report(`${e.message}  (${(e.filename || '').split('/').pop()}:${e.lineno})`);
});
addEventListener('unhandledrejection', (e) => { const r = e.reason; if (r && !(r.stack || r.message)) { console.warn('ignored a rejected promise with no details', r); return; } report('Promise: ' + ((r && (r.stack || r.message)) || r)); });
window.__pengu = {}; // lets index.html know the module graph loaded

const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const damp = (k, dt) => 1 - Math.exp(-k * dt);

let testMode = false, data, cards, N, layout, save, input, audio, world, atmo, renderer, composer, renderPass, bloomPass, scene, camera, pengu, bursts, constellation, quality;
let state = 'boot'; // boot | start | play | card | stars | menu | mini | ending
let time = 0, lastZone = -1, camYaw = 0, lieStart = 0, starsShown = false, mini = null, miniGateId = null, stateBeforeMenu = 'play', ending = null;
const player = { x: 0, z: 8, gy: 0, hop: 0, vy: 0, vx: 0, vz: 0, yaw: 0, stepT: 0 };
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpV = new THREE.Vector3();
let glowLights = [], glowSrc = [];

async function boot() {
  ui.setLoading('Reading your reasons…', 0.1);
  data = await (await fetch(CONFIG.dataUrl, { cache: 'no-cache' })).json();
  cards = data.cards; N = cards.length; layout = buildLayout(N);
  // test shortcuts must NEVER touch the real saved game: any of them switches saving off entirely
  testMode = params.has('fresh') || params.has('read') || params.get('gates') === 'all' || params.has('ride');
  save = new SaveStore(makeCardIds(cards), testMode ? null : undefined);
  if (params.has('read')) save.debugRead(+params.get('read'));
  if (params.get('gates') === 'all') GATES.forEach((g) => { save.data.gates[g.id] = 'done'; });
  input = new Input(); audio = new GameAudio(); audio.muted = !!save.data.settings.muted;

  const touch = matchMedia('(pointer: coarse)').matches, pref = params.get('q') || save.data.settings.quality;
  quality = pref === 'auto' ? (touch ? 'low' : 'high') : pref;

  ui.setLoading('Building the glacier…', 0.3);
  const canvas = document.getElementById('game');
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'high', powerPreference: 'high-performance' }); }
  catch (e) { ui.setLoading('This browser can’t run WebGL, so the glacier can’t load. Try Chrome or Safari.', 0); return; }
  renderer.debug.onShaderError = (gl, program, vs, fs) => report('Shader error: ' + (gl.getProgramInfoLog(program) || '').slice(0, 400));
  const pr = Math.min(devicePixelRatio || 1, quality === 'high' ? 2 : 1.5);
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); renderer.setClearColor(0x0b1a33);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.3, 1800);
  if (quality === 'high') {
    try {
      const rt = new THREE.WebGLRenderTarget(innerWidth * pr, innerHeight * pr, { type: THREE.HalfFloatType, samples: 4 });
      composer = new EffectComposer(renderer, rt); composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight);
      renderPass = new RenderPass(scene, camera); composer.addPass(renderPass);
      bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.6, 0.88); composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    } catch (e) { report('Post-processing unavailable, using simple rendering.'); composer = null; }
  }

  atmo = new Atmosphere(scene, layout, { quality }); atmo.setPixelRatio(pr);
  ui.setLoading('Planting trees…', 0.5);
  world = new World(scene, layout, { quality, isRead: (n) => save.isRead(n), gateDone: (id) => save.gateDone(id), emojiFor: (n) => heroEmoji(cards[n - 1]) });
  pengu = createPengu({ dress: dressColor(save.progress) }); scene.add(pengu.root);
  bursts = new Bursts(scene);
  for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffaa55, 0, 20, 2); scene.add(l); glowLights.push(l); glowSrc.push(null); }

  constellation = new ConstellationView({
    root: ui.e.starsView, canvas: ui.e.starsCanvas, tip: ui.e.starsTip, total: N, isRead: (n) => save.isRead(n), emojiFor: (n) => heroEmoji(cards[n - 1]), onPick: (n) => { if (state === 'stars' && !ui.cardOpen) readFromStars(n, false); },
    hintFor: (n) => { const c = layout.cards[n]; if (!c) return ''; if (c.kind === 'reward') { const g = GATES.find((x) => x.id === c.gate); return `in the “${g.title}” chest`; } return `somewhere in the ${ZONES[c.zone].name}`; },
  });

  placePlayer();
  ui.setLoading('Almost there…', 0.8);
  world.prewarm(player.x, player.z); await new Promise((r) => setTimeout(r, 50));
  updateCamera(1, true); atmo.update(player.z, camera, tmpV.set(player.x, player.gy, player.z), 0, 0);
  wire();
  ui.setLoading('', 1); ui.hideLoading();
  let intro = ''; try { const r = await fetch(CONFIG.introUrl, { cache: 'no-cache' }); intro = r.ok ? await r.text() : ''; } catch (e) { /* optional */ }
  const has = save.count > 0 || save.data.stage !== 'new';
  state = 'start';
  ui.showStart({
    name: CONFIG.herName, hasSave: has, count: save.count, total: N, ribbon: data.placeholder ? 'DEMO CONTENT · run tools/build_content.py' : (testMode ? 'TEST MODE · nothing is saved' : ''), intro,
    onStart: () => { audio.start(); if (params.has('ride')) begin(true); else ui.showIntro(() => begin(true)); }, onContinue: () => begin(false),
  });
  ui.setMusicIcon(audio.muted); ui.setCount(save.count, N, false);
  addEventListener('resize', onResize); onResize();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !params.has('fresh')) navigator.serviceWorker.register('sw.js').catch(() => {});
  addEventListener('pagehide', () => save.save()); document.addEventListener('visibilitychange', () => { if (document.hidden) save.save(); });
  requestAnimationFrame(frame);
  Object.defineProperties(window.__pengu, { // handy for debugging in the console: __pengu.player, __pengu.save ...
    state: { get: () => state }, mini: { get: () => mini }, prompt: { get: () => currentPrompt }, ending: { get: () => ending }, constellation: { get: () => constellation }, fin: { get: () => fin },
  });
  Object.assign(window.__pengu, { player, save, world, layout, ui, input, audio, atmo, cards, tick, pengu });
}

// "Reasons 9–16": which of the reasons are scattered through this stretch of the glacier
function zoneLabel(zi) { const c = layout.zones[zi].cards; return !c.length ? '' : (c.length === 1 ? `Reason ${c[0]}` : `Reasons ${c[0]}–${c[c.length - 1]}`); }

function placePlayer() {
  let x, z, p = save.getPos();
  if (params.has('z')) { z = +params.get('z'); x = pathX(z); }
  else if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) { x = p.x; z = p.z; }
  else {
    const nxt = world ? world.nearestUnread(0, 0) : null; const first = nxt ? nxt.card : layout.cards.find((c) => c && c.kind === 'world');
    z = save.count > 0 && first ? Math.max(8, first.z - 12) : 8; x = pathX(z);
  }
  z = Math.max(0, Math.min(z, layout.length - 6));
  player.x = x; player.z = z; player.gy = world.heightAt(x, z); player.yaw = pathYaw(z); camYaw = pathYaw(z);
}

function begin(fresh) {
  audio.start(); audio.setMuted(audio.muted);
  state = 'play'; ui.showHud(true); input.clear();
  ui.setCount(save.count, N, false); ui.setMusicIcon(audio.muted);
  if (save.data.stage === 'new') save.setStage('playing');
  lastZone = -1;
  const rideGate = params.get('ride') && layout.gates.find((x) => x.id === params.get('ride')); // test shortcut: ?ride=bus | canoe | scooter
  if (rideGate) setTimeout(() => { if (state === 'play') launchGate(rideGate); }, 400);
  else if (fresh) setTimeout(() => ui.toast('Walk into a glowing card to read it ♥  (Shift to run, U to look at the stars)', 6500), 1800);
  else setTimeout(() => ui.toast(`Welcome back, ${CONFIG.herName} ♥`, 2800), 600);
}

// ---------------- input wiring ----------------
function wire() {
  input.on('jump', () => { if (state === 'play' && player.hop <= 0.02) { player.vy = 6.4; audio.jump(); } });
  input.on('interact', () => { if (state === 'play') interact(); });
  input.on('a', () => { if (state === 'play') { if (currentPrompt) interact(); else if (player.hop <= 0.02) { player.vy = 6.4; audio.jump(); } } });
  input.on('confirm', () => { if (ui.cardOpen) ui.nextCard(); else if (state === 'stars' && constellation.visible) readNextUnread(true); });
  input.on('stars', () => toggleStars());
  input.on('menu', () => {
    if (ui.cardOpen) { ui.nextCard(true); return; }
    if (state === 'stars') { toggleStars(); return; }
    if (state === 'menu') { closeMenu(); return; }
    if (state === 'play') openMenu();
  });
  input.on('mute', () => toggleMusic());
  input.on('k1', () => { if (state === 'choice') ui.e.chHug.onclick && ui.e.chHug.onclick(); });
  input.on('k2', () => { if (state === 'choice') ui.e.chKiss.onclick && ui.e.chKiss.onclick(); });
  input.on('k3', () => { if (state === 'choice') ui.e.chBoth.onclick && ui.e.chBoth.onclick(); });
  ui.e.btnMenu.onclick = () => { if (state === 'menu') closeMenu(); else if (state === 'play' || state === 'stars') openMenu(); };
  ui.e.btnMusic.onclick = () => toggleMusic();
  ui.e.btnStarsTop.onclick = () => toggleStars();
  ui.e.starsClose.onclick = () => toggleStars();
  ui.e.starsNext.onclick = () => { if (state === 'stars' && !ui.cardOpen) readNextUnread(true); };
  ui.e.starsHome.onclick = () => goHome();
  ui.e.miniSkip.onclick = () => finishMini('skipped');
}

function toggleMusic() { const m = audio.toggleMute(); save.setSetting('muted', m); ui.setMusicIcon(m); }

function openMenu() {
  stateBeforeMenu = state; state = 'menu'; input.clear(); if (starsShown) constellation.hide();
  ui.openMenu({
    quality: () => save.data.settings.quality, muted: () => audio.muted, persistent: () => save.persistent,
    resume: () => closeMenu(), stars: () => { closeMenu(); if (state === 'play') toggleStars(); },
    toggleMusic: () => toggleMusic(),
    cycleQuality: () => { const order = ['auto', 'high', 'low'], cur = save.data.settings.quality, nx = order[(order.indexOf(cur) + 1) % 3]; save.setSetting('quality', nx); ui.toast('Graphics change applies on the next launch', 2600); setTimeout(() => location.reload(), 1400); return nx; },
    getCode: () => save.exportCode(),
    loadCode: (code) => { const r = save.importCode(code); if (r.ok && r.added > 0) setTimeout(() => location.reload(), 1300); return r; },
    reset: () => { save.reset(); location.reload(); },
  });
}
function closeMenu() { ui.closeMenu(); state = stateBeforeMenu === 'stars' ? 'play' : stateBeforeMenu; if (stateBeforeMenu === 'stars') { atmo.nightOverride = 0; } }

// ---------------- stargazing ----------------
function toggleStars() {
  if (state === 'play') {
    state = 'stars'; input.clear(); ui.prompt(null); lieStart = time; starsShown = false; ui.showHud(true); audio.pop();
    save.markStarsSeen(); ui.setStarsCount(save.count, N); refreshStarsButtons();
  } else if (state === 'stars') {
    if (ui.cardOpen) return;
    state = 'play'; constellation.hide(); starsShown = false;
  }
}

// ---------------- cards ----------------
const cardData = (n) => cards[n - 1];
// mark a card read (saves, lights its star, removes it from the world, updates HUD + dress colour)
function commitRead(idx) {
  const c = world.takeCard(idx); save.markRead(idx);
  ui.setCount(save.count, N, true); ui.setStarsCount(save.count, N); pengu.setDress(dressColor(save.progress));
  if (constellation) constellation.setLast(idx);
  return c;
}
function openCard(idx) {
  state = 'card'; input.clear(); ui.prompt(null);
  const c = commitRead(idx);
  if (c) bursts.burst(c.x, player.gy + 1.8, c.z, { count: 46, speed: 4.5, up: 5 });
  audio.chime(idx);
  ui.showCards([cardData(idx)], { onClose: () => { state = 'play'; afterRead(); } });
}
// speedrun: from the star map she can read ANY reason, found or not (chain = keep going to the next unread one)
function readFromStars(n, chain) {
  const isNew = !save.isRead(n);
  if (isNew) { commitRead(n); audio.chime(n); } else audio.pop();
  ui.showCards([cardData(n)], {
    lastLabel: chain ? 'Next reason ▸' : 'Back to the stars ✦',
    onClose: (cancelled) => { if (isNew) afterRead(); refreshStarsButtons(); if (chain && !cancelled && !save.complete) readNextUnread(true); },
  });
}
function readNextUnread(chain) { for (let n = 1; n <= N; n++) if (!save.isRead(n)) { readFromStars(n, chain); return; } refreshStarsButtons(); }
function refreshStarsButtons() {
  const left = N - save.count;
  ui.e.starsNext.classList.toggle('hidden', left <= 0);
  ui.e.starsNext.textContent = save.count === 0 ? 'Read the first one ▸' : `Read the next one ▸ (${left} left)`;
  ui.e.starsHome.classList.toggle('hidden', !save.complete);
  ui.setStarsCount(save.count, N);
}
async function goHome() { // everything is lit: skip the walk and meet Big Pengu
  if (!save.complete || state !== 'stars' || ui.cardOpen) return;
  state = 'mini'; // freeze input while the screen is black
  await ui.fade(true);
  constellation.hide(); starsShown = false; atmo.nightOverride = 0;
  const h = layout.home; player.x = h.x; player.z = h.z - 12; player.gy = world.heightAt(player.x, player.z); player.vx = player.vz = 0; player.yaw = pathYaw(player.z); camYaw = pathYaw(player.z);
  world.prewarm(player.x, player.z); state = 'play'; updateCamera(1, true);
  await ui.fade(false);
}
function afterRead(quiet) {
  if (save.complete && save.data.stage !== 'ending' && save.data.stage !== 'done') {
    save.setStage('ending'); bursts.burst(player.x, player.gy + 2, player.z, { count: 120, speed: 7, up: 8, life: 2.4 });
    audio.win(); if (!quiet) ui.toast('Every star is lit ♥  Follow the arrow to find Big Pengu.', 7000);
  } else if (save.count === 1 && !save.data.stars.seen) setTimeout(() => ui.toast('Tired? Press U (or ✦) to lie down and look at your stars ✦', 6000), 900);
}

// ---------------- gates / mini-games ----------------
let currentPrompt = null;
function findGatePrompt() {
  for (const g of layout.gates) {
    if (save.gateDone(g.id)) continue;
    const sx = pathX(g.z - 8), sz = g.z - 8;
    if ((player.x - sx) ** 2 + (player.z - sz) ** 2 < 12 * 12) return { type: 'gate', gate: g };
  }
  const h = layout.home;
  if (save.complete && (player.x - h.x) ** 2 + (player.z - (h.z - 12)) ** 2 < 14 * 14) return { type: 'home' };
  return null;
}
function interact() {
  const p = currentPrompt; if (!p) return;
  if (p.type === 'gate') launchGate(p.gate);
  else if (p.type === 'home') startEnding();
}

async function launchGate(g) {
  state = 'mini'; miniGateId = g.id; input.clear(); ui.prompt(null);
  await ui.fade(true);
  ui.showHud(false);
  const env = { THREE, renderer, input, audio, ui, quality, layout, progress: save.progress, aspect: innerWidth / innerHeight, finish: (r) => finishMini(r), report };
  mini = createMiniGame(g.id, env);
  if (renderPass) { renderPass.scene = mini.scene; renderPass.camera = mini.camera; }
  ui.mini(`${g.icon} ${g.title}`, g.hint, () => finishMini('skipped'));
  mini.update(0.016, time);
  await ui.fade(false);
}

async function finishMini(result) {
  if (state !== 'mini' || !mini) return;
  const g = GATES.find((x) => x.id === miniGateId), lay = layout.gates.find((x) => x.id === miniGateId);
  state = 'play'; // guard against double finish
  await ui.fade(true);
  try { mini.dispose(); } catch (e) { report('mini dispose: ' + e.message); }
  mini = null; ui.hideMini();
  if (renderPass) { renderPass.scene = scene; renderPass.camera = camera; }
  save.setGate(g.id, result === 'skipped' ? 'skipped' : 'done'); world.openGate(g.id);
  player.z = lay.z + 5; player.x = pathX(player.z); player.gy = world.heightAt(player.x, player.z); player.vx = player.vz = 0; camYaw = pathYaw(player.z);
  updateCamera(1, true); ui.showHud(true);
  await ui.fade(false);
  audio.win(); bursts.burst(player.x, player.gy + 2, player.z + 2, { count: 90, speed: 6, up: 7, life: 2 });
  const rewards = lay.rewardIdx.filter((n) => !save.isRead(n));
  if (rewards.length) {
    state = 'card'; rewards.forEach((n) => save.markRead(n)); ui.setCount(save.count, N, true); pengu.setDress(dressColor(save.progress));
    ui.toast(lay.final ? 'The final cards ♥' : `${g.title} complete! A chest of ${rewards.length} reasons ♥`, 2400);
    setTimeout(() => ui.showCards(rewards.map(cardData), { seqLabel: lay.final ? 'Final cards ♥ ' : 'Chest ♥ ', onClose: () => { state = 'play'; afterRead(!!lay.final); if (lay.final) finale(); } }), 700);
  } else if (lay.final) finale();
}

// the scooter ride ends at Big Pengu: after the final cards she is taken straight to him and the letter
async function finale() {
  if (!save.complete) { ui.toast('Almost there! Press U to see which stars are still dark ✦', 7000); return; }
  state = 'mini'; input.clear(); // frozen while the screen is black
  await ui.fade(true);
  const h = layout.home; player.x = h.x; player.z = h.z - 12; player.gy = world.heightAt(player.x, player.z); player.vx = player.vz = 0; player.yaw = pathYaw(player.z); camYaw = pathYaw(player.z);
  world.prewarm(player.x, player.z); state = 'play'; updateCamera(1, true);
  await ui.fade(false);
  startEnding();
}

// ---------------- ending ----------------
async function startEnding() {
  state = 'ending'; input.clear(); ui.prompt(null);
  const home = world.homeObj; if (!home) { state = 'play'; return; }
  const bp = home.big.root.getWorldPosition(new THREE.Vector3()); // Big Pengu, waiting on his scooter
  ending = { t: 0, tx: bp.x, tz: bp.z - 2.7, bx: bp.x, bz: bp.z, arrived: false };
  bursts.burst(bp.x, home.y + 2, bp.z - 4, { count: 140, speed: 8, up: 9, life: 2.8, colors: [0xff5fa8, 0xffd54a, 0xffffff, 0xffb6d6] });
  audio.win();
}

// The closing message (editable: put your own words in data/letter.txt)
async function closingMessage() {
  let body = '';
  try { const r = await fetch('data/letter.txt', { cache: 'no-cache' }); body = r.ok ? await r.text() : ''; } catch (e) { /* none */ }
  if (!body.trim()) body = `${CONFIG.herName},\n\n${N} reasons, one for every week, and I still have a thousand more.\n\nHappy 2nd anniversary, my penguin ♥`;
  let photo = null; try { const r = await fetch('assets/final/photo.jpg', { method: 'HEAD' }); if (r.ok) photo = 'assets/final/photo.jpg'; } catch (e) { /* none */ }
  return { body: body.trim(), photo };
}

// ---------------- the finale: hug / kissie pissie / both, then (after a kiss) they rise into the stars ----------------
let fin = null;
const sm = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
function runFinale(choice) {
  const home = world.homeObj; if (!home) { state = 'play'; return; }
  home.setPaused && home.setPaused(true);
  const big = home.big, bp = big.root.getWorldPosition(new THREE.Vector3());
  const saved = { parent: big.root.parent, pos: big.root.position.clone(), scale: big.root.scale.clone(), rot: big.root.rotation.clone() };
  scene.attach(big.root); // step off the scooter (keeps where he stands)
  big.root.rotation.set(0, 0, 0); // attach() re-expresses his turn as x=180deg / z=180deg plus a mirrored yaw, which made him face the wrong way and spin the opposite way
  // park his scooter beside them (it used to stand where they hug, with the handlebar through their heads)
  const sc = home.scooter, scSaved = { parent: sc.parent, pos: sc.position.clone(), rot: sc.rotation.clone() }; scene.attach(sc);
  { const ddx = player.x - bp.x, ddz = player.z - bp.z, ddl = Math.hypot(ddx, ddz) || 1; sc.rotation.set(0, Math.atan2(-ddz / ddl, ddx / ddl), 0); sc.position.set(bp.x - ddz / ddl * 3.4 - ddx / ddl * 0.5, world.heightAt(bp.x, bp.z), bp.z + ddx / ddl * 3.4 - ddz / ddl * 0.5); }
  const dx = player.x - bp.x, dz = player.z - bp.z, dl = Math.hypot(dx, dz) || 1;
  const kiss = choice !== 'hug', hug = choice !== 'kiss';
  fin = {
    t: 0, choice, big, home, saved, scSaved, gy: world.heightAt(bp.x, bp.z), bx: bp.x, bz: bp.z, dx: dx / dl, dz: dz / dl, d0: dl, msg: false, maxRise: 0, lastHeart: 0,
    hugAt: 1.2, kissAt: choice === 'both' ? 4.4 : 1.4, riseAt: kiss ? (choice === 'both' ? 5.8 : 2.8) : 1e9, riseDur: 8, msgAt: kiss ? (choice === 'both' ? 5.8 : 2.8) + 8.8 : 6.8, hug, kiss,
  };
  state = 'finale'; ui.showHud(false); ui.prompt(null); input.clear(); audio.win();
}
function finaleTick(dt) {
  const f = fin; f.t += dt; const t = f.t;
  const hugAmt = f.hug ? sm(f.hugAt, f.hugAt + 0.9, t) : 0.25 * sm(f.hugAt, f.hugAt + 0.9, t);
  const kissAmt = f.kiss ? sm(f.kissAt, f.kissAt + 1.0, t) : 0;
  const gapEnd = f.hug ? 1.02 : 0.95, gap = (f.d0 + (gapEnd - f.d0) * sm(0, 1.2, t)) - 0.1 * kissAmt;
  const rise = f.kiss ? 38 * sm(f.riseAt, f.riseAt + f.riseDur, t) : 0; f.maxRise = Math.max(f.maxRise, rise);
  const ang = f.kiss ? 0.55 * Math.max(0, t - f.riseAt) : 0, c = Math.cos(ang), s = Math.sin(ang);
  const rx = f.dx * c + f.dz * s, rz = -f.dx * s + f.dz * c;                              // the pair waltzes slowly as they rise
  const mx = f.bx + f.dx * gap / 2, mz = f.bz + f.dz * gap / 2, bob = rise > 0 ? Math.sin(t * 2.1) * 0.18 : 0, y = f.gy + rise + bob;
  const lx = mx + rx * gap / 2, lz = mz + rz * gap / 2, bxn = mx - rx * gap / 2, bzn = mz - rz * gap / 2;
  // Lawanya
  pengu.root.position.set(lx, y, lz); pengu.root.rotation.set(0, Math.atan2(-rx, -rz), 0); pengu.update(dt, { moving: 0, t: time });
  f.big.root.position.set(bxn, y, bzn); f.big.root.rotation.set(0, Math.atan2(rx, rz), 0); f.big.root.scale.setScalar(0.95); f.big.update(dt, { moving: 0, t: time });
  for (const p of [pengu, f.big]) { // flippers wrap round each other; both lean in for the kiss
    p.flips[0].rotation.x = p.flips[1].rotation.x = -1.3 * hugAmt - 0.2 * kissAmt; p.flips[0].rotation.z = -0.32 + 0.95 * hugAmt; p.flips[1].rotation.z = 0.32 - 0.95 * hugAmt;
    p.rig.rotation.x = 0.1 * hugAmt + 0.2 * kissAmt; p.body.scale.y = 1 - 0.04 * Math.sin(t * 5) * hugAmt;
  }
  player.x = lx; player.z = lz; player.gy = f.gy; player.vx = player.vz = 0;
  // hearts: as they hug, as they kiss, and a trail while they rise
  if (t - f.lastHeart > (rise > 1 ? 0.12 : 0.55) && t > f.hugAt) { f.lastHeart = t; bursts.burst(mx, y + 1.8, mz, { count: rise > 1 ? 6 : 12, speed: rise > 1 ? 1.4 : 2.4, up: rise > 1 ? 1.5 : 4, life: 1.8, colors: [0xff5fa8, 0xffd54a, 0xffffff, 0xffb6d6] }); }
  if (f.kiss && !f.kissed && t >= f.kissAt + 0.8) { f.kissed = true; audio.chime(9); bursts.burst(mx, y + 2.0, mz, { count: 160, speed: 7, up: 8, life: 2.6, colors: [0xff5fa8, 0xff7eb6, 0xffd54a, 0xffffff] }); }
  if (f.hug && !f.hugged && t >= f.hugAt + 0.8) { f.hugged = true; audio.chime(4); }
  // camera: close side view, then pulling back and up as they ascend into a starry sky
  atmo.nightOverride += ((f.kiss ? sm(f.riseAt, f.riseAt + f.riseDur * 0.7, t) : 0) - atmo.nightOverride) * damp(2, dt);
  const perpx = f.dz, perpz = -f.dx, r = 6.4 + rise * 0.42, h = 1.7 + rise * 0.5 + Math.sin(t * 0.3) * 0.2;
  tmpV.set(mx + perpx * r, y + h, mz + perpz * r); camPos.lerp(tmpV, damp(3, dt)); camLook.lerp(tmpV.set(mx, y + 1.2 + rise * 0.04, mz), damp(4, dt));
  camera.position.copy(camPos); camera.lookAt(camLook);
  if (!f.msg && t >= f.msgAt) {
    f.msg = true;
    closingMessage().then(({ body, photo }) => ui.showLetter({ title: `For ${CONFIG.herName}`, body, photo, onClose: () => { save.setStage('done'); save.data.endingSeen = true; save.save(); endFinale(); } }));
  }
}
async function endFinale() {
  const f = fin; if (!f) return;
  await ui.fade(true);
  f.saved.parent.add(f.big.root); f.big.root.position.copy(f.saved.pos); f.big.root.scale.copy(f.saved.scale); f.big.root.rotation.copy(f.saved.rot);
  f.scSaved.parent.add(f.home.scooter); f.home.scooter.position.copy(f.scSaved.pos); f.home.scooter.rotation.copy(f.scSaved.rot);
  f.home.setPaused && f.home.setPaused(false); atmo.nightOverride = 0;
  player.x = f.bx; player.z = f.bz - 7; player.gy = world.heightAt(player.x, player.z); player.yaw = 0; camYaw = pathYaw(player.z);
  fin = null; state = 'play'; ui.showHud(true); updateCamera(1, true);
  await ui.fade(false);
}

// ---------------- per-frame ----------------
function updatePlayer(dt) {
  const ax = input.axis, run = input.run, fwdX = Math.sin(camYaw), fwdZ = Math.cos(camYaw), rX = -Math.cos(camYaw), rZ = Math.sin(camYaw);
  const full = run ? CONFIG.runSpeed : CONFIG.walkSpeed;
  const dx = (fwdX * ax.y + rX * ax.x) * full, dz = (fwdZ * ax.y + rZ * ax.x) * full, k = damp(11, dt);
  player.vx += (dx - player.vx) * k; player.vz += (dz - player.vz) * k;
  let nx = player.x + player.vx * dt, nz = player.z + player.vz * dt;
  const p = { x: nx, z: nz }; world.collide(p, 0.55); nx = p.x; nz = p.z;
  // stay on the trail corridor
  const cx = pathX(nz), off = nx - cx, lim = CONFIG.corridorHalf - 1;
  if (Math.abs(off) > lim) nx = cx + Math.sign(off) * lim;
  // gates block until played
  const gate = layout.gates.find((g) => !save.gateDone(g.id) && player.z < g.z - 1); const maxZ = gate ? gate.z - 2.5 : layout.length - 6;
  if (nz > maxZ) { nz = maxZ; if (player.vz > 0) player.vz = 0; }
  nz = Math.max(-3, nz);
  player.x = nx; player.z = nz;
  const target = world.heightAt(nx, nz); player.gy += (target - player.gy) * Math.min(1, 18 * dt);
  const sp = Math.hypot(player.vx, player.vz);
  if (sp > 0.4) { const want = Math.atan2(player.vx, player.vz); player.yaw += angDiff(want, player.yaw) * damp(12, dt); }
  if (player.hop > 0 || player.vy > 0) { player.vy -= 17 * dt; player.hop = Math.max(0, player.hop + player.vy * dt); if (player.hop <= 0) { player.vy = 0; if (sp > 1) audio.step(); } }
  player.stepT -= dt * sp; if (sp > 1 && player.hop <= 0.02 && player.stepT <= 0) { audio.step(); player.stepT = run ? 3.2 : 2.4; }
  return sp;
}

function updateCamera(dt, snap) {
  const portrait = innerWidth < innerHeight, stars = state === 'stars' || (state === 'menu' && stateBeforeMenu === 'stars');
  camYaw += angDiff(pathYaw(player.z), camYaw) * (snap ? 1 : damp(2.4, dt));
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
  const base = tmpV.set(player.x, player.gy + player.hop * 0.6, player.z);
  let dist = (portrait ? 13 : 9.6) + (input.run && state === 'play' ? 1.3 : 0), height = portrait ? 6.8 : 5.4, fov = portrait ? 66 : 52;
  let dpx, dpy, dpz, lx, ly, lz;
  if (stars) { dist = 4.8; height = 3.4; fov = 74; lx = base.x + fx * 8; ly = base.y + 8.4 + Math.sin(time * 0.15) * 0.6; lz = base.z + fz * 8; }
  else { lx = base.x + fx * 2.4; ly = base.y + 1.2; lz = base.z + fz * 2.4; }
  dpx = base.x - fx * dist; dpy = base.y + height; dpz = base.z - fz * dist;
  if (snap) camPos.set(dpx, dpy, dpz); else camPos.lerp(tmpV.set(dpx, dpy, dpz), damp(stars ? 2.2 : 5.5, dt));
  const gmin = world.heightAt(camPos.x, camPos.z) + 1.3; if (camPos.y < gmin) camPos.y = gmin;
  if (snap) camLook.set(lx, ly, lz); else camLook.lerp(tmpV.set(lx, ly, lz), damp(stars ? 2.5 : 8, dt));
  camera.position.copy(camPos); camera.lookAt(camLook);
  const f2 = camera.fov + (fov - camera.fov) * (snap ? 1 : damp(2.5, dt)); if (Math.abs(f2 - camera.fov) > 0.01) { camera.fov = f2; camera.updateProjectionMatrix(); }
}

function updateGlows(dt) {
  const src = world.loadedGlows(); const scored = src.map((g) => ({ g, d: (g.x - player.x) ** 2 + (g.z - player.z) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 4).map((s) => s.g);
  glowLights.forEach((l, i) => { if (glowSrc[i] && !scored.includes(glowSrc[i])) { l.intensity = Math.max(0, l.intensity - dt * 30); if (l.intensity <= 0.05) glowSrc[i] = null; } });
  scored.forEach((g) => {
    if (glowSrc.includes(g)) return; const i = glowSrc.findIndex((s) => !s); if (i < 0) return;
    glowSrc[i] = g; const l = glowLights[i]; l.position.set(g.x, g.y, g.z); l.color.setHex(g.color); l.distance = g.dist; l.intensity = 0;
  });
  glowLights.forEach((l, i) => { const g = glowSrc[i]; if (g && scored.includes(g)) l.intensity += (g.intensity * 1.8 - l.intensity) * damp(4, dt); });
}

function updateHud() {
  const zi = zoneIndexAt(layout, player.z);
  if (zi !== lastZone && state === 'play') { lastZone = zi; ui.banner(zoneLabel(zi), ZONES[zi].name); }
  // compass: next unread card, or Big Pengu when every star is lit
  let tgt = null, dist = 0;
  if (save.complete) { tgt = { x: layout.home.x, z: layout.home.z - 10 }; dist = Math.hypot(tgt.x - player.x, tgt.z - player.z); }
  else { const n = world.nearestUnread(player.x, player.z); if (n) { tgt = n.card; dist = n.dist; } }
  const show = !!tgt && state === 'play' && dist > 4.5;
  if (show) { const dx = (tgt.x - player.x) / dist, dz = (tgt.z - player.z) / dist, fx = Math.sin(camYaw), fz = Math.cos(camYaw); ui.setCompass(true, Math.atan2(dx * -Math.cos(camYaw) + dz * Math.sin(camYaw), dx * fx + dz * fz), dist); } else ui.setCompass(false);
  // prompts
  let pr = state === 'play' ? findGatePrompt() : null;
  if (pr && !currentPrompt) audio.pop();
  currentPrompt = pr;
  if (!pr) ui.prompt(null);
  else if (pr.type === 'gate') ui.prompt(input.isTouch ? `Tap to ${pr.gate.verb}` : `Press Enter to ${pr.gate.verb}`, interact);
  else ui.prompt(input.isTouch ? 'Tap to meet Big Pengu ♥' : 'Press Enter — Big Pengu is waiting ♥', interact);
}

function tick(dt) {
  if (state === 'mini' && mini) { mini.update(dt, time); return; }
  let speed = 0;
  if (state === 'play') speed = updatePlayer(dt);
  else { player.vx *= 0.9; player.vz *= 0.9; }
  if (state === 'play') {
    const idx = world.cardNear(player.x, player.z, CONFIG.pickupRadius); if (idx) openCard(idx);
  }
  if (state === 'ending' && ending) {
    ending.t += dt; const dx = ending.tx - player.x, dz = ending.tz - player.z, d = Math.hypot(dx, dz);
    if (d > 0.4) { const s = Math.min(d, 4.2 * dt); player.x += dx / d * s; player.z += dz / d * s; player.yaw += angDiff(Math.atan2(dx, dz), player.yaw) * damp(8, dt); speed = 4; }
    player.gy = world.heightAt(player.x, player.z);
    if (d <= 0.4 && !ending.arrived) { ending.arrived = true; player.yaw = Math.atan2(ending.bx - player.x, ending.bz - player.z); state = 'choice'; ui.showChoice((k) => runFinale(k)); }
    if (Math.floor(ending.t * 3) !== Math.floor((ending.t - dt) * 3) && ending.t < 5) bursts.burst(player.x + (Math.random() - 0.5) * 6, player.gy + 1.5, player.z + 3 + Math.random() * 4, { count: 8, speed: 2, up: 6, life: 2.2, colors: [0xff5fa8, 0xffd54a, 0xffffff] });
  }
  const lying = state === 'stars' || (state === 'menu' && stateBeforeMenu === 'stars');
  if (state === 'finale' && fin) finaleTick(dt);
  else {
    pengu.root.position.set(player.x, player.gy + player.hop, player.z); pengu.root.rotation.y = player.yaw;
    pengu.update(dt, { moving: Math.min(1, speed / CONFIG.walkSpeed), airborne: player.hop > 0.08, lieTarget: lying ? 1 : 0, t: time });
  }
  // stargazing: sky fades to a deep clear night, the constellation fades in
  if (state !== 'finale') atmo.nightOverride += ((lying ? 1 : 0) - atmo.nightOverride) * damp(1.6, dt);
  if (state === 'stars' && !starsShown && time - lieStart > 1.1) { starsShown = true; ui.setStarsCount(save.count, N); refreshStarsButtons(); constellation.show(save.lastCard); }
  if (state === 'stars' || state === 'menu') constellation.update(dt);

  if (state !== 'finale') updateCamera(dt, false);
  world.update(player.x, player.z, dt, time, atmo);
  const focus = tmpV.set(player.x, player.gy, player.z); atmo.update(player.z, camera, focus, time, dt);
  if (world.homeObj) { /* home animates through chunk ticks */ }
  bursts.update(dt); updateGlows(dt);
  if (bloomPass) bloomPass.strength = 0.32 + atmo.bloom * 0.5;
  if (state === 'play' || state === 'card') updateHud();
  if (state === 'play') { save.setPos(player.x, player.z); }
  // adaptive quality: drop effects if the frame rate is poor
  perf.acc += dt; perf.n++;
  if (perf.acc > 3) { const avg = perf.acc / perf.n; perf.acc = 0; perf.n = 0; if (avg > 1 / 26 && perf.level < 2 && time > 6) downgrade(); }
}
const perf = { acc: 0, n: 0, level: 0 };
function downgrade() {
  perf.level++;
  if (perf.level === 1) { if (bloomPass) bloomPass.enabled = false; atmo.sun.castShadow = false; report('(auto) lowered effects to keep the game smooth'); }
  else { renderer.setPixelRatio(1); atmo.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false); composer && composer.setPixelRatio(1); }
}

function render() {
  if (composer && renderPass) composer.render(); else renderer.render(state === 'mini' && mini ? mini.scene : scene, state === 'mini' && mini ? mini.camera : camera);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
  try { tick(dt); } catch (e) { report('tick: ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')); }
  try { render(); } catch (e) { report('render: ' + e.message); }
}

function onResize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
  if (composer) { composer.setSize(w, h); }
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (mini && mini.resize) mini.resize(w / h);
  if (constellation && constellation.visible) constellation.resize();
}

boot().catch((e) => { report('boot: ' + (e.stack || e.message)); ui.setLoading(DEV ? 'Something went wrong while loading. (Details at the bottom of the screen.)' : 'Something went wrong while loading. Please refresh the page.', 0); });
