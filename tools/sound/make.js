// Samples for sounds that aren't in the game yet (labs.js plays them): made from noise and sums of sines, nothing
// recorded. Plain arrays, no audio context, so they can be made on a worker. The same seed gives the same samples.

export const RATE = 32000;
const TAU = Math.PI * 2;
/** @param {number} seed */
export const rngOf = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** @typedef {() => number} Rnd */
const len = (/** @type {number} */ s) => Math.ceil(s * RATE);
const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ u) => a + (b - a) * u;

/** a filter over a sample, in place: 'lp', 'hp' or 'bp' (peak 1); f may move: f(u), u 0..1
 * @param {Float32Array} x @param {'lp' | 'hp' | 'bp'} type @param {number | ((u: number) => number)} f @param {number} [q] */
export function filter(x, type, f, q = 0.707) {
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const set = (/** @type {number} */ fr) => {
    const w = TAU * Math.min(fr, RATE * 0.45) / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; } else if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else { b0 = b2 = (1 + c) / 2; b1 = -1 - c; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 = (-2 * c) / a0; a2 = (1 - al) / a0;
  };
  if (typeof f === 'number') set(f);
  for (let i = 0; i < x.length; i++) {
    if (typeof f !== 'number' && !(i & 15)) set(f(i / x.length));
    const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y;
  }
  return x;
}
/** add noise between lo and hi Hz, up in `at`, falling by e every `dec` seconds @param {Float32Array} out @param {Rnd} rnd
 * @param {{ t?: number, lo: number, hi: number, up?: number, dec: number, vol: number }} o */
function puff(out, rnd, { t = 0, lo, hi, up = 0.002, dec, vol }) {
  const n = Math.min(len(up + dec * 7), out.length - len(t)), x = new Float32Array(Math.max(1, n)), i0 = len(t);
  for (let i = 0; i < n; i++) x[i] = rnd() * 2 - 1;
  filter(x, 'hp', lo); filter(x, 'lp', hi);
  // (the narrower the band, the less of the noise is left in it: brought back to one level)
  const k = vol / Math.sqrt(Math.min(1, (hi - lo) / (RATE / 2)) + 0.02) * 0.5;
  for (let i = 0; i < n; i++) { const s = i / RATE; out[i0 + i] += x[i] * k * (s < up ? s / up : Math.exp(-(s - up) / dec)); }
}
/** add a struck mode: a sine dying away, its pitch falling a little @param {Float32Array} out @param {{ t?: number, f: number, dec: number, vol: number, drop?: number }} o */
function mode(out, { t = 0, f, dec, vol, drop = 0 }) {
  const i0 = len(t), n = Math.min(len(dec * 7), out.length - i0); let ph = 0;
  for (let i = 0; i < n; i++) { const s = i / RATE; ph += TAU * f * (1 - drop * Math.min(1, s / (dec * 2))) / RATE; out[i0 + i] += Math.sin(ph) * vol * Math.min(1, s / 0.0012) * Math.exp(-s / dec); }
}
/** add grit: small stones and stems, thickest at once and thinning out @param {Float32Array} out @param {Rnd} rnd
 * @param {{ t?: number, n: number, over: number, lo: number, hi: number, vol: number }} o */
function grit(out, rnd, { t = 0, n, over, lo, hi, vol }) {
  for (let k = 0; k < n; k++) mode(out, { t: t - Math.log(1 - rnd() * 0.98) * over, f: mix(lo, hi, rnd() ** 1.5), dec: 0.0008 + rnd() * 0.003, vol: vol * (0.15 + rnd() ** 3) });
}
const peak = (/** @type {Float32Array} */ x) => { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); return p; };
/** to a level by its loudest twentieth of a second (peaks alone say little about how loud a click is) @param {Float32Array[]} xs @param {number} rms */
function level(xs, rms) {
  let e = 0; const w = len(0.05);
  for (let i = 0; i < xs[0].length; i += w) { let s = 0; for (const x of xs) for (let j = i; j < Math.min(x.length, i + w); j++) s += x[j] * x[j]; e = Math.max(e, s / (w * xs.length)); }
  const k = Math.min(rms / Math.sqrt(e || 1), 0.98 / Math.max(...xs.map(peak), 1e-9));
  for (const x of xs) for (let i = 0; i < x.length; i++) x[i] *= k;
  return xs;
}

