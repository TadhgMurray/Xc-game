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
const G = 56, fieldCache = new WeakMap();
function heightField(course) {
  if (fieldCache.has(course)) return fieldCache.get(course);
  const path = coursePath(course), x0 = -8, x1 = 108, y0 = -8, y1 = 108;
  const z = new Float32Array(G * G);
  const g = course.grid;
  if (g && g.z && g.n) {
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = x0 + ((x1 - x0) * i) / (G - 1), y = y0 + ((y1 - y0) * j) / (G - 1);
      const u = clamp(((x - g.x0) / (g.x1 - g.x0)) * (g.n - 1), 0, g.n - 1.001), v = clamp(((y - g.y0) / (g.y1 - g.y0)) * (g.n - 1), 0, g.n - 1.001);
      const iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv, Z = (a, b) => g.z[b * g.n + a];
      z[j * G + i] = (Z(iu, iv) * (1 - fu) + Z(iu + 1, iv) * fu) * (1 - fv) + (Z(iu, iv + 1) * (1 - fu) + Z(iu + 1, iv + 1) * fu) * fv;
    }
  } else {
    const smp = [];
    for (let k = 0; k < 160; k++) { const f = k / 160, [x, y] = pointAt(path, f); smp.push([x, y, elevAt(course, f * course.lap)]); }
    let lo = Infinity; for (const q of smp) lo = Math.min(lo, q[2]);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = x0 + ((x1 - x0) * i) / (G - 1), y = y0 + ((y1 - y0) * j) / (G - 1);
      let ws = 0, zs = 0, dmin = Infinity;
      for (const q of smp) { const d2 = (q[0] - x) ** 2 + (q[1] - y) ** 2 + 4; const w = 1 / (d2 * d2); ws += w; zs += w * q[2]; dmin = Math.min(dmin, d2); }
      // far from the course, settle towards the lowest ground rather than inventing hills
      const far = clamp((Math.sqrt(dmin) - 10) / 30, 0, 1);
      z[j * G + i] = (zs / ws) * (1 - far * 0.6) + lo * far * 0.6;
    }
  }
  let lo = Infinity, hi = -Infinity; for (const v of z) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const out = { z, lo, hi, x0, x1, y0, y1 };
  fieldCache.set(course, out);
  return out;
}

// marching squares: line segments where the field crosses level c
function contour(F, c, emit) {
  const { z } = F;
  for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) {
    const a = z[j * G + i], b = z[j * G + i + 1], d = z[(j + 1) * G + i], e = z[(j + 1) * G + i + 1];
    const pts = [];
    const edge = (p, q, x0, y0, x1, y1) => { if ((p < c) !== (q < c)) { const t = (c - p) / (q - p); pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]); } };
    edge(a, b, i, j, i + 1, j); edge(b, e, i + 1, j, i + 1, j + 1); edge(d, e, i, j + 1, i + 1, j + 1); edge(a, d, i, j, i, j + 1);
    if (pts.length >= 2) emit(pts[0], pts[1]);
    if (pts.length === 4) emit(pts[2], pts[3]);
  }
}

const OPEN = '#f2e7a6', FOREST = '#cfe3b4', THICK = '#9fc98a', WATER = '#8fc6e6', MAG = '#c2186b';

