// The crowd and the race-day furniture in the cross country side view: fans behind the far
// tape, distance boards, banners on the tapes near the start and finish, the starter's stand and
// the team flags behind the start boxes. All are items the scene sorts with the runners.

import { ownFans } from './ownFans.js';
import { clamp, mix } from '../util.js';
import { TALL, across, drawLetters, fitting, lettersOf } from './pixelLetters.js';
import { drawSpectator, drawSpectatorFront } from './spectators.js';
import { TAU, hash, roundRect, boxes, fillPath, strokePath, crowdBy } from './sceneryShared.js';
import { crowdHere, crowdLevel } from '../sim/crowd.js';

/** @typedef {import('./sideScenery.js').XcScene} XcScene */
/** @typedef {import('./sideScenery.js').SideState} SideState */
/** @typedef {import('./sceneryShared.js').Fan} Fan */
/** @typedef {'cheer' | 'clap' | 'brolly' | 'idle'} FanMode */
/**
 * A crowd slot: one of the prototype fans (pi) in a pose, with an umbrella (umb, an index, or
 * -1), the phase of their arm swing and maybe a flag in team colors.
 * @typedef {{ type: 'fan', s: number, d: number, pi: number, mode: FanMode, umb: number, ph: number,
 *   flag: string[] | null, draw: typeof drawFan }} FanItem
 */
/** @typedef {{ type: 'board', s: number, d: number, label: string, draw: typeof drawBoard }} BoardItem */
/** @typedef {{ type: 'banner', s: number, d: number, k: number, text: string, draw: typeof drawBanner }} BannerItem */
/** @typedef {{ type: 'starter', s: number, d: number, draw: typeof drawStarter }} StarterItem */
/** @typedef {FanItem | BoardItem | BannerItem | StarterItem} SideItem */
/** @typedef {{ cv: HTMLCanvasElement, w: number, h: number, h0: number }} FanSprite */

const UMBRELLAS = ['#1d3557', '#e63946', '#2a9d8f', '#f1faee', '#111111', '#f4a261', '#264653'];
const FAN_PROTOS = 48, FAN_KIDS = 6, FAN_FRAMES = 6;
/** @type {Record<FanMode, { cheer: number, key: number }>} how hard each pose cheers, and its sprite key */
const MODES = { cheer: { cheer: 0.8, key: 100 }, clap: { cheer: 0.5, key: 200 }, brolly: { cheer: 0.1, key: 300 },
    idle: { cheer: 0.1, key: 0 } };

/** @param {number} umb @param {number} cheer @returns {FanMode} */
function modeOf(umb, cheer) {
  if (umb >= 0) return 'brolly';
  if (cheer > 0.62) return 'cheer';
  return cheer > 0.4 ? 'clap' : 'idle';
}

/**
 * Fans behind the far tape: one row along most of the course, two to four deep at the start, the
 * finish and on the climbs. They cheer as the runners come past; brollies in the rain, a few
 * flags in team colors, children at the front.
 * @param {XcScene} sc @param {number} s0 @param {number} s1 @param {object[]} items
 */
