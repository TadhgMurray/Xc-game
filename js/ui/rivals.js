// Career screens for rivals, head-to-head records and honors (the logic is in
// js/game/rivals.js and js/game/awards.js).

import { esc, fmtTime, ordinal } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { eventName } from '../data/courses.js';
import { conferenceOf, DIVISIONS, programById } from '../game/programs.js';
import * as RV from '../game/rivals.js';
import { partHonors, careerHonors, performanceOf, honorText, PART_NAME } from '../game/awards.js';
import * as K from '../game/career.js';
import { rankOf } from '../game/teamRanks.js';
import { onPage, panel, tableHtml } from './pageKit.js';
import { act, bookPage, fact, nameHead, part, row, sec } from './logbook.js';

/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {import('./pageKit.js').App} App */
/** @typedef {ReturnType<typeof RV.active>[number]} Rival */

/** @param {number} ev @param {number} t */
const mark = (ev, t) => fmtTime(t, ev >= 3000 ? 1 : 2);
/** a won–lost record @param {{ w: number, l: number }} h */
const wl = (h) => `${h.w}–${h.l}`;
/** @param {string} t */
const muted = (t) => `<p class="muted" style="margin:0">${t}</p>`;
/** @type {Record<string, string>} */
const WHO = { rival: 'Rival', former: 'Former rival', mate: 'Teammate' };
/** @type {Record<string, string>} */
const PART = PART_NAME;
/** @type {Record<string, string>} the trophy's color by honor */
const TROPHY = { aa: '', team: '', state: 's', dl: 's' };

