// Coach mode: you are a personal coach with a small group of athletes (one to start, up to
// four as your name grows). Each athlete is a career (js/game/career.js) run inside the
// coach's save: their own school, schedule, training, races, recruiting and seasons. You set
// their training week, choose their races and events, give them a race plan, watch and call
// out once or twice. They have minds of their own: trust in you, how well they stick to a
// plan, how easily they get hurt, how ambitious they are.

import { RNG, clamp, store, ordinal, fmtTime, stop, allAtOnce } from '../util.js';
import { ovr, fullName, shortName } from '../sim/athlete.js';
import { HS_TEAMS } from '../data/names.js';
import { hsRegion } from './regions.js';
import { eventName } from '../data/courses.js';
import * as K from './career.js';
import * as T from './track.js';
import * as W from './workouts.js';
import { programById, prestigeOf, isLocal, scholLabel } from './programs.js';
import { lookup } from './f2types.js';

/**
 * @typedef {import('./f2types.js').Career} Career
 * @typedef {import('./f2types.js').Meet} Meet
 * @typedef {import('./f2types.js').Runner} Runner
 * @typedef {K.Line} Line
 * @typedef {{ y: number, s: number, meet: string, place: number, of: number, exp: number, plan: string | null,
 *   followed: boolean }} RaceLog
 * @typedef {{ id: string, c: Career, trust: number, follow: number, fragile: number, ambition: number, since: number,
 *   races: RaceLog[], fresh?: boolean, lastPlan?: string }} Member an athlete you coach (lastPlan: the race screen's)
 * @typedef {{ sex: 'M' | 'F', region: string, school: string[], archetype: K.Archetype, talent: K.Talent, seed: number }} Seed
 * @typedef {{ id: string, o: Seed, first: string, last: string, sex: 'M' | 'F', school: string, colors: string[],
 *   archetype: K.Archetype, talent: K.Talent, a: K.Attrs, pot: number, tactic: K.Tactic, look: unknown,
 *   follow: number, fragile: number, ambition: number, trust: number }} Prospect
 * @typedef {{ id: string, key: string, wi: number, ev: number | string | null, done: boolean }} Job a race to run
 * @typedef {import('./careerWeek.js').WeekReport} WeekReport
 * @typedef {{ name: string, week: number, gains: WeekReport['gains'], src: WeekReport['src'], workouts: {
 *   day: string | undefined, line: string, feel: string, tone: string }[], lines: Line[], events: string[],
 *   body: WeekReport['body'], news?: string[], over?: boolean }} Report a week's report on one athlete (saved)
 * @typedef {{ id: string, kind: 'college' | 'portal' | 'pro', done?: boolean, lines?: Line[] }} Decision
 * @typedef {{ name: string, team: string, years: number, why: string, trophies: number, best: string | null }} Alum
 * @typedef {{ v: 1, seed: number, name: string, region: string, year: number, rep: number, weeks: number,
 *   squad: Member[], prospects: Prospect[], alumni: Alum[],
 *   log: { y: number, w: number, text: string, kind: string }[],
 *   phase: 'yearend' | null, pending: { reports: Record<string, Report>, jobs: Job[] } | null,
 *   yearEnd: { year: number, lines: Line[], decisions: Decision[] } | null, nextId: number, repYear: number }} Coach
 * @typedef {keyof typeof PLANS} PlanKey
 * @typedef {{ type: string, t: number, place: number, bonks: number, ok: boolean }} Call
 * @typedef {{ id: string, plan: { k: PlanKey, who: string | null, whoName: string | null }, followed: boolean,
 *   calls: number, log: Call[], exp: number | null, name: string }} RaceCoach
 * @typedef {import('./f2types.js').Race & { coachJob: Job, coach?: RaceCoach }} CoachRace
 */

/** @type {Record<string, string[][] | undefined>} */
const SCHOOLS = HS_TEAMS;

const KEY = 'harrier.coach';
/** @returns {Coach | null} */
export const loadCoach = () => { const g = store.get(KEY); return g ? migrateCoach(g) : null; };
/** @param {Coach} g */
export const saveCoach = (g) => store.set(KEY, { ...g, squad: g.squad.map((e) => ({ ...e, c: K.packCareer(e.c) })) }); // (careers packed: career.js)
export const deleteCoach = () => store.del(KEY);

export const MAX_ATHLETES = 4;
export const START_REP = 10;
// reputation it takes to look after 2, 3 and 4 athletes
export const REP_STEPS = [14, 30, 50];
/** @param {{ rep: number }} g */
export const capacity = (g) => 1 + REP_STEPS.filter((x) => g.rep >= x).length;
export const CALLS = 2; // calls a coach gets from the side of the course in one race

// --- race plans ----------------------------------------------------------------------------
/** @type {Record<'even' | 'pack' | 'front' | 'kick' | 'follow', { label: string, tip: string, tactic: K.Tactic }>} */
export const PLANS = {
  even: { label: 'Even pace', tip: 'Your own pace from the gun', tactic: 'even' },
  pack: { label: 'Run with the pack', tip: 'Cover moves, race late', tactic: 'pack' },
  front: { label: 'Front-run', tip: 'Lead and make it hard', tactic: 'front' },
  kick: { label: 'Sit and kick', tip: 'Save it for the last 400 m', tactic: 'kick' },
  follow: { label: 'Follow a runner', tip: 'Shadow one rival', tactic: 'pack' },
};

// --- personalities ------------------------------------------------------------------------
/** @param {{ follow: number, fragile: number, ambition: number }} e */
export function traitWords(e) {
  return {
    follow: ['Headstrong', 'Has own ideas', 'Sticks to the plan'][+(e.follow >= 0.42) + +(e.follow >= 0.7)],
    body: ['Durable', 'Normal durability', 'Gets hurt easily'][+(e.fragile > 0.9) + +(e.fragile >= 1.15)],
    ambition: ['Easy-going', 'Steady', 'Ambitious'][+(e.ambition > 0.33) + +(e.ambition >= 0.66)],
  };
}
const TRUST = ['Thinking of leaving', 'Doubts you', 'Unsure of you', 'Trusts you', 'Believes in you'];
/** @param {number} t */
export const trustWord = (t) => TRUST[[25, 40, 60, 80].filter((x) => t >= x).length];

