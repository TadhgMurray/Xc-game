// Career mode screens: the week's hub, the season's end, and the steps between seasons. The new
// career form is in careerCreate.js, the hub's panels in careerPanels.js, the track season in
// careerTrack.js.

import { once } from './settle.js';
import { esc, fmtTime, ordinal, stop } from '../util.js';
import { ATTRS, TACTICS, ovr, fullName } from '../sim/athlete.js';
import { courseById, eventIn, eventName, meetDistance, xcDist } from '../data/courses.js';
import { meetTimeText } from '../data/hours.js';
import { FOCUS, freshness, siteName, INJURIES, injuryName, weeksOut, has } from '../game/training.js';
import * as K from '../game/career.js';
import { fieldLine } from '../game/hsFall.js';
import { partOf } from '../game/awards.js';
import * as R from '../game/recruiting.js';
import * as T from '../game/track.js';
import { PHILOSOPHY, scholLabel, coachOf } from '../game/programs.js';
import { recruitingBoard, offseasonScreen } from './recruiting.js';
import { aheadMeet, leaveMeet } from './aheadMeet.js';
import { runRace } from './raceScreen.js';
import { showResults } from './results.js';
import { bestsPanel } from './bests.js';
import { bestResult } from '../game/bests.js';
import * as TR from './training.js';
import * as WO from '../game/workouts.js';
import * as CA from '../game/carryOn.js';
import * as TL from '../game/trial.js';
import { goalPage, goalEndHtml } from './goal.js';
import { inJv } from '../game/varsity.js';
import { canSkip, canStudy } from '../game/early.js';
import { careerSeason, wireSeasons,  } from './seasons.js';
import * as MM from '../game/myMeets.js';
import { winterPages, proEndHtml, trackEndHtml, proPage, mark, signing } from './proLife.js';
import * as PL from '../game/proLife.js';
import * as PR from '../game/pastRunners.js';
import { endPanels, wirePast } from './pastRunners.js';
import { todoPage } from './stillToDo.js';
import { askNow } from '../game/stillToDo.js';
import { workPage } from './yearWork.js';
import { askWork } from '../game/yearWork.js';
import { mostMiles } from '../game/offers.js';
import { fansPage } from './followers.js';
import { startFame, } from '../game/followers.js';
import { digestHtml, foldRow, wide, wireFolds } from './digest.js';
import { wordAfter } from './chute.js';
import { talkAfter } from './interview.js';
import { rivalsHere, rivalsPage } from './rivals.js';
import * as TUT from './tutorial.js';
import { active as tutOn } from '../game/tutorial.js';
import { setCareerOwner } from '../game/profiles.js';
import { setBookCareer } from '../game/records.js';
import { $, $opt, hit, courseOf, teamScores } from './screenTypes.js';
import { wayLine, whyNotState } from '../game/homeState.js';
import { onPage, ask, panel, tableHtml, BIG } from './pageKit.js';
import { createCareer } from './careerCreate.js';
import { slotPicker, KEPT } from './slots.js';
import { oilRace, putOil } from '../game/oil.js';
import { bottleHtml } from './bottle.js';
import { asks, besideWeek, mainOf, placesOf, sectionOf, whereYou } from './careerBook.js';
import { act, bookBand, bookPage, part, sec, setTab, showIn } from './logbook.js';
import { overPage, PART_IS, seasonPages } from './careerEnds.js';
import { partNow } from '../game/howFar.js';
import {
  stars, potStars, pct, sgn, wks, newsLines, roundA, WHY_SHORT, trophyCls, meter, formGuide, selectionLine, riskLine, gainLines, healthMeter, hurtLine,
  niggleCard, rehabCard, formLine, bodySeasonPanel, bodyHist,
} from './careerPanels.js';
import { fcText, fcMore, wayHtml, trackMeetHead, trackRecordsPanel, eventPicker, trackMeet, weekCls, scratchRow } from './careerTrack.js';
import { runOut } from './runOut.js';
import { tfScreen, movePage } from './tfHub.js';
import * as TF from '../game/tfCareer.js';

export { animateRunner } from './careerCreate.js';
export { fcText, fcMore } from './careerTrack.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Career} Career */
/** @typedef {import('./screenTypes.js').Athlete} Athlete */
/** @typedef {import('./screenTypes.js').Meet} Meet */
/** @typedef {import('./screenTypes.js').SchedEntry} SchedEntry */
/** @typedef {import('./screenTypes.js').HistoryEntry} HistoryEntry */
/** @typedef {import('./screenTypes.js').Course} Course */
/** @typedef {import('./screenTypes.js').DivKey} DivKey */
/** @typedef {import('./screenTypes.js').Line} Line */
/** @typedef {import('./screenTypes.js').Flash} Flash */
/** @typedef {import('./careerTrack.js').Entry} Entry */
/** @typedef {import('./careerTrack.js').Going} Going */
/** @typedef {{ head?: string, atMeet?: string, together?: string | null, allWeeks?: boolean, onAct?: (act: string | undefined) => boolean }} Turn */
/** @typedef {(app: App, c: Career, flash?: Flash | null) => void} Route */
/** @typedef {import('../game/programs.js').Program} Program */
/** @typedef {import('../game/careerMeet.js').Squad} Squad */

/** @param {string} id */
const courseAt = (id) => /** @type {Course | undefined} */ (courseOf(id));
/** @param {string | undefined} id */
const courseName = (id) => courseOf(String(id ?? ''))?.name ?? String(id ?? 'Course');
const INJ = /** @type {Partial<Record<string, { label: string }>>} */ (INJURIES);
const FOCI = /** @type {Record<string, { label: string }>} */ (FOCUS);
const PHIL = /** @type {Record<string, { label: string, sub: string, detail: string }>} */ (PHILOSOPHY);
const TACTIC = /** @type {Record<string, { label: string, tip: string }>} */ (TACTICS);
const planCard = /** @type {(c: Career, wk: unknown, o: { raceWeek: boolean, champ: boolean, injured: boolean, collegeCoach: { why: string } | null }) => string} */ (/** @type {unknown} */ (TR.planCard));
const careerCtx = /** @type {(c: Career, o: { autoFn: () => void }) => ReturnType<typeof TR.careerCtx>} */ (/** @type {unknown} */ (TR.careerCtx));
const board = /** @type {(app: App, c: Career, o: { signing?: boolean, back?: () => void, onSign?: () => void, onPro?: () => void, onBack?: () => void, shell?: () => Shell | undefined }) => void} */ (/** @type {unknown} */ (recruitingBoard));

export const hasCareer = () => !!K.loadCareer();
/** the career being played, or an error for the menu to report (main.js) @param {App} app */
function openCareer(app) {
  const c = K.loadCareer();
  if (!c) throw new Error('The career save won\'t read');
  careerScreen(app, c);
}
/** the new career form; its back button goes to `back` @param {App} app @param {() => void} [back] */
const startCareer = (app, back) => createCareer(app, (nc) => hub(app, nc), back);
/** Career on the menu: the saved careers to pick from, or (with none) a new one. @param {App} app */
export function careerEntry(app) {
  slotPicker(app, { slots: K.careerSlots, title: 'Career', noun: 'career', past: (raw) => { const c = K.migrateCareer(raw); return c && PR.hasRaced(c) ? () => PR.keepCareer(c) : null; }, newLabel: 'New career', screen: 'career-slots',
    open: () => openCareer(app), create: (back) => startCareer(app, back) });
}
/** Continue career on the menu: straight into the career played last. @param {App} app */
export function continueCareer(app) {
  const s = K.careerSlots.latest();
  if (!s || !K.careerSlots.activate(s.id)) { careerEntry(app); return; }
  openCareer(app);
}
/** @type {Route | null} */
let sharedRoute = null;
/** @type {Route | null} */
let teamRoute = null;
/** @param {Route} fn */
export const setSharedRoute = (fn) => { sharedRoute = fn; };
/** @param {Route} fn */
export const setTeamRoute = (fn) => { teamRoute = fn; };
/** @type {((app: App, c: Career) => Turn | null) | null} */
let hubExtra = null;
/** @param {(app: App, c: Career) => Turn | null} fn */
export const setHubExtra = (fn) => { hubExtra = fn; };

