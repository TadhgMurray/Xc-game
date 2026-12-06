// Track stadiums: what stands round the oval, for both cameras.
//
// A venue's `stands` are [p0, p1, depth, height, kind] by lap position (0 = the finish
// line at the end of the home straight). Kinds:
//   grand   a covered main grandstand
//   open    uncovered tiered seating
//   bleach  low aluminium bleachers
//   berm    a grass bank with people sitting on it
//   arena   indoor seating: steep rows close to the rail under the roof
// Anywhere without a stand there is a fence, with the venue's backdrop beyond. Every track
// has the padded wall with ad boards round the outside of the apron; `theme.lights` adds
// floodlight masts and `theme.board` puts the scoreboard at that lap position.

import { RNG, mix, shade, fmtTime } from '../util.js';
import { ovalOf, lapOf, acrossOn } from '../data/oval.js';
import { paintStand, paintAds, seatsFor } from './trackScenery.js';

export const LAP = 400;
const TAU = Math.PI * 2;
const SHIRTS = ['#e8e4da', '#2f5c9e', '#c8102e', '#f2c230', '#1d6b3c', '#ffffff', '#3b3b3b', '#d97a2b', '#7b4fa0', '#5fa8d3'];
const SKIN = ['#f1c9a5', '#d19a6e', '#8d5a3b', '#5a3624'];

export const standKind = (st) => (st ? st[4] || (st[3] >= 16 ? 'grand' : 'open') : 'none');
export function standAt(course, p) {
  const L = lapOf(course);
  p = ((p % L) + L) % L;
  return (course.stands || []).find(([p0, p1]) => p >= p0 && p < p1) || null;
}
// The point across the infield from lap position p, seen from the side camera: the far
// straight runs the other way, so it is the mirror image (home 315.6–400 faces back 200–115.6).
// An indoor oval passes its course for its own bends and straights.
export const across = (p, course) => (course?.oval ? acrossOn(ovalOf(course), p) : (((515.6 - p) % LAP) + LAP) % LAP);

// Floodlight masts and the scoreboard, by lap position. Indoors the lights are in the roof.
export function trackProps(course) {
  const th = course.theme || {}, out = [], f = lapOf(course) / LAP;
  if (th.lights && !course.indoor) for (const p of [8, 108, 208, 308]) out.push({ k: 'mast', p: p * f });
  out.push({ k: 'board', p: th.board ?? 258 * f });
  return out;
}

