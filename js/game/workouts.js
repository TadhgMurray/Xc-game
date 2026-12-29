// Training weeks built from real sessions, the workouts they produce, and the season plan.

import { clamp, RNG, fmtTime, ordinal, signPct } from '../util.js';
import { eventIn, eventName } from '../data/courses.js';
import { meetKey, shortMeet } from './schedule.js';
import { physiology, fullName } from '../sim/athlete.js';
import { FOCUS, MILES, freshness, isObj, liftEnd } from './training.js';
import * as A from './asks.js';
import * as F from './hsFall.js';
import { weekTemp } from './weekWeather.js';

/** @typedef {import('./training.js').Tier} Tier */
/** @typedef {import('./training.js').Attr} Attr */
/** @typedef {import('./career.js').Athlete} Ath */
/** @typedef {import('./career.js').Line} Line */
/** @typedef {import('./career.js').Plan} Plan */
/** @typedef {import('./career.js').Mood} Mood */
/**
 * @typedef {{ label: string, short: string, k: number, sh: number, parts: { focus: string, w: number }[],
 *   what: string, sharp?: number, slot?: 'long', key?: boolean, track?: boolean }} SessionDef
 * @typedef {{ day: string, s: SessionKey, mi: number }} Day
 * @typedef {{ days: Day[], k: number, parts: import('./training.js').WeekPart[], sharp: number, vol: number,
 *   doubles: boolean, focus: string, miles: number, raceWeek: boolean, through: boolean, plan: Plan, asked?: Week }} Week
 * `asked`: the week as the coach asked about it, before your answer changed it
 * @typedef {{ n: number, d: number, rest: number, at?: number, thr?: boolean }} RepSpec
 * @typedef {{ key: string, label: string, reps: number[], tone: string, feel: string, avg: number,
 *   target?: number | null, d?: number, n?: number, rest?: number, at?: number, thr?: boolean, used?: number,
 *   faded?: number, reveals?: boolean, shape?: number | null, dist?: number | null, day?: string, mate?: string | null,
 *   group?: boolean, trend?: number | null }} Workout
 * @typedef {{ est: number, f?: number, rng: RNG, event?: number | null, miles?: number, pace?: number | null }} RunOpts
 * @typedef {{ cs: number, dp: number, csE: number, dpE: number, f: number }} Legs
 */

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MI = 1609.344;

/** @param {[string, string, number, number]} l @param {string} what @param {string} [parts] @param {Partial<SessionDef>} [more] @returns {SessionDef} */
const S = ([label, short, k, sh], what, parts = '', more = {}) => ({
  label, short, k, sh, what, ...more,
  parts: parts ? parts.split(' ').map((p) => { const [focus, w] = p.split(':'); return { focus, w: +w }; }) : [],
});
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
  dthresh: S(['Double threshold', 'Double T', 1.85, 1.6], 'Threshold reps morning and afternoon.', 'threshold:0.85', { ...KEY, sharp: 0.08 }),
  vo2: S(['5K-pace kilometers', '6×1K', 1.75, 1.3], '6 × 1 km at 5K pace.', 'intervals:0.5', { ...KEY, sharp: 0.5 }),
  fast: S(['3K-pace 400s', '10×400', 1.6, 1.3], '10 × 400 m at 3K pace.', 'speed:0.3 intervals:0.2', { ...KEY, sharp: 0.5 }),
  hills: S(['Hill repeats', 'Hills', 1.6, 1.3], '8 × 300 m uphill.', 'hills:0.5', { ...KEY, sharp: 0.15 }),
  fartlek: S(['Fartlek', 'Fartlek', 1.35, 1.3], '1 min on, 1 min steady, on grass.', 'threshold:0.2 intervals:0.15 terrain:0.1', { ...KEY, sharp: 0.15 }),
  racepace: S(['Race-pace reps', 'Race pace', 1.6, 1.3], '200 m to 2 km each, by event.', 'track:0.5', { ...KEY, sharp: 0.6, track: true }),
  race: S(['Race', 'Race', 1.8, 1.0], '', 'intervals:0.2 threshold:0.15', { sharp: 0.4 }),
};
/** @typedef {keyof typeof SESSIONS} SessionKey */
/** @param {unknown} k @returns {k is SessionKey} */
export const isSession = (k) => typeof k === 'string' && k in SESSIONS;
/** @param {string} k @returns {SessionDef | undefined} */
const sess = (k) => (isSession(k) ? SESSIONS[k] : undefined);

export const LOADS = {
  tempo: 'a little on Achilles, shins and knees', cruise: 'a little on Achilles, shins and knees',
  vo2: 'hamstrings and Achilles', fast: 'hamstrings, Achilles and hip flexors', hills: 'Achilles and knees',
  fartlek: 'spread around', dthresh: 'Achilles, shins and knees, twice in a day', racepace: 'Achilles and hamstrings (spikes)', strides: 'hamstrings, a little',
  trail: 'knees and hips, a little', prog: 'a little on Achilles and shins',
};
/** @typedef {'k1'|'k2'|'long'} Slot */
/** @type {SessionKey[]} */
const KEY_CHOICES = ['vo2', 'fast', 'tempo', 'cruise', 'dthresh', 'hills', 'fartlek', 'racepace', 'strides', 'easy'];
/** Sessions you can set the reps of: [usual, fewest, most, what one is]. Tempo counts minutes. */
export const SET_REPS = /** @type {Record<string, [number, number, number, string]>} */ ({ tempo: [20, 10, 40, 'min'],
  cruise: [4, 2, 8, '× 1 mile'], dthresh: [10, 6, 16, '× 1 km, twice'], vo2: [6, 3, 10, '× 1 km'],
  fast: [10, 5, 16, '× 400 m'], hills: [8, 4, 14, '× 300 m uphill'], racepace: [6, 3, 10, 'reps'] });
/** The reps of a slot's session as a share of the usual (1: as written). @param {Plan} plan @param {string} slot @param {string} key */
const repShare = (plan, slot, key) => { const r = SET_REPS[key], n = plan.reps?.[slot]; return r && n ? clamp(n, r[1], r[2]) / r[0] : 1; };
/** @type {Record<Slot, SessionKey[]>} */
export const SLOT_CHOICES = { k1: KEY_CHOICES, k2: [...KEY_CHOICES], long: ['long', 'trail', 'prog', 'easy'] };
export const SLOT_NAME = { k1: 'Tuesday session', k2: 'Thursday session', long: 'Sunday long run' };
/** @param {unknown} s @returns {s is Slot} */
export const isSlot = (s) => s === 'k1' || s === 'k2' || s === 'long';

/** @typedef {{ k1: SessionKey, k2: SessionKey, long: SessionKey, mon?: SessionKey, wed?: SessionKey, fri?: SessionKey, sat?: SessionKey, why: string }} Preset */
/** @type {Record<string, Preset>} */
export const PRESETS = {
  base: { k1: 'fartlek', k2: 'strides', long: 'long', why: 'Miles and a fartlek.' },
  threshold: { k1: 'tempo', k2: 'cruise', long: 'long', why: 'Two tempo sessions.' },
  intervals: { k1: 'vo2', k2: 'tempo', long: 'long', why: 'Kilometers and a tempo.' },
  hills: { k1: 'hills', k2: 'fartlek', long: 'long', why: 'Hills and a fartlek.' },
  speed: { k1: 'fast', k2: 'strides', long: 'long', why: '400s and strides.' },
  terrain: { k1: 'fartlek', k2: 'strides', long: 'trail', why: 'Grass and trails.' },
  track: { k1: 'racepace', k2: 'tempo', long: 'long', why: 'Race pace and a tempo.' },
  recovery: { k1: 'jog', k2: 'jog', long: 'easy', mon: 'rest', wed: 'jog', fri: 'rest', sat: 'jog', why: 'Easy, two days off.' },
};

