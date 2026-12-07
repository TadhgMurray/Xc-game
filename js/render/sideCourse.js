// The course surface in the cross country side view: grass outside the trail where a start
// field or a funnel widens it, mown stripes, the running line trampled pale and worn to earth on
// climbs and bends, churned to dark wet mud with shine, footprints and water in the ruts, and on
// trails grass creeping in at the edges, a packed centre, roots in the woods. And puddles.

import { clamp, lerp, mix, shade, rgba } from '../util.js';
import { TAU, hash, vn } from './sceneryShared.js';

/** @typedef {import('./sideScenery.js').XcScene} XcScene */
/** @typedef {import('./sceneryShared.js').SceneTrack} SceneTrack */
/**
 * A metre of the course: position, width, the running line, terrain, mud and wear, grade,
 * whether a start field or funnel widens a trail here, and the trail's own width.
 * @typedef {{ s: number, w: number, lc: number, t: string, mud: number, k: number, g: number, wide: boolean,
 *   nat: number }} Pt
 */
/** @typedef {(p: Pt) => number} Side */
/**
 * What the course painters share: a band between lateral offsets lo(p) and hi(p), skipping
 * where hi <= lo; how wet it is now; half the running line's width.
 * @typedef {{ sc: XcScene, ctx: CanvasRenderingContext2D, pts: Pt[], wetNow: number,
 *   band: (fill: string | CanvasPattern, lo: Side, hi: Side) => void, hw: Side }} Surface
 */

const TRAILS = new Set(['dirt', 'woods', 'gravel', 'sand', 'mud']);
// Rough heath and hill pasture (Holyrood, Parliament Hill, the Basque hills) isn't mown in stripes.
const ROUGH = new Set(['holyrood', 'parliament', 'elgoibar', 'italica', 'bathurst', 'crystal']);
/**
 * Is this stretch mown? Open grass is; the rough beside trails and in the woods isn't. @param {XcScene} sc
 * @param {number} s
 */
export const mown = (sc,
    s) => !ROUGH.has(sc.course.id) && sc.track.terr[sc.track.idx(clamp(s, 0, sc.track.D))] === 'grass';
const OFF = 1e9; // a band edge that leaves a metre out
/** The line most runners take: wanders a little across the course. @param {number} s @param {number} w */
export const lineC = (s, w) => w * 0.5 + (vn(s / 27, 401) - 0.5) * Math.min(w * 0.35, 5);
/**
 * On ground with mud lines (sim/mudLines.js) the line moves over to where the field has cut it
 * up, as the race goes on, and mud is the going on it; firm is the going beside it.
 * @param {SceneTrack} tr @param {number} m @param {number} w @param {number} i
 */
export function lineAt(tr, m, w, i) {
  const g = tr.goingAt(i), lc = lineC(m, w);
  if (!g) {
    const mud = tr.mudAt(i);
    return { lc, mud, firm: mud, k: 0 };
  }
  return { lc: g.o === null ? lc : lerp(lc, clamp(w / 2 + g.o, 0.6, w - 0.6), clamp(g.k * 2.5, 0, 1)), mud: g.rut,
      firm: g.firm, k: g.k };
}

/**
 * Over the course surface (after its colour and texture, before the ruts, puddles and leaves).
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number} a @param {number} b
 */
