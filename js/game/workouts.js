// Training weeks built from real sessions, the workouts they produce, and the season plan.
//
// A week is seven days: easy runs, a long run on Sunday and two key sessions (Tuesday and
// Thursday), from a preset (the old training focuses) with any key session swapped. The week's
// intensity (`k`) and what each session develops (`parts`) feed the same fitness, fatigue and
// attribute model as before (training.js), so a preset week trains about like the old focus did.
//
// Key sessions are run against targets from your coach's read of your 5K shape, and the result
// uses the race model's own physiology: critical speed and D′, the reserve you spend running
// faster than it and win back on the jog between reps. Tired legs miss targets; a fitter runner
// hits them easily, and the workout says what shape you're in.

import { clamp, RNG, fmtTime } from '../util.js';
import { physiology, fullName } from '../sim/athlete.js';
import { FOCUS, MILES, freshness } from './training.js';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MI = 1609.344;

// `k`: intensity of the day (an easy run is about 1). `sh`: its share of the week's miles.
// `parts`: what it develops, as a share (`w`) of a full week of that focus. `sharp`: race-pace content.
export const SESSIONS = {
  rest: { label: 'Rest day', short: 'Rest', k: 0, sh: 0, parts: [], what: 'No running. Lets everything settle.' },
  jog: { label: 'Recovery jog', short: 'Jog', k: 0.35, sh: 0.7, parts: [], what: 'Short and very easy.' },
  easy: { label: 'Easy run', short: 'Easy', k: 0.95, sh: 1, parts: [], what: 'Conversational pace. Most of the miles, most of the aerobic engine.' },
  strides: { label: 'Easy run + strides', short: 'Strides', k: 1.0, sh: 1, parts: [{ focus: 'speed', w: 0.1 }], sharp: 0.05, what: 'Easy, then 6 × 100 m strides: relaxed, fast, good form.' },
  long: { label: 'Long run', short: 'Long', k: 1.1, sh: 1.8, parts: [{ focus: 'base', w: 0.45 }], slot: 'long', what: 'The week\'s longest run at an easy, steady pace. Builds endurance.' },
  trail: { label: 'Trail long run', short: 'Trail', k: 1.12, sh: 1.8, parts: [{ focus: 'terrain', w: 0.3 }, { focus: 'base', w: 0.25 }], slot: 'long', what: 'The long run on soft, rolling trails. Footing and hills, a bit less pure endurance.' },
  prog: { label: 'Progression run', short: 'Progression', k: 1.25, sh: 1.8, parts: [{ focus: 'base', w: 0.3 }, { focus: 'threshold', w: 0.25 }], slot: 'long', what: 'Long run that finishes with the last 3 miles at tempo pace. Harder, more threshold work.' },
  tempo: { label: 'Tempo run', short: 'Tempo', k: 1.45, sh: 1.3, parts: [{ focus: 'threshold', w: 0.5 }], sharp: 0.05, key: true, what: '20 minutes at threshold pace: comfortably hard, about what you could race for an hour.' },
  cruise: { label: 'Cruise intervals', short: 'Cruise', k: 1.45, sh: 1.3, parts: [{ focus: 'threshold', w: 0.5 }], sharp: 0.05, key: true, what: '4 × 1 mile at threshold pace with a minute\'s jog. Threshold work in pieces.' },
  vo2: { label: '5K-pace kilometres', short: '6×1K', k: 1.75, sh: 1.3, parts: [{ focus: 'intervals', w: 0.5 }], sharp: 0.5, key: true, what: '6 × 1 km at 5K pace, 90 s jog. Raises VO2max and the pace you can hold.' },
  fast: { label: '3K-pace 400s', short: '10×400', k: 1.6, sh: 1.3, parts: [{ focus: 'speed', w: 0.3 }, { focus: 'intervals', w: 0.2 }], sharp: 0.5, key: true, what: '10 × 400 m at 3K pace, 60 s jog. Speed and the reserve for surges.' },
  hills: { label: 'Hill repeats', short: 'Hills', k: 1.6, sh: 1.3, parts: [{ focus: 'hills', w: 0.5 }], sharp: 0.15, key: true, what: '8 × 300 m hard up a 6% hill, jog down. Strength for the climbs.' },
  fartlek: { label: 'Fartlek', short: 'Fartlek', k: 1.35, sh: 1.3, parts: [{ focus: 'threshold', w: 0.2 }, { focus: 'intervals', w: 0.15 }, { focus: 'terrain', w: 0.1 }], sharp: 0.15, key: true, what: '30 minutes on grass: 1 minute hard, 1 minute steady. A bit of everything.' },
  racepace: { label: 'Race-pace reps', short: 'Race pace', k: 1.6, sh: 1.3, parts: [{ focus: 'track', w: 0.5 }], sharp: 0.6, key: true, track: true, what: 'Reps at the pace of your main event, with full recovery.' },
  race: { label: 'Race', short: 'Race', k: 1.8, sh: 1.0, parts: [{ focus: 'intervals', w: 0.2 }, { focus: 'threshold', w: 0.15 }], sharp: 0.4, what: 'Race day.' },
};
// what can go in each swappable slot
export const LOADS = {
  tempo: 'a little on Achilles, shins and knees', cruise: 'a little on Achilles, shins and knees', vo2: 'hamstrings and Achilles', fast: 'hamstrings, Achilles and hip flexors',
  hills: 'Achilles and knees', fartlek: 'spread around', racepace: 'Achilles and hamstrings (spikes)', strides: 'hamstrings, a little', trail: 'knees and hips, a little', prog: 'a little on Achilles and shins',
};
export const SLOT_CHOICES = {
  k1: ['vo2', 'fast', 'tempo', 'cruise', 'hills', 'fartlek', 'racepace', 'strides', 'easy'],
  k2: ['vo2', 'fast', 'tempo', 'cruise', 'hills', 'fartlek', 'racepace', 'strides', 'easy'],
  long: ['long', 'trail', 'prog', 'easy'],
};
export const SLOT_DAY = { k1: 1, k2: 3, long: 6 };
export const SLOT_NAME = { k1: 'Tuesday session', k2: 'Thursday session', long: 'Sunday long run' };

