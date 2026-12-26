// Small shared helpers: math, seeded randomness, formatting, DOM, storage, color.

/** @type {(x: number, a: number, b: number) => number} */
export const clamp = (x, a, b) => { if (x < a) return a; return x > b ? b : x; };
/** @type {(a: number, b: number, t: number) => number} */
export const lerp = (a, b, t) => a + (b - a) * t;
/** @type {(t: number) => number} */
export const smooth = (t) => t * t * (3 - 2 * t);

// mulberry32: small, fast and good enough for a game
export class RNG {
  constructor(seed = (Math.random() * 2 ** 31) | 0) { this.seed = seed; this.a = seed; }
  next() {
    this.a = (this.a | 0) + 0x6d2b79f5 | 0;
    let t = Math.imul(this.a ^ (this.a >>> 15), 1 | this.a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** @param {number} a @param {number} b */
  range(a, b) { return a + (b - a) * this.next(); }
  /** @param {number} a @param {number} b inclusive */
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  /** @template T @param {readonly T[]} arr @returns {T} */
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  /** @param {number} p */
  chance(p) { return this.next() < p; }
  normal(mu = 0, sd = 1) {
    const u = Math.max(1e-9, this.next()), v = this.next();
    return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  /** @template T @param {T[]} arr in place @returns {T[]} */
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [arr[i], arr[j]] =
        [arr[j], arr[i]]; }
    return arr;
  }
}

/** FNV-1a. @param {string} s */
export const hashStr = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h =
    Math.imul(h, 16777619); } return h >>> 0; };

// --- formatting -----------------------------------------------------------
/** @param {number|null|undefined} sec */
export function fmtTime(sec, dec = 1) {
  if (sec == null || !isFinite(sec)) return '—';
  const neg = sec < 0, q = 10 ** dec;
  // round once, up front, so 3:59.97 to tenths reads 4:00.0 rather than 3:60.0
  const x = dec ? Math.round(Math.abs(sec) * q) / q : Math.floor(Math.abs(sec));
  const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), s = x % 60;
  const ss = dec ? s.toFixed(dec).padStart(3 + dec, '0') : String(Math.floor(s)).padStart(2, '0');
  return (neg ? '-' : '') + (h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`);
}
/** @param {number} mps @param {'mi'|'km'} unit */
export const fmtPace = (mps, unit = 'mi') => (!(mps >= 0.5) ?
    '—' : `${fmtTime((unit === 'mi' ? 1609.344 : 1000) / mps, 0)}/${unit}`);
/** a form change, signed, with a real minus @param {number} f */
export function signPct(f) {
  let s = f > 0 ? '+' : '−';
  if (Math.abs(f) < 0.0005) s = '±';
  return `${s}${Math.abs(f * 100).toFixed(1)}%`;
}
/** a number with a real minus: −2 @param {number} n */
export const minus = (n) => String(n).replace('-', '−');
/** A name that ends a sentence: "Washington U." brings its own period. @param {string} name */
export const stop = (name) => (name.endsWith('.') ? name : `${name}.`);
/** Names in a sentence: "A", "A and B", "A, B and C". @param {string[]} l */
export const list = (l) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
/** @param {number} n */
export const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'],
    v = n % 100; return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`; };
/** a finishing goal in words: win, or a top so many @param {number} g */
export const goalText = (g) => (g === 1 ? 'win' : `top ${g}`);
/** how far behind the winner someone finished: 5.9, 1:05.9 (no 0: in front of the seconds alone) @param {number} sec
 * @param {number} [dec] decimals */
export const fmtGap = (sec, dec = 1) => (sec < 60 - 0.5 / 10 ** dec ? Math.max(0, sec).toFixed(dec) : fmtTime(sec, dec));
/** the same with its unit: 12.3 s, 1:14.3 @param {number} sec @param {number} [dec] */
export const gapS = (sec, dec = 1) => fmtGap(sec, dec) + (sec < 60 - 0.5 / 10 ** dec ? ' s' : '');
/** the same in words that count: under a tenth in hundredths, never none @param {number} sec */
export const closeGap = (sec) => (sec <= 0.09 ? (Math.max(1, Math.ceil(sec * 100 - 1e-6)) / 100).toFixed(2) : fmtGap(sec));
// an effort as the dial shows it: whole percents, with the half steps the buttons move in
/** @param {number} e */
export const effPct = (e) =>
    { const h = Math.round(e * 200) / 2; return `${Number.isInteger(h) ? h : h.toFixed(1)}%`; };

// --- DOM ------------------------------------------------------------------
/** @param {string} sel @param {ParentNode} root */
export const $ = (sel, root = document) => /** @type {HTMLElement} */ (root.querySelector(sel));
/** @param {string} sel @param {ParentNode} root */
export const $$ = (sel, root = document) => /** @type {HTMLElement[]} */ ([...root.querySelectorAll(sel)]);
/** @type {Record<string, string>} */
const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** @param {unknown} s */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENT[c]);

/** work that can be done a step at a time, all in one go @template T @param {Generator<unknown, T>} it @returns {T} */
export function allAtOnce(it) { let r = it.next(); while (!r.done) r = it.next(); return r.value; }

