// Where everybody waits between goes: the teams' tents and benches on the grass off to the side, the others sitting and warming up there, and you
// back from yours. Only looked at: nothing here is pressed for.
import { blend, pose, running } from './figure.js';
import { mix, smooth } from './act.js';
import { rgb } from './stage.js';
import { STAND } from './poses.js';

/** @typedef {import('./stage.js').Stage} Stage */
/** @typedef {import('./stage.js').Ground} Ground */
/** @typedef {import('./stage.js').Who} Who */
/** @typedef {import('./figure.js').Pose} Pose */
/** @typedef {import('./figure.js').At} At */
/** back: in from your go; wait: on the bench; up: yours is next, on your feet; warm: before it all begins @typedef {'back' | 'wait' | 'up' | 'warm'} Mode */
/** a team's own colors: the tent's, and the stripe on it @typedef {[string, string]} Colors */
const { PI, sin, cos, min, max } = Math, FRONT = -PI / 2;

/** the benches, along; how far in they are, and how high; you're on the middle one */
const BENCH = [2.2, 8, 13.8], ROW = 0.6, SEAT = 0.46, YOU = 7.6;
/** the tents: where each one's middle is, how far in its front is, how wide and how deep */
const TENTS = [-1.6, 5, 11.4, 17.8], FACE = 2.5, WIDE = 3.4, DEEP = 3;

const SIT = pose({ bend: 14, lh: 88, lk: 86, rh: 84, rk: 82, lo: 6, ro: 6, ls: 34, le: 46, rs: 30, re: 50 }), SLUMP = pose({ ...SIT, bend: 34, ls: 58, le: 62, rs: 56, re: 60, head: 12 }), DRINK = pose({ ...SIT, bend: 6, rs: 70, re: 128, head: -16 });
const QUAD = pose({ rh: -6, rk: 128, rs: -34, re: 26, ls: 40, lx: 40, le: 20 }), TOES = pose({ bend: 96, ls: 84, rs: 84, lk: 4, rk: 4, head: 20 });
const REACH = pose({ ls: 168, lx: 10, rs: 172, rx: 10, bend: -8, head: -6 }), HANDS = pose({ ls: -8, lx: 42, le: 92, rs: -8, rx: 42, re: 92, bend: 4 }), SHAKE = pose({ ls: 10, lx: 24, rs: 10, rx: 24, lh: 12, lk: 22 }), GRASS = pose({ bend: 34, lh: 88, lk: 6, rh: 86, rk: 8, ls: 74, le: 6, rs: 72, re: 8 });
/** the others, as many as there are people for: where each is, which way they face, and what they do @type {{ al: number, ac: number, yaw: number, z?: number, do: (t: number) => Pose }[]} */
const SPOTS = [
  { al: 9, ac: ROW, yaw: FRONT, z: SEAT + 0.1, do: (t) => blend(SIT, DRINK, smooth(sin(t * 0.5) * 3 - 1.6)) }, { al: 1.7, ac: ROW, yaw: FRONT, z: SEAT + 0.1, do: () => SLUMP }, { al: 2.8, ac: ROW, yaw: FRONT, z: SEAT + 0.1, do: () => SIT },
  { al: 13.4, ac: ROW, yaw: FRONT, z: SEAT + 0.1, do: () => SIT }, { al: 5, ac: -1.4, yaw: 0, do: (t) => running(t * 7, 0.55, 2) }, { al: 11.3, ac: -0.9, yaw: PI * 0.9, do: () => QUAD },
  { al: 15.9, ac: -0.5, yaw: PI, do: (t) => blend(REACH, TOES, smooth(0.5 + 0.8 * sin(t * 0.7))) }, { al: 0.2, ac: -1.1, yaw: 0, z: 0.14, do: (t) => blend(GRASS, SIT, 0.12 + 0.12 * sin(t)) }, { al: 17.4, ac: 0.4, yaw: FRONT, do: () => HANDS }, { al: -1.4, ac: 0.6, yaw: FRONT, do: () => HANDS },
];

