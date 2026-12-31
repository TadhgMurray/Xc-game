// The team as people (coach mode): who gets along and who doesn't, a captain, promises, and things that come up between
// races (data/teamWords.js) with three or four answers each. How two runners take to each other is their own from the start
// and shows with the weeks they've been on the team together; what happens moves it. A close team is a little happier each
// week and races a little better, a few places over a season; a split one the other way.

import { RNG, clamp, hashStr } from '../util.js';
import { fullName, ovr } from '../sim/athlete.js';
import { SCENES, LEADS, MOODS } from '../data/teamWords.js';
import { NOT_CLUB } from '../data/clubWords.js';
import { houseLift } from './upgrades.js';

/** @typedef {import('./manager.js').Dynasty} Team @typedef {import('./manager.js').Member} Member */
/** @typedef {import('../data/teamWords.js').End} End */
/** @typedef {{ t: string, k?: string }} Line */
/** @typedef {{ k: 'race' | 'miles' | 'lead', id: string, s: number, wi: number, meet?: string, n?: number }} Promised n: the most miles */
/** @typedef {{ key: string, k: string, open: number, say: number[], a?: string, b?: string, c?: string, m?: string }} Now this week's: which scene, which wording, who */
/** @typedef {{ cap: string | null, moved: Partial<Record<string, number>>, proms: Promised[], trust: number, now?: Now | null, used: string[], last?: string }} Chem
 *   moved: what has happened between two, on top of how they are; trust: promises kept and broken; used: scenes and wordings had lately */

const CHANCE = 0.5, USED = 90, WEEKS = 14;
/** how much a team's chemistry is worth on race day, of speed, at the very best or worst */
const RACE = 0.003;

/** @param {Team} d */
const keyOf = (d) => `${d.season}:${d.part ?? 'xc'}:${d.wi}`;
/** @param {Team} d @param {string | null | undefined} id */
const byId = (d, id) => d.roster.find((a) => a.id === id);
/** The team's chemistry as kept in the save. @param {Team} d @returns {Chem} */
export function chemOf(d) {
  const c = (d.chem ??= { cap: null, moved: {}, proms: [], trust: 0, used: [] });
  c.moved ??= {}; c.proms ??= []; c.used ??= []; c.trust ??= 0;
  return c;
}
/** @param {string} a @param {string} b */
const pair = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
/** How two get along, -1 to 1. @param {Team} d @param {Member} a @param {Member} b */
export function bond(d, a, b) {
  const k = pair(a.id, b.id), h = hashStr(`bond:${k}`), u = ((h % 1000) + ((h >>> 12) % 1000)) / 1000 - 1; // (most are near the middle)
  const like = u * 0.8 + 0.12 + (a.yr === b.yr ? 0.12 : 0) + (a.pers === b.pers && a.pers !== 'racer' ? 0.08 : 0) - (a.pers === 'racer' && b.pers === 'racer' ? 0.15 : 0);
  return clamp(like * Math.min(1, Math.min(a.wks ?? 0, b.wks ?? 0) / WEEKS) + (d.chem?.moved[k] ?? 0), -1, 1);
}
/** Bring two of them closer, or push them apart. @param {Team} d @param {string} a @param {string} b @param {number} by */
export function nudge(d, a, b, by) { const c = chemOf(d), k = pair(a, b); c.moved[k] = +clamp((c.moved[k] ?? 0) + by, -1, 1).toFixed(3); }
/** every two of some runners @param {Member[]} R @returns {[Member, Member][]} */
const pairs = (R) => R.flatMap((a, i) => R.slice(i + 1).map((b) => /** @type {[Member, Member]} */ ([a, b])));
const FRIENDS = 0.5, COLD = -0.3;
/** The team's closest and its coldest, most first. @param {Team} d @param {number} [n] */
export function ties(d, n = 4) {
  const P = pairs(d.roster).map(([a, b]) => ({ a, b, v: bond(d, a, b) }));
  return { friends: P.filter((x) => x.v >= FRIENDS).sort((x, y) => y.v - x.v).slice(0, n), cold: P.filter((x) => x.v <= COLD).sort((x, y) => x.v - y.v).slice(0, n) };
}

