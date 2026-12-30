// Things that stand on or by the course in the behind view (chase.js): a hall's roof, far
// landmarks, bridges, bales, a mill, the rope and its stakes, fans, km boards, the finish, and on
// race day team tents, buses, cars, crowd barriers and inflatable arches. Each is drawn in 3D
// through the view's camera.

import { blocksTo } from './farFans.js';
import { realNear } from './realBuilds.js';
import { clamp, hexInt, luminance, mix, shade, rgba, fmtTime } from '../util.js';
import { drawRope, drawStake, flagPx, placed } from './kept.js';
import { ropeOn, ropeHex } from './snow.js';
import { standAt, standKind, drawMast, drawBoard, boardInfo } from './stadium.js';
import { drawSpectatorFront } from './runner.js';
import { coachMark } from './coachFigure.js';
import { chaseBarrier, standPush } from './steeple.js';
import { drawInfieldItem, hallBanners, lampGlow } from './trackScenery.js';
import { rnd as H1, pxLine } from './pixelGround.js';
import { PixelImage } from './pixelImage.js';
import { PROJ, SIDE } from './sceneryShared.js';
import { lampPost } from './lightOver.js';
import { LAMP_H, tallOf } from './light.js';
import { behindTall, millFrame, tallNear } from './structures.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Fog} Fog */
/** @typedef {import('./chase.js').Vec3} Vec3 */
/** @typedef {import('./chase.js').Item} Item */
/** @typedef {import('./chase.js').Feature} Feature */
/** @typedef {import('./chase.js').Frame} Frame */
/** @typedef {import('./chase.js').Sample} Sample */
/** @typedef {CanvasRenderingContext2D} Ctx */

const TAU = Math.PI * 2;
export const ROPE = '#f1eee6';
const ROPE_INT = hexInt(ROPE);
const FONT = '"Barlow Condensed", sans-serif';
export const EX = 1.8; // the behind view's vertical exaggeration

/** @type {Map<string, PixelImage>} cached text sprites so km posts and arches record cleanly into WebGL */
const LABEL_IMGS = new Map();
/** @type {HTMLCanvasElement | null} */
let labelCv = null;
/** @type {Map<string, number>} how wide a label is in a size of type, with all the room it wants */ const LABEL_W = new Map();
/** The labels' type is here, or won't come: until then the browser puts another in its place, a third wider, and no label made in that is kept.
 * Sent for as this file comes, not by the first label drawn. (A worker waits for its fonts before it draws: standIn.js.) */
let typeIn = false;
const sent = typeof document === 'undefined' ? null : document.fonts?.load?.(`800 16px ${FONT}`, 'START');
if (sent) sent.catch(() => {}).then(() => { typeIn = true; }); else typeIn = true;
/**
 * Render a text label once into a PixelImage so it can go through RecCtx into the 3D sprite batch
 * without triggering fillText / mid-frame WebGL flushes. Its shape alone, in white: RecCtx.drawMask gives it its color
 * as it is drawn. (In its own color, which the haze changes with every step nearer, the finish banner's was made anew each
 * frame for the last 200 m.) @param {string} text @param {string} col @param {number} px @param {number} maxW
 */
export function labelSprite(text, col, px, maxW) {
  const fsz = Math.max(8, Math.min(64, Math.round(px / 4) * 4));
  const cv = (labelCv ??= document.createElement('canvas'));
  const cx = cv.getContext('2d', { willReadFrequently: true });
  if (!cx) return null;
  const font = `800 ${fsz}px ${FONT}`, wk = `${text}|${fsz}`;
  let full = LABEL_W.get(wk);
  if (full === undefined) { cx.font = font; full = cx.measureText(text).width; if (LABEL_W.size > 256) LABEL_W.clear(); if (typeIn) LABEL_W.set(wk, full); }
  // (kept by how wide it comes out, not by the room there was: that changes every frame, and mostly the label fits)
  const tw = Math.ceil(Math.min(maxW > 0 ? Math.max(fsz * 0.5, (maxW / px) * fsz) : 1e9, full));
  // (and by how light its color is, in 64 steps: the browser draws light type a hair bolder than dark)
  const key = `${wk}|${tw}|${Math.min(63, Math.floor(luminance(col) * 64))}`;
  let img = LABEL_IMGS.get(key);
  if (img) return img;
  const w = Math.max(2, tw + 4), h = Math.max(2, Math.ceil(fsz * 1.15));
  if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
  cx.clearRect(0, 0, w, h);
  cx.font = font; cx.fillStyle = col; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.fillText(text, w / 2, h / 2, w - 2);
  const d = cx.getImageData(0, 0, w, h).data;
  const px32 = new Uint32Array(d.buffer.slice(0));
  for (let i = 0; i < px32.length; i++) px32[i] |= 0xffffff; // (its bytes are r, g, b, a: all white, as solid as it was)
  img = new PixelImage(w, h, px32);
  if (LABEL_IMGS.size > 256) LABEL_IMGS.clear();
  if (typeIn) LABEL_IMGS.set(key, img);
  return img;
}

/**
 * Each size of type the labels come in used once, unseen, a size a piece: the first text in a size took the browser 1 to
 * 5 ms, in the middle of a race as a distance board came up. @returns {(() => void)[]}
 */
export const labelSizes = () => Array.from({ length: 15 }, (_, i) => () => {
  const x = (labelCv ??= document.createElement('canvas')).getContext('2d', { willReadFrequently: true });
  if (!x) return;
  x.font = `800 ${8 + i * 4}px ${FONT}`; x.fillText('0123456789 KM START FINISH CUT', 0, 20);
  x.getImageData(0, 0, 1, 1); // (drawn now, not when next read)
});

/** where a feature lies: bridges are centered on `at`; roofs and water start there @param {Feature} x */
const spanOf = (x) =>
    (x.type === 'bridge' ? [x.at - (x.len ?? 20) / 2, x.at + (x.len ?? 20) / 2] : [x.at, x.at + (x.len ?? 15)]);
/**
 * whether s is on one of the features (pad meters either side) @param {Feature[]} list @param {number} s @param
 * {number} [pad]
 */
export function inF(list, s, pad = 0) {
  // (asked several times a meter of all that's in view: a function and a pair each made every time were 15 KB a frame)
  for (let i = 0; i < list.length; i++) {
    const x = list[i], len = x.len ?? (x.type === 'bridge' ? 20 : 15), a = x.type === 'bridge' ? x.at - len / 2 : x.at, b = x.type === 'bridge' ? x.at + len / 2 : x.at + len;
    if (s >= a - pad && s <= b + pad) return true;
  }
  return false;
}
/**
 * under a bridge the ground falls away to the road it crosses: how far below the deck @param {Feature[]} bridges
 * @param {number} s
 */
export const dropAt = (bridges, s) => {
  for (const x of bridges) {
    const [a, b] = spanOf(x), u = clamp(Math.min(s - a, b - s) / 11, 0, 1);
    if (s > a && s < b) return 6.5 * u * u * (3 - 2 * u);
  }
  return 0;
};

/** Landmarks: far silhouettes that stay where they are on the map as you turn. @param {View} v @param {Frame} F */
export function landmarks(v, F) {
  const { ctx, W, wxs } = F, sc = v.sc, lmFog = wxs ? wxs.fog > 0.4 : sc.course.weather === 'fog';
  // a venue drawn from its map has its real buildings standing on its land: a flat silhouette as well, at one
  // height, stood over the hills as a ghost sign in the sky
  if (v.terrain) return;
  const lmp = [];
  for (const lm of v.lms ?? []) {
    if (lm.def.solid || realNear(sc.course.id, lm.x, lm.y)) continue; // (or the real one is modeled there)
    // (on the one ground, standing on the land drawn under it: at its own height it hung over a hollow, or sank into a rise)
    const p = v.proj(lm.x, lm.y, v.gnd ? v.landZ(lm.x, lm.y) : (lm.base ?? sc.track.minE) * EX), z = lm.zoom ?? 1;
    if (p && p.d >= 40 && p.x + (lm.def.w / 2) * p.k * z >= 0 && p.x - (lm.def.w / 2) * p.k * z <= W) lmp.push(
        { p, lm, z });
  }
  lmp.sort((a, b) => b.p.d - a.p.d);
  for (const { p, lm, z } of lmp) {
    const t = lmFog ? clamp(0.5 + p.d / 1200, 0, 0.85) : clamp(0.12 + p.d / 14000, 0, 0.5);
    // drawn a little larger than life (a long lens). A low one is stretched as the ground is,
    // or it would sink behind the stretched slopes in front of it; a tall one keeps its shape.
    const sy = 1 + (EX - 1) * Math.min(1, 40 / lm.def.h);
    // a building is a flat silhouette, which only works while it is small in the view: it fades
    // as it grows past most of the screen's width (hills and skylines don't)
    const show = lm.def.h >= 150 ? 1 : clamp((4 - (lm.def.w * p.k * z) / W) / 0.5, 0, 1);
    if (!show) continue;
    ctx.save(); ctx.globalAlpha = show; ctx.translate(p.x, p.y); ctx.scale(1, sy); ctx.translate(-p.x, -p.y);
    lm.def.draw(ctx, p.x, p.y, p.k * z, (/** @type {string} */ c) => mix(c, sc.theme.sky[1], t), lm);
    ctx.restore();
  }
}

