// Wet soft ground coming up behind the runners: at each step bits of it flung up and back off the foot, and a splash where it is wettest,
// in the behind view. Worked out from the stride alone (no list of them kept), so every way the view is drawn has the same ones.

import { LANDS } from './gait.js';
import { H1 } from './sideView.js';
import { wetness } from './wetGround.js';

/** ground that comes up */ const SOFT = new Set(['grass', 'dirt', 'woods', 'mud']);
const EARTH = ['#3a281a', '#6b4c33', '#86654a'], WATER = '#d5dde0';
/** a step lasts about this long (s) */ const STEP = 0.34;

/** how much comes up there, 0 to 1 @param {import('./scene.js').Scene} sc @param {number} i the track's meter */
export function softness(sc, i) {
  const tr = sc.track;
  if (!SOFT.has(tr.terr[i])) return 0;
  const wet = wetness(sc.race.weather, sc.course.weather);
  return Math.min(1, Math.max(0, (wet - 0.35) * 1.5, (tr.mudAt(i) - 0.45) * 1.6));
}

/**
 * One runner's. @param {CanvasRenderingContext2D} ctx @param {number} a the picture's own pixels to one of ctx's
 * @param {{ phase: number, v: number }} r @param {number} salt the runner's own @param {{ x: number, y: number, k: number }} p where their feet are, and pixels to a meter
 * @param {number} soft (softness)
 */
export function flecks(ctx, a, r, salt, p, soft) {
  if (p.k < 9 || r.v < 1.5 || soft <= 0.02) return;
  const u = (r.phase - LANDS) / Math.PI, n0 = Math.floor(u), n = Math.round(5 + soft * 13);
  for (let b = 0; b < 2; b++) { // (this step's, and what is still up of the last one's)
    const n1 = n0 - b, t0 = (u - n1) * STEP, foot = (n1 & 1 ? 1 : -1) * 0.09;
    for (let j = 0; j < n; j++) {
      const q = salt * 31 + n1 * 17 + j, t = t0 - 0.05 * H1(q, 701), up = 1.1 + 2.2 * H1(q, 702), h = up * t - 4.9 * t * t;
      if (t <= 0 || h <= 0) continue;
      const wet = H1(q, 703) < 0.22 * soft, x = p.x + (foot + (H1(q, 704) - 0.5) * (0.12 + 2.4 * t)) * p.k, y = p.y - h * p.k + t * 0.5 * p.k * 0.25;
      const w = Math.max(1, Math.round((0.024 + 0.036 * H1(q, 705)) * p.k * a)) / a;
      ctx.fillStyle = wet ? WATER : EARTH[Math.floor(H1(q, 706) * 3)];
      ctx.fillRect(Math.round(x * a) / a, Math.round(y * a) / a, w, w);
    }
  }
}
