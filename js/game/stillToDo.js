// Still to do: what a pro nearly did, from the career's own races, and the one they chase. It can take years, and it
// changes nothing about how you train or race. Kept in the save as `chase` (what, since when) and `chased` (what's done).
import { fmtTime, ordinal } from '../util.js';
import { eventName } from '../data/courses.js';
import { fullName } from '../sim/athlete.js';
import { proChoices, seasonSchedule } from './schedule.js';
import { active } from './rivals.js';

/** @typedef {import('./career.js').Career} Career */
/**
 * @typedef {{ k: 'win', key: string, meet: string, v: number }} WinIt the top v at a meet (1: win it)
 * @typedef {{ k: 'team' }} TeamIt make the US team at the trials
 * @typedef {{ k: 'rival', id: string, nm: string }} BeatThem be ahead of a rival, over all your races
 * @typedef {{ k: 'time', ev: number, v: number }} RunIt a track event under v seconds
 * @typedef {WinIt | TeamIt | BeatThem | RunIt} Todo
 * @typedef {{ s: number, g: Todo | null, done?: number }} Chase s: the season you picked it (or picked none)
 */
const LAST_AGE = 35, FROM_YEAR = 3, AGAIN = 3;
/** how much each is worth chasing, and how near counts as near @type {Record<string, { w: number, near: number }>} */
const MEETS = { worlds: { w: 3, near: 10 }, trials: { w: 2.4, near: 6 }, euro: { w: 2, near: 6 }, parliament: { w: 2, near: 6 }, atapuerca: { w: 1.5, near: 4 }, italica: { w: 1.5, near: 4 }, elgoibar: { w: 1.5, near: 4 }, cinque: { w: 1.5, near: 4 }, edinburgh: { w: 1.5, near: 4 } };
const TEAM = 6;
/** the round numbers people run for, in seconds, by event @type {Record<number, number>} */
const ROUND = { 1500: 5, 3000: 10, 5000: 10, 10000: 30 };

/** seasons left, this one too @param {Career} c */
export const yearsLeft = (c) => (c.last === c.season ? 1 : Math.max(1, LAST_AGE + 1 - c.ath.age));
/** Is there still a race of this kind this season? @param {Career} c @param {string} key */
const toCome = (c, key) => c.sched.slice(c.wi).some((e) => e.type === 'meet' && e.meet.key === key);
/** Which season a meet is next on, or null: not before you're done. @param {Career} c @param {string} key */
function nextOn(c, key) {
  const now = c.part !== 'track' && (toCome(c, key) || (c.wi === 0 && on(c, key, c.season)));
  if (now) return c.season;
  for (let s = c.season + 1; s < c.season + yearsLeft(c); s++) if (on(c, key, s)) return s;
  return null;
}
/** @param {Career} c @param {string} key @param {number} s */
function on(c, key, s) {
  const all = [...seasonSchedule('pro', c.region, s), ...Object.values(proChoices(s)).flatMap((x) => [x.strong, x.weak])];
  return all.some((e) => e.type === 'meet' && e.meet.key === key);
}
/** @param {Career} c @param {string} key your races there as a pro, best first */
const at = (c, key) => c.history.filter((h) => h.tier === 'pro' && !h.track && h.key === key && Number(h.place) > 0).sort((a, b) => Number(a.place) - Number(b.place));

/** Has it been done? @param {Career} c @param {Todo} g */
export function isDone(c, g) {
  if (g.k === 'win') return Number(at(c, g.key)[0]?.place ?? 999) <= g.v;
  if (g.k === 'team') return Number(at(c, 'trials')[0]?.place ?? 999) <= TEAM;
  if (g.k === 'time') return (c.track?.prs[g.ev]?.time ?? Infinity) < g.v;
  const h = c.h2h[g.id];
  return !!h && h.w > h.l;
}
/** Can it still be? @param {Career} c @param {Todo} g */
function canBe(c, g) {
  if (g.k === 'win') return nextOn(c, g.key) != null;
  if (g.k === 'team') return nextOn(c, 'trials') != null;
  return g.k === 'time' || active(c).some((rv) => rv.ath.id === g.id);
}

