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
//          goes, then 'newHost' (pid, the last one's) when another player has taken the lobby over, or
//          'host' (the HostSession this game is now) when it is this one's turn
//   both:  'peers' (presence list)

import { MADE, PROTO, TOPICS, cleanPlayer, cleanLobby, cleanSetup, cleanName, cleanChat, decodeInput, packInput, unpackInput, packHello, unpackHello, okPid, MAX_ONLINE, CHAT_KEEP, bytesToB64, teamFor }
  from './protocol.js';
import { NET_VER, TAKE_VER } from './pace.js';

/** @typedef {import('./protocol.js').Msg} Msg */
/** @typedef {import('./protocol.js').Player} Player */
/** @typedef {import('./protocol.js').Lobby} Lobby */
/** @typedef {import('./protocol.js').Setup} Setup */
/** @typedef {import('../sim/types.js').DivKey} DivKey @typedef {import('../sim/types.js').Tier} Tier */
/** @typedef {import('../sim/types.js').Course} Course */
/** @typedef {import('./protocol.js').Checks} Checks */
/** @typedef {import('./protocol.js').ChatLine} ChatLine */
/** @typedef {import('./transport.js').Chan} Chan */
/** A player as the host keeps them: when last heard, and their connection.
 * @typedef {Player & { seen: number, grace?: number, rtt?: number, sayI?: number, sayAt?: number }} Heard */
/** @typedef {{ why: string, name: string, ph: string }} Handoff */
/**
 * @typedef {object} Events what a session tells the screens, and with what
 * @property {[Player[]]} players
 * @property {[string, import('./protocol.js').Input]} input
 * @property {[string]} gone
 * @property {[string]} back
 * @property {[ChatLine[]]} chat
 * @property {[]} tick
 * @property {[GuestSession]} yield
 * @property {[Lobby]} lobby
 * @property {[Msg]} snap
 * @property {[string]} hostGone
 * @property {[]} noHost
 * @property {[]} full
 * @property {[]} kicked
 * @property {[]} closed
 * @property {[Handoff]} handoff
 * @property {[string, string]} newHost and the one before
 * @property {[HostSession]} host
 * @property {[]} taking
 * @property {[Msg[]]} peers
 */
/** @typedef {(...a: never) => void} Listener */
/** @typedef {{ pid: string, code: string, me: Partial<Player>, kits: string[], ok: Checks, now?: () => number,
 *   manual?: boolean }} SessionOpts */

const T = TOPICS;
/** no chat while a race is on, but for a guillotine race: those out of it have the rest to watch @param {{ ph: string, setup: Setup } | null} L */
export const noChat = (L) => L?.ph === 'race' && !L.setup.cuts;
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
// When the host goes in the middle of a race, another game goes on with it (GuestSession.takeTick). RACE_GONE_MS: a host
// this quiet in a race has gone. GATHER_MS: how long those running the race tell each other what they last heard;
// UNHEARD_MS: while someone earlier in the list hasn't yet.
// TAKE_STEP_MS: the next in line, if the first hasn't taken it by then. TAKE_NONE_MS: nobody here runs the race.
export const RACE_GONE_MS = 3500, GATHER_MS = 400, UNHEARD_MS = 1200, TAKE_STEP_MS = 900, TAKE_NONE_MS = 2500, PASS_ON_MS = 5000;
export const SLEPT_MS = 3500, OFFLINE_MS = 30000;

class Session {
  /** @param {Chan} chan @param {SessionOpts} o */
  constructor(chan, { pid, code, me, kits, ok, now = () => Date.now(), manual = false }) {
    this.manual = manual; // tests run the once-a-second work by calling tick()
    this.chan = chan; this.pid = pid; this.code = code; this.kits = kits; this.ok = ok; this.now = now;
    /** beats while racing (see broadcast and hello) */ this.raceBeat = 0;
    /** when this game last sent a race frame */ this.snapAt = -1e12;
    this.me = /** @type {Player} */ (cleanPlayer({ ...me, pid, gv: NET_VER }, kits));
    this.fns = /** @type {Partial<Record<keyof Events, Listener[]>>} */ ({});
    this.timers = /** @type {ReturnType<typeof setInterval>[]} */ ([]);
    this.ticks = /** @type {(() => void)[]} */ ([]);
    this.closed = false; this.isHost = false;
    this.lastBeat = /** @type {number | null} */ (null);
    /** @type {Session | null} the session that carries on from this one, if it has changed sides */
    this.successor = null;
    /** @type {number | undefined} when this game last said a chat line */
    this.sayAt = undefined;
    chan.onPeers((list) => { if (!this.closed) this.emit('peers', list.filter((p) => okPid(p.pid))); });
  }
  /** what a session made from this one (a guest who took the lobby over, a host who gave it up) needs
   * @returns {SessionOpts} */
  opts() {
    return { pid: this.pid, code: this.code, me: { ...this.me }, kits: this.kits, ok: this.ok, now: this.now, manual: this.manual };
  }
  /** @template {keyof Events} K @param {K} ev @param {(...a: Events[K]) => void} fn */
  on(ev, fn) {
    const list = /** @type {Listener[]} */ ((this.fns[ev] ??= []));
    list.push(fn);
    return () => { this.fns[ev] = (this.fns[ev] ?? []).filter((f) => f !== fn); };
  }
  /** @param {keyof Events} ev */
  off(ev) { delete this.fns[ev]; }
  /** @template {keyof Events} K @param {K} ev @param {Events[K]} a */
  emit(ev, ...a) {
    for (const fn of /** @type {((...a: Events[K]) => void)[]} */ (this.fns[ev] ?? [])) {
      try { fn(...a); } catch (e) { console.error(e); }
    }
  }
  /** @param {string} topic @param {object} data */
  send(topic, data) { if (!this.closed) this.chan.emit(topic, { ...data, v: PROTO, from: this.pid }); }
  /** hear a topic from someone else; drop anything malformed or our own echo
   * @param {string} topic @param {(d: Msg & { from: string }) => void} fn */
  hear(topic, fn) {
    this.chan.on(topic, (d) => {
      if (this.closed || !d || typeof d !== 'object') return;
      const m = /** @type {Msg & { from: string }} */ (d);
      if (m.v === PROTO && okPid(m.from) && m.from !== this.pid) fn(m);
    });
  }
  /** @param {number} ms @param {() => void} fn */
  every(ms, fn) {
    if (this.manual) { this.ticks.push(fn); return; }
    this.timers.push(setInterval(() => { if (!this.closed) { this.wake(); fn(); } }, ms));
  }
  tick() { if (this.closed) return; this.wake(); for (const fn of this.ticks) fn(); }
  wake() { const now = this.now(); if (this.lastBeat != null && now - this.lastBeat > SLEPT_MS) this.slept(now); this.lastBeat = now; }
  /** @param {number} _now */
  slept(_now) {}
  // false only when the transport knows its own connection is down (the relay); otherwise true
  online() { try { return this.chan.up?.() !== false; } catch { return true; } }
  presence() { this.chan.presence({ pid: this.pid, name: this.me.name, host: this.isHost }); }
  /** the session that carries on from this one, if it has changed sides (see 'host' and 'yield')
   * @returns {Session} */
  live() { return this.successor ? this.successor.live() : this; }
  /** the race as it stands, to everyone @param {object | Uint8Array} snap */
  sendSnap(snap) {
    this.snapAt = this.now();
    if (snap instanceof Uint8Array) {
      this.send(T.snap, this.chan.kind === 'ws' ? { _bin: snap } : { b: bytesToB64(snap) });
    } else {
      this.send(T.snap, snap);
    }
  }
  // stop, but keep the connection: another session on the same channel carries on
  retire() {
    this.closed = true;
    for (const h of this.timers) clearInterval(h);
    this.timers = []; this.ticks = [];
    for (const k of Object.keys(this.fns)) {
      if (k !== 'closed' && k !== 'yield' && k !== 'host') delete this.fns[/** @type {keyof Events} */ (k)];
    }
  }
  /** @returns {void} */
  close() {
    if (this.successor) { this.live().close(); return; }
    if (this.closed) return;
    this.send(T.bye, {}); this.send(T.bye, {});
    this.retire();
    try { this.chan.leave(); } catch { /* gone already */ }
  }
}

