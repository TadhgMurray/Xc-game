// The controllers plugged in, and whether the screen is one to split: asked by the setup page too, long before a race.

export function gamepads() {
  try { return [...navigator.getGamepads()].filter((p) => p && p.connected !== false); } catch { return []; }
}

// The screens split screen is the first choice on: a laptop, a TV, a tablet held sideways.
// On a phone, even held sideways, the shared view is.
/** @param {number} w @param {number} h */
export const splitFits = (w, h) => w >= 900 && h >= 480;