/** @param {Plan} plan @param {{ raceWeek?: boolean, through?: boolean }} [o] @returns {Week} */
export function buildWeek(plan, { raceWeek = false, through = false } = {}) {
  /** @type {Required<Preset>} */
  const P = { mon: 'easy', wed: 'easy', fri: 'strides', sat: 'easy', ...(PRESETS[plan.focus] ?? PRESETS.base) };
  /** @param {Slot} k */
  const slot = (k) => { const s = plan.swaps?.[k]; return isSession(s) ? s : P[k]; };
  const easy = (/** @type {SessionKey} */ k) => (plan.strides && k === 'easy' ? 'strides' : k); // strides after the easy runs
  const days = [easy(P.mon), slot('k1'), easy(P.wed), slot('k2'), P.fri, easy(P.sat), slot('long')];
  const cut = raceWeek && !through;
  if (raceWeek) { days[5] = 'race'; days[4] = 'jog'; if (cut && sess(days[3])?.key) days[3] = 'strides'; }
  const miles = cut ? Math.round(plan.miles * 0.8) : plan.miles;
  const dbl = !!plan.doubles && !cut && plan.focus !== 'recovery';
  const slotOf = /** @type {(string | null)[]} */ ([null, 'k1', null, 'k2', null, null, null]);
  const reps = days.map((s, i) => { const k = slotOf[i]; return k ? repShare(plan, k, s) : 1; });
  return { ...weekLoad(days, miles, reps), vol: dbl ? 0.85 : 1, doubles: dbl, miles, raceWeek, through: raceWeek && through, plan };
}
/** @param {SessionKey[]} days @param {number} miles @param {number[]} [reps] each day's reps against the usual */
function weekLoad(days, miles, reps = days.map(() => 1)) {
  const shTot = days.reduce((s, d) => s + SESSIONS[d].sh, 0) || 1;
  let k = 0, sharp = 0;
  /** @type {Week['parts']} */ const parts = [];
  /** @type {Partial<Record<string, number>>} */ const lean = {};
  const out = days.map((d, i) => {
    const D = SESSIONS[d], share = D.sh / shTot;
    const m = reps[i]; // more reps: a harder day and more from it, less than in proportion
    k += share * D.k * (1 + (m - 1) * 0.45); sharp += D.sharp ?? 0;
    for (const p of D.parts) { const w = p.w * (1 + (m - 1) * 0.7); parts.push({ src: d, focus: p.focus, w }); lean[p.focus] = (lean[p.focus] ?? 0) + w; }
    return { day: DAYS[i], s: d, mi: Math.floor(miles * share) };
  });
  // the days add up to the week: rounded each on its own they came to 32 of 30 miles, or 17 of 20
  const frac = days.map((d, i) => ({ i, r: (miles * SESSIONS[d].sh) / shTot - out[i].mi })).sort((x, y) => y.r - x.r);
  let short = Math.round(miles) - out.reduce((t, x) => t + x.mi, 0);
  for (const { i } of frac) { if (short <= 0) break; out[i].mi++; short--; }
  const top = Object.entries(lean).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0] ?? 'base';
  return { days: out, k: +k.toFixed(3), parts, sharp: Math.min(1, sharp), focus: k < 0.75 ? 'recovery' : top };
}

// --- shape & workouts -------------------------------------------------------------------
/** @param {number} d @param {number} cs @param {number} dp */
const evenTime = (d, cs, dp) => (d - dp) / cs;
/** @param {Ath} ath */
export function shape5k(ath) {
  const ph = physiology(ath, { freshness: freshness({ ...ath, fatigue: Math.min(ath.fatigue, 0.35) }) });
  return evenTime(5000, ph.cs, ph.dprime);
}
/** @param {Ath} ath @param {number} t5 @param {number} d */
export function equiv(ath, t5, d) {
  const dp = physiology(ath).dprime;
  return evenTime(d, (5000 - dp) / t5, dp);
}
/** @param {number} v */
const perMile = (v) => fmtTime(MI / v, 0);
/** @template T @param {number} x @param {[number, T][]} t @param {T} last */
const band = (x, t, last) => t.find(([lim]) => x < lim)?.[1] ?? last;

/** @type {Partial<Record<string, RepSpec>>} */
const REPS = { vo2: { n: 6, d: 1000, rest: 90, at: 5000 }, fast: { n: 10, d: 400, rest: 60, at: 3000 }, cruise: { n: 4, d: MI, rest: 60, thr: true },
  dthresh: { n: 10, d: 1000, rest: 60, thr: true } };
/** @param {number} n @param {number} d */
const rp = (n, d, rest = 120) => ({ n, d, rest });
/** @type {Partial<Record<number, RepSpec>>} */
const RACEPACE = { 800: rp(6, 200), 1000: rp(6, 300), 1500: rp(6, 400), 1600: rp(6, 400), 3200: rp(5, 800),
  1609: rp(6, 400), 3000: rp(5, 800), 3219: rp(5, 800), 5000: rp(5, 1000), 10000: rp(4, 2000, 90) };
/** @param {number | null | undefined} ev @returns {RepSpec} */
export const racepaceSpec = (ev) => RACEPACE[ev ?? 5000] ?? rp(5, 1000);
const THR = 0.965, TAU = 330;

/** @param {string} key @param {number | null | undefined} event @returns {RepSpec | undefined} */
const repSpec = (key, event) => (key === 'racepace' ? { ...racepaceSpec(event), at: event ?? 5000 } : REPS[key]);
/** @param {string} key @param {number | null} [event] */
export function sessionDetail(key, event) {
  if (key !== 'racepace' || !event) return sess(key)?.what ?? '';
  const r = racepaceSpec(event);
  return `${r.n} × ${r.d} m at ${eventName(event)} pace, ${r.rest / 60} min jog.`; // (the 2 mile, not '3219 m')
}

/** @param {RepSpec} spec @param {Legs} L */
const repTarget = (spec, L) => (spec.thr ? L.csE * THR : (spec.at ?? 5000) / evenTime(spec.at ?? 5000, L.csE, L.dpE));
/** @param {number} r @param {string} grind @returns {[string, string]} */
const thrFeel = (r, grind) => band(r, [[0.94, ['Felt easy.', 'good']], [0.975, ['Comfortably hard.', '']]], [grind, '']);

/** @param {RepSpec} spec @param {Legs} L @param {RNG} rng @param {number | null} pace */
function repSession(spec, L, rng, pace) {
  const { cs, dp } = L, vT = repTarget(spec, L), vGo = pace ? spec.d / pace : vT;
  const quick = pace ? 0 : clamp((cs / L.csE - 1) * 0.5, 0, 0.012);
  /** @param {number} v */
  const costOf = (v) => (v > cs ? spec.d * (1 - cs / v) : 0);
  let W = dp, minW = dp, faded = 0;
  const reps = [];
  for (let i = 0; i < spec.n; i++) {
    let v = vGo * (1 + quick + rng.normal(0, 0.003));
    if (costOf(v) > W * 0.98) {
      const room = Math.max(0, W * 0.9);
      v = Math.min(v, room > 1 ? cs / (1 - room / spec.d) : cs * 0.99);
      faded++;
    }
    W = Math.max(0, W - costOf(v)); minW = Math.min(minW, W);
    reps.push(spec.d / v);
    W += (dp - W) * (1 - Math.exp(-spec.rest / TAU));
  }
  const used = 1 - minW / dp;
  /** @type {[string, string]} */
  let feel = faded ? [`Faded over the last ${faded > 1 ? `${faded} reps` : 'rep'}.`, 'bad']
    : band(used, [[0.45, ['Smooth, with more in the tank.', 'good']], [0.75, ['Hard but controlled.', '']]], ['Hit them all, just.', '']);
  if (spec.thr && !faded) feel = vT / cs >= 0.975 ? ['A grind by the last one.', 'bad'] : thrFeel(vT / cs, '');
  return { reps, target: spec.d / vT, d: spec.d, n: spec.n, rest: spec.rest, at: spec.at, thr: !!spec.thr,
    avg: reps.reduce((s, x) => s + x, 0) / reps.length, used, faded, feel: feel[0], tone: feel[1], reveals: true };
}

/** @type {Partial<Record<string, (ath: Ath, key: string, L: Legs, rng: RNG, miles: number) => Partial<Workout>>>} */
const SESSION_RUN = {
  tempo: (_a, _k, L, rng) => {
    const vT = L.csE * THR, r = vT / L.cs, held = r <= 0.995;
    const v = held ? vT * (1 + rng.normal(0, 0.003)) : L.cs * 0.985;
    const [feel, tone] = held ? thrFeel(r, 'A grind at the end.') : ['Slowed in the second half.', 'bad'];
    return { target: MI / vT, avg: MI / v, dist: (1200 * v) / MI, thr: true, feel, tone, reveals: true };
  },
  hills: (ath, _k, L, rng) => {
    const v = (3000 / evenTime(3000, L.cs, L.dp)) * (0.7 + 0.0018 * ath.a.hil);
    const reps = Array.from({ length: 8 }, (_, i) => (300 / v) * (1 + Math.max(0, -L.f) * 0.25 * (i / 7) + rng.normal(0, 0.006)));
    const [feel, tone] = band(L.f, [[-0.012, ['Your legs were heavy and the last reps dragged.', 'bad']]],
      L.f > 0.008 ? ['Strong every time up.', 'good'] : ['Solid.', '']);
    return { d: 300, n: 8, rest: 120, reps, avg: reps.reduce((s, x) => s + x, 0) / 8, feel, tone };
  },
  fartlek: (_a, _k, L) => {
    const vOn = (5000 / evenTime(5000, L.cs, L.dp)) * 0.97, dist = (15 * 60 * (vOn + L.cs * 0.8)) / MI;
    const [feel, tone] = L.f < -0.012 ? ['Faded as it went on.', 'bad'] : ['Good rhythm.', ''];
    return { dist, avg: 1800 / dist, feel, tone };
  },
};
/** @param {Ath} ath @param {string} key @param {Legs} L @param {RNG} rng @param {number} miles */
function longRun(ath, key, L, rng, miles) {
  const v = L.cs * (key === 'prog' ? 0.8 : 0.76) * (1 + rng.normal(0, 0.006));
  const [feel, tone] = band(ath.fatigue, [[0.6, ['Easy all the way.', 'good']], [0.95, ['Tired over the last few miles.', '']]], ['Heavy legs from the start.', 'bad']);
  const prog = key === 'prog' ? ` Last 3 miles at ${perMile(L.csE * THR)}/mi.` : '';
  return { dist: Math.max(4, miles), avg: MI / v, feel: feel + prog, tone };
}

