// Things that stand on or by the course in the behind view (chase.js): a hall's roof, far
// landmarks, bridges, bales, a mill, the rope and its stakes, fans, km boards, the finish, and on
// race day team tents, buses, cars, crowd barriers and inflatable arches. Each is drawn in 3D
// through the view's camera.

import { clamp, mix, shade, rgba, fmtTime } from '../util.js';
import { standAt, standKind, drawMast, drawBoard, boardInfo } from './stadium.js';
import { drawSpectatorFront, kitFor } from './runner.js';
import { coachMark } from './coachFigure.js';
import { chaseBarrier, standPush } from './steeple.js';
import { drawInfieldItem, hallBanners, lampGlow } from './trackScenery.js';
import { rnd as H1, pxLine } from './pixelGround.js';
import { PixelImage } from './pixelImage.js';
import { PROJ, SIDE } from './sceneryShared.js';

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
const STAKE = 6;
const FONT = '"Barlow Condensed", sans-serif';
export const EX = 1.8; // the behind view's vertical exaggeration

/** @type {Map<string, PixelImage>} cached text sprites so km posts and arches record cleanly into WebGL */
const LABEL_IMGS = new Map();
/** @type {HTMLCanvasElement | null} */
let labelCv = null;
/**
 * Render a text label once into a PixelImage so it can go through RecCtx into the 3D sprite batch
 * without triggering fillText / mid-frame WebGL flushes.
 * @param {string} text @param {string} col @param {number} px @param {number} maxW
 */
export function labelSprite(text, col, px, maxW) {
  const fsz = Math.max(8, Math.min(64, Math.round(px / 4) * 4));
  const key = `${text}|${col}|${fsz}|${Math.round(maxW / fsz * 10)}`;
  let img = LABEL_IMGS.get(key);
  if (img) return img;
  const cv = (labelCv ??= document.createElement('canvas'));
  const cx = cv.getContext('2d', { willReadFrequently: true });
  if (!cx) return null;
  const font = `800 ${fsz}px ${FONT}`;
  cx.font = font;
  const tw = Math.ceil(Math.min(maxW > 0 ? Math.max(fsz * 0.5, (maxW / px) * fsz) : 1e9, cx.measureText(text).width));
  const w = Math.max(2, tw + 4), h = Math.max(2, Math.ceil(fsz * 1.15));
  if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
  cx.clearRect(0, 0, w, h);
  cx.font = font; cx.fillStyle = col; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.fillText(text, w / 2, h / 2, w - 2);
  const d = cx.getImageData(0, 0, w, h).data;
  img = new PixelImage(w, h, new Uint32Array(d.buffer.slice(0)));
  if (LABEL_IMGS.size > 256) LABEL_IMGS.clear();
  LABEL_IMGS.set(key, img);
  return img;
}

/** where a feature lies: bridges are centered on `at`; roofs and water start there @param {Feature} x */
const spanOf = (x) =>
    (x.type === 'bridge' ? [x.at - (x.len ?? 20) / 2, x.at + (x.len ?? 20) / 2] : [x.at, x.at + (x.len ?? 15)]);
/**
 * whether s is on one of the features (pad meters either side) @param {Feature[]} list @param {number} s @param
 * {number} [pad]
 */
export const inF = (list, s, pad = 0) =>
    list.some((x) => { const [a, b] = spanOf(x); return s >= a - pad && s <= b + pad; });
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

/**
 * An indoor hall seen from the camera, in place of the sky: walls, the trusses across the roof
 * and the banks of lights hung from them.
 * @param {View} v @param {Ctx} ctx @param {number} W @param {number} horizon
 * @param {{ x0: number, x1: number, y0: number, y1: number, h: number, long: boolean }} hl
 */
