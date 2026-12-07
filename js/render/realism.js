// The realistic graphics style: the same scene, plus what makes a picture read as a photograph:
// softer, hazier distance, light and shadow on every tree and cloud, texture in the ground, and a
// filmic grade. Everything here works on canvases the scene has already drawn, so the styles
// share one renderer.

import { RNG, mix, shade, rgba, clamp } from '../util.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
const TAU = Math.PI * 2;
/** @param {HTMLCanvasElement} c */
const ctx2d = (c) => /** @type {Ctx} */ (c.getContext('2d'));

// the whole frame: a little less saturated and a little more contrast, like a camera
export const GRADE = 'saturate(0.8) contrast(1.12) brightness(1.03)';

// Light a finished sprite as a solid object: lit on the sun side and on top, shaded
// underneath and away from the sun, with fine speckle so flat fills turn into foliage.
/** @param {HTMLCanvasElement} c @param {number} sunDir @param {number} [seed] @param {{ speckle?: number }} [o] */
export function lightSprite(c, sunDir, seed = 1, { speckle = 0.5 } = {}) {
  const x = ctx2d(c), w = c.width, h = c.height;
  x.save();
  x.globalCompositeOperation = 'source-atop';
  const g = x.createLinearGradient(w * (0.5 - sunDir * 0.45), h * 0.05, w * (0.5 + sunDir * 0.45), h * 0.95);
  g.addColorStop(0, 'rgba(255,246,214,0.28)'); g.addColorStop(0.45, 'rgba(255,246,214,0)');
  g.addColorStop(0.6, 'rgba(8,14,6,0)'); g.addColorStop(1, 'rgba(8,14,6,0.45)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const R = new RNG(seed), n = speckle > 0 ? Math.round((w * h) / 18 * speckle) : 0;
  for (let i = 0; i < n; i++) {
    const px = R.next() * w, py = R.next() * h, r = 0.6 + R.next() * Math.max(1, w / 90);
    x.fillStyle = R.next() < 0.55 ? 'rgba(10,18,8,0.22)' : 'rgba(255,250,220,0.16)';
    x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill();
  }
  x.restore();
  return c;
}

/** Clouds: bright tops, grey flat bases. @param {HTMLCanvasElement} c */
export function lightClouds(c) {
  const x = ctx2d(c), g = x.createLinearGradient(0, 0, 0, c.height);
  x.save(); x.globalCompositeOperation = 'source-atop';
  g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1,
    'rgba(70,78,92,0.35)');
  x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  x.restore();
  return c;
}

// Distance: soften a far layer (depth of field and air between you and it).
/** @param {HTMLCanvasElement} c @param {number} px @param {string | null} [haze] @param {number} [amt] */
export function soften(c, px, haze = null, amt = 0) {
  const o = document.createElement('canvas'); o.width = c.width; o.height = c.height;
  const x = ctx2d(o);
  x.filter = `blur(${px}px)`; x.drawImage(c, 0, 0); x.filter = 'none';
  if (haze && amt) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = rgba(haze, amt); x.fillRect(0, 0,
    o.width, o.height); }
  return o;
}

/** A tile of ground texture: blades for grass, clods for mud, grit for dirt.
 * @param {string} kind @param {string} base @param {number} [seed] */
export function groundTile(kind, base, seed = 7) {
  const S = 192, c = document.createElement('canvas'); c.width = c.height = S;
  const x = ctx2d(c), R = new RNG(seed);
  if (kind === 'grass') {
    x.lineCap = 'round';
    for (let i = 0; i < 1400; i++) {
      const px = R.next() * S, py = R.next() * S, len = 2 + R.next() * 5, lean = (R.next() - 0.5) * 2.5;
      x.strokeStyle = R.next() < 0.5 ? rgba(shade(base, -0.35), 0.35) : rgba(mix(base, '#f4f0c8', 0.35), 0.3);
      x.lineWidth = 0.7 + R.next() * 0.6;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + lean, py - len);
      if (px < 6 || py < 8) { x.moveTo(px + S, py); x.lineTo(px + S + lean, py - len); x.moveTo(px, py + S);
        x.lineTo(px + lean, py + S - len); }
      x.stroke();
    }
    return c;
  }
  const mud = kind === 'mud', [n, r0, r1, dark, light, flat] = mud ? [260, 1.5, 5, 0.3, 0.18, 0.55] : [700, 0.5, 1.6,
    0.35, 0.3, 0.8];
  for (let i = 0; i < n; i++) {
    const px = R.next() * S, py = R.next() * S, r = r0 + R.next() * r1;
    x.fillStyle = R.next() < 0.5 ? rgba(shade(base, -0.4), dark) : rgba(mix(base, '#fff6dc', 0.4), light);
    for (const [dx, dy] of [[0, 0], [S, 0], [0, S], [-S, 0], [0, -S]]) {
      x.beginPath(); x.ellipse(px + dx, py + dy, r, r * flat, 0, 0, TAU); x.fill();
    }
  }
  x.fillStyle = 'rgba(200,210,220,0.18)'; // puddle glints on the mud
  for (let i = 0; i < (mud ? 14 : 0); i++) {
    x.beginPath(); x.ellipse(R.next() * S, R.next() * S, 4 + R.next() * 9, 1.2 + R.next() * 2, 0, 0, TAU); x.fill();
  }
  return c;
}