// The presets are the old focuses, as weeks: Tuesday, Thursday, Sunday (and the easy days).
export const PRESETS = {
  base: { k1: 'fartlek', k2: 'strides', long: 'long', why: 'Miles, a long run and one fartlek: build the engine.' },
  threshold: { k1: 'tempo', k2: 'cruise', long: 'long', why: 'Two threshold sessions: the pace you can hold for a long time goes up.' },
  intervals: { k1: 'vo2', k2: 'tempo', long: 'long', why: '5K-pace kilometres and a tempo: the classic racing week.' },
  hills: { k1: 'hills', k2: 'fartlek', long: 'long', why: 'Hill repeats and a fartlek: strength for the climbs.' },
  speed: { k1: 'fast', k2: 'strides', long: 'long', why: 'Fast 400s and strides: speed and a kick, with less fatigue.' },
  terrain: { k1: 'fartlek', k2: 'strides', long: 'trail', why: 'Fartlek on grass and the long run on trails: footing in the rough.' },
  track: { k1: 'racepace', k2: 'tempo', long: 'long', why: 'Race-pace reps and a tempo: the track week.' },
  recovery: { k1: 'jog', k2: 'jog', long: 'easy', mon: 'rest', wed: 'jog', fri: 'rest', sat: 'jog', why: 'Short, easy runs and two days off: shed the fatigue.' },
};

// Build a week from a plan ({ focus, miles, swaps, doubles }). `raceWeek`: Saturday is a race;
// unless you train through it, Thursday goes easy and the week's miles drop by a fifth.
export function buildWeek(plan, { raceWeek = false, through = false } = {}) {
  const P = PRESETS[plan.focus] || PRESETS.base;
  const sw = plan.swaps || {};
  const slot = (k) => (SESSIONS[sw[k]] ? sw[k] : P[k]);
  const days = [P.mon || 'easy', slot('k1'), P.wed || 'easy', slot('k2'), P.fri || 'strides', P.sat || 'easy', slot('long')];
  const cut = raceWeek && !through;
  if (raceWeek) { days[5] = 'race'; days[4] = 'jog'; if (!through && SESSIONS[days[3]].key) days[3] = 'strides'; }
  const miles = cut ? Math.round(plan.miles * 0.8) : plan.miles;
  const shTot = days.reduce((s, d) => s + SESSIONS[d].sh, 0) || 1;
  let k = 0, sharp = 0;
  const parts = [];
  const out = days.map((d, i) => {
    const S = SESSIONS[d], share = S.sh / shTot;
    k += share * S.k;
    sharp += S.sharp || 0;
    for (const p of S.parts) parts.push({ src: d, focus: p.focus, w: p.w });
    return { day: DAYS[i], s: d, mi: Math.round(miles * share) };
  });
  // which focus the week leans on most (a week with no hard running is a recovery week)
  const lean = {};
  for (const p of parts) lean[p.focus] = (lean[p.focus] || 0) + p.w;
  const top = Object.entries(lean).sort((a, b) => b[1] - a[1])[0];
  const focus = k < 0.75 ? 'recovery' : top ? top[0] : 'base';
  // doubles: a second short run on three days spreads the same miles over more, shorter runs
  const dbl = !!plan.doubles && !cut && plan.focus !== 'recovery';
  return { days: out, k: +k.toFixed(3), parts, sharp: Math.min(1, sharp), vol: dbl ? 0.85 : 1, doubles: dbl, focus, miles, raceWeek, through: raceWeek && through, plan };
}

// --- shape: what your legs can do -------------------------------------------------------------
// Time for a distance at even pace from critical speed and D′, as the race model has it.
export const evenTime = (d, cs, dp) => (d - dp) / cs;
// Your 5K "shape", rested: today's ratings, fitness and a race-week level of fatigue.
export function shape5k(ath) {
  const r = { ...ath, fatigue: Math.min(ath.fatigue ?? 0.2, 0.35) };
  const ph = physiology(ath, { freshness: freshness(r) });
  return evenTime(5000, ph.cs, ph.dprime);
}
// From a 5K shape to another distance, on your own D′
export function equiv(ath, t5, d) {
  const dp = physiology(ath).dprime;
  return evenTime(d, (5000 - dp) / t5, dp);
}

const perMile = (v) => fmtTime(MI / v, 0);

// --- the workouts ------------------------------------------------------------------------------
// Rep sessions: [reps, metres, jog seconds, pace]. `pace` is the distance whose race pace the reps are run at.
const REPS = {
  vo2: { n: 6, d: 1000, rest: 90, at: 5000 },
  fast: { n: 10, d: 400, rest: 60, at: 3000 },
  cruise: { n: 4, d: MI, rest: 60, thr: true },
};
const RACEPACE = { 800: { n: 6, d: 200, rest: 120 }, 1000: { n: 6, d: 300, rest: 120 }, 1500: { n: 6, d: 400, rest: 120 }, 1600: { n: 6, d: 400, rest: 120 }, 3200: { n: 5, d: 800, rest: 120 }, 1609: { n: 6, d: 400, rest: 120 }, 3000: { n: 5, d: 800, rest: 120 }, 3219: { n: 5, d: 800, rest: 120 }, 5000: { n: 5, d: 1000, rest: 120 }, 10000: { n: 4, d: 2000, rest: 90 } };
export const racepaceSpec = (ev) => RACEPACE[ev] || RACEPACE[5000];
const THR = 0.965; // threshold pace: about 96.5% of critical speed (roughly one-hour race pace)
const TAU = 330; // seconds for D′ to win back about two thirds of what it lost, jogging

