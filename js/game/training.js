// Weekly training: a fitness/fatigue model (in the spirit of Banister's impulse-response),
// attribute growth that slows as you approach your ceiling, and injury risk that
// rises with accumulated fatigue and sudden jumps in mileage.

import { clamp, RNG } from '../util.js';

export const FOCUS = {
  base: { label: 'Aerobic base', sub: 'Long, steady miles', k: 1.0, gain: { end: 0.34, con: 0.05 } },
  threshold: { label: 'Threshold', sub: 'Tempos and cruise intervals', k: 1.15, gain: { end: 0.3, con: 0.12, iq: 0.04 } },
  intervals: { label: 'VO2 intervals', sub: '1000s at 5K pace', k: 1.25, gain: { end: 0.2, spd: 0.26 } },
  hills: { label: 'Hill repeats', sub: 'Strength on the climbs', k: 1.2, gain: { hil: 0.42, spd: 0.08 } },
  speed: { label: 'Speed & strides', sub: 'Kick, turnover, form', k: 0.95, gain: { kck: 0.38, spd: 0.18 } },
  terrain: { label: 'Trails & grass', sub: 'Footing in the rough', k: 1.05, gain: { mud: 0.42, hil: 0.1 } },
  track: { label: 'Track sessions', sub: 'Race-pace reps, 200s, strides', k: 1.15, gain: { spd: 0.22, kck: 0.2, end: 0.12, iq: 0.04 } },
  recovery: { label: 'Recovery week', sub: 'Shed fatigue, stay sharp', k: 0.5, gain: {} },
};

export const MILES = { hs: { min: 10, max: 75, ref: 40, def: 35 }, college: { min: 30, max: 110, ref: 70, def: 65 }, pro: { min: 60, max: 135, ref: 100, def: 95 } };

export function ensureTrainingState(a, tier) {
  if (a.fitness == null) a.fitness = 0.5;
  if (a.fatigue == null) a.fatigue = 0.2;
  if (a.injury == null) a.injury = 0;
  if (!a.miHist) a.miHist = [MILES[tier].def, MILES[tier].def, MILES[tier].def];
  if (a.morale == null) a.morale = 0.6;
}

// riskMul scales the result: a college coach's approach and the sports-medicine staff change it
export function injuryRisk(a, miles, focus, tier, riskMul = 1) {
  const avg = a.miHist.slice(-3).reduce((s, x) => s + x, 0) / Math.min(3, a.miHist.length || 1);
  const ramp = miles / Math.max(5, avg);
  const loadN = (miles / MILES[tier].ref) * FOCUS[focus].k;
  const fat = clamp(a.fatigue * 0.55 + loadN * 0.42, 0, 1.6);
  const dur = (a.a.con - 50) * 0.0004;
  return clamp((0.006 + 0.09 * Math.max(0, fat - 0.82) + 0.1 * Math.max(0, ramp - 1.12) - dur) * riskMul, 0.002, 0.5);
}

