// The other coaches (coach mode). Each of your rivals (managerTrack.js pickRivals) has one: a surname, a way of racing that the team keeps to
// in every race you meet in (sim/teamPlan.js, the same plans you have, good on some courses and bad on others), and at a college a way of
// recruiting. They go after runners on your list, and there is a record of who got whom. Who they are comes from the save's seed, so only
// the record is kept.

import { RNG, clamp, hashStr } from '../util.js';
import { coachName } from '../sim/naming.js';
import { fullName, ovr } from '../sim/athlete.js';
import { isLocal } from './programs.js';
import { rivalName } from './managerTrack.js';

/** @typedef {import('./manager.js').Dynasty} Team @typedef {import('./manager.js').Member} Member @typedef {{ t: string, k?: string }} Line */
/** @typedef {import('../sim/teamPlan.js').PlanKey} PlanKey */
/** got: recruits you both wanted who came to you; lost: who went to them; s, n: how many they've gone after this season; bet: what's riding on the next time you meet
 * @typedef {{ got: number, lost: number, s?: number, n?: number, bet?: boolean }} Book */
/** @typedef {{ id: string, name: string, team: string, race: PlanKey, way: string }} Coach */

/** How a team of theirs races, and what to do about it. @type {Record<string, { say: string, tip: string }>} */
export const RACES = {
  out: { say: 'Sends them out hard', tip: 'They come back on hills and in the heat. Let them go.' },
  pack: { say: 'Runs them in a pack', tip: 'A narrow course breaks it up. Get out ahead of it.' },
  sit: { say: 'Starts slow, passes people late', tip: 'Be well ahead by halfway.' },
  mark: { say: 'Puts a runner on each of yours', tip: 'Change what you do. They\'ll follow you into it.' },
  own: { say: 'Lets them race their own way', tip: 'Nothing to plan for.' },
};
/** How they recruit. pull: how much it takes off a runner's interest in you. pick: who they go after.
 * @type {Record<string, { say: string, pull: number, pick: (d: Team, p: Member) => boolean }>} */
export const WAYS = {
  phone: { say: 'Calls every night', pull: 0.05, pick: () => true },
  late: { say: 'Comes in late, for the ones you\'ve offered', pull: 0.07, pick: (_, p) => !!p.offered },
  near: { say: 'Wants everyone from around here', pull: 0.06, pick: (d, p) => isLocal(p.from ?? '', d.region) },
  clock: { say: 'Goes by the times and nothing else', pull: 0.05, pick: (d, p) => !p.hid && rankOf(d, p) < 0.4 },
  watch: { say: 'Goes to see them run', pull: 0.05, pick: (_, p) => p.pot - ovr(p.a) > 10 },
};
/** @param {Team} d @param {Member} p */
const rankOf = (d, p) => { const L = d.prospects ?? []; return L.filter((x) => ovr(x.a) > ovr(p.a)).length / Math.max(1, L.length); };

/** Who coaches a rival. @param {Team} d @param {string} id @returns {Coach} */
export function coachOf(d, id) {
  const rng = new RNG(hashStr(`${d.seed}:${id}:coach`)), i = Math.max(0, d.rivals.findIndex((r) => r.id === id));
  const name = coachName(rng, 'M', { region: d.region }).split(' ').slice(1).join(' '), R = Object.keys(RACES), W = Object.keys(WAYS), at = hashStr(`${d.seed}:${d.team.id}:styles`);
  return { id, name, team: rivalName(d, id), race: /** @type {PlanKey} */ (R[(at + i) % R.length]), way: W[(at + i * 2) % W.length] }; // (no two of yours alike)
}
/** @param {Team} d */
export const coaches = (d) => (d.within ? [] : (d.rivals ?? []).map((r) => coachOf(d, r.id)));
/** The record in recruiting. @param {Team} d @param {string} id @returns {Book} */
export function bookOf(d, id) { const B = (d.rc ??= {}); return (B[id] ??= { got: 0, lost: 0 }); }