// --- the captain --------------------------------------------------------------------------------
const LEAD = { leader: 0.55, steady: 0.35, grinder: 0.35, racer: 0.3, worrier: 0.12, free: 0.08 };
/** How far others follow a runner, 0 to 1. @param {Member} a */
export const leadOf = (a) => clamp((LEAD[a.pers] ?? 0.3) + (a.yr - 1) * 0.09 + (a.buy - 0.5) * 0.35, 0, 1);
/** @param {Member} a */
export const leadWord = (a) => LEADS[clamp(Math.floor(leadOf(a) * 4.4), 0, 3)];
/** @param {Team} d */
export const captain = (d) => byId(d, d.chem?.cap) ?? null;
/** @param {Member} a no longer captain */
const stepDown = (a) => { a.buy = +clamp(a.buy - 0.12, 0.05, 1).toFixed(3); a.morale = clamp(a.morale - 0.08, 0.1, 1); };
/** A team without one: nobody lifts the freshmen, and nobody speaks for the rest. Whoever it was takes it hard. @param {Team} d @returns {string} the notebook's line */
export function noCaptain(d) {
  const c = chemOf(d), was = captain(d);
  if (!was) return '';
  stepDown(was); c.cap = null;
  return `${fullName(was)} isn't captain anymore. The team has none.`;
}
/** The likeliest captains, best leaders first, with the one there is. @param {Team} d @param {(a: Member) => number} looks @param {number} [n] */
export function captainList(d, looks, n = 6) {
  const cap = captain(d), best = [...d.roster].sort((a, b) => leadOf(b) - leadOf(a) || looks(b) - looks(a)).slice(0, n);
  return cap && !best.includes(cap) ? [cap, ...best.slice(0, n - 1)] : best;
}
/** Name a captain. The old one takes it hard. @param {Team} d @param {string} id @returns {string} the notebook's line */
export function nameCaptain(d, id) {
  const c = chemOf(d), was = captain(d), a = byId(d, id);
  if (!a || a === was) return '';
  if (was) stepDown(was);
  c.cap = id; a.buy = +clamp(a.buy + 0.05, 0.05, 1).toFixed(3);
  return `${fullName(a)} is captain${was ? `. ${fullName(was)} isn't anymore` : ''}.`;
}

/** The whole team, 0 to 100. @param {Team} d */
export function teamChem(d) {
  if (!d.roster.length) return 50;
  const seven = d.lineup.map((id) => byId(d, id)).filter((a) => a !== undefined), P = pairs(seven), cap = captain(d);
  const buy = d.roster.reduce((s, a) => s + a.buy, 0) / d.roster.length, tie = P.length ? P.reduce((s, [a, b]) => s + bond(d, a, b), 0) / P.length : 0;
  return Math.round(clamp(46 + (buy - 0.6) * 60 + tie * 45 + (cap ? (leadOf(cap) - 0.35) * 14 : 0) + chemOf(d).trust + houseLift(d), 3, 98));
}
/** @param {number} n */
export const chemWord = (n) => MOODS[clamp(Math.floor(n / 20), 0, 4)];
/** What it does on race day, of speed. @param {Team} d */
export const chemFx = (d) => ((teamChem(d) - 50) / 50) * RACE;