export function drawHall(v, ctx, W, horizon, hl) {
  const z0 = v.cam.z - 2.35, H = hl.h, g = ctx.createLinearGradient(0, 0, 0, Math.max(1, horizon));
  g.addColorStop(0, '#121418'); g.addColorStop(1, '#2b2e35');
  ctx.fillStyle = g; ctx.fillRect(-W * 0.3, -W * 0.3, W * 1.6, Math.max(0, horizon + 2 + W * 0.3));
  // past the edges, for a rolled camera
  /** @param {number[]} a @param {number[]} b @param {number} n */
  const seg = (a, b, n) =>
      Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  const corners = [[hl.x0, hl.y0], [hl.x1, hl.y0], [hl.x1, hl.y1], [hl.x0, hl.y1]];
  for (let w = 0; w < 4; w++) { // the walls, in strips so the near plane clips them cleanly
    const pts = seg(corners[w], corners[(w + 1) % 4], 12);
    for (let i = 0; i < 12; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      v.poly(ctx, [[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z0 + H], [a[0], a[1], z0 + H]], i % 2 ?
          '#2f3239' : '#2c2f36');
    }
  }
  hallBanners(v, ctx, z0); // banners hung along the walls (trackScenery.js)
  // trusses across the short way of the hall every 9 m, and lights hanging under them
  const along = hl.long ? [hl.x0, hl.x1] : [hl.y0, hl.y1];
  ctx.lineCap = 'butt';
  for (let u = along[0] + 6; u < along[1] - 3; u += 9) {
    const P = seg(hl.long ? [u, hl.y0] : [hl.x0, u], hl.long ? [u, hl.y1] : [hl.x1, u], 10);
    ctx.strokeStyle = '#5b606a';
    for (const [zz, lw] of [[H - 0.3, 0.25], [H - 2.0, 0.18]]) {
      for (let i = 0; i < 10; i++) v.line(ctx, v.proj(P[i][0], P[i][1], z0 + zz),
          v.proj(P[i + 1][0], P[i + 1][1], z0 + zz), lw);
    }
    for (let i = 1; i < 10; i++) {
      const p = v.proj(P[i][0], P[i][1], z0 + H - 2.6);
      if (!p || p.k < 0.4) continue;
      const lw = 1.6 * p.k, lh = Math.max(1.5, 0.4 * p.k);
      ctx.drawImage(lampGlow(), p.x - lw * 1.6, p.y + lh - lw * 0.8, lw * 3.2, lw * 2.4);
      ctx.fillStyle = '#4a4e56'; ctx.fillRect(p.x - lw / 2, p.y, lw, lh);
      ctx.fillStyle = '#fff8e0'; ctx.fillRect(p.x - lw / 2, p.y + lh * 0.6, lw, lh * 0.4);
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
 * An old mill beside the course: plastered walls on a stone base, a tiled roof, and a water wheel
 * turning in its race. It stands square to the course, close enough to pass under its eaves.
 * @param {View} v @param {Ctx} ctx @param {Feature} f @param {Fog} fog
 */
export function mill(v, ctx, f, fog) {
  const side = v.millSide.get(f) ?? 1, s0 = f.at + 2, c = v.at(s0), z0 = v.z(s0) - 0.3, o0 = v.hw(s0) + 5.5;
  const L = 15, Wd = 9, Hw = 6.5, Hr = 9.6;
  /** @param {number} u @param {number} w @param {number} h @returns {Vec3} */
  const P = (u, w, h) => [c.x + c.tx * u + c.ty * side * (o0 + w), c.y + c.ty * u - c.tx * side * (o0 + w), z0 + h];
  const dx = v.cam.x - c.x, dy = v.cam.y - c.y, cu = dx * c.tx + dy * c.ty, cv = (dx * c.ty - dy * c.tx) * side - o0;
  const d = v.proj(...P(0, 0, 3))?.d ?? 12, wallS = fog('#b7a383', d), win = fog('#3a3530', d), roofD =
      fog('#7c3a26', d);
  /** @param {number[][]} pts @param {string} col */
  const quad = (pts, col) => v.poly(ctx, pts.map(([u, w, h]) => P(u, w, h)), col);
  /**
   * a box face across u (an end) or along w = -0.03 (the front) @param {number} u0 @param {number} u1 @param {number}
   * h0 @param {number} h1
   */
  const front = (u0, u1, h0, h1, w = -0.03) => [[u0, w, h0], [u1, w, h0], [u1, w, h1], [u0, w, h1]];
  /** @param {number} u */
  const endFace = (u) => {
    const face = (/** @type {number} */ w0, /** @type {number} */ w1, /** @type {number} */ h0,
        /** @type {number} */ h1) => [[u, w0, h0], [u, w1, h0], [u, w1, h1], [u, w0, h1]];
    quad(face(0, Wd, 0, Hw), wallS);
    quad(face(0, Wd, 0, 1.1), fog('#8a7a62', d));
    quad([[u, 0, Hw], [u, Wd, Hw], [u, Wd / 2, Hr]], wallS);
    quad(face(3.3, 5.1, 0, 2.5), win);
    quad(face(3.7, 5.0, 3.8, 5.2), win);
  };
  if (cu < -L / 2) endFace(-L / 2);
  if (cu > L / 2) endFace(L / 2);
  if (cv < 0) { // the long wall facing the course
    quad(front(-L / 2, L / 2, 0, Hw, 0), fog('#d3c09f', d));
    quad(front(-L / 2, L / 2, 0, 1.2, 0), fog('#9c8a70', d));
    for (const u of [-6, -3, 0]) {
        quad(front(u - 0.1, u + 1.3, 3.5, 5.3, -0.02), fog('#ece4d2', d)); quad(front(u, u + 1.2, 3.6, 5.2), win); }
    quad(front(-4.6, -3.2, 0, 2.4), fog('#5b4632', d));
    quad(front(-1.5, -0.3, 1.5, 2.7), win);
    quad([[2, -1.6, 0.03], [7.5, -1.6, 0.03], [7.5, 0, 0.03], [2, 0, 0.03]], fog('#3f504e', d)); // the mill race
    millWheel(v, ctx, P, fog('#4b3b2b', d));
  }
  // the roof slope toward the course, with rows of tiles; seen from below, the eave's shadow
  const eave = [-L / 2 - 0.4, L / 2 + 0.4];
  if (v.cam.z - z0 > Hw + (cv * (Hr - Hw)) / (Wd / 2)) {
    quad([[eave[0], -0.5, Hw - 0.35], [eave[1], -0.5, Hw - 0.35], [eave[1], Wd / 2, Hr], [eave[0], Wd / 2, Hr]],
        fog('#9a4b31', d));
    for (const t of [0.25, 0.5, 0.75]) {
      const w = -0.5 + t * (Wd / 2 + 0.5), h = Hw - 0.35 + t * (Hr - Hw + 0.35);
      quad([[eave[0], w, h], [eave[1], w, h], [eave[1], w + 0.12, h + 0.09], [eave[0], w + 0.12, h + 0.09]], roofD);
    }
  } else if (cv < 0) quad(
      [[eave[0], -0.5, Hw - 0.35], [eave[1], -0.5, Hw - 0.35], [eave[1], 0, Hw], [eave[0], 0, Hw]], roofD);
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
 * outside, and the race clock on the infield just past it.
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
  // the race clock, a couple of meters past the line, facing the runners
  const Q = { a: v.at(s + 2), z: v.z(s + 2) }, off = -(v.hw(s + 2) + 1.6);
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
      mix('#f6f3df', haze, fd * 0.5)); return; }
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
}

/**
 * A fan by the course (the nearest are skipped: beside the lens they'd fill half the screen).
 * @param {View} v @param {Ctx} ctx @param {{ s: number, m: number, side: number, off: number, who?: import('./sceneryShared.js').Fan, tag?: string }} it
 */
export function fan(v, ctx, it) {
  const sc = v.sc, p = v.pt(spot(v, it.s), it.side * (v.hw(it.s) + it.off));
  // drawn until they leave the picture (dropped at 5.5 m, or once half the view tall, they went in plain sight at its
  // side); only one right at the lens is left out
  if (!p || p.k < 1.2 || p.d < 2.5 || p.x < -p.k * 1.5 || p.x > sc.W + p.k * 1.5) return;
  // (no fading as they come up beside the lens: they stay solid till they leave the picture)
  spectator(v, ctx, p, it.who ?? sc.fan(it.m));
  if (it.tag) coachMark(ctx, p.x, p.y, p.k, it.tag); // the coach: you
}
/**
 * a spectator facing the course at p @param {View} v @param {Ctx} ctx @param {import('./chase.js').Proj} p @param
 * {import('./sceneryShared.js').Fan} who
 */
function spectator(v, ctx, p, who) {
  const sc = v.sc;
  if (!sc.pp?.fan(ctx, p.x, p.y, p.k, who, sc.time, { cold: sc.cold })) drawSpectatorFront(ctx, p.x, p.y, p.k, who,
      sc.time, { cold: sc.cold });
}
/**
 * A thin fiberglass stake, a little taller than the rope, with a flag on some.
 * @param {View} v @param {Ctx} ctx @param {{ s: number, side: number }} it @param {Fog} fog
 */
export function stake(v, ctx, it, fog) {
  const p = v.pt(spot(v, it.s), it.side * v.hw(it.s));
  if (!p || p.k < 1.5) return;
  const w = clamp(0.028 * p.k, 1, 5), d = p.d;
  ctx.fillStyle = fog('#ece8de', d);
  if (v.sc.pp) { // whole device pixels, at least one wide: a thinner stake flickered in and out
    const m = ctx.getTransform(), A = Math.abs(m.a) || 1, n = Math.max(1, Math.round(w * A));
    const X = Math.round(m.a * p.x + m.e) - (n >> 1), Yb = Math.round(m.d * p.y + m.f), Yt = Math.round(m.d * (p.y - 0.95 *
        p.k) + m.f);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillRect(X, Yt, n, Math.max(1, Yb - Yt)); ctx.restore();
  } else ctx.fillRect(p.x - w / 2, p.y - 0.95 * p.k, w, 0.95 * p.k);
  if (H1(it.s, 61) >= 0.35) return;
  const t = p.y - 0.95 * p.k, fw = 0.26 * p.k * -it.side, wave = Math.sin(v.sc.time * 5 + it.s) * 0.03 * p.k;
  ctx.fillStyle = fog(['#e2231a', '#f5c400', '#1f5fbf', '#f4f4f0', '#e2231a'][Math.floor(H1(it.s, 62) * 5)], d);
  ctx.beginPath(); ctx.moveTo(p.x, t); ctx.lineTo(p.x + fw, t + 0.08 * p.k + wave); ctx.lineTo(p.x, t + 0.18 * p.k);
  ctx.fill();
}
/** a rope's points on the picture, x and y of each of its five @type {number[]} */
const ROPE_AT = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
/** where the ropes of the last few hundred meters stand: which each is (s, side), and its five points (x, y, z), a fixed
 * room for 512 of them a view (they stand still: worked out again every frame, they were the most of a frame's garbage)
 * @typedef {{ G: any, T: any, K: Float64Array, P: Float64Array }} Ropes @type {WeakMap<object, Ropes>} */
const ROPES = new WeakMap();
/** where in its list ropeWorld's last answer starts */ let ROPE_O = 0;
/** the points of the rope from s on, on one side, in the list given back from ROPE_O
 * @param {View} v @param {number} s0 @param {number} side */
function ropeWorld(v, s0, side) {
  let R = ROPES.get(v);
  if (!R || R.G !== v.gnd || R.T !== v.terrain) ROPES.set(v, (R = { G: v.gnd, T: v.terrain, K: new Float64Array(1024).fill(NaN), P: new Float64Array(512 * 15) }));
  const i = (((s0 >> 1) & 255) << 1) | (side > 0 ? 1 : 0), { K, P } = R;
  ROPE_O = i * 15;
  if (K[i * 2] === s0 && K[i * 2 + 1] === side) return P;
  K[i * 2] = s0; K[i * 2 + 1] = side;
  for (let j = 0, o = i * 15; j < 5; j++, o += 3) {
    const s = s0 + j * 0.5, u = (((s % STAKE) + STAKE) % STAKE) / STAKE, off = side * v.hw(s);
    v.sideTo(v.at(s), off);
    P[o] = SIDE[0]; P[o + 1] = SIDE[1];
    // (on the ground at the course's edge, as the stakes are)
    P[o + 2] = v.z(s) + v.bank(s, off) + 0.86 - 0.09 * Math.sin(Math.PI * u);
  }
  return P;
}
/**
 * Two meters of rope along an edge, sagging between the stakes.
 * @param {View} v @param {Ctx} ctx @param {{ s: number, side: number }} it @param {Fog} fog
 */
export function rope(v, ctx, it, fog) {
  /** @type {number[]} */
  let pts = ROPE_AT; // (kept from rope to rope: a list grown a point at a time, a rope, was much of a frame's garbage)
  let k0 = 0, d0 = 0, n = 0;
  const R = ropeWorld(v, it.s, it.side), o = ROPE_O;
  for (let i = o; i < o + 15; i += 3) {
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
  if (v.sc.pp) pxLine(ctx, pts, fog(ROPE, d0), 0.016 * k0);
  else {
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.strokeStyle = fog(ROPE, d0); ctx.lineWidth = clamp(0.016 * k0, 1, 2.4);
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
      ctx.drawImage(/** @type {any} */ (img), p.x - dw / 2, top + h * 0.62 - dh / 2, dw, dh);
      return;
    }
  }
  ctx.fillStyle = '#16181b'; ctx.font = `800 ${fpx}px ${FONT}`; ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, p.x, top + h * 0.62, w * 0.9);
}

