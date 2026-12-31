// The fall's meets before the season starts (coach mode): which to go to, what they cost, and a home meet of your own. Every meet has a
// worth, 0 to 100, that says how many teams come and how good they are (1 to 5 stars). It goes up when the meet is held again and when its
// school is good, and down in a year without it. Other schools' meets go by the same rule: a small one may not be held next year, a big old
// one almost always is, and new ones start. All of it is kept in the save as `d.book`; a save without one has the calendar it always had.
// Nothing here changes a season that has begun, and nobody is asked for money for the calendar the game would have picked.

import { RNG, clamp, hashStr } from '../util.js';
import { COURSES, courseById, raceDistance } from '../data/courses.js';
import { PRO_CLUBS } from '../data/names.js';
import { MADE_MEETS, REAL_MEETS } from '../data/meets.js';
import { PLACES, STATES_N, isState, miles, placeName, placeOfCourse } from '../data/places.js';
import { STARTERS, starterDoc } from '../data/starterCourses.js';
import { decodeCourse, encodeCourse } from './ownCode.js';
import { cleanDoc } from './ownCourse.js';
import { mayBeIn } from './ownLooks.js';
import { lend } from './ownStore.js';
import { COLLEGE_ROWS, programById } from './programs.js';
import * as HL from './hsLeague.js';

/** @typedef {import('./manager.js').Dynasty} Team */
/** @typedef {import('./manager.js').DMeet} DMeet */
/** @typedef {import('./manager.js').Sched} Sched */
/** @typedef {import('../sim/types.js').Course} Course */
/** A meet another school started. n: its name; c: the course; st: its state; h: the school; b: how good that school is; p: its worth; w: its week; y: years held; off: years it hasn't been
 * @typedef {{ id: string, n: string, c: string, st: string, h: string, b: number, p: number, w: number, y: number, off?: number }} Small */
/** Your own. last: the season it was last held; w: the week it was in @typedef {{ n: string, c: string, p: number, y: number, last: number, w: number }} Home */
/** s: the season it is up to; set: the season the calendar was settled for; real: worth and years off of the big meets, where they aren't what they were; small: other schools' meets; home, and home0 as it was before this season's plan; picks: what each open
 * week holds (a meet's id, 'home' or 'train'); def: the calendar as the game had it; paid: what has come out of the budget (thousands); codes: the made courses in the save, by id; news: what isn't held and what is new
 * @typedef {{ s: number, set?: number, real: Record<string, [number, number]>, small: Small[], home: Home | null, picks: Record<string, string>, def?: Sched[], home0?: Home | null, paid?: number, codes: Record<string, string>, n: number,
 *   news?: { off: string[], new: string[] } }} Book */
/** A meet to choose. fee, trip: thousands of dollars; mi: miles; top: only this many best are asked (0: anyone); in: you are; def: the game's own pick for the week
 * @typedef {{ id: string, meet: DMeet, stars: number, p: number, st: string, mi: number, fee: number, trip: number, top: number, in: boolean, def: boolean }} Offer */
/** @typedef {{ n: string, c: string, w: number }} Host */

// --- how good a meet is --------------------------------------------------------------
/** The stars, by its worth. @param {number} p */
export const starsOf = (p) => (p < 25 ? 1 : p < 43 ? 2 : p < 62 ? 3 : p < 80 ? 4 : 5);
/** How many teams come. @param {number} p @param {string} tier */
export const teamsOf = (p, tier) => (tier === 'pro' ? Math.round(clamp(4 + p * 0.1, 5, 13)) : Math.round(5 + p * (tier === 'hs' ? 0.2 : 0.22)));
/** What part of the field are the best around, not just whoever is near. @param {number} p */
export const topPart = (p) => clamp((p - 15) / 100, 0, 0.75);
/** A year on, held: the more it is held the more come, up to a point, and a good team's meet goes up faster. @param {number} p @param {number} host how good its school is, 0 to 100 */
export const grown = (p, host) => clamp(p + 3 * (1 - p / 100) + 0.1 * (host - p), 1, 99);
export const SKIP = 8;
/** The chance a meet isn't held this year. @param {number} p */
export const offOdds = (p) => 0.002 + 0.16 * ((100 - clamp(p, 0, 100)) / 100) ** 3;
/** How good a team is on that scale, from its strength in the league. @param {string} tier @param {number} s */
export const hostRating = (tier, s) => clamp(Math.round(tier === 'hs' ? 50 + 5 * s : 72 + 4 * s), 10, 99);
/** What a brand new meet is worth. @param {number} host */
export const newWorth = (host) => clamp(Math.round(8 + 0.2 * (host - 50)), 5, 18);
/** Who is asked to one this big: the best so many (0: anybody). @param {number} stars @param {string} tier */
export const invites = (stars, tier) => (tier === 'pro' || stars < 4 ? 0 : tier === 'hs' ? [70, 25][stars - 4] : [140, 60][stars - 4]);