export function sideCourse(sc, ctx, a, b) {
  const tr = sc.track, D = tr.D, st = sc.race.weather?.state();
  let now = 0;
  if (st) now = st.rain * 0.6;
  else if (sc.wet) now = 0.4;
  /** @type {Pt[]} */
  const pts = [];
  for (let m = a - 1; m <= b + 1; m++) {
    const sm = clamp(m, 0, D), i = tr.idx(sm), w = tr.widthAt(sm), t = tr.terr[i];
    const nat = sc.course.s[tr.sec[i]][4], ln = lineAt(tr, m, w, i); // the trail's natural width here
    pts.push({ s: m, w, lc: ln.lc, t, mud: ln.mud, k: ln.k, g: tr.grade[i],
        wide: TRAILS.has(t) && t !== 'mud' && w > nat + 3, nat });
  }
  /** @type {Surface} */
  const C = {
    sc, ctx, pts, wetNow: clamp(tr.wet * 1.1 + now, 0, 1),
    band: (fill, lo, hi) => band(C, fill, lo, hi),
    hw: (p) => Math.min(p.w * 0.5, 0.9 + p.w * 0.04),
  };
  if (pts.some((p) => p.wide)) widened(C);
  stripes(C);
  runningLine(C);
  trails(C);
  if (pts.some((p) => p.mud > 0.42)) mud(C);
}
/** @param {Surface} C @param {string | CanvasPattern} fill @param {Side} lo @param {Side} hi */
function band({ sc, ctx, pts }, fill, lo, hi) {
  ctx.fillStyle = fill; ctx.beginPath();
  /** @type {{ s: number, lo: number, hi: number }[]} */
  let run = [];
  const flush = () => {
    if (run.length > 1) {
      ctx.moveTo(sc.sx(run[0].s), sc.ly(run[0].s, run[0].hi));
      for (const p of run) ctx.lineTo(sc.sx(p.s), sc.ly(p.s, p.hi));
      for (let j = run.length - 1; j >= 0; j--) ctx.lineTo(sc.sx(run[j].s), sc.ly(run[j].s, run[j].lo));
      ctx.closePath();
    }
    run = [];
  };
  for (const p of pts) {
    const l0 = clamp(lo(p), 0, p.w), l1 = clamp(hi(p), 0, p.w);
    if (l1 - l0 > 0.02) run.push({ s: p.s, lo: l0, hi: l1 }); else flush();
  }
  flush(); ctx.fill();
}
/**
 * The band lo..hi only where `on` holds.
 * @param {Surface} C @param {string | CanvasPattern} fill @param {(p: Pt) => boolean} on @param {[Side, Side]} edges
 */
function bandWhere(C, fill, on, [lo, hi]) {
  C.band(fill, (p) => (on(p) ? lo(p) : OFF), (p) => (on(p) ? hi(p) : -1));
}
/** A start field or funnel that widens a trail: grass either side of the trail itself. @param {Surface} C */
function widened(C) {
  const { sc } = C, th = sc.theme, ppm = sc.ppm, wide = (/** @type {Pt} */ p) => p.wide;
  const all = /** @type {[Side, Side]} */ ([() => 0, (p) => p.w]);
  bandWhere(C, th.grass, wide, all);
  if (sc.tex) {
    sc.tex.grass.setTransform(new DOMMatrix().translate(-((sc.camS * ppm) % 192), 0).scale(clamp(ppm / 24, 0.6, 1.4)));
    bandWhere(C, sc.tex.grass, wide, all);
  }
  const half = (/** @type {Pt} */ p) => p.nat * 0.5 * (0.85 + 0.3 * vn(p.s / 4, 411));
  bandWhere(C, rgba(mix(th.grass, th.dirt, 0.45), 0.6), wide,
      [(p) => p.lc - half(p) - 0.6, (p) => p.lc + half(p) + 0.6]);
  /** @type {[Side, Side]} */
  const trail = [(p) => p.lc - half(p), (p) => p.lc + half(p)];
  bandWhere(C, th.dirt, wide, trail);
  if (sc.tex) bandWhere(C, sc.tex.dirt, wide, trail);
}
/** Mown stripes on the grass: the stripe that crosses each metre, sampled across it. @param {Surface} C */
function stripes({ sc, ctx, pts }) {
  const B = 4.5, T = 0.85, n = 6, ppm = sc.ppm;
  ctx.fillStyle = rgba(mix(sc.theme.grass, '#eef3b8', 0.45), sc.side.real ? 0.08 : 0.11);
  ctx.beginPath();
  for (const p of pts) {
    if (p.t !== 'grass' || p.w < 6 || !mown(sc, p.s)) continue;
    for (let j = 0; j < n; j++) {
      const l = ((j + 0.5) / n) * p.w, k = Math.floor((p.s - l * T) / B);
      if (k & 1) continue;
      const y0 = sc.ly(p.s, (j / n) * p.w), y1 = sc.ly(p.s, ((j + 1) / n) * p.w);
      ctx.rect(sc.sx(p.s) - 0.5, y1, ppm + 1, y0 - y1);
    }
  }
  ctx.fill();
}
/**
 * The running line on grass: trampled flat and paler (on a wide field a second line where part
 * of the field ran), worn to earth on the climbs and where it's soft, darker when it's wet.
 * @param {Surface} C
 */