export class HostSession extends Session {
  /** opts.players, opts.lobby and opts.prev: a lobby taken over from a host who has gone
   * @param {Chan} chan
   * @param {SessionOpts & { players?: Partial<Player>[], lobby?: Partial<Lobby>, prev?: string, setup?: unknown,
   *   pub?: boolean, racing?: { ck: number } }} opts racing: in the middle of a race, whose host (prev) has gone */
  constructor(chan, opts) {
    super(chan, opts);
    this.isHost = true;
    this.me.host = true; this.me.ready = true;
    this.players = /** @type {Map<string, Heard>} */ (new Map([[this.pid, { ...this.me, seen: Infinity }]]));
    const now = this.now(), L = opts.lobby ?? {};
    for (const p of opts.players ?? []) {
      const c = cleanPlayer({ ...p, host: false }, this.kits);
      if (c && c.pid !== this.pid && this.players.size < MAX_ONLINE) this.players.set(c.pid, { ...c, seen: now });
    }
    /** @type {{ ph: import('./protocol.js').Phase, setup: Setup, rid: number, res: Lobby['res'], name: string,
     *   pub: boolean, ck?: number }} */
    this.lobby = {
      ph: 'lobby', setup: /** @type {Setup} */ (cleanSetup(opts.setup, this.ok)), rid: L.rid ?? 0,
      res: L.res ?? null, name: cleanName(L.name, ''), pub: !!(opts.pub ?? L.pub),
    };
    this.prev = okPid(opts.prev) ? opts.prev : null;
    this.gone = /** @type {Set<string>} */ (new Set());
    /** those of them who said goodbye, not only fell silent */
    this.byes = /** @type {Set<string>} */ (new Set());
    this.out = new Set(Array.isArray(L.out) ? L.out.filter(okPid) : []);
    this.outProf = /** @type {Set<string>} */ (new Set());
    this.n = 0;
    this.chat = /** @type {ChatLine[]} */ (Array.isArray(L.chat) ? L.chat.slice(-CHAT_KEEP) : []);
    this.chatN = this.chat.reduce((m, c) => Math.max(m, c.i), 0);
    this.doneAt = /** @type {number | undefined} */ (undefined);
    this.movedTo = /** @type {string | undefined} */ (undefined);
    /** @type {number | undefined} when a rival was last told */ this.toldAt = undefined;
    /** when this game went on with another's race */ this.tookAt = -1e12;
    if (opts.racing) this.takeRace(opts.players ?? [], opts.racing.ck);
    this.hear(T.hello, (d) => {
      if (!(d._bin instanceof Uint8Array)) { this.onHello(d); return; }
      const h = unpackHello(d._bin);
      if (h) this.onHello({ ...h, v: d.v, from: d.from });
    });
    this.hear(T.input, (d) => {
      const p = this.players.get(d.from), inp = decodeInput(d._bin instanceof Uint8Array ? unpackInput(d._bin) : d);
      if (inp?.rid !== this.lobby.rid || this.lobby.ph !== 'race' || this.out.has(d.from)) return;
      // (someone who came to watch once it was on has no runner to steer: only that they need the race sent is passed on.
      // Without it they waited for a start that had been)
      if (!p) { if (inp.resync || inp.fill) this.emit('input', d.from, inp); return; }
      p.seen = this.now(); this.back(d.from);
      this.emit('input', d.from, inp);
    });
    this.hear(T.bye, (d) => { if (this.players.has(d.from)) { this.byes.add(d.from); this.drop(d.from); } });
    this.hear(T.lobby, (d) => this.onRivalLobby(d));
    this.every(HELLO_MS, () => {
      const now = this.now();
      for (const p of this.players.values()) {
        const quiet = now - Math.max(p.seen, p.grace ?? 0);
        if (p.pid !== this.pid && quiet > (this.lobby.ph === 'race' ? GONE_MS : LOBBY_DROP_MS)) this.drop(p.pid);
      }
      // nobody waits on a host who has wandered off from the results
      if (this.lobby.ph === 'done' && now - (this.doneAt ?? now) > RESULTS_MS) this.reopen();
      this.broadcast(now - this.tookAt < 6000);
      this.emit('tick');
    });
    this.lastSaid = /** @type {Map<string, string>} */ (new Map());
    this.assignTeams();
    for (const p of this.players.values()) this.lastSaid.set(p.pid, key(p));
    this.presence();
  }
  /** The players stay as they were and in the same order: the race was made from them. Each counts as here once heard.
   * @param {Partial<Player>[]} list @param {number} ck */
  takeRace(list, ck) {
    const now = this.now();
    this.tookAt = now; this.lobby.ph = 'race'; this.lobby.ck = ck; this.players = new Map();
    for (const p of list) {
      const own = p.pid === this.pid, c = cleanPlayer({ ...p, host: own, ...(own ? { ready: true } : {}) }, this.kits);
      if (c) this.players.set(c.pid, own ? { ...c, seen: Infinity } : { ...c, seen: now - GONE_MS, grace: now });
      if (c && own) this.me = { ...this.me, ...c };
    }
    if (this.prev) this.gone.add(this.prev);
  }
  /** @param {Msg & { from: string }} d */
  onHello(d) {
    if (typeof d.to === 'string' && d.to !== this.pid) {
      if (this.lobby.ph !== 'race' && this.players.delete(d.from)) this.changed();
      return;
    }
    // stripped race keepalive (no name/uniform): refresh liveness/RTT without clobbering identity
    if (typeof d.name !== 'string') {
      const had = this.players.get(d.from);
      if (had) { const now = this.now(); this.measure(had, d, now); had.seen = now; this.back(had.pid); }
      return;
    }
    const p = this.helloFrom(d);
    if (!p) return;
    this.upsertPlayer(d, p);
  }
  /** @param {Msg & { from: string }} d @param {Player} p */
  upsertPlayer(d, p) {
    const had = this.players.get(p.pid), now = this.now(), racing = this.lobby.ph === 'race';
    if (had) this.measure(had, d, now);
    else if (this.players.size >= MAX_ONLINE || racing) { if (racing) this._needFull = true; return; }
    // (one who knows no host yet had their page loaded again: they have nothing of the lobby)
    if (had && racing && d.name != null && !d.to) this._needFull = true;
    if (had && racing) { had.seen = now; this.back(p.pid); this.hearSay(had, d.say, now); return; }
    // the player's own pick of team stands unless the host has moved them since (a higher tv)
    if (had && (had.tv ?? 0) > (p.tv ?? 0)) Object.assign(p, { tm: had.tm, tv: had.tv });
    const entry = had ? Object.assign(had, p, { seen: now }) : { ...p, seen: now };
    this.players.set(p.pid, entry);
    this.hearSay(entry, d.say, now);
    if (!had || this.lastSaid.get(p.pid) !== key(p)) this.changed();
    if (!had && !p.gv) this.addChat(this.pid, 'Harrier', `${entry.name}, your game is an older version. Reload the page to race here.`);
  }
  /** who a hello is from, unless the host has taken them out @param {Msg & { from: string }} d */
  helloFrom(d) {
    const p = this.out.has(d.from) ? null : cleanPlayer({ ...d, pid: d.from, host: false }, this.kits);
    if (p?.prof && this.outProf.has(p.prof) && !this.players.has(p.pid)) { this.out.add(p.pid); this.broadcast(); return null; }
    return p;
  }
  /** @param {Msg & { from: string }} d */
  onRivalLobby(d) {
    if (this.closed) return;
    if (this.lobby.ph === 'race') { this.onRivalRace(d); return; }
    const theyFollowMe = d.prev === this.pid, iFollowThem = this.prev === d.from, twins = !!this.prev && d.prev === this.prev;
    if (!theyFollowMe && !iFollowThem && !twins) return;
    const mine = this.liveCount(), theirs = Number.isInteger(d.live) ? Number(d.live) : 0;
    if (mine > theirs || (mine === theirs && (theyFollowMe || (twins && this.pid < d.from)))) return;
    this.yieldTo(d.from);
  }
  /** Another game has this race too: it went on with it when this one wasn't heard (or the other way about). The one that
   * more are with has it; as many, the one that went on with it.
   * @param {Msg & { from: string }} d */
  onRivalRace(d) {
    // (it has run it to its end: those are the results)
    const res = /** @type {{ rid?: unknown } | null | undefined} */ (d.res);
    if (d.ph !== 'race' && res?.rid === this.lobby.rid && this.players.has(d.from)) {
      const L = cleanLobby(d, this.kits, this.ok);
      if (L) this.yieldTo(d.from, L);
      return;
    }
    if (d.ph !== 'race' || d.rid !== this.lobby.rid) return;
    const theyFollowMe = d.prev === this.pid, iFollowThem = this.prev === d.from, twins = !!this.prev && d.prev === this.prev;
    if (!theyFollowMe && !iFollowThem && !twins) return;
    const mine = this.liveCount(RACE_GONE_MS), theirs = Number.isInteger(d.live) ? Number(d.live) : 0, now = this.now();
    const line = [...this.players.keys()];
    // (two that went on with it at once settle it by the list, the same for both: by who hears whom each could give way)
    if (twins ? line.indexOf(this.pid) < line.indexOf(d.from) : mine > theirs || (mine === theirs && iFollowThem)) {
      if (now - (this.toldAt ?? -1e12) > 900) { this.toldAt = now; this.broadcast(); }
      return;
    }
    const L = cleanLobby(d, this.kits, this.ok);
    if (L) this.yieldTo(d.from, L);
  }
  /** @param {number} now */
  slept(now) { for (const p of this.players.values()) if (p.pid !== this.pid) p.grace = now; }
  /** @param {Heard} p @param {Msg} d @param {number} now */
  measure(p, d, now) {
    if (typeof d.e !== 'number' || typeof d.ed !== 'number' || !isFinite(d.e) || !isFinite(d.ed)) return;
    const rtt = now - d.e - Math.max(0, Math.min(5000, d.ed));
    if (rtt < 0 || rtt > 10000) return;
    p.rtt = p.rtt == null ? rtt : p.rtt * 0.6 + rtt * 0.4;
  }
  /** @param {Heard} p @param {unknown} say @param {number} now */
  hearSay(p, say, now) {
    if (!say || typeof say !== 'object' || noChat(this.lobby)) return;
    const { i, t: text } = /** @type {Msg} */ (say);
    if (typeof i !== 'number' || !Number.isInteger(i)) return;
    if (i <= (p.sayI ?? 0) || now - (p.sayAt ?? -1e12) < CHAT_GAP_MS) return;
    p.sayI = i;
    const t = cleanChat(text); if (!t) return;
    p.sayAt = now;
    this.addChat(p.pid, this.nameNow(p), t, i);
  }
  /** @param {string} pid @param {string} name @param {string} t */
  addChat(pid, name, t, si = 0) {
    this.chat.push({ i: ++this.chatN, p: pid, nm: name, t, si });
    if (this.chat.length > CHAT_KEEP) this.chat.shift();
    this.emit('chat', this.chat); this.broadcast();
  }
  /** @param {string} text */
  say(text) {
    const t = cleanChat(text), now = this.now();
    if (!t || noChat(this.lobby) || now - (this.sayAt ?? -1e12) < CHAT_GAP_MS) return false;
    this.sayAt = now; this.addChat(this.pid, this.nameNow(this.me), t);
    return true;
  }
  changed() {
    this.assignTeams();
    this.lastSaid = new Map([...this.players.values()].map((p) => [p.pid, key(p)]));
    this.emit('players', this.list()); this.broadcast();
  }
  /** what the others see someone called @param {Player} p */
  nameNow(p) { return this.list().find((x) => x.pid === p.pid)?.name ?? p.name; }
  liveCount(ms = GONE_MS) {
    const now = this.now();
    return [...this.players.values()].filter((p) => p.pid === this.pid || now - p.seen < ms).length;
  }
  /** @returns {Player[]} */
  list() {
    const now = this.now();
    return named([...this.players.values()]).map(({ seen, grace: _g, rtt, sayI: _i, sayAt: _a, ping: _p, ...p }) =>
      (p.pid === this.pid ? p : { ...p, ping: now - seen > QUIET_MS ? -1 : Math.round(rtt ?? 0) }));
  }
  /** With teams set, everyone is on one: a player who hasn't picked one (or whose team has gone, or an
   * older game that doesn't know teams) goes on the smallest. Not mid-race: the race's teams are fixed. */
  assignTeams() {
    const teams = teamsIn(this.lobby.setup);
    if (!teams.length || this.lobby.ph === 'race') return;
    const all = [...this.players.values()];
    for (const p of all) {
      if (p.tm && teams.some((t) => t.id === p.tm)) continue;
      p.tm = teamFor(all.filter((x) => x !== p), teams);
      p.tv = (p.tv ?? 0) + 1;
      if (p.pid === this.pid) Object.assign(this.me, { tm: p.tm, tv: p.tv });
    }
  }
  /** the host puts a player (or itself) on a team, before the race @param {string} pid @param {string} tm */
  moveTo(pid, tm) {
    const p = this.players.get(pid);
    if (!p || this.lobby.ph === 'race' || !this.lobby.setup.teams?.some((t) => t.id === tm)) return false;
    if (p.tm === tm) return true;
    p.tm = tm; p.tv = (p.tv ?? 0) + 1;
    if (pid === this.pid) Object.assign(this.me, { tm, tv: p.tv });
    this.changed();
    return true;
  }
  /** @param {string} tm */
  pickTeam(tm) { return this.moveTo(this.pid, tm); }
  /** @param {boolean} full */
  skipRaceBroadcast(full) {
    if (full || this._needFull || this.lobby.ph !== 'race' || this.movedTo) return false;
    if (++this.raceBeat % 15 === 0) return false;
    if (this.now() - this.snapAt > 1500) this.send(T.lobby, { n: ++this.n, t: this.now(), k: 1 });
    return true;
  }
  broadcast(full = true) {
    if (this.skipRaceBroadcast(full)) return;
    const L = this.lobby;
    this._needFull = false;
    this.send(T.lobby, {
      code: this.code, n: ++this.n, t: this.now(), ph: L.ph, setup: L.setup, rid: L.rid, ck: L.ck ?? 0, gv: NET_VER, pl: this.list(),
      live: this.liveCount(L.ph === 'race' ? RACE_GONE_MS : GONE_MS), ...(L.res ? { res: L.res } : {}), ...(L.name ? { name: L.name } : {}),
      ...(L.pub ? { pub: true } : {}), ...(this.chat.length ? { chat: this.chat } : {}),
      ...(this.out.size ? { out: [...this.out].slice(-32) } : {}),
      ...(this.prev ? { prev: this.prev } : {}), ...(this.movedTo ? { moved: this.movedTo } : {}),
    });
  }
  /** @param {string} pid */
  drop(pid) {
    if (this.lobby.ph !== 'race') { if (this.players.delete(pid)) this.changed(); return; }
    if (!this.gone.has(pid)) { this.gone.add(pid); this.emit('gone', pid); }
  }
  /** @param {string} pid */
  back(pid) { this.byes.delete(pid); if (this.gone.delete(pid)) this.emit('back', pid); }
  /** take a player out of the lobby: they are told, and can't come back into this one @param {string} pid */
  kick(pid) {
    const p = this.players.get(pid);
    if (pid === this.pid || this.lobby.ph === 'race' || !p) return false;
    if (p.prof) this.outProf.add(p.prof);
    this.out.add(pid); this.players.delete(pid); this.changed();
    return true;
  }
  /** @param {Partial<Player>} me */
  setMe(me) {
    // (teams change only by pickTeam and moveTo)
    Object.assign(this.me, cleanPlayer({ ...this.me, ...noTeam(me), pid: this.pid }, this.kits), { host: true, ready: true });
    this.players.set(this.pid, { ...this.me, seen: Infinity }); this.presence(); this.changed();
  }
  /** @param {unknown} s */
  setSetup(s) {
    const c = cleanSetup(s, this.ok);
    if (!c) return c;
    const was = JSON.stringify(teamsIn(this.lobby.setup));
    this.lobby.setup = c;
    if (JSON.stringify(c.teams ?? []) !== was) this.changed(); else this.broadcast();
    return c;
  }
  /** @param {unknown} name */
  setName(name) { this.lobby.name = cleanName(name, ''); this.broadcast(); }
  /** @param {unknown} on */
  setPublic(on) { this.lobby.pub = !!on; this.broadcast(); }
  /** (someone on a game from before speeds is told to reload, and isn't waited for) */
  allReady() { return this.list().every((p) => p.ready || !p.gv); }
  /** the race starts: settings and players are fixed until it is over. With { later: true }
   * nobody is told yet: the host builds the race first (it can take a while on a slow phone),
   * sets lobby.ck from it and then calls broadcast(), so guests can check theirs at once.
   * @param {number} seed */
  start(seed, { later = false } = {}) {
    this.lobby.setup = { ...this.lobby.setup, seed };
    for (const p of [...this.players.values()]) if (!p.gv) this.players.delete(p.pid);
    this.lobby.ph = 'race'; this.lobby.rid++; this.lobby.res = null; this.lobby.ck = 0; this.gone.clear(); this.byes.clear();
    if (!later) this.broadcast();
    return { rid: this.lobby.rid, setup: this.lobby.setup, players: this.list().map(({ ping: _p, ...p }) => p) };
  }
  /** @param {number[]} fin @param {number[]} [cut] a guillotine race's cuts (cutSync.js)
   * @param {import('./skySync.js').Sky} [sky] the weather it had (skySync.js) */
  finish(fin, cut, sky) {
    this.lobby.ph = 'done'; this.lobby.res = { rid: this.lobby.rid, fin, ...(cut?.length ? { cut } : {}), ...(sky ? { sky } : {}) }; this.doneAt = this.now(); this.broadcast();
  }
  /** The host leaves a race that is on: true once another's game has gone on with it, and this one is closed. False if
   * nobody's does, and then it is for the caller to end the race and close. @returns {Promise<boolean>} */
  passOn() {
    if (this.successor || this.closed || this.lobby.ph !== 'race' || this.liveCount(RACE_GONE_MS) < 2
      || !this.list().every((p) => (p.gv ?? 0) >= TAKE_VER)) return Promise.resolve(false);
    const { chan, pid, lobby: { rid } } = this;
    this.send(T.bye, {}); this.send(T.bye, {});
    this.retire();
    return new Promise((done) => {
      let over = false;
      const end = (/** @type {boolean} */ took) => { if (over) return; over = true; clearTimeout(t); try { chan.leave(); } catch { /* gone already */ } done(took); };
      const t = setTimeout(end, PASS_ON_MS, false);
      chan.on(T.lobby, (x) => { const d = /** @type {Msg} */ (x); if (d.prev === pid && d.rid === rid && d.ph !== 'lobby') end(true); });
    });
  }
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
  // what the list of open races shows (js/net/directory.js)
  listing() {
    const s = this.lobby.setup;
    return {
      pid: this.pid, v: PROTO, code: this.code, nm: this.lobby.name, host: this.me.name, kind: s.kind, place: s.own ? MADE : s.place,
      div: s.div, ev: s.ev, field: s.field, n: this.players.size, max: MAX_ONLINE, ph: this.lobby.ph,
      ...(s.speed ? { sp: s.speed } : {}),
    };
  }
  /** give the lobby to the other host: tell our guests where it went, then carry on as a guest
   * @param {string} pid @param {Lobby | null} [L] theirs, in the middle of a race */
  yieldTo(pid, L = null) {
    this.movedTo = pid; this.broadcast(); this.broadcast();
    this.retire();
    const me = { ...this.me, host: false, ready: false };
    const G = new GuestSession(this.chan, { ...this.opts(), me, handoff: true, hostPid: pid });
    G.lobby = L;
    this.successor = G;
    this.emit('yield', G);
    delete this.fns.yield;
    return G;
  }
  /** Two games that both asked to host the same room at once (a league's live race): each hears
   * the other's lobby. The one with the lower pid keeps the room; fn runs on the other, once,
   * and only before a race has started here. @param {(pid: string) => void} fn */
  onRivalHost(fn) {
    let said = false;
    this.hear(T.lobby, (d) => { if (!said && this.lobby.ph === 'lobby' && d.from < this.pid) { said = true; fn(d.from); } });
  }
}
/** the host's teams (none before the lobby has settings) @param {Setup | null | undefined} s */
const teamsIn = (s) => s?.teams ?? [];
/** what a player says of their team in a hello @param {Player} me */
const teamOf = (me) => (me.tm ? { tm: me.tm, tv: me.tv ?? 0 } : {});
/** a player's details without their team @param {Partial<Player>} me */
const noTeam = (me) => { const o = { ...me }; delete o.tm; delete o.tv; return o; };
/** the name of a first profile (js/game/profiles.js) */
const FIRST_NAME = 'Player 1';
/** Several who never changed the name everyone starts with: the first to come keeps it, the next is Player 2, and so on, past any
 * name someone else has. The host decides and sends it, so it's the same on every device.
 * @template {{ name: string }} P @param {P[]} all @returns {P[]} */
