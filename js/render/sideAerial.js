// The side view's ground where the venue has a map of it (js/data/aerials.js): the field behind and
// in front of the course in the colors of what the map has there (a lawn, a parking lot, the stadium's
// track, a roof's concrete edge), a raised field up on its bank, and the buildings behind as fronts.
// Without it the side view's background was the same dry field everywhere, whatever stood there.

import { clamp, shade, mix } from '../util.js';
import { GROUND_COL } from './aerialWorld.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */

const SHOWN = new Set(['lawn', 'asphalt', 'concrete', 'roof', 'track', 'sand', 'water']);
const DIRT = '#c4a274', DL = 1.5; // meters a row across

/** the buildings yet to come in, each once it is out of the picture (none in it yet: all of them) @type {WeakMap<object, Set<unknown>>} */
const LATE = new WeakMap();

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
  const m0 = Math.floor(s0) - 1, m1 = Math.ceil(s1) + 1;
  // which side the far field is on: the side view looks across the course from its left
  const far = 1;
  /** @type {Map<string, { m: number, l: number, n: number, up: number }[]>} */
  const runs = new Map();
  const at = [];
  for (let m = m0; m <= m1; m++) at.push(cv.at(clamp(m, 0, D)));
  for (let l = -12; l < top; l += DL) {
    /** @type {{ m: number, l: number, n: number, up: number, col: string } | null} */ let run = null;
    for (let m = m0; m <= m1; m++) {
      const w = tr.widthAt(clamp(m, 0, D));
      if (l > -0.6 && l < w + 0.4) { run = null; continue; } // the course itself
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
    const x0 = sc.sx(r.m) - 0.5, x1 = sc.sx(r.m + r.n) + 0.5;
    const hz = clamp((r.l - 6) / (top - 6), 0, 1) * 0.3; // the haze the far field gets
    ctx.fillStyle = mix(r.col, sc.theme.sky[1], hz);
    ctx.beginPath();
    ctx.moveTo(x0, yAt(r.m, r.l, r.up)); ctx.lineTo(x1, yAt(r.m + r.n, r.l, r.up));
    ctx.lineTo(x1, yAt(r.m + r.n, r.l + DL, r.up) - 0.5); ctx.lineTo(x0, yAt(r.m, r.l + DL, r.up) - 0.5);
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

/**
 * The buildings behind the course, each as the face it shows across the field: where its footprint lies on the far
 * side, out to the back of the picture. @param {Scene} sc @param {number} s0 @param {number} s1
 * @returns {import('./sideView.js').BackItem[]}
 */
export function sideBuildings(sc, s0, s1) {
  const M = mapOf(sc);
  if (!M) return [];
  // (which of them stand is known once the whole view from behind is made: if that is with the race on, each waits till it's out of the picture)
  if (!M.cv.ready) { if ((sc.race?.t ?? 0) > 0) LATE.set(M.cv, new Set()); return []; }
  const { cv } = M, tr = sc.track, D = tr.D, top = sc.topDepth, out = [];
  const m0 = Math.floor(s0) - 40, m1 = Math.ceil(s1) + 40;
  const pts = [];
  for (let m = m0; m <= m1; m += 2) pts.push({ m, a: cv.at(clamp(m, 0, D)) });
  const wait = LATE.get(cv), seen = new Set();
  if (wait && !wait.size) for (const b of cv.blocks) wait.add(b);
  for (const b of cv.blocks) {
    // each corner as (meter of course, meters across to the far side)
    let sA = Infinity, sB = -Infinity, near = Infinity, ok = true;
    for (const [x, y] of b.pts) {
      let best = null, bd = Infinity;
      for (const q of pts) { const d = Math.hypot(q.a.x - x, q.a.y - y); if (d < bd) { bd = d; best = q; } }
      if (!best || bd > top + 30) { ok = false; break; }
      const off = (x - best.a.x) * best.a.ty - (y - best.a.y) * best.a.tx; // right of the course
      const along = (x - best.a.x) * best.a.tx + (y - best.a.y) * best.a.ty;
      if (off < 0) { ok = false; break; } // on the near side: out of the picture
      const s = best.m + along, l = off + tr.widthAt(clamp(best.m, 0, D)) / 2;
      sA = Math.min(sA, s); sB = Math.max(sB, s); near = Math.min(near, l);
    }
    if (!ok || sB < s0 - 5 || sA > s1 + 5 || near > top) continue;
    if (wait?.has(b)) { seen.add(b); continue; }
    const h = b.h, col = shade('#bfb4a2', ((Math.round(b.cx * 7.31 + b.cy * 3.17) % 5) - 2) * 0.05);
    out.push({ s: (sA + sB) / 2, d: near, draw: (/** @type {Scene} */ S, /** @type {Ctx} */ ctx) => {
      const x0 = S.sx(sA), x1 = S.sx(sB), y0 = S.ly(sA, near), y1 = S.ly(sB, near), k = S.depthScale(S.vd(sA, near));
      const hp = h * S.ppm * k * 0.8;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - hp); ctx.lineTo(x0, y0 - hp); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(col, 0.12); // the cornice
      ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1) - hp, Math.abs(x1 - x0), Math.max(1, hp * 0.06));
      const floors = Math.max(1, Math.round(h / 3.8)), bays = Math.max(1, Math.round(Math.abs(x1 - x0) / (3.5 * S.ppm * k)));
      ctx.fillStyle = '#4a5561';
      for (let f = 0; f < floors; f++) for (let j = 0; j < bays; j++) {
        const u0 = (j + 0.2) / bays, u1 = (j + 0.8) / bays, t0 = (f + 0.3) / floors, t1 = (f + 0.75) / floors;
        const ya = y0 + (y1 - y0) * u0, yb = y0 + (y1 - y0) * u1;
        ctx.beginPath();
        ctx.moveTo(x0 + (x1 - x0) * u0, ya - hp * t0); ctx.lineTo(x0 + (x1 - x0) * u1, yb - hp * t0);
        ctx.lineTo(x0 + (x1 - x0) * u1, yb - hp * t1); ctx.lineTo(x0 + (x1 - x0) * u0, ya - hp * t1); ctx.closePath(); ctx.fill();
      }
    } });
  }
  if (wait) { if (seen.size) LATE.set(cv, seen); else LATE.delete(cv); }
  return out;
}
