// Photo finish: a line-scan picture of a close finish. Each column of a real one is the
// finish line at one instant, so the horizontal axis is time, and a runner appears where
// their torso crossed. Earlier is to the right, every runner faces the line. Drawn in the
// race's pixel art: the runners are the race's pixel sprites.

import { wearOf } from './clothes.js';
import { computePose, drawRunnerFigure, kitFor } from './runner.js';
import { bake, band, artScale } from './pixel.js';
import { clamp, shade, fmtTime } from '../util.js';
import { shortName } from '../sim/athlete.js';

/** a runner who has finished @typedef {import('./sceneTypes.js').SceneRunner & { time: number }} PhotoRunner */
/** @typedef {{ course: import('./sceneTypes.js').SceneCourse, results(): { r: import('./sceneTypes.js').SceneRunner }[] }} PhotoRace */
/** @param {import('./sceneTypes.js').SceneRunner} r @returns {r is PhotoRunner} */
const finished = (r) => r.time !== null;

// The close group worth a photo: the first pair flagged as a photo finish that involves the
// podium or the player, plus anyone else within a few hundredths of them.
/** @param {PhotoRace} race */
export function photoGroup(race) {
  const res = race.results().map((x) => x.r).filter(finished); // the finishers come first
  const k = res.findIndex((r, i) => i > 0 && r.photo && res[i - 1].photo && r.time - res[i - 1].time < 0.1 && (i <= 2 || r.isPlayer || res[i - 1].isPlayer));
  if (k < 0) return null;
  const t0 = res[k - 1].time - 0.12, t1 = res[k].time + 0.12;
  return res.filter((r) => r.time >= t0 && r.time <= t1).slice(0, 5);
}

/**
 * A runner as a pixel sprite, drawn by the race's sprite code (pixel.js bake): k art pixels to
 * the meter, leaning into the line. hx, hy: where the hip is in the sprite.
 * @param {PhotoRunner} r @param {number} k @param {number} lean @param {import('./clothes.js').Wear | null} wear
 */
function photoSprite(r, k, lean, wear) {
  const look = r.ath.look;
  const hx = Math.ceil(k * 0.95) + 2, w = hx + Math.ceil(k * 1.7) + 2, h = Math.ceil(k * 2.35) + 4, hy = h - 2;
  const pose = computePose(r.phase, { height: look.height, gait: look.gait, arm: look.arm, intensity: 1.35, lean: 0.1 });
  const head = 1.12 + Math.max(0, Math.min(0.13, (40 - k) / 150));
  const cv = bake(w, h, (x) => {
    x.translate(hx, hy); x.scale(k, -k);
    if (lean) x.rotate(-lean * 0.95);
    drawRunnerFigure(x, pose, look, kitFor(r.team), { phase: r.phase, px: 1 / k, head, noBib: k < 14, wear });
  }, { ss: 3, cover: 3 });
  return { cv, hx, hy };
}

/**
 * The ground and the infield/back of the picture, lit from above in flat bands.
 * @param {CanvasRenderingContext2D} a @param {number} aw @param {number} ah @param {PhotoRace} race
 */
function paintGround(a, aw, ah, race) {
  const ground = race.course.track ? race.course.surface ?? '#b5523b' : '#6f8f3f';
  a.fillStyle = shade(ground, -0.25); a.fillRect(0, 0, aw, ah);
  const BANDS = 6;
  for (let i = 0; i < BANDS; i++) {
    const y0 = Math.round((ah * i) / BANDS), y1 = Math.round((ah * (i + 1)) / BANDS), u = (i + 0.5) / BANDS;
    a.fillStyle = u < 0.5 ? `rgba(255,255,255,${(0.08 * (1 - u * 2)).toFixed(3)})` : `rgba(0,0,0,${(0.25 * (u * 2 - 1)).toFixed(3)})`;
    a.fillRect(0, y0, aw, y1 - y0);
  }
}

/**
 * The picture is made like the race's: the ground and the runners at a low art resolution (the
 * runners baked into pixel sprites), put on screen a whole number of device pixels to the art
 * pixel, unsmoothed. The time scale, the crossing hairlines and the labels go on top at full
 * resolution, so the timing stays exact.
 * @param {HTMLCanvasElement} canvas @param {PhotoRace} race @param {PhotoRunner[]} group
 */
