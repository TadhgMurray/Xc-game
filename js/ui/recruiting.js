// Career mode: the recruiting board (inbox, offers, official visits, commitment),
// signing day, and the college off-season with the transfer portal.

import { esc, clamp, fmtTime, ordinal } from '../util.js';
import { ovr, fullName } from '../sim/athlete.js';
import { courseById, eventName } from '../data/courses.js';
import * as K from '../game/career.js';
import * as R from '../game/recruiting.js';
import { bestResult } from '../game/bests.js';
import { programById, programRoster, projectedSpot, scholLabel, PHILOSOPHY, conferenceOf, distanceFromHome, prestigeOf, coachOf } from '../game/programs.js';
import { onPage, ask, stars, logHtml, or } from './pageKit.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {{ pid: string, schol?: K.Schol, walkOn?: boolean }} Option a school you could sign with */
/** @typedef {{ schol?: K.Schol, walkOn?: boolean, actions?: string, spotOf?: number | null, season?: number }} CardOpts */

/** @typedef {NonNullable<ReturnType<typeof programById>>} Program */
/** @param {string} id */
const prog = (id) => /** @type {Program} */ (programById(id));
/** @param {Career} c */
const myProg = (c) => /** @type {Program} */ (K.program(c));
/** @type {Record<string, (typeof PHILOSOPHY)[keyof typeof PHILOSOPHY]>} */
const PHIL = PHILOSOPHY;
/** @param {string} id */
const courseName = (id) => courseById(id)?.name ?? '';
/** @type {Record<string, string>} */
const SCHOL_TAG = { full: 'green', partial: '', none: 'red', need: '' };
/** @type {Record<string, string>} */
const KIND = { letter: 'Letter', offer: 'Offer', visit: 'Visit', call: 'Call', commit: 'Commitment', news: 'News' };
const YEAR = ['', 'Fr', 'So', 'Jr', 'Sr'];

/** @param {Career} c */
export function inboxHtml(c, n = 40) {
  const box = R.ensureRecruit(c).inbox.slice(0, n);
  if (!box.length) return '<p class="muted">Nothing yet.</p>';
  return `<ul class="inbox">${box.map((m) => {
    const p = m.pid ? programById(m.pid) : null;
    return `<li class="msg ${m.read ? '' : 'new'} k-${m.kind}"><span class="cl" style="background:${p ? p.colors[0] : 'var(--line)'}"></span><div><div class="msg-h"><b>${esc(m.title)}</b><span class="tag">${KIND[m.kind] ?? 'Note'}</span></div><p>${esc(m.text)}</p><span class="muted when">Season ${m.s}, week ${m.w}</span></div></li>`;
  }).join('')}</ul>`;
}

/** One programme, as a recruit (or a transfer) sees it. @param {Career} c @param {string} pid @param {CardOpts} [o] */
function pcard(c, pid, { schol, walkOn = false, actions = '', spotOf = null, season } = {}) {
  const v = R.programCard(c, pid, { season }), p = v.p, sc = schol ?? v.offer?.schol, visited = !!v.visit;
  const facts = cardFacts(c, v, visited, spotOf);
  return `<article class="pcard" data-pid="${pid}">
    <span class="cl" style="background:${p.colors[0]}"></span>
    <div class="pc-body">
      <div class="pc-h"><h4>${esc(p.name)}</h4>${offerTag(walkOn, sc)}${R.ensureRecruit(c).committed === pid && c.tier === 'hs' ? '<span class="tag green">Committed</span>' : ''}${visited ? '<span class="tag">Visited</span>' : ''}</div>
      <dl class="facts">${facts.map(([k, t]) => `<dt>${k}</dt><dd>${t}</dd>`).join('')}</dl>
      ${visited && v.roster ? rosterPeek(c, v.roster) : ''}
      ${actions ? `<div class="btn-row pc-act">${actions}</div>` : ''}
    </div>
  </article>`;
}

/**
 * A programme card's facts.
 * @param {Career} c @param {ReturnType<typeof R.programCard>} v @param {boolean} visited @param {number | null} spotOf
 * @returns {string[][]}
 */
