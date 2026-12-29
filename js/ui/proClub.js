// The pages a pro club's coach has and nobody else does (game/proClub.js): the contracts, the market between seasons, the clubs
// to start at, and a club's words on the pages every coach has.

import { esc, fmtTime, list } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { seenHtml } from './seen.js';
import { looks } from '../game/seen.js';
import { eventName } from '../data/courses.js';
import { PRO_CLUBS } from '../data/names.js';
import { clubById, clubPlace } from '../game/clubs.js';
import * as D from '../game/manager.js';
import * as PC from '../game/proClub.js';
import * as UP from '../game/upgrades.js';
import { bandPage, ask, onPage, panel, plural, BIG } from './pageKit.js';
import { foldRow } from './digest.js';
import { onProgram, programBody, cashLine } from './program.js';
import { notesHtml } from './scouting.js';
import { ballotHtml } from './hall.js';

/** @typedef {import('./pageKit.js').App} App @typedef {import('./pageKit.js').Flash} Flash @typedef {import('../game/manager.js').Dynasty} Dynasty @typedef {import('../game/manager.js').Member} Member */
const { money } = UP;
/** @param {Member} a */
const does = (a) => { const e = a.trk?.events?.[0], t = e && a.trk.prs[e]; return e ? `${eventName(e)}${t ? `, ${fmtTime(t.time, e >= 10000 ? 1 : 2)}` : ''}` : ''; };
/** @param {number} n */
const SIZE = (n) => ['', 'A small club', 'A good club', 'One of the big clubs'][n] ?? '';

// --- under contract --------------------------------------------------------------------------------
/** @param {Dynasty} d */
export function contractsPanel(d) {
  const R = [...d.roster].sort((a, b) => looks(d, b) - looks(d, a)), open = PC.ROOM - R.length;
  const rows = R.map((a) => {
    const D1 = a.deal, to = D1?.to && clubById(D1.to)?.name;
    const end = to ? '<span class="tag red">Leaving</span>' : PC.canRenew(d, a) ? `<button class="btn small" data-renew="${a.id}" title="Two more years">${money(PC.renewPay(a))}</button>` : '';
    return `<li><span class="t"><b><button class="linkish" data-ath="${a.id}">${esc(fullName(a))}</button></b><small>${esc(eventName(a.trk.events[0]))}, age ${a.age}</small><small>${seenHtml(d, a)}</small><small>${esc(PC.dealText(a))}${to ? `, then ${esc(to)}` : ''}</small></span>${end}</li>`;
  }).join('');
  const any = R.some((a) => PC.canRenew(d, a));
  return panel('Under contract', `<ul class="sched">${rows}</ul><p class="muted" style="margin:8px 0 0">${money(PC.payroll(d))} a year in all. ${open ? `${plural(open, 'place')} open.` : 'The club is full.'}${any ? ' The price is what two more years would cost, each year. You can ask once a season.' : ''}</p>`);
}
/** The club, and the money. @param {Dynasty} d @param {boolean} [news] */
export function clubPanel(d, news = false) {
  /** @type {[string, string][]} */
  const rows = [['Home', clubPlace(d.team.id)], ['Prestige', `${d.prestige}`], ['Sponsor', `${money(PC.sponsorSum(d))} a year`], ['Contracts', `${money(PC.payroll(d))} a year`]];
  const said = news ? (d.schoolNews ?? []).map((t) => `<p style="margin:4px 0">${esc(t)}</p>`).join('') : '';
  return panel('The club', `<div style="display:grid;gap:4px">${rows.map(([k, v]) => `<div><b>${k}</b> ${esc(v)}</div>`).join('')}</div>${said ? `<div style="margin-top:10px">${said}</div>` : ''}`, ' data-school');
}
/** A click on the contracts. @param {App} app @param {Dynasty} d @param {HTMLElement} b */
export function onContract(app, d, b) {
  if (!b.dataset.renew) return false;
  const l = PC.renew(d, b.dataset.renew);
  if (l) { D.note(d, l.t, l.k); app.toast(l.t); }
  return true;
}

// --- a club as a job --------------------------------------------------------------------------------
/** @param {import('../game/manager.js').Offer} o @param {number} i @param {boolean} step from a school */
export const clubOffer = (o, i, step) => `<button class="plan" data-job="${i}" style="min-height:96px;border-left:10px solid ${o.colors[0]}"><b>${esc(o.name)}</b><span>${esc(clubPlace(o.id))}, prestige ${o.prestige}</span><span class="muted" style="font-size:13px">${SIZE(PC.sizeOf(o.id))}. Contracts, a sponsor and the pro season.</span> ${step ? '<span class="tag green">Pro club</span>' : ''}</button>`;
const small = PRO_CLUBS.filter((t) => t[4] === 1);
/** The clubs you can start at. @param {number} on */
export function clubPicker(on) {
  const t = small[on] ?? small[0];
  return `<div class="full"><label class="label" for="m-club">Club</label><select id="m-club">${small.map((x, i) => `<option value="${i}" ${x === t ? 'selected' : ''}>${esc(x[0])}</option>`).join('')}</select>
    <div class="muted" style="font-size:14px;margin-top:6px">${esc(t[5])}. Runners on contracts, a sponsor with a goal, and the pro season. The big clubs call later.</div></div>`;
}
/** @param {number} on */
export const starter = (on) => small[on] ?? small[0];

