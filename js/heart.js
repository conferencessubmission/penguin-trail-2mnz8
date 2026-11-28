// Heart-shaped constellation layout: N stars, blue-noise spread inside a heart,
// with an evenly spaced outline so the shape reads clearly. Pure + deterministic.
import { mulberry32 } from './layout.js';

// parametric heart outline, normalised to roughly x:[-1,1]
function rawOutline(t) {
  const x = 16 * Math.pow(Math.sin(t), 3);
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return { x: x / 17, y: (y - 2.5) / 17 };
}

// resample the outline at equal arc length (the raw parameterisation bunches up at the cleft)
function evenOutline(n) {
  const M = 4000, pts = [], cum = [0];
  for (let i = 0; i <= M; i++) pts.push(rawOutline((i / M) * Math.PI * 2));
  for (let i = 1; i <= M; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = cum[M], out = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const target = (k / n) * total;
    while (cum[j + 1] < target) j++;
    const f = (target - cum[j]) / (cum[j + 1] - cum[j] || 1);
    out.push({ x: pts[j].x + (pts[j + 1].x - pts[j].x) * f, y: pts[j].y + (pts[j + 1].y - pts[j].y) * f });
  }
  return { out, poly: pts };
}

function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function heartPoints(N, seed = 365) {
  const rnd = mulberry32(seed);
  const nOut = Math.min(Math.round(N * 0.22), N);
  const { out, poly } = evenOutline(nOut);
  const pts = out.map((p) => ({ x: p.x, y: p.y, outline: true }));
  let minX = 9, maxX = -9, minY = 9, maxY = -9;
  for (const p of poly) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const cand = () => {
    for (;;) {
      const x = minX + rnd() * (maxX - minX), y = minY + rnd() * (maxY - minY);
      if (inPoly(x, y, poly)) return { x, y, outline: false };
    }
  };
  const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  while (pts.length < N) {
    let best = null, bestD = -1;
    for (let k = 0; k < 16; k++) {
      const c = cand();
      let m = Infinity;
      for (const p of pts) { const d = d2(c, p); if (d < m) m = d; }
      if (m > bestD) { bestD = m; best = c; }
    }
    pts.push(best);
  }
  // order: sweep clockwise from the top cleft so the heart fills like a clock hand
  const cy = (minY + maxY) / 2;
  pts.forEach((p) => { let a = Math.atan2(p.x, p.y - cy); if (a < 0) a += Math.PI * 2; p.angle = a; });
  const order = pts.map((p, i) => i).sort((i, j) => pts[i].angle - pts[j].angle || pts[i].y - pts[j].y);
  const stars = new Array(N);
  order.forEach((src, rank) => { stars[rank] = { ...pts[src], n: rank + 1 }; });
  return stars; // stars[i] is card number i+1
}

export function heartBounds(stars) {
  let minX = 9, maxX = -9, minY = 9, maxY = -9;
  for (const p of stars) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  return { minX, maxX, minY, maxY };
}
