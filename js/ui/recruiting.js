// Career mode: the recruiting board (inbox, offers, official visits, commitment),
// signing day, and the college off-season with the transfer portal.

import { esc, clamp, fmtTime, ordinal, stop } from '../util.js';
import { ovr, fullName } from '../sim/athlete.js';
import { courseById, eventIn, eventName } from '../data/courses.js';
import { fmtFlat } from '../game/bests.js';
import * as K from '../game/career.js';
import * as R from '../game/recruiting.js';
import { bestOfSeason } from '../game/proLife.js';
import * as TF from '../game/tfCareer.js';
import { markOf, markText } from '../data/marks.js';
import { programById, programRoster, projectedSpot, scholLabel, PHILOSOPHY, conferenceOf, distanceFromHome, prestigeOf, coachOf, DIVISIONS, isJuco } from '../game/programs.js';
import { schoolPick } from './schoolPick.js';
import * as V from '../game/visit.js';
import { offers } from '../game/offers.js';
import { visitSchool, weekend } from './visit.js';
import { onPage, ask, q, stars, logHtml, or, bandPage, panel, plural } from './pageKit.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {{ pid: string, schol?: K.Schol, walkOn?: boolean }} Option */
/** @typedef {{ schol?: K.Schol, walkOn?: boolean, actions?: string, spotOf?: number | null, season?: number }} CardOpts */
/** @typedef {NonNullable<ReturnType<typeof programById>>} Program */

const prog = (/** @type {string} */ id) => /** @type {Program} */ (programById(id));
const myProg = (/** @type {Career} */ c) => /** @type {Program} */ (K.program(c));
const PHIL = /** @type {Record<string, (typeof PHILOSOPHY)[keyof typeof PHILOSOPHY]>} */ (PHILOSOPHY);
const courseName = (/** @type {string} */ id) => courseById(id)?.name ?? '';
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
    return `<li class="msg ${m.read ? '' : 'new'} k-${m.kind}"><span class="cl" style="background:${p ? p.colors[0] : 'var(--line)'}"></span><div><div class="msg-h"><b>${esc(m.title)}</b><span class="tag">${KIND[m.kind] ?? 'Note'}</span></div><p>${esc(m.text)}</p><span class="muted when">${m.w ? `Season ${m.s}, ${m.in ? `${m.in} ` : ''}week ${m.w}` : `End of season ${m.s}`}</span></div></li>`;
  }).join('')}</ul>`;
}

/** @param {boolean} walkOn @param {string | undefined} sc */
function offerTag(walkOn, sc) {
  if (walkOn) return '<span class="tag red">Walk-on tryout</span>';
  return sc ? `<span class="tag ${SCHOL_TAG[sc]}">${esc(scholLabel(sc))}</span>` : '<span class="tag">No offer yet</span>';
}
/** @param {Career} c @param {string} pid @param {CardOpts} [o] */
function pcard(c, pid, { schol, walkOn = false, actions = '', spotOf = null, season } = {}) {
  const v = R.programCard(c, pid, { season }), p = v.p, sc = schol ?? v.offer?.schol, visited = !!v.visit;
  const a = v.attrs, found = v.visit?.know?.filter((k) => k !== 'team' && k !== 'rank').map((k) => V.fact(c, p, k)) ?? [];
  const facts = [
    ['Conference', `${esc(v.conf.name)}${p.div !== 'D1' ? `, <b>${esc(v.div.label)}</b>` : ''}`],
    ['Program', v.tf ? esc(v.tf.line) : `${stars(clamp(Math.round((v.prestige - 40) / 11), 1, 5))} prestige ${v.prestige}, ${ordinal(v.rank)} in the ${p.div === 'D1' ? '' : `${esc(v.div.short)} `}preseason poll`],
    ['School', `Academics ${esc(a.academics)}, campus life ${esc(a.life)}, facilities ${esc(a.facilities)}<br><span class="muted">${esc(a.climate)}. ${esc(a.aid)}.</span>`],
    ...(v.tf ? [] : [['Coach', `${esc(coachOf(c, p))}, <b>${esc(v.phil.label)}</b><br><span class="muted">${esc(v.phil.sub)}</span>`]]),
    ['Where', `${esc(p.region)} region, ${esc(v.dist.label.toLowerCase())}${v.tf ? '' : `, home course ${esc(v.home?.name)}`}`],
    ['Roster', v.knows('rank') || spotOf != null ? `<b>#${spotOf ?? v.spot} of ${v.of}</b>` : esc(v.depth)],
    ...(v.knows('team') && !v.tf ? [['Team', `${esc(v.culture.label)}: ${esc(v.culture.sub)}${p.altitude ? ', trains at altitude' : ''}`]] : []),
    ...(found.length ? [['Your visit', esc(found.join(' '))]] : []),
  ];
  const roommates = v.tf ? null : v.roster, me = { me: true, a: c.ath.a, first: c.ath.first, last: c.ath.last, yr: 0 };
  const roster = roommates ? `<details class="roster-peek"><summary>Roster next season</summary><ol>${[...roommates, me].sort((x, y) => ovr(y.a) - ovr(x.a)).map((/** @type {{ me?: boolean, a: K.Attrs, first: string, last: string, yr?: number }} */ m) => `<li class="${m.me ? 'me' : ''}"><span>${esc(m.first)} ${esc(m.last)}${m.me ? ' (you)' : ` <small class="muted">${YEAR[Math.min(4, Math.max(1, m.yr ?? 0))]}</small>`}</span><b>${ovr(m.a)}</b></li>`).join('')}</ol></details>` : '';
  return `<article class="pcard" data-pid="${pid}"><span class="cl" style="background:${p.colors[0]}"></span><div class="pc-body">
    <div class="pc-h"><h4>${esc(p.name)}</h4>${offerTag(walkOn, sc)}${R.ensureRecruit(c).committed === pid && c.tier === 'hs' ? '<span class="tag green">Committed</span>' : ''}${visited ? '<span class="tag">Visited</span>' : ''}</div>
    <dl class="facts">${facts.map(([k, t]) => `<dt>${k}</dt><dd>${t}</dd>`).join('')}</dl>${roster}${actions ? `<div class="btn-row pc-act">${actions}</div>` : ''}</div></article>`;
}