export function sideCrowd(sc, s0, s1, items) {
  const tr = sc.track, D = tr.D, st = sc.race.weather?.state();
  const mine = sc.course?.own && sc.chase ? ownFans(sc.chase) : null;
  const raining = st ? st.rain > 0.12 : !!sc.wet, nearest = nearestRunner(sc, s0, s1);
  for (let m = Math.floor(s0) - 2; m < s1 + 2; m++) {
    if (m < -30 || m > D + 40 || sc.onBridge(m, 3)) continue;
    for (const f of mine?.get(m) ?? []) { const d = tr.widthAt(m) + f.off, h = (/** @type {number} */ q) => hash(f.m, q), up = nearest(f.s) < 16 ? 0.42 + 0.5 * h(617) : h(614) * 0.6; if (f.side > 0 && sc.vd(m, d) <= sc.topDepth) items.push({ type: 'fan', s: f.s, d, pi: FAN_KIDS + Math.floor(h(613) * (FAN_PROTOS - FAN_KIDS)), mode: modeOf(-1, up), umb: -1, ph: h(618) * TAU, flag: null, draw: drawFan }); }
    const s0m = clamp(m, 0, D), woods = sc.inWoods(s0m);
    const steep = tr.grade[tr.idx(s0m)] > 0.04, hot = (m < 150 || D - m < 350 ? 1 : 0) + (steep ? 0.8 * crowdLevel(sc.race) : 0) + (sc.press?.crowd ?? 0);
    const here = crowdHere(sc.race, tr.placeOf(Math.round(s0m)), { busy: false, steep: false, woods });
    for (let r = 0; r < 3; r++) {
      const p = rowDensity(sc.theme.crowd * here * crowdBy(sc.theme, tr.ownPos(s0m)), r, hot);
      if (p <= 0) break;
      for (let j = 0; j < 2; j++) {
        const fan = fanAt(sc, { m, r, j, p, hot, w: tr.widthAt(s0m), s0m, raining }, nearest);
        if (fan && !sc.press?.gap(fan.s)) items.push(fan);
      }
    }
  }
}
/**
 * How far the nearest runner in view is from s.
 * @param {XcScene} sc @param {number} s0 @param {number} s1 @returns {(s: number) => number}
 */
function nearestRunner(sc, s0, s1) {
  const rs = sc.race.runners.filter((r) => r.s > s0 - 20 && r.s < s1 + 20 && !r.done).map((r) => r.s).sort((a,
      b) => a - b);
  return (s) => {
    let lo = 0, hi = rs.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (rs[m] < s) lo = m + 1; else hi = m;
    }
    return Math.min(lo < rs.length ? rs[lo] - s : 1e9, lo > 0 ? s - rs[lo - 1] : 1e9);
  };
}
/**
 * The chance of a fan in a slot of crowd row r: thin along the course, deep where it is hot.
 * @param {number} crowd @param {number} r @param {number} hot
 */
function rowDensity(crowd, r, hot) {
  if (r === 0) return crowd * 0.11 * (1 + 2 * hot);
  return crowd * 0.11 * hot * 1.7 * (1 - r * 0.15);
}
/**
 * The fan in one crowd slot, if there is one: one of a few dozen, drawn once and cached, children
 * only in the front row.
 * @param {XcScene} sc @param {{ m: number, r: number, j: number, p: number, hot: number, w: number, s0m: number,
 *   raining: boolean }} slot
 * @param {(s: number) => number} nearest @returns {FanItem | null}
 */
function fanAt(sc, { m, r, j, p, hot, w, s0m, raining }, nearest) {
  const key = sc.track.placeOf(m) * 8 + r * 2 + j, teams = sc.side.teams;
  if (hash(key, 601) > p) return null;
  const s = m + j * 0.5 + hash(key, 602) * 0.45, d = w + 0.8 + r * 0.62 + hash(key, 603) * 0.3;
  if (sc.vd(s0m, d) > sc.topDepth) return null;
  let pi = Math.floor(hash(key, 613) * FAN_PROTOS);
  if (r > 0 && pi < FAN_KIDS) pi += FAN_KIDS;
  const umb = raining && hash(key, 611) < 0.32 ? Math.floor(hash(key, 612) * UMBRELLAS.length) : -1;
  let cheer = hash(key, 614) * 0.7;
  /** @type {string[] | null} */
  let flag = null;
  if (hot && teams.length && hash(key, 615) < 0.07 && umb < 0) {
    flag = teams[Math.floor(hash(key, 616) * teams.length)].colors;
    cheer = 0.8;
  }
  const dn = nearest(s);
  if (dn < 16) cheer = Math.max(cheer, 0.42 + 0.5 * (1 - dn / 16) * hash(key, 617));
  return { type: 'fan', s, d, pi, mode: modeOf(umb, cheer), umb, ph: hash(key, 618) * TAU, flag, draw: drawFan };
}

/**
 * The fan drawn for a crowd slot: one of the prototypes, in a pose and a frame of it (flags are
 * waved separately).
 * @param {XcScene} sc @param {FanItem} it @param {number} f
 */
