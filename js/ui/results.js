// Results sheet: the finish, the podium, team scores, splits and a written race report.

import { $, esc, fmtTime, ordinal, clamp, fmtPace, store } from '../util.js';
import { eventName, xcDist } from '../data/courses.js';

// words for a split: laps on the track, kilometres on the country
// (a steeplechase can start a few metres short of the line: that sliver isn't a lap)
const unit = (race) => (race.course.track ? { one: 'lap', mark: 'bell', first: 'the first lap', title: 'Lap splits', tick: (i) => `L${i + 1}`, none: 'No full laps.', drop: race.splitAt?.[0] < 150 ? 1 : 0 } : { one: 'kilometre', mark: 'last kilometre marker', first: '1K', title: 'Kilometre splits', tick: (i) => `${i + 1}K`, none: 'No full kilometres.' });
export const distLabel = (race) => (race.relay ? race.relay.name : race.course.track ? eventName(race.ev ?? race.D) : xcDist(race.D));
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

export function raceReport(race, myTeam) {
  const res = race.results();
  if (!res.length) return [];
  const W = res[0].r, second = res[1]?.r;
  const out = [], U = unit(race), trk = race.course.track;
  const margin = second ? second.time - W.time : 0;
  const how = margin < 1 ? 'in a sprint for the line' : margin < 4 ? `by ${margin.toFixed(1)} seconds` : margin < 15 ? `by ${margin.toFixed(1)} seconds, clear in the final ${U.one}` : `by ${Math.round(margin)} seconds, alone for the last stretch`;
  const leads = race.events.filter((e) => e.type === 'lead');
  const lastLead = [...leads].reverse().find((e) => e.who === W.ath.id);
  const wireToWire = !leads.some((e) => e.who !== W.ath.id) && W.kmPlace.every((p) => p === 1);
  let p1 = `${fullName(W.ath)}${W.team ? ` (${W.team.name})` : ''} won in ${fmtTime(W.time)} ${how}.`;
  if (wireToWire) p1 += ' They led from start to finish.';
  else if (lastLead) p1 += lastLead.where ? ` They took the lead for good on ${lastLead.where} at ${fmtTime(lastLead.t, 0)}.` : ` They took the lead for good at ${fmtTime(lastLead.t, 0)}.`;
  else if (W.kmPlace.length && W.kmPlace[W.kmPlace.length - 1] > 1) p1 += ` They were ${ordinal(W.kmPlace[W.kmPlace.length - 1])} at the ${trk ? 'last lap split' : 'last kilometre marker'} and came through late.`;
  out.push(p1);
  const faders = race.events.filter((e) => e.type === 'bonk').slice(0, 2).map((e) => race.runners.find((r) => r.ath.id === e.who)).filter(Boolean);
  if (faders.length) out.push(`${faders.map((r) => `${shortName(r.ath)} (${ordinal(r.place)})`).join(' and ')} went out too fast and paid for it.`);
  const P = race.player;
  if (P) {
    const kp = P.kmPlace;
    let s = `You finished ${ordinal(P.place)} of ${res.length} in ${fmtTime(P.time)}`;
    if (P.falls) s = `You went down ${P.falls > 1 ? `${P.falls} times` : `at ${P.fallAt[0] < 300 ? 'the start' : trk ? `${P.fallAt[0]} m` : `${(P.fallAt[0] / 1000).toFixed(1)} km`}`}. ` + s;
    if (kp.length) {
      const first = kp[0], best = Math.min(...kp);
      s += `, after going through ${U.first} in ${ordinal(first)}`;
      if (P.place < kp[kp.length - 1]) { const n = kp[kp.length - 1] - P.place; s += ` and passing ${n} runner${n === 1 ? '' : 's'} after the ${trk ? 'last lap split' : 'last marker'}`; }
      else if (P.place > kp[kp.length - 1]) { const n = P.place - kp[kp.length - 1]; s += `, but you lost ${n} place${n === 1 ? '' : 's'} in the run-in`; }
      if (best < P.place - 3) s += `. You were up to ${ordinal(best)} at one point`;
    }
    const sp = P.splits.map((t, i) => t - (i ? P.splits[i - 1] : 0));
    if (U.drop) sp.shift();
    if (sp.length >= 2) { const f = sp[0], l = sp[sp.length - 1]; s += trk ? `. First lap ${f.toFixed(1)}, last lap ${l.toFixed(1)}` : `. First kilometre ${fmtTime(f, 0)}, last full kilometre ${fmtTime(l, 0)}`; if (l < f) s += ', a negative split'; }
    out.push(s + '.');
    // a steeplechase: what the barriers and the water cost, against the winner
    if (race.steeple && P.jumps) out.push(`Over the ${P.jumps.n} jumps you lost about ${P.jumps.lost.toFixed(1)} s${P !== W && W.jumps ? `; ${shortName(W.ath)} lost ${W.jumps.lost.toFixed(1)} s` : ''}.`);
  }
  const teams = race.teamScores();
  if (teams.length >= 2) {
    const a = teams[0], b = teams[1], T = race.teams[a.teamId];
    out.push(`${T.name} won the team title with ${a.score} points, ${b.score - a.score === 0 ? `on the ${ordinal((race.scoring?.scorers || 5) + 1)}-runner tiebreak` : `${b.score - a.score} ahead of ${race.teams[b.teamId].name}`}. Their 1–5 spread was ${a.spread != null ? fmtTime(a.spread, 0) : '—'}.`);
    if (myTeam && a.teamId !== myTeam) { const m = teams.find((x) => x.teamId === myTeam); if (m) out.push(`${race.teams[myTeam].name} placed ${ordinal(m.place)} with ${m.score} points.`); }
  }
  return out;
}

