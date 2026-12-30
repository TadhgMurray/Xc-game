// The pages of the sprints, jumps, throws and head coach: the week, the athletes, the assistants, entries, a championship event by
// event, the end of a year, jobs and recruiting. The rules are in js/game/tfCoach.js; the distance coach has their own (manager.js).

import { once } from './settle.js';
import { esc, ordinal, clamp, fmtTime } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { eventName, eventIn } from '../data/courses.js';
import { markOf, markText } from '../data/marks.js';
import { isMulti } from '../data/events.js';
import * as C from '../game/tfCoach.js';
import { saveDynasty } from '../game/manager.js';
import { started } from '../game/coachFall.js';
import { GROUPS } from '../game/tfGroups.js';
import { bestEver, talkRow, onJob, runnerPage, setReal } from './coachJob.js';
import { runTrial, trialNow } from '../game/timeTrial.js';
import * as MW from '../game/meetTalk.js';
import { PERS } from '../game/coaching.js';
import { persOf, thisWeek } from '../game/runnerTalk.js';
import { starsOf } from '../game/seen.js';
import { partHtml, seenHtml, starRow } from './seen.js';
import { watchEvent } from './meetWatch.js';
import { program } from '../game/tfWatch.js';
import { clockAt } from '../game/meetClock.js';
import { venueName } from '../game/track.js';
import { factsRow } from './facts.js';
import { planHtml, planClick, amount } from './tfPlan.js';
import { digestHtml, fold, wireFolds } from './digest.js';
import { ballotHtml, hallBody, onHall } from './hall.js';
import { look, looksLeft, noteOf, starsSeen } from '../game/tfScout.js';
import { onPage, panel, tableHtml, BIG, logHtml, footBar, plural, ask, q } from './pageKit.js';
import { big, board, cols, kv, line as row1, lk, pin, sections } from './board.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {import('../game/tfCoach.js').TfTeam} TfTeam */
/** @typedef {import('../game/tfCoach.js').Kid} Kid */
/** @typedef {import('../game/tfCoach.js').Row} Row */
/** @typedef {import('../game/career.js').Meet} Meet */
/** @typedef {import('../game/tfGroups.js').AnyGrp} AnyGrp */

setReal((k) => C.levelIn(k, k.ev));
const UI = { tab: 'week', unit: '', grp: '', kid: '' };
/** @param {TfTeam} d */
const save = (d) => saveDynasty(/** @type {import('./pageKit.js').Dynasty} */ (/** @type {unknown} */ (d)));
const RELAY = /** @type {Record<string, string>} */ ({ '4x100': '4×100', '4x200': '4×200', '4x400': '4×400', '4x800': '4×800', dmr: 'Distance medley', smr: 'Sprint medley' });
/** @param {number | string} ev */
const evLabel = (ev) => (isNaN(Number(ev)) ? RELAY[String(ev)] ?? String(ev) : eventName(Number(ev)));
/** A relay's time: under a minute, no 0: before it. @param {number} t */
const sec = (t) => (t < 59.995 ? t.toFixed(2) : fmtTime(t, 2));
/** @param {TfTeam} d @param {number | string} ev @param {number | null | undefined} v */
const mk = (d, ev, v) => { if (v == null) return ''; return isNaN(Number(ev)) ? sec(v) : markText(Number(ev), v, { tier: d.tier }); };
/** @param {number} n */
const stars = (n) => `<span class="num" title="${n} of 5" aria-label="${n} of 5">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span>`;
/** @param {TfTeam} d */
const people = (d) => { const F = d.sex === 'F'; if (d.tier === 'hs') return F ? 'High school girls' : 'High school boys'; return F ? 'College women' : 'College men'; };
/** @param {string[]} colors */
const dot = (colors) => `<span class="swatch" style="background:${esc(colors[0])}"></span>`;
/** @param {AnyGrp} g */
const grpName = (g) => GROUPS[g].label;
/** @param {TfTeam} d */
const mainName = (d) => (d.tier === 'college' ? 'the conference meet' : 'State');

/** what opens the cross country pages (manager.js gives it, when it loads) @type {(app: App, d: TfTeam) => void} */
let openFall = () => { /* none yet */ };
/** @param {typeof openFall} f */
export const setFall = (f) => { openFall = f; };
/** The page a coach is on. @param {App} app @param {TfTeam} d @param {Flash | null} [flash] */
export function tfTeamScreen(app, d, flash = null) {
  if (d.phase === 'jobs') return jobsPage(app, d, flash);
  if (d.phase === 'recruit') return recruitPage(app, d, flash);
  if (d.wi >= d.sched.length && !started(d)) {
    if (C.nextPart(d) === 'year-end') return yearPage(app, d, flash);
    C.startPart(d); save(d);
  }
  hub(app, d, flash);
}

