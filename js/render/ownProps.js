// What a maker sets down on a course of their own (js/game/ownCourse.js PROPS) that no map has: tents, flags, stands, a tractor, a windmill, pumpkins. Each
// of closed solids on the ground as drawn, as yard.js makes what maps have; ownLand.js puts them among the fences, by the names here.

import { PROPS, lineOf } from '../game/ownCourse.js';
import { bleachers } from './yard.js';

/** @typedef {import('./solids.js').P3} P3 */
/** @typedef {import('./solids.js').Solids} Solids */
/** along r, across d, up h; on: from the ground there @typedef {(r: number, d: number, h: number) => P3} At */
/** @typedef {{ S: Solids, at: At, on: At, n: number, land: (x: number, y: number) => number, a: number, o: P3 }} Put */

const WOOD = '#7d6549', WHITE = '#eceae2', STRAW = '#d3ae58', STEEL = '#8d9395', TEAMS = [['#b5342b', WHITE], ['#24508f', WHITE], ['#2f7042', '#e8c84a'], ['#5b3a86', WHITE], ['#1f2a3c', '#d98a2b'], ['#e0b02e', '#23262b']];
/** @param {number} n @param {number} salt */
const some = (n, salt) => { const x = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
/** a ring of k corners around r, d @param {At} at @param {number} r @param {number} d @param {number} R @param {number} h @param {number} k @returns {P3[]} */
const ring = (at, r, d, R, h, k) => Array.from({ length: k }, (_, i) => at(r + Math.cos((i / k) * Math.PI * 2) * R, d + Math.sin((i / k) * Math.PI * 2) * R, h));
/** something round standing up: [how high, how wide] from the bottom @param {Put} p @param {number} r @param {number} d @param {[number, number][]} P @param {import('./solids.js').Col} c @param {number} [k] @param {string} [cap] */
const turned = ({ S, at }, r, d, P, c, k = 10, cap = undefined) => S.loft(P.map(([h, R]) => ring(at, r, d, R, h, k)), c, { ...(cap ? { cap } : {}), bare: P[0][0] <= 0 ? 1 : 0 });
/** something round lying across it: a bale, a wheel, a log @param {Put} p @param {number} r @param {number} h @param {number} R @param {number} d0 @param {number} d1 @param {string} c @param {string} cap @param {number} [k] */
// eslint-disable-next-line max-params -- a cylinder and its two colors
const rolled = ({ S, at }, r, h, R, d0, d1, c, cap, k = 10) => S.loft([d0, d1].map((d) => Array.from({ length: k }, (_, i) => at(r + Math.cos((i / k) * Math.PI * 2) * R, d, h + Math.sin((i / k) * Math.PI * 2) * R))), c, { cap });
/** a box @param {Put} p @param {number[]} b r0, r1, d0, d1, h0, h1 @param {string} c @param {string} [cap] */
const box = ({ S, at }, [r0, r1, d0, d1, h0, h1], c, cap = c) => S.loft([h0, h1].map((h) => [at(r0, d0, h), at(r1, d0, h), at(r1, d1, h), at(r0, d1, h)]), c, { cap });

/** @type {Record<string, (p: Put) => void>} */
const MAKE = {
  tent(p) { // (a team's: a peaked top on four legs, open under it)
    const { S, at, on, n } = p, [c, c2] = TEAMS[n % TEAMS.length], W = 1.5, e = [[-W, -W], [W, -W], [W, W], [-W, W]];
    for (const [r, d] of e) S.beam(on(r, d, -0.1), at(r, d, 2.2), 0.06, 0.06, '#d8dad8');
    S.loft([e.map(([r, d]) => at(r, d, 2.05)), e.map(([r, d]) => at(r, d, 2.35)), e.map(([r, d]) => at(r * 0.06, d * 0.06, 3.25))], (k) => (k % 2 ? c2 : c), { cap: c });
    box(p, [-0.7, 0.7, 0.6, 1.1, 0.68, 0.74], '#e6e4da'); for (const r of [-0.6, 0.6]) S.beam(on(r, 0.85, 0), at(r, 0.85, 0.7), 0.05, 0.4, STEEL);
    box(p, [-1.15, -0.6, -0.6, -0.2, 0.02, 0.36], '#3a6ea0'); box(p, [0.5, 0.9, -0.7, -0.35, 0.02, 0.4], c);
  },
  flag({ S, at, on, n }) {
    const [c] = TEAMS[n % TEAMS.length], F = (/** @type {number} */ t, /** @type {number} */ h) => at(0.05 + t * 1.05, Math.sin(t * 5 + n) * 0.09 * t, h - t * 0.06);
    S.beam(on(0, 0, -0.2), at(0, 0, 3.6), 0.06, 0.06, WHITE);
    for (let i = 0; i < 4; i++) { const a = i / 4, b = (i + 1) / 4; S.beam(/** @type {P3} */ (F(a, 3.2)), F(b, 3.2), 0.03, 0.7, i % 2 ? c : shadeOf(c)); }
  },
  banner({ S, at, on, n }) { // (across two posts, a bold band and blocks on it: no words to read)
    const [c, c2] = TEAMS[(n + 2) % TEAMS.length];
    for (const r of [-2.4, 2.4]) S.beam(on(r, 0, -0.2), at(r, 0, 2.5), 0.1, 0.1, WOOD);
    S.beam(at(-2.35, 0, 1.75), at(2.35, 0, 1.75), 0.05, 1.1, c); S.beam(at(-2.35, 0, 1.28), at(2.35, 0, 1.28), 0.07, 0.14, c2); S.beam(at(-2.35, 0, 2.22), at(2.35, 0, 2.22), 0.07, 0.14, c2);
    for (const r of [-1.5, 0, 1.5]) for (const [x, h, u, w] of [[-0.22, 1.55, 0.22, 1.95], [0.22, 1.95, -0.22, 1.55]]) S.beam(at(r + x, 0, h), at(r + u, 0, w), 0.08, 0.1, c2);
  },
  stand({ S, land, n, a, o }) { bleachers(S, a, o, 6, 1.9, land, n, false); },
  loos(p) { for (let i = -1; i <= 1; i++) { const r = i * 1.35; box(p, [r - 0.56, r + 0.56, -0.56, 0.56, -0.2, 2.1], '#3f7f8f', '#3f7f8f'); box(p, [r - 0.6, r + 0.6, -0.6, 0.6, 2.1, 2.26], '#dfe6e4'); box(p, [r - 0.42, r + 0.42, 0.55, 0.6, 0.12, 1.95], '#5b9aa8'); p.S.beam(p.at(r + 0.28, 0.62, 1), p.at(r + 0.28, 0.62, 1.16), 0.05, 0.05, WHITE); } },
  bus(p) {
    const { at } = p, Y = '#e2a51f';
    box(p, [-5, 4.2, -1.2, 1.2, 0.45, 2.85], Y, '#efe9d6'); box(p, [4.2, 5.4, -1.05, 1.05, 0.45, 1.5], Y); box(p, [-4.8, 3.9, -1.22, 1.22, 1.65, 2.3], '#28323a'); box(p, [4.18, 4.24, -1, 1, 1.6, 2.4], '#28323a');
    for (const h of [0.95, 1.45]) box(p, [-5.02, 4.21, -1.225, 1.225, h, h + 0.06], '#1f2225');
    for (const r of [-3.2, 3.9]) for (const s of [-1, 1]) rolled(p, r, 0.45, 0.48, s * 1.25, s * 0.95, '#1c1e20', '#6d7276');
    for (const s of [-0.75, 0.75]) p.S.beam(at(5.41, s - 0.12, 1), at(5.41, s + 0.12, 1), 0.05, 0.2, '#f3efdc');
  },
  stack(p) { for (const [r, h] of [[-1.1, 0], [0, 0], [1.1, 0], [-0.55, 0.62], [0.55, 0.62], [0, 1.24]]) for (const d of [-0.62, 0.62]) { const q = some(p.n + r * 7 + h, d) * 0.07; box(p, [r - 0.52, r + 0.52, d - 0.58 + q, d + 0.58 + q, h ? h : -0.15, h + 0.6], (Math.round(r * 2) + p.n) % 2 ? STRAW : '#c79f49', '#e2c470'); } },
  tractor(p) {
    const { S, at, n } = p, c = n % 2 ? '#b8372c' : '#3c7a3d';
    box(p, [0.1, 1.9, -0.36, 0.36, 0.75, 1.4], c); box(p, [-1.1, 0.2, -0.45, 0.45, 0.6, 1.05], c); S.beam(at(1.5, 0.18, 1.4), at(1.5, 0.18, 2.1), 0.08, 0.08, '#2b2e30');
    for (const s of [-1, 1]) { rolled(p, -0.75, 0.8, 0.82, s * 0.98, s * 0.55, '#1d1f21', '#d6a92c', 14); rolled(p, 1.45, 0.42, 0.44, s * 0.75, s * 0.48, '#1d1f21', '#d6a92c', 12); }
    box(p, [-0.95, -0.4, -0.25, 0.25, 1.05, 1.16], '#2b2e30'); box(p, [-1, -0.92, -0.25, 0.25, 1.1, 1.6], '#2b2e30'); for (const [r, d] of [[-1.05, -0.45], [-1.05, 0.45], [0.1, -0.4], [0.1, 0.4]]) S.beam(at(r, d, 1), at(r, d, 2.35), 0.06, 0.06, '#2b2e30');
    box(p, [-1.2, 0.25, -0.6, 0.6, 2.35, 2.43], c);
  },
  windmill(p) { // (a farm's, over a well: four legs, a wheel of blades and a tail)
    const { S, at, on } = p, H = 10, leg = [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]], q = (/** @type {number} */ i, /** @type {number} */ t) => at(leg[i % 4][0] * (1 - t * 0.88), leg[i % 4][1] * (1 - t * 0.88), H * t);
    for (let i = 0; i < 4; i++) { S.beam(on(leg[i][0], leg[i][1], -0.2), q(i, 1), 0.1, 0.1, STEEL); for (const t of [0.2, 0.42, 0.64, 0.84]) { S.beam(q(i, t), q(i + 1, t), 0.06, 0.06, STEEL); if (t < 0.8) S.beam(q(i, t), q(i + 1, t + 0.2), 0.04, 0.04, STEEL); } }
    const c = (/** @type {number} */ t, /** @type {number} */ R) => at(Math.cos(t) * R, -0.55, H + 0.3 + Math.sin(t) * R);
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2 + 0.1; S.face([c(t - 0.05, 0.4), c(t + 0.05, 0.4), c(t + 0.2, 1.7), c(t - 0.16, 1.7)], '#c9cfd0', false, false); S.face([c(t - 0.16, 1.7), c(t + 0.2, 1.7), c(t + 0.05, 0.4), c(t - 0.05, 0.4)], '#aab1b3', false, false); S.beam(c(t, 1.15), c(t + Math.PI / 6, 1.15), 0.04, 0.04, STEEL); }
    S.beam(at(0, -0.6, H + 0.3), at(0, 1.6, H + 0.3), 0.1, 0.1, STEEL); S.beam(at(0, 1.4, H + 0.35), at(0, 2.5, H + 0.4), 0.04, 0.9, '#b8372c');
    turned(p, 2.6, 0, [[-0.2, 1.1], [0.6, 1.1]], '#8f9694', 12, '#3d6e86');
  },
  silo(p) { turned(p, 0, 0, [[-0.4, 2.2], [9, 2.2], [9.05, 2.3], [9.9, 1.9], [10.6, 1.1], [10.9, 0.1]], (k) => (k % 2 ? '#c4c2b8' : '#b6b4aa'), 16, '#9aa1a3'); for (const h of [2, 4, 6, 8]) turned(p, 0, 0, [[h, 2.23], [h + 0.1, 2.23]], '#83898a', 16); box(p, [2.15, 2.4, -0.25, 0.25, 0.2, 9], '#8d9395'); },
  scarecrow(p) {
    const { S, at, on } = p;
    S.beam(on(0, 0, -0.2), at(0, 0, 1.9), 0.08, 0.08, WOOD); S.beam(at(-0.85, 0, 1.42), at(0.85, 0, 1.42), 0.07, 0.07, WOOD);
    turned(p, 0, 0, [[0.75, 0.2], [1.1, 0.24], [1.5, 0.2]], '#a83a2e', 6); S.beam(at(-0.75, 0, 1.4), at(0.75, 0, 1.4), 0.2, 0.2, '#a83a2e'); for (const r of [-0.86, 0.86]) S.beam(at(r - 0.08, 0, 1.38), at(r + 0.08, 0, 1.38), 0.16, 0.16, STRAW);
    for (const r of [-0.11, 0.11]) S.beam(at(r, 0, 0.35), at(r, 0, 0.8), 0.17, 0.17, '#3d5578'); turned(p, 0, 0, [[1.55, 0.12], [1.72, 0.17], [1.88, 0.12]], '#dcc188', 8); turned(p, 0, 0, [[1.84, 0.34], [1.88, 0.32], [1.9, 0.17], [2.1, 0.12]], '#8a6a34', 9);
  },
  pumpkins(p) {
    for (let i = 0; i < 9; i++) {
      const t = some(p.n + i, 3) * 6.28, q = 0.3 + 1.5 * Math.sqrt(some(p.n + i, 5)), R = 0.2 + some(p.n + i, 7) * 0.22, r = Math.cos(t) * q, d = Math.sin(t) * q, c = ['#d9731f', '#c96518', '#e08a2e'][i % 3];
      turned(p, r, d, [[-0.02, R * 0.6], [R * 0.5, R], [R * 1.05, R * 0.85], [R * 1.35, R * 0.3]], (k) => (k % 2 ? c : shadeOf(c)), 8, shadeOf(c)); p.S.beam(p.at(r, d, R * 1.3), p.at(r + 0.03, d, R * 1.7), 0.05, 0.05, '#5d6b34', true, 1);
    }
  },
  logs(p) { for (const [i, h] of [[-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0], [-1, 0.5], [0, 0.5], [1, 0.5], [-0.5, 1], [0.5, 1], [0, 1.5]]) rolled(p, i * 0.58, 0.28 + h, 0.29, -1.9 - some(p.n + i, h) * 0.3, 1.9 + some(p.n - i, h) * 0.3, some(i + h, p.n) > 0.5 ? '#6b523a' : '#77603f', '#cda873', 9); },
  rock(p) { const K = Array.from({ length: 9 }, (_, i) => 0.78 + some(p.n * 9 + i, 2) * 0.42), H = 0.9 + some(p.n, 4) * 0.7, R = (/** @type {number} */ h, /** @type {number} */ q) => K.map((k, i) => p.at(Math.cos((i / 9) * 6.283) * k * q * 1.25, Math.sin((i / 9) * 6.283) * k * q, h * (0.85 + 0.3 * some(p.n + i, h)))); p.S.loft([R(-0.3, 1.25), R(H * 0.4, 1.3), R(H * 0.8, 0.95), R(H, 0.45)], (k) => ['#8b8a82', '#7e7d76', '#96958c'][k % 3], { cap: '#a09f96', bare: 1 }); },
  table(p) { const { S, at, on } = p; box(p, [-0.95, 0.95, -0.38, 0.38, 0.7, 0.77], '#93775a'); for (const d of [-0.75, 0.75]) box(p, [-0.95, 0.95, d - 0.13, d + 0.13, 0.42, 0.47], '#8a6f53'); for (const r of [-0.65, 0.65]) { S.beam(at(r, -0.8, 0.4), at(r, 0.8, 0.4), 0.06, 0.09, WOOD); for (const s of [-1, 1]) S.beam(on(r, s * 0.6, 0), at(r, s * 0.22, 0.7), 0.07, 0.09, WOOD); } },
  fountain(p) { const c = '#c3bdaf'; turned(p, 0, 0, [[-0.3, 2.5], [0.55, 2.5]], c, 18, c); turned(p, 0, 0, [[0.5, 2.2], [0.57, 2.2]], '#5f98ad', 18, '#6ba6bb'); turned(p, 0, 0, [[0.5, 0.35], [1.2, 0.22], [1.45, 1], [1.6, 1.05]], c, 14, '#6ba6bb'); turned(p, 0, 0, [[1.6, 0.16], [2.1, 0.1], [2.3, 0.02]], '#d6ecf2', 7); for (let i = 0; i < 7; i++) { const t = (i / 7) * 6.283, q = (/** @type {number} */ u) => p.at(Math.cos(t) * (0.95 + u * 0.7), Math.sin(t) * (0.95 + u * 0.7), 1.6 + 0.25 * u - 1.35 * u * u); for (const [a, b] of [[0, 0.35], [0.35, 0.7], [0.7, 1]]) p.S.beam(q(a), q(b), 0.05, 0.05, '#d6ecf2', true, 2); } },
};
/** a little darker @param {string} c */
const shadeOf = (c) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.86).toString(16).padStart(2, '0')).join('');

