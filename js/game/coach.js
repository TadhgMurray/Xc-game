// Coach mode: you are a personal coach with a small group of athletes (one to start, up to
// four as your name grows). Each athlete is a career (js/game/career.js) run inside the
// coach's save: their own school, schedule, training, races, recruiting and seasons. You set
// their training week, choose their races and events, give them a race plan, watch and call
// out once or twice. They have minds of their own: trust in you, how well they stick to a
// plan, how easily they get hurt, how ambitious they are.

import { RNG, clamp, store, ordinal, fmtTime } from '../util.js';
import { ovr, fullName, shortName } from '../sim/athlete.js';
import { HS_TEAMS } from '../data/names.js';
import { eventName } from '../data/courses.js';
import * as K from './career.js';
import * as T from './track.js';
import * as W from './workouts.js';
import { programById, prestigeOf, isLocal, scholLabel } from './programs.js';

const KEY = 'harrier.coach';
export const loadCoach = () => { const g = store.get(KEY); return g ? migrateCoach(g) : null; };
export const saveCoach = (g) => store.set(KEY, g);
export const deleteCoach = () => store.del(KEY);

export const MAX_ATHLETES = 4;
export const START_REP = 10;
// reputation it takes to look after 2, 3 and 4 athletes
export const REP_STEPS = [14, 30, 50];
export const capacity = (g) => 1 + REP_STEPS.filter((x) => g.rep >= x).length;
export const CALLS = 2; // calls a coach gets from the side of the course in one race

// --- race plans ----------------------------------------------------------------------------
export const PLANS = {
  even: { label: 'Even pace', tip: 'Your own pace from the gun', tactic: 'even' },
  pack: { label: 'Run with the pack', tip: 'Cover moves, race late', tactic: 'pack' },
  front: { label: 'Front-run', tip: 'Lead and make it hard', tactic: 'front' },
  kick: { label: 'Sit and kick', tip: 'Save it for the last 400 m', tactic: 'kick' },
  follow: { label: 'Follow a runner', tip: 'Shadow one rival', tactic: 'pack' },
};

// --- personalities ------------------------------------------------------------------------
export function traitWords(e) {
  return {
    follow: e.follow >= 0.7 ? 'Sticks to the plan' : e.follow >= 0.42 ? 'Has own ideas' : 'Headstrong',
    body: e.fragile >= 1.15 ? 'Gets hurt easily' : e.fragile <= 0.9 ? 'Durable' : 'Normal durability',
    ambition: e.ambition >= 0.66 ? 'Ambitious' : e.ambition <= 0.33 ? 'Easy-going' : 'Steady',
  };
}
export const trustWord = (t) => (t >= 80 ? 'Believes in you' : t >= 60 ? 'Trusts you' : t >= 40 ? 'Unsure of you' : t >= 25 ? 'Doubts you' : 'Thinking of leaving');

// --- a new coach and prospects ------------------------------------------------------------
export function newCoach({ name = 'Coach', region = 'Northeast', seed = (Math.random() * 1e9) | 0 } = {}) {
  const g = { v: 1, seed, name, region: HS_TEAMS[region] ? region : 'Northeast', year: 1, rep: START_REP, weeks: 0, squad: [], prospects: [], alumni: [], log: [], phase: null, pending: null, yearEnd: null, nextId: 1, repYear: START_REP };
  g.prospects = makeProspects(g, 3);
  note(g, `Coaching in the ${g.region}.`, 'good');
  return g;
}

// Bring a save up to date. Never throws on odd data.
export function migrateCoach(g) {
  if (!g || typeof g !== 'object') return null;
  try {
    g.v = 1;
    if (g.seed == null) g.seed = 1;
    if (!HS_TEAMS[g.region]) g.region = 'Northeast';
    g.year = g.year || 1; g.rep = clamp(+g.rep || START_REP, 0, 100); g.weeks = g.weeks || 0;
    if (g.repYear == null) g.repYear = g.rep;
    for (const k of ['squad', 'prospects', 'alumni', 'log']) if (!Array.isArray(g[k])) g[k] = [];
    g.nextId = g.nextId || 1 + g.squad.length + g.alumni.length;
    g.squad = g.squad.filter((e) => e && e.c && e.c.ath);
    for (const e of g.squad) {
      e.c = K.migrateCareer(e.c);
      e.c.coached = true;
      e.trust = clamp(e.trust ?? 55, 0, 100);
      e.follow = clamp(e.follow ?? 0.6, 0, 1); e.fragile = clamp(e.fragile ?? 1, 0.7, 1.4); e.ambition = clamp(e.ambition ?? 0.5, 0, 1);
      e.c.fragile = e.fragile;
      if (!Array.isArray(e.races)) e.races = [];
      if (!e.id) e.id = 'k' + g.nextId++;
    }
    g.squad = g.squad.filter((e) => e.c);
    if (g.pending && (!Array.isArray(g.pending.jobs) || !g.pending.reports)) g.pending = null;
    if (g.phase !== 'yearend') { g.phase = null; g.yearEnd = null; }
  } catch (err) { console.error('coach migration', err); }
  return g;
}

