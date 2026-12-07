// Coaching the team (manager mode): training groups, the coach's plan, team workouts,
// personalities and buy-in, sore runners, team talks and a development project.
//
// Two groups train on their own weeks: the varsity (the racing seven) and everyone else (JV).
// Each runner's load (easy, normal, push) scales their miles, as before. Runners have a
// personality and a buy-in: bought-in runners get more out of training (up to +15%), and
// lose it when the plan doesn't suit them or they're left out.

import { RNG, clamp, hashStr, fmtTime } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { FOCUS, MILES, freshness, trainWeek } from './training.js';
import * as W from './workouts.js';

export const PERS = {
  leader: { label: 'Team leader', sub: 'Buys in, and the others follow. Lifts the team\'s buy-in while in the seven.', base: 0.8, many: 'team leaders' },
  racer: { label: 'Racer', sub: 'Lives for meets. Loses buy-in when left out of the seven. Fired up by a big talk.', base: 0.6, many: 'racers' },
  grinder: { label: 'Grinder', sub: 'Loves big weeks. Loses buy-in when the mileage drops.', base: 0.65, many: 'grinders' },
  worrier: { label: 'Worrier', sub: 'Tightens up at big meets. A calm talk helps, a fiery one doesn\'t.', base: 0.6, many: 'worriers' },
  free: { label: 'Freelancer', sub: 'Runs easy days too fast unless bought in (over half), which adds fatigue. A place in the seven or your attention wins them over.', base: 0.45, many: 'freelancers' },
  steady: { label: 'Steady', sub: 'Does the work, no drama.', base: 0.6, many: 'steady runners' },
};
const PERS_POOL = ['steady', 'steady', 'racer', 'grinder', 'worrier', 'free', 'leader', 'racer', 'steady', 'grinder'];

// Team talks before a championship: what each runner gets on the day (a fraction of speed)
export const TALKS = {
  calm: { label: 'Calm and clear', sub: '"Run your own race. Trust the work." Worriers settle; racers shrug.', fx: (a) => (a.pers === 'worrier' ? 0.006 : a.pers === 'racer' ? 0 : 0.002) },
  fired: { label: 'Fired up', sub: '"This is our day." Racers and leaders fly; worriers tighten up.', fx: (a) => (a.pers === 'racer' ? 0.008 : a.pers === 'leader' ? 0.004 : a.pers === 'worrier' ? -0.008 : a.pers === 'free' ? 0.003 : 0.002) },
  fun: { label: 'No pressure', sub: '"Go and enjoy it." Freshmen and worriers relax; racers want more.', fx: (a) => (a.pers === 'worrier' ? 0.004 : a.yr === 1 ? 0.004 : a.pers === 'racer' ? -0.003 : 0.001) },
};

export const buyMul = (a) => 0.85 + 0.3 * clamp(a.buy ?? 0.6, 0, 1);
const PROJECT_MUL = 1.3;

export function ensureRunner(a) {
  if (!PERS[a.pers]) a.pers = PERS_POOL[hashStr(String(a.id || a.first + a.last)) % PERS_POOL.length];
  if (!(a.buy >= 0)) a.buy = PERS[a.pers].base;
  if (a.sore && typeof a.sore !== 'string') a.sore = null;
  if (!(a.est > 0)) a.est = Math.round(W.shape5k(a));
  return a;
}
// Old saves: one team plan becomes the varsity's, and the JV starts on the same.
export function ensureCoaching(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.roster)) return d;
  if (!d.plan || !FOCUS[d.plan.focus]) d.plan = { focus: 'base', miles: MILES[d.tier]?.def ?? 35 };
  for (const p of [d.plan, d.jv || (d.jv = { focus: d.plan.focus, miles: Math.round((d.plan.miles * 0.85) / 5) * 5 })]) {
    if (!FOCUS[p.focus]) p.focus = 'base';
    if (!p.swaps || typeof p.swaps !== 'object') p.swaps = {};
    p.doubles = !!p.doubles; p.through = !!p.through;
  }
  if (d.auto == null) d.auto = false;
  if (d.project && !d.roster.some((a) => a.id === d.project)) d.project = null;
  if (!d.tw || typeof d.tw !== 'object') d.tw = null;
  for (const a of d.roster) ensureRunner(a);
  return d;
}
export const groupOf = (d, a) => (d.lineup.includes(a.id) ? 'v' : 'jv');
export const planOf = (d, g) => (g === 'v' ? d.plan : d.jv);

