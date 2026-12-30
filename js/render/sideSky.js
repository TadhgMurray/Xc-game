// What the cross country side view builds once per layout: the clouds, the nearer tree line,
// the canopy in the woods, soft patches for the field, tree shadows and fallen leaves. Each is
// drawn into a canvas, seeded from the course, so nothing changes from frame to frame.

import { clamp, lerp, mix, shade, rgba, RNG } from '../util.js';
import { leafRoof } from './pixelArt.js';
import { TAU, AUTUMN, vn, ellipses, fillPath, canvas, wrapX as wrap } from './sceneryShared.js';

/** @typedef {import('./sideScenery.js').XcScene} XcScene */
/** @typedef {import('./sideScenery.js').SideState} SideState */
/** @typedef {'dry' | 'lush' | 'bare' | 'damp' | 'clover'} BlobKind */

const LEAF = ['#c8641e', '#d98b2b', '#b8452a', '#e2b13c', '#9a5a26', '#7a4a22', '#c9a23a'];
const SKYLINES = ['city', 'citysmall', 'london', 'belgrade', 'sea', 'crag', 'raceway', 'mountains', 'mesa'];

/** A copy of c with a haze of col over it. @param {HTMLCanvasElement} c @param {string} col @param {number} a */
export function hazeCopy(c, col, a) {
  const [o, x] = canvas(c.width, c.height);
  x.drawImage(c, 0, 0);
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = rgba(col, a); x.fillRect(0, 0, o.width, o.height);
  return o;
}
/**
 * A blurred copy of c; the pixel style keeps hard edges, never a blur.
 * @param {SideState} S @param {HTMLCanvasElement} c @param {number} px
 */
function blurCopy(S, c, px) {
  if (S.pixel) return c;
  const [o, x] = canvas(c.width, c.height);
  x.filter = `blur(${px}px)`; x.drawImage(c, 0, 0); x.filter = 'none';
  return o;
}

// ------------------------------------------------------------------ clouds
/**
 * Clouds with shape: fair-weather cumulus (bright heaped tops, flat gray bases) under a clear
 * sky; a deck of stratocumulus cells with darker undersides when it's overcast, lower and darker
 * in rain. Smaller and flatter toward the horizon. z: their size, for a picture shorter than its page (the menu's: at full size
 * only their dark undersides hung in view, over the hills).
 * @param {XcScene} sc @param {SideState} S @param {[number, number]} size @param {number} [z]
 */
export function makeClouds(sc, S, [w, h], z = 1) {
  const [c, x] = sc.canvas(w, h), R = new RNG(sc.seed + 5);
  if (S.sky === 'fog') return c;
  const clear = S.sky === 'clear';
  if (clear) for (let i = 0; i < 10 * (sc.theme.clouds ?? 1); i++) cumulus(sc, S, x, [R, w, h, z]);
  else cloudDeck(sc, x, [R, w, h, z], S.sky === 'rain' ? 1 : 0);
  return blurCopy(S, c, (S.real ? 2.4 - +clear * 0.8 : 0.6) * sc.dpr);
}
/**
 * One fair-weather cumulus: puffs heaped over a flat base, lit from the sun's side.
 * @param {XcScene} sc @param {SideState} S @param {CanvasRenderingContext2D} x @param {[RNG, number, number, number]} tile
 */