/** @param {Ath} ath @param {string} key @param {RunOpts} o @returns {Workout | null} */
export function runWorkout(ath, key, { est, f = 0, rng, event = null, miles = 0, pace = null }) {
  const S = sess(key);
  if (!S) return null;
  const base = physiology(ath), ph = physiology(ath, { freshness: f });
  /** @type {Legs} */
  const L = { cs: ph.cs, dp: ph.dprime, csE: (5000 - base.dprime) / est, dpE: base.dprime, f };
  const spec = repSpec(key, event);
  let r = null;
  if (spec) r = repSession(spec, L, rng, pace);
  else if (SESSION_RUN[key]) r = SESSION_RUN[key](ath, key, L, rng, miles);
  else if (S.slot === 'long') r = longRun(ath, key, L, rng, miles);
  if (!r) return null;
  const out = /** @type {Workout} */ ({ key, label: S.label, reps: [], tone: '', ...r });
  if (out.reveals) out.shape = Math.round((shape5k(ath) * (1 + rng.normal(0, 0.005))) / 5) * 5;
  return out;
}

/** @param {number} d */
function distWord(d) {
  if (d === MI) return 'mile';
  if (d === 1000) return 'km';
  return d > 1000 ? `${d / 1000} km` : `${d} m`;
}
/** @param {Ath} ath @param {number} est @param {string} key @param {number | null} [event] */
export function targetText(ath, est, key, event = null) {
  const dpE = physiology(ath).dprime, csE = (5000 - dpE) / est, spec = repSpec(key, event);
  if (spec) return `${fmtTime(spec.d / repTarget(spec, { cs: 0, dp: 0, csE, dpE, f: 0 }), spec.d < 1000 ? 1 : 0)} per ${distWord(spec.d)}`;
  if (key === 'tempo') return `${perMile(csE * THR)}/mi`;
  if (key === 'hills') return 'hard up, easy jog down';
  if (key === 'fartlek') return 'hard minutes at 5K–10K effort';
  if (key === 'prog') return `${perMile(csE * 0.76)}/mi, last 3 at ${perMile(csE * THR)}`;
  return sess(key)?.slot === 'long' || key === 'easy' ? `about ${perMile(csE * 0.76)}/mi` : '';
}

/** @param {Workout | null} r */
export function workoutLine(r) {
  if (!r) return '';
  const dist = r.dist ?? 0;
  if (r.key === 'hills') return `Hill repeats, 8 × 300 m up a 6% grade: average ${fmtTime(r.avg, 1)}, last two ${fmtTime((r.reps[6] + r.reps[7]) / 2, 1)}.`;
  if (r.key === 'tempo') return `Tempo run, 20 min at ${fmtTime(r.avg, 0)}/mi (target ${fmtTime(r.target, 0)}/mi): ${dist.toFixed(1)} miles.`;
  if (r.key === 'fartlek') return `Fartlek, 30 min of 1 on, 1 off: ${dist.toFixed(1)} miles, ${fmtTime(r.avg, 0)}/mi average.`;
  if (!r.reps.length) return `${r.label}: ${Math.round(dist)} miles at ${fmtTime(r.avg, 0)}/mi.`;
  const d = r.d ?? 0, dec = d < 1000 ? 1 : 0;
  const len = d === MI ? '1 mile' : distWord(d).replace(/^km$/, '1 km');
  return `${r.label}, ${r.n} × ${len} (target ${fmtTime(r.target, dec)}): ${r.reps.map((t) => fmtTime(t, dec)).join(', ')}.`;
}
/** @param {Workout | null | undefined} r @param {Ath} ath @param {number | null} [event] */
export function shapeLine(r, ath, event) {
  if (!r?.shape) return '';
  const at = event && event !== 5000 ? `, ${fmtTime(equiv(ath, r.shape, event), event < 3000 ? 1 : 0)} for the ${eventIn(event)}` : '';
  return `${fmtTime(r.shape, 0)} 5K shape${at}.`;
}

/** @param {{ sharp?: number, stale?: number, sharpRun?: number }} a @param {{ sharp: number } | null} week @returns {Line | null} */
export function sharpenWeek(a, week) {
  const S = week?.sharp ?? 0, was = a.stale ?? 0;
  a.sharp = +clamp((a.sharp ?? 0) * 0.55 + 0.45 * S, 0, 1).toFixed(3);
  const run = (a.sharpRun = S >= 0.6 ? (a.sharpRun ?? 0) + 1 : 0);
  const stale = (a.stale = run > 4 ? +clamp((run - 4) * 0.25, 0, 1).toFixed(2) : +Math.max(0, was - 0.5).toFixed(2));
  if (stale > was && stale >= 0.25) return { t: `${run} race-pace weeks in a row. Your legs feel flat.`, k: 'bad' };
  return was >= 0.25 && stale < was ? { t: 'Legs feel fresh again.', k: 'good' } : null;
}

/** the miles of the easier week on the track, against the usual */
export const EASE = 0.9;
/**
 * On the track: is it time for an easier week? After four race-pace weeks, before the fifth that would leave the legs flat. Not in the
 * week of a championship: one that falls on the fifth has its easier week the week before.
 * @param {{ wi: number, sched: SchedEntry[] }} c @param {{ sharpRun?: number }[]} who most of them
 */
export function easeNow(c, who) {
  const champ = (/** @type {number} */ i) => { const e = c.sched[i]; return e?.type === 'meet' && !!e.meet.champ; };
  const runs = who.map((a) => a.sharpRun ?? 0).sort((x, y) => x - y), run = runs[runs.length >> 1] ?? 0;
  return !champ(c.wi) && (run >= 4 || (run === 3 && champ(c.wi + 1)));
}

// --- season plan & coach ----------------------------------------------------------------
export const PHASES = {
  base: { label: 'Base', what: 'Miles and hills.' },
  build: { label: 'Build', what: 'Tempos and 5K pace.' },
  sharpen: { label: 'Sharpen', what: 'Race pace, less volume.' },
  taper: { label: 'Taper', what: 'Less mileage, with some speed kept in.' },
  hold: { label: 'Championships', what: 'Easy weeks between the big races.' },
};
/** @typedef {keyof typeof PHASES} Phase */
/**
 * @typedef {{ key: string, name: string, champ?: string | boolean, needs?: string, local?: boolean }} WMeet
 * @typedef {{ week: number, type: 'train' } | { week: number, type: 'meet', meet: WMeet }} SchedEntry
 * @typedef {Extract<SchedEntry, { type: 'meet' }>} MeetEntry
 * @typedef {{ key: string, id: DecisionId | null, choice: string | null, pre?: string, who?: string }} WeekEvent
 * @typedef {{ s: number, part: string, w: number, day?: string, key: string, avg: number, target: number | null,
 *   reps: number[], feel: string, tone: string, shape: number | null, dist: number | null, mate: string | null }} LogRow
 * @typedef {{ s: number, part: string, w: number, mi: number, x: number, ph: Phase, k: number, f: string, sh: number, i?: number }} HistWeek
 * @typedef {{ s: number, part: string, w: number, n: number }} LastWeek
 * @typedef {{ log: LogRow[], hist: HistWeek[], gains: Record<string, Record<string, Partial<Record<string, number>>>>,
 *   count: Record<string, Partial<Record<string, number>>>, target: Partial<Record<string, string>>,
 *   est: number, warm: string, ev?: WeekEvent, recent?: unknown, asked?: { s: number, n: Record<string, number> }, last?: LastWeek }} WkState
 * @typedef {{ season: number, part?: string, wi: number, sched: SchedEntry[], qual?: Partial<Record<string, unknown>>, wk?: unknown, ath?: Ath }} WPlanner
 * @typedef {WPlanner & { ath: Ath, tier: Tier, year: number, plan: Plan, mates?: Ath[], coached?: boolean, sex?: string, weeks?: number,
 *   seed: number, track?: { events?: number[], ievents?: number[], season?: string }, rivals?: { ath: Ath, team: { name: string } }[],
 *   history?: HistRow[], pro?: object, raceForm?: { fat: number } | null, raceWarm?: { k: string, eff: number, temp: number } | null }} WCareer
 * @typedef {{ s: number, key: string, meet: string, form?: number | null, rating?: { pts: number } | null }} HistRow
 */

