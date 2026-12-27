// The award ceremony's picture: those called up, the crowd behind and a banner over them, put on the race's own course just past
// the finish (on a track, on the grass inside it), and the camera that looks at them. Over the country they come up onto a low
// flat stage and stand in one line, side by side, as at the real championships; a track has its podium. It stands in a scene
// (Scene.staged) that draws the course as it does for a race, with nobody running. Every figure is drawn once at the size it is
// seen at and kept: the camera slides along the line at one distance from it, and cuts wherever it comes nearer.

import { shortName } from '../sim/athlete.js';
import { hashStr, shade } from '../util.js';
import { bake } from './pixel.js';
import { DIGITS, drawPrize, drawRunnerFront, drawTrophy, METAL } from './frontRunner.js';
import { wearOf } from './clothes.js';
import { kitFor } from './runner.js';
import { fillPath, strokePath } from './sceneryShared.js';
import { drawSpectatorFront } from './spectators.js';
import { JUMP, W2, infieldOf } from './trackChase.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./chase.js').ChaseView} ChaseView */
/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('../game/ceremony.js').Ceremony} Ceremony */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {import('./frontRunner.js').Arms} Arms */
/** @typedef {{ up: number, in: number, dx: number }} Top how much of a flat thing's top shows: px up, how much narrower its far edge is and how far to the side */
/** One thing standing there: x m right of the middle, y m toward you, z m up; w, h and foot (under its foot) the size of its sprite, m.
 * sh: half its shadow's width, 0 for none; flat: how deep its top is; own: on its own ground, not the deck; live: drawn each frame
 * @typedef {{ key: string, live?: boolean, x: number, y: number, z?: number, w: number, h: number, foot?: number, sh?: number, flat?: number, own?: boolean, ord?: number, line?: boolean,
 *   draw: (g: Ctx, x: number, y: number, k: number, top?: Top) => void }} Thing */
/** What the camera takes in: its middle, how wide, from how high up and how high, m; to: where its middle moves to
 * @typedef {{ x: number, w: number, low: number, top: number, to?: number }} Shot */

/** how far apart they stand in the line, m; where each holds something out; and beside a podium */
const GAP = 0.66, HOLDING = 0.88, BESIDE = 0.64;
/** the podium's three: [how far right, how high] */
const PODIUM = [[0, 0.58], [-0.86, 0.38], [0.86, 0.26]];
/** the medal of all those past third, and the coaches' All-American one, on its dark ribbon */
const REST = /** @type {import('./frontRunner.js').Metal} */ (['#2f6fb4', '#cfe2f5', '#1b4577']), AA = /** @type {import('./frontRunner.js').Metal} */ (['#e0ad3c', '#fff0b0', '#9a6c14', '#17181d', '#2b2d35']);
const BLUE = '#1b3f8b', RED = '#d8232a', DECK = '#24406f', BLACK = '#17181d', JACKET = '#2b2e38';
/** no more sprites kept than this */ const MOST = 500;
/** how long the camera takes from one spot to the next, and before it moves along a group and to its end, s; it cuts where that is further than FAR, m */
const SLIDE = 0.8, WAIT = 0.9, ALONG = 4.2, FAR = 5;

/**
 * Where each of the n honored stands, [right, toward you, up]. In the line: the second, the winner and the third,
 * then the rest in order. On steps: the first three on the podium, the others beside it, as far out on both sides.
 * @param {number} n @param {boolean} [steps] @param {number} [held] how many hold a trophy @returns {[number, number, number][]}
 */
export function stand(n, steps = false, held = 0) {
  const at = (/** @type {number} */ i) => Math.min(i, held) * HOLDING + Math.max(0, i - held) * GAP;
  if (!steps) return Array.from({ length: n }, (_, j) => [at(n > 1 ? [1, 0][j] ?? j : j) - at(n - 1) / 2, 0, 0]);
  const left = (n - 2) >> 1, right = Math.max(0, n - 3 - left), end = 1.72 + (left - 1) * BESIDE, step = PODIUM[2][0];
  // (one fewer on the right: spaced out to the same end)
  const out = (/** @type {number} */ i, /** @type {number} */ side) => (side < 0 || left === right ? side * (1.72 + i * BESIDE) : step + ((end - step) * (i + 1)) / right);
  return Array.from({ length: n }, (_, j) => (j < 3 ? [PODIUM[j][0], 0.05, PODIUM[j][1] + 0.06] : [out((j - 3) >> 1, (j - 3) % 2 ? 1 : -1), -0.1, 0]));
}

/** @param {Runner} r @param {import('./frontRunner.js').FrontOpts} o @param {[number, number, number]} at @returns {Thing} */
const runner = (r, o, [x, y, z]) => ({ key: `${o.wear?.code}|${r.ath.id}|${o.arms}|${o.bib}|${o.medal?.[0]}|${o.smile ? 1 : 0}|${o.prize?.h}|${o.coat}`, x, y, z, w: 1.6, h: 2.2, sh: z ? 0 : 0.3,
  draw: (g, X, Y, k) => drawRunnerFront(g, X, Y, k, r.ath.look, kitFor(r.team), o) });
