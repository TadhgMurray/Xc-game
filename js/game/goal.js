// A goal of your own for the cross country season (a time, a rival, a place, or none), how it went at the end, and a
// goodbye to the seniors you ran with. Words only: a goal changes nothing about how you train or race.
import { fmtTime, ordinal } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { courseById, meetDistance } from '../data/courses.js';
import { divFor, flat5k } from './career.js';
import { active, scopeOf } from './rivals.js';
import { meetKey, shortMeet } from './schedule.js';
import { inJv } from './varsity.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {import('./career.js').Line} Line */
/** @typedef {import('./career.js').Athlete} Athlete */
/**
 * @typedef {{ k: 'time', D: number, v: number, was: { t: number, at: string } | null }} TimeGoal under v seconds for D meters
 * @typedef {{ k: 'rival', id: string, nm: string, w: number, l: number, n: number }} RivalGoal w, l: the record when the season began; n: how many of your meets they race
 * @typedef {{ k: 'place', key: string, meet: string, v: number, was: number | null }} PlaceGoal
 * @typedef {TimeGoal | RivalGoal | PlaceGoal} Goal
 * @typedef {{ s: number, pick: Goal['k'] | 'none' | null, opts: Goal[] }} SeasonGoal fixed when the season begins; pick null: not asked yet
 * @typedef {{ nm: string, n: number, w: number, t: string }} Bye a senior who left: races with you, how many you won, a line
 */

/** what a race on grass comes to, over your flat time: the middle of many seasons' best (a freshman improves less by the end) */
const GRASS = { hs: 1.014, college: 1.006, pro: 1.006 }, FIRST = 1.03;
/** a time worth saying aloud: the step it's rounded to, by distance @param {number} D */
const stepOf = (D) => (D <= 6000 ? 10 : 20);
/** places people aim for */
const PLACES = [1, 3, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100];

/** @param {Career} c the season's cross country races with no way in to earn */
const openMeets = (c) => c.sched.flatMap((e) => (e.type === 'meet' && !e.meet.needs && !e.meet.track ? [e.meet] : []));
/** @param {Career} c @param {number} s @returns {import('./career.js').XcResult[]} */
const racesOf = (c, s) => /** @type {import('./career.js').XcResult[]} */ (c.history.filter((h) => h.s === s && !h.track && h.place && h.time));

/** @param {Career} c @returns {TimeGoal | null} */
function timeGoal(c) {
  const div = divFor(c.tier, c.sex), /** @type {Record<number, number>} */ n = {};
  for (const m of openMeets(c)) { const k = courseById(m.course); if (k) { const D = meetDistance(m, k, div, c.sex); n[D] = (n[D] ?? 0) + 1; } }
  const D = Number(Object.keys(n).sort((a, b) => n[+b] - n[+a]).at(0) ?? 0);
  if (!D) return null;
  const last = racesOf(c, c.season - 1).filter((h) => h.dist === D).sort((a, b) => (a.time ?? 0) - (b.time ?? 0)).at(0), step = stepOf(D);
  // (longer than 5K is run slower a mile: the usual 6%)
  let v = Math.round(flat5k(c.ath) * (D / 5000) ** 1.06 * (c.tier === 'hs' && c.year === 1 ? FIRST : GRASS[c.tier]) / step) * step;
  if (last?.time && v >= last.time) v = Math.ceil(last.time / step - 1) * step;
  return { k: 'time', D, v, was: last?.time ? { t: last.time, at: last.meet } : null };
}
/** someone you meet often, a little ahead of you @param {Career} c @returns {RivalGoal | null} */
function rivalGoal(c) {
  const often = { league: 4, region: 3, conf: 3, national: 1, usa: 2, intl: 1 }, me = flat5k(c.ath);
  const near = active(c).map((rv) => ({ rv, n: often[scopeOf(c, rv)], off: Math.abs(me - flat5k(rv.ath) - 5) })).filter((x) => x.n > 1 && x.off < 20)
    .sort((a, b) => a.off - a.n * 2 - (b.off - b.n * 2)).at(0);
  if (!near) return null;
  const h = c.h2h[near.rv.ath.id];
  return { k: 'rival', id: near.rv.ath.id, nm: fullName(near.rv.ath), w: h?.w ?? 0, l: h?.l ?? 0, n: near.n };
}
/** @param {Career} c @returns {PlaceGoal | null} */
function placeGoal(c) {
  const was = racesOf(c, c.season - 1).filter((h) => h.tier !== 'college' || c.season - 1 !== c.juco), meets = c.sched.flatMap((e) => (e.type === 'meet' && !e.meet.track ? [e.meet] : []));
  const big = [...meets].reverse().find((m) => ['nationals', 'brooks', 'state', 'trials'].includes(m.key) && was.some((h) => h.key === m.key && c.tier === h.tier));
  const m = big ?? meets.find((x) => x.key === 'conf') ?? meets.find((x) => x.key === 'trials') ?? meets.at(-1);
  if (!m || (!big && inJv(c, m))) return null; // (a place in the JV race isn't one to want all season)
  const p = was.find((h) => h.key === m.key && h.tier === c.tier)?.place ?? null;
  // (halfway up the field you beat last year; from near the front there's only the front)
  const v = p ? PLACES.findLast((x) => x <= Math.max(1, Math.round(p * 0.5))) ?? 1 : 10;
  return { k: 'place', key: m.key, meet: m.name, v, was: p };
}

