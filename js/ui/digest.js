// Last week's report, cut to what matters: the few lines worth reading first, the rest behind a button.
// What needs you is never put away: a sore leg, an injury, a letter, an offer, a race you qualified for.

import { esc } from '../util.js';
import { lineHtml, logHtml, footBar } from './pageKit.js';

/** `w`: how much it matters (none: by its words, below). `brief`: a shorter way to say it, the full one then put away.
 * @typedef {import('./pageKit.js').Line & { w?: number, brief?: string }} Line */

/** always shown */
export const MUST = 3;
/** the lines to show when nothing must be */
const FEW = 3;

const RIVAL = /\bbeat (you|your|[A-Z])|first time you met/;
/** What a line is about, by its words, for lines the game wrote with no weight; the first that fits. @type {[RegExp, number][]} */
const ABOUT = [
  [/^Race-day form|warm-up|^Training gains|^Fitness \d|^No offers yet/, 0],
  [/^Your rival .* (stopped|retired|signed)|won't run in college|has retired/, 1],
  [/\bsore\b|niggle|injur|sprain|\bhurt\b|healed|to go\.$|has settled|got worse|, \d of 5|fine again|\bis back\b/i, MUST],
  [/^You did it/, MUST],
  [/letter|offer|committed|\bsigned\b|will watch you|will be watching/i, MUST],
  [/qualif|advance|through to|at-large|national team|made the US team|standard|season is over/i, MUST],
  [/fed up|quit the team|asked|promise/i, MUST],
  [/\d(st|nd|rd|th) of \d+ (in|with|teams)|^Team: |placed \d/, 2.6],
  [/ on the team, (up|down|about)|after that Sunday run/, 2.4],
  [RIVAL, 2.5],
  [/\bPR\b|record|season best|\btitle\b|champion|led the team|^You peaked right|^Your best race of the season|^That wasn't your peak|^You w(ere|eren't) (ready|at your sharpest) for/i, 2],
];
/** @param {Line} l */
export function weight(l) {
  if (l.w !== undefined) return l.w;
  const by = ABOUT.find(([re]) => re.test(l.t));
  if (by) return by[1];
  return l.k === 'bad' ? MUST : 1; // bad news nobody has weighed is shown
}

/**
 * The lines to show, and the ones to put away. In the report's own order; what must be seen comes on top of the few.
 * @param {Line[]} lines @returns {{ top: Line[], rest: Line[] }}
 */
export function digest(lines) {
  const ws = lines.map(weight), met = lines.findIndex((l) => RIVAL.test(l.t));
  lines.forEach((l, i) => { if (i > met && ws[i] < MUST && RIVAL.test(l.t)) ws[i] = 1; }); // (one rival is enough)
  const must = ws.filter((w) => w >= MUST).length;
  const others = lines.map((_, i) => i).filter((i) => ws[i] > 0 && ws[i] < MUST).sort((a, b) => ws[b] - ws[a] || a - b);
  // (two of the others at least, however much must be seen: where you came is always there)
  const show = new Set(others.slice(0, Math.max(2, FEW - must)));
  /** @type {Line[]} */ const top = [];
  /** @type {Line[]} */ const rest = [];
  lines.forEach((l, i) => {
    if (ws[i] < MUST && !show.has(i)) { rest.push(l); return; }
    top.push(l.brief ? { t: l.brief, k: l.k } : l);
    if (l.brief && l.brief !== l.t) rest.push(l);
  });
  if (!top.length && rest.length) top.push(/** @type {Line} */ (rest.shift()));
  return rest.length === 1 && !lines.some((l) => l.brief) ? { top: [...lines], rest: [] } : { top, rest };
}

/** The flash panel of a week's page. @param {{ title: string, lines: Line[] }} f @param {string} [more] the button for the rest */
export function digestHtml(f, more = 'Everything from last week') {
  if (!f.lines.length) return '';
  const { top, rest } = digest(f.lines);
  return `<div class="panel wk-rep" id="flash"><h3>${esc(f.title)}</h3>${top.length ? `<div class="log">${top.map(lineHtml).join('')}</div>` : ''}
    ${rest.length ? `<details class="fold"><summary class="btn small">${more}</summary>${logHtml(rest)}</details>` : ''}</div>`;
}

/** Folds that stay as you left them while you play (the week's plan). @type {Map<string, boolean>} */
const open = new Map();
/** @param {string} key @param {string} label @param {string} body @param {boolean} [force] open whatever it was */
export const fold = (key, label, body, force = false) => `<details class="fold" data-fold="${key}"${force || open.get(key) ? ' open' : ''}><summary class="btn small">${label}</summary><div class="fold-in">${body}</div></details>`;
/**
 * A panel put away behind a row with its name and a line of what's in it. It stays as you left it while you play.
 * @param {string} key @param {string} label @param {string} peek @param {string} body @param {{ force?: boolean, warn?: boolean }} [o]
 */
export const foldRow = (key, label, peek, body, { force = false, warn = false } = {}) => `<details class="fold frow" data-fold="${key}"${force || open.get(key) ? ' open' : ''}${force && !open.get(key) ? ' data-held' : ''}><summary><b>${label}</b><span${warn ? ' class="warn"' : ''}>${peek}</span></summary><div class="fold-in">${body}</div></details>`;
/** Room for two columns, where a page keeps a few of its panels open. */
export const wide = () => window.innerWidth > 900;
/** After a page with folds is drawn. @param {ParentNode} root */
export function wireFolds(root) {
  for (const d of /** @type {NodeListOf<HTMLDetailsElement>} */ (root.querySelectorAll('details[data-fold]'))) {
    d.addEventListener('toggle', () => {
      if (d.open && 'held' in d.dataset) return; // held open for the tour, not opened by you: closed again after it
      open.set(d.dataset.fold ?? '', d.open);
    });
  }
}
/**
 * The week's bar at the foot of the page: its buttons, and what waits for you (on a phone, only that).
 * @param {string} title @param {string} note what waits, as buttons, or '' @param {string} idle what to say when nothing does @param {string} buttons
 */
export const weekBar = (title, note, idle, buttons) => footBar(esc(title), `<span class="wk-note${note ? ' ask' : ''}">${note || esc(idle)}</span>`, buttons);
/**
 * The class for the panels beside the week: laid out only once they come into sight, half the work of drawing the page.
 * (Not when the page is drawn again further down: what is above has to have its height for the page to stay where it is.)
 */
export const offSight = () => ((document.querySelector('#scr-page')?.scrollTop ?? 0) < 300 ? 'offs' : '');
