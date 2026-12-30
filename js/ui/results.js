// Results sheet: the finish, the podium, team scores, splits and a written race report.

import { seasonDay } from '../render/seasons.js';
import { aheadSoon } from './aheadMeet.js';
import { outHero, outLine } from './cutHud.js';
import { nth } from '../sim/guillotine.js';
import { cutReport, keepCuts, yours } from '../game/cutBook.js';
import { $, $$, esc, closeGap, fmtGap, fmtTime, ordinal, fmtPace, gapS } from '../util.js';
import { eventName, xcDist, raceDiv } from '../data/courses.js';
import { hourOf, hourText } from '../data/hours.js';
import { fullName, shortName } from '../sim/athlete.js';
import { numberIn } from '../net/here.js';
import { noTag } from './playerNo.js';
import { recordRace, shownCareer } from '../game/records.js';
import { noteRace } from '../game/profiles.js';
import { drawable } from '../render/viewPack.js';
import { photoGroup, drawPhotoFinish } from '../render/photofinish.js';
import { showRelayResults } from './relayResults.js';
import { rateRace, courseLine, courseParts, dayParts, flatText, secText } from '../sim/rating.js';
import { bestNote } from '../game/bests.js';
import { evMeters } from '../data/events.js';
import { watchLines } from '../game/rivals.js';
import { teamScores, $canvas, $opt } from './screenTypes.js';
import { bandPage, footBar, tableHtml } from './pageKit.js';
import { goHtml, heroHtml, newsHtml, newsRow, pickNews, raceLook, resBar, sceneRoom, secHead } from './resultBox.js';
import { foldRow, wireFolds } from './digest.js';
import { breakdown, debrief } from '../sim/moments.js';
import { shoutLines } from '../sim/coachSpot.js';
import { planLines } from '../sim/teamPlan.js';
import { reportHtml } from './raceReport.js';
import { onStretch } from '../sim/commentary.js';
import { openShare, toShare } from './share.js';
import { chuteHtml, chuteClicks } from './chute.js';
import { pressHtml, pressClicks } from './interview.js';
import { ceremonyOf, isYours } from '../game/ceremony.js';
import { decidedOnce, decidedText } from '../game/replay.js';
import { teamStandings, TRACK_POINTS } from '../game/multi.js';
import { easyLine } from '../sim/easyRace.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Line} Line */
/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {import('./screenTypes.js').TeamScore} TeamScore */
/** @typedef {import('./screenTypes.js').Ratings} Ratings */
/**
 * @typedef {{ title: string, line: string, more?: string, label?: string, go: () => void,
 *   ask?: string, pick?: (b: HTMLElement) => void } | null} NextUp the next race, for the bar at the foot (game/carryOn.js offer); ask: a question to answer first, its card over the bar
 * @typedef {{ next?: () => NextUp, mode?: string, myTeam?: string | null, focusId?: string | null, onContinue?: (race: Race) => void,
 *   continueLabel?: string, notes?: Line[], again?: Again, ran?: import('./markOffer.js').Ran | null, note?: import('../game/runLog.js').RaceNote | null, tape?: import('../game/replay.js').Tape | null, chute?: import('./chute.js').Word | null, press?: import('./interview.js').Talk | null }} ResultsOpts press: a reporter who wants a word; notes: the race screen's own lines (your ghost); tape: the end of it, to replay; chute: a word with a rival
 * @typedef {{ same: () => void, fresh?: () => void, share?: () => import('./share.js').ToShare | null, note?: () => string, ghost: boolean }} Again the same race again (ghost: your
 * last run in it), or a new one like it; the race of the day shares your counted try (share) and says what counted (note) instead
 */

/** The race opens with part of a lap (a 5000 with 200 m), which is no lap split. @param {Race} race */
const partLap = (race) => race.splitAt[0] < race.course.lap * 0.9;
/** @param {Race} race */
const unit = (race) => (race.course.track
  ? { lap: true, first: partLap(race) ? `${Math.round(race.splitAt[0])} m` : 'the first lap', title: 'Lap splits', none: 'No full laps.', drop: partLap(race) ? 1 : 0, one: `${Math.round(race.splitAt[partLap(race) ? 1 : 0] ?? race.course.lap)} m` }
  : { lap: false, first: '1K', title: 'Kilometer splits', none: 'No full kilometers.', drop: 0, one: '1 km' });
/** @typedef {ReturnType<typeof unit>} Unit */

/** @param {Race} race @returns {string} */
export function distLabel(race) {
  if (race.relay) return race.relay.name;
  return race.course.track ? eventName(race.ev ?? race.D) : xcDist(race.D);
}
/** @param {Race} race */
export const weatherText = (race) => [hourText(race), dayText(race)].filter(Boolean).join(', ');
const dayText = (/** @type {Race} */ race) => (race.weather ? race.weather.summary().replace(/ · /g, ', ') : `${race.course.temp}°C, ${race.course.weather}`);
/** @param {Runner} r */
const legs = (r) => r.splits.map((/** @type {number} */ t, /** @type {number} */ i) => t - (i ? r.splits[i - 1] : 0));
/** @param {number} n */
const sup = (n) => ordinal(n).replace(/\d+/, '');
/** @param {number} margin @param {boolean} hasSecond */
function winHow(margin, hasSecond) {
  if (!hasSecond) return 'running alone';
  if (margin < 1) return 'in a sprint';
  return margin < 15 ? `by ${gapS(margin)}` : `by ${gapS(Math.round(margin), 0)}`;
}
/** @param {Race} race @param {Runner} W @param {Runner | undefined} second */
function winLine(race, W, second) {
  const how = winHow(second ? (second.time ?? 0) - (W.time ?? 0) : 0, !!second);
  const leads = race.events.filter((/** @type {{ type: string }} */ e) => e.type === 'lead');
  const lastLead = [...leads].reverse().find((e) => e.who === W.ath.id);
  const wn = W.ath.sex === 'F' ? 'She' : 'He', kp = W.kmPlace, lastKp = kp[kp.length - 1];
  let s = `${fullName(W.ath)}${W.team ? ` (${W.team.name})` : ''} won in ${fmtTime(W.time)} ${how}.`;
  // (a lap in, "at the start" is the place and not the gun: it read as "took the lead for good at the start at 1:21")
  const on = lastLead?.where ? onStretch(lastLead.where) : '';
  if (lastLead) s += ` ${wn} took the lead for good${on && !(on === 'at the start' && lastLead.t > 20) ? ` ${on}` : ''} at ${fmtTime(lastLead.t, 0)}.`;
  else if (!leads.some((e) => e.who !== W.ath.id) && kp.every((/** @type {number} */ p) => p === 1)) s += ` ${wn} led all the way.`;
  else if (kp.length && lastKp > 1) s += ` ${wn} was ${ordinal(lastKp)} at the ${race.course.track ? 'last lap' : 'last marker'}.`;
  return s;
}

