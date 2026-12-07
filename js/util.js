// Small shared helpers: math, seeded randomness, formatting, DOM, storage, colour.

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class RNG {
  constructor(seed = (Math.random() * 2 ** 31) | 0) { this.seed = seed; this.f = mulberry32(seed); }
  next() { return this.f(); }
  range(a, b) { return a + (b - a) * this.f(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
  chance(p) { return this.f() < p; }
  normal(mu = 0, sd = 1) {
    const u = Math.max(1e-9, this.f()), v = this.f();
    return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(this.f() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }
}

export const hashStr = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// --- formatting -----------------------------------------------------------
export function fmtTime(sec, dec = 1) {
  if (sec == null || !isFinite(sec)) return '—';
  const neg = sec < 0; sec = Math.abs(sec);
  // round once, up front, so 3:59.97 to tenths reads 4:00.0 rather than 3:60.0
  const q = 10 ** dec; sec = dec ? Math.round(sec * q) / q : Math.floor(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const ss = dec ? s.toFixed(dec).padStart(3 + dec, '0') : String(Math.floor(s)).padStart(2, '0');
  return (neg ? '-' : '') + (h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`);
}
export function fmtGap(sec) { return sec < 0.05 ? '—' : '+' + (sec < 60 ? sec.toFixed(1) : fmtTime(sec, 0)); }
export function fmtPace(mps, unit = 'mi') {
  if (!mps || mps < 0.5) return '—';
  const d = unit === 'mi' ? 1609.344 : 1000;
  return fmtTime(d / mps, 0) + '/' + unit;
}
export const fmtDist = (m, unit = 'km') => unit === 'mi' ? (m / 1609.344).toFixed(2) + ' mi' : (m / 1000).toFixed(2) + ' km';
export const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

// --- DOM ------------------------------------------------------------------
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

// --- storage (may be unavailable inside sandboxed frames) ------------------
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

// --- colour ---------------------------------------------------------------
// colours are mixed thousands of times a frame: each hex string is read once and kept (a few
// thousand at most), and bytes are written from a table
const RGB = new Map();
function rgbOf(hex) {
  let c = RGB.get(hex);
  if (c) return c;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h, 16);
  c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (RGB.size > 4096) RGB.clear();
  RGB.set(hex, c);
  return c;
}
export const hexToRgb = (hex) => rgbOf(hex).slice();
const HEX2 = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
const byte = (x) => { const v = clamp(Math.round(x), 0, 255); return HEX2[v] ?? v.toString(16).padStart(2, '0'); };
export const rgbToHex = (r, g, b) => '#' + byte(r) + byte(g) + byte(b);
export function mix(a, b, t) {
  const A = rgbOf(a), B = rgbOf(b);
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}
export const shade = (hex, amt) => (amt < 0 ? mix(hex, '#000000', -amt) : mix(hex, '#ffffff', amt));
export function rgba(hex, a) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }
export function luminance(hex) { const [r, g, b] = hexToRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }

// an effort as the dial shows it: whole percents, with the half steps the buttons move in
export const effPct = (e) => { const h = Math.round(e * 200) / 2; return (Number.isInteger(h) ? h : h.toFixed(1)) + '%'; };
