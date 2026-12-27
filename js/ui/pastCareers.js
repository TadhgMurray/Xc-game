// Past careers, from the menu: every runner, coach, team and league whose save has gone, each with a page of its results.
// What's kept is in game/pastCareers.js; a runner's page is pastRunners.js.
import { esc, fmtTime, ordinal } from '../util.js';
import { PART_NAME } from '../game/awards.js';
import { allPast, dropPast } from '../game/pastStore.js';
import { pastLine, pastRunners } from '../game/pastRunners.js';
import { pastOthers } from '../game/pastCareers.js';
import { coachMeets } from '../game/pastCoach.js';
import { trophyCls } from './careerPanels.js';
import { trackMeets, xcMeets } from './managerTrack.js';
import { seasonRows, wireSeasons } from './seasons.js';
import { divName, seasonHtml } from './teamSeasons.js';
import { pastPanels, wirePast } from './pastRunners.js';
import { ask, bandPage, onPage, panel, plural, tableHtml } from './pageKit.js';

/** @typedef {import('./screenTypes.js').App} App @typedef {import('../game/pastRunners.js').Past} Past @typedef {import('../game/pastCareers.js').PastOther} PastOther */
/** @typedef {import('../game/pastCareers.js').PastCoach} PastCoach @typedef {import('../game/pastCareers.js').PastTeam} PastTeam @typedef {import('../game/pastCareers.js').PastLeague} PastLeague */
/** @typedef {{ html: string, season?: (s: number) => string }} Body */
const STYLE = 'display:grid;gap:24px';
const PARTS = /** @type {const} */ (['xc', 'indoor', 'outdoor']);