/** A week together: friends lift each other, a good captain the freshmen, and what has happened fades. @param {Team} d */
export function chemWeek(d) {
  const c = chemOf(d), cap = captain(d), on = new Set(d.roster.map((a) => a.id));
  for (const a of d.roster) {
    let n = 0;
    for (const b of d.roster) if (b !== a) { const v = bond(d, a, b); if (v >= FRIENDS) n++; else if (v <= COLD) n -= 0.7; }
    a.morale = clamp(a.morale + clamp(n, -3, 3) * 0.0015 + (cap && cap !== a && a.yr === 1 ? (leadOf(cap) - 0.3) * 0.01 : 0), 0.1, 1);
  }
  for (const [k, v] of Object.entries(c.moved)) {
    const [a, b] = k.split('|'), w = (v ?? 0) * 0.985;
    if (!on.has(a) || !on.has(b) || Math.abs(w) < 0.02) delete c.moved[k]; else c.moved[k] = +w.toFixed(3);
  }
  c.trust = +(c.trust * 0.985).toFixed(2);
  if (c.cap && !cap) c.cap = null; // (graduated, or gone)
}

// --- promises -----------------------------------------------------------------------------------
/** @param {Team} d @param {Promised} p @param {boolean} kept @returns {Line} */
function settle(d, p, kept) {
  const a = byId(d, p.id), c = chemOf(d);
  c.proms = c.proms.filter((x) => x !== p);
  c.trust = clamp(c.trust + (kept ? 4 : -8), -15, 12);
  if (a) { a.buy = +clamp(a.buy + (kept ? 0.06 : -0.22), 0.05, 1).toFixed(3); a.morale = clamp(a.morale + (kept ? 0.04 : -0.15), 0.1, 1); }
  if (!kept) for (const r of d.prospects ?? []) if (!r.committed && !r.gone) r.interest = clamp((r.interest ?? 0) - 0.02, 0, 0.97); // (word gets around)
  const n = a ? fullName(a) : 'A runner';
  return kept ? { t: `You kept your promise to ${n}.`, k: 'good' } : { t: `You broke your promise to ${n}. The rest of the team knows.`, k: 'bad' };
}
/** What was promised, in words. @param {Promised} p */
export const promiseText = (p) => ({ race: 'A race this season', miles: `No more than ${p.n} miles a week this season`, lead: `The pack at the ${p.meet}` })[p.k];
/** @param {Team} d @param {Member} a the miles they're on @param {number} now @param {Promised['k']} k @param {string} [meet] */
function promise(d, a, now, k, meet) {
  const c = chemOf(d);
  c.proms = [...c.proms.filter((p) => p.id !== a.id || p.k !== k), { k, id: a.id, s: d.season, wi: d.wi, ...(k === 'miles' ? { n: now } : {}), ...(k === 'lead' ? { meet } : {}) }];
}
/** After a race: the promises it settles. @param {Team} d @param {string} meet @param {string[]} ran who raced @returns {Line[]} */
export function promisesAfter(d, meet, ran) {
  return chemOf(d).proms.filter((p) => byId(d, p.id)).flatMap((p) => {
    if (p.k === 'race' && ran.includes(p.id)) return [settle(d, p, true)];
    if (p.k === 'lead' && p.meet === meet) { const a = byId(d, p.id); return a?.injury ? (chemOf(d).proms = chemOf(d).proms.filter((x) => x !== p), []) : [settle(d, p, d.packLeader === p.id)]; }
    return [];
  });
}
/** After a week's training, or once cross country is over (`races`: false) or the year is (`last`): miles gone over, a race never given.
 * @param {Team} d @param {(a: Member) => number} milesOf @param {{ last?: boolean, races?: boolean }} [o] @returns {Line[]} */
export function promisesNow(d, milesOf, { last = false, races = true } = {}) {
  const c = chemOf(d);
  return [...c.proms].flatMap((p) => {
    const a = byId(d, p.id);
    const over = last || p.s !== d.season || (!races && p.k !== 'miles');
    if (!a || (over && (p.k === 'lead' || (p.k === 'race' && a.injury)))) { c.proms = c.proms.filter((x) => x !== p); return []; }
    if (p.k === 'miles' && milesOf(a) > (p.n ?? 0) + 2) return [settle(d, p, false)];
    if (over) return [settle(d, p, p.k === 'miles')];
    return [];
  });
}

