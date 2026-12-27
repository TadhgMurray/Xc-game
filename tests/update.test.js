// The site keeping itself up to date (server/update.sh), run against a small stand-in for the game, its repository and its two servers:
// a new version goes up when nobody is racing, waits while somebody is, and one that doesn't build or doesn't answer never stays up.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), UPDATE = path.join(HERE, '../server/update.sh');
const has = (/** @type {string} */ c) => spawnSync('sh', ['-c', `command -v ${c}`]).status === 0;
const skip = process.platform !== 'linux' || !['bash', 'git', 'curl', 'flock', 'npm'].every(has);
const T = realpathSync(mkdtempSync(path.join(tmpdir(), 'harrier-update-'))), SRC = path.join(T, 'src'), APP = path.join(T, 'site'), BIN = path.join(T, 'bin'), STATE = path.join(T, 'state');
const P = 21000 + (process.pid % 20000), PORTS = { RELAY_PORT: P, RACE_PORT: P + 1, TRY_PORT: P + 3 };
const git = (/** @type {string} */ dir, /** @type {string[]} */ ...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' }).trim();
const put = (/** @type {string} */ f, /** @type {string} */ s) => { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, s); };

// a server that answers everything, /stats with who is racing (a file the test writes)
const server = (/** @type {string} */ name) => `import http from 'node:http'; import fs from 'node:fs';
http.createServer((q, s) => { if (q.url === '/stats') { s.end(fs.readFileSync(${JSON.stringify(path.join(T, 'racing'))}, 'utf8')); return; } s.end('${name} ' + fs.readFileSync('version', 'utf8')); }).listen(+process.env.PORT, '127.0.0.1');\n`;
/** a new version on main @param {string} v @param {Record<string, string>} [files] */
function release(v, files = {}) {
  put(path.join(SRC, 'version'), v);
  put(path.join(SRC, 'build.mjs'), `import fs from 'node:fs'; fs.mkdirSync('dist/js/c', { recursive: true }); fs.writeFileSync('dist/js/c/main-${v}.js', '1');
fs.writeFileSync('dist/index.html', '<script type="module" src="js/c/main-${v}.js"></script>');\n`);
  put(path.join(SRC, 'server/relay.mjs'), server('relay')); put(path.join(SRC, 'server/fast.mjs'), server('races'));
  for (const [f, s] of Object.entries(files)) put(path.join(SRC, f), s);
  git(SRC, 'add', '-A'); git(SRC, 'commit', '-qm', v);
  return git(SRC, 'rev-parse', 'HEAD');
}
const racing = (/** @type {number} */ n, races = n > 1 ? 1 : 0) => writeFileSync(path.join(T, 'racing'), JSON.stringify({ conns: n + 3, rooms: 2, races, racing: n, browsing: 3 }));
const env = { ...process.env, PATH: BIN + ':' + process.env.PATH, HARRIER_CONF: path.join(T, 'none'), DOMAIN: 'example.org', REPO: SRC, BRANCH: 'main', WORKERS: '1', APP, STATE, RUNAS: '',
  LOCK: path.join(T, 'lock'), ...Object.fromEntries(Object.entries(PORTS).map(([k, v]) => [k, String(v)])) };
const update = () => { const r = spawnSync('bash', [UPDATE], { env, encoding: 'utf8', timeout: 100e3 }); return { code: r.status, out: r.stdout + r.stderr }; };
const site = async () => (await fetch(`http://127.0.0.1:${P}/`)).text();
const at = () => git(APP, 'rev-parse', 'HEAD');

