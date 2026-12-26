// Past runners: the page a finished career leaves behind, the list of them on the menu, and the last season's panel
// while it's being run. What's kept is in game/pastRunners.js.
import { esc, fmtTime, ordinal } from '../util.js';
import { eventName, xcDist } from '../data/courses.js';
import { trophyCls } from './careerPanels.js';
import { ask, bandPage, onPage, panel, plural, tableHtml } from './pageKit.js';
import * as P from '../game/pastRunners.js';

/** @typedef {import('./screenTypes.js').App} App @typedef {import('./screenTypes.js').Career} Career @typedef {P.Past} Past */
const STYLE = 'display:grid;gap:24px';

/** On the hub, in the last season. @param {Career} c */
export function lastPanel(c) {
  if (!P.isLast(c) || c.phase) return '';
  const left = c.sched.slice(c.wi).filter((e) => e.type === 'meet').length;
  return panel('Your last season', `<p>${left ? `${plural(left, c.part === 'track' ? 'track meet' : 'meet')} left on the calendar. ` : ''}${P.canUnsay(c) ? 'You said it out loud, and people know.' : 'You turn 36 after it, and that\'s the end.'} When it's over, your page stays under Past runners on the menu.</p>
    ${P.canUnsay(c) ? '<div class="btn-row"><button class="btn small" data-act="unsay">I\'ve changed my mind</button></div>' : ''}`);
}

/** @param {P.Moment} m */
const momentHtml = (m) => `<p><b>${esc(m.when)}, ${esc(m.meet)}.</b> ${esc(m.t)}</p>`;
/** What a career comes to, from what's kept of it. @param {Past} p */
function pastPanels(p) {
  const met = p.met.map(([nm, tm, w, l]) => `<tr><td><b>${esc(nm)}</b>${tm ? `<br><small class="muted">${esc(tm)}</small>` : ''}</td><td class="r num"><b>${w}–${l}</b></td></tr>`).join('');
  return `${p.end ? panel(p.said ? 'The last race' : 'Their last race', momentHtml(p.end) + (p.said && p.came ? `<p>${esc(p.came)}</p>` : '')) : ''}
    ${p.moments.length ? panel('Races to remember', p.moments.map(momentHtml).join('')) : ''}
    <div class="chips">${p.trophies.map(([l, place, s]) => `<span class="trophy ${trophyCls(place)}"><i></i>${esc(l)}, S${s}</span>`).join('') || '<span class="muted">No championship podiums.</span>'}</div>
    ${p.honors.length ? panel('Honors', `<ul class="sched">${p.honors.map(([t, s]) => `<li><span class="wk">S${s}</span><span class="t">${esc(t)}</span></li>`).join('')}</ul>`) : ''}
    ${p.prs.length ? panel('Track records', tableHtml(['Event', ['PR', 'class="r"'], 'Set at'], p.prs.map(([ev, t, m, s]) => `<tr><td>${esc(eventName(ev))}</td><td class="r"><b>${fmtTime(t, 2)}</b></td><td><small>${esc(m)}, S${s}</small></td></tr>`).join(''), 'res')) : ''}
    ${met ? panel('Head to head', tableHtml(['Runner', ['W–L', 'class="r"']], met, 'res')) : ''}
    ${p.res.length ? `<details class="fold" id="past-all"><summary class="btn small">Every result (${p.res.length})</summary><div class="fold-in"></div></details>` : ''}`;
}
/** Every result, made when it's opened: a couple of hundred rows. @param {Past} p */
function allResults(p) {
  const rows = p.res.map(([s, lv, m, ev, D, place, of, t]) => {
    const race = ev ? `${esc(eventName(ev))} (track)` : (D && `${xcDist(D)} XC`) || '';
    return `<tr><td>${s}</td><td>${P.LEVELS[lv] ?? ''}</td><td>${esc(p.meets[m] ?? '')}</td><td>${race}</td><td class="r">${place ? `${ordinal(place)} / ${of}` : 'DNS'}</td><td class="r">${t ? fmtTime(t, ev ? 2 : 1) : '—'}</td></tr>`;
  }).join('');
  return tableHtml(['Season', 'Level', 'Meet', 'Race', ['Place', 'class="r"'], ['Time', 'class="r"']], rows, 'res');
}
/** After a page with a runner on it is up. @param {Past} p */
export function wirePast(p) {
  const d = /** @type {HTMLDetailsElement | null} */ (document.querySelector('#past-all')), box = d?.querySelector('.fold-in');
  if (d && box) d.addEventListener('toggle', () => { if (d.open && !box.childElementCount) box.innerHTML = allResults(p); });
}
/** The career's last page. @param {Past} p @param {boolean} kept */
export const endPanels = (p, kept) => pastPanels(p) + panel(kept ? 'Kept' : 'Not kept', kept
  ? '<p>This page stays under <b>Past runners</b> on the menu, with every result. The save\'s place is free again.</p>'
  : '<p>This browser had no room left for this page, so this is the last time you see it. Delete a save you don\'t need to make room for the next one.</p>');

/** @param {number} at */
const day = (at) => { try { return new Date(at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return ''; } };
/** The list, from the menu. @param {App} app */
export function pastPage(app) {
  const l = P.pastRunners();
  if (!l.length) { app.home(); return; }
  bandPage(app, {
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: 'Past runners', screen: 'past', head: `<p class="lead">${plural(l.length, 'career')} run to the end.</p>`,
    body: `<div class="slot-grid">${l.map((p) => `<article class="pcard slot-card"><span class="cl" style="background:${esc(p.color || 'var(--quiet)')}"></span><div class="slot-body"><div class="pc-h"><h4>${esc(`${p.first} ${p.last}`)}</h4></div>
      <p class="slot-line">${esc(p.path.join(', '))}</p><p class="slot-more">${esc(P.pastLine(p))}</p><p class="slot-when muted">Finished ${esc(day(p.at))}</p>
      <div class="btn-row slot-act"><button class="btn go" data-past="${esc(p.id)}">Open</button></div></div></article>`).join('')}</div>`,
  });
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') { app.home(); return; }
    if (b.dataset.past) onePage(app, b.dataset.past);
  } });
}
/** @param {App} app @param {string} id */
function onePage(app, id) {
  const p = P.pastRunner(id), name = p ? `${p.first} ${p.last}` : '';
  if (!p) { pastPage(app); return; }
  bandPage(app, {
    crumbs: '<button class="btn ghost small" data-x="back">← Past runners</button>', title: esc(name), screen: 'past-one', style: STYLE,
    head: `<p class="lead">${esc(p.path.join(', '))}. ${esc(P.pastLine(p))}</p>`,
    body: `${pastPanels(p)}<div class="btn-row"><button class="btn go" data-x="back">Back</button><button class="btn small ghost" data-x="drop">Delete this page</button></div>`,
  });
  wirePast(p);
  onPage({ sel: '[data-x]', click: (b) => {
    if (b.dataset.x === 'back') pastPage(app);
    if (b.dataset.x === 'drop') ask(app, `<h3>Delete this page?</h3><p>${esc(name)}'s career goes for good. Nothing else changes.</p>`, ['Delete it', 'Keep it'], () => { P.dropRunner(id); pastPage(app); });
  } });
}