// --- what it costs (thousands of dollars) --------------------------------------------
const FEE = { hs: [0.05, 0.075, 0.1, 0.14, 0.18], college: [0.1, 0.2, 0.3, 0.45, 0.6] };
const round = (/** @type {number} */ k) => Math.round(k * 100) / 100;
/** @param {string} tier @param {number} stars */
export const feeOf = (tier, stars) => FEE[tier === 'hs' ? 'hs' : 'college'][clamp(stars, 1, 5) - 1];
/** Getting there and back: a bus, a night away past 250 miles, a flight past 650. @param {string} tier @param {number} mi */
export function tripOf(tier, mi) {
  if (tier === 'hs') return round(mi > 650 ? 3 + mi * 0.0005 : 0.05 + mi * 0.0022 + (mi > 250 ? 0.4 : 0));
  return round(mi > 650 ? 5 + mi * 0.001 : 0.15 + mi * 0.004 + (mi > 250 ? 0.8 : 0));
}
/** A home meet: what the teams pay, and what it takes to put on. @param {string} tier @param {number} p */
export function hosting(tier, p) {
  const n = teamsOf(p, tier), inn = round((n - 1) * feeOf(tier, starsOf(p))), out = round(tier === 'hs' ? 0.3 + 0.045 * n : 1 + 0.2 * n);
  return { n, in: inn, out, net: round(inn - out) };
}
/** what a high school may spend past its usual trips, and any coach with no budget of their own */ const SPARE = 0.6;
/** @param {number} k thousands */
export const dollars = (k) => `$${Math.round(k * 1000).toLocaleString('en-US')}`;

// --- where ---------------------------------------------------------------------------
/** what state a club is in, where its line doesn't say @type {Record<string, string>} */
const CLUB_AT = { SWO: 'OR', NYAC: 'NY', GRC: 'DC', SAUC: 'MA' };
/** The state the team is in. @param {Pick<Team, 'tier' | 'team' | 'region'>} d */
export function homeSt(d) {
  if (d.tier === 'hs') return HL.stateOf(d.team.id, d.region);
  if (d.tier === 'college') return programById(d.team.id)?.state ?? 'NY';
  const id = d.team.id.slice(1), row = PRO_CLUBS.find((t) => t[1] === id);
  return CLUB_AT[id] ?? PLACES.find((p, i) => i < STATES_N && String(row?.[5] ?? '').includes(p[1]))?.[0] ?? 'NY';
}
/** @param {string} id a club's */
export const clubState = (id) => homeSt({ tier: 'pro', team: /** @type {Team['team']} */ ({ id }), region: '' });
/** Where a course is ('' where nobody can say). @param {string} id */
export function courseSt(id) {
  const c = courseById(id);
  if (!c?.own) return placeOfCourse(c);
  return c.own.loc ?? PLACES.find((p) => mayBeIn(/** @type {NonNullable<Course['own']>} */ (c.own), p[0]))?.[0] ?? (c.country === 'GBR' ? 'GBR' : '');
}
/** Can this level race that far? A made course has the one distance. @param {string} tier @param {string} sex @param {number} D */
export const fits = (tier, sex, D) => (tier === 'hs' ? D >= 4000 && D <= 6000 : D >= 5000 && D <= (sex === 'F' ? 8100 : 12100));
/** @type {Map<string, { id: string, course: Course, at: string, D: number }> | null} */ let made = null;
/** The game's own made courses, as courses, by what they are called in starterCourses.js. */
function starters() {
  if (!made) {
    made = new Map();
    for (const s of STARTERS) {
      const doc = MADE_MEETS[s.id] ? starterDoc(s, decodeCourse, cleanDoc) : null;
      if (doc && s.at) { const c = lend(doc); made.set(s.id, { id: s.id, course: c, at: s.at, D: Number(c.dist?.hs) }); }
    }
  }
  return made;
}
/** The nearest real courses a team could use: its state's, or where it has none those of the states around. @param {string} st @param {string} tier @returns {string[]} */
export function coursesNear(st, tier) {
  const all = COURSES.filter((c) => c.country === 'USA' && !c.track && !c.indoor && !c.own), at = (/** @type {Course} */ c) => miles(st, placeOfCourse(c));
  const near = all.filter((c) => placeOfCourse(c) === st), list = near.length ? near : all.filter((c) => at(c) <= 260);
  const L = list.length ? list : [...all].sort((a, b) => at(a) - at(b)).slice(0, 3);
  const div = tier === 'hs' ? null : 'colM', long = div ? L.filter((c) => raceDistance(c, 'colM') >= 7000) : L;
  return (long.length ? long : L).map((c) => c.id);
}
/** Is a made course near enough for a home meet: in the state (or the ones next to it, if the state has no course of the game's), or it doesn't say and may be. @param {{ loc?: string, look: string }} doc @param {string} st */
export function isNear(doc, st) {
  if (mayBeIn(doc, st)) return true;
  return !!doc.loc && isState(doc.loc) && !COURSES.some((c) => placeOfCourse(c) === st) && miles(doc.loc, st) <= 260;
}