function runningLine(C) {
  const { sc, hw } = C, th = sc.theme, D = sc.track.D;
  const onGrass = (/** @type {Pt} */ p) => p.t === 'grass' && !p.wide;
  const heavy = (/** @type {Pt} */ p) => (p.s < 90 ? 0.25 : 0) + (D - p.s < 80 ? 0.25 : 0);
  const earth = (/** @type {Pt} */ p) => clamp((Math.abs(p.g) - 0.03) * 8, 0, 0.7) + clamp((p.mud - 0.18) * 1.7, 0,
      1) + heavy(p) + p.k * 0.4;
  const trample = rgba(mix(th.grass, '#dcd3a0', 0.6), sc.side.real ? 0.26 : 0.3);
  bandWhere(C, trample, onGrass,
      [(p) => p.lc - hw(p) * (1.25 + 0.35 * vn(p.s / 5, 421)), (p) => p.lc + hw(p) * (1.25 + 0.35 * vn(p.s / 6, 422))]);
  bandWhere(C, trample, onGrass, [(p) => p.lc - hw(p) * 0.7, (p) => p.lc + hw(p) * 0.75]);
  const l2 = (/** @type {Pt} */ p) => p.w * (0.2 + 0.12 * vn(p.s / 31, 425));
  bandWhere(C, trample, (p) => p.t === 'grass' && p.w > 14,
    [(p) => l2(p) - hw(p) * 0.6 * vn(p.s / 9, 426), (p) => l2(p) + hw(p) * 0.6 * vn(p.s / 9, 426)]);
  /** @param {Pt} p @param {number} k */
  const eHalf = (p, k) => hw(p) * clamp(earth(p), 0, 1) * clamp(vn(p.s / 6, 430) * 1.8 - 0.35 + earth(p) * 0.5, 0,
      1) * (0.55 + 0.6 * vn(p.s / 2.6, 431 + k));
  const ec = mix(mix(th.dirt, '#4a3828', 0.25), mix(th.dirt, '#2b1f15', 0.55), C.wetNow);
  bandWhere(C, rgba(ec, 0.55), (p) => onGrass(p) && earth(p) > 0.15,
      [(p) => p.lc - eHalf(p, 0) * 1.25, (p) => p.lc + eHalf(p, 1) * 1.25]);
  bandWhere(C, rgba(ec, 0.85), (p) => onGrass(p) && earth(p) > 0.25,
      [(p) => p.lc - eHalf(p, 0) * 0.8, (p) => p.lc + eHalf(p, 1) * 0.8]);
}
/**
 * Trails: patches of paler dust and darker damp soil, grass creeping in over the edges, a packed
 * line down the middle, blades along the edges, roots in the woods and stones on the dry ones.
 * @param {Surface} C
 */
