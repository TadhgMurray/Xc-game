// What a runner has on besides their uniform, by the day they run in: a long sleeved undershirt, tights, arm sleeves and gloves in the
// cold, glasses. Each goes by a hash of who they are and by the weather at the gun, so it is the same all race and on every device. Only
// seen: the race never asks.

import { hashStr } from '../util.js';
import { hourOf } from '../data/hours.js';
import { kitFor } from './runner.js';

/** @typedef {import('./sceneTypes.js').SceneRace} SceneRace */
/** colors, or none; eyes: glasses; oil: their skin shines; code: all of it in a few letters, for the names of their sprites
 * @typedef {{ under: string | null, tights: string | null, sleeves: string | null, gloves: boolean, eyes: 'clear' | 'sun' | null, oil: boolean, code: string }} Wear */
/** the day as it goes for clothes; sun: 1 out, 0 not, -1 no light for dark glasses @typedef {{ temp: number, snow: boolean, sun: number }} Day */

const BLACK = '#24262d', WHITE = '#eceef1', GRAY = '#8b9099', NAVY = '#232b45';
/** °C: at or under it, very cold; at or under it, cool */
const FREEZING = 0, COOL = 8;

/** the day a race is run on, at the gun @param {SceneRace} race @returns {Day} */
export function dayOf(race) {
  const c = race.course, w = race.weather, fc = w?.fc;
  if (c.indoor) return { temp: 20, snow: false, sun: -1 };
  const kind = fc && fc.rain0 > 0 ? fc.kind0 : null, clear = fc ? fc.sky === 'clear' && !(fc.rain0 > 0) : c.weather === 'clear';
  return { temp: fc?.temp ?? c.temp ?? 12, snow: kind === 'snow' || kind === 'sleet' || (w?.lain ?? 0) > 0, sun: hourOf(race) === 'night' ? -1 : +clear };
}
/** a number from 0 to 1 for someone, another for each thing it is asked for @param {string} id @param {string} of */
const roll = (id, of) => { let h = hashStr(`${of}:${id}`); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

/** What someone has on, or null: nothing but the uniform. @param {string} id @param {Day} day @param {string} color their team's second @param {boolean} [mine] your own
 * runner, made with no glasses @param {boolean} [oil] @returns {Wear | null} */
// eslint-disable-next-line max-params
export function clothesFor(id, day, color, mine = false, oil = false) {
  const very = day.snow || day.temp <= FREEZING, cool = !very && day.temp <= COOL, near = cool ? (COOL - day.temp) / (COOL - FREEZING) : 0;
  const is = (/** @type {string} */ of, /** @type {number} */ p) => p > 0 && roll(id, of) < p;
  const one = (/** @type {string} */ of, /** @type {string[]} */ L) => L[Math.floor(roll(id, of + ' color') * L.length)];
  const under = is('under', very ? 0.34 : 0) ? one('under', [BLACK, BLACK, WHITE, GRAY, color]) : null;
  const tights = is('tights', very ? 1 / 15 : 0) ? one('tights', [BLACK, BLACK, NAVY]) : null;
  const cooler = (/** @type {number} */ freezing, /** @type {number} */ least, /** @type {number} */ more) => { if (very) return freezing; return cool ? least + more * near : 0; };
  const sleeves = !under && is('sleeves', cooler(0.3, 0.1, 0.16)) ? one('sleeves', [BLACK, WHITE, color]) : null;
  const gloves = is('gloves', cooler(0.8, 0.12, 0.45));
  /** @type {Wear['eyes']} */ let eyes = null;
  if (!mine && is('glasses', 0.05)) eyes = 'clear'; else if (is('shades', [0, 0.02, 0.16][day.sun + 1])) eyes = 'sun';
  if (!(under || tights || sleeves || gloves || eyes || oil)) return null;
  return { under, tights, sleeves, gloves, eyes, oil, code: `${under ?? ''}/${tights ?? ''}/${sleeves ?? ''}/${gloves ? 'g' : ''}${eyes?.[0] ?? ''}${oil ? 'o' : ''}` };
}

/** worked out once for each race's runners @type {WeakMap<SceneRace, { day: Day, of: Map<object, Wear | null> }>} */
const known = new WeakMap();
/** What one of a race's runners has on. @param {SceneRace} race @param {Pick<import('./sceneTypes.js').Drawn, 'ath' | 'team'>} r @returns {Wear | null} */
export function wearOf(race, r) {
  let k = known.get(race);
  if (!k) known.set(race, (k = { day: dayOf(race), of: new Map() }));
  let w = k.of.get(r.ath);
  if (w === undefined) {
    const { id } = r.ath, mine = id === 'me';
    // (every career's own runner has the one id)
    k.of.set(r.ath, (w = clothesFor(mine ? `me ${r.ath.first} ${r.ath.last}` : id ?? r.ath.last, k.day, kitFor(r.team).secondary, mine, !!race.oil?.includes(id))));
  }
  return w;
}
