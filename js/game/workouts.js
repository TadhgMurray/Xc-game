// Training weeks built from real sessions, the workouts they produce, and the season plan.
//
// A week is seven days: easy runs, a Sunday long run and two key sessions (Tuesday, Thursday),
// from a preset (the old training focuses) with any key session swapped. Its intensity (`k`) and
// what each session develops (`parts`) feed the fitness/fatigue model in training.js.
//
// Key sessions are run against targets from the coach's read of your 5K shape, on the race
// model's physiology: critical speed and D′, the reserve spent above it and won back jogging.

import { clamp, RNG, fmtTime } from '../util.js';
import { physiology, fullName } from '../sim/athlete.js';
import { FOCUS, MILES, freshness, isObj } from './training.js';

/** @typedef {import('./training.js').Tier} Tier */
/** @typedef {import('./training.js').Attr} Attr */
/** @typedef {import('./career.js').Athlete} Ath */
/** @typedef {import('./career.js').Line} Line */
/**
 * @typedef {{ label: string, short: string, k: number, sh: number, parts: { focus: string, w: number }[],
 *   what: string, sharp?: number, slot?: 'long', key?: boolean, track?: boolean }} SessionDef
 */

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MI = 1609.344;

// `k`: intensity (an easy run is about 1). `sh`: share of the week's miles. `parts`: what it
// develops, as a share `w` of a full week of that focus. `sharp`: race-pace content.
/**
 * @param {[string, string, number, number]} l label, short, k, sh @param {string} what
 * @param {string} parts "focus:w focus:w" @param {Partial<SessionDef>} [more] @returns {SessionDef}
 */
const S = ([label, short, k, sh], what, parts = '', more = {}) => ({ label, short, k, sh, what, ...more,
  parts: parts ? parts.split(' ').map((p) => { const [focus, w] = p.split(':'); return { focus, w: +w }; }) : [] });
const KEY = { key: true }, LONG = /** @type {const} */ ({ slot: 'long' });
export const SESSIONS = {
  rest: S(['Rest day', 'Rest', 0, 0], 'No running.'),
  jog: S(['Recovery jog', 'Jog', 0.35, 0.7], 'Very easy.'),
  easy: S(['Easy run', 'Easy', 0.95, 1], 'Chatting pace.'),
  strides: S(['Easy run + strides', 'Strides', 1.0, 1], 'Easy, then 6 × 100 m.', 'speed:0.1', { sharp: 0.05 }),
  long: S(['Long run', 'Long', 1.1, 1.8], 'Easy and long.', 'base:0.45', LONG),
  trail: S(['Trail long run', 'Trail', 1.12, 1.8], 'Long, on soft hilly trails.', 'terrain:0.3 base:0.25', LONG),
  prog: S(['Progression run', 'Progression', 1.25, 1.8], 'Last 3 miles at tempo.', 'base:0.3 threshold:0.25', LONG),
  tempo: S(['Tempo run', 'Tempo', 1.45, 1.3], '20 minutes, comfortably hard.', 'threshold:0.5', { ...KEY, sharp: 0.05 }),
  cruise: S(['Cruise intervals', 'Cruise', 1.45, 1.3], '4 × 1 mile, 1 min jog.', 'threshold:0.5', { ...KEY, sharp: 0.05 }),
  vo2: S(['5K-pace kilometres', '6×1K', 1.75, 1.3], '6 × 1 km at 5K pace.', 'intervals:0.5', { ...KEY, sharp: 0.5 }),
  fast: S(['3K-pace 400s', '10×400', 1.6, 1.3], '10 × 400 m at 3K pace.', 'speed:0.3 intervals:0.2', { ...KEY, sharp: 0.5 }),
  hills: S(['Hill repeats', 'Hills', 1.6, 1.3], '8 × 300 m uphill.', 'hills:0.5', { ...KEY, sharp: 0.15 }),
  fartlek: S(['Fartlek', 'Fartlek', 1.35, 1.3], '1 min on, 1 min steady, on grass.',
    'threshold:0.2 intervals:0.15 terrain:0.1', { ...KEY, sharp: 0.15 }),
  racepace: S(['Race-pace reps', 'Race pace', 1.6, 1.3], 'Reps at race pace.', 'track:0.5', { ...KEY, sharp: 0.6, track: true }),
  race: S(['Race', 'Race', 1.8, 1.0], '', 'intervals:0.2 threshold:0.15', { sharp: 0.4 }),
};
/** @typedef {keyof typeof SESSIONS} SessionKey */
/** @param {unknown} k @returns {k is SessionKey} */
export const isSession = (k) => typeof k === 'string' && k in SESSIONS;
/** @param {string} k @returns {SessionDef | undefined} */
const sess = (k) => (isSession(k) ? SESSIONS[k] : undefined);

// where each session puts its load on the body
export const LOADS = {
  tempo: 'a little on Achilles, shins and knees', cruise: 'a little on Achilles, shins and knees',
  vo2: 'hamstrings and Achilles', fast: 'hamstrings, Achilles and hip flexors', hills: 'Achilles and knees',
  fartlek: 'spread around', racepace: 'Achilles and hamstrings (spikes)', strides: 'hamstrings, a little',
  trail: 'knees and hips, a little', prog: 'a little on Achilles and shins',
};
/** @typedef {'k1'|'k2'|'long'} Slot */
/** @type {SessionKey[]} */
const KEY_CHOICES = ['vo2', 'fast', 'tempo', 'cruise', 'hills', 'fartlek', 'racepace', 'strides', 'easy'];
/** What can go in each swappable slot. @type {Record<Slot, SessionKey[]>} */
export const SLOT_CHOICES = { k1: KEY_CHOICES, k2: [...KEY_CHOICES], long: ['long', 'trail', 'prog', 'easy'] };
export const SLOT_NAME = { k1: 'Tuesday session', k2: 'Thursday session', long: 'Sunday long run' };
/** @param {unknown} s @returns {s is Slot} */
export const isSlot = (s) => s === 'k1' || s === 'k2' || s === 'long';

/**
 * The presets are the old focuses as weeks: Tuesday, Thursday, Sunday (and any non-easy days).
 * @typedef {{ k1: SessionKey, k2: SessionKey, long: SessionKey, mon?: SessionKey, wed?: SessionKey,
 *   fri?: SessionKey, sat?: SessionKey, why: string }} Preset
 * @type {Record<string, Preset>}
 */
export const PRESETS = {
  base: { k1: 'fartlek', k2: 'strides', long: 'long', why: 'Miles and a fartlek.' },
  threshold: { k1: 'tempo', k2: 'cruise', long: 'long', why: 'Two tempo sessions.' },
  intervals: { k1: 'vo2', k2: 'tempo', long: 'long', why: 'Kilometres and a tempo.' },
  hills: { k1: 'hills', k2: 'fartlek', long: 'long', why: 'Hills and a fartlek.' },
  speed: { k1: 'fast', k2: 'strides', long: 'long', why: '400s and strides.' },
  terrain: { k1: 'fartlek', k2: 'strides', long: 'trail', why: 'Grass and trails.' },
  track: { k1: 'racepace', k2: 'tempo', long: 'long', why: 'Race pace and a tempo.' },
  recovery: { k1: 'jog', k2: 'jog', long: 'easy', mon: 'rest', wed: 'jog', fri: 'rest', sat: 'jog', why: 'Easy, two days off.' },
};