function cardFacts(c, v, visited, spotOf) {
  const p = v.p;
  return [
    ['Conference', esc(v.conf.name)],
    ['Programme', `${stars(clamp(Math.round((v.prestige - 55) / 8), 1, 5))}, ${ordinal(v.rank)} in the preseason poll`],
    ['Coach', `${esc(coachOf(c, p))}, <b>${esc(v.phil.label)}</b><br><span class="muted">${esc(v.phil.sub)}</span>`],
    ['Where', `${esc(p.region)} region, ${esc(v.dist.label)}, home course ${esc(v.home?.name)}`],
    ['Roster', visited || spotOf != null ? `<b>#${spotOf ?? v.spot} of ${v.of}</b>` : `${esc(v.depth)}`],
    ...(visited ? [['Team', `${esc(v.culture.label)}: ${esc(v.culture.sub)}, facilities ${stars(p.facilities, 3)}${p.altitude ? ', trains at altitude' : ''}`]] : []),
  ];
}

/** @param {boolean} walkOn @param {string | undefined} sc the scholarship offered */
function offerTag(walkOn, sc) {
  if (walkOn) return '<span class="tag red">Walk-on tryout</span>';
  return sc ? `<span class="tag ${SCHOL_TAG[sc]}">${esc(scholLabel(sc))}</span>` : '<span class="tag">No offer yet</span>';
}
/** @typedef {{ me?: boolean, a: K.Attrs, first: string, last: string, yr?: number }} Member */
/** the roster you'd join, you in it @param {Career} c @param {Member[]} roster */
function rosterPeek(c, roster) {
  /** @param {Member} m */
  const li = (m) => `<li class="${m.me ? 'me' : ''}"><span>${esc(m.first)} ${esc(m.last)}${m.me ? ' (you)' : ` <small class="muted">${YEAR[Math.min(4, Math.max(1, m.yr ?? 0))]}</small>`}</span><b>${ovr(m.a)}</b></li>`;
  const me = { me: true, a: c.ath.a, first: c.ath.first, last: c.ath.last, yr: 0 };
  return `<details class="roster-peek"><summary>Roster next season</summary><ol>${[...roster, me].sort((x, y) => ovr(y.a) - ovr(x.a)).map(li).join('')}</ol></details>`;
}

/** @param {{ track?: boolean, key: string }} h */
const bigMeet = (h) => (h.track ? ['tstate', 'tnats', 'trelays', 'tarcadia', 'tsect'] : ['state', 'regional', 'nationals', 'big']).includes(h.key);
/** a race with a place @typedef {K.Result & { place: number }} Row */
/** @param {K.Result} h @returns {h is Row} */
const placed = (h) => !!h.place;
/** @param {Row} h @returns {h is Row & { rating: K.Rating }} */
const rated = (h) => !!h.rating;
/** @param {Career} c */
function profileHtml(c) {
  const s = R.recruitScore(c), b = R.best5k(c), hist = c.history.filter(placed).filter((h) => h.tier === 'hs');
  const br = hist.filter(rated).sort((x, y) => y.rating.pts - x.rating.pts)[0]; // best performance rating (js/sim/rating.js)
  const hs = hist.filter(bigMeet).sort((x, y) => y.s - x.s || x.place - y.place).slice(0, 6);
  const brTitle = br ? esc(`${br.meet}: worth ${fmtTime(br.rating.flat, br.rating.ev < 3000 ? 1 : 0)} for ${eventName(br.rating.ev)} on a flat track`) : '';
  return `<div class="panel"><h3>What coaches see</h3>
    <div class="rprof"><div><span class="label">Recruit rating</span><span class="stars big-stars">${stars(R.recruitStars(s))}</span></div><div><span class="label">Score</span><b class="num">${s}</b></div><div><span class="label">Best 5K (course-adjusted)</span><b class="num">${b ? fmtTime(b.time, 0) : '—'}</b></div><div title="${brTitle}"><span class="label">Best rating</span><b class="num">${br ? br.rating.pts : '—'}</b></div><div><span class="label">Official visits left</span><b class="num">${R.ensureRecruit(c).visitsLeft}</b></div>${R.trackPRs(c).map((p) => `<div><span class="label">${eventName(p.ev)} PR (track)</span><b class="num">${fmtTime(p.time, 2)}</b></div>`).join('')}</div>
    ${hs.length ? `<ul class="sched">${hs.map((h) => `<li><span class="wk">S${h.s}</span><span class="t">${esc(h.meet)}<small>${h.track ? `${esc(eventName(h.event))}, ${esc(or(h.venue, courseName(h.course)))}` : esc(courseName(h.course))}</small></span><span class="rs">${ordinal(h.place)}, ${fmtTime(h.time, h.track ? 2 : 0)}</span></li>`).join('')}</ul>` : '<p class="muted" style="margin:10px 0 0">No big-meet results yet. Coaches look at state, regionals, the big invitationals and the spring track championships.</p>'}
  </div>`;
}

