// The behind view's real skyline: the hills around a cross country course as they stand, from
// elevation data (data/horizons.js), in three bands by distance, each hazed by the air between.
// Drawn at true angles (no vertical stretch), so a flat fen stays flat and the Pennines stand up.

import { clamp, mix } from '../util.js';
import { HORIZONS } from '../data/horizons.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Frame} Frame */
/** @typedef {{ z0: number, pts: [number, number, number][][] }} Sky z0 the ground at the map's middle; per band, [bearing, height, distance] */

const N = 120, STEP = (2 * Math.PI) / N;
/** @type {Map<string, Sky | null>} */
const decoded = new Map();

/** The course's skyline, or null if none was worked out. @param {string} id @returns {Sky | null} */
export function skyline(id) {
  if (decoded.has(id)) return decoded.get(id) ?? null;
  const s = HORIZONS[id];
  let out = null;
  if (s) {
    const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), u16 = (/** @type {number} */ i) => b[i] | (b[i + 1] << 8);
    const z0 = u16(0) - 1000, pts = [];
    for (let band = 0, o = 2; band < 3; band++) {
      const row = [];
      for (let i = 0; i < N; i++, o += 3) row.push(/** @type {[number, number, number]} */ ([i * STEP, u16(o) - 1000, b[o + 2] * 120]));
      pts.push(row);
    }
    out = { z0, pts };
  }
  decoded.set(id, out);
  return out;
}

/** how far one can see, in meters, for the course's weather @param {string} weather @param {number} fog live fog, 0-1 */
function visibility(weather, fog) {
  const base = ({ fog: 2500, rain: 9000, snow: 6000, overcast: 22000, cloudy: 26000 })[weather] ?? 32000;
  return base * (1 - 0.92 * clamp(fog, 0, 1));
}

/**
 * Draw the skyline, far band first. Each band's ridge runs through its points in screen order,
 * smoothed, and is filled down to just below the horizon, where the tree lines cover it.
 * @param {View} v @param {Frame} F @param {Sky} sky
 */
export function drawSkyline(v, F, sky) {
  const { ctx, W, horizon, wxs } = F, sc = v.sc, th = sc.theme, haze = th.sky[1];
  const vis = visibility(sc.course.weather, wxs?.fog ?? 0) * (th.dry ? 3 : 1), mk = v.mk ?? 1;
  const ox = 50 * mk, oy = -50 * mk, foot = horizon + 6;
  // (each point through the lens as ChaseView.proj has it, into LX and LY: an array and an object a point were 65 KB of
  // garbage a frame)
  const X = LX, Y = LY, { cx, cyS, cy_: cy, sy_: sy, cp_: cp, sp_: sp } = v, lens = v.F, { x: mx, y: my, z: mz } = v.cam;
  for (let band = 2; band >= 0; band--) {
    const row = sky.pts[band];
    let dSum = 0, i0 = 1, n = 1; // (the first place kept free for an end carried off the picture)
    for (let i = 0; i < row.length; i++) {
      const q = row[i], b = q[0], d = q[2], dx = ox + Math.sin(b) * d - mx, dy = oy + Math.cos(b) * d - my, dz = mz + q[1] - sky.z0 - mz;
      const fwd = dx * cy + dy * sy, dep = fwd * cp - dz * sp;
      if (dep < 700) continue;
      const x = cx + ((dx * sy - dy * cy) * lens) / dep, y = Math.min(cyS - ((fwd * sp + dz * cp) * lens) / dep, foot);
      // (in screen order: they come so already, but for where the round of them starts)
      let j = n++;
      for (; j > 1 && X[j - 1] > x; j--) { X[j] = X[j - 1]; Y[j] = Y[j - 1]; }
      X[j] = x; Y[j] = y; dSum += dep;
    }
    if (n < 3) continue;
    // carry the ends off the edges of the picture so a band never stops short of them
    if (X[1] > 0) { i0 = 0; X[0] = -4; Y[0] = Y[1]; }
    if (X[n - 1] < W) { X[n] = W + 4; Y[n] = Y[n - 1]; n++; }
    const dMean = dSum / (n - i0), t = clamp(dMean / vis, 0, 1);
    if (t >= 0.98) continue;
    // far hills go blue-gray with distance, as the air between does, never all the way to the sky at the horizon: in
    // its pale cream they were a flat band right across the picture, read as a stripe of sky
    ctx.fillStyle = mix(th.back, mix(haze, th.sky[0], 0.55), clamp(0.12 + 0.75 * Math.sqrt(t), 0, 0.82));
    ctx.beginPath(); ctx.moveTo(X[i0], foot); ctx.lineTo(X[i0], Y[i0]);
    for (let i = i0 + 1; i < n - 1; i++) ctx.quadraticCurveTo(X[i], Y[i], (X[i] + X[i + 1]) / 2, (Y[i] + Y[i + 1]) / 2);
    ctx.lineTo(X[n - 1], Y[n - 1]); ctx.lineTo(X[n - 1], foot); ctx.closePath(); ctx.fill();
  }
}
/** a band's points on the screen, and one past each end (drawSkyline) */
const LX = new Float64Array(N + 2), LY = new Float64Array(N + 2);