/** where a distance board at s stands on the picture, or null if it isn't drawn @param {View} v @param {number} s */
const kmAt = (v, s) => { const p = v.pt(spot(v, s), -(v.hw(s) + 0.6)); return !p || p.k < 2 || p.d < 3 ? null : p; };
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
/** @typedef {{ side: string, end: string, top: string }} BoxColors */
/**
 * A box on the ground: center (x, y), long axis (ax, ay), size [length, width, z0, z1]; the faces
 * toward the camera, shaded by the light.
 * @param {View} v @param {Ctx} ctx @param {{ x: number, y: number, ax: number, ay: number }} at
 * @param {[number, number, number, number]} size @param {{ cols: BoxColors, fog: Fog, d: number }} o
 */
function box(v, ctx, { x, y, ax, ay }, [L, Wd, z0, z1], { cols, fog, d }) {
  const nx = ay, ny = -ax, hl = L / 2, hw = Wd / 2, cam = v.cam, sunAz = v.sc.theme.sun[0] * TAU;
  /** @param {number} u @param {number} w @param {number} z @returns {Vec3} */
  const C = (u, w, z) => [x + ax * u + nx * w, y + ay * u + ny * w, z];
  /** @type {[number, number, number, number, string][]} [u, w] of the face's center, its normal, its color */
  const faces = [[0, -hw, -nx, -ny, cols.side], [0, hw, nx, ny, cols.side], [-hl, 0, -ax, -ay, cols.end],
      [hl, 0, ax, ay, cols.end]];
  for (const [u, w, nX, nY, col] of faces) {
    if ((cam.x - (x + ax * u + nx * w)) * nX + (cam.y - (y + ay * u + ny * w)) * nY <= 0) continue;
    const du = u ? 0 : hl, dw = u ? hw : 0; // its half extents along the face
    const pts = [C(u - du, w - dw, z0), C(u + du, w + dw, z0), C(u + du, w + dw, z1), C(u - du, w - dw, z1)];
    v.poly(ctx, pts, fog(shade(col, (nX * Math.cos(sunAz) + nY * Math.sin(sunAz)) * 0.12 - 0.04), d));
  }
  if (cam.z > z1) v.poly(ctx, [C(-hl, -hw, z1), C(hl, -hw, z1), C(hl, hw, z1), C(-hl, hw, z1)], fog(cols.top, d));
  return C;
}

