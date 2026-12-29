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
import { didScene, onProgram, programBody, sceneCard, teamTab } from './program.js';
import { hallPanel } from './hall.js';
import { reportOf } from '../game/raceReport.js';
import { didMail, eventCard, inbox, mailCard, waiting } from './office.js';
import { hasBudget } from '../game/upgrades.js';
import { bestEver, jobCard, onJob, runnerPage } from './coachJob.js';
import { thisWeek } from '../game/runnerTalk.js';
import { assistant, looks } from '../game/seen.js';
import { partHtml, seenHtml } from './seen.js';
import { oilOn, oilRace, putOil } from '../game/oil.js';
import { bottleHtml } from './bottle.js';
import * as W from '../game/workouts.js';
import * as TUT from './tutorial.js';
import * as TM from '../game/managerTrack.js';
import * as MT from './managerTrack.js';
import { wireSeasons } from './seasons.js';
import * as HL from '../game/hsLeague.js';
import { digestHtml, fold, foldRow, wireFolds, weekBar, offSight } from './digest.js';
import { active as tutOn } from '../game/tutorial.js';
import { schoolPick } from './schoolPick.js';
import { onPage, ask, q, val, logHtml, segButtons, or, plural, BIG, bandPage, panel, tabBar, tableHtml } from './pageKit.js';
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
 *   sw: Record<string, string>, reps: Record<string, number>, strides: boolean, doubles: boolean, all: boolean }} */
