// Career mode: one athlete from freshman year through college to the senior ranks.

import { RNG, clamp, store, fmtTime, ordinal } from '../util.js';
import { makeAthlete, ovr, physiology, dayFormRoll, fullName, shortName } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { COURSES, courseById, raceDistance, DIVISIONS, courseStats } from '../data/courses.js';
import { HS_TEAMS, PRO_CLUBS } from '../data/names.js';
import { Race, meetForecast } from '../sim/race.js';
import { makeField, BASE_LEVEL, scoringFor, teamFromTuple } from './fields.js';
import { seasonSchedule, collegeCareerSchedule, DRIFT } from './schedule.js';
import { trainWeek, freshness, offseasonGrowth, MILES, ensureTrainingState, FOCUS, formLabel } from './training.js';
import * as B from './training.js'; // the body: niggles, injuries and rehab
import * as W from './workouts.js'; // weeks of real sessions, workouts and the season plan
import { PROGRAMS, programsFor, programById, programTeam, confMembers, regionPrefer, upgradeCareerIds, trainingMods, coachPlan, CULTURE, distanceFromHome, programRoster, programFreshmen, seasonStrengths, rosterStrength, scholLabel } from './programs.js';
import * as R from './recruiting.js';
import * as T from './track.js';
import { ratingOf, ratingLines, rateHistory } from './bests.js';
import * as RV from './rivals.js';
import { partHonours, honourText } from './awards.js';
import { markNew as markTour } from './tutorial.js';

export { recruitScore } from './recruiting.js';

const KEY = 'harrier.career';
export const loadCareer = () => { const c = store.get(KEY); return c ? migrateCareer(c) : null; };
// a coached athlete (coach mode) is a career inside the coach's save, which saves it (js/game/coach.js)
// Other modules can join in on meets: `field(c, meet, include, { divKey, team })` adds runners
// to a cross country field before it is filled; `recorded(c, race, meet, entry)` hears a result.
export const hooks = { field: null, recorded: null };
// an athlete in a shared career (js/game/mpCareer.js) is saved with the others, by the hook it sets
let sharedSave = null;
export const setSharedSave = (fn) => { sharedSave = fn; };
export const saveCareer = (c) => (c?.coached ? false : c?.mp ? !!sharedSave?.(c) : store.set(KEY, c));
export const deleteCareer = () => store.del(KEY);

export const ARCHETYPES = {
  balanced: { label: 'All-rounder', sub: 'Good at everything, great at nothing', mod: {} },
  grinder: { label: 'Grinder', sub: 'Strong all day, likes to push the pace', mod: { end: 4, con: 3, kck: -5, spd: -3 } },
  climber: { label: 'Climber', sub: 'Lives for the hills', mod: { hil: 8, end: 1, kck: -4, spd: -2 } },
  kicker: { label: 'Kicker', sub: 'Sits in and kicks', mod: { kck: 9, spd: 5, end: -3, con: -3 } },
  mudder: { label: 'Mudder', sub: 'Loves mud and bad weather', mod: { mud: 10, hil: 3, spd: -4, kck: -3 } },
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
  const seed = o.seed ?? (Math.random() * 1e9) | 0;
  const rng = new RNG(seed);
  const T = TALENT[o.talent];
  const ath = makeAthlete(rng, { sex: o.sex, level: T.lvl, tactic: o.tactic, first: o.first, last: o.last, age: 14, region: o.region });
  ath.id = 'me';
  for (const [k, d] of Object.entries(ARCHETYPES[o.archetype].mod)) ath.a[k] = clamp(ath.a[k] + d, 15, 99);
  ath.a.end = T.lvl + rng.range(-1, 1);
  ath.pot = Math.round(rng.range(T.pot[0], T.pot[1]));
  Object.assign(ath.look, o.look || {});
  ensureTrainingState(ath, 'hs');
  B.ensureBody(ath).part = 'xc';
  const school = { ...teamFromTuple(o.school, 'h'), region: o.region, kitStyle: 'sash' };
  const c = {
    v: 2, seed, ath, sex: o.sex, region: o.region, archetype: o.archetype, talent: o.talent,
    tier: 'hs', year: 1, season: 1, wi: 0, part: 'xc',
    team: school, mates: [],
    plan: { focus: 'base', miles: MILES.hs.def },
    sched: seasonSchedule('hs', o.region, 1),
    results: {}, qual: {}, prs: {}, history: [], trophies: [], log: [], h2h: {},
    rivals: [], exRivals: [], formHist: [], news: [],
    ...(o.coached ? { coached: true } : {}),
    ...(o.mp ? { mp: o.mp } : {}),
  };
  R.ensureRecruit(c);
  c.mates = makeMates(rng, c, 9);
  W.ensurePlan(c, { auto: true }); W.ensureWk(c); W.applyAuto(c);
  // rivals who grow up alongside you: one in your league, two more from your region, two from elsewhere
  RV.fillCast(c, rng);
  note(c, `First practice at ${school.name}.`, 'good');
  if (!c.coached && !c.mp) markTour(c); // a brand new career gets the training tour (not an athlete you coach, nor a shared career)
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
    W.ensurePlan(c); W.ensureWk(c); // saves from before workouts: the plan stays as it was
    if (!c.region || !HS_TEAMS[c.region]) c.region = c.team?.region && HS_TEAMS[c.team.region] ? c.team.region : 'Northeast';
    ensureTrainingState(c.ath, c.tier);
    c.ath.injury = Math.max(0, Math.round(+c.ath.injury || 0));
    B.ensureBody(c.ath); // saves from before niggles: an injury was only a number of weeks
    if (c.ath.body.part == null) c.ath.body.part = c.part || 'xc';
    for (const m of c.mates) ensureTrainingState(m, c.tier);
    for (const rv of c.rivals) if (rv?.ath) ensureTrainingState(rv.ath, c.tier);
    c.rivals = c.rivals.filter((rv) => rv && rv.ath && rv.team);
    R.ensureRecruit(c);
    T.ensureTrack(c); // saves from before the track season have none
    rateHistory(c.history, c.sex); // saves from before performance ratings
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
    RV.ensureRivals(c); // saves from before the cast of rivals: rivals are made on load
    c.v = 2;
  } catch (e) { console.error('career migration', e); }
  return c;
}

