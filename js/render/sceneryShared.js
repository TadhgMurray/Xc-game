// What the scenery and people drawing share: a seeded position hash, smooth noise, and the
// shapes of the objects they draw from. The scene, view, race and track belong to other modules;
// these typedefs list only the fields used here.

import { clamp, shade } from '../util.js';

/** how fast the far edge of the field goes by in the side view, to the course */ export const FAR_PACE = 0.58;
export const TAU = Math.PI * 2;
/** where a point across the course is (ChaseView.sideTo): x, y */ export const SIDE = new Float64Array(2);
/** where a world point is on the picture (ChaseView.projTo): x, y, how far off, pixels a meter */ export const PROJ = new Float64Array(4);
export const AUTUMN = ['#c8641e', '#d98b2b', '#b8452a', '#e2b13c', '#8a8f3a', '#a8662a', '#c97a2c'];

/**
 * A canvas and its context, w by h px.
 * @param {number} w @param {number} h @returns {[HTMLCanvasElement, CanvasRenderingContext2D]}
 */
export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }))];
}
/** Draw `fn` three times, `w` px apart, so a tile wraps horizontally without a seam.
 * @param {CanvasRenderingContext2D} x @param {number} w @param {() => void} fn */
export function wrapX(x, w, fn) {
  for (const dx of [-w, 0, w]) { x.save(); x.translate(dx, 0); fn(); x.restore(); }
}
/** Linear gradient with `[stop, color]` pairs.
 * @param {CanvasRenderingContext2D} x @param {[number, number, number, number]} p @param {[number, string][]} stops */
export function linGrad(x, [x0, y0, x1, y1], stops) {
  const g = x.createLinearGradient(x0, y0, x1, y1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}
/**
 * A ragged crown of leaf clumps, lit on top and on the sun's side.
 * @param {CanvasRenderingContext2D} x @param {import('../util.js').RNG} R
 * @param {{ cx: number, cy: number, r: number, col: string, sun: number, n: number,
 *   rx: number, base: number, w0: number, w1: number, h0: number, h1: number }} o
 */
export function leafClumps(x, R, { cx, cy, r, col, sun, n, rx, base, w0, w1, h0, h1 }) {
  for (let i = 0; i < n; i++) {
    const a = R.range(0, TAU), d = Math.sqrt(R.next()) * r;
    const qx = cx + Math.cos(a) * d * rx, qy = cy + Math.sin(a) * d * 0.9;
    const t = clamp(0.5 - Math.sin(a) * (d / r) * 0.45 + Math.cos(a) * (d / r) * sun * 0.2 + R.range(-0.2, 0.2), 0, 1);
    x.fillStyle = shade(col, base + t * 0.3);
    x.beginPath(); x.ellipse(qx, qy, r * R.range(w0, w1), r * R.range(h0, h1), R.range(0, Math.PI), 0, TAU); x.fill();
  }
}

/**
 * A hash of up to three integers, 0..1: the same place always gives the same value, so nothing
 * seeded from position shimmers from frame to frame.
 * @param {number} x @param {number} y @param {number} [s] @returns {number}
 */
export function hash(x, y, s = 0) {
  let v = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2246822519)) | 0;
  v = Math.imul(v ^ (v >>> 13), 1274126177); v ^= v >>> 16;
  return (v >>> 0) / 4294967296;
}
/** smooth value noise along one axis, 0..1 @param {number} t @param {number} salt */
export function vn(t, salt) {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  return hash(i, salt) * (1 - u) + hash(i + 1, salt) * u;
}
/**
 * Coarse 25 m spatial hash of the course loop: returns a test of whether (x, y) is clear of the
 * course by `margin` meters.
 * @param {ArrayLike<number>} X @param {ArrayLike<number>} Y @param {ArrayLike<number>} hw
 * @param {number} lap @param {number} [radius] @param {boolean} [end] whether it ends there (a real route), so its last meter counts too
 */
