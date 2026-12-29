// Scouting (coach mode). A time says how fast somebody is today, and everyone can read it. A trip to watch them says what it doesn't: how
// much is left in them, how they race, what they're like, what they want and who else is asking. Until then the list shows no gray stars.
// It also finds runners nobody lists: the ones at small schools whose times come from hilly courses and bad days.
//
// A college coach picks one of three meets a week, a few times a year, and is told who from the list should be there. A high school coach
// watches middle school meets, and a club the college ones: whoever comes out of those is known when they turn up in the off-season.
// Everything draws on luck of its own, so a coach who never goes has the seasons they always had.

import { RNG, clamp, fmtTime, hashStr } from '../util.js';
import { fullName, ovr } from '../sim/athlete.js';
import { MILES } from './training.js';
import { trainLift, est5k, mpw, PERS } from './coaching.js';
import { isLocal } from './programs.js';
import { funds, hasBudget } from './upgrades.js';
import * as SF from './staff.js';
import * as RC from './rivalCoach.js';
import { schoolNow, inSummer } from './manager.js';

/** @typedef {import('./manager.js').Dynasty} Team @typedef {import('./manager.js').Member} Member @typedef {{ t: string, k?: string }} Line */
/** What a kind of meet has, and when it is. n: how many you can watch properly; hid: the chance of a runner nobody lists; best: only the faster half of the list goes; two: drawn from two regions
 * @typedef {{ label: string, sub: string, n: number, hid: number, best?: boolean, two?: boolean, when?: 'xc' | 'track' | 'summer' }} Kind */
/** s: the season; left: trips left; paid: how many were bought; done: where they've been; wk: the week of the last one; found: how many nobody listed; last: what it came to
 * @typedef {{ s: number, left: number, paid: number, done: string[], wk?: number, found: number, last?: { at: string, ids: string[] } }} Scouting */
/** @typedef {{ i: number, k: string, region?: string, name: string, sub: string, who: string[], more: number }} Meet a meet to go to; who: names from the list likely to be there */

/** @type {Record<Team['tier'], Record<string, Kind>>} */
export const KINDS = {
  college: {
    camp: { label: 'Running camp', sub: 'A week of them, and time to talk', n: 4, hid: 0.2, when: 'summer' },
    road: { label: 'Fourth of July road race', sub: 'Anybody can enter. Anybody does', n: 2, hid: 0.65, when: 'summer' },
    junior: { label: 'Junior track championships', sub: 'The fast ones. Every coach goes', n: 5, hid: 0.05, best: true, two: true, when: 'summer' },
    big: { label: 'Big invitational', sub: 'The fast ones. Every coach goes', n: 5, hid: 0.05, best: true, two: true },
    deep: { label: 'League championship', sub: 'Deep fields', n: 4, hid: 0.15 },
    small: { label: 'Small-school meet', sub: 'Few on anybody\'s list. Good place to find one', n: 2, hid: 0.7 },
    hill: { label: 'Hilly invitational', sub: 'Slow times, some of them wrong', n: 3, hid: 0.45 },
    relays: { label: 'Relays', sub: 'The fast ones, on the track', n: 5, hid: 0.05, best: true, two: true, when: 'track' },
    county: { label: 'County track meet', sub: 'Small schools, windy corners', n: 2, hid: 0.7, when: 'track' },
    dual: { label: 'League track finals', sub: 'Deep fields', n: 4, hid: 0.2, when: 'track' },
  },
  hs: {
    ms: { label: 'Middle school championship', sub: 'The ones who run already', n: 4, hid: 0.1 },
    gym: { label: 'The mile in PE class', sub: 'Nobody there has trained a day', n: 3, hid: 0.75 },
    town: { label: 'The Turkey Trot kids\' race', sub: 'A bit of everything', n: 3, hid: 0.45 },
  },
  pro: {
    ncaa: { label: 'NCAA Championships', sub: 'The best seniors. Every club is there', n: 5, hid: 0.05 },
    conf: { label: 'A conference championship', sub: 'Deep fields', n: 4, hid: 0.2 },
    small: { label: 'Small-college nationals', sub: 'Division II, III and NAIA. Few clubs go', n: 3, hid: 0.65 },
  },
};
/** The most trips that can be paid for on top, and what the first one costs (thousands; each one after costs the same again more). A weekend's
 * flights, car and motel for one is somewhere near the college figure; the others are to scale. */
