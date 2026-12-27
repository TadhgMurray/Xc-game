// The rules of the three trial events, with nothing drawn: what an attempt comes to from how hard it was pushed and how well it was timed.
// You and the rivals go through the same functions; a rival's timing is drawn at random, as good as a practised person's.
//
// One idea in all of them: press at the mark, hold, let go at the moment. Pushing harder is worth more, and the moment goes by faster
// (SLOW: how slowly time runs at the mark), so the same slip of the finger costs more.

export const PUSH = ['Safe', 'Strong', 'Hard', 'All out'];
/** what each push is worth of a good mark */
export const WORTH = { long: [0.96, 0.982, 1.0, 1.012], high: [0.962, 0.982, 1.0, 1.011], discus: [0.945, 0.975, 1.0, 1.018] };
/** how slowly time runs at the mark */
export const SLOW = [0.28, 0.4, 0.56, 0.84];
/** how fast the angle climbs while the button is held (long jump), a share of its usual rate */
export const CLIMB = [0.7, 0.9, 1.15, 1.6];

export const LEVELS = [
  { id: 'varsity', name: 'High school varsity', M: { long: 6.05, high: 1.8, discus: 40 }, F: { long: 4.95, high: 1.52, discus: 31 } },
  { id: 'state', name: 'State final', M: { long: 7.0, high: 2.03, discus: 54 }, F: { long: 5.8, high: 1.7, discus: 43 } },
  { id: 'college', name: 'College final', M: { long: 7.85, high: 2.2, discus: 61 }, F: { long: 6.5, high: 1.86, discus: 57 } },
  { id: 'world', name: 'World final', M: { long: 8.15, high: 2.28, discus: 67.5 }, F: { long: 6.92, high: 1.98, discus: 66 } },
];
const cm = (v) => Math.floor(v * 100 + 1e-6) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------------ long jump
export const ANGLE = 21;
/** the speed at the board of someone who jumps M (m/s) */
export const boardSpeed = (M) => 4.2 + 0.78 * M;
/** degrees the takeoff angle climbs in a real second of holding */
export const climbRate = (push) => 42 * CLIMB[push];
export const ANGLE0 = 0;
/**
 * @param {number} M a good mark for them @param {{ push: number, gap: number, angle: number, form?: number }} o gap: from the toe to the line (m; under 0 is over it)
 * @returns {{ foul: string | null, mark: number, full: number, gap: number }} full: from the toe, what was really jumped
 */
export function longJump(M, { push, gap, angle, form = 1 }) {
  const off = (angle - ANGLE) / ANGLE, full = M * 1.012 * form * WORTH.long[push] * Math.max(0.55, 1 - 0.9 * off * off);
  if (gap < 0) return { foul: gap < -0.45 ? 'Ran through' : 'Foul', mark: 0, full, gap };
  return { foul: null, mark: cm(full - gap), full, gap };
}

// ------------------------------------------------------------------ high jump
/** the speed on the curve (m/s) */
export const curveSpeed = (M) => 4.6 + 1.35 * M;
/** how far the takeoff mark is from the bar (m), and how long the way up to the bar takes (s) */
export const TAKE = 1.0, RISE = 0.44;
/**
 * @param {number} M the height they clear on a decent jump @param {{ push: number, off: number, kick: number, bar: number, form?: number }} o
 * off: how far from the mark the foot went down (m, over 0 too close); kick: how far from the moment the legs were snapped up (s of the jump)
 * @returns {{ clear: boolean, over: number, rattle: boolean, lost: { plant: number, kick: number } }} over: by how much (m)
 */
export function highJump(M, { push, off, kick, bar, form = 1 }) {
  const plant = Math.min(0.6, 0.085 * (off / 0.25) ** 2), legs = Math.min(0.5, 0.06 * (kick / 0.07) ** 2);
  const over = M * 1.007 * form * WORTH.high[push] - plant - legs - bar;
  return { clear: over >= -0.012, over, rattle: Math.abs(over) < 0.022, lost: { plant, kick: legs } };
}

// ------------------------------------------------------------------ discus
export const SECTOR = 17.46, CAGE = 38;
/** the turn, in radians before the throw goes straight down the middle: where it begins, the two beats, and how fast it is then (rad/s) */
export const TURN = { from: -9.6, beat: [-6.6, -3.3], w0: 3.4, w1: 8, w2: 13.2 };
/** how fast they turn at an angle, for how well the beats before it were hit (0 to 1) */
export function turnSpeed(a, q) {
  const { from, beat: [b1, b2], w0, w1, w2 } = TURN, mid = w1 * (0.9 + 0.1 * (q[0] ?? 1)), end = w2 * (0.9 + 0.05 * (q[0] ?? 1) + 0.05 * (q[1] ?? 1));
  if (a < b1) return w0 + ((mid - w0) * Math.max(0, a - from)) / (b1 - from) * 0.8;
  if (a < b2) return w0 + (mid - w0) * (0.8 + (0.2 * (a - b1)) / (b2 - b1));
  return mid + ((end - mid) * Math.min(1, (a - b2) / 2.2));
}
/** how well a beat was hit: 1 on it, 0 a good way off @param {number} e seconds of the throw off it */
export const beatOf = (e) => Math.exp(-((e / 0.055) ** 2));
/**
 * @param {number} M a good mark for them @param {{ push: number, q: number[], dir: number, form?: number }} o q: the two beats (0 to 1); dir: where it goes, degrees from the middle (right over 0)
 * @returns {{ foul: string | null, mark: number, full: number, dir: number, cage: boolean }}
 */
