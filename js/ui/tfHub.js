// The pages of a career in the sprints, jumps, throws or multis: the week, the fall, a meet, the end of a season and the summer after
// it. The rules are in js/game/tfCareer.js; signing day, the transfer portal and the career's last page are the runners' own (career.js).

import { once } from './settle.js';
import { esc, ordinal, clamp } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { eventIn, eventName } from '../data/courses.js';
import { isMulti, isField } from '../data/events.js';
import { isSprint } from '../data/sprints.js';
import { markOf, markText, isBetter } from '../data/marks.js';
import * as K from '../game/career.js';
import * as T from '../game/tfCareer.js';
import * as M from '../game/tfMeets.js';
import { GROUPS, FALLS, TF_LABEL, fallsFor, getTf, shownRatings } from '../game/tfGroups.js';
import { planHtml, planClick, amount } from './tfPlan.js';
import { digestHtml, wireFolds } from './digest.js';
import { weekCls } from './careerTrack.js';
import { careerSeason, careerSeasons, wireSeasons } from './seasons.js';
import { trophyCls } from './careerPanels.js';
import { $, $opt,  } from './screenTypes.js';
import { bookBand, bookPage, moreHtml, part, sec, setTab } from './logbook.js';
import { seasonPages } from './careerEnds.js';
import { ensureRecruit } from '../game/recruiting.js';
import { onPage, ask, panel, tableHtml, logHtml, plural } from './pageKit.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Career} Career */
/** @typedef {import('./screenTypes.js').Flash} Flash */
/** @typedef {import('./screenTypes.js').HistoryEntry} HistoryEntry */
/** @typedef {import('../game/tfCareer.js').TCareer} TCareer */
/** @typedef {import('../game/tfMeets.js').EvResult} EvResult */
/** What the career's own pages do for this one. @typedef {{ signing: (app: App, c: Career) => void, offseason: (app: App, c: Career) => void, over: (app: App, c: Career) => void, summary: (app: App, c: Career) => void,
 *   askRetire: (app: App, c: Career, yes: () => void) => void, askAbandon: (app: App, c: Career) => void, recruiting: (app: App, c: Career, back: () => void) => void, open: (app: App, c: Career, flash?: Flash | null) => void }} Nav */

/** Plays an event with you in it and gives back your mark; none for an event that can only be worked out.
 * @type {{ can: (ev: number) => boolean, play: (app: App, setup: ReturnType<typeof T.eventSetup>) => Promise<Omit<import('../game/tfMeets.js').EvRow, 'i' | 'place'> | null> } | null} */
let player = { can: (ev) => isField(ev) || isMulti(ev) || isSprint(ev), play: async (app, setup) => (await import('./eventPlay.js')).playCareerEvent(app, setup) };
/** @param {typeof player} p */
export const setEventPlayer = (p) => { player = p; };

/** @param {Career} c @param {number} ev @param {number | null | undefined} v */
const mk = (c, ev, v) => markText(ev, v ?? null, { tier: c.tier });
/** @param {string} s */
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
/** @param {number[]} evs */
const list = (evs) => { const n = evs.map((e, i) => (i ? eventIn(e) : eventName(e))); return n.length > 2 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n.join(' and '); };
/** @param {TCareer} c */
const partName = (c) => ({ fall: 'Fall', indoor: 'Indoors', outdoor: 'Outdoors' })[c.tf.part];

/** The page a career is on. @param {App} app @param {Career} cc @param {Flash | null | undefined} flash @param {Nav} nav */
export function tfScreen(app, cc, flash, nav) {
  if (!T.isTf(cc)) return;
  const c = cc;
  if (c.phase === 'recruit') return nav.signing(app, c);
  if (c.phase === 'offseason' || c.phase === 'portal') return nav.offseason(app, c);
  if (c.phase === 'pro-decision') return c.tier === 'college' && c.ended !== 'college' ? nav.over(app, c) : proPage(app, c, nav);
  if (c.phase === 'retire') return nav.summary(app, c);
  if (c.wi >= c.sched.length) return c.tf.part === 'fall' ? fallOver(app, c, flash, nav) : partEnd(app, c, flash, nav);
  if (c.tf.part === 'fall' && c.tier === 'hs') return fallPage(app, c, flash, nav);
  hub(app, c, flash, nav);
}