// ------------------------------------------------------------ bridges
/** @type {[number, string, number][]} the road under a bridge: its lines' offsets, colors and whether dashed */
const LANES = [[-8, '#e8e6dc', 1], [-4, '#e8e6dc', 1], [-0.25, '#e2b331', 0], [0.25, '#e2b331', 0], [4, '#e8e6dc', 1],
    [8, '#e8e6dc', 1]];
/**
 * Under a bridge: the road below, its lane lines running out to either side, and the deck's edge.
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {{ d: number, vw: number, bridges:
 *   Feature[] }} o
 */
export function underBridge(v, F, a, b, { d, vw, bridges }) {
  const ctx = F.ctx;
  for (const x of bridges) for (const [o, c, dash] of LANES) {
    const sm = x.at + o;
    if (sm >= a.s && sm < b.s) roadLine(v, ctx, { sm, dash, vw, bridges },
        [F.fog(c, d), Math.max(0.6, (0.14 * v.F) / Math.max(1, d))]);
  }
  for (const side of [-1, 1]) {
    const deck = [v.edge(a, side * a.hw, 0), v.edge(b, side * b.hw, 0), v.edge(b, side * b.hw, -1.1),
        v.edge(a, side * a.hw, -1.1)];
    v.poly(ctx, deck, F.fog('#a7a69e', d));
  }
}
/**
 * One line along the road under a bridge, out to either side of the course.
 * @param {View} v @param {Ctx} ctx @param {{ sm: number, dash: number, vw: number, bridges: Feature[] }} o @param
 *   {[string, number]} pen
 */
function roadLine(v, ctx, { sm, dash, vw, bridges }, [col, w]) {
  const q = { a: v.at(sm), z: v.z(sm) - dropAt(bridges, sm) }, hwm = v.hw(sm);
  ctx.strokeStyle = col; ctx.lineWidth = w;
  ctx.beginPath();
  for (const side of [-1, 1]) for (let u = hwm + 1; u < hwm + vw; u += dash ? 9 : 40) {
    const p1 = v.pt(q, side * u), p2 = v.pt(q, side * Math.min(u + (dash ? 3 : 40), hwm + vw));
    if (p1 && p2) { ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); }
  }
  ctx.stroke();
}
/**
 * A bridge's railings: a concrete curb, posts every 2.5 m, a top rail and a mid rail. @param {View} v @param {Frame} F
 * @param {Sample} a @param {Sample} b
 */
export function railings(v, F, a, b) {
  const ctx = F.ctx, d = (a.c ?? b.c)?.d ?? 1, rail = F.fog('#33403b', d);
  for (const side of [-1, 1]) {
    const curb = [v.edge(a, side * a.hw, 0), v.edge(b, side * b.hw, 0), v.edge(b, side * b.hw, 0.22),
        v.edge(a, side * a.hw, 0.22)];
    v.poly(ctx, curb, F.fog('#b5b3aa', d));
    ctx.strokeStyle = rail;
    for (let ps = Math.ceil(a.s / 2.5) * 2.5; ps < b.s; ps += 2.5) {
      const q = v.spot(ps), hwp = v.hw(ps);
      v.line(ctx, v.pt(q, side * hwp, 0.2), v.pt(q, side * hwp, 1.12), 0.06);
    }
    for (const [hh, w] of [[1.1, 0.07], [0.62, 0.035]]) v.line(ctx, v.pt(a, side * a.hw, hh),
        v.pt(b, side * b.hw, hh), w);
  }
}

/** a hall nothing is known of @type {import('../sim/types.js').Hall} */
const DARK = { roof: ['#121418', '#2b2e35'], wall: ['#2f3239', '#2c2f36'], truss: '#5b606a', banners: [] };
/**
 * An indoor hall seen from the camera, in place of the sky: walls, the trusses across the roof
 * and the banks of lights hung from them.
 * @param {View} v @param {Ctx} ctx @param {number} W @param {number} horizon
 * @param {{ x0: number, x1: number, y0: number, y1: number, h: number, long: boolean }} hl
 */
