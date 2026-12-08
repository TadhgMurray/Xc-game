// Results sheet: the finish, the podium, team scores, splits and a written race report.

import { $, esc, fmtTime, ordinal, fmtPace, store } from '../util.js';
import { eventName, xcDist } from '../data/courses.js';
import { fullName, shortName } from '../sim/athlete.js';
import { recordRace } from '../game/records.js';
import { noteRace } from '../game/profiles.js';
import { photoGroup, drawPhotoFinish } from '../render/photofinish.js';
import { showRelayResults } from './relayResults.js';
import { factsRow } from './facts.js';
import { rateRace, courseLine, courseParts, dayParts, flatText } from '../sim/rating.js';
import { bestNote } from '../game/bests.js';
import { evMetres } from '../data/events.js';
import { watchLines } from '../game/rivals.js';
import { courseLook } from './look.js';
import { teamScores, $canvas } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Line} Line */
/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {import('./screenTypes.js').TeamScore} TeamScore */
/** @typedef {import('./screenTypes.js').Ratings} Ratings */
/**
 * @typedef {{ mode?: string, myTeam?: string | null, focusId?: string | null, onContinue?: (race: Race) => void,
 *   continueLabel?: string }} ResultsOpts
 */

/**
 * Words for a split: laps on the track, kilometres on the country (a steeplechase can start a
 * few metres short of the line: that sliver isn't a lap).
 * @param {Race} race
 */
const unit = (race) => (race.course.track
  ? { lap: true, first: 'the first lap', title: 'Lap splits', none: 'No full laps.', drop: race.splitAt[0] < 150 ? 1 : 0 }
  : { lap: false, first: '1K', title: 'Kilometre splits', none: 'No full kilometres.', drop: 0 });
/** @typedef {ReturnType<typeof unit>} Unit */

/** @param {Race} race @returns {string} */
export const distLabel = (race) => {
  if (race.relay) return race.relay.name;
  return race.course.track ? eventName(race.ev ?? race.D) : xcDist(race.D);
};
/** @param {Race} race */
export const weatherText = (race) => (race.weather
  ? race.weather.summary().replace(/ · /g, ', ') : `${race.course.temp}°C, ${race.course.weather}`);
/** a runner's splits, each its own @param {Runner} r */
const legs = (r) => r.splits.map((/** @type {number} */ t, /** @type {number} */ i) => t - (i ? r.splits[i - 1] : 0));
/** @param {number} n */
const sup = (n) => ordinal(n).replace(/\d+/, '');

/** the winner, how and when they took it @param {Race} race @param {Runner} W @param {Runner | undefined} second */
function winLine(race, W, second) {
  const margin = second ? (second.time ?? 0) - (W.time ?? 0) : 0;
  let how = `by ${Math.round(margin)} s`;
  if (!second) how = 'running alone';
  else if (margin < 1) how = 'in a sprint';
  else if (margin < 15) how = `by ${margin.toFixed(1)} s`;
  const leads = race.events.filter((/** @type {{ type: string }} */ e) => e.type === 'lead');
  const lastLead = [...leads].reverse().find((e) => e.who === W.ath.id);
  const wn = shortName(W.ath), kp = W.kmPlace, lastKp = kp[kp.length - 1];
  let s = `${fullName(W.ath)}${W.team ? ` (${W.team.name})` : ''} won in ${fmtTime(W.time)} ${how}.`;
  if (lastLead) {
    const where = lastLead.where ? ` on ${lastLead.where.replace(/^The /, 'the ')}` : '';
    s += ` ${wn} took the lead for good${where} at ${fmtTime(lastLead.t, 0)}.`;
  } else if (!leads.some((e) => e.who !== W.ath.id) && kp.every((/** @type {number} */ p) => p === 1)) s += ` ${wn} led all the way.`;
  else if (kp.length && lastKp > 1) s += ` ${wn} was ${ordinal(lastKp)} at the ${race.course.track ? 'last lap' : 'last marker'}.`;
  return s;
}

