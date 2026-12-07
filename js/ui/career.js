// Career mode screens: the week's hub, the season's end, and the steps between seasons. The new
// career form is in careerCreate.js, the hub's panels in careerPanels.js, the track season in
// careerTrack.js.

import { factsRow } from './facts.js';
import { esc, fmtTime, ordinal } from '../util.js';
import { ATTRS, TACTICS, ovr, fullName } from '../sim/athlete.js';
import { eventName } from '../data/courses.js';
import { FOCUS, freshness, siteName, INJURIES, niggleLevel, injuryName } from '../game/training.js';
import * as K from '../game/career.js';
import * as R from '../game/recruiting.js';
import * as T from '../game/track.js';
import { conferenceOf, PHILOSOPHY, scholLabel, coachOf } from '../game/programs.js';
import { recruitingBoard, offseasonScreen } from './recruiting.js';
import { runRace } from './raceScreen.js';
import { showResults } from './results.js';
import { bestsPanel } from './bests.js';
import { bestResult } from '../game/bests.js';
import * as TR from './training.js';
import { rivalsPanel, rivalsHere, partHonoursPanel, honoursPanel, rivalsPage, h2hTable } from './rivals.js';
import * as TUT from './tutorial.js';
import { setCareerOwner } from '../game/profiles.js';
import { setBookCareer } from '../game/records.js';
import { $, $$, $opt, hit, courseOf, DIVS, teamScores } from './screenTypes.js';
import { createCareer } from './careerCreate.js';
import {
  stars, potStars, pct, sgn, wks, newsLines, roundA, WHY_SHORT, trophyCls, flashPanel, meter, formGuide, formChart,
  selectionLine, recruitPanel, programPanel, pollPanel, riskLine, nextMeetLine, gainLines, healthMeter, hurtLine,
  niggleCard, rehabCard, bodyPanel, bodySeasonPanel, bodyHist,
} from './careerPanels.js';
import { fcText, fcMore, trackMeetHead, eventsPanel, trackSchedPanel, trackRecordsPanel, trackTable, eventPicker, trackMeet, weekCls } from './careerTrack.js';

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
/**
 * A shared career's turn (js/ui/mpCareer.js), or a league friend at the same meet (js/ui/leagueLive.js):
 * a head for the week card, a button standing in for the race (`allWeeks`: for every week's), and
 * their own actions.
 * @typedef {{ head?: string, together?: string | null, allWeeks?: boolean, onAct?: (act: string | undefined) => boolean }} Turn
 */
/** @typedef {(app: App, c: Career, flash?: Flash | null) => void} Route */
/** @typedef {import('../game/programs.js').Program} Program */
/** @typedef {import('../game/careerMeet.js').Squad} Squad */

/** @param {string} id */
const courseAt = (id) => /** @type {Course} */ (courseOf(id));
/** @type {Partial<Record<string, { label: string }>>} */
const INJ = INJURIES;
/** @type {Record<string, { label: string }>} */
const FOCI = FOCUS;
/** @type {Record<string, { label: string, sub: string, detail: string }>} */
const PHIL = PHILOSOPHY;
/** @type {Record<string, { label: string, tip: string }>} */
const TACTIC = TACTICS;
// other screens' functions, with the options this one passes
const planCard = /** @type {(c: Career, wk: unknown, o: { raceWeek: boolean, champ: boolean, injured: boolean, collegeCoach: { why: string } | null }) => string} */ (/** @type {unknown} */ (TR.planCard));
const careerCtx = /** @type {(c: Career, o: { autoFn: () => void }) => ReturnType<typeof TR.careerCtx>} */ (/** @type {unknown} */ (TR.careerCtx));
const board = /** @type {(app: App, c: Career, o: { signing?: boolean, back?: () => void, onSign?: () => void }) => void} */ (/** @type {unknown} */ (recruitingBoard));

export const hasCareer = () => !!K.loadCareer();
/** @param {App} app */
export function careerEntry(app) {
  const c = K.loadCareer();
  if (!c) { createCareer(app, (nc) => hub(app, nc)); return; }
  careerScreen(app, c);
}
// a shared career (js/ui/mpCareer.js) takes over whenever one of its athletes would go back to
// the hub: it decides whose turn it is
/** @type {Route | null} */
let sharedRoute = null;
/** @type {Route | null} */
let teamRoute = null;
/** @param {Route} fn */
export const setSharedRoute = (fn) => { sharedRoute = fn; };
/** a team career (js/ui/teamCareer.js) @param {Route} fn */
export const setTeamRoute = (fn) => { teamRoute = fn; };
/** @type {((app: App, c: Career) => Turn | null) | null} */
let hubExtra = null;
/** @param {(app: App, c: Career) => Turn | null} fn */
export const setHubExtra = (fn) => { hubExtra = fn; };
// the screen a career is on: a decision, the season's end, or the week
/** @param {App} app @param {Career} c */
export function careerScreen(app, c) {
  if (c.phase === 'recruit') { signingDay(app, c); return; }
  if (c.phase === 'offseason' || c.phase === 'portal') { offseason(app, c); return; }
  if (c.phase === 'pro-decision') { proDecision(app, c); return; }
  if (c.phase === 'retire') { summary(app, c); return; }
  if (c.wi >= c.sched.length) { seasonEnd(app, c); return; }
  hub(app, c);
}
/** back to the career after a meet or a week: the hub, or the season's end @param {App} app @param {Career} c */
const back = (app, c) => (/** @type {Flash} */ flash, /** @type {boolean} */ over) => (over ? seasonEnd(app, c, flash) : hub(app, c, flash));

