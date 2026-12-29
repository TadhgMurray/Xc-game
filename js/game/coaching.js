// Coaching the team (manager mode): two training groups on their own weeks (the varsity, the racing
// seven, and the JV), the coach's plan, team workouts, personalities and buy-in, sore runners,
// team talks and a development project. Bought-in runners get up to +15% from training.

import { clamp, hashStr, fmtTime, RNG, list } from '../util.js';
import { FOCUS, MILES, freshness, trainWeek } from './training.js';
import * as W from './workouts.js';

/** @typedef {'leader' | 'racer' | 'grinder' | 'worrier' | 'free' | 'steady'} Pers */
/** @typedef {'v' | 'jv'} Group */
/** @typedef {'calm' | 'fired' | 'fun'} TalkKey */
/**
 * A runner on the team, as far as coaching reads it.
 * @typedef {import('./manager.js').Member} TeamRunner
 * @typedef {import('./career.js').Plan & { swaps: Partial<Record<string, string>>, doubles: boolean, through: boolean }} Plan
 * @typedef {{ key: string, line: string, target: number | null, rows: WorkoutRow[] }} GroupSheet
 * @typedef {{ id: string, avg: number, target: number | null, feel: unknown, fs: string, tone: string,
 *   faded: number, shape: number | null, trend: number | null }} WorkoutRow
 */
/**
 * @typedef {import('./manager.js').Dynasty} Team the team save
 * @typedef {{ settled: TeamRunner[], freelance: TeamRunner[], sore: TeamRunner[], fedUp: TeamRunner[], quit: TeamRunner[] }} WeekReport
 * @typedef {{ avg: number, target?: number, feel: unknown, tone: string, faded?: number, shape?: number,
 *   trend?: number, used: number }} WorkoutResult
 */
/** @type {Record<string, { key?: boolean, label: string }>} */
const SESSIONS = W.SESSIONS;

/** @type {Record<Pers, { label: string, sub: string, base: number, many: string }>} */
export const PERS = {
  leader: { label: 'Team leader', sub: 'Others follow them', base: 0.8, many: 'team leaders' },
  racer: { label: 'Racer', sub: 'Hates missing the seven', base: 0.6, many: 'racers' },
  grinder: { label: 'Grinder', sub: 'Wants big mileage', base: 0.65, many: 'grinders' },
  worrier: { label: 'Worrier', sub: 'Nervy at big meets', base: 0.6, many: 'worriers' },
  free: { label: 'Freelancer', sub: 'Runs easy days too hard', base: 0.45, many: 'freelancers' },
  steady: { label: 'Steady', sub: 'No drama', base: 0.6, many: 'steady runners' },
};
/** @type {Pers[]} */
const PERS_POOL = ['steady', 'steady', 'racer', 'grinder', 'worrier', 'free', 'leader', 'racer', 'steady', 'grinder'];

// Team talks before a championship: what each runner gets on the day (a fraction of speed)
/** @param {Partial<Record<Pers, number>>} by @param {number} other @returns {(a: TeamRunner) => number} */
const byPers = (by, other) => (a) => by[a.pers] ?? other;
const funFx = byPers({ worrier: 0.004, racer: -0.003 }, 0.001);
/** @type {Record<TalkKey, { label: string, sub: string, fx: (a: TeamRunner) => number }>} */
export const TALKS = {
  calm: { label: 'Calm and clear', sub: 'Settles worriers', fx: byPers({ worrier: 0.006, racer: 0 }, 0.002) },
  fired: { label: 'Fired up', sub: 'Racers love it, worriers don\'t',
    fx: byPers({ racer: 0.008, leader: 0.004, worrier: -0.008, free: 0.003 }, 0.002) },
  fun: { label: 'No pressure', sub: 'Good for freshmen', fx: (a) => (a.yr === 1 ? 0.004 : funFx(a)) },
};

/** @param {TeamRunner} a */
export const buyMul = (a) => 0.85 + 0.3 * clamp(a.buy, 0, 1);

/** @param {TeamRunner} a */
export function ensureRunner(a) {
  if (!(a.pers in PERS)) a.pers = PERS_POOL[hashStr(a.id || a.first + a.last) % PERS_POOL.length];
  if (!(a.tal > 0)) a.tal = a.pot; // talent: the ceiling before the miles they've built
  // how they respond to training: born with it, wide apart from one runner to the next, and hidden
  // until the coach has seen them a while
  const key = a.id || a.first + a.last;
  if (!((a.resp ?? 0) > 0)) a.resp = traitOf(key, 'resp', 0.5, 0.1, 2.3); // what a mile does for them
  if (!((a.qr ?? 0) > 0)) a.qr = traitOf(key, 'qr', 0.45, 0.15, 2.1); // what a good workout does for them
  if (!((a.grit ?? 0) > 0)) a.grit = traitOf(key, 'grit', 0.45, 0.2, 2.2); // how much hard coaching they'll take
  if (!((a.dur ?? 0) > 0)) a.dur = traitOf(key, 'dur', 0.35, 0.35, 1.8); // how their body takes a jump in miles
  delete a.mcap;
  if (!Array.isArray(a.qHist)) a.qHist = [];
  if (!Array.isArray(a.fHist)) a.fHist = [];
  if (!(typeof a.base === 'number')) a.base = mpw(a); // the miles they're built for, built up over months
  if (!(typeof a.peak === 'number')) a.peak = Math.max(a.base, mpw(a)); // the most they've held for a month, fading slowly
  if (!(typeof a.qual === 'number')) a.qual = a.qHist.length ? a.qHist.reduce((x, y) => x + y, 0) / a.qHist.length : 0.55;
  a.wks ??= 0;
  if (a.plan !== undefined && (a.plan === null || typeof a.plan !== 'object' || !(a.plan.focus in FOCUS))) delete a.plan;
  if (!(a.buy >= 0)) a.buy = PERS[a.pers].base;
  if (typeof a.sore !== 'string') a.sore = null;
  if (!(a.est > 0)) a.est = Math.round(W.shape5k(a));
  return a;
}
/** @param {string} focus @param {number} miles @returns {Plan} */
const newPlan = (focus, miles) => ({ focus, miles, swaps: {}, doubles: false, through: false });
/**
 * Old saves: one team plan becomes the varsity's, and the JV starts on the same.
 * @param {Team} d
 */