// The course and the day, as the ratings see them, in a line or two.
function rateNote(race, rr) {
  const parts = courseParts(rr.course).slice(0, 3), day = dayParts(rr.cond, rr.day);
  const C = race.course;
  const course = C.track && C.indoor ? `Course: a ${C.oval?.bank ? 'banked' : 'flat'} ${C.lap} m track indoors${C.alt > 300 ? `, ${Math.round(C.alt / 10) * 10} m up` : ''}, ${esc(courseLine(rr.course))} against a 400 m track outdoors.`
    : C.track ? 'Course: a 400 m track.' : `Course: ${esc(courseLine(rr.course))} against a flat track${parts.length ? ` (${esc(parts.join(', '))})` : ''}.`;
  const today = day.length ? `Today: ${esc(day.join(', '))}.` : 'Today: cool and still, no adjustment.';
  return `${course} ${today} The rating takes both out.`;
}

// what the photo decided, in a line
function photoCaption(g) {
  const [a, b] = g;
  const d = b.time - a.time, by = d < 0.005 ? 'by a thousandth' : `by ${d.toFixed(2)} s`;
  const how = (r) => (r.dive ? 'dived' : r.dipAt != null ? 'dipped' : 'stayed upright');
  return `${shortName(a.ath)} takes ${ordinal(a.place)} ${by} from ${shortName(b.ath)}. ${shortName(a.ath)} ${how(a)}; ${shortName(b.ath)} ${how(b)}.`;
}