/** What coaches see of someone in the sprints, jumps, throws or multis: the best marks, and the places at the big meets. @param {TF.TCareer} c */
function tfProfile(c) {
  const s = R.recruitScore(c), big = c.history.filter(placed).filter((h) => h.tier === 'hs' && bigMeet(h)).sort((x, y) => y.s - x.s || x.place - y.place).slice(0, 6);
  const prs = Object.entries(c.tf.prs).map(([ev, p]) => `<div><span class="label">${esc(eventName(ev))}</span><b class="num">${esc(markText(ev, markOf(ev, p), { tier: 'hs' }))}</b></div>`).join('');
  return panel('What coaches see', `<div class="rprof"><div><span class="label">Recruit rating</span><span class="stars big-stars">${stars(R.recruitStars(s))}</span></div>${prs}<div><span class="label">Official visits left</span><b class="num">${R.ensureRecruit(c).visitsLeft}</b></div></div>
    ${big.length ? `<ul class="sched">${big.map((h) => `<li><span class="wk">S${h.s}</span><span class="t">${esc(h.meet)}<small>${esc(eventName(h.event ?? 0))}</small></span><span class="rs">${ordinal(h.place)}, ${esc(markText(h.event ?? 0, markOf(h.event ?? 0, h), { tier: 'hs' }))}</span></li>`).join('')}</ul>` : ''}`);
}