/** one box of the podium, from in front and a little over it @param {Ctx} g @param {number} k @param {number[]} at its middle, its foot and height @param {number} n */
function box(g, k, [x, y, h], n) {
  const w = 0.86 * k, x0 = x - w / 2, col = n === 1 ? BLUE : shade(BLUE, -0.18), t = y - h * k;
  fillPath(g, '#ffffff', [x0, t, x0 + w, t, x + w * 0.4775, t - 0.12 * k, x - w * 0.4775, t - 0.12 * k]);
  g.fillStyle = '#dfe3e8'; g.fillRect(x0, t, w, 0.03 * k);
  g.fillStyle = col; g.fillRect(x0, t + 0.03 * k, w, (h - 0.03) * k);
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x0, t + 0.03 * k, 0.04 * k, (h - 0.03) * k);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x0 + w - 0.04 * k, t + 0.03 * k, 0.04 * k, (h - 0.03) * k); g.fillRect(x0, y - 0.04 * k, w, 0.04 * k);
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fs = Math.round(Math.min(h * 0.78, 0.4) * k), my = y - (h - 0.06) * 0.5 * k;
  if (fs > 26) { g.font = `900 ${fs}px Archivo, Arial, sans-serif`; g.fillText(String(n), x, my); return; }
  const u = Math.max(1, Math.round(fs * 0.17)), l = Math.round(x - 1.5 * u), up = Math.round(my - 2.5 * u); // (small, the bibs' digits: a 3 in type read as a 9)
  DIGITS[n].forEach((row, j) => { for (let b = 0; b < 3; b++) if (row & (4 >> b)) g.fillRect(l + b * u, up + j * u, u, u); });
}
/** from the banner to the long jump's pit, m */ const CLEAR = 3.4;
/**
 * Where the podium stands inside a track: on the grass past the long jump's pit, facing the home straight (indoors
 * between the two runways on that side), and which way the camera looks at it, straight across.
 * @param {import('./trackChase.js').Infield} I @param {boolean} indoor @param {number} half half the banner's width, m
 */
export function onInfield(I, indoor, half) {
  const [x, y] = indoor ? W2(I, 0, -(I.Rk + 3.8) / 2) : W2(I, -JUMP.end - CLEAR - half, JUMP.in - I.Rk);
  return { x, y, z: I.z, yaw: Math.atan2(I.ny, I.nx) };
}
/** @returns {Thing} */
const podium = () => ({ key: 'podium', x: 0, y: 0, w: 3, h: 1.2, foot: 0.1, sh: 1.38,
  draw: (g, x, y, k) => { for (const i of [1, 2, 0]) box(g, k, [x + PODIUM[i][0] * k, y, PODIUM[i][1]], i + 1); } });
