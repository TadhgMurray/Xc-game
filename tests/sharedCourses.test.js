// Everyone's courses on the server (server/courses.mjs): one goes up only with a real run on it, its times are checked, and it can be liked, reported, hidden and taken down.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import './raceKinds.mjs'; // (a store, for what keeps things)
const { makeOne } = await import('../js/game/ownMake.js');
const { encodeCourse, decodeCourse } = await import('../js/game/ownCode.js');
const { lend } = await import('../js/game/ownStore.js');
const { canRace } = await import('../js/game/ownCheck.js');
const { cleanDoc, courseOf, lineOf, placeAt } = await import('../js/game/ownCourse.js');
const { LENGTHS, SORTS, factsOf, ofLength } = await import('../js/game/ownFacts.js');
const { RunRecorder, whole, stepsIn, TICK } = await import('../js/game/runLog.js');
const { keyOfRace, okKey } = await import('../js/game/boards.js');
const { makeField, BASE_LEVEL } = await import('../js/game/fields.js');
const { Race } = await import('../js/sim/race.js');
const { RNG } = await import('../js/util.js');
const { STARTERS } = await import('../js/data/starterCourses.js');
const { coursesApi, weekOf } = await import('../server/courses.mjs');
const { startRelay } = await import('../server/relay.mjs');

const KEYS = 'abcdef'.split('').map((x) => x.repeat(32)), PASS = 'the-stats-password';
process.env.STATS_PASSWORD = PASS;
const wish = { name: 'Fox Hollow', lap: 1000, D: 1000, wild: 1, look: 'midwest', season: 'fall', ponds: 0, wood: 1 };
/** a course with a log and a creek across it, to be jumped */
const made = (/** @type {number} */ seed, name = 'Fox Hollow') => {
  const d = makeOne(seed, { ...wish, name }), l = lineOf(d);
  assert.ok(l && canRace(d));
  return /** @type {any} */ (cleanDoc({ ...d, jumps: [[0.4, 1], [0.7, 3]].map(([p, k]) => [...placeAt(l, l.len * p).slice(0, 2).map(Math.round), k]) }));
};
const raceOn = (/** @type {any} */ doc, seed = 3, div = 'hsB') => {
  const course = lend(doc), D = factsOf(doc).D, f = makeField(new RNG(seed), { divKey: div, nTeams: 2, level: BASE_LEVEL.hs });
  return new Race({ course, divKey: div, distance: D, entrants: f.entrants, teams: f.teams, seed, playerIds: [f.entrants[0].ath.id] });
};
/** a run as the game sends it, jumping now and then */
function run(race, push = 1) {
  const rec = new RunRecorder(race), c = race.player.ctrl, k = { over: 0 };
  Object.assign(c, { auto: false, touched: true, dialSet: true, effort: push });
  for (let i = 0; !race.player.done; i++) { if (i % 40 === 9) c.jump = true; const n = whole(0.09, k), m = stepsIn(n); rec.before(n); for (let j = 0; j < m; j++) race.step(n / TICK / m); rec.after(); }
  return JSON.parse(JSON.stringify({ o: rec.note, l: rec.log }));
}

