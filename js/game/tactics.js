// How a coach's team is to race it (js/sim/teamPlan.js runs it): the plan, each runner's own job and the one shout, kept from meet to
// meet until the coach changes them. What each is good for depends on the course, the day and who the runners are, and the page says so.

import { clamp } from '../util.js';
import { shortName, ovr } from '../sim/athlete.js';
import { courseFor, courseStats } from '../data/courses.js';
import { tight, hard, LIKES } from '../sim/teamPlan.js';
import { guess } from './seen.js';

/** @typedef {import('./manager.js').Dynasty} Dynasty @typedef {import('./manager.js').Member} Member @typedef {import('./manager.js').DMeet} DMeet */
/** @typedef {import('../sim/teamPlan.js').PlanKey} PlanKey @typedef {import('../sim/teamPlan.js').JobKey} JobKey @typedef {import('../sim/teamPlan.js').Job} Job @typedef {import('../sim/teamPlan.js').ShoutKey} ShoutKey */
/** @typedef {{ k: PlanKey, rival?: string | null, jobs: Record<string, Job>, shout: { k: ShoutKey, at: number } | null }} Tac at: how far into the race, 0 to 1 */
/** The race as its runners are entered. @typedef {{ teams: Record<string, { id: string, name: string }>, entrants: { teamId: string, ath: import('../sim/types.js').Athlete }[], distance: number }} Field */

/** @type {{ k: PlanKey, label: string, sub: string }[]} */
export const PLANS = [
  { k: 'own', label: 'Everyone runs their own race', sub: 'What each of them does best.' },
  { k: 'pack', label: 'Pack up, then race', sub: 'Together to a little past halfway. The fast ones wait, the slow ones hang on.' },
  { k: 'out', label: 'Get out hard', sub: 'Up front before it gets crowded. Tired later.' },
  { k: 'sit', label: 'Sit, then move', sub: 'Slow for the first half, passing people for the second.' },
  { k: 'mark', label: 'Go with one team', sub: 'Your first with their first, and so on down.' },
];
/** @type {{ k: JobKey, label: string }[]} */
export const JOBS = [{ k: 'plan', label: 'As the team' }, { k: 'own', label: 'Own race' }, { k: 'front', label: 'With the front five' }, { k: 'with', label: 'Run with' }, { k: 'mark', label: 'Mark' }, { k: 'pull', label: 'Pull the others' }, { k: 'late', label: 'Hold back at first' }];
/** @type {{ k: ShoutKey, label: string }[]} */
export const SHOUT_KINDS = [{ k: 'up', label: 'Move up' }, { k: 'calm', label: 'Calm down' }, { k: 'group', label: 'Get together' }, { k: 'go', label: 'Go now' }];
export const SHOUT_AT = [0.3, 0.45, 0.6, 0.75];

/** @template T @param {{ k: T }[]} L @param {unknown} k */
const has = (L, k) => L.some((x) => x.k === k);
/** The coach's tactics, sound whatever the save holds. @param {Dynasty} d @returns {Tac} */
export function tacOf(d) {
  const t = /** @type {Partial<Tac> | null | undefined} */ (d.tac);
  if (!t || typeof t !== 'object') return d.tac = { k: 'own', jobs: {}, shout: null };
  if (!has(PLANS, t.k)) t.k = 'own';
  if (!t.jobs || typeof t.jobs !== 'object') t.jobs = {};
  for (const id of Object.keys(t.jobs)) if (!has(JOBS, t.jobs[id]?.k) || !d.roster.some((a) => a.id === id)) delete t.jobs[id];
  if (!t.shout || !has(SHOUT_KINDS, t.shout.k)) t.shout = null; else t.shout.at = clamp(Number(t.shout.at) || 0.45, 0.2, 0.85);
  return /** @type {Tac} */ (t);
}
/** Is there anything in it? @param {Tac} t */
export const planned = (t) => t.k !== 'own' || !!t.shout || Object.keys(t.jobs).length > 0;

