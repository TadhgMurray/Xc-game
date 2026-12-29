// A distance race or a relay that has been worked out already (game/tfTeam.js), run so that it can be watched: the race engine's own track,
// lines, drafts and exchanges, with the pace of each one set so that they are home in the time they were given.

import { Race } from './race.js';
import { RelayRace, relaySlot } from './relay.js';
import { RNG, clamp } from '../util.js';

/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {import('./race.js').RaceConfig} RaceConfig */
/** given: each one's time, s; quick: ground made for the effort, by runner; at: where they were a step ago; gone: 1 on their own to the line, by runner; kick: how far out they go, m; ease: how their pace comes and goes
 * @typedef {{ given: number[], pack: number, quick: Float64Array, at: Float64Array, last: number, now: number, gone: Uint8Array, kick: number[], ease: number[], legs: number[][] | null }} Script */

/** about how long each leg takes against the others, s @type {Record<number, number>} */
const SHARE = { 400: 48, 800: 110, 1200: 180, 1600: 245 };
/** @param {Race} race @param {number[]} [times] none: a race only to warm up with (ui/raceWarm.js) @returns {Script} */
function scriptOf(race, times = race.runners.map((_, i) => race.D / 5.5 + i)) {
  const n = times.length, g = new RNG((race.seed ^ 0x3c6ef37) >>> 0), sorted = [...times].sort((a, b) => a - b), R = race.relay;
  // (two of the same hundredth still come in one behind the other)
  const rank = times.map((t, i) => [t, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), given = [...times]; rank.forEach(([t, i], k) => { given[i] = t + k * 1e-5; });
  return { given, pack: race.D / sorted[Math.floor((n - 1) * 0.35)], quick: new Float64Array(n).fill(0.95), at: Float64Array.from(race.runners, (r) => r.s), last: 0, now: 0.02, gone: new Uint8Array(n),
    kick: times.map(() => Math.min(race.D * 0.3, g.range(160, 520))), ease: times.map(() => g.range(0, 6.28)),
    legs: R ? given.map((t) => { const w = R.legs.map((d, k) => (SHARE[d] ?? d * 0.14) * (1 + g.normal(0, 0.012) + (k ? 0 : 0.012))), all = w.reduce((a, b) => a + b, 0); let c = 0; return w.map((x) => (c += (x / all) * t)); }) : null };
}
/** The speed over the ground wanted now, m/s @param {Race} race @param {Script} S @param {Runner} r */
function wanted(race, S, r) {
  const i = r.idx, t = race.t;
  if (S.legs && r.relay) {
    const { k, legs } = relaySlot(r), L = legs[k], from = k ? S.legs[i][k - 1] : 0, to = S.legs[i][k], usual = (L.end - L.start) / (to - from), f = clamp((r.s - L.start) / (L.end - L.start), 0, 1);
    return clamp((L.end - r.s) / Math.max(0.05, to - t), usual * 0.7, usual * 1.3) * (L.end - r.s > 60 ? 1.03 - 0.06 * f : 1);
  }
  const T = S.given[i], left = race.D - r.s, usual = race.D / T, need = clamp(left / Math.max(0.05, T - t), usual * 0.7, usual * 1.35);
  if (!S.gone[i] && r.s > 150 && (need < S.pack * 0.965 || need > S.pack * 1.05 || left < S.kick[i])) { S.gone[i] = 1; if (need > S.pack) r.went = left < 700; }
  if (S.gone[i]) return need;
  return S.pack * (1 + 0.012 * Math.sin(t / 17 + S.ease[i])) * (r.s < 150 ? 1.03 : 1);
}
/** In place of how the engine has them pick a pace. @param {Race} race @param {Script} S @param {Runner} r @param {number} dt */
function drive(race, S, r, dt) {
  const i = r.idx, close = race.D - r.s < 80;
  race._cs = race.csNow(r);
  if (S.last > 0 && r.vEq > 2 && r.s > S.at[i]) S.quick[i] += (clamp((r.s - S.at[i]) / S.last / r.vEq, 0.6, 1.15) - S.quick[i]) * Math.min(1, S.last * (close ? 8 : 3));
  S.at[i] = r.s;
  const want = wanted(race, S, r) / S.quick[i], up = (r.vEq < want * 0.8 ? 2.4 : 1) * (r.accK ?? 1) * (close ? 3 : 1);
  r.vEq += clamp(want - r.vEq, -(close ? 4 : 1) * dt, up * dt);
  r.target = r.vEq;
}
/** the line for them: not before their time, and then wherever they are @param {Race} race @param {Script} S @param {Runner} r */
const lineFor = (race, S, r) => (race.t + S.now >= S.given[r.idx] ? -1e9 : 1e9);
/** @param {Race} race @param {Runner} r */
const spent = (race, r) => { r.w = r.ph.dprime * (1 - 0.9 * clamp(race.legFrac(r), 0, 1)); };
/** @param {Race} race @param {Script} S @param {number} dt */
function begin(race, S, dt) { S.now = dt; for (const r of race.runners) if (!r.done && r.s > race.D - 0.05) r.s = race.D - 0.05; }

export class RaceShow extends Race {
  /** @param {RaceConfig} cfg @param {number[]} [times] by entrant, s */
  constructor(cfg, times) { super({ ...cfg, playerIds: [], weather: false }); this.script = scriptOf(this, times); /** who each is, to the meet @type {number[]} */ this.ids = []; }
  /** @param {number} dt */
  step(dt) { if (this.done) return; begin(this, this.script, dt); super.step(dt); this.script.last = dt; }
  /** @param {Runner} r @param {number} dt */
  accelerate(r, dt) { drive(this, this.script, r, dt); }
  /** @param {Runner} r */
  spend(r) { spent(this, r); }
  fallDown() {}
  dipCheck() {}
  /** @param {Runner} r */
  nextLine(r) { return lineFor(this, this.script, r); }
  /** @param {Runner} r @param {number} a0 @param {number} v @param {number} dt */
  finishLine(r, a0, v, dt) { super.finishLine(r, a0, v, dt); r.time = this.script.given[r.idx]; }
}
export class RelayShow extends RelayRace {
  /** @param {RaceConfig} cfg @param {number[]} [times] by entrant, s */
  constructor(cfg, times) { super({ ...cfg, playerIds: [], weather: false }); this.script = scriptOf(this, times); /** @type {number[]} */ this.ids = []; }
  /** @param {number} dt */
  step(dt) { if (this.done) return; begin(this, this.script, dt); super.step(dt); this.script.last = dt; }
  /** @param {Runner} r @param {number} dt */
  accelerate(r, dt) { drive(this, this.script, r, dt); }
  /** @param {Runner} r */
  spend(r) { spent(this, r); }
  fallDown() {}
  dipCheck() {}
  /** (nobody drops it: nobody did) @param {Runner} r @param {import('./relay.js').Outgoing} F */
  handoff(r, F) {
    const n = this.events.length; super.handoff(r, F);
    const R = relaySlot(r); if (R.fumble) { R.fumble = null; R.drops = 0; this.events.splice(n, this.events.length - n, ...this.events.slice(n).filter((e) => e.type !== 'bonk')); }
  }
  /** @param {Runner} r */
  nextLine(r) { return lineFor(this, this.script, r); }
  /** @param {Runner} r @param {number} a0 @param {number} v @param {number} dt */
  finishLine(r, a0, v, dt) { super.finishLine(r, a0, v, dt); r.time = this.script.given[r.idx]; }
}
