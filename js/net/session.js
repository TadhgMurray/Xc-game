// A multiplayer session: one room code, one host, a few guests. It knows nothing about the
// screen or the race itself; the lobby (js/ui/lobby.js) and the race screen
// (js/ui/multi.js) listen to it.
//
// The host keeps the lobby: the race settings and who is in, and says it again every second
// (so a lost message costs nothing, and someone who joins late hears it). Guests say who they
// are every second. A player not heard from for a few seconds has gone.
//
// Nothing here waits for ever. Every wait has a time limit (the *_MS numbers below) and ends
// in an event the screen can act on.
//
// Events (session.on(name, fn)):
//   host:  'players' (list), 'input' (pid, controls), 'gone' (pid), 'back' (pid), 'chat' (log),
//          'tick', 'yield' (the GuestSession this game is now; another game has the lobby)
//   guest: 'lobby' (lobby), 'snap' (snapshot message), 'hostGone' (why: 'left', 'quiet', or
//          'offline' when its own connection never came back), 'noHost', 'full',
//          'kicked', and with { handoff: true }: 'handoff' ({ why, name, ph }) when the host
//          goes, then 'newHost' (pid) when another player has taken the lobby over, or
//          'host' (the HostSession this game is now) when it is this one's turn
//   both:  'peers' (presence list)

import { PROTO, TOPICS, cleanPlayer, cleanLobby, cleanSetup, cleanName, cleanChat, decodeInput, okPid, MAX_ONLINE, CHAT_KEEP } from './protocol.js';

const T = TOPICS;
// HELLO_MS: how often each side speaks. GONE_MS: a racer this quiet goes on auto-pace.
// HOST_GONE_MS: a host this quiet has gone. LOBBY_DROP_MS: a guest this quiet leaves the lobby.
export const HELLO_MS = 1000, GONE_MS = 5000, HOST_GONE_MS = 6500, LOBBY_DROP_MS = 9000;
// NO_HOST_MS: how long to look for a host behind a code. QUIET_MS: a player this quiet shows
// a red dot. HANDOFF_STEP_MS: when the host goes, the next player in the list takes the lobby
// over at once, the one after them this much later if nobody has, and so on.
// HANDOFF_GIVEUP_MS: nobody took over in this time, so the lobby is gone. RESULTS_MS: a host
// still on the results this long opens the lobby again by itself. CHAT_GAP_MS: one chat
// line per player this often at most.
export const NO_HOST_MS = 9000, QUIET_MS = 2500, HANDOFF_STEP_MS = 2500, HANDOFF_GIVEUP_MS = 30000, RESULTS_MS = 90000, CHAT_GAP_MS = 1500;
// SLEPT_MS: a gap this long between this game's own once-a-second ticks means it was asleep (a
// tab in the background with its timers stopped, a phone locked). It can't tell who went quiet
// meanwhile, so everyone gets a fresh few seconds rather than being given up on at once.
// OFFLINE_MS: a guest whose own connection is down (the relay transport knows) waits this
// long for it to come back, without handing the lobby on, then gives up.
export const SLEPT_MS = 3500, OFFLINE_MS = 30000;