// --- the other schools' meets ----------------------------------------------------------
/** What a list of meets is made for. hosts: the schools around, at: the state one is in, where that isn't the team's own @typedef {{ tier: string, sex: string, st: string, hosts: { id: string, name: string, s: number, at?: string }[], used: Set<string>, real?: boolean }} Around */
const CLUB_END = / (Track Club|Running Club|Distance Project|Elite Running)$/;
const ENDS = ['Invitational', 'Classic', 'Invitational', 'Open', 'Invitational', 'Harrier Classic'];
/** One more meet, by some school near. @param {RNG} rng @param {Around} a @param {number} w its week @param {string} id @param {boolean} [fresh] just started @returns {Small | null} */
function startOne(rng, a, w, id, fresh = false) {
  const free = a.hosts.filter((h) => !a.used.has(h.id)), h = free.length ? rng.pick(free) : null;
  if (!h) return null;
  const at = h.at ?? a.st, near = a.real ? [] : [...starters().values()].filter((s) => fits(a.tier, a.sex, s.D) && miles(at, s.at) <= 420 && !a.used.has(s.id)), s = near.length && rng.next() < 0.4 ? rng.pick(near) : null;
  const b = hostRating(a.tier, h.s), p = Math.round(fresh ? newWorth(b) + rng.range(0, 6) : clamp(10 + 50 * rng.next() ** 1.3 + (b - 50) * 0.2, 6, 66));
  const L = coursesNear(at, a.tier), c = s ? s.course.id : L[rng.int(0, L.length - 1)];
  a.used.add(h.id); if (s) a.used.add(s.id);
  return { id, n: s ? MADE_MEETS[s.id] : `${h.name} ${rng.pick(ENDS)}`, c, st: s ? s.at : placeOfCourse(courseById(c)) || at, h: h.id, b, p, w, y: fresh ? 1 : 2 };
}
/** The weeks a team may choose for, by level. @param {string} tier @returns {number[]} */
const WEEKS = (tier) => (tier === 'hs' ? [2, 3, 4, 5, 6] : tier === 'pro' ? [2, 3, 4, 5] : [2, 3, 4, 5, 6, 7]);
/** The schools around a coach's. @param {Team} d @returns {Around} */
function around(d) {
  const st = homeSt(d), s = (/** @type {string} */ id) => d.strength[id] ?? 0;
  /** @type {Around['hosts']} */
  let hosts;
  if (d.tier === 'hs') hosts = HL.everySchool().filter((x) => x.state === st && x.id !== d.team.id && !/^(\w+)\1\b/i.test(x.name)).map((x) => ({ id: x.id, name: x.name, s: s(x.id) }));
  else if (d.tier === 'pro') hosts = PRO_CLUBS.filter((t) => `p${t[1]}` !== d.team.id).map((t) => ({ id: `p${t[1]}`, name: t[0].replace(CLUB_END, ''), s: s(`p${t[1]}`), at: homeSt({ tier: 'pro', team: { ...d.team, id: `p${t[1]}` }, region: '' }) }));
  else {
    const taken = new Set(REAL_MEETS.map((m) => m[6]));
    const L = Object.keys(d.strength).flatMap((id) => { const p = programById(id); return p?.state && !taken.has(id) ? [{ id, name: p.name.replace(/ \(.*\)$/, ''), s: s(id), at: p.state, mi: miles(st, p.state) }] : []; }).sort((a, b) => a.mi - b.mi || a.id.localeCompare(b.id));
    hosts = L.slice(0, Math.max(24, L.filter((x) => x.mi <= 100).length));
  }
  return { tier: d.tier, sex: d.sex, st, hosts, used: new Set() };
}
/** @param {string} tier @param {number} w */
const wanted = (tier, w) => (tier === 'pro' ? 3 : w % 2 ? 3 : 2);
const forTier = (/** @type {string} */ tier) => REAL_MEETS.filter((m) => m[5] === (tier === 'hs' ? 'h' : 'c') && tier !== 'pro');

