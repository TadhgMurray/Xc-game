// A player's own course as a line of letters: the whole of it, packed by the bit, for a link or to paste. Nothing is sent anywhere but by whoever
// passes it on. One that comes in was made by anybody, with anything in it: it is read within the same limits as the creator has, and
// its name is cleaned (ownCourse.js cleanDoc), or it isn't read at all.

import { PLACES, placeNo } from '../data/places.js';
import { LAND, LIMITS, cleanDoc } from './ownCourse.js';

/** @typedef {import('./ownCourse.js').OwnDoc} OwnDoc */
/** the kind of code: one more and an old game says it can't read it. The first has none of what came later, and is still made of a course without any of it, for the old games' sake */ const KIND = 2;
/** a code is never longer than this (letters) */ export const LONGEST = 9000;
// The looks and seasons in the order they are numbered in a code: only ever added to at the end.
const LOOK = ['newengland', 'midwest', 'plains', 'south', 'california', 'northwest', 'rockies', 'desert', 'england'], SEASON = ['summer', 'fall', 'winter', 'spring'];
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** each thing in a list: how many bits its count takes, then each number's bits, what is taken off it, and what it is multiplied by
 * @type {{ k: 'pts' | 'hills' | 'woods' | 'trees' | 'ponds' | 'blds' | 'fences' | 'jumps' | 'props' | 'areas', n: number, f: [number, number?, number?][] }[]} */
const LISTS = [{ k: 'pts', n: 7, f: [[13, 0, 4], [13, 0, 4], [3], [2]] }, { k: 'hills', n: 6, f: [[11], [11], [9], [8, -128]] }, { k: 'woods', n: 8, f: [[11], [11], [8]] }, { k: 'trees', n: 8, f: [[11], [11]] },
  { k: 'ponds', n: 4, f: [[11], [11], [8], [5, 0, 10], [8]] }, { k: 'blds', n: 5, f: [[11], [11], [3], [8]] }, { k: 'fences', n: 5, f: [[11], [11], [11], [11], [2]] }];
/** and in the second kind: more of each, and what came later */
const LISTS2 = [...LISTS.map((l) => ({ ...l, n: { pts: 7, hills: 7, woods: 8, trees: 9, ponds: 4, blds: 5, fences: 6 }[/** @type {'pts'} */ (l.k)] })),
  .../** @type {typeof LISTS} */ ([{ k: 'jumps', n: 5, f: [[11], [11], [4]] }, { k: 'props', n: 8, f: [[11], [11], [6], [9]] }, { k: 'areas', n: 6, f: [[11], [11], [8], [4]] }])];
/** whether a doc needs the second kind @param {OwnDoc} d */
const isNew = (d) => !!(d.jumps.length + d.props.length + d.areas.length + d.cuts.length + d.names.length) || LISTS.some(({ k, n }) => d[k].length >= 2 ** n);

/** a sum over the letters, so that one cut short or mistyped is told @param {number[]} v */
const sum = (v) => { let h = 0x811c; for (const x of v) h = Math.imul(h ^ x, 0x0193) & 0xffff; return h; };

/** @param {OwnDoc} doc @returns {string} */
export function encodeCourse(doc) {
  /** @type {number[]} six bits each */ const out = []; let hold = 0, held = 0;
  const put = (/** @type {number} */ v, /** @type {number} */ bits) => { for (let i = bits - 1; i >= 0; i--) { hold = (hold << 1) | ((v >> i) & 1); if (++held === 6) { out.push(hold); hold = 0; held = 0; } } };
  const name = new TextEncoder().encode(doc.name).slice(0, 96);
  const kind = isNew(doc) ? 2 : 1;
  put(kind, 6); put(name.length, 7); for (const b of name) put(b, 8);
  put(LOOK.indexOf(doc.look), 5); put(SEASON.indexOf(doc.season), 3); put(doc.mud, 2); put(doc.seed, 16); put(doc.roll, 2); put(Number(doc.loop), 1); put(doc.laps, 5); put(doc.dist, 14); put(Math.round(doc.fin * 100), 14);
  for (const { k, n, f } of kind === 2 ? LISTS2 : LISTS) { put(doc[k].length, n); for (const row of doc[k]) f.forEach(([bits, less = 0, by = 1], i) => put(Math.round(row[i] * by) - less, bits)); }
  if (kind === 2) {
    const text = (/** @type {string} */ t) => { const b = new TextEncoder().encode(t).slice(0, 63); put(b.length, 6); for (const q of b) put(q, 8); };
    put(doc.cuts.length, 2); for (const [g, w, ...P] of doc.cuts) { put(g, 3); put(w, 2); put(P.length >> 1, 4); for (const v of P) put(Math.round(v * 4), 13); }
    put(doc.order.length, 5); for (const o of doc.order) put(o, 2);
    put(doc.names.length, 4); for (const [x, y, t] of doc.names) { put(x, 11); put(y, 11); text(t); }
  }
  // (last of all, and only where it has one, so every other code stays as it was, and an older game reads this one without it)
  if (doc.loc && placeNo(doc.loc) >= 0) put(placeNo(doc.loc) + 1, 8);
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
  if (body[0] !== 1 && body[0] !== KIND) return bad(body[0] > KIND && body[0] < 8 ? 'That course was made in a newer version of the game.' : 'That isn\'t a course code.');
  if (((a << 12) | (b << 6) | c) !== sum(body)) return bad('Part of the code is missing or changed. Copy all of it and try again.');
  let at = 0, over = false;
  const get = (/** @type {number} */ bits) => { let x = 0; for (let i = 0; i < bits; i++, at++) { if (at >= body.length * 6) { over = true; return 0; } x = (x << 1) | ((body[Math.floor(at / 6)] >> (5 - (at % 6))) & 1); } return x; };
  get(6);
  const name = new TextDecoder().decode(new Uint8Array(Array.from({ length: get(7) }, () => get(8))));
  /** @type {any} */ const o = { name, look: LOOK[get(5)], season: SEASON[get(3)], mud: get(2), seed: get(16), roll: get(2), loop: !!get(1), laps: get(5), dist: get(14), fin: get(14) / 100 };
  for (const { k, n, f } of body[0] === 2 ? LISTS2 : LISTS) {
    const many = get(n);
    if (over || many > LIMITS[k]) return bad('That course has more in it than a course can have.');
    o[k] = Array.from({ length: many }, () => f.map(([bits, less = 0, by = 1]) => (get(bits) + less) / by));
    if (over) return bad('Part of the code is missing or changed. Copy all of it and try again.');
    if (o[k].some((/** @type {number[]} */ r) => r[0] > LAND || r[1] > LAND)) return bad('That course goes off the land.');
  }
  if (body[0] === 2) {
    o.cuts = Array.from({ length: get(2) }, () => { const g = get(3), w = get(2); return [g, w, ...Array.from({ length: 2 * get(4) }, () => get(13) / 4)]; });
    o.order = Array.from({ length: get(5) }, () => get(2));
    o.names = Array.from({ length: get(4) }, () => { const x = get(11), y = get(11); return [x, y, new TextDecoder().decode(new Uint8Array(Array.from({ length: get(6) }, () => get(8))))]; });
    if (over) return bad('Part of the code is missing or changed. Copy all of it and try again.');
  }
  if (body.length * 6 - at >= 8) o.loc = PLACES[get(8) - 1]?.[0]; // (less than that is the last letter's filling)
  const doc = cleanDoc(o);
  return doc && doc.pts.length > 1 ? { doc } : bad('There is no course in that code.');
}