function cumulus(sc, S, x, [R, w, h, z]) {
  const th = sc.theme, shadow = mix(th.sky[0], '#8f9aab', 0.55), lit = mix('#ffffff', th.sun[2], 0.25);
  const t = R.next(), yb = h * (0.22 + 0.62 * Math.pow(t, 0.8)), size = (1 - t * 0.6) * R.range(40, 105) * z;
  const cx = R.range(0, w);
  /** @type {[number, number, number][]} */
  const puffs = [];
  for (let j = 0, n = 6 + R.int(0, 6); j < n; j++) {
    const u = R.range(-1, 1), r = size * R.range(0.3, 0.55) * (1 - Math.abs(u) * 0.45);
    puffs.push([cx + u * size * 1.15, yb - r * R.range(0.35, 0.9) - (1 - Math.abs(u)) * size * 0.28, r]);
  }
  const flat = 1 - t * 0.35; // squash toward the horizon
  puffs.sort((a, b) => b[1] - a[1]); // low puffs first: the heaped tops come last, lit
  wrap(x, w, () => {
    x.save(); x.beginPath(); x.rect(cx - size * 3, yb - size * 3, size * 6, size * 3); x.clip();
    x.translate(0, yb); x.scale(1, flat); x.translate(0, -yb);
    if (!S.real) {
      x.fillStyle = rgba(shadow, 0.9); x.beginPath();
      for (const [px, py, r] of puffs) { x.moveTo(px + r, py); x.arc(px, py, r, 0, TAU); }
      x.fill();
      x.fillStyle = rgba(lit, 0.95); x.beginPath();
      for (const [px, py, r] of puffs) {
        const ox = sc.sunDir * r * 0.14, oy = -r * 0.2;
        x.moveTo(px + ox + r * 0.84, py + oy); x.arc(px + ox, py + oy, r * 0.84, 0, TAU);
      }
      x.fill();
    } else {
      for (const [px, py, r] of puffs) {
        const g = x.createRadialGradient(px + sc.sunDir * r * 0.3, py - r * 0.45, r * 0.05, px, py, r * 1.02);
        g.addColorStop(0, rgba(lit, 1));
        g.addColorStop(0.5, rgba(mix(lit, shadow, 0.3), 0.97));
        g.addColorStop(1, rgba(shadow, 0.9));
        x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
      }
      const bg = x.createLinearGradient(0, yb - size * 0.35, 0, yb); // the flat gray base
      bg.addColorStop(0, rgba(shadow, 0)); bg.addColorStop(1, rgba(shade(shadow, -0.08), 0.55));
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = bg;
      x.fillRect(cx - size * 3, yb - size * 0.35, size * 6, size * 0.35); x.globalCompositeOperation = 'source-over';
    }
    x.restore();
  });
}
/**
 * An overcast deck: broad darker masses first, so it isn't one even gray, then lumpy cells
 * gathered in drifts with breaks between, the far ones first so the ones overhead overlap them.
 * @param {XcScene} sc @param {CanvasRenderingContext2D} x @param {[RNG, number, number, number]} tile @param {number} rain
 */
function cloudDeck(sc, x, [R, w, h, z], rain) {
  const th = sc.theme, mass = mix(th.sky[0], '#4a525c', 0.35 + rain * 0.25);
  for (let i = 0; i < 16; i++) {
    const cx = R.range(0, w), cy = h * R.range(0.05, 0.75), rw = R.range(150, 400) * z, rh = rw * R.range(0.12, 0.25);
    wrap(x, w, () => {
      const g = x.createRadialGradient(cx, cy, 1, cx, cy, rw);
      g.addColorStop(0, rgba(mass, 0.38)); g.addColorStop(1, rgba(mass, 0));
      x.save(); x.translate(cx, cy); x.scale(1, rh / rw); x.translate(-cx, -cy);
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rw, 0, TAU); x.fill(); x.restore();
    });
  }
  /** @type {[number, number, number][]} */
  const cells = [];
  for (let i = 0; i < 300; i++) {
    const t = Math.pow(R.next(), 0.7), px = R.range(0, w);
    if (vn(px / 230 + t * 4.3, 731) < 0.42 - rain * 0.12) continue;
    cells.push([px, t, R.int(0, 1e9)]);
  }
  cells.sort((a, b) => b[1] - a[1]);
  for (const [px, t, sd] of cells) {
    const Rc = new RNG(sd), y = h * (0.02 + 0.86 * t), cw = lerp(130, 22, t) * Rc.range(0.6, 1.4) * z;
    const ch = cw * lerp(0.42, 0.2, t);
    const under = mix(th.sky[0], '#4f5862', 0.3 + rain * 0.22 + Rc.range(0, 0.12));
    const top = mix(th.sky[1], '#ffffff', 0.32 - rain * 0.22 + Rc.range(-0.08, 0.08));
    const a = lerp(0.72, 0.5, t);
    const lumps = [0, 1, 2].map(() => [Rc.range(-0.35, 0.35) * cw, Rc.range(-0.25, 0.1) * ch,
        cw * Rc.range(0.28, 0.48)]);
    /** @param {string} col @param {(l: number[]) => [number, number, number, number]} f */
    const layer = (col, f) => {
      x.fillStyle = col; x.beginPath();
      for (const l of lumps) {
        const [ox, oy, rx, ry] = f(l);
        x.moveTo(px + ox + rx, y + oy); x.ellipse(px + ox, y + oy, rx, ry, 0, 0, TAU);
      }
      x.fill();
    };
    wrap(x, w, () => {
      layer(rgba(under, a), ([ox, oy, r]) => [ox, oy + ch * 0.32, r * 0.88, r * ch / cw * 1.2]);
      layer(rgba(mix(under, top, 0.55), a), ([ox, oy, r]) => [ox, oy - ch * 0.04, r, r * ch / cw * 1.3]);
      layer(rgba(top, a * 0.75),
          ([ox, oy, r]) => [ox + sc.sunDir * r * 0.15, oy - ch * 0.3, r * 0.55, r * ch / cw * 0.7]);
    });
  }
}

