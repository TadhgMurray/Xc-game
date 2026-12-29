// A college visit, page by page (js/game/visit.js): what comes up, your answer, and at the end what you found out.

import { esc, stop as dot } from '../util.js';
import * as K from '../game/career.js';
import * as V from '../game/visit.js';
import { ensureRecruit } from '../game/recruiting.js';
import { conferenceOf, distanceFromHome, programById, scholLabel } from '../game/programs.js';
import { ask, bandPage, logHtml, onPage, panel, plural } from './pageKit.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {import('../game/programs.js').Program} Program */

const prog = (/** @type {string} */ id) => /** @type {Program} */ (programById(id));

/** @param {App} app @param {string} pid @param {string} title @param {string} lead @param {string} body */
function page(app, pid, title, lead, body) {
  const p = prog(pid);
  bandPage(app, { crumbs: `<span class="tag">Official visit</span><span style="opacity:.85">${esc(p.name)}</span>`, title, head: lead ? `<p class="lead">${lead}</p>` : '',
    screen: 'career-visit', style: 'display:grid;gap:18px;max-width:860px', bandStyle: `box-shadow:inset 0 -6px 0 ${p.colors[0]}`, body });
}
/** What came of the answers so far @param {V.Trip} t @param {boolean} last only the last one */
function soFar(t, last) {
  const l = last ? t.said.slice(-1) : t.said;
  return l.length ? `<div class="log">${l.map((x) => `<p class="${x.k ?? ''}"><b>${esc(x.q)}</b><br>${esc(x.t)}</p>`).join('')}</div>` : '';
}

/** Off to a school: asked first, then the weekend. @param {App} app @param {Career} c @param {string} pid @param {(pid?: string) => void} back */
export function visitSchool(app, c, pid, back) {
  if (V.trip(c)) return weekend(app, c, back);
  const why = V.busy(c), p = prog(pid), r = ensureRecruit(c), free = V.freeWeekends(c);
  if (why) return app.toast(why);
  ask(app, `<h3>Visit ${esc(p.name)} this weekend?</h3><p>${esc(conferenceOf(p).name)}. ${esc(distanceFromHome(c.region, p).label)}. ${r.offers[pid] ? `${esc(scholLabel(r.offers[pid].schol))} offered.` : 'No offer yet.'}</p><p class="muted">The trip costs some of your legs. ${plural(r.visitsLeft, 'visit')} left${free ? `, ${plural(free, 'free weekend')} before the season ends` : ''}.</p>`, ['Go', 'Not yet'], () => {
    if (!V.setOff(c, pid)) return back(pid);
    K.saveCareer(c); weekend(app, c, back);
  });
}

/** Wherever you are in the visit. @param {App} app @param {Career} c @param {(pid?: string) => void} back */
export function weekend(app, c, back) {
  const t = V.trip(c), s = V.stop(c);
  if (!t || !s) return back();
  if (s.kind === 'end') return home(app, c, back);
  page(app, t.pid, s.day, esc(s.q), `${soFar(t, true)}<div class="plan-grid visit-a">${s.a.map((a, i) => `<button class="plan" data-a="${i}"${a.off ? ' disabled' : ''}><b>${esc(a.t)}</b>${a.sub ? `<span>${esc(a.sub)}</span>` : ''}</button>`).join('')}</div>`);
  onPage({ click: (b) => {
    if (b.dataset.a == null || V.answer(c, Number(b.dataset.a)) == null) return;
    K.saveCareer(c); weekend(app, c, back); window.scrollTo?.(0, 0);
  } });
}

/** Home again. @param {App} app @param {Career} c @param {(pid?: string) => void} back */
function home(app, c, back) {
  const t = /** @type {V.Trip} */ (V.trip(c)), facts = t.know.map((k) => V.fact(c, prog(t.pid), k)), done = V.goHome(c);
  if (!done) return back();
  K.saveCareer(c);
  const p = prog(done.pid), v = done.rep, tone = v.offered || v.upgraded ? 'good' : v.cut ? 'bad' : '';
  page(app, p.id, 'Home again', esc(dot(p.name)), `${panel('How it went', logHtml([...(v.lines ?? []).map((x) => ({ t: x, k: tone })), ...(ensureRecruit(c).committed === p.id ? [{ t: `You committed to ${dot(p.name)}`, k: 'good' }] : [])]))}
    ${panel('What you found out', facts.length ? logHtml(facts.map((x) => ({ t: x }))) : '<p class="muted">Not much.</p>')}<details class="roster-peek"><summary>The weekend</summary>${soFar(t, false)}</details><div class="btn-row"><button class="btn go" data-x="ok">Back to recruiting</button></div>`);
  onPage({ click: (b) => { if (b.dataset.x === 'ok') back(p.id); } });
}
