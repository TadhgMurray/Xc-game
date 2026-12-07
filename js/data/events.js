// Track events. An event is a number, and for most events it is simply the distance in
// metres. Four are not: the mile (1609, run over 1609.344 m) and the two mile (3219,
// 3218.688 m), and the steeplechases, which need their own codes so a 3000 m steeple
// never shares a PR or a records list with a flat 3000 (2001 is the 2000 m steeplechase,
// 3001 the 3000 m steeplechase). Nothing here imports anything, so any module can use it.

export const MILE = 1609, TWO_MILE = 3219, SC2000 = 2001, SC3000 = 3001;

/**
 * m: the distance actually run. steeple: barrier jumps and water jumps (World Athletics
 * rules: 28 and 7 in the 3000 m, 18 and 5 in the 2000 m; five jumps a lap with the water
 * fourth, and none on the part-lap from the start).
 * @typedef {{ name: string, short: string, m: number, steeple?: { barriers: number, water: number } }} EventInfo
 */
/** @type {Record<number, EventInfo|undefined>} */
export const EVENTS = {
  800: { name: '800 m', short: '800 m', m: 800 },
  1000: { name: '1000 m', short: '1000 m', m: 1000 }, // an indoor event: five laps of a 200 m oval
  1500: { name: '1500 m', short: '1500 m', m: 1500 },
  1600: { name: '1600 m', short: '1600 m', m: 1600 },
  [MILE]: { name: 'Mile', short: 'Mile', m: 1609.344 },
  3000: { name: '3000 m', short: '3000 m', m: 3000 },
  3200: { name: '3200 m', short: '3200 m', m: 3200 },
  [TWO_MILE]: { name: '2 mile', short: '2 mile', m: 3218.688 },
  5000: { name: '5000 m', short: '5000 m', m: 5000 },
  10000: { name: '10,000 m', short: '10,000 m', m: 10000 },
  [SC2000]: { name: '2000 m steeplechase', short: '2000 m steeple', m: 2000, steeple: { barriers: 18, water: 5 } },
  [SC3000]: { name: '3000 m steeplechase', short: '3000 m steeple', m: 3000, steeple: { barriers: 28, water: 7 } },
};

/** @param {number|string} ev */
export const evMetres = (ev) => EVENTS[+ev]?.m ?? +ev;
/** @param {number|string} ev */
export const isSteeple = (ev) => !!EVENTS[+ev]?.steeple;
// relays in a career's results (the race engine's own table is in sim/relay.js): [name, short]
/** @type {Record<string, [string, string]|undefined>} */
export const RELAY_NAMES = { dmr: ['Distance medley relay', 'DMR'], '4x800': ['4×800 m relay', '4×800'],
    '4x400': ['4×400 m relay', '4×400'], '4x1600': ['4×1600 m relay', '4×1600'] };
/** @param {number|string} ev */
export const evShort = (ev) => EVENTS[+ev]?.short ?? RELAY_NAMES[ev]?.[1] ?? String(ev);
// barrier heights: 914 mm for men, 762 mm for women (and for the 2000 m girls' race)
/** @param {string} sex */
export const barrierHeight = (sex) => (sex === 'F' ? 0.762 : 0.914);

// When a meet doesn't hold your event, the nearest one it does: a 1600 runner runs the
// mile at nationals, a steepler runs the 3200 at a meet without a steeple.
/** @type {Record<number, number[]|undefined>} */
const NEAREST = {
  800: [1000],
  1000: [800, MILE, 1600, 1500],
  1500: [MILE, 1600],
  1600: [MILE, 1500],
  [MILE]: [1500, 1600],
  3000: [TWO_MILE, 3200, 5000, 1500],
  3200: [TWO_MILE, 3000, 5000],
  [TWO_MILE]: [3200, 3000, 5000],
  5000: [3200, TWO_MILE, 10000],
  10000: [5000],
  [SC2000]: [3200, TWO_MILE, SC3000, 3000],
  [SC3000]: [SC2000, 3000, 5000],
};
/**
 * The event you run at a meet that holds `offered`, for your chosen event `ev` (or null).
 * @param {number} ev @param {number[]|null|undefined} offered
 */
export function runAs(ev, offered) {
  if (!offered || offered.includes(ev)) return ev;
  return NEAREST[ev]?.find((x) => offered.includes(x)) ?? null;
}