// --- a new coach and prospects ------------------------------------------------------------
/** @param {{ name?: string, region?: string, seed?: number }} [o] */
export function newCoach({ name = 'Coach', region = 'Northeast', seed = (Math.random() * 1e9) | 0 } = {}) {
  /** @type {Coach} */
  const g = { v: 1, seed, name, region: SCHOOLS[region] ? region : 'Northeast', year: 1, rep: START_REP,
    weeks: 0, squad: [],
    prospects: [], alumni: [], log: [], phase: null, pending: null, yearEnd: null, nextId: 1, repYear: START_REP };
  g.prospects = makeProspects(g, 3);
  note(g, `Coaching in the ${g.region}.`, 'good');
  return g;
}

/**
 * Bring a save up to date. Never throws on odd data.
 * @param {unknown} g0
 * @returns {Coach | null}
 */
export function migrateCoach(g0) {
  if (!g0 || typeof g0 !== 'object') return null;
  const g = /** @type {Coach} */ (g0);
  try {
    migrateFields(g, /** @type {Partial<Coach>} */ (g0));
    g.squad = /** @type {unknown[]} */ (g.squad).filter(hasCareer);
    for (const e of g.squad) migrateMember(g, e);
    /** @type {{ jobs?: unknown, reports?: unknown } | null} */
    const pend = g.pending;
    if (pend && (!Array.isArray(pend.jobs) || !pend.reports)) g.pending = null;
    if (g.phase !== 'yearend') { g.phase = null; g.yearEnd = null; }
  } catch (err) { console.error('coach migration', err); }
  return g;
}
/** @param {unknown} e @returns {e is Member} */
const hasCareer = (e) => !!(/** @type {{ c?: { ath?: unknown } } | null} */ (e))?.c?.ath;
/** @param {Coach} g @param {Partial<Coach>} raw the same save, read as possibly incomplete */
function migrateFields(g, raw) {
  g.v = 1;
  g.seed = raw.seed ?? 1;
  g.region = hsRegion(g.region) ?? 'Northeast'; // (an old West: California)
  g.year = g.year || 1; g.rep = clamp(+g.rep || START_REP, 0, 100); g.weeks = g.weeks || 0;
  g.repYear = raw.repYear ?? g.rep;
  for (const k of /** @type {const} */ (['squad', 'prospects', 'alumni', 'log'])) if (!Array.isArray(raw[k])) g[k] = [];
  g.nextId = g.nextId || 1 + g.squad.length + g.alumni.length;
}
/** @param {Coach} g @param {Member} e */
function migrateMember(g, e) {
  const m = /** @type {Partial<Member>} */ (e);
  e.c = K.migrateCareer(e.c) ?? e.c;
  e.c.coached = true;
  e.trust = clamp(m.trust ?? 55, 0, 100);
  e.follow = clamp(m.follow ?? 0.6, 0, 1);
  e.fragile = clamp(m.fragile ?? 1, 0.7, 1.4);
  e.ambition = clamp(m.ambition ?? 0.5, 0, 1);
  e.c.fragile = e.fragile;
  if (!Array.isArray(m.races)) e.races = [];
  if (!e.id) e.id = 'k' + g.nextId++;
}

/** @param {Coach} g @param {string} text */
export function note(g, text, kind = '') {
  g.log.unshift({ y: g.year, w: g.weeks, text, kind });
  g.log = g.log.slice(0, 60);
}

// talents of the three prospects, by reputation (from 18, 34 and 52)
/** @type {K.Talent[][]} */
const TALENTS = [['walkon', 'walkon', 'prospect'], ['walkon', 'prospect', 'prospect'],
  ['prospect', 'prospect', 'phenom'],
  ['prospect', 'phenom', 'phenom']];
/** @type {K.Archetype[]} */
const ARCH = ['balanced', 'grinder', 'climber', 'kicker', 'mudder'];

/**
 * Young runners who want you as their coach: incoming high school freshmen from your region.
 * Better ones come as your reputation grows. Each is generated from a seed, so the runner you
 * sign is the runner you saw.
 * @param {Coach} g
 * @returns {Prospect[]}
 */
export function makeProspects(g, n = 3) {
  const rng = new RNG(g.seed + g.year * 7717 + g.nextId * 131);
  const taken = new Set(g.squad.map((e) => e.c.team.name));
  const all = SCHOOLS[g.region] ?? [];
  const schools = all.filter((t) => !taken.has(t[0]));
  const talents = TALENTS[[18, 34, 52].filter((x) => g.rep >= x).length];
  /** @type {Prospect[]} */
  const out = [];
  for (let i = 0; i < n; i++) {
    const sex = rng.chance(0.5) ? 'M' : 'F';
    /** @type {string[]} */
    const school = schools.length ? schools.splice(rng.int(0, schools.length - 1), 1)[0] : rng.pick(all);
    /** @type {Seed} */
    const o = { sex, region: g.region, school, archetype: rng.pick(ARCH), talent: talents[i % talents.length],
      seed: (rng.next() * 1e9) | 0 };
    const a = K.newCareer({ ...o, coached: true }).ath;
    out.push({
      id: 'p' + g.year + '.' + g.nextId + '.' + i, o, first: a.first, last: a.last, sex, school: school[0],
      colors: [school[2], school[3]], archetype: o.archetype, talent: o.talent, a: { ...a.a }, pot: a.pot,
        tactic: a.tactic,
      look: a.look, follow: +rng.range(0.25, 0.95).toFixed(2), fragile: +rng.range(0.82, 1.3).toFixed(2),
      ambition: +rng.range(0.1, 0.95).toFixed(2), trust: Math.round(rng.range(45, 62)),
    });
  }
  return out;
}
/** A prospect's 5K on a flat track, about. @param {Prospect} p @returns {number} */
export const prospectFlat5k = (p) => K.flat5k({ a: p.a, sex: p.sex });