/** @param {string[]} l */
const ul = (l) => `<ul class="mt-hon">${l.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
/** @param {PastCoach} p @returns {Body} */
function coachBody(p) {
  /** @param {number} s */
  const season = (s) => { const h = p.hist.find((x) => x.s === s);
    return `${h ? `<p style="margin:0"><span class="tag${h.met ? ' green' : ''}">Goal ${h.met ? 'met' : 'missed'}</span> ${esc(h.goal)}</p>` : ''}
      ${PARTS.map((part, i) => { const rows = coachMeets(p, s, i), hon = p.honors.filter((x) => x[0] === s && x[1] === i).map((x) => x[2]);
    return rows.length ? panel(PART_NAME[part], part === 'xc' ? xcMeets(rows) : trackMeets(rows)) + (hon.length ? panel('Honors', ul(hon)) : '') : ''; }).join('')}`; };
  const all = [...new Set(p.res.map((r) => r[0]))].map((s) => { const h = p.hist.find((x) => x.s === s); return { s, peek: h ? `${esc(h.team)}, ${h.rank ? `ranked ${ordinal(h.rank)}` : 'unranked'}` : 'The last one' }; });
  return { season, html: `${p.trophies.length ? `<div class="chips">${p.trophies.map(([l, place, s]) => `<span class="trophy ${trophyCls(place)}"><i></i>${esc(l)}, S${s}</span>`).join('')}</div>` : ''}
    ${all.length ? panel('Seasons', seasonRows(p.id, all, season)) : ''}
    ${p.cut && p.hist.length ? panel('Seasons', ul(p.hist.map((h) => `Season ${h.s}, ${h.team}: goal ${h.met ? 'met' : 'missed'}${h.rank ? `, ranked ${ordinal(h.rank)}` : ''}`))) + (p.honors.length ? panel('Honors', ul(p.honors.map((h) => `S${h[0]}: ${h[2]}`))) : '') : ''}
    ${p.recs.length ? panel('Program records', tableHtml(['Event', ['Mark', 'class="r"'], 'Who', ['When', 'class="opt"']], p.recs.map(([l, t, who, s, meet, dec]) => `<tr><td>${esc(l)}</td><td class="r">${typeof t === 'string' ? esc(t) : fmtTime(t, dec)}</td><td>${esc(who)}</td><td class="opt muted">${s ? `S${s}` : 'As a runner'}, ${esc(meet)}</td></tr>`).join(''), 'res')) : ''}
    ${p.people.length ? panel('Runners coached', tableHtml(['Runner', ['Years', 'class="r"'], 'Best'], p.people.map(([n, team, y, tr, best]) => `<tr><td>${esc(n)}<br><small class="muted">${esc(team)}</small></td><td class="r">${y}</td><td>${esc(best) || '—'}${tr ? `<br><small class="muted">${tr === 1 ? '1 trophy' : `${tr} trophies`}</small>` : ''}</td></tr>`).join(''), 'res')) : ''}` };
}
/** @param {PastTeam} p @returns {Body} */
function teamBody(p) {
  const season = (/** @type {number} */ s) => seasonHtml(p.res, p.uid, s);
  const best = (/** @type {PastTeam['sum'][number]} */ [, div, tp, nt]) => `Best: ${divName(div)} ${ordinal(tp)} of ${nt}`;
  if (p.cut) return { html: panel('Seasons', ul(p.sum.map((b) => `Season ${b[0]}. ${best(b)}, ${b[4]}`))) };
  return { season, html: panel('Seasons', seasonRows(p.id, p.res.map(({ s, meets }) => { const b = p.sum.find((x) => x[0] === s); return { s, peek: b ? best(b) : plural(meets.length, 'meet') }; }), season)) };
}
/** @param {PastLeague} p @returns {Body} */
const leagueBody = (p) => ({ html: p.res.length ? panel('Your results', tableHtml(['Meet', 'Friend', ['You', 'class="r"'], ['Them', 'class="r"']], [...p.res].reverse().map(([s, meet, who, me, th]) => `<tr><td>${esc(meet)}<br><small class="muted">Season ${s}</small></td><td>${esc(who)}</td><td class="r">${me < th ? `<b>${ordinal(me)}</b>` : ordinal(me)}</td><td class="r">${ordinal(th)}</td></tr>`).join(''), 'res')) : '' });

/** What each is called, and a line about it. @param {Past | PastOther} p */
function about(p) {
  if (!('kind' in p)) return { name: `${p.first} ${p.last}`, tag: 'Runner', where: p.path.join(', '), line: pastLine(p), back: 'Finished' };
  const lines = {
    coach: () => { const x = /** @type {PastCoach} */ (p); return `${plural(x.seasons, 'season')}${x.people.length ? `, ${plural(x.people.length, 'runner')}` : `, ${plural(x.wins, 'win')}, ${plural(x.titles, 'title')}`}.`; },
    team: () => { const x = /** @type {PastTeam} */ (p); return `${plural(x.seasons, 'season')}, ${plural(x.races, 'race')}.`; },
    league: () => { const x = /** @type {PastLeague} */ (p); return `${x.w} won, ${x.l} lost against friends.`; },
  };
  return { name: p.name, tag: { coach: 'Coach', team: 'Team', league: 'League' }[p.kind], where: p.path.join(', '), line: lines[p.kind](), back: p.kind === 'coach' ? 'Finished' : 'Left' };
}
/** @param {Past | PastOther} p @returns {Body} */
export function bodyOf(p) {
  if (!('kind' in p)) return { html: pastPanels(p) };
  if (p.kind === 'coach') return coachBody(p);
  return p.kind === 'team' ? teamBody(p) : leagueBody(p);
}
/** @returns {(Past | PastOther)[]} */
function everyone() {
  const at = new Map(allPast().map((p, i) => [p.id, i]));
  return [...pastRunners(), ...pastOthers()].sort((a, b) => (at.get(a.id) ?? 0) - (at.get(b.id) ?? 0));
}
/** @param {number} at */
const day = (at) => { try { return new Date(at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return ''; } };
/** The list, from the menu. @param {App} app */
export function pastPage(app) {
  const l = everyone();
  if (!l.length) { app.home(); return; }
  bandPage(app, {
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: 'Past careers', screen: 'past',
    body: `<div class="slot-grid">${l.map((p) => { const a = about(p); return `<article class="pcard slot-card"><span class="cl" style="background:${esc(p.color ?? 'var(--quiet)')}"></span><div class="slot-body"><div class="pc-h"><h4>${esc(a.name)}</h4><span class="tag">${a.tag}</span></div>
      ${a.where ? `<p class="slot-line">${esc(a.where)}</p>` : ''}<p class="slot-more">${esc(a.line)}</p><p class="slot-when muted">${a.back} ${esc(day(p.at))}</p>
      <div class="btn-row slot-act"><button class="btn go" data-past="${esc(p.id)}">Open</button></div></div></article>`; }).join('')}</div>`,
  });
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') { app.home(); return; }
    if (b.dataset.past) onePage(app, b.dataset.past);
  } });
}
/** @param {App} app @param {string} id */
function onePage(app, id) {
  const p = everyone().find((x) => x.id === id);
  if (!p) { pastPage(app); return; }
  const a = about(p), body = bodyOf(p);
  bandPage(app, {
    crumbs: `<button class="btn ghost small" data-x="back">← Past careers</button><span class="tag">${a.tag}</span>`, title: esc(a.name), screen: 'past-one', style: STYLE,
    head: `<p class="lead">${esc([a.where, a.line].filter(Boolean).join('. '))}</p>`,
    body: `${p.cut ? '<p class="muted">The browser ran out of room, so only the summary is left.</p>' : ''}${body.html}<div class="btn-row"><button class="btn go" data-x="back">Back</button><button class="btn small ghost" data-x="drop">Delete this page</button></div>`,
  });
  if (body.season) wireSeasons(body.season); else if (!('kind' in p)) wirePast(p);
  onPage({ sel: '[data-x]', click: (b) => {
    if (b.dataset.x === 'back') pastPage(app);
    if (b.dataset.x === 'drop') ask(app, `<h3>Delete this page?</h3><p>All the results of <b>${esc(a.name)}</b> go for good: ${esc(a.line)} Nothing else changes.</p>`, ['Delete it', 'Keep it'], () => { dropPast(id); pastPage(app); });
  } });
}