export function drawHall(v, ctx, W, horizon, hl) {
  const look = v.sc.theme.hall ?? DARK, barrel = v.sc.theme.roof === 'barrel', z0 = v.cam.z - 2.35, H = hl.h, rise = barrel ? 6.5 : 3.2;
  ctx.fillStyle = look.roof[1]; ctx.fillRect(-W * 0.3, -W * 0.3, W * 1.6, Math.max(0, horizon + 2 + W * 0.3)); // past the edges, for a rolled camera
  const [u0, u1] = hl.long ? [hl.x0, hl.x1] : [hl.y0, hl.y1], [w0, w1] = hl.long ? [hl.y0, hl.y1] : [hl.x0, hl.x1], wide = w1 - w0;
  /** @param {number} u along the hall @param {number} t across it, 0 to 1 @param {number} h @returns {[number, number, number]} */
  const P = (u, t, h) => { const w = w0 + wide * t; return hl.long ? [u, w, z0 + h] : [w, u, z0 + h]; };
  /** how high the roof is, across it @param {number} t */ const top = (t) => H + rise * (barrel ? Math.sin(Math.PI * t) : 1 - Math.abs(2 * t - 1));
  const poly = (/** @type {[number, number, number][]} */ q, /** @type {string} */ c, seam = false) => {
    // (most of a hall is above the picture or to its sides: not drawn, a good way past its edges, for a rolled camera)
    let l = 0, r = 0, t = 0;
    for (const p of q) { const s = v.proj(...p); if (!s) { l = -9; break; } if (s.x < -W * 0.3) l++; else if (s.x > W * 1.3) r++; if (s.y < -W * 0.3) t++; }
    if (l === q.length || r === q.length || t === q.length) return;
    v.poly(ctx, q, c, seam);
  }, N = 10;
  // the roof, in sheets between the trusses, darker away from the lamps
  for (let u = u0; u < u1 - 0.1; u += 9) for (let i = 0; i < N; i++) {
    const e = Math.min(u1, u + 9), a = i / N, b = (i + 1) / N;
    poly([P(u, a, top(a)), P(e, a, top(a)), P(e, b, top(b)), P(u, b, top(b))], mix(look.roof[0], look.roof[1], (i % 2 ? 0.45 : 0.6) + (Math.round(u / 9) % 2 ? 0.1 : 0)), true);
  }
  // the walls: a skirting, windows, and joints between the panels
  const wall = (/** @type {(t: number, h: number) => [number, number, number]} */ Q, /** @type {number} */ n, /** @type {boolean} */ gable) => {
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, g = 0.1 / n;
      poly([Q(a, 0), Q(b, 0), Q(b, gable ? top(b) : H), Q(a, gable ? top(a) : H)], look.wall[i % 2], true);
      poly([Q(a, 0), Q(b, 0), Q(b, H * 0.045), Q(a, H * 0.045)], shade(look.wall[0], -0.35));
      for (const [lo, hi, c, band] of look.windows ?? []) {
        if (band) { for (let j = 0; j < 3; j++) poly([Q(a + (j ? 0 : g * 0.6) + (b - a) * j / 3, H * lo), Q(a + (b - a) * (j + 0.94) / 3, H * lo), Q(a + (b - a) * (j + 0.94) / 3, H * hi), Q(a + (j ? 0 : g * 0.6) + (b - a) * j / 3, H * hi)], mix(c, '#cfd9de', (i * 7 + j * 3) % 4 * 0.12)); continue; }
        if (i % 4 === 3) continue;
        poly([Q(a + g, H * lo), Q(b - g, H * lo), Q(b - g, H * hi), Q(a + g, H * hi)], shade(look.wall[0], -0.22));
        const k = hi - lo > 0.4 ? 4 : 2;
        for (let j = 0; j < k; j++) { const h0 = lo + ((hi - lo) * (j + 0.07)) / k, h1 = lo + ((hi - lo) * (j + 0.93)) / k; poly([Q(a + g * 2, H * h0), Q(b - g * 2, H * h0), Q(b - g * 2, H * h1), Q(a + g * 2, H * h1)], mix(c, '#ffffff', j / k * 0.3)); }
      }
      if (look.row) { const m = (a + b) / 2, s = 0.21 / n, y0 = H * 0.36, y1 = H * 0.56; poly([Q(m - s, y0), Q(m + s, y0), Q(m + s, y1), Q(m - s, y1)], look.row); for (const [p, q] of [[0.72, 0.86], [0.3, 0.38], [0.16, 0.24]]) poly([Q(m - s * 0.72, y0 + (y1 - y0) * p), Q(m + s * 0.72, y0 + (y1 - y0) * p), Q(m + s * 0.72, y0 + (y1 - y0) * q), Q(m - s * 0.72, y0 + (y1 - y0) * q)], '#f1e9e6'); }
      if (look.frame && i % 2) { const w = 0.09 / n, T = gable ? top(a) : H; poly([Q(a - w, 0), Q(a + w, 0), Q(a + w * 2.4, T), Q(a - w * 2.4, T)], look.frame); poly([Q(a + w, 0), Q(a + w * 1.7, 0), Q(a + w * 3.2, T), Q(a + w * 2.4, T)], shade(look.frame, -0.28)); }
      if (look.strut && i % 2) for (const s of [-1, 1]) { const m = 0.07 / n; poly([Q(a + s * 0.9 / n - m, H), Q(a + s * 0.9 / n + m, H), Q(a + m * 0.8, 0), Q(a - m * 0.8, 0)], look.strut); } // (in Vs)
    }
  };
  wall((t, h) => P(u0 + (u1 - u0) * t, 0, h), 18, false); wall((t, h) => P(u0 + (u1 - u0) * t, 1, h), 18, false);
  wall((t, h) => P(u0, t, h), 10, true); wall((t, h) => P(u1, t, h), 10, true);
  if (!look.row) hallBanners(v, ctx, z0); // banners hung along the walls (trackChase.js)
  // the trusses, far to near, with the lamps under them
  ctx.lineCap = 'butt';
  const own = hl.long ? v.cam.x : v.cam.y, rows = [];
  for (let u = u0 + 6; u < u1 - 3; u += 9) rows.push(u);
  rows.sort((a, b) => Math.abs(b - own) - Math.abs(a - own));
  for (const u of rows) {
    const drop = barrel ? 1.3 : 1.7, pt = (/** @type {number} */ t, /** @type {number} */ d) => v.proj(...P(u, t, top(t) - 0.15 - d));
    for (const [c, d, w] of /** @type {[string, number, number][]} */ ([[shade(look.truss, -0.22), 0, 0.22], [look.truss, drop, 0.26]])) { ctx.strokeStyle = c; for (let i = 0; i < N; i++) v.line(ctx, pt(i / N, d), pt((i + 1) / N, d), w); }
    ctx.strokeStyle = shade(look.truss, -0.1);
    for (let i = 0; i < N; i++) { v.line(ctx, pt(i / N, 0), pt((i + 0.5) / N, drop), 0.09); v.line(ctx, pt((i + 0.5) / N, drop), pt((i + 1) / N, 0), 0.09); }
    for (let i = 1; i < N; i += 1) {
      const p = v.proj(...P(u, i / N, top(i / N) - drop - 0.9));
      if (!p || p.k < 0.4) continue;
      const lw = 1.3 * p.k, lh = Math.max(1.5, 0.35 * p.k);
      ctx.drawImage(lampGlow(), p.x - lw * 1.6, p.y + lh - lw * 0.8, lw * 3.2, lw * 2.4);
      ctx.fillStyle = '#4a4e56'; ctx.fillRect(p.x - lw / 2, p.y, lw, lh);
      ctx.fillStyle = '#fffbea'; ctx.fillRect(p.x - lw / 2, p.y + lh * 0.45, lw, lh * 0.55);
    }
  }
  if (look.duct) for (let u = u0; u < u1 - 1; u += 6) { // the big air duct down one side
    const t = 0.24, y = Math.min(top(t) - 3.4, 10.4), r = 1, m = r / wide, e = Math.min(u1, u + 6);
    for (const [a, b, c] of [[-1, -0.35, -0.3], [-0.35, 0.35, -0.12], [0.35, 1, 0.12]]) {
      const A = Math.sqrt(1 - a * a) * r, B = Math.sqrt(1 - b * b) * r;
      poly([P(u, t + a * m, y - A), P(e, t + a * m, y - A), P(e, t + b * m, y - B), P(u, t + b * m, y - B)], shade(look.duct, c));
    }
    poly([P(u, t - m * 0.3, y - r - 0.02), P(u + 0.12, t - m * 0.3, y - r - 0.02), P(u + 0.12, t + m * 0.9, y - r * 0.5), P(u, t + m * 0.9, y - r * 0.5)], shade(look.duct, -0.4));
  }
  if (look.net) { // the curtain around the infield, gathered up under the roof in swags
    const n = 56, hu = (u1 - u0) / 2 - 17, hw = wide / 2 - 17, cu = (u0 + u1) / 2, R = hw, S = Math.max(0, hu - R), up = Math.min(H - 0.6, 9.2), per = 4 * S + 2 * Math.PI * R;
    const ring = (/** @type {number} */ q) => { // (along the oval)
      let d = ((q % 1) + 1) % 1 * per;
      if (d < 2 * S) return [cu - S + d, -R]; d -= 2 * S;
      if (d < Math.PI * R) return [cu + S + Math.sin(d / R) * R, -Math.cos(d / R) * R]; d -= Math.PI * R;
      if (d < 2 * S) return [cu + S - d, R]; d -= 2 * S;
      return [cu - S - Math.sin(d / R) * R, Math.cos(d / R) * R];
    };
    for (let i = 0; i < n * 3; i++) {
      const [a, b] = [ring(i / n / 3), ring((i + 1) / n / 3)], hang = (/** @type {number} */ k) => 3.1 + 0.9 * Math.sin((k % 3) / 3 * Math.PI), at = (/** @type {number[]} */ q, /** @type {number} */ h) => P(q[0], 0.5 + q[1] / wide, h);
      poly([at(a, up), at(b, up), at(b, up - hang(i + 1 === (Math.floor(i / 3) + 1) * 3 ? 0 : i + 1)), at(a, up - hang(i))], rgba(shade(look.net, i % 3 === 1 ? 0.05 : -0.08), 0.82));
      poly([at(a, up - hang(i) + 0.55), at(b, up - hang(i + 1) + 0.55), at(b, up - hang(i + 1)), at(a, up - hang(i))], rgba(shade(look.net, -0.28), 0.9));
    }
  }
}

/**
 * Bilinear points on a screen quad: corners p00, p10 (u along), p01, p11 (v up or back).
 * @param {import('./chase.js').Proj[]} P @returns {(u: number, v: number) => [number, number]}
 */
const bilinear = ([p00, p10, p01, p11]) => (u, v) => [
  p00.x + (p10.x - p00.x) * u + (p01.x - p00.x) * v + (p00.x - p10.x - p01.x + p11.x) * u * v,
  p00.y + (p10.y - p00.y) * u + (p01.y - p00.y) * v + (p00.y - p10.y - p01.y + p11.y) * u * v,
];

/**
 * A row of small square straw bales across the course: 0.5 m high, 0.56 m deep, about a meter
 * long, with straw texture, twine and shading.
 * @param {View} v @param {Ctx} ctx @param {number} at @param {Fog} fog
 */