/** @param {Coach} g @param {string} pid */
export function signProspect(g, pid) {
  if (g.squad.length >= capacity(g)) return null;
  const p = g.prospects.find((x) => x.id === pid);
  if (!p) return null;
  const c = K.newCareer({ ...p.o, coached: true });
  c.fragile = p.fragile;
  /** @type {Member} */
  const e = { id: 'k' + g.nextId++, c, trust: p.trust, follow: p.follow, fragile: p.fragile, ambition: p.ambition,
    since: g.year, races: [] };
  // someone who joins mid-year waits for the next season to start
  if (g.squad.some((x) => stage(x.c) !== 'season' || x.c.wi > 0)) { c.coachRest = c.season; e.fresh = true; }
  g.squad.push(e);
  g.prospects = g.prospects.filter((x) => x !== p);
  note(g, `${fullName(c.ath)} of ${c.team.name} signs on.${c.coachRest ? ' Starts next season.' : ''}`, 'good');
  return e;
}

// --- where each athlete is in their year --------------------------------------------------
/**
 * 'season' (racing and training), 'winter' (cross country over: indoors, track or rest),
 * 'spring' (indoors over: outdoors or rest), 'done' (waiting for the year to end).
 * @param {Career} c
 */
export function stage(c) {
  if (c.phase || c.coachRest === c.season) return 'done';
  if (c.wi < c.sched.length) return 'season';
  if (c.part !== 'track') return 'winter';
  return T.isIndoorSeason(c) ? 'spring' : 'done';
}
/** @param {Coach} g @param {string} id */
export const byId = (g, id) => g.squad.find((e) => e.id === id) ?? null;
/** @param {Coach} g */
export const active = (g) => g.squad.filter((e) => stage(e.c) === 'season');
/** @param {Coach} g */
export const yearOver = (g) => g.squad.length > 0 && g.squad.every((e) => stage(e.c) === 'done');

// Winter and spring choices: the indoor season, the outdoor season, or rest until next year.
/** @param {Coach} g @param {string} id @param {unknown[] | null} [events] @returns {boolean} */
export function startIndoor(g, id, events) {
  const e = byId(g, id);
  return !!e && T.canStartIndoor(e.c) && T.startIndoor(e.c, events);
}
/** @param {Coach} g @param {string} id @param {unknown[] | null} [events] @returns {boolean} */
export function startTrack(g, id, events) {
  const e = byId(g, id);
  return !!e && T.canStartTrack(e.c) && T.startTrack(e.c, events);
}
/** @param {Coach} g @param {string} id */
export function restYear(g, id) {
  const e = byId(g, id); if (!e) return false;
  e.c.coachRest = e.c.season;
  note(g, `${fullName(e.c.ath)} is done for the year.`);
  return true;
}

/** Skip (or enter again) a meet on an athlete's schedule. @param {Coach} g @param {string} id @param {number} wi */
export function setSkip(g, id, wi, skip = true) {
  const e = byId(g, id); if (!e) return false;
  const ev = lookup(e.c.sched, wi);
  if (ev?.type !== 'meet' || wi < e.c.wi) return false;
  const k = K.skipKey(e.c, ev);
  e.c.skip ??= {};
  if (skip) e.c.skip[k] = true; else delete e.c.skip[k];
  return true;
}
/** @param {Career} c @param {{ meet: Meet }} ev */
export const isSkipped = (c, ev) => !!c.skip?.[K.skipKey(c, ev)];

// --- trust --------------------------------------------------------------------------------
/** @param {Member} e @param {number} d @param {string} why @param {Line[] | null} out */
function trustBy(e, d, why, out) {
  const before = e.trust;
  e.trust = clamp(e.trust + (d > 0 ? d * (1 - e.trust / 115) : d), 0, 100); // the last of it is hard to win
  const got = e.trust - before;
  if (Math.abs(got) >= 0.5 && why) {
    out?.push({ t: `${shortName(e.c.ath)}: ${why} Trust ${got > 0 ? '+' : '−'}${Math.abs(got).toFixed(0)}.`,
      k: got > 0 ? 'good' : 'bad' });
  }
  return got;
}
// How likely an athlete is to stick to the race plan, and to answer a call.
/** @param {{ follow: number, trust: number }} e */
export const planChance = (e) => clamp(0.22 + 0.42 * e.follow + 0.4 * (e.trust / 100), 0.15, 0.97);
/** @param {{ trust: number }} e */
export const callChance = (e) => clamp(0.35 + 0.6 * (e.trust / 100), 0.3, 0.97);
/** Whether they take your advice over their own pick. @param {Member} e @param {number} seed */
const listensTo = (e, seed, hi = 0.95, k = 0.85) => new RNG(seed).chance(clamp(0.1 + k * (e.trust / 100), 0.1, hi));

// --- reputation ---------------------------------------------------------------------------
/** @type {Record<string, number | undefined>} */
const CHAMP_W = { Conference: 1.2, League: 1.2, Sectional: 1.4, State: 2.4, Regional: 2.6, National: 4,
  NCAA: 4, World: 5,
  'Diamond League': 4 };
/** @type {Record<string, number | undefined>} */
const TIER_W = { hs: 1, college: 1.6, pro: 2.2 };
/** @param {Coach} g @param {number} d */
function repBy(g, d) {
  const before = g.rep;
  // the bigger your name, the more it takes to grow it
  g.rep = clamp(g.rep + (d > 0 ? d * (1 - g.rep / 100) ** 1.5 : d), 0, 100);
  return g.rep - before;
}
/**
 * What a result is worth to your name.
 * @param {{ tier: string }} c @param {Meet} meet @param {number} place @param {number} of @param {number} exp
 */