/** @param {Race} race @param {Runner} P */
export function yourLine(race, P) {
  const U = unit(race), trk = race.course.track, kp = P.kmPlace;
  if (P.out) return outLine(race, P);
  let s = `You ran ${fmtTime(P.time)} for ${ordinal(P.place)}`;
  if (P.falls) {
    const f = P.fallAt?.[0] ?? 0, loc = trk ? `${f} m` : `${(f / 1000).toFixed(1)} km`;
    s = `You fell ${P.falls > 1 ? `${P.falls} times` : `at ${f < 300 ? 'the start' : loc}`}. ` + s;
  }
  if (kp.length) {
    const last = kp[kp.length - 1], best = Math.min(...kp);
    s += kp[0] === P.place ? `, the same as at ${U.first}` : `, from ${ordinal(kp[0])} at ${U.first}`;
    if (P.place !== last) s += `. You ${P.place < last ? `passed ${last - P.place}` : `lost ${P.place - last}`} late`;
    if (best < P.place - 3 && best < kp[0]) s += `, and were ${ordinal(best)} at one point`;
  }
  const sp = legs(P).slice(U.drop);
  if (sp.length >= 2) {
    // (the quickest and the slowest: the first and the last hid slow laps between them. A negative split is a quicker half,
    // not only a quicker last lap)
    const f = Math.min(...sp), l = Math.max(...sp), h = sp.length >> 1, half = (/** @type {number[]} */ x) => x.reduce((a, b) => a + b, 0);
    s += (trk ? `. Laps ${f.toFixed(1)} to ${l.toFixed(1)}` : `. Kilometers ${fmtTime(f, 0)} to ${fmtTime(l, 0)}`) + (half(sp.slice(-h)) < half(sp.slice(0, h)) ? ', negative split' : '');
  }
  return s + '.';
}

/** several people at one screen: none of them is "you" @param {Race} race */
const shared = (race) => race.humans.length > 1 && !race.online;
/** a line about you, by name when the screen is shared @param {Race} race @param {Runner} P @param {string} t */
const named = (race, P, t) => (shared(race) ? t.replace(/^You\b/, shortName(P.ath)).replace(/([.] )You\b/g, '$1They').replace(/\byou\b/, shortName(P.ath)) : t);

/** @param {Race} race @param {string | null} myTeam @returns {string[]} */
function teamLines(race, myTeam) {
  const note = /** @type {{ teamNote?: string | null }} */ (race).teamNote, lines = scoreLines(race, myTeam);
  return note && teamScores(race).length ? [note, ...lines] : lines;
}
/** @param {Race} race @param {string | null} myTeam @returns {string[]} */
function scoreLines(race, myTeam) {
  const teams = teamScores(race), scorers = race.scoring.scorers;
  if (!teams.length && race.multi && !race.course.track && race.runners.length > 1) return [`No team scores: a team needs ${scorers} finishers.`];
  if (teams.length < 2) return [];
  const [a, b] = teams;
  const tie = b.score !== a.score ? '' : a.tieb < 9999 ? ` on the ${ordinal(scorers + 1)}-runner tiebreak` :
    ` on the tiebreak, its ${ordinal(scorers)} runner ahead`;
  const spread = a.spread != null ? `, with a ${fmtTime(a.spread, 0)} spread` : '';
  const out = [`${race.teams[a.teamId].name} won the team title, ${a.score} to ${race.teams[b.teamId].name}'s ${b.score}${tie}${spread}.`];
  const m = myTeam && a.teamId !== myTeam ? teams.find((x) => x.teamId === myTeam) : null;
  if (myTeam && m) out.push(`${race.teams[myTeam].name} ${ordinal(m.place)}, ${m.score} points.`);
  return out;
}

/** @param {Race} race @param {string | null} [myTeam] @returns {string[]} */
export function raceReport(race, myTeam = null) {
  const res = race.results();
  if (!res.length) return [];
  const W = res[0].r, out = [winLine(race, W, res[1]?.r)];
  const faders = race.events.filter((/** @type {{ type: string }} */ e) => e.type === 'bonk').slice(0, 2)
    .flatMap((e) => race.runners.find((r) => r.ath.id === e.who) ?? []);
  if (faders.length) out.push(`${faders.map((r) => `${shortName(r.ath)} (${ordinal(r.place)})`).join(' and ')} went out too fast.`);
  const slow = easyLine(race), P = yours(race);
  if (slow) out.push(slow);
  if (P) {
    out.push(named(race, P, yourLine(race, P)));
    const theirs = P !== W && W.jumps ? `, ${shortName(W.ath)} ${W.jumps.lost.toFixed(1)}` : '';
    if (race.steeple && P.jumps) out.push(named(race, P, `The jumps cost you ${P.jumps.lost.toFixed(1)} s${theirs}.`));
    for (const h of race.humans) if (h !== P && (h.time != null || h.out)) out.push(h.out ? `${shortName(h.ath)} went out at the ${nth(h.out.cut.k)} cut, ${ordinal(h.place)}.` : `${shortName(h.ath)} ran ${fmtTime(h.time)} for ${ordinal(h.place)}.`);
  }
  return race.cuts ? [...out, ...cutReport(race)] : [...out, ...teamLines(race, myTeam)];
}

