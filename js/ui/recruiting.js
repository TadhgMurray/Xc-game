// Career mode: the recruiting board (inbox, offers, official visits, commitment),
// signing day, and the college off-season with the transfer portal.

import { clamp, esc, fmtTime, list as names, ordinal, stop } from '../util.js';
import { UPGRADE } from '../game/schools.js';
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
import { onPage, ask, q, stars, logHtml, or, panel, plural } from './pageKit.js';
import { act, bookPage, fact, nameHead, part, row, sec, setTab, tabNow } from './logbook.js';
import { listClick, schoolList, schoolPage, sorted } from './schoolList.js';
import { rivalsList } from './rivals.js';
import * as RV from '../game/rivals.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Career} Career */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {{ pid: string, schol?: K.Schol, walkOn?: boolean }} Option */
/** @typedef {NonNullable<ReturnType<typeof programById>>} Program */

const prog = (/** @type {string} */ id) => /** @type {Program} */ (programById(id));
const myProg = (/** @type {Career} */ c) => /** @type {Program} */ (K.program(c));
const PHIL = /** @type {Record<string, (typeof PHILOSOPHY)[keyof typeof PHILOSOPHY]>} */ (PHILOSOPHY);
const courseName = (/** @type {string} */ id) => courseById(id)?.name ?? '';
/** @type {Record<string, string>} */
const KIND = { letter: 'Letter', offer: 'Offer', visit: 'Visit', call: 'Call', commit: 'Commitment', news: 'News' };

/** @param {Career} c */
export function inboxHtml(c, n = 40) {
  const box = R.ensureRecruit(c).inbox.slice(0, n);
  if (!box.length) return '<p class="muted">Nothing yet.</p>';
  return `<ul class="inbox">${box.map((m) => {
    const p = m.pid ? programById(m.pid) : null;
    return `<li class="msg ${m.read ? '' : 'new'} k-${m.kind}"><span class="cl" style="background:${p ? p.colors[0] : 'var(--line)'}"></span><div><div class="msg-h"><b>${esc(m.title)}</b><span class="tag">${KIND[m.kind] ?? 'Note'}</span></div><p>${esc(m.text)}</p><span class="muted when">${m.w ? `Season ${m.s}, ${m.in ? `${m.in} ` : ''}week ${m.w}` : `End of season ${m.s}`}</span></div></li>`;
  }).join('')}</ul>`;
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
  const s = R.recruitScore(c), hist = c.history.filter(placed).filter((h) => h.tier === 'hs'), flat = hist.filter(rated).filter((h) => !h.track).sort((x, y) => (x.rating.t5 ?? 1e9) - (y.rating.t5 ?? 1e9))[0];
  const br = hist.filter(rated).sort((x, y) => y.rating.pts - x.rating.pts)[0];
  const hs = hist.filter(bigMeet).sort((x, y) => y.s - x.s || x.place - y.place).slice(0, 6);
  const brTitle = br ? esc(`${br.meet}: worth ${fmtFlat(br.rating)} on a flat track`) : '';
  return panel('What coaches see', `<div class="rprof"><div><span class="label">Recruit rating</span><span class="stars big-stars">${stars(R.recruitStars(s))}</span></div><div><span class="label">Score</span><b class="num">${s}</b></div><div><span class="label">Best 5K, on a flat course</span><b class="num">${flat?.rating.t5 ? fmtTime(flat.rating.t5, 0) : '—'}</b></div><div title="${brTitle}"><span class="label">Best rating</span><b class="num">${br ? br.rating.pts : '—'}</b></div><div><span class="label">Official visits left</span><b class="num">${R.ensureRecruit(c).visitsLeft}</b></div>${R.trackPRs(c).map((p) => `<div><span class="label">${eventName(p.ev)} PR (track)</span><b class="num">${fmtTime(p.time, 2)}</b></div>`).join('')}</div>
    ${hs.length ? `<ul class="sched">${hs.map((h) => `<li><span class="wk">S${h.s}</span><span class="t">${esc(h.meet)}<small>${h.track ? `${esc(eventName(h.event))}, ${esc(or(h.venue, courseName(h.course)))}` : esc(courseName(h.course))}</small></span><span class="rs">${ordinal(h.place)}, ${fmtTime(h.time, h.track ? 2 : 0)}</span></li>`).join('')}</ul>` : '<p class="muted" style="margin:10px 0 0">No big-meet results yet.</p>'}`);
}