/** a banner between two posts, x right, z m up, w m wide @param {string} text @param {number[]} at @param {number} w @param {boolean} dark @returns {Thing} */
const banner = (text, [x0, y, z], w, dark) => ({ key: `banner ${text} ${z} ${w}`, x: x0, y, w: w + 0.4, h: z + 1.02, draw: (g, x, Y, k) => {
  const h = 0.72, l = x - w / 2 * k;
  for (const d of [-1, 1]) { g.fillStyle = dark ? '#26262c' : '#e9e9e4'; g.fillRect(x + d * (w / 2 + 0.03) * k - 0.04 * k, Y - (z + h + 0.12) * k, 0.08 * k, (z + h + 0.12) * k); }
  g.fillStyle = dark ? '#2b1a22' : BLUE; g.fillRect(l, Y - (z + h) * k, w * k, h * k); g.fillStyle = dark ? '#d9a63a' : RED; g.fillRect(l, Y - (z + 0.09) * k, w * k, 0.09 * k);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = dark ? '#f3e3b4' : '#ffffff'; g.font = `900 ${Math.round(0.4 * k)}px Archivo, Arial, sans-serif`;
  g.fillText(text, x, Y - (z + h / 2 + 0.02) * k, (w - 0.2) * k);
} });
/** a black tent, its front to you @param {number} x @param {number} y @returns {Thing} */
const tent = (x, y) => ({ key: 'tent', x, y, w: 3.7, h: 3.7, own: true, draw: (g, X, Y, k) => {
  const P = (/** @type {number[]} */ a) => a.map((v, i) => (i % 2 ? Y - v * k : X + v * k));
  fillPath(g, '#101116', P([-1.6, 0.5, 1.6, 0.5, 1.6, 2.3, -1.6, 2.3]));
  g.fillStyle = '#c9ccd2'; for (const d of [-1, 1]) g.fillRect(X + d * 1.6 * k - 0.03 * k, Y - 2.3 * k, 0.06 * k, 2.3 * k);
  fillPath(g, '#23252c', P([-1.7, 2.6, 0, 3.6, 1.7, 2.6])); fillPath(g, '#31343d', P([-1.7, 2.6, 0, 3.6, -0.3, 2.6]));
  fillPath(g, BLACK, P([-1.7, 2.62, 1.7, 2.62, 1.7, 2.2, -1.7, 2.2]));
} });
/** the table with a black cloth and the winged statues still to be given @param {number} x @param {number} y @param {number} n @returns {Thing} */
const table = (x, y, n) => ({ key: `table ${n}`, x, y, w: 2.4, h: 1.5, sh: 1, draw: (g, X, Y, k) => {
  for (let i = 0; i < n; i++) drawPrize(g, X + (i / Math.max(1, n - 1) - 0.5) * 1.6 * k, Y - 0.76 * k, k, { kind: 'wing', h: 0.42 });
  fillPath(g, '#2c2e36', [X - 1.02 * k, Y - 0.72 * k, X + 1.02 * k, Y - 0.72 * k, X + 0.96 * k, Y - 0.8 * k, X - 0.96 * k, Y - 0.8 * k]); fillPath(g, BLACK, [X - 1.02 * k, Y - 0.72 * k, X + 1.02 * k, Y - 0.72 * k, X + 1.04 * k, Y, X - 1.04 * k, Y]);
  g.fillStyle = 'rgba(255,255,255,0.07)'; for (const u of [-0.7, -0.2, 0.35, 0.8]) g.fillRect(X + u * k, Y - 0.7 * k, 0.05 * k, 0.7 * k);
} });
/** a tall flag in two colors @param {number} x @param {number} y @param {string[]} c @returns {Thing} */
const feather = (x, y, [c1, c2]) => ({ key: `flag ${c1} ${c2}`, x, y, w: 1.6, h: 3.6, sh: 0.3, own: true, draw: (g, X, Y, k) => {
  const P = (/** @type {number[]} */ a) => a.map((v, i) => (i % 2 ? Y - v * k : X + v * k));
  strokePath(g, '#e6e4de', 0.05 * k, P([0, 0, 0, 3.3]));
  const p = P([0, 3.35, 0.68, 3.3, 0.62, 2.4, 0.52, 1, 0, 1.05]);
  g.fillStyle = c1; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.lineTo(p[6], p[7]); g.lineTo(p[8], p[9]); g.fill();
  fillPath(g, c2, P([0, 2.5, 0.62, 2.3, 0.59, 1.95, 0, 2.15]));
} });
/** a length of the rope the crowd stands behind @param {number} x0 @param {number} y @returns {Thing} */
const rope = (x0, y) => ({ key: 'rope', x: x0, y, w: ROPE + 0.4, h: 1.2, line: false, own: true, draw: (g, x, Y, k) => {
  const n = 3, w = ROPE;
  g.fillStyle = '#d9d6cc'; for (let i = 0; i <= n; i++) g.fillRect(Math.round(x + (i / n - 0.5) * w * k), Y - 1.02 * k, Math.max(1, Math.round(0.05 * k)), 1.02 * k);
  for (const [z, c] of /** @type {[number, string][]} */ ([[0.95, RED], [0.55, '#f1eee6']])) {
    g.fillStyle = c;
    for (let j = 0; j < n * 12; j++) g.fillRect(x + (j / (n * 12) - 0.5) * w * k, Y - z * k + Math.sin(((j % 12) + 0.5) / 12 * Math.PI) * 0.06 * k, (w / n / 12) * k + 1, Math.max(1, 0.035 * k));
  }
} });
const ROPE = 6;
/** the low deck they all stand on: w by d m, its front `down` m high @param {number} w @param {number} d @param {number} down @param {boolean} black @returns {Thing} */
const deck = (w, d, down, black) => ({ key: 'deck', live: true, x: 0, y: 0.45, w, h: 0, flat: d, ord: -d, draw: (g, x, y, k, top = { up: 0, in: 0, dx: 0 }) => {
  const h = w / 2 * k, i = h * (1 - top.in), [c, edge, front] = black ? ['#3a3c44', '#565963', BLACK] : ['#b9bdc6', '#d6d9df', DECK];
  fillPath(g, c, [x - h, y, x + h, y, x + top.dx + i, y - top.up, x + top.dx - i, y - top.up]);
  g.fillStyle = front; g.fillRect(x - h, y, h * 2, down * k); g.fillStyle = edge; g.fillRect(x - h, y - 0.03 * k, h * 2, 0.04 * k);
} });
/** something on its own: a prize held up or in front @param {number} x @param {number} y @param {number} z @param {import('./frontRunner.js').Prize} p @returns {Thing} */
const prize = (x, y, z, p) => ({ key: `prize ${p.kind} ${p.h} ${p.metal?.[0]}`, x, y, z, w: p.h + 0.3, h: p.h + 0.3, draw: (g, X, Y, k) => drawPrize(g, X, Y, k, p) });
/** @param {number} x @param {number} y @param {number} place @returns {Thing} */
const trophy = (x, y, place) => ({ key: `trophy ${place}`, x, y, z: 0.86, w: 1, h: 1.3, draw: (g, X, Y, k) => drawTrophy(g, X, Y, k, place === 1 ? 0.6 : 0.5, METAL[place] ?? METAL[3]) });

/** the arms of those standing there while nothing else is happening: never over a medal or a number */
const IDLE = /** @type {Arms[]} */ (['down', 'back', 'one', 'down', 'back', 'up', 'down', 'back', 'one', 'down', 'back']);
/** and of those there while another is called up */
const WAITING = /** @type {Arms[]} */ (['down', 'back']);
/** on a team's picture: who stands where, from its left */
const TEAM = [5, 3, 1, 0, 2, 4, 6];

