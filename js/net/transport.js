// Ways to reach other players. Each one opens a channel for a room code with the same five
// calls, modelled on the claude.ai room:
//   emit(topic, data)  send to everyone else in the room (may be lost)
//   on(topic, fn)      hear what others send: fn(data)
//   presence(state)    set this player's own state, which newcomers also get
//   onPeers(fn)        fn(list of everyone's presence state) whenever it changes
//   leave()
// pickTransport() returns the first that works here: the claude.ai room, then a WebSocket
// relay if one is configured (config.js), then, only with the dev flag, BroadcastChannel
// between tabs of one browser.

import { relayUrl, devLocal } from './config.js';

const wait = (ms, v) => new Promise((res) => setTimeout(() => res(v), ms));
const safe = (fn) => { try { return fn(); } catch (e) { console.warn('net', e); return undefined; } };

// presence lists come in whatever shape the transport uses: keep the states that are ours
export function normPeers(peers) {
  const list = Array.isArray(peers) ? peers : peers && typeof peers === 'object' ? (peers instanceof Map ? [...peers.values()] : Object.values(peers)) : [];
  const out = [];
  for (const p of list) {
    for (const c of [p, p?.presence, p?.state, p?.data]) if (c && typeof c === 'object' && typeof c.pid === 'string') { out.push(c); break; }
  }
  return out;
}

// --- the claude.ai room ----------------------------------------------------------------
let roomP = null;
export function roomApi() {
  // can take a while, and may come back null (not on claude.ai, or not allowed)
  roomP ||= (async () => { try { return (await Promise.race([window.claude?.use?.('room'), wait(12000, null)])) || null; } catch { return null; } })();
  return roomP;
}
function wrapRoom(ch) {
  const offs = [];
  return {
    kind: 'room',
    emit: (topic, data) => safe(() => ch.emit(topic, data)),
    on: (topic, fn) => { const off = safe(() => ch.on(topic, (data) => fn(data))); offs.push(off); },
    presence: (state) => safe(() => ch.presence(state)),
    onPeers: (fn) => { const off = safe(() => ch.onPeers((peers) => fn(normPeers(peers)))); offs.push(off); },
    leave: () => { for (const o of offs) if (typeof o === 'function') safe(o); safe(() => ch.leave?.()); },
  };
}
async function roomTransport() {
  const room = await roomApi();
  if (!room || typeof room.emit !== 'function') return null;
  return { kind: 'room', open: async (code) => wrapRoom(typeof room.join === 'function' ? await room.join('harrier-' + code) : room) };
}

// Who the player is on claude.ai, for a default name. Names may be empty.
export async function profileName() {
  try {
    const u = await Promise.race([window.claude?.use?.('user'), wait(4000, null)]);
    if (!u) return '';
    const id = await u.id();
    const p = await u.profiles([id]);
    const list = Array.isArray(p) ? p : p && typeof p === 'object' ? Object.values(p) : [];
    for (const x of list) { const n = typeof x === 'string' ? x : x?.name || x?.displayName || ''; if (n) return String(n); }
  } catch { /* no profile */ }
  return '';
}

