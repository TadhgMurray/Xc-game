// A team career's seasons, kept with the save: the shared sheets are dropped as new ones come, so what a season came to
// is copied out of them as it goes (about 3 KB a season for three runners).
import { cleanText } from './netCheck.js';
import { courseFor, meetDistance } from '../data/courses.js';
import { DIVS, okUid, stepPos, meetAt } from './teamCareer.js';

/** @typedef {import('./teamCareer.js').TeamDef} TeamDef @typedef {import('./teamCareer.js').Sheet} Sheet @typedef {import('./teamCareer.js').Row} Row */
/** @typedef {import('./teamCareer.js').TeamPart} TeamPart */
/** @typedef {[number, number, number]} Ran who (their place in `who`), place, 1/100 s */
/** @typedef {[number, string, number | string, number, number, number, Ran[]]} Kept step, division, event (cross country: minus the meters), team's place, of (teams), of (runners), who ran */
/** @typedef {{ s: number, who: [string, string, string][], meets: [number, string, TeamPart, 0 | 1][], res: Kept[] }} Season who: uid, first, last. meets: step, name, part, a championship */

const MAX = 40;
/** @param {[number, ...unknown[]]} a @param {[number, ...unknown[]]} b */
const byStep = (a, b) => a[0] - b[0];

/**
 * Copy the sheets there are into the seasons kept. True if that changed anything.
 * @param {Season[]} past @param {TeamDef} def @param {Record<string, Sheet>} sheets
 * @param {Partial<Record<string, { first: string, last: string } | null>>} names by uid
 */
export function keepSheets(past, def, sheets, names) {
  let changed = false;
  for (const x of Object.values(sheets)) {
    const sex = DIVS[x.div]?.sex, meet = sex && meetAt(def, x.g, sex), pos = stepPos(def, x.g);
    if (!meet || !sex) continue;
    const s = seasonOf(past, pos.season);
    const ran = Object.entries(x.m).map(([u, [place, cs]]) => /** @type {Ran} */ ([whoAt(s, u, names[u]), place, cs])).sort((a, b) => a[1] - b[1]);
    if (!ran.length) continue;
    const ev = x.ev ?? -Math.round(meetDistance(meet, courseFor(meet.course), x.div, sex));
    /** @type {Kept} */
    const k = [x.g, x.div, ev, x.ev == null ? x.tp : 0, x.ev == null ? x.nt : 0, x.of, ran], i = s.res.findIndex((r) => r[0] === k[0] && r[1] === k[1] && r[2] === k[2]);
    if (i >= 0 && JSON.stringify(s.res[i]) === JSON.stringify(k)) continue;
    if (i >= 0) s.res[i] = k; else s.res.push(k);
    if (!s.meets.some((m) => m[0] === x.g)) s.meets.push([x.g, cleanText(meet.name, 'Meet', 60), pos.part, meet.champ ? 1 : 0]);
    s.meets.sort(byStep); s.res.sort(byStep);
    changed = true;
  }
  return changed;
}
/** @param {Season[]} past @param {number} n */
function seasonOf(past, n) {
  let s = past.find((x) => x.s === n);
  if (!s) { s = { s: n, who: [], meets: [], res: [] }; past.push(s); past.sort((a, b) => a.s - b.s); }
  return s;
}
/** @param {Season} s @param {string} uid @param {{ first: string, last: string } | null | undefined} e */
function whoAt(s, uid, e) {
  const i = s.who.findIndex((w) => w[0] === uid);
  return i >= 0 ? i : s.who.push([uid, e?.first ?? 'A', e?.last ?? 'teammate']) - 1;
}

