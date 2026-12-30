// A player's own courses: whatever is drawn or sent comes out as a course that can be raced or as plain words on why not, the race on it goes
// to the end, its land and water are where they were put, a code holds all of it and nothing bad gets in by one, and it stays out of the game's own lists.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
const STORE = /** @type {any} */ ({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); }, key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } });
globalThis.localStorage ??= STORE;
/** this file's own store for one test, whatever another file run with it has set (sim.test.js) @param {any} t */
const ownStore = (t) => { const was = globalThis.localStorage; globalThis.localStorage = STORE; mem.clear(); t.after(() => { globalThis.localStorage = was; }); };

const O = await import('../js/game/ownCourse.js');
const { canRace, madeLong, troubles } = await import('../js/game/ownCheck.js');
const { READY, makeOne } = await import('../js/game/ownMake.js');
const { LONGEST, decodeCourse, encodeCourse } = await import('../js/game/ownCode.js');
const S = await import('../js/game/ownStore.js');
const { ownBest, ownTimes } = await import('../js/game/ownTimes.js');
const { LOOKS, SEASONS, climateOf } = await import('../js/game/ownLooks.js');
const { landOf } = await import('../js/render/ownLand.js');
const { COURSES, courseById, raceDistance, timesId } = await import('../js/data/courses.js');
const { CLIMATE_AT } = await import('../js/data/climate.js');
const { regionOf } = await import('../js/data/regions.js');
const { Race } = await import('../js/sim/race.js');
const { makeField } = await import('../js/game/fields.js');
const { recordRace, venueList } = await import('../js/game/records.js');
const { noteRace, okRace } = await import('../js/game/runLog.js');
const { foldsOf } = await import('../js/ui/courseFold.js');
const { findCourses } = await import('../js/ui/courseFind.js');
const { toShare } = await import('../js/ui/share.js');
const { gameChecks } = await import('../js/net/checks.js');
const { RNG } = await import('../js/util.js');

const ring = (n, r, cx = 800, cy = 800, sq = 1) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return [cx + Math.cos(t) * r * sq, cy + (Math.sin(t) * r) / sq, 0, 1]; });
const make = (o) => O.cleanDoc({ name: 'Test', loop: true, seed: 4, roll: 1, ...o });
const kinds = (d) => troubles(d).map((t) => t.k);
/** @type {Record<string, any>} the awkward ones */
const DOCS = {
  tiny: make({ pts: ring(6, 46), laps: 4, roll: 0, season: 'winter' }),
  hairpins: make({ pts: [[300, 300], [900, 300], [960, 340], [900, 380], [340, 390], [300, 430], [340, 470], [900, 480], [950, 540], [900, 600], [300, 600], [220, 450]].map((p, i) => [...p, i % 6, i % 3]), laps: 2, ponds: [[600, 680, 40, 2, 0]] }),
  hill: make({ pts: ring(8, 520, 800, 800, 1.1), roll: 2, look: 'rockies', hills: [[800, 250, 450, 99], [300, 1000, 300, -50]], woods: Array.from({ length: 60 }, (_, i) => [250 + (i % 10) * 120, 300 + Math.floor(i / 10) * 180, 50]) }),
  tenK: madeLong(make({ pts: ring(9, 300, 700, 800, 1.3), laps: 5, look: 'desert', season: 'spring', blds: [[1200, 1000, 0, 10]] }), 10000),
  eight: make({ pts: Array.from({ length: 12 }, (_, i) => { const t = ((i + 0.5) / 12) * Math.PI * 2; return [800 + Math.sin(t) * 420, 800 + Math.sin(2 * t) * 240, 0, 1]; }), laps: 3 }),
  point: make({ loop: false, pts: [[100, 100], [700, 200], [1300, 180], [1450, 700], [900, 900], [300, 1300]].map((p) => [...p, 0, 1]) }),
};
const raceOn = (course, seed = 5, me = false) => {
  const f = makeField(new RNG(2), { divKey: 'hsB', nTeams: 4 }), r = new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams, seed, playerIds: me ? [f.entrants[0].ath.id] : [], raceDay: true, meetName: course.name });
  for (let n = 0; !r.done && n < 60000; n++) r.step(0.1);
  return r;
};

test('awkward courses can be raced to the end, at the length they say', () => {
  for (const [k, d] of Object.entries(DOCS)) {
    assert.deepEqual(troubles(d).filter((t) => t.stop), [], k);
    const c = O.courseOf(d), D = O.raceOf(d)?.D;
    assert.equal(raceDistance(c, 'proM'), D, k);
    assert.equal(c.s[0][0], 0); assert.equal(c.s.at(-1)[1], c.lap);
    for (let i = 1; i < c.s.length; i++) assert.equal(c.s[i][0], c.s[i - 1][1], k);
    const r = raceOn(c);
    assert.ok(r.done && r.runners.every((x) => x.time > D / 7.2 && x.time < D / 2), `${k}: ${r.order[0].time}`);
  }
  assert.equal(O.raceOf(DOCS.tenK)?.D, 10000);
});