// --- a WebSocket relay (server/relay.mjs) -------------------------------------------------
export function wsTransport(url) {
  return {
    kind: 'ws',
    open: (code) => new Promise((resolve, reject) => {
      const hs = {}, peerFns = [];
      let ws = null, mine = null, closed = false, tries = 0, opened = false;
      const send = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
      const chan = {
        kind: 'ws',
        emit: (topic, data) => send({ t: 'msg', topic, data }),
        on: (topic, fn) => { (hs[topic] ||= []).push(fn); },
        presence: (state) => { mine = state; send({ t: 'presence', data: state }); },
        onPeers: (fn) => peerFns.push(fn),
        leave: () => { closed = true; send({ t: 'leave' }); safe(() => ws.close()); },
        up: () => !!ws && ws.readyState === 1,
      };
      const connect = () => {
        try { ws = new WebSocket(url); } catch (e) { reject(e); return; }
        ws.onopen = () => { tries = 0; send({ t: 'join', room: 'harrier-' + code }); if (mine) send({ t: 'presence', data: mine }); };
        ws.onmessage = (e) => {
          let m; try { m = JSON.parse(e.data); } catch { return; }
          if (!m || typeof m !== 'object') return;
          if (m.t === 'joined' && !opened) { opened = true; resolve(chan); }
          else if (m.t === 'error' && !opened) { closed = true; reject(new Error(m.why || 'refused')); safe(() => ws.close()); }
          else if (m.t === 'msg' && typeof m.topic === 'string') for (const fn of hs[m.topic] || []) safe(() => fn(m.data));
          else if (m.t === 'peers') { const list = normPeers((Array.isArray(m.peers) ? m.peers : []).map((p) => p?.data)); for (const fn of peerFns) safe(() => fn(list)); }
        };
        ws.onclose = () => {
          if (closed) return;
          if (!opened) { reject(new Error('no relay')); return; }
          // a dropped connection: keep trying, less often as it goes on (at most every five
          // seconds), until the game leaves. The session decides how long to wait for people.
          tries++; setTimeout(() => { if (!closed) connect(); }, Math.min(5000, 600 * tries));
        };
        ws.onerror = () => {};
      };
      connect();
      setTimeout(() => { if (!opened) { closed = true; safe(() => ws.close()); reject(new Error('timeout')); } }, 8000);
    }),
  };
}

// --- two tabs of one browser (testing) --------------------------------------------------
export function localTransport() {
  return {
    kind: 'local',
    open: async (code) => {
      const bc = new BroadcastChannel('harrier-mp-' + code), me = Math.random().toString(36).slice(2);
      const hs = {}, peerFns = [], peers = new Map();
      let mine = null;
      const notify = () => { const list = [...peers.values()].map((p) => p.data); if (mine) list.push(mine); for (const fn of peerFns) safe(() => fn(normPeers(list))); };
      const post = (m) => safe(() => bc.postMessage({ ...m, id: me }));
      bc.onmessage = (e) => {
        const m = e.data; if (!m || typeof m !== 'object' || m.id === me) return;
        if (m.k === 'm' && typeof m.topic === 'string') for (const fn of hs[m.topic] || []) safe(() => fn(m.data));
        else if (m.k === 'p') { const prev = peers.get(m.id); peers.set(m.id, { data: m.data, seen: Date.now() }); if (!prev || JSON.stringify(prev.data) !== JSON.stringify(m.data)) notify(); }
        else if (m.k === 'b') { if (peers.delete(m.id)) notify(); }
        else if (m.k === 'q' && mine) post({ k: 'p', data: mine });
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
        on: (topic, fn) => { (hs[topic] ||= []).push(fn); },
        presence: (state) => { mine = state; post({ k: 'p', data: state }); notify(); },
        onPeers: (fn) => peerFns.push(fn),
        leave: () => { clearInterval(hb); post({ k: 'b' }); safe(() => bc.close()); },
      };
    },
  };
}

// Open a room, but not for ever: a claude.ai room or a relay that never answers gives up after
// `ms` (and a room that turns up later is left at once). Throws on failure or timeout.
export const OPEN_MS = 10000;
export function openRoom(tr, code, ms = OPEN_MS) {
  return new Promise((resolve, reject) => {
    let done = false;
    const t = setTimeout(() => { done = true; reject(new Error('timeout')); }, ms);
    Promise.resolve().then(() => tr.open(code)).then((ch) => {
      if (done) { safe(() => ch?.leave?.()); return; }
      done = true; clearTimeout(t);
      ch ? resolve(ch) : reject(new Error('no room'));
    }, (e) => { if (!done) { done = true; clearTimeout(t); reject(e); } });
  });
}

// The first way to play online that works here, or null. Cached: the room lookup can be slow.
let pickP = null;
export function pickTransport() {
  pickP ||= (async () => {
    const room = await roomTransport();
    if (room) return room;
    const url = relayUrl();
    if (url && typeof WebSocket === 'function') return wsTransport(url);
    if (devLocal() && typeof BroadcastChannel === 'function') return localTransport();
    return null;
  })();
  return pickP;
}
// what pickTransport would say without waiting for the room: for showing "checking..."
export function quickGuess() { return relayUrl() ? 'ws' : devLocal() ? 'local' : null; }