/**
 * A race-day thing (a team tent, a bus or a car), standing on the ground where it is (or at s's height, with no
 * ground: s is wherever along the course it's sorted, which changes as another stretch comes nearer).
 * @param {View} v @param {Ctx} ctx @param {Thing} t @param {number} s @param {Fog} fog
 */
export function thing(v, ctx, t, s, fog) {
  const z = v.gnd ? v.landZ(t.x, t.y) : v.z(s), p = v.proj(t.x, t.y, z);
  if (!p || p.d < 3 || p.k < 0.25 || p.x < -12 * p.k || p.x > v.sc.W + 12 * p.k) return;
  const d = p.d, at = { x: t.x, y: t.y, ax: t.tx, ay: t.ty };
  switch (t.kind) {
    case 'tent': return tent(v, ctx, t, { z, k: p.k, d, fog });
    case 'bus': { // a yellow school bus, side on to the field
      const yel = '#f0b416';
      const C = box(v, ctx, at, [11, 2.5, z + 0.35, z + 3],
          { cols: { side: yel, end: shade(yel, -0.05), top: '#e8e4d8' }, fog, d });
      if (p.k > 0.8) busWindows(v, ctx, t, C, { z, d, fog });
      return;
    }
    case 'car': { // parked nose in, in a row
      const cols = ['#c8ccd0', '#2b2f36', '#8a1c22', '#1f3f6e', '#e8e8e4', '#5a6068', '#2f5a3a'];
      const col = cols[Math.floor(H1(t.seed, 5) * cols.length)];
      box(v, ctx, { ...at, ax: -t.ty, ay: t.tx }, [4.4, 1.8, z + 0.2, z + 0.95],
          { cols: { side: col, end: shade(col, -0.08), top: shade(col, 0.08) }, fog, d });
      box(v, ctx, { x: t.x - t.ty * 0.2, y: t.y + t.tx * 0.2, ax: -t.ty, ay: t.tx }, [2.4, 1.6, z + 0.95, z + 1.45],
        { cols: { side: '#323a42', end: '#2a3138', top: shade(col, 0.05) }, fog, d });
    }
  }
}
/**
 * The bus's windows and its rubbing strip, on the sides the camera sees.
 * @param {View} v @param {Ctx} ctx @param {Thing} t @param {(u: number, w: number, z: number) => Vec3} C @param {{ z:
 *   number, d: number, fog: Fog }} o
 */
