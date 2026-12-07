// Runner and coach names. A name comes from the pools for where the runner is from (the
// country for a national team, the region in the US, and now and then abroad for a college
// roster), and a NameBook keeps a field, roster or cast free of repeats: no full name twice,
// and a surname again only once the pool runs out.
//
// pickName uses exactly one draw from the RNG for each part it makes (first, last), so seeded
// fields still race the same; repeats are stepped past in the pool, not re-drawn.

import * as P from '../data/namePools.js';
import { STARS } from '../data/stars.js';

/** @typedef {import('../util.js').RNG} RNG */
/** @typedef {'M'|'F'} Sex */
/** @template V @typedef {[weight: number, value: V][]} Mix */
/** @typedef {{ first: Record<Sex, string[]>, last: string[] | Record<Sex, string[]> }} NationPool */
/** @typedef {{ first: Record<Sex, Mix<string[]>>, last: string[] }} UsGroup */

const NATION = /** @type {Record<string, NationPool>} */ (P.NATION_NAMES);
const GROUPS = /** @type {Record<string, UsGroup>} */ (/** @type {unknown} */ (P.US_GROUPS));
const US_MIX = /** @type {Record<string, Mix<string>>} */ (P.US_MIX);

/** @param {string|null|undefined} s */
const k = (s) => String(s ?? '').trim().toLowerCase();
/** @param {string} f @param {string} l */
const full = (f, l) => k(f) + ' ' + k(l);

// the real runners' names (js/data/stars.js): an invented runner never takes one
const RESERVED = new Set(STARS.map(([f, l]) => full(f, l)));

export class NameBook {
  /** @param {readonly ({ first: string, last?: string } | null | undefined)[]} aths */
  constructor(aths = []) {
    /** @type {Set<string>} */ this.full = new Set();
    /** @type {Map<string, number>} */ this.lasts = new Map();
    for (const a of aths) if (a?.last) this.add(a.first, a.last);
  }
  /** @param {string} first @param {string} last */
  add(first, last) { this.full.add(full(first, last)); this.lasts.set(k(last), this.lastCount(last) + 1); return this; }
  /** @param {string} first @param {string} last */
  has(first, last) { return this.full.has(full(first, last)); }
  /** @param {string} last */
  lastCount(last) { return this.lasts.get(k(last)) ?? 0; }
}

/**
 * A pick from [[weight, value], ...] with u in [0, 1): the value, and u spread again across its share.
 * @template V @param {Mix<V>} list @param {number} u @returns {[V, number]}
 */
function share(list, u) {
  let t = u * list.reduce((s, x) => s + x[0], 0);
  for (const [w, v] of list) { if (t < w) return [v, Math.min(t / w, 0.999999)]; t -= w; }
  return [list[list.length - 1][1], 0.999999];
}

/**
 * Where a runner's name comes from: [[weight, origin], ...]. An origin is a country code in
 * NATION_NAMES or a US group in US_GROUPS.
 * @param {{ nation?: string|null, region?: string|null, tier?: string|null }} o
 * @returns {Mix<string>}
 */
export function nameMix({ nation = null, region = null, tier = null } = {}) {
  if (nation && nation !== 'USA' && nation in NATION) return [[1, nation]];
  const home = US_MIX[region ?? ''] ?? US_MIX.usa;
  if (tier !== 'college') return home;
  const ab = P.COLLEGE_ABROAD;
  return [...home.map(([w, o]) => /** @type {[number, string]} */ ([w * (1 - ab), o])),
    .../** @type {Mix<string>} */ (P.ABROAD_MIX).map(([w, o]) => /** @type {[number, string]} */ ([w * ab, o]))];
}

/** @param {string} origin @param {string} sex @returns {{ first: Mix<string[]>, last: string[] }} */
function pools(origin, sex) {
  const s = sex === 'F' ? 'F' : 'M';
  if (origin in NATION) { const n = NATION[origin]; return { first: [[1, n.first[s]]],
      last: Array.isArray(n.last) ? n.last : n.last[s] }; }
  const g = GROUPS[origin] ?? GROUPS.us;
  return { first: g.first[s], last: g.last };
}

/** @typedef {{ arr: string[], at: number }} Drawn a pool and the place drawn in it */

