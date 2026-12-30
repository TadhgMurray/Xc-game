// The runner's log book: what's shown at the end of a season and of school is what the game has kept, and nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage ??= { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); }, key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } };

const K = await import('../js/game/career.js');
const H = await import('../js/game/howFar.js');
const W = await import('../js/game/won.js');
const TR = await import('../js/game/teamRanks.js');
const { RIVALRIES } = await import('../js/data/rivalries.js');
const { PROGRAMS, programById, aidOf, programsFor } = await import('../js/game/programs.js');
const { stop } = await import('../js/util.js');

const make = (o = {}) => K.newCareer({ sex: 'M', talent: 'prospect', archetype: 'balanced', first: 'A', last: 'B', region: 'Northeast', school: ['Testers', 'TST', '#123456', '#ffffff'], seed: 7, ...o });
const row = (s, meet, place, o = {}) => ({ s, year: s, tier: 'hs', week: 5, meet, key: 'invite', course: 'vancortlandt', dist: 5000, place, of: 100, time: 1000, teamPlace: 4, ...o });

test('a season keeps the ratings it began with, and the page says how far they came', () => {
  const c = make(), f0 = H.seasonFar(c);
  assert.ok(f0); assert.ok(Math.abs(f0.from - f0.to) < 1, 'nothing has moved yet');
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] += 4;
  const f = H.seasonFar(c);
  assert.ok(f.from > f.to + 5); assert.ok(Math.abs(f.to - K.flat5k(c.ath)) < 1e-9, 'the same 5K as everywhere else');
});

test('an old save without those ratings opens, and says nothing it doesn\'t know', () => {
  const c = make(), old = JSON.parse(JSON.stringify(c)); delete old.began;
  const x = K.migrateCareer(old);
  assert.equal(H.seasonFar(x), null);
  x.part = 'track'; assert.equal(H.startOf(x), null);
});

test('year by year: State, wins, races and the best flat 5K', () => {
  const c = make();
  c.history = [row(1, 'A', 9, { rating: { pts: 500, t5: 990 } }), row(1, 'State championship', 40, { key: 'state' }), row(2, 'A', 1, { rating: { pts: 600, t5: 950 } }), row(2, 'State championship', 3, { key: 'state' }), row(3, 'B', 1)];
  const y = H.yearsOf(c, 'hs');
  assert.deepEqual(y.map((x) => [x.big, x.wins, x.races, x.t5]), [[40, 0, 2, 990], [3, 1, 2, 950], [null, 1, 1, null]]);
  assert.equal(H.bestYear(y), y[1]);
  assert.deepEqual(H.yearsOf(c, 'college'), []);
});

test('what you\'ve won: repeats once with their years, the biggest first, JV and relays not among your own', () => {
  const c = make();
  c.history = [row(1, 'Van Cortlandt Invitational', 1), row(2, 'Van Cortlandt Invitational', 1), row(3, 'State championship', 1, { key: 'state', teamPlace: 1 }), row(2, 'Dual', 1, { key: 'dual', jv: true }), row(3, 'Penn Relays', 1, { key: 'trelays', track: true, event: '4x800', relay: true, teamPlace: undefined })];
  c.trophies = [];
  const w = W.wonAt(c, 'hs');
  assert.deepEqual(w.races.map((x) => [x.t, x.years]), [['State championship', [3]], ['Van Cortlandt Invitational', [1, 2]]]);
  assert.equal(w.team[0].t, 'State championship'); assert.equal(w.team.length, 2);
  const many = make(); many.trophies = []; many.history = Array.from({ length: 8 }, (_, i) => row(1, `Meet ${i}`, 1));
  assert.deepEqual(W.counts(W.wonAt(many, 'hs')), { all: 8, shown: W.MOST.races });
});

test('nothing won: the best finishes, best first', () => {
  const c = make(); c.trophies = [];
  c.history = [row(1, 'A', 60), row(2, 'A', 20), row(2, 'State championship', 20, { key: 'state' })];
  assert.equal(W.counts(W.wonAt(c, 'hs')).all, 0);
  assert.deepEqual(W.bestFinishes(c, 'hs').map((x) => [x.t, x.h.place]), [['State championship', 20], ['A', 20]]);
});

test('rivalries name real schools, once each, and go both ways', () => {
  const pairs = RIVALRIES.split(';').map((x) => x.split(' ')), seen = new Set();
  for (const [a, b] of pairs) {
    for (const s of [a, b]) assert.ok(programById(`c${s}`), `no school called ${s}`);
    const k = [a, b].sort().join(); assert.ok(!seen.has(k), `${k} twice`); seen.add(k);
  }
  const names = (id) => TR.rivalsOf(programById(id), 'M').map((p) => p.short);
  assert.deepEqual(names('cALA'), ['AUB', 'TENN']); assert.ok(names('cAUB').includes('ALA'));
  for (const p of PROGRAMS) assert.ok(TR.rivalsOf(p, 'F').length <= 2);
});

test('a team\'s rank with you on it is never worse', () => {
  const c = make(); for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 80;
  for (const p of programsFor('M').slice(0, 12)) { const a = TR.rankOf(c, p, 5), b = TR.rankWith(c, p, 5); assert.ok(b >= 1 && b <= a, `${p.name}: ${a} to ${b}`); }
});

test('a school with need-based aid only doesn\'t say it has athletic scholarships, and D.C. has two periods', () => {
  const t = aidOf(PROGRAMS.find((p) => p.name === 'Princeton'));
  assert.match(t, /^No athletic scholarships/); assert.match(t, /need/i);
  assert.equal(stop('Washington, D.C.'), 'Washington, D.C.');
});
