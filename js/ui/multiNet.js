// An online race on the race screen (see multi.js): the host runs it in deterministic
// lockstep and broadcasts 7-byte frames; guests run the same race locally, falling back
// to binary delta snapshots only on late join or checksum drift.

import { Between } from './between.js';
import { esc, clamp, lerp, fmtTime, ordinal } from '../util.js';
import { shortName, wholeReserve } from '../sim/athlete.js';
import { or } from './pageKit.js';
import {
  decodeWireFrame, encodeSnapBin, encodeInput, applyInput, readFlags, finOf, PER,
  LOCKSTEP_DT, raceChecksum, encodeLockstepFrame, packAsk, askOf, MAX_LOCK_CHANGES,
} from '../net/protocol.js';
import { holdCtrls, hostLockStep, lockStep, ownCtrls, packCtrl } from '../net/lockstep.js';
import { Follow, NET_SPEEDS, SpeedPick, frameMs, ownWait } from '../net/pace.js';
import { noteSteps } from './paceTrial.js';
import { AskLine, limitSpeeds, speedRules } from './netSpeed.js';
import { cutsOf, hear, nothingTold, putBack, takeCuts } from '../net/cutSync.js';
import { skyOf, takeSky } from '../net/skySync.js';
import { outHtml } from './cutHud.js';
import { keysHelp, onTouch, padHelp } from './raceSheet.js';
import { hasJumps } from './raceJump.js';
import { hasRolls } from './raceRoll.js';
import { hasCalls } from '../sim/packCall.js';
import { raceChat } from './raceChat.js';

/**
 * @typedef {{ effort: number, steer?: number, surge: boolean, follow: boolean, auto: boolean, touched?: boolean,
 *   dip?: boolean, dialSet?: boolean }} Ctrl
 * @typedef {{ t0: number, dur: number, side: number }} Fall
 * @typedef {{ ath: { id: string, first: string, last: string, mono?: boolean }, pname?: string, pid?: string, idx: number, tag: string, ctrl: Ctrl,
 *   isPlayer?: boolean, s: number, l: number, lt: number, v: number, w: number, vEq: number, target: number,
 *   contact: number, bonks: number, ph: { vmax: number, dprime: number, kick: number, kickM: number }, kickOpen: boolean, kickLeft: number, done: boolean, place: number, curPlace: number, time: number,
 *   fall: Fall | null, bonk: boolean, blocked: boolean, draft: boolean, lean: number, dipAt: number | null, nj: number,
 *   splits: number[], kmPlace: number[], team?: { short?: string }, out?: import('../sim/guillotine.js').Out | null }} Runner
 * @typedef {import('../sim/types.js').LogEvent} RaceEvent
 * @typedef {{ churn(a: number, b: number, l: number): void, widthAt(s: number): number, idx(s: number): number,
 *   cost(s: number, ph: Runner['ph'], l: number): number, draftK: number[] }} Track
 * @typedef {{ humans: Runner[], runners: Runner[], finishers: Runner[], order: Runner[], events: RaceEvent[],
 *   t: number, D: number, done: boolean, localId: string, online?: boolean, track: Track, steeple?: { jumps: { at: number }[] } | null,
 *   splitAt: number[], passT: number[], weather?: { step(dt: number): void }, course: { track?: boolean, country?: string },
 *   step(dt: number): void, log(text: string, type: import('../sim/types.js').LogType, r: Runner): void, standings(): Runner[],
 *   defaultEffort(r: Runner): number, cuts?: import('../sim/guillotine.js').Cut[] | null }} NetRace
 * @typedef {{ spectating?: boolean, ended?: boolean, paused?: boolean, turnPaused?: boolean, speed: number, countdown?: number }} RaceState
 * @typedef {{ classList: DOMTokenList, appendChild(n: Node): Node, prepend?: (n: Node) => void, querySelector?: (sel: string) => HTMLElement | null, querySelectorAll?: (sel: string) => Iterable<HTMLElement> }} Root
 * @typedef {{ root: Root, state: RaceState, app: { toast(s: string): void }, setSpeed(v: number, b: boolean): void,
 *   overlay(html: string): HTMLElement, closeOverlay(): void, end(): void, cleanup(): void }} Api
 * @typedef {{ pid: string, lobby: import('./netSpeed.js').RaceLobby & { rid: number, chat?: Line[] }, chat?: Line[], list?: () => import('../net/protocol.js').Player[], say(t: string): boolean, on(ev: string, f: (...a: never[]) => void): () => void,
 *   run?: { on(): boolean, able(): boolean, ready(): boolean } | null, gone?: Iterable<string>, prev?: string | null, close(): void, sendSnap(m: unknown): void, sendInput(m: unknown): void, finish(f: unknown, cut?: number[], sky?: import('../net/skySync.js').Sky): void }} Sess
 * @typedef {{ p: string, nm: string, t: string }} Line
 * @typedef {{ host: boolean, onLeave?: () => void, onLobby?: (() => void) | null, outLabel?: string, onEnd?: () => void }} NetOpts onEnd: this game has run the race to its end
 * @typedef {{ attach(a: Api): void, onKey(e: KeyboardEvent): boolean, keysHtml(): string,
 *   evText(ev: RaceEvent): string | null, menu(): void, cleanup(): void, frame?: (dt: number) => void,
 *   canFinish?: () => boolean, hold?: () => void, doneHtml?: () => string | null, ended?: () => void, onGo?: () => boolean,
 *   askSpeed?: (v: number) => void, advance?: (dt: number) => void, between?: () => void, drawn?: () => void, oneView?: boolean, spectate?: () => void }} NetHooks
 * @typedef {{ race: NetRace, S: Sess, host: boolean, onLeave?: () => void, onEnd?: () => void, onLobby: (() => void) | null,
 *   outLabel: string, me: Runner | null, rid: number, held: import('../net/lockstep.js').Held[], api: Api | null,
 *   offs: (() => void)[], timers: ReturnType<typeof setInterval>[], H: NetHooks, mid: Between,
 *   side: { offs: (() => void)[], timers: ReturnType<typeof setInterval>[] },
 *   cost: { ms: number, n: number }, line: AskLine | null }} Net side: what listens and ticks as the host, or as a guest; it goes when the race changes hands. cost: what the race's steps have taken here
 * @typedef {import('../net/protocol.js').LockChange} LockChange
 * @typedef {import('../net/protocol.js').SnapData & { at: number }} Snap
 * @typedef {{ time: number, place: number }} Fin
 * @typedef {{ kind: 'lockstep', tick: number, known: number, cd: number, sp: number, at: Follow, begun: boolean, slow: number, was: number,
 *   changes: Map<number, LockChange[]>, ck: Map<number, number>, gap: number }} LockMode gap: since when it lacks some of what was done and has asked for it (0: it doesn't). known: how far everything the players did has been heard.
 *   slow: how long this device has been behind for want of time to run it, s, and how far behind it was (was)
 * @typedef {{ kind: 'snap', buf: Snap[], lastQ: number, playT: number | null, lastSeq: number, applied: number | null }} SnapMode
 * @typedef {LockMode | SnapMode} SyncMode
 * @typedef {{ mode: SyncMode, log: LockChange[], fin: Map<number, Fin>, started: boolean,
 *   inAcc: number, inQuiet: number, inRepeat: number, lastInput: string, effortSet: boolean,
 *   best: Best | null, back: boolean, dipSends: number, passK: Int32Array, told: import('../net/cutSync.js').Told, gone: boolean, t0: number, snapAt: number, ask: number, asks: number }} Guest
 * @typedef {{ tick: number, from: number, sp: number, ck: number, changes: LockChange[] }} Best the newest heard of the host's race
 * @typedef {{ tick: number, best: Best, log: LockChange[], away: Iterable<string> }} Taken a race gone on with: from which tick, and who isn't here
 * @typedef {{ acc: number, simAcc: number, tick: number, q: number, fast: boolean, lastCtrl: Map<number, string>,
 *   changes: LockChange[], own: import('../net/lockstep.js').Own | null, pick: SpeedPick, eff: number, away: Set<string>, heard: Map<string, number>,
 *   log: LockChange[], logTo: number, tell: boolean, sent: number[], base: number, owed: { lost: number, want: number }, snapUntil: number, seq: WeakMap<object, number>, nextSeq: number,
 *   still?: number }} Out base: from where on the changes are kept, until enough has been sent. log: all that was done in
 *   the race, up to tick logTo; tell: someone who missed a part of it has asked for it
 */

