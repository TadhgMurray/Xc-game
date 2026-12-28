// A runner standing and facing you, medal and number on, and a team's trophy: the award ceremony's people (ceremony.js).

import { shade, mix } from '../util.js';
import { TAU, disc, ellipses, fillPath, limb, strokePath } from './sceneryShared.js';
import { capTurned } from './runner.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {Omit<import('./sceneryShared.js').Look, 'gait' | 'arm'>} Look */
/** @typedef {import('./sceneryShared.js').Kit} Kit */

/** a metal: its color, its light, its shade; and its ribbon's two sides @typedef {[string, string, string, string?, string?]} Metal */
/** gold, silver and bronze @type {Record<number, Metal>} */
export const METAL = { 1: ['#f0b429', '#fff0a8', '#b07a12'], 2: ['#c3cad3', '#ffffff', '#828b98'], 3: ['#c47a3e', '#f0b88a', '#84491d'] };

/**
 * A runner facing the camera, standing. x, y: between the feet; s: pixels a meter.
 * round: an arm over each neighbor's shoulder; hold: something held in front. lift: something held up over the head. bib: '' for a small one with no number to read
 * @typedef {'down' | 'up' | 'one' | 'hold' | 'round' | 'back' | 'front' | 'lift'} Arms
 * @typedef {{ arms?: Arms, medal?: Metal | null, bib?: number | '' | null, smile?: boolean, prize?: Prize | null, coat?: string, wear?: import('./clothes.js').Wear | null }} FrontOpts prize: held out in one hand ('front'); coat: a jacket over the singlet
 * @param {Ctx} ctx @param {number} x @param {number} y @param {number} s @param {Look} look @param {Kit} kit @param {FrontOpts} [o]
 */
