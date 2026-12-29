// What the map has beside a course (js/data/mapped, js/data/fences), in the side view: footpaths, drives, lots and courts on the ground of the
// field, and the fences, walls, hedges and wires along it. Each is laid out once by where on the course it is across from (sidePaint.js work),
// so what's drawn a frame is only what is in view. What stands by itself there (cars, goals, poles) is painted with the buildings.

import { clamp, mix } from '../util.js';
import { farScale } from './sideBuilt.js';
import { groundPieces, onMapped } from './mapped.js';
import { pxLine } from './pixelGround.js';
import { CHAIN, HEDGE, IRON, RAIL, STEEL, BLOCK, WALL, BOARD, shade } from './fences.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** a point of the course every few meters: m along it, where, the way it runs and how far to its edge @typedef {{ m: number, x: number, y: number, tx: number, ty: number, edge: number }} Step */
/** a place seen from the course: the meter it is across from, and how far from the course's near edge @typedef {{ m: number, l: number }} Place */
/** a piece of ground: its corners (m, l, m, l, ...) @typedef {{ q: number[], m0: number, m1: number, l: number, c: string }} Piece */
/** a panel of a fence, or a length of wire: its two ends, how high each @typedef {{ m0: number, l0: number, m1: number, l1: number, l: number, kind: string, h: number, h1: number, c: string, i: number }} Panel */
/** @typedef {{ ground: Map<number, Piece[]>, near: Map<number, Panel[]>, far: Panel[] }} Beside ground, near: by the 16 m of the course; far: past the field, the farthest first */

/** how far off a fence is drawn, by its height (m): a low one is soon a line of dots */ const REACH = 26, BLOCK_M = 16;
/** where a place is seen from on the course, on either side of it: each time the course comes by. Between two of its points it is as far along as the lines square to them say,
 * so what is smooth on the ground is smooth here. @param {Step[]} way @param {number} x @param {number} y @param {number} near how far to the left it is looked for @param {number} far and to the right @returns {Place[]} */
export function placesOf(way, x, y, near, far) {
  /** @type {Place[]} */ const out = [], R = Math.max(near, far) + 14, along = (/** @type {Step} */ w) => (x - w.x) * w.tx + (y - w.y) * w.ty, off = (/** @type {Step} */ w) => (x - w.x) * w.ty - (y - w.y) * w.tx;
  for (let i = 0; i + 1 < way.length;) {
    const a = way[i], far2 = Math.hypot(x - a.x, y - a.y) - R;
    if (far2 > 8) { i += Math.max(1, Math.floor(far2 / 4.2)); continue; } // (its points are 4 m apart at the most)
    const b = way[i + 1], u = along(a), v = along(b);
    if (u >= 0 && v < 0) {
      const t = u / (u - v || 1), l = off(a) * (1 - t) + off(b) * t + a.edge * (1 - t) + b.edge * t;
      if (l > -near && l < far) out.push({ m: a.m + (b.m - a.m) * t, l });
    }
    i++;
  }
  const a = way[0], z = way[way.length - 1], u = along(a), v = along(z); // (before the start and past the finish, as far as the picture goes)
  if (u < 0 && u > -60) { const l = off(a) + a.edge; if (l > -near && l < far) out.push({ m: a.m + u, l }); }
  if (v >= 0 && v < 60) { const l = off(z) + z.edge; if (l > -near && l < far) out.push({ m: z.m + v, l }); }
  return out;
}

/** which of a place's looks goes with one at m: the nearest, if it is the same time by @param {Place[]} P @param {number} m @param {number} most @returns {Place | null} */
const by = (P, m, most) => { let b = null; for (const p of P) if (Math.abs(p.m - m) <= most && (!b || Math.abs(p.m - m) < Math.abs(b.m - m))) b = p; return b; };

/** A lot or a court cut up where it is by the course, one piece between each two of the course's points: drawn as triangles it was hundreds of slivers.
 * @param {Step[]} way @param {number[][]} P its outline @param {string} c @param {number} top @returns {{ q: number[], c: string }[]} */