/** @typedef {{ g: Todo, n: number }} Near how near and how much it matters, to order them */
/** @param {Career} c @returns {Near[]} */
function wins(c) {
  const out = Object.entries(MEETS).flatMap(([key, { w, near }]) => {
    const best = at(c, key)[0], p = Number(best?.place ?? 99);
    if (!best || p < 2 || p > near) return [];
    /** @type {Todo} */
    const g = { k: 'win', key, meet: best.meet, v: p > 3 && key === 'worlds' ? 3 : 1 };
    return [{ g, n: w * (1 - (p - g.v) / (near + 2)) }];
  });
  return out.sort((a, b) => b.n - a.n).slice(0, 2);
}
/** @param {Career} c @returns {Near[]} */
function rivals(c) {
  return active(c).flatMap((rv) => {
    const h = c.h2h[rv.ath.id];
    if (!h || h.w + h.l < 4 || h.w >= h.l || h.w < 1 || h.l - h.w > 6) return [];
    return [{ g: /** @type {Todo} */ ({ k: 'rival', id: rv.ath.id, nm: fullName(rv.ath) }), n: 2.2 - (h.l - h.w) * 0.2 }];
  }).sort((a, b) => b.n - a.n).slice(0, 1);
}
/** @param {Career} c @returns {Near[]} */
function times(c) {
  return Object.entries(ROUND).flatMap(([ev, step]) => {
    const pr = c.track?.prs[Number(ev)], ran = c.history.some((h) => h.track && !h.indoor && h.event === Number(ev) && h.s >= c.season - 2);
    if (!pr || !ran) return [];
    const v = Math.floor((pr.time - 0.001) / step) * step, off = (pr.time - v) / pr.time;
    return off <= 0.004 ? [{ g: /** @type {Todo} */ ({ k: 'time', ev: Number(ev), v }), n: 2 - off * 250 }] : [];
  }).sort((a, b) => b.n - a.n).slice(0, 1);
}
/** What you nearly did, the best three; none of it made up. @param {Career} c @returns {Todo[]} */
export function nearMisses(c) {
  if (c.tier !== 'pro' || c.mp || c.phase) return [];
  const t = at(c, 'trials')[0], p = Number(t?.place ?? 99);
  /** @type {Near[]} */
  const team = p > TEAM && p <= TEAM * 2 ? [{ g: { k: 'team' }, n: 2.6 - (p - TEAM) * 0.15 }] : [];
  return [...wins(c), ...team, ...rivals(c), ...times(c)].filter((x) => !isDone(c, x.g) && canBe(c, x.g)).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.g);
}

/** The one you're chasing, if it's still there to be done. @param {Career} c @returns {Todo | null} */
export function chasing(c) {
  const g = c.tier === 'pro' && !c.mp && !c.chase?.done ? c.chase?.g : null;
  return g && canBe(c, g) ? g : null;
}
/** Is it time to ask, as a winter begins? @param {Career} c */
export function askNow(c) {
  if (c.tier !== 'pro' || c.mp || c.phase || c.part === 'track' || c.wi > 0 || c.year < FROM_YEAR || chasing(c)) return false;
  if (c.chase && !c.chase.g && c.season - c.chase.s < AGAIN) return false; // (you said none: left alone a while)
  return c.chase?.s !== c.season && nearMisses(c).length > 0;
}
/** @param {Career} c @param {Todo | null} g */
export function chase(c, g) { c.chase = { s: c.season, g }; }

/** After a week: is it done? Said once. @param {Career} c @returns {string} */
export function chaseWeek(c) {
  const h = c.chase, g = h?.g;
  if (!h || !g || h.done || c.tier !== 'pro' || c.mp || !isDone(c, g)) return '';
  const n = c.season - h.s + 1, t = did(g);
  h.done = c.season; (c.chased ??= []).push({ t, s: c.season });
  return `You did it: ${t}.${n > 1 ? ` It took you ${n} winters.` : ''}`;
}

