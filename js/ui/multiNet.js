// An online race on the race screen (see multi.js): the host runs it in deterministic
// lockstep and broadcasts 7-byte frames; guests run the same race locally, falling back
// to binary delta snapshots only on late join or checksum drift.

import { Between } from './between.js';
import { esc, clamp, lerp, fmtTime, ordinal } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { or } from './pageKit.js';
import {
  decodeWireFrame, encodeSnapBin, encodeInput, applyInput, readFlags, finOf, PER,
  LOCKSTEP_DT, raceChecksum, encodeLockstepFrame,
} from '../net/protocol.js';
import { holdCtrls, hostLockStep, lockStep } from '../net/lockstep.js';
import { cutsOf, hear, nothingTold, putBack, takeCuts } from '../net/cutSync.js';
import { skyOf, takeSky } from '../net/skySync.js';
import { outHtml } from './cutHud.js';
import { padHelp } from './raceSheet.js';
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
 *   contact: number, bonks: number, ph: { vmax: number, dprime: number }, done: boolean, place: number, curPlace: number, time: number,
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
 * @typedef {{ classList: DOMTokenList, appendChild(n: Node): Node, querySelector?: (sel: string) => HTMLElement | null }} Root
 * @typedef {{ root: Root, state: RaceState, app: { toast(s: string): void }, setSpeed(v: number, b: boolean): void,
 *   overlay(html: string): HTMLElement, closeOverlay(): void, end(): void, cleanup(): void }} Api
 * @typedef {{ pid: string, lobby: { rid: number, chat?: Line[] }, chat?: Line[], say(t: string): boolean, on(ev: string, f: (...a: never[]) => void): () => void,
 *   sendSnap(m: unknown): void, sendInput(m: unknown): void, finish(f: unknown, cut?: number[], sky?: import('../net/skySync.js').Sky): void }} Sess
 * @typedef {{ p: string, nm: string, t: string }} Line
 * @typedef {{ host: boolean, onLeave?: () => void, onLobby?: (() => void) | null, outLabel?: string }} NetOpts
 * @typedef {{ attach(a: Api): void, onKey(e: KeyboardEvent): boolean, keysHtml(): string,
 *   evText(ev: RaceEvent): string | null, menu(): void, cleanup(): void, frame?: (dt: number) => void,
 *   canFinish?: () => boolean, hold?: () => void, doneHtml?: () => string | null, ended?: () => void, onGo?: () => boolean,
 *   advance?: (dt: number) => void, between?: () => void, drawn?: () => void, spectate?: () => void }} NetHooks
 * @typedef {{ race: NetRace, S: Sess, host: boolean, onLeave?: () => void, onLobby: (() => void) | null,
 *   outLabel: string, me: Runner | null, rid: number, held: import('../net/lockstep.js').Held[], api: Api | null,
 *   offs: (() => void)[], timers: ReturnType<typeof setInterval>[], H: NetHooks, mid: Between }} Net
 * @typedef {import('../net/protocol.js').LockChange} LockChange
 * @typedef {import('../net/protocol.js').SnapData & { at: number }} Snap
 * @typedef {{ time: number, place: number }} Fin
 * @typedef {{ kind: 'lockstep', tick: number, hostTick: number, cd: number, sp: number, acc: number,
 *   changes: Map<number, LockChange[]>, ck: Map<number, number> }} LockMode
 * @typedef {{ kind: 'snap', buf: Snap[], lastQ: number, playT: number | null, lastSeq: number, applied: number | null }} SnapMode
 * @typedef {LockMode | SnapMode} SyncMode
 * @typedef {{ mode: SyncMode, fin: Map<number, Fin>, started: boolean,
 *   inAcc: number, inQuiet: number, inRepeat: number, lastInput: string, effortSet: boolean,
 *   dipSends: number, passK: Int32Array, told: import('../net/cutSync.js').Told, gone: boolean, t0: number, snapAt: number }} Guest
 * @typedef {{ acc: number, simAcc: number, tick: number, q: number, fast: boolean, lastCtrl: Map<number, string>,
 *   changes: LockChange[], snapUntil: number, seq: WeakMap<object, number>, nextSeq: number,
 *   cdSent: number, spSent: number, lastFrameTick: number, still?: number }} Out
 */

/** @param {{ pname?: string, ath: { first: string, last: string, mono?: boolean } }} r */
export const nameOf = (r) => or(r.pname, shortName(r.ath));

const SNAP_MS = 200, INPUT_MS = 100, DELAY = 0.25;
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
  ['V', 'Side view or behind.'], ['Esc', 'Leave the race. It doesn\'t pause: the others are still running.']];