/** @type {Partial<Record<string, (app: App, c: Career) => void>>} */
const PHASE_SCREEN = { recruit: signingDay, offseason, portal: offseason, 'pro-decision': proDecision, retire: summary };
/** @param {App} app @param {Career} c */
export function careerScreen(app, c) {
  if (TF.isTf(c)) { tfHub(app, c); return; }
  const fn = c.phase ? PHASE_SCREEN[c.phase] : undefined;
  if (fn) { fn(app, c); return; }
  if (PL.pending(c)) { winter(app, c, () => hub(app, c)); return; }
  (c.wi >= c.sched.length ? seasonEnd : hub)(app, c);
}
/** A pro's winter begins: what's still to do, when it's time to ask, what to work on from 26, then the races and the money. @param {App} app @param {Career} c @param {() => void} done */
function winter(app, c, done) {
  const races = () => winterPages(app, c, done), pages = () => { if (askWork(c)) workPage(app, c, races); else races(); };
  if (askNow(c)) todoPage(app, c, pages); else pages();
}
/** A career in the sprints, jumps, throws or multis has its own pages (tfHub.js), and these of ours. @param {App} app @param {Career} c @param {Flash | null} [flash] */
function tfHub(app, c, flash) {
  setCareerOwner(c.profile); setBookCareer(c);
  tfScreen(app, c, flash, { signing: signingDay, offseason, over: proDecision, summary, askRetire, askAbandon, recruiting: (a, k, done) => board(a, k, { back: done }), open: tfOpen });
}
/** @param {App} app @param {Career} c @param {Flash | null} [flash] */
const tfOpen = (app, c, flash) => (TF.isTf(c) ? tfHub(app, c, flash) : hub(app, c, flash));
/** @param {App} app @param {Career} c */
const back = (app, c) => (/** @type {Flash} */ flash, /** @type {boolean} */ over) => (over ? seasonEnd : hub)(app, c, flash);

// ---------------------------------------------------------------- hub
/**
 * @typedef {{
 *   e: SchedEntry, meet: Meet | null, skipped: boolean, raceWeek: boolean, trk: boolean, prog: Program | null,
 *   outWhy: import('../game/career.js').Out | null, pending: 'rehab' | 'niggle' | null, sq: Squad | null,
 *   cp: ReturnType<typeof K.coachPlanFor>, onPlan: boolean, ten: Entry | null, going: Going | null, tRuns: boolean, iRace: boolean, nextMeet: SchedEntry | undefined,
 * }} Week
 */
/** @param {string} v @returns {v is K.NiggleMode} */
const isNiggleMode = (v) => v === 'train' || v === 'cross' || v === 'rest';
/** @param {string} v @returns {v is K.RehabPlan} */
const isRehab = (v) => v === 'rest' || v === 'cross' || v === 'physio';
/** @param {string | undefined} v @returns {v is K.Tactic} */
const isTactic = (v) => v !== undefined && Object.hasOwn(TACTICS, v);
/** @param {Week} W */
function meetOf(W) { if (!W.meet) throw new Error('no meet this week'); return W.meet; }
/** @param {Athlete} a @returns {Week['pending']} */
function pendingOf(a) {
  const b = a.body;
  if (a.injury > 0) return b?.inj && !b.inj.chosen ? 'rehab' : null;
  return b?.flare ? 'niggle' : null;
}

/** @param {Career} c @returns {Week} */
function weekOf(c) {
  const e = K.weekNow(c), skipped = K.meetSkipped(c, e), meet = K.meetOf(e), raceMeet = skipped ? null : meet, raceWeek = !!raceMeet;
  const prog = K.program(c), outWhy = K.outThisWeek(c), cp = K.coachPlanFor(c), trk = !!T.inTrack(c);
  const sq = raceMeet ? K.squadFor(c, raceMeet, { injured: !!outWhy, why: outWhy ?? 'injured' }) : null;
  const ten = trk && raceMeet ? T.trackEntry(c, raceMeet, { injured: !!outWhy }) : null;
  const going = T.meetInProgress(c, meet), tRuns = going && meet ? T.nextEvent(c, meet) != null : !!ten?.runs;
  return {
    e, meet, skipped, raceWeek, trk, prog, outWhy, pending: pendingOf(c.ath), sq, cp, ten, going, tRuns,
    onPlan: !!cp && cp.focus === c.plan.focus && Math.abs(cp.miles - c.plan.miles) <= 5,
    iRace: raceWeek && !outWhy && !!(trk ? tRuns : sq?.runs),
    nextMeet: c.sched.slice(c.wi + 1).find((x) => x.type === 'meet' && !K.meetSkipped(c, x)),
  };
}

/** Where a course is, without the town said twice (Elgoibar is in Elgoibar). @param {{ name: string, place?: string }} x */
const placeOf = ({ name, place = '' }) => (place.startsWith(`${name}, `) ? place.slice(name.length + 2) : place);
/** @param {Career} c @param {Week} W */
function weekHead(c, W) {
  const meet = W.meet, end = W.raceWeek ? PR.lastRace(c, meet, !!W.nextMeet) : '';
  if (!meet) return `<h3>${W.trk && c.wi < 2 ? 'Winter training' : 'Training week'}</h3>${needHtml(c, null)}`;
  const said = end ? `<p class="selline"><b>${end}.</b> ${c.ath.injury > 0 ? '' : esc(PR.watching(c))}</p>` : ''; // (nobody comes to a race you miss hurt)
  if (W.trk && W.raceWeek) return trackMeetHead(c, meet, W.ten, W.going) + needHtml(c, meet) + said;
  if (W.raceWeek) {
    const course = courseAt(meet.course), fc = K.meetForecastFor(c, meet), dk = K.divFor(c.tier, c.sex), at = course ? meetTimeText(meet.name, course, meetDistance(meet, course, dk, c.sex), dk) : '';
    return `<h3>${esc(meet.name)}</h3><div class="wk-where">${esc(course?.name ?? courseName(meet.course))}${course?.place ? `, ${esc(placeOf(course))}` : ''}, ${fieldLine(meet)}, ${at && `${at}, `}${fcText(fc, course ?? { temp: 12, weather: 'clear' })}.${inJv(c, meet) ? ' <span class="tag">JV race</span>' : meet.champ ? ' <span class="tag red">Championship</span>' : ''}${c.tier === 'college' ? ` <span class="tag">${meet.open ? 'Open meet' : 'Varsity seven'}</span>` : ''} ${course ? fcMore(fc, course) : ''}</div>${inJv(c, meet) ? '' : wayHtml(wayLine(meet))}` + said;
  }
  const why = whyNotState(c, meet);
  return `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0" class="muted">${why ? `${esc(why)} This is a training week.` : 'Not qualified. Training week.'}</p>${needHtml(c, null)}`;
}
/** the time that gets you to nationals, and yours @param {Career} c @param {import('../game/career.js').Meet | null} meet */
const needHtml = (c, meet) => { const t = c.part === 'track' ? T.needLine(c, meet) : ''; return t ? `<p class="selline need">${esc(t)}</p>` : ''; };

/** @param {Program} prog */
const coachName = (prog) => prog.coach.split(' ')[1];
/** @param {Athlete} a @param {string | null} outWhy @param {[string, string, string]} words */
function outLabel(a, outWhy, [injured, resting, fit]) {
  if (a.injury) return injured;
  return outWhy === 'resting' ? resting : fit;
}

