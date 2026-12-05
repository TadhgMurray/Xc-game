// Career mode: one athlete from freshman year through college to the senior ranks.

import { RNG, clamp, store, fmtTime, ordinal } from '../util.js';
import { makeAthlete, ovr, physiology, dayFormRoll, fullName, shortName } from '../sim/athlete.js';
import { COURSES, courseById, raceDistance, DIVISIONS } from '../data/courses.js';
import { HS_TEAMS, PRO_CLUBS } from '../data/names.js';
import { Race } from '../sim/race.js';
import { makeField, BASE_LEVEL, scoringFor, teamFromTuple } from './fields.js';
import { seasonSchedule, collegeCareerSchedule, DRIFT } from './schedule.js';
import { trainWeek, freshness, offseasonGrowth, MILES, ensureTrainingState, FOCUS, formLabel } from './training.js';
import { PROGRAMS, programsFor, programById, programTeam, confMembers, regionPrefer, upgradeCareerIds, trainingMods, coachPlan, CULTURE, distanceFromHome, programRoster, programFreshmen, seasonStrengths, rosterStrength, scholLabel } from './programs.js';
import * as R from './recruiting.js';
import * as T from './track.js';

export { recruitScore } from './recruiting.js';

const KEY = 'harrier.career';
export const loadCareer = () => { const c = store.get(KEY); return c ? migrateCareer(c) : null; };
export const saveCareer = (c) => store.set(KEY, c);
export const deleteCareer = () => store.del(KEY);

export const ARCHETYPES = {
  balanced: { label: 'All-rounder', sub: 'No weaknesses, no tricks', mod: {} },
  grinder: { label: 'Grinder', sub: 'Big engine, sets the pace', mod: { end: 4, con: 3, kck: -5, spd: -3 } },
  climber: { label: 'Climber', sub: 'Lives for the hills', mod: { hil: 8, end: 1, kck: -4, spd: -2 } },
  kicker: { label: 'Kicker', sub: 'Waits, then flies', mod: { kck: 9, spd: 5, end: -3, con: -3 } },
  mudder: { label: 'Mudder', sub: 'Better when it is ugly', mod: { mud: 10, hil: 3, spd: -4, kck: -3 } },
};
export const TALENT = {
  walkon: { label: 'Walk-on', sub: 'Starts in the pack', lvl: 38, pot: [76, 84] },
  prospect: { label: 'Prospect', sub: 'Varsity from day one', lvl: 45, pot: [84, 91] },
  phenom: { label: 'Phenom', sub: 'Everyone knows your name', lvl: 52, pot: [91, 98] },
};

const CLASS = ['Freshman', 'Sophomore', 'Junior', 'Senior'];
export const divFor = (tier, sex) => (tier === 'hs' ? (sex === 'F' ? 'hsG' : 'hsB') : tier === 'college' ? (sex === 'F' ? 'colW' : 'colM') : sex === 'F' ? 'proW' : 'proM');
export function classLabel(c) {
  if (c.tier === 'pro') return `Pro, year ${c.year}`;
  if (c.tier === 'college') {
    const cls = CLASS[clamp(c.colSeasons ?? c.year - 1, 0, 3)];
    return c.redshirt ? `${cls} (redshirt year)` : `${c.rsUsed ? 'Redshirt ' + cls.toLowerCase() : cls} (college)`;
  }
  return CLASS[clamp(c.year - 1, 0, 3)];
}

export function newCareer(o) {
  const seed = (Math.random() * 1e9) | 0;
  const rng = new RNG(seed);
  const T = TALENT[o.talent];
  const ath = makeAthlete(rng, { sex: o.sex, level: T.lvl, tactic: o.tactic, first: o.first, last: o.last, age: 14 });
  ath.id = 'me';
  for (const [k, d] of Object.entries(ARCHETYPES[o.archetype].mod)) ath.a[k] = clamp(ath.a[k] + d, 15, 99);
  ath.a.end = T.lvl + rng.range(-1, 1);
  ath.pot = Math.round(rng.range(T.pot[0], T.pot[1]));
  Object.assign(ath.look, o.look || {});
  ensureTrainingState(ath, 'hs');
  const school = { ...teamFromTuple(o.school, 'h'), region: o.region, kitStyle: 'sash' };
  const c = {
    v: 2, seed, ath, sex: o.sex, region: o.region, archetype: o.archetype, talent: o.talent,
    tier: 'hs', year: 1, season: 1, wi: 0, part: 'xc',
    team: school, mates: [],
    plan: { focus: 'base', miles: MILES.hs.def },
    sched: seasonSchedule('hs', o.region, 1),
    results: {}, qual: {}, prs: {}, history: [], trophies: [], log: [], h2h: {},
    rivals: [], formHist: [], news: [],
  };
  R.ensureRecruit(c);
  c.mates = makeMates(rng, c, 9);
  // three rivals from elsewhere who grow up alongside you
  const otherRegions = Object.keys(HS_TEAMS);
  for (let i = 0; i < 3; i++) {
    const reg = i === 0 ? o.region : rng.pick(otherRegions);
    const sch = rng.pick(HS_TEAMS[reg].filter((t) => t[0] !== o.school[0]));
    const r = makeAthlete(rng, { sex: o.sex, level: T.lvl + rng.range(-2, 4), age: 14 });
    r.pot = Math.round(clamp(ath.pot + rng.range(-5, 4), 70, 98));
    r.rival = true;
    ensureTrainingState(r, 'hs');
    c.rivals.push({ ath: r, team: { ...teamFromTuple(sch, 'h'), region: reg } });
  }
  note(c, `Welcome to ${school.name}. Your coach wants to see what you can do.`, 'good');
  saveCareer(c);
  return c;
}

