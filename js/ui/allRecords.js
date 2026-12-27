// The Records page's other side: all players' marks (net/marks.js), and the choice to be on them.

import { esc } from '../util.js';
import { ENGINE } from '../sim/engine.js';
import { DIVISIONS } from '../data/courses.js';
import * as R from '../game/records.js';
import { boardKey, okSame, sameKey, trackKey, wxKey } from '../game/boards.js';
import { board, clearMarks, hasBoards, keepMine, mine, renameMarks } from '../net/marks.js';
import { nameIn } from './markOffer.js';
import { IN_WX } from '../sim/forecast.js';
import { noTag } from './playerNo.js';
import { tableHtml } from './pageKit.js';

/** @typedef {import('../game/boards.js').Row} Row */
/** @typedef {import('../game/boards.js').Board} Board */

const SHOW = 25;
/** @param {string} d 2026-12-26 */
const day = (d) => { const t = new Date(`${d}T00:00Z`); return Number.isNaN(+t) ? '' : t.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }); };
/** A row of the table. @param {Row} r @param {number} i its place @param {{ trk: boolean, same?: boolean, me: string }} o same: everyone had the same runner */
const line = (r, i, { trk, same, me }) => `<tr class="${r.id === me ? 'me' : ''}"><td class="pl">${i}</td><td class="r"><b>${R.fmtMark(r.t, trk)}</b></td><td>${esc(r.n)}${noTag(r.no)}${r.id === me ? ' <span class="tag">You</span>' : ''}</td>${same ? '' : `<td class="mk-run">${esc(r.rn)}${r.e !== ENGINE ? ' <span class="tag">Older version</span>' : ''}</td><td class="r">${r.r ?? '—'}</td><td class="opt muted when">${day(r.d)}</td>`}</tr>`;
/** A board as a table, your own row under it when it's further down. @param {Row[]} rows @param {{ trk: boolean, same?: boolean, me: string, at?: number | null, most?: number, from?: number }} o from: the first place in the table (the ones before it are shown already) */
export function boardTable(rows, o) {
  const most = o.most ?? SHOW, from = o.from ?? 1, own = o.at && o.at > most ? rows.find((r) => r.id === o.me) : null;
  return tableHtml(['#', ['Time', 'class="r"'], 'Player', ...(o.same ? [] : /** @type {[string, string][]} */ ([['Runner', ''], ['Rating', 'class="r"'], ['When', 'class="opt"']]))],
    rows.slice(from - 1, most).map((r, i) => line(r, i + from, o)).join('') + (own ? `<tr class="gap"><td colspan="6">⋯</td></tr>${line(own, o.at ?? 0, o)}` : ''), 'res marks');
}

/** @param {{ venue: { id: string, name: string }, div: string, D: number, trk: boolean, indoor: boolean, same?: boolean, wx?: import('../data/climate.js').WxKind | '' }} v wx: in this weather only */
export function keyOf(v) {
  const k = v.trk ? trackKey(v.indoor, v.div, v.D) : boardKey(v.venue.id, v.div, v.D);
  if (v.wx && !v.trk && !v.same) return wxKey(k, v.wx);
  return v.same ? sameKey(k) : k;
}
/** @param {Board} b @param {Parameters<typeof keyOf>[0]} v */
export function boardHtml(b, v) {
  const o = { trk: v.trk, same: v.same, me: mine().id, at: b.me }, top = b.rows[0], oval = v.indoor ? 'Indoors' : 'Outdoors', what = `${v.trk ? oval : v.venue.name}, ${DIVISIONS[/** @type {'hsB'} */ (v.div)].short} ${R.distText(v.D, v.trk).replace(/ /g, '\u00a0')}${v.wx ? `, ${IN_WX[v.wx]}` : ''}`;
  return `<div class="rec-card"><span class="label">${v.trk || v.wx ? 'All-time best' : 'Course record'}, ${esc(what)}</span>${top
    ? `<div class="rec-time num">${R.fmtMark(top.t, v.trk)}</div><div><b>${esc(top.n)}</b>${noTag(top.no)}${top.id === o.me ? ' <span class="tag">You</span>' : ''} <span class="muted">${esc([top.rn, top.r ? `rating ${top.r}` : ''].filter(Boolean).join(', '))}</span></div><div class="muted" style="font-size:14px">${day(top.d)}${top.e !== ENGINE ? ', older version' : ''}</div>`
    : '<p class="muted" style="margin:6px 0 0">No marks yet.</p>'}${v.same && okSame(keyOf(v)) ? '<div class="btn-row" style="margin-top:12px"><button class="btn go" data-run>Race it</button></div>' : ''}</div>
    ${b.rows.length > 1 ? `<div>${boardTable(b.rows, { ...o, from: 2 })}</div>` : ''}
    ${b.old.map((rows) => `<div><h3 style="font-size:26px;margin-bottom:8px">On the old route</h3>${boardTable(rows, { ...o, at: null, most: 10 })}</div>`).join('')}`;
}
/** your name on the boards, on or off, and all of it taken down */
export function choiceHtml() {
  const m = mine();
  return `<div class="mk-choice"><div><span class="label">Show my runs</span><div class="seg" data-k="share"><button data-v="on" class="${m.on ? 'on' : ''}">On</button><button data-v="off" class="${m.on ? '' : 'on'}">Off</button></div></div>
    <div><label class="label" for="mk-name">Name</label><input type="text" id="mk-name" maxlength="24" autocomplete="off" value="${esc(m.name)}"></div>
    ${m.id ? '<button class="btn ghost" data-down>Delete my marks</button>' : ''}</div>`;
}
/** @param {HTMLElement} b a button pressed @param {() => void} again the page drawn again @returns {boolean} it was one of these */
export function choiceClick(b, again) {
  if (b.closest('[data-k="share"]')) { keepMine({ on: b.dataset.v === 'on' }); again(); return true; }
  if (!b.hasAttribute('data-down')) return false;
  if (window.confirm('Delete all your marks for good?')) clearMarks().then(again, (e) => window.alert(e.message));
  return true;
}
/** @param {HTMLInputElement} t @param {() => void} again */
export function choiceChange(t, again) {
  if (t.id !== 'mk-name') return false;
  const n = nameIn(t);
  if (n) renameMarks(n).then(again, (e) => { t.setCustomValidity(e.message); t.reportValidity(); });
  return true;
}
export { board, hasBoards };
