// Pictures baked for a race that the next race on the same course, style and size can use
// again (sky, tree lines, ground tiles, sprites, backdrop). Only the most recent are kept.
/** @type {Map<string, unknown>} */
const keep = new Map();
const MAX = 24;

/**
 * The value kept under `key`, or make() it and keep it.
 * @template T
 * @param {string} key
 * @param {() => T} make
 * @returns {T}
 */
export function cached(key, make) {
  const had = keep.has(key), v = had ? /** @type {T} */ (keep.get(key)) : make();
  keep.delete(key); keep.set(key, v); // now the most recent
  if (!had) for (const k of keep.keys()) { if (keep.size <= MAX) break; keep.delete(k); }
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

/** A key for what a course's look depends on: its id, theme and weather.
 * @param {{ id?: string, name?: string, weather: string, theme: object }} course */
export const lookKey = (course) => `${course.id ?? course.name}|${course.weather}|${JSON.stringify(course.theme)}`;
