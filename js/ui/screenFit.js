// The controllers plugged in, and whether the screen is one to split: asked by the setup page too, long before a race.

export function gamepads() {
  try { return [...navigator.getGamepads()].filter((p) => p && p.connected !== false); } catch { return []; }
}

// The screens split screen is the first choice on: a laptop, a TV, a tablet held sideways.
// On a phone, even held sideways, the shared view is.
/** @param {number} w @param {number} h */
export const splitFits = (w, h) => w >= 900 && h >= 480;
/** the page that says who has a controller, to be made again when one turns up @type {{ sel: string, again: () => void } | null} */
let waiting = null;
/** A browser shows a pad only once a button is pressed on it: the page on screen then (while `sel` is) is made again.
 * @param {string} sel @param {() => void} again */
export function onPad(sel, again) {
  if (!waiting) window.addEventListener('gamepadconnected', () => { if (waiting && document.querySelector(waiting.sel)?.checkVisibility()) waiting.again(); });
  waiting = { sel, again };
}