// ---------------------------------------------------------------- the week
/** @param {TfTeam} d */
function when(d) { return d.part === 'fall' ? `Season ${d.season}, fall` : `Season ${d.season}, ${d.part === 'indoor' ? 'indoors' : 'outdoors'}, week ${C.current(d)?.week ?? ''}`; }
/** a section: its columns, and the tabs a phone has for it @typedef {{ c: string, cols: string[], parts?: import('./board.js').Part[] }} Sect */
/** What happened, on a paper of its own. @param {Flash} f */
const flashPin = (f) => digestHtml(f).replace('class="panel', 'class="pin');
/** Somebody to talk to this week? @param {TfTeam} d */
const talkNow = (d) => !(d.part === 'fall' && C.inXc(d)) && !!thisWeek(/** @type {any} */ (d));
/** @param {App} app @param {TfTeam} d @param {Flash | null} flash */
function hub(app, d, flash) {
  const meet = C.meetNow(d), fall = d.part === 'fall', head = d.job === 'head';
  const tabs = /** @type {[string, string][]} */ ([['week', 'This week'], ...(head ? [['staff', 'Coaches']] : []), ['kids', 'Athletes'], ['sched', 'Schedule'], ['hist', 'History']]);
  if (!tabs.some(([k]) => k === UI.tab)) UI.tab = 'week';
  const S = /** @type {Record<string, () => Sect>} */ ({ week: () => weekTab(d), staff: () => staffTab(d), kids: () => kidsTab(d), sched: () => schedTab(d), hist: () => histTab(d) })[UI.tab]();
  const skip = !meet && !fall && d.sched.slice(d.wi + 1).some((e) => e.type === 'meet');
  let label = skip ? 'Train' : 'Train this week';
  const xc = C.inXc(d);
  let go = meet ? 'meet' : 'train';
  if (xc) go = 'xc';
  if (xc) label = started(d) ? 'Back to cross country' : 'Start cross country'; else if (meet) label = 'Go to the meet'; else if (fall) label = d.tier === 'hs' ? 'Train the fall' : 'Train four weeks';
  if (flash) S.cols[S.cols.length - 1] = flashPin(flash) + S.cols[S.cols.length - 1];
  const name = esc(d.team.name), goal = `Goal: ${plural(d.goal, 'point')} at ${mainName(d)}`, tab = tabs.find(([k]) => k === UI.tab)?.[1] ?? '', nx = d.sched.slice(d.wi + 1).find((e) => e.type === 'meet'), next = meet ? `This week: ${esc(meet.name)}` : nx?.type === 'meet' ? `Next: ${esc(nx.meet.name)}, week ${nx.week}` : '';
  board(app, {
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: UI.tab === 'week' ? name : `<span class="pc">${name}</span><span class="ph">${tab}</span>`, screen: 'tf-team', keyOf: `tf-${UI.tab}`, start: !!flash,
    head: `<p class="lead pc">${esc(d.coach)}, ${C.jobWord(d.job)}<br>${people(d)}, ${plural(d.roster.length, 'athlete')}<br>${when(d)}</p><p class="lead ph">${UI.tab === 'week' ? `${when(d)}. ${goal}.<br>${next}` : `${name}, ${when(d).replace(/^S/, 's')}`}</p>`,
    nav: sections(tabs, UI.tab, { week: +!!talkNow(d) }), parts: S.parts, body: cols(S.c, S.cols),
    foot: footBar(next, goal, `<button class="btn go" data-go="${go}" ${BIG}>${label}</button>${skip ? '<button class="btn" data-go="skip">To the meet</button>' : ''}`),
  });
  wireFolds(document);
  const page = () => /** @type {HTMLElement} */ (q('#scr-page')), again = () => { const y = page().scrollTop; hub(app, d, flash); page().scrollTop = y; };
  onPage({
    click: (b) => {
      const x = b.dataset, u = unitNow(d);
      if (x.nav === 'home') return app.home();
      if (x.tab) { UI.tab = x.tab; UI.kid = ''; hub(app, d, null); page().scrollTop = 0; return; }
      if (x.unit) { UI.unit = x.unit; return again(); }
      if (x.grp) { UI.grp = UI.grp === x.grp ? '' : x.grp; return again(); }
      if (x.kid && big()) { UI.kid = x.kid; return again(); }
      if (x.self) { C.coachSelf(d, /** @type {AnyGrp} */ (x.self)); C.autoPlans(d); save(d); return again(); }
      if (x.hire) { C.hire(d, /** @type {AnyGrp} */ (UI.grp), Number(x.hire)); UI.grp = ''; save(d); return again(); }
      if (x.spot) { const [g, by] = x.spot.split(':'); if (C.setSpots(d, /** @type {AnyGrp} */ (g), Number(by))) save(d); return again(); }
      if (x.cj && onJob(app, d, b, null, () => /** @type {any} */ (null), { back: () => hub(app, d, null), save: () => save(d) })) return;
      if (x.page || x.kid) { const k = C.byId(d, x.page ?? x.kid ?? ''); if (k) runnerPage(app, d, k, { back: () => hub(app, d, null), save: () => save(d) }, { more: () => pin('What you know', kidFacts(d, k), { part: 'know' }) }); return; }
      if (x.x === 'entries' && meet) return entriesPage(app, d, meet, () => hub(app, d, null));
      const p = u && planClick(d.plans[u.k] ?? C.usual(d, u), b, () => C.usual(d, u));
      if (p && u) { d.plans[u.k] = p; save(d); return again(); }
      if (x.go === 'xc') return openFall(app, d);
      if (x.go === 'meet') return goMeet(app, d);
      if (x.go) return train(app, d, x.go === 'skip' ? 30 : 1);
    },
    input: (t) => {
      const u = unitNow(d), p = u && d.plans[u.k];
      if (t.id !== 'tf-vol' || !p) return;
      d.plans[u.k] = { ...p, vol: Number(t.value), auto: false };
      const n = q('#tf-n');
      if (n) n.textContent = amount(/** @type {import('../game/tfGroups.js').Grp} */ (u.g), d.tier, Number(t.value));
    },
    change: (t) => { if (t.id === 'tf-vol') { save(d); again(); } },
  });
}
/** @param {TfTeam} d */
function unitNow(d) { const U = C.myUnits(d); return U.find((u) => u.k === UI.unit) ?? U.at(0); }
/** @param {TfTeam} d @returns {Sect} */
function weekTab(d) {
  const meet = C.meetNow(d), fall = d.part === 'fall';
  const U = C.myUnits(d), u = unitNow(d), out = d.roster.filter((k) => k.injury), pc = (/** @type {number} */ x) => `${Math.round(clamp(x, 0, 1) * 100)}%`;
  let title = 'Training week', line = '';
  if (fall) { title = d.tier === 'hs' ? 'Fall' : `Block ${d.wi + 1} of ${d.sched.length}`; line = d.tier === 'hs' ? 'Ten weeks before the first meet.' : 'Four weeks of training.'; }
  if (C.inXc(d)) { title = 'Fall'; line = 'Cross country for the distance runners. The others train.'; }
  if (meet) { title = esc(meet.name); line = [meet.venue?.name, meet.venue?.place].filter(Boolean).map((x) => esc(String(x))).join(', '); }
  const avg = (/** @type {'fitness' | 'fatigue'} */ k) => (u ? u.kids.reduce((s, x) => s + x[k], 0) / u.kids.length : 0);
  const plan = u ? `${U.length > 1 ? `<div class="seg" style="margin:8px 0 4px">${U.map((x) => `<button class="${x.k === u.k ? 'on' : ''}" data-unit="${x.k}">${esc(x.label)}, ${x.kids.length}</button>`).join('')}</div>` : ''}
    ${planHtml({ g: /** @type {import('../game/tfGroups.js').Grp} */ (u.g), plan: d.plans[u.k] ?? C.usual(d, u), evs: [...new Set(u.kids.flatMap((k) => k.evs))].slice(0, 4), tier: d.tier, fall, fit: `<p class="wk-fit">Fit <b>${pc(avg('fitness'))}</b>, tired <b>${pc(avg('fatigue'))}</b>.</p>`, auto: 'Usual plan' })}` : `<p style="margin:6px 0 0">The coach of each group runs its week. You can take one over.</p><div class="bd-links" style="border:0;padding:0">${lk('data-tab="staff"', 'Coaches')}</div>`;
  // (the days, then what changes them put away)
  const [days, edit] = plan.split('<div class="tplan">'), talk = talkNow(d) || !fall ? talkRow(d) : '';
  const needs = `${out.map((k) => row1(esc(fullName(k)), `${plural(k.injury, 'week')} out.${k.hurt ? ` ${esc(C.hurtText(k.hurt))}` : ''}`)).join('')}${talk}`;
  const week = pin('', `<h3>${title}</h3>${line ? `<p style="margin:4px 0 0" class="muted">${line}</p>` : ''}${meet ? entryPeek(d, meet) : ''}${days}${edit ? fold('team', 'Change<span class="pc">&nbsp;the week</span>', `<div class="tplan">${edit}`) : ''}`, { part: 'week', cls: 'week-card' });
  const best = bests(d) + relayPanel(d);
  return { c: 'c-week', cols: [week, pin('Needs you', needs || '<p class="muted" style="margin:0">Nothing this week.</p>', { c: 'y', part: 'needs' }) + best], parts: [['week', 'Week'], ['needs', talkNow(d) ? 'Needs you 1' : 'Needs you'], ...(best ? [/** @type {const} */ (['best', 'Marks'])] : [])] };
}
/** @param {TfTeam} d @param {Meet} meet */
function entryPeek(d, meet) {
  const e = C.entriesNow(d, meet), n = new Set(Object.values(e).flat()).size, p = C.scored(meet) ? C.onPaper(d, meet) : null;
  return `<p style="margin:8px 0 0">${plural(n, 'athlete')} entered.${p ? ` ${plural(p.pts, 'point')} on paper, ${ordinal(p.place)} of ${p.of} as a team.` : ''}</p><div class="bd-links" style="border:0;padding:0">${lk('data-x="entries"', 'Change the entries')}</div>`;
}
/** @param {TfTeam} d */
function relayPanel(d) {
  if (!C.groupsOf(d.job).includes('spr')) return '';
  const ids = C.relayFour(d, '4x100'), rec = d.recs['4x100'], as = C.asSeen(d), t = C.relayTime(as, '4x100', ids);
  if (!t) return '';
  return pin('4×100', `${tableHtml(['Leg', 'Name', ['100', 'class="r"']], ids.map((id, i) => { const k = /** @type {Kid} */ (C.byId(d, id)), pr = markOf(100, k.prs[100] ?? null); return `<tr><td class="pl">${i + 1}</td><td>${esc(fullName(k))}</td><td class="r num">${pr == null ? `<span class="muted">about ${esc(C.legTime(d, C.byId(as, id) ?? k, 100).toFixed(1))}</span>` : esc(mk(d, 100, pr))}</td></tr>`; }).join(''), 'res')}
    <p style="margin:10px 0 0">About <b class="num">${sec(t)}</b>${rec ? `, best <b class="num">${mk(d, '4x100', rec.time)}</b>` : ''}. The handoffs cost ${C.handoffs(d, ids).toFixed(2)}.</p>`, { c: 'b', part: 'best' });
}
/** The best so far this year; before the first meet, what they came with. @param {TfTeam} d */
function bests(d) {
  const now = d.roster.some((k) => Object.keys(k.sb).length > 0), rows = d.roster.flatMap((k) => Object.entries(now ? k.sb : k.prs).flatMap(([ev, b]) => (b ? [{ k, ev, v: markOf(Number(ev), b), l: C.seenLevel(d, k, Number(ev)) }] : []))).sort((a, b) => b.l - a.l).slice(0, 6);
  return rows.length ? pin(now ? 'Best this year' : 'Best', tableHtml(['Name', 'Event', ['Mark', 'class="r"']], rows.map((r) => `<tr><td>${esc(fullName(r.k))}</td><td>${esc(evLabel(r.ev))}</td><td class="r num">${esc(mk(d, r.ev, r.v))}</td></tr>`).join(''), 'res'), { part: 'best' }) : '';
}

