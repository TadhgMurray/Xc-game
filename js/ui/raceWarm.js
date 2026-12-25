// The race's code made ready before the gun. A browser runs code slowly until it has been used a while, and stops to make it
// fast in the middle of whatever is on: the first minute of the first race had frames of 7 to 12 ms for the race alone,
// where they take one after that. So while the start sheet is up, a few of this race's own runners run a race nobody sees,
// a little each frame. It has its own random numbers and leaves the runners as they were: the race to come is the same.

import { Race } from '../sim/race.js';

/** how many run it, how many steps they run, and how long a step is (s) */
const FIELD = 32, STEPS = 1500, DT = 0.18;

/** what this page has run already: the course and the track use different code @type {Set<string>} */
const ran = new Set();

/** @param {Race} race */
const kindOf = (race) => (race.course.track ? 'track' : 'course');

/** A race like this one, never shown (exported for the test). @param {Race} race */
export function likeRace(race) {
  const c = race.cfg, entrants = c.entrants.slice(0, FIELD);
  const w = new Race({ course: c.course, divKey: c.divKey, distance: c.distance, entrants, teams: c.teams, seed: 7, playerIds: entrants.length ? [entrants[0].ath.id] : [], raceDay: c.raceDay });
  w.moments = race.moments;
  return w;
}

/**
 * What is left to do before the gun: called each frame with how long it may take (ms), it says if it's all done.
 * @param {Race} race @returns {(ms: number) => boolean}
 */
export function raceWarmer(race) {
  /** @type {Race|null} */ let w = null;
  let left = ran.has(kindOf(race)) || race.cfg.relay ? 0 : STEPS;
  return (ms) => {
    if (left <= 0) return true;
    try {
      if (!w) { w = likeRace(race); return false; } // (a frame of its own)
      const t0 = performance.now();
      while (left > 0 && !w.done && performance.now() - t0 < ms) { w.step(DT); left--; }
      if (w.done) left = 0;
    } catch (e) { console.error(e); left = 0; } // (the race itself doesn't need it)
    if (left <= 0) { ran.add(kindOf(race)); w = null; }
    return left <= 0;
  };
}