class Session {
  constructor(chan, { pid, code, me, kits, ok, now = () => Date.now(), manual = false }) {
    this.manual = manual; // tests run the once-a-second work by calling tick()
    this.chan = chan; this.pid = pid; this.code = code; this.kits = kits; this.ok = ok; this.now = now;
    this.me = cleanPlayer({ ...me, pid }, kits);
    this.fns = {}; this.timers = []; this.closed = false;
    chan.onPeers((list) => { if (!this.closed) this.emit('peers', list.filter((p) => okPid(p.pid))); });
  }
  // what a session made from this one (a guest who took the lobby over, a host who gave it up) needs
  opts() { return { pid: this.pid, code: this.code, me: { ...this.me }, kits: this.kits, ok: this.ok, now: this.now, manual: this.manual }; }
  on(ev, fn) { (this.fns[ev] ||= []).push(fn); return () => { this.fns[ev] = (this.fns[ev] || []).filter((f) => f !== fn); }; }
  off(ev) { delete this.fns[ev]; }
  emit(ev, ...a) { for (const fn of this.fns[ev] || []) { try { fn(...a); } catch (e) { console.error(e); } } }
  send(topic, data) { if (!this.closed) this.chan.emit(topic, { ...data, v: PROTO, from: this.pid }); }
  // hear a topic from someone else; drop anything malformed or our own echo
  hear(topic, fn) { this.chan.on(topic, (d) => { if (this.closed || !d || typeof d !== 'object' || d.v !== PROTO || !okPid(d.from) || d.from === this.pid) return; fn(d); }); }
  every(ms, fn) { if (this.manual) { (this.ticks ||= []).push(fn); return; } const h = setInterval(() => { if (!this.closed) { this.wake(); fn(); } }, ms); this.timers.push(h); }
  tick() { if (this.closed) return; this.wake(); for (const fn of this.ticks || []) fn(); }
  wake() { const now = this.now(); if (this.lastBeat != null && now - this.lastBeat > SLEPT_MS) this.slept(now); this.lastBeat = now; }
  slept() {}
  // false only when the transport knows its own connection is down (the relay); otherwise true
  online() { try { return typeof this.chan.up === 'function' ? this.chan.up() !== false : true; } catch { return true; } }
  presence() { this.chan.presence({ pid: this.pid, name: this.me.name, host: this.isHost }); }
  // the session that carries on from this one, if it has changed sides (see 'host' and 'yield')
  live() { let s = this; while (s.successor) s = s.successor; return s; }
  // stop, but keep the connection: another session on the same channel carries on
  retire() { this.closed = true; for (const h of this.timers) clearInterval(h); this.timers = []; }
  close() {
    if (this.successor) return this.live().close();
    if (this.closed) return;
    this.send(T.bye, {}); this.send(T.bye, {});
    this.retire();
    try { this.chan.leave(); } catch { /* gone already */ }
  }
}