// Bring a save from an older version up to date. Never throws on odd data.
export function migrateCareer(c) {
  if (!c || typeof c !== 'object' || !c.ath || !c.ath.a) return null;
  try {
    c.tier = ['hs', 'college', 'pro'].includes(c.tier) ? c.tier : 'hs';
    c.year = c.year || 1; c.season = c.season || 1; c.wi = c.wi || 0;
    if (c.seed == null) c.seed = 12345;
    for (const k of ['results', 'qual', 'prs', 'h2h']) if (!c[k] || typeof c[k] !== 'object') c[k] = {};
    for (const k of ['history', 'trophies', 'log', 'rivals', 'mates', 'formHist', 'news']) if (!Array.isArray(c[k])) c[k] = [];
    if (!c.plan) c.plan = { focus: 'base', miles: MILES[c.tier].def };
    if (!FOCUS[c.plan.focus]) c.plan.focus = 'base';
    if (!c.region || !HS_TEAMS[c.region]) c.region = c.team?.region && HS_TEAMS[c.team.region] ? c.team.region : 'Northeast';
    ensureTrainingState(c.ath, c.tier);
    for (const m of c.mates) ensureTrainingState(m, c.tier);
    for (const rv of c.rivals) if (rv?.ath) ensureTrainingState(rv.ath, c.tier);
    c.rivals = c.rivals.filter((rv) => rv && rv.ath && rv.team);
    R.ensureRecruit(c);
    T.ensureTrack(c); // saves from before the track season have none
    // ids of the fictional schools of earlier versions become real programmes
    if (upgradeCareerIds(c) && c.tier === 'college' && c.prog && Array.isArray(c.sched) && c.sched.some((e) => e.meet?.pool)) c.sched = collegeCareerSchedule(programById(c.prog), c.season, c.sex);
    if (c.tier === 'college') {
      if (!c.prog || !programById(c.prog)) {
        const p = programById(c.team?.id) || PROGRAMS.find((x) => x.name === c.team?.name) || PROGRAMS[PROGRAMS.length - 1];
        c.prog = p.id;
        const old = c.team || {};
        c.team = { ...programTeam(p, c.sex), kitStyle: 'stripe' };
        if (!c.schol) c.schol = /^Full/.test(old.scholarship || '') ? 'full' : /^Partial/.test(old.scholarship || '') ? 'partial' : 'none';
      }
      if (!c.schol) c.schol = 'partial';
      if (c.colSeasons == null) c.colSeasons = Math.max(0, Math.min(3, c.year - 1));
      if (c.colStart == null) c.colStart = c.season;
      for (const rv of c.rivals) if (rv.team && rv.team.conf == null) { const p = programById(rv.team.id); if (p) rv.team = programTeam(p, c.sex); }
    }
    if (c.tier === 'college' && (!c.col || c.col.season !== c.season)) c.col = { season: c.season, str: seasonStrengths(c.seed, c.season, c.sex), adj: {} };
    if (!Array.isArray(c.sched) || !c.sched.length) c.sched = c.tier === 'college' ? collegeCareerSchedule(programById(c.prog), c.season, c.sex) : seasonSchedule(c.tier, c.region, c.season);
    if (c.wi > c.sched.length) c.wi = c.sched.length;
    c.v = 2;
  } catch (e) { console.error('career migration', e); }
  return c;
}

function makeMates(rng, c, n) {
  const base = c.tier === 'hs' ? BASE_LEVEL.hs - 2 : c.tier === 'college' ? BASE_LEVEL.college - 2 + ((c.team.prestige || 75) - 75) * 0.25 : BASE_LEVEL.pro - 3;
  const out = [];
  for (let i = 0; i < n; i++) {
    const m = makeAthlete(rng, { sex: c.sex, level: base - i * 1.2 + rng.normal(0, 3), age: c.tier === 'hs' ? 14 + (i % 4) : 18 + (i % 4), nation: c.tier === 'pro' ? 'USA' : null });
    m.yr = (i % 4) + 1;
    ensureTrainingState(m, c.tier);
    out.push(m);
  }
  return out;
}

export function note(c, text, kind = '') { c.log.unshift({ s: c.season, w: c.sched[c.wi]?.week ?? 0, text, kind }); c.log = c.log.slice(0, 60); }

export const current = (c) => c.sched[c.wi];
export function meetSkipped(c, e) { return e.type === 'meet' && e.meet.needs && !c.qual[e.meet.needs]; }
export const program = (c) => (c.tier === 'college' ? programById(c.prog) : null);

export function flat5k(ath) {
  const p = physiology(ath);
  return 5000 / (p.cs / (1 - p.dprime / 5000));
}

// --- form: what fitness and fatigue mean for race day ---------------------------
export function formNow(a) { const f = freshness(a); return { f, ...formLabel(f), fit: a.fitness, fat: a.fatigue }; }

// What race-day form will be after this week's training with the current plan.
export function projectForm(c) {
  const e = current(c);
  const a = JSON.parse(JSON.stringify(c.ath));
  if (a.injury > 0) return null;
  const p = program(c);
  const mods = p ? trainingMods(p, { redshirt: c.redshirt }) : {};
  trainWeek(a, { focus: c.plan.focus, miles: c.plan.miles, tier: c.tier, rng: new RNG(1), raceWeek: e?.type === 'meet', bias: mods.bias, riskMul: 0 });
  return formNow(a);
}

