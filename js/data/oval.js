// Oval geometry for every track venue: the standard 400 m outdoor track and the 200 m
// indoor ("short track") ovals with their tight, often banked, turns.
//
// Lap position 0 is the finish line at the end of the home straight. Runners go
// counterclockwise: turn one, the back straight, turn two, the home straight. A course
// without `oval` data is a standard 400 m track. An indoor venue carries
// `oval: { str, lanes, laneW, bank }` (straight length in meters, lane count and width, bank
// angle in degrees, 0 for a flat track); the bends take up the rest of the lap.
//
// World Athletics' standard short track (marking plan, Facilities Manual 8.3.6): a 200 m
// lap measured 0.2 m out from the curb, 35.368 m straights, bends banked at 10 degrees,
// six lanes at least 0.90 m wide. The bends there are arcs of 17.5 m radius joined to the
// straights by transition curves; here each bend is one arc of the same length (about
// 64.6 m, an equivalent radius of 20.6 m), which keeps lap distances exact.

/** @typedef {import('../sim/types.js').Course} Course */
/** @typedef {import('../sim/types.js').Section} Section */
/**
 * An oval's measures: lap, straight and bend lengths, the bend radius (m), lanes, lane width,
 * bank (degrees), and whether it is a 200 m indoor oval.
 * @typedef {{ lap: number, str: number, bend: number, R: number, lanes: number, laneW: number, bank: number,
 *   indoor: boolean }} Oval
 */
/**
 * An oval drawn on a map: scale, bend radius and centers, in map units.
 * @typedef {{ k: number, r: number, cx0: number, cx1: number, cy: number, bend: number, str: number,
 *   lap: number }} MapOval
 */

// The 400 m track as the game has always drawn and raced it.
/** @type {Readonly<Oval>} */
export const OUTDOOR_OVAL = Object.freeze({ lap: 400, str: 84.39, bend: 115.6, R: 36.8, lanes: 8, laneW: 1.22, bank: 0,
    indoor: false });

/** @type {WeakMap<object, Oval>} */
const cache = new WeakMap();
/** @param {Pick<Course, 'oval' | 'lap'>|null|undefined} course @returns {Readonly<Oval>} */
export function ovalOf(course) {
  const o = course?.oval;
  if (!o) return OUTDOOR_OVAL;
  const hit = cache.get(o);
  if (hit?.lap === course.lap) return hit;
  const lap = course.lap || 200, str = o.str, bend = (lap - 2 * str) / 2;
  const g = { lap, str, bend, R: bend / Math.PI, lanes: o.lanes, laneW: o.laneW, bank: o.bank ?? 0, indoor: !o.outdoor };
  cache.set(o, g);
  return g;
}
/** @param {Course|null|undefined} course */
export const lapOf = (course) => course?.lap ?? 400;
/** @param {Oval} g */
export const trackWidth = (g) => g.lanes * g.laneW;

/** The four named parts of a lap, as course sections. @param {Oval} g @returns {Section[]} */
export function ovalSections(g) {
  const w = +(g.lanes * g.laneW).toFixed(2), b = +g.bend.toFixed(2), b2 = +(g.bend + g.str).toFixed(2), b3 =
      +(2 * g.bend + g.str).toFixed(2);
  return [[0, b, 'Turn one', 'track', w], [b, b2, 'Back straight', 'track', w], [b2, b3, 'Turn two', 'track', w],
      [b3, g.lap, 'Home straight', 'track', w]];
}

// The point across the infield from lap position p, seen from the side camera: the far
// straight runs the other way, so it is the mirror image (home straight faces back straight).
/** @param {Oval} g @param {number} p */
export const acrossOn = (g, p) => (((g.bend + g.lap - p) % g.lap) + g.lap) % g.lap;

/** How far inside a bend p is (m, negative outside it). @param {Oval} g @param {number} p @param {boolean} wrapEnd */
function intoBend(g, p, wrapEnd) {
  const L = g.lap, q = ((p % L) + L) % L;
  /** @param {number} a @param {number} b */
  const into = (a, b) => Math.min(q - a, b - q);
  const d = Math.max(into(0, g.bend), into(g.bend + g.str, 2 * g.bend + g.str));
  return wrapEnd ? Math.max(d, into(L, L + g.bend)) : d;
}

// How far into a bend lap position p is: 0 on a straight, 1 in a bend, easing over a few
// meters either side of where the bend starts (what the turn costs a runner).
/** @param {Oval} g @param {number} p */
export function bendAmount(g, p) {
  const ramp = 6, t = Math.min(1, Math.max(0, (intoBend(g, p, true) + ramp) / (2 * ramp)));
  return t * t * (3 - 2 * t);
}
// How far up its bank the track is at lap position p, for drawing: 0 on the straights, 1
// through the middle of each bend. The bank rises over the first BANK_EASE meters of the bend
// and falls over its last ones (the transition curve), on a curve with no kink in its slope or
// its bend, so the surface never shows a crease. The finish line stays flat.
export const BANK_EASE = 14;
/** @param {Oval} g @param {number} p */
export function bankAmount(g, p) {
  if (!g.bank) return 0;
  const t = Math.min(1, Math.max(0, intoBend(g, p, false) / Math.min(BANK_EASE, g.bend / 2)));
  return t * t * t * (t * (t * 6 - 15) + 10);
}
// Height of the track surface above the curb at `fromCurb` meters out, on a banked bend
// (beyond the outside lane it stays at the height of the outer edge).
/** @param {Oval} g @param {number} p @param {number} fromCurb */
export function bankLift(g, p, fromCurb) {
  const k = bankAmount(g, p);
  if (!k) return 0;
  return Math.min(Math.max(0, fromCurb), g.lanes * g.laneW) * Math.tan((g.bank * Math.PI) / 180) * k;
}