// --- racing -----------------------------------------------------------------------------------------------------------
/** What makes each way of racing come out about even over a season's courses, for a team that always does it: good on some, bad on others. */
const EVEN = /** @type {Record<string, number>} */ ({ out: 0.002, pack: -0.004, sit: -0.0025, mark: -0.002 });
/** What their coaches have told them, for the race. @param {Team} d @param {Record<string, unknown>} teams the ones in it @returns {import('../sim/teamPlan.js').TeamPlan[] | undefined} */
export function plansFor(d, teams) {
  const L = coaches(d).filter((c) => c.race !== 'own' && c.id in teams).map((c) => ({ teamId: c.id, k: c.race, even: EVEN[c.race], ...(c.race === 'mark' ? { rival: d.team.id } : {}) }));
  return L.length ? L : undefined;
}
/** The ones you'll meet, with what they do. @param {Team} d @param {Record<string, unknown>} teams @returns {Line[]} */
export const facing = (d, teams) => coaches(d).filter((c) => c.id in teams).map((c) => ({ t: `${c.name}, ${c.team}. ${RACES[c.race].say}. ${RACES[c.race].tip}` }));
/** You've raced them. A bet is settled. @param {Team} d @param {string} id @param {boolean} won @param {Line[]} lines */
export function met(d, id, won, lines) {
  const b = d.rc?.[id];
  if (!b?.bet) return;
  delete b.bet;
  for (const a of d.roster) a.morale = clamp(a.morale + (won ? 0.03 : -0.015), 0.1, 1);
  lines.push({ t: won ? `${coachOf(d, id).name} wears your team's hat all week. That was the bet.` : `You wear ${coachOf(d, id).name}'s hat all week. That was the bet.`, k: won ? 'good' : 'bad' });
}

// --- recruiting ---------------------------------------------------------------------------------------------------------
/** how likely a week is to bring one of them, and how many each goes after in a year */
const CHANCE = 0.2, MOST = 2;
/** Who else wants a recruit: "Hale at Oregon". @param {Team} d @param {Member} p */
export function chaser(d, p) { const c = p.rv && d.rivals.some((r) => r.id === p.rv) ? coachOf(d, p.rv) : null; return c ? `${c.name} at ${c.team}` : ''; }
/** A recruit going elsewhere: to the coach who was after them, more often than not. @param {Team} d @param {Member} p @returns {string | null} */
export function taker(d, p) {
  if (!p.rv || !d.rivals.some((r) => r.id === p.rv) || hashStr(`${p.id}:taker`) % 100 >= 65) return null;
  bookOf(d, p.rv).lost++;
  return rivalName(d, p.rv);
}
/** One of the ones they wanted is yours. @param {Team} d @param {Member} p @returns {string} said after it */
export function beat(d, p) { if (!p.rv || !d.rivals.some((r) => r.id === p.rv)) return ''; bookOf(d, p.rv).got++; const c = coachOf(d, p.rv); return `, ahead of ${c.name} at ${c.team}`; }
/** A week of theirs: one of them may go after somebody on your list. @param {Team} d @returns {{ p: Member, c: Coach, line: Line } | null} */
export function week(d) {
  if (d.tier !== 'college' || d.within) return null;
  const rng = new RNG(hashStr(`${d.seed}:${d.season}:${d.part ?? 'xc'}:${d.wi}:rivals`));
  if (!rng.chance(CHANCE)) return null;
  const c = rng.pick(coaches(d));
  if (!c) return null;
  const b = bookOf(d, c.id), W = WAYS[c.way];
  if (b.s !== d.season) { b.s = d.season; b.n = 0; }
  if ((b.n ?? 0) >= MOST) return null;
  // (the ones you want: nobody fights over a runner you've never called)
  const P = (d.prospects ?? []).filter((p) => !p.committed && !p.gone && !p.rv && !p.tr && (p.offered || p.calls || p.visited || p.sct) && W.pick(d, p));
  if (!P.length) return null;
  const p = rng.pick(P);
  b.n = (b.n ?? 0) + 1; p.rv = c.id; p.interest = clamp((p.interest ?? 0) - W.pull, 0.02, 0.97);
  return { p, c, line: { t: `${c.name} at ${c.team} wants ${fullName(p)} too.`, k: 'bad' } };
}
