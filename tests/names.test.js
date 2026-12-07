// Runner names: the pools, no repeats in a field, no famous runners, the same names from the
// same seed, and old saves keeping the names they have.
// Imported by sim.test.js (so `npm test` runs it); also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const P = await import('../js/data/namePools.js');
const N = await import('../js/sim/naming.js');
const { RNG } = await import('../js/util.js');
const { makeAthlete } = await import('../js/sim/athlete.js');
const { makeField } = await import('../js/game/fields.js');
const { PROGRAMS, programRoster } = await import('../js/game/programs.js');
const K = await import('../js/game/career.js');
const { HS_TEAMS, PRO_CLUBS, NATIONS } = await import('../js/data/names.js');

const full = (a) => `${a.first} ${a.last}`;
const dupes = (list) => list.length - new Set(list).size;
const allPools = () => {
  const out = { US_FIRST_M: P.US_FIRST_M, US_FIRST_F: P.US_FIRST_F, US_LAST: P.US_LAST, EURO_LAST: P.EURO_LAST, HISP_FIRST_M: P.HISP_FIRST_M, HISP_FIRST_F: P.HISP_FIRST_F, HISP_LAST: P.HISP_LAST, COACH_FIRST_M: P.COACH_FIRST_M, COACH_FIRST_F: P.COACH_FIRST_F };
  for (const [k, h] of Object.entries(P.US_HERITAGE)) { out[`us-${k} first M`] = h.m; out[`us-${k} first F`] = h.f; out[`us-${k} last`] = h.last; }
  for (const [k, n] of Object.entries(P.NATION_NAMES)) {
    out[k + ' first M'] = n.first.M; out[k + ' first F'] = n.first.F;
    if (Array.isArray(n.last)) out[k + ' last'] = n.last; else { out[k + ' last M'] = n.last.M; out[k + ' last F'] = n.last.F; }
  }
  return out;
};

