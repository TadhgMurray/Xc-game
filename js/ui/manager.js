// Coach screens: setup, the program hub (week, roster, schedule, poll,
// history and coaching career), meet days, season review, job offers and recruiting.

import { once } from './settle.js';
import { esc, fmtTime, ordinal, stop, list, signPct } from '../util.js';
import { ATTRS, TACTICS } from '../sim/athlete.js';
import { courseById, courseFor, DIVISIONS, meetDistance, xcDist, eventName } from '../data/courses.js';
import { meetTimeText } from '../data/hours.js';
import { HS_TEAMS } from '../data/names.js';
import { statesLine } from '../game/regions.js';
import { hsSchool } from '../game/schools.js';
import { DIVISIONS as SCHOOL_DIVS, isJuco, programById, programTeam, facilitiesLabel, gradeLabel, climateOf } from '../game/programs.js';
import { CONFERENCES, COLLEGE_ROWS } from '../game/programs.js';
import { freshness, FOCUS, MILES } from '../game/training.js';
import { REGIONS } from '../game/schedule.js';
import * as MB from '../game/meetBook.js';
import { keepUsual, preseason } from './preseason.js';
import * as D from '../game/manager.js';
import { aheadMeet, leaveMeet } from './aheadMeet.js';
import { runRace } from './raceScreen.js';
import { animateRunner, fcText, fcMore } from './career.js';
import * as TR from './training.js';
import * as CA from '../game/carryOn.js';
import * as CO from '../game/coaching.js';
import * as CE from '../game/coachEvents.js';
import { answerRide } from '../game/busHome.js';
import { busCard } from './busHome.js';
import { didScene, onProgram, programCols, sceneCard, teamTab } from './program.js';
import { hallPanel } from './hall.js';
import { reportOf } from '../game/raceReport.js';
import { didMail, eventCard, inbox, mailCard, waiting } from './office.js';
import { hasBudget } from '../game/upgrades.js';
import { bestEver, onJob, raceRows, runnerPage, talkPage, talkRow } from './coachJob.js';
import { canTalk, rested, talkTo, thisWeek } from '../game/runnerTalk.js';
import { leadWord } from '../game/chemistry.js';
import { assistant, looks, starsOf } from '../game/seen.js';
import { partHtml, seenHtml } from './seen.js';
import { oilOn, oilRace, putOil } from '../game/oil.js';
import { bottleHtml } from './bottle.js';
import * as W from '../game/workouts.js';
import * as TUT from './tutorial.js';
import * as TM from '../game/managerTrack.js';
import * as MT from './managerTrack.js';
import { wireSeasons } from './seasons.js';
import * as HL from '../game/hsLeague.js';
import { digestHtml, fold, wireFolds } from './digest.js';
import { big, board, cols, kv, line, lk, openPart, pin, sections } from './board.js';
import { active as tutOn } from '../game/tutorial.js';
import { schoolPick } from './schoolPick.js';
import { onPage, ask, q, val, logHtml, segButtons, or, plural, BIG, footBar, tableHtml } from './pageKit.js';
import { results } from './results.js';
import { slotPicker, KEPT } from './slots.js';
import { keepCoach } from '../game/pastCoach.js';
import { runOut } from './runOut.js';
import { clubOffer, clubPicker, starter } from './proClub.js';
import { clubSay } from '../data/clubWords.js';
import { clubTeam } from '../game/proClub.js';
import { newJob, isJob } from '../game/tfCoach.js';
import { startFall, started, endFall, bringBack } from '../game/coachFall.js';
import { jobPicker, pickJob, settleJob } from './pickGroup.js';
import { tfTeamScreen, setFall } from './tfTeam.js';

/** @typedef {import('./pageKit.js').App} App */
/** @typedef {import('./pageKit.js').Dynasty} Dynasty */
/** @typedef {import('./pageKit.js').Flash} Flash */
/** @typedef {import('./pageKit.js').Line} Line */
/** @typedef {import('./managerTrack.js').Ath} Ath */
/** @typedef {import('./managerTrack.js').Meet} Meet */
/** @typedef {Meet} XMeet */
/** @typedef {import('../game/manager.js').Sched} Wk */
/** @typedef {Extract<Wk, { type: 'meet' }>} MeetWk */
/** @typedef {{ label: string, sub: string, many: string }} Pers */
/** @typedef {{ label: string, sub: string, fx: (a: Ath) => number }} Talk */
/** @typedef {[string, string, string, string, number, number, string, string, string?, string?]} School */

const { fullName, shortName } = D;
const PERS = /** @type {Record<string, Pers | undefined>} */ (CO.PERS);
const TALKS = /** @type {Record<string, Talk>} */ (CO.TALKS);
const TACT = /** @type {Record<string, { label: string }>} */ (TACTICS);
const DIVS = /** @type {Record<string, { label: string }>} */ (DIVISIONS);
const HS = /** @type {Record<string, School[]>} */ (/** @type {unknown} */ (HS_TEAMS));
// every college, Division I first (an index into this is an index into the game's own list)
const COLS = /** @type {School[]} */ (COLLEGE_ROWS);
/** @param {School} c @returns {import('../game/programs.js').Div} */
const cDiv = (c) => /** @type {import('../game/programs.js').Div} */ (c[8] ?? 'D1');
const CONFS = /** @type {Record<string, { short: string }>} */ (CONFERENCES);
const SESSIONS = /** @type {Record<string, { label: string }>} */ (W.SESSIONS);
const PHASES = /** @type {Record<string, { what: string }>} */ (W.PHASES);
/** @type {{ tab: string, grp: import('../game/coaching.js').Group, sel: Set<string>, focus: string, miles: number,
 *   sw: Record<string, string>, reps: Record<string, number>, strides: boolean, doubles: boolean, all: boolean, who: string, plans: boolean, state: boolean, nation: boolean }} who: whose note is open; plans: the plan bar is; state, nation: the whole table */
const UI = { tab: 'week', grp: 'v', sel: new Set(), focus: 'base', miles: 0, who: '', plans: false, state: false, nation: false,
  sw: { k1: '', k2: '', long: '' }, reps: { k1: 0, k2: 0 },
  strides: false, doubles: false, all: false };
const FOCI = /** @type {Record<string, { label: string }>} */ (FOCUS);

export const hasDynasty = () => !!D.loadDynasty();
/** Coach on the menu: the saved programs to pick from, or (with none) a new one. @param {App} app */
export function managerEntry(app) {
  slotPicker(app, { slots: D.dynastySlots, title: 'Coach', noun: 'coaching save', past: (raw) => { const d = D.migrateDynasty(raw); return d?.history.length ? () => keepCoach(d) : null; }, newLabel: 'New program', screen: 'mgr-slots',
    open: () => openDynasty(app), create: (back) => setup(app, back) });
}
/** Continue coaching on the menu: straight into the program coached last. @param {App} app */
export function continueDynasty(app) {
  const s = D.dynastySlots.latest();
  if (!s || !D.dynastySlots.activate(s.id)) { managerEntry(app); return; }
  openDynasty(app);
}
/** The menu's Continue is a high school's: the league, most of the wait for it, made while the menu is up, a state at a time. */
export function readyAhead() {
  if (!D.dynastySlots.latest()?.line?.startsWith('High school')) return;
  const more = HL.leagueAhead(), step = () => { if (!more()) setTimeout(step, 30); };
  step();
}
/** a team just taken over by a runner who has retired (oldSchool.js) @param {App} app @param {Dynasty} d @param {Flash} flash */
export function tookOver(app, d, flash) { UI.tab = 'week'; hub(app, d, flash); }
/** the program being coached, or an error for the menu to report (main.js) @param {App} app */
function openDynasty(app) {
  const d = D.loadDynasty();
  if (!d) throw new Error('The coaching save won\'t read');
  if (isJob(d)) { if (started(d)) openFall(app, d); else tfTeamScreen(app, d); return; }
  openOwn(app, d);
}
/** Cross country for a coach with other groups too: these pages, for the season kept in the team's save. @param {App} app @param {import('../game/tfCoach.js').TfTeam} h */
function openFall(app, h) { const x = startFall(h); if (!TABS[UI.tab] || UI.tab === 'recruit' || UI.tab === 'program') UI.tab = 'week'; openOwn(app, x); }
setFall(openFall);
/** @param {App} app @param {Dynasty} d */
function openOwn(app, d) {
  if (d.phase === 'jobs') return jobs(app, d);
  if (d.phase === 'recruit') return recruiting(app, d);
  if (d.wi >= d.sched.length) return partEnd(app, d);
  if (TM.meetNow(d)) return meetDay(app, d);
  hub(app, d);
}
/** @param {App} app @param {Dynasty} d @param {Flash} [flash] */
function partEnd(app, d, flash) {
  const h = D.hostOf(d);
  if (h) { MT.xcEnd(app, d, flash, { offseason: () => { /* (no button for it here) */ }, start: () => { const lines = endFall(h); D.saveDynasty(d); tfTeamScreen(app, h, lines.length ? { title: 'The others this fall', lines } : null); } }); return; }
  const o = { offseason: () => offseason(app, d), start: (/** @type {import('../game/manager.js').Part} */ part) => startPart(app, d, part) };
  (TM.inTrack(d) ? MT.partEnd : MT.xcEnd)(app, d, flash, o);
}
/** @param {App} app @param {Dynasty} d @param {import('../game/manager.js').Part} part */
function startPart(app, d, part) {
  TM.startPart(d, part); D.saveDynasty(d); UI.tab = 'week';
  const n = d.sched.filter((/** @type {Wk} */ x) => x.type === 'meet').length;
  hub(app, d, { title: part === 'indoor' ? 'The indoor season' : 'The outdoor season', lines: [{ t: `${n} meets. Change who runs what in Events and entries.`, k: 'good' }] });
}
/** @param {App} app @param {Dynasty} d @param {Ath[]} [grads] */
const recruiting = (app, d, grads) => MT.recruiting(app, d, grads, (flash) => { UI.tab = 'week'; hub(app, d, flash); });
/** @param {App} app @param {Dynasty} d */
const offseason = (app, d) => {
  const { grads } = D.beginOffseason(d);
  return d.phase === 'jobs' ? jobs(app, d, grads) : recruiting(app, d, grads);
};
const TIER_WORD = { hs: 'High school', college: 'College', pro: 'Pro club' };
/** A job's school in a line: academics, campus life, facilities, climate. @param {import('../game/manager.js').Offer} o */
function offerAttrs(o) {
  if (o.tier === 'hs') return `Facilities: ${facilitiesLabel(hsSchool(o.id.slice(1)).facilities).toLowerCase()}`;
  const p = programById(o.id);
  if (!p) return '';
  return `Academics ${gradeLabel(p.acad).toLowerCase()}, campus life ${gradeLabel(p.life).toLowerCase()}, facilities ${facilitiesLabel(p.facilities).toLowerCase()}. ${climateOf(p)}.`;
}
/** @param {Dynasty} d @param {import('../game/manager.js').Offer} o @param {number} i */
function offerCard(d, o, i) {
  const div = o.tier === 'college' ? SCHOOL_DIVS[o.div ?? 'D1'].short : '';
  const where = o.tier === 'hs' ? `${o.region}, high school` : `${o.conf && Object.hasOwn(CONFS, o.conf) ? CONFS[o.conf].short : o.region}, ${div}`;
  if (o.tier === 'pro') return clubOffer(o, i, d.tier !== 'pro');
  if (o.job === 'head') return `<button class="plan" data-job="${i}" style="min-height:96px;border-left:10px solid ${o.colors[0]}"><b>${esc(o.name)}</b><span>${esc(where)}</span><span class="tag green">Head coach, track and field</span></button>`;
  const step = o.tier === 'college' && d.tier === 'hs' ? '<span class="tag green">Step up to college</span>' : '';
  return `<button class="plan" data-job="${i}" style="min-height:96px;border-left:10px solid ${o.colors[0]}"><b>${esc(o.name)}</b><span>${esc(where)}, prestige ${o.prestige}</span><span class="muted" style="font-size:14px">${esc(offerAttrs(o))}</span> ${step}</button>`;
}
/**
 * The job market between seasons: offers from other programs, or the sack.
 * @param {App} app @param {Dynasty} d @param {Ath[]} [grads]
 */
