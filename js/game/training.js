// Weekly training: a fitness/fatigue model (after Banister's impulse-response), attribute growth
// that slows near your ceiling, and injury risk from fatigue and sudden jumps in mileage.

import { clamp } from '../util.js';

/** @typedef {import('../util.js').RNG} RNG */
/** @typedef {'end'|'spd'|'hil'|'mud'|'kck'|'iq'|'con'} Attr */
/** @typedef {'hs'|'college'|'pro'} Tier */
/** @typedef {'achilles'|'shin'|'knee'|'hamstring'|'foot'|'hip'} Site */
/** @typedef {Partial<Record<string, number>>} Causes cause -> load */
/** @typedef {Partial<Record<Site, Causes>>} Inputs site -> causes */
/** @typedef {{ label: string, sub: string, k: number, gain: Partial<Record<Attr, number>> }} FocusDef */
/**
 * @typedef {import('./career.js').Injury} Injury
 * @typedef {import('./career.js').Body} Body the career runner's niggles (see career.js)
 * @typedef {{ a: Record<Attr, number>, pot: number, age: number, fitness: number, fatigue: number,
 *   injury: number, miHist: number[], morale: number, sharp?: number, stale?: number, sharpRun?: number,
 *   body?: Body, base?: number }} TrainAthlete
 * @typedef {{ src: string, focus: string, w: number }} WeekPart
 * @typedef {{ k: number, parts: WeekPart[], vol?: number, focus?: string }} SessionWeek
 */

/** @satisfies {Record<string, FocusDef>} */
export const FOCUS = {
  base: { label: 'Aerobic base', sub: 'Long, steady miles', k: 1.0, gain: { end: 0.34, con: 0.05 } },
  threshold: { label: 'Threshold', sub: 'Tempos', k: 1.15, gain: { end: 0.3, con: 0.12, iq: 0.04 } },
  intervals: { label: 'VO2 intervals', sub: '1000s at 5K pace', k: 1.25, gain: { end: 0.2, spd: 0.26 } },
  hills: { label: 'Hill repeats', sub: '', k: 1.2, gain: { hil: 0.42, spd: 0.08 } },
  speed: { label: 'Speed & strides', sub: '', k: 0.95, gain: { kck: 0.38, spd: 0.18 } },
  terrain: { label: 'Trails & grass', sub: '', k: 1.05, gain: { mud: 0.42, hil: 0.1 } },
  track: { label: 'Track sessions', sub: 'Race-pace reps', k: 1.15, gain: { spd: 0.22, kck: 0.2, end: 0.12, iq: 0.04 } },
  recovery: { label: 'Recovery week', sub: '', k: 0.5, gain: {} },
};
/** @typedef {keyof typeof FOCUS} Focus */
/** @param {string} f @returns {FocusDef} */
const focusDef = (f) => (f in FOCUS ? FOCUS[/** @type {Focus} */ (f)] : FOCUS.base);

export const MILES = {
  hs: { min: 0, max: 110, ref: 40, def: 35 },
  college: { min: 30, max: 110, ref: 70, def: 65 },
  pro: { min: 60, max: 135, ref: 100, def: 95 },
};
/**
 * The miles a week that count as a full load for a runner: the level's usual, or more for one who has
 * built a bigger base (`base`, the coach mode's runners), so 90 a week is heavy for a runner built for
 * 40 and ordinary for one built for 90. @param {{ base?: number }} a @param {Tier} tier
 */
export const refOf = (a, tier) => Math.max(MILES[tier].ref, (a.base ?? 0) * 0.9);
export const CROSS_KEEP = 0.7; // cross-training keeps about 70% of the aerobic work
export const REST_FIT = 0.05; // a rest week costs about this much fitness

/** First value whose limit `x` is at or under, else `last`. @param {[number, number][]} t @param {number} x */
const step = (t, x, last = 0) => t.find(([lim]) => x <= lim)?.[1] ?? last;

/** @param {Partial<TrainAthlete>} a @param {Tier} tier @returns {asserts a is TrainAthlete} */
export function ensureTrainingState(a, tier) {
  a.fitness ??= 0.5;
  a.fatigue ??= 0.2;
  a.injury ??= 0;
  a.miHist ??= [MILES[tier].def, MILES[tier].def, MILES[tier].def];
  a.morale ??= 0.6;
}

/**
 * Weekly injury chance for the simple model. `riskMul`: the coach's approach and medical staff.
 * @param {TrainAthlete} a @param {number} miles @param {string} focus @param {Tier} tier
 */