/** This season's goals to choose from, made once when it begins (or when an older save is next opened). @param {Career} c @returns {SeasonGoal | null} */
export function goalsOf(c) {
  if (c.mp || c.part === 'track' || c.phase) return null;
  if (c.goal?.s !== c.season || !Array.isArray(c.goal.opts)) {
    c.goal = { s: c.season, pick: null, opts: [timeGoal(c), rivalGoal(c), placeGoal(c)].filter((x) => x !== null) };
  }
  return c.goal;
}
/** You can change your mind until the first championship. @param {Career} c */
export const canPick = (c) => !!goalsOf(c) && !c.history.some((h) => h.s === c.season && !h.track && ['conf', 'state', 'regional', 'nationals', 'breg', 'brooks', 'trials'].includes(meetKey(h)));
/** @param {Career} c @param {string} k */
export function pickGoal(c, k) {
  const G = goalsOf(c);
  if (!G || !canPick(c) || (k !== 'none' && !G.opts.some((o) => o.k === k))) return false;
  G.pick = /** @type {Goal['k'] | 'none'} */ (k);
  return true;
}
/** @param {Career} c @returns {Goal | null} */
export const myGoal = (c) => (c.goal?.s === c.season ? c.goal.opts.find((o) => o.k === c.goal?.pick) ?? null : null);

const clock = (/** @type {number} */ t) => fmtTime(t, 0);
/** the goal, and what makes it one @param {Career} c @param {Goal} g @returns {{ t: string, sub: string }} */
export function goalText(c, g) {
  const he = c.sex === 'F' ? 'She' : 'He';
  if (g.k === 'time') return { t: `Break ${clock(g.v)} for ${g.D / 1000}K`, sub: g.was ? `You ran ${clock(g.was.t)} last year, at ${shortMeet(g.was.at)}.` : 'On grass, in any race this season.' };
  if (g.k === 'rival') {
    const met = g.w + g.l;
    let rec = `You haven't raced ${c.sex === 'F' ? 'her' : 'him'} yet.`;
    if (met) rec = g.w === g.l ? `You're even, ${g.w} each.` : `${g.w > g.l ? 'You lead' : `${he} leads you`} ${Math.max(g.w, g.l)} to ${Math.min(g.w, g.l)}.`;
    return { t: `Beat ${g.nm}`, sub: `${rec} Win more than you lose this season.` };
  }
  const at = shortMeet(g.meet);
  return { t: g.v === 1 ? `Win ${at}` : `Top ${g.v} at ${at}`, sub: g.was ? `You were ${ordinal(g.was)} last year.` : 'Your first try at it.' };
}