// ---------------------------------------------------------------- the book around every page
/** the section open, till there's news */
let secNow = 'week';
/** Where you are, for the head of every page. @param {TCareer} c */
function whereYou(c) {
  const wk = c.tf.part === 'fall' ? 'fall' : `${partName(c).toLowerCase()}, week\u00a0${K.current(c)?.week ?? c.sched.length}\u00a0of\u00a0${c.sched.length}`, cls = `${esc(K.classLabel(c).replace(' (college)', ''))}${c.tier === 'pro' ? ', ' : ' at '}${esc(c.team.name)}`;
  const prs = c.tf.events.slice(0, 3).flatMap((e) => { const v = markOf(e, c.tf.prs[e] ?? null); return v == null ? [] : [`${eventName(e)} ${mk(c, e, v)}`]; });
  return `<span class="pc">${cls}, ${c.ath.age}<br>Season ${c.season}, ${wk}</span><span class="ph">${cls}, ${wk}</span>${prs.length ? `<br>${esc(prs.join(', '))}` : ''}`;
}
/** The sections, the empty ones left out. @param {TCareer} c @returns {import('./logbook.js').Place[]} */
function places(c) {
  const offers = c.tier === 'hs' ? Object.keys(ensureRecruit(c).offers).length : 0;
  /** @type {(import('./logbook.js').Place | false)[]} */
  const all = [
    { k: 'week', t: c.tf.part === 'fall' ? 'This fall' : 'This week' }, c.tf.part !== 'fall' && { k: 'sched', t: 'Schedule' }, { k: 'events', t: 'Your events', sub: esc(list(c.tf.events)) },
    c.tier === 'hs' && c.year > 1 && { k: 'recruit', t: 'Recruiting', n: offers ? plural(offers, 'offer') : '' }, !!teamPanel(c) && { k: 'team', t: 'Team', sub: esc(c.tf.team?.meet ?? '') }, !!rivals(c) && { k: 'rivals', t: 'Rivals' },
    { k: 'ratings', t: 'Ratings', n: Math.round(T.tfOvr(c)), sub: 'Speed, power, technique' }, { k: 'book', t: 'Record book', sub: 'PRs and trophies' }, { k: 'seasons', t: 'Seasons', sub: 'Every result, season by season' },
  ];
  return all.flatMap((p) => (p ? [p] : []));
}
/** A section's own pages. @param {TCareer} c @param {string} k @returns {{ left: string, right?: string }} */
function sectionOf(c, k) {
  switch (k) {
    case 'more': return { left: `${moreHtml(places(c), MAIN)}<button type="button" class="r go-r" data-nav="home"><span><b>Menu</b><small>Your career is saved</small></span></button>` };
    case 'sched': return { left: panel('Schedule', schedule(c)) };
    case 'events': return { left: panel('Your events', `${eventPicker(c)}<p class="muted">Up to ${M.MAX_EVENTS[c.tier]}. Your main event is the ${esc(eventIn(c.tf.events[0]))}.</p>${coachLine(c)}`) };
    case 'team': return { left: panel(esc(c.tf.team?.meet ?? 'Team'), teamPanel(c)) };
    case 'rivals': return { left: panel('Rivals', rivals(c)) };
    case 'ratings': return { left: ratings(c) };
    case 'book': return { left: panel('Records', records(c) || '<p class="muted">None yet.</p>'), right: panel('Trophies', c.trophies.length ? `<div class="chips">${c.trophies.map((t) => `<span class="trophy ${trophyCls(t.place)}"><i></i>${esc(t.label)}, S${t.s}</span>`).join('')}</div>` : '<p class="muted">None yet.</p>') };
    default: return { left: (careerSeasons(c, (_k, label, peek, body) => panel(label, `<p class="muted">${peek}</p>${body}`)) || panel('Seasons', '<p class="muted">Your first is under way.</p>')) + more(c) };
  }
}
/** the sections along the bottom of a phone */
const MAIN = ['week', 'sched', 'events', 'recruit'];
/** The week's page, or the section that's open. @param {App} app @param {TCareer} c @param {{ html: string, foot: string }} o @param {Nav} nav @param {() => void} again */
function page(app, c, { html, foot }, nav, again) {
  const at = secNow === 'week' || secNow === 'more' || places(c).some((p) => p.k === secNow) ? secNow : 'week', log = c.log.length ? sec('Diary', logHtml(c.log.slice(0, 14).map((l) => ({ t: l.text, k: /** @type {any} */ (l.kind) })))) : '';
  secNow = at;
  bookPage(app, {
    title: esc(fullName(c.ath)), lines: whereYou(c), crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', badge: `${Math.round(T.tfOvr(c))}<small>overall</small>`, nav: places(c), main: MAIN, at, foot, screen: at === 'week' ? 'career-tf' : `career-tf:${at}`,
    ...(at === 'week' ? { left: part('week', html), right: part('now', ratings(c)) + part('log', log), tabs: /** @type {(readonly [string, string] | '')[]} */ ([['week', c.tf.part === 'fall' ? 'Fall' : 'Week'], ['now', 'Ratings'], log && ['log', 'Diary']]) } : sectionOf(c, at)),
    onNav: (k) => { if (k === 'recruit') { nav.recruiting(app, c, () => { secNow = 'week'; tfScreen(app, c, null, nav); }); return; } secNow = k; again(); },
  });
  wireFolds($('#scr-page'));
}

