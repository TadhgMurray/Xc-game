// The race screen's markup (raceScreen.js): the HUD and its consoles, the start sheet with
// the briefing, the pause sheet, and the card when you're over the line.

import { nextButton } from './nextChoice.js';
import { firstKeys, firstRace } from './firstRace.js';
import { onTouch } from './touch.js';
import { VIEW } from '../render/viewOpts.js';
import { speedPicker } from './speedReport.js';
import { esc, closeGap, fmtGap, fmtTime, ordinal } from '../util.js';
import { recordText } from '../data/courseRecords.js';
import { teamScores } from './screenTypes.js';
import { shortName } from '../sim/athlete.js';
import { hourText } from '../data/hours.js';
import { distLabel } from './results.js';
import { factsRow } from './facts.js';
import { courseRating, courseParts, conditions, raceDay, dayParts, slowText } from '../sim/rating.js';
import { sound } from '../audio.js';
import { music } from '../music/index.js';
import { forecastLines, forecastShort } from '../sim/weather.js';
import { cutBrief } from './cutHud.js';
import { tempoWord } from '../sim/easyRace.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */

export const SPEEDS = [1, 2, 4, 8, 16, 32];

/** @param {Race} race @param {string} unit @param {string} ctrls the console's controls @param {boolean} [run] yours to run (playerCtrls): the gauges on your bib, your pace under the map */
export function raceHtml(race, unit, ctrls, run = false) {
  const of = `<b id="c-place">—</b><span id="c-of">of ${race.runners.length}</span>`, pace = '<span class="pace" id="c-pace"></span>';
  return `
    <canvas class="race-cv"></canvas>
    <div class="hud">
      <div class="hud-top">
        <div class="hud-where">
          <div class="s" id="h-sec"></div>
          <div class="n" id="h-next"></div>
          ${race.weather ? '<div class="wx" id="h-wx" hidden></div>' : ''}
          ${music.hud()}
        </div>
        <div class="timer"><div class="clock num" id="h-clock">0:00</div>
        <div class="dist"><b id="h-rem"></b><span id="h-remu">${race.course.track ? 'laps to go' : unit + ' to go'}</span></div></div>
        <div class="h-fps num" id="h-fps" hidden></div>
        <button class="iconbtn" id="h-view" title="Switch camera (V)">Behind</button>
        <button class="iconbtn" id="h-board" title="Leaderboard">Board</button>
        <button class="iconbtn" id="h-pause" title="Pause (P)">Pause</button>
        ${sound.button()}
      </div>
      <div class="board" id="board">
        <div class="tabs"><button class="on" data-t="ind">${race.relay ? 'Teams' : 'Individuals'}</button>${Object.keys(race.teams).length > 1 && !race.course.track && !race.cuts ? '<button data-t="team">Teams</button>' : ''}</div>
        <div class="rows" id="board-rows"></div>
      </div>
      <div class="ticker" id="ticker"></div>
      <div class="console${run ? ' run' : ''}" id="console">
        <div class="pl-place">${run ? `<div class="pn">${of}</div>${GAUGES}` : of}</div>
        ${ctrls}
        <div class="prof-box">
          <div class="lbl">${run ? '' : pace}<span class="speed" id="speed">${SPEEDS.map((s) => `<button class="cbtn" data-sp="${s}">${s}×</button>`).join('')}</span></div>
          <canvas class="prof" id="prof"></canvas>
        </div>
        <div class="mini-box"><canvas class="mini" id="mini"></canvas>${run ? pace : ''}</div>
      </div>
    </div>`;
}

/** your effort and your reserve, on the bib */
const GAUGES = `<div class="gauges">
    <div class="gauge-row"><span>Effort</span><span class="v" id="c-eff">100%</span><div class="gauge" title="Your effort"><div class="sus"></div><div class="mk"></div></div></div>
    <div class="gauge-row"><span id="c-res">Reserve</span><span class="v" id="c-gas">100%</span><div class="tank" title="Reserve, with your kick on the end"><i></i><b hidden></b></div></div>
  </div>`;