/** what a shoe does on each surface: it lands, and a tenth of a second later pushes off
 * @type {Record<string, (o: Float32Array, r: Rnd, j: (a: number, b: number) => number) => void>} */
const FEET = {
  grass(o, r, j) {
    mode(o, { f: j(78, 98), dec: 0.03, vol: 0.32, drop: 0.3 }); mode(o, { f: j(165, 210), dec: 0.02, vol: 0.5, drop: 0.2 }); mode(o, { f: j(290, 380), dec: 0.012, vol: 0.4 });
    puff(o, r, { lo: 350, hi: 1900, up: 0.004, dec: 0.028, vol: 0.5 }); puff(o, r, { lo: 2200, hi: 6500, up: 0.02, dec: 0.035, vol: 0.1 });
    puff(o, r, { t: j(0.095, 0.125), lo: 900, hi: 4200, up: 0.012, dec: 0.022, vol: 0.14 });
  },
  dirt(o, r, j) {
    mode(o, { f: j(92, 115), dec: 0.026, vol: 0.3, drop: 0.3 }); mode(o, { f: j(210, 270), dec: 0.016, vol: 0.5 }); mode(o, { f: j(420, 540), dec: 0.009, vol: 0.4 });
    puff(o, r, { lo: 500, hi: 2800, up: 0.002, dec: 0.022, vol: 0.55 }); grit(o, r, { n: 26, over: 0.022, lo: 1800, hi: 7000, vol: 0.16 });
    const t = j(0.095, 0.12); puff(o, r, { t, lo: 1200, hi: 5000, up: 0.008, dec: 0.02, vol: 0.18 }); grit(o, r, { t, n: 18, over: 0.025, lo: 2200, hi: 8000, vol: 0.12 });
  },
  paved(o, r, j) {
    mode(o, { f: j(170, 210), dec: 0.012, vol: 0.4 }); mode(o, { f: j(850, 1150), dec: 0.005, vol: 0.4 }); mode(o, { f: j(1700, 2300), dec: 0.0035, vol: 0.35 });
    puff(o, r, { lo: 800, hi: 5000, up: 0.0008, dec: 0.007, vol: 0.7 });
    for (let k = 0; k < 4; k++) mode(o, { t: r() * 0.014, f: j(4200, 7600), dec: 0.002, vol: 0.22 }); // the spikes' tips
    puff(o, r, { t: j(0.09, 0.11), lo: 1500, hi: 6000, up: 0.004, dec: 0.01, vol: 0.12 });
  },
  woods(o, r, j) {
    mode(o, { f: j(85, 105), dec: 0.028, vol: 0.28, drop: 0.3 }); mode(o, { f: j(190, 240), dec: 0.016, vol: 0.4 });
    puff(o, r, { lo: 700, hi: 3600, up: 0.006, dec: 0.035, vol: 0.4 }); grit(o, r, { n: 45, over: 0.04, lo: 1200, hi: 6000, vol: 0.2 });
    grit(o, r, { t: j(0.09, 0.12), n: 30, over: 0.035, lo: 1500, hi: 6500, vol: 0.15 });
  },
  gravel(o, r, j) {
    mode(o, { f: j(120, 150), dec: 0.016, vol: 0.3 }); puff(o, r, { lo: 900, hi: 5000, up: 0.003, dec: 0.03, vol: 0.45 });
    grit(o, r, { n: 110, over: 0.035, lo: 1300, hi: 7500, vol: 0.3 }); grit(o, r, { t: j(0.085, 0.11), n: 80, over: 0.035, lo: 1500, hi: 8000, vol: 0.24 });
  },
  mud(o, r, j) {
    mode(o, { f: j(70, 90), dec: 0.035, vol: 0.5 });
    for (const [t, d, a, b, v] of [[0, 0.1, 1100, 320, 1], [j(0.1, 0.13), 0.07, 350, 1300, 0.7]]) { // down into it, and pulled out
      const x = new Float32Array(len(d)); for (let i = 0; i < x.length; i++) x[i] = (r() * 2 - 1) * Math.sin(Math.PI * Math.sqrt(i / x.length)) * (0.5 + 0.5 * Math.sin(i * 0.011 * (1 + r() * 0.02)));
      filter(x, 'bp', (u) => a * (b / a) ** u, 3); const i0 = len(t); for (let i = 0; i < x.length && i0 + i < o.length; i++) o[i0 + i] += x[i] * v * 2.2;
    }
  },
  track(o, r, j) {
    mode(o, { f: j(150, 185), dec: 0.02, vol: 0.45 }); mode(o, { f: j(380, 480), dec: 0.011, vol: 0.45 });
    puff(o, r, { lo: 900, hi: 4200, up: 0.0015, dec: 0.014, vol: 0.5 }); puff(o, r, { t: j(0.085, 0.105), lo: 1300, hi: 5200, up: 0.01, dec: 0.012, vol: 0.2 });
  },
  sand(o, r) { puff(o, r, { lo: 200, hi: 1700, up: 0.012, dec: 0.045, vol: 0.6 }); puff(o, r, { t: 0.11, lo: 500, hi: 2600, up: 0.02, dec: 0.035, vol: 0.25 }); },
  water(o, r, j) { puff(o, r, { lo: 400, hi: 5000, up: 0.004, dec: 0.07, vol: 0.7 }); for (let k = 0; k < 14; k++) mode(o, { t: 0.02 + r() * 0.2, f: j(500, 1900), dec: 0.008, vol: 0.2, drop: -0.35 }); },
};
export const SURFACES = Object.keys(FEET);
/** a footfall on a surface @param {string} kind @param {Rnd} rnd */
export function footfall(kind, rnd) {
  const o = new Float32Array(len(0.32)); (FEET[kind] ?? FEET.grass)(o, rnd, (a, b) => mix(a, b, rnd()));
  for (let i = 0, n = len(0.03); i < n; i++) o[o.length - 1 - i] *= i / n;
  return level([filter(o, 'hp', 110)], 0.2)[0]; // (a phone's speaker has nothing under a few hundred Hz: the thud's upper half is what's heard)
}
/** hundreds of feet at once, near and far, as a loop with no seam: left and right @param {string} kind @param {Rnd} rnd @param {{ secs: number, perSec: number }} o */
export function herd(kind, rnd, { secs, perSec }) {
  const n = len(secs), L = new Float32Array(n), R = new Float32Array(n);
  const near = Array.from({ length: 10 }, () => footfall(kind, rnd)), far = near.map((x) => filter(Float32Array.from(x), 'lp', 1300));
  // (runners side by side fall half into step: the feet come in waves, about three a second)
  const waves = Math.round(secs * 2.95), beat = (/** @type {number} */ t) => len(t + 0.45 * secs / waves / TAU * Math.sin(TAU * t * waves / secs)) % n;
  for (let k = 0; k < secs * perSec; k++) {
    const d = Math.sqrt(mix(1.5 ** 2, 26 ** 2, rnd())), a = (1 / (1 + (d / 5) ** 1.3)) * (0.6 + rnd() * 0.6), pan = (rnd() * 2 - 1) * 0.95, i0 = beat(rnd() * secs);
    const x = (d > 9 ? far : near)[Math.floor(rnd() * 10)], gl = a * Math.cos((pan + 1) * Math.PI / 4), gr = a * Math.sin((pan + 1) * Math.PI / 4);
    for (let i = 0; i < x.length; i++) { const j = (i0 + i) % n; L[j] += x[i] * gl; R[j] += x[i] * gr; }
  }
  return level([L, R], 0.2);
}
/** the starter's pistol in the open: a crack, the ground, then the trees and hills giving it back, left and right @param {Rnd} rnd */
export function gunshot(rnd) {
  const n = len(2.6), dry = new Float32Array(len(0.5));
  for (let i = 0, m = len(0.0011); i < m; i++) dry[i] = (1 - (2 * i) / m) * 1.4; // the pressure up and as far down
  puff(dry, rnd, { lo: 900, hi: 11000, up: 0.0002, dec: 0.006, vol: 1.1 }); puff(dry, rnd, { lo: 250, hi: 3200, up: 0.001, dec: 0.045, vol: 0.6 });
  mode(dry, { f: 150, dec: 0.04, vol: 0.7, drop: 0.5 });
  const L = new Float32Array(n), R = new Float32Array(n);
  /** @param {Float32Array} x @param {number} t @param {number} v @param {number} pan */
  const add = (x, t, v, pan) => { const i0 = len(t), gl = v * Math.cos((pan + 1) * Math.PI / 4), gr = v * Math.sin((pan + 1) * Math.PI / 4); for (let i = 0; i < x.length && i0 + i < n; i++) { L[i0 + i] += x[i] * gl; R[i0 + i] += x[i] * gr; } };
  add(dry, 0, 1.4, 0); add(filter(Float32Array.from(dry), 'lp', 5000), 0.0045, 0.5, 0);
  const soft = [2600, 1700, 1000].map((f) => filter(filter(Float32Array.from(dry), 'lp', f), 'hp', 120));
  for (let k = 0; k < 26; k++) { const t = 0.07 + 1.1 * (k / 26) ** 1.4 + rnd() * 0.03; add(soft[Math.min(2, Math.floor(t * 4))], t, 0.55 * Math.exp(-t / 0.33) * (0.4 + rnd()), (rnd() * 2 - 1) * 0.9); }
  for (const x of [L, R]) puff(x, rnd, { t: 0.05, lo: 200, hi: 1300, up: 0.12, dec: 0.32, vol: 0.07 });
  for (const x of [L, R]) for (let i = 0, m = len(0.3); i < m; i++) x[n - 1 - i] *= i / m;
  const p = Math.max(peak(L), peak(R)); for (const x of [L, R]) for (let i = 0; i < n; i++) x[i] *= 0.98 / p;
  return [L, R];
}

