// Harrier relay: a small WebSocket server for online races when the game is served as an
// ordinary website. It knows nothing about running: it groups connections by room code and
// passes each message on to everyone else in the room. No dependencies.
//
//   node server/relay.mjs            listens on port 8787 (or $PORT)
//   ORIGINS=https://example.org node server/relay.mjs
//   DATA=/var/lib/harrier node server/relay.mjs

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { accountApi } from './accounts.mjs';
import { statsApi } from './stats.mjs';
import { createRoomCore } from './roomCore.mjs';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
  '.bin': 'application/octet-stream', '.gz': 'application/gzip',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.webmanifest', '.xml', '.txt', '.bin']);

/** @param {number} op @param {Uint8Array} payload */
function frame(op, payload) {
  const n = payload.length;
  let head;
  if (n < 126) head = Buffer.from([0x80 | op, n]);
  else if (n < 65536) head = Buffer.from([0x80 | op, 126, n >> 8, n & 255]);
  else {
    head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127;
    head.writeUInt32BE(Math.floor(n / 2 ** 32), 2); head.writeUInt32BE(n >>> 0, 6);
  }
  return Buffer.concat([head, payload]);
}

function pickEncoding(ae, abs) {
  if (ae.includes('br') && fs.existsSync(abs + '.br')) return { enc: 'br', file: abs + '.br', dyn: false };
  if (ae.includes('gzip') && fs.existsSync(abs + '.gz')) return { enc: 'gzip', file: abs + '.gz', dyn: false };
  const ext = path.extname(abs);
  if (COMPRESSIBLE.has(ext)) {
    if (ae.includes('br')) return { enc: 'br', file: abs, dyn: true };
    if (ae.includes('gzip')) return { enc: 'gzip', file: abs, dyn: true };
  }
  return { enc: '', file: abs, dyn: false };
}

function makeStatic(dir) {
  const root = path.resolve(dir);
  const cache = new Map();
  return (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    const rawPath = new URL(req.url, 'http://x').pathname;
    const abs = path.resolve(root, (rawPath.endsWith('/') ? rawPath + 'index.html' : rawPath).replace(/^\/+/, ''));
    if (!abs.startsWith(root + path.sep) && abs !== root) return false;
    const { enc, file, dyn } = pickEncoding(String(req.headers['accept-encoding'] || ''), abs);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return false;
    const key = dyn ? `${file}|${enc}` : file;
    let entry = cache.get(key);
    if (!entry) {
      let buf = fs.readFileSync(file);
      const pack = dyn && buf.length >= 256;
      if (pack) {
        buf = enc === 'br'
          ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } })
          : zlib.gzipSync(buf, { level: 6 });
      }
      entry = { buf, enc: dyn && !pack ? '' : enc, etag: '"' + crypto.createHash('sha1').update(buf).digest('base64url').slice(0, 16) + '"' };
      if (cache.size > 1024) cache.clear();
      cache.set(key, entry);
    }
    const ext = path.extname(abs);
    const hashed = rawPath.startsWith('/js/c/') || rawPath.includes('?v=');
    const head = {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' ? 'public, max-age=300' : hashed ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
      etag: entry.etag, vary: 'Accept-Encoding', ...(entry.enc ? { 'content-encoding': entry.enc } : {}),
    };
    if (req.headers['if-none-match'] === entry.etag) { res.writeHead(304, head); res.end(); return true; }
    res.writeHead(200, head);
    res.end(req.method === 'HEAD' ? undefined : entry.buf);
    return true;
  };
}

function readWsHeader(buf, maxMsg) {
  if (buf.length < 2) return null;
  const b0 = buf[0], b1 = buf[1];
  let len = b1 & 0x7f, off = 2;
  if (len === 126) { if (buf.length < 4) return null; len = buf.readUInt16BE(2); off = 4; }
  else if (len === 127) { if (buf.length < 10) return null; if (buf.readUInt32BE(2) !== 0) return { err: 1009 }; len = buf.readUInt32BE(6); off = 10; }
  if (len > maxMsg) return { err: 1009 };
  if (!(b1 & 0x80)) return { err: 1002 };
  if (buf.length < off + 4 + len) return null;
  return { fin: (b0 & 0x80) !== 0, op: b0 & 0x0f, off, len };
}

const MAX_FRAGS = 64, MAX_BACKPRESSURE = 256 * 1024;

function pumpWsData(c, d, { maxMsg, core, sendRaw, kill }) {
  c.buf = c.buf.length ? Buffer.concat([c.buf, d]) : d;
  for (;;) {
    const h = readWsHeader(c.buf, maxMsg);
    if (!h) return;
    if ('err' in h) return kill(c, h.err);
    const mask = c.buf.subarray(h.off, h.off + 4), data = Buffer.from(c.buf.subarray(h.off + 4, h.off + 4 + h.len));
    for (let i = 0; i < h.len; i++) data[i] ^= mask[i & 3];
    c.buf = c.buf.subarray(h.off + 4 + h.len);
    if (h.op === 8) return kill(c, 1000);
    if (h.op === 9) {
      if (data.length > 125) return kill(c, 1002);
      if (core.spend(c)) sendRaw(c, 10, data);
      continue;
    }
    if (h.op === 10) continue;
    if (h.op === 1 || h.op === 2) { c.frag = [data]; c.fragBytes = data.length; c.fragOp = h.op; }
    else if (h.op === 0 && c.frag) { c.frag.push(data); c.fragBytes += data.length; }
    else return kill(c, 1002);
    if (c.fragBytes > maxMsg || c.frag.length > MAX_FRAGS) return kill(c, 1009);
    if (!h.fin) continue;
    const msg = c.frag.length === 1 ? c.frag[0] : Buffer.concat(c.frag, c.fragBytes);
    c.frag = null; c.fragBytes = 0;
    if (!core.spend(c)) continue;
    if (c.fragOp === 1) core.onText(c, msg.toString('utf8'));
    else if (c.fragOp === 2) core.onBinary(c, msg, false);
  }
}