// ---------------------------------------------------------------- hub
/**
 * What the week holds, for the hub's template and its buttons.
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
/** the week's meet, for the race buttons (only shown in a race week) @param {Week} W */
function meetOf(W) {
  if (!W.meet) throw new Error('no meet this week');
  return W.meet;
}
/** @param {Athlete} a @returns {Week['pending']} */
function pendingOf(a) {
  const body = a.body;
  if (a.injury > 0) return body?.inj && !body.inj.chosen ? 'rehab' : null;
  return body?.flare ? 'niggle' : null;
}
/** @param {Career} c @returns {Week} */
function weekOf(c) {
  const e = K.weekNow(c), skipped = K.meetSkipped(c, e), meet = K.meetOf(e);
  const raceMeet = skipped ? null : meet; // a race week's meet
  const raceWeek = !!raceMeet;
  const prog = K.program(c);
  const outWhy = K.outThisWeek(c);
  const sq = raceMeet ? K.squadFor(c, raceMeet, { injured: !!outWhy, why: outWhy ?? 'injured' }) : null;
  const cp = K.coachPlanFor(c);
  const trk = !!T.inTrack(c);
  const ten = trk && raceMeet ? T.trackEntry(c, raceMeet, { injured: !!outWhy }) : null;
  const going = T.meetInProgress(c, meet);
  const tRuns = going && meet ? T.nextEvent(c, meet) != null : !!ten?.runs;
  return {
    e, meet, skipped, raceWeek, trk, prog, outWhy, pending: pendingOf(c.ath), sq, cp, ten, going, tRuns,
    onPlan: !!cp && cp.focus === c.plan.focus && Math.abs(cp.miles - c.plan.miles) <= 5,
    iRace: raceWeek && !outWhy && !!(trk ? tRuns : sq?.runs),
    nextMeet: c.sched.slice(c.wi + 1).find((x) => x.type === 'meet' && !K.meetSkipped(c, x)),
  };
}

/** @param {Career} c @param {Week} W */
function bandHtml(c, W) {
  const a = c.ath, divKey = /** @type {DivKey} */ (K.divFor(c.tier, c.sex));
  return `
    <div class="band"><div class="band-in" style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:20px;align-items:end">
      <div>
        <div class="crumbs"><button class="btn ghost small" data-nav="home">← Menu</button><span class="tag">${esc(K.classLabel(c))}</span></div>
        <h2>${esc(fullName(a))}</h2>
        ${factsRow([['Team', c.team.name], ['Division', DIVS[divKey].label], W.prog && ['Conference', conferenceOf(W.prog).name], ['Season', `${c.season}${W.trk ? ', track' : ''}`], ['Week', `${W.e.week} of ${c.sched[c.sched.length - 1].week}`], ['Age', a.age], ['Flat 5K', `about ${fmtTime(K.flat5k(a), 0)}`]])}
      </div>
      <div class="me-card"><canvas class="sprite" data-sprite="career" aria-hidden="true"></canvas>
      <div class="ovr" style="background:#fff;color:var(--ink);width:88px;height:88px;font-size:58px">${ovr(roundA(a))}<small>OVR</small></div>
      </div>
    </div></div>`;
}

/** the week card's heading @param {Career} c @param {Week} W */
function weekHead(c, W) {
  const meet = W.meet;
  if (!meet) return `<h3>${W.trk && c.wi < 2 ? 'Winter training' : 'Training week'}</h3><p style="margin:4px 0 0" class="muted">${nextMeetLine(c)}</p>`;
  if (W.trk && W.raceWeek) return trackMeetHead(c, meet, W.ten, W.going);
  if (W.raceWeek) {
    const course = courseAt(meet.course), fc = K.meetForecastFor(c, meet);
    return `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0">${esc(course.name)}, ${esc(course.place)}, ${meet.nTeams} teams, ${fcText(fc, course)}${meet.champ ? ', <span class="tag red">Championship</span>' : ''}${c.tier === 'college' ? `, <span class="tag">${meet.open ? 'Open meet' : 'Varsity seven'}</span>` : ''}</p>${fcMore(fc, course)}`;
  }
  return `<h3>${esc(meet.name)}</h3><p style="margin:4px 0 0" class="muted">Not qualified. Training week.</p>`;
}

/** @param {Program} prog */
const coachName = (prog) => prog.coach.split(' ')[1];
/** the college coach's plan, and whether you follow it @param {Week} W */
function coachLine(W) {
  const { cp, prog, onPlan } = W;
  if (!cp || !prog) return '';
  return `<div class="coachplan ${onPlan ? 'on' : ''}"><span>Coach ${esc(coachName(prog))}'s plan: <b>${esc(FOCI[cp.focus].label)}, ${cp.miles} mi</b>${onPlan ? ' <span class="tag green">Following</span>' : ''}<small class="muted">${onPlan ? '' : esc(PHIL[prog.phil].label)}</small></span>${onPlan ? '' : '<button class="btn small" data-act="coach">Use this plan</button>'}</div>`;
}

