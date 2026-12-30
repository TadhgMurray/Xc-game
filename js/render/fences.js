// The fences, walls and hedges by a course (js/data/fences, from OpenStreetMap and the aerial photographs): each as it is made,
// standing on the ground as drawn, open wherever the race goes through.

import { rgbOf } from './solids.js';
import { isOwn, ownThing } from './ownProps.js';
import { bleachers, yardClear, playPiece, yardLine, yardThing } from './yard.js';

/** @typedef {import('./solids.js').P3} P3 */
/** a chain-link fence's gray, iron, boards, rails, a wall's and a sound wall's blocks and their caps, a hedge, a guard rail */
export const CHAIN = '#9ca19b', IRON = '#2f3335', BOARD = ['#8a7560', '#7f6c5a', '#937d66'], RAIL = '#8c7a64', WALL = '#b3a68f', BLOCK = '#bcae95', HEDGE = ['#48602f', '#50693a', '#435a2d'], STEEL = '#a7adb0';
/** what yard.js makes of the things that stand by themselves */
const LOW = new Set('CKHYAuiqSQopDJ');
const YARD = Object.fromEntries([...'CKOHYEelmuiqSpQoDJWA'].map((k) => [k, 1]));
/** how near the course (m) a fence has its mesh or its bars; past it, its posts and rails */
const NEAR = 45;
/** a color a little lighter or darker @param {string} c @param {number} k */
export const shade = (c, k) => '#' + rgbOf(c).map((v) => Math.round(Math.min(1, Math.max(0, v * (1 + k))) * 255).toString(16).padStart(2, '0')).join('');

/**
 * @param {import('./solids.js').Solids} S @param {any[][]} list [kind, height, x, y, ...] @param {(x: number, y: number) => number} land
 * @param {(x: number, y: number, m: number) => boolean} clear whether a point is m meters clear of the course
 * @returns {Generator<void, void>}
 */
export function* fenceSteps(S, list, land, clear) {
  let n = 0;
  for (const [i, [kind, h, ...c]] of list.entries()) {
    if (kind === 'P') { solar(S, h, c, land, `solar ${i}`); yield; continue; }
    if (kind === 'L') { const [x, y, l, w] = c; if ([-1, -0.5, 0, 0.5, 1].every((t) => clear(x + Math.cos((h * Math.PI) / 180) * l * t, y + Math.sin((h * Math.PI) / 180) * l * t, w + 0.8))) bleachers(S, (h * Math.PI) / 180, [x, y, 0], l, w, land, i, false); continue; }
    if ('vxXBG'.includes(kind)) { yardLine(S, kind, h, c, land, clear, i); yield; continue; }
    if (kind === 'y') { playPiece(S, h, c, land, clear, i); if (!(++n % 8)) yield; continue; }
    if (kind.length > 1) { if (isOwn(kind) && clear(c[0], c[1], c[2] ?? 1)) ownThing(S, kind, h, c[0], c[1], land, i); if (!(++n % 12)) yield; continue; }
    if (kind in YARD && c.length < 4) { if (yardClear(kind, (h * Math.PI) / 180, c[0], c[1], clear)) {
      yardThing(S, kind, (h * Math.PI) / 180, [c[0], c[1], land(c[0], c[1])], i, land, c[2]);
      if (LOW.has(kind)) for (const f of S.cur.faces) f.fine = true; // (a few pixels past half a kilometer: drawn no further than the rails are)
    }
      if (!(++n % 24)) yield; continue; }
    if (c.length === 2) { if (clear(c[0], c[1], 1)) thing(S, kind, (h * Math.PI) / 180, [c[0], c[1], land(c[0], c[1])], `thing ${i}`); continue; }
    const step = kind === 's' ? 5 : kind === 'h' ? 1.6 : kind === 'c' || kind === 'b' ? 3 : 2.4;
    /** @type {{ x: number, y: number, z: number }[]} */ let run = [];
    const end = () => { if (run.length > 1) piece(S, kind, h, run, `fence ${i} ${n}`, clear); run = []; };
    for (let k = 0; k + 3 < c.length; k += 2) {
      const [ax, ay, bx, by] = [c[k], c[k + 1], c[k + 2], c[k + 3]], L = Math.hypot(bx - ax, by - ay), m = Math.max(1, Math.round(L / step));
      for (let j = k ? 1 : 0; j <= m; j++) {
        const x = ax + ((bx - ax) * j) / m, y = ay + ((by - ay) * j) / m;
        // (and nothing of the panel before it on the course either: a race's own start may be wider than the course's)
        const q = run[run.length - 1];
        if (!clear(x, y, 0.9) || (q && ![0.25, 0.5, 0.75].every((t) => clear(q.x + (x - q.x) * t, q.y + (y - q.y) * t, 0.9)))) { end(); if (!clear(x, y, 0.9)) continue; }
        run.push({ x, y, z: land(x, y) });
        if (!(++n % 120)) yield;
      }
    }
    end();
  }
}