function makeMates(rng, c, n) {
  const base = c.tier === 'hs' ? BASE_LEVEL.hs - 2 : c.tier === 'college' ? BASE_LEVEL.college - 2 + ((c.team.prestige || 75) - 75) * 0.25 : BASE_LEVEL.pro - 3;
  const out = [];
  const book = new NameBook([c.ath, ...(c.mates || []), ...RV.active(c).map((rv) => rv.ath)]);
  for (let i = 0; i < n; i++) {
    const m = makeAthlete(rng, { sex: c.sex, level: base - i * 1.2 + rng.normal(0, 3), age: c.tier === 'hs' ? 14 + (i % 4) : 18 + (i % 4), nation: c.tier === 'pro' ? 'USA' : null, region: c.tier === 'hs' ? c.region : c.team?.region, tier: c.tier, book });
    m.yr = (i % 4) + 1;
    ensureTrainingState(m, c.tier);
    out.push(m);
  }
  return out;
}

export function note(c, text, kind = '') { c.log.unshift({ s: c.season, w: c.sched[c.wi]?.week ?? 0, text, kind }); c.log = c.log.slice(0, 60); }

export const current = (c) => c.sched[c.wi];
export function meetSkipped(c, e) { return e.type === 'meet' && ((e.meet.needs && !c.qual[e.meet.needs]) || !!c.skip?.[skipKey(c, e)]); }
// a meet a coach has chosen to skip (coach mode): its week is an ordinary training week
export const skipKey = (c, e) => `${c.season}:${c.part === 'track' ? c.track?.season || 'outdoor' : 'xc'}:${e.meet.key}`;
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
  const wk = thisWeek(c);
  trainWeek(a, { focus: c.plan.focus, miles: wk.miles, tier: c.tier, rng: new RNG(1), week: wk, bias: mods.bias, riskMul: 0, mode: trainMode(c) });
  W.sharpenWeek(a, trainMode(c) === 'run' ? wk : null);
  return formNow(a);
}

// This week's sessions from a plan: the preset, your swaps, race day and this week's decision.
export function thisWeek(c, plan = c.plan) {
  const e = current(c);
  const raceWeek = !!e && e.type === 'meet' && !meetSkipped(c, e);
  const wk = W.buildWeek(plan, { raceWeek, through: !!plan.through && !e?.meet?.champ });
  if (plan !== c.plan) return wk;
  W.weekDecision(c, wk);
  return W.decidedWeek(c, wk);
}
// Follow the coach's plan this week, if you've chosen to (`plan.auto`).
export function autoPlan(c) { return W.applyAuto(c, program(c) ? coachPlanFor(c) : null); }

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
  note(c, on ? 'You\'re redshirting this season. You race open meets unattached and keep a year of eligibility.' : 'Redshirt cancelled. You\'re back in the running for varsity.', 'good');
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
  { p: 0.04, t: 'Team pasta dinner. Good mood going into the next meet.', f: (a) => { a.morale = clamp(a.morale + 0.08, 0, 1); }, k: 'good', tiers: ['hs', 'college'] },
  { p: 0.03, t: 'New spikes came in. They fit perfectly.', f: (a) => { a.morale = clamp(a.morale + 0.05, 0, 1); }, k: 'good' },
  { p: 0.03, t: 'A long run with the seniors turned into a race. You hung on.', f: (a) => { a.a.end += 0.3; a.fatigue += 0.08; }, k: 'good' },
  { p: 0.025, t: 'A week at altitude camp. Hard going, but it pays off.', f: (a) => { a.a.end += 0.5; a.fatigue += 0.1; }, k: 'good', tiers: ['pro'] },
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
  syncBody(c);
  // whether you can race this week is decided before the week's training (which counts injuries down or adds one)
  c.weekOut = outThisWeek(c);
  c.weekInjured = !!c.weekOut;
  c.peak = Math.max(c.peak || 0, Math.round(ovr(a.a)));
  const before = { fit: a.fitness, fat: a.fatigue };
  const cp = prog ? coachPlanFor(c) : null;
  const report = { gains: {}, injured: 0, events: [], body: [] };
  if (a.injury > 0) rehab(c, report);
  else {
    // the week's load on each site is judged on the mileage and fatigue you bring into it
    const mode = trainMode(c);
    const wk = thisWeek(c);
    const inputs = B.bodyInputs(a, { miles: wk.miles, focus: c.plan.focus, tier, week: wk });
    const r = trainWeek(a, { focus: c.plan.focus, miles: wk.miles, tier, rng, week: wk, bias: mods.bias, riskMul: mods.riskMul, devMul: mods.devMul ?? 1, mode });
    report.gains = r.gains; report.src = r.src;
    bodyWeek(c, inputs, rng, report);
    W.careerWeek(c, { week: wk, train: r, rng, report, mode: mode === 'run' ? 'train' : mode });
  }
  if (a.injury > 0 && !report.workouts) W.careerWeek(c, { week: thisWeek(c), train: null, rng, report, mode: 'rest' });
  report.fit = [before.fit, a.fitness]; report.fat = [before.fat, a.fatigue];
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
  if (e?.type === 'meet') raceLoad(c, e);
  c.wi++;
  c.weeks = (c.weeks || 0) + 1; // weeks played, all told (a shared career uses it to tell when a turn is over)
  if (c.wi >= c.sched.length) { endPart(c); return 'season-end'; }
  autoPlan(c);
  return 'ok';
}