export function hay(v, ctx, at, fog) {
  const H = 0.5, A = { a: v.at(at - 0.28), z: v.z(at - 0.28), s: at - 0.28 }, B = { a: v.at(at + 0.28), z: v.z(at + 0.28), s: at + 0.28 };
  const hw = v.hw(at);
  /** (on the ground across the course where each bale stands, as the course is drawn: edge())
   * @param {import('./chase.js').Spot} Q @param {number} off @param {number} h @returns {Vec3} */
  const e = (Q, off, h) => v.edge(Q, off, h);
  const pc = v.proj(...e(A, v.lat, 0));
  if (!pc) return;
  const n = Math.max(1, Math.round((2 * hw) / 1.05)), bl = (2 * hw) / n, d = pc.d;
  const cSide = fog('#a8843c', d);
  /** @param {number} i */
  const mid = (i) => -hw + (i + 0.5) * bl;
  const order = [...Array(n).keys()].sort((i, j) => Math.abs(mid(j) - v.lat) - Math.abs(mid(i) - v.lat));
  for (const i of order) {
    const u0 = -hw + i * bl + 0.05, u1 = u0 + bl - 0.1;
    if (v.lat < u0) v.poly(ctx, [e(A, u0, 0), e(B, u0, 0), e(B, u0, H), e(A, u0, H)], cSide);
    if (v.lat > u1) v.poly(ctx, [e(A, u1, 0), e(B, u1, 0), e(B, u1, H), e(A, u1, H)], cSide);
    v.poly(ctx, [e(A, u0, H), e(A, u1, H), e(B, u1, H), e(B, u0, H)], fog('#e4c672', d));
    if (!v.poly(ctx, [e(A, u0, 0), e(A, u1, 0), e(A, u1, H), e(A, u0, H)], fog('#c9a24c', d))) continue;
    const P = [e(A, u0, 0), e(A, u1, 0), e(A, u0, H), e(A, u1, H), e(B, u0, H), e(B, u1, H)].map((w) => v.proj(...w));
    const [f00, f10, f01, f11, b01, b11] = P;
    if (!f00 || !f10 || !f01 || !f11 || !b01 || !b11 || Math.abs(f10.x - f00.x) < 10) continue;
    baleDetail(ctx, i, bilinear([f00, f10, f01, f11]), bilinear([f01, f11, b01, b11]), Math.abs(f10.x - f00.x));
  }
}
/** A log across the course, bark along it and its cut end where you can see one. @param {View} v @param {Ctx} ctx @param {number} at @param {Fog} fog */
export function log(v, ctx, at, fog) {
  const R = 0.26, hw = v.hw(at) + 0.5, K = 7, N = 6, Q = Array.from({ length: K + 1 }, (_, i) => { const t = (i / K) * Math.PI, s = at - Math.cos(t) * R; return { q: { a: v.at(s), z: v.z(s), s }, h: 0.04 + Math.sin(t) * R * 1.85 }; });
  const pc = v.proj(...v.edge(Q[0].q, v.lat, 0)); if (!pc) return;
  const C = ['#4a3827', '#5c4631', '#6f573d', '#806648', '#77603f', '#67513a', '#54402d'];
  for (let i = K - 1; i >= 0; i--) for (let j = 0; j < N; j++) {
    const u = -hw + (2 * hw * j) / N, w = u + (2 * hw) / N, a = Q[i], b = Q[i + 1];
    v.poly(ctx, [v.edge(a.q, u, a.h), v.edge(a.q, w, a.h), v.edge(b.q, w, b.h), v.edge(b.q, u, b.h)], fog(C[(i + ((j * 5) % 3 === 0 ? 1 : 0)) % K], pc.d));
  }
  for (const s of [-1, 1]) if (s * v.lat < -0.1 * hw || Math.abs(v.lat) > hw) v.poly(ctx, Q.map(({ q, h }) => v.edge(q, s * hw, h)), fog('#c9a775', pc.d));
}
/**
 * One bale's shading, straw and twine: fr maps the front face, tp the top; wpx is its width on screen.
 * @param {Ctx} ctx @param {number} i @param {(u: number, v: number) => [number, number]} fr
 * @param {(u: number, v: number) => [number, number]} tp @param {number} wpx
 */
function baleDetail(ctx, i, fr, tp, wpx) {
  // the bottom in shadow, a soft light along the top edge
  ctx.fillStyle = 'rgba(40,28,8,0.22)'; ctx.beginPath();
  for (const [u, w] of [[0, 0], [1, 0], [1, 0.22], [0, 0.22]]) ctx.lineTo(...fr(u, w));
  ctx.fill();
  ctx.fillStyle = 'rgba(255,240,190,0.22)'; ctx.beginPath();
  for (const [u, w] of [[0, 0.9], [1, 0.9], [1, 1], [0, 1]]) ctx.lineTo(...fr(u, w));
  ctx.fill();
  // straw: short strands lying along the bale
  const N = clamp(Math.round(wpx / 5), 6, 30);
  for (const [col, salt] of /** @type {[string, number][]} */ (
      [[rgba('#7d5e22', 0.55), 0], [rgba('#f6e3a0', 0.75), 1]])) {
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.6, wpx * 0.006); ctx.beginPath();
    for (let k = 0; k < N; k++) {
      const R = (/** @type {number} */ s) => H1(i * 61 + k, s + salt);
      const u = R(90) * 0.92, w = 0.06 + R(92) * 0.88, du = 0.05 + R(94) * 0.1, dv = (R(96) - 0.5) * 0.12;
      ctx.moveTo(...fr(u, w)); ctx.lineTo(...fr(Math.min(1, u + du), clamp(w + dv, 0, 1)));
      if (k % 2) continue;
      const tu = H1(k + i * 7, 98 + salt) * 0.9, tv = H1(k + i * 7, 99 + salt);
      ctx.moveTo(...tp(tu, tv)); ctx.lineTo(...tp(Math.min(1, tu + du), clamp(tv + dv, 0, 1)));
    }
    ctx.stroke();
  }
  // two strands of twine around the bale
  ctx.strokeStyle = 'rgba(95,66,24,0.75)'; ctx.lineWidth = Math.max(0.8, wpx * 0.012); ctx.beginPath();
  for (const u of [0.26, 0.74]) { ctx.moveTo(...fr(u, 0)); ctx.lineTo(...fr(u, 1)); ctx.lineTo(...tp(u, 1)); }
  ctx.stroke();
}

/**
 * The water wheel of an old mill beside the course (the mill itself: structures.js), and its race. @param {View} v @param {Ctx} ctx
 * @param {Feature} f @param {Fog} fog
 */
export function mill(v, ctx, f, fog) {
  const F = millFrame(v, f);
  /** @param {number} u @param {number} w @param {number} h @returns {Vec3} */
  const P = (u, w, h) => [F.x + F.tx * u + F.ty * F.side * w, F.y + F.ty * u - F.tx * F.side * w, F.z + h];
  const d = v.proj(...P(0, 0, 3))?.d ?? 12;
  v.poly(ctx, [P(2, -1.6, 0.33), P(7.5, -1.6, 0.33), P(7.5, -0.2, 0.33), P(2, -0.2, 0.33)], fog('#3f504e', d)); // the mill race
  millWheel(v, ctx, P, fog('#4b3b2b', d));
}
/**
 * the mill's water wheel, turning @param {View} v @param {Ctx} ctx @param {(u: number, w: number, h: number) => Vec3}
 * P @param {string} wc
 */