function jobs(app, d, grads) {
  const J = d.jobs;
  if (!J) return recruiting(app, d, grads);
  const last = d.hist?.at(-1), by = d.rep - J.was, moved = by ? ` (${by > 0 ? '+' : '−'}${Math.abs(by)})` : '';
  const verdict = J.fired ? `<p class="lead"><b>${esc(d.team.name)} let you go.</b> Pick your next job.</p>`
    : '';
  const season = last ? `Season ${last.s}: ${ranked(last)}, goal ${last.met ? 'met' : 'missed'}. ` : '';
  board(app, {
    crumbs: `<button class="btn ghost small" data-nav="home">← Menu</button><span class="tag">Off-season ${d.season}</span>`,
    title: J.fired ? 'Let go' : 'Job offers', head: `${verdict}<p>${esc(season)}Your reputation ${d.rep}${moved}.</p>`, screen: 'mgr-jobs',
    body: cols('c-week', [pin('Offers', `<div class="offers">${J.offers.map((o, i) => offerCard(d, o, i)).join('')}</div>`), MT.schoolPanel(d, true).replace('class="panel"', 'class="pin y"')]),
    foot: J.fired ? '' : footBar('', '', `<button class="btn go" data-stay="1" ${BIG}>Stay at ${esc(d.team.name)}</button>`),
  });
  onPage({ click: (b) => {
    if (b.dataset.nav === 'home') return app.home();
    if (b.dataset.stay) { D.stayPut(d); return recruiting(app, d, grads); }
    const i = b.dataset.job;
    if (i === undefined) return;
    const o = J.offers[+i];
    if (o.job === 'head') return ask(app, `<h3>Head coach at ${esc(o.name)}?</h3><p>The whole track team, every event. You leave ${esc(d.team.name)} and its runners behind. Your trophies and seasons go with you.</p>`, ['Take the job', 'Not yet'], () => { const t = D.takeHead(d, +i); if (t) tfTeamScreen(app, t); });
    ask(app, `<h3>Take the job at ${esc(o.name)}?</h3><p>${esc(TIER_WORD[o.tier])}, prestige ${o.prestige}. You leave ${esc(d.team.name)} and its runners behind. Your trophies and records go with you.</p>`, ['Take the job', 'Not yet'], () => {
      D.takeJob(d, +i);
      app.toast(`Welcome to ${stop(d.team.name)}`);
      recruiting(app, d);
    });
  } });
}
/** @param {App} app @param {Dynasty} d @param {Line[]} [lines0] */
function meetDay(app, d, lines0 = []) {
  MT.meetDay(app, d, { lines0, done: (lines, st) => {
    const title = or(d.history[d.history.length - 1]?.meet, 'Meet');
    if (st === 'season-end') return partEnd(app, d, { title, lines });
    UI.tab = 'week'; hub(app, d, { title, lines });
  } });
}
/** @param {App} app @param {Dynasty} d @param {Flash} flash @param {{ raced?: boolean, watched?: boolean, st?: string }} [o] st: the week already moved on (to this) */
function next(app, d, flash, { raced = false, watched = false, st = '' } = {}) {
  if (!st) { st = D.nextWeek(d); D.saveDynasty(d); }
  if (st === 'season-end') return partEnd(app, d, raced ? flash : undefined);
  if (watched) UI.tab = 'week';
  hub(app, d, flash);
}

/** @param {{ colors: string[] }} t @param {number} h */
const sw = (t, h) => `<span class="swatch" style="width:8px;height:${h}px;background:${t.colors[0]};border-color:${t.colors[1]}"></span>`;

// ---------------------------------------------------------------- setup
/** @typedef {{ tier: 'hs' | 'college' | 'pro', club?: number, sex: 'M' | 'F', region: string, school: number, college: number, build: keyof typeof D.BUILDS, coach: string, job?: string }} Setup job: which groups you coach (pickGroup.js) */
const michigan = () => Math.max(0, COLS.findIndex((c) => c[0] === 'Michigan'));
/** @param {Setup} st @param {(c: School) => number} cPr */
function schoolPicker(st, cPr) {
  if (st.tier === 'pro') return clubPicker(st.club ?? 0);
  if (st.tier === 'hs') {
    const h = hsSchool(HS[st.region][st.school][1]);
    return `<div class="full"><label class="label" for="m-region">Region</label><select id="m-region">${Object.keys(REGIONS).map((r) => `<option value="${r}" ${r === st.region ? 'selected' : ''}>${r}</option>`).join('')}</select>
        <div class="muted" style="font-size:14px;margin-top:6px">${esc(statesLine(st.region))}</div></div>
      <div class="full"><label class="label" for="m-school">School</label><select id="m-school">${HS[st.region].map((s, i) => `<option value="${i}" ${i === st.school ? 'selected' : ''}>${esc(s[0])}</option>`).join('')}</select>
        <div class="muted" style="font-size:14px;margin-top:6px">Facilities: ${facilitiesLabel(h.facilities).toLowerCase()}${h.facilities >= 3 ? ' (fewer injuries)' : ''}.</div></div>`;
  }
  const own = COLS[st.college], p = programById(`c${own[1]}`);
  const about = p ? `Academics ${gradeLabel(p.acad).toLowerCase()} (${p.acad}), campus life ${gradeLabel(p.life).toLowerCase()} (${p.life}), facilities ${facilitiesLabel(p.facilities).toLowerCase()}. ${climateOf(p)}. ${SCHOOL_DIVS[p.div].aid}.${isJuco(p) ? ' Everyone leaves after two years, so you recruit a new half of the team every year.' : ''}` : '';
  return `<div class="full"><span class="label">College</span><div class="pk-own"><b>${esc(own[0])}</b><span class="muted">${esc(CONFS[own[7]].short)}, ${esc(p ? SCHOOL_DIVS[p.div].short : '')}, prestige ${cPr(own)}</span><button class="btn small" id="m-find">Change college</button></div>
      <div class="muted" style="font-size:14px;margin-top:6px">${esc(about)}</div></div>`;
}
/** @param {App} app @param {Setup} st @param {import('../game/tfCoach.js').Job} job */
function startJob(app, st, job) {
  const h = HS[st.region][st.school], c = COLS[st.college], p = st.tier === 'college' ? programById(`c${c[1]}`) : undefined;
  const team = p ? programTeam(p, st.sex) : { id: `h${h[1]}`, name: h[0], short: h[1], colors: [h[2], h[3]], region: st.region, kitStyle: /** @type {const} */ ('sash') };
  const d = newJob({ job, tier: st.tier === 'hs' ? 'hs' : 'college', sex: st.sex, region: p?.region ?? st.region, team, coach: st.coach });
  D.saveDynasty(/** @type {Dynasty} */ (/** @type {unknown} */ (d)));
  tfTeamScreen(app, d);
}
/** @param {App} app @param {Setup} st @param {string} backLabel where the back button goes */
function setupPage(app, st, backLabel) {
  const isHS = st.tier === 'hs', F = st.sex === 'F', club = st.tier === 'pro' ? clubTeam(`p${starter(st.club ?? 0)[1]}`) : null;
  const cPr = (/** @type {School} */ c) => c[F ? 5 : 4];
  if (!cPr(COLS[st.college])) st.college = michigan(); // (a school with no team of this sex)
  const pickT = isHS ? HS[st.region][st.school] : COLS[st.college];
  const team = club ?? { name: pickT[0], short: pickT[1], colors: [pickT[2], pickT[3]], kitStyle: isHS ? /** @type {const} */ ('sash') : /** @type {const} */ ('stripe') };
  let div = F ? 'colW' : 'colM';
  if (isHS) div = F ? 'hsG' : 'hsB';
  const builds = Object.entries(D.BUILDS).map(([k, b]) => `<button class="plan ${st.build === k ? 'on' : ''}" data-build="${k}"><b>${b.label}</b><span>${b.sub}</span></button>`).join('');
  const under = club ? `Pro club, ${F ? 'women' : 'men'}` : `${isHS ? `${esc(st.region)}, ` : `${esc(CONFS[pickT[7]].short)}, ${esc(SCHOOL_DIVS[cDiv(pickT)].short)} `}${esc(DIVS[div].label)}`;
  board(app, {
    crumbs: `<button class="btn ghost small" data-nav="home">← ${backLabel}</button>`, title: club ? 'Take over a club' : 'Take over a program', screen: 'mgr-setup',
    body: cols('c-week', [pin('', `<div class="form-grid">
      <div><span class="label">Level</span><div class="seg" data-k="tier">${segButtons([['hs', 'High school'], ['college', 'College'], ['pro', 'Pro club']], st.tier)}</div></div>
      <div><span class="label">Team</span><div class="seg" data-k="sex">${segButtons([['M', isHS ? 'Boys' : 'Men'], ['F', isHS ? 'Girls' : 'Women']], st.sex)}</div></div>
      ${schoolPicker(st, cPr)}
      <div class="full"><label class="label" for="m-coach">Your name</label><input type="text" id="m-coach" value="${esc(st.coach)}" maxlength="24"></div></div>`)
      + (club ? '' : pin('', `<div style="display:grid;gap:18px">${jobPicker(/** @type {any} */ (st))}${(st.job ?? 'dist') === 'dist' ? `<div><span class="label">Program</span><div class="plan-grid">${builds}</div></div>` : ''}</div>`)),
    pin('', `<div class="bd-kit" style="background:${team.colors[0]}"><div><b>${esc(team.name)}</b>${under}</div><div><canvas id="m-prev"></canvas></div></div>`)]),
    foot: footBar('', '', '<button class="btn go" id="m-go">Take the job</button>'),
  });
  const look = { skin: '#b57a50', hair: '#2e211a', hairStyle: F ? 'pony' : 'short', height: F ? 1.66 : 1.78, shoe: '#ffffff', sock: '#ffffff' };
  animateRunner(/** @type {HTMLCanvasElement} */ (q('#m-prev')), () => ({ look }), () => team, team.colors[0]);
}
/** the new program form; its back button goes to `back` (none: the menu) @param {App} app @param {() => void} [back] */
function setup(app, back) {
  /** @type {Setup} */
  const st = { tier: 'hs', sex: 'M', region: 'Northeast', school: 0, college: michigan(), build: 'contender', coach: 'Coach Reyes' };
  const render = () => setupPage(app, st, back ? 'Saved programs' : 'Menu');
  const sync = () => { st.coach = val('#m-coach').trim() || st.coach; };
  // (the page and its buttons: the college picker has the page to itself while it's up)
  const open = () => { render(); listen(); };
  const listen = () => onPage({
    change: (t) => { sync(); if (t.id === 'm-club') { st.club = +t.value; render(); }
      if (t.id === 'm-school') { st.school = +t.value; render(); }
      if (t.id === 'm-region' && Object.hasOwn(HS, t.value)) { st.region = t.value; st.school = 0; render(); } },
    click: (b) => {
      if (b.dataset.nav === 'home') return back ? back() : app.home();
      sync();
      const k = b.closest('[data-k]')?.getAttribute('data-k'), v = b.dataset.v;
      if (k === 'tier' && (v === 'hs' || v === 'college' || v === 'pro')) { st.tier = v; if (v === 'pro') st.job = 'dist'; else settleJob(/** @type {any} */ (st)); return render(); }
      if (k === 'sex' && (v === 'M' || v === 'F')) { st.sex = v; return render(); }
      if (pickJob(/** @type {any} */ (st), b.dataset)) return render();
      if (b.id === 'm-find') return schoolPick(app, { kind: 'job', title: 'Pick a college', back: 'Your new job', sex: st.sex, bothSexes: true, onBack: open,
        onPick: (p, sex) => { st.sex = sex; st.college = COLS.findIndex((c) => `c${c[1]}` === p.id); open(); } });
      if (b.dataset.build) { if (D.isBuild(b.dataset.build)) st.build = b.dataset.build; return render(); }
      if (b.id === 'm-go' && st.job && st.job !== 'dist') return startJob(app, st, st.job);
      if (b.id === 'm-go') hub(app, D.newDynasty({ tier: st.tier, sex: st.sex, region: st.region, team: /** @type {import('../game/manager.js').College} */ (/** @type {unknown} */ (st.tier === 'hs' ? HS[st.region][st.school] : st.tier === 'pro' ? starter(st.club ?? 0) : COLS[st.college])), build: st.build, coach: st.coach }));
    },
  });
  open();
}

