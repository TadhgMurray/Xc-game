// Runner and coach names. A name comes from the pools for where the runner is from (the
// country for a national team, the region in the US, and now and then abroad for a college
// roster), and a NameBook keeps a field, roster or cast free of repeats: no full name twice,
// and a surname again only once the pool runs out.
//
// pickName uses exactly one draw from the RNG for each part it makes (first, last), as the
// old rng.pick did, so seeded fields still race the same; repeats are stepped past in the
// pool, not re-drawn.

import { NATION_NAMES, US_GROUPS, US_MIX, ABROAD_MIX, COLLEGE_ABROAD, COACH_FIRST_M, COACH_FIRST_F, US_FIRST_M, US_FIRST_F } from '../data/namePools.js';
import { STARS } from '../data/stars.js';

const k = (s) => String(s ?? '').trim().toLowerCase();

// the real runners' names (js/data/stars.js): an invented runner never takes one
const RESERVED = new Set(STARS.map(([f, l]) => k(f) + ' ' + k(l)));

export class NameBook {
  constructor(aths = []) { this.full = new Set(); this.lasts = new Map(); for (const a of aths) if (a?.last) this.add(a.first, a.last); }
  add(first, last) { this.full.add(k(first) + ' ' + k(last)); this.lasts.set(k(last), this.lastCount(last) + 1); return this; }
  has(first, last) { return this.full.has(k(first) + ' ' + k(last)); }
  lastCount(last) { return this.lasts.get(k(last)) || 0; }
}

// a pick from [[weight, value], ...] with u in [0, 1): the value, and u spread again across its share
function share(list, u) {
  const tot = list.reduce((s, x) => s + x[0], 0);
  let t = u * tot;
  for (const [w, v] of list) { if (t < w) return [v, Math.min(t / w, 0.999999)]; t -= w; }
  return [list[list.length - 1][1], 0.999999];
}

// Where a runner's name comes from: [[weight, origin], ...]. An origin is a country code in
// NATION_NAMES or a US group in US_GROUPS.
export function nameMix({ nation = null, region = null, tier = null } = {}) {
  if (nation && nation !== 'USA' && NATION_NAMES[nation]) return [[1, nation]];
  const home = US_MIX[region] || US_MIX.usa;
  if (tier !== 'college') return home;
  return [...home.map(([w, o]) => [w * (1 - COLLEGE_ABROAD), o]), ...ABROAD_MIX.map(([w, o]) => [w * COLLEGE_ABROAD, o])];
}

function pools(origin, sex) {
  const s = sex === 'F' ? 'F' : 'M';
  const n = NATION_NAMES[origin];
  if (n) return { first: [[1, n.first[s]]], last: Array.isArray(n.last) ? n.last : n.last[s] };
  const g = US_GROUPS[origin] || US_GROUPS.us;
  return { first: g.first[s], last: g.last };
}

const ok = (book, f, l) => k(f) !== k(l) && !RESERVED.has(k(f) + ' ' + k(l)) && !(book && book.has(f, l));

// Step through the pools from the drawn places to the first name that fits: a new full
// name with a new surname, else a new full name, else whatever was drawn.
function settle(book, F, i, Lp, j, first, last) {
  const fl = first ? [first] : F, fi = first ? 0 : i;
  const ll = last ? [last] : Lp, li = last ? 0 : j;
  const at = (arr, x) => arr[x % arr.length];
  for (const fresh of [true, false]) {
    for (let a = 0; a < fl.length; a++) {
      const f = at(fl, fi + a);
      for (let b = 0; b < ll.length; b++) {
        const l = at(ll, li + b);
        if (fresh && book && book.lastCount(l) && !last) continue;
        if (ok(book, f, l)) return { first: f, last: l };
      }
      if (fresh && !first) break; // try every surname with the drawn first name before moving it
    }
  }
  return { first: at(fl, fi), last: at(ll, li) };
}

// A name for a runner. `first`/`last` keep the parts already given (the player's own name);
// `book` (a NameBook) is checked and then updated. Returns { first, last, origin }.
export function pickName(rng, { sex = 'M', nation = null, region = null, tier = null, book = null, first = null, last = null } = {}) {
  const mix = nameMix({ nation, region, tier });
  const u1 = first ? null : rng.next();
  const u2 = last ? null : rng.next();
  let origin, F = null, i = 0, Lp = null, j = 0;
  if (u1 != null) {
    const [o, r] = share(mix, u1); origin = o;
    const [arr, r2] = share(pools(o, sex).first, r);
    F = arr; i = Math.floor(r2 * arr.length);
  }
  if (u2 != null) {
    let lo = origin, r = u2;
    // a surname from the same place as the given name, except now and then for an American
    // with a given name any American might have (Kevin Nguyen, Sofia Kowalski)
    const general = F === US_FIRST_M || F === US_FIRST_F;
    if (lo == null) [lo, r] = share(mix, u2);
    else if (!general || u2 < 0.9) r = general ? u2 / 0.9 : u2;
    else [lo, r] = share(mix, (u2 - 0.9) / 0.1);
    origin ??= lo;
    Lp = pools(lo, sex).last; j = Math.floor(r * Lp.length);
  }
  const nm = settle(book, F, i, Lp, j, first, last);
  if (book) book.add(nm.first, nm.last);
  return { ...nm, origin: origin ?? null };
}

// A coach: two draws, a given name of the coaching generation and a surname from the region.
export function coachName(rng, sex = 'M', { region = null, book = null } = {}) {
  const fl = sex === 'F' ? COACH_FIRST_F : COACH_FIRST_M;
  const i = Math.floor(rng.next() * fl.length);
  const [o, r] = share(US_MIX[region] || US_MIX.usa, rng.next());
  const Lp = pools(o, sex).last;
  const nm = settle(book, fl, i, Lp, Math.floor(r * Lp.length), null, null);
  if (book) book.add(nm.first, nm.last);
  return `${nm.first} ${nm.last}`;
}
