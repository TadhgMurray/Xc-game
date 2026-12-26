// The course's own features in the side view: water crossings, the old mill, the bridge over the
// parkway, a covered stretch, and the finish gantry with its clock. Each has a back layer (behind
// the runners) or a front one (over them), or both.

import { clamp, mix, rgba, fmtTime } from '../util.js';
import { roundRect } from './runner.js';
import { poly, polyline, disc } from './backdrop.js';
import { H1, TAU, drawRailing } from './sideView.js';
import { sunClear } from './chaseRunner.js';

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./sceneTypes.js').SceneFeature} Feature */
/** @typedef {'back' | 'front'} Layer */

/** @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {Layer} layer */
export function drawFeatures(sc, ctx, s0, s1, layer) {
  for (const f of sc.track.features) {
    const len = f.len ?? 0;
    if (f.at + len + 20 < s0 || f.at - 20 > s1) continue;
    const key = `${f.type}|${layer}`;
    if (key === 'water|back') water(sc, ctx, f.at, f.at + len);
    else if (key === 'mill|back') millBack(sc, ctx, f.at);
    else if (key === 'mill|front') millFront(sc, ctx, f.at);
    else if (key === 'bridge|front') bridge(sc, ctx, f);
    else if (key === 'barn|back') barnBack(sc, ctx, f.at, f.at + len);
    else if (key === 'barn|front') barnFront(sc, ctx, f.at, f.at + len);
    else if (key === 'roof|front') roof(sc, ctx, f.at, f.at + len);
  }
  const D = sc.track.D;
  if (s1 <= D - 40 || s0 >= D + 20) return;
  if (layer === 'front') clock(sc, ctx);
  else if (!sc.course.track) gantry(sc, ctx);
}

/** a water crossing: muddy banks, the water, ripples and glints @param {Scene} sc @param {Ctx} ctx
 * @param {number} a @param {number} b */
function water(sc, ctx, a, b) {
  const tr = sc.track, ppm = sc.ppm, len = b - a, th = sc.theme;
  // muddy banks first, a little wider than the water
  ctx.fillStyle = rgba(mix(th.dirt, '#2e2016', 0.4), 0.8);
  ctx.beginPath(); ctx.moveTo(sc.sx(a - 1.2), sc.gy(a - 1.2));
  for (let s = a - 1.2; s <= b + 1.2; s += 1) ctx.lineTo(sc.sx(s), sc.ly(s, tr.widthAt(clamp(s, 0, tr.D))));
  ctx.lineTo(sc.sx(b + 1.2), sc.gy(b + 1.2)); ctx.closePath(); ctx.fill();
  const wg = ctx.createLinearGradient(0, sc.ly(a, tr.widthAt(a)), 0, sc.gy(a));
  wg.addColorStop(0, mix(th.sky[1], '#9cc0cc', 0.45)); wg.addColorStop(0.45, mix('#6f97a6', th.sky[1], 0.2));
  wg.addColorStop(1, '#2f4b57');
  ctx.fillStyle = wg;
  ctx.beginPath(); ctx.moveTo(sc.sx(a), sc.gy(a) - 2);
  for (let s = a; s <= b; s += 1) ctx.lineTo(sc.sx(s), sc.ly(s, tr.widthAt(s) - 0.2));
  for (let s = b; s >= a; s -= 1) ctx.lineTo(sc.sx(s), sc.gy(s) - 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,238,242,0.55)'; ctx.lineWidth = Math.max(1, ppm * 0.04);
  for (let k = 0; k < 22; k++) {
    const s = a + H1(k, 81) * len, x = sc.sx(s), y = sc.ly(s, H1(k, 82) * tr.widthAt(s));
    polyline(ctx, x, y, x + (0.5 + Math.sin(sc.time * 2 + k) * 0.3) * ppm, y);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let k = 0; k < 7; k++) {
    const l = (0.1 + 0.8 * H1(k, 83)) * tr.widthAt(a), x = sc.sx(a + ((H1(k, 84) * len + sc.time * 0.6) % len));
    ctx.fillRect(x, sc.ly(a, l), Math.min(sc.sx(b) - x, (1.5 + H1(k, 85) * 3) * ppm), Math.max(1, ppm * 0.06));
  }
}