function fanPose(sc, { pi, mode, umb }, f) {
  const S = sc.side;
  S.protos ??= Array.from({ length: FAN_PROTOS }, (_, i) => {
    const sp = { ...sc.fan(70000 + i * 7919) };
    if (i < FAN_KIDS) sp.h = 1.15 + hash(i, 619) * 0.3;
    return sp;
  });
  /** @type {Fan} */
  const sp = { ...S.protos[pi], flag: null, cheer: MODES[mode].cheer,
      umbrella: mode === 'brolly' ? UMBRELLAS[umb] : null };
  const t = ((TAU * f) / FAN_FRAMES - (sp.seed || 0)) / 7; // the pose at this frame of the arm swing
  return { sp, t, key: pi * 1000 + MODES[mode].key + f * 10 + (umb + 1) };
}
/**
 * A fan drawn once at about the size they'll be shown, and kept: the crowd at a finish is a
 * couple of hundred people, too many to draw limb by limb every frame.
 * @param {XcScene} sc @param {FanItem} it @param {number} f @returns {FanSprite}
 */
function fanSprite(sc, it, f) {
  const S = sc.side;
  if (!S.fanCache || Math.abs(sc.ppm - S.fanPpm) > S.fanPpm * 0.18) {
    S.fanCache = new Map(); S.fanPpm = sc.ppm * 0.93;
  }
  const { sp, t, key } = fanPose(sc, it, f), had = S.fanCache.get(key);
  if (had) return had;
  const s = S.fanPpm, w = 1.5 * s, h = (sp.h + 0.75) * s;
  /** @param {CanvasRenderingContext2D} x */
  const draw = (x) => {
    if (sp.h * s >= 20) drawSpectatorFront(x, w / 2, h - 1, s, sp, t, { cold: sc.cold });
    else drawSpectator(x, w / 2, h - 1, s, sp, t);
  };
  let cv;
  if (sc.pixel && sc.pp) cv = sc.pp.bakeCss(w, h, draw); // the pixel style: a pixel sprite (pixelPeople.js)
  else {
    const [c0, x] = sc.canvas(w, h);
    draw(x); cv = c0;
  }
  const c = { cv, w, h, h0: sp.h };
  S.fanCache.set(key, c);
  return c;
}

/**
 * A fan: in the pixel style a fine pixel sprite at the size they're seen at (pixelPeople.js),
 * else one drawn once and scaled; and their flag.
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y
 * @param {number} dsc depth scale @param {FanItem} it
 */
// eslint-disable-next-line max-params -- the item draw shape scene.js uses
function drawFan(sc, ctx, x, y, dsc, it) {
  const s = sc.ppm * dsc, anim = it.mode === 'cheer' || it.mode === 'clap';
  const f = anim ? Math.floor((((sc.time * 7 + it.ph) % TAU) / TAU) * FAN_FRAMES) % FAN_FRAMES : 0;
  let h0 = null;
  if (sc.pixel && sc.pp) {
    const P = fanPose(sc, it, f);
    if (sc.pp.crowd(ctx, [x, y, s], { sp: P.sp, t: P.t, key: P.key })) h0 = P.sp.h;
  }
  if (h0 === null) {
    const c = fanSprite(sc, it, f), k = s / sc.side.fanPpm;
    ctx.drawImage(c.cv, x - (c.w / 2) * k, y - (c.h - 1) * k, c.w * k, c.h * k);
    h0 = c.h0;
  }
  if (it.flag) fanFlag(sc, ctx, [x, y, s, h0], it);
}
/**
 * A flag on a pole held up by a fan h0 tall, waving.
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {[number, number, number, number]} at x, y, scale,
 *   height
 * @param {FanItem} it
 */