export function drawPhotoFinish(canvas, race, group) {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || 640, H = canvas.clientHeight || 220;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.imageRendering = 'pixelated';
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  // D device pixels (s CSS pixels) to the art pixel
  const D = artScale(W, dpr), s = D / dpr;
  const aw = Math.ceil(canvas.width / D), ah = Math.ceil(canvas.height / D);
  const art = document.createElement('canvas'); art.width = aw; art.height = ah;
  const a = /** @type {CanvasRenderingContext2D} */ (art.getContext('2d'));
  paintGround(a, aw, ah, race);
  const tLo = Math.min(...group.map((r) => r.time)), tHi = Math.max(...group.map((r) => r.time));
  // keep a realistic minimum time window (0.45 s) so a 0.05 s finish looks genuinely close instead of stretched wide
  const span = Math.max(tHi - tLo + 0.14, 0.45), tMid = (tLo + tHi) / 2;
  const tMin = tMid - span / 2, tMax = tMid + span / 2;
  const pad = 56, xOf = (/** @type {number} */ t) => W - pad - ((t - tMin) / (tMax - tMin)) * (W - 2 * pad);
  // lanes: the far runner is higher in the picture
  const order = [...group].sort((p, q) => (p.finL ?? p.l) - (q.finL ?? q.l));
  const lanes = order.length, top = 42, bot = H - 26;
  const at = order.map((r, i) => {
    const y = lanes === 1 ? bot : top + ((bot - top) * (i + 1)) / lanes, kpx = clamp((bot - top) / lanes, 34, 76) * 0.98;
    return { r, y, kpx, x: xOf(r.time) };
  });
  // the runners, far lane first: the chest on the hairline (the torso is what counts)
  for (const { r, y, kpx, x } of at) {
    const lean = Math.min(0.75, r.lean);
    const k = band(kpx / s), spr = photoSprite(r, k, lean, wearOf(/** @type {import('./sceneTypes.js').SceneRace} */ (race), r));
    const hipX = (x - (0.18 + lean * 0.9) * kpx) / s, hipY = y / s;
    a.drawImage(spr.cv, Math.round(hipX - spr.hx), Math.round(hipY - spr.hy));
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, 0, 0, aw * D, ah * D);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // time scale: a tick every hundredth, labeled every five (or ten, or more, where they'd run together)
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, 22);
  ctx.font = '600 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const room = ctx.measureText(fmtTime(tMax, 2)).width + 8;
  const every = [5, 10, 20, 50, 100].find((n) => xOf(0) - xOf(n / 100) >= room) ?? 200;
  for (let t = Math.ceil(tMin * 100) / 100; t <= tMax; t += 0.01) {
    const x = Math.round(xOf(t)), big = Math.round(t * 100) % every === 0;
    ctx.fillStyle = big ? '#fff' : 'rgba(255,255,255,0.5)'; ctx.fillRect(x, 16 - (big ? 6 : 3), 1, big ? 6 : 3);
    if (big) ctx.fillText(fmtTime(t, 2), x, 8);
  }
  let mid = 0; // the middle of the lowest label: the note under the picture takes the other side
  for (const { r, y, x } of at) {
    // their crossing time: a hairline through the torso
    ctx.fillStyle = r.isPlayer ? '#e2231a' : 'rgba(255,214,77,0.9)'; ctx.fillRect(Math.round(x), 22, 1, H - 22);
    ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const lab = `${r.place} · ${shortName(r.ath)} · ${fmtTime(r.time, 2)}`;
    const tw = ctx.measureText(lab).width + 8, lx = clamp(x + 4, 2, W - tw - 2);
    mid = lx + tw / 2;
    ctx.fillStyle = r.isPlayer ? '#e2231a' : 'rgba(0,0,0,0.7)'; ctx.fillRect(lx, y + 2, tw, 16);
    ctx.fillStyle = '#fff'; ctx.fillText(lab, lx + 4, y + 14);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '600 11px "Barlow Condensed", sans-serif'; const left = mid > W / 2;
  ctx.textAlign = left ? 'left' : 'right';
  ctx.fillText('← later · earlier →', left ? 8 : W - 8, H - 8);
}