const MORE = 3, COST = { hs: 0.2, college: 1.5, pro: 2.5 }, FREE = { hs: 1, college: 3, pro: 2 };
/** the most runners nobody lists that one year has */
const HIDDEN = 3;

/** @param {Team} d */
export const canScout = (d) => !d.within;
/** @param {Team} d @returns {Scouting} */
export function scoutOf(d) {
  const x = d.sc;
  if (x && typeof x === 'object' && x.s === d.season && Array.isArray(x.done)) return x;
  return (d.sc = { s: d.season, left: FREE[d.tier] + (SF.staffOf(d).recruiter ? 1 : 0), paid: 0, done: [], found: 0 });
}
/** A part of the year and its week, one number. @param {Team} d */
const weekOf = (d) => ['xc', 'indoor', 'outdoor'].indexOf(d.part ?? 'xc') * 100 + d.wi;
/** What another trip costs once the free ones are gone, in thousands. @param {Team} d */
export const tripCost = (d) => SF.tidy(COST[d.tier] * (1 + scoutOf(d).paid));
/** Why there's no going this week ('' when there is). @param {Team} d */
export function noTrip(d) {
  const s = scoutOf(d);
  if (d.phase !== 'season' || !canScout(d)) return 'The season is over.';
  if (inSummer(d) && d.tier !== 'college') return 'There are no meets in the summer.';
  if (s.wk === weekOf(d)) return 'You\'ve been out this week.';
  if (s.left > 0) return '';
  if (s.paid >= MORE || !hasBudget(d)) return 'No trips left this year.';
  return funds(d).cash < tripCost(d) ? 'There\'s no money for another trip.' : '';
}

// --- who is where -------------------------------------------------------------------------------------------------
/** @param {Member} p @param {string} salt 0 to 1, theirs */
const own = (p, salt) => (hashStr(`${p.id}:${salt}`) % 10007) / 10007;
/** @param {Team} d */
const open = (d) => (d.prospects ?? []).filter((p) => !p.committed && !p.gone && !p.tr);
/** @param {Team} d @param {Kind} K @param {string[]} regions */
function there(d, K, regions) {
  const P = open(d), mid = [...P].map(est5k).sort((a, b) => a - b)[Math.floor(P.length / 2)] ?? 0;
  const here = P.filter((p) => regions.includes(p.from ?? '') && (!K.best || est5k(p) <= mid) && (K.hid < 0.6 || own(p, 'small') < 0.5));
  // (the ones you haven't seen, the ones you're after, then the fastest)
  return here.sort((a, b) => (a.sct ?? 0) - (b.sct ?? 0) || Number(!!b.offered) - Number(!!a.offered) || (b.calls ?? 0) - (a.calls ?? 0) || est5k(a) - est5k(b));
}
/** The regions prospects come from. @param {Team} d */
const regionsOf = (d) => [...new Set(open(d).map((p) => p.from ?? ''))].filter(Boolean).sort();
/** This week's meets to choose from. @param {Team} d @returns {Meet[]} */
export function board(d) {
  const K = KINDS[d.tier];
  if (d.tier !== 'college') return Object.entries(K).map(([k, x], i) => ({ i, k, name: x.label, sub: x.sub, who: [], more: 0 }));
  const rng = new RNG(hashStr(`${d.seed}:${d.season}:${weekOf(d)}:meets`)), R = rng.shuffle(regionsOf(d)), when = inSummer(d) ? 'summer' : (d.part ?? 'xc') === 'xc' ? 'xc' : 'track';
  const kinds = rng.shuffle(Object.keys(K).filter((k) => (K[k].when ?? 'xc') === when)).slice(0, 3);
  return kinds.map((k, i) => {
    // (somewhere at least one of the list is going, unless it's the kind of meet you go to for the ones who aren't on it)
    const x = K[k], from = Math.max(0, x.hid >= 0.6 ? i : [...R.keys()].map((j) => (i + j) % R.length).find((j) => there(d, x, [R[j]]).length) ?? i) % Math.max(1, R.length);
    const at = R.length ? [R[from], ...(x.two && R.length > 3 ? [R[(from + 3) % R.length]] : [])] : [d.region], P = there(d, x, at);
    return { i, k, region: at.join('+'), name: `${x.label}, ${at[0]}`, sub: x.sub, who: P.slice(0, x.n).map(fullName), more: Math.max(0, P.length - x.n) };
  });
}