/** shouts without words. Formants from and to (Hz), the pitch's path (u 0..1), how long
 * @type {Record<string, { a: number[], b: number[], f: (u: number) => number, d: [number, number] }>} */
const SHOUTS = {
  woo: { a: [340, 820, 2350, 3300], b: [360, 900, 2400, 3300], f: (u) => 1 + 0.75 * Math.min(1, u / 0.3) ** 0.8 - 0.35 * Math.max(0, (u - 0.7) / 0.3), d: [0.6, 1.1] },
  hey: { a: [560, 1800, 2550, 3500], b: [420, 2100, 2800, 3600], f: (u) => 1 + 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.3)) - 0.12 * u, d: [0.35, 0.6] },
  yeh: { a: [330, 2050, 2800, 3500], b: [720, 1350, 2500, 3500], f: (u) => 1.05 + 0.22 * Math.sin(Math.PI * u) - 0.25 * u * u, d: [0.45, 0.8] },
  aah: { a: [720, 1200, 2600, 3500], b: [680, 1150, 2550, 3400], f: (u) => 1 + 0.18 * Math.sin(Math.PI * u), d: [0.8, 1.5] },
};
export const SHOUT_KINDS = Object.keys(SHOUTS);
/** @param {string} kind @param {Rnd} rnd @param {boolean} high a higher voice */
export function shout(kind, rnd, high) {
  const S = SHOUTS[kind], n = len(mix(S.d[0], S.d[1], rnd())), tract = high ? mix(1.1, 1.2, rnd()) : mix(0.95, 1.05, rnd());
  const f0 = high ? mix(310, 430, rnd()) : mix(170, 270, rnd()), src = new Float32Array(n), out = new Float32Array(n);
  const vib = mix(4.5, 6.5, rnd()), rough = mix(0.01, 0.03, rnd()); let ph = 0, jit = 0, tilt = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n; if (!(i & 63)) jit += ((rnd() * 2 - 1) * rough - jit) * 0.4;
    const st = f0 * S.f(u) * (1 + jit + 0.008 * Math.sin(TAU * vib * i / RATE)) / RATE;
    ph += st; if (ph >= 1) ph -= 1;
    let y = 1 - 2 * ph; // a saw with its corner rounded, so it has no whine of its own
    if (ph < st) { const t = ph / st; y -= 1 - (2 * t - t * t); } else if (ph > 1 - st) { const t = (ph - 1) / st; y += t * t + 2 * t + 1; }
    tilt += (y - tilt) * 0.55;
    src[i] = tilt + (rnd() * 2 - 1) * 0.12;
  }
  [[90, 1], [110, 0.8], [170, 0.5], [240, 0.3]].forEach(([bw, g], k) => {
    const x = filter(Float32Array.from(src), 'bp', (u) => tract * mix(S.a[k], S.b[k], Math.min(1, u * 1.6)), (S.a[k] / bw) * 0.7);
    for (let i = 0; i < n; i++) out[i] += x[i] * g;
  });
  const up = 0.045, down = mix(0.12, 0.25, rnd());
  for (let i = 0; i < n; i++) { const s = i / RATE, e = (n - i) / RATE; out[i] *= Math.min(1, s / up) * Math.min(1, e / down) ** 1.5; }
  return level([filter(filter(out, 'hp', 180), 'lp', 5200)], 0.2)[0];
}
/** one clap of one pair of hands, always about the same for them @param {Rnd} rnd @param {number} f @param {Float32Array} out @param {number} t @param {number} v */
function clap(rnd, f, out, t, v) {
  puff(out, rnd, { t, lo: f * 0.55, hi: f * 2.1, up: 0.0006, dec: 0.006, vol: 0.8 * v }); puff(out, rnd, { t: t + 0.0015 + rnd() * 0.002, lo: f, hi: f * 4, up: 0.0004, dec: 0.0035, vol: 0.4 * v });
  mode(out, { t, f: f * mix(0.92, 1.08, rnd()), dec: 0.006, vol: 0.35 * v });
}
/** someone clapping for a few seconds @param {Rnd} rnd */
export function clapper(rnd) {
  const o = new Float32Array(len(3)), gap = mix(0.21, 0.29, rnd()), f = mix(850, 1700, rnd());
  for (let t = 0.01; t < 2.7; t += gap * mix(0.93, 1.07, rnd())) clap(rnd, f, o, t, mix(0.65, 1, rnd()) * Math.min(1, (2.9 - t) / 0.8));
  return level([o], 0.2)[0];
}
/** a crowd clapping, as a loop with no seam: left and right @param {Rnd} rnd @param {number} people @param {number} secs */
export function applause(rnd, people, secs) {
  const n = len(secs), L = new Float32Array(n), R = new Float32Array(n);
  for (let p = 0; p < people; p++) {
    const f = mix(750, 1900, rnd()), gap = secs / Math.round(secs / mix(0.2, 0.31, rnd())), v = 0.25 + rnd() ** 2, pan = rnd() * 2 - 1, t0 = rnd() * secs;
    const bank = Array.from({ length: 4 }, () => { const x = new Float32Array(len(0.06)); clap(rnd, f, x, 0, 1); return x; }), gl = v * Math.cos((pan + 1) * Math.PI / 4), gr = v * Math.sin((pan + 1) * Math.PI / 4);
    for (let k = 0; k < Math.round(secs / gap); k++) { const x = bank[Math.floor(rnd() * 4)], i0 = len(t0 + k * gap + (rnd() - 0.5) * 0.03) % n, a = mix(0.6, 1, rnd()); for (let i = 0; i < x.length; i++) { const j = (i0 + i) % n; L[j] += x[i] * gl * a; R[j] += x[i] * gr * a; } }
  }
  return level([L, R], 0.15);
}
/** a cowbell shaken for a second or two: a dented sheet-metal bell, each stroke damped by the hand @param {Rnd} rnd */
export function cowbell(rnd) {
  const o = new Float32Array(len(2.2)), f = mix(520, 780, rnd()), end = mix(1, 1.8, rnd()), gap = mix(0.085, 0.12, rnd());
  const parts = [[1, 0.5, 0.09], [1.47, 0.6, 0.07], [2.09, 0.35, 0.05], [2.56, 0.3, 0.05], [3.4, 0.25, 0.035], [4.7, 0.2, 0.025], [6.1, 0.12, 0.015]].map(([m, v, d]) => [m * mix(0.98, 1.02, rnd()), v, d]);
  for (let t = 0.01, k = 0; t < end; t += gap * mix(0.9, 1.12, rnd()), k++) {
    const v = (k % 2 ? 0.7 : 1) * mix(0.75, 1, rnd());
    for (const [m, a, d] of parts) mode(o, { t, f: f * m, dec: d * (k % 2 ? 0.8 : 1), vol: a * v * mix(0.7, 1.1, rnd()) }); puff(o, rnd, { t, lo: 2500, hi: 8000, up: 0.0003, dec: 0.003, vol: 0.25 * v });
  }
  return level([o], 0.2)[0];
}
/** a crowd cheering, as a loop with no seam: left and right, out of shouts @param {Rnd} rnd @param {Float32Array[]} bank @param {{ secs: number, voices: number }} o */
export function roar(rnd, bank, { secs, voices }) {
  const n = len(secs), L = new Float32Array(n), R = new Float32Array(n);
  for (let k = 0; k < voices * secs; k++) {
    const x = bank[Math.floor(rnd() * bank.length)], sp = mix(0.82, 1.22, rnd()), v = 0.12 + rnd() ** 2.5, pan = rnd() * 2 - 1, i0 = Math.floor(rnd() * n), m = Math.floor(x.length / sp) - 1;
    const gl = v * Math.cos((pan + 1) * Math.PI / 4), gr = v * Math.sin((pan + 1) * Math.PI / 4);
    for (let i = 0; i < m; i++) { const p = i * sp, a = Math.floor(p), y = x[a] + (x[a + 1] - x[a]) * (p - a), j = (i0 + i) % n; L[j] += y * gl; R[j] += y * gr; }
  }
  return level([L, R], 0.2);
}
/** the starter's whistle: a pea in it, one long blast @param {Rnd} rnd */
export function whistle(rnd) {
  const n = len(0.75), o = new Float32Array(n); let ph = 0, ph2 = 0;
  for (let i = 0; i < n; i++) { const s = i / RATE, tr = Math.sin(TAU * 38 * s), f = 2750 * (1 + 0.012 * tr); ph += f / RATE; ph2 += (f * 1.19) / RATE; const e = Math.min(1, s / 0.02, (n - i) / RATE / 0.05); o[i] = (Math.sin(TAU * ph) + 0.5 * Math.sin(TAU * ph2) + (rnd() * 2 - 1) * 0.08) * (0.72 + 0.28 * tr) * e; }
  return level([o], 0.2)[0];
}
/** one breath through the mouth. hard 0..1: at 0 a steady blow; at 1 the throat's in it, a rasp over a hoarse note
 * @param {Rnd} rnd @param {boolean} inward @param {number} hard */