/** @param {Athlete} a @param {string | null} outWhy @param {[string, string, string]} words injured, resting, otherwise */
function outLabel(a, outWhy, [injured, resting, fit]) {
  if (a.injury) return injured;
  return outWhy === 'resting' ? resting : fit;
}
/** @param {Career} c @param {Week} W */
function trackButtons(c, W) {
  const a = c.ath;
  if (!W.tRuns) return `<button class="btn dark" data-act="t-rest">${outLabel(a, W.outWhy, ['Rest up (injured)', `Rest up (resting your ${esc(siteName(a, a.body?.modeSite))})`, 'Train through the meet'])}</button>`;
  const many = (W.going ? 1 : W.ten?.events.length ?? 0) > 1;
  return `<button class="btn go" data-act="t-race" style="font-size:20px">${W.going && W.meet ? `Race the ${esc(eventName(String(T.nextEvent(c, W.meet))))}` : 'Race it'}</button><button class="btn" data-act="t-sim">${many ? 'Simulate both races' : 'Simulate the race'}</button>`;
}
/** @param {Career} c @param {Week} W */
function trainButtons(c, W) {
  const a = c.ath, nm = W.nextMeet;
  const label = outLabel(a, W.outWhy, ['Rehab this week', 'Rest this week', a.body?.mode === 'cross' ? 'Cross-train this week' : 'Train this week']);
  return `<button class="btn dark" data-act="train" style="font-size:20px">${label}</button>${nm && nm.week > W.e.week + 1 && !c.mp ? `<button class="btn" data-act="train-to">Train to week ${nm.week}</button>` : ''}`;
}
/** the week's buttons @param {Career} c @param {Week} W @param {Turn | null} mp */
function weekButtons(c, W, mp) {
  if (mp?.together && ((W.raceWeek && !W.trk) || mp.allWeeks)) return mp.together;
  if (W.trk && W.raceWeek) return trackButtons(c, W);
  if (W.raceWeek && W.sq?.runs) return '<button class="btn go" data-act="race" style="font-size:20px">Race it</button><button class="btn" data-act="sim">Simulate the race</button>';
  if (W.raceWeek) return `<button class="btn dark" data-act="sim">${outLabel(c.ath, W.outWhy, ['Watch from the side (injured)', 'Watch from the side (resting)', 'Watch the team race'])}</button>`;
  return trainButtons(c, W);
}

/** the decision that holds up the week @param {Athlete} a @param {Week['pending']} pending */
function pendingLine(a, pending) {
  if (!pending) return '';
  return `<p class="selline out" style="margin-top:14px">${pending === 'rehab' ? 'Pick a rehab plan first.' : `Decide about your ${esc(siteName(a, a.body?.flare?.site))} first.`}</p>`;
}
/** @param {Career} c */
function metersHtml(c) {
  const a = c.ath, ready = freshness(a), hs = healthMeter(c);
  return `<div class="meters">
            ${meter('Fitness', a.fitness, 1.1)}
            ${meter('Fatigue', a.fatigue, 1.4, a.fatigue > 0.9)}
            ${meter('Readiness now', ready + 0.045, 0.075, ready < 0, (ready >= 0 ? '+' : '') + (ready * 100).toFixed(1) + '%')}
            ${meter('Morale', a.morale, 1)}
            ${meter('Health', hs.v, 1, hs.warn, hs.txt)}
          </div>`;
}
/** the coach's plan, the week's decision, the warm-up and the training plan @param {Career} c @param {Week} W */
function planHtml(c, W) {
  const { raceWeek, trk, prog, cp } = W, wk = K.thisWeek(c);
  const meet = W.meet; // none in a training week
  const temp = raceWeek && meet ? (trk ? T.venueCourse(meet) : courseOf(meet.course))?.temp ?? 12 : null;
  const collegeCoach = cp && prog ? { why: `Coach ${coachName(prog)}'s plan. ${PHIL[prog.phil].label}: ${PHIL[prog.phil].sub}` } : null;
  return `${coachLine(W)}
          ${TR.decisionCard(c, wk)}
          ${W.iRace && temp !== null ? TR.warmupCard(c, temp) : ''}
          ${planCard(c, wk, { raceWeek, champ: !!meet?.champ, injured: c.ath.injury > 0, collegeCoach })}`;
}
/** @param {Career} c @param {Week} W @param {Flash | null | undefined} flash @param {Turn | null} mp */
function weekCard(c, W, flash, mp) {
  const a = c.ath, { meet, raceWeek, trk, sq, pending } = W;
  return `
        ${mp?.head ?? ''}
        ${flash ? flashPanel(flash, ' id="flash" style="border-color:var(--ink);scroll-margin-top:12px"') : ''}
        <div class="week-card">
          ${TUT.link('career')}
          ${weekHead(c, W)}
          ${sq && meet && !trk ? selectionLine(c, sq, meet) : ''}
          ${raceWeek && meet ? rivalsHere(c, meet) : ''}
          ${raceWeek && meet && (trk ? W.tRuns : sq?.runs) ? hurtLine(c, meet) : ''}
          ${metersHtml(c)}
          ${rehabCard(c)}${niggleCard(c)}
          <div id="formbox">${formGuide(c, W.e, raceWeek)}</div>
          ${planHtml(c, W)}
          <div class="muted" style="font-size:14px" id="risk">${riskLine(K.weekRisk(c))}</div>
          ${pendingLine(a, pending)}
          <div class="btn-row ${pending ? 'pending' : ''}" style="margin-top:16px">
            ${weekButtons(c, W, mp)}
          </div>
        </div>
        <div><h3 style="font-size:24px;margin-bottom:8px">Diary</h3><div class="log">${c.log.slice(0, 9).map((l) => `<p class="${l.kind}">${esc(l.text)} <span class="muted" style="font-size:13px">S${l.s} W${l.w}</span></p>`).join('')}</div></div>`;
}

