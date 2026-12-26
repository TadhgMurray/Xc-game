// Ways to reach other players. Each one opens a channel for a room code with the same five
// calls, modeled on the claude.ai room:
//   emit(topic, data)  send to everyone else in the room (may be lost)
//   on(topic, fn)      hear what others send: fn(data)
//   presence(state)    set this player's own state, which newcomers also get
//   onPeers(fn)        fn(list of everyone's presence state) whenever it changes
//   leave()
// pickTransport() returns the first that works here: the claude.ai room, then a WebSocket
// relay if one is configured (config.js), then, only with the dev flag, BroadcastChannel
// between tabs of one browser.

import { relayUrl, devLocal, wait, claudeUse } from './config.js';
import { PROTO } from './protocol.js';

/** @typedef {Record<string, unknown>} Msg */
/**
 * @typedef {object} Chan a room, opened
 * @property {string} kind
 * @property {(topic: string, data: unknown) => void} emit
 * @property {(topic: string, fn: (data: unknown) => void) => void} on
 * @property {(state: unknown) => void} presence
 * @property {(fn: (list: Msg[]) => void) => void} onPeers
 * @property {() => void} leave
 * @property {() => boolean} [up] false while the connection is down (the relay)
 * @property {string} [key] what the relay knows this game by: with it another page can go on in its place (js/net/seat.js)
 */
/** @typedef {{ kind: string, open(code: string, key?: string): Promise<Chan> }} Transport */

/** @template T @param {() => T} fn @returns {T | undefined} */
const safe = (fn) => { try { return fn(); } catch (e) { console.warn('net', e); return undefined; } };
/** @param {unknown} x @returns {x is Msg} */
const isMsg = (x) => !!x && typeof x === 'object';

/** a list that may come as an array, a Map or an object @param {unknown} x @returns {unknown[]} */
function normList(x) {
  if (Array.isArray(x)) return x;
  if (x instanceof Map) return [...x.values()];
  return isMsg(x) ? Object.values(x) : [];
}
/** presence lists come in whatever shape the transport uses: keep the states that are ours
 * @param {unknown} peers @returns {Msg[]} */
export function normPeers(peers) {
  return normList(peers).flatMap((p) => {
    const c = isMsg(p) ? [p, p.presence, p.state, p.data].find((c) => isMsg(c) && typeof c.pid === 'string') : null;
    return isMsg(c) ? [c] : [];
  });
}

// --- the claude.ai room ----------------------------------------------------------------
/** @typedef {{ emit(t: string, d: unknown): void, on(t: string, fn: (d: unknown) => void): unknown,
 *   presence(s: unknown): void, onPeers(fn: (p: unknown) => void): unknown, leave?: () => void,
 *   join?: (name: string) => Promise<RoomApi> }} RoomApi */