export function ensureCoaching(d) {
  if (!Array.isArray(d.roster)) return d;
  const old = /** @type {Partial<Team>} */ (d);
  if (!old.plan || !(old.plan.focus in FOCUS)) d.plan = newPlan('base', MILES[d.tier].def);
  old.jv ??= newPlan(d.plan.focus, Math.round((d.plan.miles * 0.85) / 5) * 5);
  for (const p of [d.plan, d.jv]) {
    if (!(p.focus in FOCUS)) p.focus = 'base';
    if (!p.swaps || typeof p.swaps !== 'object') p.swaps = {};
    p.doubles = !!p.doubles; p.through = !!p.through;
  }
  d.auto = !!d.auto;
  if (d.project && !d.roster.some((a) => a.id === d.project)) d.project = null;
  if (typeof d.tw !== 'object') d.tw = null;
  for (const a of d.roster) ensureRunner(a);
  return d;
}
/** @param {Team} d @param {TeamRunner} a @returns {Group} */
export const groupOf = (d, a) => (d.lineup.includes(a.id) ? 'v' : 'jv');
/** @param {Team} d @param {Group} g */
export const planOf = (d, g) => (g === 'v' ? d.plan : d.jv);

// --- one runner's own plan, and mileage as the ceiling ---------------------------------------
/**
 * A runner's own plan: their focus and miles in place of their group's (the group's race-week and
 * double-day settings still apply). `ramp`: a build-up, 5 miles more each week until they reach
 * the group, then back on the group's plan.
 * @typedef {{ focus: string, miles: number, ramp?: boolean, swaps?: Partial<Record<string, string>>, reps?: Partial<Record<string, number>>,
 *   strides?: boolean, doubles?: boolean }} OwnPlan
 */
/** The plan a runner trains on this week. @param {Team} d @param {TeamRunner} a @returns {Plan} */
export function planFor(d, a) {
  const g = planOf(d, groupOf(d, a));
  const o = a.plan, most = !o && d.auto ? d.chem?.proms?.find((p) => p.k === 'miles' && p.id === a.id)?.n : 0; // (left to itself, the plan keeps your promises)
  if (most && g.miles > most) return { ...g, miles: most };
  return o ? { ...g, focus: o.focus, miles: o.miles, swaps: o.swaps ?? {}, reps: o.reps ?? {}, strides: !!o.strides, doubles: o.doubles ?? g.doubles } : g;
}
/**
 * Put several runners on one plan (null: back on their group's).
 * @param {Team} d @param {string[]} ids @param {OwnPlan | null} plan
 */
export function applyPlan(d, ids, plan) {
  const M = MILES[d.tier];
  let n = 0;
  for (const a of d.roster) {
    if (!ids.includes(a.id)) continue;
    if (plan) {
      a.plan = { focus: plan.focus in FOCUS ? plan.focus : 'base', miles: clamp(Math.round(plan.miles), M.min, M.max), ...(plan.ramp ? { ramp: true } : {}) };
      if (plan.swaps && Object.keys(plan.swaps).length) a.plan.swaps = { ...plan.swaps };
      if (plan.reps && Object.keys(plan.reps).length) a.plan.reps = { ...plan.reps };
      if (plan.strides) a.plan.strides = true;
      if (plan.doubles) a.plan.doubles = true;
    }
    else delete a.plan;
    n++;
  }
  return n;
}
/** Average weekly miles over the last eight weeks. @param {{ miHist?: number[] }} a */
export const mpw = (a) => { const h = a.miHist ?? []; return h.length ? Math.round(h.reduce((s, x) => s + x, 0) / h.length) : 0; };
/** How much a mile a week of built-up base lifts the ceiling, by level, for a runner of average response. */
const MPW_POT = { hs: 0.32, college: 0.22, pro: 0.15 };
/**
 * A trait from a runner's id: about 1, spread sd (the sum of three uniforms), kept to [lo, hi].
 * @param {string} key @param {string} salt @param {number} sd @param {number} lo @param {number} hi
 */