/** @param {{ pname?: string, ath: { first: string, last: string, mono?: boolean } }} r */
export const nameOf = (r) => or(r.pname, shortName(r.ath));

/** how long a guest waits for what it missed */ const FILL_MS = 4000;
const INPUT_MS = 100, DELAY = 0.25;
/** how many of its last messages the host says the changes of again: a guest that lost some still has them all */
const AGAIN = 20;
/** the most time a frame gives the race's steps, ms: here, and with nothing to draw */
const STEP_MS = 14, STEP_BG_MS = 120;
export const AUTO_GO_S = 30, START_SLOW_MS = 45000, START_GIVEUP_MS = 120000;
export const LAG_MS = 4000, LAG_GIVEUP_MS = 60000, BG_MS = 250;

/** @param {() => void} fn @param {number} ms */
const every = (fn, ms) => {
  const h = setInterval(fn, ms);
  /** @type {{ unref?: () => void }} */ (/** @type {unknown} */ (h)).unref?.();
  return h;
};
/** @param {{ done: boolean }} race */
const over = (race) => race.done;
/** @param {NetRace} race @returns {import('../sim/guillotine.js').CutRace} */
const asCut = (race) => /** @type {import('../sim/guillotine.js').CutRace} */ (/** @type {unknown} */ (race));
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
  ['F', 'Follow the runner ahead.'], ['A', 'Auto-pace (full assists only).'], ['← →', 'Hold to steer. On Manual steering, let go and you hold that line.'],
  ['V', 'View: from behind, from the side or first person.'], ['Q E', 'Hold to turn your head left or right, from behind and in first person. Press the other one to stop it there.'], ['Esc', 'Leave the race. It doesn\'t pause: the others are still running.']];

/** @param {object} raceIn @param {object} session @param {NetOpts} opts @returns {NetHooks} */
export function netHooks(raceIn, session, { host, onLeave, onLobby = null, outLabel = 'Back to the menu', onEnd }) {
  const race = /** @type {NetRace} */ (raceIn), S = /** @type {Sess} */ (session);
  const me = race.humans.find((r) => r.pid === S.pid) ?? null, run = /** @type {import('../sim/race.js').Race} */ (/** @type {unknown} */ (race));
  /** @type {Net} */
  const N = {
    race, S, host, onLeave, onLobby, outLabel, onEnd, me, rid: S.lobby.rid,
    held: holdCtrls(/** @type {import('../net/lockstep.js').LockRace} */ (/** @type {unknown} */ (race))),
    api: null, offs: [], timers: [], side: { offs: [], timers: [] }, H: /** @type {NetHooks} */ ({}), mid: new Between(race), cost: { ms: 0, n: 0 }, line: null,
  };
  if (me) race.localId = me.ath.id;
  race.online = true;
  // (a tab closed says goodbye, so that the race isn't held up for the others)
  const bye = () => { N.S.close(); };
  globalThis.addEventListener?.('pagehide', bye);
  N.offs.push(() => globalThis.removeEventListener?.('pagehide', bye));
  N.H.oneView = true; // (one person's screen, whoever else is in it: a worker may draw it, viewHand.js)
  N.H.drawn = () => { N.mid.back(); };
  Object.assign(N.H, {
    /** @param {Api} a */
    attach(a) {
      N.api = a;
      a.root.classList.add('mp-net', host ? 'mp-host' : 'mp-guest');
      a.setSpeed(2, false);
      N.line = new AskLine(a.root, race.humans, S.pid);
      if (host) attachHost(N); else attachGuest(N);
      if (race.cuts && !me) chat(N);
      const pb = find(a, '#h-pause'); if (pb) { pb.textContent = 'Leave'; pb.title = 'Leave the race (Esc)'; }
    },
    /** @param {KeyboardEvent} e */
    onKey: (e) => {
      const k = /^Digit([1-6])$/.exec(e.code);
      if (k) N.H.askSpeed?.(NET_SPEEDS[Number(k[1]) - 1]);
      return !!k;
    },
    keysHtml: () => {
      const ground = { jumps: hasJumps(run), rolls: hasRolls(run) }, team = !!me && hasCalls(run, /** @type {any} */ (me));
      if (onTouch()) return `${keysHelp(ground, team, false)}<p class="muted">Leaving doesn't pause the race. The others are still running.</p>`;
      return `${padHelp(ground, team, false)}<div class="keys k">${KEYS.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join('')}</div>`;
    },
    /** @param {RaceEvent} ev */
    evText: (ev) => ((ev.type === 'player' && ev.who && ev.who !== race.localId) || (ev.net && (ev.type === 'weather' || ev.type === 'info')) ? null : ev.text),
    menu: () => menu(N), leave: () => { leave(N); },
    ...(race.cuts ? { spectate: () => chat(N) } : {}),
    cleanup() {
      sideOff(N);
      for (const f of N.offs) f(); N.offs.length = 0;
      for (const t of N.timers) clearInterval(t); N.timers.length = 0;
      noteSteps(N.cost.ms, N.cost.n, race.runners.length); N.cost.n = 0; N.line?.remove();
      if (N.api) find(N.api, '.mp-lag')?.remove();
      N.api?.root.classList.remove('mp-net', 'mp-host', 'mp-guest');
    },
  });
  return N.H;
}