function fanFlag(sc, ctx, [x, y, s, h0], it) {
  if (!it.flag) return;
  const hx = x + 0.3 * s, hy = y - (h0 * 0.8 + 0.36) * s, top = hy - 1.05 * s;
  const wave = Math.sin(sc.time * 4 + it.s) * 0.08 * s;
  strokePath(ctx, '#d8d6d0', Math.max(1, 0.03 * s), [hx, hy + 0.1 * s, hx, top]);
  const fw = 0.75 * s, fh = 0.48 * s;
  ctx.fillStyle = it.flag[0]; ctx.beginPath(); ctx.moveTo(hx, top);
  ctx.quadraticCurveTo(hx + fw * 0.5, top + wave, hx + fw, top + wave * 0.5);
  ctx.lineTo(hx + fw, top + fh + wave * 0.5);
  ctx.quadraticCurveTo(hx + fw * 0.5, top + fh + wave, hx, top + fh); ctx.closePath(); ctx.fill();
  boxes(ctx, it.flag[1] || '#ffffff', [hx, top + fh * 0.4 + wave * 0.6, fw, fh * 0.2]);
}

/**
 * Distance boards (miles in the US), banners on the tapes near the start and finish, the
 * starter's stand. All stand behind the far tape, so they sort in with the crowd.
 * @param {XcScene} sc @param {number} s0 @param {number} s1 @param {object[]} items
 */
export function sideFurniture(sc, s0, s1, items) {
  const tr = sc.track, D = tr.D, us = sc.side.us, unit = us ? 1609.344 : 1000;
  for (let k = 1; k * unit < D; k++) {
    const s = k * unit;
    if (s < s0 - 5 || s > s1 + 5) continue;
    /** @type {BoardItem} */
    const board = { type: 'board', s, d: tr.widthAt(s) + 0.55, label: `${k} ${us ? 'MI' : 'KM'}`, draw: drawBoard };
    items.push(board);
  }
  banners(sc, s0, s1, items);
  if (s0 < 10 && s1 > -10) { // the starter on a stand at the far end of the line
    /** @type {StarterItem} */
    const starter = { type: 'starter', s: -1.2, d: tr.widthAt(0) + 1.6, draw: drawStarter };
    items.push(starter);
  }
}
/**
 * Banners hung on the far tape between its posts, near the start and the finish.
 * @param {XcScene} sc @param {number} s0 @param {number} s1 @param {object[]} items
 */
function banners(sc, s0, s1, items) {
  const tr = sc.track, D = tr.D;
  const post = 7, name = sc.course.name.toUpperCase(); // banners hung on the far tape between its posts
  for (let s = Math.floor(s0 / post) * post; s < s1 + post; s += post) {
    const k = Math.round(s / post), nearEnd = (s > D - 230 && s < D - 4) || (s > 4 && s < 70);
    if (!nearEnd || hash(k, 621) < 0.18 || sc.onBridge(s, 3)) continue;
    const text = hash(k, 622) < 0.5 ? name : 'CROSS COUNTRY';
    /** @type {BannerItem} */
    const banner = { type: 'banner', s: s + 0.35, d: tr.widthAt(clamp(s, 0, D)) + 0.04, k, text, draw: drawBanner };
    items.push(banner);
  }
}

/**
 * A distance board on two legs.
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} dsc
 * @param {BoardItem} it
 */