// ---------------------------------------------------------------- the panels beside the week
/** @param {TCareer} c */
function ratings(c) {
  const tf = T.myTf(c);
  return panel('Ratings', `<div class="ratings">${shownRatings(c.grp, c.tf.events).map((k) => { const v = Math.round(getTf(tf, k));
    return `<div class="rating"><span>${esc(TF_LABEL[k])}</span><span class="bar"><i style="width:${v}%"></i></span><span class="v">${v}</span></div>`; }).join('')}</div>`);
}
/** @param {TCareer} c */
function schedule(c) {
  const now = K.current(c)?.week ?? 99, rows = c.sched.flatMap((e) => {
    const m = K.meetOf(e);
    if (!m) return [];
    const res = /** @type {any} */ (c.results[`${c.season}:${m.key}`]), done = /** @type {{ ev: number, place: number | null }[]} */ (res?.events ?? []).filter((x) => x.place);
    const right = done.map((x) => `${ordinal(Number(x.place))} ${done.length > 1 ? short(x.ev) : ''}`.trim()).join(', ');
    return [`<li class="${weekCls(e.week, now)}"><span class="wk">W${e.week}</span><span class="t">${esc(m.name)}${m.needs ? '<small>qualifiers</small>' : ''}</span><span class="rs">${esc(right)}</span></li>`];
  });
  return rows.length ? `<ul class="sched">${rows.join('')}</ul>` : '';
}
/** @param {number} ev */
const short = (ev) => eventName(ev).replace(/ (m|jump|put|throw)$/, '');
/** @param {TCareer} c */
function records(c) {
  const evs = Object.keys(c.tf.prs).map(Number);
  if (!evs.length) return '';
  return tableHtml(['Event', ['PR', 'class="r"'], ['This year', 'class="r"'], 'Set at'], evs.map((ev) => { const p = c.tf.prs[ev];
    return p ? `<tr><td>${esc(eventName(ev))}</td><td class="r"><b>${esc(mk(c, ev, markOf(ev, p)))}</b></td><td class="r">${esc(mk(c, ev, T.seasonBest(c, ev)))}</td><td><small>${esc(p.meet)}, S${p.s}</small></td></tr>` : ''; }).join(''), 'res');
}
/** @param {TCareer} c */
function rivals(c) {
  const met = c.tf.foes.filter((f) => f.w + f.l > 0);
  if (!met.length) return '';
  return tableHtml(['Name', ['W–L', 'class="r"']], met.map((f) => `<tr><td><b>${esc(`${f.first} ${f.last}`)}</b><br><small class="muted">${esc(f.team?.name ?? '')}</small></td><td class="r num"><b>${f.w}–${f.l}</b></td></tr>`).join(''), 'res');
}
/** The last championship as a team. @param {TCareer} c */
function teamPanel(c) {
  const t = c.tf.team;
  if (t?.s !== c.season) return '';
  return tableHtml(['#', 'Team', ['Points', 'class="r"']], t.rows.slice(0, 8).map((r) => `<tr class="${r.id === c.team.id ? 'me' : ''}"><td class="pl">${r.place}</td><td><span class="swatch" style="background:${esc(r.colors[0])}"></span>${esc(r.name)}</td><td class="r"><b>${r.pts}</b></td></tr>`).join(''), 'res');
}
/** The events for the season, picked with chips. @param {TCareer} c */
function eventPicker(c) {
  const can = M.pickable(c.grp, c.tier, c.sex, c.state, c.tf.also), on = c.tf.events;
  return `<div class="chips tf-evs">${can.map((e) => `<button class="chip ${on.includes(e) ? 'on' : ''}" data-ev="${e}" aria-pressed="${on.includes(e)}">${esc(eventName(e))}</button>`).join('')}</div>`;
}
/** the event pressed last, which the coach has a word on */
let asked = 0;
/** What the coach says of the event you've just pressed, or of one you could take up. @param {TCareer} c */
function coachLine(c) {
  const on = c.tf.events, can = M.pickable(c.grp, c.tier, c.sex, c.state, c.tf.also);
  if (asked && can.includes(asked) && asked !== on[0]) return `<p style="margin:10px 0 0"><b>Coach on the ${esc(eventIn(asked))}:</b> ${esc(T.coachWord(c, asked))}</p>${on.includes(asked) ? `<div class="btn-row" style="margin-top:8px"><button class="btn small" data-main="${asked}">Make it your main event</button></div>` : ''}`;
  const e = T.coachPick(c);
  return e == null ? '' : `<p style="margin:10px 0 0"><b>Coach: try the ${esc(eventIn(e))}.</b> ${esc(T.coachWord(c, e))}</p>`;
}
/** @param {TCareer} c */
function more(c) {
  const move = T.canMove(c);
  return `${c.tier === 'pro' ? `<p>${c.tf.pay ? `Contract: $${c.tf.pay.toLocaleString('en-US')} a year.` : 'No contract.'}${c.tf.cash ? ` Earned so far: $${c.tf.cash.toLocaleString('en-US')}.` : ''}</p>` : ''}
    <div class="btn-row">${move ? '<button class="btn small" data-x="move">Change event group</button>' : ''}${c.tier === 'hs' ? '' : '<button class="btn small" data-x="retire">Retire</button>'}<button class="btn small ghost" data-x="abandon">Abandon career</button></div>
    ${move ? '' : '<p class="muted" style="margin:8px 0 0">You can change event group in the fall.</p>'}`;
}
/** The buttons every page here has. True when it was one of them. @param {App} app @param {TCareer} c @param {HTMLElement} b @param {Nav} nav @param {() => void} again */
function common(app, c, b, nav, again) {
  const d = b.dataset;
  if (d.sec === 'recruit') { nav.recruiting(app, c, () => { secNow = 'week'; tfScreen(app, c, null, nav); }); return true; }
  if (d.sec) { secNow = d.sec; again(); return true; }
  if (d.nav === 'home') { app.home(); return true; }
  if (d.x === 'move') { movePage(app, c, nav.open); return true; }
  if (d.x === 'retire') { nav.askRetire(app, c, () => nav.summary(app, c)); return true; }
  if (d.x === 'abandon') { nav.askAbandon(app, c); return true; }
  if (d.ev) {
    const ev = Number(d.ev), on = c.tf.events, next = on.includes(ev) ? on.filter((e) => e !== ev) : [...on.slice(0, M.MAX_EVENTS[c.tier] - 1), ev];
    asked = ev;
    T.setEvents(c, next); T.autoTf(c); K.saveCareer(c);
    return 'again';
  }
  if (d.main) { const ev = Number(d.main); T.setEvents(c, [ev, ...c.tf.events.filter((e) => e !== ev)]); T.autoTf(c); K.saveCareer(c); return 'again'; }
  return false;
}