function repSpec(key, event) {
  if (key === 'racepace') { const r = racepaceSpec(event); return { ...r, at: event || 5000 }; }
  return REPS[key];
}
export function sessionDetail(key, event) {
  if (key === 'racepace' && event) { const r = racepaceSpec(event); return `${r.n} × ${r.d} m at ${event} m pace, ${r.rest / 60} min jog.`; }
  return SESSIONS[key]?.what || '';
}

// Run one session. `est`: the coach's read of your 5K shape (targets come from it); `f`: today's
// form (freshness plus the day). Returns the reps, the targets, how it felt and what it says.
export function runWorkout(ath, key, { est, f = 0, rng, event = null, miles = 0, pace = null }) {
  const S = SESSIONS[key];
  const base = physiology(ath);
  const ph = physiology(ath, { freshness: f });
  const cs = ph.cs, dp = ph.dprime;
  const csE = (5000 - base.dprime) / est; // the critical speed the targets assume
  const out = { key, label: S.label, reps: [], tone: '' };
  const rp = repSpec(key, event);
  if (rp) {
    const vT = rp.thr ? csE * THR : rp.at / evenTime(rp.at, csE, base.dprime);
    const vGo = pace ? rp.d / pace : vT;
    out.target = rp.d / vT; out.d = rp.d; out.n = rp.n; out.rest = rp.rest; out.at = rp.at; out.thr = !!rp.thr;
    // a runner in better shape than the targets runs them a little quick
    const quick = clamp((cs / csE - 1) * 0.5, 0, 0.012);
    let W = dp, minW = dp, faded = 0;
    for (let i = 0; i < rp.n; i++) {
      let v = vGo * (1 + (pace ? 0 : quick) + rng.normal(0, 0.003));
      let cost = v > cs ? rp.d * (1 - cs / v) : 0;
      if (cost > W * 0.98) { // the reserve is gone: hold what you can
        const room = Math.max(0, W * 0.9);
        v = Math.min(v, room > 1 ? cs / (1 - room / rp.d) : cs * 0.99);
        cost = v > cs ? rp.d * (1 - cs / v) : 0;
        faded++;
      }
      W = Math.max(0, W - cost); minW = Math.min(minW, W);
      out.reps.push(rp.d / v);
      W += (dp - W) * (1 - Math.exp(-rp.rest / TAU));
    }
    out.avg = out.reps.reduce((s, x) => s + x, 0) / out.reps.length;
    out.used = 1 - minW / dp; out.faded = faded;
    const L = faded ? [`Couldn't hold it: the last ${faded > 1 ? `${faded} reps` : 'rep'} slipped off the pace.`, 'bad']
      : out.used < 0.45 ? ['Smooth. There was more in the tank.', 'good']
        : out.used < 0.75 ? ['Hard but controlled. Right where it should be.', '']
          : ['Hit them, but the last two were a fight.', ''];
    [out.feel, out.tone] = L;
    if (rp.thr && !faded) {
      const r = vT / cs;
      [out.feel, out.tone] = r < 0.94 ? ['Felt easy. You could have gone quicker.', 'good'] : r < 0.975 ? ['Comfortably hard, as threshold should be.', ''] : ['A grind by the last one.', 'bad'];
    }
    out.reveals = true;
  } else if (key === 'tempo') {
    const vT = csE * THR, r = vT / cs;
    const v = r <= 0.995 ? vT * (1 + rng.normal(0, 0.003)) : cs * 0.985;
    out.target = MI / vT; out.avg = MI / v; out.dist = (1200 * v) / MI; out.thr = true;
    [out.feel, out.tone] = r < 0.94 ? ['Felt easy. You could have gone quicker.', 'good'] : r < 0.975 ? ['Comfortably hard, as a tempo should be.', ''] : r <= 0.995 ? ['A grind over the last few minutes.', ''] : ['Couldn\'t hold the pace: you slipped back over the second half.', 'bad'];
    out.reveals = true;
  } else if (key === 'hills') {
    // hard uphill reps at about 3K effort; the steeper the hill, the more the hills rating matters
    const v3 = 3000 / evenTime(3000, cs, dp);
    const up = 0.7 + 0.0018 * (ath.a.hil ?? 50);
    out.d = 300; out.n = 8; out.rest = 120;
    for (let i = 0; i < 8; i++) out.reps.push(300 / (v3 * up) * (1 + Math.max(0, -f) * 0.25 * (i / 7) + rng.normal(0, 0.006)));
    out.avg = out.reps.reduce((s, x) => s + x, 0) / 8;
    [out.feel, out.tone] = f < -0.012 ? ['Heavy legs on the climb. The last reps dragged.', 'bad'] : f > 0.008 ? ['Strong all the way up, every time.', 'good'] : ['Solid. Driving the arms on the last few.', ''];
  } else if (key === 'fartlek') {
    const vOn = 5000 / evenTime(5000, cs, dp) * 0.97, vOff = cs * 0.8;
    out.dist = (15 * 60 * (vOn + vOff)) / MI;
    out.avg = 1800 / out.dist; // seconds per mile overall
    [out.feel, out.tone] = f < -0.012 ? ['The hard minutes got shorter as it went on.', 'bad'] : ['Good rhythm, hard on and steady off.', ''];
  } else if (S.slot === 'long') {
    const v = cs * (key === 'prog' ? 0.8 : 0.76) * (1 + rng.normal(0, 0.006));
    out.dist = Math.max(4, miles); out.avg = MI / v;
    const fat = ath.fatigue ?? 0.3;
    [out.feel, out.tone] = fat < 0.6 ? ['Felt easy all the way.', 'good'] : fat < 0.95 ? ['Steady. Tired legs over the last few miles.', ''] : ['Heavy legs from the start.', 'bad'];
    if (key === 'prog') out.feel += ` Last 3 miles at ${perMile(csE * THR)}/mi.`;
  } else return null;
  // what it says about your shape (rested), as your coach reads it
  if (out.reveals) out.shape = Math.round((shape5k(ath) * (1 + rng.normal(0, 0.005))) / 5) * 5;
  return out;
}