/** the widest a kept picture is, px */ const WIDE = 640;
/** A ceremony as it is sent to the worker that has the race already: its runners by their numbers. @param {Ceremony} C */
export const sent = (C) => { const L = (/** @type {Runner[]} */ R) => R.map((r) => [r.idx, bibOf(r)]); return { ...C, who: L(C.who), teams: C.teams.map((t) => ({ ...t, runners: L(t.runners) })) }; };
/** and there @param {ReturnType<typeof sent>} C @param {any[]} R the race's runners @returns {Ceremony} */
export const unsent = (C, R) => { const L = (/** @type {(number | null)[][]} */ I) => I.map(([i, bib]) => ({ ...R[i ?? 0], bib })); return { ...C, who: L(C.who), teams: C.teams.map((t) => ({ ...t, runners: L(t.runners) })) }; };
/** a canvas as a file @param {HTMLCanvasElement | OffscreenCanvas} c @returns {Promise<Blob | null>} */
export const blobOf = (c) => ('convertToBlob' in c ? c.convertToBlob({ type: 'image/webp', quality: 0.9 }) : new Promise((res) => { c.toBlob(res, 'image/webp', 0.9); }));

export class Stage {
  /** @param {Scene} scene @param {Ceremony} C @param {string} name the banner's words @param {import('../game/ceremony.js').Yours} yours @param {string[] | null} [colors] the flags' colors */
  constructor(scene, C, name, yours, colors = null) {
    this.sc = scene; this.C = C; this.name = name; this.colors = colors;
    /** the place of the one the camera goes close to: you, or the first of your team */ this.you = yourPlace(C, yours);
    /** and yours alone: the one with the tag */ this.mine = yourPlace(C, { me: yours.me });
    this.track = !!scene.course.track; this.now = 0; this.steps = C.set.stage === 'steps'; this.spots = stand(C.n, this.steps, Math.max(C.set.wood, C.set.wing));
    this.still = typeof window !== 'undefined' && 'matchMedia' in window && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    /** where the camera slides from, at the start of a call @type {number | null} */ this.from = null;
    /** @type {ChaseView | null} */ this.ch = null;
    /** the middle of the podium: where on the map, how high, and which way the camera looks */ this.at = { x: 0, y: 0, z: 0, yaw: 0, cs: 0, down: 0.2 };
    /** the sprites, by what they are and their size @type {Map<string, HTMLCanvasElement>} */ this.made = new Map();
    /** each call's things @type {Map<string, Thing[]>} */ this.lists = new Map();
    this.sized = '';
  }
  get narrow() { return this.sc.W < 640 && this.sc.W < this.sc.H; }
  /** the call on show @param {number} i @param {boolean} [cut] straight to it */
  show(i, cut = false) {
    const a = this.shot(this.now), b = this.shot(i), x = this.camX(this.now);
    this.from = !cut && !this.still && i !== this.now && Math.abs(a.w - b.w) < 0.01 && a.low === b.low && Math.abs(b.x - x) < FAR ? x : null;
    this.now = i; this.t = 0;
  }
  /** where the camera's middle is by now, m right of the stage's @param {number} i */
  camX(i) {
    const { x, to = x } = this.shot(i), ease = (/** @type {number} */ v) => { const u = Math.min(1, Math.max(0, v)); return u * u * (3 - 2 * u); };
    const start = this.from ?? x, along = this.still ? 0.5 : ease((this.t - WAIT) / ALONG);
    return start + (x - start) * ease(this.t / SLIDE) + (to - x) * along;
  }