function millWheel(v, ctx, P, wc) {
  const hub = [4.7, -0.7, 2.0], R0 = 2.15, rot = v.sc.time * 0.7;
  /** @param {number} a @param {number} r */
  const onRim = (a, r) => v.proj(...P(hub[0] + Math.cos(a) * r, hub[1], hub[2] + Math.sin(a) * r));
  const rim = Array.from({ length: 25 }, (_, k) => onRim((k / 24) * TAU, R0));
  const ph = v.proj(...P(hub[0], hub[1], hub[2]));
  if (!ph || rim.some((q) => !q)) return;
  const kk = ph.k;
  ctx.strokeStyle = wc; ctx.lineWidth = Math.max(1, 0.16 * kk);
  ctx.beginPath(); rim.forEach((q, k) => q && (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
  ctx.lineWidth = Math.max(1, 0.08 * kk); ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = rot + (k / 8) * TAU, q = onRim(a, R0), q2 = onRim(a, R0 + 0.35);
    if (q) { ctx.moveTo(ph.x, ph.y); ctx.lineTo(q.x, q.y); }
    if (q && q2) { ctx.moveTo(q.x, q.y); ctx.lineTo(q2.x, q2.y); }
  }
  ctx.stroke();
  ctx.fillStyle = wc; ctx.beginPath(); ctx.arc(ph.x, ph.y, Math.max(1, 0.18 * kk), 0, TAU); ctx.fill();
}

/**
 * The finish on a track: posts at both ends of the line, the photo-finish camera on its mast
 * outside. (Its clock: raceClock.)
 * @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog
 */
export function trackFinish(v, ctx, s, fog) {
  const q = { a: v.at(s), z: v.z(s) }, hw = v.hw(s - 0.5);
  /** @param {{ a: import('./chase.js').At, z: number }} Q @param {number} off @param {number} h */
  const pt = (Q, off, h) => { const [x, y] = v.side(Q.a, off); return v.proj(x, y, Q.z + h + v.bank(s, off)); };
  for (const off of [-(hw + 0.25), hw + 0.25]) {
    const b = pt(q, off, 0), t = pt(q, off, 1.2);
    if (!b || !t) continue;
    ctx.strokeStyle = '#f4f2ea'; ctx.lineWidth = Math.max(1.5, 0.08 * b.k); ctx.beginPath(); ctx.moveTo(b.x, b.y);
    ctx.lineTo(t.x, t.y); ctx.stroke();
    ctx.strokeStyle = '#1b1b1b'; ctx.beginPath(); ctx.moveTo(b.x + (t.x - b.x) * 0.66, b.y + (t.y - b.y) * 0.66);
    ctx.lineTo(t.x, t.y); ctx.stroke();
  }
  const b = pt(q, hw + 2.6, 0), t = pt(q, hw + 2.6, 5.2);
  if (b && t) {
    ctx.strokeStyle = fog('#6a6f74', b.d); ctx.lineWidth = Math.max(1.5, 0.12 * b.k); ctx.beginPath();
    ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
    ctx.fillStyle = fog('#2a2d31', b.d); ctx.fillRect(t.x - 0.32 * t.k, t.y - 0.25 * t.k, 0.64 * t.k, 0.42 * t.k);
    ctx.fillStyle = fog('#111', b.d); ctx.beginPath();
    ctx.arc(t.x - 0.36 * t.k, t.y - 0.04 * t.k, Math.max(1, 0.1 * t.k), 0, TAU); ctx.fill();
  }
}
/** where a track's race clock stands: a couple of meters past the line at s, on the infield. @param {View} v @param {number} s @returns {[number, number]} */
export const clockAt = (v, s) => v.side(v.at(s + 2), -(v.hw(s + 2) + 1.6));
/** the race clock, facing the runners. (On its own: by how far off the line is, it went behind those standing past it, and
 * its legs behind the track, as the lens came up to it.) @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog */
export function raceClock(v, ctx, s, fog) {
  const Q = { a: v.at(s + 2), z: v.z(s + 2) }, off = -(v.hw(s + 2) + 1.6);
  /** @param {{ a: import('./chase.js').At, z: number }} Q @param {number} off @param {number} h */
  const pt = (Q, off, h) => { const [x, y] = v.side(Q.a, off); return v.proj(x, y, Q.z + h + v.bank(s, off)); };
  const b0 = pt(Q, off - 0.5, 0), b1 = pt(Q, off + 0.5, 0), tl = pt(Q, off - 0.85, 2.75), br = pt(Q, off + 0.85, 1.9);
  if (!b0 || !b1 || !tl || !br) return;
  const d = b0.d, k = b0.k, w = br.x - tl.x, h = br.y - tl.y;
  // (solid till it leaves the picture: no fading as the lens passes it)
  if (Math.abs(w) > v.sc.W * 3) return;
  const a0 = ctx.globalAlpha;
  ctx.strokeStyle = fog('#3b3f44', d); ctx.lineWidth = Math.max(1, 0.09 * k);
  ctx.beginPath(); ctx.moveTo(b0.x, b0.y); ctx.lineTo(b0.x, br.y); ctx.moveTo(b1.x, b1.y); ctx.lineTo(b1.x, br.y);
  ctx.stroke();
  ctx.fillStyle = fog('#16181b', d); ctx.fillRect(tl.x, tl.y, w, h);
  ctx.strokeStyle = fog('#565b61', d); ctx.lineWidth = Math.max(1, 0.05 * k); ctx.strokeRect(tl.x, tl.y, w, h);
  if (h > 5) {
    ctx.fillStyle = '#ffcf3a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(5, h * 0.62)}px "Barlow Condensed", monospace`;
    ctx.fillText(fmtTime(Math.max(0, v.sc.race.t), 1), tl.x + w / 2, tl.y + h * 0.54, w * 0.9);
  }
  ctx.globalAlpha = a0;
  // it runs on after the winner, as real ones do
}

/** @param {View} v @param {number} s @returns {import('./chase.js').Spot} the course at s */
const spot = (v, s) => ({ a: v.at(s), z: v.z(s), s });

/**
 * A track's floodlight masts and scoreboard, standing behind the stands (or the fence); a
 * steeplechase barrier; the discus cage or the water jump's barrier.
 * @param {View} v @param {Ctx} ctx @param {Extract<Item, { k: 'mast' | 'board' | 'steeple' | 'cage' | 'wbar' }>} it
 *   @param {Fog} fog
 */
export function prop(v, ctx, it, fog) {
  switch (it.k) {
    case 'steeple': return chaseBarrier(v, ctx, it, fog);
    case 'cage': case 'wbar': return drawInfieldItem(v, ctx, fog, it);
    case 'mast': case 'board': return stadiumProp(v, ctx, it);
  }
}
/** @param {View} v @param {Ctx} ctx @param {{ k: 'mast' | 'board', p: number, s: number }} it */
function stadiumProp(v, ctx, it) {
  const sc = v.sc, q = spot(v, it.s), hw = v.hw(it.s), st = standAt(sc.course, it.p);
  const back = hw + 3.5 + (st ? st[2] + 3 : 6) + (sc.race.steeple ? standPush(v, it.s) : 0);
  const top = st ? st[3] + (standKind(st) === 'grand' ? 6 : 2) : 2.5, p = v.pt(q, back);
  if (!p || p.k < 0.05) return;
  const haze = sc.theme.sky[1], fd = clamp(p.d / 500, 0, 0.55);
  if (it.k === 'mast') {
      drawMast(ctx, p.x, p.y, Math.max(top + 14, 32) * p.k, mix('#6b737c', haze, fd),
      mix('#f6f3df', haze, fd * 0.5));
      if (sc.light?.lamps) sc.shining.masts.push({ x: p.x, y: p.y - Math.max(top + 14, 32) * 1.05 * p.k, k: 3.4 * p.k });
      return; }
  if (v.indoor) { // indoors the scoreboard hangs from the roof over the middle of the infield
    const q3 = v.pt(q, -(hw + (v.geom?.R ?? 0)), (v.hall?.h ?? 0) * 0.62);
    if (!q3) return;
    const w = 7 * q3.k, h = 3 * q3.k;
    // its cables up into the roof, so it reads as hung, not standing on the track below it
    ctx.strokeStyle = '#30343a'; ctx.lineWidth = Math.max(1, 0.06 * q3.k);
    ctx.beginPath();
    for (const e of [-0.35, 0.35]) { ctx.moveTo(q3.x + e * w, q3.y - h); ctx.lineTo(q3.x + e * w, 0); }
    ctx.stroke();
    drawBoard(ctx, q3.x - w / 2, q3.y - h, q3.x + w / 2, q3.y, q3.y, boardInfo(sc.race), { frame: '#30343a' });
    return;
  }
  const q2 = v.pt(q, -(hw + 18)); // on the infield, facing the home straight
  if (!q2) return;
  const w = 11 * q2.k, h = 4.6 * q2.k, y1 = q2.y - 3.2 * q2.k;
  drawBoard(ctx, q2.x - w / 2, y1 - h, q2.x + w / 2, y1, q2.y, boardInfo(sc.race), { frame: mix('#3a4048', haze, fd) });
  sc.shining.board = [q2.x - w / 2, y1 - h, q2.x + w / 2, y1];
}

/** where what stands off meters across from the middle at s has its feet: pt()'s point @param {View} v @param {number} s
 * @param {number} off @returns {Vec3} */
export function standing(v, s, off) {
  const a = v.at(s), up = v.gnd ? v.xslope(a, off) : v.bank(s, off);
  v.sideTo(a, off);
  const x = SIDE[0], y = SIDE[1];
  return [x, y, v.z(s) + 0 + up];
}
/**
 * A fan by the course (the nearest are skipped: beside the lens they'd fill half the screen).
 * @param {View} v @param {Ctx} ctx @param {{ s: number, m: number, side: number, off: number, who?: import('./sceneryShared.js').Fan, tag?: string, kept?: boolean, at3?: Vec3, atG?: any, atT?: any }} it
 */
export function fan(v, ctx, it) {
  const sc = v.sc;
  let p = null;
  if (it.kept) { // (the same one every frame: where they stand, worked out once)
    if (!it.at3 || it.atG !== v.gnd || it.atT !== v.terrain) { it.at3 = standing(v, it.s, it.side * (v.hw(it.s) + it.off)); it.atG = v.gnd; it.atT = v.terrain; }
    const a = it.at3;
    p = v.proj(a[0], a[1], a[2]);
  } else p = v.pt(spot(v, it.s), it.side * (v.hw(it.s) + it.off));
  // drawn until they leave the picture (dropped at 5.5 m, or once half the view tall, they went in plain sight at its
  // side); only one right at the lens is left out
  if (!p || p.k < 1.2 || p.d < 2.5 || p.x < -p.k * 1.5 || p.x > sc.W + p.k * 1.5) return;
  if (sc.staged && p.d < sc.staged.depth) return; // (at an award ceremony, in front of its stage: only their legs would show under it)
  // (no fading as they come up beside the lens: they stay solid till they leave the picture)
  spectator(v, ctx, p, it.who ?? sc.fan(it.m));
  if (it.tag) coachMark(ctx, p.x, p.y, p.k, it.tag); // the coach: you
}
const COLD = { cold: true }, WARM = { cold: false };
/**
 * a spectator facing the course at p @param {View} v @param {Ctx} ctx @param {import('./chase.js').Proj} p @param
 * {import('./sceneryShared.js').Fan} who
 */
export function spectator(v, ctx, p, who) {
  const sc = v.sc, o = sc.cold ? COLD : WARM;
  if (!sc.pp?.fan(ctx, p.x, p.y, p.k, who, sc.time, o)) drawSpectatorFront(ctx, p.x, p.y, p.k, who, sc.time, o);
}
/**
 * A thin fiberglass stake, a little taller than the rope, with a flag on some.
 * @param {View} v @param {Ctx} ctx @param {{ s: number, side: number }} it @param {Fog} fog
 */
export function stake(v, ctx, it, fog) {
  const A = placed(v, it), p = v.proj(A[3], A[4], A[5]);
  if (!p || p.k < 1.5) return;
  const w = clamp(0.028 * p.k, 1, 5), d = p.d, A7 = A[7]; // (how much longer it is by a lake: chase.js ropeNew)
  ctx.fillStyle = fog(ropeHex('#ece8de', v.lies ?? 0), d);
  if (v.sc.pp) { // whole device pixels, at least one wide: a thinner stake flickered in and out
    const m = ctx.getTransform(), A = Math.abs(m.a) || 1, n = Math.max(1, Math.round(w * A));
    const X = Math.round(m.a * p.x + m.e) - (n >> 1), Yb = Math.round(m.d * (p.y + (A7 || 0) * p.k) + m.f), Yt = Math.round(m.d * (p.y - 0.95 *
        p.k) + m.f);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillRect(X, Yt, n, Math.max(1, Yb - Yt)); ctx.restore();
    v.sc.steady?.rect(X, Yt, n, Math.max(1, Yb - Yt)); // (still where it is with a runner close to it: steadyPeople.js)
  } else ctx.fillRect(p.x - w / 2, p.y - 0.95 * p.k, w, 0.95 * p.k);
  const flag = flagOf(it.s);
  if (!flag) return;
  ctx.fillStyle = fog(flag, d);
  if (v.sc.pp) { // (kept.js drawStake's)
    const m = ctx.getTransform(), A = Math.abs(m.a) || 1, n = Math.max(1, Math.round(w * A)), [fw, fh, tip] = flagPx(p.k * A, v.sc.time, it.s);
    const X = Math.round(m.a * p.x + m.e) - (n >> 1) + (it.side < 0 ? 0 : n), Y = Math.round(m.d * (p.y - 0.95 * p.k) + m.f);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X - fw * it.side, Y + tip); ctx.lineTo(X, Y + fh); ctx.fill(); ctx.restore();
    return;
  }
  const t = p.y - 0.95 * p.k, fw = 0.26 * p.k * -it.side, wave = Math.sin(v.sc.time * 5 + it.s) * 0.03 * p.k;
  ctx.beginPath(); ctx.moveTo(p.x, t); ctx.lineTo(p.x + fw, t + 0.08 * p.k + wave); ctx.lineTo(p.x, t + 0.18 * p.k);
  ctx.fill();
}
/** a rope's points on the picture, x and y of each of its five @type {number[]} */
const ROPE_AT = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
/** the color of the flag on the stake at meter s ('': it has none) @param {number} s */
const flagOf = (s) => (H1(s, 61) >= 0.35 ? '' : ['#e2231a', '#f5c400', '#1f5fbf', '#f4f4f0', '#e2231a'][Math.floor(H1(s, 62) * 5)]);
/** @param {number} s */ const flagInt = (s) => { const c = flagOf(s); return c ? hexInt(c) : -1; };
/**
 * A stake or a length of rope straight into the 3D picture (kept.js), as stake() and rope() would put it there: false if it has to be
 * drawn. dd: how far off it is sorted @param {import('./chaseGL.js').GroundGL} g @param {View} v @param {any} it @param {number} dd
 * @param {any} fog @param {number[]} M
 */
