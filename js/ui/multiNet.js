// An online race on the race screen (see multi.js): the host runs it and sends snapshots, a
// guest shows them and sends its controls.

import { esc, clamp, lerp, fmtTime, ordinal } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { or } from './pageKit.js';
import {
  createSnapState, decodeSnapDelta, encodeSnapDelta, encodeInput, applyInput, readFlags, finOf, PER,
  LOCKSTEP_DT, raceChecksum, encodeLockstepFrame, decodeLockstepFrame,
} from '../net/protocol.js';
import { holdCtrls, hostLockStep, lockStep } from '../net/lockstep.js';

/**
 * The parts of a runner and a race these hooks read and move (js/sim/race.js).
 * @typedef {{ effort: number, steer?: number, surge: boolean, follow: boolean, auto: boolean, touched?: boolean,
 *   dip?: boolean, dialSet?: boolean }} Ctrl
 * @typedef {{ t0: number, dur: number, side: number }} Fall
 * @typedef {{ ath: { id: string, first: string, last: string, mono?: boolean }, pname?: string, pid?: string, idx: number, tag: string, ctrl: Ctrl,
 *   isPlayer?: boolean, s: number, l: number, lt: number, v: number, w: number, vEq: number, target: number,
 *   contact: number, bonks: number,
 *   ph: { vmax: number, dprime: number }, done: boolean, place: number, curPlace: number, time: number,
 *   fall: Fall | null, bonk: boolean, blocked: boolean, draft: boolean, lean: number, dipAt: number | null, nj: number,
 *   splits: number[], kmPlace: number[], team?: { short?: string } }} Runner
 * @typedef {import('../sim/types.js').LogEvent} RaceEvent
 * @typedef {{ churn(a: number, b: number, l: number): void, widthAt(s: number): number, idx(s: number): number,
 *   cost(s: number, ph: Runner['ph'], l: number): number, draftK: number[] }} Track
 * @typedef {{ humans: Runner[], runners: Runner[], finishers: Runner[], order: Runner[], events: RaceEvent[],
 *   t: number, D: number, done: boolean, localId: string, track: Track, steeple?: { jumps: { at: number }[] } | null,
 *   splitAt: number[], passT: number[], weather?: { step(dt: number): void },
 *   course: { track?: boolean, country?: string },
 *   step(dt: number): void, log(text: string, type: import('../sim/types.js').LogType, r: Runner): void, standings(): Runner[],
 *   defaultEffort(r: Runner): number }} NetRace
 * @typedef {{ spectating?: boolean, ended?: boolean, paused?: boolean, turnPaused?: boolean, speed: number,
 *   countdown?: number }} RaceState
 * @typedef {{ classList: DOMTokenList, appendChild(n: Node): Node,
 *   querySelector?: (sel: string) => HTMLElement | null }} Root a test hands in a bare root
 * @typedef {{ root: Root, state: RaceState, app: { toast(s: string): void }, setSpeed(v: number, b: boolean): void,
 *   overlay(html: string): HTMLElement, closeOverlay(): void, end(): void, cleanup(): void }} Api
 */

/** @param {{ pname?: string, ath: { first: string, last: string, mono?: boolean } }} r */
export const nameOf = (r) => or(r.pname, shortName(r.ath));

const SNAP_MS = 200, INPUT_MS = 100, DELAY = 0.25; // guests show the race this far (wall seconds) behind the host
// Waits on the race screen, each with a way out:
// AUTO_GO_S: the host's start sheet goes to the line by itself after this long, so nobody waits
//   on a host who has wandered off. START_SLOW_MS / START_GIVEUP_MS: a guest who has had no word
//   of the race this long is told so, and then the race is called off for them.
// LAG_MS / LAG_GIVEUP_MS: a guest whose race has stopped arriving (the host is still there,
//   or the lobby would have said) sees a note, and in the end the race is called off for them.
// BG_MS: a host's race keeps going on a timer when the browser stops drawing frames (a tab in
//   the background), so the guests' race never stops because the host switched tabs.
export const AUTO_GO_S = 30, START_SLOW_MS = 45000, START_GIVEUP_MS = 120000;
export const LAG_MS = 4000, LAG_GIVEUP_MS = 60000, BG_MS = 250;
/** a repeating timer that never keeps a test (node) running on its own @param {() => void} fn @param {number} ms */
const every = (fn, ms) => {
  const h = setInterval(fn, ms);
  /** @type {{ unref?: () => void }} */ (/** @type {unknown} */ (h)).unref?.(); // a number in a browser
  return h;
};