/** the mill behind the course: walls, roof and windows, and its shadow over the course
 * @param {Scene} sc @param {Ctx} ctx @param {number} at */
function millBack(sc, ctx, at) {
  const ppm = sc.ppm, a = at - 7, b = at + 7, w = sc.track.widthAt(at), yb = sc.ly(at, w + 0.3), hh = 7 * ppm;
  ctx.fillStyle = '#d9c8a5'; ctx.fillRect(sc.sx(a - 3), yb - hh, (b - a + 6) * ppm, hh);
  poly(ctx, '#b1583a', sc.sx(a - 4), yb - hh, sc.sx(at), yb - hh - 2.2 * ppm, sc.sx(b + 4), yb - hh);
  ctx.fillStyle = '#5c4a3a';
  for (let k = 0; k < 4; k++) {
    ctx.fillRect(sc.sx(a + k * 4), yb - hh * 0.75, 1.2 * ppm, 1.4 * ppm);
    ctx.fillRect(sc.sx(a + k * 4), yb - hh * 0.4, 1.2 * ppm, 1.4 * ppm);
  }
  poly(ctx, 'rgba(0,0,0,0.25)', sc.sx(a), sc.gy(a), sc.sx(a), sc.ly(a, w), sc.sx(b), sc.ly(b, w), sc.sx(b), sc.gy(b));
}

/** its portico over the runners, and the waterwheel below the bank
 * @param {Scene} sc @param {Ctx} ctx @param {number} at */
function millFront(sc, ctx, at) {
  const ppm = sc.ppm, a = at - 7, b = at + 7, y0 = sc.gy(at) - 3.4 * ppm;
  ctx.fillStyle = '#a14d31'; ctx.fillRect(sc.sx(a), y0 - 0.5 * ppm, (b - a) * ppm, 0.5 * ppm);
  ctx.fillStyle = '#c9b48d'; ctx.fillRect(sc.sx(a), y0, (b - a) * ppm, 0.35 * ppm);
  for (const ps of [a, at, b]) {
    ctx.fillStyle = '#cdb994'; ctx.fillRect(sc.sx(ps) - 0.25 * ppm, y0, 0.5 * ppm, sc.gy(ps) - y0);
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(sc.sx(ps) + 0.05 * ppm, y0, 0.2 * ppm, sc.gy(ps) - y0);
  }
  const wx = sc.sx(b + 3), wy = sc.gy(b + 3) + 1.4 * ppm, wr = 1.8 * ppm, x0 = sc.sx(b + 0.8);
  ctx.fillStyle = '#8e8676'; ctx.fillRect(sc.sx(b + 0.4), sc.gy(b + 3) + 0.2 * ppm, 5.2 * ppm, 3.6 * ppm);
  const mg = ctx.createLinearGradient(0, wy - wr * 0.2, 0, wy + wr * 1.3);
  mg.addColorStop(0, '#5f7c88'); mg.addColorStop(1, '#2c3d45');
  ctx.fillStyle = mg; ctx.fillRect(x0, wy - wr * 0.1, 4.4 * ppm, wr * 1.4);
  ctx.strokeStyle = 'rgba(235,242,245,0.6)'; ctx.lineWidth = 1;
  for (let k = 0; k < 5; k++) {
    const yy = wy + wr * (0.05 + k * 0.22), xo = (sc.time * 30 + k * 23) % (4 * ppm);
    polyline(ctx, x0 + xo, yy, x0 + xo + 0.6 * ppm, yy);
  }
  ctx.strokeStyle = '#4a3828'; ctx.lineWidth = Math.max(2, ppm * 0.15);
  ctx.beginPath(); ctx.arc(wx, wy, wr, 0, TAU); ctx.stroke();
  for (let k = 0; k < 8; k++) {
    const ang = sc.time * 0.8 + k * TAU / 8;
    polyline(ctx, wx, wy, wx + Math.cos(ang) * wr * 1.12, wy + Math.sin(ang) * wr * 1.12);
  }
}

/** the bridge: the parkway's traffic in the void below the deck, the abutments, and the stone
 * parapet with a railing on it @param {Scene} sc @param {Ctx} ctx @param {Feature} f */