/** @param {Career} c @param {Week} W @param {Turn | null} mp */
function weekButtons(c, W, mp) {
  const a = c.ath;
  if (mp?.together && ((W.raceWeek && !W.trk) || mp.allWeeks)) return mp.together;
  if (W.trk && W.raceWeek) {
    // every race run but the meet not wrapped up (the game reloaded on the last results)
    if (W.going && !W.tRuns) return `<button class="btn go" data-act="t-sim" ${BIG}>Finish the meet</button>`;
    if (!W.tRuns) return `<button class="btn dark" data-act="t-rest">${outLabel(a, W.outWhy, ['Rest up (injured)', `Rest up (resting your ${esc(siteName(a, a.body.modeSite))})`, 'Train through the meet'])}</button>`;
    const many = W.going || !W.ten?.runs ? 1 : W.ten.events.length + (W.ten.relay ? 1 : 0);
    return `<button class="btn go" data-act="t-race" ${BIG}>${W.going && W.meet ? `Race the ${esc(eventIn(String(T.nextEvent(c, W.meet))))}` : 'Race it'}</button><button class="btn" data-act="t-sim">${many > 1 ? (many > 2 ? `Simulate all ${many} races` : 'Simulate both races') : 'Simulate the race'}</button>`;
  }
  if (W.raceWeek && W.sq?.runs) return `<button class="btn go" data-act="race" ${BIG}>Race it</button><button class="btn" data-act="sim">Simulate the race</button>`;
  if (W.raceWeek) return `<button class="btn dark" data-act="sim">${outLabel(a, W.outWhy, ['Watch from the side (injured)', 'Watch from the side (resting)', 'Watch the team race'])}</button>`;
  const to = c.mp ? '' : CA.carryLabel(c), label = outLabel(a, W.outWhy, ['Rehab this week', 'Rest this week', a.body.mode === 'cross' ? 'Cross-train this week' : 'Train this week']);
  return `<button class="btn dark" data-act="train" ${BIG}>${label}</button>${to ? `<button class="btn" data-act="train-to">${esc(to)}</button>` : ''}`;
}