/** your race in a line @param {Race} race @param {Runner} P */
function yourLine(race, P) {
  const U = unit(race), trk = race.course.track, kp = P.kmPlace;
  let s = `You ran ${fmtTime(P.time)} for ${ordinal(P.place)}`;
  if (P.falls) {
    const f = P.fallAt?.[0] ?? 0, at = trk ? `${f} m` : `${(f / 1000).toFixed(1)} km`;
    s = `You fell ${P.falls > 1 ? `${P.falls} times` : `at ${f < 300 ? 'the start' : at}`}. ` + s;
  }
  if (kp.length) {
    const last = kp[kp.length - 1], best = Math.min(...kp);
    s += `, from ${ordinal(kp[0])} at ${U.first}`;
    if (P.place < last) s += `. You passed ${last - P.place} late`;
    else if (P.place > last) s += `. You lost ${P.place - last} late`;
    if (best < P.place - 3) s += `, and were ${ordinal(best)} at one point`;
  }
  const sp = legs(P).slice(U.drop);
  if (sp.length >= 2) {
    const f = sp[0], l = sp[sp.length - 1];
    s += trk ? `. Laps ${f.toFixed(1)} to ${l.toFixed(1)}` : `. Kilometres ${fmtTime(f, 0)} to ${fmtTime(l, 0)}`;
    if (l < f) s += ', negative split';
  }
  return s + '.';
}

/** the team title, and your team's place @param {Race} race @param {string | null} myTeam @returns {string[]} */
function teamLines(race, myTeam) {
  const teams = teamScores(race);
  const scorers = race.scoring?.scorers ?? 5;
  // a small online field: kits too small to make a team
  if (!teams.length && race.multi && !race.course.track && race.runners.length > 1) return [`No team scores: a team needs ${scorers} finishers.`];
  if (teams.length < 2) return [];
  const [a, b] = teams;
  const tie = b.score === a.score ? ` on the ${ordinal(scorers + 1)}-runner tiebreak` : '';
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
  const P = race.player;
  if (P) {
    out.push(yourLine(race, P));
    // a steeplechase: what the barriers and the water cost, against the winner
    const theirs = P !== W && W.jumps ? `, ${shortName(W.ath)} ${W.jumps.lost.toFixed(1)}` : '';
    if (race.steeple && P.jumps) out.push(`The jumps cost you ${P.jumps.lost.toFixed(1)} s${theirs}.`);
  }
  return [...out, ...teamLines(race, myTeam)];
}

/** The course and the day, as the ratings see them, in a line or two. @param {Race} race @param {Ratings} rr */
function rateNote(race, rr) {
  const parts = courseParts(rr.course).slice(0, 3), day = dayParts(rr.cond, rr.day);
  const C = race.course;
  let course = `Course: ${esc(courseLine(rr.course))} against a flat track${parts.length ? ` (${esc(parts.join(', '))})` : ''}.`;
  if (C.track && C.indoor) {
    const alt = C.alt ?? 0, up = alt > 300 ? `, ${Math.round(alt / 10) * 10} m up` : '';
    course = `Course: a ${C.oval?.bank ? 'banked' : 'flat'} ${C.lap} m track indoors${up}, ${esc(courseLine(rr.course))} against a 400 m track outdoors.`;
  } else if (C.track) course = 'Course: a 400 m track.';
  return `${course} ${day.length ? `Today: ${esc(day.join(', '))}.` : 'Today: still and cool.'}`;
}

/** what the photo decided, in a line @param {Runner[]} g */
function photoCaption([a, b]) {
  const d = (b.time ?? 0) - (a.time ?? 0), by = d < 0.005 ? 'by a thousandth' : `by ${d.toFixed(2)} s`;
  /** @param {Runner} r */
  const how = (r) => {
    if (r.dive) return 'dived';
    return r.dipAt != null ? 'dipped' : 'stayed upright';
  };
  return `${shortName(a.ath)} takes ${ordinal(a.place)} ${by} from ${shortName(b.ath)}. ${shortName(a.ath)} ${how(a)}; ${shortName(b.ath)} ${how(b)}.`;
}

/** The big line at the top: a place, a time and the facts under it. @param {string | number} place @param {string} sup @param {string} big @param {string} facts @param {string} label */
export const heroHtml = (place, sup, big, facts, label) => `
    <div class="res-hero">
      <div class="place">${place}<sup>${sup}</sup></div>
      <div><div class="time">${big}</div>${facts}</div>
      <div class="btn-row"><button class="btn go" id="res-go">${esc(label)}</button></div>
    </div>`;

/**
 * What the sheet is about, worked out once.
 * @param {Race} race @param {ResultsOpts} o
 */
