// Pictures baked for a race that the next race on the same course, style and size can use
// again (sky, tree lines, ground tiles, sprites, backdrop). Only the most recent are kept.
/** @type {Map<string, unknown>} */
const keep = new Map();
const MAX = 24;
/** those made before their race (picturesAhead.js, ui/aheadView.js) that none has asked for yet, and the course each is of
 * @type {Map<string, string>} */
const early = new Map();
/** the course whose view is being made with no race asking for it yet, while it is @type {string | null} */
let looking = null;

/**
 * The value kept under `key`, or make() it and keep it.
 * @template T
 * @param {string} key
 * @param {() => T} make
 * @returns {T}
 */
export function cached(key, make) {
  const had = keep.has(key), v = had ? /** @type {T} */ (keep.get(key)) : make();
  if (!looking) early.delete(key); else if (!had) early.set(key, looking);
  keep.delete(key); keep.set(key, v); // now the most recent
  if (!had) for (const k of keep.keys()) { if (keep.size <= MAX) break; keep.delete(k); early.delete(k); }
  return v;
}

/**
 * cached, its value made a piece at a time (a generator): kept, and the most recent, once made.
 * @template T @param {string} key @param {() => Generator<unknown, T>} make @returns {Generator<unknown, T>}
 */
export function* cachedSteps(key, make) {
  if (keep.has(key)) return cached(key, () => /** @type {T} */ (keep.get(key)));
  const v = yield* make();
  return cached(key, () => v);
}

/**
 * One made before its race, if it isn't here already. @param {string} key @param {string} id the course's
 * @param {Generator<unknown, unknown>} g what makes it, and keeps it under the key @returns {Generator<unknown, void>}
 */
export function* bakeAhead(key, id, g) {
  if (keep.has(key)) return;
  yield* g;
  early.set(key, id);
}
/** those made for a race that never came let go of, but for this course's @param {string} id */
export function dropBaked(id) {
  for (const [k, of] of early) if (of !== id) { early.delete(k); keep.delete(k); }
}

/** A piece of a course's view made with no race asking for it yet: what is baked for it counts as made early, and
 * stays so. @template T @param {string} id the course's @param {() => T} f @returns {T} */
export function lookedAt(id, f) {
  looking = id;
  try { return f(); } finally { looking = null; }
}
/** the race has taken that view: its pictures are the race's now @param {string} id */
export function raced(id) { for (const [k, of] of early) if (of === id) early.delete(k); }
/** (for the tests) */
export const bakedNow = () => ({ all: [...keep.keys()], early: [...early.keys()] });

/** A key for what a course's look depends on: its id, theme and weather.
 * @param {{ id?: string, name?: string, weather: string, theme: object }} course @param {object} [theme] in the light it is seen in (light.js) */
export const lookKey = (course, theme = course.theme) => `${course.id ?? course.name}|${course.weather}|${JSON.stringify(theme)}`;
