// The game's server under load, on one core: made-up players racing in lobbies (as often and as much as a real race sends)
// while others read and save leagues, send runs for the records and sign in. How late each race message gets there.
//   taskset -c 1-3 node tools/serverload.mjs [--lobbies 10] [--each 5] [--secs 12] [--slow 1] [--accounts 20000: how many are on file already]
// The servers run on core 0, as setup.sh starts them: server/relay.mjs (accounts, leagues, records) and one server/fast.mjs.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { kinds } from '../tests/raceKinds.mjs';
import { RunRecorder, whole, stepsIn, TICK } from '../js/game/runLog.js';
import { keyOfRace } from '../js/game/boards.js';

const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : +process.argv[i + 1]; };
const LOBBIES = opt('lobbies', 10), EACH = opt('each', 5), SECS = opt('secs', 12), API = 18787, RACE = 18800;
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-load-'));
const start = (file, env) => spawn('taskset', ['-c', '0', process.execPath, file], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, HOST: '127.0.0.1', ...env } });
// accounts from before, each signed in on one device
const OLD = opt('accounts', 0), was = Date.now() - 1e9;
if (OLD) {
  const id = (i) => 'u' + String(i).padStart(18, '0'), of = (f) => Object.fromEntries(Array.from({ length: OLD }, (_, i) => f(i)));
  fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify({ byName: of((i) => ['old' + i, id(i)]), users: of((i) => [id(i), { user: 'old' + i, salt: 'a'.repeat(32), hash: 'b'.repeat(128), created: was }]) }));
  fs.writeFileSync(path.join(dir, 'tokens.json'), JSON.stringify(of((i) => [String(i).padStart(64, 'c'), { uid: id(i), exp: Date.now() + 1e10 }])));
}
const kids = [start('server/relay.mjs', { PORT: API, DATA: dir, TRUST_PROXY: '1', WORKER_PORTS: String(RACE) }), start('server/fast.mjs', { PORT: RACE, HARRIER_WORKER: '0' })];
const stop = () => { for (const k of kids) k.kill(); fs.rmSync(dir, { recursive: true, force: true }); };
process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
const cpu = () => kids.map((k) => { const s = fs.readFileSync(`/proc/${k.pid}/stat`, 'utf8').split(') ')[1].split(' '); return (+s[11] + +s[12]) * 10; });
const pc = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(1) : '-'; };
const show = (n, a) => `${n} ${a.length}: half in ${pc(a, 0.5)} ms, 99% in ${pc(a, 0.99)}, the slowest ${pc(a, 1)}`;

// --- the calls to the accounts' server
const agent = new http.Agent({ keepAlive: true, maxSockets: 64 });
let ips = 0, keys = 0; const ip = () => `10.${(++ips >> 16) & 255}.${(ips >> 8) & 255}.${ips & 255}`, took = {};
const call = (kind, method, p, body, token, from = ip()) => new Promise((ok, no) => {
  const t0 = performance.now(), r = http.request({ agent, port: API, host: '127.0.0.1', method, path: '/api/' + p, headers: { 'content-type': 'application/json', 'accept-encoding': 'br', 'x-forwarded-for': from, ...(token ? { authorization: 'Bearer ' + token } : {}) } }, (res) => {
    const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => { (took[kind] ??= []).push(performance.now() - t0); ok({ status: res.statusCode, raw: Buffer.concat(c) }); });
  });
  r.on('error', no); r.end(body ? JSON.stringify(body) : undefined);
});
const json = async (kind, ...a) => { const { default: z } = await import('node:zlib'), r = await call(kind, ...a); let b = r.raw; try { b = z.brotliDecompressSync(b); } catch { /* sent plain */ } return { status: r.status, ...JSON.parse(b.toString()) }; };

// --- the races: the host's word every tenth of a second or so, stamped with when it left
let late = [];
const joined = (ws, room, pid) => new Promise((ok) => { ws.binaryType = 'arraybuffer'; ws.onerror = () => { throw new Error('no race connection'); }; ws.onopen = () => { ws.send(JSON.stringify({ t: 'join', room, resume: pid.padEnd(24, 'x') })); ws.send(JSON.stringify({ t: 'presence', data: { pid, name: pid } })); ok(ws); }; });
async function lobby(n) {
  const all = await Promise.all(Array.from({ length: EACH }, async (_, i) => {
    const ws = new WebSocket(`ws://127.0.0.1:${RACE}/?room=load${n}`, { headers: { 'x-forwarded-for': ip() } }); await joined(ws, 'load' + n, `p${n}x${i}`);
    ws.onmessage = (e) => { if (typeof e.data !== 'string' && e.data.byteLength >= 16 && e.data.byteLength < 100) late.push(performance.now() - new DataView(e.data).getFloat64(4)); };
    return ws;
  }));
  const say = (ws, size) => { const b = new DataView(new ArrayBuffer(size)); b.setUint8(0, 0x80); b.setFloat64(4, performance.now()); ws.send(b.buffer); };
  const ts = [setInterval(() => say(all[0], 16), 105)];
  for (const g of all.slice(1)) ts.push(setInterval(() => say(g, 26), 1500 + Math.random() * 300));
  return () => { ts.forEach(clearInterval); all.forEach((w) => w.close()); };
}
/** a player whose line has stopped: in the room, and never reads again */
const stuck = (n) => new Promise((ok) => {
  const s = net.connect(RACE, '127.0.0.1', () => { s.write(`GET /?room=load${n} HTTP/1.1\r\nHost: x\r\nX-Forwarded-For: ${ip()}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${Buffer.alloc(16).toString('base64')}\r\n\r\n`); });
  s.once('data', () => { const b = Buffer.from(JSON.stringify({ t: 'join', room: 'load' + n })), h = Buffer.from([0x81, 0x80 | b.length, 0, 0, 0, 0]); s.write(Buffer.concat([h, b])); s.pause(); ok(s); });
});

