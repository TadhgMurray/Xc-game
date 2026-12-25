// The behind view's real skyline: the hills around a cross country course as they stand, from
// elevation data (data/horizons.js), in three bands by distance, each hazed by the air between.
// Drawn at true angles (no vertical stretch), so a flat fen stays flat and the Pennines stand up.

import { clamp, mix } from '../util.js';
import { PROJ } from './sceneryShared.js';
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
    const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), u16 = (i) => b[i] | (b[i + 1] << 8);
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

/** a band's ridge on the picture, left to right (room for a point more at either end), kept from band to band */
const LX = new Float64Array(N + 2), LY = new Float64Array(N + 2);
/**
 * Draw the skyline, far band first. Each band's ridge runs through its points in screen order,
 * smoothed, and is filled down to just below the horizon, where the tree lines cover it.
 * @param {View} v @param {Frame} F @param {Sky} sky
 */
export function drawSkyline(v, F, sky) {
  const { ctx, W, horizon, wxs } = F, sc = v.sc, th = sc.theme, haze = th.sky[1];
  const vis = visibility(sc.course.weather, wxs?.fog ?? 0) * (th.dry ? 3 : 1), mk = v.mk ?? 1;
  const ox = 50 * mk, oy = -50 * mk, foot = horizon + 6;
  for (let band = 2; band >= 0; band--) {
    const pts = sky.pts[band];
    let dSum = 0, i0 = 1, i1 = 1; // (the ridge is LX, LY from i0 up to i1)
    for (let q = 0; q < pts.length; q++) {
      const b = pts[q][0], d = pts[q][2];
      if (!v.projTo(ox + Math.sin(b) * d, oy + Math.cos(b) * d, v.cam.z + pts[q][1] - sky.z0) || PROJ[2] < 700) continue;
      const x = PROJ[0], y = Math.min(PROJ[1], foot);
      let j = i1++; // (put in where it goes, after any at the same place: they come all but in order)
      for (; j > 1 && LX[j - 1] > x; j--) { LX[j] = LX[j - 1]; LY[j] = LY[j - 1]; }
      LX[j] = x; LY[j] = y; dSum += PROJ[2];
    }
    if (i1 - i0 < 2) continue;
    // carry the ends off the edges of the picture so a band never stops short of them
    if (LX[1] > 0) { i0 = 0; LX[0] = -4; LY[0] = LY[1]; }
    if (LX[i1 - 1] < W) { LX[i1] = W + 4; LY[i1] = LY[i1 - 1]; i1++; }
    const dMean = dSum / (i1 - i0), t = clamp(dMean / vis, 0, 1);
    if (t >= 0.98) continue;
    // far hills go blue-gray with distance, as the air between does, never all the way to the sky at the horizon: in
    // its pale cream they were a flat band right across the picture, read as a stripe of sky
    ctx.fillStyle = mix(th.back, mix(haze, th.sky[0], 0.55), clamp(0.12 + 0.75 * Math.sqrt(t), 0, 0.82));
    ctx.beginPath(); ctx.moveTo(LX[i0], foot); ctx.lineTo(LX[i0], LY[i0]);
    for (let i = i0 + 1; i < i1 - 1; i++) ctx.quadraticCurveTo(LX[i], LY[i], (LX[i] + LX[i + 1]) / 2, (LY[i] + LY[i + 1]) / 2);
    const lx = LX[i1 - 1];
    ctx.lineTo(lx, LY[i1 - 1]); ctx.lineTo(lx, foot); ctx.closePath(); ctx.fill();
  }
}