/** @param {{ track?: boolean, key: string }} h */
const bigMeet = (h) => (h.track ? ['tstate', 'tnats', 'trelays', 'tarcadia', 'tsect'] : ['state', 'regional', 'nationals', 'breg', 'brooks', 'big']).includes(h.key);
/** @typedef {K.Result & { place: number }} Row */
/** @param {K.Result} h @returns {h is Row} */
const placed = (h) => !!h.place;
/** @param {Row} h @returns {h is Row & { rating: K.Rating }} */
const rated = (h) => !!h.rating;
/** @param {Career} c */
function profileHtml(c) {
  if (TF.isTf(c)) return tfProfile(c);
  const s = R.recruitScore(c), b = R.best5k(c), hist = c.history.filter(placed).filter((h) => h.tier === 'hs');
  const br = hist.filter(rated).sort((x, y) => y.rating.pts - x.rating.pts)[0];
  const hs = hist.filter(bigMeet).sort((x, y) => y.s - x.s || x.place - y.place).slice(0, 6);
  const brTitle = br ? esc(`${br.meet}: worth ${fmtFlat(br.rating)} on a flat track`) : '';
  return panel('What coaches see', `<div class="rprof"><div><span class="label">Recruit rating</span><span class="stars big-stars">${stars(R.recruitStars(s))}</span></div><div><span class="label">Score</span><b class="num">${s}</b></div><div><span class="label">Best 5K (course-adjusted)</span><b class="num">${b ? fmtTime(b.time, 0) : '—'}</b></div><div title="${brTitle}"><span class="label">Best rating</span><b class="num">${br ? br.rating.pts : '—'}</b></div><div><span class="label">Official visits left</span><b class="num">${R.ensureRecruit(c).visitsLeft}</b></div>${R.trackPRs(c).map((p) => `<div><span class="label">${eventName(p.ev)} PR (track)</span><b class="num">${fmtTime(p.time, 2)}</b></div>`).join('')}</div>
    ${hs.length ? `<ul class="sched">${hs.map((h) => `<li><span class="wk">S${h.s}</span><span class="t">${esc(h.meet)}<small>${h.track ? `${esc(eventName(h.event))}, ${esc(or(h.venue, courseName(h.course)))}` : esc(courseName(h.course))}</small></span><span class="rs">${ordinal(h.place)}, ${fmtTime(h.time, h.track ? 2 : 0)}</span></li>`).join('')}</ul>` : '<p class="muted" style="margin:10px 0 0">No big-meet results yet.</p>'}`);
}

/** @param {Career} c @param {boolean} signing @param {Option[]} opts */
function leadLine(c, signing, opts) {
  const r = R.ensureRecruit(c), committed = r.committed ? prog(r.committed) : null;
  if (committed && (signing || c.year >= 4)) return `Committed to ${stop(committed.name)}`;
  if (signing) return opts.some((o) => !o.walkOn) ? `Pick where you ${c.grp ? 'compete' : 'run'} in college.` : 'Nobody offered a scholarship, but you can walk on, or start at a junior college.';
  if (c.year < 2) return 'Coaches start watching sophomore year.';
  if (c.year < 4) return Object.values(r.interest).some((v) => Number(v) >= 20) ? 'Coaches are watching.' : 'No coaches are watching yet.';
  if (r.visitsLeft > 0) return visitLead(c);
  return Object.keys(r.offers).length ? 'Your visits are done, so commit when you\'re ready.' : 'Your visits are done, but offers can still come if you race well.';
}

/** Whether you can go this weekend, and how many are left. @param {Career} c */
function visitLead(c) {
  if (!V.plays(c)) return 'Make your visits, then commit.';
  const why = V.busy(c), n = V.freeWeekends(c);
  return `Make your visits, then commit. ${why ?? 'You\'re free this weekend.'}${n ? ` ${plural(n, 'free weekend')} left this ${c.part === 'track' ? 'season' : 'fall'}.` : ''}`;
}
/** @param {Career} c */
const proWants = (c) => { const n = offers(c).length; return n > 1 ? `${n} pro clubs want` : `${K.proOffer(c).club.name} wants`; };
/** @type {Record<string, string>} */
const PAYS = { full: 'Full ride', partial: 'Partial', need: 'Need-based', none: 'No money' };
/** A school on signing day: a row that opens its full card (made only when it's opened). @param {Career} c @param {Option} o @param {boolean} open @param {string} card */
export function schoolRow(c, o, open, card) {
  const v = R.programCard(c, o.pid), p = v.p, mine = R.ensureRecruit(c).committed === o.pid;
  return `<details class="srow" data-pid="${o.pid}" ${open ? 'open' : ''}><summary><span class="cl" style="background:${p.colors[0]}"></span>
    <span class="sr-n"><b>${esc(p.name)}</b><small>${mine ? 'Committed, ' : ''}${esc(v.div.short)}, ${esc(v.tf ? v.tf.short : v.phil.label.toLowerCase())}</small></span>
    <span class="sr-o"><b>${o.walkOn ? 'Walk-on' : PAYS[o.schol ?? 'none']}</b><small>${v.knows('rank') ? `#${v.spot} of ${v.of}` : esc(v.depth)}</small></span></summary><div class="sr-card">${card}</div></details>`;
}