/**
 * @typedef {import('./career.js').Plan} Plan
 * @typedef {{ day: string, s: SessionKey, mi: number }} Day
 * @typedef {{ days: Day[], k: number, parts: import('./training.js').WeekPart[], sharp: number, vol: number,
 *   doubles: boolean, focus: string, miles: number, raceWeek: boolean, through: boolean, plan: Plan }} Week
 */

/**
 * A week from a plan. `raceWeek`: Saturday is a race; unless you train through it, Thursday goes
 * easy and the miles drop by a fifth.
 * @param {Plan} plan @param {{ raceWeek?: boolean, through?: boolean }} [o] @returns {Week}
 */
export function buildWeek(plan, { raceWeek = false, through = false } = {}) {
  /** @type {Required<Preset>} */
  const P = { mon: 'easy', wed: 'easy', fri: 'strides', sat: 'easy', ...PRESETS[plan.focus] ?? PRESETS.base };
  /** @param {Slot} k */
  const slot = (k) => { const s = plan.swaps?.[k]; return isSession(s) ? s : P[k]; };
  const days = [P.mon, slot('k1'), P.wed, slot('k2'), P.fri, P.sat, slot('long')];
  const cut = raceWeek && !through;
  if (raceWeek) {
    days[5] = 'race';
    days[4] = 'jog';
    if (cut && sess(days[3])?.key) days[3] = 'strides';
  }
  const miles = cut ? Math.round(plan.miles * 0.8) : plan.miles;
  // doubles: a second short run on three days spreads the miles over more, shorter runs
  const dbl = !!plan.doubles && !cut && plan.focus !== 'recovery';
  return { ...weekLoad(days, miles), vol: dbl ? 0.85 : 1, doubles: dbl, miles, raceWeek, through: raceWeek && through, plan };
}
/** The days' miles, intensity, sharpness and what they develop. @param {SessionKey[]} days @param {number} miles */
function weekLoad(days, miles) {
  const shTot = days.reduce((s, d) => s + SESSIONS[d].sh, 0) || 1;
  let k = 0, sharp = 0;
  /** @type {Week['parts']} */
  const parts = [];
  /** @type {Partial<Record<string, number>>} */
  const lean = {};
  const out = days.map((d, i) => {
    /** @type {SessionDef} */
    const D = SESSIONS[d], share = D.sh / shTot;
    k += share * D.k;
    sharp += D.sharp ?? 0;
    for (const p of D.parts) {
      parts.push({ src: d, focus: p.focus, w: p.w });
      lean[p.focus] = (lean[p.focus] ?? 0) + p.w;
    }
    return { day: DAYS[i], s: d, mi: Math.round(miles * share) };
  });
  // the focus the week leans on most (one with no hard running is a recovery week)
  const top = Object.entries(lean).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0] ?? 'base';
  return { days: out, k: +k.toFixed(3), parts, sharp: Math.min(1, sharp), focus: k < 0.75 ? 'recovery' : top };
}

// --- shape: what your legs can do -------------------------------------------------------------
/** Even-paced time for a distance from critical speed and D′. @param {number} d @param {number} cs @param {number} dp */
const evenTime = (d, cs, dp) => (d - dp) / cs;
/** Your rested 5K "shape": today's ratings and fitness, race-week fatigue. @param {Ath} ath */
export function shape5k(ath) {
  const ph = physiology(ath, { freshness: freshness({ ...ath, fatigue: Math.min(ath.fatigue, 0.35) }) });
  return evenTime(5000, ph.cs, ph.dprime);
}
/** From a 5K shape to another distance, on your own D′. @param {Ath} ath @param {number} t5 @param {number} d */
export function equiv(ath, t5, d) {
  const dp = physiology(ath).dprime;
  return evenTime(d, (5000 - dp) / t5, dp);
}
/** @param {number} v m/s */
const perMile = (v) => fmtTime(MI / v, 0);
/** First value whose limit `x` is under, else `last`. @template T @param {number} x @param {[number, T][]} t @param {T} last */
const band = (x, t, last) => t.find(([lim]) => x < lim)?.[1] ?? last;

// --- the workouts ------------------------------------------------------------------------------
/** @typedef {{ n: number, d: number, rest: number, at?: number, thr?: boolean }} RepSpec `at`: race pace of this distance */
/** @type {Partial<Record<string, RepSpec>>} */
const REPS = { vo2: { n: 6, d: 1000, rest: 90, at: 5000 }, fast: { n: 10, d: 400, rest: 60, at: 3000 },
  cruise: { n: 4, d: MI, rest: 60, thr: true } };
/** @param {number} n @param {number} d */
const rp = (n, d, rest = 120) => ({ n, d, rest });
/** @type {Partial<Record<number, RepSpec>>} */
const RACEPACE = { 800: rp(6, 200), 1000: rp(6, 300), 1500: rp(6, 400), 1600: rp(6, 400), 3200: rp(5, 800),
  1609: rp(6, 400), 3000: rp(5, 800), 3219: rp(5, 800), 5000: rp(5, 1000), 10000: rp(4, 2000, 90) };
/** @param {number | null | undefined} ev @returns {RepSpec} */
export const racepaceSpec = (ev) => RACEPACE[ev ?? 5000] ?? rp(5, 1000);
const THR = 0.965; // threshold pace: about 96.5% of critical speed (roughly one-hour race pace)
const TAU = 330; // seconds for D′ to win back about two thirds of what it lost, jogging

/** @param {string} key @param {number | null | undefined} event @returns {RepSpec | undefined} */
const repSpec = (key, event) => (key === 'racepace' ? { ...racepaceSpec(event), at: event ?? 5000 } : REPS[key]);
/** @param {string} key @param {number | null} [event] */
export function sessionDetail(key, event) {
  if (key !== 'racepace' || !event) return sess(key)?.what ?? '';
  const r = racepaceSpec(event);
  return `${r.n} × ${r.d} m at ${event} m pace, ${r.rest / 60} min jog.`;
}

/**
 * @typedef {{ key: string, label: string, reps: number[], tone: string, feel: string, avg: number,
 *   target?: number | null, d?: number, n?: number, rest?: number, at?: number, thr?: boolean, used?: number,
 *   faded?: number, reveals?: boolean, shape?: number | null, dist?: number | null, day?: string, mate?: string | null,
 *   group?: boolean, trend?: number | null }} Workout
 * @typedef {{ est: number, f?: number, rng: RNG, event?: number | null, miles?: number, pace?: number | null }} RunOpts
 * @typedef {{ cs: number, dp: number, csE: number, dpE: number, f: number }} Legs
 */