// --- the body: niggles, injuries and rehab ------------------------------------------
// The model is in training.js (sites, load, injury types and durations); this is the career's
// side of it: the coach, your choices, races and the diary. `ath.injury` stays the number of
// weeks out, as before, so everything that reads it keeps working.

// How a college coach's philosophy shows on the body: where the load lands (`siteMul`) and extra
// recovery each week (`rec`). Their overall injury risk, and the facilities, scale it all.
export const PHIL_NIGGLE = {
  mileage: { siteMul: { shin: 1.2, foot: 1.2, hip: 1.1 }, rec: 0, line: 'Big weeks load shins and feet.' },
  speed: { siteMul: { hamstring: 1.25, achilles: 1.15 }, rec: 0.05, line: 'Fast sessions load hamstrings and Achilles.' },
  strength: { siteMul: { achilles: 1.2, knee: 1.15 }, rec: 0, line: 'Hill circuits load Achilles and knees.' },
  balanced: { siteMul: {}, rec: 0.05, line: 'A mix of sessions spreads the load around.' },
  development: { siteMul: {}, rec: 0.2, line: 'Careful build-ups and easy days, so niggles settle faster.' },
};
export function bodyMods(c) {
  const p = program(c);
  const mods = p ? trainingMods(p, { redshirt: c.redshirt }) : {};
  const ph = p ? PHIL_NIGGLE[p.phil] || PHIL_NIGGLE.balanced : null;
  return { mul: (mods.riskMul ?? 1) * B.durability(c.ath) * (c.fragile ?? 1), siteMul: ph?.siteMul || {}, rec: ph?.rec || 0, line: ph?.line || null };
}

// Out this week? 'injured', 'resting' (a niggle), or null.
export function outThisWeek(c) {
  if (c.ath.injury > 0) return 'injured';
  return c.ath.body?.mode === 'rest' ? 'resting' : null;
}
export const trainMode = (c) => (c.ath.body?.mode === 'rest' ? 'rest' : c.ath.body?.mode === 'cross' ? 'cross' : 'run');
const partOf = (c) => c.part || 'xc';

// Keep the body in step with `ath.injury`, which other code (the summer, the winter break,
// older saves) sets directly.
export function syncBody(c) {
  const a = c.ath, b = B.ensureBody(a);
  if (b.part == null) b.part = partOf(c);
  if (b.part !== partOf(c)) {
    // the winter break between cross country and track: most of it settles
    b.part = partOf(c);
    for (const s of Object.keys(b.load)) b.load[s] *= 0.4;
    B.recoverBody(a, 0);
    b.flare = null; b.asked = {}; b.back = null; b.mode = 'train'; b.modeSite = null;
  }
  if (b.inj) {
    if (!(a.injury > 0)) endInjury(c, { quiet: true });
    else if (Math.ceil(b.inj.left - 1e-6) !== a.injury) b.inj.left = a.injury;
  }
  return b;
}

// The ground and the hills: how much a course loads knees (downhill) and shins and feet (hard).
export function courseGround(course) {
  if (!course || course.track || !course.elev) return { downhill: 0, hard: 0 };
  const st = courseStats(course);
  let firm = 0;
  for (const s of course.s || []) if (['paved', 'gravel', 'dirt'].includes(s[3])) firm += s[1] - s[0];
  const downhill = clamp((st.perKm - 8) / 10, 0, 2);
  const hard = clamp(1 - (course.mud ?? 0.3) * 2.5, 0, 1) * (0.6 + 0.4 * clamp(firm / course.lap, 0, 1));
  return { downhill: +downhill.toFixed(2), hard: +hard.toFixed(2) };
}

// A week's load and recovery on athlete `a` (c.ath, or a copy for a forecast).
function weekLoad(c, a, inputs, rng) {
  const b = B.ensureBody(a), m = bodyMods(c);
  const start = { ...b.load };
  const mode = b.mode, ms = b.modeSite;
  const skip = {}, extra = {};
  if (mode === 'rest') { for (const s of Object.keys(B.SITES)) skip[s] = 0; extra.all = 1.0; if (ms) extra[ms] = 0.5; }
  if (mode === 'cross') { for (const s of Object.keys(B.SITES)) skip[s] = s === ms ? 0 : 0.3; if (ms) extra[ms] = 0.4; }
  B.applyLoad(a, inputs, { mul: m.mul, siteMul: m.siteMul, skip, rng });
  B.recoverBody(a, B.weeklyRecovery(a, { focus: c.plan.focus, miles: c.plan.miles, tier: c.tier, week: thisWeek(c) }) + m.rec, extra);
  const bk = b.back;
  const fragile = bk && bk.site && bk.s === c.season && bk.part === partOf(c) && c.wi - bk.wi <= 6 ? bk : null;
  return { start, fragile, ch: B.injuryChances(a, { start, mode, modeSite: ms, fragile }) };
}

// After a training week: load, recovery, and whether a flaring site gives way.
function bodyWeek(c, inputs, rng, report) {
  const a = c.ath, b = a.body;
  const { ch, fragile } = weekLoad(c, a, inputs, rng);
  for (const s of Object.keys(ch).sort((x, y) => b.load[y] - b.load[x])) {
    if (!rng.chance(ch[s])) continue;
    const re = fragile?.site === s;
    const type = B.injuryType(a, s, rng);
    const inj = injure(c, type, rng, { site: s, sev: clamp((b.load[s] - 3) / 2.5, 0, 1) + (re ? 0.2 : 0), cause: re ? 'early' : B.topCauses(a, s, 1)[0] || null, re });
    report.injured = inj.total; report.injury = inj;
    report.body.push({ t: `Injured: ${injuryLine(c, inj)}. Out about ${inj.total} week${inj.total > 1 ? 's' : ''}. Pick a rehab plan.`, k: 'bad' });
    return;
  }
  settle(c, report);
  checkFlare(c, report);
}