function trails(C) {
  const { sc, ctx, pts } = C, th = sc.theme, ppm = sc.ppm;
  soilPatches(C);
  const fringe = rgba(mix(th.rough, th.grass, 0.5), 0.92);
  const edged = (/** @type {Pt} */ p) => TRAILS.has(p.t) && p.t !== 'mud' && !p.wide;
  const fr = (/** @type {Pt} */ p, /** @type {number} */ salt) => 0.12 + 0.4 * vn(p.s / 1.7, salt) + 0.25 * vn(p.s / 7,
      salt + 1);
  bandWhere(C, fringe, edged, [() => 0, (p) => fr(p, 441)]);
  bandWhere(C, fringe, edged, [(p) => p.w - fr(p, 443), (p) => p.w]);
  bandWhere(C, rgba(shade(th.dirt, -0.35), 0.12 + C.wetNow * 0.1), (p) => TRAILS.has(p.t) && !p.wide,
      [(p) => p.lc - p.w * 0.18, (p) => p.lc + p.w * 0.2]);
  ctx.strokeStyle = rgba(shade(th.rough, -0.15), 0.8); ctx.lineWidth = Math.max(1, ppm * 0.03);
  ctx.beginPath();
  for (const p of pts) {
    if (!edged(p)) continue;
    for (let j = 0; j < 4; j++) {
      const l = j & 1 ? p.w - fr(p, 443) : fr(p, 441), x = sc.sx(p.s + j * 0.25 + hash(p.s * 4 + j, 451) * 0.2);
      const y = sc.ly(p.s, l), hh = ppm * (0.08 + hash(p.s * 4 + j, 452) * 0.1);
      ctx.moveTo(x, y + 1); ctx.lineTo(x + hh * 0.3, y - hh);
    }
  }
  ctx.stroke();
  for (const p of pts) if (p.t === 'woods' && hash(p.s, 461) < 0.16) root(C, p);
  stones(C);
}
/** Patches of paler dust and darker damp soil along the trails. @param {Surface} C */
function soilPatches({ sc, ctx, pts }) {
  const ppm = sc.ppm, soil = sc.side.soil;
  for (const p of pts) {
    if (!TRAILS.has(p.t) || p.wide || (p.s & 1)) continue;
    const k = p.s * 3, spr = soil[Math.floor(hash(k, 455) * (p.mud > 0.5 ? 3 : 2))];
    const l = p.w * (0.3 + hash(k, 456) * 0.4), sw = (1.5 + hash(k, 457) * 2.5) * ppm;
    const sh = Math.min(p.w * 0.45, 0.8 + hash(k, 458)) * sc.dpm;
    ctx.drawImage(spr, sc.sx(p.s + hash(k, 459) * 2) - sw / 2, sc.ly(p.s, l) - sh / 2, sw, sh);
  }
}
/** Stones on the dry dirt and gravel trails. @param {Surface} C */
function stones({ sc, ctx, pts }) {
  const ppm = sc.ppm;
  ctx.fillStyle = rgba(mix(sc.theme.dirt, '#e8e2d4', 0.45), 0.55);
  ctx.beginPath();
  for (const p of pts) {
    if ((p.t !== 'dirt' && p.t !== 'gravel') || p.wide || p.mud > 0.5) continue;
    for (let j = 0; j < 3; j++) {
      const k = p.s * 3 + j, x = sc.sx(p.s + hash(k, 471)), y = sc.ly(p.s, hash(k, 472) * p.w);
      const r = Math.max(0.8, ppm * (0.025 + hash(k, 473) * 0.03));
      ctx.moveTo(x + r, y); ctx.ellipse(x, y, r, r * 0.6, 0, 0, TAU);
    }
  }
  ctx.fill();
}
/** A root across a woodland trail, lit along its top. @param {Surface} C @param {Pt} p */
function root({ sc, ctx }, p) {
  const ppm = sc.ppm, far = hash(p.s, 462) < 0.6, l0 = far ? p.w - 0.15 : 0.15;
  const l1 = far ? p.w * (0.45 + hash(p.s, 463) * 0.3) : p.w * (0.25 + hash(p.s, 463) * 0.25);
  const x0 = sc.sx(p.s), y0 = sc.ly(p.s, l0), x1 = sc.sx(p.s + 0.3 + hash(p.s, 464) * 0.5), y1 = sc.ly(p.s, l1);
  const bend = ppm * (hash(p.s, 465) - 0.5) * 0.5;
  for (const [col, wd, dy] of /** @type {const} */ ([['rgba(58,42,28,0.6)', 0.045, 0],
      ['rgba(170,140,100,0.3)', 0.018, 1]])) {
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, ppm * wd);
    ctx.beginPath();
    ctx.moveTo(x0, y0 - dy);
    ctx.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2 - dy, x1, y1 - dy);
    ctx.stroke();
  }
}
/**
 * Mud: churned dark along the line, footprints (dark dents with a lit back edge), a wet shine
 * and water lying in the ruts.
 * @param {Surface} C
 */