function named(all) {
  const used = new Set(all.map((p) => p.name));
  let first = true, n = 2;
  return all.map((p) => {
    if (p.name !== FIRST_NAME) return p;
    if (first) { first = false; return p; }
    while (used.has(`Player ${n}`)) n++;
    return { ...p, name: `Player ${n++}` };
  });
}
/** @param {Player} p */
const key = (p) => `${p.name}|${p.kit}|${p.level}|${p.str}|${p.ready}|${p.prof ?? ''}|${p.tm ?? ''}|${p.tv ?? 0}|${p.pc ?? ''}`;

/**
 * @typedef {
 *   | { kind: 'seeking', since: number, saidNoHost: boolean }
 *   | { kind: 'joined', hostPid: string, hostSeen: number, joinedAt: number, lastN: number, saidFull: boolean, saidKicked: boolean }
 *   | { kind: 'handoff', from: string, why: string, at: number, ph: import('./protocol.js').Phase, order: string[] }
 *   | { kind: 'taking', from: string, why: string, at: number, order: string[], able: Set<string> }
 *   | { kind: 'gone', why: string }
 * } GuestState
 */

export class GuestSession extends Session {
  /** handoff: the lobby goes on when its host leaves. takeover: so does a race (as it does with handoff)
   * @param {Chan} chan @param {SessionOpts & { handoff?: boolean, takeover?: boolean, hostPid?: string, again?: boolean }} opts
   * (again: the same player as before their page was loaded again) */
  constructor(chan, opts) {
    super(chan, opts);
    const now = this.now();
    this.handoffOn = !!opts.handoff; this.takeOn = !!(opts.handoff || opts.takeover);
    /** the race on this game's screen (js/ui/multiNet.js): on: it's under way here. able: it is run here, not only shown.
     * ready: brought up to all that is known of it, to be gone on with
     * @type {{ on(): boolean, able(): boolean, ready(): boolean } | null} */
    this.run = null;
    this.quick = false;
    /** @type {GuestState} */
    this.state = okPid(opts.hostPid)
      ? { kind: 'joined', hostPid: opts.hostPid, hostSeen: now, joinedAt: now, lastN: -1, saidFull: false, saidKicked: false }
      : { kind: 'seeking', since: now, saidNoHost: false };
    this.lobby = /** @type {Lobby | null} */ (null);
    this.lastT = /** @type {number | null} */ (null);
    this.offSince = /** @type {number | null} */ (null);
    this.lastAt = 0;
    this.sayN = opts.again ? Math.floor(Date.now() / 1000) : 0; // (above any the host has had from them)
    /** @type {{ i: number, t: string, k: number } | null} */
    this.pending = null;
    this.hear(T.lobby, (d) => this.onLobby(d));
    this.hear(T.snap, (d) => this.onSnap(d));
    /** who said goodbye while there was no host to hear it */
    this.left = /** @type {Set<string>} */ (new Set());
    this.hear(T.bye, (d) => {
      if (this.state.kind === 'joined') { this.left.clear(); if (d.from === this.state.hostPid) this.hostLost('left'); } else this.left.add(d.from);
    });
    this.every(HELLO_MS, () => this.beat());
    this.presence();
    this.hello();
  }
  get hostPid() { return this.state.kind === 'joined' ? this.state.hostPid : null; }
  get hostSeen() { return this.state.kind === 'joined' ? this.state.hostSeen : 0; }
  get handing() { return this.state.kind === 'handoff' ? this.state : null; }
  get saidGone() { return this.state.kind === 'gone' ? this.state.why : false; }
  get saidKicked() { return this.state.kind === 'joined' && this.state.saidKicked; }