// The target, as the coach would write it on the board.
export function targetText(ath, est, key, event = null) {
  const base = physiology(ath);
  const csE = (5000 - base.dprime) / est;
  const rp = repSpec(key, event);
  const per = (d) => (d === MI ? 'mile' : d === 1000 ? 'km' : d > 1000 ? `${d / 1000} km` : `${d} m`);
  if (rp) { const v = rp.thr ? csE * THR : rp.at / evenTime(rp.at, csE, base.dprime); return `${fmtTime(rp.d / v, rp.d < 1000 ? 1 : 0)} per ${per(rp.d)}`; }
  if (key === 'tempo') return `${perMile(csE * THR)}/mi`;
  if (key === 'hills') return 'hard up, easy jog down';
  if (key === 'fartlek') return 'hard minutes at 5K–10K effort';
  if (key === 'prog') return `${perMile(csE * 0.76)}/mi, last 3 at ${perMile(csE * THR)}`;
  if (SESSIONS[key]?.slot === 'long' || key === 'easy') return `about ${perMile(csE * 0.76)}/mi`;
  return '';
}

// One line for the diary: "6 × 1 km at 5K pace (target 3:20): 3:19, 3:20 … avg 3:20.6"
export function workoutLine(r) {
  if (!r) return '';
  if (r.reps.length && r.key !== 'hills') {
    const reps = r.reps.map((t) => fmtTime(t, r.d < 1000 ? 1 : 0)).join(', ');
    return `${r.label}, ${r.n} × ${r.d === MI ? '1 mile' : r.d >= 1000 ? `${r.d / 1000} km` : `${r.d} m`} (target ${fmtTime(r.target, r.d < 1000 ? 1 : 0)}): ${reps}.`;
  }
  if (r.key === 'hills') return `Hill repeats, 8 × 300 m up a 6% grade: average ${fmtTime(r.avg, 1)}, last two ${fmtTime((r.reps[6] + r.reps[7]) / 2, 1)}.`;
  if (r.key === 'tempo') return `Tempo run, 20 min at ${fmtTime(r.avg, 0)}/mi (target ${fmtTime(r.target, 0)}/mi): ${r.dist.toFixed(1)} miles.`;
  if (r.key === 'fartlek') return `Fartlek, 30 min of 1 on, 1 off: ${r.dist.toFixed(1)} miles, ${fmtTime(r.avg, 0)}/mi average.`;
  return `${r.label}: ${Math.round(r.dist)} miles at ${fmtTime(r.avg, 0)}/mi.`;
}
export const shapeLine = (r, ath, event) => r?.shape ? `This workout says you're in about ${fmtTime(r.shape, 0)} shape for 5K, rested${event && event !== 5000 ? ` (about ${fmtTime(equiv(ath, r.shape, event), event < 3000 ? 1 : 0)} for ${event} m)` : ''}.` : '';

// --- sharpening and going stale --------------------------------------------------------------
// Race-pace work in the last few weeks sharpens you (worth up to about 0.4% on race day). Weeks
// of it in a row without a break leave you flat: after four, each one adds staleness (up to
// −0.6%), and an easier week clears it. Returns a diary line when something changes.
export function sharpenWeek(a, week) {
  const S = week ? week.sharp : 0;
  a.sharp = +clamp((a.sharp || 0) * 0.55 + 0.45 * S, 0, 1).toFixed(3);
  const was = a.stale || 0;
  if (S >= 0.6) a.sharpRun = (a.sharpRun || 0) + 1;
  else a.sharpRun = 0;
  a.stale = a.sharpRun > 4 ? +clamp((a.sharpRun - 4) * 0.25, 0, 1).toFixed(2) : +Math.max(0, was - 0.5).toFixed(2);
  if (a.stale > was && a.stale >= 0.25) return { t: `${a.sharpRun} weeks of race-pace work in a row: your legs feel flat. An easier week (base or recovery) will freshen you up.`, k: 'bad' };
  if (was >= 0.25 && a.stale < was) return { t: 'An easier week took the staleness out of your legs.', k: 'good' };
  return null;
}

