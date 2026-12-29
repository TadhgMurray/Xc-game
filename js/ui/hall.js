// The hall of fame and the ones who used to run here (game/alumni.js), and the coaches of your rivals (game/rivalCoach.js).

import { esc } from '../util.js';
import * as AL from '../game/alumni.js';
import * as RC from '../game/rivalCoach.js';
import { panel } from './pageKit.js';

/** @typedef {import('../game/alumni.js').Team} Team @typedef {import('../game/manager.js').Dynasty} Dynasty */

/** @param {AL.Alum} x @param {string} [end] */
const row = (x, end = '') => `<li><span class="t"><b>${esc(AL.nameOf(x))}</b><small>${AL.yearsText(x)}. ${esc(x.why.join('. ') || 'Ran for the team')}${x.hired ? '. Came back to coach' : ''}</small></span>${end}</li>`;
/** This year's place, if it hasn't been given. @param {Team} d */
export function ballotHtml(d) {
  if (!AL.placeOpen(d)) return '';
  return `<p style="margin:0 0 6px">One place this year. The others can wait a year or two.</p><ul class="sched hof">${AL.ballot(d).map((x) => row(x, `<button class="btn small" data-hof="${esc(x.id)}">Put in</button>`)).join('')}</ul>`;
}
/** Who's in it, who could be, and who else ran here. @param {Team} d @param {boolean} [pickNow] the year is over: the place can be given */
export function hallBody(d, pickNow = false) {
  const H = AL.hall(d), O = AL.ours(d).filter((x) => !x.hof).sort((a, b) => b.to - a.to || b.n - a.n), wait = pickNow ? ballotHtml(d) : '';
  if (!H.length && !O.length) return '';
  const inIt = H.length ? `<ul class="sched hof">${H.map((x) => row(x, `<span class="tag">S${x.hof}</span>`)).join('')}</ul>` : `<p class="muted" style="margin:0">Nobody yet. ${pickNow ? '' : 'One can go in each year, when the season is over.'}</p>`;
  const rest = O.length ? `<details class="known"><summary>${O.length} more who ran here</summary><ul class="sched hof">${O.slice(0, 12).map((x) => row(x)).join('')}</ul></details>` : '';
  return `${wait}${inIt}${rest}`;
}
/** @param {Team} d */
export function hallPanel(d) { const t = hallBody(d); return t && panel('Hall of fame', t); }
/** @param {Team} d @param {HTMLElement} b @returns {string} what happened */
export const onHall = (d, b) => (b.dataset.hof ? AL.induct(d, b.dataset.hof) : '');

/** Who coaches a rival, how they race and recruit, and the record in recruiting. @param {Dynasty} d @param {string} id */
export function coachLine(d, id) {
  const c = RC.coaches(d).find((x) => x.id === id);
  if (!c) return '';
  const b = d.rc?.[id], w = d.tier === 'college' ? ` ${RC.WAYS[c.way].say}.` : '', got = b && (b.got || b.lost) ? ` Recruits you both wanted: ${b.got} yours, ${b.lost} theirs.` : '';
  return `<small>Coach ${esc(c.name)}. ${RC.RACES[c.race].say}.${w}${esc(got)}</small>${b?.bet ? '<small class="warn">A hat rides on the next one.</small>' : ''}`;
}
/** For the page with your race plan: who you'll meet that you know. @param {Dynasty} d @param {Record<string, unknown>} teams */
export function facingHtml(d, teams) { const L = RC.facing(d, teams); return L.length ? `<div class="facing">${L.map((l) => `<p>${esc(l.t)}</p>`).join('')}</div>` : ''; }
