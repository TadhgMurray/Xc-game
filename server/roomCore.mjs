// Shared room, slot, rate-limit, presence and binary-routing core for both server/relay.mjs
// and server/fast.mjs. Pure room logic; transport I/O is supplied via a small adapter.

export const ROOM_RE = /^[A-Za-z0-9_-]{1,40}$/;

/**
 * @typedef {{ id: string, room: string | null, slot: number, presence: unknown, presenceText?: string, resume?: string | null,
 *   tokens: number, last: number, want?: string }} Peer
 * @typedef {
 *   | { t: 'join', room: string, resume: string | null }
 *   | { t: 'msg', topic: string, data: unknown }
 *   | { t: 'presence', data: unknown }
 *   | { t: 'leave' }
 * } ClientMsg
 * @typedef {{
 *   sendJson(p: Peer, obj: unknown): void,
 *   broadcastJson(room: string, obj: unknown, except: Peer | null): void,
 *   sendBin(p: Peer, data: Uint8Array): void,
 *   broadcastBin(room: string, data: Uint8Array, except: Peer): void,
 *   onJoinRoom?: (p: Peer, room: string) => void,
 *   onLeaveRoom?: (p: Peer, room: string, gone: boolean) => void,
 * }} RoomTransport
 * @typedef {{ maxRoom?: number, maxDir?: number, dirEveryMs?: number,
 *   log?: (...a: unknown[]) => void }} RoomOpts
 */

/** how long a player's id is kept for them once they are gone, and how many a room keeps */
const KEPT_MS = 10 * 60000, KEPT_MAX = 1000;

/** @param {string} room */
const isDir = (room) => room.endsWith('-open');
/** @param {string} room @param {Set<Peer>} set */
const listOf = (room, set) => [...set]
  .filter((o) => !isDir(room) || o.presence != null)
  .map((o) => ({ id: o.id, s: o.slot, data: o.presence }));

/** @param {string} text @returns {ClientMsg | null} */
function parseClientMsg(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || typeof raw !== 'object') return null;
  const m = /** @type {Record<string, unknown>} */ (raw);
  // JSON.parse takes nesting that JSON.stringify can't write back (a deep enough array throws
  // RangeError when relayed, which would take the whole process down): refuse it here
  if (m.data !== undefined) { try { JSON.stringify(m.data); } catch { return null; } }
  switch (m.t) {
    case 'join': return { t: 'join', room: typeof m.room === 'string' ? m.room : '',
      resume: typeof m.resume === 'string' && /^[a-z0-9]{12,40}$/.test(m.resume) ? m.resume : null };
    case 'msg': return typeof m.topic === 'string' && m.topic.length <= 40
      ? { t: 'msg', topic: m.topic, data: m.data ?? null } : null;
    case 'presence': return { t: 'presence', data: m.data ?? null };
    case 'leave': return { t: 'leave' };
    case 'ping': return { t: 'ping' };
    default: return null;
  }
}