/** @param {Net} N */
function sideOff(N) {
  for (const f of N.side.offs) f(); N.side.offs.length = 0;
  for (const t of N.side.timers) clearInterval(t); N.side.timers.length = 0;
}
/** @type {WeakSet<Net>} */
const chatting = new WeakSet();
/** Chat, for those out of a guillotine race; those only watching it can read it. @param {Net} N */
function chat(N) {
  const { S } = N, hud = find(A(N), '.hud');
  if (!hud || chatting.has(N)) return;
  chatting.add(N);
  const box = raceChat(hud, { pid: S.pid, say: N.me ? (t) => S.say(t) : null, toast: (s) => A(N).app.toast(s) });
  box.lines(S.chat ?? S.lobby.chat ?? []);
  N.offs.push(S.on('chat', /** @param {Line[]} log */ (log) => { box.lines(log); }), () => { box.remove(); chatting.delete(N); });
  let last = '';
  if (!N.host) {
    N.offs.push(S.on('lobby', /** @param {{ chat?: Line[] }} L */ (L) => {
      const k = JSON.stringify(L.chat ?? []);
      if (k !== last) { last = k; box.lines(L.chat ?? []); }
    }));
  }
}
/** The card when you're out: the host can skip to the results once nobody who plays is left. @param {Net} N @param {boolean} skip */
function outCard({ me }, skip) {
  return outHtml(/** @type {import('../sim/types.js').Runner} */ (/** @type {unknown} */ (me)), { skip, note: 'You can watch the rest, follow anyone and chat.' });
}

/** @param {Net} N */
function menu(N) {
  const api = A(N);
  const ov = api.overlay(`<div class="card done"><h3>Online race</h3><p>The race doesn't stop: it keeps going \
for everyone while this is open.</p>
        <div class="btn-row"><button class="btn go" data-o="back">Back to the race</button><button class="btn ghost" \
data-o="leave">Leave the race</button></div></div>`);
  ov.style.background = 'rgba(6,7,6,.35)';
  ov.onclick = (e) => {
    const o = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-o]'))?.dataset.o;
    if (o === 'back') api.closeOverlay();
    if (o === 'leave') leave(N);
  };
}

// -- host --------------------------------------------------------------------------------
/** those playing who are still running, and whose game is heard @param {Net} N @param {Out} out */
const running = (N, out) => N.race.humans.flatMap((r) => (r.pid && !r.done && !r.out && !out.away.has(r.pid) ? [r.pid] : []));

/** The speed as it stands now: as picked, or slower for the finish, or on with it once every player is in.
 * @param {Net} N @param {Out} out */
function paceNow(N, out) {
  const { race } = N, api = A(N);
  // (with every player out of a guillotine race it goes on at its pace: they may be watching, and the host can skip)
  if (!out.fast && out.still == null && !race.done && race.humans.every((r) => r.done) && !race.humans.every((r) => r.out)) out.fast = true;
  const v = out.fast ? Math.max(8, out.pick.speed) : out.pick.now(race.humans, race.D);
  if (v === out.eff) return;
  out.eff = v; api.setSpeed(v, false); out.acc = 1e9; // (the others hear of it at once)
  holdOwn(N, out);
}
/** the host's presses wait as the others' do, by how their connections are now @param {Net} N @param {Out} out */
function holdOwn(N, out) { if (out.own) out.own.wait = Math.round(ownWait(out.eff, others(N, out)) * out.eff * 10); }
/** the others' connections, there and back, ms @param {Net} N @param {Out} out */
const others = (N, out) => (N.S.list?.() ?? []).flatMap((p) => (p.pid !== N.S.pid && !out.away.has(p.pid) ? [p.ping ?? 0] : []));

/** @param {Net} N @param {Out} out @param {number} wallDt @param {number} [most] ms to spend on it */
function hostStepLockstep(N, out, wallDt, most = STEP_MS) {
  const { race } = N, st = A(N).state;
  if (st.paused || st.countdown || race.done) return;
  out.simAcc += wallDt * st.speed;
  const t0 = performance.now();
  let steps = 0, t = t0;
  while (out.simAcc >= LOCKSTEP_DT && !over(race) && (steps < 6 || t - t0 < most)) {
    out.simAcc -= LOCKSTEP_DT; steps++;
    out.tick++; N.mid.tick();
    hostLockStep(/** @type {import('../net/lockstep.js').LockRace} */ (/** @type {unknown} */ (race)), N.held, N.rid, out);
    t = performance.now();
  }
  N.cost.ms += t - t0; N.cost.n += steps;
  owe(N, out, wallDt * st.speed);
  paceNow(N, out);
}
/** What there wasn't time for is let go of past a quarter of a second, never made up in a rush; where that goes on the race
 * is too fast for this device, and comes down a speed. @param {Net} N @param {Out} out @param {number} want */
function owe(N, out, want) {
  const O = out.owed, most = Math.max(LOCKSTEP_DT, A(N).state.speed * 0.25);
  O.want += want;
  if (out.simAcc > most) { O.lost += out.simAcc - most; out.simAcc = most; }
  if (O.want < A(N).state.speed * 3) return;
  if (O.lost > O.want * 0.15 && !out.fast && out.pick.lower()) limitSpeeds(A(N).root, out.pick.top);
  O.want = O.lost = 0;
}

