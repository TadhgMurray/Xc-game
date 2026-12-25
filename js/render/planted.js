// A course planted before its race (aheadSteps.js): its ground, trees, buildings and fields, for the race's own view to
// take instead of making the same again. All that ChaseView.plantSteps works from must be what the race has: the
// course's plan and land, the track's heights and features, the theme and the kinds of tree; else it is let go.

import { same } from './buildPool.js';

/** @typedef {{ plan: object, land: unknown, theme: unknown, kinds: string[], track: any }} From */
/** @type {(From & { made: Record<string, any> }) | null} */
let kept = null;
/** @param {From} from @param {Record<string, any>} made what planting set on the view */
export function keepPlanted(from, made) { kept = { ...from, made }; }
/** whether one is kept (for the tests) */
export const isPlanted = () => !!kept;
export function dropPlanted() { kept = null; }
/** what was planted ahead, if it was from the very same, for the one who asks (once) @param {From} o @returns {Record<string, any> | null} */
export function takePlanted(o) {
  const k = kept;
  kept = null;
  const T = k?.track, t = o.track;
  return k && k.plan === o.plan && k.land === o.land && k.theme === o.theme && same(k.kinds, o.kinds) &&
    T.D === t.D && T.lap === t.lap && T.offset === t.offset && same(T.elev, t.elev) && same(T.width, t.width) && same(T.features, t.features) ? k.made : null;
}