  // ---------------------------------------------------------------- where
  /** The spot: on a track the grass inside the home straight, past the long jump's pit and facing the stand there (indoors between the two runways), over the country the flattest near the line. @param {ChaseView} ch */
  seat(ch) {
    this.ch = ch;
    const D = this.sc.track.D;
    if (this.track) {
      const I = infieldOf(ch);
      this.at = { ...onInfield(I, ch.indoor, this.hang().w / 2), cs: Math.max(0, D + 65 - ch.lap), down: 0 }; // (the lap that ends past the line, all of it, is drawn: the far straight and its stand too)
      return;
    }
    const z = (/** @type {number} */ X, /** @type {number} */ Y) => { const v = ch.landZ(X, Y); return Number.isFinite(v) ? v : ch.z(D); };
    let best = Infinity; const half = this.deckW() / 2, across = Array.from({ length: 9 }, (_, i) => (i / 4 - 1) * half);
    for (let s = 12; s < 62; s += 4) for (let o = -12; o <= 12; o += 3) {
      const a = ch.at(D + s), [x, y] = ch.side(a, o), z0 = z(x, y);
      let fall = Math.abs(o) * 0.004 + Math.abs(s - 26) * 0.002 + (ch.builtAt(x, y) ? 9 : 0);
      if (fall >= best) continue;
      let most = 0;
      for (const u of across) for (const v of [-3, 0, 2.5]) most = Math.max(most, Math.abs(z(x + a.ty * u + a.tx * v, y - a.tx * u + a.ty * v) - z0));
      fall += most;
      if (fall < best) { best = fall; this.at = { x, y, z: z0 + 0.14, yaw: Math.atan2(a.ty, a.tx) + Math.PI, cs: D - 140, down: 0.2 }; }
    }
    // (as high as the lowest ground along its front needs)
    const { x, y, yaw } = this.at, c = Math.cos(yaw), s = Math.sin(yaw), w = this.deckW() / 2;
    for (let u = -w; u <= w; u += 0.5) this.at.down = Math.max(this.at.down, this.at.z + 0.06 - z(x + s * u - c * 0.45, y - c * u - s * 0.45));
  }
  deckW() { return Math.max((this.steps ? 2 * Math.max(1.4, ...this.spots.map(([x]) => Math.abs(x))) + 2.3 : this.lineW() + 1.6), this.C.set.wing ? 19 : 7.6); }
  /** how wide the line is */
  lineW() { return 2 * Math.max(...this.spots.map(([x]) => Math.abs(x))) + 0.7; }
  /** the banner: how high its foot, how far back and how wide */
  hang() { return { z: this.steps ? 3.05 : 2.35, y: this.track ? -0.6 : -1.9, w: this.steps ? Math.max(5.2, 2 * Math.max(...this.spots.map(([x]) => Math.abs(x))) + 1.5) : 6 }; } // (on a podium's, its poles clear of all of them: right behind them on a track, where the camera looks from one side at the end)
  /** where they hang, side by side over a long line: one of them in the middle of the last picture @param {number} w the deck's width @returns {number[]} */
  banners(w) {
    if (this.steps) return [0];
    const B = this.hang().w, c = this.shot(this.C.calls.length - 1).x, each = B + 0.35, most = Math.max(0, (w - B) / 2 + 0.8), L = [c];
    for (let x = c - each; x >= -most; x -= each) L.push(x);
    for (let x = c + each; x <= most; x += each) L.push(x);
    return L;
  }
  /** the ground under a spot right and toward you of the middle @param {number} X @param {number} Y @param {boolean} [own] */
  spot(X, Y, own) {
    const { x, y, z, yaw } = this.at, c = Math.cos(yaw), s = Math.sin(yaw), wx = x + s * X - c * Y, wy = y - c * X - s * Y;
    const g = own && !this.track ? this.ch?.landZ(wx, wy) ?? z : z;
    return { x: wx, y: wy, z: Number.isFinite(g) ? g : z };
  }

  // ---------------------------------------------------------------- the camera
  /** what a call is seen in @param {number} i @returns {Shot} */
  shot(i) {
    const c = this.C.calls[i], B = this.hang(), { narrow, C } = this;
    if (c.k === 'team') {
      const wide = (narrow ? 5.6 : 6.4) + (C.set.wood > 1 ? 1.8 : 0), whole = C.set.wing && c.place === 1 && !narrow; // (the champions with the other teams either side of them)
      return { x: this.teamX(c.place) + (C.set.wing ? 0 : 0.5), low: 0, w: whole ? 12.4 : wide, top: narrow ? 2.75 : 3.1 };
    }
    if (this.steps) {
      const all = { x: 0, low: 0, w: Math.max(this.deckW() - 1.4, B.w) + 0.5, top: B.z + 0.95 }, p = c.k === 'one' ? c.from : this.you;
      if (c.k === 'all' || (c.k === 'group' && (p < c.from || p > c.to))) return all;
      const [x] = this.spots[p - 1];
      return { x: x * (p > 3 ? 1 : 0.8), w: Math.min(all.w, narrow ? 3.2 : 4.6), low: 0, top: narrow ? 2.9 : this.track ? 3.6 : 3.1 };
    }
    const X = (/** @type {number} */ p) => this.spots[p - 1][0], one = { w: narrow ? 2.9 : 4.4, low: 0, top: narrow ? 2.5 : 2.75 };
    if (c.k === 'all') { // (all of them where they fit, or else as many as do from the top of the line, in the middle of the picture)
      const long = this.lineW() + 1, w = narrow || long > 11 ? Math.min(long, narrow ? 3.7 : 6.6) : long, { base, head } = this.room(false);
      const wide = Math.max(w, (2.75 * this.sc.W) / (base - head)), S = this.spots.map(([x]) => x).sort((p, q) => p - q);
      return { x: (S[0] + (S.findLast((x) => x - S[0] + 1.3 <= wide) ?? S[0])) / 2, w, low: 0, top: 2.75 };
    }
    // (close enough for a face and a medal. The next stands to the left of those up there already)
    if (c.k === 'one') return { x: X(c.from) + (c.from > 3 && c.from < C.n ? one.w * 0.16 : 0), ...one };
    if (this.you >= c.from && this.you <= c.to) return { x: X(this.you), ...one };
    const w = narrow ? 3.1 : 5.2, a = X(c.to), b = X(c.from), half = w / 2 - 0.6;
    return b >= a - 2 * half ? { x: (a + b) / 2, w, low: 0, top: 2.75 } : { x: a - half, to: b + half, w, low: 0, top: 2.75 };
  }
  /** where a team stands @param {number} place */
  teamX(place) { return this.C.set.wing ? [0, 0, -4.2, 4.2][place] ?? 0 : 0; }
  /** where on the screen their feet are, and how near its top the picture may come: between the buttons and the card @param {boolean} group (its card is taller) */
  room(group) {
    const { H } = this.sc;
    if (this.narrow) return { base: H * (group ? 0.55 : 0.64), head: 84 };
    return H < 500 ? { base: H * (group ? 0.7 : 0.82), head: 8 } : { base: H * 0.75, head: 14 };
  }
  /** set to look at one: ChaseView.setCamera's place @param {ChaseView} ch @param {number} [i] @param {number} [x] */
  aim(ch, i = this.now, x = this.camX(i)) {
    if (this.ch !== ch) this.seat(ch);
    const { W, H } = this.sc, { w, low: foot, top } = this.shot(i), F = Math.max(W * 0.62, H * 0.95);
    const { base, head } = this.room(this.C.calls[i].k === 'group');
    const d = Math.max((w * F) / W, ((top - foot) * F) / (base - head), 3.2), up = (this.sc.course.track ? 2.3 : 1.5) + Math.max(0, d - 6) * 0.06; // (over a track a little higher, to see the far straight)
    const { yaw, cs } = this.at, p = this.spot(x, d); this.depth = d + 3;
    ch.cam = { x: p.x, y: p.y, z: this.at.z + foot + up }; ch.yaw = yaw; ch.roll = 0; ch.lat = 0; ch.cs = cs;
    ch.pitch = Math.atan(up / d) - Math.atan((base - H * 0.44) / F); // (their feet at `base`)
    const r = this.sc.race.leader; ch.lastF = r;
    return { ...r, s: cs + 9, l: 0, vl: 0 };
  }