export function showResults(app, race, { mode, myTeam, focusId = null, onContinue, continueLabel } = {}) {
  if (race.relay) return showRelayResults(app, race, { onContinue, continueLabel }); // relays: team times and leg splits
  const res = race.results();
  // the runner the sheet is about: you, or (coach mode, `focusId`) the athlete you coach
  const P = race.player || (focusId ? race.runners.find((r) => r.ath.id === focusId && r.time != null) || null : null);
  const W = res[0]?.r;
  const teams = race.teamScores();
  const pu = race.course.country === 'USA' ? 'mi' : 'km';
  const paceOf = (t) => (race.course.track ? `${(((race.lapReal || race.course.lap || 400) * t) / evMetres(race.ev ?? race.D)).toFixed(1)}/lap` : fmtPace(race.D / t, pu));
  const focus = P || (myTeam ? res.find((x) => x.r.teamId === myTeam)?.r : null) || W;
  // performance ratings: every finisher's time with the course and the day taken out
  let rr = null; try { rr = race._ratings || (race._ratings = rateRace(race)); } catch (e) { console.warn('ratings', e); }
  const rtOf = (r) => rr?.by.get(r.ath.id) || null;
  const myRt = P ? rtOf(P) : null;
  const hero = P ? `
    <div class="res-hero">
      <div class="place">${P.place}<sup>${ordinal(P.place).replace(/\d+/, '')}</sup></div>
      <div><div class="time">${fmtTime(P.time)}</div>${factsRow([[P.place === 1 ? 'Winner' : 'Behind the winner', P.place === 1 ? `by ${fmtTime(res[1] ? res[1].r.time - P.time : 0)}` : `+${fmtTime(P.time - W.time)} to ${shortName(W.ath)}`], ['Average', paceOf(P.time)], ...(myRt ? [['Rating', `${myRt.pts}, worth ${flatText(myRt)} on a flat track`]] : [])])}</div>
      <div class="btn-row"><button class="btn go" id="res-go">${esc(continueLabel || 'Continue')}</button></div>
    </div>` : myTeam && teams.length ? (() => { const m = teams.find((x) => x.teamId === myTeam); return `
    <div class="res-hero">
      <div class="place">${m ? m.place : '—'}<sup>${m ? ordinal(m.place).replace(/\d+/, '') : ''}</sup></div>
      <div><div class="time">${m ? m.score + ' points' : 'Incomplete team'}</div>${factsRow([['Team', race.teams[myTeam].name], ['Scorers', m ? m.runners.slice(0, 5).map((x) => x.place).join(' ') : '']])}</div>
      <div class="btn-row"><button class="btn go" id="res-go">${esc(continueLabel || 'Continue')}</button></div>
    </div>`; })() : `
    <div class="res-hero">
      <div class="place">1<sup>st</sup></div>
      <div><div class="time">${fmtTime(W.time)}</div>${factsRow([['Winner', fullName(W.ath)], ['Team', W.team?.name || '']])}</div>
      <div class="btn-row"><button class="btn go" id="res-go">${esc(continueLabel || 'Continue')}</button></div>
    </div>`;
  const report = raceReport(race, myTeam);
  let recs = []; try { recs = recordRace(race, { mode, myTeam }).lines; } catch (e) { console.warn('records', e); }
  try { if (noteRace(race, { mode }).length) import('./profile.js').then((m) => m.autoSync()); } catch (e) { console.warn('profiles', e); } // the players' profile stats
  // a career: this rating against the season's and the career's best (the race isn't in the save yet)
  if (myRt && !race.cfg.raceDay && P.isPlayer && P.ath.id === 'me') { const c = store.get('harrier.career'); if (c?.history && !(race.cseed != null && race.cseed !== c.seed)) { const b = bestNote(c, myRt.pts); recs.unshift({ k: b.k, t: `Rating ${myRt.pts}. ${b.t}` }); } }
  // a career: how you did against your rivals in the field (js/game/rivals.js)
  try { recs.push(...watchLines(race).map((x) => ({ k: x.won ? 'good' : '', t: x.t }))); } catch (e) { console.warn('rivals', e); }
  const rivalIds = new Set((race.watch || []).map((x) => x.id));
  const showTeams = teams.length >= 2 && !race.course.track;
  const photo = photoGroup(race);
  app.page(`
    <div class="band"><div class="band-in">
      <h2>${esc(race.meetName || race.course.name)}</h2>
      ${factsRow([['Course', race.course.name], ['Where', race.course.place], ['Race', `${race.div.short} ${distLabel(race)}`], ['Finishers', res.length], ['Weather', race.weather ? race.weather.summary().replace(/ · /g, ', ') : `${race.course.temp}°C, ${race.course.weather}`]])}
      ${rr ? `<p class="rate-note">${rateNote(race, rr)}</p>` : ''}
    </div></div>
    <div class="page"><div class="page-in" style="display:grid;gap:34px">
      ${hero}
      ${photo ? `<div class="photo-finish"><h3 style="font-size:26px;margin-bottom:10px">Photo finish</h3><canvas id="photo"></canvas><p class="muted">${esc(photoCaption(photo))}</p></div>` : ''}
      ${recs.length ? `<div class="rec-lines">${recs.map((x) => `<p class="${x.k === 'good' ? 'good' : ''}">${esc(x.t)}</p>`).join('')}</div>` : ''}
      <div class="grid2">
        <div><h3 style="font-size:26px;margin-bottom:10px">Race report</h3><div class="report">${report.map((p) => `<p>${esc(p)}</p>`).join('')}</div></div>
        <div>
          <h3 style="font-size:26px;margin-bottom:10px">Podium</h3>
          <div class="podium">${res.slice(0, 3).map((x) => `<div class="pd"><b>${esc(fullName(x.r.ath))}</b><span class="muted">${esc(x.r.team?.name || '')}</span><div class="num" style="font:700 22px var(--cond)">${fmtTime(x.r.time)}</div></div>`).join('')}</div>
          <h3 style="font-size:26px;margin:22px 0 4px">${unit(race).title}</h3>
          <p class="muted" style="margin:0 0 6px;font-size:14px"><span class="swatch" style="background:var(--flag)"></span>${esc(P?.isPlayer ? 'You' : shortName(focus.ath))} <span class="swatch" style="background:var(--ink);margin-left:10px"></span>${esc(shortName(W.ath))} (winner)</p>
          <div class="splits-fig" id="splits"></div>
        </div>
      </div>
      ${showTeams ? `<div><h3 style="font-size:26px;margin-bottom:10px">Team scores</h3><div class="tbl-wrap"><table class="res"><thead><tr><th>Pl</th><th>Team</th><th class="r">Pts</th><th>Scorers</th><th class="opt">Displacers</th><th class="r opt">1–5 spread</th></tr></thead><tbody>
        ${teams.map((t) => { const T = race.teams[t.teamId]; return `<tr class="${t.teamId === (myTeam || P?.teamId) ? 'me' : ''}"><td class="pl">${t.place}</td><td><span class="swatch" style="background:${T.colors[0]}"></span>${esc(T.name)}</td><td class="r"><b>${t.score}</b></td><td class="num sc">${t.runners.slice(0, race.scoring.scorers).map((x) => x.place).join(' ')}</td><td class="num muted opt">${t.runners.slice(race.scoring.scorers).map((x) => `(${x.place})`).join(' ')}</td><td class="r opt">${t.spread != null ? fmtTime(t.spread, 0) : '—'}</td></tr>`; }).join('')}
      </tbody></table></div></div>` : ''}
      <div><h3 style="font-size:26px;margin-bottom:10px">Full results</h3><div class="tbl-wrap"><table class="res"><thead><tr><th>Pl</th><th>Athlete</th><th>Team</th><th class="r">Time</th><th class="r opt">Gap</th>${rr ? '<th class="r" title="Performance rating: the time with the course and the day taken out (World Athletics points for the flat-track 5000 m it is worth)">Rating</th>' : ''}<th class="r opt">${race.course.track ? 'Lap avg' : `Pace/${pu}`}</th></tr></thead><tbody>
        ${res.map((x) => `<tr class="${x.r.isPlayer || x.r === P ? 'me' : myTeam && x.r.teamId === myTeam ? 'mine' : ''}"><td class="pl">${x.place}</td><td>${esc(fullName(x.r.ath))}${rivalIds.has(x.r.ath.id) ? ' <span class="tag red">Rival</span>' : ''}</td><td><span class="swatch" style="background:${x.r.team?.colors[0] || '#888'}"></span>${esc(x.r.team?.name || '')}</td><td class="r">${fmtTime(x.r.time)}</td><td class="r muted opt">${x.place === 1 ? '' : '+' + fmtTime(x.r.time - W.time)}</td>${rr ? ((rt) => `<td class="r" title="${rt ? esc(`Worth ${flatText(rt)} on a flat track`) : ''}">${rt ? rt.pts : '—'}</td>`)(rtOf(x.r)) : ''}<td class="r muted opt">${paceOf(x.r.time).split('/')[0]}</td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="btn-row"><button class="btn go" id="res-go2">${esc(continueLabel || 'Continue')}</button></div>
    </div></div>`);
  const pg = $('#scr-page'); pg.onclick = pg.onchange = pg.oninput = null;
  const go = () => (onContinue ? onContinue(race) : app.home());
  $('#res-go').onclick = go; $('#res-go2').onclick = go;
  drawSplits($('#splits'), focus, W, unit(race));
  if (photo) drawPhotoFinish($('#photo'), race, photo);
}

function drawSplits(box, a, b, U) {
  const split = (r) => r.splits.map((t, i) => t - (i ? r.splits[i - 1] : 0)).slice(U.drop || 0);
  const A = split(a), B = split(b);
  const draw = () => {
    const Wd = box.clientWidth, H = box.clientHeight;
    if (!A.length && !B.length) { box.innerHTML = `<p class="muted">${U.none}</p>`; return; }
    const all = [...A, ...B];
    const g = U.one === 'lap' ? 1 : 5, lo = Math.floor(Math.min(...all) / g) * g - g, hi = Math.ceil(Math.max(...all) / g) * g + g;
    const n = Math.max(A.length, B.length);
    const ml = 46, mr = 12, mt = 10, mb = 26;
    const X = (i) => ml + (n === 1 ? (Wd - ml - mr) / 2 : (i / (n - 1)) * (Wd - ml - mr));
    const Y = (v) => mt + ((v - lo) / (hi - lo)) * (H - mt - mb);
    const ticks = []; const stp = U.one === 'lap' ? ((hi - lo) > 12 ? 2 : 1) : (hi - lo) > 40 ? 10 : 5;
    for (let v = lo; v <= hi; v += stp) ticks.push(v);
    const line = (arr, c, w) => `<polyline fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" points="${arr.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}"/>` + arr.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="${c}"/>`).join('');
    box.innerHTML = `<svg viewBox="0 0 ${Wd} ${H}">
      ${ticks.map((v) => `<line x1="${ml}" x2="${Wd - mr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e5e7e3"/><text x="${ml - 8}" y="${Y(v) + 4}" text-anchor="end">${U.one === 'lap' ? v.toFixed(0) : fmtTime(v, 0)}</text>`).join('')}
      ${Array.from({ length: n }, (_, i) => (Wd < 520 && i % 2) ? '' : `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${U.tick(i)}</text>`).join('')}
      ${a !== b ? line(B, '#121411', 2) : ''}${line(A, '#e2231a', 3)}
      <text x="${ml + 4}" y="${mt + 12}">faster ↑</text>
    </svg>`;
  };
  const ro = new ResizeObserver(draw); ro.observe(box);
}
