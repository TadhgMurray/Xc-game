// What the protocol needs to know about the game's data, for checking settings that arrive.

/** @typedef {import('../sim/types.js').DivKey} DivKey @typedef {import('../sim/types.js').Tier} Tier */
/** @typedef {import('../sim/types.js').Course} Course */
/** @typedef {import('./protocol.js').Checks} Checks */

/**
 * @param {{ courseById: (id: string) => Course | undefined, DIVISIONS: Record<DivKey, { tier: Tier }>,
 *   eventsFor: (tier: Tier, course: Course | undefined) => number[], own?: (code: string) => string }} data own: a made course's id from its code, or '' (ui/quickMulti.js) @returns {Checks}
 */
export function gameChecks({ courseById, DIVISIONS, eventsFor, own = () => '' }) {
  /** @param {unknown} k @returns {k is DivKey} */
  const isDiv = (k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(DIVISIONS, k);
  /** the last few, as a lobby says its course over and over @type {Map<string, string>} */ const known = new Map();
  return {
    own: (code) => {
      if (typeof code !== 'string') return '';
      const had = known.get(code), id = had ?? own(code);
      if (had == null) { if (known.size > 9) known.clear(); known.set(code, id); }
      return id;
    },
    course: (id) => { const c = courseById(id); return !!c && !c.track && !c.own; },
    track: (id) => !!courseById(id)?.track,
    div: isDiv,
    event: (div, place, D) => eventsFor(DIVISIONS[div].tier, courseById(place)).includes(D),
  };
}