function busWindows(v, ctx, t, C, { z, d, fog }) {
  const ax = t.tx, ay = t.ty;
  for (const w of [-1.26, 1.26]) {
    if ((v.cam.x - (t.x + ay * w)) * ay * w + (v.cam.y - (t.y - ax * w)) * -ax * w <= 0) continue;
    const s = w * 1.01;
    v.poly(ctx, [C(-4.8, s, z + 1.75), C(4.6, s, z + 1.75), C(4.6, s, z + 2.55), C(-4.8, s, z + 2.55)],
        fog('#2a3036', d));
    v.poly(ctx, [C(-5.5, s, z + 1.2), C(5.5, s, z + 1.2), C(5.5, s, z + 1.3), C(-5.5, s, z + 1.3)], fog('#1b1b1b', d));
  }
}
/**
 * A pop-up canopy in team colors: shade beneath, a couple of people, four legs, a peaked roof and
 * a valance with the team's color band.
 * @param {View} v @param {Ctx} ctx @param {Thing} t @param {{ z: number, k: number, d: number, fog: Fog }} o
 */
function tent(v, ctx, t, { z, k, d, fog }) {
  const kit = t.team ? kitFor(t.team) : { primary: '#2f5c9e', secondary: '#ffffff' }, col = kit.primary;
  const ax = t.tx, ay = t.ty, nx = ay, ny = -ax, h = 1.5, cam = v.cam, sunAz = v.sc.theme.sun[0] * TAU;
  const lx = Math.cos(sunAz), ly = Math.sin(sunAz);
  /** @param {number} u @param {number} w @param {number} zz @returns {Vec3} */
  const C = (u, w, zz) => [t.x + ax * u + nx * w, t.y + ay * u + ny * w, z + zz];
  /** @param {number} zz */
  const square = (zz) => [C(-h, -h, zz), C(h, -h, zz), C(h, h, zz), C(-h, h, zz)];
  v.poly(ctx, square(0.02), 'rgba(15,22,10,0.28)');
  if (k > 6) for (let i = 0; i < 2; i++) {
    const q = v.proj(...C((H1(t.seed, i + 1) - 0.5) * 2, (H1(t.seed, i + 3) - 0.5) * 2, 0));
    if (q) spectator(v, ctx, q, v.sc.fan((t.seed % 100000) + i));
  }
  ctx.strokeStyle = fog('#d8d8d4', d); ctx.lineWidth = Math.max(1, 0.05 * k); ctx.beginPath();
  for (const [u, w] of [[-h, -h], [h, -h], [h, h], [-h, h]]) {
    const a = v.proj(...C(u, w, 0)), b = v.proj(...C(u, w, 2.1));
    if (a && b) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
  }
  ctx.stroke();
  if (cam.z < z + 2.4) v.poly(ctx, square(2.4), fog(shade(col, -0.45), d)); // the underside in shadow
  const top = C(0, 0, 3.15);
  /** @type {[number[], number[], number, number][]} */
  const sides = [[[-h, -h], [h, -h], -nx, -ny], [[h, -h], [h, h], ax, ay], [[h, h], [-h, h], nx, ny],
      [[-h, h], [-h, -h], -ax, -ay]];
  for (const [[u0, v0], [u1, v1], fx, fy] of sides) { // a roof face is seen when the camera is above its plane
    const c0 = C(u0, v0, 2.4), c1 = C(u1, v1, 2.4), m = [0, 1, 2].map((i) => (c0[i] + c1[i] + top[i]) / 3);
    const n = [fx * 0.75, fy * 0.75, 1.5 / 2.1];
    if ((cam.x - m[0]) * n[0] + (cam.y - m[1]) * n[1] + (cam.z - m[2]) * n[2] <= 0) continue;
    v.poly(ctx, [c0, c1, top], fog(shade(col, (fx * lx + fy * ly) * 0.14 + 0.04), d));
  }
  const val = sides.map(([[u0, v0], [u1, v1], fx, fy]) =>
      ({ q: [C(u0, v0, 2.1), C(u1, v1, 2.1), C(u1, v1, 2.4), C(u0, v0, 2.4)], fx, fy,
    dist: Math.hypot(t.x + fx * h - cam.x, t.y + fy * h - cam.y) }));
  val.sort((a, b) => b.dist - a.dist);
  for (const { q, fx, fy } of val) {
    if (!v.poly(ctx, q, fog(shade(col, (fx * lx + fy * ly) * 0.1 - 0.05), d)) || k <= 3) continue;
    const [a0, a1, a2, a3] = q;
    /** @param {Vec3} A @param {Vec3} B @param {number} f @returns {Vec3} */
    const mid = (A, B, f) => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f];
    v.poly(ctx, [mid(a0, a3, 0.38), mid(a1, a2, 0.38), mid(a1, a2, 0.62), mid(a0, a3, 0.62)], fog(kit.secondary, d));
  }
}

