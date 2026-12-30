// The loading screen: your bib on your team's jersey, a line along its foot filling in; on a track, the stadium's start with a lap
// lighting up on the scoreboard. How far along it is goes by how long the last one like it took here (nothing knows how much is left):
// it slows as it nears the end, and is never full before the race is up.

import { clamp, esc, store } from '../util.js';
import { kitFor } from '../render/runner.js';
import { fullName } from '../sim/athlete.js';
import { $, $opt } from './screenTypes.js';

/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {{ title: string, line: string, name?: string, team?: string, no?: number | null, kit?: ReturnType<typeof kitFor>, track?: string | null, out?: string, page?: boolean }} Card
 *   page: a page of the game's on its way, not a race; no: the number on the bib (none: a trail sign, nobody is racing); track: the track's id, for the scoreboard; out: the button of the page's own to press if it goes on too long */

/** a load nobody has timed here yet, and what one is held to (ms) */ const USUAL = 6000, LEAST = 800, MOST = 40000;
/** after this long there is a way out (ms) */ const LONG = 8000;
const KEY = 'harrier.loadMs';

/** how far along, 0 to 1 @param {number} ms @param {number} last how long the last took */
export const farAlong = (ms, last) => 1 - Math.exp((-2.3 * Math.max(0, ms)) / clamp(last, LEAST, MOST));

/** a race's card @param {import('./screenTypes.js').Race} race @param {Runner | null | undefined} r whose bib @param {string} title @param {string} line @returns {Card} */
export function cardOf(race, r, title, line) {
  const f = r ?? race.runners[0], { track } = race.course;
  return { title, line, name: race.relay ? '' : fullName(f.ath), team: f.team?.name ?? '', no: f.idx + 1, kit: kitFor(f.team), track: track ? race.course.id : null, out: '#h-pause' };
}

/** @param {Card} c */
export const loadHtml = (c) => (c.track
  ? `<img class="ld-pic" src="img/load/${esc(c.track)}.webp" alt=""><div class="ld-board"><div class="ld-text"><h2>${esc(c.title)}</h2><p>${esc(c.line)}</p>${c.name || c.team ? `<p>${[c.name, c.team].filter((x) => !!x).map((x) => esc(x ?? '')).join('<br>')}</p>` : ''}</div><canvas class="ld-lap"></canvas></div>`
  : !c.no ? `<div class="ld-pic ld-wood"></div><div class="ld-sign"><h2>${esc(c.title)}</h2><p>${esc(c.line)}</p><i class="ld-bar"><i></i></i></div>`
  : `<canvas class="ld-pic"></canvas><div class="ld-bib"><h2>${esc(c.title)}</h2><b>${c.no}</b><p>${esc(c.name ?? '')}</p><small>${esc(c.line)}</small><i class="ld-bar"><i></i></i>${'<i class="ld-pin"></i>'.repeat(4)}</div>`)
  + `<span role="status" aria-label="Loading"></span>${c.out ? '<button class="btn ld-out" hidden>Pause</button>' : ''}`;