/** Where you stand with your visits, and what to do. @param {Career} c */
function leadLine(c) {
  const r = R.ensureRecruit(c), com = r.committed ? prog(r.committed) : null, any = Object.keys(r.offers).length;
  if (com && c.year >= 4) return `Committed to ${stop(com.name)}`;
  if (c.year < 2) return 'Coaches start watching sophomore year.';
  if (c.year < 4) return Object.values(r.interest).some((v) => Number(v) >= 20) ? 'Coaches are watching.' : 'No coaches are watching yet.';
  if (r.visitsLeft <= 0) return any ? 'Your visits are done, so commit when you\'re ready.' : 'Your visits are done, but offers can still come if you race well.';
  const left = `${plural(r.visitsLeft, 'visit')} left`, n = V.plays(c) ? V.freeWeekends(c) : 0;
  return `${V.plays(c) ? `<b>${esc(V.busy(c) ?? 'You\'re free this weekend.')}</b> ` : ''}${left}${n ? `, and ${plural(n, 'free weekend')} this ${c.part === 'track' ? 'season' : 'fall'}` : ''}.`;
}
/** @param {Career} c */
const proWants = (c) => { const n = offers(c).length; return n > 1 ? `${n} pro clubs want` : `${K.proOffer(c).club.name} wants`; };
/** The colleges you wrote to, and the way to write to one more. @param {Career} c */
function writeHtml(c) {
  const r = R.ensureRecruit(c), wrote = R.wroteTo(c).flatMap((id) => programById(id) ?? []), can = R.canWrite(c);
  const state = (/** @type {Program} */ p) => { if (r.offers[p.id]) return 'Offer'; return (r.interest[p.id] ?? 0) >= 20 ? 'Watching you' : 'Answered'; };
  return sec('Write to a college', `<p>A letter gets a coach to look at you. It never makes the offer for you.</p>${wrote.map((p) => row(esc(p.name), `${esc(conferenceOf(p).short)}, ${DIVISIONS[p.div].short}`, state(p))).join('')}<p class="muted">${wrote.length} of ${R.WRITES} written</p>`, can ? act('data-x="write"', wrote.length ? 'Write to another' : 'Pick a college') : '');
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

/** Schools that watch you without an offer yet. @param {Career} c @param {string} off what stops a visit this weekend */
function watchHtml(c, off) {
  const r = R.ensureRecruit(c), L = Object.entries(r.interest).filter(([pid, v]) => v >= 20 && !r.offers[pid] && programById(pid)).sort((a, b) => b[1] - a[1]);
  if (!L.length) return '';
  const heat = (/** @type {number} */ v) => (v >= 60 ? 'Hot' : v >= 40 ? 'Warm' : 'Curious');
  const li = L.map(([pid, v]) => { const p = prog(pid); return row(esc(p.name), `${esc(conferenceOf(p).short)}${p.div !== 'D1' ? ` (${esc(DIVISIONS[p.div].short)})` : ''}${c.grp ? '' : `, ${esc(PHIL[p.phil].label)}`}`, R.canVisit(c, pid) ? act(`data-visit="${pid}"${off}`, 'Visit') : heat(v)); });
  return sec(`${L.length} watching you`, `${li.slice(0, 8).join('')}${li.length > 8 ? `<details class="fold"><summary class="btn small">${li.length - 8} more</summary>${li.slice(8).join('')}</details>` : ''}`);
}
/** @typedef {{ signing?: boolean, back?: () => void, onSign?: () => void, onPro?: () => void, onBack?: () => void, open?: string, juco?: string, at?: string, shell?: () => import('./career.js').Shell | undefined }} Board
 *   open: the school being read. juco: a junior college you looked up. onPro: read the contract of a high schooler good enough for one. onBack: to the page at the end of high school. at: signing day's section. shell: what the week's pages have around them */

/** @param {App} app @param {Career} c @param {Board} [o] */
export function recruitingBoard(app, c, o = {}) {
  const again = (/** @type {string | undefined} */ pid = undefined, /** @type {Partial<Board>} */ more = {}) => recruitingBoard(app, c, { ...o, open: pid, ...more });
  if (V.trip(c)) { weekend(app, c, (pid) => again(pid)); return; } // (left halfway)
  if (o.signing) signPage(app, c, o, again); else recruitPage(app, c, o, again);
}
/** @typedef {(pid?: string, more?: Partial<Board>) => void} Again */

/** @param {App} app @param {Career} c @param {Board} o @param {Again} again */
function recruitPage(app, c, o, again) {
  const r = R.ensureRecruit(c), S = o.shell?.(), next = c.season + 1;
  const opts = sorted(c, Object.entries(r.offers).map(([pid, x]) => ({ pid, schol: x.schol })), next), sel = o.open ?? opts[0]?.pid, un = R.unread(c);
  const off = V.plays(c) && V.busy(c) ? ` disabled title="${esc(V.busy(c))}"` : '', watching = Object.entries(r.interest).filter(([pid, v]) => v >= 20 && programById(pid)).length;
  const name = sel ? esc(prog(sel).name) : '';
  const acts = !sel ? [] : [
    R.canVisit(c, sel) ? `<button class="btn dark" data-visit="${sel}"${off}>Official visit</button>` : '',
    !r.committed && r.offers[sel] ? `<button class="btn ghost" data-commit="${sel}">Commit to ${name}</button>` : '',
    r.committed === sel ? '<button class="btn ghost" data-decommit="1">Decommit</button>' : ''].filter(Boolean);
  const lead = leadLine(c), to = (/** @type {string} */ k, /** @type {string} */ t) => act(`data-part="${k}"`, t), first = `<p class="lead1">${lead}</p>`;
  const det = `<div class="det on">${sel ? `${act('class="lk back-lst" data-x="list"', '← All offers')}${schoolPage(c, sel)}<div class="bt">${acts.join('')}</div>` : ''}</div>`;
  const rest = `<div class="pc rest">${row('Letters', `${un ? `${un} new, ` : ''}${plural(watching, 'school')} watching`, to('letters', 'Read'))}${row('Write to a college', `${R.wroteTo(c).length} of ${R.WRITES} written`, to('write', R.canWrite(c) ? 'Write' : 'Look'))}${row('What coaches see', 'Your times, places and ratings', to('you', 'Look'))}</div>`;
  const back = sel ? `<div class="pc">${to('offers', `← ${name}`)}</div>` : `<div class="pc">${to('offers', '← Back')}</div>`;
  const page = bookPage(app, {
    ...(S ?? { title: 'Recruiting', crumbs: '<button class="btn ghost small" data-x="back">← Back</button>', foot: '<button class="btn go" data-x="back">Back to training</button>' }),
    phone: { title: 'Recruiting', lines: lead }, screen: 'career-recruit', pick: true, open: !!o.open && !!sel, footOpen: o.open && acts.length ? acts.join('') : undefined,
    left: part('offers', `<div class="lst">${opts.length ? schoolList(c, opts, { sel, title: plural(opts.length, 'offer'), season: next }) : sec('Offers', '<p>No offers yet.</p>')}</div>`),
    right: part('offers', `<div class="pc">${first}</div>${det}${rest}`) + part('letters', back + sec('Letters', inboxHtml(c)) + watchHtml(c, off)) + part('write', back + writeHtml(c)) + part('you', back + profileHtml(c)),
    tabs: [['offers', `Offers ${opts.length}`], ['letters', un ? `Letters ${un}` : 'Letters'], ['write', 'Write'], ['you', 'You']],
    onTab: (k) => { if (k === 'letters') { R.markRead(c); K.saveCareer(c); } },
  });
  if (page.querySelector('.bk-p.on[data-p="letters"]')) R.markRead(c);
  K.saveCareer(c);
  onPage({ click: (b) => {
    const d = b.dataset;
    if (S?.click(b)) return;
    if (d.x === 'back') { o.back?.(); return; }
    if (d.pid) { setTab('career-recruit', 'offers'); page.scrollTop = 0; again(d.pid); return; }
    if (d.x === 'list' || listClick(d.x)) { again(d.x === 'list' ? undefined : o.open); return; }
    if (d.x === 'write') { writePage(app, c, () => again(o.open)); return; }
    boardClick(app, c, d, again);
  } });
}
/** What both pages do with a school: a visit, or your word. @param {App} app @param {Career} c @param {DOMStringMap} d @param {Again} again */
function boardClick(app, c, d, again) {
  if (d.visit && V.plays(c)) { visitSchool(app, c, d.visit, again); return; }
  if (d.visit) {
    const pid = d.visit, rep = R.takeVisit(c, pid); K.saveCareer(c);
    if (!rep) { again(pid); return; }
    const lines = /** @type {{ lines?: string[] }} */ (rep).lines ?? [];
    const m = app.modal(`<h3>Visit: ${esc(prog(pid).name)}</h3>${logHtml(lines.map((/** @type {string} */ l) => ({ t: l, k: /improved|offered/.test(l) ? 'good' : '' })))}<div class="btn-row" style="margin-top:16px"><button class="btn go" data-ok="1">Back</button></div>`);
    m.onclick = (e) => { if (e.target === m || /** @type {Element} */ (e.target).closest('[data-ok]')) { app.closeModal(); again(pid); } };
  } else if (d.commit) {
    const p = prog(d.commit);
    ask(app, `<h3>Commit to ${esc(p.name)}?</h3><p>Everyone else stops recruiting you.</p>`, ['Commit', 'Not yet'], () => { R.commit(c, p.id); K.note(c, `You committed to ${stop(p.name)}`, 'good'); K.saveCareer(c); again(p.id); }, () => again(p.id));
  } else if (d.decommit) { R.decommit(c); K.note(c, 'You decommitted.', 'bad'); K.saveCareer(c); again(); }
}

/** Signing day: the offers with what you'd make of each team, where your rivals signed, and the junior colleges. @param {App} app @param {Career} c @param {Board} o @param {Again} again */
function signPage(app, c, o, again) {
  const next = c.season + 1, all = R.signingOptions(c), opts = sorted(c, all, next), near = R.jucoOptions(c), at = o.at ?? 'offers', nr = all.filter((x) => !x.walkOn).length;
  /** @type {Option[]} */ const jucos = [...(o.juco && !near.some((x) => x.pid === o.juco) ? [R.jucoPlace(c, prog(o.juco))] : []), ...near];
  const list = at === 'juco' ? jucos : opts, pick = list.find((x) => x.pid === o.open) ?? list[0], rivals = at === 'rivals', R1 = rivals ? rivalsList(c, o.open, { signed: true, mine: opts[0]?.pid }) : null;
  const btn = pick ? `<button class="btn go" data-sign="${pick.pid}">${pick.walkOn ? 'Walk on at' : 'Sign with'} ${esc(prog(pick.pid).name)}</button>` : '';
  const visit = pick && R.canVisit(c, pick.pid) ? `<button class="btn ghost" data-visit="${pick.pid}">Official visit</button>` : '';
  const com = R.ensureRecruit(c).committed, lead = com ? `Committed to ${esc(stop(prog(com).name))}` : nr ? `Pick where you ${c.grp ? 'compete' : 'run'} in college` : 'Nobody offered a scholarship, but you can walk on, or start at a junior college.';
  const school = pick ? `${schoolPage(c, pick.pid, { schol: pick.schol, walkOn: pick.walkOn, signing: true })}<div class="bt">${btn}${visit}</div>` : '<p class="muted">No offers.</p>';
  /** @type {Record<string, string>} */
  const left = {
    offers: schoolList(c, opts, { sel: pick?.pid, title: nr ? plural(nr, 'offer') : 'Your options', season: next, withYou: true }),
    juco: `${schoolList(c, jucos, { sel: pick?.pid, title: 'Junior college', season: next, find: false })}<p>Two years, then a four-year school. The ones nearest home always have a place for you.</p>${act('data-x="juco"', 'Find another junior college')}`,
  };
  const pro = o.onPro && at === 'offers' ? sec('Turn pro', `<p>${esc(proWants(c))} you now, without college.</p>`, act('data-x="pro"', 'See the contract')) : '';
  bookPage(app, {
    title: 'Signing day', crumbs: o.onBack ? act('data-x="over"', '← High school') : '', lines: `<span class="pc">${esc(fullName(c.ath))}, ${esc(c.team.name)}<br></span>${lead}`, screen: `career-signing:${at}`, navTabs: true, open: !!o.open,
    nav: [{ k: 'offers', t: 'Offers', n: nr }, { k: 'rivals', t: 'Rivals' }, { k: 'juco', t: 'Junior college' }, { k: 'you', t: 'You' }], at, onNav: (k) => { q('#scr-page')?.scrollTo(0, 0); recruitingBoard(app, c, { ...o, at: k, open: undefined }); },
    foot: at === 'you' ? '' : `<p>${rivals ? 'Press a rival to see how you compare' : 'Press a school to read about it'}</p>`, footOpen: o.open && !rivals ? btn + visit : undefined,
    left: at === 'you' ? profileHtml(c) : `<div class="lst">${R1 ? R1.list : left[at]}${pro}</div>`,
    right: at === 'you' ? sec('Letters', inboxHtml(c)) : `<div class="det on">${act('class="lk back-lst" data-x="list"', rivals ? '← All rivals' : '← All offers')}${R1 ? R1.page + (opts[0] ? ifYouPick(c, opts[0].pid) : '') : school}</div>`,
  });
  R.markRead(c); K.saveCareer(c);
  onPage({ click: (b) => {
    const d = b.dataset;
    if (d.x === 'pro') { o.onPro?.(); return; }
    if (d.x === 'over') { o.onBack?.(); return; }
    if (d.pid || d.rv) { again(d.pid ?? d.rv); q('#scr-page')?.scrollTo(0, 0); return; }
    if (d.x === 'list' || listClick(d.x)) { again(d.x === 'list' ? undefined : o.open); return; }
    if (d.x === 'juco') { schoolPick(app, { kind: 'juco', title: 'Pick a junior college', back: 'Signing day', sex: c.sex, divs: 'juco', onBack: () => again(), onPick: (p) => again(p.id, { juco: p.id, at: 'juco' }) }); return; }
    const x = [...opts, ...jucos].find((y) => y.pid === d.sign);
    if (x) { K.goToCollege(c, { progId: x.pid, schol: x.schol, walkOn: x.walkOn }); o.onSign?.(); } else boardClick(app, c, d, again);
  } });
}
/** The rivals who'd be in your conference there. @param {Career} c @param {string} pid */
function ifYouPick(c, pid) {
  const p = prog(pid), conf = conferenceOf(p), L = RV.active(c).flatMap((rv) => { const x = rv.commit ? programById(rv.commit) : null; return x && (x.conf === p.conf || x.id === pid) ? [{ rv, x }] : []; });
  return L.length ? sec(`If you pick ${esc(p.name)}`, L.map(({ rv, x }) => row(`${esc(fullName(rv.ath))}, ${esc(x.name)}`, x.id === pid ? 'You\'d be teammates' : `In the ${esc(conf.short)} too, so you'd race every year`)).join('')) : '';
}

// ---------------------------------------------------------------- the college off-season
/** @param {Career} c */
function offLead(c) {
  const best = bestOfSeason(c, c.season - 1);
  return best ? `${ordinal(best.place ?? 0)}${best.track ? ` in the ${eventIn(best.event)}` : ''} at the ${best.meet} last season` : '';
}
/** @type {[number, string][]} */
const THIRDS = [[1 / 4, 'A quarter'], [1 / 3, 'A third'], [1 / 2, 'Half'], [2 / 3, 'Two thirds'], [3 / 4, 'Three quarters']];
/** How near its facilities are to an upgrade. @param {Career} c @param {Program} p */
function fundText(c, p) {
  const f = (c.schools?.[p.id]?.bank ?? 0) / UPGRADE, near = THIRDS.find(([x]) => Math.abs(x - f) < 0.03);
  return f > 0 && f < 1 ? `${near ? near[1] : `${Math.round(f * 100)}%`} of the way to an upgrade` : '';
}
/** The team you're on, for the next year. @param {Career} c @param {Program} p @param {number} spot your place on it */
function stayHtml(c, p, spot) {
  const left = 4 - (c.colSeasons ?? 0), tf = TF.isTf(c), v = R.programCard(c, p.id, { season: c.season }), others = [...c.mates].sort((a, b) => ovr(b.a) - ovr(a.a)), gone = c.byes?.s === c.season ? c.byes.list.map((b) => b.nm) : [];
  const you = tf ? `#${spot} of ${TF.groupSpot(c, p).of} in the ${TF.groupWord(c)}` : spot === 1 ? 'The fastest on the team' : `${ordinal(spot)} on the team`, by = tf ? undefined : spot === 1 ? others[0] : others[spot - 2];
  const news = c.news.filter((t) => !/^Facilities fund|^\d+ teammates? /.test(t)), ph = PHIL[p.phil];
  return `${nameHead(p.colors[0], `Stay at ${esc(p.name)}`, `${plural(left, 'year')} left`)}
    ${fact('You', `<b>${you}</b>`, by ? `${spot === 1 ? 'Next is' : 'Behind'} ${esc(fullName(by))}` : '')}
    ${fact('Team', v.tf ? esc(v.tf.line) : `Ranked ${K.standing(c).replace(' nationally', '')}`, v.tf ? '' : `<span class="stars">${stars(clamp(Math.round((v.prestige - 40) / 11), 1, 5))}</span> prestige ${v.prestige}`)}
    ${fact('Aid', esc(scholLabel(c.schol)))}${tf ? '' : fact('Coach', `<b>${esc(coachOf(c, p))}</b>`, esc(ph.label.replace(' & ', ' and ')))}
    ${gone.length ? fact('Leaving', `${esc(names(gone))} ${isJuco(p) ? 'moved on' : 'graduated'}`) : ''}${fact('Facilities', esc(v.attrs.facilities), fundText(c, p))}
    ${isJuco(p) ? '<p>One more year, then a four-year school.</p>' : ''}
    <div class="bt"><button class="btn go" data-x="stay">Stay at ${esc(p.name)}</button></div>${news.length ? sec('Over the summer', logHtml(news.map((t) => ({ t })))) : ''}`;
}
/** @param {App} app @param {Career} c @param {{ onDone: (f: Flash) => void, open?: string, at?: string, section?: (k: string) => { left: string, right?: string, tabs?: [string, string][] }, after?: () => void }} o open: the school being read. at, section: the record book's and the seasons' pages */
export function offseasonScreen(app, c, o) {
  const p = myProg(c), portal = c.phase === 'portal' ? c.portal : null, again = (/** @type {Partial<typeof o>} */ n) => offseasonScreen(app, c, { ...o, ...n });
  if (portal) portalPage(app, c, o, again); else stayPage(app, c, p, o, again);
}
/** the sections beside it @param {Career} c @param {string} t */
const offNav = (c, t) => [{ k: 'go', t }, ...(TF.isTf(c) ? [] : [{ k: 'rivals', t: 'Rivals' }]), { k: 'book', t: 'Record book' }, { k: 'seasons', t: 'Seasons' }];
/** The rivals, the record book or the seasons, from the off-season's pages. @param {Career} c @param {Parameters<typeof offseasonScreen>[2]} o */
function offSection(c, o) {
  if (o.at === 'rivals') { const L = rivalsList(c, o.open); return { left: `<div class="lst">${L.list}</div>`, right: `<div class="det on">${act('class="lk back-lst" data-x="list"', '← All rivals')}${L.page}</div>`, tabs: undefined }; }
  return o.section?.(o.at ?? '') ?? { left: '' };
}
/** @typedef {(n: Partial<Parameters<typeof offseasonScreen>[2]>) => void} Off */

/** Stay, or see who else wants you: the schools the portal would give you, by the same rule. @param {App} app @param {Career} c @param {Program} p @param {Parameters<typeof offseasonScreen>[2]} o @param {Off} again */
function stayPage(app, c, p, o, again) {
  const tf = TF.isTf(c), spot = tf ? TF.groupSpot(c, p).spot : 1 + c.mates.filter((m) => ovr(m.a) > ovr(c.ath.a)).length, l = R.portalOffers(c), safe = spot <= TF.safeSpot(c) || c.schol === 'need' || c.schol === 'none';
  const home = !o.at || o.at === 'go', named = spot < 6, tab = tabNow('career-offseason') === 'go' ? 'go' : 'stay', title = l.length ? `${plural(l.length, 'school')} want${l.length === 1 ? 's' : ''} you` : 'No school has called', sel = named ? l.find((x) => x.pid === o.open) : undefined;
  const enter = '<button class="btn dark" data-x="portal">Enter the transfer portal</button>', note = `<p>A move means a new coach, new teammates and a new region. ${esc(p.name)} would take you back${safe ? ' on the same terms.' : `, but you're ${ordinal(spot)}, so you may lose the scholarship.`}</p>`;
  const lead = offLead(c), who = `${esc(fullName(c.ath))}, ${esc(c.team.name)}`;
  const pages = home ? {
    left: part('stay', stayHtml(c, p, spot)), tabs: /** @type {[string, string][]} */ ([['stay', 'Stay'], ['go', l.length ? plural(l.length, 'school') : 'Leave']]),
    right: part('go', sel ? `${act('data-x="list"', `← ${plural(l.length, 'school')}`)}${schoolPage(c, sel.pid, { schol: sel.schol, walkOn: sel.walkOn, season: c.season, spotOf: spotAt(c, sel.pid) })}<div class="bt">${enter}</div>`
      : `${named ? schoolList(c, l, { sel: undefined, title, season: c.season, find: false }) : sec(title, l.length ? '<p>They\'re named in the portal.</p>' : '<p>Programs make offers on your college results and ratings.</p>')}${note}<div class="bt">${enter}</div>`),
  } : offSection(c, o);
  bookPage(app, {
    ...pages, title: 'Stay or go?', lines: `<span class="pc">${who}<br></span>${esc(lead)}`, screen: home ? 'career-offseason' : `career-offseason:${o.at}`, open: !home && !!o.open, nav: offNav(c, 'Stay or go'), at: o.at ?? 'go', onNav: (k) => again({ at: k, open: undefined }), onTab: () => again({}),
    crumbs: home ? '' : `<span class="ph">${act('data-x="home"', '← Stay or go')}</span>`,
    phoneFoot: tab === 'go' && home ? enter.replace('btn dark', 'btn pale') : `<button class="btn go" data-x="stay">Stay at ${esc(p.name)}</button>`,
  });
  o.after?.(); offClick(c, o, again);
}
/** @param {Career} c @param {string} pid */
const spotAt = (c, pid) => (TF.isTf(c) ? TF.groupSpot(c, prog(pid)).spot : projectedSpot(c.ath, programRoster(c.seed, prog(pid), c.sex, c.season)));

/** In the portal: the schools that want you, one read at a time. @param {App} app @param {Career} c @param {Parameters<typeof offseasonScreen>[2]} o @param {Off} again */
function portalPage(app, c, o, again) {
  const p = myProg(c), P0 = /** @type {NonNullable<typeof c.portal>} */ (c.portal), l = P0.offers, out = K.mustMove(c), home = !o.at || o.at === 'go', x = l.find((y) => y.pid === o.open) ?? l[0], name = x ? esc(prog(x.pid).name) : '';
  const move = x ? `<button class="btn go" data-to="${x.pid}">${x.walkOn ? 'Walk on at' : 'Transfer to'} ${name}</button>` : '', back = out ? '' : `<button class="btn" data-x="return">Go back to ${esc(p.name)}</button>`;
  const lead = out ? `Your two years at ${p.name} are done. You go on as a junior, with two seasons left and your times and titles kept.` : P0.back === c.schol ? `${p.name} would still take you back.` : `${p.name} would take you back with ${scholLabel(P0.back).toLowerCase()}.`;
  const news = out && c.news.length ? sec('Over the summer', logHtml(c.news.map((t) => ({ t })))) : '';
  bookPage(app, {
    ...(home ? { left: `<div class="lst">${schoolList(c, l, { sel: x?.pid, title: l.length ? `${plural(l.length, 'school')} want${l.length === 1 ? 's' : ''} you` : 'No school has called', season: c.season, find: false })}${news}</div>`,
      right: x ? `<div class="det on">${act('class="lk back-lst" data-x="list"', '← All schools')}${schoolPage(c, x.pid, { schol: x.schol, walkOn: x.walkOn, season: c.season, spotOf: spotAt(c, x.pid) })}<div class="bt">${move}</div></div>` : '<p class="muted">Programs make offers on your college results and ratings.</p>' } : offSection(c, o)),
    title: out ? 'Where next?' : 'In the transfer portal', lines: `<span class="pc">${esc(fullName(c.ath))}, ${esc(p.name)}<br></span>${esc(lead)}`, screen: home ? 'career-portal' : `career-portal:${o.at}`, open: !!o.open, nav: offNav(c, 'The portal'), at: o.at ?? 'go', onNav: (k) => again({ at: k, open: undefined }),
    crumbs: home ? '' : `<span class="ph">${act('data-x="home"', '← The portal')}</span>`, foot: back || '<p>Press a school to read about it</p>', footOpen: home && o.open ? move : undefined,
  });
  o.after?.(); offClick(c, o, again);
}
/** @param {Career} c @param {Parameters<typeof offseasonScreen>[2]} o @param {Off} again */
function offClick(c, { onDone }, again) {
  onPage({ click: (b) => {
    const x = b.dataset.x, top = () => q('#scr-page')?.scrollTo(0, 0);
    if (x === 'stay') { K.stayInSchool(c); return onDone({ title: `Back at ${c.team.name}`, lines: [{ t: `A new season with ${stop(c.team.name)}`, k: 'good' }] }); }
    if (x === 'portal') { K.enterPortal(c); again({ open: undefined, at: undefined }); return top(); }
    if (x === 'list') return again({ open: undefined });
    if (x === 'home') return again({ at: undefined, open: undefined });
    if (b.dataset.pid || b.dataset.rv) { again({ open: b.dataset.pid ?? b.dataset.rv }); return top(); }
    if (x === 'return') { const was = c.schol; K.returnFromPortal(c); const same = c.schol === was; return onDone({ title: 'Back', lines: [{ t: same ? `${c.team.name} welcomed you back.` : `${c.team.name} took you back, minus the scholarship.`, k: same ? 'good' : 'bad' }] }); }
    if (listClick(x)) return again({});
    if (!b.dataset.to) return;
    const from = c.team.name; K.transferTo(c, b.dataset.to);
    const to = myProg(c), ph = PHIL[to.phil];
    onDone({ title: `Transferred to ${to.name}`, lines: [{ t: `From ${from} to ${to.name}: ${scholLabel(c.schol).toLowerCase()}.`, k: 'good' }, ...(TF.isTf(c) ? [] : [{ t: `Coach ${coachOf(c, to)} trains ${ph.label.toLowerCase()}: ${ph.detail}` }, { t: `New home course: ${courseName(to.home)}. ${distanceFromHome(c.region, to).label}.` }])] });
  } });
}
