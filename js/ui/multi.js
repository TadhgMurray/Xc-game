// Multiplayer on the race screen. runRace (raceScreen.js) takes an optional `multi` object of
// hooks; this file makes them:
//   localHooks(race, humans, { split }) two to four people on one screen: keys, controllers,
//                                       or the two halves of a touch screen; one picture, or
//                                       a view each (split: splitScreen.js)
//   netHooks(race, session, { host })   an online race (multiNet.js): the host runs it and sends
//                                       snapshots, a guest shows them and sends its controls
// Hooks runRace calls: attach, consoleHtml, onKey, pointer, hud, frame, advance, localDone,
// doneHtml, evText, menu, onGo, canFinish, ended, spectate, cleanup.

import { esc, clamp, fmtTime, ordinal, effPct } from '../util.js';
import { takeDial, DIP_M } from '../sim/race.js';
import { callPack, hasCalls } from '../sim/packCall.js';
import { callButtons, callSaid } from './raceCall.js';
import { hasJumps, jumpCue, tapSaid } from './raceJump.js';
import { groundButton, hasRolls, letGo, rollSaid } from './raceRoll.js';
import { statusHtml } from './facts.js';
import { barsOf } from './bars.js';
import { pressed } from './raceStatus.js';
import { setHtml, setText } from './patch.js';
import { reserveLasts, steady } from './steady.js';
import { splitScreen } from './splitScreen.js';
import { cutShort, cutPress } from './cutHud.js';
import { nameOf } from './multiNet.js';
import { ctrlOf } from './screenTypes.js';
import { gamepads } from './screenFit.js';
import { racing } from './padMenu.js';

export { netHooks, AUTO_GO_S, START_SLOW_MS, START_GIVEUP_MS, LAG_MS, LAG_GIVEUP_MS, BG_MS } from './multiNet.js';

/**
 * @typedef {import('../sim/types.js').Runner} Runner
 * @typedef {import('../sim/types.js').LogEvent} RaceEvent
 * @typedef {import('../sim/race.js').Race} Race
 * @typedef {import('./raceScreen.js').HookApi} Api
 * @typedef {ReturnType<typeof splitScreen>} Split
 * @typedef {{ effort(d: number): void, steer(dir: number): void, surge(on: boolean): void, follow(): void,
 *   auto(): void, jump(down?: boolean): void, call(kind: 'up' | 'go'): void }} Controls
 * @typedef {{ i: number, act: string, b: Element, t?: number }} Ptr
 * @typedef {Record<string, boolean>} Pad
 * @typedef {{ race: Race, locals: Runner[], n: number, touchMode: boolean, split: boolean, api: Api | null,
 *   cam: 'lead' | number, turnNote: boolean, sv: Split | null, msgs: ({ text: string, until: number } | undefined)[],
 *   held: Map<string, number>, ctl: Controls[], pads: Pad[], padsOn?: boolean, ptrs: Map<number, Ptr> }} Local
 */

const touchDevice = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };

// --- what a player needs to see, shared by every console -----------------------------------
// The effort dial and the pacing arrow as a share of the race's reference pace (as playerHud)
/** @param {Race} race @param {Runner} P */
function gaugeOf(race, P) {
  const ref = race.effortRef ? race.effortRef(P) : race.csNow(P), c = ctrlOf(P);
  const sus = race.sustainable(P) / ref;
  let eff = ref * c.effort;
  if (c.surge) eff = P.ph.vmax;
  else if (c.auto || c.follow || (!c.touched && P.s < 150)) eff = P.target;
  return { eff: eff / ref, sus, gas: P.w / P.ph.dprime };
}
// the one thing worth saying to this player right now, shortest first
/** @param {Race} race @param {Runner} P @param {string} assist */
function shortStatus(race, P, assist) {
  if (P.out) return `Out at cut ${P.out.cut.k}, ${ordinal(P.place)}`;
  if (P.done) return `Finished ${ordinal(P.place)}, ${fmtTime(P.time)}`;
  if (P.fall) return 'Down, getting back up';
  if (P.bonk) return 'Blown up: ease off';
  const cut = race.cuts ? cutShort(race, P) : '';
  if (cut) return cut;
  if (assist !== 'none' && race.D - P.s < 25 && P.dipAt == null
    && race.runners.some((q) => q !== P && Math.abs(q.s - P.s) < 2.5)) return 'Close: dip at the line';
  if (assist === 'full' && race.kickFeasible(P) && race.legEnd(P) - P.s < 900 && !ctrlOf(P).surge) return 'Kick now';
  return paceStatus(race, P, assist);
}
/** @param {Race} race @param {Runner} P @param {string} assist */
function paceStatus(race, P, assist) {
  if (steady(P, 'blocked', P.blocked, race.t)) return 'Boxed in: move out';
  if (!ctrlOf(P).touched && P.s < 150) return 'Start sprint';
  const cs = race.csNow(P), m = Math.round((P.w / (P.vEq - cs)) * P.v);
  if (assist !== 'none' && P.vEq > cs * 1.002 && !reserveLasts(P, m, race.D - P.s)) {
    return `Reserve gone in ${m >= 1000 ? (m / 1000).toFixed(1) + ' km' : m + ' m'}`;
  }
  if (ctrlOf(P).auto) return 'Auto-pace';
  if (ctrlOf(P).follow) return 'Following';
  return P.draft ? 'Drafting' : '';
}

// --- two to four on one screen -----------------------------------------------------------
// Keys for players 1 and 2 (no key is shared); players 3 and 4 use controllers.
/** @type {Record<string, string[]>[]} */
export const KEYMAPS = [
  { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
    surge: ['Space', 'Enter', 'NumpadEnter'], follow: ['ShiftRight'], auto: ['Slash'], jump: ['Period'],
    callup: ['Comma'], callgo: ['KeyL'] },
  { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
    surge: ['ShiftLeft'], follow: ['KeyQ'], auto: ['KeyE'], jump: ['KeyR'],
    callup: ['KeyT'], callgo: ['KeyG'] },
];
const KEYHELP = [
  [['↑ ↓', 'effort'], ['← →', 'steer'], ['Space', 'surge, dip'], ['R Shift', 'follow'], ['/', 'auto']],
  [['W S', 'effort'], ['A D', 'steer'], ['L Shift', 'surge, dip'], ['Q', 'follow'], ['E', 'auto']],
  [['Stick', 'effort, steer'], ['A', 'surge, dip'], ['X', 'follow'], ['Y', 'auto']],
];
const RATE = 0.09; // effort per second while a key is held
/** @type {Record<string, number>} which way an effort or steering control moves */
const DIR = { up: 1, down: -1, left: -1, right: 1 };
/** @param {string} a */
const isEffort = (a) => a === 'up' || a === 'down';
/** @param {string} a */
const isSteer = (a) => a === 'left' || a === 'right';

// controls for one runner, used by every input: keys, buttons, controllers
/** @param {Race} race @param {Runner} P @param {() => string} assistOf @returns {Controls} */
function controls(race, P, assistOf) {
  const c = ctrlOf(P);
  const touch = () => { c.touched = true; };
  return {
    effort(d) { takeDial(race, P); c.effort = clamp(c.effort + d, 0.7, 1.4); },
    steer(dir) { if (c.steer === dir) return; c.steer = dir; if (dir) c.auto = false; if (!dir) P.lt = P.l; },
    surge(on) { touch(); c.surge = on; if (on && !P.done && race.D - P.s < DIP_M && P.dipAt == null) c.dip = true; },
    follow() { touch(); c.follow = !c.follow; c.auto = false; },
    auto() { if (assistOf() !== 'full') return; touch(); c.auto = !c.auto; c.follow = false; },
    jump(down = true) { if (down && jumpCue(race, P)) c.jump = true; else letGo(race, P, down); },
    call(kind) { callPack(race, P, kind); }, // (your team: sim/packCall.js)
  };
}
// a key or button goes down
/** @param {Controls} c @param {string} a */
function press(c, a) {
  if (isEffort(a)) c.effort(DIR[a] * 0.005);
  else if (isSteer(a)) c.steer(DIR[a]);
  else if (a === 'surge') c.surge(true);
  else if (a === 'follow') c.follow();
  else if (a === 'jump') c.jump();
  else if (a === 'callup' || a === 'callgo') c.call(a === 'callup' ? 'up' : 'go');
  else c.auto();
}