/**
 * Metal crowd barriers along the run-in, a banner on each panel. @param {View} v @param {Ctx} ctx @param {number} s
 * @param {number} side @param {Fog} fog
 */
export function barrier(v, ctx, s, side, fog) {
  const q = spot(v, s), q2 = spot(v, s + 2.4), o = side * (v.hw(s) + 0.2);
  const o2 = side * (v.hw(s + 2.4) + 0.2);
  /** (its feet on the ground beside the course, not at the course's middle's height: edge())
   * @param {import('./chase.js').Spot} Q @param {number} off @param {number} h @returns {Vec3} */
  const P = (Q, off, h) => v.edge(Q, off, h);
  /** @param {number} h0 @param {number} h1 */
  const panel = (h0, h1) => [P(q, o, h0), P(q2, o2, h0), P(q2, o2, h1), P(q, o, h1)];
  const p = v.proj(...P(q, o, 0));
  if (!p || p.k < 1) return;
  const ADS = ['#c8102e', '#1f4f9e', '#f2c230', '#1d6b3c', '#f4f4f0', '#2b2b2b'];
  const ad = ADS[Math.floor(H1(Math.round(s / 2.5), 731) * ADS.length)];
  v.poly(ctx, panel(0.12, 0.95), fog(ad, p.d));
  // a stripe, like a printed name
  if (p.k > 6) v.poly(ctx, panel(0.45, 0.6), fog(ad === '#f4f4f0' ? '#1f4f9e' : '#f4f4f0', p.d));
  const a = v.proj(...P(q, o, 1.05)), b = v.proj(...P(q2, o2, 1.05));
  if (!a || !b) return;
  ctx.strokeStyle = fog('#b8bcc0', p.d); ctx.lineWidth = Math.max(1, 0.04 * p.k);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.moveTo(p.x, p.y); ctx.lineTo(a.x, a.y); ctx.stroke();
}

