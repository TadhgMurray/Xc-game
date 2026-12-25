// What stands in the behind view, put in order far to near (chase.js glItems). Nearly all of it is the same things as the frame
// before: each keeps a note of where it stands, so only what moves is placed again.
// (The order itself is sorted afresh. Last frame's put right took a third of the time, but runners side by side came out in another
// order now and then: their rule has no one answer with a post or a third runner between them, so it was not the same picture.)

import { SIDE } from './sceneryShared.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Item} Item */
/**
 * A thing's note: whose it is, it, its runner if it is one, whether it stands still, for which meter x, y, z are, how far off it is, a runner's place in last
 * frame's order, and the frame it was last in
 * @typedef {{ by: DepthOrder, it: any, r: any, kept: boolean, s: number, x: number, y: number, z: number, d: number, ord: number, on: number }} Note
 */

/** which of two is drawn first: the farther; runners side by side as they were last frame until one is clearly the nearer (at all but
 * the same depth they swapped which was in front every few frames as they swayed across the course)
 * @param {Note} a @param {Note} b */
function farFirst(a, b) {
  const dd = b.d - a.d;
  if (a.r && b.r && Math.abs(dd) < 0.35 && a.ord >= 0 && b.ord >= 0 && a.ord !== b.ord) return a.ord - b.ord;
  return dd > 0 ? 1 : dd < 0 ? -1 : 0; // (which way is all a sort asks: a fraction given back was an object each time)
}

export class DepthOrder {
  /** last frame's order @type {Note[]} */ L = [];
  /** notes no longer used, for the next new things @type {Note[]} */ free = [];
  frame = 0;
  /** the ground and the land the notes were made on @type {any} */ G = null;
  /** @type {any} */ T = null;
  /**
   * The list put in order, and how far off each is in D (as long as the list, or longer). @param {View} v @param {Item[]} items @param {Float64Array} D
   */
  sort(v, items, D) {
    const { L } = this, n = items.length, on = ++this.frame;
    if (this.G !== v.gnd || this.T !== v.terrain) { this.G = v.gnd; this.T = v.terrain; for (const q of L) q.s = NaN; }
    const { x: cx, y: cy, z: cz } = v.cam, ux = v.cy_, uy = v.sy_, up = v.cp_, uz = v.sp_;
    for (let i = 0; i < n; i++) {
      const it = /** @type {any} */ (items[i]);
      let q = /** @type {Note | undefined} */ (it.note);
      if (!q || q.by !== this) { // (or another view's: two on one screen can list the same gate)
        q = this.free.pop() ?? { by: this, it, r: null, kept: false, s: 0.5, x: 0.5, y: 0.5, z: 0.5, d: 0.5, ord: -1, on: 0 };
        q.it = it; q.r = it.k === 'runner' ? it.r : null; q.kept = !!it.kept; q.s = NaN;
        it.note = q;
      }
      q.on = on;
      if (q.r) {
        const a = v.at(it.s); v.sideTo(a, v.laneOf(q.r));
        q.x = SIDE[0]; q.y = SIDE[1]; q.z = v.z(it.s); q.ord = q.r._ord ?? -1;
      } else if (!q.kept && it.d != null) { q.d = it.d; continue; } // (it says itself)
      else if (!q.kept || q.s !== it.s) { const a = v.at(it.s); q.s = it.s; q.x = a.x; q.y = a.y; q.z = v.z(it.s); }
      const dx = q.x - cx, dy = q.y - cy, dz = q.z - cz; // (View.csz)
      q.d = (dx * ux + dy * uy) * up - dz * uz;
    }
    for (let i = 0; i < L.length; i++) { // (what is gone)
      const q = L[i];
      if (q.on === on || !q.it) continue;
      if (q.it.note === q) q.it.note = undefined;
      q.it = q.r = null; this.free.push(q);
    }
    L.length = n;
    for (let i = 0; i < n; i++) L[i] = /** @type {any} */ (items[i]).note;
    L.sort(farFirst);
    for (let k = 0; k < n; k++) { const q = L[k]; items[k] = q.it; D[k] = q.d; if (q.r) q.r._ord = k; }
  }
}