/**
 * @typedef {{ pid: string, lobby: { rid: number }, on(ev: string, f: (...a: never[]) => void): () => void,
 *   sendSnap(m: unknown): void, sendInput(m: unknown): void, finish(f: unknown): void }} Sess
 * @typedef {{ host: boolean, onLeave?: () => void, onLobby?: (() => void) | null, outLabel?: string }} NetOpts
 * @typedef {{ attach(a: Api): void, onKey(e: KeyboardEvent): boolean, keysHtml(): string,
 *   evText(ev: RaceEvent): string | null, menu(): void, cleanup(): void, frame?: (dt: number) => void,
 *   canFinish?: () => boolean, doneHtml?: () => string | null, ended?: () => void, onGo?: () => boolean,
 *   advance?: (dt: number) => void }} NetHooks
 * @typedef {{ race: NetRace, S: Sess, host: boolean, onLeave?: () => void, onLobby: (() => void) | null,
 *   outLabel: string, me: Runner | null, rid: number, held: import('../net/lockstep.js').Held[], api: Api | null, offs: (() => void)[],
 *   timers: ReturnType<typeof setInterval>[], H: NetHooks }} Net
 */

/** @param {{ done: boolean }} race whether it's over, read fresh (a step can end it) */
const over = (race) => race.done;
/** @param {Net} N */
const A = (N) => /** @type {Api} */ (N.api);
/** @param {Api} api @param {string} sel */
const find = (api, sel) => api.root.querySelector?.(sel) ?? null;
/** @param {Net} N */
const leave = (N) => { A(N).cleanup(); N.onLeave?.(); };
/** @param {Runner} me @param {string} p */
const meCard = (me, p) => `<div class="card done"><h3><span class="lcd">${ordinal(me.place)}</span> \
<span class="lcd">${fmtTime(me.time)}</span></h3><p>${p}</p>
        <div class="btn-row"><button class="btn go" data-o="watch">Watch the rest</button></div></div>`;
const KEYS = [['↑ ↓', 'Push or ease your effort.'], ['Space', 'Hold to surge. Near the line it\'s the dip.'],
  ['F', 'Follow the runner ahead.'], ['A', 'Auto-pace (full assists only).'], ['← →', 'Hold to steer.'],
  ['V', 'Side view or behind.'], ['Esc', 'Leave the race. It doesn\'t pause: the others are still running.']];

// onLobby: where "Back to the lobby" goes when the race is called off and the lobby carries
// on (the next player took it over). Without it, the only way on is onLeave.
/** @param {object} raceIn @param {object} session @param {NetOpts} opts @returns {NetHooks} */
export function netHooks(raceIn, session, { host, onLeave, onLobby = null, outLabel = 'Back to the menu' }) {
  const race = /** @type {NetRace} */ (raceIn), S = /** @type {Sess} */ (session);
  const me = race.humans.find((r) => r.pid === S.pid) ?? null;
  /** @type {Net} */
  const N = { race, S, host, onLeave, onLobby, outLabel, me, rid: S.lobby.rid, held: holdCtrls(/** @type {any} */ (race)), api: null, offs: [], timers: [],
    H: /** @type {NetHooks} */ ({}) };
  if (me) race.localId = me.ath.id; // before runRace reads race.player
  Object.assign(N.H, {
    /** @param {Api} a */
    attach(a) {
      N.api = a;
      a.root.classList.add('mp-net', host ? 'mp-host' : 'mp-guest');
      a.setSpeed(2, false);
      if (host) attachHost(N); else attachGuest(N);
      // the race doesn't pause online: the button opens the sheet with Leave on it
      const pb = find(a, '#h-pause'); if (pb) { pb.textContent = 'Leave'; pb.title = 'Leave the race (Esc)'; }
    },
    /** @param {KeyboardEvent} e */
    onKey: (e) => /^Digit[1-6]$/.test(e.code), // one speed for everyone
    keysHtml: () => `<div class="keys">${KEYS.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join('')}</div>`,
    /** @param {RaceEvent} ev */
    evText(ev) {
      if (ev.type === 'player' && ev.who && ev.who !== race.localId) return null; // someone else's "you"
      // a guest says its own weather and opening lines
      if (ev.net && (ev.type === 'weather' || ev.type === 'info')) return null;
      return ev.text;
    },
    menu: () => menu(N),
    cleanup() {
      for (const f of N.offs) f(); N.offs.length = 0;
      for (const t of N.timers) clearInterval(t); N.timers.length = 0;
      if (N.api) find(N.api, '.mp-lag')?.remove();
      N.api?.root.classList.remove('mp-net', 'mp-host', 'mp-guest');
    },
  });
  return N.H;
}

/** @param {Net} N */
function menu(N) {
  const api = A(N);
  const ov = api.overlay(`<div class="card done"><h3>Online race</h3><p>The race doesn't stop: it keeps going \
for everyone while this is open.${N.host ? ' If you leave, the race ends for everyone.' : ''}</p>
        <div class="btn-row"><button class="btn go" data-o="back">Back to the race</button><button class="btn ghost" \
data-o="leave">Leave the race</button></div></div>`);
  ov.style.background = 'rgba(6,7,6,.35)';
  ov.onclick = (e) => {
    const o = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-o]'))?.dataset.o;
    if (o === 'back') api.closeOverlay();
    if (o === 'leave') leave(N);
  };
}