/**
 * Step through the pools from the drawn places to the first name that fits: a new full name
 * with a new surname, else a new full name, else whatever was drawn. `given` parts are fixed.
 * @param {NameBook|null} book @param {Drawn} F @param {Drawn} L
 * @param {{ first: string|null, last: string|null }} given
 */
function settle(book, F, L, given) {
  /** @param {Drawn} d @param {number} x */
  const at = (d, x) => d.arr[(d.at + x) % d.arr.length];
  for (const fresh of [true, false]) {
    for (let a = 0; a < F.arr.length; a++) {
      const f = at(F, a);
      for (let b = 0; b < L.arr.length; b++) {
        const l = at(L, b);
        if (fresh && book?.lastCount(l) && !given.last) continue;
        if (k(f) !== k(l) && !RESERVED.has(full(f, l)) && !book?.has(f, l)) return { first: f, last: l };
      }
      if (fresh && !given.first) break; // try every surname with the drawn first name before moving it
    }
  }
  return { first: at(F, 0), last: at(L, 0) };
}

/** @typedef {Drawn & { origin: string|null }} Origin */
/** @param {string} name @returns {Origin} a part already given */
const fixed = (name) => ({ arr: [name], at: 0, origin: null });

/**
 * A given name's origin and place in its pool.
 * @param {Mix<string>} mix @param {number} u @param {string} sex @returns {Origin}
 */
function drawFirst(mix, u, sex) {
  const [origin, r] = share(mix, u);
  const [arr, r2] = share(pools(origin, sex).first, r);
  return { origin, arr, at: Math.floor(r2 * arr.length) };
}

/**
 * A surname's origin and place in its pool: from the same place as the given name, except now
 * and then for an American with a given name any American might have (Kevin Nguyen, Sofia Kowalski).
 * @param {Mix<string>} mix @param {number} u @param {string} sex @param {Origin} F @returns {Origin}
 */
function drawLast(mix, u, sex, F) {
  const general = F.arr === P.US_FIRST_M || F.arr === P.US_FIRST_F;
  let lo = F.origin, r = u;
  if (lo == null || (general && u >= 0.9)) [lo, r] = share(mix, lo == null ? u : (u - 0.9) / 0.1);
  else if (general) r = u / 0.9;
  const arr = pools(lo, sex).last;
  return { origin: lo, arr, at: Math.floor(r * arr.length) };
}

/**
 * A name for a runner. `first`/`last` keep the parts already given (the player's own name);
 * `book` is checked and then updated.
 * @param {RNG} rng
 * @param {{ sex?: string, nation?: string|null, region?: string|null, tier?: string|null, book?: NameBook|null,
 *   first?: string|null, last?: string|null }} o
 * @returns {{ first: string, last: string, origin: string|null }}
 */
export function pickName(rng, o = {}) {
  const sex = o.sex ?? 'M', book = o.book ?? null, given = { first: o.first ?? null, last: o.last ?? null };
  const mix = nameMix(o);
  const F = given.first ? fixed(given.first) : drawFirst(mix, rng.next(), sex);
  const L = given.last ? fixed(given.last) : drawLast(mix, rng.next(), sex, F);
  const nm = settle(book, F, L, given);
  book?.add(nm.first, nm.last);
  return { ...nm, origin: F.origin ?? L.origin };
}

/**
 * A coach: two draws, a given name of the coaching generation and a surname from the region.
 * @param {RNG} rng @param {string} sex @param {{ region?: string|null, book?: NameBook|null }} o
 */
export function coachName(rng, sex = 'M', { region = null, book = null } = {}) {
  const fl = /** @type {string[]} */ (sex === 'F' ? P.COACH_FIRST_F : P.COACH_FIRST_M);
  const i = Math.floor(rng.next() * fl.length);
  const [o, r] = share(US_MIX[region ?? ''] ?? US_MIX.usa, rng.next());
  const Lp = pools(o, sex).last;
  const nm = settle(book, { arr: fl, at: i }, { arr: Lp, at: Math.floor(r * Lp.length) }, { first: null, last: null });
  book?.add(nm.first, nm.last);
  return `${nm.first} ${nm.last}`;
}