/** the college he's going to @param {Career} c @param {Rival} rv */
const homeOf = (c, rv) => (c.tier === 'hs' && rv.commit ? programById(rv.commit) : null);
/** @param {Career} c @param {{ w: number, l: number } | undefined} h */
function ahead(c, h) {
  if (!h || !(h.w + h.l)) return '–';
  if (h.w === h.l) return `Even, ${wl(h)}`;
  return h.w > h.l ? `You, ${wl(h)}` : `${c.sex === 'F' ? 'Her' : 'Him'}, ${h.l}–${h.w}`;
}
/** "You lead 8–7", "Zogby leads 8–7" @param {Career} c @param {Rival} rv */
export function leads(c, rv) {
  const h = c.h2h[rv.ath.id];
  if (!h || !(h.w + h.l)) return 'Not raced yet';
  if (h.w === h.l) return `Even, ${wl(h)}`;
  return h.w > h.l ? `You lead ${wl(h)}` : `${rv.ath.last} leads ${h.l}–${h.w}`;
}
/** Where two runners meet next, by their colleges. @param {import('../game/programs.js').Program} a @param {import('../game/programs.js').Program | null | undefined} b */
function nextTime(a, b) {
  if (!b || a.id === b.id) return b ? fact('Next time', 'You\'d be teammates') : '';
  if (a.conf === b.conf) return fact('Next time', `${esc(conferenceOf(a).short)} Championship`, 'You\'d be in the same conference');
  return a.div === b.div ? fact('Next time', esc(DIVISIONS[a.div].champ), 'You\'d be in different conferences') : '';
}
const BEST_AT = { kicker: 'A fast finish', grinder: 'A hard, even pace', climber: 'Hills', mudder: 'Mud and soft ground', balanced: '' };
/** One rival, read. @param {Career} c @param {Rival} rv @param {string} [mine] a college you may pick: where you'd race next */
function rivalPage(c, rv, mine) {
  const h = c.h2h[rv.ath.id], com = homeOf(c, rv), rank = com ? rankOf(c, com, c.season + 1) : 0, prs = RV.prList(rv).map((x) => `${eventName(x.ev)} ${mark(x.ev, x.time)}`);
  const cut = (/** @type {string} */ t) => { const i = t.indexOf(', '); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 2)]; }, last = h?.last ? cut(RV.lastText(c, h, true)) : null;
  return `${nameHead(rv.team.colors?.[0] ?? '#888', esc(fullName(rv.ath)), `${esc(rv.team.name)}, ${esc(RV.SCOPE_LABEL[RV.scopeOf(c, rv)])}`)}
    ${com ? fact('Signed with', `<b>${esc(com.name)}</b>`, rank ? `Ranked ${ordinal(rank)}` : '') : ''}${fact('Against you', esc(leads(c, rv)))}
    ${last ? fact('Last race', esc(last[0]), esc(last[1])) : ''}${h?.best ? fact('Best win', esc(RV.bestText(h))) : ''}
    ${fact('Flat 5K', `${fmtTime(K.flat5k(rv.ath), 0)}. You're at ${fmtTime(K.flat5k(c.ath), 0)}`)}${prs.length ? fact('On the track', esc(prs.join(', '))) : ''}
    ${mine && com ? nextTime(com, programById(mine)) : ''}${fact('Overall', `${RV.rivalOvr(rv)}`, rv.best ? `Best rating ${rv.best.pts}` : '')}${rv.style === 'balanced' ? fact('Style', esc(RV.styleText(rv))) : fact('Best at', BEST_AT[rv.style], esc(RV.styleText(rv).split(', ')[1]))}`;
}
/**
 * Your rivals to press, and the pressed one read. @param {Career} c @param {string | undefined} sel @param {{ signed?: boolean, mine?: string }} [o] signed: where they go to college, once high school is over
 */
export function rivalsList(c, sel, { signed = false, mine } = {}) {
  const act = RV.active(c), one = act.find((rv) => rv.ath.id === sel) ?? RV.closest(c) ?? act[0], any = signed || act.some((rv) => homeOf(c, rv));
  const last = (/** @type {Rival} */ rv) => { const p = homeOf(c, rv), n = p ? rankOf(c, p, c.season + 1) : 0; return any ? `<b>${esc(p?.name ?? 'Undecided')}</b>${n ? `<small>Ranked ${ordinal(n)}</small>` : ''}` : `<b>${fmtTime(K.flat5k(rv.ath), 0)}</b>`; };
  const rows = act.map((rv) => `<button type="button" class="rv${rv === one ? ' k' : ''}" data-rv="${esc(rv.ath.id)}"><span><b>${esc(fullName(rv.ath))}</b><small><span class="pc">${esc(rv.team.name)}</span><span class="ph">${esc(leads(c, rv))}</span></small></span><span class="pc">${ahead(c, c.h2h[rv.ath.id])}</span><span>${last(rv)}</span></button>`).join('');
  return { list: sec(signed ? 'Where your rivals signed' : 'Rivals', act.length ? `<div class="rv h"><span>Rival</span><span class="pc">Ahead</span><span>${any ? 'Signed with' : 'Flat 5K'}</span></div>${rows}` : '<p class="muted">No rivals yet.</p>'), page: one ? rivalPage(c, one, mine) : '' };
}
/** @param {Career} c the ones who are gone */
function formerHtml(c) {
  const ex = (c.exRivals ?? []).flatMap((rv) => { const h = c.h2h[rv.ath.id]; return h ? [row(esc(fullName(rv.ath)), `${esc(rv.gone?.why ?? 'gone')}, season ${rv.gone?.s ?? '?'}`, wl(h))] : []; });
  return ex.length ? sec('Former rivals', ex.join('')) : '';
}

/** @param {Career} c @param {Rival} rv */
function rivalRow(c, rv) {
  const h = c.h2h[rv.ath.id];
  const com = c.tier === 'hs' && rv.commit ? programById(rv.commit) : null;
  const prs = [...RV.prList(rv).map((x) => `${eventName(x.ev)} ${mark(x.ev, x.time)}`), ...(rv.best ? [`best rating ${rv.best.pts}`] : [])].join(', ');
  const last = h?.last ? `Last: ${esc(RV.lastText(c, h))}${h.best ? `, best win ${esc(RV.bestText(h))}` : ''}` : '';
  return `<div class="rv-row">
    <span class="swatch" style="background:${rv.team.colors?.[0] ?? '#888'}"></span>
    <div class="rv-main"><b>${esc(fullName(rv.ath))}</b> <span class="tag">${RV.rivalOvr(rv)} OVR</span>
      <small class="muted">${esc(rv.team.name)}${com ? `, committed to ${esc(com.name)}` : ''}, ${esc(RV.SCOPE_LABEL[RV.scopeOf(c, rv)])}</small>
      <small>${esc(RV.styleText(rv))}</small>
      ${last ? `<small class="muted">${last}</small>` : ''}
      ${prs ? `<small class="muted">${prs.startsWith('best') ? `Best${esc(prs.slice(4))}` : `PRs: ${esc(prs)}`}</small>` : ''}
    </div>
    <span class="rv-rec num" title="Your wins and losses against ${RV.pronoun(c)}">${h ? wl(h) : '0–0'}</span>
  </div>`;
}

/** On a coach's runner: every rival with your record, the last meeting and their PRs @param {Career} c @param {string} head */
export function rivalsPanel(c, head) {
  const act = RV.active(c), ex = (c.exRivals ?? []).flatMap((rv) => { const h = c.h2h[rv.ath.id]; return h ? [{ rv, h }] : []; });
  /** @param {{ rv: Rival, h: { w: number, l: number } }} x */
  const former = ({ rv, h }) => `${esc(fullName(rv.ath))} (${esc(rv.gone?.why ?? 'gone')}, S${rv.gone?.s ?? '?'}) ${wl(h)}`;
  return `<div class="panel rivals-panel"><div class="fc-h"><h3>Rivals</h3>${head}</div>
    ${act.length ? act.map((/** @type {Rival} */ rv) => rivalRow(c, rv)).join('') : '<p class="muted">No rivals on file.</p>'}
    ${ex.length ? `<p class="muted" style="font-size:14px;margin:8px 0 0">Former rivals: ${ex.map(former).join('; ')}.</p>` : ''}
  </div>`;
}

/** Your closest rival at this meet, for the hub's race-week card @param {Career} c @param {import('../game/career.js').Meet} meet */
export function rivalsHere(c, meet) {
  /** @type {Rival[]} */
  let list = [];
  try { list = RV.attending(c, meet); } catch (e) { console.warn('rivals', e); }
  const rv = RV.closest(c, list), h = rv && c.h2h[rv.ath.id];
  if (!rv) return '';
  return `<p class="selline">Your rival here: <b>${esc(fullName(rv.ath))}</b>, ${h && h.w + h.l ? `you're ${wl(h)}` : 'first meeting'}.</p>`;
}

/**
 * The honors of one part of a season, and its performance of the season (season-end screen)
 * @param {Career} c @param {number} s @param {keyof typeof PART_NAME} part
 */
export function partHonorsPanel(c, s, part) {
  const hon = partHonors(c, s, part), perf = performanceOf(c, s, part);
  if (!hon.length && !perf) return '';
  const chips = hon.map((x) => `<span class="trophy ${TROPHY[String(x.kind)] ?? 'b'}"><i></i>${esc(honorText(x))}</span>`).join('');
  return `<div class="panel"><h3>${esc(PART_NAME[part])} honors</h3>
    ${hon.length ? `<div class="chips">${chips}</div>` : muted('No honors this time.')}
    ${perf ? `<p style="margin:10px 0 0">Best race: <b>${perf.pts}</b> at the ${esc(perf.h.meet)}${perf.h.track ? `, ${esc(eventName(perf.h.event))}` : ''}.${perf.careerBest ? ' <span class="tag green">Career best</span>' : ''}</p>` : ''}
  </div>`;
}

/** Every honor of the career (hub and career summary); nothing until a championship goes well @param {Career} c */
export function honorsPanel(c) {
  const all = careerHonors(c);
  if (!all.length) return '';
  return `<div class="panel"><h3>Honors</h3><ul class="sched">${all.map((x) => `<li><span class="wk">S${x.s}</span><span class="t">${esc(x.label)}${x.ev ? `, ${esc(eventName(x.ev))}` : ''}<small>${esc(PART[x.part])}${x.place ? `, ${ordinal(x.place)} at the ${esc(x.meet)}` : ''}</small></span></li>`).join('')}</ul></div>`;
}

/** Everyone you've raced more than once: rivals, former rivals and teammates @param {Career} c */
export function h2hTable(c) {
  const rows = RV.h2hRows(c);
  if (!rows.length) return '<p class="muted">Nobody you\'ve raced twice yet.</p>';
  return tableHtml(['Runner', ['W–L', 'class="r"'], 'Last meeting', ['Best win', 'class="opt"']],
    rows.map((h) => `<tr class="${h.k === 'rival' ? 'mine' : ''}"><td><b>${esc(h.nm)}</b><br><small class="muted">${esc(h.k ? WHO[h.k] : '')}${h.tm ? `, ${esc(h.tm)}` : ''}</small></td><td class="r num"><b>${wl(h)}</b></td><td><small>${esc(RV.lastText(c, h))}</small></td><td class="opt"><small>${esc(RV.bestText(h)) || '—'}</small></td></tr>`).join(''), 'res h2h');
}

/** @param {App} app @param {Career} c @param {() => void} back @param {() => import('./career.js').Shell | undefined} [shell] @param {string} [open] the one being read */
export function rivalsPage(app, c, back, shell, open) {
  const S = shell?.(), L = rivalsList(c, open);
  bookPage(app, {
    ...(S ?? { title: 'Rivals', crumbs: '<button class="btn ghost small" data-x="back">← Back</button>', foot: '<button class="btn go" data-x="back">Back</button>' }), screen: 'career-rivals', open: !!open,
    left: part('rivals', `<div class="lst">${L.list}</div>`) + part('all', `<div class="lst">${formerHtml(c)}</div>`), right: part('rivals', `<div class="det on">${act('class="lk back-lst" data-x="list"', '← All rivals')}${L.page}</div>`) + part('all', panel('Head to head', h2hTable(c))),
    tabs: [['rivals', 'Rivals'], ['all', 'Head to head']],
  });
  onPage({ click: (b) => {
    if (S?.click(b)) return;
    if (b.dataset.x === 'back') back();
    else if (b.dataset.rv || b.dataset.x === 'list') { rivalsPage(app, c, back, shell, b.dataset.rv); document.querySelector('#scr-page')?.scrollTo(0, 0); }
  } });
}
