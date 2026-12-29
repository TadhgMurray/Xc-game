// A coach's plan for a cross country race (game/tactics.js makes it, the race's config carries it): one plan for the team, a job for
// a runner who has their own, and one shout. It works through the race's own model: who they run with, how much of what they can hold
// they use early, and what company does for them. A race without one is as it always was.

import { RNG, clamp, hashStr, ordinal } from '../util.js';
import { shortName } from './athlete.js';

/** @typedef {import('./race.js').Race} Race @typedef {import('./types.js').Runner} Runner */
/** @typedef {'own' | 'pack' | 'out' | 'sit' | 'mark'} PlanKey */
/** @typedef {'plan' | 'own' | 'front' | 'with' | 'mark' | 'pull' | 'late'} JobKey plan: as the team; pull: set the pace for the others */
/** @typedef {'up' | 'calm' | 'group' | 'go'} ShoutKey */
/** who: a teammate's id (with), or which of the other team's runners, 1 to 7 (mark) @typedef {{ k: JobKey, who?: string | number }} Job */
/** @typedef {{ teamId: string, k: PlanKey, rival?: string | null, jobs?: Record<string, Job>, shout?: { k: ShoutKey, at: number, always?: boolean } | null, live?: boolean, even?: number }} TeamPlan at: m; even: added to how it suits them all, so another coach's plan comes out about even over a season (game/rivalCoach.js); live: a coach is there who may still shout */
/**
 * A runner's part in it. on: they do as told; f: how hard, against the even pace that would empty the tank at the line; fol: who they go
 * by; wait: they hold back for them too; to: until here, m; cap, low: the most and the least of an even pace it's worth; like: how it
 * suits them, near: what company (or open ground) adds, late: what they have saved for after, lift: both of them now (a part of critical speed); start: how fast off the line
 * @typedef {{ k: JobKey | PlanKey, on: boolean, f: number, fol: Runner | null, wait: boolean, to: number, cap: number, low: number, like: number, near: number, lift: number, late: number, start: number, heard: boolean, still: number }} Part
 */
/** @typedef {{ plan: TeamPlan, ours: Runner[], next: number, look: number, done: { k: ShoutKey, t: number, s: number, yes: string[], no: string[], from: number, to: number | null } | null, exp: number, rng: RNG, deaf: string[] }} PlanState */

/** how each plan and job suits a kind of runner: a part of critical speed for each 1 */
export const SUITS = 0.0035;
/** @type {Record<string, Partial<Record<string, number>>>} */
export const LIKES = {
  pack: { worrier: 1, steady: 1, leader: 1, free: -1, racer: -1 }, out: { racer: 1, free: 1, worrier: -1, steady: -1 }, sit: { steady: 1, grinder: 1, racer: -1 }, mark: { racer: 1, grinder: 1, worrier: -1, free: -1 },
  front: { racer: 1, leader: 1, worrier: -1 }, with: { worrier: 1, steady: 1, free: -1 }, late: { grinder: 1, steady: 1, racer: -1 }, pull: { leader: 1, grinder: 1, free: -1, racer: -1 }, own: { free: 1 },
};
/** who does as they're told @type {Partial<Record<string, number>>} */
const HEED = { leader: 0.1, steady: 0.08, worrier: 0.05, racer: -0.05, free: -0.22 };
/** How little room there is to pass, 0 to 1. @param {import('./types.js').Course} c */
export const tight = (c) => clamp((9.6 - c.s.reduce((t, x) => t + x[4], 0) / Math.max(1, c.s.length)) / 3, 0, 1);
/** How much the hills and the heat take out of whoever goes out hard, 0 to 1. @param {number} tough the race's (race.js toughness) */
export const hard = (tough) => clamp((tough - 1.05) / 0.6, 0, 1);
/** how long a shout lasts, s, and how far either way it carries, m */
const LASTS = 100, EARS = 120;