/** @param {Race} race @param {Ratings} rr */
function rateNote(race, rr) {
  const parts = courseParts(rr.course), day = dayParts(rr.cond, rr.day), C = race.course;
  let course = `Course: ${esc(courseLine(rr.course))} against a flat track${parts.length ? ` (${esc(parts.join(', '))})` : ''}.`;
  if (C.track && C.indoor) {
    const up = (C.alt ?? 0) > 300 ? `, ${Math.round((C.alt ?? 0) / 10) * 10} m up` : '';
    course = `Course: a ${C.oval?.bank ? 'banked' : 'flat'} ${C.lap} m track indoors${up}, ${esc(courseLine(rr.course))} against a 400 m track outdoors.`;
  } else if (C.track) course = 'Course: a 400 m track.';
  return `${course} ${day.length ? `Today: ${esc(day.join(', '))}.` : 'Today: still and cool.'}`;
}

/** @param {Runner} r */
function finishHow(r) { if (r.dive) return 'dived'; return r.dipAt != null ? 'dipped' : 'stayed upright'; }
/** @param {Runner[]} g */
function photoCaption([a, b]) {
  const d = (b.time ?? 0) - (a.time ?? 0), by = d < 0.005 ? 'by a thousandth' : `by ${d.toFixed(2)} s`;
  const how = finishHow(a) === finishHow(b) ? `Both ${finishHow(a)}` : `${shortName(a.ath)} ${finishHow(a)}, ${shortName(b.ath)} ${finishHow(b)}`;
  return `${shortName(a.ath)} takes ${ordinal(a.place)} ${by} from ${shortName(b.ath)}. ${how}.`;
}

export { goHtml };

/** @param {Race} race @param {'mi' | 'km'} pu */
function paceFn(race, pu) {
  const lap = race.lapReal ?? race.course.lap, D = evMeters(race.ev ?? race.D);
  return (/** @type {number} */ t) => (race.course.track ? `${((lap * t) / D).toFixed(1)}/lap` : fmtPace(race.D / t, pu));
}
/** @param {Race} race @param {ResultsOpts} o */
export function sheetOf(race, o) {
  const res = race.results(), W = res[0].r, myTeam = o.myTeam ?? null;
  const P = yours(race) ?? (o.focusId ? race.runners.find((r) => r.ath.id === o.focusId && r.time != null) ?? null : null);
  const pu = race.course.country === 'USA' ? 'mi' : 'km';
  let rr = null;
  if (!race.cuts) try { rr = (race._ratings ??= rateRace(race)); } catch (e) { console.warn('ratings', e); }
  const rtOf = (/** @type {Runner} */ r) => rr?.by.get(r.ath.id) ?? null;
  const focus = P ?? (myTeam ? res.find((x) => x.r.teamId === myTeam)?.r : null) ?? W;
  return { race, res, W, P, myTeam, pu, paceOf: paceFn(race, pu), rr, rtOf, myRt: P ? rtOf(P) : null, focus, label: o.continueLabel ?? 'Continue', again: o.again, best: /** @type {{ t?: number, pr: boolean }} your PR, and whether this is it (recLines) */ ({ pr: false }), late: /** @type {(() => string)[]} its full results' rows, put in after (lateRows) */ ([]) };
}
/** @typedef {ReturnType<typeof sheetOf>} Sheet */

/** @param {Sheet} S */
function playerHero({ race, res, P, W, paceOf, myRt, again, best }) {
  const p = /** @type {Runner} */ (P), pt = p.time ?? 0, trk = race.course.track, more = again?.note ? `<p class="res-own">${esc(again.note())}</p>` : '';
  if (p.out) return outTop(race, p, more);
  const by = (/** @type {number} */ d) => { const g = closeGap(d); return g.includes(':') ? g : `${g} s`; };
  const ahead = res[1] ? `Won by ${by((res[1].r.time ?? 0) - pt)}` : 'On your own';
  const gap = p.place === 1 ? ahead : `${by(pt - (W.time ?? 0))} behind ${shortName(W.ath)}`;
  // (the winner's gap is the line over them: the next place's only when it is somebody else's)
  const next = p.place > 2 ? res[p.place - 2]?.r : null, pr = /** @type {[string, string] | null} */ (best.t == null ? null : ['PR', fmtTime(best.t)]), avg = paceOf(pt);
  const flat = myRt && `Flat ${myRt.ev === 5000 ? '5K' : eventName(myRt.ev)}`;
  return heroHtml(p.place, sup(p.place), fmtTime(p.time), esc(gap), { pr: best.pr, more, figs: trk
    ? [['Lap average', avg.split('/')[0]], next ? ['Winner', fmtTime(W.time)] : pr, myRt && ['Rating', myRt.pts], next && [`To ${ordinal(p.place - 1)}`, by(pt - (next.time ?? 0))]]
    : [['Pace', avg], pr, myRt && ['Rating', myRt.pts], myRt && [String(flat), fmtTime(myRt.flat, myRt.ev < 3000 ? 1 : 0)]] });
}
/** out at a cut (a guillotine race) @param {Race} race @param {Runner} p @param {string} more */
function outTop(race, p, more) {
  const h = outHero(race, p);
  return heroHtml(p.place, sup(p.place), h.big, esc(h.note.trim()), { figs: h.figs, more });
}
/** What running it again is, for the bar. @param {Again} [again] */
const againNote = (again) => (again && !again.note ? `Same field and weather if you run it again${again.ghost ? ', with your last run alongside' : ''}.` : '');
/**
 * Two or more people in one race: each of them, best placed first. The place and time over them are the best one's on a shared
 * screen, and online your own.
 * @param {Sheet} S @param {Runner[]} H
 */