/** @param {WPlanner} c */
const keyOf = (c) => `${c.season}:${c.part ?? 'xc'}`;
/** @param {WPlanner} c @returns {WkState} */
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
/** @param {WPlanner} c @param {MeetEntry} e */
function qualDecided(c, e) {
  if (!e.meet.needs) return true;
  const i = c.sched.findIndex((x) => x.type === 'meet' && x.meet.key === e.meet.needs);
  return i < 0 || i < c.wi;
}
/** @param {WPlanner} c @param {MeetEntry} e */
const reachable = (c, e) => !e.meet.needs || !!c.qual?.[e.meet.needs];

/** a race still to run this season (one you'd have to qualify for counts once you have) @param {WPlanner} c */
const raceLeft = (c) => c.sched.some((e, i) => i >= c.wi && e.type === 'meet' && reachable(c, e));

/** @param {WPlanner} c @returns {MeetEntry | null} */
export function targetMeet(c) {
  const list = champs(c), last = list.at(-1);
  if (!last) return null;
  const pick = list.find((e) => e.meet.key === ensureWk(c).target[keyOf(c)]);
  if (pick && (reachable(c, pick) || !qualDecided(c, pick))) return pick;
  const curWeek = c.sched[Math.min(c.wi, c.sched.length - 1)]?.week ?? 0;
  const sure = list.filter((e) => reachable(c, e));
  return sure.at(-1) ?? list.filter((e) => e.week >= curWeek && !qualDecided(c, e)).at(-1) ?? last;
}
/** @param {WPlanner} c @param {string} key */
export function setTarget(c, key) { ensureWk(c).target[keyOf(c)] = key; }
/** @type {[number, Phase][]} */
const PHASE_AT = [[6, 'base'], [2, 'build'], [1, 'sharpen'], [0, 'taper']];
/** @param {WPlanner} c @param {number} week @returns {Phase} */
export function phaseAt(c, week, T = targetMeet(c)) {
  return T ? PHASE_AT.find(([n]) => T.week - week >= n)?.[1] ?? 'hold' : 'base';
}
/** @param {WPlanner} c */
export function seasonPlan(c) {
  const T = targetMeet(c);
  return { target: T, weeks: c.sched.map((e) => ({ week: e.week, phase: phaseAt(c, e.week, T), meet: e.type === 'meet' ? e.meet : null, target: e === T })) };
}

/** @type {Record<'xc'|'track', Record<Phase, string[]>>} */
const PHASE_PLAN = {
  xc: { base: ['base', 'hills'], build: ['threshold', 'intervals'], sharpen: ['intervals'], taper: ['speed'], hold: ['intervals', 'threshold'] },
  track: { base: ['base', 'threshold'], build: ['track', 'intervals'], sharpen: ['track'], taper: ['track'], hold: ['track', 'threshold'] },
};
const PHASE_MILES = { base: 1, build: 1, sharpen: 0.85, taper: 0.65, hold: 0.8 };
/** @param {{ tier: Tier, year: number }} c */
export function baseMiles(c) {
  const M = MILES[c.tier];
  return c.tier === 'hs' ? clamp(25 + 5 * clamp(c.year, 1, 4), M.min, M.max) : M.def;
}
/** @param {number} x */
const to5 = (x) => Math.round(x / 5) * 5;
/** The biggest of the last three weeks: what the next one is built on. (Their average went down with every race week and never came back up.) @param {{ miHist: number[] }} a */
const lately = (a) => Math.max(0, ...a.miHist.slice(-3));
/** A week built up to: a tenth more than lately at most. @param {{ miHist: number[] }} a @param {number} target @param {{ min: number, max: number }} M */
export const rampTo = (a, target, M) => clamp(Math.min(target, Math.max(M.min, to5(lately(a) * 1.1))), M.min, M.max);
/** A recovery week: three quarters of what you've been running, at most. @param {{ miHist: number[] }} a @param {number} miles the week asked for @param {{ min: number, max: number }} M */
export const easeTo = (a, miles, M) => clamp(Math.min(miles, a.miHist.length ? to5(lately(a) * 0.75) : miles), M.min, M.max);
/** @typedef {{ focus: string, miles: number, swaps: {}, doubles: boolean, through: boolean, why: string, phase: Phase }} CoachWeek */
/** @param {WCareer} c @returns {CoachWeek | null} */
export function coachWeek(c) {
  const e = c.sched.at(c.wi);
  if (!e) return null;
  const a = c.ath, M = MILES[c.tier], ph = phaseAt(c, e.week);
  const opts = PHASE_PLAN[c.part === 'track' ? 'track' : 'xc'][ph];
  let focus = opts[(e.week + 1) % opts.length], miles = to5(baseMiles(c) * PHASE_MILES[ph]), why = PHASES[ph].what;
  if (!c.sched.slice(c.wi).some((x) => x.type === 'meet' && (reachable(c, x) || !qualDecided(c, x)))) {
    [focus, miles, why] = ['base', baseMiles(c), 'No more races this season, so it\'s easy mileage.'];
  }
  if (c.part === 'track' && focus !== 'base' && easeNow(c, [a])) [focus, miles, why] = ['base', to5(miles * EASE), 'An easier week after the race-pace ones, so your legs don\'t go flat.'];
  if ((a.stale ?? 0) >= 0.25 && ph !== 'taper') [focus, why] = ['base', 'You\'ve gone stale, so this week is easy.'];
  if (a.fatigue > 1.05) [focus, miles, why] = ['recovery', to5(miles * 0.7), 'You\'re too tired for anything but a recovery week.'];
  miles = focus === 'recovery' ? easeTo(a, miles, M) : rampTo(a, miles, M);
  return { focus, miles: clamp(miles, M.min, M.max), swaps: {}, doubles: miles >= M.ref * 0.95,
    through: e.type === 'meet' && !e.meet.champ && ph === 'base', why, phase: ph };
}
/** @param {WCareer} c @param {{ focus: string, miles: number } | null} [collegePlan] */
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
  /** @type {Partial<Record<string, string[]>>} */ const choices = SLOT_CHOICES;
  for (const k of Object.keys(sw)) if (!choices[k]?.includes(sw[k] ?? '')) delete sw[k];
  p.auto ??= auto; p.doubles = !!p.doubles; p.through = !!p.through;
  return /** @type {Plan} */ (p);
}

// --- weekly decisions (data-driven: condition + prompt + options + effect together) -----
/** @param {SessionKey} s */
const hard = (s) => !!sess(s)?.key && s !== 'strides' && s !== 'easy';
/** @param {string} s */
export const lc = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/** @param {SessionKey} s */
const sessName = (s) => lc(SESSIONS[s].label);
/** with its article, if it takes one: "a tempo run", "hill repeats" @param {SessionKey} s */
const aSess = (s) => `${/s$/.test(SESSIONS[s].label) ? '' : /^[aeiou]/i.test(SESSIONS[s].label) ? 'an ' : 'a '}${sessName(s)}`;
/** a week over this, °C, is a hot one: the race's own forecast, or at home */
export const HOT = 24;
/** the first weeks of cross country @param {WCareer} c */
const early = (c) => c.part !== 'track' && (c.sched[c.wi]?.week ?? 9) <= 3;
/** this week's race is a trip: not a home meet or a high school's own league @param {WCareer} c */
const farAway = (c) => { const e = c.sched.at(c.wi); return e?.type === 'meet' && !e.meet.local && e.meet.key !== 'dual' && !(c.tier === 'hs' && e.meet.key === 'conf'); };
/** @param {Ath} a */
function heaviestSite(a) {
  /** @type {Partial<Record<string, number>>} */ const load = a.body?.load ?? {};
  const s = Object.keys(load).sort((x, y) => (load[y] ?? 0) - (load[x] ?? 0))[0];
  if (s) load[s] = (load[s] ?? 0) + 0.3;
}

/** @param {WCareer} c */
const asCareer = (c) => /** @type {import('./career.js').Career} */ (/** @type {unknown} */ (c));

