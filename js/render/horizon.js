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
    /** @type {[number, number][]} */
    const line = [];
    let dSum = 0;
    for (const [b, e, d] of sky.pts[band]) {
      const p = v.proj(ox + Math.sin(b) * d, oy + Math.cos(b) * d, v.cam.z + e - sky.z0);
      if (!p || p.d < 700) continue;
      line.push([p.x, Math.min(p.y, foot)]); dSum += p.d;
    }
    if (line.length < 2) continue;
    line.sort((a, b) => a[0] - b[0]);
    // carry the ends off the edges of the picture so a band never stops short of them
    if (line[0][0] > 0) line.unshift([-4, line[0][1]]);
    if (line[line.length - 1][0] < W) line.push([W + 4, line[line.length - 1][1]]);
    const dMean = dSum / line.length, t = clamp(dMean / vis, 0, 1);
    if (t >= 0.98) continue;
    // far hills go blue-gray with distance, as the air between does, never all the way to the sky at the horizon: in
    // its pale cream they were a flat band right across the picture, read as a stripe of sky
    ctx.fillStyle = mix(th.back, mix(haze, th.sky[0], 0.55), clamp(0.12 + 0.75 * Math.sqrt(t), 0, 0.82));
    ctx.beginPath(); ctx.moveTo(line[0][0], foot); ctx.lineTo(line[0][0], line[0][1]);
    for (let i = 1; i < line.length - 1; i++) {
      const [x, y] = line[i], [nx, ny] = line[i + 1];
      ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    const [lx, ly] = line[line.length - 1];
    ctx.lineTo(lx, ly); ctx.lineTo(lx, foot); ctx.closePath(); ctx.fill();
  }
}
