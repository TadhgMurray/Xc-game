// The race's code made ready before the gun. A browser runs code slowly until it has been used a while, and stops to make it
// fast in the middle of whatever is on: the first minute of the first race had frames of 7 to 12 ms for the race alone,
// where they take one after that. So while the start sheet is up, a few of this race's own runners run a race nobody sees,
// a little each frame. It has its own random numbers and leaves the runners as they were: the race to come is the same.

import { Race } from '../sim/race.js';

/** how many run it, how many steps they run, and how long a step is (s) */
const FIELD = 32, STEPS = 1500, DT = 0.18;
/** and then the start once more, with everybody: rows behind the line and a crowd shoulder to shoulder, which a few runners never
 * show. Without it the code made fast was thrown away at the gun, and the first steps took twenty times what they take now */
const START = 160, START_DT = 0.1;

/** what this page has run already: the course and the track use different code @type {Set<string>} */
const ran = new Set();

/** @param {Race} race */
const kindOf = (race) => (race.course.track ? 'track' : 'course');

/** A race like this one, never shown (exported for the test). @param {Race} race @param {number} [n] how many run it */
export function likeRace(race, n = FIELD) {
  const c = race.cfg, entrants = c.entrants.slice(0, n);
  const w = new Race({ course: c.course, divKey: c.divKey, distance: c.distance, entrants, teams: c.teams, seed: 7, playerIds: entrants.length ? [entrants[0].ath.id] : [], raceDay: c.raceDay });
  w.moments = race.moments;
  return w;
}

/** Each part of the race read once. As races run, a number that was whole in all of them (a speed of 0) becomes a fraction, and the
 * browser keeps such things in a new way from then on, and those made before in the old until they are next used by code not
 * yet made fast. This race was made before: used first at the gun, it had the fast code thrown away @param {Race} race */
function settle(race) {
  let n = race.t + race.track.D;
  for (const r of race.runners) n += r.s + r.ph.cs + r.ath.a.end + (r.ctrl?.effort ?? 0);
  return n;
}

/**
 * What is left to do before the gun: called each frame with how long it may take (ms), it says if it's all done.
 * @param {Race} race @returns {(ms: number) => boolean}
 */
export function raceWarmer(race) {
  /** @type {Race|null} */ let w = null;
  /** what is left: how many run, how many steps, how long a step */
  const todo = ran.has(kindOf(race)) || race.cfg.relay ? [] : [{ n: FIELD, left: STEPS, dt: DT }, { n: Infinity, left: START, dt: START_DT }];
  return (ms) => {
    const go = todo[0];
    if (!go) return true;
    try {
      if (!w) { w = likeRace(race, go.n); return false; } // (a frame of its own)
      const t0 = performance.now();
      while (go.left > 0 && !w.done && performance.now() - t0 < ms) { w.step(go.dt); go.left--; }
      if (w.done || go.left <= 0) { todo.shift(); w = null; }
    } catch (e) { console.error(e); todo.length = 0; } // (the race itself doesn't need it)
    if (!todo.length) { ran.add(kindOf(race)); w = null; settle(race); }
    return !todo.length;
  };
}
