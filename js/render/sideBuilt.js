// What is built around a course, in the side view: the very solids the behind view stands there (structures.js, chaseRoads.js), their
// walls, windows, doors and roofs as they are, seen square on from the course's left. Each is painted once (sidePaint.js) and kept as
// a picture. One on the field beside the course goes by with it; one farther off stands behind the field's edge,
// smaller and slower the farther it is.

import { clamp } from '../util.js';
import { WAIT, goOn, waitOff } from './buildPool.js';
import { drive } from './ground.js';
import { hideSun } from './sunLight.js';
import { drawBesideGround, farFences, fieldFences } from './sideMapped.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./solids.js').Face} Face */
/** where the course is looked across from: a point of it, the way it runs there, and how far to its edge
 * @typedef {{ x: number, y: number, tx: number, ty: number, edge: number }} Frame */
/** One building from one stretch of the course. s: the meter it stands across from; l: how far its front is from the course's near edge;
 * a, b: its ends, m along the course from s; foot: what it stands on; up: how high its own top is over its foot, when painted; before: in front of the first tree line; mark: a landmark; faces: made when it is painted.
 * @typedef {{ name: string, s: number, l: number, a: number, b: number, tall: number, up: number, F: Frame, foot: number[][][], before: boolean, mark: boolean, faces: () => Face[], z: number, cv: HTMLCanvasElement | null,
 *   k: number, ox: number, oy: number, wait: boolean, loose?: boolean, snow?: Lying | null }} Stood */
/** Snow on one's roofs: the part of its picture they are in, which pixels of that, how much snow it takes to cover each (the least first), what they are without and with it;
 * and how many are covered now, with how much lying @typedef {{ box: [number, number, number, number], at: Uint32Array, need: Float32Array, was: Uint32Array, white: Uint32Array, n: number, lies: number }} Lying */
/** @typedef {{ list: Stood[], top: number, key: string, work: Generator<unknown, void> | null, done: boolean, at: number, seen: number, real: boolean, ready: boolean, beside: import('./sideMapped.js').Beside | null }} Built real: they are in the picture, all of them; ready: its buildings are painted; beside: the paths, fences and wires by the course */

/** how far off the camera's lens makes a thing half as big, past the field @type {number} */ const FAR = 40;

/** how big a thing past the field is, to one on the course: and how fast it goes by @param {number} l */
export const farScale = (l) => FAR / (FAR + l);

/** @type {WeakMap<object, Built>} */ const BUILT = new WeakMap();
/** what is kept of a view's buildings @param {Scene} sc @returns {Built | null} */
export function builtOf(sc) {
  const v = sc.chase;
  if (!v?.ready || !sc.track || sc.course.track || sc.course.indoor) return null;
  let B = BUILT.get(v);
  if (!B) BUILT.set(v, (B = { list: [], top: 0, key: '', work: null, done: false, at: -1, seen: -9, real: false, ready: false, beside: null }));
  const key = `${sc.basePpm}|${sc.dpr}|${sc.H - sc.insetBottom}`;
  if (B.key !== key) { B.key = key; B.done = B.ready = false; B.work = null; B.top = Math.max(10, (0.41 * (sc.H - sc.insetBottom)) / (0.42 * sc.basePpm)); }
  return B;
}

/** whether what goes by this name is in the picture where it really stands @param {Scene} sc @param {string} name */
export function inPlace(sc, name) { const B = builtOf(sc); return !!B?.real && B.list.some((t) => t.cv && t.name === name); }

/** how big one is drawn, to a thing on the course @param {Scene} sc @param {Built} B @param {Stood} t */
export const sizeOf = (sc, B, t) => (t.l > B.top ? farScale(t.l) : sc.depthScale(sc.vd(t.s, t.l)));

/** the painter, which needs the behind view's own files: loaded once that view is made (its files are the page's last)
 * @type {typeof import('./sidePaint.js') | null} */ let painter = null;
