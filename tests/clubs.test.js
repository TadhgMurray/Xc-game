// The pro clubs: which one has a contract like yours, moving when yours hasn't, and saves with the made-up clubs of before.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), P = await import('../js/game/proLife.js'), C = await import('../js/game/clubs.js');
const { makeField } = await import('../js/game/fields.js'), { proEndHtml } = await import('../js/ui/proLife.js');
const { HS_TEAMS, PRO_CLUBS } = await import('../js/data/names.js'), { OLD_CLUBS } = await import('../js/data/legacyNames.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
const college = (seed, end = 80) => {
  const c = seeded(seed, () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed }));
  c.tier = 'college'; for (const k of Object.keys(c.ath.a)) c.ath.a[k] = end;
  return c;
};
const pro = (seed, end) => { const c = college(seed, end); seeded(seed, () => K.turnPro(c)); return c; };
const size = (id) => PRO_CLUBS.find((t) => 'p' + t[1] === id)[4];

test('the club on the offer is the one you join, and it has contracts like yours', () => {
  const seen = new Set();
  for (let s = 1; s <= 40; s++) {
    for (const [end, step, sizes] of [[80, 2, [2, 3]], [50, 0, [1]]]) {
      const c = college(s, end), o = K.proOffer(c);
      assert.equal(o.step, step);
      assert.ok(sizes.includes(size(o.club.id)), `${o.club.name} for step ${step}`);
      seeded(s, () => K.turnPro(c));
      assert.equal(c.team.id, o.club.id); seen.add(c.team.id);
      assert.ok(!c.rivals.some((rv) => !rv.gone && rv.team.id === c.team.id));
      assert.ok(P.newWinter(c)); assert.equal(c.pro.lvl, step);
    }
  }
  assert.ok(seen.size >= 12, `${seen.size} clubs`);
});
test('a bigger contract than your club has comes from another club: you move, or stay', () => {
  const at = (id, lvl, met) => {
    const c = pro(3); c.team = C.clubById(id); P.newWinter(c); delete c.pro.pay; delete c.pro.kind; c.pro.lvl = lvl; P.startWinter(c);
    if (met) c.qual.trials = true;
    P.settle(c); return c;
  };
  const next = (c) => { c.wi = 0; c.season++; P.newWinter(c); return c; };
  const up = at('pHBD', 2, true), to = P.nextClub(up), mates = up.mates.map((m) => m.id).join();
  assert.equal(up.pro.end.lvl, 3); assert.equal(size(to.id), 3);
  assert.match(proEndHtml(up), new RegExp(`aria-pressed="true"><b>${to.name}, \\$`)); assert.match(proEndHtml(up), /Stay with Hansons-Brooks Distance Project on \$35,000/);
  const stay = structuredClone(up); P.answerOffer(stay, 'stay'); next(stay);
  assert.equal(stay.team.id, 'pHBD'); assert.equal(stay.pro.lvl, 2);
  next(up);
  assert.equal(up.team.id, to.id); assert.equal(up.pro.lvl, 3); assert.notEqual(up.mates.map((m) => m.id).join(), mates);
  // a club that has both keeps you
  const same = at('pOAC', 2, true); assert.equal(P.nextClub(same).id, 'pOAC'); assert.equal(next(same).team.id, 'pOAC');
  // and down: a big club has nothing small, and without a contract you stay where you are
  const down = at('pOAC', 2, false); assert.match(proEndHtml(down), /On Athletics Club won't renew\. <b>/); assert.equal(size(next(down).team.id) < 3, true);
  const none = at('pHBD', 1, false); assert.match(proEndHtml(none), /Hansons-Brooks Distance Project won't renew/); assert.equal(next(none).team.id, 'pHBD');
});
test('a save with a made-up club has a real one: the runner, the rivals and the diary', () => {
  for (const [code, [was, now]] of Object.entries(OLD_CLUBS)) {
    assert.ok(C.clubById('p' + now), was);
    for (const lvl of [undefined, 0, 1, 2, 3]) {
      const c = pro(5), us = c.rivals.find((rv) => !rv.gone && rv.team.id[0] === 'p');
      if (lvl !== undefined) { P.newWinter(c); c.pro.lvl = lvl; }
      const codes = Object.keys(OLD_CLUBS), other = codes[(codes.indexOf(code) + 1) % codes.length];
      c.team = { id: 'p' + code, name: was, short: code, colors: ['#111111', '#e2231a'] };
      us.team = { id: 'p' + other, name: OLD_CLUBS[other][0], short: other, colors: ['#111111', '#e2231a'], nation: 'USA' };
      c.log = [{ s: 1, w: 1, text: `You signed a professional contract with ${was}.`, kind: '' }];
      const b = K.migrateCareer(JSON.parse(JSON.stringify(c)));
      const real = C.clubById(b.team.id);
      assert.deepEqual(b.team, real); assert.equal(us.team.nation, 'USA');
      assert.equal(b.log[0].text, `You signed a professional contract with ${b.team.name}.`);
      const rv = b.rivals.find((x) => x.ath.id === us.ath.id);
      assert.equal(rv.team.id, 'p' + OLD_CLUBS[other][1]); assert.equal(rv.team.nation, 'USA');
      assert.notEqual(b.team.id, rv.team.id);
      assert.equal(b.mates.length, c.mates.length); assert.equal(b.wi, c.wi);
      assert.equal(JSON.stringify(K.migrateCareer(JSON.parse(JSON.stringify(b))).team), JSON.stringify(b.team), 'once');
    }
  }
  const own = pro(6); own.team = { id: 'kABC', name: 'Our Club', short: 'OUR', colors: ['#111111', '#ffffff'] };
  assert.equal(K.migrateCareer(JSON.parse(JSON.stringify(own))).team.name, 'Our Club', 'a team career\'s own club stays');
});
test('real runners race the clubs unattached: they place, and no club scores them', () => {
  let n = 0;
  for (let s = 1; s <= 30; s++) {
    const f = makeField(new RNG(s), { divKey: 'proM', nTeams: 8, clubs: true }), stars = f.entrants.filter((e) => e.ath.star);
    n += stars.length;
    for (const e of stars) assert.equal(e.teamId, 'open');
    assert.equal('open' in f.teams, stars.length > 0);
    for (const id of Object.keys(f.teams)) if (id !== 'open') assert.ok(f.entrants.filter((e) => e.teamId === id).length >= 4, 'enough left to score');
    assert.ok(!makeField(new RNG(s), { divKey: 'proM', nTeams: 1, clubs: true, only: ['pOAC'] }).entrants.some((e) => e.ath.star), 'nor a rival\'s clubmate');
  }
  assert.ok(n > 5, `${n}`);
});

test('the Europeans are for Europe, with you a guest; the English National is for England\'s clubs and yours', async () => {
  const { seasonSchedule } = await import('../js/game/schedule.js'), { EUROPE, ENGLISH_CLUBS, PRO_CLUBS: US, NATIONS, COLLEGES, SMALL_COLLEGES } = await import('../js/data/names.js');
  const { STARS } = await import('../js/data/stars.js');
  const codes = [...ENGLISH_CLUBS, ...US, ...COLLEGES, ...SMALL_COLLEGES].map((t) => t[1]).filter((k, i, l) => ENGLISH_CLUBS.some((t) => t[1] === k) && l.indexOf(k) !== i);
  assert.deepEqual(codes, []); assert.ok(ENGLISH_CLUBS.every((t) => !NATIONS[t[1]]));
  for (const [season, key] of [[8, 'euro'], [9, 'parliament']]) {
    for (const old of [false, true]) {
      const c = pro(3); c.season = season; c.part = 'xc'; c.sched = seasonSchedule('pro', c.region, season); c.wi = c.sched.findIndex((e) => e.meet?.key === key);
      if (old) { const m = c.sched[c.wi].meet; delete m.from; delete m.guest; delete m.clubs; m.lvl = -1; } // (a season under way from before)
      const x = old ? K.migrateCareer(JSON.parse(JSON.stringify(c))) : c, meet = x.sched[x.wi].meet, race = K.buildMeet(x, meet), ids = Object.keys(race.teams);
      const me = race.runners.find((r) => r.ath.id === 'me');
      if (key === 'euro') {
        assert.deepEqual(ids.filter((t) => t !== 'open').sort(), EUROPE.map((k) => 'n' + k).sort()); assert.equal(me.teamId, 'open');
      } else {
        assert.equal(ids.filter((t) => t[0] === 'n').length, 0); assert.ok(ids.filter((t) => t[0] === 'e').length >= 8); assert.equal(me.teamId, x.team.id);
        for (const r of race.runners.filter((q) => q.teamId[0] === 'e')) assert.ok(!STARS.some((s) => s[0] === r.ath.first && s[1] === r.ath.last), 'no real runner on a club');
      }
      race.simulateToEnd(0.6); assert.doesNotThrow(() => K.recordMeet(x, race, meet)); assert.ok(x.history.at(-1).place > 0);
      if (key === 'euro') assert.equal(x.history.at(-1).teamPlace, null);
    }
  }
});