// -- the host: run the race in deterministic fixed steps, broadcast tiny lockstep frames (~55 B/s)
/** @typedef {import('../net/protocol.js').LockChange} LockChange */
/**
 * The host's sending state. Snapshots go out only while a guest asks for them (one whose own
 * race has drifted from the host's, or who joined late): snapUntil, with a keyframe for each
 * newcomer (askedAt: when each guest last asked).
 * @typedef {{ acc: number, simAcc: number, tick: number, q: number, fast: boolean,
 *   lastCtrl: Map<number, string>, changes: LockChange[], snapUntil: number, keyNext: boolean,
 *   askedAt: Map<string, number>, snap: import('../net/protocol.js').SnapState,
 *   seq: WeakMap<object, number>, nextSeq: number, cdSent: number, spSent: number, lastFrameTick: number }} Out */
/** @param {Net} N @param {Out} out @param {number} wallDt */
function hostStepLockstep(N, out, wallDt) {
  const { race } = N, st = A(N).state;
  if (st.paused || st.countdown || race.done) return;
  out.simAcc += wallDt * st.speed;
  let steps = 0;
  while (out.simAcc >= LOCKSTEP_DT && !over(race) && steps < 20) {
    out.simAcc -= LOCKSTEP_DT;
    out.tick++;
    steps++;
    hostLockStep(race, N.held, N.rid, out);
  }
}
/** @param {Net} N */
function attachHost(N) {
  const { race, S, me, rid, H } = N, api = A(N);
  const byPid = new Map(race.humans.map((r) => [r.pid, r]));
  /** @type {Out} */
  const out = { acc: 0, simAcc: 0, tick: 0, q: 0, fast: false, lastCtrl: new Map(), changes: [], snapUntil: 0,
    keyNext: false, askedAt: new Map(), snap: createSnapState(race.runners.length), seq: new WeakMap(), nextSeq: 1,
    cdSent: -1, spSent: -1, lastFrameTick: -1 };
  N.offs.push(S.on('input', /** @param {string} pid @param {import('../net/protocol.js').Input} inp */ (pid, inp) => {
    if (inp.rid === rid && inp.resync) askSnaps(out, pid);
    const r = byPid.get(pid); if (r && r !== me && inp.rid === rid) applyInput(race, r, inp);
  }));
  N.offs.push(S.on('gone', /** @param {string} pid */ (pid) => {
    const r = byPid.get(pid); if (!r || r.done) return;
    Object.assign(r.ctrl, { auto: true, follow: false, surge: false, steer: 0, touched: true });
    race.log(`${nameOf(r)} has dropped out. Auto-pace runs for them now.`, 'net', r);
  }));
  N.offs.push(S.on('back', /** @param {string} pid */ (pid) => {
    const r = byPid.get(pid); if (r && !r.done) race.log(`${nameOf(r)} is back.`, 'net', r);
  }));
  let rafAt = performance.now(), bgAt = rafAt, goLeft = AUTO_GO_S;
  H.advance = (dt) => { hostStepLockstep(N, out, dt); };
  H.frame = (dt) => { rafAt = performance.now(); hostSend(N, out, dt); };
  // the browser has stopped drawing frames (the tab is in the background): run the race here
  N.timers.push(every(() => {
    const now = performance.now(), from = Math.max(bgAt, rafAt); bgAt = now;
    const st = api.state;
    if (now - rafAt < 400 || st.ended) return;
    const wall = Math.min(2, (now - from) / 1000);
    hostStepLockstep(N, out, wall);
    hostSend(N, out, wall);
    if (over(race)) api.end();
  }, BG_MS));
  // the start sheet goes to the line by itself, so the guests never wait on it for long
  N.timers.push(every(() => {
    const b = find(api, '.overlay [data-o=go]');
    if (!b) { goLeft = -1; return; }
    if (goLeft < 0) return;
    if (--goLeft <= 0) { goLeft = -1; b.click(); } else b.textContent = `To the line (${goLeft})`;
  }, 1000));
  H.canFinish = () => {
    const left = race.humans.filter((r) => !r.done).length;
    if (left) api.app.toast(left === 1 ? 'One player is still running.' : `${left} players are still running.`);
    return !left;
  };
  H.doneHtml = () => {
    const left = race.humans.filter((r) => !r.done && r !== me);
    if (!left.length || !me) return null;
    const who = left.map((r) => esc(nameOf(r))).join(', ');
    return meCard(me, `Waiting for ${who}. Results come up when every player is in.`);
  };
  H.ended = () => { S.finish(finOf(race)); };
}