// --- going ----------------------------------------------------------------------------------------------------------
/** What becomes of a new runner in three or four years here (two at a club), from how good they are and the most this level's training could make of
 * them: a line through some hundreds of the game's own. It leaves out a few points either way. @type {Record<Team['tier'], [number, number, number]>} */
const GROWN = { hs: [2.8, 0.76, 0.27], college: [-5.6, 0.69, 0.44], pro: [-5, 0.91, 0.16] };
/** What they could be. @param {Team} d @param {Member} p */
export function couldBe(d, p) {
  const M = MILES[d.tier], lift = trainLift(d.tier, { base: Math.max(p.base ?? 0, M.def * 0.95), qual: 0.72, resp: p.resp ?? 1, qr: p.qr ?? 1 }).lift;
  const [k, now, top] = GROWN[d.tier], e = ovr(p.a);
  return clamp(Math.round(k + now * e + top * Math.max(p.pot, p.tal + lift)), e, 99);
}
/** You've seen them race. @param {Team} d @param {Member} p @param {number} [n] */
export function see(d, p, n = 1) { p.sct = (p.sct ?? 0) + n; p.sctTop = couldBe(d, p); p.scouted = true; }
/** A runner nobody lists: as good as the better half of the list, more to come, and a slow time to their name. @param {Team} d @param {RNG} rng @param {(rng: RNG, up: number) => Member} make */
function unlisted(d, rng, make) {
  const p = make(rng, rng.range(1.5, 4)), up = rng.int(3, 8);
  p.pot = clamp(p.pot + up, 40, 99); p.tal = clamp(p.tal + up, 35, 99);
  p.slow = rng.int(22, 55); p.hid = true;
  p.interest = clamp((p.interest ?? 0.5) + 0.12, 0.05, 0.9);
  Object.assign(p, { offered: false, scouted: false }); delete p.gone;
  see(d, p);
  return p;
}
/** How likely a trip is to turn one up. @param {Team} d @param {Kind} K */
const luckAt = (d, K) => (scoutOf(d).found >= HIDDEN ? 0 : Math.min(0.9, K.hid * (0.8 + 0.12 * (SF.staffOf(d).recruiter?.lvl ?? 0) + 0.12 * SF.has(d, 'eye'))));
/**
 * Go to one of them. @param {Team} d @param {number} i which of the board @param {(rng: RNG, up: number) => Member} make a new prospect, a bit better than usual
 * @returns {{ lines: Line[], seen: Member[], found: Member | null } | null}
 */
