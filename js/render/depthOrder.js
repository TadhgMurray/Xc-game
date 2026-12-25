// What stands in the behind view, put in order far to near (chase.js glItems). Nearly all of it is the same things as the frame
// before, in nearly the same order: each keeps a note of where it stands, and the order is last frame's put right, not
// worked out afresh from some seven hundred things.

import { SIDE } from './sceneryShared.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Item} Item */
/**
 * A thing's note: it, its runner if it is one, whether it stands still, for which meter x, y, z are, how far off it is, a runner's place in last
 * frame's order, its place in this frame's list, and the frame it was last in
 * @typedef {{ it: any, r: any, kept: boolean, s: number, x: number, y: number, z: number, d: number, ord: number, i: number, on: number }} Note
 */

/** which of two is drawn first: the farther, else as they are listed @param {Note} a @param {Note} b */
const farFirst = (a, b) => (b.d > a.d ? 1 : b.d < a.d ? -1 : a.i - b.i);
/** and of two runners: side by side, as they were last frame until one is clearly the nearer (at all but the same depth they swapped
 * which was in front every few frames as they swayed across the course) @param {Note} a @param {Note} b */
const runFirst = (a, b) => (a.ord >= 0 && b.ord >= 0 && a.ord !== b.ord && Math.abs(b.d - a.d) < 0.35 ? a.ord - b.ord : farFirst(a, b));

export class DepthOrder {
  /** last frame's order @type {Note[]} */ L = [];
  /** notes no longer used, for the next new things @type {Note[]} */ free = [];
  /** this frame's new things @type {Note[]} */ fresh = [];
  /** the runners, in order @type {Note[]} */ run = [];
  frame = 0;
  /** the ground and the land the notes were made on @type {any} */ G = null;
  /** @type {any} */ T = null;
  /**
   * The list put in order, and how far off each is in D (as long as the list, or longer). @param {View} v @param {Item[]} items @param {Float64Array} D
   */
  sort(v, items, D) {
    const { fresh } = this, n = items.length, on = ++this.frame;
    let { L } = this;
    if (this.G !== v.gnd || this.T !== v.terrain) { this.G = v.gnd; this.T = v.terrain; for (const q of L) q.s = NaN; }
    const { x: cx, y: cy, z: cz } = v.cam, ux = v.cy_, uy = v.sy_, up = v.cp_, uz = v.sp_;
    fresh.length = 0;
    for (let i = 0; i < n; i++) {
      const it = /** @type {any} */ (items[i]);
      let q = /** @type {Note | undefined} */ (it.note);
      if (!q) {
        q = this.free.pop() ?? { it, r: null, kept: false, s: 0.5, x: 0.5, y: 0.5, z: 0.5, d: 0.5, ord: -1, i: 0, on: 0 };
        q.it = it; q.r = it.k === 'runner' ? it.r : null; q.kept = !!it.kept; q.s = NaN;
        it.note = q; fresh.push(q);
      }
      q.i = i; q.on = on;
      if (q.r) {
        const a = v.at(it.s); v.sideTo(a, v.laneOf(q.r));
        q.x = SIDE[0]; q.y = SIDE[1]; q.z = v.z(it.s); q.ord = q.r._ord ?? -1;
      } else if (!q.kept && it.d != null) { q.d = it.d; continue; } // (it says itself)
      else if (!q.kept || q.s !== it.s) { const a = v.at(it.s); q.s = it.s; q.x = a.x; q.y = a.y; q.z = v.z(it.s); }
      const dx = q.x - cx, dy = q.y - cy, dz = q.z - cz; // (View.csz)
      q.d = (dx * ux + dy * uy) * up - dz * uz;
    }
    // last frame's, those gone left out, and the new ones
    let m = 0;
    for (let i = 0; i < L.length; i++) {
      const q = L[i];
      if (q.on === on) L[m++] = q; else if (q.it) { q.it.note = undefined; q.it = q.r = null; this.free.push(q); }
    }
    L.length = m;
    for (let i = 0; i < fresh.length; i++) L.push(fresh[i]);
    if (fresh.length > 40 || L.length !== n || !settle(L, farFirst, n * 6)) { // (another place or race, or a thing listed twice: from the start)
      L = this.L = items.map((it) => /** @type {any} */ (it).note);
      L.sort(farFirst);
    }
    // (the runners' own rule among themselves, in the places they have: with a post between two of them it can't hold for all three,
    // and what stands still is never out of order for it)
    const { run } = this;
    run.length = 0;
    for (let k = 0; k < n; k++) if (L[k].r) run.push(L[k]);
    settle(run, runFirst, Infinity);
    for (let k = 0, j = 0; j < run.length; k++) if (L[k].r) L[k] = run[j++];
    for (let k = 0; k < n; k++) { const q = L[k]; items[k] = q.it; D[k] = q.d; if (q.r) q.r._ord = k; }
  }
}

/** a list nearly in order put in order, each thing moved past those it should come before: false if it takes more than most moves
 * (the list then as far as it got) @param {Note[]} L @param {(a: Note, b: Note) => number} first @param {number} most */
function settle(L, first, most) {
  for (let i = 1; i < L.length; i++) {
    const q = L[i];
    let j = i - 1;
    if (first(L[j], q) <= 0) continue;
    for (; j >= 0 && first(L[j], q) > 0; j--) L[j + 1] = L[j];
    L[j + 1] = q;
    if ((most -= i - 1 - j) < 0) return false;
  }
  return true;
}
