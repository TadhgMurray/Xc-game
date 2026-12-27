// A result to share: what is kept of it, what its picture says, and where everything on the picture goes. The browser draws the picture
// (js/ui/shareDraw.js) and the game's server draws the link's preview (server/sharePic.mjs), both from the list pictureOf makes, so the two are
// one look. No page is needed here (no DOM).
//
// What is kept is a few numbers and three short lines: the runner's name in the game, never an account's, and nothing of who plays.

import { DIVISIONS, courseById, courseFor, eventName, raceDiv, xcDist } from '../data/courses.js';
import { biggerWins } from '../data/events.js';
import { coursePath } from '../render/overview.js';
import { routed } from '../sim/route.js';
import { fmtTime, ordinal } from '../util.js';
import { dailyOn, dayName, dayOf } from './daily.js';
import { okName } from './okName.js';

/** @typedef {import('../sim/types.js').Course} Course */
/**
 * k: whose result (a team's has points, t none); c: the course; D: meters; ev: a relay's name; name: the runner's or the team's; what: the race;
 * win: the team won, with so many points; mark: what mark it was; day: the race of the day's, and which; run: days in a row
 * @typedef {{ k: 'run' | 'team', c: string, div: string, D: number, ev: string, place: number, n: number, t: number | null, pts: number | null, name: string,
 *   what: string, win: number | null, mark: string, day: number | null, run: number }} Shared
 */
/** what the picture says; hide: the race of a day not over yet, whose course is a surprise @typedef {{ c: string, D: number, place: number, n: number, of: string, name: string, course: string, race: string, big: string, tag: string, hide: boolean }} Card */

/** the marks a result can be, best first */
export const MARKS = ['Course record', 'Stadium record', 'Meet record', 'PR'];
/** how long a link works, days */
export const KEPT_DAYS = 90;
/** the picture, and how much of it the strip at its foot takes; low: how much of the foot the runner is kept clear of (less than the strip,
 * or the arch would be up behind the logo) */
export const WIDE = { w: 1200, h: 630, bar: 206, low: 106 }, TALL = { w: 1080, h: 1350, bar: 462, low: 380 };
/** where the game is, on the picture */
const SITE = 'harrierxc.com';