/** whether it is one of these @param {string} kind */
export const isOwn = (kind) => Object.hasOwn(MAKE, kind);
/** @param {Solids} S @param {string} kind @param {number} deg @param {number} x @param {number} y @param {(x: number, y: number) => number} land @param {number} n */
// eslint-disable-next-line max-params -- a thing and where it is
export function ownThing(S, kind, deg, x, y, land, n) {
  const a = (deg * Math.PI) / 180, f = [Math.cos(a), Math.sin(a)], o = /** @type {P3} */ ([x, y, land(x, y)]);
  const at = (/** @type {number} */ r, /** @type {number} */ d, /** @type {number} */ h) => /** @type {P3} */ ([x + f[0] * r - f[1] * d, y + f[1] * r + f[0] * d, o[2] + h]);
  if (kind !== 'stand') { const s = S.begin('fence', `yard own ${kind} ${n}`), R = PROPS.find((p) => p.k === kind)?.r ?? 1; s.foot.push(/** @type {any} */ ([[-R, -R], [R, -R], [R, R], [-R, R]].map(([r, d]) => at(r * 0.8, d * 0.8, 0).slice(0, 2)))); }
  MAKE[kind]({ S, at, on: (r, d, h) => { const p = at(r, d, 0); p[2] = Math.min(land(p[0], p[1]), o[2]) + h; return p; }, n, land, a, o });
}

/** Those set down to watch: where each stands (the doc's meters), a few to a place, and a number of their own @param {import('../game/ownCourse.js').OwnDoc} doc @returns {{ x: number, y: number, m: number }[]} */
export function fansOf(doc) {
  if (!lineOf(doc)) return [];
  return doc.props.filter((p) => PROPS[p[2]].k === 'fans').flatMap(([x, y, , deg], i) => Array.from({ length: 7 }, (_, k) => {
    const n = x * 31 + y * 17 + k * 7 + i, a = (deg * Math.PI) / 180, r = (k - 3) * 0.75 + (some(n, 1) - 0.5) * 0.3, d = (k % 2) * 0.85 + (some(n, 2) - 0.5) * 0.4;
    return { x: x + Math.cos(a) * r - Math.sin(a) * d, y: y + Math.sin(a) * r + Math.cos(a) * d, m: 70000 + (n % 9973) * 3 };
  }));
}