/** The other teams, the best first: what's known of them is their form. @param {Dynasty} d @param {Field} f @returns {{ id: string, name: string, lvl: number }[]} */
export function others(d, f) {
  /** @type {Map<string, number[]>} */
  const by = new Map();
  for (const e of f.entrants) if (e.teamId !== d.team.id) { const L = by.get(e.teamId) ?? []; L.push(ovr(e.ath.a)); by.set(e.teamId, L); }
  return [...by].filter(([, L]) => L.length >= 5).map(([id, L]) => ({ id, name: f.teams[id]?.name ?? '', lvl: L.sort((x, y) => y - x).slice(0, 5).reduce((s, x) => s + x, 0) / 5 })).sort((a, b) => b.lvl - a.lvl);
}
/** Your seven, as good as they look. @param {Dynasty} d */
const seven = (d) => /** @type {Member[]} */ (d.lineup.map((id) => d.roster.find((a) => a.id === id)).filter((a) => a && !a.injury));
/** @param {Dynasty} d */
const ourLevel = (d) => { const L = seven(d).map((a) => guess(d, a, ovr(a.a))).sort((x, y) => y - x).slice(0, 5); return L.reduce((s, x) => s + x, 0) / Math.max(1, L.length); };
/** The team they'd go with: the coach's pick if it's here, else the one just ahead of you. @param {Dynasty} d @param {Field} f */
export function rivalOf(d, f) {
  const L = others(d, f), t = tacOf(d), mine = ourLevel(d);
  return L.find((x) => x.id === t.rival) ?? [...L].reverse().find((x) => x.lvl > mine) ?? L[0] ?? null;
}
/** What goes to the race. @param {Dynasty} d @param {Field} f @returns {import('../sim/teamPlan.js').TeamPlan | null} */
export function planOf(d, f) {
  const t = tacOf(d);
  if (!planned(t)) return null;
  const marks = t.k === 'mark' || Object.values(t.jobs).some((j) => j.k === 'mark');
  return { teamId: d.team.id, k: t.k, rival: marks ? rivalOf(d, f)?.id ?? null : null, jobs: { ...t.jobs }, shout: t.shout ? { k: t.shout.k, at: Math.round(t.shout.at * f.distance) } : null };
}