export function go(d, i, make) {
  const m = board(d).at(i), s = scoutOf(d), K = m && KINDS[d.tier][m.k];
  if (!m || !K || noTrip(d)) return null;
  if (s.left > 0) s.left--; else { const f = funds(d); f.cash = SF.tidy(f.cash - tripCost(d)); s.paid++; }
  s.wk = weekOf(d); s.done.push(m.k);
  if (d.tier !== 'college') return { lines: [{ t: d.tier === 'hs' ? `${m.name}. You wrote down a few names for next summer.` : `${m.name}. You talked to some seniors. You'll know them when the season is over.`, k: 'good' }], seen: [], found: null };
  const rng = new RNG(hashStr(`${d.seed}:${d.season}:${s.wk}:${m.k}:trip`)), seen = there(d, K, (m.region ?? '').split('+')).slice(0, K.n + (SF.has(d, 'eye') ? 1 : 0));
  for (const p of seen) { see(d, p); p.interest = clamp((p.interest ?? 0) + 0.03, 0.02, 0.97); }
  const found = rng.chance(luckAt(d, K)) ? unlisted(d, rng, make) : null;
  if (found) { found.from = (m.region ?? '').split('+')[0]; d.prospects?.push(found); s.found++; }
  s.last = { at: m.name, ids: [...seen, ...(found ? [found] : [])].map((p) => p.id) };
  /** @type {Line[]} */
  const lines = seen.map((p) => ({ t: `${fullName(p)}: ${roomText(d, p)}. ${raceText(p)}.` }));
  if (found) lines.unshift({ t: `Not on anybody's list: ${fullName(found)}. ${timeNote(found)}`, k: 'good' });
  if (!lines.length) lines.push({ t: `${m.name}: nobody new worth a call.` });
  return { lines, seen, found };
}
/**
 * The off-season's new faces, for a high school or a club: the ones who were at the meets you went to are known already, and somebody
 * comes along who wouldn't have. @param {Team} d @param {Member[]} P @param {(rng: RNG, up: number) => Member} make @returns {Member[]}
 */
export function applySeen(d, P, make) {
  if (d.tier === 'college' || !d.sc || d.sc.s !== d.season) return P;
  const s = scoutOf(d), K = KINDS[d.tier], out = [...P], set = new Set();
  for (const [j, k] of s.done.entries()) {
    const x = K[k];
    if (!x) continue;
    // (which meet each was at: the better ones at the big ones, the ones who have never trained in PE class)
    const L = P.filter((p) => !set.has(p.id) && !p.talks?.mine && (d.tier !== 'pro' || p.talks?.senior)), rank = (/** @type {Member} */ p) => (k === 'gym' ? mpw(p) / 30 : k === 'ms' || k === 'ncaa' ? L.filter((q) => ovr(q.a) > ovr(p.a)).length / L.length : 0) + own(p, k) * 0.7;
    const at = [...L].sort((a, b) => rank(a) - rank(b)).slice(0, x.n);
    for (const p of at) { set.add(p.id); see(d, p); }
    const rng = new RNG(hashStr(`${d.seed}:${d.season}:${j}:${k}:trip`));
    if (rng.chance(luckAt(d, x))) { out.push(unlisted(d, rng, make)); s.found++; }
  }
  return out;
}