/** @param {Athlete} a */
function ratingsPanel(a) {
  /** @param {keyof import('../sim/types.js').Ratings} k */
  const r = (k) => Math.round(a.a[k]);
  return `<div class="panel"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap"><h3>Ratings</h3><span class="stars" title="Potential">${stars(potStars(a))}</span></div>
          <div class="ratings">${ATTRS.map((x) => `<div class="rating" title="${esc(x.tip)}"><span>${x.label}</span><span class="bar"><i style="width:${r(x.k)}%"></i></span><span class="v">${r(x.k)}</span></div>`).join('')}</div>
          <p class="muted" style="font-size:14px;margin:10px 0 0">Racing style: ${TACTIC[a.tactic].label} <button class="btn small ghost" data-act="tactic" style="margin-left:6px">Change</button></p></div>`;
}
/** a cross country result on the schedule @param {Career} c @param {K.MeetEntry} x @param {SchedEntry} e */
function xcResult(c, x, e) {
  const res = c.results[c.season + ':' + x.meet.key];
  if (!res) return K.meetSkipped(c, x) && x.week <= e.week ? 'DNQ' : '';
  return res.place ? ordinal(res.place) + ', ' + fmtTime(res.time, 0) : (res.why ? WHY_SHORT[res.why] : undefined) ?? 'DNS';
}
/** @param {Career} c @param {SchedEntry} e */
function xcSchedPanel(c, e) {
  return `<div class="panel"><h3>Schedule</h3><ul class="sched">${c.sched.filter((x) => x.type === 'meet').map((x) => `<li class="${weekCls(x.week, e.week)}"><span class="wk">W${x.week}</span><span class="t">${esc(x.meet.name)}<small>${esc(courseAt(x.meet.course).name)}${x.meet.needs ? ', qualifier needed' : ''}</small></span><span class="rs">${xcResult(c, x, e)}</span></li>`).join('')}</ul></div>`;
}
/** your best on each course @param {Career} c */
function coursePrsPanel(c) {
  const prs = Object.entries(c.prs).map(([k, v]) => { const [cid, d] = k.split(':'); return { c: courseAt(cid), d: +d, ...v }; }).sort((x, y) => x.d - y.d || x.time - y.time);
  if (!prs.length) return '';
  return `<div class="panel"><h3>Course records</h3><div class="tbl-wrap"><table class="res"><thead><tr><th>Course</th><th class="r">Dist</th><th class="r">Best</th></tr></thead><tbody>${prs.map((p) => `<tr><td>${esc(p.c.name)}</td><td class="r">${(p.d / 1000).toFixed(p.d % 1000 ? 2 : 0)}K</td><td class="r"><b>${fmtTime(p.time)}</b></td></tr>`).join('')}</tbody></table></div></div>`;
}
/** @param {Career} c */
const trophyChips = (c) => c.trophies.map((t) => `<span class="trophy ${trophyCls(t.place)}"><i></i>${esc(t.label)}, S${t.s}</span>`).join('');

/** the hub's second column @param {Career} c @param {Week} W */
function sideHtml(c, W) {
  const { prog, trk, e } = W;
  return `
        ${bodyPanel(c)}
        ${formChart(c)}
        ${TR.workoutPanel(c)}
        ${TR.progressPanel(c)}
        ${trk ? eventsPanel(c) : ''}
        ${c.tier === 'hs' ? recruitPanel(c) : ''}
        ${prog ? programPanel(c, prog) : ''}
        ${ratingsPanel(c.ath)}
        ${trk ? trackSchedPanel(c, e) : xcSchedPanel(c, e)}
        ${prog && !trk ? pollPanel(c) : ''}
        ${rivalsPanel(c)}
        ${bestsPanel(c)}
        ${trackRecordsPanel(c)}
        ${coursePrsPanel(c)}
        ${c.trophies.length ? `<div class="panel"><h3>Trophy case</h3><div class="chips">${trophyChips(c)}</div></div>` : ''}
        ${honoursPanel(c)}
        ${c.mp && c.tier !== 'pro' ? '' : `<div class="btn-row"><button class="btn small ghost" data-act="retire">${c.tier === 'pro' ? 'Retire' : 'Abandon career'}</button></div>`}
      `;
}

/**
 * The week. `mp`: a shared career's turn (js/ui/mpCareer.js): { head, together, onAct }; a team
 * career's week (js/ui/teamCareer.js) adds `allWeeks`: its buttons stand in for training weeks' too.
 * @param {App} app @param {Career} c @param {Flash | null} [flash] @param {Turn | null} [mp]
 */
export function hub(app, c, flash, mp = null) {
  const route = c.mp && 'team' in c.mp ? teamRoute : sharedRoute;
  if (c.mp && !mp && route) { route(app, c, flash); return; }
  if (!mp && !c.mp && hubExtra) mp = hubExtra(app, c) ?? null; // a league friend at the same meet (js/ui/leagueLive.js)
  setCareerOwner(c.profile); setBookCareer(c);
  K.autoPlan(c);
  const W = weekOf(c);
  app.page(`${bandHtml(c, W)}
    <div class="page"><div class="page-in hub">
      <div style="display:grid;gap:22px;align-content:start">${weekCard(c, W, flash, mp)}
      </div>
      <div style="display:grid;gap:22px;align-content:start">${sideHtml(c, W)}</div>
    </div></div>`, 'career-hub');
  if (flash) $opt('#flash')?.scrollIntoView({ block: 'nearest' });
  if (W.pending) $$('.btn-row.pending button[data-act]').forEach((b) => { /** @type {HTMLButtonElement} */ (b).disabled = true; b.title = 'Decide about the injury or niggle first'; });
  wireHub(app, c, W, mp);
  TUT.onHub(app, c, 'career', () => K.saveCareer(c)); // the training tour: starts on a brand new career
}

/** @param {App} app @param {Career} c @param {Week} W @param {Turn | null} mp */
function wireHub(app, c, W, mp) {
  const page = $('#scr-page');
  const save = () => K.saveCareer(c);
  const ctx = careerCtx(c, { autoFn: () => K.autoPlan(c) });
  page.oninput = (ev) => {
    const t = /** @type {HTMLInputElement} */ (ev.target);
    if (t.id !== 'miles') return;
    c.plan.miles = Number(t.value); c.plan.auto = false;
    $('#mi-v').textContent = c.plan.miles + ' mi';
    $('#risk').textContent = riskLine(K.weekRisk(c));
    $('#formbox').innerHTML = formGuide(c, W.e, W.raceWeek);
  };
  page.onchange = (ev) => {
    const t = /** @type {HTMLInputElement} */ (ev.target);
    if (t.id === 'miles') { K.saveCareer(c); hub(app, c); } else if (TR.onChange(ctx, t, { save })) hub(app, c);
  };
  page.onclick = (ev) => {
    const b = hit(ev); if (!b) return;
    if (b.dataset.nav === 'home') { app.home(); return; }
    if (TR.onClick(app, ctx, b, () => hub(app, c), { save })) return;
    const { niggle, rehab } = b.dataset;
    if (niggle) { if (isNiggleMode(niggle)) K.setNiggleMode(c, niggle); hub(app, c); return; }
    if (rehab) { if (isRehab(rehab)) K.setRehab(c, rehab); hub(app, c); return; }
    const act = b.dataset.act;
    if (mp?.onAct?.(act)) return;
    if (act) ACTS.get(act)?.(app, c, W);
  };
}

