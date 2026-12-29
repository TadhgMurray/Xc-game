// Spectators: side-on in a crowd, and facing the camera for the chase view (re-exported by
// runner.js, where the other views import them from).

import { shade } from '../util.js';
import { TAU, hash, fillPath, strokePath, ellipses, disc, limb, roundRect } from './sceneryShared.js';

/** @typedef {import('./sceneryShared.js').Fan} Fan */

/**
 * A simple standing fan side-on: (x, y) the feet, s px per meter.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} s
 * @param {Fan} sp @param {number} t
 */
// eslint-disable-next-line max-params -- the call shape scene.js uses
export function drawSpectator(ctx, x, y, s, sp, t) {
  const h = sp.h * s, body = sp.coat;
  const cheer = sp.cheer > 0.5 ? Math.max(0, Math.sin(t * 6 + sp.seed)) : 0;
  ctx.lineCap = 'round';
  ctx.strokeStyle = sp.pants; ctx.lineWidth = 0.14 * s; ctx.beginPath();
  ctx.moveTo(x - 0.07 * s, y);
  ctx.lineTo(x - 0.05 * s, y - h * 0.47);
  ctx.moveTo(x + 0.07 * s, y);
  ctx.lineTo(x + 0.05 * s, y - h * 0.47);
  ctx.stroke();
  ctx.fillStyle = body;
  roundRect(ctx, x - 0.2 * s, y - h * 0.82, 0.4 * s, h * 0.4, 0.1 * s); ctx.fill();
  ctx.strokeStyle = body; ctx.lineWidth = 0.11 * s;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(x + side * (cheer > 0.2 ? 0.17 : 0.18) * s, y - h * 0.78);
    if (cheer > 0.2) ctx.lineTo(x + side * (side < 0 ? 0.3 : 0.32) * s,
        y - h * (0.95 + cheer * (side < 0 ? 0.15 : 0.12)));
    else ctx.lineTo(x + side * 0.22 * s, y - h * 0.55);
  }
  ctx.stroke();
  disc(ctx, sp.skin, x, y - h * 0.9, 0.11 * s);
  if (sp.hat) {
    ctx.fillStyle = sp.hat;
    ctx.beginPath();
    ctx.arc(x, y - h * 0.91, 0.115 * s, Math.PI, TAU);
    ctx.fill();
  }
  if (!sp.umbrella) return;
  strokePath(ctx, '#333', 0.03 * s, [x + 0.15 * s, y - h * 0.65, x + 0.15 * s, y - h * 1.18]);
  ellipses(ctx, sp.umbrella, [[x + 0.15 * s, y - h * 1.18, 0.55 * s, 0.3 * s, 0, Math.PI, TAU]]);
}

const FAN_HAIR = ['#2b1d14', '#3b2a1e', '#5a3b22', '#8a5a2b', '#c9a15a', '#161616', '#9a9a96', '#6b4a33', '#a8552c',
    '#d9c08a'];
const FAN_SCARF = [['#c8102e', '#ffffff'], ['#13294b', '#f2a900'], ['#1d6b3c', '#ffffff'], ['#161616', '#f2c230'],
  ['#7a1f2b', '#e7c8a0'], ['#2f5c9e', '#e8e4da'], ['#e35d1a', '#1d1d1b']];
/** @typedef {'brolly' | 'cheer' | 'clap' | 'idle'} FanMode */
/** @typedef {'short' | 'long' | 'bald' | 'cap' | 'beanie'} FanHair */
/** @type {[number, FanHair][]} */
const HAIR_ODDS = [[0.36, 'short'], [0.56, 'long'], [0.64, 'bald'], [0.8, 'cap']];
/**
 * What a facing fan's parts share: their random draws R, the head center hc and size rx, ry
 * (meters), the shoulder and hip heights, and s px per meter.
 * @typedef {{ ctx: CanvasRenderingContext2D, sp: Fan, R: (k: number) => number, hair: string,
 *   style: FanHair, mode: FanMode, cold: boolean, hc: number, rx: number, ry: number,
 *   sh: number, hip: number, ph: number, s: number }} FrontFan
 */

/**
 * A spectator facing the camera, for the chase view. x, y = feet, s = px per meter. Hair or a
 * hat, a hint of a face, arms that clap, cheer or hold an umbrella, now and then a club scarf.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} s
 * @param {Fan} sp @param {number} t @param {{ cold?: boolean, close?: boolean }} [o] close: at an interview
 */