// One injured week under the rehab plan you chose.
function rehab(c, report) {
  const a = c.ath, b = a.body, inj = b.inj;
  const plan = B.REHAB[inj.plan] ? inj.plan : 'rest';
  if (plan === 'physio') {
    const cost = physioCost(c);
    a.morale = clamp(a.morale - cost.morale, 0, 1);
    a.fatigue = clamp(a.fatigue + cost.fat, 0, 1.6);
    if (cost.cash) b.spent = (b.spent || 0) + cost.cash;
  }
  inj.plans = { ...(inj.plans || {}), [plan]: (inj.plans?.[plan] || 0) + 1 };
  B.rehabWeek(a, { tier: c.tier, miles: c.plan.miles });
  const label = B.INJURIES[inj.type].label;
  if (a.injury <= 0) { endInjury(c); report.healed = true; report.body.push({ t: `${label} has healed. Back running next week, building up slowly.`, k: 'good' }); }
  else report.body.push({ t: `${label}: a week of ${B.REHAB[plan].doing}. About ${a.injury} week${a.injury > 1 ? 's' : ''} to go.` });
}

function injuryLine(c, inj) {
  const where = inj.site ? B.siteName(c.ath, inj.site) : '';
  return `${B.injuryName(inj.type)}${where ? ` (${where})` : ''}${inj.re ? ', again' : ''}${inj.cause ? `, from ${B.CAUSES[inj.cause] || inj.cause}` : ''}`;
}

// Start an injury of `type`. Returns it.
export function injure(c, type, rng, { site = B.INJURIES[type]?.site ?? null, sev = 0.5, cause = null, re = false } = {}) {
  const a = c.ath, b = B.ensureBody(a);
  if (!B.INJURIES[type]) type = 'knock';
  if (type === 'ankle') b.ankleSide = rng.chance(0.5) ? 'left' : 'right';
  let weeks = B.injuryWeeks(type, sev, rng);
  if (re) weeks = Math.min(B.INJURIES[type].max, weeks + 1); // it goes again, and takes a little longer
  const side = site === 'ankle' ? b.ankleSide : site ? b.side[site] || 'left' : null;
  const inj = { id: `${c.season}.${partOf(c)}.${c.wi}.${type}`, type, site, side, left: weeks, total: weeks, done: 0, plan: 'rest', chosen: false, cause, re, s: c.season };
  b.inj = inj; a.injury = weeks;
  b.flare = null; b.mode = 'train'; b.modeSite = null;
  if (B.SITES[site]) b.asked[site] = B.NIGGLE_MAX;
  b.hist.push({ id: inj.id, kind: 'injury', s: c.season, part: partOf(c), tier: c.tier, w: current(c)?.week ?? 0, type, site, side, weeks, cause, re, out: null, plans: null, early: 0 });
  if (b.hist.length > 80) b.hist.splice(0, b.hist.length - 80);
  note(c, `Injured: ${injuryLine(c, inj)}. Out about ${weeks} week${weeks > 1 ? 's' : ''}.`, 'bad');
  return inj;
}

// The injury is over: healed, or you came back `early` weeks before it was.
function endInjury(c, { quiet = false, early = 0 } = {}) {
  const a = c.ath, b = a.body, inj = b.inj;
  if (!inj) return;
  const h = b.hist.find((x) => x.id === inj.id);
  if (h) { h.out = inj.done || 0; h.plans = inj.plans || null; h.early = early; }
  const site = inj.site;
  b.inj = null; a.injury = 0;
  if (quiet) return;
  b.back = { site, type: inj.type, early, s: c.season, part: partOf(c), wi: c.wi };
  // the rehab included a return to running: the comeback isn't judged as a jump from zero
  const floor = Math.round(c.plan.miles * 0.75);
  a.miHist = (a.miHist || []).map((x) => Math.max(x, floor));
  const label = B.injuryName(inj.type);
  if (B.SITES[site]) {
    b.load[site] = Math.max(b.load[site], early ? Math.min(4.5, 2.5 + 0.6 * early) : 1.5);
    if (early) { (b.cause[site] ||= {}).early = 1; b.asked[site] = B.niggleLevel(b.load[site]); }
    else delete b.asked[site];
  }
  if (early) note(c, `Back running ${early} week${early > 1 ? 's' : ''} early from ${label}. The ${site ? B.siteName(a, site) : 'injury'} isn't healed, so it can go again, and the first races back are slower.`, 'bad');
  else note(c, `Back running after ${label}. Build up slowly. The first races back are a little slower.`, 'good');
}

// Sites that have calmed down: forget the old warnings, and go back to full training.
function settle(c, report) {
  const a = c.ath, b = a.body;
  for (const s of Object.keys(B.SITES)) if (b.load[s] < 2) delete b.asked[s];
  if (b.flare && b.load[b.flare.site] < 3) b.flare = null;
  if (b.modeSite && b.load[b.modeSite] < 1) {
    if (b.mode !== 'train') {
      const t = `Your ${B.siteName(a, b.modeSite)} has settled. Back to full training.`;
      note(c, t, 'good'); report?.body.push({ t, k: 'good' });
    }
    b.mode = 'train'; b.modeSite = null;
  }
}