/** The course and the day, short. @param {DMeet} meet @param {{ temp?: number, kind?: string } | null} [fc] */
export function dayOf(meet, fc) {
  const c = courseFor(meet.course), st = courseStats(c), T = fc?.temp ?? c.temp;
  const tough = 1 + 0.04 * clamp(st.perKm - 10, 0, 15) + 0.06 * clamp(T - 16, 0, 14);
  return { c, room: tight(c), hard: hard(tough), hilly: st.perKm > 14, hot: T > 20, mud: c.mud > 0.4 };
}
/** What each plan has going for it here: a line, and whether it's for or against. @param {Dynasty} d @param {DMeet} meet @param {Field} f @param {{ temp?: number } | null} [fc] @returns {Record<PlanKey, { t: string, k: '' | 'good' | 'bad' }>} */
export function reads(d, meet, f, fc) {
  const day = dayOf(meet, fc), L = seven(d), v = L.map((a) => guess(d, a, ovr(a.a))).sort((x, y) => y - x);
  const gap = (v[1] ?? 0) - (v[5] ?? v.at(-1) ?? 0), like = (/** @type {PlanKey} */ k) => L.reduce((s, a) => s + (LIKES[k]?.[a.pers] ?? 0), 0);
  const rival = rivalOf(d, f), far = rival ? rival.lvl - ourLevel(d) : 0;
  const who = (/** @type {PlanKey} */ k) => { const n = like(k); return n >= 2 ? ' Your runners like it.' : n <= -2 ? " Your runners don't like it." : ''; };
  /** @param {string} t @param {number} n @returns {{ t: string, k: '' | 'good' | 'bad' }} */
  const say = (t, n) => ({ t, k: n > 0 ? 'good' : n < 0 ? 'bad' : '' });
  return {
    own: say(like('own') > 2 ? 'You have a lot of free spirits.' : 'Nothing to get wrong.', 0),
    pack: say((day.room > 0.6 ? 'Not much room to run side by side here.' : gap > 11 ? 'Your second and sixth are far apart.' : 'Your second to sixth are close.') + who('pack'), (day.room > 0.6 ? -1 : gap > 11 ? -1 : 1) + Math.sign(Math.trunc(like('pack') / 2))),
    out: say((day.hard > 0.45 ? (day.hot && !day.hilly ? 'The heat gets whoever goes out hard.' : 'The hills get whoever goes out hard.') : day.room > 0.4 ? 'It gets narrow, and it\'s hard to pass later.' : 'Plenty of room to pass later.') + who('out'), (day.hard > 0.45 ? -1 : day.room > 0.4 ? 1 : -1) + Math.sign(Math.trunc(like('out') / 2))),
    sit: say((day.hard > 0.3 ? (day.hot ? 'Hot. A lot of them will come back to you.' : 'Big hills. A lot of them will come back to you.') : day.room > 0.4 ? 'Hard to pass anyone here.' : 'Easy course. Not many will come back to you.') + who('sit'), (day.hard > 0.3 ? 1 : -1) + Math.sign(Math.trunc(like('sit') / 2))),
    mark: say((!rival ? 'No full team to go with.' : far > 7 ? `${rival.name} is a lot better than you.` : far < -4 ? `${rival.name} is slower than you.` : `${rival.name} is about your level.`) + who('mark'), (rival && far <= 7 && far >= -4 ? 1 : -1) + Math.sign(Math.trunc(like('mark') / 2))),
  };
}
/** The assistant's pick: whatever has most going for it. @param {Dynasty} d @param {DMeet} meet @param {Field} f @param {{ temp?: number } | null} [fc] @returns {PlanKey} */
export function advised(d, meet, f, fc) {
  const R = reads(d, meet, f, fc), order = /** @type {PlanKey[]} */ (['pack', 'sit', 'out', 'mark']);
  const day = dayOf(meet, fc), w = { pack: 0.2 - day.room, sit: day.hard - day.room * 0.3, out: day.room - day.hard, mark: 0, own: 0 };
  return order.filter((k) => R[k].k === 'good').sort((a, b) => w[b] - w[a])[0] ?? 'own';
}

/** @param {Dynasty} d @param {PlanKey} k */
export function setPlanKey(d, k) { if (has(PLANS, k)) tacOf(d).k = k; }
/** @param {Dynasty} d @param {string} id @param {Job | null} job */
export function setJob(d, id, job) {
  const t = tacOf(d);
  if (!job || job.k === 'plan' || (job.k === 'own' && t.k === 'own')) delete t.jobs[id];
  else t.jobs[id] = job;
}
/** @param {Dynasty} d @param {Tac['shout']} s */
export function setShout(d, s) { tacOf(d).shout = s; }
/** A job in words. @param {Dynasty} d @param {Job | undefined} j @param {string} [rival] */
export function jobText(d, j, rival = 'their team') {
  if (!j || j.k === 'plan') return 'As the team';
  if (j.k === 'with') { const o = d.roster.find((a) => a.id === j.who); return o ? `Run with ${shortName(o)}` : 'Own race'; }
  if (j.k === 'mark') return `Mark ${rival}'s ${NTH[Number(j.who ?? 1) - 1] ?? 'first'}`;
  return JOBS.find((x) => x.k === j.k)?.label ?? '';
}
export const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];
/** @param {Tac} t @param {number} D */
export const shoutText = (t, D) => (t.shout ? `${SHOUT_KINDS.find((x) => x.k === t.shout?.k)?.label} at ${((t.shout.at * D) / 1000).toFixed(1)} km, if you're behind where you should be` : 'Nothing. They run what you told them.');
