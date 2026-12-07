// Banked indoor ovals in the side view. The heights themselves come from Scene.ly() and
// Scene.bankY() (scene.js): on a bend the near track's outer edge lifts towards the camera
// while its kerb stays on the floor with the infield, and the far side's outer edge lifts
// too. This file draws what that reveals: the outer face of the near bank standing up off
// the floor, the slope's shading, and the far side of the oval as a band that rises on its
// bends. Flat tracks never come here.

import { bankAmount } from '../data/oval.js';
import { shade, rgba } from '../util.js';

/** @typedef {import('./sceneryShared.js').SideScene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */

/** each step from a to just past b
 * @param {number} a @param {number} b @param {number} step @param {(s: number) => void} fn */
const each = (a, b, step, fn) => { for (let s = a; s <= b + step; s += step) fn(Math.min(s, b + step)); };

// The near bank's outer face: from the raised outer edge of the apron down to the floor, a
// dark padded wall with panel joins and a lit lip along its top.
/** @param {Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {number} yFloor */
export function sideBankFace(sc, ctx, s0, s1, yFloor) {
  /** @type {[number, number, number][]} */
  const top = [];
  let lift = 0;
  each(s0, s1, 1, (s) => {
    const y = sc.ly(s, -1.6), yb = sc.gy(s) + 1.6 * sc.dpm;
    top.push([sc.sx(s), y, yb]); lift = Math.max(lift, yb - y);
  });
  if (lift < 0.5) return;
  const path = new Path2D();
  top.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  for (let i = top.length - 1; i >= 0; i--) path.lineTo(top[i][0], top[i][2]);
  path.closePath();
  const yTop = yFloor - lift, surf = sc.course.surface ?? '#b5523b';
  // the surface wraps over the edge, then a padded skirt down to the floor, lit from above
  const g = ctx.createLinearGradient(0, yTop, 0, yFloor);
  g.addColorStop(0, shade(surf, -0.35)); g.addColorStop(0.14, shade(surf, -0.45)); g.addColorStop(0.15, '#565c66');
  g.addColorStop(0.5, '#3a3f47'); g.addColorStop(1, '#1b1e23');
  ctx.save();
  ctx.fillStyle = g; ctx.fill(path); ctx.clip(path);
  // panel joins every 2.4 m, fixed to the track
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  for (let s = Math.floor(s0 / 2.4) * 2.4; s < s1 + 2.4; s += 2.4) {
    ctx.fillRect(sc.sx(s), yTop, Math.max(1, sc.ppm * 0.03), lift + 2);
  }
  ctx.restore();
  // the lip: the edge of the surface, catching the light from the roof
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1, sc.ppm * 0.03);
  ctx.beginPath(); top.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + 0.5) : ctx.moveTo(x, y + 0.5))); ctx.stroke();
  // and its shadow on the floor in front
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [x, y, yb] of top) if (yb - y > 0.5) { ctx.moveTo(x, yb - 1); ctx.lineTo(x + sc.ppm + 1, yb - 1); }
  ctx.stroke();
}

// The slope of a near bend faces away from the camera, towards the infield: it is seen at a
// lower angle and catches less of the light, so it darkens a little with the bank.
/** @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b @param {number} w */
export function sideBankShade(sc, ctx, a, b, w) {
  const g = sc.geom;
  if (!g) return;
  for (let s = a; s < b; s += 2) {
    const k = (bankAmount(g, sc.lapAt(s)) + bankAmount(g, sc.lapAt(s + 2))) / 2;
    if (k < 0.02) continue;
    ctx.fillStyle = `rgba(8,12,24,${(0.16 * k).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(sc.sx(s) - 0.5, sc.ly(s, 0)); ctx.lineTo(sc.sx(s) - 0.5, sc.ly(s, w));
    ctx.lineTo(sc.sx(s + 2) + 0.5, sc.ly(s + 2, w)); ctx.lineTo(sc.sx(s + 2) + 0.5, sc.ly(s + 2, 0));
    ctx.fill();
  }
}

// The far side of the oval across the infield, kerb (f0) to outer edge (f1): its surface,
// lane one's wear, the lane lines and the kerb, following the far bank as it rises.
/** @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b @param {number} f0 @param {number} f1
 * @param {string} surf */
// eslint-disable-next-line max-params -- trackScenery.js (another group's) calls it with these, in this order
export function sideFarTrack(sc, ctx, a, b, f0, f1, surf) {
  const step = 1;
  /** @param {number} d0 @param {number} d1 @param {string} fill */
  const band = (d0, d1, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    each(a, b, step, (s) => ctx.lineTo(sc.sx(s), sc.ly(s, d1)));
    for (let s = b + step; s >= a; s -= step) ctx.lineTo(sc.sx(s), sc.ly(s, d0));
    ctx.closePath(); ctx.fill();
  };
  /** @param {number} d @param {string} col @param {number} wid */
  const line = (d, col, wid) => {
    ctx.strokeStyle = col; ctx.lineWidth = wid; ctx.beginPath();
    each(a, b, step, (s) => ctx.lineTo(sc.sx(s), sc.ly(s, d)));
    ctx.stroke();
  };
  band(f0, f1, shade(surf, -0.06));
  band(f0, f0 + 0.45, rgba(shade(surf, -0.4), 0.15));
  for (let k = 1; k <= 4; k++) line(f0 + (k * (f1 - f0)) / 5, 'rgba(255,255,255,0.6)', 1);
  line(f0, '#f4f4f0', 2);
}

// The boards in front of the far stand, cut into strips two metres wide, each sheared to meet
// its neighbours, so they ride up with the far bank's outer edge without a step. Draws the
// ads canvas `cv` tiled every `tw` px from x `ax`.
/** @param {Scene} sc @param {Ctx} ctx @param {number} a @param {number} b @param {number} bd
 * @param {HTMLCanvasElement} cv
 * @param {number} tw @param {number} ax @param {number} hh */
// eslint-disable-next-line max-params -- trackScenery.js (another group's) calls it with these, in this order
export function sideFarBoards(sc, ctx, a, b, bd, cv, tw, ax, hh) {
  const ppm = sc.ppm, x0s = sc.sx(a), x1s = sc.sx(b), sOf = (/** @type {number} */ x) => a + (x - x0s) / ppm;
  for (let x = Math.floor(x0s); x < x1s; x += 2 * ppm) {
    const wd = Math.min(2 * ppm, x1s - x), y0 = sc.ly(sOf(x), bd), y1 = sc.ly(sOf(x + wd), bd), k = (y1 - y0) / wd;
    ctx.save(); ctx.transform(1, k, 0, 1, 0, -k * x); // straight down the strip's left edge, sloping with the bank
    let u = (((x - (x0s + ax)) % tw) + tw) % tw, done = 0; // where this strip falls in the tile
    while (done < wd + 0.5) {
      const part = Math.min(wd + 0.5 - done, tw - u);
      ctx.drawImage(cv, (u / tw) * cv.width, 0, (part / tw) * cv.width, cv.height, x + done, y0 - hh, part, hh);
      done += part; u = 0;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x, y0, wd + 0.5, Math.max(1, hh * 0.12));
    ctx.restore();
  }
}
