// The ground in the pixel style, drawn as pixel art at the art resolution rather than as
// textures scaled to fit: grass tufts and blades, clover clumps, thin bare spots, pebbles
// and roots on the trails, dark mud clods with water glinting in the ruts, and fallen leaves
// as flecks. Each mark is a few whole art pixels in 3-5 tones of its own material, seeded by
// where it lies on the course, so it stays put as the ground goes by (the side view moves
// in whole art pixels, so nothing crawls). Big areas stay flat colour: the patches and mown
// stripes underneath come from sideScenery.js and chaseScenery.js.

import { clamp, mix, rgbToHex } from '../util.js';
import { ramp, posterize } from './pixel.js';
import { lineAt } from './sideScenery.js';

const AUTUMN = ['#c8641e', '#d98b2b', '#b8452a', '#e2b13c', '#a8662a', '#c97a2c'];
const TRAILS = new Set(['dirt', 'woods', 'gravel', 'sand']);
const rnd = (i, salt) => {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(salt, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Pixels collected by colour and filled in one path each: (X, Y) are whole art pixels.
export class PxBatch {
  constructor() { this.m = new Map(); this.n = 0; }
  px(X, Y, col, w = 1, h = 1) { let r = this.m.get(col); if (!r) this.m.set(col, (r = [])); r.push(X, Y, w, h); this.n++; }
  // a: art pixels per unit of ctx's current transform
  draw(ctx, a) {
    for (const [col, r] of this.m) {
      ctx.fillStyle = col; ctx.beginPath();
      for (let i = 0; i < r.length; i += 4) ctx.rect(r[i] / a, r[i + 1] / a, r[i + 2] / a, r[i + 3] / a);
      ctx.fill();
    }
    this.m.clear(); this.n = 0;
  }
}

// The tones of each material, dark to light, taken from the scene palette's own ramps.
export function groundKit(theme) {
  const r = (h, n = 9, d, l) => ramp(h, n, d, l).map((p) => rgbToHex(...p));
  const g = r(theme.grass), ro = r(theme.rough), dt = r(theme.dirt), md = r(mix(theme.dirt, '#3e2b1d', 0.5), 7);
  return {
    grass: [g[1], g[2], g[3], g[6], g[7]],
    rough: [ro[1], ro[2], ro[3], ro[6], ro[7]],
    clover: r(mix(theme.rough, '#2f5a2a', 0.5), 5, 0.6, 0.4),
    dry: r(mix(theme.rough, '#c9c46a', 0.5), 5, 0.5, 0.4),
    dirt: [dt[1], dt[2], dt[4], dt[6], dt[7]],
    mud: [md[0], md[1], md[2], md[4]],
    water: [rgbToHex(...ramp(mix(theme.sky[1], '#59646e', 0.35), 3)[1]), rgbToHex(...ramp(mix(theme.sky[1], '#ffffff', 0.4), 3)[1])],
    stone: ['#4e5254', '#8e8e88', '#b9b7ae'],
    root: ['#33261c', '#54443a', '#7a6650'],
    flower: '#f2efe2',
  };
}

// stamps: [dx, dy, tone] from the anchor (the foot of the mark)
const BLADES = [
  [[0, 0, 1], [0, -1, 3]],
  [[0, 0, 0], [1, 0, 1], [1, -1, 3], [0, -1, 2]],
  [[-1, 0, 1], [0, 0, 0], [1, 0, 1], [-1, -1, 2], [0, -1, 3], [1, -1, 2], [0, -2, 4]],
  [[0, 0, 1], [-1, -1, 2], [1, -1, 3]],
  [[0, 0, 0], [0, -1, 1], [1, -2, 3], [-1, -1, 2]],
];
const CLOVER = [[-1, 0, 1], [0, 0, 0], [1, 0, 1], [-1, -1, 2], [0, -1, 3], [1, -1, 2], [2, 0, 1]];
const put = (B, X, Y, pat, tones) => { for (const [dx, dy, t] of pat) B.px(X + dx, Y + dy, tones[t]); };

// One mark of a material at art pixel (X, Y); u, v in [0, 1) choose its shape; big = near.
function mark(B, K, kind, X, Y, u, v, big) {
  switch (kind) {
    case 'grass': case 'rough': {
      const T = K[kind];
      if (!big) { B.px(X, Y, T[u < 0.6 ? 1 : 3]); if (u > 0.8) B.px(X, Y - 1, T[4]); return; }
      put(B, X, Y, BLADES[Math.floor(u * BLADES.length)], T);
      return;
    }
    case 'clover': {
      put(B, X, Y, CLOVER, K.clover);
      if (v < 0.3) B.px(X, Y - 2, K.flower);
      return;
    }
    case 'dry': {
      B.px(X, Y, K.dry[2]); B.px(X + 1, Y - 1, K.dry[3]); if (big) B.px(X - 1, Y, K.dry[1]);
      return;
    }
    case 'bare': { // a thin spot: earth showing through
      const n = 2 + Math.floor(u * (big ? 4 : 2));
      B.px(X, Y, K.dirt[3], n, 1); if (big) B.px(X + 1, Y + 1, K.dirt[2], Math.max(1, n - 2), 1);
      return;
    }
    case 'earth': B.px(X, Y, K.dirt[u < 0.5 ? 1 : 3], u < 0.3 && big ? 2 : 1, 1); return;
    case 'earthD': B.px(X, Y, K.dirt[u < 0.6 ? 1 : 0], big && u < 0.5 ? 2 : 1, 1); return; // damp
    case 'earthL': B.px(X, Y, K.dirt[u < 0.7 ? 3 : 4], big && u < 0.5 ? 2 : 1, 1); if (big && v < 0.3) B.px(X + 1, Y - 1, K.dirt[4]); return; // dry
    case 'pebble': {
      const S = K.stone;
      if (big && u < 0.5) { B.px(X, Y, S[1], 2, 1); B.px(X, Y - 1, S[2]); B.px(X, Y + 1, S[0], 2, 1); } else { B.px(X, Y, S[u < 0.75 ? 1 : 2]); if (big) B.px(X, Y + 1, S[0]); }
      return;
    }
    case 'root': {
      const n = 3 + Math.floor(u * 4);
      B.px(X, Y, K.root[0], n, 1); B.px(X + 1, Y - 1, K.root[2], Math.max(1, n - 3), 1);
      return;
    }
    case 'mud': {
      const M = K.mud;
      if (big) { B.px(X, Y, M[0], 2, 1); B.px(X, Y - 1, M[2]); B.px(X + 1, Y - 1, M[1]); } else B.px(X, Y, M[u < 0.5 ? 0 : 2]);
      return;
    }
    case 'water': { // water lying in a rut: a dark edge and the sky in it
      const n = 1 + Math.floor(u * (big ? 3 : 2));
      B.px(X, Y, K.water[1], n, 1); B.px(X - 1, Y + 1, K.water[0], n + 1, 1);
      return;
    }
    case 'leaf': {
      const c = AUTUMN[Math.floor(u * AUTUMN.length)];
      B.px(X, Y, c, big && v < 0.5 ? 2 : 1, 1);
      return;
    }
  }
}

// Patches: smooth noise over the ground (s along the course, l across it, in metres), so
// marks gather in clumps, drifts and worn patches rather than lying evenly like static.
const vn2 = (x, y, salt) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const h = (i, j) => rnd(i * 7919 + j * 104729, salt);
  const a = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * sx, b = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * sx;
  return a + (b - a) * sy;
};
const patch = (s, l, salt) => vn2(s / 3.2, l / 1.4, salt);

// what lies on grass beside the course (open ground or the woods): null for nothing here
function fieldKind(r, s, l, woods, leaves) {
  if (woods) {
    const pl = patch(s, l, 21);
    if (leaves && r < 0.1 + pl * 0.75) return 'leaf'; // drifts of leaves
    if (r > 0.97) return 'root';
    return r < 0.9 - pl * 0.4 ? 'rough' : 'earthL';
  }
  const pc = patch(s, l, 22), pd = patch(s, l, 23);
  if (leaves && r < 0.06) return 'leaf';
  if (pc > 0.62 && r < 0.25 + (pc - 0.62) * 2) return 'clover'; // a clover clump
  if (pd > 0.66 && r < 0.2 + (pd - 0.66) * 2) return r < 0.15 ? 'bare' : 'dry'; // a dry, thin patch
  return r < 0.94 ? 'rough' : 'dry';
}
// how thick marks lie here (0..1): thin in some places, dense in others
const thick = (s, l) => 0.35 + patch(s, l, 24) * 0.9;

// what lies on the course: t its terrain; onLine on the worn running line; edge near the side
function courseKind(t, r, s, l, onLine, edge, mud, wet, leaves) {
  if (t === 'mud' || (onLine && mud > 0.45)) { // churned clods, and water lying in the ruts
    if (r < 0.55) return 'mud';
    return r < 0.55 + clamp(wet, 0, 1) * 0.2 && patch(s, l * 2, 26) > 0.5 ? 'water' : 'earthD';
  }
  const pz = patch(s, l, 25);
  const earth = pz < 0.45 ? 'earthD' : 'earthL';
  if (t === 'grass') return onLine ? (r < 0.4 ? earth : r < 0.44 ? 'pebble' : null) : r < 0.8 ? 'grass' : r < 0.9 ? 'clover' : 'dry';
  if (t === 'woods') {
    if (leaves && r < 0.08 + patch(s, l, 21) * 0.4) return 'leaf';
    if (edge && r > 0.9) return 'root';
    return r < 0.97 ? earth : 'pebble';
  }
  if (TRAILS.has(t)) return r < (pz > 0.6 ? 0.55 : 0.94) ? earth : 'pebble'; // stones lie in stony stretches
  return null;
}

// --- the side view ------------------------------------------------------------------------
// The field either side of the course, from the bottom of the screen to the far edge.
export function pxFieldSide(sc, ctx, s0, s1) {
  const K = (sc.gk ||= groundKit(sc.theme)), a = sc.dpr, tr = sc.track, D = tr.D, top = sc.topDepth;
  const B = new PxBatch(), leaves = !!sc.theme.leaves, snow = clamp(sc.race.weather?.state()?.snow || 0, 0, 1);
  for (let m = Math.floor(s0); m < s1; m++) {
    const sm = clamp(m, 0, D), w = tr.widthAt(sm), woods = sc.inWoods(sm);
    const yTop = Math.min(sc.gy(m) - top * sc.dpm, sc.farTreeBase + 2) * a;
    const lNear = -Math.ceil((sc.H - sc.gy(m)) / sc.dpm) - 1;
    for (let c = lNear * 2; c < top * 2; c++) {
      const l = c / 2;
      if (l > -0.5 && l < w + 0.4) continue;
      const key = m * 4099 + c, far = l > 0 ? clamp((l - w) / (top - w + 1), 0, 1) : 0;
      const s = m + rnd(key, 2), ll = l + rnd(key, 3) * 0.5;
      if (rnd(key, 1) > (woods ? 0.7 : 0.6) * thick(s, ll) * (1 - far * 0.75) * (1 - snow * 0.8)) continue;
      const X = Math.round(sc.sx(s) * a), Y = Math.round(sc.ly(s, ll) * a);
      if (Y < yTop + 1) continue;
      const kind = fieldKind(rnd(key, 4), s, ll, woods, leaves);
      if (kind) mark(B, K, kind, X, Y, rnd(key, 5), rnd(key, 6), far < 0.45);
    }
  }
  B.draw(ctx, a);
}

// The course surface between a and b: tufts beside the running line, the line itself worn to
// earth or churned to mud, pebbles, roots and leaves on the trails.
export function pxCourseSide(sc, ctx, a0, b0) {
  const K = (sc.gk ||= groundKit(sc.theme)), a = sc.dpr, tr = sc.track, D = tr.D;
  const st = sc.race.weather?.state();
  const wet = clamp((tr.wet || 0) + (st ? st.rain * 0.6 : sc.wet ? 0.4 : 0), 0, 1), leaves = !!sc.theme.leaves;
  const B = new PxBatch();
  for (let m = Math.floor(a0); m < b0; m++) {
    const sm = clamp(m, 0, D), i = tr.idx(sm), t = tr.terr[i];
    if (t === 'paved' || t === 'track') continue;
    const w = tr.widthAt(sm), ln = lineAt(tr, m, w, i), lc = ln.lc, hw = Math.min(w * 0.5, 0.9 + w * 0.04), mud = ln.mud + wet * 0.3, firm = ln.firm + wet * 0.3;
    for (let c = 0; c < w * 3; c++) {
      const key = m * 7919 + c, l = (c + rnd(key, 3)) / 3;
      const s = m + rnd(key, 2);
      if (rnd(key, 1) > 0.55 * thick(s, l) * (1 - (st?.snow || 0) * 0.6)) continue;
      const onLine = Math.abs(l - lc) < hw * 1.15, edge = l < 0.5 || l > w - 0.5;
      const kind = courseKind(t, rnd(key, 4), s, l, onLine, edge, onLine ? mud : firm, wet, leaves);
      if (!kind) continue;
      mark(B, K, kind, Math.round(sc.sx(s) * a), Math.round(sc.ly(s, l) * a), rnd(key, 5), rnd(key, 6), true);
    }
  }
  B.draw(ctx, a);
}

// --- the behind view ----------------------------------------------------------------------
// One strip of ground near the camera (scn: the ChaseScenery; x: its art-resolution layer;
// a, b: the course samples at either end; o: the strip's options). Marks are seeded by metre
// and slot, and more slots open as the ground comes nearer, so marks never jump about: a
// strip just gains detail as it approaches.
export function pxChaseStrip(scn, x, a, b, o, fade, reach) {
  const sc = scn.sc, K = (sc.gk ||= groundKit(sc.theme)), q = scn.lq, W = sc.W * q;
  // the layer ends at the bottom of the view: marks below it (under the console) aren't made
  const Hl = (scn.layer ? scn.layer.height : Infinity) + 3;
  const terr = a.terr, wet = scn.wxs ? Math.max(0, scn.wxs.wet) + scn.wxs.rain * 0.3 : 0, mud = a.mud + (terr === 'grass' ? wet * 0.4 : 0), rut = (a.rut ?? a.mud) + (terr === 'grass' ? wet * 0.4 : 0);
  const leaves = !!sc.theme.leaves, B = new PxBatch(), snow = clamp(scn.wxs ? scn.wxs.snow : 0, 0, 1);
  for (let m = Math.ceil(a.s); m < b.s; m++) {
    for (const [zone, off, half] of [[0, 0, a.hw], [-1, -(a.hw + reach / 2), reach / 2], [1, a.hw + reach / 2, reach / 2]]) {
      const Bs = scn.basis(m, off); if (!Bs) continue;
      const ppa = Bs.k * q, n = Math.min(Math.round(Math.min(60, (ppa * ppa) / 40) * half * 2), 400);
      // close to the camera one straight-line map can't reach across the whole zone: each
      // metre across gets its own
      const cells = Bs.d < half * 4 ? new Map() : null;
      if (!cells && Math.min(Bs.y - Math.abs(Bs.uy) * half, Bs.y - Math.abs(Bs.uy) * half + Bs.vy) * q > Hl) continue; // all of it below the view
      for (let j = 0; j < n; j++) {
        const key = m * 9973 + j * 7 + zone * 3 + 11, u = (rnd(key, 1) * 2 - 1) * half, v = rnd(key, 2);
        let Bc = Bs, du = u;
        if (cells) {
          const c0 = Math.round(off + u);
          if (!cells.has(c0)) cells.set(c0, scn.basis(m, c0));
          Bc = cells.get(c0); du = off + u - c0;
          if (!Bc) continue;
        }
        const X = Math.round((Bc.x + Bc.ux * du + Bc.vx * v) * q), Y = Math.round((Bc.y + Bc.uy * du + Bc.vy * v) * q);
        if (X < -3 || X > W + 3 || Y > Hl) continue;
        const r = rnd(key, 3), s = m + v, l = off + u;
        if (rnd(key, 6) > thick(s, l) * (1 - snow * (zone ? 0.92 : 0.6))) continue; // snow lying covers most of it
        const kind = zone ? fieldKind(r, s, l, o.woods, leaves) : terr === 'paved' || terr === 'track' ? null
          : courseKind(terr, r, s, l, Math.abs(u) < a.hw * 0.4, Math.abs(u) > a.hw * 0.7, (Math.abs(u) < a.hw * 0.4 ? rut : mud) > 0.6 ? 1 : 0, wet, leaves);
        if (!kind) continue;
        mark(B, K, kind, X, Y, rnd(key, 4), rnd(key, 5), ppa > 14);
      }
    }
  }
  x.globalAlpha = fade; B.draw(x, q); x.globalAlpha = 1;
}

// --- sky and distance -----------------------------------------------------------------------
// A gradient as n flat bands (stops: [t, colour] from y0 to y1), filling rows top..bottom.
// Band edges fall on whole art pixels (a: art pixels per unit).
export function bandFill(ctx, stops, y0, y1, W, n, top, bottom, a = 1 / 3) {
  const at = (t) => { let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++; const [ta, ca] = stops[i], [tb, cb] = stops[i + 1]; return mix(ca, cb, clamp((t - ta) / Math.max(1e-6, tb - ta), 0, 1)); };
  const snap = (y) => Math.round(y * a) / a;
  let prev = snap(top);
  for (let k = 0; k <= n; k++) {
    const yb = k === n ? bottom : snap(clamp(y0 + ((k + 0.5) / n) * (y1 - y0), top, bottom));
    if (yb > prev) { ctx.fillStyle = at(k / n); ctx.fillRect(0, prev, W, yb - prev); }
    prev = Math.max(prev, yb);
  }
}

// The scene's painted tiles as flat colour with hard edges: the backdrop in a few flat tones,
// and (flattenFar, when they're made) clouds in three tones with a stepped fringe and the far
// tree line.
export function flattenScene(backTile) {
  posterize(backTile, 6);
}
export function flattenFar(sc) {
  posterize(sc.cloudTile, 3, { alpha: [0, 0.5, 1] });
  posterize(sc.farTreeTile, 3);
}
// a patch tile faded out toward its rim, so its flat-colour shape is rounded, never the tile's box
function rim(c) {
  const x = c.getContext('2d'), w = c.width, h = c.height;
  x.save(); x.globalCompositeOperation = 'destination-in'; x.translate(w / 2, h / 2); x.scale(w / 2, h / 2);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, '#000'); g.addColorStop(0.45, '#000'); g.addColorStop(0.95, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
  return c;
}
// and the side view's (sideScenery.js): clouds, the middle tree line, the canopy, and the
// patches and shadows laid on the ground
export function flattenSide(S) {
  if (!S) return;
  posterize(S.clouds, 3, { alpha: [0, 0.5, 1] });
  posterize(S.mid, 4);
  if (S.canopy) posterize(S.canopy, 6);
  for (const k in S.blobs) S.blobs[k].forEach((c) => posterize(rim(c), 1, { alpha: [0, 0.2, 0.4] }));
  S.litter = null; // leaves lie as pixel flecks instead (pxFieldSide)
  S.shadow?.forEach((c) => posterize(c, 1, { alpha: [0, 0.15, 0.3] }));
  S.soil?.forEach((c) => posterize(rim(c), 1, { alpha: [0, 0.2, 0.35] }));
}