export class HostSession extends Session {
  // opts.players, opts.lobby and opts.prev: a lobby taken over from a host who has gone
  constructor(chan, opts) {
    super(chan, opts);
    this.isHost = true;
    this.me.host = true; this.me.ready = true;
    this.players = new Map([[this.pid, { ...this.me, seen: Infinity }]]);
    const now = this.now(), L = opts.lobby || {};
    for (const p of opts.players || []) {
      const c = cleanPlayer({ ...p, host: false }, this.kits);
      if (c && c.pid !== this.pid && this.players.size < MAX_ONLINE) this.players.set(c.pid, { ...c, seen: now });
    }
    this.lobby = { ph: 'lobby', setup: cleanSetup(opts.setup, this.ok), rid: Number.isInteger(L.rid) ? L.rid : 0, res: L.res || null, name: cleanName(L.name, ''), pub: !!(opts.pub ?? L.pub) };
    this.prev = okPid(opts.prev) ? opts.prev : null;
    this.gone = new Set(); this.out = new Set(Array.isArray(L.out) ? L.out.filter(okPid) : []); this.outProf = new Set(); this.n = 0;
    this.chat = Array.isArray(L.chat) ? L.chat.slice(-CHAT_KEEP) : []; this.chatN = this.chat.reduce((m, c) => Math.max(m, c.i), 0);
    this.hear(T.hello, (d) => {
      // a guest of another host in this room (two lobbies on one code): not ours
      if (typeof d.to === 'string' && d.to !== this.pid) {
        if (this.lobby.ph !== 'race' && this.players.has(d.from)) { this.players.delete(d.from); this.changed(); }
        return;
      }
      if (this.out.has(d.from)) return; // taken out by the host
      const p = cleanPlayer({ ...d, pid: d.from, host: false }, this.kits);
      if (!p) return;
      // the same person back under a new id (they joined again): they stay out, and are told
      if (p.prof && this.outProf.has(p.prof) && !this.players.has(p.pid)) { this.out.add(p.pid); this.broadcast(); return; }
      const had = this.players.get(p.pid), now = this.now();
      if (had) this.measure(had, d, now);
      // a newcomer while a race is on waits for the next one; a full room turns them away
      if (!had && (this.players.size >= MAX_ONLINE || this.lobby.ph === 'race')) return;
      if (had && this.lobby.ph === 'race') { had.seen = now; this.back(p.pid); return; } // names and kits are fixed once the race is on
      const entry = had ? Object.assign(had, p, { seen: now }) : { ...p, seen: now };
      if (!had) this.players.set(p.pid, entry);
      if (d.say) this.hearSay(entry, d.say, now);
      if (!had || this.lastSaid?.get(p.pid) !== key(p)) this.changed();
    });
    this.hear(T.input, (d) => {
      const p = this.players.get(d.from), inp = decodeInput(d);
      if (!p || !inp || inp.rid !== this.lobby.rid || this.lobby.ph !== 'race') return;
      p.seen = this.now(); this.back(d.from);
      this.emit('input', d.from, inp);
    });
    this.hear(T.bye, (d) => { if (this.players.has(d.from)) this.drop(d.from); });
    // another game says it has this lobby (it took over while this one was away, this one
    // took over from it, or both took over from the same host): the one with more players
    // still here keeps it; on a tie the first host, or between two who took over, the lower pid
    this.hear(T.lobby, (d) => {
      if (this.lobby.ph === 'race' || this.closed) return;
      const theyFollowMe = d.prev === this.pid, iFollowThem = this.prev === d.from, twins = !!this.prev && d.prev === this.prev;
      if (!theyFollowMe && !iFollowThem && !twins) return;
      const mine = this.liveCount(), theirs = Number.isInteger(d.live) ? d.live : 0;
      if (mine > theirs || (mine === theirs && (theyFollowMe || (twins && this.pid < d.from)))) return;
      this.yieldTo(d.from);
    });
    this.every(HELLO_MS, () => {
      const now = this.now();
      for (const p of this.players.values()) {
        if (p.pid === this.pid) continue;
        const quiet = now - Math.max(p.seen, p.grace || 0);
        if (this.lobby.ph === 'race' ? quiet > GONE_MS : quiet > LOBBY_DROP_MS) this.drop(p.pid);
      }
      // nobody waits on a host who has wandered off from the results
      if (this.lobby.ph === 'done' && now - (this.doneAt ?? now) > RESULTS_MS) this.reopen();
      this.broadcast();
      this.emit('tick');
    });
    this.lastSaid = new Map();
    for (const p of this.players.values()) this.lastSaid.set(p.pid, key(p));
    this.presence();
  }
  // after a sleep, a grace period before anyone is given up on (they still count as unheard
  // for the dots, and for which of two hosts keeps a disputed lobby)
  slept(now) { for (const p of this.players.values()) if (p.pid !== this.pid) p.grace = now; }
  // round trip to a guest: our clock when we sent the lobby they echo, less how long they held it
  measure(p, d, now) {
    if (typeof d.e !== 'number' || typeof d.ed !== 'number' || !isFinite(d.e) || !isFinite(d.ed)) return;
    const rtt = now - d.e - Math.max(0, Math.min(5000, d.ed));
    if (rtt < 0 || rtt > 10000) return;
    p.rtt = p.rtt == null ? rtt : p.rtt * 0.6 + rtt * 0.4;
  }
  hearSay(p, say, now) {
    if (!say || typeof say !== 'object' || !Number.isInteger(say.i) || this.lobby.ph === 'race') return;
    if (say.i <= (p.sayI ?? 0) || now - (p.sayAt ?? -1e12) < CHAT_GAP_MS) return; // seen it, or too soon (a repeat comes later)
    p.sayI = say.i;
    const t = cleanChat(say.t); if (!t) return;
    p.sayAt = now;
    this.addChat(p.pid, p.name, t, say.i);
  }
  addChat(pid, name, t, si = 0) {
    this.chat.push({ i: ++this.chatN, p: pid, nm: name, t, si });
    if (this.chat.length > CHAT_KEEP) this.chat.shift();
    this.emit('chat', this.chat); this.broadcast();
  }
  // the host's own line
  say(text) {
    const t = cleanChat(text), now = this.now();
    if (!t || this.lobby.ph === 'race' || now - (this.sayAt ?? -1e12) < CHAT_GAP_MS) return false;
    this.sayAt = now; this.addChat(this.pid, this.me.name, t);
    return true;
  }
  changed() {
    this.lastSaid = new Map([...this.players.values()].map((p) => [p.pid, key(p)]));
    this.emit('players', this.list()); this.broadcast();
  }
  liveCount() { const now = this.now(); let n = 0; for (const p of this.players.values()) if (p.pid === this.pid || now - p.seen < GONE_MS) n++; return n; }
  // each player as everyone sees them, with how their connection looks from here: a round
  // trip in ms, or -1 if they have gone quiet
  list() {
    const now = this.now();
    return [...this.players.values()].map(({ seen, grace, rtt, sayI, sayAt, ping, ...p }) => (p.pid === this.pid ? p : { ...p, ping: now - seen > QUIET_MS ? -1 : rtt == null ? 0 : Math.round(rtt) }));
  }
  broadcast() {
    const L = this.lobby;
    this.send(T.lobby, {
      code: this.code, n: ++this.n, t: this.now(), ph: L.ph, setup: L.setup, rid: L.rid, ck: L.ck || 0, pl: this.list(), live: this.liveCount(),
      ...(L.res ? { res: L.res } : {}), ...(L.name ? { name: L.name } : {}), ...(L.pub ? { pub: true } : {}),
      ...(this.chat.length ? { chat: this.chat } : {}), ...(this.out.size ? { out: [...this.out].slice(-32) } : {}),
      ...(this.prev ? { prev: this.prev } : {}), ...(this.movedTo ? { moved: this.movedTo } : {}),
    });
  }
  drop(pid) {
    if (this.lobby.ph !== 'race') { if (this.players.delete(pid)) this.changed(); return; }
    if (!this.gone.has(pid)) { this.gone.add(pid); this.emit('gone', pid); }
  }
  back(pid) { if (this.gone.delete(pid)) this.emit('back', pid); }
  // take a player out of the lobby: they are told, and can't come back into this one
  kick(pid) {
    if (pid === this.pid || this.lobby.ph === 'race' || !this.players.has(pid)) return false;
    const prof = this.players.get(pid).prof; if (prof) this.outProf.add(prof);
    this.out.add(pid); this.players.delete(pid); this.changed();
    return true;
  }
  setMe(me) { Object.assign(this.me, cleanPlayer({ ...this.me, ...me, pid: this.pid }, this.kits), { host: true, ready: true }); this.players.set(this.pid, { ...this.me, seen: Infinity }); this.presence(); this.changed(); }
  setSetup(s) { const c = cleanSetup(s, this.ok); if (c) { this.lobby.setup = c; this.broadcast(); } return c; }
  setName(name) { this.lobby.name = cleanName(name, ''); this.broadcast(); }
  setPublic(on) { this.lobby.pub = !!on; this.broadcast(); }
  allReady() { return this.list().every((p) => p.ready); }
  // the race starts: settings and players are fixed until it is over. With { later: true }
  // nobody is told yet: the host builds the race first (it can take a while on a slow phone),
  // sets lobby.ck from it and then calls broadcast(), so guests can check theirs at once.
  start(seed, { later = false } = {}) {
    this.lobby.setup = { ...this.lobby.setup, seed };
    this.lobby.ph = 'race'; this.lobby.rid++; this.lobby.res = null; this.lobby.ck = 0; this.gone.clear();
    if (!later) this.broadcast();
    return { rid: this.lobby.rid, setup: this.lobby.setup, players: this.list().map(({ ping, ...p }) => p) };
  }
  finish(fin) { this.lobby.ph = 'done'; this.lobby.res = { rid: this.lobby.rid, fin }; this.doneAt = this.now(); this.broadcast(); }
  // back to the lobby for another race: everyone readies up again. The last results stay in
  // the lobby, for a guest who missed them.
  reopen() {
    if (this.lobby.ph === 'lobby') return;
    this.lobby.ph = 'lobby';
    for (const p of this.players.values()) if (p.pid !== this.pid) p.ready = false;
    for (const pid of this.gone) this.players.delete(pid);
    this.gone.clear();
    this.changed();
  }
  sendSnap(snap) { this.send(T.snap, snap); }
  // what the list of open races shows (js/net/directory.js)
  listing() {
    const s = this.lobby.setup;
    return { pid: this.pid, v: PROTO, code: this.code, nm: this.lobby.name, host: this.me.name, kind: s.kind, place: s.place, div: s.div, ev: s.ev, field: s.field, n: this.players.size, max: MAX_ONLINE, ph: this.lobby.ph };
  }
  // give the lobby to the other host: tell our guests where it went, then carry on as a guest
  yieldTo(pid) {
    this.movedTo = pid; this.broadcast(); this.broadcast();
    this.retire();
    const G = new GuestSession(this.chan, { ...this.opts(), me: { ...this.me, host: false, ready: false }, handoff: true, hostPid: pid });
    this.successor = G;
    this.emit('yield', G);
    return G;
  }
  // Two games that both asked to host the same room at once (a league's live race): each hears
  // the other's lobby. The one with the lower pid keeps the room; fn runs on the other, once,
  // and only before a race has started here.
  onRivalHost(fn) {
    let said = false;
    this.hear(T.lobby, (d) => { if (!said && this.lobby.ph === 'lobby' && d.from < this.pid) { said = true; fn(d.from); } });
  }
}
const key = (p) => `${p.name}|${p.kit}|${p.level}|${p.str}|${p.ready}|${p.prof || ''}`;