function sheetOf(race, o) {
  const res = race.results(), W = res[0].r, myTeam = o.myTeam ?? null, focusId = o.focusId;
  // the runner the sheet is about: you, or (coach mode, `focusId`) the athlete you coach
  /** @type {Runner | null} */
  const P = race.player ?? (focusId ? race.runners.find((r) => r.ath.id === focusId && r.time != null) ?? null : null);
  const pu = race.course.country === 'USA' ? 'mi' : 'km';
  const rr = ratings(race), by = rr?.by;
  /** @param {Runner} r */
  const rtOf = (r) => by?.get(r.ath.id) ?? null;
  const focus = P ?? (myTeam ? res.find((x) => x.r.teamId === myTeam)?.r : null) ?? W;
  return { race, res, W, P, myTeam, pu, paceOf: paceFn(race, pu), rr, rtOf, myRt: P ? rtOf(P) : null, focus,
    label: o.continueLabel ?? 'Continue' };
}
/** A pace for a finishing time: per lap on a track. @param {Race} race @param {'mi' | 'km'} pu */
function paceFn(race, pu) {
  const lap = race.lapReal ?? race.course.lap ?? 400, D = evMetres(race.ev ?? race.D);
  return (/** @type {number} */ t) => (race.course.track ? `${((lap * t) / D).toFixed(1)}/lap` : fmtPace(race.D / t, pu));
}
/** performance ratings: every finisher's time with the course and the day taken out @param {Race} race @returns {Ratings | null} */
function ratings(race) {
  try { return (race._ratings ??= rateRace(race)); } catch (e) { console.warn('ratings', e); return null; }
}
/** @typedef {ReturnType<typeof sheetOf>} Sheet */

/** @param {Sheet} S */
function hero({ race, res, P, W, myTeam, paceOf, label, myRt }) {
  if (P) {
    const pt = P.time ?? 0, ahead = res[1] ? `by ${fmtTime((res[1].r.time ?? 0) - pt)}` : 'on your own';
    const gap = P.place === 1 ? ahead : `+${fmtTime(pt - (W.time ?? 0))} to ${shortName(W.ath)}`;
    /** @type {import('./facts.js').Fact[]} */
    const rt = myRt ? [['Rating', `${myRt.pts}, worth ${flatText(myRt)} on a flat track`]] : [];
    const facts = factsRow([[P.place === 1 ? 'Winner' : 'Behind the winner', gap], ['Average', paceOf(pt)], ...rt]);
    return heroHtml(P.place, sup(P.place), fmtTime(P.time), facts, label);
  }
  const teams = teamScores(race);
  if (myTeam && teams.length) {
    const m = teams.find((x) => x.teamId === myTeam);
    const facts = factsRow([['Team', race.teams[myTeam].name], ['Scorers', m ? m.runners.slice(0, 5).map((/** @type {{ place: number }} */ x) => x.place).join(' ') : '']]);
    return heroHtml(m ? m.place : '—', m ? sup(m.place) : '', m ? m.score + ' points' : 'Incomplete team', facts, label);
  }
  return heroHtml(1, 'st', fmtTime(W.time), factsRow([['Winner', fullName(W.ath)], ['Team', W.team?.name ?? '']]), label);
}

// records.js reads its options' defaults as their types (myTeam = null): this is the call it takes
const record = /** @type {(race: Race, o: { mode?: string, myTeam: string | null }) => { lines: Line[] }} */ (recordRace);

/** The lines under the hero: records, ratings against your bests, your rivals. @param {Sheet} S @param {string | undefined} mode */
function recLines({ race, myTeam, P, myRt }, mode) {
  /** @type {Line[]} */
  let recs = [];
  try { recs = record(race, { mode, myTeam }).lines; } catch (e) { console.warn('records', e); }
  try { if (noteRace(race, { mode }).length) void import('./profile.js').then((m) => m.autoSync()); } catch (e) { console.warn('profiles', e); } // the players' profile stats
  // a career: this rating against the season's and the career's best (the race isn't in the save yet)
  if (myRt && P && !race.cfg.raceDay && P.isPlayer && P.ath.id === 'me') {
    const c = store.get('harrier.career');
    if (c?.history && !(race.cseed != null && race.cseed !== c.seed)) { const b = bestNote(c, myRt.pts); recs.unshift({ k: b.k, t: `Rating ${myRt.pts}. ${b.t}` }); }
  }
  // a career: how you did against your rivals in the field (js/game/rivals.js)
  try { recs.push(...watchLines(race).map((/** @type {{ won: boolean, t: string }} */ x) => ({ k: x.won ? 'good' : '', t: x.t }))); } catch (e) { console.warn('rivals', e); }
  return recs;
}

