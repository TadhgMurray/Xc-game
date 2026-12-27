// All players' records on the server: a run is checked before it is listed, one a player, and can be taken down.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { kinds } from './raceKinds.mjs';
import { RunRecorder, whole, stepsIn, TICK } from '../js/game/runLog.js';
import { boardKey, dayKey, keyOfRace, okKey, okSame, anyRoute, routeOf, sameKey, trackKey, wxKey } from '../js/game/boards.js';
import { okName, shownName } from '../js/game/okName.js';
import { accountId, deviceId, playerNumbers } from '../server/numbers.mjs';
import { RNG } from '../js/util.js';
import { wxOf } from '../js/sim/forecast.js';
import { dailyRace } from '../js/ui/daily.js';
import { sameRunnerRace } from '../js/ui/sameRunner.js';
import { dailyOn, dayOf, dayStart } from '../js/game/daily.js';

const { startRelay } = await import('../server/relay.mjs');
const all = await kinds();

/** a run of a race, sent as the game sends it; push: how hard */
function run(race, push = 1) {
  const rec = new RunRecorder(race), c = race.player.ctrl, k = { over: 0 };
  Object.assign(c, { auto: false, touched: true, dialSet: true, effort: push });
  while (!race.player.done) { const n = whole(0.09, k), m = stepsIn(n); rec.before(n); for (let j = 0; j < m; j++) race.step(n / TICK / m); rec.after(); }
  return JSON.parse(JSON.stringify({ o: rec.note, l: rec.log }));
}
const KEYS = ['a', 'b', 'c'].map((x) => x.repeat(32));

