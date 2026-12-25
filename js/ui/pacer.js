// Which of the screen's refreshes get a new frame. A screen of 60, 75, 90 or 100 a second has them all. A faster one starts
// with every second or third, always the same number apart, or it stutters; and where the frames would comfortably fit in
// fewer it goes on to those, one step at a time, up to every refresh. It goes back as soon as they don't (a frame that took
// more than its 8 ms made the picture judder), and then waits well before it tries again, longer each time a try fails.
// Two things say whether they fit: the page's own work (done), and refreshes missed, all there is to see of a slow graphics
// card. So the refresh's own length is worked out from
// the calls themselves, and frames held for whole refreshes: a plain "10 ms since the last" fell right on a 100 Hz
// screen's, where chance drew some and passed over others. Only when frames are drawn hangs on this: the race steps on
// by the clock (raceScreen.paced).

/** a frame is held at least this long (ms), but for a call's own jitter: between a 120 Hz screen's 8.3 and a 100 Hz one's 10 */
const LEAST = 9.2;
/** the refreshes the middle one is taken of, and those needed before it says anything (till then: 10 ms, as it was) */
const N = 31, FEW = 5;
/** longer than this (ms) is a tab come back to, or a page that stood still: it says nothing of the screen */
const GONE = 100;

/** The page's work may take this much of the time a frame would have, before fewer refreshes are tried (what the browser and
 * the graphics card do comes on top), and this much on average before it goes back */
const EASY = 0.6, FULL = 0.8;
/** frames in a row that must fit before a try, and what one that doesn't takes off them (one in fifty is let pass) */
const CALM = 120, UPSET = 40;
/** frames missed, each forgotten over FORGET frames, that send it back: three close together */
const MISSED = 2.2, FORGET = 40;
/** refreshes, and a bit for a call's own jitter, after which one has been missed */
const LATE = 1.6;
/** ms before another try, doubled up to LONGEST each time one didn't last LASTED */
const WAIT = 10000, LONGEST = 160000, LASTED = 30000;

/** the refreshes to hold a frame for, on a screen with one every T ms @param {number} T */
const holdOf = (T) => Math.max(1, Math.ceil(LEAST / T));

export class Pacer {
  constructor() {
    /** the refresh, ms (0: not known yet) */ this.T = 0;
    /** refreshes a frame is held for, and the most it is held for on this screen */ this.hold = 1; this.most = 1;
    /** frames that would have fitted in fewer refreshes */ this.calm = 0;
    /** frames missed lately; the page's work, ms, on average */ this.bad = 0; this.avg = 0;
    /** the last step to fewer; no other before; the wait after the next step back */
    this.upAt = -Infinity; this.notBefore = -Infinity; this.wait = WAIT;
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
    // (while every one is drawn on a fast screen, a long one is a frame missed: were it taken for the screen's, a slow machine's
    // 120 Hz would pass for 60)
    const missed = !this.skipped && gap > LATE * this.T;
    if (gap > 1 && gap < GONE && (this.skipped || (this.dry > (this.hold > 1 ? 2 * N : 4) && !(missed && this.hold === 1 && this.most > 1)))) this.add(gap);
    if (missed && gap < GONE && gap > (this.hold - 0.5) * this.T) this.upset(); // (would have been late, held for one fewer)
    const since = now - this.last, { T, hold } = this, calls = ++this.calls;
    // held for one: every call, but for one hard on the heels of a late one. For more: that many calls, or fewer if the
    // time says some never came
    let least = T ? Math.min(LEAST, 0.75 * T) : 10;
    if (hold < this.most) least = 0.5 * T;
    if (hold > 1) least = (calls >= hold ? 0.75 * hold : hold - 0.4) * T;
    const go = since >= least;
    this.skipped = !go;
    if (go) {
      if (this.hold < this.most && since < GONE) this.judge(now, since);
      this.last = now; this.calls = 0; this.dry++;
    } else { this.passed++; this.dry = 0; }
    return go;
  }
  /** The frame due let go: what the page's own work on it took. (Never told, it stays at every second or third.)
   * @param {number} ms */
  done(ms) {
    const { T, hold } = this;
    this.avg += (ms - this.avg) / 8;
    if (hold < 2 || !T) return;
    if (ms > EASY * (hold - 1) * T) { this.upset(); return; }
    if (++this.calm < CALM || this.last < this.notBefore) return;
    this.hold--; this.calm = 0; this.bad = 0; this.upAt = this.last;
  }
  upset() { this.calm = Math.max(0, this.calm - UPSET); }
  /** a frame drawn with fewer refreshes than this screen's most: is it too much? @param {number} now @param {number} since */
  judge(now, since) {
    const { T, hold } = this;
    this.bad = Math.max(0, this.bad - 1 / FORGET) + (since > (hold - 1 + LATE) * T ? 1 : 0);
    if (this.bad < MISSED && this.avg < FULL * hold * T) return;
    if (now - this.upAt >= LASTED) this.wait = WAIT;
    this.notBefore = now + this.wait; this.wait = Math.min(LONGEST, this.wait * 2);
    this.hold++; this.calm = 0; this.bad = 0;
    this.n = 0; // (or the screen itself has slowed down: its refresh is worked out afresh, from calls passed over)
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
    if (!was || (holdOf(T * 0.96) === h && holdOf(T * 1.04) === h)) {
      if (h !== this.most) { this.most = this.hold = h; this.calm = 0; this.bad = 0; }
    }
  }
  /** for the speed report */
  text() {
    return `${this.T ? `${(1000 / this.T).toFixed(1)} a second seen, a frame held for ${this.hold}${this.most > 1 ? ` (at most ${this.most})` : ''}` : 'not measured yet'}. Passed over this race: ${this.passed}`;
  }
}
