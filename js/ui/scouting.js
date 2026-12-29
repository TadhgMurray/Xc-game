// Trips to watch recruits run (game/scout.js): this week's meets to pick from, on the Recruiting page of a college and the Program page of a
// high school or a club, and what's known of each recruit under their name in the list.

import { esc } from '../util.js';
import { fullName } from '../sim/athlete.js';
import * as D from '../game/manager.js';
import * as SC from '../game/scout.js';
import { hasBudget, money } from '../game/upgrades.js';
import { panel, plural } from './pageKit.js';

/** @typedef {import('./pageKit.js').App} App @typedef {import('../game/manager.js').Dynasty} Dynasty @typedef {import('../game/manager.js').Member} Member */

const TITLE = { hs: 'Next year\'s freshmen', college: 'Scouting', pro: 'College seniors' };
const SAYS = { hs: 'Watch some kids run, and you\'ll know them when they turn out next summer.', college: 'The list has their times. Go and see what else there is to know.', pro: 'Go to a college meet, and you\'ll know those seniors when you can sign them.' };
/** Where you could go this week. @param {Dynasty} d */
export function scoutPanel(d) {
  if (d.phase !== 'season' || !SC.canScout(d)) return '';
  const s = SC.scoutOf(d), no = SC.noTrip(d), paid = s.left <= 0 && !no, B = SC.board(d);
  const names = (/** @type {SC.Meet} */ m) => (m.who.length ? `<small>From your list: ${m.who.map(esc).join(', ')}${m.more ? ` and ${m.more} more` : ''}</small>` : d.tier === 'college' ? '<small>Nobody from your list</small>' : '');
  const cards = no ? '' : `<div class="dopts">${B.map((m) => `<button class="plan" data-trip="${m.i}"><b>${esc(m.name)}</b><span>${esc(m.sub)}${paid ? `. ${money(SC.tripCost(d))}` : ''}</span>${names(m)}</button>`).join('')}</div>`;
  const last = s.last?.ids.flatMap((id) => { const p = (d.prospects ?? []).find((x) => x.id === id); return p ? [fullName(p)] : []; }) ?? [];
  const been = last.length ? `<p class="muted" style="margin:8px 0 0">Last trip: ${esc(last.join(', '))}.</p>` : d.tier !== 'college' && s.done.length ? `<p class="muted" style="margin:8px 0 0">You've been to: ${s.done.map((k) => esc(SC.KINDS[d.tier][k]?.label ?? '')).join(', ')}.</p>` : '';
  return panel(TITLE[d.tier], `${s.left > 0 ? `<span class="tag">${plural(s.left, 'trip')} left</span>` : ''}<p class="muted" style="margin:${s.left > 0 ? 8 : 0}px 0 0">${no ? esc(no) : SAYS[d.tier]}${paid ? ' You\'ve used this year\'s trips. Another one costs money.' : ''}</p>${cards}${been}`, ' data-scout').replace('class="panel"', 'class="panel scout"');
}
/** Under a recruit's name: everything you know. @param {Dynasty} d @param {Member} p */
export function notesHtml(d, p) {
  const N = SC.notes(d, p);
  if (!N.length) return '';
  const tag = p.hid ? 'Your find' : p.sct ? 'Seen' : N.some((n) => n.k === 'bad') ? 'Wanted' : 'Notes';
  return `<details class="known"><summary>${tag}</summary>${N.map((n) => `<p${n.k ? ` class="${n.k}"` : ''}>${esc(n.t)}</p>`).join('')}</details>`;
}
/** @param {App} app @param {Dynasty} d @param {HTMLElement} b @returns {boolean} */
export function onScout(app, d, b) {
  if (!b.dataset.trip) return false;
  const r = D.scoutTrip(d, Number(b.dataset.trip));
  if (r) app.toast(r.found ? `Nobody lists ${fullName(r.found)}. You do now.` : r.seen.length ? `You watched ${plural(r.seen.length, 'recruit')}.` : r.lines[0].t);
  return true;
}
/** Is there a budget page to put it on? @param {Dynasty} d */
export const onProgramPage = (d) => d.tier !== 'college' && hasBudget(d);