// eslint-disable-next-line max-params -- the call shape chase.js and chaseScenery.js use
export function drawSpectatorFront(ctx, x, y, s, sp, t, o = {}) {
  if (!sp.sign && sp.h * s < BLOCKS) { fanBlocks(ctx, sp, s, x, y); return; } // (only specks: at 18 px tall the blocks read as a gray box with a hand)
  const h = sp.h, seed = sp.seed, R = (/** @type {number} */ k) => hash(Math.round(seed * 97), k);
  const cold = !!o.cold || !!sp.hat;
  const hair = hairOf(sp);
  /** @type {FanMode} */
  let mode = 'idle';
  if (sp.umbrella) mode = 'brolly';
  else if (sp.cheer > 0.62) mode = 'cheer';
  else if (sp.cheer > 0.4) mode = 'clap';
  const v = R(2), cold2 = v < 0.9 && cold ? 'beanie' : 'short';
  /** @type {FanHair} */
  const style = sp.hat ? 'beanie' : HAIR_ODDS.find(([p]) => v < p)?.[1] ?? cold2;
  /** @type {FrontFan} */
  const F = { ctx, sp, R, hair, style, mode, cold, hc: -h * 0.925, rx: HEAD_X, ry: HEAD_Y, sh: -h * 0.8, hip: -h * 0.47,
      ph: t * 7 + seed, s };
  if (sp.sign) { signGuy(F, x, y); return; }
  const close = o.close || sp.close, side = sp.turn === 'left' ? -1 : sp.turn === 'right' ? 1 : 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (sp.rail) { ctx.beginPath(); ctx.rect(-1.2, -h - 1, 2.4, h + 1 - 1.02); ctx.clip(); } // (behind the boards: from the waist up)
  // body type: the body is drawn wider or narrower, the head as it is
  ctx.save(); ctx.scale((sp.build ?? 1) * (side ? 0.8 : 1), 1);
  if (close) closeLegs(F);
  fanBody(F, close);
  if (sp.close) roundOff(F, sp.turn);
  if (close) closeArms(F); else fanArms(F);
  ctx.restore();
  fanFlag(F);
  if (sp.turn === 'back') headBehind(F);
  else {
    if (side) { ctx.save(); ctx.translate(side * 0.012, 0); }
    fanFace(F, side); fanHair(F);
    if (side) ctx.restore();
  }
  fanBrolly(F);
  ctx.restore();
}

/** the board a sign guy holds, lettered once @type {HTMLCanvasElement | null} */
let board = null;
function signBoard() {
  if (board || typeof document === 'undefined') return board;
  const c = document.createElement('canvas'); c.width = 200; c.height = 260;
  // (in plain memory, as the canvas the sprites are baked on: on the graphics card, each copy of it into one made the page wait for
  // all the card had to do first, a few times a race)
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) return null;
  x.fillStyle = '#c9a46a'; x.fillRect(0, 0, 200, 260); // cardboard
  x.fillStyle = 'rgba(90,60,25,0.25)'; for (let i = 0; i < 9; i++) x.fillRect(0, 14 + i * 29, 200, 3); // its flutes
  x.fillStyle = '#d8b67e'; x.fillRect(0, 0, 200, 8); x.fillRect(0, 252, 200, 8);
  x.fillStyle = '#141414'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const lines = [['RUN', 50], ['FASTER', 40], ['OR I\'LL', 34], ['DROP', 46], ['THE SIGN', 32]];
  let y = 34;
  for (const [t, px] of lines) { x.font = `900 ${px}px Archivo, Impact, sans-serif`; x.fillText(String(t), 100, y, 186); y += Number(px) + 6; }
  x.strokeStyle = '#141414'; x.lineWidth = 5; x.beginPath(); x.moveTo(40, 248); x.lineTo(160, 244); x.stroke(); // underlined
  return (board = c);
}
/** the board made before the race, not in it (its lettering is a long piece of a frame), if its letters have come: else it is made
 * when he is first seen up close, as it was */
export function signReady() {
  try { if (typeof document !== 'undefined' && document.fonts?.check('900 50px Archivo')) signBoard(); } catch { /* made later */ }
}

/**
 * The man in nothing but a sign: bare legs and shoulders, a cardboard board held up from his chest to his knees,
 * RUN FASTER OR I'LL DROP THE SIGN. @param {FrontFan} F @param {number} x @param {number} y
 */