export function raceRep(c, meet, place, of, exp) {
  const w = (meet.champ || meet.big ? CHAMP_W[meet.champ ?? ''] ?? 1.6 : 0.7) * (TIER_W[c.tier] ?? 1);
  const pts = [[1, 3], [3, 2], [8, 1.1], [Math.max(10, of * 0.2), 0.45]].find(([n]) => place <= n)?.[1] ?? 0;
  const beat = exp - place >= Math.max(2, exp * 0.15) ? 0.6 : 0;
  return +(w * (pts + beat) * 0.5).toFixed(2);
}

// --- the week -----------------------------------------------------------------------------
/**
 * Train everyone for the week and line up the races. Returns g.pending: a report per athlete
 * and the race jobs, which the UI watches or simulates one by one (finishJob), then endWeek.
 * @param {Coach} g
 */
export const startWeek = (g) => allAtOnce(startWeekSteps(g));
/** The same a step at a time (a team racing without its athlete is run here: ui/runOut.js), telling whose of the n
 * it is at and the race. @param {Coach} g @returns {Generator<{ i: number, n: number, race: import('./f2types.js').Race }, NonNullable<Coach['pending']>>} */
export function* startWeekSteps(g) {
  if (g.pending) return g.pending;
  /** @type {Record<string, Report>} */
  const reports = {};
  /** @type {Job[]} */
  const jobs = [];
  const all = active(g);
  for (const e of all) {
    const c = e.c, ev = K.weekNow(c), r = (reports[e.id] = trainWeek(e));
    if (ev.type === 'meet' && !K.meetSkipped(c, ev)) {
      const race = meetWeek(e, ev.meet, r.lines, jobs);
      if (!race) continue;
      for (const s = race.endSteps(0.6), at = { i: all.indexOf(e), n: all.length, race }; !s.next().done;) yield at;
      r.lines.push(...K.recordMeet(c, race, ev.meet).lines.map((t) => ({ t: themify(c, t) })));
    }
  }
  g.pending = { reports, jobs };
  return g.pending;
}
/** A week's training, and how it sat with them. @param {Member} e @returns {Report} */
function trainWeek(e) {
  const c = e.c, a = c.ath, ev = K.weekNow(c);
  const fat0 = a.fatigue, wasInj = a.injury > 0;
  const rep = K.advanceWeek(c);
  const wo = rep.workouts ?? [];
  /** @type {Line[]} */
  const lines = [];
  if (rep.injured && !wasInj) trustBy(e, -6 - (a.fatigue > 1 ? 3 : 0), 'got hurt on your training.', lines);
  else if (a.fatigue > 1.12) trustBy(e, -3.5, 'says their legs are dead.', lines);
  else if (a.fatigue > 0.98 && a.fatigue > fat0) trustBy(e, -1.5, 'is getting tired.', lines);
  else if (!a.injury && e.trust < 70 && wo.some((w) => w.tone === 'good')) trustBy(e, 0.6, 'nailed a session.', lines);
  a.morale = clamp(a.morale + (e.trust - 50) * 0.0004, 0, 1);
  return { name: fullName(a), week: ev.week, gains: rep.gains, src: rep.src, lines, events: rep.events,
    body: rep.body,
    workouts: wo.map((w) => ({ day: w.day, line: W.workoutLine(w), feel: w.feel, tone: w.tone })) };
}
/** Line up the races at this week's meet. @param {Member} e @param {Meet} meet @param {Line[]} lines
 * @param {Job[]} jobs the race to be run for them here, if there is one */
function meetWeek(e, meet, lines, jobs) {
  const c = e.c;
  /** @param {{ lines: string[] }} out */
  const tell = (out) => lines.push(...out.lines.map((t) => ({ t: themify(c, t) })));
  if (meet.track) {
    const evs = T.beginMeet(c, meet).events;
    for (const x of evs) jobs.push({ id: e.id, key: meet.key, wi: c.wi, ev: x, done: false });
    if (!evs.length) tell(T.finishTrackMeet(c, meet));
  } else if (K.squadFor(c, meet).runs) jobs.push({ id: e.id, key: meet.key, wi: c.wi, ev: null, done: false });
  else { // not racing: the team races without them
    return K.buildMeet(c, meet);
  }
  return null;
}
/** @type {[RegExp, string][]} */
const THEM = [[/\bYou(?:'re| are)\b/g, '$N is'], [/\byou(?:'re| are)\b/g, 'they are'], [/\bYou were\b/g, '$N was'],
  [/\byou were\b/g, 'they were'], [/\bYou(?:'ve| have)\b/g, '$N has'], [/\byou(?:'ve| have)\b/g, 'they have'],
  [/\bYou\b/g, '$N'], [/\byou\b/g, 'them'], [/\bYour\b/g, 'Their'], [/\byour\b/g, 'their']];
/**
 * The career's lines are written to the athlete ("You beat your rival"): the coach reads them about the athlete.
 * @param {Career} c @param {string} t
 */
export function themify(c, t) {
  const n = shortName(c.ath);
  return THEM.reduce((s, [re, to]) => s.replace(re, () => to.replace('$N', n)), t);
}
/** @param {Coach} g */
export const nextJob = (g) => g.pending?.jobs.find((j) => !j.done) ?? null;
/** @param {Coach} g @param {Job} job */
export const jobAthlete = (g, job) => {
  const e = byId(g, job.id);
  if (!e) throw new Error(`job for ${job.id}, who is not on the team`); // a job is always one of the squad's
  return e;
};
/** A job's athlete and meet. @param {Coach} g @param {Job} job */
function jobOf(g, job) {
  const e = jobAthlete(g, job), c = e.c;
  return { e, c, meet: K.meetNow(c) };
}