let roomP = /** @type {Promise<RoomApi | null> | null} */ (null);
/** can take a while, and may come back null (not on claude.ai, or not allowed) */
export function roomApi() {
  roomP ??= (async () => {
    try { return /** @type {RoomApi | null} */ (await Promise.race([claudeUse()?.('room'), wait(12000, null)])) ?? null; }
    catch { return null; }
  })();
  return roomP;
}
// The room delivers each moment as { topic, data, peer, isMe, sameTab, ... } and each change of who is here as
// { peers, joined, left, updated }; an older one gave the data and the list themselves. Both are read.
/** @param {unknown} m @returns {unknown} */
export const roomData = (m) => (isMsg(m) && 'topic' in m && 'peer' in m ? m.data : m);
/** @param {unknown} c @returns {unknown} */
const roomPeers = (c) => (isMsg(c) && Array.isArray(c.peers) ? c.peers : c);
// A moment may be at most 4 KiB of JSON: a bigger one (a full lobby's list, the results near the end) goes in parts,
// put back together on arrival. A part lost loses that message only; the senders send their state again anyway.
const PART = 3000;
/** the parts of data to send: [data] when it fits @param {unknown} data @param {() => string} id @returns {unknown[]} */
export function splitMsg(data, id) {
  const s = JSON.stringify(data ?? null);
  if (s.length <= PART) return [data];
  const k = id(), n = Math.ceil(s.length / PART);
  return Array.from({ length: n }, (_, i) => ({ _p: k, i, n, s: s.slice(i * PART, (i + 1) * PART) }));
}
/** what puts the parts back together: a message as it is, or once its last part is in, the whole; null meanwhile */
export function joiner() {
  const open = /** @type {Map<string, { got: string[], n: number, left: number, at: number }>} */ (new Map());
  return (/** @type {unknown} */ d, /** @type {string} */ from = '') => {
    if (!isMsg(d) || typeof d._p !== 'string') return d;
    const n = Number(d.n), i = Number(d.i);
    if (!(n > 1 && n <= 64 && i >= 0 && i < n && Number.isInteger(i) && typeof d.s === 'string')) return null;
    const key = from + '/' + d._p, now = Date.now();
    for (const [k, o] of open) if (now - o.at > 10000) open.delete(k); // (parts of a message that never all came)
    let o = open.get(key);
    if (!o || o.n !== n) { o = { got: [], n, left: n, at: now }; open.set(key, o); }
    if (o.got[i] == null) { o.got[i] = d.s; o.left--; }
    if (o.left) return null;
    open.delete(key);
    try { return JSON.parse(o.got.join('')); } catch { return null; }
  };
}
let partNo = 0;
const partId = () => (Date.now() % 1e8).toString(36) + (partNo++).toString(36);
/** @param {RoomApi} ch @returns {Chan} */
function wrapRoom(ch) {
  const offs = /** @type {unknown[]} */ ([]), join = joiner();
  return {
    kind: 'room',
    emit: (topic, data) => { for (const part of splitMsg(data, partId)) safe(() => Promise.resolve(ch.emit(topic, part)).catch((e) => console.warn('room', topic, e))); },
    on: (topic, fn) => {
      offs.push(safe(() => ch.on(topic, (m) => {
        if (isMsg(m) && m.sameTab === true) return; // (our own, back)
        const d = join(roomData(m), isMsg(m) && typeof m.peer === 'string' ? m.peer : '');
        if (d != null) fn(d);
      })));
    },
    presence: (state) => safe(() => Promise.resolve(ch.presence(/** @type {Record<string, unknown>} */ (state))).catch((e) => console.warn('room presence', e))),
    onPeers: (fn) => { offs.push(safe(() => ch.onPeers((c) => fn(normPeers(roomPeers(c)))))); },
    leave: () => { for (const o of offs) if (typeof o === 'function') safe(/** @type {() => void} */ (o)); safe(() => ch.leave?.()); },
  };
}
/** (tests: the game's channel over a room as the platform hands it over) @param {RoomApi} ch */
export const wrapRoomForTest = (ch) => wrapRoom(ch);
/** a room's name: lower case letters, digits, - _ . only (the room refuses any other) @param {string} code */
export const roomName = (code) => ('harrier-' + code).toLowerCase().replace(/[^a-z0-9_.-]/g, '-').slice(0, 48);
/** @returns {Promise<Transport | null>} */
async function roomTransport() {
  const room = await roomApi();
  if (typeof room?.emit !== 'function') return null;
  return { kind: 'room', open: async (code) => wrapRoom(room.join ? await room.join(roomName(code)) : room) };
}

/** Who the player is on claude.ai, for a default name. Names may be empty. */
export async function profileName() {
  try {
    const u = /** @type {{ id(): Promise<unknown>, profiles(ids: unknown[]): Promise<unknown> } | null} */ (
      await Promise.race([claudeUse()?.('user'), wait(4000, null)]));
    if (!u) return '';
    const p = await u.profiles([await u.id()]);
    for (const x of normList(p)) {
      const n = isMsg(x) ? [x.name, x.displayName].find(Boolean) : x;
      if (typeof n === 'string' && n) return n;
    }
  } catch { /* no profile */ }
  return '';
}

/** Messages to everyone on `hs[topic]`, and peer lists to `peerFns`: what both of the
 * transports below keep. */