// ------------------------------------------------------------------ the nearer tree line
/**
 * What a mid tree's painters share: the tile, its height, the haze, the sun's side, the style,
 * and the generator of the tree being drawn (each tree draws from its own, so its wrapped copies
 * match).
 * @typedef {{ x: CanvasRenderingContext2D, h: number, air: (col: string) => string, sun: number, real: boolean,
 *   R: RNG }} MidTree
 */
/**
 * The nearer tree line: copses of trees with gaps between them where the far, paler line shows
 * through. Hazed less than the far line, more than the trees beside the course.
 * @param {XcScene} sc @param {SideState} S @param {number} w @param {number} h
 */
export function* midTreeSteps(sc, S, w, h) {
  const [c, x] = sc.canvas(w, h), R = new RNG(sc.seed + 77), th = sc.theme, kind = th.trees;
  const fogK = S.sky === 'fog' ? 0.55 : 0.3;
  /** @type {MidTree} */
  const T = { x, h, air: (col) => mix(col, S.cool, fogK), sun: sc.sunDir, real: S.real, R };
  const open = SKYLINES.includes(th.backdrop) ? 0.52 : 0.36;
  const cov = (/** @type {number} */ px) => 0.55 * vn(px / 160 + sc.seed % 97, 701) + 0.3 * vn(px / 55,
      702) + 0.15 * vn(px / 17, 703);
  let kinds = [kind];
  if (kind === 'palm') kinds = ['palm', 'eucalyptus'];
  let odd = kind; // now and then one of another kind
  if (kind === 'conifer') odd = 'bare';
  else if (kind === 'autumn') odd = 'conifer';
  // a low hedge and scrub line along the foot, so the trees stand in something
  x.fillStyle = T.air(shade(th.rough, -0.25));
  for (let px = -10; px < w + 10; px += R.range(5, 10)) {
    const r = h * R.range(0.05, 0.11);
    x.beginPath(); x.ellipse(px, h, r * 1.6, r, 0, Math.PI, TAU); x.fill();
  }
  let n = 0;
  for (let px = 0; px < w; px += R.range(7, 15) * (kind === 'bare' ? 1.35 : 1)) { // (bare ones stand apart, for the sky to show through)
    const cv = Math.min(cov(px), cov(px + w)) * 0.5 + 0.5 * cov(px); // fade toward the seam
    if (cv < open && !R.chance(0.08)) continue;
    const ht = h * clamp(0.38 + (cv - open) * 1.6 + R.range(-0.08, 0.12), 0.3, 0.98);
    const k2 = R.chance(0.1) && kind !== 'palm' ? odd : R.pick(kinds);
    const seed = R.int(0, 1e9);
    wrap(x, w, () => { T.R = new RNG(seed); midTree(T, px, ht, k2); });
    if (++n % 8 === 0) yield;
  }
  return S.real ? blurCopy(S, c, 0.5 * sc.dpr) : c;
}
/** One tree of the mid line, by kind. @param {MidTree} T @param {number} px @param {number} ht @param {string} k2 */
function midTree(T, px, ht, k2) {
  const { x, h: base, air, sun, R } = T;
  switch (k2) {
    case 'conifer': {
      const col = R.pick(['#2c4632', '#34523a', '#263f2d', '#3a5640']), wd = ht * R.range(0.18, 0.26);
      fillPath(x, air(shade(col, -0.1)), [px - wd, base, px, base - ht, px + wd, base]);
      fillPath(x, air(shade(col, 0.12)), [px, base - ht, px + sun * wd, base, px + sun * wd * 0.3, base]);
      if (!T.real) return;
      x.strokeStyle = air(shade(col, -0.25)); x.lineWidth = 0.8;
      for (let j = 1; j < 6; j++) {
        const yy = base - ht * (j / 6.5), hw = wd * (1 - j / 6.5);
        x.beginPath(); x.moveTo(px - hw, yy + 2); x.lineTo(px + hw, yy + 2); x.stroke();
      }
      return;
    }
    case 'bare': case 'poplar': return bareTree(T, px, ht, k2 === 'poplar');
    case 'palm': {
      x.strokeStyle = air('#8b6f4e'); x.lineWidth = Math.max(1, ht * 0.025);
      x.beginPath();
      x.moveTo(px, base);
      x.quadraticCurveTo(px + ht * 0.05, base - ht * 0.5, px + ht * 0.02, base - ht);
      x.stroke();
      x.strokeStyle = air('#55703a'); x.lineWidth = Math.max(1, ht * 0.02);
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.38, L = ht * 0.24;
        x.beginPath(); x.moveTo(px + ht * 0.02, base - ht);
        x.quadraticCurveTo(px + Math.cos(a) * L * 0.7, base - ht + Math.sin(a) * L * 0.5 - L * 0.2,
            px + Math.cos(a) * L, base - ht + Math.sin(a) * L + L * 0.5);
        x.stroke();
      }
      return;
    }
    default: return broadleaf(T, px, ht, k2);
  }
}
/**
 * A bare tree or a poplar: branching limbs and twigs. @param {MidTree} T @param {number} px
 * @param {number} ht @param {boolean} pop
 */