export function startRelay({ port = 8787, host = '0.0.0.0', maxRoom = 72, maxDir = 500, dirEveryMs = 1000, maxMsg = 64 * 1024, origins = null, data = null, staticDir = null, authPerMin = 10, trustProxy = false, google = null, workerPorts = [], log = () => {} } = {}) {
  const all = new Set();
  let nextId = 1;
  const writeSafe = (c, out) => {
    if (c.dead || c.socket.destroyed) return;
    if (c.socket.writableLength > MAX_BACKPRESSURE) return;
    c.socket.write(out);
  };
  const sendRaw = (c, op, payload) => writeSafe(c, frame(op, payload));
  const writeRoom = (room, out, except) => {
    for (const o of core.rooms.get(room) ?? []) if (o !== except) writeSafe(o, out);
  };
  const core = createRoomCore({
    sendJson: (c, obj) => sendRaw(c, 1, Buffer.from(JSON.stringify(obj))),
    broadcastJson: (room, obj, except) => writeRoom(room, frame(1, Buffer.from(JSON.stringify(obj))), except),
    sendBin: (c, msg) => sendRaw(c, 2, msg),
    broadcastBin: (room, msg, except) => writeRoom(room, frame(2, msg), except),
  }, { maxRoom, maxDir, dirEveryMs, log });

  const drop = (c) => { if (c.dead) return; c.dead = true; all.delete(c); core.connected(-1); core.leave(c, true); };
  const kill = (c, code = 1000) => {
    if (c.dead) return;
    const p = Buffer.alloc(2); p.writeUInt16BE(code); sendRaw(c, 8, p); drop(c); c.socket.end();
  };
  const wsCtx = { maxMsg, core, sendRaw, kill };

  const api = data ? accountApi({ dir: data, origins, authPerMin, trustProxy, google, log }) : null;
  const serveStatic = staticDir ? makeStatic(staticDir) : null;
  const stats = statsApi({ core, workerPorts, dir: data, counts: api?.counts ?? null, log, trustProxy, origins });
  const server = http.createServer((req, res) => {
    if (stats(req, res) || api?.page(req, res) || api?.(req, res) || serveStatic?.(req, res)) return;
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Harrier relay. Connect with a WebSocket.\n');
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'], origin = req.headers.origin;
    if (!key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket' || (origins && origin && !origins.includes(origin))) {
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return;
    }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.setNoDelay(true);
    const c = { id: 'c' + (nextId++).toString(36), socket, room: null, presence: null, slot: 0, buf: Buffer.alloc(0), frag: null, fragBytes: 0, fragOp: 0, tokens: 200, last: Date.now(), heard: Date.now(), dead: false };
    all.add(c); core.connected(1);
    socket.on('data', (d) => { c.heard = Date.now(); try { pumpWsData(c, d, wsCtx); } catch (e) { log('bad frame', e.message); kill(c, 1002); } });
    socket.on('close', () => drop(c)); socket.on('end', () => drop(c)); socket.on('error', () => drop(c));
  });

  const ping = setInterval(() => {
    const now = Date.now();
    for (const c of all) {
      if (now - c.heard > 75000) { kill(c, 1001); continue; }
      sendRaw(c, 9, Buffer.alloc(0));
    }
  }, 30000);
  const stopAll = () => { clearInterval(ping); stats.stop(); core.close(); api?.close(); };
  server.on('close', stopAll);

  return new Promise((resolve) => server.listen(port, host, () => resolve({
    server, port: server.address().port, rooms: core.rooms,
    close: () => new Promise((r) => { stopAll(); for (const c of all) c.socket.destroy(); all.clear(); server.close(() => r()); }),
  })));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = +(process.env.PORT || process.argv[2] || 8787);
  const origins = process.env.ORIGINS ? process.env.ORIGINS.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const data = process.env.DATA || null, staticDir = process.env.STATIC || null, trustProxy = !!process.env.TRUST_PROXY;
  // the fast relay's workers, for the stats page: WORKER_PORTS=8800-8803 or 8800,8801
  const workerPorts = (process.env.WORKER_PORTS || '').split(',').flatMap((r) => {
    const [a, b = a] = r.split('-').map(Number);
    return Number.isInteger(a) && Number.isInteger(b) && b >= a && b - a < 256 ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [];
  });
  startRelay({ port, host: process.env.HOST || '0.0.0.0', origins, data, staticDir, trustProxy, google: { clientId: process.env.GOOGLE_CLIENT_ID || '' }, workerPorts, log: (...a) => console.log(new Date().toISOString(), ...a) }).then((r) => {
    console.log(`Harrier relay listening on port ${r.port}${data ? `, accounts in ${data}` : ''}${staticDir ? `, static ${staticDir}` : ''}`);
    // stopped (a restart, setup.sh run again): what's kept is written first (the stats' visits)
    for (const sig of /** @type {const} */ (['SIGTERM', 'SIGINT'])) process.once(sig, () => { r.close().finally(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); });
  });
}