/** @param {Net} N @param {Taken | null} [took] */
function attachHost(N, took = null) {
  const { race, S, me, rid, H } = N, api = A(N);
  const byPid = new Map(race.humans.map((r) => [r.pid, r]));
  const R = speedRules(S, race.runners.length);
  /** @type {Out} */
  const out = {
    own: me ? ownCtrls(me.idx) : null, pick: new SpeedPick(R), eff: 2, away: new Set(), heard: new Map(), sent: [], owed: { lost: 0, want: 0 },
    acc: 0, simAcc: 0, tick: 0, q: 0, fast: false, lastCtrl: new Map(), changes: [], log: [], logTo: 0, tell: false, snapUntil: 0,
    seq: new WeakMap(), nextSeq: 1, base: 0,
  };
  if (took) goOn(N, out, took);
  limitSpeeds(api.root, R.top); paceNow(N, out);
  const now = () => performance.now();
  H.askSpeed = (v) => { if (me || !out.pick.open) out.pick.want(S.pid, v, { host: true, running: running(N, out), now: now() }); paceNow(N, out); };
  N.side.offs.push(S.on('input', /** @param {string} pid @param {import('../net/protocol.js').Input} inp */ (pid, inp) => {
    if (inp.rid !== rid || out.still != null) return;
    if (inp.fill) out.tell = true;
    if (inp.resync) out.snapUntil = performance.now() + 2000;
    const r = byPid.get(pid); if (!r || r === me) return;
    applyInput(race, r, inp);
    const a = inp.ask ?? 0, v = a !== (out.heard.get(pid) ?? 0) ? askOf(a) : null;
    if (!v) return;
    out.heard.set(pid, a); out.pick.want(pid, v, { host: false, running: running(N, out), now: now() }); paceNow(N, out);
  }));
  const gone = (/** @type {string} */ pid) => {
    out.away.add(pid);
    const r = byPid.get(pid); if (!r || r.done) return;
    Object.assign(r.ctrl, { auto: true, follow: false, surge: false, steer: 0, touched: true });
    race.log(`${nameOf(r)} has dropped out. Auto-pace runs for them now.`, 'net', r);
  };
  N.side.offs.push(S.on('gone', gone));
  for (const pid of took?.away ?? []) gone(pid);
  N.side.offs.push(S.on('yield', /** @param {object} G2 */ (G2) => { handOver(N, /** @type {Sess} */ (G2)); }));
  N.side.offs.push(S.on('back', /** @param {string} pid */ (pid) => {
    out.away.delete(pid);
    const r = byPid.get(pid); if (r && !r.done) race.log(`${nameOf(r)} is back.`, 'net', r);
  }));
  let rafAt = performance.now(), bgAt = rafAt, goLeft = AUTO_GO_S;
  H.advance = (dt) => { hostStepLockstep(N, out, dt); };
  H.between = () => { N.mid.put(out.simAcc / LOCKSTEP_DT); };
  H.frame = (dt) => { rafAt = performance.now(); hostSend(N, out, dt); };
  N.side.timers.push(every(() => {
    const now = performance.now(), from = Math.max(bgAt, rafAt); bgAt = now;
    if (now - rafAt < 400 || api.state.ended) return;
    const wall = Math.min(2, (now - from) / 1000);
    hostStepLockstep(N, out, wall, STEP_BG_MS); hostSend(N, out, wall);
    if (over(race) && out.still == null) api.end();
  }, BG_MS));
  N.side.timers.push(every(() => {
    const b = find(api, '.overlay [data-o=go]');
    if (!b || goLeft < 0) { goLeft = -1; return; }
    if (--goLeft <= 0) { goLeft = -1; b.click(); } else b.textContent = `To the line (${goLeft})`;
  }, 1000));
  H.canFinish = () => {
    const left = race.humans.filter((r) => !r.done).length;
    if (left) api.app.toast(left === 1 ? 'One player is still running.' : `${left} players are still running.`);
    return !left;
  };
  // (run on to its end in slices, runOut.js: until the results go out the others hear of it as it stood, every BG_MS. Silent
  // that long the host would be taken for gone; told of the race hurried on, theirs would seem to have parted from it)
  H.hold = () => { out.still = raceChecksum(race); };
  H.doneHtml = () => {
    const left = race.humans.filter((r) => !r.done && r !== me);
    if (me?.out) return outCard(N, !left.length);
    return left.length && me ? meCard(me, `Waiting for ${left.map((r) => esc(nameOf(r))).join(', ')}. Results come up when every player is in.`) : null;
  };
  H.ended = () => { S.finish(finOf(race), race.cuts ? cutsOf(asCut(race)) : undefined, skyOf(race)); N.onEnd?.(); };
}

/** The host has gone and the race goes on from here: the clock, the speed and everyone's controls as they were.
 * @param {Net} N @param {Out} out @param {Taken} took */
function goOn(N, out, { tick, best, log }) {
  out.tick = out.logTo = tick; out.log = log.filter((c) => c.tick <= tick).sort((a, b) => a.tick - b.tick); out.base = best.from; out.changes = [...best.changes]; out.acc = 1e9;
  if (best.sp) { out.pick.speed = Math.min(best.sp, out.pick.top); out.eff = best.sp; }
  for (const h of N.held) {
    // (the others' controls were only ever run here, not set: they go on as they are until each is heard)
    if (h.r.idx !== N.me?.idx) Object.assign(h.want, h.ctrl);
    out.lastCtrl.set(h.r.idx, packCtrl(h.ctrl).key);
  }
}
/** This game was the host, wasn't heard for a while, and another has gone on with the race: on as a guest, from where they are.
 * @param {Net} N @param {Sess} S */
function handOver(N, S) {
  sideOff(N); N.S = S; N.host = false;
  A(N).root.classList.remove('mp-host'); A(N).root.classList.add('mp-guest');
  attachGuest(N, true);
  A(N).app.toast('Another player runs the race now.');
}
/** The race back to a moment that is past: what this game ran on its own after it never happened. @param {NetRace} race @param {number} t */
function rewind(race, t) {
  if (race.t <= t) return;
  race.t = t; race.done = false;
  for (const r of race.runners) {
    if (r.done && !r.out && r.time > t) { r.done = false; r.place = 0; }
    const n = r.splits.findIndex((x) => x > t);
    if (n >= 0) { r.splits.length = n; r.kmPlace.length = n; }
  }
  race.finishers = race.finishers.filter((r) => r.done);
  race.passT.forEach((x, i) => { if (x > t) race.passT[i] = -1; });
  race.events = race.events.filter((e) => e.t <= t);
}