export function note(g, text, kind = '') { g.log.unshift({ y: g.year, w: g.weeks, text, kind }); g.log = g.log.slice(0, 60); }

const TALENTS = (rep) => (rep >= 52 ? ['prospect', 'phenom', 'phenom'] : rep >= 34 ? ['prospect', 'prospect', 'phenom'] : rep >= 18 ? ['walkon', 'prospect', 'prospect'] : ['walkon', 'walkon', 'prospect']);
const ARCH = ['balanced', 'grinder', 'climber', 'kicker', 'mudder'];

// Young runners who want you as their coach: incoming high school freshmen from your region.
// Better ones come as your reputation grows. Each is generated from a seed, so the runner you
// sign is the runner you saw.
export function makeProspects(g, n = 3) {
  const rng = new RNG(g.seed + g.year * 7717 + g.nextId * 131);
  const taken = new Set(g.squad.map((e) => e.c.team.name));
  const schools = HS_TEAMS[g.region].filter((t) => !taken.has(t[0]));
  const talents = TALENTS(g.rep);
  const out = [];
  for (let i = 0; i < n; i++) {
    const sex = rng.chance(0.5) ? 'M' : 'F';
    const school = schools.length ? schools.splice(rng.int(0, schools.length - 1), 1)[0] : rng.pick(HS_TEAMS[g.region]);
    const o = { sex, region: g.region, school, archetype: rng.pick(ARCH), talent: talents[i % talents.length], seed: (rng.next() * 1e9) | 0 };
    const c = K.newCareer({ ...o, coached: true });
    const a = c.ath;
    out.push({
      id: 'p' + g.year + '.' + g.nextId + '.' + i, o, first: a.first, last: a.last, sex, school: school[0], colors: [school[2], school[3]],
      archetype: o.archetype, talent: o.talent, a: { ...a.a }, pot: a.pot, tactic: a.tactic, look: a.look,
      follow: +rng.range(0.25, 0.95).toFixed(2), fragile: +rng.range(0.82, 1.3).toFixed(2), ambition: +rng.range(0.1, 0.95).toFixed(2), trust: Math.round(rng.range(45, 62)),
    });
  }
  return out;
}
// A prospect's 5K on a flat track, about.
export const prospectFlat5k = (p) => K.flat5k({ a: p.a, sex: p.sex });

export function signProspect(g, pid) {
  if (g.squad.length >= capacity(g)) return null;
  const p = g.prospects.find((x) => x.id === pid);
  if (!p) return null;
  const c = K.newCareer({ ...p.o, coached: true });
  c.fragile = p.fragile;
  const e = { id: 'k' + g.nextId++, c, trust: p.trust, follow: p.follow, fragile: p.fragile, ambition: p.ambition, since: g.year, races: [] };
  // someone who joins mid-year waits for the next season to start
  if (g.squad.some((x) => stage(x.c) !== 'season' || x.c.wi > 0)) { c.coachRest = c.season; e.fresh = true; }
  g.squad.push(e);
  g.prospects = g.prospects.filter((x) => x !== p);
  note(g, `${fullName(c.ath)} of ${c.team.name} signs on.${c.coachRest ? ' Starts next season.' : ''}`, 'good');
  return e;
}

// --- where each athlete is in their year --------------------------------------------------
// 'season' (racing and training), 'winter' (cross country over: indoors, track or rest),
// 'spring' (indoors over: outdoors or rest), 'done' (waiting for the year to end).
export function stage(c) {
  if (c.phase) return 'done';
  if (c.coachRest === c.season) return 'done';
  if (c.wi < c.sched.length) return 'season';
  if (c.part !== 'track') return 'winter';
  if (T.isIndoorSeason(c)) return 'spring';
  return 'done';
}
export const byId = (g, id) => g.squad.find((e) => e.id === id) || null;
export const active = (g) => g.squad.filter((e) => stage(e.c) === 'season');
export const yearOver = (g) => g.squad.length > 0 && g.squad.every((e) => stage(e.c) === 'done');