class RoomCore {
  /** @param {RoomTransport} tx @param {RoomOpts} [o] */
  constructor(tx, { maxRoom = 72, maxDir = 500, dirEveryMs = 1000, log = () => {} } = {}) {
    this.tx = tx; this.maxRoom = maxRoom; this.maxDir = maxDir; this.dirEveryMs = dirEveryMs; this.log = log;
    /** @type {Map<string, Set<Peer>>} */ this.rooms = new Map();
    /** @type {Map<string, (Peer | null)[]>} */ this.roomSlots = new Map();
    /** whose each player's id is, by room: the token of the game that first said it (none: an older game's, which isn't kept)
     * @type {Map<string, Map<string, { resume: string, by: Peer }>>} */
    this.seats = new Map();
    /** @type {Map<string, ReturnType<typeof setTimeout>>} */ this.dirDue = new Map();
    this.binScratch = new Uint8Array(256);
    this.conns = 0; // open sockets, counted by the transport (connected())
    this.msgs = 0; this.bytes = 0; // messages and bytes in, since start
  }
  /** a socket opened (+1) or closed (-1) @param {number} d */
  connected(d) { this.conns += d; }
  /** What is going on, for the stats page: no ids, names or rooms' codes. */
  stats() {
    let races = 0, racing = 0, browsing = 0, biggest = 0;
    for (const [room, set] of this.rooms) {
      if (isDir(room)) { browsing += set.size; continue; }
      racing += set.size; if (set.size > 1) races++; biggest = Math.max(biggest, set.size);
    }
    return { conns: this.conns, rooms: this.rooms.size, races, racing, browsing, biggest, msgs: this.msgs, bytes: this.bytes };
  }
  /** @param {string} room */
  peersNow(room) {
    const set = this.rooms.get(room);
    if (set) this.tx.broadcastJson(room, { t: 'peers', peers: listOf(room, set) }, null);
  }
  /** The room's list sent round: at once to a race room when someone joins or leaves; a directory's at most once a
   * second, and a race room's presence changes at most every quarter second (a list sent to everyone each time anyone's
   * presence changed let one socket make the server send hundreds of times what it was sent).
   * @param {string} room @param {boolean} [change] only someone's presence changed */
  peers(room, change = false) {
    if (!isDir(room) && !change) { this.peersNow(room); return; }
    if (this.dirDue.has(room)) return;
    this.dirDue.set(room, setTimeout(() => { this.dirDue.delete(room); this.peersNow(room); }, isDir(room) ? this.dirEveryMs : 250));
  }
  /** May this socket be the player it says it is? Not one whom another game here is, or was a few minutes ago: they may be
   * on their way back (a page loaded again has its token still). @param {Peer} p @param {string} room @param {unknown} data */
  seated(p, room, data) {
    const pid = data && typeof data === 'object' && 'pid' in data ? data.pid : null;
    if (typeof pid !== 'string' || isDir(room)) return true;
    let seats = this.seats.get(room);
    if (!seats) this.seats.set(room, (seats = new Map()));
    const had = seats.get(pid);
    if (had && had.resume !== p.resume && (had.by.room === room || Date.now() - had.by.last < KEPT_MS)) return false;
    if (p.resume && pid.length <= 64 && (had || seats.size < KEPT_MAX)) seats.set(pid, { resume: p.resume, by: p });
    return true;
  }
  /** Fair share per socket: 60 msgs/sec, burst 200. @param {Peer} p */
  spend(p) {
    const now = Date.now();
    p.tokens = Math.min(200, p.tokens + ((now - p.last) / 1000) * 60);
    p.last = now;
    if (p.tokens < 1) return false;
    p.tokens--;
    return true;
  }
  /** @param {Peer} p @param {string} room @param {string | null} [resume] the client's own random token for this game */
  join(p, room, resume = null) {
    if (!ROOM_RE.test(room) || (p.want && room !== p.want)) { this.tx.sendJson(p, { t: 'error', why: 'bad room' }); return; }
    const set = this.rooms.get(room) ?? new Set();
    // the same client back on a new connection (its network changed, or the old one went quiet without closing): its old
    // connection taken out of the room at once, so the others hear the new one now rather than once the old one times out
    if (resume) for (const o of [...set]) if (o !== p && o.resume === resume) this.leave(o, true);
    p.resume = resume;
    if (set.size >= (isDir(room) ? this.maxDir : this.maxRoom) && !set.has(p)) { this.tx.sendJson(p, { t: 'error', why: 'full' }); return; }
    this.leave(p, false);
    let slots = this.roomSlots.get(room);
    if (!slots) { slots = new Array(256).fill(null); this.roomSlots.set(room, slots); }
    let slot = 1;
    while (slot < 256 && slots[slot]) slot++;
    p.slot = slot < 256 ? slot : 0;
    if (p.slot) slots[p.slot] = p;
    set.add(p); this.rooms.set(room, set); p.room = room;
    this.tx.onJoinRoom?.(p, room);
    this.tx.sendJson(p, { t: 'joined', id: p.id, room });
    if (isDir(room)) this.tx.sendJson(p, { t: 'peers', peers: listOf(room, set) });
    this.peers(room);
    this.log('join', p.id, room, set.size);
  }
  /** @param {Peer} p @param {boolean} gone */
  leave(p, gone) {
    const room = p.room;
    if (!room) return;
    p.room = null; p.presenceText = undefined; p.presence = null;
    const set = this.rooms.get(room), slots = this.roomSlots.get(room);
    if (slots && p.slot && slots[p.slot] === p) slots[p.slot] = null;
    p.slot = 0;
    this.tx.onLeaveRoom?.(p, room, gone);
    if (!set) return;
    set.delete(p);
    if (set.size) this.peers(room);
    else { this.rooms.delete(room); this.roomSlots.delete(room); this.seats.delete(room); }
  }
  /** @param {Peer} p @param {string} text */
  onText(p, text) {
    this.msgs++; this.bytes += text.length;
    const m = parseClientMsg(text);
    if (!m) return;
    switch (m.t) {
      case 'join': this.join(p, m.room, m.resume); break;
      case 'msg':
        if (p.room) this.tx.broadcastJson(p.room, { t: 'msg', topic: m.topic, data: m.data, from: p.id }, p);
        break;
      case 'presence':
        if (p.room) {
          const text = JSON.stringify(m.data ?? null), data = text.length <= 2048 && this.seated(p, p.room, m.data) ? m.data : null;
          if (text === p.presenceText && data != null) break; // (the same again: nothing to tell anyone)
          // (a socket's first presence goes around at once: it's who the socket says it is, needed before its first messages)
          const first = p.presenceText === undefined;
          p.presenceText = text; p.presence = data; this.peers(p.room, !first);
        }
        break;
      case 'leave': this.leave(p, false); break;
      // a client asking whether its own link still carries anything (a socket that has stopped can still read as open)
      case 'ping': this.tx.sendJson(p, { t: 'pong' }); break;
    }
  }
  /** @param {Peer} p @param {Uint8Array} msg @param {boolean} [copy] */
  onBinary(p, msg, copy = false) {
    this.msgs++; this.bytes += msg.length;
    if (!p.room) return;
    if (msg.length < 2 || !(msg[0] & 0x80)) { this.tx.broadcastBin(p.room, msg, p); return; }
    const to = msg[1];
    let out = msg;
    if (copy) {
      if (this.binScratch.length < msg.length) this.binScratch = new Uint8Array(Math.max(msg.length, this.binScratch.length * 2));
      this.binScratch.set(msg); this.binScratch[1] = p.slot;
      out = this.binScratch.subarray(0, msg.length);
    } else {
      msg[1] = p.slot;
    }
    if (to) {
      const target = this.roomSlots.get(p.room)?.[to];
      if (target && target !== p) this.tx.sendBin(target, out);
      return;
    }
    this.tx.broadcastBin(p.room, out, p);
  }
  close() {
    for (const t of this.dirDue.values()) clearTimeout(t);
    this.dirDue.clear();
  }
}

/** @param {RoomTransport} tx @param {RoomOpts} [o] */
export const createRoomCore = (tx, o) => new RoomCore(tx, o);