export function injuryRisk(a, miles, focus, tier, riskMul = 1) {
  const avg = a.miHist.slice(-3).reduce((s, x) => s + x, 0) / Math.min(3, a.miHist.length || 1);
  const ramp = miles / Math.max(5, avg);
  const fat = clamp(a.fatigue * 0.55 + (miles / refOf(a, tier)) * focusDef(focus).k * 0.42, 0, 1.6);
  const dur = (a.a.con - 50) * 0.0004;
  const p = 0.006 + 0.09 * Math.max(0, fat - 0.82) + 0.1 * Math.max(0, ramp - 1.12) - dur;
  return clamp(p * riskMul, 0.002, 0.5);
}

/**
 * `life`: `pot` is a lifetime ceiling (a career runner and their rivals), reached by age (reachAt).
 * @typedef {{ focus: string, miles: number, tier: Tier, rng: RNG, raceWeek?: boolean, devMul?: number,
 *   bias?: Partial<Record<Attr, number>> | null, riskMul?: number, mode?: 'run'|'cross'|'rest',
 *   week?: SessionWeek | null, life?: boolean }} WeekOpts
 * @typedef {{ gains: Partial<Record<Attr, number>>, src: Record<string, Partial<Record<Attr, number>>>,
 *   injured: number, risk: number }} WeekResult
 */
const AGE_K = /** @type {[number, number][]} */ ([[17, 1.25], [21, 1.0], [27, 0.7], [31, 0.35]]);
// A career runner's `pot` is their lifetime ceiling, and it isn't all there to be had young: how far
// below it they can be at each age, all of it from about 25. So a phenom is the best in the country
// at 17 without running a professional's times, and keeps improving through college. (Without it a
// phenom reached a world-class endurance at 17 and ran a 3:55 1600 and an 8:24 3200.) A coach mode
// runner's `pot` is their ceiling now, as their training has made it (coaching.js), so it isn't used.
const AGE_GAP = /** @type {[number, number][]} */ ([[14, 18], [15, 14], [16, 10], [17, 7], [18, 5.5], [19, 4], [20, 3],
  [21, 2], [22, 1.2], [23, 0.6], [24, 0.2]]);
const QUICK = 2.1;
/**
 * How much faster a career runner improves in high school: up to QUICK times as fast for a phenom's ceiling (all of
 * it from 92, none at 88 and under), so the best get near what their age allows by 17: usually about 4:04 for 1600 m, and
 * 4:41 for a girl. A third of that at 14, furthest under it, or a first season would bring a minute over 5 km. The ceilings
 * are the same for everyone. @param {number} pot @param {number} age
 */
const early = (pot, age) => (age <= 17 ? 1 + (QUICK - 1) * (age < 15 ? 0.3 : 1) * clamp((pot - 88) / 4, 0, 1) : 1);
/** The most of a lifetime ceiling a runner can have at an age. @param {number} pot @param {number} age */
export const reachAt = (pot, age) => pot - step(AGE_GAP, age, 0);
/**
 * A one-off lift in endurance (a hard week, altitude), as far as the runner's age lets them reach.
 * @param {{ a: { end: number }, pot: number, age: number }} a @param {number} d
 */
export function liftEnd(a, d) {
  a.a.end = Math.min(99, Math.max(a.a.end, Math.min(a.a.end + d, reachAt(a.pot, a.age))));
}

/**
 * One week. `bias` scales single ratings (a coach's philosophy). `mode`: 'cross' keeps ~70% of the
 * aerobic gains and little else, 'rest' runs nothing. A runner with a `body` (the career player)
 * gets injuries from the niggle model, not the weekly roll. A `week` of sessions replaces the
 * focus's intensity (`k`) and gains (`parts`); `out.src` credits each gain to its session.
 * @param {Partial<TrainAthlete>} a0 @param {WeekOpts} o @returns {WeekResult}
 */
