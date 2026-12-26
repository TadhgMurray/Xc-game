// The race's code made ready before the gun. A browser runs code slowly until it has been used a while, and stops to make it
// fast in the middle of whatever is on: the first minute of the first race had frames of 7 to 12 ms for the race alone,
// where they take one after that. So while the start sheet is up, a few of this race's own runners run a race nobody sees,
// a little each frame. It has its own random numbers and leaves the runners as they were: the race to come is the same.

import { Race } from '../sim/race.js';

/** how many run it, how many steps they run, and how long a step is (s) */
export const FIELD = 32;
const STEPS = 1500, DT = 0.18;
/** and then the start once more, with everybody: rows behind the line and a crowd shoulder to shoulder, which a few runners never
 * show. Without it the code made fast was thrown away at the gun, and the first steps took twenty times what they take now */
const START = 160, START_DT = 0.1;
/** and before both, the end of a race: how many steps, and how long. What happens to a runner for the first time (a fall, blowing up,
 * the lean, the line) makes them another kind of thing to the browser, and all the code made fast till then was thrown away in the
 * middle of the finish: steps took three times as long. Here it has all happened before any is made fast */
const END = 600, END_DT = 0.12;
/** a relay is a dozen runners at most and a few minutes: run whole, with every exchange, in no more steps than this */
const RELAY = 6000;

/** what this page has run already: the course and the track use different code @type {Set<string>} */
const ran = new Set();
/** as if none had been (for the test) */
export const warmAgain = () => ran.clear();

/** @param {Race} race */
const kindOf = (race) => { if (race.cfg.relay) return 'relay'; return race.course.track ? 'track' : 'course'; };

/** A race like this one, never shown (exported for the test). @param {Race} race @param {number} [n] how many run it */
export function likeRace(race, n = FIELD) {
  const c = race.cfg, entrants = c.entrants.slice(0, n);
  /** @type {typeof Race} (a relay has code of its own) */ const Kind = c.relay ? /** @type {any} */ (race.constructor) : Race;
  const w = new Kind({ course: c.course, relay: c.relay, divKey: c.divKey, distance: c.distance, entrants, teams: c.teams, seed: 7, playerIds: c.relay ? c.playerIds : entrants.slice(0, 1).map((e) => e.ath.id), raceDay: c.raceDay });
  w.moments = race.moments;
  // (their lists of splits copied from the race to come, empty: a list that has held fractions is another kind of thing to the browser, and
  // once one has, every list made at that place in the code starts as one, where those of the race to come were made before)
  const like = race.runners[0];
  if (like && !like.splits.length) for (const r of w.runners) { r.splits = like.splits.slice(); r.kmPlace = like.kmPlace.slice(); }
  return w;
}

/** A race's last part: half of them near the line, the rest further back with nothing left. @param {Race} w */
function nearEnd(w) {
  w.runners.forEach((r, i) => {
    r.s = Math.max(1, w.D - (i % 2 ? 6 + i * 1.5 : 300 + i));
    r.v = r.vEq = r.ph.cs;
    if (i % 4 === 0) r.w = 1;
  });
}
/** What a race may hold for the first time: falls, and every key pressed. @param {Race} w @param {number} left */
function firsts(w, left) {
  const k = END - left, R = w.runners, c = R[0].ctrl;
  if (k % 25 === 10) { const r = R[(k * 2) % R.length]; if (!r.done && !r.fall) w.fallDown(r); }
  if (!c || R[0].done) return;
  const on = Math.floor(k / 12) % 8;
  Object.assign(c, { touched: true, dialSet: true, effort: 1 + on / 100, steer: on === 1 ? 1 : 0, follow: on === 2, surge: on === 3, auto: on === 4, steerAssist: on !== 5, letgo: on === 6, jump: k % 40 === 5 });
  if (w.D - R[0].s < 3) c.dip = true;
}

/** Each part of the race read once. As races run, a number that was whole in all of them (a speed of 0) becomes a fraction, and the
 * browser keeps such things in a new way from then on, and those made before in the old until they are next used by code not
 * yet made fast. This race was made before: used first at the gun, it had the fast code thrown away @param {Race} race */
function settle(race) {
  const X = race.weather;
  let n = race.t + race.track.D + race.talk.leadT;
  if (X) n += X.rain + X.tgt.rain + X.wind.speed;
  for (const r of race.runners) n += r.s + r.ph.cs + r.ath.a.end + (r.ctrl?.effort ?? 0);
  return n;
}

/**
 * What is left to do before the gun: called each frame with how long it may take (ms), it says if it's all done.
 * @param {Race} race @returns {(ms: number) => boolean}
 */
export function raceWarmer(race) {
  /** @type {Race|null} */ let w = null;
  /** what is left: how many run, how many steps, how long a step, and if it's the end of a race @type {{ n: number, left: number, dt: number, end?: boolean }[]} */
  const todo = [];
  if (ran.has(kindOf(race))) return () => true;
  if (race.cfg.relay) todo.push({ n: Infinity, left: RELAY, dt: DT });
  else todo.push({ n: FIELD, left: END, dt: END_DT, end: true }, { n: FIELD, left: STEPS, dt: DT }, { n: Infinity, left: START, dt: START_DT });
  return (ms) => {
    const go = todo[0];
    if (!go) return true;
    try {
      if (!w) { w = likeRace(race, go.n); if (go.end) nearEnd(w); return false; } // (a frame of its own)
      const t0 = performance.now();
      while (go.left > 0 && !w.done && performance.now() - t0 < ms) { if (go.end) firsts(w, go.left); w.step(go.dt); go.left--; }
      if (w.done || go.left <= 0) { todo.shift(); w = null; }
    } catch (e) { console.error(e); todo.length = 0; } // (the race itself doesn't need it)
    if (!todo.length) { ran.add(kindOf(race)); w = null; settle(race); }
    return !todo.length;
  };
}