// --- the season plan ---------------------------------------------------------------------------
export const PHASES = {
  base: { label: 'Base', what: 'Mileage, the long run, hills and fartlek: build the engine.' },
  build: { label: 'Build', what: 'Threshold and 5K-pace sessions on top of the mileage.' },
  sharpen: { label: 'Sharpen', what: 'Race-pace work and a little less volume.' },
  taper: { label: 'Taper', what: 'Less mileage, short and sharp: arrive fresh.' },
  hold: { label: 'Championships', what: 'Stay sharp and fresh between the big races.' },
};
const keyOf = (c) => `${c.season}:${c.part || 'xc'}`;
export function ensureWk(c) {
  if (!c.wk || typeof c.wk !== 'object') c.wk = {};
  const w = c.wk;
  for (const k of ['log', 'hist']) if (!Array.isArray(w[k])) w[k] = [];
  for (const k of ['gains', 'count', 'target']) if (!w[k] || typeof w[k] !== 'object') w[k] = {};
  if (!(w.est > 0)) w.est = c.ath ? Math.round(shape5k(c.ath)) : 1200;
  if (!['std', 'long', 'short'].includes(w.warm)) w.warm = 'std';
  return w;
}
const champs = (c) => (c.sched || []).filter((e) => e.type === 'meet' && e.meet.champ);
// The race you're peaking for: your pick, or the last championship you can be sure of running
// (and, once you qualify for the next round, that one).
export function targetMeet(c) {
  const w = ensureWk(c);
  const list = champs(c);
  if (!list.length) return null;
  const pick = list.find((e) => e.meet.key === w.target[keyOf(c)]);
  const reach = (e) => !e.meet.needs || c.qual?.[e.meet.needs];
  const curWeek = c.sched[Math.min(c.wi, c.sched.length - 1)]?.week ?? 0;
  if (pick && (reach(pick) || !qualDecided(c, pick))) return pick;
  // the latest championship you're in, or the next one you can still get to
  const open = list.filter((e) => reach(e) || (e.week >= curWeek && !qualDecided(c, e)));
  const sure = list.filter(reach);
  return (sure.length ? sure[sure.length - 1] : open[open.length - 1]) || list[list.length - 1];
}
// whether the meet that qualifies you for this one has been run
function qualDecided(c, e) {
  if (!e.meet.needs) return true;
  const q = c.sched.find((x) => x.type === 'meet' && x.meet.key === e.meet.needs);
  return !q || c.sched.indexOf(q) < c.wi;
}
export function setTarget(c, key) { ensureWk(c).target[keyOf(c)] = key; }
export function phaseAt(c, week, T = targetMeet(c)) {
  if (!T) return 'base';
  const wo = T.week - week;
  return wo >= 6 ? 'base' : wo >= 2 ? 'build' : wo === 1 ? 'sharpen' : wo === 0 ? 'taper' : 'hold';
}
export function seasonPlan(c) {
  const T = targetMeet(c);
  return { target: T, weeks: (c.sched || []).map((e) => ({ week: e.week, phase: phaseAt(c, e.week, T), meet: e.type === 'meet' ? e.meet : null, target: e === T })) };
}

// The coach's plan for this week (high school, the pros and the track), by phase.
const PHASE_PLAN = {
  xc: { base: ['base', 'hills'], build: ['threshold', 'intervals'], sharpen: ['intervals'], taper: ['speed'], hold: ['intervals', 'threshold'] },
  track: { base: ['base', 'threshold'], build: ['track', 'intervals'], sharpen: ['track'], taper: ['track'], hold: ['track', 'threshold'] },
};
const PHASE_MILES = { base: 1, build: 1, sharpen: 0.85, taper: 0.65, hold: 0.8 };
export function baseMiles(c) {
  const M = MILES[c.tier];
  return c.tier === 'hs' ? clamp(25 + 5 * clamp(c.year, 1, 4), M.min, M.max) : M.def;
}
const recent = (a) => { const h = (a.miHist || []).slice(-3); return h.length ? h.reduce((s, x) => s + x, 0) / h.length : 0; };
const ramp = (a, target, M) => clamp(Math.min(target, Math.max(M.min, Math.round((recent(a) * 1.1) / 5) * 5)), M.min, M.max);
export function coachWeek(c) {
  const e = c.sched?.[c.wi]; if (!e) return null;
  const a = c.ath, M = MILES[c.tier];
  const ph = phaseAt(c, e.week);
  const opts = PHASE_PLAN[c.part === 'track' ? 'track' : 'xc'][ph];
  let focus = opts[(e.week + 1) % opts.length];
  let miles = Math.round((baseMiles(c) * PHASE_MILES[ph]) / 5) * 5;
  let why = PHASES[ph].what;
  // nothing left to race this season: start building for the next one
  const more = c.sched.slice(c.wi).some((x) => x.type === 'meet' && (!x.meet.needs || c.qual?.[x.meet.needs] || !qualDecided(c, x)));
  if (!more) { focus = 'base'; miles = baseMiles(c); why = 'No more races for you this season: easy mileage, building for the next one.'; }
  if ((a.stale || 0) >= 0.25 && ph !== 'taper') { focus = 'base'; why = 'You have gone stale on race-pace work: an aerobic week to freshen up.'; }
  if ((a.fatigue ?? 0) > 1.05) { focus = 'recovery'; miles = Math.round((miles * 0.7) / 5) * 5; why = 'You are carrying a lot of fatigue: a recovery week.'; }
  if (focus !== 'recovery') miles = ramp(a, miles, M);
  const raceWeek = e.type === 'meet';
  return { focus, miles: clamp(miles, M.min, M.max), swaps: {}, doubles: miles >= M.ref * 0.95, through: raceWeek && !e.meet.champ && ph === 'base', why, phase: ph };
}
// Keep a plan on the coach's plan (when `auto`). `collegePlan`: the college coach's own plan.
export function applyAuto(c, collegePlan = null) {
  const p = c.plan;
  if (!p || !p.auto) return false;
  const cp = collegePlan ? { ...collegePlan, swaps: {}, doubles: collegePlan.miles >= MILES[c.tier].ref * 0.95, through: false } : coachWeek(c);
  if (!cp) return false;
  p.focus = FOCUS[cp.focus] ? cp.focus : 'base';
  p.miles = cp.miles; p.swaps = {}; p.doubles = cp.doubles; p.through = !!cp.through;
  return true;
}
export function ensurePlan(c, { auto = false } = {}) {
  const p = c.plan || (c.plan = { focus: 'base', miles: MILES[c.tier]?.def ?? 35 });
  if (!p.swaps || typeof p.swaps !== 'object') p.swaps = {};
  for (const k of Object.keys(p.swaps)) if (!SLOT_CHOICES[k]?.includes(p.swaps[k])) delete p.swaps[k];
  if (p.auto == null) p.auto = auto;
  p.doubles = !!p.doubles; p.through = !!p.through;
  return p;
}

