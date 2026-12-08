// Photo finish: a line-scan picture of a close finish. Each column of a real one is the
// finish line at one instant, so the horizontal axis is time, and a runner appears where
// their torso crossed. Earlier is to the right, every runner faces the line.

import { computePose, drawRunnerFigure, kitFor } from './runner.js';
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

/** @param {HTMLCanvasElement} canvas @param {PhotoRace} race @param {PhotoRunner[]} group */
export function drawPhotoFinish(canvas, race, group) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth || 640, H = canvas.clientHeight || 220;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const trk = race.course.track;
  // ground and the infield/back of the picture
  const ground = trk ? race.course.surface ?? '#b5523b' : '#6f8f3f';
  ctx.fillStyle = shade(ground, -0.25); ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const tLo = Math.min(...group.map((r) => r.time)), tHi = Math.max(...group.map((r) => r.time));
  // keep a realistic minimum time window (0.45 s) so a 0.05 s finish looks genuinely close instead of stretched wide
  const span = Math.max(tHi - tLo + 0.14, 0.45), tMid = (tLo + tHi) / 2;
  const tMin = tMid - span / 2, tMax = tMid + span / 2;
  const pad = 56, xOf = (/** @type {number} */ t) => W - pad - ((t - tMin) / (tMax - tMin)) * (W - 2 * pad);
  // time scale: a tick every hundredth, labelled every five
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, 22);
  ctx.font = '600 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let t = Math.ceil(tMin * 100) / 100; t <= tMax; t += 0.01) {
    const x = xOf(t), big = Math.round(t * 100) % 5 === 0;
    ctx.fillStyle = big ? '#fff' : 'rgba(255,255,255,0.5)'; ctx.fillRect(x, 16 - (big ? 6 : 3), 1, big ? 6 : 3);
    if (big) ctx.fillText(fmtTime(t, 2), x, 8);
  }
  // lanes: the far runner is higher in the picture
  const order = [...group].sort((a, b) => (a.finL ?? a.l) - (b.finL ?? b.l));
  const lanes = order.length, top = 42, bot = H - 26;
  order.forEach((r, i) => {
    const y = lanes === 1 ? bot : top + ((bot - top) * (i + 1)) / lanes, kpx = clamp((bot - top) / lanes, 34, 76) * 0.98;
    const x = xOf(r.time);
    // their crossing time: a hairline through the torso
    ctx.fillStyle = r.isPlayer ? '#e2231a' : 'rgba(255,214,77,0.9)'; ctx.fillRect(x, 22, 1, H - 22);
    ctx.save();
    // the torso is what counts: put the chest on the hairline
    const lean = Math.min(0.75, r.lean);
    ctx.translate(x - (0.18 + lean * 0.9) * kpx, y);
    ctx.scale(kpx, -kpx);
    if (lean) ctx.rotate(-lean * 0.95);
    const pose = computePose(r.phase, { height: r.ath.look.height, gait: r.ath.look.gait, arm: r.ath.look.arm, intensity: 1.35, lean: 0.1 });
    drawRunnerFigure(ctx, pose, r.ath.look, kitFor(r.team), { phase: r.phase });
    ctx.restore();
    ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const lab = `${r.place} · ${shortName(r.ath)} · ${fmtTime(r.time, 2)}`;
    const tw = ctx.measureText(lab).width + 8, lx = clamp(x + 4, 2, W - tw - 2);
    ctx.fillStyle = r.isPlayer ? '#e2231a' : 'rgba(0,0,0,0.7)'; ctx.fillRect(lx, y + 2, tw, 16);
    ctx.fillStyle = '#fff'; ctx.fillText(lab, lx + 4, y + 14);
  });
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '600 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'right';
  ctx.fillText('← later · earlier →', W - 8, H - 8);
}