// Apply one week. Returns a list of {k, d} attribute gains and an injury if one happened.
// `bias` multiplies the gain in single ratings (a coach's philosophy), `riskMul` the injury risk.
// `mode` (the career runner's niggle choice): 'run' as normal, 'cross' (pool and bike: about 70%
// of the aerobic gains, little of the rest) or 'rest' (no running). A runner with a `body`
// (the career player) gets injuries from the niggle model below, not from the weekly roll.
// `week` (from workouts.js): a week built from real sessions. Its `k` replaces the focus's
// intensity and its `parts` ({ src, focus, w }) the focus's gains; `out.src` says which session
// each gain came from.
export function trainWeek(a, { focus, miles, tier, rng, raceWeek = false, devMul = 1, bias = null, riskMul = 1, mode = 'run', week = null }) {
  ensureTrainingState(a, tier);
  const out = { gains: {}, src: {}, injured: 0, risk: 0 };
  if (a.injury > 0 && !a.body) {
    a.injury--;
    a.fitness = clamp(a.fitness - 0.06, 0, 1.3);
    a.fatigue = clamp(a.fatigue * 0.5, 0, 1.5);
    a.miHist.push(Math.round(miles * 0.2));
    return out;
  }
  // a week or two off for a niggle doesn't reset what your legs are used to: the mileage history waits
  if (mode === 'rest') {
    a.fitness = clamp(a.fitness - REST_FIT, 0, 1.3);
    a.fatigue = clamp(a.fatigue * 0.5, 0, 1.5);
    return out;
  }
  if (raceWeek) miles = Math.round(miles * 0.8);
  const F = FOCUS[focus] || FOCUS.base;
  const ref = MILES[tier].ref;
  const cross = mode === 'cross';
  const loadN = (miles / ref) * (week?.k ?? F.k) * (cross ? CROSS_KEEP : 1);
  out.risk = a.body ? 0 : injuryRisk(a, miles, focus, tier, riskMul);
  a.fatigue = clamp(a.fatigue * 0.55 + loadN * 0.42, 0, 1.6);
  // cross-training: the same aerobic stimulus, about 70% as effective at building fitness
  const dFit = (Math.min(1.25, (cross ? loadN / CROSS_KEEP : loadN) * 0.9) - a.fitness) * 0.22;
  a.fitness = clamp(a.fitness + (cross && dFit > 0 ? dFit * CROSS_KEEP : dFit), 0, 1.3);
  // development: faster when young and far from ceiling; mileage feeds the engine every week
  const ageK = a.age <= 17 ? 1.25 : a.age <= 21 ? 1.0 : a.age <= 27 ? 0.7 : a.age <= 31 ? 0.35 : 0.1;
  const room = (k) => clamp((a.pot + (k === 'end' ? 0 : 4) - a.a[k]) / 30, 0, 1);
  const add = (k, d, src) => {
    if (d <= 0) return;
    const g = d * ageK * room(k) * devMul * (bias?.[k] ?? 1) * (0.8 + rng.next() * 0.4);
    a.a[k] = clamp(a.a[k] + g, 1, 99);
    out.gains[k] = (out.gains[k] || 0) + g;
    const o = (out.src[src] ||= {}); o[k] = (o[k] || 0) + g;
  };
  // cross-training keeps most of the engine, little of the speed, hill or footing work
  add('end', 0.14 * Math.min(1.4, miles / ref) * (cross ? CROSS_KEEP : 1), 'miles');
  for (const p of week?.parts ?? [{ src: focus, focus, w: 1 }]) {
    for (const [k, d] of Object.entries((FOCUS[p.focus] || FOCUS.base).gain)) add(k, d * p.w * Math.min(1.3, loadN + 0.2) * (cross ? (k === 'end' ? 1 : 0.3) : 1), p.src);
  }
  if (!a.body && rng.chance(out.risk)) {
    out.injured = rng.int(1, 4);
    a.injury = out.injured;
  }
  if (!cross) a.miHist.push(miles);
  if (a.miHist.length > 8) a.miHist.shift();
  return out;
}

// race-day modifier from freshness and morale: roughly −4% … +3%. `sharp` (race-pace work in
// the last few weeks) adds a little, and `stale` (too many weeks of it in a row) takes some away:
// see workouts.js. Runners who never get them (the manager's, team-mates) are unaffected.
export function freshness(a) {
  return clamp((a.fitness * 0.9 - a.fatigue * 0.7) * 0.045 + ((a.morale ?? 0.6) - 0.6) * 0.02 + (a.sharp || 0) * 0.004 - (a.stale || 0) * 0.006, -0.045, 0.03);
}

// Natural year-on-year development (maturity), applied in the off-season.
export function offseasonGrowth(a, rng) {
  const age = a.age;
  const mat = age <= 15 ? 3.2 : age <= 17 ? 2.4 : age <= 19 ? 1.7 : age <= 22 ? 1.0 : age <= 27 ? 0.3 : age <= 30 ? -0.2 : -1.1;
  for (const k of Object.keys(a.a)) {
    const w = k === 'end' ? 1 : k === 'iq' ? 0.8 : 0.6;
    const d = mat * w * (0.6 + rng.next() * 0.8) * (a.a[k] < a.pot ? 1 : 0.3);
    a.a[k] = clamp(a.a[k] + d, 1, 99);
  }
  if (age >= 28) a.pot = Math.max(a.pot - 1, 40);
  a.age++;
  a.fatigue = 0.15; a.fitness = clamp(a.fitness * 0.7, 0.3, 1);
}

