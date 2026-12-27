// The sprint screen's markup and words (sprintScreen.js): the HUD in the race screen's own dress, the start sheet with the lane draw, what
// each press was, and how your race went.

import { esc, fmtTime, ordinal } from '../util.js';
import { raceDiv } from '../data/courses.js';
import { hourText } from '../data/hours.js';
import { windText } from '../data/marks.js';
import { shortName } from '../sim/athlete.js';
import { PUSH } from '../sim/sprint.js';
import { sound } from '../audio.js';
import { music } from '../music/index.js';
import { courseLook } from './look.js';
import { onTouch, viewPickers } from './raceSheet.js';

/** @typedef {import('../sim/sprintRace.js').SprintRace} SprintRace */
/** @typedef {import('../sim/sprint.js').Sprinter} Sprinter */
/** @typedef {import('../sim/sprint.js').Note} Note */
/** @typedef {import('../game/sprintMeet.js').SprintMeet} SprintMeet */
/** @typedef {import('../sim/meetEvent.js').Row} Row */
/** @typedef {import('../sim/sprint.js').Way} Way */

/** to the hundredth, as a finish picture is read @param {number | null | undefined} t */
export const secs = (t) => { if (t == null) return '–'; return t < 59.995 ? t.toFixed(2) : fmtTime(t, 2); };
/** why someone has no time @type {Record<string, string>} */
export const OUT = { fs: 'False start', dq: 'Disqualified', dnf: 'Did not finish', dns: 'Did not start' };

/** @param {SprintRace} race @param {SprintMeet} meet */
export function sprintHtml(race, meet) {
  const you = !!race.me, long = race.S.long;
  return `<canvas class="race-cv"></canvas>
    <div class="hud">
      <div class="hud-top">
        <div class="hud-where"><div class="c"><b>${esc(meet.meetName || race.course.name)}</b>&ensp;${esc(raceDiv(race.div))} ${esc(race.spec.name)}</div>
          <div class="s">${esc(meet.roundText)}</div><div class="n">${esc(meet.rule)}</div>${music.hud()}</div>
        <div class="timer"><div class="clock num" id="h-clock">0.00</div><div class="dist"><b id="h-rem">${race.spec.D}</b><span>m to go</span></div></div>
        <button class="iconbtn" id="h-view" title="Switch camera (V)">Side view</button><button class="iconbtn" id="h-board" title="Lanes">Lanes</button>
        <button class="iconbtn" id="h-pause" title="Pause (P)">Pause</button>${sound.button()}
      </div>
      <div class="board" id="board"><div class="rows" id="board-rows"></div></div>
      <div class="sp-say" id="sp-say" aria-live="polite"></div><div class="sp-pop" id="sp-pop" hidden></div>
      <div class="sp-ride" id="sp-ride" hidden><i class="r"></i><i class="f"></i><i class="n"></i></div>
      <div class="console sp-console" id="console">
        <div class="pl-place"><b id="c-place">–</b><span id="c-of">of ${race.runners.length}</span></div>
        <div class="ctrls">${you ? `<div class="gauge-row"><span>${long ? 'Legs' : 'Loose'}</span><div class="tank" id="sp-tank"><i style="width:100%"></i></div><span class="v" id="sp-left">100%</span></div>` : ''}
          ${you && race.S.way === 'tap' ? `<div class="btns sp-push" id="sp-push">${PUSH.map((n, i) => `<button class="cbtn" data-push="${i}">${n}</button>`).join('')}<kbd class="keyhint">↑ ↓</kbd></div>` : ''}</div>
        <div class="status"><div class="now" id="sp-now"></div></div>
      </div>
    </div><div class="race-load" id="race-load" hidden>Getting the track ready…</div>`;
}

/** what a press is for, just now @type {Record<Way, Record<import('../sim/sprint.js').MarkKind, string>>} */
const NOW = {
  tap: { rise: 'Tap on the patch to rise', stride: 'Tap on each patch', jump: 'Tap on the patch to take off', go: 'Tap to send the next runner off', pass: 'Tap to pass the stick', line: 'Tap to lean at the line' },
  hold: { rise: 'Keep holding. Let go on the patch to rise', stride: 'Stay just under the red', jump: 'Let go on the patch, then hold again', go: 'Let go to send the next runner off', pass: 'Let go to pass the stick', line: 'Let go to lean at the line' },
};
/** @param {SprintRace} race @returns {string} */
export function nowText(race) {
  const { me, S } = race, M = me?.marks[me.next];
  if (!me || !M || me.phase === 'done') return '';
  if (S.way === 'hold' && me.phase === 'run' && !S.hurdles && M.at - me.m > 14) return NOW.hold.stride;
  return NOW[S.way][M.k];
}
/** before the gun @param {SprintRace} race */
export function hintText(race) {
  if (!race.me) return '';
  return race.S.way === 'hold' ? 'Hold at the gun' : 'Tap at the gun';
}