// ------------------------------------------------------------------ side view tiles
// A repeating tile of one kind of stand, seen across the infield. Its bottom edge sits on
// the far side of the track; it is transparent above the stand so the backdrop shows.
// The seating is painted row by row (paintStand in trackScenery.js): seat colours by
// section, stairs, vomitories under a concourse and the roof's shadow. The tile's `thin`
// canvas holds the seats some of the crowd sits in, drawn empty: the scene lays it over
// the tile where the stand across the infield is thinner (away from the finish).
// opt: { course, pxm: pixels a metre along the stand }
export function makeStandTile(canvasFn, w, h, kind, theme, seed, opt = {}) {
  const [c, x] = canvasFn(w, h);
  const [ovc, ov] = canvasFn(w, h);
  const R = new RNG(seed);
  const haze = theme.sky[1];
  const hz = (col, t = 0.12) => mix(col, haze, t);
  const pxm = opt.pxm || 14, seats = opt.course ? seatsFor(opt.course) : { c: ['#4a5058', '#5a616a'] };
  const seatC = seats.c.map((s) => hz(s, 0.1));
  const wallH = Math.max(6, h * 0.06);
  const rowsFor = (hh, per) => Math.max(6, Math.min(40, Math.round(hh / per)));
  switch (kind) {
    case 'grand': {
      const top = h * 0.24, bot = h - wallH - h * 0.035;
      x.fillStyle = hz('#2b3138', 0.08); x.fillRect(0, top - h * 0.07, w, h * 0.07 + 2); // the back wall under the roof
      paintStand(x, { x0: 0, y0: top, w, h: bot - top, pxm, rows: rowsFor(bot - top, 4.2), seat: seatC, mosaic: seats.mosaic, section: 16, density: 0.93, drop: 0.62, riser: hz('#40464e', 0.1), stair: hz('#a2a9b0', 0.12), walk: hz('#8d949b', 0.12), concourse: 0.46, shadow: 0.42, seed }, ov);
      x.fillStyle = hz('#8f969d', 0.12); x.fillRect(0, bot, w, h * 0.035); // the front wall
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, bot, w, 1.5);
      // the roof: its dark underside with a row of lamps, the white fascia, trusses on top
      x.fillStyle = hz('#4c535b', 0.15); x.fillRect(0, top - h * 0.1, w, h * 0.035);
      x.fillStyle = hz('#e8ebee', 0.15); x.fillRect(0, top - h * 0.135, w, h * 0.036);
      x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, top - h * 0.1, w, 1.5);
      x.fillStyle = 'rgba(255,246,214,0.85)'; for (let sx = 12; sx < w; sx += 26) x.fillRect(sx, top - h * 0.075, 6, 1.5);
      x.strokeStyle = hz('#8d949b', 0.2); x.lineWidth = 2;
      for (let sx = 40; sx < w; sx += 120) { x.beginPath(); x.moveTo(sx, top - h * 0.135); x.lineTo(sx + 30, top - h * 0.19); x.lineTo(sx + 60, top - h * 0.135); x.stroke(); }
      break;
    }
    case 'open': {
      const top = h * 0.4, bot = h - wallH - h * 0.03;
      paintStand(x, { x0: 0, y0: top, w, h: bot - top, pxm, rows: rowsFor(bot - top, 4.2), seat: seatC, mosaic: seats.mosaic, section: 14, density: 0.86, drop: 0.62, riser: hz('#5b636c', 0.1), stair: hz('#b3b9bf', 0.12), walk: hz('#9aa1a8', 0.12), concourse: bot - top > 70 ? 0.5 : 0, seed }, ov);
      x.fillStyle = hz('#8f969d', 0.12); x.fillRect(0, bot, w, h * 0.03);
      x.fillStyle = hz('#c3c8cd', 0.15); x.fillRect(0, top - 5, w, 2); // the rail along the top
      for (let sx = 0; sx < w; sx += 14) x.fillRect(sx, top - 5, 1.2, 5);
      break;
    }
    case 'bleach': {
      const top = h * 0.62, bot = h - wallH;
      // aluminium rows on an open frame, a scatter of people
      x.strokeStyle = hz('#6d757d', 0.15); x.lineWidth = 2;
      for (let sx = 10; sx < w; sx += 40) { x.beginPath(); x.moveTo(sx, top); x.lineTo(sx + 18, bot); x.moveTo(sx + 18, top); x.lineTo(sx, bot); x.stroke(); }
      paintStand(x, { x0: 0, y0: top, w, h: bot - top, pxm, rows: 7, seat: [hz('#c8ccd0', 0.1), hz('#b6bcc2', 0.1)], section: 12, density: 0.55, drop: 0.5, riser: hz('#4f575f', 0.15), stair: hz('#d5d9dc', 0.1), seed }, ov);
      x.fillStyle = hz('#c3c8cd', 0.15); x.fillRect(0, top - 6, w, 2);
      for (let sx = 6; sx < w; sx += 30) x.fillRect(sx, top - 6, 1.2, 6);
      break;
    }
    case 'berm': {
      // a grass bank, its crest rolling a little, people sitting on blankets and standing at the top
      const g = theme.grass || '#5d8a3e';
      const crest = (px) => h * 0.5 + Math.sin((px / w) * TAU * 3) * h * 0.05 + Math.sin((px / w) * TAU * 7 + 1) * h * 0.02;
      x.fillStyle = hz(shade(g, -0.05), 0.12);
      x.beginPath(); x.moveTo(0, h); for (let px = 0; px <= w; px += 10) x.lineTo(px, crest(px)); x.lineTo(w, h); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.05)';
      for (let px = 0; px < w; px += 6) x.fillRect(px, crest(px) + 4, 1, h);
      for (let n = 0; n < w / 5; n++) {
        const px = R.range(0, w), cy = crest(px), y = cy + R.range(4, h - cy - wallH - 4), sz = R.range(3, 4.5), gone = R.next() < 0.5;
        if (R.chance(0.35)) { x.fillStyle = hz(R.pick(['#c8102e', '#2f5c9e', '#f2c230', '#e8e4da']), 0.15); x.fillRect(px - sz, y + sz * 0.6, sz * 3, sz * 0.7); }
        x.fillStyle = hz(R.pick(SHIRTS), 0.1); x.fillRect(px, y, sz, sz * 1.1);
        x.fillStyle = R.pick(SKIN); x.fillRect(px + sz * 0.15, y - sz * 0.6, sz * 0.7, sz * 0.6);
        if (gone) { ov.fillStyle = hz(shade(g, -0.05), 0.12); ov.fillRect(px - 0.5, y - sz * 0.7, sz + 1, sz * 1.9); }
      }
      break;
    }
    case 'arena': {
      // indoor seating: steep rows right down to the rail, a balcony front halfway up with a
      // lit ribbon board, and the dark back wall of the hall above the last row
      const top = h * 0.14, bot = h - wallH - h * 0.02;
      x.fillStyle = '#1d2025'; x.fillRect(0, top - 6, w, h - top + 6);
      paintStand(x, { x0: 0, y0: top, w, h: bot - top, pxm, rows: rowsFor(bot - top, 4.4), seat: seats.c, mosaic: seats.mosaic, section: 11, density: 0.9, drop: 0.62, riser: '#25282e', stair: '#5d636b', gloom: 0.55, seed }, ov);
      const by = top + (bot - top) * 0.46, bh = Math.max(4, h * 0.04);
      for (const cx of [x, ov]) { cx.fillStyle = '#111317'; cx.fillRect(0, by, w, bh); }
      const RIB = ['#d8262e', '#f2c230', '#3d7ee0', '#e8e8e8', '#1fa36a'];
      for (let sx = 0, i = 0; sx < w; sx += 150, i++) {
        x.fillStyle = RIB[(i * 3 + (seed & 3)) % RIB.length]; x.fillRect(sx + 6, by + 1, 136, bh - 2);
        x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(sx + 30, by + bh * 0.42, 80, Math.max(1, bh * 0.18));
      }
      x.fillStyle = '#8b9098'; x.fillRect(0, top - 6, w, 2); // the rail along the top
      x.fillStyle = '#2b2f35'; x.fillRect(0, bot, w, h * 0.02);
      break;
    }
    default: {
      // no stand: a chain-link fence along the back of the apron
      const top = h - wallH - h * 0.12;
      x.fillStyle = 'rgba(70,78,86,0.3)'; x.fillRect(0, top, w, h - wallH - top);
      x.strokeStyle = hz('#5c656e', 0.15); x.lineWidth = 2;
      x.beginPath(); x.moveTo(0, top); x.lineTo(w, top); x.stroke();
      for (let sx = 0; sx < w; sx += 30) x.fillRect(sx, top, 2, h - wallH - top);
    }
  }
  // the padded wall with ad boards along the front of everything
  paintAds(x, 0, h - wallH, w, wallH, pxm, seed + 5, (col) => hz(col, kind === 'arena' ? 0 : 0.1));
  c.thin = ovc;
  return c;
}

