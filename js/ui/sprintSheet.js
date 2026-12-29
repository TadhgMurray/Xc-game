// The sprint screen's markup and words (sprintScreen.js): the HUD in the race screen's own dress, the start sheet with the lane draw, what
// each press was, and how your race went.

import { esc, fmtTime, ordinal } from '../util.js';
import { raceDiv } from '../data/courses.js';
import { hourText } from '../data/hours.js';
import { windText } from '../data/marks.js';
import { shortName } from '../sim/athlete.js';
import { GO, LEFT, MASH, RIGHT, gearDue, mashKind, resting } from '../sim/sprintMash.js';
import { setText } from './patch.js';
import { $, $opt } from './screenTypes.js';
import { sound } from '../audio.js';
import { music } from '../music/index.js';
import { courseLook } from './look.js';
import { onTouch, viewPickers } from './raceSheet.js';

/** @typedef {import('../sim/sprintRace.js').SprintRace} SprintRace */
/** @typedef {import('../sim/sprint.js').Sprinter} Sprinter */
/** @typedef {import('../sim/sprint.js').Note} Note */
/** @typedef {import('../game/sprintMeet.js').SprintMeet} SprintMeet */
/** @typedef {import('../sim/meetEvent.js').Row} Row */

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
      <div class="console sp-console" id="console">
        <div class="pl-place"><b id="c-place">–</b><span id="c-of">of ${race.runners.length}</span></div>
        <div class="ctrls sp-g">${you ? gaugeHtml(long) : ''}</div>
      </div>
    </div><div class="race-load" id="race-load" hidden>Getting the track ready…</div>`;
}

/** the bar and its green, with the two buttons at its ends, and what the tapping comes to @param {boolean} long */
const gaugeHtml = (long) => {
  const touch = onTouch(), row = (/** @type {string} */ k, /** @type {string} */ id) => `<span>${k}</span><i class="m"><b id="${id}"></b></i>`;
  return `<div class="sp-word" id="sp-now"></div><div class="sp-tap"><div id="sp-l">${touch ? 'Tap' : '<kbd>Q</kbd>'}</div><div class="sp-bar"><i class="f" id="sp-fill"></i><i class="ok" id="sp-ok"></i><i class="best" id="sp-best"></i></div><div id="sp-r">${touch ? 'Tap' : '<kbd>E</kbd>'}</div></div>
    <div class="sp-legs">${row('Tapping', 'sp-pow')}${long ? row('Legs', 'sp-tank') : ''}</div>`;
};
/** red below lo, yellow below hi, green over it @param {number} v @param {number} lo @param {number} hi */
const light = (v, lo, hi) => { if (v > hi) return '#7de08a'; return v > lo ? '#ffd23f' : '#e2482f'; };
/** @param {Sprinter} R @param {import('../sim/sprint.js').Mark | undefined} M */
const near = (R, M) => !!M && R.m > M.at - (M.span ?? 24);
/** what is due on the bar: a gear, or a place on the track @param {SprintRace} race @returns {boolean} */
const due = (race) => { const { me, S } = race, M = me?.marks[me.next]; if (!me?.mash || me.phase === 'done') return false; return near(me, M) || gearDue(S, me.mash); };
/** the word over the bar @param {SprintRace} race @param {boolean} on @returns {[string, string]} the word, and how it looks */
function word(race, on) {
  const { me, S } = race, H = me?.mash;
  if (!me || !H) return ['', ''];
  if (!on) return [hintText(race), ''];
  if (me.phase === 'done') return ['Home', ''];
  const M = me.marks[me.next], [a, b] = H.zone, press = onTouch() ? 'Tap up top' : 'Space';
  if (me.air) return H.bad && me.last?.x && me.last.x > 0 ? ['You hit it', 'bad'] : ['', ''];
  if (H.y > 0.3 && due(race) && H.y >= a && H.y <= b) return [press, 'hot'];
  if (H.y > 0.3 && due(race) && H.y > b) return [S.hurdles ? 'Too late' : `Too far. ${press}`, 'bad'];
  if (M?.k === 'go' && near(me, M)) return ['Send them off on the green', ''];
  if (M?.k === 'pass' && near(me, M)) return ['The stick, on the green', ''];
  if (resting(S, H)) return [`${S.hurdles ? 'Float' : MASH.long.names[H.gear]}: hands off`, 'rest'];
  if (S.relay && !gearDue(S, H)) return ['Tap', ''];
  return [`${MASH[mashKind(S)].names[H.gear] ?? 'Run'}: tap`, ''];
}
/** the bar as it stands @param {HTMLElement} root @param {SprintRace} race @param {boolean} on the gun has gone @param {number} bits what is down */
export function gauge(root, race, on, bits) {
  const { me, S } = race, H = me?.mash, fill = $opt('#sp-fill', root);
  if (!me || !H || !fill) return;
  const [a, b, a2, b2] = H.zone, more = on && b > 0 && (due(race) || (!!S.hurdles && !!me.marks[me.next])), w = $('#sp-now', root), [txt, cls] = word(race, on), bad = me.air ? H.bad : more && H.y > b;
  setText(w, txt); w.className = `sp-word ${cls}`;
  // (in the air it stays as it was pressed: red if that was off, and full if the hurdle was run into)
  fill.style.width = `${on && me.phase !== 'done' ? H.y * 100 : 0}%`;
  let col = '#ffd23f'; if (bad) col = '#e2482f'; else if (me.air) col = '#7de08a'; fill.style.background = col;
  for (const [id, x0, x1] of /** @type {[string, number, number][]} */ ([['#sp-ok', a, b], ['#sp-best', a2, b2]])) { const e = $(id, root); e.hidden = !more; e.style.left = `${x0 * 100}%`; e.style.width = `${(x1 - x0) * 100}%`; }
  const p = on && me.phase !== 'done' ? H.p : 0, pow = $('#sp-pow', root), tank = $opt('#sp-tank', root);
  pow.style.width = `${p * 100}%`; pow.style.background = resting(S, H) ? light(1 - p, 0.7, 0.85) : light(p, 0.6, 0.85);
  if (tank) { tank.style.width = `${me.tank * 100}%`; tank.style.background = light(me.tank, 0.15, 0.4); }
  $('#sp-l', root).classList.toggle('on', !!(bits & LEFT)); $('#sp-r', root).classList.toggle('on', !!(bits & RIGHT)); $('.sp-bar', root).classList.toggle('on', !!(bits & GO));
}
/** before the gun @param {SprintRace} race */
export const hintText = (race) => (race.me ? 'Tap at the gun' : '');

/** how each press was, off, good and spot on @type {Record<string, [string, string, string]>} */
const TOLD = { rise: ['Up too soon', 'Up well', 'Perfect rise'], stride: ['Off', 'Good', 'Spot on'], jump: ['Off', 'Clean', 'Perfect'], go: ['Off', 'Go!', 'Perfect go'], pass: ['Off', 'Stick over', 'Perfect pass'], line: ['Lean', 'Good lean', 'Great lean'], gear: ['Off', 'Good', 'Perfect'] };
const LATE = { rise: ['Up too soon', 'Up too late'], stride: ['Early', 'Late'], jump: ['Too early', 'Clipped it'], go: ['Sent too soon', 'Sent too late'], pass: ['Too soon', 'Too late'], line: ['Lean', 'Lean'], gear: ['Too early', 'Too late'] };
/** @param {Note} n @returns {[string, string]} the words, and their color */
export function toldOf(n) {
  if (n.g === -1) return [n.k === 'jump' ? 'Hit it!' : 'Way late', '#ff8a6b'];
  if (!n.g) return [LATE[n.k][n.x > 0 ? 1 : 0], '#ff8a6b'];
  return [TOLD[n.k][n.g], n.g === 2 ? '#ffffff' : '#ffd23f'];
}

/** the controls, in a few lines @param {SprintRace} race */
export function sprintKeys(race) {
  const touch = onTouch(), { S, spec } = race, H = spec.hurdles;
  let what = 'On the green, change gear. Past it, you tie up until you press';
  if (H) what = 'On the green, take off. Let the bar fill and you hit the hurdle'; else if (spec.relay) what = 'On the green: change gear, send the next runner off, pass the stick';
  let legs = 'By turns, fast. All the way to the line'; if (S.long) legs = H ? 'By turns, fast, to the first hurdle and over the last two. Rest them in between' : 'By turns, fast, out of the blocks and home. Rest them in between';
  const list = (/** @type {string[][]} */ L, /** @type {string} */ c) => `<div class="keys ${c}">${L.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join('')}</div>`;
  return list([['LB RB', legs], ['A', what]], 'p') + list([[touch ? 'Bottom left and right' : 'Q E', legs], [touch ? 'Top half' : 'Space', what]], 'k') + (touch ? '' : '<p class="muted sp-also">Left and right arrows, or A and D, tap too.</p>');
}
/** who is in which lane, and what they've done @param {SprintRace} race @param {SprintMeet} meet */
export function laneTable(race, meet) {
  const rows = [...race.runners].sort((a, b) => (a.lane ?? 0) - (b.lane ?? 0)).map((r) => {
    const i = race.ids[r.idx], e = meet.who[i], ran = meet.best[i];
    return `<tr${i === meet.me ? ' class="riv"' : ''}><td class="num">${(r.lane ?? 0) + 1}</td><td>${i === meet.me && !meet.relay ? 'You' : esc(meet.relay ? e.team.name : shortName(e.ath))}</td><td class="tm">${esc(e.team.short)}</td><td class="num r">${secs(ran ?? e.mark)}</td></tr>`;
  }).join('');
  return `<table class="startlist sp-lanes"><thead><tr><th>Lane</th><th></th><th></th><th class="r">${meet.rounds.length ? 'Heat' : 'Season'}</th></tr></thead><tbody>${rows}</tbody></table>`;
}
/** @param {SprintRace} race @param {SprintMeet} meet */
export function sheetHtml(race, meet) {
  const t = hourText(race), c = race.course, H = race.spec.hurdles;
  const what = [`${esc(raceDiv(race.div))} ${esc(race.spec.name)}. ${esc(meet.roundText)}.`, H ? `${H.n} hurdles, ${Math.round(H.H * 100)} cm.` : '', meet.rule].filter(Boolean).join(' ');
  return `<div class="card sheetc"><div class="st-head" style="${courseLook(c)}"><h3>${esc(meet.meetName || c.name)}</h3><p class="st-line">${what}<br>${esc(t ? `${t[0].toUpperCase()}${t.slice(1)}.` : c.place)}</p></div>
    <div class="st-body"><div><div class="st-sec"><h4>Lane draw</h4>${laneTable(race, meet)}</div></div>
      <div>${race.me ? `<div class="st-sec"><h4>Controls</h4>${sprintKeys(race)}</div>` : ''}<div class="st-sec"><h4>Settings</h4>${viewPickers()}${sound.panel()}${music.panel()}</div></div></div>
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
  if (me.out === 'fs') return [S.early ? 'You went before the gun, or less than a tenth of a second after it, twice.' : 'You went before the gun, twice.'];
  const n = me.notes, of = (/** @type {string} */ k) => n.filter((x) => x.k === k), good = (/** @type {Note[]} */ a) => a.filter((x) => x.g > 0).length;
  let start = ''; if (me.react < 0.16) start = ', quick'; else if (me.react > 0.24) start = ', slow';
  L.push(`Off the blocks in ${me.react.toFixed(3)} s${start}.`);
  const ge = of('gear'), ju = of('jump'), go = of('go'), ps = of('pass'), H = me.mash, spot = ge.filter((x) => x.g === 2).length;
  if (H && H.tapT > 0.5) L.push(`${(H.taps / H.tapT).toFixed(1)} taps a second${S.long ? ' while it counted' : ''}. Eight is all of it.`);
  if (ge.length) L.push(`${good(ge)} of ${many(ge.length, 'gear')} changed on the green${spot ? `, ${spot} spot on` : ''}.`);
  if (ju.length) L.push(`${good(ju)} of ${many(ju.length, 'hurdle')} taken cleanly${me.hits.length ? `, ${me.hits.length} hit` : ''}.`);
  if (go.length) L.push(`${good(go)} of ${many(go.length, 'runner')} sent off on time, ${good(ps)} of ${many(ps.length, 'pass').replace('passs', 'passes')} clean.`);
  if (me.out === 'dq') { L.push('The stick changed hands outside the zone, so your team is out.'); return L; }
  if (S.long && me.time && me.splits.length > 1) { const h = me.splits[Math.floor(race.spec.D / 200) - 1]; if (race.spec.D === 400 && h) L.push(`First 200 in ${h.toFixed(2)}, second in ${(me.time - h).toFixed(2)}.`); }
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