  beat() {
    this.hello();
    const now = this.now(), st = this.state;
    if (!this.online()) { this.beatOffline(now, st); return; }
    this.offSince = null;
    switch (st.kind) {
      case 'gone': break;
      case 'handoff': this.handTick(now); break;
      case 'taking': this.takeTick(); break;
      case 'seeking':
        if (now - st.since > NO_HOST_MS && !st.saidNoHost) { st.saidNoHost = true; this.emit('noHost'); }
        break;
      case 'joined':
        if (now - st.hostSeen > (this.canTake() ? RACE_GONE_MS : HOST_GONE_MS)) this.hostLost('quiet');
        else if (this.full() && now - st.joinedAt > 4000 && !st.saidFull) { st.saidFull = true; this.emit('full'); }
        break;
    }
  }
  /** @param {number} now @param {GuestState} st */
  beatOffline(now, st) {
    this.offSince ??= now;
    if (st.kind === 'joined') st.hostSeen = now;
    else if (st.kind === 'handoff' || st.kind === 'taking') st.at = now;
    if (now - this.offSince > OFFLINE_MS) this.hostGone('offline');
  }
  full() {
    const L = this.lobby;
    return L?.ph === 'lobby' && !L.pl.some((p) => p.pid === this.pid) && L.pl.length >= MAX_ONLINE;
  }
  /** @param {Extract<GuestState, { kind: 'joined' }>} st @param {Msg & { from: string }} d @param {number | null} n */
  handleJoinedMeta(st, d, n) {
    if (okPid(d.moved) && d.moved !== this.pid) {
      st.hostPid = d.moved; st.lastN = -1; st.hostSeen = this.now(); this.hello(); return true;
    }
    if (n != null && n <= st.lastN) { st.hostSeen = this.now(); return true; }
    if (d.k !== 1 || !this.lobby) return false;
    const now = this.now(); st.hostSeen = now;
    if (n != null) st.lastN = n;
    if (typeof d.t === 'number' && isFinite(d.t)) { this.lastT = d.t; this.lastAt = now; }
    return true;
  }
  /** @param {Msg & { from: string }} d */
  onLobby(d) {
    const st = this.state;
    if (st.kind === 'gone' || (st.kind === 'handoff' && d.from === st.from)) return;
    if (st.kind === 'taking') {
      if (d.from === st.from) { this.heardAgain(st); return; }
      // (or it has been run to its end meanwhile: then its results)
      const rid = this.lobby?.rid, res = /** @type {{ rid?: unknown } | null | undefined} */ (d.res);
      if (d.ph === 'race' ? d.rid !== rid : res?.rid !== rid) return;
    }
    // (someone has gone on with the race, and this game hadn't yet noticed that its host is gone)
    if (st.kind === 'joined' && d.from !== st.hostPid && !(d.prev === st.hostPid && this.hostFaint(st))) return;
    const n = typeof d.n === 'number' && Number.isInteger(d.n) ? d.n : null;
    if (st.kind === 'joined' && d.from === st.hostPid && this.handleJoinedMeta(st, d, n)) return;
    const L = cleanLobby(d, this.kits, this.ok);
    if (L) this.takeLobby(d, L, n ?? -1);
  }
  /** @param {Msg & { from: string }} d @param {Lobby} L @param {number} n */
  takeLobby(d, L, n) {
    const now = this.now(), prev = this.state;
    const fresh = prev.kind !== 'joined' || prev.hostPid !== d.from;
    let joinedAt = now;
    if (prev.kind === 'joined') joinedAt = prev.joinedAt;
    else if (prev.kind === 'seeking') joinedAt = prev.since;
    const next = /** @type {Extract<GuestState, { kind: 'joined' }>} */ ({
      kind: 'joined', hostPid: d.from, hostSeen: now, joinedAt, lastN: n,
      saidFull: prev.kind === 'joined' && prev.saidFull, saidKicked: prev.kind === 'joined' && prev.saidKicked,
    });
    this.state = next;
    if (typeof d.t === 'number' && isFinite(d.t)) { this.lastT = d.t; this.lastAt = now; }
    if (prev.kind === 'handoff' || prev.kind === 'taking' || (prev.kind === 'joined' && fresh)) this.emit('newHost', d.from, prev.kind === 'joined' ? prev.hostPid : prev.from);
    if (L.out.includes(this.pid)) { if (!next.saidKicked) { next.saidKicked = true; this.emit('kicked'); } return; }
    this.takeTeam(L);
    if (this.pending && L.chat.some((c) => c.p === this.pid && c.si === this.pending?.i)) this.pending = null;
    this.lobby = L;
    this.emit('lobby', L);
    if (fresh) this.hello();
  }
  /** the host moved this player to another team (or put them on one): take it @param {Lobby} L */
  takeTeam(L) {
    const mine = L.pl.find((p) => p.pid === this.pid);
    if (mine?.tm && (mine.tv ?? 0) > (this.me.tv ?? 0)) Object.assign(this.me, { tm: mine.tm, tv: mine.tv });
  }
  /** this player picks a team, before the race @param {string} tm */
  pickTeam(tm) {
    const L = this.lobby;
    if (!L?.setup.teams?.some((t) => t.id === tm) || L.ph === 'race') return false;
    const seen = L.pl.find((p) => p.pid === this.pid)?.tv ?? 0;
    Object.assign(this.me, { tm, tv: Math.max(this.me.tv ?? 0, seen) + 1 });
    this.hello();
    return true;
  }
  /** @param {number} now */
  slept(now) {
    const st = this.state;
    switch (st.kind) {
      case 'seeking': st.since = Math.max(st.since, now - NO_HOST_MS / 2); break;
      case 'joined': st.hostSeen = Math.max(st.hostSeen, now); st.joinedAt = Math.max(st.joinedAt, now - NO_HOST_MS / 2); break;
      case 'handoff': case 'taking': st.at = now; break;
      case 'gone': break;
    }
  }
  /** @param {number} now */
  echoFields(now) {
    return this.lastT != null ? { e: this.lastT, ed: now - this.lastAt } : {};
  }
  hello() {
    const now = this.now(), P = this.pending, say = P && P.k++ < 6 ? { i: P.i, t: P.t } : null;
    if (P && !say) this.pending = null;
    const to = this.hostPid, echo = this.echoFields(now);
    if (this.lobby?.ph === 'race' && to && !say) {
      if (++this.raceBeat % 2) return;
      const h = { to, ...echo };
      this.send(T.hello, this.chan.kind === 'ws' ? { _bin: packHello(h), to } : h);
      return;
    }
    const me = this.me;
    this.send(T.hello, {
      name: me.name, kit: me.kit, level: me.level, str: me.str, ready: me.ready, gv: NET_VER, ...(me.pc ? { pc: me.pc } : {}),
      ...(me.prof ? { prof: me.prof } : {}), ...teamOf(me), ...(to ? { to } : {}), ...echo, ...(say ? { say } : {}),
    });
  }
  /** @param {Partial<Player>} me */
  setMe(me) {
    // (teams change only by pickTeam and the host's moves)
    this.me = /** @type {Player} */ (cleanPlayer({ ...this.me, ...noTeam(me), pid: this.pid }, this.kits));
    this.presence(); this.hello();
  }
  /** @param {string} text */
  say(text) {
    const t = cleanChat(text), now = this.now();
    if (!t || noChat(this.lobby) || now - (this.sayAt ?? -1e12) < CHAT_GAP_MS) return false;
    this.sayAt = now; this.pending = { i: ++this.sayN, t, k: 0 };
    this.hello();
    return true;
  }
  /** @param {string} why */
  hostGone(why) {
    if (this.state.kind === 'gone') return;
    this.state = { kind: 'gone', why };
    this.emit('hostGone', why);
  }
  /** @param {string} why */
  hostLost(why) {
    if (this.state.kind !== 'joined') return;
    const L = this.lobby, from = this.state.hostPid;
    if (this.canTake() && L && from) { this.take(L, from, why); return; }
    if (!this.handoffOn || !L) { this.hostGone(why); return; }
    const name = L.pl.find((p) => p.pid === from)?.name ?? 'The host';
    const order = L.pl.filter((p) => p.pid !== from && !p.host).map((p) => p.pid);
    this.state = { kind: 'handoff', from, why, at: this.now(), ph: L.ph, order };
    this.emit('handoff', { why, name, ph: L.ph });
    this.handTick(this.now());
  }
  /** @param {number} now */
  handTick(now) {
    if (this.state.kind !== 'handoff' || this.closed) return;
    // (a race goes on first, if anyone runs it: only then is there a lobby to take)
    const h = this.state, k = h.order.indexOf(this.pid), wait = k * HANDOFF_STEP_MS + (h.ph === 'race' && this.allTake() ? TAKE_NONE_MS + 1000 : 0);
    if (k >= 0 && wait < HANDOFF_GIVEUP_MS && now - h.at >= wait) { this.promote(h.from); return; }
    if (now - h.at >= HANDOFF_GIVEUP_MS) this.hostGone(h.why);
  }
  // --- a race whose host has gone ---------------------------------------------------------------
  /** everyone's game knows how */
  allTake() { return !!this.lobby?.pl.every((/** @type {Player} */ p) => (p.gv ?? 0) >= TAKE_VER); }
  canTake() { return this.takeOn && this.lobby?.ph === 'race' && !!this.run?.on() && this.allTake(); }
  /** not heard for longer than a race is ever quiet @param {Extract<GuestState, { kind: 'joined' }>} st */
  hostFaint(st) { return this.lobby?.ph === 'race' && this.now() - st.hostSeen > 1500; }
  /** @param {Lobby} L @param {string} from @param {string} why */
  take(L, from, why) {
    const able = /** @type {Set<string>} */ (new Set(this.run?.able() ? [this.pid] : []));
    this.state = { kind: 'taking', from, why, at: this.now(), order: L.pl.filter((p) => p.pid !== from).map((p) => p.pid), able };
    // (each game that runs the race tells the others the last it heard of it: then all know as much)
    this.emit('taking');
    if (!this.quick) this.every(100, () => { if (this.state.kind === 'taking') this.takeTick(); });
    this.quick = true;
  }
  /** @param {Msg & { from: string }} d */
  onSnap(d) {
    let st = this.state;
    if (st.kind === 'joined' && d.from !== st.hostPid && this.canTake() && this.hostFaint(st) && this.lobby?.pl.some((p) => p.pid === d.from)) {
      this.hostLost('quiet'); st = this.state;
    }
    if (st.kind === 'taking') {
      if (d.from === st.from) { this.heardAgain(st); this.emit('snap', d); return; }
      if (st.order.includes(d.from)) { st.able.add(d.from); this.emit('snap', d); }
      return;
    }
    if (st.kind !== 'joined' || d.from !== st.hostPid) return;
    st.hostSeen = this.now(); this.emit('snap', d);
  }
  /** the host was only quiet: as it was @param {Extract<GuestState, { kind: 'taking' }>} st */
  heardAgain(st) {
    if (st.why === 'left') return;
    const now = this.now();
    this.state = { kind: 'joined', hostPid: st.from, hostSeen: now, joinedAt: now, lastN: -1, saidFull: false, saidKicked: false };
  }
  /** The first in the lobby's list that runs the race goes on with it; the next, if that one doesn't. Nobody: it is over. */
  takeTick() {
    const st = this.state;
    if (st.kind !== 'taking' || this.closed) return;
    const gone = this.now() - st.at, line = st.order.filter((/** @type {string} */ p) => st.able.has(p)), k = line.indexOf(this.pid);
    if (gone < GATHER_MS) return;
    const first = st.order.slice(0, st.order.indexOf(this.pid)).every((/** @type {string} */ p) => st.able.has(p)) ? GATHER_MS : UNHEARD_MS;
    if (k >= 0 && gone >= first + k * TAKE_STEP_MS) {
      if (this.run?.ready()) this.promoteRace(st.from, st.why); else st.able.delete(this.pid);
      return;
    }
    if (gone < (line.length ? UNHEARD_MS + line.length * TAKE_STEP_MS : 0) + TAKE_NONE_MS) return;
    const L = /** @type {Lobby} */ (this.lobby), name = L.pl.find((p) => p.pid === st.from)?.name ?? 'The host';
    if (!this.handoffOn) { this.hostGone(st.why); return; }
    this.state = { kind: 'handoff', from: st.from, why: st.why, at: st.at, ph: 'race', order: st.order };
    this.emit('handoff', { why: st.why, name, ph: 'race' });
  }
  /** @param {string} from @param {string} why */
  promoteRace(from, why) {
    const L = /** @type {Lobby} */ (this.lobby);
    this.state = { kind: 'gone', why: 'promoted' };
    this.retire();
    const H = new HostSession(this.chan, {
      ...this.opts(), setup: L.setup, prev: from, players: L.pl.map((/** @type {Player} */ p) => ({ ...p, ping: undefined })), racing: { ck: L.ck ?? 0 },
      lobby: { rid: L.rid, name: L.name, pub: L.pub, chat: L.chat, out: L.out },
    });
    for (const pid of this.left) if (H.players.has(pid)) { H.gone.add(pid); H.byes.add(pid); }
    if (why === 'left') H.byes.add(from);
    this.successor = H;
    H.broadcast();
    this.emit('host', H);
    delete this.fns.host;
  }
  /** @param {string} from */
  promote(from) {
    const L = /** @type {Lobby} */ (this.lobby);
    this.state = { kind: 'gone', why: 'promoted' };
    this.retire();
    const racing = L.ph === 'race';
    // (not those the old host had stopped hearing: a guest gone already sat in the new lobby as "Not ready" until it timed
    // out, holding up the start. One only quiet for a moment comes back with its next hello.)
    const players = L.pl.filter((p) => p.pid !== from && p.pid !== this.pid && !(typeof p.ping === 'number' && p.ping < 0))
      .map(({ ping: _p, ...p }) => ({ ...p, ready: racing ? false : p.ready }));
    const H = new HostSession(this.chan, {
      ...this.opts(), setup: L.setup, prev: from, players,
      lobby: { rid: L.rid, name: L.name, pub: L.pub, chat: L.chat, res: L.res, out: L.out },
    });
    this.successor = H;
    this.emit('host', H);
    delete this.fns.host;
    H.broadcast();
    return H;
  }
  /** @param {object} inp */
  sendInput(inp) {
    const m = /** @type {ReturnType<typeof import('./protocol.js').encodeInput>} */ (inp);
    const to = this.hostPid;
    this.send(T.input, this.chan.kind === 'ws' && Number.isInteger(m.rid) ? { _bin: packInput(m), ...(to ? { to } : {}) } : inp);
  }
}