function bareTree({ x, h: base, air, R, sun }, px, ht, pop) {
  // (its wood dark low down and away from the sun, light up on the sun's side: all of one color, a row of them was one brown shape)
  const own = R.range(-0.1, 0.1), wood = ['#463c35', '#5f5248', '#7b6a5b', '#9a8671'].map((c) => air(shade(c, own)));
  x.lineCap = 'round';
  /**
   * @param {number} bx @param {number} by @param {number} len @param {number} ang @param {[number, number]} wd line
   * width, depth
   */
  const branch = (bx, by, len, ang, [lw, d]) => {
    const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
    const up = (base - ey) / ht, q = d > 3 ? 0.8 : (up - 0.35) * 3.4 + ((ex - px) / ht) * sun * 3 + (d < 2 ? 0.5 : 0);
    x.strokeStyle = wood[clamp(Math.round(q), 0, 3)];
    x.lineWidth = Math.max(1.1, lw); x.beginPath(); x.moveTo(bx, by); x.lineTo(ex, ey); x.stroke();
    if (d > 0) {
      for (let i = 0; i < 2 + (d < 2 ? 1 : 0); i++) {
        branch(ex, ey, len * R.range(0.6, 0.78), ang + R.range(-1, 1) * (pop ? 0.25 : 0.6), [lw * 0.62, d - 1]);
      }
    }
  };
  branch(px, base, ht * (pop ? 0.45 : 0.36), -Math.PI / 2 + R.range(-0.05, 0.05), [Math.max(1, ht * 0.03), 4]);
}
/**
 * A broadleaf: fall colors, eucalyptus gray-green, or plain green. @param {MidTree} T @param {number} px
 * @param {number} ht @param {string} k2
 */
function broadleaf(T, px, ht, k2) {
  const { x, h: base, air, R } = T, euc = k2 === 'eucalyptus';
  let col;
  if (euc) col = R.pick(['#55654a', '#5e6c4e', '#66735a']);
  else if (k2 === 'autumn') col = R.chance(0.2) ? R.pick(['#6d7a3a', '#5f6e3a']) : R.pick(AUTUMN);
  else col = R.pick(['#4f6b38', '#5a7a40', '#466233']);
  x.strokeStyle = air(euc ? '#bdb096' : '#3e3228'); x.lineWidth = Math.max(1, ht * 0.035);
  x.beginPath(); x.moveTo(px, base); x.lineTo(px + R.range(-2, 2), base - ht * 0.55); x.stroke();
  const rx = ht * R.range(0.28, 0.4), ry = ht * R.range(0.28, 0.36), cy = base - ht + ry;
  crown(T, [px, cy, rx, ry], col);
  if (R.chance(0.5)) crown(T, [px + R.range(-0.6, 0.6) * rx, cy + ry * 0.3, rx * 0.7, ry * 0.65], col);
}
/**
 * A crown of leaves. @param {MidTree} T @param {[number, number, number, number]} e cx, cy, rx, ry @param {string} col
 */