/** how each press was, off, good and spot on @type {Record<string, [string, string, string]>} */
const TOLD = { rise: ['Up too soon', 'Up well', 'Perfect rise'], stride: ['Off', 'Good', 'Spot on'], jump: ['Off', 'Clean', 'Perfect'], go: ['Off', 'Go!', 'Perfect go'], pass: ['Off', 'Stick over', 'Perfect pass'], line: ['Lean', 'Good lean', 'Great lean'] };
const LATE = { rise: ['Up too soon', 'Up too late'], stride: ['Early', 'Late'], jump: ['Too early', 'Hit it!'], go: ['Sent too soon', 'Sent too late'], pass: ['Too soon', 'Too late'], line: ['Lean', 'Lean'] };
/** @param {Note} n @returns {[string, string]} the words, and their color */
export function toldOf(n) {
  if (n.g === -1) return [n.k === 'jump' ? 'No takeoff' : 'Missed', '#ff8a6b'];
  if (!n.g) return [LATE[n.k][n.x > 0 ? 1 : 0], '#ff8a6b'];
  return [TOLD[n.k][n.g], n.g === 2 ? '#ffffff' : '#ffd23f'];
}

/** @param {string} lbl @param {string} attr @param {string[][]} o @param {string} cur */
const chips = (lbl, attr, o, cur) => `<div class="assist"><span class="lbl">${lbl}</span>${o.map(([k, n, d]) => `<button class="chip ${k === cur ? 'on' : ''}" data-${attr}="${k}">${n}<small>${d}</small></button>`).join('')}</div>`;
/** @param {Way} way */
export const wayPicker = (way) => chips('How you run', 'way', [['tap', 'Tap', 'Tap on each patch'], ['hold', 'Hold', 'Hold, and let go on the patch']], way);
/** the controls, in a few lines @param {SprintRace} race */
export function sprintKeys(race) {
  const tap = race.S.way === 'tap', touch = onTouch();
  /** @type {[string, string][]} */
  const rows = [[touch ? 'Anywhere' : 'Space', tap ? 'Tap when the ring closes on a patch' : 'Hold to push. Let go when the ring closes on a patch']];
  if (tap) rows.push([touch ? 'Smooth, Hard, All out' : '↑ ↓', 'Push harder: faster, but shorter patches, and you tighten up sooner']);
  if (race.spec.relay) rows.push(['Handoff', `${tap ? 'Tap' : 'Let go'} once to send the next runner off, once more to pass the stick`]);
  const pad = [['A', rows[0][1]], ...(tap ? [['D-pad', rows[1][1]]] : []), ...(race.spec.relay ? [rows[rows.length - 1]] : [])];
  const list = (/** @type {string[][]} */ L, /** @type {string} */ c) => `<div class="keys ${c}">${L.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join('')}</div>`;
  return list(pad, 'p') + list(rows, 'k');
}
/** who is in which lane, and what they've done @param {SprintRace} race @param {SprintMeet} meet */
export function laneTable(race, meet) {
  const rows = [...race.runners].sort((a, b) => (a.lane ?? 0) - (b.lane ?? 0)).map((r) => {
    const i = race.ids[r.idx], e = meet.who[i], ran = meet.best[i];
    return `<tr${i === meet.me ? ' class="riv"' : ''}><td class="num">${(r.lane ?? 0) + 1}</td><td>${i === meet.me && !meet.relay ? 'You' : esc(meet.relay ? e.team.name : shortName(e.ath))}</td><td class="tm">${esc(e.team.short)}</td><td class="num r">${secs(ran ?? e.mark)}</td></tr>`;
  }).join('');
  return `<table class="startlist sp-lanes"><thead><tr><th>Lane</th><th></th><th></th><th class="r">${meet.rounds.length ? 'Heat' : 'Season'}</th></tr></thead><tbody>${rows}</tbody></table>`;
}
/** @param {SprintRace} race @param {SprintMeet} meet @param {Way} way */
export function sheetHtml(race, meet, way) {
  const t = hourText(race), c = race.course, H = race.spec.hurdles;
  const what = [`${esc(raceDiv(race.div))} ${esc(race.spec.name)}. ${esc(meet.roundText)}.`, H ? `${H.n} hurdles, ${Math.round(H.H * 100)} cm.` : '', meet.rule].filter(Boolean).join(' ');
  return `<div class="card sheetc"><div class="st-head" style="${courseLook(c)}"><h3>${esc(meet.meetName || c.name)}</h3><p class="st-line">${what}<br>${esc(t ? `${t[0].toUpperCase()}${t.slice(1)}.` : c.place)}</p></div>
    <div class="st-body"><div><div class="st-sec"><h4>Lane draw</h4>${laneTable(race, meet)}</div></div>
      <div>${race.me ? `<div class="st-sec"><h4>Controls</h4>${wayPicker(way)}<div id="sp-keys">${sprintKeys(race)}</div></div>` : ''}<div class="st-sec"><h4>Settings</h4>${viewPickers()}${sound.panel()}${music.panel()}</div></div></div>
    <div class="st-foot"><button class="btn go" data-o="go">${race.me ? 'To the blocks' : 'Watch it'}</button><button class="btn ghost" data-o="quit">Back to setup</button></div></div>`;
}
/** @param {SprintRace} race @param {SprintMeet} meet */
export const sprintPause = (race, meet) => `<div class="card sheetc"><div class="st-head"><h3>Paused</h3><p class="st-line">${esc(raceDiv(race.div))} ${esc(race.spec.name)}. ${esc(meet.roundText)}.</p></div>
  <div class="st-body">${race.me ? `<div class="st-sec"><h4>Controls</h4>${sprintKeys(race)}</div>` : ''}<div class="st-sec"><h4>Settings</h4>${viewPickers()}${sound.panel()}${music.panel()}</div></div>
  <div class="st-foot"><button class="btn go" data-o="resume">Resume</button><button class="btn" data-o="sim">Sim to finish</button><button class="btn ghost" data-o="quit">Leave race</button></div></div>`;

