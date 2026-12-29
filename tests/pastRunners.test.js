// A last season you announce, and the page a finished career leaves behind (game/pastRunners.js).
globalThis.localStorage ??= /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } });
const LS = globalThis.localStorage; // (the one the whole run shares: a new one here left the other tests writing to the old)
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), P = await import('../js/game/pastRunners.js'), PL = await import('../js/game/proLife.js');
const { HS_TEAMS } = await import('../js/data/names.js'), { proEndHtml } = await import('../js/ui/proLife.js'), { endPanels, lastPanel } = await import('../js/ui/pastRunners.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
/** A pro with a few races behind them. */
function pro(seed = 5) {
  const c = seeded(seed, () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed }));
  const run = (key, meet, place, of, time, win, pts) => c.history.push({ s: c.season, tier: c.tier, year: c.year, week: 2, key, meet, course: 'lavern', dist: 5000, place, of, time, win, rating: { pts, flat: 900, ev: 5000 } });
  run('dual', 'Season opener', 4, 21, 1200, 1180, 500); run('state', 'State championship', 1, 90, 1100, 1100, 700); c.trophies.push({ s: 1, tier: 'hs', title: 'State', label: 'State championship', place: 1 });
  c.season = 4; c.year = 4; c.phase = 'recruit'; seeded(seed, () => K.goToCollege(c, { progId: 'cUAA', schol: 0.5 }));
  c.byes = { s: 8, list: [{ nm: 'Ana Cruz', n: 1, w: 1, t: '' }, { nm: 'Bea Holt', n: 0, w: 0, t: '' }] };
  run('conf', 'GNAC Championship', 2, 60, 1050.4, 1050, 800);
  c.season = 8; seeded(seed, () => K.turnPro(c)); PL.newWinter(c); PL.startWinter(c);
  run('worlds', 'World Championships', 9, 87, 1900, 1850, 990);
  return c;
}

test('you say it, you can take it back, and the season ends the career', () => {
  const c = pro(); c.ath.age = 27;
  assert.ok(P.canSay(c) && !P.isLast(c)); assert.equal(lastPanel(c), '');
  assert.ok(P.sayLast(c)); assert.match(lastPanel(c), /changed my mind/); assert.ok(P.unsay(c)); assert.ok(!P.isLast(c));
  P.sayLast(c); PL.settle(c); assert.match(proEndHtml(c), /last winter as a pro/); assert.doesNotMatch(proEndHtml(c), /next winter\./);
  const x = K.migrateCareer(JSON.parse(JSON.stringify(c))); assert.ok(P.isLast(x), 'it is kept in the save');
  assert.equal(K.endSeason(x), 'retire'); assert.equal(K.endSeason(x), 'retire', 'asked twice, one answer');
  const y = pro(); y.ath.age = 27; assert.equal(K.endSeason(y), 'next'); assert.ok(P.canSay(y));
  y.last = y.season - 1; assert.ok(!P.isLast(y), 'an old word means nothing in a new season');
});

test('at 35 it is the last season whether you say so or not; before you are a pro it can\'t be said', () => {
  const c = pro(); c.ath.age = 35;
  assert.ok(P.isLast(c) && !P.canSay(c) && !P.canUnsay(c)); assert.equal(K.endSeason(c), 'retire');
  const h = pro(); h.tier = 'college'; assert.ok(!P.canSay(h));
});

test('who comes to watch is who the save knows, and nobody is made up', () => {
  const c = pro(); c.from = { name: 'North Ridge', short: 'NR', mate: { first: 'Kay', last: 'Lund' } };
  assert.equal(P.whoCame(c), 'Kay Lund from North Ridge, and Ana Cruz and Bea Holt from Alaska Anchorage came to watch.');
  P.sayLast(c); assert.equal(P.pastOf(c).came, '', 'cross country was not the last of it');
  c.part = 'xc'; assert.equal(P.watching(c), ''); c.part = 'track'; assert.match(P.watching(c), /came to watch/);
  c.history.push(/** @type {any} */ ({ s: c.season, tier: 'pro', meet: 'Weltklasse Zürich', track: true, place: 4 }));
  assert.match(P.pastOf(c).came, /came to watch/);
  c.history.push(/** @type {any} */ ({ s: c.season, tier: 'pro', meet: 'Weltklasse Zürich', track: true, place: null, why: 'injured' }));
  assert.equal(P.pastOf(c).came, '', 'you missed the last race hurt, so nobody watched it'); c.history.pop();
  delete c.from; delete c.byes; assert.equal(P.whoCame(c), '');
});

test('the page keeps every result in a few kilobytes, and only true things', () => {
  LS.removeItem('harrier.past');
  const c = pro(); c.ath.age = 27; P.sayLast(c);
  const { past, kept } = P.keepRunner(c); assert.ok(kept);
  assert.equal(past.res.length, c.history.length); assert.equal(past.wins, 1); assert.equal(past.titles, 1); assert.ok(past.said);
  assert.equal(past.end?.meet, 'World Championships');
  const t = past.moments.map((m) => `${m.when} ${m.meet}: ${m.t}`).join('\n');
  assert.match(t, /year 1 State championship: Your biggest win, ahead of 89\./); assert.match(t, /GNAC Championship: 2nd, by 0\.4 s\./); assert.match(t, /9th of 87, your best at the World/);
  assert.ok(past.moments.length <= 5);
  P.keepRunner(c); assert.equal(P.pastRunners().length, 1, 'the same career once');
  P.keepRunner(pro(6)); assert.equal(P.pastRunners().length, 2);
  for (let i = 0; i < 250; i++) c.history.push({ ...c.history[i % 4], s: 1 + (i % 20) });
  assert.ok(JSON.stringify(P.pastOf(c)).length < 16000, 'small');
  assert.match(endPanels(past, true), /Past careers/); assert.match(endPanels(past, false), /no room/);
  P.dropRunner(past.id); assert.equal(P.pastRunners().length, 1);
});

test('odd things in the list are passed over', () => {
  LS.setItem('harrier.past', JSON.stringify([null, 3, { id: 'x' }, P.pastOf(pro())])); assert.equal(P.pastRunners().length, 1);
  LS.setItem('harrier.past', '{"a":1}'); assert.deepEqual(P.pastRunners(), []);
  LS.setItem('harrier.past', 'not json'); assert.deepEqual(P.pastRunners(), []);
});
