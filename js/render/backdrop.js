// The far backdrop (hills, skylines, the sights of each venue), the clouds, the far tree line
// and the cartoon trees: pictures baked once for a course, then scrolled by the side view.

import { clamp, mix, shade, rgba, RNG } from '../util.js';
import { TAU, AUTUMN, canvas, wrapX, linGrad, leafClumps } from './sceneryShared.js';
export { AUTUMN };

/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {CanvasRenderingContext2D} Ctx */
/**
 * What every backdrop draws with: the context, the tile's size, its random stream, the three
 * hazes of the theme's color and helpers for a ridge line, a row of buildings and wrapping.
 * @typedef {object} Kit
 * @property {Ctx} x
 * @property {number} w
 * @property {number} h
 * @property {RNG} R
 * @property {string} id  the course's
 * @property {number} seed
 * @property {string} haze
 * @property {string} far
 * @property {string} mid
 * @property {string} near
 * @property {import('./sceneTypes.js').SceneTheme} th
 * @property {(col: string, y0: number, amp: number, rough: number, seed: number) => [number, number][]} ridge
 * @property {(col: string, hmin: number, hmax: number, windows: boolean, tanks?: boolean) => void} buildings
 * @property {(fn: () => void) => void} wrap  draw three times, a tile apart, so the tile wraps
 * @property {(col: string, yb?: number) => void} dots  a band of round tree tops
 */

/** @param {Ctx} x @param {number} cx @param {number} cy @param {number} r @param {string} col */
export const disc = (x, cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); };
/** a filled polygon @param {Ctx} x @param {string} col @param {number[]} p x0, y0, x1, y1, ... */
export function poly(x, col, ...p) {
  x.fillStyle = col; x.beginPath(); x.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]);
  x.fill();
}
/** @param {Ctx} x @param {number[]} p */
export function polyline(x, ...p) {
  x.beginPath(); x.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]);
  x.stroke();
}
/** short horizontal glints on water @param {Kit} k @param {number} n @param {number} y0 @param {number} dy
 * @param {[number, number]} len */
function glints({ x, w, R }, n, y0, dy, [l0, l1]) {
  for (let i = 0; i < n; i++) {
    const yy = y0 + R.next() * dy, xx = R.next() * w;
    polyline(x, xx, yy, xx + R.range(l0, l1), yy);
  }
}