/** @param {Net} N @param {Out} out @param {number} cd @param {number} sp */
function sendSnapshot(N, out, cd, sp) {
  const { race, S, rid } = N;
  const ev = race.events.slice(-6).map((e) => {
    let n = out.seq.get(e);
    if (n == null) out.seq.set(e, (n = out.nextSeq++));
    return [n, Math.round(e.t * 1000), e.type, e.who ?? '', e.text];
  });
  const all = out.q % 5 === 0, fin = all ? finOf(race) : finOf({ finishers: race.finishers.filter((r) => r.time > race.t - 4) });
  S.sendSnap(encodeSnapBin(race, { rid, q: out.q, cd, sp, fin, ev, cut: race.cuts ? cutsOf(asCut(race), all) : null }));
}

/** @param {Net} N @param {Out} out @param {number} dt */
function hostSend(N, out, dt) {
  const st = A(N).state;
  out.acc += dt * 1000;
  if (out.acc < frameMs(st.speed)) return;
  out.acc = 0; out.q++;
  out.pick.settle(running(N, out), performance.now()); paceNow(N, out);
  emitHostFrame(N, out, st.countdown ?? 0, st.paused || st.countdown ? 0 : st.speed);
  out.acc = 0;
}

/** the speed someone has asked for, as the others are told of it @param {Net} N @param {Out} out */
function askNow(N, out) {
  const a = out.pick.ask, run = a && running(N, out), r = a && N.race.humans.find((x) => x.pid === a.by);
  return a && run && r ? { v: a.v, idx: r.idx, yes: run.filter((p) => a.yes.has(p)).length, need: run.length } : null;
}

/** everything done in the race, or as much of it as goes in a message: for one who missed a part @param {Out} out */
function allOf(out) {
  const cut = out.log.length - MAX_LOCK_CHANGES;
  out.tell = false;
  return cut > 0 ? { changes: out.log.slice(cut), from: out.log[cut].tick } : { changes: out.log, from: 0 };
}

/** @param {Net} N @param {Out} out @param {number} cd @param {number} sp */
function emitHostFrame(N, out, cd, sp) {
  const { race, S, rid } = N, ask = askNow(N, out);
  out.sent.push(out.tick); if (out.sent.length > AGAIN + 1) out.sent.shift();
  const from = out.sent.length > AGAIN ? out.sent[0] : out.base;
  for (const c of out.changes) if (c.tick > out.logTo) out.log.push(c);
  out.logTo = out.tick;
  if (out.changes.length && out.changes[0].tick <= from) out.changes = out.changes.filter((c) => c.tick > from);
  S.sendSnap(encodeLockstepFrame({ rid, tick: out.tick, cd, sp, ck: out.still ?? raceChecksum(race), ...(out.tell && out.q % 5 === 0 ? allOf(out) : { changes: out.changes, from }), ask }));
  N.line?.show(ask);
  if (out.still == null && performance.now() < out.snapUntil && (sp <= 2 || out.q % 2)) sendSnapshot(N, out, cd, sp);
  if (out.q % 10 === 0) { holdOwn(N, out); const pb = find(A(N), '#h-pause'); if (pb && pb.textContent !== 'Leave') pb.textContent = 'Leave'; }
}

// -- guest -------------------------------------------------------------------------------
/** why this game last stopped running a race itself: for tools/online.cjs */ export const fell = { why: '' };
/** @param {Guest} G @param {string} why @returns {SnapMode} */
function toSnapMode(G, why) {
  if (G.mode.kind === 'snap') return G.mode;
  fell.why = `${why}, at ${G.mode.tick / 10} s of ${G.mode.known / 10}`;
  const mode = /** @type {SnapMode} */ ({ kind: 'snap', buf: [], lastQ: -1, playT: null, lastSeq: 0, applied: null });
  G.mode = mode;
  return mode;
}

/** @param {Net} N @param {boolean} [back] it was the host */
function attachGuest(N, back = false) {
  const { race, S, me, rid, H } = N, api = A(N);
  /** @type {Guest} */
  const G = {
    mode: { kind: 'lockstep', tick: 0, known: -1, cd: 0, sp: 0, at: new Follow(), begun: false, slow: 0, was: 0, changes: new Map(), ck: new Map(), gap: 0 },
    log: [],
    fin: new Map(), started: false, inAcc: 0, inQuiet: 0, inRepeat: 0, lastInput: '', effortSet: false, dipSends: 0,
    passK: new Int32Array(race.runners.length).fill(-1), told: nothingTold(), gone: false, t0: performance.now(), snapAt: 0, ask: 0, asks: 0, best: null, back,
  };
  if (back) { toSnapMode(G, 'it was the host'); G.started = true; }
  limitSpeeds(api.root, speedRules(S, race.runners.length).top);
  if (me) H.askSpeed = (v) => { if (S.lobby.gv && !me.done && !me.out) { G.ask = packAsk(v, ++G.asks); G.inAcc = 1e9; } };
  if (!back) api.state.paused = true;
  N.side.offs.push(S.on('snap', /** @param {unknown} m */ (m) => { onWire(N, G, m); }));
  N.side.offs.push(S.on('lobby', /** @param {{ rid: number, ph: string, res?: { fin: number[], cut?: number[], sky?: import('../net/skySync.js').Sky } }} L */ (L) => {
    if (race.done || G.gone || (L.rid === rid && L.ph === 'race')) return;
    if (L.rid === rid && L.res) { setFin(G, L.res.fin); hear(G.told, L.res.cut ?? []); finishAll(race, G); takeSky(race, L.res.sky); }
    if (!over(race) && (L.rid !== rid || !L.res)) {
      called(N, G, 'The race is over', 'The host\'s game has moved on from this race. Here\'s how it stood.', true);
    }
  }));
  N.side.offs.push(S.on('hostGone', /** @param {string} why */ (why) => {
    if (why !== 'offline') { hostLeft(N, G, false); return; }
    called(N, G, 'Connection lost', G.started ? 'The connection to the race didn\'t come back, so it\'s over here. Here\'s how it stood.' : 'The connection to the race didn\'t come back.', false);
  }));
  N.side.offs.push(S.on('handoff', () => { hostLeft(N, G, true); }));
  S.run = {
    on: () => G.started && !G.gone,
    able: () => !!me && !!G.best && G.mode.kind === 'lockstep' && G.mode.begun,
    ready: () => { const m = G.mode; while (m.kind === 'lockstep' && m.tick < m.known && !over(race)) if (!stepLockTick(N, G, m)) return false; return m.kind === 'lockstep'; },
  };
  N.side.offs.push(() => { S.run = null; });
  N.side.offs.push(S.on('taking', () => { if (S.run?.able() && G.best) S.sendSnap(encodeLockstepFrame({ rid, ...G.best, cd: 0 })); }));
  N.side.offs.push(S.on('newHost', /** @param {string} _pid @param {string} was */ (_pid, was) => { newHost(N, G, was); }));
  N.side.offs.push(S.on('host', /** @param {object} H2 */ (H2) => { takeOver(N, G, /** @type {Sess} */ (H2)); }));
  N.side.timers.push(every(() => { guestWait(N, G); }, 1000));
  const onVis = () => {
    if (!document.hidden || !me || me.done) return;
    Object.assign(me.ctrl, { surge: false, steer: 0, dip: false });
    const m = encodeInput(rid, { ...me.ctrl, effortSet: G.effortSet, ask: G.ask });
    S.sendInput(m); S.sendInput(m); G.lastInput = JSON.stringify(m);
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVis);
    N.side.offs.push(() => { document.removeEventListener('visibilitychange', onVis); });
  }
  H.onGo = () => { api.closeOverlay(); if (!G.started) waiting(N, G); return true; };
  H.canFinish = () => { api.app.toast('The race ends when the host\'s race ends.'); return false; };
  H.doneHtml = () => (me?.out ? outCard(N, false) : null) ?? (me && meCard(me, 'Results come up when the race is over.'));
  H.advance = (dt) => { advance(N, G, dt); };
  H.between = () => { if (G.mode.kind === 'lockstep') N.mid.put(Math.max(0, G.mode.at.pos - G.mode.tick)); }; // (from snapshots it's between them already)
}