function bridge(sc, ctx, f) {
  const ppm = sc.ppm, H = sc.H, len = f.len ?? 0, a = f.at - len / 2, b = f.at + len / 2;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(sc.sx(a), sc.gy(a));
  for (let s = a; s <= b; s += 2) ctx.lineTo(sc.sx(s), sc.gy(s));
  ctx.lineTo(sc.sx(b), H); ctx.lineTo(sc.sx(a), H); ctx.closePath(); ctx.clip();
  const gyMid = sc.gy(f.at);
  ctx.fillStyle = '#4b5158'; ctx.fillRect(sc.sx(a), gyMid, (b - a) * ppm, H);
  ctx.fillStyle = '#2f3338'; ctx.fillRect(sc.sx(a), gyMid + 2.2 * ppm, (b - a) * ppm, H);
  ctx.fillStyle = '#e8d36a';
  for (let s = a; s < b; s += 4) ctx.fillRect(sc.sx(s), gyMid + 3.6 * ppm, 1.5 * ppm, 0.12 * ppm);
  for (let k = 0; k < 4; k++) {
    const span = (b - a + 10) * ppm, dir = k % 2 ? 1 : -1;
    const cx = sc.sx(a - 5) + (((sc.time * dir * (6 + k) * ppm + k * span * 0.27) % span) + span) % span;
    car(ctx, cx, gyMid + (k % 2 ? 3.1 : 4.6) * ppm, ppm, ['#b23a3a', '#d8d8d8', '#2b5a8a', '#3a3a3a'][k]);
  }
  ctx.restore();
  // abutments: stone walls the deck sits on, with the bank sloping down beside them
  for (const [e, dir] of [[a, 1], [b, -1]]) {
    const x = sc.sx(e), y = sc.gy(e) + 0.6 * ppm, bw = 1.6 * ppm, x0 = dir > 0 ? x : x - bw;
    ctx.fillStyle = '#7d7566'; ctx.fillRect(x0, y, bw, H - y);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(dir > 0 ? x + bw * 0.7 : x - bw, y, bw * 0.3, H - y);
    ctx.strokeStyle = 'rgba(40,35,30,0.3)'; ctx.lineWidth = 1;
    for (let yy = y + 0.5 * ppm; yy < H; yy += 0.5 * ppm) polyline(ctx, x0, yy, x0 + bw, yy);
  }
  drawRailing(sc, ctx, f, () => -0.05, [0.75, 0.45]);
  ctx.fillStyle = '#8e8676';
  ctx.beginPath(); ctx.moveTo(sc.sx(a), sc.gy(a) + 0.15 * ppm);
  for (let s = a; s <= b; s += 2) ctx.lineTo(sc.sx(s), sc.gy(s) - 0.75 * ppm);
  ctx.lineTo(sc.sx(b), sc.gy(b) + 0.15 * ppm);
  for (let s = b; s >= a; s -= 2) ctx.lineTo(sc.sx(s), sc.gy(s) + 0.6 * ppm);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,35,30,0.35)'; ctx.lineWidth = 1;
  for (let s = a; s < b; s += 1.2) polyline(ctx, sc.sx(s), sc.gy(s) - 0.75 * ppm, sc.sx(s), sc.gy(s) + 0.6 * ppm);
}

/** a car on the parkway @param {Ctx} ctx @param {number} cx @param {number} cy @param {number} ppm @param {string} col
 */
function car(ctx, cx, cy, ppm, col) {
  const L = 4.2 * ppm, Hc = 0.7 * ppm;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(cx + 0.1 * ppm, cy - 0.05 * ppm, L, 0.15 * ppm);
  ctx.fillStyle = col; roundRect(ctx, cx, cy - Hc, L, Hc * 0.75, 0.18 * ppm); ctx.fill();
  poly(ctx, col, cx + L * 0.22, cy - Hc, cx + L * 0.32, cy - Hc * 1.65, cx + L * 0.7, cy - Hc * 1.65, cx + L * 0.82,
    cy - Hc);
  poly(ctx, 'rgba(170,200,220,0.75)', cx + L * 0.28, cy - Hc * 1.02, cx + L * 0.35, cy - Hc * 1.55, cx + L * 0.67,
    cy - Hc * 1.55, cx + L * 0.76, cy - Hc * 1.02);
  for (const wx of [0.2, 0.8]) disc(ctx, cx + L * wx, cy - 0.22 * ppm, 0.3 * ppm, '#151515');
}