/** @param {Sheet} S */
function teamTable({ race, myTeam, P }) {
  const teams = teamScores(race), mine = myTeam ?? P?.teamId, n = race.scoring.scorers;
  if (teams.length < 2 || race.course.track) return '';
  return `<div><h3 style="font-size:26px;margin-bottom:10px">Team scores</h3><div class="tbl-wrap"><table class="res"><thead><tr><th>Pl</th><th>Team</th><th class="r">Pts</th><th>Scorers</th><th class="opt">Displacers</th><th class="r opt">1–5 spread</th></tr></thead><tbody>
        ${teams.map((t) => { const T = race.teams[t.teamId]; return `<tr class="${t.teamId === mine ? 'me' : ''}"><td class="pl">${t.place}</td><td><span class="swatch" style="background:${T.colors[0]}"></span>${esc(T.name)}</td><td class="r"><b>${t.score}</b></td><td class="num sc">${t.runners.slice(0, n).map((/** @type {{ place: number }} */ x) => x.place).join(' ')}</td><td class="num muted opt">${t.runners.slice(n).map((/** @type {{ place: number }} */ x) => `(${x.place})`).join(' ')}</td><td class="r opt">${t.spread != null ? fmtTime(t.spread, 0) : '—'}</td></tr>`; }).join('')}
      </tbody></table></div></div>`;
}

/** @param {Sheet} S */
function fullTable({ race, res, W, P, myTeam, pu, paceOf, rr, rtOf }) {
  const rivalIds = new Set((race.watch ?? []).map((x) => x.id));
  /** @param {{ place: number, r: Runner }} x */
  const row = ({ place, r }) => {
    let cls = myTeam && r.teamId === myTeam ? 'mine' : '';
    if (r.isPlayer || r === P) cls = 'me';
    const rt = rtOf(r);
    const rating = rr ? `<td class="r" title="${rt ? esc(`Worth ${flatText(rt)} on a flat track`) : ''}">${rt ? rt.pts : '—'}</td>` : '';
    return `<tr class="${cls}"><td class="pl">${place}</td><td>${esc(fullName(r.ath))}${rivalIds.has(r.ath.id) ? ' <span class="tag red">Rival</span>' : ''}</td><td><span class="swatch" style="background:${r.team?.colors[0] ?? '#888'}"></span>${esc(r.team?.name ?? '')}</td><td class="r">${fmtTime(r.time)}</td><td class="r muted opt">${place === 1 ? '' : '+' + fmtTime((r.time ?? 0) - (W.time ?? 0))}</td>${rating}<td class="r muted opt">${paceOf(r.time ?? 0).split('/')[0]}</td></tr>`;
  };
  return `<div><h3 style="font-size:26px;margin-bottom:10px">Full results</h3><div class="tbl-wrap"><table class="res"><thead><tr><th>Pl</th><th>Athlete</th><th>Team</th><th class="r">Time</th><th class="r opt">Gap</th>${rr ? '<th class="r" title="The time with course and weather taken out, in World Athletics points">Rating</th>' : ''}<th class="r opt">${race.course.track ? 'Lap avg' : `Pace/${pu}`}</th></tr></thead><tbody>
        ${res.map(row).join('')}
      </tbody></table></div></div>`;
}

/** @param {Sheet} S */
const podium = ({ race, res, P, W, focus }) => `
          <h3 style="font-size:26px;margin-bottom:10px">Podium</h3>
          <div class="podium">${res.slice(0, 3).map((x) => `<div class="pd"><b>${esc(fullName(x.r.ath))}</b><span class="muted">${esc(x.r.team?.name ?? '')}</span><div class="num" style="font:700 22px var(--cond)">${fmtTime(x.r.time)}</div></div>`).join('')}</div>
          <h3 style="font-size:26px;margin:22px 0 4px">${unit(race).title}</h3>
          <p class="muted" style="margin:0 0 6px;font-size:14px"><span class="swatch" style="background:var(--flag)"></span>${esc(P?.isPlayer ? 'You' : shortName(focus.ath))} <span class="swatch" style="background:var(--ink);margin-left:10px"></span>${esc(shortName(W.ath))} (winner)</p>
          <div class="splits-fig" id="splits"></div>`;

/** @param {Race} race */
export const raceTitle = (race) => {
  /** @type {string} */
  const meet = race.meetName;
  return meet || race.course.name;
};

