// Central config: zones (themed stretches of the glacier), mini-game gates, constants.
// Everything visual/lighting per zone lives here so it is easy to tweak.

export const CONFIG = {
  title: "Pengu's Glacier Walk",
  herName: 'Lawanya',
  anniversary: '30 November 2026',
  musicVideoId: 'h_wYRNoGLkU',          // Yo-Yo Ma (YouTube official embed)
  musicFile: 'assets/music/theme.mp3',  // optional: drop an mp3 here and it is used instead
  saveKey: 'pengu-save-v2',
  corridorHalf: 19,        // how far from the trail centre she may wander
  pickupRadius: 1.9,
  walkSpeed: 7.0,
  runSpeed: 11.5,
  rewardPerGate: 5,        // cards delivered as a "chest" after each mini-game
  groupSpacing: 29,        // distance between card clusters along the trail
  dataUrl: 'data/reasons.json',
  introUrl: 'data/intro.txt',
  expectedCount: 112,      // how many reasons the game is meant to have (only used for a friendly warning)
};

// hex colours as numbers
const C = (h) => h;

// sky: top / horizon / fog colours, sun elevation (deg) + colour + intensity,
// hemi light colours, stars + aurora strength, snowfall strength, bloom.
export const ZONES = [
  {
    id: 'colony', name: 'Penguin Colony', month: 'December', elev: 0,
    sky: { top: C(0x5b7fc4), horizon: C(0xffb98a), fog: C(0xf1c4b0), fogDensity: 0.0085, sunEl: 7, sunAz: 40, sunColor: C(0xffcf9a), sunInt: 2.6, hemiSky: C(0xb8c9ff), hemiGround: C(0xf2d9cf), hemiInt: 0.85, stars: 0.12, aurora: 0, snow: 0.15, bloom: 0.55 },
    ground: C(0xf6eef0), shade: C(0xc9d6f2), props: { pine: 0.1, rock: 0.3, crystal: 0, drift: 1 },
    landmarks: ['igloo', 'snowman', 'campfire', 'penguinFamily', 'lanternPost'],
  },
  {
    id: 'lake', name: 'Frozen Lake', month: 'January', elev: -1,
    sky: { top: C(0x3f86d9), horizon: C(0xbfe3ff), fog: C(0xcfe8ff), fogDensity: 0.0075, sunEl: 28, sunAz: 60, sunColor: C(0xfff2d6), sunInt: 3.1, hemiSky: C(0xcfe6ff), hemiGround: C(0xe8f3ff), hemiInt: 0.95, stars: 0, aurora: 0, snow: 0.05, bloom: 0.45 },
    ground: C(0xeaf5ff), shade: C(0xb7d3f2), props: { pine: 0.15, rock: 0.4, crystal: 0.1, drift: 0.8 },
    landmarks: ['iceSculpture', 'snowman', 'skateSign', 'lanternPost', 'campfire'],
  },
  {
    id: 'forest', name: 'Snowfall Forest', month: 'February', elev: 3,
    sky: { top: C(0x8aa3bd), horizon: C(0xd4dde6), fog: C(0xcdd6e0), fogDensity: 0.016, sunEl: 35, sunAz: 80, sunColor: C(0xe8eef7), sunInt: 1.5, hemiSky: C(0xdde7f3), hemiGround: C(0xc7d3e0), hemiInt: 1.05, stars: 0, aurora: 0, snow: 0.95, bloom: 0.4 },
    ground: C(0xe4ebf2), shade: C(0xaebbd0), props: { pine: 1.0, rock: 0.3, crystal: 0, drift: 0.7 },
    landmarks: ['campfire', 'bench', 'lanternPost', 'snowman', 'woodSign'],
  },
  {
    id: 'river', name: 'Glacier River', month: 'March', elev: 1,
    sky: { top: C(0x2a7fd0), horizon: C(0xa8e6f0), fog: C(0xbfeaf2), fogDensity: 0.0065, sunEl: 50, sunAz: 100, sunColor: C(0xfff8e6), sunInt: 3.3, hemiSky: C(0xbfe6ff), hemiGround: C(0xdff3f7), hemiInt: 1.0, stars: 0, aurora: 0, snow: 0.0, bloom: 0.45 },
    ground: C(0xe9f6fa), shade: C(0x9fd0e6), props: { pine: 0.4, rock: 0.8, crystal: 0.2, drift: 0.5 },
    landmarks: ['dock', 'iceSculpture', 'lanternPost', 'bench', 'snowman'],
  },
  {
    id: 'caverns', name: 'Crystal Caverns', month: 'April', elev: 6,
    sky: { top: C(0x2b2f6e), horizon: C(0x7a6cc0), fog: C(0x4a4a8c), fogDensity: 0.0125, sunEl: 4, sunAz: 120, sunColor: C(0xb9a8ff), sunInt: 1.3, hemiSky: C(0x8f9cff), hemiGround: C(0x2a2a5a), hemiInt: 0.95, stars: 0.55, aurora: 0.1, snow: 0.1, bloom: 0.9 },
    ground: C(0xd6dcff), shade: C(0x8a8fe0), props: { pine: 0.05, rock: 0.9, crystal: 1.0, drift: 0.3 },
    landmarks: ['crystalCluster', 'lanternPost', 'crystalCluster', 'bench', 'iceSculpture'],
  },
  {
    id: 'summit', name: 'Summit Trail', month: 'May', elev: 18,
    sky: { top: C(0x1f6fc4), horizon: C(0xd8efff), fog: C(0xe0f0ff), fogDensity: 0.0055, sunEl: 38, sunAz: 150, sunColor: C(0xfff6e0), sunInt: 3.4, hemiSky: C(0xc6e2ff), hemiGround: C(0xf0f8ff), hemiInt: 1.0, stars: 0, aurora: 0, snow: 0.1, bloom: 0.4 },
    ground: C(0xf3f9ff), shade: C(0xa9c6e8), props: { pine: 0.1, rock: 1.0, crystal: 0.15, drift: 0.6 },
    landmarks: ['flagCairn', 'snowman', 'woodSign', 'campfire', 'lanternPost'],
  },
  {
    id: 'village', name: 'Cabin Village', month: 'June', elev: 16,
    sky: { top: C(0x5a8fd6), horizon: C(0xffd9a3), fog: C(0xffe3bd), fogDensity: 0.0075, sunEl: 16, sunAz: 190, sunColor: C(0xffc27a), sunInt: 3.0, hemiSky: C(0xcfe0ff), hemiGround: C(0xffe8cc), hemiInt: 0.9, stars: 0.05, aurora: 0, snow: 0.2, bloom: 0.6 },
    ground: C(0xfff3e6), shade: C(0xd4c3d8), props: { pine: 0.7, rock: 0.3, crystal: 0, drift: 0.8 },
    landmarks: ['cabin', 'campfire', 'lanternPost', 'cabin', 'snowman', 'bench'],
  },
  {
    id: 'bay', name: 'Whale Bay', month: 'July', elev: 2,
    sky: { top: C(0x4a4f9a), horizon: C(0xff8c5a), fog: C(0xffa47a), fogDensity: 0.0085, sunEl: 3, sunAz: 230, sunColor: C(0xff8a4a), sunInt: 2.7, hemiSky: C(0xa7a9ff), hemiGround: C(0xffc7a0), hemiInt: 0.8, stars: 0.2, aurora: 0, snow: 0.1, bloom: 0.8 },
    ground: C(0xffeee6), shade: C(0xc9a3c9), props: { pine: 0.2, rock: 0.7, crystal: 0.1, drift: 0.7 },
    landmarks: ['dock', 'whaleTail', 'lanternPost', 'bench', 'snowman'],
  },
  {
    id: 'bergs', name: 'Iceberg Garden', month: 'August', elev: 0,
    sky: { top: C(0x2a2a6a), horizon: C(0xe88bb0), fog: C(0xb57aa8), fogDensity: 0.0095, sunEl: -2, sunAz: 250, sunColor: C(0xff9ac0), sunInt: 0.8, hemiSky: C(0x9a9cff), hemiGround: C(0xb78fc4), hemiInt: 0.85, stars: 0.5, aurora: 0.2, snow: 0.15, bloom: 0.85 },
    ground: C(0xf3e6f4), shade: C(0xa58cc8), props: { pine: 0.1, rock: 0.5, crystal: 0.5, drift: 0.6 },
    landmarks: ['iceSculpture', 'crystalCluster', 'lanternPost', 'whaleTail', 'bench'],
  },
  {
    id: 'aurora', name: 'Aurora Fields', month: 'September', elev: 8,
    sky: { top: C(0x04061c), horizon: C(0x1a3a5c), fog: C(0x0b1a33), fogDensity: 0.0095, sunEl: -15, sunAz: 270, sunColor: C(0x8fb0ff), sunInt: 0.9, hemiSky: C(0x6a86d8), hemiGround: C(0x1c2a52), hemiInt: 0.85, stars: 1, aurora: 0.9, snow: 0.2, bloom: 0.95 },
    ground: C(0xdbe6ff), shade: C(0x6f86c8), props: { pine: 0.3, rock: 0.4, crystal: 0.4, drift: 0.8 },
    landmarks: ['lanternPost', 'campfire', 'snowman', 'bench', 'penguinFamily'],
  },
  {
    id: 'ridge', name: 'Starlit Ridge', month: 'October', elev: 16,
    sky: { top: C(0x02030f), horizon: C(0x14264a), fog: C(0x08122a), fogDensity: 0.0105, sunEl: -18, sunAz: 290, sunColor: C(0x8fb0ff), sunInt: 0.85, hemiSky: C(0x5d78c8), hemiGround: C(0x18244a), hemiInt: 0.8, stars: 1, aurora: 1, snow: 0.3, bloom: 1.0 },
    ground: C(0xd2defa), shade: C(0x5e76b8), props: { pine: 0.35, rock: 0.8, crystal: 0.5, drift: 0.6 },
    landmarks: ['lanternPost', 'campfire', 'flagCairn', 'bench', 'crystalCluster'],
  },
  {
    id: 'home', name: 'Home', month: 'November', elev: 18,
    sky: { top: C(0x03041a), horizon: C(0x1d4a66), fog: C(0x0b1f3a), fogDensity: 0.0095, sunEl: -20, sunAz: 300, sunColor: C(0x9fbcff), sunInt: 0.85, hemiSky: C(0x6b86d8), hemiGround: C(0x1f3560), hemiInt: 0.85, stars: 1, aurora: 1, snow: 0.2, bloom: 1.05 },
    ground: C(0xdce7ff), shade: C(0x6f88c8), props: { pine: 0.4, rock: 0.3, crystal: 0.3, drift: 0.7 },
    landmarks: ['lanternPost', 'snowman', 'campfire', 'bench', 'penguinFamily'],
  },
];