/** a line someone sent: letters, figures and plain marks, and fit to be seen @param {unknown} s @param {number} n */
function line(s, n) {
  const t = [...String(s ?? '').normalize('NFC')].filter((c) => /[\p{L}\p{M}\p{N} .,'’&()/:_-]/u.test(c)).join('').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim();
  const cut = [...t].slice(0, n).join('').trim();
  return okName(cut) && !/\b(?:https?|www)\b|\.(?:com|net|org|io|gg|ru|co|xyz)\b/i.test(cut) ? cut : '';
}
const int = (/** @type {unknown} */ x, /** @type {number} */ a, /** @type {number} */ b) => Number.isInteger(x) && Number(x) >= a && Number(x) <= b;

/** What was sent, as it is kept: only what the game could have said, or null. @param {any} o @param {number} [now] ms @returns {Shared | null} */
export function okShared(o, now = Date.now()) {
  const c = typeof o?.c === 'string' ? courseById(o.c) : null;
  if (!c || !Object.hasOwn(DIVISIONS, String(o.div)) || !int(o.n, 1, 2000) || !int(o.place, 1, o.n)) return null;
  if (typeof o.D !== 'number' || !(o.D >= 55 && o.D <= 50000) || (c.track && biggerWins(o.D))) return null; // (a jump or a throw has no picture yet)
  const team = o.k === 'team', t = Number(o.t);
  if (team ? !int(o.pts, 0, 1e5) : !(t >= (o.D < 100 ? 5 : 9) && t <= 36000)) return null;
  const day = int(o.day, 0, dayOf(now)) && dailyOn(o.day).course === o.c ? Number(o.day) : null;
  return { k: team ? 'team' : 'run', c: o.c, div: o.div, D: o.D, ev: line(o.ev, 40), place: o.place, n: o.n, t: team ? null : Math.round(t * 100) / 100, pts: team ? o.pts : null,
    name: line(o.name, 40), what: line(o.what, 48), win: int(o.win, 0, 1e5) ? o.win : null, mark: MARKS.includes(o.mark) ? o.mark : '', day, run: day != null && int(o.run, 2, 5000) ? o.run : 0 };
}
/** what a race is, without its course: Championship, for Van Cortlandt Park Championship @param {string} meet @param {string} course */
export const whatOf = (meet, course) => (meet.startsWith(course) ? meet.slice(course.length).replace(/^[\s,:]+/, '') : meet);

/** What the picture says of a result now. @param {Shared} s @param {number} [now] ms @returns {Card} */
export function cardOf(s, now = Date.now()) {
  const c = /** @type {Course} */ (courseFor(s.c)), hide = s.day != null && dayOf(now) <= s.day, team = s.k === 'team';
  const dist = s.ev || (c.track ? eventName(s.D) : xcDist(s.D)), who = `${raceDiv(/** @type {any} */ (DIVISIONS)[s.div])} ${dist}`;
  const what = s.day != null ? `Race of the day, ${dayName(s.day, true)}` : s.what;
  const streak = s.run ? `${s.run} days in a row` : s.mark, tag = s.win != null ? `Team win, ${s.win} points` : streak;
  return { c: s.c, D: s.D, place: s.place, n: s.n, of: `of ${s.n}${team ? ' teams' : ''}`, name: s.name || (team ? 'A team' : 'A runner'), course: hide ? 'Race of the day' : c.name,
    race: hide ? dayName(/** @type {number} */ (s.day), true) : [what, who].filter(Boolean).join(', '), big: team ? `${s.pts} pts` : fmtTime(s.t), tag, hide };
}
/** The same in words, for the link's title and what is read out. @param {Card} c */
export const wordsOf = (c) => `${c.name}, ${ordinal(c.place)} ${c.of}, ${c.big.replace(' pts', ' points')}`;

/** the points that make a line's shape, the rest left out @param {number[][]} p @param {number} e how far off they may be @returns {number[][]} */
function thin(p, e) {
  if (p.length < 3) return p;
  const a = p[0], b = p[p.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  let far = 0, k = 0;
  p.forEach((q, i) => { const d = l > 1e-6 ? Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / l : Math.hypot(q[0] - a[0], q[1] - a[1]); if (d > far) { far = d; k = i; } });
  return far > e ? [...thin(p.slice(0, k + 1), e).slice(0, -1), ...thin(p.slice(k), e)] : [a, b];
}
/** The way the race goes, fitted into a box. @param {string} id @param {number} D @param {[number, number, number, number]} box x, y, w, h @returns {number[][]} */
export function wayIn(id, D, [x, y, w, h]) {
  const c = courseFor(id), p = coursePath(c.track ? c : routed(c, D)).pts, X = p.map((q) => q[0]), Y = p.map((q) => q[1]);
  const x0 = Math.min(...X), y0 = Math.min(...Y), W = Math.max(...X) - x0 || 1, H = Math.max(...Y) - y0 || 1, k = Math.min(w / W, h / H);
  return thin(p.map((q) => [x + (w - W * k) / 2 + (q[0] - x0) * k, y + (h - H * k) / 2 + (q[1] - y0) * k]), 0.6).map(([a, b]) => [Math.round(a * 10) / 10, Math.round(b * 10) / 10]);
}

/** @typedef {'lcd' | 'bold' | 'text'} Face the game's pixel letters; Archivo 700; Archivo 600, a little narrow */
/** @typedef {{ k: 'text', f: Face, s: number, x: number, y: number, t: string, c: string, a: 'l' | 'r' | 'c', out?: { by: number, c: string }, sh?: [number, number, string][] }} Text y: the line it stands on; out: an edge all around; sh: its shadows, the farthest first */
/** @typedef {{ k: 'frame' } | { k: 'strip', y: number, h: number } | { k: 'rect', x: number, y: number, w: number, h: number, c: string }
 *   | Text | { k: 'way', p: number[][], s: number }} Op frame: the finish, over the whole of the picture, under everything */

const EDGE = '#070a14', DEEP = '#0a0e1a', FLAG = '#c4361f', PAPER = '#fffbef', INK = '#1a1f30';
/** how tall a capital is, of the letters' size */
const CAP = { lcd: 750 / 1350, bold: 0.686, text: 0.686 };

/** the bib with the place @param {Card} c @param {(f: Face, t: string, s: number) => number} wide @param {readonly number[]} at x, y, w, h, and how big a figure may be @returns {Op[]} */
function bib(c, wide, [x, y, w, h, top]) {
  const e = 6, sh = Math.round(w * 0.053), pin = Math.round(w * 0.045), big = fit(wide, 'lcd', String(c.place), top, w - 52), small = fit(wide, 'bold', c.of, Math.round(w * 0.115), w - 60);
  const mid = x + w / 2, band = Math.round(w * 0.083), room = h - band, tall = big * CAP.lcd, all = tall + small * 1.45, at = y + band + (room - all) / 2 + tall;
  const pins = [[x + 12, y + band + 10], [x + w - 12 - pin, y + band + 10], [x + 12, y + h - 12 - pin], [x + w - 12 - pin, y + h - 12 - pin]];
  return [
    { k: 'rect', x: x + sh, y: y + sh, w, h, c: 'rgba(0,0,0,.45)' },
    { k: 'rect', x: x - e, y, w: w + 2 * e, h, c: EDGE }, { k: 'rect', x, y: y - e, w, h: h + 2 * e, c: EDGE },
    { k: 'rect', x, y, w, h, c: PAPER }, { k: 'rect', x, y, w, h: band, c: FLAG },
    ...pins.map(([a, b]) => /** @type {Op} */ ({ k: 'rect', x: a, y: b, w: pin, h: pin, c: '#8d93a6' })),
    { k: 'text', f: 'lcd', s: big, x: mid, y: Math.round(at), t: String(c.place), c: INK, a: 'c' },
    { k: 'text', f: 'bold', s: small, x: mid, y: Math.round(at + small * 1.4), t: c.of, c: '#4c5264', a: 'c' },
  ];
}
/** the size a line fits its room at @param {(f: Face, t: string, s: number) => number} wide @param {Face} f @param {string} t @param {number} s @param {number} room */
function fit(wide, f, t, s, room) { const w = wide(f, t, s); return w > room ? Math.max(12, Math.floor((s * room) / w)) : s; }
/** HARRIER as on the home screen, with a dark edge so that it reads on a pale sky @param {number} x @param {number} y @param {number} s @returns {Op} */
const logo = (x, y, s) => { const d = Math.max(2, Math.round(s * 0.036)); return { k: 'text', f: 'lcd', s, x, y, t: 'Harrier', c: '#fff', a: 'l', out: { by: d, c: DEEP }, sh: [[2 * d, 2 * d, DEEP], [d, d, FLAG]] }; };
/** @param {Card} c @param {(f: Face, t: string, s: number) => number} wide @param {readonly number[]} at x, y, and how big @returns {Op[]} */
function tag(c, wide, [x, y, s]) {
  if (!c.tag) return [];
  const p = Math.round(s * 0.42), h = Math.round(s * 1.56);
  return [{ k: 'rect', x: x - 4, y: y - 4, w: wide('bold', c.tag, s) + 2 * p + 8, h: h + 8, c: EDGE }, { k: 'rect', x, y, w: wide('bold', c.tag, s) + 2 * p, h, c: '#ffe45c' },
    { k: 'text', f: 'bold', s, x: x + p, y: Math.round(y + (h + s * CAP.bold) / 2), t: c.tag, c: INK, a: 'l' }];
}

/**
 * The picture, from the back to the front.
 * @param {Card} c @param {{ tall?: boolean, arch?: number[] | null, wide: (f: Face, t: string, s: number) => number }} o arch: where the finish's arch is on it,
 * [left, top, right]; wide: how wide a line comes out @returns {Op[]}
 */
export function pictureOf(c, { tall = false, arch = null, wide }) {
  const V = tall
    ? { bib: [48, 738, 330, 330, 280], x: 48, r: 1032, room: 984, time: [210, 1078, 600], name: [112, 1182], course: [44, 1252], race: [32, 1300], way: [866, 640, 170, 170, 8], logo: [48, 104, 104], tag: [34, 48, 36] }
    : { bib: [40, 330, 264, 262, 220], x: 344, r: 1164, room: 480, time: [136, 550, 420], name: [78, 503], course: [35, 553], race: [28, 592], way: [1016, 30, 150, 150, 7], logo: [28, 80, 92], tag: [30, 22, 26] };
  const H = tall ? TALL : WIDE, strip = H.h - H.bar;
  const time = fit(wide, 'lcd', c.big, V.time[0], V.time[2]), left = tall ? V.room : Math.min(V.room, V.r - wide('lcd', c.big, time) - 24 - V.x), site = V.race[0], room = V.room - (tall ? wide('bold', SITE, site) + 30 : 0);
  const say = (/** @type {Face} */ f, /** @type {string} */ t, /** @type {number[]} */ [s, y], /** @type {number} */ w, /** @type {string} */ col) => /** @type {Op} */ ({ k: 'text', f, s: fit(wide, f, t, s, w), x: V.x, y, t, c: col, a: 'l' });
  /** @type {Op[]} */ const out = [{ k: 'frame' }, { k: 'strip', y: strip, h: H.bar }];
  if (!c.hide) {
    const [x, top, w, h, s] = V.way;
    // (lower, where the arch would be behind it)
    const y = !tall && arch && arch[2] > x - 20 && arch[1] < top + h + 14 ? strip - h - 28 : top;
    out.push({ k: 'way', p: wayIn(c.c, c.D, [x, y, w, h]), s });
  }
  // the name of the game, top left, or past the arch where that stands as high (uphill to the line); the tag after it, or below where there's no room
  const [lx, ly, ls] = V.logo, lw = wide('lcd', 'Harrier', ls), at = !tall && arch && arch[1] < ly + 6 && arch[0] < lx + lw + 12 ? arch[2] + 26 : lx, after = Math.round(at + lw + V.tag[0]);
  const beside = tall || !c.tag || after + wide('bold', c.tag, V.tag[2]) + 30 < V.way[0];
  return [...out, logo(at, ly, ls), ...tag(c, wide, beside ? [after, V.tag[1], V.tag[2]] : [at + 4, ly + 28, V.tag[2]]), ...bib(c, wide, V.bib),
    say('lcd', c.name, V.name, left, '#fff'), say('bold', c.course, V.course, left, '#fff'), say('text', c.race, V.race, tall ? room : Math.min(V.room, V.r - V.x - wide('bold', SITE, site) - 24), '#b8bfd4'),
    { k: 'text', f: 'lcd', s: time, x: V.r, y: V.time[1], t: c.big, c: '#ffd23f', a: 'r' }, { k: 'text', f: 'bold', s: site, x: V.r, y: V.race[1], t: SITE, c: '#fff', a: 'r' }];
}
/** how far apart the strip's dots are, how big, and their color over the strip's @type {{ by: number, r: number, c: string, on: string }} */
export const DOTS = { by: 10, r: 2.3, c: '#232c49', on: '#151b2e' };
/** the line at the strip's top @type {{ h: number, c: string }} */
export const LINE = { h: 6, c: EDGE };