async function server(dir) {
  const R = await startRelay({ port: 0, host: '127.0.0.1', data: dir });
  const call = async (method, p, body, headers = {}) => {
    const r = await fetch(`http://127.0.0.1:${R.port}/api/${p}`, { method, headers: { 'content-type': 'application/json', ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: r.status, body: await r.json() };
  };
  const wait = async (r, b) => { for (const t0 = performance.now(); r.body.s === 'wait' && performance.now() - t0 < 200e3;) { r.body.s = (await call('GET', `marks/run?me=${r.body.id}&b=${encodeURIComponent(b)}`)).body.s; await new Promise((f) => setTimeout(f, 50)); } return r; };
  return { R, call, wait, close: () => R.close() };
}

test('a course goes up with a real run on it, is raced, liked, reported, hidden, put back and taken down', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-courses-')), S = await server(dir), O = { 'x-stats-key': PASS };
  try {
    const doc = made(4), code = encodeCourse(doc), race = raceOn(doc), b = keyOfRace(race), good = run(race), F = factsOf(doc);
    assert.equal(courseOf(doc)?.features?.length, 2);
    assert.ok(okKey(b) && b === `o|${F.race}|hsB|${F.D}`);
    const ask = { key: KEYS[0], name: 'Ana', by: 'Ana', code, copy: false, agree: true, list: true, ...good };
    // junk, no consent, a name that can't be used, no run, a run on another course
    const other = run(raceOn(made(9, 'Elsewhere')));
    for (const bad of [{ agree: false }, { by: '' }, { by: 'h1tler' }, { code: 'junk' }, { code: 'x'.repeat(20000) }, { code: null }, { l: null }, { o: null }, { key: 'x' }, other]) assert.equal((await S.call('POST', 'courses', { ...ask, ...bad })).status, 400, JSON.stringify(Object.keys(bad)));
    // a time that isn't the run's: it doesn't go up
    const lie = structuredClone(good); lie.l.t -= 5;
    assert.equal((await S.wait(await S.call('POST', 'courses', { ...ask, ...lie }), b)).body.s, 'no');
    assert.equal((await S.call('GET', 'courses?sort=new')).body.of, STARTERS.length);
    // no times on a course that isn't up
    assert.equal((await S.call('POST', 'marks', { b, key: KEYS[1], name: 'Ben', ...good })).status, 400);
    assert.equal((await S.call('GET', `marks?b=${encodeURIComponent(b)}`)).status, 400);
    const up = await S.call('POST', 'courses', ask), id = up.body.course;
    assert.equal(up.status, 202);
    assert.equal((await S.call('POST', 'courses', { ...ask, key: KEYS[1] })).status, 409, 'not twice');
    assert.equal((await S.wait(up, b)).body.s, 'ok');
    const L = (await S.call('GET', 'courses?sort=new&q=fox')).body;
    assert.deepEqual([L.of, L.rows[0].id, L.rows[0].by, L.rows[0].plays, L.rows[0].likes, L.rows[0].D, L.rows[0].copy], [1, id, 'Ana', 0, 0, F.D, false]);
    assert.ok(!/owner|reports|@|"key"/.test(JSON.stringify(L)) && !JSON.stringify(L).includes(up.body.id), 'nothing of who');
    assert.deepEqual(decodeCourse(L.rows[0].code), { doc: cleanDoc(doc) });
    // times: the maker's is there, a better one is checked, a forged one isn't taken
    const B = async (me = '') => (await S.call('GET', `marks?b=${encodeURIComponent(b)}&me=${me}`)).body;
    assert.equal((await B(up.body.id)).me, 1);
    const ben = run(raceOn(doc, 5)), forged = structuredClone(ben); forged.l.t -= 3;
    assert.equal((await S.wait(await S.call('POST', 'marks', { b, key: KEYS[1], name: 'Ben', ...forged }), b)).body.s, 'no');
    assert.equal((await S.wait(await S.call('POST', 'marks', { b, key: KEYS[1], name: 'Ben', ...ben }), b)).body.s, 'ok');
    assert.equal((await B()).of, 2);
    const see = async (k) => (await S.call('POST', 'courses/see', { key: KEYS[k], id }));
    const s0 = (await see(0)).body, s1 = (await see(1)).body;
    assert.equal(s0.mine, true); assert.equal(s1.mine, false); assert.ok(s1.best > 60);
    // likes: one a player, none of your own; a race counts once a minute
    for (let i = 0; i < 2; i++) assert.equal((await S.call('POST', 'courses/like', { key: KEYS[1], id, on: true })).body.likes, 1);
    assert.equal((await S.call('POST', 'courses/like', { key: KEYS[0], id, on: true })).status, 400);
    assert.equal((await S.call('POST', 'courses/like', { key: KEYS[1], id, on: false })).body.likes, 0);
    for (let i = 0; i < 3; i++) await S.call('POST', 'courses/play', { key: KEYS[1], id });
    assert.equal((await see(1)).body.plays, 1);
    // the owner's: behind the password
    assert.equal((await S.call('GET', 'courses/all')).status, 401); assert.equal((await S.call('POST', 'courses/mark', { id, act: 'remove' })).status, 401);
    const act = (a) => S.call('POST', 'courses/mark', { id, act: a }, O);
    assert.equal((await act('hide')).status, 200);
    assert.equal((await S.call('GET', 'courses?q=fox')).body.of, 0); assert.equal((await see(1)).status, 404); assert.equal((await see(0)).body.hidden, true);
    assert.equal((await act('back')).status, 200); assert.equal((await see(1)).status, 200);
    // taken down: only by its maker, and its times go with it
    assert.equal((await S.call('POST', 'courses/down', { key: KEYS[1], id })).status, 403);
    assert.equal((await S.call('POST', 'courses/mine', { key: KEYS[0] })).body.rows.length, 1);
    assert.equal((await S.call('POST', 'courses/down', { key: KEYS[0], id })).status, 200);
    assert.equal((await see(0)).status, 404); assert.equal((await S.call('GET', `marks?b=${encodeURIComponent(b)}`)).status, 400);
    assert.ok(!fs.existsSync(path.join(dir, 'courses', `${id}.json`)));
    // a starter keeps times too
    const st = STARTERS.map((s) => (s.code ? decodeCourse(s.code).doc : cleanDoc(s.doc))).sort((x, y) => factsOf(x).D - factsOf(y).D)[0], sr = raceOn(st), sb = keyOfRace(sr);
    assert.equal((await S.wait(await S.call('POST', 'marks', { b: sb, key: KEYS[1], name: 'Ben', ...run(sr) }), sb)).body.s, 'ok');
  } finally { await S.close(); }
});

/** the api by itself, its runs taken as they are */
function alone(o = {}) {
  const dir = o.dir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-courses-'));
  let t = Date.parse('2026-12-30T12:00:00Z');
  const api = coursesApi({ dir, now: () => t, limited: () => false, ...o }), drops = [];
  api.join(/** @type {any} */ ({ best: () => Infinity, drop: (r) => drops.push(r), queued: () => [202, {}] }));
  const post = (what, key, b, ip = '203.0.113.9') => api.route(`/api/courses${what}`, 'POST', new URL('http://x/'), { key, ...b }, ip, null);
  const list = (q = '') => api.route('/api/courses', 'GET', new URL(`http://x/?${q}`), {}, '', null)[1];
  /** one put up, as when its run has come out right */
  const put = (seed, owner, by = 'Ana') => { const doc = made(seed, `Course ${seed}`), id = `course${seed}`; api.landed({ id, code: encodeCourse(doc), by, copy: true, owner, race: factsOf(doc).race, list: false }, true); return id; };
  return { dir, api, post, list, put, drops, go: (d) => { t += d * 864e5; } };
}

test('three reports hide a course until the owner has looked, and it can\'t be put up afresh', () => {
  const A = alone(), id = A.put(4, 'someone');
  for (const k of [0, 0, 1]) A.post('/report', KEYS[k], { id, why: 0 });
  assert.equal(A.list('q=course').of, 1); assert.equal(A.api.open(), 1);
  A.post('/report', KEYS[2], { id, why: 99 });
  assert.equal(A.list('q=course').of, 0); assert.equal(A.post('/see', KEYS[3], { id })[0], 404);
  const again = alone({ dir: A.dir }); // (the server started again)
  assert.equal(again.list('q=course').of, 0); assert.equal(again.api.open(), 1);
  const file = path.join(A.dir, 'courses', `${id}.json`), r = JSON.parse(fs.readFileSync(file, 'utf8')); assert.equal(r.reports.length, 3);
});

test('no more than so many each, and so many in all', () => {
  const A = alone({ each: 1 }), good = run(raceOn(made(4, 'Course 4'))), ask = { by: 'Ana', name: 'Ana', agree: true, code: encodeCourse(made(4, 'Course 4')), ...good };
  const first = A.post('', KEYS[0], ask); assert.equal(first[0], 202);
  assert.equal(A.post('', KEYS[1], ask)[0], 409, 'it is being checked');
  const B = alone({ each: 0 }); assert.match(B.post('', KEYS[0], ask)[1].error, /the most there can be/);
  const C = alone({ most: STARTERS.length }); assert.equal(C.post('', KEYS[0], ask)[0], 503);
});

test('the course of the week stays all week, is one that is liked, and else is the game\'s own', () => {
  assert.equal(weekOf(Date.parse('2026-12-30')), '2026-W53'); assert.equal(weekOf(Date.parse('2027-01-03')), '2026-W53'); assert.equal(weekOf(Date.parse('2027-01-04')), '2027-W01');
  const A = alone(), w0 = A.list().week; assert.ok(w0.ours);
  const x = A.put(4, 'someone'), y = A.put(9, 'someone');
  A.post('/like', KEYS[0], { id: y, on: true });
  assert.equal(A.list().week.id, w0.id, 'not changed in the middle');
  A.go(7); assert.equal(A.list().week.id, y); assert.equal(A.list().week.id, y);
  A.go(7); assert.ok(A.list().week.ours, 'not the same again, and none that nobody has raced'); assert.notEqual(A.list().week.id, w0.id);
  A.post('/play', KEYS[0], { id: x }); A.go(7); assert.equal(A.list().week.id, x);
});

test('the lists: by length, by what is liked, a page at a time', () => {
  const A = alone(), y = A.put(9, 'someone'); A.put(4, 'someone');
  A.post('/like', KEYS[0], { id: y, on: true });
  assert.equal(A.list('sort=liked').rows[0].id, y);
  assert.ok(A.list('len=8').rows.every((r) => r.D >= 6500 && r.D < 9000));
  for (const D of [1000, 3999, 4000, 6500, 9000, 16000]) assert.equal(LENGTHS.filter((l) => ofLength(D, l.k)).length, 1);
  assert.equal(A.list('page=99').rows.length, 0); assert.equal(A.list('sort=constructor').rows.length, A.list().rows.length);
  assert.ok(Object.keys(SORTS).length === 3);
});

test('the game\'s own courses can all be raced, and no two are the same', () => {
  const ids = new Set(), races = new Set();
  for (const s of STARTERS) {
    const doc = s.code ? decodeCourse(s.code).doc : cleanDoc(s.doc);
    assert.ok(doc && canRace(doc), s.id); assert.match(s.id, /^[a-z0-9-]{3,24}$/); assert.equal(s.maker, 'Harrier');
    ids.add(s.id); races.add(factsOf(doc).race);
  }
  assert.equal(ids.size, STARTERS.length); assert.equal(races.size, STARTERS.length);
});

test('a room on a made course: everyone builds the same one from its code, and the open list doesn\'t say its name', async () => {
  const [P, { cleanListing }, { CHECKS, buildMpRace, raceCheck }] = await Promise.all([import('../js/net/protocol.js'), import('../js/net/directory.js'), import('../js/ui/quickMulti.js')]);
  const doc = made(4), own = encodeCourse(doc), setup = P.cleanSetup({ kind: 'xc', place: 'vcp', own, div: 'hsB', ev: 0, field: 'dual', seed: 5 }, CHECKS), id = lend(doc).id;
  assert.equal(setup?.place, id); assert.equal(setup?.own, own); assert.deepEqual(P.cleanSetup(setup, CHECKS), setup);
  assert.equal(P.cleanSetup({ ...setup, own: 'junk', place: 'nowhere' }, CHECKS), null); assert.equal(P.cleanSetup({ ...setup, own: undefined }, CHECKS), null, 'its id alone is not enough');
  const pl = ['a', 'b'].map((x) => ({ pid: `p${x}`, name: x, kit: 'red', level: 'star', str: 'allround', ready: true, host: x === 'a' }));
  const [r1, r2] = [0, 1].map((i) => buildMpRace(setup, pl, pl[i].pid));
  assert.equal(raceCheck(r1), raceCheck(r2)); assert.equal(r1.course.id, id); assert.equal(r1.D, factsOf(doc).D);
  const x = { v: P.PROTO, pid: 'pa', code: 'ABCD', nm: '', host: 'A', kind: 'xc', place: P.MADE, div: 'hsB', ev: 0, field: 'dual', n: 1, max: 9, ph: 'lobby', s: 1 };
  assert.equal(cleanListing(x, CHECKS)?.place, P.MADE); assert.equal(cleanListing({ ...x, place: id }, CHECKS), null);
});