/** This game goes on with the race: its host has gone, and it is the next in line. @param {Net} N @param {Guest} G @param {Sess} S */
function takeOver(N, G, S) {
  const m = G.mode, best = G.best, api = A(N);
  if (m.kind !== 'lockstep' || !best) return;
  sideOff(N); N.S = S; N.host = true; goesOn(N, S.prev);
  api.root.classList.remove('mp-guest'); api.root.classList.add('mp-host');
  find(api, '.mp-lag')?.remove();
  delete N.H.onGo;
  attachHost(N, { tick: m.tick, best, log: G.log, away: S.gone ?? [] });
  N.H.frame?.(0);
  if (over(N.race)) N.H.ended?.();
}
/** Another player's game goes on with it: it is told of this one's controls afresh. @param {Net} N @param {Guest} G @param {string} [was] the last host */
function newHost(N, G, was) {
  G.lastInput = ''; G.inAcc = G.inQuiet = 1e9; G.ask = 0; G.snapAt = performance.now();
  if (G.mode.kind === 'snap') Object.assign(G.mode, { lastQ: -1, lastSeq: 0, buf: [] });
  N.line?.show(null); goesOn(N, was);
}
/** @param {Net} N @param {string | null} [pid] the host who has gone */
function goesOn(N, pid) {
  const r = N.race.humans.find((h) => h.pid === pid);
  A(N).app.toast(`${r ? nameOf(r) : 'The host'} has left. The race goes on.`);
}

/** @param {Guest} G @param {number[]} f */
function setFin(G, f) {
  for (let i = 0; i < f.length; i += 3) G.fin.set(f[i], { time: f[i + 1] / 1000, place: f[i + 2] });
}

/** @param {Guest} G @param {LockMode} mode @param {import('../net/protocol.js').LockFrame} lf */
function onLockFrame(G, mode, lf) {
  G.snapAt = performance.now();
  // what was done between what's known and this can't be told: come late, or too many messages lost
  if (lf.from == null ? !mode.begun && lf.tick > 30 : lf.from > Math.max(0, mode.known)) {
    // (one in the race has it told again, and goes on from where it was)
    if (!mode.begun) toSnapMode(G, 'come late');
    else if (!mode.gap) { mode.gap = G.snapAt; G.inAcc = 1e9; } else if (G.snapAt - mode.gap > FILL_MS) toSnapMode(G, 'messages lost');
    return;
  }
  mode.gap = 0;
  if (!G.best || lf.tick >= G.best.tick) G.best = { tick: lf.tick, from: lf.from ?? 0, sp: lf.sp ?? mode.sp, ck: lf.ck, changes: lf.changes };
  if (lf.cd != null) mode.cd = lf.cd;
  if (lf.sp != null) mode.sp = lf.sp;
  if (lf.tick >= mode.known) mode.at.heard(lf.tick, mode.sp);
  mode.begun = true;
  mode.known = Math.max(mode.known, lf.tick);
  mode.ck.set(lf.tick, lf.ck);
  if (mode.ck.size > 400) mode.ck.delete(/** @type {number} */ (mode.ck.keys().next().value));
  for (const ch of lf.changes) {
    if (ch.tick <= mode.tick) continue;
    let list = mode.changes.get(ch.tick);
    if (!list) mode.changes.set(ch.tick, (list = []));
    if (!list.some((x) => x.idx === ch.idx)) { list.push(ch); G.log.push(ch); }
  }
}

/** @param {Net} N @param {Guest} G @param {SnapMode} mode @param {import('../net/protocol.js').SnapData} s */
function onSnapFrame(N, G, mode, s) {
  if (s.q <= mode.lastQ) return;
  mode.lastQ = s.q;
  if (G.back) { G.back = false; rewind(N.race, s.t); }
  const snap = /** @type {Snap} */ ({ ...s, at: (G.snapAt = performance.now()) });
  mode.buf.push(snap); if (mode.buf.length > 40) mode.buf.shift();
  if (s.f) setFin(G, s.f);
  if (N.race.cuts) { hear(G.told, s.c); putBack(asCut(N.race), G.told, (r) => readFlags(s.r[r.idx * PER + 4]).done, s.t); }
  for (const e of s.ev) {
    if (e.seq <= mode.lastSeq) continue;
    mode.lastSeq = e.seq;
    if (N.race.events.some((x) => x.text === e.text && Math.abs(x.t - e.t) < 0.01)) continue; // (told by the last host already)
    N.race.events.push({ t: e.t, text: e.text, type: /** @type {import('../sim/types.js').LogType} */ (e.type), who: e.who, net: true });
    if (N.race.events.length > 200) N.race.events.shift();
  }
  const me = N.me, h = me && s.h.find((x) => x.idx === me.idx);
  if (!me || !h) return;
  me.target = h.target; me.contact = h.contact; me.bonks = h.bonks;
  if (h.touched) me.ctrl.touched = true;
  if (me.ctrl.dialSet) G.effortSet = true;
  if (!G.effortSet) { me.ctrl.effort = h.effort; mode.applied = h.effort; }
}

