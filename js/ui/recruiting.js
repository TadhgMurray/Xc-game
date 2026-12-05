// Career mode: the recruiting board (inbox, offers, official visits, commitment),
// signing day, and the college off-season with the transfer portal.

import { $, esc, clamp, fmtTime, ordinal } from '../util.js';
import { ovr, fullName } from '../sim/athlete.js';
import { courseById, eventName } from '../data/courses.js';
import * as K from '../game/career.js';
import * as R from '../game/recruiting.js';
import { programById, programRoster, projectedSpot, scholLabel, PHILOSOPHY, CULTURE, conferenceOf, distanceFromHome, prestigeOf } from '../game/programs.js';

const stars = (n, of = 5) => '★'.repeat(n) + '☆'.repeat(of - n);
const SCHOL_TAG = { full: 'green', partial: '', none: 'red', need: '' };
const KIND = { letter: 'Letter', offer: 'Offer', visit: 'Visit', call: 'Call', commit: 'Commitment', news: 'News' };

export function inboxHtml(c, n = 40) {
  const box = R.ensureRecruit(c).inbox.slice(0, n);
  if (!box.length) return '<p class="muted">Nothing yet. Coaches start writing once your results get noticed.</p>';
  return `<ul class="inbox">${box.map((m) => {
    const p = m.pid ? programById(m.pid) : null;
    return `<li class="msg ${m.read ? '' : 'new'} k-${m.kind}"><span class="cl" style="background:${p ? p.colors[0] : 'var(--line)'}"></span><div><div class="msg-h"><b>${esc(m.title)}</b><span class="tag">${KIND[m.kind] || 'Note'}</span></div><p>${esc(m.text)}</p><span class="muted when">Season ${m.s}, week ${m.w}</span></div></li>`;
  }).join('')}</ul>`;
}

// One programme, as a recruit (or a transfer) sees it.
function pcard(c, pid, { schol, walkOn = false, actions = '', spotOf = null, season } = {}) {
  const v = R.programCard(c, pid, { season });
  const p = v.p;
  const sc = schol ?? v.offer?.schol;
  const spot = spotOf ?? v.spot;
  const visited = !!v.visit;
  const facts = [
    ['Conference', esc(v.conf.name)],
    ['Programme', `${stars(clamp(Math.round((v.prestige - 55) / 8), 1, 5))} · ${ordinal(v.rank)} in the preseason poll`],
    ['Coach', `${esc(p.coach)} · <b>${esc(v.phil.label)}</b><br><span class="muted">${esc(v.phil.sub)}</span>`],
    ['Where', `${esc(p.region)} region · ${esc(v.dist.label)} · home course ${esc(v.home.name)}`],
    ['Roster', visited || spotOf != null ? `You'd be <b>#${spot} of ${v.of}</b>. ${spot <= 7 ? 'A varsity runner.' : 'Outside the top seven for now.'}` : `${esc(v.depth)}. <span class="muted">A visit tells you exactly.</span>`],
  ];
  if (visited) facts.push(['Team', `${esc(v.culture.label)}: ${esc(v.culture.sub)} · facilities ${stars(p.facilities, 3)}${p.altitude ? ' · trains at altitude' : ''}`]);
  const tag = walkOn ? '<span class="tag red">Walk-on tryout</span>' : sc ? `<span class="tag ${SCHOL_TAG[sc]}">${esc(scholLabel(sc))}</span>` : '<span class="tag">No offer yet</span>';
  return `<article class="pcard" data-pid="${pid}">
    <span class="cl" style="background:${p.colors[0]}"></span>
    <div class="pc-body">
      <div class="pc-h"><h4>${esc(p.name)}</h4>${tag}${R.ensureRecruit(c).committed === pid && c.tier === 'hs' ? '<span class="tag green">Committed</span>' : ''}${visited ? '<span class="tag">Visited</span>' : ''}</div>
      <dl class="facts">${facts.map(([k, t]) => `<dt>${k}</dt><dd>${t}</dd>`).join('')}</dl>
      ${visited && v.roster ? `<details class="roster-peek"><summary>Roster next season</summary><ol>${[...v.roster, { me: true, a: c.ath.a, first: c.ath.first, last: c.ath.last, yr: 0 }].sort((x, y) => ovr(y.a) - ovr(x.a)).map((m) => `<li class="${m.me ? 'me' : ''}"><span>${esc(m.first)} ${esc(m.last)}${m.me ? ' (you)' : ` <small class="muted">${['', 'Fr', 'So', 'Jr', 'Sr'][Math.min(4, (m.yr || 1))]}</small>`}</span><b>${ovr(m.a)}</b></li>`).join('')}</ol></details>` : ''}
      ${actions ? `<div class="btn-row pc-act">${actions}</div>` : ''}
    </div>
  </article>`;
}