// seconds a form number is worth over a race of this length, roughly
export function formSeconds(f, dist, sex, tier) {
  const minPerKm = (tier === 'hs' ? 3.2 : tier === 'college' ? 3.15 : 3.0) * (sex === 'F' ? 1.12 : 1);
  return Math.round(f * (dist / 1000) * minPerKm * 60);
}

// --- college: the depth chart, redshirts, the coach's plan, the poll -----------------
const selScore = (a) => ovr(a.a) + freshness(a) * 120;

// Healthy runners in the order the coach would pick them. Includes you unless you're out.
export function depthChart(c) {
  const list = c.mates.filter((m) => !m.injury).map((m) => ({ ath: m, me: false, sc: selScore(m) }));
  if (!c.ath.injury && !c.redshirt) list.push({ ath: c.ath, me: true, sc: selScore(c.ath) });
  return list.sort((x, y) => y.sc - x.sc);
}
export function mySpot(c) { const i = depthChart(c).findIndex((x) => x.me); return i < 0 ? null : i + 1; }

export function canRedshirt(c) {
  if (c.tier !== 'college' || c.rsUsed || c.redshirt || (c.colSeasons ?? 0) >= 3 || c.part === 'track') return false;
  return !c.history.some((h) => h.s === c.season && h.place && h.key !== 'opener' && h.key !== 'early');
}
export function redshirt(c, on = true) {
  if (on && !canRedshirt(c)) return false;
  if (!on && !c.redshirt) return false;
  c.redshirt = on; c.rsUsed = on;
  note(c, on ? 'You are redshirting this season: train, race the open meets unattached, and keep a year of eligibility.' : 'Redshirt cancelled. You are back in the varsity picture.', 'good');
  saveCareer(c);
  return true;
}

// recent weekly mileage, for building up safely
const recentMiles = (a) => { const h = (a.miHist || []).slice(-3); return h.length ? h.reduce((s, x) => s + x, 0) / h.length : 0; };
const rampTo = (a, target, M) => clamp(Math.min(target, Math.max(M.min, Math.round((recentMiles(a) * 1.1) / 5) * 5)), M.min, M.max);

export function coachPlanFor(c) {
  const p = program(c); if (!p) return null;
  const e = current(c); if (!e) return null;
  const nx = c.sched[c.wi + 1];
  const plan = coachPlan(p, c.sex, e, nx?.type === 'meet' && nx.meet.champ);
  // a good coach builds a new runner's mileage up gradually
  if (plan.focus !== 'recovery') plan.miles = rampTo(c.ath, plan.miles, MILES.college);
  // on the track, hill and trail days become track sessions
  if (c.part === 'track' && ['hills', 'terrain'].includes(plan.focus)) plan.focus = 'track';
  return plan;
}

// The season's programme strengths, plus `base`: what a typical roster at your
// programme is worth, so your team is ranked by how much better (or worse) it is.
function ensureCol(c) {
  if (!c.col || c.col.season !== c.season) c.col = { season: c.season, str: seasonStrengths(c.seed, c.season, c.sex), adj: {} };
  const p = program(c);
  if (p && (c.col.base == null || c.col.baseFor !== p.id)) { c.col.base = rosterStrength(programRoster(c.seed, p, c.sex, c.season)); c.col.baseFor = p.id; }
  return c.col;
}
export function collegePoll(c) {
  const col = ensureCol(c);
  const wk = c.phase ? 1 : c.sched[Math.min(c.wi, c.sched.length - 1)]?.week ?? 1;
  const grown = (wk - 1) * DRIFT;
  const mine = col.str[c.prog] + rosterStrength([...(c.ath.injury || c.redshirt ? [] : [c.ath]), ...c.mates]) - (col.base ?? 0) - grown;
  const rows = programsFor(c.sex).map((p) => ({ id: p.id, name: p.name, colors: p.colors, me: p.id === c.prog, pts: (p.id === c.prog ? mine : col.str[p.id]) + (col.adj[p.id] || 0) }));
  rows.sort((a, b) => b.pts - a.pts);
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}
export const pollRank = (c, id = c.prog) => collegePoll(c).find((r) => r.id === id)?.rank ?? 99;

// --- the week ----------------------------------------------------------------
const EVENTS = [
  { p: 0.05, t: 'A great session on Tuesday. Coach says you looked strong.', f: (a) => { a.morale = clamp(a.morale + 0.1, 0, 1); }, k: 'good' },
  { p: 0.04, t: 'You picked up a cold and felt flat all week.', f: (a) => { a.fatigue += 0.25; a.fitness -= 0.03; }, k: 'bad' },
  { p: 0.035, t: 'Exams week. Less sleep, more stress.', f: (a) => { a.fatigue += 0.12; a.morale -= 0.05; }, k: 'bad', tiers: ['hs', 'college'] },
  { p: 0.04, t: 'Team pasta dinner. Everyone is buzzing for the next meet.', f: (a) => { a.morale = clamp(a.morale + 0.08, 0, 1); }, k: 'good', tiers: ['hs', 'college'] },
  { p: 0.03, t: 'New spikes arrived. They fit like they were made for you.', f: (a) => { a.morale = clamp(a.morale + 0.05, 0, 1); }, k: 'good' },
  { p: 0.03, t: 'A long run with the seniors turned into a race. You hung on.', f: (a) => { a.a.end += 0.3; a.fatigue += 0.08; }, k: 'good' },
  { p: 0.025, t: 'Altitude camp week. Thin air, big gains.', f: (a) => { a.a.end += 0.5; a.fatigue += 0.1; }, k: 'good', tiers: ['pro'] },
  { p: 0.03, t: 'The local paper ran a profile on you.', f: (a) => { a.morale = clamp(a.morale + 0.06, 0, 1); }, k: 'good', need: (a) => ovr(a.a) > 66 },
];