// ---------------------------------------------------------------- the week
/** @param {TCareer} c */
function plan(c) {
  const now = T.projected(c), a = c.ath, pc = (/** @type {number} */ x) => `${Math.round(clamp(x, 0, 1) * 100)}%`;
  const fit = `<p class="wk-fit">Fit <b>${pc(a.fitness)}</b>, tired <b>${pc(a.fatigue)}</b>, <span class="${now.risk > 0.05 ? 'red' : ''}">injury risk <b>${(now.risk * 100).toFixed(now.risk < 0.1 ? 1 : 0)}%</b></span>.</p>`;
  return planHtml({ g: T.weekOf(c), also: c.tf.also ?? null, main: c.grp, plan: c.tf.plan, evs: c.tf.events, tier: c.tier, fall: c.tf.part === 'fall', fit, auto: "Coach's plan" });
}
/** @param {TCareer} c */
function nextLine(c) {
  const i = c.sched.findIndex((e, k) => k > c.wi && e.type === 'meet'), e = c.sched[i], m = K.meetOf(e);
  if (!m) return '';
  const evs = M.meetEvents(c, m, c.tf.events, (x) => M.evLevel(T.meIn(c), x));
  return `Next meet: ${esc(m.name)}, week ${e.week}. ${evs.length ? `${esc(list(evs))}.` : ''}`;
}
/** @param {TCareer} c @param {number} ev @param {import('../game/tfCareer.js').Meet} meet */
function entryLine(c, ev, meet) {
  const pr = markOf(ev, c.tf.prs[ev] ?? null), sb = T.seasonBest(c, ev, { indoor: !!meet.indoor });
  let r = pr == null ? '' : `PR ${mk(c, ev, pr)}`;
  if (sb != null && pr != null && isBetter(ev, pr, sb)) r += `, this year ${mk(c, ev, sb)}`;
  return `<p style="margin:6px 0 0"><b>${esc(eventName(ev))}</b>${r ? `, ${esc(r)}` : ''}</p>`;
}
/** @param {TCareer} c */
function weekCard(c) {
  if (c.tf.part === 'fall') return `<div class="week-card"><h3>Block ${c.wi + 1} of ${c.sched.length}</h3><p style="margin:4px 0 0" class="muted">Four weeks, with a test day at the end.</p>${plan(c)}</div>`;
  const w = T.thisMeet(c), hurt = c.ath.injury > 0 ? `<p class="bad">${esc(c.tf.hurt ? T.HURT[c.tf.hurt.what] ?? 'Injured' : 'Injured')}. ${plural(c.ath.injury, 'week')} to go.</p>` : '';
  if (!w?.events.length) {
    const WHY = { injured: 'You\'re out injured.', dnq: 'You didn\'t qualify.', none: 'None of your events.' };
    return `<div class="week-card"><h3>${w ? esc(w.meet.name) : 'Training week'}</h3><p style="margin:4px 0 0" class="muted">${w?.why ? `${WHY[w.why]} ` : ''}${nextLine(c)}</p>${hurt}${c.ath.injury > 0 ? '' : plan(c)}</div>`;
  }
  const cur = c.tf.cur, going = cur?.key === w.meet.key && Object.keys(cur.done).length;
  return `<div class="week-card"><h3>${esc(w.meet.name)}</h3><p style="margin:4px 0 0" class="muted">${esc(w.meet.venue?.name ?? '')}${w.meet.venue?.place ? `, ${esc(w.meet.venue.place)}` : ''}</p>
    ${w.events.map((e) => entryLine(c, e, w.meet)).join('')}${going ? '' : plan(c)}</div>`;
}
/** @param {App} app @param {TCareer} c @param {Flash | null | undefined} flash @param {Nav} nav */
function hub(app, c, flash, nav) {
  const w = c.tf.part === 'fall' ? null : T.thisMeet(c), meet = !!w?.events.length, fall = c.tf.part === 'fall';
  const more2 = !meet && !fall && c.sched.slice(c.wi + 1).some((e) => e.type === 'meet');
  let label = more2 ? 'Train' : 'Train this week';
  if (meet) label = 'Go to the meet'; else if (fall) label = 'Train four weeks';
  const again = () => { const y = $('#scr-page').scrollTop; hub(app, c, null, nav); $('#scr-page').scrollTop = y; };
  if (flash) { secNow = 'week'; setTab('career-tf', 'week'); }
  page(app, c, { html: `${flash ? digestHtml(flash) : ''}${weekCard(c)}`, foot: `<button class="btn go" data-go="${meet ? 'meet' : 'train'}">${label}</button>${more2 ? '<button class="btn" data-go="skip">To the meet</button>' : ''}` }, nav, again);
  wireSeasons((s) => careerSeason(c, s));
  onPage({
    click: (b) => {
      const d = b.dataset, own = common(app, c, b, nav, again);
      if (own) { if (own === 'again') again(); return; }
      const p = planClick(c.tf.plan, b, () => T.coachPlan(c));
      if (p) { c.tf.plan = p; K.saveCareer(c); again(); }
      else if (d.go === 'meet') startMeet(app, c, nav);
      else if (d.go === 'train') { if (fall) block(app, c, nav); else train(app, c, 1, nav); }
      else if (d.go === 'skip') train(app, c, 30, nav);
    },
    input: (t) => {
      if (t.id !== 'tf-vol') return;
      c.tf.plan = { ...c.tf.plan, vol: Number(t.value), auto: false };
      const n = $opt('#tf-n');
      if (n) n.textContent = amount(T.weekOf(c), c.tier, c.tf.plan.vol);
    },
    change: (t) => { if (t.id === 'tf-vol') { K.saveCareer(c); again(); } },
  });
}
/** Train until something needs you, a meet or an injury. @param {App} app @param {TCareer} c @param {number} n @param {Nav} nav */
function train(app, c, n, nav) {
  /** @type {import('./screenTypes.js').Line[]} */
  const lines = [];
  /** @type {import('../game/tfGroups.js').TfMod} */
  const got = {};
  let k = 0;
  for (; k < n && c.wi < c.sched.length; k++) {
    if (k && T.thisMeet(c)?.events.length) break;
    const w = T.thisMeet(c), rep = T.trainWeekTf(c);
    for (const [key, v] of /** @type {[keyof typeof got, number][]} */ (Object.entries(rep.gains))) got[key] = (got[key] ?? 0) + v;
    lines.push(...rep.lines);
    if (w) lines.push(...T.finishMeet(c));
    T.nextWeek(c); lines.push(...c.news.map((t) => ({ t, k: /** @type {const} */ ('') })));
    if (rep.hurt) { k++; break; }
  }
  lines.unshift({ t: `${cap(T.gainText(got))}.`, k: '' });
  tfScreen(app, c, { title: k > 1 ? plural(k, 'week') : 'Last week', lines }, nav);
}
/** @param {App} app @param {TCareer} c @param {Nav} nav */
function block(app, c, nav) {
  const r = T.fallBlock(c);
  tfScreen(app, c, { title: 'Test day', lines: [...r.tests.map((t) => ({ t: `${t.label}: ${t.v}${t.was && t.was !== t.v ? `, was ${t.was}` : ''}.`, k: /** @type {const} */ (''), w: 2.5 })), ...r.lines] }, nav);
}