/** What you must decide before the week can go on, for the foot of the page. @param {Career} c @param {Week} W */
const mustDo = (c, W) => (W.pending ? `<button type="button" class="foot-to" data-to="${W.pending === 'rehab' ? '#rehab' : '#niggle'}">${W.pending === 'rehab' ? 'Pick a rehab plan first' : `Decide about your ${esc(siteName(c.ath, c.ath.body.flare?.site))} first`}</button>` : '');
/** @param {Career} c @param {Week} W @param {Flash | null | undefined} flash @param {Turn | null} mp */
function weekCard(c, W, flash, mp) {
  const a = c.ath, { meet, raceWeek, trk, sq, cp, prog, onPlan } = W, ready = freshness(a), hs = healthMeter(c);
  // (a cross country meet's own forecast: the time of year's temperature, not the course's usual)
  const wk = K.thisWeek(c), temp = raceWeek && meet ? (trk ? null : K.meetForecastFor(c, meet)?.temp) ?? (trk ? T.venueCourse(meet) : courseOf(meet.course))?.temp ?? 12 : null;
  const collegeCoach = cp && prog ? { why: '' } : null;
  const coachHtml = cp && prog ? `<div class="coachplan ${onPlan ? 'on' : ''}"><span>Coach ${esc(coachName(prog))}'s plan: <b>${esc(FOCI[cp.focus].label)}, ${cp.miles} mi</b>${onPlan ? ' <span class="tag green">Following</span>' : ''}<small class="muted">${onPlan ? '' : esc(PHIL[prog.phil].label)}</small></span>${onPlan ? '' : '<button class="btn small" data-act="coach">Use this plan</button>'}</div>` : '';
  const facts = `<div class="meters">${meter('Fitness', a.fitness, 1.1)}${meter('Fatigue', a.fatigue, 1.4, a.fatigue > 0.9)}${meter('Readiness now', ready + 0.045, 0.075, ready < 0, sgn(ready))}${meter('Morale', a.morale, 1)}${meter('Health', hs.v, 1, hs.warn, hs.txt)}</div>`;
  const form = `<div id="formbox">${formGuide(c, W.e, raceWeek)}</div>`, scr = trk && raceWeek && meet ? scratchRow(c, meet) : { html: '', shown: false }, risk = K.weekRisk(c), mine = cp ? !onPlan : !c.plan.auto, whose = cp && prog ? `Coach ${coachName(prog)}'s plan` : "Coach's plan";
  // (what needs you comes first: a sore leg, an injury, the week's question; how the week is made up is behind a button)
  return `${mp?.head ?? ''}${flash ? digestHtml(flash) : ''}
    <div class="week-card">
      ${weekHead(c, W)}${mp?.atMeet ?? ''}
      ${sq && meet && !trk ? selectionLine(c, sq, meet) : ''}${scr.shown ? scr.html : ''}${rehabCard(c)}${niggleCard(c)}${raceWeek && meet && !a.body.flare && (trk ? W.tRuns : sq?.runs) ? hurtLine(c, meet) : ''}
      ${raceWeek && meet ? rivalsHere(c, meet) : ''}
      <p class="wk-plan"><b>${esc(TR.planLine(c.plan))}</b> ${esc(mine ? 'Your own plan' : whose)}.</p>
      ${foldRow('plan', wide() ? 'Change the week' : 'Change', '', `${facts}${form}${scr.shown ? '' : scr.html}${coachHtml}${planCard(c, wk, { raceWeek, champ: !!meet?.champ, injured: a.injury > 0, collegeCoach })}
      <div class="muted" id="risk">${riskLine(risk)}</div>`, { force: tutOn(c) })}
      ${TR.weekGrid(wk)}${W.iRace && !trk && !c.mp && !mp ? bottleHtml(c, meet, temp) : ''}
      ${W.iRace && temp !== null ? foldRow('warm', 'Warm-up', TR.warmupPeek(c), TR.warmupCard(c, temp)) : ''}
    </div>`;
}
/** @param {Athlete} a */
function ratingsPanel(a) {
  const r = (/** @type {keyof import('../sim/types.js').Ratings} */ k) => Math.round(a.a[k]);
  return panel('', `<div class="fc-h"><h3>Ratings</h3><span class="stars" title="Potential">${stars(potStars(a))}</span></div>
    <div class="ratings">${ATTRS.map((x) => `<div class="rating" title="${esc(x.tip)}"><span>${x.label}</span><span class="bar"><i style="width:${r(x.k)}%"></i></span><span class="v">${r(x.k)}</span></div>`).join('')}</div>
    <p class="muted" style="font-size:14px;margin:10px 0 0">Racing style: ${TACTIC[a.tactic].label} <button class="btn small ghost" data-act="tactic" style="margin-left:6px">Change</button></p>`);
}
/** @param {Career} c @param {K.MeetEntry} x @param {SchedEntry} e */
function xcResult(c, x, e) {
  const res = c.results[c.season + ':' + x.meet.key];
  if (!res) return K.meetSkipped(c, x) && x.week <= e.week ? 'DNQ' : '';
  return res.place ? `${ordinal(res.place)}, ${fmtTime(res.time, 0)}` : (res.why ? WHY_SHORT[res.why] : undefined) ?? 'DNS';
}
/** @param {Career} c @param {SchedEntry} e */
const xcSchedPanel = (c, e) => panel('Schedule', `<ul class="sched">${c.sched.filter((x) => x.type === 'meet').map((x) => `<li class="${weekCls(x.week, e.week)}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}<small>${esc(courseName(x.meet.course))}${x.meet.needs ? ', qualifier needed' : ''}</small></span><span class="rs">${xcResult(c, x, e)}</span></li>`).join('')}</ul>`);
/** @param {Career} c */
function coursePrsPanel(c) {
  const prs = Object.entries(c.prs).map(([k, v]) => { const [cid, d, way] = k.split(':'); return { name: `${courseName(cid)}${way ? ' (new route)' : ''}`, d: +d, ...v }; }).sort((x, y) => x.d - y.d || x.time - y.time);
  return prs.length ? panel('Course records', tableHtml(['Course', ['Dist', 'class="r"'], ['Best', 'class="r"']], prs.map((p) => `<tr><td>${esc(p.name)}</td><td class="r">${xcDist(p.d)}</td><td class="r"><b>${fmtTime(p.time)}</b></td></tr>`).join(''), 'res')) : '';
}
/** @param {Career} c */
const trophyChips = (c) => c.trophies.map((t) => `<span class="trophy ${trophyCls(t.place)}"><i></i>${esc(t.label)}, S${t.s}</span>`).join('');

// A new runner's track events are picked by a time trial at every one of them, for a panel well down the page: a third of
// the wait for the first hub. It comes a moment after the page, a trial at a time (before any tap: wireHub).
/** @param {Career} c */
const recordsLate = (c) => !c.track && c.part !== 'track';
/** @param {Career} c */
async function lateRecords(c) {
  const el = $opt('#trk-late'), pause = () => new Promise((/** @type {(v?: unknown) => void} */ ok) => { setTimeout(ok, 30); });
  if (!el) return;
  const ath = { ...c.ath, hrd: c.ath.hrd ?? T.hurdling(c.ath) }; // (as ensureTrack has them)
  for (const ev of T.eventsFor(c, false)) {
    await pause();
    if (!el.isConnected || c.track) break;
    T.estimate(c, ev, ath); // (kept, for the panel)
  }
  if (el.isConnected) el.outerHTML = trackRecordsPanel(c);
}
/** The hub's week and its buttons, for tests/stuck.test.js (every week has a way on). */
export const hubParts = { weekOf, weekButtons, pendingOf, acts: () => [...ACTS.keys()] };

/** the section of the book that's open, while you play */
let secNow = 'week';
/**
 * What every page of the week's book has around it: the head, the sections and the foot.
 * @typedef {{ title: string, lines: string, crumbs: string, badge: string, nav: import('./logbook.js').Place[], main: string[], at: string, foot: string, note: string,
 *   onNav: (k: string) => void, click: (b: HTMLElement) => boolean }} Shell click: a press on the foot's buttons, true when it was one
 */
/** @param {App} app @param {Career} c @param {Week} W @param {Turn | null} mp @param {string} at @returns {Shell} */
function shellOf(app, c, W, mp, at) {
  const buttons = weekButtons(c, W, mp), go = (/** @type {string} */ k) => { secNow = k; hub(app, c, null, mp); };
  return {
    title: esc(fullName(c.ath)), lines: whereYou(c, W), crumbs: '<button class="btn ghost small" data-nav="home">← Menu</button>', badge: `${ovr(roundA(c.ath))}<small>overall</small>`,
    nav: placesOf(c, W), main: mainOf(c), at, note: mustDo(c, W),
    foot: W.pending ? buttons.replace(/<button (?=[^>]*data-act)/g, '<button disabled title="Decide about the injury or niggle first" ') : buttons,
    onNav: (k) => { const p = SECTION_PAGE[k]; if (p) p(app, c, () => go('week')); else go(k); },
    click: (b) => {
      if (b.dataset.nav === 'home') { app.home(); return true; }
      if (b.dataset.to) { secNow = 'week'; hub(app, c, null, mp); showIn(b.dataset.to); return true; }
      const { act } = b.dataset;
      if (!act || !b.closest('.foot-bar')) return false;
      if (!mp?.onAct?.(act)) ACTS.get(act)?.(app, c, W);
      return true;
    },
  };
}
/** The same for a page of its own (recruiting, rivals, followers). @param {App} app @param {Career} c @param {string} at @returns {Shell | undefined} */
function shellFor(app, c, at) {
  if (c.phase || TF.isTf(c) || c.wi >= c.sched.length) return undefined;
  return shellOf(app, c, weekOf(c), turnNow, at);
}
/** @type {Turn | null} what a shared or team career adds to the week, for the pages beside it */
let turnNow = null;
/** Before the season: one meet to suggest to Coach, or what Coach said. @param {Career} c */
function suggestCard(c) {
  const a = c.wi ? null : MM.said(c), S = MM.suggestions(c);
  if (a) return `<div class="decide"><span class="label">Your suggestion</span><p>${a.yes ? `Coach says yes to ${esc(a.n)}, in week ${a.w}.` : `Coach says no to ${esc(a.n)}.`} ${esc(a.why)}</p></div>`;
  if (!S) return '';
  return `<div class="decide" id="suggest"><span class="label">Suggest a meet</span><p>Coach has you at ${esc(S.now.name)} in week ${S.w}. You can suggest one other this season.</p>
    <div class="dopts">${S.list.map((m, i) => `<button class="plan" data-suggest="${i}"><b>${esc(m.n)}</b><span>${m.stars} star${m.stars > 1 ? 's' : ''}, ${m.teams} teams. ${esc(courseById(m.c)?.place ?? '')}, ${Math.round(m.mi / 10) * 10} miles</span></button>`).join('')}</div></div>`;
}
/** The week's two pages. @param {Career} c @param {Week} W @param {Flash | null | undefined} flash @param {Turn | null} mp */
function weekPages(c, W, flash, mp) {
  const q = trialCard(c) + TR.decisionCard(c, K.thisWeek(c)) + suggestCard(c), n = asks(c, W) - (W.pending ? 1 : 0);
  return {
    left: part('week', weekCard(c, W, flash, mp)) + part('ask', q && sec('A question', q)), right: besideWeek(c, W),
    tabs: /** @type {([string, string] | false)[]} */ ([['week', W.raceWeek ? 'Meet' : 'Week'], !!q && ['ask', n ? `Question ${n}` : 'Question'], ['legs', 'Legs'], ['goals', 'Goals']]),
  };
}

/** @param {App} app @param {Career} c @param {Flash | null} [flash] @param {Turn | null} [mp] */
export function hub(app, c, flash, mp = null) {
  if (TF.isTf(c)) { tfHub(app, c, flash); return; }
  const route = c.mp && 'team' in c.mp ? teamRoute : sharedRoute;
  if (c.mp && !mp && route) { route(app, c, flash); return; }
  if (!mp && !c.mp && hubExtra) mp = hubExtra(app, c) ?? null;
  setCareerOwner(c.profile); setBookCareer(c); K.autoPlan(c); startFame(c);
  turnNow = mp;
  if (flash) { secNow = 'week'; setTab('career-hub', 'week'); }
  const W = weekOf(c), week = secNow === 'week' || tutOn(c), S = shellOf(app, c, W, mp, week ? 'week' : secNow);
  const pages = week ? weekPages(c, W, flash, mp) : sectionOf(secNow, c, W, madeOf(c, W));
  bookPage(app, { ...S, ...pages, screen: week ? 'career-hub' : `career-hub:${secNow}` });
  if (flash) $opt('#flash')?.scrollIntoView({ block: 'nearest' });
  wireHub(app, c, W, mp, S); wireFolds($('#scr-page')); wireSeasons((s) => careerSeason(c, s));
  void lateRecords(c);
  if (W.iRace && !W.trk && !c.mp && !mp?.allWeeks) aheadMeet(c, (k) => K.meetSetup(k, meetOf(weekOf(k))));
  if (week) TUT.onHub(app, c, 'career', () => K.saveCareer(c));
}

/** @param {App} app @param {Career} c @param {Week} W @param {Turn | null} mp @param {Shell} S */
function wireHub(app, c, W, mp, S) {
  const save = () => K.saveCareer(c), ctx = careerCtx(c, { autoFn: () => K.autoPlan(c) });
  const picked = () => { if (!c.track) T.ensureTrack(c); }; // (a new runner's track events, before anything trains them: lateRecords)
  onPage({
    input: (t) => {
      if (t.id !== 'miles') return;
      c.plan.miles = Math.min(Number(t.value), mostMiles(c)); c.plan.auto = false; t.value = String(c.plan.miles);
      $('#mi-v').textContent = c.plan.miles + ' mi';
      $('#risk').textContent = riskLine(K.weekRisk(c));
      $('#formbox').innerHTML = formGuide(c, W.e, W.raceWeek);
      const l = $opt('#form-line');
      if (l) l.innerHTML = formLine(c, W.e);
    },
    change: (t) => {
      picked();
      if (t.id === 'miles') { save(); hub(app, c); } else if (TR.onChange(ctx, t, { save })) hub(app, c);
    },
    click: (b) => {
      picked();
      if (S.click(b)) return;
      if (b.dataset.sec) return S.onNav(b.dataset.sec);
      if (b.dataset.oil) { putOil(c); save(); return hub(app, c); }
      if (b.dataset.suggest) { MM.suggest(c, Number(b.dataset.suggest)); save(); hub(app, c); return; }
      if (TR.onClick(app, ctx, b, () => hub(app, c), { save })) return;
      const { niggle, rehab, act } = b.dataset;
      if (b.dataset.scratch && W.meet) { const ev = Number(b.dataset.scratch) || b.dataset.scratch; T.scratch(c, W.meet, ev, !T.entered(c, W.meet).find((x) => x.ev === ev)?.out); save(); return hub(app, c); }
      if (niggle) { if (isNiggleMode(niggle)) K.setNiggleMode(c, niggle); return hub(app, c); }
      if (rehab) { if (isRehab(rehab)) K.setRehab(c, rehab); return hub(app, c); }
      if (mp?.onAct?.(act)) return;
      if (act) ACTS.get(act)?.(app, c, W);
    },
  });
}

/** The sections with a page of their own. @type {Record<string, (app: App, c: Career, back: () => void, shell?: () => Shell | undefined) => void>} */
const SECTION_PAGE = {
  recruit: (app, c, done, shell = () => shellFor(app, c, 'recruit')) => board(app, c, { back: done, shell }),
  rivals: (app, c, done, shell = () => shellFor(app, c, 'rivals')) => rivalsPage(app, c, done, shell),
  fans: (app, c, done, shell = () => shellFor(app, c, 'fans')) => fansPage(app, c, done, shell),
};
/** @type {Map<string, (app: App, c: Career, W: Week) => void>} */
const ACTS = new Map(Object.entries({
  'back-early': (app, c) => backEarly(app, c),
  'trial-run': (app, c) => runTrial(app, c, true),
  'trial-sim': (app, c) => runTrial(app, c, false),
  'trial-coach': (app, c) => { TL.coachPicks(c); hub(app, c); },
  todo: (app, c) => todoPage(app, c, () => hub(app, c), true),
  goal: (app, c) => goalPage(app, c, () => hub(app, c)),
  group: (app, c) => movePage(app, c, tfOpen),
  't-race': (app, c, W) => trackMeet(app, c, meetOf(W), true, { after: back(app, c), on: onward(app, c), leave: unrun(app, c) }),
  't-sim': (app, c, W) => trackMeet(app, c, meetOf(W), false, { after: back(app, c), on: onward(app, c), leave: unrun(app, c) }),
  't-rest': restMeet,
  't-events': (app, c) => eventPicker(app, c, { modal: true, onDone: () => hub(app, c) }),
  coach: (app, c) => { c.plan.auto = true; K.autoPlan(c); K.saveCareer(c); hub(app, c); },
  unredshirt: (app, c) => { K.redshirt(c, false); hub(app, c); },
  redshirt: (app, c) => ask(app, '<h3>Redshirt this season?</h3><p>Train with the team, race only open meets, and keep the year of eligibility. Training counts 12% more.</p><p class="muted">One per career.</p>', ['Redshirt', 'Keep racing'], () => { K.redshirt(c, true); hub(app, c); }, () => hub(app, c)),
  train: (app, c) => trainWeeks(app, c, false),
  'train-to': (app, c) => trainWeeks(app, c, true),
  race: (app, c, W) => raceMeet(app, c, meetOf(W), true),
  sim: (app, c, W) => raceMeet(app, c, meetOf(W), false),
  tactic: tacticModal,
  'say-last': (app, c) => ask(app, '<h3>Make this your last season?</h3><p>You race it to the end, and then your career is over. You can change your mind until then.</p>', ['My last season', 'Not yet'], () => {
    if (PR.sayLast(c)) K.note(c, 'You said this season would be your last.', '');
    K.saveCareer(c); hub(app, c, { title: 'Your last season', lines: [{ t: `The word is out at ${stop(c.team.name)}` }] });
  }),
  unsay: (app, c) => { if (PR.unsay(c)) K.note(c, 'You changed your mind, and you keep running.', 'good'); K.saveCareer(c); hub(app, c); },
  retire: (app, c) => (c.tier === 'pro' ? askRetire(app, c, () => summary(app, c)) : askAbandon(app, c)),
}));

/** @param {App} app @param {Career} c @param {Week} W */
function restMeet(app, c, W) {
  const meet = meetOf(W), rep = K.advanceWeek(c);
  T.beginMeet(c, meet);
  const out = /** @type {{ lines: string[] }} */ (T.finishTrackMeet(c, meet));
  const st = K.nextWeek(c); K.saveCareer(c);
  back(app, c)({ title: meet.name, lines: [...out.lines.map((t) => ({ t })), ...gainLines(rep), ...newsLines(c.news)] }, st === 'season-end');
}
/** @param {App} app @param {Career} c */
function tacticModal(app, c) {
  const a = c.ath;
  const m = app.modal(`<h3>Racing style</h3><div class="plan-grid">${Object.entries(TACTIC).map(([k, t]) => `<button class="plan ${a.tactic === k ? 'on' : ''}" data-t="${k}"><b>${t.label}</b><span>${t.tip}</span></button>`).join('')}</div>`);
  m.onclick = (e2) => { const t = hit(e2, '[data-t]'); if (e2.target === m) app.closeModal(); if (!t) return; a.tactic = isTactic(t.dataset.t) ? t.dataset.t : a.tactic; K.saveCareer(c); app.closeModal(); hub(app, c); };
}

/** @param {App} app @param {Career} c @param {boolean} toMeet on to the next race (game/carryOn.js) @param {Flash} [race] the race just run, to go in the same report */
function trainWeeks(app, c, toMeet, race) {
  const a = c.ath, f0 = { fit: a.fitness, fat: a.fatigue };
  /** @type {Record<string, number>} */ const gains = {};
  /** @type {Line[]} */ const lines = [];
  /** @type {ReturnType<typeof K.advanceWeek>[]} */ const reps = [];
  /** @type {string[]} */ const news = [];
  const each = (/** @type {ReturnType<typeof K.advanceWeek>} */ rep) => {
    reps.push(rep); news.push(...(c.news ?? []));
    for (const [k, v] of Object.entries(rep.gains)) gains[k] = (gains[k] ?? 0) + v;
    lines.push(...rep.events.map((t) => ({ t, w: toMeet ? 1 : 2 })), ...rep.body.map((l) => ({ ...l, w: 3 })));
  };
  const one = () => { const rep = K.advanceWeek(c), st = K.nextWeek(c); each(rep); return { st, why: /** @type {const} */ ('race') }; };
  const { st, why } = toMeet ? CA.carryOn(c, each) : one();
  K.saveCareer(c);
  const last = reps[reps.length - 1], n = reps.length, early = CA.stoppedLine(why);
  const got = gainLines({ gains, injured: 0, events: [], workouts: last.workouts, src: n === 1 ? last.src : undefined });
  if (race) for (const l of got) { if (!/^Training/.test(l.t)) l.t = `Training: ${l.t}`; if (l.brief) l.brief = `Training: ${l.brief}`; } // (the race's own are above)
  const out = [...(race?.lines ?? []), ...(early ? [{ t: early, w: 3 }] : []), ...TR.reportLines(c, last), ...got,
    { t: `Fitness ${pct(f0.fit, 1.1)} → ${pct(a.fitness, 1.1)}, fatigue ${pct(f0.fat, 1.4)} → ${pct(a.fatigue, 1.4)}.`, k: a.fitness >= f0.fit ? 'good' : '' }, ...lines, ...newsLines(news)];
  if (st === 'season-end') { seasonEnd(app, c, { title: 'Season over', lines: out }); return; }
  const title = n > 1 ? `${n} weeks of training` : 'Week done';
  hub(app, c, { title: race ? `${race.title}, and ${n > 1 ? `${n} weeks` : 'a week'} of training` : title, lines: out });
}

/** @param {string} t @param {{ form?: { sec: number } | null }} out */
function xcK(t, out) {
  if (/^Race-day form/.test(t)) return (out.form?.sec ?? -1) >= 0 ? 'good' : 'bad';
  return (/qualified|at-large/i.test(t) && !/^Not/.test(t)) || /^You (beat|made the seven)|^Under \d+:00 for 5K/.test(t) ? 'good' : '';
}
/** @typedef {import('./screenTypes.js').Race} Race */
/** @param {Career} c @param {Race} race @returns {Line[]} */
function placeLines(c, race) {
  const P = race.runners.find((/** @type {import('./screenTypes.js').Runner} */ x) => x.ath.id === 'me');
  if (P) return [{ t: `${ordinal(P.place)} of ${race.runners.length} in ${fmtTime(P.time)}.`, w: 2.6, k: P.place <= 3 ? 'good' : '' }];
  const tl = c.tier === 'college' ? teamScores(race).find((t) => t.teamId === c.team.id) : null;
  return tl ? [{ t: `${c.team.name} placed ${ordinal(tl.place)} of ${teamScores(race).length} teams.` }] : [];
}
const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** The season's race for the last places on the team, when there is one (game/trial.js). @param {Career} c */
function trialCard(c) {
  const o = TL.trialNow(c);
  if (!o) return '';
  const names = o.field.filter((a) => a !== c.ath).slice(0, 3).map((a) => a.last), as = o.spot <= TL.SAFE + TL.PLACES ? `you're in, ${ordinal(o.spot)}` : `you're out, ${ordinal(o.spot)}`;
  const opt = (/** @type {string} */ k, /** @type {string} */ b, /** @type {string} */ s) => `<button class="plan" data-act="trial-${k}"><b>${b}</b><span>${s}</span></button>`;
  return `<div class="decide" id="trial"><span class="label">Time trial</span><p>Two places are left for ${esc(o.meet)}, and ${NUM[o.field.length] ?? o.field.length} of you want them. First two home on Wednesday are in. ${esc(names.join(', '))} will be there.</p>
    <div class="dopts three">${opt('run', 'Run it', '5K at home. It leaves you a little tired for the meet.')}${opt('sim', 'Simulate it', 'The same race, without you steering.')}${opt('coach', 'Let the coach decide', `As it stands ${as}.`)}</div></div>`;
}
/** Back from a race's start sheet with nothing run: the career as it was saved before the race was made, which had moved the week on. (A shared
 * or team career is saved with the others' in it: none.) @param {App} app @param {Career} c @returns {(() => void) | undefined} */
const unrun = (app, c) => (c.mp || c.coached ? undefined : () => { openCareer(app); });
/** @param {App} app @param {Career} c @param {boolean} live */
function runTrial(app, c, live) {
  const o = TL.trialNow(c);
  if (!o) { hub(app, c); return; }
  K.saveCareer(c);
  const race = TL.buildTrial(c, o), rec = once(() => TL.recordTrial(c, o, /** @type {any} */ (race), live ? 'run' : 'sim'));
  const onDone = () => { hub(app, c, { title: 'Time trial', lines: [rec()] }); }, on = { mode: /** @type {const} */ ('player'), myTeam: c.team.id, continueLabel: 'Back to the team' };
  if (live) { runRace(app, { race, ...on, onEnd: rec, onDone, leave: unrun(app, c), onQuit: () => { void runOut(app, race).then(onDone); } }); return; }
  if (race.player?.ctrl) race.player.ctrl.auto = true;
  void runOut(app, race).then(() => { rec(); showResults(app, race, { ...on, onContinue: onDone }); });
}
/** From a track meet straight on to the next (not in a shared career). @param {App} app @param {Career} c */
const onward = (app, c) => (c.mp ? undefined : (/** @type {Flash} */ race) => trainWeeks(app, c, true, race));
/** What the results offer once the race is saved: the next one. @param {App} app @param {Career} c @param {ReturnType<typeof K.advanceWeek>} rep the race's week @param {string} st @param {Flash} race @returns {import('./results.js').NextUp} */
function nextUp(app, c, rep, st, race) {
  const why = CA.stopAt(c, rep, st), o = c.mp ? null : CA.offer(CA.nextRace(c), why, TR.planLine(c.plan));
  if (!o) return null;
  // (the week's question can be answered there and then; a time trial is run from the team's page)
  const ask = why === 'question' && !TL.trialNow(c) ? TR.decisionCard(c, K.thisWeek(c)) : '';
  return { ...o, go: () => trainWeeks(app, c, true, race), ask, pick: (b) => { WO.choose(c, b.dataset.trChoose ?? ''); K.saveCareer(c); } };
}
/** @param {App} app @param {Career} c @param {Meet} meet @param {boolean} live */
function raceMeet(app, c, meet, live) {
  leaveMeet();
  if (live) K.saveCareer(c);
  /** @type {ReturnType<typeof K.advanceWeek>} */ let rep;
  let race = /** @type {Race} */ (/** @type {unknown} */ (null)); // (made by make)
  const make = () => { rep = K.advanceWeek(c); race = /** @type {Race} */ (K.buildMeet(c, meet)); return c.mp ? race : oilRace(c, race, ['me']); };
  const rec = once(() => {
    const aim = TR.aimOf(c);
    const out = /** @type {{ lines: string[], form?: { sec: number } | null }} */ (K.recordMeet(c, race, meet));
    const P = race.runners.find((/** @type {import('./screenTypes.js').Runner} */ x) => x.ath.id === 'me');
    const wl = P ? TR.warmLine(c, race.D, (/** @type {number} */ f, /** @type {number} */ d) => K.formSeconds(f, d, c.sex, c.tier)) : null;
    const peak = TR.peakLine(c, meet) ?? TR.throughLine(c, meet, aim);
    const lines = [...placeLines(c, race), ...out.lines.map((t) => ({ t, k: xcK(t, out) })), ...(wl ? [wl] : []), ...(peak ? [peak] : []), ...(race.oil ? [{ t: 'You smelled of olives all day.' }] : []), ...gainLines(rep), ...TR.reportLines(c, rep)];
    const st = K.nextWeek(c); K.saveCareer(c); lines.push(...newsLines(c.news));
    return { lines, st };
  });
  const after = () => { const { lines, st } = rec(); back(app, c)({ title: meet.name, lines }, st === 'season-end'); };
  const next = () => nextUp(app, c, rep, rec().st, { title: meet.name, lines: rec().lines });
  const myTeam = K.myTeamForRace(c, meet).id;
  const sim = (/** @type {Race} */ r) => { if (r.player?.ctrl) r.player.ctrl.auto = true; return r; };
  const shows = () => { rec(); showResults(app, race, { mode: 'player', myTeam, next, onContinue: after, continueLabel: 'Back to the team' }); };
  // (only simulated: made once the card that says so is up, not before)
  if (!live) { void runOut(app, () => sim(make())).then(shows); return; }
  const { player } = make(), wi = c.wi;
  if (player) { runRace(app, { race, mode: 'player', myTeam, onEnd: rec, chute: () => wordAfter(c, race, meet, wi), press: () => talkAfter(c, race, meet), next, onDone: after, continueLabel: 'Back to the team', leave: unrun(app, c), onQuit: () => { void runOut(app, race).then(after); } }); return; }
  void runOut(app, sim(race)).then(shows);
}

/** @param {App} app @param {Career} c */
function backEarly(app, c) {
  const a = c.ath, inj = a.body.inj;
  if (!inj) { hub(app, c); return; }
  const early = weeksOut(a), { p, pen, out } = K.backNow(c) ?? { p: 0, pen: 0, out: 0 }, slow = `your first races back will be ${(pen * 100).toFixed(1)}% slower.`;
  const I = INJ[inj.type] ?? /** @type {{ label: string }} */ (INJ.knock);
  const again = p >= 0.85 ? "It's almost sure to go again" : `There's a ${Math.round(p * 100)}% chance it goes again this week`;
  ask(app, `<h3>Come back ${wks(early)} early?</h3><p>${esc(I.label)} ${has(inj.type)}n't healed yet. ${p > 0 ? `${again}, and ${slow} If it does, you'll be out for ${wks(out)} or more.` : `It won't go again, but ${slow}`}</p>`,
    ['Come back now', 'Keep rehabbing'],
    () => { K.returnEarly(c); hub(app, c, { title: 'Back early', lines: [{ t: `You're back running ${wks(early)} before your ${injuryName(inj.type)} healed.`, k: 'bad' }] }); },
    () => hub(app, c));
}

// ---------------------------------------------------------------- season transitions
/** @param {Career} c */
function nextLabelOf(c) {
  if (PR.isLast(c)) return 'Finish your career';
  if (c.tier === 'hs' && c.year === 4) return 'Signing day';
  return c.tier === 'college' && (c.colSeasons ?? 0) + (c.redshirt ? 0 : 1) >= 4 ? 'What comes next' : 'Into the off-season';
}
/** @param {boolean} toIndoor @param {boolean} toTrack @param {boolean} indoor @param {string} nextLabel */
function seasonButtons(toIndoor, toTrack, indoor, nextLabel) {
  if (!toTrack) return `${toIndoor ? '<button class="btn go" id="s-indoor">Indoor season</button>' : ''}<button class="btn go" id="s-next">${nextLabel}</button>`;
  return `${toIndoor ? '<button class="btn go" id="s-indoor">Indoor season</button>' : ''}<button class="btn" id="s-track">${toIndoor ? 'Skip to outdoor track' : indoor ? 'Outdoor season' : 'Track season'}</button><button class="btn" id="s-next">${toIndoor ? 'Skip all of track' : 'Skip outdoor track'}</button>`;
}
/** the part of a season that's over @param {Career} c @returns {Week} */
const weekOver = (c) => ({ ...LAST_WEEK, e: c.sched[c.sched.length - 1], trk: !!T.inTrack(c), prog: K.program(c) });
/** @type {Omit<Week, 'e' | 'trk' | 'prog'>} */
const LAST_WEEK = { meet: null, skipped: false, raceWeek: false, outWhy: null, pending: null, sq: null, cp: null, onPlan: false, ten: null, going: null, tRuns: false, iRace: false, nextMeet: undefined };
/** The panels a section's page is made of. @param {Career} c @param {Week} W */
const madeOf = (c, W) => ({ ratings: ratingsPanel(c.ath), sched: xcSchedPanel(c, W.e), courses: coursePrsPanel(c), late: recordsLate(c) ? '<div id="trk-late"></div>' : '', trophies: c.trophies.length ? panel('Trophies', `<div class="chips">${trophyChips(c)}</div>`) : '' });
/** the section open on a season's last page */
let endNow = 'week';

/** @param {App} app @param {Career} c @param {Flash | null} [flash] */
function seasonEnd(app, c, flash) {
  const trk = !!T.inTrack(c);
  // a track championship you didn't qualify for gets its row too (one you weren't invited to had one)
  const missed = trk ? c.sched.flatMap((e) => {
    const m = K.meetOf(e);
    if (!m?.needs || !K.meetSkipped(c, e)) return [];
    return [/** @type {HistoryEntry} */ (/** @type {unknown} */ ({ s: c.season, week: e.week, meet: m.name, event: T.seasonEvents(c)[0], why: 'dnq', track: true }))];
  }) : [];
  const rows = [.../** @type {HistoryEntry[]} */ (K.seasonSummary(c)), ...missed.filter((m) => !c.history.some((h) => h.s === c.season && h.meet === m.meet))]
    .sort((x, y) => x.week - y.week);
  const toTrack = !!T.canStartTrack(c), toIndoor = !!T.canStartIndoor(c), indoor = !!T.isIndoorSeason(c), p = partNow(c);
  const st = c.sched.map((e) => K.meetOf(e)).find((m) => m?.key === (trk ? 'tstate' : 'state')), why = st ? whyNotState(c, st) : '';
  if (flash) endNow = 'week';
  const W = weekOver(c), home = endNow === 'week', top = `${trk ? (indoor ? '' : trackEndHtml(c)) : proEndHtml(c) + goalEndHtml(c)}${flash ? digestHtml(flash) : ''}${why ? `<p>${esc(why)}</p>` : ''}`;
  const pages = home ? seasonPages(c, p, rows.filter((h) => partOf(h) === p || !h.place), { top, line: seasonLine(c, p) }) : sectionOf(endNow, c, W, madeOf(c, W));
  const cls = `${esc(K.classLabel(c).replace(' (college)', ''))}${c.tier === 'pro' ? ', ' : ' at '}${esc(c.team.name)}`, go = (/** @type {string} */ k) => { endNow = k; seasonEnd(app, c); };
  /** @type {Shell} */
  const S = {
    title: 'Season over', lines: `${esc(fullName(c.ath))}<br>${cls}<br>${PART_IS[p]}`, crumbs: c.mp ? '' : '<button class="btn ghost small" id="s-menu">← Menu</button>', badge: '',
    nav: placesOf(c, W).map((x) => (x.k === 'week' ? { k: 'week', t: 'This season' } : { ...x, hot: false })), main: [], at: endNow, note: '',
    foot: seasonButtons(toIndoor, toTrack, indoor, nextLabelOf(c)) + (canStudy(c) ? '<button class="btn" id="s-college">Go to college</button>' : ''),
    onNav: (k) => { const f = SECTION_PAGE[k]; if (f) f(app, c, () => go('week'), () => ({ ...S, at: k, click: press })); else go(k); }, click: (b) => press(b),
  };
  bookPage(app, { ...S, ...pages, screen: `career-end:${endNow}`, ...(home ? {} : { crumbs: `${S.crumbs}<span class="ph">${act('data-sec="week"', '← This season')}</span>` }) });
  wireFolds($('#scr-page')); wireSeasons((s) => careerSeason(c, s)); void lateRecords(c);
  const goNext = once(() => nextSeason(app, c));
  const goTrack = once(() => eventPicker(app, c, { indoor: false, onDone: () => (c.wi < c.sched.length ? hub(app, c, { title: 'The track season', lines: [{ t: `${T.seasonEvents(c).map(eventName).join(' and ')}.`, k: 'good' }] }) : careerScreen(app, c)) }));
  const goIndoor = once(() => eventPicker(app, c, { indoor: true, onDone: () => (c.wi < c.sched.length ? hub(app, c, { title: 'The indoor season', lines: [{ t: `${T.seasonEvents(c).map(eventName).join(' and ')} on 200 m tracks.`, k: 'good' }, { t: 'The turns are tight, so most passing happens on the straights.' }] }) : careerScreen(app, c)) }));
  function press(/** @type {HTMLElement} */ b) {
    if (b.id === 's-menu' && !c.mp) app.home();
    else if (b.id === 's-track' && toTrack) goTrack();
    else if (b.id === 's-indoor' && toIndoor) goIndoor();
    else if (b.id === 's-next') goNext();
    else if (b.id === 's-college') ask(app, `<h3>Go to college?</h3><p>${c.pro?.lvl ? 'Your contract ends, and what' : 'What'} you've saved goes on it. You run four seasons for a college, and can turn pro again after them.</p>`, ['Go to college', 'Stay pro'], () => { c.study = c.season; goNext(); });
    else return false;
    return true;
  }
  onPage({ click: (b) => {
    if (press(b)) return;
    if (b.dataset.sec) S.onNav(b.dataset.sec);
    else if (b.dataset.nav === 'home') app.home();
    else if (b.dataset.offer && PL.answerOffer(c, b.dataset.offer)) { K.saveCareer(c); seasonEnd(app, c, flash); }
    else if (['tactic', 'retire', 'group'].includes(b.dataset.act ?? '')) ACTS.get(b.dataset.act ?? '')?.(app, c, W);
  } });
}
/** @param {App} app @param {Career} c */
function nextSeason(app, c) {
  const before = roundA(c.ath), st = K.endSeason(c); K.saveCareer(c);
  if (PHASE_SCREEN[st]) { PHASE_SCREEN[st](app, c); return; }
  const after = roundA(c.ath), ch = ATTRS.map((x) => /** @type {[string, number]} */ ([x.label, after[x.k] - before[x.k]])).filter(([, d]) => d !== 0);
  const flash = { title: 'Off-season', lines: [{ t: ch.length ? `Over the winter: ${ch.map(([l, d]) => `${l} ${d > 0 ? '+' : '−'}${Math.abs(d)}`).join(', ')}.` : 'No change over the winter.', k: 'good' }, ...newsLines(c.news.filter((t) => !/^\d+ teammates? graduated/.test(t)))] }; // (they get their goodbye on the next page)
  // (a pro's winter has two pages of its own; the goal is a button on the hub)
  if (PL.newWinter(c)) { K.saveCareer(c); winter(app, c, () => hub(app, c, flash)); return; }
  goalPage(app, c, () => hub(app, c, flash));
}
/** What this part of the season won (the track pages had cross country's titles over again). @param {Career} c @param {'xc' | 'indoor' | 'outdoor'} part */
export function seasonLine(c, part) {
  const meets = new Set(c.history.filter((h) => h.s === c.season && partOf(h) === part).map((h) => h.meet));
  const t = c.trophies.filter((x) => x.s === c.season && !!x.track === (part !== 'xc') && meets.has(x.title)); // (high school has a State championship in both)
  if (t.length) return `${t.map((x) => x.label).join('; ')}.`;
  const best = bestResult(K.seasonSummary(c));
  return best && (best.track ? !!best.indoor === (part === 'indoor') && part !== 'xc' : part === 'xc') ? `Your best result was ${ordinal(best.place ?? 0)}${best.track ? ` in the ${eventIn(String(best.event))}` : ''} at the ${best.meet}${best.rating ? `, rated ${best.rating.pts}` : ''}.` : '';
}

/** The record book or the seasons, for the pages at the end of high school and college. @param {Career} c */
const overSection = (c) => (/** @type {string} */ k) => { const W = weekOver(c); return sectionOf(k, c, W, { ...madeOf(c, W), late: '' }); };
const overWired = (/** @type {Career} */ c) => () => wireSeasons((s) => careerSeason(c, s));
/** @param {App} app @param {Career} c */
function signingDay(app, c) {
  R.signingDay(c); K.saveCareer(c);
  if (c.tier === 'hs' && !c.ended) { overPage(app, c, 'hs', { go: () => signingDay(app, c), section: overSection(c), after: overWired(c) }); return; }
  board(app, c, { signing: true, onPro: canSkip(c) ? () => proDecision(app, c) : undefined, onBack: c.tier === 'hs' ? () => { delete c.ended; signingDay(app, c); } : undefined, onSign: () => {
    const p = K.program(c);
    if (!p) throw new Error('signed, but with no college');
    if (TF.isTf(c)) { tfHub(app, c, { title: `Signed with ${c.team.name}`, lines: [{ t: `${scholLabel(c.schol)}.`, k: 'good' }, { t: `You start at #${TF.groupSpot(c, p).spot} of ${TF.groupSpot(c, p).of} in the ${TF.groupWord(c)}.` }] }); return; }
    hub(app, c, { title: `Signed with ${c.team.name}`, lines: [{ t: `You join ${c.team.name} (${scholLabel(c.schol).toLowerCase()}).`, k: 'good' }, { t: `Coach ${coachOf(c, p)}: ${PHIL[p.phil].label.toLowerCase()}. ${PHIL[p.phil].detail}` }, { t: `You start at #${K.mySpot(c) ?? '—'} on their depth chart.` }] });
  } });
}
/** @param {App} app @param {Career} c */
function offseason(app, c) { offseasonScreen(app, c, { section: overSection(c), after: overWired(c), onDone: (/** @type {Flash} */ flash) => (TF.isTf(c) ? tfHub(app, c, flash) : goalPage(app, c, () => hub(app, c, flash))) }); }

const others = () => (K.careerSlots.list().length > 1 ? ' Your other careers stay.' : '');
/** The end of a career: asked first, since the save goes with it (a shared career's stays). @param {App} app @param {Career} c @param {() => void} yes */
export function askRetire(app, c, yes) {
  const gone = c.mp ? 'Your career ends here. Your page is kept under Past careers on the menu.' : `Your career ends here, and this deletes the save for good. Your page stays under Past careers on the menu, with every result.${others()}`;
  ask(app, `<h3>Hang up the spikes?</h3><p>${gone}</p>`, ['Retire', 'Keep going'], yes);
}
/** @param {App} app @param {Career} c */
function askAbandon(app, c) {
  ask(app, `<h3>Abandon this career?</h3><p>This deletes the save for good.${PR.hasRaced(c) ? ` ${KEPT}` : ''}${others()}</p>`, ['Delete career', 'Keep going'], () => { K.deleteCareer(c.slot); PR.keepCareer(c); app.home(); });
}
/** @param {App} app @param {Career} c */
function proDecision(app, c) {
  const quit = () => askRetire(app, c, () => summary(app, c));
  if (c.tier === 'college' && c.ended !== 'college') { overPage(app, c, 'college', { go: () => proDecision(app, c), retire: quit, section: overSection(c), after: overWired(c) }); return; }
  if (TF.isTf(c)) { careerScreen(app, c); return; }
  bookBand(app, proPage(c));
  onPage({ sel: '[data-x],[data-deal],[data-job]', click: (b) => { if (mark(b)) proDecision(app, c); else if (b.dataset.x === 'pro') { K.turnPro(c, signing(c)); PL.newWinter(c); K.saveCareer(c); careerScreen(app, c); } else if (b.dataset.x === 'college') signingDay(app, c); else if (b.dataset.x === 'over') { delete c.ended; proDecision(app, c); } else quit(); } });
}

/** The end: the save goes, and the career's page stays (game/pastRunners.js). @param {App} app @param {Career} c */
function summary(app, c) {
  if (c.mp) { c.over = true; K.saveCareer(c); } else K.deleteCareer(c.slot); // (only this career's slot: the others stay)
  const { past, kept } = PR.keepRunner(c);
  bookBand(app, {
    crumbs: '<span class="tag">Career complete</span>', title: esc(fullName(c.ath)), head: `<p class="lead">${esc(PR.pastLine(past))}</p>`,
    body: `${c.mp ? '' : '<div id="old-school"></div>'}${endPanels(past, kept)}`, right: `${bestsPanel(c, { all: true })}${bodySeasonPanel(c, bodyHist(c).filter((x) => x.kind === 'injury'), 'Injury history', { career: true })}`,
    foot: c.mp ? '<button class="btn go" data-x="mp">Continue</button>' : '<button class="btn go" data-x="new">New runner</button><button class="btn" data-x="menu">Menu</button>',
  });
  wirePast(past);
  onPage({ sel: '[data-x]', click: (b) => { const x = b.dataset.x; if (x === 'mp') return hub(app, c); if (x === 'new') startCareer(app); else if (x === 'menu') app.home(); } });
  if (!c.mp) import('./oldSchool.js').then((m) => m.offerOldSchool(app, c, $('#old-school'))).catch((e) => console.warn('old school', e));
}
