// Coaching the team (manager mode): two training groups on their own weeks (the varsity, the racing
// seven, and the JV), the coach's plan, team workouts, personalities and buy-in, sore runners,
// team talks and a development project. Bought-in runners get up to +15% from training.

import { clamp, hashStr, fmtTime } from '../util.js';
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
 * @typedef {{ settled: TeamRunner[], freelance: TeamRunner[], sore: TeamRunner[] }} WeekReport
 * @typedef {import('../util.js').RNG} RNG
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
  // how they respond to training, born with it and hidden until the coach has seen them a while
  const key = a.id || a.first + a.last;
  if (!((a.resp ?? 0) > 0)) a.resp = traitOf(key, 'resp', 0.38, 0.25, 1.9); // what a mile does for them
  if (!((a.mcap ?? 0) > 0)) a.mcap = traitOf(key, 'mcap', 0.16, 0.75, 1.45); // the miles they can absorb, x the usual
  if (!((a.qr ?? 0) > 0)) a.qr = traitOf(key, 'qr', 0.32, 0.3, 1.8); // what a good workout does for them
  if (!Array.isArray(a.qHist)) a.qHist = [];
  if (!Array.isArray(a.fHist)) a.fHist = [];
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
 * @typedef {{ focus: string, miles: number, ramp?: boolean }} OwnPlan
 */
/** The plan a runner trains on this week. @param {Team} d @param {TeamRunner} a @returns {Plan} */
export function planFor(d, a) {
  const g = planOf(d, groupOf(d, a));
  return a.plan ? { ...g, focus: a.plan.focus, miles: a.plan.miles } : g;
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
    if (plan) a.plan = { focus: plan.focus in FOCUS ? plan.focus : 'base', miles: clamp(Math.round(plan.miles), M.min, M.max), ...(plan.ramp ? { ramp: true } : {}) };
    else delete a.plan;
    n++;
  }
  return n;
}
/** Average weekly miles over the last eight weeks. @param {{ miHist?: number[] }} a */
export const mpw = (a) => { const h = a.miHist ?? []; return h.length ? Math.round(h.reduce((s, x) => s + x, 0) / h.length) : 0; };
/** How much a mile a week above the usual lifts the ceiling, by level, for a runner of average response. */
const MPW_POT = { hs: 0.3, college: 0.2, pro: 0.15 };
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
/** The miles a runner can absorb before more of them start to hurt. @param {TeamRunner} a @param {'hs' | 'college' | 'pro'} tier */
export const mileCap = (a, tier) => Math.round(MILES[tier].def * (a.mcap ?? 1) * 1.1);
/**
 * The ceiling: talent, then what their training has done to it. Miles lift it as far as the runner
 * can absorb them, by how much miles do for them; past that they wear the runner down. Workouts done
 * well and fresh, and a mix of them, lift it by how much workouts do for them. So a low-mileage runner
 * who answers to quality can match a high-mileage one who doesn't, and two runners on the same plan
 * can end up a long way apart.
 * @param {TeamRunner} a @param {'hs' | 'college' | 'pro'} tier
 */
export function mileCeiling(a, tier) {
  const p = ceilingParts(a, tier);
  a.pot = clamp(Math.round(a.tal + p.lift), 40, 99);
  return a.pot;
}
/** @param {TeamRunner} a @param {'hs' | 'college' | 'pro'} tier */
export function ceilingParts(a, tier) {
  const M = MILES[tier], k = MPW_POT[tier], m = mpw(a), cap = mileCap(a, tier), ref = M.def * 0.85;
  // the reference is what a season on the usual plan averages, race weeks and taper included
  const over = Math.max(0, m - cap);
  const miles = (Math.min(m, cap) - ref) * k * (m > ref ? a.resp ?? 1 : 1) - over * k * 1.2;
  const q = a.qHist?.length ? a.qHist.reduce((s, x) => s + x, 0) / a.qHist.length : 0.62;
  const kinds = new Set((a.fHist ?? []).filter((f) => f !== 'recovery' && f !== 'base')).size;
  const mix = a.fHist?.length ? [-1.5, 0, 0.8, 1.2][Math.min(3, kinds)] : 0;
  const work = ((q - 0.62) * 14 + mix) * (a.qr ?? 1);
  return { miles, work, lift: clamp(miles + work, -9, 11), cap, q };
}
/**
 * What the coach has learned of how a runner responds: nothing until they've coached them six weeks.
 * @param {TeamRunner} a @returns {string[]}
 */
export function responseNotes(a) {
  if ((a.wks ?? 0) < 6) return [];
  const out = [];
  const r = a.resp ?? 1, c = a.mcap ?? 1, q = a.qr ?? 1;
  if (r >= 1.3) out.push('Thrives on miles'); else if (r <= 0.72) out.push('More miles don’t do much for them');
  if (c >= 1.2) out.push('Handles big mileage'); else if (c <= 0.88) out.push('Breaks down on high mileage');
  if (q >= 1.3) out.push('Responds to workouts'); else if (q <= 0.72) out.push('Workouts don’t move them much');
  return out.length ? out : ['An ordinary responder'];
}
/**
 * A new runner who has run fewer miles than the group starts on a build-up to it.
 * @param {Team} d @param {TeamRunner} a
 */