/** Build the race for a job (the athlete's next event at a track meet). @param {Coach} g @param {Job} job */
export function buildJob(g, job) {
  const { c, meet } = jobOf(g, job);
  const race = meet.track ? K.applyRaceHurt(c, T.buildTrackRace(c, meet, job.ev)) : K.buildMeet(c, meet);
  /** @type {CoachRace} */
  const out = Object.assign(race, { coachJob: job });
  return out;
}

/** @param {import('./f2types.js').Race} race @param {import('../sim/types.js').Athlete} a @returns {number} */
const rateOf = (race, a) => (race.course.track ? T.trackRating(a.a) : ovr(a.a));
/**
 * The field as the coach sees it before the gun: the ones to watch, and where your athlete
 * should finish on paper.
 * @param {import('./f2types.js').Race} race
 */
export function fieldPreview(race) {
  const me = race.runners.find((r) => r.ath.id === 'me');
  if (!me) return null;
  const mine = rateOf(race, me.ath);
  const others = race.runners.filter((r) => r !== me).sort((x, y) => rateOf(race, y.ath) - rateOf(race, x.ath));
  const exp = 1 + others.filter((r) => rateOf(race, r.ath) > mine).length;
  return { exp, of: race.runners.length, watch: others.slice(0, 5).map((r) =>
    ({ id: r.ath.id, name: fullName(r.ath), team: r.team?.name ?? '', tactic: r.tactic,
      rating: Math.round(rateOf(race, r.ath)) })) };
}

/** @type {Record<string, string | undefined>} */
const RUNS = { front: 'from the front', pack: 'with the pack', even: 'even', kick: 'for a kick' };
/**
 * The race plan. The athlete is driven by the race engine with the plan's tactic (or their
 * own, if they don't stick to it); you can't steer, only call.
 * @param {Coach} g @param {CoachRace} race @param {{ k: string, who?: string | null }} [plan]
 */
export function prepRace(g, race, plan = { k: 'pack' }) {
  const job = race.coachJob, { e, c } = jobOf(g, job);
  const R = race.runners.find((r) => r.ath.id === 'me' || r.relay?.legs?.some((L) => L.ath.id === 'me'));
  const pv = fieldPreview(race);
  if (!R) return null;
  R.isPlayer = false; R.ctrl = null; race.playerIds.delete('me');
  const k = /** @type {PlanKey} */ (Object.hasOwn(PLANS, plan.k) ? plan.k : 'pack');
  // a relay's key used to be added to the seed, giving a NaN seed that the generator reads as 0
  const rng = new RNG(typeof job.ev === 'string' ? 0 : c.seed + c.season * 977 + c.wi * 13 + (job.ev ?? 0));
  const followed = rng.chance(planChance(e));
  const target = k === 'follow' ? race.runners.find((r) => r.ath.id === plan.who) : null;
  if (followed) {
    R.tactic = PLANS[k].tactic;
    R.packLeader = target ? target.ath.id : null;
  } else R.tactic = c.ath.tactic; // their own way
  race.coach = { id: e.id, plan: { k, who: target ? target.ath.id : null,
    whoName: target ? fullName(target.ath) : null },
    followed, calls: CALLS, log: [], exp: pv?.exp ?? null, name: shortName(c.ath) };
  const runs = RUNS[R.tactic] ?? 'their own race';
  if (!followed) race.log(`${shortName(c.ath)} ignores the plan and runs ${runs}.`, 'info');
  return race.coach;
}

/**
 * A call from the side: 'push' or 'settle'. They answer it if they trust you enough.
 * @param {Coach} g @param {CoachRace} race @param {'push' | 'settle'} type
 */
export function callOrder(g, race, type) {
  const rc = race.coach; if (!rc || rc.calls <= 0) return { ok: false, text: 'No calls left.' };
  const e = byId(g, rc.id), R = race.runners.find((r) => r.ath.id === 'me');
  if (!e || !R || R.done) return { ok: false, text: '' };
  rc.calls--;
  const ok = new RNG(e.c.seed + Math.round(race.t * 10) + rc.calls * 31).chance(callChance(e));
  rc.log.push({ type, t: race.t, place: R.curPlace, bonks: R.bonks ?? 0, ok });
  if (ok) R.order = { type, until: race.t + 75 };
  const text = ok ? `${rc.name} hears you: ${type === 'push' ? 'pushing on now' : 'easing off, saving it'}.`
    : `${rc.name} doesn't respond.`;
  race.log(text, 'info');
  return { ok, text };
}

/**
 * After the race: record it in the athlete's career, then what it meant for trust and your name.
 * @param {Coach} g @param {CoachRace} race
 */
export function finishJob(g, race) {
  const job = race.coachJob, { e, c, meet } = jobOf(g, job);
  const rep = /** @type {Report} */ (g.pending?.reports[e.id]);
  const ev = job.ev ?? race.ev ?? race.D;
  /** @type {{ lines: string[] }} */
  const out = meet.track ? T.recordTrackRace(c, race, meet, ev) : K.recordMeet(c, race, meet);
  if (meet.track && T.nextEvent(c, meet) == null) out.lines.push(...T.finishTrackMeet(c, meet).lines);
  /** @type {Line[]} */
  const lines = [];
  const R = race.runners.find((r) => r.ath.id === 'me');
  const what = meet.track ? `${meet.name}, ${eventName(ev)}` : meet.name;
  // a relay leg: the team's result, no plan to judge
  if (!race.relay) {
    if (R?.time) judgeRace(g, e, race, { R, time: R.time, meet, what }, lines);
    else lines.push({ t: `${what}: ${shortName(c.ath)} did not race.` });
  }
  for (const t of out.lines) if (race.relay || !/^(Race-day form|Rating )/.test(t)) lines.push({ t: themify(c, t) });
  rep.lines.push(...lines);
  job.done = true;
  return lines;
}
/**
 * How the race went against the plan, the calls and the field, for trust and your name.
 * @param {Coach} g @param {Member} e @param {CoachRace} race
 * @param {{ R: Runner, time: number, meet: Meet, what: string }} o @param {Line[]} lines
 */
