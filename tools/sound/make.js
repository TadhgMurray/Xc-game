// Samples for sounds that aren't in the game yet (labs.js plays them), beside the ones that are ready for it (js/raceSamples.js).
import { filter, len, level, mix, mode, puff, RATE, shout, TAU } from '../../js/raceSamples.js';

export * from '../../js/raceSamples.js';

/** one breath through the mouth. hard 0..1: at 0 a steady blow; at 1 the throat's in it, a rasp over a hoarse note
 * @param {import("../../js/raceSamples.js").Rnd} rnd @param {boolean} inward @param {number} hard */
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
/** a heartbeat, both its sounds, with enough above 150 Hz for a phone to play some of it @param {import("../../js/raceSamples.js").Rnd} rnd */
export function heartbeat(rnd) {
  const o = new Float32Array(len(0.3));
  for (const [t, v, f] of [[0.004, 1, 58], [0.125, 0.7, 72]]) { mode(o, { t, f, dec: 0.035, vol: 0.8 * v, drop: 0.25 }); mode(o, { t, f: f * 2.6, dec: 0.022, vol: 0.55 * v, drop: 0.25 }); mode(o, { t, f: f * 4.7, dec: 0.012, vol: 0.3 * v }); puff(o, rnd, { t, lo: 120, hi: 600, up: 0.004, dec: 0.014, vol: 0.15 * v }); }
  return level([o], 0.2)[0];
}
/** an announcer over a field, too far off and too echoing to make out a word: syllables that aren't any, in sentences that rise and
 * fall, through a loudspeaker's middle band and back off the ground. A loop with no seam: left and right @param {import("../../js/raceSamples.js").Rnd} rnd @param {number} secs */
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
/** @typedef {import('../../js/raceSamples.js').Rnd} Rnd */
const round2 = (/** @type {number} */ n) => [new Float32Array(n), new Float32Array(n)];
/** x into a loop at time t, wrapped at its end, left and right @param {Float32Array[]} o @param {Float32Array} x @param {number} t @param {number} v @param {number} pan */
function lay([L, R], x, t, v, pan) { const n = L.length, i0 = len(t), gl = v * Math.cos((pan + 1) * Math.PI / 4), gr = v * Math.sin((pan + 1) * Math.PI / 4); for (let i = 0; i < x.length; i++) { const j = (i0 + i) % n; L[j] += x[i] * gl; R[j] += x[i] * gr; } }
/** rain on you and by you, as loops with no seam: 'jacket', drops on cloth, a dull tap each; 'grass', thousands of small ticks; 'trees',
 * the drips off leaves, few and heavy @param {Rnd} rnd @param {'jacket' | 'grass' | 'trees'} on @param {number} secs */
export function rainOn(rnd, on, secs) {
  const o = round2(len(secs)), [rate, spread] = { jacket: [26, 0.5], grass: [420, 0.95], trees: [16, 0.95] }[on];
  const bank = Array.from({ length: 24 }, () => {
    const x = new Float32Array(len(0.09));
    if (on === 'jacket') { mode(x, { f: mix(240, 620, rnd()), dec: mix(0.005, 0.011, rnd()), vol: 0.7, drop: 0.2 }); puff(x, rnd, { lo: 700, hi: 3200, up: 0.0006, dec: 0.004, vol: 0.5 }); } else if (on === 'grass') puff(x, rnd, { lo: mix(1500, 3500, rnd()), hi: mix(5000, 9500, rnd()), up: 0.0004, dec: mix(0.0012, 0.004, rnd()), vol: 0.6 }); else { puff(x, rnd, { lo: 900, hi: 4800, up: 0.0005, dec: 0.006, vol: 0.6 }); mode(x, { f: mix(700, 1500, rnd()), dec: 0.006, vol: 0.4, drop: -0.25 }); }
    return x;
  });
  for (let k = 0; k < rate * secs; k++) lay(o, bank[Math.floor(rnd() * 24)], rnd() * secs, 0.12 + rnd() ** 3, (rnd() * 2 - 1) * spread);
  return level(o, 0.12);
}
/** noise with no seam, through a filter run round it twice @param {Rnd} rnd @param {number} n @param {(x: Float32Array) => Float32Array} f */
function endless(rnd, n, f) { const a = new Float32Array(n * 2); for (let i = 0; i < n; i++) a[i] = a[i + n] = rnd() * 2 - 1; return f(a).slice(n); }
/** leaves in the wind: a rush made of many small flutters, a loop with no seam. bare: twigs, thinner and higher @param {Rnd} rnd @param {number} secs @param {boolean} bare */
export function leaves(rnd, secs, bare) {
  const n = len(secs), o = round2(n);
  for (const [k, x] of o.entries()) {
    const y = endless(rnd, n, (a) => filter(filter(a, 'hp', bare ? 900 : 1300, 0.6), 'lp', bare ? 3200 : 6500, 0.6));
    const waves = [3, 5, 8, 13, 31, 47].map((m) => [m * TAU / n, rnd() * TAU]);
    for (let i = 0; i < n; i++) { let g = 0; for (let j = 0; j < 6; j++) g += Math.sin(i * waves[j][0] + waves[j][1] + k); x[i] = y[i] * Math.max(0.05, 0.55 + 0.12 * g) ** 1.6; }
  }
  return level(o, 0.12);
}
/** the wind past your ears: a low rush, a loop with no seam @param {Rnd} rnd @param {number} secs */
export function air(rnd, secs) { const n = len(secs); const [m, l, r] = [0, 1, 2].map(() => endless(rnd, n, (a) => { const hi = filter(Float32Array.from(a), 'bp', 620, 0.8); filter(filter(a, 'lp', 210), 'hp', 70); for (let i = 0; i < a.length; i++) a[i] += hi[i] * 0.16; return a; })); for (let i = 0; i < n; i++) { l[i] = m[i] + 0.6 * l[i]; r[i] = m[i] + 0.6 * r[i]; } return level([l, r], 0.12); } // (mostly the same in both ears)
/** a stream over stones: bubbles, each a small note going up as it closes, over a soft wash. A loop with no seam @param {Rnd} rnd @param {number} secs */
export function stream(rnd, secs) {
  const n = len(secs), o = round2(n);
  for (const x of o) { const y = endless(rnd, n, (a) => filter(filter(a, 'hp', 450), 'lp', 2600)); for (let i = 0; i < n; i++) x[i] = y[i] * 0.09; }
  for (let k = 0; k < secs * 75; k++) { const x = new Float32Array(len(0.07)), f = 380 * 2 ** (rnd() * 2.4); mode(x, { f, dec: mix(0.006, 0.018, rnd()), vol: 0.5, drop: -mix(0.1, 0.4, rnd()) }); lay(o, x, rnd() * secs, 0.1 + rnd() ** 2.5, (rnd() * 2 - 1) * 0.6); }
  return level(o, 0.12);
}
/** a call with the shape of words and none in it: two to four beats, the last held, as someone shouts across a field
 * @param {Rnd} rnd @param {string[]} kinds @param {boolean} high @param {number} gap seconds from beat to beat */