function cells(way, P, c, top) {
  const out = [], X = P.map((p) => p[0]), Y = P.map((p) => p[1]), R = top + 8, x0 = Math.min(...X) - R, x1 = Math.max(...X) + R, y0 = Math.min(...Y) - R, y1 = Math.max(...Y) + R;
  const a0 = way[0], z = way[way.length - 1], on = (/** @type {Step} */ w, /** @type {number} */ d) => ({ ...w, m: w.m + d, x: w.x + w.tx * d, y: w.y + w.ty * d }), W = [on(a0, -40), ...way, on(z, 40)];
  for (let i = 0; i + 1 < W.length; i++) {
    const a = W[i], b = W[i + 1];
    if (a.x < x0 || a.x > x1 || a.y < y0 || a.y > y1 || b.m - a.m < 0.01) continue;
    // each corner's: past a's line, short of b's, and how far from the near edge
    let Q = P.map(([x, y]) => { const u = (x - a.x) * a.tx + (y - a.y) * a.ty, v = (b.x - x) * b.tx + (b.y - y) * b.ty; return [u, v, (x - a.x) * a.ty - (y - a.y) * a.tx + a.edge, (x - b.x) * b.ty - (y - b.y) * b.tx + b.edge]; });
    // (all four are straight across the ground, so a side cut at a line has the same part of each; inside a sharp bend the lines meet: no farther than there)
    const cut = (/** @type {(q: number[]) => number} */ of) => { const N = []; for (let j = 0, k = Q.length - 1; j < Q.length; k = j++) { const s = of(Q[k]), e = of(Q[j]); if ((s >= 0) !== (e >= 0)) { const t = s / (s - e); N.push(Q[k].map((v, d) => v + (Q[j][d] - v) * t)); } if (e >= 0) N.push(Q[j]); } Q = N; };
    cut((q) => q[0]); cut((q) => q[1]); cut((q) => q[2] + 16); cut((q) => top - q[2]); cut((q) => q[0] + q[1] - 0.12 * (b.m - a.m));
    if (Q.length < 3) continue;
    const q = [], turn = []; for (const [u, v, l0, l1] of Q) { const t = clamp(u / (u + v), 0, 1); q.push(a.m + (b.m - a.m) * t, l0 + (l1 - l0) * t); }
    let s = 0, lo = Infinity, hi = -Infinity; for (let j = 0, k = q.length - 2; j < q.length; k = j, j += 2) { s += q[k] * q[j + 1] - q[j] * q[k + 1]; lo = Math.min(lo, q[j + 1]); hi = Math.max(hi, q[j + 1]); }
    if (Math.abs(s) < 0.02 || (lo > 0.2 && hi < Math.min(a.edge, b.edge) * 2 - 0.2)) continue;
    for (let j = 0; j < q.length; j += 2) { const k = s < 0 ? q.length - 2 - j : j; turn.push(q[k], q[k + 1]); }
    out.push({ q: turn, c });
  }
  return out;
}

