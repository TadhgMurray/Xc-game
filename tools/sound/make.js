// Samples for sounds that aren't in the game yet (labs.js plays them), beside the ones that are ready for it (js/raceSamples.js).
import { filter, len, level, mix, mode, puff, RATE, TAU } from '../../js/raceSamples.js';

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