/** @param {App} app @param {Race} race @param {ResultsOpts} [o] */
export function showResults(app, race, o = {}) {
  if (race.relay) { showRelayResults(app, race, o); return; } // relays: team times and leg splits
  const S = sheetOf(race, o), recs = recLines(S, o.mode), photo = photoGroup(race);
  app.page(`
    <div class="band" style="${courseLook(race.course)}"><div class="band-in">
      <h2>${esc(raceTitle(race))}</h2>
      ${factsRow([['Course', race.course.name], ['Where', race.course.place], ['Race', `${race.div.short} ${distLabel(race)}`], ['Finishers', S.res.length], ['Weather', weatherText(race)]])}
      ${S.rr ? `<p class="rate-note">${rateNote(race, S.rr)}</p>` : ''}
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:34px">
      ${hero(S)}
      ${photo ? `<div class="photo-finish"><h3 style="font-size:26px;margin-bottom:10px">Photo finish</h3><canvas id="photo"></canvas><p class="muted">${esc(photoCaption(photo))}</p></div>` : ''}
      ${recs.length ? `<div class="rec-lines">${recs.map((x) => `<p class="${x.k === 'good' ? 'good' : ''}">${esc(x.t)}</p>`).join('')}</div>` : ''}
      <div class="grid2">
        <div><h3 style="font-size:26px;margin-bottom:10px">Race report</h3><div class="report">${raceReport(race, S.myTeam).map((p) => `<p>${esc(p)}</p>`).join('')}</div></div>
        <div>${podium(S)}
        </div>
      </div>
      ${teamTable(S)}
      ${fullTable(S)}
      <div class="btn-row"><button class="btn go" id="res-go2">${esc(S.label)}</button></div>
    </div></div>`);
  continueButtons(app, race, o.onContinue);
  drawSplits($('#splits'), S.focus, S.W, unit(race));
  if (photo) drawPhotoFinish($canvas('#photo'), race, photo);
}

/** Both Continue buttons, and nothing else on the page listening. @param {App} app @param {Race} race @param {((race: Race) => void) | undefined} onContinue */
export function continueButtons(app, race, onContinue) {
  const pg = $('#scr-page'); pg.onclick = pg.onchange = pg.oninput = null;
  const go = () => (onContinue ? onContinue(race) : app.home());
  $('#res-go').onclick = go; $('#res-go2').onclick = go;
}

/** the focus runner's splits against the winner's @param {HTMLElement} box @param {Runner} a @param {Runner} b @param {Unit} U */
function drawSplits(box, a, b, U) {
  const A = legs(a).slice(U.drop), B = legs(b).slice(U.drop);
  const draw = () => {
    const Wd = box.clientWidth, H = box.clientHeight;
    if (!A.length && !B.length) { box.innerHTML = `<p class="muted">${U.none}</p>`; return; }
    const all = [...A, ...B];
    const g = U.lap ? 1 : 5, lo = Math.floor(Math.min(...all) / g) * g - g, hi = Math.ceil(Math.max(...all) / g) * g + g;
    const n = Math.max(A.length, B.length);
    const ml = 46, mr = 12, mt = 10, mb = 26;
    /** @param {number} i */
    const X = (i) => ml + (n === 1 ? (Wd - ml - mr) / 2 : (i / (n - 1)) * (Wd - ml - mr));
    /** @param {number} v */
    const Y = (v) => mt + ((v - lo) / (hi - lo)) * (H - mt - mb);
    const big = U.lap ? 12 : 40, stp = (hi - lo > big ? 2 : 1) * (U.lap ? 1 : 5);
    const ticks = Array.from({ length: Math.floor((hi - lo) / stp) + 1 }, (_, k) => lo + k * stp);
    /** @param {number[]} arr @param {string} c @param {number} w */
    const line = (arr, c, w) => `<polyline fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" points="${arr.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}"/>`
      + arr.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="${c}"/>`).join('');
    box.innerHTML = `<svg viewBox="0 0 ${Wd} ${H}">
      ${ticks.map((v) => `<line x1="${ml}" x2="${Wd - mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e5e7e3"/><text x="${ml - 8}" y="${Y(v) + 4}" text-anchor="end">${U.lap ? v.toFixed(0) : fmtTime(v, 0)}</text>`).join('')}
      ${Array.from({ length: n }, (_, i) => (Wd < 520 && i % 2 ? '' : `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${U.lap ? `L${i + 1}` : `${i + 1}K`}</text>`)).join('')}
      ${a !== b ? line(B, '#121411', 2) : ''}${line(A, '#e2231a', 3)}
      <text x="${ml + 4}" y="${mt + 12}">faster ↑</text>
    </svg>`;
  };
  new ResizeObserver(draw).observe(box);
}

// for the modes' own pages: js/ui/pageKit.js has no link to this sheet, so the menu doesn't load it
/**
 * @typedef {object} SheetOpts
 * @property {string} [mode] @property {string} [myTeam] @property {string} [focusId] the runner the sheet is about
 * @property {() => void} onContinue @property {string} continueLabel
 */
/**
 * The results sheet, with its options typed (its own signature leaves them loose).
 * @type {(app: import('./screenTypes.js').App, race: unknown, o: SheetOpts) => void}
 */
export const results = /** @type {never} */ (showResults);
