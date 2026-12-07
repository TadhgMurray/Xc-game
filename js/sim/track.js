// The course as the race engine sees it: one entry per race metre for the ground, the
// gradient, the width, the cost of a metre and the pacing integral. Narrow sections box
// runners in; hills, mud, heat, wind and the bends change what a metre costs.

import { TERRAIN } from '../data/courses.js';
import { clamp, lerp, smooth } from '../util.js';
import { ovalOf, turnCost } from '../data/oval.js';
import { initLines, churnStrip, mudAtO, going } from './mudLines.js';

/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').Terrain} Terrain */
/** @typedef {import('./types.js').Feature} Feature */
/** @typedef {import('./types.js').Physiology} Physiology */
/** @typedef {import('./types.js').Wind} Wind */
/** @typedef {import('./plan.js').Plan} Plan */
/**
 * A run of one section in race metres.
 * @typedef {{ k: number, start: number, end: number, name: string, terrain: Terrain }} SectionRun
 */

const AIR = 0.035; // share of running cost that is air resistance at race pace, still air
// cross country is slower than the track before any hill or mud: uneven grass, footing,
// turns. Calibrated so championship winners land near real winning times.
const XC_BASE = 1.015;
// How exposed each surface is to the wind: open grass takes all of it, a wooded trail
// almost none, and stands shelter a track.
/** @type {Record<Terrain, number>} */
const EXPOSURE = { grass: 1, paved: 1, sand: 1, gravel: 0.85, mud: 0.9, dirt: 0.7, woods: 0.25, track: 0.6 };

/** @param {number} g grade @param {number} upK @param {number} downK */
export function gradeFactor(g, upK, downK) {
  if (g >= 0) return 1 + g * upK;
  const ge = g < -0.08 ? -0.08 - (g + 0.08) * 0.6 : g;
  return Math.max(0.84, 1 + ge * downK);
}

/** Elevation at lap metre p, eased between the keypoints. @param {Course} course @param {number} p */
function elevAtLap(course, p) {
  const e = course.elev;
  for (let k = 0; k < e.length - 1; k++) {
    const [x0, y0] = e[k], [x1, y1] = e[k + 1];
    if (p >= x0 && p <= x1) {
      const t = (p - x0) / (x1 - x0 || 1);
      return lerp(y0, y1, lerp(t, smooth(t), 0.65));
    }
  }
  return e[e.length - 1][1];
}

/** @param {Course} course @param {number} p */
function sectionAtLap(course, p) {
  for (let k = 0; k < course.s.length; k++) if (p >= course.s[k][0] && p < course.s[k][1]) return k;
  return course.s.length - 1;
}

/** @param {ArrayLike<number>} a @param {number} r */
function boxBlur(a, r) {
  const n = a.length, out = new Float32Array(n);
  let sum = 0, cnt = 0;
  for (let i = -r; i < n; i++) {
    const add = i + r;
    if (add < n) { sum += a[add]; cnt++; }
    const rem = i - r - 1;
    if (rem >= 0) { sum -= a[rem]; cnt--; }
    if (i >= 0) out[i] = sum / cnt;
  }
  return out;
}