/** @typedef {(t: string, k?: Mood) => void} Say */
/** @typedef {{ when: (c: WCareer, wk: Week) => boolean, p: number, text: (c: WCareer, wk: Week, who?: string) => string,
 *   opts: Record<string, { label: string, sub: string }>, def: string, who?: (c: WCareer, racing?: string[]) => string | undefined,
 *   apply: (a: Ath, ch: string | null, say: Say, out: Workout[], c: WCareer, ev: WeekEvent) => void }} Decision
 * `who`: the person it's about (no such person, no question); `racing`: your team in the next race */
/** @satisfies {Record<string, Decision>} */
export const DECISIONS = {
  group: {
    when: (c, wk) => c.tier !== 'pro' && (c.mates ?? []).length >= 3 && inReach(c) && ['vo2', 'fast', 'cruise', 'tempo'].includes(wk.days[1].s),
    p: 0.14, who: (c) => leaderOf(c)?.id,
    text: (c, wk, who) => `${nameOf(c, who)} asks you along for Tuesday's ${sessName(wk.days[1].s)}. The top group runs it a bit quicker.`,
    opts: { join: { label: 'Run with them', sub: 'You gain more if you hang on, and lose if you get dropped' }, own: { label: 'Stick to your paces', sub: 'You know you can finish it' } },
    def: 'own',
    apply: (a, ch, say, out) => {
      const r = out.find((x) => x.group);
      if (ch !== 'join' || !r) return;
      if (r.faded) { a.fatigue += 0.1; a.morale -= 0.04; say('The top group dropped you, and you finished tired and a bit rattled.', 'bad'); }
      else { a.fatigue += 0.06; a.morale += 0.03; liftEnd(a, 0.15); a.a.spd = Math.min(99, a.a.spd + 0.1); say('Hung on with the top group. Endurance +0.2, Speed +0.1.', 'good'); }
    },
  },
  heavy: {
    when: (c, wk) => c.ath.fatigue > 0.8 && hard(wk.days[3].s) && !wk.raceWeek && raceLeft(c),
    p: 0.2,
    text: (_c, wk) => `Coach asks how your legs are. They're heavy, with ${aSess(wk.days[1].s)} on Tuesday and ${aSess(wk.days[3].s)} on Thursday.`,
    opts: { push: { label: 'Say they\'re fine', sub: 'You gain from both, and race on more tired legs' }, ease: { label: 'Tell the truth', sub: 'You lose Thursday\'s session' } },
    def: 'push',
    apply: (a, ch, say, _out, c) => {
      if (ch === 'push') { a.fatigue += 0.04; liftEnd(a, 0.1); heaviestSite(a); A.remember(c, 'fine', 'me', 'push'); say('You got both sessions done on heavy legs. Endurance +0.1.'); }
      else { a.fatigue = Math.max(0, a.fatigue - 0.03); say('You eased off on Thursday and feel fresher for it.', 'good'); }
    },
  },
  mate: {
    when: (_c, wk) => hard(wk.days[3].s), p: 0.11, who: A.dropped,
    text: (c, wk, who) => {
      const m = A.mateOf(c, who), W = A.words(c), next = wk.raceWeek ? 'Saturday' : 'next Saturday';
      return m ? `${fullName(m)} got dropped last week and hasn't said much since. ${W.He}'s ${ordinal(A.spotOf(c, m))} on the team, and you race ${next}.` : '';
    },
    opts: { with: { label: 'Run Thursday together', sub: 'You lose your hard session. A better race for {him}' }, own: { label: 'Do your own session', sub: 'You\'re sharper. {He}\'s on {his} own' } },
    def: 'own',
    apply: (_a, ch, say, _out, c, ev) => {
      const m = A.mateOf(c, ev.who);
      if (!m) return;
      A.remember(c, 'lift', m.id, ch ?? 'own', A.spotOf(c, m));
      if (ch === 'with') say(`You ran Thursday with ${fullName(m)}, and gave up your own session.`);
    },
  },
  fresh: {
    when: (c) => c.tier !== 'pro' && c.wi + 2 < c.sched.length, p: 0.035, who: A.freshman,
    text: (c, _wk, who) => `${nameOf(c, who)}, a freshman, races everyone on the easy days. Coach hasn't seen it.`,
    opts: { tell: { label: 'Tell the coach', sub: 'Safer for {him}. {He} won\'t like it, at first anyway' }, leave: { label: 'Say nothing', sub: 'It could make a runner, or it could end in an injury' } },
    def: 'leave',
    apply: (a, ch, say, _out, c, ev) => {
      A.remember(c, 'easy', ev.who, ch ?? 'leave');
      if (ch === 'tell') { a.morale -= 0.04; say(`Coach had a word with ${nameOf(c, ev.who)}, who knows it was you.`); }
    },
  },
  rival: {
    when: (c, wk) => c.tier === 'hs' && c.part !== 'track' && wk.days[6].s === 'long', p: 0.04, who: A.nearRival,
    text: (c, _wk, who) => { const r = c.rivals?.find((x) => x.ath.id === who); return r ? `${fullName(r.ath)} of ${r.team.name} asks if you want to do Sunday's long run together.` : ''; },
    opts: { go: { label: 'Run it together', sub: 'A hard one, and you both get better' }, solo: { label: 'Run with your team', sub: 'Easier legs, and you don\'t help a rival' } },
    def: 'solo',
    apply: (a, ch, say, _out, c, ev) => {
      const r = c.rivals?.find((x) => x.ath.id === ev.who);
      if (ch !== 'go' || !r) return;
      liftEnd(a, 0.2); a.fatigue += 0.06; r.ath.a.end = Math.min(99, r.ath.a.end + 0.4);
      A.remember(c, 'rival', ev.who, 'go');
      say(`You and ${fullName(r.ath)} pushed each other all the way on Sunday. Endurance +0.2.`, 'good');
    },
  },
  dance: {
    when: (c) => c.tier === 'hs' && c.part !== 'track' && (c.sched[c.wi]?.week ?? 0) >= 3 && (c.sched[c.wi]?.week ?? 0) <= 8, // (in the fall, not the week of Nationals)
    p: 0.04,
    who: (c) => partnerOf(c)?.id,
    text: (c, _wk, who) => `Homecoming is Saturday night, and ${nameOf(c, who)} wants you there.`,
    opts: { go: { label: 'Go', sub: 'A good night, and a tired Sunday' }, skip: { label: 'Stay in', sub: 'A good long run on Sunday' } },
    def: 'go',
    apply: (a, ch, say) => {
      if (ch === 'go') { a.morale += 0.06; a.fatigue += 0.05; say('You went to homecoming and had a good time. Sunday\'s long run was hard going.', 'good'); }
      else { a.morale -= 0.02; liftEnd(a, 0.05); say('You stayed in and had a good long run on Sunday.'); }
    },
  },
  coach: {
    when: (c) => { const cw = c.tier === 'hs' && !c.coached && !c.plan.auto ? coachWeek(c) : null; return !!cw && cw.focus !== c.plan.focus; },
    p: 0.25,
    text: (c) => { const f = coachWeek(c)?.focus ?? 'base'; return f === 'recovery' ? 'Coach wants a recovery week.' : `Coach wants ${lc(FOCUS[/** @type {keyof FOCUS} */ (f)].label)} this week.`; },
    opts: { follow: { label: 'Do the coach\'s week', sub: 'Coach is pleased' }, own: { label: 'Stick to your plan', sub: 'Coach is less pleased' } },
    def: 'own',
    apply: (a, ch, say) => { if (ch === 'follow') a.morale += 0.03; else { a.morale -= 0.02; say('Coach let it go, but noticed.'); } },
  },
  rain: {
    when: (c, wk) => c.part !== 'track' && hillSlot(wk) !== null && !wk.raceWeek && (c.mates ?? []).length >= 3, p: 0.3, who: (c) => partnerOf(c)?.id,
    text: (c, wk, who) => {
      const two = (c.mates ?? []).find((m) => m.id !== who && !(m.injury > 0));
      return `It's rained for two days, and ${hillSlot(wk) === 'k1' ? 'Tuesday' : 'Thursday'} is hills. ${nameOf(c, who)}${two ? ` and ${fullName(two)} are` : ' is'} going to the track instead.`;
    },
    opts: { mud: { label: 'Run them in the mud', sub: 'Better in soft races, a little more tired' }, track: { label: 'Go to the track', sub: 'More speed and fresher legs, no hill work' } },
    def: 'mud',
    apply: (a, ch, say) => {
      if (ch === 'mud') { a.a.mud = Math.min(99, a.a.mud + 0.8); a.fatigue += 0.03; a.morale += 0.03; say('You ran your hills in the mud, and came back brown to the knees. Terrain +0.8.', 'good'); }
      else { a.fatigue = Math.max(0, a.fatigue - 0.02); say('You ran quick 400s on the track, and kept your legs out of the mud.', 'good'); }
    },
  },
  exams: {
    when: (c, wk) => c.tier !== 'pro' && hard(wk.days[3].s), p: 0.07,
    text: (_c, wk) => `Three exams this week, and you're short of sleep. Thursday's session is ${aSess(wk.days[3].s)}.`,
    opts: { run: { label: 'Fit it all in', sub: 'You keep the session, and start next week tired' }, sleep: { label: 'Sleep instead', sub: 'Fresher legs. You lose Thursday\'s session' } },
    def: 'run',
    apply: (a, ch, say) => {
      if (ch === 'run') { a.fatigue += 0.05; liftEnd(a, 0.1); say('You ran, studied and slept five hours a night. You could use a quiet week.'); }
      else { a.morale += 0.02; say('You slept through Thursday\'s session, and the exams went fine.', 'good'); }
    },
  },
  late: {
    when: (c, wk) => wk.raceWeek && wk.days[6].s === 'long' && farAway(c), p: 0.05,
    text: (c) => `You won't be home from Saturday's race until 2 in the morning. ${c.tier === 'pro' ? 'Your group runs' : 'The team runs'} long at 8.`,
    opts: { run: { label: 'Get up and run', sub: 'You keep your long run, on no sleep' }, sleep: { label: 'Sleep in', sub: 'A short easy run later. Fresher next week' } },
    def: 'run',
    apply: (a, ch, say) => {
      if (ch === 'run') { a.fatigue += 0.05; liftEnd(a, 0.12); say('You were there at 8 on Sunday, on five hours\' sleep.'); }
      else { a.morale += 0.03; say('You slept until 11 on Sunday and jogged in the afternoon.', 'good'); }
    },
  },
  kids: {
    when: (c, wk) => c.part !== 'track' && hard(wk.days[3].s) && !wk.raceWeek, p: 0.08,
    text: (c) => `${c.tier === 'pro' ? 'A local youth' : 'The middle school'} team wants a runner to help at practice on Thursday, when you'd be doing your own.`,
    opts: { help: { label: 'Help out', sub: 'Good for morale and racecraft. No session' }, own: { label: 'Do your session', sub: 'You\'re fitter for it' } },
    def: 'own',
    apply: (a, ch, say) => {
      if (ch !== 'help') { liftEnd(a, 0.1); return; }
      a.morale += 0.05; a.a.iq = Math.min(99, a.a.iq + 0.3);
      say('You showed forty kids how to start slower than they want to. Racecraft +0.3.', 'good');
    },
  },
  town: {
    when: (c, wk) => c.part !== 'track' && !wk.raceWeek && wk.days[6].s === 'long', p: 0.045,
    text: () => 'There\'s a 5K in town on Sunday morning. It would be instead of your long run.',
    opts: { race: { label: 'Run the 5K', sub: 'Good for your kick and speed, and hard on the legs' }, long: { label: 'Run long', sub: 'Endurance, and easier legs' } },
    def: 'long',
    apply: (a, ch, say) => {
      if (ch !== 'race') return;
      a.fatigue += 0.07; a.a.kck = Math.min(99, a.a.kck + 0.3); a.a.spd = Math.min(99, a.a.spd + 0.2); a.morale += 0.04;
      say('You ran the town 5K hard to the line. Kick +0.3, Speed +0.2.', 'good');
    },
  },
  heat: {
    when: (c) => early(c) && (weekTemp(/** @type {import('./career.js').Career} */ (/** @type {unknown} */ (c))) ?? 0) > HOT, p: 0.11,
    text: () => 'It\'s going to be hot all week. You can run at 5:30 in the morning, or in the afternoon heat.',
    opts: { early: { label: 'Run at 5:30', sub: 'Cooler and easier, and early to bed' }, hot: { label: 'Run in the heat', sub: 'It builds endurance, and takes more out of you' } },
    def: 'early',
    apply: (a, ch, say) => {
      if (ch === 'hot') { liftEnd(a, 0.15); a.fatigue += 0.07; say('You ran in the heat all week and got used to it. Endurance +0.1.', 'good'); }
      else { a.fatigue = Math.max(0, a.fatigue - 0.03); a.morale -= 0.01; say('You ran at 5:30 all week, and were asleep by 9.'); }
    },
  },
  // (asked once, the week after State, whatever the dice say: hsFall.js)
  enter: {
    when: () => false, p: 0, text: (c) => F.enterText(asCareer(c)),
    opts: { both: { label: 'Both', sub: 'Two chances, and more racing in your legs' }, nike: { label: 'Nike only', sub: 'The top two teams go on, and five more runners' },
      brooks: { label: 'Brooks only', sub: 'Runners only, no teams. The first ten go on' }, none: { label: 'Neither', sub: 'Your fall ends here' } },
    def: 'both', apply: () => {},
  },
  enterWest: {
    when: () => false, p: 0, text: (c) => F.enterText(asCareer(c)),
    opts: { both: { label: 'Enter it', sub: 'Two more weeks of training, then one more race' }, none: { label: 'Leave it', sub: 'Your fall ends here' } },
    def: 'both', apply: () => {},
  },
  altitude: {
    when: (c) => c.tier === 'pro' && c.part !== 'track' && !c.pro, // (a pro who runs their own winter pays for a camp)
    p: 0.07,
    text: () => 'Your group is off to Flagstaff for altitude.',
    opts: { go: { label: 'Go to altitude', sub: 'Bigger gains, hard first week' }, stay: { label: 'Stay home', sub: '' } },
    def: 'go',
    apply: (a, ch, say) => { if (ch === 'go') { liftEnd(a, 0.5); a.fatigue += 0.12; say('The altitude trip to Flagstaff is done: Endurance +0.5.', 'good'); } },
  },
};
/** @typedef {keyof typeof DECISIONS} DecisionId */
/** no question comes up more than this in a season */
export const ASK_MOST = 2;
/** the day a week's hills are on, if it has any @param {Week} wk @returns {'k1' | 'k2' | null} */
function hillSlot(wk) { return wk.days[1].s === 'hills' ? 'k1' : wk.days[3].s === 'hills' ? 'k2' : null; }