// --- words ---------------------------------------------------------------------------
/** @param {string} meet */
const the = (meet) => (/^(World|National|European|US|Great)/.test(meet) ? `the ${meet}` : meet);
/** @param {Todo} g */
function did(g) {
  if (g.k === 'win') return g.v === 1 ? `you won ${the(g.meet)}` : `a medal at ${the(g.meet)}`;
  if (g.k === 'team') return 'you made the US team';
  if (g.k === 'time') return `you broke ${fmtTime(g.v, 0)} for ${eventName(g.ev)}`;
  return `you've beaten ${g.nm} more often than not`;
}
const NUM = ['', '', 'two years', 'three years', 'four years', 'five years'];
/** when it's next on @param {Career} c @param {string} key */
function whenOn(c, key) {
  const s = nextOn(c, key);
  if (s == null) return '';
  if (s === c.season + 1) return 'It\'s on next year.';
  if (s > c.season) return `It's next on in ${NUM[s - c.season] ?? `${s - c.season} years`}.`;
  const e = c.sched.find((x) => x.type === 'meet' && x.meet.key === key);
  return e ? `It's in week ${e.week}.` : 'You can choose it this winter.';
}
/** @param {Career} c @param {string} key */
const best = (c, key) => { const h = at(c, key)[0]; return h ? `${ordinal(Number(h.place))} in year ${h.year}` : ''; };
/** What it is, and how near you've been. @param {Career} c @param {Todo} g @returns {{ t: string, sub: string }} */
export function todoText(c, g) {
  if (g.k === 'win') return { t: g.v === 1 ? `Win ${the(g.meet)}` : `Win a medal at ${the(g.meet)}`, sub: `Best so far: ${best(c, g.key)}. ${whenOn(c, g.key)}` };
  if (g.k === 'team') return { t: 'Make the US team', sub: `The first ${TEAM} at the trials go. Best so far: ${best(c, 'trials')}. ${whenOn(c, 'trials')}` };
  if (g.k === 'time') { const pr = c.track?.prs[g.ev]; return { t: `Break ${fmtTime(g.v, 0)} for ${eventName(g.ev)}`, sub: pr ? `You ran ${fmtTime(pr.time, 2)} at ${the(pr.meet)}. It takes a track season.` : 'It takes a track season.' }; }
  const h = c.h2h[g.id], rv = active(c).find((x) => x.ath.id === g.id), he = c.sex === 'F' ? 'She\'s' : 'He\'s';
  const old = rv && rv.ath.age >= 33 ? ` ${he} ${rv.ath.age}, and may not race much longer.` : '';
  return { t: `Beat ${g.nm} more often than not`, sub: `${h?.w ?? 0} ${h?.w === 1 ? 'win' : 'wins'}, ${h?.l ?? 0} ${h?.l === 1 ? 'loss' : 'losses'}.${old}` };
}
/** What you've already done as a pro, latest first: a meet once, however many times you won it. @param {Career} c @returns {{ t: string, s: number[] }[]} s: the years */
export function doneList(c) {
  const start = c.season - c.year, /** @type {Map<string, number[]>} */ all = new Map();
  /** @param {string} t @param {number} s */
  const add = (t, s) => { const k = t[0].toUpperCase() + t.slice(1), y = all.get(k) ?? []; if (!y.includes(s - start)) y.push(s - start); all.set(k, y); };
  for (const x of c.chased ?? []) add(x.t, x.s);
  for (const h of c.history) if (h.tier === 'pro' && !h.track && h.place === 1 && Object.hasOwn(MEETS, h.key)) add(`you won ${the(h.meet)}`, h.s);
  return [...all].map(([t, s]) => ({ t, s: s.sort((a, b) => a - b) })).sort((a, b) => Number(b.s.at(-1)) - Number(a.s.at(-1))).slice(0, 5);
}