export function trainWeek(a0, o) {
  ensureTrainingState(a0, o.tier);
  const a = a0;
  /** @type {WeekResult} */
  const out = { gains: {}, src: {}, injured: 0, risk: 0 };
  if (a.injury > 0 && !a.body) {
    a.injury--;
    a.fitness = clamp(a.fitness - 0.06, 0, 1.3);
    a.fatigue = clamp(a.fatigue * 0.5, 0, 1.5);
    a.miHist.push(Math.round(o.miles * 0.2));
    return out;
  }
  if (o.mode === 'rest') { // a week off for a niggle doesn't reset the mileage history
    a.fitness = clamp(a.fitness - REST_FIT, 0, 1.3);
    a.fatigue = clamp(a.fatigue * 0.5, 0, 1.5);
    return out;
  }
  const miles = o.raceWeek ? Math.round(o.miles * 0.8) : o.miles;
  const crossK = o.mode === 'cross' ? CROSS_KEEP : 1;
  const loadN = (miles / refOf(a, o.tier)) * (o.week?.k ?? focusDef(o.focus).k) * crossK;
  out.risk = a.body ? 0 : injuryRisk(a, miles, o.focus, o.tier, o.riskMul ?? 1);
  a.fatigue = clamp(a.fatigue * 0.55 + loadN * 0.42, 0, 1.6);
  const dFit = (Math.min(1.25, (loadN / crossK) * 0.9) - a.fitness) * 0.22;
  a.fitness = clamp(a.fitness + (dFit > 0 ? dFit * crossK : dFit), 0, 1.3);
  addGains(a, o, miles, loadN, out);
  if (!a.body && o.rng.chance(out.risk)) a.injury = out.injured = o.rng.int(1, 4);
  if (o.mode !== 'cross') a.miHist.push(miles);
  if (a.miHist.length > 8) a.miHist.shift();
  return out;
}

/** @param {TrainAthlete} a @param {WeekOpts} o @param {number} miles @param {number} loadN @param {WeekResult} out */
function addGains(a, { focus, tier, rng, devMul = 1, bias = null, mode = 'run', week = null, life = false }, miles, loadN, out) {
  const ageK = step(AGE_K, a.age, 0.1) * (life ? early(a.pot, a.age) : 1); // faster when young and far from the ceiling
  const cross = mode === 'cross', top = life ? reachAt(a.pot, a.age) : a.pot;
  /** @param {Attr} k @param {number} d @param {string} src */
  const add = (k, d, src) => {
    if (d <= 0) return;
    const room = clamp((top + (k === 'end' ? 0 : 4) - a.a[k]) / 30, 0, 1);
    const g = d * ageK * room * devMul * (bias?.[k] ?? 1) * (0.8 + rng.next() * 0.4);
    a.a[k] = clamp(a.a[k] + g, 1, 99);
    out.gains[k] = (out.gains[k] ?? 0) + g;
    const o = (out.src[src] ??= {});
    o[k] = (o[k] ?? 0) + g;
  };
  add('end', 0.14 * Math.min(1.4, miles / refOf(a, tier)) * (cross ? CROSS_KEEP : 1), 'miles');
  for (const p of week?.parts ?? [{ src: focus, focus, w: 1 }]) {
    for (const [k, d] of Object.entries(focusDef(p.focus).gain)) {
      const keep = !cross || k === 'end' ? 1 : 0.3; // cross-training: little speed or hill work
      add(/** @type {Attr} */ (k), d * p.w * Math.min(1.3, loadN + 0.2) * keep, p.src);
    }
  }
}

/**
 * Race-day modifier from freshness and morale, about -4.5% to +3%. `sharp` (recent race-pace work)
 * adds a little and `stale` (too much of it) takes some away; see workouts.js.
 * @param {{ fitness: number, fatigue: number, morale?: number, sharp?: number, stale?: number }} a
 */
export function freshness(a) {
  const f = (a.fitness * 0.9 - a.fatigue * 0.7) * 0.045 + ((a.morale ?? 0.6) - 0.6) * 0.02;
  return clamp(f + (a.sharp ?? 0) * 0.004 - (a.stale ?? 0) * 0.006, -0.045, 0.03);
}

/** @type {Partial<Record<Attr, number>>} */
const GROW_W = { end: 1, iq: 0.8 };
const MATURITY = /** @type {[number, number][]} */ ([[15, 3.2], [17, 2.4], [19, 1.7], [22, 1.0], [27, 0.3], [30, -0.2]]);
/**
 * Year-on-year maturity, applied in the off-season. `life`: `pot` is a lifetime ceiling (see reachAt),
 * and growing up takes a runner no further than a year older can reach.
 * @param {TrainAthlete} a @param {RNG} rng @param {boolean} [life]
 */
