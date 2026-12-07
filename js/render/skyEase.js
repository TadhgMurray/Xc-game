// The light in the sky as the weather changes. The race's weather (sim/weather.js) builds
// and eases over many seconds; these turn it into amounts the renderers fade by, so the sun
// going in or the fog lifting is a fade, never a switch in one frame.

import { clamp } from '../util.js';

// How far the sun has gone in: 0 out, 1 behind cloud. A course whose usual sky isn't clear
// is always overcast; on a clear one the sun dims as rain darkens the sky.
export function sunIn(weather, dark = 0) {
  if (weather !== 'clear') return 1;
  return clamp((dark - 0.06) / 0.12, 0, 1);
}

// The strength of the sun's glow in the behind view (0-1): it fades as the sky darkens or
// fog comes down. wxs: the live weather's state(), or null for a race without it.
export function sunGlow(wxs, weather) {
  if (!wxs) return weather === 'fog' ? 0 : 1;
  return clamp((0.3 - wxs.dark) / 0.1, 0, 1) * clamp((0.5 - wxs.fog) / 0.2, 0, 1);
}

// One step of an easing toward a target over about tau seconds of screen time.
export function easeTo(cur, tgt, dt, tau = 0.6) {
  if (cur == null || !isFinite(cur)) return tgt;
  return cur + (tgt - cur) * (1 - Math.exp(-Math.max(0, dt) / tau));
}