/** May this team have one? @param {Team} d */
const mayBook = (d) => ['hs', 'college', 'pro'].includes(d.tier) && !!d.team?.id && Array.isArray(d.sched);
/** The book, made the first time, and brought up to this season. @param {Team} d @param {number} [mine] how strong the team is, in the league's terms @returns {Book} */
export function bookOf(d, mine = 0) {
  let b = d.book;
  if (!b || typeof b !== 'object' || !Array.isArray(b.small) || !b.real) {
    b = d.book = { s: d.season, real: {}, small: [], home: null, picks: {}, codes: b && typeof b === 'object' && b.codes ? b.codes : {}, n: 0 };
    const own = forTier(d.tier).find((m) => m[6] === d.team.id); // (a coach at Connecticut College has its meet to look after)
    if (own) b.home = { n: own[1], c: own[2], p: own[3], y: 0, last: d.season - 1, w: own[4] };
    fill(d, b, false);
  }
  while (b.s < d.season) { b.s++; yearOn(d, b, hostRating(d.tier, mine)); }
  return b;
}
/** Meets where a week has too few. @param {Team} d @param {Book} b @param {boolean} fresh */
function fill(d, b, fresh) {
  const a = around(d), rng = new RNG(hashStr(`${d.seed}:${d.team.id}:${b.s}:meets`));
  for (const m of b.small) { a.used.add(m.h); const s = [...starters().values()].find((x) => x.course.id === m.c); if (s) a.used.add(s.id); }
  const names = new Set([...b.small.map((m) => m.n), b.home?.n]);
  for (const w of WEEKS(d.tier)) {
    for (let k = b.small.filter((m) => m.w === w && !m.off).length; k < wanted(d.tier, w); k++) {
      const m = startOne(rng, a, w, `m${b.n + 1}`, fresh);
      if (!m) break;
      if (names.has(m.n)) continue;
      b.n++; names.add(m.n); b.small.push(m);
      if (fresh) b.news?.new.push(m.n);
    }
  }
}
/** A year goes by for every meet. @param {Team} d @param {Book} b @param {number} mine how good your team is */
function yearOn(d, b, mine) {
  const roll = (/** @type {string} */ id) => new RNG(hashStr(`${d.seed}:${b.s}:${id}`));
  b.news = { off: [], new: [] };
  for (const [id, n, , base] of forTier(d.tier)) {
    const r = roll(id), had = b.real[id] ?? [base, 0];
    let [p, off] = had;
    if (!off) p = p + (base - p) * 0.15 + r.normal(0, 1.2);
    if (r.next() < (off ? 0.4 : offOdds(p))) { off++; p -= 6; b.news.off.push(n); } else off = 0;
    b.real[id] = [+clamp(p, 10, 99).toFixed(1), off];
  }
  b.small = b.small.filter((m) => {
    const r = roll(m.id);
    if (d.strength[m.h] != null) m.b = hostRating(d.tier, d.strength[m.h]);
    if (!m.off) m.p = +grown(m.p, m.b).toFixed(1);
    if (r.next() < (m.off ? 0.4 : offOdds(m.p))) { m.off = (m.off ?? 0) + 1; m.p = +Math.max(1, m.p - 6).toFixed(1); /** @type {{ off: string[] }} */ (b.news).off.push(m.n); return m.off < 2; }
    delete m.off; m.y++;
    return true;
  });
  const h = b.home;
  if (h) {
    if (h.last >= b.s - 1) h.p = +grown(h.p, mine).toFixed(1);
    else { h.p = +Math.max(1, h.p - SKIP).toFixed(1); if (b.s - h.last > 4) b.home = null; }
  }
  fill(d, b, true);
  tidy(d, b);
}