/**
 * A guest's own race has drifted from the host's (or they came in late): stream snapshots
 * for the next few seconds, while they keep asking, starting with a keyframe for a newcomer.
 * @param {Out} out @param {string} pid
 */
function askSnaps(out, pid) {
  const now = performance.now(), last = out.askedAt.get(pid) ?? -1e9;
  if (now - last > 3000) out.keyNext = true;
  out.askedAt.set(pid, now);
  out.snapUntil = now + 2000;
}

/** A snapshot for guests who follow the host's race. @param {Net} N @param {Out} out @param {number} cd @param {number} sp */
function sendSnapshot(N, out, cd, sp) {
  const { race, S, rid } = N;
  const ev = race.events.slice(-6).map((e) => {
    let n = out.seq.get(e);
    if (n == null) out.seq.set(e, (n = out.nextSeq++));
    return [n, Math.round(e.t * 1000), e.type, e.who ?? '', e.text];
  });
  const fin = out.q % 5 === 0 ? finOf(race) : finOf({ finishers: race.finishers.filter((r) => r.time > race.t - 4) });
  const keyframe = out.keyNext || out.q % 25 === 0;
  out.keyNext = false;
  S.sendSnap(encodeSnapDelta(race, { rid, q: out.q, cd, sp, fin, ev, keyframe }, out.snap));
}

/** @param {Net} N @param {Out} out @param {number} dt */
function hostSend(N, out, dt) {
  const { race, S, rid } = N, api = A(N), st = api.state;
  out.acc += dt * 1000;
  // when every player is home, the rest of the field comes in faster
  if (!out.fast && race.humans.every((r) => r.done) && !race.done) out.fast = true;
  const want = out.fast ? 8 : 2; // one speed for everyone (watching the rest would change it)
  if (st.speed !== want) api.setSpeed(want, false);
  if (out.acc < SNAP_MS) return;
  out.acc = 0; out.q++;
  const cd = st.countdown ?? 0, sp = st.paused || st.countdown ? 0 : st.speed;
  // the countdown and the speed only when they change (and every two seconds, for a guest who
  // missed one); each control change goes in this frame and the next
  const sayCs = out.q % 10 === 1, cdOut = sayCs || cd !== out.cdSent ? cd : null, spOut = sayCs || sp !== out.spSent ? sp : null;
  out.cdSent = cd; out.spSent = sp;
  S.sendSnap(encodeLockstepFrame({ rid, tick: out.tick, cd: cdOut, sp: spOut, ck: raceChecksum(race), changes: out.changes }));
  const cut = out.lastFrameTick;
  if (out.changes.length) out.changes = out.changes.filter((c) => c.tick > cut);
  out.lastFrameTick = out.tick;
  if (performance.now() < out.snapUntil) sendSnapshot(N, out, cd, sp);
  if (out.q % 10 === 0) { // the countdown sets it back
    const pb = find(api, '#h-pause'); if (pb && pb.textContent !== 'Leave') pb.textContent = 'Leave';
  }
}


// -- a guest: runs deterministic lockstep locally (with delta-snapshot fallback)
/**
 * @typedef {{ t: number, q: number, rid: number, cd: number, sp: number, at: number, r: number[],
 *   f?: number[] | null, ev: { seq: number, t: number, text: string, type: string, who: string }[],
 *   h: { idx: number, target: number, contact: number, bonks: number, touched: boolean, effort: number }[] }} Snap
 * @typedef {{ time: number, place: number }} Fin
 * @typedef {{ buf: Snap[], fin: Map<number, Fin>, lastQ: number, playT: number | null, started: boolean,
 *   inAcc: number, inQuiet: number, inRepeat: number, lastInput: string, applied: number | null, effortSet: boolean,
 *   dipSends: number, lastSeq: number, passK: Int32Array, gone: boolean, t0: number, snapAt: number,
 *   snap: import('../net/protocol.js').SnapState, lockTick: number, hostTick: number, hostCd: number, hostSp: number,
 *   lockAcc: number, lockChanges: Map<number, LockChange[]>, hostCk: Map<number, number>, follow: boolean }} Guest
 */