/** @type {Record<string, (k: Kit) => void>} */
const KINDS = {
  city: (k) => {
    k.ridge(k.far, k.h * 0.75, k.h * 0.25, 0.3, k.seed);
    k.buildings(mix(k.far, k.th.back, 0.4), 0.15, 0.42, false);
    k.buildings(k.mid, 0.08, 0.3, true, true);
  },
  citysmall: ({ x, w, h, far, mid, ridge, buildings, seed }) => {
    ridge(far, h * 0.8, h * 0.2, 0.3, seed);
    buildings(mid, 0.05, 0.16, true);
    for (const [px, bh, bw] of [[w * 0.3, 0.62, 26], [w * 0.36, 0.5, 34], [w * 0.72, 0.4, 22]]) {
      x.fillStyle = mix(mid, far, 0.3); x.fillRect(px, h - bh * h, bw, bh * h);
    }
    x.fillRect(w * 0.3 + 12, h - 0.62 * h - 24, 2, 24);
  },
  mountains: ({ h, far, mid, ridge, seed }) => { ridge(far, h * 0.45, h * 0.55, 1.6, seed); ridge(mid, h * 0.75,
    h * 0.4, 1.2, seed + 1); },
  rolling: ({ h, far, mid, ridge, seed, dots }) => { ridge(far, h * 0.75, h * 0.35, 0.2, seed); ridge(mid, h * 0.92,
    h * 0.3, 0.2, seed + 1); dots(mid); },
  mesa: ({ x, w, h, R, far, mid, ridge, seed, wrap }) => {
    ridge(far, h * 0.7, h * 0.3, 0.6, seed);
    for (let i = 0; i < 5; i++) {
      const mx = R.range(0, w), mw = R.range(120, 300), mh = R.range(0.25, 0.45) * h;
      wrap(() => poly(x, mid, mx - mw * 0.6, h, mx - mw * 0.4, h - mh, mx + mw * 0.4, h - mh, mx + mw * 0.6, h));
    }
  },
  firs: ({ x, w, h, R, far, mid, ridge, seed }) => {
    ridge(far, h * 0.6, h * 0.4, 0.5, seed);
    const y = h * 0.85;
    for (let px = -10; px < w + 10; px += R.range(4, 9)) {
      const hh = R.range(18 * 0.6, 18 * 1.3), yy = y + Math.sin(px / 140) * 10;
      poly(x, mid, px - hh * 0.3, yy + 20, px, yy - hh, px + hh * 0.3, yy + 20);
    }
    x.fillRect(0, y + 10, w, 200);
  },
  plains: ({ x, w, h, far, mid, ridge, seed, dots }) => {
    ridge(far, h * 0.94, h * 0.08, 0.2, seed);
    dots(mid, 0.96);
    // (water tower and silo as tall as they stand kilometers off: at half the strip they towered over the course)
    const wt = w * 0.4; x.fillStyle = mid; x.fillRect(wt + 1, h * 0.8, 1.5, h * 0.18);
    x.fillRect(wt + 8, h * 0.8, 1.5, h * 0.18);
    x.beginPath(); x.ellipse(wt + 5, h * 0.78, 8, 5, 0, 0, TAU); x.fill();
    x.fillRect(w * 0.75, h * 0.84, 7, h * 0.16); x.beginPath(); x.arc(w * 0.75 + 3.5, h * 0.84, 3.5, Math.PI, TAU); x.fill();
  },
  london: ({ x, w, h, far, mid, near, ridge, buildings, seed }) => {
    ridge(far, h * 0.92, h * 0.06, 0.2, seed);
    buildings(mix(far, mid, 0.5), 0.06, 0.2, false);
    const cx = w * 0.45;
    poly(x, mid, cx - 22, h, cx - 2, h * 0.08, cx + 3, h * 0.12, cx + 22, h); // glass spire
    poly(x, mix(mid, '#ffffff', 0.12), cx + 1, h * 0.12, cx + 22, h, cx + 8, h);
    x.fillStyle = mid;
    const dx = w * 0.3; x.fillRect(dx - 26, h * 0.72, 52, h * 0.28); x.fillRect(dx - 15, h * 0.62, 30, h * 0.12);
    x.beginPath(); x.arc(dx, h * 0.62, 15, Math.PI, TAU); x.fill(); x.fillRect(dx - 2, h * 0.5, 4, h * 0.08); // dome
    const gx = w * 0.55;
    x.beginPath(); x.moveTo(gx - 10, h); x.quadraticCurveTo(gx - 13, h * 0.4, gx, h * 0.33);
    x.quadraticCurveTo(gx + 13, h * 0.4, gx + 10, h); x.fill();
    x.fillRect(w * 0.6, h * 0.42, 18, h * 0.58); x.fillRect(w * 0.64, h * 0.3, 14, h * 0.7);
    x.fillRect(w * 0.52, h * 0.5, 16, h * 0.5);
    x.strokeStyle = mid; x.lineWidth = 1.5;
    for (const kx of [w * 0.38, w * 0.68]) {
      x.beginPath(); x.moveTo(kx, h); x.lineTo(kx, h * 0.35); x.lineTo(kx + 50, h * 0.35); x.moveTo(kx - 14, h * 0.35);
      x.lineTo(kx, h * 0.35); x.stroke();
    }
    buildings(mix(mid, near, 0.3), 0.04, 0.12, true);
  },
  crag: ({ x, w, h, far, mid, near, ridge, seed }) => {
    ridge(far, h * 0.9, h * 0.12, 0.3, seed);
    const cx = w * 0.42;
    x.fillStyle = mid;
    x.beginPath(); x.moveTo(cx - 420, h); x.quadraticCurveTo(cx - 260, h * 0.5, cx - 120, h * 0.38);
    x.lineTo(cx - 40, h * 0.06); x.lineTo(cx + 10, h * 0.03);
    x.quadraticCurveTo(cx + 80, h * 0.2, cx + 160, h * 0.3); x.lineTo(cx + 230, h * 0.33); x.lineTo(cx + 250, h * 0.5);
    x.quadraticCurveTo(cx + 380, h * 0.75, cx + 520, h); x.fill();
    // the crags: a cliff band with vertical hatching
    poly(x, shade(mid, -0.12), cx + 120, h * 0.42, cx + 330, h * 0.45, cx + 340, h * 0.55, cx + 130, h * 0.53);
    x.strokeStyle = shade(mid, -0.22); x.lineWidth = 1;
    for (let i = 0; i < 40; i++) { const px = cx + 125 + i * 5.2; polyline(x, px, h * 0.43 + i * 0.1, px + 1,
      h * 0.53 + i * 0.05); }
    x.fillStyle = mix(mid, near, 0.4);
    for (let i = 0; i < 8; i++) {
      const sx = w * 0.78 + i * 18; x.fillRect(sx, h * 0.8, 10, h * 0.2);
      if (i % 3 === 0) poly(x, mix(mid, near, 0.4), sx, h * 0.8, sx + 5, h * 0.62, sx + 10, h * 0.8);
    }
  },
  sea: (k) => {
    const { x, w, h, haze, far } = k;
    x.fillStyle = mix('#7d93a3', haze, 0.3); x.fillRect(0, h * 0.72, w, h * 0.28);
    x.strokeStyle = rgba('#ffffff', 0.25); x.lineWidth = 1;
    glints(k, 60, h * 0.74, h * 0.25, [10, 40]);
    k.ridge(far, h * 0.72, h * 0.1, 0.2, k.seed);
    if (k.id !== 'moesgaard') return;
    // the museum's sloping roof in the distance (Moesgaard's own: no other shore has it)
    const mx = w * 0.6;
    poly(x, mix('#6f8b4f', haze, 0.35), mx - 160, h * 0.98, mx + 60, h * 0.6, mx + 70, h * 0.98);
    x.fillStyle = mix('#3b4652', haze, 0.3); x.fillRect(mx + 58, h * 0.6, 12, h * 0.38);
  },
  raceway: ({ x, w, h, haze, far, mid, ridge, seed, dots }) => {
    ridge(far, h * 0.8, h * 0.2, 0.3, seed);
    // (the mountain the circuit climbs as high as it stands from a few kilometers off, its road a thin pale line: up
    // to nine tenths of the strip it was a great flat slope with straight edges over the course, a white zigzag on it)
    const mx = w * 0.5, Y = (/** @type {number} */ f) => h - (1 - f) * h * 0.45; x.fillStyle = mid;
    x.beginPath(); x.moveTo(mx - 600, h); x.quadraticCurveTo(mx - 200, Y(0.1), mx + 80, Y(0.12));
    x.quadraticCurveTo(mx + 400, Y(0.2), mx + 700, h); x.fill();
    x.strokeStyle = mix('#cfcabd', haze, 0.55); x.lineWidth = 1.5;
    polyline(x, mx - 500, Y(0.9), mx - 150, Y(0.55), mx - 260, Y(0.4), mx + 40, Y(0.18), mx + 300, Y(0.42),
      mx + 120, Y(0.6), mx + 560, Y(0.92));
    dots(shade(mid, -0.1), 0.85);
    x.fillStyle = mix('#e8e4da', haze, 0.3); x.fillRect(w * 0.15, h * 0.86, 120, h * 0.1);
    x.fillStyle = mix('#b33', haze, 0.4); x.fillRect(w * 0.15, h * 0.84, 120, 4);
  },
  farms: ({ x, w, h, R, haze, far, ridge, seed, wrap }) => {
    ridge(far, h * 0.9, h * 0.08, 0.2, seed);
    const roof = mix('#b5583a', haze, 0.55), wall = mix('#e2d3b5', haze, 0.5);
    for (let i = 0; i < 9; i++) {
      const fx = R.range(0, w), fw = R.range(40, 90), fh = R.range(18, 30);
      wrap(() => { x.fillStyle = wall; x.fillRect(fx, h - fh, fw, fh); poly(x, roof, fx - 4, h - fh, fx + fw / 2,
        h - fh - 12, fx + fw + 4, h - fh); });
    }
    // (the church tower and the poplars of the windbreaks as tall as they stand kilometers off: at half the strip's
    // height and more, they were pale spikes standing up into the sky all around)
    const tx = w * 0.55, t0 = h * 0.78; x.fillStyle = wall; x.fillRect(tx, t0, 10, h - t0);
    poly(x, roof, tx - 1, t0, tx + 5, t0 - h * 0.05, tx + 11, t0);
    x.fillStyle = shade(wall, -0.2); x.fillRect(tx + 3, t0 + 3, 4, 5);
    for (let i = 0; i < 40; i++) {
      const px = R.range(0, w), ph2 = R.range(0.08, 0.16) * h;
      wrap(() => { x.fillStyle = mix('#6b6a5a', haze, 0.5); x.beginPath(); x.ellipse(px, h - ph2 / 2, 2.5, ph2 / 2, 0, 0,
        TAU); x.fill(); });
    }
  },
  // north Florida pine flatwoods: tall bare trunks with tufted crowns, saw palmetto below
  pines: ({ x, w, h, R, haze, far, th, ridge, seed, wrap }) => {
    ridge(far, h * 0.92, h * 0.05, 0.2, seed);
    const trunk = mix(shade(th.back, -0.3), haze, 0.35), crown = mix(shade(th.back, -0.12), haze, 0.3),
      crown2 = mix(shade(th.back, -0.22), haze, 0.3);
    for (let i = 0; i < 170; i++) {
      // (as tall as the wood's own trees stand on the skyline, a kilometer and more off: at three or four times that,
      // their crowns were scattered green blobs up the whole sky)
      const px = R.range(0, w), tall = R.range(0.14, 0.26) * h, cw = R.range(4, 8), lean = R.range(-1, 1);
      const tufts = [0, 1, 2, 3].map(() => [R.range(-cw * 0.6, cw * 0.6), R.range(-1.5, 3), cw * R.range(0.35, 0.6),
        R.range(1.5, 3), R.chance(0.5)]);
      wrap(() => {
        x.strokeStyle = trunk; x.lineWidth = 1; polyline(x, px, h, px + lean, h - tall);
        for (const [dx, dy, rx, ry, dk] of tufts) {
          x.fillStyle = dk ? crown2 : crown; x.beginPath();
          x.ellipse(px + lean + Number(dx), h - tall + Number(dy), Number(rx), Number(ry), 0, 0, TAU); x.fill();
        }
      });
    }
    x.fillStyle = mix(shade(th.back, -0.18), haze, 0.15);
    for (let px = -6; px < w + 6; px += 5) { const hh = R.range(0.05, 0.12) * h; x.beginPath(); x.ellipse(px, h, 6, hh,
      0, Math.PI, TAU); x.fill(); }
  },
  prairie,
  bluegrass,
  belgrade,
};

