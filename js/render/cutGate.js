// The red gates of a guillotine race (sim/guillotine.js), in both views: two posts, a banner and a line on the ground.
// Kept light: in the behind view five rectangles, two four-sided shapes and a lettered sprite that's made once, for the
// gate or two in sight; the list of them is made once a race. An ordinary race has no cuts and stops at the first test.

import { roundRect } from './runner.js';
import { labelSprite } from './chaseProps.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Item} Item */
/** @typedef {import('../sim/guillotine.js').Cut} Cut */
/** @typedef {CanvasRenderingContext2D} Ctx */

const RED = '#d8231c', DARK = '#8e130e', HIGH = 3.7, BANNER = 0.8;

/** @type {WeakMap<View, { cuts: Cut[], list: Item[] }>} */
const made = new WeakMap();
/** The gates in sight, behind view. @param {View} v @param {Item[]} items @param {number} cs @param {number} sMax */
export function gateItems(v, items, cs, sMax) {
  const cuts = v.sc.race.cuts;
  if (!cuts) return;
  let m = made.get(v);
  if (m?.cuts !== cuts) {
    m = { cuts, list: cuts.map((c) => /** @type {Item} */ ({ s: c.s, k: 'scn', draw: (ctx, fog) => gate(v, ctx, c, fog) })) };
    made.set(v, m);
  }
  // (on a track only on the lap that ends with the cut: the line is the same place every lap, and more than one is in sight)
  const { course } = v.sc.race, far = course.track ? Math.min(sMax, cs + course.lap) : sMax;
  for (const it of m.list) if (it.s > cs + 1 && it.s < far) { it.d = undefined; items.push(it); } // (how far off it is: worked out afresh)
}
/** @param {View} v @param {Ctx} ctx @param {Cut} c @param {import('./chase.js').Fog} fog */
function gate(v, ctx, c, fog) {
  const q = { a: v.at(c.s), z: v.z(c.s), s: c.s }, hw = v.hw(c.s) + 0.5;
  const L = v.pt(q, -hw, 0), R = v.pt(q, hw, 0), Lt = v.pt(q, -hw, HIGH), Rt = v.pt(q, hw, HIGH);
  if (!L || !R || !Lt || !Rt) return;
  const red = fog(RED, L.d), dark = fog(DARK, L.d), q2 = { a: v.at(c.s + 0.35), z: v.z(c.s), s: c.s + 0.35 }, e = hw - 0.5;
  v.poly(ctx, [v.edge(q, -e, 0.05), v.edge(q2, -e, 0.05), v.edge(q2, e, 0.05), v.edge(q, e, 0.05)], red);
  for (const [f, t] of [[L, Lt], [R, Rt]]) {
    const w = Math.max(1, 0.3 * f.k);
    ctx.fillStyle = dark; ctx.fillRect(f.x - w / 2, t.y, w, f.y - t.y);
    ctx.fillStyle = red; ctx.fillRect(f.x - w / 2, t.y, w * 0.6, f.y - t.y);
  }
  const hl = BANNER * L.k, hr = BANNER * R.k;
  ctx.fillStyle = red; ctx.beginPath();
  ctx.moveTo(Lt.x, Lt.y); ctx.lineTo(Rt.x, Rt.y); ctx.lineTo(Rt.x, Rt.y + hr); ctx.lineTo(Lt.x, Lt.y + hl); ctx.fill();
  const x = (Lt.x + Rt.x) / 2, y = (Lt.y + Rt.y) / 2 + (hl + hr) / 4, px = Math.max(6, 0.31 * (hl + hr)), text = `CUT ${c.k}`;
  if (/** @type {any} */ (ctx).isRec) {
    const img = labelSprite(text, '#ffffff', px, px * 4);
    if (!img) return;
    const h = px * 1.15, w = (img.width / img.height) * h;
    ctx.fillStyle = '#ffffff'; /** @type {any} */ (ctx).drawMask(img, x - w / 2, y - h / 2, w, h);
    return;
  }
  ctx.fillStyle = '#fff'; ctx.font = `800 ${px}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

/** The gates in the side view: the far post, the line and the banner behind the runners, the near post before them.
 * @param {import('./scene.js').Scene} sc @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {'back' | 'front'} layer */
export function sideGates(sc, ctx, s0, s1, layer) {
  const cuts = sc.race.cuts;
  if (cuts) for (const c of cuts) if (c.s > s0 - 4 && c.s < s1 + 4) sideGate(sc, ctx, c, layer);
}
/** @param {import('./scene.js').Scene} sc @param {Ctx} ctx @param {Cut} c @param {'back' | 'front'} layer */
function sideGate(sc, ctx, c, layer) {
  const ppm = sc.ppm, x = sc.sx(c.s), w = sc.track.widthAt(c.s), h = HIGH * ppm, pw = 0.36 * ppm, far = sc.ly(c.s, w + 0.4), near = sc.gy(c.s) + 0.4 * sc.dpm;
  if (layer === 'front') {
    ctx.fillStyle = RED; roundRect(ctx, x - pw / 2, near - h, pw, h, pw * 0.4); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + pw * 0.1, near - h + pw * 0.4, pw * 0.35, h - pw * 0.6);
    return;
  }
  ctx.fillStyle = DARK; ctx.fillRect(x - pw / 2, far - h, pw, h);
  ctx.fillStyle = RED; ctx.fillRect(x - 0.06 * ppm, far, 0.12 * ppm, near - far);
  const bw = 0.95 * ppm, top = far - h, bot = near - h + 0.1 * ppm;
  ctx.fillRect(x - bw / 2, top, bw, bot - top);
  if (bot - top < 1.6 * ppm) return;
  ctx.save(); ctx.translate(x, (top + bot) / 2); ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(0.6 * ppm)}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`CUT ${c.k}`, 0, 0); ctx.restore();
}