// --- what comes up --------------------------------------------------------------------------------
/** Who a scene is about, if anyone. @param {Team} d @param {RNG} rng @param {string} who @param {(a: Member) => number} milesOf @returns {{ a?: Member, b?: Member } | null} */
function cast(d, rng, who, milesOf) {
  const well = d.roster.filter((a) => !a.injury && a.id !== d.chem?.cap), one = (/** @type {Member[]} */ R) => (R.length ? { a: rng.pick(R) } : null);
  const two = (/** @type {{ a: Member, b: Member }[]} */ P) => { const x = P.length ? rng.pick(P) : null; return x && (rng.chance(0.5) ? { a: x.a, b: x.b } : { a: x.b, b: x.a }); };
  const seven = d.lineup.map((id) => byId(d, id)).filter((a) => a !== undefined), free = (/** @type {Member} */ a, /** @type {string} */ k) => !chemOf(d).proms.some((p) => p.id === a.id && p.k === k);
  const free2 = (/** @type {{ a: Member, b: Member }} */ x) => x.a.id !== d.chem?.cap && x.b.id !== d.chem?.cap; // (the captain is who you'd send)
  switch (who) {
    case 'cold': return two(ties(d, 6).cold.filter(free2));
    case 'warm': return two(ties(d, 6).friends.filter(free2));
    case 'rivals': return two(pairs(seven).filter(([a, b]) => Math.abs(ovr(a.a) - ovr(b.a)) <= 1 && bond(d, a, b) < 0.35).map(([a, b]) => ({ a, b })).filter(free2));
    case 'fresh': return one(well.filter((a) => a.yr === 1 && (a.wks ?? 0) < 60));
    case 'out': return one(well.filter((a) => !d.lineup.includes(a.id) && a.buy > 0.3 && free(a, 'race')));
    case 'worked': return one(well.filter((a) => a.fatigue > 0.7 && a.pers !== 'grinder' && free(a, 'miles') && milesOf(a) > 0));
    case 'front': return one(seven.filter((a) => !a.injury && a.id !== d.packLeader && a.id !== d.chem?.cap && a.pers !== 'worrier' && free(a, 'lead')).slice(0, 4));
    case 'captain': return captain(d) ? {} : null;
    case 'team': return {};
    default: return one(well);
  }
}
/**
 * A new week: maybe something comes up.
 * @param {Team} d @param {{ on: boolean, meet: string | null, milesOf: (a: Member) => number }} o on: a week for it (in season, nothing else asked of you)
 */