/** @param {object} raceIn @param {object} session @param {NetOpts} opts @returns {NetHooks} */
export function netHooks(raceIn, session, { host, onLeave, onLobby = null, outLabel = 'Back to the menu' }) {
  const race = /** @type {NetRace} */ (raceIn), S = /** @type {Sess} */ (session);
  const me = race.humans.find((r) => r.pid === S.pid) ?? null, run = /** @type {import('../sim/race.js').Race} */ (/** @type {unknown} */ (race));
  /** @type {Net} */
  const N = {
    race, S, host, onLeave, onLobby, outLabel, me, rid: S.lobby.rid,
    held: holdCtrls(/** @type {import('../net/lockstep.js').LockRace} */ (/** @type {unknown} */ (race))),
    api: null, offs: [], timers: [], H: /** @type {NetHooks} */ ({}), mid: new Between(race),
  };
  if (me) race.localId = me.ath.id;
  race.online = true;
  N.H.drawn = () => { N.mid.back(); };
  Object.assign(N.H, {
    /** @param {Api} a */
    attach(a) {
      N.api = a;
      a.root.classList.add('mp-net', host ? 'mp-host' : 'mp-guest');
      a.setSpeed(2, false);
      if (host) attachHost(N); else attachGuest(N);
      if (race.cuts && !me) chat(N);
      const pb = find(a, '#h-pause'); if (pb) { pb.textContent = 'Leave'; pb.title = 'Leave the race (Esc)'; }
    },
    /** @param {KeyboardEvent} e */
    onKey: (e) => !host && /^Digit[1-6]$/.test(e.code),
    keysHtml: () => `${padHelp({ jumps: hasJumps(run), rolls: hasRolls(run) }, !!me && hasCalls(run, /** @type {any} */ (me)), false)}<div class="keys k">${KEYS.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join('')}</div>`,
    /** @param {RaceEvent} ev */
    evText: (ev) => ((ev.type === 'player' && ev.who && ev.who !== race.localId) || (ev.net && (ev.type === 'weather' || ev.type === 'info')) ? null : ev.text),
    menu: () => menu(N),
    ...(race.cuts ? { spectate: () => chat(N) } : {}),
    cleanup() {
      for (const f of N.offs) f(); N.offs.length = 0;
      for (const t of N.timers) clearInterval(t); N.timers.length = 0;
      if (N.api) find(N.api, '.mp-lag')?.remove();
      N.api?.root.classList.remove('mp-net', 'mp-host', 'mp-guest');
    },
  });
  return N.H;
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

// -- host --------------------------------------------------------------------------------
/** @param {Net} N @param {Out} out @param {number} wallDt */
function hostStepLockstep(N, out, wallDt) {
  const { race } = N, st = A(N).state;
  if (st.paused || st.countdown || race.done) return;
  out.simAcc += wallDt * st.speed;
  for (let steps = 0; out.simAcc >= LOCKSTEP_DT && !over(race) && steps < 40; steps++) {
    out.simAcc -= LOCKSTEP_DT;
    out.tick++; N.mid.tick();
    hostLockStep(/** @type {import('../net/lockstep.js').LockRace} */ (/** @type {unknown} */ (race)), N.held, N.rid, out);
  }
}

/** @param {Net} N */
function attachHost(N) {
  const { race, S, me, rid, H } = N, api = A(N);
  const byPid = new Map(race.humans.map((r) => [r.pid, r]));
  /** @type {Out} */
  const out = {
    acc: 0, simAcc: 0, tick: 0, q: 0, fast: false, lastCtrl: new Map(), changes: [], snapUntil: 0,
    seq: new WeakMap(), nextSeq: 1, cdSent: -1, spSent: -1, lastFrameTick: -1,
  };
  N.offs.push(S.on('input', /** @param {string} pid @param {import('../net/protocol.js').Input} inp */ (pid, inp) => {
    if (inp.rid !== rid || out.still != null) return;
    if (inp.resync) out.snapUntil = performance.now() + 2000;
    const r = byPid.get(pid); if (r && r !== me) applyInput(race, r, inp);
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
  H.between = () => { N.mid.put(out.simAcc / LOCKSTEP_DT); };
  H.frame = (dt) => { rafAt = performance.now(); hostSend(N, out, dt); };
  N.timers.push(every(() => {
    const now = performance.now(), from = Math.max(bgAt, rafAt); bgAt = now;
    if (now - rafAt < 400 || api.state.ended) return;
    const wall = Math.min(2, (now - from) / 1000);
    hostStepLockstep(N, out, wall); hostSend(N, out, wall);
    if (over(race) && out.still == null) api.end();
  }, BG_MS));
  N.timers.push(every(() => {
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
  H.ended = () => { S.finish(finOf(race), race.cuts ? cutsOf(asCut(race)) : undefined, skyOf(race)); };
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
  const { race } = N, api = A(N), st = api.state;
  out.acc += dt * 1000;
  // (with every player out of a guillotine race it goes on at its pace: they may be watching, and the host can skip)
  if (!out.fast && out.still == null && !race.done && race.humans.every((r) => r.done) && !race.humans.every((r) => r.out)) {
    out.fast = true;
    if (st.speed < 8) api.setSpeed(8, false);
  }
  if (out.acc < SNAP_MS) return;
  out.acc = 0; out.q++;
  emitHostFrame(N, out, st.countdown ?? 0, st.paused || st.countdown ? 0 : st.speed);
}

/** @param {Net} N @param {Out} out @param {number} cd @param {number} sp */
function emitHostFrame(N, out, cd, sp) {
  const { race, S, rid } = N, sayCs = out.q % 10 === 1;
  const cdOut = sayCs || cd !== out.cdSent ? cd : null, spOut = sayCs || sp !== out.spSent ? sp : null;
  out.cdSent = cd; out.spSent = sp;
  S.sendSnap(encodeLockstepFrame({ rid, tick: out.tick, cd: cdOut, sp: spOut, ck: out.still ?? raceChecksum(race), changes: out.changes }));
  const cut = out.lastFrameTick;
  if (out.changes.length) out.changes = out.changes.filter((c) => c.tick > cut);
  out.lastFrameTick = out.tick;
  if (out.still == null && performance.now() < out.snapUntil) sendSnapshot(N, out, cd, sp);
  if (out.q % 10 === 0) { const pb = find(A(N), '#h-pause'); if (pb && pb.textContent !== 'Leave') pb.textContent = 'Leave'; }
}

// -- guest -------------------------------------------------------------------------------
/** @param {Guest} G @returns {SnapMode} */
function toSnapMode(G) {
  if (G.mode.kind === 'snap') return G.mode;
  const mode = /** @type {SnapMode} */ ({ kind: 'snap', buf: [], lastQ: -1, playT: null, lastSeq: 0, applied: null });
  G.mode = mode;
  return mode;
}

/** @param {Net} N */
function attachGuest(N) {
  const { race, S, me, rid, H } = N, api = A(N);
  /** @type {Guest} */
  const G = {
    mode: { kind: 'lockstep', tick: 0, hostTick: -1, cd: 0, sp: 0, acc: 0, changes: new Map(), ck: new Map() },
    fin: new Map(), started: false, inAcc: 0, inQuiet: 0, inRepeat: 0, lastInput: '', effortSet: false, dipSends: 0,
    passK: new Int32Array(race.runners.length).fill(-1), told: nothingTold(), gone: false, t0: performance.now(), snapAt: 0,
  };
  api.state.paused = true;
  N.offs.push(S.on('snap', /** @param {unknown} m */ (m) => { onWire(N, G, m); }));
  N.offs.push(S.on('lobby', /** @param {{ rid: number, ph: string, res?: { fin: number[], cut?: number[], sky?: import('../net/skySync.js').Sky } }} L */ (L) => {
    if (race.done || G.gone || (L.rid === rid && L.ph === 'race')) return;
    if (L.rid === rid && L.res) { setFin(G, L.res.fin); hear(G.told, L.res.cut ?? []); finishAll(race, G); takeSky(race, L.res.sky); }
    if (!over(race) && (L.rid !== rid || !L.res)) {
      called(N, G, 'The race is over', 'The host\'s game has moved on from this race. Here\'s how it stood.', true);
    }
  }));
  N.offs.push(S.on('hostGone', /** @param {string} why */ (why) => {
    if (why !== 'offline') { hostLeft(N, G, false); return; }
    called(N, G, 'Connection lost', G.started ? 'The connection to the race didn\'t come back, so it\'s over here. Here\'s how it stood.' : 'The connection to the race didn\'t come back.', false);
  }));
  N.offs.push(S.on('handoff', () => { hostLeft(N, G, true); }));
  N.timers.push(every(() => { guestWait(N, G); }, 1000));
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
  H.onGo = () => { api.closeOverlay(); if (!G.started) waiting(N, G); return true; };
  H.canFinish = () => { api.app.toast('The race ends when the host\'s race ends.'); return false; };
  H.doneHtml = () => (me?.out ? outCard(N, false) : null) ?? (me && meCard(me, 'Results come up when the race is over.'));
  H.advance = (dt) => { advance(N, G, dt); };
  H.between = () => { if (G.mode.kind === 'lockstep') N.mid.put(G.mode.acc / LOCKSTEP_DT); }; // (from snapshots it's between them already)
}

/** @param {Guest} G @param {number[]} f */
function setFin(G, f) {
  for (let i = 0; i < f.length; i += 3) G.fin.set(f[i], { time: f[i + 1] / 1000, place: f[i + 2] });
}

/** @param {Guest} G @param {LockMode} mode @param {import('../net/protocol.js').LockFrame} lf */
function onLockFrame(G, mode, lf) {
  G.snapAt = performance.now();
  if (mode.hostTick < 0 && lf.tick > 30) { toSnapMode(G); return; }
  if (lf.tick > mode.hostTick) mode.hostTick = lf.tick;
  mode.ck.set(lf.tick, lf.ck);
  if (mode.ck.size > 200) mode.ck.delete(/** @type {number} */ (mode.ck.keys().next().value));
  if (lf.cd != null) mode.cd = lf.cd;
  if (lf.sp != null) mode.sp = lf.sp;
  for (const ch of lf.changes) {
    if (ch.tick <= mode.tick) continue;
    let list = mode.changes.get(ch.tick);
    if (!list) mode.changes.set(ch.tick, (list = []));
    if (!list.some((x) => x.idx === ch.idx)) list.push(ch);
  }
}

/** @param {Net} N @param {Guest} G @param {SnapMode} mode @param {import('../net/protocol.js').SnapData} s */
function onSnapFrame(N, G, mode, s) {
  if (s.q <= mode.lastQ) return;
  mode.lastQ = s.q;
  const snap = /** @type {Snap} */ ({ ...s, at: (G.snapAt = performance.now()) });
  mode.buf.push(snap); if (mode.buf.length > 40) mode.buf.shift();
  if (s.f) setFin(G, s.f);
  if (N.race.cuts) { hear(G.told, s.c); putBack(asCut(N.race), G.told, (r) => readFlags(s.r[r.idx * PER + 4]).done, s.t); }
  for (const e of s.ev) {
    if (e.seq <= mode.lastSeq) continue;
    mode.lastSeq = e.seq;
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
  switch (frame.kind) {
    case 'lockstep':
      if (G.mode.kind === 'lockstep') onLockFrame(G, G.mode, frame);
      break;
    case 'snap':
      if (G.mode.kind === 'lockstep') {
        if (G.mode.hostTick >= 0) return;
        onSnapFrame(N, G, toSnapMode(G), frame);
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
  mode.acc -= LOCKSTEP_DT; mode.tick++; N.mid.tick();
  const chs = mode.changes.get(mode.tick);
  if (chs) mode.changes.delete(mode.tick);
  lockStep(/** @type {import('../net/lockstep.js').LockRace} */ (/** @type {unknown} */ (race)), N.held, N.rid, chs);
  const ck = mode.ck.get(mode.tick);
  if (ck != null) { mode.ck.delete(mode.tick); if (ck !== raceChecksum(race)) { toSnapMode(G); return false; } }
  return true;
}

/** @param {Net} N @param {Guest} G @param {LockMode} mode @param {number} dt */
function advanceLockstep(N, G, mode, dt) {
  if (mode.hostTick < 0) return;
  const api = A(N), { race } = N, rate = mode.sp;
  start(N, G, mode.cd, mode.hostTick * LOCKSTEP_DT);
  if (rate && rate !== api.state.speed) api.setSpeed(rate, false);
  if (!G.started || over(race)) return;
  const behind = mode.hostTick - mode.tick;
  mode.acc += dt * (rate || 2) * (behind > 6 ? Math.min(10, 1.5 + behind / 40) : 1);
  for (let steps = 0; mode.acc >= LOCKSTEP_DT && mode.tick < mode.hostTick && !over(race) && steps < 40; steps++) {
    if (!stepLockTick(N, G, mode)) return;
  }
  if (mode.tick >= mode.hostTick && mode.acc > LOCKSTEP_DT) mode.acc = LOCKSTEP_DT;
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
  x.w = src.r[k + 3] * x.ph.dprime;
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

/** @param {Net} N @param {Guest} G @param {number} dt */
function sendInput(N, G, dt) {
  const { me } = N, resync = G.mode.kind === 'snap';
  G.inAcc += dt * 1000; G.inQuiet += dt * 1000;
  if (!me) {
    if (resync && G.inQuiet >= 500) { G.inQuiet = 0; N.S.sendInput(encodeInput(N.rid, { resync: true })); }
    return;
  }
  if (G.inAcc < INPUT_MS) return;
  G.inAcc = 0;
  const c = me.ctrl, applied = G.mode.kind === 'snap' ? G.mode.applied : null;
  if (c.dialSet || (applied != null && c.effort !== applied)) G.effortSet = true;
  if (c.dip && ++G.dipSends > 5) { c.dip = false; G.dipSends = 0; }
  const m = encodeInput(N.rid, { ...c, effortSet: G.effortSet, resync }), key = JSON.stringify(m);
  if (key !== G.lastInput) { G.lastInput = key; G.inRepeat = 1; }
  else if (G.inRepeat > 0) G.inRepeat--;
  else if (G.inQuiet < 5000) return;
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