export function offseasonGrowth(a, rng, life = false) {
  const mat = step(MATURITY, a.age, -1.1) * (life ? early(a.pot, a.age) : 1), top = reachAt(a.pot, a.age + 1);
  for (const k of /** @type {Attr[]} */ (Object.keys(a.a))) {
    const g = mat * (GROW_W[k] ?? 0.6) * (0.6 + rng.next() * 0.8), cap = top + (k === 'end' ? 0 : 4);
    if (!life) a.a[k] = clamp(a.a[k] + g * (a.a[k] < a.pot ? 1 : 0.3), 1, 99);
    else a.a[k] = clamp(g > 0 ? Math.min(a.a[k] + g, Math.max(a.a[k], cap)) : a.a[k] + g, 1, 99);
  }
  if (a.age >= 28) a.pot = Math.max(a.pot - 1, 40);
  a.age++;
  a.fatigue = 0.15;
  a.fitness = clamp(a.fitness * 0.7, 0.3, 1);
}

/** @typedef {{ label: string, tone: ''|'good'|'bad' }} Form */
/** @type {[number, Form][]} */
const FORMS = [[0.018, { label: 'Peaking', tone: 'good' }], [0.008, { label: 'Sharp', tone: 'good' }],
  [-0.004, { label: 'Ready', tone: '' }], [-0.016, { label: 'Heavy legs', tone: 'bad' }]];
/** How race day will feel, from freshness(). @param {number} f @returns {Form} */
export const formLabel = (f) => FORMS.find(([lim]) => f >= lim)?.[1] ?? { label: 'Flat', tone: 'bad' };

// --- the body: niggles that build up, and the injuries they turn into -------------------------
// The career runner carries a load of 0 to 5 on six sites. Mileage jumps, volume, training tired,
// fast sessions, hills, spikes and racing add to it; every week takes some away. At 2 a site is
// sore, at 3 it flares and you choose what to do. One still at 3+ a week later can become a real
// injury, and one at 5 does. Everyone else keeps the simple weekly roll above.
export const NIGGLE_MAX = 5;

/** @type {Record<Site, { name: string, part: string }>} */
export const SITES = {
  achilles: { name: 'Achilles', part: 'Achilles tendon' },
  shin: { name: 'shin', part: 'shin bone' },
  knee: { name: 'knee', part: 'outside of the knee (ITB)' },
  hamstring: { name: 'hamstring', part: 'hamstring' },
  foot: { name: 'foot', part: 'arch and heel (plantar fascia)' },
  hip: { name: 'hip', part: 'hip flexor' },
};
const SITE_KEYS = /** @type {Site[]} */ (Object.keys(SITES));
/** @param {string | null | undefined} s @returns {s is Site} */
const isSite = (s) => typeof s === 'string' && s in SITES;

/** Real injuries and their usual weeks out. @type {Record<string, { label: string, site: string | null, min: number, max: number, about: string }>} */
export const INJURIES = {
  shin: { label: 'Shin splints', site: 'shin', min: 1, max: 3, about: 'Too much pounding.' },
  achilles: { label: 'Achilles tendinopathy', site: 'achilles', min: 2, max: 6, about: 'Slow to settle.' },
  plantar: { label: 'Plantar fasciitis', site: 'foot', min: 2, max: 6, about: 'Worst first thing in the morning.' },
  itb: { label: 'ITB syndrome', site: 'knee', min: 1, max: 4, about: 'Downhills hurt.' },
  hamstring: { label: 'Hamstring strain', site: 'hamstring', min: 1, max: 3, about: 'Fast running on tired legs.' },
  hip: { label: 'Hip flexor strain', site: 'hip', min: 1, max: 3, about: 'Hills and strides.' },
  stress: { label: 'Stress fracture', site: null, min: 6, max: 10, about: 'Rare, and slow to heal.' },
  ankle: { label: 'Ankle sprain', site: 'ankle', min: 1, max: 3, about: 'A rolled ankle from a fall.' },
  knock: { label: 'Injury', site: null, min: 1, max: 4, about: 'An older injury.' },
};
/** @param {string} type */
const injuryOf = (type) => INJURIES[type] ?? INJURIES.knock;
/** @type {Record<Site, string>} */
const SITE_INJURY = { shin: 'shin', achilles: 'achilles', foot: 'plantar', knee: 'itb', hamstring: 'hamstring', hip: 'hip' };
/** @param {string} site @returns {string | undefined} */
export const injuryFor = (site) => (isSite(site) ? SITE_INJURY[site] : undefined);

/** What put the load on: shown as the reason a site is sore. @type {Record<string, string>} */
export const CAUSES = {
  ramp: 'jumping your mileage', volume: 'high mileage', tired: 'training tired',
  threshold: 'tempo running', intervals: 'fast intervals', hills: 'hill repeats', speed: 'sprints and strides',
  terrain: 'rough trails', track: 'track sessions in spikes',
  race: 'racing', downhill: 'racing downhill', hard: 'racing on hard ground', spikes: 'racing in spikes',
  b2b: 'back-to-back races', fall: 'a fall', early: 'coming back too early',
};

