// Career screens for rivals, head-to-head records and honours (the logic is in
// js/game/rivals.js and js/game/awards.js).

import { $, esc, fmtTime, ordinal } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { eventName } from '../data/courses.js';
import { programById } from '../game/programs.js';
import * as RV from '../game/rivals.js';
import { partHonours, careerHonours, performanceOf, honourText, PART_NAME } from '../game/awards.js';
import { flatText } from '../sim/rating.js';

const mark = (ev, t) => fmtTime(t, ev >= 3000 ? 1 : 2);
const prsText = (rv) => {
  const p = RV.prList(rv).map((x) => `${eventName(x.ev)} ${mark(x.ev, x.time)}`);
  if (rv.best) p.push(`best rating ${rv.best.pts}`);
  return p.join(' · ');
};

function rivalRow(c, rv) {
  const h = c.h2h[rv.ath.id];
  const com = c.tier === 'hs' && rv.commit ? programById(rv.commit) : null;
  const where = RV.SCOPE_LABEL[RV.scopeOf(c, rv)];
  const prs = prsText(rv);
  return `<div class="rv-row">
    <span class="swatch" style="background:${rv.team.colors?.[0] || '#888'}"></span>
    <div class="rv-main"><b>${esc(fullName(rv.ath))}</b> <span class="tag">${RV.rivalOvr(rv)} OVR</span>
      <small class="muted">${esc(rv.team.name)}${com ? ` · committed to ${esc(com.name)}` : ''} · ${esc(where)}</small>
      <small>${esc(RV.styleText(rv))}</small>
      ${h?.last ? `<small class="muted">Last: ${esc(RV.lastText(c, h))}${h.best ? ` · best win ${esc(RV.bestText(h))}` : ''}</small>` : '<small class="muted">You haven\'t raced yet.</small>'}
      ${prs ? `<small class="muted">PRs: ${esc(prs)}</small>` : ''}
    </div>
    <span class="rv-rec num" title="Your wins and losses against ${RV.pronoun(c)}">${h ? `${h.w}–${h.l}` : '0–0'}</span>
  </div>`;
}

// The hub's panel: your rivals with your record, the last meeting and their PRs
export function rivalsPanel(c) {
  const act = RV.active(c), ex = (c.exRivals || []).filter((rv) => c.h2h[rv.ath.id]);
  return `<div class="panel rivals-panel"><div class="fc-h"><h3>Rivals</h3><button class="btn small" data-act="h2h">Head to head</button></div>
    ${act.length ? act.map((rv) => rivalRow(c, rv)).join('') : '<p class="muted">No rivals on file.</p>'}
    ${ex.length ? `<p class="muted" style="font-size:14px;margin:8px 0 0">Former rivals: ${ex.map((rv) => { const h = c.h2h[rv.ath.id]; return `${esc(fullName(rv.ath))} (${esc(rv.gone?.why || 'gone')}, S${rv.gone?.s ?? '?'}) ${h.w}–${h.l}`; }).join('; ')}.</p>` : ''}
  </div>`;
}

// The rivals expected at this meet, for the hub's race-week card
export function rivalsHere(c, meet) {
  let list = [];
  try { list = RV.attending(c, meet); } catch (e) { console.warn('rivals', e); }
  if (!list.length) return '';
  return `<p class="selline">Rivals here: ${list.map((rv) => { const h = c.h2h[rv.ath.id]; return `<b>${esc(fullName(rv.ath))}</b> (${h && h.w + h.l ? `you're ${h.w}–${h.l}` : 'first meeting'})`; }).join(', ')}.</p>`;
}

// The honours of one part of a season, and its performance of the season (season-end screen)
export function partHonoursPanel(c, s, part) {
  const hon = partHonours(c, s, part), perf = performanceOf(c, s, part);
  if (!hon.length && !perf) return '';
  return `<div class="panel"><h3>${esc(PART_NAME[part])} honours</h3>
    ${hon.length ? `<div class="chips">${hon.map((x) => `<span class="trophy ${x.kind === 'aa' || x.kind === 'team' ? '' : x.kind === 'state' || x.kind === 'dl' ? 's' : 'b'}"><i></i>${esc(honourText(x))}</span>`).join('')}</div>` : '<p class="muted" style="margin:0">No honours this time: they go to the top finishers at the championships.</p>'}
    ${perf ? `<p style="margin:10px 0 0">Performance of the season: rating <b>${perf.pts}</b> at the ${esc(perf.h.meet)}${perf.h.track ? `, ${esc(eventName(perf.h.event))}` : ''} (${ordinal(perf.h.place)}), worth ${esc(flatText(perf.h.rating))} on a flat track.${perf.careerBest ? ' <span class="tag green">Career best</span>' : ''}</p>` : ''}
  </div>`;
}

// Every honour of the career (hub and career summary)
export function honoursPanel(c) {
  const all = careerHonours(c);
  return `<div class="panel"><h3>Honours</h3>${all.length ? `<ul class="sched">${all.map((x) => `<li><span class="wk">S${x.s}</span><span class="t">${esc(x.label)}${x.ev ? `, ${esc(eventName(x.ev))}` : ''}<small>${esc(PART_NAME[x.part])}${x.place ? ` · ${ordinal(x.place)} at the ${esc(x.meet)}` : ''}</small></span></li>`).join('')}</ul>` : '<p class="muted" style="margin:0">None yet. All-League, All-State and All-American honours go to the top finishers at the championships.</p>'}</div>`;
}

// Everyone you've raced more than once: rivals, former rivals and team-mates
export function h2hTable(c) {
  const rows = RV.h2hRows(c);
  const who = { rival: 'Rival', former: 'Former rival', mate: 'Team-mate' };
  if (!rows.length) return '<p class="muted">Race someone twice and the record shows up here.</p>';
  return `<div class="tbl-wrap"><table class="res h2h"><thead><tr><th>Runner</th><th class="r">W–L</th><th>Last meeting</th><th class="opt">Best win</th></tr></thead><tbody>
    ${rows.map((h) => `<tr class="${h.k === 'rival' ? 'mine' : ''}"><td><b>${esc(h.nm)}</b><br><small class="muted">${esc(who[h.k] || '')}${h.tm ? ` · ${esc(h.tm)}` : ''}</small></td><td class="r num"><b>${h.w}–${h.l}</b></td><td><small>${esc(RV.lastText(c, h))}</small></td><td class="opt"><small>${esc(RV.bestText(h)) || '—'}</small></td></tr>`).join('')}
  </tbody></table></div>`;
}

export function rivalsPage(app, c, back) {
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><button class="btn ghost small" data-x="back">← Back</button><span class="tag">Head to head</span></div><h2>Rivals</h2><p class="lead">Everyone you have raced more than once: your rivals, and your team-mates.</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:24px">
      ${rivalsPanel(c).replace('<button class="btn small" data-act="h2h">Head to head</button>', '')}
      <div class="panel"><h3>Head-to-head records</h3>${h2hTable(c)}</div>
      <div class="btn-row"><button class="btn go" data-x="back">Back</button></div>
    </div></div>`);
  $('#scr-page').onclick = (e) => { if (e.target.closest('[data-x=back]')) back(); };
}