/** @param {Net} N */
function attachGuest(N) {
  const { race, S, me, rid, H } = N, api = A(N), st = api.state;
  /** @type {Guest} */
  const G = { buf: [], fin: new Map(), lastQ: -1, playT: null, started: false, inAcc: 0, inQuiet: 0, inRepeat: 0,
    lastInput: '', applied: null, effortSet: false, dipSends: 0, lastSeq: 0,
    passK: new Int32Array(race.runners.length).fill(-1), gone: false, t0: performance.now(), snapAt: 0,
    snap: createSnapState(race.runners.length), lockTick: 0, hostTick: -1, hostCd: 0, hostSp: 0,
    lockAcc: 0, lockChanges: new Map(), hostCk: new Map(), follow: false };
  st.paused = true;
  N.offs.push(S.on('snap', /** @param {unknown} m */ (m) => { onSnap(N, G, m); }));
  // the result: every time and place, once the host has it
  N.offs.push(S.on('lobby', /** @param {{ rid: number, ph: string, res?: { fin: number[] } }} L */ (L) => {
    if (race.done || G.gone || (L.rid === rid && L.ph === 'race')) return;
    if (L.rid === rid && L.res) { setFin(G, L.res.fin); finishAll(race, G); }
    // the lobby has moved on without this race's results (they were lost, or the race was
    // called off): it's over here too
    if (!over(race) && (L.rid !== rid || !L.res)) {
      called(N, G, 'The race is over', 'The host\'s game has moved on from this race. Here\'s how it stood.', true);
    }
  }));
  N.offs.push(S.on('hostGone', /** @param {string} why */ (why) => {
    if (why !== 'offline') { hostLeft(N, G, false); return; }
    called(N, G, 'Connection lost', G.started ? 'The connection to the race didn\'t come back, so it\'s over here. \
Here\'s how it stood.' : 'The connection to the race didn\'t come back.', false);
  }));
  N.offs.push(S.on('handoff', () => { hostLeft(N, G, true); }));
  N.timers.push(every(() => { guestWait(N, G); }, 1000));
  // a tab put away lets go of surge and steering, so the runner isn't left holding them
  const onVis = () => {
    if (!document.hidden || !me || me.done) return;
    Object.assign(me.ctrl, { surge: false, steer: 0, dip: false });
    const m = encodeInput(rid, { ...me.ctrl, effortSet: G.effortSet });
    S.sendInput(m); S.sendInput(m); G.lastInput = JSON.stringify(m);
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVis);
    N.offs.push(() => { document.removeEventListener('visibilitychange', onVis); });
  }
  H.onGo = () => {
    api.closeOverlay();
    if (!G.started) waiting(N, G);
    return true;
  };
  H.canFinish = () => { api.app.toast('The race ends when the host\'s race ends.'); return false; };
  H.doneHtml = () => me && meCard(me, 'Results come up when the race is over.');
  H.advance = (dt) => { advance(N, G, dt); };
}

/** @param {Guest} G @param {number[]} f places as idx, time (ms), place */
function setFin(G, f) {
  for (let i = 0; i < f.length; i += 3) G.fin.set(f[i], { time: f[i + 1] / 1000, place: f[i + 2] });
}

/** @param {Net} N @param {Guest} G @param {unknown} m */
function onSnap(N, G, m) {
  const { race, me } = N;
  const lf = decodeLockstepFrame(m, race.runners.length);
  if (lf) {
    if (lf.rid !== N.rid) return;
    G.snapAt = performance.now();
    // in late (the host's race is well under way): this race can't be rebuilt from the start,
    // so follow the host's snapshots instead
    if (G.hostTick < 0 && lf.tick > 30) G.follow = true;
    if (lf.tick > G.hostTick) G.hostTick = lf.tick;
    if (!G.follow) {
      G.hostCk.set(lf.tick, lf.ck);
      if (G.hostCk.size > 200) G.hostCk.delete(/** @type {number} */ (G.hostCk.keys().next().value));
    }
    if (lf.cd != null) G.hostCd = lf.cd;
    if (lf.sp != null) G.hostSp = lf.sp;
    for (let i = 0; i < lf.changes.length; i++) {
      const ch = lf.changes[i];
      if (ch.tick <= G.lockTick) continue;
      let list = G.lockChanges.get(ch.tick);
      if (!list) G.lockChanges.set(ch.tick, (list = []));
      if (!list.some((x) => x.idx === ch.idx)) list.push(ch);
    }
    return;
  }
  // snapshots and no lockstep frame (a host that only sends snapshots): follow them
  if (G.hostTick < 0) G.follow = true;
  if (!G.follow) return; // in step with the host: snapshots are for guests who aren't
  const s = /** @type {Snap | null} */ (decodeSnapDelta(m, race.runners.length, G.snap));
  if (s?.rid !== N.rid || s.q <= G.lastQ) return;
  G.lastQ = s.q; s.at = G.snapAt = performance.now();
  G.buf.push(s); if (G.buf.length > 40) G.buf.shift();
  if (s.f) setFin(G, s.f);
  for (const e of s.ev) {
    if (e.seq <= G.lastSeq) continue;
    G.lastSeq = e.seq;
    race.events.push({ t: e.t, text: e.text, type: e.type, who: e.who, net: true });
    if (race.events.length > 200) race.events.shift();
  }
  const h = me && s.h.find((x) => x.idx === me.idx);
  if (!me || !h) return;
  me.target = h.target; me.contact = h.contact; me.bonks = h.bonks;
  if (h.touched) me.ctrl.touched = true;
  if (me.ctrl.dialSet) G.effortSet = true; // moved by takeDial here: a snapshot mustn't undo it
  if (!G.effortSet) { me.ctrl.effort = h.effort; G.applied = h.effort; }
}

