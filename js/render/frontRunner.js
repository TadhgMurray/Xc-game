// A runner standing and facing you, medal and number on, and a team's trophy: the award ceremony's people (ceremony.js).

import { shade, mix } from '../util.js';
import { disc, ellipses, fillPath, limb, strokePath } from './sceneryShared.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {Omit<import('./sceneryShared.js').Look, 'gait' | 'arm'>} Look */
/** @typedef {import('./sceneryShared.js').Kit} Kit */

/** a metal: its color, its light, its shade @typedef {[string, string, string]} Metal */
/** gold, silver and bronze @type {Record<number, Metal>} */
export const METAL = { 1: ['#f0b429', '#fff0a8', '#b07a12'], 2: ['#c3cad3', '#ffffff', '#828b98'], 3: ['#c47a3e', '#f0b88a', '#84491d'] };

/**
 * A runner facing the camera, standing. x, y: between the feet; s: pixels a meter.
 * round: an arm over each neighbor's shoulder; hold: something held in front. bib: '' for a small one with no number to read
 * @typedef {'down' | 'up' | 'one' | 'clap' | 'hold' | 'round' | 'back'} Arms
 * @typedef {{ arms?: Arms, medal?: Metal | null, bib?: number | '' | null, smile?: boolean }} FrontOpts
 * @param {Ctx} ctx @param {number} x @param {number} y @param {number} s @param {Look} look @param {Kit} kit @param {FrontOpts} [o]
 */