function crown({ x, air, sun, real, R }, [cx, cy, rx, ry], col) {
  if (!real) {
    ellipses(x, air(shade(col, -0.12)), [[cx, cy + ry * 0.12, rx, ry]]);
    ellipses(x, air(shade(col, 0.1)), [[cx + sun * rx * 0.2, cy - ry * 0.2, rx * 0.62, ry * 0.6]]);
    return;
  }
  for (let i = 0, n = Math.round(18 + rx * 1.2); i < n; i++) {
    const a = R.range(0, TAU), d = Math.sqrt(R.next()), qx = cx + Math.cos(a) * d * rx, qy = cy + Math.sin(a) * d * ry;
    const t = clamp(0.5 - Math.sin(a) * d * 0.4 + Math.cos(a) * d * sun * 0.25 + R.range(-0.2, 0.2), 0, 1);
    x.fillStyle = air(shade(col, -0.25 + t * 0.35));
    x.beginPath();
    x.ellipse(qx, qy, rx * R.range(0.18, 0.3), ry * R.range(0.14, 0.24), R.range(0, Math.PI), 0, TAU);
    x.fill();
  }
}

// ------------------------------------------------------------------ the canopy in the woods
/** what the roof's leaves are drawn from (pixelArt.js) @param {XcScene} sc */
export const roofOf = (sc) => ({ seed: sc.seed + 123, trees: sc.theme.trees, autumn: !!sc.theme.leaves, ppm: sc.basePpm * sc.dpr });
/**
 * The canopy overhead in the woods, seen from underneath and from the side: masses of leaf
 * clusters, dark below and lit at the top, with sky showing through; bare branches in winter.
 * One tile, repeated along the course and slid up out of the frame at the edge of the woods.
 * @param {XcScene} sc @param {SideState} S
 */
export function makeCanopy(sc, S) {
  const th = sc.theme, ppm = sc.basePpm, w = Math.round(28 * ppm), h = Math.round(sc.H * (sc.pixel && th.trees === 'conifer' ? 0.17 : 0.3)); // (thin over pines: their points show)
  const [c, x] = sc.canvas(w, h), R = new RNG(sc.seed + 123);
  if (th.trees === 'bare' || th.trees === 'poplar') {
    winterLimbs(x, [w, h, ppm], R);
    return c;
  }
  if (sc.pixel) { leafRoof(c, roofOf(sc)); return c; }
  const pal = canopyPalette(th);
  // the canopy's lower edge: hangs lower in clumps (periodic, so the tile repeats cleanly)
  const f1 = R.range(0, TAU), f2 = R.range(0, TAU), f3 = R.range(0, TAU);
  const edge = (/** @type {number} */ px) => {
    const u = (px / w) * TAU;
    return h * (0.6 + 0.14 * Math.sin(u * 3 + f1) + 0.09 * Math.sin(u * 7 + f2) + 0.05 * Math.sin(u * 17 + f3));
  };
  for (let i = 0, n = S.real ? 2600 : 420; i < n; i++) {
    const fringe = R.next() < 0.12; // a few sprays hanging below the edge, so it isn't a hard line
    const px = R.range(0, w), e = edge(px), py = e * (fringe ? 1 + Math.pow(R.next(), 1.5) * 0.2 : R.range(-0.05, 1));
    const lit = (sc.sunDir > 0 ? px / w - 0.5 : 0.5 - px / w) * 0.1;
    const t = clamp(0.75 - (py / e) * 0.75 + (R.next() - 0.5) * 0.35 + lit, 0, 0.999);
    const col = pal[Math.floor(t * 4)];
    const r = (S.real ? ppm * R.range(0.12, 0.3) : ppm * R.range(0.5, 1.1)) * (fringe ? 0.55 : 1);
    const rot = R.range(-0.5, 0.5);
    wrap(x, w, () => { x.fillStyle = col; x.beginPath(); x.ellipse(px, py, r * 1.3, r * 0.8, rot, 0, TAU); x.fill(); });
  }
  canopyGaps(x, [w, ppm, S.real], edge, R);
  return S.real ? blurCopy(S, c, 0.4 * sc.dpr) : c;
}
/**
 * The canopy's four shades, darkest first.
 * @param {{ trees: string, leaves?: unknown }} th @returns {string[]}
 */