export function breath(rnd, inward, hard) {
  const n = len(inward ? mix(0.42, 0.3, hard) : mix(0.5, 0.36, hard)), air = new Float32Array(n), out = new Float32Array(n);
  let rough = 0; for (let i = 0; i < n; i++) { if (!(i & 127)) rough += (rnd() - rough) * 0.5; air[i] = (rnd() * 2 - 1) * (1 - hard * 0.5 * rough); }
  const r = mix(0.93, 1.07, rnd());
  // (in, the mouth narrows and it hisses; out, it falls open: "hah")
  for (const [a, b, q, v] of inward ? [[1250, 1500, 1.6, 0.6], [2300, 2700, 2, 0.6], [4300, 4800, 1.6, 0.3]] : [[820, 640, 2, 1], [1450, 1150, 2.4, 0.75], [2700, 2400, 2, 0.35], [4200, 3600, 1.5, 0.12]]) {
    const x = filter(Float32Array.from(air), 'bp', (u) => r * mix(a, b, u), q); for (let i = 0; i < n; i++) out[i] += x[i] * v * Math.sqrt(q);
  }
  if (hard > 0.5) { // the hoarse note
    const x = new Float32Array(n), f0 = (inward ? 250 : 135) * r; let ph = 0; for (let i = 0; i < n; i++) { ph += (f0 * (1 - 0.18 * i / n) * (1 + 0.05 * (rnd() - 0.5))) / RATE; if (ph >= 1) ph -= 1; x[i] = (ph < 0.12 ? 1 : -0.13) + (rnd() - 0.5) * 0.5; }
    filter(x, 'bp', inward ? 900 : 700, 1); for (let i = 0; i < n; i++) out[i] += x[i] * (hard - 0.5) * (inward ? 0.18 : 0.42);
  }
  const top = inward ? 0.6 : 0.16; for (let i = 0; i < n; i++) { const u = i / n; out[i] *= u < top ? Math.sin((u / top) * Math.PI / 2) ** 1.4 : Math.cos(((u - top) / (1 - top)) * Math.PI / 2) ** 1.6; }
  return level([out], inward ? 0.13 : 0.2)[0];
}
/** a heartbeat, both its sounds, with enough above 150 Hz for a phone to play some of it @param {Rnd} rnd */
export function heartbeat(rnd) {
  const o = new Float32Array(len(0.3));
  for (const [t, v, f] of [[0.004, 1, 58], [0.125, 0.7, 72]]) { mode(o, { t, f, dec: 0.035, vol: 0.8 * v, drop: 0.25 }); mode(o, { t, f: f * 2.6, dec: 0.022, vol: 0.55 * v, drop: 0.25 }); mode(o, { t, f: f * 4.7, dec: 0.012, vol: 0.3 * v }); puff(o, rnd, { t, lo: 120, hi: 600, up: 0.004, dec: 0.014, vol: 0.15 * v }); }
  return level([o], 0.2)[0];
}
/** an announcer over a field, too far off and too echoing to make out a word: syllables that aren't any, in sentences that rise and
 * fall, through a loudspeaker's middle band and back off the ground. A loop with no seam: left and right @param {Rnd} rnd @param {number} secs */