// --- this week's decision -----------------------------------------------------------------
// At most one, shown on the hub with a sensible default, so pressing Train never waits on it.
const hard = (s) => !!SESSIONS[s]?.key && !['strides', 'easy'].includes(s);
export const DECISIONS = {
  group: {
    when: (c, wk) => c.tier !== 'pro' && (c.mates || []).length >= 3 && ['vo2', 'fast', 'cruise', 'tempo'].includes(wk.days[1].s),
    p: 0.22,
    text: (c, wk) => `The top group is running Tuesday's ${lc(SESSIONS[wk.days[1].s].label)} together, a couple of seconds a kilometre quicker than your targets. They've asked if you want in.`,
    opts: { join: { label: 'Run with them', sub: 'More out of the session, more fatigue. If you can hang on.' }, own: { label: 'Stick to your paces', sub: 'Your session, your targets.' } },
    def: 'own',
  },
  heavy: {
    when: (c, wk) => (c.ath.fatigue ?? 0) > 0.8 && hard(wk.days[3].s) && !wk.raceWeek,
    p: 0.6,
    text: (c, wk) => `Your legs are heavy coming into the week, and Tuesday's ${lc(SESSIONS[wk.days[1].s].label)} comes first. Thursday's ${lc(SESSIONS[wk.days[3].s].label)} is on the plan too.`,
    opts: { push: { label: 'Do both sessions', sub: 'Full week, more fatigue, and it loads whatever is tight.' }, ease: { label: 'Make Thursday an easy run', sub: 'Lose a session, shed some fatigue.' } },
    def: 'push',
  },
  partner: {
    when: (c, wk) => (c.mates || []).length > 0 && wk.days[6].s === 'long',
    p: 0.12,
    text: (c) => `${fullName(partnerOf(c))} wants to do Sunday's long run together, on the trails.`,
    opts: { trail: { label: 'Trails together', sub: 'Softer ground and company: footing and morale.' }, solo: { label: 'Your usual road loop', sub: 'Steady miles on your own.' } },
    def: 'trail',
  },
  dance: {
    when: (c) => c.tier === 'hs' && c.part !== 'track' && (c.sched?.[c.wi]?.week ?? 0) >= 3,
    p: 0.05,
    text: () => 'Homecoming is Saturday night, the night before the long run.',
    opts: { go: { label: 'Go', sub: 'A late night. You\'ll feel it on Sunday, and you\'ll be glad you went.' }, skip: { label: 'Stay in', sub: 'Early night, fresh long run. You\'ll hear about it.' } },
    def: 'go',
  },
  coach: {
    when: (c) => c.tier === 'hs' && !c.plan.auto && coachWeek(c) && coachWeek(c).focus !== c.plan.focus,
    p: 0.25,
    text: (c) => { const cw = coachWeek(c); return `Coach: "I'd like you on ${PRESET_LABEL(cw.focus)} this week. ${cw.why}"`; },
    opts: { follow: { label: 'Do the coach\'s week', sub: 'Switches you back to the coach\'s plan. Coach likes that.' }, own: { label: 'Stick to your plan', sub: 'Your call. Coach is less pleased.' } },
    def: 'own',
  },
  altitude: {
    when: (c) => c.tier === 'pro' && c.part !== 'track',
    p: 0.07,
    text: () => 'Your training group is going to Flagstaff (2,100 m) for a block at altitude.',
    opts: { go: { label: 'Go to altitude', sub: 'A bigger aerobic stimulus, and a hard first week up there.' }, stay: { label: 'Stay home', sub: 'Your own routine.' } },
    def: 'go',
  },
};
const PRESET_LABEL = (k) => lc(FOCUS[k]?.label || k);
// lower-case a label mid-sentence, but not "5K-pace kilometres"
export const lc = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
function partnerOf(c) {
  const me = shape5k(c.ath);
  return [...c.mates].sort((x, y) => Math.abs(shape5k(x) - me) - Math.abs(shape5k(y) - me))[0];
}
// This week's decision (deterministic for the week), or null.
export function weekDecision(c, wk) {
  const w = ensureWk(c);
  const key = `${keyOf(c)}:${c.wi}`;
  if (w.ev && w.ev.key === key) return w.ev.id ? w.ev : null;
  const rng = new RNG((c.seed || 1) + c.season * 389 + c.wi * 53 + (c.part === 'track' ? 7 : 0));
  let ev = { key, id: null, choice: null };
  if (!(c.ath.injury > 0) && c.ath.body?.mode !== 'rest') {
    const recent = Array.isArray(w.recent) ? w.recent : [];
    for (const [id, D] of Object.entries(DECISIONS)) {
      if (!rng.chance(D.p) || recent.includes(id)) continue;
      try { if (!D.when(c, wk)) continue; } catch { continue; }
      ev = { key, id, choice: null };
      break;
    }
  }
  w.ev = ev;
  // the same question doesn't come up again for a few weeks
  w.recent = [...(Array.isArray(w.recent) ? w.recent : []), ev.id].slice(-3);
  return ev.id ? ev : null;
}
export const decisionChoice = (ev) => (ev ? ev.choice || DECISIONS[ev.id].def : null);
export function choose(c, opt) {
  const ev = ensureWk(c).ev;
  if (!ev?.id || !DECISIONS[ev.id].opts[opt]) return false;
  ev.choice = opt;
  if (ev.id === 'coach' && opt === 'follow') { c.plan.auto = true; applyAuto(c); }
  return true;
}
// The decision's effect on the week's sessions
export function decidedWeek(c, wk) {
  const ev = ensureWk(c).ev;
  if (!ev?.id || ev.key !== `${keyOf(c)}:${c.wi}`) return wk;
  const ch = decisionChoice(ev);
  if (ev.id === 'heavy' && ch === 'ease') return rebuild(wk, 3, 'easy');
  if (ev.id === 'partner' && ch === 'trail') return rebuild(wk, 6, 'trail');
  return wk;
}
function rebuild(wk, i, s) {
  const plan = { ...wk.plan, swaps: { ...(wk.plan?.swaps || {}), [i === 1 ? 'k1' : i === 3 ? 'k2' : 'long']: s } };
  return { ...buildWeek(plan, { raceWeek: wk.raceWeek, through: wk.through }), plan };
}

