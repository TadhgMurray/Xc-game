// The course as the race engine sees it: one entry per race meter for the ground, the
// gradient, the width, the cost of a meter and the pacing integral. Narrow sections box
// runners in; hills, mud, heat, wind and the bends change what a meter costs.

import { TERRAIN } from '../data/courses.js';
import { clamp, lerp, smooth } from '../util.js';
import { ALONG_ROADS } from '../data/alongRoads.js';
import { ovalOf, turnCost } from '../data/oval.js';
import { wayAt } from './plan.js';
import { initLines, churnStrip, mudAtO, going } from './mudLines.js';

/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').Terrain} Terrain */
/** @typedef {import('./types.js').Feature} Feature */
/** @typedef {import('./types.js').Physiology} Physiology */
/** @typedef {import('./types.js').Wind} Wind */
/** @typedef {import('./plan.js').Plan} Plan */
/**
 * A run of one section in race meters.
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

/** the elevation last asked about, whether its keypoints are in order, and the stretch the answer was in */
let lastE = /** @type {Course['elev'] | null} */ (null), inOrder = false, lastK = 0;
/**
 * Elevation at lap meter p, eased between the keypoints. (Asked for meter after meter: the search goes on from the last
 * stretch, where p is past its start and so past every stretch before it.) @param {Course} course @param {number} p
 */
