// A college visit, a weekend of your season: who you stay with, two things that come up, Sunday's long run with the team, and two
// questions to the coach. You find out what the school's page doesn't say, and the coach finds out about you: it moves their
// interest, and can move the offer up or down. The page is js/ui/visit.js, what comes up js/data/visitScenes.js.

import { RNG, clamp, hashStr } from '../util.js';
import { ovr, shortName } from '../sim/athlete.js';
import * as K from './career.js';
import { CULTURE, PHILOSOPHY, adjusted, distanceFromHome, programById, programRoster, projectedSpot, scholLabel, trainingMods } from './programs.js';
import { canVisit, commit, ensureRecruit, hooks, moved, post, recruitScore, visitOffer, wantScore } from './recruiting.js';
import { MILES, liftEnd } from './training.js';
import { fame } from './followers.js';
import { ASKS, HOSTS, SCENES } from '../data/visitScenes.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {import('./programs.js').Program} Program */
/** @typedef {import('./recruiting.js').Visit} Visit */
/** @typedef {import('../data/visitScenes.js').Know} Know */
/** @typedef {import('../data/visitScenes.js').Answer} Answer */
/** @typedef {import('../data/visitScenes.js').Scene} Scene */
/** @typedef {import('../data/visitScenes.js').Ctx} Ctx */
/**
 * A visit under way. at: the weekend; scenes: what comes up, in order; step: how far you are (the scenes, then the run, then the
 * questions); liked: what the coach makes of you so far; know: what you've found out; said: what came of each answer
 * @typedef {{ pid: string, at: string, scenes: string[], step: number, liked: number, know: Know[], said: { q: string, t: string, k?: string }[], asked: string[], commit?: boolean }} Trip
 */
/** @typedef {{ kind: 'scene' | 'run' | 'ask' | 'end', day: string, q: string, a: { t: string, sub: string, off?: boolean }[], left?: number }} Stop */

/** how many things you can ask the coach */
export const QUESTIONS = 2;
/** getting there and back: tiredness, by how far it is @type {Record<string, number>} */
const TRAVEL = { close: 0.01, drive: 0.03, far: 0.06 };
/** they always think a little more of you for coming; what the coach makes of you counts this much toward the offer */
const CAME = 5, TO_OFFER = 0.45;
/** a visit that went this badly can cost you some of the offer */
const BADLY = -4;
/** hanging with their top group: how much slower than them over 5K you can be */
const HANG = 1.045;

/** This weekend. @param {Career} c */
const weekend = (c) => `${c.season}:${c.part ?? 'xc'}:${c.wi}`;
/** A visit played as a weekend: your own career, on the distance side. @param {Career} c */
export const plays = (c) => !c.mp && !c.coached && !c.grp;
/** @param {Career} c @returns {Trip | null} */
export const trip = (c) => ensureRecruit(c).trip ?? null;

/** Why you can't go this weekend, or null. @param {Career} c @returns {string | null} */
export function busy(c) {
  const r = ensureRecruit(c), e = c.sched.at(c.wi);
  if (r.trip) return 'You\'re on a visit.';
  if (c.phase || !e) return null; // (after the season every weekend is free)
  if (r.away === weekend(c)) return 'You were away this weekend already.';
  if (c.ath.injury > 0) return null;
  if (e.type === 'meet' && !K.meetSkipped(c, e)) return 'You race this Saturday.';
  return null;
}
/** The free weekends left in this part of the season. @param {Career} c */
export function freeWeekends(c) {
  if (c.phase) return 0;
  return c.sched.slice(c.wi).filter((e, i) => (e.type !== 'meet' || (i === 0 && K.meetSkipped(c, e))) && !(i === 0 && ensureRecruit(c).away === weekend(c))).length;
}

/** @param {Career} c @param {string} pid */
const school = (c, pid) => adjusted(/** @type {Program} */ (programById(pid)), c.schools, c.sex);
/** @param {Career} c @param {Program} p */
const team = (c, p) => programRoster(c.seed, p, c.sex, c.season + 1);
/** @param {Career} c @param {Program} p @returns {Ctx} */
function ctxOf(c, p) {
  const r = ensureRecruit(c), roster = [...team(c, p)].sort((a, b) => ovr(b.a) - ovr(a.a)), f = c.sex === 'F', o = r.offers[p.id];
  return { p, c, he: f ? 'she' : 'he', him: f ? 'her' : 'him', his: f ? 'her' : 'his', top: shortName(roster[0]), frosh: shortName(roster.find((x) => x.yr === 1) ?? roster[roster.length - 1]),
    offer: !!o, full: o?.schol === 'full' || o?.schol === 'need', fans: fame(c)?.n ?? 0, m: recruitScore(c) - wantScore(c, p) };
}

