// Pure layout logic (no three.js): trail shape, zones, card placement, gates.
// Deterministic for a given card count N so positions never change between sessions.
import { CONFIG, ZONES, GATES } from './config.js';

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rawPathX = (z) => 30 * Math.sin(z / 260) + 12 * Math.sin(z / 95 + 1.1);
const PATH_X0 = rawPathX(0);
export const pathX = (z) => rawPathX(z) - PATH_X0;
export const pathSlope = (z) => 30 / 260 * Math.cos(z / 260) + 12 / 95 * Math.cos(z / 95 + 1.1);
export const pathYaw = (z) => Math.atan(pathSlope(z)); // heading offset from +z

export const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

const GROUP_SIZES = [4, 5, 5, 6, 4, 3, 5, 6, 4, 5];

export function buildLayout(N) {
  const rewardPer = N >= 60 ? CONFIG.rewardPerGate : (N >= 30 ? 2 : 0);
  const rewardTotal = GATES.length * rewardPer;
  const worldCards = Math.max(N - rewardTotal, 0);
  const nz = ZONES.length;
  const base = Math.floor(worldCards / nz);
  let extra = worldCards - base * nz;
  const perZone = new Array(nz).fill(base);
  for (let i = nz - 1; i >= 0 && extra > 0; i--, extra--) perZone[i]++;

  const rnd = mulberry32(1130);
  const zones = [], gates = [], landmarks = [];
  const cards = new Array(N + 1).fill(null); // 1-based
  let cursor = 0, nextIdx = 1, gsz = 0;

  for (let zi = 0; zi < nz; zi++) {
    const def = ZONES[zi];
    const z0 = cursor;
    const count = perZone[zi];
    // split cards into clusters
    const sizes = []; let left = count;
    while (left > 0) { let s = GROUP_SIZES[gsz++ % GROUP_SIZES.length]; if (s > left) s = left; if (left - s === 1) s = left; sizes.push(s); left -= s; }
    const zone = { index: zi, id: def.id, z0, z1: 0, zc: 0, cards: [], groups: [] };
    sizes.forEach((m, gi) => {
      const cz = z0 + 42 + gi * CONFIG.groupSpacing;
      const side = (gi + zi) % 2 === 0 ? 1 : -1;
      const lm = def.landmarks[gi % def.landmarks.length];
      const group = { cz, side, landmark: lm, cards: [] };
      landmarks.push({ type: lm, zone: zi, x: pathX(cz) + side * (11 + rnd() * 2), z: cz + (rnd() - 0.5) * 3, rot: rnd() * Math.PI * 2 });
      for (let k = 0; k < m; k++) {
        const t = (k + 0.5) / m;
        const z = cz + (t - 0.5) * (m * 3.4) + (rnd() - 0.5) * 0.6;
        const x = pathX(z) + side * Math.sin(t * Math.PI) * 7.5 + (rnd() - 0.5) * 1.2;
        const idx = nextIdx++;
        cards[idx] = { idx, x, z, zone: zi, group: gi, kind: 'world' };
        zone.cards.push(idx); group.cards.push(idx);
      }
      zone.groups.push(group);
    });
    zone.z1 = z0 + 60 + sizes.length * CONFIG.groupSpacing;
    zone.zc = (zone.z0 + zone.z1) / 2;
    zones.push(zone);
    cursor = zone.z1;

    const gdef = GATES.find((g) => g.after === zi);
    if (gdef) {
      const gz = cursor + 40;
      const rewardIdx = [];
      for (let k = 0; k < rewardPer; k++) {
        const idx = nextIdx++;
        rewardIdx.push(idx);
        cards[idx] = { idx, x: pathX(gz + 12), z: gz + 12, zone: zi, kind: 'reward', gate: gdef.id };
      }
      gates.push({ ...gdef, z: gz, x: pathX(gz), zone: zi, rewardIdx });
      cursor += 90;
    }
  }
  const last = zones[zones.length - 1], finalGate = gates.find((g) => g.after === zones.length - 1);
  const homeZ = finalGate ? finalGate.z + 95 : last.z1 - 14; // the scooter ride ends at him
  const home = { x: pathX(homeZ), z: homeZ };
  return { N, zones, gates, landmarks, cards, home, length: finalGate ? homeZ + 70 : cursor, perZone, rewardPer };
}

// zone index + blend towards the neighbouring zone (for smooth lighting)
export function zoneBlend(layout, z) {
  const zs = layout.zones;
  if (z <= zs[0].zc) return { a: 0, b: 0, t: 0 };
  for (let i = 0; i < zs.length - 1; i++) {
    const c0 = zs[i].zc, c1 = zs[i + 1].zc;
    if (z <= c1) return { a: i, b: i + 1, t: smoothstep(c0, c1, z) };
  }
  const n = zs.length - 1; return { a: n, b: n, t: 0 };
}

export function zoneIndexAt(layout, z) {
  const zs = layout.zones;
  for (let i = 0; i < zs.length; i++) {
    const nextStart = i + 1 < zs.length ? zs[i + 1].z0 : Infinity;
    if (z < nextStart) return i;
  }
  return zs.length - 1;
}

export function elevationAt(layout, z) {
  const { a, b, t } = zoneBlend(layout, z);
  return lerp(ZONES[a].elev, ZONES[b].elev, t);
}