// eslint-disable-next-line max-params -- as drawSpectatorFront's
export function drawRunnerFront(ctx, x, y, s, look, kit, o = {}) {
  const px = s * ((look.height || 1.75) / 1.75), skin = look.skin, W = o.wear, hand = W?.gloves ? '#33353c' : shade(skin, -0.1), arms = o.arms ?? 'down', sleeve = o.coat ?? W?.under ?? skin, leg = W?.tights ?? skin, skD = shade(sleeve, -0.1);
  if (o.coat) kit = { ...kit, primary: o.coat, secondary: o.coat, style: 'hoops' };
  const hip = -0.9, sh = -1.39, hy = -1.592, rx = 0.1, ry = 0.12;
  ctx.save(); ctx.translate(x, y); ctx.scale(px, px); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (look.hairStyle === 'long') { // (behind the ears and the neck, never over the shoulders)
    ctx.fillStyle = shade(look.hair, -0.16); ctx.beginPath(); ctx.moveTo(-rx * 0.9, hy - ry * 0.3);
    ctx.quadraticCurveTo(-rx * 1.12, hy + ry * 0.75, -rx * 0.92, sh - 0.035); ctx.lineTo(rx * 0.92, sh - 0.035); ctx.quadraticCurveTo(rx * 1.12, hy + ry * 0.75, rx * 0.9, hy - ry * 0.3); ctx.fill();
  }
  if (look.hairStyle === 'pony' || look.hairStyle === 'braid') ellipses(ctx, shade(look.hair, -0.12), [[rx * 0.95, hy + ry * 1.0, rx * 0.3, ry * 0.95, -0.25]]);
  if (look.hairStyle === 'bun') disc(ctx, look.hair, 0, hy - ry * 1.12, rx * 0.5);
  const reach = (/** @type {number} */ d, /** @type {number[]} */ to) => {
    arm(ctx, sleeve, skD, d, to, hand);
    if (o.coat || !(W?.sleeves || W?.oil) || W.under) return;
    const [ex, ey, hx, hy2] = to, c = W.sleeves ?? shade(skin, 0.42), w = W.sleeves ? 1 : Math.max(0.026, 0.8 / px) / 0.076, x0 = d * 0.184;
    limb(ctx, [x0 + (d * ex - x0) * 0.6, -1.325 + (ey + 1.325) * 0.6, d * ex, ey], [0.082 * w, 0.076 * w], c); limb(ctx, [d * ex, ey, d * hx, hy2], [0.076 * w, 0.058 * w], c);
    disc(ctx, hand, d * hx, hy2, 0.044);
  };
  if (arms === 'back') for (const d of [-1, 1]) reach(d, [0.235, -1.1, 0.16, -0.95]);
  if (arms === 'round') for (const d of [-1, 1]) reach(d, [0.315, -1.27, 0.43, -1.375]);
  // legs, socks and shoes
  for (const d of [-1, 1]) {
    limb(ctx, [d * 0.082, hip + 0.06, d * 0.09, -0.48], [0.16, 0.105, 0.008], leg);
    limb(ctx, [d * 0.09, -0.48, d * 0.094, -0.32], [0.1, 0.112, 0.006], leg);
    limb(ctx, [d * 0.094, -0.32, d * 0.092, -0.1], [0.11, 0.064], leg);
    ellipses(ctx, shade(leg, -0.1), [[d * 0.09, -0.475, 0.03, 0.026]]); // the knee
    if (W?.oil && !W.tights) limb(ctx, [d * 0.09 - 0.015, -0.4, d * 0.094 - 0.015, -0.24], [0.03, 0.022], shade(skin, 0.42));
    limb(ctx, [d * 0.092, -0.16, d * 0.092, -0.09], [0.072, 0.07], W?.tights ?? (look.sock || '#ffffff'));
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
  if (W?.under && !o.coat) limb(ctx, [0, sh + 0.05, 0, sh - 0.045], [0.15, 0.13], shade(W.under, -0.1));
  ctx.fillStyle = sleeve; ctx.beginPath(); ctx.moveTo(-0.055, sh - 0.045);
  ctx.quadraticCurveTo(-0.17, sh - 0.035, -0.205, sh + 0.04); ctx.quadraticCurveTo(-0.225, sh + 0.12, -0.185, sh + 0.21);
  ctx.lineTo(0.185, sh + 0.21); ctx.quadraticCurveTo(0.225, sh + 0.12, 0.205, sh + 0.04); ctx.quadraticCurveTo(0.17, sh - 0.035, 0.055, sh - 0.045);
  ctx.closePath(); ctx.fill();
  if (arms === 'down') for (const d of [-1, 1]) reach(d, [0.243, -1.1, 0.222, -0.86]);
  if (arms === 'up' || arms === 'one') { reach(1, [0.3, -1.6, 0.27, -1.86]); if (arms === 'up') reach(-1, [0.3, -1.6, 0.27, -1.86]); else reach(-1, [0.262, -1.12, 0.2, -0.93]); }
  if (arms === 'lift') for (const d of [-1, 1]) reach(d, [0.29, -1.58, 0.17, -1.9]);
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
    const u = 1 / px, t = String(o.bib), big = s > 58 ? 2 : 1, w = t.length * 4 * big - big, W = Math.max(w + 4, Math.round(0.2 * px)), H = 5 * big + 3 + Math.round(0.03 * px), x0 = -Math.round(W / 2), y0 = Math.round((sh + 0.25) * px);
    const R = (/** @type {string} */ c, /** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ w2, /** @type {number} */ h2) => { ctx.fillStyle = c; ctx.fillRect(a * u, b * u, w2 * u, h2 * u); };
    R('#f7f7f4', x0, y0, W, H); R('#28509e', x0, y0, W, Math.max(1, Math.round(0.03 * px)));
    [...t].forEach((c, i) => DIGITS[+c]?.forEach((row, j2) => { for (let b = 0; b < 3; b++) if (row & (4 >> b)) R('#1c1c22', x0 + Math.round((W - w) / 2) + (i * 4 + b) * big, y0 + H - 5 * big - 1 + j2 * big, big, big); }));
  }
  if (o.medal) medalOn(ctx, sh, o.medal);
  if (arms === 'front') { reach(-1, [0.243, -1.1, 0.222, -0.86]); reach(1, [0.265, -1.08, 0.36, -0.84]); if (o.prize) drawPrize(ctx, 0.39, -0.83, 1, o.prize); disc(ctx, hand, 0.37, -0.825, 0.04); }
  if (arms === 'hold') for (const d of [-1, 1]) reach(d, [0.25, -1.12, 0.1, -1.0]);
  head(ctx, look, kit, [0, Math.round(hy * px) / px, rx, ry], !!o.smile, px, W?.eyes);
  ctx.restore();
}
/** the figures of a bib, three pixels by five */
export const DIGITS = [[7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 3, 1, 7], [5, 5, 7, 1, 1], [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 1, 2, 2], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7]];
/** @param {Ctx} ctx @param {string} skin @param {string} skD @param {number} d its side, -1 or 1 @param {number[]} to its elbow and hand @param {string} hand */
// eslint-disable-next-line max-params
const arm = (ctx, skin, skD, d, [ex, ey, hx, hy], hand) => {
  limb(ctx, [d * 0.184, -1.325, d * ex, ey], [0.1, 0.072, 0.006], d > 0 ? skD : skin);
  limb(ctx, [d * ex, ey, d * hx, hy], [0.07, 0.054], d > 0 ? skD : skin); disc(ctx, hand, d * hx, hy, 0.044);
};
/** @param {Ctx} ctx @param {number} sh @param {Metal} m */
function medalOn(ctx, sh, [c, hi, lo, r1 = '#1f3f8f', r2 = '#d8232a']) {
  strokePath(ctx, r1, 0.034, [-0.075, sh - 0.03, -0.006, sh + 0.17]); strokePath(ctx, r2, 0.034, [0.075, sh - 0.03, 0.006, sh + 0.17]);
  disc(ctx, lo, 0, sh + 0.215, 0.062); disc(ctx, c, 0, sh + 0.212, 0.052); ellipses(ctx, hi, [[-0.014, sh + 0.197, 0.022, 0.018]]);
}
/** how light a color is, 0 to 255 @param {string} c '#rrggbb' */
const lum = (c) => { const v = parseInt(c.slice(1, 7), 16); return ((v >> 16) * 3 + ((v >> 8) & 255) * 6 + (v & 255)) / 10; };
/** @param {Ctx} ctx @param {Look} look @param {Kit} kit @param {number[]} at @param {boolean} smile @param {number} px @param {'clear' | 'sun' | null} [glasses] */
// eslint-disable-next-line max-params
function head(ctx, look, kit, [hx, hy, rx, ry], smile, px, glasses = null) {
  const sk = look.skin, hair = look.hair, st = look.hairStyle, ink = mix(shade(sk, -0.7), '#1a1210', 0.5);
  ellipses(ctx, shade(sk, -0.1), [[hx - rx * 0.98, hy + ry * 0.1, rx * 0.2, ry * 0.26], [hx + rx * 0.98, hy + ry * 0.1, rx * 0.2, ry * 0.26]]);
  ctx.fillStyle = sk; ctx.beginPath(); ctx.moveTo(hx, hy - ry);
  ctx.bezierCurveTo(hx + rx * 1.32, hy - ry, hx + rx * 1.12, hy + ry * 0.7, hx, hy + ry); ctx.bezierCurveTo(hx - rx * 1.12, hy + ry * 0.7, hx - rx * 1.32, hy - ry, hx, hy - ry); ctx.fill();
  ellipses(ctx, 'rgba(0,0,0,0.08)', [[hx + rx * 0.62, hy + ry * 0.15, rx * 0.32, ry * 0.7]]);
  // eyes, brows, nose and smile on the picture's own pixels, the same both sides: in between them one eye came out bigger than the other
  const u = 1 / px, n = (/** @type {number} */ v) => Math.max(1, Math.round(v * px));
  const R = (/** @type {string} */ c, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => { ctx.fillStyle = c; ctx.fillRect(hx + x * u, hy + y * u, w * u, h * u); };
  const e0 = n(rx * 0.26), ew = n(rx * 0.3), eh = Math.max(ew, n(ry * 0.26)), dark = lum(sk) < 90, brow = mix(shade(hair, -0.1), sk, 0.3);
  for (const d of [-1, 1]) {
    const L = (/** @type {number} */ a, /** @type {number} */ w) => (d > 0 ? a : -a - w);
    if (dark) R(mix(sk, '#ffffff', 0.62), L(e0 + ew, 1), 0, 1, eh); // (the white of the eye: dark on dark, it could not be seen)
    R(ink, L(e0, ew), 0, ew, eh); R(brow, L(e0, ew + 1), -n(ry * 0.2) - 1, ew + 1, 1);
    R(mix(sk, '#e2574a', 0.14), L(e0 + ew - 1, 2), eh + n(ry * 0.1), 2, 1);
  }
  if (glasses) { // (a lens over each eye, joined across the nose)
    const w = ew + 2, x0 = e0 - 1, sun = glasses === 'sun', rim = sun ? '#1d1f26' : '#3d424d';
    for (const d of [-1, 1]) {
      const L = d > 0 ? x0 : -x0 - w;
      if (sun) { R(rim, L, -1, w, eh + 2); R('#5b6c8c', L + 1, 0, 1, 1); } else { R('#dbe7ec', L, 0, w, eh); R(ink, d > 0 ? e0 : -e0 - ew, 0, ew, eh); R(rim, L, -1, w, 1); }
    }
    R(rim, -x0, sun ? 0 : -1, x0 * 2, 1);
  }
  R(shade(sk, -0.15), -1, n(ry * 0.3), 2, 1);
  const mw = n(rx * 0.42), my = n(ry * 0.5), lip = dark ? mix('#c46a5e', sk, 0.35) : mix('#8a3a34', sk, 0.25);
  if (smile) { R('#ffffff', 1 - mw, my, mw * 2 - 2, 1); R(lip, -mw, my, 1, 1); R(lip, mw - 1, my, 1, 1); R(lip, 1 - mw, my + 1, mw * 2 - 2, 1); }
  else { const c = Math.max(1, mw - 2); R(lip, -c, my + 1, c * 2, 1); R(lip, c, my, 1, 1); R(lip, -c - 1, my, 1, 1); } // (closed, its corners up)
  // hair
  ctx.fillStyle = st === 'buzz' ? mix(hair, sk, 0.25) : hair;
  if (st === 'cap') {
    const cap = kit.secondary, Y = (/** @type {number} */ v) => hy + ry * v;
    ctx.fillStyle = cap; ctx.beginPath(); ctx.moveTo(hx - rx * 1.07, Y(-0.36)); ctx.bezierCurveTo(hx - rx * 1.1, Y(-1.06), hx - rx * 0.82, Y(-1.34), hx, Y(-1.36)); ctx.bezierCurveTo(hx + rx * 0.82, Y(-1.34), hx + rx * 1.1, Y(-1.06), hx + rx * 1.07, Y(-0.36)); ctx.fill();
    ellipses(ctx, shade(cap, -0.32), [[hx, Y(-1.36), rx * 0.15, ry * 0.07]]); // the button
    if (capTurned(look)) { ellipses(ctx, hair, [[hx, Y(-0.44), rx * 0.42, ry * 0.36, 0, Math.PI, TAU]]); ctx.fillStyle = shade(cap, -0.32); ctx.fillRect(hx - rx * 1.07, Y(-0.5), rx * 2.14, Math.max(ry * 0.16, 1 / px)); return; } // (back to front: the strap)
    ellipses(ctx, shade(cap, -0.5), [[hx, Y(-0.28), rx * 0.98, ry * 0.17]]); ellipses(ctx, shade(cap, 0.07), [[hx, Y(-0.4), rx * 1.08, ry * 0.18]]); return; // (the peak, and under it)
  }
  if (st === 'curly') { for (let i = 0; i < 9; i++) { const a = Math.PI * (0.98 + i * 0.13); disc(ctx, i % 2 ? hair : shade(hair, 0.06), hx + Math.cos(a) * rx * 0.95, hy - ry * 0.2 + Math.sin(a) * ry * 0.82, rx * 0.36); } return; }
  if (st === 'long') { // (parted in the middle, off the forehead and back over the ears' tops: the whole face shows)
    for (const d of [-1, 1]) {
      const X = (/** @type {number} */ v) => hx + d * rx * v, Y = (/** @type {number} */ v) => hy + ry * v;
      ctx.fillStyle = d < 0 ? hair : shade(hair, -0.07); ctx.beginPath(); ctx.moveTo(X(-0.02), Y(-1.12));
      ctx.bezierCurveTo(X(0.75), Y(-1.26), X(1.24), Y(-0.75), X(1.12), Y(0.02)); ctx.lineTo(X(0.96), Y(0.02));
      ctx.quadraticCurveTo(X(0.86), Y(-0.45), X(-0.02), Y(-0.8)); ctx.closePath(); ctx.fill();
    }
    return;
  }
  const low = st === 'buzz' ? 0.42 : 0.5, side = st === 'buzz' ? 0.1 : 0.05;
  ctx.beginPath(); ctx.moveTo(hx - rx * 1.05, hy - ry * side); ctx.bezierCurveTo(hx - rx * 1.22, hy - ry * 1.36, hx + rx * 1.22, hy - ry * 1.36, hx + rx * 1.05, hy - ry * side);
  ctx.lineTo(hx + rx * 0.88, hy - ry * 0.3); ctx.quadraticCurveTo(hx + rx * 0.3, hy - ry * (low + 0.14), hx - rx * 0.35, hy - ry * low); ctx.lineTo(hx - rx * 0.88, hy - ry * 0.28); ctx.closePath(); ctx.fill();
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

/** What is held or stands on a table. wood: the NCAA's, an arch in dark wood with a round seal over it; wing: a white winged figure; star: a silver star on a wooden base; h m high
 * @typedef {{ kind: 'wood' | 'wing' | 'star', h: number, metal?: Metal }} Prize */
/** @param {Ctx} ctx @param {number} x @param {number} y its foot @param {number} s @param {Prize} p */
export function drawPrize(ctx, x, y, s, { kind, h, metal = METAL[1] }) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s * h, s * h); ctx.lineJoin = 'round';
  const wood = '#4a1f1a', woodL = '#74372c', woodD = '#2e1210', [g, hi, lo] = metal;
  if (kind === 'wood') {
    fillPath(ctx, woodD, [-0.27, 0, 0.27, 0, 0.27, -0.1, -0.27, -0.1]); fillPath(ctx, woodL, [-0.27, -0.1, 0.27, -0.1, 0.24, -0.13, -0.24, -0.13]);
    const b = new Path2D(); b.moveTo(-0.215, -0.12); b.lineTo(-0.165, -1); b.lineTo(0.165, -1); b.lineTo(0.215, -0.12); b.closePath();
    b.moveTo(-0.1, -0.12); b.lineTo(-0.1, -0.44); b.arc(0, -0.44, 0.1, Math.PI, 0); b.lineTo(0.1, -0.12); b.closePath();
    ctx.fillStyle = wood; ctx.fill(b, 'evenodd');
    fillPath(ctx, g, [-0.215, -0.12, -0.18, -0.12, -0.137, -1, -0.165, -1]); fillPath(ctx, woodD, [0.215, -0.12, 0.175, -0.12, 0.13, -1, 0.165, -1]);
    disc(ctx, lo, 0.006, -0.765, 0.125); disc(ctx, g, 0, -0.77, 0.117); ellipses(ctx, hi, [[-0.03, -0.81, 0.05, 0.035]]);
  } else if (kind === 'star') {
    fillPath(ctx, woodD, [-0.26, 0, 0.26, 0, 0.26, -0.13, -0.26, -0.13]); fillPath(ctx, woodL, [-0.26, -0.13, 0.26, -0.13, 0.22, -0.17, -0.22, -0.17]);
    const P = (/** @type {number} */ k) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = (i % 2 ? 0.2 : 0.46) * k; return [Math.cos(a) * r, -0.56 + Math.sin(a) * r]; }).flat();
    fillPath(ctx, '#7f8896', P(1.06)); fillPath(ctx, '#ccd3dc', P(0.94)); fillPath(ctx, '#ffffff', P(0.42));
  } else {
    fillPath(ctx, '#1b1d22', [-0.17, 0, 0.17, 0, 0.14, -0.12, -0.14, -0.12]);
    for (const d of [-1, 1]) { fillPath(ctx, d < 0 ? '#ffffff' : '#d4d9e0', [d * 0.03, -0.4, d * 0.22, -0.56, d * 0.34, -1, d * 0.14, -0.86, d * 0.03, -0.68]); }
    fillPath(ctx, '#f4f6f8', [-0.1, -0.12, 0.1, -0.12, 0.055, -0.5, 0.075, -0.68, -0.075, -0.68, -0.055, -0.5]); fillPath(ctx, '#c3c9d2', [0.03, -0.12, 0.1, -0.12, 0.055, -0.5, 0.075, -0.68, 0.03, -0.68]);
    disc(ctx, '#f4f6f8', 0, -0.76, 0.06);
  }
  ctx.restore();
}