/** The colleges you wrote to, and the way to write to one more. @param {Career} c */
function writeHtml(c) {
  const r = R.ensureRecruit(c), wrote = R.wroteTo(c).flatMap((id) => programById(id) ?? []), left = R.WRITES - wrote.length, can = R.canWrite(c);
  if (!can && !wrote.length) return '';
  const state = (/** @type {Program} */ p) => { if (r.offers[p.id]) return 'Offer'; return (r.interest[p.id] ?? 0) >= 20 ? 'Watching you' : 'Answered'; };
  const list = wrote.map((p) => `<div class="wrow"><span class="swatch" style="background:${p.colors[0]}"></span><span class="wn"><b>${esc(p.name)}</b><small class="muted">${esc(conferenceOf(p).short)}, ${DIVISIONS[p.div].short}</small></span><span class="tag">${state(p)}</span></div>`).join('');
  return `<section><h3 class="sec-h">Write to colleges <span class="muted">${wrote.length} of ${R.WRITES}</span></h3><p>A letter gets a coach to look at you. It never makes the offer for you.</p>${list ? `<div class="watch">${list}</div>` : ''}${can ? `<div class="btn-row"><button class="btn dark" data-x="write">${wrote.length ? `Write to another (${left} left)` : 'Pick a college'}</button></div>` : ''}</section>`;
}
/** Every four-year college, to write to one after another. @param {App} app @param {Career} c @param {() => void} back */
function writePage(app, c, back) {
  const r = R.ensureRecruit(c), left = R.WRITES - R.wroteTo(c).length, again = () => writePage(app, c, back);
  const tag = (/** @type {Program} */ p) => { if (r.wrote?.[p.id]) return 'Written'; if (r.offers[p.id]) return 'Offer'; return (r.interest[p.id] ?? 0) >= 20 ? 'Watching' : ''; };
  schoolPick(app, { kind: 'write', title: 'Write to a college', lead: `${plural(left, 'letter')} left.`, back: 'Recruiting', sex: c.sex, divs: 'four', tag, onBack: back, onPick: (p) => {
    if (r.wrote?.[p.id]) return app.toast(`You wrote to ${p.name} already.`);
    ask(app, `<h3>Write to ${esc(p.name)}?</h3><p>${esc(conferenceOf(p).name)}, ${DIVISIONS[p.div].short}. Prestige ${prestigeOf(p, c.sex)}. ${esc(distanceFromHome(c.region, p).label)}.</p>`, ['Send it', 'Not yet'], () => {
      const say = R.writeTo(c, p.id); K.saveCareer(c);
      if (say == null) return back();
      const more = R.canWrite(c), m = app.modal(`<h3>${esc(p.name)} answered</h3><p>Coach ${esc(coachOf(c, p))}: "${esc(say)}"</p><div class="btn-row">${more ? '<button class="btn go" data-ok="more">Write to another</button>' : ''}<button class="btn" data-ok="1">Done</button></div>`);
      m.onclick = (e) => { const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-ok]')); if (!b && e.target !== m) return; app.closeModal(); if (b?.dataset.ok === 'more') again(); else back(); };
    });
  } });
}