export function advanceWeek(c) {
  const rng = new RNG(c.seed + c.season * 101 + c.wi * 7);
  const e = current(c);
  const raceWeek = e.type === 'meet' && !meetSkipped(c, e);
  const a = c.ath;
  const tier = c.tier;
  const prog = program(c);
  const mods = prog ? trainingMods(prog, { redshirt: c.redshirt }) : {};
  // whether you can race this week is decided before the week's training (which counts injuries down or adds one)
  c.weekInjured = a.injury > 0;
  c.peak = Math.max(c.peak || 0, Math.round(ovr(a.a)));
  const before = { fit: a.fitness, fat: a.fatigue };
  const cp = prog ? coachPlanFor(c) : null;
  const r = trainWeek(a, { focus: c.plan.focus, miles: c.plan.miles, tier, rng, raceWeek, bias: mods.bias, riskMul: mods.riskMul, devMul: mods.devMul ?? 1 });
  const report = { gains: r.gains, injured: r.injured, events: [], fit: [before.fit, a.fitness], fat: [before.fat, a.fatigue] };
  if (r.injured) note(c, `Injured: ${rng.pick(['a strained calf', 'shin splints', 'a sore Achilles', 'a tight hamstring', 'a stress reaction in the foot'])}. Out ${r.injured} week${r.injured > 1 ? 's' : ''}.`, 'bad');
  for (const ev of EVENTS) {
    if (ev.tiers && !ev.tiers.includes(tier)) continue;
    if (ev.need && !ev.need(a)) continue;
    if (rng.chance(ev.p)) { ev.f(a); note(c, ev.t, ev.k); report.events.push(ev.t); break; }
  }
  // college life: the team's culture, being far from home, a campus job if you have no scholarship
  if (prog) {
    a.morale += CULTURE[prog.culture].morale;
    if (c.season === c.colStart) a.morale += distanceFromHome(c.region, prog).morale;
    if (c.schol === 'none') a.fatigue += 0.035; else if (c.schol === 'partial') a.fatigue += 0.012;
    if (cp && cp.focus === c.plan.focus && Math.abs(cp.miles - c.plan.miles) <= 5) { a.morale += 0.012; report.coach = true; }
  }
  a.fatigue = clamp(a.fatigue, 0, 1.6); a.fitness = clamp(a.fitness, 0, 1.3); a.morale = clamp(a.morale, 0, 1);
  c.formHist.push({ s: c.season, w: e.week, ...(c.part === 'track' ? { t: 1 } : {}), fit: +a.fitness.toFixed(3), fat: +a.fatigue.toFixed(3), f: +freshness(a).toFixed(4) });
  if (c.formHist.length > 16) c.formHist.shift();
  // everyone else trains too
  const foci = ['base', 'threshold', 'intervals', 'hills', 'base', 'speed', 'terrain'];
  for (const m of c.mates) trainWeek(m, { focus: rng.pick(foci), miles: MILES[tier].def, tier, rng, devMul: 0.9 * (mods.devMul ?? 1), bias: mods.bias, riskMul: mods.riskMul ?? 1 });
  for (const rv of c.rivals) trainWeek(rv.ath, { focus: rng.pick(foci), miles: MILES[tier].def * 1.05, tier, rng, devMul: 1.05 });
  return report;
}

export function nextWeek(c) {
  // coaches read the results every week
  const e = current(c);
  const entry = e?.type === 'meet' ? c.results[c.season + ':' + e.meet.key] : null;
  c.news = c.tier === 'hs' ? R.recruitWeek(c, entry) : [];
  c.wi++;
  if (c.wi >= c.sched.length) return 'season-end';
  return 'ok';
}

// --- meets -------------------------------------------------------------------
export function myTeamForRace(c, meet) {
  if (c.tier === 'pro' && meet?.clubs) return c.team;
  if (c.tier === 'pro') return { id: 'tME', name: 'United States', short: 'USA', colors: ['#0a3161', '#ffffff'], kitStyle: 'band' };
  return c.team;
}
const UNATTACHED = { id: 'open', name: 'Unattached', short: 'UNA', colors: ['#6b7280', '#e5e7eb'], kitStyle: 'band' };

// Who runs for you at this meet, and whether you do.
export function squadFor(c, meet, { injured = c.weekInjured ?? c.ath.injury > 0 } = {}) {
  const me = c.ath;
  if (c.tier !== 'college') {
    const n = c.tier === 'pro' ? 5 : 6;
    const mates = c.mates.filter((m) => !m.injury).sort((x, y) => ovr(y.a) - ovr(x.a)).slice(0, n);
    return injured ? { runs: false, why: 'injured', athletes: mates } : { runs: true, athletes: [me, ...mates] };
  }
  const chart = depthChart(c).filter((x) => !(x.me && injured));
  const mates = chart.filter((x) => !x.me).map((x) => x.ath);
  const top7 = chart.slice(0, 7);
  // qualified for nationals on your own: you go, the team stays home
  if (meet.needs && c.qual[meet.needs + 'How'] === 'indiv') return injured ? { runs: false, why: 'injured', athletes: [] } : { runs: true, athletes: [me], indiv: true };
  if (injured) return { runs: false, why: 'injured', athletes: mates.slice(0, 7) };
  if (c.redshirt) return meet.open ? { runs: true, unattached: true, athletes: mates.slice(0, 7) } : { runs: false, why: 'redshirt', athletes: mates.slice(0, 7) };
  if (top7.some((x) => x.me)) return { runs: true, athletes: top7.map((x) => x.ath) };
  if (meet.open) return { runs: true, athletes: [...top7.map((x) => x.ath), me] };
  return { runs: false, why: 'not-selected', athletes: top7.map((x) => x.ath) };
}

