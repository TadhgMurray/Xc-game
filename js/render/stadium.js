// Track stadiums: what stands round the oval, for both cameras.
//
// A venue's `stands` are [p0, p1, depth, height, kind] by lap position (0 = the finish
// line at the end of the home straight). Kinds:
//   grand   a covered main grandstand
//   open    uncovered tiered seating
//   bleach  low aluminium bleachers
//   berm    a grass bank with people sitting on it
// Anywhere without a stand there is a fence, with the venue's backdrop beyond. Every track
// has the padded wall with ad boards round the outside of the apron; `theme.lights` adds
// floodlight masts and `theme.board` puts the scoreboard at that lap position.

import { RNG, mix, shade, fmtTime } from '../util.js';

export const LAP = 400;
const TAU = Math.PI * 2;
const SHIRTS = ['#e8e4da', '#2f5c9e', '#c8102e', '#f2c230', '#1d6b3c', '#ffffff', '#3b3b3b', '#d97a2b', '#7b4fa0', '#5fa8d3'];
const SKIN = ['#f1c9a5', '#d19a6e', '#8d5a3b', '#5a3624'];
export const ADS = ['#1d3f8a', '#c8102e', '#f2f2f2', '#14532d', '#111111', '#f2c230', '#0f6e8c'];

export const standKind = (st) => (st ? st[4] || (st[3] >= 16 ? 'grand' : 'open') : 'none');
export function standAt(course, p) {
  p = ((p % LAP) + LAP) % LAP;
  return (course.stands || []).find(([p0, p1]) => p >= p0 && p < p1) || null;
}
// The point across the infield from lap position p, seen from the side camera: the far
// straight runs the other way, so it is the mirror image (home 315.6–400 faces back 200–115.6).
export const across = (p) => (((515.6 - p) % LAP) + LAP) % LAP;

// Floodlight masts and the scoreboard, by lap position.
export function trackProps(course) {
  const th = course.theme || {}, out = [];
  if (th.lights) for (const p of [8, 108, 208, 308]) out.push({ k: 'mast', p });
  out.push({ k: 'board', p: th.board ?? 258 });
  return out;
}