/** Off you go: the weekend is this school's. @param {Career} c @param {string} pid @returns {Trip | null} */
export function setOff(c, pid) {
  const r = ensureRecruit(c);
  if (!canVisit(c, pid) || busy(c)) return null;
  const p = school(c, pid), x = ctxOf(c, p), had = new Set(r.scenes ?? []);
  const order = (/** @type {Scene[]} */ l) => l.filter((s) => !s.when || s.when(x)).sort((a, b) => +had.has(a.k) - +had.has(b.k) || (+!!b.when - +!!a.when) * 40 + hashStr(`${c.seed}:${pid}:${b.k}`) % 100 - hashStr(`${c.seed}:${pid}:${a.k}`) % 100);
  const two = order(SCENES).slice(0, 2).sort((a, b) => SCENES.indexOf(a) - SCENES.indexOf(b));
  if (two[0].k === 'now') two.reverse(); // (the coach asks at the end)
  const scenes = [order(HOSTS)[0], ...two].map((s) => s.k);
  r.scenes = [...had, ...scenes]; r.visitsLeft--; r.away = weekend(c);
  c.ath.fatigue = clamp(c.ath.fatigue + (TRAVEL[distanceFromHome(c.region, p).k] ?? 0.03), 0, 1.6);
  return (r.trip = { pid, at: weekend(c), scenes, step: 0, liked: 0, know: [], said: [], asked: [] });
}

/** @param {string} k */
const sceneOf = (k) => [...HOSTS, ...SCENES].find((s) => s.k === k);
/** The run's miles: a fifth of what they run in a week. @param {Career} c @param {Program} p */
const longMiles = (c, p) => Math.round(freshMiles(c, p) * 0.2);
/** What they'd have you run in a week. @param {Career} c @param {Program} p */
const freshMiles = (c, p) => clamp(Math.round((MILES.college.def + PHILOSOPHY[p.phil].miles - (c.sex === 'F' ? 5 : 0)) / 5) * 5, MILES.college.min, MILES.college.max);
/** Your long run: @type {Record<string, { t: string, sub: string }>} */
const RUNS = {
  top: { t: 'Hang with the top group', sub: 'The most to gain, if you can stay with them' },
  mid: { t: 'Run in the middle', sub: 'Your usual long run. You see where you\'d rank' },
  frosh: { t: 'Run with the freshmen', sub: 'A bit easier, and they tell you about the first year' },
  easy: { t: 'Take it easy at the back', sub: 'Fresh legs for next week, and time to talk' },
  late: { t: 'Start easy, finish fast', sub: 'A hard last three miles, where the coach stands' },
};
const RUN_KEYS = Object.keys(RUNS);

/** What's in front of you. @param {Career} c @returns {Stop | null} */
export function stop(c) {
  const t = trip(c); if (!t) return null;
  const p = school(c, t.pid), s = sceneOf(t.scenes[t.step] ?? '');
  if (s) return { kind: 'scene', day: t.step === 0 ? 'Friday' : 'Saturday', q: typeof s.q === 'string' ? s.q : s.q(ctxOf(c, p)), a: s.a.map(({ t: a, sub }) => ({ t: a, sub })) };
  if (t.step === t.scenes.length) return { kind: 'run', day: 'Sunday', q: `The long run with the team, ${longMiles(c, p)} miles. It counts as yours for the week.`, a: RUN_KEYS.map((k) => RUNS[k]) };
  const left = QUESTIONS - t.asked.length;
  if (left > 0) return { kind: 'ask', day: 'Sunday', left, q: left > 1 ? 'The coach has ten minutes before you go. You can ask two things.' : 'One more.', a: ASKS.map((a) => ({ t: a.q, sub: '', off: t.asked.includes(a.k) })) };
  return { kind: 'end', day: '', q: '', a: [] };
}

/** @param {Career} c @param {Trip} t @param {Partial<Answer>} a @param {Program} p */
function apply(c, t, a, p) {
  const L = a.like ?? {};
  t.liked += L[p.culture] ?? L.all ?? 0;
  for (const k of a.know ?? []) if (!t.know.includes(k)) t.know.push(k);
  c.ath.fatigue = clamp(c.ath.fatigue + (a.fat ?? 0), 0, 1.6);
  c.ath.morale = clamp(c.ath.morale + (a.mor ?? 0), 0, 1);
  if (a.end) liftEnd(c.ath, a.end);
  if (a.others) for (const [pid, v] of Object.entries(ensureRecruit(c).interest)) if (pid !== t.pid && v > 20) moved(c, pid, a.others);
  if (a.does === 'commit') t.commit = true;
}