// waits: the start, and a race that has stopped arriving
/** @param {Net} N @param {Guest} G */
function guestWait(N, G) {
  const { race } = N, api = A(N);
  if (G.gone || race.done || api.state.ended) return;
  const now = performance.now();
  if (!G.started) {
    const w = find(api, '#mp-wait-t');
    if (now - G.t0 > START_GIVEUP_MS) called(N, G, 'No start', 'The race never got going, so it\'s off.', true);
    else if (w && now - G.t0 > START_SLOW_MS) w.textContent = 'The host hasn\'t started yet. You can wait, or leave.';
    return;
  }
  const quiet = now - G.snapAt;
  if (quiet > LAG_GIVEUP_MS) {
    called(N, G, 'The race stopped', 'Nothing has come from the host\'s race for a minute, so it\'s over here. \
Here\'s how it stood.', true);
    return;
  }
  let lag = find(api, '.mp-lag');
  if (quiet <= LAG_MS) { lag?.remove(); return; }
  if (!lag) {
    lag = document.createElement('div'); lag.className = 'mp-lag';
    lag.innerHTML = '<span></span><button class="cbtn" data-lag="leave">Leave</button>';
    api.root.appendChild(lag);
    lag.onclick = (e) => { if (/** @type {Element} */ (e.target).closest('[data-lag]')) leave(N); };
  }
  const s = Math.round(quiet / 1000);
  /** @type {ChildNode} */ (lag.firstChild).textContent = `Waiting for the host's race: nothing for ${s} s.`;
}

/**
 * A guest in step with the host: run this race on to the host's tick, applying the players'
 * control changes at the ticks the host made them, and check each tick the host sent a
 * checksum for. @param {Net} N @param {Guest} G @param {number} simDt race seconds this frame
 */
function lockSteps(N, G, simDt) {
  const { race } = N;
  const behind = G.hostTick - G.lockTick;
  // behind (a slow frame, or a tab put away): catch up, faster the further back it is
  const catchup = behind > 6 ? Math.min(10, 1.5 + behind / 40) : 1;
  G.lockAcc += simDt * catchup;
  let steps = 0;
  while (G.lockAcc >= LOCKSTEP_DT && G.lockTick < G.hostTick && !over(race) && steps < 20) {
    G.lockAcc -= LOCKSTEP_DT;
    G.lockTick++;
    steps++;
    const chs = G.lockChanges.get(G.lockTick);
    if (chs) G.lockChanges.delete(G.lockTick);
    lockStep(race, N.held, N.rid, chs);
    // the host's checksum for this tick: a mismatch means this race has drifted from the
    // host's (a lost change, or this device's maths), so follow the host's snapshots now
    const ck = G.hostCk.get(G.lockTick);
    if (ck != null) { G.hostCk.delete(G.lockTick); if (ck !== raceChecksum(race)) { G.follow = true; break; } }
  }
  if (G.lockTick >= G.hostTick && G.lockAcc > LOCKSTEP_DT) G.lockAcc = LOCKSTEP_DT;
}

/** @param {Net} N @param {Guest} G @param {number} dt */
function advance(N, G, dt) {
  if (G.gone) return;
  sendInput(N, G, dt);
  if (G.hostTick >= 0 && !G.follow) {
    const api = A(N), { race } = N, rate = G.hostSp;
    start(N, G, /** @type {Snap} */ ({ cd: G.hostCd, t: G.hostTick * LOCKSTEP_DT }));
    if (rate && rate !== api.state.speed) api.setSpeed(rate, false);
    if (G.started && !over(race)) lockSteps(N, G, dt * (rate || 2));
    return;
  }
  const { buf } = G, L = buf.at(-1);
  if (!L) return;
  const api = A(N), rate = L.sp;
  start(N, G, L);
  if (rate && rate !== api.state.speed) api.setSpeed(rate, false);
  const playT = G.playT = playAt(G, L, dt);
  let a = buf[0], b = null;
  for (const s of buf) { if (s.t <= playT) a = s; else { b = s; break; } }
  while (buf.length > 2 && buf[1].t < a.t) buf.shift();
  const u = b && b.t > a.t ? (playT - a.t) / (b.t - a.t) : 0, ex = b ? 0 : Math.min(0.6, Math.max(0, playT - a.t));
  place(N, G, { a, b, u, ex });
  if (rate) N.race.weather?.step(dt * rate);
}

// the countdown, and the start
/** @param {Net} N @param {Guest} G @param {Snap} L the newest snapshot */
function start(N, G, L) {
  const api = A(N);
  if (L.cd > 0 && !G.started) {
    let cd = find(api, '.countdown');
    if (!cd) {
      api.overlay('<div class="countdown"></div>').style.background = 'transparent';
      cd = find(api, '.countdown');
    }
    /** @type {HTMLElement} */ (cd).textContent = String(L.cd);
  }
  if (!G.started && L.t > 0) { G.started = true; api.closeOverlay(); api.state.paused = false; }
}