// ---------------------------------------------------------------- the fall
/** @param {App} app @param {TCareer} c @param {Flash | null | undefined} flash @param {Nav} nav */
function fallPage(app, c, flash, nav, pick = fallsFor(c.grp, c.sex)[0]) {
  if (flash) { secNow = 'week'; setTab('career-tf', 'week'); }
  page(app, c, { html: `${flash ? digestHtml(flash) : ''}<div class="week-card"><h3>This fall</h3><div class="plan-grid">${fallsFor(c.grp, c.sex).map((k) => `<button class="plan ${k === pick ? 'on' : ''}" data-fall="${k}" aria-pressed="${k === pick}"><b>${esc(FALLS[k].label)}</b><span>${esc(FALLS[k].sub)}</span></button>`).join('')}</div></div>`, foot: '<button class="btn go" data-go="fall">Play the fall</button>' }, nav, () => fallPage(app, c, null, nav, pick));
  wireSeasons((s) => careerSeason(c, s));
  onPage({ click: (b) => {
    const own = common(app, c, b, nav, () => fallPage(app, c, null, nav, pick)), y = $('#scr-page').scrollTop;
    if (own) { if (own === 'again') { fallPage(app, c, flash, nav, pick); $('#scr-page').scrollTop = y; } return; }
    if (b.dataset.fall) { fallPage(app, c, flash, nav, b.dataset.fall); $('#scr-page').scrollTop = y; }
    if (b.dataset.go === 'fall') { const lines = T.playFall(c, pick); fallOver(app, c, { title: 'Fall', lines }, nav); }
  } });
}
/** Straight on: there's nothing to decide. @param {App} app @param {TCareer} c @param {Flash | null | undefined} flash @param {Nav} nav */
function fallOver(app, c, flash, nav) { T.startPart(c); tfScreen(app, c, flash, nav); }

