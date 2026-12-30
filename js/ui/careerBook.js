// What's on the pages of a runner's log book, week by week: the sections down its side, the page beside the week (the next
// meet, your legs, your goals, the diary) and each section's own two pages. The week itself is in career.js.

import { esc, fmtTime, ordinal } from '../util.js';
import { ATTRS, ovr, fullName } from '../sim/athlete.js';
import { courseById } from '../data/courses.js';
import * as K from '../game/career.js';
import * as R from '../game/recruiting.js';
import * as T from '../game/track.js';
import * as TF from '../game/tfCareer.js';
import * as PR from '../game/pastRunners.js';
import * as WO from '../game/workouts.js';
import * as TL from '../game/trial.js';
import * as RV from '../game/rivals.js';
import * as G from '../game/goal.js';
import { minutes, nextMinute } from '../game/varsity.js';
import { conferenceOf, programById } from '../game/programs.js';
import { fame, postDue } from '../game/followers.js';
import { seasonFar } from '../game/howFar.js';
import { OWN_CAREERS } from '../game/tfGroups.js';
import { DIVS } from './screenTypes.js';
import * as TR from './training.js';
import * as TUT from './tutorial.js';
import { minutesRows } from './minutes.js';
import { proPanel } from './proLife.js';
import { lastPanel } from './pastRunners.js';
import { todoPanel } from './stillToDo.js';
import { bestsPanel } from './bests.js';
import { honorsPanel } from './rivals.js';
import { careerSeasons } from './seasons.js';
import { act, moreHtml, part, row, sec } from './logbook.js';
import { panel } from './pageKit.js';
import { eventsPanel, trackSchedPanel, trackRecordsPanel } from './careerTrack.js';
import { bodyHist, bodyPanel, bodySeasonPanel, formChart, formLine, healthMeter, nextMeetLine, pct, pollList, pollPanel, programPanel, riskLine, roundA } from './careerPanels.js';

/** @typedef {import('./screenTypes.js').Career} Career @typedef {import('./logbook.js').Place} Place */
/** @typedef {ReturnType<typeof import('./career.js').hubParts.weekOf>} Week */
/** @typedef {{ left: string, right?: string, tabs?: [string, string][] }} Pages */
/** @typedef {{ ratings: string, sched: string, courses: string, trophies: string, late: string }} Made panels career.js makes */

/** the sections along the bottom of a phone @param {Career} c */
export const mainOf = (c) => ['week', 'sched', c.tier === 'college' ? 'program' : c.tier === 'hs' ? 'recruit' : 'book', 'rivals'];

/** An offer to answer, or a post someone paid for, beside Followers. @param {Career} c */
function fameNote(c) {
  if (postDue(c)) return 'post due';
  const n = fame(c)?.offers.filter((o) => !o.wait).length ?? 0;
  return n ? `${n} offer${n === 1 ? '' : 's'}` : '';
}
/** What waits for an answer this week. @param {Career} c @param {Week} W */
export function asks(c, W) {
  const ev = c.ath.injury > 0 ? null : WO.weekDecision(c, K.thisWeek(c));
  return (W.pending ? 1 : 0) + (TL.trialNow(c) ? 1 : 0) + (ev?.id && !ev.choice ? 1 : 0);
}
/** The sections, with what each has for you. @param {Career} c @param {Week} W @returns {Place[]} */
export function placesOf(c, W) {
  const offers = c.tier === 'hs' ? Object.keys(R.ensureRecruit(c).offers).length : 0, wait = asks(c, W);
  /** @type {(Place | false)[]} */
  const all = [
    { k: 'week', t: 'This week', n: wait || '', hot: wait > 0 },
    { k: 'sched', t: 'Schedule' },
    { k: 'training', t: 'Training', sub: 'Workouts and what they did' },
    { k: 'body', t: 'Body', sub: 'What\'s sore, and injuries' },
    c.tier === 'hs' && { k: 'recruit', t: 'Recruiting', n: offers ? `${offers} offer${offers === 1 ? '' : 's'}` : '' },
    !!W.prog && { k: 'program', t: 'Program', sub: esc(K.standing(c)) },
    { k: 'rivals', t: 'Rivals' },
    { k: 'ratings', t: 'Ratings', n: ovr(roundA(c.ath)), sub: 'Speed, hills, kick' },
    !!fame(c) && { k: 'fans', t: 'Followers', n: fameNote(c), sub: 'Posts, deals and money' },
    { k: 'book', t: 'Record book', sub: 'PRs, records, honors' },
    { k: 'seasons', t: 'Seasons', sub: 'Every result, season by season' },
  ];
  return all.flatMap((p) => (p ? [p] : []));
}