// Winter and spring choices: the indoor season, the outdoor season, or rest until next year.
export function startIndoor(g, id, events) { const e = byId(g, id); return !!e && T.canStartIndoor(e.c) && T.startIndoor(e.c, events); }
export function startTrack(g, id, events) { const e = byId(g, id); return !!e && T.canStartTrack(e.c) && T.startTrack(e.c, events); }
export function restYear(g, id) {
  const e = byId(g, id); if (!e) return false;
  e.c.coachRest = e.c.season;
  note(g, `${fullName(e.c.ath)} is done for the year.`);
  return true;
}

// Skip (or enter again) a meet on an athlete's schedule.
export function setSkip(g, id, wi, skip = true) {
  const e = byId(g, id); if (!e) return false;
  const ev = e.c.sched[wi];
  if (!ev || ev.type !== 'meet' || wi < e.c.wi) return false;
  const k = K.skipKey(e.c, ev);
  e.c.skip ||= {};
  if (skip) e.c.skip[k] = true; else delete e.c.skip[k];
  return true;
}
export const isSkipped = (c, ev) => !!c.skip?.[K.skipKey(c, ev)];

// --- trust --------------------------------------------------------------------------------
function trustBy(g, e, d, why, out) {
  const before = e.trust;
  e.trust = clamp(e.trust + (d > 0 ? d * (1 - e.trust / 115) : d), 0, 100); // the last of it is hard to win
  const got = e.trust - before;
  if (Math.abs(got) >= 0.5 && why) out?.push({ t: `${shortName(e.c.ath)}: ${why} Trust ${got > 0 ? '+' : '−'}${Math.abs(got).toFixed(0)}.`, k: got > 0 ? 'good' : 'bad' });
  return got;
}
// How likely an athlete is to stick to the race plan, and to answer a call.
export const planChance = (e) => clamp(0.22 + 0.42 * e.follow + 0.4 * (e.trust / 100), 0.15, 0.97);
export const callChance = (e) => clamp(0.35 + 0.6 * (e.trust / 100), 0.3, 0.97);

// --- reputation ---------------------------------------------------------------------------
const CHAMP_W = { Conference: 1.2, League: 1.2, Sectional: 1.4, State: 2.4, Regional: 2.6, National: 4, NCAA: 4, World: 5, 'Diamond League': 4 };
const TIER_W = { hs: 1, college: 1.6, pro: 2.2 };
function repBy(g, d) {
  const before = g.rep;
  g.rep = clamp(g.rep + (d > 0 ? d * (1 - g.rep / 100) ** 1.5 : d), 0, 100); // the bigger your name, the more it takes to grow it
  return g.rep - before;
}
// what a result is worth to your name
export function raceRep(c, meet, place, of, exp) {
  const w = (meet.champ ? CHAMP_W[meet.champ] ?? 1.6 : meet.big ? 1.6 : 0.7) * (TIER_W[c.tier] || 1);
  const pts = place === 1 ? 3 : place <= 3 ? 2 : place <= 8 ? 1.1 : place <= Math.max(10, of * 0.2) ? 0.45 : 0;
  const beat = exp - place >= Math.max(2, exp * 0.15) ? 0.6 : 0;
  return +(w * (pts + beat) * 0.5).toFixed(2);
}

