// The page a finished runner leaves behind, and the last season's panel while it's being run. What's kept is in
// game/pastRunners.js; the list on the menu is pastCareers.js.
import { esc, fmtTime, ordinal } from '../util.js';
import { eventName, xcDist } from '../data/courses.js';
import { markText } from '../data/marks.js';
import { trophyCls } from './careerPanels.js';
import { panel, plural, tableHtml } from './pageKit.js';
import * as P from '../game/pastRunners.js';

/** @typedef {import('./screenTypes.js').Career} Career @typedef {P.Past} Past */

/** On the hub, in the last season. @param {Career} c */
export function lastPanel(c) {
  if (!P.isLast(c) || c.phase) return '';
  const left = c.sched.slice(c.wi).filter((e) => e.type === 'meet').length;
  const track = c.track?.season === 'indoor' ? 'indoor meet' : 'track meet', kind = c.part === 'track' ? track : 'cross country meet'; // (this part of the season's: there's more to come)
  const why = P.canUnsay(c) ? '' : 'You turn 36 after it and have to stop.';
  return panel('Your last season', `${left || why ? `<p>${left ? `${plural(left, kind)} left. ` : ''}${why}</p>` : ''}
    ${P.canUnsay(c) ? '<div class="btn-row"><button class="btn small" data-act="unsay">I\'ve changed my mind</button></div>' : ''}`);
}

/** @param {P.Moment} m */
const momentHtml = (m) => `<p><b>${esc(m.when)}, ${esc(m.meet)}.</b> ${esc(m.t)}</p>`;
/** What a career comes to, from what's kept of it. @param {Past} p */
export function pastPanels(p) {
  const met = p.met.map(([nm, tm, w, l]) => `<tr><td><b>${esc(nm)}</b>${tm ? `<br><small class="muted">${esc(tm)}</small>` : ''}</td><td class="r num"><b>${w}–${l}</b></td></tr>`).join('');
  return `${p.end ? panel(`${p.said ? 'The' : 'Their'} last ${p.tf ? 'meet' : 'race'}`, momentHtml(p.end) + (p.said && p.came ? `<p>${esc(p.came)}</p>` : '')) : ''}
    ${p.moments.length ? panel(p.tf ? 'To remember' : 'Races to remember', p.moments.map(momentHtml).join('')) : ''}
    <div class="chips">${p.trophies.map(([l, place, s]) => `<span class="trophy ${trophyCls(place)}"><i></i>${esc(l)}, S${s}</span>`).join('') || '<span class="muted">No championship podiums.</span>'}</div>
    ${p.honors.length ? panel('Honors', `<ul class="sched">${p.honors.map(([t, s]) => `<li><span class="wk">S${s}</span><span class="t">${esc(t)}</span></li>`).join('')}</ul>`) : ''}
    ${p.prs.length ? panel('Track records', tableHtml(['Event', ['PR', 'class="r"'], 'Set at'], p.prs.map(([ev, t, m, s]) => `<tr><td>${esc(eventName(ev))}</td><td class="r"><b>${esc(markText(ev, t))}</b></td><td><small>${esc(m)}, S${s}</small></td></tr>`).join(''), 'res')) : ''}
    ${met ? panel('Head to head', tableHtml(['Runner', ['W–L', 'class="r"']], met, 'res')) : ''}
    ${p.res.length ? `<details class="fold" id="past-all"><summary class="btn small">Every result (${p.res.length})</summary><div class="fold-in"></div></details>` : ''}`;
}
/** Every result, made when it's opened: a couple of hundred rows. @param {Past} p */
function allResults(p) {
  const rows = p.res.map(([s, lv, m, ev, D, place, of, t]) => {
    const race = ev ? `${esc(eventName(ev))} (track)` : (D && `${xcDist(D)} XC`) || '';
    return `<tr><td>${s}</td><td>${P.LEVELS[lv] ?? ''}</td><td>${esc(p.meets[m] ?? '')}</td><td>${race}</td><td class="r">${place ? `${ordinal(place)} / ${of}` : 'DNS'}</td><td class="r">${t ? esc(ev ? markText(ev, t, { tier: ['hs', 'college', 'pro'][lv] }) : fmtTime(t, 1)) : '—'}</td></tr>`;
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
  ? '<p>This page is under <b>Past careers</b> on the menu.</p>'
  : '<p>This browser had no room left for this page, so you won\'t see it again. Delete a save to make room for the next one.</p>');
