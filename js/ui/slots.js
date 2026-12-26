// The save picker: what Career and Coach on the menu open once there's a save. A card for each saved career (or
// program) with a Continue button, a New button, and a way to delete one. The slots themselves are js/game/slots.js.

import { esc } from '../util.js';
import { MAX_SLOTS } from '../game/slots.js';
import { loadProfiles } from '../game/profiles.js';
import { onPage, ask, bandPage, or } from './pageKit.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('../game/slots.js').Slot} Slot */

/** said before a save with results is deleted */
export const KEPT = 'Every result stays under Past careers on the menu.';

/**
 * What a picker is for.
 * @typedef {object} PickerOpts
 * @property {import('../game/slots.js').Slots} slots
 * @property {string} title the page's heading
 * @property {string} noun what one save is ('career', 'program')
 * @property {string} newLabel the new-save button
 * @property {string} screen the page's key
 * @property {() => void} open play the save now in the mode's key
 * @property {(save: any) => (() => unknown) | null} past what keeps a save's results once it's deleted (game/pastCareers.js), or null if it has none
 * @property {(back?: () => void) => void} create the new-save form, with a way back here (none: back to the menu)
 */

/** when a save was last played, in words @param {number} at @param {number} [now] */
export function playedWhen(at, now = Date.now()) {
  if (!at) return '';
  const mins = Math.floor((now - at) / 60e3), d = new Date(at), today = new Date(now);
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5);
  if (mins < 2) return 'Played just now';
  if (mins < 60) return `Played ${mins} minutes ago`;
  if (days < 1) return 'Played today';
  if (days === 1) return 'Played yesterday';
  if (days < 7) return `Played ${days} days ago`;
  return `Played ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: today.getFullYear() === d.getFullYear() ? undefined : 'numeric' })}`;
}

/** the names of the players who own saves, when there's more than one player on this device */
function owners() {
  try {
    const st = loadProfiles();
    return st.list.length > 1 ? new Map(st.list.map((p) => [p.id, p.name])) : null;
  } catch { return null; }
}

/** @param {Slot} s @param {boolean} last @param {Map<string, string> | null} who */
const card = (s, last, who) => {
  const owner = s.prof ? who?.get(s.prof) : null;
  const when = [playedWhen(s.at), owner ? esc(owner) + '\'s' : ''].filter(Boolean).join(' · ');
  return `<article class="pcard slot-card${last ? ' last' : ''}" data-slot="${esc(s.id)}">
    <span class="cl" style="background:${esc(or(s.color, 'var(--quiet)'))}"></span>
    <div class="slot-body">
      <div class="pc-h"><h4>${esc(s.name)}</h4>${last ? '<span class="tag green">Last played</span>' : ''}</div>
      <p class="slot-line">${esc(s.line)}</p>${s.more ? `<p class="slot-more">${esc(s.more)}</p>` : ''}
      ${when ? `<p class="slot-when muted">${when}</p>` : ''}
      <div class="btn-row slot-act"><button class="btn go" data-cont="${esc(s.id)}">Continue</button><button class="btn small ghost" data-del="${esc(s.id)}">Delete</button></div>
    </div></article>`;
};

/** @param {PickerOpts} o @param {string} id */
function resultsOf(o, id) {
  try { const s = o.slots.peek(id); return s ? o.past(s) : null; } catch (e) { console.warn('results of a deleted save', e); return null; } // (a damaged one)
}
/**
 * The picker. With no saves there's nothing to pick: straight to the new-save form.
 * @param {App} app @param {PickerOpts} o
 */
export function slotPicker(app, o) {
  const list = o.slots.list();
  const again = () => slotPicker(app, o);
  /** after a delete: the picker again, or the menu once none is left */
  const gone = () => (o.slots.list().length ? again() : app.home());
  if (!list.length) { o.create(); return; }
  const full = list.length >= MAX_SLOTS, who = owners();
  bandPage(app, {
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: esc(o.title),
    screen: o.screen,
    body: `<div class="slot-new">
        <button class="btn dark" data-new ${full ? 'disabled' : ''}>+ ${esc(o.newLabel)}</button>
        <p class="muted">${full ? `All ${MAX_SLOTS} save slots are in use. Delete one to start another.` : `${list.length} of ${MAX_SLOTS} save slots used.`}</p>
      </div>
      <div class="slot-grid">${list.map((s, i) => card(s, i === 0, who)).join('')}</div>`,
  });
  onPage({ click: (b) => {
    const d = b.dataset;
    if (d.nav === 'home') return app.home();
    if (b.hasAttribute('data-new')) return o.create(again);
    if (d.del) {
      const s = list.find((x) => x.id === d.del);
      if (!s) return;
      const keep = resultsOf(o, s.id);
      return ask(app, `<h3>Delete this ${esc(o.noun)}?</h3><p><b>${esc(s.name)}</b>${s.more ? `, ${esc(s.more)}` : ''}. This deletes the save for good.${keep ? ` ${KEPT}` : ''} Your other saves stay as they are.</p>`,
        ['Delete', 'Keep it'], () => { o.slots.remove(s.id); keep?.(); app.toast(`Deleted ${s.name}.`); gone(); });
    }
    if (d.cont) {
      if (!o.slots.activate(d.cont)) { app.toast('Couldn\'t open that save. If the game is open in another tab, close it and try again.', 6000); return again(); }
      try { o.open(); } catch (e) {
        console.error(e);
        const id = d.cont;
        ask(app, `<h3>This ${esc(o.noun)} won't open</h3><p>Something in the save is damaged. Delete it, or leave it for now.</p>`,
          ['Delete it', 'Not now'], () => { const keep = resultsOf(o, id); o.slots.remove(id); keep?.(); gone(); }, again);
      }
    }
  } });
}