export class Track {
  /** @param {Course} course @param {number} D race distance @param {{ startWidth?: number }} o */
  constructor(course, D, { startWidth = 40 } = {}) {
    this.course = course;
    this.D = Math.round(D);
    this.lap = course.lap;
    this.offset = (this.lap - (this.D % this.lap)) % this.lap;
    const N = this.D + 2;
    this.sec = new Uint8Array(N);
    /** @type {Terrain[]} */
    this.terr = new Array(N);
    this.mudness = new Float32Array(N);
    this.churnCap = new Float32Array(N); // how much worse the ground here can get as the field cuts it up
    this.tcost = new Float32Array(N);
    // weather.js: how much a wetter day softens each metre, how wet the ground is against an
    // ordinary day here, and the cost of rain or snow itself (all neutral until the weather says)
    this.soak = new Float32Array(N); this.wet = 0; this.wxK = 1;
    const { elev, width } = this.ground(N);
    this.elev = boxBlur(elev, 14);
    this.chute = 10; // the finish funnels into a chute about 10 m wide over the last 200 m
    this.width = this.funnel(boxBlur(width, 20), startWidth); // courses funnel over ~40 m, not in a stride
    // narrowest point in the next 45 m: runners start funnelling in before a narrowing
    this.wAhead = new Float32Array(N);
    for (let i = 0; i < N; i++) { let m = this.width[i]; for (let j = 1; j <= 45 && i + j < N; j++) m = Math.min(m,
        this.width[i + j]); this.wAhead[i] = m; }
    this.grade = new Float32Array(N);
    for (let i = 0; i < N; i++) this.grade[i] =
        clamp((this.elev[Math.min(N - 1, i + 6)] - this.elev[Math.max(0, i - 6)]) / 12, -0.3, 0.3);
    this.obst = new Float32Array(N).fill(1);
    /** @type {Feature[]} obstacles and features in race metres */
    this.features = this.placeFeatures(N);
    this.heat = course.temp > 18 ? 1 + (course.temp - 18) * 0.004 : 1;
    /** @type {Float32Array|null} */
    this.detour = null; // a steeple's water-jump detour: what a metre of the oval is worth there
    this.curv = new Float32Array(N); this.bendAhead = new Float32Array(N);
    this.head = new Float32Array(N); this.draftK = new Float32Array(N).fill(1 - 0.75 * AIR);
    /** @type {Wind|null} */
    this.wind = null;
    /** @type {Float32Array|null} */ this.tcost0 = null;
    /** @type {Float32Array|null} */ this.mud0 = null;
    /** @type {Float32Array|null} */ this.passes = null;
    // equivalent-distance integral for a reference runner (used for AI pacing)
    this.E = new Float32Array(N);
    this.refreshE();
    this.sections = this.sectionRuns(N);
    this.minE = Math.min(...this.elev); this.maxE = Math.max(...this.elev);
    this.lines = initLines(this.churnCap, this.lap); // mud lines: strips across the course that churn on their own
  }
  /**
   * Each metre's ground from the course's sections: the going, how far it can churn, its cost;
   * the raw elevation and width to smooth.
   * @param {number} N
   */
  ground(N) {
    const course = this.course, lap = this.lap;
    const elev = new Float32Array(N), width = new Float32Array(N);
    const rain = course.weather === 'rain' || course.weather === 'drizzle' ? 0.12 : 0;
    for (let i = 0; i < N; i++) {
      const p = (this.offset + i) % lap, k = sectionAtLap(course, p), sx = course.s[k], T = TERRAIN[sx[3]];
      elev[i] = elevAtLap(course, p);
      this.sec[i] = k; this.terr[i] = sx[3]; width[i] = sx[4];
      const soft = T.mudBase > 0 && !T.track;
      this.mudness[i] = clamp(course.mud * T.mudBase + (T.mudBase > 0 ? rain : 0), 0, 1);
      this.churnCap[i] = soft ? clamp((course.mud + rain) * 0.6, 0, 0.45) * Math.min(1, T.mudBase * 2) : 0;
      // the course is calibrated to real races, which were run on ground the field cut up:
      // start it a little firmer, so churning shifts the cost onto later laps and the back
      // of the field rather than slowing everyone
      this.mudness[i] = Math.max(0, this.mudness[i] - this.churnCap[i] * 0.45);
      this.tcost[i] = T.cost * (T.track ? 1 : XC_BASE) * (course.rough ?? 1); // rough: tussocks and plough
      if (course.oval) this.tcost[i] *= turnCost(ovalOf(course), p); // a 200 m oval's tight turns
      this.soak[i] = soft ? Math.min(1, T.mudBase * 1.2) : 0;
    }
    return { elev, width };
  }
  /**
   * Wide at the start, the field's own width, and a chute at the finish.
   * @param {Float32Array} w @param {number} startWidth
   */
  funnel(w, startWidth) {
    const N = w.length, sw = Math.max(startWidth, w[0]);
    for (let i = 0; i < Math.min(N, 520); i++) w[i] = Math.max(w[i], lerp(sw, w[i], smooth(i / 520)));
    for (let i = Math.max(0, this.D - 200); i < N; i++) {
      w[i] = lerp(w[i], Math.min(w[i], this.chute), smooth(clamp((i - (this.D - 200)) / 170, 0, 1)));
    }
    return w;
  }
  /** Every lap's features in race metres; hay bales and water slow the metres they're on. @param {number} N */
  placeFeatures(N) {
    const lap = this.lap, nl = Math.ceil((this.offset + this.D) / lap) + 1, out = [];
    /** @param {number} a @param {number} b @param {number} k */
    const mark = (a, b, k) => { for (let i = Math.max(0, Math.floor(a)); i <= b && i < N; i++) this.obst[i] = k; };
    for (const f of this.course.features) {
      for (let k = 0; k < nl; k++) {
        const at = f.at - this.offset + k * lap;
        if (at < -50 || at > this.D + 50) continue;
        out.push({ ...f, at });
        if (f.type === 'hay') mark(at - 1.2, at + 1.2, 1.45);
        if (f.type === 'water') mark(at, at + (f.len ?? 15), 1.22);
      }
    }
    return out;
  }
  /** The sections as runs of race metres. @param {number} N @returns {SectionRun[]} */
  sectionRuns(N) {
    /** @type {SectionRun[]} */
    const runs = [];
    for (let i = 0; i < N; i++) {
      const k = this.sec[i], cur = runs.at(-1);
      if (cur?.k === k) continue;
      if (cur) cur.end = i;
      runs.push({ k, start: i, end: N - 1, name: this.course.s[k][2], terrain: this.course.s[k][3] });
    }
    runs[runs.length - 1].end = this.D;
    return runs.filter((x) => x.start < this.D);
  }
  /** @param {number} s */
  idx(s) { return clamp(Math.floor(s), 0, this.D + 1); }
  /** The going underfoot: the course's mud, what the field has churned, and today's rain. @param {number} i */
  mudAt(i) { return this.wet ? clamp(this.mudness[i] + this.soak[i] * this.wet, 0, 1.25) : this.mudness[i]; }
  /**
   * For drawing: { o, rut, firm }, where the churned line runs and the going on it and beside
   * it, or null where the ground has no strips (then mudAt is the going everywhere).
   * @param {number} i
   */
  goingAt(i) { return going(this, i); }
  /** @param {number} i */
  costRef(i) {
    return gradeFactor(this.grade[i], 3.2, 2.2) * this.tcost[i] * (1 + this.mudAt(i) * 0.13) * this.heat * this.obst[i]
      * this.wxK;
  }
  /**
   * What a metre costs this runner, o metres right of the middle (the mud lines), against flat grass.
   * @param {number} s @param {Physiology} ph @param {number} [o]
   */
  cost(s, ph, o) {
    const i = this.idx(s), mud = o == null || !this.lines ? this.mudAt(i) : mudAtO(this, i, o);
    return gradeFactor(this.grade[i], ph.upK, ph.downK) * this.tcost[i] * (1 + mud * ph.mudK) * this.heat * this.obst[i]
      * this.wxK;
  }
  /** The pacing integral, after the weather changes the going. */
  refreshE() { for (let i = 1; i < this.E.length; i++) this.E[i] = this.E[i - 1] + this.costRef(i - 1); }
  /** @param {ArrayLike<number>} a @param {number} s */
  lerpAt(a, s) {
    const i = clamp(Math.floor(s), 0, this.D), f = clamp(s - i, 0, 1);
    return lerp(a[i], a[Math.min(i + 1, this.D + 1)], f);
  }
  /** @param {number} s */
  elevAt(s) { return this.lerpAt(this.elev, s); }
  /** @param {number} s */
  widthAt(s) { return this.lerpAt(this.width, s); }
  /** @param {number} s */
  aheadWidth(s) { return this.wAhead[this.idx(s)]; }
  /**
   * Signed curvature per race metre (left bends positive), and the average over the next
   * 40 m: what a runner looking ahead for the inside line sees coming.
   * @param {Plan} plan
   */
  setBends(plan) {
    const N = this.D + 2;
    for (let i = 0; i < N; i++) this.curv[i] = plan.K[(this.offset + i) % this.lap | 0];
    let sum = 0;
    for (let i = N - 1; i >= 0; i--) {
      sum += this.curv[i];
      if (i + 40 < N) sum -= this.curv[i + 40];
      this.bendAhead[i] = sum / 40;
    }
  }
  /**
   * How much ground a metre along the centre line covers for someone `off` metres to its
   * right: less on the inside of a bend, more on the outside. (Damped and capped: on a wide
   * field nobody runs the very edge, and the tapes are set so a tight line is worth seconds.)
   * @param {number} s @param {number} off
   */
  lineFactor(s, off) {
    const i = this.idx(s), d = this.detour?.[i];
    if (d) return d;
    return clamp(1 + this.curv[i] * clamp(off, -8, 8) * 0.6, 0.88, 1.12);
  }
  /** @param {number} s */
  sectionAt(s) { return this.sections.find((x) => s >= x.start && s < x.end) ??
      this.sections[this.sections.length - 1]; }
  /** @param {number} s */
  nextSection(s) { return this.sections[this.sections.indexOf(this.sectionAt(s)) + 1] ?? null; }
  /** @param {number} s */
  lapPos(s) { return (this.offset + clamp(s, 0, this.D)) % this.lap; }
  /**
   * Evolving mud: every runner who crosses a metre of soft ground cuts it up a little more,
   * and it saturates after a few hundred pairs of spikes. On a lapped course the same ground
   * comes round again, so later laps run heavier than the first.
   * @param {number} a from @param {number} b to @param {number} [o] metres right of the middle
   */
  churn(a, b, o) {
    const mud0 = (this.mud0 ??= Float32Array.from(this.mudness));
    const passes = (this.passes ??= new Float32Array(Math.ceil(this.lap) + 1));
    const N = this.mudness.length, lap = Math.round(this.lap), wet = this.wet;
    for (let m = Math.max(0, Math.floor(a) + 1), e = Math.min(this.D, Math.floor(b)); m <= e; m++) {
      if (!this.churnCap[m]) continue;
      // rain makes it go faster
      const p = (this.offset + m) % lap, n = ++passes[p], x =
          1 - Math.exp((-n / 300) * (wet > 0 ? 1 + 1.5 * Math.min(1, wet) : 1));
      const cw = wet > 0 ? 1 + 0.8 * wet : 1; // and deeper
      for (let i = (((p - this.offset) % lap) + lap) % lap; i < N; i += lap) this.mudness[i] = Math.min(1,
          mud0[i] + this.churnCap[i] * x * cw);
      if (this.lines && o != null) churnStrip(this, this.lines, m, o);
    }
  }
  /**
   * Wind: a headwind costs the runner at the front more, and makes a draft worth more.
   * head[i] is the headwind (m/s, negative for a tailwind) along the course at i.
   * @param {Plan} plan @param {Wind|null} wind
   */
  setWind(plan, wind) {
    this.wind = wind;
    // the wind can change mid-race (weather.js): always start again from the still-air costs
    const t0 = (this.tcost0 ??= Float32Array.from(this.tcost));
    this.tcost.set(t0);
    this.head.fill(0); this.draftK.fill(1 - 0.75 * AIR);
    if (wind && wind.speed >= 0.2) {
      const wx = Math.cos(wind.to), wy = Math.sin(wind.to), v = 5;
      for (let i = 0; i < this.D + 2; i++) {
        const p = (this.offset + i) % this.lap | 0, tx = plan.TX[p], ty = plan.TY[p], L = Math.hypot(tx, ty) || 1;
        const expo = EXPOSURE[this.terr[i]] * (this.width[i] > 12 ? 1 : 0.85);
        const h = clamp((-(wx * tx + wy * ty) / L) * wind.speed * expo, -v * 0.6, v);
        this.head[i] = h;
        const q = ((v + h) / v) ** 2, solo = 1 + AIR * (q - 1);
        this.tcost[i] = t0[i] * solo;
        this.draftK[i] = (solo - 0.75 * AIR * q) / solo;
      }
    }
    this.refreshE();
  }
}