/**
 * The start's arch. The race begins with the camera a few meters behind it, so it fades out as a leg or the banner comes
 * within ARCH_FAR meters, and is gone by ARCH_NEAR: beside the lens, a leg filled a side of the picture.
 * @param {View} v @param {Ctx} ctx @param {Fog} fog
 */
export function startArch(v, ctx, fog) {
  const q = spot(v, 0), hw = v.hw(-0.5) + 0.7, L = v.edge(q, -hw), R = v.edge(q, hw), c = v.cam;
  // (the nearest point, on the ground, of the line from leg to leg: the banner is over it)
  const dx = R[0] - L[0], dy = R[1] - L[1], u = clamp(((c.x - L[0]) * dx + (c.y - L[1]) * dy) / (dx * dx + dy * dy), 0, 1);
  const k = clamp((Math.hypot(L[0] + dx * u - c.x, L[1] + dy * u - c.y) - ARCH_NEAR) / (ARCH_FAR - ARCH_NEAR), 0, 1);
  if (!k) return;
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * k;
  arch(v, ctx, 0, ['START', '#1f4f9e'], fog);
  ctx.globalAlpha = a0;
}
const ARCH_NEAR = 5.5, ARCH_FAR = 9;

/**
 * An inflatable arch over the course, a banner across the top.
 * @param {View} v @param {Ctx} ctx @param {number} s @param {[string, string]} sign [text, color] @param {Fog} fog
 */