export function edgeQuick(g, v, it, dd, fog, M) {
  if (it.k === 'stake') return drawStake(g, v, it, dd, fog, M, flagInt);
  return drawRope(g, v, it, ropeOn(ROPE_INT, v.lies ?? 0), dd, fog, M);
}
/**
 * A length of rope, sagging between the stakes (ropes.js: five points of it).
 * @param {View} v @param {Ctx} ctx @param {{ P: ArrayLike<number>, o: number, st: number }} it @param {Fog} fog
 */
export function rope(v, ctx, it, fog) {
  /** @type {number[]} */
  let pts = ROPE_AT; // (kept from rope to rope: a list grown a point at a time, a rope, was much of a frame's garbage)
  let k0 = 0, d0 = 0, n = 0;
  const { P: R, o, st } = it;
  for (let i = o; i < o + 5 * st; i += st) {
    if (!v.projTo(R[i], R[i + 1], R[i + 2])) continue;
    if (!n) { k0 = PROJ[3]; d0 = PROJ[2]; }
    pts[n++] = PROJ[0]; pts[n++] = PROJ[1];
  }
  if (n < 4) return;
  if (n < pts.length) pts = pts.slice(0, n);
  // thinner than a pixel, a pixel of it faded as much: at full strength it was a white stripe painted along the edge
  // (near the lens, though, a whole pixel at full strength: faded there, the palette pass broke it into a dotted line)
  const px = 0.016 * k0 * (Math.abs(ctx.getTransform().a) || 1), a0 = ctx.globalAlpha;
  if (px < 1) ctx.globalAlpha = a0 * Math.max(0.18, px, clamp((45 - d0) / 25, 0, 1));
  if (v.sc.pp) pxLine(ctx, pts, fog(ropeHex(ROPE, v.lies ?? 0), d0), 0.016 * k0, v.sc.steady, false);
  else {
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.strokeStyle = fog(ropeHex(ROPE, v.lies ?? 0), d0); ctx.lineWidth = clamp(0.016 * k0, 1, 2.4);
    ctx.stroke();
  }
  ctx.globalAlpha = a0;
}
/**
 * a distance board on two legs beside the course @param {View} v @param {Ctx} ctx @param {number} s @param {number} n
 */
export function kmPost(v, ctx, s, n) {
  const p = kmAt(v, s);
  if (!p) return;
  const k = p.k, w = 1.1 * k, h = 0.75 * k, top = p.y - 2.2 * k, lw = Math.max(1, 0.03 * k);
  ctx.fillStyle = '#c9c5ba';
  ctx.fillRect(p.x - w * 0.42, top + h, 0.06 * k, p.y - top - h);
  ctx.fillRect(p.x + w * 0.36, top + h, 0.06 * k, p.y - top - h);
  ctx.fillStyle = '#f4f2ec'; ctx.fillRect(p.x - w / 2, top, w, h);
  ctx.fillStyle = '#c8102e'; ctx.fillRect(p.x - w / 2, top, w, h * 0.22);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(p.x - w / 2, top, w, lw);
  ctx.fillRect(p.x - w / 2, top + h - lw, w, lw);
  ctx.fillRect(p.x - w / 2, top, lw, h);
  ctx.fillRect(p.x + w / 2 - lw, top, lw, h);
  const fpx = Math.max(6, 0.42 * k), text = `${n} KM`;
  if (/** @type {any} */ (ctx).isRec) {
    const img = labelSprite(text, '#16181b', fpx, w * 0.9);
    if (img) {
      const dh = fpx * 1.15, dw = Math.min(w * 0.9, (img.width / img.height) * dh);
      ctx.fillStyle = '#16181b';
      /** @type {any} */ (ctx).drawMask(img, p.x - dw / 2, top + h * 0.62 - dh / 2, dw, dh);
      return;
    }
  }
  ctx.fillStyle = '#16181b'; ctx.font = `800 ${fpx}px ${FONT}`; ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, p.x, top + h * 0.62, w * 0.9);
}

/** whether a building stands between the lens and a lamp's head: its light goes on over the picture, and shone through the walls @param {View} v @param {number} s @param {[number, number]} at */
function hidLamp(v, s, at) {
  const T = v.tall;
  if (!T?.length) return false;
  const [x, y] = v.side(v.at(s), at[0] * (v.hw(s) + at[1]));
  return behindTall(tallNear(T, v.cam, 280), v.cam, x, y, v.landZ(x, y) + LAMP_H * tallOf(at[1]));
}
/** a lamp by the course, at night @param {View} v @param {Ctx} ctx @param {number} s @param {number} side */
export function lamp(v, ctx, s, side) {
  const at = v.lampPlace(s, side), p = at && v.pt(spot(v, s), at[0] * (v.hw(s) + at[1]));
  if (p && p.k > 0.3 && p.x > -4 * p.k && p.x < v.sc.W + 4 * p.k) lampPost(ctx, p, hidLamp(v, s, at) ? null : v.sc.shining, v.sc.artPx / v.sc.devDpr, tallOf(at[1]));
}
/** where a distance board at s stands on the picture, or null if it isn't drawn @param {View} v @param {number} s */
const kmAt = (v, s) => { const [sd, off, late] = v.kmPlace(s), p = late && !v._laid ? null : v.pt(spot(v, s), sd * (v.hw(s) + off)); return !p || p.k < 2 || p.d < 3 ? null : p; };
/**
 * All a distance board at s draws on the picture is in this box (css pixels, with room to spare: its legs, board,
 * edge and number, whose type may stand out past a small board), or an empty one off the picture if it draws nothing.
 * @param {View} v @param {number} s @returns {number[]}
 */
