// How fast each state's State meet is, from its real results (js/data/stateMarks.js).

import { clamp } from '../util.js';
import { STATE_MARKS } from '../data/stateMarks.js';
import { BASE_LEVEL } from './fields.js';

/** @typedef {'hsB' | 'hsG'} Div @typedef {{ win: number, eighth: number }} Pair */

/**
 * What a runner fit for an event to a level (eventFit, sim/trackEvents.js) runs at State, in seconds, at these levels: 40
 * seeded races at each, the winner and the 8th on the one line to 1.5%.
 */
const AT = [30, 38, 46, 54, 62, 70, 78, 86, 94];
/** @type {Record<Div, Record<number, number[]>>} */
const RUNS = {
  hsB: { 800: [162, 150.9, 141, 132.2, 124.5, 117.9, 112.3, 107.8, 104.2],
    1600: [346.5, 325.2, 306.2, 289.2, 274.2, 261, 249.5, 239.6, 231.1],
    3200: [732.4, 693.1, 657.5, 625.3, 596.2, 570.1, 546.8, 526, 507.7] },
  hsG: { 800: [185.1, 172.2, 160.8, 150.7, 141.9, 134.4, 128.1, 123, 119.1],
    1600: [396.4, 373.4, 352.6, 333.7, 316.8, 301.6, 288.2, 276.5, 266.4],
    3200: [837.1, 792.2, 751.9, 715.6, 683, 653.4, 626.7, 602.5, 580.5] },
};
// Cross country over 5000 m by the endurance rating, on the middle one of our State courses, and how much slower each is.
const XC_AT = [40, 50, 60, 70, 80, 90];
/** @type {Record<Div, number[]>} */
const XC = { hsB: [1113.3, 1042.1, 979.7, 925.1, 877.4, 835.8], hsG: [1271.9, 1190, 1118.4, 1055.9, 1001.4, 954] };
/** @type {Record<string, number>} */
const SLOW = { apalachee: 1.023, detweiller: 0.984, glendoveer: 1.019, iveyredmon: 1.025, mis: 0.981, obetz: 0.994, woodward: 0.979 };

/** Real national meets, one year each (Arcadia, the Nike and New Balance nationals and the Brooks PR, all 2026), as the 1600 and
 * 3200: the winner and 8th in seconds. @type {Record<string, Record<Div, Record<number, [number, number]>>>} */
const NATIONAL = {
  nats: { hsB: { 800: [109.6, 112], 1600: [240, 244.5], 3200: [521.7, 532.3] },
    hsG: { 800: [126.2, 128.5], 1600: [277.5, 285], 3200: [573.6, 601.8] } },
  arcadia: { hsB: { 800: [110.7, 112.7], 1600: [246.5, 253.3], 3200: [511.8, 523.2] },
    hsG: { 800: [128.6, 131.7], 1600: [279.5, 292.3], 3200: [590.8, 602.8] } },
};
/** @type {Record<string, string>} */
const NATIONAL_AT = { tnats: 'nats', inbni: 'nats', tarcadia: 'arcadia' };
// (a state's league meet and rounds have its code too: only these are its State)
const STATE_KEYS = ['tstate', 'istate'];

/** Where `t` is in a falling line of times, as its level. @param {number[]} at @param {number[]} T @param {number} t */
function levelIn(at, T, t) {
  let i = 1;
  while (i < at.length - 1 && t < T[i]) i++;
  return clamp(at[i - 1] + ((T[i - 1] - t) / (T[i - 1] - T[i])) * (at[i] - at[i - 1]), 20, 94);
}
/** @param {Div} div @param {number} ev 800, 1600 or 3200 @param {number} level */
export function timeFor(div, ev, level) {
  const T = RUNS[div][ev], i = clamp(Math.floor((level - AT[0]) / 8), 0, AT.length - 2);
  return T[i] + ((level - AT[i]) / 8) * (T[i + 1] - T[i]);
}

/** A state's classes, the largest first. Virginia's and Missouri's are plain numbers, 6 and 5 the largest, and an object
 * gives those smallest first. @param {Record<string, unknown>} S */
const classesOf = (S) => Object.keys(S).filter((k) => k !== 'MOC').sort((a, b) => (Number(b) - Number(a)) || 0);
/** A state's marks for an event: the class asked for, else the largest with it, else the race all classes run together
 * (California's and New York's only one; elsewhere a meet of champions after State). A class that isn't in it: the same.
 * @template {keyof import('../data/stateMarks.js').Marks} E @param {string} state @param {Div} div @param {E} ev @param {string | null | undefined} cls */
