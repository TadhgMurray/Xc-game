// The FPS counter's 1% low: how fast the slowest hundredth of the last frames came. The average hides a hitch, and
// a hitch is what one feels.

/** how many of the last frames it looks at (ten seconds at 60 a second), and the fewest it says anything of */
const LAST = 600, FEWEST = 100;

export class Lows {
  constructor() { this.ms = new Float64Array(LAST); this.n = 0; this.at = 0; }
  /** a frame begun @param {number} now ms */
  add(now) {
    const d = now - this.at;
    // (a tab left and come back to, or a pause of a second, is no frame)
    if (this.at && d > 0 && d < 1000) this.ms[this.n++ % LAST] = d;
    this.at = now;
  }
  /** frames a second at the slowest hundredth of the last frames, or null: too few yet @returns {number | null} */
  low() {
    const n = Math.min(this.n, LAST);
    if (n < FEWEST) return null;
    const s = this.ms.slice(0, n).sort(), k = Math.floor(n / 100);
    let t = 0;
    for (let i = n - k; i < n; i++) t += s[i];
    return Math.round((1000 * k) / t);
  }
  /** as the counter shows it */
  text() { const l = this.low(); return l == null ? '' : ` · 1% low ${l}`; }
}