/** @param {App} app @param {TfTeam} d @param {number} n */
function train(app, d, n) {
  /** @type {import('../game/tfCoach.js').Line[]} */
  const lines = [];
  let k = 0;
  const fall = d.part === 'fall', was = d.roster.map(C.kidOvr);
  for (; k < n && d.wi < d.sched.length; k++) { if (k && C.meetNow(d)) break; lines.push(...C.train(d)); C.nextWeek(d); }
  const up = d.roster.map((x, i) => ({ x, by: C.kidOvr(x) - was[i] })).filter((x) => x.by > 0).sort((a, b) => b.by - a.by);
  if (up.length) lines.unshift({ t: `Better: ${up.slice(0, 4).map(({ x }) => fullName(x)).join(', ')}${up.length > 4 ? ` and ${up.length - 4} more` : ''}.`, k: 'good' });
  let title = k > 1 ? plural(k, 'week') : 'Last week';
  if (fall) title = d.tier === 'hs' ? 'Fall' : 'Four weeks';
  save(d);
  tfTeamScreen(app, d, { title, lines });
}

// ---------------------------------------------------------------- the athletes
/** @param {TfTeam} d @returns {Sect} */
function kidsTab(d) {
  const by = C.groupsOf(d.job).map((g) => ({ g, L: d.roster.filter((k) => k.g === g).sort((a, b) => C.seenLevel(d, b, b.ev) - C.seenLevel(d, a, a.ev)) })).filter((x) => x.L.length), at = big() ? C.byId(d, UI.kid) ?? by[0]?.L[0] : null;
  const list = by.map(({ g, L }, i) => pin(`${esc(grpName(g))}, ${L.length}`, tableHtml(['Name', 'Events', ['Best', 'class="r"'], ['Looks', 'title="Dark stars now, gray ones what they could be"']], L.map((k) => kidRow(d, k, k === at)).join(''), 'res bd-t ros'), { c: i % 2 ? 'b' : '' })).join('');
  return { c: at ? 'c-ros' : 'c-1', cols: at ? [list, pin(esc(fullName(at)), `${kidFacts(d, at)}<div class="bd-links">${lk(`data-page="${at.id}"`, 'Full page')}</div>`, { c: 'y', cls: 'stay' })] : [list] };
}
const YR = ['', 'Fr', 'So', 'Jr', 'Sr'];
/** What you know of one of them. @param {TfTeam} d @param {Kid} k */
function kidFacts(d, k) {
  const prs = Object.entries(k.prs).flatMap(([ev, p]) => (p ? [[esc(evLabel(ev)), esc(mk(d, ev, markOf(Number(ev), p)))]] : []));
  return `${kv([['Now', k.injury ? `<span class="bad">${esc(C.hurtText(k.hurt))}, ${plural(k.injury, 'week')}</span>` : 'Fit', YR[k.yr] ?? ''], ['Looks', seenHtml(d, k, { real: C.levelIn(k, k.ev) })], .../** @type {[string, string][]} */ (prs)])}<div class="sees">${C.ratingsOf(k).map(([l, v]) => `<div><span>${esc(l)}</span>${partHtml(d, k, v, l)}</div>`).join('')}</div>`;
}
/** @param {TfTeam} d @param {Kid} k @param {boolean} on whose note is open */
const kidRow = (d, k, on) => `<tr class="${on ? 'sel' : ''}"><td><button class="linkish" data-kid="${k.id}">${esc(fullName(k))}</button>${k.injury ? `<small class="bad">${esc(C.hurtText(k.hurt))}, ${plural(k.injury, 'week')}</small>` : ''}</td><td>${esc(k.evs.map(evLabel).join(', '))}</td><td class="r num">${esc(mk(d, k.ev, markOf(k.ev, k.prs[k.ev] ?? null)))}</td><td>${seenHtml(d, k, { real: C.levelIn(k, k.ev) })}</td></tr>`;

