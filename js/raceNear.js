// Whose feet are picked out of the field for raceReal.js: the few nearest, each on a channel of their own that's made once and used again.

/** @typedef {import('./sim/race.js').Race} Race */
/** @typedef {Race['runners'][number]} Runner */
/** @typedef {{ g: GainNode, f: BiquadFilterNode, who: Runner | null, half: number, n: number, back: boolean, near: boolean, at: number[] }} Strip a
 * channel: how loud, how far left or right, how dull */
/** @typedef {{ ac: AudioContext, strip: (to: AudioNode) => Strip, place: (s: Strip, v: number, pan: number, cut: number, now: boolean) => void }} Kit */

/** the nearest runners around the one we follow, each on a channel: who they are is looked at ten times a second, their feet every
 * frame. One who is closing from behind counts as nearer than they are */
export class Near {
  /** @param {Kit} kit @param {AudioNode} to @param {{ n?: number, reach?: number, vol?: number }} [o] */
  constructor(kit, to, { n = 8, reach = 14, vol = 1 } = {}) {
    this.kit = kit; this.n = n; this.reach = reach; this.vol = vol; this.t = 1; /** seen from the side: ahead is to the right */ this.side = false;
    this.strips = Array.from({ length: n }, () => kit.strip(to));
    /** the nearest, nearest first, and how near each counts as @type {(Runner | null)[]} */ this.who = new Array(n).fill(null); this.key = new Float64Array(n); this.count = 0;
  }
  /** @param {Race} race @param {Runner} f */
  look(race, f) {
    const { who, key, n, reach } = this; let c = 0;
    for (const r of race.runners) {
      const ds = r.s - f.s; if (ds > reach || ds < -reach || r === f || r.done || r.v < 0.5) continue;
      const dl = r.l - f.l, k = Math.sqrt(ds * ds + dl * dl) - (ds < 0 ? 1 + 4 * closing(r, f) : 0);
      if (c === n && k >= key[c - 1]) continue;
      let i = c < n ? c++ : c - 1; while (i > 0 && key[i - 1] > k) { key[i] = key[i - 1]; who[i] = who[i - 1]; i--; }
      key[i] = k; who[i] = r;
    }
    this.count = c;
    for (const s of this.strips) if (s.who) { let on = false; for (let i = 0; i < c; i++) if (who[i] === s.who) on = true; if (!on) { s.who = null; s.g.gain.setTargetAtTime(0, this.kit.ac.currentTime, 0.05); } }
    for (let i = 0; i < c; i++) {
      const r = /** @type {Runner} */ (who[i]); /** @type {Strip | null} */ let s = null; /** @type {Strip | null} */ let free = null; for (const x of this.strips) if (x.who === r) s = x; else if (!x.who) free ??= x;
      const fresh = !s; s ??= free; if (!s) continue;
      if (fresh) { s.who = r; s.half = Math.floor(r.phase / Math.PI); s.n = 0; }
      const ds = r.s - f.s, dl = r.l - f.l, d = Math.sqrt(ds * ds + dl * dl), back = ds < -0.5;
      s.back = back; s.near = d < 5;
      const v = (this.vol * (1 + 0.5 * (ds < 0 ? closing(r, f) : 0))) / (1 + (d / 2.6) ** 1.6);
      if (this.side) { this.kit.place(s, v, (ds / Math.sqrt(ds * ds + 9)) * 0.9, 15000 / (1 + d / 9), fresh); continue; }
      // (level with you: right at your shoulder, hard over; far ahead or behind: come in to the middle)
      this.kit.place(s, v, (dl / Math.sqrt(dl * dl + ds * ds * 0.2 + 0.49)) * 0.92, back ? 5200 / (1 - ds / 5) : 15000 / (1 + Math.max(0, ds) / 9), fresh);
    }
  }
  /** nobody: every channel let go */
  hush() { for (const s of this.strips) if (s.who) { s.who = null; s.g.gain.setTargetAtTime(0, this.kit.ac.currentTime, 0.05); } this.t = 1; }
  /** @param {Race} race @param {Runner} f @param {number} dt @param {number} speed at three times and up nobody is picked out, as in the
   * game now: sped up, their feet would be a clatter @param {(r: Runner, s: Strip) => void} step someone near put a foot down */
  frame(race, f, dt, speed, step) {
    if (speed >= 3) { this.hush(); return; }
    if ((this.t += dt) >= 0.1) { this.t = 0; this.look(race, f); }
    for (const s of this.strips) { const r = s.who; if (!r) continue; const h = Math.floor(r.phase / Math.PI); if (h !== s.half) { s.half = h; s.n++; step(r, s); } }
  }
}
const closing = (/** @type {Runner} */ r, /** @type {Runner} */ f) => Math.max(0, Math.min(1, (r.v - f.v) / 0.4));