  // ---------------------------------------------------------------- who and what is there
  /** @param {number} i @returns {Thing[]} */
  things(i) {
    const size = `${this.sc.W}x${this.sc.H}`;
    if (this.sized !== size) { this.sized = size; this.lists.clear(); }
    const c = this.C.calls[i], beat = c.k === 'one' ? Math.floor(this.t * 2.5) % 2 : 0, key = `${i} ${beat}`;
    let L = this.lists.get(key);
    if (!L) { L = this.list(i, beat); L.sort((a, b) => (a.ord ?? a.y) - (b.ord ?? b.y)); this.lists.set(key, L); }
    return L;
  }
  /** seconds since the call */ t = 0;
  /** how far off the back of the stage is, m */ depth = 0;
  /** @param {number} i @param {number} beat */
  list(i, beat) {
    const { C, steps } = this, { stage, wood, wing } = C.set, c = C.calls[i], B = this.hang(), first = C.who[0], kit = this.colors ?? first.team?.colors ?? [BLUE, '#ffffff'], name = this.name.toUpperCase();
    /** @type {Thing[]} */ const L = [], w = this.deckW();
    const row = (/** @type {number} */ wide, /** @type {number} */ each) => { const n = Math.max(1, Math.round(wide / each)); return Array.from({ length: n }, (_, j) => (j - (n - 1) / 2) * each); };
    if (stage === 'nxn') for (const x of row(w + 8, 4.4)) L.push(tent(x, B.y - 5.4));
    else for (const x of this.banners(w)) L.push(banner(name, [x, B.y, B.z], B.w, stage === 'ncaa'));
    if (!this.track) {
      L.push(deck(w, 2, this.at.down, stage === 'ncaa' || stage === 'nxn'), ...row(w + 9, ROPE).map((x) => rope(x, B.y - 0.35)));
      if (stage !== 'nxn') L.push(feather(-w / 2 - 0.35, -1.2, [kit[0], kit[1] ?? '#ffffff']), feather(w / 2 + 0.35, -1.2, stage === 'ncaa' ? ['#1f5fae', '#d9a63a'] : [BLUE, RED]));
    }
    if (c.k === 'team') {
      this.team(L, c.place, this.teamX(c.place));
      if (wing) for (const t of C.teams) if (t.place > c.place) this.team(L, t.place, this.teamX(t.place));
      return L;
    }
    if (steps) L.push(podium());
    const from = c.k === 'all' ? 0 : c.from, to = c.k === 'all' ? 0 : c.to;
    if (wing) L.push(table(this.spots[1][0] - 1.9, -0.35, Math.max(0, Math.min(wing, (from || 1) - 1)) + 2));
    C.who.forEach((r, j) => {
      const p = j + 1; if (p < from) return;
      const h = hashStr(r.ath.id), called = p <= to && c.k === 'one', win = p === 1;
      /** @type {Arms} */ let arms = (from ? WAITING : IDLE)[h % (from ? WAITING : IDLE).length];
      if (called) arms = beat || p > 3 ? 'one' : 'up'; else if (!from && p < 4) arms = /** @type {Arms[]} */ (['up', 'one', 'down'])[j]; else if (p <= to) arms = IDLE[h % IDLE.length];
      /** @type {import('./frontRunner.js').Prize | null} */ let held = null;
      if (p <= wood) held = { kind: 'wood', h: 0.4, metal: METAL[p] ?? METAL[3] }; else if (p <= wing) held = { kind: 'wing', h: win ? 0.6 : 0.42 };
      if (held) arms = 'front';
      L.push(runner(r, { wear: wearOf(this.sc.race, r), arms, medal: medalOf(C, p), bib: win && wing ? null : bibOf(r), smile: called || h % 4 !== 1, prize: held, ...(win && wing ? { coat: JACKET } : {}) }, this.spots[j]));
    });
    return L;
  }
  /** a team with its trophy, its coach beside them @param {Thing[]} L @param {number} place @param {number} x0 */
  team(L, place, x0) {
    const { C } = this, t = C.teams.find((x) => x.place === place), { wood, wing } = C.set, apart = wood > 1 ? HOLDING : GAP, gap = wing ? 0.56 : apart;
    if (!t) return;
    const n = t.runners.length, order = TEAM.filter((k) => k < n), mid = order.indexOf(0), win = place === 1;
    order.forEach((k, j) => {
      const r = t.runners[k], end = j === 0 || j === n - 1;
      /** @type {Arms} */ let arms = end ? 'one' : 'round';
      /** @type {import('./frontRunner.js').Prize | null} */ let held = null;
      if (k === 0) arms = win && (wood || wing) ? 'lift' : 'hold'; else if (wood > 1) { arms = 'front'; held = { kind: 'wood', h: 0.38, metal: METAL[place] ?? METAL[3] }; }
      L.push(runner(r, { wear: wearOf(this.sc.race, r), arms, medal: wood || wing ? null : METAL[place] ?? REST, bib: win && wing ? null : bibOf(r), smile: true, prize: held, ...(win && wing ? { coat: JACKET } : {}) }, [x0 + (j - mid) * gap, k ? 0 : 0.12, 0]));
    });
    if (wood) L.push(prize(x0, 0.2, win ? 1.9 : 0.5, { kind: 'wood', h: 0.68, metal: METAL[place] ?? METAL[3] }));
    else if (wing) L.push(prize(x0, 0.2, win ? 1.9 : 0.8, { kind: 'star', h: win ? 0.72 : 0.5 }));
    else L.push(trophy(x0, 0.2, place));
    if (wing) return; // (no room for one between three teams)
    const who = { ...this.sc.fan(5), coat: t.runners[0]?.team?.colors[0] ?? BLUE, hat: null, umbrella: null, cheer: 0.5, flag: null, sign: false };
    L.push({ key: `coach ${t.id}`, x: x0 + (n - mid) * gap + 0.2, y: -0.1, w: 1.7, h: 2.6, sh: 0.3, draw: (g, x, y, k) => drawSpectatorFront(g, x, y, k, who, 2, {}) });
  }

