// Career mode: the week (training, and what else happened) and the body (niggles, injuries,
// rehab, racing hurt). career.js re-exports all of it.

import { RNG, clamp } from '../util.js';
import { ovr, shortName } from '../sim/athlete.js';
import { courseById, courseStats } from '../data/courses.js';
import { trainWeek, freshness, MILES } from './training.js';
import * as Body from './training.js';
import * as W from './workouts.js';
import * as R from './recruiting.js';
import { isIndoor } from './indoor.js';
import { meetKey } from './schedule.js';
import { lifeWeek, therapyCost, pay } from './proLife.js';
import { fameWeek, followWeek } from './followers.js';
import { chaseWeek } from './stillToDo.js';
import { ivyWeek } from './ivy.js';
import { stepUp } from './rivals.js';
import { CULTURE, distanceFromHome, lifeMorale } from './programs.js';
import {
  note, saveCareer, current, program, progMods, thisWeek, coachPlanFor, autoPlan, copyAth, proOffer, endPart, meetSkipped,
} from './career.js';

/**
 * @typedef {import('./career.js').Career} Career
 * @typedef {import('./career.js').Athlete} Athlete
 * @typedef {import('./career.js').Me} Me
 * @typedef {import('./career.js').Body} Body
 * @typedef {import('./career.js').BodyEvent} BodyEvent
 * @typedef {import('./career.js').Injury} Injury
 * @typedef {import('./career.js').Mood} Mood
 * @typedef {import('./career.js').Tier} Tier
 * @typedef {import('./career.js').Part} Part
 * @typedef {import('./career.js').Out} Out
 * @typedef {import('./career.js').Plan} Plan
 * @typedef {import('./career.js').Meet} Meet
 * @typedef {import('./career.js').Schol} Schol
 * @typedef {import('./career.js').NiggleMode} NiggleMode
 * @typedef {import('./career.js').RehabPlan} RehabPlan
 * @typedef {import('./career.js').RaceLike} RaceLike
 */

// the body: niggles, injuries and rehab (training.js), with its tables typed for lookups by name
export const B = {
  ...Body,
  /** @type {Record<string, {label:string, site:string|null, max:number}>} */
  INJURIES: Body.INJURIES,
  /** @type {Record<string, {name:string}>} */
  SITES: Body.SITES,
  /** @type {Record<string, string>} */
  CAUSES: Body.CAUSES,
  /** @type {Record<RehabPlan, {label:string, doing:string}>} */
  REHAB: Body.REHAB,
};
/** @param {string|null|undefined} s @returns {s is string} a site niggles build on */
const isSite = (s) => !!s && Object.hasOwn(B.SITES, s);
/** @param {string} k */
const cause = (k) => (Object.hasOwn(B.CAUSES, k) ? B.CAUSES[k] : undefined);
/** @param {Athlete} a */
const bodyOf = (a) => B.ensureBody(a);

// --- the week ----------------------------------------------------------------
/**
 * What a week did, for the week's page (workouts.js adds its sessions).
 * @typedef {{gains:Record<string, number>, injured:number, events:string[], body:import('./career.js').Line[],
 *   src?:import('./training.js').WeekResult['src'], injury?:Injury, healed?:boolean, coach?:boolean, fit?:number[], fat?:number[],
 *   workouts?:import('./workouts.js').Workout[], rival?:string}} WeekReport
 * @typedef {{p:number, t:string, f:(a:Athlete) => void, k:Mood, tiers?:Tier[], camp?:boolean, run?:boolean, need?:(a:Athlete) => boolean}} WeekEvent
 */
/** @param {number} d @returns {(a:Athlete) => void} */
const cheer = (d) => (a) => { a.morale = clamp(a.morale + d, 0, 1); };
/** @type {WeekEvent[]} */
const EVENTS = [
  { p: 0.05, t: 'Tuesday\'s session went really well.', f: cheer(0.1), k: 'good', run: true },
  {
    p: 0.04, t: 'You had a cold and felt flat all week.', f: (a) => { a.fatigue += 0.25; a.fitness -= 0.03; }, k: 'bad',
  },
  {
    p: 0.035, t: 'Exams this week, and not much sleep.', f: (a) => { a.fatigue += 0.12; a.morale -= 0.05; }, k: 'bad',
    tiers: ['hs', 'college'],
  },
  { p: 0.04, t: 'Pasta dinner at a teammate\'s house on Friday.', f: cheer(0.08), k: 'good', tiers: ['hs', 'college'] },
  { p: 0.03, t: 'Your new spikes came.', f: cheer(0.05), k: 'good' },
  {
    p: 0.03, t: 'The long run turned into a race. You hung on.', f: (a) => { Body.liftEnd(a, 0.3); a.fatigue += 0.08; },
    k: 'good', run: true,
  },
  {
    p: 0.025, t: 'You spent the week training at altitude.', f: (a) => { Body.liftEnd(a, 0.5); a.fatigue += 0.1; }, k: 'good',
    tiers: ['pro'], camp: true, run: true,
  },
  { p: 0.03, t: 'The local paper ran a profile on you.', f: cheer(0.06), k: 'good', need: (a) => ovr(a.a) > 66 },
];
const FOCI = ['base', 'threshold', 'intervals', 'hills', 'base', 'speed', 'terrain'];
/** @type {Partial<Record<Schol, number>>} a campus job when the scholarship doesn't cover it */
const JOB_FATIGUE = { none: 0.035, partial: 0.012 };

