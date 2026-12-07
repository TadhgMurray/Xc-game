// The camera behind, cross country: what makes it look like a TV camera following the
// runners round a real course. chase.js draws the course as strips, far to near, and calls
// in here for each one:
//  - the ground: mown stripes and patches of paler, darker and bare grass across the
//    field, and near the camera a real texture (blades, clover, leaf litter, trampled grass,
//    packed earth, churned mud) mapped onto the ground in perspective, so it streams past
//    and gets finer with distance; the racing line worn paler, then to earth on bends and
//    climbs; ruts, shine, footprints and puddles when it is wet; fallen leaves under trees
//  - the sky: a gradient and a deck of clouds in perspective, small and flat at the horizon
//  - the horizon: layered tree lines that get paler and bluer with distance
//  - whole trees, with crowns that start low, and their shadows
//  - race day: team tents, parked buses or cars, crowds several deep on the hills and at
//    the finish, crowd barriers and an inflatable arch over the finish line
// All detail is seeded from its place on the course (no flicker), and anything that is the
// same every frame (textures, sky, tree lines, trees) is drawn once into canvases.

import { clamp, mix, shade, rgba, RNG, hashStr } from '../util.js';
import { kitFor, drawSpectatorFront } from './runner.js';
import { posterize } from './pixel.js';
import { pxChaseStrip, bandFill } from './pixelGround.js';
import { cached, lookKey } from './bakeCache.js';

const TAU = Math.PI * 2;
const AUTUMN = ['#c8641e', '#d98b2b', '#b8452a', '#e2b13c', '#8a8f3a', '#a8662a', '#c97a2c'];
const H1 = (i, salt) => {
  let x = (Math.imul(i | 0, 374761393) + Math.imul(salt, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};
// smooth 1D value noise, 0..1
const noise1 = (x, salt) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return H1(i, salt) * (1 - u) + H1(i + 1, salt) * u; };

// texture tiles: TP metres square at TPPM pixels per metre
const TP = 2, TPPM = 112, TS = TP * TPPM;
const TEX_NEAR = 20; // metres ahead the ground texture reaches (fading over the last 40%)
// the nearest ground marks are placed from (the camera sees the ground from about 4 m out)
export const NEAR_BASIS = 2;
// A shape r metres across can be laid on the ground with basis() (a straight-line map from
// one point) only while it is small against its distance; close up, the map throws its far
// side up the screen (patches drawn as wedges across the sky, for a frame at a time), so
// blob() projects each point of a near one instead.
export const flatOK = (B, r) => r <= B.d * 0.4;

// A seamless tile: `mark(x, y)` is called at each wrapped copy of a point near the edges.
function tile(fn) {
  const c = document.createElement('canvas'); c.width = c.height = TS;
  const x = c.getContext('2d');
  const wrap = (px, py, r, draw) => {
    for (const dx of [-TS, 0, TS]) for (const dy of [-TS, 0, TS]) {
      const qx = px + dx, qy = py + dy;
      if (qx < -r || qx > TS + r || qy < -r || qy > TS + r) continue;
      draw(qx, qy);
    }
  };
  fn(x, wrap);
  return c;
}

// Ground detail tiles, drawn over a flat base of about the same colour (so they can fade out
// with distance without changing the colour of the ground). In texture space +y is towards
// the camera, so a blade drawn upwards stands up on screen.
function makeTiles(th, real, seed) {
  const R = new RNG(seed);
  const blades = (x, wrap, base, n, len, alpha, w) => {
    x.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const px = R.next() * TS, py = R.next() * TS, L = (len[0] + R.next() * (len[1] - len[0])) * TPPM, lean = (R.next() - 0.5) * L * 0.6;
      const t = R.next();
      x.strokeStyle = t < 0.45 ? rgba(shade(base, -0.38), alpha) : t < 0.9 ? rgba(mix(base, '#f2eebf', 0.32), alpha * 0.9) : rgba(mix(base, '#d8c070', 0.55), alpha);
      x.lineWidth = w * (0.7 + R.next() * 0.6);
      wrap(px, py, L, (qx, qy) => { x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + lean, qy - L); x.stroke(); });
    }
  };
  const dots = (x, wrap, cols, n, r0, r1, flat = 0.7) => {
    for (let i = 0; i < n; i++) {
      const px = R.next() * TS, py = R.next() * TS, r = (r0 + R.next() * (r1 - r0)) * TPPM, a = R.next() * Math.PI;
      x.fillStyle = cols[Math.floor(R.next() * cols.length)];
      wrap(px, py, r, (qx, qy) => { x.beginPath(); x.ellipse(qx, qy, r, r * flat, a, 0, TAU); x.fill(); });
    }
  };
  const clover = (x, wrap, base, n) => {
    for (let i = 0; i < n; i++) {
      const px = R.next() * TS, py = R.next() * TS, k = 3 + Math.floor(R.next() * 6), col = rgba(mix(base, '#2e6b3a', 0.35), real ? 0.55 : 0.7), hi = rgba(mix(base, '#b9d38a', 0.3), 0.5);
      wrap(px, py, 14, (qx, qy) => {
        for (let j = 0; j < k; j++) {
          const ox = (H1(i * 9 + j, 5) - 0.5) * 18, oy = (H1(i * 9 + j, 6) - 0.5) * 10;
          x.fillStyle = col; x.beginPath(); x.arc(qx + ox, qy + oy, 2.4, 0, TAU); x.fill();
          x.fillStyle = hi; x.beginPath(); x.arc(qx + ox - 0.6, qy + oy - 0.8, 1, 0, TAU); x.fill();
        }
      });
    }
  };
  const leaves = (x, wrap, n, cols, size) => {
    for (let i = 0; i < n; i++) {
      const px = R.next() * TS, py = R.next() * TS, r = size * (0.7 + R.next() * 0.6) * TPPM, a = R.next() * Math.PI, col = cols[Math.floor(R.next() * cols.length)];
      wrap(px, py, r, (qx, qy) => {
        x.fillStyle = col; x.beginPath(); x.ellipse(qx, qy, r, r * 0.55, a, 0, TAU); x.fill();
        if (real) { x.strokeStyle = 'rgba(40,25,10,0.25)'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(qx - Math.cos(a) * r, qy - Math.sin(a) * r); x.lineTo(qx + Math.cos(a) * r, qy + Math.sin(a) * r); x.stroke(); }
      });
    }
  };
  // soft patches a few centimetres to a few decimetres across
  const mottle = (x, wrap, cols, n, r0, r1) => {
    for (let i = 0; i < n; i++) {
      const px = R.next() * TS, py = R.next() * TS, r = (r0 + R.next() * (r1 - r0)) * TPPM, col = cols[Math.floor(R.next() * cols.length)], a = R.next() * Math.PI;
      wrap(px, py, r * 1.3, (qx, qy) => {
        if (real) { const g = x.createRadialGradient(qx, qy, r * 0.2, qx, qy, r); g.addColorStop(0, col); g.addColorStop(1, rgba('#000000', 0)); x.fillStyle = g; }
        else x.fillStyle = col;
        x.beginPath(); x.ellipse(qx, qy, r * 1.3, r * 0.8, a, 0, TAU); x.fill();
      });
    }
  };
  const T = {};
  // the field: patches of paler and darker grass, clover, bare spots, blades
  T.verge = tile((x, wrap) => {
    const b = th.rough;
    mottle(x, wrap, [rgba(mix(b, '#d4cf78', 0.4), real ? 0.4 : 0.32), rgba(shade(b, -0.22), real ? 0.4 : 0.3), rgba(mix(b, '#3d6b34', 0.3), 0.35)], real ? 34 : 20, 0.08, 0.26);
    dots(x, wrap, [rgba(mix(b, th.dirt, 0.6), real ? 0.45 : 0.5)], real ? 16 : 8, 0.02, 0.06, 0.6);
    clover(x, wrap, b, real ? 14 : 9);
    if (real) blades(x, wrap, b, 1100, [0.035, 0.11], 0.45, 1.3);
    else blades(x, wrap, b, 300, [0.05, 0.12], 0.75, 2.2);
  });
  // the woods floor: leaf litter (or needles) on dark earth and moss
  const litter = th.trees === 'conifer' ? ['#6b4a2c', '#7d5a36', '#4f3a26', '#8a6a3e'] : th.trees === 'autumn' || th.leaves ? [...AUTUMN, '#7a5230', '#5e4026'] : ['#6b4a2c', '#8a6238', '#5a3f28', '#9a7444'];
  T.litter = tile((x, wrap) => {
    const b = mix(th.rough, '#2c3a22', 0.45);
    dots(x, wrap, [rgba(shade(th.dirt, -0.25), 0.45), rgba(mix(b, '#5a7a3a', 0.3), 0.35)], 40, 0.04, 0.1, 0.6);
    if (th.trees === 'conifer') {
      x.lineCap = 'round';
      for (let i = 0; i < 900; i++) { const px = R.next() * TS, py = R.next() * TS, a = R.next() * Math.PI, L = 4 + R.next() * 6; x.strokeStyle = rgba(litter[i % litter.length], 0.8); x.lineWidth = 1.1; wrap(px, py, L, (qx, qy) => { x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.cos(a) * L, qy + Math.sin(a) * L * 0.6); x.stroke(); }); }
    } else leaves(x, wrap, real ? 380 : 160, litter.map((c) => rgba(c, real ? 0.85 : 0.95)), real ? 0.035 : 0.05);
    blades(x, wrap, b, real ? 200 : 60, [0.03, 0.08], 0.4, 1.2);
  });
  // the racing line through grass: blades laid flat along the line, paler, some bare earth
  T.trample = tile((x, wrap) => {
    const b = th.grass;
    mottle(x, wrap, [rgba(mix(b, '#e6dca0', 0.45), 0.42), rgba(mix(b, th.dirt, 0.55), 0.4), rgba(shade(b, -0.2), 0.32)], real ? 36 : 22, 0.06, 0.22);
    dots(x, wrap, [rgba(mix(b, th.dirt, 0.7), 0.45)], real ? 40 : 18, 0.015, 0.05, 0.6);
    x.lineCap = 'round';
    for (let i = 0; i < (real ? 650 : 200); i++) {
      const px = R.next() * TS, py = R.next() * TS, L = (0.03 + R.next() * 0.07) * TPPM, a = R.next() * Math.PI, t = R.next();
      x.strokeStyle = t < 0.4 ? rgba(shade(b, -0.3), 0.5) : rgba(mix(b, '#ece6b4', 0.45), 0.5);
      x.lineWidth = real ? 1.2 : 1.8;
      wrap(px, py, L, (qx, qy) => { x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.cos(a) * L, qy + Math.sin(a) * L * 0.5); x.stroke(); });
    }
    blades(x, wrap, b, real ? 260 : 80, [0.02, 0.05], 0.4, 1.1);
  });
  // a packed earth trail: grit and small stones
  T.dirt = tile((x, wrap) => {
    const b = th.dirt;
    dots(x, wrap, [rgba(shade(b, -0.3), 0.4), rgba(mix(b, '#fff4dc', 0.35), 0.35)], real ? 900 : 300, 0.004, 0.014, 0.8);
    for (let i = 0; i < (real ? 40 : 18); i++) {
      const px = R.next() * TS, py = R.next() * TS, r = (0.012 + R.next() * 0.025) * TPPM;
      wrap(px, py, r + 2, (qx, qy) => {
        x.fillStyle = rgba(shade(b, -0.45), 0.4); x.beginPath(); x.ellipse(qx + 0.8, qy + 1.2, r, r * 0.65, 0, 0, TAU); x.fill();
        x.fillStyle = mix(b, '#e8e0cc', 0.45); x.beginPath(); x.ellipse(qx, qy, r, r * 0.65, 0, 0, TAU); x.fill();
      });
    }
    if (th.leaves) leaves(x, wrap, real ? 30 : 14, litter.map((c) => rgba(c, 0.75)), 0.03);
  });
  // churned mud: dark clods, wet shine, prints pressed in
  T.mud = tile((x, wrap) => {
    const b = mix(th.dirt, '#3e2b1d', 0.5);
    dots(x, wrap, [rgba(shade(b, -0.4), 0.45), rgba(mix(b, '#a08868', 0.3), 0.3)], real ? 260 : 110, 0.015, 0.06, 0.55);
    for (let i = 0; i < 22; i++) {
      const px = R.next() * TS, py = R.next() * TS, a = (R.next() - 0.5) * 0.6;
      wrap(px, py, 20, (qx, qy) => {
        x.fillStyle = rgba(shade(b, -0.5), 0.45); x.beginPath(); x.ellipse(qx, qy, 6, 13, a, 0, TAU); x.fill();
        x.strokeStyle = rgba(mix(b, '#c8b090', 0.35), 0.35); x.lineWidth = 1.2; x.beginPath(); x.ellipse(qx - 0.5, qy - 1, 6.5, 13.5, a, Math.PI * 0.9, Math.PI * 1.9); x.stroke();
      });
    }
    // shine: the sky caught in wet smears
    for (let i = 0; i < (real ? 30 : 16); i++) {
      const px = R.next() * TS, py = R.next() * TS, w = 6 + R.next() * 18;
      wrap(px, py, w, (qx, qy) => { x.fillStyle = rgba(mix(th.sky[1], '#ffffff', 0.3), real ? 0.28 : 0.35); x.beginPath(); x.ellipse(qx, qy, w, 1.6 + R.next() * 1.5, (R.next() - 0.5) * 0.3, 0, TAU); x.fill(); });
    }
  });
  T.grit = tile((x, wrap) => {
    dots(x, wrap, ['rgba(40,40,40,0.25)', 'rgba(255,255,255,0.25)'], real ? 1400 : 400, 0.004, 0.012, 0.9);
  });
  return T;
}