// --- the week -----------------------------------------------------------------------------
// Train everyone for the week and line up the races. Returns g.pending: a report per athlete
// and the race jobs, which the UI watches or simulates one by one (finishJob), then endWeek.
export function startWeek(g) {
  if (g.pending) return g.pending;
  const reports = {}, jobs = [];
  for (const e of active(g)) {
    const c = e.c;
    const ev = K.current(c);
    const fat0 = c.ath.fatigue, wasInj = c.ath.injury > 0;
    const rep = K.advanceWeek(c);
    const lines = [];
    reports[e.id] = { name: fullName(c.ath), week: ev.week, gains: rep.gains, src: rep.src, workouts: (rep.workouts || []).map((w) => ({ day: w.day, line: W.workoutLine(w), feel: w.feel, tone: w.tone || '' })), lines, events: rep.events, body: rep.body || [] };
    // how the week sat with them
    const a = c.ath;
    if (rep.injured && !wasInj) trustBy(g, e, -6 - (a.fatigue > 1 ? 3 : 0), 'got hurt on your training.', lines);
    else if (a.fatigue > 1.12) trustBy(g, e, -3.5, 'says their legs are dead.', lines);
    else if (a.fatigue > 0.98 && a.fatigue > fat0) trustBy(g, e, -1.5, 'is getting tired.', lines);
    else if (!a.injury && e.trust < 70 && (rep.workouts || []).some((w) => w.tone === 'good')) trustBy(g, e, 0.6, 'nailed a session.', lines);
    a.morale = clamp(a.morale + (e.trust - 50) * 0.0004, 0, 1);
    if (ev.type === 'meet' && !K.meetSkipped(c, ev)) {
      if (ev.meet.track) {
        T.beginMeet(c, ev.meet);
        const cur = T.meetInProgress(c, ev.meet);
        if (cur.events.length) for (const x of cur.events) jobs.push({ id: e.id, key: ev.meet.key, wi: c.wi, ev: x, done: false });
        else lines.push(...T.finishTrackMeet(c, ev.meet).lines.map((t) => ({ t: themify(c, t) })));
      } else if (K.squadFor(c, ev.meet).runs) jobs.push({ id: e.id, key: ev.meet.key, wi: c.wi, ev: null, done: false });
      else {
        // not racing: the team races without them
        const race = K.buildMeet(c, ev.meet);
        race.simulateToEnd(0.6);
        lines.push(...K.recordMeet(c, race, ev.meet).lines.map((t) => ({ t: themify(c, t) })));
      }
    }
  }
  g.pending = { reports, jobs };
  return g.pending;
}
// the career's lines are written to the athlete ("You beat your rival"): the coach reads them about the athlete
export function themify(c, t) {
  const n = shortName(c.ath);
  return t.replace(/\bYou(?:'re| are)\b/g, `${n} is`).replace(/\byou(?:'re| are)\b/g, 'they are').replace(/\bYou were\b/g, `${n} was`).replace(/\byou were\b/g, 'they were')
    .replace(/\bYou(?:'ve| have)\b/g, `${n} has`).replace(/\byou(?:'ve| have)\b/g, 'they have').replace(/\bYou\b/g, n).replace(/\byou\b/g, 'them').replace(/\bYour\b/g, 'Their').replace(/\byour\b/g, 'their');
}
export const nextJob = (g) => g.pending?.jobs.find((j) => !j.done) || null;
export const jobAthlete = (g, job) => byId(g, job.id);

// Build the race for a job (the athlete's next event at a track meet).
export function buildJob(g, job) {
  const e = byId(g, job.id), c = e.c, meet = K.current(c).meet;
  const race = meet.track ? K.applyRaceHurt(c, T.buildTrackRace(c, meet, job.ev)) : K.buildMeet(c, meet);
  race.coachJob = job;
  return race;
}

// The field as the coach sees it before the gun: the ones to watch, and where your athlete
// should finish on paper.
const rateOf = (race, a) => (race.course.track ? T.trackRating(a.a) : ovr(a.a));
export function fieldPreview(race) {
  const me = race.runners.find((r) => r.ath.id === 'me');
  if (!me) return null;
  const mine = rateOf(race, me.ath);
  const others = race.runners.filter((r) => r !== me).sort((x, y) => rateOf(race, y.ath) - rateOf(race, x.ath));
  const exp = 1 + others.filter((r) => rateOf(race, r.ath) > mine).length;
  return { exp, of: race.runners.length, watch: others.slice(0, 5).map((r) => ({ id: r.ath.id, name: fullName(r.ath), team: r.team?.name || '', tactic: r.tactic, rating: Math.round(rateOf(race, r.ath)) })) };
}