/** an unbroken length of one, through points on the ground @param {import('./solids.js').Solids} S @param {string} kind @param {number} h
 * @param {{ x: number, y: number, z: number }[]} Q @param {string} name @param {(x: number, y: number, m: number) => boolean} clear */
function piece(S, kind, h, Q, name, clear) {
  const s = S.begin('fence', name), N = Q.length - 1, up = (/** @type {{ x: number, y: number, z: number }} */ q, /** @type {number} */ d) => /** @type {P3} */ ([q.x, q.y, q.z + d]);
  /** a solid along it, t thick, from z0 to z1 over the ground, a panel its own height @param {number} t @param {number} z1 @param {(i: number) => string} col @param {number} [z0] @param {(i: number) => number} [rise] */
  const solid = (t, z1, col, z0 = -0.5, rise = () => 0) => {
    for (let i = 0; i < N; i++) {
      const a = Q[i], b = Q[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = (-(b.y - a.y) / l) * t / 2, ny = ((b.x - a.x) / l) * t / 2, top = z0 < 0 && kind !== 'h' ? Math.max(a.z, b.z) + z1 : null;
      const foot = [[a, -1], [b, -1], [b, 1], [a, 1]].map(([q, sd]) => ({ q: /** @type {typeof a} */ (q), x: /** @type {any} */ (q).x + nx * /** @type {number} */ (sd), y: /** @type {any} */ (q).y + ny * /** @type {number} */ (sd) }));
      const ring = (/** @type {(q: { z: number }) => number} */ f) => foot.map((e) => /** @type {P3} */ ([e.x, e.y, f(e.q)]));
      S.loft([ring((q) => q.z + z0), ring((q) => (top ?? q.z + z1) + rise(i))], col(i), { cap: shade(col(i), 0.12), bare: z0 < 0 ? 1 : 0 });
    }
  };
  const foot = (/** @type {number} */ t) => { for (let i = 0; i < N; i++) { const a = Q[i], b = Q[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = (-(b.y - a.y) / l) * t, ny = ((b.x - a.x) / l) * t; s.foot.push([[a.x - nx, a.y - ny], [b.x - nx, b.y - ny], [b.x + nx, b.y + ny], [a.x + nx, a.y + ny]]); } };
  if (kind === 's' || kind === 'w') {
    const c = kind === 's' ? BLOCK : WALL, t = kind === 's' ? 0.3 : 0.24;
    foot(0.3); solid(t, h, () => c);
    for (let i = 0; i <= N; i += kind === 's' ? 1 : 2) S.beam(up(Q[i], -0.3), up(Q[i], h + (kind === 's' ? 0.12 : 0.08)), t + 0.22, t + 0.22, shade(c, -0.08));
  } else if (kind === 'h') {
    foot(0.5); solid(1, h, (i) => HEDGE[(i * 7) % 3], -0.3, (i) => (((i * 37) % 11) / 11 - 0.5) * 0.24);
  } else if (kind === 'd') {
    foot(0.15); solid(0.05, h, (i) => BOARD[(i * 5) % 3], 0.05);
    for (const q of Q) S.beam(up(q, -0.3), up(q, h + 0.05), 0.1, 0.1, '#6d5c4b', true, 2.4);
  } else if (kind === 'g') {
    for (let i = 0; i < N; i++) S.beam(up(Q[i], h - 0.16), up(Q[i + 1], h - 0.16), 0.06, 0.3, STEEL);
    for (const q of Q) S.beam(up(q, -0.3), up(q, h), 0.12, 0.12, '#7d7466', true, 2.4);
  } else if (kind === 'r') {
    for (const q of Q) S.beam(up(q, -0.3), up(q, h + 0.08), 0.13, 0.13, RAIL);
    for (let i = 0; i < N; i++) for (const k of [0.92, 0.6, 0.28]) S.beam(up(Q[i], h * k), up(Q[i + 1], h * k), 0.05, 0.1, RAIL, true, h * 0.32);
  } else { // chain-link, or iron bars
    const iron = kind === 'b', c = iron ? IRON : CHAIN;
    for (const q of Q) S.beam(up(q, -0.3), up(q, h + 0.05), iron ? 0.08 : 0.06, iron ? 0.08 : 0.06, c, true, 3);
    for (let i = 0; i < N; i++) {
      const a = Q[i], b = Q[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y), near = !clear((a.x + b.x) / 2, (a.y + b.y) / 2, NEAR);
      for (const k of [h, iron ? 0.18 : 0.06]) S.beam(up(a, k), up(b, k), 0.045, 0.045, c, true, h);
      if (!near) continue;
      if (iron) { const m = Math.max(1, Math.round(l / 0.24)); for (let j = 1; j < m; j++) { const q = { x: a.x + ((b.x - a.x) * j) / m, y: a.y + ((b.y - a.y) * j) / m, z: a.z + ((b.z - a.z) * j) / m }; S.beam(up(q, 0.1), up(q, h), 0.025, 0.025, c, true, 0.24); } }
      else { // (its mesh: wires crossing, as wide apart as still tell it is one)
        const m = Math.max(2, Math.round(l / 0.5)), at = (/** @type {number} */ t, /** @type {number} */ z) => /** @type {P3} */ ([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t + z]);
        const e = h / (l / m); // (cells a fence crosses going up)
        for (let j = -Math.ceil(e); j < m; j++) for (const d of [1, -1]) {
          let t0 = j / m, t1 = (j + e) / m, z0 = 0.06, z1 = h;
          if (t0 < 0) { z0 += (h - z0) * (-t0 / (t1 - t0)); t0 = 0; }
          if (t1 > 1) { z1 = z0 + (z1 - z0) * ((1 - t0) / (t1 - t0)); t1 = 1; }
          if (t1 - t0 > 0.01) S.wire(at(d > 0 ? t0 : 1 - t0, z0), at(d > 0 ? t1 : 1 - t1, z1), 0.012, c, 0.35);
        }
      }
    }
  }
}

/** A solar farm's rows, side by side over its ground along its longest edge, tilted to the noon sun
 * @param {import('./solids.js').Solids} S @param {number} h a row's high edge @param {number[]} c its outline @param {(x: number, y: number) => number} land @param {string} name */
function solar(S, h, c, land, name) {
  /** @type {number[][]} */ const p = []; for (let k = 0; k < c.length; k += 2) p.push([c[k], c[k + 1]]);
  let l = 0, u = [1, 0];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > l) { l = d; u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; } });
  if (u[0] < 0) u = [-u[0], -u[1]]; // (along it, west to east; across it, to the north)
  const Q = p.map(([x, y]) => [x * u[0] + y * u[1], -x * u[1] + y * u[0]]), w1 = Math.max(...Q.map((q) => q[1]));
  S.begin('fence', name).foot.push(/** @type {[number, number][]} */ (p));
  for (let w = Math.min(...Q.map((q) => q[1])) + 1.3; w < w1 - 0.6; w += 2.7) {
    /** @type {number[]} */ const X = []; Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length]; if ((a[1] > w) !== (b[1] > w)) X.push(a[0] + ((b[0] - a[0]) * (w - a[1])) / (b[1] - a[1])); });
    X.sort((a, b) => a - b);
    for (let i = 0; i + 1 < X.length; i += 2) for (let n = Math.max(1, Math.round((X[i + 1] - X[i]) / 9)), j = 0; j < n; j++) {
      const at = (/** @type {number} */ t, /** @type {number} */ e, /** @type {number} */ z) => { const a = X[i] + ((X[i + 1] - X[i]) * t) / n, x = a * u[0] - (w + e) * u[1], y = a * u[1] + (w + e) * u[0]; return /** @type {P3} */ ([x, y, land(x, y) + z]); };
      const q = [at(j, -0.95, h * 0.36), at(j + 1, -0.95, h * 0.36), at(j + 1, 0.85, h), at(j, 0.85, h)];
      S.face(q, (Math.round(w * 10) + j) % 2 ? '#34435c' : '#3b4c68'); S.beam(q[3], q[2], 0.05, 0.05, '#aeb6bb', true, 2.7); S.face(q.slice().reverse(), '#8f9496');
      for (const t of [0.15, 0.5, 0.85]) S.beam(at(j + t, 0.5, -0.2), at(j + t, 0.5, h * 0.86), 0.09, 0.09, '#8d9193', true, 2.6);
    }
  }
}

