// Track: a closed Catmull-Rom spline through CONTROL_POINTS, sampled into a
// dense polyline. Every kart's race progress is its nearest sample index, so
// laps, positions and the minimap all come from this one table.
import { CONTROL_POINTS } from './config.js';

export const SAMPLES = 1000;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const out = [];
  const per = SAMPLES / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < per; j++) {
      const t = j / per;
      out.push(catmullRom(pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n], t));
    }
  }
  return out;
}

export const POINTS = buildSamples(); // POINTS[i] = [x, y], i = 0..SAMPLES-1, closed loop

/** Tangent angle at sample i (any integer, wraps). */
export function tangentAt(i) {
  const norm = (k) => ((k % SAMPLES) + SAMPLES) % SAMPLES;
  const a = POINTS[norm(i - 1)];
  const b = POINTS[norm(i + 1)];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

/** Nearest sample index to (x, y), searching a window around `hint` (wraps). */
export function nearestSample(x, y, hint) {
  let best = hint, bestD = Infinity;
  const W = 40;
  for (let k = -W; k <= W; k++) {
    const i = (((hint + k) % SAMPLES) + SAMPLES) % SAMPLES;
    const dx = POINTS[i][0] - x, dy = POINTS[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Signed forward step of the nearest index from `prev` to `next` (wraps ±SAMPLES/2). */
export function forwardDelta(prev, next) {
  let d = next - prev;
  if (d > SAMPLES / 2) d -= SAMPLES;
  if (d < -SAMPLES / 2) d += SAMPLES;
  return d;
}

/** Position on the track at sample `i`, offset laterally by `lat` px (left = negative). */
export function pointAt(i, lat = 0) {
  const p = POINTS[((i % SAMPLES) + SAMPLES) % SAMPLES];
  const a = tangentAt(i);
  const nx = -Math.sin(a), ny = Math.cos(a);
  return [p[0] + nx * lat, p[1] + ny * lat];
}