// The coach's plan for each group, by phase towards the championship you're peaking for.
const PHASE_PLAN = { base: ['base', 'hills'], build: ['threshold', 'intervals'], sharpen: ['intervals'], taper: ['speed'], hold: ['intervals', 'threshold'] };
const PHASE_MILES = { base: 1, build: 1, sharpen: 0.85, taper: 0.65, hold: 0.8 };
export function teamPhase(d) { const e = d.sched?.[d.wi]; return e ? W.phaseAt(d, e.week) : 'base'; }
export function teamCoach(d, g) {
  const e = d.sched?.[d.wi]; if (!e) return null;
  const M = MILES[d.tier], ph = teamPhase(d);
  const opts = PHASE_PLAN[ph];
  let focus = g === 'jv' && ph !== 'base' ? (e.week % 2 ? 'base' : 'threshold') : opts[(e.week + 1) % opts.length];
  const miles = Math.round((M.def * (g === 'jv' ? 0.85 : PHASE_MILES[ph])) / 5) * 5;
  const group = d.roster.filter((a) => groupOf(d, a) === g && !a.injury);
  const tired = group.length ? group.reduce((s, a) => s + a.fatigue, 0) / group.length : 0;
  if (tired > 1.1) focus = 'recovery';
  return { focus, miles: clamp(focus === 'recovery' ? Math.round((miles * 0.7) / 5) * 5 : miles, M.min, M.max), swaps: {}, doubles: miles >= M.ref * 0.95, through: e.type === 'meet' && !e.meet.champ && ph === 'base' && g === 'v' };
}
export function applyTeamAuto(d) {
  if (!d.auto) return false;
  for (const g of ['v', 'jv']) { const cp = teamCoach(d, g); if (cp) Object.assign(planOf(d, g), cp); }
  return true;
}

// --- the week ---------------------------------------------------------------------------
// Train one runner. `raceWeek`: the varsity races on Saturday. Returns the trainWeek result.
export function runnerWeek(d, a, { rng, raceWeek, rep }) {
  ensureRunner(a);
  const g = groupOf(d, a), plan = planOf(d, g);
  const races = raceWeek && g === 'v';
  const wk = W.buildWeek(plan, { raceWeek: races, through: plan.through && races });
  const loadK = { easy: 0.75, normal: 1, push: 1.15 }[a.load || 'normal'] ?? 1;
  const miles = Math.round(wk.miles * loadK);
  // a sore runner kept on full training is likelier to get hurt; easing off settles it
  let riskMul = 1;
  if (a.sore) {
    if (a.load === 'easy') { rep.settled.push(a); a.sore = null; }
    else riskMul = 2.5;
  }
  const devMul = buyMul(a) * (d.project === a.id ? PROJECT_MUL : 1);
  const was = a.injury;
  const r = trainWeek(a, { focus: plan.focus, miles, tier: d.tier, rng, week: wk, devMul, riskMul });
  if (r.injured) a.sore = null;
  if (!was) W.sharpenWeek(a, wk);
  // the freelancer runs easy days too fast unless bought in
  if (a.pers === 'free' && a.buy < 0.5 && !a.injury) { a.fatigue = clamp(a.fatigue + 0.06, 0, 1.6); if (rng.chance(0.3)) rep.freelance.push(a); }
  // a warning before an injury: it's sore
  if (!a.injury && !a.sore && r.risk > 0.03 && rng.chance(clamp(r.risk * 7, 0, 0.6))) { a.sore = rng.pick(['shin', 'Achilles', 'calf', 'hamstring', 'foot', 'hip']); rep.sore.push(a); }
  buyWeek(d, a, { plan, raceWeek, g });
  return { r, wk, g };
}