// split a sprite into horizontal bands, each with the x extent of what is drawn in it
function bands(c, n = 12) {
  const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, b = [];
  for (let i = 0; i < n; i++) {
    const y0 = Math.floor((i * h) / n), y1 = Math.floor(((i + 1) * h) / n);
    let lo = w, hi = -1;
    for (let y = y0; y < y1; y++) {
      const row = y * w;
      for (let x = 0; x < lo; x++) if (d[(row + x) * 4 + 3] > 6) { lo = x; break; }
      for (let x = w - 1; x > hi; x--) if (d[(row + x) * 4 + 3] > 6) { hi = x; break; }
    }
    if (hi >= lo) b.push([y0, y1, Math.max(0, lo - 1), Math.min(w, hi + 2)]);
  }
  return { c, b };
}

// Where the race-day things stand: rows of team tents along the run-in and by the start, and
// buses (USA) or cars parked further out. g is the course loop sampled every metre: X, Y, the
// unit tangent TX, TY, the half width hw, the loop length lap and the loop positions of the
// finish and start. Nothing is placed within its margin of any part of the course, so a row
// along one leg never lands on a neighbouring leg. Deterministic for a given seed.
export function raceDayLayout(g) {
  const { X, Y, TX, TY, hw, lap } = g;
  const cell = 25, grid = new Map(), key = (a, b) => a * 100003 + b;
  for (let p = 0; p < lap; p += 4) { const k = key(Math.floor(X[p] / cell), Math.floor(Y[p] / cell)); (grid.get(k) || grid.set(k, []).get(k)).push(p); }
  const clear = (x, y, m) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const l = grid.get(key(cx + i, cy + j)); if (l) for (const p of l) if (Math.hypot(X[p] - x, Y[p] - y) < hw[p] + m) return false; }
    return true;
  };
  const wrap = (p) => ((Math.round(p) % lap) + lap) % lap;
  const teams = g.teams || [];
  const R = new RNG((g.seed | 0) + 91);
  const things = [];
  const row = (p0, p1, kind, dist, gap) => {
    for (const side of [1, -1]) {
      let placed = 0;
      for (let p = p0; p < p1; p += gap * R.range(1, 1.6)) {
        const q = wrap(p), d = hw[q] + dist + R.range(-1.5, 1.5);
        const x = X[q] + TY[q] * side * d, y = Y[q] - TX[q] * side * d;
        if (!clear(x, y, dist * 0.6)) continue;
        const team = teams.length ? teams[Math.floor(R.next() * teams.length)] : null;
        things.push({ p: q, x, y, tx: TX[q], ty: TY[q], side, kind, team, seed: R.int(0, 1e6), margin: dist * 0.6 });
        placed++;
      }
      if (placed > 3) break; // one side is enough where there's room
    }
  };
  row(g.finish - 330, g.finish - 60, 'tent', 13, 4.2);
  row(g.start - 60, g.start + 90, 'tent', 16, 4.2);
  row(g.start - 160, g.start + 40, g.usa ? 'bus' : 'car', 46, g.usa ? 4.2 : 3.2);
  return things;
}

export class ChaseScenery {
  constructor(cv) {
    const sc = cv.sc;
    this.cv = cv; this.sc = sc; this.th = sc.theme; this.real = sc.gfx === 'real';
    this.seed = hashStr(sc.course.id || sc.course.name || 'x');
    this.stripeAng = H1(this.seed, 1) * Math.PI;
    this.stripeW = 4 + H1(this.seed, 2) * 2.5;
    this.stripeK = 0.05 + H1(this.seed, 3) * 0.035;
    // what's baked once for a course and style, and kept for the next race there (bakeCache.js)
    this.bk = `${lookKey(sc.course)}|${sc.style}|${sc.gfx}|${sc.dpr}`;
    const ctx = sc.ctx, T = cached(`tiles|${this.bk}`, () => makeTiles(this.th, this.real, this.seed));
    this.pat = {};
    for (const k in T) this.pat[k] = ctx.createPattern(T[k], 'repeat');
  }