export function buildMeet(c, meet) {
  if (meet.track) return T.buildTrackRace(c, meet); // a track meet: your next event (see track.js for doubles)
  const rng = new RNG(c.seed + c.season * 1009 + c.wi * 31 + 7);
  const divKey = divFor(c.tier, c.sex);
  const course = courseById(meet.course);
  const dist = meet.champDist && c.sex === 'M' ? 10000 : raceDistance(course, divKey);
  const level = BASE_LEVEL[c.tier] + meet.lvl;
  const team = myTeamForRace(c, meet);
  const me = c.ath;
  const sq = squadFor(c, meet);
  const out = !sq.runs;
  const extra = { me: { freshness: freshness(me), dayForm: dayFormRoll(rng, me) + (me.morale - 0.6) * 0.01 } };
  c.raceForm = out ? null : { f: extra.me.freshness, fit: me.fitness, fat: me.fatigue };
  c.raceWhy = sq.why || (sq.unattached ? 'unattached' : sq.indiv ? 'indiv' : null);
  const include = [];
  if (sq.unattached) {
    include.push({ team, athletes: sq.athletes });
    include.push({ team: UNATTACHED, athletes: [me], extra: { [me.id]: extra.me } });
  } else include.push({ team, athletes: sq.athletes, extra: { [me.id]: extra.me } });
  // rivals show up at the big ones
  if ((meet.big || meet.champ || meet.key === 'invite') && c.tier !== 'pro') {
    for (const rv of c.rivals) {
      if (meet.key === 'conf' && (c.tier === 'college' ? rv.team.conf !== c.team.conf : rv.team.region !== c.team.region)) continue;
      if (meet.key === 'regional' && c.tier === 'college' && rv.team.region !== c.team.region) continue;
      if (rv.team.id === team.id) continue;
      if (include.some((x) => x.team.id === rv.team.id)) { include.find((x) => x.team.id === rv.team.id).athletes.push(rv.ath); continue; }
      const mm = [];
      for (let k = 0; k < 6; k++) mm.push(makeAthlete(rng, { sex: c.sex, level: level - 1 - k * 1.5, age: rv.ath.age }));
      include.push({ team: rv.team, athletes: [rv.ath, ...mm] });
    }
  }
  if (c.tier === 'pro') for (const rv of c.rivals) {
    if (meet.clubs) continue;
    const ex = include.find((x) => x.team.id === rv.team.id);
    if (ex) ex.athletes.push(rv.ath); else include.push({ team: rv.team, athletes: [rv.ath, ...[0, 1, 2, 3, 4].map((k) => makeAthlete(rng, { sex: c.sex, level: level - k * 1.5, nation: rv.team.nation || null }))] });
  }
  const opts = {};
  const prog = program(c);
  if (prog && meet.pool) {
    opts.strength = ensureCol(c).str;
    if (meet.pool === 'conf') opts.only = confMembers(prog, c.sex);
    if (meet.pool === 'region') Object.assign(opts, regionPrefer(meet.region || prog.region, c.sex));
    if (meet.pool === 'best') { const poll = collegePoll(c); opts.strength = Object.fromEntries(poll.map((r) => [r.id, r.pts])); opts.best = true; }
  } else if (prog) opts.strength = ensureCol(c).str;
  const realTeams = include.filter((x) => x.team.id !== 'open').length;
  const nTeams = Math.max(1, meet.nTeams - realTeams);
  const field = makeField(rng, { divKey, nTeams, level, region: c.tier === 'hs' && !meet.big && meet.key !== 'nationals' ? c.region : null, include, clubs: meet.clubs, exclude: include.map((x) => x.team.id).concat(c.tier === 'pro' ? ['nUSA'] : []), ...opts });
  const race = new Race({ course, divKey, distance: dist, entrants: field.entrants, teams: field.teams, playerIds: out ? [] : [me.id], scoring: scoringFor(c.tier), meetName: meet.name });
  return race;
}

const WHY_LINE = {
  injured: 'You watched from the side with an injury.',
  redshirt: 'Redshirt year: you watched the team race and trained through.',
  'not-selected': 'Coach left you off the travel squad. You were not in the top seven.',
};