/** @param {Net} N @param {Guest} G @param {unknown} m */
function onWire(N, G, m) {
  const frame = decodeWireFrame(m, N.race.runners.length);
  if (frame?.rid !== N.rid) return;
  if (frame.kind === 'lockstep') N.line?.show(frame.ask ?? null);
  switch (frame.kind) {
    case 'lockstep':
      if (G.mode.kind === 'lockstep') onLockFrame(G, G.mode, frame);
      break;
    case 'snap':
      if (G.mode.kind === 'lockstep') {
        if (G.mode.begun) return;
        onSnapFrame(N, G, toSnapMode(G, 'told where everyone is before the start'), frame);
      } else {
        onSnapFrame(N, G, G.mode, frame);
      }
      break;
  }
}

/** @param {Net} N @param {Guest} G */
function guestWait(N, G) {
  const api = A(N);
  if (G.gone || N.race.done || api.state.ended) return;
  const now = performance.now();
  if (!G.started) {
    const w = find(api, '#mp-wait-t');
    if (now - G.t0 > START_GIVEUP_MS) called(N, G, 'No start', 'The race never got going, so it\'s off.', true);
    else if (w && now - G.t0 > START_SLOW_MS) w.textContent = 'The host hasn\'t started yet. You can wait, or leave.';
    return;
  }
  const quiet = now - G.snapAt;
  if (quiet > LAG_GIVEUP_MS) { called(N, G, 'The race stopped', 'Nothing has come from the host\'s race for a minute, so it\'s over here. Here\'s how it stood.', true); return; }
  let lag = find(api, '.mp-lag');
  if (quiet <= LAG_MS) { lag?.remove(); return; }
  if (!lag) {
    lag = document.createElement('div'); lag.className = 'mp-lag';
    lag.innerHTML = '<span></span><button class="cbtn" data-lag="leave">Leave</button>';
    api.root.appendChild(lag);
    lag.onclick = (e) => { if (/** @type {Element} */ (e.target).closest('[data-lag]')) leave(N); };
  }
  /** @type {ChildNode} */ (lag.firstChild).textContent = `Waiting for the host's race: nothing for ${Math.round(quiet / 1000)} s.`;
}

/** @param {Net} N @param {Guest} G @param {LockMode} mode */
function stepLockTick(N, G, mode) {
  const { race } = N;
  mode.tick++; N.mid.tick();
  const chs = mode.changes.get(mode.tick);
  if (chs) mode.changes.delete(mode.tick);
  lockStep(/** @type {import('../net/lockstep.js').LockRace} */ (/** @type {unknown} */ (race)), N.held, N.rid, chs);
  const ck = mode.ck.get(mode.tick);
  if (ck != null) { mode.ck.delete(mode.tick); if (ck !== raceChecksum(race)) { toSnapMode(G, 'the race came out differently'); return false; } }
  return true;
}

/** @param {Net} N @param {Guest} G @param {LockMode} mode @param {number} dt */
function advanceLockstep(N, G, mode, dt) {
  if (!mode.begun) return;
  const api = A(N), { race } = N, rate = mode.at.shown;
  start(N, G, mode.cd, mode.known * LOCKSTEP_DT);
  if (rate && rate !== api.state.speed) api.setSpeed(rate, false);
  if (!G.started || over(race)) return;
  const to = Math.floor(mode.at.on(dt, mode.known)), t0 = performance.now();
  let steps = 0, t = t0;
  while (mode.tick < to && !over(race) && (steps < 6 || t - t0 < STEP_MS)) {
    steps++;
    if (!stepLockTick(N, G, mode)) return;
    t = performance.now();
  }
  N.cost.ms += t - t0; N.cost.n += steps;
  if (mode.tick < to) { mode.at.pos = mode.tick; behind(G, mode, dt); }
}
/** No time to run it all: where that goes on and it falls further behind, this device is told where everyone is instead of
 * running the race itself, and stays with the others. @param {Guest} G @param {LockMode} mode @param {number} dt */
function behind(G, mode, dt) {
  const late = mode.at.late();
  if (late < 1.5) { mode.slow = 0; return; }
  if (!mode.slow) mode.was = late;
  mode.slow += dt;
  if (mode.slow < 3) return;
  if (late > mode.was - 1) toSnapMode(G, `too slow, ${late.toFixed(1)} s behind`); else mode.slow = 0;
}

/** @param {Net} N @param {Guest} G @param {SnapMode} mode @param {number} dt */
function advanceSnap(N, G, mode, dt) {
  const { buf } = mode, L = buf.at(-1);
  if (!L) return;
  const api = A(N), rate = L.sp;
  start(N, G, L.cd, L.t);
  if (rate && rate !== api.state.speed) api.setSpeed(rate, false);
  const playT = (mode.playT = playAt(mode, L, dt));
  let a = buf[0], b = null;
  for (const s of buf) { if (s.t <= playT) a = s; else { b = s; break; } }
  while (buf.length > 2 && buf[1].t < a.t) buf.shift();
  const u = b && b.t > a.t ? (playT - a.t) / (b.t - a.t) : 0;
  const ex = b ? 0 : Math.min(0.6, Math.max(0, playT - a.t));
  place(N, G, { a, b, u, ex, playT });
  if (rate) N.race.weather?.step(dt * rate);
}

/** @param {Net} N @param {Guest} G @param {number} dt */
function advance(N, G, dt) {
  if (G.gone) return;
  sendInput(N, G, dt);
  switch (G.mode.kind) {
    case 'lockstep': advanceLockstep(N, G, G.mode, dt); break;
    case 'snap': advanceSnap(N, G, G.mode, dt); break;
  }
}

/** @param {Net} N @param {Guest} G @param {number} cdVal @param {number} tVal */
function start(N, G, cdVal, tVal) {
  const api = A(N);
  if (cdVal > 0 && !G.started) {
    let cd = find(api, '.countdown');
    if (!cd) { api.overlay('<div class="countdown"></div>').style.background = 'transparent'; cd = find(api, '.countdown'); }
    /** @type {HTMLElement} */ (cd).textContent = String(cdVal);
  }
  if (!G.started && tVal > 0) { G.started = true; api.closeOverlay(); api.state.paused = false; }
}

