// A course planted before its race (aheadSteps.js): its ground, trees, buildings and fields, for the race's own view to
// take instead of making the same again. All that ChaseView.plantSteps works from must be what the race has: the
// course's plan and land, the track's heights and features, the theme and the kinds of tree; else it is let go.
// If the race starts before it is all planted, it carries on from there (takePlanting): a slow phone has a second or two of it done.

import { same } from './buildPool.js';

/** @typedef {{ plan: object, land: unknown, theme: unknown, kinds: string[], track: any }} From */
/** @type {(From & { made: Record<string, any> }) | null} */
let kept = null;
/** being planted: run, its steps, some of them done, and made(): what they have set once they all are
 * @type {(From & { run: Generator<unknown, void>, made: () => Record<string, any> }) | null} */
let half = null;
/** @param {From} from @param {Generator<unknown, void>} run @param {() => Record<string, any>} made */
export function keepPlanting(from, run, made) { half = { ...from, run, made }; }
/** @param {From} from @param {Record<string, any>} made what planting set on the view */
export function keepPlanted(from, made) { kept = { ...from, made }; half = null; }
/** whether one is kept (for the tests) */
export const isPlanted = () => !!kept;
export function dropPlanted() { kept = half = null; }
/** whether planting for a is planting for b @param {From} a @param {From} b */
function fits(a, b) {
  const T = a.track, t = b.track;
  return a.plan === b.plan && a.land === b.land && a.theme === b.theme && same(a.kinds, b.kinds) &&
    T.D === t.D && T.lap === t.lap && T.offset === t.offset && same(T.elev, t.elev) && same(T.width, t.width) && same(T.features, t.features);
}
/** what was planted ahead, if it was from the very same, for the one who asks (once) @param {From} o @returns {Record<string, any> | null} */
export function takePlanted(o) {
  const k = kept;
  kept = null;
  return k && fits(k, o) ? k.made : null;
}
/** what is being planted, if it is for the very same, for the one who asks to finish (once: whoever began it has stopped) @param {From} o */
export function takePlanting(o) {
  const k = half;
  half = null;
  return k && fits(k, o) ? k : null;
}