export function call(rnd, kinds, high, gap) {
  const parts = kinds.map((k, i) => { const x = shout(k, rnd, high), m = i < kinds.length - 1 ? Math.min(x.length, len(gap * 0.95)) : x.length, y = x.slice(0, m); for (let j = 0, q = len(0.05); j < q; j++) y[m - 1 - j] *= j / q; return y; });
  const o = new Float32Array(len(gap * (kinds.length - 1)) + parts[parts.length - 1].length + 1); parts.forEach((x, i) => { const i0 = len(gap * i); for (let j = 0; j < x.length && i0 + j < o.length; j++) o[i0 + j] += x[j] * (i % 2 ? 0.8 : 1); });
  return level([o], 0.2)[0];
}
/** the menus: 'tap' a knuckle on a wooden desk; 'back' the same, lower; 'start' two, and a step off; 'place' a number turning over on a
 * board; 'best' three notes on wooden bars, going up @param {Rnd} rnd @param {'tap' | 'back' | 'start' | 'place' | 'best'} what */
export function ui(rnd, what) {
  const o = new Float32Array(len(what === 'best' ? 1.3 : 0.4)), j = mix(0.98, 1.02, rnd());
  const knock = (/** @type {number} */ t, /** @type {number} */ f, /** @type {number} */ v) => { mode(o, { t, f: f * j, dec: 0.011, vol: 0.6 * v }); mode(o, { t, f: f * 2.7 * j, dec: 0.005, vol: 0.3 * v }); puff(o, rnd, { t, lo: 1200, hi: 5200, up: 0.0004, dec: 0.003, vol: 0.25 * v }); };
  if (what === 'tap') knock(0.001, 620, 1); else if (what === 'back') knock(0.001, 430, 1); else if (what === 'start') { knock(0.001, 520, 0.8); knock(0.09, 780, 1); mode(o, { t: 0.09, f: 170, dec: 0.05, vol: 0.4, drop: 0.3 }); } else if (what === 'place') { puff(o, rnd, { lo: 900, hi: 4200, up: 0.0006, dec: 0.006, vol: 0.6 }); mode(o, { f: 1150 * j, dec: 0.004, vol: 0.35 }); puff(o, rnd, { t: 0.026, lo: 1500, hi: 6000, up: 0.0005, dec: 0.004, vol: 0.35 }); } else {
    [523.25, 659.25, 783.99].forEach((f, k) => { const t = 0.001 + k * 0.115; mode(o, { t, f, dec: 0.2, vol: 0.55 }); mode(o, { t, f: f * 3.93, dec: 0.05, vol: 0.18 }); puff(o, rnd, { t, lo: 800, hi: 3500, up: 0.0005, dec: 0.004, vol: 0.12 }); });
  }
  return level([o], what === 'best' ? 0.2 : 0.12)[0];
}