/** @param {App} app @param {Career} c @param {{ signing?: boolean, back?: () => void, onSign?: () => void, onPro?: () => void, open?: string, juco?: string }} [o] `open`: the school whose card is showing. juco: a junior college you looked up. onPro: read the contract of a high schooler good enough for one */
export function recruitingBoard(app, c, { signing = false, back, onSign, onPro, open, juco } = {}) {
  const r = R.ensureRecruit(c);
  if (V.trip(c)) return weekend(app, c, (pid) => recruitingBoard(app, c, { signing, back, onSign, onPro, open: pid, juco })); // (left halfway)
  /** @type {Option[]} */
  const opts = signing ? R.signingOptions(c) : Object.entries(r.offers).map(([pid, o]) => ({ pid, schol: o.schol })).sort((a, b) => +(b.pid === r.committed) - +(a.pid === r.committed) || prestigeOf(prog(b.pid), c.sex) - prestigeOf(prog(a.pid), c.sex));
  const near = signing ? R.jucoOptions(c) : [], found = juco && !near.some((o) => o.pid === juco) ? [R.jucoPlace(c, prog(juco))] : [];
  /** @type {Option[]} */ const jucos = [...found, ...near];
  const watching = Object.entries(r.interest).filter(([pid, v]) => v >= 20 && !r.offers[pid] && programById(pid)).sort((a, b) => b[1] - a[1]);
  const plays = V.plays(c), off = plays && V.busy(c) ? ` disabled title="${esc(V.busy(c))}"` : '';
  const actFor = (/** @type {Option} */ o) => [
    signing ? `<button class="btn go" data-sign="${o.pid}">${o.walkOn ? 'Walk on here' : 'Sign'}</button>` : '',
    R.canVisit(c, o.pid) ? `<button class="btn dark" data-visit="${o.pid}"${off}>Official visit</button>` : '',
    !signing && !r.committed && r.offers[o.pid] ? `<button class="btn" data-commit="${o.pid}">Commit</button>` : '',
    !signing && r.committed === o.pid ? '<button class="btn small ghost" data-decommit="1">Decommit</button>' : '',
  ].join('');
  const cardOf = (/** @type {Option} */ o) => pcard(c, o.pid, { schol: o.schol, walkOn: o.walkOn, actions: actFor(o) });
  const watchRow = (/** @type {[string, number]} */ [pid, v]) => {
    const p = prog(pid);
    let heat = 'Curious'; if (v >= 60) heat = 'Hot'; else if (v >= 40) heat = 'Warm';
    return `<div class="wrow"><span class="swatch" style="background:${p.colors[0]}"></span><span class="wn"><b>${esc(p.name)}</b><small class="muted">${esc(conferenceOf(p).short)}${p.div !== 'D1' ? ` (${esc(DIVISIONS[p.div].short)})` : ''}${c.grp ? '' : `, ${esc(PHIL[p.phil].label)}`}</small></span><span class="ibar"><i style="width:${Math.round(v)}%"></i></span>${R.canVisit(c, pid) ? `<button class="btn small" data-visit="${pid}"${off}>Visit</button>` : `<span class="muted wv">${heat}</span>`}</div>`;
  };
  const rows = (/** @type {Option[]} */ l) => `<div>${l.map((o) => schoolRow(c, o, o.pid === open, o.pid === open ? cardOf(o) : '')).join('')}</div>`;
  const list = signing ? rows(opts) : opts.map(cardOf).join('');
  const jucoHtml = signing ? `<section><h3 class="sec-h">Junior college</h3><p>Two years, then a four-year school. The ones nearest home always have a place for you.</p>${rows(jucos)}<div class="btn-row"><button class="btn" data-x="juco">Find another junior college</button></div></section>` : '';
  R.markRead(c); K.saveCareer(c);
  const lead = leadLine(c, signing, opts);
  bandPage(app, {
    crumbs: `${back ? '<button class="btn ghost small" data-x="back">← Back to training</button>' : ''}<span class="tag">${signing ? 'Signing day' : K.classLabel(c)}</span><span style="opacity:.85">${esc(fullName(c.ath))}, ${esc(c.team.name)}</span>`,
    title: signing ? 'Signing day' : 'Recruiting', head: lead ? `<p class="lead">${esc(lead)}</p>` : '',
    pageCls: 'rgrid', screen: signing ? 'career-signing' : 'career-recruit',
    body: `<div class="rcol">${signing && onPro ? panel('Turn pro', `<p><b>${esc(proWants(c))} you now, without college.</b></p><button class="btn dark" data-x="pro">See the contract</button>`) : ''}<section><h3 class="sec-h">${signing ? 'Your options' : 'Offers'} <span class="muted">${signing ? opts.length : opts.filter((o) => !o.walkOn).length}</span></h3>${opts.length ? list : '<p class="muted">No offers yet.</p>'}</section>
      ${signing ? '' : writeHtml(c)}${!signing && watching.length ? `<section><h3 class="sec-h">Programs watching you <span class="muted">${watching.length}</span></h3><div class="watch">${watching.map(watchRow).join('')}</div></section>` : ''}${jucoHtml}</div>
      <div class="rcol">${profileHtml(c)}${panel('Inbox', inboxHtml(c))}</div>`,
  });
  const again = (/** @type {string | undefined} */ pid = undefined) => recruitingBoard(app, c, { signing, back, onSign, onPro, open: pid, juco });
  const page = onPage({ click: (b) => {
    const d = b.dataset;
    if (d.x === 'back') return back?.();
    if (d.x === 'pro') return onPro?.();
    if (d.x === 'write') return writePage(app, c, () => again());
    if (d.x === 'juco') return schoolPick(app, { kind: 'juco', title: 'Pick a junior college', back: 'Signing day', sex: c.sex, divs: 'juco', onBack: () => again(),
      onPick: (p) => { recruitingBoard(app, c, { signing, back, onSign, onPro, open: p.id, juco: p.id }); q(`.srow[data-pid="${p.id}"]`)?.scrollIntoView({ block: 'center' }); } });
    if (d.visit && plays) return visitSchool(app, c, d.visit, again);
    if (d.visit) {
      const rep = R.takeVisit(c, d.visit); K.saveCareer(c);
      if (!rep) return again(d.visit);
      const lines = /** @type {{ lines?: string[] }} */ (rep).lines ?? [];
      const m = app.modal(`<h3>Visit: ${esc(prog(d.visit).name)}</h3>${logHtml(lines.map((/** @type {string} */ l) => ({ t: l, k: /improved|offered/.test(l) ? 'good' : '' })))}<div class="btn-row" style="margin-top:16px"><button class="btn go" data-ok="1">Back</button></div>`);
      m.onclick = (e) => { if (e.target === m || /** @type {Element} */ (e.target).closest('[data-ok]')) { app.closeModal(); again(d.visit); } };
      return;
    }
    if (d.commit) { const p = prog(d.commit); return ask(app, `<h3>Commit to ${esc(p.name)}?</h3><p>Everyone else stops recruiting you.</p>`, ['Commit', 'Not yet'], () => { R.commit(c, p.id); K.note(c, `You committed to ${stop(p.name)}`, 'good'); K.saveCareer(c); again(); }, again); }
    if (d.decommit) { R.decommit(c); K.note(c, 'You decommitted.', 'bad'); K.saveCareer(c); return again(); }
    const o = [...opts, ...jucos].find((x) => x.pid === d.sign);
    if (o) { K.goToCollege(c, { progId: o.pid, schol: o.schol, walkOn: o.walkOn }); onSign?.(); }
  } });
  // a press opens a school's card, and closes the one before
  if (signing) for (const el of page.querySelectorAll('.srow')) {
    el.addEventListener('toggle', () => {
      const D = /** @type {HTMLDetailsElement} */ (el), o = [...opts, ...jucos].find((x) => x.pid === D.dataset.pid), box = D.querySelector('.sr-card');
      if (!D.open || !o || !box) return;
      if (!box.firstChild) box.innerHTML = cardOf(o);
      for (const x of page.querySelectorAll('.srow[open]')) if (x !== D) /** @type {HTMLDetailsElement} */ (x).open = false;
      D.scrollIntoView({ block: 'nearest' });
    });
  }
}