/** Laid out by the course. @param {{ mapped?: import('./mapped.js').Mapped, fences?: any[][] } | null | undefined} osm what the map has there @param {Step[]} way @param {number} top how far off the field's far edge is @returns {Generator<void, Beside>} */
export function* layBeside(osm, way, top) {
  /** @type {Beside} */ const B = { ground: new Map(), near: new Map(), far: [] };
  let n = 0;
  const put = (/** @type {Map<number, any[]>} */ G, /** @type {number} */ m0, /** @type {number} */ m1, /** @type {any} */ p) => {
    for (let k = Math.floor(m0 / BLOCK_M); k <= Math.floor(m1 / BLOCK_M); k++) { const L = G.get(k); if (L) L.push(p); else G.set(k, [p]); }
  };
  const by16 = way.filter((_, i) => !(i % 4)), close = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r) => by16.some((w) => Math.abs(w.x - x) < r + 34 && Math.abs(w.y - y) < r + 34);
  for (const { c, P, whole } of groundPieces(osm?.mapped, close)) {
    if (!(++n % 60)) yield;
    if (whole) { for (const { q, c: k } of cells(way, P, c, top + 3)) { let l = 0; for (let i = 1; i < q.length; i += 2) l += q[i]; const M = q.filter((_, i) => !(i % 2)), m0 = Math.min(...M), m1 = Math.max(...M); put(B.ground, m0, m1, { q, m0, m1, l: (l / q.length) * 2, c: k }); } yield; continue; }
    const at = P.map(([x, y]) => placesOf(way, x, y, 16, top + 9));
    for (const a of at[0]) {
      const q = [a.m, a.l]; let m0 = a.m, m1 = a.m, l = a.l;
      for (let i = 1; i < at.length; i++) { const p = by(at[i], a.m, 14); if (!p) { q.length = 0; break; } q.push(p.m, p.l); m0 = Math.min(m0, p.m); m1 = Math.max(m1, p.m); l += p.l; }
      if (!q.length) continue;
      let lo = Infinity, hi = -Infinity; for (let i = 1; i < q.length; i += 2) { lo = Math.min(lo, q[i]); hi = Math.max(hi, q[i]); }
      if (lo > top + 2 || (lo > 0.2 && hi < edgeAt(way, a.m) - 0.2)) continue; // (past the field, or all of it under the course)
      let turn = 0; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) turn += q[j] * q[i + 1] - q[i] * q[j + 1];
      if (turn < 0) { const f = []; for (let i = q.length - 2; i >= 0; i -= 2) f.push(q[i], q[i + 1]); q.splice(0, q.length, ...f); } // (all one way around: two that cross would cancel out where they do)
      put(B.ground, m0, m1, { q, m0, m1, l: l / at.length, c });
    }
  }
  yield;
  for (const [i, [kind, h, ...c]] of (/** @type {any[][]} */ (osm?.fences ?? [])).entries()) {
    const wire = kind === 'x' || kind === 'X';
    if (!(kind in COL || wire) || c.length < 4) continue;
    const step = wire ? 12 : kind === 's' ? 5 : 2.5;
    /** @type {{ P: Place[], h: number } | null} */ let was = null;
    for (let k = 0; k + 3 < c.length; k += 2) {
      const [ax, ay, bx, by1] = [c[k], c[k + 1], c[k + 2], c[k + 3]], L = Math.hypot(bx - ax, by1 - ay), N = Math.max(1, Math.round(L / step)), H = (/** @type {number} */ j) => (Array.isArray(h) ? h[j] : wire ? 0 : h) || (kind === 'X' ? 31 : 10);
      for (let j = k ? 1 : 0; j <= N; j++) {
        if (!(++n % 60)) yield;
        const t = j / N, tall = wire ? H(k / 2) + (H(k / 2 + 1) - H(k / 2)) * t : h;
        const P = placesOf(way, ax + (bx - ax) * t, ay + (by1 - ay) * t, 0, wire ? 110 : REACH + tall * 16), z = wire ? tall * 0.94 - 4 * Math.min(kind === 'X' ? 7 : 1.6, L * 0.012) * t * (1 - t) : tall;
        if (was) for (const a of was.P) {
          const b = by(P, a.m, step * 2.5), e = edgeAt(way, a.m);
          if (!b || (a.l < e + 0.5 || b.l < edgeAt(way, b.m) + 0.5) || a.l > top !== b.l > top) continue; // (one from the field to beyond it would slide apart as it goes by)
          const o = a.m <= b.m ? [a, b, was.h, z] : [b, a, z, was.h], [p, q] = /** @type {Place[]} */ (o), l = (p.l + q.l) / 2, cs = wire ? ['#5c6468'] : COL[kind];
          const w = { m0: p.m, l0: p.l, m1: q.m, l1: q.l, l, kind, h: /** @type {number} */ (o[2]), h1: /** @type {number} */ (o[3]), c: cs[(j * 7 + i) % cs.length], i: k + j };
          if (l > top) B.far.push(w); else put(B.near, p.m, p.m, w);
        }
        was = { P, h: z };
      }
    }
  }
  B.far.sort((a, b) => b.l - a.l);
  return B;
}
/** each kind's colors @type {Record<string, string[]>} */
const COL = { s: [BLOCK], w: [WALL], h: HEDGE, d: BOARD, g: [STEEL], r: [RAIL], c: [CHAIN], b: [IRON] };
/** how wide the course is there @param {Step[]} way @param {number} m */
function edgeAt(way, m) { const i = clamp(Math.round(m / 4), 0, way.length - 1); return way[i].edge * 2; }

