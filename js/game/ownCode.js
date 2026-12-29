// A player's own course as a line of letters: the whole of it, packed by the bit, for a link or to paste. Nothing is sent anywhere but by whoever
// passes it on. One that comes in was made by anybody, with anything in it: it is read within the same limits as the creator has, and
// its name is cleaned (ownCourse.js cleanDoc), or it isn't read at all.

import { LAND, LIMITS, cleanDoc } from './ownCourse.js';

/** @typedef {import('./ownCourse.js').OwnDoc} OwnDoc */
/** the kind of code: one more and an old game says it can't read it */ const KIND = 1;
/** a code is never longer than this (letters) */ export const LONGEST = 4000;
// The looks and seasons in the order they are numbered in a code: only ever added to at the end.
const LOOK = ['newengland', 'midwest', 'plains', 'south', 'california', 'northwest', 'rockies', 'desert', 'england'], SEASON = ['summer', 'fall', 'winter', 'spring'];
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** each thing in a list: how many bits its count takes, then each number's bits, what is taken off it, and what it is multiplied by
 * @type {{ k: 'pts' | 'hills' | 'woods' | 'trees' | 'ponds' | 'blds' | 'fences', n: number, f: [number, number?, number?][] }[]} */
const LISTS = [{ k: 'pts', n: 7, f: [[13, 0, 4], [13, 0, 4], [3], [2]] }, { k: 'hills', n: 6, f: [[11], [11], [9], [8, -128]] }, { k: 'woods', n: 8, f: [[11], [11], [8]] }, { k: 'trees', n: 8, f: [[11], [11]] },
  { k: 'ponds', n: 4, f: [[11], [11], [8], [5, 0, 10], [8]] }, { k: 'blds', n: 5, f: [[11], [11], [3], [8]] }, { k: 'fences', n: 5, f: [[11], [11], [11], [11], [2]] }];

/** a sum over the letters, so that one cut short or mistyped is told @param {number[]} v */
const sum = (v) => { let h = 0x811c; for (const x of v) h = Math.imul(h ^ x, 0x0193) & 0xffff; return h; };

/** @param {OwnDoc} doc @returns {string} */
export function encodeCourse(doc) {
  /** @type {number[]} six bits each */ const out = []; let hold = 0, held = 0;
  const put = (/** @type {number} */ v, /** @type {number} */ bits) => { for (let i = bits - 1; i >= 0; i--) { hold = (hold << 1) | ((v >> i) & 1); if (++held === 6) { out.push(hold); hold = 0; held = 0; } } };
  const name = new TextEncoder().encode(doc.name).slice(0, 96);
  put(KIND, 6); put(name.length, 7); for (const b of name) put(b, 8);
  put(LOOK.indexOf(doc.look), 5); put(SEASON.indexOf(doc.season), 3); put(doc.mud, 2); put(doc.seed, 16); put(doc.roll, 2); put(Number(doc.loop), 1); put(doc.laps, 5); put(doc.dist, 14); put(Math.round(doc.fin * 100), 14);
  for (const { k, n, f } of LISTS) { put(doc[k].length, n); for (const row of doc[k]) f.forEach(([bits, less = 0, by = 1], i) => put(Math.round(row[i] * by) - less, bits)); }
  if (held) put(0, 6 - held);
  const s = sum(out); out.push(s >> 12, (s >> 6) & 63, s & 63);
  return out.map((v) => ABC[v]).join('');
}
/** A code read: the course, or why not. A whole link will do. @param {unknown} text @returns {{ doc: OwnDoc } | { bad: string }} */
export function decodeCourse(text) {
  const bad = (/** @type {string} */ t) => ({ bad: t }), said = typeof text === 'string' ? text.slice(0, LONGEST + 600).trim() : '';
  const code = (/[#&?]own=([\w-]*)/.exec(said)?.[1] ?? said).replace(/\s+/g, '');
  if (!code) return bad('Paste a course link or code first.');
  if (code.length > LONGEST || code.length < 20 || /[^\w-]/.test(code)) return bad('That isn\'t a course code.');
  const v = [...code].map((c) => ABC.indexOf(c)), body = v.slice(0, -3), [a, b, c] = v.slice(-3);
  if (body[0] !== KIND) return bad(body[0] > KIND && body[0] < 8 ? 'That course was made in a newer version of the game.' : 'That isn\'t a course code.');
  if (((a << 12) | (b << 6) | c) !== sum(body)) return bad('Part of the code is missing or changed. Copy all of it and try again.');
  let at = 0, over = false;
  const get = (/** @type {number} */ bits) => { let x = 0; for (let i = 0; i < bits; i++, at++) { if (at >= body.length * 6) { over = true; return 0; } x = (x << 1) | ((body[Math.floor(at / 6)] >> (5 - (at % 6))) & 1); } return x; };
  get(6);
  const name = new TextDecoder().decode(new Uint8Array(Array.from({ length: get(7) }, () => get(8))));
  /** @type {any} */ const o = { name, look: LOOK[get(5)], season: SEASON[get(3)], mud: get(2), seed: get(16), roll: get(2), loop: !!get(1), laps: get(5), dist: get(14), fin: get(14) / 100 };
  for (const { k, n, f } of LISTS) {
    const many = get(n);
    if (over || many > LIMITS[k]) return bad('That course has more in it than a course can have.');
    o[k] = Array.from({ length: many }, () => f.map(([bits, less = 0, by = 1]) => (get(bits) + less) / by));
    if (over) return bad('Part of the code is missing or changed. Copy all of it and try again.');
    if (o[k].some((/** @type {number[]} */ r) => r[0] > LAND || r[1] > LAND)) return bad('That course goes off the land.');
  }
  const doc = cleanDoc(o);
  return doc && doc.pts.length > 1 ? { doc } : bad('There is no course in that code.');
}
