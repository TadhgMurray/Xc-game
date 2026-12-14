// Reading the course: the climbs a race goes up, in race metres, each with its foot, its crest,
// how far it rises and the name of the ground it's on. Shared by the race's hill moments
// (moments.js) and the places a coach can stand (coachSpot.js).

/** @typedef {import('./track.js').Track} Track */
/** @typedef {{ foot: number, crest: number, rise: number, len: number, grade: number, name: string }} Climb */

/** uphill from this grade (the track's grade is already smoothed over 12 m) */
const UP = 0.025;
/** two rises this close together are one climb */
const JOIN = 25;

/**
 * Every climb worth the name: at least 60 m long and 5 m up. Kept on the track (the same
 * ground every time the race asks).
 * @param {Track & { _climbs?: Climb[] }} tr @returns {Climb[]}
 */
export function climbsOf(tr) {
  if (tr._climbs) return tr._climbs;
  const D = tr.D, g = tr.grade;
  /** @type {[number, number][]} */
  const runs = [];
  let a = -1;
  for (let i = 0; i <= D; i++) {
    const up = i < D && g[i] > UP;
    if (up && a < 0) a = i;
    else if (!up && a >= 0) {
      const last = runs.at(-1);
      if (last && a - last[1] < JOIN) last[1] = i; else runs.push([a, i]);
      a = -1;
    }
  }
  /** @type {Climb[]} */
  const out = [];
  for (const [f, c] of runs) {
    const rise = tr.elevAt(c) - tr.elevAt(f), len = c - f;
    if (rise < 5 || len < 60) continue;
    out.push({ foot: f, crest: c, rise, len, grade: rise / len, name: tr.sectionAt(Math.min(D - 1, f + len * 0.5)).name });
  }
  tr._climbs = out;
  return out;
}