/** Where you are, for the head of every page. @param {Career} c @param {Week} W */
export function whereYou(c, W) {
  const cls = `${esc(K.classLabel(c).replace(' (college)', ''))}${c.tier === 'pro' ? ', ' : ' at '}${esc(c.team.name)}`, week = `week\u00a0${W.e.week}\u00a0of\u00a0${c.sched[c.sched.length - 1].week}`, trk = W.trk ? (T.isIndoorSeason(c) ? ', indoors' : ', track') : '';
  return `<span class="pc">${cls}, ${c.ath.age}<br>Season ${c.season}${trk}, ${week}</span><span class="ph">${cls}, ${week}</span><br>${fmtTime(K.flat5k(c.ath), 0)} on a flat 5K`;
}

/** "He leads you 5–3" @param {Career} c @param {{ w: number, l: number } | undefined} h */
export function leadText(c, h) {
  if (!h || !(h.w + h.l)) return 'Not raced yet';
  if (h.w === h.l) return `Even, ${h.w} each`;
  return h.w > h.l ? `You lead ${h.w}–${h.l}` : `${c.sex === 'F' ? 'She' : 'He'} leads you ${h.l}–${h.w}`;
}
/** @param {Career} c @param {Week} W */
function nextHtml(c, W) {
  const m = W.nextMeet ? K.meetOf(W.nextMeet) : null, rv = RV.closest(c), last = c.sched[c.sched.length - 1].week;
  const inWks = (W.nextMeet?.week ?? 0) - W.e.week, at = m ? (m.track ? T.venueName(m) : courseById(m.course)?.name) ?? '' : '';
  return sec('Next meet', `${m ? row(esc(m.name), `${inWks === 1 ? 'Next week' : `In ${inWks} weeks`}, week ${W.nextMeet?.week} of ${last}${at && !m.name.includes(at) ? `<br>${esc(at)}` : ''}`) : `<div class="r">${nextMeetLine(c)}</div>`}
    ${rv ? row(esc(fullName(rv.ath)), `Your rival. ${leadText(c, c.h2h[rv.ath.id])}`) : ''}`);
}
/** @param {Career} c @param {Week} W */
function legsHtml(c, W) {
  const a = c.ath, hs = healthMeter(c), risk = K.weekRisk(c), bar = (/** @type {string} */ k, /** @type {string} */ v, t = '') => `<div class="fb${t}"><span>${k}</span><i><u style="width:${v}"></u></i><em>${v}</em></div>`;
  const well = hs.txt === 'Healthy' ? 'Healthy, nothing sore' : hs.txt === 'Tight' ? 'A little tight, nothing sore' : hs.txt;
  return sec('Your legs', `${bar('Fit', pct(a.fitness, 1.1))}${bar('Tired', pct(a.fatigue, 1.4), ' t')}
    <div class="r"><span${hs.warn ? ' class="warn"' : ''}>${esc(well)}</span></div>${risk && (risk.p >= 0.02 || (risk.ahead ?? 0) >= 0.5) ? `<p class="warn">${esc(riskLine(risk))}</p>` : ''}${W.raceWeek ? `<p id="form-line">${formLine(c, W.e)}</p>` : ''}`, TUT.link('career', 'How it works'));
}
/** @param {Career} c */
function goalsHtml(c) {
  const S = G.goalsOf(c), can = !!S && G.canPick(c), g = G.myGoal(c), t = g ? G.goalText(c, g) : null, next = nextMinute(c), all = c.tier === 'hs' ? minutes(c) : [];
  const how = g ? G.goalNow(c).replace(t?.t ?? '', '').replace(/^[.,]\s*/, '').replace(/\.$/, '') : '';
  const mine = t ? row(esc(t.t), how ? esc(how[0].toUpperCase() + how.slice(1)) : esc(t.sub)) : '';
  const rows = mine + (all.length && next ? minutesRows(c) : '');
  if (!rows && !can) return '';
  return sec('Goals', rows || '<div class="r"><span class="muted">None this season.</span></div>', can ? act('data-act="goal"', S?.pick && S.pick !== 'none' ? 'Change it' : 'Set a goal') : '');
}
/** @param {Career} c */
function diaryHtml(c) {
  const L = c.log.slice(0, 9), li = (/** @type {typeof L[number]} */ l) => `<div class="r"><span>${esc(l.text)}</span><span class="e muted">S${l.s}${l.w ? ` W${l.w}` : ''}</span></div>`;
  if (!L.length) return '';
  return sec('Diary', `${L.slice(0, 3).map(li).join('')}${L.length > 3 ? `<details class="fold"><summary class="btn small">Older</summary>${L.slice(3).map(li).join('')}</details>` : ''}`);
}
/** The page beside the week. @param {Career} c @param {Week} W */
export const besideWeek = (c, W) => part('legs', nextHtml(c, W) + legsHtml(c, W), 'legs') + part('goals', lastPanel(c) + goalsHtml(c) + proPanel(c) + todoPanel(c) + diaryHtml(c));

