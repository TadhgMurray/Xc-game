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

const OFFSETS = [1, 2, 3, 4.5, 6, 8, 11];
const HALF_BANDS_MINUS = BANDS / 2 - 0.5;
const MAX_BAND = BANDS - 1;

/** @param {Track} tr @param {number} i */
const lapP = (tr, i) => { const lap = tr.lapI || Math.round(tr.lap); return (((tr.offset + i) % lap) + lap) % lap; };
/** @param {number} o metres right of the middle */
const stripX = (o) => {
  const v = o / STRIP + HALF_BANDS_MINUS;
  return v < 0 ? 0 : v > MAX_BAND ? MAX_BAND : v;
};

/**
 * Churn at lap position p, o metres right of the middle of the course.
 * @param {Lines} L @param {number} p @param {number} o
 */
function stripC(L, p, o) {
  const x = stripX(o), b0 = x | 0, f = x - b0, k = p * BANDS;
  const a = L.c[k + b0];
  return f > 0 ? a + (L.c[k + (b0 < MAX_BAND ? b0 + 1 : MAX_BAND)] - a) * f : a;
}

/**
 * One runner crosses race metre m, o metres right of the middle (Track.churn calls this).
 * @param {Track} tr @param {Lines} L @param {number} m @param {number} o
 */
export function churnStrip(tr, L, m, o) {
  const lap = tr.lapI || Math.round(tr.lap);
  const p = (((tr.offset + m) % lap) + lap) % lap;
  const k = p * BANDS, wet = tr.wet;
  const x = stripX(o), b0 = x | 0, f = x - b0;
  const rk = wet > 0 ? 1 + 1.5 * (wet < 1 ? wet : 1) : 1;
  const cw = wet > 0 ? 1 + 0.8 * wet : 1; // as Track.churn
  const Ln = L.n, Lc = L.c;
  const w0 = 1 - f;
  if (w0) {
    const j0 = k + b0;
    Ln[j0] += w0;
    Lc[j0] = (1 - Math.exp((-Ln[j0] * RATE / 300) * rk)) * cw;
  }
  if (f) {
    const j1 = k + (b0 < MAX_BAND ? b0 + 1 : MAX_BAND);
    Ln[j1] += f;
    Lc[j1] = (1 - Math.exp((-Ln[j1] * RATE / 300) * rk)) * cw;
  }
}

/**
 * The going at race metre i, o metres right of the middle of the course.
 * @param {Track} tr @param {number} i @param {number} o
 */
export function mudAtO(tr, i, o) {
  const L = tr.lines;
  const cap = tr.churnCap[i];
  if (!L || !cap) return tr.mudAt(i);
  const lap = tr.lapI || Math.round(tr.lap);
  const p = (((tr.offset + i) % lap) + lap) % lap;
  const C = stripC(L, p, o);
  let m = (tr.mud0 ?? tr.mudness)[i] + cap * (C * DEPTH - FIRM);
  if (m < 0) m = 0; else if (m > 1.2) m = 1.2;
  const wet = tr.wet;
  if (!wet) return m;
  const v = m + tr.soak[i] * wet * (0.8 + 0.45 * (C < 1 ? C : 1));
  return v < 0 ? 0 : v > 1.25 ? 1.25 : v;
}

/**
 * What a line costs over the next `ahead` metres, o metres right of the middle: ground covered
 * times the going, for a runner with this mud cost. (Grade, wind and the rest are the same.)
 * @param {Track} tr @param {number} s @param {number} o @param {number} mudK
 */
export function lineCost(tr, s, o, mudK, ahead = 40) {
  const D1 = tr.D1 ?? (tr.D + 1);
  const L = tr.lines, Lc = L ? L.c : null;
  const churnCap = tr.churnCap, mudBase = tr.mud0 ?? tr.mudness, mudness = tr.mudness;
  const soak = tr.soak, wet = tr.wet, curv = tr.curv, detour = tr.detour;
  const lap = tr.lapI || Math.round(tr.lap), off = tr.offset;
  const co6 = (o < -8 ? -8 : o > 8 ? 8 : o) * 0.6;
  const x = stripX(o), b0 = x | 0, f = x - b0, b1 = b0 < MAX_BAND ? b0 + 1 : MAX_BAND;
  let c = 0;
  for (let j = 0; j < ahead; j += 4) {
    const sj = s + j;
    const i = sj <= 0 ? 0 : sj >= D1 ? D1 : sj | 0;
    let lf;
    if (detour && detour[i]) lf = detour[i];
    else {
      lf = 1 + curv[i] * co6;
      if (lf < 0.88) lf = 0.88; else if (lf > 1.12) lf = 1.12;
    }
    const cap = churnCap[i];
    let mud;
    if (!Lc || !cap) {
      mud = mudness[i];
      if (wet) { mud += soak[i] * wet; if (mud < 0) mud = 0; else if (mud > 1.25) mud = 1.25; }
    } else {
      let p = off + i;
      if (p >= lap) p %= lap;
      const k = p * BANDS;
      const a = Lc[k + b0];
      const C = f > 0 ? a + (Lc[k + b1] - a) * f : a;
      mud = mudBase[i] + cap * (C * DEPTH - FIRM);
      if (mud < 0) mud = 0; else if (mud > 1.2) mud = 1.2;
      if (wet) {
        mud += soak[i] * wet * (0.8 + 0.45 * (C < 1 ? C : 1));
        if (mud < 0) mud = 0; else if (mud > 1.25) mud = 1.25;
      }
    }
    c += lf * (1 + mud * mudK);
  }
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
  const w = tr.width[i], wa = Math.min(w, tr.wAhead[i]), half = Math.max(0, wa / 2 - 0.65);
  const dir = bend > 0 ? 1 : -1, inO = -dir * half; // a left bend's inside is on the left
  const inside = lineCost(tr, s, inO, mudK);
  let bestO = inO, bestC = inside;
  const maxM = half * 2;
  // a stride or two off the rut is often enough; the far side is a long way round
  for (let k = 0; k < OFFSETS.length; k++) {
    const m = OFFSETS[k];
    if (m > maxM) break;
    const o = inO + dir * m, c = lineCost(tr, s, o, mudK);
    if (c < bestC) { bestO = o; bestC = c; }
  }
  return { inO, inside, best: { o: bestO, c: bestC }, gain: (inside - bestC) / inside, bend };
}