function signGuy(F, x, y) {
  const { ctx, sp, s, sh, hc, rx, ry } = F, h = sp.h, sk = sp.skin, skD = shade(sk, -0.14);
  const top = sh - 0.03, bot = -h * 0.24, bw = 0.27; // the board: chest to just above the knee
  if (h * s < 18) { // far off: skin, and a brown board
    ctx.fillStyle = sk; ctx.fillRect(x - 0.13 * s, y - h * 0.3 * s, 0.26 * s, h * 0.3 * s);
    ctx.fillRect(x - 0.2 * s, y - h * 0.84 * s, 0.4 * s, 0.1 * h * s);
    ctx.fillRect(x - rx * s, y + (hc - ry) * s, rx * 2 * s, ry * 2 * s);
    ctx.fillStyle = '#c9a46a'; ctx.fillRect(x - bw * s, y + top * s, bw * 2 * s, (bot - top) * s);
    return;
  }
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // bare legs and his running shoes
  fillPath(ctx, sk, [-0.14, bot - 0.05, -0.02, bot - 0.05, -0.03, -0.06, -0.12, -0.06]);
  fillPath(ctx, skD, [0.02, bot - 0.05, 0.14, bot - 0.05, 0.12, -0.06, 0.03, -0.06]);
  ellipses(ctx, '#f2f2ee', [[-0.085, -0.03, 0.075, 0.04], [0.085, -0.03, 0.075, 0.04]]);
  // bare shoulders and arms out to the board's top corners
  ctx.fillStyle = sk; ctx.beginPath(); ctx.moveTo(-0.2, top + 0.08); ctx.quadraticCurveTo(-0.2, sh - 0.03, -0.12, sh - 0.04);
  ctx.lineTo(0.12, sh - 0.04); ctx.quadraticCurveTo(0.2, sh - 0.03, 0.2, top + 0.08); ctx.closePath(); ctx.fill();
  ctx.fillStyle = skD; ctx.fillRect(-0.045, hc + ry * 0.6, 0.09, sh - hc - ry * 0.4);
  const bob = Math.sin(F.ph * 0.8) * 0.012;
  limb(ctx, [-0.19, sh + 0.04, -bw - 0.02, top + 0.06 + bob], [0.085, 0.075], skD);
  limb(ctx, [0.19, sh + 0.04, bw + 0.02, top + 0.06 + bob], [0.085, 0.075], skD);
  // the board, a touch askew
  const img = signBoard();
  ctx.save(); ctx.translate(0, (top + bot) / 2 + bob); ctx.rotate(Math.sin(sp.seed) * 0.04);
  const bh = bot - top;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-bw + 0.015, -bh / 2 + 0.015, bw * 2, bh);
  if (img && s > 26) ctx.drawImage(img, -bw, -bh / 2, bw * 2, bh);
  else {
    ctx.fillStyle = '#c9a46a'; ctx.fillRect(-bw, -bh / 2, bw * 2, bh);
    ctx.fillStyle = '#141414'; for (let i = 0; i < 5; i++) ctx.fillRect(-bw * 0.8, -bh / 2 + bh * (0.1 + i * 0.18), bw * 1.6, bh * 0.08);
  }
  ctx.restore();
  disc(ctx, sk, -bw - 0.02, top + 0.06 + bob, 0.045); disc(ctx, sk, bw + 0.02, top + 0.06 + bob, 0.045); // his hands on it
  fanFace({ ...F, mode: 'cheer' });
  fanHair(F);
  ctx.restore();
}

