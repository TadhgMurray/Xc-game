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
export function trainWeek(a, { focus, miles, tier, rng, raceWeek = false, devMul = 1, bias = null, riskMul = 1 }) {
  ensureTrainingState(a, tier);
  const out = { gains: {}, injured: 0, risk: 0 };
  if (a.injury > 0) {
    a.injury--;
    a.fitness = clamp(a.fitness - 0.06, 0, 1.3);
    a.fatigue = clamp(a.fatigue * 0.5, 0, 1.5);
    a.miHist.push(Math.round(miles * 0.2));
    return out;
  }
  if (raceWeek) miles = Math.round(miles * 0.8);
  const F = FOCUS[focus];
  const ref = MILES[tier].ref;
  const loadN = (miles / ref) * F.k;
  out.risk = injuryRisk(a, miles, focus, tier, riskMul);
  a.fatigue = clamp(a.fatigue * 0.55 + loadN * 0.42, 0, 1.6);
  a.fitness = clamp(a.fitness + (Math.min(1.25, loadN * 0.9) - a.fitness) * 0.22, 0, 1.3);
  // development: faster when young and far from ceiling; mileage feeds the engine every week
  const ageK = a.age <= 17 ? 1.25 : a.age <= 21 ? 1.0 : a.age <= 27 ? 0.7 : a.age <= 31 ? 0.35 : 0.1;
  const room = (k) => clamp((a.pot + (k === 'end' ? 0 : 4) - a.a[k]) / 30, 0, 1);
  const add = (k, d) => {
    if (d <= 0) return;
    const g = d * ageK * room(k) * devMul * (bias?.[k] ?? 1) * (0.8 + rng.next() * 0.4);
    a.a[k] = clamp(a.a[k] + g, 1, 99);
    out.gains[k] = (out.gains[k] || 0) + g;
  };
  add('end', 0.14 * Math.min(1.4, miles / ref));
  for (const [k, d] of Object.entries(F.gain)) add(k, d * Math.min(1.3, loadN + 0.2));
  if (rng.chance(out.risk)) {
    out.injured = rng.int(1, 4);
    a.injury = out.injured;
  }
  a.miHist.push(miles);
  if (a.miHist.length > 8) a.miHist.shift();
  return out;
}

// race-day modifier from freshness and morale: roughly −4% … +3%
export function freshness(a) {
  return clamp((a.fitness * 0.9 - a.fatigue * 0.7) * 0.045 + ((a.morale ?? 0.6) - 0.6) * 0.02, -0.045, 0.03);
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
