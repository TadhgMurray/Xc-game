// Before the season (coach mode): the fall's meets, a home meet, and the captain, on one page. What it all is and costs: game/meetBook.js.
// On a computer the weeks, the choices for the one picked, and the home meet are side by side; a phone has them under tabs, and a week opens in
// its place. Nothing is settled until the button is pressed.

import { esc, ordinal } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { courseById, xcDist } from '../data/courses.js';
import { REGIONS } from '../game/schedule.js';
import * as D from '../game/manager.js';
import * as MB from '../game/meetBook.js';
import * as CH from '../game/chemistry.js';
import * as TM from '../game/managerTrack.js';
import { looks } from '../game/seen.js';
import { homeCourses } from '../game/homeState.js';
import { programById } from '../game/programs.js';
import { whereIs } from '../game/ownLooks.js';
import { lend, ownList } from '../game/ownStore.js';
import { canRace } from '../game/ownCheck.js';
import { okName } from '../game/okName.js';
import { courses, ours } from '../net/courses.js';
import { BIG, footBar, onPage, plural, segButtons } from './pageKit.js';
import { big, board, cols, lk, pin } from './board.js';

/** @typedef {import('./pageKit.js').App} App @typedef {import('../game/manager.js').Dynasty} Dynasty */
/** A course a home meet could be on. far: how long its race is @typedef {{ id: string, name: string, where: string, far: string, kind: 'real' | 'made' | 'shared' }} Spot */
/** What is being planned. at: the week that is open; cap: the captain picked, '' for none; all: every course shown; shared: those of everyone's that are near, once asked for
 * @typedef {{ key: string, picks: Record<string, string>, home: import('../game/meetBook.js').Host | null, at: number, cap: string, all: boolean, shared: Spot[] | null }} Plan */

/** @type {Plan | null} */ let P = null;
const starsHtml = (/** @type {number} */ n) => `<span class="mb-st" role="img" aria-label="${plural(n, 'star')}">${'★'.repeat(n)}</span>`;
/** @param {Dynasty} d */
const keyOf = (d) => `${d.seed}:${d.season}:${d.team.id}`;

/** The courses a home meet could be on. @param {Dynasty} d @returns {Spot[]} */
function spots(d) {
  const st = MB.homeSt(d), L = MB.coursesNear(st, d.tier), own = d.tier === 'hs' ? homeCourses(st, d.team.id, REGIONS[d.region] ?? REGIONS.Northeast).home : programById(d.team.id)?.home;
  const ids = own && (L.includes(own) || d.tier === 'college') ? [own, ...L.filter((x) => x !== own)] : L;
  /** @type {Spot[]} */
  const real = ids.flatMap((id) => { const c = courseById(id); return c ? [{ id, name: c.name, where: c.place ?? '', far: '', kind: /** @type {const} */ ('real') }] : []; });
  /** @param {import('../game/ownCourse.js').OwnDoc} doc @returns {Spot[]} */
  const made = (doc) => {
    if (!MB.isNear(doc, st) || !canRace(doc)) return [];
    const c = lend(doc), D1 = Number(c.dist?.hs);
    return MB.fits(d.tier, d.sex, D1) ? [{ id: c.id, name: c.name, where: whereIs(doc), far: xcDist(D1), kind: 'made' }] : [];
  };
  const seen = new Set(), out = [...ownList().flatMap((k) => made(k.doc)), ...ours().flatMap((x) => made(x.doc))];
  const now = P?.home?.c, c = now?.startsWith('own_') ? courseById(now) : null;
  if (c?.own && !out.some((x) => x.id === c.id) && !P?.shared?.some((x) => x.id === c.id)) out.unshift({ id: c.id, name: c.name, where: whereIs(c.own), far: xcDist(Number(c.dist?.hs)), kind: 'made' });
  return [...real, ...out, ...(P?.shared ?? [])].filter((x) => !seen.has(x.id) && !!seen.add(x.id));
}
/** Everyone's courses that are near enough and the right length. @param {Dynasty} d */
async function askShared(d) {
  const st = MB.homeSt(d), rows = (await Promise.all([0, 1, 2].map((page) => courses({ sort: 'popular', len: '', q: '', page })))).flatMap((r) => r.rows);
  return rows.filter((x) => !x.ours && MB.isNear(x.doc, st) && MB.fits(d.tier, d.sex, x.D)).map((x) => { const c = lend(x.doc); return /** @type {Spot} */ ({ id: c.id, name: x.name, where: `${whereIs(x.doc)}, by ${x.by}`, far: xcDist(x.D), kind: 'shared' }); });
}