/** half as wide as a head, and half as tall, m */ const HEAD_X = 0.092, HEAD_Y = 0.112;
/** how tall (pixels) a fan is drawn as a few blocks up to */ export const BLOCKS = 10;
/** @param {Fan} sp */
const hairOf = (sp) => FAN_HAIR[Math.floor(hash(Math.round(sp.seed * 97), 1) * FAN_HAIR.length)];
/** far away: a few blocks @param {CanvasRenderingContext2D} ctx @param {Fan} sp @param {number} s @param {number} x @param {number} y */
export function fanBlocks(ctx, sp, s, x, y) {
  const h = sp.h, hc = -h * 0.925, rx = HEAD_X, ry = HEAD_Y, hair = hairOf(sp);
  ctx.fillStyle = sp.pants; ctx.fillRect(x - 0.14 * s, y - h * 0.5 * s, 0.28 * s, h * 0.5 * s);
  ctx.fillStyle = sp.coat; ctx.fillRect(x - 0.2 * s, y - h * 0.82 * s, 0.4 * s, h * 0.38 * s);
  if (sp.cheer > 0.62) {
    ctx.fillRect(x - 0.3 * s, y - h * 1.08 * s, 0.09 * s, h * 0.3 * s);
    ctx.fillRect(x + 0.21 * s, y - h * 1.08 * s, 0.09 * s, h * 0.3 * s);
  }
  ctx.fillStyle = sp.skin; ctx.fillRect(x - rx * s, y + (hc - ry) * s, rx * 2 * s, ry * 2 * s);
  ctx.fillStyle = sp.hat ?? hair; ctx.fillRect(x - rx * s, y + (hc - ry) * s, rx * 2 * s, ry * 0.8 * s);
  if (sp.umbrella) { ctx.fillStyle = sp.umbrella; ctx.fillRect(x - 0.45 * s, y - h * 1.24 * s, 0.9 * s, 0.22 * s); }
}

/** long hair behind, legs and shoes, the coat, the neck and a collar or scarf @param {FrontFan} F */
function fanBody({ ctx, sp, R, hair, style, cold, hc, rx, ry, sh, hip }, close = false) {
  const coat = sp.coat, coatD = shade(coat, -0.22);
  if (style === 'long') fillPath(ctx, hair,
      [-rx * 1.15, hc - ry * 0.2, rx * 1.15, hc - ry * 0.2, rx * 1.35, sh + 0.12, -rx * 1.35, sh + 0.12]);
  if (!close) {
    fillPath(ctx, sp.pants,
        [-0.15, hip, 0.15, hip, 0.14, -0.06, 0.025, -0.06, 0, hip + 0.12, -0.025, -0.06, -0.14, -0.06]);
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(0.05, hip, 0.09, -hip - 0.06);
    ellipses(ctx, '#1e1e20', [[-0.085, -0.03, 0.075, 0.04], [0.085, -0.03, 0.075, 0.04]]);
  }
  // coat: rounded shoulders, light from the left, a zip and pockets
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-0.19, hip + 0.06);
  ctx.lineTo(-0.205, sh + 0.06);
  ctx.quadraticCurveTo(-0.2, sh - 0.02, -0.12, sh - 0.03);
  ctx.lineTo(0.12, sh - 0.03);
  ctx.quadraticCurveTo(0.2, sh - 0.02, 0.205, sh + 0.06);
  ctx.lineTo(0.19, hip + 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(-0.2, sh - 0.02, 0.1, hip - sh + 0.08);
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(0.08, sh - 0.02, 0.13, hip - sh + 0.08);
  ctx.strokeStyle = coatD; ctx.lineWidth = 0.014;
  ctx.beginPath();
  ctx.moveTo(0, sh - 0.02);
  ctx.lineTo(0, hip + 0.05);
  ctx.moveTo(-0.15, hip - 0.04);
  ctx.lineTo(-0.07, hip - 0.02);
  ctx.moveTo(0.15, hip - 0.04); ctx.lineTo(0.07, hip - 0.02); ctx.stroke();
  ctx.fillStyle = shade(sp.skin, -0.12); ctx.fillRect(-0.045, hc + ry * 0.6, 0.09, sh - hc - ry * 0.4);
  if (R(3) >= (cold ? 0.5 : 0.16)) {
    fillPath(ctx, coatD, [-0.08, sh - 0.035, 0, sh + 0.04, 0.08, sh - 0.035, 0.06, sh - 0.06, -0.06, sh - 0.06]);
    return;
  }
  const [c1, c2] = FAN_SCARF[Math.floor(R(4) * FAN_SCARF.length)], tx = R(5) < 0.5 ? -0.07 : 0.05;
  ctx.fillStyle = c1; roundRect(ctx, -0.11, sh - 0.065, 0.22, 0.08, 0.035); ctx.fill();
  ctx.fillRect(tx, sh - 0.02, 0.065, 0.3);
  ctx.fillStyle = c2; for (let i = 0; i < 3; i++) ctx.fillRect(tx, sh + 0.04 + i * 0.08, 0.065, 0.03);
  ctx.fillRect(-0.06, sh - 0.065, 0.03, 0.08); ctx.fillRect(0.03, sh - 0.065, 0.03, 0.08);
}