/** @typedef {{ uid: string, name: string, best: { place: number, of: number, meet: string } | null, w: number, l: number, sum: number, n: number }} Line */
/** Each runner's season, whoever beat teammates most first (relays aside). @param {Season} s @returns {Line[]} */
export function seasonLines(s) {
  const out = s.who.map(([uid, first, last]) => /** @type {Line} */ ({ uid, name: `${first} ${last}`, best: null, w: 0, l: 0, sum: 0, n: 0 }));
  for (const [g, , ev, , , of, ran] of s.res) {
    if (typeof ev === 'string') continue;
    for (const [i, place] of ran) {
      const x = out[i], b = x.best;
      if (!b || place < b.place || (place === b.place && of > b.of)) x.best = { place, of, meet: s.meets.find((m) => m[0] === g)?.[1] ?? '' };
      x.sum += place / of; x.n++;
      x.w += ran.filter((r) => r[1] > place).length; x.l += ran.filter((r) => r[1] < place).length;
    }
  }
  return out.filter((x) => x.n).sort((a, b) => b.w - a.w || a.l - b.l || a.sum / a.n - b.sum / b.n);
}
/** The race most of them ran most: a track event, or without track seasons a cross country distance (minus its meters). @param {Season} s @returns {number | null} */
export function mainRace(s) {
  const track = s.res.some((r) => Number(r[2]) > 0);
  /** @type {Map<number, number>} */
  const n = new Map();
  for (const [, , ev, , , , ran] of s.res) if (typeof ev === 'number' && ev > 0 === track) n.set(ev, (n.get(ev) ?? 0) + ran.length);
  return [...n].sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0])).at(0)?.[0] ?? null;
}
/** A runner's best at it by the end of season `s`, 1/100 s (0: none). @param {Season[]} past @param {number} s @param {string} uid @param {number} ev */
export function bestBy(past, s, uid, ev) {
  const all = past.filter((x) => x.s <= s).flatMap((x) => { const i = x.who.findIndex((w) => w[0] === uid); return x.res.filter((r) => r[2] === ev).flatMap((r) => r[6].filter((q) => q[0] === i && q[2] > 0).map((q) => q[2])); });
  return all.length ? Math.min(...all) : 0;
}
/** The team's best place for the teams there: at a championship, if it scored at one. @param {Season} s */
export function teamBest(s) {
  const all = s.res.flatMap(([g, div, , tp, nt]) => { const m = s.meets.find((x) => x[0] === g); return tp > 0 && nt > 1 && m ? [{ div, tp, nt, meet: m[1], champ: m[3] }] : []; });
  return all.sort((a, b) => b.champ - a.champ || a.tp / a.nt - b.tp / b.nt).at(0) ?? null;
}

// --- read back from a save
/** @param {unknown} x @param {number} lo @param {number} hi */
const whole = (x, lo, hi) => (Number.isInteger(x) && Number(x) >= lo && Number(x) <= hi);
/** @param {unknown} x @returns {Season[]} */
export function cleanPast(x) {
  /** @type {Season[]} */
  const out = [];
  for (const v of Array.isArray(x) ? x.slice(-MAX) : []) {
    if (!v || !whole(v.s, 1, 99) || ![v.who, v.meets, v.res].every(Array.isArray) || out.some((o) => o.s === v.s)) continue;
    if (!v.who.every((/** @type {unknown} */ w) => Array.isArray(w) && okUid(w[0]))) continue;
    /** @type {Season['who']} */
    const who = v.who.map((/** @type {unknown[]} */ w) => [String(w[0]), cleanText(w[1], 'A', 16), cleanText(w[2], 'teammate', 18)]);
    /** @type {Season['meets']} */
    const meets = v.meets.filter((/** @type {unknown} */ m) => Array.isArray(m) && whole(m[0], 0, 5000)).map((/** @type {unknown[]} */ m) => [Number(m[0]), cleanText(m[1], 'Meet', 60), m[2] === 'indoor' || m[2] === 'outdoor' ? m[2] : 'xc', m[3] ? 1 : 0]);
    out.push({ s: v.s, who, meets, res: v.res.filter((/** @type {unknown} */ r) => okKept(r, who.length, meets)) });
  }
  return out.sort((a, b) => a.s - b.s);
}
/** @param {unknown} r @param {number} n @param {Season['meets']} meets */
function okKept(r, n, meets) {
  return Array.isArray(r) && r.length === 7 && meets.some((m) => m[0] === r[0]) && Object.hasOwn(DIVS, String(r[1])) && (whole(r[2], -50000, 50000) || (typeof r[2] === 'string' && /^[a-z0-9]{1,12}$/i.test(r[2])))
    && whole(r[3], 0, 500) && whole(r[4], 0, 500) && whole(r[5], 1, 2000) && Array.isArray(r[6]) && r[6].every((q) => Array.isArray(q) && whole(q[0], 0, n - 1) && whole(q[1], 0, 2000) && whole(q[2], 0, 1e7));
}