function judgeRace(g, e, race, { R, time, meet, what }, lines) {
  const c = e.c, rc = race.coach ?? { plan: null, followed: true, log: [], exp: fieldPreview(race)?.exp ?? null };
  const of = race.runners.length, exp = rc.exp ?? R.place;
  const t = `${ordinal(R.place)} of ${of} in ${fmtTime(time, meet.track ? 2 : 1)} (expected about ${ordinal(exp)})`;
  lines.push({ t: `${what}: ${t}.`,
    k: R.place <= 3 ? 'good' : '' });
  const margin = Math.max(2, Math.round(exp * 0.15));
  let res = 'met';
  if (exp - R.place >= margin) res = 'beat';
  else if (R.place - exp >= margin) res = 'miss';
  const big = !!meet.champ || !!meet.big;
  if (rc.plan) judgePlan(e, PLANS[rc.plan.k].label.toLowerCase(), rc.followed, { res, big }, lines);
  judgeCalls(e, rc.log, R, lines);
  const d = repBy(g, raceRep(c, meet, R.place, of, exp));
  if (d >= 0.3) lines.push({ t: `Your reputation: +${d.toFixed(1)}.`, k: 'good' });
  e.races.push({ y: g.year, s: c.season, meet: what, place: R.place, of, exp, plan: rc.plan?.k ?? null,
    followed: rc.followed });
  if (e.races.length > 60) e.races.shift();
}
/** What the calls did. @param {Member} e @param {Call[]} calls @param {Runner} R @param {Line[]} lines */
function judgeCalls(e, calls, R, lines) {
  for (const k of calls.filter((x) => x.ok)) {
    if (k.type === 'push' && (R.bonks ?? 0) > k.bonks) trustBy(e, -2, 'blew up after your call to push.', lines);
    else if (k.type === 'push' && k.place - R.place >= 2) trustBy(e, 1.5,
      `gained ${k.place - R.place} places after your call.`, lines);
    else if (k.type === 'settle' && R.place <= k.place) trustBy(e, 1, 'settled when told, and it paid off.', lines);
  }
}
/**
 * @param {Member} e @param {string} label @param {boolean} followed
 * @param {{ res: string, big: boolean }} o res: 'beat', 'met' or 'miss'; big: a championship or big meet
 * @param {Line[]} lines
 */
function judgePlan(e, label, followed, { res, big }, lines) {
  if (followed) {
    if (res === 'beat') trustBy(e, big ? 4.5 : 3, `the plan (${label}) worked.`, lines);
    else if (res === 'met') trustBy(e, 0.6, `ran the plan, about as expected.`, lines);
    else trustBy(e, -(big ? 4 : 3) - (e.ambition > 0.66 ? 1 : 0),
      `ran your plan (${label}) and it didn't work.`, lines);
    return;
  }
  lines.push({ t: `${shortName(e.c.ath)} ignored the plan.` });
  if (res === 'miss') { e.follow = clamp(e.follow + 0.04, 0, 1); trustBy(e, 1, 'wishes they had listened.', lines); }
  else if (res === 'beat') { e.follow = clamp(e.follow - 0.03, 0, 1);
    trustBy(e, -1, 'did better their own way.', lines); }
}

/** Every race done: everyone moves on to next week. @param {Coach} g */
export function endWeek(g) {
  if (!g.pending) return null;
  const reports = g.pending.reports;
  for (const [id, r] of Object.entries(reports)) {
    const e = byId(g, id); if (!e) continue;
    const st = K.nextWeek(e.c);
    r.news = [...e.c.news];
    if (st !== 'season-end') continue;
    r.over = true;
    let kind = 'cross country';
    if (e.c.part === 'track') kind = T.isIndoorSeason(e.c) ? 'indoor' : 'track';
    r.lines.push({ t: `${shortName(e.c.ath)}'s ${kind} season is over.`, k: 'good' });
  }
  g.pending = null;
  g.weeks++;
  return reports;
}

/**
 * Simulate a whole week with a race plan for everyone (the tests, and "simulate the week").
 * @param {Coach} g @param {(e: Member | null, race: CoachRace) => { k: string, who?: string | null }} [planFor]
 */
export function simWeek(g, planFor = () => ({ k: 'pack' }), dt = 0.6) {
  startWeek(g);
  for (let job = nextJob(g); job; job = nextJob(g)) {
    const race = buildJob(g, job);
    prepRace(g, race, planFor(byId(g, job.id), race));
    race.simulateToEnd(dt);
    finishJob(g, race);
  }
  return endWeek(g);
}

// --- the end of the year --------------------------------------------------------------------
/**
 * Everyone's season ends: growth, school years, signing day, contracts, retirement. Then who
 * stays, what your name is worth now, and who wants you next.
 * @param {Coach} g
 */