function traitOf(key, salt, sd, lo, hi) {
  const u = (/** @type {number} */ k) => (hashStr(`${key}:${salt}:${k}`) % 10007) / 10007;
  return Math.round(clamp(1 + (u(0) + u(1) + u(2) - 1.5) * 2 * sd, lo, hi) * 100) / 100;
}
/** The quality of each kind of week's work, as a stimulus. */
const QUAL = /** @type {Record<string, number>} */ ({ base: 0.5, threshold: 0.9, intervals: 0.9, hills: 0.8, speed: 0.65,
  terrain: 0.7, track: 0.88, recovery: 0.35 });
/**
 * What training has done to the ceiling: the miles they're built for (their base, months in the making,
 * not this week's) by how much miles do for them, and the quality of their work by how much workouts do
 * for them. Big miles keep paying, less and less past half again the usual.
 * @param {'hs' | 'college' | 'pro'} tier @param {{ base: number, qual: number, mix?: number, resp: number, qr: number }} o
 */
export function trainLift(tier, { base, qual, mix = 0, resp, qr }) {
  const M = MILES[tier], ref = M.def * 0.65, hi = M.def * 1.5; // ref: about what a usual program builds
  const eff = base <= hi ? base : hi + (base - hi) * 0.5;
  const miles = (eff - ref) * MPW_POT[tier] * resp, work = ((qual - 0.6) * 14 + mix) * qr;
  return { miles, work, lift: clamp(miles + work, -20, 26) };
}
/** a mix of workouts, not one kind over and over @param {{ fHist?: string[] }} a */
const mixOf = (a) => {
  const kinds = new Set((a.fHist ?? []).filter((f) => f !== 'recovery' && f !== 'base')).size;
  return (a.fHist?.length ?? 0) >= 4 ? [-1.5, 0, 0.8, 1.2][Math.min(3, kinds)] : 0;
};
/** @param {TeamRunner} a @param {'hs' | 'college' | 'pro'} tier */
export const ceilingParts = (a, tier) => ({ ...trainLift(tier, { base: a.base ?? mpw(a), qual: a.qual ?? 0.55, mix: mixOf(a),
  resp: a.resp ?? 1, qr: a.qr ?? 1 }), q: a.qual ?? 0.55 });
/**
 * The ceiling: talent, and what their training has made of it. @param {TeamRunner} a
 * @param {'hs' | 'college' | 'pro'} tier
 */
export function mileCeiling(a, tier) {
  a.pot = clamp(Math.round(a.tal + ceilingParts(a, tier).lift), 40, 99);
  return a.pot;
}
/**
 * A new runner's background: the miles and the kind of work they've done before (most high school
 * freshmen next to none), and their talent from it. How fast they are now is partly that training and
 * partly talent: one who got there on little has more in them, one who got there on big miles and good
 * workouts less. But only partly, and each by their own share, so the fast, well-trained runner is
 * usually still the better one, and now and then the raw one passes them.
 * @param {TeamRunner} a @param {'hs' | 'college' | 'pro'} tier @param {RNG} rng @param {number} mi their miles a week
 * @param {number} q the quality of their work till now (0.3 none to 0.8 a good program)
 */
export function background(a, tier, rng, mi, q) {
  ensureRunner(a);
  a.miHist = Array.from({ length: 8 }, () => clamp(Math.round(mi + rng.normal(0, mi * 0.08)), 0, MILES[tier].max));
  a.base = mi; a.peak = mi; a.qual = q; a.qHist = []; a.fHist = [];
  const was = trainLift(tier, { base: mi, qual: q, resp: a.resp ?? 1, qr: a.qr ?? 1 }).lift;
  const share = clamp(rng.normal(0.5, 0.2), 0.1, 0.95); // how much of where they are is their training
  a.tal = clamp(Math.round(a.pot - was * share + rng.normal(0, 3)), 35, 99);
  mileCeiling(a, tier);
  return a;
}
/**
 * What the coach has learned of how a runner responds: nothing until they've coached them six weeks.
 * @param {TeamRunner} a @returns {string[]}
 */
export function responseNotes(a) {
  if ((a.wks ?? 0) < 6) return [];
  const out = [], r = a.resp ?? 1, q = a.qr ?? 1, g = a.grit ?? 1, b = a.dur ?? 1;
  if (r >= 1.35) out.push('Thrives on miles'); else if (r <= 0.65) out.push('More miles don’t do much for them');
  if (q >= 1.35) out.push('Responds to workouts'); else if (q <= 0.65) out.push('Workouts don’t move them much');
  if (b >= 1.3) out.push('Body takes a build-up well'); else if (b <= 0.75) out.push('Gets hurt if built up fast');
  if (g >= 1.4) out.push('Will take anything you give them'); else if (g <= 0.65) out.push('Could walk away if pushed too hard');
  return out.length ? out : ['An ordinary responder'];
}
/**
 * A new runner who has run fewer miles than the group starts on a build-up to it.
 * @param {Team} d @param {TeamRunner} a
 */
