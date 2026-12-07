// The light in the sky as the weather changes: amounts the renderers fade by, so the sun going
// in or the fog lifting is a fade over seconds, never a switch in one frame.
import { clamp } from '../util.js';

/** How far the sun has gone in: 0 out, 1 behind cloud. A course whose usual sky isn't clear
 * is always overcast; on a clear one the sun dims as rain darkens the sky.
 * @param {string} weather @param {number} [dark] */
export const sunIn = (weather, dark = 0) => (weather !== 'clear' ? 1 : clamp((dark - 0.06) / 0.12, 0, 1));

/** The sun's glow in the behind view (0-1), fading as the sky darkens or fog comes down.
 * @param {{ dark: number, fog: number } | null | undefined} wxs live weather state, or none
 * @param {string} weather */
export function sunGlow(wxs, weather) {
  if (!wxs) return weather === 'fog' ? 0 : 1;
  return clamp((0.3 - wxs.dark) / 0.1, 0, 1) * clamp((0.5 - wxs.fog) / 0.2, 0, 1);
}

/** One step of an easing toward a target over about tau seconds of screen time.
 * @param {number | null | undefined} cur @param {number} tgt @param {number} dt @param {number} [tau] */
export const easeTo = (cur, tgt, dt, tau = 0.6) =>
  cur == null || !isFinite(cur) ? tgt : cur + (tgt - cur) * (1 - Math.exp(-Math.max(0, dt) / tau));
