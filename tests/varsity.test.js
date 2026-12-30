// The JV race until you make the seven, the day you make it, and the minutes broken (game/varsity.js, ui/minutes.js).
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), V = await import('../js/game/varsity.js'), G = await import('../js/game/goal.js');
const { attending } = await import('../js/game/rivals.js');
const { minutesRows } = await import('../js/ui/minutes.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const make = (slow = 0, seed = 5, sex = 'M') => {
  const r = new RNG(seed), k = Math.random; Math.random = () => r.next();
  try {
    const c = K.newCareer({ first: 'Ben', last: 'Ruiz', sex, region: 'Midwest', school: HS_TEAMS.Midwest[2], archetype: 'balanced', talent: 'walkon', tactic: 'pack', seed });
    for (const q of Object.keys(c.ath.a)) c.ath.a[q] = Math.max(1, c.ath.a[q] - slow);
    c.wi = c.sched.findIndex((e) => e.type === 'meet'); return c;
  } finally { Math.random = k; }
};
const meet = (c, key) => { c.wi = c.sched.findIndex((e) => e.type === 'meet' && e.meet.key === key); return c.sched[c.wi].meet; };
const run = (c, m) => { const r = K.buildMeet(c, m); r.player.ctrl.auto = true; r.simulateToEnd(0.6); return { r, out: K.recordMeet(c, r, m) }; };

test('jv: outside the seven you race it, with those outside the seven, but State is varsity\'s', () => {
  const c = make(23); assert.ok(V.teamSpot(c) > 7);
  for (const key of ['dual', 'invite', 'big', 'conf']) assert.ok(V.inJv(c, meet(c, key)), key);
  assert.ok(!V.inJv(c, meet(c, 'state')));
  const r = K.buildMeet(c, meet(c, 'big')), mine = r.runners.filter((x) => x.teamId === c.team.id).map((x) => x.ath);
  assert.match(r.meetName, /, JV race$/);
  assert.ok(mine.every((a) => a.id === 'me' || c.mates.filter((m) => K.flat5k(m) < K.flat5k(a)).length >= 7));
  const RV = c.rivals.map((x) => x.ath.id); assert.equal(attending(c, meet(c, 'conf')).length, 0, 'your rivals race varsity'); assert.ok(!r.runners.some((x) => RV.includes(x.ath.id)));
  const fast = make(-20); assert.ok(!V.inJv(fast, meet(fast, 'big'))); assert.doesNotMatch(K.buildMeet(fast, meet(fast, 'big')).meetName, /JV/);
  const col = make(23); col.tier = 'college'; assert.ok(!V.inJv(col, col.sched[col.wi].meet));
});

test('jv: a slow freshman beats somebody in it, and its conference race is no conference honor', () => {
  let beat = 0, of = 0;
  for (const [seed, sex, slow] of [[3, 'M', 23], [5, 'M', 23], [8, 'F', 23], [9, 'F', 23]]) {
    const c = make(slow, seed, sex), { r } = run(c, meet(c, 'conf')), h = c.history.at(-1);
    assert.ok(h.jv && h.key === 'conf-jv' && /, JV race$/.test(h.meet)); assert.equal(c.results[`${c.season}:conf`], h);
    assert.equal(c.trophies.length, 0); beat += r.results().length - h.place; of += r.results().length - 1;
  }
  assert.ok(beat / of > 0.05 && beat / of < 0.7, `${beat} of ${of}`);
  const c = make(23); assert.ok(!G.goalsOf(c).opts.some((o) => o.k === 'place'), 'no top ten at conference to want');
});

test('jv: it loads the legs as any race does', () => {
  const c = make(23), m = meet(c, 'dual'), sum = () => Object.values(c.ath.body.load).reduce((s, v) => s + v, 0);
  K.advanceWeek(c); const was = sum(); run(c, m); assert.ok(c.history.at(-1).jv); K.nextWeek(c);
  assert.ok(sum() > was + 0.5, `${was} to ${sum()}`);
});

test('making the seven is said once, by a runner who has raced JV', () => {
  const c = make(23); run(c, meet(c, 'dual')); assert.equal(c.seven, undefined);
  for (const q of Object.keys(c.ath.a)) c.ath.a[q] += 45;
  const a = run(c, meet(c, 'invite')).out.lines, b = run(c, meet(c, 'big')).out.lines;
  assert.match(a.join('\n'), /^You made the seven\. \d(st|nd|rd|th) on the team today\.$/m); assert.doesNotMatch(b.join('\n'), /made the seven/);
  assert.ok(c.log?.some?.((x) => /made the seven/.test(x.t ?? x.text ?? '')) ?? true);
  const f = make(-20); assert.doesNotMatch(run(f, meet(f, 'dual')).out.lines.join('\n'), /made the seven/);
});

test('minutes: each whole one got under for 5K since the first race, and the next', () => {
  const h = (time, year, o = {}) => ({ s: year, year, tier: 'hs', dist: 5000, place: 9, time, ...o });
  const c = make(); c.history = [h(1325, 1), h(1273, 1), h(1300, 1), h(1174, 2), h(900, 2, { dist: 4000 }), h(1004, 3)];
  assert.deepEqual(V.minutes(c).map((x) => [x.m, x.time, x.year]), [[22, 1273, 1], [21, 1174, 2], [20, 1174, 2], [19, 1004, 3], [18, 1004, 3], [17, 1004, 3]]);
  assert.deepEqual(V.nextMinute(c), { m: 16, away: 44 }); assert.equal(V.minuteLine(c), 'Under 17:00 for 5K for the first time.');
  assert.match(minutesRows(c), /Break 16:00 in a 5K race<.*Your best is 16:44, about \d\d:\d\d on a flat course<.*44 s to go<.*Broke 19:00 to 17:00 in a race<.*16:44 as a junior<.*Broke 21:00 and 20:00 in a race<.*Broke 22:00 in a race</s);
  c.history = [h(1260, 1)]; assert.equal(minutesRows(c), ''); assert.equal(V.nextMinute(c).m, 20); assert.equal(V.minuteLine(c), null);
  c.tier = 'college'; assert.equal(minutesRows(c), '');
});

test('an old save has none of it, and opens and races as it should', () => {
  const c = make(23), old = JSON.parse(JSON.stringify(c)); delete old.raceJv; delete old.seven;
  const x = K.migrateCareer(old); run(x, meet(x, 'dual')); assert.ok(x.history.at(-1).place); assert.equal(minutesRows(x), '');
});
