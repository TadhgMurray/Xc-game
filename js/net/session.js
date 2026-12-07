// A multiplayer session: one room code, one host, a few guests. It knows nothing about the
// screen or the race itself; the lobby (js/ui/lobby.js) and the race screen
// (js/ui/multi.js) listen to it.
//
// The host keeps the lobby: the race settings and who is in, and says it again every second
// (so a lost message costs nothing, and someone who joins late hears it). Guests say who they
// are every second. A player not heard from for a few seconds has gone.
//
// Events (session.on(name, fn)):
//   host:  'players' (list), 'input' (pid, controls), 'gone' (pid), 'back' (pid)
//   guest: 'lobby' (lobby), 'snap' (snapshot message), 'hostGone' (why), 'noHost', 'full'
//   both:  'peers' (presence list)

import { PROTO, TOPICS, cleanPlayer, cleanLobby, cleanSetup, decodeInput, okPid, MAX_ONLINE } from './protocol.js';

const T = TOPICS;
export const HELLO_MS = 1000, GONE_MS = 5000, HOST_GONE_MS = 6500, LOBBY_DROP_MS = 9000;

class Session {
  constructor(chan, { pid, code, me, kits, ok, now = () => Date.now(), manual = false }) {
    this.manual = manual; // tests run the once-a-second work by calling tick()
    this.chan = chan; this.pid = pid; this.code = code; this.kits = kits; this.ok = ok; this.now = now;
    this.me = cleanPlayer({ ...me, pid }, kits);
    this.fns = {}; this.timers = []; this.closed = false;
    chan.onPeers((list) => this.emit('peers', list.filter((p) => okPid(p.pid))));
  }
  on(ev, fn) { (this.fns[ev] ||= []).push(fn); return () => { this.fns[ev] = this.fns[ev].filter((f) => f !== fn); }; }
  off(ev) { delete this.fns[ev]; }
  emit(ev, ...a) { for (const fn of this.fns[ev] || []) { try { fn(...a); } catch (e) { console.error(e); } } }
  send(topic, data) { if (!this.closed) this.chan.emit(topic, { ...data, v: PROTO, from: this.pid }); }
  // hear a topic from someone else; drop anything malformed or our own echo
  hear(topic, fn) { this.chan.on(topic, (d) => { if (this.closed || !d || typeof d !== 'object' || d.v !== PROTO || !okPid(d.from) || d.from === this.pid) return; fn(d); }); }
  every(ms, fn) { if (this.manual) { (this.ticks ||= []).push(fn); return; } const h = setInterval(() => { if (!this.closed) fn(); }, ms); this.timers.push(h); }
  tick() { if (!this.closed) for (const fn of this.ticks || []) fn(); }
  presence() { this.chan.presence({ pid: this.pid, name: this.me.name, host: this.isHost }); }
  close() {
    if (this.closed) return;
    this.send(T.bye, {}); this.send(T.bye, {});
    this.closed = true;
    for (const h of this.timers) clearInterval(h);
    try { this.chan.leave(); } catch { /* gone already */ }
  }
}

