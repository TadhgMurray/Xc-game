// Harrier fast relay: the same rooms and messages as server/relay.mjs, on uWebSockets.js (a
// WebSocket server written in C++) and spread over several processes, one per core. It carries
// online races only; accounts, stats and the game's files stay with server/relay.mjs.
//
//   WORKERS=4 PORT=8800 node server/fast.mjs
//          four processes on ports 8800 to 8803 (WORKERS defaults to the cores less one)
//   ORIGINS=https://example.org ...      only accept pages from these origins (comma-separated)
//
// Everyone in a room has to reach the same process, so a client names its room in the address
// (wss://host/ws?room=harrier-ABCD) and the proxy in front picks the process from that address
// (Caddy's lb_policy uri_hash; see server/Caddyfile). A connection can only join the room it
// named. The messages are the ones server/relay.mjs describes.

import os from 'node:os';
import { fork } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOM_RE = /^[A-Za-z0-9_-]{1,40}$/;
const dec = new TextDecoder();

/** @param {{ port?: number, host?: string, maxRoom?: number, maxDir?: number, dirEveryMs?: number, maxMsg?: number, origins?: string[] | null, tag?: string, log?: (...a: unknown[]) => void }} [o] */
export async function startFastRelay({ port = 8800, host = '0.0.0.0', maxRoom = 72, maxDir = 500, dirEveryMs = 1000, maxMsg = 64 * 1024, origins = null, tag = '', log = () => {} } = {}) {
  const { default: uWS } = await import('uWebSockets.js');
  /** @type {Map<string, Set<any>>} */
  const rooms = new Map();
  /** @type {Map<string, any[]>} */
  const roomSlots = new Map();
  const dirDue = new Map();
  let nextId = 1, listen = null;
  let binScratch = new Uint8Array(256);
  const isDir = (room) => room.endsWith('-open');
  const app = uWS.App();
  const json = (ws, obj) => { try { ws.send(JSON.stringify(obj), false); } catch { /* closed */ } };
  const listOf = (room, set) => [...set].filter((u) => !isDir(room) || u.presence != null).map((u) => ({ id: u.id, s: u.slot, data: u.presence }));
  function peersNow(room) {
    const set = rooms.get(room);
    if (set) app.publish(room, JSON.stringify({ t: 'peers', peers: listOf(room, set) }), false);
  }
  function peers(room) {
    if (!isDir(room)) { peersNow(room); return; }
    if (dirDue.has(room)) return;
    dirDue.set(room, setTimeout(() => { dirDue.delete(room); peersNow(room); }, dirEveryMs));
  }
  function leave(ws, u, gone) {
    if (!u.room) return;
    const room = u.room, set = rooms.get(room), slots = roomSlots.get(room);
    u.room = null;
    if (slots && u.slot && slots[u.slot] === u) slots[u.slot] = null;
    u.slot = 0;
    if (!gone) try { ws.unsubscribe(room); } catch { /* closed */ }
    if (!set) return;
    set.delete(u);
    if (set.size) peers(room); else { rooms.delete(room); roomSlots.delete(room); }
  }
  // a fair share each: about 60 messages a second, in bursts of up to 200
  function spend(u) {
    const now = Date.now();
    u.tokens = Math.min(200, u.tokens + ((now - u.last) / 1000) * 60); u.last = now;
    if (u.tokens < 1) return false;
    u.tokens--; return true;
  }
  function onText(ws, u, text) {
    let m; try { m = JSON.parse(text); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'join') {
      const room = typeof m.room === 'string' && ROOM_RE.test(m.room) && (!u.want || m.room === u.want) ? m.room : null;
      if (!room) { json(ws, { t: 'error', why: 'bad room' }); return; }
      const set = rooms.get(room) ?? new Set();
      if (set.size >= (isDir(room) ? maxDir : maxRoom) && !set.has(u)) { json(ws, { t: 'error', why: 'full' }); return; }
      leave(ws, u, false);
      let slots = roomSlots.get(room);
      if (!slots) { slots = new Array(256).fill(null); roomSlots.set(room, slots); }
      let slot = 1; while (slot < 256 && slots[slot]) slot++;
      u.slot = slot < 256 ? slot : 0;
      if (u.slot) slots[u.slot] = u;
      set.add(u); rooms.set(room, set); u.room = room; u.ws = ws;
      ws.subscribe(room);
      json(ws, { t: 'joined', id: u.id, room });
      if (isDir(room)) json(ws, { t: 'peers', peers: listOf(room, set) });
      peers(room);
    } else if (m.t === 'msg' && u.room && typeof m.topic === 'string' && m.topic.length <= 40) {
      ws.publish(u.room, JSON.stringify({ t: 'msg', topic: m.topic, data: m.data ?? null, from: u.id }), false);
    } else if (m.t === 'presence' && u.room) {
      u.presence = JSON.stringify(m.data ?? null).length <= 2048 ? m.data ?? null : null;
      peers(u.room);
    } else if (m.t === 'leave') leave(ws, u, false);
  }
  function onBinary(ws, u, buf) {
    if (!u.room) return;
    const msg = new Uint8Array(buf);
    if (msg.length >= 2 && msg[0] & 0x80) {
      // short form: the target's slot (0: everyone) becomes the sender's
      const to = msg[1];
      if (binScratch.length < msg.length) binScratch = new Uint8Array(Math.max(msg.length, binScratch.length * 2));
      binScratch.set(msg);
      binScratch[1] = u.slot;
      const out = binScratch.subarray(0, msg.length);
      if (!to) { ws.publish(u.room, out, true); return; }
      const o = roomSlots.get(u.room)?.[to];
      if (o && o !== u) { try { o.ws.send(out, true); } catch { /* closed */ } }
      return;
    }
    ws.publish(u.room, buf, true);
  }

  app.ws('/*', {
    maxPayloadLength: maxMsg,
    idleTimeout: 64, // pings go out on their own; a connection silent for this long is closed
    maxBackpressure: 256 * 1024, // a reader this far behind misses messages rather than holding memory
    upgrade: (res, req, context) => {
      const origin = req.getHeader('origin'), want = req.getQuery('room') ?? '';
      if (origins && origin && !origins.includes(origin)) { res.writeStatus('403 Forbidden').end(); return; }
      res.upgrade({ id: 'c' + tag + (nextId++).toString(36), want: ROOM_RE.test(want) ? want : '', room: null, slot: 0, presence: null, tokens: 200, last: Date.now(), ws: null },
        req.getHeader('sec-websocket-key'), req.getHeader('sec-websocket-protocol'), req.getHeader('sec-websocket-extensions'), context);
    },
    message: (ws, buf, isBinary) => {
      const u = ws.getUserData();
      if (!spend(u)) return;
      if (isBinary) onBinary(ws, u, buf); else onText(ws, u, dec.decode(buf));
    },
    close: (ws) => leave(ws, ws.getUserData(), true),
  });
  app.any('/*', (res) => { res.writeHeader('content-type', 'text/plain; charset=utf-8').end('Harrier relay. Connect with a WebSocket.\n'); });

  await new Promise((resolve, reject) => app.listen(host, port, (s) => { if (s) { listen = s; resolve(); } else reject(new Error('could not listen on ' + port)); }));
  log('listening', uWS.us_socket_local_port(listen));
  return {
    port: uWS.us_socket_local_port(listen), rooms,
    close: async () => {
      for (const t of dirDue.values()) clearTimeout(t);
      dirDue.clear();
      if (listen) uWS.us_listen_socket_close(listen);
      listen = null;
      app.close?.();
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = +(process.env.PORT || 8800);
  const origins = process.env.ORIGINS ? process.env.ORIGINS.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const log = (...a) => console.log(new Date().toISOString(), ...a);
  if (process.env.HARRIER_WORKER) {
    startFastRelay({ port, origins, tag: process.env.HARRIER_WORKER, log }).catch((e) => { console.error(e.message); process.exit(1); });
  } else {
    // one process per worker, each on its own port, started again if it stops
    const n = Math.max(1, +(process.env.WORKERS || os.cpus().length - 1));
    const self = fileURLToPath(import.meta.url);
    const start = (i) => {
      const child = fork(self, [], { env: { ...process.env, PORT: String(port + i), HARRIER_WORKER: i.toString(36) } });
      child.on('exit', (code) => { log(`worker ${i} stopped (${code}), starting it again`); setTimeout(() => start(i), 1000); });
    };
    for (let i = 0; i < n; i++) start(i);
    log(`Harrier fast relay: ${n} worker${n > 1 ? 's' : ''} on ports ${port} to ${port + n - 1}`);
  }
}