/** @param {Local} L @param {string} code */
function keyOwner(L, code) {
  for (let i = 0; i < KEYMAPS.length && i < L.n; i++) {
    for (const [act, codes] of Object.entries(KEYMAPS[i])) if (codes.includes(code)) return { i, act };
  }
  return null;
}

/** @param {Local} L @param {Runner} P @param {number} i */
function panel(L, P, i) {
  const help = [...(KEYHELP.at(i) ?? KEYHELP[2]), ...(hasJumps(L.race) || hasRolls(L.race) ? [[['.', 'R'].at(i) ?? 'B', groundWord(L.race)]] : []),
    ...(hasCalls(L.race, P) ? [[[', L', 'T G'].at(i) ?? 'LB RB', 'team up, go']] : [])];
  const keys = help.map(([k, w]) => `<span><kbd>${esc(k)}</kbd>${esc(w)}</span>`).join('');
  return `<div class="mp-pl" data-pi="${i}" style="--tag:${P.tag}">
      <div class="mp-top"><b class="mp-tag">P${i + 1}</b><span class="mp-nm">${esc(nameOf(P))}</span>\
<span class="mp-place num">—</span></div>
      <div class="mp-g"><div class="gauge"><div class="sus"></div><div class="mk"></div></div>\
<span class="v num mp-eff">100%</span></div>
      <div class="mp-g"><div class="tank"><i></i></div><span class="v num mp-gas">100%</span></div>
      <div class="mp-st"></div>
      ${L.touchMode ? touchBtns(i, hasJumps(L.race) || hasRolls(L.race), hasCalls(L.race, P)) : `<div class="mp-keys">${keys}</div>`}
    </div>`;
}
/** what the one button is for, on this course @param {Race} race */
const groundWord = (race) => [hasJumps(race) && 'jump', hasRolls(race) && 'let go downhill'].filter(Boolean).join(', ');
/** @param {number} i @param {boolean} jumps the course has jumps to time or hills to let go on @param {boolean} team and you a team to call */
const touchBtns = (i, jumps, team) => {
  /** @param {string} act @param {string} label */
  const b = (act, label, more = '', cls = act === 'surge' ? 'surge' : '') => `<button class="cbtn ${cls}" data-mact="${act}" \
data-pi="${i}"${more}>${label}</button>`;
  return `<div class="mp-btns">
      ${b('up', '+ Push')}${b('down', '− Ease')}
      ${b('left', '◀', ' aria-label="Steer left"')}${b('right', '▶', ' aria-label="Steer right"')}
      ${b('surge', 'Surge')}${b('follow', 'Follow')}${team ? b('callup', 'Team up', '', 'off') + b('callgo', 'Team go', '', 'off') : ''}${jumps ? b('jump', 'Jump', '', 'off') : ''}
    </div>`;
};
/** @param {Local} L */
const camLabel = (L) => (L.cam === 'lead' ? 'Front player' : nameOf(L.locals[L.cam]));
/** @param {Local} L */
const A = (L) => /** @type {Api} */ (L.api);

/**
 * @param {object} raceIn the race (js/sim/race.js) @param {unknown} _humans @param {{ split?: boolean }} [opts]
 */
