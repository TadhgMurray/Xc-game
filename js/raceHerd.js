// Many people running at once, out of a few recordings of one: each a real run, uncut, at their own pace and from their own place, around
// and round. (Cut into single steps and put together again it comes out as rain or firecrackers: what's between the steps is what makes
// them feet.) A few tens of milliseconds each, so made on the voices' worker (voiceWorker.js), for raceReal.js. And the
// open field it all sounds in, and the heart before the gun, made the same way.

/** @typedef {{ runs: Float32Array[] | number[], from: number, rate: number, n: number, secs: number, seed: number }} HerdJob runs at `from` a second (or which of the last ones handed over: they're big), out at `rate` */

/** @type {Float32Array[]} */ let kept = [];
/** @typedef {HerdJob | { what: 'runs', runs: Float32Array[], rate: number } | { what: 'field' | 'heart', rate: number }} Job */
/** @param {Job} o */
export function made(o) {
  if (!('what' in o)) return herd(o); if (o.what === 'runs') { kept = o.runs; return []; }
  return o.what === 'field' ? field(o.rate) : heartbeat(o.rate);
}

/** @param {HerdJob} o @returns {Float32Array[]} left and right */
export function herd({ runs: which, from, rate, n: N, secs, seed }) {
  const runs = which.map((r) => (typeof r === 'number' ? kept[r] : r)); let a = seed >>> 0; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const n = Math.floor(rate * secs), L = new Float32Array(n), R = new Float32Array(n), join = Math.floor(rate * 0.25), step = from / rate;
  for (let k = 0; k < N; k++) {
    const x = runs[k % runs.length], m = x.length, pace = step * (0.93 + rnd() * 0.14), far = rnd() ** 0.7, v = 1.02 - far, pan = rnd() * 1.2 - 0.6, l = v * Math.sqrt((1 - pan) / 2), r = v * Math.sqrt((1 + pan) / 2), dull = 1 - (0.05 + 0.6 * far) ** step;
    let q = rnd() * m, lp = 0;
    for (let i = -join; i < n; i++) {
      const j = q | 0, y = x[j] + ((j + 1 < m ? x[j + 1] : x[0]) - x[j]) * (q - j); q += pace; if (q >= m) q -= m; lp += (y - lp) * dull;
      // (its end runs into its own beginning)
      const w = i < 0 ? Math.sqrt((i + join) / join) : i >= n - join ? Math.sqrt((n - i) / join) : 1, o = i < 0 ? n + i : i; L[o] += lp * l * w; R[o] += lp * r * w;
    }
  }
  let e = 0; for (let i = 0; i < n; i++) e += L[i] * L[i] + R[i] * R[i];
  const g = 0.08 / Math.sqrt(e / n / 2 || 1); for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; }
  return [L, R];
}

/** an open field with trees some way off: a few faint returns, then a short soft tail @param {number} sr @returns {Float32Array[]} left and right */
function field(sr) {
  const n = Math.floor(sr * 0.9), b = [new Float32Array(n), new Float32Array(n)], rnd = Math.random;
  for (let c = 0; c < 2; c++) {
    const x = b[c]; let lp = 0, e = 0;
    for (let i = 0; i < n; i++) { const t = i / sr, a = Math.exp(-t / 0.16) * Math.min(1, t / 0.03); lp += ((rnd() * 2 - 1) - lp) * (0.5 * Math.exp(-t / 0.3) + 0.06); x[i] = lp * a * 0.09; }
    for (const [t, v] of [[0.011, 0.35], [0.019, 0.22], [0.071, 0.16], [0.118, 0.12], [0.19, 0.08]]) { const o = Math.floor(sr * t * (1 + 0.09 * c + rnd() * 0.05)); for (let i = 0; i < 90; i++) x[o + i] += (v / 22) * Math.exp(-i / 28) * (rnd() * 0.6 + 0.7); }
    // (as loud in all as what goes into it: how much of it is heard is the mix's business)
    for (const v of x) e += v * v; e = 1 / Math.sqrt(e || 1); for (let i = 0; i < n; i++) x[i] *= e;
  }
  return b;
}
/** one beat of a heart, both halves of it: low, and with enough above that a phone, which plays nothing low, has it too @param {number} sr */
function heartbeat(sr) {
  const n = Math.floor(sr * 0.62), x = new Float32Array(n);
  for (const [at, v, k] of [[0, 1, 1], [0.27, 0.66, 1.18]]) for (const [f, a, d] of [[52, 1, 0.09], [96, 0.6, 0.075], [175, 0.5, 0.055], [330, 0.8, 0.045], [480, 0.62, 0.036], [660, 0.3, 0.026]])
    for (let i = 0, o = Math.floor(at * sr); o + i < n; i++) { const t = i / sr; x[o + i] += v * a * Math.sin(2 * Math.PI * f * k * t * (1 - 0.25 * Math.min(1, t / 0.1))) * Math.exp(-t / d) * Math.min(1, t / 0.007) * Math.min(1, (n - o - i) / 900); }
  let e = 0; for (const q of x) e += q * q; e = 0.12 / Math.sqrt(e / n || 1); for (let i = 0; i < n; i++) x[i] *= e;
  return [x];
}