// --- race-day warm-up ----------------------------------------------------------------------
export const WARMUPS = {
  std: { label: 'Standard', sub: '2 miles easy, drills, four strides.' },
  long: { label: 'Long and sharp', sub: '3 miles, drills, six strides. Best on a cold day.' },
  short: { label: 'Short', sub: 'A mile and a few strides. Keeps you cool on a hot day.' },
};
// fraction of critical speed it's worth, by temperature
export function warmupEffect(k, temp) {
  if (k === 'long') return temp <= 8 ? 0.003 : temp >= 22 ? -0.004 : -0.001;
  if (k === 'short') return temp <= 8 ? -0.004 : temp >= 22 ? 0.002 : -0.002;
  return 0;
}
export function applyWarmup(c, race) {
  const P = race?.runners?.find((r) => r.isPlayer && r.ath.id === 'me');
  const k = ensureWk(c).warm;
  c.raceWarm = null;
  if (!P) return race;
  const temp = race.course?.temp ?? 12;
  const eff = warmupEffect(k, temp);
  c.raceWarm = { k, eff, temp };
  if (eff) P.csPen = (P.csPen || 0) - eff;
  return race;
}

// --- the career week ---------------------------------------------------------------------------
// After the week's training: the key sessions, what they say, the decision's effects, where the
// gains came from, and the mileage history. Adds `report.workouts` and diary lines.
export function careerWeek(c, { week, train, rng, report, mode = 'train' }) {
  const a = c.ath, w = ensureWk(c);
  const e = c.sched[c.wi];
  const ev = w.ev?.key === `${keyOf(c)}:${c.wi}` && w.ev.id ? w.ev : null;
  const ch = decisionChoice(ev);
  const out = [];
  const event = c.part === 'track' ? c.track?.events?.[0] : null;
  const f = freshness(a) + rng.normal(0, 0.006);
  const ran = train && mode !== 'rest';
  if (ran && mode !== 'cross') {
    for (const i of [1, 3, 6]) {
      const d = week.days[i];
      let pace = null;
      if (i === 1 && ev?.id === 'group' && ch === 'join') pace = 'group';
      const r = runWorkout(a, d.s, { est: w.est, f: f + (i === 6 ? 0.004 : i === 3 ? -0.002 : 0), rng, event, miles: d.mi, pace: null });
      if (!r) continue;
      r.day = d.day;
      if (pace === 'group' && r.reps.length) groupRun(c, r, a, f, rng, event);
      // a team-mate in about your shape ran it too
      if (r.reps.length && r.key !== 'hills' && c.mates?.length && i === 1) r.mate = mateLine(c, r, rng, event);
      out.push(r);
    }
  }
  // the decision
  if (ev) applyDecision(c, ev.id, ch, report, out);
  // what the week's main session says (the rep session, if there was one)
  const main = out.find((r) => r.shape && r.reps.length && !r.thr) || out.find((r) => r.shape);
  for (const r of out) if (r !== main) delete r.shape;
  if (main) {
    w.est = main.shape;
    const prev = w.log.find((x) => x.shape);
    main.trend = prev ? prev.shape - main.shape : null;
  }
  const hillPrev = w.log.find((x) => x.key === 'hills');
  for (const r of out) if (r.key === 'hills' && hillPrev) r.trend = hillPrev.avg - r.avg;
  for (const r of out) w.log.unshift({ s: c.season, part: c.part || 'xc', w: e.week, day: r.day, key: r.key, avg: +r.avg.toFixed(2), target: r.target ? +r.target.toFixed(2) : null, reps: r.reps.map((x) => +x.toFixed(1)), feel: r.feel, tone: r.tone, shape: r.shape || null, dist: r.dist ? +r.dist.toFixed(1) : null, mate: r.mate || null });
  w.log = w.log.slice(0, 40);
  // where the gains came from, this season
  const sk = keyOf(c);
  const G = (w.gains[sk] ||= {}), C = (w.count[sk] ||= {});
  for (const [src, g] of Object.entries(train?.src || {})) { const o = (G[src] ||= {}); for (const [k, v] of Object.entries(g)) o[k] = +((o[k] || 0) + v).toFixed(3); }
  if (ran) for (const d of week.days) if (SESSIONS[d.s].parts.length) C[d.s] = (C[d.s] || 0) + 1;
  for (const k of Object.keys(w.gains)) if (k.split(':')[0] < c.season - 1) { delete w.gains[k]; delete w.count[k]; }
  // the mileage you actually ran
  const mi = !train ? 0 : mode === 'cross' ? 0 : mode === 'rest' ? 0 : week.miles;
  w.hist.push({ s: c.season, part: c.part || 'xc', w: e.week, mi, x: mode === 'cross' ? Math.round(week.miles * 0.7) : 0, ph: phaseAt(c, e.week), k: week.k, f: c.plan.focus, sh: +shape5k(a).toFixed(1) });
  if (w.hist.length > 60) w.hist.shift();
  // sharpening and staleness
  const sl = train ? sharpenWeek(a, mode === 'train' ? week : null) : sharpenWeek(a, null);
  if (sl) report.body.push(sl);
  report.workouts = out;
  w.last = { s: c.season, part: c.part || 'xc', w: e.week, n: out.length };
  // a rival's workout, now and then
  if (c.rivals?.length && rng.chance(0.18)) {
    const rv = rng.pick(c.rivals);
    const t = shape5k(rv.ath);
    report.rival = `Word from ${rv.team.name}: ${fullName(rv.ath)} ran 6 × 1 km in about ${fmtTime(t / 5 * 0.995, 0)} this week. That's ${fmtTime(Math.round(t / 5) * 5, 0)} 5K shape.`;
  }
  return out;
}
function groupRun(c, r, a, f, rng, event) {
  // the group runs about 1% quicker than your targets
  const pace = r.target * 0.99;
  const g = runWorkout(a, r.key, { est: ensureWk(c).est, f, rng, event, pace });
  r.reps = g.reps; r.avg = g.avg; r.used = g.used; r.faded = g.faded; r.group = true;
  r.feel = g.faded ? `You hung on to the group for ${r.n - g.faded} reps, then they were gone.` : g.used > 0.75 ? 'You hung on to the group, just.' : 'You sat in the group and it felt good.';
  r.tone = g.faded ? 'bad' : 'good';
}
function mateLine(c, r, rng, event) {
  const m = partnerOf(c); if (!m) return null;
  const mr = runWorkout(m, r.key, { est: ensureWk(c).est, f: freshness(m) + rng.normal(0, 0.006), rng, event, pace: r.target });
  if (!mr) return null;
  const gap = (mr.avg - r.avg) / r.avg;
  const nm = fullName(m);
  return mr.faded && !r.faded ? `${nm} ran with you and dropped off over the last reps.` : r.faded && !mr.faded ? `${nm} ran the same session and held on when you couldn't.` : gap < -0.008 ? `${nm} ran with you and pulled away over the last reps.` : gap > 0.008 ? `${nm} ran with you for the first half.` : `${nm} ran every rep alongside you.`;
}
function applyDecision(c, id, ch, report, out) {
  const a = c.ath;
  const say = (t, k = '') => report.body.push({ t, k });
  if (id === 'group' && ch === 'join') {
    const r = out.find((x) => x.group);
    if (r && r.faded) { a.fatigue += 0.1; a.morale -= 0.04; say('Running with the top group: you got dropped. More fatigue, and a knock to the confidence.', 'bad'); }
    else if (r) { a.fatigue += 0.06; a.morale += 0.03; a.a.end += 0.15; a.a.spd += 0.1; say('Running with the top group: you hung on. Endurance +0.2, Speed +0.1, a bit more fatigue.', 'good'); }
  }
  if (id === 'heavy') {
    if (ch === 'push') { a.fatigue += 0.06; const s = Object.keys(a.body?.load || {}).sort((x, y) => a.body.load[y] - a.body.load[x])[0]; if (s) a.body.load[s] += 0.3; say('You did both sessions on heavy legs. More fatigue, and it loaded whatever was already tight.'); }
    else { a.fatigue = Math.max(0, a.fatigue - 0.06); say('You swapped Thursday for an easy run and freshened up.', 'good'); }
  }
  if (id === 'partner') { if (ch === 'trail') { a.morale += 0.04; say('The trail long run with company flew by.', 'good'); } }
  if (id === 'dance') { if (ch === 'go') { a.morale += 0.06; a.fatigue += 0.05; say('Homecoming was worth it. Sunday\'s long run, less so.', 'good'); } else { a.morale -= 0.02; say('You stayed in. Good long run, quiet Monday at school.'); } }
  if (id === 'coach') { if (ch === 'follow') { a.morale += 0.03; } else { a.morale -= 0.02; say('Coach let it go, but noticed.'); } }
  if (id === 'altitude') { if (ch === 'go') { a.a.end += 0.5; a.fatigue += 0.12; say('Two weeks at altitude in Flagstaff: Endurance +0.5, and a hard first week.', 'good'); } }
  a.morale = clamp(a.morale, 0, 1);
}