for (let i = 0; i < 100; i++) { try { await call('', 'GET', 'nothing'); await fetch(`http://127.0.0.1:${RACE}/`); break; } catch { await wait(100); } }
const N = LOBBIES * EACH, users = [];
for (let i = 0; i < N; i++) users.push(await json('sign up', 'POST', 'signup', { user: 'load' + i, pass: 'longenough' }));
if (!users[0].token) throw new Error('no account: ' + JSON.stringify(users[0]));
const entry = { first: 'A', last: 'Runner', a: Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['k' + i, i * 1.5])) }, meet = (i, vs) => ({ s: 1, w: i % 60, k: 'k' + i, m: 'An invitational', vs, me: 3, th: 5, d: 2.5, live: false, at: 1e12 + i });
const codes = [];
for (let l = 0; l < LOBBIES; l++) {
  const mine = users.slice(l * EACH, (l + 1) * EACH), code = `LOAD${String(l).padStart(2, '2')}`.slice(0, 6), made = await json('', 'POST', 'leagues', { name: 'Load', code }, mine[0].token), c = made.code ?? code;
  if (made.error) throw new Error(made.error);
  codes.push(c); for (const u of mine.slice(1)) await call('', 'POST', `leagues/${c}/join`, {}, u.token);
  for (const u of mine) await call('', 'PUT', `leagues/${c}/results`, { results: Array.from({ length: 120 }, (_, i) => meet(i, mine[0].uid)) }, u.token);
}
const all = await kinds(), race = all.vcp ? all.vcp(3) : Object.values(all)[0](3), b = keyOfRace(race), rec = new RunRecorder(race), k = { over: 0 };
Object.assign(race.player.ctrl, { auto: false, touched: true, dialSet: true, effort: 1 });
while (!race.player.done) { const n = whole(0.09, k), m = stepsIn(n); rec.before(n); for (let j = 0; j < m; j++) race.step(n / TICK / m); rec.after(); }
const sent = JSON.parse(JSON.stringify({ o: rec.note, l: rec.log }));

async function phase(name, work) {
  late = []; for (const x of Object.keys(took)) delete took[x];
  const c0 = cpu(), t0 = performance.now(), until = t0 + SECS * 1000, end = await work?.(until);
  await wait(Math.max(0, until - performance.now())); const c1 = cpu(), s = (performance.now() - t0) / 1000; end?.();
  console.log(`${name}\n  ${show('race messages', late)}\n  the core: accounts' server ${((c1[0] - c0[0]) / s / 10).toFixed(0)}%, races ${((c1[1] - c0[1]) / s / 10).toFixed(0)}%`);
  for (const [x, a] of Object.entries(took)) console.log('  ' + show(x, a));
}
const leagues = (every) => async (until) => { await Promise.all(users.map(async (u, i) => { await wait(Math.random() * every); while (performance.now() < until) { const c = codes[Math.floor(i / EACH)], from = ip(); await call('save a league', 'PUT', `leagues/${c}/entry`, { entry: { ...entry, n: Math.random() } }, u.token, from); await call('read a league', 'GET', 'leagues/' + c, null, u.token, from); await call('read a board', 'GET', `marks?b=${encodeURIComponent(b)}&me=`, null, null, from); await wait(every); } })); };
const records = async (n) => { for (let i = 0; i < n; i++) { const r = await json('send a run', 'POST', 'marks', { b, key: String(++keys).padStart(32, '0'), name: 'Load', ...sent }); if (r.s !== 'wait') console.log('  a run was not taken:', JSON.stringify(r)); } };
const signIns = async (n) => { await Promise.all(Array.from({ length: n }, (_, i) => call('sign in', 'POST', 'signin', { user: 'load' + (i % N), pass: 'longenough' }))); };

const stops = await Promise.all(Array.from({ length: LOBBIES }, (_, n) => lobby(n))); await wait(500);
console.log(`${N} players in ${LOBBIES} lobbies, the servers on one core`);
await phase('only racing');
await phase('and everyone saves and reads a league and a board every 3 s', leagues(3000));
await phase('and 20 sign in at once', () => signIns(20));
await phase('and 20 runs wait to be checked', () => records(20));
let left = 20; const w0 = performance.now(); for (let i = 0; i < 600 && left; i++) { left = fs.readdirSync(path.join(dir, 'marks', 'queue')).length; if (left) await wait(200); }
console.log(`  the last of them checked ${((performance.now() - w0) / 1000 + SECS).toFixed(0)} s after they came`);
await phase('all of it at once', async (until) => { await Promise.all([leagues(3000)(until), signIns(20), records(20)]); });
if (opt('slow', 1)) {
  const s = await Promise.all(Array.from({ length: LOBBIES }, (_, n) => stuck(n)));
  const big = new WebSocket(`ws://127.0.0.1:${RACE}/?room=load0`, { headers: { 'x-forwarded-for': ip() } }); await joined(big, 'load0', 'big');
  await phase('one in each lobby has stopped reading, and one lobby gets 1 MB a second', async () => { const t = setInterval(() => { for (let i = 0; i < 5; i++) big.send(new Uint8Array(20000)); }, 100); return () => { clearInterval(t); big.close(); s.forEach((x) => x.destroy()); }; });
}
stops.forEach((f) => f()); process.exit();
