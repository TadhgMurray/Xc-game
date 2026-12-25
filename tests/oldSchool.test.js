// Retiring into coaching (js/game/oldSchool.js): the school that asks is the one you ran for, your marks go on its board,
// and the coaching saves that were there stay as they are. Imported by sim.test.js; also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

const fresh = () => ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; }, key(i) { return Object.keys(this.s)[i] ?? null; }, get length() { return Object.keys(this.s).length; } });
globalThis.localStorage ??= fresh();
const K = await import('../js/game/career.js'), M = await import('../js/game/manager.js'), O = await import('../js/game/oldSchool.js');
const { HS_TEAMS, COLLEGES } = await import('../js/data/names.js');
/** run `fn` with an empty storage of its own @param {(ls: ReturnType<typeof fresh>) => void} fn */
function clean(fn) {
  const was = globalThis.localStorage, ls = globalThis.localStorage = fresh();
  try { fn(ls); } finally { globalThis.localStorage = was; }
}
const school = HS_TEAMS.Midwest[2];
const runner = (seed = 5) => K.newCareer({ first: 'Ana', last: 'Ruiz', sex: 'F', region: 'Midwest', school, archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed });
/** a pro with a few high school races behind them */
function pro(seed) {
  const c = runner(seed);
  c.history.push({ s: 1, tier: 'hs', year: 1, week: 1, meet: 'Opener', key: 'a', course: 'vcp', dist: 4000, place: 4, of: 80, time: 900, teamPlace: 1, teamScore: 40, teams: 9, win: 880 },
    { s: 2, tier: 'hs', year: 2, week: 1, meet: 'Opener', key: 'a', course: 'vcp', dist: 4000, place: 1, of: 80, time: 870, teamPlace: 1, teamScore: 40, teams: 9, win: 870 },
    { s: 2, tier: 'hs', year: 2, week: 20, meet: 'State', key: 'b', course: 'hayward', venue: 'x', track: true, dist: 1600, event: 1600, place: 2, of: 12, time: 300, teamPlace: null, teams: 0, win: 299 },
    { s: 6, tier: 'college', year: 2, week: 1, meet: 'College', key: 'c', course: 'vcp', dist: 4000, place: 1, of: 80, time: 700, teamPlace: 1, teamScore: 40, teams: 9, win: 700 });
  K.goToCollege(c); K.turnPro(c);
  return c;
}

test('the school you ran for asks for you, and has your marks', () => clean(() => {
  const c = pro(5), o = O.oldSchool(c);
  assert.equal(c.from.name, school[0]);
  assert.ok(o?.yours); assert.equal(o.team, school); assert.equal(o.region, 'Midwest');
  assert.deepEqual(O.oldSchool(K.migrateCareer(JSON.parse(JSON.stringify(c)))), o, 'and still after a save and a load');
  const got = O.coachOldSchool(c, o), d = M.loadDynasty();
  assert.ok(got && d);
  assert.equal(d.team.name, school[0]); assert.equal(d.coach, 'Coach Ruiz'); assert.equal(d.sex, 'F');
  assert.equal(d.recs['xc:vcp:4000'].time, 870, 'the best of the high school races, not the college one');
  assert.equal(d.recs['o:1600'].time, 300);
  assert.equal(d.ran.name, 'Ana Ruiz'); assert.equal(d.ran.wins, 2);
  assert.ok(o.mate && d.roster.some((a) => a.yr === 1 && a.last === o.mate.last), 'a freshman from an old teammate\'s family');
  assert.equal(new Set(d.roster.map((a) => `${a.first} ${a.last}`)).size, d.roster.length);
}));

test('a save from before the school was kept gets a school near home, and none of your marks', () => clean(() => {
  const c = pro(6); delete c.from;
  const back = K.migrateCareer(JSON.parse(JSON.stringify(c))), o = O.oldSchool(back);
  assert.ok(o && !o.yours && HS_TEAMS.Midwest.includes(o.team));
  assert.equal(O.oldSchool(back).team, o.team, 'the same one every time');
  O.coachOldSchool(back, o);
  assert.deepEqual(M.loadDynasty().recs, {});
  for (const region of ['West', 'Nowhere', undefined]) assert.ok(O.oldSchool({ ...back, region }), String(region));
}));

test('coaching saves that are there stay as they are', () => clean((ls) => {
  const old = M.newDynasty({ tier: 'college', sex: 'M', region: 'Northeast', team: COLLEGES[0], build: 'contender', coach: 'Coach Old' });
  const text = ls.getItem('harrier.dynasty'), c = pro(7);
  const got = O.coachOldSchool(c, O.oldSchool(c));
  assert.ok(got); assert.notEqual(got.d.slot, old.slot);
  assert.equal(ls.getItem(`harrier.dynasty.slot.${old.slot}`), text, 'to the letter');
  assert.equal(M.dynastySlots.list().length, 2);
  // a browser that won't take it: nothing made, and nothing lost
  const set = ls.setItem; ls.setItem = (k, v) => { if (/^harrier\.dynasty$/.test(k)) throw new Error('full'); set.call(ls, k, v); };
  assert.equal(O.coachOldSchool(c, O.oldSchool(c)), null);
  ls.setItem = set;
  assert.equal(ls.getItem(`harrier.dynasty.slot.${old.slot}`), text);
}));

test('no offer in a shared or a coached career', () => clean(() => {
  const c = pro(8);
  assert.equal(O.oldSchool({ ...c, mp: {} }), null); assert.equal(O.oldSchool({ ...c, coached: true }), null);
}));