function profileHtml(c) {
  const s = R.recruitScore(c), b = R.best5k(c);
  const br = c.history.filter((h) => h.tier === 'hs' && h.place && h.rating).sort((x, y) => y.rating.pts - x.rating.pts)[0]; // best performance rating (js/sim/rating.js)
  const big = (h) => (h.track ? ['tstate', 'tnats', 'trelays', 'tarcadia', 'tsect'] : ['state', 'regional', 'nationals', 'big']).includes(h.key);
  const hs = c.history.filter((h) => h.tier === 'hs' && h.place && big(h)).sort((x, y) => y.s - x.s || x.place - y.place).slice(0, 6);
  const tprs = R.trackPRs(c);
  return `<div class="panel"><h3>What coaches see</h3>
    <div class="rprof"><div><span class="label">Recruit rating</span><span class="stars big-stars">${stars(R.recruitStars(s))}</span></div><div><span class="label">Score</span><b class="num">${s}</b></div><div><span class="label">Best 5K (course-adjusted)</span><b class="num">${b ? fmtTime(b.time, 0) : '—'}</b></div><div title="${br ? esc(`${br.meet}: worth ${fmtTime(br.rating.flat, br.rating.ev < 3000 ? 1 : 0)} for ${eventName(br.rating.ev)} on a flat track`) : ''}"><span class="label">Best rating</span><b class="num">${br ? br.rating.pts : '—'}</b></div><div><span class="label">Official visits left</span><b class="num">${R.ensureRecruit(c).visitsLeft}</b></div>${tprs.map((p) => `<div><span class="label">${eventName(p.ev)} PR (track)</span><b class="num">${fmtTime(p.time, 2)}</b></div>`).join('')}</div>
    ${hs.length ? `<ul class="sched">${hs.map((h) => `<li><span class="wk">S${h.s}</span><span class="t">${esc(h.meet)}<small>${h.track ? `${esc(eventName(h.event))} · ${esc(h.venue || courseById(h.course).name)}` : esc(courseById(h.course).name)}</small></span><span class="rs">${ordinal(h.place)} · ${fmtTime(h.time, h.track ? 2 : 0)}</span></li>`).join('')}</ul>` : '<p class="muted" style="margin:10px 0 0">No big-meet results yet. State, regionals, the big invitationals and the spring track championships are where coaches look.</p>'}
  </div>`;
}