// The race plan. The athlete is driven by the race engine with the plan's tactic (or their
// own, if they don't stick to it); you can't steer, only call.
export function prepRace(g, race, plan = { k: 'pack' }) {
  const job = race.coachJob, e = byId(g, job.id), c = e.c;
  const R = race.runners.find((r) => r.ath.id === 'me');
  const pv = fieldPreview(race);
  if (!R) return null;
  R.isPlayer = false; R.ctrl = null; race.playerIds.delete('me');
  const P = PLANS[plan.k] ? plan : { k: 'pack' };
  const rng = new RNG(c.seed + c.season * 977 + c.wi * 13 + (job.ev || 0));
  const followed = rng.chance(planChance(e));
  const target = P.k === 'follow' ? race.runners.find((r) => r.ath.id === P.who) : null;
  if (followed) {
    R.tactic = PLANS[P.k].tactic;
    R.packLeader = target ? target.ath.id : null;
  } else R.tactic = c.ath.tactic; // their own way
  race.coach = { id: e.id, plan: { k: P.k, who: target ? target.ath.id : null, whoName: target ? fullName(target.ath) : null }, followed, calls: CALLS, log: [], exp: pv?.exp ?? null, name: shortName(c.ath) };
  if (!followed) race.log(`${shortName(c.ath)} ignores the plan and runs ${({ front: 'from the front', pack: 'with the pack', even: 'even', kick: 'for a kick' })[R.tactic] || 'their own race'}.`, 'info');
  return race.coach;
}

// A call from the side: 'push' or 'settle'. They answer it if they trust you enough.
export function callOrder(g, race, type) {
  const rc = race.coach; if (!rc || rc.calls <= 0) return { ok: false, text: 'No calls left.' };
  const e = byId(g, rc.id), R = race.runners.find((r) => r.ath.id === 'me');
  if (!R || R.done) return { ok: false, text: '' };
  rc.calls--;
  const rng = new RNG(e.c.seed + Math.round(race.t * 10) + rc.calls * 31);
  const ok = rng.chance(callChance(e));
  rc.log.push({ type, t: race.t, place: R.curPlace, bonks: R.bonks || 0, ok });
  if (ok) R.order = { type, until: race.t + 75 };
  const text = ok ? `${rc.name} hears you: ${type === 'push' ? 'pushing on now' : 'easing off, saving it'}.` : `${rc.name} doesn't respond.`;
  race.log(text, 'info');
  return { ok, text };
}

// After the race: record it in the athlete's career, then what it meant for trust and your name.
export function finishJob(g, race) {
  const job = race.coachJob, e = byId(g, job.id), c = e.c, meet = K.current(c).meet;
  const rep = g.pending.reports[e.id];
  const lines = [];
  let out;
  if (meet.track) {
    out = T.recordTrackRace(c, race, meet, job.ev ?? race.ev ?? race.D);
    if (T.nextEvent(c, meet) == null) out.lines.push(...T.finishTrackMeet(c, meet).lines);
  } else out = K.recordMeet(c, race, meet);
  if (race.relay) { // a relay leg: the team's result, no plan to judge
    for (const t of out.lines) lines.push({ t: themify(c, t) });
    rep.lines.push(...lines);
    job.done = true;
    return lines;
  }
  const R = race.runners.find((r) => r.ath.id === 'me');
  const rc = race.coach || { plan: null, followed: true, log: [], exp: fieldPreview(race)?.exp };
  const what = meet.track ? `${meet.name}, ${eventName(job.ev ?? race.ev ?? race.D)}` : meet.name;
  if (R && R.time) {
    const of = race.runners.length, exp = rc.exp ?? R.place;
    lines.push({ t: `${what}: ${ordinal(R.place)} of ${of} in ${fmtTime(R.time, meet.track ? 2 : 1)} (expected about ${ordinal(exp)}).`, k: R.place <= 3 ? 'good' : '' });
    const margin = Math.max(2, Math.round(exp * 0.15));
    const res = exp - R.place >= margin ? 'beat' : R.place - exp >= margin ? 'miss' : 'met';
    const big = !!(meet.champ || meet.big);
    if (rc.plan) {
      const label = PLANS[rc.plan.k].label.toLowerCase();
      if (rc.followed) {
        if (res === 'beat') trustBy(g, e, big ? 4.5 : 3, `the plan (${label}) worked.`, lines);
        else if (res === 'met') trustBy(g, e, 0.6, `ran the plan, about as expected.`, lines);
        else trustBy(g, e, -(big ? 4 : 3) - (e.ambition > 0.66 ? 1 : 0), `ran your plan (${label}) and it didn't work.`, lines);
      } else {
        lines.push({ t: `${shortName(c.ath)} ignored the plan.` });
        if (res === 'miss') { e.follow = clamp(e.follow + 0.04, 0, 1); trustBy(g, e, 1, 'wishes they had listened.', lines); }
        else if (res === 'beat') { e.follow = clamp(e.follow - 0.03, 0, 1); trustBy(g, e, -1, 'did better their own way.', lines); }
      }
    }
    // the calls
    for (const k of rc.log) {
      if (!k.ok) continue;
      if (k.type === 'push' && (R.bonks || 0) > k.bonks) trustBy(g, e, -2, 'blew up after your call to push.', lines);
      else if (k.type === 'push' && k.place - R.place >= 2) trustBy(g, e, 1.5, `gained ${k.place - R.place} places after your call.`, lines);
      else if (k.type === 'settle' && R.place <= k.place) trustBy(g, e, 1, 'settled when told, and it paid off.', lines);
    }
    const d = repBy(g, raceRep(c, meet, R.place, of, exp));
    if (d >= 0.3) lines.push({ t: `Your reputation: +${d.toFixed(1)}.`, k: 'good' });
    e.races.push({ y: g.year, s: c.season, meet: what, place: R.place, of, exp, plan: rc.plan?.k || null, followed: rc.followed });
    if (e.races.length > 60) e.races.shift();
  } else lines.push({ t: `${what}: ${shortName(c.ath)} did not race.` });
  for (const t of out.lines) if (!/^(Race-day form|Rating )/.test(t)) lines.push({ t: themify(c, t) });
  rep.lines.push(...lines);
  job.done = true;
  return lines;
}

