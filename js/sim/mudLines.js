// Mud lines: the going varies across the course as well as along it.
//
// Each lap meter of ground that can churn is split into strips STRIP meters wide, counted
// from the middle of the course. A runner's feet churn the strip they're on, shared with
// the next one by how close they are to it. On a bend whose inside is cut up, the outside
// is firmer but longer; AI weighs the two over the next 40 m with its own feel for mud.

/** @typedef {import('./race.js').Track} Track */
/** @typedef {import('./race.js').Race} Race */
/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {{ n: Float32Array, c: Float32Array }} Lines passes per strip, churn per strip (0..1, more when wet) */

export const STRIP = 1.5; // meters
export const BANDS = 20; // strips across: 30 m, and anything wider counts as the edge strip
const RATE = 2.6;
const DEPTH = 2.2;
const FIRM = 0.35;
const OFFSETS = [1, 2, 3, 4.5, 6, 8, 11];
const HALF_BANDS_MINUS = BANDS / 2 - 0.5;
const MAX_BAND = BANDS - 1;

/** @param {Float32Array} churnCap @param {number} lap */
export function initLines(churnCap, lap) {
  if (!churnCap.some((x) => x > 0)) return null;
  const n = (Math.ceil(lap) + 1) * BANDS;
  return { n: new Float32Array(n), c: new Float32Array(n) };
}

/** @param {Track} tr @param {number} i */
const lapP = (tr, i) => tr.lapAt[i];
/** @param {number} o meters right of the middle */
const stripX = (o) => Math.min(MAX_BAND, Math.max(0, o / STRIP + HALF_BANDS_MINUS));

/** @param {Lines} L @param {number} p @param {number} o */
function stripC(L, p, o) {
  const x = stripX(o), b0 = x | 0, f = x - b0, k = p * BANDS;
  const a = L.c[k + b0];
  return f > 0 ? a + (L.c[k + (b0 < MAX_BAND ? b0 + 1 : MAX_BAND)] - a) * f : a;
}

/** @param {Lines} L @param {number} j @param {number} w @param {number} rk @param {number} cw */
function addPass(L, j, w, rk, cw) {
  L.n[j] += w;
  L.c[j] = (1 - Math.exp((-L.n[j] * RATE / 300) * rk)) * cw;
}

/** One runner crosses race meter m, o meters right of the middle. @param {Track} tr @param {Lines} L @param {number} m @param {number} o */
export function churnStrip(tr, L, m, o) {
  const k = lapP(tr, m) * BANDS, wet = tr.wet;
  const x = stripX(o), b0 = x | 0, f = x - b0;
  const rk = wet > 0 ? 1 + 1.5 * (wet < 1 ? wet : 1) : 1;
  const cw = wet > 0 ? 1 + 0.8 * wet : 1;
  const w0 = 1 - f;
  if (w0) addPass(L, k + b0, w0, rk, cw);
  if (f) addPass(L, k + (b0 < MAX_BAND ? b0 + 1 : MAX_BAND), f, rk, cw);
}

/** The going at race meter i, o meters right of the middle. @param {Track} tr @param {number} i @param {number} o */
export function mudAtO(tr, i, o) {
  const L = tr.lines, cap = tr.churnCap[i];
  if (!L || !cap) return tr.mudAt(i);
  const C = stripC(L, lapP(tr, i), o);
  let m = (tr.mud0 ?? tr.mudness)[i] + cap * (C * DEPTH - FIRM);
  m = Math.min(1.2, Math.max(0, m));
  if (!tr.wet) return m;
  return Math.min(1.25, Math.max(0, m + tr.soak[i] * tr.wet * (0.8 + 0.45 * (C < 1 ? C : 1))));
}

// Reusable scratch buffers shared by lineCost, bendLines, and chooseMudLine (zero allocations).
let S_CURV = new Float32Array(10);
let S_CAP = new Float32Array(10);
let S_BASE = new Float32Array(10);
let S_SOAK = new Float32Array(10);
let S_K = new Int32Array(10);
let S_DET = new Float32Array(10);

/** @param {number} n */
function ensureScratch(n) {
  if (n <= S_CURV.length) return;
  S_CURV = new Float32Array(n); S_CAP = new Float32Array(n);
  S_BASE = new Float32Array(n); S_SOAK = new Float32Array(n);
  S_K = new Int32Array(n); S_DET = new Float32Array(n);
}