// ---------------------------------------------------------------- a meet
/** @param {App} app @param {TCareer} c @param {Nav} nav */
function startMeet(app, c, nav) {
  /** @type {import('./screenTypes.js').Line[]} */
  const lines = [];
  if (!c.tf.cur) { const r = T.trainWeekTf(c); lines.push(...r.lines); T.beginMeet(c); K.saveCareer(c); }
  if (!c.tf.cur?.events.length) return endMeet(app, c, lines, nav);
  nextEvent(app, c, lines, nav);
}
/** @param {App} app @param {TCareer} c @param {import('./screenTypes.js').Line[]} lines @param {Nav} nav */
function nextEvent(app, c, lines, nav) {
  const ev = T.nextEvent(c);
  if (ev == null) return endMeet(app, c, lines, nav);
  const go = (/** @type {Omit<import('../game/tfMeets.js').EvRow, 'i' | 'place'> | null} */ given) => {
    const { res, lines: got } = T.doEvent(c, ev, given);
    K.saveCareer(c);
    resultPage(app, c, res, () => nextEvent(app, c, [...lines, ...got], nav));
  };
  if (!player?.can(ev)) return go(null);
  const P = player, meet = K.meetNow(c);
  bookBand(app, { crumbs: `<span class="tag">${esc(meet.name)}</span>`, title: esc(eventName(ev)), screen: 'career-tf-event',
    body: lines.length ? panel('So far', logHtml(lines)) : '', foot: `<button class="btn go" data-x="play">${isField(ev) || isMulti(ev) ? 'Compete' : 'Race it'}</button><button class="btn" data-x="sim">Simulate it</button>` });
  onPage({ sel: '[data-x]', click: (b) => { if (b.dataset.x === 'sim') go(null); else void P.play(app, T.eventSetup(c, ev)).then(go); } });
}
/** @param {App} app @param {TCareer} c @param {import('./screenTypes.js').Line[]} lines @param {Nav} nav */
function endMeet(app, c, lines, nav) {
  const name = K.meetNow(c).name, out = T.finishMeet(c);
  T.nextWeek(c);
  tfScreen(app, c, { title: name, lines: [...lines, ...out, ...c.news.map((t) => ({ t, k: /** @type {const} */ ('') }))] }, nav);
}
/** @param {number} ev */
const noMark = (ev) => (isField(ev) ? 'No mark' : 'Did not finish');
/** @param {number} ev */
function column(ev) { if (isMulti(ev)) return 'Points'; return isField(ev) ? 'Mark' : 'Time'; }
/** @param {App} app @param {TCareer} c @param {EvResult} res @param {() => void} next */
function resultPage(app, c, res, next) {
  const { ev, rows, who } = res, meet = K.meetNow(c), me = rows.find((r) => who[r.i]?.id === 'me'), v = markOf(ev, me ?? null), nx = T.nextEvent(c);
  const foes = new Set(c.tf.foes.map((f) => f.id)), wind = me?.wind ?? rows[0]?.wind ?? null;
  const at = rows.findIndex((r) => who[r.i]?.id === 'me'), show = rows.filter((_, i) => i < 8 || Math.abs(i - at) <= 1);
  bookBand(app, {
    crumbs: `<span class="tag">${esc(meet.name)}</span>`, title: esc(eventName(ev)), screen: 'career-tf-result',
    head: `<p class="lead">${me?.place ? `${ordinal(me.place)} of ${rows.length}, ${esc(mk(c, ev, v))}${c.tf.cur?.done[ev]?.pr ? '. PR' : ''}` : noMark(ev)}.${wind == null || isField(ev) ? '' : ` Wind ${wind < 0 ? '−' : '+'}${Math.abs(wind).toFixed(1)}.`}</p>`,
    body: `${tableHtml(['#', 'Name', [column(ev), 'class="r"']], show.map((r) => { const p = who[r.i];
      return `<tr class="${p.id === 'me' ? 'me' : ''}"><td class="pl">${r.place ?? '–'}</td><td>${esc(`${p.first} ${p.last}`)}${foes.has(p.id) ? ' <span class="tag">Rival</span>' : ''}<br><small class="muted">${esc(p.team?.name ?? '')}</small></td><td class="r num">${esc(mk(c, ev, markOf(ev, r)))}</td></tr>`; }).join(''), 'res')}`,
    foot: `<button class="btn go" data-x="next">${nx == null ? 'Back to training' : `Next: the ${esc(eventIn(nx))}`}</button>`,
  });
  onPage({ sel: '[data-x]', click: once(next) });
}

