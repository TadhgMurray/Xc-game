// The people of an interview at the finish (interviewStage.js), from the side as everyone is in the side view: the runners' own figure
// (runner.js drawRunnerFigure) standing still instead of running. A stance is worked out from where the feet and hands are, so feet
// are on the ground and a hand is on what it holds. Meters, facing right, y up; whoever faces left is turned over when drawn.

import { shade } from '../util.js';
import { drawRunnerFigure, shoulderOf } from './runner.js';
import { disc, strokePath } from './sceneryShared.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./runner.js').Pose} Pose */
/** @typedef {import('./runner.js').FigureLook} Look */
/** @typedef {import('./sceneryShared.js').Kit} Kit */
/** @typedef {import('./clothes.js').Wear} Wear */
/** How someone stands: hips: hands on them; knees: bent over, hands on the legs; tall: arms down; talk: a hand up while saying something;
 * hold: a microphone held out to whoever is in front; ask: the same at their own mouth; film: a camera on the far shoulder
 * @typedef {'hips' | 'knees' | 'tall' | 'talk' | 'hold' | 'ask' | 'film'} Stance */
/** breath: how far the chest is up, 0 to 1; hand: which of two places a talking hand is in; low: the head hangs @typedef {{ breath?: number, hand?: number, low?: boolean }} Now */
/** medal: its two colors and the ribbon's, or none; paper: notes in the other hand
 * @typedef {{ look: Look, kit: Kit, wear?: Wear | null, coat?: boolean, medal?: string[] | null, paper?: boolean, headband?: boolean, head?: number }} Who coat: dressed for the job, not in a uniform: no number on */

const THIGH = 0.45, SHIN = 0.46, UPPER = 0.29, FORE = 0.27, FOOT = 0.24, ANKLE = 0.07, TORSO = 0.5;
/**
 * The joint between two bones of a and b from (0, 0) to (x, y), bent to the front (1) or the back (-1); the end drawn in where it is out of reach.
 * @param {number} x @param {number} y @param {number} a @param {number} b @param {1 | -1} way @returns {[number, number, number, number]} the joint, and the end
 */
export function bend(x, y, a, b, way) {
  const far = Math.hypot(x, y) || 1e-6, d = Math.min(far, (a + b) * 0.999), ux = x / far, uy = y / far;
  const along = (a * a - b * b + d * d) / (2 * d), off = Math.sqrt(Math.max(0, a * a - along * along)) * way;
  return [ux * along - uy * off, uy * along + ux * off, ux * d, uy * d];
}
/** each stance: how high the hip, how far over, the feet [near, far] forward of the hip, and the hands [near, far]: from the ground under the hip, or `s` from the shoulder.
 * @type {Record<Stance, { hip: number, lean: number, feet: [number, number], hands: [Hand, Hand], tilt?: number }>} */
const STANCES = {
  hips: { hip: 0.955, lean: 0.05, feet: [-0.1, 0.12], hands: [[0.045, 1.05], [0.06, 1.05]] },
  knees: { hip: 0.86, lean: 1.02, feet: [0.05, 0.24], hands: [[0.19, 0.6], [0.31, 0.62]], tilt: 0.3 },
  tall: { hip: 0.962, lean: -0.01, feet: [-0.07, 0.1], hands: [[0.07, -0.53, 's'], [0.1, -0.52, 's']] },
  talk: { hip: 0.957, lean: 0.02, feet: [-0.1, 0.12], hands: [[0.2, -0.3, 's'], [0.06, 1.05]] },
  hold: { hip: 0.955, lean: 0.07, feet: [-0.12, 0.16], hands: [[0.5, 0.03, 's'], [0.2, -0.3, 's']] },
  ask: { hip: 0.96, lean: 0.03, feet: [-0.12, 0.14], hands: [[0.24, 0.02, 's'], [0.2, -0.3, 's']] },
  film: { hip: 0.94, lean: 0.03, feet: [-0.18, 0.2], hands: [[0.34, 0.06, 's'], [0.36, 0.02, 's']] },
};
/** @typedef {[number, number, 's'?]} Hand */

/** @param {Stance} stance @param {number} height @param {Now} [now] @returns {Pose} */
export function standing(stance, height, { breath = 0, hand = 0, low = false } = {}) {
  const k = height / 1.75, st = STANCES[stance], hipY = st.hip * k, lean = st.lean, torso = (TORSO + breath * 0.032) * k;
  const legs = st.feet.map((x) => {
    const [kx, ky, ax, ay] = bend(x * k, ANKLE * k - hipY, THIGH * k, SHIN * k, 1);
    return { kx, ky, ax, ay, fx: ax + FOOT * k, fy: ay - 0.02 * k, drop: -ay };
  });
  /** @type {Pose} */ const p = { k, hipY, legs, arms: [], sx: Math.sin(lean) * torso, sy: Math.cos(lean) * torso, lean, headTilt: (st.tilt ?? 0.05) + (low ? 0.4 : 0), torso };
  const S = shoulderOf(p, k), arm = (/** @type {Hand} */ [x, y, from]) => {
    const [ex, ey, hx, hy] = from ? bend(x * k, y * k, UPPER * k, FORE * k, -1) : bend(x * k - S.x, y * k - S.y, UPPER * k, FORE * k, -1);
    return { ex, ey, hx, hy, sa: 0, ef: 0 };
  };
  const [near, far] = st.hands, up = /** @type {Hand} */ (stance === 'talk' && hand ? [near[0] + 0.05, near[1] + 0.09, 's'] : near);
  p.arms = [arm(far), arm(up)]; // (the far one first, as the figure has them)
  return p;
}
/** where a hand is @param {Pose} p @param {0 | 1} i 1: the near one @returns {[number, number]} */
export function handOf(p, i) { const S = shoulderOf(p, p.k), A = p.arms[i]; return [S.x + A.hx, S.y + A.hy]; }
/** and the mouth @param {Pose} p @returns {[number, number]} */
export function mouthOf(p) { const a = p.lean + p.headTilt; return [p.sx + (Math.sin(a) * 0.17 + 0.115) * p.k, p.hipY + p.sy + (Math.cos(p.lean) * 0.15 - 0.05) * p.k]; }