// ---------------------------------------------------------------- hub
/** a section: its columns (css/board.css has their widths), and the tabs a phone has for it @typedef {{ c: string, cols: string[], parts?: import('./board.js').Part[] }} Sect */
/** @type {Record<string, (d: Dynasty, e: Wk, raceWeek: boolean, skipped: boolean) => Sect>} */
const TABS = { week: weekTab, roster: rosterTab, team: teamTab, program: programCols, recruit: (d) => MT.recruitTab(d), schedule: schedTab, poll: pollTab, history: historyTab };
/** @param {Dynasty} d */
const tabNames = (d) => /** @type {[string, string][]} */ ([['week', 'This week'], ['roster', 'Roster'], ['team', 'Team'], ...(hasBudget(d) ? [['program', d.tier === 'pro' ? 'Club' : 'Program']] : []), ...(d.tier === 'college' && !d.within ? [['recruit', 'Recruiting']] : []), ['schedule', 'Schedule'], ['poll', 'Rankings'], ['history', 'History']]);
/** @param {string} t */
const lower = (t) => t.replace(/^./, (x) => x.toLowerCase());
/** @param {Dynasty} d @param {Wk} e */
function whenOf(d, e) {
  if (D.inSummer(d)) return `Summer before season ${d.season}, ${plural(-e.week, 'week')} to go`;
  return TM.inTrack(d) ? `Season ${d.season}, ${MT.partWord(d).toLowerCase()}, week ${e.week}` : `Season ${d.season}, week ${e.week}`;
}
/** The meet after this week's, or this week's own while it's still to run. @param {Dynasty} d @param {boolean} [now] this week's counts */
export function nextOf(d, now = false) {
  const trk = TM.inTrack(d);
  return d.sched.slice(d.wi + (now ? 0 : 1)).flatMap((x) => (x.type === 'meet' ? [x] : [])).find((x) => !!x.meet.track === trk && !D.meetSkipped(d, x)) ?? null;
}
/** @param {App} app @param {Dynasty} d @param {Flash} [flash] */
function hub(app, d, flash) {
  const e = /** @type {Wk} */ (D.current(d)), skipped = D.meetSkipped(d, e), raceWeek = e.type === 'meet' && !skipped, track = TM.inTrack(d);
  const rank = D.poll(d).findIndex((x) => 'me' in x) + 1, nat = rank ? `${ordinal(rank)} ${D.whereNow(d) ?? 'in the country'}` : 'Unranked', stands = d.tier === 'hs' ? `${ordinal(D.stateRank(d))} in the state` : nat;
  const meet = raceWeek ? D.meetOf(e) : null, tabs = tabNames(d), when = whenOf(d, e), nx = nextOf(d);
  if (!tabs.some(([k]) => k === UI.tab)) UI.tab = 'week';
  const next = meet ? `This week: ${esc(meet.name)}` : nx ? `Next: ${esc(nx.meet.name)}, week ${nx.week}` : 'No more meets', name = esc(d.team.name), tab = tabs.find(([k]) => k === UI.tab)?.[1] ?? '';
  const S = TABS[UI.tab](d, e, raceWeek, skipped), n = needs(d, meet).n;
  // (what happened: over the last column on a computer, over everything on a phone)
  if (flash) S.cols[S.cols.length - 1] = flashPin(flash) + S.cols[S.cols.length - 1];
  board(app, {
    crumbs: `<button class="btn ghost small" data-nav="home">← Menu</button>${d.within ? '<button class="btn ghost small" data-nav="team">← Whole team</button>' : ''}`,
    title: UI.tab === 'week' ? name : `<span class="pc">${name}</span><span class="ph">${tab}</span>`,
    head: `<p class="lead pc">${esc(DIVS[D.divOf(d)].label)}, ${esc(d.coach)}<br>${when}<br>${stands}</p><p class="lead ph">${UI.tab === 'week' ? `${when}. ${stands}.<br>${next}` : `${name}, ${lower(when)}`}</p>`,
    screen: 'mgr-hub', keyOf: `mgr-${UI.tab}`, start: !!flash, nav: sections(tabs, UI.tab, { week: n }),
    parts: S.parts?.map(([k, l]) => (k === 'needs' && n ? [k, `${l} ${n}`] : [k, l])),
    body: cols(S.c, S.cols), foot: footBar(next, track ? '' : `Goal: ${esc(lower(d.goal.text).replace(/\.$/, ''))}`, weekButtons(d, raceWeek)),
  });
  wireFolds(document);
  if (flash) q('#flash')?.scrollIntoView({ block: 'nearest' });
  if (raceWeek && !track) aheadMeet(d, (k) => D.meetSetup(k, /** @type {any} */ (D.current(k)).meet), 'manager');
  const save = () => D.saveDynasty(d), ctx = mgCtx(d, UI.grp), again = () => hub(app, d);
  onPage({
    sel: 'button, [data-ath]',
    input: (t) => {
      if (t.id === 'ip-miles') { UI.miles = +t.value; return; }
      if (t.id !== 'miles') return;
      ctx.plan.miles = +t.value; d.auto = false;
      /** @type {HTMLElement} */ (q('#mi-v')).textContent = ctx.plan.miles + ' mi';
      /** @type {HTMLElement} */ (q('#risk')).textContent = riskLine(d);
    },
    change: (t) => {
      if (t.id === 'miles') { save(); return again(); }
      if (TR.onChange(ctx, t, { save })) return again();
      if (MT.onEntryChange(d, t)) { save(); return again(); }
      onRosterChange(app, d, t);
    },
    click: (b, ev) => {
      if (b.dataset.nav === 'home') return app.home();
      if (b.dataset.nav === 'team') { const h = D.hostOf(d); if (h) { bringBack(h); tfTeamScreen(app, h); } return; }
      if (b.dataset.tab) { UI.tab = b.dataset.tab; again(); const p = q('#scr-page'); if (p) p.scrollTop = 0; return; }
      if (b.dataset.cj && onJob(app, d, b, meet, () => fieldNow(d, meet), wayBack(app, d))) return;
      if (TR.onClick(app, ctx, b, again, { save })) return;
      if (MT.onEntryClick(d, b)) { save(); return again(); }
      if (onHubClick(d, b) || onProgram(app, d, b, again)) { save(); return again(); }
      if (UI.tab === 'recruit' && MT.onProspectClick(app, d, b)) { save(); return again(); }
      if (b.dataset.ip || b.dataset.ipsel) { onPlanBar(app, d, b); save(); return again(); }
      if (onNote(app, d, b)) return;
      if (b.dataset.ath && !/** @type {Element} */ (ev.target).closest('select, input')) {
        if (UI.tab === 'roster' && big() && !UI.all) { UI.who = b.dataset.ath; return again(); }
        return athletePage(app, d, b.dataset.ath);
      }
      if (b.dataset.act) onAct(app, d, b.dataset.act, D.meetOf(e));
    },
  });
  if (UI.tab === 'history') wireSeasons((s) => MT.seasonHtml(d, s));
  guessSummers(d);
  TUT.onHub(app, d, 'manager', save);
}
/** What a runner's note on the roster can do. @param {App} app @param {Dynasty} d @param {HTMLElement} b */
function onNote(app, d, b) {
  const { page, word, plan, lead, plans, full } = b.dataset, again = () => hub(app, d);
  if (page) { athletePage(app, d, page); return true; }
  if (full) { if (full === 'state') UI.state = !UI.state; else UI.nation = !UI.nation; again(); return true; }
  if (plans) { UI.plans = !UI.plans; again(); return true; }
  if (lead) { d.packLeader = lead; D.saveDynasty(d); again(); return true; }
  if (word) { wordWith(app, d, word, wayBack(app, d)); return true; }
  if (plan) { planFor(app, d, plan); return true; }
  return false;
}
/** @param {App} app @param {Dynasty} d @param {string} id @param {import('./coachJob.js').Way} way */
function wordWith(app, d, id, way) {
  if (talkTo(d, id)) { way.save(); talkPage(app, d, way); } else app.toast('You\'ve started this week\'s talk with somebody else.');
}
/** The roster, with one of them ticked for a plan of their own. @param {App} app @param {Dynasty} d @param {string} id */
function planFor(app, d, id) { UI.tab = 'roster'; UI.sel = new Set([id]); UI.plans = true; openPart('mgr-roster', 'plans'); hub(app, d); if (big()) q('.bd-main [data-ip="apply"]')?.scrollIntoView({ block: 'nearest' }); }
/** The race as it stands: who else is in it (on a copy, thrown away). @param {Dynasty} d @param {XMeet | null} meet @returns {import('../game/tactics.js').Field} */
function fieldNow(d, meet) { const k = structuredClone(d); return /** @type {any} */ (D.meetSetup(k, /** @type {any} */ (meet))); }
/** Back to the week, or the tab it came from. @param {App} app @param {Dynasty} d */
const wayBack = (app, d) => ({ back: () => hub(app, d), save: () => { D.saveDynasty(d); } });
/** @param {Dynasty} d @param {HTMLElement} b */
function onHubClick(d, b) {
  const { grp, talk, ease, easeall, summer, ev, bus } = b.dataset;
  if (b.dataset.oil) { putOil(d); return true; }
  if (bus) { said(d, bus); return true; }
  if (ev) { answer(d, ev); return true; }
  if (b.dataset.scene) { didScene(d, b.dataset.scene); return true; }
  if (grp) UI.grp = grp === 'jv' ? 'jv' : 'v';
  else if (talk) CO.setTalk(d, CO.talkFor(d) === talk ? null : talk);
  else if (ease) { const a = D.rosterAth(d, ease); CO.easeOff(a, a.load !== 'easy'); }
  else if (easeall) CO.easeSore(d);
  else if (summer) CO.pickSummer(d, /** @type {import('../game/coaching.js').SummerKey} */ (summer));
  return !!(grp ?? talk ?? ease ?? easeall ?? summer);
}
/** @param {App} app @param {Dynasty} d @param {HTMLInputElement} t */
function onRosterChange(app, d, t) {
  const { tac, load, in: id, sel } = t.dataset;
  if (sel) { if (t.checked) UI.sel.add(sel); else UI.sel.delete(sel); return hub(app, d); }
  if (t.id === 'ip-focus') { UI.focus = t.value; return; }
  const slot = t.dataset.ipslot, rep = t.dataset.iprep;
  if (slot) { UI.sw[slot] = t.value; UI.reps[slot] = 0; return hub(app, d); }
  if (rep) { UI.reps[rep] = +t.value; return; }
  if (t.id === 'ip-strides') { UI.strides = t.checked; return; }
  if (t.id === 'ip-doubles') { UI.doubles = t.checked; return; }
  if (tac) { D.rosterAth(d, tac).tactic = /** @type {import('../sim/types.js').Tactic} */ (t.value); D.saveDynasty(d); }
  if (load) { D.rosterAth(d, load).load = /** @type {import('../game/manager.js').Load} */ (t.value); D.saveDynasty(d); }
  if (id) {
    if (t.checked) {
      const a = D.rosterAth(d, id);
      let no = '';
      if (d.lineup.length >= 7) no = 'Only seven can race.';
      else if (a.injury) no = "Injured runners can't race.";
      else if (TM.isRedshirt(d, a)) no = "Redshirts don't race for the team this year.";
      if (no) { t.checked = false; return app.toast(no); }
      d.lineup.push(id);
    } else d.lineup = d.lineup.filter((/** @type {string} */ x) => x !== id);
    if (d.packLeader === null || !d.lineup.includes(d.packLeader)) d.packLeader = d.lineup[0] ?? null;
    D.saveDynasty(d); hub(app, d);
  }
  if (t.name === 'pl') { d.packLeader = t.value; D.saveDynasty(d); }
}
/**
 * The roster's plan bar: pick runners, then a plan for them all, their group's, or a build-up.
 * @param {App} app @param {Dynasty} d @param {HTMLElement} b
 */