export function roundAttrs(a) { const o = {}; for (const [k, v] of Object.entries(a.a)) o[k] = Math.round(v); return o; }

// How race day will feel, from freshness(): a word for the number.
export function formLabel(f) {
  if (f >= 0.018) return { label: 'Peaking', tone: 'good' };
  if (f >= 0.008) return { label: 'Sharp', tone: 'good' };
  if (f >= -0.004) return { label: 'Ready', tone: '' };
  if (f >= -0.016) return { label: 'Heavy legs', tone: 'bad' };
  return { label: 'Flat', tone: 'bad' };
}

// --- the body: niggles that build up, and the injuries they turn into ------------------------
// The career runner carries a load on six sites, 0 to 5. Mileage jumps, volume, training tired,
// fast sessions, hills, spikes and racing (downhills, hard ground, back-to-back weeks, falls) add
// to it; every week takes some away. At 2 a site is sore, at 3 it flares and you choose what to
// do about it. A site that is still at 3 or more a week later can turn into a real injury, and
// one at 5 does. Team-mates, rivals and the manager's runners keep the simple weekly roll above.
export const NIGGLE_MAX = 5;
export const CROSS_KEEP = 0.7; // cross-training keeps about 70% of the aerobic work
export const REST_FIT = 0.05; // a rest week costs about this much fitness

export const SITES = {
  achilles: { name: 'Achilles', part: 'Achilles tendon' },
  shin: { name: 'shin', part: 'shin bone' },
  knee: { name: 'knee', part: 'outside of the knee (ITB)' },
  hamstring: { name: 'hamstring', part: 'hamstring' },
  foot: { name: 'foot', part: 'arch and heel (plantar fascia)' },
  hip: { name: 'hip', part: 'hip flexor' },
};
// Real injuries and their usual time out, in weeks. `from`: the niggle that turns into it.
export const INJURIES = {
  shin: { label: 'Shin splints', site: 'shin', min: 1, max: 3, about: 'Pain along the inside of the shin bone: more pounding than it was ready for.' },
  achilles: { label: 'Achilles tendinopathy', site: 'achilles', min: 2, max: 6, about: 'An overloaded Achilles tendon. Slow to settle and quick to flare again.' },
  plantar: { label: 'Plantar fasciitis', site: 'foot', min: 2, max: 6, about: 'Heel and arch pain, worst on the first steps of the morning.' },
  itb: { label: 'ITB syndrome', site: 'knee', min: 1, max: 4, about: 'Pain on the outside of the knee from the iliotibial band. Downhills make it worse.' },
  hamstring: { label: 'Hamstring strain', site: 'hamstring', min: 1, max: 3, about: 'A pulled hamstring, usually from fast running on tired legs.' },
  hip: { label: 'Hip flexor strain', site: 'hip', min: 1, max: 3, about: 'A strained hip flexor, from hills, strides and long weeks.' },
  stress: { label: 'Stress fracture', site: null, min: 6, max: 10, about: 'A crack in the bone: load piled up faster than the bone could rebuild. Rare, and long.' },
  ankle: { label: 'Ankle sprain', site: 'ankle', min: 1, max: 3, about: 'A rolled ankle from a fall.' },
  knock: { label: 'Injury', site: null, min: 1, max: 4, about: 'An injury picked up before the body tracker.' },
};
const SITE_INJURY = { shin: 'shin', achilles: 'achilles', foot: 'plantar', knee: 'itb', hamstring: 'hamstring', hip: 'hip' };
export const injuryFor = (site) => SITE_INJURY[site];

// what put the load on: shown as the reason a site is sore
export const CAUSES = {
  ramp: 'jumping your mileage', volume: 'high mileage', tired: 'training tired',
  threshold: 'tempo running', intervals: 'fast intervals', hills: 'hill repeats', speed: 'sprints and strides', terrain: 'rough trails', track: 'track sessions in spikes',
  race: 'racing', downhill: 'racing downhill', hard: 'racing on hard ground', spikes: 'racing in spikes', b2b: 'back-to-back races', fall: 'a fall', early: 'coming back too early',
};

