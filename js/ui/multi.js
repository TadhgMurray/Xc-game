// Multiplayer on the race screen. runRace (raceScreen.js) takes an optional `multi` object of
// hooks; this file makes them:
//   localHooks(race, humans, { split }) two to four people on one screen: keys, controllers,
//                                       or the two halves of a touch screen; one picture, or
//                                       a view each (split: splitScreen.js)
//   netHooks(race, session, { host })   an online race: the host runs it and sends snapshots,
//                                       a guest shows them and sends its controls
// Hooks runRace calls: attach, consoleHtml, onKey, pointer, hud, frame, advance, localDone,
// doneHtml, evText, menu, onGo, canFinish, ended, spectate, cleanup.

import { $, $$, esc, clamp, lerp, fmtTime, ordinal, effPct } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { takeDial, DIP_M } from '../sim/race.js';
import { encodeSnap, decodeSnap, encodeInput, applyInput, readFlags, finOf, PER } from '../net/protocol.js';
import { statusHtml } from './facts.js';
import { splitScreen } from './splitScreen.js';

export function gamepads() { try { return [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected !== false); } catch { return []; } }
const touchDevice = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
const nameOf = (r) => r.pname || shortName(r.ath);

// --- what a player needs to see, shared by every console -----------------------------------
// The effort dial and the pacing arrow as a share of the race's reference pace (as playerHud)
function gaugeOf(race, P) {
  const ref = race.effortRef ? race.effortRef(P) : race.csNow(P), c = P.ctrl;
  const sus = race.sustainable(P) / ref;
  const eff = (c.surge ? P.ph.vmax : c.auto || c.follow || (!c.touched && P.s < 150) ? P.target : ref * c.effort) / ref;
  return { eff, sus, gas: P.w / P.ph.dprime };
}
// the one thing worth saying to this player right now, shortest first
function shortStatus(race, P, assist) {
  if (P.done) return `Finished ${ordinal(P.place)}, ${fmtTime(P.time)}`;
  if (P.fall) return 'Down, getting back up';
  if (P.bonk) return 'Blown up: ease off';
  if (assist !== 'none' && race.D - P.s < 25 && P.dipAt == null && race.runners.some((q) => q !== P && Math.abs(q.s - P.s) < 2.5)) return 'Close: dip at the line';
  if (assist === 'full' && race.kickFeasible(P) && race.legEnd(P) - P.s < 900 && !P.ctrl.surge) return 'Kick now';
  if (P.blocked) return 'Boxed in: move out';
  if (!P.ctrl.touched && P.s < 150) return 'Start sprint';
  const cs = race.csNow(P);
  if (assist !== 'none' && P.vEq > cs * 1.002) { const m = Math.round((P.w / (P.vEq - cs)) * P.v); if (m < race.D - P.s) return `Reserve gone in ${m >= 1000 ? (m / 1000).toFixed(1) + ' km' : m + ' m'}`; }
  if (P.ctrl.auto) return 'Auto-pace';
  if (P.ctrl.follow) return 'Following';
  if (P.draft) return 'Drafting';
  return '';
}

// --- two to four on one screen -----------------------------------------------------------
// Keys for players 1 and 2 (no key is shared); players 3 and 4 use controllers.
export const KEYMAPS = [
  { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], surge: ['Space', 'Enter', 'NumpadEnter'], follow: ['ShiftRight'], auto: ['Slash'] },
  { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], surge: ['ShiftLeft'], follow: ['KeyQ'], auto: ['KeyE'] },
];
const KEYHELP = [
  [['↑ ↓', 'effort'], ['← →', 'steer'], ['Space', 'surge, dip'], ['R Shift', 'follow'], ['/', 'auto']],
  [['W S', 'effort'], ['A D', 'steer'], ['L Shift', 'surge, dip'], ['Q', 'follow'], ['E', 'auto']],
  [['Stick', 'effort, steer'], ['A', 'surge, dip'], ['X', 'follow'], ['Y', 'auto']],
];
const RATE = 0.09; // effort per second while a key is held

// controls for one runner, used by every input: keys, buttons, controllers
function controls(race, P, assistOf) {
  const c = P.ctrl;
  const touch = () => { c.touched = true; };
  return {
    effort(d) { takeDial(race, P); c.effort = clamp(c.effort + d, 0.7, 1.4); },
    steer(dir) { if (c.steer === dir) return; c.steer = dir; if (!dir) P.lt = P.l; },
    surge(on) { touch(); c.surge = on; if (on && !P.done && race.D - P.s < DIP_M && P.dipAt == null) c.dip = true; },
    follow() { touch(); c.follow = !c.follow; c.auto = false; },
    auto() { if (assistOf() !== 'full') return; touch(); c.auto = !c.auto; c.follow = false; },
  };
}