export function recordMeet(c, race, meet) {
  if (meet.track) { const out = T.recordTrackRace(c, race, meet, race.D); out.lines.push(...T.finishTrackMeet(c, meet).lines); return out; }
  const P = race.runners.find((r) => r.ath.id === 'me');
  const res = race.results();
  const teams = race.teamScores();
  const myT = myTeamForRace(c, meet).id;
  const tRes = teams.find((t) => t.teamId === myT);
  const entry = { s: c.season, tier: c.tier, year: c.year, week: current(c).week, meet: meet.name, key: meet.key, course: meet.course, dist: race.D, of: res.length, teamPlace: tRes?.place ?? null, teamScore: tRes?.score ?? null, teams: teams.length, win: res[0]?.r.time ?? null };
  const out = { lines: [] };
  if (P) {
    entry.place = P.place; entry.time = P.time;
    if (P.falls) entry.fell = P.falls;
    if (P.hurt && !c.ath.injury) {
      c.ath.injury = 1;
      out.lines.push(`You went down hard and twisted an ankle. Out a week.`);
      note(c, 'Fell in a race and twisted an ankle. Out a week.', 'bad');
    } else if (P.falls) out.lines.push(`You went down ${P.falls > 1 ? `${P.falls} times` : 'once'} and got back up. Grazed, nothing worse.`);
    if (c.raceWhy === 'unattached') entry.unattached = true;
    const prKey = `${meet.course}:${race.D}`;
    const prev = c.prs[prKey];
    if (!prev || P.time < prev.time) { c.prs[prKey] = { time: P.time, s: c.season, meet: meet.name }; if (prev) { out.lines.push(`Course PR at ${courseById(meet.course).name}: ${fmtTime(P.time)}, ${fmtTime(prev.time - P.time)} faster than before.`); out.pr = true; } }
    // race-day form and what it was worth
    if (c.raceForm) {
      const f = c.raceForm.f, L = formLabel(f), sec = formSeconds(f, race.D, c.sex, c.tier);
      entry.form = +f.toFixed(4);
      out.form = { f, label: L.label, sec };
      out.lines.push(`Race-day form: ${f >= 0 ? '+' : ''}${(f * 100).toFixed(1)}% (${L.label}), worth about ${Math.abs(sec)} s ${sec >= 0 ? 'in your favour' : 'against you'}.`);
      c.lastRaceForm = { ...c.raceForm, s: c.season, w: entry.week, meet: meet.name };
    }
    // where you finished on your own team
    if (c.tier === 'college' && tRes) {
      const k = tRes.runners.findIndex((x) => x.r.ath.id === 'me');
      if (k >= 0) out.lines.push(`${ordinal(k + 1)} runner for ${c.team.name}${k < 5 ? ' (a scorer)' : k < 7 ? ' (a displacer)' : ''}.`);
    }
    // morale
    const exp = expectedPlace(c, race);
    const delta = clamp((exp - P.place) / Math.max(4, exp), -0.6, 0.6);
    c.ath.morale = clamp(c.ath.morale + delta * 0.18, 0.1, 1);
    c.ath.a.iq = clamp(c.ath.a.iq + 0.35 * clamp((c.ath.pot + 4 - c.ath.a.iq) / 25, 0, 1), 1, 99);
    c.ath.fatigue = clamp(c.ath.fatigue + 0.12, 0, 1.6);
    // rivals
    for (const rv of c.rivals) {
      const Rr = race.runners.find((r) => r.ath.id === rv.ath.id);
      if (!Rr) continue;
      const h = (c.h2h[rv.ath.id] ||= { w: 0, l: 0 });
      if (P.place < Rr.place) { h.w++; out.lines.push(`You beat your rival ${fullName(rv.ath)} (${ordinal(Rr.place)}). Head to head: ${h.w}–${h.l}.`); }
      else { h.l++; out.lines.push(`${fullName(rv.ath)} beat you, finishing ${ordinal(Rr.place)}. Head to head: ${h.w}–${h.l}.`); }
    }
    // championships
    if (meet.champ) {
      const label = `${meet.champ} champion`;
      if (P.place <= 3) c.trophies.push({ s: c.season, tier: c.tier, title: `${meet.name}`, place: P.place, label: P.place === 1 ? label : `${ordinal(P.place)} at ${meet.name}` });
      if (P.place === 1) note(c, `${meet.name.toUpperCase().slice(0, 1) + meet.name.slice(1)}: you are the ${label.toLowerCase()}.`, 'good');
    }
  } else {
    entry.place = null; entry.why = c.raceWhy || 'injured';
    out.lines.push(WHY_LINE[entry.why] || WHY_LINE.injured);
  }
  if (meet.champ && tRes && tRes.place === 1) c.trophies.push({ s: c.season, tier: c.tier, title: meet.name, place: 1, team: true, label: `Team title, ${meet.name}` });
  if (c.tier === 'college') updatePoll(c, race, teams, myT);
  if (meet.qualify) {
    let how = null;
    const autoTeam = meet.qualify.teams && tRes && tRes.place <= meet.qualify.teams;
    if (autoTeam) how = 'team';
    else if (meet.qualify.atLarge && tRes && pollRank(c) <= meet.qualify.atLarge) how = 'atlarge';
    else if (P && !meet.qualify.atLarge && P.place <= meet.qualify.indiv) how = 'indiv';
    else if (P && meet.qualify.atLarge) {
      // individuals: the top few who are not on a qualifying team
      const poll = collegePoll(c);
      const inTeams = new Set(teams.filter((t) => t.place <= meet.qualify.teams || (poll.find((r) => r.id === t.teamId)?.rank ?? 99) <= meet.qualify.atLarge).map((t) => t.teamId));
      const ahead = res.filter((x) => x.place < P.place && !inTeams.has(x.r.teamId)).length;
      if (ahead < meet.qualify.indiv) how = 'indiv';
    }
    c.qual[meet.key] = !!how;
    c.qual[meet.key + 'How'] = how;
    const nextM = c.sched.find((x) => x.type === 'meet' && x.meet.needs === meet.key);
    if (nextM) out.lines.push(how === 'team' ? `The team qualified for the ${nextM.meet.name}.` : how === 'atlarge' ? `An at-large bid for the ${nextM.meet.name}: ${c.team.name} is ranked ${ordinal(pollRank(c))} nationally.` : how === 'indiv' ? `You qualified for the ${nextM.meet.name} as an individual.` : `Not enough to qualify for the ${nextM.meet.name}.`);
  }
  c.history.push(entry);
  c.results[c.season + ':' + meet.key] = entry;
  if (P) note(c, `${meet.name}: ${ordinal(P.place)} of ${res.length} in ${fmtTime(P.time)}${tRes ? `; team ${ordinal(tRes.place)}` : ''}.`, P.place <= 3 ? 'good' : '');
  else if (tRes) note(c, `${meet.name}: the team placed ${ordinal(tRes.place)}. ${WHY_LINE[entry.why] || ''}`);
  saveCareer(c);
  return out;
}