/** the board's line under the title @param {Career} c @param {boolean} signing @param {Option[]} opts */
function leadLine(c, signing, opts) {
  const r = R.ensureRecruit(c), committed = r.committed ? prog(r.committed) : null;
  if (committed && (signing || c.year >= 4)) return `Committed to ${committed.name}.`;
  if (signing) return opts.some((o) => !o.walkOn) ? 'Pick a school.' : 'Nobody offered a scholarship, but you can walk on.';
  if (c.year < 2) return 'Coaches start watching sophomore year.';
  return c.year < 4 ? 'Coaches are watching.' : 'It\'s senior year. Make your visits, then commit.';
}

/**
 * The recruiting board. `signing` shows signing day; `back` returns to the hub.
 * @param {App} app @param {Career} c
 * @param {{ signing?: boolean, back?: () => void, onSign?: () => void }} [o]
 */
export function recruitingBoard(app, c, { signing = false, back, onSign } = {}) {
  const r = R.ensureRecruit(c);
  /** @type {Option[]} */
  const opts = signing ? R.signingOptions(c) : Object.entries(r.offers).map(([pid, o]) => ({ pid, schol: o.schol }))
    .sort((a, b) => +(b.pid === r.committed) - +(a.pid === r.committed) || prestigeOf(prog(b.pid), c.sex) - prestigeOf(prog(a.pid), c.sex));
  const watching = Object.entries(r.interest).filter(([pid, v]) => v >= 20 && !r.offers[pid] && programById(pid)).sort((a, b) => b[1] - a[1]);
  /** @param {Option} o */
  const actFor = (o) => [
    signing ? `<button class="btn ${o.pid === r.committed || (!r.committed && o === opts[0]) ? 'go' : ''}" data-sign="${o.pid}">${o.walkOn ? 'Walk on here' : 'Sign'}</button>` : '',
    R.canVisit(c, o.pid) ? `<button class="btn dark" data-visit="${o.pid}">Official visit</button>` : '',
    !signing && !r.committed && r.offers[o.pid] ? `<button class="btn" data-commit="${o.pid}">Commit</button>` : '',
    !signing && r.committed === o.pid ? '<button class="btn small ghost" data-decommit="1">Decommit</button>' : '',
  ].join('');
  /** @param {[string, number]} w */
  const watchRow = ([pid, v]) => {
    const p = prog(pid);
    let heat = 'Curious';
    if (v >= 60) heat = 'Hot'; else if (v >= 40) heat = 'Warm';
    return `<div class="wrow"><span class="swatch" style="background:${p.colors[0]}"></span><span class="wn"><b>${esc(p.name)}</b><small class="muted">${esc(conferenceOf(p).short)}, ${esc(PHIL[p.phil].label)}</small></span><span class="ibar"><i style="width:${Math.round(v)}%"></i></span>${R.canVisit(c, pid) ? `<button class="btn small" data-visit="${pid}">Visit</button>` : `<span class="muted wv">${heat}</span>`}</div>`;
  };
  const lead = leadLine(c, signing, opts);
  R.markRead(c); K.saveCareer(c);
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs">${back ? '<button class="btn ghost small" data-x="back">← Back to training</button>' : ''}<span class="tag">${signing ? 'Signing day' : K.classLabel(c)}</span><span style="opacity:.85">${esc(fullName(c.ath))}, ${esc(c.team.name)}</span></div>
      <h2>${signing ? 'Signing day' : 'Recruiting'}</h2>
      <p class="lead">${esc(lead)}</p>
    </div></div>
    <div class="page"><div class="page-in rgrid">
      <div class="rcol">
        <section><h3 class="sec-h">${signing ? 'Your options' : 'Offers'} <span class="muted">${signing ? opts.length : opts.filter((o) => !o.walkOn).length}</span></h3>
          ${opts.length ? opts.map((o) => pcard(c, o.pid, { schol: o.schol, walkOn: o.walkOn, actions: actFor(o) })).join('') : `<p class="muted">No offers yet.</p>`}
        </section>
        ${!signing && watching.length ? `<section><h3 class="sec-h">Programmes watching you <span class="muted">${watching.length}</span></h3><div class="watch">${watching.map(watchRow).join('')}</div></section>` : ''}
      </div>
      <div class="rcol">
        ${profileHtml(c)}
        <div class="panel"><h3>Inbox</h3>${inboxHtml(c)}</div>
      </div>
    </div></div>`, signing ? 'career-signing' : 'career-recruit');
  const again = () => recruitingBoard(app, c, { signing, back, onSign });
  onPage({ click: (b) => {
    const d = b.dataset;
    if (d.x === 'back') return back?.();
    if (d.visit) {
      const rep = R.takeVisit(c, d.visit); K.saveCareer(c);
      if (!rep) return again();
      const lines = /** @type {{ lines?: string[] }} */ (rep).lines ?? [];
      const m = app.modal(`<h3>Visit: ${esc(prog(d.visit).name)}</h3>${logHtml(lines.map((/** @type {string} */ l) => ({ t: l, k: /improved|offered/.test(l) ? 'good' : '' })))}<div class="btn-row" style="margin-top:16px"><button class="btn go" data-ok="1">Back</button></div>`);
      m.onclick = (e) => { if (e.target === m || /** @type {Element} */ (e.target).closest('[data-ok]')) { app.closeModal(); again(); } };
      return;
    }
    if (d.commit) {
      const p = prog(d.commit);
      return ask(app, `<h3>Commit to ${esc(p.name)}?</h3><p>Everyone else stops recruiting you.</p>`, ['Commit', 'Not yet'], () => { R.commit(c, p.id); K.note(c, `You committed to ${p.name}.`, 'good'); K.saveCareer(c); again(); }, again);
    }
    if (d.decommit) { R.decommit(c); K.note(c, 'You decommitted.', 'bad'); K.saveCareer(c); return again(); }
    const o = opts.find((x) => x.pid === d.sign);
    if (o) { K.goToCollege(c, { progId: o.pid, schol: o.schol, walkOn: o.walkOn }); onSign?.(); }
  } });
}

// ---------------------------------------------------------------- the college off-season
/** @param {Career} c the stay-or-go page's line under the title */
function offLead(c) {
  const p = myProg(c), portal = c.phase === 'portal' ? c.portal : null;
  if (portal) return `${portal.offers.length ? `${portal.offers.length} programme${portal.offers.length > 1 ? 's want' : ' wants'} you.` : 'No calls yet.'} ${portal.back === c.schol ? `${p.name} would still take you back.` : `${p.name} would take you back with ${scholLabel(portal.back).toLowerCase()}.`}`;
  const left = 4 - (c.colSeasons ?? 0), best = bestResult(c.history.filter((h) => h.s === c.season - 1 && h.tier === 'college'));
  return `${left} year${left === 1 ? '' : 's'} of eligibility left. ${best ? `Best result last season: ${ordinal(best.place ?? 0)}${best.track ? ` in the ${eventName(best.event)}` : ''} at the ${best.meet}.` : ''}`;
}

/** @param {App} app @param {Career} c @param {{ onDone: (f: Flash) => void }} o */
export function offseasonScreen(app, c, { onDone }) {
  const p = myProg(c);
  const spot = 1 + c.mates.filter((m) => ovr(m.a) > ovr(c.ath.a)).length;
  const portal = c.phase === 'portal' ? c.portal : null;
  /** @param {{ pid: string, schol: K.Schol }} o */
  const offer = (o) => pcard(c, o.pid, { schol: o.schol, season: c.season, spotOf: projectedSpot(c.ath, programRoster(c.seed, prog(o.pid), c.sex, c.season)), actions: `<button class="btn go" data-to="${o.pid}">Transfer here</button>` });
  app.page(`
    <div class="band"><div class="band-in">
      <div class="crumbs"><span class="tag">${portal ? 'Transfer portal' : 'Off-season'}</span><span style="opacity:.85">${esc(fullName(c.ath))}, ${esc(c.team.name)}</span></div>
      <h2>${portal ? 'In the transfer portal' : 'Stay or go?'}</h2>
      <p class="lead">${offLead(c)}</p>
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:22px">
      ${!portal && c.news?.length ? `<div class="panel"><h3>Over the summer</h3><div class="log">${c.news.map((/** @type {string} */ t) => `<p>${esc(t)}</p>`).join('')}</div></div>` : ''}
      ${portal ? `
        <section><h3 class="sec-h">Transfer offers <span class="muted">${portal.offers.length}</span></h3>
          ${portal.offers.length ? portal.offers.map(offer).join('') : '<p class="muted">No offers.</p>'}
        </section>
        <div class="btn-row"><button class="btn dark" data-x="return">Go back to ${esc(p.name)}</button></div>`
    : `
        <div class="choice2">
          <div class="choice"><span class="label">Stay</span><h3>${esc(p.name)}</h3>
            <p>${esc(conferenceOf(p).name)}, Coach ${esc(coachOf(c, p))} (${esc(PHIL[p.phil].label.toLowerCase())}), ${esc(scholLabel(c.schol))}</p>
            <p>About <b>#${spot}</b> on the depth chart. Team ranked ${ordinal(K.pollRank(c))}.</p>
            <button class="btn go" data-x="stay">Stay at ${esc(p.name)}</button></div>
          <div class="choice"><span class="label">Transfer portal</span><h3>See who wants you</h3>
            <p>Programmes make offers based on your college results and ability. A new coach brings a new philosophy, new teammates and a new region.</p>
            <p class="muted">${esc(spot <= 5 ? 'You could come back on the same terms.' : `You're #${spot}. Come back and you may lose the scholarship.`)}</p>
            <button class="btn" data-x="portal">Enter the transfer portal</button></div>
        </div>`}
    </div></div>`, portal ? 'career-portal' : 'career-offseason');
  onPage({ click: (b) => {
    const x = b.dataset.x;
    if (x === 'stay') { K.stayInSchool(c); return onDone({ title: `Back at ${c.team.name}`, lines: [{ t: `A new season with ${c.team.name}.`, k: 'good' }] }); }
    if (x === 'portal') { K.enterPortal(c); return offseasonScreen(app, c, { onDone }); }
    if (x === 'return') {
      const was = c.schol; K.returnFromPortal(c);
      const same = c.schol === was;
      return onDone({ title: 'Back', lines: [{ t: same ? `${c.team.name} welcomed you back.` : `${c.team.name} took you back, minus the scholarship.`, k: same ? 'good' : 'bad' }] });
    }
    if (!b.dataset.to) return;
    const from = c.team.name;
    K.transferTo(c, b.dataset.to);
    const q = myProg(c), ph = PHIL[q.phil];
    onDone({ title: `Transferred to ${q.name}`, lines: [{ t: `From ${from} to ${q.name}: ${scholLabel(c.schol).toLowerCase()}.`, k: 'good' }, { t: `Coach ${coachOf(c, q)} trains ${ph.label.toLowerCase()}: ${ph.detail}` }, { t: `New home course: ${courseName(q.home)}. ${distanceFromHome(c.region, q).label}.` }] });
  } });
}