// --- the made courses a save has -------------------------------------------------------
/** Every made course the save speaks of is kept in it, so it is there on any device with no connection: the game's own by name, a player's as its code. @param {Team} d @param {Book} b */
function tidy(d, b) {
  const all = new Set([...d.history.map((h) => h.course), ...d.sched.map((e) => (e.type === 'meet' ? e.meet.course : '')), b.home?.c ?? ''].filter((id) => String(id).startsWith('own_')));
  for (const id of Object.keys(b.codes)) if (!all.has(id)) delete b.codes[id];
}
/** Keep one. @param {Book} b @param {string} id */
function keepCourse(b, id) {
  const c = courseById(id);
  if (c?.own && !b.codes[id]) b.codes[id] = encodeCourse(c.own);
}
/** A save is read back: its made courses are known again. @param {{ book?: unknown }} d */
export function lendAll(d) {
  const b = /** @type {Partial<Book> | undefined} */ (d.book);
  if (!b || typeof b !== 'object') return;
  if (Array.isArray(b.small) && b.small.some((m) => String(m?.c).startsWith('own_'))) starters();
  for (const [id, code] of Object.entries(b.codes ?? {})) {
    if (courseById(id)?.id === id) continue;
    const got = decodeCourse(code);
    if ('doc' in got) { try { lend(got.doc); } catch (e) { console.warn('made course', e); } }
  }
  if (Array.isArray(b.small)) b.small = b.small.filter((m) => m && typeof m === 'object' && courseById(m.c)); // (one drawn again since has another id: that meet is over)
}
/** To another job: that school keeps its meet. @param {Team} d */
export function leaveBook(d) { if (d.book) d.book = /** @type {Book} */ (/** @type {unknown} */ ({ codes: d.book.codes ?? {} })); }

