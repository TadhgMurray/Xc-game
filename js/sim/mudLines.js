// Mud lines: the going varies across the course as well as along it.
//
// Each lap metre of ground that can churn is split into strips STRIP metres wide, counted
// from the middle of the course (the tapes move in and out together, so the middle stays put).
// A runner's feet churn the strip they're on, shared with the next one by how close they are
// to it, so the line the field takes goes first: the inside of the bends, where everyone cuts
// in, and the strip the pack runs down. A strip the whole field uses ends up deeper than the
// metre's average ever was (ruts), and ground nobody runs on stays as firm as the course
// started. Rain soaks all of it, the churned line worst.
//
// The choice this makes: on a bend whose inside is cut up, the outside is firmer but longer.
// The AI weighs the two over the next 40 m with its own feel for mud (a mudder minds less);
// the player steers. Ground that can't churn (a dry course, paved paths, the track) has no
// strips, and everything here leaves it exactly as before.
import { clamp } from '../util.js';

/** @typedef {import('./race.js').Track} Track */
/** @typedef {import('./race.js').Race} Race */
/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {{ n: Float32Array, c: Float32Array }} Lines passes per strip, churn per strip (0..1, more when wet) */

export const STRIP = 1.5; // metres
export const BANDS = 20; // strips across: 30 m, and anything wider counts as the edge strip
// How fast a strip saturates: per pass on it, against Track.churn's per pass on the metre.
// Set so a field's average going over a race is about what it was before the ground had strips.
const RATE = 2.6;
const DEPTH = 2.2; // how much deeper than the metre's average a rut can get
const FIRM = 0.35; // and how much firmer than it ground nobody has run on is

/**
 * Set up once the course is built: only if some of the ground can churn.
 * @param {Float32Array} churnCap @param {number} lap
 */
export function initLines(churnCap, lap) {
  if (!churnCap.some((x) => x > 0)) return null;
  const n = (Math.ceil(lap) + 1) * BANDS;
  return { n: new Float32Array(n), c: new Float32Array(n) };
}

/** @param {Track} tr @param {number} i */
const lapP = (tr, i) => { const lap = Math.round(tr.lap); return (((tr.offset + i) % lap) + lap) % lap; };
/** @param {number} o metres right of the middle */
const stripX = (o) => clamp(o / STRIP + BANDS / 2 - 0.5, 0, BANDS - 1);

/**
 * Churn at lap position p, o metres right of the middle of the course.
 * @param {Lines} L @param {number} p @param {number} o
 */
function stripC(L, p, o) {
  const x = stripX(o), b0 = Math.floor(x), f = x - b0, k = p * BANDS;
  const a = L.c[k + b0];
  return f > 0 ? a + (L.c[k + Math.min(BANDS - 1, b0 + 1)] - a) * f : a;
}

/**
 * One runner crosses race metre m, o metres right of the middle (Track.churn calls this).
 * @param {Track} tr @param {Lines} L @param {number} m @param {number} o
 */
export function churnStrip(tr, L, m, o) {
  const k = lapP(tr, m) * BANDS, wet = tr.wet;
  const x = stripX(o), b0 = Math.floor(x), f = x - b0;
  const rk = wet > 0 ? 1 + 1.5 * Math.min(1, wet) : 1, cw = wet > 0 ? 1 + 0.8 * wet : 1; // as Track.churn
  for (let h = 0; h < 2; h++) {
    const wgt = h ? f : 1 - f;
    if (!wgt) continue;
    const j = k + Math.min(BANDS - 1, b0 + h);
    L.n[j] += wgt;
    L.c[j] = (1 - Math.exp((-L.n[j] * RATE / 300) * rk)) * cw;
  }
}

/**
 * The going at race metre i, o metres right of the middle of the course.
 * @param {Track} tr @param {number} i @param {number} o
 */
export function mudAtO(tr, i, o) {
  if (!tr.lines || !tr.churnCap[i]) return tr.mudAt(i);
  const C = stripC(tr.lines, lapP(tr, i), o);
  const m = clamp((tr.mud0 ?? tr.mudness)[i] + tr.churnCap[i] * (C * DEPTH - FIRM), 0, 1.2);
  return tr.wet ? clamp(m + tr.soak[i] * tr.wet * (0.8 + 0.45 * Math.min(1, C)), 0, 1.25) : m;
}