/**
 * Runs one session. `est`: the coach's read of your 5K shape (the targets); `f`: today's form.
 * Returns the reps, targets, how it felt and (`shape`) what it says about you, or null.
 * @param {Ath} ath @param {string} key @param {RunOpts} o @returns {Workout | null}
 */
export function runWorkout(ath, key, { est, f = 0, rng, event = null, miles = 0, pace = null }) {
  const S = sess(key);
  if (!S) return null;
  const base = physiology(ath), ph = physiology(ath, { freshness: f });
  /** @type {Legs} */
  const L = { cs: ph.cs, dp: ph.dprime, csE: (5000 - base.dprime) / est, dpE: base.dprime, f }; // csE: what targets assume
  const spec = repSpec(key, event);
  /** @type {Partial<Workout> | null} */
  let r = null;
  if (spec) r = repSession(spec, L, rng, pace);
  else if (key === 'tempo') r = tempoRun(L, rng);
  else if (key === 'hills') r = hillReps(ath, L, rng);
  else if (key === 'fartlek') r = fartlek(L);
  else if (S.slot === 'long') r = longRun(ath, key, L, rng, miles);
  if (!r) return null;
  const out = /** @type {Workout} */ ({ key, label: S.label, reps: [], tone: '', ...r });
  if (out.reveals) out.shape = Math.round((shape5k(ath) * (1 + rng.normal(0, 0.005))) / 5) * 5; // the coach's read
  return out;
}

/** @param {RepSpec} spec @param {Legs} L */
const repTarget = (spec, L) => (spec.thr ? L.csE * THR : (spec.at ?? 5000) / evenTime(spec.at ?? 5000, L.csE, L.dpE));
/** @param {number} r pace over critical speed @param {string} grind @returns {[string, string]} */
function thrFeel(r, grind) {
  return band(r, [[0.94, ['Felt easy.', 'good']], [0.975, ['Comfortably hard.', '']]], [grind, '']);
}

/** Reps, with D′ spent above critical speed and won back on the jog. @param {RepSpec} spec @param {Legs} L @param {RNG} rng @param {number | null} pace */
function repSession(spec, L, rng, pace) {
  const { cs, dp } = L, vT = repTarget(spec, L);
  const vGo = pace ? spec.d / pace : vT;
  const quick = pace ? 0 : clamp((cs / L.csE - 1) * 0.5, 0, 0.012); // fitter than the targets: a little quick
  /** @param {number} v */
  const costOf = (v) => (v > cs ? spec.d * (1 - cs / v) : 0);
  let W = dp, minW = dp, faded = 0;
  const reps = [];
  for (let i = 0; i < spec.n; i++) {
    let v = vGo * (1 + quick + rng.normal(0, 0.003));
    if (costOf(v) > W * 0.98) { // the reserve is gone: hold what you can
      const room = Math.max(0, W * 0.9);
      v = Math.min(v, room > 1 ? cs / (1 - room / spec.d) : cs * 0.99);
      faded++;
    }
    W = Math.max(0, W - costOf(v));
    minW = Math.min(minW, W);
    reps.push(spec.d / v);
    W += (dp - W) * (1 - Math.exp(-spec.rest / TAU));
  }
  const used = 1 - minW / dp;
  /** @type {[string, string]} */
  let feel = faded ? [`Faded over the last ${faded > 1 ? `${faded} reps` : 'rep'}.`, 'bad']
    : band(used, [[0.45, ['Smooth, with more in the tank.', 'good']], [0.75, ['Hard but controlled.', '']]],
      ['Hit them all, just.', '']);
  if (spec.thr && !faded) feel = vT / cs >= 0.975 ? ['A grind by the last one.', 'bad'] : thrFeel(vT / cs, '');
  return { reps, target: spec.d / vT, d: spec.d, n: spec.n, rest: spec.rest, at: spec.at, thr: !!spec.thr,
    avg: reps.reduce((s, x) => s + x, 0) / reps.length, used, faded, feel: feel[0], tone: feel[1], reveals: true };
}
/** @param {Legs} L @param {RNG} rng */
function tempoRun(L, rng) {
  const vT = L.csE * THR, r = vT / L.cs, held = r <= 0.995;
  const v = held ? vT * (1 + rng.normal(0, 0.003)) : L.cs * 0.985;
  const [feel, tone] = held ? thrFeel(r, 'A grind at the end.') : ['Slowed in the second half.', 'bad'];
  return { target: MI / vT, avg: MI / v, dist: (1200 * v) / MI, thr: true, feel, tone, reveals: true };
}
/** Hard uphill reps at about 3K effort. @param {Ath} ath @param {Legs} L @param {RNG} rng */
function hillReps(ath, L, rng) {
  const v = (3000 / evenTime(3000, L.cs, L.dp)) * (0.7 + 0.0018 * ath.a.hil);
  const reps = Array.from({ length: 8 }, (_, i) => (300 / v) * (1 + Math.max(0, -L.f) * 0.25 * (i / 7) + rng.normal(0, 0.006)));
  const [feel, tone] = band(L.f, [[-0.012, ['Your legs were heavy and the last reps dragged.', 'bad']]],
    L.f > 0.008 ? ['Strong every time up.', 'good'] : ['Solid.', '']);
  return { d: 300, n: 8, rest: 120, reps, avg: reps.reduce((s, x) => s + x, 0) / 8, feel, tone };
}
/** @param {Legs} L */
function fartlek(L) {
  const vOn = (5000 / evenTime(5000, L.cs, L.dp)) * 0.97, vOff = L.cs * 0.8;
  const dist = (15 * 60 * (vOn + vOff)) / MI;
  const [feel, tone] = L.f < -0.012 ? ['Faded as it went on.', 'bad'] : ['Good rhythm.', ''];
  return { dist, avg: 1800 / dist, feel, tone }; // avg: seconds per mile overall
}
/** @param {Ath} ath @param {string} key @param {Legs} L @param {RNG} rng @param {number} miles */
function longRun(ath, key, L, rng, miles) {
  const v = L.cs * (key === 'prog' ? 0.8 : 0.76) * (1 + rng.normal(0, 0.006));
  const [feel, tone] = band(ath.fatigue, [[0.6, ['Easy all the way.', 'good']], [0.95, ['Tired over the last few miles.', '']]],
    ['Heavy legs from the start.', 'bad']);
  const prog = key === 'prog' ? ` Last 3 miles at ${perMile(L.csE * THR)}/mi.` : '';
  return { dist: Math.max(4, miles), avg: MI / v, feel: feel + prog, tone };
}