// eslint-disable-next-line max-params -- the item draw shape scene.js uses
function drawBoard(sc, ctx, x, y, dsc, it) {
  const k = sc.ppm * dsc, bw = 1.0 * k, bh = 0.72 * k, by = y - 1.75 * k;
  ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = Math.max(1, 0.05 * k);
  ctx.beginPath();
  ctx.moveTo(x - bw * 0.35, y); ctx.lineTo(x - bw * 0.3, by + bh);
  ctx.moveTo(x + bw * 0.35, y); ctx.lineTo(x + bw * 0.3, by + bh);
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x - sc.sunDir * 0.2 * k, y, bw * 0.45, Math.max(1, 0.06 * k), 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f4f1e8'; roundRect(ctx, x - bw / 2, by, bw, bh, 0.05 * k); ctx.fill();
  boxes(ctx, '#c8102e', [x - bw / 2, by, bw, bh * 0.2]);
  boxes(ctx, 'rgba(0,0,0,0.12)', [sc.sunDir > 0 ? x - bw / 2 : x + bw * 0.35, by, bw * 0.15, bh]);
  ctx.fillStyle = '#141414'; ctx.font = `800 ${Math.max(8, Math.round(0.42 * k))}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(it.label, x, by + bh * 0.6);
}

/**
 * A banner hung on the far tape, 6.3 m long, with the course's name or CROSS COUNTRY.
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number} _x @param {number} _y @param {number} _dsc
 * @param {BannerItem} it
 */
// eslint-disable-next-line max-params -- the item draw shape scene.js uses
function drawBanner(sc, ctx, _x, _y, _dsc, it) {
  const tr = sc.track, D = tr.D, sA = it.s, sB = it.s + 6.3;
  const wA = tr.widthAt(clamp(sA, 0, D)) + 0.04, wB = tr.widthAt(clamp(sB, 0, D)) + 0.04;
  const kA = sc.ppm * sc.depthScale(sc.vd(sA, wA)), kB = sc.ppm * sc.depthScale(sc.vd(sB, wB));
  const xA = sc.sx(sA), xB = sc.sx(sB), yA = sc.ly(sA, wA), yB = sc.ly(sB, wB);
  if (xB < 0 || xA > sc.W) return;
  const lo = 0.12, hi = 0.88, dark = hash(it.k, 623) < 0.5;
  // (along the ground as the tape goes, or that ran across the letters where the ground dips)
  const G = [0, 1, 2, 3, 4].map((i) => { const s = sA + (i * 6.3) / 4, w = tr.widthAt(clamp(s, 0, D)) + 0.04; return [sc.sx(s), sc.ly(s, w), sc.ppm * sc.depthScale(sc.vd(s, w))]; });
  if (sc.pixel) { pxBanner(sc, ctx, G, dark, it.text); return; }
  /**
   * the band of the banner from height a to b (meters, in its own scale) @param {string} col @param {number} a
   * @param {number} b
   */
  const strip = (col, a, b) => fillPath(ctx, col, [...G.flatMap(([x, y, k]) => [x, y - a * k]), ...[...G].reverse().flatMap(([x, y, k]) => [x, y - b * k])]);
  strip(dark ? '#16305a' : '#f3f1ea', lo, hi);
  strip(dark ? '#c8102e' : '#16305a', lo, lo + 0.1);
  let size = Math.round(0.46 * Math.min(kA, kB));
  ctx.font = `800 ${size}px "Barlow Condensed", sans-serif`;
  const tw = ctx.measureText(it.text).width, room = (xB - xA) * 0.9;
  if (tw > room) {
    size = Math.floor((size * room) / tw);
    ctx.font = `800 ${size}px "Barlow Condensed", sans-serif`;
  }
  if (size >= 7) {
    ctx.fillStyle = dark ? '#ffffff' : '#c8102e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tx = (xA + xB) / 2, ty = (yA + yB) / 2 - (0.52 * (kA + kB)) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(xA, ty - size, xB - xA, size * 2);
    ctx.clip();
    ctx.fillText(it.text, tx, ty + 1);
    ctx.restore();
  }
  strip('rgba(0,0,0,0.12)', hi, hi - 0.06);
}

/**
 * A banner in the pixel style, on whole art pixels: pulled straight between its two posts, so it slopes evenly, a pixel at a time, and each letter goes with the
 * cloth under it. @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number[][]} G its foot from end to end: x, y and how many css pixels a
 * meter is there @param {boolean} dark @param {string} says
 */
// eslint-disable-next-line max-params -- a banner, where it hangs and what is on it
function pxBanner(sc, ctx, G, dark, says) {
  const a = sc.dpr, n = G.length - 1, X0 = Math.round(G[0][0] * a), X1 = Math.round(G[n][0] * a), kk = Math.min(G[0][2], G[n][2]) * a;
  const lo = Math.round(0.12 * kk), hi = Math.round(0.88 * kk), band = Math.max(1, Math.round(0.1 * kk)), room = hi - lo - band, k = Math.floor((room - 1) / TALL);
  const wide = (X1 - X0) * 0.94, text = k > 0 ? fitting(says, wide / k) || fitting('CROSS COUNTRY', wide / k) : '';
  const Y0 = Math.round(G[0][1] * a), rise = Math.round(G[n][1] * a) - Y0, foot = (/** @type {number} */ X) => Y0 + Math.round((rise * (X - X0)) / (X1 - X0));
  const cloth = dark ? '#16305a' : '#f3f1ea', edge = dark ? '#c8102e' : '#16305a', hem = Math.max(1, Math.round(0.06 * kk));
  for (let X = X0; X < X1;) {
    const y = foot(X); let e = X + 1;
    while (e < X1 && foot(e) === y) e++;
    boxes(ctx, cloth, [X / a, (y - hi) / a, (e - X) / a, room / a]);
    boxes(ctx, mix(cloth, '#000000', 0.12), [X / a, (y - hi) / a, (e - X) / a, hem / a]);
    boxes(ctx, edge, [X / a, (y - lo - band) / a, (e - X) / a, band / a]);
    X = e;
  }
  const x = Math.round((X0 + X1 - across(text) * k) / 2), L = text ? lettersOf(text) : [];
  if (text) drawLetters(ctx, text, { x, top: (i) => foot(x + (L[i].x + L[i].w / 2) * k) - lo - band - ((room - TALL * k) >> 1) - TALL * k, col: dark ? '#ffffff' : '#c8102e', dpr: a, k });
}

/**
 * The starter on a stand at the far end of the line, gun up until the start.
 * @param {XcScene} sc @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} dsc
 */
function drawStarter(sc, ctx, x, y, dsc) {
  const k = sc.ppm * dsc, ph = 1.1 * k;
  boxes(ctx, '#5a5e66', [x - 0.6 * k, y - ph, 1.2 * k, 0.12 * k]);
  ctx.strokeStyle = '#3a3d44'; ctx.lineWidth = Math.max(1, 0.06 * k);
  ctx.beginPath();
  ctx.moveTo(x - 0.5 * k, y); ctx.lineTo(x - 0.5 * k, y - ph);
  ctx.moveTo(x + 0.5 * k, y); ctx.lineTo(x + 0.5 * k, y - ph);
  ctx.moveTo(x - 0.5 * k, y); ctx.lineTo(x + 0.5 * k, y - ph);
  ctx.stroke();
  /** @type {Fan} */
  const sp = { h: 1.75, coat: '#c8102e', pants: '#24262b', skin: '#e5b48f', hat: '#1b1b1b', umbrella: null,
      cheer: sc.race.t < 2 ? 0.7 : 0.1, seed: 7 };
  drawSpectatorFront(ctx, x, y - ph, k, sp, 0, { cold: sc.cold });
}

/**
 * Items in the course itself that sort in with the runners: the team flags behind each start box.
 * @param {XcScene} sc @param {number} s0 @param {number} s1
 * @returns {{ s: number, dep: number, draw: (ctx: CanvasRenderingContext2D) => void }[]}
 */
export function sideCourseItems(sc, s0, s1) {
  const teams = sc.side.teams;
  if (s0 > 4 || s1 < -14 || !teams.length) return [];
  const out = [], w = sc.track.widthAt(0);
  for (let l = 2, i = 0; l < w - 1; l += 4, i++) {
    const col = teams[i % teams.length].colors;
    /** @param {CanvasRenderingContext2D} ctx */
    const draw = (ctx) => {
      const x = sc.sx(-7.6), y = sc.ly(-7.6, l), k = sc.ppm * sc.depthScale(sc.vd(-7.6, l));
      strokePath(ctx, '#e8e6e0', Math.max(1, 0.035 * k), [x, y, x, y - 1.25 * k]);
      const wave = Math.sin(sc.time * 3 + l) * 0.04 * k;
      boxes(ctx, col[0], [x, y - 1.25 * k + wave, 0.5 * k, 0.34 * k]);
      boxes(ctx, col[1] || '#ffffff', [x, y - 1.25 * k + 0.13 * k + wave, 0.5 * k, 0.08 * k]);
    };
    out.push({ s: -7.6, dep: l, draw });
  }
  return out;
}