function canopyPalette(th) {
  if (th.trees === 'conifer') return ['#16241a', '#1f3322', '#2a432c', '#3b5a3a'];
  if (th.leaves) return ['#3a2a14', '#5a4020', '#8a6428', '#b98a3a'];
  if (th.trees === 'eucalyptus') return ['#2e3628', '#45503a', '#5f6c50', '#7d8b6a'];
  return ['#1a2a16', '#263c20', '#36522c', '#4f6e3a'];
}
/**
 * Gaps where the sky shows through the canopy: small and gathered in loose clusters, where it is thin.
 * @param {CanvasRenderingContext2D} x @param {[number, number, boolean]} tile width, pixels a meter, real style
 * @param {(px: number) => number} edge @param {RNG} R
 */
function canopyGaps(x, [w, ppm, real], edge, R) {
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < (real ? 22 : 8); i++) {
    const cx = R.range(0, w), cy = R.range(0.1, 0.55) * edge(cx), spread = ppm * R.range(0.4, 1.2);
    for (let j = 0; j < (real ? 9 : 4); j++) {
      const px = cx + R.normal(0, spread), py = cy + R.normal(0, spread * 0.5);
      const r = ppm * (real ? R.range(0.03, 0.11) : R.range(0.1, 0.22)), rot = R.range(-0.8, 0.8);
      wrap(x, w, () => { x.beginPath(); x.ellipse(px, py, r * 1.5, r, rot, 0, TAU); x.fill(); });
    }
  }
  x.globalCompositeOperation = 'source-over';
}
/**
 * Winter: limbs reaching in from above, a tangle of twigs.
 * @param {CanvasRenderingContext2D} x @param {[number, number, number]} tile w, h, pixels a meter @param {RNG} R
 */
function winterLimbs(x, [w, h, ppm], R) {
  /**
   * @param {RNG} Rb @param {[number, number]} at @param {number} len @param {number} ang @param {[number, number]} wd
   */
  const branch = (Rb, [bx, by], len, ang, [lw, d]) => {
    const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
    x.strokeStyle = '#2e2620'; x.lineWidth = lw; x.lineCap = 'round';
    x.beginPath();
    x.moveTo(bx, by);
    x.quadraticCurveTo((bx + ex) / 2 + Rb.range(-1, 1) * len * 0.2, (by + ey) / 2, ex, ey);
    x.stroke();
    if (d > 0) {
      for (let i = 0; i < 2 + (d < 3 ? 1 : 0); i++) {
        branch(Rb, [ex, ey], len * Rb.range(0.55, 0.75), ang + Rb.range(-0.7, 0.7), [lw * 0.62, d - 1]);
      }
    }
  };
  for (let i = 0; i < 9; i++) {
    const bx = R.range(0, w), a = Math.PI / 2 + R.range(-1.1, 1.1), len = h * R.range(0.35, 0.6), sd = R.int(0, 1e9);
    // the same limb in each copy
    wrap(x, w, () => branch(new RNG(sd), [bx, -10], len, a, [Math.max(2, ppm * 0.25), 5]));
  }
}

// ------------------------------------------------------------------ on the ground
/**
 * Soft patches of soil color for the trails. @param {SideState} S @param {string} col @param {number} a
 * @param {number} seed @param {number} blur
 */
export function softBlob(S, col, a, seed, blur) {
  const [c, x] = canvas(160, 64);
  scatter(x, new RNG(seed), rgba(col, a), [14, 0.6, 64, 20], [14, 32, 5, 11]);
  return blurCopy(S, c, blur);
}
/**
 * n ellipses of a color scattered over a disc d wide (by the canvas's middle, scaled sx by sy),
 * each rx0..rx1 by ry0..ry1, turned if rot.
 * @param {CanvasRenderingContext2D} x @param {RNG} R @param {string} col @param {number[]} spread n, d, sx, sy
 * @param {number[]} size rx0, rx1, ry0, ry1, and 1 to turn them
 */
