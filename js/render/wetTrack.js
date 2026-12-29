// @ts-check
// A stadium's track in the rain, on the canvas (a track or a road within a cross country course is drawn in 3D: wetGround.js, and this is to
// look as that does): the rubber goes darker and shines with the sky the flatter it is looked along, with the boards, the stands and the
// runners in it and a few small puddles. No mud, and nothing on a dry day or under a roof.
import { clamp, hashStr, mix, shade } from '../util.js';
import { hash } from './sceneryShared.js';
import { standAt, standKind } from './stadium.js';
import { adCols } from './trackPaint.js';
import { wetness } from './wetGround.js';

/** @typedef {import('./scene.js').Scene} Scene */

/** how wet the track looks, 0 to 1: as all hard ground (wetGround.js) @param {Scene} sc */
export const trackWet = (sc) => (sc.course.track && !sc.course.indoor ? wetness(sc.race.weather) : 0);
/** the surface's color, wet @param {string} col @param {number} w trackWet @param {string} sky @param {number} [k] how much of the sky it shows, 0 near to 1 far off */
export const wetColor = (col, w, sky, k = 0) => (w > 0.02 ? mix(shade(col, -0.24 * w), sky, w * (0.05 + 0.33 * clamp(k, 0, 1))) : col);

/** the sky a wet track shows @param {Scene} sc */
export const wetSky = (sc) => shade(sc.theme.sky[1], -0.5 * (sc.race.weather?.state().dark ?? 0));

/** the colors a track goes through as it gets wet, for the pixel style's palette: with the dry ones only its shine came out brown, as mud
 * @param {Scene} sc @returns {string[]} */
export function wetShades(sc) {
  const col = sc.course.surface, out = [];
  if (!col || !sc.course.track || sc.course.indoor || !sc.race.weather) return [];
  for (const dark of [0.2, 0.4, 0.6]) for (const w of [0.4, 0.7, 1]) for (let k = 0; k <= 4; k++) {
    const sky = shade(sc.theme.sky[1], -0.5 * dark), c = wetColor(col, w, sky, k / 4);
    out.push(c, shade(c, -0.08), mix(c, sky, 0.15));
    if (w === 1) for (const s of [STAND.open, STAND.grand]) out.push(mix(c, s, LAYER), mix(c, s, LAYER * 2), mix(c, s, LAYER * 3));
    if (w === 1 && !k) out.push(poolOf(col, sky));
  }
  return out;
}

/** @typedef {import('./chase.js').ChaseView} View @typedef {import('./chase.js').Frame} Frame @typedef {import('./chase.js').Sample} Sample */

/** what is seen in the ground a stand stands by: its seats and what is over them */
const STAND = { berm: '#6b7f55', bleach: '#9aa1a8', open: '#6a6f78', grand: '#4a4f58' };
/** how much of it one layer of three is */ const LAYER = 0.12;
/** how far off the boards and the stands are still seen in it (m) */ const FAR = 150;

/**
 * What stands by the track, seen in it in the behind view: the boards, then the stand, turned over about their foot, where the track is. Once
 * all of the track is down, under the runners.
 * @param {View} v @param {Frame} F
 */