export function elevAtLap(course, p) {
  const e = course.elev;
  if (e !== lastE) { lastE = e; lastK = 0; inOrder = e.every((x, i) => !i || x[0] >= e[i - 1][0]); }
  for (let k = inOrder && lastK < e.length && p > e[lastK][0] ? lastK : 0; k < e.length - 1; k++) {
    const x0 = e[k][0], x1 = e[k + 1][0];
    if (p >= x0 && p <= x1) {
      lastK = k;
      const t = (p - x0) / (x1 - x0 || 1);
      return lerp(e[k][1], e[k + 1][1], lerp(t, smooth(t), 0.65));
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

const EXP_300 = new Float64Array(2048);
for (let i = 0; i < 2048; i++) EXP_300[i] = 1 - Math.exp(-i / 300);

/** @typedef {{ sec: Uint8Array, terr: Terrain[], mudness: Float32Array, churnCap: Float32Array, tcost: Float32Array,
 *   soak: Float32Array, elev: Float32Array, width: Float32Array, wAhead: Float32Array, grade: Float32Array,
 *   obst: Float32Array, features: Feature[], sections: SectionRun[], minE: number, maxE: number, hasChurn: boolean }} TrackBase */
/**
 * Built track bases, by course geometry (its sections array: a copy of a course with the same
 * layout shares it) and then by everything else the base is built from. A course made from
 * another (a fieldhouse from a banked arena, a venue) with different sections, elevation,
 * features or oval misses, and so does a change of weather or going.
 * @type {WeakMap<object, Map<string, TrackBase & { src: (object | undefined)[] }>>}
 */
const TRACK_CACHE = new WeakMap();

/** cost()'s own costIn */ const COST = new Float64Array(3);

export class Track {
  /** @param {Course} course @param {number} D race distance @param {{ startWidth?: number }} o */
  constructor(course, D, { startWidth = 40 } = {}) {
    this.course = course;
    this.D = Math.round(D);
    this.D1 = this.D + 1;
    this.lap = course.lap;
    this.lapI = Math.round(this.lap);
    this.offset = (this.lap - (this.D % this.lap)) % this.lap;
    /** the way from one lap to the next (plan.js Link), in a race that has one */
    this.link = course.link && this.D > this.lap ? course.link : null;
    const N = this.D + 2;
    this.chute = 10; // the finish funnels into a chute about 10 m wide over the last 200 m
    this.wet = 0; this.wxK = 1;
    this.heat = course.temp > 18 ? 1 + (course.temp - 18) * 0.004 : 1;
    /** @type {Float32Array|null} */
    this.detour = null; // a steeple's water-jump detour: what a meter of the oval is worth there
    this.curv = new Float32Array(N); this.bendAhead = new Float32Array(N);
    this.head = new Float32Array(N); this.draftK = new Float32Array(N).fill(1 - 0.75 * AIR);
    /** @type {Wind|null} */
    this.wind = null;
    /** @type {Float32Array|null} */ this.tcost0 = null;
    /** @type {{ plan: Plan, a: Float64Array } | null} */ this._windOn = null;
    /** @type {Float32Array|null} */ this.mud0 = null;
    /** @type {Float32Array|null} */ this.passes = null;
    /** @type {import('./climbs.js').Climb[]|null} */ this._climbs = null;

    const key = [this.D, Math.round(startWidth * 100), course.lap, course.weather, course.mud, course.rough ?? 1, course.funnel ?? 520,
      course.oval ? JSON.stringify(course.oval) : ''].join(':');
    let byKey = TRACK_CACHE.get(course.s);
    if (!byKey) TRACK_CACHE.set(course.s, (byKey = new Map()));
    let base = byKey.get(key);
    if (base && (base.src[0] !== course.elev || base.src[1] !== course.features || base.src[2] !== course.link)) base = undefined;
    if (!base) {
      this.sec = new Uint8Array(N);
      /** @type {Terrain[]} */
      this.terr = new Array(N);
      this.mudness = new Float32Array(N);
      this.churnCap = new Float32Array(N);
      this.tcost = new Float32Array(N);
      this.soak = new Float32Array(N);
      const { elev, width } = this.ground(N);
      this.elev = boxBlur(elev, 14);
      this.width = this.funnel(boxBlur(width, 20), startWidth);
      this.wAhead = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        let m = this.width[i];
        const end = i + 45 < N ? i + 45 : N - 1;
        for (let j = i + 1; j <= end; j++) if (this.width[j] < m) m = this.width[j];
        this.wAhead[i] = m;
      }
      this.grade = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        this.grade[i] = clamp((this.elev[i + 6 < N ? i + 6 : N - 1] - this.elev[i > 6 ? i - 6 : 0]) / 12, -0.3, 0.3);
      }
      this.obst = new Float32Array(N).fill(1);
      /** @type {Feature[]} obstacles and features in race meters */
      this.features = this.placeFeatures(N);
      this.sections = this.sectionRuns(N);
      let minE = Infinity, maxE = -Infinity;
      for (let i = 0; i < N; i++) {
        const e = this.elev[i];
        if (e < minE) minE = e;
        if (e > maxE) maxE = e;
      }
      this.minE = minE; this.maxE = maxE;
      let hasChurn = false;
      for (let i = 0; i < N; i++) if (this.churnCap[i] > 0) { hasChurn = true; break; }
      base = {
        sec: this.sec, terr: this.terr, mudness: Float32Array.from(this.mudness), churnCap: this.churnCap,
        tcost: Float32Array.from(this.tcost), soak: this.soak, elev: this.elev, width: this.width,
        wAhead: this.wAhead, grade: this.grade, obst: this.obst, features: this.features, sections: this.sections,
        minE, maxE, hasChurn, src: [course.elev, course.features, course.link],
      };
      if (byKey.size > 32) byKey.clear();
      byKey.set(key, base);
    } else {
      // a cached base: the read-only arrays shared, the ones a race changes copied. (In the order they are made above: in
      // another, the browser takes the two for different kinds of thing, and code made fast for one is thrown away at the other)
      this.sec = base.sec; this.terr = base.terr; this.mudness = Float32Array.from(base.mudness); this.churnCap = base.churnCap;
      this.tcost = Float32Array.from(base.tcost); this.soak = base.soak;
      this.elev = base.elev; this.width = base.width; this.wAhead = base.wAhead; this.grade = base.grade;
      this.obst = base.obst; this.features = base.features; this.sections = base.sections;
      this.minE = base.minE; this.maxE = base.maxE;
    }
    // equivalent-distance integral for a reference runner (used for AI pacing)
    this.E = new Float32Array(N);
    this.refreshE();
    this.lines = base.hasChurn ? initLines(this.churnCap, this.lap) : null;
    /** each race meter's place on the lap (worked out for every runner's every step, the remainders cost more than the rest) */
    this.lapAt = this.lapMeters(N);
  }

  /** @param {number} N */
  lapMeters(N) {
    const lap = this.lapI || Math.round(this.lap), off = this.offset, a = Number.isInteger(off) ? new Int32Array(N) : new Float64Array(N), same = this.course.route?.same;
    if (same) { for (let i = 0; i < N; i++) a[i] = same[Math.min(i, this.D)]; return a; } // (a real route: where that ground was first run)
    for (let i = 0; i < N; i++) a[i] = (((off + i) % lap) + lap) % lap;
    return a;
  }
  /**
   * Each meter's ground from the course's sections: the going, how far it can churn, its cost;
   * the raw elevation and width to smooth.
   * @param {number} N
   */
  ground(N) {
    const course = this.course, lap = this.lap;
    const elev = new Float32Array(N), width = new Float32Array(N);
    const rain = course.weather === 'rain' || course.weather === 'drizzle' ? 0.12 : 0;
    const ov = course.oval ? ovalOf(course) : null, link = this.link;
    // the last meters are the finish's, not the next lap's start's, where that is a hill lower (Parliament Hill, 13 m). At the others the
    // two are within a few meters, and their races stay the same to the last bit.
    const top = course.elev[course.elev.length - 1][1], apart = Math.abs(top - course.elev[0][1]) > 8;
    const ease = course.ease, of = course.route?.of;
    const e0 = link ? elevAtLap(course, lap - link.out) : 0, e1 = link ? elevAtLap(course, link.back) : 0;
    for (let i = 0; i < N; i++) {
      const p = (this.offset + i) % lap, q = this.linkAt(i), k = link && q >= 0 ? course.s.length : sectionAtLap(course, p);
      // (from one lap to the next: evenly up or down, on its own ground)
      const terr = link && q >= 0 ? link.terr : course.s[k][3], T = TERRAIN[terr];
      elev[i] = link && q >= 0 ? lerp(e0, e1, q / (link.out + link.back)) : apart && i >= this.D && p < 2 ? top : elevAtLap(course, p);
      this.sec[i] = k; this.terr[i] = terr; width[i] = link && q >= 0 ? link.w : course.s[k][4];
      const soft = T.mudBase > 0 && !T.track;
      this.mudness[i] = clamp(course.mud * T.mudBase + (T.mudBase > 0 ? rain : 0), 0, 1);
      this.churnCap[i] = soft ? clamp((course.mud + rain) * 0.6, 0, 0.45) * Math.min(1, T.mudBase * 2) : 0;
      // the course is calibrated to real races, which were run on ground the field cut up:
      // start it a little firmer, so churning shifts the cost onto later laps and the back
      // of the field rather than slowing everyone
      this.mudness[i] = Math.max(0, this.mudness[i] - this.churnCap[i] * 0.45);
      this.tcost[i] = T.cost * (T.track ? 1 : XC_BASE) * (course.rough ?? 1); // rough: tussocks and plow
      if (ov) this.tcost[i] *= turnCost(ov, p); // a 200 m oval's tight turns
      if (ease) { const at = of ? of[Math.min(i, this.D)] : p; if (at >= ease[0] && at < ease[1]) this.tcost[i] *= ease[2]; }
      this.soak[i] = soft ? Math.min(1, T.mudBase * 1.2) : 0;
    }
    return { elev, width };
  }
  /**
   * Wide at the start, the field's own width, and a chute at the finish.
   * @param {Float32Array} w @param {number} startWidth
   */
  funnel(w, startWidth) {
    // (a course whose start runs straight into a trail says how soon: the funnel narrows to the trail by then)
    const N = w.length, sw = Math.max(startWidth, w[0]), FL = this.course.funnel ?? 520;
    for (let i = 0; i < Math.min(N, FL); i++) w[i] = Math.max(w[i], lerp(sw, w[i], smooth(i / FL)));
    for (let i = Math.max(0, this.D - 200); i < N; i++) {
      w[i] = lerp(w[i], Math.min(w[i], this.chute), smooth(clamp((i - (this.D - 200)) / 170, 0, 1)));
    }
    return w;
  }
  /** Every lap's features in race meters; hay bales and water slow the meters they're on. @param {number} N */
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
  /** The sections as runs of race meters. @param {number} N @returns {SectionRun[]} */
  sectionRuns(N) {
    /** @type {SectionRun[]} */
    const runs = [];
    for (let i = 0; i < N; i++) {
      const k = this.sec[i], cur = runs.at(-1);
      if (cur?.k === k) continue;
      if (cur) cur.end = i;
      runs.push({ k, start: i, end: N - 1, name: this.course.s[k]?.[2] ?? 'Around to the Next Lap', terrain: this.terr[i] });
    }
    runs[runs.length - 1].end = this.D;
    return runs.filter((x) => x.start < this.D);
  }
  /**
   * How far along the link race meter s is (m), or -1: on the lap itself, as all of it is before the link and after, and the start of a
   * race that starts where the lap does and the end of the last lap are. @param {number} s
   */
  linkAt(s) {
    const l = this.link;
    if (!l || s < 0 || s >= this.D - l.out) return -1;
    const p = (this.offset + s) % this.lap, a = this.lap - l.out;
    if (p >= a) return p - a;
    return p < l.back && s > p ? p + l.out : -1;
  }
  /** @param {number} s */
  idx(s) { return (s <= 0 ? 0 : Math.min(this.D1, s | 0)); }
  /** The going underfoot: the course's mud, what the field has churned, and today's rain. @param {number} i */
  mudAt(i) {
    const m = this.mudness[i];
    if (!this.wet) return m;
    const v = m + this.soak[i] * this.wet;
    return Math.min(1.25, Math.max(0, v));
  }
  /**
   * For drawing: { o, rut, firm }, where the churned line runs and the going on it and beside
   * it, or null where the ground has no strips (then mudAt is the going everywhere).
   * @param {number} i @param {{ o: number | null, k: number, rut: number, firm: number }} [out] written over with it, if given
   */
  goingAt(i, out) { return going(this, i, out); }
  /** @param {number} i */
  costRef(i) {
    const g = this.grade[i];
    let gf;
    if (g >= 0) gf = 1 + g * 3.2;
    else {
      const ge = g < -0.08 ? -0.08 - (g + 0.08) * 0.6 : g;
      gf = 1 + ge * 2.2;
      if (gf < 0.84) gf = 0.84;
    }
    return gf * this.tcost[i] * (1 + this.mudAt(i) * 0.13) * this.heat * this.obst[i] * this.wxK;
  }
  /**
   * What a meter costs this runner, o meters right of the middle (the mud lines), against flat grass.
   * @param {number} s @param {Physiology} ph @param {number} [o]
   */
  cost(s, ph, o) { COST[0] = s; COST[1] = o ?? NaN; this.costIn(COST, ph); return COST[2]; }
  /** cost() of A[0], ph, A[1] (NaN: no matter where across), put in A[2]: a runner's every step asks, and a number given or got back is
   * an object made @param {Float64Array} A @param {Physiology} ph */
  costIn(A, ph) {
    const s = A[0], i = (s <= 0 ? 0 : Math.min(this.D1, s | 0));
    let mud = this.mudness[i];
    if (this.lines && A[1] === A[1] && this.churnCap[i]) mud = mudAtO(this, i, A[1]);
    else if (this.wet) mud = this.mudAt(i);
    const g = this.grade[i];
    let gf;
    if (g >= 0) gf = 1 + g * ph.upK;
    else {
      const ge = g < -0.08 ? -0.08 - (g + 0.08) * 0.6 : g;
      gf = 1 + ge * ph.downK;
      if (gf < 0.84) gf = 0.84;
    }
    A[2] = gf * this.tcost[i] * (1 + mud * ph.mudK) * this.heat * this.obst[i] * this.wxK;
  }
  /** The pacing integral, after the weather changes the going. */
  refreshE() {
    const E = this.E, n = E.length, grade = this.grade, tcost = this.tcost, obst = this.obst;
    const mudness = this.mudness, soak = this.soak, wet = this.wet, hw = this.heat * this.wxK;
    for (let i = 1; i < n; i++) {
      const k = i - 1, g = grade[k];
      let gf;
      if (g >= 0) gf = 1 + g * 3.2;
      else {
        const ge = g < -0.08 ? -0.08 - (g + 0.08) * 0.6 : g;
        gf = 1 + ge * 2.2;
        if (gf < 0.84) gf = 0.84;
      }
      let m = mudness[k];
      if (wet) { m += soak[k] * wet; if (m < 0) m = 0; else if (m > 1.25) m = 1.25; }
      E[i] = E[k] + gf * tcost[k] * (1 + m * 0.13) * obst[k] * hw;
    }
  }
  /** @param {ArrayLike<number>} a @param {number} s */
  lerpAt(a, s) {
    const D = this.D;
    if (s <= 0) return a[0];
    if (s >= D) {
      const f = s - D;
      return f >= 1 ? a[this.D1] : a[D] + (a[this.D1] - a[D]) * f;
    }
    const i = s | 0;
    return a[i] + (a[i + 1] - a[i]) * (s - i);
  }
  /** @param {number} s */
  elevAt(s) { return this.lerpAt(this.elev, s); }
  /** @param {number} s */
  widthAt(s) { return this.lerpAt(this.width, s); }
  /** @param {number} s */
  aheadWidth(s) { return this.wAhead[(s <= 0 ? 0 : Math.min(this.D1, s | 0))]; }
  /**
   * Signed curvature per race meter (left bends positive), and the average over the next
   * 40 m: what a runner looking ahead for the inside line sees coming.
   * @param {Plan} plan
   */
  setBends(plan) {
    const N = this.D + 2, lap = this.lap, off = this.offset, K = plan.K, curv = this.curv, bendAhead = this.bendAhead;
    for (let i = 0; i < N; i++) curv[i] = plan.link ? wayAt(plan, this, i)[2] : K[(off + i) % lap | 0];
    let sum = 0;
    for (let i = N - 1; i >= 0; i--) {
      sum += curv[i];
      if (i + 40 < N) sum -= curv[i + 40];
      bendAhead[i] = sum / 40;
    }
  }
  /**
   * How much ground a meter along the center line covers for someone `off` meters to its
   * right: less on the inside of a bend, more on the outside. (Damped and capped: on a wide
   * field nobody runs the very edge, and the tapes are set so a tight line is worth seconds.)
   * @param {number} s @param {number} off
   */
  lineFactor(s, off) {
    const i = (s <= 0 ? 0 : Math.min(this.D1, s | 0));
    if (this.detour) { const d = this.detour[i]; if (d) return d; }
    const co = Math.min(8, Math.max(-8, off));
    // (a cross country course is measured along the short way, which is where they run: less is to be won inside its middle than is lost outside it)
    const x = this.curv[i] * co, v = 1 + x * (x < 0 && !this.course.track ? 0.4 : 0.6);
    return Math.min(1.12, Math.max(0.88, v));
  }
  /** lineFactor() of A[0], A[1], put in A[2] (as costIn) @param {Float64Array} A */
  lineFactorIn(A) { A[2] = this.lineFactor(A[0], A[1]); }
  /** @param {number} s */
  sectionAt(s) {
    const secs = this.sections;
    for (let i = 0; i < secs.length; i++) if (s >= secs[i].start && s < secs[i].end) return secs[i];
    return secs[secs.length - 1];
  }
  /** the next stretch by another name (a lap can end and begin on the same one: the Playstead, the Flats) @param {number} s */
  nextSection(s) {
    const S = this.sections, here = this.sectionAt(s);
    let i = S.indexOf(here) + 1;
    while (S[i]?.name === here.name) i++;
    return S[i] ?? null;
  }
  /** @param {number} s */
  lapPos(s) { return (this.offset + clamp(s, 0, this.D)) % this.lap; }
  /** The course's own meter under race meter s: the lap's, whatever order a real route (route.js) runs it in. @param {number} s */
  ownPos(s) { const R = this.course.route; return R ? R.of[clamp(Math.round(s), 0, this.D)] : this.lapPos(s); }
  /** What stands at race meter m is chosen by this number: the meter itself, or on a real route the one that ground was first run
   * at, so it is the same things there every time past. (step: for what is set out every so many meters.)
   * @param {number} m @param {number} [step] */
  placeOf(m, step = 1) { const R = this.course.route; return R && m >= 0 && m <= this.D ? Math.round(R.same[m] / step) * step : m; }
  /**
   * Evolving mud: every runner who crosses a meter of soft ground cuts it up a little more,
   * and it saturates after a few hundred pairs of spikes. On a lapped course the same ground
   * comes around again, so later laps run heavier than the first.
   * @param {number} a from @param {number} b to @param {number} [o] meters right of the middle
   */
  churn(a, b, o) {
    const m0 = Math.max(0, Math.floor(a) + 1), e = Math.min(this.D, Math.floor(b));
    if (m0 > e) return;
    const mud0 = (this.mud0 ??= Float32Array.from(this.mudness));
    const passes = (this.passes ??= new Float32Array(Math.ceil(this.lap) + 1));
    const N = this.mudness.length, lap = this.lapI, wet = this.wet;
    const rk = wet > 0 ? 1 + 1.5 * Math.min(1, wet) : 1;
    const cw = wet > 0 ? 1 + 0.8 * wet : 1;
    const dry = wet <= 0;
    const churnCap = this.churnCap, mudness = this.mudness, lines = this.lines, lapAt = this.lapAt, again = this.course.route?.again;
    for (let m = m0; m <= e; m++) {
      if (!churnCap[m]) continue;
      // rain makes it go faster
      const p = lapAt[m], n = ++passes[p];
      const x = dry && n < 2048 ? EXP_300[n] : 1 - Math.exp((-n / 300) * rk);
      if (again) {
        for (let i = p; i >= 0; i = again[i]) { const v = mud0[i] + churnCap[i] * x * cw; mudness[i] = v < 1 ? v : 1; }
        if (lines && o != null) churnStrip(this, lines, m, o);
        continue;
      }
      let i0 = m; // (the same place on the first lap)
      while (i0 >= lap) i0 -= lap;
      for (let i = i0; i < N; i += lap) {
        const v = mud0[i] + churnCap[i] * x * cw;
        mudness[i] = v < 1 ? v : 1;
      }
      if (lines && o != null) churnStrip(this, lines, m, o);
    }
  }
  /** What the wind meets at each meter, the same all race: the course's direction (x, y, and how long that is), and how
   * open it is. (The wind turns some 20 times in a race, and working this out again held up a frame each time.)
   * @param {Plan} plan @param {number} N */
  windMeters(plan, N) {
    const a = new Float64Array(N * 4), lap = this.lap, off = this.offset, TX = plan.TX, TY = plan.TY, terr = this.terr, width = this.width;
    for (let i = 0, k = 0; i < N; i++, k += 4) {
      const p = (off + i) % lap | 0, w = plan.link ? wayAt(plan, this, i) : null, tx = w ? w[0] : TX[p], ty = w ? w[1] : TY[p];
      a[k] = tx; a[k + 1] = ty; a[k + 2] = Math.hypot(tx, ty) || 1;
      a[k + 3] = EXPOSURE[terr[i]] * (width[i] > 12 ? 1 : 0.85);
    }
    return a;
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
    if (wind && wind.speed >= 0.2) {
      const wx = Math.cos(wind.to), wy = Math.sin(wind.to), v = 5;
      const N = this.D + 2, head = this.head, tcost = this.tcost, draftK = this.draftK, ws = wind.speed;
      if (this._windOn?.plan !== plan) this._windOn = { plan, a: this.windMeters(plan, N) };
      const a = this._windOn.a;
      for (let i = 0, k = 0; i < N; i++, k += 4) {
        let h = (-(wx * a[k] + wy * a[k + 1]) / a[k + 2]) * ws * a[k + 3];
        if (h < -v * 0.6) h = -v * 0.6; else if (h > v) h = v;
        head[i] = h;
        const q = ((v + h) / v) ** 2, solo = 1 + AIR * (q - 1);
        tcost[i] = t0[i] * solo;
        draftK[i] = (solo - 0.75 * AIR * q) / solo;
      }
    } else { this.head.fill(0); this.draftK.fill(1 - 0.75 * AIR); }
    this.refreshE();
  }
}

/** the real road a race runs along at meter i (data/alongRoads.js), if it does @param {Track} tr @param {number} i @returns {Terrain | undefined} */
function roadAt(tr, i) {
  const L = ALONG_ROADS[tr.course.id];
  if (!L || tr.linkAt(i) >= 0) return undefined;
  const p = tr.ownPos(i);
  return L.find(([a, b]) => p >= a && p <= b)?.[2];
}
/** the ground at meter i as it is drawn: its own, unless it's along a real road there, or the course says what a stretch of it looks like (`drawn`) @param {Track} tr @param {number} i @returns {Terrain} */
export const drawnAs = (tr, i) => tr.course.drawn?.[tr.course.s[tr.sec[i]]?.[2]] ?? roadAt(tr, i) ?? tr.terr[i];