/** filmic finishing: warm light from the sun's side, cool shadow on the other
 * @param {Ctx} ctx @param {number} W @param {number} H @param {number} sunX @param {boolean} [warm] */
export function lightLeak(ctx, W, H, sunX, warm = true) {
  const g = ctx.createLinearGradient(sunX < W / 2 ? 0 : W, 0, sunX < W / 2 ? W : 0, H);
  g.addColorStop(0, warm ? 'rgba(255,214,150,0.10)' : 'rgba(220,230,255,0.06)');
  g.addColorStop(1, 'rgba(30,50,80,0.06)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

/** @typedef {{ x: Ctx, R: RNG, hPx: number, wPx: number, sunDir: number, lit: (t: number) => string, bark: string }}
 * TreeKit */

// A tree for the realistic style: a branching trunk and a crown of hundreds of small leaf
// clusters, each lit by where it sits on the crown (sun side and top bright, the far side and
// underneath dark). Broadleaf, eucalyptus and conifers; others return null.
/** @param {string} kind @param {RNG} R @param {number} hPx @param {number} sunDir @param {string[]} autumn */
export function realTree(kind, R, hPx, sunDir, autumn) {
  if (kind !== 'autumn' && kind !== 'eucalyptus' && kind !== 'conifer') return null;
  /** @type {Record<typeof kind, [number, string, () => string[]]>} width, bark and palette */
  const looks = {
    conifer: [0.5, '#3e3026', () => ['#22382a', '#2c4632', '#36553c', '#4c6e4a']],
    eucalyptus: [0.9, '#d8cfbd', () => ['#5f6e50', '#7d8b6a', '#93a07e', '#b5bea0']],
    autumn: [1.05, '#4a3a2c', () => {
      const a = autumn[Math.floor(R.next() * autumn.length)], b = autumn[Math.floor(R.next() * autumn.length)];
      return [shade(a, -0.45), shade(a, -0.15), a, mix(b, '#fff1c8', 0.25)];
    }],
  };
  const [wk, bark, palette] = looks[kind], wPx = Math.round(hPx * wk), pal = palette();
  const c = document.createElement('canvas'); c.width = wPx; c.height = hPx;
  /** @type {TreeKit} */
  const T = { x: ctx2d(c), R, hPx, wPx, sunDir, bark, lit: (t) => pal[Math.min(3, Math.max(0, Math.floor(t * 4)))] };
  if (kind === 'conifer') coniferCrown(T); else leafCrown(T, kind === 'eucalyptus');
  return c;
}

/** a straight stem; the crown is tiers of needle sprays @param {TreeKit} T */
function coniferCrown({ x, R, hPx, wPx, sunDir, lit, bark }) {
  const cx = wPx / 2, top = hPx - hPx * 0.98;
  x.fillStyle = bark; x.fillRect(cx - hPx * 0.012, hPx - hPx * 0.3, hPx * 0.024, hPx * 0.3);
  for (let i = 0; i < 900; i++) {
    const t = R.next(), y = top + t * hPx * 0.85, half = wPx * 0.47 * Math.pow(t,
      0.9) * (0.75 + 0.25 * Math.sin(t * 40));
    const u = R.range(-1, 1), px = cx + u * half, py = y + R.range(-1, 1) * hPx * 0.015;
    x.strokeStyle = lit(clamp(0.45 + u * sunDir * 0.35 - t * 0.25 + (R.next() - 0.5) * 0.35, 0, 0.999));
    x.lineWidth = Math.max(1, hPx * 0.006);
    const a = (u < 0 ? Math.PI : 0) + R.range(-0.5, 0.5) + 0.25, L = hPx * R.range(0.015, 0.04);
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * L, py + Math.sin(a) * L * 0.5 + L * 0.3); x.stroke();
  }
}

/** trunk and limbs, then leaf clusters round the branch tips, back (dark) to front (lit)
 * @param {TreeKit} T @param {boolean} euc */
function leafCrown({ x, R, hPx, wPx, sunDir, lit, bark }, euc) {
  /** @type {[number, number][]} */
  const tips = [];
  /** @param {number} bx @param {number} by @param {number} len @param {number} ang @param {[number, number]} wd */
  const limb = (bx, by, len, ang, [w, d]) => {
    const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len, g = x.createLinearGradient(bx - w, by, bx + w,
      by);
    g.addColorStop(0, shade(bark, sunDir < 0 ? 0.18 : -0.3)); g.addColorStop(1, shade(bark, sunDir < 0 ? -0.3 : 0.18));
    x.strokeStyle = g; x.lineWidth = w; x.lineCap = 'round';
    x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo((bx + ex) / 2 + R.range(-1, 1) * len * 0.15, (by + ey) / 2, ex,
      ey); x.stroke();
    if (d <= 0) { tips.push([ex, ey]); return; }
    for (let i = 0; i < (d > 2 ? 2 : 3); i++) limb(ex, ey, len * R.range(0.55, 0.75), ang + R.range(-0.75, 0.75),
      [w * 0.6, d - 1]);
    if (d < 3) tips.push([ex, ey]);
  };
  limb(wPx / 2, hPx, hPx * (euc ? 0.42 : 0.34), -Math.PI / 2 + R.range(-0.06, 0.06), [hPx * (euc ? 0.03 : 0.045), 4]);
  const mx = tips.reduce((a, t) => a + t[0], 0) / tips.length, my = tips.reduce((a, t) => a + t[1], 0) / tips.length;
  const crownR = hPx * (euc ? 0.2 : 0.28), lx = sunDir * 0.6, ly = -0.8; // light direction (up is negative)
  /** @type {[number, number][]} */
  const clusters = [];
  for (const [tx, ty] of tips) {
    for (let k = 0; k < (euc ? 3 : 4); k++) clusters.push([tx + R.range(-1, 1) * crownR * 0.28, ty + R.range(-1,
      0.6) * crownR * 0.22]);
  }
  for (let k = 0; k < 18; k++) {
    const a = R.range(0, TAU), d = Math.sqrt(R.next()) * crownR * 0.8;
    clusters.push([mx + Math.cos(a) * d, my + Math.sin(a) * d * 0.75]);
  }
  // keep every cluster inside the sprite: a crown spilling over the canvas edge was cut off in a straight line
  const mg = crownR * 0.3;
  for (const q of clusters) { q[0] = clamp(q[0], mg, wPx - mg); q[1] = clamp(q[1], mg, hPx - mg); }
  /** @param {[number, number]} p */
  const score = (p) => ((p[0] - mx) * lx + (p[1] - my) * ly) / crownR;
  clusters.sort((a, b) => score(a) - score(b));
  const leaf = Math.max(1.2, hPx * (euc ? 0.009 : 0.011));
  for (const q of clusters) {
    const s0 = score(q), r = crownR * R.range(0.16, 0.26) * (euc ? 0.8 : 1);
    for (let i = 0; i < 34; i++) {
      const a = R.range(0, TAU), d = Math.sqrt(R.next()) * r, px = q[0] + Math.cos(a) * d,
        py = q[1] + Math.sin(a) * d * 0.8;
      // light: position on the crown, then on the cluster, plus a little noise
      const t = 0.38 + s0 * 0.3 + ((Math.cos(a) * lx + Math.sin(a) * ly) * d / r) * 0.28 + (R.next() - 0.5) * 0.3;
      x.fillStyle = lit(clamp(t, 0, 0.999));
      x.beginPath(); x.ellipse(px, py, leaf * R.range(0.8, 1.5), leaf * R.range(0.6, 1), R.range(0, Math.PI), 0, TAU);
        x.fill();
    }
  }
}