/** The rehab plan when injured. `heal`: weeks healed a week; `fit`: fitness change a week. */
/** @type {Record<string, { label: string, doing: string, heal: number, fit: number, unload: number }>} */
export const REHAB = {
  rest: { label: 'Rest', doing: 'rest', heal: 1, fit: -0.06, unload: 1.2 },
  cross: { label: 'Cross-train', doing: 'cross-training', heal: 0.7, fit: -0.015, unload: 0.8 },
  physio: { label: 'Physical therapy', doing: 'physical therapy', heal: 1.5, fit: -0.045, unload: 1.5 },
};

/** @typedef {Partial<Record<Site, number>>} SiteMap per unit of a load source: how much lands on each site */
/** @type {SiteMap} */ const VOL = { shin: 0.9, foot: 0.8, achilles: 0.6, knee: 0.7, hip: 0.6, hamstring: 0.3 };
/** @type {SiteMap} */ const RAMP = { shin: 1.0, foot: 0.7, achilles: 0.6, knee: 0.6, hip: 0.4, hamstring: 0.2 };
/** @type {SiteMap} */ const TIRED = { hamstring: 1.0, achilles: 0.7, shin: 0.6, knee: 0.5, hip: 0.6, foot: 0.5 };
/** @type {Partial<Record<string, SiteMap>>} */
const FOCUS_SITES = {
  threshold: { achilles: 0.1, shin: 0.1, knee: 0.1 },
  intervals: { hamstring: 0.35, achilles: 0.3, shin: 0.15 },
  hills: { achilles: 0.45, knee: 0.35, hip: 0.2, hamstring: 0.1 },
  speed: { hamstring: 0.45, achilles: 0.25, hip: 0.15 },
  terrain: { knee: 0.1, hip: 0.1 },
  track: { achilles: 0.45, hamstring: 0.35, shin: 0.25, foot: 0.2 },
};
/** @type {SiteMap} */ const RACE_XC = { shin: 0.35, achilles: 0.3, hamstring: 0.25, knee: 0.2, foot: 0.2, hip: 0.15 };
/** @type {SiteMap} */ const RACE_DOWN = { knee: 0.5, hip: 0.25, shin: 0.2 };
/** @type {SiteMap} */ const RACE_HARD = { shin: 0.45, foot: 0.35, achilles: 0.1 };
/** @type {SiteMap} */ const FALL = { hip: 0.4, knee: 0.3 };

/** @param {number} load */
export const niggleLevel = (load) => clamp(Math.floor(load + 1e-9), 0, NIGGLE_MAX);
export const NIGGLE_WORD = ['fine', 'a little tight', 'sore', 'sore', 'painful', 'very painful'];

/** @param {Iterable<number | undefined>} xs */
const sum = (xs) => {
  let t = 0;
  for (const x of xs) t += x ?? 0;
  return t;
};

/** Adds `k` units of `map` under `cause`. @param {Inputs} out @param {SiteMap} map @param {number} k @param {string} cause */
function addInput(out, map, k, cause) {
  if (!(k > 0)) return;
  for (const [s, w] of /** @type {[Site, number][]} */ (Object.entries(map))) {
    const o = (out[s] ??= {});
    o[cause] = (o[cause] ?? 0) + w * k;
  }
}

/** @param {unknown} x @returns {x is Record<string, unknown>} */
export const isObj = (x) => typeof x === 'object' && x !== null;
/** @param {unknown} x @param {Record<string, unknown>} table */
const keyIn = (x, table) => typeof x === 'string' && x in table;

/** @param {unknown} x @param {number} weeks @returns {Injury | null} */
function fixInjury(x, weeks) {
  if (!isObj(x)) return null;
  const inj = /** @type {Injury} */ (x);
  if (!keyIn(x.type, INJURIES)) inj.type = 'knock';
  if (!keyIn(x.plan, REHAB)) inj.plan = 'rest';
  if (!(typeof x.left === 'number' && x.left >= 0)) inj.left = weeks;
  if (!(typeof x.total === 'number' && x.total > 0)) inj.total = Math.max(1, inj.left);
  inj.done ||= 0;
  return inj;
}

/** @param {Record<string, unknown>} b */
function fixMode(b) {
  if (!keyIn(b.mode, { train: 1, cross: 1, rest: 1 })) b.mode = 'train';
  if (b.modeSite && !keyIn(b.modeSite, SITES)) b.modeSite = null;
  if (b.flare && !(isObj(b.flare) && keyIn(b.flare.site, SITES))) b.flare = null;
  if (!Array.isArray(b.hist)) b.hist = [];
}