/** arms in the darker shade of the coat, with an edge so they read against it @param {FrontFan} F */
function fanArms({ ctx, sp, R, mode, cold, sh, hip, ph, s }) {
  const coatD = shade(sp.coat, -0.22), coatL = shade(sp.coat, 0.12), edge = shade(sp.coat, -0.4);
  const hand = cold ? '#2b2b2e' : sp.skin;
  /** @param {number} side @param {number[]} p [elbow x, elbow y, hand x, hand y] */
  const arm = (side, [ex, ey, hx, hy]) => {
    const x0 = side * 0.19, y0 = sh + 0.05, col = side < 0 ? coatL : coatD;
    if (s > 30) { limb(ctx, [x0, y0, ex, ey], [0.12, 0.1], edge); limb(ctx, [ex, ey, hx, hy], [0.1, 0.085], edge); }
    limb(ctx, [x0, y0, ex, ey], [0.1, 0.082], col); limb(ctx, [ex, ey, hx, hy], [0.082, 0.07], col);
    disc(ctx, hand, hx, hy, 0.047);
  };
  switch (mode) {
    case 'cheer': {
      const w = Math.sin(ph) * 0.06, lift = Math.max(0, Math.sin(ph * 0.5)) * 0.05;
      arm(1, [0.3, sh - 0.16, 0.3 + w, sh - 0.4 - lift]);
      arm(-1, R(6) < 0.35 ? [-0.25, sh + 0.27, -0.21, hip + 0.02] : [-0.3, sh - 0.16, -0.3 - w, sh - 0.4 - lift]);
      break;
    }
    case 'clap': {
      const open = Math.abs(Math.sin(ph * 1.3)) * 0.07;
      arm(-1, [-0.25, sh + 0.24, -0.025 - open, sh + 0.13]); arm(1, [0.25, sh + 0.24, 0.025 + open, sh + 0.13]);
      break;
    }
    case 'brolly': arm(-1, [-0.25, sh + 0.26, -0.21, hip + 0.03]); arm(1, [0.26, sh + 0.22, 0.12, sh + 0.06]); break;
    case 'idle': {
      const [hx, hy] = R(7) < 0.5 ? [0.17, hip + 0.02] : [0.22, hip - 0.02]; // hands in pockets, or not
      arm(-1, [-0.245, sh + 0.26, -hx, hy]); arm(1, [0.245, sh + 0.26, hx, hy]);
      break;
    }
  }
}

/** Up close, at an interview (interviewStage.js), one fan is a third of the picture: two legs with light between them, the far one darker, in shoes with a sole.
 * @param {FrontFan} F */