export function announcer(rnd, secs) {
  const n = len(secs), src = new Float32Array(n), V = [[700, 1150, 2500], [480, 1750, 2500], [320, 2150, 2800], [520, 900, 2400], [340, 950, 2300], [560, 1450, 2450]];
  let t = 0.1;
  while (t < secs - 1.2) { // a sentence, then a breath
    const syl = 6 + Math.floor(rnd() * 11), top = mix(128, 165, rnd());
    for (let k = 0; k < syl && t < secs - 0.9; k++) {
      const d = mix(0.1, 0.24, rnd()) * (k === syl - 1 ? 1.7 : 1), m = len(d), x = new Float32Array(m), a = V[Math.floor(rnd() * 6)], b = V[Math.floor(rnd() * 6)], lift = rnd() < 0.25 ? 1.22 : 1; let ph = 0, tilt = 0;
      for (let i = 0; i < m; i++) { const u = i / m; ph += (top * lift * (1.08 - 0.3 * (k + u) / syl) * (1 + 0.05 * Math.sin(Math.PI * u))) / RATE; if (ph >= 1) ph -= 1; tilt += (1 - 2 * ph - tilt) * 0.4; x[i] = tilt + (rnd() - 0.5) * 0.08; }
      const o = new Float32Array(m); [0, 1, 2].forEach((j) => { const y = filter(Float32Array.from(x), 'bp', (u) => mix(a[j], b[j], u), [7, 11, 12][j]); for (let i = 0; i < m; i++) o[i] += y[i] * [1, 0.7, 0.35][j]; });
      for (let i = 0, i0 = len(t); i < m && i0 + i < n; i++) { const u = i / m; src[i0 + i] += o[i] * Math.min(1, u * 6, (1 - u) * 4) * lift; }
      if (rnd() < 0.5) puff(src, rnd, { t, lo: 1800, hi: 5000, up: 0.012, dec: 0.02, vol: 0.12 });
      t += d + (rnd() < 0.15 ? 0.09 : 0.015);
    }
    t += mix(0.5, 1.3, rnd());
  }
  level([src], 0.3); for (let i = 0; i < n; i++) src[i] = Math.tanh(src[i] * 2.2); // (the horn, driven)
  filter(src, 'hp', 420, 0.9); filter(src, 'lp', 2600, 0.9);
  const L = new Float32Array(n), R = new Float32Array(n), far = filter(Float32Array.from(src), 'lp', 1300);
  for (const [dt, v, pan, y] of /** @type {[number, number, number, Float32Array][]} */ ([[0, 0.7, -0.35, src], [0.028, 0.6, 0.5, src], [0.19, 0.5, 0.7, far], [0.33, 0.42, -0.8, far], [0.56, 0.3, 0.3, far], [0.83, 0.2, -0.4, far]])) { const k = len(dt); for (let i = 0; i < n; i++) { const j = (i + k) % n; L[j] += y[i] * v * Math.cos((pan + 1) * Math.PI / 4); R[j] += y[i] * v * Math.sin((pan + 1) * Math.PI / 4); } }
  return level([L, R], 0.2);
}