// The static part of a map: ground, vegetation, contours, the course and its symbols.
function paintBase(ctx, W, H, course, opts) {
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
    const F = heightField(course), range = F.hi - F.lo;
    if (range > 2) {
      const cw = F.x1 - F.x0, toX = (i) => ox + (F.x0 + (cw * i) / (G - 1)) * sc, toY = (j) => oy + (F.y0 + ((F.y1 - F.y0) * j) / (G - 1)) * sc;
      const shade = document.createElement('canvas'); shade.width = G; shade.height = G;
      const sx = shade.getContext('2d'), img = sx.createImageData(G, G);
      const mpu = course.lap / coursePath(course).len, cell = (cw / (G - 1)) * mpu, ex = clamp(40 / range, 3, 14);
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        const zz = (a, b) => F.z[clamp(b, 0, G - 1) * G + clamp(a, 0, G - 1)];
        const dx = ((zz(i + 1, j) - zz(i - 1, j)) / (2 * cell)) * ex, dy = ((zz(i, j + 1) - zz(i, j - 1)) / (2 * cell)) * ex;
        const lit = clamp((-dx * -0.7 + -dy * -0.7 + 1) / Math.sqrt(dx * dx + dy * dy + 1) - 0.72, -0.5, 0.5);
        const o = (j * G + i) * 4; img.data[o] = lit > 0 ? 255 : 40; img.data[o + 1] = lit > 0 ? 250 : 50; img.data[o + 2] = lit > 0 ? 235 : 30; img.data[o + 3] = Math.abs(lit) * (full ? 150 : 110);
      }
      sx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true; ctx.drawImage(shade, toX(0), toY(0), toX(G - 1) - toX(0), toY(G - 1) - toY(0));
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
  // direction chevrons
  if (!mini) {
    const n = full ? 12 : 6;
    for (let k = 0; k < n; k++) {
      const s = ((k + 0.5) / n) * course.lap, [x, y] = at(s), [x2, y2] = at(s + 6), a = Math.atan2(y2 - y, x2 - x), r = full ? 4.5 : 3.4;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = full ? 2 : 1.6;
      ctx.beginPath(); ctx.moveTo(x - Math.cos(a - 0.7) * r, y - Math.sin(a - 0.7) * r); ctx.lineTo(x, y); ctx.lineTo(x - Math.cos(a + 0.7) * r, y - Math.sin(a + 0.7) * r); ctx.stroke();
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
      const tw = ctx.measureText(name).width, left = x > W * 0.6, tx = left ? x - 9 - tw : x + 9;
      ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.strokeText(name, tx, y); ctx.fillStyle = '#333'; ctx.fillText(name, tx, y);
      boxes.push([tx - 2, y - 8, tx + tw + 2, y + 8]);
    }
    // section names, placed where they don't collide with each other
    ctx.font = '600 12px Barlow, sans-serif';
    const seen = new Set();
    for (const x of course.s) {
      if (seen.has(x[2])) continue;
      const [cx, cy] = at((x[0] + x[1]) / 2), [qx, qy] = at((x[0] + x[1]) / 2 + 8);
      const nx = -(qy - cy), ny = qx - cx, L = Math.hypot(nx, ny) || 1, tw = ctx.measureText(x[2]).width;
      for (const d of [10, -10, 18, -18, 28, -28]) {
        const px = cx + (nx / L) * d, py = cy + (ny / L) * d, left = d * nx / L < 0;
        const bx = left ? px - tw : px, box = [bx - 2, py - 8, bx + tw + 2, py + 8];
        if (box[0] < 2 || box[2] > W - 2 || box[1] < 2 || box[3] > H - 2) continue;
        if (boxes.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
        boxes.push(box); seen.add(x[2]);
        ctx.textAlign = 'left'; ctx.lineWidth = 4; ctx.strokeStyle = opts.labelHalo || 'rgba(255,255,255,0.92)'; ctx.strokeText(x[2], bx, py);
        ctx.fillStyle = opts.labelInk || '#1a1a1a'; ctx.fillText(x[2], bx, py);
        break;
      }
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
    const P = paintBase(x, W, H, course, opts);
    cv._base = { key, c, P };
  }
  ctx.clearRect(0, 0, W, H);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(cv._base.c, 0, 0); ctx.restore();
  const P = cv._base.P, path = coursePath(course);
  if (opts.race) {
    const race = opts.race, tr = race.track;
    for (const r of race.runners) {
      if (r.done || r.s < 0 || r.isPlayer) continue;
      const [x, y] = P(pointAt(path, tr.lapPos(r.s) / course.lap));
      ctx.fillStyle = r.team?.colors[0] || '#fff';
      ctx.beginPath(); ctx.arc(x, y, opts.highlightTeam && r.teamId === opts.highlightTeam ? 3.4 : 2.2, 0, TAU); ctx.fill();
    }
    const L = race.order.find((r) => !r.done);
    if (L) { const [x, y] = P(pointAt(path, tr.lapPos(L.s) / course.lap)); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.stroke(); }
    const pl = race.player;
    if (pl && !pl.done) { const [x, y] = P(pointAt(path, tr.lapPos(Math.max(0, pl.s)) / course.lap)); ctx.fillStyle = '#e2231a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill(); ctx.stroke(); }
  }
}

// Elevation profile across the whole race (or one lap for the atlas).
export function drawProfile(cv, opts) {
  const { ctx, W, H } = setupCanvas(cv);
  ctx.clearRect(0, 0, W, H);
  const { track, race, course } = opts;
  const ink = opts.ink || '#fff', mute = opts.mute || 'rgba(255,255,255,0.55)';
  const top = opts.labels ? 22 : 6, bottom = opts.axis ? 18 : 4;
  let N, elev, terr, D;
  if (track) { D = track.D; N = D; elev = (s) => track.elevAt(s); terr = (s) => track.terr[track.idx(s)]; }
  else {
    D = course.lap; N = D;
    const e = course.elev;
    elev = (s) => { for (let k = 0; k < e.length - 1; k++) if (s >= e[k][0] && s <= e[k + 1][0]) { const t = (s - e[k][0]) / (e[k + 1][0] - e[k][0]); const u = t * t * (3 - 2 * t); return e[k][1] + (e[k + 1][1] - e[k][1]) * (t * 0.35 + u * 0.65); } return e[e.length - 1][1]; };
    terr = (s) => { for (const x of course.s) if (s >= x[0] && s < x[1]) return x[3]; return 'grass'; };
  }
  let lo = Infinity, hi = -Infinity;
  for (let s = 0; s <= D; s += 10) { const v = elev(s); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const span = Math.max(hi - lo, 25);
  const X = (s) => (s / D) * W, Y = (e) => top + (H - top - bottom) * (1 - (e - lo) / span);
  // fill by surface
  const step = Math.max(2, D / W);
  for (let s = 0; s < D; s += step) {
    ctx.fillStyle = opts.surface ? mix(SURF[terr(s)] || '#888', opts.bg || '#0c241a', 0.15) : 'rgba(255,255,255,0.16)';
    ctx.fillRect(X(s), Y(elev(s)), X(s + step) - X(s) + 0.6, H - bottom - Y(elev(s)));
  }
  ctx.strokeStyle = ink; ctx.lineWidth = 1.5;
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
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; if (!opts.labelInk) ctx.fillRect(x, top - 4, 1, H - top - bottom + 4);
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
