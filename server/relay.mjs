// Harrier relay: a small WebSocket server for online races when the game is served as an
// ordinary website. It knows nothing about running: it groups connections by room code and
// passes each message on to everyone else in the room. No dependencies.
//
//   node server/relay.mjs            listens on port 8787 (or $PORT)
//   ORIGINS=https://example.org node server/relay.mjs
//                                    only accept pages from these origins (comma-separated)
//   DATA=/var/lib/harrier node server/relay.mjs
//                                    also run accounts, stats and leagues (server/accounts.mjs),
//                                    kept in that directory
//
// Client to relay (JSON text frames):
//   { t: 'join', room }               join a room (letters, digits, - and _)
//   { t: 'msg', topic, data }         pass on to the rest of the room
//   { t: 'presence', data }           this connection's state; everyone gets the new list
//   { t: 'leave' }
// Relay to client:
//   { t: 'joined', id, room }  { t: 'error', why }  { t: 'msg', topic, data, from }
//   { t: 'peers', peers: [{ id, s, data }] }     s: the connection's slot in the room, 1-255
// Binary frames: [0x80 | topic, slot, body]. From a client the slot says who gets it (0:
// everyone else in the room); the relay sends it on with the sender's slot in its place.
// Frames without the 0x80 bit go to everyone else unchanged.
//
// A room whose name ends in '-open' is a directory (the game's list of open races): it takes
// up to `maxDir` connections instead of `maxRoom`, and its presence list goes out at most once
// a second, however often it changes.

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { accountApi } from './accounts.mjs';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
};

function makeStatic(dir) {
  const root = path.resolve(dir);
  const cache = new Map();
  return (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    const rawPath = new URL(req.url, 'http://x').pathname;
    const rel = rawPath === '/' ? 'index.html' : rawPath.replace(/^\/+/, '');
    const abs = path.resolve(root, rel);
    if (!abs.startsWith(root + path.sep) && abs !== root) return false;
    const ae = String(req.headers['accept-encoding'] || '');
    const enc = ae.includes('br') && fs.existsSync(abs + '.br') ? 'br' : ae.includes('gzip') && fs.existsSync(abs + '.gz') ? 'gzip' : '';
    const file = enc ? abs + (enc === 'br' ? '.br' : '.gz') : abs;
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return false;
    let entry = cache.get(file);
    if (!entry) {
      const buf = fs.readFileSync(file);
      const etag = '"' + crypto.createHash('sha1').update(buf).digest('base64url').slice(0, 16) + '"';
      entry = { buf, etag };
      if (cache.size > 512) cache.clear();
      cache.set(file, entry);
    }
    const ext = path.extname(abs);
    const head = {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' ? 'public, max-age=300' : 'public, max-age=86400',
      etag: entry.etag,
      vary: 'Accept-Encoding',
      ...(enc ? { 'content-encoding': enc } : {}),
    };
    if (req.headers['if-none-match'] === entry.etag) { res.writeHead(304, head); res.end(); return true; }
    res.writeHead(200, head);
    res.end(req.method === 'HEAD' ? undefined : entry.buf);
    return true;
  };
}