function scatter(x, R, col, [n, D, sx, sy], [rx0, rx1, ry0, ry1, rot]) {
  x.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = R.range(0, TAU), d = Math.sqrt(R.next()) * D;
    x.beginPath();
    x.ellipse(x.canvas.width / 2 + Math.cos(a) * d * sx, x.canvas.height / 2 + Math.sin(a) * d * sy,
        R.range(rx0, rx1), R.range(ry0, ry1), rot ? R.range(0, 3) : 0, 0, TAU);
    x.fill();
  }
}
/**
 * Soft patches of a color for the field, two of each kind: drawn scaled, many times, anywhere.
 * @param {XcScene} sc @param {SideState} S @returns {Record<BlobKind, HTMLCanvasElement[]>}
 */
export function makeBlobs(sc, S) {
  const th = sc.theme, base = th.rough;
  /** @type {[BlobKind, string][]} */
  const tints = [
    ['dry', mix(base, '#cfc77c', 0.42)],
    ['lush', mix(shade(base, -0.2), '#2f5a2a', 0.2)],
    ['bare', mix(base, th.dirt, 0.6)],
    ['damp', mix(shade(base, -0.32), '#34443a', 0.3)],
    ['clover', mix(shade(base, -0.1), '#3d6b34', 0.35)],
  ];
  /** @param {BlobKind} k @param {string} col @param {number} v */
  const blob = (k, col, v) => {
    const [c, x] = canvas(200, 80), R = new RNG(sc.seed + 40 + v * 7 + k.length * 13);
    scatter(x, R, rgba(col, S.real ? 0.22 : 0.3), [16, 0.62, 80, 26], [18, 40, 7, 14]);
    if (k === 'clover') {
      x.fillStyle = 'rgba(245,245,230,0.5)';
      for (let i = 0; i < 26; i++) {
        const a = R.range(0, TAU), d = Math.sqrt(R.next()) * 0.6;
        x.fillRect(100 + Math.cos(a) * d * 80, 40 + Math.sin(a) * d * 26, 1.5, 1.2);
      }
    }
    const b = blurCopy(S, c, S.real ? 4 : 2.5), bx = b.getContext('2d');
    // faded out to an oval: circles reaching the canvas edge left each patch a hard-edged box
    if (bx) {
      const W = b.width, H = b.height;
      bx.save(); bx.globalCompositeOperation = 'destination-in'; bx.translate(W / 2, H / 2); bx.scale(1, H / W);
      const g = bx.createRadialGradient(0, 0, 0, 0, 0, W / 2);
      g.addColorStop(0, '#000'); g.addColorStop(0.6, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      bx.fillStyle = g; bx.fillRect(-W / 2, -W / 2, W, W); bx.restore();
    }
    return b;
  };
  const out = /** @type {Record<BlobKind, HTMLCanvasElement[]>} */ ({});
  for (const [k, col] of tints) out[k] = [0, 1].map((v) => blob(k, col, v));
  return out;
}
/**
 * The shadow of a crown on the ground: soft, broken up by the gaps between the leaves.
 * @param {XcScene} sc @param {SideState} S @param {number} v
 */
export function makeShadow(sc, S, v) {
  const [c, x] = canvas(220, 110);
  scatter(x, new RNG(sc.seed + 80 + v), 'rgba(14,22,10,0.16)', [70, 0.8, 92, 42], [8, 22, 5, 12, 1]);
  return blurCopy(S, c, 3);
}
/**
 * A scatter of fallen leaves, about 3 m by 1 m of ground, at the scene's scale. @param {XcScene} sc @param {number} v
 */
export function makeLitter(sc, v) {
  const ppm = sc.basePpm, dpm = ppm * 0.42, w = 3 * ppm, h = 1.2 * dpm;
  const [c, x] = sc.canvas(w, h), R = new RNG(sc.seed + 60 + v * 11);
  for (let i = 0; i < 46; i++) {
    const a = R.range(0, TAU), d = Math.min(1, Math.abs(R.normal(0, 0.42)));
    const px = w / 2 + Math.cos(a) * d * w * 0.48, py = h / 2 + Math.sin(a) * d * h * 0.45;
    const L = ppm * R.range(0.045, 0.08);
    x.globalAlpha = R.range(0.55, 0.95);
    x.fillStyle = shade(LEAF[Math.floor(R.next() * LEAF.length)], R.range(-0.25, 0.05));
    x.beginPath(); x.ellipse(px, py, L, L * 0.45, R.range(-0.6, 0.6), 0, TAU); x.fill();
  }
  x.globalAlpha = 1;
  return c;
}