function onPlanBar(app, d, b) {
  const { ip, ipsel } = b.dataset;
  if (ipsel) {
    UI.sel = new Set(d.roster.filter((/** @type {Ath} */ a) => ipsel === 'all' || (ipsel !== 'none' && CO.groupOf(d, a) === ipsel)).map((/** @type {Ath} */ a) => a.id));
    return;
  }
  const ids = [...UI.sel].filter((id) => D.byId(d, id));
  if (!ids.length) { app.toast('Tick some runners first.'); return; }
  if (ip === 'apply') {
    const swaps = Object.fromEntries(Object.entries(UI.sw).filter(([, v]) => v));
    const reps = Object.fromEntries(Object.entries(UI.reps).filter(([k, v]) => v > 0 && UI.sw[k]));
    CO.applyPlan(d, ids, { focus: UI.focus, miles: UI.miles || MILES[d.tier].def, swaps, reps, strides: UI.strides, doubles: UI.doubles });
  }
  if (ip === 'group') CO.applyPlan(d, ids, null);
  if (ip === 'build') for (const id of ids) { const a = D.rosterAth(d, id); delete a.plan; CO.buildUp(d, a); }
  app.toast(`${plural(ids.length, 'runner')} ${ip === 'group' ? 'back on the group plan' : 'on the new plan'}.`);
}
/** @param {App} app @param {Dynasty} d @param {string} act @param {XMeet | null} meet */
function onAct(app, d, act, meet) {
  if (act === 'cols') { // (every column, or the few)
    UI.all = !UI.all; return hub(app, d);
  }
  if (act === 'auto') { D.autoLineup(d); D.saveDynasty(d); hub(app, d); return app.toast('Lineup set.'); } // (a card at the top took a phone's page a screen up from the seven it had set)
  if (act === 'book') return preseason(app, d, () => hub(app, d));
  if ((act === 'train' || act === 'train-to') && !D.inSummer(d)) keepUsual(d);
  if (act === 'train') return next(app, d, { title: 'Week done', lines: weekLines(D.advanceWeek(d), d) });
  if (act === 'train-to') return trainOn(app, d);
  if (act === 'summer') { // every summer week left, then into the season
    /** @type {Line[]} */ const lines = [];
    let n = 0;
    while (D.inSummer(d)) { lines.push(...weekLines(D.advanceWeek(d), d).filter((l) => l.k === 'bad')); D.nextWeek(d); n++; }
    D.saveDynasty(d);
    const said = summerLines(lines, n);
    return hub(app, d, { title: `${plural(n, 'summer week')} done`, lines: said.length ? said.slice(-12) : [{ t: 'A quiet summer.', k: 'good' }] });
  }
  if (act === 'quit') return ask(app, `<h3>Retire from coaching?</h3><p>This ends your coaching career here and deletes the save for good.${d.history.length ? ` ${KEPT}` : ''}${D.dynastySlots.list().length > 1 ? ' Your other programs stay.' : ''}</p>`, ['Retire', 'Keep coaching'], () => { D.deleteDynasty(d.slot); keepCoach(d); app.home(); });
  if (!meet) return;
  if (act === 'meet') { const rep = D.advanceWeek(d); TM.beginMeet(d, meet); D.saveDynasty(d); return meetDay(app, d, weekLines(rep, d)); }
  if (act === 'simmeet') { const rep = D.advanceWeek(d); void MT.simMeet(app, d, meet).then((lines) => next(app, d, { title: meet.name, lines: [...lines, ...weekLines(rep, d)] }, { raced: true })); return; }
  if (act === 'watch' || act === 'sim') return checkSeven(app, d, act, meet);
}
/** On to the next race, or until a runner needs you (game/carryOn.js). @param {App} app @param {Dynasty} d @param {Flash} [race] the race just run, to go in the same report */
function trainOn(app, d, race) {
  /** @type {Line[]} */ const lines = [];
  let n = 0;
  const { st, why } = CA.carryTeam(d, (rep) => { lines.push(...weekLines(rep, d)); n++; }), early = CA.stoppedLine(why);
  D.saveDynasty(d);
  const weeks = n > 1 ? `${n} weeks` : 'a week', title = race ? `${race.title}, and ${weeks} of training` : `${n > 1 ? weeks : 'One week'} of training`;
  next(app, d, { title, lines: [...(race?.lines ?? []), ...(early ? [{ t: early, w: 3 }] : []), ...lines] }, { st, watched: true, raced: !!race });
}
/** (exported for tests/stuck.test.js) @param {App} app @param {Dynasty} d @param {string} act @param {XMeet} meet */
export function checkSeven(app, d, act, meet) {
  if (D.indivOf(d, meet).length) return runMeet(app, d, act, meet);
  if (d.lineup.filter((/** @type {string} */ id) => !D.byId(d, id)?.injury).length >= 5) return runMeet(app, d, act, meet);
  // (a redshirt can't be in the seven: counted, five healthy runners who couldn't be picked left only a toast, every time)
  const fit = d.roster.filter((/** @type {Ath} */ x) => !x.injury && !TM.isRedshirt(d, x)).length;
  if (fit >= 5) {
    // a toast alone was easy to miss, and the week looked as if it wouldn't move on: say so, with the fix a tap away
    const m = app.modal(`<h3>Your seven are short</h3><p>Fewer than five of your seven are healthy. A team needs five finishers to score.</p><div class="btn-row"><button class="btn go" data-x="best">Put in the best healthy seven</button><button class="btn" data-x="pick">Let me pick</button></div>`);
    m.onclick = (/** @type {MouseEvent} */ e2) => {
      const x = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e2.target).closest('[data-x]'))?.dataset.x;
      if (e2.target === m || x === 'pick') { app.closeModal(); return; }
      if (x !== 'best') return;
      app.closeModal(); D.autoLineup(d); D.saveDynasty(d); runMeet(app, d, act, meet);
    };
    return;
  }
  const m = app.modal(`<h3>Only ${plural(fit, 'healthy runner')}</h3><p>A team needs five finishers to score.</p><div class="btn-row">${fit ? '<button class="btn go" data-x="race">Race them anyway</button>' : ''}<button class="btn ${fit ? '' : 'go'}" data-x="skip">Skip the meet</button></div>`);
  m.onclick = (e2) => {
    const x = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e2.target).closest('[data-x]'))?.dataset.x;
    if (!x) return;
    app.closeModal();
    if (x === 'race') return runMeet(app, d, act, meet);
    const rep = D.advanceWeek(d); D.note(d, `Skipped the ${meet.name}, not enough runners.`, 'bad');
    next(app, d, { title: `${meet.name} skipped`, lines: weekLines(rep, d) });
  };
}
/** @param {App} app @param {Dynasty} d @param {string} act @param {XMeet} meet */
function runMeet(app, d, act, meet) {
  leaveMeet();
  if (act === 'watch') D.saveDynasty(d);
  const rep = D.advanceWeek(d), race = oilRace(d, D.buildMeet(d, meet), d.roster.map((a) => a.id));
  const rec = once(() => {
    const said = reportOf(race, d.team.id)?.finds[0], lines = [...D.recordMeet(d, race, meet), ...(said ? [{ t: `${said.t} ${said.to}`, k: said.k }] : []), ...talkLine(d, race), ...(oilOn(d) ? [{ t: 'The bus home smelled of olive oil.' }] : []), ...weekLines(rep, d)];
    const st = D.nextWeek(d); D.saveDynasty(d);
    return { lines, st };
  });
  const up = () => {
    const { lines, st } = rec(), why = CA.stopCoach(d, rep, st), o = CA.offer(st === 'season-end' ? null : CA.nextRace(d), why, TR.planLine(CO.planOf(d, 'v')));
    return o && { ...o, go: () => trainOn(app, d, { title: meet.name, lines }), ask: why === 'question' ? eventCard(d) || sceneCard(d) || mailCard(d) : why === 'bus' ? busCard(d) : '', pick: (/** @type {HTMLElement} */ b) => { if (b.dataset.bus) said(d, b.dataset.bus); else if (b.dataset.scene) didScene(d, b.dataset.scene); else if (b.dataset.mail) didMail(d, b.dataset.mail, Number(b.dataset.i)); else answer(d, b.dataset.ev); D.saveDynasty(d); } };
  };
  const after = () => { const { lines, st } = rec(); next(app, d, { title: meet.name, lines }, { raced: true, watched: true, st }); };
  const on = { mode: /** @type {const} */ ('manager'), myTeam: d.team.id, continueLabel: 'Back to the program', next: up };
  if (act === 'watch') runRace(app, { race, ...on, onEnd: rec, onDone: after, leave: () => { openDynasty(app); }, onQuit: () => { void runOut(app, race).then(after); } });
  else void runOut(app, race).then(() => { rec(); results(app, race, { ...on, onContinue: after }); });
}

const RISK = /** @type {const} */ ([[0.02, 'low'], [0.06, 'moderate'], [0.12, 'high'], [Infinity, 'very high']]);
/** @param {Dynasty} d @param {number} [r] the week's risk, if it's been worked out */
function riskLine(d, r = D.weekRisk(d)) { return `Injury risk ${RISK.find(([lim]) => r < lim)?.[1] ?? 'very high'}, ${(r * 100).toFixed(1)}% a runner.`; }
/** @param {Dynasty} d @param {import('../game/coaching.js').Group} g @returns {import('./training.js').PlanCtx} */
const mgCtx = (d, g) => ({ owner: d, career: null, plan: CO.planOf(d, g), tier: d.tier, part: TM.inTrack(d) ? 'track' : 'xc', ath: null, est: null, event: null, get auto() { return !!d.auto; }, setAuto: (v) => { d.auto = v; if (v) CO.applyTeamAuto(d); }, why: PHASES[CO.teamPhase(d)].what });
/** @param {Dynasty} d @param {import('../sim/race.js').Race} race @returns {Line[]} */
function talkLine(d, race) {
  const k = CO.talkFor(d);
  if (!k) return [];
  const ours = race.runners.filter((r) => r.teamId === d.team.id).map((r) => D.rosterAth(d, r.ath.id));
  const who = (/** @type {(fx: number) => boolean} */ f) => ours.filter((a) => f(TALKS[k].fx(a))).map(shortName);
  const up = who((fx) => fx > 0.003), dn = who((fx) => fx < 0);
  return [{ t: `${up.length ? `${list(up)} ran lifted by the talk` : 'The talk did little'}${dn.length ? `. ${list(dn)} tightened up` : ''}.`, k: dn.length > up.length ? 'bad' : 'good' }];
}
/** @typedef {Record<'sore' | 'settled' | 'freelance' | 'risers' | 'injuries' | 'returns' | 'fedUp' | 'quit', Ath[] | undefined>} Rep */
/** (the last: how much it matters, ui/digest.js) @type {[keyof Rep, (a: Ath) => string, string, number][]} */
const REP_LINES = [
  ['sore', (a) => `${fullName(a)} has a sore ${a.sore}.`, 'bad', 3],
  ['settled', (a) => `${fullName(a)} is fine again.`, 'good', 1],
  ['freelance', (a) => `${fullName(a)} ran the easy days too fast again.`, 'bad', 1],
  ['fedUp', (a) => `${fullName(a)} is fed up with the training. Ease off or they may quit.`, 'bad', 3],
  ['quit', (a) => `${fullName(a)} quit the team.`, 'bad', 3],
];
/**
 * The summer's bad news, once each: a line that came up week after week (a freelancer running the
 * easy days too fast, the same sore shin) is said once, with how often.
 * @param {Line[]} lines @param {number} weeks @returns {Line[]}
 */
