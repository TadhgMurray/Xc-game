// Timing a jump: at a hay bale, a barrier or the water, tap as you reach the takeoff point (a stride out). On the
// spot it saves a little of what the jump costs; near it, half that; well off it, you stutter and lose a little.
// Leave it alone and your runner jumps as ever: with no tap nothing here runs, and the race is the same to the
// last hundredth. The field never taps, nor does auto pace. (Not online: the controls sent there have no room for it.)

/** @typedef {import('./race.js').Race} Race */
/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {'hay' | 'barrier' | 'water'} JumpKind */
/** @typedef {{ at: number, kind: JumpKind }} Ahead */
/**
 * @typedef {{ at: number, to: number, dt: number, z: number, grade: 'clean' | 'good' | 'early' | 'late', t: number }} Tap the last
 *   jump tapped at: until where it tells, the seconds won (under 0) or lost over z meters, how it was, and when
 * @typedef {{ n: number, clean: number, dt: number }} TapTally
 */

/** the takeoff point, m before the jump; within CLEAN of it is clean, within GOOD it's good */
export const TAKEOFF = 1.6, CLEAN = 0.7, GOOD = 1.7;
/** a tap counts from this far out */
export const REACH = 9;
/** the most a jump gives or takes, seconds; and a whole race's worth of them */
export const GIVES = { hay: 0.07, barrier: 0.08, water: 0.18 }, TAKES = { hay: 0.1, barrier: 0.1, water: 0.22 };
export const RACE_CAP = 3;
/** the meters it tells over */
const OVER = 9;

/** @type {WeakMap<Race, Ahead[]>} */
const lists = new WeakMap();
/** every jump of the race, in order @param {Race} race @returns {Ahead[]} */
export function jumpsOf(race) {
  let l = lists.get(race);
  if (!l) {
    l = race.track.features.filter((f) => (f.type === 'hay' || f.leap) && f.at > 20 && f.at < race.D - 5).map((f) => ({ at: f.at, kind: /** @type {JumpKind} */ (f.leap ? 'water' : 'hay') }));
    for (const J of race.steeple?.jumps ?? []) l.push({ at: J.at, kind: J.water ? 'water' : 'barrier' });
    l.sort((a, b) => a.at - b.at); lists.set(race, l);
  }
  return l;
}
/** The jump to time next, within `far` meters: not one already tapped at. @param {Race} race @param {Runner} r @param {number} far @returns {Ahead | null} */
export function jumpAhead(race, r, far) {
  if (race.online || race.relay || r.done || r.fall || r.ctrl?.auto) return null;
  for (const J of jumpsOf(race)) {
    if (J.at < r.s - 0.2 || r.tap?.at === J.at) continue;
    return J.at - r.s <= far ? J : null;
  }
  return null;
}

/**
 * Called on a runner's step only once they've tapped (race.js). Judges a new tap, then carries the last one's
 * worth over the ground after it. @param {Race} race @param {Runner} r @param {number} v @returns {number} the speed run
 */
export function tapStep(race, r, v) {
  if (r.ctrl?.jump) { r.ctrl.jump = false; judge(race, r); }
  const p = r.tap;
  if (!p || p.dt === 0 || r.s > p.to || r.fall) return v;
  return (v * p.z) / Math.max(p.z * 0.5, p.z + p.dt * v);
}
/** @param {Race} race @param {Runner} r */
function judge(race, r) {
  const J = jumpAhead(race, r, REACH);
  if (!J) return;
  const off = J.at - r.s - TAKEOFF, a = Math.abs(off), T = (r.taps ??= { n: 0, clean: 0, dt: 0 });
  /** @type {Tap['grade']} */
  let grade = off > 0 ? 'early' : 'late', dt = TAKES[J.kind];
  if (a <= CLEAN) { grade = 'clean'; dt = -GIVES[J.kind]; } else if (a <= GOOD) { grade = 'good'; dt = -GIVES[J.kind] / 2; }
  dt = Math.max(-RACE_CAP, Math.min(RACE_CAP, T.dt + dt)) - T.dt;
  T.n++; T.dt += dt; if (grade === 'clean') T.clean++;
  r.tap = { at: J.at, to: r.s + OVER, dt, z: OVER, grade, t: race.t };
}
/** For the results. @param {Runner} r @returns {{ t: string, k: string } | null} */
export function tapLine(r) {
  const T = r.taps;
  if (!T) return null;
  const d = Math.abs(T.dt), was = d < 0.05 ? 'no time won or lost' : `${d.toFixed(1)} s ${T.dt < 0 ? 'won' : 'lost'}`;
  const won = T.dt < 0 ? 'good' : 'bad';
  return { t: `You timed ${T.n} jump${T.n === 1 ? '' : 's'}, ${T.clean} clean: ${was}.`, k: d < 0.05 ? '' : won };
}