// A floodlight mast: lattice pole and a bank of lamps, base (x, y), height hpx.
export function drawMast(ctx, x, y, hpx, col, lampCol) {
  const w = Math.max(1.5, hpx * 0.018);
  ctx.fillStyle = col; ctx.fillRect(x - w / 2, y - hpx, w, hpx);
  const bw = hpx * 0.16, bh = hpx * 0.09, top = y - hpx - bh * 0.6;
  ctx.fillRect(x - bw / 2, top, bw, bh);
  ctx.fillStyle = lampCol;
  const nx = 4, ny = 3, gx = bw / nx, gy = bh / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) ctx.fillRect(x - bw / 2 + i * gx + gx * 0.18, top + j * gy + gy * 0.18, gx * 0.64, gy * 0.64);
}

// The scoreboard: a screen on legs showing the race clock and the laps to go.
export function drawBoard(ctx, x0, y0, x1, y1, legY, info, col) {
  const w = x1 - x0, h = y1 - y0;
  if (w < 2 || h < 2) return;
  ctx.fillStyle = col.frame;
  ctx.fillRect(x0 + w * 0.2 - Math.max(1, w * 0.02), y1, Math.max(1.5, w * 0.04), legY - y1);
  ctx.fillRect(x1 - w * 0.2 - Math.max(1, w * 0.02), y1, Math.max(1.5, w * 0.04), legY - y1);
  ctx.fillRect(x0 - w * 0.02, y0 - h * 0.04, w * 1.04, h * 1.08);
  ctx.fillStyle = '#0b0d10'; ctx.fillRect(x0, y0, w, h);
  if (h < 9) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffcf3a'; ctx.font = `800 ${Math.round(h * 0.42)}px "Barlow Condensed", monospace`;
  ctx.fillText(info.clock, x0 + w / 2, y0 + h * 0.36);
  ctx.fillStyle = '#e8edf2'; ctx.font = `700 ${Math.round(h * 0.2)}px "Barlow Condensed", sans-serif`;
  ctx.fillText(info.line, x0 + w / 2, y0 + h * 0.78);
}