/** Pre-fetch `count` 4m samples ahead of `s` into the scratch buffers. @param {Track} tr @param {number} s @param {number} count */
function fillSamples(tr, s, count) {
  ensureScratch(count);
  const D1 = tr.D1, Lc = tr.lines?.c ?? null;
  const churnCap = tr.churnCap, mudBase = tr.mud0 ?? tr.mudness, mudness = tr.mudness;
  const soak = tr.soak, wet = tr.wet, curv = tr.curv, detour = tr.detour;
  const lap = tr.lapI || Math.round(tr.lap), off = tr.offset, lapAt = tr.course.route ? tr.lapAt : null;
  for (let t = 0, j = 0; t < count; t++, j += 4) {
    const sj = s + j, idx = sj <= 0 ? 0 : Math.min(D1, sj | 0);
    S_DET[t] = detour ? detour[idx] : 0;
    S_CURV[t] = curv[idx];
    const cap = Lc ? churnCap[idx] : 0;
    S_CAP[t] = cap;
    if (cap) {
      S_BASE[t] = mudBase[idx];
      S_SOAK[t] = soak[idx];
      let p = off + idx;
      if (lapAt) p = lapAt[idx]; else if (p >= lap) p %= lap;
      S_K[t] = p * BANDS;
    } else {
      let m = mudness[idx];
      if (wet) m = Math.min(1.25, Math.max(0, m + soak[idx] * wet));
      S_BASE[t] = m;
    }
  }
}

/** Evaluate cost along lateral offset `o` over the pre-fetched scratch samples: no further than it takes to cost `most`
 * (every sample adds to it, so past that it can't be the cheaper line).
 * @param {Float32Array | null} Lc @param {number} wet @param {number} o @param {number} mudK @param {number} count @param {number} most */
// eslint-disable-next-line max-params -- called for every line of every bend: no object made
function evalSamples(Lc, wet, o, mudK, count, most) {
  const co6 = Math.min(8, Math.max(-8, o)) * 0.6;
  const x = stripX(o), b0 = x | 0, f = x - b0, b1 = b0 < MAX_BAND ? b0 + 1 : MAX_BAND;
  let c = 0;
  for (let t = 0; t < count && c < most; t++) {
    const lf = S_DET[t] || Math.min(1.12, Math.max(0.88, 1 + S_CURV[t] * co6));
    const cap = S_CAP[t];
    let mud = S_BASE[t];
    if (cap && Lc) {
      const k = S_K[t], a = Lc[k + b0];
      const C = f > 0 ? a + (Lc[k + b1] - a) * f : a;
      mud = Math.min(1.2, Math.max(0, mud + cap * (C * DEPTH - FIRM)));
      if (wet) mud = Math.min(1.25, Math.max(0, mud + S_SOAK[t] * wet * (0.8 + 0.45 * (C < 1 ? C : 1))));
    }
    c += lf * (1 + mud * mudK);
  }
  return c;
}

/** What a line costs over the next `ahead` meters, `o` meters right of the middle.
 * @param {Track} tr @param {number} s @param {number} o @param {number} mudK */
export function lineCost(tr, s, o, mudK, ahead = 40) {
  const count = Math.ceil(ahead / 4);
  fillSamples(tr, s, count);
  return evalSamples(tr.lines?.c ?? null, tr.wet, o, mudK, count, Infinity);
}

/** a bend's lines: its inside and what that costs, the cheapest and what it costs, and how much is gained by it */
const newBend = () => ({ inO: 0.5, inside: 0.5, best: { o: 0.5, c: 0.5 }, gain: 0.5, bend: 0.5 });
/** chooseMudLine's, written over by each runner's */ const BEND = newBend();

/** Shared bend evaluation for bendLines and chooseMudLine, into out.
 * @param {Track} tr @param {number} i @param {number} s @param {number} bend @param {number} mudK @param {ReturnType<typeof newBend>} out */