// ---------------------------------------------------------------- the end of a season
/** @param {App} app @param {TCareer} c @param {Flash | null | undefined} flash @param {Nav} nav */
function partEnd(app, c, flash, nav) {
  const next = T.nextPart(c), indoor = c.tf.part === 'indoor', rows = /** @type {HistoryEntry[]} */ (c.history.filter((h) => h.s === c.season && !!h.indoor === indoor));
  const top = `${flash ? digestHtml(flash) : ''}${teamPanel(c) ? panel(esc(c.tf.team?.meet ?? ''), teamPanel(c)) : ''}`;
  if (flash) setTab('career-tf-end', 'prog');
  const P = seasonPages(c, indoor ? 'indoor' : 'outdoor', rows, { top, line: '' });
  bookPage(app, {
    ...P, title: 'Season over', crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', lines: `${esc(fullName(c.ath))}<br>${esc(K.classLabel(c).replace(' (college)', ''))}${c.tier === 'pro' ? ', ' : ' at '}${esc(c.team.name)}<br>${indoor ? 'Indoor' : 'Outdoor'} track, season ${c.season}`, screen: 'career-tf-end',
    foot: `<button class="btn go" data-x="next">${next === 'outdoor' ? 'Outdoor season' : nextLabel(c)}</button>`,
  });
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.x !== 'next') return;
    if (next !== 'year-end') { T.startPart(c); return tfScreen(app, c, null, nav); }
    const was = { ...T.myTf(c) }, st = T.endYear(c), now = T.myTf(c);
    K.saveCareer(c);
    if (st !== 'next') return tfScreen(app, c, null, nav);
    const up = /** @type {const} */ (['vel', 'pow', 'spr', 'hold']).map((k) => /** @type {[string, number]} */ ([TF_LABEL[k], Math.round(now[k]) - Math.round(was[k])])).filter(([, d]) => d);
    tfScreen(app, c, { title: 'Over the summer', lines: [...(up.length ? [{ t: `${up.map(([l, d], i) => `${i ? l.toLowerCase() : l} ${d > 0 ? '+' : '−'}${Math.abs(d)}`).join(', ')}.`, k: /** @type {const} */ ('') }] : []), ...c.news.map((t) => ({ t, k: /** @type {const} */ ('') }))] }, nav);
  } });
}
/** @param {TCareer} c */
function nextLabel(c) {
  if (c.tier === 'hs') return c.year >= 4 ? 'Signing day' : ['', 'Sophomore year', 'Junior year', 'Senior year'][c.year];
  return c.tier === 'college' && (c.colSeasons ?? 0) >= 3 ? 'After college' : 'Next season';
}

