// Which of the screen's refreshes get a new frame. A screen of 60, 75, 90 or 100 a second has them all; on a faster one
// every second or third is enough (twice the work for nothing to see, and a frame that took more than its 8 ms made
// the picture judder), and always the same number apart, or it stutters. So the refresh's own length is worked out from
// the calls themselves, and frames held for whole refreshes: a plain "10 ms since the last" fell right on a 100 Hz
// screen's, where chance drew some and passed over others. Only when frames are drawn hangs on this: the race steps on
// by the clock (raceScreen.paced).

/** a frame is held at least this long (ms), but for a call's own jitter: between a 120 Hz screen's 8.3 and a 100 Hz one's 10 */
const LEAST = 9.2;
/** the refreshes the middle one is taken of, and those needed before it says anything (till then: 10 ms, as it was) */
const N = 31, FEW = 5;
/** longer than this (ms) is a tab come back to, or a page that stood still: it says nothing of the screen */
const GONE = 100;

/** the refreshes to hold a frame for, on a screen with one every T ms @param {number} T */
const holdOf = (T) => Math.max(1, Math.ceil(LEAST / T));

export class Pacer {
  constructor() {
    /** the refresh, ms (0: not known yet) */ this.T = 0;
    /** refreshes a frame is held for */ this.hold = 1;
    /** refreshes passed over */ this.passed = 0;
    this.last = -Infinity; this.prev = -Infinity; this.skipped = false;
    /** calls since the last drawn, this one too */ this.calls = 0;
    /** frames drawn since a call was passed over */ this.dry = Infinity;
    // the last N refreshes' lengths as they came, and the same in order (nothing made or sorted anew per call)
    this.ring = new Float64Array(N); this.order = new Float64Array(N); this.n = 0;
  }
  /** whether to draw at this call @param {number} now requestAnimationFrame's time, ms */
  due(now) {
    const gap = now - this.prev;
    this.prev = now;
    if (gap < 0) { this.last = now; this.calls = 0; return true; } // (a clock put back)
    // a call after one passed over came a refresh later. One after a drawn frame may have waited for the drawing, so
    // it is asked only when there has been no other for a while
    if (gap > 1 && gap < GONE && (this.skipped || this.dry > (this.hold > 1 ? 2 * N : 4))) this.add(gap);
    const since = now - this.last, { T, hold } = this, calls = ++this.calls;
    // held for one: every call, but for one hard on the heels of a late one. For more: that many calls, or fewer if the
    // time says some never came
    let least = T ? Math.min(LEAST, 0.75 * T) : 10;
    if (hold > 1) least = (calls >= hold ? 0.75 * hold : hold - 0.4) * T;
    const go = since >= least;
    this.skipped = !go;
    if (go) { this.last = now; this.calls = 0; this.dry++; } else { this.passed++; this.dry = 0; }
    return go;
  }
  /** @param {number} gap */
  add(gap) {
    const { ring, order } = this, k = this.n++ % N;
    let c = Math.min(this.n - 1, N);
    if (c === N) { // the oldest out
      let i = 0;
      while (order[i] !== ring[k]) i++;
      for (c--; i < c; i++) order[i] = order[i + 1];
    }
    for (; c > 0 && order[c - 1] > gap; c--) order[c] = order[c - 1];
    order[c] = gap; ring[k] = gap;
    if (this.n < FEW) return;
    const was = this.T, T = (this.T = order[Math.min(this.n, N) >> 1]), h = holdOf(T);
    // (a screen on the edge between two keeps to the one it has)
    if (!was || (holdOf(T * 0.96) === h && holdOf(T * 1.04) === h)) this.hold = h;
  }
  /** for the speed report */
  text() {
    return `${this.T ? `${(1000 / this.T).toFixed(1)} a second seen, a frame held for ${this.hold}` : 'not measured yet'}. Passed over this race: ${this.passed}`;
  }
}