/**
 * Fills in a body, from an older or mangled save if need be (older saves had only `injury` weeks).
 * @param {{ body?: unknown, injury?: number }} a @returns {Body}
 */
export function ensureBody(a) {
  const b = isObj(a.body) ? a.body : {};
  a.body = b;
  const load = isObj(b.load) ? b.load : {};
  b.load = load;
  for (const s of SITE_KEYS) if (!(typeof load[s] === 'number' && load[s] >= 0)) load[s] = 0;
  for (const k of ['side', 'cause', 'asked']) if (!isObj(b[k])) b[k] = {};
  fixMode(b);
  const weeks = a.injury ?? 0;
  b.inj = fixInjury(b.inj, weeks);
  if (weeks > 0 && !b.inj) b.inj = { type: 'knock', site: null, side: null, left: weeks, total: weeks, done: 0, plan: 'rest', s: null };
  return /** @type {Body} */ (b);
}

/** "left shin", "right Achilles" @param {{ body?: Partial<Body> }} a @param {string | null | undefined} site */
export function siteName(a, site) {
  if (site === 'ankle') return `${a.body?.ankleSide ?? 'left'} ankle`;
  if (!isSite(site)) return 'leg';
  return `${a.body?.side?.[site] ?? 'left'} ${SITES[site].name}`;
}
/** Causes in a sentence, with 'in spikes' said once. @param {string[]} why their words */
export const becauseOf = (why) => why.join(' and ').replace(/^(?:racing in spikes and track sessions|track sessions in spikes and racing) in spikes$/, 'racing and track sessions in spikes');
/** The causes of most of a site's load, most first. @param {{ body?: Partial<Body> }} a @param {string} site */
export function topCauses(a, site, n = 2) {
  const c = (isSite(site) ? a.body?.cause?.[site] : null) ?? {};
  const all = Object.entries(c).filter(([, v]) => v >= 0.08).sort((x, y) => y[1] - x[1]).map(([k]) => k);
  const why = all.slice(0, n);
  // ('from racing and racing downhill' says it twice: the plain word goes, and the next reason comes in)
  return why.length > 1 && why.includes('race') && why.some((k) => ['downhill', 'hard', 'spikes', 'b2b'].includes(k)) ? all.filter((k) => k !== 'race').slice(0, n) : why;
}
/** @param {{ body?: Body }} a */
export function worstNiggle(a) {
  const b = a.body;
  if (!b) return null;
  const site = SITE_KEYS.reduce((best, s) => (b.load[s] > b.load[best] ? s : best));
  const load = b.load[site];
  return load > 0 ? { site, load, level: niggleLevel(load) } : null;
}

/**
 * This week's training load on each site, judged on the mileage history and fatigue brought into
 * it. With a `week`, each session adds its share (`w`) of its focus's load; `vol` scales the
 * mileage load (doubles spread it out).
 * @param {{ miHist?: number[], fatigue?: number }} a
 * @param {{ miles: number, focus: string, tier: Tier, raceWeek?: boolean, week?: SessionWeek | null }} o
 */
export function bodyInputs(a, { miles, focus, tier, raceWeek = false, week = null }) {
  if (raceWeek) miles = Math.round(miles * 0.8);
  const loadN = (miles / MILES[tier].ref) * (week?.k ?? focusDef(focus).k);
  const h = (a.miHist ?? []).slice(-3);
  const avg = h.length ? h.reduce((s, x) => s + x, 0) / h.length : miles;
  const ramp = miles / Math.max(5, avg);
  /** @type {Inputs} */
  const out = {};
  const vol = week?.vol ?? 1;
  addInput(out, VOL, Math.max(0, loadN - 0.8) * 1.1 * vol, 'volume');
  addInput(out, RAMP, clamp(ramp - 1.15, 0, 0.5) * 3 * vol, 'ramp');
  addInput(out, TIRED, Math.max(0, (a.fatigue ?? 0.2) - 1.0) * 1.6, 'tired');
  for (const p of week?.parts ?? [{ src: focus, focus, w: 1 }]) {
    const map = FOCUS_SITES[p.focus];
    if (map) addInput(out, map, Math.min(1.3, loadN + 0.2) * p.w, p.focus);
  }
  return out;
}