// Mini-game gates. `after` = zone index the gate follows.
export const GATES = [
  { id: 'hurdles', after: 1, title: 'Frozen Lake Dash', verb: 'start the lake dash', hint: 'Space / tap to hop over the ice blocks', icon: '🧊' },
  { id: 'canoe',   after: 3, title: 'River Paddle',     verb: 'hop in the canoe',    hint: 'WASD / arrows to paddle downstream', icon: '🛶' },
  { id: 'climb',   after: 5, title: 'Summit Climb',     verb: 'start climbing',      hint: 'Hold W / tap to climb, A and D to dodge icicles', icon: '🧗' },
  { id: 'drive',   after: 7, title: 'Coastal Drive',    verb: 'hop in the jeep',     hint: 'WASD / arrows to drive through the glowing rings', icon: '🚙' },
];

export const DRESS_STOPS = [
  [0.00, 0xffd54a],  // sunny yellow
  [0.35, 0xffb47a],  // peach
  [0.68, 0xff8fa8],  // coral rose
  [1.00, 0xff5fa8],  // full pink
];

export function lerpHex(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t), g = Math.round(ag + (bg - ag) * t), bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

export function dressColor(progress) {
  const p = Math.max(0, Math.min(1, progress));
  for (let i = 1; i < DRESS_STOPS.length; i++) {
    if (p <= DRESS_STOPS[i][0]) {
      const [p0, c0] = DRESS_STOPS[i - 1], [p1, c1] = DRESS_STOPS[i];
      return lerpHex(c0, c1, (p - p0) / (p1 - p0));
    }
  }
  return DRESS_STOPS[DRESS_STOPS.length - 1][1];
}