export function endYear(g) {
  if (g.phase === 'yearend') return g.yearEnd;
  if (!yearOver(g)) return null;
  /** @type {Line[]} */
  const lines = [];
  /** @type {Decision[]} */
  const decisions = [];
  for (const e of [...g.squad]) {
    const c = e.c, nm = fullName(c.ath);
    if (e.fresh) { delete e.fresh; continue; } // signed during the year: their first season is next year
    /** @type {string} */
    const st = K.endSeason(c);
    c.coachRest = null;
    if (st === 'retire') { leave(g, e, 'retired from racing');
      lines.push({ t: `${nm} retires after ${c.season} seasons.` }); continue; }
    if (st === 'recruit') decisions.push({ id: e.id, kind: 'college' });
    else if (st === 'pro-decision') decisions.push({ id: e.id, kind: 'pro' });
    else if (st === 'offseason' && wantsPortal(e)) { K.enterPortal(c); decisions.push({ id: e.id, kind: 'portal' }); }
    else if (st === 'offseason') K.stayInSchool(c);
    if (e.trust < 22 && st !== 'recruit' && st !== 'pro-decision') {
      leave(g, e, 'left for another coach'); lines.push({ t: `${nm} leaves for another coach.`, k: 'bad' });
    }
  }
  g.rep = clamp(g.rep * 0.94, 0, 100); // a name has to be kept up
  lines.push({ t: `Reputation ${Math.round(g.repYear)} → ${Math.round(g.rep)}.` });
  g.yearEnd = { year: g.year, lines, decisions };
  g.phase = 'yearend';
  return g.yearEnd;
}
/** @param {string | null | undefined} id @param {'M' | 'F'} sex */
const prestige = (id, sex) => { const p = programById(id); return p ? prestigeOf(p, sex) : 0; };
/** @type {Line} */
const TOOK = { t: 'They took your advice.', k: 'good' };
/** @type {Line} */
const IGNORED = { t: 'They ignored your advice.', k: 'bad' };
/** @type {Record<string, number>} */
const SCHOL_V = { full: 3, need: 2.5, partial: 2, none: 1 };
/** @type {Record<string, number>} */
const SCHOL_REP = { full: 4, need: 3, partial: 2.5, none: 1 };
/**
 * How much they like a school: ambitious runners want the best program, others the money. `here` and
 * `back` are what they'd give up (the school and scholarship they have).
 * @param {Member} e @param {{ prestige: number, schol: string }} o
 */
const appeal = (e, o, here = 0, back = 0) =>
  (o.prestige - here) * (0.3 + e.ambition) / 10 + (SCHOL_V[o.schol] - back) * (1.4 - e.ambition);
/** The one they like most. @template T @param {T[]} opts @param {(o: T) => number} score */
const favorite = (opts, score) => [...opts].sort((a, b) => score(b) - score(a)).at(0);

/**
 * How they take a year-end choice. `own` is their pick, `ok` says if advice is a real option, `act` carries out
 * the choice. With `pro`, a sponsored runner's pick stands, and going their own way costs no trust and gets no
 * thanks. `at` is where the line about your advice goes.
 * @typedef {{ own: (e: Member) => string | null | undefined, ok: (a: string) => boolean, seed: (c: Career) => number,
 *   act: (e: Member, go: string) => Line[], pro?: { fixed: boolean, hi: number, k: number }, at?: number }} DecideSpec
 */
/**
 * A year-end choice. They have their own pick, and take your advice as far as they trust you.
 * @param {Coach} g @param {string} id @param {Decision['kind']} kind @param {string | undefined} advice
 * @param {DecideSpec} o
 */
function decide(g, id, kind, advice, o) {
  const e = byId(g, id), d = g.yearEnd?.decisions.find((x) => x.id === id && x.kind === kind && !x.done);
  const own = e && d && o.own(e);
  if (!e || !d || !own) return null;
  const adv = advice !== undefined && o.ok(advice) ? advice : own, listens = heeds(e, adv === own, o);
  const lines = o.act(e, listens ? adv : own);
  if (adv !== own) heard(e, lines, listens, o);
  d.done = true; d.lines = lines;
  note(g, lines[0].t, lines[0].k ?? '');
  return lines;
}

/**
 * After advice they didn't already agree with.
 * @param {Member} e @param {Line[]} lines @param {boolean} listens @param {DecideSpec} o
 */
function heard(e, lines, listens, o) {
  if (!(o.pro && listens)) lines.splice(o.at ?? lines.length, 0, { ...(listens ? TOOK : IGNORED) });
  if (!listens && !o.pro) trustBy(e, -2, '', null);
}
/** Whether they take your advice. @param {Member} e @param {boolean} same @param {DecideSpec} o */
function heeds(e, same, o) {
  const { fixed, hi, k } = o.pro ?? { fixed: false, hi: 0.95, k: 0.85 };
  return same || (!fixed && listensTo(e, o.seed(e.c), hi, k));
}

/**
 * High school senior: where to go to college. They choose; your advice counts as far as they trust you.
 * @param {Coach} g @param {string} id
 * @returns {{ progId: string, schol: K.Schol, walkOn?: boolean, prestige: number }[]}
 */
export function collegeOptions(g, id) {
  const e = byId(g, id); if (!e) return [];
  const offers = K.collegeOffers(e.c);
  return offers.map((o) => ({ ...o, prestige: prestige(o.progId, e.c.sex) }));
}
/**
 * The athlete's own favorite: ambitious runners go for the best program, others for the money and home.
 * @param {Coach} g @param {string} id
 */
export function ownPick(g, id) {
  const e = byId(g, id); if (!e) return null;
  return favorite(collegeOptions(g, id), (o) => appeal(e, o) - (o.walkOn ? 1 : 0)
    + (isLocal(e.c.region, programById(o.progId)?.region ?? '') ? 0.8 * (1 - e.ambition) : 0)) ?? null;
}
/** @param {Coach} g @param {string} id @param {string} [advisedPid] */
export function decideCollege(g, id, advisedPid) {
  /** @type {ReturnType<typeof collegeOptions> | undefined} */
  let all;
  const opts = () => (all ??= collegeOptions(g, id));
  return decide(g, id, 'college', advisedPid, { at: 1,
    own: () => ownPick(g, id)?.progId, ok: (a) => opts().some((o) => o.progId === a), seed: (c) => c.seed + 5150,
    act: (e, go) => {
      const pick = /** @type {ReturnType<typeof collegeOptions>[number]} */ (opts().find((o) => o.progId === go));
      K.goToCollege(e.c, pick);
      e.c.fragile = e.fragile;
      const schol = scholLabel(pick.schol).toLowerCase();
      const dr = repBy(g, SCHOL_REP[pick.schol] * (pick.walkOn ? 0.4 : 1) * (0.6 + pick.prestige / 200));
      return [{ t: `${fullName(e.c.ath)} signs with ${programById(go)?.name}: ${schol}.`, k: 'good' },
        { t: `Reputation +${dr.toFixed(1)}.`, k: 'good' }];
    },
  });
}
/**
 * College done: a contract, running on unsponsored, or retiring. Your advice: 'pro' or 'retire'.
 * @param {Coach} g @param {string} id
 */