/** Sunday, and how it went. @param {Career} c @param {Program} p @param {string} k @returns {Partial<Answer> & { say: string, k?: string }} */
function longRun(c, p, k) {
  const five = team(c, p).map((a) => K.flat5k(a)).sort((a, b) => a - b).slice(0, 5), lead = five.reduce((a, b) => a + b, 0) / 5;
  const me = K.flat5k(c.ath) * (1 + Math.max(0, c.ath.fatigue - 0.3) * 0.03), miles = longMiles(c, p);
  // (a high schooler who can't go: along in the van)
  if (c.ath.injury > 0) return { know: ['team'], like: { all: 0.5 }, say: 'You\'re hurt, so you rode in the van with the water and talked to everyone.' };
  if (k === 'top') {
    if (me <= lead * HANG) return { end: 0.25, fat: 0.1, mor: 0.03, know: ['load', 'rank'], like: { driven: 5, competitive: 5, all: 4 }, k: 'good', say: `You were still there after ${miles} miles. The coach asked who you were, and knew.` };
    const far = me <= lead * (HANG + 0.04) ? Math.round(miles * 0.7) : Math.round(miles * 0.4);
    return { end: 0.1, fat: 0.14, mor: -0.03, know: ['load', 'rank'], like: { tight: 1, relaxed: 0, driven: far > miles / 2 ? 1 : -1.5, competitive: far > miles / 2 ? 0 : -2.5 }, k: 'bad', say: `They dropped you after ${far} miles, and you ran home alone.` };
  }
  if (k === 'late') {
    if (me <= lead * (HANG + 0.05)) return { end: 0.2, fat: 0.09, know: ['load'], like: { competitive: 4, driven: 2.5, relaxed: 0, tight: 1 }, k: 'good', say: 'You passed most of them over the last three miles, and the coach saw it.' };
    return { end: 0.1, fat: 0.1, know: ['load'], like: { tight: -0.5, all: 0.5 }, say: 'They sped up too, so nobody noticed.' };
  }
  if (k === 'mid') return { fat: 0.03, know: ['rank'], like: { all: 2, driven: 1 }, say: 'You ran in the middle and saw who was ahead of you and who wasn\'t.' };
  if (k === 'frosh') return { fat: 0, know: ['fresh', 'team'], like: { tight: 1.5, all: 0.5, driven: 0 }, say: 'You ran two abreast and talked the whole way.' };
  return { fat: -0.05, end: -0.05, know: ['team', 'hurt'], like: { relaxed: 1, tight: 0, driven: -2.5, competitive: -2 }, say: 'You ran with two who were coming back from injuries, and heard it all.' };
}

/** Your answer to what's in front of you. @param {Career} c @param {number} i @returns {string | null} what came of it */
export function answer(c, i) {
  const t = trip(c), at = stop(c);
  if (!t || !at || !at.a[i] || at.a[i].off) return null;
  const p = school(c, t.pid);
  let out = ''; /** @type {string | undefined} */ let k;
  if (at.kind === 'scene') {
    const a = /** @type {Scene} */ (sceneOf(t.scenes[t.step])).a[i];
    apply(c, t, a, p); out = typeof a.say === 'string' ? a.say : a.say(ctxOf(c, p)); t.step++;
  } else if (at.kind === 'run') {
    const a = longRun(c, p, RUN_KEYS[i]); apply(c, t, a, p); out = a.say; k = a.k; t.step++;
  } else {
    const a = ASKS[i]; apply(c, t, a, p); t.asked.push(a.k);
    out = a.k === 'me' ? wants(c, p) : a.know.map((x) => fact(c, p, x)).join(' ');
  }
  t.said.push({ q: at.a[i].t, t: out, ...(k ? { k } : {}) });
  return out;
}

/** What the coach is waiting for. @param {Career} c @param {Program} p */
function wants(c, p) {
  const x = ctxOf(c, p);
  if (x.full) return '"Stay healthy, and come as you are."';
  if (x.offer) return x.m >= 7 ? '"One more race like your best, and there\'s more money."' : '"Get faster this year, and we\'ll talk about more."';
  return x.m >= 0 ? '"You\'re good enough now. I need to know you want to come."' : `"You're close. I need to see ${x.m > -3 ? 'one better race' : 'a good deal more'} at a big meet."`;
}