/** what is by the 16 m stretches in view, each once @template {{ m0: number, m1?: number }} T @param {Map<number, T[]>} G @param {number} s0 @param {number} s1 @param {(p: T) => void} each */
function inView(G, s0, s1, each) {
  const k0 = Math.floor(s0 / BLOCK_M), k1 = Math.floor(s1 / BLOCK_M);
  for (let k = k0; k <= k1; k++) for (const p of G.get(k) ?? []) if (k === k0 || Math.floor(p.m0 / BLOCK_M) === k) each(p); // (one that goes on into the next is drawn with its first)
}

/** Its ground, on the field @param {Scene} sc @param {Ctx} ctx @param {Beside} B @param {number} s0 @param {number} s1 */
export function drawBesideGround(sc, ctx, B, s0, s1) {
  /** @type {Map<string, Piece[]>} */ const by = new Map();
  inView(B.ground, s0 - 2 - sc.wide, s1 + 2 + sc.wide, (p) => {
    const w = sc.track.widthAt(clamp(p.m0, 0, sc.track.D)), far = Math.round(clamp((p.l - w) / Math.max(1, sc.topDepth - w), 0, 1) * 3) / 3;
    const c = far ? mix(p.c, sc.theme.sky[1], far * 0.2) : p.c, L = by.get(c);
    if (L) L.push(p); else by.set(c, [p]);
  });
  if (!by.size) return;
  // (no farther up than the field goes: kept to that a corner at a time, a clip on all of it cost more than the ground did)
  const f = (/** @type {number} */ s) => Math.min(sc.gy(s) - Math.min(sc.topDepth, sc.vd(s, sc.track.widthAt(clamp(s, 0, sc.track.D)) + 4)) * sc.dpm, sc.farTreeBase + 2);
  for (const [c, L] of by) {
    ctx.fillStyle = c; ctx.beginPath();
    for (const { q } of L) { for (let i = 0; i < q.length; i += 2) { const x = sc.px(q[i], q[i + 1]), y = Math.max(f(q[i]), sc.ly(q[i], q[i + 1])); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.closePath(); }
    ctx.fill();
  }
}

/** One panel, its feet at x0, y0 and x1, y1, k px a meter at either end @param {Scene} sc @param {Ctx} ctx @param {Panel} p
 * @param {number[]} at x0, y0, k0, x1, y1, k1 @param {number} haze */
function panel(sc, ctx, p, [x0, y0, k0, x1, y1, k1], haze) {
  const air = sc.theme.sky[1], col = haze ? mix(p.c, air, haze) : p.c, a0 = p.h * k0, a1 = p.h1 * k1, lw = 1 / sc.dpr;
  const bar = (/** @type {number} */ t, /** @type {string} */ c, /** @type {number} */ w) => pxLine(ctx, [x0, y0 - a0 * t, x1, y1 - a1 * t], c, w), post = (/** @type {string} */ c, /** @type {number} */ w, up = 0.06) => pxLine(ctx, [x0, y0 - a0 - up * k0, x0, y0], c, Math.max(lw, w * k0));
  const face = (/** @type {string} */ c, /** @type {number} */ b, /** @type {number} */ t, up = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x0, y0 - a0 * b); ctx.lineTo(x1 + lw, y1 - a1 * b); ctx.lineTo(x1 + lw, y1 - a1 * t - up * k1); ctx.lineTo(x0, y0 - a0 * t - up * k0); ctx.fill(); };
  switch (p.kind) {
    case 'x': case 'X': bar(1, col, lw); if (p.kind === 'x') bar(0.965, col, lw); else for (const t of [0.87, 0.74]) bar(t, col, lw); return;
    case 's': case 'w': face(col, 0, 1); face(shade(col, 0.12), 0.965, 1); face(shade(col, -0.1), 0, 0.08); post(shade(col, -0.1), p.kind === 's' ? 0.5 : 0.34, 0.1); return;
    case 'h': { const up = (((p.i * 37) % 11) / 11 - 0.5) * 0.24; face(col, 0, 1, up); face(shade(col, 0.16), 0.86, 1, up); face(shade(col, -0.2), 0, 0.22); return; }
    case 'd': face(col, 0.03, 1); face(shade(col, -0.16), 0.03, 0.1); post(shade(col, -0.22), 0.1); return;
    case 'g': face(col, 0.62, 1); bar(0.8, shade(col, -0.18), lw); post(haze ? mix('#7d7466', air, haze) : '#7d7466', 0.12, 0); return;
    case 'r': for (const t of [0.92, 0.6, 0.28]) bar(t, col, 0.1 * k0); post(col, 0.13, 0.08); return;
    default: { // chain-link, or iron bars
      bar(1, col, lw); bar(p.kind === 'b' ? 0.12 : 0.04, col, lw); post(col, 0.07);
      if (p.kind === 'c') { ctx.globalAlpha = 0.2; face(col, 0.04, 1); ctx.globalAlpha = 1; return; }
      const n = Math.max(2, Math.min(9, Math.round((x1 - x0) * sc.dpr / 4)));
      for (let j = 1; j < n; j++) { const t = j / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; pxLine(ctx, [x, y - (a0 + (a1 - a0) * t), x, y], col, lw); }
    }
  }
}