test('the land is where it was drawn: heights along the line, water, woods clear of water and houses', () => {
  const c = O.courseOf(DOCS.hill), { L, D, T } = landOf(c);
  assert.equal(D.length, L.nx * L.ny); assert.ok(L.nt > 1500 && L.nt < 20000, `${L.nt} trees`);
  const zs = c.elev.map((e) => e[1]), lo = L.z0 + D.reduce((a, b) => Math.min(a, b)) / 20, hi = L.z0 + D.reduce((a, b) => Math.max(a, b)) / 20;
  assert.ok(lo <= Math.min(...zs) + 0.5 && hi >= Math.max(...zs) - 0.5);
  assert.ok(T.every((v) => Number.isFinite(v)));
  const p = O.courseOf(DOCS.hairpins), O2 = landOf(p).O;
  assert.equal(O2.water.length, 1); assert.equal(O2.water[0].length, 2 + 2 * O2.water[0][1]);
  const z = O.heightOf(DOCS.hairpins); assert.ok(Math.abs(z(600, 680) - z(620, 685)) < 0.01, 'water lies level');
});

test('what is wrong is said, and a press puts it right', () => {
  assert.deepEqual(kinds(O.blankDoc()), ['few']);
  assert.ok(kinds(make({ pts: ring(6, 80) })).includes('short'));
  const wet = make({ pts: ring(8, 300), ponds: [[1100, 800, 50, 1, 0]], blds: [[500, 800, 0, 0]] });
  assert.ok(kinds(wet).includes('pond') && kinds(wet).includes('bld'));
  let d = wet; for (let i = 0; i < 6; i++) { const f = troubles(d).find((t) => t.fix); if (!f?.fix) break; d = f.fix.to(d); }
  assert.ok(canRace(d));
  assert.ok(kinds(make({ loop: false, pts: [[200, 200], [900, 200], [905, 202], [200, 204]].map((p) => [...p, 0, 1]) })).some((k) => k === 'sharp' || k === 'near'));
  for (const t of Object.values({ ...DOCS, wet }).flatMap(troubles)) assert.ok(/[.]$/.test(t.t) && !/[!—]/.test(t.t));
});

test('snapping to a distance gives that distance', () => {
  for (const D of [3000, 5000, 8000, 10000]) for (const d of [DOCS.eight, DOCS.tiny, DOCS.hairpins, DOCS.point]) { const m = madeLong(d, D); if (m) assert.equal(O.raceOf(/** @type {any} */ (O.cleanDoc(m)))?.D, D); }
  assert.equal(O.raceOf(/** @type {any} */ (madeLong(DOCS.point, 3000)))?.D, 3000);
  assert.equal(madeLong(DOCS.point, 10000), null, 'there is no room for it');
});

test('made at random and ready-made: all can be raced, and the same number makes the same one', () => {
  for (let i = 0; i < 25; i++) { const d = makeOne(i * 77 + 1); assert.deepEqual(troubles(d), [], `${i}`); }
  assert.deepEqual(makeOne(9), makeOne(9));
  for (const r of READY) { const d = makeOne(r.seed, r.wish); assert.ok(canRace(d)); assert.equal(d.name, r.wish.name); assert.equal(O.raceOf(d)?.D, r.wish.D); }
});

test('a code holds the whole course, and is short', () => {
  for (const d of [...Object.values(DOCS), ...Array.from({ length: 10 }, (_, i) => makeOne(i + 500))]) {
    const code = encodeCourse(d), r = decodeCourse(`https://harrierxc.com/#own=${code}`);
    assert.ok('doc' in r, JSON.stringify(r)); assert.deepEqual(r.doc, d); assert.ok(code.length < 900 && /^[\w-]+$/.test(code));
  }
  const most = make({ pts: ring(90, 600), woods: Array.from({ length: 160 }, (_, i) => [i * 9, i * 9, 60]), trees: Array.from({ length: 200 }, (_, i) => [i * 7, 40]), hills: Array.from({ length: 40 }, (_, i) => [i * 30, 90, 200, 20]) });
  assert.ok(encodeCourse(most).length < LONGEST);
});