/** @type {Map<string, (app: App, c: Career, W: Week) => void>} */
const ACTS = new Map(Object.entries({
  /** @param {App} app @param {Career} c */
  'back-early': (app, c) => backEarly(app, c),
  /** @param {App} app @param {Career} c */
  h2h: (app, c) => rivalsPage(app, c, () => hub(app, c)),
  /** @param {App} app @param {Career} c */
  recruit: (app, c) => board(app, c, { back: () => hub(app, c) }),
  /** @param {App} app @param {Career} c @param {Week} W */
  't-race': (app, c, W) => trackMeet(app, c, meetOf(W), true, back(app, c)),
  /** @param {App} app @param {Career} c @param {Week} W */
  't-sim': (app, c, W) => trackMeet(app, c, meetOf(W), false, back(app, c)),
  't-rest': restMeet,
  /** @param {App} app @param {Career} c */
  't-events': (app, c) => eventPicker(app, c, { modal: true, onDone: () => hub(app, c) }),
  /** @param {App} app @param {Career} c */
  coach: (app, c) => { c.plan.auto = true; K.autoPlan(c); K.saveCareer(c); hub(app, c); },
  /** @param {App} app @param {Career} c */
  unredshirt: (app, c) => { K.redshirt(c, false); hub(app, c); },
  redshirt: redshirtModal,
  /** @param {App} app @param {Career} c */
  train: (app, c) => trainWeeks(app, c, false),
  /** @param {App} app @param {Career} c */
  'train-to': (app, c) => trainWeeks(app, c, true),
  /** @param {App} app @param {Career} c @param {Week} W */
  race: (app, c, W) => raceMeet(app, c, meetOf(W), true),
  /** @param {App} app @param {Career} c @param {Week} W */
  sim: (app, c, W) => raceMeet(app, c, meetOf(W), false),
  tactic: tacticModal,
  retire: retireModal,
}));

// sit out a track meet: the week goes by, and the meet with it
/** @param {App} app @param {Career} c @param {Week} W */
function restMeet(app, c, W) {
  const meet = meetOf(W);
  const rep = K.advanceWeek(c);
  T.beginMeet(c, meet);
  /** @type {{ lines: string[] }} */
  const out = T.finishTrackMeet(c, meet);
  const st = K.nextWeek(c); K.saveCareer(c);
  const lines = [...out.lines.map((t) => ({ t })), ...gainLines(rep), ...newsLines(c.news)];
  back(app, c)({ title: meet.name, lines }, st === 'season-end');
}
/** @param {App} app @param {Career} c */
function redshirtModal(app, c) {
  const m = app.modal('<h3>Redshirt this season?</h3><p>Train with the team, race only open meets, and keep the year of eligibility. Training counts 12% more.</p><p class="muted">One per career.</p><div class="btn-row"><button class="btn go" data-y="1">Redshirt</button><button class="btn" data-n="1">Keep racing</button></div>');
  m.onclick = (e2) => { const y = hit(e2, '[data-y]'), n = hit(e2, '[data-n]'); if (!y && !n && e2.target !== m) return; app.closeModal(); if (y) K.redshirt(c, true); hub(app, c); };
}
/** @param {App} app @param {Career} c */
function tacticModal(app, c) {
  const a = c.ath;
  const m = app.modal(`<h3>Racing style</h3><div class="plan-grid">${Object.entries(TACTIC).map(([k, t]) => `<button class="plan ${a.tactic === k ? 'on' : ''}" data-t="${k}"><b>${t.label}</b><span>${t.tip}</span></button>`).join('')}</div>`);
  m.onclick = (e2) => { const t = hit(e2, '[data-t]'); if (e2.target === m) app.closeModal(); if (!t) return; a.tactic = isTactic(t.dataset.t) ? t.dataset.t : a.tactic; K.saveCareer(c); app.closeModal(); hub(app, c); };
}
/** @param {App} app @param {Career} c */
function retireModal(app, c) {
  const pro = c.tier === 'pro';
  const m = app.modal(`<h3>${pro ? 'Hang up the spikes?' : 'Abandon this career?'}</h3><p>${pro ? 'Your career ends here.' : 'This deletes the save for good.'}</p><div class="btn-row"><button class="btn go" data-x="yes">${pro ? 'Retire' : 'Delete career'}</button><button class="btn" data-x="no">Keep going</button></div>`);
  m.onclick = (e2) => {
    const x = hit(e2, '[data-x]')?.dataset.x; if (!x) return;
    app.closeModal();
    if (x !== 'yes') return;
    if (pro) summary(app, c); else { K.deleteCareer(); app.home(); }
  };
}

/**
 * What weeks of training add up to.
 * @typedef {{ gains: Record<string, number>, lines: Line[], news: string[], weeks: number, injured: number, healed: boolean,
 *   wlines: Line[], lastSrc: import('../game/careerWeek.js').WeekReport['src'] }} Weeks
 */