// eslint-disable-next-line max-params -- asked for by every runner on a muddy bend, twice a second
function scanBend(tr, i, s, bend, mudK, out) {
  const w = tr.width[i], wa = Math.min(w, tr.wAhead[i]), half = Math.max(0, wa / 2 - 0.65);
  const dir = bend > 0 ? 1 : -1, inO = -dir * half, Lc = tr.lines?.c ?? null, wet = tr.wet;
  fillSamples(tr, s, 10);
  const inside = evalSamples(Lc, wet, inO, mudK, 10, Infinity);
  let bestO = inO, bestC = inside;
  const maxM = half * 2;
  for (let k = 0; k < OFFSETS.length && OFFSETS[k] <= maxM; k++) {
    const o = inO + dir * OFFSETS[k], c = evalSamples(Lc, wet, o, mudK, 10, bestC);
    if (c < bestC) { bestO = o; bestC = c; }
  }
  out.inO = inO; out.inside = inside; out.best.o = bestO; out.best.c = bestC; out.gain = (inside - bestC) / inside; out.bend = bend;
  return out;
}

/** The inside of the bend coming up and the cheapest line over the next 40 m.
 * @param {Track} tr @param {number} s @param {number} mudK */
export function bendLines(tr, s, mudK) {
  const i = tr.idx(s), bend = tr.bendAhead[i];
  if (!tr.lines || Math.abs(bend) <= 0.003 || !tr.churnCap[i]) return null;
  return scanBend(tr, i, s, bend, mudK, newBend());
}

/** @param {Runner} r */
const sense = (r) => ((Math.imul(r.idx + 1, 2654435761) >>> 0) % 1000) / 1000;

/** The AI's line through a muddy bend (Race.decide). @param {Race} race @param {Runner} r */
export function chooseMudLine(race, r) {
  r.mudO = null;
  if (race.course.track || r.s < 200 || race.D - r.s < 120) return;
  const tr = race.track, i = tr.idx(r.s), bend = tr.bendAhead[i];
  if (!tr.lines || Math.abs(bend) <= 0.003 || !tr.churnCap[i]) return;
  const baseShare = 0.15 + 0.55 * (r.ath.a.iq || 50) / 100;
  const leadMul = r.curPlace <= 3 && r.s < race.D * 0.6 ? 0.3 : 1;
  const sVal = sense(r);
  if (sVal >= (baseShare + 0.15) * leadMul) return;
  const b = scanBend(tr, i, r.s, bend, r.ph.mudK, BEND);
  if (b.gain < 0.003 || b.best.o === b.inO) return;
  const share = (baseShare + (b.gain > 0.02 ? 0.15 : 0)) * leadMul;
  if (sVal < share) r.mudO = b.best.o;
}

/** The player's cue on a bend coming up: a line for the HUD, or null. @param {Race} race @param {Runner} P */
export function mudCue(race, P) {
  const L = bendLines(race.track, P.s, P.ph.mudK);
  if (!L || L.gain < 0.006) return null;
  const o = P.l - race.track.widthAt(P.s) / 2;
  const wide = Math.abs(o - L.inO) > Math.abs(L.best.o - L.inO) * 0.6;
  return wide ? 'You\'re out wide on the firmer ground' : 'Inside\'s cut up, wider is firmer';
}

/** For drawing: where the churned line runs at race meter i. @param {Track} tr @param {number} i
 * @param {{ o: number | null, k: number, rut: number, firm: number }} [out] written over with it, if given */
export function going(tr, i, out = { o: null, k: 0, rut: 0, firm: 0 }) {
  const L = tr.lines;
  if (!L || !tr.churnCap[i]) return null;
  const k = lapP(tr, i) * BANDS, half = tr.width[i] / 2;
  let sw = 0, so = 0, mx = 0, mn = Infinity, oMn = 0;
  for (let b = 0; b < BANDS; b++) {
    const o = (b - BANDS / 2 + 0.5) * STRIP;
    if (Math.abs(o) > half + STRIP / 2) continue;
    const c = L.c[k + b], c3 = c * c * c;
    sw += c3; so += c3 * o;
    if (c > mx) mx = c;
    if (c < mn) { mn = c; oMn = o; }
  }
  const o = sw > 1e-6 ? so / sw : null;
  out.o = o; out.k = mx; out.rut = mudAtO(tr, i, o ?? 0); out.firm = mudAtO(tr, i, oMn);
  return out;
}