const NUM = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
/** Something you found out, all of it true of the school. @param {Career} c @param {Program} p @param {Know} k @returns {string} */
export function fact(c, p, k) {
  const roster = team(c, p);
  if (k === 'team') return `${CULTURE[p.culture].label} team: ${CULTURE[p.culture].sub.toLowerCase()}.`;
  if (k === 'load') return `You'd run about ${freshMiles(c, p)} miles a week. ${{ base: 'Mostly easy miles', intervals: 'Intervals more than miles', hills: 'Hills every week', threshold: 'Threshold runs every week' }[/** @type {string} */ (PHILOSOPHY[p.phil].focus)] ?? PHILOSOPHY[p.phil].sub}.`;
  if (k === 'rank') {
    const spot = projectedSpot(c.ath, roster), t = roster.map((a) => K.flat5k(a)).sort((a, b) => a - b), d = Math.round(K.flat5k(c.ath) - t[6]);
    return `You'd be #${spot} of ${roster.length + 1}${d > 0 ? `, ${d} s behind the seventh over 5K` : ''}.`;
  }
  if (k === 'fresh') {
    const n = [...roster].sort((a, b) => ovr(b.a) - ovr(a.a)).slice(0, 7).filter((a) => a.yr === 1).length, spot = projectedSpot(c.ath, roster);
    let you = 'You\'d sit out the first year.'; if (spot <= 7) you = 'You\'d race right away.'; else if (spot <= 9) you = 'You\'d race when someone is hurt.';
    return `${NUM[n]} of the seven ${n === 1 ? 'is a freshman' : 'are freshmen'}. ${you}`;
  }
  if (k === 'hurt') {
    const d = Math.round((trainingMods(p).riskMul - 0.97) * 100);
    if (Math.abs(d) < 4) return 'As many get hurt here as anywhere.';
    return `About ${Math.abs(d)}% ${d > 0 ? 'more' : 'fewer'} injuries than at most schools.`;
  }
  if (k === 'class') return p.acad >= 85 ? 'The classes are hard, and you\'d feel it in your legs.' : p.acad >= 76 ? 'The classes take work, and you\'d be a bit more tired.' : 'The classes leave you time to rest.';
  const x = ctxOf(c, p), o = ensureRecruit(c).offers[p.id];
  if (p.conf === 'ivy' || p.div === 'D3') return 'They give no athletic scholarships. The aid goes by what your family has.';
  if (o?.schol === 'full') return 'You have all they can give.';
  if (o) return x.m >= (o.schol === 'none' ? 0 : 6) ? 'There\'s more money, if they like you enough.' : 'There\'s no more money unless you get faster.';
  return x.m >= 0 ? 'They have money left for your class.' : 'The money goes to faster runners first.';
}

/** Home again: what it did, and the visit on file. @param {Career} c @returns {{ pid: string, rep: Visit } | null} */
export function goHome(c) {
  const r = ensureRecruit(c), t = trip(c); if (!t) return null;
  const p = school(c, t.pid), roster = team(c, p), o = r.offers[p.id], was = o?.schol, x = ctxOf(c, p);
  /** @type {Visit} */
  const rep = { s: c.season, spot: projectedSpot(c.ath, roster), of: roster.length + 1, upgraded: false, offered: false, know: t.know, liked: +t.liked.toFixed(1) };
  delete r.trip;
  moved(c, p.id, CAME + t.liked);
  visitOffer(c, p, x.m + t.liked * TO_OFFER, new RNG(hashStr(`${c.seed}:visit:${p.id}`)), rep);
  /** @type {string[]} */ const lines = [];
  if (o && t.liked <= BADLY && !rep.upgraded && (was === 'full' || was === 'partial')) { o.schol = was === 'full' ? 'partial' : 'none'; rep.cut = true; }
  const now = scholLabel(r.offers[p.id]?.schol).toLowerCase();
  if (rep.upgraded) lines.push(`They improved the offer to ${now}.`);
  if (rep.offered) lines.push(`They offered ${now}.`);
  if (rep.cut) lines.push(`They cut the offer to ${now}.`);
  if (!lines.length) lines.push(t.liked >= 5 ? 'The coach liked you a lot.' : t.liked >= 1 ? 'The coach liked you.' : t.liked > -2 ? 'The coach was hard to read.' : 'The coach didn\'t take to you.');
  r.visits[p.id] = rep;
  if (t.commit) commit(c, p.id);
  const facts = t.know.map((k) => fact(c, p, k));
  post(c, { kind: 'visit', pid: p.id, title: `Official visit: ${p.name}`, text: [...lines, ...facts].join(' '), read: true });
  K.note(c, `You visited ${p.name}. ${lines[0]}`, rep.upgraded || rep.offered ? 'good' : rep.cut ? 'bad' : '');
  rep.lines = lines;
  return { pid: p.id, rep };
}

hooks.week = (c) => { if (trip(c)?.at !== undefined) goHome(c); };