/** the tents, the benches and what's lying about, painted onto the grass @param {Ground} g @param {Colors[]} teams */
export function pitch(g, teams) {
  const dark = (/** @type {string} */ c, /** @type {number} */ k) => `#${rgb(c).map((v) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, '0')).join('')}`;
  TENTS.forEach((mid, i) => {
    const [c, c2] = teams[i % teams.length], a = mid - WIDE / 2, b = mid + WIDE / 2, back = FACE + DEEP, low = 2.05, eave = 2.4, top = 3.25, m = FACE + DEEP / 2;
    g.rect([a - 0.1, b + 0.5, FACE - 0.1, back], '#10180f', 0, 0.34);
    for (const x of [a, b]) g.line([x, back, 0], [x, back, low], '#aab1ba', 1, 1);
    g.poly([[a, back, 0], [b, back, 0], [b, back, low], [a, back, low]], dark(c, 0.55)); // (the wall at the back of it)
    for (const x of [a, b]) g.line([x, FACE, 0], [x, FACE, eave], '#d3d8de', 1, 2);
    g.poly([[a, FACE, low], [b, FACE, low], [b, FACE, eave], [a, FACE, eave]], c); g.poly([[a, FACE, low + 0.12], [b, FACE, low + 0.12], [b, FACE, low + 0.22], [a, FACE, low + 0.22]], c2);
    g.poly([[a, FACE, eave], [b, FACE, eave], [mid, m, top]], dark(c, 1.14)); const side = mid > g.cam() ? a : b; g.poly([[side, FACE, eave], [side, back, eave], [mid, m, top]], dark(c, 0.8)); g.poly([[side, FACE, low], [side, back, low], [side, back, eave], [side, FACE, eave]], dark(c, 0.7));
    g.line([a, FACE, eave], [b, FACE, eave], dark(c, 0.62));
    // what's under it: bags, and the cooler
    [[0.5, c2], [1.05, '#2b3350'], [2.5, dark(c, 0.8)]].forEach(([x, q], k) => { const at = a + Number(x), z = 0.34 + k * 0.03, h = String(q); g.poly([[at, FACE + 0.5, 0], [at + 0.48, FACE + 0.5, 0], [at + 0.44, FACE + 0.5, z], [at + 0.04, FACE + 0.5, z]], h); g.line([at + 0.05, FACE + 0.5, z], [at + 0.43, FACE + 0.5, z], '#10152a'); });
    if (i % 2) { g.poly([[b - 0.75, FACE + 0.4, 0], [b - 0.4, FACE + 0.4, 0], [b - 0.4, FACE + 0.4, 0.5], [b - 0.75, FACE + 0.4, 0.5]], '#e8762c'); g.poly([[b - 0.78, FACE + 0.4, 0.5], [b - 0.37, FACE + 0.4, 0.5], [b - 0.37, FACE + 0.4, 0.6], [b - 0.78, FACE + 0.4, 0.6]], '#f4f2ea'); }
  });
  for (const mid of BENCH) {
    const a = mid - 1.5, b = mid + 1.5; g.rect([a, b + 0.15, ROW - 0.25, ROW + 0.25], '#10180f', 0, 0.36); for (const x of [a + 0.25, b - 0.25]) { g.line([x, ROW + 0.17, 0], [x, ROW + 0.17, SEAT], '#7d8590', 1, 2); g.line([x, ROW - 0.17, 0], [x, ROW - 0.17, SEAT], '#9aa2ad', 1, 2); }
    g.rect([a, b, ROW - 0.2, ROW + 0.2], '#dfe4ea', SEAT); g.poly([[a, ROW - 0.2, SEAT - 0.07], [b, ROW - 0.2, SEAT - 0.07], [b, ROW - 0.2, SEAT], [a, ROW - 0.2, SEAT]], '#8b939e');
  }
  for (const al of [9.9, 10.5, 11.1]) g.poly([[al - 0.13, -2.6, 0], [al + 0.13, -2.6, 0], [al, -2.6, 0.3]], '#ff7a2e'); // (cones, to skip over)
  g.keep();
}

/** The camp, with everybody in it. */
export class Camp {
  /** @param {Who} me @param {Who[]} others @param {Mode} mode */
  constructor(me, others, mode) { this.me = me; this.others = others.slice(0, SPOTS.length); this.mode = mode; this.t = 0; this.all = Math.random() * 9; }
  /** @param {Mode} mode */
  to(mode) { if (mode === this.mode || (mode === 'wait' && this.mode === 'back')) return; this.mode = mode; this.t = 0; }
  /** @param {number} dt */
  step(dt) { this.t += dt; this.all += dt; }
  /** you: jogging back to the bench, on it, or up off it @returns {[Pose, At]} */
  you() {
    const seat = /** @type {At} */ ({ al: YOU, ac: ROW, z: SEAT + 0.1, yaw: FRONT, feet: false }), foot = /** @type {At} */ ({ al: YOU, ac: ROW - 0.42, z: 0, yaw: FRONT, feet: true }), { t } = this;
    if (this.mode === 'warm') return [running(this.all * 7, 0.55, 2), { ...foot, al: YOU - 0.5, ac: -1.5, yaw: 0 }];
    if (this.mode === 'up') { const q = smooth(t * 2.4); return q < 0.5 ? [blend(SIT, STAND, q), seat] : [blend(STAND, SHAKE, 0.5 + 0.5 * sin(this.all * 7)), foot]; }
    if (this.mode === 'wait') return [SLUMP, seat];
    const run = 2.1, sat = smooth((t - run - 0.35) * 2.2); if (t < run) { const d = (run - t) * 3.1; return [running(d / 2.3 * PI * -1, 0.25, 4), { ...foot, al: YOU - d, ac: ROW - 0.42 - min(1.4, d * 0.4) }]; }
    if (sat > 0.5) return [blend(STAND, SLUMP, sat), seat]; return [STAND, { ...foot, yaw: mix(0, FRONT, smooth((t - run) * 3)) }];
  }
  /** @param {Stage} S */
  draw(S) {
    const g = S.ground('camp'), mid = g.pt(YOU, 0, 0)?.x ?? 0; S.begin(g, mid); const [p, at] = this.you();
    /** @type {{ ac: number, go: () => void }[]} */ const L = this.others.map((who, i) => { const s = SPOTS[i], z = s.z ?? 0; return { ac: s.ac, go: () => { S.person(s.do(this.all + i), { al: s.al, ac: s.ac, z, yaw: s.yaw, feet: !z }, who, { flat: 0.24 }); } }; });
    L.push({ ac: at.ac, go: () => { S.person(p, at, this.me, { flat: 0.24 }); } }); L.sort((a, b) => b.ac - a.ac); for (const o of L) o.go();
    const q = S.pt(at.al, at.ac, (at.feet ? 1.95 : 1.5) + 0.03 * cos(this.all * 4)); if (q) S.late.push([q.x, max(12, q.y), 'You', '#ffe45c']);
  }
}