// When injured: the rehab plan. `heal`: weeks of healing per week; `fit`: fitness change a week.
export const REHAB = {
  rest: { label: 'Rest', doing: 'rest', heal: 1, fit: -0.06, unload: 1.2 },
  cross: { label: 'Cross-train', doing: 'cross-training', heal: 0.7, fit: -0.015, unload: 0.8 },
  physio: { label: 'See the physio', doing: 'physio rehab', heal: 1.5, fit: -0.045, unload: 1.5 },
};

// per unit of each load source: how much lands on each site
const VOL = { shin: 0.9, foot: 0.8, achilles: 0.6, knee: 0.7, hip: 0.6, hamstring: 0.3 };
const RAMP = { shin: 1.0, foot: 0.7, achilles: 0.6, knee: 0.6, hip: 0.4, hamstring: 0.2 };
const TIRED = { hamstring: 1.0, achilles: 0.7, shin: 0.6, knee: 0.5, hip: 0.6, foot: 0.5 };
const FOCUS_SITES = {
  threshold: { achilles: 0.1, shin: 0.1, knee: 0.1 },
  intervals: { hamstring: 0.35, achilles: 0.3, shin: 0.15 },
  hills: { achilles: 0.45, knee: 0.35, hip: 0.2, hamstring: 0.1 },
  speed: { hamstring: 0.45, achilles: 0.25, hip: 0.15 },
  terrain: { knee: 0.1, hip: 0.1 },
  track: { achilles: 0.45, hamstring: 0.35, shin: 0.25, foot: 0.2 },
};
const RACE_XC = { shin: 0.35, achilles: 0.3, hamstring: 0.25, knee: 0.2, foot: 0.2, hip: 0.15 };
const RACE_DOWN = { knee: 0.5, hip: 0.25, shin: 0.2 };
const RACE_HARD = { shin: 0.45, foot: 0.35, achilles: 0.1 };
const FALL = { hip: 0.4, knee: 0.3 };

export const niggleLevel = (load) => clamp(Math.floor(load + 1e-9), 0, NIGGLE_MAX);
export const NIGGLE_WORD = ['fine', 'a little tight', 'sore', 'sore', 'painful', 'very painful'];

export function ensureBody(a) {
  if (!a.body || typeof a.body !== 'object') a.body = {};
  const b = a.body;
  if (!b.load || typeof b.load !== 'object') b.load = {};
  for (const s of Object.keys(SITES)) if (!(b.load[s] >= 0)) b.load[s] = 0;
  for (const k of ['side', 'cause', 'asked']) if (!b[k] || typeof b[k] !== 'object') b[k] = {};
  if (!['train', 'cross', 'rest'].includes(b.mode)) b.mode = 'train';
  if (b.modeSite && !SITES[b.modeSite]) b.modeSite = null;
  if (b.flare && !SITES[b.flare.site]) b.flare = null;
  if (!Array.isArray(b.hist)) b.hist = [];
  if (b.inj === undefined) b.inj = null;
  if (b.inj && (typeof b.inj !== 'object' || !INJURIES[b.inj.type])) b.inj = b.inj && typeof b.inj === 'object' ? { ...b.inj, type: 'knock' } : null;
  if (b.inj) { if (!REHAB[b.inj.plan]) b.inj.plan = 'rest'; if (!(b.inj.left >= 0)) b.inj.left = a.injury || 0; if (!(b.inj.total > 0)) b.inj.total = Math.max(1, b.inj.left); b.inj.done ||= 0; }
  // older saves: the injury was only a number of weeks
  if ((a.injury || 0) > 0 && !b.inj) b.inj = { type: 'knock', site: null, side: null, left: a.injury, total: a.injury, done: 0, plan: 'rest', s: null };
  return b;
}

// "left shin", "right Achilles"
export function siteName(a, site) {
  if (site === 'ankle') return `${a.body?.ankleSide || 'left'} ankle`;
  if (!SITES[site]) return 'leg';
  const b = a.body || {};
  return `${b.side?.[site] || 'left'} ${SITES[site].name}`;
}
// the sources that put most of the load on a site, most first
export function topCauses(a, site, n = 2) {
  const c = a.body?.cause?.[site] || {};
  return Object.entries(c).filter(([, v]) => v >= 0.08).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k]) => k);
}
export function worstNiggle(a) {
  const b = a.body; if (!b) return null;
  let best = null;
  for (const s of Object.keys(SITES)) if (!best || b.load[s] > b.load[best]) best = s;
  return best && b.load[best] > 0 ? { site: best, load: b.load[best], level: niggleLevel(b.load[best]) } : null;
}