export class GuestSession extends Session {
  // opts.handoff: if the host goes while not racing, the next player takes the lobby over
  // (the lobby screen asks for this; a league's live race doesn't). opts.hostPid: the host to
  // follow, when this game has just given the lobby to it.
  constructor(chan, opts) {
    super(chan, opts);
    this.isHost = false;
    this.handoffOn = !!opts.handoff;
    this.hostPid = okPid(opts.hostPid) ? opts.hostPid : null; this.hostSeen = this.now(); this.lobby = null; this.joinedAt = this.now(); this.saidGone = false;
    this.lastN = -1; this.lastT = null; this.lastAt = 0; this.sayN = 0; this.pending = null; this.handing = null;
    this.hear(T.lobby, (d) => this.onLobby(d));
    this.hear(T.snap, (d) => { if (d.from !== this.hostPid) return; this.hostSeen = this.now(); this.emit('snap', d); });
    this.hear(T.bye, (d) => { if (d.from === this.hostPid) this.hostLost('left'); });
    this.every(HELLO_MS, () => {
      this.hello();
      const now = this.now();
      // our own connection is down: nobody can be heard, so nobody is given up on, until it
      // has been down too long
      if (!this.online()) {
        this.offSince ??= now; this.hostSeen = now; if (this.handing) this.handing.at = now;
        if (now - this.offSince > OFFLINE_MS) { this.handing = null; this.hostGone('offline'); }
        return;
      }
      this.offSince = null;
      if (this.handing) return this.handTick(now);
      if (!this.hostPid) { if (now - this.joinedAt > NO_HOST_MS && !this.saidNoHost) { this.saidNoHost = true; this.emit('noHost'); } return; }
      if (now - this.hostSeen > HOST_GONE_MS) return this.hostLost('quiet');
      if (this.lobby && this.lobby.ph === 'lobby' && !this.lobby.pl.some((p) => p.pid === this.pid) && now - this.joinedAt > 4000 && this.lobby.pl.length >= MAX_ONLINE && !this.saidFull) { this.saidFull = true; this.emit('full'); }
    });
    this.presence();
    this.hello();
  }
  onLobby(d) {
    if (this.handing && d.from === this.handing.from) return; // the old host's last words
    if (this.hostPid && d.from !== this.hostPid) return; // one host per room: the first one heard
    if (d.from === this.hostPid && okPid(d.moved) && d.moved !== this.pid) { // our host gave the lobby to another game
      this.hostPid = d.moved; this.lastN = -1; this.hostSeen = this.now(); this.hello(); return;
    }
    // a lobby older than the last one heard (they can arrive out of order) changes nothing
    if (d.from === this.hostPid && Number.isInteger(d.n) && d.n <= this.lastN) { this.hostSeen = this.now(); return; }
    const L = cleanLobby(d, this.kits, this.ok);
    if (!L) return;
    const now = this.now(), fresh = this.hostPid !== d.from;
    this.hostPid = d.from; this.hostSeen = now; this.lastN = Number.isInteger(d.n) ? d.n : -1;
    if (typeof d.t === 'number' && isFinite(d.t)) { this.lastT = d.t; this.lastAt = now; }
    if (this.handing) { this.handing = null; this.emit('newHost', d.from); }
    if (L.out.includes(this.pid)) { if (!this.saidKicked) { this.saidKicked = true; this.emit('kicked'); } return; }
    if (this.pending && L.chat.some((c) => c.p === this.pid && c.si === this.pending.i)) this.pending = null;
    this.lobby = L;
    // the host has our latest name and kit; keep our own ready switch
    this.emit('lobby', L);
    if (fresh) this.hello();
  }
  slept(now) { this.hostSeen = Math.max(this.hostSeen, now); this.joinedAt = Math.max(this.joinedAt, now - NO_HOST_MS / 2); if (this.handing) this.handing.at = now; }
  hello() {
    const now = this.now(), say = this.pending && this.pending.k++ < 6 ? { i: this.pending.i, t: this.pending.t } : null;
    if (this.pending && !say) this.pending = null;
    this.send(T.hello, {
      name: this.me.name, kit: this.me.kit, level: this.me.level, str: this.me.str, ready: this.me.ready, ...(this.me.prof ? { prof: this.me.prof } : {}),
      ...(this.hostPid ? { to: this.hostPid } : {}), ...(this.lastT != null ? { e: this.lastT, ed: now - this.lastAt } : {}), ...(say ? { say } : {}),
    });
  }
  setMe(me) { this.me = cleanPlayer({ ...this.me, ...me, pid: this.pid }, this.kits); this.presence(); this.hello(); }
  // a chat line: sent with every hello until the host has it (or six times)
  say(text) {
    const t = cleanChat(text), now = this.now();
    if (!t || (this.lobby && this.lobby.ph === 'race') || now - (this.sayAt ?? -1e12) < CHAT_GAP_MS) return false;
    this.sayAt = now; this.pending = { i: ++this.sayN, t, k: 0 };
    this.hello();
    return true;
  }
  hostGone(why) { if (this.saidGone) return; this.saidGone = why || true; this.emit('hostGone', why); }
  // the host has gone. Without handoff, that's the end of it. With it, the players in the
  // lobby list take turns to take it over: the first at once, the next a little later if
  // nobody has, and so on, until someone does or it's clear nobody will.
  hostLost(why) {
    if (this.saidGone || this.handing) return;
    const L = this.lobby;
    if (!this.handoffOn || !L) return this.hostGone(why);
    const from = this.hostPid, name = L.pl.find((p) => p.pid === from)?.name || 'The host';
    this.handing = { from, why, at: this.now(), ph: L.ph, order: L.pl.filter((p) => p.pid !== from && !p.host).map((p) => p.pid) };
    this.hostPid = null;
    this.emit('handoff', { why, name, ph: L.ph });
    this.handTick(this.now());
  }
  handTick(now) {
    const h = this.handing; if (!h || this.closed) return;
    const k = h.order.indexOf(this.pid), wait = k * HANDOFF_STEP_MS;
    if (k >= 0 && wait < HANDOFF_GIVEUP_MS && now - h.at >= wait) { this.promote(); return; }
    if (now - h.at >= HANDOFF_GIVEUP_MS) { this.handing = null; this.hostGone(h.why); }
  }
  // this game takes the lobby over: the same room, settings, players and chat
  promote() {
    const L = this.lobby, h = this.handing;
    this.handing = null;
    this.retire();
    const racing = L.ph === 'race';
    const H = new HostSession(this.chan, {
      ...this.opts(), setup: L.setup, prev: h.from,
      players: L.pl.filter((p) => p.pid !== h.from && p.pid !== this.pid).map(({ ping, ...p }) => ({ ...p, ready: racing ? false : p.ready })),
      lobby: { rid: L.rid, name: L.name, pub: L.pub, chat: L.chat, res: L.res, out: L.out },
    });
    this.successor = H;
    this.emit('host', H);
    H.broadcast();
    return H;
  }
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