/** @param {WCareer} c @param {string | undefined} id */
function nameOf(c, id) { const m = A.mateOf(c, id); return m ? fullName(m) : 'A teammate'; }
/** The best of your teammates, if better than you. @param {WCareer} c */
function leaderOf(c) {
  const me = shape5k(c.ath), best = [...(c.mates ?? [])].filter((m) => !(m.injury > 0)).sort((x, y) => shape5k(x) - shape5k(y))[0];
  return best && shape5k(best) < me ? best : undefined;
}
/** Could you run a session with them? (Not when you're over a minute behind the best of them for 5K.) @param {WCareer} c */
function inReach(c) { const m = leaderOf(c); return !!m && shape5k(c.ath) / shape5k(m) < 1.07; }
/** @param {WCareer} c */
function partnerOf(c) {
  const me = shape5k(c.ath);
  return [...(c.mates ?? [])].sort((x, y) => Math.abs(shape5k(x) - me) - Math.abs(shape5k(y) - me))[0];
}
/** (a save can hold a question the game no longer asks) @param {WeekEvent} ev */
const known = (ev) => !ev.id || Object.hasOwn(DECISIONS, ev.id);
/** what's still asked in a week of cross-training: the rest are about running @type {string[]} */
const OFF_FEET = ['fresh', 'dance'];
/**
 * In the heat's place, in a week that isn't hot: a question that comes in any season and fits the week, by how often each is asked.
 * @param {WCareer} c @param {Week} wk @param {RNG} rng @param {(id: DecisionId) => boolean} had @param {() => string[]} [racing] @returns {{ id?: DecisionId, who?: string }}
 */
