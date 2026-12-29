// Career screens for rivals, head-to-head records and honors (the logic is in
// js/game/rivals.js and js/game/awards.js).

import { esc, fmtTime, ordinal } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { eventName } from '../data/courses.js';
import { programById } from '../game/programs.js';
import * as RV from '../game/rivals.js';
import { partHonors, careerHonors, performanceOf, honorText, PART_NAME } from '../game/awards.js';
import { onPage, bandPage, panel, tableHtml } from './pageKit.js';

/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {import('./pageKit.js').App} App */
/** @typedef {ReturnType<typeof RV.active>[number]} Rival */

/** @param {number} ev @param {number} t */
const mark = (ev, t) => fmtTime(t, ev >= 3000 ? 1 : 2);
/** a won–lost record @param {{ w: number, l: number }} h */
const wl = (h) => `${h.w}–${h.l}`;
/** @param {string} t */
const muted = (t) => `<p class="muted" style="margin:0">${t}</p>`;
const H2H_BTN = '<button class="btn small" data-act="h2h">Head to head</button>';
/** @type {Record<string, string>} */
const WHO = { rival: 'Rival', former: 'Former rival', mate: 'Teammate' };
/** @type {Record<string, string>} */
const PART = PART_NAME;
/** @type {Record<string, string>} the trophy's color by honor */
const TROPHY = { aa: '', team: '', state: 's', dl: 's' };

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

/** Your closest rival in a line, for the hub. @param {Career} c */
export function rivalPeek(c) {
  const rv = RV.closest(c), h = rv && c.h2h[rv.ath.id];
  if (!rv) return 'No rival yet';
  return `${fullName(rv.ath)}, ${h && h.w + h.l ? `you're ${wl(h)}` : 'not raced yet'}`;
}
/** And opened: that one, and the way to the rest. @param {Career} c */
export function rivalPanel(c) {
  const rv = RV.closest(c);
  return `<div class="panel rivals-panel"><div class="fc-h"><h3>Your rival</h3>${H2H_BTN}</div>${rv ? rivalRow(c, rv) : '<p class="muted">No rivals on file.</p>'}</div>`;
}
/** Every rival with your record, the last meeting and their PRs @param {Career} c */
export function rivalsPanel(c, head = H2H_BTN) {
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

/** @param {App} app @param {Career} c @param {() => void} back */
export function rivalsPage(app, c, back) {
  bandPage(app, {
    style: 'display:grid;gap:24px',
    crumbs: '<button class="btn ghost small" data-x="back">← Back</button><span class="tag">Head to head</span>',
    title: 'Rivals',
    body: `${rivalsPanel(c, '')}${panel('Head-to-head records', h2hTable(c))}<div class="btn-row"><button class="btn go" data-x="back">Back</button></div>`,
  });
  onPage({ sel: '[data-x=back]', click: back });
}