/** one week: train it, and add it up @param {Career} c @param {Weeks} acc @returns {string} the career's state after it */
function trainWeek(c, acc) {
  const rep = K.advanceWeek(c); acc.weeks++;
  acc.wlines = TR.reportLines(c, rep); acc.lastSrc = rep.src;
  for (const [k, v] of Object.entries(rep.gains)) acc.gains[k] = (acc.gains[k] ?? 0) + v;
  for (const t of rep.events) acc.lines.push({ t });
  acc.lines.push(...(rep.body ?? []));
  if (rep.injured) acc.injured = rep.injured;
  acc.healed ||= !!rep.healed;
  const st = K.nextWeek(c);
  acc.news.push(...(c.news ?? []));
  return st;
}
/** a week of training, or weeks up to the next meet @param {App} app @param {Career} c @param {boolean} toMeet */
function trainWeeks(app, c, toMeet) {
  const a = c.ath, f0 = { fit: a.fitness, fat: a.fatigue };
  /** @type {Weeks} */
  const acc = { gains: {}, lines: [], news: [], weeks: 0, injured: 0, healed: false, wlines: [], lastSrc: undefined };
  /** @type {string} */
  let st;
  do st = trainWeek(c, acc);
  while (toMeet && st === 'ok' && !acc.injured && !acc.healed && !c.ath.body?.flare && K.weekNow(c).type !== 'meet');
  K.saveCareer(c);
  const { gains, lines, news, weeks, wlines, lastSrc } = acc;
  const out = [...wlines, ...gainLines({ gains, injured: 0, events: [], src: weeks === 1 ? lastSrc : undefined }), { t: `Fitness ${pct(f0.fit, 1.1)} → ${pct(a.fitness, 1.1)}, fatigue ${pct(f0.fat, 1.4)} → ${pct(a.fatigue, 1.4)}.`, k: a.fitness >= f0.fit ? 'good' : '' }, ...lines, ...newsLines(news)];
  if (st === 'season-end') { seasonEnd(app, c, { title: 'Season over', lines: out }); return; }
  hub(app, c, { title: weeks > 1 ? `${weeks} weeks of training` : 'Week done', lines: out });
}

/** @param {string} t @param {{ form?: { sec: number } | null }} out */
function xcK(t, out) {
  if (/^Race-day form/.test(t)) return (out.form?.sec ?? -1) >= 0 ? 'good' : 'bad';
  return (/qualified|at-large/i.test(t) && !/^Not/.test(t)) || /^You beat/.test(t) ? 'good' : '';
}
/** @typedef {import('./screenTypes.js').Race} Race */
/** your place, or the team's if you didn't run @param {Career} c @param {Race} race @returns {Line[]} */
function placeLines(c, race) {
  const P = race.runners.find((/** @type {import('./screenTypes.js').Runner} */ x) => x.ath.id === 'me');
  if (P) return [{ t: `${ordinal(P.place)} of ${race.runners.length} in ${fmtTime(P.time)}.`, k: P.place <= 3 ? 'good' : '' }];
  const tl = c.tier === 'college' ? teamScores(race).find((t) => t.teamId === c.team.id) : null;
  return tl ? [{ t: `${c.team.name} placed ${ordinal(tl.place)} of ${teamScores(race).length} teams.` }] : [];
}
// race (or simulate) a cross country meet
/** @param {App} app @param {Career} c @param {Meet} meet @param {boolean} live */
function raceMeet(app, c, meet, live) {
  const rep = K.advanceWeek(c);
  /** @type {Race} */
  const race = K.buildMeet(c, meet);
  const after = () => {
    /** @type {{ lines: string[], form?: { sec: number } | null }} */
    const out = K.recordMeet(c, race, meet);
    const P = race.runners.find((/** @type {import('./screenTypes.js').Runner} */ x) => x.ath.id === 'me');
    const wl = P ? TR.warmLine(c, race.D, (/** @type {number} */ f, /** @type {number} */ d) => K.formSeconds(f, d, c.sex, c.tier)) : null;
    const peak = TR.peakLine(c, meet);
    const lines = [...placeLines(c, race), ...out.lines.map((t) => ({ t, k: xcK(t, out) })), ...(wl ? [wl] : []), ...(peak ? [peak] : []), ...gainLines(rep), ...TR.reportLines(c, rep)];
    const st = K.nextWeek(c); K.saveCareer(c);
    lines.push(...newsLines(c.news));
    back(app, c)({ title: meet.name, lines }, st === 'season-end');
  };
  const myTeam = K.myTeamForRace(c, meet).id;
  if (live && race.player) {
    runRace(app, { race, mode: 'player', myTeam, onDone: after, continueLabel: 'Back to the team', onQuit: () => { race.simulateToEnd(0.25); after(); } });
    return;
  }
  if (race.player?.ctrl) race.player.ctrl.auto = true;
  race.simulateToEnd(0.25);
  showResults(app, race, { mode: 'player', myTeam, onContinue: after, continueLabel: 'Back to the team' });
}

/** @param {App} app @param {Career} c */
function backEarly(app, c) {
  const a = c.ath, inj = a.body?.inj;
  if (!inj) { hub(app, c); return; }
  const n = a.injury;
  const L = niggleLevel(Math.min(4.5, 2.5 + 0.6 * n));
  const p = Math.min(1, Math.max(0.08 + 0.12 * Math.max(0, L - 3), 0.06) * (1.3 + 0.8 * n));
  const pen = Math.min(0.015, 0.004 + 0.003 * Math.min(3, n) + 0.003 * Math.max(0, L - 1));
  const I = INJ[inj.type] ?? /** @type {{ label: string }} */ (INJ.knock);
  const m = app.modal(`<h3>Come back ${wks(n)} early?</h3>
    <p>${esc(I.label)} hasn't healed yet. ${p >= 0.85 ? 'It\'s almost sure to go again' : `There's a ${Math.round(p * 100)}% chance a week it goes again`}, and your first races back will be ${(pen * 100).toFixed(1)}% slower.</p>
    <div class="btn-row"><button class="btn go" data-x="yes">Come back now</button><button class="btn" data-x="no">Keep rehabbing</button></div>`);
  m.onclick = (e) => {
    const x = hit(e, '[data-x]')?.dataset.x;
    if (!x && e.target !== m) return;
    app.closeModal();
    if (x !== 'yes') { hub(app, c); return; }
    const w = K.returnEarly(c);
    hub(app, c, { title: 'Back early', lines: [{ t: `You're back running ${wks(w)} before ${injuryName(inj.type)} has healed.`, k: 'bad' }] });
  };
}

