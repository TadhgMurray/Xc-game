// A bottle of olive oil that turns up before some of a career's really cold races. Whether it is there goes by the save and the meet, so a
// reload doesn't change it. It only looks: a runner's own times can go on all players' records, and the race is never told of it.

import { hashStr } from '../util.js';

/** @typedef {{ seed?: number, season: number, wi: number, oil?: string }} Save */

/** really cold, °C; and how often it is there on such a day: about four in five who coach a high school for five seasons see it once */
const COLD = 2, OFTEN = 0.6;
/** @param {Save} s */
const weekOf = (s) => `${s.season}:${s.wi}`;

/** @param {Save} s @param {{ key?: string, name: string, track?: unknown } | null | undefined} meet @param {number | null | undefined} temp @returns {boolean} */
export const oilHere = (s, meet, temp) => !!meet && !meet.track && temp != null && temp <= COLD && hashStr(`oil:${s.seed}:${s.season}:${meet.key}:${meet.name}`) % 1000 < OFTEN * 1000;
/** @param {Save} s */
export const oilOn = (s) => s.oil === weekOf(s);
/** @param {Save} s */
export function putOil(s) { s.oil = weekOf(s); }
/** this week's race, with those it is on @template {{ oil?: string[] }} R @param {Save} s @param {R} race @param {string[]} ids @returns {R} */
export function oilRace(s, race, ids) { if (oilOn(s)) race.oil = ids; return race; }
