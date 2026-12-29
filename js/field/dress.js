// What an event needs painted onto the stadium: runways, pits, mats, rings and the lines a throw is measured to. Once, when it starts.
import { rgb } from './stage.js';
import { AT, WAY } from './figure.js';
import { SECTOR } from './rules.js';

/** @typedef {import('./stage.js').Ground} Ground */
/** @typedef {import('./base.js').FieldKey} FieldKey */
/** the long jump's pit; the triple jump's is as far from its board as the level has it */
export const PIT = 2, PITLONG = 9;
/** the high jump's and the vault's bar, along; half a high jump bar; the mats' height */
export const BAR = 49.2, UP = 2.02, MAT = 0.7, VBAR = 46.1, BOX = 45.6, VUP = 2.15, VMAT = 0.8;
/** the middle of the ring */
export const RING = { al: -51.2, ac: -8 };
/** how far the triple jump's board is from the sand for somebody who jumps this far, m */
export const boardTo = (/** @type {number} */ M) => Math.min(13, Math.max(6, Math.ceil(0.66 * M + 0.6)));
/** the javelin's sector, half of it, degrees */
export const SPEARS = 14.48;
/** the high jump's way in: how far from the bar the foot goes down, the bend and how it heads into the bar */
export const TK = { al: BAR - 0.95, ac: -0.75 }, HEAD = (50 * Math.PI) / 180, RAD = 8;
const noise = (/** @type {number} */ X, /** @type {number} */ Y) => ((X * 7919 + Y * 104729) ^ (X * Y * 31)) & 15;
/** one color with a little of the ground's own unevenness @param {string} hex @param {number} [k] @returns {import('./stage.js').Paint} */
const rough = (hex, k = 0.94) => { const c = rgb(hex), d = c.map((v) => v * k); return (X, Y) => (noise(X, Y) < 2 ? d : c); };
/** @type {import('./stage.js').Paint} */
const SAND = (X, Y) => [[222, 198, 144], [217, 192, 142], [226, 204, 152], [208, 182, 130]][noise(X, Y) & 3];
const LIME = '#fbfaf4';