// ---------------------------------------------------------------- season transitions
/** @param {Career} c @param {{ trk: boolean, toTrack: boolean, indoor: boolean }} o */
function seasonTitle(c, { trk, toTrack, indoor }) {
  if (indoor) return 'Indoor season over';
  if (trk) return `Track season ${c.season} in the books`;
  return toTrack ? 'Cross country season over' : `Season ${c.season} in the books`;
}
/** @param {Career} c */
function nextLabelOf(c) {
  if (c.tier === 'hs' && c.year === 4) return 'Signing day';
  return c.tier === 'college' && (c.colSeasons ?? 0) + (c.redshirt ? 0 : 1) >= 4 ? 'What comes next' : 'Into the off-season';
}
/** the season's cross country races @param {HistoryEntry[]} rows */
function xcTable(rows) {
  return `<div class="tbl-wrap"><table class="res"><thead><tr><th class="opt">Wk</th><th>Meet</th><th>Course</th><th class="r">Place</th><th class="r">Time</th><th class="r opt">Form</th><th class="r">Team</th></tr></thead><tbody>
        ${rows.map((h) => `<tr><td class="opt">${h.week}</td><td>${esc(h.meet)}</td><td>${esc(courseAt(h.course).name)}</td><td class="r">${h.place ? `${ordinal(h.place)} / ${h.of}` : (h.why ? WHY_SHORT[h.why] : undefined) ?? 'DNS'}</td><td class="r">${h.time ? fmtTime(h.time) : '—'}</td><td class="r opt">${h.form != null ? sgn(h.form) : '—'}${h.hurt ? ' <small class="muted" title="Raced hurt">hurt</small>' : ''}</td><td class="r">${h.teamPlace ? ordinal(h.teamPlace) : '—'}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No races this season.</td></tr>'}
      </tbody></table></div>`;
}
/** @param {boolean} toIndoor @param {boolean} toTrack @param {boolean} indoor @param {string} nextLabel */
function seasonButtons(toIndoor, toTrack, indoor, nextLabel) {
  if (!toTrack) return `${toIndoor ? '<button class="btn go" id="s-indoor" style="font-size:20px">Indoor season</button>' : ''}<button class="btn go" id="s-next" style="font-size:20px">${nextLabel}</button>`;
  let label = indoor ? 'On to the outdoor season' : 'On to the track season';
  if (toIndoor) label = 'Skip to outdoor track';
  return `${toIndoor ? '<button class="btn go" id="s-indoor" style="font-size:20px">Indoor season</button>' : ''}<button class="btn ${toIndoor ? '' : 'go'}" id="s-track" style="font-size:20px">${label}</button><button class="btn" id="s-next">Skip track (${esc(nextLabel.toLowerCase())})</button>`;
}
/** @param {App} app @param {Career} c @param {Flash | null} [flash] */
function seasonEnd(app, c, flash) {
  /** @type {HistoryEntry[]} */
  const rows = K.seasonSummary(c);
  const trk = !!T.inTrack(c), toTrack = !!T.canStartTrack(c), toIndoor = !!T.canStartIndoor(c), indoor = !!T.isIndoorSeason(c);
  const line = seasonLine(c);
  /** @type {'xc' | 'indoor' | 'outdoor'} */
  let part = trk ? 'outdoor' : 'xc';
  if (trk && indoor) part = 'indoor';
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs">${c.mp ? '' : '<button class="btn ghost small" id="s-menu">← Menu</button>'}<span class="tag">${esc(K.classLabel(c))}</span></div><h2>${seasonTitle(c, { trk, toTrack, indoor })}</h2><p class="lead">${esc(c.team.name)}, ${esc(fullName(c.ath))}</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:24px">
      ${flash ? flashPanel(flash) : ''}
      ${trk ? trackTable(rows) : xcTable(rows)}
      ${line ? `<p>${line}</p>` : ''}
      ${partHonoursPanel(c, c.season, part)}
      ${bestsPanel(c, { season: true })}
      ${bodySeasonPanel(c, bodyHist(c, { s: c.season, part: c.part ?? 'xc' }), 'Injuries and niggles')}
      ${trk ? trackRecordsPanel(c) : ''}
      <div class="btn-row">${seasonButtons(toIndoor, toTrack, indoor, nextLabelOf(c))}</div>
    </div></div>`);
  if (!c.mp) $('#s-menu').onclick = (e) => { e.stopPropagation(); app.home(); }; // the season's end is saved: Continue career comes back here
  if (toTrack) $('#s-track').onclick = () => eventPicker(app, c, { indoor: false, onDone: () => hub(app, c, { title: 'The track season', lines: [{ t: `${T.seasonEvents(c).map(eventName).join(' and ')}.`, k: 'good' }] }) });
  if (toIndoor) $('#s-indoor').onclick = () => eventPicker(app, c, { indoor: true, onDone: () => hub(app, c, { title: 'The indoor season', lines: [{ t: `${T.seasonEvents(c).map(eventName).join(' and ')} on 200 m tracks.`, k: 'good' }, { t: 'The turns are tight, so most passing happens on the straights.' }] }) });
  $('#s-next').onclick = () => nextSeason(app, c);
}
/** @param {App} app @param {Career} c */
function nextSeason(app, c) {
  const before = roundA(c.ath);
  const st = K.endSeason(c);
  K.saveCareer(c);
  if (st === 'recruit') { signingDay(app, c); return; }
  if (st === 'pro-decision') { proDecision(app, c); return; }
  if (st === 'retire') { summary(app, c); return; }
  if (st === 'offseason') { offseason(app, c); return; }
  const after = roundA(c.ath);
  const ch = ATTRS.map((x) => /** @type {[string, number]} */ ([x.label, after[x.k] - before[x.k]])).filter(([, d]) => d !== 0);
  hub(app, c, { title: 'Off-season', lines: [{ t: ch.length ? `Over the winter: ${ch.map(([l, d]) => `${l} ${d > 0 ? '+' : ''}${d}`).join(', ')}.` : 'No change over the winter.', k: 'good' }, ...newsLines(c.news)] });
}
/** @param {Career} c */
function seasonLine(c) {
  const t = c.trophies.filter((x) => x.s === c.season);
  if (t.length) return `${t.map((x) => x.label).join('; ')}.`;
  const best = bestResult(K.seasonSummary(c));
  return best ? `Your best result was ${ordinal(best.place ?? 0)}${best.track ? ` in the ${eventName(String(best.event))}` : ''} at the ${best.meet}${best.rating ? `, rated ${best.rating.pts}` : ''}.` : '';
}