export function localHooks(race, humans, { split = false } = {}) {
  const locals = race.humans.slice().sort((a, b) => +a.ath.id.slice(1) - +b.ath.id.slice(1));
  const n = locals.length, touchMode = touchDevice() && n === 2;
  let api = null, cam = 'lead', turnNote = false, sv = null; // sv: the split screen, while it's up
  const msgs = []; // split screen: a player's own race lines, shown in their panel for a few seconds
  const held = new Map(); // key code -> seconds held
  const assistOf = () => api?.root.dataset.assist || 'full';
  const ctl = locals.map((P) => controls(race, P, assistOf));
  const pads = []; // last frame's buttons, per controller
  const ptrs = new Map(); // pointerId -> { i, act }
  const keyOwner = (code) => { for (let i = 0; i < KEYMAPS.length && i < n; i++) for (const [act, codes] of Object.entries(KEYMAPS[i])) if (codes.includes(code)) return { i, act }; return null; };
  const panel = (P, i) => `<div class="mp-pl" data-pi="${i}" style="--tag:${P.tag}">
      <div class="mp-top"><b class="mp-tag">P${i + 1}</b><span class="mp-nm">${esc(nameOf(P))}</span><span class="mp-place num">—</span></div>
      <div class="mp-g"><div class="gauge"><div class="sus"></div><div class="mk"></div></div><span class="v num mp-eff">100%</span></div>
      <div class="mp-g"><div class="tank"><i></i></div><span class="v num mp-gas">100%</span></div>
      <div class="mp-st"></div>
      ${touchMode ? touchBtns(i) : `<div class="mp-keys">${(KEYHELP[i] || KEYHELP[2]).map(([k, w]) => `<span><kbd>${esc(k)}</kbd>${esc(w)}</span>`).join('')}</div>`}
    </div>`;
  const touchBtns = (i) => `<div class="mp-btns">
      <button class="cbtn" data-mact="up" data-pi="${i}">+ Push</button><button class="cbtn" data-mact="down" data-pi="${i}">− Ease</button>
      <button class="cbtn" data-mact="left" data-pi="${i}" aria-label="Steer left">◀</button><button class="cbtn" data-mact="right" data-pi="${i}" aria-label="Steer right">▶</button>
      <button class="cbtn surge" data-mact="surge" data-pi="${i}">Surge</button><button class="cbtn" data-mact="follow" data-pi="${i}">Follow</button>
    </div>`;
  const camLabel = () => (cam === 'lead' ? 'Front player' : nameOf(locals[cam]));
  race.localId = locals[0].ath.id; // before runRace reads race.player
  const H = {
    locals,
    attach(a) {
      api = a;
      a.root.classList.add('mp-local');
      if (touchMode) {
        a.root.classList.add('mp-touch');
        const hud = $('.hud', a.root);
        for (const [i, side] of [[0, 'l'], [1, 'r']]) {
          const d = document.createElement('div'); d.className = `mp-side ${side}`; d.innerHTML = panel(locals[i], i); hud.appendChild(d);
        }
      }
      if (split) sv = splitScreen(a, locals, { panel, touch: touchMode });
      follow();
    },
    consoleHtml() {
      if (split) return `<div class="ctrls mp-panels n${n}"></div>`; // the panels are in the views
      return `<div class="ctrls mp-panels n${n}">${touchMode ? '' : locals.map(panel).join('')}<div class="mp-cam"><button class="cbtn" data-mcam="1" title="Who the camera follows (C)">Camera: <b>${esc(camLabel())}</b></button></div></div>`;
    },
    onKey(e) {
      if (e.code === 'KeyC') { if (e.type === 'keydown' && !e.repeat && !sv) cycleCam(); return true; }
      const k = keyOwner(e.code);
      if (!k) return false;
      e.preventDefault();
      const down = e.type === 'keydown', c = ctl[k.i];
      if (e.repeat) return true;
      if (k.act === 'up' || k.act === 'down') { if (down) { held.set(e.code, 0); c.effort(k.act === 'up' ? 0.005 : -0.005); } else held.delete(e.code); }
      else if (k.act === 'left' || k.act === 'right') { if (down) c.steer(k.act === 'left' ? -1 : 1); else if (locals[k.i].ctrl.steer === (k.act === 'left' ? -1 : 1)) c.steer(0); }
      else if (k.act === 'surge') c.surge(down);
      else if (down) c[k.act]();
      return true;
    },
    pointer(e) {
      if (e.type === 'pointerdown') {
        const cb = e.target.closest('[data-mcam]'); if (cb) { cycleCam(); return true; }
        const vb = e.target.closest('[data-sview]'); if (vb) { sv?.toggle(+vb.dataset.sview); e.preventDefault(); return true; }
        const b = e.target.closest('[data-mact]'); if (!b) return false;
        const i = +b.dataset.pi, act = b.dataset.mact, c = ctl[i];
        ptrs.set(e.pointerId, { i, act, b });
        try { b.setPointerCapture?.(e.pointerId); } catch { /* not a live pointer */ } b.classList.add('on');
        if (act === 'up' || act === 'down') c.effort(act === 'up' ? 0.005 : -0.005);
        else if (act === 'left' || act === 'right') c.steer(act === 'left' ? -1 : 1);
        else if (act === 'surge') c.surge(true);
        else c[act]();
        e.preventDefault();
        return true;
      }
      const p = ptrs.get(e.pointerId); if (!p) return false;
      ptrs.delete(e.pointerId); p.b.classList.remove('on');
      if (p.act === 'left' || p.act === 'right') ctl[p.i].steer(0);
      if (p.act === 'surge') ctl[p.i].surge(false);
      return true;
    },
    frame(dt) {
      // held keys and buttons: the effort keeps moving while you hold it
      for (const [code, t] of held) { held.set(code, t + dt); const k = keyOwner(code); if (k && t > 0.3) ctl[k.i].effort((k.act === 'up' ? 1 : -1) * RATE * dt); }
      for (const p of ptrs.values()) if ((p.act === 'up' || p.act === 'down') && (p.t = (p.t || 0) + dt) > 0.3) ctl[p.i].effort((p.act === 'up' ? 1 : -1) * RATE * dt);
      readPads(dt);
      follow();
      checkTurn();
    },
    hud(dt) {
      const assist = assistOf();
      for (let i = 0; i < n; i++) {
        const P = locals[i], el = $(`.mp-pl[data-pi="${i}"]`, api.root); if (!el) continue;
        const g = gaugeOf(race, P), pos = (x) => clamp((x - 0.7) / 0.7, 0, 1) * 100 + '%';
        el.querySelector('.mp-place').textContent = P.done ? ordinal(P.place) : ordinal(P.curPlace);
        el.querySelector('.gauge .mk').style.left = pos(g.eff);
        el.querySelector('.gauge .sus').style.left = pos(g.sus);
        el.querySelector('.mp-eff').textContent = effPct(g.eff);
        const tank = el.querySelector('.tank');
        tank.querySelector('i').style.width = g.gas * 100 + '%';
        tank.classList.toggle('low', g.gas < 0.35); tank.classList.toggle('empty', g.gas < 0.08);
        el.querySelector('.mp-gas').textContent = Math.round(g.gas * 100) + '%';
        const m = msgs[i], st = m && m.until > performance.now() ? m.text : shortStatus(race, P, assist), se = el.querySelector('.mp-st');
        if (se.dataset.t !== st) { se.dataset.t = st; se.innerHTML = st ? statusHtml([`<span>${esc(st)}</span>`]) : ''; }
        el.classList.toggle('done', !!P.done);
        for (const b of el.querySelectorAll('[data-mact=follow]')) b.classList.toggle('on', !!P.ctrl.follow);
        for (const b of el.querySelectorAll('[data-mact=surge]')) b.textContent = !P.done && race.D - P.s < DIP_M && P.dipAt == null ? 'Dip' : 'Surge';
      }
      sv?.hud(dt);
    },
    keysHtml() {
      const rows = touchMode
        ? [['P1', 'The buttons on the left.'], ['P2', 'The buttons on the right.'], ['Hold', 'Push or Ease to change your effort, an arrow to steer, Surge to surge. Near the line Surge turns into Dip.']]
        : [['P1', '↑ ↓ effort, ← → steer, Space to surge (and dip at the line), right Shift to follow, / for auto-pace.'], ['P2', 'W S effort, A D steer, left Shift to surge (and dip), Q to follow, E for auto-pace.']];
      if (n > 2) rows.push(['P3 P4', 'Controllers: stick or d-pad for effort and steering, A to surge, X to follow, Y for auto-pace.']);
      if (split) rows.push(['V', 'Every view from the side or from behind. Each view\'s own button turns just that one.'], ['P', 'Pause.']);
      else rows.push(['C', 'Camera: whoever of you is in front, or one of you.'], ['V', 'Side view or behind.'], ['P', 'Pause.']);
      return `<div class="keys">${rows.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join('')}</div>`;
    },
    localDone: () => locals.every((P) => P.done),
    doneHtml() {
      const res = race.results(), W = res[0]?.r;
      return `<div class="card done"><h3>Everyone's in</h3>${locals.map((P) => `<p class="mp-fin"><b style="background:${P.tag}">${esc(nameOf(P))}</b> <span class="lcd">${ordinal(P.place)}</span> <span class="lcd">${fmtTime(P.time)}</span>${P === W ? ' Won it.' : ''}</p>`).join('')}<p>${race.runners.length - race.finishers.length} still out on the course.</p>
        <div class="btn-row"><button class="btn go" data-o="res">See results</button><button class="btn" data-o="watch">Watch the rest</button></div></div>`;
    },
    // "you" lines are about one player: say whose. With a split screen they go to that
    // player's panel instead, and the race's own lines stay on the shared ticker.
    evText(ev) {
      if (ev.type !== 'player' || !ev.who) return ev.text;
      const r = locals.find((x) => x.ath.id === ev.who);
      if (r && sv) { msgs[locals.indexOf(r)] = { text: ev.text, until: performance.now() + 6000 }; return null; }
      return r ? `${nameOf(r)}: ${ev.text}` : ev.text;
    },
    spectate() { sv?.remove(); sv = null; $$('.mp-side', api.root).forEach((x) => x.remove()); api.root.classList.remove('mp-touch'); },
    cleanup() { sv?.remove(); sv = null; api?.root.classList.remove('mp-local', 'mp-touch'); $$('.mp-side', api?.root).forEach((x) => x.remove()); },
  };
  // split screen: runRace draws (and warms up) the views through these, and V turns them all
  if (split) Object.assign(H, {
    draw: (dt) => (sv ? sv.draw(dt) : api.scene.frame(dt)),
    warmUp: () => (sv ? sv.warmUp() : api.scene.warmUp()),
    onView: (v) => sv?.setAll(v),
    resize: () => sv?.resize(),
  });
  function cycleCam() {
    cam = cam === 'lead' ? 0 : cam + 1 < n ? cam + 1 : 'lead';
    const b = $('[data-mcam] b', api.root); if (b) b.textContent = camLabel();
    follow();
  }
  // the camera follows the front player still running, or the one picked
  function follow() {
    if (!api || api.state.spectating) return;
    let f = cam === 'lead' ? null : locals[cam];
    if (!f) { const run = locals.filter((P) => !P.done); f = (run.length ? run : locals).reduce((a, b) => (b.s > a.s ? b : a)); }
    api.scene.follow = f;
  }
  // controllers: player 3 on the first, player 4 on the second
  function readPads(dt) {
    const list = gamepads();
    for (let j = 0; j < list.length && 2 + j < n; j++) {
      const gp = list[j], c = ctl[2 + j], P = locals[2 + j], prev = pads[j] || {};
      const btn = (k) => !!gp.buttons[k]?.pressed, ax = (k) => gp.axes[k] || 0;
      const now = { up: btn(12) || ax(1) < -0.5, down: btn(13) || ax(1) > 0.5, left: btn(14) || ax(0) < -0.5, right: btn(15) || ax(0) > 0.5, surge: btn(0) || btn(7), follow: btn(2), auto: btn(3), view: btn(8) };
      if (now.up) c.effort(prev.up ? RATE * dt : 0.005);
      if (now.down) c.effort(-(prev.down ? RATE * dt : 0.005));
      const st = now.left ? -1 : now.right ? 1 : 0;
      if (st !== (P.ctrl.steer || 0)) c.steer(st);
      if (now.surge !== !!prev.surge) c.surge(now.surge);
      if (now.follow && !prev.follow) c.follow();
      if (now.auto && !prev.auto) c.auto();
      if (now.view && !prev.view) sv?.toggle(2 + j); // Back (Select): this player's own view
      pads[j] = now;
    }
  }
  // two people on one phone need it sideways: say so, and hold the race until it is
  function checkTurn() {
    if (!touchMode || !api || api.state.ended) return;
    const narrow = window.innerWidth < 560;
    if (narrow && !turnNote) {
      turnNote = true; api.state.turnPaused = !api.state.paused; api.state.paused = true;
      const d = document.createElement('div'); d.className = 'mp-turn'; d.innerHTML = '<p><b>Turn the phone sideways.</b> Two players need the width: one each side.</p>'; api.root.appendChild(d);
    } else if (!narrow && turnNote) {
      turnNote = false; $('.mp-turn', api.root)?.remove();
      if (api.state.turnPaused) api.state.paused = false;
    }
  }
  return H;
}