export function standsBelow(v, F) {
  const { sc } = v, wet = trackWet(sc), { ctx, S, edge } = F;
  if (wet < 0.05) return;
  const boards = adCols(hashStr(sc.course.id) + 3);
  // (only on the track and its apron)
  const clip = new Path2D();
  let any = false;
  for (let j = 0; j + 1 < S.length; j++) {
    const a = S[j], b = S[j + 1], p = [edge(a, -a.hw), edge(b, -b.hw), edge(b, b.hw + 3), edge(a, a.hw + 3)].map((q) => v.proj(...q));
    if (p.some((q) => !q || q.d > FAR + 40)) continue;
    any = true;
    p.forEach((q, i) => { if (q) clip[i ? 'lineTo' : 'moveTo'](q.x, q.y); });
    clip.closePath();
  }
  if (!any) return;
  ctx.save(); ctx.clip(clip);
  /** @type {Map<string, Path2D>} */ const by = new Map();
  /** @param {string} col @param {Sample} a @param {Sample} b @param {number} o0 @param {number} h0 @param {number} o1 @param {number} h1 */
  const put = (col, a, b, o0, h0, o1, h1) => {
    const p = [edge(a, a.hw + o0, -h0), edge(b, b.hw + o0, -h0), edge(b, b.hw + o1, -h1), edge(a, a.hw + o1, -h1)].map((q) => v.proj(...q));
    let P = by.get(col);
    if (!P) by.set(col, (P = new Path2D()));
    if (p.every(Boolean)) { p.forEach((q, i) => { if (q) /** @type {Path2D} */ (P)[i ? 'lineTo' : 'moveTo'](q.x, q.y); }); P.closePath(); }
  };
  for (let j = 0; j + 1 < S.length; j++) {
    const a = S[j], b = S[j + 1];
    if (!a.c || a.c.d > FAR) continue;
    const lp = v.lapPos(a.s), st = standAt(sc.course, lp), kind = st ? standKind(st) : 'none';
    // (clearest at its foot: a third of it three times over, the next twice; one path each, or they'd be one shape)
    if (st) for (let i = 1; i <= 3; i++) put(`${i}${STAND[/** @type {'open'} */ (kind)] ?? STAND.open}`, a, b, 3.5, 1, 3.5 + (st[2] * i) / 3, 1 + ((st[3] - 1 + (kind === 'grand' ? 5 : 0)) * i) / 3);
    for (let i = 1; i <= 3; i++) put(`${i}${boards[Math.floor(lp / 5.5) % 4]}`, a, b, 3.5, 0, 3.5, 1);
  }
  ctx.globalAlpha = LAYER * wet;
  for (const [col, P] of by) { ctx.fillStyle = col.slice(1); ctx.fill(P); }
  ctx.restore();
}

/** water standing on it: a gray sky's, a little of what is under it @param {string} col @param {string} sky */
const poolOf = (col, sky) => mix(mix(col, '#6f747a', 0.72), sky, 0.4);
/** A spot of standing water for each so many meters of the lap (m), and how near they are drawn. */ const EACH = 7, SEEN = 60;
/** The few puddles on it, small and flat, where they lay the lap before. @param {View} v @param {Frame} F */
export function puddles(v, F) {
  const { sc } = v, w = clamp((trackWet(sc) - 0.45) * 2.2, 0, 1), { ctx, cs, edge } = F;
  if (w <= 0) return;
  const P = new Path2D(), n = Math.round(v.lap / EACH);
  for (let k = Math.ceil((cs - 2) / EACH); k * EACH < cs + SEEN; k++) {
    const id = ((k % n) + n) % n;
    if (hash(id, 311) > 0.62) continue;
    const s = (k + hash(id, 312) * 0.8) * EACH, hw = v.hw(s), q = { a: { ...v.at(s) }, z: v.z(s), s }, off = (hash(id, 313) * 1.7 - 0.85) * hw;
    const long = (0.45 + hash(id, 314) * 0.7) * w, wide = (0.2 + hash(id, 315) * 0.28) * w;
    const pts = [];
    for (let i = 0; i < 12; i++) {
      const t = (i * Math.PI) / 6, r = 0.75 + 0.45 * hash(id * 12 + i, 316), al = Math.cos(t) * long * r;
      const [x, y, z] = edge(q, off + Math.sin(t) * wide * r, 0.03), p = v.proj(x + q.a.tx * al, y + q.a.ty * al, z);
      if (!p) break;
      pts.push(p);
    }
    if (pts.length < 12) continue;
    pts.forEach((p, i) => P[i ? 'lineTo' : 'moveTo'](p.x, p.y));
    P.closePath();
  }
  ctx.fillStyle = poolOf(sc.course.surface ?? '#b5523b', wetSky(sc)); ctx.fill(P);
}