// --- storage (may be unavailable inside sandboxed frames) ------------------
export const store = {
  /** keys another tab has written since this one read them: not written over from here (that lost the other tab's weeks) */
  frozen: /** @type {Set<string>} */ (new Set()),
  /** @template T @param {string} k @param {T} [d] @returns {T | null} what was stored (unchecked), or d, or null */
  get(k, d) {
    const fallback = /** @type {T} */ (d ?? null);
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  /** @param {string} k @param {unknown} v */
  set(k, v) {
    let s; try { s = JSON.stringify(v); } catch { return false; }
    return this.setRaw(k, s);
  },
  /** the stored text itself, unread (null when there's none) @param {string} k */
  raw(k) { try { return localStorage.getItem(k); } catch { return null; } },
  /** @param {string} k @param {string} v text as stored */
  setRaw(k, v) {
    if (this.frozen.has(k)) return false;
    try { localStorage.setItem(k, v); return true; } catch (e) {
      // storage full (not storage missing, as in a sandboxed frame): say so, or the player loses weeks without a word
      const name = /** @type {{ name?: string }} */ (e)?.name ?? '';
      if (/quota/i.test(name) || /** @type {{ code?: number }} */ (e)?.code === 22) {
        try { globalThis.dispatchEvent?.(new CustomEvent('harrier:savefail', { detail: { key: k } })); } catch { /* no window */ }
      }
      return false;
    }
  },
  /** @param {string} k */
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

// --- color ---------------------------------------------------------------
// colors are mixed thousands of times a frame: bytes are read and written from tables ('#rrggbb', nearly all of them:
// most are new each frame, the haze changing with distance, and looking one up cost more than reading it), and any
// other string is read once and kept
/** @typedef {[number, number, number]} RGB */
/** @type {Map<string, RGB>} */
const RGBS = new Map();
/** each hex digit's value by its character code, -1 for anything else */ const HEXV = new Int8Array(128).fill(-1);
for (let i = 0; i < 16; i++) for (const c of [i.toString(16), i.toString(16).toUpperCase()]) HEXV[c.charCodeAt(0)] = i;
/** a '#rrggbb' as one number, or -1 if it isn't one @param {string} s */
export function hexInt(s) {
  if (s.length !== 7 || s.charCodeAt(0) !== 35) return -1;
  let n = 0;
  for (let i = 1; i < 7; i++) {
    const c = s.charCodeAt(i), h = c < 128 ? HEXV[c] : -1;
    if (h < 0) return -1;
    n = n * 16 + h;
  }
  return n;
}
/** @param {string} hex @returns {RGB} */
function rgbOf(hex) {
  const v = typeof hex === 'string' ? hexInt(hex) : -1;
  if (v >= 0) return [v >> 16, (v >> 8) & 255, v & 255];
  let c = RGBS.get(hex);
  if (c) return c;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h, 16);
  c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (RGBS.size > 4096) RGBS.clear();
  RGBS.set(hex, c);
  return c;
}
/** @param {string} hex @returns {RGB} */
export const hexToRgb = (hex) => [...rgbOf(hex)];
const HEX2 = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
/** @param {number} x */
const byte = (x) => HEX2[clamp(Math.round(x), 0, 255)];
/** @type {(r: number, g: number, b: number) => string} */
export const rgbToHex = (r, g, b) => '#' + byte(r) + byte(g) + byte(b);
/** a channel as rgbToHex has it @param {number} x */ const ch = (x) => clamp(Math.round(x), 0, 255);
/** the '#rrggbb' strings of colors asked for lately, each at a place its number gives (a fixed size: one lost is made again) */
const HEXK = new Int32Array(8192).fill(-1), /** @type {string[]} */ HEXS = new Array(8192).fill('');
/** a color of one number as '#rrggbb' @param {number} n */
export function hexOf(n) {
  const i = (n ^ (n >> 11)) & 8191;
  if (HEXK[i] !== n) { HEXK[i] = n; HEXS[i] = rgbToHex(n >> 16, (n >> 8) & 255, n & 255); }
  return HEXS[i];
}
/** mix for colors already numbers (hexInt) @param {number} x @param {number} y @param {number} t */
export const mixInt = (x, y, t) =>
  (ch(lerp(x >> 16, y >> 16, t)) << 16) | (ch(lerp((x >> 8) & 255, (y >> 8) & 255, t)) << 8) | ch(lerp(x & 255, y & 255, t));
/** @param {string} a @param {string} b @param {number} t */
export function mix(a, b, t) {
  const x = typeof a === 'string' ? hexInt(a) : -1, y = typeof b === 'string' ? hexInt(b) : -1;
  if (x >= 0 && y >= 0 && t === t) { // (nearly all of them, a thousand a frame: nothing made but a color not seen lately)
    return hexOf(mixInt(x, y, t));
  }
  const A = rgbOf(a), B = rgbOf(b);
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}
/** @param {string} hex @param {number} amt -1 (black) to 1 (white) */
export const shade = (hex, amt) => (amt < 0 ? mix(hex, '#000000', -amt) : mix(hex, '#ffffff', amt));
/** @param {string} hex @param {number} a */
export const rgba = (hex, a) => { const [r, g, b] = rgbOf(hex); return `rgba(${r},${g},${b},${a})`; };
/** @param {string} hex */
export const luminance = (hex) => { const [r, g, b] = rgbOf(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