/** Back from the creator: the course made or changed there is picked, if it can hold the meet. @param {App} app @param {Dynasty} d @param {() => void} back @param {Set<string>} had the courses there were */
function madeOne(app, d, back, had) {
  const doc = ownList().filter((k) => !had.has(JSON.stringify(k.doc))).sort((a, b) => b.at - a.at)[0]?.doc, st = MB.homeSt(d);
  let no = '';
  if (doc && P?.home) {
    if (!canRace(doc)) no = `${doc.name} isn't finished yet.`;
    else if (!MB.isNear(doc, st)) no = `${doc.name} is too far away for a home meet.`;
    else { const c = lend(doc); if (MB.fits(d.tier, d.sex, Number(c.dist?.hs))) P.home.c = c.id; else no = `${doc.name} is the wrong length for your team.`; }
  }
  preseason(app, d, back, true);
  if (no) app.toast(no, 5000);
}
/** Take the plan as it stands, without the page: the usual meets, and last year's home meet again. @param {Dynasty} d */
export function keepUsual(d) {
  if (!MB.canBook(d) || MB.isSet(d)) return;
  const o = D.bookCtx(d);
  MB.settle(d, MB.standing(d, o.mine), o);
}

/** @param {App} app @param {Dynasty} d @param {() => void} back where the page goes when it's done @param {boolean} [toHome] at the home meet, where a phone has tabs */
export function preseason(app, d, back, toHome = false) {
  const o = D.bookCtx(d), list = MB.offers(d, o), b = MB.bookOf(d, o.mine), weeks = MB.openWeeks(d);
  if (P?.key !== keyOf(d)) P = { key: keyOf(d), ...MB.standing(d, o.mine), at: weeks[0] ?? 2, cap: CH.captain(d)?.id ?? '', all: false, shared: null };
  const plan = P, money = MB.dollars, where = spots(d), again = () => preseason(app, d, back);
  const host = MB.hosting(d.tier, b.home?.p ?? MB.newWorth(MB.hostRating(d.tier, o.mine))), hostStars = MB.starsOf(b.home?.p ?? 10);
  const bill = MB.billOf(d, list, plan.picks, o), hs = d.tier === 'hs';
  const said = (/** @type {number} */ w) => {
    const id = plan.picks[String(w)], x = list[w]?.find((y) => y.id === id);
    if (id === 'home' && plan.home) return { t: esc(plan.home.n), s: hostStars, end: `Home${host.net < 0 ? `, ${money(-host.net)}` : ''}` };
    return x ? { t: esc(x.meet.name), s: x.stars, end: money(x.fee + x.trip) } : { t: 'Week off', s: 0, end: 'Training' };
  };
  /** @param {number} w */
  const choice = (w) => {
    const id = plan.picks[String(w)];
    const row = (/** @type {string} */ v, /** @type {string} */ t, /** @type {string} */ sub, ok = true) => `<button type="button" class="plan${v === id ? ' on' : ''}" data-pick="${v}" data-w="${w}" aria-pressed="${v === id}"${ok ? '' : ' disabled'}><b>${t}</b><small>${sub}</small></button>`;
    const meets = [...list[w]].sort((x, y) => y.p - x.p).map((x) => {
      const c = courseById(x.meet.course), at = x.mi ? `${MB.whereSaid(x.st) || 'Away'}, ${x.mi} miles` : 'at home';
      const ask = x.top ? `Asks the best ${x.top} in ${hs ? 'the region' : 'the division'}. ${x.in ? '' : `You're ${ordinal(o.rank)}.`}` : '';
      return row(x.id, `${esc(x.meet.name)} ${starsHtml(x.stars)}`, `${plural(x.meet.nTeams, 'team')}. ${esc(c?.name ?? '')}, ${at}. <span class="mb-m">${money(x.fee + x.trip)}</span>${ask ? `<br>${ask}` : ''}`, x.in);
    }).join('');
    return `<div class="dopts mb-ch">${meets}${plan.home ? row('home', `${esc(plan.home.n)} ${starsHtml(hostStars)}`, 'Your home meet') : ''}${row('train', 'Week off', 'A week of training')}</div>`;
  };
  const wide = big(), fixed = d.sched.flatMap((e) => (e.type === 'meet' && !(/** @type {{ summer?: boolean }} */ (e).summer) && !weeks.includes(e.week) ? [e] : []));
  const lines = [...weeks.map((w) => {
    const x = said(w), on = plan.at === w;
    return { w, html: `<li class="mb-w${on ? ' on' : ''}"><button type="button" data-week="${w}" aria-expanded="${on}"><span class="wk">Week ${w}</span><span class="t"><b>${x.t}</b> ${x.s ? starsHtml(x.s) : ''}</span><span class="rs">${x.end}</span></button>${on && !wide ? choice(w) : ''}</li>` };
  }), ...fixed.map((e) => ({ w: e.week, html: `<li class="mb-w fix"><span class="wk">Week ${e.week}</span><span class="t">${esc(e.meet.name)}</span></li>` }))].sort((x, y) => x.w - y.w).map((x) => x.html).join('');
  const after = (d.funds?.cash ?? 0) - bill.own + (MB.isSet(d) ? b.paid ?? 0 : 0);
  const over = !bill.ok ? bill.purse ? Math.max(0, -after) : -bill.left : 0;
  const home = bill.host ? `${bill.host > 0 ? 'The home meet brings in' : 'The home meet costs'} ${money(Math.abs(bill.host))}` : '';
  const sum = bill.purse
    ? `<div><dt>Trips</dt><dd>${money(bill.trips)}<small>${bill.trips > bill.usual ? `The school pays ${money(bill.usual)}. The rest is from your budget` : 'The school pays'}</small></dd></div>${home ? `<div><dt>At home</dt><dd>${bill.host > 0 ? '+' : '−'}${money(Math.abs(bill.host))}<small>${bill.host > 0 ? 'Into your budget' : 'From your budget'}</small></dd></div>` : ''}<div><dt>Budget</dt><dd class="${bill.ok ? '' : 'bad'}">${money(Math.max(0, after))}<small>After this</small></dd></div>`.replaceAll('The school pays', d.tier === 'pro' ? 'The club pays' : 'The school pays')
    : `<div><dt>Travel fund</dt><dd>${money(bill.fund)}${home ? `<small>${home}</small>` : ''}</dd></div><div><dt>Trips</dt><dd>${money(bill.trips)}</dd></div><div><dt>Left</dt><dd class="${bill.ok ? '' : 'bad'}">${bill.left < 0 ? '−' : ''}${money(Math.abs(bill.left))}<small>${bill.left >= 0 ? 'Goes back at the end of the season' : ''}</small></dd></div>`;
  const news = [b.news?.off.length ? `Not held this year: ${esc(b.news.off.slice(0, 4).join(', '))}.` : '', b.news?.new.length ? `New: ${esc(b.news.new.slice(0, 3).join(', '))}.` : ''].filter(Boolean).join(' ');

  // --- the home meet
  const H = plan.home, shown = plan.all ? where : where.filter((x, i) => i < 5 || x.id === H?.c || (x.kind !== 'real' && where.filter((y) => y.kind !== 'real').indexOf(x) < 3));
  const spot = (/** @type {Spot} */ x) => `<button type="button" class="plan${x.id === H?.c ? ' on' : ''}" data-spot="${x.id}" aria-pressed="${x.id === H?.c}"><b>${esc(x.name)}</b><small>${esc(x.where)}${x.far ? `, ${x.far}` : ''}${x.kind === 'real' ? '' : x.kind === 'made' ? '. Made course' : ''}</small></button>`;
  const was = b.home && b.set !== d.season ? b.home : b.home0 ?? null, held = was?.y ? `Held ${was.y === 1 ? 'once' : `${was.y} times`} so far. ` : '';
  const homePin = pin('Home meet', `<div class="dopts"><button type="button" class="plan${H ? '' : ' on'}" data-host="0" aria-pressed="${!H}"><b>No home meet</b>${was && was.last >= d.season - 1 ? '<small>Teams that came last year will look elsewhere</small>' : ''}</button><button type="button" class="plan${H ? ' on' : ''}" data-host="1" aria-pressed="${!!H}"><b>${was ? 'Hold it again' : 'Hold one'}</b><small>${held}${plural(host.n, 'team')}, ${plural(hostStars, 'star')}. Costs ${money(host.out)}, fees bring in ${money(host.in)}</small></button></div>
    ${H ? `<label class="label" for="mb-name">Name</label><input type="text" id="mb-name" maxlength="36" autocomplete="off" value="${esc(H.n)}">
    <span class="label">Week</span><div class="seg" data-hw="1">${segButtons(weeks.map((w) => [w, String(w)]), H.w)}</div>
    <span class="label">Course</span><div class="dopts">${shown.map(spot).join('')}</div>
    <div class="bd-links">${where.length > shown.length || plan.all ? lk('data-more-c="1"', plan.all ? 'Show fewer' : `All ${where.length} near here`) : ''}${plan.shared ? (plan.shared.length ? '' : '<span class="muted">No shared courses near here yet</span>') : lk('data-share="1"', 'Look in everyone\'s courses')}${lk('data-make="1"', 'Make a course')}</div>` : ''}
    <p class="muted">More teams come each year it's held, and a strong team at home draws better ones.</p>`, { part: 'home', c: 'b' });

  // --- the captain
  const cap = CH.captain(d), caps = CH.captainList(d, (a) => looks(d, a), 5);
  const one = (/** @type {string} */ v, /** @type {string} */ t, /** @type {string} */ s) => `<button type="button" class="plan${plan.cap === v ? ' on' : ''}" data-cp="${v}" aria-pressed="${plan.cap === v}"><b>${t}</b><small>${s}</small></button>`;
  const capPin = pin('Captain', `<div class="dopts">${caps.map((a) => one(a.id, esc(fullName(a)), `${TM.yrText(d, a, D.yrLabel)}. ${CH.leadWord(a)}`)).join('')}${one('', 'No captain', 'Nobody to help the freshmen along')}</div>${cap && plan.cap !== cap.id ? `<p class="muted">${esc(fullName(cap))} will take it hard.</p>` : ''}`, { part: 'cap', c: 'y' });

  const weekPin = pin('Meets', `<ul class="sched mb-list">${lines}</ul>${news ? `<p class="muted">${news}</p>` : ''}`, { part: 'meets' }), sumPin = pin('Money', `<dl class="bd-kv">${sum}</dl>`, { part: 'meets' });
  const body = wide ? cols('c-pre', [weekPin + sumPin, pin(`Week ${plan.at}`, choice(plan.at)), homePin + capPin]) : cols('c-pre', [weekPin, sumPin, homePin, capPin]);
  const top = document.querySelector('#scr-page')?.scrollTop ?? 0, same = !!document.querySelector('.mb-list');
  board(app, { crumbs: '<button class="btn ghost small" data-back="1">← Team</button>', title: 'Before the season', head: `<p class="lead">${esc(d.team.name)}, season ${d.season}</p>`, screen: 'mgr-pre', body, cls: 'mb', parts: [['meets', 'Meets'], ['home', 'Home meet'], ['cap', 'Captain']], start: !same && !toHome,
    foot: footBar(bill.ok ? `${money(bill.purse ? after : bill.left)} left` : 'Too expensive', bill.ok ? bill.purse ? 'in the budget' : 'for trips' : `${money(over)} more than there is`, `<button class="btn go" data-go="1" ${BIG}${bill.ok ? '' : ' disabled'}>${MB.isSet(d) ? 'Save the schedule' : 'Use this schedule'}</button>`) });
  const page = /** @type {HTMLElement | null} */ (document.querySelector('#scr-page'));
  if (same && page) page.scrollTop = top;

  const holdIn = (/** @type {number} */ w) => {
    if (!plan.home) return;
    if (plan.home.w !== w && plan.picks[String(plan.home.w)] === 'home') plan.picks[String(plan.home.w)] = list[plan.home.w]?.some((x) => x.def) ? 'usual' : 'train';
    plan.home.w = w; plan.picks[String(w)] = 'home';
  };
  onPage({
    change: (t) => {
      if (t.id !== 'mb-name' || !plan.home) return;
      const n = t.value.trim().slice(0, 36);
      if (n && okName(n)) plan.home.n = n; else app.toast('Pick another name.');
      again();
    },
    click: (x) => {
      const v = x.dataset;
      if (v.back) { P = null; return back(); }
      if (v.week) { plan.at = wide || plan.at !== Number(v.week) ? Number(v.week) : 0; return again(); }
      if (v.pick != null) {
        const w = Number(v.w);
        if (v.pick === 'home') holdIn(w); else { if (plan.picks[String(w)] === 'home') plan.home = null; plan.picks[String(w)] = v.pick; }
        return again();
      }
      if (v.host === '0') { if (plan.home) { plan.picks[String(plan.home.w)] = list[plan.home.w]?.some((y) => y.def) ? 'usual' : 'train'; plan.home = null; } return again(); }
      if (v.host === '1') {
        if (!plan.home) { const w = [was?.w ?? 0, 5, 3, ...weeks].find((k) => weeks.includes(k) && plan.picks[String(k)] === 'train') ?? weeks[weeks.length - 1]; plan.home = { n: was?.n ?? `${d.team.name} Invitational`, c: was && courseById(was.c) ? was.c : where[0].id, w }; holdIn(w); }
        return again();
      }
      if (v.spot && plan.home) { plan.home.c = v.spot; return again(); }
      if (v.v && x.closest('[data-hw]')) { holdIn(Number(v.v)); return again(); }
      if (v.moreC) { plan.all = !plan.all; return again(); }
      if (v.share) { void askShared(d).then((L) => { plan.shared = L; if (document.querySelector('.mb-list')) again(); }).catch(() => app.toast('There\'s no connection right now.')); return undefined; }
      if (v.make) { const had = new Set(ownList().map((k) => JSON.stringify(k.doc))); void import('./creator.js').then((m) => m.creatorHome(app, { label: 'Before the season', go: () => madeOne(app, d, back, had) })).catch((e) => app.loadFailed(e)); return undefined; }
      if (v.cp != null) { plan.cap = v.cp; return again(); }
      if (v.go) {
        if (!MB.settle(d, { picks: plan.picks, home: plan.home }, o)) return app.toast('That costs more than there is.');
        const t = plan.cap === (cap?.id ?? '') ? '' : plan.cap ? CH.nameCaptain(d, plan.cap) : CH.noCaptain(d);
        if (t) D.note(d, t, '');
        D.note(d, plan.home ? `The schedule is set, with a home meet in week ${plan.home.w}.` : 'The schedule is set.', '');
        P = null; D.saveDynasty(d); return back();
      }
      return undefined;
    },
  });
}