/**
 * One race's load. `downhill` and `hard` (0 to about 2) come from the course; `b2b` when you raced
 * the week before or earlier at the same meet.
 * `event`: meters, or a relay's key (which reads as neither short nor long).
 * @param {{ track?: boolean, event?: number | string, downhill?: number, hard?: number, falls?: number, b2b?: boolean }} o
 */
export function raceInputs({ track = false, event = 0, downhill = 0, hard = 0, falls = 0, b2b = false }) {
  /** @type {Inputs} */
  const out = {};
  if (track) {
    const ev = Number(event);
    const spikes = { achilles: 0.45, hamstring: ev <= 1600 ? 0.5 : 0.35, shin: ev >= 10000 ? 0.4 : 0.2, foot: 0.2 };
    addInput(out, spikes, 1, 'spikes');
  } else {
    addInput(out, RACE_XC, 1, 'race');
    addInput(out, RACE_DOWN, downhill, 'downhill');
    addInput(out, RACE_HARD, hard, 'hard');
  }
  if (b2b) for (const o of Object.values(out)) o.b2b = sum(Object.values(o)) * 0.4;
  addInput(out, FALL, falls, 'fall');
  return out;
}

/** A sturdier runner (consistency) carries load better. @param {{ a?: { con: number } }} a */
export const durability = (a) => clamp(1 - ((a.a?.con ?? 50) - 50) * 0.008, 0.7, 1.25);

/**
 * Adds load. `mul` scales everything, `siteMul` single sites, `skip` (0..1) what reaches a site.
 * @param {{ body?: Partial<Body>, injury?: number }} a @param {Inputs} inputs
 * @param {{ mul?: number, siteMul?: Partial<Record<string, number>>, skip?: Partial<Record<string, number>>,
 *   rng?: RNG | null }} [o]
 */
export function applyLoad(a, inputs, { mul = 1, siteMul = {}, skip = {}, rng = null } = {}) {
  const b = ensureBody(a);
  for (const [s, causes] of /** @type {[string, Causes][]} */ (Object.entries(inputs))) {
    const k = mul * (siteMul[s] ?? 1) * (skip[s] ?? 1);
    if (isSite(s) && k > 0) for (const [cz, v] of Object.entries(causes)) loadSite(b, s, cz, (v ?? 0) * k, rng);
  }
}
/** @param {Body} b @param {Site} s @param {string} cause @param {number} d @param {RNG | null} rng */
function loadSite(b, s, cause, d, rng) {
  if (!(d > 0)) return;
  if (b.load[s] < 0.5 && b.load[s] + d >= 0.5 && !b.side[s]) b.side[s] = !rng || rng.chance(0.5) ? 'left' : 'right';
  b.load[s] = Math.min(NIGGLE_MAX + 1, b.load[s] + d);
  const c = (b.cause[s] ??= {});
  c[cause] = (c[cause] ?? 0) + d;
}

/**
 * How much a week takes off every site: more in an easy or recovery week, or when fresh.
 * @param {{ fatigue?: number }} a
 * @param {{ focus: string, miles: number, tier: Tier, week?: SessionWeek | null }} o
 */
export function weeklyRecovery(a, { focus, miles, tier, week = null }) {
  const loadN = (miles / MILES[tier].ref) * (week?.k ?? focusDef(focus).k);
  const easy = (week?.focus ?? focus) === 'recovery' ? 0.5 : 0;
  return 0.38 + easy + Math.max(0, 0.9 - loadN) * 0.5 + ((a.fatigue ?? 0.2) < 0.5 ? 0.15 : 0);
}
/** `extra` adds to single sites (or `all`). @param {{ body?: Partial<Body>, injury?: number }} a @param {number} amount */
export function recoverBody(a, amount, /** @type {Partial<Record<string, number>>} */ extra = {}) {
  const b = ensureBody(a);
  for (const s of SITE_KEYS) {
    b.load[s] = Math.max(0, b.load[s] - amount - (extra[s] ?? 0) - (extra.all ?? 0));
    const c = b.cause[s] ?? {};
    for (const k of Object.keys(c)) {
      const v = (c[k] ?? 0) * (b.load[s] > 0 ? 0.75 : 0);
      if (v < 0.03) delete c[k]; else c[k] = v;
    }
    if (b.load[s] < 0.5 && b.inj?.site !== s) delete b.side[s]; // (healing, it's still that leg: a right shin came back a left one)
  }
}

