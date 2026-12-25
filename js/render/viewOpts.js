// How the behind view is set up, by whoever is playing (the race's settings): both off by default, so the picture stays
// as it is. Read a frame at a time, so a change shows at once.

import { store } from '../util.js';

/** see: the runners in front of yours turn see-through; high: the camera is higher up */
export const VIEW = { see: store.get('harrier.front') === 'see', high: store.get('harrier.camHeight') === 'high' };

/** @param {'front' | 'camHeight'} k @param {string} v */
export function setView(k, v) {
  store.set(`harrier.${k}`, v);
  if (k === 'front') VIEW.see = v === 'see'; else VIEW.high = v === 'high';
}