// eslint-disable-next-line max-params -- as drawSpectatorFront's
export function drawRunnerFront(ctx, x, y, s, look, kit, o = {}) {
  const px = s * ((look.height || 1.75) / 1.75), skin = look.skin, skD = shade(skin, -0.1), arms = o.arms ?? 'down';
  const hip = -0.9, sh = -1.39, hy = -1.592, rx = 0.1, ry = 0.12;
  ctx.save(); ctx.translate(x, y); ctx.scale(px, px); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (look.hairStyle === 'long') { ctx.fillStyle = shade(look.hair, -0.12); ctx.beginPath(); ctx.moveTo(-rx * 1.1, hy); ctx.lineTo(rx * 1.1, hy); ctx.lineTo(rx * 1.35, sh + 0.13); ctx.lineTo(-rx * 1.35, sh + 0.13); ctx.fill(); }
  if (look.hairStyle === 'pony' || look.hairStyle === 'braid') ellipses(ctx, shade(look.hair, -0.12), [[rx * 0.95, hy + ry * 1.0, rx * 0.3, ry * 0.95, -0.25]]);
  if (look.hairStyle === 'bun') disc(ctx, look.hair, 0, hy - ry * 1.12, rx * 0.5);
  if (arms === 'back') for (const d of [-1, 1]) arm(ctx, skin, skD, d, [0.235, -1.1, 0.16, -0.95]);
  if (arms === 'round') for (const d of [-1, 1]) arm(ctx, skin, skD, d, [0.315, -1.27, 0.43, -1.375]);
  // legs, socks and shoes
  for (const d of [-1, 1]) {
    limb(ctx, [d * 0.082, hip + 0.06, d * 0.09, -0.48], [0.16, 0.105, 0.008], skin);
    limb(ctx, [d * 0.09, -0.48, d * 0.094, -0.32], [0.1, 0.112, 0.006], skin);
    limb(ctx, [d * 0.094, -0.32, d * 0.092, -0.1], [0.11, 0.064], skin);
    ellipses(ctx, skD, [[d * 0.09, -0.475, 0.03, 0.026]]); // the knee
    limb(ctx, [d * 0.092, -0.16, d * 0.092, -0.09], [0.072, 0.07], look.sock || '#ffffff');
    ellipses(ctx, '#f1f1ec', [[d * 0.1, -0.022, 0.064, 0.03]]);
    ellipses(ctx, look.shoe || '#ff5a36', [[d * 0.1, -0.05, 0.057, 0.042]]);
    ellipses(ctx, shade(look.shoe || '#ff5a36', -0.3), [[d * 0.098, -0.068, 0.026, 0.017]]);
  }
  // shorts
  fillPath(ctx, kit.shorts, [-0.16, hip - 0.05, 0.16, hip - 0.05, 0.178, hip + 0.18, 0.016, hip + 0.17, 0, hip + 0.09, -0.016, hip + 0.17, -0.178, hip + 0.18]);
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(-0.16, hip - 0.05, 0.32, 0.026);
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0.08, hip - 0.02, 0.1, 0.19);
  // neck, shoulders
  limb(ctx, [0, sh + 0.02, 0, hy + 0.06], [0.118, 0.102], shade(skin, -0.14));
  ctx.fillStyle = skin; ctx.beginPath(); ctx.moveTo(-0.055, sh - 0.045);
  ctx.quadraticCurveTo(-0.17, sh - 0.035, -0.205, sh + 0.04); ctx.quadraticCurveTo(-0.225, sh + 0.12, -0.185, sh + 0.21);
  ctx.lineTo(0.185, sh + 0.21); ctx.quadraticCurveTo(0.225, sh + 0.12, 0.205, sh + 0.04); ctx.quadraticCurveTo(0.17, sh - 0.035, 0.055, sh - 0.045);
  ctx.closePath(); ctx.fill();
  if (arms === 'down') for (const d of [-1, 1]) arm(ctx, skin, skD, d, [0.243, -1.1, 0.222, -0.86]);
  if (arms === 'up' || arms === 'one') { arm(ctx, skin, skD, 1, [0.3, -1.6, 0.27, -1.86]); if (arms === 'up') arm(ctx, skin, skD, -1, [0.3, -1.6, 0.27, -1.86]); else arm(ctx, skin, skD, -1, [0.262, -1.12, 0.2, -0.93]); }
  // the singlet: scooped in front
  const t = new Path2D(); t.moveTo(-0.14, sh - 0.012); t.lineTo(-0.078, sh - 0.036); t.quadraticCurveTo(0, sh + 0.13, 0.078, sh - 0.036); t.lineTo(0.14, sh - 0.012);
  t.quadraticCurveTo(0.13, sh + 0.13, 0.186, sh + 0.2); t.lineTo(0.163, hip - 0.02); t.lineTo(-0.163, hip - 0.02); t.lineTo(-0.186, sh + 0.2); t.quadraticCurveTo(-0.13, sh + 0.13, -0.14, sh - 0.012); t.closePath();
  ctx.fillStyle = kit.primary; ctx.fill(t); ctx.save(); ctx.clip(t); ctx.fillStyle = kit.secondary;
  const top = sh - 0.04, h = hip - top;
  switch (kit.style) {
    case 'sash': fillPath(ctx, kit.secondary, [0.22, top, 0.1, top, -0.24, top + h * 0.85, -0.24, top + h, -0.12, top + h]); break;
    case 'stripe': ctx.fillRect(-0.045, top, 0.09, h); break;
    case 'band': ctx.fillRect(-0.3, top + h * 0.3, 0.6, h * 0.18); break;
    case 'yoke': ctx.fillRect(-0.3, top, 0.6, h * 0.26); break;
    case 'plain': ctx.fillRect(-0.3, hip - 0.07, 0.6, 0.04); break;
    case 'hoops': break; // not drawn: as in the race (runner.js)
  }
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(-0.3, top, 0.2, h);
  ctx.fillStyle = 'rgba(0,0,0,0.1)'; ctx.fillRect(0.07, top, 0.24, h); ctx.fillRect(-0.3, hip - 0.12, 0.6, 0.12);
  ctx.restore();
  if (o.bib === '') { ctx.fillStyle = '#f7f7f4'; ctx.fillRect(-0.09, sh + 0.25, 0.18, 0.12); ctx.fillStyle = '#28509e'; ctx.fillRect(-0.09, sh + 0.25, 0.18, 0.03); ctx.fillStyle = '#3a3a42'; ctx.fillRect(-0.055, sh + 0.3, 0.11, 0.045); } else if (o.bib != null) {
    const u = 1 / px, t = String(o.bib), big = px > 58 ? 2 : 1, w = t.length * 4 * big - big, W = Math.max(w + 4, Math.round(0.2 * px)), H = 5 * big + 3 + Math.round(0.03 * px), x0 = -Math.round(W / 2), y0 = Math.round((sh + 0.25) * px);
    const R = (/** @type {string} */ c, /** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ w2, /** @type {number} */ h2) => { ctx.fillStyle = c; ctx.fillRect(a * u, b * u, w2 * u, h2 * u); };
    R('#f7f7f4', x0, y0, W, H); R('#28509e', x0, y0, W, Math.max(1, Math.round(0.03 * px)));
    [...t].forEach((c, i) => DIGITS[+c]?.forEach((row, j2) => { for (let b = 0; b < 3; b++) if (row & (4 >> b)) R('#1c1c22', x0 + Math.round((W - w) / 2) + (i * 4 + b) * big, y0 + H - 5 * big - 1 + j2 * big, big, big); }));
  }
  if (o.medal) medalOn(ctx, sh, o.medal);
  if (arms === 'clap') for (const d of [-1, 1]) arm(ctx, skin, skD, d, [0.25, -1.12, 0.03, -1.22]);
  if (arms === 'hold') for (const d of [-1, 1]) arm(ctx, skin, skD, d, [0.25, -1.12, 0.1, -1.0]);
  head(ctx, look, kit, [0, Math.round(hy * px) / px, rx, ry], !!o.smile, px);
  ctx.restore();
}
/** the figures of a bib, three pixels by five */
const DIGITS = [[7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 3, 1, 7], [5, 5, 7, 1, 1], [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 1, 2, 2], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7]];
/** @param {Ctx} ctx @param {string} skin @param {string} skD @param {number} d its side, -1 or 1 @param {number[]} to its elbow and hand */
const arm = (ctx, skin, skD, d, [ex, ey, hx, hy]) => {
  limb(ctx, [d * 0.184, -1.325, d * ex, ey], [0.1, 0.072, 0.006], d > 0 ? skD : skin);
  limb(ctx, [d * ex, ey, d * hx, hy], [0.07, 0.054], d > 0 ? skD : skin); disc(ctx, skD, d * hx, hy, 0.044);
};
/** @param {Ctx} ctx @param {number} sh @param {Metal} m */
function medalOn(ctx, sh, [c, hi, lo]) {
  const r1 = '#1f3f8f', r2 = '#d8232a';
  strokePath(ctx, r1, 0.034, [-0.075, sh - 0.03, -0.006, sh + 0.17]); strokePath(ctx, r2, 0.034, [0.075, sh - 0.03, 0.006, sh + 0.17]);
  disc(ctx, lo, 0, sh + 0.215, 0.062); disc(ctx, c, 0, sh + 0.212, 0.052); ellipses(ctx, hi, [[-0.014, sh + 0.197, 0.022, 0.018]]);
}
/** @param {Ctx} ctx @param {Look} look @param {Kit} kit @param {number[]} at @param {boolean} smile @param {number} px */
// eslint-disable-next-line max-params
function head(ctx, look, kit, [hx, hy, rx, ry], smile, px) {
  const sk = look.skin, hair = look.hair, st = look.hairStyle, ink = mix(shade(sk, -0.7), '#1a1210', 0.5);
  ellipses(ctx, shade(sk, -0.1), [[hx - rx * 0.98, hy + ry * 0.1, rx * 0.2, ry * 0.26], [hx + rx * 0.98, hy + ry * 0.1, rx * 0.2, ry * 0.26]]);
  ctx.fillStyle = sk; ctx.beginPath(); ctx.moveTo(hx, hy - ry);
  ctx.bezierCurveTo(hx + rx * 1.32, hy - ry, hx + rx * 1.12, hy + ry * 0.7, hx, hy + ry); ctx.bezierCurveTo(hx - rx * 1.12, hy + ry * 0.7, hx - rx * 1.32, hy - ry, hx, hy - ry); ctx.fill();
  ellipses(ctx, 'rgba(0,0,0,0.08)', [[hx + rx * 0.62, hy + ry * 0.15, rx * 0.32, ry * 0.7]]);
  // eyes, brows, nose and smile on the picture's own pixels, the same both sides: in between them one eye came out bigger than the other
  const u = 1 / px, n = (/** @type {number} */ v) => Math.max(1, Math.round(v * px));
  const R = (/** @type {string} */ c, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => { ctx.fillStyle = c; ctx.fillRect(hx + x * u, hy + y * u, w * u, h * u); };
  const e0 = n(rx * 0.26), ew = n(rx * 0.3), eh = Math.max(ew, n(ry * 0.26)), brow = mix(shade(hair, -0.1), sk, 0.3);
  for (const d of [-1, 1]) {
    const L = (/** @type {number} */ a, /** @type {number} */ w) => (d > 0 ? a : -a - w);
    R(ink, L(e0, ew), 0, ew, eh); R(brow, L(e0, ew + 1), -n(ry * 0.2) - 1, ew + 1, 1);
    R(mix(sk, '#e2574a', 0.22), L(e0 + ew - 1, 2), eh + n(ry * 0.14), 2, 1);
  }
  R(shade(sk, -0.15), -1, n(ry * 0.3), 2, 1);
  const mw = n(rx * 0.42), my = n(ry * 0.5), lip = mix('#6b2320', sk, 0.15);
  if (smile) { R('#ffffff', 1 - mw, my, mw * 2 - 2, 1); R(lip, -mw, my, 1, 1); R(lip, mw - 1, my, 1, 1); R(lip, 1 - mw, my + 1, mw * 2 - 2, 1); }
  else { R(lip, 1 - mw, my + 1, mw * 2 - 2, 1); R(lip, mw - 1, my, 1, 1); R(lip, -mw, my, 1, 1); }
  // hair
  ctx.fillStyle = st === 'buzz' ? mix(hair, sk, 0.25) : hair;
  if (st === 'cap') {
    ctx.fillStyle = kit.secondary; ctx.beginPath(); ctx.moveTo(hx - rx * 1.08, hy - ry * 0.3); ctx.bezierCurveTo(hx - rx * 1.1, hy - ry * 1.5, hx + rx * 1.1, hy - ry * 1.5, hx + rx * 1.08, hy - ry * 0.3); ctx.fill();
    ellipses(ctx, shade(kit.secondary, -0.3), [[hx, hy - ry * 0.32, rx * 1.12, ry * 0.17]]); return;
  }
  if (st === 'curly') { for (let i = 0; i < 9; i++) { const a = Math.PI * (0.98 + i * 0.13); disc(ctx, i % 2 ? hair : shade(hair, 0.06), hx + Math.cos(a) * rx * 0.95, hy - ry * 0.2 + Math.sin(a) * ry * 0.82, rx * 0.36); } return; }
  const low = st === 'buzz' ? 0.42 : 0.5, side = st === 'buzz' ? 0.1 : 0.05;
  ctx.beginPath(); ctx.moveTo(hx - rx * 1.05, hy - ry * side); ctx.bezierCurveTo(hx - rx * 1.22, hy - ry * 1.36, hx + rx * 1.22, hy - ry * 1.36, hx + rx * 1.05, hy - ry * side);
  ctx.lineTo(hx + rx * 0.88, hy - ry * 0.3); ctx.quadraticCurveTo(hx + rx * 0.3, hy - ry * (low + 0.14), hx - rx * 0.35, hy - ry * low); ctx.lineTo(hx - rx * 0.88, hy - ry * 0.28); ctx.closePath(); ctx.fill();
  if (st === 'long') { ctx.fillRect(hx - rx * 1.16, hy - ry * 0.4, rx * 0.3, ry * 1.7); ctx.fillRect(hx + rx * 0.86, hy - ry * 0.4, rx * 0.3, ry * 1.7); }
}

/** the team's trophy: a cup on columns, on a wooden base; x, y: the middle of its foot; h m high
 * @param {Ctx} ctx @param {number} x @param {number} y @param {number} s @param {number} [h] @param {Metal} [metal] */
// eslint-disable-next-line max-params
export function drawTrophy(ctx, x, y, s, h = 0.62, metal = METAL[1]) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s * h, s * h); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const [g, hi, lo] = metal, wood = '#5b2f1a', woodL = '#7d4527';
  ctx.fillStyle = wood; ctx.fillRect(-0.3, -0.16, 0.6, 0.16); ctx.fillStyle = woodL; ctx.fillRect(-0.3, -0.16, 0.6, 0.035);
  ctx.fillStyle = g; ctx.fillRect(-0.16, -0.115, 0.32, 0.075); ctx.fillStyle = lo; ctx.fillRect(-0.12, -0.085, 0.24, 0.016);
  for (const d of [-1, 1]) { ctx.fillStyle = d < 0 ? '#28509e' : '#1c3a78'; ctx.fillRect(d * 0.2 - 0.045, -0.5, 0.09, 0.34); ctx.fillStyle = hi; ctx.fillRect(d * 0.2 - 0.045, -0.5, 0.02, 0.34); ctx.fillStyle = g; ctx.fillRect(d * 0.2 - 0.06, -0.19, 0.12, 0.03); }
  ctx.fillStyle = wood; ctx.fillRect(-0.29, -0.56, 0.58, 0.07); ctx.fillStyle = woodL; ctx.fillRect(-0.29, -0.56, 0.58, 0.022);
  // the cup
  ctx.fillStyle = lo; ctx.fillRect(-0.025, -0.68, 0.05, 0.12); ctx.fillStyle = g; ctx.fillRect(-0.08, -0.585, 0.16, 0.03);
  strokePath(ctx, g, 0.028, [-0.15, -0.94, -0.225, -0.93, -0.215, -0.82, -0.12, -0.76]); strokePath(ctx, lo, 0.028, [0.15, -0.94, 0.225, -0.93, 0.215, -0.82, 0.12, -0.76]);
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-0.17, -1); ctx.lineTo(0.17, -1); ctx.quadraticCurveTo(0.17, -0.7, 0, -0.66); ctx.quadraticCurveTo(-0.17, -0.7, -0.17, -1); ctx.fill();
  ctx.fillStyle = lo; ctx.beginPath(); ctx.moveTo(0.06, -1); ctx.lineTo(0.17, -1); ctx.quadraticCurveTo(0.17, -0.7, 0, -0.66); ctx.quadraticCurveTo(0.08, -0.75, 0.06, -1); ctx.fill();
  ctx.fillStyle = hi; ctx.fillRect(-0.12, -0.96, 0.04, 0.17); ctx.fillRect(-0.18, -1.015, 0.36, 0.028);
  ctx.restore();
}