// --- this season's choice --------------------------------------------------------------
/** Can the calendar still be changed? Until the first week of the season is trained. @param {Team} d */
export function canBook(d) {
  if (!mayBook(d) || d.phase !== 'season' || (d.part ?? 'xc') !== 'xc') return false;
  const e = d.sched[d.wi];
  return !!e && (!!(/** @type {{ summer?: boolean }} */ (e).summer) || e.week <= 1);
}
/** Has it been settled for this season? @param {Team} d */
export const isSet = (d) => d.book?.set === d.season;
/** Your calendar as the game had it: kept the first time it's asked for in a season. @param {Team} d @param {Book} b @returns {Sched[]} */
function usual(d, b) {
  if (!b.def || b.set !== d.season) b.def = d.sched.filter((e) => !(/** @type {{ summer?: boolean }} */ (e).summer) && WEEKS(d.tier).includes(e.week) && !(e.type === 'meet' && (e.meet.champ || e.meet.key === 'away'))).map((e) => /** @type {Sched} */ (JSON.parse(JSON.stringify(e))));
  return b.def;
}
/** The weeks to choose for: not a championship's, nor one a trip is booked for (budget.js). @param {Team} d @returns {number[]} */
export function openWeeks(d) {
  return d.sched.filter((e) => !(/** @type {{ summer?: boolean }} */ (e).summer) && WEEKS(d.tier).includes(e.week) && !(e.type === 'meet' && (e.meet.champ || e.meet.key === 'away'))).map((e) => e.week);
}
/** how good the game's own picks are, by level and what they are @param {Team} d @param {string} key */
function usualWorth(d, key) {
  const D1 = d.tier === 'college' && (programById(d.team.id)?.div ?? 'D1') === 'D1';
  return { dual: 15, cup: 40, invite: d.tier === 'hs' ? 35 : d.tier === 'pro' ? 50 : D1 ? 78 : 52, big: 78, prenats: D1 ? 85 : 70 }[key] ?? 40;
}
/** @param {Team} d @param {string} id @param {DMeet} meet @param {number} p @param {string} st @param {number} rank where the team stands @param {boolean} def @returns {Offer} */
function offerOf(d, id, meet, p, st, rank, def) {
  const stars = starsOf(p), home = programById(d.team.id)?.home === meet.course && meet.key === 'dual', mi = home ? 0 : miles(homeSt(d), st || homeSt(d)), top = def ? 0 : invites(stars, d.tier);
  return { id, meet: { ...meet, stars }, stars, p, st, mi, fee: feeOf(d.tier, stars), trip: home ? 0 : tripOf(d.tier, mi), top, in: !top || rank <= top, def };
}
/** What there is each open week, the game's own pick first. @param {Team} d @param {{ mine: number, rank: number }} o mine: how strong the team is; rank: its place among those a big meet asks @returns {Record<number, Offer[]>} */
export function offers(d, { mine, rank }) {
  const b = bookOf(d, mine), def = usual(d, b), known = new Set(d.sched.flatMap((e) => (e.type === 'meet' && (e.meet.champ || e.meet.key === 'away') ? [e.meet.name] : [])));
  const taken = new Set(def.flatMap((e) => (e.type === 'meet' ? [e.meet.course] : [])));
  /** @type {Record<number, Offer[]>} */
  const out = {};
  for (const w of openWeeks(d)) {
    const e = def.find((x) => x.week === w), rng = new RNG(hashStr(`${d.seed}:${d.season}:${w}:offers`));
    /** @type {Offer[]} */
    const L = e?.type === 'meet' ? [offerOf(d, 'usual', e.meet, usualWorth(d, e.meet.key), courseSt(e.meet.course), rank, true)] : [];
    const meet = (/** @type {string} */ n, /** @type {string} */ c, /** @type {number} */ p) => /** @type {DMeet} */ (/** @type {unknown} */ ({ key: `w${w}`, name: n, course: c, nTeams: teamsOf(p, d.tier), lvl: Math.round((p - 40) / 10), p, ...(starsOf(p) > 3 ? { big: true } : {}), ...(d.tier === 'pro' ? { clubs: true } : {}) }));
    const big = forTier(d.tier).flatMap(([id, n, c, base, wk, , host]) => {
      const [p, off] = b.real[id] ?? [base, 0];
      return wk !== w || off || host === d.team.id || taken.has(c) || known.has(n) ? [] : [{ o: offerOf(d, id, meet(n, c, p), p, courseSt(c), rank, false), r: rng.next() }];
    }).sort((x, y) => x.o.mi - y.o.mi || x.r - y.r).map((x) => x.o);
    const small = b.small.filter((m) => m.w === w && !m.off).map((m) => offerOf(d, m.id, meet(m.n, m.c, m.p), m.p, m.st, rank, false)), room = 4 - L.length;
    // (the nearest big one, and one more from further off, a different one each year)
    const near = big.slice(0, 1), far = big.slice(1).filter((o) => o.mi <= 1300 || o.stars > 4), pick = [...near, ...(far.length ? [rng.pick(far)] : [])].slice(0, Math.max(0, room - Math.min(1, small.length)));
    L.push(...[...pick, ...small.slice(0, room - pick.length)].sort((x, y) => x.p - y.p));
    out[w] = L;
  }
  return out;
}
/** What stands now: the week's meet by its id, 'home', or 'train'. @param {Team} d @param {number} mine @returns {{ picks: Record<string, string>, home: Host | null }} */
export function standing(d, mine) {
  const b = bookOf(d, mine), def = usual(d, b);
  if (b.set === d.season) { const at = Object.entries(b.picks).find((x) => x[1] === 'home'); return { picks: { ...b.picks }, home: at && b.home ? { n: b.home.n, c: b.home.c, w: Number(at[0]) } : null }; }
  const picks = Object.fromEntries(openWeeks(d).map((w) => [String(w), def.find((e) => e.week === w)?.type === 'meet' ? 'usual' : 'train'])), h = b.home;
  if (!h || h.last < d.season - 1 || !courseById(h.c)) return { picks, home: null };
  // (held last year: held again, in the same week or one with nothing in it, if there's the money)
  const w = [h.w, 5, 3, 7].find((x) => picks[String(x)] === 'train'), net = hosting(d.tier, h.p).net, poor = d.tier !== 'hs' && !d.within && net < 0 && (d.funds?.cash ?? 0) + net < 0;
  if (!w || poor) return { picks, home: null };
  picks[String(w)] = 'home';
  return { picks, home: { n: h.n, c: h.c, w } };
}
/** What a plan comes to. usual: what the school pays for as it always has; spare: past that, where the coach has no budget; host: what the home meet leaves; over: past what the school pays; own: out of the budget; left: what a high school still has
 * @param {Team} d @param {Record<number, Offer[]>} list @param {Record<string, string>} picks @param {{ mine: number }} o */