// ---------------------------------------------------------------- the assistants
/** @param {TfTeam} d @returns {Sect} */
function staffTab(d) {
  const G = C.groupsOf('head'), used = C.spotsUsed(d), full = used >= C.spotLimit(d), pick = /** @type {AnyGrp} */ (UI.grp), M = d.market?.[pick] ?? [];
  const rows = G.map((g) => { const h = d.staff[g], n = d.spots[g] ?? 0, self = d.focus === g;
    let who = h ? `${esc(h.name)}<br>${stars(h.lvl)}` : 'Nobody';
    if (self) who = '<b>You</b>';
    return `<tr><td><b>${esc(grpName(g))}</b><br><small class="muted">${d.roster.filter((k) => k.g === g).length} now</small></td><td>${who}<div class="btn-row" style="margin-top:6px"><button class="lk" data-grp="${g}" aria-expanded="${UI.grp === g}">${UI.grp === g ? 'Close' : 'Hire'}</button>${g === 'dist' ? '' : `<button class="lk" data-self="${g}">${self ? 'Hand over' : 'Coach it'}</button>`}</div></td>
      <td class="r"><span class="stepper"><button class="btn small" data-spot="${g}:-1" aria-label="${esc(grpName(g))}, one place fewer" ${n <= 1 ? 'disabled' : ''}>−</button><b>${n}</b><button class="btn small" data-spot="${g}:1" aria-label="${esc(grpName(g))}, one place more" ${full ? 'disabled' : ''}>+</button></span></td></tr>${UI.grp === g ? `<tr class="me"><td colspan="3">${M.length ? M.map((x, i) => `<div class="btn-row" style="align-items:center;margin:4px 0"><button class="btn small dark" data-hire="${i}">Hire</button><span><b>${esc(x.name)}</b>, ${esc(x.from)} ${stars(x.lvl)}</span></div>`).join('') : 'Nobody else this year.'}</td></tr>` : ''}`; }).join('');
  return { c: 'c-1', cols: [pin('Coaches', tableHtml(['Group', 'Coach', ['Places', 'class="r"']], `${rows}<tr><td><b>Team</b></td><td></td><td class="r"><b>${used}</b> of ${C.spotLimit(d)}</td></tr>`, 'res staff'))] };
}

