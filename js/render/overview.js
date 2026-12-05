// Course map and elevation profile, for the race HUD and the course atlas.

import { clamp, mix } from '../util.js';
import { TERRAIN } from '../data/courses.js';

const TAU = Math.PI * 2;

export function setupCanvas(cv) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, W, H };
}

export function smoothPath(pts, seg = 10) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < seg; k++) {
      const t = k / seg, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  const cum = [0];
  for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, cum, len: cum[cum.length - 1] };
}

export function pointAt(path, frac) {
  const d = clamp(frac, 0, 1) * path.len;
  let lo = 0, hi = path.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (path.cum[m] < d) lo = m; else hi = m; }
  const t = (d - path.cum[lo]) / ((path.cum[hi] - path.cum[lo]) || 1);
  return [path.pts[lo][0] + (path.pts[hi][0] - path.pts[lo][0]) * t, path.pts[lo][1] + (path.pts[hi][1] - path.pts[lo][1]) * t];
}

const pathCache = new WeakMap();
export function coursePath(course) {
  if (!pathCache.has(course)) pathCache.set(course, smoothPath(course.map));
  return pathCache.get(course);
}

const SURF = { grass: '#6f9a45', dirt: '#b38a5c', woods: '#556b3a', mud: '#5b4330', paved: '#8a8a8a', gravel: '#a39a8a', sand: '#d8c39a' };

// elevation at a lap distance, from the course's keypoints
function elevAt(course, s) {
  const e = course.elev;
  for (let k = 0; k < e.length - 1; k++) if (s >= e[k][0] && s <= e[k + 1][0]) { const t = (s - e[k][0]) / ((e[k + 1][0] - e[k][0]) || 1); const u = t * t * (3 - 2 * t); return e[k][1] + (e[k + 1][1] - e[k][1]) * (t * 0.35 + u * 0.65); }
  return e[e.length - 1][1];
}
const terrAt = (course, s) => (course.s.find((x) => s >= x[0] && s < x[1]) || course.s[course.s.length - 1])[3];

// A height field over the map for contours and hill shading. Where a course carries a
// real elevation grid (course.grid: { n, x0, y0, x1, y1, z: [...] } in map units) that is
// used; otherwise heights spread out from the course line itself (inverse distance).
// The field covers whatever part of the map the canvas shows (dom: [x0, y0, x1, y1] in map
// units), so wide thumbnails get terrain right to their edges rather than a square of it.
const fieldCache = new WeakMap();
function heightField(course, dom = [-8, -8, 108, 108]) {
  const [x0, y0, x1, y1] = [Math.floor(dom[0]), Math.floor(dom[1]), Math.ceil(dom[2]), Math.ceil(dom[3])], key = `${x0},${y0},${x1},${y1}`;
  let per = fieldCache.get(course); if (!per) fieldCache.set(course, (per = new Map()));
  if (per.has(key)) return per.get(key);
  const path = coursePath(course);
  const GX = clamp(Math.round((56 * (x1 - x0)) / 116), 24, 160), GY = clamp(Math.round((56 * (y1 - y0)) / 116), 24, 160);
  const z = new Float32Array(GX * GY);
  const g = course.grid;
  if (g && g.z && g.n) {
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      const x = x0 + ((x1 - x0) * i) / (GX - 1), y = y0 + ((y1 - y0) * j) / (GY - 1);
      const u = clamp(((x - g.x0) / (g.x1 - g.x0)) * (g.n - 1), 0, g.n - 1.001), v = clamp(((y - g.y0) / (g.y1 - g.y0)) * (g.n - 1), 0, g.n - 1.001);
      const iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv, Z = (a, b) => g.z[b * g.n + a];
      z[j * GX + i] = (Z(iu, iv) * (1 - fu) + Z(iu + 1, iv) * fu) * (1 - fv) + (Z(iu, iv + 1) * (1 - fu) + Z(iu + 1, iv + 1) * fu) * fv;
    }
  } else {
    const smp = [];
    for (let k = 0; k < 160; k++) { const f = k / 160, [x, y] = pointAt(path, f); smp.push([x, y, elevAt(course, f * course.lap)]); }
    let lo = Infinity; for (const q of smp) lo = Math.min(lo, q[2]);
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      const x = x0 + ((x1 - x0) * i) / (GX - 1), y = y0 + ((y1 - y0) * j) / (GY - 1);
      let ws = 0, zs = 0, dmin = Infinity;
      for (const q of smp) { const d2 = (q[0] - x) ** 2 + (q[1] - y) ** 2 + 4; const w = 1 / (d2 * d2); ws += w; zs += w * q[2]; dmin = Math.min(dmin, d2); }
      // far from the course, settle towards the lowest ground rather than inventing hills
      const far = clamp((Math.sqrt(dmin) - 10) / 30, 0, 1);
      z[j * GX + i] = (zs / ws) * (1 - far * 0.6) + lo * far * 0.6;
    }
  }
  // the lowest and highest ground near the course (not the far corners of a wide canvas)
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
    const x = x0 + ((x1 - x0) * i) / (GX - 1), y = y0 + ((y1 - y0) * j) / (GY - 1);
    if (x < -8 || x > 108 || y < -8 || y > 108) continue;
    lo = Math.min(lo, z[j * GX + i]); hi = Math.max(hi, z[j * GX + i]);
  }
  if (!(hi >= lo)) for (const v of z) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const out = { z, lo, hi, x0, x1, y0, y1, GX, GY };
  per.set(key, out);
  return out;
}

