// The coach's two pages on the program: the team as people (game/chemistry.js), and what the year's money goes on
// (game/upgrades.js). The first is a tab for every coach, the second for a college's.

import { esc } from '../util.js';
import { fullName, ovr } from '../sim/athlete.js';
import * as D from '../game/manager.js';
import { looks } from '../game/seen.js';
import * as CH from '../game/chemistry.js';
import { sponsorSum } from '../game/proClub.js';
import * as TM from '../game/managerTrack.js';
import * as UP from '../game/upgrades.js';
import { GROUPS } from '../data/upgrades.js';
import { CLUB_GROUPS } from '../data/clubUps.js';
import { contractsPanel, onContract } from './proClub.js';
import { panel } from './pageKit.js';
import { officePanels, onOffice } from './office.js';
import { scoutPanel, onScout, onProgramPage } from './scouting.js';
import { onHall } from './hall.js';

/** @typedef {import('./pageKit.js').App} App @typedef {import('../game/manager.js').Dynasty} Dynasty @typedef {import('../game/manager.js').Member} Member */
/** @typedef {import('../game/upgrades.js').UpKey} UpKey */

const { money } = UP;
/** a bar of so many of so many @param {number} n @param {number} of @param {number} [from] the first ones, which it came with */
const pips = (n, of, from = 0) => `<span class="pips" role="img" aria-label="Level ${n} of ${of}">${Array.from({ length: of }, (_, i) => `<i class="${i < from ? 'was' : i < n ? 'on' : ''}"></i>`).join('')}</span>`;
/** @param {string} t @param {string} sub @param {string} end */
const row = (t, sub, end) => `<li><span class="t"><b>${t}</b><small>${sub}</small></span>${end}</li>`;

// --- the team -----------------------------------------------------------------------------------
/** This week's scene, for the week's card. @param {Dynasty} d */
export function sceneCard(d) {
  const x = CH.sceneOf(d);
  if (!x) return '';
  return `<div class="decide" id="scene"><span class="label">${esc(x.label)}</span><p>${esc(x.text)}</p><div class="dopts">${x.opts.map((o) => `<button class="plan" data-scene="${o.i}"><b>${esc(o.say)}</b><span>${esc(o.sub)}</span></button>`).join('')}</div></div>`;
}
/** @param {Dynasty} d @param {string} i */
export function didScene(d, i) { const l = CH.answerScene(d, +i, D.milesOf(d)); if (l) D.note(d, l.t, l.k); return l; }

/** @param {Dynasty} d */
export function teamTab(d) {
  const n = CH.teamChem(d), cap = CH.captain(d), { friends, cold } = CH.ties(d), c = CH.chemOf(d);
  const two = (/** @type {{ a: Member, b: Member }} */ x) => `<li><span class="t"><b>${esc(fullName(x.a))} and ${esc(fullName(x.b))}</b></span></li>`;
  const best = [...d.roster].sort((a, b) => CH.leadOf(b) - CH.leadOf(a) || looks(d, b) - looks(d, a)).slice(0, 6);
  const list = cap && !best.includes(cap) ? [cap, ...best.slice(0, 5)] : best;
  const caps = list.map((a) => row(esc(fullName(a)), `${TM.yrText(d, a, D.yrLabel)}. ${CH.leadWord(a)}`, a === cap ? '<span class="tag green">Captain</span>' : `<button class="btn small" data-cap="${a.id}">Pick</button>`)).join('');
  const proms = c.proms.flatMap((p) => { const a = D.byId(d, p.id); return a ? [row(esc(fullName(a)), esc(CH.promiseText(p)), '')] : []; }).join('');
  const none = (/** @type {string} */ t) => `<p class="muted" style="margin:0">${t}</p>`;
  return `<div class="hub prog"><div class="cols">
    ${panel('Chemistry', `<p class="big">${CH.chemWord(n)}</p>${pips(Math.round(n / 10), 10)}<p class="muted" style="margin:10px 0 0">A close team is happier in training and gets a little more out of race day.</p>`)}
    ${panel('Captain', `<ul class="sched">${caps}</ul>${cap ? '<p class="muted" style="margin:8px 0 0">Whoever you replace will take it hard.</p>' : ''}`)}</div>
    <div class="cols">${panel('Friends', friends.length ? `<ul class="sched">${friends.map(two).join('')}</ul>` : none('Nobody yet. It takes a few months.'))}
    ${panel('Not getting along', cold.length ? `<ul class="sched">${cold.map(two).join('')}</ul>` : none('Nobody.'))}
    ${panel('You promised', proms ? `<ul class="sched">${proms}</ul>` : none('Nothing right now.'))}</div></div>`;
}