function playersHero({ race, P, paceOf }, H) {
  const by = [...H].sort((a, b) => (a.place || 1e9) - (b.place || 1e9)), b = race.online && P ? P : by[0];
  /** @type {import('./resultBox.js').Fig[]} */
  const figs = by.map((r) => [shortName(r.ath), howIn(r)]);
  if (b.time != null) figs.push(['Average', paceOf(b.time)]);
  return heroHtml(b.place || '—', b.place ? sup(b.place) : '', b.out ? `<span class="out-at">Out at cut ${b.out.cut.k}</span>` : timeOr(b), '', { figs });
}
/** @param {Runner} r */
const timeOr = (r) => (r.time != null ? fmtTime(r.time) : 'DNF');
/** @param {Runner} r */
function howIn(r) {
  if (r.out) return `${ordinal(r.place)}, out at cut ${r.out.cut.k}`;
  return r.time != null ? `${ordinal(r.place)}, ${fmtTime(r.time)}` : 'Did not finish';
}
/** No score: too few started to be a team (individuals who got through), or too few finished. @param {Sheet} S */
const noTeam = (S) => (S.race.runners.filter((r) => r.teamId === S.myTeam).length < S.race.scoring.scorers ? 'No full team here' : 'Incomplete team');
/** @param {Sheet} S */
export function hero(S) {
  const H = S.race.humans;
  if (S.P && H.length > 1) return playersHero(S, H);
  if (S.P) return playerHero(S);
  const teams = teamScores(S.race);
  if (S.myTeam && teams.length) {
    const m = teams.find((x) => x.teamId === S.myTeam);
    const scorers = m ? m.runners.slice(0, S.race.scoring.scorers).map((/** @type {{ place: number }} */ x) => x.place).join(' ') : '';
    return heroHtml(m ? m.place : '—', m ? sup(m.place) : '', m ? m.score + ' points' : noTeam(S), esc(S.race.teams[S.myTeam].name), { figs: [['Scorers', scorers]] });
  }
  return heroHtml(1, 'st', fmtTime(S.W.time), esc(fullName(S.W.ath)), { figs: [['Team', S.W.team?.name ?? '']] });
}

const record = /** @type {(race: Race, o: { mode?: string, myTeam: string | null }) => { lines: Line[], pb?: boolean, best?: number }} */ (recordRace);
/** @param {Sheet} S @param {string | undefined} mode */
function recLines(S, mode) {
  const { race, myTeam, P, myRt } = S;
  /** @type {Line[]} */
  let recs = [];
  if (race.cuts) return keepCuts(race); // (its own list, and no other)
  try { const R = record(race, { mode, myTeam }); recs = R.lines; S.best = { t: R.best, pr: !!R.pb }; } catch (e) { console.warn('records', e); }
  if (P && shared(race)) recs = recs.map((x) => (/^(PR|Your|Best rating (yet|still)|Rating)\b/.test(x.t) ? { k: x.k, t: `${shortName(P.ath)}: ${x.t.replace(/^Your /, '').replace(/, your first\.$/, ', their first.')}` } : x));
  try { if (noteRace(race, { mode }).length) void import('./profile.js').then((m) => m.autoSync()); } catch (e) { console.warn('profiles', e); }
  if (myRt && P && !race.cfg.raceDay && P.isPlayer && P.ath.id === 'me') {
    const c = shownCareer(); // the career on screen: a shared or team career's, not the one-player save's
    if (c?.history && !(race.cseed != null && race.cseed !== c.seed)) {
      // the race is usually in the history already (recorded before the sheet shows): not a best to beat
      const self = [...c.history].reverse().find((h) => h.rating?.pts === myRt.pts && h.time != null && Math.abs(h.time - (P.time ?? 0)) < 0.01) ?? null;
      const b = bestNote(c, myRt.pts, c.season, self); recs.unshift({ k: b.k, t: b.t.replace(/^Season best (?=\d)/, 'Season best rating ') });
      recs.unshift(...(self?.firsts?.split('\n') ?? []).map((t) => ({ k: 'good', w: 4, t }))); // (you made the seven, a minute broken: game/varsity.js)
    }
  }
  try { recs.push(...watchLines(race).map((/** @type {{ won: boolean, t: string }} */ x) => ({ k: x.won ? 'good' : '', w: x.won ? 2.8 : 2.6, t: x.t }))); } catch (e) { console.warn('rivals', e); }
  return recs;
}

/** a list this long or shorter is shown whole */
const WHOLE = 10;
/**
 * Which rows of a long list show until the rest is asked for: the first three and those around the ones that matter,
 * as a class to add to each row (the first after a gap has a line over it). Null when the list is short.
 * @param {number} n @param {(i: number) => boolean} mine @param {number} around @returns {((i: number) => string) | null}
 */
function keepRows(n, mine, around) {
  if (n <= WHOLE) return null;
  const K = new Set([0, 1, 2]);
  for (let i = 0; i < n; i++) if (mine(i)) for (let j = Math.max(0, i - around); j <= Math.min(n - 1, i + around); j++) K.add(j);
  const gap = [...K].sort((a, b) => a - b).find((i) => i && !K.has(i - 1));
  return (i) => { if (!K.has(i)) return ' rest'; return i === gap ? ' gap' : ''; };
}
/** @param {unknown} keep @param {string} label */
const allBtn = (keep, label) => (keep ? `<button class="btn small all-rows" aria-expanded="false">${label}</button>` : '');

/** @param {Sheet} S */
function teamTable({ race, myTeam, P }) {
  const teams = teamScores(race), mine = myTeam ?? P?.teamId, n = race.scoring.scorers;
  if (teams.length < 2 || race.course.track) return '';
  const at = teams.findIndex((t) => t.teamId === mine), keep = keepRows(teams.length, (i) => i === at, 1);
  const rows = teams.map((t, i) => {
    const T = race.teams[t.teamId];
    return `<tr class="${t.teamId === mine ? 'me' : ''}${keep?.(i) ?? ''}"><td class="pl">${t.place}</td><td><span class="swatch" style="background:${T.colors[0]}"></span>${esc(T.name)}</td><td class="r"><b>${t.score}</b></td><td class="num sc">${t.runners.slice(0, n).map((/** @type {{ place: number }} */ x) => x.place).join(' ')}</td><td class="num muted opt">${t.runners.slice(n).map((/** @type {{ place: number }} */ x) => `(${x.place})`).join(' ')}</td><td class="r opt">${t.spread != null ? fmtTime(t.spread, 0) : '—'}</td></tr>`;
  }).join('');
  return secHead('Team scores', tableHtml(['Pl', 'Team', ['Pts', 'class="r"'], 'Scorers', ['Displacers', 'class="opt"'], [`1–${n} spread`, 'class="r opt"']], rows, `res${keep ? ' short' : ''}`) + allBtn(keep, `All ${teams.length} teams`));
}