export function buildUp(d, a) {
  const g = planOf(d, groupOf(d, a)), m = mpw(a);
  if (m < g.miles * 0.85) a.plan = { focus: 'base', miles: clamp(Math.round((m * 1.1) / 5) * 5, MILES[d.tier].min, g.miles), ramp: true };
}
/** A build-up's week: 5 more miles, and back on the group plan at the group's miles. @param {Team} d @param {TeamRunner} a */
function rampOn(d, a) {
  if (!a.plan?.ramp || a.injury) return;
  const g = planOf(d, groupOf(d, a));
  const next = Math.min(g.miles, a.plan.miles + Math.max(5, Math.round(a.plan.miles * 0.1 / 5) * 5));
  if (next >= g.miles) delete a.plan; else a.plan.miles = next;
}

// The coach's plan for each group, by phase towards the championship being peaked for; on the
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
/** @param {Team} d @returns {Phase} */
export function teamPhase(d) { const e = d.sched.at(d.wi); return e ? W.phaseAt(d, e.week) : 'base'; }
/** @param {Team} d @param {Group} g @returns {Plan | null} */
function teamCoach(d, g) {
  const e = d.sched.at(d.wi);
  if (!e) return null;
  const M = MILES[d.tier], ph = teamPhase(d);
  const opts = (d.part === 'indoor' || d.part === 'outdoor' ? TRACK_PLAN : PHASE_PLAN)[ph];
  const group = d.roster.filter((a) => groupOf(d, a) === g && !a.injury);
  const tired = group.length ? group.reduce((s, a) => s + a.fatigue, 0) / group.length : 0;
  let focus = opts[(e.week + 1) % opts.length];
  if (g === 'jv' && ph !== 'base') focus = e.week % 2 ? 'base' : 'threshold';
  if (tired > 1.1) focus = 'recovery';
  const miles = Math.round((M.def * (g === 'jv' ? 0.85 : PHASE_MILES[ph])) / 5) * 5;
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
  return true;
}

// --- the week ---------------------------------------------------------------------------
/** @type {Record<string, number>} */
const LOAD = { easy: 0.75, normal: 1, push: 1.15 };
/** @type {Record<string, number>} */
const LOAD_Q = { easy: 0.85, normal: 1, push: 1.08 };
/**
 * Train one runner. `raceWeek`: the varsity races on Saturday.
 * @param {Team} d
 * @param {TeamRunner} a
 * @param {{ rng: RNG, raceWeek: boolean, rep: WeekReport }} o
 */
export function runnerWeek(d, a, { rng, raceWeek, rep }) {
  ensureRunner(a);
  mileCeiling(a, d.tier);
  const g = groupOf(d, a), plan = planFor(d, a), own = !!a.plan;
  const races = raceWeek && g === 'v';
  const wk = W.buildWeek(plan, { raceWeek: races, through: plan.through && races });
  const miles = Math.round(wk.miles * LOAD[a.load ?? 'normal']);
  // a sore runner kept on full training is likelier to get hurt; easing off settles it
  if (a.sore && a.load === 'easy') { rep.settled.push(a); a.sore = null; }
  const cap = mileCap(a, d.tier), riskMul = (a.sore ? 2.5 : 1) * (1 + Math.max(0, miles - cap) / cap * 2.5);
  const devMul = buyMul(a) * (d.project === a.id ? 1.3 : 1);
  const was = a.injury;
  const r = trainWeek(a, { focus: plan.focus, miles, tier: d.tier, rng, week: wk, devMul, riskMul });
  if (r.injured) a.sore = null;
  if (!was) W.sharpenWeek(a, wk);
  if (!was && !a.injury) { // the week's work, as a stimulus: done tired or half-hearted, it's worth less
    const tired = 1 - clamp((a.fatigue - 0.85) * 0.9, 0, 0.25);
    a.qHist = [...(a.qHist ?? []), (QUAL[plan.focus] ?? 0.5) * (0.7 + 0.3 * clamp(a.buy, 0, 1)) * tired * LOAD_Q[a.load ?? 'normal']].slice(-8);
    a.fHist = [...(a.fHist ?? []), plan.focus].slice(-8);
  }
  a.wks = (a.wks ?? 0) + 1;
  afterWeek(a, r.risk, rng, rep);
  buyWeek(d, a, plan, raceWeek, g);
  rampOn(d, a);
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
  if (r.shape) { r.trend = a.est - r.shape; a.est = r.shape; }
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
  const best = v.rows.filter((r) => r.tone === 'good' || (r.trend ?? 0) >= 10);
  const bad = v.rows.filter((r) => r.faded);
  /** @param {WorkoutRow[]} rs */
  const names = (rs) => rs.slice(0, 3).map((r) => name(r.id)).join(', ');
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
