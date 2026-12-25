// A test for the speed report (js/ui/speedReport.js), off unless the address asks for it: what one copy of the 3D picture onto
// the 2D canvas costs on a player's own device. Each frame the ground is copied over, grass tufts and tree shadows are
// drawn on the canvas, and then the sprites are copied over them. Neither of these tests draws the tufts or the shadows:
//   ?copytest=plain  only that, so what drawing them costs is known
//   ?copytest=one    and the ground stays in the 3D picture until the sprites go over with it: one copy fewer
// and a study: ?copytest=gl, one copy too, with the tufts drawn in the 3D picture (grassGL.js)
const Q = typeof location !== 'undefined' ? location.search : '';
/** @type {'one' | 'plain' | 'gl' | null} */
export let COPY_TEST = /** @type {'one' | 'plain' | 'gl' | null} */ (/[?&]copytest=(one|plain|gl)\b/.exec(Q)?.[1] ?? null);
export let ONE_COPY = COPY_TEST === 'one' || COPY_TEST === 'gl';
/** the tufts in the 3D picture */ export let GRASS_GL = COPY_TEST === 'gl';
/** the same frame drawn each way (a study's pictures) @param {'one' | 'plain' | 'gl' | null} t */
export function setCopyTest(t) { COPY_TEST = t; GRASS_GL = t === 'gl'; ONE_COPY = GRASS_GL || t === 'one'; }
