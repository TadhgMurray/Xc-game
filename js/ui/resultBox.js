// What the results pages share, whatever was run, jumped or thrown: the board with your place and time, the paper with the news
// of it, the box of rows that open, the bar at the foot, and the picture each stands under (css/raceday.css).

import { esc } from '../util.js';
import { HJ, SP, kindOf } from '../data/events.js';
import { hourOf } from '../data/hours.js';
import { footBar } from './pageKit.js';
import { $, $opt } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Line} Line */
/** @typedef {import('./pageKit.js').Look} Look */
/** a figure on the board: its name and what it is; none, and it isn't there @typedef {[string, string | number | null | undefined] | null | false | undefined} Fig */

/** the way on from the results; after a quick race of your own, Run it again and New field first @param {string} id @param {string} label @param {{ fresh?: () => void } | null} [again] */
export const goHtml = (id, label, again) => (again ? '<button class="btn go" data-again="same">Run it again</button>' : '')
  + (again?.fresh ? '<button class="btn" data-again="fresh">New field</button>' : '') + `<button class="btn${again ? '' : ' go'}" id="${id}">${esc(label)}</button>`;

/** @param {Fig[]} xs */
export const figsHtml = (xs) => {
  const on = xs.filter((x) => x && x[1] != null && x[1] !== '');
  return on.length ? `<dl class="figs">${on.map((x) => (x ? `<div><dt>${esc(x[0])}</dt><dd>${esc(String(x[1]))}</dd></div>` : '')).join('')}</dl>` : '';
};
/**
 * The board. Share goes in at the end of its first line (results.js shareButton).
 * @param {string | number} place @param {string} sup @param {string} big its time, markup @param {string} under the line under it, markup
 * @param {{ figs?: Fig[], pr?: boolean, more?: string }} [o] more: markup under the figures
 */
export const heroHtml = (place, sup, big, under, { figs = [], pr = false, more = '' } = {}) => `<div class="res-hero"><div class="rh-top"><div class="place">${place}<sup>${sup}</sup></div><div class="rh-t"><div class="time">${big}${pr ? ' <span class="pr">PR</span>' : ''}</div>${under ? `<p class="res-own">${under}</p>` : ''}</div></div>${figsHtml(figs)}${more}</div>`;

/** the bar at the foot @param {string} note what a computer has room to say beside the buttons @param {string} buttons */
export const resBar = (note, buttons) => footBar('', note ? `<span class="wide-only">${esc(note)}</span>` : '', buttons).replace('foot-bar', 'foot-bar res-bar');

/** how many lines the news has, over the ones with a button */
export const NEWS = 3;
/**
 * The few lines worth reading at once, in the order they came, and all that isn't there word for word: behind the race report.
 * @param {Line[]} lines w: how much each matters @returns {{ top: string[], more: string[], rest: string[] }} more: the others in few words, for a page with no report
 */
export function pickNews(lines) {
  const said = (/** @type {Line} */ x) => x.s ?? x.t;
  const w = (/** @type {Line} */ x) => x.w ?? (x.k === 'good' ? 2.5 : 1);
  const can = lines.filter((x) => said(x)), best = new Set([...can].sort((a, b) => w(b) - w(a)).slice(0, NEWS));
  return { top: can.filter((x) => best.has(x)).map(said), more: can.filter((x) => !best.has(x)).map(said), rest: lines.filter((x) => !best.has(x) || said(x) !== x.t).map((x) => x.t) };
}
/** a number and its unit on one line @param {string} t */
const whole = (t) => esc(t).replace(/(\d) (m|km|mi|s)\b/g, '$1&nbsp;$2');
/** @param {string[]} lines @param {string} [first] lines with a button, markup */
export const newsHtml = (lines, first = '') => (first || lines.length ? `<div class="news">${first}${lines.map((t) => `<p>${whole(t)}</p>`).join('')}</div>` : '');
/** a line with a button at its end @param {string} text @param {string} id @param {string} label */
export const newsRow = (text, id, label) => `<div class="rp-offer"><p>${whole(text)}</p><button class="btn small" id="${id}">${label}</button></div>`;
/** the whole race again */ export const wholeRow = () => newsRow('The whole race, from the gun to the line.', 'res-whole', 'Watch it');
/** the two replays' buttons (replay.js) @param {import('../game/replay.js').Tape} tape @param {ReturnType<typeof import('../game/replay.js').decided>} move @param {string | null} team */
export function replayClicks(tape, move, team) {
  const open = (/** @type {typeof move} */ W) => { void import('./replay.js').then((m) => { $opt('#res-awards')?.classList.remove('go'); if (!$opt('.replay')) m.openReplay($('#scr-page'), tape, W, team); }); };
  if (move) $('#res-replay').onclick = () => open(move);
  $('#res-whole').onclick = () => open(null);
}
/** a heading on the page's own ground @param {string} title @param {string} body */
export const secHead = (title, body) => `<section class="rs"><h3>${title}</h3>${body}</section>`;

/** @param {unknown} ev @returns {string} the picture of an event */
export function eventScene(ev) {
  const k = kindOf(/** @type {number} */ (ev)), n = Number(ev);
  if (k === 'hurdles') return 'hurdles';
  if (k === 'height') return n === HJ ? 'highjump' : 'vault';
  if (k === 'jump') return 'longjump';
  if (k === 'throw') return n === SP ? 'shot' : 'throw';
  return 'track';
}
/** room under the sign for who is in the picture (raceday.css) @param {string} scene */
export const sceneRoom = (scene) => (scene === 'track' || scene.startsWith('xc') ? '' : '--pb:170px;--pbw:200px');
/** ground a runner would call a trail */
const TRAIL = /^(dirt|woods|gravel)$/;
/** How a race's results are dressed. @param {Race} race @returns {Look} */
export function raceLook(race) {
  if (race.course.track) return { k: 'track', scene: eventScene(race.ev) };
  const h = hourOf(race), terr = race.track?.terr ?? [], sky = race.weather?.fc?.type;
  if (h === 'evening' || h === 'night') return { k: 'trail', scene: 'xc-2' };
  if (sky === 'mist' || race.weather?.fc?.sky === 'fog') return { k: 'trail', scene: 'xc-3' };
  let n = 0; for (const t of terr) if (TRAIL.test(String(t))) n++;
  return { k: 'trail', scene: n > terr.length / 2 ? 'xc-4' : 'xc-1' };
}