/** @type {Promise<void> | null} */ let loading = null;
/** The side view's buildings made ready, as much as fits ms: true once all are, or there are none to make @param {Scene} sc @param {number} [ms] */
export function buildingsReady(sc, ms = 4) {
  const B = builtOf(sc);
  if (!B || B.done) return true;
  B.at = sc.frameNo;
  if (!painter) { void (loading ??= import('./sidePaint.js').then((m) => { painter = m; }, () => { loading = null; })); return false; }
  B.work ??= painter.work(sc, B);
  if (ms > 1e6) { drive(B.work); B.done = true; B.work = null; return true; } // (all of it, now: tests/viewSame.test.js)
  for (const t0 = performance.now(); performance.now() - t0 < ms;) {
    const r = B.work.next();
    if (r.done) { B.done = true; B.work = null; return true; }
    if (r.value === WAIT) { waitOff(); return false; } // (a worker has the rest of it for now)
    goOn();
  }
  return false;
}

/** when one last had more snow put on it: one a frame @type {WeakMap<object, number>} */ const LAID = new WeakMap();
/** Its roofs with as much snow on them as lies now: only what has changed since is painted, and that not until there is a little more of it @param {Scene} sc @param {Stood} t @param {boolean} [now] */
export function snowOn(sc, t, now) {
  if (!now && (sc.frameNo + Math.round(t.s)) % 16) return; // (looked at a few times a second, each at another frame)
  const L = t.snow, lies = sc.race.weather?.state().snow ?? 0;
  if (!L || !t.cv || Math.abs(lies - L.lies) < (now ? 1e-6 : 0.03) || (!now && LAID.get(sc) === sc.frameNo)) return;
  L.lies = lies; LAID.set(sc, sc.frameNo);
  let n = L.n;
  while (n < L.at.length && L.need[n] <= lies) n++;
  while (n > 0 && L.need[n - 1] > lies) n--;
  if (n === L.n) return;
  const c = /** @type {Ctx} */ (t.cv.getContext('2d')), [x, y, w, h] = L.box, im = c.getImageData(x, y, w, h), px = new Uint32Array(im.data.buffer);
  for (let i = L.n; i < n; i++) px[L.at[i]] = L.white[i];
  for (let i = n; i < L.n; i++) px[L.at[i]] = L.was[i];
  c.putImageData(im, x, y); L.n = n;
}

/** one put down, its foot at x, y (css pixels) @param {Scene} sc @param {Ctx} ctx @param {Stood} t @param {number} size @param {number} x @param {number} y */
// eslint-disable-next-line max-params -- a drawing and its place
function place(sc, ctx, t, size, x, y) {
  if (t.snow) snowOn(sc, t);
  const a = sc.dpr, cv = /** @type {HTMLCanvasElement} */ (t.cv), r = (sc.ppm * a * size) / t.k, k = Math.abs(r - 1) < 0.004 ? 1 : r;
  const w = Math.max(1, Math.round(cv.width * k)), h = Math.max(1, Math.round(cv.height * k)), sm = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cv, Math.round(x * a - t.ox * k) / a, Math.round(y * a - t.oy * k) / a, w / a, h / a);
  ctx.imageSmoothingEnabled = sm;
}

/** Those a low sun is behind hide it @param {Scene} sc @param {Built} B @param {number} foot */
function sunBehind(sc, B, foot) {
  if (!(/** @type {any} */ (sc).sun?.clear > 0)) return;
  for (const t of B.list) {
    if (!t.cv || t.wait || t.loose) continue;
    const far = t.l > B.top, r = (sc.ppm * sizeOf(sc, B, t) * sc.dpr) / t.k / sc.dpr, x = far ? sc.W / 2 + (t.s - sc.camS) * farScale(t.l) * sc.ppm : sc.px(t.s, t.l), y = far ? foot + 2 : sc.ly(t.s, t.l);
    hideSun(sc, x + t.a * r * t.k, x + t.b * r * t.k, y - t.up * r * t.k);
  }
}

/** how long a frame may paint them, in ms: before the gun, and in the race */
export const PACE = { line: 12, race: 2 };

/** Those past the field, behind the first tree line or before it @param {Scene} sc @param {Ctx} ctx @param {number} foot @param {boolean} near
 * @param {() => void} [behind] draws what goes behind them @returns {boolean} whether there are any (and that was drawn) */
