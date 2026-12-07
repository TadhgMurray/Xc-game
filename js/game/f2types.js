// JSDoc shapes shared by the career-side modules (coach, coaching, rivals, recruiting, programs,
// records, awards, bests, profiles). Each lists only the fields those modules use; the owners of
// the athlete, the race and the career save can swap in their fuller types.

/**
 * A key that may be missing from a map (the type checker doesn't treat index lookups as optional).
 * @template T @param {Record<string, T>} o @param {string | number} k @returns {T | undefined}
 */
export const lookup = (o, k) => o[k];

/**
 * A map read from a save: any key may be missing.
 * @template T
 * @typedef {Record<string, T | undefined>} Dict
 */

/** @typedef {import('./career.js').Attrs} Ratings end, spd, hil, mud, kck, iq, con */
/** @typedef {import('./career.js').Athlete} Athlete */
/** @typedef {import('./career.js').Team} Team */
/** @typedef {import('./career.js').Meet} Meet */
/** @typedef {NonNullable<Meet['qualify']>} Qualify */
/** @typedef {import('./career.js').SchedEntry} SchedEvent */
/** @typedef {import('./career.js').Rating} Rating */
/** @typedef {import('./career.js').Result} HistoryEntry */
/** @typedef {import('./career.js').Tier} Tier */
/** @typedef {import('./career.js').Career} Career */
/** @typedef {{ id: string, name: string, track?: boolean, indoor?: boolean, home?: string }} CourseInfo */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {import('../sim/race.js').Race} Race */
/** @typedef {NonNullable<Race['_ratings']>} RaceRatings */
