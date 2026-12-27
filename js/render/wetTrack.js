// @ts-check
// A running track in the rain: the rubber goes darker, and shines with the sky the flatter it is looked along. No mud,
// and nothing on a dry day or under a roof.
import { clamp, mix, shade } from '../util.js';

/** @typedef {import('./scene.js').Scene} Scene */

/** how wet the track looks, 0 to 1 @param {Scene} sc */
export function trackWet(sc) {
  const X = sc.course.track && !sc.course.indoor ? sc.race.weather : null;
  if (!X) return 0;
  const st = X.state();
  return st.snowing ? 0 : clamp(st.rain * 1.1 + st.fell * 2.4, 0, 1);
}
/** the surface's color, wet @param {string} col @param {number} w trackWet @param {string} sky @param {number} [k] how much of the sky it shows, 0 near to 1 far off */
export const wetColor = (col, w, sky, k = 0) => (w > 0.02 ? mix(shade(col, -0.24 * w), sky, w * (0.05 + 0.33 * clamp(k, 0, 1))) : col);

/** the sky a wet track shows @param {Scene} sc */
export const wetSky = (sc) => shade(sc.theme.sky[1], -0.5 * (sc.race.weather?.state().dark ?? 0));

/** the colors a track goes through as it gets wet, for the pixel style's palette: with the dry ones only its shine came out brown, as mud
 * @param {Scene} sc @returns {string[]} */
export function wetShades(sc) {
  const col = sc.course.surface, out = [];
  if (!col || !sc.course.track || sc.course.indoor || !sc.race.weather) return [];
  for (const dark of [0.2, 0.4, 0.6]) for (const w of [0.4, 0.7, 1]) for (let k = 0; k <= 4; k++) {
    const sky = shade(sc.theme.sky[1], -0.5 * dark), c = wetColor(col, w, sky, k / 4);
    out.push(c, shade(c, -0.08), mix(c, sky, 0.15));
  }
  return out;
}
