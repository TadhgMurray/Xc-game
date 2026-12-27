// The moment a shared result's picture is of: a race that is over, put back to where one of its runners comes up to the line (ui/finishPic.js
// draws it). It only reads the race: everyone in it is a stand-in, as in the replay.

import { Replay } from './replay.js';

/** @typedef {import('../sim/types.js').Race} Race */
/** @typedef {import('../sim/types.js').Runner} Runner */

/** how far before the line, m: the arch whole over the runner, and the runner as big as can be under it */
const BEFORE = 16;

/** @param {Runner} r @param {number} s @param {number} l @returns {Runner} */
const at = (r, s, l) => Object.create(r, Object.getOwnPropertyDescriptors({ s, l, vl: l, lean: 0, done: s < -9, fall: null, bonk: false, isPlayer: false, phase: r.phase, dep: undefined, _sx: null, _sy: null, _stT: undefined }));

/** Where everyone was as r came up to the line: as the race was, where its end was noted (the tape follows r), else by the clock, from their times.
 * @param {Race} race @param {Runner} r @param {import('./replay.js').Tape | null | undefined} tape @param {number} before m
 * @returns {{ t: number, L: { s: number, l: number }[] }} */
function places(race, r, tape, before) {
  const f = race.runners.indexOf(r), want = race.D - before;
  if (tape?.F === r && tape.race === race && tape.n > 8 && tape.sAt(f, 0) < want - 5) {
    const rp = new Replay(tape, { from: race.D - 40, to: race.D, last: true });
    let a = rp.t0, b = r.time ?? rp.t1;
    for (let i = 0; i < 24; i++) { const m = (a + b) / 2; rp.to(m); if (rp.F.s < want) a = m; else b = m; }
    rp.to(b);
    return { t: b, L: rp.race.runners.map((q) => ({ s: q.s, l: q.l })) };
  }
  const v = (/** @type {Runner} */ q) => Math.max(2, q.ph.cs), t = (r.time ?? race.t) - before / v(r);
  return { t, L: race.runners.map((q) => ({ s: q.time == null ? -99 : race.D + (t - q.time) * v(q), l: q.l })) };
}

/**
 * The race then, to be drawn, and its runner there. Nobody nearer the camera than that runner is in it, and nobody is marked as the player: no ring, no tag.
 * @param {Race} race over @param {Runner} r @param {import('./replay.js').Tape | null} [tape] @param {number} [before] @returns {{ race: Race, r: Runner }}
 */
export function finishOf(race, r, tape = null, before = BEFORE) {
  const { t, L } = places(race, r, tape, before), f = race.runners.indexOf(r), mine = L[f].s;
  const runners = race.runners.map((q, i) => at(q, i === f || L[i].s > mine + 0.6 ? L[i].s : -99, L[i].l)), w = race.weather;
  // (a race of its own for the drawing: its clock, its runners, and a sky that stands still)
  const sky = w?.state();
  const own = { t, runners, order: [...runners].sort((a, b) => b.s - a.s), done: false, onCourse: null, humans: [], player: runners[f],
    weather: w ? { fc: w.fc, events: w.events, state: () => sky } : w };
  return { race: Object.create(race, Object.getOwnPropertyDescriptors(own)), r: runners[f] };
}