// ---------------------------------------------------------------- schedule and history
/** @param {TfTeam} d @returns {Sect} */
function schedTab(d) {
  const now = C.current(d)?.week ?? 0, M = d.sched.flatMap((e) => (e.type === 'meet' ? [e] : [])), nx = M.find((e) => e.week >= now && !d.results[`${d.season}:${e.meet.key}`]);
  const L = M.map((e) => { const m = e.meet, r = d.results[`${d.season}:${m.key}`]; let end = r ? resText(d, r) : '';
    if (!r) end = e === nx ? e.week === now ? 'This week' : 'Next' : m.needs ? 'Must qualify' : '';
    return `<li class="${e === nx ? 'next' : ''}"><span class="wk"><span class="pc">Week </span>${e.week}</span><span class="t"><b>${esc(m.name)}</b><small>${esc(venueName(m))}</small></span><span class="rs">${end}</span></li>`; });
  if (!L.length) return { c: 'c-2', cols: [pin(`Season ${d.season}`, '<p class="muted" style="margin:0">No meets in the fall.</p>')] };
  const m = nx?.meet, by = nx ? nx.week - now : 0;
  return { c: 'c-sch', cols: [pin(`Season ${d.season}`, `<ul class="sched season">${L.join('')}</ul>`), m ? pin(esc(m.name), kv([['When', by ? by === 1 ? 'Next week' : `In ${by} weeks` : 'This week'], ['Where', esc(venueName(m))], m.needs && ['Who can go', 'Qualifiers only'], C.scored(m) && ['Goal', m.key === C.mainMeet(d) ? plural(d.goal, 'point') : 'Team points count']]), { c: 'y' }) : ''] };
}
/** @param {TfTeam} d @param {import('../game/tfCoach.js').Result} r */
function resText(d, r) {
  if (r.teamPlace) return `${ordinal(r.teamPlace)}, ${r.score} points${d.job === 'head' || r.own == null ? '' : ` (${r.own} yours)`}`;
  const w = r.rows.filter((x) => x.place === 1).length;
  if (w) return plural(w, 'win');
  return r.top ? esc(`${r.top.name}, ${ordinal(r.top.place)}`) : '';
}
/** @param {TfTeam} d @returns {Sect} */
function histTab(d) {
  const years = [...d.hist].reverse().map((h) => `<tr><td class="pl">${h.s}</td><td>${esc(h.team)}</td><td>${esc(h.goal)}</td><td>${h.met ? 'Yes' : 'No'}</td></tr>`).join('');
  const recs = Object.entries(d.recs).flatMap(([ev, r]) => (r ? [`<tr><td>${esc(evLabel(ev))}</td><td>${esc(r.name)}<br><small class="muted">${esc(r.meet)}, S${r.s}</small></td><td class="r num">${esc(mk(d, ev, r.time ?? r.mark))}</td></tr>`] : [])).join('');
  const best = bestEver(d);
  const jobs = d.career.map((j, i) => `<tr><td>${dot(j.colors)}${esc(j.name)}</td><td>${C.jobName(j.job)}</td><td class="r">S${j.from}${d.career[i + 1] ? `–${d.career[i + 1].from - 1}` : ' on'}</td></tr>`).join('');
  const last = d.history.slice(-14).reverse().map((r) => `<tr><td class="pl">S${r.s}</td><td>${esc(r.meet)}</td><td class="r">${resText(d, r)}</td></tr>`).join('');
  const hall = hallBody(d);
  const P = (/** @type {string} */ t, /** @type {string} */ b, /** @type {'' | 'b' | 'y'} */ c = '') => (b ? pin(t, b, { c }) : '');
  return { c: 'c-3', cols: [
    pin(esc(d.coach), `${kv([['Reputation', String(d.rep)]])}${tableHtml(['Team', 'Job', ['Seasons', 'class="r"']], jobs, 'res')}`) + P('Goals', years && tableHtml(['Season', 'Team', 'Goal', 'Met'], years, 'res')) + P('Hall of fame', hall) + P('Diary', d.log.length ? logHtml(d.log.slice(0, 14).map((l) => ({ t: l.text, k: /** @type {any} */ (l.kind) }))) : ''),
    P('Team records', recs && tableHtml(['Event', 'Name', ['Mark', 'class="r"']], recs, 'res'), 'b') + P('Best ever here', best && `<div class="frows cj-tops">${best}</div>`),
    P('Meets', last && tableHtml(['', 'Meet', ['', 'class="r"']], last, 'res'), 'y') + P('Trophies', d.trophies.length ? `<div class="trophies">${d.trophies.slice(-40).reverse().map((t) => `<span class="trophy gold"><i></i>${esc(t.label)}, S${t.s}</span>`).join('')}</div>` : '')] };
}

// ---------------------------------------------------------------- entries
/** @param {App} app @param {TfTeam} d @param {Meet} meet @param {() => void} back @param {string} [say] */
function entriesPage(app, d, meet, back, say = '') {
  const now = C.entriesNow(d, meet), evs = C.myEvents(d, meet), pts = C.scored(meet) ? C.onPaper(d, meet) : null;
  const used = /** @type {Map<string, number>} */ (new Map());
  for (const ids of Object.values(now)) for (const id of ids) used.set(id, (used.get(id) ?? 0) + 1);
  const row = (/** @type {number | string} */ ev) => {
    const leg = ev === '4x100' ? 100 : 400, key = String(ev), ids = now[key] ?? [], at = C.isRelay(ev) ? leg : Number(ev), sl = (/** @type {Kid} */ k) => C.seenLevel(d, k, at);
    const can = C.eligible(d, meet, ev).sort((a, b) => sl(b) - sl(a)), show = can.filter((k, i) => i < 6 || ids.includes(k.id));
    if (!show.length) return `<div class="ent"><b>${esc(evLabel(ev))}</b><span class="muted">${meet.needs ? 'Nobody through.' : 'Nobody.'}</span></div>`;
    const tr = trialNow(d), ran = tr && String(tr.ev) === key ? `<small class="ent-t">Wednesday: ${tr.rows.map((r) => `${esc(C.byId(d, r.id)?.last ?? '')} ${esc(mk(d, ev, r.v))}`).join(', ')}</small>` : '';
    const n0 = can.filter((k) => ids.includes(k.id) || can.indexOf(k) < ids.length + 2).slice(0, 5), test = !tr && !C.isRelay(ev) && !isMulti(Number(ev)) && n0.length > ids.length && ids.length ? `<button class="btn small ghost" data-trial="${key}|${n0.map((k) => k.id).join('+')}|${ids.length}">Try them on Wednesday</button>` : '';
    return `<div class="ent"><b>${esc(evLabel(ev))}</b><div class="chips">${show.map((k) => { const on = ids.includes(k.id), n = used.get(k.id) ?? 0; return `<button class="chip ${on ? 'on' : ''}" data-put="${key}|${k.id}" aria-pressed="${on}">${esc(`${k.first[0]}. ${k.last}`)} ${starRow(starsOf(d, k, { real: C.levelIn(k, at) }).now)}${n > 1 ? `<small>, ${n} events</small>` : ''}</button>`; }).join('')}</div>${ran}${test}</div>`;
  };
  const changed = Object.keys(d.entries).some((k) => k.startsWith(`${meet.key}:`));
  board(app, {
    crumbs: `<button class="btn ghost small" data-x="back">← ${esc(d.team.name)}</button><span class="tag">${when(d)}</span>`, title: 'Entries', head: `<p class="lead">${esc(meet.name)}. ${plural(used.size, 'athlete')}.</p>`, screen: 'tf-entries',
    body: `${say ? `<p class="${say.endsWith('Wednesday.') ? '' : 'bad'}" role="status">${esc(say)}</p>` : ''}${pin('', evs.map(row).join(''), { cls: 'paper' })}`,
    foot: footBar(pts ? plural(pts.pts, 'point') : esc(meet.name), pts ? `${ordinal(pts.place)} of ${pts.of} on paper` : '', `<button class="btn go" data-x="back" ${BIG}>Done</button>${changed ? '<button class="btn" data-x="auto">Usual entries</button>' : ''}`),
  });
  const again = (/** @type {string} */ m) => { const el = /** @type {HTMLElement} */ (q('#scr-page')), y = el.scrollTop; entriesPage(app, d, meet, back, m); el.scrollTop = m ? 0 : y; };
  onPage({ click: (b) => {
    if (b.dataset.x === 'back') return back();
    if (b.dataset.x === 'auto') { for (const k of Object.keys(d.entries)) if (k.startsWith(`${meet.key}:`)) delete d.entries[k]; save(d); return again(''); }
    if (b.dataset.trial) { const [ev, ids, n] = b.dataset.trial.split('|'), t = runTrial(/** @type {any} */ (d), ids.split('+'), Number(ev), Number(n)); save(d); return again(t ? `${C.nameOf(d, t.rows[0].id)} was best on Wednesday.` : ''); }
    if (b.dataset.put) { const [ev, id] = b.dataset.put.split('|'), no = C.toggle(d, meet, ev, id); save(d); again(no ?? ''); }
  } });
}