/** the jersey close up: its colors, the folds, the weave @param {HTMLCanvasElement} cv @param {NonNullable<Card['kit']>} kit */
function jersey(cv, kit) {
  const w = (cv.width = Math.max(60, Math.round(innerWidth / 4))), h = (cv.height = Math.max(60, Math.round(innerHeight / 4))), x = cv.getContext('2d');
  if (!x) return;
  const rgb = (/** @type {string} */ c) => { const s = c.length === 4 ? c.replace(/[^#]/g, '$&$&') : c; return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) || 0); };
  const A = rgb(kit.primary), B = rgb(kit.secondary), im = x.createImageData(w, h), d = im.data, m = Math.min(w, h * 1.3);
  /** the second color here? @type {Record<string, (i: number, j: number) => boolean>} */
  const on = {
    sash: (i, j) => { const q = i - w / 2 + (j - h / 2) * 0.55; return q > -m * 0.2 && q < m * 0.2; },
    stripe: (i) => Math.abs(i - w / 2) < m * 0.17, band: (_i, j) => j > h * 0.7 && j < h * 0.9, yoke: (_i, j) => j < h * 0.24,
  };
  const two = on[kit.style] ?? (() => false);
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k += 4) {
      const fold = Math.sin(i * 0.05 + Math.sin(j * 0.03) * 1.6) * 0.5 + Math.sin(i * 0.021 - j * 0.03) * 0.5, sh = Math.round((fold * 1.2 + ((i + j) % 2) * 0.25) * 2) * 4.5, c = two(i, j) ? B : A;
      d[k] = c[0] + sh; d[k + 1] = c[1] + sh; d[k + 2] = c[2] + sh; d[k + 3] = 255;
    }
  }
  x.putImageData(im, 0, 0);
}

/** the scoreboard's lap in bulbs, lit counterclockwise from the finish: an oval as a track is, never stretched @param {HTMLCanvasElement} cv @param {number} f */
function lap(cv, f) {
  const x = cv.getContext('2d'), W = 440, H = 232, R = H / 2 - 8, L = W - 16 - 2 * R, G = 9.5;
  if (!x) return;
  if (cv.width !== W * 2) { cv.width = W * 2; cv.height = H * 2; x.scale(2, 2); }
  x.clearRect(0, 0, W, H);
  for (let n = 0; n < 4; n++) {
    const r = R - n * G * 1.1, bend = Math.PI * r, all = 2 * L + 2 * bend, N = Math.round(all / G);
    for (let i = 0; i < N; i++) {
      let d = (i / N) * all, X = 0, Y = 0;
      if (d < bend) { const a = Math.PI / 2 - d / r; X = 8 + R + L + Math.cos(a) * r; Y = H / 2 + Math.sin(a) * r; }
      else if ((d -= bend) < L) { X = 8 + R + L - d; Y = H / 2 - r; }
      else if ((d -= L) < bend) { const a = -Math.PI / 2 - d / r; X = 8 + R + Math.cos(a) * r; Y = H / 2 + Math.sin(a) * r; }
      else { X = 8 + R + d - bend; Y = H / 2 + r; }
      x.fillStyle = i / N < f ? '#ffc93c' : '#2a3247';
      x.beginPath(); x.arc(X, Y, G * 0.36, 0, 7); x.fill();
    }
  }
}

/**
 * The card in its place (.race-load), going by itself: from now, whether it shows yet or not (the race is being made under the start sheet too), until it has shown and is hidden again.
 * @param {HTMLElement} el @param {Card} c @param {HTMLElement} [root] where its way out is
 */
export function loadCard(el, c, root = document.body) {
  const kind = c.page ? 'page' : c.track ? 'track' : 'xc', t0 = performance.now(), took = /** @type {Record<string, number>} */ (store.get(KEY) ?? {}), last = took[kind] ?? (c.page ? LEAST : USUAL);
  el.classList.add('ld'); el.innerHTML = loadHtml(c);
  const bar = $opt('.ld-bar > i', el), cv = /** @type {HTMLCanvasElement | null} */ ($opt('.ld-lap', el)), out = $opt('.ld-out', el);
  if (out && c.out) out.onclick = () => { $(c.out ?? '', root).click(); };
  let since = 0, painted = false;
  const go = () => {
    if (!el.isConnected || (!c.page && root.classList.contains('drawn'))) { if (since) done(); return; }
    if (el.hidden) { if (since) { done(); return; } } else {
      const now = performance.now(), f = farAlong(now - t0, last);
      since ||= now;
      if (!painted) { painted = true; const j = $opt('canvas.ld-pic', el); if (j && c.kit) jersey(/** @type {HTMLCanvasElement} */ (j), c.kit); }
      if (bar) bar.style.width = `${(f * 100).toFixed(1)}%`;
      if (cv) lap(cv, f);
      if (out && now - since > LONG) out.hidden = false;
    }
    setTimeout(go, 60);
  };
  const done = () => { store.set(KEY, { ...took, [kind]: Math.round(performance.now() - t0) }); };
  setTimeout(go, 0); // (once it is on the page)
}

/** a wait shorter than this has no loading screen: one there and gone was worse than none (ms) */ const BRIEF = 150;
/**
 * A page asked for that isn't here yet: the loading screen over the last one, if it takes longer than a moment.
 * @param {string} title @param {string} [line] @param {{ track?: string | null, now?: boolean }} [o] now: at once, where the page is about to be held
 * @returns {() => void} it is here
 */
export function waitCard(title, line = '', { track = null, now = false } = {}) {
  const el = document.createElement('div');
  el.className = 'race-load wait';
  const up = () => { document.body.append(el); loadCard(el, { title, line, track, page: true }); };
  const t = now ? 0 : setTimeout(up, BRIEF);
  if (now) up();
  return () => { clearTimeout(t); el.remove(); };
}