/** a bench, a picnic table, a flagpole or a memorial's stone, turned to face the course @param {import('./solids.js').Solids} S @param {string} kind @param {number} a @param {P3} o @param {string} name */
function thing(S, kind, a, [x, y, z], name) {
  const f = [Math.cos(a), Math.sin(a)], s = S.begin('fence', name);
  /** a point so far to its side, in front and up @param {number} r @param {number} d @param {number} h @returns {P3} */
  const at = (r, d, h) => [x - f[1] * r + f[0] * d, y + f[0] * r + f[1] * d, z + h];
  if (kind === 'n') {
    S.beam(at(-0.8, 0.05, 0.45), at(0.8, 0.05, 0.45), 0.42, 0.06, '#8b7355'); S.beam(at(-0.8, -0.2, 0.72), at(0.8, -0.2, 0.72), 0.05, 0.3, '#8b7355');
    for (const r of [-0.6, 0.6]) S.beam(at(r, 0, -0.2), at(r, 0, 0.43), 0.08, 0.36, '#55585a');
  } else if (kind === 't') {
    S.beam(at(-0.9, 0, 0.72), at(0.9, 0, 0.72), 0.75, 0.07, '#8b7355');
    for (const d of [-0.68, 0.68]) S.beam(at(-0.9, d, 0.43), at(0.9, d, 0.43), 0.26, 0.06, '#7d674c');
    for (const r of [-0.6, 0.6]) { S.beam(at(r, 0, -0.2), at(r, 0, 0.7), 0.1, 0.5, '#5f5a52'); S.beam(at(r, -0.74, 0.37), at(r, 0.74, 0.37), 0.08, 0.08, '#5f5a52'); }
  } else if (kind === 'F') {
    S.beam(at(0, 0, -0.2), at(0, 0, 9), 0.12, 0.12, '#dcdedd', true); S.beam(at(0, 0, -0.2), at(0, 0, 0.15), 1.1, 1.1, '#b7b3a8');
  } else {
    S.beam(at(-1.2, 0, 0), at(1.2, 0, 0), 1.3, 0.3, '#a9a59c'); S.beam(at(-0.85, 0, 0.95), at(0.85, 0, 0.95), 0.3, 1.6, '#77777a');
    s.foot.push([[-1.2, -0.65], [1.2, -0.65], [1.2, 0.65], [-1.2, 0.65]].map(([r, d]) => /** @type {any} */ (at(r, d, 0).slice(0, 2))));
  }
}
