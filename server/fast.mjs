// Harrier fast relay: the same rooms and messages as server/relay.mjs, on uWebSockets.js (a
// WebSocket server written in C++) and spread over several processes, one per core. It carries
// online races only; accounts, stats and the game's files stay with server/relay.mjs.
//
//   WORKERS=4 PORT=8800 node server/fast.mjs
//          four processes on ports 8800 to 8803 (WORKERS defaults to the cores less one)
//   ORIGINS=https://example.org ...      only accept pages from these origins (comma-separated)

import os from 'node:os';
import { fork } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROOM_RE, createRoomCore } from './roomCore.mjs';

const dec = new TextDecoder();

/**
 * @typedef {import('./roomCore.mjs').Peer & { ws: { send(m: string | Uint8Array, bin: boolean): void,
 *   publish(t: string, m: string | Uint8Array, bin: boolean): void,
 *   subscribe(t: string): void, unsubscribe(t: string): void } | null }} FastPeer
 */

/** @param {{ port?: number, host?: string, maxRoom?: number, maxDir?: number, dirEveryMs?: number, maxMsg?: number, origins?: string[] | null, tag?: string, maxPerIp?: number, log?: (...a: unknown[]) => void }} [o] */
export async function startFastRelay({ port = 8800, host = '0.0.0.0', maxRoom = 72, maxDir = 500, dirEveryMs = 1000, maxMsg = 64 * 1024, origins = null, tag = '', maxPerIp = 24, log = () => {} } = {}) {
  /** @type {Map<string, number>} */
  const perIp = new Map();
  const { default: uWS } = await import('uWebSockets.js');
  const app = uWS.App();
  let nextId = 1;
  /** @type {unknown} */
  let listen = null;

  /** @param {FastPeer} u @param {string | Uint8Array} data @param {boolean} bin */
  const send = (u, data, bin) => { try { u.ws?.send(data, bin); } catch { /* closed */ } };

  const core = createRoomCore({
    sendJson: (p, obj) => send(/** @type {FastPeer} */ (p), JSON.stringify(obj), false),
    broadcastJson: (room, obj, except) => {
      const str = JSON.stringify(obj);
      if (except) /** @type {FastPeer} */ (except).ws?.publish(room, str, false);
      else app.publish(room, str, false);
    },
    sendBin: (p, data) => send(/** @type {FastPeer} */ (p), data, true),
    broadcastBin: (room, data, except) => { /** @type {FastPeer} */ (except).ws?.publish(room, data, true); },
    onJoinRoom: (p, room) => { /** @type {FastPeer} */ (p).ws?.subscribe(room); },
    onLeaveRoom: (p, room, gone) => {
      if (!gone) try { /** @type {FastPeer} */ (p).ws?.unsubscribe(room); } catch { /* closed */ }
    },
  }, { maxRoom, maxDir, dirEveryMs, log });

  app.ws('/*', {
    maxPayloadLength: maxMsg,
    idleTimeout: 64,
    maxBackpressure: 256 * 1024,
    upgrade: (res, req, context) => {
      const origin = req.getHeader('origin'), want = req.getQuery('room') ?? '';
      if (origins && origin && !origins.includes(origin)) { res.writeStatus('403 Forbidden').end(); return; }
      // a cap on sockets from one address, so one client can't fill the race list for everyone
      // (behind Caddy the address is the proxy's: the client's is the first X-Forwarded-For)
      const raw = Buffer.from(res.getRemoteAddressAsText()).toString();
      const local = /^(127\.|::1$|::ffff:127\.|0000:0000:0000:0000:0000:0000:0000:0001)/.test(raw);
      const ip = (local && req.getHeader('x-forwarded-for').split(',')[0].trim()) || raw;
      if ((perIp.get(ip) ?? 0) >= maxPerIp) { res.writeStatus('429 Too Many Requests').end(); return; }
      res.upgrade({
        ip, id: 'c' + tag + (nextId++).toString(36), want: ROOM_RE.test(want) ? want : '',
        room: null, slot: 0, presence: null, tokens: 200, last: Date.now(), ws: null,
      }, req.getHeader('sec-websocket-key'), req.getHeader('sec-websocket-protocol'), req.getHeader('sec-websocket-extensions'), context);
    },
    message: (ws, buf, isBinary) => {
      const u = /** @type {FastPeer} */ (ws.getUserData());
      u.ws = ws;
      if (!core.spend(u)) return;
      // a throw here would end the process and every race on it: drop the sender instead
      try {
        if (isBinary) core.onBinary(u, new Uint8Array(buf), true);
        else core.onText(u, dec.decode(buf));
      } catch (e) { log('bad message', /** @type {Error} */ (e).message); try { ws.end(1008); } catch { /* closed */ } }
    },
    open: (ws) => { core.connected(1); const ip = ws.getUserData().ip; perIp.set(ip, (perIp.get(ip) ?? 0) + 1); },
    close: (ws) => {
      core.connected(-1);
      const u = ws.getUserData(), n = (perIp.get(u.ip) ?? 1) - 1;
      if (n > 0) perIp.set(u.ip, n); else perIp.delete(u.ip);
      core.leave(/** @type {FastPeer} */ (u), true);
    },
  });
  // the counts for the stats page (server/stats.mjs asks each worker), only from this machine
  app.get('/stats', (res) => {
    const ip = Buffer.from(res.getRemoteAddressAsText()).toString();
    if (!/^(127\.|::1$|0000:0000:0000:0000:0000:0000:0000:0001|::ffff:127\.)/.test(ip)) { res.writeStatus('403 Forbidden').end(); return; }
    const m = process.memoryUsage();
    res.writeHeader('content-type', 'application/json').end(JSON.stringify({ ...core.stats(), rss: m.rss, up: process.uptime() }));
  });
  app.any('/*', (res) => { res.writeHeader('content-type', 'text/plain; charset=utf-8').end('Harrier relay. Connect with a WebSocket.\n'); });

  await new Promise((resolve, reject) => app.listen(host, port, (s) => {
    if (s) { listen = s; resolve(); } else reject(new Error('could not listen on ' + port));
  }));
  log('listening', uWS.us_socket_local_port(listen));
  return {
    port: uWS.us_socket_local_port(listen),
    rooms: core.rooms,
    close: async () => {
      core.close();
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
    startFastRelay({ port, host: process.env.HOST || '0.0.0.0', origins, tag: process.env.HARRIER_WORKER, log }).catch((e) => { console.error(e.message); process.exit(1); });
  } else {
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