// A site reaching 3 (or getting worse after you chose to train through it) asks for a decision.
function checkFlare(c, report) {
  const a = c.ath, b = a.body;
  if (a.injury > 0) return;
  let worst = null;
  for (const s of Object.keys(B.SITES)) {
    const L = B.niggleLevel(b.load[s]);
    if (L < 3 || L <= (b.asked[s] || 0) || (b.mode !== 'train' && s === b.modeSite)) continue;
    if (!worst || b.load[s] > b.load[worst]) worst = s;
  }
  if (!worst) return;
  const L = B.niggleLevel(b.load[worst]);
  const why = B.topCauses(a, worst, 2).map((k) => B.CAUSES[k] || k);
  b.asked[worst] = L;
  // still waiting on your decision about this one: it just got worse
  const open = b.flare?.site === worst ? [...b.hist].reverse().find((x) => x.kind === 'niggle' && x.site === worst && x.choice == null) : null;
  b.flare = { site: worst, level: L, s: c.season, wi: c.wi };
  if (open) {
    open.level = L; open.why = why;
    const t = `Your ${B.siteName(a, worst)} got worse, ${L} of 5 now.`;
    note(c, t, 'bad'); report?.body.push({ t, k: 'bad' });
    return;
  }
  b.hist.push({ kind: 'niggle', s: c.season, part: partOf(c), tier: c.tier, w: current(c)?.week ?? 0, site: worst, side: b.side[worst] || 'left', level: L, why, choice: null });
  if (b.hist.length > 80) b.hist.splice(0, b.hist.length - 80);
  const t = `Your ${B.siteName(a, worst)} is ${B.NIGGLE_WORD[L]}, ${L} of 5${why.length ? `, from ${why.join(' and ')}` : ''}. Rest it, cross-train or train through it?`;
  note(c, t, 'bad');
  report?.body.push({ t, k: 'bad' });
}

// After a meet: the races you ran load the body (spikes, downhills, hard ground, back-to-back weeks, falls).
function raceLoad(c, e) {
  const a = c.ath, b = B.ensureBody(a);
  const trk = partOf(c) === 'track';
  const rows = c.history.filter((h) => h.s === c.season && h.key === e.meet.key && h.week === e.week && h.place && !!h.track === trk);
  if (!rows.length) return;
  const prev = c.history.some((h) => h.s === c.season && h.place && !!h.track === trk && h.week === e.week - 1);
  const m = bodyMods(c);
  const ground = trk ? {} : courseGround(courseById(e.meet.course));
  const rng = new RNG(c.seed + c.season * 53 + c.wi * 3);
  rows.forEach((h, i) => B.applyLoad(a, B.raceInputs({ track: trk, event: h.event || h.dist, ...ground, falls: h.fell || 0, b2b: prev || i > 0 }), { mul: m.mul, siteMul: m.siteMul, rng }));
  checkFlare(c);
  b.lastRace = { s: c.season, w: e.week };
}

// The summer heals (nearly) everything.
function summerBody(c) {
  const a = c.ath, b = B.ensureBody(a);
  if (b.inj) endInjury(c, { quiet: true });
  for (const s of Object.keys(b.load)) b.load[s] *= 0.2;
  B.recoverBody(a, 0);
  b.flare = null; b.asked = {}; b.back = null; b.mode = 'train'; b.modeSite = null; b.part = 'xc';
}

// --- your choices --------------------------------------------------------------
// A sore site: 'rest' it (no running, lose fitness, sit out races, clears fastest), 'cross'-train
// (keep about 70% of the aerobic work, heals slower) or 'train' through it (full training, risk).
export function setNiggleMode(c, mode, site) {
  if (!['train', 'cross', 'rest'].includes(mode)) return false;
  const a = c.ath, b = B.ensureBody(a);
  if (a.injury > 0) return false;
  site = site || b.flare?.site || b.modeSite || B.worstNiggle(a)?.site;
  if (!B.SITES[site]) { if (mode !== 'train') return false; b.mode = 'train'; b.modeSite = null; b.flare = null; saveCareer(c); return true; }
  const h = b.flare?.site === site ? [...b.hist].reverse().find((x) => x.kind === 'niggle' && x.site === site && x.choice == null) : null;
  if (h) h.choice = mode;
  b.mode = mode;
  b.modeSite = mode === 'train' && b.load[site] < 2 ? null : site;
  b.asked[site] = Math.max(b.asked[site] || 0, B.niggleLevel(b.load[site]));
  b.flare = null;
  const nm = B.siteName(a, site);
  note(c, mode === 'rest' ? `Resting your ${nm} until it settles.` : mode === 'cross' ? `Cross-training (pool and bike) while your ${nm} settles.` : `Training through your ${nm}.`, mode === 'train' ? 'bad' : '');
  saveCareer(c);
  return true;
}

// Injured: pick the rehab plan ('rest', 'cross' or 'physio'). It can change any week.
export function setRehab(c, plan) {
  const b = B.ensureBody(c.ath);
  if (!b.inj || !B.REHAB[plan]) return false;
  b.inj.plan = plan; b.inj.chosen = true;
  saveCareer(c);
  return true;
}

// Come back before it has healed. Returns the weeks early.
export function returnEarly(c) {
  const a = c.ath, b = B.ensureBody(a);
  if (!b.inj || !(a.injury > 0)) return 0;
  const early = a.injury;
  endInjury(c, { early });
  saveCareer(c);
  return early;
}

// What the physio costs: a week's campus-job (or part-time job) pay before you turn pro, money after.
export function physioCost(c) {
  if (c.tier === 'pro') {
    const sp = proOffer(c).sponsored;
    return { text: sp ? '$450 a week, half of it covered by your club' : '$450 a week out of your own pocket', cash: sp ? 225 : 450, morale: sp ? 0.01 : 0.04, fat: 0 };
  }
  return { text: c.tier === 'college' ? 'a week of campus-job pay each week, so extra shifts at the dining hall (a bit more tired and fed up)' : 'a week of part-time job pay each week, so extra shifts (a bit more tired and fed up)', cash: 0, morale: 0.03, fat: 0.04 };
}