function marksOf(state, div, ev, cls) {
  const S = Object.hasOwn(STATE_MARKS, state) ? STATE_MARKS[state] : {};
  const has = (/** @type {string} */ k) => (Object.hasOwn(S, k) ? S[k][div]?.[ev] : null) ?? null;
  return (cls == null ? null : has(cls)) ?? classesOf(S).map(has).find(Boolean) ?? has('MOC');
}
/** The track event a state has results for that is nearest to one it may not have (the 5000, the steeple). @param {number} m meters */
const near = (m) => {
  if (m <= 800) return 800;
  return m <= 1700 ? 1600 : 3200;
};
/** How far the 8th is behind where nobody's 8th was found, as a share of the time. */
const GAP = 0.035;

/** @param {Div} div @param {800 | 1600 | 3200} e @param {number} win @param {number | null} eighth @returns {Pair} */
function levels(div, e, win, eighth) {
  const T = RUNS[div][e], w = levelIn(AT, T, win);
  // (an 800's 8th is the last of eight, who falls back further than their level: a quicker one runs the time)
  return { win: w, eighth: Math.min(w - 1, levelIn(AT, T, eighth ?? win * (1 + GAP)) + (e === 800 ? 4 : 0)) };
}
/** Fewer of the best run the 5000: 4 levels under the 3200's (the 2026 nationals: 14:09 and 16:20, 8:45 and 9:37 for two miles).
 * @param {Pair} L @param {number} meters */
const over = (L, meters) => (meters >= 5000 ? { win: L.win - 4, eighth: L.eighth - 4 } : L);
/** The levels of the winner and 8th of a cross country State. @param {string} state @param {Div} div @param {string | null | undefined} cls @returns {Pair | null} */
function xcLevels(state, div, cls) {
  const m = marksOf(state, div, 'xc', cls);
  if (!m) return null;
  const k = SLOW[m[2] ?? ''] ?? 1, w = levelIn(XC_AT, XC[div], m[0] / k);
  return { win: w, eighth: Math.min(w - 1, levelIn(XC_AT, XC[div], (m[1] ?? m[0] * (1 + GAP)) / k)) };
}
/**
 * The levels of the winner and 8th of a high school track race that has a real one to go by, for setFront (sim/trackEvents.js):
 * a State meet's by its state and class, the nationals' and Arcadia's. A class with only its cross country (California's: all
 * its classes run one 1600) is as far behind its state's best on the track as it is there. null: any other meet.
 * @param {{ key?: string, st?: string, cls?: string | null }} meet @param {Div} div @param {number} meters @returns {Pair | null}
 */
export function realFront({ key, st: state, cls }, div, meters) {
  const e = near(meters), nat = NATIONAL_AT[key ?? ''];
  if (nat) return over(levels(div, e, ...NATIONAL[nat][div][e]), meters);
  const m = state && STATE_KEYS.includes(key ?? '') ? marksOf(state, div, e, cls) : null;
  if (!state || !m) return null;
  const L = levels(div, e, m[0], m[1] ?? null), own = cls == null ? null : STATE_MARKS[state][cls]?.[div];
  if (own?.xc && !own[e]) {
    const all = Object.keys(STATE_MARKS[state]).map((k) => xcLevels(state, div, k)?.win ?? 0);
    const back = Math.max(0, Math.max(...all) - (xcLevels(state, div, cls)?.win ?? 0));
    L.win -= back; L.eighth -= back;
  }
  return over(L, meters);
}

/**
 * A state's State meet: what it is won in and its 8th place's time, in seconds (cross country's: as over 5000 m where it's
 * really run), and for cross country the level and spread to draw its field at (`lvl` over BASE_LEVEL.hs, `wide` as in
 * fields.js). null for a state with no results. A track field needs only `st` (and `cls`) on its meet (realFront).
 * @param {string | null | undefined} state @param {{ div: Div, ev: number | null, cls?: string | null }} o ev null: cross country
 * @returns {{ win: number, eighth: number, lvl: number, wide: number } | null}
 */
export function stateField(state, { div, ev, cls }) {
  if (!state) return null;
  if (ev != null) {
    const e = near(ev), L = realFront({ key: 'tstate', st: state, cls }, div, ev), k = (ev / e) ** 1.07;
    return L && { win: timeFor(div, e, L.win) * k, eighth: timeFor(div, e, L.eighth - (e === 800 ? 4 : 0)) * k, lvl: 9, wide: 1 };
  }
  const L = xcLevels(state, div, cls), m = marksOf(state, div, 'xc', cls);
  if (!L || !m) return null;
  // the first of 22 schools' sevens is about 12 levels over the field's own, 8 more for each 1 of `wide`; the 8th 6 and 5
  const wide = clamp(1 + (L.win - L.eighth - 6) / 3, 0.6, 2), two = (/** @type {number} */ x) => Math.round(x * 100) / 100;
  return { win: m[0], eighth: m[1] ?? m[0] * (1 + GAP), lvl: two(L.win - BASE_LEVEL.hs - 12 - 8 * (wide - 1)), wide: two(wide) };
}