/** @param {number} d metres */
function distWord(d) {
  if (d === MI) return 'mile';
  if (d === 1000) return 'km';
  return d > 1000 ? `${d / 1000} km` : `${d} m`;
}
/** The target, as the coach would write it on the board. @param {Ath} ath @param {number} est @param {string} key @param {number | null} [event] */
export function targetText(ath, est, key, event = null) {
  const dpE = physiology(ath).dprime;
  const csE = (5000 - dpE) / est;
  const spec = repSpec(key, event);
  if (spec) return `${fmtTime(spec.d / repTarget(spec, { cs: 0, dp: 0, csE, dpE, f: 0 }), spec.d < 1000 ? 1 : 0)} per ${distWord(spec.d)}`;
  if (key === 'tempo') return `${perMile(csE * THR)}/mi`;
  if (key === 'hills') return 'hard up, easy jog down';
  if (key === 'fartlek') return 'hard minutes at 5K–10K effort';
  if (key === 'prog') return `${perMile(csE * 0.76)}/mi, last 3 at ${perMile(csE * THR)}`;
  return sess(key)?.slot === 'long' || key === 'easy' ? `about ${perMile(csE * 0.76)}/mi` : '';
}

/** One diary line: "6 × 1 km at 5K pace (target 3:20): 3:19, 3:20 … avg 3:20.6" @param {Workout | null} r */
export function workoutLine(r) {
  if (!r) return '';
  const dist = r.dist ?? 0;
  switch (r.key) {
    case 'hills': return `Hill repeats, 8 × 300 m up a 6% grade: average ${fmtTime(r.avg, 1)}, last two ${fmtTime((r.reps[6] + r.reps[7]) / 2, 1)}.`;
    case 'tempo': return `Tempo run, 20 min at ${fmtTime(r.avg, 0)}/mi (target ${fmtTime(r.target, 0)}/mi): ${dist.toFixed(1)} miles.`;
    case 'fartlek': return `Fartlek, 30 min of 1 on, 1 off: ${dist.toFixed(1)} miles, ${fmtTime(r.avg, 0)}/mi average.`;
    default: break;
  }
  if (!r.reps.length) return `${r.label}: ${Math.round(dist)} miles at ${fmtTime(r.avg, 0)}/mi.`;
  const d = r.d ?? 0, dec = d < 1000 ? 1 : 0;
  const reps = r.reps.map((t) => fmtTime(t, dec)).join(', ');
  const len = d === MI ? '1 mile' : distWord(d).replace(/^km$/, '1 km');
  return `${r.label}, ${r.n} × ${len} (target ${fmtTime(r.target, dec)}): ${reps}.`;
}
/** @param {Workout | null | undefined} r @param {Ath} ath @param {number | null} [event] */
export function shapeLine(r, ath, event) {
  if (!r?.shape) return '';
  const at = event && event !== 5000 ? `, ${fmtTime(equiv(ath, r.shape, event), event < 3000 ? 1 : 0)} for ${event} m` : '';
  return `${fmtTime(r.shape, 0)} 5K shape${at}.`;
}

// --- sharpening and going stale --------------------------------------------------------------
/**
 * Race-pace work in the last few weeks sharpens you (up to about 0.4% on race day). After four
 * weeks of it in a row each adds staleness (up to −0.6%); an easier week clears it.
 * @param {{ sharp?: number, stale?: number, sharpRun?: number }} a @param {{ sharp: number } | null} week
 * @returns {Line | null} a diary line when something changes
 */
export function sharpenWeek(a, week) {
  const S = week?.sharp ?? 0, was = a.stale ?? 0;
  a.sharp = +clamp((a.sharp ?? 0) * 0.55 + 0.45 * S, 0, 1).toFixed(3);
  const run = (a.sharpRun = S >= 0.6 ? (a.sharpRun ?? 0) + 1 : 0);
  const stale = (a.stale = run > 4 ? +clamp((run - 4) * 0.25, 0, 1).toFixed(2) : +Math.max(0, was - 0.5).toFixed(2));
  if (stale > was && stale >= 0.25) return { t: `${run} race-pace weeks in a row. Your legs feel flat.`, k: 'bad' };
  return was >= 0.25 && stale < was ? { t: 'Legs feel fresh again.', k: 'good' } : null;
}

// --- the season plan ---------------------------------------------------------------------------
export const PHASES = {
  base: { label: 'Base', what: 'Miles and hills.' },
  build: { label: 'Build', what: 'Tempos and 5K pace.' },
  sharpen: { label: 'Sharpen', what: 'Race pace, less volume.' },
  taper: { label: 'Taper', what: 'Less mileage, with some speed kept in.' },
  hold: { label: 'Championships', what: 'Easy weeks between the big races.' },
};
/** @typedef {keyof typeof PHASES} Phase */

/**
 * Minimal views of the career and schedule (owned by career.js) that this file uses.
 * @typedef {{ key: string, name: string, champ?: string | boolean, needs?: string }} WMeet
 * @typedef {{ week: number, type: 'train' } | { week: number, type: 'meet', meet: WMeet }} SchedEntry
 * @typedef {Extract<SchedEntry, { type: 'meet' }>} MeetEntry
 * @typedef {{ key: string, id: DecisionId | null, choice: string | null }} WeekEvent
 * @typedef {{ s: number, part: string, w: number, day?: string, key: string, avg: number, target: number | null,
 *   reps: number[], feel: string, tone: string, shape: number | null, dist: number | null, mate: string | null }} LogRow
 * @typedef {{ s: number, part: string, w: number, mi: number, x: number, ph: Phase, k: number, f: string,
 *   sh: number }} HistWeek a week's mileage, kept for the season's chart
 * @typedef {{ s: number, part: string, w: number, n: number }} LastWeek the week whose workouts are shown
 * @typedef {{ log: LogRow[], hist: HistWeek[], gains: Record<string,
 *   Record<string, Partial<Record<string, number>>>>, count: Record<string, Partial<Record<string, number>>>,
 *   target: Partial<Record<string, string>>, est: number, warm: string, ev?: WeekEvent, recent?: unknown,
 *   last?: LastWeek }} WkState
 * @typedef {{ season: number, part?: string, wi: number, sched: SchedEntry[], qual?: Partial<Record<string, unknown>>,
 *   wk?: unknown, ath?: Ath }} WPlanner the season plan's view: also the team manager's programme
 * @typedef {WPlanner & { ath: Ath, tier: Tier, year: number, plan: Plan, mates?: Ath[], coached?: boolean,
 *   seed: number, track?: { events?: number[] }, rivals?: { ath: Ath, team: { name: string } }[],
 *   history?: HistRow[], raceForm?: { fat: number } | null, raceWarm?: { k: string, eff: number, temp: number } | null }} WCareer
 * @typedef {{ s: number, key: string, meet: string, form?: number | null }} HistRow
 */

/** @param {WPlanner} c */
const keyOf = (c) => `${c.season}:${c.part ?? 'xc'}`;