/**
 * The oval drawn into map units (0-100, y down), centered, counterclockwise from the finish.
 * @param {number} st straight @param {number} R bend radius @returns {[number, number][]}
 */
export function ovalMapPts(st, R) {
  /** @type {[number, number][]} */
  const pts = [];
  /** @param {number} a0 @param {number} cx */
  const arc = (a0, cx) => { for (let i = 0; i <= 12; i++) { const a =
      a0 + (i / 12) * Math.PI; pts.push([cx + Math.cos(a) * R, R + Math.sin(a) * R]); } };
  arc(-Math.PI / 2, st / 2);
  for (let i = 1; i < 6; i++) pts.push([st / 2 - (i / 6) * st, 2 * R]);
  arc(Math.PI / 2, -st / 2);
  for (let i = 1; i < 6; i++) pts.push([-st / 2 + (i / 6) * st, 0]);
  const k = 90 / (st + 2 * R);
  return pts.map(([x, y]) => [+(50 + x * k).toFixed(2), +(50 + (R - y) * k).toFixed(2)]);
}

// Where a lap position sits on the drawn oval in map units, `off` map units outward from the
// measured line. (The 400 m numbers are the ones the stadium map has always used.)
/** @type {MapOval} */
const OV400 = { k: 48.08 / 84.39, r: 20.96, cx0: 25.96, cx1: 74.04, cy: 50, bend: 115.61, str: 84.39, lap: 400 };
/** @type {WeakMap<Oval, MapOval>} */
const ovCache = new WeakMap();
/** @param {Oval} g */
export function mapOval(g) {
  if (!g.indoor) return OV400;
  let ov = ovCache.get(g);
  if (ov) return ov;
  const k = 90 / (g.str + 2 * g.R);
  ov = { k, r: g.R * k, cx0: 50 - (g.str / 2) * k,
      cx1: 50 + (g.str / 2) * k, cy: 50, bend: g.bend, str: g.str, lap: g.lap };
  ovCache.set(g, ov);
  return ov;
}
/**
 * The point at lap position pos and its outward normal: [x, y, nx, ny].
 * @param {Omit<MapOval, 'k'>} OV @param {number} pos @returns {[number, number, number, number]}
 */
export function ovalPoint(OV, pos, off = 0) {
  const L = OV.lap, p = ((pos % L) + L) % L, R = OV.r + off, half = OV.bend + OV.str;
  /** @param {number} cx @param {number} t @returns {[number, number, number, number]} */
  const arc = (cx, t) => [cx + Math.cos(t) * R, OV.cy + Math.sin(t) * R, Math.cos(t), Math.sin(t)];
  if (p < OV.bend) return arc(OV.cx1, Math.PI / 2 - Math.PI * (p / OV.bend));
  if (p < half) return [OV.cx1 - (OV.cx1 - OV.cx0) * ((p - OV.bend) / OV.str), OV.cy - R, 0, -1];
  if (p < half + OV.bend) return arc(OV.cx0, -Math.PI / 2 - Math.PI * ((p - half) / OV.bend));
  return [OV.cx0 + (OV.cx1 - OV.cx0) * ((p - half - OV.bend) / OV.str), OV.cy + R, 0, 1];
}

// --- what an oval costs a runner -----------------------------------------------------
// A tight turn costs speed: the body leans in and pushes out against it. A 10-degree bank
// takes most of that away; a flat 200 m track keeps all of it. With the tighter, more
// crowded racing that comes with a 200 m lap, a banked track ends up 1-1.5% slower than a
// 400 m outdoors for the same field (the men's indoor and outdoor world records: mile
// 3:46.63 and 3:43.13, 3000 7:22.91 and 7:17.55, 5000 12:44.09 and 12:35.36, 0.7-1.6%
// apart), and a flat 200 m about half a percent slower again (the NCAA's flat-track
// conversions for the mile, 3000 and 5000 are 0.4-0.6%).
/** @param {Oval} g @param {number} p */
export const turnCost = (g, p) => (g.indoor ? 1 + bendAmount(g, p) * (g.bank >= 5 ? 0.002 : 0.0105) : 1);

// Altitude: less oxygen, so less aerobic power. Critical speed falls by 2.4% per 1000 m
// above 300 m. About 1,500 m up (Albuquerque) the same field runs a mile about 0.3% slower
// than at sea level and a 5000 about 1.5% slower, so the longer the race the more it costs.
/** @param {number|undefined} alt */
const above = (alt) => Math.max(0, (alt ?? 0) - 300) / 1000;
/** @param {number|undefined} alt */
export const altitudeCS = (alt) => 1 - 0.024 * above(alt);
// thinner air also pushes back less, which matters most at mile pace: a little more reserve
/** @param {number|undefined} alt */
export const altitudeReserve = (alt) => 1 + 0.08 * above(alt);
