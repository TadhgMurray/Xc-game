// The end of a running career: the offer to coach your old high school (game/oldSchool.js), on the career's last page.

import { esc } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { ask, panel, plural } from './pageKit.js';
import { MAX_SLOTS } from '../game/slots.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('../game/career.js').Career} Career */
/** @typedef {typeof import('../game/oldSchool.js')} Game */
/** @typedef {typeof import('./manager.js')} Coach */

/** The offer, put at the top of the page once its code is here. @param {App} app @param {Career} c @param {HTMLElement} box where it goes */
export async function offerOldSchool(app, c, box) {
  const [G, D] = await Promise.all([import('../game/oldSchool.js'), import('../game/manager.js')]), o = G.oldSchool(c);
  if (!o || !box.isConnected) return;
  const name = esc(o.team[0]), saves = D.dynastySlots.list().length, marks = o.yours ? Object.keys(G.yourMarks(c)).length : 0;
  const lines = [marks ? `Your ${plural(marks, 'best mark')} from high school ${marks === 1 ? 'is' : 'are'} on the board as the school ${marks === 1 ? 'record' : 'records'}.` : '',
    o.mate ? `A freshman on the team is from the same family as your old teammate ${esc(shortName(o.mate))}.` : ''].filter(Boolean);
  box.innerHTML = `<div class="grid2 old-school"><div class="panel"><span class="label">${o.yours ? 'Your old school called' : 'A school near home called'}</span>
      <h3><i class="swatch" style="background:${esc(o.team[2])}"></i>${name} needs a coach</h3><p>Their coach of ${o.years} years is stepping down, and they asked for you by name.</p>
      ${lines.length ? `<ul>${lines.map((l) => `<li>${l}</li>`).join('')}</ul>` : ''}
      <div class="btn-row"><button class="btn go" data-x="coach">Coach ${name}</button><button class="btn" data-x="nocoach">Not now</button></div></div>
    ${panel('What you bring', `<p>They know your name: runners buy in a little sooner in your first season.</p><p>Your running career stays under Past runners on the menu.</p>${saves ? `<p class="muted">${saves === 1 ? 'Your coaching save stays as it is. This is a new one beside it.' : `Your ${saves} coaching saves stay as they are. This is a new one beside them.`}</p>` : ''}`)}</div>`;
  const take = async () => {
    const got = G.coachOldSchool(c, o);
    if (!got) { app.toast('Couldn\'t save the new team. If the game is open in another tab, close it and try again.', 6000); return; }
    const M = await import('./manager.js');
    M.tookOver(app, got.d, { title: `You coach ${o.team[0]} now`, lines: [{ t: 'The team has heard of you, and it shows at the first practice.', k: 'good' },
      ...(got.kin && o.mate ? [{ t: `${got.kin}, a freshman, is from the same family as your old teammate ${shortName(o.mate)}.` }] : [])] });
  };
  box.onclick = (e) => {
    const x = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-x]'))?.dataset.x;
    if (x === 'nocoach') box.replaceChildren();
    if (x === 'coach') { if (D.dynastySlots.room()) take(); else makeRoom(app, D.dynastySlots, take); }
  };
}

/** Every coaching save's place is taken: which one to let go, asked twice and never picked for you.
 * @param {App} app @param {import('../game/slots.js').Slots} slots @param {() => void} then */
function makeRoom(app, slots, then) {
  const list = slots.list();
  const m = app.modal(`<h3>All ${MAX_SLOTS} coaching saves are in use</h3><p>Delete one to make room for this team, or keep them all and pass on the job.</p>
    <div class="old-saves">${list.map((s) => `<button class="btn" data-let="${esc(s.id)}"><b>${esc(s.name)}</b><small>${esc([s.line, s.more].filter(Boolean).join(', '))}</small></button>`).join('')}</div>
    <div class="btn-row"><button class="btn go" data-keep>Keep them all</button></div>`);
  m.onclick = (e) => {
    const t = /** @type {HTMLElement} */ (e.target), id = /** @type {HTMLElement | null} */ (t.closest('[data-let]'))?.dataset.let, s = list.find((x) => x.id === id);
    if (!s && !t.closest('[data-keep]') && t !== m) return;
    app.closeModal();
    if (s) ask(app, `<h3>Delete this coaching save?</h3><p><b>${esc(s.name)}</b>${s.more ? `, ${esc(s.more)}` : ''}. This deletes the save for good. Your other saves stay as they are.</p>`,
      ['Delete it', 'Keep it'], () => { slots.remove(s.id); then(); });
  };
}