export function localHooks(raceIn, _humans, { split = false } = {}) {
  const race = /** @type {Race} */ (raceIn);
  const locals = race.humans.slice().sort((a, b) => +a.ath.id.slice(1) - +b.ath.id.slice(1));
  const n = locals.length;
  /** @type {Local} */
  const L = { race, locals, n, touchMode: touchDevice() && n === 2, split, api: null, cam: 'lead', turnNote: false,
    sv: null, msgs: [], held: new Map(), ctl: [], pads: [], ptrs: new Map() };
  L.ctl = locals.map((P) => controls(race, P, () => assistOf(L)));
  race.localId = locals[0].ath.id; // before runRace reads race.player
  const H = {
    locals,
    /** @param {Api} a */
    attach(a) { attach(L, a); },
    consoleHtml() {
      if (split) return `<div class="ctrls mp-panels n${n}"></div>`; // the panels are in the views
      return `<div class="ctrls mp-panels n${n}">${L.touchMode ? '' : locals.map((P, i) => panel(L, P, i)).join('')}\
<div class="mp-cam"><button class="cbtn" data-mcam="1" title="Who the camera follows (C)">Camera: \
<b>${esc(camLabel(L))}</b></button></div></div>`;
    },
    /** @param {KeyboardEvent} e */
    onKey: (e) => onKey(L, e),
    /** @param {PointerEvent} e */
    pointer: (e) => pointer(L, e),
    /** @param {number} dt */
    frame(dt) { frame(L, dt); },
    /** @param {number} dt @param {boolean} words */
    hud(dt, words) {
      const assist = assistOf(L);
      for (let i = 0; i < n; i++) hudOne(L, i, assist, words);
      L.sv?.hud(dt);
    },
    keysHtml: () => keysHtml(L),
    localDone: () => locals.every((P) => P.done),
    doneHtml: () => doneHtml(race, locals),
    /** @param {RaceEvent} ev */
    evText: (ev) => evText(L, ev),
    spectate() {
      const { root } = A(L);
      L.sv?.remove(); L.sv = null;
      root.querySelectorAll('.mp-side').forEach((x) => { x.remove(); });
      root.classList.remove('mp-touch');
    },
    cleanup() {
      L.sv?.remove(); L.sv = null;
      L.api?.root.classList.remove('mp-local', 'mp-touch');
      (L.api?.root ?? document).querySelectorAll('.mp-side').forEach((x) => { x.remove(); });
    },
  };
  // split screen: runRace draws (and warms up) the views through these, and V turns them all
  if (!split) return H;
  return Object.assign(H, {
    /** @param {number} dt */
    draw: (dt) => (L.sv ? L.sv.draw(dt) : A(L).scene.frame(dt)),
    warmUp: () => (L.sv ? L.sv.warmUp() : A(L).scene.warmUp()),
    /** @param {import('./raceScreen.js').ViewKind} v */
    onView: (v) => L.sv?.setAll(v),
    scenes: () => L.sv?.scenes,
    resize: () => L.sv?.resize(),
  });
}

/** @param {Local} L */
const assistOf = (L) => L.api?.root.dataset.assist ?? 'full';

/** @param {Local} L @param {Api} a */
function attach(L, a) {
  L.api = a;
  a.root.classList.add('mp-local');
  if (L.touchMode) {
    a.root.classList.add('mp-touch');
    const hud = /** @type {HTMLElement} */ (a.root.querySelector('.hud'));
    for (const [i, side] of /** @type {const} */ ([[0, 'l'], [1, 'r']])) {
      const d = document.createElement('div'); d.className = `mp-side ${side}`; d.innerHTML = panel(L, L.locals[i], i);
      hud.appendChild(d);
    }
  }
  if (L.split) {
    /** @type {(P: Runner, i: number) => string} */
    const pan = (P, i) => panel(L, P, i);
    L.sv = splitScreen(a, L.locals, { panel: pan, touch: L.touchMode });
  }
  follow(L);
}

/** @param {Local} L @param {KeyboardEvent} e */
function onKey(L, e) {
  if (e.code === 'KeyC') { if (e.type === 'keydown' && !e.repeat && !L.sv) cycleCam(L); return true; }
  const k = keyOwner(L, e.code);
  if (!k) return false;
  e.preventDefault();
  if (e.repeat) return true;
  const c = L.ctl[k.i], a = k.act;
  if (e.type === 'keydown') {
    if (isEffort(a)) L.held.set(e.code, 0);
    press(c, a);
  } else if (isEffort(a)) L.held.delete(e.code);
  else if (isSteer(a)) { if (ctrlOf(L.locals[k.i]).steer === DIR[a]) c.steer(0); }
  else if (a === 'surge') c.surge(false);
  else if (a === 'jump') c.jump(false);
  return true;
}