/** a coach's or a manager's console @param {string} label */
export const teamCtrls = (label) => `<div class="ctrls"><div class="label" style="color:rgba(255,255,255,.75);margin:0">${label}</div><div class="team-list" id="team-list"></div></div>`;

/**
 * The leaderboard: the first eight, then you and your teammates further back; or the team scores.
 * @param {Race} race @param {boolean} teams @param {string | null | undefined} mine your team
 * @param {string | null} myTeam the team you manage
 * @param {Runner | null} [rival] your rival in this race
 */
export function boardHtml(race, teams, mine, myTeam, rival) {
  if (teams) {
    return teamScores(race, true).slice(0, 12).map((x, i) => {
      const t = race.teams[x.teamId];
      return `<div class="brow ${x.teamId === mine ? 'me' : ''}"><span class="p">${i + 1}</span><span class="sw" style="background:${t.colors[0]}"></span><span class="nm">${esc(t.name)}</span><span class="g">${x.score}</span></div>`;
    }).join('') || '<div class="brow gap">No team scores yet</div>';
  }
  /** @type {string[]} */
  const rows = [];
  const W0 = race.finishers.length ? race.results()[0].r : null, shown = new Set();
  /** @param {Runner} r @param {number} i */
  const add = (r, i) => {
    if (shown.has(r)) return; // a teammate right beside you is listed once
    shown.add(r);
    let cls = myTeam && r.teamId === myTeam ? 'mine' : '';
    if (r.isPlayer) cls = 'me';
    else if (r === rival) cls += ' rival';
    rows.push(`<div class="brow ${cls}"><span class="p">${i + 1}</span><span class="sw" style="background:${r.team?.colors[0] ?? '#888'}"></span><span class="nm">${esc(shortName(r.ath))}<small>${esc(r.team?.short ?? '')}</small></span><span class="g">${gap(race, r, i, W0)}</span></div>`);
  };
  const list = race.standings(), n = Math.min(8, list.length);
  for (let i = 0; i < n; i++) add(list[i], i);
  /** @type {[Runner, number][]} */
  const extra = list.map((/** @type {Runner} */ r, /** @type {number} */ i) => [r, i]);
  const more = extra.filter(([r, i]) => i >= n && (!!r.isPlayer || (!!myTeam && r.teamId === myTeam)));
  if (!more.length) return rows.join('');
  rows.push('<div class="brow gap">· · ·</div>');
  for (const [r, i] of more.slice(0, 7)) {
    if (r.isPlayer && i > n) add(list[i - 1], i - 1);
    add(r, i);
    if (r.isPlayer && i + 1 < list.length) add(list[i + 1], i + 1);
  }
  return rows.join('');
}
/** the clock by the leader, a gap by the rest @param {Race} race @param {Runner} r @param {number} i @param {Runner | null} W0 */
function gap(race, r, i, W0) {
  if (i === 0) return r.done ? fmtTime(r.time) : fmtTime(race.t, 0);
  return r.done ? '+' + fmtGap((r.time ?? 0) - (W0?.time ?? 0)) : '+' + race.gapAt(r).toFixed(1);
}

/** @param {Race} race @param {string | null | undefined} mine */
export function watchCtrls(race, mine) {
  const team = mine && race.runners.filter((/** @type {Runner} */ r) => r.teamId === mine).length > 1;
  return `<div class="ctrls watch">
    <div class="w-now" id="w-now"></div>
    <div class="btns"><button class="cbtn on" data-cam="dir" title="Best fight on the course">Director</button><button class="cbtn" data-cam="finish" >Finish line</button><button class="cbtn" data-cam="leader">Leader</button>${team ? '<button class="cbtn" data-cam="team" >Your team</button>' : ''}<button class="cbtn" data-cam="prev" title="Runner ahead">◀</button><button class="cbtn" data-cam="next" title="Runner behind (C)">▶</button><button class="cbtn" data-o2="res">Results</button></div>
    <div class="w-row"><div class="w-feed" id="w-feed"></div><div class="w-teams" id="w-teams"></div></div>
  </div>`;
}