/**
 * What a line costs over the next `ahead` metres, o metres right of the middle: ground covered
 * times the going, for a runner with this mud cost. (Grade, wind and the rest are the same.)
 * @param {Track} tr @param {number} s @param {number} o @param {number} mudK
 */
export function lineCost(tr, s, o, mudK, ahead = 40) {
  let c = 0;
  for (let j = 0; j < ahead; j += 4) c += tr.lineFactor(s + j, o) * (1 + mudAtO(tr, tr.idx(s + j), o) * mudK);
  return c;
}

/**
 * The inside of the bend coming up and the cheapest line the course leaves room for, as
 * metres right of the middle, with what each costs this runner over the next 40 m.
 * @param {Track} tr @param {number} s @param {number} mudK
 */
export function bendLines(tr, s, mudK) {
  const i = tr.idx(s), bend = tr.bendAhead[i];
  if (!tr.lines || Math.abs(bend) <= 0.003 || !tr.churnCap[i]) return null;
  const w = tr.width[i], wa = Math.min(w, tr.aheadWidth(s)), half = Math.max(0, wa / 2 - 0.65);
  const dir = bend > 0 ? 1 : -1, inO = -dir * half; // a left bend's inside is on the left
  const inside = lineCost(tr, s, inO, mudK);
  let best = { o: inO, c: inside };
  // a stride or two off the rut is often enough; the far side is a long way round
  for (const m of [1, 2, 3, 4.5, 6, 8, 11]) {
    if (m > half * 2) break;
    const o = inO + dir * m, c = lineCost(tr, s, o, mudK);
    if (c < best.c) best = { o, c };
  }
  return { inO, inside, best, gain: (inside - best.c) / inside, bend };
}

// a runner's fixed bent for reading the ground (no dice, so a seed races the same)
/** @param {Runner} r */
const sense = (r) => ((Math.imul(r.idx + 1, 2654435761) >>> 0) % 1000) / 1000;

/**
 * The AI's line through a muddy bend (Race.decide): stay on the short inside, or go wide where
 * it's firmer. Better racecraft reads the ground; leaders mostly hold the short line early.
 * @param {Race} race @param {Runner} r
 */
export function chooseMudLine(race, r) {
  r.mudO = null;
  if (race.course.track || r.s < 200 || race.D - r.s < 120) return;
  const L = bendLines(race.track, r.s, r.ph.mudK);
  if (!L || L.gain < 0.004 || L.best.o === L.inO) return;
  let share = 0.15 + 0.55 * (r.ath.a.iq || 50) / 100 + (L.gain > 0.02 ? 0.15 : 0);
  if (r.curPlace <= 3 && r.s < race.D * 0.6) share *= 0.3; // the leaders hold the short line
  if (sense(r) < share) r.mudO = L.best.o;
}

/** The player's cue on a bend coming up: a line for the HUD, or null. @param {Race} race @param {Runner} P */
export function mudCue(race, P) {
  const L = bendLines(race.track, P.s, P.ph.mudK);
  if (!L || L.gain < 0.006) return null;
  const o = P.l - race.track.widthAt(P.s) / 2;
  const wide = Math.abs(o - L.inO) > Math.abs(L.best.o - L.inO) * 0.6;
  return wide ? 'You\'re out wide on the firmer ground' : 'Inside\'s cut up, wider is firmer';
}

/**
 * For drawing: where the churned line runs at race metre i (o metres right of the middle,
 * null until the field has cut one), how deep it is (rut), and the going on the least-used
 * ground either side (firm). null where the ground can't churn.
 * @param {Track} tr @param {number} i
 */
export function going(tr, i) {
  const L = tr.lines;
  if (!L || !tr.churnCap[i]) return null;
  const k = lapP(tr, i) * BANDS, half = tr.width[i] / 2;
  let sw = 0, so = 0, mx = 0, mn = Infinity, oMn = 0;
  for (let b = 0; b < BANDS; b++) {
    const o = (b - BANDS / 2 + 0.5) * STRIP;
    if (Math.abs(o) > half + STRIP / 2) continue;
    const c = L.c[k + b], c3 = c * c * c; // the peak, not the middle of a broad spread
    sw += c3; so += c3 * o;
    if (c > mx) mx = c;
    if (c < mn) { mn = c; oMn = o; }
  }
  const o = sw > 1e-6 ? so / sw : null;
  return { o, k: mx, rut: mudAtO(tr, i, o ?? 0), firm: mudAtO(tr, i, oMn) };
}