// --- the program ----------------------------------------------------------------------------------
/** What it can spend, and on what. @param {Dynasty} d */
export function programBody(d) {
  const f = UP.funds(d), s = D.schoolNow(d);
  const from = f.in ? `<p class="muted" style="margin:6px 0 0">Last year: ${f.in.why.map(([t, n]) => `${esc(t)} ${money(n)}`).join(', ')}.</p>` : d.tier === 'pro' ? `<p class="muted" style="margin:6px 0 0">Your sponsor puts in ${money(sponsorSum(d))} at the end of the year, and the contracts come out of it.</p>` : '<p class="muted" style="margin:6px 0 0">More comes at the end of each year. Win and it\'s a lot more.</p>';
  const look = onProgramPage(d) ? scoutPanel(d) : '';
  if (!UP.hasFunds(d)) return `<div class="prog">${panel('To spend', `<p class="big">${money(f.cash)}</p>${from}`)}${look}<div class="cols">${officePanels(d)}</div></div>`;
  const groups = Object.entries(d.tier === 'pro' ? CLUB_GROUPS : GROUPS).map(([g, label]) => {
    const rows = /** @type {[UpKey, { g: string, label: string, sub: string, is: string[] }][]} */ (Object.entries(UP.upsOf(d))).filter(([, u]) => u.g === g).map(([k, u]) => {
      const x = UP.nextLevel(d, k), n = UP.levelOf(d, k);
      const next = x ? `Next: ${esc(x.is)}` : esc(u.is[n - 1]);
      return `<li class="up"><span class="t"><b>${esc(u.label)}</b><small>${esc(u.sub)}</small>${pips(n, UP.TOP, UP.startLevel(d, k))}<small>${next}</small></span>${x ? `<button class="btn small" data-up="${k}" ${f.cash < x.cost ? 'disabled' : ''}>${money(x.cost)}</button>` : '<span class="tag green">Best</span>'}</li>`;
    }).join('');
    const now = g === 'academics' ? ` <small>${s.acad}</small>` : g === 'campus' ? ` <small>${s.life}</small>` : '';
    return panel(`${label}${now}`, `<ul class="sched">${rows}</ul>`);
  }).join('');
  return `<div class="prog">${panel('To spend', `<p class="big">${money(f.cash)}</p>${from}`)}${look}<div class="cols">${officePanels(d)}</div><div class="cols">${d.tier === 'pro' ? contractsPanel(d) : ''}${groups}${nilPanel(d)}</div></div>`;
}
/** @param {Dynasty} d */
function nilPanel(d) {
  if (!UP.paysNil(d)) return '';
  const f = UP.funds(d), R = [...d.roster].sort((a, b) => UP.nilOf(d, b.id) - UP.nilOf(d, a.id) || looks(d, b) - looks(d, a)).slice(0, 9);
  const out = d.roster.filter((a) => UP.leftOut(d, a, (x) => ovr(x.a)));
  const rows = R.map((a) => { const n = UP.nilOf(d, a.id); return row(esc(fullName(a)), n ? `${money(n)} this year` : 'Nothing yet', `<button class="btn small" data-nil="${a.id}" ${f.cash < 5 || n >= 40 ? 'disabled' : ''}>+$5K</button>`); }).join('');
  const sad = out.length ? `<p style="margin:0 0 8px" class="warn">${out.slice(0, 3).map((a) => esc(fullName(a))).join(', ')} ${out.length > 1 ? 'think they\'re' : 'thinks they\'re'} worth more than that.</p>` : '';
  return panel('NIL', `<p class="muted" style="margin:0 0 8px">Paid runners are less likely to transfer. Everyone finds out who gets what. It starts over each year.</p>${sad}<ul class="sched">${rows}</ul>`);
}
/** A click on either page. @param {App} app @param {Dynasty} d @param {HTMLElement} b @param {() => void} [again] draw the page once more @returns {boolean} whether it was one */
export function onProgram(app, d, b, again = () => {}) {
  if (onOffice(app, d, b, again) || onContract(app, d, b) || onScout(app, d, b)) return true;
  if (b.dataset.hof) { const t = onHall(d, b); if (t) { D.note(d, t, 'good'); app.toast(t); } return true; }
  const { cap, up, nil, nilp } = b.dataset;
  if (cap) { const t = CH.nameCaptain(d, cap); if (t) D.note(d, t, ''); return true; }
  if (up) { const t = UP.buy(d, up); if (t) { D.note(d, `${t}. Paid for.`, 'good'); app.toast(t); } return true; }
  if (nil) { UP.pay(d, nil); return true; }
  if (nilp) { UP.payRecruit(d, nilp); return true; }
  return false;
}
/** A recruit's NIL button, by their others. @param {Dynasty} d @param {Member} p */
export const nilButton = (d, p) => (UP.paysNil(d) ? ` <button class="btn small" data-nilp="${p.id}" ${UP.funds(d).cash < 5 || (p.nil ?? 0) >= 40 ? 'disabled' : ''} title="Paid if they come">${p.nil ? `NIL ${money(p.nil)}` : 'NIL +$5K'}</button>` : '');
/** @param {Dynasty} d */
export const cashLine = (d) => `${money(UP.funds(d).cash)} to spend`;