/**
 * The teams people raced for (online or on one screen): on the country their place among the
 * teams and points, on the track points for the first eight; then each team's people.
 * @param {Sheet} S
 */
function peopleTeams({ race, P }) {
  if (!race.multi || race.cuts) return '';
  const rows = teamStandings(race), trk = race.course.track;
  if (!rows.length) return '';
  const who = (/** @type {Runner & { pname?: string }} */ r) => `${esc(r.pname ?? shortName(r.ath))} <span class="muted">${r.time != null ? ordinal(r.place) : 'DNF'}</span>`;
  const body = rows.map((t) => `<tr class="${t.teamId === P?.teamId ? 'me' : ''}"><td class="pl">${trk || t.scored ? t.place : '—'}</td><td><span class="swatch" style="background:${t.team.colors[0]}"></span>${esc(t.team.name)}</td><td class="r"><b>${trk || t.scored ? t.score : '—'}</b></td><td class="mp-tpeople">${t.people.map((r) => who(/** @type {Runner} */ (r))).join(', ')}</td></tr>`).join('');
  const how = trk ? `Points for the first eight places: ${TRACK_POINTS.join(', ')}.` : 'Place among all the teams in the race, and points (lowest wins).';
  return secHead(trk ? 'Team points' : 'Your teams', tableHtml(['Pl', 'Team', ['Pts', 'class="r"'], 'People'], body, 'res') + `<p class="muted mp-small">${how}</p>`);
}

/** @param {Sheet} S @param {Runner} r */
function rowCls({ P, myTeam }, r) {
  if (r.isPlayer || r === P) return 'me';
  return myTeam && !P && r.teamId === myTeam ? 'mine' : ''; // (a coach's own; in a race of yours only you are marked)
}
/** @param {Sheet} S @param {Set<string>} rivals @param {{ place: number, r: Runner }} x @param {string} [more] a class for the row */
function resultRow(S, rivals, { place, r }, more = '') {
  const rt = S.rtOf(r);
  const rating = S.rr ? `<td class="r" title="${rt ? esc(`Worth ${flatText(rt)} on a flat track`) : ''}">${rt ? rt.pts : '—'}</td>` : '';
  const gap = place === 1 || r.out ? '' : '+' + fmtGap((r.time ?? 0) - (S.W.time ?? 0));
  const riv = rivals.has(r.ath.id) ? ' <span class="tag red">Rival</span>' : '';
  return `<tr class="${rowCls(S, r)}${more}"><td class="pl">${place}</td><td>${esc(fullName(r.ath))}${noTag(numberIn(r.pid))}${riv}</td><td><span class="swatch" style="background:${r.team?.colors[0] ?? '#888'}"></span>${esc(r.team?.name ?? '')}</td><td class="r">${r.out ? `Cut ${r.out.cut.k}` : fmtTime(r.time)}</td><td class="r muted opt">${gap}</td>${rating}<td class="r muted opt">${r.out ? '' : S.paceOf(r.time ?? 0).split('/')[0]}</td></tr>`;
}
/** @param {Sheet} S */
function fullTable(S) {
  const rivals = new Set((S.race.watch ?? []).filter((x) => x.near !== false).map((x) => x.id));
  /** @type {(string | [string, string])[]} */
  const cols = ['Pl', 'Athlete', 'Team', ['Time', 'class="r"'], ['Gap', 'class="r opt"'],
    ...(S.rr ? [/** @type {[string, string]} */ (['Rating', 'class="r" title="The time with course and weather taken out, in World Athletics points"'])] : []),
    [S.race.course.track ? 'Lap avg' : `Pace/${S.pu}`, 'class="r opt"']];
  // (laid out once it's scrolled to, and its rows put in over the frames after: two hundred of them were most of the frame the results opened in)
  // (a coach's own runners are all kept, a runner's only those near them)
  const me = S.res.map(({ r }) => r.isPlayer || r === S.P || rivals.has(r.ath.id)), solo = me.some(Boolean);
  const keep = keepRows(S.res.length, (i) => me[i] || (!solo && !!S.myTeam && S.res[i].r.teamId === S.myTeam), solo ? 2 : 0);
  S.late = S.res.map((x, i) => () => resultRow(S, rivals, x, keep?.(i)));
  return `<div class="full-res" style="--rows:${keep ? S.res.filter((_, i) => keep(i) !== ' rest').length + 1 : S.res.length}">${secHead('Results', tableHtml(cols, '', `res${keep ? ' short' : ''}`) + allBtn(keep, `All ${S.res.length} runners`))}</div>`;
}
/** rows of the full results put in a frame */
const ROWS_A_FRAME = 24;
/** the full results' rows, some a frame, from the frame after the page is shown @param {Sheet} S @param {Element | null} box */
export function lateRows({ late = [] }, box) {
  if (!box) return;
  let i = 0;
  const more = () => {
    if (!box.isConnected) return; // (another page by now)
    box.insertAdjacentHTML('beforeend', late.slice(i, (i += ROWS_A_FRAME)).map((f) => f()).join(''));
    if (i < late.length) requestAnimationFrame(more);
  };
  requestAnimationFrame(more);
}

/** @param {Sheet} S */
const splitsHtml = ({ race, P, W, focus }) => `<p class="muted" style="margin:0 0 6px;font-size:14px"><span class="swatch" style="background:var(--flag)"></span>${esc(P?.isPlayer && !shared(race) ? 'You' : shortName(focus.ath))} <span class="swatch" style="background:var(--ink);margin-left:10px"></span>${esc(shortName(W.ath))} (winner)</p>
  <div class="splits-fig" id="splits"></div>`;