/** @param {Runner} r */
const told = (r) => /** @type {{ pers?: string, buy?: number }} */ (/** @type {unknown} */ (r.ath));
/** @param {Runner} r */
const persOf = (r) => told(r).pers ?? 'steady';
/** How likely a runner is to do as told. @param {{ pers?: string, buy?: number }} a */
export const heeds = (a) => clamp(0.62 + 0.42 * clamp(a.buy ?? 0.6, 0, 1) + (HEED[a.pers ?? 'steady'] ?? 0), 0.2, 0.98);

/** @param {JobKey | PlanKey} k @returns {Part} */
const part = (k) => ({ k, on: true, f: 1, fol: null, wait: false, to: 0, cap: 1.03, low: 0.97, like: 0, near: 0, lift: 0, late: 0, start: 1, heard: false, still: 0 });
/** By how good they are, best first. @param {Runner[]} L */
const byForm = (L) => [...L].sort((a, b) => b.ph.cs - a.ph.cs || a.idx - b.idx);
/** @param {Race} race @param {string | null | undefined} id */
const teamOf = (race, id) => byForm(race.runners.filter((r) => r.teamId === id));

/** Before the gun: everyone told what they're to do. @param {Race} race @param {TeamPlan} plan @returns {PlanState | null} */
export function setPlan(race, plan) {
  const ours = byForm(race.runners.filter((r) => r.teamId === plan.teamId)), jobs = plan.jobs ?? {};
  if (!ours.length || (plan.k === 'own' && !plan.shout && !plan.live && !Object.keys(jobs).length)) return null;
  const T = tight(race.course), H = hard(race.tough);
  const rng = new RNG(hashStr(`${race.seed}:${plan.teamId}:plan`)), D = race.D, them = teamOf(race, plan.rival);
  /** @type {PlanState} */
  const st = { plan, ours, next: 0, look: 0, done: null, exp: 0, rng, deaf: [] };
  // the pack: whoever has no job of their own, but not a front runner far better than the rest of them
  const free = ours.filter((r) => !jobs[r.ath.id] || jobs[r.ath.id].k === 'plan'), mid = free[Math.min(free.length - 1, 3)];
  for (const [i, r] of ours.entries()) {
    const job = jobs[r.ath.id], k = job && job.k !== 'plan' ? job.k : plan.k, p = part(k);
    r.job = p;
    if (k !== 'own' || job) p.like = (LIKES[k]?.[persOf(r)] ?? 0) * SUITS;
    p.like += plan.even ?? 0;
    if (k !== 'own' && !rng.chance(heeds(told(r)))) { p.on = false; p.like = 0; st.deaf.push(r.ath.id); continue; }
    switch (k) {
      case 'own': break;
      case 'pack':
        if (!mid || r.ph.cs > mid.ph.cs * 1.035) break; // (too good to wait for them)
        Object.assign(p, { fol: r === mid ? null : mid, wait: true, to: D * 0.55, cap: 1.035, low: 0.965, near: 0.0055 - 0.004 * T, f: r === mid ? 1.004 : 1 });
        break;
      case 'out': Object.assign(p, { f: 1.012, to: D * 0.4, start: 1.05, near: 0.008 + 0.019 * T - 0.009 * H }); break;
      case 'sit': case 'late': Object.assign(p, { f: 0.988, to: D * 0.55, start: 0.98, late: 0.001 + 0.012 * H - 0.004 * T }); r.judge *= 0.2; break;
      case 'mark': {
        const n = job?.k === 'mark' ? Number(job.who ?? 1) - 1 : i;
        p.fol = them[Math.min(n, them.length - 1)] ?? null; // (they don't wait if they get away)
        Object.assign(p, { to: D * 0.65, cap: 1.014, low: 0.978, near: 0.027 });
        break;
      }
      case 'front': Object.assign(p, { to: D * 0.7, cap: 1.035, near: 0.005, start: 1.04 }); break;
      case 'with': p.fol = ours.find((q) => q.ath.id === job?.who) ?? null; Object.assign(p, { to: D * 0.75, cap: 1.045, low: 0.965, wait: true, near: 0.006 }); break;
      case 'pull': Object.assign(p, { f: 0.99, to: D * 0.6 }); break;
    }
  }
  st.exp = expected(race, plan.teamId);
  return st;
}
/** Where the team would come if everyone ran to form. @param {Race} race @param {string} id */
function expected(race, id) {
  /** @type {Map<string, number[]>} */
  const by = new Map(), n = race.scoring.scorers;
  byForm(race.runners).forEach((r, i) => { const L = by.get(r.teamId) ?? []; L.push(i); by.set(r.teamId, L); });
  const sum = (/** @type {number[]} */ L) => (L.length < n ? Infinity : L.slice(0, n).reduce((s, x) => s + x, 0)), mine = sum(by.get(id) ?? []);
  return 1 + [...by.values()].filter((L) => sum(L) < mine).length;
}
/** Off the line. @param {Runner} r */
export const startK = (r) => (r.job?.on ? r.job.start : 1);
/** The pace their part asks for. @param {Race} race @param {Runner} r @param {number} tgt @param {number} sus the even pace that empties the tank at the line */
export function partPace(race, r, tgt, sus) {
  const p = /** @type {Part} */ (r.job);
  if (!p.on || r.s >= p.to || r.bonk) return tgt;
  let t = tgt * p.f;
  const o = p.fol;
  if (o && !o.done && !o.bonk) {
    const gap = o.s - r.s, there = o.v * race.track.cost(r.s, r.ph);
    if (gap > 0 && gap < 45) { const need = there * (gap > 2.5 ? 1.03 : 1); t = need < sus * p.cap ? Math.max(need, sus * p.low) : sus * p.cap; }
    else if (gap >= 45) t = Math.max(t, sus * (1 + (p.cap - 1) * 0.5));
    else if (p.wait && gap > -60) t = clamp(there * (gap < -4 ? 0.985 : 1), sus * p.low, t);
  }
  return t;
}
/** Twice a second: who has company, where the front is, and the shout. @param {Race} race @param {PlanState} [st] another team's, by its own coach (game/rivalCoach.js) */
export function planStep(race, st = /** @type {PlanState} */ (race.teamPlan)) {
  if (race.t < st.next) return;
  st.next = race.t + 0.5;
  const { ours } = st;
  for (const r of ours) {
    const p = r.job;
    if (!p || r.done) continue;
    let near = 0;
    if (p.on && r.s > 200) {
      if (p.k === 'pack' && r.s < p.to) { let n = 0; for (const q of ours) if (q !== r && !q.done && Math.abs(q.s - r.s) < 9) n++; near = n >= 2 ? p.near : n * p.near * 0.4; }
      else if (p.k === 'out') near = r.s < p.to ? p.near : 0;
      else if (p.k === 'front') { p.fol = race.order[Math.min(race.order.length - 1, 4)] ?? null; if (p.fol === r) p.fol = null; near = r.curPlace <= 8 && r.s < p.to ? p.near : 0; }
      else if (p.fol && r.s < p.to && Math.abs(p.fol.s - r.s) < (p.k === 'mark' ? 15 : 9)) near = p.near;
    }
    // whoever has a teammate setting the pace just ahead
    for (const q of ours) if (q !== r && q.job?.k === 'pull' && q.job.on && q.s < q.job.to && q.s - r.s > -2 && q.s - r.s < 14) near = Math.max(near, 0.008);
    p.lift = p.like + near + (p.late && r.s >= p.to && !r.bonk ? p.late : 0);
  }
  if (st.done) { if (st.done.to == null && race.t > st.done.t + LASTS) st.done.to = placeOf(race, st.plan.teamId); return; }
  const sh = st.plan.shout, mid = ours[Math.min(ours.length - 1, 2)];
  if (!sh || !mid || mid.s < sh.at || mid.s > sh.at + 1200 || race.t < st.look) return;
  st.look = race.t + 5; // (it's looked at for the next 1200 m, now and then)
  if ((sh.always || placeOf(race, st.plan.teamId) > st.exp)) shoutAll(race, sh.k);
}
/** @param {Race} race @param {string} id */
const placeOf = (race, id) => race.teamScores(true).find((t) => t.teamId === id)?.place ?? 0;
/** Who would hear it now: the ones near the team's third runner. @param {Race} race */
export function hears(race) {
  const st = race.teamPlan;
  if (!st || st.done) return [];
  const up = st.ours.filter((r) => !r.done).sort((a, b) => b.s - a.s), mid = up[Math.min(up.length - 1, 2)];
  return mid && mid.s > 400 && race.D - mid.s > 300 ? up.filter((r) => Math.abs(r.s - mid.s) < EARS && !r.bonk) : [];
}
export const SHOUTS_ALL = /** @type {Record<ShoutKey, { label: string, sub: string, say: string }>} */ ({
  up: { label: 'Move up', sub: 'Places now, tired later', say: 'Move up, all of you' }, calm: { label: 'Calm down', sub: 'Saves the ones who went out too fast', say: 'Easy, let it come' },
  group: { label: 'Get together', sub: 'They find each other. The first one waits', say: 'Find each other' }, go: { label: 'Go now', sub: 'Everything, whatever is left', say: 'Go, now' },
});
/** The one shout. @param {Race} race @param {ShoutKey} k */
export function shoutAll(race, k) {
  const st = race.teamPlan, who = hears(race);
  if (!st || !who.length) return false;
  /** @type {string[]} */ const yes = [], no = [];
  const mid = who[Math.min(who.length - 1, Math.floor(who.length / 2))];
  for (const r of who) {
    if (!st.rng.chance(heeds(told(r)))) { no.push(r.ath.id); continue; }
    yes.push(r.ath.id);
    const p = r.job, until = race.t + LASTS, f = r.w / r.ph.dprime;
    if (p) { p.heard = true; if (k !== 'group') p.to = 0; } // (the plan is off)
    if (k === 'up') { r.order = { type: 'push', until, k: f > 0.25 ? 1.028 : 1.01 }; r.lift = { k: 0.006, until }; }
    else if (k === 'calm') { r.order = { type: 'settle', until, k: 0.975 }; r.judge *= 0.45; r.lift = { k: 0.001, until }; }
    else if (k === 'go') { const home = race.D - r.s < 2600; r.order = { type: 'push', until: home ? 1e9 : until + 60, k: home ? (f > 0.3 ? 1.02 : 1.008) : 1.035 }; r.lift = { k: home ? 0.01 : 0.003, until: race.t + LASTS * 1.5 }; } // (a long drive for home: early, it's a hard surge and no more)
    else if (p) Object.assign(p, { k: 'pack', on: true, f: 1, fol: r === mid ? null : mid, wait: true, to: Math.min(race.D * 0.85, r.s + 1200), cap: 1.035, low: 0.965, near: 0.009 });
  }
  st.done = { k, t: race.t, s: mid.s, yes, no, from: placeOf(race, st.plan.teamId), to: null };
  race.log(`You shout: "${SHOUTS_ALL[k].say}." ${yes.length} of ${who.length} listen.`, 'player', mid);
  return true;
}
/** For the results. @param {Race} race @returns {{ t: string, k: string }[]} */
export function planLines(race) {
  const st = race.teamPlan;
  if (!st) return [];
  const name = (/** @type {string} */ id) => { const r = st.ours.find((x) => x.ath.id === id); return r ? shortName(r.ath) : ''; };
  /** @type {{ t: string, k: string }[]} */
  const out = [], x = st.done;
  if (st.deaf.length) out.push({ t: `${st.deaf.map(name).join(', ')} ran ${st.deaf.length > 1 ? 'their own races' : 'their own race'} instead of the plan.`, k: 'bad' });
  if (x) { const to = x.to ?? placeOf(race, st.plan.teamId); out.push({ t: `Your shout at ${(x.s / 1000).toFixed(1)} km, "${SHOUTS_ALL[x.k].label}": ${x.yes.length} of ${x.yes.length + x.no.length} did it. ${place(x.from)} then, ${place(to)} a little later.`, k: to < x.from ? 'good' : to > x.from ? 'bad' : '' }); }
  return out;
}
/** @param {number} n */
const place = (n) => (n ? `Team ${ordinal(n)}` : 'No team score');