// Oklahoma: a flat horizon, post-oak woods along the creeks, red cedars, the town's water tower
// and a grain elevator, and tallgrass gone rust-red in November
/** @param {Kit} k */
function prairie({ x, w, h, R, haze, far, th, ridge, seed, wrap }) {
  ridge(far, h * 0.93, h * 0.05, 0.15, seed);
  const oak = mix(shade(th.back, -0.25), haze, 0.4), cedar = mix('#3d553a', haze, 0.4), base = h * 0.92;
  for (let i = 0; i < 80; i++) {
    const px = R.range(0, w), r = R.range(4, 11), lumps = [0, 1, 2].map(() => [R.range(-r, r), R.range(-2, 1),
      r * R.range(0.6, 1)]);
    wrap(() => { x.fillStyle = oak; for (const [dx, dy, rr] of lumps) { x.beginPath(); x.arc(px + dx, base + dy, rr,
      Math.PI, TAU); x.fill(); } });
  }
  for (let i = 0; i < 50; i++) { const px = R.range(0, w), ch = R.range(7, 15); wrap(() => poly(x, cedar, px - 3,
    base + 1, px, base - ch, px + 3, base + 1)); }
  const tc = mix('#dcd8cf', haze, 0.45), wt = w * 0.62;
  x.strokeStyle = tc; x.lineWidth = 1.5;
  // (as tall as they stand kilometers off, like the farms' church: at half the strip they towered over the course)
  x.lineWidth = 1;
  for (const d of [-5, -1.5, 1.5, 5]) polyline(x, wt + d, base, wt + d * 0.5, h * 0.76);
  x.fillStyle = tc; x.fillRect(wt - 1, h * 0.76, 2, base - h * 0.76);
  x.beginPath(); x.ellipse(wt, h * 0.73, 9, 5.5, 0, 0, TAU); x.fill();
  x.fillStyle = mix('#e07a2a', haze, 0.45); x.fillRect(wt - 8, h * 0.725, 16, 2);
  const ge = w * 0.2;
  x.fillStyle = mix('#c9c3b5', haze, 0.45);
  for (let j = 0; j < 4; j++) x.fillRect(ge + j * 5, h * 0.8, 4.5, base - h * 0.8);
  x.fillRect(ge + 6, h * 0.75, 7, h * 0.05);
  x.strokeStyle = mix('#a8653f', haze, 0.25); x.lineWidth = 1;
  for (let px = 0; px < w; px += 2.2) { const gh = R.range(3, 10); polyline(x, px, h, px + R.range(-2, 2), h - gh); }
}

