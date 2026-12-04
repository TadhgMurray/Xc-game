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

// Map: course drawn as a thick road with section colouring, runners as dots.
export function drawMap(cv, course, opts = {}) {
  const { ctx, W, H } = setupCanvas(cv);
  ctx.clearRect(0, 0, W, H);
  const path = coursePath(course);
  const pad = 10, sc = Math.min((W - pad * 2) / 100, (H - pad * 2) / 100);
  const ox = (W - sc * 100) / 2, oy = (H - sc * 100) / 2;
  const P = (p) => [ox + p[0] * sc, oy + p[1] * sc];
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // casing
  ctx.strokeStyle = opts.casing || 'rgba(0,0,0,0.35)'; ctx.lineWidth = opts.thick ? 9 : 6;
  ctx.beginPath(); path.pts.forEach((p, i) => { const [x, y] = P(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
  // sections
  for (const s of course.s) {
    ctx.strokeStyle = SURF[s[3]] || '#888'; ctx.lineWidth = opts.thick ? 5.5 : 3.5;
    ctx.beginPath();
    const n = 30;
    for (let k = 0; k <= n; k++) { const [x, y] = P(pointAt(path, (s[0] + (s[1] - s[0]) * k / n) / course.lap)); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
  }
  // start/finish
  const [fx, fy] = P(path.pts[path.pts.length - 1]);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(fx, fy, opts.thick ? 6 : 4.5, 0, TAU); ctx.fill(); ctx.stroke();
  if (opts.labels) {
    ctx.font = '600 12px Barlow, sans-serif'; ctx.textBaseline = 'middle';
    const seen = new Set();
    for (const s of course.s) {
      if (seen.has(s[2])) continue; seen.add(s[2]);
      const [x, y] = P(pointAt(path, ((s[0] + s[1]) / 2) / course.lap));
      const left = x > W * 0.62;
      ctx.textAlign = left ? 'right' : 'left';
      ctx.lineWidth = 4; ctx.strokeStyle = opts.labelHalo || '#fff'; ctx.strokeText(s[2], x + (left ? -8 : 8), y);
      ctx.fillStyle = opts.labelInk || '#111'; ctx.fillText(s[2], x + (left ? -8 : 8), y);
    }
  }
  if (opts.race) {
    const race = opts.race, tr = race.track;
    const dots = race.runners.filter((r) => !r.done && r.s >= 0);
    for (const r of dots) {
      if (r.isPlayer) continue;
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