export function decidePro(g, id, advice = 'pro') {
  const pro = { fixed: false, hi: 0.9, k: 0.8 };
  return decide(g, id, 'pro', advice, {
    own: (e) => {
      /** @type {{ sponsored?: boolean }} */
      const o = K.proOffer(e.c);
      pro.fixed = !!o.sponsored;
      return o.sponsored || e.ambition >= 0.5 ? 'pro' : 'retire';
    },
    ok: () => true, seed: (c) => c.seed + 6161, pro,
    act: (e, go) => {
      const nm = fullName(e.c.ath);
      if (go !== 'pro') {
        leave(g, e, 'retired after college');
        return [{ t: `${nm} hangs up the spikes after college.` }];
      }
      K.turnPro(e.c); e.c.fragile = e.fragile;
      const t = pro.fixed ? `${nm} signs a professional contract with ${stop(e.c.team.name)}`
        : `${nm} keeps running, unsponsored, for ${stop(e.c.team.name)}`;
      return [{ t, k: 'good' }, { t: `Reputation +${repBy(g, pro.fixed ? 6 : 1.5).toFixed(1)}.`, k: 'good' }];
    },
  });
}

/**
 * College, between seasons: an athlete low on the depth chart, or ambitious with no
 * scholarship, thinks about the transfer portal. You advise staying or a school; they choose.
 * @param {Member} e
 */
function wantsPortal(e) {
  const c = e.c;
  if (c.tier !== 'college' || c.phase !== 'offseason') return false;
  const spot = 1 + c.mates.filter((m) => ovr(m.a) > ovr(c.ath.a)).length;
  return spot > 7 || (c.schol === 'none' && e.ambition >= 0.55) || (e.ambition >= 0.75 && spot > 3);
}
/** @param {Coach} g @param {string} id */
export function portalOptions(g, id) {
  const e = byId(g, id); if (e?.c.phase !== 'portal') return [];
  return (e.c.portal?.offers ?? []).map((o) => ({ ...o, prestige: prestige(o.pid, e.c.sex) }));
}
/**
 * Their own pick: ambitious runners go for the best program, others for the money.
 * @param {Coach} g @param {string} id
 */
export function ownPortalPick(g, id) {
  const e = byId(g, id); if (!e) return 'stay';
  const here = prestige(e.c.prog, e.c.sex), back = SCHOL_V[e.c.portal?.back ?? 'none'];
  /** @param {ReturnType<typeof portalOptions>[number]} o */
  const score = (o) => appeal(e, o, here, back);
  const best = favorite(portalOptions(g, id), score);
  return best && score(best) > 0.4 ? best.pid : 'stay';
}
/** @param {Coach} g @param {string} id @param {string} [advice] 'stay' or a program id */
export function decidePortal(g, id, advice = 'stay') {
  return decide(g, id, 'portal', advice, {
    own: () => ownPortalPick(g, id), ok: (a) => a === 'stay' || portalOptions(g, id).some((o) => o.pid === a),
    seed: (c) => c.seed + c.season * 31 + 7171,
    act: (e, go) => {
      const c = e.c, nm = fullName(c.ath), from = c.team.name;
      if (go === 'stay') { K.returnFromPortal(c); return [{ t: `${nm} stays at ${from}.`, k: 'good' }]; }
      K.transferTo(c, go); c.fragile = e.fragile;
      const to = `${programById(go)?.name}, ${scholLabel(c.schol).toLowerCase()}`;
      return [{ t: `${nm} transfers from ${from} to ${to}.`, k: 'good' }];
    },
  });
}

/**
 * College: a redshirt year (trains, races only open meets, keeps the year of eligibility).
 * They agree if they trust you enough; an ambitious runner needs more.
 * @param {Coach} g @param {string} id
 */
export function askRedshirt(g, id) {
  const e = byId(g, id); if (!e || !K.canRedshirt(e.c)) return null;
  if (e.trust < 35 + 30 * e.ambition) { trustBy(e, -1, '', null);
    return { ok: false, t: `${shortName(e.c.ath)} wants to race this year.` }; }
  K.redshirt(e.c, true);
  return { ok: true, t: `${shortName(e.c.ath)} will redshirt this year.` };
}

/** @param {Coach} g @param {Member} e @param {string} why */
function leave(g, e, why) {
  const c = e.c;
  const best = e.races.filter((r) => r.place).sort((a, b) => a.place / a.of - b.place / b.of).at(0);
  g.alumni.push({ name: fullName(c.ath), team: c.team.name, years: g.year - e.since + 1, why,
    trophies: c.trophies.length,
    best: best ? `${ordinal(best.place)} at the ${best.meet}` : null });
  g.squad = g.squad.filter((x) => x !== e);
  note(g, `${fullName(c.ath)} ${why}.`, why.startsWith('left') ? 'bad' : '');
}

/** @param {Coach} g */
export const yearDecisionsDone = (g) => !g.yearEnd || g.yearEnd.decisions.every((d) => !!d.done || !byId(g, d.id));

/** The new year: fresh prospects if you have room, then everyone's next season. @param {Coach} g */
export function startYear(g) {
  if (g.phase !== 'yearend' || !yearDecisionsDone(g)) return false;
  g.year++; g.weeks = 0; g.repYear = g.rep;
  g.phase = null; g.yearEnd = null;
  g.prospects = g.squad.length < capacity(g) ? makeProspects(g, 3) : [];
  for (const e of g.squad) e.c.coachRest = null;
  note(g, `Year ${g.year}.${g.prospects.length ? ' New runners want you.' : ''}`, 'good');
  return true;
}
/** Room for another athlete in the middle of a year (your name grew during it). @param {Coach} g */
export function refreshProspects(g) {
  if (g.squad.length < capacity(g) && !g.prospects.length && g.phase !== 'yearend') g.prospects = makeProspects(g, 3);
  return g.prospects;
}
