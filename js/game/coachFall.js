// The fall of a coach who has the distance runners and others too: a cross country season of their own (manager.js), kept in the
// team's save (tfCoach.js) as `xc`. It's made when the first one starts and used again every year; the runners are the team's.

import { RNG, clamp } from '../util.js';
import { MILES } from './training.js';
import * as D from './manager.js';
import * as C from './tfCoach.js';
import * as CO from './coaching.js';
import * as TM from './managerTrack.js';

/** @typedef {import('./manager.js').Dynasty} Dynasty @typedef {import('./manager.js').Member} Member */
/** @typedef {import('./tfCoach.js').TfTeam} TfTeam @typedef {import('./tfCoach.js').Kid} Kid */

/** Has this fall's cross country started? @param {TfTeam} h */
export const started = (h) => C.inXc(h) && h.xc?.season === h.season;
/** @param {TfTeam} h */
const runners = (h) => h.roster.filter((k) => k.g === 'dist');

/** Before the first meet: the season, with the runners as they are now. The same one again if it's under way. @param {TfTeam} h @returns {Dynasty} */
export function startFall(h) {
  if (h.xc && started(h)) { D.keepIn(h); return h.xc; }
  while (runners(h).length < 7) C.walkOn(h);
  const x = h.xc ?? team(h), rng = new RNG(h.seed + h.season * 7717), old = !!h.xc;
  h.xc = x; h.fallNews = [];
  D.keepIn(h);
  /** @type {Member[]} */
  const fresh = [];
  x.coach = h.coach; x.season = h.season; x.rep = h.rep; x.roster = runners(h).map((k) => {
    let a = x.roster.find((m) => m.id === k.id);
    if (!a) { a = D.freshAthlete(rng, x, k.yr, 0); fresh.push(a); }
    return Object.assign(a, { id: k.id, first: k.first, last: k.last, yr: k.yr, pot: k.pot, a: { ...k.a }, injury: 0, sore: null, sharp: 0, stale: 0, sharpRun: 0 });
  });
  if (old) nextLeague(x, rng);
  CO.ensureCoaching(x);
  if (!old) x.auto = true;
  TM.ensureTeam(x, D.teamOffset(x));
  D.startSeason(x);
  for (const a of fresh) CO.buildUp(x, a);
  D.saveDynasty(x);
  return x;
}
/** A cross country team at the coach's school, with no runners yet. @param {TfTeam} h @returns {Dynasty} */
function team(h) {
  const hs = h.tier === 'hs', prestige = hs ? 60 : (Number(/** @type {{ prestige?: number }} */ (h.team).prestige) || 70);
  const x = /** @type {Dynasty} */ (/** @type {unknown} */ ({ v: 1, within: true, seed: h.seed, tier: h.tier, sex: h.sex, region: h.region, team: { ...h.team, region: h.region, prestige }, coach: h.coach, build: 'contender', season: h.season, wi: 0, prestige,
    roster: [], lineup: [], packLeader: null, plan: { focus: 'base', miles: MILES[h.tier].def }, sched: [], results: {}, qual: {}, history: [], trophies: [], log: [], form: {}, strength: {}, lbase: {}, hist: [], phase: 'season', school: {}, allEv: 1 }));
  const rng = new RNG(h.seed + 31);
  for (const p of D.leaguePool(rng, x)) if (p.id !== h.team.id) { x.strength[p.id] = +p.s.toFixed(2); /** @type {Record<string, number>} */ (x.lbase)[p.id] = hs ? 0 : +(p.s * 0.7).toFixed(2); }
  D.ensureCareer(x);
  return x;
}
/** A year on, the other teams are nearer what they usually are (as in manager.js's off-season). @param {Dynasty} x @param {RNG} rng */
function nextLeague(x, rng) {
  for (const id of Object.keys(x.strength)) { const b = x.lbase?.[id] ?? 0; x.strength[id] = +(b + (x.strength[id] - 0.9 - b) * 0.65 + rng.normal(0, 1.8)).toFixed(2); }
}

/** The runners' ratings and health, back to the team. @param {TfTeam} h */
export function bringBack(h) {
  const x = h.xc;
  if (!x || !started(h)) return;
  h.roster = h.roster.filter((k) => k.g !== 'dist' || x.roster.some((a) => a.id === k.id)); // (someone may have quit)
  for (const k of runners(h)) {
    const a = x.roster.find((m) => m.id === k.id);
    if (a) Object.assign(k, { a: { ...a.a }, pot: a.pot, fitness: clamp(a.fitness, 0, 1.3), fatigue: Math.min(a.fatigue, 0.35), injury: a.injury, hurt: null });
  }
}
/** Cross country is over: what it brought, and on to the track. @param {TfTeam} h @returns {import('./tfCoach.js').Line[]} */
export function endFall(h) {
  const x = h.xc;
  if (!x || !started(h)) return [];
  const rev = D.seasonReview(x), s = h.season;
  bringBack(h);
  TM.closePart(x);
  while (h.wi < h.sched.length) { h.fallNews = [...(h.fallNews ?? []), ...C.train(h)]; C.nextWeek(h); }
  h.history.push(...rev.rows.map((r) => /** @type {import('./tfCoach.js').Result} */ (/** @type {unknown} */ ({ ...r, part: 'xc', own: null, rows: [] }))));
  h.trophies.push(...x.trophies.filter((t) => t.s === s && t.place === 1).map((t) => ({ s, label: String(t.label), place: 1, title: String(t.label), ...(t.indiv ? { indiv: true } : {}) })));
  h.honours = [...(h.honours ?? []), ...x.honours.filter((o) => o.s === s && o.part === 'xc')];
  h.hist.push({ s, team: h.team.name, goal: rev.goal.text, met: rev.met, rank: rev.rank });
  (x.hist ??= []).push({ s, rank: rev.rank, goal: rev.goal.text, met: rev.met, team: h.team.name, rows: rev.rows.map((r) => ({ meet: r.meet, place: r.teamPlace, of: r.of })) });
  h.rep = clamp(h.rep + (rev.met ? 3 : -2), 5, 100);
  x.prestige = D.prestigeAfter(x, rev.met, rev.rank);
  const lines = h.fallNews ?? [];
  delete h.fallNews;
  C.note(h, `Cross country: goal ${rev.met ? 'met' : 'missed'}.`, rev.met ? 'good' : '');
  C.startPart(h);
  return lines;
}
