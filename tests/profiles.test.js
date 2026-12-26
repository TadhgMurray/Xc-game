// Profiles and their stats: backfill from old saves, counting each race once, merging copies.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const P = await import('../js/game/profiles.js');
const K = await import('../js/game/career.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const { buildMpRace } = await import('../js/ui/quickMulti.js');

let LS = globalThis.localStorage; // (looked up again by each test: in the whole suite another file may have put its own up since this one loaded)
const keep = {};
const stash = () => { LS = globalThis.localStorage; for (const k of ['harrier.profiles', 'harrier.career', 'harrier.records', 'harrier.coach', 'harrier.dynasty']) { keep[k] = LS.getItem(k); LS.removeItem(k); } };
const unstash = () => { for (const [k, v] of Object.entries(keep)) v == null ? LS.removeItem(k) : LS.setItem(k, v); };

test('the first profile is made from what is on the device, and old saves are backfilled once', () => {
  stash();
  try {
    LS.setItem('harrier.quick', JSON.stringify({ name: 'Old Quick' }));
    // an old career save with some races, from before profiles
    const c = K.newCareer({ first: 'Kim', last: 'Old', sex: 'F', region: 'Southwest', school: HS_TEAMS.Southwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 3 });
    c.history.push({ s: 1, tier: 'hs', key: 'm1', meet: 'Meet One', course: 'vcp', dist: 4000, place: 1, time: 900, of: 100 }, { s: 1, tier: 'hs', key: 'm2', meet: 'Meet Two', course: 'vcp', dist: 4000, place: 5, time: 880, of: 100 }, { s: 1, tier: 'hs', key: 'm3', meet: 'Meet Three', course: 'vcp', dist: 4000, place: null, why: 'injured' });
    c.prs['vcp:4000'] = { time: 880, s: 1, meet: 'Meet Two' };
    delete c.profile;
    LS.setItem('harrier.career', JSON.stringify(c));
    LS.setItem('harrier.records', JSON.stringify({ v: 1, rv: 1, marks: {}, meets: {}, venues: {}, rated: {}, pbs: { 'q:x:M': { name: 'Old Quick', kind: 'quick', rows: { 'lavern|hsB|5000': { t: 1001, venue: 'lavern', vn: 'LaVern Gibson', D: 5000 } } } } }));
    const st = P.loadProfiles();
    const p = P.activeProfile(st);
    assert.equal(st.list.length, 1);
    assert.equal(p.name, 'Old Quick');
    const T = P.totals(p.stats);
    assert.deepEqual(T, { races: 2, wins: 1, pods: 1 }, 'two races run, one win (an injured week is not a race)');
    assert.equal(p.stats.pb['x|vcp|4000'].t, 880);
    assert.equal(p.stats.pb['x|lavern|5000'].t, 1001, 'a quick-race PB from the records book');
    assert.equal(p.stats.best['x|vcp|4000'], 1);
    assert.equal(JSON.parse(LS.getItem('harrier.career')).profile, p.id, 'the old career now belongs to the first profile');
    assert.equal(JSON.parse(LS.getItem('harrier.career')).history.length, 3, 'and nothing else in it changed');
    // loading again does not count the old races again
    const again = P.activeProfile(P.loadProfiles());
    assert.deepEqual(P.totals(again.stats), T);
  } finally { unstash(); LS.removeItem('harrier.quick'); }
});

test('a race is counted once, for each person with a profile, with head-to-heads', () => {
  stash();
  try {
    const st = P.loadProfiles();
    const a = P.activeProfile(st), b = P.addProfile('Ben Two', 'blue');
    P.setActive(a.id);
    const race = buildMpRace({ kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'dual', weather: 'settled', seed: 11 }, [{ pid: 'l0', name: a.name, kit: 'red', level: 'star', str: 'allround', prof: a.id }, { pid: 'l1', name: 'Ben Two', kit: 'blue', level: 'star', str: 'allround', prof: b.id }, { pid: 'l2', name: 'Guest', kit: 'gold', level: 'star', str: 'allround' }]);
    race.simulateToEnd(0.5);
    const got = P.noteRace(race, { mode: 'player' });
    assert.deepEqual(got.sort(), [a.id, b.id].sort(), 'both profiles counted, the guest without one is not');
    assert.deepEqual(P.noteRace(race, { mode: 'player' }), [], 'showing the results again counts nothing');
    const A = P.profileById(a.id), B = P.profileById(b.id);
    assert.equal(P.totals(A.stats).races, 1);
    assert.equal(P.totals(B.stats).races, 1);
    const ha = P.h2hTotals(A.stats), hb = P.h2hTotals(B.stats);
    assert.equal(ha.length, 1, 'a head-to-head against the other profile only');
    assert.equal(ha[0].w + ha[0].l, 1);
    assert.equal(ha[0].w, hb[0].l);
    assert.equal(A.stats.recent[0].mode, 'quick');
    // a single-player race counts for the active profile
    const solo = buildMpRace({ kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'dual', weather: 'settled', seed: 12 }, [{ pid: 'l0', name: 'Solo', kit: 'red', level: 'star', str: 'allround' }]);
    solo.simulateToEnd(0.5);
    assert.deepEqual(P.noteRace(solo, { mode: 'player' }), [a.id]);
  } finally { unstash(); }
});

test('merging two copies of a profile never counts a race twice', () => {
  const p = P.newProfile('Ana', 'red', { id: 'pana', at: 1 });
  const res = (id, pl, t, d = 1) => ({ id, d, key: 'x|vcp|4000', what: 'M', where: 'VCP', t, pl, of: 50, mode: 'quick', vs: [{ id: 'pben', name: 'Ben', won: pl === 1 }] });
  // device A runs two races, syncs; device B pulls that copy, runs one more
  P.recordResult(p, res('r1', 1, 900), 'dA');
  P.recordResult(p, res('r2', 4, 890), 'dA');
  const onB = JSON.parse(JSON.stringify(p));
  P.recordResult(onB, res('r3', 2, 885, 3), 'dB');
  P.recordResult(p, res('r4', 1, 899, 4), 'dA'); // A carries on meanwhile
  const m1 = P.mergeStats(p.stats, onB.stats), m2 = P.mergeStats(onB.stats, p.stats);
  assert.deepEqual(P.totals(m1), { races: 4, wins: 2, pods: 3 });
  assert.deepEqual(P.totals(m1), P.totals(m2), 'either way around');
  // merging again (a second sync) changes nothing
  assert.deepEqual(P.totals(P.mergeStats(m1, m2)), P.totals(m1));
  assert.equal(m1.pb['x|vcp|4000'].t, 885);
  assert.equal(m1.best['x|vcp|4000'], 1);
  const h = P.h2hTotals(m1)[0];
  assert.deepEqual([h.w, h.l], [2, 2]);
  assert.deepEqual(m1.recent.map((r) => r.id), ['r4', 'r3', 'r2', 'r1']);
  // the same race recorded twice on one device is one race
  assert.equal(P.recordResult(p, res('r1', 1, 900), 'dA'), false);
  // names and kits: the newer one wins
  const q = P.mergeProfile({ ...p, name: 'Ana', nameAt: 5 }, { ...onB, name: 'Ana B', nameAt: 9, kit: 'gold', kitAt: 0 });
  assert.equal(q.name, 'Ana B'); assert.equal(q.kit, 'red');
});

test('profiles from the network are checked', () => {
  assert.equal(P.cleanProfile(null), null);
  assert.equal(P.cleanProfile({ id: '<script>' }), null);
  const p = P.cleanProfile({ id: 'pok', name: '<b>Hi</b>', kit: 'nope', stats: { c: { d1: { races: -5, wins: 'x', pods: 1e12 } }, pb: { 'x|vcp|4000': { t: 'fast' } }, h2h: { 'bad id!': {} }, recent: [{ id: 'r1', pl: 1, of: 2, t: 9 }, 'junk'] } });
  assert.equal(p.name, 'bHi/b', 'no markup in names');
  assert.equal(p.kit, 'red');
  assert.deepEqual(p.stats.c.d1, { races: 0, wins: 0, pods: 1e6 });
  assert.deepEqual(p.stats.pb, {});
  assert.deepEqual(p.stats.h2h, {});
  assert.equal(p.stats.recent.length, 1);
});

test('one who only watched an online race has run nothing: no PR and no race counted', async () => {
  const { recordRace, loadBook } = await import('../js/game/records.js'), { Race } = await import('../js/sim/race.js'), { courseById } = await import('../js/data/courses.js');
  const { makeField, scoringFor } = await import('../js/game/fields.js'), { RNG } = await import('../js/util.js');
  const run = () => {
    const f = makeField(new RNG(2), { divKey: 'hsB', nTeams: 2, level: 60 });
    const r = new Race({ course: courseById('vcp'), divKey: 'hsB', distance: 4000, entrants: f.entrants, teams: f.teams, scoring: scoringFor(2), playerIds: [f.entrants[0].ath.id], seed: 5, meetName: 'Test' });
    for (const x of r.humans) x.ctrl.auto = true;
    while (!r.done) r.step(0.5);
    r.online = true;
    return r;
  };
  const pbs = () => Object.keys(loadBook().pbs).length, had = pbs(), watched = run();
  assert.equal(watched.humans.length, 1);
  assert.ok(!recordRace(watched, { mode: 'quick', career: null }).lines.some((l) => /PR|Your/.test(l.t)));
  assert.deepEqual(P.noteRace(watched, { mode: 'quick' }), []);
  assert.equal(pbs(), had);
  const mine = run(); mine.localId = mine.humans[0].ath.id;
  assert.ok(recordRace(mine, { mode: 'quick', career: null }).lines.some((l) => /^PR/.test(l.t)));
  assert.equal(P.noteRace(mine, { mode: 'quick' }).length, 1);
});

test('a career PR is the best at any level: a pro\'s first 10,000 m isn\'t "your first" when they ran it in college', async () => {
  const { recordRace, loadBook } = await import('../js/game/records.js'), { Race } = await import('../js/sim/race.js'), { courseById } = await import('../js/data/courses.js');
  const { makeField, scoringFor } = await import('../js/game/fields.js'), { RNG } = await import('../js/util.js');
  const run = (/** @type {string} */ divKey) => {
    const f = makeField(new RNG(2), { divKey, nTeams: 2, level: 60 });
    const r = new Race({ course: courseById('vcp'), divKey, distance: 4000, entrants: f.entrants, teams: f.teams, scoring: scoringFor(2), playerIds: [f.entrants[0].ath.id], seed: 5, meetName: 'Test' });
    for (const x of r.humans) x.ctrl.auto = true;
    while (!r.done) r.step(0.5);
    return r;
  };
  const career = /** @type {any} */ ({ seed: 77, season: 1, tier: 'college', year: 4 });
  const pr = (/** @type {any} */ race) => recordRace(race, { mode: 'career', career }).lines.map((l) => l.t).find((t) => /^PR/.test(t)) ?? '';
  assert.match(pr(run('colM')), /your first\.$/);
  const mine = Object.values(loadBook().pbs['c:77'].rows)[0].t, next = run('proM'), t = /** @type {number} */ (next.humans[0].time);
  assert.match(pr(next), t < mine - 0.005 ? /, by [\d.]+ s\.$/ : /^PR still /);
  assert.equal(Object.keys(loadBook().pbs['c:77'].rows).length, 2, 'the book still keeps each level apart');
});

test('a new account names a player who never gave a name, and a new runner is offered it', () => {
  stash();
  try {
    const p = P.activeProfile(P.loadProfiles());
    assert.equal(p.name, 'Player 1');
    assert.deepEqual(P.runnerName(p), { first: 'Jordan', last: 'Reyes' });
    LS.setItem('harrier.mp', JSON.stringify({ name: 'Player 1', kit: 'blue' }));
    P.nameFromAccount(p.id, 'ana_runs');
    assert.equal(P.activeProfile().name, 'ana_runs');
    assert.deepEqual(JSON.parse(LS.getItem('harrier.mp')), { kit: 'blue' }, 'the lobby takes the new name too');
    assert.deepEqual(P.runnerName(), { first: 'Jordan', last: 'ana_runs' });
    P.nameFromAccount(p.id, 'other');
    assert.equal(P.activeProfile().name, 'ana_runs', 'a name once given stays');
    P.editProfile(p.id, { name: 'Kim Van Dyke' });
    assert.deepEqual(P.runnerName(), { first: 'Kim', last: 'Van Dyke' });
    // an account from before this, still Player 1
    assert.deepEqual(P.runnerName({ ...p, name: 'Player 1', account: { kind: 'relay', uid: 'u1', user: 'ben_runs' } }), { first: 'Jordan', last: 'ben_runs' });
  } finally { unstash(); LS.removeItem('harrier.mp'); }
});

test('a career PR is the best at any level: a pro\'s first 10,000 m isn\'t "your first" when they ran it in college', async () => {
  const { recordRace, loadBook } = await import('../js/game/records.js'), { Race } = await import('../js/sim/race.js'), { courseById } = await import('../js/data/courses.js');
  const { makeField, scoringFor } = await import('../js/game/fields.js'), { RNG } = await import('../js/util.js');
  const run = (/** @type {string} */ divKey) => {
    const f = makeField(new RNG(2), { divKey, nTeams: 2, level: 60 });
    const r = new Race({ course: courseById('vcp'), divKey, distance: 4000, entrants: f.entrants, teams: f.teams, scoring: scoringFor(2), playerIds: [f.entrants[0].ath.id], seed: 5, meetName: 'Test' });
    for (const x of r.humans) x.ctrl.auto = true;
    while (!r.done) r.step(0.5);
    return r;
  };
  const career = /** @type {any} */ ({ seed: 77, season: 1, tier: 'college', year: 4 });
  const pr = (/** @type {any} */ race) => recordRace(race, { mode: 'career', career }).lines.map((l) => l.t).find((t) => /^PR/.test(t)) ?? '';
  assert.match(pr(run('colM')), /your first\.$/);
  const mine = Object.values(loadBook().pbs['c:77'].rows)[0].t, next = run('proM'), t = /** @type {number} */ (next.humans[0].time);
  assert.match(pr(next), t < mine - 0.005 ? /, by [\d.]+ s\.$/ : /^PR still /);
  assert.equal(Object.keys(loadBook().pbs['c:77'].rows).length, 2, 'the book still keeps each level apart');
});