export function courseClearGrid(X, Y, hw, lap, radius = 2, end = false) {
  const cell = 25;
  /** @type {Map<number, number[]>} */ const grid = new Map();
  /** @param {number} a @param {number} b */
  const key = (a, b) => a * 100003 + b;
  // half the course's width at each point kept: the most over the meters it stands for (a start is wider all at once)
  const wide = new Float64Array(Math.ceil(lap / 4));
  for (let p = 0; p < lap; p += 4) {
    for (let q = Math.max(0, p - 3); q < Math.min(lap, p + 4); q++) wide[p >> 2] = Math.max(wide[p >> 2], hw[q]);
    const k = key(Math.floor(X[p] / cell), Math.floor(Y[p] / cell));
    let bucket = grid.get(k);
    if (!bucket) { bucket = []; grid.set(k, bucket); }
    bucket.push(p);
    if (end && p + 4 >= lap && p < lap - 1) p = lap - 5; // (and the last)
  }
  /** for each square asked about, the course's points in it and those around it: most have none
   * @type {Map<number, number[]>} */ const about = new Map();
  /** @param {number} cx @param {number} cy */
  const gather = (cx, cy) => {
    const all = /** @type {number[]} */ ([]);
    for (let i = -radius; i <= radius; i++) for (let j = -radius; j <= radius; j++) all.push(...grid.get(key(cx + i, cy + j)) ?? []);
    about.set(key(cx, cy), all);
    return all;
  };
  /** @param {number} x @param {number} y @param {number} margin */
  return (x, y, margin) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    for (const p of about.get(key(cx, cy)) ?? gather(cx, cy)) {
      const dx = X[p] - x, dy = Y[p] - y, r = wide[p >> 2] + margin;
      if (Math.abs(dx) < r && Math.abs(dy) < r && Math.hypot(dx, dy) < r) return false;
    }
    return true;
  };
}

// --- 2D path helpers, one fill or stroke each ---------------------------------------------
/** @param {CanvasRenderingContext2D} ctx @param {string} col @param {number[]} p flat x, y pairs */
export function fillPath(ctx, col, p) {
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.closePath(); ctx.fill();
}
/** @param {CanvasRenderingContext2D} ctx @param {string} col @param {number} w @param {number[]} p flat x, y pairs */
export function strokePath(ctx, col, w, p) {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
}
/**
 * Ellipses [x, y, rx, ry, rotation?, from?, to?] filled as one path.
 * @param {CanvasRenderingContext2D} ctx @param {string} col @param {number[][]} es
 */
export function ellipses(ctx, col, es) {
  ctx.fillStyle = col; ctx.beginPath();
  for (const [x, y, rx, ry, rot = 0, a0 = 0, a1 = TAU] of es) ctx.ellipse(x, y, rx, ry, rot, a0, a1);
  ctx.fill();
}
/** @param {CanvasRenderingContext2D} ctx @param {string} col @param {number} x @param {number} y @param {number} r */
export function disc(ctx, col, x, y, r) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
/**
 * Fill rectangles [x, y, w, h] in one color.
 * @param {CanvasRenderingContext2D} ctx @param {string | CanvasGradient | CanvasPattern} col @param {...number[]} rs
 */
export function boxes(ctx, col, ...rs) {
  ctx.fillStyle = col;
  for (const [x, y, w, h] of rs) ctx.fillRect(x, y, w, h);
}

/**
 * A limb segment that tapers from w[0] to w[1], with rounded ends so joints read as joints;
 * w[2] swells the middle (a calf, a thigh). Works in either y-up or y-down space.
 * @param {CanvasRenderingContext2D} ctx @param {Seg} s @param {number[]} w @param {string} col
 */
export function limb(ctx, [x0, y0, x1, y1], [w0, w1, bulge = 0], col) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1e-6, nx = -dy / L, ny = dx / L;
  const h0 = w0 / 2, h1 = w1 / 2, hm = ((h0 + h1) / 2 + bulge) * 1.06;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, ccw = dx * ny - dy * nx > 0;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x0 + nx * h0, y0 + ny * h0);
  ctx.quadraticCurveTo(mx + nx * hm, my + ny * hm, x1 + nx * h1, y1 + ny * h1);
  ctx.arc(x1, y1, h1, Math.atan2(ny, nx), Math.atan2(-ny, -nx), ccw);
  ctx.quadraticCurveTo(mx - nx * hm, my - ny * hm, x0 - nx * h0, y0 - ny * h0);
  ctx.arc(x0, y0, h0, Math.atan2(-ny, -nx), Math.atan2(ny, nx), ccw);
  ctx.closePath(); ctx.fill();
}
/**
 * A rounded rectangle path.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} w
 * @param {number} h @param {number} r
 */
// eslint-disable-next-line max-params -- the call shape scene.js uses (re-exported by runner.js)
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

/** @typedef {[number, number, number, number]} Seg [x0, y0, x1, y1] */
/** @typedef {[HTMLCanvasElement, CanvasRenderingContext2D]} CanvasPair */
/** @typedef {import('../sim/types.js').KitStyle} KitStyle */
/** @typedef {{ primary: string, secondary: string, style: KitStyle, shorts: string }} Kit */
/**
 * @typedef {{ id?: string, name?: string, colors: string[], kit?: Kit, kitStyle?: KitStyle,
 *   shorts?: string }} TeamLook
 */