export function buildUp(d, a) {
  const g = planOf(d, groupOf(d, a)), h = (a.miHist ?? []).slice(-4), m = h.length ? h.reduce((s, x) => s + x, 0) / h.length : mpw(a);
  if (m < g.miles * 0.85) a.plan = { focus: 'base', miles: clamp(Math.round(Math.max(8, m * 1.1)), MILES[d.tier].min, g.miles), ramp: true };
}
/**
 * A build-up's week, then back on the group plan at the group's miles: back up to mileage they've held
 * before, quickly (a sixth more a week); past their peak, slowly (a twentieth, a mile at least).
 * @param {Team} d @param {TeamRunner} a
 */
function rampOn(d, a) {
  if (!a.plan?.ramp || a.injury) return;
  const g = planOf(d, groupOf(d, a)), m = a.plan.miles, peak = Math.max(20, a.peak ?? m); // (20 a week: anyone)
  // (whole miles: the peak is a fading average, and a build-up capped at it showed "25.04235839008765 mi")
  const next = Math.round(Math.min(g.miles, m < peak ? Math.min(Math.ceil(peak), m + Math.max(2, Math.round(m / 6))) : m + Math.max(1, Math.round(m * 0.05))));
  if (next >= g.miles) delete a.plan; else a.plan.miles = next;
}

// The coach's plan for each group, by phase toward the championship being peaked for; on the
// track the sharp end is track sessions, as in the career.
/** @typedef {'base' | 'build' | 'sharpen' | 'taper' | 'hold'} Phase */
/** @type {Record<Phase, string[]>} */
const PHASE_PLAN = { base: ['base', 'hills'], build: ['threshold', 'intervals'], sharpen: ['intervals'],
  taper: ['speed'], hold: ['intervals', 'threshold'] };
/** @type {Record<Phase, string[]>} */
const TRACK_PLAN = { base: ['base', 'threshold'], build: ['track', 'intervals'], sharpen: ['track'], taper: ['track'],
  hold: ['track', 'threshold'] };
/** @type {Record<Phase, number>} */
const PHASE_MILES = { base: 1, build: 1, sharpen: 0.85, taper: 0.65, hold: 0.8 };
// --- the summer --------------------------------------------------------------------------
/** @typedef {'slow' | 'caps' | 'big'} SummerKey */
/**
 * The three summers. from, to: the varsity's miles in the first week and the last, against the level's usual; step: the most
 * a week may be over a runner's last three (a runner back from a week off doesn't go straight to the full miles; none: they
 * do); ease: whoever is sore backs off by themselves; buy: buy-in a week; share: how much more of the plan they run.
 * @type {Record<SummerKey, { label: string, sub: string, from: number, to: number, step?: number, ease: boolean, buy: number, share: number }>}
 */
export const SUMMERS = {
  slow: { label: 'Build slowly', sub: 'Safest', from: 0.6, to: 1, step: 1.15, ease: true, buy: 0, share: 0 },
  caps: { label: 'The captains\' summer', sub: 'They run together: more buy-in', from: 0.55, to: 0.9, step: 1.2, ease: true, buy: 0.008, share: 0.03 },
  big: { label: 'Big miles', sub: 'The biggest base, and the most hurt', from: 0.7, to: 1.2, ease: false, buy: 0, share: 0 },
};
/** what each rival gains in a summer week, as their coaches got the same three summers (tools/coachmeas.mjs) */
export const RIVAL_SUMMER = 0.015;
/** @param {Team} d */
const inSummer = (d) => { const e = d.sched.at(d.wi); return !!e && 'summer' in e && !!e.summer; };
/** The summer the team is on: the one picked, or the slow one; null outside it, or with the coach's plan off. @param {Team} d @returns {SummerKey | null} */
export function summerOf(d) {
  if (!d.auto || !inSummer(d)) return null;
  return d.summer?.s === d.season && d.summer.k in SUMMERS ? d.summer.k : 'slow';
}
/** @param {Team} d @param {SummerKey} k */
export function pickSummer(d, k) {
  if (!(k in SUMMERS) || !inSummer(d)) return false;
  d.summer = { s: d.season, k }; d.auto = true;
  applyTeamAuto(d);
  return true;
}
/** The varsity's miles as a summer starts and ends. @param {Team} d @param {SummerKey} k @returns {[number, number]} */
export const summerMiles = (d, k) => [summerMi(d, k, 'v', SUMMER_WEEKS), summerMi(d, k, 'v', 1)];
const SUMMER_WEEKS = 10;
/** @param {Team} d @param {SummerKey} k @param {Group} g @param {number} left weeks to the season */
function summerMi(d, k, g, left) {
  const S = SUMMERS[k], f = S.from + (S.to - S.from) * clamp(1 - (left - 1) / (SUMMER_WEEKS - 1), 0, 1);
  return Math.round((MILES[d.tier].def * (g === 'jv' ? 0.85 : 1) * f) / 5) * 5;
}
/** Ease off everyone who is sore, until they're right again. How many were eased. @param {Team} d */
export function easeSore(d) {
  const sore = d.roster.filter((a) => a.sore && !a.injury && a.load !== 'easy');
  for (const a of sore) easeOff(a, true);
  return sore.length;
}
/** One runner eased off, or back to what they were on. @param {TeamRunner} a @param {boolean} on */
export function easeOff(a, on) {
  if (on) { a.eased = a.load ?? 'normal'; a.load = 'easy'; } else { a.load = a.eased === 'push' ? 'push' : 'normal'; delete a.eased; }
}
/**
 * How many would be sore or hurt when the season starts, on one of the summers: what's left of it run a few times over on
 * copies, with luck of its own. @param {Team} d @param {SummerKey} k @param {number} [n]
 */