/** a button's key, and its name on a controller while one is in use @param {string} k @param {string} p */
const key = (k, p) => `<kbd><i class="k">${k}</i><i class="p">${p}</i></kbd>`;
/** @param {boolean} [jumps] there are jumps to time (raceJump.js) or hills to let go on (raceRoll.js) @param {boolean} [team] and teammates to call (raceCall.js) @param {boolean} [next] nextChoice.js */
export function playerCtrls(jumps = false, team = false, next = false) {
  return `<div class="ctrls">
    <div class="btns">
      <button class="cbtn" data-act="down" aria-label="Ease off">− Ease<kbd>↓</kbd></button>
      <button class="cbtn" data-act="up" aria-label="Push harder">+ Push<kbd>↑</kbd></button>
      <button class="cbtn surge" data-act="surge">Surge${key('Space', 'A')}</button>
      <button class="cbtn" data-act="follow">Follow${key('F', 'X')}</button>
      <button class="cbtn" data-act="left" aria-label="Move out">◀</button><button class="cbtn" data-act="right" aria-label="Move in">▶</button>
      <button class="cbtn" data-act="auto">Auto${key('A', 'Y')}</button>
      ${next ? nextButton() : ''}${jumps ? `<button class="cbtn off c-jump" data-act="jump">Jump${key('J', 'B')}</button>` : ''}
    </div>
    <div class="say"><div class="status" id="c-status"></div>${team ? `<span class="calls"><button class="cbtn off c-up" data-act="callup" aria-label="Call your team up to you">Team up${key('T', 'LB')}</button><button class="cbtn off c-go" data-act="callgo" aria-label="Tell your team to go now">Team go${key('G', 'RB')}</button></span>` : ''}</div>
  </div>`;
}

/** the same for a controller, shown while one is in use @param {{ jumps?: boolean, rolls?: boolean }} [ground] @param {boolean} [team] @param {boolean} [asks] the race has questions */
export function padHelp({ jumps = false, rolls = false } = {}, team = false, asks = true) {
  const rows = [['Stick', 'Push or ease off, and steer'], ['A', 'Surge'], ['X', 'Tuck in'], ['Y', 'Auto-pace'],
    ...(jumps ? [['B', 'Time a jump, as you reach it (or leave it)']] : []), ...(rolls ? [['B', 'Hold on a downhill to let go. Faster, until you lose your balance']] : []),
    ...(team ? [['LB RB', 'Call your team, twice a race: come up to me, or go now']] : []), ...(asks ? [['Y / X', 'Yes / no when the race asks']] : []), ['Right stick', 'Look left or right, from behind and in first person'], ['Back', 'View: behind, side, first person'], ['Start', asks ? 'Pause' : 'Leave the race']];
  return `<div class="keys p">${rows.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join('')}</div>`;
}
export { onTouch };
/** @param {{ jumps?: boolean, rolls?: boolean }} [ground] there are jumps to time (sim/jumpTiming.js), hills to let go on (sim/downhill.js) @param {boolean} [team] and teammates to call (sim/packCall.js) @param {boolean} [asks] the race has questions, and can be paused */
export function keysHelp({ jumps = false, rolls = false } = {}, team = false, asks = true) {
  const pad = padHelp({ jumps, rolls }, team, asks);
  if (onTouch()) return `${pad}<div class="keys k">
    <kbd>+ Push / − Ease</kbd><span>Run harder or easier</span>
    <kbd>Surge</kbd><span>A short burst</span>
    <kbd>Follow</kbd><span>Tuck in behind</span>
    <kbd>Auto</kbd><span>Sets the pace for you</span>
    <kbd>◀ ▶</kbd><span>Steer</span>${jumps ? '\n    <kbd>Jump</kbd><span>As you reach it, to time a jump (or leave it)</span>' : ''}${rolls ? '\n    <kbd>Let go</kbd><span>Hold it on a downhill to roll faster. Let up before you lose your balance</span>' : ''}${team ? '\n    <kbd>Team up</kbd><span>Teammates just behind come up to you (two calls a race)</span>\n    <kbd>Team go</kbd><span>Teammates near you go now</span>' : ''}
    <kbd>Drag</kbd><span>Across the picture, to look left or right, from behind and in first person</span>
    <kbd>View button</kbd><span>Behind, side, first person</span>
  </div>`;
  return `${pad}<div class="keys k">
    <kbd>↑ ↓</kbd><span>Push or ease off</span>
    <kbd>Space</kbd><span>Surge</span>
    <kbd>F</kbd><span>Tuck in</span>
    <kbd>A</kbd><span>Auto-pace</span>
    <kbd>← →</kbd><span>Steer</span>${jumps ? '\n    <kbd>J</kbd><span>Time a jump, as you reach it (or leave it)</span>' : ''}${rolls ? '\n    <kbd>J</kbd><span>Hold on a downhill to let go. Faster, until you lose your balance</span>' : ''}${team ? '\n    <kbd>T G</kbd><span>Call your team, twice a race: come up to me, or go now</span>' : ''}
    <kbd>Y / X</kbd><span>Yes / no when the race asks</span>
    <kbd>V</kbd><span>View: behind, side, first person</span>
    <kbd>Q E</kbd><span>Hold to turn your head left or right, from behind and in first person. Press the other one to stop it there. Let go to look ahead</span>
    <kbd>1–6</kbd><span>Speed</span>${asks ? '<kbd>B</kbd><span>Next choice: on at 8× until the race needs you</span>' : ''}<kbd>P</kbd><span>Pause</span>
  </div>`;
}