// What training did this season: per rating, the total and the sessions it came from.
export const SRC_LABEL = { miles: 'mileage', race: 'races', base: 'aerobic base', ...Object.fromEntries(Object.entries(SESSIONS).map(([k, s]) => [k, s.label.toLowerCase()])) };
for (const [k, f] of Object.entries(FOCUS)) SRC_LABEL[k] ??= f.label.toLowerCase();
export function seasonGains(c, s = c.season, part = c.part || 'xc') {
  const w = ensureWk(c);
  const G = w.gains[`${s}:${part}`] || {}, C = w.count[`${s}:${part}`] || {};
  const by = {};
  for (const [src, g] of Object.entries(G)) for (const [k, v] of Object.entries(g)) { const o = (by[k] ||= { total: 0, src: [] }); o.total += v; o.src.push({ src, v, n: C[src] || 0 }); }
  for (const o of Object.values(by)) o.src.sort((x, y) => y.v - x.v);
  return by;
}

// After the race you peaked for: did the peak land? Compares race-day form with your other
// races this season, and says what to change if it didn't.
export function peakLine(c, meet) {
  const T = targetMeet(c);
  const me = (c.history || []).filter((h) => h.s === c.season && h.form != null);
  const here = me.find((h) => h.key === meet.key);
  if (!T || T.meet.key !== meet.key || !here || me.length < 2) return null;
  const others = me.filter((h) => h !== here);
  const best = others.reduce((b, h) => (h.form > b.form ? h : b), others[0]);
  const a = c.ath;
  if (here.form >= best.form - 0.001) return { t: `You peaked right: your best race-day form of the season (${here.form >= 0 ? '+' : ''}${(here.form * 100).toFixed(1)}%) came on the day it mattered.`, k: 'good' };
  const why = (a.stale || 0) >= 0.25 ? 'Too many race-pace weeks in a row left your legs flat.'
    : (c.raceForm?.fat ?? a.fatigue) > 0.75 ? 'You carried too much fatigue in: cut the mileage more in the last two weeks.'
      : (a.sharp || 0) < 0.3 ? 'You came in fresh but not sharp: keep some race-pace work in the last fortnight.'
        : 'The day just didn\'t fall your way.';
  return { t: `Not quite your peak: you were in better form at ${best.meet} (${(best.form * 100).toFixed(1)}% against ${(here.form * 100).toFixed(1)}% today). ${why}`, k: 'bad' };
}