// marching squares: line segments where the field crosses level c
function contour(F, c, emit) {
  const { z, GX, GY } = F;
  for (let j = 0; j < GY - 1; j++) for (let i = 0; i < GX - 1; i++) {
    const a = z[j * GX + i], b = z[j * GX + i + 1], d = z[(j + 1) * GX + i], e = z[(j + 1) * GX + i + 1];
    const pts = [];
    const edge = (p, q, x0, y0, x1, y1) => { if ((p < c) !== (q < c)) { const t = (c - p) / (q - p); pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]); } };
    edge(a, b, i, j, i + 1, j); edge(b, e, i + 1, j, i + 1, j + 1); edge(d, e, i, j + 1, i + 1, j + 1); edge(a, d, i, j, i, j + 1);
    if (pts.length >= 2) emit(pts[0], pts[1]);
    if (pts.length === 4) emit(pts[2], pts[3]);
  }
}

const OPEN = '#f2e7a6', FOREST = '#cfe3b4', THICK = '#9fc98a', WATER = '#8fc6e6', MAG = '#c2186b';

// --- the stadium, for track venues ---------------------------------------------------
// The oval in map units (course.map): straights 48.08 long, bends of radius 20.96 about
// (25.96, 50) and (74.04, 50), so 1 m = 0.5697 units. Lap position 0 is the finish line at
// the end of the home straight (bottom right); the race runs anticlockwise from there:
// turn one, back straight (top), turn two, home straight. `off` is metres-in-map-units
// outward from the measured line. Returns [x, y, nx, ny] with the outward normal.
const OV = { k: 48.08 / 84.39, r: 20.96, cx0: 25.96, cx1: 74.04, cy: 50, bend: 115.61, str: 84.39 };
export function ovalAt(pos, off = 0) {
  const p = ((pos % 400) + 400) % 400, R = OV.r + off;
  if (p < OV.bend) { const t = Math.PI / 2 - Math.PI * (p / OV.bend); return [OV.cx1 + Math.cos(t) * R, OV.cy + Math.sin(t) * R, Math.cos(t), Math.sin(t)]; }
  if (p < 200) { const t = (p - OV.bend) / OV.str; return [OV.cx1 - (OV.cx1 - OV.cx0) * t, OV.cy - R, 0, -1]; }
  if (p < 200 + OV.bend) { const t = -Math.PI / 2 - Math.PI * ((p - 200) / OV.bend); return [OV.cx0 + Math.cos(t) * R, OV.cy + Math.sin(t) * R, Math.cos(t), Math.sin(t)]; }
  const t = (p - 200 - OV.bend) / OV.str; return [OV.cx0 + (OV.cx1 - OV.cx0) * t, OV.cy + R, 0, 1];
}