/** @param {string} lbl @param {string} attr @param {string[][]} o @param {string} cur */
const chips = (lbl, attr, o, cur) => `<div class="assist"><span class="lbl">${lbl}</span>${o.map(([k, n, d]) => `<button class="chip ${k === cur ? 'on' : ''}" data-${attr}="${k}" title="${d}">${n}<small>${d}</small></button>`).join('')}</div>`;
/** @param {string} cur */
const assistPicker = (cur) => chips('Assists', 'assist', [['full', 'Full', 'Pace arrow, auto-pace'], ['hints', 'Hints', 'Warnings only'], ['none', 'None', 'Gauge only']], cur);

/** Steering: manual (the default) or the assist. @param {string} cur */
export const steerPicker = (cur) => chips('Steering', 'steermode', [['manual', 'Manual', 'Holds your line until you steer'], ['assist', 'Assist', 'Picks a line and gaps when you let go']], cur);

/** Optional live FPS counter in the race HUD. @param {boolean} on */
export const fpsPicker = (on) => chips('FPS counter', 'fps', [['off', 'Off', 'Hidden'], ['on', 'On', 'Show live FPS and ms']], on ? 'on' : 'off');

/** How the behind view looks (render/viewOpts.js) */
export const viewPickers = () => chips('Runners in front', 'front', [['solid', 'Solid', 'As they are'], ['see', 'See-through', 'Those hiding you, from behind']], VIEW.see ? 'see' : 'solid')
  + chips('Camera', 'camheight', [['normal', 'Normal', 'Just over the pack'], ['high', 'High', 'Looks down on it, from behind']], VIEW.high ? 'high' : 'normal');

/** Your best run here (or your last, on Run it again), to race (js/game/ghost.js). @typedef {{ on: import('../game/ghost.js').GhostKind, best: number | null, last?: boolean, record?: import('../data/courseRecords.js').CourseRecord | null }} GhostPick @param {GhostPick} g */
export const ghostPicker = ({ on, best, last = false, record = null }) => chips('Ghost', 'ghost', [['off', 'Off', 'Not shown'],
  ['on', last ? 'Last run' : 'Your best', best == null ? 'Finish here once to set it' : fmtTime(best)],
  ...(record ? [['record', 'Course record', recordText(record)]] : [])], on);