export function kmBox(v, s) {
  const p = kmAt(v, s);
  if (!p) return [-1e9, -1e9, -1e9, -1e9];
  const k = p.k, w = 1.1 * k, h = 0.75 * k, top = p.y - 2.2 * k, f = Math.max(6, 0.42 * k), m = Math.max(1, 0.03 * k) + 3;
  return [p.x - w / 2 - m, Math.min(top, top + h * 0.62 - f) - m, p.x + w / 2 + m, Math.max(p.y, top + h * 0.62 + f) + m];
}

// ------------------------------------------------------------ race day
/** @typedef {import('./chaseScenery.js').Thing} Thing */
/**
 * What is under a team's tent (the tent: structures.js): its shade on the ground and a couple of people.
 * @param {View} v @param {Ctx} ctx @param {Thing} t @param {number} s where it's sorted: the ground's height there, with no land
 */
export function underTent(v, ctx, t, s) {
  const z = v.gnd ? v.landZ(t.x, t.y) : v.z(s);
  if (keeping(v)) { // (far off, its shade alone: the people are with the far fans)
    const E = (/** @type {number} */ u, /** @type {number} */ w) => /** @type {Vec3} */ ([t.x + t.tx * u + t.ty * w, t.y + t.ty * u - t.tx * w, z + 0.02]);
    /** @type {any} */ (v).ref = [t.x, t.y]; ctx.globalAlpha = 0.28;
    v.poly(ctx, [E(-1.5, -1.5), E(1.5, -1.5), E(1.5, 1.5), E(-1.5, 1.5)], '#0f160a'); ctx.globalAlpha = 1;
    return;
  }
  const p = v.proj(t.x, t.y, z);
  if (!p || p.d < 3 || p.k < 0.25 || p.x < -12 * p.k || p.x > v.sc.W + 12 * p.k) return;
  const h = 1.5;
  /** @param {number} u @param {number} w @param {number} zz @returns {Vec3} */
  const C = (u, w, zz) => [t.x + t.tx * u + t.ty * w, t.y + t.ty * u - t.tx * w, z + zz];
  v.poly(ctx, [C(-h, -h, 0.02), C(h, -h, 0.02), C(h, h, 0.02), C(-h, h, 0.02)], 'rgba(15,22,10,0.28)');
  const cards = v.glv && v.glv.fans.ok && v.sc.pixel, art = v.artUnit() / 3;
  if (p.k > (cards ? 1.2 : 6)) for (const w of tentPeople(v, t, z)) {
    const q = v.proj(w.x, w.y, w.z);
    if (q && !(cards && q.k * art < blocksTo(w.who) - 0.01)) spectator(v, ctx, q, w.who); // (farther off, with the ground: standers.js)
  }
}
/** the two people under a team's tent @param {View} v @param {Thing} t @param {number} [z] */
export const tentPeople = (v, t, z = v.gnd ? v.landZ(t.x, t.y) : 0) => [0, 1].map((i) => {
  const u = (H1(t.seed, i + 1) - 0.5) * 2, w = (H1(t.seed, i + 3) - 0.5) * 2;
  return { x: t.x + t.tx * u + t.ty * w, y: t.y + t.ty * u - t.tx * w, z, who: v.sc.fan((t.seed % 100000) + i) };
});

/**
 * A metal crowd barrier of the run-in's, a banner on it. @param {View} v @param {Ctx} ctx @param {import('./ropes.js').Bar} b @param {Fog} fog
 */
export function barrier(v, ctx, b, fog) {
  if (keeping(v)) { farBarrier(v, ctx, b, fog); return; }
  const s = b.m, [q, o, q2, o2] = barrierEnds(v, b);
  /** (its feet on the ground beside the course, not at the course's middle's height: edge())
   * @param {import('./chase.js').Spot} Q @param {number} off @param {number} h @returns {Vec3} */
  const P = (Q, off, h) => v.edge(Q, off, h);
  /** @param {number} h0 @param {number} h1 */
  const panel = (h0, h1) => [P(q, o, h0), P(q2, o2, h0), P(q2, o2, h1), P(q, o, h1)];
  const p = v.proj(...P(q, o, 0));
  if (!p || p.k < 1) return;
  const ad = ADS[Math.floor(H1(Math.round(s / 2.5), 731) * ADS.length)];
  // a stripe, like a printed name: let into the banner, not laid on it (at the very same depth, now one showed and now the other, in shreds)
  for (const [h0, h1, c] of printed(ad)) v.poly(ctx, panel(h0, h1), fog(c, p.d));
  const a = v.proj(...P(q, o, 1.05)), e = v.proj(...P(q2, o2, 1.05));
  if (!a || !e) return;
  const bar = fog('#b8bcc0', p.d);
  if (v.sc.pp) { pxLine(ctx, [a.x, a.y, e.x, e.y], bar, 0.04 * p.k); pxLine(ctx, [p.x, p.y, a.x, a.y], bar, 0.04 * p.k); return; } // (never thinner than a pixel: it had gaps)
  ctx.strokeStyle = bar; ctx.lineWidth = Math.max(1, 0.04 * p.k);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(e.x, e.y); ctx.moveTo(p.x, p.y); ctx.lineTo(a.x, a.y); ctx.stroke();
}
/** its two ends: each its place along the way and how far across it @param {View} v @param {import('./ropes.js').Bar} b @returns {[import('./chase.js').Spot, number, import('./chase.js').Spot, number]} */
const barrierEnds = (v, { m, side, o, o2, over }) => [spot(v, m), side * o, spot(v, over ? m : m + 2.4), side * (o + (o2 - o) * 0.96)];

/** whether what is drawn is being kept (kept.js) @param {View} v */
const keeping = (v) => !!(/** @type {any} */ (v).keeps);
/** the same far off, all of it faces (kept.js): its rail and post a hand wide @param {View} v @param {Ctx} ctx @param {import('./ropes.js').Bar} bar @param {Fog} fog */
function farBarrier(v, ctx, bar, fog) {
  const s = bar.m, [q, o, q2, o2] = barrierEnds(v, bar);
  /** @param {number} a @param {number} b @param {string} c */
  const band = (a, b, c) => v.poly(ctx, [v.edge(q, o, a), v.edge(q2, o2, a), v.edge(q2, o2, b), v.edge(q, o, b)], c);
  const ad = ADS[Math.floor(H1(Math.round(s / 2.5), 731) * ADS.length)], [x, y] = v.edge(q, o, 0);
  /** @type {any} */ (v).ref = [x, y];
  for (const [h0, h1, c] of printed(ad)) band(h0, h1, fog(c, 0));
  band(1.01, 1.09, fog('#b8bcc0', 0));
}
/** a banner from the ground up: from and to what height (m), and in what color @param {string} ad its own @returns {[number, number, string][]} */
const printed = (ad) => [[0.12, 0.45, ad], [0.45, 0.6, ad === '#f4f4f0' ? '#1f4f9e' : '#f4f4f0'], [0.6, 0.95, ad]];
/** what is on the barriers */ const ADS = ['#c8102e', '#1f4f9e', '#f2c230', '#1d6b3c', '#f4f4f0', '#2b2b2b'];

/** the letters of a banner's word, five of its pixels high: each a stroke's x, y, width and height (they lap over each other where they join, so no edge
 * between them shows) @type {Record<string, [number, number[][]]>} */