/** The barn at Hopkinton (barn.js), its near wall and roof left off so the race shows: its height at the eaves, the ridge and the loft, m, and how
 * far past the way the posts, the stalls' fronts and the far wall stand */
const BARN = { eave: 4.9, ridge: 8.3, loft: 2.72, post: 0.8, stall: 1.95, wall: 4.6 };
/** a post every so many meters of it, from a to b @param {number} a @param {number} b */
const posts = (a, b) => Array.from({ length: 6 }, (_, i) => a + 0.45 + ((b - a - 0.9) * i) / 5);
/** how far along and how much nearer the sun's light comes for each meter down, there */ const SUN_A = 1.39, SUN_B = 0.47;
/** where it gets in at the near end: from u0 to u1 across from the far side, z0 to z1 up, how bright @type {number[][]} */
const SUNNY = [[4.5, 8.4, 0, 3.5, 0.4], ...Array.from({ length: 7 }, (_, i) => [4.62 + i * 0.53, 5.05 + i * 0.53, 3.86, 4.45, 0.26]), [4.4, 5.15, 5.65, 7.05, 0.22], [10.8, 10.95, 0, 2.6, 0.26], [11.5, 11.6, 0, 1.8, 0.2]];
/** its far side painted once for a size, and put down each frame @type {{ key: string, cv: HTMLCanvasElement | null }} */
const PAINTED = { key: '', cv: null };
const BROWNS = ['#33251a', '#3d2c1f', '#4a3625', '#574029', '#634932'], STRAW = ['#a88a48', '#b99a55', '#93773b', '#c4a763'];
/** what stands behind the runners: the floor, the far wall, the roof's boards, the loft with its hay, the stalls, the far posts @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b */
function barnBack(sc, ctx, a, b) {
  const ppm = sc.ppm, mid = (a + b) / 2, w = sc.track.widthAt(a), xa = sc.sx(a), xb = sc.sx(b), far = sc.ly(mid, w + BARN.wall), low = sc.gy(mid) + 0.5 * ppm, top = far - BARN.ridge * ppm;
  poly(ctx, '#6f583d', xa, sc.gy(a) + 0.5 * ppm, xa, far, xb, far, xb, sc.gy(b) + 0.5 * ppm);
  for (let k = 0; k < 60; k++) { // earth and chaff trodden into it
    const s = a + H1(k, 311) * (b - a), y = far + H1(k, 312) * (sc.gy(s) - far);
    ctx.fillStyle = k % 3 ? 'rgba(40,26,14,0.22)' : 'rgba(196,167,99,0.5)'; ctx.fillRect(sc.sx(s), y, (0.15 + H1(k, 313) * (k % 3 ? 0.7 : 0.2)) * ppm, Math.max(1, 0.05 * ppm));
  }
  for (const [x, d] of [[xa, 1], [xb, -1]]) poly(ctx, 'rgba(200,170,122,0.35)', x, low, x, far, x + d * 1.1 * ppm, far, x + d * 2 * ppm, low); // (day in at the doors)
  // the sun, from behind them and past the barn (barn.js barnSun): in at the near door, through the panes over it and a window, between boards. For each meter
  // up it got in, it lies SUN_A farther along the floor and SUN_B nearer, fainter toward its end
  const sun = sunClear(/** @type {any} */ (sc)), across = w + BARN.wall;
  if (sun > 0) {
    ctx.save(); ctx.beginPath(); ctx.moveTo(xa, far); ctx.lineTo(xb, far); ctx.lineTo(xb, sc.gy(b) + 0.5 * ppm); ctx.lineTo(xa, sc.gy(a) + 0.5 * ppm); ctx.clip();
    for (const [u0, u1, z0, z1, k] of SUNNY) for (let j = 0, n = Math.ceil((z1 - z0) / 0.25); j < n; j++) {
      const h = [z0 + ((z1 - z0) * j) / n, z0 + ((z1 - z0) * (j + 1)) / n], f = (j + 0.5) / n;
      ctx.fillStyle = `rgba(232,200,140,${(k * sun * Math.min(1, (1 - f) / 0.4 + 0.12)).toFixed(2)})`; ctx.beginPath();
      for (const [u, z] of [[u0, h[0]], [u1, h[0]], [u1, h[1]], [u0, h[1]]]) ctx.lineTo(Math.round(sc.sx(a + SUN_A * z)), Math.round(sc.ly(a + SUN_A * z, across - u - SUN_B * z)));
      ctx.fill();
    }
    ctx.restore();
  }
  const yS = sc.ly(mid, w + BARN.stall), yP = sc.ly(mid, w + BARN.post), W = Math.ceil(xb - xa), H = Math.ceil(yS - top) + 2, key = `${ppm.toFixed(2)}|${W}|${Math.round(yS - far)}|${Math.round(yP - far)}`;
  if (PAINTED.key !== key) {
    const cv = PAINTED.cv ?? (PAINTED.cv = document.createElement('canvas'));
    cv.width = Math.max(1, W); cv.height = Math.max(1, H); PAINTED.key = key;
    farSide(/** @type {Ctx} */ (cv.getContext('2d')), ppm, b - a, { far: far - top, stall: yS - top, post: yP - top });
  }
  if (PAINTED.cv) ctx.drawImage(PAINTED.cv, Math.round(xa), Math.round(top));
  const beam = yP - BARN.eave * ppm;
  for (const s of posts(a, b)) {
    const x = sc.sx(s), foot = sc.ly(s, w + BARN.post);
    ctx.fillStyle = '#5b412b'; ctx.fillRect(x - 0.12 * ppm, beam, 0.24 * ppm, foot - beam); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x + 0.05 * ppm, beam, 0.07 * ppm, foot - beam);
    ctx.fillStyle = '#6f6b66'; ctx.fillRect(x - 0.22 * ppm, foot - 0.1 * ppm, 0.44 * ppm, 0.16 * ppm);
  }
}
/** The barn's far side, m meters of it, from inside: y's down from the ridge of where its wall, its stalls and its posts meet the floor
 * @param {Ctx} c @param {number} ppm @param {number} m @param {{ far: number, stall: number, post: number }} y */
