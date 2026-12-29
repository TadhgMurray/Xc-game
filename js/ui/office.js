// The coach's office on the page: the inbox on the week's card (game/inbox.js, with the week's questions, the team's moments
// and the bus home in the same list), and on the Program page the director's goals, the year's budget and the staff.

import { esc } from '../util.js';
import { fullName } from '../sim/athlete.js';
import * as D from '../game/manager.js';
import * as CE from '../game/coachEvents.js';
import * as CH from '../game/chemistry.js';
import * as IN from '../game/inbox.js';
import * as DR from '../game/director.js';
import * as SF from '../game/staff.js';
import * as BG from '../game/budget.js';
import { funds, hasBudget, money } from '../game/upgrades.js';
import { rideOf } from '../game/busHome.js';
import { busCard } from './busHome.js';
import { clubSay } from '../data/clubWords.js';
import { sceneCard } from './program.js';
import { ask, panel } from './pageKit.js';

/** @typedef {import('./pageKit.js').App} App @typedef {import('../game/manager.js').Dynasty} Dynasty */

// --- the inbox ----------------------------------------------------------------------------------
/** This week's question (game/coachEvents.js): leaving it is a no. @param {Dynasty} d */
export function eventCard(d) {
  const ev = CE.eventOf(d), c = ev && CE.eventCard(d, ev);
  if (!c) return '';
  const opt = (/** @type {string} */ k, /** @type {string} */ b, /** @type {string} */ sub) => `<button class="plan" data-ev="${k}"><b>${esc(b)}</b><span>${esc(sub)}</span></button>`;
  return (d.tier === 'pro' ? clubSay : String)(`<div class="decide" id="ask"><span class="label">${esc(c.label)}</span><p>${esc(c.text)} <span class="muted">Leave it and it's a no.</span></p><div class="dopts">${opt('yes', ...c.yes)}${opt('no', ...c.no)}${c.more.map((x) => opt(...x)).join('')}</div></div>`);
}
/** @param {ReturnType<typeof IN.mailOf>[number]} m */
const mailBody = (m) => `<div class="decide"><span class="label">${esc(m.label)}</span><p>${esc(m.text)}</p><div class="dopts">${m.opts.map((o) => `<button class="plan" data-mail="${esc(m.id)}" data-i="${o.i}" ${o.off ? 'disabled' : ''}><b>${esc(o.say)}</b><span>${esc(o.sub)}</span></button>`).join('')}</div></div>`;
/** A message that can't wait, for the page after a race. @param {Dynasty} d */
export function mailCard(d) { const m = IN.mailOf(d).find((x) => x.left <= 0); return m ? mailBody(m).replace('</span><p>', `, ${esc(m.from)}</span><p>`) : ''; }
/** How many are waiting, and how many of those can't. @param {Dynasty} d */
export function waiting(d) {
  const M = IN.mailOf(d), now = +!!rideOf(d) + +!!(CE.eventOf(d) && eventCard(d)) + +!!CH.sceneOf(d);
  return { all: M.length + now, now: M.filter((m) => m.left <= 0).length + now };
}
/** Everything that's waiting for you, what can't wait first. @param {Dynasty} d */
export function inbox(d) {
  const ride = rideOf(d), ev = CE.eventOf(d), who = ev && d.roster.find((a) => a.id === ev.id), sc = CH.sceneOf(d);
  /** @type {{ from: string, tag: string, label: string, left: number, body: string }[]} */
  const L = [];
  if (ride) L.push({ from: fullName(ride.a), tag: 'Runner', label: 'The bus home', left: 0, body: busCard(d) });
  const ec = ev ? eventCard(d) : '';
  if (ec) L.push({ from: who ? fullName(who) : 'The team', tag: who ? 'Runner' : '', label: /class="label">([^<]*)/.exec(ec)?.[1] ?? '', left: 0, body: ec });
  if (sc) L.push({ from: 'The team', tag: '', label: esc(sc.label), left: 0, body: sceneCard(d) });
  for (const m of IN.mailOf(d)) L.push({ from: m.from, tag: m.tag, label: esc(m.label), left: m.left, body: mailBody(m) });
  if (!L.length) return ride ? '' : busCard(d);
  L.sort((a, b) => a.left - b.left);
  const when = (/** @type {number} */ n) => (n <= 0 ? '<span class="tag red">This week</span>' : `<span class="tag">${n + 1} weeks</span>`);
  const rows = L.map((x, i) => `<details class="mail"${i ? '' : ' open'}><summary><span class="t"><b>${esc(x.from)}</b><small>${x.tag && x.tag !== x.from ? `${esc(x.tag)}. ` : ''}${x.label}</small></span>${when(x.left)}</summary>${x.body}</details>`).join('');
  return `${ride ? '' : busCard(d)}<div class="inbox" id="inbox"><span class="label">Inbox, ${L.length}</span>${rows}</div>`;
}