// the Kentucky Bluegrass: rolling paddocks fenced with white planks, dark barns and horses grazing
/** @param {Kit} k */
function bluegrass({ x, w, h, R, haze, far, mid, ridge, seed, dots }) {
  ridge(far, h * 0.72, h * 0.3, 0.2, seed);
  const p2 = ridge(mid, h * 0.9, h * 0.28, 0.2, seed + 1);
  dots(shade(mid, -0.12), 0.86);
  /** @param {number} px */
  const yAt = (px) => { const f = clamp(px / w, 0, 1) * (p2.length - 1), i = Math.min(p2.length - 2, Math.floor(f));
    return p2[i][1] + (p2[i + 1][1] - p2[i][1]) * (f - i); };
  const fence = mix('#f6f4ee', haze, 0.3);
  for (const dy of [h * 0.04, h * 0.14]) {
    x.strokeStyle = fence; x.lineWidth = 1;
    for (const r of [0, 2.2, 4.4]) {
      x.beginPath();
      for (let px = 0; px <= w; px += 8) { const yy = yAt(px) + dy + r; if (px) x.lineTo(px, yy); else x.moveTo(px,
        yy); }
      x.stroke();
    }
    x.fillStyle = fence; for (let px = 0; px <= w; px += 14) x.fillRect(px, yAt(px) + dy - 1, 1.2, 7);
  }
  for (let i = 0; i < 7; i++) {
    const bw = R.range(36, 70), bx = R.range(0, w - bw - 4), bh = R.range(10, 15), by = yAt(bx + bw / 2) + R.range(3,
      7);
    x.fillStyle = mix('#2b2927', haze, 0.4); x.fillRect(bx, by - bh, bw, bh);
    poly(x, mix('#8d8a84', haze, 0.4), bx - 3, by - bh, bx + bw / 2, by - bh - 8, bx + bw + 3, by - bh);
    x.fillStyle = fence; x.fillRect(bx + bw / 2 - 2, by - bh - 12, 4, 4);
  }
  const coats = ['#5a3a26', '#3a2a20', '#7a4a2a', '#2a2422'];
  for (let i = 0; i < 18; i++) {
    const px = R.range(10, w - 10), py = Math.min(h - 2, yAt(px) + R.range(h * 0.08, h * 0.22)),
      dir = R.chance(0.5) ? 1 : -1;
    x.fillStyle = mix(coats[i % 4], haze, 0.3);
    x.beginPath(); x.ellipse(px, py - 4, 4.2, 1.8, 0, 0, TAU); x.fill();
    for (const lx of [-3, -1.8, 1.8, 3]) x.fillRect(px + lx - 0.4, py - 3, 0.8, 3);
    // grazing: head down
    poly(x, mix(coats[i % 4], haze, 0.3), px + dir * 3, py - 5, px + dir * 6, py - 1.5, px + dir * 6.8, py - 2.5,
      px + dir * 4.5, py - 5.8);
  }
}