export function summerLines(lines, weeks) {
  /** @type {Map<string, Line & { n: number }>} */
  const seen = new Map();
  for (const l of lines) { const x = seen.get(l.t); if (x) { seen.delete(l.t); x.n++; seen.set(l.t, x); } else seen.set(l.t, { ...l, n: 1 }); }
  return [...seen.values()].map(({ n, ...l }) => {
    if (n < 2) return l;
    const often = n >= weeks * 0.6 ? 'most weeks' : `in ${n} of the ${weeks} weeks`;
    const fast = / ran the easy days too fast again\.$/;
    return { ...l, t: fast.test(l.t) ? l.t.replace(fast, ` ran the easy days too fast ${often}.`) : `${l.t.replace(/\.$/, '')} (${often}).` };
  });
}
/** @param {Rep} rep @param {Dynasty} d @returns {Line[]} */
function weekLines(rep, d) {
  /** @type {Line[]} */
  const L = CO.workoutNotes(d, (/** @type {string} */ id) => fullName(D.rosterAth(d, id))).map((/** @type {Line} */ l) => ({ ...l, w: 0 }));
  // (several sore at once are one line)
  const sore = rep.sore ?? [], many = sore.length > 1;
  if (many) L.push({ t: `Sore: ${sore.map((a) => `${shortName(a)} (${a.sore})`).join(', ')}.`, k: 'bad', w: 3 });
  for (const [k, t, tone, w] of REP_LINES) if (k !== 'sore' || !many) for (const a of rep[k] ?? []) L.push({ t: t(a), k: tone, w });
  const risers = rep.risers ?? [];
  if (risers.length) L.push({ t: `Improving: ${risers.slice(0, 6).map(shortName).join(', ')}${risers.length > 6 ? ` and ${risers.length - 6} more` : ''}.`, k: 'good', w: 2 });
  for (const a of rep.injuries ?? []) L.push({ t: `${fullName(a)} is hurt, out ${plural(a.injury, 'week')}.`, k: 'bad' });
  for (const a of rep.returns ?? []) L.push({ t: `${fullName(a)} is back.`, k: 'good' });
  L.push(.../** @type {{ news?: Line[] }} */ (/** @type {unknown} */ (rep)).news ?? []);
  if (!L.length) L.push({ t: 'Nothing much happened this week.' });
  return L;
}