function closeLegs({ ctx, sp, R, hip }) {
  const wide = 0.05 + R(21) * 0.02, dark = shade(sp.pants, -0.3), lit = shade(sp.pants, 0.12), shoe = ['#e8e6df', '#8a5a38', '#c9ced6', '#7a2f2f', '#4b5a70'][Math.floor(R(22) * 5)];
  for (const d of [1, -1]) {
    const a = d * 0.03, b = d * 0.155, c = d * (0.03 + wide), e = d * (0.125 + wide), x0 = Math.min(c, e);
    fillPath(ctx, d > 0 ? dark : sp.pants, [a, hip, b, hip, e, -0.07, c, -0.07]);
    if (d < 0) fillPath(ctx, lit, [b, hip, b + 0.04, hip, e + 0.04, -0.07, e, -0.07]);
    ctx.fillStyle = shade(shoe, d > 0 ? -0.2 : 0); ctx.fillRect(x0 - 0.015, -0.09, 0.135, 0.09);
    ctx.fillStyle = '#1e1e20'; ctx.fillRect(x0 - 0.015, -0.03, 0.135, 0.03);
  }
  fillPath(ctx, sp.pants, [-0.155, hip - 0.01, 0.155, hip - 0.01, 0.15, hip + 0.1, -0.15, hip + 0.1]);
}
/** and their arms, with a dark edge against the coat and hands that show @param {FrontFan} F */
function closeArms({ ctx, sp, R, mode, cold, sh, hip, ph }) {
  const edge = shade(sp.coat, -0.5), hand = cold ? '#3a3a40' : sp.skin, w = Math.sin(ph) * 0.06, lift = Math.max(0, Math.sin(ph * 0.5)) * 0.05, open = Math.abs(Math.sin(ph * 1.3)) * 0.07, how = R(7);
  /** @param {number} d @param {number[]} p elbow and hand */
  const arm = (d, [ex, ey, hx, hy]) => {
    const x0 = d * 0.175, y0 = sh + 0.06, col = shade(sp.coat, d < 0 ? 0.14 : -0.16);
    limb(ctx, [x0, y0, ex, ey], [0.145, 0.15], edge); limb(ctx, [ex, ey, hx, hy], [0.15, 0.14], edge);
    limb(ctx, [x0, y0, ex, ey], [0.105, 0.09], col); limb(ctx, [ex, ey, hx, hy], [0.09, 0.08], col);
    disc(ctx, hand, hx, hy, 0.055);
  };
  if (mode === 'cheer') { arm(1, [0.32, sh - 0.14, 0.31 + w, sh - 0.4 - lift]); arm(-1, R(6) < 0.35 ? [-0.29, sh + 0.26, -0.27, hip + 0.03] : [-0.32, sh - 0.14, -0.31 - w, sh - 0.4 - lift]); }
  else if (mode === 'clap') { arm(-1, [-0.29, sh + 0.25, -0.035 - open, sh + 0.17]); arm(1, [0.29, sh + 0.25, 0.035 + open, sh + 0.17]); }
  else if (mode === 'brolly') { arm(-1, [-0.29, sh + 0.26, -0.27, hip + 0.03]); arm(1, [0.29, sh + 0.24, 0.12, sh + 0.08]); }
  else if (how < 0.3) { arm(1, [0.24, sh + 0.25, -0.1, sh + 0.24]); arm(-1, [-0.24, sh + 0.26, 0.1, sh + 0.29]); } // folded
  else if (how < 0.5) { arm(-1, [-0.36, sh + 0.24, -0.19, hip - 0.03]); arm(1, [0.36, sh + 0.24, 0.19, hip - 0.03]); } // on the hips
  else { arm(-1, [-0.245, sh + 0.26, -0.25, hip + 0.04]); arm(1, [0.245, sh + 0.26, 0.25, hip + 0.04]); }
}

/** The body rounded: dark down the side the light doesn't reach and under the arms, light on the other shoulder; and from behind, a back. @param {FrontFan} F @param {string} [turn] */
function roundOff({ ctx, sp, sh, hip }, turn) {
  const c = sp.coat, d = turn === 'left' ? -1 : 1, len = hip - sh + 0.07;
  ctx.fillStyle = shade(c, -0.3); ctx.fillRect(d > 0 ? 0.105 : -0.195, sh + 0.05, 0.09, len - 0.05);
  ctx.fillStyle = shade(c, -0.14); ctx.fillRect(d > 0 ? 0.045 : -0.105, sh, 0.06, len);
  ctx.fillStyle = shade(c, 0.2); ctx.fillRect(d > 0 ? -0.18 : 0.1, sh - 0.01, 0.08, len * 0.62);
  ctx.fillStyle = shade(c, 0.32); ctx.fillRect(d > 0 ? -0.16 : 0.08, sh - 0.025, 0.08, 0.05);
  ctx.fillStyle = shade(c, -0.36); ctx.fillRect(-0.19, hip + 0.02, 0.38, 0.045); // (the hem)
  if (turn === 'back') { ctx.fillStyle = shade(c, -0.05); ctx.fillRect(-0.05, sh, 0.1, len - 0.05); ctx.fillStyle = shade(c, 0.55); ctx.fillRect(-0.1, sh + 0.09, 0.2, 0.05); }
}
/** a head from behind: all hair, or its cap @param {FrontFan} F */
function headBehind({ ctx, sp, R, hair, style, hc, rx, ry, sh }) {
  const cap = style === 'cap' || sp.hat, top = sp.hat ?? (style === 'cap' ? FAN_SCARF[Math.floor(R(9) * FAN_SCARF.length)][0] : style === 'bald' ? sp.skin : hair);
  ellipses(ctx, shade(sp.skin, -0.1), [[0, hc, rx, ry]]);
  ctx.fillStyle = style === 'bald' ? shade(sp.skin, -0.04) : hair; ctx.fillRect(-rx, hc - ry * 0.5, rx * 2, ry * 0.95);
  ellipses(ctx, top, [[0, hc - ry * 0.3, rx * 1.06, ry * 0.85]]);
  ctx.fillStyle = shade(top, -0.28); ctx.fillRect(rx * 0.35, hc - ry * 0.8, rx * 0.65, ry * 1.1);
  if (cap) { ctx.fillStyle = shade(top, -0.4); ctx.fillRect(-rx * 0.4, hc + ry * 0.12, rx * 0.8, ry * 0.16); }
  if (style === 'long') { ctx.fillStyle = hair; ctx.fillRect(-rx * 0.8, hc, rx * 1.6, sh - hc + 0.1); ctx.fillStyle = shade(hair, -0.25); ctx.fillRect(rx * 0.2, hc, rx * 0.6, sh - hc + 0.1); }
}
/** a small flag in club colors, waved in a raised hand @param {FrontFan} F */
function fanFlag({ ctx, sp, mode, sh, ph }) {
  if (!sp.flag || mode !== 'cheer') return;
  const fx = 0.3 * (sp.build ?? 1) + Math.sin(ph) * 0.06, fy = sh - 0.42, wv = Math.sin(ph * 1.7) * 0.04;
  strokePath(ctx, '#d8d6d0', 0.025, [fx, fy + 0.06, fx, fy - 0.5]);
  fillPath(ctx, sp.flag[0], [fx, fy - 0.5, fx + 0.42, fy - 0.48 + wv, fx + 0.42, fy - 0.22 + wv, fx, fy - 0.24]);
  fillPath(ctx, sp.flag[1] ?? '#ffffff',
      [fx, fy - 0.4, fx + 0.42, fy - 0.38 + wv, fx + 0.42, fy - 0.32 + wv, fx, fy - 0.34]);
}