export function discus(M, { push, q, dir, form = 1 }) {
  const full = M * 0.99 * form * WORTH.discus[push] * (1 - 0.06 * (1 - q[0]) - 0.1 * (1 - q[1])) * (1 - 0.1 * Math.min(1, (dir / 30) ** 2));
  const cage = Math.abs(dir) > CAGE, out = Math.abs(dir) > SECTOR;
  return { foul: cage ? 'Into the cage' : out ? 'Out of the sector' : null, mark: cage || out ? 0 : cm(full), full, dir, cage };
}

// ------------------------------------------------------------------ people nobody plays
/** a bell curve's number @param {() => number} rnd */
export const bell = (rnd) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
/** how far off a practised person's finger is (s), and how much further when the moment can't be seen coming */
export const HAND = 0.026;
/** no two attempts are the same, however well they are timed: a share of the mark (about 1 cm in the high jump, 5 cm in the long jump) */
export const SPREAD = { long: 0.008, high: 0.005, discus: 0.012 };
export const formOf = (ev, rnd) => 1 + bell(rnd) * SPREAD[ev];
/** one attempt by somebody nobody plays @param {'long' | 'high' | 'discus'} ev @param {number} M @param {number} push @param {() => number} rnd @param {number} [bar] @param {number} [hand] */
export function auto(ev, M, push, rnd, bar = 0, hand = HAND) {
  const slip = () => bell(rnd) * hand * SLOW[push];
  const form = formOf(ev, rnd);
  if (ev === 'long') {
    const v = boardSpeed(M), sd = hand * SLOW[push] * v;
    return longJump(M, { push, gap: sd * 1.05 + slip() * v, angle: clamp(ANGLE + bell(rnd) * hand * 1.3 * climbRate(push), 2, 48), form });
  }
  if (ev === 'high') return highJump(M, { push, off: slip() * curveSpeed(M), kick: slip() * 1.5, bar, form });
  const q = [beatOf(slip()), beatOf(slip())];
  return discus(M, { push, q, dir: (slip() * turnSpeed(0, q) * 180) / Math.PI, form });
}
/** how hard a rival goes: one in the book first, then what they need @param {{ best: number, round: number, need: number, M: number }} o */
export function rivalPush({ best, round, need, M }, rnd) {
  if (!best) return round > 1 ? 0 : 1 + (rnd() < 0.35 ? 1 : 0);
  return need > M * 1.0 ? 3 : 2 + (rnd() < 0.25 ? 1 : 0);
}

// ------------------------------------------------------------------ the field
const NAMES = {
  M: ['Dre Okafor', 'Milo Hartwell', 'Tavion Price', 'Ezra Lindqvist', 'Cole Barragan', 'Jonah Whitlock', 'Marcus Teo', 'Rafi Delgado', 'Will Sorensen', 'Isaac Boateng', 'Theo Marchetti', 'Kai Nakoa'],
  F: ['Amara Okafor', 'Lena Hartwell', 'Tess Price', 'Ingrid Lindqvist', 'Sofia Barragan', 'June Whitlock', 'Mei Teo', 'Paloma Delgado', 'Greta Sorensen', 'Abena Boateng', 'Chiara Marchetti', 'Leilani Nakoa'],
};
/** how far apart people are, by event */
const WIDE = { long: 0.75, high: 0.5, discus: 1 };
/** eleven rivals about as good as you, the best of them a little better @param {'M' | 'F'} sex @param {number} M @param {() => number} rnd @param {string} ev @param {number} n */
export const fieldOf = (sex, M, rnd, ev = 'long', n = 11) => {
  const spread = [0.028, 0.016, 0.008, 0, -0.008, -0.018, -0.028, -0.04, -0.052, -0.066, -0.08], L = NAMES[sex].slice();
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  return spread.slice(0, n).map((d, i) => ({ name: L[i], M: M * (1 + (d + (rnd() - 0.5) * 0.012) * WIDE[ev]) }));
};
/** the bars of a high jump for people who clear about M: every 5 cm (3 for the world), then closer as it gets hard */
export function barsFor(M) {
  const out = []; let h = Math.round((M * 0.885) * 20) / 20;
  while (h < M * 1.12) { out.push(Math.round(h * 100) / 100); h += h < M * 0.95 ? 0.05 : h < M * 1.0 ? 0.03 : 0.02; }
  return out;
}
export const seeded = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