// ---------------------------------------------------------------- a meet
/** @param {App} app @param {TfTeam} d */
function goMeet(app, d) {
  const meet = /** @type {Meet} */ (C.meetNow(d)), lines = C.train(d), { result, lines: got, entries, kept } = C.runMeet(d), board = C.scored(/** @type {Meet} */ (C.meetNow(d))) ? d.board : null;
  C.nextWeek(d);
  const evs = board?.events ?? [];
  if (board) d.board = { ...board, events: [] }; // (each event's list is for now: the save keeps the team scores)
  save(d);
  const all = [...got, ...lines], on = () => tfTeamScreen(app, d, { title: result.meet, lines: all });
  const L = program(d, meet, kept, result.rows, entries), after = () => resultPage(app, d, result, on), all1 = () => (board && d.job === 'head' ? boardPage(app, d, { ...board, events: evs }, 1, after) : after());
  if (!L.some((x) => x.kept)) return all1();
  meetPage(app, d, meet, L, new Set(), after, all1);
}
/** A word with one of those who were in the last event (game/meetTalk.js). @param {TfTeam} d @param {MW.Words} w */
function wordCard(d, w) {
  const x = MW.wordNow(d, w);
  if (!x) return '';
  const others = x.list.length > 1 ? `<div class="chips small tk-who">${x.list.map((y) => `<button class="chip ${y.i === x.i ? 'on' : ''}" data-tkwho="${y.i}" aria-pressed="${y.i === x.i}">${esc(`${y.k.first[0]}. ${y.k.last}`)}</button>`).join('')}</div>` : '';
  return `<div class="decide tk" id="talk"><span class="label">A word with</span>${others}<p><b>${esc(fullName(x.k))}</b> <span class="muted">${esc([PERS[/** @type {keyof typeof PERS} */ (persOf(x.k))]?.label.toLowerCase(), evLabel(x.one.ev), x.one.did].filter(Boolean).join(', '))}</span></p><p class="bus-q">"${esc(x.one.q)}"</p><div class="dopts cj-says">${x.says.map((s) => `<button class="plan" data-tk="${s.k}"><b>${esc(s.say)}</b><span>${esc(s.sub)}</span></button>`).join('')}</div></div>`;
}
/** Meet day: your events by the clock, each watched or simulated. (It has been worked out: what isn't seen yet isn't told.)
 * @param {App} app @param {TfTeam} d @param {Meet} meet @param {import('../game/tfWatch.js').Item[]} L @param {Set<number>} seen @param {() => void} done @param {() => void} skipped nothing was watched @param {MW.Words} [w] @param {string} [say] */