// --- what you know ---------------------------------------------------------------------------------------------------
/** Their 5K as it's listed. @param {Member} p */
export const listed = (p) => fmtTime(est5k(p) + (p.slow ?? 0), 0);
/** @param {Member} p */
const timeNote = (p) => `Listed at ${listed(p)}, worth about ${fmtTime(Math.round(est5k(p) / 5) * 5, 0)} on a fair course.`;
/** how much is a lot, more and some: a fifth of a class or so has a lot, and as many next to nothing */
const ROOM = { hs: [13, 10, 8], college: [15, 11, 7], pro: [3, 2, 1] };
/** @param {Team} d @param {Member} p */
export function roomText(d, p) {
  const n = (p.sctTop ?? couldBe(d, p)) - ovr(p.a), S = ROOM[d.tier], at = `on ${mpw(p)} miles a week`;
  return n >= S[0] ? `A lot left in them, ${at}` : n >= S[1] ? `More to come, ${at}` : n >= S[2] ? `Some left, ${at}` : `Close to all there is, ${at}`;
}
/** How they race, the thing that stands out most. @param {Member} p */
export function raceText(p) {
  const a = p.a, e = ovr(a);
  /** @type {[number, string][]} */
  const L = [[a.hil - e, 'Strong on hills'], [e - a.hil, 'Loses ground on hills'], [a.mud - e, 'Likes it muddy'], [e - a.mud, 'Hates mud'], [a.kck - e, 'Has a kick'], [e - a.kck, 'No kick'],
    [a.iq - e + 3, 'Races smart'], [e - a.iq - 3, 'Goes out too fast'], [a.con - e + 3, 'The same every week'], [e - a.con - 3, 'Folds when passed']];
  L.sort((x, y) => y[0] - x[0]);
  return `${L[0][1]}${L[1][0] >= 8 ? `, ${L[1][1].toLowerCase()}` : ''}`;
}
/** What each of them wants, and whether you have it. @type {Record<string, { say: string, has: (d: Team, p: Member) => boolean }>} */
export const WANTS = {
  home: { say: 'to stay near home', has: (d, p) => isLocal(p.from ?? '', d.region) },
  wins: { say: 'a team that wins', has: (d) => d.prestige >= 76 },
  school: { say: 'a good school', has: (d) => schoolNow(d).acad >= 76 },
  place: { say: 'to race as a freshman', has: (d, p) => d.roster.filter((a) => a.yr < 4 && ovr(a.a) > ovr(p.a) + 4).length < 7 },
  easy: { say: 'nobody running them into the ground', has: (d) => (d.plan?.miles ?? 70) <= MILES[d.tier].def },
  miles: { say: 'big miles', has: (d) => (d.plan?.miles ?? 70) >= MILES[d.tier].def },
  coach: { say: 'a coach who comes in person', has: (_, p) => !!p.visited || (p.sct ?? 0) > 1 },
};
const WANT_KEYS = Object.keys(WANTS);
/** @param {Member} p */
export const wantOf = (p) => WANT_KEYS[hashStr(`${p.id}:want`) % WANT_KEYS.length];
/** Do you know what they want, and have it? A call or a visit does more then. @param {Team} d @param {Member} p */
export const fits = (d, p) => d.tier === 'college' && !!p.sct && WANTS[wantOf(p)].has(d, p);
/** What they're like. @param {Member} p */
function likeText(p) {
  const hurt = (p.dur ?? 1) <= 0.8 ? 'Hurt a lot' : (p.dur ?? 1) >= 1.25 ? 'Never hurt' : 'Hurt now and then';
  return `${PERS[p.pers]?.label ?? 'Steady'}. ${hurt}.`;
}
/** Everything you know about one of them. @param {Team} d @param {Member} p @returns {{ t: string, k?: string }[]} */
export function notes(d, p) {
  const chased = RC.chaser(d, p), who = chased ? [{ t: `${chased} wants them too.`, k: 'bad' }] : [];
  if (!p.sct && !p.visited) return who;
  const col = d.tier === 'college' && !p.tr, W = WANTS[wantOf(p)], ok = col && W.has(d, p);
  return [...(p.slow ? [{ t: timeNote(p), k: 'good' }] : []), ...(p.sct ? [{ t: `${roomText(d, p)}.` }, { t: `${raceText(p)}.` }] : []), { t: likeText(p) },
    ...(col ? [{ t: `Wants ${W.say}.${ok ? ' You have that.' : ''}`, k: ok ? 'good' : '' }] : []), ...who, ...(col && p.sct && !chased ? [{ t: p.hid ? 'Nobody else has called.' : 'A few others have called.' }] : [])];
}
/** Joining the team: the notes have done their work. @param {Member} p */
export function forget(p) { for (const k of /** @type {const} */ (['sct', 'sctTop', 'slow', 'hid', 'rv'])) delete p[k]; }