/** @param {Local} L @param {PointerEvent} e */
function pointer(L, e) {
  if (e.type === 'pointerdown') {
    const t = /** @type {Element} */ (e.target);
    if (t.closest('[data-mcam]')) { cycleCam(L); return true; }
    const vb = /** @type {HTMLElement | null} */ (t.closest('[data-sview]'));
    if (vb) { L.sv?.toggle(Number(vb.dataset.sview)); e.preventDefault(); return true; }
    const b = /** @type {HTMLElement | null} */ (t.closest('[data-mact]')); if (!b) return false;
    const i = Number(b.dataset.pi), act = String(b.dataset.mact);
    L.ptrs.set(e.pointerId, { i, act, b });
    try { b.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ } b.classList.add('on');
    press(L.ctl[i], act);
    e.preventDefault();
    return true;
  }
  const p = L.ptrs.get(e.pointerId); if (!p) return false;
  L.ptrs.delete(e.pointerId); p.b.classList.remove('on');
  if (isSteer(p.act)) L.ctl[p.i].steer(0);
  if (p.act === 'surge') L.ctl[p.i].surge(false);
  if (p.act === 'jump') L.ctl[p.i].jump(false);
  return true;
}

/** @param {Local} L @param {number} dt */
function frame(L, dt) {
  // held keys and buttons: the effort keeps moving while you hold it
  for (const [code, t] of L.held) {
    L.held.set(code, t + dt);
    const k = keyOwner(L, code); if (k && t > 0.3) L.ctl[k.i].effort(DIR[k.act] * RATE * dt);
  }
  for (const p of L.ptrs.values()) {
    if (isEffort(p.act) && (p.t = (p.t ?? 0) + dt) > 0.3) L.ctl[p.i].effort(DIR[p.act] * RATE * dt);
  }
  readPads(L, dt);
  follow(L);
  checkTurn(L);
}

/** @param {Local} L @param {number} i @param {string} assist @param {boolean} words */
function hudOne(L, i, assist, words) {
  const { race } = L, P = L.locals[i], el = /** @type {HTMLElement | null} */ (A(L).root.querySelector(`.mp-pl[data-pi="${i}"]`)); if (!el) return;
  /** @param {string} sel */
  const at = (sel) => /** @type {HTMLElement} */ (el.querySelector(sel));
  const g = gaugeOf(race, P), pos = (/** @type {number} */ x) => clamp((x - 0.7) / 0.7, 0, 1);
  /** (written only when it differs) @param {string} sel @param {string} v */
  const put = (sel, v) => { const e = at(sel); if (e.textContent !== v) setText(e, v); };
  const bars = barsOf(/** @type {HTMLElement} */ (el)), { tank } = bars;
  bars.set(pos(g.eff), pos(g.sus), clamp(g.gas, 0, 1));
  tank.classList.toggle('low', g.gas < 0.35); tank.classList.toggle('empty', g.gas < 0.08);
  const cue = jumpCue(race, P), was = `${pressed(P)}${cue ? ' jump' : ''}`;
  if (!words && !cue && el.dataset.was === was) return; // (the words ten times a second, or at a press: raceScreen.js hudTurn)
  el.dataset.was = was;
  put('.mp-place', ordinal(P.done ? P.place : P.curPlace));
  put('.mp-eff', effPct(g.eff));
  put('.mp-gas', Math.round(g.gas * 100) + '%');
  const m = L.msgs[i], jt = cue?.text ?? (tapSaid(race, P) || (rollSaid(race, P)?.text ?? '')); // (a jump to time comes first: sim/jumpTiming.js)
  const st = jt || (cutPress(race, P) ?? (m && m.until > performance.now() ? m.text : callSaid(race, P)?.text ?? shortStatus(race, P, assist))), se = at('.mp-st');
  if (se.dataset.t !== st) { se.dataset.t = st; setHtml(se, st ? statusHtml([`<span${/^\d+ short/.test(st) ? ' class="warn"' : ''}>${esc(st)}</span>`]) : ''); }
  el.classList.toggle('done', P.done);
  for (const b of el.querySelectorAll('[data-mact=follow]')) b.classList.toggle('on', ctrlOf(P).follow);
  groundButton(/** @type {HTMLElement} */ (el), cue, race, P);
  callButtons(/** @type {HTMLElement} */ (el), race, P);
  const dip = !P.done && race.D - P.s < DIP_M && P.dipAt == null;
  for (const b of el.querySelectorAll('[data-mact=surge]')) if (b.textContent !== (dip ? 'Dip' : 'Surge')) b.textContent = dip ? 'Dip' : 'Surge';
}

