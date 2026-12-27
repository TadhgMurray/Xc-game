// Runner names: the pools, no repeats in a field, the real runners in senior fields (and no
// invented runner with one of their names), the same names from the same seed, and old saves
// keeping the names they have, their college coaches' included.
// Imported by sim.test.js (so `npm test` runs it); also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const P = await import('../js/data/namePools.js');
const N = await import('../js/sim/naming.js');
const { RNG } = await import('../js/util.js');
const { makeAthlete } = await import('../js/sim/athlete.js');
const { makeField } = await import('../js/game/fields.js');
const { PROGRAMS, programRoster, programById, coachOf, isFirst } = await import('../js/game/programs.js');
const { STARS, STAR_KINDS } = await import('../js/data/stars.js');
const ST = await import('../js/sim/stars.js');
const K = await import('../js/game/career.js');
const { HS_TEAMS, COLLEGES, SMALL_COLLEGES, PRO_CLUBS, NATIONS } = await import('../js/data/names.js');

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

test('names: big pools, no repeats inside a pool, tidy entries', () => {
  assert.ok(P.US_FIRST_M.length >= 340 && P.US_FIRST_F.length >= 320, 'US given names');
  assert.ok(P.US_LAST.length + P.EURO_LAST.length >= 780, 'US surnames');
  assert.ok(P.HISP_LAST.length >= 200 && P.HISP_FIRST_M.length >= 100 && P.HISP_FIRST_F.length >= 100);
  for (const k of Object.keys(NATIONS)) if (k !== 'USA') assert.ok(P.NATION_NAMES[k], `${k} has its own names`);
  assert.ok(Object.keys(P.NATION_NAMES).length >= 60, 'countries');
  assert.ok(Object.keys(P.US_HERITAGE).length >= 11, 'US heritages');
  assert.ok(Object.values(allPools()).reduce((n, p) => n + p.length, 0) >= 10000, 'names in all');
  for (const [k, pool] of Object.entries(allPools())) {
    // heritage given names come on top of the US pool, so those lists can be short
    assert.ok(pool.length >= (/last/i.test(k) ? 20 : k.startsWith('us-') ? 10 : 20), `${k}: ${pool.length} names`);
    assert.equal(dupes(pool), 0, `${k} repeats: ${pool.filter((x, i) => pool.indexOf(x) !== i)}`);
    for (const s of pool) {
      assert.equal(s, s.trim(), `${k}: "${s}"`);
      assert.ok(s.length > 1 && !/[,`\n]/.test(s), `${k}: "${s}"`);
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
    if (!n || e.ath.star) continue;
    assert.ok(n.first.M.includes(e.ath.first), `${full(e.ath)} (${e.ath.nation})`);
  }
  // a field keeps clear of the runners put into it
  const me = makeAthlete(new RNG(1), { first: 'Dennis', last: 'Kiprop', sex: 'M' });
  for (let s = 0; s < 30; s++) {
    const f = makeField(new RNG(s), { divKey: 'proM', nTeams: 14, include: [{ team: { id: 'tX', name: 'X', short: 'X', colors: ['#000', '#fff'] }, athletes: [me] }] });
    assert.equal(f.entrants.filter((e) => full(e.ath) === 'Dennis Kiprop').length, 1);
  }
});

test('names: a NameBook steps past names in use, and no invented runner has a real runner\'s name', () => {
  const ken = P.NATION_NAMES.KEN.last.M;
  const book = new N.NameBook(ken.slice(1).map((last) => ({ first: 'X', last })));
  assert.equal(N.pickName(new RNG(3), { nation: 'KEN', book }).last, ken[0], 'the one surname left');
  assert.ok(book.lastCount(ken[0]) === 1);
  // with every surname taken, a full name still never repeats
  const n2 = N.pickName(new RNG(4), { nation: 'KEN', book });
  assert.ok(!new N.NameBook(ken.map((last) => ({ first: 'X', last }))).has(n2.first, n2.last));
  const real = new Set(STARS.map(([f, l]) => `${f} ${l}`.toLowerCase()));
  const rng = new RNG(2024);
  const mixes = [{}, { region: 'West' }, { region: 'Midwest' }, { region: 'South Central', tier: 'college' }, ...Object.keys(P.NATION_NAMES).map((nation) => ({ nation }))];
  let n = 0;
  for (let i = 0; i < 40000; i++) {
    const nm = N.pickName(rng, { ...mixes[i % mixes.length], sex: i % 2 ? 'F' : 'M' });
    assert.ok(!real.has(`${nm.first} ${nm.last}`.toLowerCase()), `${nm.first} ${nm.last}`);
    assert.notEqual(nm.first, nm.last);
    n++;
  }
  assert.equal(n, 40000);
  // a Kenyan woman called Beatrice, with every surname but Chebet taken, still isn't Beatrice Chebet
  const taken = P.NATION_NAMES.KEN.last.F.filter((l) => l !== 'Chebet').map((last) => ({ first: 'X', last }));
  for (let i = 0; i < 20; i++) assert.notEqual(full(N.pickName(new RNG(i), { nation: 'KEN', sex: 'F', book: new N.NameBook(taken), first: 'Beatrice' })), 'Beatrice Chebet');
  // coaches: every program has its own
  const coaches = PROGRAMS.filter((p) => isFirst(p.id)).map((p) => p.coach), every = PROGRAMS.map((p) => p.coach);
  assert.ok(dupes(every) <= every.length * 0.01, `${dupes(every)} coaches of ${every.length} share a name with another`);
  assert.equal(dupes(coaches), 0);
  assert.equal(dupes(coaches.map((c) => c.split(' ').slice(1).join(' '))), 0, 'and its own surname');
});

test('names: more schools and clubs, each with its own code', () => {
  for (const [r, list] of Object.entries(HS_TEAMS)) assert.ok(list.length >= 20, r);
  const shorts = Object.values(HS_TEAMS).flat().map((t) => t[1]);
  assert.equal(dupes(shorts), 0);
  assert.equal(dupes(Object.values(HS_TEAMS).flat().map((t) => t[0])), 0);
  assert.ok(PRO_CLUBS.length >= 8);
  const codes = PRO_CLUBS.map((t) => t[1]), colleges = [...COLLEGES, ...SMALL_COLLEGES].map((t) => t[1]);
  assert.equal(dupes([...codes, ...Object.keys(NATIONS), 'UNA']), 0);
  assert.deepEqual(codes.filter((k) => colleges.includes(k)), [], 'nor a college with a club\'s code');
  assert.equal(dupes(PRO_CLUBS.map((t) => t[0])), 0);
  assert.equal(dupes(PRO_CLUBS.map((t) => t[2] + t[3])), 0, 'no two in the same kit');
  for (const n of [1, 2, 3]) assert.ok(PRO_CLUBS.filter((t) => t[4] === n).length >= 5, `clubs of size ${n}`);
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

test('names: real runners race in senior fields, for their own team, in their own events', () => {
  // the list: men and women, from many countries, each a team the game has, at a senior level
  const ids = STARS.map(([f, l]) => ST.starId(f, l));
  assert.equal(dupes(ids), 0);
  assert.ok(STARS.filter((s) => s[3] === 'M').length >= 80 && STARS.filter((s) => s[3] === 'F').length >= 80, 'men and women');
  assert.ok(new Set(STARS.map((s) => s[2])).size >= 12, 'countries');
  assert.ok(STARS.some((s) => s[6]) && STARS.some((s) => !s[6]), 'past and present');
  for (const s of STARS) {
    assert.ok(NATIONS[s[2]] && STAR_KINDS[s[5]] && ['M', 'F'].includes(s[3]), s.join(' '));
    assert.ok(s[4] >= 86 && s[4] <= 98, `${s[0]} ${s[1]}: ${s[4]}`);
  }
  // the same runner every time, rated for the kind of runner they are
  const a = ST.makeStar(STARS[0]), b = ST.makeStar(STARS[0]);
  assert.deepEqual(a, b);
  for (const s of STARS) {
    const x = ST.makeStar(s), r = x.a;
    if (s[5] === '800' || s[5] === 'mid') assert.ok(r.kck > r.end && r.spd > r.end, x.last);
    if (s[5] === 'road') assert.ok(r.end > r.spd && r.end > r.kck, x.last);
    if (s[5] === 'xc') assert.ok(r.hil > r.spd && r.mud > r.kck, x.last);
    if (s[5] === 'steeple') assert.ok(x.hrd >= 80, x.last);
  }
  // in senior fields, for their own national team or club, in events they run
  let seen = 0;
  const kinds = new Set();
  for (const [divKey, event, clubs] of [['proM', null, false], ['proW', null, false], ['proM', 1500, false], ['proW', 800, false], ['proM', 3001, false], ['proW', 10000, false], ['proM', null, true], ['proW', 5000, true]]) {
    for (let seed = 1; seed <= 6; seed++) {
      const f = makeField(new RNG(seed), { divKey, nTeams: clubs ? 8 : 14, event, clubs });
      const g = makeField(new RNG(seed), { divKey, nTeams: clubs ? 8 : 14, event, clubs });
      assert.deepEqual(f.entrants.map((e) => full(e.ath)), g.entrants.map((e) => full(e.ath)), 'the same field from the same seed');
      assert.equal(dupes(f.entrants.map((e) => full(e.ath))), 0);
      const byTeam = {};
      for (const e of f.entrants.filter((x) => x.ath.star)) {
        seen++; kinds.add(e.ath.star);
        byTeam[e.teamId] = (byTeam[e.teamId] || 0) + 1;
        assert.equal(e.teamId, clubs ? 'open' : 'n' + e.ath.nation, `${full(e.ath)}: a real runner is never put on a club's team`);
        assert.ok(ST.starFits(e.ath.star, event), `${full(e.ath)} (${e.ath.star}) in ${event ?? 'xc'}`);
        assert.equal(e.ath.sex, divKey === 'proW' ? 'F' : 'M');
      }
      if (!clubs) for (const n of Object.values(byTeam)) assert.ok(n <= 2, 'two at most from a team');
    }
  }
  assert.ok(seen >= 150, `${seen} stars seen`);
  assert.ok(kinds.size >= 5, [...kinds].join(','));
  // not in high school or college fields, nor in relays
  for (const divKey of ['hsB', 'hsG', 'colM', 'colW']) assert.ok(!makeField(new RNG(3), { divKey, nTeams: 30 }).entrants.some((e) => e.ath.star), divKey);
  assert.ok(!makeField(new RNG(3), { divKey: 'proM', nTeams: 14, stars: false }).entrants.some((e) => e.ath.star));
  // a field with a real runner in it already doesn't bring them again
  const kip = ST.makeStar(STARS.find((s) => s[1] === 'Kiplimo'));
  for (let seed = 1; seed <= 10; seed++) {
    const f = makeField(new RNG(seed), { divKey: 'proM', nTeams: 14, include: [{ team: { id: 'nUGA', name: 'Uganda', short: 'UGA', colors: ['#000', '#fff'] }, athletes: [kip] }] });
    assert.equal(f.entrants.filter((e) => full(e.ath) === 'Jacob Kiplimo').length, 1);
  }
});

test('names: a college coach keeps the name a save first showed', () => {
  // a new career saves the coach of every program the game had first; the others are named by their school
  const first = PROGRAMS.filter((p) => isFirst(p.id));
  const c = K.newCareer({ first: 'Test', last: 'Runner', sex: 'F', region: 'Southwest', school: HS_TEAMS.Southwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 7 });
  assert.equal(Object.keys(c.coaches).length, first.length);
  for (const p of PROGRAMS) assert.equal(coachOf(c, p), p.coach);
  const again = K.migrateCareer(JSON.parse(JSON.stringify(c)));
  for (const p of PROGRAMS) assert.equal(coachOf(again, p), p.coach);
  // a save from before coaches were saved gets the names the game showed it then
  const old = JSON.parse(JSON.stringify(c));
  delete old.coaches;
  const back = K.migrateCareer(old);
  assert.equal(coachOf(back, programById('cORE')), 'Ivy Dunn');
  assert.equal(coachOf(back, programById('cBYU')), 'Aiden Flores');
  assert.equal(coachOf(back, programById('cHARV')), 'Logan Nguyen');
  assert.equal(coachOf(back, programById('cNAU')), 'Naomi Iverson');
  assert.equal(coachOf(back, programById('cUTSA')), 'Hazel Callahan');
  for (const p of first) assert.ok(/^\S+ \S/.test(back.coaches[p.id]), p.id);
  // and keeps them from then on
  const later = K.migrateCareer(JSON.parse(JSON.stringify(back)));
  assert.deepEqual(later.coaches, back.coaches);
});

test('a player who gave no name is Player 1 on the board too, not P. 1', async () => {
  const { shortName } = await import('../js/sim/athlete.js');
  assert.equal(shortName({ first: 'Player', last: '1' }), 'Player 1');
  assert.equal(shortName({ first: 'Player', last: 'Reyes' }), 'P. Reyes');
  assert.equal(shortName({ first: 'Ana', last: 'Ruiz' }), 'A. Ruiz');
});