/** @param {number} s */
const behindBy = (s) => (s <= 0.09 ? `${closeGap(s)} s` : fmtTime(s));
/** @param {Race} race @param {Runner} P */
export const doneHtml = (race, P) => `<div class="card done"><h3><span class="lcd">${ordinal(P.place)}</span> <span class="lcd">${fmtTime(P.time)}</span></h3><p>${P.place === 1 ? 'You won.' : `${behindBy((P.time ?? 0) - (race.results()[0].r.time ?? 0))} behind the winner.`} ${race.runners.filter((r) => !r.done).length} still running.</p>
        <div class="btn-row"><button class="btn go" data-o="res">See results</button><button class="btn" data-o="watch">Watch the rest</button></div></div>`;

/** @param {Race} race @param {string} controls the controls section, for a player @param {string | null} [steer] the steering setting, for a player @param {boolean} [showFps] @param {GhostPick | null} [ghost] */
export const pauseHtml = (race, controls, steer = null, showFps = false, ghost = null) => `<div class="card sheetc"><div class="st-head"><h3>Paused</h3>${factsRow([['Clock', fmtTime(race.t, 0)], ['Meet', race.meetName === race.course.name ? '' : race.meetName], ['Race', `${race.div.short} ${distLabel(race)}`], ['Where', race.course.name], ['Weather', race.weather?.chip().text.replace(/ · /g, ', ')]])}</div>
        <div class="st-body">${controls}<div class="st-sec"><h4>Settings</h4>${steer ? steerPicker(steer) : ''}${ghost ? ghostPicker(ghost) : ''}${viewPickers()}${fpsPicker(showFps)}${speedPicker()}${sound.panel()}${music.panel()}</div></div>
        <div class="st-foot"><button class="btn go" data-o="resume">Resume</button><button class="btn" data-o="sim">Sim to finish</button><button class="btn ghost" data-o="quit">Leave race</button><button class="report-link" data-o="report">Report a problem</button></div></div>`;

/** when it is run and in what weather @param {Race} race */
function dayLine(race) {
  const t = hourText(race), w = race.forecast ? forecastShort(race.forecast) : `${race.course.temp}°C, ${race.course.weather}`;
  return t ? `${t[0].toUpperCase()}${t.slice(1)}, ${w}` : w;
}
/**
 * The start sheet: the race in a header strip, what to know on the left, how to run it on the right.
 * @param {Race} race @param {{ brief: string, how: string, assist: string | null, steer?: string | null, showFps?: boolean, ghost?: GhostPick | null, sim: boolean, coach?: string, plan?: string, look?: boolean, map?: boolean, out?: string }} o out: what its way out is called; map: the course drawn on it, where the screen is wide; look: the course can be looked over first (coursePreview.js); coach: the pick of your coach's place; plan: planning the race
 * assist: the assist picker's choice, for a player; steer: the steering setting, for a player
 */
export function startHtml(race, { brief, how, assist, steer = null, showFps = false, ghost = null, sim, coach = '', plan = '', look = false, map = false, out = '' }) {
  const note = courseNote(race);
  return `<div class="card sheetc st-${race.course.track ? 'board' : 'sign'}">
      <div class="st-head"><h3>${esc(race.course.name)}</h3>
        <p class="st-line">${esc(`${race.div.label}, ${distLabel(race)}, ${race.runners.length} starters. ${race.course.place}.`)}<br>${esc(dayLine(race))}.</p></div>
      <div class="st-body">
        <div class="st-brief">${assist && onTouch() && firstRace() ? firstKeys() : ''}${race.cuts ? cutBrief(race) : ''}${brief}${plan}${coach}${yourKick(race)}</div>
        <div class="st-lay">${map ? '<canvas class="st-map" role="img" aria-label="Map of the course"></canvas><canvas class="st-prof" role="img" aria-label="The hills of the course"></canvas>' : ''}${note || (race.forecast && forecastLines(race.forecast).length > 1) ? `<div class="st-sec"><h4>Course</h4><p class="st-note">${[note, race.forecast ? esc(forecastLines(race.forecast).slice(1).join(' ')) : ''].filter(Boolean).join(' ')}</p></div>` : ''}</div>
        <div class="st-run">${how}</div>
        <div class="st-set"><div class="st-sec"><h4>Settings</h4>${assist ? assistPicker(assist) : ''}${steer ? steerPicker(steer) : ''}${ghost ? ghostPicker(ghost) : ''}${viewPickers()}${fpsPicker(showFps)}${sound.panel()}${music.panel()}</div></div>
      </div>
      <div class="st-foot"><button class="btn go" data-o="go">To the line</button>${look ? '<button class="btn" data-o="look">See the course</button>' : ''}${sim ? '<button class="btn" data-o="sim">Sim result</button>' : ''}${out ? `<button class="btn ghost" data-o="leave">${esc(out)}</button>` : ''}</div></div>`;
}