/** @param {Local} L */
function keysHtml(L) {
  const rows = L.touchMode
    ? [['P1', 'The buttons on the left.'], ['P2', 'The buttons on the right.'],
      ['Hold', 'Push or Ease to change your effort, an arrow to steer, Surge to surge. '
        + 'Near the line Surge turns into Dip.']]
    : [['P1', '↑ ↓ effort, ← → steer, Space to surge (and dip at the line), right Shift to follow, '
        + '/ for auto-pace.'],
      ['P2', 'W S effort, A D steer, left Shift to surge (and dip), Q to follow, E for auto-pace.']];
  const jumps = hasJumps(L.race);
  const pads = `Controllers: stick or d-pad for effort and steering, A to surge, X to follow, Y for auto-pace${jumps ? ', B to time a jump' : ''}, Start to pause.`;
  if (jumps) rows.push(['Jumps', L.touchMode ? 'Tap Jump as you reach one to time it, or leave it.' : 'P1 . and P2 R as you reach one to time it, or leave it.']);
  if (hasRolls(L.race)) rows.push(['Downhill', `${L.touchMode ? 'Hold Let go' : 'Hold P1 . or P2 R (B on a controller)'} to roll down a hill faster, and let up before your balance goes.`]);
  if (L.locals.some((P) => hasCalls(L.race, P))) rows.push(['Team', L.touchMode ? 'Team up and Team go call your teammates, twice a race.' : 'Call your teammates, twice a race: P1 , up to you and L go now; P2 T and G; controllers LB and RB.']);
  if (L.n > 2) rows.push(['P3 P4', pads]);
  if (L.split) rows.push(['V',
    'Every view from the side or from behind. Each view\'s own button turns just that one.']);
  else rows.push(['C', 'Camera: whoever of you is in front, or one of you.'], ['V', 'Side view or behind.']);
  rows.push(['P', 'Pause.']);
  return `<div class="keys">${rows.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join('')}</div>`;
}

/** @param {Race} race @param {Runner[]} locals */
function doneHtml(race, locals) {
  const rows = locals.map((P) => `<p class="mp-fin"><b style="background:${P.tag}">${esc(nameOf(P))}</b> \
<span class="lcd">${ordinal(P.place)}</span> <span class="lcd">${P.out ? `Out at cut ${P.out.cut.k}` : fmtTime(P.time)}</span>\
${P.place === 1 ? ' Won it.' : ''}</p>`);
  const out = race.runners.filter((r) => !r.done).length, home = locals.some((P) => !P.out);
  return `<div class="card done"><h3>${home ? 'Everyone\'s in' : 'You\'re all out'}</h3>${rows.join('')}<p>${race.cuts ? `${out} still running` : `${out} still out on the course`}.</p>
        <div class="btn-row"><button class="btn go" data-o="res">See results</button>\
<button class="btn" data-o="watch">Watch the rest</button></div></div>`;
}

// "you" lines are about one player: say whose. With a split screen they go to that
// player's panel instead, and the race's own lines stay on the shared ticker.
/** @param {Local} L @param {RaceEvent} ev */
function evText(L, ev) {
  if (ev.type !== 'player' || !ev.who) return ev.text;
  const r = L.locals.find((x) => x.ath.id === ev.who);
  if (r && L.sv) { L.msgs[L.locals.indexOf(r)] = { text: ev.text, until: performance.now() + 6000 }; return null; }
  return r ? `${nameOf(r)}: ${ev.text}` : ev.text;
}