  // ---------------------------------------------------------------- drawing
  /** its sprite, made if it isn't yet @param {Thing} it @param {number} k art pixels a meter */
  sprite(it, k) {
    const kq = Math.round(k * 4) / 4, key = `${it.key}@${kq}`;
    let c = this.made.get(key);
    if (!c) {
      const W = Math.ceil((it.w * kq) / 2) * 2, h = Math.round(it.h * kq), q = this.sc.quant;
      c = bake(W, Math.ceil(h + (it.foot ?? 0.25) * kq), (g) => it.draw(g, W / 2, h, kq), { ss: 3, cover: 3, line: it.line, onColors: (C) => { for (const v of C) q?.keep(v); } });
      if (this.made.size > MOST) this.made.clear();
      this.made.set(key, c);
    }
    return c;
  }
  /** Where a thing is on the picture, null if it's out of it. @param {ChaseView} ch @param {Thing} it @param {number[]} [reach] how far the camera goes left and right of here, m */
  put(ch, it, reach = [0, 0]) {
    const g = this.spot(it.x, it.y, it.own), p = ch.proj(g.x, g.y, g.z + (it.z ?? 0));
    if (!p || p.x + it.w / 2 * p.k < -reach[0] * p.k || p.x - it.w / 2 * p.k > this.sc.W + reach[1] * p.k) return null;
    if (!it.flat) return { ...p, top: undefined };
    const f = this.spot(it.x, it.y - it.flat), far = ch.proj(f.x, f.y, f.z);
    return { ...p, top: far ? { up: p.y - far.y, in: 1 - far.k / p.k, dx: far.x - p.x } : undefined };
  }
  /** on the race's picture, once the course is drawn @param {Ctx} ctx @param {number} dt */
  draw(ctx, dt) {
    const { ch, sc } = this, { dpr } = sc; if (!ch) return;
    this.t += dt;
    if (!this.track) this.crowd(ctx, ch);
    for (const it of this.things(this.now)) {
      const p = this.put(ch, it); if (!p) continue;
      if (it.sh) { ctx.fillStyle = 'rgba(20,24,30,0.28)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, it.sh * p.k, 0.07 * p.k, 0, 0, Math.PI * 2); ctx.fill(); }
      if (it.live) { it.draw(ctx, p.x, p.y, p.k, p.top); continue; }
      const c = this.sprite(it, p.k * dpr), h = Math.round(it.h * (Math.round(p.k * dpr * 4) / 4));
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(c, Math.round(p.x * dpr) - c.width / 2, Math.round(p.y * dpr) - h); ctx.restore();
    }
  }
  /** you, up there: the race's own tag, over your head @param {Ctx} ctx the page's canvas, once the picture is on it */
  tag(ctx) {
    const { ch, sc } = this, c = this.C.calls[this.now], p = this.mine; if (!ch || c.k === 'team' || !p || (c.k !== 'all' && p < c.from)) return;
    const r = this.C.who[p - 1], [x, y, z] = this.spots[p - 1], g = this.spot(x, y), q = ch.proj(g.x, g.y, g.z + z + (r.ath.look.height || 1.75) + 0.05);
    if (!q || q.x < 0 || q.x > sc.W) return;
    const fs = Math.min(17, Math.max(13, Math.round(q.k * 0.13))), th = fs + 8, name = `${p} · ${shortName(r.ath).toUpperCase()}`;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.font = `700 ${fs}px "Barlow Condensed", sans-serif`;
    const tw = ctx.measureText(name).width + 12, bx = Math.min(sc.W - tw / 2 - 4, Math.max(tw / 2 + 4, q.x));
    sc.tagAt(ctx, name, [bx, q.y - th / 2 - 5, tw, th, q.x], [r.tag ?? '#e2231a', '#fff']);
  }
  /** those watching, behind the rope: the course's own @param {Ctx} ctx @param {ChaseView} ch */
  crowd(ctx, ch) {
    const { sc } = this, y0 = this.hang().y - 0.95, busy = sc.course.theme.crowd ?? 1, o = { cold: sc.cold }, wide = Math.ceil((this.deckW() + 8) / 0.8);
    for (let r = 2, m = 100; r >= 0; r--) for (let i = 0, n = wide - r * 2; i < n; i++) {
      const u = m++; if ((u * 29) % 100 > 45 + busy * 40) continue;
      const g = this.spot((i - (n - 1) / 2) * 0.8 + (((u * 37) % 10) - 5) * 0.03, y0 - r * 0.95, true), p = ch.proj(g.x, g.y, g.z);
      if (!p || p.x < -p.k || p.x > sc.W + p.k) continue;
      const who = sc.fan(u); if (who.sign) continue;
      if (!sc.pp?.fan(ctx, p.x, p.y, p.k, who, sc.time, o)) drawSpectatorFront(ctx, p.x, p.y, p.k, who, sc.time, o);
    }
  }
  /** The picture kept with the season, small: a call's, without what lies over it. The one on show is taken as it is. @param {number} i */
  photo(i) {
    const { sc, now, t } = this, { cv, H } = sc, { base, head } = this.room(this.C.calls[i].k === 'group');
    if (i !== now) { while (!this.ahead(50, i)); this.show(i, true); sc.frame(0); this.now = now; this.t = t; this.from = null; }
    const y0 = head / 2 / H, y1 = Math.min(1, base / H + 0.07), k = Math.min(1, WIDE / cv.width), h = (y1 - y0) * cv.height, c = document.createElement('canvas');
    c.width = Math.round(cv.width * k); c.height = Math.round(h * k);
    c.getContext('2d')?.drawImage(cv, 0, y0 * cv.height, cv.width, h, 0, 0, c.width, c.height); // (now: the canvas is drawn over next)
    return c;
  }
  /** Some of a call's figures, the next's unless told, made before it is shown. @param {number} ms no longer than this @param {number} [i] @returns {boolean} whether all of them are */
  ahead(ms, i = this.now + 1) {
    const { C } = this, ch = this.ch ?? this.sc.chase, t0 = performance.now(); if (!ch || !C.calls[i]) return true;
    const was = { cam: ch.cam, yaw: ch.yaw, pitch: ch.pitch, lastF: ch.lastF }, t = this.t;
    let done = true;
    const { x, to = x } = this.shot(i), reach = [Math.max(0, x - to), Math.max(0, to - x)];
    this.aim(ch, i, x); ch.lens(this.sc.W, this.sc.H); this.t = 0;
    for (const it of this.things(i)) {
      if (performance.now() - t0 > ms) { done = false; break; }
      const p = this.put(ch, it, reach); if (p && !it.live) this.sprite(it, p.k * this.sc.dpr);
    }
    Object.assign(ch, was); ch.lens(this.sc.W, this.sc.H); this.t = t;
    return done;
  }
}
/** @param {Ceremony} C @param {import('../game/ceremony.js').Yours} y */
export function yourPlace(C, { me, team }) {
  const i = C.who.findIndex((r) => r.ath.id === me);
  return (i < 0 && team ? C.who.findIndex((r) => r.teamId === team) : i) + 1;
}
/** the medal of a place: the coaches' own at the NCAA finals, none for a regional's winner @param {Ceremony} C @param {number} p */
const medalOf = ({ set: { stage, wood }, n }, p) => { if (stage === 'ncaa') return AA; return wood && n === 1 ? null : METAL[p] ?? REST; };
/** @param {Runner} r */
const bibOf = (r) => /** @type {{ bib?: number }} */ (r).bib ?? null;