/** The workout state, filled in for older or mangled saves. @param {WPlanner} c @returns {WkState} */
export function ensureWk(c) {
  const w = isObj(c.wk) ? c.wk : {};
  c.wk = w;
  for (const k of ['log', 'hist']) if (!Array.isArray(w[k])) w[k] = [];
  for (const k of ['gains', 'count', 'target']) if (!isObj(w[k])) w[k] = {};
  if (!(typeof w.est === 'number' && w.est > 0)) w.est = c.ath ? Math.round(shape5k(c.ath)) : 1200;
  if (!(typeof w.warm === 'string' && w.warm in WARMUPS)) w.warm = 'std';
  return /** @type {WkState} */ (w);
}
/** @param {WPlanner} c @returns {MeetEntry[]} */
const champs = (c) => c.sched.filter((e) => e.type === 'meet' && !!e.meet.champ).map((e) => /** @type {MeetEntry} */ (e));
/** Whether the meet that qualifies you for this one has been run. @param {WPlanner} c @param {MeetEntry} e */
function qualDecided(c, e) {
  if (!e.meet.needs) return true;
  const i = c.sched.findIndex((x) => x.type === 'meet' && x.meet.key === e.meet.needs);
  return i < 0 || i < c.wi;
}
/** @param {WPlanner} c @param {MeetEntry} e */
const reachable = (c, e) => !e.meet.needs || !!c.qual?.[e.meet.needs];

/**
 * The race you're peaking for: your pick, or the last championship you're sure of running (once you
 * qualify for the next round, that one), or the next you can still get to.
 * @param {WPlanner} c @returns {MeetEntry | null}
 */
export function targetMeet(c) {
  const list = champs(c);
  const last = list.at(-1);
  if (!last) return null;
  const pick = list.find((e) => e.meet.key === ensureWk(c).target[keyOf(c)]);
  if (pick && (reachable(c, pick) || !qualDecided(c, pick))) return pick;
  const curWeek = c.sched[Math.min(c.wi, c.sched.length - 1)]?.week ?? 0;
  const sure = list.filter((e) => reachable(c, e));
  if (sure.length) return sure[sure.length - 1];
  return list.filter((e) => e.week >= curWeek && !qualDecided(c, e)).at(-1) ?? last;
}
/** @param {WPlanner} c @param {string} key */
export function setTarget(c, key) { ensureWk(c).target[keyOf(c)] = key; }
/** @type {[number, Phase][]} weeks out from the target, most first */
const PHASE_AT = [[6, 'base'], [2, 'build'], [1, 'sharpen'], [0, 'taper']];
/** @param {WPlanner} c @param {number} week @returns {Phase} */
export function phaseAt(c, week, T = targetMeet(c)) {
  if (!T) return 'base';
  return PHASE_AT.find(([n]) => T.week - week >= n)?.[1] ?? 'hold';
}
/** @param {WPlanner} c */
export function seasonPlan(c) {
  const T = targetMeet(c);
  return { target: T, weeks: c.sched.map((e) => ({ week: e.week, phase: phaseAt(c, e.week, T),
    meet: e.type === 'meet' ? e.meet : null, target: e === T })) };
}

// The coach's plan for this week (high school, the pros and the track), by phase.
/** @type {Record<'xc'|'track', Record<Phase, string[]>>} */
const PHASE_PLAN = {
  xc: { base: ['base', 'hills'], build: ['threshold', 'intervals'], sharpen: ['intervals'], taper: ['speed'],
    hold: ['intervals', 'threshold'] },
  track: { base: ['base', 'threshold'], build: ['track', 'intervals'], sharpen: ['track'], taper: ['track'],
    hold: ['track', 'threshold'] },
};
const PHASE_MILES = { base: 1, build: 1, sharpen: 0.85, taper: 0.65, hold: 0.8 };
/** @param {{ tier: Tier, year: number }} c */
export function baseMiles(c) {
  const M = MILES[c.tier];
  return c.tier === 'hs' ? clamp(25 + 5 * clamp(c.year, 1, 4), M.min, M.max) : M.def;
}
/** Up to 10% over the last three weeks' average, toward `target`. @param {Ath} a @param {number} target @param {{ min: number, max: number }} M */
function ramp(a, target, M) {
  const h = a.miHist.slice(-3);
  const recent = h.length ? h.reduce((s, x) => s + x, 0) / h.length : 0;
  return clamp(Math.min(target, Math.max(M.min, Math.round((recent * 1.1) / 5) * 5)), M.min, M.max);
}
/** @param {number} x */
const to5 = (x) => Math.round(x / 5) * 5;
/**
 * @typedef {{ focus: string, miles: number, swaps: {}, doubles: boolean, through: boolean, why: string,
 *   phase: Phase }} CoachWeek
 * @param {WCareer} c @returns {CoachWeek | null}
 */
export function coachWeek(c) {
  const e = c.sched.at(c.wi);
  if (!e) return null;
  const a = c.ath, M = MILES[c.tier];
  const ph = phaseAt(c, e.week);
  const opts = PHASE_PLAN[c.part === 'track' ? 'track' : 'xc'][ph];
  let focus = opts[(e.week + 1) % opts.length];
  let miles = to5(baseMiles(c) * PHASE_MILES[ph]);
  let why = PHASES[ph].what;
  const more = c.sched.slice(c.wi).some((x) => x.type === 'meet' && (reachable(c, x) || !qualDecided(c, x)));
  if (!more) [focus, miles, why] = ['base', baseMiles(c), 'No more races this season, so it\'s easy mileage.'];
  if ((a.stale ?? 0) >= 0.25 && ph !== 'taper') [focus, why] = ['base', 'You\'ve gone stale, so this week is easy.'];
  if (a.fatigue > 1.05) [focus, miles, why] = ['recovery', to5(miles * 0.7), 'You\'re too tired for anything but a recovery week.'];
  if (focus !== 'recovery') miles = ramp(a, miles, M);
  return { focus, miles: clamp(miles, M.min, M.max), swaps: {}, doubles: miles >= M.ref * 0.95,
    through: e.type === 'meet' && !e.meet.champ && ph === 'base', why, phase: ph };
}
/** Keeps an `auto` plan on the coach's plan, or on `collegePlan` (a college coach's). @param {WCareer} c @param {{ focus: string, miles: number } | null} [collegePlan] */
export function applyAuto(c, collegePlan = null) {
  const p = c.plan;
  if (!p.auto) return false;
  const cp = collegePlan ? { ...collegePlan, doubles: collegePlan.miles >= MILES[c.tier].ref * 0.95, through: false } : coachWeek(c);
  if (!cp) return false;
  Object.assign(p, { focus: cp.focus in FOCUS ? cp.focus : 'base', miles: cp.miles, swaps: {}, doubles: cp.doubles, through: cp.through });
  return true;
}
/** @param {{ plan?: Partial<Plan>, tier: Tier }} c */
export function ensurePlan(c, { auto = false } = {}) {
  const p = (c.plan ??= { focus: 'base', miles: MILES[c.tier].def });
  const sw = (p.swaps = isObj(p.swaps) ? p.swaps : {});
  /** @type {Partial<Record<string, string[]>>} */
  const choices = SLOT_CHOICES;
  for (const k of Object.keys(sw)) if (!choices[k]?.includes(sw[k] ?? '')) delete sw[k];
  p.auto ??= auto;
  p.doubles = !!p.doubles;
  p.through = !!p.through;
  return /** @type {Plan} */ (p);
}

