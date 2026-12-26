// Small checks for what leagues and team careers read from the network (league.js,
// teamCareer.js): anything may be missing, the wrong type, or out of range.

import { clamp } from '../util.js';

/** @typedef {import('./career.js').Attrs} Attrs @typedef {import('./career.js').Sex} Sex */
/** @typedef {import('../sim/types.js').Tactic} Tactic @typedef {import('../sim/types.js').Look} Look */

/** @param {unknown} x @returns {Record<string, unknown>|null} an object (or array) */
export const rec = (x) => (typeof x === 'object' && x !== null ? /** @type {Record<string, unknown>} */ (x) : null);
/** @template V @param {Record<string|number, V>} o @param {string|number} k @returns {V|undefined} o's own k */
export const at = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);
// text with no markup or control characters, at most `n` long (`d` if there's none)
/** @param {unknown} s @param {string} [d] @param {number} [n] */
export const cleanText = (s, d = '', n = 40) => String(s ?? '').replace(/'/g, '\u2019') // (an apostrophe, but not one that markup reads)
  // eslint-disable-next-line no-control-regex -- control characters are what it removes
  .replace(/[\u0000-\u001f\u007f-\u009f<>&\x22\x60\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, n) || d;
/** @param {unknown} s @param {string} d */
export const hex = (s, d) => (typeof s === 'string' && /^#[0-9a-f]{3,8}$/i.test(s) ? s : d);
/** @param {unknown} x @param {number} lo @param {number} hi @param {number} d */
export const num = (x, lo, hi, d) => (typeof x === 'number' && isFinite(x) ? clamp(x, lo, hi) : d);
/** @param {unknown} x @param {number} lo @param {number} hi @param {number} d */
export const int = (x, lo, hi, d) => { const v = num(x, lo, hi, NaN); return isFinite(v) ? Math.round(v) : d; };

export const ATTR = /** @type {(keyof Attrs)[]} */ (['end', 'spd', 'hil', 'mud', 'kck', 'iq', 'con']);
/** @type {Tactic[]} */
const TACTICS = ['front', 'pack', 'even', 'kick'];
/** @param {unknown} x @returns {Tactic} */
export const tacticOf = (x) => TACTICS.find((t) => t === x) ?? 'pack';
const STYLES = ['short', 'buzz', 'curly', 'cap', 'long', 'pony', 'bun', 'braid'];
/** @param {unknown} x @param {Sex} sex a runner's look @returns {Look} */
export function cleanLook(x, sex) {
  const L = rec(x) ?? {};
  const style = typeof L.hairStyle === 'string' && STYLES.includes(L.hairStyle) ? L.hairStyle : null;
  return {
    skin: hex(L.skin, '#d19a6e'), hair: hex(L.hair, '#2e211a'), hairStyle: style ?? (sex === 'F' ? 'pony' : 'short'),
    height: num(L.height, 1.5, 2.0, 1.72), shoe: hex(L.shoe, '#f2f2f2'), sock: hex(L.sock, '#ffffff'),
    gait: num(L.gait, 0.9, 1.1, 1), arm: num(L.arm, 0.85, 1.15, 1),
  };
}

// --- codes: six letters and digits, none that look alike ----------------------------------------------
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const makeCode = (rand = Math.random) => Array.from({ length: 6 },
  () => CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]).join('');
/** @param {unknown} s @returns {s is string} */
export const okCode = (s) => typeof s === 'string' && /^[A-Z0-9]{6}$/.test(s);
/** @param {unknown} s a code as someone typed it */
export function cleanCode(s) {
  const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return okCode(c) ? c : null;
}