// --- racing hurt -------------------------------------------------------------------
// A small cut to your critical speed when you race on a sore site, or in the first races back.
export function hurtPenalty(c) {
  const a = c.ath, b = a.body;
  if (!b || a.injury > 0) return null;
  let pen = 0;
  const why = [];
  const w = B.worstNiggle(a);
  if (w && w.level >= 2) { pen += 0.003 * (w.level - 1); why.push(`a ${B.NIGGLE_WORD[w.level]} ${B.siteName(a, w.site)} (${w.level} of 5)`); }
  const bk = b.back;
  if (bk && bk.s === c.season && bk.part === partOf(c) && c.wi - bk.wi <= 2) {
    pen += 0.004 + 0.003 * Math.min(3, bk.early || 0);
    const L = B.injuryName(bk.type);
    why.push(bk.early ? `${L} you came back from ${bk.early} week${bk.early > 1 ? 's' : ''} early` : `legs just back from ${L}`);
  }
  pen = Math.min(0.015, pen);
  return pen > 0 ? { pen: +pen.toFixed(4), why } : null;
}
export function applyRaceHurt(c, race) {
  const P = race?.runners?.find((r) => r.isPlayer && r.ath.id === 'me');
  c.raceHurt = null;
  if (!P) return race;
  const h = hurtPenalty(c);
  if (!h) return race;
  P.csPen = (P.csPen || 0) + h.pen;
  c.raceHurt = { pen: h.pen, why: h.why, s: c.season, wi: c.wi };
  race.log(`${shortName(c.ath)} is racing on ${h.why.join(' and ')}, about ${(h.pen * 100).toFixed(1)}% off their speed.`, 'info');
  return race;
}

// This week's chance of an injury on the current plan, and the site to watch. `mode` tries a
// niggle choice ('train', 'cross', 'rest') for the flaring site without making it.
export function weekRisk(c, plan = c.plan, { mode = null } = {}) {
  if (c.ath.injury > 0) return null;
  const a = JSON.parse(JSON.stringify(c.ath));
  const b = B.ensureBody(a);
  if (mode) { b.mode = mode; if (mode !== 'train') b.modeSite = b.flare?.site || b.modeSite || B.worstNiggle(a)?.site || null; }
  const wk = thisWeek(c, plan);
  const inputs = B.bodyInputs(a, { miles: wk.miles, focus: plan.focus, tier: c.tier, week: wk });
  const { start, ch } = weekLoad({ ...c, plan }, a, inputs, null);
  const p = B.totalChance(ch);
  let up = null;
  for (const s of Object.keys(B.SITES)) { const d = b.load[s] - start[s]; if (d > 0.05 && (!up || d > up.d)) up = { site: s, d, to: b.load[s] }; }
  const top = Object.keys(ch).sort((x, y) => ch[y] - ch[x])[0] || null;
  return { p, site: top, up: up ? { ...up, name: B.siteName(a, up.site), why: B.topCauses(a, up.site, 1).map((k) => B.CAUSES[k])[0] || null } : null };
}

// About how many weeks of resting or cross-training (on the current plan) until a site settles.
export function settleWeeks(c, mode, site) {
  const a = JSON.parse(JSON.stringify(c.ath));
  const b = B.ensureBody(a);
  b.mode = mode; b.modeSite = site;
  for (let w = 1; w <= 12; w++) {
    weekLoad(c, a, mode === 'rest' ? {} : B.bodyInputs(a, { miles: c.plan.miles, focus: c.plan.focus, tier: c.tier, week: W.buildWeek(c.plan) }), null);
    if (b.load[site] < 1) return w;
  }
  return 12;
}

// Injuries and flares, for the season summary (`s`, `part`) or the whole career.
export function bodyHistory(c, { s = null, part = null } = {}) {
  const b = B.ensureBody(c.ath);
  return b.hist.filter((h) => (s == null || h.s === s) && (part == null || (h.part || 'xc') === part));
}

// --- meets -------------------------------------------------------------------
export function myTeamForRace(c, meet) {
  if (c.tier === 'pro' && meet?.clubs) return c.team;
  if (c.tier === 'pro') return { id: 'tME', name: 'United States', short: 'USA', colors: ['#0a3161', '#ffffff'], kitStyle: 'band' };
  return c.team;
}
const UNATTACHED = { id: 'open', name: 'Unattached', short: 'UNA', colors: ['#6b7280', '#e5e7eb'], kitStyle: 'band' };

// Who runs for you at this meet, and whether you do.
// `why`: 'injured', or 'resting' a niggle (see outThisWeek)
export function squadFor(c, meet, { injured = c.weekInjured ?? c.ath.injury > 0, why = c.weekOut || 'injured' } = {}) {
  const me = c.ath;
  if (c.tier !== 'college') {
    const n = c.tier === 'pro' ? 5 : 6;
    const mates = c.mates.filter((m) => !m.injury).sort((x, y) => ovr(y.a) - ovr(x.a)).slice(0, n);
    return injured ? { runs: false, why, athletes: mates } : { runs: true, athletes: [me, ...mates] };
  }
  const chart = depthChart(c).filter((x) => !(x.me && injured));
  const mates = chart.filter((x) => !x.me).map((x) => x.ath);
  const top7 = chart.slice(0, 7);
  // qualified for nationals on your own: you go, the team stays home
  if (meet.needs && c.qual[meet.needs + 'How'] === 'indiv') return injured ? { runs: false, why, athletes: [] } : { runs: true, athletes: [me], indiv: true };
  if (injured) return { runs: false, why, athletes: mates.slice(0, 7) };
  if (c.redshirt) return meet.open ? { runs: true, unattached: true, athletes: mates.slice(0, 7) } : { runs: false, why: 'redshirt', athletes: mates.slice(0, 7) };
  if (top7.some((x) => x.me)) return { runs: true, athletes: top7.map((x) => x.ath) };
  if (meet.open) return { runs: true, athletes: [...top7.map((x) => x.ath), me] };
  return { runs: false, why: 'not-selected', athletes: top7.map((x) => x.ath) };
}

