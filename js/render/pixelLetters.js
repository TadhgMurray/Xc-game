// Letters for the signs of the pixel style, five pixels high, each on whole pixels: a page's font drawn that small, then cut to the
// picture's few pixels and colors, came out as blots.

/** five rows of each, top to bottom: # is ink @type {Record<string, string>} */
const ROWS = {
  A: '.#. #.# ### #.# #.#', B: '##. #.# ##. #.# ##.', C: '.## #.. #.. #.. .##', D: '##. #.# #.# #.# ##.', E: '### #.. ##. #.. ###', F: '### #.. ##. #.. #..',
  G: '.### #... #.## #..# .###', H: '#.# #.# ### #.# #.#', I: '# # # # #', J: '..# ..# ..# #.# .#.', K: '#..# #.#. ##.. #.#. #..#', L: '#.. #.. #.. #.. ###',
  M: '#...# ##.## #.#.# #...# #...#', N: '#..# ##.# #.## #..# #..#', O: '.##. #..# #..# #..# .##.', P: '##. #.# ##. #.. #..', Q: '.##. #..# #..# #.#. .#.#', R: '##. #.# ##. #.# #.#',
  S: '.## #.. .#. ..# ##.', T: '### .#. .#. .#. .#.', U: '#.# #.# #.# #.# ###', V: '#.# #.# #.# #.# .#.', W: '#...# #...# #.#.# ##.## #...#', X: '#.# #.# .#. #.# #.#',
  Y: '#.# #.# .#. .#. .#.', Z: '### ..# .#. #.. ###', 0: '### #.# #.# #.# ###', 1: '.# ## .# .# .#', 2: '##. ..# .#. #.. ###', 3: '##. ..# .#. ..# ##.', 4: '#.# #.# ### ..# ..#',
  5: '### #.. ##. ..# ##.', 6: '.## #.. ### #.# ###', 7: '### ..# .#. .#. .#.', 8: '### #.# ### #.# ###', 9: '### #.# ### ..# ##.', '.': '. . . . #', '-': '.. .. ## .. ..', '&': '.#.. #.#. .#.. #.## .###',
  ' ': '.. .. .. .. ..',
};
export const TALL = 5;

/** a sign's words in the letters there are: capitals, no accents @param {string} text */
export const plain = (text) => [...text.toUpperCase().normalize('NFD')].filter((c) => Object.hasOwn(ROWS, c)).join('').replace(/ +/g, ' ').trim();
/** @param {string} c */ const wide = (c) => (ROWS[c].length - 4) / 5;
/** how many pixels across @param {string} text of plain's */
export const across = (text) => [...text].reduce((a, c) => a + wide(c) + 1, -1);

/**
 * The most of a sign's words that fits: all of it, or as many as do from its first (a place's name still says which it is), or none.
 * @param {string} text @param {number} room pixels @returns {string}
 */
export function fitting(text, room) {
  const W = plain(text).split(' ');
  while (W.length && across(W.join(' ')) > room) W.pop();
  while (W.length > 1 && /^(AT|OF|THE|&|-|DE|AND)$/.test(W[W.length - 1])) W.pop();
  return W.join(' ');
}
/** the ink of a text: [across, down] of each pixel, by letter @param {string} text of plain's @returns {{ x: number, w: number, ink: [number, number][] }[]} */
export function lettersOf(text) {
  let x = 0;
  return [...text].map((c) => {
    const w = wide(c), ink = /** @type {[number, number][]} */ ([]);
    if (c !== ' ') ROWS[c].split(' ').forEach((r, y) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') ink.push([i, y]); });
    const L = { x, w, ink }; x += w + 1; return L;
  });
}
/** its words: where each begins and how wide it is @param {string} text of plain's @returns {{ x: number, w: number }[]} */
export function wordsOf(text) {
  let x = 0;
  return text.split(' ').map((q) => { const w = across(q), W = { x, w }; x += w + 1 + wide(' ') + 1; return W; });
}
/** @type {Map<string, HTMLCanvasElement>} */ const SIGNS = new Map();
/**
 * A text on whole art pixels, from x on, a word at a time (on a slope a letter lower than the next looked broken). @param {CanvasRenderingContext2D} ctx in CSS pixels
 * @param {string} text of plain's @param {{ x: number, top: (word: number) => number, col: string, dpr: number, k: number }} o x: its first art pixel;
 * top: the art pixel a word's top is at; dpr: art pixels to a CSS one; k: art pixels to one of a letter's
 */
export function drawLetters(ctx, text, { x, top, col, dpr, k }) {
  const key = `${text}|${col}|${k}`, h = TALL * k;
  let cv = SIGNS.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = Math.max(1, across(text) * k); cv.height = h;
    const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d', { willReadFrequently: true })); g.fillStyle = col;
    for (const q of lettersOf(text)) for (const [i, j] of q.ink) g.fillRect((q.x + i) * k, j * k, k, k);
    if (SIGNS.size > 40) SIGNS.clear();
    SIGNS.set(key, cv);
  }
  const sm = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  for (const [i, q] of wordsOf(text).entries()) ctx.drawImage(cv, q.x * k, 0, q.w * k, h, (x + q.x * k) / dpr, top(i) / dpr, (q.w * k) / dpr, h / dpr);
  ctx.imageSmoothingEnabled = sm;
}