// --- this week's decision -----------------------------------------------------------------
// At most one, shown on the hub with a sensible default, so pressing Train never waits on it.
/** @param {SessionKey} s */
const hard = (s) => !!sess(s)?.key && s !== 'strides' && s !== 'easy';
/** @param {SessionKey} s */
const sessName = (s) => lc(SESSIONS[s].label);
/**
 * @typedef {{ when: (c: WCareer, wk: Week) => boolean, p: number, text: (c: WCareer, wk: Week) => string,
 *   opts: Record<string, { label: string, sub: string }>, def: string }} Decision
 */
/** @satisfies {Record<string, Decision>} */
export const DECISIONS = {
  group: {
    when: (c, wk) => c.tier !== 'pro' && (c.mates ?? []).length >= 3 && ['vo2', 'fast', 'cruise', 'tempo'].includes(wk.days[1].s),
    p: 0.22,
    text: (_c, wk) => `The top group asks you along for Tuesday's ${sessName(wk.days[1].s)}. They run it a bit quicker.`,
    opts: { join: { label: 'Run with them', sub: 'Harder, and more gain' }, own: { label: 'Stick to your paces', sub: '' } },
    def: 'own',
  },
  heavy: {
    when: (c, wk) => c.ath.fatigue > 0.8 && hard(wk.days[3].s) && !wk.raceWeek,
    p: 0.6,
    text: (_c, wk) => `Your legs are heavy, and there's a ${sessName(wk.days[1].s)} on Tuesday and a ${sessName(wk.days[3].s)} on Thursday.`,
    opts: { push: { label: 'Do both sessions', sub: 'More fatigue' }, ease: { label: 'Ease off Thursday', sub: 'Lose a session' } },
    def: 'push',
  },
  partner: {
    when: (c, wk) => (c.mates ?? []).length > 0 && wk.days[6].s === 'long',
    p: 0.12,
    text: (c) => `${fullName(partnerOf(c))} wants company on the trails Sunday.`,
    opts: { trail: { label: 'Trails together', sub: 'Softer ground, some company' }, solo: { label: 'Road loop, solo', sub: '' } },
    def: 'trail',
  },
  dance: {
    when: (c) => c.tier === 'hs' && c.part !== 'track' && (c.sched[c.wi]?.week ?? 0) >= 3,
    p: 0.05,
    text: () => 'Homecoming is Saturday night.',
    opts: { go: { label: 'Go', sub: 'Tired Sunday' }, skip: { label: 'Stay in', sub: 'Fresh long run' } },
    def: 'go',
  },
  coach: {
    when: (c) => { const cw = c.tier === 'hs' && !c.coached && !c.plan.auto ? coachWeek(c) : null; return !!cw && cw.focus !== c.plan.focus; },
    p: 0.25,
    text: (c) => `Coach wants ${lc(FOCUS[/** @type {keyof FOCUS} */ (coachWeek(c)?.focus ?? 'base')].label)} this week.`,
    opts: { follow: { label: 'Do the coach\'s week', sub: 'Coach is pleased' }, own: { label: 'Stick to your plan', sub: 'Coach is less pleased' } },
    def: 'own',
  },
  altitude: {
    when: (c) => c.tier === 'pro' && c.part !== 'track',
    p: 0.07,
    text: () => 'Your group is off to Flagstaff for altitude.',
    opts: { go: { label: 'Go to altitude', sub: 'Bigger gains, hard first week' }, stay: { label: 'Stay home', sub: '' } },
    def: 'go',
  },
};
/** @typedef {keyof typeof DECISIONS} DecisionId */
/** Lower-cases a label mid-sentence, but not "5K-pace kilometres". @param {string} s */
export const lc = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/** The team-mate closest to your shape. @param {WCareer} c */
function partnerOf(c) {
  const me = shape5k(c.ath);
  return [...(c.mates ?? [])].sort((x, y) => Math.abs(shape5k(x) - me) - Math.abs(shape5k(y) - me))[0];
}
/** This week's decision (deterministic for the week), or null. @param {WCareer} c @param {Week} wk */
export function weekDecision(c, wk) {
  const w = ensureWk(c);
  const key = `${keyOf(c)}:${c.wi}`;
  if (w.ev?.key === key) return w.ev.id ? w.ev : null;
  const rng = new RNG((c.seed || 1) + c.season * 389 + c.wi * 53 + (c.part === 'track' ? 7 : 0));
  const recent = Array.isArray(w.recent) ? w.recent : [];
  /** @type {WeekEvent} */
  const ev = { key, id: null, choice: null };
  if (!(c.ath.injury > 0) && c.ath.body?.mode !== 'rest') {
    for (const [id, D] of /** @type {[DecisionId, Decision][]} */ (Object.entries(DECISIONS))) {
      if (!rng.chance(D.p) || recent.includes(id)) continue;
      if (safeWhen(D, c, wk)) { ev.id = id; break; }
    }
  }
  w.ev = ev;
  w.recent = [...recent, ev.id].slice(-3); // the same question doesn't come up again for a few weeks
  return ev.id ? ev : null;
}
/** @param {Decision} D @param {WCareer} c @param {Week} wk */
function safeWhen(D, c, wk) {
  try { return D.when(c, wk); } catch { return false; }
}
/** @param {WeekEvent | null} ev */
export const decisionChoice = (ev) => (ev?.id ? ev.choice ?? DECISIONS[ev.id].def : null);
/** @param {WCareer} c @param {string} opt */
export function choose(c, opt) {
  const ev = ensureWk(c).ev;
  if (!ev?.id || !(opt in DECISIONS[ev.id].opts)) return false;
  ev.choice = opt;
  if (ev.id === 'coach' && opt === 'follow') { c.plan.auto = true; applyAuto(c); }
  return true;
}
/** The decision event, if there is one this week. @param {WCareer} c @returns {(WeekEvent & { id: DecisionId }) | null} */
function thisWeeksEvent(c) {
  const ev = ensureWk(c).ev;
  return ev?.id && ev.key === `${keyOf(c)}:${c.wi}` ? { ...ev, id: ev.id } : null;
}
/** The decision's effect on the week's sessions. @param {WCareer} c @param {Week} wk */
export function decidedWeek(c, wk) {
  const ev = thisWeeksEvent(c), ch = decisionChoice(ev);
  if (ev?.id === 'heavy' && ch === 'ease') return rebuild(wk, 'k2', 'easy');
  if (ev?.id === 'partner' && ch === 'trail') return rebuild(wk, 'long', 'trail');
  return wk;
}
/** @param {Week} wk @param {Slot} slot @param {SessionKey} s */
function rebuild(wk, slot, s) {
  const plan = { ...wk.plan, swaps: { ...wk.plan.swaps, [slot]: s } };
  return { ...buildWeek(plan, { raceWeek: wk.raceWeek, through: wk.through }), plan };
}