test('names: big pools, no repeats inside a pool, no banned surnames, tidy entries', () => {
  assert.ok(P.US_FIRST_M.length >= 250 && P.US_FIRST_F.length >= 250, 'US given names');
  assert.ok(P.US_LAST.length + P.EURO_LAST.length >= 500, 'US surnames');
  assert.ok(P.HISP_LAST.length >= 120 && P.HISP_FIRST_M.length >= 80 && P.HISP_FIRST_F.length >= 80);
  for (const k of Object.keys(NATIONS)) if (k !== 'USA') assert.ok(P.NATION_NAMES[k], `${k} has its own names`);
  const banned = new Set(P.BANNED_LAST.map((s) => s.toLowerCase()));
  for (const [k, pool] of Object.entries(allPools())) {
    // heritage given names come on top of the US pool, so those lists can be short
    assert.ok(pool.length >= (/last/i.test(k) ? 20 : k.startsWith('us-') ? 10 : 20), `${k}: ${pool.length} names`);
    assert.equal(dupes(pool), 0, `${k} repeats: ${pool.filter((x, i) => pool.indexOf(x) !== i)}`);
    for (const s of pool) {
      assert.equal(s, s.trim(), `${k}: "${s}"`);
      assert.ok(s.length > 1 && !/[,`]/.test(s), `${k}: "${s}"`);
      if (/last/i.test(k)) assert.ok(!banned.has(s.toLowerCase()), `${k} has ${s}`);
    }
  }
  // every mix points at pools that exist
  for (const mix of [...Object.values(P.US_MIX), P.ABROAD_MIX]) for (const [, o] of mix) assert.ok(P.US_GROUPS[o] || P.NATION_NAMES[o], o);
});

test('names: one draw per part, the same name from the same seed', () => {
  for (const o of [{}, { nation: 'KEN', sex: 'F' }, { region: 'West', tier: 'college' }, { first: 'Pat' }, { last: 'Doe' }]) {
    const a = new RNG(77), b = new RNG(77);
    const x = N.pickName(a, o);
    const draws = (o.first ? 0 : 1) + (o.last ? 0 : 1);
    for (let i = 0; i < draws; i++) b.next();
    assert.equal(a.next(), b.next(), `draws for ${JSON.stringify(o)}`);
    assert.deepEqual(N.pickName(new RNG(77), o), x);
  }
  const f1 = makeField(new RNG(5), { divKey: 'hsG', nTeams: 10 }), f2 = makeField(new RNG(5), { divKey: 'hsG', nTeams: 10 });
  assert.deepEqual(f1.entrants.map((e) => full(e.ath)), f2.entrants.map((e) => full(e.ath)));
  assert.deepEqual(programRoster(42, PROGRAMS[0], 'M', 1).map(full), programRoster(42, PROGRAMS[0], 'M', 1).map(full));
});

test('names: a big field has no repeated names and next to no repeated surnames', () => {
  for (const [divKey, nTeams] of [['hsB', 48], ['hsG', 30], ['colM', 40], ['colW', 30]]) {
    const f = makeField(new RNG(nTeams * 7 + divKey.length), { divKey, nTeams });
    const aths = f.entrants.map((e) => e.ath);
    assert.ok(aths.length >= 200, `${divKey}: ${aths.length}`);
    assert.equal(dupes(aths.map(full)), 0, `${divKey}: no full name twice`);
    assert.ok(dupes(aths.map((a) => a.last)) <= aths.length * 0.02, `${divKey}: ${dupes(aths.map((a) => a.last))} repeated surnames`);
  }
  // the pros: national teams, each named from its country
  const pro = makeField(new RNG(9), { divKey: 'proM', nTeams: 14 });
  assert.equal(dupes(pro.entrants.map((e) => full(e.ath))), 0);
  for (const e of pro.entrants) {
    const n = P.NATION_NAMES[e.ath.nation];
    if (!n) continue;
    assert.ok(n.first.M.includes(e.ath.first), `${full(e.ath)} (${e.ath.nation})`);
  }
  // a field keeps clear of the runners put into it
  const me = makeAthlete(new RNG(1), { first: 'Dennis', last: 'Kiprop', sex: 'M' });
  for (let s = 0; s < 30; s++) {
    const f = makeField(new RNG(s), { divKey: 'proM', nTeams: 14, include: [{ team: { id: 'tX', name: 'X', short: 'X', colors: ['#000', '#fff'] }, athletes: [me] }] });
    assert.equal(f.entrants.filter((e) => full(e.ath) === 'Dennis Kiprop').length, 1);
  }
});

test('names: a NameBook steps past names in use, and no one is named after a famous runner', () => {
  const ken = P.NATION_NAMES.KEN.last.M;
  const book = new N.NameBook(ken.slice(1).map((last) => ({ first: 'X', last })));
  assert.equal(N.pickName(new RNG(3), { nation: 'KEN', book }).last, ken[0], 'the one surname left');
  assert.ok(book.lastCount(ken[0]) === 1);
  // with every surname taken, a full name still never repeats
  const n2 = N.pickName(new RNG(4), { nation: 'KEN', book });
  assert.ok(!new N.NameBook(ken.map((last) => ({ first: 'X', last }))).has(n2.first, n2.last));
  const rng = new RNG(2024);
  const mixes = [{}, { region: 'West' }, { region: 'Midwest' }, { region: 'South Central', tier: 'college' }, ...Object.keys(P.NATION_NAMES).map((nation) => ({ nation }))];
  let n = 0;
  for (let i = 0; i < 40000; i++) {
    const nm = N.pickName(rng, { ...mixes[i % mixes.length], sex: i % 2 ? 'F' : 'M' });
    assert.ok(!P.BLOCKED.has(`${nm.first} ${nm.last}`.toLowerCase()), `${nm.first} ${nm.last}`);
    assert.notEqual(nm.first, nm.last);
    n++;
  }
  assert.equal(n, 40000);
  for (const s of ['Eliud Kipchoge', 'Faith Kipyegon', 'Nico Young', 'Sarah Healy', 'Marta Pérez']) assert.ok(P.BLOCKED.has(s.toLowerCase()), s);
  // coaches: every programme has its own
  const coaches = PROGRAMS.map((p) => p.coach);
  assert.equal(dupes(coaches), 0);
  assert.equal(dupes(coaches.map((c) => c.split(' ').slice(1).join(' '))), 0, 'and its own surname');
});

test('names: more schools and clubs, each with its own code', () => {
  for (const [r, list] of Object.entries(HS_TEAMS)) assert.ok(list.length >= 20, r);
  const shorts = Object.values(HS_TEAMS).flat().map((t) => t[1]);
  assert.equal(dupes(shorts), 0);
  assert.equal(dupes(Object.values(HS_TEAMS).flat().map((t) => t[0])), 0);
  assert.ok(PRO_CLUBS.length >= 8);
  assert.equal(dupes(PRO_CLUBS.map((t) => t[1])), 0);
});

test('names: old saves keep their names', () => {
  const c = K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 31 });
  // names from the old pools, as an older save has them
  const old = [['Aiden', 'Abernathy'], ['Kofi', 'Okafor'], ['Wes', 'Zimmerman'], ['Luca', 'Rossi'], ['Yusuf', 'Okoro'], ['Hugo', 'Lindqvist'], ['Nico', 'Voss']];
  c.mates.forEach((m, i) => { [m.first, m.last] = old[i % old.length]; });
  c.rivals[0].ath.first = 'Gideon'; c.rivals[0].ath.last = 'Kipchumba';
  const before = { mates: c.mates.map(full), rivals: c.rivals.map((rv) => full(rv.ath)), me: full(c.ath) };
  const back = K.migrateCareer(JSON.parse(JSON.stringify(c)));
  assert.deepEqual({ mates: back.mates.map(full), rivals: back.rivals.map((rv) => full(rv.ath)), me: full(back.ath) }, before);
});