// across the Sava from Usce: the old town on its ridge, Kalemegdan's walls, the Victor on his
// column, the cathedral spire, and the Belgrade Waterfront tower upriver
/** @param {Kit} k */
function belgrade(k) {
  const { x, w, h, R, haze, far, mid } = k;
  k.ridge(far, h * 0.66, h * 0.14, 0.15, k.seed);
  const town = mix(far, mid, 0.45), stone = mix('#b5a68a', haze, 0.4);
  for (let px = 0; px < w;) {
    const bw = R.range(14, 40), bh = R.range(0.22, 0.42) * h;
    x.fillStyle = town; x.fillRect(px, h * 0.84 - bh, bw - 1.5, bh);
    x.fillStyle = mix('#a86a4a', haze, 0.5); x.fillRect(px, h * 0.84 - bh - 2, bw - 1.5, 2);
    px += bw + R.range(0, 4);
  }
  // Kalemegdan: a long wall with bastions and crenellations above the river
  const k0 = w * 0.12, k1 = w * 0.42, ky = h * 0.62;
  x.fillStyle = stone; x.fillRect(k0, ky, k1 - k0, h * 0.84 - ky);
  for (let bx = k0; bx < k1; bx += 60) x.fillRect(bx, ky - 10, 26, 12);
  for (let bx = k0; bx < k1; bx += 6) x.fillRect(bx, ky - 3, 3, 3);
  x.fillStyle = mix(stone, '#000', 0.12); for (let bx = k0 + 10; bx < k1; bx += 60) x.fillRect(bx, ky + 8, 2, 10);
  // the Victor on his column
  const vx = w * 0.36; x.fillStyle = mid; x.fillRect(vx - 2, h * 0.28, 4, ky - h * 0.28);
  x.fillRect(vx - 5, ky - 6, 10, 6);
  x.fillRect(vx - 1.5, h * 0.22, 3, h * 0.06); disc(x, vx, h * 0.215, 2, mid);
  // the cathedral: nave and green spire
  const cx = w * 0.52; x.fillStyle = mix('#d8cfbf', haze, 0.4); x.fillRect(cx - 18, h * 0.5, 36, h * 0.34);
  x.fillRect(cx - 5, h * 0.3, 10, h * 0.2);
  poly(x, mix('#4e7a62', haze, 0.4), cx - 6, h * 0.3, cx, h * 0.12, cx + 6, h * 0.3);
  // Belgrade Waterfront tower: slim, glass, twisting to its top
  const tx = w * 0.8;
  poly(x, mix('#7d93a4', haze, 0.35), tx - 12, h * 0.84, tx - 8, h * 0.04, tx + 6, h * 0.02, tx + 12, h * 0.84);
  poly(x, mix('#a9bccb', haze, 0.35), tx + 2, h * 0.84, tx + 1, h * 0.03, tx + 6, h * 0.02, tx + 12, h * 0.84);
  // the river
  x.fillStyle = mix('#6e8c95', haze, 0.3); x.fillRect(0, h * 0.84, w, h * 0.16);
  x.strokeStyle = rgba('#ffffff', 0.22); x.lineWidth = 1;
  glints(k, 70, h * 0.86, h * 0.13, [8, 30]);
}

// kinds that are only made-up hills: with the real skyline drawn, they leave nothing of their own
const HILLS_ONLY = new Set(['mountains', 'mesa', 'crag', 'raceway', 'rolling']);
/** the kinds of tree a course's theme has @param {{ trees: any, oaks?: boolean }} theme @returns {any[]} */
export function treeKindsOf(theme) {
  if (theme.oaks) return ['oak', theme.trees]; // live oaks among them (Mt. SAC's hills)
  return theme.trees === 'palm' ? ['palm', 'eucalyptus'] : [theme.trees];
}
/** The far backdrop tile: a ridge line, then the venue's own skyline, hazing toward the foot.
 * With `realHills`, the made-up ridges are left out (the behind view draws the real ones).
 * @param {Scene} sc @param {number} w @param {number} h @param {string} kind @param {boolean} [realHills]
 * @returns {HTMLCanvasElement} */
export function makeBackdrop(sc, w, h, kind, realHills = false) {
  const [c, x] = sc.canvas(w, h), R = new RNG(sc.seed + 11), th = sc.theme, haze = th.sky[1];
  /** @type {Kit['wrap']} */
  const wrap = (fn) => wrapX(x, w, fn);
  /** @type {Kit} */
  const k = {
    x, w, h, R, id: sc.course.id ?? '', seed: sc.seed, haze, th, far: mix(th.back, haze, 0.55), mid: mix(th.back, haze, 0.25), near: th.back,
      wrap,
    ridge: (col, y0, amp, rough, seed) => {
      const r2 = new RNG(seed), ph = [r2.range(0, 6), r2.range(0, 6), r2.range(0, 6)];
      /** @type {[number, number][]} */
      const pts = [];
      for (let i = 0; i <= 64; i++) {
        const t = i / 64, wave = 0.3 * Math.sin(t * TAU * 2 + ph[0]) + 0.15 * Math.sin(t * TAU * 5 + ph[1]);
        pts.push([t * w,
          y0 - amp * (0.5 + wave + rough * 0.12 * Math.sin(t * TAU * 13 + ph[2]) + rough * 0.06 * (r2.next() - 0.5))]);
      }
      if (!realHills) wrap(() => poly(x, col, 0, h, ...pts.flat(), w, h));
      // with the real hills behind, there is no painted ridge: what stands on one stands at the foot
      else for (const p of pts) p[1] = h - (h - p[1]) * 0.2;
      return pts;
    },
    buildings: (col, hmin, hmax, windows, tanks = false) => {
      for (let px = 0; px < w;) {
        const bw = R.range(18, 60), bh = R.range(hmin, hmax) * h;
        x.fillStyle = col; x.fillRect(px, h - bh, bw - 2, bh);
        x.fillStyle = rgba('#ffffff', 0.13);
        for (let wy = h - bh + 5; windows && wy < h - 4; wy += 6) {
          for (let wx = px + 3; wx < px + bw - 5; wx += 5) if (R.chance(0.6)) x.fillRect(wx, wy, 2, 2.5);
        }
        if (tanks && R.chance(0.22)) { // rooftop water tower
          const tx = px + bw * 0.5, ty = h - bh;
          x.fillStyle = col; x.fillRect(tx - 5, ty - 14, 10, 10);
          poly(x, col, tx - 6, ty - 14, tx, ty - 20, tx + 6, ty - 14);
          x.fillRect(tx - 5, ty - 4, 1.2, 4); x.fillRect(tx + 4, ty - 4, 1.2, 4);
        }
        px += bw + R.range(0, 6);
      }
    },
    dots: (col, yb = 0.92) => {
      for (let i = 0; i < 160; i++) { const px = R.next() * w, py = h * yb - R.next() * h * 0.08, r = R.range(2, 6);
        disc(x, px, py, r, col); }
    },
  };
  if (!(realHills && HILLS_ONLY.has(kind))) (KINDS[kind] ?? ((/** @type {Kit} */ q) => q.ridge(q.far, h * 0.8, h * 0.3, 0.4, sc.seed)))(k);
  if (realHills) return c; // no haze band either: the strip sits on the real hills
  x.fillStyle = linGrad(x, [0, 0, 0, h], [[0, rgba(haze, 0)], [1, rgba(haze, sc.course.weather === 'fog' ? 0.75 : 0.35)]]);
  x.fillRect(0, 0, w, h);
  return c;
}

