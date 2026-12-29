// The crowd in a stand near the camera, in upright rows, one behind and above another, so that those in front stand before those behind as the camera
// goes by. Painted flat on the slope of the seats they were a pattern on a board. Each row is a strip of real figures (spectators.js) with
// nothing between them, looked up in true perspective with the seats (planeLayer.js).
import { hash, canvas } from './sceneryShared.js';
import { drawSpectatorFront } from './spectators.js';
import { texOf } from './planeLayer.js';

/** @typedef {import('./planeLayer.js').Tex} Tex */
/** a strip's pixels a meter, how long it is and how high, m */ export const ROW = { pxm: 32, len: 40, high: 2 };
/** how many different rows there are */ export const KINDS = 7;
/** whether some in a row are on their feet @param {number} kind */ const stands = (kind) => kind > 4;
/**
 * How much of a row there is to see, from and to, m above its seats: nothing below where those in front hide it, nor above the heads.
 * @param {boolean} sit @param {number} kind @param {number} lv @param {boolean} front whether nobody is before it @returns {[number, number]}
 */
export const seenOf = (sit, kind, lv, front) => [front ? 0 : sit ? (lv ? 0 : 0.44) : 0.75, sit && !stands(kind) ? 1.44 : 2];
/** what a crowd wears: mostly dark, as in any photograph of one */
const WEAR = ['#20232b', '#2b2e36', '#1f2a44', '#3a3e48', '#23262e', '#4a4f5a', '#8b8f98', '#26334f', '#c9c6bd', '#e6e2d8', '#5a1f28', '#a32632', '#2f4a78', '#5b6470', '#34503f', '#c8102e', '#6b5a48', '#17191f', '#7d93ad', '#b98a3a'];
const LEGS = ['#23262c', '#2b3550', '#3a4560', '#1c1e23', '#5a5648'], SKINS = ['#f1c9a5', '#d19a6e', '#8d5a3b', '#e5b48f', '#5a3624', '#f1c9a5'];
/** @type {Map<string, Tex>} */ const MADE = new Map();
/** the last venue's, by number */ const LAST = { own: '', each: -1, T: /** @type {Tex[]} */ ([]) };
/** @type {Map<string, HTMLCanvasElement>} */ const FULL = new Map();
/**
 * One row. @param {boolean} sit in seats, or on their feet at a rail @param {number} kind @param {number} lv how empty: 0 to 2
 * @param {number} mip how much smaller @param {[number, number]} stairs how far apart the stairs are and how wide, m
 * @param {string} own the home colors, on some of them
 * @param {number} wide1 how many times as wide each is drawn: along a stand a row is seen nearly end on, and people, who are not flat, stand there one half behind another @returns {Tex}
 */
export function rowTex(sit, kind, lv, mip, [each, wide], own, wide1 = 1) {
  // (asked for hundreds of times a frame: by number first, and by name only for one not made yet)
  const quick = ((((sit ? 1 : 0) * KINDS + kind) * 3 + lv) * 4 + mip) * 5 + wide1; if (LAST.own !== own || LAST.each !== each) { LAST.own = own; LAST.each = each; LAST.T.length = 0; }
  const near = LAST.T[quick]; if (near) return near;
  const key = `${sit}|${kind}|${lv}|${each}|${own}|${wide1}`, k = `${key}|${mip}`, was = MADE.get(k);
  if (was) return (LAST.T[quick] = was);
  let c = FULL.get(key);
  const W = ROW.pxm * ROW.len, H = ROW.pxm * ROW.high;
  if (!c) {
    const [d, x] = canvas(W, H), step = sit ? 0.53 : 0.47, full = [0.93, 0.56, 0.2][lv];
    const at = /** @type {number[]} */ ([]);
    for (let m = 0.3, i = 0; m < ROW.len - 0.25; m += step * (0.94 + 0.12 * hash(kind * 977 + i, 1)), i++) at.push(m);
    for (let i = at.length - 1; i >= 0; i--) { // (the nearest last)
      const m = at[i];
      const s = kind * 977 + i + (sit ? 0 : 5000), r = (/** @type {number} */ n) => hash(s, n);
      if (each && m % each < wide + 0.3 || r(2) > full) continue;
      const up = !sit || (stands(kind) && r(3) < 0.25), h = 1.58 + r(4) * 0.28, cap = r(5) < 0.16, coat = r(6) < 0.14 ? own : WEAR[Math.floor(r(7) * WEAR.length)], pants = LEGS[Math.floor(r(8) * LEGS.length)], turn = r(9);
      const X = m * ROW.pxm, foot = H - 1 + (up ? 0 : 0.56 * ROW.pxm);
      /** @type {any} */ const sp = { h, coat, pants, skin: SKINS[Math.floor(r(10) * SKINS.length)], hat: cap ? WEAR[Math.floor(r(11) * WEAR.length)] : null, umbrella: null, cheer: r(12) < 0.08 && (!sit || stands(kind)) ? 0.7 : 0.1, seed: s, build: [0.9, 1, 1.08][Math.floor(r(13) * 3)], flag: null,
        close: true, turn: wide1 > 1 ? turn < 0.8 ? 'left' : undefined : turn < 0.2 ? 'left' : turn < 0.4 ? 'right' : undefined };
      x.save(); x.translate(X, 0); x.scale(wide1 > 1 ? wide1 * 0.86 : 1, 1); x.translate(-X, 0);
      drawSpectatorFront(x, X, foot, ROW.pxm, sp, r(14) * 6, {});
      if (!up) { // (their knees, and the dark under them)
        const kw = 0.17 * ROW.pxm, y = H - 0.44 * ROW.pxm;
        for (const e of [-1, 1]) { const kx = X + e * 0.105 * ROW.pxm; x.fillStyle = 'rgba(8,10,16,.55)'; x.fillRect(kx - kw / 2, y, kw, H - y); x.fillStyle = pants; x.fillRect(kx - kw / 2, y, kw * 0.86, 0.3 * ROW.pxm); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(kx - kw / 2, y, kw * 0.86, 0.06 * ROW.pxm); }
      }
      if (wide1 > 1) { x.fillStyle = 'rgba(8,10,16,.34)'; x.fillRect(X + 0.12 * ROW.pxm, H - 1.05 * ROW.pxm + (up ? -0.35 * ROW.pxm : 0), 0.1 * ROW.pxm, H); } // (the dark between one and the next)
      x.restore();
    }
    // lit from above: darker toward the feet, where the row in front keeps the light off
    x.globalCompositeOperation = 'source-atop';
    const g = x.createLinearGradient(0, H * 0.32, 0, H); g.addColorStop(0, 'rgba(10,12,20,0)'); g.addColorStop(1, 'rgba(10,12,20,.5)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'source-over';
    FULL.set(key, (c = d));
  }
  const [e, y] = canvas(W >> mip, H >> mip); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, e.width, e.height);
  const t = texOf(e, y);
  MADE.set(k, t); LAST.T[quick] = t;
  return t;
}
/** The outline around some points on the screen. @param {{ x: number, y: number }[]} P */
export function hull(P) {
  const S = P.slice().sort((a, b) => a.x - b.x || a.y - b.y), half = (/** @type {typeof S} */ L) => {
    const o = /** @type {typeof S} */ ([]);
    for (const p of L) { while (o.length > 1) { const a = o[o.length - 2], b = o[o.length - 1]; if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break; o.pop(); } o.push(p); }
    o.pop(); return o;
  };
  return [...half(S), ...half(S.reverse())];
}
