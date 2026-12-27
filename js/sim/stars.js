// Real runners in senior fields (js/data/stars.js): which of them a team brings to a race,
// and the athlete each one is. A star is the same runner every time (same id, ratings and
// look), and whether one races is decided from the field itself, so a seeded field is the
// same field every time.

import { RNG, clamp, hashStr } from '../util.js';
import { STARS, STAR_KINDS } from '../data/stars.js';
import { PRO_CLUBS } from '../data/names.js';
import { evMeters, isSteeple, kindOf } from '../data/events.js';
import { randomLook } from './athlete.js';

/** @typedef {import('../data/stars.js').Star} Star */
/** @typedef {import('../data/stars.js').StarKind} StarKind */
/** @typedef {import('./types.js').Athlete} Athlete */
/** @typedef {import('./types.js').Ratings} Ratings */

/** @type {(keyof Ratings)[]} */
const KEYS = ['end', 'spd', 'hil', 'mud', 'kck', 'iq', 'con'];
const DARK = ['#6b4029', '#4a2c1d', '#5a3624', '#7a4a30'];
const LIGHT = ['#f1c9a5', '#e5b48f', '#f6d7bd', '#d19a6e'];
const SKIN = { d: DARK, m: ['#d19a6e', '#b57a50', '#8d5a3b'] };

/** @param {string} s */
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
/** @param {string} first @param {string} last */
export const starId = (first, last) => 's-' + slug(first + ' ' + last);

// A US runner in a race for clubs runs unattached (the clubs are real ones, and nothing here says who runs for which): they
// take a place in the field that a club would have had, and only some of the clubs' places, the same ones every time.
const GROUPS = 8;
/** @param {string} first @param {string} last @param {string} teamId */
const inPlaceOf = (first, last, teamId) => {
  const k = PRO_CLUBS.findIndex((t) => 'p' + t[1] === teamId);
  return k >= 0 && hashStr(starId(first, last)) % GROUPS === k % GROUPS;
};

/** @type {[number, StarKind[]][]} the kinds that race up to each distance */
const FITS = [[1000, ['800']], [1700, ['800', 'mid']], [3300, ['mid', 'long']], [5000, ['mid', 'long', 'xc']],
    [Infinity, ['long', 'xc', 'road']]];
/**
 * Whether a runner of this kind races this event (null: cross country or the roads).
 * @param {StarKind} kind @param {number|null} ev
 */
export function starFits(kind, ev) {
  if (ev == null) return kind === 'xc' || kind === 'long' || kind === 'road';
  if (isSteeple(ev)) return kind === 'steeple';
  if (kindOf(ev)) return false; // (none of them is a sprinter, a jumper or a thrower)
  const m = evMeters(ev);
  return (FITS.find(([up]) => m <= up) ?? FITS[FITS.length - 1])[1].includes(kind);
}

/**
 * The stars who could run for this team: a national team (id 'n' + nation), or for a US runner, unattached, a club's place.
 * @param {{ id: string }} team @param {string} sex @param {number|null} ev
 */
export function starsFor(team, sex, ev = null) {
  return STARS.filter(([f, l, nation, s, , kind]) => s === sex && starFits(kind, ev)
    && (team.id === 'n' + nation || (nation === 'USA' && inPlaceOf(f, l, team.id))));
}

/** @param {Star} star @returns {Athlete & { past?: number }} */
export function makeStar([first, last, nation, sex, level, kind, past = 0, skin = null]) {
  const id = starId(first, last), h = hashStr(id);
  const off = STAR_KINDS[kind];
  const a = /** @type {Ratings} */ (
    Object.fromEntries(KEYS.map((k, i) => [k, clamp(Math.round(level + off[i]), 20, 99)])));
  const look = randomLook(new RNG(h), sex, nation);
  const african = ['KEN', 'ETH', 'UGA', 'ERI'].includes(nation);
  let pal = african ? null : LIGHT;
  if (skin) pal = SKIN[skin];
  if (pal) look.skin = pal[h % pal.length];
  if (pal === DARK) look.hair = '#151515';
  /** @type {Record<StarKind, import('./types.js').Tactic>} */
  const tactic = { 800: 'kick', mid: 'kick', road: 'even', long: 'pack', xc: 'pack', steeple: 'pack' };
  return {
    id, first, last, sex, nation, age: 24 + (h % 9),
    a, pot: clamp(level + 2, 20, 99),
    tactic: tactic[kind] === 'pack' && !(h % 3) ? 'front' : tactic[kind],
    look, fitness: 0.5, fatigue: 0.2, injury: 0,
    star: kind, ...(past ? { past: 1 } : {}), ...(kind === 'steeple' ? { hrd: 86 } : {}),
  };
}

/**
 * Stars to put in a team's generated squad: up to `max` of those who could run, each racing
 * on the day with a chance (less for a runner from an earlier era). `seed` comes from the
 * field, so the same field gets the same stars. Skips anyone already in `book`.
 * @param {{ id: string }} team @param {string} sex @param {number|null} ev @param {number} max @param {number} seed
 * @param {import('./naming.js').NameBook|null} book
 */
// eslint-disable-next-line max-params -- the call shape game/fields.js uses
export function pickStars(team, sex, ev, max, seed, book = null) {
  const rng = new RNG(seed);
  /** @type {ReturnType<typeof makeStar>[]} */
  const out = [];
  for (const s of rng.shuffle(starsFor(team, sex, ev))) {
    if (out.length >= max) break;
    if (book?.has(s[0], s[1])) continue;
    if (rng.chance(s[6] ? 0.12 : 0.35)) out.push(makeStar(s));
  }
  return out;
}