// This week's training load on each site: { site: { cause: amount } }. Judged before the week
// (on the mileage history and fatigue you bring into it). With a `week` of sessions, each hard
// session puts its share (`w`) of its focus's load on the sites; `vol` scales the mileage load
// (doubles spread it over more, shorter runs).
export function bodyInputs(a, { miles, focus, tier, raceWeek = false, week = null }) {
  if (raceWeek) miles = Math.round(miles * 0.8);
  const F = FOCUS[focus] || FOCUS.base;
  const loadN = (miles / MILES[tier].ref) * (week?.k ?? F.k);
  const h = (a.miHist || []).slice(-3);
  const avg = h.length ? h.reduce((s, x) => s + x, 0) / h.length : miles;
  const ramp = miles / Math.max(5, avg);
  const out = {};
  const add = (map, k, cause) => { if (!(k > 0)) return; for (const [s, w] of Object.entries(map)) { const o = (out[s] ||= {}); o[cause] = (o[cause] || 0) + w * k; } };
  const vol = week?.vol ?? 1;
  add(VOL, Math.max(0, loadN - 0.8) * 1.1 * vol, 'volume');
  add(RAMP, clamp(ramp - 1.15, 0, 0.5) * 3 * vol, 'ramp');
  add(TIRED, Math.max(0, (a.fatigue ?? 0.2) - 1.0) * 1.6, 'tired');
  if (week) { for (const p of week.parts) if (FOCUS_SITES[p.focus]) add(FOCUS_SITES[p.focus], Math.min(1.3, loadN + 0.2) * p.w, p.focus); }
  else if (FOCUS_SITES[focus]) add(FOCUS_SITES[focus], Math.min(1.3, loadN + 0.2), focus);
  return out;
}

// One race's load. `downhill` and `hard` (0 to about 2) come from the course; `b2b` when you
// raced the week before or earlier at the same meet.
export function raceInputs({ track = false, event = 0, downhill = 0, hard = 0, falls = 0, b2b = false }) {
  const out = {};
  const add = (map, k, cause) => { if (!(k > 0)) return; for (const [s, w] of Object.entries(map)) { const o = (out[s] ||= {}); o[cause] = (o[cause] || 0) + w * k; } };
  if (track) add({ achilles: 0.45, hamstring: event <= 1600 ? 0.5 : 0.35, shin: event >= 10000 ? 0.4 : 0.2, foot: 0.2 }, 1, 'spikes');
  else { add(RACE_XC, 1, 'race'); add(RACE_DOWN, downhill, 'downhill'); add(RACE_HARD, hard, 'hard'); }
  if (b2b) for (const o of Object.values(out)) o.b2b = Object.values(o).reduce((s, x) => s + x, 0) * 0.4;
  add(FALL, falls, 'fall');
  return out;
}

// A sturdier runner (consistency) carries load better.
export const durability = (a) => clamp(1 - ((a.a?.con ?? 50) - 50) * 0.008, 0.7, 1.25);

// Add load. `mul` scales everything, `siteMul` single sites, `skip` (0..1) what reaches a site.
export function applyLoad(a, inputs, { mul = 1, siteMul = {}, skip = {}, rng = null } = {}) {
  const b = ensureBody(a);
  for (const [s, causes] of Object.entries(inputs)) {
    if (!SITES[s]) continue;
    const k = mul * (siteMul[s] ?? 1) * (skip[s] ?? 1);
    if (k <= 0) continue;
    for (const [cz, v] of Object.entries(causes)) {
      const d = v * k;
      if (!(d > 0)) continue;
      if (b.load[s] < 0.5 && b.load[s] + d >= 0.5 && !b.side[s]) b.side[s] = rng ? (rng.chance(0.5) ? 'left' : 'right') : 'left';
      b.load[s] = Math.min(NIGGLE_MAX + 1, b.load[s] + d);
      const c = (b.cause[s] ||= {}); c[cz] = (c[cz] || 0) + d;
    }
  }
}