async function server(dir) {
  const R = await startRelay({ port: 0, host: '127.0.0.1', data: dir });
  const call = async (method, p, body, token) => {
    const r = await fetch(`http://127.0.0.1:${R.port}/api/${p}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: r.status, body: await r.json() };
  };
  const board = async (b, me = '') => (await call('GET', `marks?b=${encodeURIComponent(b)}&me=${me}`)).body;
  const sent = async (b, x) => {
    const r = await call('POST', 'marks', { b, ...x });
    // (as long as the server takes: it gives up on a run itself after 90 s, and checks at a low priority, behind any other tests)
    for (const t0 = performance.now(); r.body.s === 'wait' && performance.now() - t0 < 200e3;) { r.body.s = (await call('GET', `marks/run?me=${r.body.id}&b=${encodeURIComponent(b)}`)).body.s; await new Promise((f) => setTimeout(f, 50)); }
    return r;
  };
  return { R, call, board, sent };
}

test('a run is checked, listed, bettered, renamed and taken down', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-marks-'));
  let S = await server(dir);
  try {
    const race = all.t1500(3), b = keyOfRace(race), slow = run(race, 0.93), fast = run(all.t1500(3), 1);
    assert.ok(fast.l.t < slow.l.t);
    const A = { key: KEYS[0], name: 'Ana  <b>' }, r1 = await S.sent(b, { ...A, ...slow });
    assert.equal(r1.status, 202); assert.equal(r1.body.s, 'ok');
    let B = await S.board(b, r1.body.id);
    assert.equal(B.me, 1); assert.equal(B.rows[0].n, 'Ana b'); assert.equal(B.rows[0].rn, 'Riley Shaw'); assert.ok(B.rows[0].r > 300, 'its rating');
    assert.equal(B.rows[0].t, Math.round(slow.l.t * 100) / 100);
    // no key or uid of theirs is given out
    assert.ok(!JSON.stringify(B).includes(KEYS[0]));
    // a better one takes its place; a worse one is not even waited for
    assert.equal((await S.sent(b, { ...A, ...fast })).body.s, 'ok');
    assert.equal((await S.sent(b, { ...A, ...slow })).body.s, 'own');
    B = await S.board(b, r1.body.id); assert.equal(B.of, 1); assert.equal(B.rows[0].t, Math.round(fast.l.t * 100) / 100);
    // a time that isn't the run's, a better runner than there was, a run for another board
    const lie = structuredClone(fast); lie.l.t -= 5;
    const other = await S.sent(b, { key: KEYS[1], name: 'Ben', ...lie }); assert.equal(other.body.s, 'no');
    const strong = structuredClone(fast); strong.o.R[strong.o.me][2][0] = 99; assert.equal((await S.sent(b, { key: KEYS[1], name: 'Ben', ...strong })).body.s, 'no');
    assert.equal((await S.sent(boardKey('vcp', 'hsB', 5000), { key: KEYS[1], name: 'Ben', ...fast })).status, 400);
    for (const bad of [{ name: '' }, { name: 'h1tler' }, { key: 'x' }, { l: null }, { o: { ...fast.o, c: '../x' } }]) assert.equal((await S.sent(b, { key: KEYS[1], name: 'Ben', ...fast, ...bad })).status, 400);
    assert.equal((await S.board(b)).of, 1);
    // it's all there after a restart, and signing up brings it along, with the player's number
    assert.equal(B.rows[0].no, 1000);
    await S.R.close(); S = await server(dir);
    const up = (await S.call('POST', 'signup', { user: 'ana', pass: 'longenough', key: KEYS[0] })).body, token = up.token;
    assert.equal(up.no, 1000);
    assert.equal((await S.call('POST', 'signup', { user: 'ben', pass: 'longenough', key: KEYS[0] })).body.no, 1001); // (a key's number goes once)
    const named = await S.call('POST', 'marks/name', { key: KEYS[0], name: 'Ana Two' }, token);
    B = await S.board(b, named.body.id); assert.equal(B.me, 1); assert.equal(B.of, 1); assert.equal(B.rows[0].n, 'Ana Two'); assert.equal(B.rows[0].no, 1000);
    await S.call('POST', 'marks/clear', { key: KEYS[0] }, token);
    assert.equal((await S.board(b)).of, 0);
    assert.equal((await S.call('GET', 'me', null, token)).body.no, 1000); // (taking marks down gives no number away)
    assert.ok(!fs.readdirSync(path.join(dir, 'marks', 'by')).length); assert.ok(!fs.readdirSync(path.join(dir, 'marks', 'queue')).length);
  } finally { await S.R.close(); fs.rmSync(dir, { recursive: true }); }
});
test('the race of the day: the day makes the race, and the first try stands', async () => {
  // (always the same day, 5000 m with 84 runners: today's own can be 8000 m with 210, which takes many times as long to check)
  const day = 20814, real = Date.now, off = dayStart(day) + 12 * 36e5 - real();
  Date.now = () => real() + off;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-marks-')), S = await server(dir);
  try {
    assert.equal(dayOf(), day);
    const mk = (p) => run(dailyRace(dailyOn(day), 'Zed Zed'), p).l, a = mk(0.95), z = mk(1), b = dayKey(day);
    const [r, s] = [await S.sent(b, { key: KEYS[0], name: 'Ana', day, l: a }), await S.sent(b, { key: KEYS[1], name: 'Ben', day, l: z })];
    assert.equal(r.body.s, 'ok'); assert.equal(s.body.s, 'ok');
    assert.equal((await S.sent(b, { key: KEYS[0], name: 'Ana', day, l: z })).body.s, 'own');
    const B = await S.board(b, r.body.id); assert.equal(B.of, 2); assert.equal(B.me, 2); assert.deepEqual(B.rows.map((x) => x.n), ['Ben', 'Ana']);
    assert.equal((await S.sent(dayKey(day - 3), { key: KEYS[2], name: 'Cy', day: day - 3, l: z })).status, 400);
  } finally { Date.now = real; await S.R.close(); fs.rmSync(dir, { recursive: true }); }
});
test('a run stands on its course\'s board and on the one of its weather at the gun, if it was that weather', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-wx-')), S = await server(dir);
  try {
    const { soloRace, quickState } = await import('../js/ui/quick.js');
    /** @param {string} wx @param {number} push */
    const at = (wx, push) => { const race = soloRace(new RNG(31), { ...quickState({ kind: 'xc', course: 'glendoveer', div: 'hsB', field: 'dual' }, {}), wx }); return { race, x: run(race, push) }; };
    const dry = at('clear', 1), rain = at('rain', 0.9), b = keyOfRace(rain.race), A = { key: KEYS[0], name: 'Ana' };
    assert.equal(wxOf(dry.race), 'clear'); assert.equal(wxOf(rain.race), 'rain'); assert.equal(keyOfRace(dry.race), b); assert.ok(dry.x.l.t < rain.x.l.t);
    const id = (await S.sent(b, { ...A, ...dry.x })).body.id;
    // slower than your best there, and still your best in the rain: checked and listed there, the main board as it was
    assert.equal((await S.sent(b, { ...A, ...rain.x })).body.s, 'ok');
    const [all_, wet, sun, fog] = await Promise.all([b, wxKey(b, 'rain'), wxKey(b, 'clear'), wxKey(b, 'fog')].map((k) => S.board(k, id)));
    assert.deepEqual([all_.rows.map((r) => r.w), wet.rows.map((r) => r.w), sun.of, fog.of, wet.me], [['clear'], ['rain'], 1, 0, 1]);
    assert.equal((await S.sent(b, { ...A, ...rain.x })).body.s, 'own');
    // rain that says it's fog: another race, or no kind at all; and a board of a weather is never asked for by a run
    const lie = structuredClone(rain.x); lie.o.fc.type = 'fog';
    assert.equal((await S.sent(b, { key: KEYS[1], name: 'Ben', ...lie })).body.s, 'ok');
    assert.equal((await S.board(wxKey(b, 'fog'))).of, 0); assert.equal((await S.board(b)).rows.find((r) => r.n === 'Ben').w, undefined);
    assert.equal((await S.sent(wxKey(b, 'rain'), { key: KEYS[1], name: 'Ben', ...rain.x })).status, 400);
    await S.call('POST', 'marks/clear', { key: KEYS[0] }); assert.equal((await S.board(wxKey(b, 'rain'))).of, 0);
  } finally { await S.R.close(); fs.rmSync(dir, { recursive: true }); }
});
test('Same runner: the board makes the race, whoever runs it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-same-')), S = await server(dir);
  try {
    const b = sameKey(trackKey(false, 'hsB', 800)), race = sameRunnerRace(b, 'Tess Q'), { l } = run(race);
    assert.equal(race.player.ath.last, 'Q');
    const x = await S.sent(b, { key: KEYS[0], name: 'Tess Q', same: b, l });
    assert.equal(x.body.s, 'ok');
    const B = await S.board(b, x.body.id); assert.equal(B.me, 1); assert.equal(B.rows[0].rn, '');
    // not a run of another race, nor one for a board there's no race for
    const other = sameKey(trackKey(false, 'hsG', 800));
    assert.equal((await S.sent(other, { key: KEYS[1], name: 'Ben', same: other, l })).body.s, 'no');
    for (const k of [sameKey(trackKey(false, 'hsB', 801)), 's|d|20813', `s|${b}`, 's|x|vcp|old|hsB|4023']) assert.equal((await S.sent(k, { key: KEYS[1], name: 'Ben', same: k, l })).status, 400, k);
    for (const k of [boardKey('vcp', 'hsG', 4023), trackKey(true, 'proM', 1500)]) { assert.ok(okSame(sameKey(k)), k); assert.ok(sameRunnerRace(sameKey(k)).player); }
    assert.equal(anyRoute(sameKey('x|vcp|old|hsB|4023')), 's|x|vcp|hsB|4023');
  } finally { await S.R.close(); fs.rmSync(dir, { recursive: true }); }
});
test('who is who in an online lobby: only you can sit in your seat, with your own number', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-here-')), S = await server(dir);
  try {
    const [a, b] = await Promise.all(['ana', 'ben'].map((user) => S.call('POST', 'signup', { user, pass: 'longenough' })));
    const sit = async (x, token, room = 'ABCD') => (await S.call('POST', 'here', x === 'none' ? { room, pid: 'p9' } : { room, pid: x }, token)).body.no;
    const who = async (room = 'ABCD') => (await S.call('GET', `here?room=${room}&pids=p1,p2,p9`)).body.nos;
    assert.deepEqual(await who(), {});
    assert.equal(await sit('p1', a.body.token), a.body.no); assert.equal(await sit('p2', b.body.token), b.body.no);
    assert.equal(await sit('p1', b.body.token), 0); assert.equal(await sit('none'), 0); // (taken; and somebody without a number)
    assert.deepEqual(await who(), { p1: a.body.no, p2: b.body.no }); assert.deepEqual(await who('WXYZ'), {}); // (another room says nothing)
  } finally { await S.R.close(); fs.rmSync(dir, { recursive: true }); }
});
test('a route measured again starts a board of its own: the times of the old one stand apart', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-route-')), now = boardKey('zimmer', 'colM', 10000), was = now.replace(routeOf('zimmer', 10000), 'other1');
  assert.ok(now !== was && okKey(was) && routeOf('zimmer', 10000) !== routeOf('zimmer', 8000));
  fs.mkdirSync(path.join(dir, 'marks', 'boards'), { recursive: true });
  const row = (id, t) => ({ id, n: id, rn: 'A B', r: 900, t, d: '2026-12-20', e: 1 });
  for (const [f, key, rows] of [['a', was, [row('d0000000000000001', 1700)]], ['b', now, [row('d0000000000000002', 1750)]]]) fs.writeFileSync(path.join(dir, 'marks', 'boards', `${f}.json`), JSON.stringify({ key, rows }));
  const S = await server(dir);
  try {
    const body = await S.board(now);
    assert.deepEqual([body.rows.map((r) => r.t), body.of, body.old.map((l) => l.map((r) => r.t))], [[1750], 1, [[1700]]]);
  } finally { await S.R.close(); fs.rmSync(dir, { recursive: true }); }
});
test('boards and names', () => {
  const k = boardKey('vcp', 'hsB', 5000);
  assert.ok(okKey(k)); assert.ok(okKey('t|i|colW|1609')); assert.ok(okKey('d|20813'));
  assert.equal(anyRoute(k), 'x|vcp|hsB|5000'); assert.notEqual(routeOf('vcp', 5000), routeOf('mtsac', 5000));
  assert.notEqual(routeOf('spa', 5000), routeOf('spa', 9999), 'a distance with its own way over the ground has its own board');
  assert.ok(okKey(wxKey(k, 'rain'))); assert.equal(anyRoute(wxKey(k, 'rain')), 'w|rain|x|vcp|hsB|5000');
  for (const bad of [wxKey(k, 'hail'), wxKey('t|o|hsB|800', 'rain'), wxKey(wxKey(k, 'rain'), 'rain'), wxKey('d|20813', 'rain'), '', 'x', 'd|1', 'x|nowhere|a|hsB|5000', 'x|vcp|../|hsB|5000', 't|q|hsB|800', '__proto__', 5]) assert.ok(!okKey(bad), String(bad));
  for (const n of ['Jordan Reyes', 'Dick Van Dyke', 'Nazir', 'Pornchai', 'Harshit', 'Nigeria', 'Cassandra', 'Therapist', 'Kikelomo', 'Dickinson', 'José', '李雷', 'Hancock', 'A J']) assert.ok(okName(n), n);
  for (const n of ['fuckyou', 'F.U.C.K', 'n1gger', 'niggggger', 'xXfaggotXx', 'a nazi', 'b1tch', 'c u n t']) assert.ok(!okName(n), n);
  assert.equal(shownName(' <i>Ana</i>\u202e  "x" '), 'iAnai x');
});

test('player numbers: in the order they signed up, never twice, and there after a restart', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-numbers-'));
  try {
    const old = [{ uid: 'ulate', created: 20 }, { uid: 'uearly', created: 10 }];
    let N = playerNumbers(dir, old);
    assert.equal(N.of(accountId('uearly')), 1000); assert.equal(N.of(accountId('ulate')), 1001);
    const d = deviceId(KEYS[0]); assert.equal(N.give(d), 1002); assert.equal(N.give(d), 1002);
    N.move(d, accountId('unew')); assert.equal(N.of(accountId('unew')), 1002); assert.equal(N.of(d), 0);
    N.move(d, accountId('ulate')); assert.equal(N.of(accountId('ulate')), 1001);
    N = playerNumbers(dir, old);
    assert.equal(N.of(accountId('unew')), 1002); assert.equal(N.give(d), 1003);
    fs.writeFileSync(path.join(dir, 'numbers.json'), '{');
    assert.throws(() => playerNumbers(dir, old)); // (rather that than numbers given twice)
  } finally { fs.rmSync(dir, { recursive: true }); }
});