// play back a little behind the newest snapshot, so there is always one to head for
/** @param {Guest} G @param {Snap} L @param {number} dt @returns {number} */
function playAt(G, L, dt) {
  const rate = L.sp, hostNow = L.t + (rate * (performance.now() - L.at)) / 1000, target = hostNow - rate * DELAY;
  let p = G.playT;
  if (p == null || Math.abs(target - p) > Math.max(2, rate * 1.5)) p = target;
  else p += dt * rate + (target - p) * Math.min(1, dt * 1.5);
  return clamp(p, G.buf[0].t, L.t + rate * 0.6);
}

/** @typedef {{ a: Snap, b: Snap | null, u: number, ex: number }} Span */
/** @param {Net} N @param {Guest} G @param {Span} sp */
function place(N, G, sp) {
  const { race, me } = N, prevT = race.t;
  race.t = Math.max(race.t, /** @type {number} */ (G.playT));
  for (const x of race.runners) placeOne(race, G, x, sp);
  if (me) {
    const T = race.track, s = Math.max(0, me.s);
    me.vEq = me.v * T.cost(s, me.ph, me.l - T.widthAt(s) / 2) * (me.draft ? T.draftK[T.idx(s)] : 1);
  }
  // the bookkeeping the race does as it runs: order, places, splits, time gaps
  const o = race.order;
  for (let i = 1; i < o.length; i++) {
    const x = o[i]; let j = i - 1;
    while (j >= 0 && o[j].s < x.s) { o[j + 1] = o[j]; j--; }
    o[j + 1] = x;
  }
  o.forEach((x, i) => { tally(race, G, x, i, prevT); });
}

/** @param {NetRace} race @param {Guest} G @param {Runner} x @param {Span} sp */
function placeOne(race, G, x, { a, b, u, ex }) {
  const k = x.idx * PER, src = b && u > 0.5 ? b : a, s0 = x.s;
  x.s = b ? lerp(a.r[k], b.r[k], u) : a.r[k] + a.r[k + 2] * ex;
  x.l = b ? lerp(a.r[k + 1], b.r[k + 1], u) : a.r[k + 1];
  // the ground churns under the runners here too, so the mud drawn and the calls on it match the host's
  if (x.s > s0 && x.s - s0 < 60) race.track.churn(s0, x.s, x.l - race.track.widthAt(x.s) / 2);
  x.v = b ? lerp(a.r[k + 2], b.r[k + 2], u) : a.r[k + 2];
  x.w = src.r[k + 3] * x.ph.dprime;
  flags(race, x, src.r[k + 4]);
  const S = race.steeple;
  if (S) { let j = 0; while (j < S.jumps.length && S.jumps[j].at + 4.5 < x.s) j++; x.nj = j; }
  const F = G.fin.get(x.idx);
  if (F && !x.done && race.t >= F.time - 0.05) {
    finish(race, x, F);
    race.finishers.sort((p, q) => p.place - q.place);
  }
}

/** @param {NetRace} race @param {Runner} x @param {number} bits */
function flags(race, x, bits) {
  /** @type {{ bonk: boolean, blocked: boolean, draft: boolean, lean: number, fall: boolean, side: number }} */
  const f = readFlags(bits);
  x.bonk = f.bonk; x.blocked = f.blocked; x.draft = f.draft; x.lean = f.lean;
  if (f.lean > 0 && x.dipAt == null) x.dipAt = x.s;
  if (f.fall && !x.fall) x.fall = { t0: race.t, dur: 2.6, side: f.side };
  else if (!f.fall && x.fall) x.fall = null;
}

/** @param {NetRace} race @param {Runner} x @param {Fin} F */
const finish = (race, x, F) => { x.done = true; x.time = F.time; x.place = F.place; race.finishers.push(x); };

/** @param {NetRace} race @param {Guest} G @param {Runner} x @param {number} i @param {number} prevT */
function tally(race, G, x, i, prevT) {
  if (!x.done) x.curPlace = i + 1;
  while (x.splits.length < race.splitAt.length && x.s >= race.splitAt[x.splits.length]) {
    x.splits.push(race.t); x.kmPlace.push(i + 1);
  }
  const pk = Math.min(race.passT.length - 1, Math.floor(Math.max(0, x.s) / 5)), was = G.passK[x.idx];
  for (let m = was + 1; m <= pk; m++) {
    if (race.passT[m] < 0) race.passT[m] = prevT + (race.t - prevT) * ((m - was) / Math.max(1, pk - was));
  }
  if (pk > was) G.passK[x.idx] = pk;
}