export function summerGuess(d, k, n = GUESSES) {
  let out = 0;
  for (let i = 0; i < n; i++) out += summerOnce(d, k, i);
  return Math.round(out / n);
}
/** how many times over */
export const GUESSES = 6;
/** One of those times: how many sore or hurt at the end of it. @param {Team} d @param {SummerKey} k @param {number} i */
export function summerOnce(d, k, i) {
  const g = summerSteps(d, k, i);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/** the same, a week of it at a time, for a page that is to stay live meanwhile @param {Team} d @param {SummerKey} k @param {number} i @returns {Generator<void, number>} */
export function* summerSteps(d, k, i) {
  const rng = new RNG(hashStr(`${d.seed}:${d.season}:${d.wi}:summer:${i}`));
  const t = /** @type {Team} */ ({ ...d, auto: true, summer: { s: d.season, k }, plan: newPlan('base', 0), jv: newPlan('base', 0),
    roster: d.roster.map(copyOf) });
  for (applyTeamAuto(t); inSummer(t); t.wi++, applyTeamAuto(t)) {
    for (const a of t.roster) runnerWeek(t, a, { rng, raceWeek: false, rep: noReport() });
    yield;
  }
  return t.roster.filter((a) => a.sore || a.injury > 0).length;
}

/** The runner's copy, to try a week or a summer on. @param {TeamRunner} a @returns {TeamRunner} */
const copyOf = (a) => ({ ...a, a: { ...a.a }, miHist: [...(a.miHist ?? [])], ...(a.plan ? { plan: { ...a.plan } } : {}) });
const noReport = () => ({ settled: [], freelance: [], sore: [], fedUp: [], quit: [] });
/** This week run by a copy of a runner: the chance of an injury in it. @param {Team} d @param {TeamRunner} a @param {{ rng: RNG, raceWeek: boolean, fac: number }} o */
export const weekOnce = (d, a, o) => runnerWeek(d, copyOf(a), { ...o, rep: noReport() }).r.risk ?? 0;

/** @param {Team} d @returns {Phase} */
export function teamPhase(d) { const e = d.sched.at(d.wi); return e ? W.phaseAt(d, e.week) : 'base'; }
/** @param {Team} d @param {Group} g @returns {Plan | null} */
function teamCoach(d, g) {
  const e = d.sched.at(d.wi);
  if (!e) return null;
  const M = MILES[d.tier];
  if ('summer' in e && e.summer) { // the summer: base miles, building to the usual, hills at the end
    const left = -e.week, mi = summerMi(d, summerOf(d) ?? 'slow', g, left);
    const group = d.roster.filter((a) => groupOf(d, a) === g && !a.injury);
    const tired = group.length > 0 && group.reduce((s, a) => s + a.fatigue, 0) / group.length > 1.1;
    const focus = left <= 3 ? 'hills' : 'base';
    return { focus: tired ? 'recovery' : focus, miles: clamp(tired ? Math.round(mi * 0.7) : mi, M.min, M.max),
      swaps: {}, doubles: false, through: false };
  }
  const ph = teamPhase(d);
  const opts = (d.part === 'indoor' || d.part === 'outdoor' ? TRACK_PLAN : PHASE_PLAN)[ph];
  const group = d.roster.filter((a) => groupOf(d, a) === g && !a.injury);
  const tired = group.length ? group.reduce((s, a) => s + a.fatigue, 0) / group.length : 0;
  let focus = opts[(e.week + 1) % opts.length];
  if (g === 'jv' && ph !== 'base') focus = e.week % 2 ? 'base' : 'threshold';
  const rest = opts.includes('track') && W.easeNow(d, group);
  if (rest) focus = 'base';
  if (tired > 1.1) focus = 'recovery';
  const miles = Math.round((M.def * (g === 'jv' ? 0.85 : PHASE_MILES[ph]) * (rest ? W.EASE : 1)) / 5) * 5;
  const mi = focus === 'recovery' ? Math.round((miles * 0.7) / 5) * 5 : miles;
  return { focus, miles: clamp(mi, M.min, M.max), swaps: {},
    doubles: miles >= M.ref * 0.95, through: e.type === 'meet' && !e.meet.champ && ph === 'base' && g === 'v' };
}
/** @param {Team} d */
export function applyTeamAuto(d) {
  if (!d.auto) return false;
  for (const g of /** @type {Group[]} */ (['v', 'jv'])) {
    const cp = teamCoach(d, g);
    if (cp) Object.assign(planOf(d, g), cp);
  }
  // anyone well short of their group's miles (back from injury, a lazy summer, new) builds back up to it
  for (const a of d.roster) if (!a.plan && !a.injury && jumpOf(a, planOf(d, groupOf(d, a)).miles) > 1.3) buildUp(d, a);
  const S = summerOf(d);
  if (S && SUMMERS[S].ease) easeSore(d);
  return true;
}

// --- the week ---------------------------------------------------------------------------
/** @type {Record<string, number>} */
const LOAD = { easy: 0.75, normal: 1, push: 1.15 };
/** @type {Record<string, number>} */
const LOAD_Q = { easy: 0.85, normal: 1, push: 1.08 };
/** Their miles a week over the last four weeks. @param {TeamRunner} a */
const recent = (a) => { const h = (a.miHist ?? []).slice(-4); return h.length ? h.reduce((s, x) => s + x, 0) / h.length : mpw(a); };
/**
 * How big a jump this week's miles are, 1.25 and up a risk (15 a week counts as nothing: anyone can start
 * there). Back up toward their peak, half as much again as the last month is safe; past it, only about
 * a twentieth more a week.
 * @param {TeamRunner} a @param {number} miles
 */
export function jumpOf(a, miles) {
  // back to mileage they've held before: the body remembers, half as much again over the last month is fine
  const peak = Math.max(20, a.peak ?? recent(a)), back = Math.min(miles, peak) / Math.max(15, recent(a)) / 1.25;
  // past their peak is new ground: much over a twentieth more a week, and it starts to tell
  const past = miles > peak ? (miles / peak) * (1.25 / 1.09) : 0; // (a steady 5% a week runs about 8% over the month's)
  return Math.max(back, past);
}
/** What a plan's extras add to the week's quality: strides, double threshold, more reps. @param {Plan} plan */
const extraQ = (plan) => (plan.strides ? 0.03 : 0) + (plan.swaps?.k1 === 'dthresh' || plan.swaps?.k2 === 'dthresh' ? 0.05 : 0);
/**
 * How much of a summer plan a high schooler runs on their own: the bought-in and the gritty most of it,
 * the rest less, some weeks nothing. @param {TeamRunner} a @param {RNG} rng @param {number} [more] a summer that gets more out of them
 */
function summerShare(a, rng, more = 0) {
  if (rng.chance(clamp(0.2 - a.buy * 0.15, 0.03, 0.2))) return 0.2; // a week away, or just didn't
  return clamp(0.45 + more + a.buy * 0.45 + ((a.grit ?? 1) - 1) * 0.25 + rng.normal(0, 0.08), 0.15, 1.05);
}
/**
 * Too much, too hard: a runner pushed past what they'll take may quit, each by their own grit. A warning
 * first, as a rule. High schoolers quit more readily than scholarship athletes.
 * @param {Team} d @param {TeamRunner} a @param {{ jump: number, rng: RNG, rep: WeekReport }} o
 */
function quitCheck(d, a, { jump, rng, rep }) {
  if (a.injury) return; // hurt, it's the injury they're fed up with
  const s = Math.max(0, jump - 1.3) * 1.6 + Math.max(0, a.fatigue - 0.9) * 1.3 + (a.load === 'push' ? 0.25 : 0)
    + Math.max(0, 0.45 - a.buy) * 1.4 + (a.injury > 2 ? 0.15 : 0);
  const p = clamp((0.0015 + 0.03 * s * s) * (d.tier === 'hs' ? 1.4 : 0.5) * (a.walk ? 1.4 : 1) / (a.grit ?? 1) ** 1.5, 0, 0.25);
  a.fed = p > 0.03 ? (a.fed ?? 0) + 1 : 0;
  if (a.fed === 1) { rep.fedUp.push(a); return; } // first, the grumbling
  if (rng.chance(p * (a.fed > 1 ? 1 : 0.3))) rep.quit.push(a);
}
/**
 * Train one runner. `raceWeek`: the varsity races on Saturday.
 * @param {Team} d
 * @param {TeamRunner} a
 * @param {{ rng: RNG, raceWeek: boolean, rep: WeekReport, fac?: number, life?: number, dev?: number, rest?: number }} o fac: the facilities'
 *   effect on injury risk; life: campus life's on morale, a week
 */
export function runnerWeek(d, a, { rng, raceWeek, rep, fac = 1, life = 0, dev = 1, rest = 0 }) {
  ensureRunner(a);
  mileCeiling(a, d.tier);
  // summer in high school: they run on their own, as much of the plan as they bother to
  const e0 = d.sched.at(d.wi), summer = !!e0 && 'summer' in e0 && !!e0.summer;
  // a build-up goes from what they've actually run: one who skipped the summer's starts it again
  if (!summer && a.plan?.ramp && jumpOf(a, a.plan.miles) > 1.3) a.plan.miles = Math.max(8, Math.round(recent(a) * 1.1));
  const g = groupOf(d, a), plan = planFor(d, a), own = !!a.plan;
  const races = raceWeek && g === 'v';
  const wk = W.buildWeek(plan, { raceWeek: races, through: plan.through && races });
  const sk = summerOf(d), S = sk && SUMMERS[sk], comp = summer && d.tier === 'hs' ? summerShare(a, rng, S?.share) : 1;
  let miles = Math.round(wk.miles * LOAD[a.load ?? 'normal'] * comp);
  if (S?.step) { const h = (a.miHist ?? []).slice(-3), was = h.reduce((s, x) => s + x, 0) / Math.max(1, h.length); miles = Math.min(miles, Math.max(8, Math.floor(was * S.step))); }
  // a sore runner kept on full training is likelier to get hurt; easing off settles it
  const mended = !!a.sore && a.load === 'easy';
  if (mended) { rep.settled.push(a); a.sore = null; }
  // more than their base can take: each runner's body by its own measure
  const jump = jumpOf(a, miles), riskMul = fac * (a.sore ? 2.5 : 1) * (1 + (Math.max(0, jump - 1.25) * 3) / (a.dur ?? 1));
  const devMul = buyMul(a) * (d.project === a.id ? 1.3 : 1) * dev;
  const was = a.injury;
  const r = trainWeek(a, { focus: plan.focus, miles, tier: d.tier, rng, week: wk, devMul, riskMul });
  if (r.injured) a.sore = null;
  if (S?.buy) a.buy = clamp(a.buy + S.buy, 0.05, 1);
  if (!was) W.sharpenWeek(a, wk);
  if (!was && !a.injury) { // the week's work, as a stimulus: done tired or half-hearted, it's worth less
    const tired = 1 - clamp((a.fatigue - 0.85) * 0.9, 0, 0.25);
    const q = clamp((QUAL[plan.focus] ?? 0.5) * (0.7 + 0.3 * clamp(a.buy, 0, 1)) * tired * LOAD_Q[a.load ?? 'normal'] + extraQ(plan), 0, 1);
    a.qHist = [...(a.qHist ?? []), q].slice(-8);
    a.qual = (a.qual ?? 0.55) + (q - (a.qual ?? 0.55)) * 0.1; // the work of months, not of a week
    a.fHist = [...(a.fHist ?? []), plan.focus].slice(-8);
  }
  a.wks = (a.wks ?? 0) + 1;
  const ran = was ? miles * 0.2 : miles; // hurt, they barely run
  a.base = (a.base ?? ran) + (ran - (a.base ?? ran)) * 0.07;
  a.peak = Math.max((a.peak ?? ran) * 0.997, recent(a)); // fades over a couple of years off
  if (!was) quitCheck(d, a, { jump, rng, rep });
  afterWeek(a, r.risk, rng, rep);
  buyWeek(d, a, plan, raceWeek, g);
  if (life) a.morale = clamp(a.morale + life, 0.1, 1);
  if (rest) a.fatigue = clamp(a.fatigue - rest, 0, 1.6);
  rampOn(d, a);
  if (mended && a.eased) easeOff(a, false); // the easy week done, and right again: back on what they were on
  return { r, wk, g: own ? 'own' : g };
}

/** @param {TeamRunner} a @param {number} risk @param {RNG} rng @param {WeekReport} rep */
function afterWeek(a, risk, rng, rep) {
  // the freelancer runs easy days too fast unless bought in
  if (a.pers === 'free' && a.buy < 0.5 && !a.injury) { a.fatigue = clamp(a.fatigue + 0.06, 0, 1.6);
    if (rng.chance(0.3)) rep.freelance.push(a); }
  // a warning before an injury: it's sore
  if (!a.injury && !a.sore && risk > 0.03 && rng.chance(clamp(risk * 7, 0, 0.6))) {
    a.sore = rng.pick(['shin', 'Achilles', 'calf', 'hamstring', 'foot', 'hip']);
    rep.sore.push(a);
  }
}

/** @param {Team} d @param {TeamRunner} a @param {Plan} plan @param {boolean} raceWeek @param {Group} g */
function buyWeek(d, a, plan, raceWeek, g) {
  const M = MILES[d.tier], picked = g === 'v' && !a.injury;
  let b = a.buy + (PERS[a.pers].base - a.buy) * 0.08;
  b += persBuy(a, plan.miles / M.def, raceWeek, g);
  if (picked) b += 0.01; // being picked matters to everyone
  if (a.load === 'push' && a.fatigue > 1.0) b -= 0.03;
  if (d.project === a.id) b += 0.03;
  if (g === 'v' && d.roster.some((x) => x.pers === 'leader' && d.lineup.includes(x.id) && !x.injury
    && x !== a)) b += 0.004;
  a.buy = +clamp(b, 0.05, 1).toFixed(3);
  a.morale = clamp(a.morale + (a.buy - 0.5) * 0.02, 0.1, 1);
}

/**
 * What a week does to buy-in, by personality: grinders want miles, racers want to race.
 * @param {TeamRunner} a
 * @param {number} load the plan's miles against the usual
 * @param {boolean} raceWeek
 * @param {Group} g
 */
function persBuy(a, load, raceWeek, g) {
  switch (a.pers) {
    case 'grinder':
      if (load >= 1) return 0.02;
      return load < 0.85 ? -0.03 : 0;
    case 'racer':
      if (!raceWeek || a.injury) return 0;
      return g === 'v' ? 0.03 : -0.05;
    case 'leader': case 'worrier': case 'free': case 'steady':
      return 0;
  }
}

/** @param {{ faded?: number, tone?: string, used: number }} r */
const feelWord = (r) => {
  if (r.faded) return 'Faded';
  if (r.tone === 'good') return 'Easy';
  if (r.tone === 'bad') return 'Struggled';
  return r.used > 0.75 ? 'Hard' : 'Solid';
};
/**
 * Each group's Tuesday session, run by everyone in it: the team's workout sheet.
 * @param {Team} d
 * @param {RNG} rng
 * @param {Partial<Record<Group, { days: { s: string, mi: number }[] }>>} weeks
 */
export function teamWorkouts(d, rng, weeks) {
  /** @type {NonNullable<Team['tw']>} */
  const out = { s: d.season, w: d.sched.at(d.wi)?.week ?? 0, groups: {} };
  for (const g of /** @type {Group[]} */ (['v', 'jv'])) {
    const wk = weeks[g];
    const key = wk?.days[1].s;
    if (!wk || !key || !SESSIONS[key].key || key === 'strides' || key === 'easy') continue;
    const rows = d.roster.filter((x) => groupOf(d, x) === g && !x.injury && !x.plan)
      .flatMap((a) => workoutRow(a, key, rng, wk.days[6].mi));
    if (rows.length) out.groups[g] = { key, line: W.sessionDetail(key), target: rows[0].target,
      rows: rows.sort((x, y) => x.avg - y.avg) };
  }
  d.tw = out;
  return out;
}
/**
 * One runner's line on the workout sheet (none if they didn't run it).
 * @param {TeamRunner} a
 * @param {string} key
 * @param {RNG} rng
 * @param {number} miles
 * @returns {WorkoutRow[]}
 */
function workoutRow(a, key, rng, miles) {
  // workouts.js builds its result up field by field: the fields it ends with are WorkoutResult's
  const r = /** @type {WorkoutResult | null} */ (/** @type {unknown} */ (
    W.runWorkout(a, key, { est: a.est, f: freshness(a) + rng.normal(0, 0.006), rng, miles })));
  if (!r) return [];
  if (r.shape) {
    // a workout reads a runner's shape to within several seconds either way: slower is only said when they really are, by a step of 5 s
    const t = +W.shape5k(a).toFixed(1), slow = t - (a.est1 ?? t) >= 2.5;
    r.trend = a.est - r.shape; a.est = r.shape; a.est1 = t;
    if (r.trend < 0 && !slow) r.trend = 0;
  }
  return [{ id: a.id, avg: +r.avg.toFixed(2), target: r.target ? +r.target.toFixed(2) : null, feel: r.feel,
    fs: feelWord(r),
    tone: r.tone, faded: r.faded ?? 0, shape: r.shape ?? null, trend: r.trend ?? null }];
}
/**
 * "Flying: …", "Struggling: …" from the workout sheet.
 * @param {Team} d
 * @param {(id: string) => string} name
 */
export function workoutNotes(d, name) {
  /** @type {{ t: string, k: 'good' | 'bad' }[]} */
  const L = [];
  const v = d.tw?.groups.v;
  if (!v) return L;
  // (someone who quit this week ran the workout, but is off the roster by the time it's told)
  const rows = v.rows.filter((r) => d.roster.some((x) => x.id === r.id));
  const best = rows.filter((r) => r.tone === 'good' || (r.trend ?? 0) >= 10);
  const bad = rows.filter((r) => r.faded);
  /** @param {WorkoutRow[]} rs */
  const names = (rs) => list(rs.slice(0, 3).map((r) => name(r.id)));
  const what = W.lc(SESSIONS[v.key].label);
  const were = best.length > 1 ? 'were' : 'was';
  if (best.length) L.push({ t: `Tuesday's ${what}: ${names(best)} ${were} flying.`, k: 'good' });
  if (bad.length) L.push({ t: `${names(bad)} faded on Tuesday.`, k: 'bad' });
  return L;
}

/**
 * Walk-ons: a quarter of them are late bloomers with more room to grow than anyone thinks.
 * @param {TeamRunner} a
 * @param {RNG} rng
 */
export function walkOn(a, rng) {
  a.walk = true;
  ensureRunner(a);
  if (rng.chance(0.25)) { a.tal = clamp(a.tal + 8, 40, 99); a.pot = clamp(a.pot + 8, 40, 99); }
  a.buy = Math.max(a.buy, 0.7); // happy to be here
  return a;
}

// Team talks: the talk for this meet, and its effect on a runner on the day (fraction of speed)
/** @param {Team} d */
export const talkFor = (d) => (d.talk?.key === `${d.season}:${d.wi}` ? d.talk.k : null);
/** @param {Team} d @param {string | null} k */
export function setTalk(d, k) {
  d.talk = k !== null && Object.hasOwn(TALKS, k) ? { key: `${d.season}:${d.wi}`, k: /** @type {TalkKey} */ (k) } : null;
}
/** @param {Team} d @param {TeamRunner} a */
export const talkFx = (d, a) => { const k = talkFor(d); return k ? TALKS[k].fx(a) : 0; };

/** What a runner would run for 5K now. @param {TeamRunner} a */
export const est5k = (a) => Math.round(a.est || W.shape5k(a));
/** @param {TeamRunner} a */
export const shapeText = (a) => fmtTime(est5k(a), 0);
