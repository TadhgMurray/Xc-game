// Track and indoor venues in detail, for both cameras: the surface (a fine rubber grain,
// lane one worn darker), its markings (the kerb, lane lines, lane numbers, staggered
// starts, the 800 m break line and relay zones), the infield (mown stripes, long-jump and
// pole-vault runways, the high-jump fan, the javelin arc, the discus cage and throwing
// sectors, the water jump; indoors a straightaway, runways and mats on the arena floor)
// and the structure of the stands (seat rows in colour blocks by section, aisles,
// vomitories, a concourse, the roof's shadow, a crowd that is fuller near the finish, and
// advertising boards with wordmarks).
//
// Everything is seeded from position, so nothing shimmers, and the textures are drawn once
// per venue and cached. The side view (scene.js) calls sideTrackGround and sideTrack; the
// camera behind (chase.js) calls chaseTrackside, chaseInfield, chaseLanes, chaseTrackGrain
// and chaseInfieldItems.

import { RNG, mix, shade, rgba, clamp, hashStr } from '../util.js';
import { ovalOf, acrossOn } from '../data/oval.js';
import { eventPlan, detourDepth } from '../sim/trackEvents.js';
import { SC3000 } from '../data/events.js';
import { sideGround, standPush } from './steeple.js';
import { sideBankFace, sideBankShade, sideFarTrack, sideFarBoards } from './bank.js';

const TAU = Math.PI * 2;
const H1 = (i, salt) => {
  let x = (Math.imul(i | 0, 374761393) + Math.imul(salt, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};
// what a crowd wears, seen from across a stadium: mostly dark and neutral, some colour
const SHIRTS = ['#2a2f3a', '#1e2230', '#3b3f47', '#55606e', '#e6e2d8', '#c9c3b6', '#8f2a2a', '#2c4f86', '#c08a2a', '#3f6b45', '#d8d2c4', '#5a4a6a', '#b0402e', '#1f2a44', '#eeebe4', '#704030', '#6d7680', '#c8102e', '#f2c230', '#4f86c0'];
const SKIN = ['#f1c9a5', '#d19a6e', '#8d5a3b', '#5a3624', '#e5b48f'];
const AD_COLS = ['#1d3f8a', '#c8102e', '#f2f2f2', '#14532d', '#111111', '#f2c230', '#0f6e8c', '#e86a1c'];
// made-up sponsor wordmarks: nothing real
const WORDS = ['HARRIER', 'ATHLETICS', 'RUN CLUB', 'SPIKES', 'TRACK', 'TIMING', 'WATER', 'SPORT', 'STRIDE', 'PACE', 'CITY BANK', 'RADIO'];
const SAND = '#d9c08e', MAT_BLUE = '#2b5fa8', MAT_RED = '#b8322e';

// Seat colours by venue: two colours that alternate by section, or a mosaic of them.
// These are a look for each stadium, not a record of its real seats.
const SEATS = {
  hayward: { c: ['#2c4a35', '#3a5d43'] },
  drake: { c: ['#2d4c7a', '#3a5c8e'] },
  hilmer: { c: ['#545b63', '#646b73'] },
  franklinfield: { c: ['#6e2a31', '#2d466e'], mosaic: true },
  myers: { c: ['#8a4a22', '#9c5a2c'] },
  stanford: { c: ['#6f2430', '#7d2c38'] },
  arcadia: { c: ['#b9bec4', '#a7aeb5'] },
  icahn: { c: ['#2a4f80', '#355f94'] },
  bislett: { c: ['#4f565e', '#5e666f'] },
  louis2: { c: ['#a3302c', '#cfcfcc'], mosaic: true },
  letzigrund: { c: ['#3a4048', '#2e5a7a'] },
  armory: { c: ['#6e2230', '#7f2a38'] },
  bu: { c: ['#7a2228', '#3b3e45'] },
  tyson: { c: ['#6d1d2b', '#7d2433'] },
  abq: { c: ['#2f4f7a', '#3f4a56'] },
  tracknb: { c: ['#3b4048', '#8c2b2b'] },
};
export function seatsFor(course) {
  if (SEATS[course.id]) return SEATS[course.id];
  const sets = [['#2f4f6f', '#3a5f82'], ['#33483a', '#41594a'], ['#6a2a31', '#7c343b'], ['#4a5058', '#5a616a']];
  return { c: sets[hashStr(course.id || 'x') % sets.length] };
}

// How full the stands are at lap position p: fullest along the home straight and the
// finish, thinner round the far side; a small meet is thinner everywhere.
export function crowdAt(course, p) {
  const g = ovalOf(course), L = g.lap;
  p = ((p % L) + L) % L;
  const home0 = L - g.str;
  const dHome = p >= home0 ? 0 : p < 12 ? 0 : Math.min(p - 12, home0 - p);
  const near = clamp(1 - dHome / 45, 0, 1);
  const big = clamp((course.theme?.crowd ?? 1) / 2.2, 0.35, 1);
  return clamp(big * (0.5 + 0.5 * near), 0.15, 1);
}

// ------------------------------------------------------------------ stands, painted
// One stand's seating seen face on: rows from the back (top) to the front (bottom), seat
// backs coloured by section, the crowd, stairs between sections, vomitories under a
// concourse, and the roof's shadow over the upper rows. `ov`, if given, gets the seats some
// of those people sit in, drawn empty: laid over the full crowd it thins it out.
export function paintStand(x, o, ov = null) {
  const R = new RNG(o.seed | 0);
  const { x0, y0, w, h, pxm } = o;
  const rows = Math.max(3, o.rows | 0), rh = h / rows;
  const seat = o.seat || ['#4a5058', '#5a616a'];
  const secW = Math.max(20, (o.section || 14) * pxm), aw = o.aisle === false ? 0 : Math.max(1.5, 1.1 * pxm);
  const seatW = Math.max(1.2, 0.5 * pxm), riser = o.riser || '#3a3f46';
  const conc = o.concourse ? Math.round(rows * o.concourse) : -9;
  const dens = o.density ?? 0.85, drop = o.drop ?? 0.55;
  const secF = (si) => 0.78 + 0.22 * H1(si + (o.seed | 0), 7);
  const secOf = (px) => Math.floor((px - x0) / secW);
  const inAisle = (px) => aw && (px - x0) - secOf(px) * secW < aw;
  const inVom = (px, r) => conc > 0 && r > conc && r <= conc + 3 && Math.abs((px - x0) - secOf(px) * secW - secW * 0.55) < 1.4 * pxm;
  x.fillStyle = riser; x.fillRect(x0, y0, w, h);
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * rh;
    if (r === conc) {
      x.fillStyle = o.walk || '#8d949b'; x.fillRect(x0, y, w, rh);
      x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(x0, y + rh * 0.78, w, rh * 0.22);
      continue;
    }
    for (let sx = x0, si = 0; sx < x0 + w; sx += secW, si++) {
      x.fillStyle = seat[si % seat.length];
      x.fillRect(sx, y + rh * 0.28, Math.min(secW, x0 + w - sx), rh * 0.58);
    }
    if (o.mosaic) for (let px = x0; px < x0 + w; px += seatW) if (H1(Math.round(px * 7) + r * 9173, 3) < 0.4) { x.fillStyle = seat[(secOf(px) + 1) % seat.length]; x.fillRect(px, y + rh * 0.28, seatW, rh * 0.58); }
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(x0, y + rh * 0.86, w, rh * 0.14);
    for (let px = x0 + R.range(0, seatW); px < x0 + w; px += seatW * R.range(0.92, 1.12)) {
      const u = R.next(), dr = R.next(), cs = R.next(), ck = R.next();
      if (inAisle(px) || inVom(px, r)) continue;
      if (u > dens * secF(secOf(px))) continue;
      const bw = seatW * (seatW >= 7 ? 0.78 : 0.9);
      x.fillStyle = SHIRTS[Math.floor(cs * SHIRTS.length)];
      if (seatW >= 7) {
        // big enough to draw: shoulders, a head, some with a cap or dark hair
        x.fillRect(px, y + rh * 0.4, bw, rh * 0.48); x.fillRect(px + bw * 0.12, y + rh * 0.34, bw * 0.76, rh * 0.08);
        x.fillStyle = SKIN[Math.floor(ck * SKIN.length)]; x.beginPath(); x.arc(px + bw / 2, y + rh * 0.22, Math.min(bw * 0.27, rh * 0.16), 0, TAU); x.fill();
        if (dr > 0.7) { x.fillStyle = dr > 0.85 ? SHIRTS[Math.floor(u * 97) % SHIRTS.length] : '#2a2420'; x.fillRect(px + bw * 0.24, y + rh * 0.06, bw * 0.52, rh * 0.09); }
      } else {
        x.fillRect(px, y + rh * 0.32, bw, rh * 0.56);
        x.fillStyle = SKIN[Math.floor(ck * SKIN.length)]; x.fillRect(px + bw * 0.2, y + rh * 0.04, bw * 0.6, rh * 0.3);
      }
      if (ov && dr < drop) {
        ov.fillStyle = riser; ov.fillRect(px - 0.3, y + rh * 0.02, bw + 0.6, rh * 0.28);
        ov.fillStyle = o.mosaic ? seat[0] : seat[secOf(px) % seat.length]; ov.fillRect(px - 0.3, y + rh * 0.28, bw + 0.6, rh * 0.6);
      }
    }
  }
  // stairs between the sections, with a handrail down the middle
  if (aw) for (let sx = x0; sx < x0 + w; sx += secW) {
    x.fillStyle = o.stair || '#9aa1a8'; x.fillRect(sx, y0, aw, h);
    x.fillStyle = 'rgba(0,0,0,0.22)';
    for (let r = 0; r < rows; r++) x.fillRect(sx, y0 + r * rh + rh * 0.8, aw, Math.max(0.6, rh * 0.2));
    if (aw > 3) { x.fillStyle = 'rgba(235,238,240,0.7)'; x.fillRect(sx + aw / 2 - 0.4, y0, 0.8, h); }
  }
  // vomitories: tunnel mouths under the concourse
  if (conc > 0) for (let sx = x0; sx < x0 + w; sx += secW) {
    const cx = sx + secW * 0.55, vw = 2.8 * pxm, vy = y0 + (conc + 1) * rh, vh = rh * 3;
    x.fillStyle = '#16191d'; x.fillRect(cx - vw / 2, vy, vw, vh);
    x.fillStyle = 'rgba(220,224,228,0.6)'; x.fillRect(cx - vw / 2 - 1, vy, 1, vh); x.fillRect(cx + vw / 2, vy, 1, vh);
  }
  const tint = (c, fn) => { c.save(); c.globalCompositeOperation = 'source-atop'; fn(c); c.restore(); };
  // the roof's shadow: a hard-edged band over the upper rows
  if (o.shadow) for (const c of ov ? [x, ov] : [x]) tint(c, (c) => {
    const sy = y0 + h * o.shadow;
    c.fillStyle = 'rgba(8,12,20,0.38)'; c.fillRect(x0, y0, w, sy - y0);
    const g = c.createLinearGradient(0, sy, 0, sy + Math.max(2, rh * 1.5));
    g.addColorStop(0, 'rgba(8,12,20,0.38)'); g.addColorStop(1, 'rgba(8,12,20,0)');
    c.fillStyle = g; c.fillRect(x0, sy, w, Math.max(2, rh * 1.5));
  });
  // indoors: the rows near the rail catch the arena lights, the back rows fall into gloom
  if (o.gloom) for (const c of ov ? [x, ov] : [x]) tint(c, (c) => {
    const g = c.createLinearGradient(0, y0, 0, y0 + h);
    g.addColorStop(0, `rgba(6,8,12,${o.gloom})`); g.addColorStop(1, 'rgba(6,8,12,0)');
    c.fillStyle = g; c.fillRect(x0, y0, w, h);
  });
}

// Advertising boards along the edge of the track: panels of colour with a wordmark.
export function paintAds(x, x0, y0, w, h, pxm, seed, hz = (c) => c, boardM = 6) {
  const R = new RNG(seed | 0);
  let px = x0, i = Math.floor(R.range(0, AD_COLS.length));
  x.save(); x.beginPath(); x.rect(x0, y0, w, h); x.clip();
  while (px < x0 + w) {
    const bw = Math.max(30, boardM * pxm * R.range(0.85, 1.2));
    const col = AD_COLS[i % AD_COLS.length], light = col === '#f2f2f2' || col === '#f2c230';
    x.fillStyle = hz(col); x.fillRect(px, y0, bw - 1, h);
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(px + bw - 1, y0, 1, h);
    x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(px, y0, bw - 1, Math.max(1, h * 0.12));
    const word = WORDS[Math.floor(R.range(0, WORDS.length))];
    if (h >= 6) {
      let fs = h * 0.62;
      x.font = `800 ${fs}px "Barlow Condensed", sans-serif`;
      const tw = x.measureText(word).width;
      if (tw > bw * 0.82) { fs *= (bw * 0.82) / tw; x.font = `800 ${fs}px "Barlow Condensed", sans-serif`; }
      x.fillStyle = hz(light ? '#16243b' : R.next() < 0.25 ? '#f2c230' : '#ffffff');
      x.textAlign = 'center'; x.textBaseline = 'middle';
      // on a long board the word is drawn wider, up to a little over twice its width
      const st = Math.min(2.2, Math.max(1, (bw * 0.55) / Math.min(tw, bw * 0.82)));
      x.save(); x.translate(px + bw / 2, y0 + h * 0.56); x.scale(st, 1); x.fillText(word, 0, 0); x.restore();
    } else {
      x.fillStyle = hz(light ? '#16243b' : '#ffffff'); x.fillRect(px + bw * 0.25, y0 + h * 0.4, bw * 0.5, Math.max(1, h * 0.22));
    }
    px += bw; i += 1 + Math.floor(R.range(0, 3));
  }
  x.restore();
}

// ------------------------------------------------------------------ the oval's markings
// Painted marks by lap position for each lane: [lap position of lane 1, metres added per
// lane outwards, colour, kind]. A rough copy of a real marking plan, kept simple: the 400 m
// and 200 m starts are staggered, the 800 m break line crosses lanes 2 to 8 where the back
// straight begins, relay changeover zones are marked by coloured bars.
export function trackMarks(course) {
  const g = ovalOf(course), L = g.lap, f = L / 400, out = [];
  const lane = (p, st, col, kind, from = 1) => { for (let k = from; k <= g.lanes; k++) out.push({ p: (((p + st * (k - 1)) % L) + L) % L, k, col, kind }); };
  if (!g.indoor) {
    lane(0, 7.04, '#ffffff', 'line', 2); // 400 m start, staggered (lane 1 starts on the finish line)
    lane(200, 3.52, '#ffffff', 'line'); // 200 m start
    lane(g.bend, 0, '#2f9e4a', 'line', 2); // 800 m break line
    for (const p of [300 - 10, 300 + 20]) lane(p, 3.52, '#f2c230', 'bar'); // 4x100 m zones
    for (const p of [390, 10]) lane(p, 0, '#2f6fd6', 'bar'); // 4x400 m zones
    lane(100, 3.52, '#f2c230', 'tri');
  } else {
    lane(0, 3.6 * f * 2, '#ffffff', 'line', 2); // 200 m start
    lane(g.bend, 0, '#2f9e4a', 'line', 2); // the break line
    for (const p of [L - 10, 10]) lane(p, 0, '#2f6fd6', 'bar'); // relay zone
  }
  return out.sort((a, b) => a.p - b.p);
}

// The infield, as seen from the side camera: items by the lap position of the near track
// (p0..p1) and how far across the infield they lie (fr: 0 at the near kerb, 1 at the far
// one). Each straight-side item also appears mirrored, as it is seen from the far side.
function sideLayout(course) {
  const g = ovalOf(course), L = g.lap, b = g.bend, s = g.str, items = [];
  if (!g.indoor) {
    items.push({ k: 'runway', p0: L - s + 6, p1: L - 30, fr: 0.12, w: 1.22, pit: 9, boards: [11, 2] }); // long and triple jump
    items.push({ k: 'fan', p: b / 2, fr: 0.5, r: 22, rf: 0.5 }); // high jump: the fan of track surface in the D
    items.push({ k: 'mat', p: b / 2 - 3, fr: 0.48, l: 3, wf: 0.24, col: MAT_BLUE, bar: true }); // high jump mat
    items.push({ k: 'runway', p0: 6, p1: 32, fr: 0.2, w: 1.22, mat: 5 }); // pole vault
    items.push({ k: 'runway', p0: b - 6, p1: b - 32, fr: 0.78, w: 4, arc: true }); // javelin
    items.push({ k: 'sector', p: b + s + b * 0.34, fr: 0.6, len: 40 }); // discus and hammer sector
    items.push({ k: 'circle', p: b + s + b * 0.34, fr: 0.6, cage: true });
    items.push({ k: 'circle', p: b + s + b * 0.7, fr: 0.32, board: true }); // shot put
    items.push({ k: 'sector', p: b + s + b * 0.7, fr: 0.32, len: 18 });
  } else {
    items.push({ k: 'straight', p0: L - s - 14, p1: L + 6, fr0: 0.36, fr1: 0.7, lanes: 6 }); // the sprint straightaway
    items.push({ k: 'runway', p0: b + 2, p1: b + s + 8, fr: 0.16, w: 1.22, mat: 5 }); // pole vault, its mat in the bend
    items.push({ k: 'runway', p0: L - s - 4, p1: L - 8, fr: 0.12, w: 1.22, pit: 7, boards: [9, 1] }); // long jump
    items.push({ k: 'mat', p: b / 2 - 2, fr: 0.5, l: 5, dm: 2, apron: 9, col: MAT_BLUE, bar: true }); // high jump: a 5 m by 4 m mat on a patch of track
    items.push({ k: 'circle', p: b + s + b / 2, fr: 0.55, board: true }); // shot put
    items.push({ k: 'sector', p: b + s + b / 2, fr: 0.55, len: 12 });
  }
  return items;
}
// the steeplechase water jump's lap position and depth off lane one, if the venue has one
export function waterJump(course) {
  if (course.indoor) return null;
  const plan = eventPlan(course, SC3000);
  return plan?.steeple || null;
}

// ------------------------------------------------------------------ side view
const cacheOf = (sc) => {
  const key = `${sc.course.id}|${sc.gfx}|${sc.dpr}`;
  if (sc._tsc?.key === key) return sc._tsc;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), R = new RNG(hashStr(sc.course.id) + 5);
  const surf = sc.course.surface || '#b5523b', real = sc.gfx === 'real';
  // rubber crumb: fine light and dark grains
  if (real) for (let i = 0; i < 2600; i++) {
    const px = R.next() * 128, py = R.next() * 128, r = 0.35 + R.next() * 0.7;
    x.fillStyle = R.next() < 0.5 ? rgba(shade(surf, -0.35), 0.4) : rgba(mix(surf, '#fff4e4', 0.45), 0.32);
    x.fillRect(px, py, r * 1.6, r);
  }
  sc._tsc = { key, grain: sc.ctx.createPattern(c, 'repeat'), marks: trackMarks(sc.course), items: sideLayout(sc.course), water: waterJump(sc.course), ads: null };
  return sc._tsc;
};