// teams that beat the teams ranked above them climb the poll
function updatePoll(c, race, teams, myT) {
  const col = ensureCol(c);
  const poll = collegePoll(c);
  const rank = Object.fromEntries(poll.map((r) => [r.id, r.rank]));
  const ranked = teams.filter((t) => rank[t.teamId]);
  const byPoll = [...ranked].sort((a, b) => rank[a.teamId] - rank[b.teamId]);
  ranked.forEach((t, i) => {
    const exp = byPoll.findIndex((x) => x.teamId === t.teamId);
    col.adj[t.teamId] = clamp((col.adj[t.teamId] || 0) + clamp(exp - i, -6, 6) * 0.06, -2, 2);
  });
}

function expectedPlace(c, race) {
  const mine = ovr(c.ath.a);
  return 1 + race.runners.filter((r) => r.ath.id !== 'me' && ovr(r.ath.a) > mine).length;
}

// --- seasons -----------------------------------------------------------------
export function seasonSummary(c) {
  // the cross country season, or (once it has started) the track season
  const rows = c.history.filter((h) => h.s === c.season && !!h.track === (c.part === 'track'));
  return rows;
}

export function endSeason(c) {
  // a decision still pending from an earlier call (e.g. after a reload): don't grow everyone a second time
  if (c.phase) return c.phase;
  const rng = new RNG(c.seed + c.season * 7919);
  offseasonGrowth(c.ath, rng);
  c.ath.injury = 0; // the summer heals
  for (const rv of c.rivals) offseasonGrowth(rv.ath, rng);
  c.news = [];
  if (c.tier === 'hs' && c.year === 3) c.news = R.earlyOffers(c);
  if (c.tier === 'hs' && c.year >= 4) { c.news = R.signingDay(c); return (c.phase = 'recruit'); }
  if (c.tier === 'college') {
    if (!c.redshirt) c.colSeasons = (c.colSeasons ?? c.year - 1) + 1;
    if (c.colSeasons >= 4) return (c.phase = 'pro-decision');
  }
  if (c.tier === 'pro' && c.ath.age >= 36) return (c.phase = 'retire');
  c.year++; c.season++;
  // roster turnover
  for (const m of c.mates) { offseasonGrowth(m, rng); m.yr = (m.yr || 1) + 1; }
  if (c.tier !== 'pro') {
    const leaving = c.mates.filter((m) => m.yr > 4);
    const fresh = c.tier === 'college' && program(c) ? programFreshmen(rng, program(c), c.sex, leaving.length) : makeMates(rng, c, leaving.length).map((m) => ((m.yr = 1), m));
    c.mates = c.mates.filter((m) => m.yr <= 4).concat(fresh);
    if (leaving.length) c.news.push(`${leaving.length} teammate${leaving.length > 1 ? 's' : ''} graduated: ${leaving.slice(0, 4).map(fullName).join(', ')}.`);
  }
  if (c.tier === 'college') {
    c.redshirt = false;
    c.col = { season: c.season, str: seasonStrengths(c.seed, c.season, c.sex), adj: {} };
    recenterRoster(c);
    return (c.phase = 'offseason');
  }
  startSeason(c);
  return 'next';
}

function startSeason(c) {
  c.part = 'xc';
  c.wi = 0;
  c.phase = null;
  c.weekInjured = null;
  c.qual = {};
  c.portal = null;
  c.sched = c.tier === 'college' && program(c) ? collegeCareerSchedule(program(c), c.season, c.sex) : seasonSchedule(c.tier, c.tier === 'college' ? c.team.region : c.region, c.season);
  if (c.tier === 'college') ensureCol(c);
  c.plan.miles = clamp(c.plan.miles, MILES[c.tier].min, MILES[c.tier].max);
  note(c, `Season ${c.season} begins. ${classLabel(c)} at ${c.team.name}.`, 'good');
  saveCareer(c);
}

// Programmes stay roughly where their reputation puts them: teammates still grow,
// but most of a roster's drift away from a typical one for the programme is undone
// each year (graduations, recruiting classes, coaching changes).
function recenterRoster(c) {
  const p = program(c); if (!p || !c.mates.length) return;
  const d = rosterStrength(c.mates) - rosterStrength(programRoster(c.seed, p, c.sex, c.season));
  const k = d * 0.75;
  for (const m of c.mates) for (const key of Object.keys(m.a)) m.a[key] = clamp(m.a[key] - k, 15, 99);
}

// --- recruiting, signing and the jump to college ------------------------------
// Offers you can sign (kept for older callers): programme teams with a scholarship label.
export function collegeOffers(c) {
  if (c.tier === 'hs' && c.year >= 4) R.signingDay(c);
  return R.signingOptions(c).map((o) => ({ ...programTeam(programById(o.pid), c.sex), progId: o.pid, schol: o.schol, walkOn: o.walkOn, scholarship: o.walkOn ? 'Walk-on tryout' : scholLabel(o.schol) }));
}

