// A shared result's picture, drawn in the browser: js/game/shareCard.js says what goes where, and the game's server draws the link's preview from
// the same list (server/sharePic.mjs).

import { DOTS, LINE, TALL, WIDE, pictureOf } from '../game/shareCard.js';

/** @typedef {import('../game/shareCard.js').Card} Card */
/** @typedef {import('../game/shareCard.js').Text} Text */
const FONT = { lcd: '400 %px "Jersey 15"', bold: '700 %px Archivo', text: '600 %px Archivo' };
/** @param {CanvasRenderingContext2D} x @param {import('../game/shareCard.js').Face} f @param {number} s */
function face(x, f, s) { x.font = `${FONT[f].replace('%', String(s))}, sans-serif`; if ('fontStretch' in x) x.fontStretch = f === 'text' ? 'semi-condensed' : 'normal'; }

/** @param {CanvasRenderingContext2D} x @param {Text} o */
function letters(x, o) {
  face(x, o.f, o.s);
  x.textAlign = /** @type {const} */ ({ l: 'left', r: 'right', c: 'center' })[o.a]; x.textBaseline = 'alphabetic';
  const put = (/** @type {number} */ dx, /** @type {number} */ dy, /** @type {string} */ c) => { x.fillStyle = c; x.fillText(o.t, o.x + dx, o.y + dy); };
  const edge = (/** @type {number} */ dx, /** @type {number} */ dy) => { const e = o.out; if (e) for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) put(dx + a * e.by, dy + b * e.by, e.c); };
  for (const [dx, dy, c] of o.sh ?? []) if (c === o.out?.c) { edge(dx, dy); put(dx, dy, c); }
  edge(0, 0);
  for (const [dx, dy, c] of o.sh ?? []) if (c !== o.out?.c) put(dx, dy, c);
  put(0, 0, o.c);
}
/** @param {CanvasRenderingContext2D} x @param {number[][]} p @param {number} s */
function way(x, p, s) {
  x.lineJoin = x.lineCap = 'round';
  for (const [w, c] of /** @type {[number, string][]} */ ([[s + 8, LINE.c], [s, '#fff']])) { x.lineWidth = w; x.strokeStyle = c; x.beginPath(); p.forEach(([a, b], i) => { if (i) x.lineTo(a, b); else x.moveTo(a, b); }); x.stroke(); }
  const [a, b] = p[p.length - 1].map(Math.round);
  x.fillStyle = LINE.c; x.fillRect(a - 11, b - 11, 22, 22); x.fillStyle = '#c4361f'; x.fillRect(a - 7, b - 7, 14, 14);
}
/** the finish over the whole picture, its pixels kept square @param {CanvasRenderingContext2D} x @param {CanvasImageSource & { width: number, height: number }} im @param {number} w @param {number} h @param {number} strip how much of it is seen */
function frame(x, im, w, h, strip) {
  x.imageSmoothingEnabled = false;
  if (im.width / im.height > (w / h) * 1.2) { // (a wide one in a tall picture: the middle of it, what is over the strip as tall as that)
    const seen = (im.height * 424) / 630, k = strip / seen; x.drawImage(im, (w - im.width * k) / 2, 0, im.width * k, im.height * k);
  } else x.drawImage(im, 0, 0, w, h);
  x.imageSmoothingEnabled = true;
}

/** @param {Card} c @param {{ im: any, arch: number[] | null } | null} pic @param {boolean} [tall] @returns {Promise<HTMLCanvasElement>} */
export async function drawCard(c, pic, tall = false) {
  await Promise.all([document.fonts.load('80px "Jersey 15"'), document.fonts.load('700 30px Archivo'), document.fonts.load('600 30px Archivo')]).catch(() => {});
  const { w, h } = tall ? TALL : WIDE, cv = document.createElement('canvas'), x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  cv.width = w; cv.height = h;
  const wide = (/** @type {import('../game/shareCard.js').Face} */ f, /** @type {string} */ t, /** @type {number} */ s) => { face(x, f, s); return x.measureText(t).width; };
  const L = pictureOf(c, { tall, arch: pic?.arch ?? null, wide }), strip = L.find((o) => o.k === 'strip')?.y ?? h;
  for (const o of L) {
    if (o.k === 'frame') { x.fillStyle = '#5b9a35'; x.fillRect(0, 0, w, h); if (pic) frame(x, pic.im, w, h, strip); }
    else if (o.k === 'strip') {
      x.fillStyle = DOTS.on; x.fillRect(0, o.y, w, o.h); x.fillStyle = DOTS.c;
      for (let j = o.y + DOTS.by / 2; j < h; j += DOTS.by) for (let i = DOTS.by / 2; i < w; i += DOTS.by) { x.beginPath(); x.arc(i, j, DOTS.r, 0, 7); x.fill(); }
      x.fillStyle = LINE.c; x.fillRect(0, o.y, w, LINE.h);
    } else if (o.k === 'rect') { x.fillStyle = o.c; x.fillRect(o.x, o.y, o.w, o.h); } else if (o.k === 'way') way(x, o.p, o.s); else letters(x, o);
  }
  return cv;
}