/** The ratings then and now. @param {Career} c @param {import('../sim/types.js').Ratings} was */
export function ratingsFar(c, was) {
  const all = ATTRS.map((x) => ({ t: x.label, a: Math.round(was[x.k]), b: Math.round(c.ath.a[x.k]) })).sort((x, y) => (y.b - y.a) - (x.b - x.a));
  const moved = all.filter((x) => x.a !== x.b), same = all.filter((x) => x.a === x.b);
  return `<div class="g2">${moved.map((x) => `<div><span>${esc(x.t)}</span><b>${x.a} → ${x.b}</b></div>`).join('')}</div>${same.length ? `<p class="muted">${moved.length ? 'The same' : 'Nothing has moved yet'}: ${esc(same.map((x) => `${x.t} ${x.b}`).join(', '))}</p>` : ''}`;
}
/** A time then and now, in large. @param {number} from @param {number} to @param {string} what */
export function bigTimes(from, to, what) {
  const d = Math.floor(from) - Math.floor(to);
  return `<div class="bigt"><span>${fmtTime(from, 0)}</span><i>→</i><span>${fmtTime(to, 0)}</span><em${d > 0 ? '' : ' class="sl"'}>${d ? `${Math.abs(d)} s ${d > 0 ? 'faster' : 'slower'}` : 'The same'}<small>${what}</small></em></div>`;
}

/** @param {Career} c the small actions at the bottom of Seasons */
function endsHtml(c) {
  if (c.mp && c.tier !== 'pro') return '';
  return `<div class="btn-row">${act('data-act="retire"', c.tier === 'pro' ? 'Retire' : 'Abandon career')}${PR.canSay(c) ? act('data-act="say-last"', 'Make this your last season') : ''}${OWN_CAREERS && TF.canMove(c) ? act('data-act="group"', 'Change event group') : ''}</div>`;
}
/** @type {Record<string, (c: Career, W: Week, m: Made) => Pages>} */
const PAGES = {
  sched: (c, W, m) => (W.trk ? { left: part('sched', trackSchedPanel(c, W.e)), right: part('events', eventsPanel(c)), tabs: [['sched', 'Schedule'], ['events', 'Your events']] }
    : m.courses ? { left: part('sched', m.sched), right: part('courses', m.courses), tabs: [['sched', 'Schedule'], ['courses', 'Course records']] } : { left: m.sched }),
  training: (c) => ({ left: part('done', TR.workoutPanel(c)), right: part('did', formChart(c) + TR.progressPanel(c)), tabs: [['done', 'Workouts'], ['did', 'What they did']] }),
  body: (c) => ({ left: part('now', bodyPanel(c)), right: part('was', bodySeasonPanel(c, bodyHist(c, { s: c.season, part: c.part }), 'This season')), tabs: [['now', 'Now'], ['was', 'This season']] }),
  program: (c, W) => {
    const p = W.prog, div = DIVS[/** @type {import('./screenTypes.js').DivKey} */ (K.divFor(c.tier, c.sex))].label;
    return p ? { left: part('team', programPanel(c, p)), right: part('poll', panel(esc(conferenceOf(p).name), `<p>${esc(div)}</p>${W.trk ? '' : pollList(K.collegePoll(c).filter((x) => { const q = programById(x.id); return q && conferenceOf(q).name === conferenceOf(p).name; }))}`) + (W.trk ? '' : pollPanel(c))), tabs: [['team', 'Your team'], ['poll', 'Conference']] } : { left: '' };
  },
  ratings: (c, _W, m) => {
    const f = seasonFar(c);
    return { left: part('now', m.ratings), right: f ? part('far', sec('This season', bigTimes(f.from, f.to, 'on a flat 5K') + ratingsFar(c, f.a))) : undefined, tabs: f ? [['now', 'Ratings'], ['far', 'This season']] : undefined };
  },
  book: (c, _W, m) => ({ left: part('best', bestsPanel(c) + (m.late || trackRecordsPanel(c))), right: part('won', (m.trophies || panel('Trophies', '<p class="muted">None yet.</p>')) + honorsPanel(c) + m.courses), tabs: [['best', 'Best races'], ['won', 'Won']] }),
  seasons: (c) => ({ left: (careerSeasons(c, (_k, label, peek, body) => panel(label, `<p class="muted">${peek}</p>${body}`)) || panel('Seasons', '<p class="muted">Your first is under way.</p>')) + endsHtml(c) }),
};
/** A section's pages. @param {string} k @param {Career} c @param {Week} W @param {Made} m @returns {Pages} */
export function sectionOf(k, c, W, m) {
  if (k === 'more') return { left: moreHtml(placesOf(c, W), mainOf(c)) + `<button type="button" class="r go-r" data-nav="home"><span><b>Menu</b><small>Your career is saved</small></span></button>` };
  return (PAGES[k] ?? PAGES.sched)(c, W, m);
}
/** "1st", "23rd" for a place that may be missing @param {number | null | undefined} n */
export const nth = (n) => (n ? ordinal(n) : '–');
