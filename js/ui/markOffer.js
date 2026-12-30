// Under a race's results: where your run comes among all players. The first time, whether to put it up, and as whom.

import { esc, ordinal } from '../util.js';
import { hit } from './pageKit.js';
import { board, keepMine, mine, placeOf, sendMark } from '../net/marks.js';
import { keyOfRace, dayKey, wxKey } from '../game/boards.js';
import { IN_WX, wxOf } from '../sim/forecast.js';
import { okName, shownName } from '../game/okName.js';

/** A run of your own to the line. @typedef {{ race: import('./screenTypes.js').Race, o: import('../game/runLog.js').RaceNote, l: import('../game/runLog.js').RunLog, day?: number, same?: string }} Ran */

/** the name asked for, checked: '' and it says so in the box @param {HTMLInputElement} box */
export function nameIn(box) {
  const n = shownName(box.value), ok = !!n && okName(n);
  box.setCustomValidity(ok ? '' : (n && 'Pick another name.') || 'Enter a name.');
  if (!ok) box.reportValidity();
  return ok ? n : '';
}
/** @param {HTMLElement} el an empty box on the results @param {Ran} ran */
export async function offerMark(el, { race, o, l, day, same }) {
  if (race.course.own && !(await import('../net/courses.js')).sharedId(race.course.id)) return; // (one that isn't up for everyone has no board)
  const key = same ?? (day == null ? keyOfRace(race) : dayKey(day)), m = mine();
  if (m.on === false) return;
  const wx = same || day != null || race.course.track || race.course.own ? null : wxOf(race), wk = wx ? wxKey(key, wx) : '';
  const [b, wb] = await Promise.all([board(key), wk ? board(wk) : null]);
  /** where it comes, among all and among those in its weather @param {number} all @param {number} in_ */
  const said = (all, in_) => [all ? `${ordinal(all)} of all players${same ? ', same runner' : ''}` : '', in_ && wx ? `${ordinal(in_)} ${all ? '' : 'of all players '}${IN_WX[wx]}` : ''].filter(Boolean).join(', ');
  const pl = b ? placeOf(b, key, l.t) : 0, wpl = b && wb ? placeOf(wb, wk, l.t) : 0;
  if (!(pl || wpl) || !el.isConnected) return;
  const where = said(pl, wpl);
  const line = (/** @type {string} */ t) => { el.innerHTML = `<p class="good">${esc(t)}</p>`; el.hidden = false; };
  /** @type {import('../game/markCheck.js').Sent} */ let sent = { o, l };
  if (same) sent = { same, l }; else if (day != null) sent = { day, l };
  const send = async () => {
    line(`${where}. Checking the run…`);
    const how = await sendMark(key, sent).catch((e) => e);
    if (typeof how !== 'string') { line(how instanceof Error ? how.message : 'It couldn\'t be sent.'); return; }
    const [now, wnow] = how === 'ok' ? await Promise.all([pl ? board(key) : null, wpl ? board(wk) : null]) : [];
    if (how === 'ok') line(`${said(pl && (now?.me ?? pl), wpl && (wnow?.me ?? wpl))}.`);
    else line(how === 'wait' ? `${where}, once the run is checked.` : "Couldn't check the run, so it isn't listed.");
  };
  if (m.on) { await send(); return; }
  el.innerHTML = `<p class="good">${where}</p><form class="mark-ask"><label class="label" for="mk-name">Put it up as</label><input type="text" id="mk-name" maxlength="24" autocomplete="off" value="${esc(m.name)}"><button class="btn go">Put it up</button><button class="btn ghost" type="button" data-no>No, thanks</button></form>`;
  el.hidden = false;
  const form = /** @type {HTMLFormElement} */ (el.querySelector('form')), box = /** @type {HTMLInputElement} */ (el.querySelector('input'));
  box.oninput = () => box.setCustomValidity('');
  form.onsubmit = (e) => { e.preventDefault(); const name = nameIn(box); if (name) { keepMine({ on: true, name }); void send(); } };
  el.onclick = (e) => { e.stopPropagation(); if (hit(e, '[data-no]')) { keepMine({ on: false }); el.replaceChildren(); el.hidden = true; } };
}