// --- race-day warm-up ----------------------------------------------------------------------
export const WARMUPS = {
  std: { label: 'Standard', sub: '2 miles and strides' },
  long: { label: 'Long and sharp', sub: 'Best when cold' },
  short: { label: 'Short', sub: 'Best when hot' },
};
/** Worth, as a fraction of critical speed: [cold (≤ 8 °C), mild, hot (≥ 22 °C)]. @type {Partial<Record<string, number[]>>} */
const WARM_FX = { long: [0.003, -0.001, -0.004], short: [-0.004, -0.002, 0.002] };
/** @param {string} k @param {number} temp */
export function warmupEffect(k, temp) {
  const fx = WARM_FX[k];
  if (!fx) return 0;
  if (temp <= 8) return fx[0];
  return temp >= 22 ? fx[2] : fx[1];
}
/**
 * @template {{ runners?: { isPlayer?: boolean, ath: { id: string }, csPen?: number }[], course?: { temp?: number } } | null | undefined} R
 * @param {WCareer} c @param {R} race @returns {R}
 */
export function applyWarmup(c, race) {
  const P = race?.runners?.find((r) => r.isPlayer && r.ath.id === 'me');
  const k = ensureWk(c).warm;
  c.raceWarm = null;
  if (!P) return race;
  const temp = race?.course?.temp ?? 12;
  const eff = warmupEffect(k, temp);
  c.raceWarm = { k, eff, temp };
  if (eff) P.csPen = (P.csPen ?? 0) - eff;
  return race;
}

// --- the career week ---------------------------------------------------------------------------
/** @type {[number, number][]} key-session days and their form offset */
const KEY_DAYS = [[1, 0], [3, -0.002], [6, 0.004]];
/**
 * After the week's training: the key sessions, what they say, the decision's effects, where the
 * gains came from, and the mileage history. Sets `report.workouts`; returns the workouts.
 * @param {WCareer} c
 * @param {{ week: Week, train: import('./training.js').WeekResult | null, rng: RNG,
 *   report: { body: Line[], workouts?: Workout[], rival?: string }, mode?: 'train'|'cross'|'rest' }} o
 */
export function careerWeek(c, { week, train, rng, report, mode = 'train' }) {
  const a = c.ath, w = ensureWk(c), wkNo = c.sched[c.wi].week, part = c.part ?? 'xc';
  const ran = train && mode === 'train' ? week : null; // running weeks (cross-training is not)
  const ev = thisWeeksEvent(c), ch = decisionChoice(ev);
  const f = freshness(a) + rng.normal(0, 0.006);
  const out = ran ? keySessions(c, ran, { rng, f }, ev?.id === 'group' && ch === 'join') : [];
  if (ev) applyDecision(c, ev.id, ch, report, out);
  logWorkouts(c, w, out, wkNo);
  addGains(c, w, train, train && mode !== 'rest' ? week : null);
  const x = mode === 'cross' ? Math.round(week.miles * 0.7) : 0; // cross-training miles
  w.hist = [...w.hist, { s: c.season, part, w: wkNo, mi: ran ? ran.miles : 0, x, ph: phaseAt(c, wkNo), k: week.k,
    f: c.plan.focus, sh: +shape5k(a).toFixed(1) }].slice(-60);
  const sl = sharpenWeek(a, ran);
  if (sl) report.body.push(sl);
  report.workouts = out;
  w.last = { s: c.season, part, w: wkNo, n: out.length };
  const rival = rivalWord(c, rng);
  if (rival) report.rival = rival;
  return out;
}
/** A rival's workout, now and then. @param {WCareer} c @param {RNG} rng */
function rivalWord(c, rng) {
  if (!c.rivals?.length || !rng.chance(0.18)) return null;
  /** @type {{ ath: Ath, team: { name: string } }} */
  const rv = rng.pick(c.rivals), t = shape5k(rv.ath);
  return `Word from ${rv.team.name}: ${fullName(rv.ath)} ran 6 × 1 km in about ${fmtTime(t / 5 * 0.995, 0)} this week. `
    + `That's ${fmtTime(Math.round(t / 5) * 5, 0)} 5K shape.`;
}
/** @param {WCareer} c @param {Week} week @param {{ rng: RNG, f: number }} day @param {boolean} group */
function keySessions(c, week, { rng, f }, group) {
  const a = c.ath, est = ensureWk(c).est;
  const event = c.part === 'track' ? c.track?.events?.[0] ?? null : null;
  /** @type {Workout[]} */
  const out = [];
  for (const [i, df] of KEY_DAYS) {
    const d = week.days[i];
    const r = runWorkout(a, d.s, { est, f: f + df, rng, event, miles: d.mi });
    if (!r) continue;
    r.day = d.day;
    if (i === 1 && group && r.reps.length) groupRun(c, r, f, rng, event);
    // a team-mate in about your shape ran it too
    if (i === 1 && r.reps.length && r.key !== 'hills' && c.mates?.length) r.mate = mateLine(c, r, rng, event);
    out.push(r);
  }
  return out;
}
/** What the week's main session (the rep session, if any) says, and the diary log. @param {WCareer} c @param {WkState} w @param {Workout[]} out @param {number} week */
function logWorkouts(c, w, out, week) {
  const main = out.find((r) => r.shape && r.reps.length && !r.thr) ?? out.find((r) => r.shape);
  for (const r of out) if (r !== main) delete r.shape;
  if (main?.shape) {
    w.est = main.shape;
    const prev = w.log.find((x) => x.shape)?.shape;
    main.trend = prev ? prev - main.shape : null;
  }
  const hillPrev = w.log.find((x) => x.key === 'hills')?.avg;
  for (const r of out) if (r.key === 'hills' && hillPrev) r.trend = hillPrev - r.avg;
  for (const r of out) w.log.unshift(logRow(c, week, r));
  w.log = w.log.slice(0, 40);
}
/** @param {number | null | undefined} x @param {number} d */
const fix = (x, d) => (x ? +x.toFixed(d) : null);
/** @param {WCareer} c @param {number} week @param {Workout} r @returns {LogRow} */
const logRow = (c, week, r) => ({ s: c.season, part: c.part ?? 'xc', w: week, day: r.day, key: r.key,
  avg: +r.avg.toFixed(2), target: fix(r.target, 2), reps: r.reps.map((x) => +x.toFixed(1)), feel: r.feel, tone: r.tone,
  shape: r.shape ?? null, dist: fix(r.dist, 1), mate: r.mate ?? null });