/** @type {string} */ let first;
if (!skip) {
  mkdirSync(SRC); git(SRC, 'init', '-q', '-b', 'main');
  first = release('one', { 'package.json': JSON.stringify({ name: 't', version: '1.0.0', private: true, type: 'module', scripts: { build: 'node build.mjs' } }),
    'package-lock.json': JSON.stringify({ name: 't', version: '1.0.0', lockfileVersion: 3, requires: true, packages: { '': { name: 't', version: '1.0.0' } } }),
    'js/net/config.js': "export const RELAY_URL = 'wss://old/ws';\n", 'server/setup.sh': '#\n', 'server/update.sh': '#\n' });
  execFileSync('git', ['clone', '-q', SRC, APP]); execFileSync('node', ['build.mjs'], { cwd: APP });
  // systemctl restart: the two servers from the site's folder, on their ports
  put(path.join(BIN, 'systemctl'), `#!/bin/bash
for f in ${T}/pid-*; do [ -f "$f" ] && kill "$(cat "$f")" 2>/dev/null; done; sleep 0.3
cd ${APP}
PORT=${PORTS.RELAY_PORT} setsid node server/relay.mjs >/dev/null 2>&1 9>&- & echo $! > ${T}/pid-relay
PORT=${PORTS.RACE_PORT} setsid node server/fast.mjs >/dev/null 2>&1 9>&- & echo $! > ${T}/pid-races\n`);
  chmodSync(path.join(BIN, 'systemctl'), 0o755);
  racing(0);
  execFileSync(path.join(BIN, 'systemctl'), ['restart']);
}
after(() => {
  for (const n of ['relay', 'races']) { try { process.kill(+readFileSync(path.join(T, 'pid-' + n), 'utf8')); } catch { /* gone */ } }
  rmSync(T, { recursive: true, force: true });
});

test('nothing new: nothing done', { skip }, () => {
  const r = update();
  assert.deepEqual([r.code, r.out, at()], [0, '', first]);
});

test('a new version waits for a race to end, then goes up, and open pages still get the old one\'s scripts', { skip }, async () => {
  const two = release('two');
  racing(5);
  let r = update();
  assert.equal(r.code, 0, r.out); assert.match(r.out, /waiting for 5/); assert.equal(at(), first);
  assert.match(await site(), /relay one/);
  racing(1); // (alone in a room, waiting for a friend)
  r = update(); assert.match(r.out, /waiting for 1/); assert.doesNotMatch(r.out, /building/, 'built once');
  racing(0);
  r = update(); assert.equal(r.code, 0, r.out); assert.equal(at(), two);
  assert.match(await site(), /relay two/);
  assert.deepEqual(['one', 'two'].map((v) => existsSync(path.join(APP, `dist/js/c/main-${v}.js`))), [true, true]);
  assert.match(readFileSync(path.join(APP, 'js/net/config.js'), 'utf8'), /wss:\/\/example\.org\/ws/);
  assert.deepEqual(['-next', '-old'].map((x) => existsSync(APP + x)), [false, false]);
});

test('one that doesn\'t build, or whose server doesn\'t start, never goes up and isn\'t tried twice; the next one is', { skip }, async () => {
  const was = at();
  release('bad', { 'build.mjs': 'process.exit(1);\n' });
  let r = update(); assert.equal(r.code, 1); assert.match(r.out, /build failed/); assert.equal(at(), was);
  r = update(); assert.deepEqual([r.code, r.out], [0, '']);
  release('crash', { 'server/fast.mjs': 'throw new Error("no");\n' });
  r = update(); assert.equal(r.code, 1); assert.match(r.out, /didn't start/); assert.equal(at(), was);
  assert.match(await site(), /relay two/);
});

test('one that starts on trial but not in the site\'s place: the old one is put back', { skip }, async () => {
  const was = at();
  release('late', { 'server/relay.mjs': `if (+process.env.PORT === ${PORTS.RELAY_PORT}) process.exit(1);\n` + server('relay') });
  let r = update(); assert.equal(r.code, 1); assert.match(r.out, /didn't answer with it/); assert.equal(at(), was);
  assert.match(await site(), /relay two/);
  const good = release('good', { 'server/setup.sh': '# new\n' });
  r = update(); assert.equal(r.code, 0, r.out); assert.equal(at(), good); assert.match(r.out, /run setup\.sh by hand/);
  assert.match(await site(), /relay good/);
});

test('not while setup.sh or another one is at work', { skip }, async () => {
  const was = at();
  release('later');
  const p = spawn('flock', [path.join(T, 'lock'), 'sleep', '3']);
  await new Promise((f) => setTimeout(f, 400));
  assert.match(update().out, /at work/); assert.equal(at(), was);
  p.kill(); await new Promise((f) => p.once('exit', f));
});