// The ground of a stadium from the side: the infield in mown stripes, and the strip
// between the camera and the track. It takes the place of the open-country ground.
export function sideTrackGround(sc, ctx, s0, s1) {
  const { W, H, theme } = sc, tr = sc.track, D = tr.D, ppm = sc.ppm;
  const indoor = !!sc.course.indoor, w = tr.widthAt(clamp(sc.camS, 0, D));
  const td = sc.topDepth, f0 = td - 3.6;
  const yFar = sc.farTreeBase, yK = sc.ly(sc.camS, w), yF = sc.ly(sc.camS, f0);
  const base = theme.grass;
  // the whole floor first
  const g = ctx.createLinearGradient(0, yFar, 0, H);
  if (indoor) { g.addColorStop(0, shade(base, -0.3)); g.addColorStop(0.5, shade(base, -0.08)); g.addColorStop(1, shade(base, -0.18)); }
  else { g.addColorStop(0, mix(base, theme.sky[1], 0.3)); g.addColorStop(0.45, base); g.addColorStop(1, shade(base, -0.12)); }
  ctx.fillStyle = g; ctx.fillRect(0, yFar, W, H - yFar);
  if (!indoor) {
    // mown stripes across the infield, five metres wide, fixed to the ground
    const a = Math.floor(s0 / 5) * 5;
    for (let s = a; s < s1 + 5; s += 5) {
      const x0 = sc.sx(s), x1 = sc.sx(s + 5);
      ctx.fillStyle = Math.floor(s / 5) % 2 ? 'rgba(10,30,5,0.06)' : 'rgba(255,250,215,0.1)'; ctx.fillRect(x0, yF, x1 - x0, yK - yF + 2);
    }
    if (sc.tex) {
      sc.tex.grass.setTransform(new DOMMatrix().translate(-((sc.camS * ppm) % 192), 0).scale(clamp(ppm / 30, 0.6, 1.4), clamp(ppm / 30, 0.6, 1.4) * 0.5));
      ctx.globalAlpha = 0.7; ctx.fillStyle = sc.tex.grass; ctx.fillRect(0, yF, W, yK - yF + 2); ctx.globalAlpha = 1;
    }
    // a little haze over the far half of the infield
    const hz = ctx.createLinearGradient(0, yF, 0, yK);
    hz.addColorStop(0, rgba(theme.sky[1], 0.22)); hz.addColorStop(1, rgba(theme.sky[1], 0));
    ctx.fillStyle = hz; ctx.fillRect(0, yF, W, yK - yF);
  } else {
    // the arena floor: soft pools of light from the roof, seen flattened
    ctx.globalAlpha = 0.45;
    for (let s = Math.floor(s0 / 12) * 12; s < s1 + 12; s += 12) {
      const x = sc.sx(s + 6), r = 7 * ppm;
      ctx.drawImage(poolSprite(), x - r, yF, 2 * r, yK - yF);
    }
    ctx.globalAlpha = 1;
  }
  // between the camera and the track: an apron of track surface, then the edge of the stand
  const surf = sc.course.surface || '#b5523b';
  ctx.fillStyle = shade(surf, -0.1);
  ctx.beginPath();
  for (let s = s0; s <= s1 + 2; s += 2) ctx.lineTo(sc.sx(s), sc.ly(s, 0));
  for (let s = s1 + 2; s >= s0; s -= 2) ctx.lineTo(sc.sx(s), sc.ly(s, -1.6));
  ctx.fill();
  const yA = sc.gy(sc.camS) + 1.6 * sc.dpm;
  if (sc.geom?.bank) sideBankFace(sc, ctx, s0, s1, yA); // a near bend's outer face (bank.js)
  if (indoor) { ctx.fillStyle = '#26292f'; ctx.fillRect(0, yA, W, H - yA); }
  else { ctx.fillStyle = shade(theme.rough, -0.1); ctx.fillRect(0, yA, W, H - yA); }
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(0, yA - 1, W, Math.max(1, ppm * 0.04));
}