/**
 * An athlete's look. hairStyle: short, buzz, curly, cap, bun, pony, braid or long.
 * @typedef {{ skin: string, hair: string, hairStyle: string, sock: string, shoe: string,
 *   height: number, gait: number, arm?: number }} Look
 */
/**
 * A spectator (Scene.fan): h their height in meters, cheer 0..1.
 * @typedef {{ h: number, coat: string, pants: string, skin: string, hat: string | null,
 *   umbrella: string | null, cheer: number, seed: number, close?: boolean, turn?: string, rail?: boolean, build?: number,
 *   flag?: string[] | null, sign?: boolean }} Fan
 */
/** @typedef {{ t0: number, dur: number }} Fall */
/**
 * A runner, as drawn.
 * @typedef {{ s: number, phase: number, done?: boolean, fall?: Fall | null, team?: TeamLook | null,
 *   ath: { id?: string, name?: string, look: Look }, baton?: string | null, isPlayer?: boolean,
 *   nj?: number, v?: number, vEq?: number, bonk?: boolean, ph?: { cs: number }, idx?: number, tp?: import('../sim/sprintRace.js').Doing }} DrawnRunner
 */
/** A steeplechase water jump's plan. @typedef {import('../sim/trackEvents.js').SteeplePlan} WaterPlan */
/** @typedef {import('../sim/trackEvents.js').Steeple} Steeple */
/**
 * @typedef {Readonly<import('../data/oval.js').Oval>} Oval
 */
/** @typedef {import('../sim/track.js').Track} SceneTrack */
/** @typedef {import('../sim/types.js').Theme} Theme */
/** @typedef {import('../sim/types.js').Stand} Stand [p0, p1, depth, height, kind] */
/** @typedef {import('../sim/types.js').Course} SceneCourse */
/** @typedef {import('../sim/race.js').Race} SceneRace */
/**
 * What the side camera (scene.js) offers the scenery: screen x of race position s, screen y of
 * a point l meters across the course, the depth that point is drawn at and its scale.
 * @typedef {{ race: SceneRace, track: SceneTrack, course: SceneCourse, ppm: number, W: number,
 *   time: number, sx(s: number): number, ly(s: number, l: number): number, vd(s: number, l: number): number,
 *   depthScale(l: number): number, emit(kind: string, r: DrawnRunner, n: number): void }} SideCam
 */
/**
 * The rest of the side camera the scenery uses: the ground line gy at s, pixels a meter of depth,
 * the camera's position, the top of the visible depth, the venue's look and its textures.
 * @typedef {SideCam & { H: number, theme: Theme, camS: number, topDepth: number, farTreeBase: number,
 *   dpm: number, dpr: number, gfx: string, pixel: boolean, ctx: CanvasRenderingContext2D, geom: Oval | null,
 *   gy(s: number): number, lapAt(s: number): number }} SideScene
 */
/** A point on the chase camera's course line, its heading and curvature. */
/** @typedef {{ x: number, y: number, tx: number, ty: number, k: number }} PathPt */
/** @typedef {{ x: number, y: number, d: number, k: number }} Proj */
/** @typedef {[number, number, number]} P3 */
/** A strip end of the course ahead: position, path point, height, half width. */
/** @typedef {{ s: number, a: PathPt, z: number, hw: number }} StripEnd */
/**
 * What the camera behind (chase.js) offers the scenery.
 * @typedef {{ sc: { race: SceneRace, track: SceneTrack, course: SceneCourse }, lap: number,
 *   at(s: number): PathPt, z(s: number): number, hw(s: number): number, lapPos(s: number): number,
 *   side(a: PathPt, off: number): [number, number], bank(s: number, off: number): number,
 *   proj(x: number, y: number, z: number): Proj | null,
 *   poly(ctx: CanvasRenderingContext2D, pts: P3[], col: string, seam?: boolean): boolean }} ChaseCam
 */
/** @typedef {(col: string, d: number) => string} Fog */
/** @typedef {(q: { a: PathPt, z: number, s?: number }, off: number, h?: number) => P3} Edge */

/**
 * How thick the crowd is at course meter m against the course's usual: its theme's crowdBy spans
 * ([from, to, times]), 1 where none says. @param {{ crowdBy?: number[][] }} theme @param {number} m
 */
export function crowdBy(theme, m) {
  const C = theme.crowdBy;
  if (C) for (let i = 0; i < C.length; i++) if (m >= C[i][0] && m < C[i][1]) return C[i][2];
  return 1;
}
