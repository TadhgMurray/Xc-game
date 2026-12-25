// The crowd's voices, as samples (audio.js plays them).
//
// White noise through a few band-pass filters was meant for a crowd and sounded like static. These are voices, made
// once: each a buzz at a speaking pitch through the mouth's two lowest resonances, moving from vowel to vowel a
// syllable at a time, so many of them together are the murmur of people talking (or, louder, higher and held, people
// cheering). Every syllable wraps around the buffer's end, so it loops without a seam.
const VOWELS = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [500, 1500], [660, 1700], [440, 1020]];
/** how many samples a second */
export const VOICE_RATE = 22050;
/** made a couple of milliseconds at a time (a generator: the caller lets the page breathe between)
 * @param {{ n: number, f0: number[], syl: number[], gap: number[], vol: number, rise: number, held: number, seed: number }} o
 * @returns {Generator<void, Float32Array>} */
function* voiceSamples(o) {
  const sr = VOICE_RATE, len = sr * 4, out = new Float32Array(len);
  let seed = o.seed, t0 = performance.now();
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const between = (/** @type {number[]} */ [lo, hi]) => lo + rnd() * (hi - lo);
  for (let v = 0; v < o.n; v++) {
    const base = between(o.f0), amp = 0.25 + rnd() * 0.75, bright = 0.6 + rnd() * 0.4;
    let t = Math.floor(rnd() * len), ph = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0, c1 = 0, c2 = 0;
    const r1 = 0.965, r2 = 0.95;
    let [F1, F2] = VOWELS[Math.floor(rnd() * VOWELS.length)];
    while (t < len * 2) { // around the buffer and on a little, so its start is as busy as the rest
      if (t >= len && rnd() < 0.5) break;
      const held = rnd() < o.held, dur = Math.floor(sr * (held ? between([0.45, 1.3]) : between(o.syl)));
      const [G1, G2] = VOWELS[Math.floor(rnd() * VOWELS.length)], f0 = base * (0.9 + rnd() * 0.2);
      for (let k = 0; k < dur; k++) {
        const u = k / dur, i = (t + k) % len;
        if (!(k & 31)) { // the mouth moving to the next vowel, the resonances following
          F1 += (G1 - F1) * 0.12; F2 += (G2 - F2) * 0.12;
          c1 = 2 * r1 * Math.cos((2 * Math.PI * F1) / sr); c2 = 2 * r2 * Math.cos((2 * Math.PI * F2) / sr);
        }
        const f = f0 * (1 + o.rise * (held ? u : Math.sin(Math.PI * u) * 0.3)) * (1 + 0.01 * Math.sin(k * 0.0031 * (v + 3)));
        ph += f / sr; if (ph >= 1) ph -= 1;
        const x = (1 - 2 * ph) * bright + (rnd() - 0.5) * 0.25; // the buzz, a breath of air in it
        // the two resonances (two-pole, a fixed bandwidth each)
        const yA = x * (1 - r1) + c1 * y1 - r1 * r1 * y2; y2 = y1; y1 = yA;
        const yB = x * (1 - r2) + c2 * z1 - r2 * r2 * z2; z2 = z1; z1 = yB;
        const env = Math.sin(Math.PI * Math.min(1, u * (held ? 6 : 2.5), (1 - u) * (held ? 3 : 2.5)) / 2);
        out[i] += (yA + yB * 0.6) * env * amp;
      }
      t += dur + Math.floor(sr * between(o.gap) * (rnd() < 0.2 ? 4 : 1)); // a pause, now and then a longer one
      // a couple of milliseconds at a time (a whole voice was a dropped frame or two, mid-race)
      if (performance.now() - t0 > 2) { yield; t0 = performance.now(); }
    }
  }
  yield;
  // the crowd's a little way off: its top end softened, then brought to a set level
  let lp = 0, peak = 0;
  for (let i = 0; i < len * 2; i++) { const j = i % len; lp += (out[j] - lp) * 0.45; if (i >= len) { out[j] = lp; peak = Math.max(peak, Math.abs(lp)); } }
  for (let i = 0; i < len; i++) out[i] *= o.vol / (peak || 1);
  return out;
}
/** the crowd's two: its murmur and its cheer @returns {Generator<void, Float32Array[]>} */
export function* crowdSamples() {
  return [
    yield* voiceSamples({ n: 16, f0: [95, 240], syl: [0.08, 0.22], gap: [0.03, 0.18], vol: 0.8, rise: 0.15, held: 0.03, seed: 9173 }),
    yield* voiceSamples({ n: 26, f0: [170, 420], syl: [0.12, 0.3], gap: [0.05, 0.4], vol: 0.9, rise: 0.35, held: 0.5, seed: 4421 }),
  ];
}