/** @param {App} app @param {Career} c */
function signingDay(app, c) {
  R.signingDay(c); K.saveCareer(c); // late offers (once); older saves reach signing day without them
  board(app, c, {
    signing: true,
    onSign: () => {
      const p = K.program(c);
      if (!p) throw new Error('signed, but with no college');
      hub(app, c, { title: `Signed with ${c.team.name}`, lines: [{ t: `You join ${c.team.name} (${scholLabel(c.schol).toLowerCase()}).`, k: 'good' }, { t: `Coach ${coachOf(c, p)}: ${PHIL[p.phil].label.toLowerCase()}. ${PHIL[p.phil].detail}` }, { t: `You start at #${K.mySpot(c) ?? '—'} on their depth chart.` }] });
    },
  });
}
/** @param {App} app @param {Career} c */
function offseason(app, c) { offseasonScreen(app, c, { onDone: (/** @type {Flash} */ flash) => hub(app, c, flash) }); }

/** @param {App} app @param {Career} c */
function proDecision(app, c) {
  const o = K.proOffer(c);
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Graduation</span></div><h2>${o.sponsored ? 'A contract offer' : 'No contract yet'}</h2><p class="lead">${o.sponsored ? 'A pro club wants you.' : 'No money, but you can still race.'}</p></div></div>
    <div class="page"><div class="page-in"><div class="btn-row"><button class="btn go" data-x="pro" style="font-size:20px">${o.sponsored ? 'Sign and turn pro' : 'Keep running, unsponsored'}</button><button class="btn" data-x="retire">Retire</button></div></div></div>`);
  $('#scr-page').onclick = (e) => { const x = hit(e, '[data-x]')?.dataset.x; if (x === 'pro') { K.turnPro(c); hub(app, c); } if (x === 'retire') summary(app, c); };
}

/** @type {Record<import('./screenTypes.js').Tier, string>} */
const LEVEL = { hs: 'High school', college: 'College', pro: 'Senior' };
/** a race in the career's history: the event, or the cross country distance @param {HistoryEntry} x */
function raceCol(x) {
  if (x.track) return `${esc(eventName(x.event))} (track)`;
  return x.dist ? `${(x.dist / 1000).toFixed(x.dist % 1000 ? 1 : 0)}K XC` : '';
}
/** @param {App} app @param {Career} c */
function summary(app, c) {
  if (c.mp) { c.over = true; K.saveCareer(c); } // a shared career keeps it, finished
  else K.deleteCareer(); // the career is over; the summary below is its last screen
  const peak = Math.max(c.peak ?? 0, ovr(roundA(c.ath)));
  const h = c.history.filter((x) => x.place);
  const wins = h.filter((x) => x.place === 1).length;
  const titles = c.trophies.filter((t) => t.place === 1);
  app.page(`
    <div class="band"><div class="band-in"><div class="crumbs"><span class="tag">Career complete</span></div><h2>${esc(fullName(c.ath))}</h2><p class="lead">${c.season} seasons, ${h.length} races, ${wins} wins, ${titles.length} titles, peak ${peak} OVR</p></div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:24px">
      <div class="chips">${trophyChips(c) || '<span class="muted">No championship podiums.</span>'}</div>
      ${honoursPanel(c)}
      ${bestsPanel(c, { all: true })}
      ${trackRecordsPanel(c, { all: true })}
      <div class="panel"><h3>Head to head</h3>${h2hTable(c)}</div>
      ${bodySeasonPanel(c, bodyHist(c).filter((x) => x.kind === 'injury'), 'Injury history', { career: true })}
      <div class="tbl-wrap"><table class="res"><thead><tr><th>Season</th><th>Level</th><th>Meet</th><th>Race</th><th class="r">Place</th><th class="r">Time</th></tr></thead><tbody>
        ${c.history.map((x) => `<tr><td>${x.s}</td><td>${LEVEL[x.tier]}</td><td>${esc(x.meet)}</td><td>${raceCol(x)}</td><td class="r">${x.place ? ordinal(x.place) + ' / ' + x.of : 'DNS'}</td><td class="r">${x.time ? fmtTime(x.time, x.track ? 2 : 1) : '—'}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="btn-row">${c.mp ? '<button class="btn go" data-x="mp">Continue</button>' : '<button class="btn go" data-x="new">Start a new career</button><button class="btn" data-x="menu">Menu</button>'}</div>
    </div></div>`);
  $('#scr-page').onclick = (e) => {
    const x = hit(e, '[data-x]')?.dataset.x; if (!x) return;
    if (x === 'mp') { hub(app, c); return; }
    K.deleteCareer();
    if (x === 'new') createCareer(app, (nc) => hub(app, nc)); else app.home();
  };
}
