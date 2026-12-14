// The coach on the course (sim/coachSpot.js), drawn as a spectator by the tape: in the team's
// colours with a cap, arms up while shouting, and a small COACH tag over the head. The chase view
// stands them among its fans; the side view behind the far tape, just in front of the crowd.

import { clamp } from '../util.js';
import { drawSpectatorFront } from './spectators.js';
import { roundRect } from './sceneryShared.js';

/** @typedef {import('./sceneryShared.js').Fan} Fan */
/** @typedef {import('../sim/race.js').Race} Race */

/**
 * The coach as a fan, or null when nobody's standing anywhere (or they're jogging between spots).
 * @param {Race} race @returns {Fan | null}
 */
export function coachFan(race) {
  const c = race.onCourse;
  if (c?.at == null || c.move) return null;
  const col = race.teams[c.teamId]?.colors ?? ['#1d3557', '#f1faee'];
  const shouting = !!c.said && race.t - c.said.t < 2.5;
  return { h: 1.8, coat: col[0], pants: '#23262c', skin: '#e5b48f', hat: col[1] && col[1] !== col[0] ? col[1] : '#1a1a1a', umbrella: null,
    cheer: shouting ? 1 : 0.2, seed: 31337, build: 1.12, flag: null };
}
/** The race metres where the coach stands, between a and b. @param {Race} race @param {number} a @param {number} b */
export function coachAt(race, a, b) {
  const c = race.onCourse;
  if (c?.at == null || c.move) return [];
  return c.spots[c.at].passes.filter((s) => s > a && s < b);
}
/**
 * The chase view's mark over the coach's head (its 3D picture takes shapes but not text): a gold
 * marker edged in the team colour.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y the feet @param {number} s px a metre @param {string} col
 */
export function coachMark(ctx, x, y, s, col) {
  if (s < 8) return;
  const r = clamp(s * 0.16, 5, 11), cy = y - 1.85 * s - r * 1.6;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(x - r, cy - r * 0.7); ctx.lineTo(x + r, cy - r * 0.7); ctx.lineTo(x, cy + r * 0.8); ctx.closePath();
  ctx.fillStyle = '#f2c230'; ctx.fill(); ctx.lineWidth = Math.max(1.5, r * 0.25); ctx.strokeStyle = col; ctx.stroke();
  ctx.restore();
}
/**
 * The small COACH label over the coach's head, once they're big enough to see.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y the feet @param {number} s px a metre @param {string} col
 */
export function coachTag(ctx, x, y, s, col) {
  if (s < 8) return;
  const fs = clamp(s * 0.22, 9, 13), top = y - 1.8 * s - fs * 3.6; // (above where a runner's name tag would be)
  ctx.save();
  ctx.font = `700 ${fs}px Barlow, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = fs * 4.4, h = fs * 1.45;
  ctx.fillStyle = 'rgba(12,16,28,0.85)'; roundRect(ctx, x - w / 2, top, w, h, 2); ctx.fill();
  ctx.fillStyle = col; ctx.fillRect(x - w / 2, top + h - 2, w, 2);
  ctx.fillStyle = '#fff'; ctx.fillText('COACH', x, top + h / 2);
  ctx.beginPath(); ctx.moveTo(x - 4, top + h); ctx.lineTo(x + 4, top + h); ctx.lineTo(x, top + h + 4); ctx.closePath();
  ctx.fillStyle = 'rgba(12,16,28,0.85)'; ctx.fill();
  ctx.restore();
}

/**
 * The side view: the coach behind the far tape, as an item sorted with the crowd.
 * @param {import('./sideScenery.js').XcScene} sc @param {number} s0 @param {number} s1 @param {object[]} items
 */
export function sideCoach(sc, s0, s1, items) {
  const race = sc.race, who = coachFan(race);
  if (!who) return;
  const col = race.teams[race.onCourse?.teamId ?? '']?.colors[0] ?? '#fff';
  for (const s of coachAt(race, s0 - 4, s1 + 4)) {
    const d = sc.track.widthAt(clamp(s, 0, sc.track.D)) + 0.5;
    items.push({ type: 'coach', s, d, draw: (/** @type {any} */ scn, /** @type {CanvasRenderingContext2D} */ ctx, /** @type {number} */ x,
      /** @type {number} */ y, /** @type {number} */ dsc) => {
      const k = scn.ppm * dsc;
      drawSpectatorFront(ctx, x, y, k, who, scn.time, { cold: scn.cold });
      coachTag(ctx, x, y, k, col);
    } });
  }
}