export class HostSession extends Session {
  constructor(chan, opts) {
    super(chan, opts);
    this.isHost = true;
    this.me.host = true; this.me.ready = true;
    this.players = new Map([[this.pid, { ...this.me, seen: Infinity }]]);
    this.lobby = { ph: 'lobby', setup: cleanSetup(opts.setup, this.ok), rid: 0, res: null };
    this.gone = new Set();
    this.hear(T.hello, (d) => {
      const p = cleanPlayer({ ...d, pid: d.from, host: false }, this.kits);
      if (!p) return;
      const had = this.players.get(p.pid);
      // a newcomer while a race is on waits for the next one; a full room turns them away
      if (!had && (this.players.size >= MAX_ONLINE || this.lobby.ph !== 'lobby')) return;
      if (had && this.lobby.ph !== 'lobby') { had.seen = this.now(); this.back(p.pid); return; } // names and kits are fixed once the race is on
      this.players.set(p.pid, { ...p, seen: this.now() });
      if (!had || JSON.stringify({ ...had, seen: 0 }) !== JSON.stringify({ ...p, seen: 0 })) { this.emit('players', this.list()); this.broadcast(); }
    });
    this.hear(T.input, (d) => {
      const p = this.players.get(d.from), inp = decodeInput(d);
      if (!p || !inp || inp.rid !== this.lobby.rid || this.lobby.ph !== 'race') return;
      p.seen = this.now(); this.back(d.from);
      this.emit('input', d.from, inp);
    });
    this.hear(T.bye, (d) => { if (this.players.has(d.from)) this.drop(d.from); });
    this.every(HELLO_MS, () => {
      this.broadcast();
      const now = this.now();
      for (const p of this.players.values()) {
        if (p.pid === this.pid) continue;
        const quiet = now - p.seen;
        if (this.lobby.ph === 'lobby' ? quiet > LOBBY_DROP_MS : quiet > GONE_MS) this.drop(p.pid);
      }
    });
    this.presence();
  }
  list() { return [...this.players.values()].map(({ seen, ...p }) => p); }
  broadcast() { this.send(T.lobby, { code: this.code, ph: this.lobby.ph, setup: this.lobby.setup, rid: this.lobby.rid, ck: this.lobby.ck || 0, pl: this.list(), ...(this.lobby.res ? { res: this.lobby.res } : {}) }); }
  drop(pid) {
    if (this.lobby.ph === 'lobby') { if (this.players.delete(pid)) { this.emit('players', this.list()); this.broadcast(); } return; }
    if (!this.gone.has(pid)) { this.gone.add(pid); this.emit('gone', pid); }
  }
  back(pid) { if (this.gone.delete(pid)) this.emit('back', pid); }
  setMe(me) { Object.assign(this.me, cleanPlayer({ ...this.me, ...me, pid: this.pid }, this.kits), { host: true, ready: true }); this.players.set(this.pid, { ...this.me, seen: Infinity }); this.presence(); this.emit('players', this.list()); this.broadcast(); }
  setSetup(s) { const c = cleanSetup(s, this.ok); if (c) { this.lobby.setup = c; this.broadcast(); } return c; }
  allReady() { return this.list().every((p) => p.ready); }
  // the race starts: settings and players are fixed until it is over
  start(seed) {
    this.lobby.setup = { ...this.lobby.setup, seed };
    this.lobby.ph = 'race'; this.lobby.rid++; this.lobby.res = null; this.gone.clear();
    this.broadcast();
    return { rid: this.lobby.rid, setup: this.lobby.setup, players: this.list() };
  }
  finish(fin) { this.lobby.ph = 'done'; this.lobby.res = { rid: this.lobby.rid, fin }; this.broadcast(); }
  // back to the lobby for another race: everyone readies up again
  reopen() {
    this.lobby.ph = 'lobby'; this.lobby.res = null;
    for (const p of this.players.values()) if (p.pid !== this.pid) p.ready = false;
    for (const pid of this.gone) this.players.delete(pid);
    this.gone.clear();
    this.emit('players', this.list()); this.broadcast();
  }
  sendSnap(snap) { this.send(T.snap, snap); }
  // Two games that both asked to host the same room at once (a league's live race): each hears
  // the other's lobby. The one with the lower pid keeps the room; fn runs on the other, once,
  // and only before a race has started here.
  onRivalHost(fn) {
    let said = false;
    this.hear(T.lobby, (d) => { if (!said && this.lobby.ph === 'lobby' && d.from < this.pid) { said = true; fn(d.from); } });
  }
}

export class GuestSession extends Session {
  constructor(chan, opts) {
    super(chan, opts);
    this.isHost = false;
    this.hostPid = null; this.hostSeen = 0; this.lobby = null; this.joinedAt = this.now(); this.saidGone = false;
    this.hear(T.lobby, (d) => {
      if (this.hostPid && d.from !== this.hostPid) return; // one host per room: the first one heard
      const L = cleanLobby(d, this.kits, this.ok);
      if (!L) return;
      this.hostPid = d.from; this.hostSeen = this.now();
      this.lobby = L;
      // the host has our latest name and kit; keep our own ready switch
      this.emit('lobby', L);
    });
    this.hear(T.snap, (d) => { if (d.from !== this.hostPid) return; this.hostSeen = this.now(); this.emit('snap', d); });
    this.hear(T.bye, (d) => { if (d.from === this.hostPid) this.hostGone('left'); });
    this.every(HELLO_MS, () => {
      this.hello();
      const now = this.now();
      if (!this.hostPid) { if (now - this.joinedAt > 9000 && !this.saidNoHost) { this.saidNoHost = true; this.emit('noHost'); } return; }
      if (now - this.hostSeen > HOST_GONE_MS) this.hostGone('quiet');
      if (this.lobby && this.lobby.ph === 'lobby' && !this.lobby.pl.some((p) => p.pid === this.pid) && now - this.joinedAt > 4000 && this.lobby.pl.length >= MAX_ONLINE && !this.saidFull) { this.saidFull = true; this.emit('full'); }
    });
    this.presence();
    this.hello();
  }
  hello() { this.send(T.hello, { name: this.me.name, kit: this.me.kit, level: this.me.level, str: this.me.str, ready: this.me.ready, ...(this.me.prof ? { prof: this.me.prof } : {}) }); }
  setMe(me) { this.me = cleanPlayer({ ...this.me, ...me, pid: this.pid }, this.kits); this.presence(); this.hello(); }
  hostGone(why) { if (this.saidGone) return; this.saidGone = true; this.emit('hostGone', why); }
  sendInput(inp) { this.send(T.input, inp); }
}

// what the protocol needs to know about the game's data, for checking settings that arrive
export function gameChecks({ courseById, DIVISIONS, eventsFor }) {
  return {
    course: (id) => { const c = courseById(id); return !!c && !c.track; },
    track: (id) => { const c = courseById(id); return !!c && !!c.track; },
    div: (k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(DIVISIONS, k),
    event: (div, place, D) => eventsFor(DIVISIONS[div].tier, courseById(place)).includes(D),
  };
}