/** @type {Record<import('../sim/athlete.js').KickKind, string>} */
const KICK_SAID = { fast: 'Short and very fast', usual: 'Long and steady', small: 'Small, so go early' };
/** the kick you'll have, and where @param {Race} race */
function yourKick(race) {
  const P = race.playerIds.size === 1 && !race.relay ? race.player : null, k = P?.ph.kickKind;
  return P && k ? `<div class="st-sec"><h4>Your kick</h4><p class="st-note">${KICK_SAID[k]}. Last ${P.ph.kickM} m, the green on your reserve.</p></div>` : '';
}
/** @param {Record<string, number>} a */
const best = (a) => {
  const x = [['hil', 'climber'], ['mud', 'mudder'], ['kck', 'kicker'], ['spd', 'surger']].sort((p, q) => a[q[0]] - a[p[0]])[0];
  return a[x[0]] > a.end - 2 ? x[1] : 'all-rounder';
};
/** @type {Partial<Record<string, string>>} */
const STYLE = { front: 'front-runner', pack: 'pack runner', even: 'even pace', kick: 'sits in' };
/** a runner to look for, always on one line; a rival in red, with your record against them if there is one @param {Race} race @param {Runner} r @param {boolean} [riv] your rival for this race */
function lookRow(race, r, riv = false) {
  const x = race.watch?.find((w) => w.id === r.ath.id), rec = x && x.w + x.l ? `<b>${x.w}–${x.l}</b> ` : '';
  const what = `${x ? x.style.split(',')[0].toLowerCase() : best(r.ath.a)}, ${tempoWord(race, r) || (STYLE[r.tactic] ?? 'own race')}`;
  return `<tr${riv || x ? ` class="riv" title="${esc(['Your rival', x?.last].filter(Boolean).join('. '))}"` : ''}><td>${esc(shortName(r.ath))}</td><td class="tm">${esc(r.team?.short ?? '')}</td><td class="wh">${rec}${esc(what)}</td></tr>`;
}
/** Who to look for, your rivals first, and what one of them has said under it @param {Race} race @param {Runner[]} rivals @param {Runner[]} rest */
function lookFor(race, rivals, rest) {
  const said = rivals.flatMap((r) => { const x = race.watch?.find((w) => w.id === r.ath.id); return x?.said ? [`<p class="said"><b>${esc(shortName(r.ath))}</b> ${esc(x.said)}</p>`] : []; });
  return rivals.length + rest.length ? `<div class="st-sec brief"><h4>Watch for</h4><table class="startlist"><tbody>${rivals.map((r) => lookRow(race, r, true)).join('')}${rest.map((r) => lookRow(race, r)).join('')}</tbody></table>${said.join('')}</div>` : '';
}

/** Your one rival for this race (js/game/raceRival.js), where nobody else is listed @param {Race} race @param {Runner} r */
export const rivalBrief = (race, r) => lookFor(race, [r], []);

// Career race preview: your closest rival in the field with your record against them (race.watch, from js/game/rivals.js), any
// other who has said something to you, then the strongest of the rest
/** @param {Race} race @param {Runner} P the player @param {Runner | null} [rival] first in the list */
export function watchBrief(race, P, rival) {
  const ids = new Map((race.watch ?? []).filter((x) => x.near !== false || x.said).map((x) => [x.id, x]));
  const riv = race.runners.filter((/** @type {Runner} */ r) => ids.has(r.ath.id) && r !== rival);
  const rest = race.runners.filter((/** @type {Runner} */ r) => r.teamId !== P.teamId && r !== P && r !== rival && !ids.has(r.ath.id))
    .sort((/** @type {Runner} */ a, /** @type {Runner} */ b) => b.ph.cs - a.ph.cs).slice(0, Math.max(1, 4 - riv.length));
  return lookFor(race, [...(rival ? [rival] : []), ...riv], rest);
}