/** @param {Career} c @returns {WeekReport} */
export function advanceWeek(c) {
  const rng = new RNG(c.seed + c.season * 101 + c.wi * 7);
  const a = c.ath, mods = progMods(c), wkNo = current(c)?.week ?? 0;
  syncBody(c);
  // whether you can race this week is decided before the week's training (which counts injuries down or adds one)
  c.weekOut = outThisWeek(c);
  c.weekInjured = !!c.weekOut;
  c.weekHurt = c.weekOut ? null : hurtPenalty(c); // (and what you'd race it on: the week's training may be what puts you out again)
  c.peak = Math.max(c.peak ?? 0, Math.round(ovr(a.a)));
  const before = { fit: a.fitness, fat: a.fatigue }, ran = !c.weekOut && trainMode(c) === 'run';
  const cp = coachPlanFor(c);
  /** @type {WeekReport} */
  const report = { gains: {}, injured: 0, events: [], body: [] };
  if (a.injury > 0) rehab(c, report);
  else trainedWeek(c, rng, mods, report);
  if (a.injury > 0 && !report.workouts) W.careerWeek(c, { week: thisWeek(c), train: null, rng, report, mode: 'rest' });
  report.fit = [before.fit, a.fitness]; report.fat = [before.fat, a.fatigue];
  // (a pro who runs their own winter pays for a camp instead of being sent to one)
  const own = !!c.pro && c.part !== 'track';
  const ev = EVENTS.find((x) => !(own && x.camp) && (ran || !x.run) && (!x.tiers || x.tiers.includes(c.tier)) && (!x.need || x.need(a)) && rng.chance(x.p));
  if (ev) { ev.f(a); note(c, ev.t, ev.k); report.events.push(ev.t); }
  collegeLife(c, cp, report);
  const e = current(c);
  const goes = e?.type === 'meet' && !c.weekOut && !meetSkipped(c, e) ? e.meet : null;
  lifeWeek(c, goes); fameWeek(c, goes);
  a.fatigue = clamp(a.fatigue, 0, 1.6); a.fitness = clamp(a.fitness, 0, 1.3); a.morale = clamp(a.morale, 0, 1);
  // (indoor weeks marked: the indoor and outdoor calendars both count from week 1, and the form chart finds races by week)
  const t = c.part === 'track' ? { t: /** @type {const} */ (1), ...(isIndoor(c) ? { i: /** @type {const} */ (1) } : {}) } : {};
  c.formHist.push({
    s: c.season, w: wkNo, ...t, fit: +a.fitness.toFixed(3), fat: +a.fatigue.toFixed(3), f: +freshness(a).toFixed(4),
  });
  if (c.formHist.length > 16) c.formHist.shift();
  // everyone else trains too
  const miles = MILES[c.tier].def, tier = c.tier, devMul = 0.9 * (mods.devMul ?? 1);
  for (const m of c.mates) {
    trainWeek(m, { focus: rng.pick(FOCI), miles, tier, rng, devMul, bias: mods.bias, riskMul: mods.riskMul ?? 1 });
  }
  for (const rv of c.rivals) trainWeek(rv.ath, { focus: rng.pick(FOCI), miles: miles * 1.05, tier, rng, devMul: 1.05, life: true });
  return report;
}
// A week of training (not injured): the week's load on each site is judged on the mileage and
// fatigue you bring into it.
/** @param {Career} c @param {RNG} rng @param {ReturnType<typeof progMods>} mods @param {WeekReport} report */
function trainedWeek(c, rng, mods, report) {
  const a = c.ath, mode = trainMode(c), wk = thisWeek(c), focus = c.plan.focus, tier = c.tier, miles = wk.miles;
  const inputs = B.bodyInputs(a, { miles, focus, tier, week: wk });
  const r = trainWeek(a, {
    focus, miles, tier, rng, week: wk, bias: mods.bias, riskMul: mods.riskMul, devMul: mods.devMul ?? 1, mode, life: true,
  });
  report.gains = r.gains; report.src = r.src;
  bodyWeek(c, inputs, rng, report);
  W.careerWeek(c, { week: wk, train: r, rng, report, mode: mode === 'run' ? 'train' : mode });
}
// college life: the team's culture, campus life, the classes (a harder school is a heavier load, and a
// little more pride), being far from home, a campus job if you have no scholarship, and doing what the
// coach asked
/** @param {Career} c @param {{focus:string, miles:number}|null} cp the coach's plan @param {WeekReport} report */
function collegeLife(c, cp, report) {
  const prog = program(c), a = c.ath;
  if (!prog) return;
  a.morale += CULTURE[/** @type {keyof typeof CULTURE} */ (prog.culture)].morale + lifeMorale(prog)
    + (prog.acad - 75) * 0.0001;
  a.fatigue += Math.max(0, prog.acad - 75) * 0.0003;
  if (c.season === c.colStart) a.morale += distanceFromHome(c.region, prog).morale;
  a.fatigue += (c.schol && JOB_FATIGUE[c.schol]) ?? 0;
  if (cp?.focus === c.plan.focus && Math.abs(cp.miles - c.plan.miles) <= 5) { a.morale += 0.012; report.coach = true; }
}