/**
 * Weekly chance each site becomes an injury. Only sites already flaring (3+) when the week began
 * count, so there is always a warning; one still at 5 goes for sure. `mode`: what you are doing
 * about it; `fragile`: a site you came back on too early.
 * @param {{ body?: Partial<Body>, injury?: number }} a
 * @param {{ start?: Partial<Record<string, number>>, mode?: string, modeSite?: string | null,
 *   fragile?: { site: string | null, early?: number } | null }} [o]
 */
export function injuryChances(a, { start = {}, mode = 'train', modeSite = null, fragile = null } = {}) {
  const b = ensureBody(a);
  /** @type {Partial<Record<Site, number>>} */
  const out = {};
  if (mode === 'rest') return out;
  for (const s of SITE_KEYS) {
    const early = fragile?.site === s ? fragile.early ?? 0 : null;
    let p = siteChance(b.load[s], start[s] ?? b.load[s], early);
    if (mode === 'cross') p *= s === modeSite ? 0.3 : 0.5;
    if (p > 0) out[s] = clamp(p, 0, 1);
  }
  return out;
}
/** @param {number} L load now @param {number} was load at the start @param {number | null} early fragile site */
function siteChance(L, was, early) {
  const thr = early == null ? 3 : 2;
  if (L < thr || was < thr) return 0;
  const p = L >= NIGGLE_MAX ? 1 : 0.08 + 0.12 * Math.max(0, L - 3);
  return early == null ? p : Math.min(1, Math.max(p, 0.06) * (1.3 + 0.8 * early));
}
/** @param {Partial<Record<string, number>>} ch */
export function totalChance(ch) {
  let q = 1;
  for (const p of Object.values(ch)) q *= 1 - (p ?? 0);
  return 1 - q;
}

/**
 * What a flaring site turns into. Shins, feet and hips can crack (a stress fracture) when the whole
 * body is loaded up and you are running on empty.
 * @param {TrainAthlete} a @param {string} site @param {RNG} rng
 */
export function injuryType(a, site, rng) {
  const b = ensureBody(a);
  if (site === 'shin' || site === 'foot' || site === 'hip') {
    const total = SITE_KEYS.reduce((s, k) => s + b.load[k], 0);
    let p = 0.02;
    if (total >= 7 && freshness(a) < -0.012) p = 0.45;
    else if (b.load[site] >= 4.5 && a.fatigue > 1.1) p = 0.12;
    if (rng.chance(p)) return 'stress';
  }
  return injuryFor(site) ?? 'knock';
}
/** Weeks out: worse the further it had gone (`sev` 0..1). @param {string} type @param {number} sev @param {RNG} rng */
export function injuryWeeks(type, sev, rng) {
  const I = injuryOf(type);
  const t = clamp(sev + rng.range(-0.25, 0.25), 0, 1);
  return clamp(Math.round(I.min + (I.max - I.min) * t), I.min, I.max);
}

/** One injured week under a rehab plan; returns the weeks of healing done. @param {TrainAthlete} a @param {{ tier: Tier, miles?: number }} o */
export function rehabWeek(a, { tier, miles }) {
  const inj = /** @type {Injury} */ (ensureBody(a).inj);
  const R = REHAB[inj.plan] ?? REHAB.rest;
  inj.left = Math.max(0, inj.left - R.heal);
  inj.done += 1;
  a.injury = Math.ceil(inj.left - 1e-6);
  a.fitness = clamp(a.fitness + R.fit, 0, 1.3);
  a.fatigue = clamp(a.fatigue * 0.5, 0, 1.5);
  a.miHist.push(Math.round((miles ?? MILES[tier].def) * (inj.plan === 'cross' ? 0.4 : 0.2)));
  if (a.miHist.length > 8) a.miHist.shift();
  recoverBody(a, R.unload);
  return R.heal;
}

/** Shin splints have healed; the rest has. @param {string} type */
export const has = (type) => (type === 'shin' ? 'have' : 'has');
/** Weeks until you're back, at the pace of the rehab plan you picked (`plan`, to ask about another). @param {{ injury?: number, body?: Partial<Body> }} a @param {string} [plan] */
export function weeksOut(a, plan) {
  const inj = a.body?.inj;
  if (!inj) return a.injury ?? 0;
  const R = REHAB[plan ?? (inj.chosen ? inj.plan : 'rest')] ?? REHAB.rest;
  return Math.max(1, Math.ceil(inj.left / R.heal - 1e-6));
}

/** Mid-sentence: "shin splints", but "Achilles tendinopathy" and "ITB syndrome". @param {string} type */
export function injuryName(type) {
  const L = injuryOf(type).label;
  return /^(Achilles|ITB)/.test(L) ? L : L[0].toLowerCase() + L.slice(1);
}