export function rollScene(d, { on, meet, milesOf }) {
  const c = chemOf(d);
  c.now = null;
  if (!on || d.roster.length < 7) return null;
  const rng = new RNG((d.seed + d.season * 1237 + d.wi * 97 + hashStr(d.part ?? 'xc') % 991 + 5) >>> 0);
  if (!rng.chance(CHANCE)) return null;
  const hs = d.tier === 'hs', late = c.used.slice(-50), cap = captain(d);
  for (const k of rng.shuffle(Object.keys(SCENES))) {
    const S = SCENES[k];
    if (late.includes(k) || (S.col && hs) || (S.hs && !hs) || (S.race && !meet) || (d.tier === 'pro' && NOT_CLUB.includes(k))) continue;
    const x = cast(d, rng, S.who, milesOf);
    if (!x) continue;
    const at = S.open.map((_, i) => i).filter((i) => !c.used.includes(`${k}${i}`) && (meet || !S.open[i].includes('{m}'))), open = at.length ? rng.pick(at) : 0;
    c.now = { key: keyOf(d), k, open, say: S.opts.map((o) => rng.int(0, o.say.length - 1)), ...(x.a ? { a: x.a.id } : {}), ...(x.b ? { b: x.b.id } : {}), ...(cap ? { c: cap.id } : {}), ...(meet ? { m: meet } : {}) };
    c.used = [...c.used, `${k}${open}`, k].slice(-USED);
    return c.now;
  }
  return null;
}
/** The names put in. @param {Team} d @param {Now} n @param {string} t */
function fill(d, n, t) {
  const of = (/** @type {string | undefined} */ id) => { const a = byId(d, id); return a ? fullName(a) : ''; };
  const seen = new Set(), name = (/** @type {string | undefined} */ id) => { const a = byId(d, id); if (!a) return 'your captain'; if (seen.has(id)) return a.first; seen.add(id); return of(id); };
  return t.replace(/\{([abcm])\}/g, (_, k) => (k === 'm' ? `the ${(n.m ?? 'next race').replace(/^the /i, '')}` : name(n[/** @type {'a' | 'b' | 'c'} */ (k)])));
}
/** who is on their own first name once the scene has said who they are @param {Team} d @param {Now} n @param {string} t */
const short = (d, n, t) => t.replace(/\{([abcm])\}/g, (_, k) => (k === 'm' ? `the ${(n.m ?? 'next race').replace(/^the /i, '')}` : byId(d, n[/** @type {'a' | 'b' | 'c'} */ (k)])?.first ?? 'your captain'));
/** This week's, if anything has come up: what happened and what you can do. @param {Team} d @returns {{ label: string, text: string, opts: { i: number, say: string, sub: string }[] } | null} */
export function sceneOf(d) {
  const n = d.chem?.now, S = n?.key === keyOf(d) ? SCENES[n.k] : null;
  if (!n || !S || (n.a && !byId(d, n.a)) || (n.b && !byId(d, n.b))) return null;
  if (captain(d)) n.c = captain(d)?.id; // (named, or another picked, since it came up)
  const opts = S.opts.flatMap((o, i) => { const say = o.say[n.say[i] ?? 0] ?? o.say[0]; return (say + o.sub).includes('{c}') && !captain(d) || o.lead && !captain(d) ? [] : [{ i, say: short(d, n, say), sub: short(d, n, o.sub) }]; });
  return { label: fill(d, n, S.label), text: fill(d, n, S.open[n.open] ?? S.open[0]), opts };
}
/** What you did about it. @param {Team} d @param {number} i @param {(a: Member) => number} milesOf @returns {Line | null} the notebook's line */
export function answerScene(d, i, milesOf) {
  const n = d.chem?.now, x = sceneOf(d);
  if (!n || !x || !x.opts.some((o) => o.i === i)) return null;
  const o = SCENES[n.k].opts[i], c = chemOf(d), cap = captain(d), rng = new RNG((d.seed + d.season * 61 + d.wi * 17 + i * 5 + hashStr(n.k) % 4099) >>> 0);
  const ok = !o.no || rng.chance(clamp((o.p ?? 1) + (o.lead ?? 0) * (cap ? leadOf(cap) : 0), 0, 0.95)), E = ok || !o.no ? o.ok : o.no;
  const a = byId(d, n.a), b = byId(d, n.b), buy = (/** @type {Member | undefined} */ r, /** @type {number} */ v) => { if (r && v) r.buy = +clamp(r.buy + v, 0.05, 1).toFixed(3); };
  if (E.ab && a && b) { const k = pair(a.id, b.id); c.moved[k] = +clamp((c.moved[k] ?? 0) + E.ab, -1, 1).toFixed(3); }
  buy(a, E.a ?? 0); buy(b, E.b ?? 0);
  for (const r of d.roster) { buy(r, E.all ?? 0); if (E.mood) r.morale = clamp(r.morale + E.mood, 0.1, 1); }
  if (E.tired) for (const r of a ? [a, ...(b ? [b] : [])] : d.roster) { r.fatigue = clamp(r.fatigue + E.tired, 0, 1.6); if (E.tired < 0) r.fitness = clamp(r.fitness - 0.01, 0, 1.3); }
  if (E.promise && a) promise(d, a, milesOf(a), E.promise, n.m);
  c.now = null;
  const good = (E.ab ?? 0) + (E.a ?? 0) + (E.b ?? 0) + (E.all ?? 0) * 3 + (E.mood ?? 0);
  return { t: fill(d, n, rng.pick(E.t)), k: good > 0.02 ? 'good' : good < -0.02 ? 'bad' : '' };
}