function listeners() {
  const hs = /** @type {Record<string, ((d: unknown) => void)[]>} */ ({});
  const peerFns = /** @type {((list: Msg[]) => void)[]} */ ([]);
  return {
    on: (/** @type {string} */ topic, /** @type {(d: unknown) => void} */ fn) => { (hs[topic] ??= []).push(fn); },
    onPeers: (/** @type {(list: Msg[]) => void} */ fn) => { peerFns.push(fn); },
    /** @param {unknown} topic @param {unknown} data */
    hear: (topic, data) => { if (typeof topic === 'string') for (const fn of hs[topic] ?? []) safe(() => fn(data)); },
    /** @param {Msg[]} list */
    peers: (list) => { for (const fn of peerFns) safe(() => fn(list)); },
  };
}

// --- a WebSocket relay (server/relay.mjs) -------------------------------------------------
const BIN_TOPICS = ['snap', 'input', 'lobby', 'hello', 'bye'];
/** [0x80 | topic, slot to send to (0: everyone)], body: the relay fills in who sent it
 * @param {string} topic @param {Msg} data @param {number} to */
function packBin(topic, data, to) {
  const tid = BIN_TOPICS.indexOf(topic);
  if (tid < 0) return null;
  const bin = /** @type {Uint8Array} */ (data._bin), out = new Uint8Array(2 + bin.length);
  out[0] = 0x80 | tid; out[1] = to; out.set(bin, 2);
  return out;
}
/** @param {ArrayBuffer} buf @param {Map<number, string>} who slot -> pid */
function unpackBin(buf, who) {
  const u = new Uint8Array(buf);
  if (u.length < 3 || !(u[0] & 0x80)) return null;
  const topic = BIN_TOPICS[u[0] & 0x7f], from = who.get(u[1]);
  if (!topic || !from) return null;
  return { topic, data: { v: PROTO, from, _bin: u.subarray(2) } };
}
/** @param {unknown[]} list @param {Map<string, string>} prevIdToPid */
function bindPeers(list, prevIdToPid) {
  // a pid stays with the connection that had it while that connection is still listed (a stale
  // socket can't take it over); once that one has gone, the reconnected socket gets it
  const listed = new Set(list.map((p) => (isMsg(p) && typeof p.id === 'string' ? p.id : '')));
  const prevOwner = new Map([...prevIdToPid].filter(([id]) => listed.has(id)).map(([id, pid]) => [pid, id]));
  const who = /** @type {Map<number, string>} */ (new Map());
  const slotOf = /** @type {Map<string, number>} */ (new Map());
  const idToPid = /** @type {Map<string, string>} */ (new Map());
  for (const p of list) {
    const pid = isMsg(p) && isMsg(p.data) ? p.data.pid : null;
    if (!isMsg(p) || typeof p.s !== 'number' || p.s <= 0 || typeof pid !== 'string') continue;
    const cid = typeof p.id === 'string' ? p.id : '';
    const owner = prevOwner.get(pid);
    if ((owner && cid && owner !== cid) || slotOf.has(pid)) continue;
    who.set(p.s, pid); slotOf.set(pid, p.s);
    if (cid) idToPid.set(cid, pid);
  }
  return { who, slotOf, idToPid };
}
/** @param {string} url @returns {Transport} */
export function wsTransport(url) {
  return {
    kind: 'ws',
    open: (code, key) => new Promise((resolve, reject) => {
      const L = listeners();
      let ws = /** @type {WebSocket | null} */ (null), mine = /** @type {unknown} */ (null);
      let closed = false, tries = 0, opened = false;
      // this game's own random token, sent with each join and told to nobody else: on a reconnect the relay drops the old
      // connection from the room, and it keeps this player's id for whoever has the token (server/roomCore.mjs)
      const resume = key ?? Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => (b % 36).toString(36)).join('');
      // the relay's slot for each player in the room, both ways, plus conn id -> claimed pid
      let who = /** @type {Map<number, string>} */ (new Map()), slotOf = /** @type {Map<string, number>} */ (new Map()), idToPid = /** @type {Map<string, string>} */ (new Map());
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let reconnT;
      // the link's own health: the relay answers a ping, so silence from it means this end has lost the link (not that
      // the others went quiet). Only once a pong has come back: an older relay never answers.
      let lastRx = 0, pongs = false;
      /** @type {ReturnType<typeof setInterval> | undefined} */
      let pingT;
      const stale = () => pongs && Date.now() - lastRx > 4500;
      const clearSlots = () => { who = new Map(); slotOf = new Map(); idToPid = new Map(); };
      const send = (/** @type {object} */ m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
      const connT = setTimeout(() => { if (!opened) { closed = true; safe(() => ws?.close()); reject(new Error('timeout')); } }, 8000);
      /** @type {Chan} */
      const chan = {
        kind: 'ws', key: resume,
        emit: (topic, data) => {
          if (ws?.readyState !== 1) return;
          if (isMsg(data) && data._bin instanceof Uint8Array) {
            const frame = packBin(topic, data, (typeof data.to === 'string' ? slotOf.get(data.to) : 0) ?? 0);
            if (frame) { ws.send(frame); return; }
          }
          ws.send(JSON.stringify({ t: 'msg', topic, data }));
        },
        on: L.on,
        presence: (state) => { mine = state; send({ t: 'presence', data: state }); },
        onPeers: L.onPeers,
        leave: () => { closed = true; clearTimeout(connT); clearTimeout(reconnT); clearInterval(pingT); clearSlots(); send({ t: 'leave' }); safe(() => ws?.close()); },
        up: () => !closed && ws?.readyState === 1 && !stale(),
      };
      /** @param {Msg} m */
      const take = (m) => {
        if (m.t === 'pong') { pongs = true; return; }
        if (m.t === 'joined' && !opened) { opened = true; clearTimeout(connT); resolve(chan); }
        else if (m.t === 'error') {
          closed = true; clearTimeout(connT); clearTimeout(reconnT); clearInterval(pingT); clearSlots(); safe(() => ws?.close());
          if (!opened) reject(new Error(typeof m.why === 'string' && m.why ? m.why : 'refused'));
        } else if (m.t === 'msg') {
          // a message speaks for a player only from the connection that player's presence is on: one that never said who
          // it is can't make players up (each would be let into the lobby) or answer as a host
          const bound = typeof m.from === 'string' ? idToPid.get(m.from) : undefined;
          if (isMsg(m.data) && typeof m.data.from === 'string' && m.data.from !== bound) return;
          L.hear(m.topic, m.data);
        } else if (m.t === 'peers') {
          const list = Array.isArray(m.peers) ? m.peers : [];
          ({ who, slotOf, idToPid } = bindPeers(list, idToPid));
          L.peers(normPeers(list.map((p) => (isMsg(p) ? p.data : undefined))));
        }
      };
      const connect = () => {
        try {
          // the room in the address too, so a relay spread over several processes can send everyone in it to the same one
          const u = new URL(url); u.searchParams.set('room', 'harrier-' + code);
          ws = new WebSocket(u.href); ws.binaryType = 'arraybuffer';
        } catch (e) { clearTimeout(connT); reject(e); return; }
        ws.onopen = () => {
          lastRx = Date.now(); tries = 0; clearSlots();
          // ask every 1.5 s; nothing back for long: drop this socket, and the reconnect (with the resume token) takes over
          clearInterval(pingT);
          const me = ws;
          pingT = setInterval(() => {
            if (ws !== me || me?.readyState !== 1) { clearInterval(pingT); return; }
            send({ t: 'ping' });
            if (pongs && Date.now() - lastRx > 9000) { // (a dead socket's close can take a minute to come: don't wait for it)
              clearInterval(pingT); me.onclose = null; me.onmessage = null; safe(() => me.close()); clearSlots();
              tries++; clearTimeout(reconnT); reconnT = setTimeout(() => { if (!closed) connect(); }, 300);
            }
          }, 1500);
          send({ t: 'join', room: 'harrier-' + code, resume }); if (mine) send({ t: 'presence', data: mine }); };
        ws.onmessage = (e) => {
          lastRx = Date.now();
          if (e.data instanceof ArrayBuffer) { const u = unpackBin(e.data, who); if (u) L.hear(u.topic, u.data); return; }
          /** @type {unknown} */ let m; try { m = JSON.parse(String(e.data)); } catch { return; }
          if (isMsg(m)) take(m);
        };
        ws.onclose = () => {
          clearSlots();
          if (closed) return;
          if (!opened) { clearTimeout(connT); reject(new Error('no relay')); return; }
          // a dropped connection: keep trying, less often as it goes on (at most every five seconds), until the game leaves.
          tries++; clearTimeout(reconnT); reconnT = setTimeout(() => { if (!closed) connect(); }, Math.min(5000, 600 * tries));
        };
        ws.onerror = () => {};
      };
      connect();
    }),
  };
}