export function startRelay({ port = 8787, host = '0.0.0.0', maxRoom = 72, maxDir = 500, dirEveryMs = 1000, maxMsg = 64 * 1024, origins = null, data = null, staticDir = null, authPerMin = 10, trustProxy = false, log = () => {} } = {}) {
  const rooms = new Map(); // room -> Set of clients
  const roomSlots = new Map(); // room -> Array(256) of client by slot
  const all = new Set(); // every open connection
  let nextId = 1;

  const api = data ? accountApi({ dir: data, origins, authPerMin, trustProxy, log }) : null;
  const serveStatic = staticDir ? makeStatic(staticDir) : null;
  const server = http.createServer((req, res) => {
    if (api && api(req, res)) return;
    if (serveStatic && serveStatic(req, res)) return;
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Harrier relay. Connect with a WebSocket.\n');
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    const origin = req.headers.origin;
    if (!key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket' || (origins && origin && !origins.includes(origin))) {
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
      return;
    }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.setNoDelay(true);
    all.add(socket); socket.on('close', () => all.delete(socket));
    const c = { id: 'c' + (nextId++).toString(36), socket, room: null, presence: null, slot: 0, buf: Buffer.alloc(0), frag: null, fragOp: 0, tokens: 200, last: Date.now(), heard: Date.now(), dead: false };
    socket.on('data', (d) => { c.heard = Date.now(); try { onData(c, d); } catch (e) { log('bad frame', e.message); kill(c, 1002); } });
    socket.on('close', () => drop(c));
    socket.on('end', () => drop(c));
    socket.on('error', () => drop(c));
  });

  // --- frames ----------------------------------------------------------------------
  function frame(op, payload) {
    const n = payload.length;
    const head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeUInt32BE(Math.floor(n / 2 ** 32), 2); h.writeUInt32BE(n >>> 0, 6); return h; })();
    return Buffer.concat([head, payload]);
  }
  function sendRaw(c, op, payload) { if (!c.dead && !c.socket.destroyed) c.socket.write(frame(op, payload)); }
  const send = (c, obj) => sendRaw(c, 1, Buffer.from(JSON.stringify(obj)));
  function kill(c, code = 1000) {
    if (c.dead) return;
    const p = Buffer.alloc(2); p.writeUInt16BE(code);
    sendRaw(c, 8, p);
    drop(c);
    c.socket.end();
  }
  function onData(c, d) {
    c.buf = c.buf.length ? Buffer.concat([c.buf, d]) : d;
    for (;;) {
      if (c.buf.length < 2) return;
      const b0 = c.buf[0], b1 = c.buf[1], fin = (b0 & 0x80) !== 0, op = b0 & 0x0f;
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (c.buf.length < 4) return; len = c.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (c.buf.length < 10) return; if (c.buf.readUInt32BE(2) !== 0) return kill(c, 1009); len = c.buf.readUInt32BE(6); off = 10; }
      if (len > maxMsg) return kill(c, 1009);
      if (!(b1 & 0x80)) return kill(c, 1002); // browsers always mask
      if (c.buf.length < off + 4 + len) return;
      const mask = c.buf.subarray(off, off + 4), data = Buffer.from(c.buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
      c.buf = c.buf.subarray(off + 4 + len);
      if (op === 8) return kill(c, 1000);
      if (op === 9) { sendRaw(c, 10, data); continue; }
      if (op === 10) continue;
      if (op === 1 || op === 2) { c.frag = [data]; c.fragOp = op; }
      else if (op === 0 && c.frag) c.frag.push(data);
      else return kill(c, 1002);
      if (c.frag.reduce((s, x) => s + x.length, 0) > maxMsg) return kill(c, 1009);
      if (!fin) continue;
      const msg = c.frag.length === 1 ? c.frag[0] : Buffer.concat(c.frag); c.frag = null;
      if (c.fragOp === 1) onText(c, msg.toString('utf8'));
      else if (c.fragOp === 2) onBinary(c, msg);
    }
  }

  // --- rooms -----------------------------------------------------------------------------
  function onBinary(c, msg) {
    const now = Date.now();
    c.tokens = Math.min(200, c.tokens + ((now - c.last) / 1000) * 60); c.last = now;
    if (c.tokens < 1 || !c.room) return;
    c.tokens--;
    const set = rooms.get(c.room) || [];
    if (msg.length >= 2 && msg[0] & 0x80) {
      // short form: [0x80 | topic, slot to send to (0: everyone)], body. The relay puts the
      // sender's slot in place of the target, so no one can speak as anyone else.
      const to = msg[1]; msg[1] = c.slot;
      const out = frame(2, msg);
      if (to) {
        const o = roomSlots.get(c.room)?.[to];
        if (o && o !== c && !o.dead && !o.socket.destroyed) o.socket.write(out);
        return;
      }
      for (const o of set) if (o !== c && !o.dead && !o.socket.destroyed) o.socket.write(out);
      return;
    }
    const out = frame(2, msg);
    for (const o of set) if (o !== c && !o.dead && !o.socket.destroyed) o.socket.write(out);
  }
  function onText(c, text) {
    // a fair share each: about 60 messages a second, in bursts of up to 200
    const now = Date.now();
    c.tokens = Math.min(200, c.tokens + ((now - c.last) / 1000) * 60); c.last = now;
    if (c.tokens < 1) return;
    c.tokens--;
    let m; try { m = JSON.parse(text); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'join') {
      const room = typeof m.room === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(m.room) ? m.room : null;
      if (!room) return send(c, { t: 'error', why: 'bad room' });
      const set = rooms.get(room) || new Set();
      if (set.size >= (isDir(room) ? maxDir : maxRoom) && !set.has(c)) return send(c, { t: 'error', why: 'full' });
      leave(c);
      let slots = roomSlots.get(room);
      if (!slots) { slots = new Array(256).fill(null); roomSlots.set(room, slots); }
      let slot = 1; while (slot < 256 && slots[slot]) slot++;
      c.slot = slot < 256 ? slot : 0;
      if (c.slot) slots[c.slot] = c;
      set.add(c); rooms.set(room, set); c.room = room;
      send(c, { t: 'joined', id: c.id, room });
      if (isDir(room)) send(c, { t: 'peers', peers: listOf(room, set) }); // a newcomer to the list sees it at once
      peers(room);
      log('join', c.id, room, set.size);
    } else if (m.t === 'msg' && c.room && typeof m.topic === 'string' && m.topic.length <= 40) {
      const out = frame(1, Buffer.from(JSON.stringify({ t: 'msg', topic: m.topic, data: m.data ?? null, from: c.id })));
      for (const o of rooms.get(c.room) || []) if (o !== c && !o.dead) o.socket.write(out);
    } else if (m.t === 'presence' && c.room) {
      const s = JSON.stringify(m.data ?? null);
      c.presence = s.length <= 2048 ? m.data ?? null : null;
      peers(c.room);
    } else if (m.t === 'leave') leave(c);
  }
  const isDir = (room) => room.endsWith('-open');
  const dirDue = new Map(); // directory room -> timer for its next presence list
  function peers(room) {
    if (isDir(room)) {
      if (dirDue.has(room)) return;
      dirDue.set(room, setTimeout(() => { dirDue.delete(room); peersNow(room); }, dirEveryMs));
      return;
    }
    peersNow(room);
  }
  // a directory lists only those who have said something (hosts), not everyone looking
  const listOf = (room, set) => [...set].filter((o) => !isDir(room) || o.presence != null).map((o) => ({ id: o.id, s: o.slot, data: o.presence }));
  function peersNow(room) {
    const set = rooms.get(room); if (!set) return;
    const out = frame(1, Buffer.from(JSON.stringify({ t: 'peers', peers: listOf(room, set) })));
    for (const o of set) if (!o.dead && !o.socket.destroyed) o.socket.write(out);
  }
  function leave(c) {
    if (!c.room) return;
    const set = rooms.get(c.room), room = c.room, slots = roomSlots.get(room);
    c.room = null;
    if (slots && c.slot && slots[c.slot] === c) slots[c.slot] = null;
    c.slot = 0;
    if (!set) return;
    set.delete(c);
    if (set.size) peers(room); else { rooms.delete(room); roomSlots.delete(room); }
  }
  function drop(c) { if (c.dead) return; c.dead = true; leave(c); }

  // keep connections alive through proxies, and close ones that have gone silent
  const ping = setInterval(() => {
    const now = Date.now();
    for (const set of rooms.values()) for (const c of set) {
      if (now - c.heard > 75000) { kill(c, 1001); continue; }
      sendRaw(c, 9, Buffer.alloc(0));
    }
  }, 30000);
  const stopAll = () => { clearInterval(ping); for (const t of dirDue.values()) clearTimeout(t); dirDue.clear(); };
  server.on('close', stopAll);

  return new Promise((resolve) => server.listen(port, host, () => resolve({ server, port: server.address().port, rooms, close: () => new Promise((r) => { stopAll(); for (const s of all) s.destroy(); server.close(() => r()); }) })));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = +(process.env.PORT || process.argv[2] || 8787);
  const origins = process.env.ORIGINS ? process.env.ORIGINS.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const data = process.env.DATA || null, staticDir = process.env.STATIC || null, trustProxy = !!process.env.TRUST_PROXY;
  startRelay({ port, origins, data, staticDir, trustProxy, log: (...a) => console.log(new Date().toISOString(), ...a) }).then(({ port: p }) => console.log(`Harrier relay listening on port ${p}${data ? `, accounts in ${data}` : ''}${staticDir ? `, static ${staticDir}` : ''}`));
}