/** a rash from a flooded meet (ivy.js), in the news and the log @param {Career} c */
function itching(c) {
  const last = c.wi + 1 >= c.sched.length, say = (/** @type {number} */ wi) => ivyWeek(c, { wi, last, tired: (id) => { if (id === 'me') c.ath.fatigue += 0.05; } }), at = c.ivy?.at === c.wi;
  const L = at && !last ? [] : say(at ? c.wi + 1 : c.wi);
  if (L[0]) note(c, L[0]);
  return L;
}
/** @param {Career} c @returns {'ok'|'season-end'} */
export function nextWeek(c) {
  // coaches read the results every week
  const e = current(c);
  const meet = e?.type === 'meet' ? e : null;
  c.news = c.tier === 'hs' ? R.recruitWeek(c, meet ? c.results[c.season + ':' + meet.meet.key] : null) : [];
  const done = meet ? chaseWeek(c) : '';
  if (done) { c.news.push(done); note(c, done, 'good'); }
  if (meet) raceLoad(c, meet);
  c.news.push(...followWeek(c), ...itching(c), ...stepUp(c));
  c.wi++;
  c.weeks = (c.weeks ?? 0) + 1; // weeks played, all told (a shared career uses it to tell when a turn is over)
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
/** @type {Partial<Record<string, {siteMul:Record<string, number>, rec:number, line:string|null}>>} */
export const PHIL_NIGGLE = {
  mileage: { siteMul: { shin: 1.2, foot: 1.2, hip: 1.1 }, rec: 0, line: 'All the miles are hard on shins and feet.' },
  speed: { siteMul: { hamstring: 1.25, achilles: 1.15 }, rec: 0.05, line: 'The fast work is hard on hamstrings.' },
  strength: {
    siteMul: { achilles: 1.2, knee: 1.15 }, rec: 0, line: 'The hill circuits are hard on Achilles and knees.',
  },
  balanced: { siteMul: {}, rec: 0.05, line: null },
  development: { siteMul: {}, rec: 0.2, line: 'Niggles settle faster here.' },
};
/** @param {Career} c */
export function bodyMods(c) {
  const p = program(c);
  const ph = p ? PHIL_NIGGLE[p.phil] ?? PHIL_NIGGLE.balanced : null;
  const mul = (progMods(c).riskMul ?? 1) * B.durability(c.ath) * (c.fragile ?? 1);
  return { mul, siteMul: ph?.siteMul ?? {}, rec: ph?.rec ?? 0, line: ph?.line ?? null };
}

// Out this week? 'injured', 'resting' (a niggle), or null.
/** @param {Career} c @returns {Out|null} */
export function outThisWeek(c) {
  if (c.ath.injury > 0) return 'injured';
  return c.ath.body.mode === 'rest' ? 'resting' : null;
}
/** @param {Career} c @returns {'rest'|'cross'|'run'} */
export const trainMode = (c) => { const m = c.ath.body.mode; return m === 'train' ? 'run' : m; };
/** @param {number} n */
export const wks = (n) => `${n} week${n > 1 ? 's' : ''}`;

// Calm every site (the winter break, the summer): most of the load settles, and the old warnings go.
/** @param {Me} a @param {number} keep the share of each site's load that stays @param {Part} part */
export function calmBody(a, keep, part) {
  const b = a.body;
  for (const s of Object.keys(b.load)) b.load[s] *= keep;
  B.recoverBody(a, 0);
  Object.assign(b, { flare: null, asked: {}, back: null, mode: 'train', modeSite: null, part });
}

// Keep the body in step with `ath.injury`, which other code (the summer, the winter break,
// older saves) sets directly.
/** @param {Career} c @returns {Body} */
export function syncBody(c) {
  const a = c.ath, b = bodyOf(a);
  b.part ??= c.part;
  if (b.part !== c.part) calmBody(a, 0.4, c.part); // the winter break between cross country and track
  if (!b.inj) {
    if (a.injury > 0) b.inj = { type: 'knock', site: null, side: null, left: a.injury, total: a.injury, done: 0, plan: 'rest', chosen: true, s: c.season };
    return b;
  }
  if (!(a.injury > 0)) endInjury(c, { quiet: true });
  else if (Math.ceil(b.inj.left - 1e-6) !== a.injury) b.inj.left = a.injury;
  return b;
}

// The ground and the hills: how much a course loads knees (downhill) and shins and feet (hard).
/** @param {import('../sim/types.js').Course|undefined} course */
export function courseGround(course) {
  if (!course || course.track) return { downhill: 0, hard: 0 };
  let firm = 0;
  for (const [from, to, , terrain] of course.s) if (['paved', 'gravel', 'dirt'].includes(terrain)) firm += to - from;
  const downhill = clamp((courseStats(course).perKm - 8) / 10, 0, 2);
  const hard = clamp(1 - course.mud * 2.5, 0, 1) * (0.6 + 0.4 * clamp(firm / course.lap, 0, 1));
  return { downhill: +downhill.toFixed(2), hard: +hard.toFixed(2) };
}

// A week's load and recovery on athlete `a` (c.ath, or a copy for a forecast).
/** @param {Career} c @param {Athlete} a @param {object} inputs @param {RNG|null} rng */
function weekLoad(c, a, inputs, rng) {
  const b = bodyOf(a), m = bodyMods(c);
  const start = { ...b.load };
  const mode = b.mode, ms = b.modeSite;
  /** @type {Record<string, number>} */
  const skip = {};
  /** @type {Record<string, number>} */
  const extra = {};
  if (mode === 'rest') { for (const s of Object.keys(B.SITES)) skip[s] = 0; extra.all = 1.0; if (ms) extra[ms] = 0.5; }
  if (mode === 'cross') { for (const s of Object.keys(B.SITES)) skip[s] = s === ms ? 0 : 0.3; if (ms) extra[ms] = 0.4; }
  B.applyLoad(a, inputs, { mul: m.mul, siteMul: m.siteMul, skip, rng });
  const rec = B.weeklyRecovery(a, { focus: c.plan.focus, miles: c.plan.miles, tier: c.tier, week: thisWeek(c) });
  B.recoverBody(a, rec + m.rec, extra);
  const bk = b.back;
  const fragile = bk?.site && sinceBack(c, bk) <= 6 ? bk : null;
  const ch = B.injuryChances(a, { start, mode, modeSite: ms, fragile });
  return { start, fragile, ch: /** @type {Record<string, number>} */ (ch) };
}

// After a training week: load, recovery, and whether a flaring site gives way.
/** @param {Career} c @param {object} inputs @param {RNG} rng @param {WeekReport} report */
function bodyWeek(c, inputs, rng, report) {
  const a = c.ath, b = a.body;
  const { ch, fragile } = weekLoad(c, a, inputs, rng);
  const site = Object.keys(ch).sort((x, y) => b.load[y] - b.load[x]).find((s) => rng.chance(ch[s]));
  if (site == null) { settle(c, report); checkFlare(c, report); return; }
  const re = fragile?.site === site;
  const sev = clamp((b.load[site] - 3) / 2.5, 0, 1) + (re ? 0.2 : 0);
  const type = B.injuryType(a, site, rng), cause = re && fragile?.early ? 'early' : B.topCauses(a, site, 1)[0] ?? null;
  const inj = injure(c, type, rng, { site, sev, cause, re });
  report.injured = inj.total; report.injury = inj;
  report.body.push({
    t: `You have ${injuryLine(c, inj)}, and you're out for about ${wks(inj.total)}. Pick a rehab plan.`, k: 'bad',
  });
}

// One injured week under the rehab plan you chose.
/** @param {Career} c @param {WeekReport} report */
function rehab(c, report) {
  const a = c.ath, b = syncBody(c), inj = /** @type {Injury} */ (b.inj);
  if (!inj) { a.injury = 0; return; }
  const plan = Object.hasOwn(B.REHAB, inj.plan) ? inj.plan : 'rest';
  if (plan === 'physio') {
    const cost = physioCost(c);
    a.morale = clamp(a.morale - cost.morale, 0, 1);
    a.fatigue = clamp(a.fatigue + cost.fat, 0, 1.6);
    if (cost.cash) { b.spent = (b.spent ?? 0) + cost.cash; pay(c, cost.cash); }
  }
  inj.plans = { ...inj.plans, [plan]: (inj.plans?.[plan] ?? 0) + 1 };
  B.rehabWeek(a, { tier: c.tier, miles: c.plan.miles });
  const label = (B.INJURIES[inj.type] ?? B.INJURIES.knock).label;
  if (a.injury <= 0) { endInjury(c); report.healed = true; report.body.push({ t: `Your ${B.injuryName(inj.type)} healed.`, k: 'good' }); }
  else report.body.push({ t: `${label}: a week of ${B.REHAB[plan].doing}. About ${wks(B.weeksOut(a))} to go.` });
}

/** @param {string} nm */
function article(nm) {
  if (/^(ankle|injury)/.test(nm)) return 'an ';
  return /strain|fracture|sprain/.test(nm) ? 'a ' : '';
}
/** @param {Career} c @param {Injury} inj */
function injuryLine(c, inj) {
  const where = inj.site ? ` (${B.siteName(c.ath, inj.site)})` : '';
  const nm = B.injuryName(inj.type), from = inj.cause ? `, from ${cause(inj.cause) ?? inj.cause}` : '';
  return `${article(nm)}${nm}${where}${inj.re ? ', again' : ''}${from}`;
}

/** @param {Body} b @param {BodyEvent} ev */
const logBody = (b, ev) => { b.hist.push(ev); if (b.hist.length > 80) b.hist.splice(0, b.hist.length - 80); };
/** @param {Body} b @param {string|null} site @returns {string|null} which side it is on */
function sideOf(b, site) {
  if (site === 'ankle') return b.ankleSide ?? null;
  return site ? b.side[site] || 'left' : null;
}

// Start an injury of `type`. Returns it.
/**
 * @param {Career} c @param {string} type @param {RNG} rng
 * @param {{site?:string|null, sev?:number, cause?:string|null, re?:boolean}} [o] `site`: where (its usual site)
 */
export function injure(c, type, rng, o = {}) {
  const { sev = 0.5, cause: why = null, re = false } = o;
  const known = Object.hasOwn(B.INJURIES, type);
  const listed = known ? B.INJURIES[type].site : null;
  const site = o.site === undefined ? listed : o.site;
  if (!known) type = 'knock';
  const a = c.ath, b = bodyOf(a);
  if (type === 'ankle') b.ankleSide = rng.chance(0.5) ? 'left' : 'right';
  let weeks = B.injuryWeeks(type, sev, rng);
  // it goes again, and takes longer: a little, or all the weeks you skipped and one more
  if (re) weeks = Math.max(Math.min(B.INJURIES[type].max, weeks + 1), againFor(type, b.back?.early ?? 0));
  const side = sideOf(b, site), id = `${c.season}.${c.part}.${c.wi}.${type}`;
  /** @type {Injury} */
  const inj = {
    id, type, site, side, left: weeks, total: weeks, done: 0, plan: 'rest', chosen: false, cause: why, re, s: c.season,
  };
  b.inj = inj; a.injury = weeks;
  b.flare = null; b.mode = 'train'; b.modeSite = null;
  if (isSite(site)) b.asked[site] = B.NIGGLE_MAX;
  const ev = {
    id, s: c.season, part: c.part, tier: c.tier, w: current(c)?.week ?? 0, type, site, side, weeks, cause: why, re,
  };
  logBody(b, { kind: 'injury', ...ev, out: null, plans: null, early: 0 });
  note(c, `You have ${injuryLine(c, inj)}, and you're out for about ${wks(weeks)}.`, 'bad');
  return inj;
}

// The injury is over: healed, or you came back `early` weeks before it was.
/** @param {Career} c @param {{quiet?:boolean, early?:number}} [o] */
export function endInjury(c, { quiet = false, early = 0 } = {}) {
  const a = c.ath, b = a.body, inj = b.inj;
  if (!inj) return;
  const said = early && B.weeksOut(a); // (the weeks your rehab plan still had: `early` is them at full rest)
  const h = b.hist.find((x) => x.kind === 'injury' && x.id === inj.id);
  if (h?.kind === 'injury') { h.out = inj.done || 0; h.plans = inj.plans ?? null; h.early = said; }
  b.inj = null; a.injury = 0;
  if (quiet) return;
  b.back = { site: inj.site, type: inj.type, early, said, s: c.season, part: c.part, wi: c.wi, at: c.weeks ?? 0 };
  // the rehab included a return to running: the comeback isn't judged as a jump from zero
  const floor = Math.round(c.plan.miles * 0.75);
  a.miHist = a.miHist.map((x) => Math.max(x, floor));
  if (isSite(inj.site)) { b.side[inj.site] = inj.side ?? b.side[inj.site] ?? 'left'; comeback(b, inj.site, early); }
  const label = B.injuryName(inj.type);
  if (early) note(c, `Back ${wks(said)} early from ${label}.`, 'bad');
  else note(c, `Back running after ${label}.`, 'good');
}
// the site you were hurt at, as you come back: a little load, and more if you came back early
/** @param {Body} b @param {string} site @param {number} early */
function comeback(b, site, early) {
  b.load[site] = Math.max(b.load[site], early ? Math.min(4.5, 2.5 + 0.6 * early) : 1.5);
  if (!early) { delete b.asked[site]; return; }
  b.cause[site] = { ...b.cause[site], early: 1 };
  b.asked[site] = B.niggleLevel(b.load[site]);
}

/** @param {Career} c @param {WeekReport|undefined} report @param {string} t @param {Mood} k */
const tell = (c, report, t, k) => { note(c, t, k); report?.body.push({ t, k }); };

// Sites that have calmed down: forget the old warnings, and go back to full training.
/** @param {Career} c @param {WeekReport} report */
function settle(c, report) {
  const a = c.ath, b = a.body;
  for (const s of Object.keys(B.SITES)) if (b.load[s] < 2) delete b.asked[s];
  if (b.flare && b.load[b.flare.site] < 3) b.flare = null;
  if (!b.modeSite || b.load[b.modeSite] >= 1) return;
  if (b.mode !== 'train') tell(c, report, `Your ${B.siteName(a, b.modeSite)} has settled.`, 'good');
  b.mode = 'train'; b.modeSite = null;
}

// the niggle still waiting on your decision at `site`
/** @param {Body} b @param {string} site */
function openNiggle(b, site) {
  if (b.flare?.site !== site) return null;
  const h = [...b.hist].reverse().find((x) => x.kind === 'niggle' && x.site === site && x.choice == null);
  return h?.kind === 'niggle' ? h : null;
}
// the worst site at 3 or more that hasn't been asked about at this level (and isn't being rested)
/** @param {Body} b */
function newFlare(b) {
  let worst = null;
  for (const s of Object.keys(B.SITES)) {
    const L = B.niggleLevel(b.load[s]);
    if (L < 3 || L <= (b.asked[s] ?? 0) || (b.mode !== 'train' && s === b.modeSite)) continue;
    if (!worst || b.load[s] > b.load[worst]) worst = s;
  }
  return worst;
}

// A site reaching 3 (or getting worse after you chose to train through it) asks for a decision.
/** @param {Career} c @param {WeekReport} [report] */
function checkFlare(c, report) {
  const a = c.ath, b = a.body;
  const worst = a.injury > 0 ? null : newFlare(b);
  if (!worst) return;
  const L = B.niggleLevel(b.load[worst]), nm = B.siteName(a, worst);
  const why = B.topCauses(a, worst, 2).map((/** @type {string} */ k) => cause(k) ?? k);
  b.asked[worst] = L;
  const open = openNiggle(b, worst);
  b.flare = { site: worst, level: L, s: c.season, wi: c.wi };
  if (open) { // still waiting on your decision about this one: it just got worse
    open.level = L; open.why = why;
    tell(c, report, `Your ${nm} got worse, ${L} of 5 now.`, 'bad');
    return;
  }
  const w = current(c)?.week ?? 0, side = b.side[worst] || 'left';
  logBody(b, {
    kind: 'niggle', s: c.season, part: c.part, tier: c.tier, w, site: worst, side, level: L, why, choice: null,
  });
  const from = why.length ? `, from ${Body.becauseOf(why)}` : '';
  tell(c, report, `Your ${nm} is ${B.NIGGLE_WORD[L]}, ${L} of 5${from}.`, 'bad');
}

// After a meet: the races you ran load the body (spikes, downhills, hard ground, back-to-back weeks, falls).
/**
 * Weeks since coming back from an injury (Infinity once it's another season or part). Indoor and
 * outdoor track share a part and restart their week count, so the absolute week tells them apart.
 * @param {Career} c @param {{ s: number, part: string, wi: number, at?: number }} bk
 */
function sinceBack(c, bk) {
  if (bk.at != null) return (c.weeks ?? 0) - bk.at;
  return bk.s === c.season && bk.part === c.part && c.wi >= bk.wi ? c.wi - bk.wi : Infinity;
}
/** @param {Career} c @param {{week:number, meet:Meet}} e */
function raceLoad(c, e) {
  const a = c.ath, b = bodyOf(a), trk = c.part === 'track';
  // indoor and outdoor are both the track part, with their own week numbers: only this season's races count
  const indoor = trk && isIndoor(c);
  const mine = c.history.filter((h) => h.s === c.season && !!h.place && !!h.track === trk && (!trk || !!h.indoor === indoor));
  const rows = mine.filter((h) => meetKey(h) === e.meet.key && h.week === e.week);
  if (!rows.length) return;
  const prev = mine.some((h) => h.week === e.week - 1);
  const m = bodyMods(c);
  const ground = trk ? {} : courseGround(courseById(e.meet.course));
  const rng = new RNG(c.seed + c.season * 53 + c.wi * 3);
  rows.forEach((h, i) => {
    const inputs = B.raceInputs({
      track: trk, event: h.event ?? h.dist, ...ground, falls: h.fell ?? 0, b2b: prev || i > 0,
    });
    B.applyLoad(a, inputs, { mul: m.mul, siteMul: m.siteMul, rng });
  });
  checkFlare(c);
  b.lastRace = { s: c.season, w: e.week };
}

// --- your choices --------------------------------------------------------------
// A sore site: 'rest' it (no running, lose fitness, sit out races, clears fastest), 'cross'-train
// (keep about 70% of the aerobic work, heals slower) or 'train' through it (full training, risk).
const MODE_LINE = {
  rest: (/** @type {string} */ nm) => `Resting your ${nm} until it settles.`,
  cross: (/** @type {string} */ nm) => `Cross-training while your ${nm} settles.`,
  train: (/** @type {string} */ nm) => `Training through your ${nm}.`,
};
// the site a niggle choice is about: the one flaring, the one being looked after, or the worst
/** @param {Athlete} a @param {Body} b @returns {string|null} */
const choiceSite = (a, b) => b.flare?.site ?? b.modeSite ?? B.worstNiggle(a)?.site ?? null;

/** @param {Career} c @param {NiggleMode} mode @param {string|null} [site] */
export function setNiggleMode(c, mode, site) {
  const a = c.ath, b = bodyOf(a);
  if (!Object.hasOwn(MODE_LINE, mode) || a.injury > 0) return false;
  site ??= choiceSite(a, b);
  if (!isSite(site)) {
    if (mode !== 'train') return false;
    b.mode = 'train'; b.modeSite = null; b.flare = null;
    saveCareer(c);
    return true;
  }
  const h = openNiggle(b, site);
  if (h) h.choice = mode;
  b.mode = mode;
  b.modeSite = mode === 'train' && b.load[site] < 2 ? null : site;
  b.asked[site] = Math.max(b.asked[site] ?? 0, B.niggleLevel(b.load[site]));
  b.flare = null;
  note(c, MODE_LINE[mode](B.siteName(a, site)), mode === 'train' ? 'bad' : '');
  saveCareer(c);
  return true;
}

// Injured: pick the rehab plan ('rest', 'cross' or 'physio'). It can change any week.
/** @param {Career} c @param {RehabPlan} plan */
export function setRehab(c, plan) {
  const b = bodyOf(c.ath);
  if (!b.inj || !Object.hasOwn(B.REHAB, plan)) return false;
  b.inj.plan = plan; b.inj.chosen = true;
  saveCareer(c);
  return true;
}

// Come back before it has healed. Returns the weeks early.
/** @param {Career} c */
export function returnEarly(c) {
  const a = c.ath, b = bodyOf(a);
  if (!b.inj || !(a.injury > 0)) return 0;
  const early = a.injury;
  endInjury(c, { early });
  saveCareer(c);
  return early;
}

// What physical therapy costs: a week's campus-job (or part-time job) pay before you turn pro, money after.
/** @param {Career} c */
export function physioCost(c) {
  const own = therapyCost(c);
  if (own) return own;
  if (c.tier !== 'pro') return { text: 'extra shifts at your job, so more tired', cash: 0, morale: 0.03, fat: 0.04 };
  if (proOffer(c).sponsored) return { text: '$450 a week, half paid by your club', cash: 225, morale: 0.01, fat: 0 };
  return { text: '$450 a week', cash: 450, morale: 0.04, fat: 0 };
}

/** What coming back `n` weeks early costs in a race: a real choice, not a free one. @param {number} n */
export const earlyPen = (n) => 0.012 + 0.008 * Math.min(4, n);
/** the least it puts you out for if it goes again: the weeks you skipped and one more, up to the longest it can be @param {string} type @param {number} n */
const againFor = (type, n) => (n ? Math.max(n, Math.min(n + 1, (B.INJURIES[type] ?? B.INJURIES.knock).max)) : 0);
/** What coming back now would mean, as the page would then say it: the chance it goes again the first week, how much slower you'd
 * race, and how long you'd be out at least. @param {Career} c */
export function backNow(c) {
  const inj = c.ath.body.inj, early = c.ath.injury;
  if (!inj || !(early > 0)) return null;
  const x = structuredClone({ ...c, results: {} });
  endInjury(x, { early });
  if (x.plan.auto) autoPlan(x);
  return { p: weekRisk(x)?.p ?? 0, pen: hurtPenalty(x)?.pen ?? 0, out: againFor(inj.type, early) };
}
/** and for how many weeks after it: until it would have healed @param {number} n */
const slowFor = (n) => Math.max(2, n);

// --- racing hurt -------------------------------------------------------------------
// A small cut to your critical speed when you race on a sore site, or in the first races back.
/** @param {Career} c */
export function hurtPenalty(c) {
  const a = c.ath, b = /** @type {Body|undefined} */ (a.body);
  if (!b || a.injury > 0) return null;
  let pen = 0;
  const why = [];
  const w = B.worstNiggle(a);
  if (w && w.level >= 2) {
    pen += 0.003 * (w.level - 1);
    why.push(`a ${B.NIGGLE_WORD[w.level]} ${B.siteName(a, w.site)} (${w.level} of 5)`);
  }
  const bk = b.back;
  if (bk && sinceBack(c, bk) <= slowFor(bk.early || 0)) {
    pen += bk.early ? earlyPen(bk.early) : 0.004;
    const L = B.injuryName(bk.type);
    why.push(bk.early ? `the ${L} you came back from ${wks(bk.said ?? bk.early)} early` : `legs just back from ${L}`);
  }
  pen = Math.min(bk?.early ? 0.05 : 0.015, pen);
  return pen > 0 ? { pen: +pen.toFixed(4), why } : null;
}
/** @template {RaceLike | null} R @param {Career} c @param {R} race @returns {R} */
export function applyRaceHurt(c, race) {
  if (race && 'relay' in race && race.relay) return race;
  const P = race?.runners.find((r) => r.isPlayer && r.ath.id === 'me');
  c.raceHurt = null;
  const h = P && (c.ath.injury > 0 ? c.weekHurt : hurtPenalty(c));
  if (!race || !P || !h) return race;
  P.csPen = (P.csPen ?? 0) + h.pen;
  c.raceHurt = { pen: h.pen, why: h.why, s: c.season, wi: c.wi };
  const pc = (h.pen * 100).toFixed(1);
  race.log(`${shortName(c.ath)} is racing on ${h.why.join(' and ')}, about ${pc}% off their speed.`, 'info');
  return race;
}

// the site whose load went up most this week
/** @param {Body} b @param {Record<string, number>} start */
function mostRisen(b, start) {
  /** @type {{site:string, d:number, to:number}|null} */
  let up = null;
  for (const s of Object.keys(B.SITES)) {
    const d = b.load[s] - start[s];
    if (d > 0.05 && (!up || d > up.d)) up = { site: s, d, to: b.load[s] };
  }
  return up;
}
/** The race `w` weeks on, if you're to run one: its load on `a`, a copy. @param {Career} c @param {Athlete} a @param {number} w */
function raceToCome(c, a, w) {
  const raced = (/** @type {number} */ i) => { const e = c.sched[i]; return e?.type === 'meet' && !meetSkipped(c, e) && (i > c.wi || !outThisWeek(c)) ? e : null; };
  const e = raced(c.wi + w);
  if (!e) return;
  const trk = c.part === 'track', m = bodyMods(c), before = c.sched[c.wi + w - 1];
  const b2b = before?.week === e.week - 1 && (w > 0 ? !!raced(c.wi + w - 1) : c.history.some((h) => h.s === c.season && !!h.track === trk && !!h.place && h.week === before.week));
  B.applyLoad(a, B.raceInputs({ track: trk, event: (isIndoor(c) ? c.track?.ievents : c.track?.events)?.[0], ...(trk ? {} : courseGround(courseById(e.meet.course))), b2b }), { mul: m.mul, siteMul: m.siteMul });
}
// This week's chance of an injury on the current plan, and the site to watch. `mode` tries a
// niggle choice ('train', 'cross', 'rest') for the flaring site without making it.
/** @param {Career} c @param {Plan} [plan] @param {{mode?:NiggleMode|null}} [o] */
export function weekRisk(c, plan = c.plan, { mode = null } = {}) {
  if (c.ath.injury > 0) return null;
  const a = copyAth(c.ath), b = bodyOf(a);
  if (mode) { b.mode = mode; if (mode !== 'train') b.modeSite = choiceSite(a, b); }
  const wk = thisWeek(c, plan);
  const inputs = B.bodyInputs(a, { miles: wk.miles, focus: plan.focus, tier: c.tier, week: wk });
  const { start, ch } = weekLoad({ ...c, plan }, a, inputs, null);
  const up = mostRisen(b, start), p = B.totalChance(ch);
  const site = Object.keys(ch).sort((x, y) => ch[y] - ch[x])[0] ?? null;
  // the most loaded spot after this week, and the chance of an injury over the next four weeks if
  // you keep this plan, run your races and train through any flare (an injury only ever comes after a flare, so the
  // week's own chance is 0 until something is that sore)
  const top = B.worstNiggle(a);
  const most = top ? { site: top.site, load: top.load, name: B.siteName(a, top.site) } : null;
  let q = 1 - p;
  for (let w = 1; w < 4; w++) { raceToCome(c, a, w - 1); b.mode = 'train'; q *= 1 - B.totalChance(weekLoad({ ...c, plan }, a, inputs, null).ch); }
  const ahead = 1 - q;
  if (!up) return { p, site, up: null, most, ahead };
  const why = B.topCauses(a, up.site, 1).map(cause)[0] ?? null;
  return { p, site, up: { ...up, name: B.siteName(a, up.site), why }, most, ahead };
}

// About how many weeks of resting or cross-training (on the current plan) until a site settles.
/** @param {Career} c @param {NiggleMode} mode @param {string} site */
export function settleWeeks(c, mode, site) {
  const a = copyAth(c.ath), b = bodyOf(a);
  b.mode = mode; b.modeSite = site;
  for (let w = 1; w <= 12; w++) {
    const inputs = mode === 'rest' ? {}
      : B.bodyInputs(a, { miles: c.plan.miles, focus: c.plan.focus, tier: c.tier, week: W.buildWeek(c.plan) });
    weekLoad(c, a, inputs, null);
    if (b.load[site] < 1) return w;
  }
  return 12;
}

// Injuries and flares, for the season summary (`s`, `part`) or the whole career.
/** @param {Career} c @param {{s?:number|null, part?:Part|null}} [o] */
export function bodyHistory(c, { s = null, part = null } = {}) {
  return bodyOf(c.ath).hist.filter((h) => (s == null || h.s === s) && (part == null || (h.part ?? 'xc') === part));
}