/** The sky's clouds, a tile that wraps: puffs on a clear day, gray streaks otherwise.
 * @param {Scene} sc @param {number} w @param {number} h */
export function makeClouds(sc, w, h) {
  const [c, x] = sc.canvas(w, h), R = new RNG(sc.seed + 3), wx = sc.course.weather;
  if (wx === 'fog') return c;
  const base = mix(sc.theme.sky[1], '#ffffff', 0.5);
  /** @param {number} px @param {number} py @param {number} r @param {(g: CanvasGradient) => void} stops */
  const puff = (px, py, r, stops, sy = 1) => {
    for (const dx of [-w, 0, w]) {
      const g = sy === 1 ? x.createRadialGradient(px + dx, py - r * 0.3, 1, px + dx, py,
        r) : x.createRadialGradient(px + dx, py, 1, px + dx, py, r);
      stops(g);
      x.save(); x.translate(px + dx, py); x.scale(1, sy); x.translate(-px - dx, -py);
      x.fillStyle = g; x.beginPath(); x.arc(px + dx, py, r, 0, TAU); x.fill(); x.restore();
    }
  };
  if (wx === 'clear') {
    for (let i = 0; i < 7; i++) {
      const cx = R.range(0, w), cy = R.range(h * 0.15, h * 0.6), s = R.range(40, 110);
      for (let k = 0; k < 7; k++) {
        const px = cx + R.range(-s, s), py = cy + R.range(-s * 0.2, s * 0.15), r = R.range(s * 0.3, s * 0.6);
        puff(px, py, r, (g) => { g.addColorStop(0, rgba('#ffffff', 0.85)); g.addColorStop(0.7, rgba(base, 0.5));
          g.addColorStop(1, rgba(base, 0)); });
      }
    }
    return c;
  }
  const dark = wx === 'rain' ? 0.35 : 0.2;
  for (let i = 0; i < 26; i++) {
    const cx = R.range(0, w), cy = R.range(0, h * 0.75), rw = R.range(120, 320), rh = R.range(14, 40);
    const col = mix(sc.theme.sky[0], '#2a2f35', R.range(0, dark));
    puff(cx, cy, rw, (g) => { g.addColorStop(0, rgba(col, 0.55)); g.addColorStop(1, rgba(col, 0)); }, rh / rw);
  }
  return c;
}