// Race-day briefing: the goal, the wind, and who to watch
/** @param {Race} race @param {Runner | null} [rival] first in the list */
export function briefing(race, rival) {
  const P = race.player, tr = race.track;
  if (!P) throw new Error('raceSheet: a briefing with no player');
  // the strongest on other teams; in a small online race all in one uniform, the strongest others
  const others = race.runners.filter((/** @type {Runner} */ r) => r !== P && r !== rival), away = others.filter((/** @type {Runner} */ r) => r.teamId !== P.teamId);
  const rivals = (away.length ? away : others).sort((/** @type {Runner} */ a, /** @type {Runner} */ b) => b.ph.cs - a.ph.cs).slice(0, 3);
  if (race.course.indoor) return briefHtml(race, indoorNote(race.course), rivals, rival);
  // where the wind is in your face, by section
  const head = /** @type {Float32Array} */ (tr.head);
  const secs = tr.sections.map((/** @type {{ name: string, start: number, end: number }} */ x) => {
    let h = 0, n = 0;
    for (let i = x.start; i < x.end; i += 5) { h += head[i]; n++; }
    return { name: x.name, h: h / Math.max(1, n), len: x.end - x.start };
  }).filter((/** @type {{ len: number }} */ x) => x.len > 150);
  /** @type {{ name: string, h: number }[]} */
  const into = [];
  for (const x of secs) if (x.h > 1 && !into.some((y) => y.name === x.name)) into.push(x);
  into.sort((a, b) => b.h - a.h);
  const w = race.wind.speed, names = into.slice(0, 2).map((x) => esc(x.name.replace(/^The /, 'the ')));
  const windTxt = w < 1.5 ? 'Hardly any.' : `${w.toFixed(0)} m/s${names.length ? `, into your face on ${names.join(' and ')}` : ''}.`;
  return briefHtml(race, windTxt, rivals, rival);
}
/** @param {Race} race @param {string} cond @param {Runner[]} rivals @param {Runner | null} [rival] */
function briefHtml(race, cond, rivals, rival) {
  return `${race.goal ? `<div class="st-sec brief"><h4>Goal</h4><div class="goal"><b>${race.goal === 1 ? 'Win' : `Top ${race.goal}`}</b><span>of ${race.runners.length}</span></div></div>` : ''}
    <div class="st-sec brief"><h4>${race.course.indoor ? 'Track' : 'Wind'}</h4><div>${cond}</div></div>
    ${lookFor(race, rival ? [rival] : [], rivals)}`;
}

// The course rating and the day before the gun: what this course and these conditions do
// to a time (js/sim/rating.js)
/** @param {Race} race */
function courseNote(race) {
  if (race.relay || race.course.track) return '';
  try {
    const cr = courseRating(race.course, race.D), parts = courseParts(cr);
    const day = dayParts(conditions(race.course, race.D, raceDay(race)), raceDay(race));
    return `<b>${slowText(cr.sec5k)}</b>${cr.sec5k ? ' than a track, over 5K' : ''}${parts.length ? `, ${esc(parts.join(', '))}` : ''}.${day.length ? ` Today ${esc(day.join(', '))}.` : ''}`;
  } catch (e) { console.warn('course rating', e); return ''; }
}

// what a 200 m indoor oval means for the race, in plain words
/** @param {import('../sim/types.js').Course} c */
function indoorNote(c) {
  const g = c.oval;
  if (!g) throw new Error('raceSheet: an indoor track with no oval');
  const t = [`${c.lap} m, ${g.lanes ?? 6} lanes, ${g.bank ? `banked ${g.bank}°` : 'flat'}.`];
  t.push('Most passing happens on the straights.');
  if ((c.alt ?? 0) > 1000) t.push(`Altitude ${c.alt?.toLocaleString('en-US')} m.`);
  return t.join(' ');
}