function instead(c, wk, rng, had, racing) {
  const fits = /** @type {const} */ (['heavy', 'mate', 'late', 'kids', 'town']).flatMap((id) => {
    /** @type {Decision} */ const D = DECISIONS[id];
    if (had(id) || !D.when(c, wk)) return [];
    const who = D.who?.(c, racing?.());
    return D.who && !who ? [] : [{ id, who, p: D.p }];
  });
  let x = rng.next() * fits.reduce((t, f) => t + f.p, 0);
  const got = fits.find((f) => (x -= f.p) <= 0);
  return got ? { id: got.id, ...(got.who ? { who: got.who } : {}) } : {};
}
/** @param {WCareer} c @param {Week} wk @param {() => string[]} [racing] your team in the next race */
export function weekDecision(c, wk, racing) {
  const w = ensureWk(c), key = `${keyOf(c)}:${c.wi}`;
  if (w.ev?.key === key && known(w.ev)) return w.ev.id ? w.ev : null;
  const rng = new RNG((c.seed || 1) + c.season * 389 + c.wi * 53 + (c.part === 'track' ? 7 : 0));
  const recent = Array.isArray(w.recent) ? w.recent : [];
  /** @type {{ s: number, n: Record<string, number> }} */ const asked = w.asked?.s === c.season && isObj(w.asked.n) ? w.asked : { s: c.season, n: {} };
  /** @type {WeekEvent} */ const ev = { key, id: null, choice: null };
  const cross = c.ath.body?.mode === 'cross';
  let cool = false; // the heat was drawn for a week that isn't hot
  const fall = F.askEnter(asCareer(c));
  if (fall && !(c.ath.injury > 0)) Object.assign(ev, { id: fall, pre: asCareer(c).enter });
  else if (!(c.ath.injury > 0) && c.ath.body?.mode !== 'rest') {
    for (const [id, D] of /** @type {[DecisionId, Decision][]} */ (Object.entries(DECISIONS))) {
      if (!D.p || !rng.chance(D.p) || (cross && !OFF_FEET.includes(id)) || recent.includes(id) || (asked.n[id] ?? 0) >= ASK_MOST) continue;
      let ok = false; try { ok = D.when(c, wk); } catch { /* ignore */ }
      if (ok && D.who && !(ev.who = D.who(c, racing?.()))) ok = false;
      if (ok) { ev.id = id; break; }
      if (id === 'heat' && early(c)) cool = true;
    }
    if (cool && !ev.id) Object.assign(ev, instead(c, wk, rng, (id) => recent.includes(id) || (asked.n[id] ?? 0) >= ASK_MOST, racing));
  }
  if (ev.id) asked.n[ev.id] = (asked.n[ev.id] ?? 0) + 1;
  w.asked = asked; w.ev = ev; w.recent = [...recent, ev.id].slice(-3);
  return ev.id ? ev : null;
}
/** @param {WeekEvent | null} ev */
export const decisionChoice = (ev) => (ev?.id ? ev.choice ?? ev.pre ?? DECISIONS[ev.id].def : null);
/** @param {WCareer} c @param {string} opt */
export function choose(c, opt) {
  const ev = ensureWk(c).ev;
  if (!ev?.id || !(opt in DECISIONS[ev.id].opts)) return false;
  ev.choice = opt;
  if (ev.id === 'enter' || ev.id === 'enterWest') F.setEnter(asCareer(c), opt);
  if (ev.id === 'coach' && opt === 'follow') { c.plan.auto = true; applyAuto(c); }
  return true;
}
/** @param {WCareer} c @returns {(WeekEvent & { id: DecisionId }) | null} */
function thisWeeksEvent(c) {
  const ev = ensureWk(c).ev;
  return ev?.id && known(ev) && ev.key === `${keyOf(c)}:${c.wi}` ? { ...ev, id: ev.id } : null;
}
/** @param {WCareer} c @param {Week} wk */
export function decidedWeek(c, wk) {
  const ev = thisWeeksEvent(c), ch = decisionChoice(ev);
  if (ev?.id === 'heavy' && ch === 'ease') return rebuild(wk, 'k2', 'easy');
  if (ev?.id === 'mate' && ch === 'with') return rebuild(wk, 'k2', 'easy');
  if (ev?.id === 'rival' && ch === 'go') return rebuild(wk, 'long', 'prog');
  if (ev?.id === 'rain' && ch === 'track') return rebuild(wk, hillSlot(wk) ?? 'k1', 'fast');
  if ((ev?.id === 'exams' && ch === 'sleep') || (ev?.id === 'kids' && ch === 'help')) return rebuild(wk, 'k2', 'easy');
  if ((ev?.id === 'late' && ch === 'sleep') || (ev?.id === 'town' && ch === 'race')) return rebuild(wk, 'long', 'easy');
  return wk;
}
/** @param {Week} wk @param {Slot} slot @param {SessionKey} s */
function rebuild(wk, slot, s) {
  const plan = { ...wk.plan, swaps: { ...wk.plan.swaps, [slot]: s } };
  return { ...buildWeek(plan, { raceWeek: wk.raceWeek, through: wk.through }), plan, asked: wk };
}

// --- warm-up & career week --------------------------------------------------------------
export const WARMUPS = {
  std: { label: 'Standard', sub: '2 miles and strides' },
  long: { label: 'Long and sharp', sub: 'Best when cold' },
  short: { label: 'Short', sub: 'Best when hot' },
};
/** @type {Partial<Record<string, number[]>>} */
const WARM_FX = { long: [0.003, -0.001, -0.004], short: [-0.004, -0.002, 0.002] };
/** @param {string} k @param {number} temp */
export function warmupEffect(k, temp) {
  const fx = WARM_FX[k];
  if (!fx) return 0;
  if (temp <= 8) return fx[0];
  return temp >= 22 ? fx[2] : fx[1];
}
/** @template {{ runners?: { isPlayer?: boolean, ath: { id: string }, csPen?: number, relay?: { legs?: { ath: { id: string }, ph: { cs: number } }[] } }[], course?: { temp?: number }, forecast?: { temp: number } | null } | null | undefined} R
 * @param {WCareer} c @param {R} race @returns {R} */
export function applyWarmup(c, race) {
  const P = race?.runners?.find((r) => r.isPlayer && (r.ath.id === 'me' || r.relay?.legs?.some((L) => L.ath.id === 'me')));
  const k = ensureWk(c).warm;
  c.raceWarm = null;
  if (!P) return race;
  const temp = race?.forecast?.temp ?? race?.course?.temp ?? 12, eff = warmupEffect(k, temp); // the day's, where there's a forecast
  c.raceWarm = { k, eff, temp };
  if (eff) {
    const leg = P.relay?.legs?.find((L) => L.ath.id === 'me');
    if (leg) leg.ph.cs *= 1 + eff;
    else P.csPen = (P.csPen ?? 0) - eff;
  }
  return race;
}