/** ears, the face and, big enough, eyes, brows, a nose and a mouth @param {FrontFan} F */
function fanFace({ ctx, sp, R, hair, style, mode, hc, rx, ry, ph, s }, side = 0) {
  const sk = sp.skin;
  ellipses(ctx, shade(sk, -0.08),
      [[-rx, hc + ry * 0.08, rx * 0.2, ry * 0.26], [rx, hc + ry * 0.08, rx * 0.2, ry * 0.26]]);
  ellipses(ctx, sk, [[0, hc, rx, ry]]);
  ellipses(ctx, 'rgba(0,0,0,0.1)', [[rx * 0.55, hc + ry * 0.1, rx * 0.45, ry * 0.85]]);
  const facePx = ry * s, ink = shade(sk, -0.62);
  if (side) { // (half turned: the hair comes down the side of the head away from it)
    ctx.fillStyle = style === 'bald' ? shade(sk, -0.12) : hair; ctx.fillRect(side > 0 ? -rx * 1.05 : rx * 0.35, hc - ry * 0.6, rx * 0.7, ry * 0.95);
    if (facePx > 3.5) { ctx.fillStyle = ink; ctx.fillRect(side * rx * 0.45 - rx * 0.1, hc - ry * 0.05, rx * 0.22, ry * 0.18); ctx.fillStyle = shade(sk, -0.1); ctx.fillRect(side * rx * 0.95 - rx * 0.1, hc + ry * 0.1, rx * 0.25, ry * 0.25); }
    return;
  }
  if (facePx <= 3.5) return;
  ellipses(ctx, ink, [[-rx * 0.38, hc + ry * 0.02, rx * 0.11, ry * 0.08],
      [rx * 0.38, hc + ry * 0.02, rx * 0.11, ry * 0.08]]);
  if (facePx > 7) {
    ctx.strokeStyle = style === 'bald' ? shade(sk, -0.3) : shade(hair, -0.1); ctx.lineWidth = ry * 0.07;
    ctx.beginPath(); ctx.moveTo(-rx * 0.58, hc - ry * 0.2); ctx.lineTo(-rx * 0.2, hc - ry * 0.24);
    ctx.moveTo(rx * 0.2, hc - ry * 0.24); ctx.lineTo(rx * 0.58, hc - ry * 0.2); ctx.stroke();
    fillPath(ctx, shade(sk, -0.16), [0, hc + ry * 0.05, rx * 0.16, hc + ry * 0.36, -rx * 0.1, hc + ry * 0.38]);
  }
  if (mode === 'cheer' || (mode === 'clap' && R(8) < 0.5)) {
    ellipses(ctx, '#3a1612', [[0, hc + ry * 0.58, rx * 0.26, ry * (0.12 + 0.08 * Math.abs(Math.sin(ph)))]]);
    return;
  }
  ctx.strokeStyle = ink; ctx.lineWidth = ry * 0.07;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.25, hc + ry * 0.56);
  ctx.quadraticCurveTo(0, hc + ry * 0.64, rx * 0.25, hc + ry * 0.56);
  ctx.stroke();
}