function meetPage(app, d, meet, L, seen, done, skipped, w = MW.newWords(), say = '') {
  const word = wordCard(d, w), up = L.findIndex((_, i) => !seen.has(i)), again = () => meetPage(app, d, meet, L, seen, done, skipped, w);
  const card = (/** @type {import('../game/tfWatch.js').Item} */ x, /** @type {number} */ i) => {
    const dn = seen.has(i), relay = C.isRelay(x.ev), ids = relay ? x.rows.flatMap((r) => r.id.split('+')) : [...x.rows.map((r) => r.id), ...x.out].sort();
    const how = x.rows.map((r) => `${relay ? '' : `${esc(C.byId(d, r.id)?.last ?? '')} `}${ordinal(r.place)}, ${esc(mk(d, x.ev, r.time ?? r.mark))}${r.pr ? ' <b class="pr">PR</b>' : ''}`), out = x.out.map((id) => `${esc(C.byId(d, id)?.last ?? '')}: no mark`);
    const btns = i === up ? `${x.kept ? `<button class="btn go" data-watch="${i}">Watch</button> ` : ''}<button class="btn" data-sim="${i}">${x.kept ? 'Simulate' : 'Result'}</button>` : '';
    return `<li class="${dn ? 'done' : i === up ? 'up' : ''}"><span class="wk">${esc(clockAt(meet, d.tier, x.at))}</span><span class="t"><b>${esc(evLabel(x.ev))}</b><small>${ids.map((id) => esc(C.nameOf(d, id))).join(', ')}</small></span><span class="rs">${dn ? [...how, ...out].join('<br>') : btns}</span></li>`;
  };
  board(app, {
    crumbs: `<span class="tag">Meet day</span><span>${esc(d.team.name)}</span>`, title: esc(meet.name), head: factsRow([['Venue', venueName(meet)], ['Events', `${seen.size} of ${L.length} done`]]), screen: 'tf-meet',
    body: cols('c-week', [pin('Events', `<ul class="sched mt-races">${L.map(card).join('')}</ul>`), word || say ? pin('', `${say ? `<p role="status" style="margin:0"><b>${esc(say)}</b></p>` : ''}${word}`, { c: 'y' }) : '']),
    foot: footBar('', '', up >= 0 ? '<button class="btn ghost" data-x="rest">Simulate the rest</button>' : `<button class="btn go" data-x="finish" ${BIG}>Finish the meet</button>`),
  });
  onPage({ click: (b) => {
    const k = b.dataset.watch ?? b.dataset.sim, x = k === undefined ? undefined : L[Number(k)];
    if (x) {
      const told = () => { seen.add(Number(k)); MW.afterEvent(d, w, x, meet.key); again(); };
      if (b.dataset.watch === undefined || !x.kept) return told();
      return watchEvent(app, d, meet, x.kept, told);
    }
    if (b.dataset.tkwho && w.now) { w.now.i = Number(b.dataset.tkwho); return again(); }
    if (b.dataset.tk) { const t = MW.sayIt(d, w, b.dataset.tk); save(d); return meetPage(app, d, meet, L, seen, done, skipped, w, t ?? ''); }
    w.now = null;
    if (b.dataset.x === 'rest') { if (!seen.size) return skipped(); L.forEach((_, i) => seen.add(i)); again(); }
    if (b.dataset.x === 'finish') done();
  } });
}
/** A championship event by event, the score as it goes. @param {App} app @param {TfTeam} d @param {NonNullable<TfTeam['board']>} b @param {number} n how many are done @param {() => void} done */
function boardPage(app, d, b, n, done) {
  const ev = b.events.at(n - 1), sum = new Map(b.teams.map((t) => [t.id, 0]));
  if (!ev) return done();
  for (const e of b.events.slice(0, n)) for (const r of e.rows) if (r.teamId && sum.has(r.teamId)) sum.set(r.teamId, (sum.get(r.teamId) ?? 0) + r.pts);
  const L = b.teams.map((t) => ({ ...t, pts: sum.get(t.id) ?? 0 })).sort((x, y) => y.pts - x.pts), at = L.findIndex((t) => t.id === d.team.id), nx = b.events.at(n), who = (/** @type {string} */ id) => b.teams.find((t) => t.id === id)?.name ?? '';
  board(app, {
    crumbs: `<span class="tag">${n} of ${b.events.length} events</span>`, title: esc(b.meet), screen: 'tf-board',
    body: `${cols('c-week', [panel(esc(evLabel(ev.ev)), tableHtml(['#', 'Name', ['Mark', 'class="r"'], ['Points', 'class="r"']], ev.rows.map((r) => `<tr class="${r.teamId === d.team.id ? 'me' : ''}"><td class="pl">${r.place}</td><td>${esc(r.name)}${who(r.teamId) && who(r.teamId) !== r.name ? `<br><small class="muted">${esc(who(r.teamId))}</small>` : ''}</td><td class="r num">${esc(mk(d, ev.ev, r.time ?? r.mark))}</td><td class="r"><b>${r.pts}</b></td></tr>`).join(''), 'res')).replace('"panel"', '"pin"'), panel('Score', tableHtml(['#', 'Team', ['Points', 'class="r"']], L.filter((_, i) => i < 8 || i === at).map((t) => `<tr class="${t.id === d.team.id ? 'me' : ''}"><td class="pl">${L.indexOf(t) + 1}</td><td>${dot(t.colors)}${esc(t.name)}</td><td class="r"><b>${t.pts}</b></td></tr>`).join(''), 'res')).replace('"panel"', '"pin y"')])}`,
    foot: footBar(nx ? esc(`Next: ${C.isRelay(nx.ev) ? evLabel(nx.ev) : eventIn(Number(nx.ev))}`) : 'Final score', '', nx ? `<button class="btn go" data-x="next" ${BIG}>Next event</button><button class="btn" data-x="end">To the end</button>` : `<button class="btn go" data-x="end" ${BIG}>Results</button>`),
  });
  onPage({ sel: '[data-x]', click: (x) => { if (x.dataset.x === 'end') done(); else boardPage(app, d, b, n + 1, done); } });
}
/** @param {App} app @param {TfTeam} d @param {import('../game/tfCoach.js').Result} r @param {() => void} next */
function resultPage(app, d, r, next) {
  const order = [...new Set(r.rows.map((x) => String(x.ev)))], T = r.teamPlace ? d.board?.teams ?? [] : [], at = T.findIndex((t) => t.id === d.team.id);
  const pts = r.teamPlace != null, name = (/** @type {Row} */ x) => (C.isRelay(x.ev) ? x.id.split('+').map((id) => C.byId(d, id)?.last).filter(Boolean).join(', ') : C.nameOf(d, x.id));
  const rows = order.flatMap((ev) => r.rows.filter((x) => String(x.ev) === ev).sort((a, b) => a.place - b.place).map((x, i) => `<tr><td>${i ? '' : `<b>${esc(evLabel(x.ev))}</b>`}</td><td>${esc(name(x))}</td><td class="r num">${esc(mk(d, x.ev, x.time ?? x.mark))}${x.pr ? ' <span class="tag green">PR</span>' : ''}</td><td class="r">${ordinal(x.place)}</td>${pts ? `<td class="r"><b>${x.pts ? String(x.pts) : ''}</b></td>` : ''}</tr>`)).join('');
  const mine = tableHtml(['Event', 'Name', ['Mark', 'class="r"'], ['Place', 'class="r"'], ...(pts ? [/** @type {const} */ (['Pts', 'class="r"'])] : [])], rows, 'res');
  board(app, {
    crumbs: `<span class="tag">Season ${r.s}</span>`, title: esc(r.meet), screen: 'tf-result', head: pts ? `<p class="lead">${ordinal(Number(r.teamPlace))} of ${r.of}, ${r.score} points${d.job === 'head' ? '' : `. ${r.own} from your athletes`}.</p>` : '',
    body: cols('c-week', [pin('Your athletes', rows ? mine : '<p>Nobody entered.</p>'), T.length ? pin('Team', tableHtml(['#', 'Team', ['Points', 'class="r"']], T.filter((_, i) => i < 8 || i === at).map((t) => `<tr class="${t.id === d.team.id ? 'me' : ''}"><td class="pl">${t.place}</td><td>${dot(t.colors)}${esc(t.name)}</td><td class="r"><b>${t.pts}</b></td></tr>`).join(''), 'res'), { c: 'y' }) : '']),
    foot: footBar(esc(r.meet), '', `<button class="btn go" data-x="next" ${BIG}>Back to training</button>`),
  });
  onPage({ sel: '[data-x]', click: once(next) });
}