test('a code from anybody: cut, changed, too long or full of junk is turned away or cleaned', () => {
  const code = encodeCourse(DOCS.eight), rng = new RNG(3), ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  for (const bad of ['', null, 7, {}, 'hello', code.slice(0, -9), `${code.slice(0, 30)}A${code.slice(31)}x`, '<script>alert(1)</script>', 'A'.repeat(50000), `B${'A'.repeat(3000)}`]) assert.ok('bad' in decodeCourse(bad));
  for (let i = 0; i < 300; i++) { // (with its sum made right, so that it is read)
    const v = Array.from({ length: rng.int(20, 400) }, (_, k) => (k ? rng.int(0, 63) : 1)); let h = 0x811c; for (const x of v) h = Math.imul(h ^ x, 0x0193) & 0xffff;
    const r = decodeCourse([...v, h >> 12, (h >> 6) & 63, h & 63].map((x) => ABC[x]).join(''));
    if ('doc' in r) { assert.deepEqual(O.cleanDoc(r.doc), r.doc); troubles(r.doc); }
  }
  const evil = O.cleanDoc({ name: '<img src=x onerror=alert(1)>', look: '__proto__', season: 'constructor', laps: 1e9, dist: Infinity, fin: NaN, pts: [[NaN, 1e99], ['a', {}], ...ring(400, 300), null, 7], hills: [[1, 2, 1e9, 1e9]], woods: 'no', trees: Array(5000).fill([1, 1]) });
  assert.ok(evil && !/[<>=()]/.test(evil.name) && evil.look === 'midwest' && evil.season === 'fall' && evil.laps === 20 && evil.pts.length <= O.LIMITS.pts && evil.trees.length <= O.LIMITS.trees && evil.hills[0][3] <= 450 * O.HIGH + 0.5);
  assert.equal(O.cleanDoc(null), null); assert.equal(O.cleanDoc({ pts: 'x' }), null);
});

test('kept, renamed, copied and deleted; its times stay when only its looks change', (t) => {
  ownStore(t);
  const key = S.saveOwn(DOCS.eight), id = S.ownCourses()[0].id;
  assert.ok(key && courseById(id)?.own);
  S.renameOwn(String(key), 'Mill Bend'); assert.equal(S.ownList()[0].doc.name, 'Mill Bend');
  const c = S.ownCourses()[0]; assert.notEqual(c.id, id); assert.equal(timesId(c.id), timesId(id)); assert.equal(courseById(timesId(id))?.name, 'Mill Bend');
  S.saveOwn({ ...S.ownList()[0].doc, laps: 2 }, key); assert.notEqual(timesId(S.ownCourses()[0].id), timesId(id));
  S.copyOwn(String(key)); assert.deepEqual(S.ownList().map((k) => k.doc.name).sort(), ['Mill Bend', 'Mill Bend 2']);
  S.deleteOwn(String(key)); assert.equal(S.ownList().length, 1);
  mem.set('harrier.ownCourses', '[{"key":"<b>","doc":{"pts":[]}},7,null,{"key":"ok","doc":{"name":"A","pts":[[1,1]]}}]'); assert.equal(S.ownList().length, 1); assert.equal(S.ownCourses().length, 0);
  mem.set('harrier.ownCourses', '{broken'); assert.equal(S.ownList().length, 0);
  for (let i = 0; i < S.MOST + 3; i++) S.saveOwn(DOCS.tiny); assert.equal(S.ownList().length, S.MOST);
});

test('it is in none of the game\'s own lists, its times are in its own', (t) => {
  ownStore(t);
  const n = COURSES.length; S.saveOwn({ ...DOCS.eight, name: 'Zebra Loop' });
  const c = S.ownCourses()[0];
  assert.equal(COURSES.length, n); assert.ok(!COURSES.some((x) => x.own)); assert.ok(!venueList().xc.some((v) => v.id.startsWith('own_')));
  assert.ok(!foldsOf(false).some((f) => f.k === 'own')); assert.equal(foldsOf(false, [c])[0].k, 'own');
  assert.equal(findCourses('zebra loop')?.size, 0); assert.ok(findCourses('zebra loop', true)?.has(c.id));
  assert.equal(gameChecks(/** @type {any} */ ({ courseById, DIVISIONS: {}, eventsFor: () => [] })).course(c.id), false);
  const r = raceOn(c, 5, true), rec = recordRace(r);
  assert.ok(rec.lines.some((x) => x.t.startsWith('PR.'))); assert.equal(mem.get('harrier.records'), undefined);
  assert.equal(ownTimes(c.id, 'hsB', r.D)[0].t, Math.round((r.results()[0].r.time ?? 0) * 100) / 100); assert.equal(ownBest(c.id)?.t, Math.round(r.player.time * 100) / 100);
  const note = JSON.parse(JSON.stringify(noteRace(r))); assert.equal(note.c, c.id); assert.equal(okRace(note), false); assert.ok(okRace(note, (id) => id === c.id)); // (only where the course is known to be up)
  assert.equal(toShare(r, { title: 'x' }), null);
});

test('every look in every season has its own weather and trees', () => {
  for (const look of Object.keys(LOOKS)) for (const season of Object.keys(SEASONS)) {
    const k = climateOf({ look, season }), d = make({ pts: ring(8, 300), look, season }), c = O.courseOf(d);
    assert.ok(k.temp > -15 && k.temp < 38, `${look} ${season} ${k.temp}`); assert.ok(CLIMATE_AT[c.id]); assert.ok(regionOf(c));
  }
  assert.ok(climateOf({ look: 'midwest', season: 'winter' }).temp < climateOf({ look: 'midwest', season: 'summer' }).temp - 12);
});