// What the scoreboard shows: the race clock, and laps to go for the leader.
export function boardInfo(race) {
  const L = race.leader || race.runners?.[0];
  const left = L ? Math.max(0, Math.ceil((race.D - L.s) / lapOf(race.course) - 1e-6)) : 0;
  return { clock: fmtTime(race.t, 0), line: race.done ? 'FINAL' : left <= 1 ? (left ? 'BELL' : 'FINISH') : `${left} LAPS` };
}

// ------------------------------------------------------------------ indoors
// The roof of an indoor arena seen across the infield from the side camera: the dark
// underside of the roof in deck panels, a barrel vault's ribs or a flat roof's beams, deep
// steel trusses running the length of the hall with rows of lights hung from them, and
// banners hanging between them. It scrolls with the camera at `scroll` px; `y1` is where
// the far stand's back wall meets the roof.
const BANNERS = ['#7a1f2b', '#1f3a68', '#8a6d1f', '#1f5a3a', '#3a3e46', '#6b2a5a'];
export function drawArenaRoof(ctx, W, y1, scroll, roof = 'flat') {
  const g = ctx.createLinearGradient(0, 0, 0, y1);
  g.addColorStop(0, '#0d0f13'); g.addColorStop(0.7, '#20232a'); g.addColorStop(1, '#2c2f36');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, y1 + 2);
  // deck panels: faint bands across the underside
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let k = 1; k < 7; k++) { const y = y1 * (1 - Math.pow(0.78, k)); ctx.fillRect(0, y, W, Math.max(1, y1 * 0.012)); }
  const span = 150, x0 = -((scroll % span) + span) % span - span;
  // ribs or beams across the roof
  ctx.strokeStyle = '#3a3e46'; ctx.lineWidth = 3;
  for (let x = x0; x < W + span; x += span) {
    ctx.beginPath();
    if (roof === 'barrel') { ctx.moveTo(x - 30, y1); ctx.quadraticCurveTo(x + 10, y1 * 0.25, x + 60, 0); }
    else { ctx.moveTo(x, y1 * 0.9); ctx.lineTo(x + 40, 0); }
    ctx.stroke();
  }
  // banners hung from the roof between the ribs, behind the trusses
  for (let x = x0 + span * 0.25, i = Math.floor(-(x0 - scroll) / span); x < W + span; x += span * 2, i += 2) {
    const k = ((i % 6) + 6) % 6, bw = Math.max(12, y1 * 0.11), top = y1 * 0.3, bot = y1 * 0.86;
    ctx.fillStyle = BANNERS[k];
    ctx.beginPath(); ctx.moveTo(x - bw / 2, top); ctx.lineTo(x + bw / 2, top); ctx.lineTo(x + bw / 2, bot); ctx.lineTo(x, bot - bw * 0.3); ctx.lineTo(x - bw / 2, bot); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + bw * 0.2, top, bw * 0.3, bot - top - bw * 0.2);
    ctx.fillStyle = '#e8e2cf'; ctx.fillRect(x - bw / 2, top + (bot - top) * 0.12, bw, Math.max(1.5, (bot - top) * 0.04));
    ctx.beginPath(); ctx.arc(x, top + (bot - top) * 0.42, bw * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - bw * 0.3, top + (bot - top) * 0.62, bw * 0.6, Math.max(1, (bot - top) * 0.03));
    ctx.fillRect(x - bw * 0.3, top + (bot - top) * 0.68, bw * 0.6, Math.max(1, (bot - top) * 0.03));
    ctx.strokeStyle = '#555a63'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - bw / 2, top); ctx.lineTo(x - bw * 0.2, 0); ctx.moveTo(x + bw / 2, top); ctx.lineTo(x + bw * 0.2, 0); ctx.stroke();
  }
  // two deep trusses along the hall: top and bottom chords with a zigzag web, and a row of
  // lights hung under each
  for (const [ty, th] of [[y1 * 0.18, Math.max(7, y1 * 0.08)], [y1 * 0.52, Math.max(9, y1 * 0.1)]]) {
    ctx.strokeStyle = '#5b606a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, ty); ctx.lineTo(W, ty); ctx.moveTo(0, ty + th); ctx.lineTo(W, ty + th); ctx.stroke();
    ctx.strokeStyle = '#4a4f58'; ctx.lineWidth = 1; ctx.beginPath();
    const st = th * 1.2, xs = -((scroll * 1.0) % (2 * st)) - 2 * st;
    for (let x = xs; x < W + st; x += 2 * st) { ctx.moveTo(x, ty + th); ctx.lineTo(x + st, ty); ctx.lineTo(x + 2 * st, ty + th); ctx.moveTo(x + st, ty); ctx.lineTo(x + st, ty + th); }
    ctx.stroke();
    // lights: a housing and a bright face, with a soft glow below, every half span
    for (let x = x0 + span / 4; x < W + span; x += span / 2) {
      const lw = Math.max(12, th * 1.9), lh = Math.max(4, th * 0.5), ly = ty + th + 3;
      const glow = ctx.createRadialGradient(x, ly + lh, 1, x, ly + lh, lw * 2.2);
      glow.addColorStop(0, 'rgba(255,248,224,0.42)'); glow.addColorStop(1, 'rgba(255,248,224,0)');
      ctx.fillStyle = glow; ctx.fillRect(x - lw * 2.2, ly, lw * 4.4, lw * 2.4);
      ctx.fillStyle = '#4a4e56'; ctx.fillRect(x - lw / 2, ly, lw, lh);
      ctx.fillStyle = '#fff8e0'; ctx.fillRect(x - lw / 2 + 2, ly + lh - 2, lw - 4, 2);
      ctx.strokeStyle = '#4a4e56'; ctx.beginPath(); ctx.moveTo(x, ty + th); ctx.lineTo(x, ly); ctx.stroke();
    }
  }
}