function mud(C) {
  const { sc, ctx, pts, hw, wetNow } = C, th = sc.theme, ppm = sc.ppm;
  const muddy = (/** @type {Pt} */ p) => p.mud > 0.42 && !p.wide;
  const core = (/** @type {Pt} */ p) => (p.t === 'mud' || TRAILS.has(p.t) ? p.w * 0.36 : hw(p) * 0.9)
    * clamp((p.mud - 0.35) * 2.2, 0, 1) * (0.7 + 0.5 * vn(p.s / 3.1, 481));
  bandWhere(C, rgba(mix(th.dirt, '#21170f', 0.62), 0.42 + wetNow * 0.25), muddy,
      [(p) => p.lc - core(p), (p) => p.lc + core(p)]);
  ctx.fillStyle = 'rgba(24,16,10,0.4)'; ctx.beginPath();
  const prints = [];
  for (const p of pts) {
    if (!muddy(p)) continue;
    const c = core(p) + 0.3;
    for (let j = 0; j < 7; j++) {
      const k = p.s * 7 + j, x = sc.sx(p.s + hash(k, 491)), y = sc.ly(p.s, p.lc + (hash(k, 492) - 0.5) * 2 * c);
      const rx = Math.max(1.2, ppm * 0.11), ry = Math.max(0.8, ppm * 0.03);
      ctx.moveTo(x + rx, y); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); prints.push(x, y, rx, ry);
    }
  }
  ctx.fill();
  ctx.fillStyle = rgba(mix(th.sky[1], '#ffffff', 0.3), 0.12 + wetNow * 0.2); ctx.beginPath();
  for (let j = 0; j < prints.length; j += 4) {
    const x = prints[j], y = prints[j + 1] - prints[j + 3] * 0.9, rx = prints[j + 2] * 0.8;
    const ry = Math.max(0.6, prints[j + 3] * 0.45);
    ctx.moveTo(x + rx, y); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  }
  ctx.fill();
  if (wetNow <= 0.08) return;
  const sky = mix(th.sky[1], '#ffffff', 0.35); // shine: the sky caught in a wet surface, as short level streaks
  for (const [a, wd, n0] of [[0.1 + wetNow * 0.12, 2.2, 0], [0.2 + wetNow * 0.3, 0.9, 1]]) {
    ctx.fillStyle = rgba(sky, a); ctx.beginPath();
    for (const p of pts) if (p.mud >= 0.38 && !p.wide) shine(C, p, [Math.max(core(p), p.w * 0.35), wd, n0]);
    ctx.fill();
  }
  ruts(C);
}
/**
 * Streaks of shine on one metre, out to `reach` either side of the line.
 * @param {Surface} C @param {Pt} p @param {[number, number, number]} o reach, streak height, first streak
 */