// the forecast for a cross country meet, the same in the preview and on race day
export const meetForecastFor = (c, meet) => (meet && !meet.track ? meetForecast(courseById(meet.course), c.seed + c.season * 7919, `${meet.key}:${meet.name}`) : null);

// Who runs for a career at a meet, and how they come into it: the squad, the teams to put in the
// field, and the athlete's form on the day (rolled from `rng`). Notes the form in the save.
export function meetEntry(c, meet, rng) {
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
  return { team, sq, out, include };
}

// `more`: other people's athletes in the same race (a shared career): [{ c, rng }]. Each one's
// athlete must have its own id. Same team, same team in the race; otherwise their own team.
// `players`: ids of runners the hooks put in the field who are raced by people, not the computer.
export function buildMeet(c, meet, { more = [], players = [] } = {}) {
  if (meet.track) return W.applyWarmup(c, applyRaceHurt(c, T.buildTrackRace(c, meet))); // a track meet: your next event (see track.js for doubles)
  const rng = new RNG(c.seed + c.season * 1009 + c.wi * 31 + 7);
  const divKey = divFor(c.tier, c.sex);
  const course = courseById(meet.course);
  const dist = meet.champDist && c.sex === 'M' ? 10000 : raceDistance(course, divKey);
  const level = BASE_LEVEL[c.tier] + meet.lvl;
  const me = c.ath;
  const { team, out, include } = meetEntry(c, meet, rng);
  const humans = [...(out ? [] : [me.id]), ...players]; // `players`: ids of other people in the race (a live league race)
  for (const o of more) {
    const en = meetEntry(o.c, meet, o.rng);
    if (!en.out) humans.push(o.c.ath.id);
    for (const x of en.include) {
      const same = include.find((y) => y.team.id === x.team.id);
      if (!same) { include.push(x); continue; }
      // a teammate: their athlete joins the team (their own squad stays at home)
      const mine = x.athletes.filter((a) => a === o.c.ath);
      for (const a of mine) if (!same.athletes.includes(a)) same.athletes.push(a);
      same.extra = { ...(same.extra || {}), ...(x.extra || {}) };
    }
  }
  const opts = {};
  const prog = program(c);
  if (prog && meet.pool) {
    opts.strength = ensureCol(c).str;
    if (meet.pool === 'conf') opts.only = confMembers(prog, c.sex);
    if (meet.pool === 'region') Object.assign(opts, regionPrefer(meet.region || prog.region, c.sex));
    if (meet.pool === 'best') { const poll = collegePoll(c); opts.strength = Object.fromEntries(poll.map((r) => [r.id, r.pts])); opts.best = true; }
  } else if (prog) opts.strength = ensureCol(c).str;
  // rivals turn up where they would really race, with their teams (see rivals.js)
  RV.includeXC(c, meet, include, rng, { divKey, level, strength: opts.strength || null, myTeam: team });
  hooks.field?.(c, meet, include, { divKey, team }); // friends in a league (js/game/league.js)
  const realTeams = include.filter((x) => x.team.id !== 'open' && !x.indiv).length; // a rival who qualified alone runs as an individual
  const nTeams = Math.max(1, meet.nTeams - realTeams);
  const field = makeField(rng, { divKey, nTeams, level, region: c.tier === 'hs' && !meet.big && meet.key !== 'nationals' ? c.region : null, include, clubs: meet.clubs, exclude: include.map((x) => x.team.id).concat(c.tier === 'pro' ? ['nUSA'] : []), ...opts });
  const race = new Race({ course, divKey, distance: dist, entrants: field.entrants, teams: field.teams, playerIds: humans, scoring: scoringFor(c.tier), meetName: meet.name, forecast: meetForecastFor(c, meet) || undefined });
  race.cseed = c.seed;
  return W.applyWarmup(c, applyRaceHurt(c, RV.tagRace(c, race)));
}

const WHY_LINE = {
  injured: 'You watched from the side with an injury.',
  resting: 'You rested a niggle and watched from the side.',
  redshirt: 'Redshirt year. You trained while the team raced.',
  'not-selected': 'Coach left you off the travel squad. You weren\'t in the top seven.',
};