// The recruiting board. `signing` shows signing day; `back` returns to the hub.
export function recruitingBoard(app, c, { signing = false, back, onSign } = {}) {
  const r = R.ensureRecruit(c);
  const opts = signing ? R.signingOptions(c) : Object.entries(r.offers).map(([pid, o]) => ({ pid, schol: o.schol })).sort((a, b) => (b.pid === r.committed) - (a.pid === r.committed) || prestigeOf(programById(b.pid), c.sex) - prestigeOf(programById(a.pid), c.sex));
  const watching = Object.entries(r.interest).filter(([pid, v]) => v >= 20 && !r.offers[pid] && programById(pid)).sort((a, b) => b[1] - a[1]);
  const committed = r.committed ? programById(r.committed) : null;
  const actFor = (o) => {
    const a = [];
    if (signing) a.push(`<button class="btn ${o.pid === r.committed || (!r.committed && o === opts[0]) ? 'go' : ''}" data-sign="${o.pid}">${o.walkOn ? 'Walk on here' : 'Sign'}</button>`);
    if (R.canVisit(c, o.pid)) a.push(`<button class="btn dark" data-visit="${o.pid}">Official visit</button>`);
    if (!signing && !r.committed && r.offers[o.pid]) a.push(`<button class="btn" data-commit="${o.pid}">Commit</button>`);
    if (!signing && r.committed === o.pid) a.push('<button class="btn small ghost" data-decommit="1">Decommit</button>');
    return a.join('');
  };
  const lead = signing
    ? (committed ? `You're committed to ${committed.name}. Sign your letter of intent, or take one of the other offers.` : opts.some((o) => !o.walkOn) ? 'Pick a school and sign. Scholarship, coach, depth chart and distance from home all matter for the next four years.' : 'No scholarship offers came. You can still walk on and earn a spot.')
    : c.year < 2 ? 'College coaches start watching results in your sophomore year.'
      : c.year < 4 ? 'Coaches are watching. Offers start at the end of junior year for the best runners, and come through senior season. Official visits open in senior year.'
        : committed ? `Committed to ${committed.name}. Signing day is at the end of the season.` : 'Senior year: offers arrive after good races. Use your official visits wisely, then commit or wait for signing day.';
  R.markRead(c); K.saveCareer(c);
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs">${back ? '<button class="btn ghost small" data-x="back">← Back to training</button>' : ''}<span class="tag">${signing ? 'Signing day' : K.classLabel(c)}</span><span style="opacity:.85">${esc(fullName(c.ath))} · ${esc(c.team.name)}</span></div>
      <h2>${signing ? 'Signing day' : 'Recruiting'}</h2>
      <p class="lead">${esc(lead)}</p>
    </div></div>
    <div class="page"><div class="page-in rgrid">
      <div class="rcol">
        <section><h3 class="sec-h">${signing ? 'Your options' : 'Offers'} <span class="muted">${signing ? opts.length : opts.filter((o) => !o.walkOn).length}</span></h3>
          ${opts.length ? opts.map((o) => pcard(c, o.pid, { schol: o.schol, walkOn: o.walkOn, actions: actFor(o) })).join('') : `<p class="muted">${c.year >= 3 ? 'No offers yet.' : 'Offers come later. Race well at the big meets.'}</p>`}
        </section>
        ${!signing && watching.length ? `<section><h3 class="sec-h">Programmes watching you <span class="muted">${watching.length}</span></h3><div class="watch">${watching.map(([pid, v]) => { const p = programById(pid); return `<div class="wrow"><span class="swatch" style="background:${p.colors[0]}"></span><span class="wn"><b>${esc(p.name)}</b><small class="muted">${esc(conferenceOf(p).short)} · ${esc(PHILOSOPHY[p.phil].label)}</small></span><span class="ibar"><i style="width:${Math.round(v)}%"></i></span>${R.canVisit(c, pid) ? `<button class="btn small" data-visit="${pid}">Visit</button>` : `<span class="muted wv">${v >= 60 ? 'Hot' : v >= 40 ? 'Warm' : 'Curious'}</span>`}</div>`; }).join('')}</div></section>` : ''}
      </div>
      <div class="rcol">
        ${profileHtml(c)}
        <div class="panel"><h3>Inbox</h3>${inboxHtml(c)}</div>
      </div>
    </div></div>`, signing ? 'career-signing' : 'career-recruit');
  const page = $('#scr-page');
  page.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x === 'back') return back();
    const again = () => recruitingBoard(app, c, { signing, back, onSign });
    if (b.dataset.visit) {
      const rep = R.takeVisit(c, b.dataset.visit); K.saveCareer(c);
      if (!rep) return again();
      const p = programById(b.dataset.visit);
      const m = app.modal(`<h3>Visit: ${esc(p.name)}</h3><div class="log">${rep.lines.map((l) => `<p class="${/improved|offered/.test(l) ? 'good' : ''}">${esc(l)}</p>`).join('')}</div><div class="btn-row" style="margin-top:16px"><button class="btn go" data-ok="1">Back to the board</button></div>`);
      m.onclick = (e2) => { if (e2.target === m || e2.target.closest('[data-ok]')) { app.closeModal(); again(); } };
      return;
    }
    if (b.dataset.commit) {
      const p = programById(b.dataset.commit);
      const m = app.modal(`<h3>Commit to ${esc(p.name)}?</h3><p>Other programmes will stop recruiting you. You can still back out before signing day, but ${esc(p.coach)} will pull the offer.</p><div class="btn-row"><button class="btn go" data-y="1">Commit</button><button class="btn" data-n="1">Not yet</button></div>`);
      m.onclick = (e2) => { const y = e2.target.closest('[data-y]'), n = e2.target.closest('[data-n]'); if (!y && !n && e2.target !== m) return; app.closeModal(); if (y) { R.commit(c, p.id); K.note(c, `You committed to ${p.name}.`, 'good'); K.saveCareer(c); } again(); };
      return;
    }
    if (b.dataset.decommit) { R.decommit(c); K.note(c, 'You decommitted.', 'bad'); K.saveCareer(c); return again(); }
    if (b.dataset.sign) {
      const o = opts.find((x) => x.pid === b.dataset.sign);
      K.goToCollege(c, { progId: o.pid, schol: o.schol, walkOn: o.walkOn });
      return onSign?.();
    }
  };
}

// ---------------------------------------------------------------- the college off-season
export function offseasonScreen(app, c, { onDone }) {
  const p = K.program(c);
  const spot = 1 + c.mates.filter((m) => ovr(m.a) > ovr(c.ath.a)).length;
  const left = 4 - (c.colSeasons ?? 0);
  const portal = c.phase === 'portal' ? c.portal : null;
  const terms = spot <= 5 ? 'Your coach would take you back on the same terms.' : `You're #${spot} on the roster: if you leave and come back, your scholarship ${c.schol === 'none' ? 'stays at zero' : 'may go to someone else'}.`;
  const prevRows = c.history.filter((h) => h.s === c.season - 1 && h.tier === 'college');
  const best = prevRows.filter((h) => h.place).sort((x, y) => x.place / x.of - y.place / y.of)[0];
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><span class="tag">${portal ? 'Transfer portal' : 'Off-season'}</span><span style="opacity:.85">${esc(fullName(c.ath))} · ${esc(c.team.name)}</span></div>
      <h2>${portal ? 'In the transfer portal' : 'Stay or go?'}</h2>
      <p class="lead">${portal ? `${portal.offers.length ? `${portal.offers.length} programme${portal.offers.length > 1 ? 's want' : ' wants'} you.` : 'Nobody has called yet.'} Moving changes your coach, your teammates and your home meets. ${portal.back === c.schol ? `${p.name} would still take you back.` : `${p.name} would take you back with ${scholLabel(portal.back).toLowerCase()}.`}` : `${left} year${left === 1 ? '' : 's'} of eligibility left. ${best ? `Best result last season: ${ordinal(best.place)}${best.track ? ` in the ${eventName(best.event)}` : ''} at the ${best.meet}.` : ''}`}</p>
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:22px">
      ${!portal && c.news?.length ? `<div class="panel"><h3>Over the summer</h3><div class="log">${c.news.map((t) => `<p>${esc(t)}</p>`).join('')}</div></div>` : ''}
      ${portal ? `
        <section><h3 class="sec-h">Transfer offers <span class="muted">${portal.offers.length}</span></h3>
          ${portal.offers.map((o) => { const q = programById(o.pid); const ro = programRoster(c.seed, q, c.sex, c.season); return pcard(c, o.pid, { schol: o.schol, season: c.season, spotOf: projectedSpot(c.ath, ro), actions: `<button class="btn go" data-to="${o.pid}">Transfer here</button>` }); }).join('') || '<p class="muted">No offers. Your results did not stand out enough this time.</p>'}
        </section>
        <div class="btn-row"><button class="btn dark" data-x="return">Withdraw and return to ${esc(p.name)} (${esc(scholLabel(portal.back).toLowerCase())})</button></div>`
    : `
        <div class="choice2">
          <div class="choice"><span class="label">Stay</span><h3>${esc(p.name)}</h3>
            <p>${esc(conferenceOf(p).name)} · Coach ${esc(p.coach)} (${esc(PHILOSOPHY[p.phil].label.toLowerCase())}) · ${esc(scholLabel(c.schol))}</p>
            <p>You'd start the season around <b>#${spot}</b> on the depth chart, and the team is ${ordinal(K.pollRank(c))} in the preseason poll.</p>
            <button class="btn go" data-x="stay">Stay at ${esc(p.name)}</button></div>
          <div class="choice"><span class="label">Transfer portal</span><h3>See who wants you</h3>
            <p>Programmes make offers based on your college results and ability. A new coach brings a new philosophy, new teammates and a new region.</p>
            <p class="muted">${esc(terms)}</p>
            <button class="btn" data-x="portal">Enter the transfer portal</button></div>
        </div>`}
    </div></div>`, portal ? 'career-portal' : 'career-offseason');
  $('#scr-page').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x === 'stay') { K.stayInSchool(c); return onDone({ title: `Back at ${c.team.name}`, lines: [{ t: `A new season with ${c.team.name}.`, k: 'good' }] }); }
    if (b.dataset.x === 'portal') { K.enterPortal(c); return offseasonScreen(app, c, { onDone }); }
    if (b.dataset.x === 'return') { const was = c.schol; K.returnFromPortal(c); return onDone({ title: 'Back where you started', lines: [{ t: c.schol === was ? `${c.team.name} welcomed you back.` : `${c.team.name} took you back: ${scholLabel(c.schol).toLowerCase()} now.`, k: c.schol === was ? 'good' : 'bad' }] }); }
    if (b.dataset.to) {
      const from = c.team.name;
      K.transferTo(c, b.dataset.to);
      const q = K.program(c);
      return onDone({ title: `Transferred to ${q.name}`, lines: [{ t: `From ${from} to ${q.name}: ${scholLabel(c.schol).toLowerCase()}.`, k: 'good' }, { t: `Coach ${q.coach} trains ${PHILOSOPHY[q.phil].label.toLowerCase()}: ${PHILOSOPHY[q.phil].detail}` }, { t: `New home course: ${courseById(q.home).name}. ${distanceFromHome(c.region, q).label}.` }] });
    }
  };
}