/** Your race by what decided it: a name and a few words for each. @param {Sheet} S @returns {[string, string][]} */
function insights({ race, P }) {
  if (race.relay || !P?.isPlayer || (race.humans.length > 1 && !race.online)) return []; // (in a relay one Runner runs every leg: its tally would mix four runners' races)
  const noKeys = globalThis.matchMedia?.('(pointer: coarse)').matches, by = /** @type {Map<string, string[]>} */ (new Map()); // (a phone has a button for it)
  for (const x of breakdown(race, P)) { const t = (x.s ?? x.t).replace(/\.$/, ''), h = x.h ?? 'Race'; if (t) by.set(h, [...(by.get(h) ?? []), noKeys ? t.replace(' (F)', '') : t]); }
  return [...by].map(([h, t]) => [h, t.join('. ')]);
}
/** what a row says is in it: "Drafting, kick" @param {[string, string][]} xs */
const namesOf = (xs) => { const n = xs.slice(0, 3).map(([h], i) => (i ? h.toLowerCase() : h)); return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n.join(''); };
/** What's behind a row each: the splits, the race told, what decided yours, and what the course did. @param {Sheet} S @param {string[]} more what the news had no room for @param {string[]} first the course's records with nothing to beat */
function moreRows(S, more, first) {
  const { race, rr } = S, rep = [...raceReport(race, S.myTeam), ...more], ins = insights(S), trk = race.course.track;
  const paras = (/** @type {string[]} */ xs) => xs.map((p) => `<p>${esc(p)}</p>`).join('');
  return `<div class="frows">${foldRow('res-splits', 'Splits', 'Against the winner', splitsHtml(S))}
    ${rep.length ? foldRow('res-report', 'Race report', 'Who won and how', `<div class="report">${paras(rep)}</div>`) : ''}
    ${ins.length ? foldRow('res-in', 'Insights', esc(namesOf(ins)), `<dl class="ins">${ins.map(([h, t]) => `<div><dt>${esc(h)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl>`) : ''}
    ${rr ? foldRow('res-course', 'Course', esc(trk ? trackIs(race) : `${secText(rr.course.sec5k)} per 5K`), `<div class="report"><p>${rateNote(race, rr)}</p>${paras(first)}</div>`) : ''}</div>`;
}
/** @param {Race} race */
const trackIs = (race) => `${race.course.lap} m track${/track wet/.test(race.weather?.summary?.() ?? '') ? ', wet' : ''}`;
/** Where you were at the first split and at the line. @param {Race} race @param {Runner | null} P @returns {Line[]} */
function placesTold(race, P) {
  const a = P?.kmPlace?.[0], s = race.splitAt?.[0];
  if (!P || P.out || race.humans.length > 1 && !race.online || a == null || !s || s >= race.D - 1 || !P.isPlayer) return [];
  const at = race.course.track ? `${Math.round(s)} m` : '1 km';
  return [{ w: 2.2, t: a === P.place ? `${ordinal(a)} at ${at} and at the line.` : `${ordinal(a)} at ${at}, ${ordinal(P.place)} at the line.` }];
}

/**
 * Where the race went for a coach's runners, a line each. Empty when the race kept no tally.
 * @param {Sheet} S
 */
export function whereHtml({ race, P, myTeam }) {
  if (race.relay) return '';
  if (P?.isPlayer && (race.humans.length === 1 || race.online)) return ''; // (yours is behind a row: insights)
  const mine = myTeam ? race.results().filter((x) => x.r.teamId === myTeam && x.r.tally).map((x) => x.r) : [];
  const sh = [...(race.teamPlan?.plan.teamId === myTeam ? planLines(race) : []), ...(race.onCourse?.teamId === myTeam ? shoutLines(race) : [])]; // on the course (sim/coachSpot.js)
  const rep = mine.length ? reportHtml(race, myTeam) : '';
  const each = (/** @type {string} */ t) => (rep ? `<details class="known"><summary>Your runners, one by one</summary>${t}</details>` : secHead('Your runners', t));
  const all = (rep ? secHead('For next week', rep) : '') + (mine.length ? each(`<div class="report where">${mine.map((r) => `<p>${esc(debrief(race, r))}</p>`).join('')}</div>`) : '')
    + (sh.length ? secHead('On the course', `<div class="report where">${sh.map((x) => `<p class="${x.k}">${esc(x.t)}</p>`).join('')}</div>`) : '');
  return all && `<div class="res-paper">${all}</div>`;
}

/** Where and what it was, over the results @param {Race} race @param {number} n how many finished */
function bandText(race, n) {
  const { name, place = '' } = race.course, named = raceTitle(race).includes(name), low = (/** @type {string} */ t) => t.charAt(0).toLowerCase() + t.slice(1);
  const at = [named ? '' : name, place.startsWith(name) ? place.slice(name.length).replace(/^, /, '') : place].filter(Boolean).join(', '), h = hourText(race);
  return `<p class="lead">${[at, `${raceDiv(race.div)} ${distLabel(race)}, ${n} ${race.cuts ? 'starters' : 'runners'}`, h ? `${h}, ${low(dayText(race))}` : dayText(race)].filter(Boolean).map(esc).join('<br>')}</p>`;
}
/** @param {Race} race */
export const raceTitle = (race) => race.meetName || race.course.name;

/** @param {NonNullable<NextUp>} up @param {string} back */
const nextBar = (up, back) => footBar(esc(up.title), `<span class="wk-note ask">${esc(up.ask ? 'Answer it to go on.' : up.line)}${up.more ? ` <i class="wide">${esc(up.more)}</i>` : ''}</span>`,
  `${up.ask ? '<button class="btn go" id="res-ask">Answer a question</button>' : ''}${up.label ? `<button class="btn go" id="res-next">${esc(up.label)}</button>` : ''}<button class="btn" id="res-go">${esc(back)}</button>`).replace('foot-bar">', () => `foot-bar res-bar">${up.ask ? `<div class="foot-ask">${up.ask}</div>` : ''}`);
/** The bar's buttons, and the question's: once it's answered, the way on. @param {NonNullable<NextUp>} up @param {ResultsOpts} o @param {string} back @param {() => void} go */
function nextClicks(up, o, back, go) {
  $('#res-go').onclick = go;
  const b = $opt('#res-next'), ask = $opt('.foot-ask');
  if (b) b.onclick = up.go;
  // (on a small screen the card would lie over your time: it opens from the bar)
  const open = $opt('#res-ask');
  if (open) open.onclick = () => { $('.foot-bar').classList.add('asking'); };
  if (ask) ask.onclick = (e) => {
    const x = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('button'));
    if (!x) return;
    up.pick?.(x);
    const now = o.next?.();
    if (!now) { go(); return; }
    /** @type {HTMLElement} */ ($('.foot-bar')).outerHTML = nextBar(now, back);
    nextClicks(now, o, back, go);
    ($opt('#res-next') ?? $('#res-go')).focus({ preventScroll: true });
  };
}
/** who is called up, in a few words @param {import('../game/ceremony.js').Ceremony} C */
function awardsLine(C) {
  const n = C.teams.length, teams = n > 1 ? `the first ${n} teams` : 'the winning team';
  return `The first ${C.n}${n ? ` and ${teams}` : ''} are called up.`;
}
/** @param {App} app @param {Race} race @param {ResultsOpts} [o] */
export function showResults(app, race, o = {}) {
  if (race.relay) { showRelayResults(app, race, o); return; }
  const S = sheetOf(race, o), recs = [...recLines(S, o.mode), ...(o.notes ?? [])], photo = photoGroup(race), tape = o.tape, move = tape ? decidedOnce(tape) : null;
  // (a record nobody held yet is the course's own story; a rating with nothing to say is on the board already)
  const isFirst = (/** @type {Line} */ x) => x.k !== 'good' && /the first one in the book\.$/.test(x.t), told = recs.filter((x) => !isFirst(x) && !/^(Best rating still|Rating) \d+\.$/.test(x.t));
  const slow = S.P && race.easy?.told ? easyLine(race) : null, news = pickNews([...(slow ? [{ w: 3.5, t: slow }] : []), ...told.map((x) => (x.t === slow ? { ...x, s: '' } : x)), ...placesTold(race, S.P)]);
  const up = o.next?.(), awards = ceremonyOf(/** @type {any} */ (race)), yoursIs = { me: S.P?.ath.id ?? null, team: S.myTeam, coach: o.mode === 'coach' };
  const rows = [tape && move ? newsRow(decidedText(tape, move), 'res-replay', 'Watch it') : '', awards ? newsRow(awardsLine(awards), 'res-awards', 'Watch them') : '', o.press ? pressHtml(o.press) : ''].join('');
  const left = `${hero(S)}
    ${o.chute ? chuteHtml(o.chute) : ''}
    ${newsHtml(news.top, rows)}
    ${photo ? `<div class="photo-finish res-paper"><h3>Photo finish</h3><canvas id="photo"></canvas><p class="muted">${esc(photoCaption(photo))}</p></div>` : ''}
    ${o.ran ? '<div class="news" id="res-mark" hidden></div>' : ''}
    ${whereHtml(S)}
    ${moreRows(S, news.rest, recs.filter(isFirst).map((x) => x.t))}`;
  const body = `<div class="res-2"><div>${left}</div><div>${peopleTeams(S)}${teamTable(S)}${fullTable(S)}</div></div>`, look = raceLook(race);
  bandPage(app, { look, title: esc(raceTitle(race)), titleCls: raceTitle(race).length > 26 ? 'long' : '', head: bandText(race, S.res.length), body, bandStyle: sceneRoom(look.scene ?? ''), foot: up ? nextBar(up, S.label) : resBar(againNote(o.again), goHtml('res-go', S.label, o.again)) });
  lateRows(S, document.querySelector('#scr-page .full-res tbody'));
  continueButtons(app, race, o.onContinue, o.again);
  shareButton(o.again?.share ? o.again.share() : toShare(race, { myTeam: S.myTeam, focus: S.P, lines: recs.map((x) => x.t), title: raceTitle(race), tape, note: o.note }));
  wireFolds($('#scr-page'));
  for (const b of $$('#scr-page .all-rows')) b.onclick = () => { b.parentElement?.querySelector('table')?.classList.remove('short'); b.closest('.full-res')?.classList.add('all'); b.remove(); };
  if (up) nextClicks(up, o, S.label, () => (o.onContinue ? o.onContinue(race) : app.home()));
  if (o.chute) chuteClicks(o.chute);
  if (o.press) pressClicks(race, o.press);
  const { ran } = o;
  if (race.course.own && race.player?.time != null) void import('../net/courses.js').then((m) => m.raced(race, ran ?? null)).catch(() => {});
  if (ran) setTimeout(() => { void import('./markOffer.js').then((m) => { const el = $opt('#res-mark'); return el && m.offerMark(el, ran); }).catch(() => {}); }, 400); // (once the page is up)
  if (tape && move) $('#res-replay').onclick = () => { void import('./replay.js').then((m) => { $opt('#res-awards')?.classList.remove('go'); m.openReplay($('#scr-page'), tape, move, S.myTeam); }); };
  if (awards) {
    const b = $('#res-awards'), pg = $('#scr-page'), warn = (/** @type {unknown} */ e) => console.warn('awards', e), here = () => b.isConnected && !$opt('.replay', pg);
    b.onclick = () => { void import('./ceremony.js').then((m) => { if (here()) { m.openCeremony(pg, race, awards, yoursIs); b.classList.remove('go'); } }).catch(warn); };
    // (yours are called up: it is made ready by the worker that drew the race, if one did, and the button lights up. Else when it's asked for)
    if (isYours(awards, yoursIs)) setTimeout(() => { void import('./ceremony.js').then((m) => { if (here()) m.readyCeremony(race, awards, yoursIs, () => { b.classList.add('go'); }); }).catch(warn); }, 500);
  }
  drawSplits($('#splits'), S.focus, S.W, unit(race)); // (when its row is opened: it has no size before)
  if (photo) drawPhotoFinish($canvas('#photo'), race, photo);
}