// How much a week takes away from every site: more in an easy or recovery week, more again
// under a patient coach. `extra` adds to single sites (rest, cross-training).
export function weeklyRecovery(a, { focus, miles, tier, week = null }) {
  const loadN = ((miles / MILES[tier].ref) * (week?.k ?? (FOCUS[focus] || FOCUS.base).k));
  return 0.38 + ((week?.focus ?? focus) === 'recovery' ? 0.5 : 0) + Math.max(0, 0.9 - loadN) * 0.5 + ((a.fatigue ?? 0.2) < 0.5 ? 0.15 : 0);
}
export function recoverBody(a, amount, extra = {}) {
  const b = ensureBody(a);
  for (const s of Object.keys(SITES)) {
    b.load[s] = Math.max(0, b.load[s] - amount - (extra[s] || 0) - (extra.all || 0));
    const c = b.cause[s];
    if (c) { for (const k of Object.keys(c)) { c[k] *= b.load[s] > 0 ? 0.75 : 0; if (c[k] < 0.03) delete c[k]; } }
    if (b.load[s] < 0.5) delete b.side[s];
  }
}

// Weekly chance each site turns into an injury. Only sites that were already flaring (3 or more)
// when the week began count, so you always get a warning first; one still flaring at 5 goes for sure.
// `mode`: what you are doing about it; `fragile`: a site you came back on too early.
export function injuryChances(a, { start = {}, mode = 'train', modeSite = null, fragile = null } = {}) {
  const b = ensureBody(a), out = {};
  if (mode === 'rest') return out;
  for (const s of Object.keys(SITES)) {
    const L = b.load[s], was = start[s] ?? L;
    const thr = fragile?.site === s ? 2 : 3;
    let p = 0;
    if (L >= thr && was >= thr) p = L >= NIGGLE_MAX ? 1 : 0.08 + 0.12 * Math.max(0, L - 3);
    if (p > 0 && fragile?.site === s) p = Math.min(1, Math.max(p, 0.06) * (1.3 + 0.8 * (fragile.early || 0)));
    if (p > 0 && mode === 'cross') p *= s === modeSite ? 0.3 : 0.5;
    if (p > 0) out[s] = clamp(p, 0, 1);
  }
  return out;
}
export const totalChance = (ch) => 1 - Object.values(ch).reduce((q, p) => q * (1 - p), 1);

// What a flaring site turns into. Shins, feet and hips can crack (a stress fracture) when the
// whole body is loaded up and you are running on empty.
export function injuryType(a, site, rng) {
  const b = ensureBody(a);
  if (['shin', 'foot', 'hip'].includes(site)) {
    const total = Object.values(b.load).reduce((s, x) => s + x, 0);
    const p = total >= 7 && freshness(a) < -0.012 ? 0.45 : b.load[site] >= 4.5 && a.fatigue > 1.1 ? 0.12 : 0.02;
    if (rng.chance(p)) return 'stress';
  }
  return SITE_INJURY[site] || 'knock';
}
// Weeks out: worse the further it had gone (`sev` 0..1), give or take.
export function injuryWeeks(type, sev, rng) {
  const I = INJURIES[type] || INJURIES.knock;
  const t = clamp(sev + rng.range(-0.25, 0.25), 0, 1);
  return clamp(Math.round(I.min + (I.max - I.min) * t), I.min, I.max);
}

// One injured week under a rehab plan. Returns the weeks of healing done.
export function rehabWeek(a, { tier, miles }) {
  const b = ensureBody(a), inj = b.inj;
  const R = REHAB[inj.plan] || REHAB.rest;
  inj.left = Math.max(0, inj.left - R.heal);
  inj.done = (inj.done || 0) + 1;
  a.injury = Math.ceil(inj.left - 1e-6);
  a.fitness = clamp(a.fitness + R.fit, 0, 1.3);
  a.fatigue = clamp(a.fatigue * 0.5, 0, 1.5);
  a.miHist.push(Math.round((miles ?? MILES[tier].def) * (inj.plan === 'cross' ? 0.4 : 0.2)));
  if (a.miHist.length > 8) a.miHist.shift();
  recoverBody(a, R.unload);
  return R.heal;
}

// an injury's name mid-sentence: "shin splints", but "Achilles tendinopathy" and "ITB syndrome"
export function injuryName(type) {
  const L = (INJURIES[type] || INJURIES.knock).label;
  return /^(Achilles|ITB)/.test(L) ? L : L[0].toLowerCase() + L.slice(1);
}