// ------------------------------------------------------------------ side view tiles
// A repeating tile of one kind of stand, seen across the infield. Its bottom edge sits on
// the far side of the track; it is transparent above the stand so the backdrop shows.
export function makeStandTile(canvasFn, w, h, kind, theme, seed) {
  const [c, x] = canvasFn(w, h);
  const R = new RNG(seed);
  const haze = theme.sky[1];
  const hz = (col, t = 0.12) => mix(col, haze, t);
  const crowdRows = (top, bot, density, shadeTop, seatCol) => {
    const rows = Math.max(4, Math.floor((bot - top) / 6.5)), rh = (bot - top) / rows;
    for (let row = 0; row < rows; row++) {
      const y = top + row * rh, f = row / rows, sk = shadeTop ? Math.max(0, 0.38 - f) : 0.04;
      x.fillStyle = mix(seatCol, '#000', sk); x.fillRect(0, y + rh * 0.55, w, rh * 0.45);
      if (row % 8 === 7 && rows > 10) { x.fillStyle = mix('#8a939c', '#000', sk); x.fillRect(0, y + rh * 0.4, w, rh * 0.6); continue; }
      const sz = rh * 0.42;
      for (let px = R.range(0, 3); px < w; px += sz * R.range(1.25, 1.6)) {
        if (!R.chance(density)) continue;
        x.fillStyle = mix(hz(R.pick(SHIRTS), 0.1), '#000', sk); x.fillRect(px, y + rh * 0.25, sz, rh * 0.5);
        x.fillStyle = mix(R.pick(SKIN), '#000', sk); x.fillRect(px + sz * 0.15, y, sz * 0.7, rh * 0.28);
      }
    }
  };
  const wallH = Math.max(6, h * 0.06);
  switch (kind) {
    case 'grand': {
      const top = h * 0.2;
      x.fillStyle = hz('#3f4750', 0.08); x.fillRect(0, top - 4, w, h - top + 4);
      crowdRows(top + 4, h - wallH, 0.9, true, hz('#5b6470', 0.1));
      x.fillStyle = hz('#a2a9b0', 0.1); for (let sx = 60; sx < w; sx += 180) x.fillRect(sx, top + 4, 5, h - top - 4 - wallH);
      // the roof: a cantilevered canopy on raking supports, with the shade under it
      x.fillStyle = hz('#c9ced3', 0.15); x.fillRect(0, top - 14, w, 10);
      x.fillStyle = hz('#e8ebee', 0.15); x.fillRect(0, top - 16, w, 3);
      x.strokeStyle = hz('#8d949b', 0.2); x.lineWidth = 3;
      for (let sx = 40; sx < w; sx += 120) { x.beginPath(); x.moveTo(sx, top - 4); x.lineTo(sx + 26, top - 15); x.stroke(); }
      x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, top - 4, w, (h - top) * 0.25);
      break;
    }
    case 'open': {
      const top = h * 0.4;
      x.fillStyle = hz('#6b737c', 0.1); x.fillRect(0, top - 6, w, h - top + 6);
      crowdRows(top, h - wallH, 0.78, false, hz('#7a838c', 0.1));
      x.fillStyle = hz('#c3c8cd', 0.15); x.fillRect(0, top - 8, w, 3); // the rail along the top
      for (let sx = 0; sx < w; sx += 14) x.fillRect(sx, top - 8, 1.5, 7);
      break;
    }
    case 'bleach': {
      const top = h * 0.62;
      // aluminium rows on an open frame, a scatter of people
      x.strokeStyle = hz('#6d757d', 0.15); x.lineWidth = 2;
      for (let sx = 10; sx < w; sx += 40) { x.beginPath(); x.moveTo(sx, top); x.lineTo(sx + 18, h - wallH); x.moveTo(sx + 18, top); x.lineTo(sx, h - wallH); x.stroke(); }
      const rows = 7, rh = (h - wallH - top) / rows;
      for (let r = 0; r < rows; r++) { x.fillStyle = hz(r % 2 ? '#c8ccd0' : '#aab1b8', 0.1); x.fillRect(0, top + r * rh + rh * 0.55, w, rh * 0.3); }
      for (let r = 0; r < rows; r++) for (let px = R.range(0, 20); px < w; px += R.range(9, 40)) {
        const y = top + r * rh, sz = rh * 0.5;
        x.fillStyle = hz(R.pick(SHIRTS), 0.1); x.fillRect(px, y + rh * 0.15, sz, rh * 0.45);
        x.fillStyle = R.pick(SKIN); x.fillRect(px + sz * 0.15, y - rh * 0.1, sz * 0.7, rh * 0.3);
      }
      x.fillStyle = hz('#c3c8cd', 0.15); x.fillRect(0, top - 6, w, 2);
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
      for (let n = 0; n < w / 7; n++) {
        const px = R.range(0, w), cy = crest(px), y = cy + R.range(4, h - cy - wallH - 4), sz = R.range(3, 4.5);
        if (R.chance(0.35)) { x.fillStyle = hz(R.pick(['#c8102e', '#2f5c9e', '#f2c230', '#e8e4da']), 0.15); x.fillRect(px - sz, y + sz * 0.6, sz * 3, sz * 0.7); }
        x.fillStyle = hz(R.pick(SHIRTS), 0.1); x.fillRect(px, y, sz, sz * 1.1);
        x.fillStyle = R.pick(SKIN); x.fillRect(px + sz * 0.15, y - sz * 0.6, sz * 0.7, sz * 0.6);
      }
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
  let px = 0, i = 0;
  while (px < w) { const bw = 70 + R.range(0, 50); x.fillStyle = hz(ADS[(i++ + Math.floor(R.range(0, 3))) % ADS.length], 0.1); x.fillRect(px, h - wallH, bw - 2, wallH); px += bw; }
  x.fillStyle = 'rgba(255,255,255,0.25)'; for (let sx = 20; sx < w; sx += 90) x.fillRect(sx, h - wallH * 0.62, 30, wallH * 0.18);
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
  const left = L ? Math.max(0, Math.ceil((race.D - L.s) / LAP - 1e-6)) : 0;
  return { clock: fmtTime(race.t, 0), line: race.done ? 'FINAL' : left <= 1 ? (left ? 'BELL' : 'FINISH') : `${left} LAPS` };
}

// The crowd and bench textures the chase camera fills its stands with.
export function makeChasePatterns() {
  const mk = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), new RNG(w * 31 + h)); return c; };
  return {
    bleach: mk(96, 48, (x, R) => {
      for (let y = 0; y < 48; y += 4) { x.fillStyle = (y / 4) % 2 ? '#b9bec4' : '#8f979f'; x.fillRect(0, y, 96, 4); }
      for (let y = 3; y < 48; y += 8) for (let xx = R.range(0, 10); xx < 96; xx += R.range(5, 16)) {
        x.fillStyle = R.pick(SHIRTS); x.fillRect(xx, y, 2, 2.4); x.fillStyle = R.pick(SKIN); x.fillRect(xx + 0.3, y - 1.2, 1.4, 1.2);
      }
    }),
    berm: mk(96, 48, (x, R) => {
      for (let n = 0; n < 26; n++) {
        const xx = R.range(0, 94), y = R.range(2, 46);
        if (R.chance(0.3)) { x.fillStyle = R.pick(['#c8102e', '#2f5c9e', '#f2c230', '#e8e4da']); x.fillRect(xx - 1, y + 1.4, 5, 1.4); }
        x.fillStyle = R.pick(SHIRTS); x.fillRect(xx, y, 2, 2.2); x.fillStyle = R.pick(SKIN); x.fillRect(xx + 0.3, y - 1.2, 1.4, 1.2);
      }
    }),
  };
}