export function billOf(d, list, picks, { mine }) {
  const cost = (/** @type {Offer | undefined} */ o) => (o ? round(o.fee + o.trip) : 0), b = bookOf(d, mine);
  const base = round(Object.values(list).reduce((n, L) => n + cost(L.find((o) => o.def)), 0));
  const trips = round(Object.entries(picks).reduce((n, [w, id]) => n + cost(list[Number(w)]?.find((o) => o.id === id)), 0));
  const home = Object.values(picks).includes('home'), host = home ? hosting(d.tier, b.home?.p ?? newWorth(hostRating(d.tier, mine))).net : 0;
  const purse = d.tier !== 'hs' && !d.within;
  if (purse) { const own = round(Math.max(0, trips - base) - host); return { trips, usual: base, host, fund: base, left: 0, own, purse, ok: own <= 0 || own - (b.set === d.season ? b.paid ?? 0 : 0) <= (d.funds?.cash ?? 0) }; }
  const fund = round(Math.ceil((base + SPARE) * 20) / 20 + host);
  return { trips, usual: base, host, fund, left: round(fund - trips), own: 0, purse, ok: trips <= fund + 1e-9 };
}
/** Settle it. @param {Team} d @param {{ picks: Record<string, string>, home: Host | null }} plan @param {{ mine: number, rank: number }} o @returns {boolean} whether it could be */
export function settle(d, plan, o) {
  if (!canBook(d)) return false;
  const list = offers(d, o), b = bookOf(d, o.mine), def = usual(d, b), picks = /** @type {Record<string, string>} */ ({}), host = plan.home && courseById(plan.home.c) ? plan.home : null;
  for (const w of openWeeks(d)) {
    const id = plan.picks[String(w)], x = list[w].find((y) => y.id === id);
    picks[String(w)] = host?.w === w ? 'home' : x?.in ? x.id : 'train';
  }
  const bill = billOf(d, list, picks, o);
  if (!bill.ok) return false;
  if (bill.purse && d.funds) { d.funds.cash = Math.round((d.funds.cash - bill.own + (b.set === d.season ? b.paid ?? 0 : 0)) * 100) / 100; b.paid = bill.own; }
  // (the years it has been held stay with it, whatever it's called and wherever it is; a plan changed again the same summer starts from before the first)
  const was = b.set === d.season ? b.home0 ?? null : b.home;
  b.home0 = was; b.home = was;
  if (host) { b.home = { n: host.n, c: host.c, p: was?.p ?? newWorth(hostRating(d.tier, o.mine)), y: (was?.y ?? 0) + 1, last: d.season, w: host.w }; keepCourse(b, host.c); }
  for (const w of openWeeks(d)) {
    const i = d.sched.findIndex((e) => !(/** @type {{ summer?: boolean }} */ (e).summer) && e.week === w), id = picks[String(w)], x = list[w].find((y) => y.id === id), h = b.home;
    /** @type {Sched} */
    let e = { week: w, type: 'train' };
    if (id === 'home' && h) e = { week: w, type: 'meet', meet: /** @type {DMeet} */ (/** @type {unknown} */ ({ key: 'home', name: h.n, course: h.c, nTeams: teamsOf(h.p, d.tier), lvl: Math.round((h.p - 40) / 10), p: h.p, stars: starsOf(h.p), home: true, ...(d.tier === 'pro' ? { clubs: true } : {}) })) };
    else if (x) { e = { week: w, type: 'meet', meet: { ...x.meet } }; keepCourse(b, x.meet.course); }
    if (i >= 0) d.sched[i] = e;
  }
  b.picks = picks; b.def = def; b.set = d.season;
  return true;
}
/** A meet from the book has been run: recruits noticed a big one, and everyone likes running at home. @param {Team} d @param {DMeet} meet @param {number | null} place @returns {{ t: string, k?: string }[]} */
export function afterMeet(d, meet, place) {
  const stars = Number(meet.stars) || 0, home = meet.home, out = /** @type {{ t: string, k?: string }[]} */ ([]);
  if (home) { for (const a of d.roster) a.buy = +clamp((a.buy ?? 0.5) + 0.02, 0.05, 1).toFixed(3); out.push({ t: 'The team liked racing at home.', k: 'good' }); }
  const lift = d.tier !== 'college' ? 0 : (home ? 0.006 : 0) + (stars > 4 ? 0.012 : stars > 3 ? 0.006 : 0) * (place && place <= 5 ? 2 : 1);
  if (lift) { let n = 0; for (const p of d.prospects ?? []) if (!p.committed && !p.gone) { p.interest = clamp((p.interest ?? 0) + lift, 0, 0.97); n++; } if (n && stars > 3) out.push({ t: 'Recruits were watching this one.', k: 'good' }); }
  return out;
}
/** @param {string} st */
export const whereSaid = (st) => placeName(st);