// Every race done: everyone moves on to next week.
export function endWeek(g) {
  if (!g.pending) return null;
  const reports = g.pending.reports;
  for (const [id, r] of Object.entries(reports)) {
    const e = byId(g, id); if (!e) continue;
    const st = K.nextWeek(e.c);
    r.news = [...(e.c.news || [])];
    if (st === 'season-end') { r.over = true; r.lines.push({ t: `${shortName(e.c.ath)}'s ${e.c.part === 'track' ? (T.isIndoorSeason(e.c) ? 'indoor' : 'track') : 'cross country'} season is over.`, k: 'good' }); }
  }
  g.pending = null;
  g.weeks++;
  return reports;
}

// Simulate a whole week with a race plan for everyone (the tests, and "simulate the week").
export function simWeek(g, planFor = () => ({ k: 'pack' }), dt = 0.6) {
  startWeek(g);
  let job;
  while ((job = nextJob(g))) {
    const race = buildJob(g, job);
    prepRace(g, race, planFor(byId(g, job.id), race));
    race.simulateToEnd(dt);
    finishJob(g, race);
  }
  return endWeek(g);
}

// --- the end of the year --------------------------------------------------------------------
// Everyone's season ends: growth, school years, signing day, contracts, retirement. Then who
// stays, what your name is worth now, and who wants you next.
export function endYear(g) {
  if (g.phase === 'yearend') return g.yearEnd;
  if (!yearOver(g)) return null;
  const lines = [], decisions = [];
  for (const e of [...g.squad]) {
    const c = e.c, nm = fullName(c.ath);
    if (e.fresh) { delete e.fresh; continue; } // signed during the year: their first season is next year
    const st = K.endSeason(c);
    c.coachRest = null;
    if (st === 'recruit') decisions.push({ id: e.id, kind: 'college' });
    else if (st === 'offseason') { if (wantsPortal(e)) { K.enterPortal(c); decisions.push({ id: e.id, kind: 'portal' }); } else K.stayInSchool(c); }
    else if (st === 'pro-decision') decisions.push({ id: e.id, kind: 'pro' });
    else if (st === 'retire') { leave(g, e, 'retired from racing'); lines.push({ t: `${nm} retires after ${e.c.season} seasons.` }); continue; }
    if (e.trust < 22 && st !== 'recruit' && st !== 'pro-decision') { leave(g, e, 'left for another coach'); lines.push({ t: `${nm} leaves for another coach.`, k: 'bad' }); }
  }
  const before = g.rep;
  g.rep = clamp(g.rep * 0.94, 0, 100); // a name has to be kept up
  lines.push({ t: `Reputation ${Math.round(g.repYear)} → ${Math.round(g.rep)}.` });
  g.yearEnd = { year: g.year, lines, decisions };
  g.phase = 'yearend';
  return g.yearEnd;
}