// ---------------------------------------------------------------- the college off-season
/** @param {Career} c */
function offLead(c) {
  const p = myProg(c), portal = c.phase === 'portal' ? c.portal : null;
  if (K.mustMove(c)) return `Your two years at ${p.name} are done. You go on as a junior, with two seasons left and your times and titles kept.`;
  if (portal) return `${portal.offers.length ? `${portal.offers.length} program${portal.offers.length > 1 ? 's want' : ' wants'} you.` : 'No calls yet.'} ${portal.back === c.schol ? `${p.name} would still take you back.` : `${p.name} would take you back with ${scholLabel(portal.back).toLowerCase()}.`}`;
  const left = 4 - (c.colSeasons ?? 0), best = bestOfSeason(c, c.season - 1);
  return `${plural(left, 'year')} of eligibility left. ${best ? `Best result last season: ${ordinal(best.place ?? 0)}${best.track ? ` in the ${eventIn(best.event)}` : ''} at the ${best.meet}.` : ''}`;
}
/** @param {App} app @param {Career} c @param {{ onDone: (f: Flash) => void }} o */
export function offseasonScreen(app, c, { onDone }) {
  const p = myProg(c), spot = TF.isTf(c) ? TF.groupSpot(c, p).spot : 1 + c.mates.filter((m) => ovr(m.a) > ovr(c.ath.a)).length, portal = c.phase === 'portal' ? c.portal : null;
  const offer = (/** @type {{ pid: string, schol: K.Schol, walkOn?: boolean }} */ o) => pcard(c, o.pid, { schol: o.schol, walkOn: o.walkOn, season: c.season, spotOf: TF.isTf(c) ? TF.groupSpot(c, prog(o.pid)).spot : projectedSpot(c.ath, programRoster(c.seed, prog(o.pid), c.sex, c.season)), actions: `<button class="btn go" data-to="${o.pid}">${o.walkOn ? 'Walk on here' : 'Transfer here'}</button>` }), out = K.mustMove(c);
  const main = portal
    ? `<section><h3 class="sec-h">Transfer offers <span class="muted">${portal.offers.length}</span></h3>${portal.offers.length ? portal.offers.map(offer).join('') : '<p class="muted">No offers.</p>'}</section>${out ? '' : `<div class="btn-row"><button class="btn dark" data-x="return">Go back to ${esc(p.name)}</button></div>`}`
    : `<div class="choice2">
      <div class="choice"><span class="label">Stay</span><h3>${esc(p.name)}</h3>${TF.isTf(c) ? `<p>${esc(conferenceOf(p).name)}, ${esc(scholLabel(c.schol))}</p><p><b>#${spot} of ${TF.groupSpot(c, p).of}</b> in the ${TF.groupWord(c)}.</p>` : `<p>${esc(conferenceOf(p).name)}, Coach ${esc(coachOf(c, p))} (${esc(PHIL[p.phil].label.toLowerCase())}), ${esc(scholLabel(c.schol))}</p><p>About <b>#${spot}</b> on the depth chart. Team ranked ${K.standing(c)}.${isJuco(p) ? ' One more year, then a four-year school.' : ''}</p>`}<button class="btn go" data-x="stay">Stay at ${esc(p.name)}</button></div>
      <div class="choice"><span class="label">Transfer portal</span><h3>See who wants you</h3><details class="roster-peek"><summary>How the portal works</summary><p class="muted">Programs make offers on your college results and ratings. A move means a new coach, new teammates and a new region.</p></details><p class="muted">${esc(spot <= TF.safeSpot(c) || c.schol === 'need' || c.schol === 'none' ? 'You could come back on the same terms.' : `You're #${spot}. Come back and you may lose the scholarship.`)}</p><button class="btn" data-x="portal">Enter the transfer portal</button></div></div>`;
  bandPage(app, {
    crumbs: `<span class="tag">${portal ? 'Transfer portal' : 'Off-season'}</span><span style="opacity:.85">${esc(fullName(c.ath))}, ${esc(c.team.name)}</span>`,
    title: out ? 'Where next?' : portal ? 'In the transfer portal' : 'Stay or go?', head: `<p class="lead">${offLead(c)}</p>`,
    style: 'display:grid;gap:22px', screen: portal ? 'career-portal' : 'career-offseason',
    body: `${(!portal || out) && c.news.length ? panel('Over the summer', logHtml(c.news.map((t) => ({ t })))) : ''}${main}`,
  });
  onPage({ click: (b) => {
    const x = b.dataset.x;
    if (x === 'stay') { K.stayInSchool(c); return onDone({ title: `Back at ${c.team.name}`, lines: [{ t: `A new season with ${stop(c.team.name)}`, k: 'good' }] }); }
    if (x === 'portal') { K.enterPortal(c); return offseasonScreen(app, c, { onDone }); }
    if (x === 'return') { const was = c.schol; K.returnFromPortal(c); const same = c.schol === was; return onDone({ title: 'Back', lines: [{ t: same ? `${c.team.name} welcomed you back.` : `${c.team.name} took you back, minus the scholarship.`, k: same ? 'good' : 'bad' }] }); }
    if (!b.dataset.to) return;
    const from = c.team.name; K.transferTo(c, b.dataset.to);
    const q = myProg(c), ph = PHIL[q.phil];
    onDone({ title: `Transferred to ${q.name}`, lines: [{ t: `From ${from} to ${q.name}: ${scholLabel(c.schol).toLowerCase()}.`, k: 'good' }, ...(TF.isTf(c) ? [] : [{ t: `Coach ${coachOf(c, q)} trains ${ph.label.toLowerCase()}: ${ph.detail}` }, { t: `New home course: ${courseName(q.home)}. ${distanceFromHome(c.region, q).label}.` }])] });
  } });
}