const UI = { tab: 'week', grp: 'v', sel: new Set(), focus: 'base', miles: 0,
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
  return `<button class="plan" data-job="${i}" style="min-height:96px;border-left:10px solid ${o.colors[0]}"><b>${esc(o.name)}</b><span>${esc(where)}, prestige ${o.prestige}</span><span class="muted" style="font-size:13px">${esc(offerAttrs(o))}</span> ${step}</button>`;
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
  bandPage(app, {
    crumbs: `<button class="btn ghost small" data-nav="home">← Menu</button><span class="tag">Off-season ${d.season}</span>`,
    title: J.fired ? 'Let go' : 'Job offers', head: verdict, style: 'display:grid;gap:18px', screen: 'mgr-jobs',
    body: `${MT.schoolPanel(d, true)}<p style="margin:0">${esc(season)}Your reputation ${d.rep}${moved}.</p>
      <div class="plan-grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">${J.offers.map((o, i) => offerCard(d, o, i)).join('')}</div>
      <div class="btn-row">${J.fired ? '' : `<button class="btn go" data-stay="1" ${BIG}>Stay at ${esc(d.team.name)}</button>`}</div>`,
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
  bandPage(app, {
    crumbs: `<button class="btn ghost small" data-nav="home">← ${backLabel}</button>`, title: club ? 'Take over a club' : 'Take over a program',
    screen: 'mgr-setup',
    body: `<div class="grid2" style="align-items:start"><div style="display:grid;gap:20px">${club ? '' : jobPicker(/** @type {any} */ (st))}<div class="form-grid">
      <div class="full"><span class="label">Level</span><div class="seg" data-k="tier">${segButtons([['hs', 'High school'], ['college', 'College'], ['pro', 'Pro club']], st.tier)}</div></div>
      <div><span class="label">Team</span><div class="seg" data-k="sex">${segButtons([['M', isHS ? 'Boys' : 'Men'], ['F', isHS ? 'Girls' : 'Women']], st.sex)}</div></div>
      <div class="full"><label class="label" for="m-coach">Your name</label><input type="text" id="m-coach" value="${esc(st.coach)}" maxlength="24"></div>
      ${schoolPicker(st, cPr)}</div>
      ${!club && (st.job ?? 'dist') === 'dist' ? `<div><span class="label">Program</span><div class="plan-grid">${builds}</div></div>` : ''}
      <button class="btn go" id="m-go" style="font-size:22px;min-height:54px;justify-self:start">Take the job</button></div>
      <div style="overflow:hidden;height:340px;display:flex;flex-direction:column;background:${team.colors[0]}">
      <div style="padding:16px 18px 0;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.4)"><div style="font:800 40px/1 var(--cond)">${esc(team.name)}</div><div style="opacity:.85">${club ? `Pro club, ${F ? 'women' : 'men'}` : isHS ? esc(st.region) + ', ' : esc(CONFS[pickT[7]].short) + ', ' + esc(SCHOOL_DIVS[cDiv(pickT)].short) + ' '}${club ? '' : esc(DIVS[div].label)}</div></div>
      <div style="flex:1;min-height:0;position:relative"><canvas id="m-prev" style="position:absolute;inset:0;width:100%;height:100%"></canvas></div></div></div>`,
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
/** @type {Record<string, (d: Dynasty, e: Wk, raceWeek: boolean, skipped: boolean) => string>} */
const TABS = { week: weekTab, roster: rosterTab, team: teamTab, program: programBody, recruit: (d) => MT.recruitTab(d), schedule: schedTab, poll: pollTab, history: historyTab };
/** @param {Dynasty} d */
const tabNames = (d) => /** @type {[string, string][]} */ ([['week', 'This week'], ['roster', 'Roster'], ['team', 'Team'], ...(hasBudget(d) ? [['program', d.tier === 'pro' ? 'Club' : 'Program']] : []), ...(d.tier === 'college' && !d.within ? [['recruit', 'Recruiting']] : []), ['schedule', 'Schedule'], ['poll', 'Rankings'], ['history', 'History']]);
/** @param {App} app @param {Dynasty} d @param {Flash} [flash] */
function hub(app, d, flash) {
  const e = /** @type {Wk} */ (D.current(d)), skipped = D.meetSkipped(d, e), raceWeek = e.type === 'meet' && !skipped;
  const rank = D.poll(d).findIndex((x) => 'me' in x) + 1, track = TM.inTrack(d);
  const nat = rank ? `${ordinal(rank)} ${D.whereNow(d) ?? 'in the country'}` : 'Unranked', stands = d.tier === 'hs' ? `${ordinal(D.stateRank(d))} in the state, ${rank ? `${ordinal(rank)} nationally` : 'unranked nationally'}` : nat;
  const head = `${esc(W.lc(DIVS[D.divOf(d)].label).replace(/^./, (x) => x.toUpperCase()))}, ${esc(d.coach)}. Prestige ${d.prestige}.<br>${stands}.${track ? '' : ` Goal: ${esc(d.goal.text.replace(/^./, (x) => x.toLowerCase()))}`}`;
  let title = D.inSummer(d) ? 'Summer training' : 'Training week';
  const meet = raceWeek ? D.meetOf(e) : null;
  if (meet) title = meet.name;
  bandPage(app, {
    crumbs: `<button class="btn ghost small" data-nav="home">← Menu</button>${d.within ? '<button class="btn ghost small" data-nav="team">Whole team</button>' : ''}<span class="tag">${D.inSummer(d) ? `Summer before season ${d.season}, ${plural(-e.week, 'week')} to go` : `Season ${d.season}, week ${e.week}`}</span>${track ? `<span>${MT.partWord(d)}</span>` : ''}`,
    title: `<span class="swatch" style="background:${d.team.colors[0]};width:.62em;height:.62em;vertical-align:.02em;margin-right:.25em;border:2px solid #fff"></span>${esc(d.team.name)}`,
    head: `<p class="lead">${head}</p>`, style: 'display:grid;gap:22px', screen: 'mgr-hub',
    body: `${tabBar(tabNames(d), UI.tab)}${flash ? digestHtml(flash) : ''}<div id="tab-body">${(TABS[UI.tab] ?? historyTab)(d, e, raceWeek, skipped)}</div>`,
    foot: weekBar(title, weekNote(d, meet), '', weekButtons(d, raceWeek)),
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
      if (b.dataset.tab) { UI.tab = b.dataset.tab; return again(); }
      if (b.dataset.to) { if (UI.tab !== 'week') { UI.tab = 'week'; again(); } return q(b.dataset.to)?.scrollIntoView({ block: 'center' }); }
      if (b.dataset.cj && onJob(app, d, b, meet, () => fieldNow(d, meet), wayBack(app, d))) return;
      if (TR.onClick(app, ctx, b, again, { save })) return;
      if (MT.onEntryClick(d, b)) { save(); return again(); }
      if (onHubClick(d, b) || onProgram(app, d, b, again)) { save(); return again(); }
      if (UI.tab === 'recruit' && MT.onProspectClick(app, d, b)) { save(); return again(); }
      if (b.dataset.ip || b.dataset.ipsel) { onPlanBar(app, d, b); save(); return again(); }
      if (b.dataset.ath && !/** @type {Element} */ (ev.target).closest('select, input')) return athleteCard(app, d, b.dataset.ath);
      if (b.dataset.act) onAct(app, d, b.dataset.act, D.meetOf(e));
    },
  });
  if (UI.tab === 'history') wireSeasons((s) => MT.seasonHtml(d, s));
  guessSummers(d);
  TUT.onHub(app, d, 'manager', save);
}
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
  if (act === 'cols') { // (every column, or the few: the table as it stands, not drawn again)
    UI.all = !UI.all; q('table.roster')?.classList.toggle('few', !UI.all);
    const b = q('[data-act="cols"]'); if (b) b.textContent = colsWord();
    return;
  }
  if (act === 'auto') { D.autoLineup(d); D.saveDynasty(d); hub(app, d); return app.toast('Lineup set.'); } // (a card at the top took a phone's page a screen up from the seven it had set)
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
  if (act === 'watch') runRace(app, { race, ...on, onEnd: rec, onDone: after, onQuit: () => { void runOut(app, race).then(after); } });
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
  const nx = d.sched.slice(d.wi + 1).flatMap((x) => (x.type === 'meet' ? [x] : [])).find((x) => !x.meet.track && !D.meetSkipped(d, x));
  return `<h3>Training week</h3><p class="muted" style="margin:4px 0 0">${nx ? `Next meet: ${nx.meet.name} at ${courseFor(nx.meet.course).name}, week ${nx.week}.` : 'No more meets.'}</p>`;
}
/** @param {Dynasty} d @param {boolean} raceWeek */
function weekButtons(d, raceWeek) {
  if (raceWeek && TM.inTrack(d)) return `<button class="btn go" data-act="meet" ${BIG}>Go to the meet</button><button class="btn" data-act="simmeet">Simulate it</button>`;
  if (raceWeek) return `<button class="btn go" data-act="watch" ${BIG}>Coach the race</button><button class="btn" data-act="sim">Simulate it</button>`;
  const to = D.inSummer(d) ? '' : CA.carryLabel(d);
  let more = to ? `<button class="btn" data-act="train-to">${esc(to)}</button>` : '';
  if (D.inSummer(d)) more = '<button class="btn" data-act="summer">Train through the summer</button>';
  return `<button class="btn dark" data-act="train" ${BIG}>Train this week</button>${more}`;
}
/** What waits for you this week, each a tap from it, for the bar at the bottom ('' when nothing does). @param {Dynasty} d @param {XMeet | null} meet the week's, if you race it */
function weekNote(d, meet) {
  const to = (/** @type {string} */ sel, /** @type {string} */ t) => `<button type="button" class="foot-to" data-to="${sel}">${t}</button>`;
  const sore = d.roster.filter((/** @type {Ath} */ a) => a.sore && !a.injury && a.load !== 'easy').length, box = waiting(d);
  return `${box.now ? to('#inbox', `${box.now} to answer`) : box.all ? to('#inbox', `${box.all} in your inbox`) : ''}${sore ? to('#sore', `${sore} sore`) : ''}${meet?.champ && !CO.talkFor(d) ? to('#talk', 'Team talk') : ''}${thisWeek(d) && !D.inSummer(d) ? to('#job', 'Somebody to talk to') : ''}`;
}
/** @param {Dynasty} d */
function sevenPanel(d) {
  const seven = sevenOf(d), avg = seven.length ? seven.reduce((s, a) => s + freshness(a), 0) / seven.length : 0;
  const row = (/** @type {Ath} */ a, /** @type {number} */ i) => `<div data-ath="${a.id}" style="display:grid;grid-template-columns:1.6em minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line);cursor:pointer"><b class="num" style="font:800 18px var(--cond)">${i + 1}</b><span>${a.id === d.packLeader ? '★ ' : ''}<b>${esc(fullName(a))}</b> <span class="muted" style="font-size:13px">${esc(TM.yrText(d, a, D.yrLabel))}, ${TACT[a.tactic].label}, ${esc(PERS[a.pers]?.label ?? '')}</span> ${buyBar(a)}</span>${stateTag(a)}${seenHtml(d, a)}</div>`;
  return panel('', `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap"><h3>Racing seven</h3><button class="btn small" data-act="auto">Best seven</button></div><p class="muted" style="font-size:14px;margin:0 0 8px">Readiness ${signPct(avg)}. ★ pack leader.</p>${seven.map(row).join('')}${seven.length < 7 ? `<p class="muted">Only ${seven.length} in the lineup.</p>` : ''}`, TM.inTrack(d) ? ' hidden' : '');
}
/** @param {Dynasty} d @param {Wk} e @param {boolean} raceWeek @param {boolean} skipped */
function weekTab(d, e, raceWeek, skipped) {
  const meet = D.meetOf(e), g = UI.grp, v = g === 'v', plan = CO.planOf(d, g), rw = raceWeek && v;
  const wk = W.buildWeek(plan, { raceWeek: rw, through: plan.through }), notes = d.log.slice(0, 8);
  const grps = [['v', `${squad(d, 'v')}, ${d.lineup.length}`], ['jv', `${squad(d, 'jv')}, ${d.roster.length - d.lineup.length}`]];
  const r = D.weekRisk(d);
  return `<div class="hub"><div class="week-card">${TUT.link('manager')}${weekHead(d, e, raceWeek, skipped)}${D.inSummer(d) ? '' : jobCard(d, { meet: raceWeek && !TM.inTrack(d) && meet && !D.indivOf(d, meet).length ? meet : null })}${inbox(d)}${raceWeek && meet?.champ ? talkCard(d) : ''}${soreCard(d)}
    <div class="seg grp-tabs" style="margin-top:14px">${grps.map(([k, l]) => `<button data-grp="${k}" class="${g === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <p class="wk-plan">${esc(TR.planLine(plan))} <span class="muted">${d.auto ? "Coach's plan" : 'Your own plan'}.</span></p>
    ${TR.weekGrid(wk)}${raceWeek ? bottleHtml(d, meet, D.meetForecastFor(d, meet)?.temp) : ''}${r >= 0.06 ? `<p class="wk-fit warn">${riskLine(d, r)}</p>` : ''}
    ${fold('team', 'Change the week', `<div class="tplan">${TR.seasonStrip(d)}${TR.planEditor(mgCtx(d, g), wk, { raceWeek: rw, champ: !!meet?.champ, label: v ? "The racing seven's week" : "Everyone else's week" })}</div>
    <div class="muted" style="font-size:14px" id="risk">${riskLine(d, r)}</div>`, tutOn(d))}</div>
    <div class="${offSight()}" style="display:grid;gap:18px;align-content:start">${TM.inTrack(d) ? MT.entriesPanel(d) + MT.listPanel(d) : ''}${sevenPanel(d)}${teamWorkoutPanel(d)}<div><h3 style="font-size:22px;margin-bottom:8px">Notebook</h3>${logHtml(notes.map((/** @type {{ kind: string, text: string }} */ l) => ({ t: l.text, k: l.kind })))}</div></div></div>`;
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
  return `<div class="decide"><span class="label">Pick a summer</span>${on ? '' : '<p class="muted">Picking one puts the coach\'s plan back on.</p>'}<div class="dopts three summers">${Object.entries(CO.SUMMERS).map(opt).join('')}</div></div>`;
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
/** @param {Dynasty} d */
function soreCard(d) {
  const sore = d.roster.filter((/** @type {Ath} */ a) => a.sore && !a.injury), left = sore.filter((a) => a.load !== 'easy').length;
  if (!sore.length) return summerCard(d);
  const all = `<button class="btn ${left ? 'go' : ''}" data-easeall="1" ${left ? '' : 'disabled'}>${left ? left > 2 ? `Ease off all ${left}` : left > 1 ? 'Ease off both' : 'Ease off the last one' : 'All easing off ✓'}</button>`;
  return summerCard(d) + soreList(sore, sore.length > 1 ? all : '');
}
/** @param {Ath[]} sore @param {string} all the button for all of them */
function soreList(sore, all) {
  return `<div class="decide" id="sore"><span class="label">Sore runners</span>${sore.map((/** @type {Ath} */ a) => `<div class="sore-row"><span><b>${esc(fullName(a))}</b>, sore ${esc(a.sore)}</span><button class="btn small ${a.load === 'easy' ? 'dark' : ''}" data-ease="${a.id}">${a.load === 'easy' ? 'Easing off ✓' : 'Ease off'}</button></div>`).join('')}${all ? `<div class="btn-row" style="margin-top:12px">${all}</div>` : ''}</div>`;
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
function teamWorkoutPanel(d) {
  const tw = d.tw;
  if (!tw) return '';
  const groups = Object.entries(tw.groups).flatMap(([g, G]) => (G ? [/** @type {const} */ ([g, G])] : []));
  if (!groups.length) return '';
  const grp = (/** @type {readonly [string, TwGroup]} */ [g, G]) => `<span class="label" style="margin-top:8px">${squad(d, g)}, ${esc(SESSIONS[G.key].label)}: ${esc(G.line)}</span>${tableHtml(['Runner', [['tempo', 'fartlek'].includes(G.key) ? 'Pace /mi' : 'Avg rep', 'class="r"'], ['vs target', 'class="r"'], 'Felt', ['5K shape', 'class="r"']], G.rows.map(twRow(d)).join(''), 'tw')}`;
  return panel('', `<div class="fc-h"><h3>Team workouts</h3><span class="muted" style="font-size:14px">${tw.w < 1 ? 'Summer' : `Week ${tw.w}`}</span></div>${groups.map(grp).join('')}`);
}

/** what the coach has learned of how a runner responds @param {Ath} a */
function respLine(a) {
  const notes = CO.responseNotes(a);
  if (!notes.length) return '<p class="muted" style="margin:-6px 0 10px;font-size:14px">Still learning how they respond to training.</p>';
  return `<p style="margin:-6px 0 10px;font-size:14px"><b>Coach's notes:</b> ${esc(notes.join(', '))}. Built for about ${Math.round(a.base ?? CO.mpw(a))} miles a week now.</p>`;
}
/** @param {Dynasty} d @param {Ath} a */
function rosterRow(d, a) {
  const inL = d.lineup.includes(a.id);
  const pick = (/** @type {string} */ attr, /** @type {string} */ label, /** @type {Record<string, { label: string }>} */ opts, /** @type {string} */ on) => `<select data-${attr}="${a.id}" aria-label="${label}">${Object.entries(opts).map(([k, t]) => `<option value="${k}" ${on === k ? 'selected' : ''}>${t.label}</option>`).join('')}</select>`;
  return `<tr class="${inL ? 'mine' : ''}"><td><input type="checkbox" data-sel="${a.id}" ${UI.sel.has(a.id) ? 'checked' : ''} aria-label="Select for a plan"></td><td><input type="checkbox" data-in="${a.id}" ${inL ? 'checked' : ''} aria-label="In the racing seven"></td><td><input type="radio" name="pl" value="${a.id}" ${d.packLeader === a.id ? 'checked' : ''} ${inL ? '' : 'disabled'} aria-label="Pack leader"></td><td><button class="linkish" data-ath="${a.id}">${d.packLeader === a.id ? '★\u00a0' : ''}${esc(fullName(a))}</button>${d.project === a.id ? ' <span class="tag green" title="Your development project">Project</span>' : ''}${a.walk && d.tier !== 'pro' ? ' <span class="tag" title="Walk-on">W/O</span>' : ''}</td><td>${d.tier === 'pro' ? a.age : esc(TM.yrText(d, a, D.yrLabel))}</td><td class="r">${seenHtml(d, a)}</td><td class="r num" title="Miles a week, last eight weeks">${CO.mpw(a)}</td><td class="r num" title="The miles a week they are built for">${Math.round(a.base ?? CO.mpw(a))}</td><td class="r num" title="The most miles a week they have held for a month">${Math.round(a.peak ?? CO.mpw(a))}</td><td>${planText(d, a)}</td>${ATTRS.map((x) => `<td>${partHtml(d, a, a.a[x.k], x.k)}</td>`).join('')}<td class="pers">${esc(PERS[a.pers]?.label ?? '')}</td><td>${buyBar(a)}</td><td class="r num">${CO.shapeText(a)}</td><td>${pick('tac', 'Racing style', TACT, a.tactic)}</td><td>${pick('load', 'Training load', D.LOADS, or(a.load, 'normal'))}</td><td>${stateTag(a, true)}${!a.injury && !(D.inSummer(d) && d.tier === 'hs') && CO.jumpOf(a, CO.planFor(d, a).miles) > 1.3 ? ' <span class="tag red" title="This plan is a bigger jump than they can safely take: more than half again what they have run the last month, or more than about 5% past their peak. A risk of injury, and of them quitting">Big jump</span>' : ''}</td></tr>`;
}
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
  return `<div class="decide" style="margin-bottom:12px"><span class="label">${plural(n, 'runner')} ticked</span><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="seg">${[['all', 'All'], ['v', squad(d, 'v')], ['jv', squad(d, 'jv')], ['none', 'None']].map(([k, l]) => `<button data-ipsel="${k}">${l}</button>`).join('')}</span>
    <select id="ip-focus" aria-label="Focus" style="width:auto">${Object.entries(FOCI).map(([k, f]) => `<option value="${k}" ${UI.focus === k ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}</select>
    <input id="ip-miles" type="number" min="${M.min}" max="${M.max}" step="1" value="${UI.miles}" style="width:5em" aria-label="Miles a week"> mi
    ${sessionPicks()}
    <button class="btn small dark" data-ip="apply">Apply to ticked</button><button class="btn small" data-ip="build" title="From what they run now up to the group: quickly back to mileage they have run before, about 5% a week past their peak">Build up</button><button class="btn small" data-ip="group">Back to group plan</button></div></div>`;
}
const colsWord = () => (UI.all ? 'Fewer columns' : 'All columns');
/** @param {Dynasty} d */
function rosterTab(d) {
  const inL = (/** @type {Ath} */ a) => +d.lineup.includes(a.id);
  const rows = [...d.roster].sort((/** @type {Ath} */ a, /** @type {Ath} */ b) => (inL(b) - inL(a)) || looks(d, b) - looks(d, a));
  /** @type {(string | [string, string])[]} */
  const cols = ['Sel', 'Runs', 'PL', 'Name', d.tier === 'pro' ? 'Age' : 'Yr', ['Looks', 'title="What you make of them: dark stars now, gray ones what they could be"'], ['Miles', 'class="r" title="Miles a week, last eight weeks"'], ['Base', 'class="r" title="The miles a week they are built for"'], ['Peak', 'class="r" title="The most miles a week they have held for a month"'], 'Plan', ...ATTRS.map((x) => /** @type {[string, string]} */ ([x.short, `title="${esc(x.label)}"`])), 'Type', 'Buy-in', ['5K shape', 'class="r"'], 'Style', 'Load', 'Status'];
  return `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px"><button class="btn small" data-act="auto">Pick the best seven</button><span class="muted">${d.lineup.length}/7 picked</span><button class="btn small" data-act="cols" style="margin-left:auto">${colsWord()}</button></div>${tableHtml(cols, rows.map((a) => rosterRow(d, a)).join(''), `res roster${UI.all ? '' : ' few'}`)}<details class="roster-peek"><summary>What the columns mean</summary><p class="muted" style="font-size:14px">Looks: what you ${assistant(d) ? `and Coach ${esc(assistant(d))} ` : ''}make of them. Dark stars are now, gray ones what they could be. Every race and week makes it surer. A ? is a guess so far. ★ and PL: pack leader. Miles: a week, last eight weeks. Base: the miles they're built for. It takes months to build and raises their ceiling. Peak: the most they've held for a month. Past it, add about 5% a week. Big jumps get runners hurt, and some quit.</p></details>
    <div class="frows" style="margin-top:14px">${foldRow('plans', 'Individual plans', 'Miles, workouts', planBar(d))}</div>`;
}

/** @param {Dynasty} d @param {Ath} a */
function athleteLines(d, a) {
  const best = Object.entries(a.best ?? {}).map(([k, t]) => { const [c, dist] = k.split(':'); return `${courseFor(c).name} ${xcDist(+dist)}: <b>${fmtTime(t)}</b>`; });
  const brt = D.bestRating(d, a);
  if (brt) best.unshift(`Best rating <b>${brt.pts}</b>${brt.meet ? ` (${esc(brt.meet)}, S${brt.s})` : ''}, worth ${fmtTime(brt.flat, 0)} for ${eventName(brt.ev)} on a flat track`);
  let hurt = '';
  if (a.injury) hurt = `, <b style="color:var(--flag)">injured, ${a.injury} wk</b>`; else if (a.sore) hurt = `, <b style="color:var(--flag)">sore ${esc(a.sore)}</b>`;
  const P = /** @type {Pers} */ (PERS[a.pers]);
  return `<p style="margin:14px 0 4px">Fitness ${Math.round(a.fitness * 100)}%, fatigue ${Math.round(a.fatigue * 100)}%, morale ${Math.round((a.morale ?? 0.6) * 100)}%${hurt}</p><p style="margin:0 0 4px"><b>${esc(P.label)}</b>: ${esc(P.sub)} Buy-in ${buyBar(a)} ${Math.round(a.buy * 100)}%, in ${CO.shapeText(a)} shape for 5K${a.walk ? d.tier === 'pro' ? ', unpaid' : ', walk-on' : ''}.</p><p style="margin:0 0 4px;font-size:14px">Plan: ${planText(d, a)}. Last eight weeks: ${(a.miHist ?? []).join(', ')} mi.</p>${best.length ? `<p class="muted" style="font-size:14px;margin:0">${best.join(', ')}</p>` : ''}`;
}
/** @param {Dynasty} d @param {Ath} a */
function redshirtButton(d, a) { if (TM.isRedshirt(d, a)) return '<button class="btn dark" data-x="rs">Redshirting ✓</button>'; return TM.canRedshirt(d, a) ? '<button class="btn" data-x="rs">Redshirt this year</button>' : ''; }
/** @param {App} app @param {Dynasty} d @param {string} id */
function athleteCard(app, d, id) {
  const a = D.byId(d, id);
  if (!a) return;
  const proj = d.project === a.id;
  const m = app.modal(`<div class="mt-card" style="display:grid;grid-template-columns:150px minmax(0,1fr);gap:18px;align-items:start"><div style="height:190px;overflow:hidden;position:relative"><canvas id="ac" style="position:absolute;inset:0;width:100%;height:100%"></canvas></div><div><h3 style="margin:0">${esc(fullName(a))}</h3><p class="muted" style="margin:2px 0 10px">${d.tier === 'pro' ? '' : `${D.yrLabel(a.yr)}, `}${d.tier === 'pro' ? 'Age' : 'age'} ${a.age}, ${CO.mpw(a)} miles a week</p><p class="big-sst" style="margin:0 0 10px">${seenHtml(d, a)}</p>${respLine(a)}<div class="sees">${ATTRS.map((x) => `<div title="${esc(x.tip)}"><span>${x.label}</span>${partHtml(d, a, a.a[x.k], x.k)}</div>`).join('')}</div></div></div>${athleteLines(d, a)}${MT.athleteTrack(d, a)}<div class="btn-row" style="margin-top:14px"><button class="btn dark" data-x="more">How ${a.sex === 'F' ? 'she' : 'he'}'s doing</button><button class="btn ${proj ? 'dark' : ''}" data-x="project">${proj ? 'Your project ✓' : 'Make them your project'}</button>${redshirtButton(d, a)}<button class="btn" data-x="close">Close</button></div>${d.tier === 'college' ? '<p class="muted" style="font-size:13px;margin:8px 0 0">A redshirt trains all year but races only open meets, unattached, and keeps the year of eligibility. Once a career.</p>' : ''}<p class="muted" style="font-size:13px;margin:8px 0 0">You can have one project at a time, and they get 30% more from training.</p>`);
  animateRunner(/** @type {HTMLCanvasElement} */ (q('#ac')), () => a, () => d.team, d.team.colors[0]);
  m.onclick = (e) => {
    const x = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-x]'))?.dataset.x;
    if (x === 'more') { app.closeModal(); return runnerPage(app, d, a, wayBack(app, d)); }
    if (x === 'project') d.project = proj ? null : a.id;
    if (x === 'rs') { TM.redshirt(d, a.id, !TM.isRedshirt(d, a)); if (d.lineup.length < 7) D.autoLineup(d); }
    if (e.target === m || x) app.closeModal();
    if (x === 'project' || x === 'rs') { D.saveDynasty(d); hub(app, d); }
  };
}

/** @param {number} w @param {number} now */
function when(w, now) { if (w === now) return 'now'; return w < now ? 'done' : ''; }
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
/** @param {Dynasty} d */
function schedTab(d) {
  const wk = D.current(d).week, trk = TM.inTrack(d);
  const li = (/** @type {MeetWk} */ x) => {
    const r = /** @type {Res | undefined} */ (d.results[trk ? `${d.season}:${d.part}:${x.meet.key}` : `${d.season}:${x.meet.key}`]);
    const sk = x.week <= wk && !r && D.meetSkipped(d, x);
    const sub = trk ? `${esc(or(x.meet.venue?.name, or(courseById(x.meet.course)?.name, '')))}${x.meet.champ ? ', championship' : ''}${x.meet.needs ? ', qualifiers only' : ''}${x.meet.relays ? ', relays' : ''}` : `${esc(courseFor(x.meet.course).name)}, ${x.meet.nTeams} teams${x.meet.needs ? ', must qualify' : ''}`;
    return `<li class="${when(x.week, wk)}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}<small>${sub}</small></span><span class="rs">${schedResult(r, trk, sk)}</span></li>`;
  };
  return `<ul class="sched" style="max-width:820px">${meetsOf(d).map(li).join('')}</ul>`;
}
/** @param {Dynasty} d */
function pollTab(d) {
  const rows = D.poll(d).map((/** @type {{ id: string, me?: boolean, r: number }} */ x, /** @type {number} */ i) => {
    const t = D.teamName(d, x.id);
    return `<tr class="${x.me ? 'me' : ''}"><td class="pl">${i + 1}</td><td>${sw(t, 16)}${esc(t.name)}</td><td class="r">${(x.r + 70).toFixed(1)}</td></tr>`;
  }).join('');
  const st = d.tier === 'hs' ? D.stateTable(d).map((x) => { const t = D.teamName(d, x.id); return `<tr class="${x.me ? 'me' : ''}"><td class="pl">${x.rank}</td><td>${sw(t, 16)}${esc(t.name)}</td><td class="r">${(x.r + 70).toFixed(1)}</td></tr>`; }).join('') : '';
  const stH = st ? `<div style="max-width:640px"><h3 style="margin:0 0 8px">${esc(HL.stateName(HL.stateOf(d.team.id, d.region)))}</h3>${tableHtml(['#', 'School', ['Rating', 'class="r"']], st, 'res')}<p class="muted" style="font-size:14px">Five teams from each of the ${HL.perState(d.region) / HL.SECT_SIZE} sectionals go to State; the top ${HL.stateAdvance(d.region)} at State go on to the regional.</p></div>` : '';
  return `<div class="grid2" style="align-items:start">${stH}<div style="max-width:640px">${st ? '<h3 style="margin:0 0 8px">National</h3>' : ''}${tableHtml(['#', d.tier === 'pro' ? 'Club' : 'Program', ['Rating', 'class="r"']], rows, 'res')}</div></div><div class="grid2" style="align-items:start;margin-top:20px">${MT.rivalsPanel(d)}${MT.listPanel(d)}</div>`;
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
function careerPanel(d) {
  /** @typedef {import('../game/manager.js').Stint} Stint */
  const n = (/** @type {Stint} */ s) => (s.to ?? d.season) - s.from + 1;
  const when = (/** @type {Stint} */ s) => {
    if (s.to === undefined) return `Season ${s.from} to now`;
    return s.to === s.from ? `Season ${s.from}` : `Seasons ${s.from} to ${s.to}`;
  };
  const rows = d.career.map((s) => `<p style="margin:0 0 8px">${sw(s, 14)} <b>${esc(s.name)}</b>, ${esc(TIER_WORD[s.tier].toLowerCase())}<br><span class="muted" style="font-size:14px">${when(s)}, ${plural(n(s), 'season')}${s.why ? `, ${esc(s.why)}` : ''}</span></p>`).join('');
  return panel(`Coaching career: ${esc(d.coach)}`, `${rows}<p class="muted" style="margin:0;font-size:14px">Reputation ${d.rep}.</p>`);
}
/** the coach's own running, from the career they retired from (game/oldSchool.js) @param {Dynasty} d */
function ranPanel(d) {
  const r = d.ran;
  return r ? panel(`As a runner: ${esc(r.name)}`, `<p style="margin:0 0 8px">${plural(r.seasons, 'season')}, ${plural(r.races, 'race')}, ${plural(r.wins, 'win')}, ${plural(r.titles, 'title')}, peak ${r.peak} OVR</p>${r.best.length ? `<div class="chips">${r.best.map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div>` : ''}`) : '';
}
/**
 * The ranking you left a season with: after track it isn't the one cross country ended on.
 * @param {NonNullable<Dynasty['hist']>[number]} h
 */
export const ranked = (h) => `${h.rank ? `ranked ${ordinal(h.rank)}` : 'unranked'}${h.trk ? ' after track' : ''}`;
/** @param {NonNullable<Dynasty['hist']>[number]} h */
const seasonLine = (h) => `${h.team ? `${esc(h.team)}, ` : ''}${ranked(h)}`;
/** @param {Dynasty} d */
function bestPanel(d) { const h = bestEver(d); return h && panel('Best ever here', `<div class="frows cj-tops">${h}</div>`); }
/** @param {Dynasty} d */
function historyTab(d) {
  return `<div class="grid2" style="align-items:start">${careerPanel(d)}${ranPanel(d)}${MT.schoolPanel(d, true)}${d.trophies.length ? panel('Trophy case', `<div class="chips">${d.trophies.map(trophy).join('')}</div>`) : ''}${MT.honorsPanel(d)}${hallPanel(d)}${MT.recordsPanel(d)}${bestPanel(d)}${MT.seasonsPanel(d, seasonLine)}</div>${d.within ? '' : '<div class="btn-row" style="margin-top:20px"><button class="btn small ghost" data-act="quit">Retire from coaching</button></div>'}`;
}