// eslint-disable-next-line max-params -- a layer, where it stands and what is behind it
export function farBuildings(sc, ctx, foot, near, behind) {
  const B = builtOf(sc);
  if (!B) return false;
  if (!near) {
    if (!B.done && B.at !== sc.frameNo) buildingsReady(sc, (sc.race?.t ?? 0) > 0 ? PACE.race : PACE.line);
    if (B.ready && (B.list.length || B.beside) && ((sc.race?.t ?? 0) === 0 || sc.frameNo - B.seen > 2)) B.real = true; // (not with the race on show)
    B.seen = sc.frameNo;
    if (B.real) behind?.();
  }
  let n = 0; // (the fences past the field, each before what is behind it)
  for (const t of B.list) {
    if (t.l <= B.top) break; // (the farthest come first)
    const p = farScale(t.l), k = p * sc.ppm, x = sc.W / 2 + (t.s - sc.camS) * k;
    if (t.before !== near || !t.cv) continue;
    if (near && B.real && B.beside) n = farFences(sc, ctx, B.beside, foot, t.l, n);
    // (by its picture: trees and ground reach past its ends)
    const z = k / t.k; if (x + (t.cv.width - t.ox) * z < 0 || x - t.ox * z > sc.W) { t.wait = false; continue; }
    if (!t.wait) place(sc, ctx, t, p, x, foot + 2);
  }
  if (near && B.real && B.beside) farFences(sc, ctx, B.beside, foot, 0, n);
  if (near) sunBehind(sc, B, foot);
  return B.real;
}

/** The paths, lots and courts on the field @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 */
export function besideGround(sc, ctx, s0, s1) { const B = builtOf(sc); if (B?.real && B.beside) drawBesideGround(sc, ctx, B.beside, s0, s1); }
/** The fences and wires on the field, to be drawn with all else that stands there @param {Scene} sc @param {number} s0 @param {number} s1 @param {import('./sideView.js').BackItem[]} out */
export function besideFences(sc, s0, s1, out) { const B = builtOf(sc); if (B?.real && B.beside) fieldFences(sc, B.beside, s0, s1, out); }

/** Those on the field beside the course, to be drawn with all else that stands there @param {Scene} sc @returns {import('./sideView.js').BackItem[]} */
export function fieldBuildings(sc) {
  const B = builtOf(sc), /** @type {import('./sideView.js').BackItem[]} */ out = [];
  if (!B) return out;
  for (let i = B.list.length - 1; i >= 0 && B.list[i].l <= B.top; i--) {
    const t = B.list[i], x0 = sc.px(t.s, t.l) + t.a * sc.ppm, x1 = sc.px(t.s, t.l) + t.b * sc.ppm;
    if (!t.cv) continue;
    if (x1 < -4 || x0 > sc.W + 4) { t.wait = false; continue; }
    if (t.wait) continue;
    out.push({ s: clamp(sc.camS, t.s + t.a, t.s + t.b), d: t.l, draw: (/** @type {Scene} */ S, /** @type {Ctx} */ ctx) => {
      // its foot along the ground, halfway between where that is highest and lowest, and nothing of it under the ground
      const size = sizeOf(S, B, t), G = [];
      let y = Infinity, low = -Infinity;
      for (let j = 0, n = 6; j <= n; j++) { const s = t.s + t.a - 0.5 + ((t.b - t.a + 1) * j) / n, q = S.ly(s, t.l); G.push([S.px(t.s, t.l) + (s - t.s) * S.ppm, q]); y = Math.min(y, q); low = Math.max(low, q); }
      ctx.save(); ctx.beginPath(); ctx.moveTo(G[0][0] - 9, 0);
      for (const [gx, gy] of G) ctx.lineTo(gx, gy + 0.5);
      ctx.lineTo(G[G.length - 1][0] + 9, 0); ctx.closePath(); ctx.clip();
      place(S, ctx, t, size, S.px(t.s, t.l), (y + low) / 2);
      ctx.restore();
    } });
  }
  return out;
}