  // ------------------------------------------------------------ helpers
  // append a world polygon to the current path, clipped at the near plane
  path(ctx, pts) {
    const cv = this.cv, NEAR = 0.35, cps = pts.map((p) => cv.cs3(p[0], p[1], p[2])), out = [];
    for (let i = 0; i < cps.length; i++) {
      const a = cps[i], b = cps[(i + 1) % cps.length], ain = a[2] >= NEAR, bin = b[2] >= NEAR;
      if (ain) out.push(a);
      if (ain !== bin) { const t = (NEAR - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]); }
    }
    if (out.length < 3) return false;
    for (let i = 0; i < out.length; i++) { const [x, y] = cv.scr(out[i]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.closePath();
    return true;
  }
  // screen point and screen vectors for one metre across (u) and one metre along (v) the course.
  // None for ground nearer the camera than `near` m (by default NEAR_BASIS: below the bottom
  // of the picture, where the straight-line map is so steep that marks placed with it landed
  // all over the screen, a dark green sheet that came and went every few metres).
  basis(s, off, near = NEAR_BASIS) {
    const cv = this.cv, A = cv.at(s), B = cv.at(s + 1), z0 = cv.z(s), z1 = cv.z(s + 1);
    const [x0, y0] = cv.side(A, off), [x1, y1] = cv.side(A, off + 1), [x2, y2] = cv.side(B, off);
    const p = cv.proj(x0, y0, z0); if (!p || p.d < near) return null;
    const pu = cv.proj(x1, y1, z0), pv = cv.proj(x2, y2, z1); if (!pu || !pv) return null;
    return { x: p.x, y: p.y, ux: pu.x - p.x, uy: pu.y - p.y, vx: pv.x - p.x, vy: pv.y - p.y, d: p.d, k: p.k, s, off };
  }
  // a blob on the ground: centre (u, v) metres from the basis, radius r, wobbly outline
  blob(ctx, B, u, v, r, salt, n = 9) {
    const cv = this.cv, exact = !flatOK(B, r + Math.hypot(u, v)), pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, rr = r * (0.72 + 0.5 * H1(salt * 13 + i, 17));
      const du = u + Math.cos(a) * rr, dv = v + Math.sin(a) * rr * 0.8;
      if (exact) {
        const [x, y] = cv.side(cv.at(B.s + dv), B.off + du), p = cv.proj(x, y, cv.z(B.s + dv));
        if (!p) return; // reaching behind the camera: off the bottom of the picture anyway
        pts.push(p.x, p.y);
      } else pts.push(B.x + B.ux * du + B.vx * dv, B.y + B.uy * du + B.vy * dv);
    }
    for (let i = 0; i < pts.length; i += 2) i ? ctx.lineTo(pts[i], pts[i + 1]) : ctx.moveTo(pts[i], pts[i + 1]);
    ctx.closePath();
  }
  // Fill the ground quad between two course samples and two offsets with a texture, mapped
  // in perspective: two triangles, each with the exact affine map from texture to screen.
  texQuad(ctx, pat, a, b, o0, o1, edge, alpha) {
    const cv = this.cv;
    const W = [edge(a, o0, 0.02), edge(a, o1, 0.02), edge(b, o1, 0.02), edge(b, o0, 0.02)];
    const P = W.map((w) => cv.proj(w[0], w[1], w[2]));
    if (P.some((p) => !p)) return;
    const base = Math.floor(a.s / TP) * TP, ou = Math.floor(o0 / TP) * TP;
    const tA = -(a.s - base) * TPPM, tB = -(b.s - base) * TPPM, u0 = (o0 - ou) * TPPM, u1 = (o1 - ou) * TPPM;
    const T = [[u0, tA], [u1, tA], [u1, tB], [u0, tB]];
    ctx.globalAlpha = alpha; ctx.fillStyle = pat;
    for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) {
      const t0 = T[i], t1 = T[j], t2 = T[k], p0 = P[i], p1 = P[j], p2 = P[k];
      const ux = t1[0] - t0[0], uy = t1[1] - t0[1], vx = t2[0] - t0[0], vy = t2[1] - t0[1], det = ux * vy - uy * vx;
      if (Math.abs(det) < 1e-6) continue;
      const px1 = p1.x - p0.x, py1 = p1.y - p0.y, px2 = p2.x - p0.x, py2 = p2.y - p0.y;
      const A = (px1 * vy - px2 * uy) / det, C = (px2 * ux - px1 * vx) / det, Bm = (py1 * vy - py2 * uy) / det, D = (py2 * ux - py1 * vx) / det;
      if (!isFinite(A + C + Bm + D)) continue;
      // grow the triangle a hair about its centre so neighbours overlap instead of leaving seams
      const cxT = (t0[0] + t1[0] + t2[0]) / 3, cyT = (t0[1] + t1[1] + t2[1]) / 3;
      const sz = Math.max(4, Math.min(Math.hypot(px1, py1), Math.hypot(px2, py2), Math.hypot(p2.x - p1.x, p2.y - p1.y)));
      const g = 1 + 1.2 / sz;
      ctx.save();
      ctx.transform(A, Bm, C, D, p0.x - A * t0[0] - C * t0[1], p0.y - Bm * t0[0] - D * t0[1]);
      ctx.beginPath();
      ctx.moveTo(cxT + (t0[0] - cxT) * g, cyT + (t0[1] - cyT) * g);
      ctx.lineTo(cxT + (t1[0] - cxT) * g, cyT + (t1[1] - cyT) * g);
      ctx.lineTo(cxT + (t2[0] - cxT) * g, cyT + (t2[1] - cyT) * g);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ the field beside the course
  // one strip of verge (already filled flat by chase.js): stripes, patches, texture, snow
  verge(ctx, a, b, d, col, fog, edge, o) {
    const cv = this.cv, th = this.th, cs = cv.cs, near = a.s - cs;
    const L = a.hw + o.vw;
    // mown stripes across open grass, at a fixed angle on the map, so they don't follow the
    // course round its bends; they fade into the haze
    if (!o.woods && !o.special && near < 150) {
      const dx = Math.cos(this.stripeAng), dy = Math.sin(this.stripeAng), w = this.stripeW;
      const pa = a.a.x * dx + a.a.y * dy, na = a.a.ty * dx - a.a.tx * dy;
      const pb = b.a.x * dx + b.a.y * dy, nb = b.a.ty * dx - b.a.tx * dy;
      const rng = (p0, n) => { const v1 = p0 - L * n, v2 = p0 + L * n; return [Math.floor(Math.min(v1, v2) / w), Math.floor(Math.max(v1, v2) / w)]; };
      const ra = rng(pa, na), rb = rng(pb, nb);
      const span = (p0, n, k) => {
        if (Math.abs(n) < 1e-3) return Math.floor(p0 / w) === k ? [-L, L] : null;
        let o1 = (k * w - p0) / n, o2 = ((k + 1) * w - p0) / n;
        if (o1 > o2) [o1, o2] = [o2, o1];
        if (o2 < -L || o1 > L) return null;
        return [Math.max(-L, o1), Math.min(L, o2)];
      };
      ctx.beginPath();
      let any = false;
      for (let k = Math.min(ra[0], rb[0]); k <= Math.max(ra[1], rb[1]); k++) {
        if (k & 1) continue;
        let A = span(pa, na, k), Bs = span(pb, nb, k);
        if (!A && !Bs) continue;
        if (!A) A = [Bs[0] < 0 ? -L : L, Bs[0] < 0 ? -L : L];
        if (!Bs) Bs = [A[0] < 0 ? -L : L, A[0] < 0 ? -L : L];
        any = this.path(ctx, [edge(a, A[0]), edge(b, Bs[0]), edge(b, Bs[1]), edge(a, A[1])]) || any;
      }
      if (any) {
        const fadeK = clamp(1 - near / 150, 0, 1);
        ctx.fillStyle = ctx.strokeStyle = fog(shade(col, this.stripeK * (this.real ? 1 : 1.3) * (0.35 + 0.65 * fadeK) * Math.min(1, fadeK * 4)), d);
        ctx.fill();
        ctx.lineWidth = 1 / (ctx.getTransform().a || 1); ctx.stroke(); // no seam where it meets the next strip's piece
      }
    }
    // patches: yellow-green, deep green, damp and thin bare ground, seeded per metre; one
    // path per kind of patch for the strip
    if (near < 55 && !o.special) {
      const step = near < 30 ? 1 : 2, P = [[], [], [], []];
      for (let m = Math.ceil(a.s / step) * step; m < b.s; m += step) {
        for (let j = 0; j < 2; j++) {
          const salt = m * 7 + j;
          if (H1(salt, 301) > 0.75) continue;
          const side = H1(salt, 302) < 0.5 ? -1 : 1, off = side * (a.hw + 0.5 + H1(salt, 303) * Math.min(o.vw, 40));
          const B = this.basis(m, off, 0.35), r = (1.2 + H1(salt, 304) * 2.8) * step;
          if (!B || B.k < 0.5) continue;
          const kind = H1(salt, 305);
          P[kind < 0.35 ? 0 : kind < 0.7 ? 1 : kind < 0.88 ? 2 : 3].push([B, r, salt]);
        }
      }
      const kinds = o.woods ? [shade(col, -0.12), mix(col, th.dirt, 0.35), shade(col, -0.12), mix(col, th.dirt, 0.35)]
        : [mix(col, '#c9c46a', 0.22), shade(mix(col, '#2f5a2a', 0.2), -0.06), shade(mix(col, '#3c4a38', 0.3), -0.1), mix(col, th.dirt, 0.4)];
      P.forEach((list, i) => {
        if (!list.length) return;
        ctx.beginPath(); for (const [B, r, salt] of list) this.blob(ctx, B, 0, 0, r, salt);
        ctx.fillStyle = fog(mix(col, kinds[i], this.real ? 0.5 : 0.6), d); ctx.fill();
        if (this.real && near < 32) { ctx.beginPath(); for (const [B, r, salt] of list) this.blob(ctx, B, 0, 0, r * 0.6, salt + 3); ctx.fillStyle = fog(mix(col, kinds[i], 0.75), d); ctx.fill(); }
      });
    }
    // snow lying on the grass
    const wxs = this.wxs;
    if (wxs && wxs.snow > 0.03) {
      ctx.globalAlpha = clamp(wxs.snow * 0.85, 0, 0.85);
      ctx.beginPath(); this.path(ctx, [edge(a, -L), edge(b, -L), edge(b, L), edge(a, L)]);
      ctx.fillStyle = fog('#eef1f6', d); ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (near < TEX_NEAR && this.lx) this.nearStrip(this.lx, a, b, edge, o);
  }

  // ------------------------------------------------------------ texture near the camera
  // Texture mapped in perspective is the costliest thing here, so it goes into a layer at
  // reduced resolution, put over the ground once all of it is drawn. Each strip first
  // clears the layer where it covers it, so ground beyond a crest stays hidden.
  beginLayer(W, Hv, dpr) {
    const q = this.sc.pixel ? 1 : 0.5, w = Math.ceil(W * dpr * q), h = Math.ceil(Hv * dpr * q); // the pixel style: at the art resolution
    if (!this.layer || this.layer.width !== w || this.layer.height !== h) {
      this.layer = document.createElement('canvas'); this.layer.width = w; this.layer.height = h;
      this.lctx = this.layer.getContext('2d');
      // nearest texels: nearly three times cheaper than filtered in perspective, and the layer is
      // smoothed when it is scaled up onto the screen anyway
      this.lctx.imageSmoothingEnabled = false;
    }
    this.lq = dpr * q; this.lW = W; this.lHv = Hv;
    const x = this.lctx;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h);
    x.setTransform(this.lq, 0, 0, this.lq, 0, 0);
    this.lx = x; this.lTop = Hv;
  }
  endLayer(ctx, edge) {
    if (!this.lx) return;
    if (this.pend) { const P = this.pend; this.pend = null; this.nearDraw(this.lx, P.a, P.b, edge, P.o); }
    const top = Math.max(0, Math.floor(this.lTop) - 2), q = this.lq;
    if (top < this.lHv) ctx.drawImage(this.layer, 0, top * q, this.layer.width, this.layer.height - top * q, 0, top, this.lW, this.lHv - top);
    this.lx = null;
  }
  // one near strip of ground into the layer: the field, the course and what lies on them
  // Strips come far to near; two neighbours are drawn as one (fewer, bigger fills)
  nearStrip(x, a, b, edge, o) {
    const P = this.pend;
    this.pend = null;
    if (P && P.a === b && !P.o.special && !o.special) return this.nearDraw(x, a, P.b, edge, o);
    if (P) this.nearDraw(x, P.a, P.b, edge, P.o);
    this.pend = { a, b, o };
  }
  nearDraw(x, a, b, edge, o) {
    const cv = this.cv, th = this.th, near = a.s - cv.cs, wxs = this.wxs, L = a.hw + o.vw;
    // clear what farther strips put where this one lies
    x.globalCompositeOperation = 'destination-out';
    x.beginPath();
    if (this.path(x, [edge(a, -L, -(o.dA || 0)), edge(b, -L, -(o.dB || 0)), edge(b, L, -(o.dB || 0)), edge(a, L, -(o.dA || 0))])) { x.fillStyle = '#000'; x.fill(); }
    x.globalCompositeOperation = 'source-over';
    if (o.special) return;
    const p = cv.proj(...edge(b, 0)); if (p) this.lTop = Math.min(this.lTop, p.y - 0.4 * p.k);
    const fade = clamp((TEX_NEAR - near) / (TEX_NEAR * 0.4), 0, 1);
    // the field
    const reach = Math.min(o.vw, 6 + near * 1.3);
    if (this.sc.pixel) return this.nearPixel(x, a, b, edge, o, fade, reach);
    for (const side of [-1, 1]) {
      const o0 = side * a.hw, o2 = side * (a.hw + reach);
      this.texQuad(x, o.woods ? this.pat.litter : this.pat.verge, a, b, Math.min(o0, o2), Math.max(o0, o2), edge, fade);
    }
    if (th.leaves && near < 22) this.leafScatter(x, a, b, o.woods ? 9 : 3, a.hw, a.hw + 7, fade);
    // the course
    const terr = a.terr, grassy = terr === 'grass';
    const wet = wxs ? Math.max(0, wxs.wet) + wxs.rain * 0.3 : 0;
    const mud = clamp(a.mud + (grassy ? wet * 0.4 : 0), 0, 1.2), rut = clamp((a.rut ?? a.mud) + (grassy ? wet * 0.4 : 0), 0, 1.2);
    const pat = terr === 'mud' || (mud > 0.6 && terr !== 'paved') ? this.pat.mud : grassy ? this.pat.trample : terr === 'woods' || terr === 'dirt' ? this.pat.dirt : this.pat.grit;
    this.texQuad(x, pat, a, b, -a.hw, a.hw, edge, fade);
    if (grassy && rut > 0.45) this.texQuad(x, this.pat.mud, a, b, -a.hw * 0.4, a.hw * 0.4, edge, fade * clamp((rut - 0.45) * 2, 0, 0.8));
    if (near < 20) this.prints(x, a, b, terr, mud, fade);
    if (th.leaves && near < 22 && terr !== 'paved') this.leafScatter(x, a, b, terr === 'woods' ? 3 : 1, a.hw * 0.55, a.hw, fade);
    this.puddles(x, a, b, wet, (c) => c);
  }

  // the pixel style: flat ground with pixel marks on it (pixelGround.js), mud and puddles
  nearPixel(x, a, b, edge, o, fade, reach) {
    const wxs = this.wxs, terr = a.terr, wet = wxs ? Math.max(0, wxs.wet) + wxs.rain * 0.3 : 0;
    const mud = clamp((a.rut ?? a.mud) + (terr === 'grass' ? wet * 0.4 : 0), 0, 1.2); // the churned line
    if (terr === 'grass' && mud > 0.45) {
      x.beginPath();
      if (this.path(x, [edge(a, -a.hw * 0.4), edge(b, -a.hw * 0.4), edge(b, a.hw * 0.4), edge(a, a.hw * 0.4)])) { x.globalAlpha = fade * clamp((mud - 0.45) * 2, 0, 0.8); x.fillStyle = mix(this.th.dirt, '#3e2b1d', 0.55); x.fill(); x.globalAlpha = 1; }
    }
    pxChaseStrip(this, x, a, b, o, fade, reach);
    this.puddles(x, a, b, wet, (c) => c);
  }

  // leaves lying on the ground between two offsets (both sides), seeded per metre
  leafScatter(ctx, a, b, perM, o0, o1, fade) {
    const cols = AUTUMN;
    const paths = cols.map(() => new Path2D());
    let any = false;
    for (let m = Math.ceil(a.s); m < b.s; m++) {
      for (const side of [-1, 1]) {
        const B = this.basis(m, side * o0); if (!B || B.k < 4) continue;
        for (let j = 0; j < perM; j++) {
          const salt = m * 31 + j + (side > 0 ? 17 : 0);
          const u = side * (o1 - o0) * Math.pow(H1(salt, 401), 1.6), v = H1(salt, 402);
          const r = 0.045 + H1(salt, 403) * 0.04, ang = H1(salt, 404) * Math.PI;
          const ca = Math.cos(ang) * r, sa = Math.sin(ang) * r;
          const P = paths[Math.floor(H1(salt, 405) * cols.length)];
          const pt = (du, dv) => [B.x + B.ux * (u + du) + B.vx * (v + dv), B.y + B.uy * (u + du) + B.vy * (v + dv)];
          const p1 = pt(ca, sa), p2 = pt(-sa * 0.5, ca * 0.5), p3 = pt(-ca, -sa), p4 = pt(sa * 0.5, -ca * 0.5);
          P.moveTo(...p1); P.lineTo(...p2); P.lineTo(...p3); P.lineTo(...p4); P.closePath();
          any = true;
        }
      }
    }
    if (!any) return;
    ctx.globalAlpha = fade * (this.real ? 0.9 : 1);
    paths.forEach((P, i) => { ctx.fillStyle = this.real ? shade(cols[i], -0.08) : cols[i]; ctx.fill(P); });
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ the course
  // the colour of a strip of course before its detail (chase.js uses it for the flat fill)
  courseColor(a, base) {
    const n = noise1(a.s / 9, 501) - 0.5;
    return shade(base, n * 0.06);
  }
  // one strip of the course (already filled flat by chase.js, inside its crest clip)
  course(ctx, a, b, d, col, fog, edge) {
    const cv = this.cv, th = this.th, near = a.s - cv.cs, wxs = this.wxs, tr = this.sc.track;
    const terr = a.terr, grassy = terr === 'grass';
    const wet = wxs ? Math.max(0, wxs.wet) + wxs.rain * 0.3 : 0;
    const mud = clamp((a.rut ?? a.mud) + (grassy ? wet * 0.4 : 0), 0, 1.2);
    // the racing line: on grass trampled paler, worn to earth on bends and climbs, and churned
    // to mud when it's wet. It hugs the inside of bends, and where the field has cut a line
    // into soft ground (mud lines) it follows that.
    if ((grassy || terr === 'woods' || terr === 'dirt')) {
      const band = (q) => {
        const k = q.a.k, bend = clamp(Math.abs(k) * 22, 0, 1), climb = clamp(Math.abs(q.g) * 9, 0, 1);
        const I = clamp(0.3 + 0.35 * bend + 0.3 * climb + 0.6 * mud, 0, 1);
        const w = clamp(q.hw * 0.3 + 0.5, 0.7, 3.4) * (0.8 + 0.4 * I);
        let c = clamp(-Math.sign(k) * Math.min(Math.abs(k) * q.hw * 10, 0.42) * q.hw + (noise1(q.s / 31, 503) - 0.5) * q.hw * 0.35, -q.hw + w, q.hw - w);
        if (q.lo != null && q.hw > w) c = c + (clamp(q.lo, -q.hw + w, q.hw - w) - c) * clamp(q.ck * 2.5, 0, 1);
        return { I, w, c };
      };
      const A = band(a), B = band(b);
      const worn = mud > 0.45 ? mix(th.dirt, '#3a2818', clamp((mud - 0.45) * 1.4, 0, 0.75)) : th.dirt;
      const draw = (wk, t) => {
        ctx.beginPath();
        if (!this.path(ctx, [edge(a, A.c - A.w * wk, 0.025), edge(b, B.c - B.w * wk, 0.025), edge(b, B.c + B.w * wk, 0.025), edge(a, A.c + A.w * wk, 0.025)])) return;
        ctx.fillStyle = fog(mix(col, worn, clamp(t * (A.I + B.I) / 2, 0, 1)), d); ctx.fill();
      };
      if (near > 220) { /* lost in the haze */ } else if (grassy) { if (near < 90) draw(1.7, 0.28); draw(1, near < 90 ? 0.62 : 0.5); if (mud > 0.5 && near < 120) draw(0.45, 0.9); } else if (mud > 0.4) draw(1, 0.45);
      // ruts along a muddy line, with a glint of water in them
      if (mud > 0.55 && near < 160) {
        for (const r of [-0.55, 0.05, 0.6]) {
          const ra = A.c + r * A.w, rb = B.c + r * B.w, rw = 0.09;
          ctx.beginPath();
          if (this.path(ctx, [edge(a, ra - rw, 0.03), edge(b, rb - rw, 0.03), edge(b, rb + rw, 0.03), edge(a, ra + rw, 0.03)])) { ctx.fillStyle = fog(mix(worn, '#1e140c', 0.45), d); ctx.fill(); }
          if (wet > 0.25 && H1(Math.floor(a.s / 3) * 3 + Math.round(r * 10), 511) < wet) {
            ctx.beginPath();
            if (this.path(ctx, [edge(a, ra - rw * 0.5, 0.032), edge(b, rb - rw * 0.5, 0.032), edge(b, rb + rw * 0.5, 0.032), edge(a, ra + rw * 0.5, 0.032)])) { ctx.fillStyle = fog(mix(th.sky[1], '#8a949c', 0.35), d); ctx.fill(); }
          }
        }
      }
    }
    if (near >= TEX_NEAR) this.puddles(ctx, a, b, wet, (c, dd) => fog(c, dd));
  }

  // puddles on soft ground as it fills: the sky reflected, a dark rim
  puddles(ctx, a, b, wet, fog) {
    const th = this.th, tr = this.sc.track, terr = a.terr;
    if (!this.wxs || terr === 'paved' || terr === 'track' || wet <= 0.06) return;
    const soak = tr.soak[tr.idx(clamp(a.s, 0, tr.D))];
    if (soak < 0.3) return;
    for (let m = Math.ceil(a.s / 2) * 2; m < b.s; m += 2) {
      const k = m / 2;
      if (H1(k, 211) >= wet * soak * 0.55) continue;
      const off = (H1(k, 213) * 2 - 1) * a.hw * 0.7, r = 0.45 + H1(k, 215) * 0.8 * (0.6 + wet);
      const B = this.basis(m + H1(k, 216), off, 0.35); if (!B) continue;
      ctx.beginPath(); this.blob(ctx, B, 0, 0, r * 1.12, k, 10); ctx.fillStyle = fog(mix(th.dirt, '#20160e', 0.55), B.d); ctx.fill();
      ctx.beginPath(); this.blob(ctx, B, 0, 0.04, r, k, 10); ctx.fillStyle = fog(mix(th.sky[1], '#59646e', 0.38), B.d); ctx.fill();
      if (B.k > 8) { ctx.beginPath(); this.blob(ctx, B, -r * 0.2, -r * 0.25, r * 0.45, k + 5, 7); ctx.fillStyle = rgba(mix(th.sky[1], '#ffffff', 0.4), 0.45); ctx.fill(); }
    }
  }

  // footprints and spike marks in soft ground, and small stones on a trail
  prints(ctx, a, b, terr, mud, fade) {
    const soft = terr === 'mud' || terr === 'dirt' || terr === 'woods' || mud > 0.35;
    if (!soft) return;
    const th = this.th, dark = new Path2D(), lite = new Path2D();
    const per = terr === 'mud' || mud > 0.6 ? 7 : 3;
    for (let m = Math.ceil(a.s); m < b.s; m++) {
      const B = this.basis(m, 0); if (!B || B.k < 5) continue;
      for (let j = 0; j < per; j++) {
        const salt = m * 17 + j, u = (H1(salt, 601) * 2 - 1) * a.hw * (0.25 + 0.6 * H1(salt, 606)), v = H1(salt, 602), ang = (H1(salt, 603) - 0.5) * 0.35;
        const L = 0.15, Wd = 0.055;
        const P = (P2, du, dv) => [B.x + B.ux * (u + du) + B.vx * (v + dv), B.y + B.uy * (u + du) + B.vy * (v + dv)];
        const ca = Math.cos(ang), sa = Math.sin(ang);
        for (const [Pth, sh] of [[lite, -0.012], [dark, 0]]) {
          for (let i = 0; i < 7; i++) {
            const t = (i / 7) * TAU, du = Math.cos(t) * Wd * (Math.sin(t) > 0 ? 0.85 : 1), dv = Math.sin(t) * L + sh;
            const q = P(Pth, du * ca - dv * sa, du * sa + dv * ca);
            i ? Pth.lineTo(...q) : Pth.moveTo(...q);
          }
          Pth.closePath();
        }
      }
    }
    const base = terr === 'mud' || mud > 0.6 ? mix(th.dirt, '#3e2b1d', 0.5) : th.dirt;
    ctx.globalAlpha = fade * 0.55; ctx.fillStyle = mix(base, '#f2e6cc', 0.35); ctx.fill(lite);
    ctx.globalAlpha = fade * 0.6; ctx.fillStyle = shade(base, -0.45); ctx.fill(dark);
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ the sky
  // A gradient, then a deck of clouds drawn once into a panorama all the way round, in
  // perspective: high clouds overhead are big, those near the horizon small and flat.
  // It turns with the camera, like the sky does.
  sky(ctx, W, Hv, horizon, wxs) {
    const cv = this.cv, th = this.th, F = cv.F;
    const dark = wxs ? wxs.dark : 0, fogK = wxs ? wxs.fog : this.sc.course.weather === 'fog' ? 1 : 0;
    const g = ctx.createLinearGradient(0, horizon - Hv * 0.75, 0, horizon);
    const top = mix(th.sky[0], '#3c4a5c', 0.12 + dark * 0.4), mid = mix(th.sky[0], th.sky[1], 0.55), low = mix(th.sky[1], '#ffffff', 0.12);
    const stops = [[0, mix(top, '#8a9098', fogK * 0.6)], [0.62, mix(mid, '#9aa0a6', dark * 0.35 + fogK * 0.5)], [1, mix(low, '#c8ccd0', dark * 0.3)]];
    for (const [t, col] of stops) g.addColorStop(t, col);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, Math.max(0, horizon + 2));
    if (this.sc.pixel) bandFill(ctx, stops, horizon - Hv * 0.75, horizon, W, 9, 0, Math.max(0, horizon + 2), this.sc.dpr); // the pixel style: the sky in flat steps
    if (fogK > 0.6) return;
    const P = this.skyPano(F, Hv), r = P.q, pw = P.c.width / r, ph = P.c.height / r;
    // x on screen of panorama column u: the sky turns with the camera; it drifts slowly
    let x0 = ((cv.cx + cv.yaw * F + this.sc.time * 3) % pw + pw) % pw - pw;
    const y = Math.round((horizon + 2 - ph) * r) / r;
    ctx.globalAlpha = 1 - fogK * 0.8;
    for (let x = x0; x < W; x += pw) if (x + pw > 0) ctx.drawImage(P.c, Math.round(x * r) / r, y, pw, ph);
    ctx.globalAlpha = 1;
    if (dark > 0.02) { ctx.fillStyle = rgba('#4a525c', dark * 0.45); ctx.fillRect(0, 0, W, Math.max(0, horizon + 2)); }
  }
  // the cloud panorama for a lens F and a picture Hv high (made once, and kept: bakeCache.js)
  skyPano(F, Hv) {
    const key = `${Math.round(F)}:${Math.round(Hv)}`;
    if (this.skyKey !== key) {
      // painted at reduced resolution (soft anyway), then scaled up once to screen pixels, so
      // each frame is a plain copy at whole pixels rather than a filtered scale (several times dearer)
      this.skyKey = key;
      this.pano = cached(`sky|${this.bk}|${key}`, () => {
        const S = this.makeSky(F, Hv), r = Math.min(2, this.sc.dpr || 1), c = document.createElement('canvas');
        c.width = Math.round((S.c.width / S.q) * r); c.height = Math.round((S.c.height / S.q) * r);
        c.getContext('2d').drawImage(S.c, 0, 0, c.width, c.height);
        if (this.sc.pixel) posterize(c, 5, { alpha: [0, 0.3, 0.6, 1] }); // flat clouds with stepped edges
        return { c, q: r };
      });
    }
    return this.pano;
  }
  makeSky(F, Hv) {
    const th = this.th, real = this.real, wx = this.sc.course.weather;
    const q = real ? 0.5 : 0.75, pw = Math.round(TAU * F), ph = Math.round(Hv * 0.8);
    const c = document.createElement('canvas'); c.width = Math.round(pw * q); c.height = Math.round(ph * q);
    const x = c.getContext('2d'); x.scale(q, q);
    const R = new RNG(this.seed + 41);
    const over = wx !== 'clear', rain = wx === 'rain' || wx === 'drizzle';
    const lit = mix(th.sky[1], '#ffffff', over ? 0.3 : 0.65), shadow = mix(th.sky[0], over ? '#4a5058' : '#77808c', over ? (rain ? 0.6 : 0.45) : 0.4);
    const haze = mix(th.sky[1], '#ffffff', 0.1);
    const y0 = ph - 2; // the horizon
    const N = over ? 120 : 34;
    const list = [];
    for (let i = 0; i < N; i++) {
      // height above the horizon: many small, flat clouds low down (they are far off), fewer
      // big ones overhead
      const e = Math.pow(R.next(), over ? 1.15 : 1.5), up = 3 + e * ph * 0.97;
      list.push({ u: R.next() * pw, up, w: up * R.range(over ? 2.2 : 1.3, over ? 4.5 : 2.6), seed: R.int(0, 1e6) });
    }
    list.sort((a, b) => a.up - b.up);
    const tmp = document.createElement('canvas'), t = tmp.getContext('2d');
    for (const cl of list) {
      const r2 = new RNG(cl.seed), w = cl.w, depth = cl.up / ph;
      const hgt = w * (over ? 0.13 : 0.3) * (0.45 + 0.55 * depth);
      // one cloud into its own canvas: puffs, then light from above and a grey flat base
      const cw = Math.ceil(w * 1.2 * q) + 4, ch = Math.ceil(hgt * 2.3 * q) + 4;
      tmp.width = cw; tmp.height = ch; t.setTransform(q, 0, 0, q, 0, 0);
      const bx = w * 0.6, by = hgt * 1.9;
      const n = over ? 9 : 11;
      for (let k = 0; k < n; k++) {
        const f = r2.range(0.04, 0.96), bump = Math.sin(f * Math.PI) ** 0.7;
        const r = hgt * (0.3 + bump * r2.range(0.35, 0.75)), px = bx - w / 2 + f * w, py = by - r * r2.range(0.45, 0.9);
        if (real) {
          const g = t.createRadialGradient(px, py, r * 0.2, px, py, r);
          g.addColorStop(0, '#fff'); g.addColorStop(0.75, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          t.fillStyle = g;
        } else t.fillStyle = '#fff';
        t.beginPath(); t.arc(px, py, r, 0, TAU); t.fill();
      }
      t.globalCompositeOperation = 'source-atop';
      const g = t.createLinearGradient(0, by - hgt * 1.4, 0, by);
      g.addColorStop(0, lit); g.addColorStop(0.45, mix(lit, shadow, 0.3)); g.addColorStop(1, shadow);
      t.fillStyle = real ? g : lit; t.fillRect(0, 0, w * 1.2, hgt * 2.3);
      if (!real) { t.fillStyle = shadow; t.fillRect(0, by - hgt * 0.35, w * 1.2, hgt); }
      t.globalCompositeOperation = 'destination-out';
      t.fillStyle = '#000'; t.fillRect(0, by - hgt * 0.04, w * 1.2, hgt * 2);
      t.globalCompositeOperation = 'source-over';
      // far clouds sink into the haze
      for (const dx of [-pw, 0, pw]) {
        const X = cl.u + dx - bx; if (X > pw || X + w * 1.2 < 0) continue;
        x.globalAlpha = (over ? 0.55 : 0.75) + 0.25 * depth;
        x.drawImage(tmp, 0, 0, cw, ch, X, y0 - cl.up - by + hgt * 0.04, cw / q, ch / q);
      }
      x.globalAlpha = 1;
    }
    // a veil of haze, thicker towards the horizon; overcast, a grey deck over it all
    const v = x.createLinearGradient(0, 0, 0, ph);
    v.addColorStop(0, rgba(over ? mix(th.sky[0], '#b8bcc0', 0.3) : haze, over ? 0.18 : 0));
    v.addColorStop(0.75, rgba(haze, over ? 0.2 : 0.08)); v.addColorStop(1, rgba(haze, 0.55));
    x.fillStyle = v; x.fillRect(0, 0, pw, ph);
    return { c, q };
  }

  // ------------------------------------------------------------ the horizon
  // Two tree lines in front of the course's backdrop: a far one, pale and blue with the air
  // between, and a nearer one with darker, more distinct crowns.
  treeLines(ctx, W, Hv, horizon) {
    const cv = this.cv;
    this.lines(Hv);
    const fogK = this.wxs ? this.wxs.fog : this.sc.course.weather === 'fog' ? 1 : 0;
    this.tl.forEach((c, i) => {
      const tw = c.width / c.q, th = c.height / c.q, par = i ? 0.97 : 0.9;
      let x0 = -((cv.yaw * cv.F * par) % tw); if (x0 > 0) x0 -= tw;
      ctx.globalAlpha = 1 - fogK * (i ? 0.6 : 0.85);
      const r = c.q, y = Math.round((horizon + 2 + i - th) * r) / r; // whole device pixels: a plain copy, no filtering
      for (let x = x0; x < W; x += tw) ctx.drawImage(c, Math.round(x * r) / r, y, tw, th);
    });
    ctx.globalAlpha = 1;
  }
  // the far and near tree lines for a picture Hv high (made once, and kept: bakeCache.js);
  // with `only`, just that one of them
  lines(Hv, only = -1) {
    const key = `${Math.round(Hv)}`;
    const mk = (i) => cached(`tl${i}|${this.bk}|${key}`, () => {
      const c = i ? this.makeTreeLine(Hv * 0.075, 0.42, 67) : this.makeTreeLine(Hv * 0.05, 0.66, 61);
      if (this.sc.pixel) posterize(c, i ? 3 : 2);
      return c;
    });
    if (only >= 0) return mk(only);
    if (this.tlKey !== key) { this.tlKey = key; this.tl = [mk(0), mk(1)]; }
    return this.tl;
  }
  // the pictures the first frame needs, one a call, so they can be made while the start sheet
  // is read (Scene.warmUp): true once there are none left to make
  warm(W, Hv) {
    const k = (this.warmK = (this.warmK || 0) + 1), fog = this.sc.course.weather === 'fog';
    if (k === 1 && !fog) { this.skyPano(this.cv.F, Hv); return false; }
    if (k <= 2) { this.lines(Hv, 0); return false; }
    if (k <= 3) { this.lines(Hv, 1); return false; }
    return true;
  }
  makeTreeLine(h, haze, salt) {
    const th = this.th, real = this.real, k = th.trees, hz = th.sky[1];
    const q = Math.min(2, this.sc.dpr || 1), w = 2400;
    const c = document.createElement('canvas'); c.width = Math.round(w * q); c.height = Math.round(h * 1.6 * q); c.q = q;
    const x = c.getContext('2d'); x.scale(q, q);
    const H = h * 1.6, yb = H, R = new RNG(this.seed + salt);
    const blueHaze = mix(hz, '#8fa3b8', 0.35);
    const tint = (col, t = 0) => mix(col, blueHaze, clamp(haze + t, 0, 1));
    const greens = k === 'conifer' ? ['#26402c', '#2e4a34', '#22382a'] : k === 'bare' ? ['#5b5048', '#665a50', '#4f4640'] : k === 'poplar' ? ['#6a6a48', '#5f5a48', '#77744e'] : k === 'palm' || k === 'eucalyptus' ? ['#6b7a4a', '#7d8b6a', '#5e6c46'] : ['#4f6b34', '#5d7a3a', '#3f5a2c'];
    const pal = k === 'autumn' ? [...AUTUMN, ...greens] : greens;
    // a solid band low down so the line has no gaps at its foot
    x.fillStyle = tint(pal[0], 0.05); x.fillRect(0, yb - h * 0.28, w, h * 0.3);
    for (let px = -30; px < w + 30;) {
      const r = h * R.range(0.18, 0.42), col = tint(pal[Math.floor(R.next() * pal.length)], R.range(-0.05, 0.05));
      const cy = yb - h * 0.25 - r * 0.5 + Math.sin(px / 170 + salt) * h * 0.12;
      const draw = (ox) => {
        if (k === 'conifer') {
          const hh = r * R.range(2.2, 3.4);
          x.fillStyle = col; x.beginPath(); x.moveTo(px + ox - r * 0.55, yb - h * 0.2); x.lineTo(px + ox, yb - h * 0.2 - hh); x.lineTo(px + ox + r * 0.55, yb - h * 0.2); x.fill();
          if (real) { x.fillStyle = rgba('#ffffff', 0.06); x.beginPath(); x.moveTo(px + ox, yb - h * 0.2 - hh); x.lineTo(px + ox + r * 0.55 * this.sc.sunDir, yb - h * 0.2); x.lineTo(px + ox, yb - h * 0.2); x.fill(); }
        } else if (k === 'bare' || k === 'poplar') {
          const tall = k === 'poplar' ? 2.6 : 1.4;
          x.fillStyle = rgba(col, 0.5); x.beginPath(); x.ellipse(px + ox, cy - r * (tall - 1) * 0.6, r * (k === 'poplar' ? 0.45 : 1.1), r * tall * 0.75, 0, 0, TAU); x.fill();
          x.strokeStyle = rgba(col, 0.8); x.lineWidth = 0.8;
          for (let j = 0; j < 5; j++) { x.beginPath(); x.moveTo(px + ox, yb - h * 0.2); x.quadraticCurveTo(px + ox + R.range(-0.4, 0.4) * r, cy, px + ox + R.range(-1, 1) * r * (k === 'poplar' ? 0.4 : 1), cy - r * tall * R.range(0.5, 1.1)); x.stroke(); }
        } else {
          if (real) {
            // a crown of small leaf clumps, lit on top and on the sun's side
            const sd = this.sc.sunDir || 1, r3 = new RNG(Math.floor(px * 7) + salt);
            x.fillStyle = shade(col, -0.12); x.beginPath(); x.arc(px + ox, cy + r * 0.1, r * 0.85, 0, TAU); x.fill();
            for (let i = 0; i < 26; i++) {
              const a = r3.range(0, TAU), dd = Math.sqrt(r3.next()) * r, qx = px + ox + Math.cos(a) * dd * 1.1, qy = cy + Math.sin(a) * dd * 0.9;
              const tt = clamp(0.5 - Math.sin(a) * (dd / r) * 0.45 + Math.cos(a) * (dd / r) * sd * 0.2 + r3.range(-0.2, 0.2), 0, 1);
              x.fillStyle = shade(col, -0.2 + tt * 0.3);
              x.beginPath(); x.ellipse(qx, qy, r * r3.range(0.16, 0.28), r * r3.range(0.12, 0.2), r3.range(0, Math.PI), 0, TAU); x.fill();
            }
          } else {
            x.fillStyle = col; x.beginPath(); x.arc(px + ox, cy, r, 0, TAU); x.fill();
            x.fillStyle = shade(col, 0.1); x.beginPath(); x.arc(px + ox - r * 0.2, cy - r * 0.25, r * 0.5, 0, TAU); x.fill();
          }
        }
      };
      draw(0); if (px < 40) draw(w); if (px > w - 40) draw(-w);
      px += r * R.range(0.7, 1.3) * (k === 'conifer' ? 0.6 : 1);
    }
    // the haze settles at the foot of the line
    const g = x.createLinearGradient(0, yb - h * 0.6, 0, yb);
    g.addColorStop(0, rgba(hz, 0)); g.addColorStop(1, rgba(hz, 0.45 * (1 - haze * 0.5)));
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, w, H); x.globalCompositeOperation = 'source-over';
    return c;
  }

  // ------------------------------------------------------------ trees
  // Broadleaf trees drawn whole, with the crown starting low, as trees beside a course do;
  // other kinds come from the scene. Two sizes each, and each split into bands so the empty
  // canvas round the trunk isn't drawn (big near trees are the costliest thing on screen).
  treeSprites(kinds) { return cached(`trees|${this.bk}|${kinds}`, () => this.makeTreeSprites(kinds)); }
  makeTreeSprites(kinds) {
    const sc = this.sc, out = {};
    for (const kd of kinds) {
      out[kd] = [];
      for (let i = 0; i < 6; i++) {
        const mk = (hPx) => (kd === 'autumn' || kd === 'eucalyptus' ? this.makeTree(kd, new RNG(sc.seed + i * 17 + 5), hPx) : sc.makeTree(kd, new RNG(sc.seed + i * 17), hPx));
        out[kd].push(sc.pixel ? { px: sc.makeTree(kd, new RNG(sc.seed + i * 17 + 5), 120) } : { lo: bands(mk(240)), hi: bands(mk(620)) });
      }
    }
    return out;
  }
  makeTree(kind, R, hPx) {
    const real = this.real, euc = kind === 'eucalyptus', sunDir = this.sc.sunDir || 1;
    const wPx = Math.round(hPx * (euc ? 0.8 : 0.95)), c = document.createElement('canvas'); c.width = wPx; c.height = hPx;
    const x = c.getContext('2d'), cx = wPx / 2 + R.range(-0.03, 0.03) * wPx, base = hPx;
    const bark = euc ? '#d6cdbb' : '#4a3a2c', barkD = shade(bark, euc ? -0.35 : -0.35);
    const fork = hPx * (euc ? 0.42 : R.range(0.24, 0.32));
    const ccy = hPx * (euc ? 0.4 : 0.42), crx = wPx * (euc ? 0.4 : 0.46), cry = hPx * (euc ? 0.34 : 0.38);
    // trunk with a little flare at the foot, lit on the sun's side
    const tw = hPx * (euc ? 0.03 : 0.042);
    const tg = x.createLinearGradient(cx - tw, 0, cx + tw, 0);
    tg.addColorStop(0, sunDir < 0 ? shade(bark, 0.15) : barkD); tg.addColorStop(1, sunDir < 0 ? barkD : shade(bark, 0.15));
    x.fillStyle = real ? tg : bark;
    x.beginPath(); x.moveTo(cx - tw * 1.6, base); x.quadraticCurveTo(cx - tw, base - tw, cx - tw * 0.75, base - fork * 0.3); x.lineTo(cx - tw * 0.55, base - fork - tw); x.lineTo(cx + tw * 0.55, base - fork - tw); x.lineTo(cx + tw * 0.75, base - fork * 0.3); x.quadraticCurveTo(cx + tw, base - tw, cx + tw * 1.6, base); x.fill();
    // limbs from the fork up into the crown
    const limbs = [];
    const limb = (bx, by, ang, len, w, d) => {
      const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
      x.strokeStyle = real ? (Math.cos(ang) * sunDir > 0 ? shade(bark, 0.08) : barkD) : bark; x.lineWidth = w; x.lineCap = 'round';
      x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo((bx + ex) / 2 + R.range(-0.15, 0.15) * len, (by + ey) / 2, ex, ey); x.stroke();
      limbs.push([ex, ey]);
      if (d > 0) for (let i = 0; i < 2; i++) limb(ex, ey, ang + R.range(-0.6, 0.6), len * R.range(0.55, 0.72), w * 0.6, d - 1);
    };
    const nL = euc ? 3 : R.int(3, 4);
    for (let i = 0; i < nL; i++) {
      const a = -Math.PI / 2 + (i - (nL - 1) / 2) * R.range(0.38, 0.55) + R.range(-0.1, 0.1);
      limb(cx, base - fork, a, hPx * R.range(0.2, 0.27), tw * 1.1, 2);
    }
    // the crown: clumps of leaves round the limb ends, back to front, lit from above and the sun's side
    const col0 = euc ? R.pick(['#7d8b6a', '#86947a', '#6f7d5e']) : R.pick(AUTUMN);
    const col1 = euc ? col0 : R.chance(0.35) ? R.pick(['#6d8a3a', '#7c8f3e', '#8a8f3a']) : R.pick(AUTUMN);
    const clumps = [];
    const inC = (px, py) => ((px - cx) / crx) ** 2 + ((py - ccy) / cry) ** 2 < 1;
    for (const [lx, ly] of limbs) if (inC(lx, ly) || R.chance(0.5)) clumps.push([lx + R.range(-1, 1) * crx * 0.15, ly + R.range(-1, 0.4) * cry * 0.15]);
    for (let i = 0; i < 16; i++) { const a = R.range(0, TAU), d = Math.sqrt(R.next()) * 0.85; clumps.push([cx + Math.cos(a) * d * crx, ccy + Math.sin(a) * d * cry]); }
    // keep inside the canvas
    const r0 = Math.min(crx, cry) * (euc ? 0.24 : 0.3);
    for (const p of clumps) { p[0] = clamp(p[0], r0 * 1.05, wPx - r0 * 1.05); p[1] = clamp(p[1], r0 * 1.05, base - fork * 0.85); }
    // gaps: a few clumps dropped, so sky and limbs show through
    const keep = clumps.filter(() => !R.chance(euc ? 0.3 : 0.12));
    const lx = sunDir * 0.6, ly = -0.8;
    const score = (p) => ((p[0] - cx) * lx + (p[1] - ccy) * ly) / crx;
    keep.sort((a, b) => score(a) - score(b));
    for (const [qx, qy] of keep) {
      const s0 = score([qx, qy]), r = r0 * R.range(0.75, 1.15), col = R.chance(0.7) ? col0 : col1;
      if (!real) {
        x.fillStyle = shade(col, -0.3); x.beginPath(); x.arc(qx, qy + r * 0.22, r, 0, TAU); x.fill();
        x.fillStyle = shade(col, clamp(s0 * 0.12, -0.1, 0.1)); x.beginPath(); x.arc(qx, qy, r * 0.95, 0, TAU); x.fill();
        x.fillStyle = shade(col, 0.16); x.beginPath(); x.arc(qx + sunDir * r * 0.28, qy - r * 0.3, r * 0.5, 0, TAU); x.fill();
        continue;
      }
      const pal = [shade(col, -0.45), shade(col, -0.18), col, mix(col, '#fff1c8', 0.25)];
      const leaf = Math.max(1.2, hPx * 0.011);
      for (let i = 0; i < 42; i++) {
        const a = R.range(0, TAU), d = Math.sqrt(R.next()) * r, px = qx + Math.cos(a) * d, py = qy + Math.sin(a) * d * 0.85;
        const t = clamp(0.4 + s0 * 0.28 + ((Math.cos(a) * lx + Math.sin(a) * ly) * d / r) * 0.3 + (R.next() - 0.5) * 0.3, 0, 0.999);
        x.fillStyle = pal[Math.floor(t * 4)];
        x.beginPath(); x.ellipse(px, py, leaf * R.range(0.8, 1.6), leaf * R.range(0.6, 1), R.range(0, Math.PI), 0, TAU); x.fill();
      }
    }
    if (!real) {
      // a little speckle so the cartoon crown isn't a flat blob
      for (let i = 0; i < 60; i++) { const a = R.range(0, TAU), d = Math.sqrt(R.next()); x.fillStyle = R.chance(0.5) ? rgba(shade(col0, 0.25), 0.6) : rgba(shade(col0, -0.35), 0.6); x.beginPath(); x.arc(cx + Math.cos(a) * d * crx * 0.9, ccy + Math.sin(a) * d * cry * 0.9, hPx * 0.008, 0, TAU); x.fill(); }
    }
    return c;
  }
  // draw one tree (from chase.js): its shadow on the ground, then the sprite in bands. z: the
  // height of the ground it stands on (its own, unless it stands beside a nearer stretch)
  drawTree(ctx, t, p, spr, z = t.z) {
    const cv = this.cv, sc = this.sc, th = this.th;
    const S = spr.px ? null : p.k * t.h > 260 ? spr.hi : spr.lo, img = spr.px || S.c;
    const h = t.h * p.k, w = (h * img.width) / img.height;
    if (p.x + w < 0 || p.x - w > sc.W || h < 2) return;
    const fade = 1 - clamp(p.d / 600, 0, 1) * 0.6;
    // shadow, away from the sun, softer when it's overcast
    const over = sc.course.weather !== 'clear' || (this.wxs ? this.wxs.dark > 0.12 : false);
    if (p.d < 160 && !(this.wxs && this.wxs.fog > 0.5)) {
      const az = th.sun[0] * TAU + Math.PI, L = Math.min(9, t.h * (0.35 + th.sun[1] * 0.6)), r = Math.min(3.5, t.h * 0.22);
      const ex = Math.cos(az), ey = Math.sin(az), nx = -ey, ny = ex;
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU, u = (Math.cos(a) * 0.5 + 0.5) * L, v = Math.sin(a) * r * (0.5 + 0.5 * Math.min(1, u / (L * 0.3)));
        const x = t.x + ex * u + nx * v, y = t.y + ey * u + ny * v;
        pts.push([x, y, (cv.groundZ ? cv.groundZ(x, y, z) : z) + 0.03]); // lies on the slope, not flat
      }
      ctx.beginPath();
      if (this.path(ctx, pts)) { ctx.fillStyle = `rgba(20,30,14,${(over ? 0.1 : 0.2) * fade})`; ctx.fill(); }
    }
    ctx.globalAlpha = fade;
    if (spr.px) { sc.drawPxTree(ctx, spr.px, p.x, p.y, h); ctx.globalAlpha = 1; return; } // the pixel style
    const x0 = p.x - w / 2, y0 = p.y - h;
    if (h < 90) ctx.drawImage(img, x0, y0, w, h);
    else {
      const sx = w / img.width, sy = h / img.height;
      for (const [by0, by1, bx0, bx1] of S.b) {
        const dy0 = y0 + by0 * sy, dh = (by1 - by0) * sy;
        if (dy0 > sc.H || dy0 + dh < 0) continue;
        ctx.drawImage(img, bx0, by0, bx1 - bx0, by1 - by0, x0 + bx0 * sx, dy0, (bx1 - bx0) * sx, dh);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ race day
  // Where things stand round the start and finish: rows of team tents on the field edge and
  // buses or cars parked beyond them. Placed once, on the map, clear of the course.
  placeRaceDay() {
    const cv = this.cv, sc = this.sc, tr = sc.track;
    this.things = raceDayLayout({
      X: cv.X, Y: cv.Y, TX: cv.TX, TY: cv.TY, hw: cv.hwL, lap: cv.lap,
      finish: cv.lapPos(tr.D), start: cv.lapPos(0),
      teams: Object.values(sc.race.teams || {}), seed: this.seed, usa: sc.course.country === 'USA',
    });
  }
  // add this frame's race-day things to chase.js's list of items (sorted far to near there)
  items(list, cs, sMax) {
    const cv = this.cv, sc = this.sc, tr = sc.track, D = tr.D, lap = cv.lap, pc = cv.lapPos(cs);
    if (!this.things) this.placeRaceDay();
    for (const t of this.things) {
      let ds = t.p - pc; ds = ((ds % lap) + lap) % lap; if (ds > lap / 2) ds -= lap;
      const s = cs + ds;
      // wx, wy: where it stands, for chase.js to stand it on the nearest ground drawn there (reground)
      if (s > cs + 2 && s < sMax) list.push({ s, k: 'scn', wx: t.x, wy: t.y, draw: (ctx, fog, it) => this.thing(ctx, t, it.s, fog) });
    }
    // crowds several deep on the hills and in the last few hundred metres
    for (let mm = Math.ceil(cs + 4); mm < Math.min(sMax, cs + 110, D + 30); mm++) {
      const sC = clamp(mm, 0, D), i = tr.idx(sC), g = tr.grade[i];
      const fin = D - mm < 320, hot = mm < 140 || fin || g > 0.04;
      if (!hot || tr.terr[i] === 'woods' || (!fin && mm > cs + 75)) continue; // on the hills, only the near ones
      const rows = fin ? (D - mm < 150 ? 4 : 3) : 2;
      for (let r = 1; r < rows; r++) {
        if (H1(mm * 5 + r, 721) > sc.theme.crowd * (fin ? 0.45 : 0.19)) continue;
        list.push({ s: mm + H1(mm * 5 + r, 722), k: 'fan', m: mm * 7 + r * 3, side: H1(mm * 5 + r, 723) < 0.5 ? -1 : 1, off: 1.1 + r * 0.8 + H1(mm * 5 + r, 724) * 0.5 });
      }
    }
    // crowd barriers with banners along the finish straight, and the arches
    for (let mm = Math.ceil(Math.max(cs + 2, D - 150) / 2.5) * 2.5; mm < Math.min(sMax, D + 25); mm += 2.5) {
      list.push({ s: mm, k: 'scn', draw: (ctx, fog) => this.barrier(ctx, mm, -1, fog) });
      list.push({ s: mm, k: 'scn', draw: (ctx, fog) => this.barrier(ctx, mm, 1, fog) });
    }
    if (cs < 0 && sMax > 0) list.push({ s: 0, k: 'scn', draw: (ctx, fog) => this.arch(ctx, 0, 'START', '#1f4f9e', fog) });
  }
  // the course is roped from the start to here; after it, barriers
  barrierFrom() { return this.sc.track.D - 150; }

  // a box on the ground: centre (x, y), long axis (ax, ay), length L, width Wd, from z0 to z1;
  // the faces towards the camera, shaded by the light
  box(ctx, x, y, ax, ay, L, Wd, z0, z1, cols, fog, d) {
    const cv = this.cv, nx = ay, ny = -ax, hl = L / 2, hw = Wd / 2;
    const C = (u, v, z) => [x + ax * u + nx * v, y + ay * u + ny * v, z];
    const cam = cv.cam;
    const face = (pts, nX, nY, col, fx, fy) => {
      if ((cam.x - fx) * nX + (cam.y - fy) * nY <= 0) return;
      ctx.beginPath(); if (this.path(ctx, pts)) { ctx.fillStyle = fog(col, d); ctx.fill(); }
    };
    const sunAz = this.th.sun[0] * TAU, lx = Math.cos(sunAz), ly = Math.sin(sunAz);
    const sh = (nX, nY, col) => shade(col, (nX * lx + nY * ly) * 0.12 - 0.04);
    face([C(-hl, -hw, z0), C(hl, -hw, z0), C(hl, -hw, z1), C(-hl, -hw, z1)], -nx, -ny, sh(-nx, -ny, cols.side), x - nx * hw, y - ny * hw);
    face([C(-hl, hw, z0), C(hl, hw, z0), C(hl, hw, z1), C(-hl, hw, z1)], nx, ny, sh(nx, ny, cols.side), x + nx * hw, y + ny * hw);
    face([C(-hl, -hw, z0), C(-hl, hw, z0), C(-hl, hw, z1), C(-hl, -hw, z1)], -ax, -ay, sh(-ax, -ay, cols.end), x - ax * hl, y - ay * hl);
    face([C(hl, -hw, z0), C(hl, hw, z0), C(hl, hw, z1), C(hl, -hw, z1)], ax, ay, sh(ax, ay, cols.end), x + ax * hl, y + ay * hl);
    if (cam.z > z1) { ctx.beginPath(); if (this.path(ctx, [C(-hl, -hw, z1), C(hl, -hw, z1), C(hl, hw, z1), C(-hl, hw, z1)])) { ctx.fillStyle = fog(cols.top, d); ctx.fill(); } }
    return C;
  }

  thing(ctx, t, s, fog) {
    const cv = this.cv, z = cv.z(s), p = cv.proj(t.x, t.y, z);
    if (!p || p.d < 3 || p.k < 0.25 || p.x < -12 * p.k || p.x > this.sc.W + 12 * p.k) return;
    const d = p.d, R = (k) => H1(t.seed, k);
    if (t.kind === 'tent') {
      // a pop-up canopy in team colours: four legs, a valance, a peaked roof, shade beneath
      const kit = t.team ? kitFor(t.team) : { primary: '#2f5c9e', secondary: '#ffffff' };
      const col = kit.primary, trim = kit.secondary;
      const ax = t.tx, ay = t.ty, nx = ay, ny = -ax, h = 1.5;
      const C = (u, v, zz) => [t.x + ax * u + nx * v, t.y + ay * u + ny * v, z + zz];
      // shade on the grass
      ctx.beginPath(); if (this.path(ctx, [C(-h, -h, 0.02), C(h, -h, 0.02), C(h, h, 0.02), C(-h, h, 0.02)])) { ctx.fillStyle = 'rgba(15,22,10,0.28)'; ctx.fill(); }
      // a couple of people under it
      if (p.k > 6) for (let i = 0; i < 2; i++) {
        const q = cv.proj(...C((R(i + 1) - 0.5) * 2, (R(i + 3) - 0.5) * 2, 0));
        if (q && !this.sc.pp?.fan(ctx, q.x, q.y, q.k, this.sc.fan(t.seed % 100000 + i), this.sc.time, { cold: this.sc.cold })) drawSpectatorFront(ctx, q.x, q.y, q.k, this.sc.fan(t.seed % 100000 + i), this.sc.time, { cold: this.sc.cold });
      }
      // legs
      ctx.strokeStyle = fog('#d8d8d4', d); ctx.lineWidth = Math.max(1, 0.05 * p.k); ctx.beginPath();
      for (const [u, v] of [[-h, -h], [h, -h], [h, h], [-h, h]]) { const a = cv.proj(...C(u, v, 0)), b = cv.proj(...C(u, v, 2.1)); if (a && b) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); } }
      ctx.stroke();
      // underside in shadow, then the roof slopes facing us, then the valance all round
      if (cv.cam.z < z + 2.4) { ctx.beginPath(); if (this.path(ctx, [C(-h, -h, 2.4), C(h, -h, 2.4), C(h, h, 2.4), C(-h, h, 2.4)])) { ctx.fillStyle = fog(shade(col, -0.45), d); ctx.fill(); } }
      const top = C(0, 0, 3.15), sunAz = this.th.sun[0] * TAU, lx = Math.cos(sunAz), ly = Math.sin(sunAz);
      const sides = [[[-h, -h], [h, -h], -nx, -ny], [[h, -h], [h, h], ax, ay], [[h, h], [-h, h], nx, ny], [[-h, h], [-h, -h], -ax, -ay]];
      for (const [[u0, v0], [u1, v1], fx, fy] of sides) {
        const c0 = C(u0, v0, 2.4), c1 = C(u1, v1, 2.4), mx = (c0[0] + c1[0] + top[0]) / 3, my = (c0[1] + c1[1] + top[1]) / 3, mz = (c0[2] + c1[2] + top[2]) / 3;
        // a roof face is seen when the camera is above its plane
        const n = [fx * 0.75, fy * 0.75, 1.5 / 2.1];
        if ((cv.cam.x - mx) * n[0] + (cv.cam.y - my) * n[1] + (cv.cam.z - mz) * n[2] <= 0) continue;
        ctx.beginPath(); if (this.path(ctx, [c0, c1, top])) { ctx.fillStyle = fog(shade(col, (fx * lx + fy * ly) * 0.14 + 0.04), d); ctx.fill(); }
      }
      const val = sides.map(([[u0, v0], [u1, v1], fx, fy]) => ({ q: [C(u0, v0, 2.1), C(u1, v1, 2.1), C(u1, v1, 2.4), C(u0, v0, 2.4)], fx, fy, dist: Math.hypot(t.x + (fx * h) - cv.cam.x, t.y + (fy * h) - cv.cam.y) }));
      val.sort((a, b) => b.dist - a.dist);
      for (const v of val) {
        ctx.beginPath(); if (!this.path(ctx, v.q)) continue;
        ctx.fillStyle = fog(shade(col, (v.fx * lx + v.fy * ly) * 0.1 - 0.05), d); ctx.fill();
        if (p.k > 3) {
          // the team's colour band along the valance
          const [a0, a1, a2, a3] = v.q, mid = (A, B, f) => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f];
          ctx.beginPath(); if (this.path(ctx, [mid(a0, a3, 0.38), mid(a1, a2, 0.38), mid(a1, a2, 0.62), mid(a0, a3, 0.62)])) { ctx.fillStyle = fog(trim, d); ctx.fill(); }
        }
      }
      return;
    }
    if (t.kind === 'bus') {
      // a yellow school bus, side on to the field
      const ax = t.tx, ay = t.ty, yel = '#f0b416';
      const C = this.box(ctx, t.x, t.y, ax, ay, 11, 2.5, z + 0.35, z + 3, { side: yel, end: shade(yel, -0.05), top: '#e8e4d8' }, fog, d);
      if (p.k > 0.8) for (const v of [-1.26, 1.26]) {
        if ((cv.cam.x - (t.x + ay * v)) * ay * v + (cv.cam.y - (t.y - ax * v)) * -ax * v <= 0) continue;
        ctx.beginPath(); if (this.path(ctx, [C(-4.8, v * 1.01, z + 1.75), C(4.6, v * 1.01, z + 1.75), C(4.6, v * 1.01, z + 2.55), C(-4.8, v * 1.01, z + 2.55)])) { ctx.fillStyle = fog('#2a3036', d); ctx.fill(); }
        ctx.beginPath(); if (this.path(ctx, [C(-5.5, v * 1.01, z + 1.2), C(5.5, v * 1.01, z + 1.2), C(5.5, v * 1.01, z + 1.3), C(-5.5, v * 1.01, z + 1.3)])) { ctx.fillStyle = fog('#1b1b1b', d); ctx.fill(); }
      }
      return;
    }
    if (t.kind === 'car') {
      const ax = t.tx, ay = t.ty, cols = ['#c8ccd0', '#2b2f36', '#8a1c22', '#1f3f6e', '#e8e8e4', '#5a6068', '#2f5a3a'];
      const col = cols[Math.floor(R(5) * cols.length)];
      // parked nose in, in a row
      this.box(ctx, t.x, t.y, -ay, ax, 4.4, 1.8, z + 0.2, z + 0.95, { side: col, end: shade(col, -0.08), top: shade(col, 0.08) }, fog, d);
      this.box(ctx, t.x - ay * 0.2, t.y + ax * 0.2, -ay, ax, 2.4, 1.6, z + 0.95, z + 1.45, { side: '#323a42', end: '#2a3138', top: shade(col, 0.05) }, fog, d);
    }
  }

  // metal crowd barriers along the run-in, a banner on each panel
  barrier(ctx, s, side, fog) {
    const cv = this.cv, q = { a: cv.at(s), z: cv.z(s) }, q2 = { a: cv.at(s + 2.4), z: cv.z(s + 2.4) }, o = side * (cv.hw(s) + 0.2), o2 = side * (cv.hw(s + 2.4) + 0.2);
    const P = (Q, off, h) => { const [x, y] = cv.side(Q.a, off); return [x, y, Q.z + h]; };
    const p = cv.proj(...P(q, o, 0)); if (!p || p.k < 1) return;
    const d = p.d, ADS = ['#c8102e', '#1f4f9e', '#f2c230', '#1d6b3c', '#f4f4f0', '#2b2b2b'];
    const ad = ADS[Math.floor(H1(Math.round(s / 2.5), 731) * ADS.length)];
    ctx.beginPath(); if (this.path(ctx, [P(q, o, 0.12), P(q2, o2, 0.12), P(q2, o2, 0.95), P(q, o, 0.95)])) { ctx.fillStyle = fog(ad, d); ctx.fill(); }
    if (p.k > 6) {
      // a white stripe across the banner, like a printed name
      ctx.beginPath(); if (this.path(ctx, [P(q, o, 0.45), P(q2, o2, 0.45), P(q2, o2, 0.6), P(q, o, 0.6)])) { ctx.fillStyle = fog(ad === '#f4f4f0' ? '#1f4f9e' : '#f4f4f0', d); ctx.fill(); }
    }
    const a = cv.proj(...P(q, o, 1.05)), b = cv.proj(...P(q2, o2, 1.05)), f0 = cv.proj(...P(q, o, 0));
    if (a && b && f0) {
      ctx.strokeStyle = fog('#b8bcc0', d); ctx.lineWidth = Math.max(1, 0.04 * p.k);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.moveTo(f0.x, f0.y); ctx.lineTo(a.x, a.y); ctx.stroke();
    }
  }

  // an inflatable arch over the course
  arch(ctx, s, text, col, fog) {
    const cv = this.cv, q = { a: cv.at(s), z: cv.z(s) }, hw = cv.hw(s - 0.5) + 0.7;
    const P = (off, h) => { const [x, y] = cv.side(q.a, off); return cv.proj(x, y, q.z + h); };
    const L0 = P(-hw, 0), R0 = P(hw, 0), L1 = P(-hw, 4.6), R1 = P(hw, 4.6);
    if (!L0 || !R0 || !L1 || !R1) return;
    const k = (L0.k + R0.k) / 2, d = L0.d, tube = 1.0 * k;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const tubePath = () => { ctx.beginPath(); ctx.moveTo(L0.x, L0.y); ctx.lineTo(L1.x, L1.y); ctx.lineTo(R1.x, R1.y); ctx.lineTo(R0.x, R0.y); };
    ctx.strokeStyle = fog(shade(col, -0.35), d); ctx.lineWidth = tube; tubePath(); ctx.stroke();
    ctx.strokeStyle = fog(col, d); ctx.lineWidth = tube * 0.78; tubePath(); ctx.stroke();
    ctx.strokeStyle = rgba('#ffffff', 0.25); ctx.lineWidth = tube * 0.2;
    ctx.beginPath(); ctx.moveTo(L0.x - tube * 0.2, L0.y); ctx.lineTo(L1.x - tube * 0.2, L1.y - tube * 0.2); ctx.lineTo(R1.x, R1.y - tube * 0.2); ctx.stroke();
    // the banner across the top
    const bh = 0.75 * k;
    ctx.fillStyle = fog('#f6f4ee', d);
    ctx.beginPath(); ctx.moveTo(L1.x + tube * 0.5, L1.y - bh / 2); ctx.lineTo(R1.x - tube * 0.5, R1.y - bh / 2); ctx.lineTo(R1.x - tube * 0.5, R1.y + bh / 2); ctx.lineTo(L1.x + tube * 0.5, L1.y + bh / 2); ctx.fill();
    ctx.fillStyle = fog(shade(col, -0.2), d); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.max(7, bh * 0.82)}px "Barlow Condensed", sans-serif`;
    ctx.fillText(text, (L1.x + R1.x) / 2, (L1.y + R1.y) / 2 + bh * 0.04, Math.abs(R1.x - L1.x) * 0.8);
    ctx.lineCap = 'butt';
  }

  // a distance board on two legs beside the course
  kmBoard(ctx, p, n, unit) {
    const k = p.k, w = 1.1 * k, h = 0.75 * k, top = p.y - 2.2 * k;
    ctx.fillStyle = '#c9c5ba';
    ctx.fillRect(p.x - w * 0.42, top + h, 0.06 * k, p.y - top - h); ctx.fillRect(p.x + w * 0.36, top + h, 0.06 * k, p.y - top - h);
    ctx.fillStyle = '#f4f2ec'; ctx.fillRect(p.x - w / 2, top, w, h);
    ctx.fillStyle = '#c8102e'; ctx.fillRect(p.x - w / 2, top, w, h * 0.22);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1, 0.03 * k); ctx.strokeRect(p.x - w / 2, top, w, h);
    ctx.fillStyle = '#16181b'; ctx.font = `800 ${Math.max(6, 0.42 * k)}px "Barlow Condensed", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`${n} ${unit}`, p.x, top + h * 0.62, w * 0.9);
  }

  // ------------------------------------------------------------ standing detail near the camera
  // Grass blades and tufts stand up from the ground (they don't flatten with distance, so
  // they read as grass where a texture can't); clods and stones on a trail. Fixed to the
  // ground by the metre, drawn in a few batched paths.
  tufts(ctx, clipY) {
    const cv = this.cv, sc = this.sc, tr = sc.track, th = this.th, cs = cv.cs, D = tr.D, real = this.real;
    const P = { d: new Path2D(), m: new Path2D(), l: new Path2D(), y: new Path2D(), c: new Path2D(), cl: new Path2D() };
    let lw = 1;
    const per = real ? 11 : 6;
    for (let m = Math.ceil(cs + 1.5); m < cs + 26; m++) {
      const hw = cv.hw(m), i = tr.idx(clamp(m, 0, D)), onT = m > D ? 'grass' : tr.terr[i];
      const cy = clipY(m);
      const bases = [-1, 0, 1].map((k) => this.basis(m, k * (hw + 3)));
      if (!bases[1]) continue;
      const k1 = bases[1].k; if (k1 < 5) continue;
      lw = Math.max(1, 0.013 * k1);
      for (let j = 0; j < per; j++) {
        const salt = m * per + j, u = H1(salt, 801) * 2 - 1, off = u * (hw + 6), on = Math.abs(off) < hw;
        const t = on ? onT : 'grass';
        if (on && t === 'grass' && H1(salt, 806) < 0.6) continue; // trampled flat on the line
        const B = bases[off < -hw * 0.5 ? 0 : off > hw * 0.5 ? 2 : 1] || bases[1];
        const du = off - (off < -hw * 0.5 ? -(hw + 3) : off > hw * 0.5 ? hw + 3 : 0), dv = H1(salt, 802);
        const x = B.x + B.ux * du + B.vx * dv, y = B.y + B.uy * du + B.vy * dv;
        if (y > cy || x < -20 || x > sc.W + 20) continue;
        const k = B.k, h2 = H1(salt, 803);
        if (t === 'grass' || t === 'woods' || (t === 'dirt' && !on)) {
          // a tuft: three to five blades fanning out
          const L = (0.05 + h2 * 0.09) * k, n = 3 + Math.floor(H1(salt, 804) * 3);
          const path = h2 < 0.4 ? P.d : h2 < 0.8 ? P.m : h2 < 0.93 ? P.l : P.y;
          for (let q = 0; q < n; q++) {
            const lean = (q / (n - 1) - 0.5) * L * 0.7 + (H1(salt + q, 805) - 0.5) * L * 0.3, bx = x + (q - n / 2) * 0.012 * k;
            path.moveTo(bx, y); path.quadraticCurveTo(bx + lean * 0.3, y - L * 0.6, bx + lean, y - L * (0.75 + 0.25 * H1(salt + q, 807)));
          }
        } else if (t !== 'paved') {
          // a clod or a stone, its shadow side
          const r = (0.02 + h2 * 0.035) * k, ry = r * clamp(Math.abs(B.vy) / Math.max(1, k) * 2.2, 0.3, 0.7);
          const pc = h2 < 0.5 ? P.c : P.cl;
          pc.moveTo(x + r, y); pc.ellipse(x, y, r, ry, 0, 0, TAU); // a new subpath, or it joins the last stone with a line
        }
      }
    }
    const g = th.rough;
    ctx.lineCap = 'round'; ctx.lineWidth = lw * (real ? 1 : 1.5);
    ctx.strokeStyle = shade(g, real ? -0.32 : -0.25); ctx.stroke(P.d);
    ctx.strokeStyle = shade(g, -0.1); ctx.stroke(P.m);
    ctx.strokeStyle = mix(g, '#f1edc0', 0.3); ctx.stroke(P.l);
    ctx.strokeStyle = mix(g, '#d9c26a', 0.5); ctx.stroke(P.y);
    const dirt = th.dirt;
    ctx.fillStyle = shade(dirt, -0.32); ctx.fill(P.c);
    ctx.fillStyle = mix(dirt, '#fff2d6', 0.3); ctx.fill(P.cl);
  }
}