/** @param {Dynasty} d @returns {Ath[]} */
const sevenOf = (d) => d.lineup.map((/** @type {string} */ id) => D.byId(d, id)).filter((a) => a !== undefined);
/** @param {Ath} a @param {boolean} [fit] */
function stateTag(a, fit) {
  if (a.injury && fit) return `<span class="tag red">Out ${a.injury} wk</span>`;
  if (a.injury) return '<span class="tag red">Hurt</span>';
  if (a.sore) return `<span class="tag red">Sore ${esc(a.sore)}</span>`;
  if (a.fatigue > 0.9) return '<span class="tag">Tired</span>';
  if (fit) return '<span class="tag green">Fit</span>';
  if ((a.sharp ?? 0) > 0.6 && !((a.stale ?? 0) > 0)) return '<span class="tag green">Sharp</span>';
  return (a.stale ?? 0) > 0 ? '<span class="tag">Stale</span>' : '<span></span>';
}
/** @param {Dynasty} d @param {Wk} e @param {boolean} raceWeek @param {boolean} skipped */
function weekHead(d, e, raceWeek, skipped) {
  const meet = D.meetOf(e);
  if (TM.inTrack(d)) return MT.trackWeekCard(d, meet, raceWeek, skipped);
  if (D.inSummer(d)) return `<h3>Summer training</h3><p class="muted" style="margin:4px 0 0">${plural(-e.week, 'week')} until the season. ${d.tier === 'hs' ? 'The bought-in and gritty ones run most of what you give them, the others less.' : 'Past their peak mileage, add about 5% a week. Big jumps get runners hurt.'}</p>`;
  if (raceWeek && meet) {
    const c = courseFor(meet.course), fc = D.meetForecastFor(d, meet), dk = D.divOf(d), at = meetTimeText(meet.name, c, meetDistance(meet, c, dk, d.sex), dk);
    return `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0">${esc(c.name)}, ${esc(c.place)}, ${meet.nTeams} teams, ${at && `${at}, `}${fcText(fc, c)}${meet.champ ? ', <span class="tag red">Championship</span>' : ''}${meet.qualify?.teams ? `, ${meet.qualify.teams === 1 ? 'the winning team advances' : `top ${meet.qualify.teams} teams advance`}` : ''}</p>${fcMore(fc, c)}`;
  }
  if (skipped && meet) return `<h3>${esc(meet.name)}</h3><p class="muted" style="margin:4px 0 0">The team didn't qualify. A training week.</p>`;
  return '<h3>Training week</h3>';
}
/** @param {Dynasty} d @param {boolean} raceWeek */
function weekButtons(d, raceWeek) {
  if (raceWeek && TM.inTrack(d)) return `<button class="btn go" data-act="meet" ${BIG}>Go to the meet</button><button class="btn" data-act="simmeet">Simulate it</button>`;
  if (raceWeek) return `<button class="btn go" data-act="watch" ${BIG}>Coach the race</button><button class="btn" data-act="sim">Simulate it</button>`;
  const to = D.inSummer(d) ? '' : CA.carryLabel(d);
  if (!D.inSummer(d) && MB.canBook(d) && !MB.isSet(d)) return `<button class="btn go" data-act="book" ${BIG}>Pick your meets</button><button class="btn" data-act="train">Keep the usual ones and train</button>`;
  let more = to ? `<button class="btn" data-act="train-to">${esc(to)}</button>` : '';
  if (D.inSummer(d)) more = '<button class="btn" data-act="summer">Train through the summer</button>';
  return `<button class="btn go" data-act="train" ${BIG}>Train this week</button>${more}`;
}
/** What happened, on a paper of its own. @param {Flash} f */
const flashPin = (f) => digestHtml(f).replace('class="panel', 'class="pin');
/** What waits for you this week, and how many. @param {Dynasty} d @param {XMeet | null} meet the week's, if you race it */
function needs(d, meet) {
  const sore = d.roster.filter((/** @type {Ath} */ a) => a.sore && !a.injury), left = sore.filter((a) => a.load !== 'easy').length, talk = meet?.champ ? talkCard(d) : '', word = D.inSummer(d) ? '' : talkRow(d);
  const book = MB.canBook(d) && !MB.isSet(d) ? `<div class="sore-row"><span class="t"><b>Pick your meets</b><small>The fall's schedule, a home meet and a captain</small></span>${lk('data-act="book"', 'Open')}</div>` : '';
  const n = +!!book + waiting(d).all + left + +!!(talk && !CO.talkFor(d)) + +!!(word && thisWeek(d));
  let act = '';
  if (sore.length > 1) act = left ? lk('data-easeall="1"', left > 2 ? `Ease off all ${left}` : left > 1 ? 'Ease off both' : 'Ease off the last one') : '';
  const rows = sore.map((/** @type {Ath} */ a) => `<div class="sore-row"><span class="t"><b>${esc(fullName(a))}</b><small>Sore ${esc(a.sore)}</small></span>${lk(`data-ease="${a.id}"`, a.load === 'easy' ? 'Easing off ✓' : 'Ease off', a.load === 'easy')}</div>`).join('');
  return { n, act, html: `${book}${inbox(d)}${talk}${rows ? `<div id="sore">${rows}</div>` : ''}${word}` || '<p class="muted" style="margin:0">Nothing this week.</p>' };
}
/** How a runner is, in a word or two, and whether it's bad. @param {Dynasty} d @param {Ath} a @returns {[string, boolean]} */
function stateOf(d, a) {
  if (a.injury) return [`Out ${plural(a.injury, 'week')}`, true];
  if (a.sore) return [`Sore ${a.sore}`, true];
  if (bigJump(d, a)) return ['Big jump in miles', true];
  if (TM.isRedshirt(d, a)) return ['Redshirt', false];
  if (a.fatigue > 0.9) return ['Tired', false];
  if ((a.stale ?? 0) > 0) return ['Stale', false];
  return [(a.sharp ?? 0) > 0.6 ? 'Sharp' : 'Fit', false];
}
/** @param {Dynasty} d */
function sevenPin(d) {
  const seven = sevenOf(d), avg = seven.length ? seven.reduce((s, a) => s + freshness(a), 0) / seven.length : 0;
  const row = (/** @type {Ath} */ a, /** @type {number} */ i) => { const [st, bad] = stateOf(d, a), say = st === 'Fit' ? '' : `<span class="${bad ? 'bad' : ''}">${esc(st)}.</span> `;
    return `<div class="bd-r" data-ath="${a.id}"><b class="n">${i + 1}</b><span class="t"><b>${a.id === d.packLeader ? '★ ' : ''}${esc(fullName(a))}</b><small>${say}${esc(TM.yrText(d, a, D.yrLabel))}, ${TACT[a.tactic].label}, ${esc(PERS[a.pers]?.label ?? '')}</small></span><span class="st">${seenHtml(d, a)}${buyBar(a)}</span></div>`; };
  return pin('Racing seven', `<div class="two">${seven.map(row).join('')}</div><p class="muted" style="margin:6px 0 0;font-size:14px">${seven.length < 7 ? `Only ${seven.length} in the lineup. ` : ''}Readiness ${signPct(avg)}. The bar is how far they've bought in. ★ leads the pack.</p>`, { act: lk('data-act="auto"', 'Best seven'), c: 'b', part: 'seven', cls: 'bd-seven' });
}
/** @param {Dynasty} d @param {Wk} e @param {boolean} raceWeek @param {boolean} skipped @returns {Sect} */
function weekTab(d, e, raceWeek, skipped) {
  const meet = D.meetOf(e), g = UI.grp, v = g === 'v', plan = CO.planOf(d, g), rw = raceWeek && v, track = TM.inTrack(d);
  const wk = W.buildWeek(plan, { raceWeek: rw, through: plan.through }), notes = d.log.slice(0, 8), r = D.weekRisk(d);
  const grps = [['v', `${squad(d, 'v')}, ${d.lineup.length}`], ['jv', `${squad(d, 'jv')}, ${d.roster.length - d.lineup.length}`]];
  const race = raceWeek && !track && meet && !D.indivOf(d, meet).length && !D.inSummer(d) ? raceRows(d) : '', N = needs(d, raceWeek ? meet : null);
  const week = pin('', `${weekHead(d, e, raceWeek, skipped)}${race}${summerCard(d)}
    <div class="bd-sw"><div class="seg grp-tabs">${grps.map(([k, l]) => `<button data-grp="${k}" class="${g === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="wk-plan">${esc(TR.planLine(plan).replace(/\.$/, ''))}. <span class="muted">${d.auto ? "Coach's plan" : 'Your own plan'}.</span></p></div>
    ${TR.weekGrid(wk)}${raceWeek ? bottleHtml(d, meet, D.meetForecastFor(d, meet)?.temp) : ''}${r >= 0.06 ? `<p class="wk-fit warn">${riskLine(d, r)}</p>` : ''}
    ${fold('team', 'Change<span class="pc">&nbsp;the week</span>', `<div class="tplan">${TR.seasonStrip(d)}${TR.planEditor(mgCtx(d, g), wk, { raceWeek: rw, champ: !!meet?.champ, label: v ? "The racing seven's week" : "Everyone else's week" })}</div>
    <div class="muted" style="font-size:14px" id="risk">${riskLine(d, r)}</div>${TUT.link('manager')}`, tutOn(d))}`, { part: 'week', cls: 'week-card' });
  const need = pin('Needs you', N.html, { act: N.act, c: 'y', part: 'needs', cls: 'week-card' });
  const said = (/** @type {typeof notes} */ L) => logHtml(L.map((/** @type {{ kind: string, text: string }} */ l) => ({ t: l.text, k: l.kind })));
  const note = pin('Notebook', said(notes.slice(0, 5)) + (notes.length > 5 ? fold('notes', 'Older', said(notes.slice(5))) : ''), { part: 'notes' });
  return { c: 'c-week', cols: [week + (track ? MT.entriesPanel(d) : sevenPin(d)) + teamWorkoutPin(d), need + (track ? MT.listPanel(d).replace('class="panel"', 'class="pin" data-part="seven"') : '') + note],
    parts: [['week', 'Week'], ['needs', 'Needs you'], ['seven', track ? 'Entries' : 'Seven'], ['notes', 'Notes']] };
}

/** @param {Ath} a */
function buyBar(a) {
  let lvl = '';
  if (a.buy < 0.4) lvl = 'lo'; else if (a.buy < 0.6) lvl = 'mid';
  const pc = Math.round(a.buy * 100);
  return `<span class="buy ${lvl}" title="Buy-in ${pc}%"><i style="width:${pc}%"></i></span>`;
}
/** @param {Dynasty} d */
function talkCard(d) {
  const k = CO.talkFor(d);
  /** @type {Map<string, number>} */
  const n = new Map();
  for (const a of sevenOf(d)) n.set(a.pers, (n.get(a.pers) ?? 0) + 1);
  const mix = [...n].map(([p, c]) => { const P = /** @type {Pers} */ (PERS[p]); return `${c} ${c > 1 ? P.many : P.label.toLowerCase()}`; }).join(', ');
  return `<div class="decide" id="talk"><span class="label">Team talk</span><p>${esc(mix)}</p><div class="dopts three">${Object.entries(TALKS).map(([t, o]) => `<button class="plan ${k === t ? 'on' : ''}" data-talk="${t}"><b>${esc(o.label)}</b><span>${esc(d.tier === 'pro' ? clubSay(o.sub) : o.sub)}</span></button>`).join('')}</div></div>`;
}
/** @param {Dynasty} d @param {string | undefined} ev yes or no, to this week's question */
function answer(d, ev) { const l = CE.answerEvent(d, ev === 'yes', ev === 'yes' || ev === 'no' ? undefined : ev); if (l) D.note(d, l.t, l.k ?? ''); }
/** What you told a runner on the bus home. @param {Dynasty} d @param {string} k */
function said(d, k) { const l = answerRide(d, /** @type {import('../game/busHome.js').Kind} */ (k)); if (l) D.note(d, l.t, l.k); }
/** what each summer would come to, by team, week and summer: worked out once (guessSummers) @type {Map<string, number>} */
const GUESS = new Map();
/** @param {Dynasty} d @param {string} k */
const guessKey = (d, k) => `${d.seed}:${d.season}:${d.wi}:${d.roster.length}:${d.roster.filter((a) => a.load === 'easy').length}:${k}`;
/** @param {Dynasty} d @param {number | undefined} n */
const guessText = (d, n) => (n === undefined ? '' : `${n ? `About ${n}` : 'None'} of ${d.roster.length} sore or hurt by week 1`);
/** the summer: three to pick from (game/coaching.js SUMMERS) @param {Dynasty} d */
function summerCard(d) {
  if (!D.inSummer(d)) return '';
  const on = CO.summerOf(d), opt = (/** @type {[string, (typeof CO.SUMMERS)['slow']]} */ [k0, s]) => {
    const k = /** @type {import('../game/coaching.js').SummerKey} */ (k0), [from, to] = CO.summerMiles(d, k);
    return `<button class="plan ${on === k ? 'on' : ''}" data-summer="${k}"><b>${esc(s.label)}</b><span>${esc(s.sub)}</span><span>${from} up to ${to} miles</span><span class="guess" data-guess="${k}">${guessText(d, GUESS.get(guessKey(d, k)))}</span></button>`;
  };
  return `<div class="decide" style="margin-top:10px"><span class="label">Pick a summer</span>${on ? '' : '<p class="muted">Picking one puts the coach\'s plan back on.</p>'}<div class="dopts three summers">${Object.entries(CO.SUMMERS).map(opt).join('')}</div></div>`;
}
/** The numbers on the summers, filled in once the page is up, a few milliseconds' work at a time. @param {Dynasty} d */
function guessSummers(d) {
  const el = /** @type {HTMLElement | undefined} */ ([...document.querySelectorAll('[data-guess]')].find((x) => !x.textContent));
  if (!el) return;
  const k = /** @type {import('../game/coaching.js').SummerKey} */ (el.dataset.guess), key = guessKey(d, k);
  let sum = 0, i = 0, /** @type {ReturnType<typeof CO.summerSteps> | null} */ once = null;
  const step = () => {
    if (!el.isConnected || guessKey(d, k) !== key) return;
    // (a week of it at a time: a whole summer held the page up)
    once ??= CO.summerSteps(d, k, i);
    for (const t0 = performance.now(); ;) {
      const r = once.next();
      if (r.done) { sum += r.value; i++; once = null; break; }
      if (performance.now() - t0 > 4) { setTimeout(step, 0); return; }
    }
    if (i < CO.GUESSES) { setTimeout(step, 20); return; }
    const n = Math.round(sum / CO.GUESSES);
    GUESS.set(key, n); el.textContent = guessText(d, n);
    guessSummers(d);
  };
  setTimeout(step, 40);
}
/** @typedef {import('../game/coaching.js').WorkoutRow} TwRow */
/** @typedef {import('../game/coaching.js').GroupSheet} TwGroup */
/** @param {number | null} dv */
function vsTarget(dv) { if (dv === null) return ''; return Math.abs(dv) < 0.05 ? 'on target' : `${dv > 0 ? '+' : '−'}${Math.abs(dv).toFixed(1)} s`; }
/** @param {Dynasty} d */
const twRow = (d) => (/** @type {TwRow} */ r) => {
  const a = D.byId(d, r.id);
  if (!a) return '';
  const trend = r.trend ? ` <small style="color:${r.trend > 0 ? 'var(--turf)' : 'var(--flag)'}">${r.trend > 0 ? '▲' : '▼'}${Math.abs(r.trend)}</small>` : '';
  return `<tr class="${r.tone}"><td><button class="linkish" data-ath="${a.id}">${esc(shortName(a))}</button></td><td class="r num">${fmtTime(r.avg, r.avg < 100 ? 1 : 0)}</td><td class="r">${vsTarget(r.target ? r.avg - r.target : null)}</td><td>${esc(r.fs)}</td><td class="r num">${r.shape ? fmtTime(r.shape, 0) : ''}${trend}</td></tr>`;
};
/** @param {Dynasty} d */
function teamWorkoutPin(d) {
  const tw = d.tw;
  if (!tw) return '';
  const groups = Object.entries(tw.groups).flatMap(([g, G]) => (G ? [/** @type {const} */ ([g, G])] : []));
  if (!groups.length) return '';
  const grp = (/** @type {readonly [string, TwGroup]} */ [g, G]) => `<span class="label" style="margin-top:8px">${squad(d, g)}, ${esc(SESSIONS[G.key].label)}: ${esc(G.line)}</span>${tableHtml(['Runner', [['tempo', 'fartlek'].includes(G.key) ? 'Pace /mi' : 'Avg rep', 'class="r"'], ['vs target', 'class="r"'], 'Felt', ['5K shape', 'class="r"']], G.rows.map(twRow(d)).join(''), 'tw')}`;
  return pin('Team workouts', `<div class="grps">${groups.map((x) => `<div>${grp(x)}</div>`).join('')}</div>`, { cls: 'bd-tw', act: `<span class="muted" style="font-size:14px">${tw.w < 1 ? 'Summer' : `Week ${tw.w}`}</span>`, part: 'notes' });
}

/** what the coach has learned of how a runner responds @param {Ath} a */
function respLine(a) {
  const notes = CO.responseNotes(a);
  if (!notes.length) return '<p class="muted" style="margin:0 0 10px">Still learning how they respond to training.</p>';
  return `<p style="margin:0 0 10px"><b>Coach's notes:</b> ${esc(notes.join(', '))}. Built for about ${Math.round(a.base ?? CO.mpw(a))} miles a week now.</p>`;
}
/** @param {Dynasty} d @param {Ath} a */
function rosterRow(d, a) {
  const inL = d.lineup.includes(a.id);
  const pick = (/** @type {string} */ attr, /** @type {string} */ label, /** @type {Record<string, { label: string }>} */ opts, /** @type {string} */ on) => `<select data-${attr}="${a.id}" aria-label="${label}">${Object.entries(opts).map(([k, t]) => `<option value="${k}" ${on === k ? 'selected' : ''}>${t.label}</option>`).join('')}</select>`;
  return `<tr class="${inL ? 'mine' : ''}"><td><input type="checkbox" data-sel="${a.id}" ${UI.sel.has(a.id) ? 'checked' : ''} aria-label="Select for a plan"></td><td><input type="checkbox" data-in="${a.id}" ${inL ? 'checked' : ''} aria-label="In the racing seven"></td><td><input type="radio" name="pl" value="${a.id}" ${d.packLeader === a.id ? 'checked' : ''} ${inL ? '' : 'disabled'} aria-label="Pack leader"></td><td><button class="linkish" data-ath="${a.id}">${d.packLeader === a.id ? '★\u00a0' : ''}${esc(fullName(a))}</button>${d.project === a.id ? ' <span class="tag green" title="Your development project">Project</span>' : ''}${a.walk && d.tier !== 'pro' ? ' <span class="tag" title="Walk-on">W/O</span>' : ''}</td><td>${d.tier === 'pro' ? a.age : esc(TM.yrText(d, a, D.yrLabel))}</td><td class="r">${seenHtml(d, a)}</td><td class="r num" title="Miles a week, last eight weeks">${CO.mpw(a)}</td><td class="r num" title="The miles a week they are built for">${Math.round(a.base ?? CO.mpw(a))}</td><td class="r num" title="The most miles a week they have held for a month">${Math.round(a.peak ?? CO.mpw(a))}</td><td>${planText(d, a)}</td>${ATTRS.map((x) => `<td>${partHtml(d, a, a.a[x.k], x.k)}</td>`).join('')}<td class="pers">${esc(PERS[a.pers]?.label ?? '')}</td><td>${buyBar(a)}</td><td class="r num">${CO.shapeText(a)}</td><td>${pick('tac', 'Racing style', TACT, a.tactic)}</td><td>${pick('load', 'Training load', D.LOADS, or(a.load, 'normal'))}</td><td>${stateTag(a, true)}${bigJump(d, a) ? ' <span class="tag red" title="This plan is a bigger jump than they can safely take: more than half again what they have run the last month, or more than about 5% past their peak. A risk of injury, and of them quitting">Big jump</span>' : ''}</td></tr>`;
}
/** Is their plan more than they can take? @param {Dynasty} d @param {Ath} a */
const bigJump = (d, a) => !a.injury && !(D.inSummer(d) && d.tier === 'hs') && CO.jumpOf(a, CO.planFor(d, a).miles) > 1.3;
/** The racing seven and the rest, as a school or a club calls them. @param {Dynasty} d @param {string} g */
const squad = (d, g) => (d.tier === 'pro' ? g === 'v' ? 'Group A' : 'Group B' : g === 'v' ? 'Varsity' : 'JV');
/** A runner's plan, in a word. @param {Dynasty} d @param {Ath} a */
function planText(d, a) {
  const g = squad(d, CO.groupOf(d, a));
  if (!a.plan) return `<span class="muted">${g} plan</span>`;
  const p = a.plan, extra = [...Object.entries(p.swaps ?? {}).map(([k, v]) => `${['Tue', 'Thu', 'Sun'][['k1', 'k2', 'long'].indexOf(k)]} ${W.SESSIONS[/** @type {W.SessionKey} */ (v)]?.short ?? v}${p.reps?.[k] ? ` ${p.reps[k]}` : ''}`),
    ...(p.strides ? ['strides'] : []), ...(p.doubles ? ['doubles'] : [])];
  return `<b>${esc(FOCI[a.plan.focus]?.label ?? a.plan.focus)}, ${a.plan.miles} mi</b>${extra.length ? ` <span class="muted">${esc(extra.join(', '))}</span>` : ''}${a.plan.ramp ? ' <span class="tag" title="Up to the group: quickly back to mileage they have run before, about 5% a week past their peak">Building up</span>' : ''}`;
}
/** The sessions of an individual plan: Tuesday, Thursday and Sunday (blank: the focus's own), the reps of a
 * session that has them, strides after easy runs, and doubles. */
function sessionPicks() {
  const pick = (/** @type {'k1' | 'k2' | 'long'} */ k) => {
    const r = W.SET_REPS[UI.sw[k]], reps = r && k !== 'long' ? ` <input type="number" data-iprep="${k}" min="${r[1]}" max="${r[2]}" value="${UI.reps[k] > 0 ? UI.reps[k] : r[0]}" style="width:4em" aria-label="Reps"> ${esc(r[3])}` : '';
    return `<label style="white-space:nowrap">${['Tue', 'Thu', 'Sun'][['k1', 'k2', 'long'].indexOf(k)]} <select data-ipslot="${k}" style="width:auto"><option value="">By focus</option>${W.SLOT_CHOICES[k].map((s) => `<option value="${s}" ${UI.sw[k] === s ? 'selected' : ''}>${esc(W.SESSIONS[s].label)}</option>`).join('')}</select>${reps}</label>`;
  };
  return `${pick('k1')} ${pick('k2')} ${pick('long')}
    <label style="white-space:nowrap"><input type="checkbox" id="ip-strides" ${UI.strides ? 'checked' : ''}> Strides on easy days</label>
    <label style="white-space:nowrap"><input type="checkbox" id="ip-doubles" ${UI.doubles ? 'checked' : ''}> Doubles</label>`;
}
/** Pick runners and give them a plan of their own. @param {Dynasty} d */
function planBar(d) {
  const M = MILES[d.tier];
  if (!UI.miles) UI.miles = M.def;
  const n = [...UI.sel].filter((id) => D.byId(d, id)).length;
  return `<div class="bd-plan"><b>${plural(n, 'runner')} ticked</b><span class="seg">${[['all', 'All'], ['v', squad(d, 'v')], ['jv', squad(d, 'jv')], ['none', 'None']].map(([k, l]) => `<button data-ipsel="${k}">${l}</button>`).join('')}</span>
      <div class="bd-pick" style="flex-basis:100%">${inOrder(d).map((a) => `<label><input type="checkbox" data-sel="${a.id}" ${UI.sel.has(a.id) ? 'checked' : ''}><span>${esc(shortName(a))}</span></label>`).join('')}</div></div>
    <div class="bd-plan"><select id="ip-focus" aria-label="Focus">${Object.entries(FOCI).map(([k, f]) => `<option value="${k}" ${UI.focus === k ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}</select>
      <label><input id="ip-miles" type="number" min="${M.min}" max="${M.max}" step="1" value="${UI.miles}" aria-label="Miles a week"> miles</label>
      ${sessionPicks()}</div>
    <div class="bd-plan"><button class="btn small" data-ip="apply">Give them this plan</button>${lk('data-ip="build" title="From what they run now up to the group: quickly back to mileage they have run before, about 5% a week past their peak"', 'Build up')}${lk('data-ip="group"', 'Back to the team plan')}</div>`;
}
/** The roster, the seven first. @param {Dynasty} d */
const inOrder = (d) => { const inL = (/** @type {Ath} */ a) => +d.lineup.includes(a.id); return [...d.roster].sort((/** @type {Ath} */ a, /** @type {Ath} */ b) => (inL(b) - inL(a)) || looks(d, b) - looks(d, a)); };
/** Every column there is. @param {Dynasty} d */
function allCols(d) {
  /** @type {(string | [string, string])[]} */
  const cs = ['Plan for', 'Runs', 'PL', 'Name', d.tier === 'pro' ? 'Age' : 'Yr', ['Looks', 'title="What you make of them: dark stars now, gray ones what they could be"'], ['Miles', 'class="r" title="Miles a week, last eight weeks"'], ['Base', 'class="r" title="The miles a week they are built for"'], ['Peak', 'class="r" title="The most miles a week they have held for a month"'], 'Plan', ...ATTRS.map((x) => /** @type {[string, string]} */ ([x.short, `title="${esc(x.label)}"`])), 'Type', 'Buy-in', ['5K shape', 'class="r"'], 'Style', 'Load', 'Status'];
  return `${tableHtml(cs, inOrder(d).map((a) => rosterRow(d, a)).join(''), 'res roster')}<details class="roster-peek"><summary>What the columns mean</summary><p class="muted">Looks: what you ${assistant(d) ? `and Coach ${esc(assistant(d))} ` : ''}make of them. Dark stars are now, gray ones what they could be. Every race and week makes it surer. A ? is a guess so far. ★ and PL: pack leader. Miles: a week, last eight weeks. Base: the miles they're built for. It takes months to build and raises their ceiling. Peak: the most they've held for a month. Past it, add about 5% a week. Big jumps get runners hurt, and some quit.</p></details>`;
}
/** @param {Dynasty} d @returns {Sect} */
function rosterTab(d) {
  const rows = inOrder(d), at = D.byId(d, UI.who) ?? rows.find((a) => a.sore) ?? rows[0], side = big();
  const row = (/** @type {Ath} */ a) => { const inL = d.lineup.includes(a.id), [st, bad] = stateOf(d, a), stH = `<span class="${bad ? 'bad' : ''}">${esc(st)}</span>`;
    return `<tr class="${side && a === at ? 'sel' : inL ? 'mine' : ''}"><td><label class="tk1"><input type="checkbox" data-in="${a.id}" ${inL ? 'checked' : ''} aria-label="${esc(fullName(a))} in the racing seven"></label></td><td class="w0"><button class="linkish" data-ath="${a.id}">${d.packLeader === a.id ? '★ ' : ''}${esc(fullName(a))}</button>${st === 'Fit' ? '' : `<small class="ph">${stH}</small>`}</td><td>${seenHtml(d, a)}</td><td class="r">${CO.shapeText(a)}</td><td class="pc stt">${stH}</td></tr>`; };
  const list = `<table class="bd-t ros"><thead><tr><th></th><th>Runner</th><th>Looks</th><th class="r">5K<span class="pc"> now</span></th><th class="pc">Status</th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table>`;
  const foot = `<div class="bd-links"><span style="align-self:center">${d.lineup.length} of 7 picked</span>${lk('data-act="cols"', UI.all ? 'Fewer columns' : 'All columns')}</div>`;
  const own = d.roster.filter((a) => a.plan), few = own.length < 5, ownRows = own.map((a) => `<div class="bd-r"><span class="t"><b>${esc(fullName(a))}</b><small>${planText(d, a)}</small></span>${lk(`data-plan="${a.id}"`, 'Change')}</div>`).join('');
  const plans = pin('Plans for one runner', `${own.length ? few ? ownRows : fold('own', `${own.length === rows.length ? 'Everyone has' : `${own.length} have`} a plan of their own`, ownRows) : line('Everyone is on the team plan')}<div class="bd-links pc">${lk('data-plans="1"', UI.plans ? 'Close' : 'Change')}</div><div class="${UI.plans ? '' : 'ph'}">${planBar(d)}</div>`, { part: 'plans' });
  const all = pin('Roster', (UI.all ? allCols(d) : list) + foot, { act: lk('data-act="auto"', 'Pick the best seven'), part: 'all', cls: UI.all ? 'bd-wide' : '' });
  /** @type {Sect['parts']} */ const parts = [['all', `Everyone ${rows.length}`], ['plans', 'Plans']];
  if (UI.all || !side || !at) return { c: UI.all ? 'c-1' : 'c-ros', cols: UI.all ? [all + plans] : [all, plans], parts };
  return { c: 'c-ros', cols: [all, notePin(d, at) + plans], parts };
}
/** What you know of a runner, with what can be changed about them. @param {Dynasty} d @param {Ath} a @returns {Parameters<typeof kv>[0]} */
function factsOf(d, a) {
  const pick = (/** @type {string} */ attr, /** @type {string} */ label, /** @type {Record<string, { label: string }>} */ opts, /** @type {string} */ on) => `<select data-${attr}="${a.id}" aria-label="${label}">${Object.entries(opts).map(([k, t]) => `<option value="${k}" ${on === k ? 'selected' : ''}>${t.label}</option>`).join('')}</select>`;
  const P = PERS[a.pers];
  return [['Races', pick('tac', 'Racing style', TACT, a.tactic)], ['Type', esc(P?.label ?? ''), esc(P?.sub ?? '')],
    ['Bought in', `${buyBar(a)} ${Math.round(a.buy * 100)}%`], ['Following', esc(leadWord(/** @type {any} */ (a)))],
    ['Miles', `${CO.mpw(a)} a week`, `Built for ${Math.round(a.base ?? CO.mpw(a))}, most ${Math.round(a.peak ?? CO.mpw(a))}`], ['Plan', planText(d, a)], ['Load', pick('load', 'Training load', D.LOADS, or(a.load, 'normal'))],
    TM.inTrack(d) && ['Events', TM.eventsOf(d, a).map((/** @type {number} */ ev) => esc(eventName(ev))).join(', ')]];
}
/** @param {Dynasty} d @param {Ath} a */
function noteLinks(d, a) {
  return `${a.injury ? '' : lk(`data-ease="${a.id}"`, a.load === 'easy' ? 'Easing off ✓' : 'Ease off', a.load === 'easy')}${canTalk(d) && rested(d, /** @type {any} */ (a)) && !a.injury ? lk(`data-word="${a.id}"`, 'Talk') : ''}${lk(`data-plan="${a.id}"`, 'Change the plan')}${d.lineup.includes(a.id) && d.packLeader !== a.id ? lk(`data-lead="${a.id}"`, 'Pack leader') : ''}`;
}
/** @param {Dynasty} d @param {Ath} a */
function notePin(d, a) {
  const [st, bad] = stateOf(d, a), five = CO.est5k(a) + (a.slow ?? 0), nth = d.roster.filter((x) => CO.est5k(x) + (x.slow ?? 0) < five).length + 1, s = starsOf(d, a);
  const tags = [d.packLeader === a.id && 'pack leader', d.project === a.id && 'your project', a.walk && (d.tier === 'pro' ? 'unpaid' : 'walk-on')].filter(Boolean).join(', ');
  return pin(esc(fullName(a)), `${kv([['Now', `<span class="${bad ? 'bad' : ''}">${esc(st)}</span>, ${d.tier === 'pro' ? `age ${a.age}` : esc(TM.yrText(d, a, D.yrLabel))}`, esc(tags)],
    ['5K now', `${CO.shapeText(a)}, ${ordinal(nth)} on the team`], ['Looks', seenHtml(d, a), s.sure ? '' : 'A guess so far'], ...factsOf(d, a)])}<div class="bd-links">${noteLinks(d, a)}${lk(`data-page="${a.id}"`, 'Full page')}</div>`, { c: 'y', part: 'all' });
}

/** @param {Dynasty} d @param {Ath} a */
function athleteLines(d, a) {
  const best = Object.entries(a.best ?? {}).map(([k, t]) => { const [c, dist] = k.split(':'); return `${courseFor(c).name} ${xcDist(+dist)}: <b>${fmtTime(t)}</b>`; });
  const brt = D.bestRating(d, a);
  if (brt) best.unshift(`Best rating <b>${brt.pts}</b>${brt.meet ? ` (${esc(brt.meet)}, S${brt.s})` : ''}, worth ${fmtTime(brt.flat, 0)} for ${eventName(brt.ev)} on a flat track`);
  return `<p style="margin:12px 0 4px">Fitness ${Math.round(a.fitness * 100)}%, fatigue ${Math.round(a.fatigue * 100)}%, morale ${Math.round((a.morale ?? 0.6) * 100)}%. Last eight weeks: ${(a.miHist ?? []).join(', ')} miles.</p>${best.length ? `<p style="margin:0 0 4px">${best.join(', ')}</p>` : ''}`;
}
/** @param {Dynasty} d @param {Ath} a */
function redshirtButton(d, a) { if (TM.isRedshirt(d, a)) return lk('data-x="rs"', 'Redshirting ✓'); return TM.canRedshirt(d, a) ? lk('data-x="rs"', 'Redshirt this year') : ''; }
/** One of yours, on a page of their own. @param {App} app @param {Dynasty} d @param {string} id */
function athletePage(app, d, id) {
  const a = D.byId(d, id);
  if (!a) return;
  const way = wayBack(app, d), save = () => D.saveDynasty(d);
  const more = () => { const proj = d.project === a.id;
    return pin('What you know', `<div class="portrait"><canvas id="ac"></canvas></div>${respLine(a)}<div class="sees">${ATTRS.map((x) => `<div title="${esc(x.tip)}"><span>${x.label}</span>${partHtml(d, a, a.a[x.k], x.k)}</div>`).join('')}</div>${athleteLines(d, a)}${MT.athleteTrack(d, a)}`, { part: 'know' })
      + pin('In training', `${kv([['5K now', CO.shapeText(a)], ...factsOf(d, a)])}<div class="bd-links">${noteLinks(d, a)}${lk('data-x="project"', proj ? 'Your project ✓' : 'Make them your project')}${redshirtButton(d, a)}</div>
        <p class="muted" style="font-size:14px;margin:4px 0 0">You can have one project at a time, and they get 30% more from training.${d.tier === 'college' ? ' A redshirt trains all year but races only open meets, unattached, and keeps the year of eligibility. Once a career.' : ''}</p>`, { c: 'b', part: 'now' }); };
  const draw = () => animateRunner(/** @type {HTMLCanvasElement} */ (q('#ac')), () => a, () => d.team, d.team.colors[0]);
  runnerPage(app, d, a, way, { more, up: draw, change: (t, again) => {
    const { tac, load } = t.dataset;
    if (tac) a.tactic = /** @type {import('../sim/types.js').Tactic} */ (t.value); else if (load) a.load = /** @type {import('../game/manager.js').Load} */ (t.value); else return;
    save(); again();
  }, on: (b, again) => {
    const { x, ease, word, plan, lead } = b.dataset;
    if (word) return wordWith(app, d, a.id, { ...way, back: () => athletePage(app, d, id) });
    if (plan) return planFor(app, d, a.id);
    if (x === 'project') d.project = d.project === a.id ? null : a.id;
    else if (x === 'rs') { TM.redshirt(d, a.id, !TM.isRedshirt(d, a)); if (d.lineup.length < 7) D.autoLineup(d); }
    else if (ease) CO.easeOff(a, a.load !== 'easy'); else if (lead) d.packLeader = a.id; else return;
    save(); again();
  } });
}

/** @param {Dynasty} d @returns {MeetWk[]} */
const meetsOf = (d) => d.sched.flatMap((x) => (x.type === 'meet' ? [x] : []));
/** @typedef {import('../game/manager.js').Result} Res */
/** @param {Res | undefined} r @param {boolean} trk @param {boolean} sk */
export function schedResult(r, trk, sk) {
  if (!r) { if (!sk) return ''; return trk ? 'Not entered' : 'DNQ'; }
  if (!trk) return r.teamPlace ? `${ordinal(r.teamPlace)} / ${r.of}, ${r.score} pts` : 'No score';
  const base = r.teamPlace ? `${ordinal(r.teamPlace)} / ${r.of}, ${r.score} pts` : plural(r.n ?? 0, 'race');
  return `${base}${r.prs ? `, ${r.prs} PR${r.prs > 1 ? 's' : ''}` : ''}`;
}
/** @param {Dynasty} d @returns {Sect} */
function schedTab(d) {
  const wk = D.current(d).week, trk = TM.inTrack(d), nx = nextOf(d, true);
  const li = (/** @type {MeetWk} */ x) => {
    const r = /** @type {Res | undefined} */ (d.results[trk ? `${d.season}:${d.part}:${x.meet.key}` : `${d.season}:${x.meet.key}`]);
    const sk = x.week <= wk && !r && D.meetSkipped(d, x);
    const sub = trk ? `${esc(or(x.meet.venue?.name, or(courseById(x.meet.course)?.name, '')))}${x.meet.champ ? ', championship' : ''}${x.meet.relays ? ', relays' : ''}` : `${esc(courseFor(x.meet.course).name)}, ${x.meet.nTeams} teams`;
    let end = schedResult(r, trk, sk);
    if (!end) end = x === nx ? x.week === wk ? 'This week' : 'Next' : x.meet.needs ? trk ? 'Qualifiers only' : 'Must qualify' : '';
    return `<li class="${x === nx ? 'next' : ''}"><span class="wk"><span class="pc">Week </span>${x.week}</span><span class="t"><b>${esc(x.meet.name)}</b>${x.meet.stars ? ` <span class="mb-st" role="img" aria-label="${plural(x.meet.stars, 'star')}">${'★'.repeat(x.meet.stars)}</span>` : ''}<small>${sub}</small></span><span class="rs">${end}</span></li>`;
  };
  const name = trk ? `Season ${d.season}, ${MT.partWord(d).toLowerCase()}` : `Season ${d.season}`;
  return { c: 'c-sch', cols: [pin(name, `<ul class="sched season">${meetsOf(d).map(li).join('')}</ul>`, { act: !trk && MB.canBook(d) ? lk('data-act="book"', MB.isSet(d) ? 'Change it' : 'Pick your meets') : '' }), nx ? nextPin(d, nx) : ''] };
}
/** The next meet: where, who, and what you've done there. @param {Dynasty} d @param {MeetWk} x */
function nextPin(d, x) {
  const m = x.meet, by = x.week - D.current(d).week, trk = !!m.track, when = by ? by === 1 ? 'Next week' : `In ${by} weeks` : 'This week';
  if (trk) {
    const en = TM.meetEntries(d, m), n = new Set(en.races.flatMap((r) => r.ids)).size;
    return pin(esc(m.name), kv([['When', when], ['Where', esc(MT.placeOf(m))], ['Running', plural(n, 'runner'), plural(en.races.length, 'race')], m.needs && ['Who can go', 'Qualifiers only']]), { c: 'y' });
  }
  const c = courseFor(m.course), ran = d.history.filter((h) => !h.track && h.course === m.course).at(-1), rec = TM.recordList(d).filter((r) => r.k.startsWith(`xc:${m.course}:`)).sort((a, b) => a.time - b.time)[0];
  const sore = sevenOf(d).filter((a) => a.sore || a.injury), adv = m.qualify?.teams;
  return pin(esc(m.name), kv([['When', when], ['Course', esc(c.name), ran ? `You ran the ${esc(ran.meet)} here${ran.teamPlace ? `, ${ordinal(ran.teamPlace)}` : ''}` : esc(c.place)], ['Teams', String(m.nTeams), adv ? adv === 1 ? 'The winning team goes on' : `The top ${adv} teams go on` : ''],
    rec && ['Your record', `${fmtTime(rec.time, 1)}, ${esc(rec.name)}`, rec.s ? `Season ${rec.s}, ${esc(rec.meet)}` : ''],
    ['Running', d.lineup.length === 7 ? 'Your racing seven' : `${d.lineup.length} picked`, sore.map((a) => `${esc(fullName(a))} ${a.injury ? 'is hurt' : `has a sore ${esc(a.sore)}`}`).join('<br>')]]), { c: 'y' });
}
/** how many of a ranking are shown until it's all asked for */
const TOP = 15;
/** A ranking, with you in it. @param {string} title @param {{ id: string, me?: boolean, r: number, rank: number }[]} L @param {Dynasty} d @param {'state' | 'nation'} k @param {'' | 'b'} c */
function rankPin(title, L, d, k, c) {
  const all = k === 'state' ? UI.state : UI.nation, rows = L.filter((x, i) => all || i < TOP || x.me).map((x) => { const t = D.teamName(d, x.id); return `<tr class="${x.me ? 'me' : ''}"><td class="nth">${x.rank}</td><td>${sw(t, 16)}${esc(t.name)}</td><td class="r">${(x.r + 70).toFixed(1)}</td></tr>`; }).join('');
  return pin(title, `<table class="bd-t"><tbody>${rows}</tbody></table>`, { act: L.length > TOP ? lk(`data-full="${k}"`, all ? `Top ${TOP}` : `All ${L.length}`) : '', c, part: k });
}
/** @param {Dynasty} d @returns {Sect} */
function pollTab(d) {
  const nat = rankPin('National', D.poll(d).map((/** @type {{ id: string, me?: boolean, r: number }} */ x, /** @type {number} */ i) => ({ ...x, rank: i + 1 })), d, 'nation', d.tier === 'hs' ? 'b' : '');
  const more = MT.rivalsPanel(d), list = MT.listPanel(d), hs = d.tier === 'hs';
  const st = hs ? rankPin(esc(HL.stateName(HL.stateOf(d.team.id, d.region))), D.stateTable(d), d, 'state', '') : '';
  const to = hs ? pin('Getting to State', `<p style="margin:0">Five teams from each of the ${HL.perState(d.region) / HL.SECT_SIZE} sectionals go to State. The top ${HL.stateAdvance(d.region)} at State go on to the regional.</p>`, { part: 'state' }) : '';
  const asPin = (/** @type {string} */ h, /** @type {string} */ c) => h.replace('class="panel"', `class="pin${c}" data-part="rivals"`), side = asPin(more, ' y') + to + (hs ? asPin(list, '') : '');
  /** @type {Sect['parts']} */ const parts = [...(hs ? [/** @type {const} */ (['state', 'State'])] : []), ['nation', 'National'], ...(more || list ? [/** @type {const} */ (['rivals', 'Rivals'])] : [])];
  return hs ? { c: 'c-3', cols: [st, nat, side], parts } : { c: 'c-3', cols: [nat, asPin(list, ' b'), side], parts };
}
/** @param {{ place: number, indiv?: boolean, label: string, s: number }} t */
function trophy(t) {
  let cls = '', text = t.label;
  if (t.place === 2) cls = 's';
  if (t.place === 3) cls = 'b';
  if (t.place === 1 && !t.indiv) text = 'Team champions, ' + t.label; else if (t.place > 1) text = ordinal(t.place) + ', ' + t.label;
  return `<span class="trophy ${cls}"><i></i>${esc(text)}, S${t.s}</span>`;
}
/** @param {Dynasty} d */
function careerPin(d) {
  /** @typedef {import('../game/manager.js').Stint} Stint */
  const n = (/** @type {Stint} */ s) => (s.to ?? d.season) - s.from + 1;
  const when = (/** @type {Stint} */ s) => {
    if (s.to === undefined) return `Season ${s.from} to now`;
    return s.to === s.from ? `Season ${s.from}` : `Seasons ${s.from} to ${s.to}`;
  };
  const rows = [...d.career].reverse().map((s, i) => /** @type {[string, string, string]} */ ([i ? 'Before' : d.tier === 'pro' ? 'Club' : 'School', `${sw(s, 14)} ${esc(s.name)}`, `${esc(TIER_WORD[s.tier])}. ${when(s)}, ${plural(n(s), 'season')}${s.why ? `, ${esc(s.why)}` : ''}`]));
  return pin(esc(d.coach), `${kv([...rows.slice(0, 1), ['Reputation', String(d.rep)], ...MT.schoolRows(d), ...rows.slice(1)])}${MT.schoolSaid(d)}`);
}
/** the coach's own running, from the career they retired from (game/oldSchool.js) @param {Dynasty} d */
function ranPanel(d) {
  const r = d.ran;
  return r ? pin(`As a runner: ${esc(r.name)}`, `<p style="margin:0 0 8px">${plural(r.seasons, 'season')}, ${plural(r.races, 'race')}, ${plural(r.wins, 'win')}, ${plural(r.titles, 'title')}, peak ${r.peak} OVR</p>${r.best.map((x) => line(esc(x))).join('')}`) : '';
}
/**
 * The ranking you left a season with: after track it isn't the one cross country ended on.
 * @param {NonNullable<Dynasty['hist']>[number]} h
 */
export const ranked = (h) => `${h.rank ? `ranked ${ordinal(h.rank)}` : 'unranked'}${h.trk ? ' after track' : ''}`;
/** @param {NonNullable<Dynasty['hist']>[number]} h */
const seasonLine = (h) => `${h.team ? `${esc(h.team)}, ` : ''}${ranked(h)}`;
/** @param {Dynasty} d @returns {Sect} */
function historyTab(d) {
  const P = (/** @type {string} */ h, c = '') => (h ? h.replace('class="panel"', `class="pin${c}"`) : ''), best = bestEver(d);
  const quit = d.within ? '' : pin('', line('Retire from coaching', 'You get asked once more', lk('data-act="quit"', 'Retire')));
  return { c: 'c-3', cols: [careerPin(d) + ranPanel(d) + P(hallPanel(d)), P(MT.recordsPanel(d), ' b') + (best ? pin('Best ever here', `<div class="frows cj-tops">${best}</div>`) : ''),
    P(MT.seasonsPanel(d, seasonLine), ' y') + (d.trophies.length ? pin('Trophy case', `<div class="trophies">${d.trophies.map(trophy).join('')}</div>`) : '') + P(MT.honorsPanel(d)) + quit] };
}