/** @param {number} n @param {string} one */
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** How your race went, a line for each part of it. @param {SprintRace} race @returns {string[]} */
export function raceLines(race) {
  const { me, S } = race, L = [];
  if (!me) return [];
  if (me.out === 'fs') return [S.early ? 'You went before the gun, or less than a tenth of a second after it. One false start and you are out.' : 'You went before the gun. One false start and you are out.'];
  const n = me.notes, of = (/** @type {string} */ k) => n.filter((x) => x.k === k), good = (/** @type {Note[]} */ a) => a.filter((x) => x.g > 0).length;
  let start = ''; if (me.react < 0.16) start = ', quick'; else if (me.react > 0.24) start = ', slow';
  L.push(`Off the blocks in ${me.react.toFixed(3)} s${start}.`);
  const [rise] = of('rise'), [line] = of('line'), st = of('stride'), ju = of('jump'), go = of('go'), ps = of('pass');
  if (rise?.g === 2) L.push('You rose at the right moment.');
  else if (rise?.g === 1) L.push(`You rose a touch ${rise.x > 0 ? 'late' : 'early'}.`);
  else if (rise) L.push(`You rose too ${rise.x > 0 || rise.g < 0 ? 'late' : 'early'}, which cost you top speed.`);
  if (st.length) L.push(`${good(st)} of ${many(st.length, 'patch')
    .replace('patchs', 'patches')} on time.`);
  if (ju.length) L.push(`${good(ju)} of ${many(ju.length, 'hurdle')} taken cleanly${me.hits.length ? `, ${me.hits.length} hit` : ''}.`);
  if (go.length) L.push(`${good(go)} of ${many(go.length, 'runner')} sent off on time, ${good(ps)} of ${many(ps.length, 'pass').replace('passs', 'passes')} clean.`);
  if (me.out === 'dq') { L.push('The stick changed hands outside the zone, so your team is out.'); return L; }
  if (S.long && me.time && me.splits.length > 1) { const h = me.splits[Math.floor(race.spec.D / 200) - 1]; if (race.spec.D === 400 && h) L.push(`First 200 in ${h.toFixed(2)}, second in ${(me.time - h).toFixed(2)}.`); }
  if (me.tenEnd > 0.62 && S.way === 'tap' && !race.spec.relay) L.push('You tied up before the line. Smooth for a few patches would have kept you loose.');
  L.push(line && line.g > 0 ? 'You leaned at the line.' : 'No lean at the line, or not on time.');
  return L;
}
/** a heat's or a final's rows @param {SprintMeet} meet @param {Row[]} rows @param {{ through?: number[] | null, from?: number }} [o] */
export function rowsHtml(meet, rows, { through = null } = {}) {
  const react = !meet.relay;
  return `<table class="res sp-res"><thead><tr><th>Pl</th><th>Lane</th><th>${meet.relay ? 'Team' : 'Runner'}</th>${react ? '<th class="r">Start</th>' : ''}<th class="r">Time</th></tr></thead><tbody>${rows.map((r) => {
    const e = meet.who[r.i], you = r.i === meet.me, on = through?.includes(r.i);
    return `<tr class="${you ? 'me' : ''}"><td class="num">${r.place ?? ''}</td><td class="num">${r.lane ?? ''}</td><td>${esc(meet.relay ? e.team.name : shortName(e.ath))} <small>${esc(meet.relay ? '' : e.team.short)}</small>${on ? '<span class="tag sp-q">Final</span>' : ''}</td>${react ? `<td class="num r">${r.react == null ? '' : r.react.toFixed(3)}</td>` : ''}<td class="num r">${r.out ? OUT[r.out] ?? r.out : secs(r.time)}</td></tr>`;
  }).join('')}</tbody></table>`;
}
/** @param {number | undefined} w */
export const windLine = (w) => (w == null ? '' : `Wind ${windText(w)} m/s.`);
/** @param {Row | undefined} r */
export const placeText = (r) => { if (!r) return ''; return r.out ? OUT[r.out] ?? '' : `${ordinal(r.place ?? 0)} in ${secs(r.time)}`; };