// ---------------------------------------------------------------- after college
/** @param {App} app @param {TCareer} c @param {Nav} nav */
function proPage(app, c, nav) {
  const pay = T.payFor(c), club = K.proOffer(c).club.name, ev = c.tf.events[0];
  bookBand(app, {
    crumbs: '<button class="btn ghost small" data-x="over">← College</button>', title: 'After college', screen: 'career-tf-pro',
    head: `<p class="lead">${esc(eventName(ev))} ${esc(mk(c, ev, markOf(ev, c.tf.prs[ev] ?? null)))}.</p>`,
    body: sec(esc(club), `<p>${pay ? `$${pay.toLocaleString('en-US')} a year, looked at again each fall. You can win prize money on top.` : 'No contract. You keep competing and pay your own way, and a good year can get you one.'}</p>`), foot: `<button class="btn go" data-x="pro">${pay ? 'Sign and turn pro' : 'Keep going'}</button><button class="btn" data-x="stop">Retire</button>`,
  });
  onPage({ sel: '[data-x]', click: (b) => { if (b.dataset.x === 'over') { delete c.ended; nav.over(app, c); } else if (b.dataset.x === 'pro') { K.turnPro(c); K.saveCareer(c); tfScreen(app, c, null, nav); } else nav.askRetire(app, c, () => nav.summary(app, c)); } });
}

// ---------------------------------------------------------------- another group
/** Keep your group and take up another beside it. @param {import('../game/career.js').Career} c @param {ReturnType<typeof T.moves>} rows */
function secondRow(c, rows) {
  if (!T.isTf(c)) return '';
  const now = c.tf.also ?? '', L = rows.filter((m) => m.g !== 'dist' && (m.g === now || T.wanted(c, m)));
  return `<div><span class="label">Or stay and also do</span><div class="chips"><button class="chip ${now ? '' : 'on'}" data-second="" aria-pressed="${!now}">Nothing else</button>${L.map((m) => `<button class="chip ${m.g === now ? 'on' : ''}" data-second="${m.g}" aria-pressed="${m.g === now}">${esc(GROUPS[m.g].label)}</button>`).join('')}</div></div>`;
}
/** What you'd do in every other group today; from a distance career too. @param {App} app @param {Career} c @param {Nav['open']} open */
export function movePage(app, c, open) {
  const rows = T.moves(c), from = c.grp ?? 'dist';
  bookBand(app, {
    crumbs: '<button class="btn ghost small" data-x="back">← Back</button>', title: 'Change event group', screen: 'career-tf-move',
    head: `<p class="lead">${esc(GROUPS[from].label)} now. What you'd do today:</p>`,
    body: `<div class="plan-grid">${rows.map((m) => { const ok = T.wanted(c, m);
      return `<button class="plan" data-g="${m.g}" ${ok ? '' : 'disabled'}><b>${esc(GROUPS[m.g].label)}</b><span>${m.mark == null ? 'Your running is as you left it' : `${esc(eventName(m.ev))}, about ${esc(mk(c, m.ev, m.mark))}`}${ok ? '' : `<br>${c.tier === 'pro' ? 'Not good enough yet' : 'The coach says no'}`}</span></button>`; }).join('')}</div>${secondRow(c, rows)}`,
  });
  onPage({ click: (b) => {
    if (b.dataset.x === 'back') return open(app, c);
    if (b.dataset.second != null && T.isTf(c)) { T.setAlso(c, /** @type {any} */ (b.dataset.second) || null); return movePage(app, c, open); }
    const m = rows.find((x) => x.g === b.dataset.g);
    if (!m) return;
    ask(app, `<h3>Move to the ${esc(GROUPS[m.g].label.toLowerCase())}?</h3><p>Your marks and results stay. A new event takes about a year to learn.</p>`, ['Move', 'Not now'], () => { T.moveTo(c, m.g); open(app, c); }, () => movePage(app, c, open));
  } });
}