// --- a runner's own choice -------------------------------------------------------------
/** The clubs, and where each is. */
const clubHosts = () => PRO_CLUBS.map((t) => ({ id: `p${t[1]}`, name: t[0].replace(CLUB_END, ''), s: 0, at: homeSt({ tier: 'pro', team: /** @type {Team['team']} */ ({ id: `p${t[1]}` }), region: '' }) }));
/** The meets of a week for a runner, who has no book: the big ones, as good as ever, and small ones by schools or clubs near. All on real courses.
 * @param {{ seed: number, season: number, tier: string, sex: string, id: string, st: string, w: number, n: number, skip?: string[] }} o (`id`: your own team, `skip`: courses you race on already) */
export function meetsFor({ seed, season, tier, sex, id, st, w, n, skip = [] }) {
  const rng = new RNG(hashStr(`${seed}:${season}:${w}:mine`));
  /** @type {Around['hosts']} */
  let hosts;
  if (tier === 'pro') hosts = clubHosts();
  else if (tier === 'hs') hosts = HL.everySchool().filter((x) => x.state === st && !/^(\w+)\1\b/i.test(x.name)).map((x) => ({ id: x.id, name: x.name, s: 0 }));
  else hosts = COLLEGE_ROWS.map((r) => /** @type {import('./programs.js').Program} */ (programById(`c${r[1]}`))).filter((p) => p?.state && miles(st, p.state) <= 260).map((p) => ({ id: p.id, name: p.name.replace(/ \(.*\)$/, ''), s: 0, at: p.state }));
  const a = { tier, sex, st, hosts: hosts.filter((h) => h.id !== id).map((h) => ({ ...h, s: rng.normal(0, 3) })), used: /** @type {Set<string>} */ (new Set()), real: true };
  const big = forTier(tier).filter((m) => Math.abs(m[4] - w) < 2 && !skip.includes(m[2])).map((m) => ({ n: m[1], c: m[2], p: m[3], st: courseSt(m[2]) })).sort((x, y) => miles(st, x.st) - miles(st, y.st));
  const far = big.slice(1).filter((x) => x.p >= 76).slice(0, 3), out = [...big.slice(0, 1), ...(far.length ? [rng.pick(far)] : [])];
  for (let k = 0; out.length < n && k < 12; k++) { const m = startOne(rng, a, w, `r${k}`); if (m && !out.some((x) => x.n === m.n)) out.push({ n: m.n, c: m.c, p: m.p, st: m.st }); }
  return out.map((x) => ({ ...x, stars: starsOf(x.p), teams: teamsOf(x.p, tier), mi: miles(st, x.st) })).sort((x, y) => y.p - x.p);
}