function joinProgram(c, p, schol) {
  c.prog = p.id;
  c.team = { ...programTeam(p, c.sex), kitStyle: 'stripe' };
  c.schol = schol;
  c.mates = programRoster(c.seed, p, c.sex, c.season);
  c.colStart = c.season;
  c.col = { season: c.season, str: seasonStrengths(c.seed, c.season, c.sex), adj: {} };
}

export function goToCollege(c, offer) {
  const rng = new RNG(c.seed + 4242);
  const p = programById(offer?.progId || offer?.pid || offer?.id) || PROGRAMS[PROGRAMS.length - 1];
  const sch = offer?.schol || (/^Full/.test(offer?.scholarship || '') ? 'full' : /^Partial/.test(offer?.scholarship || '') ? 'partial' : 'none');
  c.tier = 'college'; c.year = 1; c.season++;
  c.colSeasons = 0; c.redshirt = false; c.rsUsed = false; c.transfers = 0;
  joinProgram(c, p, sch);
  c.plan.miles = rampTo(c.ath, MILES.college.def, MILES.college);
  const rec = R.ensureRecruit(c);
  rec.signed = p.id; rec.committed = p.id;
  for (const rv of c.rivals) {
    let rp = programById(rv.commit);
    if (!rp || rp.id === p.id) rp = rng.pick(programsFor(c.sex).filter((x) => x.id !== p.id));
    rv.commit = rp.id;
    rv.team = programTeam(rp, c.sex);
  }
  note(c, `You signed with ${p.name}. ${offer?.walkOn ? 'A walk-on spot: earn your place.' : scholLabel(sch) + '.'}`, 'good');
  startSeason(c);
}

// --- between college seasons: stay, or enter the transfer portal -----------------
export function stayInSchool(c) {
  if (c.phase !== 'offseason' && c.phase !== 'portal') return false;
  startSeason(c);
  return true;
}

export function enterPortal(c) {
  if (c.phase !== 'offseason') return null;
  const spot = 1 + c.mates.filter((m) => ovr(m.a) > ovr(c.ath.a)).length;
  // your coach takes you back with your scholarship only if you were a key runner
  const back = spot <= 5 || c.schol === 'need' ? c.schol : c.schol === 'full' ? 'partial' : 'none';
  c.portal = { offers: R.portalOffers(c), back, spot };
  c.phase = 'portal';
  note(c, 'You entered the transfer portal.', '');
  saveCareer(c);
  return c.portal;
}

export function transferTo(c, pid) {
  if (c.phase !== 'portal' || !c.portal) return false;
  const o = c.portal.offers.find((x) => x.pid === pid);
  const p = programById(pid);
  if (!o || !p) return false;
  const from = c.team.name;
  joinProgram(c, p, o.schol);
  c.transfers = (c.transfers || 0) + 1;
  for (const rv of c.rivals) if (rv.team.id === p.id) { const alt = programsFor(c.sex).find((x) => x.id !== p.id && x.region === rv.team.region) || programsFor(c.sex).find((x) => x.id !== p.id); rv.team = programTeam(alt, c.sex); rv.commit = alt.id; }
  note(c, `Transferred from ${from} to ${p.name}. ${scholLabel(o.schol)}.`, 'good');
  startSeason(c);
  return true;
}

export function returnFromPortal(c) {
  if (c.phase !== 'portal' || !c.portal) return false;
  const was = c.schol;
  c.schol = c.portal.back;
  note(c, c.schol === was ? `${c.team.name} welcomed you back.` : `${c.team.name} took you back, but your scholarship went to someone else: ${scholLabel(c.schol).toLowerCase()} now.`, c.schol === was ? 'good' : 'bad');
  startSeason(c);
  return true;
}

// --- the senior ranks ---------------------------------------------------------
export function turnPro(c) {
  const rng = new RNG(c.seed + 9001);
  c.tier = 'pro'; c.year = 1; c.season++;
  c.redshirt = false;
  const club = PRO_CLUBS[Math.floor(rng.next() * PRO_CLUBS.length)];
  c.team = teamFromTuple(club, 'p');
  c.mates = makeMates(rng, c, 7);
  c.plan.miles = MILES.pro.def;
  c.rivals.forEach((rv, i) => { if (i > 0) { rv.ath.nation = ['KEN', 'ETH', 'GBR'][i - 1]; } });
  for (const rv of c.rivals) rv.team = rv.ath.nation && rv.ath.nation !== 'USA' ? { id: 'n' + rv.ath.nation, name: { KEN: 'Kenya', ETH: 'Ethiopia', GBR: 'Great Britain' }[rv.ath.nation], short: rv.ath.nation, colors: { KEN: ['#c8102e', '#111111'], ETH: ['#078930', '#fcdd09'], GBR: ['#012169', '#ffffff'] }[rv.ath.nation], nation: rv.ath.nation } : myTeamForRace(c);
  note(c, `You signed a professional contract with ${c.team.name}.`, 'good');
  startSeason(c);
}

export function proOffer(c) {
  const o = ovr(c.ath.a);
  const ncaa = c.history.filter((h) => h.tier === 'college' && h.key === 'nationals' && h.place);
  const best = ncaa.length ? Math.min(...ncaa.map((h) => h.place)) : 99;
  // an NCAA track final counts too: a top-eight finish is an All-American
  const tf = c.history.filter((h) => h.tier === 'college' && h.key === 'tncaa' && h.place);
  const trackBest = tf.length ? Math.min(...tf.map((h) => h.place)) : 99;
  return { sponsored: o >= 74 || best <= 15 || trackBest <= 8, best, trackBest, o };
}