// The track itself from the side: grain and wear, lane lines and the kerb, the marks and
// lane numbers, then the infield's field-event areas and the far side of the oval.
export function sideTrack(sc, ctx, a, b, s0, s1) {
  const C = cacheOf(sc), tr = sc.track, D = tr.D, ppm = sc.ppm, g = sc.geom, indoor = !!sc.course.indoor;
  const w = tr.widthAt(clamp(a, 0, D)), nl = g.lanes, lw = w / nl, surf = sc.course.surface || '#b5523b';
  const L = g.lap, off = tr.offset || 0;
  const band = (d0, d1, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    for (let s = a; s <= b; s += 2) ctx.lineTo(sc.sx(s), sc.ly(s, d0));
    for (let s = b; s >= a; s -= 2) ctx.lineTo(sc.sx(s), sc.ly(s, d1));
    ctx.closePath(); ctx.fill();
  };
  // lane one is darker and more worn (it is at the top, along the kerb), lane two a little
  band(w - lw, w, rgba(shade(surf, -0.4), 0.16));
  band(w - lw * 0.75, w - lw * 0.25, rgba(shade(surf, -0.4), 0.08));
  band(w - 2 * lw, w - lw, rgba(shade(surf, -0.4), 0.06));
  // the rubber's grain, fixed to the track (the cartoon style keeps the flat colour)
  if (sc.gfx === 'real') {
    C.grain.setTransform(new DOMMatrix().translate(-((sc.camS * ppm) % 128), sc.gy(sc.camS)).scale(clamp(ppm / 40, 0.5, 1.5), clamp(ppm / 40, 0.5, 1.5) * 0.45));
    ctx.imageSmoothingEnabled = false; band(0, w, C.grain); ctx.imageSmoothingEnabled = true;
  }
  if (g.bank) sideBankShade(sc, ctx, a, b, w);
  // lane lines, crisp; the inside one is the kerb, raised and white with its shadow
  for (let k = 0; k < nl; k++) {
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = Math.max(1, ppm * 0.035);
    ctx.beginPath();
    for (let s = a; s <= b; s += 2) { const y = sc.ly(s, k * lw); s === a ? ctx.moveTo(sc.sx(s), y) : ctx.lineTo(sc.sx(s), y); }
    ctx.stroke();
  }
  band(w, w + 0.18, 'rgba(0,0,0,0.25)');
  band(w - 0.02, w + 0.1, '#f4f4f0');
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1;
  ctx.beginPath(); for (let s = a; s <= b; s += 2) ctx.lineTo(sc.sx(s), sc.ly(s, w - 0.02)); ctx.stroke();
  // starts, the break line and relay zones: short marks across each lane (lane 1 at the top)
  const sOf = (p) => { const s = p - off; return s + Math.ceil((a - 1 - s) / L) * L; };
  for (const m of C.marks) {
    for (let s = sOf(m.p); s < b + 1; s += L) {
      const dTop = w - (m.k - 1) * lw, dBot = w - m.k * lw, x = sc.sx(s);
      if (m.kind === 'bar') { ctx.fillStyle = m.col; ctx.beginPath(); ctx.moveTo(x - ppm * 0.25, sc.ly(s, dTop - lw * 0.15)); ctx.lineTo(x + ppm * 0.25, sc.ly(s, dTop - lw * 0.15)); ctx.lineTo(x + ppm * 0.25, sc.ly(s, dTop - lw * 0.3)); ctx.lineTo(x - ppm * 0.25, sc.ly(s, dTop - lw * 0.3)); ctx.fill(); continue; }
      if (m.kind === 'tri') { ctx.fillStyle = m.col; ctx.beginPath(); ctx.moveTo(x - ppm * 0.3, sc.ly(s, dTop - lw * 0.1)); ctx.lineTo(x + ppm * 0.3, sc.ly(s, dTop - lw * 0.1)); ctx.lineTo(x, sc.ly(s, dTop - lw * 0.4)); ctx.fill(); continue; }
      ctx.strokeStyle = m.col; ctx.lineWidth = Math.max(1.5, ppm * 0.06);
      ctx.beginPath(); ctx.moveTo(x, sc.ly(s, dTop)); ctx.lineTo(x, sc.ly(s, dBot)); ctx.stroke();
    }
  }
  // lane numbers just past the finish line and at the 200 m start, read from the stands
  for (const pN of indoor ? [2.2] : [2.2, 202.2]) for (let s = sOf(pN); s < b + 2; s += L) {
    const x = sc.sx(s);
    if (x < -40 || x > sc.W + 40) continue;
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(lw * ppm * 0.95)}px "Barlow Condensed", sans-serif`;
    for (let k = 1; k <= nl; k++) {
      const y = sc.ly(s, w - (k - 0.5) * lw);
      ctx.setTransform(sc.dpr, 0, 0, sc.dpr * (sc.dpm / ppm) * 1.25, x * sc.dpr, y * sc.dpr);
      ctx.fillText(String(k), 0, 0);
    }
    ctx.restore();
  }
  sideInfield(sc, ctx, C, a, b, w);
  if (sc.race.steeple) sideGround(sc, ctx, s0, s1); // the water jump and the path to it
}

// the infield's field-event areas, the far straight and the boards in front of the far stand
function sideInfield(sc, ctx, C, a, b, w) {
  const tr = sc.track, ppm = sc.ppm, g = sc.geom, L = g.lap, off = tr.offset || 0, indoor = !!sc.course.indoor;
  const td = sc.topDepth, surf = sc.course.surface || '#b5523b';
  if (td - w <= 6) return;
  const f0 = td - 3.6, f1 = td - 1.0, inW = f0 - w - 0.6;
  // indoors the whole infield (twice the bend radius across) is squeezed into the band between
  // the kerbs, and so is anything laid on it: a pit or a mat is as deep, in that band, as its
  // share of the infield, and sits well clear of the near lanes
  const kz = indoor ? clamp(inW / (2 * g.R), 0.15, 1) : 1;
  const dOf = (fr) => w + 0.3 + fr * inW;
  const y = (s, fr) => sc.ly(s, dOf(fr));
  const sOf = (p) => { const s = p - off; return s + Math.ceil((a - 60 - s) / L) * L; };
  const rect = (s0, s1, d0, d1, col) => { ctx.fillStyle = col; const x0 = sc.sx(s0), x1 = sc.sx(s1); ctx.fillRect(Math.min(x0, x1), sc.ly(s0, d1), Math.abs(x1 - x0), sc.ly(s0, d0) - sc.ly(s0, d1)); };
  // indoors the straightaway and runways are laid on the arena floor: a little of the floor's
  // dimness over them and a dark seam round them, so they sit in it rather than float on it
  const laid = (s0, s1, d0, d1) => {
    if (!indoor) return;
    const x0 = Math.min(sc.sx(s0), sc.sx(s1)), x1 = Math.max(sc.sx(s0), sc.sx(s1)), y0 = sc.ly(s0, d1), y1 = sc.ly(s0, d0);
    ctx.fillStyle = 'rgba(40,44,52,0.16)'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.strokeStyle = 'rgba(10,12,16,0.4)'; ctx.lineWidth = 1; ctx.strokeRect(x0 - 0.5, y0 - 0.5, x1 - x0 + 1, y1 - y0 + 1);
  };
  // a landing mat: its top hpx above the floor, its front face down to the floor (a band of
  // the base colour along the bottom if given), and its shadow on the floor
  const box = (s0, s1, dF, dB, hpx, top, front, base) => {
    const x0 = sc.sx(s0), x1 = sc.sx(s1), yB = sc.ly(s0, dB), yF = sc.ly(s0, dF);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x0 + 1, yF - 1, x1 - x0 + 2, 3);
    ctx.fillStyle = top; ctx.fillRect(x0, yB - hpx, x1 - x0, Math.max(1, yF - yB));
    ctx.fillStyle = front; ctx.fillRect(x0, yF - hpx, x1 - x0, hpx);
    if (base) { ctx.fillStyle = base; ctx.fillRect(x0, yF - hpx * 0.45, x1 - x0, hpx * 0.45); }
    ctx.strokeStyle = 'rgba(10,12,16,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(x0 - 0.5, yB - hpx - 0.5, x1 - x0 + 1, yF - yB + hpx + 1);
  };
  const lineAt = (s, d0, d1, col, lwid = 1) => { ctx.strokeStyle = col; ctx.lineWidth = lwid; ctx.beginPath(); ctx.moveTo(sc.sx(s), sc.ly(s, d0)); ctx.lineTo(sc.sx(s), sc.ly(s, d1)); ctx.stroke(); };
  const each = (fn) => {
    for (const it of C.items) {
      const mirror = (it.fr != null && Math.abs(it.fr - 0.5) > 0.05 && it.k !== 'fan') || it.k === 'straight';
      for (const m of mirror ? [0, 1] : [0]) {
        const P = (p) => (m ? acrossOn(g, p) : p), F = (fr) => (m ? 1 - fr : fr);
        fn(it, P, F, m);
      }
    }
  };
  const vis = (s0, s1) => Math.max(s0, s1) > a - 2 && Math.min(s0, s1) < b + 2;
  // flat things first
  each((it, P, F) => {
    if (it.k === 'straight') {
      for (let s = sOf(Math.min(P(it.p0), P(it.p1))); s < b + 60; s += L) {
        const len = it.p1 - it.p0, sA = s, sB = s + len;
        if (!vis(sA, sB)) continue;
        const d0 = dOf(Math.min(F(it.fr0), F(it.fr1))), d1 = dOf(Math.max(F(it.fr0), F(it.fr1)));
        rect(sA, sB, d0, d1, surf); laid(sA, sB, d0, d1);
        for (let k = 0; k <= it.lanes; k++) { const dd = d0 + ((d1 - d0) * k) / it.lanes; ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(sc.sx(sA), sc.ly(sA, dd) - 0.5, sc.sx(sB) - sc.sx(sA), 1); }
        lineAt(sA + 4, d0, d1, 'rgba(255,255,255,0.9)', 2); lineAt(sB - 6, d0, d1, 'rgba(255,255,255,0.9)', 2);
      }
      return;
    }
    if (it.k === 'runway') {
      // a runway along the straight, then a sand pit, a mat or a throwing arc at its end
      const pA = P(it.p0), pB = P(it.p1), dir = Math.sign(it.p1 - it.p0) * (pB === it.p1 ? 1 : -1);
      for (let s = sOf(pA); s < b + 60; s += L) {
        const sB = s + dir * Math.abs(it.p1 - it.p0), fr = F(it.fr), d = dOf(fr), half = it.w * 0.5 * kz;
        const end = it.pit || it.mat || (it.arc ? 1 : 0);
        if (!vis(s, sB + dir * end)) continue;
        rect(Math.min(s, sB), Math.max(s, sB), d - half, d + half, it.arc ? mix(surf, '#c9c2b4', 0.15) : surf); laid(s, sB, d - half, d + half);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        for (const e of [-half, half]) ctx.fillRect(Math.min(sc.sx(s), sc.sx(sB)), sc.ly(s, d + e) - 0.5, Math.abs(sc.sx(sB) - sc.sx(s)), 1);
        if (it.pit) {
          const s2 = sB + dir * it.pit;
          rect(Math.min(sB, s2), Math.max(sB, s2), d - 1.5 * kz, d + 1.5 * kz, shade(SAND, -0.15));
          rect(Math.min(sB, s2) + 0.15, Math.max(sB, s2) - 0.15, d - 1.35 * kz, d + 1.35 * kz, SAND);
          laid(Math.min(sB, s2), Math.max(sB, s2), d - 1.5 * kz, d + 1.5 * kz);
          ctx.fillStyle = 'rgba(120,96,60,0.35)';
          for (let k = 0; k < 6; k++) { const ss = Math.min(sB, s2) + 1 + H1(k, 41) * (it.pit - 2); ctx.fillRect(sc.sx(ss), sc.ly(ss, d + (H1(k, 42) * 2 - 1) * kz), ppm * 0.35, 1.5); }
          for (const bd of it.boards || []) lineAt(sB - dir * bd, d - half, d + half, '#ffffff', Math.max(2, ppm * 0.12));
        }
        if (it.mat) {
          const s2 = sB + dir * it.mat, lo = Math.min(sB, s2), hi = Math.max(sB, s2);
          const hpx = 0.8 * ppm * sc.depthScale(sc.vd(sB, d));
          box(lo, hi, d - 2.5 * kz, d + 2.5 * kz, hpx, MAT_BLUE, shade(MAT_BLUE, -0.25), MAT_RED);
          // the standards either side, and the box
          for (const e of [-1.6 * kz, 1.6 * kz]) { ctx.fillStyle = '#d8d8d2'; ctx.fillRect(sc.sx(sB) - 1, sc.ly(sB, d + e) - 4.8 * ppm * 0.5, 2, 4.8 * ppm * 0.5); }
        }
        if (it.arc) {
          ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1.5, ppm * 0.06);
          ctx.beginPath(); ctx.ellipse(sc.sx(sB), sc.ly(sB, d), 1.2 * ppm, it.w * sc.dpm * 0.6, 0, dir > 0 ? -Math.PI / 2 : Math.PI / 2, dir > 0 ? Math.PI / 2 : Math.PI * 1.5); ctx.stroke();
        }
      }
      return;
    }
    const p = P(it.p);
    for (let s = sOf(p); s < b + 60; s += L) {
      const fr = F(it.fr), d = dOf(fr);
      if (it.k === 'fan') {
        if (!vis(s - it.r, s + it.r)) continue;
        ctx.fillStyle = surf; ctx.beginPath(); ctx.ellipse(sc.sx(s), sc.ly(s, d), it.r * ppm, it.rf * inW * sc.dpm, 0, 0, TAU); ctx.fill();
        if (indoor) { ctx.fillStyle = 'rgba(40,44,52,0.16)'; ctx.fill(); } // laid on the arena floor, as the runways are
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.stroke();
      } else if (it.k === 'mat') {
        if (!vis(s - 4, s + 4)) continue;
        const dd = it.dm ? it.dm * kz : it.wf * inW, hpx = 0.7 * ppm * sc.depthScale(sc.vd(s, d));
        if (it.apron) { const a0 = s - it.apron * 0.6, a1 = s + it.apron, e = 2.5 * dd; rect(a0, a1, d - e, d + e, surf); laid(a0, a1, d - e, d + e); }
        box(s - it.l / 2, s + it.l / 2, d - dd, d + dd, hpx, indoor ? mix(it.col, '#ffffff', 0.22) : it.col, shade(it.col, indoor ? -0.4 : -0.3)); // indoors lit from above
        if (it.bar) {
          const hb = 2.0 * ppm * sc.depthScale(sc.vd(s, d)), xb = sc.sx(s - it.l / 2 - 0.3);
          ctx.fillStyle = '#e8e8e2'; ctx.fillRect(xb - 1, sc.ly(s, d + dd + 0.3) - hb, 2, hb); ctx.fillRect(xb - 1, sc.ly(s, d - dd - 0.3) - hb, 2, hb);
          ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xb, sc.ly(s, d + dd + 0.3) - hb * 0.95); ctx.lineTo(xb, sc.ly(s, d - dd - 0.3) - hb * 0.95); ctx.stroke();
        }
      } else if (it.k === 'sector') {
        if (!vis(s - it.len, s + it.len)) continue;
        // two white lines fanning out from the circle across the grass
        ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1;
        const toward = fr > 0.5 ? -1 : 1, spread = Math.min(inW * 0.4, it.len * 0.3);
        for (const e of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sc.sx(s), sc.ly(s, d)); ctx.lineTo(sc.sx(s + e * it.len * 0.3), sc.ly(s, d + toward * spread)); ctx.stroke(); }
      } else if (it.k === 'circle') {
        if (!vis(s - 4, s + 4)) continue;
        const r = it.cage ? 1.25 : 1.07;
        ctx.fillStyle = '#9c9a94'; ctx.beginPath(); ctx.ellipse(sc.sx(s), sc.ly(s, d), (r + 0.4) * ppm, (r + 0.4) * kz * sc.dpm, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, ppm * 0.04); ctx.beginPath(); ctx.ellipse(sc.sx(s), sc.ly(s, d), r * ppm, r * kz * sc.dpm, 0, 0, TAU); ctx.stroke();
        if (it.board) { ctx.fillStyle = '#f4f4f0'; ctx.fillRect(sc.sx(s) - r * ppm * 0.6, sc.ly(s, d + (fr > 0.5 ? -r : r) * kz) - 2, r * ppm * 1.2, 3); }
      }
    }
  });
  // the steeplechase water jump, inside the second bend (the race's own pit is drawn with
  // its path in a steeplechase)
  const S = C.water;
  if (S && !S.out && !sc.race.steeple) for (let s = sOf(S.pW); s < b + 10; s += L) {
    if (!vis(s - 2, s + 6)) continue;
    const d0 = w - detourDepth(S, S.pW) - 3.66, d1 = d0 + 3.66;
    rect(s - 0.4, s + 4.06, d0 - 0.4, d1 + 0.4, surf);
    const x0 = sc.sx(s), x1 = sc.sx(s + 3.66), gr = ctx.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, '#1f4d63'); gr.addColorStop(0.6, '#3f7f96'); gr.addColorStop(1, '#78aebd');
    ctx.fillStyle = gr; ctx.fillRect(x0, sc.ly(s, d1), x1 - x0, sc.ly(s, d0) - sc.ly(s, d1));
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x0, sc.ly(s, d1), x1 - x0, 1);
    // the fixed barrier on the take-off side: a striped bar on three legs, leaning a little
    // towards the middle of the screen as a lens would show a bar running away from it
    const hb = 0.914 * ppm * sc.depthScale(sc.vd(s, d0)), dir = Math.sign(sc.W / 2 - x0) || 1, X = (dd) => x0 + (dd - (d0 + d1) / 2) * 0.14 * ppm * dir;
    for (const dd of [d0 + 0.1, (d0 + d1) / 2, d1 - 0.1]) { ctx.fillStyle = '#d8d4cb'; ctx.fillRect(X(dd) - 1, sc.ly(s, dd) - hb, 2, hb); }
    for (let i = 0; i < 6; i++) {
      const da = d1 - (i * 3.66) / 6, db = d1 - ((i + 1) * 3.66) / 6, ya = sc.ly(s, da) - hb, yb = sc.ly(s, db) - hb, th = Math.max(2, 0.127 * ppm * 1.3);
      ctx.fillStyle = i % 2 ? '#1b1b1b' : '#f4f2ec';
      ctx.beginPath(); ctx.moveTo(X(da) - 2, ya); ctx.lineTo(X(da) + 2, ya); ctx.lineTo(X(db) + 2, yb); ctx.lineTo(X(db) + 2, yb + th); ctx.lineTo(X(db) - 2, yb + th); ctx.closePath(); ctx.fill();
    }
  }
  // upright things: the discus cage's net on its poles
  each((it, P, F) => {
    if (it.k !== 'circle' || !it.cage) return;
    for (let s = sOf(P(it.p)); s < b + 10; s += L) {
      if (!vis(s - 5, s + 5)) continue;
      const d = dOf(F(it.fr)), sk = ppm * sc.depthScale(sc.vd(s, d)), hgt = 3.6 * sk, R = 3.4;
      const open = F(it.fr) > 0.5 ? -1 : 1; // open towards the middle of the infield
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const ang = (open > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) + (i / 8 - 0.5) * Math.PI * 1.55 + Math.PI;
        pts.push([sc.sx(s + Math.cos(ang) * R), sc.ly(s, d + Math.sin(ang) * R)]);
      }
      ctx.fillStyle = 'rgba(40,46,52,0.22)';
      for (let i = 0; i < 8; i++) { const [xa, ya] = pts[i], [xb, yb] = pts[i + 1]; ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb, yb); ctx.lineTo(xb, yb - hgt); ctx.lineTo(xa, ya - hgt); ctx.fill(); }
      ctx.strokeStyle = 'rgba(40,46,52,0.75)'; ctx.lineWidth = Math.max(1, sk * 0.06);
      ctx.beginPath(); for (const [xp, yp] of pts) { ctx.moveTo(xp, yp); ctx.lineTo(xp, yp - hgt); } ctx.stroke();
      ctx.lineWidth = 1; ctx.beginPath(); pts.forEach(([xp, yp], i) => (i ? ctx.lineTo(xp, yp - hgt) : ctx.moveTo(xp, yp - hgt))); ctx.stroke();
    }
  });
  // the far side of the oval: its lanes, its kerb on the infield side
  const x0s = sc.sx(a), x1s = sc.sx(b);
  if (g.bank) sideFarTrack(sc, ctx, a, b, f0, f1, surf); // rising on its bends (bank.js)
  else {
  ctx.fillStyle = shade(surf, -0.06);
  ctx.fillRect(x0s, sc.ly(a, f1), x1s - x0s, sc.ly(a, f0) - sc.ly(a, f1));
  ctx.fillStyle = rgba(shade(surf, -0.4), 0.15); ctx.fillRect(x0s, sc.ly(a, f0 + 0.45), x1s - x0s, sc.ly(a, f0) - sc.ly(a, f0 + 0.45));
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (let k = 1; k <= 4; k++) { const yy = sc.ly(a, f0 + (k * (f1 - f0)) / 5); ctx.fillRect(x0s, yy - 0.5, x1s - x0s, 1); }
  ctx.fillStyle = '#f4f4f0'; ctx.fillRect(x0s, sc.ly(a, f0) - 1, x1s - x0s, 2);
  }
  // the boards in front of the far stand, with their wordmarks
  const bd = td - 0.6, hh = 0.9 * ppm * sc.depthScale(bd) * 0.4, yb = sc.ly(a, bd);
  // (40 m of them, laid out at 8 px a metre and stretched to the width they are drawn at,
  // which keeps the words sharp)
  if (!C.ads || C.ads.h !== Math.round(hh) || C.ads.ppm !== Math.round(ppm)) {
    const cv = document.createElement('canvas'), hpx = Math.max(8, Math.round(hh * sc.dpr));
    cv.width = Math.min(8000, Math.round(40 * ppm * sc.dpr)); cv.height = hpx;
    const x = cv.getContext('2d'); x.scale(cv.width / 320, sc.dpr);
    paintAds(x, 0, 0, 320, hpx / sc.dpr, 8, hashStr(sc.course.id) + 9, (c) => c, 6);
    C.ads = { cv, h: Math.round(hh), ppm: Math.round(ppm) };
  }
  const tw = 40 * ppm, aw = C.ads.cv.width, ax = -((a * ppm) % tw + tw) % tw;
  if (g.bank) return sideFarBoards(sc, ctx, a, b, bd, C.ads.cv, tw, ax, hh);
  for (let x = sc.sx(a) + ax - tw; x < x1s + tw; x += tw) ctx.drawImage(C.ads.cv, 0, 0, aw, C.ads.cv.height, x, yb - hh, tw, hh);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x0s, yb, x1s - x0s, Math.max(1, hh * 0.12));
}

// ------------------------------------------------------------------ the camera behind
const M = typeof DOMMatrix !== 'undefined' ? new DOMMatrix() : null;
// fill the screen quad Q with a pattern, mapping the texture points t (px) to the screen points P,
// growing it by just over half a pixel so neighbouring quads leave no seam
function quadTex(ctx, pat, Q, P0, P1, P2, t0, t1, t2) {
  const du1 = t1[0] - t0[0], dv1 = t1[1] - t0[1], du2 = t2[0] - t0[0], dv2 = t2[1] - t0[1];
  const den = du1 * dv2 - du2 * dv1;
  if (Math.abs(den) < 1e-9) return;
  const dx1 = P1.x - P0.x, dy1 = P1.y - P0.y, dx2 = P2.x - P0.x, dy2 = P2.y - P0.y;
  M.a = (dx1 * dv2 - dx2 * dv1) / den; M.c = (dx2 * du1 - dx1 * du2) / den;
  M.b = (dy1 * dv2 - dy2 * dv1) / den; M.d = (dy2 * du1 - dy1 * du2) / den;
  M.e = P0.x - M.a * t0[0] - M.c * t0[1]; M.f = P0.y - M.b * t0[0] - M.d * t0[1];
  pat.setTransform(M);
  const cx = (Q[0].x + Q[1].x + Q[2].x + Q[3].x) / 4, cy = (Q[0].y + Q[1].y + Q[2].y + Q[3].y) / 4;
  ctx.fillStyle = pat; ctx.beginPath();
  for (let i = 0; i < 4; i++) { const dx = Q[i].x - cx, dy = Q[i].y - cy, l = Math.hypot(dx, dy) || 1; ctx.lineTo(Q[i].x + (dx / l) * 0.6, Q[i].y + (dy / l) * 0.6); }
  ctx.closePath(); ctx.fill();
}
// A plane between two lines along a segment of track [a, b], textured: the line (o1, h1)
// gets texture row v1, the line (o2, h2) row v2; u runs along the lap at PXM px a metre.
const PXM = 24, TEXM = 40, TEXW = PXM * TEXM;
// `pick(r)` gives [pattern, scale] for a plane whose texture shows r screen pixels for each of
// its own: a smaller copy for far planes, so the seats don't shimmer. Sampling is smooth
// only where the texture is magnified; elsewhere nearest-pixel sampling is close enough and
// much cheaper.
function texPlane(view, ctx, pick, a, b, o1, h1, o2, h2, v1, v2, pA, pB, edge, bands, flip = false) {
  const pts = [];
  for (let i = 0; i <= bands; i++) {
    const t = i / bands, o = o1 + (o2 - o1) * t, hh = h1 + (h2 - h1) * t;
    const A = view.proj(...edge(a, o + pA, hh)), B = view.proj(...edge(b, o + pB, hh));
    if (!A || !B) return false;
    pts.push([A, B, t]);
  }
  const A0 = pts[0][0], An = pts[bands][0], B0 = pts[0][1];
  const r = Math.max(Math.hypot(An.x - A0.x, An.y - A0.y) / Math.abs(v1 - v2), Math.hypot(B0.x - A0.x, B0.y - A0.y) / ((b.s - a.s) * PXM));
  const [pat, ts] = pick(r);
  // flip: the texture reads left to right as seen from the track (ad boards)
  const u0 = ((view.lapPos(a.s) * PXM) % TEXW + TEXW) % TEXW, uA = (flip ? TEXW - u0 : u0) * ts, uB = uA + (flip ? -1 : 1) * (b.s - a.s) * PXM * ts;
  const V = (t) => (v1 + (v2 - v1) * t) * ts;
  ctx.imageSmoothingEnabled = r * ts > 3;
  for (let i = 0; i < bands; i++) {
    const [A0, B0, ta] = pts[i], [A1, B1, tb] = pts[i + 1], va = V(ta), vb = V(tb);
    // the map that is exact at the band's middle, filling the whole quad grown by half a pixel
    const mA = { x: (A0.x + A1.x) / 2, y: (A0.y + A1.y) / 2 }, mB = { x: (B0.x + B1.x) / 2, y: (B0.y + B1.y) / 2 };
    const vm = (va + vb) / 2;
    quadTex(ctx, pat, [A0, B0, B1, A1], mA, mB, { x: mA.x + (A1.x - A0.x) / 2, y: mA.y + (A1.y - A0.y) / 2 }, [uA, vm], [uB, vm], [uA, vb]);
  }
  ctx.imageSmoothingEnabled = true;
  return true;
}

// the stand textures for the camera behind: one per kind and size of stand at a venue
function chaseTex(view, ctx, st) {
  const course = view.sc.course, kind = st[4] || (st[3] >= 16 ? 'grand' : 'open'), key = `${kind}:${st[2]}:${st[3]}`;
  view._stex ||= new Map();
  if (view._stex.has(key)) return view._stex.get(key);
  const dep = st[2], seats = seatsFor(course), seed = hashStr(course.id + key);
  let rows = clamp(Math.round(dep / 0.85), 6, 40), hpx = rows * 12;
  const mk = () => { const c = document.createElement('canvas'); c.width = TEXW; c.height = hpx; return [c, c.getContext('2d')]; };
  const [base, bx] = mk(), [ov, ox] = mk();
  if (kind === 'berm') {
    rows = 12; hpx = 144; base.height = ov.height = hpx;
    const R = new RNG(seed), g = course.theme.grass;
    bx.fillStyle = shade(g, -0.05); bx.fillRect(0, 0, TEXW, hpx);
    for (let i = 0; i < 2600; i++) { bx.fillStyle = R.next() < 0.5 ? rgba(shade(g, -0.3), 0.4) : rgba(mix(g, '#f4f0c8', 0.3), 0.35); bx.fillRect(R.next() * TEXW, R.next() * hpx, 1, 2); }
    for (let i = 0; i < 520; i++) {
      const px = R.next() * TEXW, py = 4 + R.next() * (hpx - 8), blank = R.next() < 0.35, gone = R.next();
      if (blank) { bx.fillStyle = R.pick(['#c8102e', '#2f5c9e', '#f2c230', '#e8e4da', '#7b4fa0']); bx.fillRect(px - 4, py + 2, 12, 4); }
      bx.fillStyle = R.pick(SHIRTS); bx.fillRect(px, py - 1, 4, 5); bx.fillStyle = R.pick(SKIN); bx.fillRect(px + 0.8, py - 4, 2.6, 3);
      if (gone < 0.5) { ox.fillStyle = shade(g, -0.05); ox.fillRect(px - 0.5, py - 4.5, 5, 10); }
    }
  } else {
    const indoor = kind === 'arena', bleach = kind === 'bleach';
    paintStand(bx, {
      x0: 0, y0: 0, w: TEXW, h: hpx, pxm: PXM, rows, seed, density: bleach ? 0.6 : 0.92, drop: 0.6,
      seat: bleach ? ['#c3c8cd', '#b2b8be'] : seats.c, mosaic: seats.mosaic, section: indoor ? 10 : 13,
      riser: bleach ? '#59616a' : indoor ? '#2a2d33' : '#40464e', concourse: kind === 'grand' && rows > 18 ? 0.42 : kind === 'open' && rows > 24 ? 0.5 : 0,
      shadow: kind === 'grand' ? 0.42 : 0, gloom: indoor ? 0.5 : 0,
    }, ox);
  }
  // three fills of the stand (full, half empty, mostly empty), each at three sizes for
  // near, middle and far (smaller copies for far away keep the seats from shimmering),
  // made when first needed
  const pats = new Map();
  const pat = (lv, mip) => {
    const k = lv * 3 + mip;
    if (pats.has(k)) return pats.get(k);
    const sc = 1 / (1 << mip), c = document.createElement('canvas');
    c.width = Math.round(TEXW * sc); c.height = Math.max(4, Math.round(hpx * sc));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.drawImage(base, 0, 0, c.width, c.height);
    if (lv) { x.globalAlpha = lv === 1 ? 0.5 : 0.95; x.drawImage(ov, 0, 0, c.width, c.height); }
    const p = ctx.createPattern(c, 'repeat');
    pats.set(k, p);
    return p;
  };
  const t = { pat, h: hpx, avg: kind === 'berm' ? shade(course.theme.grass, -0.08) : kind === 'arena' ? '#3a3036' : '#4a4d55' };
  view._stex.set(key, t);
  return t;
}
function chaseAds(view, ctx) {
  if (view._ads) return view._ads;
  const c = document.createElement('canvas'); c.width = TEXW; c.height = 48;
  paintAds(c.getContext('2d'), 0, 0, TEXW, 48, PXM, hashStr(view.sc.course.id) + 3, (x) => x, 5.5);
  view._ads = ctx.createPattern(c, 'repeat');
  return view._ads;
}

// Outside the track along one segment: the apron, then the stand (or a fence), with the
// padded wall and its ad boards in front. Drawn far to near with the verges.
export function chaseTrackside(view, ctx, a, b, d, edge, fog) {
  const sc = view.sc, race = sc.race, th = sc.theme;
  const pA = race.steeple ? standPush(view, a.s) : 0, pB = race.steeple ? standPush(view, b.s) : 0; // room for an outside water jump
  view.poly(ctx, [edge(a, a.hw, 0.01), edge(b, b.hw, 0.01), edge(b, b.hw + 3 + pB, 0.01), edge(a, a.hw + 3 + pA, 0.01)], fog(shade(sc.course.surface, -0.08), d));
  const lp = view.lapPos(a.s), st = standAtLap(sc.course, lp), kind = st ? st[4] || (st[3] >= 16 ? 'grand' : 'open') : 'none', o0 = a.hw + 3.5;
  const quad = (o1, h1, o2, h2, col) => view.poly(ctx, [edge(a, o1 + pA, h1), edge(b, o1 + pB, h1), edge(b, o2 + pB, h2), edge(a, o2 + pA, h2)], col);
  const haze = (o1, h1, o2, h2) => { if (d > 90) quad(o1, h1, o2, h2, rgba(th.sky[1], clamp((d - 60) / 400, 0, 0.6))); };
  const bands = d < 25 ? 2 : 1;
  const tex = (t, o1, h1, o2, h2) => {
    // how full this stretch of stand is, by the 40 m tile it is in (the tiles join at a stair)
    const thin = Math.min(0.95, (1 - crowdAt(sc.course, Math.floor(lp / TEXM) * TEXM + TEXM / 2)) * 1.6);
    const lv = thin < 0.25 ? 0 : thin < 0.72 ? 1 : 2;
    return texPlane(view, ctx, (r) => { const mip = r > 0.7 ? 0 : r > 0.35 ? 1 : 2; return [t.pat(lv, mip), 1 / (1 << mip)]; }, a, b, o1, h1, o2, h2, t.h, 0, pA, pB, edge, bands);
  };
  if (kind === 'none') {
    // a chain-link fence behind the wall, and whatever the venue has beyond it
    quad(o0 + 1.5, 0, o0 + 1.5, 2.3, rgba('#46505a', 0.28));
    quad(o0 + 1.5, 2.25, o0 + 1.5, 2.4, fog('#6c757e', d));
  } else {
    const [, , dep, ht] = st, t = chaseTex(view, ctx, st);
    if (kind === 'berm') {
      if (!(d < 260 && tex(t, o0 + 0.5, 0, o0 + dep, ht))) quad(o0 + 0.5, 0, o0 + dep, ht, fog(t.avg, d));
      haze(o0 + 0.5, 0, o0 + dep, ht);
    } else if (kind === 'bleach') {
      quad(o0 + dep, 0, o0 + dep, ht + 1, fog('#6d757d', d));
      if (!(d < 260 && tex(t, o0 + 0.6, 0.7, o0 + dep, ht))) quad(o0 + 0.6, 0.7, o0 + dep, ht, fog('#9aa1a8', d));
      quad(o0 + dep - 0.2, ht + 0.9, o0 + dep, ht + 1.05, fog('#c3c8cd', d));
      haze(o0 + 0.6, 0.7, o0 + dep, ht);
    } else if (kind === 'arena') {
      // steep seats from the rail up to the hall's back wall, a lit ribbon board on the balcony
      if (!(d < 200 && tex(t, o0 + 0.3, 1.0, o0 + dep, ht))) quad(o0 + 0.3, 1.0, o0 + dep, ht, fog(t.avg, d));
      quad(o0 + dep * 0.5, ht * 0.5, o0 + dep * 0.5, ht * 0.5 + 0.55, fog('#15171b', d));
      if (Math.floor(lp / 7) % 3 !== 1) quad(o0 + dep * 0.5, ht * 0.5 + 0.08, o0 + dep * 0.5, ht * 0.5 + 0.47, fog(['#d8262e', '#f2c230', '#3d7ee0', '#e8e8e8'][Math.floor(lp / 21) % 4], d * 0.5));
      quad(o0 + dep, ht, o0 + dep, ht + 3, fog('#2a2d33', d));
    } else {
      if (!(d < 260 && tex(t, o0 + 0.5, 1.0, o0 + dep, ht))) quad(o0 + 0.5, 1.0, o0 + dep, ht, fog(t.avg, d));
      haze(o0 + 0.5, 1.0, o0 + dep, ht);
      if (kind === 'grand') {
        // the back wall, then the roof: its dark underside, lit along the front, and the
        // fascia; columns hold it up at the back
        quad(o0 + dep, ht, o0 + dep, ht + 4.6, fog('#2f353c', d));
        quad(o0 + dep * 0.28, ht + 4.4, o0 + dep + 1, ht + 5.0, fog('#5d646c', d));
        quad(o0 + dep * 0.28, ht + 4.35, o0 + dep * 0.28, ht + 5.1, fog('#e9ecef', d));
        quad(o0 + dep * 0.28 + 0.6, ht + 4.42, o0 + dep * 0.28 + 1.6, ht + 4.5, fog('#fff6d8', d * 0.6));
      } else {
        quad(o0 + dep, ht, o0 + dep, ht + 1.1, fog('#b9bfc5', d)); // the rail along the top
      }
    }
  }
  // the padded wall with ad boards, all the way round
  if (!(d < 150 && texPlane(view, ctx, () => [chaseAds(view, ctx), 1], a, b, o0, 0, o0, 1.0, 48, 0, pA, pB, edge, 1, true))) quad(o0, 0, o0, 1.0, fog(AD_COLS[Math.floor(lp / 5.5) % AD_COLS.length], d));
  else if (d > 90) quad(o0, 0, o0, 1.0, rgba(th.sky[1], clamp((d - 60) / 400, 0, 0.6)));
  quad(o0, 0.95, o0, 1.05, fog('#f4f4f2', d));
}
const standAtLap = (course, p) => (course.stands || []).find(([p0, p1]) => p >= p0 && p < p1) || null;

// The infield, in world space: the kerb's oval filled with mown stripes (indoors, the arena
// floor) and the field-event areas, clipped to the kerb.
function infieldGeom(view) {
  if (view._inf) return view._inf;
  const g = view.geom, lap = view.lap, sc = view.sc;
  const kerb = [];
  for (let p = 0; p < lap; p += 2) {
    const s = p - sc.track.offset, a = view.at(((s % lap) + lap) % lap), hw = view.hw(Math.max(0, ((s % lap) + lap) % lap));
    const [x, y] = view.side(a, -hw - 0.05);
    kerb.push([x, y]);
  }
  // the frame: centre between the middles of the straights, along the straights, across them
  const at = (p) => view.at(((p - sc.track.offset) % lap + lap) % lap);
  const hm = at(lap - g.str / 2), bm = at(g.bend + g.str / 2), f = at(0);
  const cx = (hm.x + bm.x) / 2, cy = (hm.y + bm.y) / 2;
  let nx = bm.x - hm.x, ny = bm.y - hm.y; const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
  let ux = -ny, uy = nx; if ((f.x - cx) * ux + (f.y - cy) * uy < 0) { ux = -ux; uy = -uy; }
  const hw = view.hw(0), Rk = nl / 2 - hw;
  view._inf = { kerb, cx, cy, ux, uy, nx, ny, Rk, sh: g.str / 2, z: view.z(0) };
  return view._inf;
}
// every other 5.5 m stripe across the infield, as polygons inside the kerb
function stripesOf(I, Lmax) {
  if (I.stripes) return I.stripes;
  const alOf = ([x, y]) => (x - I.cx) * I.ux + (y - I.cy) * I.uy;
  // keep the part of a polygon where sign * (along - lim) >= 0
  const cut = (poly, lim, sign) => {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], vp = sign * (alOf(p) - lim), vq = sign * (alOf(q) - lim);
      if (vp >= 0) out.push(p);
      if ((vp >= 0) !== (vq >= 0)) { const t = vp / (vp - vq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return out;
  };
  I.stripes = [];
  for (let al = -Lmax, i = 0; al < Lmax; al += 5.5, i++) {
    if (i % 2) continue;
    const poly = cut(cut(I.kerb, al, 1), al + 5.5, -1);
    if (poly.length >= 3) I.stripes.push(poly.map(([x, y]) => [x, y, I.z + 0.006]));
  }
  return I.stripes;
}
const W2 = (I, al, ac) => [I.cx + I.ux * al + I.nx * ac, I.cy + I.uy * al + I.ny * ac];
// a rectangle in the infield frame: along a0..a1, across c0..c1
const rectW = (I, a0, a1, c0, c1, z = 0.01) => [[...W2(I, a0, c0), I.z + z], [...W2(I, a1, c0), I.z + z], [...W2(I, a1, c1), I.z + z], [...W2(I, a0, c1), I.z + z]];
const discW = (I, al, ac, r, a0 = 0, a1 = TAU, n = 18, z = 0.012) => {
  const out = a1 - a0 < TAU - 1e-6 ? [[...W2(I, al, ac), I.z + z]] : [];
  for (let i = 0; i <= n; i++) { const t = a0 + ((a1 - a0) * i) / n; out.push([...W2(I, al + Math.cos(t) * r, ac + Math.sin(t) * r), I.z + z]); }
  return out;
};
// a polyline on the ground, in world points
function lineW(view, ctx, pts, col, wid) {
  ctx.strokeStyle = col;
  for (let i = 0; i + 1 < pts.length; i++) {
    const A = pts[i], B = pts[i + 1], n = Math.max(1, Math.min(10, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 6)));
    let prev = view.proj(...A);
    for (let j = 1; j <= n; j++) {
      const t = j / n, q = view.proj(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
      if (q && prev) { ctx.lineWidth = Math.max(0.6, wid * q.k); ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
      prev = q;
    }
  }
}

export function chaseInfield(view, ctx, fog, horizon) {
  const sc = view.sc, I = infieldGeom(view), th = sc.theme, indoor = view.indoor, surf = sc.course.surface || '#b5523b';
  const z = I.z + 0.005;
  // the kerb's outline, projected and clipped at the near plane
  const pts = I.kerb.map(([x, y]) => [x, y, z]);
  if (!view.poly(ctx, pts, indoor ? th.grass : shade(th.grass, -0.04))) return;
  const sh = I.sh, Rk = I.Rk, Lmax = sh + Rk + 2;
  const P = (q, col) => view.poly(ctx, q, col);
  const fogP = (q, col) => { const c = view.proj(...q[0]); P(q, c ? fog(col, c.d) : col); };
  if (!indoor) {
    // mown stripes across the infield: the lighter ones over the darker grass, each cut to
    // the kerb's outline once, in world space
    const light = mix(th.grass, '#f6f1c4', 0.1);
    for (const q of stripesOf(I, Lmax)) fogP(q, light);
    // long and triple jump along both straights, the pits at the ends
    for (const side of [-1, 1]) {
      const c = side * (Rk - 3.2), dir = side;
      const a0 = -dir * 36, a1 = dir * 14, ap = dir * 23;
      fogP(rectW(I, Math.min(a0, a1), Math.max(a0, a1), c - 0.61, c + 0.61, 0.01), surf);
      lineW(view, ctx, [[...W2(I, a0, c - 0.61), z + 0.01], [...W2(I, a1, c - 0.61), z + 0.01]], fog('#ffffff', 60), 0.05);
      lineW(view, ctx, [[...W2(I, a0, c + 0.61), z + 0.01], [...W2(I, a1, c + 0.61), z + 0.01]], fog('#ffffff', 60), 0.05);
      fogP(rectW(I, Math.min(a1, ap), Math.max(a1, ap), c - 1.5, c + 1.5, 0.012), shade(SAND, -0.18));
      fogP(rectW(I, Math.min(a1, ap) + 0.15, Math.max(a1, ap) - 0.15, c - 1.35, c + 1.35, 0.014), SAND);
      for (const bd of [2, 11]) fogP(rectW(I, a1 - dir * bd - 0.1, a1 - dir * bd + 0.1, c - 0.61, c + 0.61, 0.016), '#f6f6f0');
    }
    // turn one's D: the high jump fan, its mat, and the javelin runway with its arc
    const d1 = sh + 1;
    fogP(discW(I, d1, 0, 15, -Math.PI / 2, Math.PI / 2, 22, 0.008), surf);
    fogP(rectW(I, d1 + 6, d1 + 9, -2.5, 2.5, 0.25), MAT_BLUE);
    fogP(rectW(I, d1 + 22, d1 - 4, -9 - 2, -9 + 2, 0.01), surf);
    lineW(view, ctx, discW(I, d1 - 4, -9, 8, Math.PI * 0.72, Math.PI * 1.28, 10, 0.014).slice(0), fog('#ffffff', 40), 0.07);
    for (const e of [-1, 1]) lineW(view, ctx, [[...W2(I, d1 - 4, -9), z + 0.01], [...W2(I, d1 - 60, -9 + e * 15), z + 0.01]], rgba('#ffffff', 0.55), 0.05);
    // pole vault runway and its landing mat
    fogP(rectW(I, d1 - 14, d1 + 20, 9.4, 10.6, 0.01), surf);
    fogP(rectW(I, d1 + 20, d1 + 25, 7.5, 12.5, 0.6), MAT_BLUE);
    // turn two's D: the discus and hammer circle with its sector, and the shot put
    const d2 = -sh - 9;
    fogP(discW(I, d2, -8, 1.7), '#9c9a94');
    lineW(view, ctx, discW(I, d2, -8, 1.25, 0, TAU, 16, 0.016), fog('#ffffff', 50), 0.05);
    for (const e of [-1, 1]) lineW(view, ctx, [[...W2(I, d2, -8), z + 0.01], [...W2(I, d2 + 55, -8 + e * 17), z + 0.01]], rgba('#ffffff', 0.55), 0.05);
    fogP(discW(I, d2 - 4, 9, 1.5), '#9c9a94');
    lineW(view, ctx, discW(I, d2 - 4, 9, 1.07, 0, TAU, 16, 0.016), fog('#ffffff', 50), 0.05);
    for (const e of [-1, 1]) lineW(view, ctx, [[...W2(I, d2 - 4, 9), z + 0.01], [...W2(I, d2 + 16, 9 + e * 7), z + 0.01]], rgba('#ffffff', 0.5), 0.05);
  } else {
    // the arena floor: the sprint straightaway down the middle, pole vault and long jump runways,
    // a high jump fan in the first bend and the shot put in the second, then pools of light
    // under the roof's lamps
    fogP(rectW(I, -sh - 12, sh + 8, -3.4, 3.4, 0.008), surf);
    for (let k = 0; k <= 6; k++) lineW(view, ctx, [[...W2(I, -sh - 12, -3.4 + k * (6.8 / 6)), z + 0.01], [...W2(I, sh + 8, -3.4 + k * (6.8 / 6)), z + 0.01]], fog('#ffffff', 30), 0.04);
    for (const al of [-sh - 8, sh + 2]) lineW(view, ctx, [[...W2(I, al, -3.4), z + 0.012], [...W2(I, al, 3.4), z + 0.012]], fog('#ffffff', 30), 0.06);
    // runways either side of the straightaway: pole vault nearest the straights (mats in the
    // bends), long and triple jump inside them (sand pits at the ends)
    for (const side of [-1, 1]) {
      const cp = side * (Rk - 4.2), cl = side * 8, dir = side;
      fogP(rectW(I, -sh - 2, sh + 2, cp - 0.6, cp + 0.6, 0.008), surf);
      const m0 = dir > 0 ? sh + 2 : -sh - 7;
      fogP(rectW(I, m0, m0 + 5, cp - 2.5, cp + 2.5, 0.55), MAT_BLUE);
      fogP(rectW(I, m0, m0 + 5, cp - 2.5, cp - 2.2, 0.56), MAT_RED);
      fogP(rectW(I, -sh + 2, sh - 2, cl - 0.6, cl + 0.6, 0.008), surf);
      const p0 = dir > 0 ? -sh - 6 : sh - 2;
      fogP(rectW(I, p0 - 0.15, p0 + 8.15, cl - 1.5, cl + 1.5, 0.01), shade(SAND, -0.2));
      fogP(rectW(I, p0, p0 + 8, cl - 1.35, cl + 1.35, 0.012), SAND);
    }
    fogP(discW(I, sh + 10, 0, 4.5, 0, TAU, 16, 0.006), surf);
    fogP(rectW(I, sh + 9, sh + 12, -2.5, 2.5, 0.5), MAT_RED);
    fogP(discW(I, -sh - 8, 0, 1.6), '#8f8d88');
    lineW(view, ctx, discW(I, -sh - 8, 0, 1.07, 0, TAU, 16, 0.016), fog('#ffffff', 30), 0.05);
    ctx.imageSmoothingEnabled = false; // (nearest-pixel scaling is much cheaper, and smooth enough here)
    for (let al = -sh - Rk * 0.55; al < sh + Rk * 0.55; al += 9) for (let ac = -Rk + 4; ac < Rk - 3.5; ac += 7) {
      const p = view.proj(...W2(I, al, ac), z); if (!p || p.k < 0.4) continue;
      const q = [[3, 0], [-3, 0], [0, 3], [0, -3]].map(([da, dc]) => view.proj(...W2(I, al + da, ac + dc), z));
      if (q.some((v) => !v)) continue;
      // a pool drawn as an ellipse through four points only works while it is small against its
      // distance: one right by the camera came out as a pale wash over the whole picture for a
      // frame. Near ones fade out instead (they are beside the camera, at the edge of view).
      const fade = clamp((Math.min(...q.map((v) => v.d)) - 6) / 8, 0, 1);
      if (!fade) continue;
      const xs = q.map((v) => v.x), ys = q.map((v) => v.y), rx = (Math.max(...xs) - Math.min(...xs)) / 2, ry = (Math.max(...ys) - Math.min(...ys)) / 2;
      if (rx < 3 || p.x + rx < 0 || p.x - rx > sc.W) continue;
      ctx.globalAlpha = fade;
      ctx.drawImage(poolSprite(), p.x - rx, p.y - ry, 2 * rx, 2 * ry);
    }
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
  }
  // the steeplechase water jump inside the second bend, when this race doesn't use it: the
  // path of track surface off the oval and back, and the pit, deepest under the barrier
  const S = !indoor && !sc.race.steeple ? waterJump(sc.course) : null;
  if (S && !S.out) {
    const off = sc.track.offset, L = view.lap, hw = view.hw(0);
    const Q = (p) => ({ a: view.at((((p - off) % L) + L) % L) });
    const Lp = (q, d, l, h = 0.02) => [...view.side(q.a, -hw + d + l), I.z + h];
    for (let p = S.a; p < S.b; p += 2) {
      const p2 = Math.min(S.b, p + 2), qa = Q(p), qb = Q(p2), da = detourDepth(S, p), db = detourDepth(S, p2);
      fogP([Lp(qa, da, -0.15), Lp(qb, db, -0.15), Lp(qb, db, 3.81), Lp(qa, da, 3.81)], surf);
    }
    const dd = detourDepth(S, S.pW);
    for (let i = 0; i < 4; i++) {
      const qa = Q(S.pW + i * 0.915), qb = Q(S.pW + (i + 1) * 0.915);
      fogP([Lp(qa, dd, 0.12, 0.025), Lp(qb, dd, 0.12, 0.025), Lp(qb, dd, 3.54, 0.025), Lp(qa, dd, 3.54, 0.025)], mix('#173f52', '#79abb8', i / 3));
    }
    const qa = Q(S.pW + 1.2), qb = Q(S.pW + 2.6);
    fogP([Lp(qa, dd, 0.8, 0.03), Lp(qb, dd, 1.6, 0.03), Lp(qb, dd, 1.9, 0.03), Lp(qa, dd, 1.1, 0.03)], mix('#9fc4cf', th.sky[0], 0.4));
  }
}

// The track along one segment: lane one's wear, the painted marks, then the lane lines
// and the kerb. (The surface itself is drawn by the caller.)
export function chaseLanes(view, ctx, a, b, d, edge, fog) {
  const sc = view.sc, g = view.geom, nl = g.lanes, surf = sc.course.surface || '#b5523b';
  view._marks ||= trackMarks(sc.course);
  const lwA = (2 * a.hw) / nl, lwB = (2 * b.hw) / nl;
  const strip = (l0, l1, col, h = 0.025) => view.poly(ctx, [edge(a, -a.hw + l0 * lwA, h), edge(b, -b.hw + l0 * lwB, h), edge(b, -b.hw + l1 * lwB, h), edge(a, -a.hw + l1 * lwA, h)], col);
  if (d < 160) strip(0.12, 0.88, fog(shade(surf, -0.08), d));
  // marks whose lap position falls in this segment
  const L = view.lap, pa = view.lapPos(a.s), len = b.s - a.s;
  if (d < 220) for (const m of view._marks) {
    let u = m.p - pa; if (u < 0) u += L;
    if (u >= len) continue;
    const t = u / len, lw = lwA + (lwB - lwA) * t, q = { a: view.at(a.s + u), z: a.z + (b.z - a.z) * t, s: a.s + u, hw: a.hw + (b.hw - a.hw) * t };
    const q2 = { a: view.at(a.s + u + (m.kind === 'line' ? 0.05 : 0.3)), z: q.z, s: q.s + 0.05, hw: q.hw };
    const l0 = m.kind === 'line' ? m.k - 1 : m.k - 0.8, l1 = m.kind === 'line' ? m.k : m.k - 0.55;
    view.poly(ctx, [edge(q, -q.hw + l0 * lw, 0.03), edge(q2, -q.hw + l0 * lw, 0.03), edge(q2, -q.hw + l1 * lw, 0.03), edge(q, -q.hw + l1 * lw, 0.03)], fog(m.col, d));
  }
  // lane numbers just past the finish, read by a runner coming up to them
  for (const pN of view.indoor ? [2.5] : [2.5, 202.5]) {
    let u = pN - pa; if (u < 0) u += L;
    if (u >= len || d > 90) continue;
    view._nums ||= numberSheet(nl);
    const s = a.s + u, q = { a: view.at(s), z: a.z, s, hw: a.hw }, q2 = { a: view.at(s + 1.1), z: a.z, s: s + 1.1, hw: a.hw };
    for (let k = 1; k <= nl; k++) {
      const P0 = view.proj(...edge(q, -q.hw + (k - 0.82) * lwA, 0.03)), P1 = view.proj(...edge(q, -q.hw + (k - 0.18) * lwA, 0.03)), P2 = view.proj(...edge(q2, -q.hw + (k - 0.82) * lwA, 0.03));
      if (!P0 || !P1 || !P2) continue;
      ctx.save(); ctx.globalAlpha = 0.9;
      ctx.transform((P1.x - P0.x) / 64, (P1.y - P0.y) / 64, (P2.x - P0.x) / 64, (P2.y - P0.y) / 64, P0.x, P0.y);
      ctx.drawImage(view._nums, (k - 1) * 64, 0, 64, 64, 0, 64, 64, -64);
      ctx.restore();
    }
  }
  // lane lines, stroked together; lane 1's inside line is the kerb: white, raised, with a
  // shadow inside it
  ctx.beginPath(); let kk = 0;
  for (let k = 1; k <= nl; k++) {
    const p1 = view.proj(...edge(a, -a.hw + k * lwA, 0.03)), p2 = view.proj(...edge(b, -b.hw + k * lwB, 0.03));
    if (!p1 || !p2) continue;
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); kk = Math.max(kk, p1.k);
  }
  if (kk) { ctx.strokeStyle = fog('#f6f4ee', d); ctx.lineWidth = Math.max(0.7, 0.05 * kk); ctx.stroke(); }
  const off = -a.hw, offB = -b.hw;
  view.poly(ctx, [edge(a, off - 0.16, 0.02), edge(b, offB - 0.16, 0.02), edge(b, offB - 0.02, 0.02), edge(a, off - 0.02, 0.02)], fog('#3d4a3a', d));
  view.poly(ctx, [edge(a, off - 0.05, 0.06), edge(b, offB - 0.05, 0.06), edge(b, offB + 0.02, 0.04), edge(a, off + 0.02, 0.04)], fog('#f7f7f3', d));
}
// the glow round a lamp under the hall's roof, drawn once
let GLOW = null;
export function lampGlow() {
  if (GLOW) return GLOW;
  GLOW = document.createElement('canvas'); GLOW.width = 64; GLOW.height = 48;
  const x = GLOW.getContext('2d'), g = x.createRadialGradient(32, 16, 1, 32, 16, 32);
  g.addColorStop(0, 'rgba(255,248,224,0.4)'); g.addColorStop(1, 'rgba(255,248,224,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 48);
  return GLOW;
}
// a soft pool of light, drawn once
let POOL = null;
function poolSprite() {
  if (POOL) return POOL;
  POOL = document.createElement('canvas'); POOL.width = POOL.height = 128;
  const x = POOL.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,246,222,0.24)'); g.addColorStop(0.5, 'rgba(255,246,222,0.1)'); g.addColorStop(1, 'rgba(255,246,222,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return POOL;
}
function numberSheet(n) {
  const c = document.createElement('canvas'); c.width = 64 * n; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 60px "Barlow Condensed", sans-serif';
  for (let k = 1; k <= n; k++) x.fillText(String(k), (k - 0.5) * 64, 34);
  return c;
}

// The rubber's grain close to the camera, fixed to the track (only in the realistic style).
export function chaseTrackGrain(view, ctx, cs) {
  const sc = view.sc;
  if (sc.gfx !== 'real') return;
  const surf = sc.course.surface || '#b5523b', paths = [new Path2D(), new Path2D()];
  for (let m = Math.ceil(cs + 1); m < cs + 18; m++) {
    const a = view.at(m), z = view.z(m), hw = view.hw(m), n = Math.round(view.lapPos(m));
    for (let j = 0; j < 10; j++) {
      const u = H1(n * 26 + j, 81), off = (u * 2 - 1) * hw, along = H1(n * 26 + j, 82);
      const q = view.at(m + along), [x, y] = view.side(q, off), p = view.proj(x, y, z + view.bank(m, off) + 0.03);
      if (!p || p.k < 12) continue;
      const r = (0.012 + H1(n * 26 + j, 83) * 0.02) * p.k;
      paths[j & 1].rect(p.x - r, p.y - r * 0.3, r * 2, Math.max(1, r * 0.6));
    }
  }
  ctx.fillStyle = mix(surf, '#fff2e0', 0.35); ctx.fill(paths[0]);
  ctx.fillStyle = shade(surf, -0.35); ctx.fill(paths[1]);
}

// Things standing in the infield, sorted with the runners: the discus cage.
export function chaseInfieldItems(view, cs, sMax) {
  if (view.indoor) return [];
  const g = view.geom, pc = view.lapPos(cs), out = [];
  const add = (p, k) => {
    let ds = p - pc; ds = ((ds % view.lap) + view.lap) % view.lap;
    for (const s of [cs + ds, cs + ds - view.lap]) if (s > cs + 2 && s < sMax) out.push({ s, k, noClip: true });
  };
  add(g.bend + g.str + g.bend * 0.5, 'cage');
  const S = !view.sc.race.steeple ? waterJump(view.sc.course) : null;
  if (S && !S.out) add(S.pW, 'wbar');
  return out;
}
// the discus cage (a net on poles, open towards the middle) or the water jump's barrier
export function drawInfieldItem(view, ctx, fog, it) {
  const I = infieldGeom(view);
  if (it.k === 'wbar') {
    const S = waterJump(view.sc.course), dd = detourDepth(S, S.pW), L = view.lap, s = ((S.pW - view.sc.track.offset) % L + L) % L;
    const q = { a: view.at(s) }, hw = view.hw(0), h = 0.914;
    const P = (l, z) => [...view.side(q.a, -hw + dd + l), I.z + z];
    const c = view.proj(...P(1.8, 0)); if (!c || c.k < 0.3) return;
    for (const l of [0.1, 1.83, 3.56]) { const b = view.proj(...P(l, 0)), t = view.proj(...P(l, h)); if (!b || !t) continue; ctx.strokeStyle = fog('#d8d4cb', c.d); ctx.lineWidth = Math.max(1, 0.08 * b.k); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke(); }
    for (let i = 0; i < 6; i++) view.poly(ctx, [P((i * 3.66) / 6, h), P(((i + 1) * 3.66) / 6, h), P(((i + 1) * 3.66) / 6, h - 0.127), P((i * 3.66) / 6, h - 0.127)], fog(i % 2 ? '#1b1b1b' : '#f4f2ec', c.d));
    return;
  }
  const al = -I.sh - 9, ac = -8, R = 3.5, H = 5.5;
  const c = view.proj(...W2(I, al, ac), I.z); if (!c) return;
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = Math.PI * 0.2 + (i / 10) * Math.PI * 1.6; pts.push(W2(I, al + Math.cos(t) * R, ac + Math.sin(t) * R)); }
  const d = c.d;
  ctx.globalAlpha = 0.24;
  for (let i = 0; i < 10; i++) view.poly(ctx, [[...pts[i], I.z], [...pts[i + 1], I.z], [...pts[i + 1], I.z + H], [...pts[i], I.z + H]], fog('#262c32', d));
  ctx.globalAlpha = 1;
  ctx.strokeStyle = fog('#3a4046', d);
  for (const q of pts) {
    const b = view.proj(...q, I.z), t = view.proj(...q, I.z + H);
    if (!b || !t) continue;
    ctx.lineWidth = Math.max(1, 0.08 * b.k); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
  }
  ctx.lineWidth = 1; ctx.beginPath();
  pts.forEach((q, i) => { const t = view.proj(...q, I.z + H); if (t) (i ? ctx.lineTo(t.x, t.y) : ctx.moveTo(t.x, t.y)); });
  ctx.stroke();
}
// Indoors, banners hung from the roof along the walls of the hall (camera behind).
export function hallBanners(view, ctx, z0) {
  const hl = view.hall, H = hl.h, cols = ['#7a1f2b', '#1f3a68', '#2a2d33', '#8a6d1f', '#1f5a3a'];
  const along = hl.long ? [hl.x0, hl.x1] : [hl.y0, hl.y1];
  for (const side of [0, 1]) for (let u = along[0] + 10, i = 0; u < along[1] - 8; u += 13, i++) {
    const w0 = side ? (hl.long ? hl.y1 : hl.x1) : (hl.long ? hl.y0 : hl.x0), inset = side ? -0.4 : 0.4;
    const P = (du, zz) => (hl.long ? [u + du, w0 + inset, z0 + zz] : [w0 + inset, u + du, z0 + zz]);
    const top = H - 3.2, bot = H - 9.5, bw = 2.4;
    const a = view.proj(...P(-bw / 2, top)), c = view.proj(...P(-bw / 2, bot));
    if (!a || !c || a.k < 0.6) continue;
    const col = cols[(i + side * 2) % cols.length];
    view.poly(ctx, [P(-bw / 2, top), P(bw / 2, top), P(bw / 2, bot + 0.6), P(0, bot), P(-bw / 2, bot + 0.6)], col);
    view.poly(ctx, [P(-bw / 2, top - 0.5), P(bw / 2, top - 0.5), P(bw / 2, top - 0.75), P(-bw / 2, top - 0.75)], '#e8e2cf');
    view.poly(ctx, [P(-bw * 0.3, top - 2.2), P(bw * 0.3, top - 2.2), P(bw * 0.3, top - 3.6), P(-bw * 0.3, top - 3.6)], 'rgba(255,255,255,0.75)');
  }
}

// the far side's crowd as seen from the side camera thins away from the finish
export const thinAt = (course, p) => 1 - crowdAt(course, p);