function farSide(c, ppm, m, y) {
  const px = (/** @type {number} */ v) => v * ppm, put = (/** @type {string} */ col, /** @type {number} */ u, /** @type {number} */ yy, /** @type {number} */ w, /** @type {number} */ h) => { c.fillStyle = col; c.fillRect(px(u), yy, Math.max(1, px(w)), Math.max(1, px(h))); };
  const eave = y.far - px(BARN.eave), P = posts(0, m);
  c.fillStyle = '#2f2117'; c.fillRect(0, 0, px(m) + 2, y.far);
  for (let i = 0; i < 9; i++) for (let u = 0, k = 0; u < m; k++) { const l = 2 + H1(i * 9 + k, 321) * 3; c.fillStyle = BROWNS[Math.floor(H1(i * 9 + k, 322) * 4)]; c.fillRect(px(u), (eave * i) / 9, px(l), eave / 9 - Math.max(1, ppm * 0.02)); u += l; } // the roof's boards
  for (let i = 0; i < 22; i++) { const u = 0.3 + (i * (m - 0.7)) / 21; put('#2f2117', u, 0, 0.1, eave / ppm); } // rafters
  put('#5d432d', 0, eave * 0.5, m, 0.16);
  for (let u = 0, i = 0; u < m; i++) { // the wall's boards, day between some
    const d = 0.18 + H1(i, 301) * 0.25;
    for (let k = 0; k < 4; k++) { c.fillStyle = BROWNS[Math.floor(H1(i * 5 + k, 302) * 5)]; c.fillRect(px(u), eave + (px(BARN.eave) * k) / 4, px(d) + 1, px(BARN.eave) / 4 + 1); }
    put('rgba(12,8,5,0.55)', u, eave, 0.02, BARN.eave);
    if (H1(i, 303) < 0.35) put('rgba(226,200,150,0.85)', u, eave + px(0.3 + H1(i, 304) * 1.8), 0.03, 0.6 + H1(i, 305) * 1.8);
    u += d;
  }
  put('#5d432d', 0, eave, m, 0.24);
  // the stalls: straw in them, their mangers and partitions, their fronts
  for (let i = 0; i < 5; i++) {
    const u = P[i], v = P[i + 1], gate = i % 2 ? u + 0.08 : v - 1.38;
    put('#5b4630', u + 0.5, y.far - px(0.85), v - u - 1, 0.4); for (let k = 0; k < 9; k++) put(STRAW[k & 3], u + 0.55 + k * ((v - u - 1.2) / 9), y.far - px(0.92 + H1(i * 9 + k, 331) * 0.12), 0.4, 0.12);
    for (let k = 0; k < 40; k++) put(STRAW[k & 3], u + 0.3 + H1(i * 40 + k, 332) * (v - u - 0.8), y.far + (y.stall - y.far) * H1(i * 40 + k, 333), 0.25, 0.06);
    for (let j = 0; j < 4; j++) { const h = y.stall - px(0.36 + j * 0.3); if (i % 2) put(BROWNS[2 + ((i + j) % 3)], u + 1.42, h, v - u - 1.42, 0.24); else put(BROWNS[2 + ((i + j) % 3)], u, h, v - u - 1.42, 0.24); put('#7b5d3f', gate, y.stall - px(0.32 + j * 0.33), 1.3, 0.12); }
    c.strokeStyle = '#7b5d3f'; c.lineWidth = Math.max(1, px(0.09)); c.beginPath(); c.moveTo(px(gate + 0.05), y.stall - px(0.22)); c.lineTo(px(gate + 1.25), y.stall - px(1.28)); c.stroke();
  }
  for (const u of P) put('#6a4c33', u - 0.07, y.stall - px(1.55), 0.14, 1.55);
  // the loft: its edge, hay in heaps and bales up to the roof
  const deck = y.post - px(BARN.loft);
  for (let i = 0; i < 5; i++) {
    const u = P[i], v = P[i + 1];
    if (H1(i, 341) < 0.6) { // a heap: its body, darker low down, and wisps lying every way on it
      const w = v - u - 0.5, up = (/** @type {number} */ f) => (1.5 + H1(i, 343) * 0.7) * Math.sin(Math.PI * f) ** 0.6 * (0.9 + H1(Math.round(f * 12) + i * 20, 347) * 0.2);
      for (const [q, col] of /** @type {[number, string][]} */ ([[1, STRAW[1]], [0.72, STRAW[0]], [0.4, STRAW[2]]])) { c.fillStyle = col; c.beginPath(); c.moveTo(px(u + 0.2), deck); for (let k = 0; k <= 12; k++) c.lineTo(px(u + 0.2 + (w * k) / 12), deck - px(up(k / 12) * q)); c.lineTo(px(u + 0.2 + w), deck); c.fill(); }
      c.lineWidth = Math.max(1, px(0.035));
      for (let k = 0; k < 46; k++) { const f = 0.05 + 0.9 * H1(i * 70 + k, 342), x = px(u + 0.2 + w * f), t = deck - px(up(f) * H1(i * 70 + k, 344)), r = H1(i * 70 + k, 348) * 2 - 1; c.strokeStyle = k % 3 ? STRAW[3] : '#7d642f'; c.beginPath(); c.moveTo(x, t); c.lineTo(x + px(0.3), t + px(0.22 * r)); c.stroke(); }
    }
    else for (let q = 0; q < 4; q++) for (let r = 0; r < 4 - (q >> 1); r++) { const x = u + 0.35 + r * 0.97 + (q & 1) * 0.2, t = deck - px((q + 1) * 0.385); put(STRAW[(q * 3 + r) & 3], x, t, 0.94, 0.37); put('rgba(60,42,16,0.4)', x, t + px(0.33), 0.94, 0.05); for (const e of [0.22, 0.7]) put('#6b5427', x + e, t, 0.03, 0.37); }
    for (let k = 0; k < 5; k++) put(STRAW[k & 3], u + 0.4 + H1(i * 5 + k, 345) * (v - u - 0.8), deck, 0.08, 0.15 + H1(i * 5 + k, 346) * 0.35);
  }
  put('#634932', 0, deck, m, 0.09); put('#3d2c1f', 0, deck + px(0.09), m, 0.16); put('#5d432d', 0, deck - px(0.78), m, 0.07);
  // the beam over the posts, its braces, the string of lights under it
  const beam = y.post - px(BARN.eave);
  put('#6a4c33', 0, beam, m, 0.27);
  c.strokeStyle = '#5d432d'; c.lineWidth = Math.max(1, px(0.13));
  for (const u of P) for (const e of [-1, 1]) if (u + e > 0.3 && u + e < m - 0.3) { c.beginPath(); c.moveTo(px(u), beam + px(1.05)); c.lineTo(px(u + e * 0.95), beam + px(0.2)); c.stroke(); }
  for (let i = 0; i < 5; i++) for (let k = 1; k < 8; k++) { const f = k / 8, x = P[i] + (P[i + 1] - P[i]) * f; put('#241f1b', x - 0.3, beam + px(0.3 + 1.7 * f * (1 - f)), 0.6, 0.02); put(k % 2 ? '#ffe6a6' : '#ffd27a', x - 0.04, beam + px(0.32 + 1.7 * f * (1 - f)), 0.08, 0.1); }
  c.fillStyle = 'rgba(18,11,6,0.16)'; c.fillRect(0, 0, px(m), y.stall);
}
/** and in front of them: its shade over all of it, the near posts and their beam, the ends and the roof cut through at the ridge
 * @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b */