// High school senior: where to go to college. They choose; your advice counts as far as they trust you.
export function collegeOptions(g, id) {
  const e = byId(g, id); if (!e) return [];
  return K.collegeOffers(e.c).map((o) => ({ ...o, prestige: prestigeOf(programById(o.progId), e.c.sex) }));
}
const SCHOL_V = { full: 3, need: 2.5, partial: 2, none: 1 };
// the athlete's own favourite: ambitious runners go for the best programme, others for the money and home
export function ownPick(g, id) {
  const e = byId(g, id), opts = collegeOptions(g, id);
  const score = (o) => o.prestige * (0.3 + e.ambition) / 10 + SCHOL_V[o.schol] * (1.4 - e.ambition) + (isLocal(e.c.region, programById(o.progId).region) ? 0.8 * (1 - e.ambition) : 0) - (o.walkOn ? 1 : 0);
  return [...opts].sort((a, b) => score(b) - score(a))[0] || null;
}
export function decideCollege(g, id, advisedPid) {
  const e = byId(g, id), d = g.yearEnd?.decisions.find((x) => x.id === id && x.kind === 'college');
  if (!e || !d || d.done) return null;
  const opts = collegeOptions(g, id), own = ownPick(g, id);
  const adv = opts.find((o) => o.progId === advisedPid) || own;
  const same = adv.progId === own.progId;
  const rng = new RNG(e.c.seed + 5150);
  const listens = same || rng.chance(clamp(0.1 + 0.85 * (e.trust / 100), 0.1, 0.95));
  const pick = listens ? adv : own;
  K.goToCollege(e.c, pick);
  e.c.fragile = e.fragile;
  const p = programById(pick.progId);
  const lines = [{ t: `${fullName(e.c.ath)} signs with ${p.name}: ${scholLabel(pick.schol).toLowerCase()}.`, k: 'good' }];
  if (!same) lines.push(listens ? { t: 'They took your advice.', k: 'good' } : { t: `They ignored your advice.`, k: 'bad' });
  if (!same && !listens) trustBy(g, e, -2, '', null);
  const dr = repBy(g, { full: 4, need: 3, partial: 2.5, none: 1 }[pick.schol] * (pick.walkOn ? 0.4 : 1) * (0.6 + pick.prestige / 200));
  lines.push({ t: `Reputation +${dr.toFixed(1)}.`, k: 'good' });
  d.done = true; d.lines = lines;
  note(g, lines[0].t, 'good');
  return lines;
}
// College done: a contract, running on unsponsored, or retiring. Your advice: 'pro' or 'retire'.
export function decidePro(g, id, advice = 'pro') {
  const e = byId(g, id), d = g.yearEnd?.decisions.find((x) => x.id === id && x.kind === 'pro');
  if (!e || !d || d.done) return null;
  const o = K.proOffer(e.c), nm = fullName(e.c.ath);
  const wants = o.sponsored || e.ambition >= 0.5 ? 'pro' : 'retire';
  const rng = new RNG(e.c.seed + 6161);
  const go = o.sponsored ? 'pro' : advice === wants || rng.chance(clamp(0.1 + 0.8 * (e.trust / 100), 0.1, 0.9)) ? advice : wants;
  const lines = [];
  if (go === 'pro') {
    K.turnPro(e.c); e.c.fragile = e.fragile;
    lines.push({ t: o.sponsored ? `${nm} signs a professional contract with ${e.c.team.name}.` : `${nm} keeps running, unsponsored, for ${e.c.team.name}.`, k: 'good' });
    const dr = repBy(g, o.sponsored ? 6 : 1.5);
    lines.push({ t: `Reputation +${dr.toFixed(1)}.`, k: 'good' });
  } else {
    leave(g, e, 'retired after college');
    lines.push({ t: `${nm} hangs up the spikes after college.` });
  }
  if (go !== advice) lines.push({ t: 'They ignored your advice.', k: 'bad' });
  d.done = true; d.lines = lines;
  note(g, lines[0].t, go === 'pro' ? 'good' : '');
  return lines;
}