/** The far tree line: two hazy rows of the theme's trees. @param {Scene} sc @param {number} w @param {number} h */
export function makeFarTrees(sc, w, h) {
  const g = farTreeSteps(sc, w, h);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/**
 * makeFarTrees a few dozen crowns at a time (Scene.prewarm: the whole of it was a long frame mid-race)
 * @param {Scene} sc @param {number} w @param {number} h @returns {Generator<void, HTMLCanvasElement>}
 */
export function* farTreeSteps(sc, w, h) {
  const [c, x] = sc.canvas(w, h), R = new RNG(sc.seed + 21), haze = sc.theme.sky[1], k = sc.theme.trees;
  /** @type {Record<string, string | undefined>} */
  const cols = { autumn: '#9a6a3a', conifer: '#2c4632', bare: '#6a6058', poplar: '#6a6058', palm: '#6b7a4a' };
  const baseCol = cols[k] ?? '#7d8b6a';
  for (let layer = 0; layer < 2; layer++) {
    const fog = layer === 0 ? 0.62 : 0.42, col = mix(baseCol, haze, fog), yb = h - (layer === 0 ? h * 0.18 : 0);
    const kit = { x, w, h, R, col, yb, layer, fog, baseCol, haze, sc };
    if (k === 'conifer') farFirs(kit);
    else if (k === 'bare' || k === 'poplar') farBare(kit, k === 'poplar' ? 0.12 : 0.35);
    else yield* farCanopy(kit, k);
    yield;
  }
  return c;
}
/** @typedef {{ x: Ctx, w: number, h: number, R: RNG, col: string, yb: number, layer: number, fog: number,
 *   baseCol: string, haze: string, sc: Scene }} FarKit */
/** @param {FarKit} f */
function farFirs({ x, w, h, R, col, yb, layer }) {
  for (let px = -20; px < w + 20; px += R.range(4, 10)) {
    const th = R.range(0.4, 1) * h * (layer ? 0.85 : 1);
    poly(x, col, px - th * 0.2, yb, px, yb - th, px + th * 0.2, yb);
  }
}
/** @param {FarKit} f @param {number} sp */
function farBare({ x, w, h, R, col, yb, layer }, sp) {
  x.strokeStyle = col; x.lineWidth = 1;
  for (let px = -20; px < w + 20; px += R.range(6, 16)) {
    const th = R.range(0.4, 1) * h * (layer ? 0.85 : 1);
    x.globalAlpha = 0.85;
    for (let j = 0; j < 9; j++) {
      x.beginPath(); x.moveTo(px, yb);
      x.quadraticCurveTo(px + R.range(-sp, sp) * th * 0.5, yb - th * 0.5, px + R.range(-sp, sp) * th,
        yb - th * R.range(0.6, 1));
      x.stroke();
    }
    x.globalAlpha = 0.35; x.fillStyle = col; x.beginPath();
    x.ellipse(px, yb - th * 0.55, th * sp, th * 0.42, 0, 0, TAU); x.fill(); x.globalAlpha = 1;
  }
}
/** a continuous canopy: overlapping crowns along an undulating line @param {FarKit} f @param {string} k
 * @returns {Generator<void, void>} */
function* farCanopy({ x, w, h, R, col, yb, layer, fog, baseCol, haze, sc }, k) {
  x.fillStyle = col; x.fillRect(0, yb - h * 0.25, w, h * 0.25);
  for (let px = -20, n = 1; px < w + 20; px += R.range(6, 12), n++) {
    // (and drawn as it goes: a canvas read back only at the end drew them all then)
    if (!(n % 12)) { x.getImageData(0, 0, 1, 1); yield; }
    const r = R.range(0.16, 0.34) * h * (layer ? 0.9 : 1);
    const tc = k === 'autumn' ? mix(R.pick(AUTUMN), haze, fog) : mix(baseCol, haze, fog + R.range(-0.06, 0.06));
    const cy = yb - h * 0.25 - r * 0.2 + Math.sin(px / 90) * h * 0.08;
    if (sc.gfx !== 'real') { disc(x, px, cy, r, tc); continue; }
    leafClumps(x, R, { cx: px, cy, r, col: tc, sun: sc.sunDir, n: 46, rx: 1.15, base: -0.22, w0: 0.12, w1: 0.22, h0: 0.1, h1: 0.17 });
  }
  if (k !== 'palm' && k !== 'eucalyptus') return;
  x.strokeStyle = col; x.lineWidth = 1.2;
  for (let i = 0; i < 18; i++) {
    const px = R.range(0, w), th = R.range(0.7, 1) * h;
    polyline(x, px, yb, px + R.range(-4, 4), yb - th); disc(x, px, yb - th, h * 0.08, col);
  }
}

/** A cartoon tree sprite, standing on the bottom of its canvas.
 * @param {number} sunDir @param {import('./sceneTypes.js').TreeKind} kind @param {RNG} R @param {number} hPx */
export function cartoonTree(sunDir, kind, R, hPx) {
  const wPx = Math.round(hPx * ({ poplar: 0.35, conifer: 0.5 }[/** @type {string} */ (kind)] ?? 0.85));
  const [c, x] = canvas(wPx, hPx), cx = wPx / 2;
  /** @param {number} top @param {number} wb @param {string} col */
  const trunk = (top, wb, col) => poly(x, col, cx - wb, hPx, cx - wb * 0.45, hPx - top, cx + wb * 0.45, hPx - top,
    cx + wb, hPx);
  const T = { x, cx, hPx, wPx, R, sun: -sunDir, trunk };
  switch (kind) {
    case 'autumn': case 'summer': case 'eucalyptus': case 'oak': leafyTree(T, kind === 'eucalyptus'); break;
    case 'conifer': coniferTree(T); break;
    case 'palm': palmTree(T); break;
    case 'poplar': poplarTree(T); break;
    case 'bare': bareTree(T); break;
  }
  return c;
}
/** @typedef {{ x: Ctx, cx: number, hPx: number, wPx: number, R: RNG, sun: number,
 *   trunk: (top: number, wb: number, col: string) => void }} TreeKit */
/** @param {TreeKit} T @param {boolean} euc */
function leafyTree({ x, cx, hPx, R, sun, trunk }, euc) {
  const [tcol, top, wb, cols, cy, rr, n, rs] = euc
    ? ['#c2b49a', 0.62, 0.03, ['#5e6c4e', '#66735a', '#55654a'], 0.72, 0.24, 7, 0.8]
    : ['#4a3a2c', 0.5, 0.04, AUTUMN, 0.62, 0.3, 10, 1];
  trunk(hPx * top, hPx * wb, tcol);
  x.strokeStyle = tcol; x.lineWidth = hPx * 0.012;
  for (let i = 0; i < 3; i++) {
    polyline(x, cx, hPx - hPx * (0.35 + i * 0.08), cx + R.range(-1, 1) * hPx * 0.22, hPx - hPx * (0.55 + i * 0.07));
  }
  const col = R.pick(cols), ccy = hPx - hPx * cy, Rr = hPx * rr;
  const pts = Array.from({ length: n },
    () => [cx + R.range(-1, 1) * Rr * 0.75, ccy + R.range(-0.8, 0.7) * Rr * 0.7, R.range(0.35, 0.6) * Rr * rs]);
  for (const [bx, by, r] of pts) disc(x, bx, by + r * 0.25, r, shade(col, -0.3));
  for (const [bx, by, r] of pts) disc(x, bx, by, r, col);
  for (const [bx, by, r] of pts) disc(x, bx + sun * r * 0.3, by - r * 0.32, r * 0.55, shade(col, 0.16));
  x.globalAlpha = 0.6;
  for (let i = 0; i < 70; i++) {
    const a = R.range(0, TAU), d = R.next() * Rr;
    disc(x, cx + Math.cos(a) * d, ccy + Math.sin(a) * d * 0.8, hPx * 0.008, R.chance(0.5) ? shade(col,
      0.25) : shade(col, -0.35));
  }
  x.globalAlpha = 1;
  x.fillStyle = 'rgba(120,110,90,0.5)';
  for (let i = 0; i < (euc ? 6 : 0); i++) x.fillRect(cx - hPx * 0.01, hPx - R.range(0.05, 0.55) * hPx, hPx * 0.02,
    hPx * 0.02);
}
/** @param {TreeKit} T */
function coniferTree({ x, cx, hPx, wPx, R, sun, trunk }) {
  trunk(hPx * 0.2, hPx * 0.025, '#3a2c22');
  const col = R.pick(['#2c4632', '#34523a', '#263f2d', '#2f4a3a']), tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, yb = hPx - hPx * (0.1 + t * 0.8), wd = wPx * 0.48 * (1 - t * 0.85), ht = hPx * 0.22;
    x.fillStyle = shade(col, -0.05 * (tiers - i) / tiers);
    x.beginPath(); x.moveTo(cx - wd, yb); x.quadraticCurveTo(cx - wd * 0.3, yb - ht * 0.2, cx, yb - ht);
    x.quadraticCurveTo(cx + wd * 0.3, yb - ht * 0.2, cx + wd, yb); x.quadraticCurveTo(cx, yb - ht * 0.15, cx - wd, yb);
    x.fill();
    x.fillStyle = shade(col, 0.14);
    x.beginPath(); x.moveTo(cx, yb - ht); x.quadraticCurveTo(cx + sun * wd * 0.3, yb - ht * 0.2, cx + sun * wd, yb);
    x.lineTo(cx + sun * wd * 0.5, yb - ht * 0.1); x.fill();
  }
}
/** @param {TreeKit} T */
function palmTree({ x, cx, hPx, wPx, R }) {
  x.strokeStyle = '#8b6f4e'; x.lineCap = 'round';
  const bend = R.range(-0.15, 0.15) * wPx;
  let px = cx, py = hPx;
  for (let i = 0; i < 12; i++) {
    const nx = cx + bend * Math.sin((i + 1) / 12 * 1.4), ny = hPx - hPx * 0.78 * (i + 1) / 12;
    x.lineWidth = hPx * (0.03 - i * 0.0012); polyline(x, px, py, nx, ny); px = nx; py = ny;
  }
  for (let i = 0; i < 11; i++) {
    const a = -Math.PI / 2 + (i - 5) * 0.32 + R.range(-0.1, 0.1), L = hPx * R.range(0.22, 0.3);
    x.strokeStyle = i % 2 ? '#4f6b34' : '#5f7d3c'; x.lineWidth = hPx * 0.022;
    x.beginPath(); x.moveTo(px, py);
    x.quadraticCurveTo(px + Math.cos(a) * L * 0.7, py + Math.sin(a) * L * 0.5 - L * 0.2, px + Math.cos(a) * L,
      py + Math.sin(a) * L + L * 0.45);
    x.stroke();
  }
}
/** @param {TreeKit} T */
function poplarTree({ x, cx, hPx, wPx, R, trunk }) {
  trunk(hPx * 0.9, hPx * 0.018, '#5a5048');
  x.strokeStyle = 'rgba(90,80,72,0.75)'; x.lineWidth = Math.max(1, hPx * 0.005);
  for (let i = 0; i < 46; i++) {
    const y0 = hPx - hPx * R.range(0.12, 0.85), len = hPx * R.range(0.08, 0.22), dir = R.chance(0.5) ? 1 : -1;
    x.beginPath(); x.moveTo(cx, y0);
    x.quadraticCurveTo(cx + dir * wPx * 0.25, y0 - len * 0.5, cx + dir * wPx * R.range(0.1, 0.42), y0 - len);
    x.stroke();
  }
}
/** a bare winter tree @param {TreeKit} T */
function bareTree({ x, cx, hPx, R }) {
  /** @param {number} bx @param {number} by @param {number} len @param {number} ang @param {[number, number]} wd */
  const branch = (bx, by, len, ang, [w, d]) => {
    const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
    x.strokeStyle = '#4b4038'; x.lineWidth = w; x.lineCap = 'round'; polyline(x, bx, by, ex, ey);
    for (let i = 0; d > 0 && i < (d > 3 ? 2 : 3); i++) {
      branch(ex, ey, len * R.range(0.58, 0.78), ang + R.range(-0.6, 0.6), [w * 0.62, d - 1]);
    }
  };
  branch(cx, hPx, hPx * 0.34, -Math.PI / 2 + R.range(-0.08, 0.08), [hPx * 0.04, 5]);
}