/**
 * The page's parts laid out where nobody sees them, one each time this is called, while the race waits to end: the
 * first time a browser lays them out (their letters, their styles) took 15 ms of the frame the page opens in, the next 4.
 * Called with true, it is put away. @param {Race} race @param {ResultsOpts} o @returns {(off?: boolean) => boolean} whether there is more to lay out
 */
export function rehearseResults(race, o) {
  /** @type {HTMLElement | null} */ let box = null;
  /** @type {(() => string)[]} */ let q = [];
  const off = () => { q = []; box?.remove(); box = null; };
  return (over = false) => {
    if (over || race.relay) { off(); return false; }
    try {
      if (!box) {
        const S = sheetOf(race, { ...o, again: undefined });
        const table = () => fullTable(S).replace('full-res', '').replace('</tbody>', `${S.late.slice(0, 12).map((f) => f()).join('')}</tbody>`);
        q = [() => `<div class="band"><div class="band-in"><h2>${esc(raceTitle(race))}</h2>${bandText(race, S.res.length)}</div></div>`,
          () => hero(S), () => whereHtml(S), () => newsHtml(['Your PR.']), () => moreRows(S, [], []), () => peopleTeams(S) + teamTable(S), table];
        box = document.createElement('div'); box.className = `sheet lk-${raceLook(race).k}`; box.inert = true;
        box.style.cssText = 'position:absolute;inset:0;visibility:hidden;contain:strict;z-index:-1';
        document.body.append(box); return true;
      }
      const f = q.shift();
      if (!f) { off(); return false; }
      box.innerHTML = `<div class="page"><div class="page-in"><div class="res-2"><div>${f().replace(/ id="[^"]*"/g, '')}</div></div></div></div>`;
      void box.offsetWidth;
      return true;
    } catch (e) { off(); console.warn('results', e); return false; }
  };
}

