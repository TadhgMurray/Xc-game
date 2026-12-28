// The leaves' pictures for the behind view: out of their file (leafFile.js), or painted, on a worker if there is one.
import { WAIT, answered, run, waitOff } from './buildPool.js';
import { driving } from './ground.js';
import { boundsOf } from './brushArt.js';
import { leavesDue, leavesNow, leavesSoon } from './leafFile.js';

/** how long (ms) the file is waited for */ const PATIENCE = 4000;
/** it is wanted: whoever waits on it told once it is here */
export function artSoon() { void leavesSoon().then(answered); }
/** @returns {Generator<unknown, { art: Uint8Array[], full: ReturnType<typeof boundsOf> }>} */
export function* artReady() {
  artSoon();
  const t = performance.now();
  while (leavesDue() && !driving() && performance.now() - t < PATIENCE) { waitOff(); yield WAIT; }
  const art = leavesNow();
  return art ? { art, full: boundsOf(art[0]) } : yield* run('brushArt', []);
}