/** Those on the field, to be drawn with all else that stands there @param {Scene} sc @param {Beside} B @param {number} s0 @param {number} s1 @param {import('./sideView.js').BackItem[]} out */
export function fieldFences(sc, B, s0, s1, out) {
  inView(B.near, s0 - BLOCK_M - sc.wide, s1 + 2 + sc.wide, (p) => {
    if (p.m1 < s0 - sc.wide || (sc.course.id === 'mtsac' && p.l < sc.track.widthAt(clamp(p.m0, 0, sc.track.D)) + 1.5)) return; // (its own along the course: sideFences)
    out.push({ s: clamp(sc.camS, p.m0, p.m1), d: p.l, draw: (/** @type {Scene} */ S, /** @type {Ctx} */ ctx) => {
      const k = (/** @type {number} */ s, /** @type {number} */ l) => S.ppm * S.depthScale(S.vd(s, l));
      panel(S, ctx, p, [S.px(p.m0, p.l0), S.ly(p.m0, p.l0), k(p.m0, p.l0), S.px(p.m1, p.l1), S.ly(p.m1, p.l1), k(p.m1, p.l1)], 0);
    } });
  });
}
/** Those past the field that are farther than l, from number i on: which is next @param {Scene} sc @param {Ctx} ctx @param {Beside} B @param {number} foot @param {number} l @param {number} i @returns {number} */
// eslint-disable-next-line max-params -- a layer, and where in it
export function farFences(sc, ctx, B, foot, l, i) {
  const fog = sc.course.weather === 'fog' ? 2.2 : 1;
  for (; i < B.far.length && B.far[i].l > l; i++) {
    const p = B.far[i], a = farScale(p.l0) * sc.ppm, b = farScale(p.l1) * sc.ppm, x0 = sc.W / 2 + (p.m0 - sc.camS) * a, x1 = sc.W / 2 + (p.m1 - sc.camS) * b;
    if (x1 < 0 || x0 > sc.W || x1 < x0) continue;
    panel(sc, ctx, p, [x0, foot + 2, a, x1, foot + 2, b], Math.min(0.75, (0.12 + p.l / 900) * fog));
  }
  return i;
}

/** whether a place by the course is on a path, a lot or a court: no tree or tuft grows there @param {Scene} sc @param {number} s @param {number} l @param {number} [m] */
export function onLaid(sc, s, l, m = 0) {
  const v = sc.chase;
  if (!v?.ready || sc.course.track) return false;
  const on = clamp(s, 0, sc.track.D), [x, y] = v.side(v.at(on), l - sc.track.widthAt(on) / 2);
  return onMapped(sc.course.id, x, y, m);
}
/** @type {WeakMap<object, Map<number, boolean>>} */ const LAID = new WeakMap();
/** onLaid for a thing by its number, asked again each frame it is in view @param {Scene} sc @param {number} no @param {number} s @param {number} l */
export function laidAt(sc, no, s, l) {
  if (!sc.chase?.ready || sc.course.track) return false;
  let K = LAID.get(sc.track);
  if (!K || K.size > 4000) LAID.set(sc.track, (K = new Map()));
  let v = K.get(no);
  if (v === undefined) K.set(no, (v = onLaid(sc, s, l)));
  return v;
}