/** hair, a cap or a beanie @param {FrontFan} F */
function fanHair({ ctx, sp, R, hair, style, hc, rx, ry }) {
  ctx.fillStyle = hair;
  switch (style) {
    case 'short': case 'long':
      ctx.beginPath();
      ctx.moveTo(-rx * 1.08, hc + ry * 0.15);
      ctx.bezierCurveTo(-rx * 1.25, hc - ry * 1.35, rx * 1.25, hc - ry * 1.35, rx * 1.08, hc + ry * 0.15);
      ctx.lineTo(rx * 0.92, hc - ry * 0.2);
      ctx.quadraticCurveTo(rx * 0.2, hc - ry * (style === 'long' ? 0.42 : 0.55), -rx * 0.5, hc - ry * 0.4);
      ctx.lineTo(-rx * 0.92, hc - ry * 0.2); ctx.closePath(); ctx.fill();
      if (style === 'long') {
        ctx.fillRect(-rx * 1.15, hc - ry * 0.3, rx * 0.3, ry * 1.6);
        ctx.fillRect(rx * 0.85, hc - ry * 0.3, rx * 0.3, ry * 1.6);
      }
      break;
    case 'bald':
      ctx.fillRect(-rx * 1.02, hc - ry * 0.25, rx * 0.22, ry * 0.5);
      ctx.fillRect(rx * 0.8, hc - ry * 0.25, rx * 0.22, ry * 0.5);
      ellipses(ctx, 'rgba(255,255,255,0.18)', [[-rx * 0.3, hc - ry * 0.65, rx * 0.3, ry * 0.15, -0.3]]);
      break;
    case 'cap': {
      const cc = FAN_SCARF[Math.floor(R(9) * FAN_SCARF.length)][0];
      ctx.beginPath();
      ctx.moveTo(-rx * 1.1, hc - ry * 0.3);
      ctx.bezierCurveTo(-rx * 1.12, hc - ry * 1.5, rx * 1.12, hc - ry * 1.5, rx * 1.1, hc - ry * 0.3);
      ctx.closePath(); ctx.fillStyle = cc; ctx.fill();
      ellipses(ctx, shade(cc, -0.45), [[0, hc - ry * 0.24, rx * 1.02, ry * 0.2]]); ellipses(ctx, shade(cc, 0.08), [[0, hc - ry * 0.36, rx * 1.14, ry * 0.2]]); // (the peak, and under it)
      break;
    }
    case 'beanie': {
      const bc = sp.hat ?? FAN_SCARF[Math.floor(R(9) * FAN_SCARF.length)][0];
      ctx.fillStyle = bc; ctx.beginPath(); ctx.moveTo(-rx * 1.1, hc - ry * 0.25);
      ctx.bezierCurveTo(-rx * 1.15, hc - ry * 1.5, rx * 1.15, hc - ry * 1.5, rx * 1.1, hc - ry * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = shade(bc, -0.25); ctx.fillRect(-rx * 1.12, hc - ry * 0.48, rx * 2.24, ry * 0.26);
      disc(ctx, shade(bc, 0.35), 0, hc - ry * 1.18, rx * 0.3);
      break;
    }
  }
}

/** an umbrella held over the head @param {FrontFan} F */
function fanBrolly({ ctx, sp, hc, ry, sh }) {
  if (!sp.umbrella) return;
  const ux = 0.12, top = hc - ry - 0.17;
  strokePath(ctx, '#2a2a2a', 0.025, [ux, sh + 0.06, ux, top - 0.02]);
  ctx.fillStyle = sp.umbrella; ctx.beginPath(); ctx.moveTo(ux - 0.6, top + 0.12);
  ctx.bezierCurveTo(ux - 0.55, top - 0.38, ux + 0.55, top - 0.38, ux + 0.6, top + 0.12);
  for (let i = 5; i >= 0; i--) ctx.quadraticCurveTo(ux - 0.6 + (i + 0.5) * 0.2, top + 0.04, ux - 0.6 + i * 0.2,
      top + 0.12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.012; ctx.beginPath();
  for (const d of [-0.4, 0, 0.4]) {
    ctx.moveTo(ux, top - 0.25);
    ctx.quadraticCurveTo(ux + d * 0.8, top - 0.2, ux + d, top + 0.08);
  }
  ctx.stroke();
}