/** @param {NetRace} race @param {Guest} G */
function finishAll(race, G) {
  for (const x of race.runners) { const F = G.fin.get(x.idx); if (F && !x.done) finish(race, x, F); }
  race.finishers.sort((p, q) => p.place - q.place);
  if (race.finishers.length === race.runners.length) race.done = true;
}

// the guest's controls: checked ten times a second, sent when they change (twice, as a
// message can be lost) and otherwise every half second, so a full room stays light
/** @param {Net} N @param {Guest} G @param {number} dt */
function sendInput(N, G, dt) {
  const { me } = N;
  G.inAcc += dt * 1000; G.inQuiet += dt * 1000;
  if (!me) {
    // a watcher sends nothing, unless they need the host's snapshots
    if (G.follow && G.inQuiet >= 500) { G.inQuiet = 0; N.S.sendInput(encodeInput(N.rid, { resync: true })); }
    return;
  }
  if (G.inAcc < INPUT_MS) return;
  G.inAcc = 0;
  const c = me.ctrl;
  // they've moved the dial themselves (in step with the host no snapshot sets it, so the dial's own flag says so)
  if (c.dialSet || (G.applied != null && c.effort !== G.applied)) G.effortSet = true;
  if (c.dip && ++G.dipSends > 5) { c.dip = false; G.dipSends = 0; }
  const m = encodeInput(N.rid, { ...c, effortSet: G.effortSet, resync: G.follow }), key = JSON.stringify(m);
  if (key !== G.lastInput) { G.lastInput = key; G.inRepeat = 1; }
  else if (G.inRepeat > 0) G.inRepeat--;
  else if (G.inQuiet < 5000) return; // nothing new: say it again only now and then (the host keeps the last)
  G.inQuiet = 0;
  N.S.sendInput(m);
}

/** @param {Net} N @param {Guest} G */
function waiting(N, G) {
  const api = A(N);
  if (G.started || G.gone || find(api, '.countdown')) return;
  const ov = api.overlay('<div class="card done mp-wait"><h3>Ready</h3><p id="mp-wait-t">Waiting for the host to start \
the race.</p><div class="btn-row"><button class="btn ghost" data-o="leave">Leave</button></div></div>');
  ov.style.background = 'rgba(6,7,6,.25)';
  ov.onclick = (e) => { if (/** @type {Element} */ (e.target).closest('[data-o=leave]')) leave(N); };
}

// the host has gone: the race is over, with the standings as they were. If the lobby
// carries on under the next player, the way on is back to it.
/** @param {Net} N @param {Guest} G @param {boolean} lobbyOn */
function hostLeft(N, G, lobbyOn) {
  called(N, G, 'The host has left', G.started ? 'The race is over: there\'s nobody to run it. Here\'s how it stood.'
    : 'The race hadn\'t started.', lobbyOn);
}

/** @param {NetRace} race @param {Runner} r */
function toGo(race, r) {
  if (r.done) return fmtTime(r.time);
  const m = race.D - r.s;
  if (race.course.track) return `${Math.max(0, Math.round(m))} m to go`;
  return race.course.country === 'USA' ? `${(m / 1609.344).toFixed(2)} mi to go` : `${(m / 1000).toFixed(2)} km to go`;
}

/** @param {Net} N @param {Guest} G @param {string} title @param {string} line @param {boolean} lobbyOn */
function called(N, G, title, line, lobbyOn) {
  const { race, onLobby } = N, api = A(N);
  if (race.done || G.gone) return;
  G.gone = true;
  const list = race.standings(), shown = G.started ? list.slice(0, 8) : [];
  if (G.started) for (const r of race.humans) if (!shown.includes(r)) shown.push(r);
  shown.sort((p, q) => list.indexOf(p) - list.indexOf(q));
  api.cleanup();
  const back = lobbyOn && onLobby;
  const rows = shown.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${list.indexOf(r) + 1}</td>\
<td>${esc(r.isPlayer ? nameOf(r) : shortName(r.ath))}</td><td class="tm">${esc(r.team?.short ?? '')}</td>\
<td>${toGo(race, r)}</td></tr>`).join('');
  const foot = back ? '<button class="btn go" data-o="lobby">Back to the lobby</button><button class="btn ghost" \
data-o="out">Leave</button>' : `<button class="btn go" data-o="out">${esc(N.outLabel)}</button>`;
  const ov = api.overlay(`<div class="card sheetc"><div class="st-head"><h3>${esc(title)}</h3></div>
        <div class="st-body"><div><p>${esc(line)}</p>
        ${shown.length ? `<table class="startlist"><tbody>${rows}</tbody></table>` : ''}</div></div>
        <div class="st-foot">${foot}</div></div>`);
  ov.style.background = '';
  ov.onclick = (e) => {
    const o = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-o]'))?.dataset.o;
    if (o === 'out') N.onLeave?.(); else if (o === 'lobby' && onLobby) onLobby();
  };
}