export function arch(v, ctx, s, [text, col], fog) {
  const q = spot(v, s), hw = v.hw(s - 0.5) + 0.7;
  /** (each leg on the ground where it stands: edge()) @param {number} off @param {number} h */
  const P = (off, h) => v.pt(q, off, h);
  const L0 = P(-hw, 0), R0 = P(hw, 0), L1 = P(-hw, 4.6), R1 = P(hw, 4.6);
  if (!L0 || !R0 || !L1 || !R1) return;
  const k = (L0.k + R0.k) / 2, d = L0.d, tube = 1.0 * k, bh = 0.75 * k;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [c, w] of /** @type {[string, number][]} */ (
      [[fog(shade(col, -0.35), d), tube], [fog(col, d), tube * 0.78]])) {
    ctx.strokeStyle = c; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(L0.x, L0.y); ctx.lineTo(L1.x, L1.y); ctx.lineTo(R1.x, R1.y); ctx.lineTo(R0.x, R0.y);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba('#ffffff', 0.25); ctx.lineWidth = tube * 0.2;
  ctx.beginPath(); ctx.moveTo(L0.x - tube * 0.2, L0.y); ctx.lineTo(L1.x - tube * 0.2, L1.y - tube * 0.2);
  ctx.lineTo(R1.x, R1.y - tube * 0.2); ctx.stroke();
  ctx.fillStyle = fog('#f6f4ee', d); ctx.beginPath();
  for (const [P0, sx, sy] of /** @type {[import('./chase.js').Proj, number, number][]} */ (
      [[L1, 1, -1], [R1, -1, -1], [R1, -1, 1], [L1, 1, 1]])) {
    ctx.lineTo(P0.x + sx * tube * 0.5, P0.y + (sy * bh) / 2);
  }
  ctx.fill();
  const tcol = fog(shade(col, -0.2), d), fpx = Math.max(7, bh * 0.82), maxW = Math.abs(R1.x - L1.x) * 0.8;
  const cx = (L1.x + R1.x) / 2, cy = (L1.y + R1.y) / 2 + bh * 0.04;
  if (/** @type {any} */ (ctx).isRec) {
    const img = labelSprite(text, tcol, fpx, maxW);
    if (img) {
      const dh = fpx * 1.15, dw = Math.min(maxW, (img.width / img.height) * dh);
      ctx.drawImage(/** @type {any} */ (img), cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.lineCap = 'butt';
      return;
    }
  }
  ctx.fillStyle = tcol; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 ${fpx}px ${FONT}`;
  ctx.fillText(text, cx, cy, maxW);
  ctx.lineCap = 'butt';
}