function shine({ sc, ctx, wetNow }, p, [reach, wd, n0]) {
  const ppm = sc.ppm, nS = Math.round(1 + p.mud * 2.2 * wetNow);
  for (let j = n0; j < nS; j++) {
    const k = p.s * 9 + j;
    if (hash(k, 504) > 0.75) continue;
    const l = clamp(p.lc + (hash(k, 501) - 0.5) * 2 * reach, 0.1, p.w - 0.1);
    const len = ppm * (0.1 + Math.pow(hash(k, 503), 2) * 1.1);
    const x = sc.sx(p.s + hash(k, 502)), y = sc.ly(p.s, l), ry = Math.max(0.5, ppm * 0.012 * wd);
    ctx.moveTo(x + len, y); ctx.ellipse(x + len / 2, y, len / 2, ry, 0, 0, TAU);
  }
}
/** Water standing in the ruts (the ruts drawn by the scene follow these same lines). @param {Surface} C */
function ruts({ sc, ctx, pts, wetNow }) {
  ctx.strokeStyle = rgba(mix(sc.theme.sky[1], '#c9d6df', 0.4), 0.25 + wetNow * 0.35);
  ctx.lineWidth = Math.max(1, sc.ppm * 0.05);
  ctx.beginPath();
  for (const p of pts) {
    if (p.mud < 0.55 || p.wide) continue;
    const nR = Math.max(2, Math.round(p.w / 1.8));
    for (let r = 0; r < nR; r++) {
      if (hash(Math.floor(p.s / 3) * 7 + r, 58) < 0.35 || hash(Math.floor(p.s / 2) * 11 + r,
          511) > 0.35 + wetNow * 0.3) continue;
      const lr = (/** @type {number} */ k) => ((r + 0.5) / nR) * p.w
        + Math.sin(k * 0.09 + r * 2.1) * 0.45 + Math.sin(k * 0.031 + r) * 0.3;
      const l0 = lr(p.s), l1 = lr(p.s + 1);
      if (l0 > p.w - 0.3 || l0 < 0.3) continue;
      ctx.moveTo(sc.sx(p.s), sc.ly(p.s, l0) - 0.5); ctx.lineTo(sc.sx(p.s + 1), sc.ly(p.s + 1, l1) - 0.5);
    }
  }
  ctx.stroke();
  ctx.lineCap = 'butt';
}

/**
 * A puddle at x, y (screen), rx by ry: an irregular pool with a dark wet rim, the sky in the
 * water (paler at the far edge) and rings spreading on it while it rains.
 * @param {import('./scene.js').Scene} sc @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y
 * @param {number} rx @param {number} ry @param {number} n @param {number} [rain]
 */
// eslint-disable-next-line max-params -- the call shape scene.js uses
export function drawPuddle(sc, ctx, x, y, rx, ry, n, rain = 0) {
  const th = sc.theme, u = hash(n, 521), v = hash(n, 526);
  ry *= 0.7;
  /**
   * a few overlapping pools: never a clean oval @param {number} cx @param {number} cy @param {number} ax
   * @param {number} ay
   */
  const blob = (cx, cy, ax, ay) => {
    ctx.beginPath(); ctx.ellipse(cx, cy, ax * 0.7, ay, 0, 0, TAU);
    ctx.moveTo(cx + ax * (0.25 + u * 0.3) + ax * 0.5, cy - ay * 0.2);
    ctx.ellipse(cx + ax * (0.25 + u * 0.3), cy - ay * 0.2, ax * 0.5, ay * 0.7, 0, 0, TAU);
    ctx.moveTo(cx - ax * (0.25 + v * 0.3) + ax * 0.45, cy + ay * 0.15);
    ctx.ellipse(cx - ax * (0.25 + v * 0.3), cy + ay * 0.15, ax * 0.45, ay * 0.65, 0, 0, TAU);
  };
  ctx.fillStyle = 'rgba(30,21,14,0.4)'; blob(x, y + ry * 0.35, rx * 1.06, ry * 1.15); ctx.fill(); // the wet near bank
  const g = ctx.createLinearGradient(0, y - ry, 0, y + ry);
  g.addColorStop(0, rgba(mix(th.sky[1], '#8a8f88', 0.2), 0.75));
  g.addColorStop(1, rgba(mix(th.sky[0], '#2a323a', 0.5), 0.7));
  ctx.fillStyle = g; blob(x, y, rx, ry); ctx.fill();
  if (rain <= 0.05) return;
  ctx.strokeStyle = `rgba(235,242,248,${(0.25 + rain * 0.3).toFixed(2)})`; ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const t = (sc.time * (1.1 + hash(n * 3 + k, 522) * 0.6) + hash(n * 3 + k, 523)) % 1;
    const cx = x + (hash(n * 3 + k, 524) - 0.5) * rx, cy = y + (hash(n * 3 + k, 525) - 0.5) * ry * 0.8;
    const rr = Math.max(1, rx * 0.25 * t);
    ctx.moveTo(cx + rr, cy); ctx.ellipse(cx, cy, rr, rr * 0.3, 0, 0, TAU);
  }
  ctx.stroke();
}