// --- the office ------------------------------------------------------------------------------------
/** @param {string} t @param {string} sub @param {string} end */
const row = (t, sub, end) => `<li><span class="t"><b>${t}</b>${sub}</span>${end}</li>`;
/** @param {string} t */
const small = (t) => `<small>${t}</small>`;
/** What the director wants, and how it stands. @param {Dynasty} d */
export function bossPanel(d) {
  const b = DR.bossOf(d);
  if (!b) return panel(DR.bossName(d), '<p class="muted" style="margin:0">Sets your goals when next season starts.</p>');
  const rows = DR.standing(d).map((x) => row(esc(x.text), small(esc(x.now)), x.ok === null || (!x.ok && x.open) ? '' : `<span class="tag ${x.ok ? 'green' : 'red'}">${x.ok ? 'Yes' : 'No'}</span>`)).join('');
  const last = b.last && b.last.s < d.season ? `<p class="muted" style="margin:8px 0 0">Last year. ${b.last.lines.slice(0, -1).map(esc).join(' ')}</p>` : '';
  return panel(DR.bossName(d), `<p class="mood"><b>${DR.trustWord(b.trust)}</b><span class="bar" role="img" aria-label="${b.trust} of 100"><i style="width:${b.trust}%"></i></span></p><ul class="sched">${rows}</ul>${(b.stake ?? 1) > 1 ? '<p class="warn" style="margin:8px 0 0">You asked for this year to count for more.</p>' : ''}${last}`);
}
/** The year's big choices: two of the three. @param {Dynasty} d */
export function yearPanel(d) {
  const rows = BG.choices(d, funds(d).cash).map((c) => row(esc(c.label), small(esc(c.sub)), c.on ? '<span class="tag green">Booked</span>' : `<button class="btn small" data-year="${c.k}" ${c.no ? `disabled title="${esc(c.no)}"` : ''}>${money(c.cost)}</button>`)).join('');
  return panel('This year', `<ul class="sched">${rows}</ul><p class="muted" style="margin:8px 0 0">There's time for two of the three.</p>`);
}
/** which job's short list is open @type {SF.Role | ''} */
let HIRING = '';
/** @param {SF.Hire} h */
const about = (h) => `${h.ran ? small('Ran for you') : ''}${small(SF.LEVEL[h.lvl])}${small(SF.goodAt(h).map(esc).join('. '))}`;
/** Who works for you, and who could. @param {Dynasty} d */
export function staffPanel(d) {
  const S = SF.staffOf(d), cash = funds(d).cash, w = SF.wages(d);
  const jobs = SF.ROLES.map((r) => {
    const h = S[r], job = esc(SF.roleName(d, r));
    if (h) return row(`${esc(h.name)}`, `${small(`${job}, ${money(h.wage)} a year`)}${about(h)}`, `<button class="btn small ghost" data-letgo="${r}">Let go</button>`);
    if (HIRING !== r) return row(job, small('Nobody'), `<button class="btn small" data-hiring="${r}">Hire</button>`);
    const L = SF.shortList(d, r).map((x, i) => row(esc(x.name), about(x), `<button class="btn small" data-hire="${r}" data-i="${i}" ${cash < x.wage ? 'disabled' : ''}>${money(x.wage)}</button>`));
    return `<li class="hiring"><span class="t"><b>${job}</b></span><button class="btn small ghost" data-hiring="">Close</button></li>${L.join('') || row('Nobody else this year', '', '')}`;
  }).join('');
  return panel('Staff', `<ul class="sched">${jobs}</ul><p class="muted" style="margin:8px 0 0">${w ? `${money(w)} a year in all. ` : ''}A year's pay when you hire, and again when each year ends.</p>`);
}
/** The three together. @param {Dynasty} d */
export const officePanels = (d) => `${bossPanel(d)}${yearPanel(d)}${staffPanel(d)}`;

/** A click on any of it. @param {App} app @param {Dynasty} d @param {HTMLElement} b @param {() => void} again draw the page once more @returns {boolean} whether it was one */
export function onOffice(app, d, b, again) {
  const { mail, i, year, hiring, hire, letgo } = b.dataset;
  if (mail) { didMail(d, mail, Number(i)); return true; }
  if (!hasBudget(d)) return false;
  if (year) { const t = BG.book(d, year, funds(d)); if (t) { D.note(d, t, 'good'); app.toast(t); } return true; }
  if (hiring !== undefined) { HIRING = /** @type {SF.Role | ''} */ (hiring); return true; }
  if (hire) {
    const h = SF.hire(d, /** @type {SF.Role} */ (hire), Number(i), funds(d));
    if (h) { HIRING = ''; D.note(d, `You hired ${h.name}. ${SF.roleName(d, h.role)}.`, 'good'); app.toast(`${h.name} starts on Monday`); }
    return true;
  }
  if (letgo) {
    const r = /** @type {SF.Role} */ (letgo), h = SF.staffOf(d)[r];
    if (h) ask(app, `<h3>Let ${esc(h.name)} go?</h3><p>This year's pay is gone either way.</p>`, ['Let them go', 'Keep them'], () => { SF.letGo(d, r); D.note(d, `You let ${h.name} go.`); D.saveDynasty(d); again(); });
    return true;
  }
  return false;
}
/** @param {Dynasty} d @param {string} id @param {number} i */
export function didMail(d, id, i) { const l = IN.answerMail(d, id, i, D.officeOf(d)); if (l) D.note(d, l.t, l.k); return l; }