function barnFront(sc, ctx, a, b) {
  const ppm = sc.ppm, mid = (a + b) / 2, w = sc.track.widthAt(a), xa = sc.sx(a), xb = sc.sx(b), far = sc.ly(mid, w + BARN.wall), top = far - BARN.ridge * ppm, near = -0.8;
  ctx.fillStyle = 'rgba(24,15,8,0.15)';
  ctx.beginPath(); ctx.moveTo(xa, top); ctx.lineTo(xb, top); ctx.lineTo(xb, sc.gy(b) + 0.5 * ppm); ctx.lineTo(xa, sc.gy(a) + 0.5 * ppm); ctx.fill();
  const beam = sc.ly(mid, near) - BARN.eave * ppm;
  for (const s of posts(a, b)) {
    const x = sc.sx(s) - 0.12 * ppm, y = sc.ly(s, near);
    ctx.fillStyle = '#6b4e35'; ctx.fillRect(x, beam, 0.24 * ppm, y - beam);
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(x + 0.16 * ppm, beam, 0.08 * ppm, y - beam);
  }
  ctx.fillStyle = '#6b4e35'; ctx.fillRect(xa, beam, xb - xa, 0.26 * ppm);
  ctx.fillStyle = '#5a3f2a'; // the ends over their doorways, seen edge on
  for (const x of [xa - 0.1 * ppm, xb - 0.1 * ppm]) ctx.fillRect(x, top, 0.2 * ppm, sc.ly(mid, w) - 3.5 * ppm - top);
  ctx.fillStyle = '#a3a2a0'; ctx.fillRect(xa - 0.35 * ppm, top - 0.22 * ppm, xb - xa + 0.7 * ppm, 0.24 * ppm);
  ctx.fillStyle = '#5a3f2a'; ctx.fillRect(xa - 0.35 * ppm, top + 0.02 * ppm, xb - xa + 0.7 * ppm, 0.1 * ppm);
}