// --- online ----------------------------------------------------------------------------------
const SNAP_MS = 100, INPUT_MS = 100, DELAY = 0.22; // guests show the race this far (wall seconds) behind the host
// Waits on the race screen, each with a way out:
// AUTO_GO_S: the host's start sheet goes to the line by itself after this long, so nobody waits
//   on a host who has wandered off. START_SLOW_MS / START_GIVEUP_MS: a guest who has had no word
//   of the race this long is told so, and then the race is called off for them.
// LAG_MS / LAG_GIVEUP_MS: a guest whose race has stopped arriving (the host is still there,
//   or the lobby would have said) sees a note, and in the end the race is called off for them.
// BG_MS: a host's race keeps going on a timer when the browser stops drawing frames (a tab in
//   the background), so the guests' race never stops because the host switched tabs.
export const AUTO_GO_S = 30, START_SLOW_MS = 45000, START_GIVEUP_MS = 120000, LAG_MS = 4000, LAG_GIVEUP_MS = 60000, BG_MS = 250;
// a repeating timer that never keeps a test (node) running on its own
const every = (fn, ms) => { const h = setInterval(fn, ms); h?.unref?.(); return h; };

// onLobby: where "Back to the lobby" goes when the race is called off and the lobby carries
// on (the next player took it over). Without it, the only way on is onLeave.
export function netHooks(race, session, { host, onLeave, onLobby = null, outLabel = 'Back to the menu' }) {
  const me = race.humans.find((r) => r.pid === session.pid) || null;
  const rid = session.lobby.rid;
  let api = null, acc = 0, q = 0, fast = false;
  const offs = [], timers = [];
  if (me) race.localId = me.ath.id; // before runRace reads race.player
  const leave = () => { api.cleanup(); onLeave?.(); };
  const H = {
    attach(a) {
      api = a;
      a.root.classList.add('mp-net', host ? 'mp-host' : 'mp-guest');
      a.setSpeed(2, false);
      host ? attachHost() : attachGuest();
      // the race doesn't pause online: the button opens the sheet with Leave on it
      const pb = a.root.querySelector?.('#h-pause'); if (pb) { pb.textContent = 'Leave'; pb.title = 'Leave the race (Esc)'; }
    },
    onKey(e) { return /^Digit[1-6]$/.test(e.code); }, // one speed for everyone
    keysHtml() {
      const rows = [['↑ ↓', 'Push or ease your effort.'], ['Space', 'Hold to surge. Near the line it\'s the dip.'], ['F', 'Follow the runner ahead.'], ['A', 'Auto-pace (full assists only).'], ['← →', 'Hold to steer.'], ['V', 'Side view or behind.'], ['Esc', 'Leave the race. It doesn\'t pause: the others are still running.']];
      return `<div class="keys">${rows.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join('')}</div>`;
    },
    evText(ev) {
      if (ev.type === 'player' && ev.who && ev.who !== race.localId) return null; // someone else's "you"
      if (ev.net && (ev.type === 'weather' || ev.type === 'info')) return null; // a guest says its own weather and opening lines
      return ev.text;
    },
    menu() {
      const ov = api.overlay(`<div class="card done"><h3>Online race</h3><p>The race doesn't stop: it keeps going for everyone while this is open.${host ? ' If you leave, the race ends for everyone.' : ''}</p>
        <div class="btn-row"><button class="btn go" data-o="back">Back to the race</button><button class="btn ghost" data-o="leave">Leave the race</button></div></div>`);
      ov.style.background = 'rgba(6,7,6,.35)';
      ov.onclick = (e) => {
        const o = e.target.closest('[data-o]')?.dataset.o;
        if (o === 'back') api.closeOverlay();
        if (o === 'leave') leave();
      };
    },
    cleanup() {
      for (const f of offs) f(); offs.length = 0;
      for (const t of timers) clearInterval(t); timers.length = 0;
      api?.root.querySelector?.('.mp-lag')?.remove();
      api?.root.classList.remove('mp-net', 'mp-host', 'mp-guest');
    },
  };

  // -- the host: run the race, send it out, take the guests' controls
  function attachHost() {
    const byPid = new Map(race.humans.map((r) => [r.pid, r]));
    const seq = new WeakMap(); let nextSeq = 1;
    offs.push(session.on('input', (pid, inp) => { const r = byPid.get(pid); if (r && r !== me && inp.rid === rid) applyInput(race, r, inp); }));
    offs.push(session.on('gone', (pid) => {
      const r = byPid.get(pid); if (!r || r.done) return;
      Object.assign(r.ctrl, { auto: true, follow: false, surge: false, steer: 0, touched: true });
      race.log(`${nameOf(r)} has dropped out. Auto-pace runs for them now.`, 'net', r);
    }));
    offs.push(session.on('back', (pid) => { const r = byPid.get(pid); if (r && !r.done) race.log(`${nameOf(r)} is back.`, 'net', r); }));
    let rafAt = performance.now(), bgAt = rafAt, goLeft = AUTO_GO_S;
    H.frame = (dt) => { rafAt = performance.now(); send(dt); };
    // the browser has stopped drawing frames (the tab is in the background): run the race here
    timers.push(every(() => {
      const now = performance.now(), from = Math.max(bgAt, rafAt); bgAt = now;
      const st = api.state;
      if (now - rafAt < 400 || st.ended) return;
      const wall = Math.min(2, (now - from) / 1000);
      if (!st.paused && !race.done) { const simDt = wall * st.speed, n = Math.max(1, Math.ceil(simDt / 0.1)); for (let i = 0; i < n && !race.done; i++) race.step(simDt / n); }
      send(wall);
      if (race.done) api.end();
    }, BG_MS));
    // the start sheet goes to the line by itself, so the guests never wait on it for long
    timers.push(every(() => {
      const b = $('.overlay [data-o=go]', api.root);
      if (!b) { goLeft = -1; return; }
      if (goLeft < 0) return;
      if (--goLeft <= 0) { goLeft = -1; b.click(); } else b.textContent = `To the line (${goLeft})`;
    }, 1000));
    function send(dt) {
      acc += dt * 1000;
      // when every player is home, the rest of the field comes in faster
      if (!fast && race.humans.every((r) => r.done) && !race.done) fast = true;
      const want = fast ? 8 : 2; // one speed for everyone (watching the rest would change it)
      if (api.state.speed !== want) api.setSpeed(want, false);
      if (acc < SNAP_MS) return;
      acc = 0; q++;
      const evs = race.events.slice(-6).map((e) => { if (!seq.has(e)) seq.set(e, nextSeq++); return [seq.get(e), Math.round(e.t * 1000), e.type, e.who || '', e.text]; });
      const fin = q % 5 === 0 ? finOf(race) : finOf({ finishers: race.finishers.filter((r) => r.time > race.t - 4) });
      const st = api.state;
      session.sendSnap(encodeSnap(race, { rid, q, cd: st.countdown || 0, sp: st.paused || st.countdown ? 0 : st.speed, fin, ev: evs }));
      if (q % 10 === 0) { const pb = $('#h-pause', api.root); if (pb && pb.textContent !== 'Leave') pb.textContent = 'Leave'; } // the countdown sets it back
    }
    H.canFinish = () => {
      const left = race.humans.filter((r) => !r.done).length;
      if (left) api.app.toast(left === 1 ? 'One player is still running.' : `${left} players are still running.`);
      return !left;
    };
    H.doneHtml = () => {
      const left = race.humans.filter((r) => !r.done && r !== me);
      if (!left.length || !me) return null;
      return `<div class="card done"><h3><span class="lcd">${ordinal(me.place)}</span> <span class="lcd">${fmtTime(me.time)}</span></h3><p>Waiting for ${left.map((r) => esc(nameOf(r))).join(', ')}. Results come up when every player is in.</p>
        <div class="btn-row"><button class="btn go" data-o="watch">Watch the rest</button></div></div>`;
    };
    H.ended = () => session.finish(finOf(race));
  }

  // -- a guest: the host's race as it arrives, a little behind, smoothed
  function attachGuest() {
    const n = race.runners.length, buf = [], fin = new Map();
    let lastQ = -1, playT = null, started = false, inAcc = 0, inQuiet = 0, inRepeat = 0, lastInput = '', applied = null, effortSet = false, dipSends = 0, lastSeq = 0, passK = new Int32Array(n).fill(-1), gone = false;
    const st = api.state, t0 = performance.now();
    let snapAt = 0;
    st.paused = true;
    offs.push(session.on('snap', (m) => {
      const s = decodeSnap(m, n);
      if (!s || s.rid !== rid || s.q <= lastQ) return;
      lastQ = s.q; s.at = snapAt = performance.now();
      buf.push(s); if (buf.length > 40) buf.shift();
      if (s.f) for (let i = 0; i < s.f.length; i += 3) fin.set(s.f[i], { time: s.f[i + 1] / 1000, place: s.f[i + 2] });
      for (const e of s.ev) if (e.seq > lastSeq) { lastSeq = e.seq; race.events.push({ t: e.t, text: e.text, type: e.type, who: e.who, net: true }); if (race.events.length > 200) race.events.shift(); }
      if (me) { const h = s.h.find((x) => x.idx === me.idx); if (h) { me.target = h.target; me.contact = h.contact; me.bonks = h.bonks; if (h.touched) me.ctrl.touched = true; if (me.ctrl.dialSet) effortSet = true; /* moved by takeDial here: a snapshot mustn't undo it */ if (!effortSet) { me.ctrl.effort = h.effort; applied = h.effort; } } }
    }));
    // the result: every time and place, once the host has it
    offs.push(session.on('lobby', (L) => {
      if (race.done || gone || (L.rid === rid && L.ph === 'race')) return;
      if (L.rid === rid && L.res) { for (let i = 0; i < L.res.fin.length; i += 3) fin.set(L.res.fin[i], { time: L.res.fin[i + 1] / 1000, place: L.res.fin[i + 2] }); finishAll(); }
      // the lobby has moved on without this race's results (they were lost, or the race was
      // called off): it's over here too
      if (!race.done && (L.rid !== rid || !L.res)) called('The race is over', 'The host\'s game has moved on from this race. Here\'s how it stood.', true);
    }));
    offs.push(session.on('hostGone', (why) => (why === 'offline' ? called('Connection lost', started ? 'The connection to the race didn\'t come back, so it\'s over here. Here\'s how it stood.' : 'The connection to the race didn\'t come back.', false) : hostLeft(false))));
    offs.push(session.on('handoff', () => hostLeft(true)));
    // waits: the start, and a race that has stopped arriving
    timers.push(every(() => {
      if (gone || race.done || st.ended) return;
      const now = performance.now();
      if (!started) {
        const w = $('#mp-wait-t', api.root);
        if (now - t0 > START_GIVEUP_MS) called('No start', 'The race never got going, so it\'s off.', true);
        else if (w && now - t0 > START_SLOW_MS) w.textContent = 'The host hasn\'t started yet. You can wait, or leave.';
        return;
      }
      const quiet = now - snapAt;
      if (quiet > LAG_GIVEUP_MS) { called('The race stopped', 'Nothing has come from the host\'s race for a minute, so it\'s over here. Here\'s how it stood.', true); return; }
      let lag = $('.mp-lag', api.root);
      if (quiet > LAG_MS) {
        if (!lag) { lag = document.createElement('div'); lag.className = 'mp-lag'; lag.innerHTML = '<span></span><button class="cbtn" data-lag="leave">Leave</button>'; api.root.appendChild(lag); lag.onclick = (e) => { if (e.target.closest('[data-lag]')) leave(); }; }
        lag.firstChild.textContent = `Waiting for the host's race: nothing for ${Math.round(quiet / 1000)} s.`;
      } else lag?.remove();
    }, 1000));
    // a tab put away lets go of surge and steering, so the runner isn't left holding them
    const onVis = () => {
      if (!document.hidden || !me || me.done) return;
      Object.assign(me.ctrl, { surge: false, steer: 0, dip: false });
      const m = encodeInput(rid, { ...me.ctrl, effortSet }); session.sendInput(m); session.sendInput(m); lastInput = JSON.stringify(m);
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVis);
      offs.push(() => document.removeEventListener('visibilitychange', onVis));
    }
    H.onGo = () => {
      api.closeOverlay();
      if (!started) waiting();
      return true;
    };
    H.canFinish = () => { api.app.toast('The race ends when the host\'s race ends.'); return false; };
    H.doneHtml = () => me && `<div class="card done"><h3><span class="lcd">${ordinal(me.place)}</span> <span class="lcd">${fmtTime(me.time)}</span></h3><p>Results come up when the race is over.</p>
        <div class="btn-row"><button class="btn go" data-o="watch">Watch the rest</button></div></div>`;
    H.advance = (dt) => {
      if (gone) return;
      sendInput(dt);
      if (!buf.length) return;
      const L = buf[buf.length - 1], now = performance.now(), rate = L.sp;
      // countdown and start
      if (L.cd > 0 && !started) {
        let cd = $('.countdown', api.root);
        if (!cd) { const ov = api.overlay('<div class="countdown"></div>'); ov.style.background = 'transparent'; cd = $('.countdown', api.root); }
        cd.textContent = L.cd;
      }
      if (!started && L.t > 0) { started = true; api.closeOverlay(); st.paused = false; }
      if (rate && rate !== st.speed) api.setSpeed(rate, false);
      // play back a little behind the newest snapshot, so there is always one to head for
      const hostNow = L.t + (rate * (now - L.at)) / 1000, target = hostNow - rate * DELAY;
      if (playT == null || Math.abs(target - playT) > Math.max(2, rate * 1.5)) playT = target;
      else playT += dt * rate + (target - playT) * Math.min(1, dt * 1.5);
      playT = clamp(playT, buf[0].t, L.t + rate * 0.6);
      let a = buf[0], b = null;
      for (const s of buf) { if (s.t <= playT) a = s; else { b = s; break; } }
      while (buf.length > 2 && buf[1].t < a.t) buf.shift();
      const u = b && b.t > a.t ? (playT - a.t) / (b.t - a.t) : 0, ex = b ? 0 : Math.min(0.6, Math.max(0, playT - a.t));
      place(a, b, u, ex);
      if (rate) race.weather?.step(dt * rate);
    };
    function place(a, b, u, ex) {
      const prevT = race.t;
      race.t = Math.max(race.t, playT);
      const S = race.steeple;
      for (const x of race.runners) {
        const k = x.idx * PER, src = b && u > 0.5 ? b : a, s0 = x.s;
        x.s = b ? lerp(a.r[k], b.r[k], u) : a.r[k] + a.r[k + 2] * ex;
        x.l = b ? lerp(a.r[k + 1], b.r[k + 1], u) : a.r[k + 1];
        // the ground churns under the runners here too, so the mud drawn and the calls on it match the host's
        if (x.s > s0 && x.s - s0 < 60) race.track.churn(s0, x.s, x.l - race.track.widthAt(x.s) / 2);
        x.v = b ? lerp(a.r[k + 2], b.r[k + 2], u) : a.r[k + 2];
        x.w = src.r[k + 3] * x.ph.dprime;
        const f = readFlags(src.r[k + 4]);
        x.bonk = f.bonk; x.blocked = f.blocked; x.draft = f.draft; x.lean = f.lean;
        if (f.lean > 0 && x.dipAt == null) x.dipAt = x.s;
        if (f.fall && !x.fall) x.fall = { t0: race.t, dur: 2.6, side: f.side };
        else if (!f.fall && x.fall) x.fall = null;
        if (S) { let j = 0; while (j < S.jumps.length && S.jumps[j].at + 4.5 < x.s) j++; x.nj = j; }
        const F = fin.get(x.idx);
        if (F && !x.done && race.t >= F.time - 0.05) { x.done = true; x.time = F.time; x.place = F.place; race.finishers.push(x); race.finishers.sort((p, q) => p.place - q.place); }
      }
      if (me) me.vEq = me.v * race.track.cost(Math.max(0, me.s), me.ph, me.l - race.track.widthAt(Math.max(0, me.s)) / 2) * (me.draft ? race.track.draftK[race.track.idx(Math.max(0, me.s))] : 1);
      // the bookkeeping the race does as it runs: order, places, splits, time gaps
      const o = race.order;
      for (let i = 1; i < o.length; i++) { const x = o[i]; let j = i - 1; while (j >= 0 && o[j].s < x.s) { o[j + 1] = o[j]; j--; } o[j + 1] = x; }
      for (let i = 0; i < o.length; i++) {
        const x = o[i];
        if (!x.done) x.curPlace = i + 1;
        while (x.splits.length < race.splitAt.length && x.s >= race.splitAt[x.splits.length]) { x.splits.push(race.t); x.kmPlace.push(i + 1); }
        const pk = Math.min(race.passT.length - 1, Math.floor(Math.max(0, x.s) / 5));
        for (let m = passK[x.idx] + 1; m <= pk; m++) if (race.passT[m] < 0) race.passT[m] = prevT + (race.t - prevT) * ((m - passK[x.idx]) / Math.max(1, pk - passK[x.idx]));
        if (pk > passK[x.idx]) passK[x.idx] = pk;
      }
    }
    function finishAll() {
      for (const x of race.runners) { const F = fin.get(x.idx); if (F && !x.done) { x.done = true; x.time = F.time; x.place = F.place; race.finishers.push(x); } }
      race.finishers.sort((p, q) => p.place - q.place);
      if (race.finishers.length === race.runners.length) race.done = true;
    }
    // the guest's controls: checked ten times a second, sent when they change (twice, as a
    // message can be lost) and otherwise every half second, so a full room stays light
    function sendInput(dt) {
      if (!me) return;
      inAcc += dt * 1000; inQuiet += dt * 1000;
      if (inAcc < INPUT_MS) return;
      inAcc = 0;
      const c = me.ctrl;
      if (applied != null && c.effort !== applied) effortSet = true; // they've moved the dial themselves
      if (c.dip && ++dipSends > 5) { c.dip = false; dipSends = 0; }
      const m = encodeInput(rid, { ...c, effortSet }), key = JSON.stringify(m);
      if (key !== lastInput) { lastInput = key; inRepeat = 1; } else if (inRepeat > 0) inRepeat--; else if (inQuiet < 500) return;
      inQuiet = 0;
      session.sendInput(m);
    }
    function waiting() {
      if (started || gone || $('.countdown', api.root)) return;
      const ov = api.overlay('<div class="card done mp-wait"><h3>Ready</h3><p id="mp-wait-t">Waiting for the host to start the race.</p><div class="btn-row"><button class="btn ghost" data-o="leave">Leave</button></div></div>');
      ov.style.background = 'rgba(6,7,6,.25)';
      ov.onclick = (e) => { if (e.target.closest('[data-o=leave]')) leave(); };
    }
    // the host has gone: the race is over, with the standings as they were. If the lobby
    // carries on under the next player, the way on is back to it.
    function hostLeft(lobbyOn) {
      called('The host has left', started ? 'The race is over: there\'s nobody to run it. Here\'s how it stood.' : 'The race hadn\'t started.', lobbyOn);
    }
    function called(title, line, lobbyOn) {
      if (race.done || gone) return;
      gone = true;
      const list = race.standings(), shown = started ? list.slice(0, 8) : [];
      if (started) for (const r of race.humans) if (!shown.includes(r)) shown.push(r);
      shown.sort((p, q) => list.indexOf(p) - list.indexOf(q));
      api.cleanup();
      const back = lobbyOn && onLobby;
      const ov = api.overlay(`<div class="card sheetc"><div class="st-head"><h3>${esc(title)}</h3></div>
        <div class="st-body"><div><p>${esc(line)}</p>
        ${shown.length ? `<table class="startlist"><tbody>${shown.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${list.indexOf(r) + 1}</td><td>${esc(r.isPlayer ? nameOf(r) : shortName(r.ath))}</td><td class="tm">${esc(r.team?.short || '')}</td><td>${r.done ? fmtTime(r.time) : race.course.track ? `${Math.max(0, Math.round(race.D - r.s))} m to go` : (race.course.country === 'USA' ? `${((race.D - r.s) / 1609.344).toFixed(2)} mi to go` : `${((race.D - r.s) / 1000).toFixed(2)} km to go`)}</td></tr>`).join('')}</tbody></table>` : ''}</div></div>
        <div class="st-foot">${back ? '<button class="btn go" data-o="lobby">Back to the lobby</button><button class="btn ghost" data-o="out">Leave</button>' : `<button class="btn go" data-o="out">${esc(outLabel)}</button>`}</div></div>`);
      ov.style.background = '';
      ov.onclick = (e) => { const o = e.target.closest('[data-o]')?.dataset.o; if (o === 'out') onLeave?.(); else if (o === 'lobby') onLobby(); };
    }
  }
  return H;
}