/** a microphone in a hand, its head at (x, y) @param {Ctx} g @param {[number, number]} at the hand @param {[number, number]} to @param {number} u meters a pixel @param {string} flag its station's color */
function mic(g, at, to, u, flag) {
  const dx = to[0] - at[0], dy = to[1] - at[1], L = Math.hypot(dx, dy) || 1, x = dx / L, y = dy / L;
  g.lineCap = 'butt';
  strokePath(g, '#22242a', Math.max(0.04, u * 1.4), [at[0] - x * 0.07, at[1] - y * 0.07, to[0], to[1]]);
  strokePath(g, flag, Math.max(0.1, u * 2.6), [to[0] - x * 0.13, to[1] - y * 0.13, to[0] - x * 0.04, to[1] - y * 0.04]);
  g.lineCap = 'round';
  disc(g, '#3a3d45', to[0], to[1], Math.max(0.05, u * 1.45));
}
/** a camera on a shoulder at (x, y): the body, the grip's light, a hood to the front @param {Ctx} g @param {number} x @param {number} y @param {number} u meters a pixel */
function camera(g, x, y, u) {
  g.fillStyle = '#2b2f38'; g.fillRect(x - 0.36, y, 0.62, 0.2);
  g.fillStyle = '#4b5160'; g.fillRect(x - 0.36, y + 0.15, 0.62, 0.05);
  g.fillStyle = '#17191f'; g.fillRect(x + 0.26, y + 0.01, 0.16, 0.18); // the lens
  g.fillStyle = '#8fb0de'; g.fillRect(x + 0.42 - Math.max(0.04, u), y + 0.04, Math.max(0.04, u), 0.12);
  g.fillStyle = '#2b2f38'; g.fillRect(x - 0.02, y + 0.2, 0.05, 0.07); g.fillRect(x + 0.18, y + 0.2, 0.05, 0.07); g.fillRect(x - 0.02, y + 0.25, 0.25, 0.05); // the handle
  g.fillStyle = '#e2231a'; g.fillRect(x - 0.36, y + 0.08, Math.max(0.05, u), Math.max(0.05, u)); // it's on
}

/**
 * Someone standing: 1 unit a meter, from the ground under the hip, y up. u: meters a pixel. @param {Ctx} g @param {Who} w @param {Stance} stance @param {Now} now @param {number} u @param {string} [flag] the microphone's color
 */
// eslint-disable-next-line max-params -- as drawRunnerFigure
export function drawStanding(g, w, stance, now, u, flag = '#e2231a') {
  const p = standing(stance, w.look.height, now), k = p.k, hand = handOf(p, 1);
  if (stance === 'film') camera(g, 0.1 * k, p.hipY + p.sy + 0.06 * k, u);
  if (w.paper) { const [x, y] = handOf(p, 0); g.save(); g.translate(x + 0.05, y + 0.05); g.rotate(-0.35); g.fillStyle = '#f4f2ea'; g.fillRect(-0.04, -0.1, 0.09, 0.22); g.fillStyle = '#b9bcc4'; g.fillRect(-0.04, -0.02, 0.09, 0.03); g.restore(); }
  drawRunnerFigure(g, p, w.look, w.kit, { wear: w.wear ?? null, phase: 0, noBib: !!w.coat, head: w.head ?? 1.12, px: u, headband: !!w.headband });
  if (w.medal) medal(g, p, w.medal, u);
  if (stance !== 'hold' && stance !== 'ask') return;
  const m = mouthOf(p), to = /** @type {[number, number]} */ (stance === 'ask' ? [m[0] + 0.05, m[1] - 0.03] : [hand[0] + 0.2 * k, hand[1] + 0.07 * k]);
  mic(g, hand, to, u, flag);
  disc(g, shade(w.look.skin, -0.06), hand[0], hand[1], Math.max(0.045 * k, u * 1.2)); // (the fingers over it)
}
/** a medal hanging on the front of them @param {Ctx} g @param {Pose} p @param {string[]} c @param {number} u */
function medal(g, p, [metal, light, ribbon], u) {
  const { k } = p, nx = Math.cos(p.lean), x0 = p.sx + 0.02 * k, y0 = p.hipY + p.sy - 0.01 * k, x1 = p.sx + nx * 0.125 * k, y1 = p.hipY + p.sy * 0.55;
  strokePath(g, ribbon, Math.max(0.035, u * 1.1), [x0, y0, x1, y1]);
  disc(g, metal, x1 + 0.012 * k, y1 - 0.03 * k, Math.max(0.055, u * 1.6)); disc(g, light, x1, y1 - 0.02 * k, Math.max(0.02, u * 0.55));
}