/** Share, on the board, where there is something to @param {import('./share.js').ToShare | null} x */
export function shareButton(x) {
  const by = $opt('.res-hero .rh-top'); if (!x || !by) return;
  const b = document.createElement('button'); b.className = 'btn small'; b.id = 'res-share'; b.textContent = 'Share'; b.onclick = () => { void openShare(x); };
  by.append(b);
}
/** @param {App} app @param {Race} race @param {((race: Race) => void) | undefined} onContinue @param {Again} [again] */
export function continueButtons(app, race, onContinue, again) {
  const pg = $('#scr-page'); pg.onclick = pg.onchange = pg.oninput = null;
  const go = () => (onContinue ? onContinue(race) : app.home());
  $('#res-go').onclick = go;
  if (!again) return;
  aheadSoon(() => ({ course: race.course, distance: race.D, n: race.runners.length, hour: hourOf(race), wx: seasonDay(race.course, race.forecast), solo: race.humans.length === 1 && drawable(race) })); // (its course begun on for the next go)
  const { same, fresh } = again;
  for (const b of /** @type {NodeListOf<HTMLElement>} */ (pg.querySelectorAll('[data-again]'))) {
    b.onclick = () => { if (b.dataset.again === 'same') same(); else fresh?.(); };
  }
}

/** @param {HTMLElement} box @param {Runner} a @param {Runner} b @param {Unit} U */
function drawSplits(box, a, b, U) {
  const A = legs(a).slice(U.drop), B = legs(b).slice(U.drop);
  const draw = () => {
    const Wd = box.clientWidth, H = box.clientHeight;
    if (!Wd) return; // (its row is shut)
    if (!A.length && !B.length) { box.innerHTML = `<p class="muted">${U.none}</p>`; return; }
    const all = [...A, ...B], g = U.lap ? 1 : 5;
    const lo = Math.floor(Math.min(...all) / g) * g - g, hi = Math.ceil(Math.max(...all) / g) * g + g;
    const lab = (/** @type {number} */ i) => { if (i) return U.lap ? `L${i + 1}` : `${i + 1}K`; return U.lap ? U.one : '1 km'; };
    const n = Math.max(A.length, B.length), ml = 46, mr = 12, mt = 10, mb = 26;
    const X = (/** @type {number} */ i) => ml + (n === 1 ? (Wd - ml - mr) / 2 : (i / (n - 1)) * (Wd - ml - mr));
    const Y = (/** @type {number} */ v) => mt + ((v - lo) / (hi - lo)) * (H - mt - mb);
    // a step that leaves each label room for its line
    const stp = [1, 2, 5, 10, 15, 30, 60].find((v) => v >= g && ((H - mt - mb) * v) / (hi - lo) >= 15) ?? 120;
    const ticks = Array.from({ length: Math.floor((hi - lo) / stp) + 1 }, (_, k) => lo + k * stp);
    /** @param {number[]} arr @param {string} c @param {number} w */
    const line = (arr, c, w) => `<polyline fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" points="${arr.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}"/>` + arr.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="${c}"/>`).join('');
    box.innerHTML = `<svg viewBox="0 0 ${Wd} ${H}">
      ${ticks.map((v) => `<line x1="${ml}" x2="${Wd - mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e5e7e3"/><text x="${ml - 8}" y="${Y(v) + 4}" text-anchor="end">${U.lap ? v.toFixed(0) : fmtTime(v, 0)}</text>`).join('')}
      ${Array.from({ length: n }, (_, i) => (Wd < 520 && i % 2 ? '' : `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${lab(i)}</text>`)).join('')}
      ${a !== b ? line(B, '#121411', 2) : ''}${line(A, '#e2231a', 3)}<text x="${ml + 4}" y="${mt + 12}">faster ↑</text></svg>`;
  };
  new ResizeObserver(draw).observe(box);
}

/**
 * @typedef {object} SheetOpts
 * @property {string} [mode] @property {string} [myTeam] @property {string} [focusId]
 * @property {() => void} onContinue @property {string} continueLabel
 */
/** @type {(app: import('./screenTypes.js').App, race: unknown, o: SheetOpts) => void} */
export const results = /** @type {never} */ (showResults);