// ---------------------------------------------------------------- the end of a year
/** @param {App} app @param {TfTeam} d @param {Flash | null} flash */
function yearPage(app, d, flash) {
  const rev = C.review(d), main = d.history.filter((h) => h.s === d.season && h.teamPlace), tro = d.trophies.filter((t) => t.s === d.season);
  board(app, {
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: `Season ${d.season}`, head: `<p class="lead">${esc(d.team.name)}. ${plural(rev.pts, 'point')} at ${mainName(d)}, the goal was ${rev.goal}.</p>`, screen: 'tf-year',
    body: cols('c-week', [`${main.length ? pin('Meets', tableHtml(['Meet', ['', 'class="r"']], main.map((r) => `<tr><td>${esc(r.meet)}</td><td class="r">${resText(d, r)}</td></tr>`).join(''), 'res')) : ''}${bests(d)}`, `${flash ? flashPin(flash) : ''}${tro.length ? pin('Trophies', `<div class="trophies">${tro.map((t) => `<span class="trophy gold"><i></i>${esc(t.label)}</span>`).join('')}</div>`, { c: 'y' }) : ''}`]),
    foot: footBar(`Season ${d.season}`, '', `<button class="btn go" data-x="next" ${BIG}>End the season</button>`),
  });
  onPage({ click: (b) => { if (b.dataset.nav === 'home') return app.home(); if (b.dataset.x !== 'next') return; const lines = C.endYear(d); save(d); tfTeamScreen(app, d, lines.length ? { title: 'Summer', lines } : null); } });
}
/** @param {App} app @param {TfTeam} d @param {Flash | null} flash */
function jobsPage(app, d, flash) {
  const L = d.offers ?? [];
  board(app, {
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: L.length > 1 ? 'Job offers' : 'Job offer', head: `<p class="lead">You're ${d.job === 'head' ? '' : 'the '}${C.jobWord(d.job)} at ${esc(d.team.name)}.</p>`, screen: 'tf-jobs',
    body: cols('c-2', [pin(L.length > 1 ? 'Offers' : 'The offer', L.map((o, i) => row1(`${dot(o.colors)}${esc(o.name)}`, `${C.jobName(o.job)}. Strength ${o.strength}.`, lk(`data-take="${i}"`, 'Take the job'))).join('')), flash ? flashPin(flash) : '']),
    foot: footBar(esc(d.team.name), '', `<button class="btn go" data-take="-1" ${BIG}>Stay</button>`),
  });
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.take == null) return;
    const i = Number(b.dataset.take), go = () => { C.answerJob(d, i); save(d); UI.tab = 'week'; tfTeamScreen(app, d); };
    if (i < 0) return go();
    ask(app, `<h3>${esc(L[i].name)}</h3><p>You leave ${esc(d.team.name)}.</p>`, ['Take the job', 'Not yet'], go);
  } });
}
const ANSWER = { signed: '<span class="tag green">Signed</span>', gone: '<span class="tag">Elsewhere</span>' };
/** @param {App} app @param {TfTeam} d @param {Flash | null} flash */
function recruitPage(app, d, flash) {
  const G = C.groupsOf(d.job), left = C.offersLeft(d), P = d.prospects ?? [], mineG = d.job === 'head' && d.focus ? [d.focus] : G;
  const list = (/** @type {AnyGrp} */ g) => { const L = P.filter((p) => p.g === g), open = C.openIn(d, g); if (!L.length) return '';
    return pin(`${esc(grpName(g))}, ${open ? `${plural(open, 'place')} open` : 'full'}`, tableHtml(['Name', ['Best', 'class="r"'], ['Coming', 'class="r"'], ''], L.map((p) => `<tr><td><b>${esc(`${p.first} ${p.last}`)}</b><br><small class="muted">${esc(p.ev ? evLabel(p.ev) : '')} </small>${stars(starsSeen(p))}${p.seen ? `<br><small>${esc(noteOf(p))}</small>` : ''}</td><td class="r num">${esc(p.mark ? markText(p.ev, p.mark, { tier: 'hs' }) : '')}</td><td class="r">${p.state === 'open' ? `${p.want}%` : ''}</td><td class="r">${p.state === 'open' && !p.seen && looksLeft(d) ? `<button class="lk" data-look="${p.id}">Watch</button> ` : ''}${p.state === 'open' ? `<button class="btn small" data-offer="${p.id}" ${open && left > 0 ? '' : 'disabled'}>Offer</button>` : ANSWER[p.state]}</td></tr>`).join(''), 'res')); };
  const hs = d.tier === 'hs';
  board(app, {
    crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', title: hs ? 'Summer' : 'Recruiting', head: `<p class="lead">${esc(d.team.name)}, season ${d.season}.${hs ? '' : ` ${plural(Math.max(0, left), 'offer')} left.`}${d.job === 'head' && !hs ? ' Your coaches fill what you leave.' : ''}</p>`, screen: 'tf-recruit',
    body: cols('c-week', [hs ? pin('The team', staffIf(d)) : [...mineG, ...G.filter((g) => !mineG.includes(g))].map(list).join(''),
      `${flash ? flashPin(flash) : ''}${!hs && looksLeft(d) ? pin('Go and watch', `<p style="margin:0">${plural(looksLeft(d), 'look')} left. Their marks are what they are now. Watch one to see how much is left.</p><div class="bd-links">${lk('data-x="small"', 'Go to a small meet')}</div>`, { c: 'b' }) : ''}${ballotHtml(d) ? pin('Hall of fame', ballotHtml(d), { c: 'y' }) : ''}`]),
    foot: footBar(`Season ${d.season}`, '', `<button class="btn go" data-x="next" ${BIG}>Start the season</button>`),
  });
  const again = (/** @type {Flash | null} */ f) => { const el = /** @type {HTMLElement} */ (q('#scr-page')), y = el.scrollTop; recruitPage(app, d, f); el.scrollTop = y; };
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.offer) { C.offer(d, b.dataset.offer); save(d); return again(null); }
    if (b.dataset.look) { look(d, b.dataset.look); save(d); return again(null); }
    if (b.dataset.x === 'small') { const p = C.smallMeet(d); save(d); app.toast(p ? `${p.first} ${p.last}, ${evLabel(p.ev)}. Nobody else was there.` : 'Nobody new worth an offer.'); return again(null); }
    if (b.dataset.hof) { const t = onHall(d, b); if (t) { C.note(d, t, 'good'); app.toast(t); } save(d); return again(null); }
    if (b.dataset.x === 'next') { const lines = C.closeClass(d); save(d); UI.tab = 'week'; tfTeamScreen(app, d, { title: `Season ${d.season}`, lines }); }
  } });
}
/** @param {TfTeam} d */
const staffIf = (d) => tableHtml(['Group', ['Coming back', 'class="r"'], ['New', 'class="r"']], C.groupsOf(d.job).map((g) => `<tr><td>${esc(grpName(g))}</td><td class="r">${d.roster.filter((k) => k.g === g).length}</td><td class="r">${C.openIn(d, g)}</td></tr>`).join(''), 'res');
