// A test for the speed report (js/ui/speedReport.js), off unless the address asks for it: what one copy of the 3D picture onto
// the 2D canvas costs on a player's own device. Each frame the ground is copied over, grass tufts and tree shadows are
// drawn on the canvas, and then the sprites are copied over them. Neither test draws the tufts or the shadows:
//   ?copytest=plain  only that, so what drawing them costs is known
//   ?copytest=one    and the ground stays in the 3D picture until the sprites go over with it: one copy fewer
const Q = typeof location !== 'undefined' ? location.search : '';
/** @type {'one' | 'plain' | null} */
export const COPY_TEST = /** @type {'one' | 'plain' | null} */ (/[?&]copytest=(one|plain)\b/.exec(Q)?.[1] ?? null);
export const ONE_COPY = COPY_TEST === 'one';
