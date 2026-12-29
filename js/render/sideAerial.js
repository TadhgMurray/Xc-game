// The side view's ground where the venue has a map of it (js/data/aerials.js): the field behind and
// in front of the course in the colors of what the map has there (a lawn, a parking lot, the stadium's
// track, a roof's concrete edge) and a raised field up on its bank. (The buildings: sideBuilt.js.)
// Without it the side view's background was the same dry field everywhere, whatever stood there.

import { groundTop } from './sideScenery.js';
import { clamp, shade, mix } from '../util.js';
import { GROUND_COL } from './aerialWorld.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */

const SHOWN = new Set(['lawn', 'asphalt', 'concrete', 'roof', 'track', 'sand', 'water']);
const DIRT = '#c4a274', DL = 1.5; // meters a row across

/** the venue's map in the behind view's world, once that view has it (lawnSteps, before the first picture) @param {Scene} sc */
function mapOf(sc) {
  const cv = sc.chase, aw = cv?.ready ? cv.scn?.aerial : cv?.lawn;
  return cv && aw ? { cv, aw } : null;
}

/**
 * The ground beside the course by the map, row by row out from the course: runs of one kind along each row as one
 * shape. @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1
 */
export function sideMapGround(sc, ctx, s0, s1) {
  const M = mapOf(sc);
  if (!M) return;
  const { cv, aw } = M, tr = sc.track, D = tr.D, top = sc.topDepth, lift = cv.fieldLift, fk = cv.fieldKind;
  const m0 = Math.floor(s0 - sc.wide) - 1, m1 = Math.ceil(s1 + sc.wide) + 1;
  // which side the far field is on: the side view looks across the course from its left
  const far = 1;
  /** @type {Map<string, { m: number, l: number, n: number, up: number }[]>} */
  const runs = new Map();
  const at = [];
  for (let m = m0; m <= m1; m++) at.push(cv.at(clamp(m, 0, D)));
  const tops = at.map((_, i) => groundTop(sc, m0 + i));
  for (let l = -12; l < top; l += DL) {
    /** @type {{ m: number, l: number, n: number, up: number, col: string } | null} */ let run = null;
    for (let m = m0; m <= m1; m++) {
      const w = tr.widthAt(clamp(m, 0, D));
      if ((l > -0.6 && l < w + 0.4) || (l > w && sc.ly(m, l + DL) < tops[m - m0])) { run = null; continue; } // the course itself, or past the field's far edge
      const off = far * (l + DL / 2 - w / 2), [x, y] = cv.side(at[m - m0], off), q = aw.index(x, y);
      let col = null, up = 0;
      if (q >= 0) {
        const g = aw.kind(x, y) ?? 'dry';
        up = lift ? lift[q] : 0;
        if (fk && fk[q] === 99) col = DIRT;
        else if (SHOWN.has(g)) col = g === 'roof' ? GROUND_COL.concrete ?? null : GROUND_COL[g] ?? null;
        if (col && g === 'lawn') col = shade(col, (Math.floor(m / 5) & 1) ? 0.04 : -0.02); // mown in stripes
      }
      if (!col) { run = null; continue; }
      if (run && run.col === col && run.up === up && run.m + run.n === m) { run.n++; continue; }
      run = { m, l, n: 1, up, col };
      const k = col;
      (runs.get(k) ?? runs.set(k, []).get(k))?.push(run);
    }
  }
  // far rows first: a raised field's top covers the rows behind it
  const all = [...runs.entries()].flatMap(([col, rs]) => rs.map((r) => ({ ...r, col })));
  all.sort((a, b) => b.l - a.l);
  const yAt = (/** @type {number} */ s, /** @type {number} */ l, /** @type {number} */ up) => sc.ly(s, l) - up * sc.ppm * 0.55;
  for (const r of all) {
    const x0 = sc.px(r.m, r.l) - 0.5, x1 = sc.px(r.m + r.n, r.l) + 0.5, X0 = sc.px(r.m, r.l + DL) - 0.5, X1 = sc.px(r.m + r.n, r.l + DL) + 0.5;
    const hz = clamp((r.l - 6) / (top - 6), 0, 1) * 0.3; // the haze the far field gets
    ctx.fillStyle = mix(r.col, sc.theme.sky[1], hz);
    ctx.beginPath();
    ctx.moveTo(x0, yAt(r.m, r.l, r.up)); ctx.lineTo(x1, yAt(r.m + r.n, r.l, r.up));
    ctx.lineTo(X1, yAt(r.m + r.n, r.l + DL, r.up) - 0.5); ctx.lineTo(X0, yAt(r.m, r.l + DL, r.up) - 0.5);
    ctx.closePath(); ctx.fill();
    // a raised field's bank, where the row in front of it is lower
    if (r.up > 0) {
      const lb = r.l, yTop = yAt(r.m, lb, r.up), yFoot = sc.ly(r.m, lb), yTop1 = yAt(r.m + r.n, lb, r.up), yFoot1 = sc.ly(r.m + r.n, lb);
      const front = all.some((o) => o.up >= r.up && Math.abs(o.l + DL - lb) < 0.01 && o.m < r.m + r.n && o.m + o.n > r.m);
      if (!front) {
        ctx.fillStyle = mix(mix(shade(GROUND_COL.lawn ?? DIRT, -0.15), DIRT, 0.5), sc.theme.sky[1], hz);
        ctx.beginPath(); ctx.moveTo(x0, yTop); ctx.lineTo(x1, yTop1); ctx.lineTo(x1, yFoot1); ctx.lineTo(x0, yFoot); ctx.closePath();
        ctx.fill();
      }
    }
  }
}