/** @type {[number, number][]} */
const KEY_DAYS = [[1, 0], [3, -0.002], [6, 0.004]];
/** @param {WCareer} c @param {{ week: Week, train: import('./training.js').WeekResult | null, rng: RNG, report: { body: Line[], workouts?: Workout[], rival?: string }, mode?: 'train'|'cross'|'rest' }} o */
export function careerWeek(c, { week, train, rng, report, mode = 'train' }) {
  const a = c.ath, w = ensureWk(c), wkNo = c.sched[c.wi].week, part = c.part ?? 'xc';
  const ran = train && mode === 'train' ? week : null;
  const ev = thisWeeksEvent(c), ch = decisionChoice(ev);
  const f = freshness(a) + rng.normal(0, 0.006);
  const out = ran ? keySessions(c, ran, { rng, f }, ev?.id === 'group' && ch === 'join') : [];
  /** @type {Say} */ const say = (t, k = '') => { report.body.push({ t, k }); };
  A.askWeek(c, (t, k = '') => { report.body.push({ t, k, w: 2.4 }); });
  if (ev) DECISIONS[ev.id].apply(a, ch, say, out, c, ev);
  a.morale = clamp(a.morale, 0, 1);
  logWorkouts(c, w, out, wkNo);
  addGains(c, w, train, train && mode !== 'rest' ? week : null);
  w.hist = [...w.hist, { s: c.season, part, w: wkNo, mi: ran ? ran.miles : 0, x: mode === 'cross' ? Math.round(week.miles * 0.7) : 0,
    ph: phaseAt(c, wkNo), k: week.k, f: c.plan.focus, sh: +shape5k(a).toFixed(1),
    // (indoor weeks marked: indoor and outdoor both count from week 1)
    ...(part === 'track' && /** @type {any} */ (c).track?.season === 'indoor' ? { i: 1 } : {}) }].slice(-60);
  const sl = sharpenWeek(a, ran);
  if (sl) report.body.push(sl);
  report.workouts = out;
  w.last = { s: c.season, part, w: wkNo, n: out.length };
  const rival = rivalWord(c, rng);
  if (rival) report.rival = rival;
  return out;
}
/** @param {WCareer} c @param {RNG} rng */
function rivalWord(c, rng) {
  if (!c.rivals?.length || !rng.chance(0.18)) return null;
  const rv = rng.pick(c.rivals), t = shape5k(rv.ath);
  return `Word from ${rv.team.name}: ${fullName(rv.ath)} ran 6 × 1 km in about ${fmtTime(t / 5 * 0.995, 0)} this week. That's ${fmtTime(Math.round(t / 5) * 5, 0)} 5K shape.`;
}
/** @param {WCareer} c @param {Week} week @param {{ rng: RNG, f: number }} day @param {boolean} group */
function keySessions(c, week, { rng, f }, group) {
  const a = c.ath, est = ensureWk(c).est;
  const evs = c.track?.season === 'indoor' ? c.track.ievents : c.track?.events;
  const event = c.part === 'track' ? evs?.[0] ?? null : null;
  /** @type {Workout[]} */ const out = [];
  for (const [i, df] of KEY_DAYS) {
    const d = week.days[i], r = runWorkout(a, d.s, { est, f: f + df, rng, event, miles: d.mi });
    if (!r) continue;
    r.day = d.day;
    if (i === 1 && group && (r.reps.length || r.key === 'tempo')) groupRun(c, r, f, rng, event);
    if (i === 1 && r.reps.length && r.key !== 'hills' && c.mates?.length) r.mate = mateLine(c, r, rng, event);
    out.push(r);
  }
  return out;
}
/** @param {number | null | undefined} x @param {number} d */
const fix = (x, d) => (x ? +x.toFixed(d) : null);
/** @param {WCareer} c @param {WkState} w @param {Workout[]} out @param {number} week */
function logWorkouts(c, w, out, week) {
  const main = out.find((r) => r.shape && r.reps.length && !r.thr) ?? out.find((r) => r.shape);
  for (const r of out) if (r !== main) delete r.shape;
  if (main?.shape) {
    const prev = w.log.find((x) => x.shape);
    w.est = main.shape; main.trend = prev?.shape ? prev.shape - main.shape : null;
    // a workout reads your shape to within several seconds either way: slower is only said when you really are, by a step of 5 s
    const was = prev && w.hist.find((h) => h.s === prev.s && h.part === prev.part && h.w === prev.w)?.sh;
    if (was && main.trend && main.trend < 0 && shape5k(c.ath) - was < 2.5) main.trend = 0;
  }
  const hillPrev = w.log.find((x) => x.key === 'hills')?.avg;
  for (const r of out) {
    if (r.key === 'hills' && hillPrev) r.trend = hillPrev - r.avg;
    w.log.unshift({ s: c.season, part: c.part ?? 'xc', w: week, day: r.day, key: r.key, avg: +r.avg.toFixed(2),
      target: fix(r.target, 2), reps: r.reps.map((x) => +x.toFixed(1)), feel: r.feel, tone: r.tone,
      shape: r.shape ?? null, dist: fix(r.dist, 1), mate: r.mate ?? null });
  }
  w.log = w.log.slice(0, 40);
}
/** @param {WCareer} c @param {WkState} w @param {import('./training.js').WeekResult | null} train @param {Week | null} ran */
function addGains(c, w, train, ran) {
  const sk = keyOf(c), G = (w.gains[sk] ??= {}), C = (w.count[sk] ??= {});
  for (const [src, g] of Object.entries(train?.src ?? {})) {
    const o = (G[src] ??= {});
    for (const [k, v] of Object.entries(g)) o[k] = +((o[k] ?? 0) + v).toFixed(3);
  }
  for (const d of ran?.days ?? []) if (SESSIONS[d.s].parts.length) C[d.s] = (C[d.s] ?? 0) + 1;
  for (const k of Object.keys(w.gains)) if (Number(k.split(':')[0]) < c.season - 1) { delete w.gains[k]; delete w.count[k]; }
}
/** @param {WCareer} c @param {Workout} r @param {number} f @param {RNG} rng @param {number | null} event */
function groupRun(c, r, f, rng, event) {
  const g = runWorkout(c.ath, r.key, { est: ensureWk(c).est, f, rng, event, pace: (r.target ?? 0) * 0.99 });
  if (!g) return;
  const faded = g.faded ?? 0;
  let feel = (g.used ?? 0) > 0.75 ? 'Hung on, just.' : 'Sat in with the group and felt good.';
  if (faded) feel = r.reps.length ? `With the group for ${(r.n ?? 0) - faded} reps, then dropped.` : 'Went out with the top group and faded late.';
  Object.assign(r, { reps: g.reps, avg: g.avg, used: g.used, faded, group: true, tone: faded ? 'bad' : 'good', feel });
}
/** @param {WCareer} c @param {Workout} r @param {RNG} rng @param {number | null} event */
function mateLine(c, r, rng, event) {
  const m = partnerOf(c), mr = runWorkout(m, r.key, { est: ensureWk(c).est, f: freshness(m) + rng.normal(0, 0.006), rng, event, pace: r.target });
  if (!mr) return null;
  const gap = (mr.avg - r.avg) / r.avg, nm = fullName(m);
  if (mr.faded && !r.faded) return `${nm} dropped off late.`;
  if (r.faded && !mr.faded) return `${nm} held on when you couldn't.`;
  if (gap < -0.008) return `${nm} pulled away late.`;
  return gap > 0.008 ? `${nm} stayed with you for half of it.` : `${nm} ran every rep with you.`;
}

/** @type {Record<string, string>} */
export const SRC_LABEL = { miles: 'mileage', race: 'races', base: 'aerobic base',
  ...Object.fromEntries(Object.entries(SESSIONS).map(([k, s]) => [k, lc(s.label)])) };
for (const [k, f] of Object.entries(FOCUS)) SRC_LABEL[k] ??= lc(f.label);
/** @param {WPlanner} c */
export function seasonGains(c, s = c.season, part = c.part ?? 'xc') {
  const w = ensureWk(c), G = w.gains[`${s}:${part}`] ?? {}, C = w.count[`${s}:${part}`] ?? {};
  /** @type {Record<string, { total: number, src: { src: string, v: number, n: number }[] }>} */ const by = {};
  for (const [src, g] of Object.entries(G)) {
    for (const [k, v = 0] of Object.entries(g)) {
      const o = (by[k] ??= { total: 0, src: [] });
      o.total += v; o.src.push({ src, v, n: C[src] ?? 0 });
    }
  }
  for (const o of Object.values(by)) o.src.sort((x, y) => y.v - x.v);
  return by;
}

/** @param {WCareer} c @param {{ key: string }} meet @returns {Line | null} */
export function peakLine(c, meet) {
  const T = targetMeet(c), me = (c.history ?? []).filter((h) => h.s === c.season && h.form != null);
  const here = me.find((h) => meetKey(h) === meet.key);
  if (T?.meet.key !== meet.key || !here || me.length < 2) return null;
  const others = me.filter((h) => h !== here), form = here.form ?? 0;
  const best = others.reduce((b, h) => ((h.form ?? 0) > (b.form ?? 0) ? h : b), others[0]);
  if (form >= (best.form ?? 0) - 0.001) return { t: `You peaked right, ${signPct(form)} on the day.`, k: 'good' };
  // (your best race all season is no miss, whatever your legs were like)
  const pts = here.rating?.pts ?? 0;
  if (pts > 0 && others.every((h) => (h.rating?.pts ?? 0) < pts)) return { t: `Your best race of the season, even though you were sharper at the ${best.meet}.`, k: 'good' };
  const a = c.ath;
  let miss = (a.sharp ?? 0) < 0.3 ? 'You were fresh but not sharp.' : 'It just wasn\'t your day.';
  if ((c.raceForm?.fat ?? a.fatigue) > 0.75) miss = 'You came in tired.';
  if ((a.stale ?? 0) >= 0.25) miss = 'Too much race pace left you flat.';
  return { t: `That wasn't your peak. You were sharper at the ${best.meet}. ${miss}`, k: 'bad' };
}
/** the key of the race you're peaking for (ask before the race is recorded: qualifying moves it on) @param {WCareer} c */
export const aimOf = (c) => targetMeet(c)?.meet.key ?? null;
/**
 * You peaked for this race and it sent you on to the next (State, then the regional): how it went, in words of its own,
 * since the season's one verdict is still to come.
 * @param {WCareer} c @param {{ key: string, name: string }} meet @param {string | null} aim aimOf, before the race @returns {Line | null}
 */
export function throughLine(c, meet, aim) {
  const T = targetMeet(c), me = (c.history ?? []).filter((h) => h.s === c.season && h.form != null), here = me.find((h) => meetKey(h) === meet.key);
  if (aim !== meet.key || !T || T.meet.key === aim || !here || me.length < 2) return null;
  const form = here.form ?? 0, at = shortMeet(meet.name), on = shortMeet(T.meet.name);
  const best = Math.max(...me.filter((h) => h !== here).map((h) => h.form ?? 0));
  if (form >= best - 0.001) return { t: `You were ready for ${at}, ${signPct(form)} on the day, and you're through. Now hold it for ${on}.`, k: 'good' };
  return { t: `You weren't at your sharpest for ${at}, but you're through. There's time to be ready for ${on}.` };
}