// a runner's fixed bent for reading the ground (no dice, so a seed races the same)
/** @param {Runner} r */
const sense = (r) => ((Math.imul(r.idx + 1, 2654435761) >>> 0) % 1000) / 1000;

// Reusable scratch buffers for the 10 sample points (0..36m by 4m) in chooseMudLine
const S_CURV = new Float32Array(10);
const S_CAP = new Float32Array(10);
const S_BASE = new Float32Array(10);
const S_SOAK = new Float32Array(10);
const S_K = new Int32Array(10);
const S_DET = new Float32Array(10);

/**
 * The AI's line through a muddy bend (Race.decide): stay on the short inside, or go wide where
 * it's firmer. Better racecraft reads the ground; leaders mostly hold the short line early.
 * @param {Race} race @param {Runner} r
 */
export function chooseMudLine(race, r) {
  r.mudO = null;
  if (race.course.track || r.s < 200 || race.D - r.s < 120) return;
  const tr = race.track;
  const i = tr.idx(r.s), bend = tr.bendAhead[i];
  const L = tr.lines;
  if (!L || Math.abs(bend) <= 0.003 || !tr.churnCap[i]) return;
  // Early exit: if this runner's fixed sense exceeds the maximum possible share (even with gain > 0.02),
  // they will never take the wide line regardless of lineCost.
  const baseShare = 0.15 + 0.55 * (r.ath.a.iq || 50) / 100;
  const leadMul = r.curPlace <= 3 && r.s < race.D * 0.6 ? 0.3 : 1;
  const sVal = sense(r);
  if (sVal >= (baseShare + 0.15) * leadMul) return;

  const w = tr.width[i], wa = w < tr.wAhead[i] ? w : tr.wAhead[i], half = wa / 2 - 0.65 > 0 ? wa / 2 - 0.65 : 0;
  const dir = bend > 0 ? 1 : -1, inO = -dir * half;
  const mudK = r.ph.mudK;

  // Pre-fetch the 10 metre samples once and reuse across all candidate offsets
  const D1 = tr.D1 ?? (tr.D + 1);
  const Lc = L.c, churnCap = tr.churnCap, mudBase = tr.mud0 ?? tr.mudness, mudness = tr.mudness;
  const soak = tr.soak, wet = tr.wet, curv = tr.curv, detour = tr.detour;
  const lap = tr.lapI || Math.round(tr.lap), off = tr.offset, rs = r.s;
  for (let t = 0, j = 0; t < 10; t++, j += 4) {
    const sj = rs + j;
    const idx = sj <= 0 ? 0 : sj >= D1 ? D1 : sj | 0;
    S_DET[t] = detour ? detour[idx] : 0;
    S_CURV[t] = curv[idx];
    const cap = churnCap[idx];
    S_CAP[t] = cap;
    if (cap) {
      S_BASE[t] = mudBase[idx];
      S_SOAK[t] = soak[idx];
      let p = off + idx;
      if (p >= lap) p %= lap;
      S_K[t] = p * BANDS;
    } else {
      let m = mudness[idx];
      if (wet) { m += soak[idx] * wet; if (m < 0) m = 0; else if (m > 1.25) m = 1.25; }
      S_BASE[t] = m;
    }
  }

  /** @param {number} o */
  const evalCost = (o) => {
    const co6 = (o < -8 ? -8 : o > 8 ? 8 : o) * 0.6;
    const x = stripX(o), b0 = x | 0, f = x - b0, b1 = b0 < MAX_BAND ? b0 + 1 : MAX_BAND;
    let c = 0;
    for (let t = 0; t < 10; t++) {
      let lf = S_DET[t];
      if (!lf) {
        lf = 1 + S_CURV[t] * co6;
        if (lf < 0.88) lf = 0.88; else if (lf > 1.12) lf = 1.12;
      }
      const cap = S_CAP[t];
      let mud;
      if (!cap) {
        mud = S_BASE[t];
      } else {
        const k = S_K[t], a = Lc[k + b0];
        const C = f > 0 ? a + (Lc[k + b1] - a) * f : a;
        mud = S_BASE[t] + cap * (C * DEPTH - FIRM);
        if (mud < 0) mud = 0; else if (mud > 1.2) mud = 1.2;
        if (wet) {
          mud += S_SOAK[t] * wet * (0.8 + 0.45 * (C < 1 ? C : 1));
          if (mud < 0) mud = 0; else if (mud > 1.25) mud = 1.25;
        }
      }
      c += lf * (1 + mud * mudK);
    }
    return c;
  };

  const inside = evalCost(inO);
  let bestO = inO, bestC = inside;
  const maxM = half * 2;
  for (let k = 0; k < OFFSETS.length; k++) {
    const m = OFFSETS[k];
    if (m > maxM) break;
    const o = inO + dir * m, c = evalCost(o);
    if (c < bestC) { bestO = o; bestC = c; }
  }
  const gain = (inside - bestC) / inside;
  if (gain < 0.004 || bestO === inO) return;
  const share = (baseShare + (gain > 0.02 ? 0.15 : 0)) * leadMul;
  if (sVal < share) r.mudO = bestO;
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