/** @param {Career} c @param {Goal} g @returns {{ met: boolean | null, t: string, sofar: string }} met null: never got the chance; sofar: for the hub */
function standing(c, g) {
  const races = racesOf(c, c.season);
  if (g.k === 'time') {
    const b = races.filter((h) => h.dist === g.D).sort((x, y) => (x.time ?? 0) - (y.time ?? 0)).at(0), want = `You wanted ${clock(g.v)} for ${g.D / 1000}K.`;
    if (!b?.time) return { met: null, t: `${want} You never got to race one.`, sofar: '' };
    const met = b.time < g.v, last = met && races.at(-1) === b ? ', in your last race' : '';
    return { met, t: `${want} You ran ${fmtTime(b.time, 1)} at ${shortMeet(b.meet)}${last}.${met ? '' : ` ${Math.max(0.1, b.time - g.v).toFixed(1)} s short.`}`, sofar: `best so far ${fmtTime(b.time, 1)}` };
  }
  if (g.k === 'rival') {
    const h = c.h2h[g.id], w = (h?.w ?? 0) - g.w, l = (h?.l ?? 0) - g.l, want = `You wanted to beat ${g.nm}.`;
    if (w + l <= 0) return { met: null, t: `${want} You never met this season.`, sofar: 'not met yet' };
    if (w === l) return { met: false, t: `${want} You finished even, ${w} each.`, sofar: `${w} each so far` };
    const one = w + l === 1 ? 'the one time you met' : w && l ? `${Math.max(w, l)} of the ${w + l} times you met` : w + l === 2 ? 'both times you met' : `all ${w + l} times you met`;
    return { met: w > l, t: `${want} ${w > l ? 'You did' : 'You lost'}, ${one}.`, sofar: `${w}–${l} so far` };
  }
  const r = races.find((h) => h.key === g.key), at = shortMeet(g.meet), want = g.v === 1 ? `You wanted to win ${at}.` : `You wanted the top ${g.v} at ${at}.`;
  if (!r?.place) return { met: null, t: `${want} You didn't get to run it.`, sofar: '' };
  const met = r.place <= g.v;
  return { met, t: `${want} ${met && g.v === 1 ? 'You did' : `You were ${ordinal(r.place)}`}.`, sofar: '' };
}
/** the goal on the hub: what it is, and how it's going @param {Career} c */
export function goalNow(c) {
  const g = myGoal(c);
  if (!g) return '';
  const { met, sofar } = standing(c, g);
  if (met && g.k !== 'rival') return `${goalText(c, g).t}. Done.`;
  return `${goalText(c, g).t}${sofar ? `, ${sofar}` : ''}.`;
}
/** How the season's goal went, for its last page. @param {Career} c @returns {Line | null} */
export function goalEnd(c) {
  const g = myGoal(c);
  if (!g) return null;
  const { met, t } = standing(c, g);
  if (met) return { t, k: 'good' };
  return { t, k: met === false ? 'bad' : '' };
}

// --- goodbye ---------------------------------------------------------------------------
/** What to say of a senior: first what happened between you. @param {Career} c @param {Athlete} m @param {{ best: boolean, passed: boolean }} o @returns {Bye} */
function bye(c, m, { best, passed }) {
  const h = c.h2h[m.id], w = h?.w ?? 0, l = h?.l ?? 0, n = w + l, F = c.sex === 'F', he = F ? 'She' : 'He', his = F ? 'her' : 'his', him = F ? 'her' : 'him';
  const nm = fullName(m), won = h?.last?.won;
  let t = '';
  if (n >= 3) {
    if (!w) t = `You never beat ${him} in ${n} races.`;
    else if (!l) t = `${n} races together, and you were ahead in every one.`;
    else if (l > w && won) t = `${he} beat you ${l} times in ${n}, but not the last time.`;
    else if (l > w) t = `${he} beat you ${l} times in ${n}.`;
    else if (w === l) t = `${n} races together, ${w} each.`;
    else t = `${n} races together, and ${he.toLowerCase()} was close behind in most of them.`;
  } else if (n) t = `${n === 1 ? 'One race' : `${n} races`} with you, and a lot of miles.`;
  if (best) t = `${t} ${he} was the best on the team${passed ? ', and now that\'s you' : ''}.`.trim();
  else if (n >= 12) t = `${t} ${he} leaves you ${his} spot on the start line.`;
  return { nm, n, w, t };
}
/** The seniors who left, the ones you raced most first, three with a line. Called as they go. @param {Career} c @param {Athlete[]} leaving @param {Athlete | undefined} top the team's best this year, you left out */
export function goodbyes(c, leaving, top) {
  const n = (/** @type {Athlete} */ m) => (c.h2h[m.id]?.w ?? 0) + (c.h2h[m.id]?.l ?? 0);
  const left = [...leaving].sort((a, b) => n(b) - n(a)), next = flat5k(c.ath);
  const passed = !c.mates.some((m) => !leaving.includes(m) && flat5k(m) < next);
  return left.map((m) => bye(c, m, { best: m === top, passed })).map((b, i) => (i < 3 ? b : { ...b, t: '' }));
}