export function recordMeet(c, race, meet) {
  if (meet.track) { const out = T.recordTrackRace(c, race, meet, race.ev ?? race.D); out.lines.push(...T.finishTrackMeet(c, meet).lines); return out; }
  const P = race.runners.find((r) => r.ath.id === 'me');
  const res = race.results();
  const teams = race.teamScores();
  const myT = myTeamForRace(c, meet).id;
  const tRes = teams.find((t) => t.teamId === myT);
  const entry = { s: c.season, tier: c.tier, year: c.year, week: current(c).week, meet: meet.name, key: meet.key, course: meet.course, dist: race.D, of: res.length, teamPlace: tRes?.place ?? null, teamScore: tRes?.score ?? null, teams: teams.length, win: res[0]?.r.time ?? null };
  const out = { lines: [] };
  const rvLines = RV.afterRace(c, race, meet); // rivals and the head-to-head
  if (P) {
    entry.place = P.place; entry.time = P.time;
    entry.rating = ratingOf(race, P); // performance rating (js/sim/rating.js)
    if (P.falls) entry.fell = P.falls;
    if (c.raceHurt && c.raceHurt.s === c.season && c.raceHurt.wi === c.wi) {
      const sec = formSeconds(c.raceHurt.pen, race.D, c.sex, c.tier);
      entry.hurt = +c.raceHurt.pen.toFixed(4);
      out.lines.push(`Racing on ${c.raceHurt.why.join(' and ')} cost you about ${sec} s.`);
    }
    if (P.hurt && !c.ath.injury) {
      const inj = injure(c, 'ankle', new RNG(c.seed + c.season * 131 + c.wi * 17), { cause: 'fall' });
      out.lines.push(`You went down hard and sprained your ${B.siteName(c.ath, 'ankle')}. Out about ${inj.total} week${inj.total > 1 ? 's' : ''}.`);
    } else if (P.falls) out.lines.push(`You went down ${P.falls > 1 ? `${P.falls} times` : 'once'} and got back up. Grazed, nothing worse.`);
    if (c.raceWhy === 'unattached') entry.unattached = true;
    const prKey = `${meet.course}:${race.D}`;
    const prev = c.prs[prKey];
    if (!prev || P.time < prev.time) { c.prs[prKey] = { time: P.time, s: c.season, meet: meet.name }; if (prev) { out.lines.push(`Course PR at ${courseById(meet.course).name}: ${fmtTime(P.time)}, ${fmtTime(prev.time - P.time)} faster than before.`); out.pr = true; } }
    out.lines.push(...ratingLines(c, entry));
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
    out.lines.push(...rvLines);
    // championships
    if (meet.champ) {
      const label = `${meet.champ} champion`;
      if (P.place <= 3) c.trophies.push({ s: c.season, tier: c.tier, title: `${meet.name}`, place: P.place, label: P.place === 1 ? label : `${ordinal(P.place)} at ${meet.name}` });
      if (P.place === 1) note(c, `${meet.name.toUpperCase().slice(0, 1) + meet.name.slice(1)}. You're the ${label.toLowerCase()}.`, 'good');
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
    if (nextM) out.lines.push(how === 'team' ? `The team qualified for the ${nextM.meet.name}.` : how === 'atlarge' ? `An at-large bid for the ${nextM.meet.name}, with ${c.team.name} ranked ${ordinal(pollRank(c))} nationally.` : how === 'indiv' ? `You qualified for the ${nextM.meet.name} as an individual.` : `Not enough to qualify for the ${nextM.meet.name}.`);
  }
  c.history.push(entry);
  hooks.recorded?.(c, race, meet, entry);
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
// The end of a season part (cross country, indoors, outdoors): the honours, in the diary,
// and the rivals' marks from the races you didn't see.
function endPart(c) {
  RV.endPart(c);
  const part = c.part !== 'track' ? 'xc' : T.isIndoorSeason(c) ? 'indoor' : 'outdoor';
  const hon = partHonours(c, c.season, part);
  if (hon.length) note(c, `Honours: ${hon.map((h) => honourText(h)).join('; ')}.`, 'good');
}
export function seasonSummary(c) {
  // the cross country season, or (once it has started) the track season
  const rows = c.history.filter((h) => h.s === c.season && !!h.track === (c.part === 'track') && (!h.track || !!h.indoor === T.isIndoorSeason(c)));
  return rows;
}

export function endSeason(c) {
  // a decision still pending from an earlier call (e.g. after a reload): don't grow everyone a second time
  if (c.phase) return c.phase;
  const rng = new RNG(c.seed + c.season * 7919);
  offseasonGrowth(c.ath, rng);
  c.ath.injury = 0; // the summer heals
  summerBody(c);
  for (const rv of c.rivals) offseasonGrowth(rv.ath, rng);
  const rvNews = RV.yearEnd(c, rng); // rivals stay near your level; some stop
  c.news = [...rvNews];
  if (c.tier === 'hs' && c.year === 3) c.news.push(...R.earlyOffers(c));
  if (c.tier === 'hs' && c.year >= 4) { c.news.push(...R.signingDay(c)); return (c.phase = 'recruit'); }
  if (c.tier === 'college') {
    if (!c.redshirt) c.colSeasons = (c.colSeasons ?? c.year - 1) + 1;
    if (c.colSeasons >= 4) return (c.phase = 'pro-decision');
  }
  if (c.tier === 'pro' && c.ath.age >= 36) return (c.phase = 'retire');
  c.year++; c.season++;
  c.news.push(...RV.fillNews(c, RV.fillCast(c, rng)));
  // roster turnover
  for (const m of c.mates) { offseasonGrowth(m, rng); m.yr = (m.yr || 1) + 1; }
  if (c.tier !== 'pro') {
    const leaving = c.mates.filter((m) => m.yr > 4);
    const fresh = c.tier === 'college' && program(c) ? programFreshmen(rng, program(c), c.sex, leaving.length, [c.ath, ...c.mates]) : makeMates(rng, c, leaving.length).map((m) => ((m.yr = 1), m));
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
  if (c.plan.auto) { c.ath.miHist = [1, 2, 3].map(() => W.baseMiles(c)); autoPlan(c); }
  c.plan.miles = clamp(c.plan.miles, MILES[c.tier].min, MILES[c.tier].max);
  // the summer builds you up to the season's starting mileage (so it doesn't count as a jump)
  c.ath.miHist = [c.plan.miles, c.plan.miles, c.plan.miles];
  c.weekOut = null;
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
  const rvNews = RV.toCollege(c, p); // where your high school rivals went, and new ones
  note(c, `You signed with ${p.name}. ${offer?.walkOn ? 'A walk-on spot. You\'ll have to earn your place.' : scholLabel(sch) + '.'}`, 'good');
  startSeason(c);
  for (const t of rvNews) note(c, t);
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
  note(c, c.schol === was ? `${c.team.name} welcomed you back.` : `${c.team.name} took you back, but your scholarship went to someone else. ${scholLabel(c.schol)} now.`, c.schol === was ? 'good' : 'bad');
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
  const rvNews = RV.toPro(c); // some college rivals stop; runners from abroad join the cast
  note(c, `You signed a professional contract with ${c.team.name}.`, 'good');
  startSeason(c);
  for (const t of rvNews) note(c, t);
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