/** @param {Local} L */
function cycleCam(L) {
  if (L.cam === 'lead') L.cam = 0;
  else L.cam = L.cam + 1 < L.n ? L.cam + 1 : 'lead';
  const b = A(L).root.querySelector('[data-mcam] b'); if (b) b.textContent = camLabel(L);
  follow(L);
}
// the camera follows the front player still running, or the one picked
/** @param {Local} L */
function follow(L) {
  const { api, locals } = L;
  if (!api || api.state.spectating) return;
  if (L.cam !== 'lead') { api.scene.follow = locals[L.cam]; return; }
  const run = locals.filter((P) => !P.done);
  api.scene.follow = (run.length ? run : locals).reduce((a, b) => (b.s > a.s ? b : a));
}
// controllers: player 3 on the first, player 4 on the second
/** @param {Gamepad} gp @returns {Pad} */
function padState(gp) {
  /** @param {number} k */
  const btn = (k) => !!gp.buttons.at(k)?.pressed;
  /** @param {number} k */
  const ax = (k) => gp.axes.at(k) ?? 0;
  return { up: btn(12) || ax(1) < -0.5, down: btn(13) || ax(1) > 0.5, left: btn(14) || ax(0) < -0.5,
    right: btn(15) || ax(0) > 0.5, surge: btn(0) || btn(7), follow: btn(2), auto: btn(3), jump: btn(1), callup: btn(4), callgo: btn(5), view: btn(8) };
}
/** let go of what was held when a card came up @param {Controls} c @param {Runner} P @param {Pad} now @param {Pad} prev */
function rest(c, P, now, prev) {
  if (ctrlOf(P).steer) c.steer(0);
  if (prev.surge && !now.surge) c.surge(false);
  if (prev.jump && !now.jump) c.jump(false);
}
/** @param {Local} L @param {number} dt */
function readPads(L, dt) {
  const list = gamepads(), race = list.length > 0 && racing(), on = race && L.padsOn;
  L.padsOn = race; // (from the second frame with no card up: the press that sent it away is still down in the first)
  for (let j = 0; j < list.length && 2 + j < L.n; j++) {
    const c = L.ctl[2 + j], prev = L.pads.at(j) ?? {}, now = padState(/** @type {Gamepad} */ (list[j]));
    // (a card is up: its buttons are what the pad is on, and one still held as it goes away isn't a move)
    if (!on) { rest(c, L.locals[2 + j], now, prev); L.pads[j] = now; continue; }
    padMove(c, L.locals[2 + j], now, prev, dt);
    if (now.surge !== !!prev.surge) c.surge(now.surge);
    if (now.follow && !prev.follow) c.follow();
    if (now.auto && !prev.auto) c.auto();
    if (now.jump !== !!prev.jump) c.jump(now.jump);
    if (now.callup && !prev.callup) c.call('up');
    if (now.callgo && !prev.callgo) c.call('go');
    if (now.view && !prev.view) L.sv?.toggle(2 + j); // Back (Select): this player's own view
    L.pads[j] = now;
  }
}
/** @param {Controls} c @param {Runner} P @param {Pad} now @param {Pad} prev @param {number} dt */
function padMove(c, P, now, prev, dt) {
  if (now.up) c.effort(prev.up ? RATE * dt : 0.005);
  if (now.down) c.effort(-(prev.down ? RATE * dt : 0.005));
  let st = 0;
  if (now.left) st = -1; else if (now.right) st = 1;
  if (st !== (ctrlOf(P).steer ?? 0)) c.steer(st);
}
// two people on one phone need it sideways: say so, and hold the race until it is
/** @param {Local} L */
function checkTurn(L) {
  const { api } = L;
  if (!L.touchMode || !api || api.state.ended) return;
  const narrow = window.innerWidth < 560, st = api.state;
  if (narrow && !L.turnNote) {
    L.turnNote = true; st.turnPaused = !st.paused; st.paused = true;
    const d = document.createElement('div'); d.className = 'mp-turn';
    d.innerHTML = '<p><b>Turn the phone sideways.</b> Two players need the width: one each side.</p>';
    api.root.appendChild(d);
  } else if (!narrow && L.turnNote) {
    L.turnNote = false; api.root.querySelector('.mp-turn')?.remove();
    if (st.turnPaused) st.paused = false;
  }
}