// College, between seasons: an athlete low on the depth chart, or ambitious with no
// scholarship, thinks about the transfer portal. You advise staying or a school; they choose.
export function wantsPortal(e) {
  const c = e.c;
  if (c.tier !== 'college' || c.phase !== 'offseason') return false;
  const spot = 1 + c.mates.filter((m) => ovr(m.a) > ovr(c.ath.a)).length;
  return spot > 7 || (c.schol === 'none' && e.ambition >= 0.55) || (e.ambition >= 0.75 && spot > 3);
}
export function portalOptions(g, id) {
  const e = byId(g, id); if (!e || e.c.phase !== 'portal') return [];
  return (e.c.portal?.offers || []).map((o) => ({ ...o, prestige: prestigeOf(programById(o.pid), e.c.sex) }));
}
// their own pick: ambitious runners go for the best programme, others for the money
export function ownPortalPick(g, id) {
  const e = byId(g, id), opts = portalOptions(g, id);
  const here = prestigeOf(programById(e.c.prog), e.c.sex);
  const score = (o) => (o.prestige - here) * (0.3 + e.ambition) / 10 + (SCHOL_V[o.schol] - SCHOL_V[e.c.portal.back]) * (1.4 - e.ambition);
  const best = [...opts].sort((a, b) => score(b) - score(a))[0];
  return best && score(best) > 0.4 ? best.pid : 'stay';
}
// advice: 'stay' or a programme id
export function decidePortal(g, id, advice = 'stay') {
  const e = byId(g, id), d = g.yearEnd?.decisions.find((x) => x.id === id && x.kind === 'portal');
  if (!e || !d || d.done) return null;
  const own = ownPortalPick(g, id), nm = fullName(e.c.ath);
  const ok = advice === 'stay' || portalOptions(g, id).some((o) => o.pid === advice);
  const adv = ok ? advice : own;
  const rng = new RNG(e.c.seed + e.c.season * 31 + 7171);
  const listens = adv === own || rng.chance(clamp(0.1 + 0.85 * (e.trust / 100), 0.1, 0.95));
  const go = listens ? adv : own;
  const from = e.c.team.name;
  const lines = [];
  if (go === 'stay') { K.returnFromPortal(e.c); lines.push({ t: `${nm} stays at ${from}.`, k: 'good' }); }
  else { K.transferTo(e.c, go); e.c.fragile = e.fragile; lines.push({ t: `${nm} transfers from ${from} to ${programById(go).name}, ${scholLabel(e.c.schol).toLowerCase()}.`, k: 'good' }); }
  if (adv !== own) lines.push(listens ? { t: 'They took your advice.', k: 'good' } : { t: 'They ignored your advice.', k: 'bad' });
  if (!listens) trustBy(g, e, -2, '', null);
  d.done = true; d.lines = lines;
  note(g, lines[0].t, 'good');
  return lines;
}

// College: a redshirt year (trains, races only open meets, keeps the year of eligibility).
// They agree if they trust you enough; an ambitious runner needs more.
export function askRedshirt(g, id) {
  const e = byId(g, id); if (!e || !K.canRedshirt(e.c)) return null;
  const need = 35 + 30 * e.ambition;
  if (e.trust < need) { trustBy(g, e, -1, '', null); return { ok: false, t: `${shortName(e.c.ath)} wants to race this year.` }; }
  K.redshirt(e.c, true);
  return { ok: true, t: `${shortName(e.c.ath)} will redshirt this year.` };
}

function leave(g, e, why) {
  const c = e.c;
  const best = e.races.filter((r) => r.place).sort((a, b) => a.place / a.of - b.place / b.of)[0];
  g.alumni.push({ name: fullName(c.ath), team: c.team.name, years: g.year - e.since + 1, why, trophies: c.trophies.length, best: best ? `${ordinal(best.place)} at the ${best.meet}` : null });
  g.squad = g.squad.filter((x) => x !== e);
  note(g, `${fullName(c.ath)} ${why}.`, why.startsWith('left') ? 'bad' : '');
}

export const yearDecisionsDone = (g) => !g.yearEnd || g.yearEnd.decisions.every((d) => d.done || !byId(g, d.id));

// The new year: fresh prospects if you have room, then everyone's next season.
export function startYear(g) {
  if (g.phase !== 'yearend' || !yearDecisionsDone(g)) return false;
  g.year++; g.weeks = 0; g.repYear = g.rep;
  g.phase = null; g.yearEnd = null;
  g.prospects = g.squad.length < capacity(g) ? makeProspects(g, 3) : [];
  for (const e of g.squad) e.c.coachRest = null;
  note(g, `Year ${g.year}.${g.prospects.length ? ' New runners want you.' : ''}`, 'good');
  return true;
}
// Room for another athlete in the middle of a year (your name grew during it).
export function refreshProspects(g) {
  if (g.squad.length < capacity(g) && !g.prospects.length && g.phase !== 'yearend') g.prospects = makeProspects(g, 3);
  return g.prospects;
}