function buyWeek(d, a, { plan, raceWeek, g }) {
  const P = PERS[a.pers], M = MILES[d.tier];
  let b = a.buy + (P.base - a.buy) * 0.08;
  if (a.pers === 'grinder') b += plan.miles >= M.def ? 0.02 : plan.miles < M.def * 0.85 ? -0.03 : 0;
  if (a.pers === 'racer' && raceWeek && !a.injury) b += g === 'v' ? 0.03 : -0.05;
  if (g === 'v' && !a.injury) b += 0.01; // being picked matters to everyone
  if (a.load === 'push' && a.fatigue > 1.0) b -= 0.03;
  if (d.project === a.id) b += 0.03;
  if (g === 'v' && d.roster.some((x) => x.pers === 'leader' && d.lineup.includes(x.id) && !x.injury && x !== a)) b += 0.004;
  a.buy = +clamp(b, 0.05, 1).toFixed(3);
  a.morale = clamp((a.morale ?? 0.6) + (a.buy - 0.5) * 0.02, 0.1, 1);
}

// Each group's Tuesday session, run by everyone in it: the team's workout sheet.
export function teamWorkouts(d, rng, weeks) {
  const out = { s: d.season, w: d.sched[d.wi]?.week ?? 0, groups: {} };
  for (const g of ['v', 'jv']) {
    const wk = weeks[g]; if (!wk) continue;
    const key = wk.days[1].s;
    if (!W.SESSIONS[key].key || ['strides', 'easy'].includes(key)) continue;
    const rows = [];
    for (const a of d.roster) {
      if (groupOf(d, a) !== g || a.injury) continue;
      const r = W.runWorkout(a, key, { est: a.est, f: freshness(a) + rng.normal(0, 0.006), rng, miles: wk.days[6].mi });
      if (!r) continue;
      if (r.shape) { r.trend = a.est - r.shape; a.est = r.shape; }
      const fs = r.faded ? 'Faded' : r.tone === 'good' ? 'Easy' : r.tone === 'bad' ? 'Struggled' : r.used > 0.75 ? 'Hard' : 'Solid';
      rows.push({ id: a.id, avg: +r.avg.toFixed(2), target: r.target ? +r.target.toFixed(2) : null, feel: r.feel, fs, tone: r.tone, faded: r.faded || 0, shape: r.shape || null, trend: r.trend ?? null });
    }
    if (rows.length) out.groups[g] = { key, line: W.sessionDetail(key), target: rows[0].target, rows: rows.sort((x, y) => x.avg - y.avg) };
  }
  d.tw = out;
  return out;
}
// "Flying: …", "Struggling: …" from the workout sheet
export function workoutNotes(d, name) {
  const L = [];
  const v = d.tw?.groups?.v; if (!v) return L;
  const best = v.rows.filter((r) => r.tone === 'good' || (r.trend ?? 0) >= 10);
  const bad = v.rows.filter((r) => r.faded);
  if (best.length) L.push({ t: `Tuesday's ${W.lc(W.SESSIONS[v.key].label)}: ${best.slice(0, 3).map((r) => name(r.id)).join(', ')} ${best.length > 1 ? 'were' : 'was'} flying.`, k: 'good' });
  if (bad.length) L.push({ t: `${bad.slice(0, 3).map((r) => name(r.id)).join(', ')} couldn't hold the pace on Tuesday. Tired legs.`, k: 'bad' });
  return L;
}

// Walk-ons: a quarter of them are late bloomers with more room to grow than anyone thinks.
export function walkOn(a, rng) {
  a.walk = true;
  if (rng.chance(0.25)) a.pot = clamp(a.pot + 8, 40, 99);
  ensureRunner(a);
  a.buy = Math.max(a.buy, 0.7); // happy to be here
  return a;
}

// Team talk effect for a runner on the day (fraction of speed), and the talk for this meet
export const talkFor = (d) => (d.talk && d.talk.key === `${d.season}:${d.wi}` ? d.talk.k : null);
export function setTalk(d, k) { d.talk = TALKS[k] ? { key: `${d.season}:${d.wi}`, k } : null; }
export const talkFx = (d, a) => { const k = talkFor(d); return k ? TALKS[k].fx(a) : 0; };

export const shapeText = (a) => fmtTime(Math.round(a.est || W.shape5k(a)), 0);
export { fullName };
export const rngFor = (d) => new RNG(d.seed + d.season * 977 + d.wi * 29 + 5);