// --- between seasons -------------------------------------------------------------------------------
/** @param {number} x */
const odds = (x) => (x >= 0.8 ? 'Very likely' : x >= 0.6 ? 'Likely' : x >= 0.4 ? 'A toss-up' : x >= 0.2 ? 'Unlikely' : 'Very unlikely');
/** @param {Dynasty} d @param {Member} p */
function manRow(d, p) {
  const t = p.talks;
  if (!t) return '';
  const k = PC.keen(p), id = p.id, from = t.senior ? `${esc(p.from ?? '')}. ` : '', others = t.clubs.map((c) => esc(clubById(c)?.short ?? '')).filter(Boolean);
  return `<li class="deal${p.offered ? ' on' : ''}"><div class="t"><b>${esc(fullName(p))}</b> ${seenHtml(d, p)}<small>${from}Age ${p.age}. ${esc(does(p))}</small><small>Wants about ${money(t.ask)}. ${others.length ? `${others.length > 1 ? 'Clubs' : 'Club'} calling: ${list(others)}` : 'Nobody else is calling'}</small>${notesHtml(d, p)}</div>
    <div class="bid"><button class="btn small" data-deal="less" data-id="${id}" aria-label="Less">−</button><b class="num">${money(t.bid)}</b><button class="btn small" data-deal="more" data-id="${id}" aria-label="More">+</button><button class="btn small" data-deal="years" data-id="${id}" title="How long">${plural(t.yrs, 'year')}</button></div>
    <div class="bid"><span class="bar" role="img" aria-label="${Math.round(k * 100)}%"><i style="width:${Math.round(k * 100)}%"></i></span><small>${odds(k)}</small>${p.visited ? '' : `<button class="btn small" data-visit="${id}" ${d.points < 1 ? 'disabled' : ''}>Show around</button>`}<button class="btn small ${p.offered ? 'dark' : 'go'}" data-deal="offer" data-id="${id}">${p.offered ? 'Offered' : 'Offer'}</button></div></li>`;
}
/** Who can be signed, and what they'd cost. @param {App} app @param {Dynasty} d @param {(flash: Flash) => void} signed */
export function market(app, d, signed) {
  const P = (d.prospects ?? []).filter(D.live), room = D.slots(d), cash = UP.funds(d).cash, out = PC.promised(d);
  const part = (/** @type {string} */ h, /** @type {Member[]} */ L) => (L.length ? panel(h, `<ul class="deals">${L.map((p) => manRow(d, p)).join('')}</ul>`) : '');
  const left = (d.schoolNews ?? [])[0] ?? '';
  bandPage(app, {
    crumbs: `<button class="btn ghost small" data-nav="home">← Menu</button><span class="tag">Off-season ${d.season}</span>`, title: 'Contracts',
    head: `<p class="lead">${plural(room, 'place')} open. The runners who stay are paid already.</p>`, style: 'display:grid;gap:16px', screen: 'mgr-recruit',
    body: `${left && d.schoolTold !== d.season ? foldRow('mgr-school', 'The club', esc(left), clubPanel(d, true)) : ''}${foldRow('mgr-program', 'Staff and spending', cashLine(d), programBody(d))}${ballotHtml(d) ? foldRow('mgr-hof', 'Hall of fame', 'One place this year', ballotHtml(d)) : ''}
      <div class="chips" style="font-size:16px"><span class="tag">${money(cash)} to spend</span><span class="tag">${money(out)} offered</span><span class="tag">${plural(P.filter((p) => p.offered).length, 'offer')}</span><span class="tag">${plural(d.points, 'visit')} left</span></div>
      <div class="market">${part('Yours, out of contract', P.filter((p) => p.talks?.mine))}${part('Seniors out of college', P.filter((p) => p.talks?.senior))}${part('Between clubs', P.filter((p) => !p.talks?.mine && !p.talks?.senior))}</div>
      <div class="btn-row"><button class="btn go" id="sign" ${BIG}>Signing day</button></div>`,
  });
  const again = () => { const el = document.querySelector('#scr-page'), y = el?.scrollTop ?? 0; market(app, d, signed); const e2 = document.querySelector('#scr-page'); if (e2) e2.scrollTop = y; };
  const go = () => {
    const r = D.signingDay(d);
    signed({ title: 'Signing day', lines: [...r.signed.map((p) => ({ t: `${fullName(p)} signed. ${PC.dealText(p)}.`, k: 'good' })), ...r.lost.map((p) => ({ t: `${fullName(p)} chose ${p.gone ?? 'another club'}.`, k: 'bad' })),
      ...r.walk.map((p) => ({ t: `${fullName(p)} came to train with the club, unpaid.` })), { t: `Season ${d.season}: ${d.goal.text}` }] });
  };
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') return app.home();
    const { deal, id, visit } = b.dataset;
    if (deal && id) { const no = PC.deal(d, id, /** @type {'offer'} */ (deal)); if (no) app.toast(no); D.saveDynasty(d); return again(); }
    if (visit) { D.visit(d, visit); D.saveDynasty(d); return again(); }
    if (onContract(app, d, b) || onProgram(app, d, b, again)) { D.saveDynasty(d); return again(); }
    if (b.id !== 'sign') return;
    const mine = P.filter((p) => p.talks?.mine && !p.offered);
    if (mine.length) return ask(app, `<h3>Let ${mine.length > 1 ? `${mine.length} of your runners` : esc(fullName(mine[0]))} go?</h3><p>${mine.length > 1 ? 'They have' : 'There is'} no offer from you.</p>`, ['Signing day', 'Not yet'], go);
    go();
  } });
}