// --- two tabs of one browser (testing) --------------------------------------------------
/** @returns {Transport} */
export function localTransport() {
  return {
    kind: 'local',
    open: async (code) => {
      const bc = new BroadcastChannel('harrier-mp-' + code), me = Math.random().toString(36).slice(2), L = listeners();
      const peers = /** @type {Map<string, { data: unknown, seen: number }>} */ (new Map());
      let mine = /** @type {unknown} */ (null);
      const notify = () => { const list = [...peers.values()].map((p) => p.data); if (mine) list.push(mine); L.peers(normPeers(list)); };
      const post = (/** @type {Msg} */ m) => safe(() => bc.postMessage({ ...m, id: me }));
      bc.onmessage = (e) => {
        const m = /** @type {unknown} */ (e.data);
        if (!isMsg(m) || m.id === me) return;
        const id = String(m.id), prev = peers.get(id);
        switch (m.k) {
          case 'm': L.hear(m.topic, m.data); break;
          case 'p':
            peers.set(id, { data: m.data, seen: Date.now() });
            if (!prev || JSON.stringify(prev.data) !== JSON.stringify(m.data)) notify();
            break;
          case 'b': if (peers.delete(id)) notify(); break;
          case 'q': if (mine) post({ k: 'p', data: mine }); break;
        }
      };
      // BroadcastChannel has no "they've gone": everyone repeats their presence each second,
      // and a tab not heard from for a few seconds is gone
      const hb = setInterval(() => {
        if (mine) post({ k: 'p', data: mine });
        let gone = false;
        for (const [id, p] of peers) if (Date.now() - p.seen > 3500) { peers.delete(id); gone = true; }
        if (gone) notify();
      }, 1000);
      post({ k: 'q' });
      return {
        kind: 'local',
        emit: (topic, data) => post({ k: 'm', topic, data }),
        on: L.on,
        presence: (state) => { mine = state; post({ k: 'p', data: state }); notify(); },
        onPeers: L.onPeers,
        leave: () => { clearInterval(hb); post({ k: 'b' }); safe(() => bc.close()); },
      };
    },
  };
}

