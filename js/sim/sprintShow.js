// A sprint or a hurdles race that has been run already (meetEvent.js), seen again: the same runners in the same lanes, each home in the
// time they were given. Everybody runs as sprintRace.js has them run, with their own clock a hair fast or slow so that it comes out right.

import { SprintRace, runSprintOut } from './sprintRace.js';
import { DT, rival, step } from './sprint.js';
import { ovalOf } from '../data/oval.js';
import { RNG } from '../util.js';

/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./sprintRace.js').SprintConfig} SprintConfig */
/** @typedef {import('./sprintRace.js').SprintEntrant} SprintEntrant */
/** @typedef {SprintEntrant & { time: number }} Ran time: what they ran, s */

/** @typedef {(R: import('./sprint.js').Sprinter) => import('./sprint.js').Press} Hands */

/** @type {Map<string, Course>} */
const widened = new Map();
/** A track with a lane for everybody: some meets run nine across. @param {Course} course @param {number} n @returns {Course} */
export function roomFor(course, n) {
  const g = ovalOf(course), key = `${course.id}|${n}`, had = widened.get(key);
  if (n <= g.lanes) return course;
  if (had) return had;
  const c = { ...course, oval: { ...(course.oval ?? {}), str: g.str, lanes: n, laneW: g.laneW, bank: g.bank, ...(course.indoor ? {} : { outdoor: true }) } };
  widened.set(key, c);
  return c;
}

export class SprintShow extends SprintRace {
  /** @param {Omit<SprintConfig, 'entrants' | 'way'> & { entrants: Ran[] }} o @param {{ pace: number[], luck: number[], ease: number[] } | null} [known] how fast each one's clock goes, which hands they have, and a relay's legs' worth against what they were given: none, and they are worked out */
  constructor(o, known = null) {
    const set = known ?? tuned(o);
    super({ ...o, way: 'tap', playerIds: [], entrants: o.entrants.map((e, i) => ({ ...e, worth: e.time, ...(e.legs ? { legs: e.legs.map((l) => ({ ...l, worth: l.worth * set.ease[i] })) } : {}) })) });
    this.given = o.entrants.map((e) => e.time);
    this.pace = set.pace;
    /** @type {Hands[]} */ this.minds = this.runners.map((_, i) => handsOf(this, i, set.luck[i]));
    /** what is left of each one's own clock, s */ this.due = this.runners.map(() => 0);
  }
  tick() {
    this.t += DT;
    for (let i = 0; i < this.R.length; i++) {
      const R = this.R[i], mind = this.minds[i];
      if (!mind || R.out) continue;
      for (this.due[i] += DT * this.pace[i]; this.due[i] >= DT; this.due[i] -= DT) {
        const hits = R.hits.length, was = R.leg;
        step(this.S, R, mind(R));
        if (R.leg !== was) this.handed(this.runners[i], R);
        if (R.hits.length > hits) this.knocks[i][R.hits[hits]] = this.t;
      }
      if (R.time !== null && !this.runners[i].done) { R.time = this.given[i]; this.home(this.runners[i], R); }
    }
    if (this.R.every((R) => R.time !== null || R.out) || this.t > this.spec.T * 1.8 + 6) this.finish();
  }
  /** (somebody's own clock doesn't tick with the others': what is left of it is run in the picture, or they would jerk) @param {number} dt */
  dress(dt) {
    const { due } = this;
    if (!due || this.t <= 0) { super.dress(dt); return; }
    const m = this.R.map((R) => R.m);
    this.R.forEach((R, i) => { if (R.phase !== 'set') R.m += R.v * due[i]; });
    super.dress(dt);
    this.R.forEach((R, i) => { R.m = m[i]; });
  }
}
/** one runner's hands, theirs alone: nobody else's running changes them @param {SprintRace} race @param {number} i @param {number} luck @returns {Hands} */
function handsOf(race, i, luck) {
  const g = new RNG((race.seed * 13 + i * 7919 + luck * 104729) >>> 0), { S } = race;
  return rival(S, () => g.normal(0, 1), { react: S.react ?? 0.165, off: S.off ?? 0.04, plan: !S.long && !S.hurdles && g.next() < 0.45 ? 2 : 1, nerve: 0.03 + g.next() * 0.09 });
}
/** run once with nobody watching: how far off each one's time is; those who went early or fell get other hands @param {ConstructorParameters<typeof SprintShow>[0]} o */
function tuned(o) {
  const luck = o.entrants.map(() => 0), pace = o.entrants.map(() => 1), ease = o.entrants.map(() => 1), relay = o.ev === '4x100';
  let left = o.entrants.map((_, i) => i);
  for (let n = 0; n < 8 && left.length; n++) {
    const race = new SprintShow(o, { pace: pace.map(() => 1), luck, ease: [...ease] });
    race.home = (r) => { r.done = true; }; race.given = race.given.map(() => 0);
    /** @type {(number | null)[]} */
    const T = race.runners.map(() => null), home = race.home;
    race.home = (r, R) => { T[r.idx] = R.t; home(r, R); };
    runSprintOut(race);
    left = left.filter((i) => { const t = T[i], k = t === null ? 0 : t / o.entrants[i].time; if (Math.abs(k - 1) > (relay ? 0.015 : 0.06) && n < 7) { if (relay && k) ease[i] /= k; else luck[i]++; return true; } pace[i] = k || 1; return false; });
  }
  return { luck, pace, ease };
}