/** a covered stretch: the roof's underside over the runners, and its edge
 * @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b */
function roof(sc, ctx, a, b) {
  const ppm = sc.ppm, H = sc.H, len = b - a;
  const yBase = sc.baseY - (sc.track.elevAt(a) - sc.camElev) * ppm * sc.ex + 0.3 * ppm;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(sc.sx(a), sc.gy(a));
  for (let s = a; s <= b; s += 2) ctx.lineTo(sc.sx(s), sc.gy(s) + 0.4 * ppm);
  for (let s = b; s >= a; s -= 2) ctx.lineTo(sc.sx(s), Math.max(yBase, sc.gy(s) + 0.4 * ppm));
  ctx.closePath(); ctx.clip();
  const g = ctx.createLinearGradient(0, sc.gy(a + len * 0.6), 0, yBase);
  g.addColorStop(0, '#2c3a44'); g.addColorStop(1, '#5d6d78');
  ctx.fillStyle = g; ctx.fillRect(sc.sx(a), 0, len * ppm, H);
  ctx.strokeStyle = 'rgba(220,230,235,0.35)'; ctx.lineWidth = Math.max(1, ppm * 0.06);
  for (let s = a; s < b; s += 2.5) polyline(ctx, sc.sx(s), 0, sc.sx(s), H);
  for (let s = a; s < b; s += 9) poly(ctx, 'rgba(255,255,255,0.08)', sc.sx(s), H, sc.sx(s + 3), 0, sc.sx(s + 5), 0,
    sc.sx(s + 2), H);
  ctx.restore();
  ctx.fillStyle = '#c9c6bd';
  ctx.beginPath();
  for (let s = a; s <= b; s += 2) ctx.lineTo(sc.sx(s), sc.gy(s) + 0.05 * ppm);
  for (let s = b; s >= a; s -= 2) ctx.lineTo(sc.sx(s), sc.gy(s) + 0.45 * ppm);
  ctx.fill();
}