export const OPEN_MS = 10000;
/** Open a room, but not for ever: a claude.ai room or a relay that never answers gives up after
 * `ms` (and a room that turns up later is left at once). Throws on failure or timeout.
 * @param {Transport} tr @param {string} code @param {number} [ms] @param {string} [key] @returns {Promise<Chan>} */
export function openRoom(tr, code, ms = OPEN_MS, key) {
  return new Promise((resolve, reject) => {
    let done = false;
    const t = setTimeout(() => { done = true; reject(new Error('timeout')); }, ms);
    Promise.resolve().then(() => tr.open(code, key)).then((ch) => {
      if (done) { safe(() => ch.leave()); return; }
      done = true; clearTimeout(t);
      resolve(ch);
    }, (/** @type {unknown} */ e) => { if (!done) { done = true; clearTimeout(t); reject(e); } });
  });
}

/** The first way to play online that works here, or null. Cached: the room lookup can be slow.
 * @type {Promise<Transport | null> | null} */
let pickP = null;
export function pickTransport() {
  pickP ??= (async () => {
    const room = await roomTransport(), url = relayUrl();
    if (room) return room;
    if (url && typeof WebSocket === 'function') return wsTransport(url);
    return devLocal() && typeof BroadcastChannel === 'function' ? localTransport() : null;
  })();
  return pickP;
}
/** what pickTransport would say without waiting for the room: for showing "checking..." */
export function quickGuess() {
  if (relayUrl()) return 'ws';
  return devLocal() ? 'local' : null;
}