/** @param {SnapMode} mode @param {Snap} L @param {number} dt */
function playAt(mode, L, dt) {
  const rate = L.sp, hostNow = L.t + (rate * (performance.now() - L.at)) / 1000, target = hostNow - rate * DELAY;
  let p = mode.playT;
  if (p == null || Math.abs(target - p) > Math.max(2, rate * 1.5)) p = target;
  else p += dt * rate + (target - p) * Math.min(1, dt * 1.5);
  return clamp(p, mode.buf[0].t, L.t + rate * 0.6);
}

/** @typedef {{ a: Snap, b: Snap | null, u: number, ex: number, playT: number }} Span */
/** @param {Net} N @param {Guest} G @param {Span} sp */
function place(N, G, sp) {
  const { race, me } = N, prevT = race.t;
  race.t = Math.max(race.t, sp.playT);
  for (const x of race.runners) placeOne(race, G, x, sp);
  if (race.cuts) takeCuts(asCut(race), G.told);
  if (me) {
    const T = race.track, s = Math.max(0, me.s);
    me.vEq = me.v * T.cost(s, me.ph, me.l - T.widthAt(s) / 2) * (me.draft ? T.draftK[T.idx(s)] : 1);
  }
  const o = race.order;
  for (let i = 1; i < o.length; i++) {
    const x = o[i]; let j = i - 1;
    while (j >= 0 && o[j].s < x.s) { o[j + 1] = o[j]; j--; }
    o[j + 1] = x;
  }
  o.forEach((x, i) => { tally(race, G, x, i, prevT); });
}

/** @param {NetRace} race @param {Runner} x @param {number} bits */
function applyFlags(race, x, bits) {
  const f = readFlags(bits);
  x.bonk = f.bonk; x.blocked = f.blocked; x.draft = f.draft; x.lean = f.lean;
  if (f.lean > 0 && x.dipAt == null) x.dipAt = x.s;
  if (f.fall && !x.fall) x.fall = { t0: race.t, dur: 2.6, side: f.side };
  else if (!f.fall && x.fall) x.fall = null;
}

/** @param {NetRace} race @param {Guest} G @param {Runner} x @param {Span} sp */
function placeOne(race, G, x, { a, b, u, ex }) {
  const k = x.idx * PER, src = b && u > 0.5 ? b : a, s0 = x.s;
  x.s = b ? lerp(a.r[k], b.r[k], u) : a.r[k] + a.r[k + 2] * ex;
  x.l = b ? lerp(a.r[k + 1], b.r[k + 1], u) : a.r[k + 1];
  if (x.s > s0 && x.s - s0 < 60) race.track.churn(s0, x.s, x.l - race.track.widthAt(x.s) / 2);
  x.v = b ? lerp(a.r[k + 2], b.r[k + 2], u) : a.r[k + 2];
  const w0 = x.w;
  x.w = src.r[k + 3] * wholeReserve(x);
  if (x.ph.kick && !x.kickOpen && race.D - x.s <= x.ph.kickM) { x.kickOpen = true; x.kickLeft = clamp(x.w - w0, 0, x.ph.kick); } // (what came in is what they had)
  applyFlags(race, x, src.r[k + 4]);
  const S = race.steeple;
  if (S) { let j = 0; while (j < S.jumps.length && S.jumps[j].at + 4.5 < x.s) j++; x.nj = j; }
  const F = G.fin.get(x.idx);
  if (F && !x.done && race.t >= F.time - 0.05) { finish(race, x, F); race.finishers.sort((p, q) => p.place - q.place); }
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
  if (race.cuts) { race.t = Math.max(race.t, ...[...G.told.outs.values()].map((o) => o.t)); takeCuts(asCut(race), G.told); }
  if (race.runners.every((r) => r.done)) race.done = true;
}

/** how often a guest's controls go out @param {number} sp */
const inputMs = (sp) => (sp > 2 ? INPUT_MS / 2 : INPUT_MS);
/** @param {Net} N @param {Guest} G @param {number} dt */
function sendInput(N, G, dt) {
  const { me } = N, resync = G.mode.kind === 'snap', fill = G.mode.kind === 'lockstep' && G.mode.gap > 0;
  G.inAcc += dt * 1000; G.inQuiet += dt * 1000;
  if (!me) {
    if ((resync || fill) && G.inQuiet >= 500) { G.inQuiet = 0; N.S.sendInput(encodeInput(N.rid, { resync, fill })); }
    return;
  }
  if (G.inAcc < inputMs(A(N).state.speed)) return;
  G.inAcc = 0;
  const c = me.ctrl, applied = G.mode.kind === 'snap' ? G.mode.applied : null;
  if (c.dialSet || (applied != null && c.effort !== applied)) G.effortSet = true;
  if (c.dip && ++G.dipSends > 5) { c.dip = false; G.dipSends = 0; }
  const m = encodeInput(N.rid, { ...c, effortSet: G.effortSet, resync, fill, ask: G.ask }), key = JSON.stringify(m);
  if (key !== G.lastInput) { G.lastInput = key; G.inRepeat = 1; }
  else if (G.inRepeat > 0) G.inRepeat--;
  else if (G.inQuiet < (resync || fill ? 1000 : 5000)) return; // (the host sends where everyone is for two seconds after each)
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

/** @param {Net} N @param {Guest} G @param {boolean} lobbyOn */
function hostLeft(N, G, lobbyOn) {
  called(N, G, 'The host has left', G.started ? 'The race is over: there\'s nobody to run it. Here\'s how it stood.' : 'The race hadn\'t started.', lobbyOn);
}

/** @param {NetRace} race @param {Runner} r */
function toGo(race, r) {
  if (r.out) return `Out at cut ${r.out.cut.k}`;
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
  const rows = shown.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${list.indexOf(r) + 1}</td>\
<td>${esc(r.isPlayer ? nameOf(r) : shortName(r.ath))}</td><td class="tm">${esc(r.team?.short ?? '')}</td>\
<td>${toGo(race, r)}</td></tr>`).join('');
  const foot = lobbyOn && onLobby ? '<button class="btn go" data-o="lobby">Back to the lobby</button><button class="btn ghost" \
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