/** the finish gantry's far leg and banner, and the chute fencing beyond the line
 * @param {Scene} sc @param {Ctx} ctx */
function gantry(sc, ctx) {
  const ppm = sc.ppm, D = sc.track.D, w = sc.track.widthAt(D), xf = sc.sx(D), hgt = 4.2 * ppm;
  const yBack = sc.ly(D, w + 0.5), yN = sc.gy(D) + 0.5 * sc.dpm, bw = 1.1 * ppm;
  const top = yBack - hgt - 0.2 * ppm, bot = yN - hgt + 0.2 * ppm;
  // far leg: a fat inflatable column, shaded on the side away from the sun
  ctx.fillStyle = '#a3160f'; roundRect(ctx, xf - 0.4 * ppm, yBack - hgt, 0.8 * ppm, hgt, 0.35 * ppm); ctx.fill();
  // the banner, from the top of the far leg to the top of the near one
  poly(ctx, '#e2231a', xf - bw / 2, top, xf + bw / 2, top, xf + bw / 2, bot, xf - bw / 2, bot);
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(xf + bw * 0.25, top, bw * 0.25, yN - yBack + 0.4 * ppm);
  ctx.fillStyle = '#fff'; ctx.fillRect(xf - bw / 2, top, bw, 0.12 * ppm);
  ctx.fillRect(xf - bw / 2, yN - hgt + 0.08 * ppm, bw, 0.12 * ppm);
  if (yN - yBack > 2.2 * ppm) {
    ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(0.62 * ppm)}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.translate(xf, (yBack + yN) / 2 - hgt); ctx.rotate(-Math.PI / 2); ctx.fillText('FINISH', 0, 0);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(1, ppm * 0.04);
  for (const l of [w * 0.35, w * 0.7]) polyline(ctx, sc.sx(D + 1), sc.ly(D, l) - 0.8 * ppm, sc.sx(D + 30), sc.ly(D,
    l) - 0.8 * ppm);
}

/** the gantry's near leg (cross country), and the race clock on its stand just past the line
 * @param {Scene} sc @param {Ctx} ctx */
function clock(sc, ctx) {
  const ppm = sc.ppm, D = sc.track.D, xf = sc.sx(D), hgt = 4.2 * ppm, yN = sc.gy(D) + 0.5 * sc.dpm;
  if (!sc.course.track) {
    ctx.fillStyle = '#e2231a'; roundRect(ctx, xf - 0.42 * ppm, yN - hgt, 0.84 * ppm, hgt, 0.38 * ppm); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(xf + 0.1 * ppm, yN - hgt + 0.4 * ppm, 0.3 * ppm, hgt - 0.6 * ppm);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(xf, yN, 0.7 * ppm, 0.14 * ppm, 0, 0, TAU);
    ctx.fill();
  }
  const cw = 2.2 * ppm, ch = 0.72 * ppm, x = sc.sx(D + 3), yG = sc.ly(D + 3, -1.2), cx = x - cw / 2,
    cy = yG - 2.3 * ppm;
  ctx.fillStyle = '#2b2b2b'; ctx.fillRect(x - 0.06 * ppm, cy + ch, 0.12 * ppm, yG - cy - ch);
  ctx.fillRect(x - 0.45 * ppm, yG - 0.06 * ppm, 0.9 * ppm, 0.1 * ppm);
  ctx.fillStyle = '#111'; roundRect(ctx, cx, cy, cw, ch, 0.08 * ppm); ctx.fill();
  ctx.fillStyle = '#ffd34d'; ctx.font = `700 ${Math.round(0.54 * ppm)}px "Barlow Condensed", monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(fmtTime(sc.race.t, 0), cx + cw / 2, cy + ch / 2 + 1);
}