/** Where this season's gains came from, by source and session count. @param {WCareer} c @param {WkState} w @param {import('./training.js').WeekResult | null} train @param {Week | null} ran */
function addGains(c, w, train, ran) {
  const sk = keyOf(c);
  const G = (w.gains[sk] ??= {}), C = (w.count[sk] ??= {});
  for (const [src, g] of Object.entries(train?.src ?? {})) {
    const o = (G[src] ??= {});
    for (const [k, v] of Object.entries(g)) o[k] = +((o[k] ?? 0) + v).toFixed(3);
  }
  for (const d of ran?.days ?? []) if (SESSIONS[d.s].parts.length) C[d.s] = (C[d.s] ?? 0) + 1;
  pruneGains(w, c.season);
}
/** Keeps this season's and last season's gains. @param {WkState} w @param {number} season */
function pruneGains(w, season) {
  for (const k of Object.keys(w.gains)) {
    if (Number(k.split(':')[0]) < season - 1) { delete w.gains[k]; delete w.count[k]; }
  }
}
/** With the group, about 1% quicker than your targets. @param {WCareer} c @param {Workout} r @param {number} f @param {RNG} rng @param {number | null} event */
function groupRun(c, r, f, rng, event) {
  const g = runWorkout(c.ath, r.key, { est: ensureWk(c).est, f, rng, event, pace: (r.target ?? 0) * 0.99 });
  if (!g) return;
  const faded = g.faded ?? 0;
  Object.assign(r, { reps: g.reps, avg: g.avg, used: g.used, faded, group: true, tone: faded ? 'bad' : 'good' });
  if (faded) r.feel = `With the group for ${(r.n ?? 0) - faded} reps, then dropped.`;
  else r.feel = (g.used ?? 0) > 0.75 ? 'Hung on, just.' : 'Sat in with the group and felt good.';
}
/** @param {WCareer} c @param {Workout} r @param {RNG} rng @param {number | null} event */
function mateLine(c, r, rng, event) {
  const m = partnerOf(c);
  const mr = runWorkout(m, r.key, { est: ensureWk(c).est, f: freshness(m) + rng.normal(0, 0.006), rng, event, pace: r.target });
  if (!mr) return null;
  const gap = (mr.avg - r.avg) / r.avg, nm = fullName(m);
  if (mr.faded && !r.faded) return `${nm} dropped off late.`;
  if (r.faded && !mr.faded) return `${nm} held on when you couldn't.`;
  if (gap < -0.008) return `${nm} pulled away late.`;
  return gap > 0.008 ? `${nm} stayed with you for half of it.` : `${nm} ran every rep with you.`;
}
/**
 * @param {WCareer} c @param {DecisionId} id @param {string | null} ch
 * @param {{ body: Line[] }} report @param {Workout[]} out
 */
function applyDecision(c, id, ch, report, out) {
  const a = c.ath;
  /** @param {string} t @param {import('./career.js').Mood} [k] */
  const say = (t, k = '') => report.body.push({ t, k });
  switch (id) {
    case 'group': {
      const r = out.find((x) => x.group);
      if (ch !== 'join' || !r) break;
      if (r.faded) { a.fatigue += 0.1; a.morale -= 0.04; say('The top group dropped you, and you finished tired and a bit rattled.', 'bad'); }
      else { a.fatigue += 0.06; a.morale += 0.03; a.a.end += 0.15; a.a.spd += 0.1; say('Hung on with the top group. Endurance +0.2, Speed +0.1.', 'good'); }
      break;
    }
    case 'heavy':
      if (ch === 'push') { a.fatigue += 0.06; heaviestSite(a); say('Both sessions on heavy legs.'); }
      else { a.fatigue = Math.max(0, a.fatigue - 0.06); say('You eased off on Thursday and feel fresher for it.', 'good'); }
      break;
    case 'partner':
      if (ch === 'trail') { a.morale += 0.04; say('The trail run flew by.', 'good'); }
      break;
    case 'dance':
      if (ch === 'go') { a.morale += 0.06; a.fatigue += 0.05; say('You went to homecoming and had a good time. Sunday\'s long run was hard going.', 'good'); }
      else { a.morale -= 0.02; say('You stayed in and had a good long run on Sunday.'); }
      break;
    case 'coach':
      if (ch === 'follow') a.morale += 0.03;
      else { a.morale -= 0.02; say('Coach let it go, but noticed.'); }
      break;
    case 'altitude':
      if (ch === 'go') { a.a.end += 0.5; a.fatigue += 0.12; say('The altitude trip to Flagstaff is done: Endurance +0.5.', 'good'); }
      break;
  }
  a.morale = clamp(a.morale, 0, 1);
}
/** Two hard sessions on heavy legs add to your most loaded site. @param {Ath} a */
function heaviestSite(a) {
  /** @type {Partial<Record<string, number>>} */
  const load = a.body?.load ?? {};
  const s = Object.keys(load).sort((x, y) => (load[y] ?? 0) - (load[x] ?? 0))[0];
  if (s) load[s] = (load[s] ?? 0) + 0.3;
}

// What training did this season: per rating, the total and the sessions it came from.
/** @type {Record<string, string>} */
export const SRC_LABEL = { miles: 'mileage', race: 'races', base: 'aerobic base',
  ...Object.fromEntries(Object.entries(SESSIONS).map(([k, s]) => [k, s.label.toLowerCase()])) };
for (const [k, f] of Object.entries(FOCUS)) SRC_LABEL[k] ??= f.label.toLowerCase();
/** @param {WPlanner} c */
export function seasonGains(c, s = c.season, part = c.part ?? 'xc') {
  const w = ensureWk(c);
  const G = w.gains[`${s}:${part}`] ?? {}, C = w.count[`${s}:${part}`] ?? {};
  /** @type {Record<string, { total: number, src: { src: string, v: number, n: number }[] }>} */
  const by = {};
  for (const [src, g] of Object.entries(G)) {
    for (const [k, v = 0] of Object.entries(g)) {
      const o = (by[k] ??= { total: 0, src: [] });
      o.total += v;
      o.src.push({ src, v, n: C[src] ?? 0 });
    }
  }
  for (const o of Object.values(by)) o.src.sort((x, y) => y.v - x.v);
  return by;
}

/**
 * After the race you peaked for: did the peak land? Compares race-day form with your other races
 * this season, and says what to change if it didn't.
 * @param {WCareer} c @param {{ key: string }} meet @returns {Line | null}
 */
export function peakLine(c, meet) {
  const T = targetMeet(c);
  const me = (c.history ?? []).filter((h) => h.s === c.season && h.form != null);
  const here = me.find((h) => h.key === meet.key);
  if (T?.meet.key !== meet.key || !here || me.length < 2) return null;
  const others = me.filter((h) => h !== here);
  const form = here.form ?? 0;
  const best = others.reduce((b, h) => ((h.form ?? 0) > (b.form ?? 0) ? h : b), others[0]);
  if (form >= (best.form ?? 0) - 0.001) return { t: `You peaked right, ${form >= 0 ? '+' : ''}${(form * 100).toFixed(1)}% on the day.`, k: 'good' };
  return { t: `That wasn't your peak. You were sharper at ${best.meet}. ${peakMiss(c)}`, k: 'bad' };
}
/** @param {WCareer} c */
function peakMiss(c) {
  const a = c.ath;
  if ((a.stale ?? 0) >= 0.25) return 'Too much race pace left you flat.';
  if ((c.raceForm?.fat ?? a.fatigue) > 0.75) return 'You came in tired.';
  return (a.sharp ?? 0) < 0.3 ? 'You were fresh but not sharp.' : 'It just wasn\'t your day.';
}
