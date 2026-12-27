// Track events. An event is a number, and for most events it is simply the distance in
// meters. Four are not: the mile (1609, run over 1609.344 m) and the two mile (3219,
// 3218.688 m), and the steeplechases, which need their own codes so a 3000 m steeple
// never shares a PR or a records list with a flat 3000 (2001 is the 2000 m steeplechase,
// 3001 the 3000 m steeplechase). Nothing here imports anything, so any module can use it.
//
// The sprints, hurdles, jumps, throws and multis (docs/events-plan.md) are numbers too. A flat sprint is its distance. A
// hurdle race is its distance and 1, as a steeplechase is. A jump, a throw or a multi has no distance: its code is
// 15001 or more, longer than any race here, and under the 20,000 an online room's settings may hold (net/protocol.js).

export const MILE = 1609, TWO_MILE = 3219, SC2000 = 2001, SC3000 = 3001;
export const H55 = 56, H60 = 61, H100 = 101, H110 = 111, H300 = 301, H400 = 401;
export const HJ = 15001, PV = 15002, LJ = 15003, TJ = 15004, SP = 15011, DT = 15012, HT = 15013, WT = 15014, JT = 15015;
/** PEN, HEPI: indoors, women and men. HEP, DEC: outdoors. PENO: high school girls' outdoors, where a state has it. */
export const PEN = 15021, HEPI = 15022, HEP = 15023, DEC = 15024, PENO = 15025;

/**
 * m: the distance actually run. steeple: barrier jumps and water jumps (World Athletics
 * rules: 28 and 7 in the 3000 m, 18 and 5 in the 2000 m; five jumps a lap with the water
 * fourth, and none on the part-lap from the start).
 * kind: what it is, where it isn't a distance race ('jump': long and triple, 'height': high jump and pole vault). m is 0
 * for what isn't run.
 * @typedef {'sprint' | 'hurdles' | 'height' | 'jump' | 'throw' | 'multi'} EventKind
 * @typedef {{ name: string, short: string, m: number, kind?: EventKind, steeple?: { barriers: number, water: number } }} EventInfo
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
  55: { name: '55 m', short: '55 m', m: 55, kind: 'sprint' }, // indoors, in some high school states
  60: { name: '60 m', short: '60 m', m: 60, kind: 'sprint' },
  100: { name: '100 m', short: '100 m', m: 100, kind: 'sprint' },
  200: { name: '200 m', short: '200 m', m: 200, kind: 'sprint' },
  300: { name: '300 m', short: '300 m', m: 300, kind: 'sprint' }, // indoors, in some high school states
  400: { name: '400 m', short: '400 m', m: 400, kind: 'sprint' },
  [H55]: { name: '55 m hurdles', short: '55 mH', m: 55, kind: 'hurdles' },
  [H60]: { name: '60 m hurdles', short: '60 mH', m: 60, kind: 'hurdles' },
  [H100]: { name: '100 m hurdles', short: '100 mH', m: 100, kind: 'hurdles' },
  [H110]: { name: '110 m hurdles', short: '110 mH', m: 110, kind: 'hurdles' },
  [H300]: { name: '300 m hurdles', short: '300 mH', m: 300, kind: 'hurdles' },
  [H400]: { name: '400 m hurdles', short: '400 mH', m: 400, kind: 'hurdles' },
  [HJ]: { name: 'High jump', short: 'HJ', m: 0, kind: 'height' },
  [PV]: { name: 'Pole vault', short: 'PV', m: 0, kind: 'height' },
  [LJ]: { name: 'Long jump', short: 'LJ', m: 0, kind: 'jump' },
  [TJ]: { name: 'Triple jump', short: 'TJ', m: 0, kind: 'jump' },
  [SP]: { name: 'Shot put', short: 'SP', m: 0, kind: 'throw' },
  [DT]: { name: 'Discus', short: 'DT', m: 0, kind: 'throw' },
  [HT]: { name: 'Hammer', short: 'HT', m: 0, kind: 'throw' },
  [WT]: { name: 'Weight throw', short: 'WT', m: 0, kind: 'throw' },
  [JT]: { name: 'Javelin', short: 'JT', m: 0, kind: 'throw' },
  [PEN]: { name: 'Pentathlon', short: 'Pent', m: 0, kind: 'multi' },
  [PENO]: { name: 'Pentathlon', short: 'Pent', m: 0, kind: 'multi' },
  [HEPI]: { name: 'Heptathlon', short: 'Hep', m: 0, kind: 'multi' },
  [HEP]: { name: 'Heptathlon', short: 'Hep', m: 0, kind: 'multi' },
  [DEC]: { name: 'Decathlon', short: 'Dec', m: 0, kind: 'multi' },
};

/** what an event is; undefined: a distance race or a relay. @param {number|string|null|undefined} ev */
export const kindOf = (ev) => EVENTS[Number(ev)]?.kind;
/** A jump or a throw. @param {number|string|null|undefined} ev */
export const isField = (ev) => { const k = kindOf(ev); return k === 'height' || k === 'jump' || k === 'throw'; };
/** @param {number|string|null|undefined} ev */
export const isMulti = (ev) => kindOf(ev) === 'multi';
/** Is a bigger mark the better one: a jump, a throw, a multi's points? @param {number|string|null|undefined} ev */
export const biggerWins = (ev) => isField(ev) || isMulti(ev);
/** Is it measured with the wind: the sprints and hurdles up to 200 m, long and triple, outdoors? @param {number|string|null|undefined} ev */
export const hasWind = (ev) => { const k = kindOf(ev), m = EVENTS[Number(ev)]?.m ?? 0; return k === 'jump' || ((k === 'sprint' || k === 'hurdles') && m <= 200); };

/**
 * The group an event is coached and entered in: distance races and their relays, sprints with hurdles and the short relays, jumps,
 * throws, multis. @param {number|string|null|undefined} ev @returns {'dist' | 'spr' | 'jmp' | 'thr' | 'mul'}
 */
export function groupOf(ev) {
  const k = kindOf(ev);
  if (k === 'sprint' || k === 'hurdles' || ev === '4x100' || ev === '4x200' || ev === 'smr') return 'spr';
  if (k === 'height' || k === 'jump') return 'jmp';
  if (k === 'throw') return 'thr';
  return k === 'multi' ? 'mul' : 'dist';
}

/** @param {number|string} ev */
export const evMeters = (ev) => EVENTS[+ev]?.m ?? +ev;
/** @param {number|string} ev */
export const isSteeple = (ev) => !!EVENTS[+ev]?.steeple;
// relays in a career's results (the race engine's own table is in sim/relay.js): [name, short]
/** @type {Record<string, [string, string]|undefined>} */
export const RELAY_NAMES = { dmr: ['Distance medley relay', 'DMR'], '4x800': ['4×800 m relay', '4×800'],
    '4x400': ['4×400 m relay', '4×400'], '4x1600': ['4×1600 m relay', '4×1600'],
    '4x100': ['4×100 m relay', '4×100'], '4x200': ['4×200 m relay', '4×200'], smr: ['Sprint medley relay', 'SMR'] };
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