const LETTERS = {
  A: [4, [[0, 1, 1, 4], [3, 1, 1, 4], [1, 0, 2, 1], [0, 3, 4, 1]]],
  F: [4, [[0, 0, 1, 5], [0, 0, 4, 1], [0, 2, 3, 1]]],
  H: [4, [[0, 0, 1, 5], [3, 0, 1, 5], [0, 2, 4, 1]]],
  I: [1, [[0, 0, 1, 5]]],
  N: [5, [[0, 0, 1, 5], [4, 0, 1, 5], [0, 1, 2, 1], [2, 2, 1, 1], [3, 3, 2, 1]]],
  R: [4, [[0, 0, 1, 5], [0, 0, 3, 1], [3, 1, 1, 1], [0, 2, 3, 1], [3, 3, 1, 2]]],
  S: [4, [[1, 0, 3, 1], [0, 1, 1, 1], [1, 2, 2, 1], [3, 3, 1, 1], [0, 4, 3, 1]]],
  T: [5, [[0, 0, 5, 1], [2, 0, 1, 5]]],
};
/**
 * The word on an arch's banner, on its slope, letter by letter, as large as the banner is: it grows as you come, a little each frame. A pixel of the
 * picture that a stroke only partly covers is only partly colored: in whole pixels alone the word hopped a size every few strides, and far off each
 * stroke was now one pixel wide and now two. @param {any} ctx @param {string} text @param {{ x: number, y: number }} A its left end
 * @param {{ x: number, y: number }} B @param {number} bh how high it is @param {string} col
 */
function bannerWord(ctx, text, A, B, bh, col) { // eslint-disable-line max-params -- one banner's word
  const m = ctx.getTransform(), a = m.a || 1, L = [...text].map((c) => LETTERS[c]), wide = L.reduce((w, l) => w + l[0] + 1, -1);
  const n = Math.min((bh * a) / 7, (Math.abs(B.x - A.x) * a * 0.8) / wide);
  if (n < 0.3) return;
  const at = (/** @type {number} */ X) => ((A.y + ((B.y - A.y) * ((X - m.e) / a - A.x)) / (B.x - A.x || 1)) * a) + m.f;
  /** a stroke's cuts along one way: its whole pixels, and what it has of the one at each end @param {number} p @param {number} q @returns {number[][]} */
  const cuts = (p, q) => {
    const P = Math.ceil(p - 1e-3), Q = Math.floor(q + 1e-3); if (P > Q) return [[P - 1, P, q - p]];
    return [[P - 1, P, P - p], [P, Q, 1], [Q, Q + 1, q - Q]].filter(([u, v, k]) => v > u && k > 0.03);
  };
  let X = (((A.x + B.x) / 2) * a + m.e) - (wide * n) / 2;
  for (const [w, strokes] of L) {
    const Y = at(X + (w * n) / 2) - 2.5 * n;
    for (const [x, y, u, h] of strokes) for (const [x0, x1, i] of cuts(X + x * n, X + (x + u) * n)) for (const [y0, y1, j] of cuts(Y + y * n, Y + (y + h) * n)) {
      ctx.fillStyle = i * j > 0.97 ? col : rgba(col, Math.round(i * j * 16) / 16);
      ctx.fillRect((x0 - m.e) / a, (y0 - m.f) / a, (x1 - x0) / a, (y1 - y0) / a);
    }
    X += (w + 1) * n;
  }
}

/**
 * An inflatable arch over the course, a banner across the top.
 * @param {View} v @param {Ctx} ctx @param {number} s @param {[string, string]} sign [text, color] @param {Fog} fog
 */
export function arch(v, ctx, s, [text, col], fog) {
  const q = spot(v, s), hw = v.hw(s - 0.5) + 0.7;
  /** (each leg on the ground where it stands: edge()) @param {number} off @param {number} h */
  const P = (off, h) => v.pt(q, off, h);
  const L0 = P(-hw, 0), R0 = P(hw, 0), L1 = P(-hw, 5.4), R1 = P(hw, 5.4);
  if (!L0 || !R0 || !L1 || !R1) return;
  // (each leg as thick as it is near, and the corners square: as one thick rounded line the top corners looked cut off)
  const k = (L0.k + R0.k) / 2, d = L0.d, bh = 2 * k, side = R1.x < L1.x ? -1 : 1, hl = (side * L0.k) / 2, hr = (side * R0.k) / 2;
  // the band across, in whole pixels of the picture: its edges step together where it slopes, and it is level where it all but is. Drawn as shapes
  // laid on each other, what showed of the red between edge and banner was less than a pixel, and came and went along it
  const m = ctx.getTransform(), g = m.a || 1, [A, B, wa, wb] = side < 0 ? [R1, L1, -hr, -hl] : [L1, R1, hl, hr], px = (/** @type {number} */ x) => Math.round(x * g + m.e);
  const even = (/** @type {number} */ p, /** @type {number} */ q) => (Math.abs(p - q) < 1.6 ? [(p + q) / 2, (p + q) / 2] : [p, q]);
  const [ca, cb] = even(A.y * g + m.f, B.y * g + m.f), even2 = Math.abs(wa - wb) * g < 1.6, [ha, hb] = (even2 ? [(wa + wb) / 2, (wa + wb) / 2] : [wa, wb]).map((w) => w * 2 * g), ta = ca - ha, tb = cb - hb, ba = ca + ha, bb = cb + hb;
  // (level, its height is so many whole pixels wherever it stands: with each edge rounded by itself it was one more, one less, from frame to frame, and far
  // off the white between its edges blinked)
  const high = even2 ? Math.max(2, Math.round(2 * ha)) : 0;
  const xa = px(A.x - wa), xb = px(B.x + wb), at = (/** @type {number} */ p, /** @type {number} */ q, /** @type {number} */ X) => Math.round(p + ((q - p) * (X + 0.5 - xa)) / Math.max(1, xb - xa));
  const under = (/** @type {import('./chase.js').Proj} */ P) => ((P === A ? ba : bb) - m.f) / g;
  /** a leg, f of its full thickness about its middle @param {number} f @param {string} c */
  const legs = (f, c) => {
    const l = hl * f, r = hr * f, tl = Math.abs(l), tr = Math.abs(r), foot = (1 - f) * 0.1; // (its outline shows under the feet too)
    ctx.fillStyle = c; // (up to the band and no farther: the 3D picture fills only shapes with no hollow in them, and faded, a lap showed)
    for (const Q of [[L0.x - l, L0.y - tl * foot, L1.x - l, under(L1), L1.x + l, under(L1), L0.x + l, L0.y - tl * foot],
      [R0.x - r, R0.y - tr * foot, R1.x - r, under(R1), R1.x + r, under(R1), R0.x + r, R0.y - tr * foot]]) {
      ctx.beginPath(); ctx.moveTo(Q[0], Q[1]); ctx.lineTo(Q[2], Q[3]); ctx.lineTo(Q[4], Q[5]); ctx.lineTo(Q[6], Q[7]); ctx.closePath(); ctx.fill();
    }
  };
  const dark = fog(shade(col, -0.35), d), red = fog(col, d), rim = ha + hb < 14 ? 0 : Math.max(1, Math.round(0.11 * (wa + wb) * g)); // (no edges where they'd be half of it)
  legs(1, dark); legs(0.78, red);
  /** columns of the band from x to y, its middle in one color @param {number} x @param {number} y @param {string} c @param {boolean} [foot] an edge along the bottom too */
  const band = (x, y, c, foot = false) => {
    for (let X = x, E; X < y; X = E) {
      const t = at(ta, tb, X), u = high ? t + high : at(ba, bb, X);
      for (E = X + 1; E < y && at(ta, tb, E) === t && (high || at(ba, bb, E) === u);) E++;
      const box = (/** @type {number} */ Y, /** @type {number} */ Z, /** @type {string} */ k) => { if (Z > Y) { ctx.fillStyle = k; ctx.fillRect((X - m.e) / g, (Y - m.f) / g, (E - X) / g, (Z - Y) / g); } };
      box(t, t + rim, dark); box(t + rim, foot ? u - rim : u, c); if (foot) box(Math.max(t + rim, u - rim), u, dark);
    }
  };
  const ia = px(A.x + wa), ib = px(B.x - wb);
  if (rim) band(xa, xa + rim, dark); band(xa + rim, ia, red); band(ia, ib, fog('#f6f4ee', d), true); band(ib, xb - rim, red); if (rim) band(xb - rim, xb, dark);
  ctx.fillStyle = rgba('#ffffff', 0.25); // the light down each leg and along the top
  for (const [A, B, h] of /** @type {[import('./chase.js').Proj, import('./chase.js').Proj, number][]} */ ([[L0, L1, hl], [R0, R1, hr]])) {
    const w = Math.abs(h);
    ctx.beginPath(); ctx.moveTo(A.x - w * 0.6, A.y - w * 0.1); ctx.lineTo(B.x - w * 0.6, B.y - w * 0.6); ctx.lineTo(B.x - w * 0.2, B.y - w * 0.6); ctx.lineTo(A.x - w * 0.2, A.y - w * 0.1); ctx.fill();
  }
  const mid = (/** @type {import('./chase.js').Proj} */ P) => ({ x: P.x, y: ((P === A ? ta + ba : tb + bb) / 2 - m.f) / g });
  bannerWord(ctx, text, mid(L1), mid(R1), bh, fog(shade(col, -0.2), d));
}
