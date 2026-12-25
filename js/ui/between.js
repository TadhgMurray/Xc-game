// An online race goes a tenth of a second at a time, so that it's the same on every machine, and there are six frames in
// that at 1x: everyone stood still for five of them and jumped on the sixth. So the picture is drawn between the last two
// ticks: each runner is put part of the way from the one to the other while it's drawn, and back where they are after.
// The race itself, what is sent of it and its checksums never see it.

/** @typedef {{ runners: { s: number, l: number }[], done: boolean }} Moved what is used of a race */

/** nobody runs this far in a tick, m: they were put there (a guest caught up with the host's race) */
const FAR = 3;

export class Between {
  /** @param {Moved} race */
  constructor(race) {
    const n = race.runners.length * 2;
    this.race = race; this.had = false; this.on = false;
    /** where each was before the last tick, and where they are: s and l in turn */
    this.was = new Float64Array(n); this.is = new Float64Array(n);
  }
  /** just before a tick */
  tick() {
    const { was, race } = this;
    for (let i = 0, k = 0; i < race.runners.length; i++) { const r = race.runners[i]; was[k++] = r.s; was[k++] = r.l; }
    this.had = true;
  }
  /** for the drawing: each part u of the way from there @param {number} u 0 to 1 */
  put(u) {
    const { was, is, race } = this;
    if (!this.had || this.on || race.done || u >= 1) return;
    this.on = true;
    for (let i = 0, k = 0; i < race.runners.length; i++, k += 2) {
      const r = race.runners[i], s = is[k] = r.s, l = is[k + 1] = r.l;
      if (Math.abs(s - was[k]) > FAR) continue;
      r.s = was[k] + (s - was[k]) * u; r.l = was[k + 1] + (l - was[k + 1]) * u;
    }
  }
  /** and back, to the last digit */
  back() {
    if (!this.on) return;
    const { is, race } = this;
    this.on = false;
    for (let i = 0, k = 0; i < race.runners.length; i++) { const r = race.runners[i]; r.s = is[k++]; r.l = is[k++]; }
  }
}
