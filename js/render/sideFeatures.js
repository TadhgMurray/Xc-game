// The course's own features in the side view: water crossings, the old mill, the bridge over the
// parkway, a covered stretch, and the finish gantry with its clock. Each has a back layer (behind
// the runners) or a front one (over them), or both.

import { clamp, mix, rgba, fmtTime } from '../util.js';
import { roundRect } from './runner.js';
import { poly, polyline, disc } from './backdrop.js';
import { H1, TAU, drawRailing } from './sideView.js';
import { barnBack, barnFront } from './sideBarn.js';
import { hallBack } from './sideHall.js';
import { TALL, across, lettersOf } from './pixelLetters.js';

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
    else if (f.hall) { if (layer === 'back') hallBack(sc, ctx, f.at, f.at + len); }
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
    finishWord(sc, ctx, { x: xf, y: (yBack + yN) / 2 - hgt, wide: bw * 0.75, long: bot - top - 0.5 * ppm });
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(1, ppm * 0.04);
  for (const l of [w * 0.35, w * 0.7]) polyline(ctx, sc.sx(D + 1), sc.ly(D, l) - 0.8 * ppm, sc.sx(D + 30), sc.ly(D,
    l) - 0.8 * ppm);
}

/** FINISH up the gantry's banner, read from its foot, about its middle: in the pixel style on whole art pixels, as big as fits
 * @param {Scene} sc @param {Ctx} ctx @param {{ x: number, y: number, wide: number, long: number }} o */
function finishWord(sc, ctx, { x, y, wide, long }) {
  const text = 'FINISH', a = sc.dpr, k = Math.floor(Math.min((wide * a) / TALL, (long * a) / across(text)));
  ctx.fillStyle = '#fff';
  if (sc.pixel && k > 0) {
    const X = Math.round(x * a - (TALL * k) / 2), Y = Math.round(y * a + (across(text) * k) / 2);
    for (const { x: from, ink } of lettersOf(text)) for (const [i, j] of ink) ctx.fillRect((X + j * k) / a, (Y - (from + i + 1) * k) / a, k / a, k / a);
    return;
  }
  ctx.font = `800 ${Math.round(0.62 * sc.ppm)}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save(); ctx.translate(x, y); ctx.rotate(-Math.PI / 2); ctx.fillText(text, 0, 0);
  ctx.restore();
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
