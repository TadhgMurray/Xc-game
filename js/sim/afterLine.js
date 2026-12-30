// What each runner does once they have finished and slowed to a stop: bent over, down on the ground, or walking it off. Told from who they are
// and their time alone, so it is the same however often it is asked, and on everyone's screen in a race online.

/** @typedef {'walk' | 'hips' | 'knees' | 'fours' | 'sit' | 'lie'} Rest */
/** @typedef {{ idx: number, time?: number | null, bonk?: any, w?: number, ph?: { dprime: number }, isPlayer?: boolean }} Done */

/** a number from 0 to 1 for this runner, this race @param {Done} r @param {number} k which of theirs */
export function chance(r, k) {
  let h = Math.imul((r.idx + 1) * 31 + k * 7919, 0x9e3779b1) ^ Math.round((r.time ?? 0) * 1000);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** what they do first @param {Done} r @returns {Rest} */
export function firstRest(r) {
  const u = r.bonk ? chance(r, 1) * 0.45 : chance(r, 1); // (someone who came apart is down, or close to it)
  if (u < 0.12) return 'lie';
  if (u < 0.21) return 'fours';
  if (u < 0.31) return 'sit';
  if (u < 0.56) return 'knees';
  return u < 0.74 ? 'hips' : 'walk';
}
/** what comes after it, and how long each lasts at the least, s @type {Record<Rest, [Rest, number]>} */
const NEXT = { lie: ['sit', 22], fours: ['knees', 10], sit: ['hips', 24], knees: ['walk', 9], hips: ['walk', 7], walk: ['hips', 16] };
/** what they are doing `t` seconds after they stopped, and for how long already @param {Done} r @param {number} t @returns {{ what: Rest, t: number, walks: number }} walks: how many
 * times they have walked before */
export function restAt(r, t) {
  let what = firstRest(r), walks = 0;
  for (let i = 0; ; i++) {
    const [next, least] = NEXT[what], long = least * (1 + chance(r, 10 + i) * 0.9);
    if (t < long || i > 400) return { what, t, walks };
    t -= long; if (what === 'walk') walks++; what = next;
  }
}
/** whether two organizers come for them: about one race in eight, someone flat out (never you) @param {Done} r @param {number} field how many run */
export const carried = (r, field) => !r.isPlayer && firstRest(r) === 'lie' && chance(r, 2) < 1 / Math.max(1, 0.96 * field);
/** where across the course they come to a stop, 0 to 1: those who go down are out of the way at the sides @param {Done} r @param {number} u a number from 0 to 1 */
export function restSide(r, u) {
  const what = firstRest(r);
  return what === 'lie' || what === 'sit' || what === 'fours' ? (u < 0.5 ? u * 0.36 : 1 - (1 - u) * 0.36) : u;
}