// A stadium from above: the oval in its surface colour with lane lines, the infield, and
// the stands from course.stands ([p0, p1, depth, height] in lap metres). Framed on the oval,
// with the stands running off the edges of a small canvas.
function paintStadium(ctx, W, H, course, opts) {
  const mini = !!opts.race, k = OV.k, inner = -0.3 * k, outer = inner + 9.76 * k, apron = outer + 2.2 * k;
  const m = mini ? 1.5 : 6;
  const bx0 = OV.cx0 - OV.r - apron - m, bx1 = OV.cx1 + OV.r + apron + m, by0 = OV.cy - OV.r - apron - m, by1 = OV.cy + OV.r + apron + m;
  const pad = mini ? 2 : 0, sc = Math.min((W - pad * 2) / (bx1 - bx0), (H - pad * 2) / (by1 - by0));
  const ox = W / 2 - ((bx0 + bx1) / 2) * sc, oy = H / 2 - ((by0 + by1) / 2) * sc;
  const P = (p) => [ox + p[0] * sc, oy + p[1] * sc];
  const ring = (off) => { ctx.beginPath(); for (let i = 0; i < 200; i++) { const [x, y] = P(ovalAt(i * 2, off)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); };
  const band = (p0, p1, o0, o1) => {
    const n = Math.max(2, Math.ceil((p1 - p0) / 4)); ctx.beginPath();
    for (let i = 0; i <= n; i++) { const [x, y] = P(ovalAt(p0 + ((p1 - p0) * i) / n, o0)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    for (let i = n; i >= 0; i--) { const [x, y] = P(ovalAt(p0 + ((p1 - p0) * i) / n, o1)); ctx.lineTo(x, y); }
    ctx.closePath();
  };
  const grass = course.theme?.grass || '#4f8a3c';
  if (!mini) { ctx.fillStyle = mix(grass, '#d9d6cb', 0.72); ctx.fillRect(0, 0, W, H); }
  // stands: concrete tiers, darker the higher they rise, with a line per few rows and a roof edge
  for (const [p0, p1, depth, height] of course.stands || []) {
    const o0 = apron + 1.5 * k, o1 = o0 + depth * k;
    band(p0, p1, o0, o1); ctx.fillStyle = mix('#8b9098', '#4d535c', clamp((height - 10) / 14, 0, 1)); ctx.fill();
    if (!mini) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 0.8;
      for (let d = 3; d < depth - 1; d += 3) { band(p0 + 0.01, p1 - 0.01, o0 + d * k, o0 + d * k); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.2; band(p0, p1, o0, o1); ctx.stroke();
    }
  }
  // apron, track, infield
  if (!mini) { ring(apron); ctx.fillStyle = '#e7e4da'; ctx.fill(); }
  ring(outer); ctx.fillStyle = course.surface || '#a8452f'; ctx.fill();
  ring(inner); ctx.fillStyle = grass; ctx.fill();
  if (!mini) {
    ctx.save(); ring(inner); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let x = OV.cx0 - OV.r, i = 0; x < OV.cx1 + OV.r; x += 6, i++) if (i % 2) { const [a] = P([x, 0]); ctx.fillRect(a, 0, 6 * sc, H); }
    ctx.restore();
  }
  // lane lines: all eight lanes when there is room, else just the edges
  const laneW = 1.22 * k * sc;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = mini ? 0.7 : 1;
  ring(inner); ctx.stroke(); ring(outer); ctx.stroke();
  if (laneW >= 1 && !mini) { ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = clamp(laneW * 0.35, 0.5, 0.8); for (let i = 1; i < 8; i++) { ring(inner + i * 1.22 * k); ctx.stroke(); } }
  // the finish line
  const [fx0, fy0] = P(ovalAt(0, inner)), [fx1, fy1] = P(ovalAt(0, outer));
  ctx.strokeStyle = '#fff'; ctx.lineWidth = mini ? 1.4 : 2; ctx.beginPath(); ctx.moveTo(fx0, fy0); ctx.lineTo(fx1, fy1); ctx.stroke();
  return { P, at: (pos, l = 0.6) => P(ovalAt(pos, inner + clamp(l, 0, 9.76) * k)) };
}

// The static part of a map: ground, vegetation, contours, the course and its symbols.
function paintBase(ctx, W, H, course, opts) {
  if (course.track) return paintStadium(ctx, W, H, course, opts);
  const path = coursePath(course), full = !!opts.labels, mini = !!opts.race;
  const pad = mini ? 6 : 10, sc = Math.min((W - pad * 2) / 100, (H - pad * 2) / 100);
  const ox = (W - sc * 100) / 2, oy = (H - sc * 100) / 2;
  const P = (p) => [ox + p[0] * sc, oy + p[1] * sc];
  const at = (s) => P(pointAt(path, (((s % course.lap) + course.lap) % course.lap) / course.lap));
  const line = (s0, s1, n = 40) => { ctx.beginPath(); for (let k = 0; k <= n; k++) { const [x, y] = at(s0 + ((s1 - s0) * k) / n); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (!mini) {
    // ground: runnable forest, with open land and thicker wood along the course
    ctx.fillStyle = FOREST; ctx.fillRect(0, 0, W, H);
    for (const x of course.s) {
      const t = x[3], open = t === 'grass' || t === 'sand' || t === 'paved' || (t === 'mud' && x[4] > 6);
      ctx.strokeStyle = open ? OPEN : t === 'woods' ? THICK : '#e4e7b0';
      ctx.lineWidth = (open ? Math.max(14, x[4] * 0.9) : 9) * sc * (full ? 1 : 1.2);
      line(x[0], x[1]); ctx.stroke();
    }
    for (const f of course.features || []) if (f.type === 'water') { const [x, y] = at(f.at + (f.len || 15) / 2); ctx.fillStyle = WATER; ctx.beginPath(); ctx.ellipse(x, y, 3.2 * sc, 2.2 * sc, 0, 0, TAU); ctx.fill(); }
    // hill shading and contours
    const F = heightField(course, [-ox / sc - 2, -oy / sc - 2, (W - ox) / sc + 2, (H - oy) / sc + 2]), range = F.hi - F.lo, { GX, GY } = F;
    if (range > 2) {
      const cw = F.x1 - F.x0, ch = F.y1 - F.y0, toX = (i) => ox + (F.x0 + (cw * i) / (GX - 1)) * sc, toY = (j) => oy + (F.y0 + (ch * j) / (GY - 1)) * sc;
      // hill shading at twice the field's resolution (bilinear heights), light from the
      // north-west; flat ground is left untouched and shadows stay light and warm
      const K = 2, SX = (GX - 1) * K + 1, SY = (GY - 1) * K + 1;
      const shade = document.createElement('canvas'); shade.width = SX; shade.height = SY;
      const sx = shade.getContext('2d'), img = sx.createImageData(SX, SY);
      const mpu = course.lap / coursePath(course).len, cx = (cw / (SX - 1)) * mpu, cy = (ch / (SY - 1)) * mpu, ex = clamp(40 / range, 3, 12);
      const zb = (u, v) => {
        u = clamp(u / K, 0, GX - 1.001); v = clamp(v / K, 0, GY - 1.001);
        const iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv, Z = (a, b) => F.z[b * GX + a];
        return (Z(iu, iv) * (1 - fu) + Z(iu + 1, iv) * fu) * (1 - fv) + (Z(iu, iv + 1) * (1 - fu) + Z(iu + 1, iv + 1) * fu) * fv;
      };
      for (let j = 0; j < SY; j++) for (let i = 0; i < SX; i++) {
        const dx = ((zb(i + 1, j) - zb(i - 1, j)) / (2 * cx)) * ex, dy = ((zb(i, j + 1) - zb(i, j - 1)) / (2 * cy)) * ex;
        const lit = clamp((dx * 0.7 + dy * 0.7 + 1) / Math.sqrt(dx * dx + dy * dy + 1) - 1, -0.45, 0.4);
        const o = (j * SX + i) * 4;
        if (lit > 0) { img.data[o] = 255; img.data[o + 1] = 252; img.data[o + 2] = 238; img.data[o + 3] = lit * (full ? 150 : 120); }
        else { img.data[o] = 96; img.data[o + 1] = 92; img.data[o + 2] = 52; img.data[o + 3] = -lit * (full ? 95 : 75); }
      }
      sx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true; ctx.drawImage(shade, toX(0), toY(0), toX(GX - 1) - toX(0), toY(GY - 1) - toY(0));
      const step = [1, 2, 2.5, 5, 10, 20, 25, 50].find((v) => range / v <= (full ? 9 : 6)) || 50;
      for (let c = Math.ceil(F.lo / step) * step, n = 0; c <= F.hi; c += step, n++) {
        const index = Math.round(c / step) % 5 === 0;
        ctx.strokeStyle = 'rgba(176,104,48,' + (index ? 0.75 : 0.5) + ')'; ctx.lineWidth = (index ? 1.4 : 0.8) * (full ? 1 : 0.8);
        ctx.beginPath();
        contour(F, c, (a, b) => { ctx.moveTo(toX(a[0]), toY(a[1])); ctx.lineTo(toX(b[0]), toY(b[1])); });
        ctx.stroke();
      }
    }
  }
  // the course: a magenta overprint, as on an orienteering map
  const thick = full ? 3.2 : mini ? 2.6 : 2.4;
  ctx.strokeStyle = mini ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.9)'; ctx.lineWidth = thick + (mini ? 2.5 : 3);
  line(0, course.lap, 220); ctx.stroke();
  for (const x of course.s) {
    ctx.strokeStyle = mini ? (SURF[x[3]] || '#9ab') : MAG; ctx.lineWidth = thick;
    if (!mini && (x[3] === 'paved' || x[3] === 'gravel')) ctx.setLineDash([thick * 1.6, thick * 1.1]);
    line(x[0], x[1]); ctx.stroke(); ctx.setLineDash([]);
  }
  // bridges
  for (const f of course.features || []) if (f.type === 'bridge' && !mini) {
    const a = f.at - (f.len || 20) / 2, b = f.at + (f.len || 20) / 2;
    const [x0, y0] = at(a), [x1, y1] = at(b), L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L, o = thick + 2.5;
    ctx.strokeStyle = '#222'; ctx.lineWidth = 1.4;
    for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x0 + nx * o * sgn, y0 + ny * o * sgn); ctx.lineTo(x1 + nx * o * sgn, y1 + ny * o * sgn); ctx.stroke(); }
  }
  // section boundaries (atlas): small nodes on the line, not white ticks that read as gaps
  if (full) {
    for (const x of course.s) {
      if (x[0] <= 0) continue;
      const [bx, by] = at(x[0]);
      ctx.fillStyle = MAG; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(bx, by, thick * 0.6 + 1.2, 0, TAU); ctx.fill(); ctx.stroke();
    }
  }
  // direction arrows: solid magenta heads with a fine white edge, so they read as arrows
  if (!mini) {
    const n = full ? 9 : 5;
    for (let k = 0; k < n; k++) {
      const s = ((k + 0.5) / n) * course.lap, [x, y] = at(s), [x2, y2] = at(s + 6), a = Math.atan2(y2 - y, x2 - x), r = full ? 7.5 : 5;
      const tip = [x + Math.cos(a) * r, y + Math.sin(a) * r];
      ctx.fillStyle = MAG; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(tip[0], tip[1]);
      ctx.lineTo(x - Math.cos(a - 0.62) * r * 0.9, y - Math.sin(a - 0.62) * r * 0.9);
      ctx.lineTo(x - Math.cos(a) * r * 0.35, y - Math.sin(a) * r * 0.35);
      ctx.lineTo(x - Math.cos(a + 0.62) * r * 0.9, y - Math.sin(a + 0.62) * r * 0.9);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  // km markers on the atlas
  const boxes = [];
  if (full) {
    ctx.font = '700 10px Barlow, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 1000; k < course.lap - 150; k += 1000) {
      const [x, y] = at(k);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = MAG; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y, 8, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = MAG; ctx.fillText(k / 1000 + 'K', x, y + 0.5);
      boxes.push([x - 9, y - 9, x + 9, y + 9]);
    }
  }
  // start (triangle, pointing the way) and finish (double circle)
  const [sx0, sy0] = at(0), [sx1, sy1] = at(12), a = Math.atan2(sy1 - sy0, sx1 - sx0), r = full ? 9 : mini ? 5 : 6.5;
  ctx.strokeStyle = mini ? '#fff' : MAG; ctx.lineWidth = full ? 2.2 : 1.8;
  ctx.beginPath(); for (let k = 0; k < 3; k++) { const t = a + (k * TAU) / 3; const px = sx0 + Math.cos(t) * r, py = sy0 + Math.sin(t) * r; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath(); ctx.stroke();
  if (!mini) for (const rr of [r * 0.55, r * 0.85]) { ctx.beginPath(); ctx.arc(sx0, sy0, rr, 0, TAU); ctx.stroke(); }
  boxes.push([sx0 - r, sy0 - r, sx0 + r, sy0 + r]);
  if (full) {
    const route = [];
    for (let k = 0, n = Math.ceil(path.len * 1.2); k <= n; k++) route.push(at((k / n) * course.lap));
    const clear = thick / 2 + 2.5;
    const hitsRoute = (b) => route.some(([x, y]) => x > b[0] - clear && x < b[2] + clear && y > b[1] - clear && y < b[3] + clear);
    const hitsBox = (b) => boxes.some((o) => !(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]));
    const inside = (b) => b[0] >= 2 && b[2] <= W - 2 && b[1] >= 2 && b[3] <= H - 2;
    // landmarks
    ctx.font = 'italic 600 11px Barlow, sans-serif'; ctx.textBaseline = 'middle';
    const kmu = course.lap / path.len;
    for (const lm of course.landmarks || []) {
      let mx, my;
      if (lm.at) [mx, my] = lm.at; else { const b = (lm.dir * Math.PI) / 180; mx = 50 + (Math.sin(b) * lm.dist) / kmu; my = 50 - (Math.cos(b) * lm.dist) / kmu; }
      const NAMES = { house: 'Manor house', stadium: 'Stadium', ctower: 'California Tower', london: 'City of London', arthur: "Arthur's Seat", barn: 'Farm', pits: 'Pit buildings', church: 'Church' };
      const name = lm.name || NAMES[lm.kind] || lm.kind;
      let [x, y] = P([mx, my]), off = false;
      if (x < 8 || x > W - 8 || y < 8 || y > H - 8) { off = true; x = clamp(x, 14, W - 14); y = clamp(y, 14, H - 14); }
      ctx.fillStyle = '#3b3b3b';
      if (off) { const ang = Math.atan2(P([mx, my])[1] - y, P([mx, my])[0] - x); ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.fill(); ctx.restore(); }
      else ctx.fillRect(x - 3.5, y - 3.5, 7, 7);
      // beside the symbol, on whichever side (or above, below) is clear
      const tw = ctx.measureText(name).width, right = x <= W * 0.6;
      const spots = [[right ? x + 9 : x - 9 - tw, y], [right ? x - 9 - tw : x + 9, y], [x - tw / 2, y - 13], [x - tw / 2, y + 13]].map(([tx, ty]) => ({ tx, ty, box: [tx - 2, ty - 8, tx + tw + 2, ty + 8] }));
      const sp = spots.find((o) => inside(o.box) && !hitsBox(o.box) && !hitsRoute(o.box)) || spots.find((o) => inside(o.box) && !hitsBox(o.box)) || spots[0];
      ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.strokeText(name, sp.tx, sp.ty); ctx.fillStyle = '#333'; ctx.fillText(name, sp.tx, sp.ty);
      boxes.push(sp.box, [x - 5, y - 5, x + 5, y + 5]);
    }
    // section names: try spots along the section and outward from the line on either side,
    // nearest first, and take the first that clears the route and every label already placed;
    // a name pushed well away from its section gets a leader line back to it
    ctx.font = '600 12px Barlow, sans-serif';
    const seen = new Set();
    for (const x of course.s) {
      if (seen.has(x[2])) continue;
      const tw = ctx.measureText(x[2]).width, len = x[1] - x[0];
      const cands = [];
      for (const d of [9, 14, 20, 28, 38, 50]) for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) for (const sgn of [1, -1]) {
        const s = x[0] + len * f, [cx, cy] = at(s), [qx, qy] = at(s + Math.min(8, len * 0.1));
        const L = Math.hypot(qx - cx, qy - cy) || 1, nx = (-(qy - cy) / L) * sgn, ny = ((qx - cx) / L) * sgn;
        const px = cx + nx * d, py = cy + ny * d;
        // anchor the label's near edge at the offset point, on the side the normal points to
        const bx = Math.abs(nx) < 0.35 ? px - tw / 2 : nx > 0 ? px : px - tw;
        const by = Math.abs(nx) < 0.35 ? py + ny * 7 : py;
        cands.push({ d, cx, cy, bx, by, box: [bx - 2, by - 8, bx + tw + 2, by + 8] });
      }
      const pick = cands.find((c) => inside(c.box) && !hitsBox(c.box) && !hitsRoute(c.box)) || cands.find((c) => c.d <= 14 && inside(c.box) && !hitsBox(c.box));
      if (!pick) continue;
      boxes.push(pick.box); seen.add(x[2]);
      if (pick.d > 20) {
        const ex = clamp(pick.cx, pick.box[0], pick.box[2]), ey = clamp(pick.cy, pick.box[1] + 3, pick.box[3] - 3), dl = Math.hypot(ex - pick.cx, ey - pick.cy) || 1;
        ctx.strokeStyle = 'rgba(40,40,40,0.55)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(pick.cx + ((ex - pick.cx) / dl) * (thick / 2 + 2), pick.cy + ((ey - pick.cy) / dl) * (thick / 2 + 2)); ctx.lineTo(ex, ey); ctx.stroke();
      }
      ctx.textAlign = 'left'; ctx.lineWidth = 4; ctx.strokeStyle = opts.labelHalo || 'rgba(255,255,255,0.92)'; ctx.strokeText(x[2], pick.bx, pick.by);
      ctx.fillStyle = opts.labelInk || '#1a1a1a'; ctx.fillText(x[2], pick.bx, pick.by);
    }
  }
  return P;
}

// Map: the course on an orienteering-style map; with a race, runners as dots on top.
export function drawMap(cv, course, opts = {}) {
  const { ctx, W, H } = setupCanvas(cv);
  const dpr = cv.width / Math.max(1, W);
  const key = `${course.id}|${W}|${H}|${dpr}|${!!opts.labels}|${!!opts.race}|${course.map.length}`;
  if (!cv._base || cv._base.key !== key) {
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const b = paintBase(x, W, H, course, opts);
    cv._base = typeof b === 'function' ? { key, c, P: b } : { key, c, ...b };
  }
  ctx.clearRect(0, 0, W, H);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(cv._base.c, 0, 0); ctx.restore();
  const P = cv._base.P, path = coursePath(course);
  if (opts.race) {
    const race = opts.race, tr = race.track, u = W < 100 ? 0.75 : 1;
    // on a track, runners sit in their lanes on the drawn oval
    const pos = cv._base.at ? (r) => cv._base.at(tr.lapPos(Math.max(0, r.s)), r.l) : (r) => P(pointAt(path, tr.lapPos(Math.max(0, r.s)) / course.lap));
    for (const r of race.runners) {
      if (r.done || r.s < 0 || r.isPlayer) continue;
      const [x, y] = pos(r);
      ctx.fillStyle = r.team?.colors[0] || '#fff';
      ctx.beginPath(); ctx.arc(x, y, (opts.highlightTeam && r.teamId === opts.highlightTeam ? 3.4 : 2.2) * u, 0, TAU); ctx.fill();
    }
    const L = race.order.find((r) => !r.done);
    if (L) { const [x, y] = pos(L); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.arc(x, y, 5 * u, 0, TAU); ctx.stroke(); }
    const pl = race.player;
    if (pl && !pl.done) { const [x, y] = pos(pl); ctx.fillStyle = '#e2231a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.arc(x, y, 5 * u, 0, TAU); ctx.fill(); ctx.stroke(); }
  }
}

// Elevation profile across the whole race (or one lap for the atlas). On a track there is
// nothing to profile, so the race console gets the lap strip instead.
export function drawProfile(cv, opts) {
  if (opts.race?.course?.track) return drawLapStrip(cv, opts);
  const { ctx, W, H } = setupCanvas(cv);
  ctx.clearRect(0, 0, W, H);
  const { track, race, course } = opts;
  const ink = opts.ink || '#fff', mute = opts.mute || 'rgba(255,255,255,0.55)';
  const top = opts.labels ? 22 : 6, bottom = opts.axis ? 18 : 4, strip = opts.axis ? 8 : 6;
  let elev, terr, D;
  if (track) { D = track.D; elev = (s) => track.elevAt(s); terr = (s) => track.terr[track.idx(s)]; }
  else {
    D = course.lap;
    const e = course.elev;
    elev = (s) => { for (let k = 0; k < e.length - 1; k++) if (s >= e[k][0] && s <= e[k + 1][0]) { const t = (s - e[k][0]) / (e[k + 1][0] - e[k][0]); const u = t * t * (3 - 2 * t); return e[k][1] + (e[k + 1][1] - e[k][1]) * (t * 0.35 + u * 0.65); } return e[e.length - 1][1]; };
    terr = (s) => { for (const x of course.s) if (s >= x[0] && s < x[1]) return x[3]; return 'grass'; };
  }
  let lo = Infinity, hi = -Infinity;
  for (let s = 0; s <= D; s += 10) { const v = elev(s); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  // at least 15 m of height, so a flat course is a low band rather than a hairline
  const span = Math.max(hi - lo, 15); lo -= (span - (hi - lo)) * 0.4;
  // metre axis on the left when asked for
  ctx.font = '600 11px Barlow, sans-serif';
  const yStep = [1, 2, 5, 10, 20, 25, 50, 100].find((v) => span / v <= 4) || 100;
  const yTicks = []; for (let v = Math.ceil(lo / yStep) * yStep; v <= lo + span + 0.01; v += yStep) yTicks.push(v);
  const ml = opts.axis ? Math.ceil(Math.max(20, ...yTicks.map((v) => ctx.measureText(`${v} m`).width))) + 8 : 0;
  const base = H - bottom - strip;
  const X = (s) => ml + (s / D) * (W - ml), Y = (e) => top + (base - top) * (1 - (e - lo) / span);
  if (opts.axis) {
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of yTicks) {
      const y = Y(v); if (y < top - 2 || y > base + 1) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.09)'; ctx.fillRect(ml, Math.round(y), W - ml, 1);
      ctx.fillStyle = mute; ctx.fillText(`${v} m`, ml - 6, y);
    }
  }
  // fill by surface down to a strip along the bottom that always shows the ground underfoot
  const step = Math.max(2, D / (W - ml));
  if (!opts.surface) {
    // one translucent shape (overlapping slivers would stripe it)
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.moveTo(X(0), base);
    for (let s = 0; s <= D; s += step) ctx.lineTo(X(s), Y(elev(s)));
    ctx.lineTo(X(D), Y(elev(D))); ctx.lineTo(X(D), base); ctx.closePath(); ctx.fill();
  }
  for (let s = 0; s < D; s += step) {
    const col = SURF[terr(s)] || '#888', x0 = X(s), w = X(s + step) - x0 + 0.6;
    if (opts.surface) { ctx.fillStyle = mix(col, opts.bg || '#0c241a', 0.15); ctx.fillRect(x0, Y(elev(s)), w, base - Y(elev(s))); }
    ctx.fillStyle = opts.surface ? col : mix(col, opts.bg || '#0c241a', 0.2);
    ctx.fillRect(x0, base, w, strip);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(ml, base, W - ml, 1);
  ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
  ctx.beginPath(); for (let s = 0; s <= D; s += step) { const y = Y(elev(s)); s ? ctx.lineTo(X(s), y) : ctx.moveTo(X(s), y); } ctx.stroke();
  // km ticks
  ctx.fillStyle = mute; ctx.font = '600 11px Barlow, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  for (let k = 1000; k < D; k += 1000) {
    ctx.fillRect(X(k), H - bottom, 1, 4);
    if (opts.axis && (W > 360 || (k / 1000) % 2 === 0)) ctx.fillText(`${k / 1000}K`, X(k), H - 3);
  }
  if (opts.labels) {
    ctx.font = '600 12px Barlow, sans-serif'; ctx.textAlign = 'left';
    const secs = track ? track.sections : course.s.map((x) => ({ start: x[0], end: x[1], name: x[2] }));
    let lastX = -999;
    for (const s of secs) {
      const x = X(s.start);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; if (!opts.labelInk) ctx.fillRect(x, top - 4, 1, base - top + 4);
      const tw = ctx.measureText(s.name).width;
      if (x - lastX > 8 && X(s.end) - x > Math.min(tw, 60)) { ctx.fillStyle = opts.labelInk || ink; ctx.fillText(s.name, x + 3, 14); lastX = x + tw + 6; }
    }
  }
  if (race) {
    const tr = race.track;
    for (const r of race.runners) {
      if (r.done || r.isPlayer || r.s < 0) continue;
      ctx.fillStyle = opts.highlightTeam && r.teamId === opts.highlightTeam ? (r.team?.colors[0] || '#fff') : 'rgba(255,255,255,0.75)';
      ctx.fillRect(X(r.s) - 0.5, Y(tr.elevAt(r.s)) - 5, 1.5, 4);
    }
    const P = race.player || opts.focus;
    if (P) {
      const x = X(clamp(P.s, 0, D)), y = Y(tr.elevAt(clamp(P.s, 0, D)));
      ctx.fillStyle = '#e2231a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.lineTo(x - 5, y - 12); ctx.lineTo(x + 5, y - 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
}

// The track console: one segment per lap (the first may be a part lap, as in a 1500 m) with
// the focus runner's lap times and the lap they're on lit and timed live; below it, the oval
// unrolled from the finish line with the whole field on it.
export function drawLapStrip(cv, opts) {
  const { ctx, W, H } = setupCanvas(cv);
  ctx.clearRect(0, 0, W, H);
  const { race } = opts, tr = race.track, D = race.D, F = opts.focus || race.player || race.order[0];
  const COND = '"Barlow Condensed", "Arial Narrow", sans-serif';
  // laps as [start, end, index into race.splitAt, or -1 for a closing part lap]
  const laps = []; let prev = 0;
  race.splitAt.forEach((x, i) => { if (x > prev + 0.5) laps.push([prev, x, i]); prev = x; });
  if (D > prev + 0.5) laps.push([prev, D, -1]);
  const sp = F?.splits || [];
  const fs = clamp(F ? F.s : 0, 0, D), cur = !F || F.done ? -1 : laps.findIndex((l) => fs < l[1] - 0.01);
  // row 1: the laps
  const ah = clamp(Math.round(H * 0.38), 16, 28), gap = laps.length > 16 ? 1 : 2;
  const lx = (s) => (s / D) * (W + gap);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let pill = null;
  laps.forEach(([a, b, si], i) => {
    const x0 = lx(a), w = Math.max(1, lx(b) - x0 - gap), y0 = 1;
    const endT = si >= 0 ? sp[si] : F?.done ? F.time : undefined;
    const startT = i === 0 ? 0 : laps[i - 1][2] >= 0 ? sp[laps[i - 1][2]] : undefined;
    const done = endT != null && startT != null, isCur = i === cur, last = i === laps.length - 1;
    if (done) { ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.roundRect(x0, y0, w, ah, 3); ctx.fill(); }
    else if (isCur) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.beginPath(); ctx.roundRect(x0, y0, w, ah, 3); ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(226,35,26,0.6)'; ctx.fillRect(x0, y0, w * clamp((fs - a) / (b - a), 0, 1), ah); ctx.restore();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(x0, y0, w, ah, 3); ctx.stroke();
    } else { ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(x0 + 0.5, y0 + 0.5, w - 1, ah - 1, 3); ctx.stroke(); }
    let txt, col;
    if (done) { txt = (endT - startT).toFixed(1); col = '#fff'; ctx.font = `700 ${ah >= 22 ? 15 : 13}px ${COND}`; }
    else if (isCur) { txt = startT != null ? (race.t - startT).toFixed(1) : ''; col = '#fff'; ctx.font = `700 ${ah >= 22 ? 15 : 13}px ${COND}`; }
    else { txt = last ? 'Bell' : `L${i + 1}`; col = 'rgba(255,255,255,0.5)'; ctx.font = `600 ${ah >= 22 ? 12 : 11}px ${COND}`; }
    const tw = ctx.measureText(txt).width;
    if (isCur && txt && tw > w - 4) pill = { x: x0 + w / 2, txt, tw, font: ctx.font };
    else if (txt && tw <= w - 4) { ctx.fillStyle = col; ctx.fillText(txt, x0 + w / 2, y0 + ah / 2 + 1); }
  });
  if (pill) {
    // the lap being run always shows its clock, even when its segment is too narrow
    const px = clamp(pill.x - pill.tw / 2 - 4, 0, W - pill.tw - 8);
    ctx.font = pill.font; ctx.fillStyle = '#e2231a'; ctx.beginPath(); ctx.roundRect(px, 1, pill.tw + 8, ah, 3); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(pill.txt, px + pill.tw / 2 + 4, 1 + ah / 2 + 1);
  }
  // row 2: the oval unrolled from the finish line, bends shaded, with the field on it
  const by = ah + 13, bh = clamp(Math.round(H * 0.12), 6, 9), X = (p) => (p / 400) * W;
  const parts = [[0, 115.6, 'Turn one', 0.17], [115.6, 200, 'Back straight', 0.1], [200, 315.6, 'Turn two', 0.17], [315.6, 400, 'Home straight', 0.1]];
  for (const [a, b, , al] of parts) { ctx.fillStyle = `rgba(255,255,255,${al})`; ctx.fillRect(X(a) + 1, by, X(b) - X(a) - 2, bh); }
  ctx.fillStyle = '#fff'; ctx.fillRect(0, by - 3, 2, bh + 6); ctx.fillRect(W - 2, by - 3, 2, bh + 6);
  const ly = by + bh + 9;
  if (ly + 5 <= H) {
    ctx.font = `600 11px ${COND}`; ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.textAlign = 'center';
    for (const [a, b, name] of parts) ctx.fillText(W < 300 ? name.replace(' straight', '') : name, (X(a) + X(b)) / 2, ly);
  }
  const y = by + bh / 2, lead = race.order.find((r) => !r.done);
  for (const r of race.runners) {
    if (r.done || r.s < 0 || r === F) continue;
    const mine = opts.highlightTeam && r.teamId === opts.highlightTeam;
    ctx.fillStyle = mine ? (r.team?.colors[0] || '#fff') : 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(X(tr.lapPos(r.s)), y, mine ? 3.2 : 2.4, 0, TAU); ctx.fill();
  }
  if (lead && lead !== F) { ctx.strokeStyle = '#f5c400'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X(tr.lapPos(lead.s)), y, 4.5, 0, TAU); ctx.stroke(); }
  if (F && !F.done) {
    const x = X(tr.lapPos(Math.max(0, F.s)));
    ctx.fillStyle = '#e2231a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(x - 5, y - 9); ctx.lineTo(x + 5, y - 9); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}