/** the way to the high jump's takeoff: a straight, then a bend to the left. s: how far still to go @param {number} s */
export function curve(s) {
  const c = { al: TK.al - RAD * Math.sin(HEAD), ac: TK.ac + RAD * Math.cos(HEAD) }; // (the middle of the bend)
  if (s < 0) return { al: TK.al - s * Math.cos(HEAD), ac: TK.ac - s * Math.sin(HEAD), yaw: HEAD };
  const arc = RAD * HEAD; if (s < arc) { const h = HEAD - s / RAD; return { al: c.al + RAD * Math.sin(h), ac: c.ac - RAD * Math.cos(h), yaw: h }; }
  return { al: c.al - (s - arc), ac: c.ac - RAD, yaw: 0 };
}
/** the runway: how wide, and lighter or darker down its two halves @param {Ground} g @param {number} from @param {number} to @param {number} c0 @param {number} c1 */
function way(g, from, to, c0, c1) { g.rect([from, to, c0 - 0.11, c1 + 0.11], '#efece2'); g.rect([from, to, c0, c1], rough(g.surf, 0.97)); }
/** the long and the triple jump: the pit, the runway and the board @param {Ground} g @param {number} board from it to the sand */
function pit(g, board) {
  const a1 = AT - board, a0 = a1 - PITLONG; g.clear(WAY - 1.95, WAY + 2.1);
  way(g, a1 + 0.2, AT + 45, WAY - 0.61, WAY + 0.61);
  g.rect([a0 - 0.25, a1 + 0.25, WAY - 1.75, WAY + 1.75], '#d9d6cb'); g.rect([a0 - 0.05, a1 + 0.05, WAY - 1.55, WAY + 1.55], '#b3995f'); g.rect([a0, a1, WAY - 1.42, WAY + 1.42], SAND);
  g.rect([AT, AT + 0.2, WAY - 0.61, WAY + 0.61], LIME); g.rect([AT - 0.12, AT, WAY - 0.61, WAY + 0.61], '#3b7a3a');
  for (let m = Math.ceil(board) + 1; m <= board + PITLONG - 1; m++) g.rect([AT - m - 0.03, AT - m + 0.03, WAY + 1.55, WAY + 1.95], LIME);
}
/** the javelin's runway and its line @param {Ground} g */
function spear(g) {
  g.clear(WAY - 2.35, WAY + 2.35); way(g, AT, AT + 40, WAY - 2, WAY + 2);
  g.rect([AT - 0.07, AT, WAY - 2.35, WAY + 2.35], LIME); for (const s of [-1, 1]) g.line([AT, WAY + s * 2], [AT - 30, WAY + s * (2 + 30 * Math.tan((SPEARS * Math.PI) / 180))], LIME, 0.9);
}
/** a mat: from, to, across from, to, how high @param {Ground} g @param {[number, number, number, number]} r @param {number} h */
function mat(g, [a0, a1, c0, c1], h) {
  const [r, , b] = rgb(g.surf), [top, end, side, lit] = b > r ? ['#c24a2c', '#7d2a18', '#963420', '#eea58f'] : ['#346cb4', '#1f4f8f', '#275c9f', '#8fc0ee']; // (blue, or red on a blue floor)
  g.poly([[a0 - 0.1, c0 - 0.5], [a1 + 0.4, c0 - 0.5], [a1 + 0.4, c1], [a0 - 0.1, c1]], '#10180f', 0.3);
  g.rect([a0, a1, c0, c1], rough(top, 1.08), h); g.poly([[a0, c0, 0], [a0, c1, 0], [a0, c1, h], [a0, c0, h]], end); g.poly([[a0, c0, 0], [a1, c0, 0], [a1, c0, h], [a0, c0, h]], side);
  g.line([a0, c0, h], [a0, c1, h], lit); g.line([a0, c0, h], [a1, c0, h], lit); g.line([a0, c0, h * 0.5], [a0, c1, h * 0.5], '#e9edf2', 0.8, 2); g.line([a0, c0, h * 0.5], [a1, c0, h * 0.5], '#e9edf2', 0.8, 2);
}
/** @param {Ground} g */
function high(g) {
  g.poly([[33, -12], [43.4, -12], [43.4, 9], [33, 9]], rough(g.surf, 0.93)); if (g.indoor) g.poly([[43.3, -12], [54, -12], [54, 9], [43.3, 9]], rough(g.surf, 0.93)); // (the apron out to where the run starts)
  for (let s = 0; s < 14; s += 1) { const a = curve(s), b = curve(s + 0.45); g.line([a.al, a.ac], [b.al, b.ac], '#f3e9d8', 0.8); }
  mat(g, [BAR + 0.35, BAR + 3.5, -2.9, 2.9], MAT);
}
/** @param {Ground} g */
function vault(g) {
  way(g, 4, BOX, -0.61, 0.61); mat(g, [BOX + 0.25, BOX + 6.6, -3, 3], VMAT);
  g.poly([[BOX - 0.95, -0.3], [BOX, -0.1], [BOX, 0.1], [BOX - 0.95, 0.3]], '#2b3038'); for (let m = 4; m <= 20; m += 4) g.rect([BOX - m - 0.04, BOX - m + 0.04, -0.95, -0.75], LIME);
}
/** the ring, and arcs out to where it lands @param {Ground} g @param {number} half the sector's half, degrees @param {number} step meters between the arcs @param {[number, number]} span */
function sector(g, half, step, [lo, hi]) {
  const s = (half * Math.PI) / 180, near = g.name === 'ring' || g.name === 'put', at = (/** @type {number} */ d, /** @type {number} */ a) => [RING.al + d * Math.cos(a), RING.ac + d * Math.sin(a)];
  for (let d = lo; d <= hi; d += step) for (let i = -10; i < 10; i++) g.line(at(d, (i / 10) * s), at(d, ((i + 1) / 10) * s), '#ffffff', d % (step * 2) && !near ? 0.28 : 0.75);
  for (const k of [-1, 1]) g.line(at(near ? 1.3 : Math.max(2, g.cam() - RING.al + 5), k * s), at(hi + 4, k * s), '#ffffff', 0.95, near ? 1 : 2);
  if (!near) return;
  const c = (/** @type {number} */ r) => Array.from({ length: 40 }, (_, i) => at(r, (i / 40) * 2 * Math.PI)); g.poly(c(1.95), '#7d7b75'); g.poly(c(1.32), '#f4f2ea'); g.poly(c(1.2), rough('#a8a69e'));
}
/**
 * @param {Ground} g @param {FieldKey} ev @param {{ far: number, board?: number }} o far: about how far they throw, m; board: from the triple jump's to the sand
 */
export function dress(g, ev, { far, board = PIT }) {
  if (g.name === 'side') { if (ev === 'javelin') spear(g); else pit(g, board); }
  else if (g.name === 'high') high(g);
  else if (g.name === 'vault') vault(g);
  else if (ev === 'shot' || g.name === 'put') sector(g, SECTOR, 2, [Math.max(4, Math.floor(far / 2) * 2 - 6), Math.ceil(far / 2) * 2 + 4]);
  else { const lo = Math.max(10, Math.floor(far / 10) * 10 - 20); sector(g, ev === 'javelin' ? SPEARS : SECTOR, g.name === 'ring' ? 10 : 5, [lo, lo + 50]); }
  g.keep();
}
