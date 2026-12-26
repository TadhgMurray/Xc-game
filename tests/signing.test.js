// The big pages between levels: signing day's rows, and the club that wants you after college.
globalThis.localStorage ??= /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; }, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), R = await import('../js/game/recruiting.js'), P = await import('../js/game/proLife.js');
const { HS_TEAMS } = await import('../js/data/names.js'), { schoolRow } = await import('../js/ui/recruiting.js'), { proPage } = await import('../js/ui/proLife.js');
const { programById } = await import('../js/game/programs.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
const make = (seed) => seeded(seed, () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed }));

test('signing day: a row a school, with its division, coach, money and your place, and no card until it opens', () => {
  const c = make(2); c.year = 4;
  const r = R.ensureRecruit(c), opts = R.signingOptions(c);
  assert.ok(opts.length >= 3);
  for (const o of opts) {
    const p = programById(o.pid), html = schoolRow(c, o, false, '');
    assert.ok(html.includes(`<b>${p.name.replaceAll('&', '&amp;').replaceAll("'", '&#39;')}</b>`) || html.includes(p.name.split(/[&']/)[0]), p.name);
    assert.match(html, /<b>Walk-on<\/b><small>(Top five|Top seven|Outside the seven|Deep roster)</);
    assert.match(html, /<small>(D-I|D-II|D-III|NAIA), /);
    assert.doesNotMatch(html, /pcard|<details[^>]* open/);
  }
  const o = { pid: opts[0].pid, schol: 'full', walkOn: false };
  assert.match(schoolRow(c, o, true, '<i>card</i>'), /<details[^>]* open>.*Full ride.*<i>card<\/i>/s);
  r.committed = o.pid; assert.match(schoolRow(c, o, false, ''), /Committed, /);
});
test('after college: the club by name, its pay and what it wants, and your best results', () => {
  const c = make(3); c.tier = 'college'; c.season = 8;
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 80;
  const row = (s, key, meet, place) => ({ s, tier: 'college', key, meet, place, of: 200, time: 1500, dist: 8000, week: 9, year: 4 });
  c.history = [row(8, 'nationals', 'NCAA Championships', 6), row(7, 'nationals', 'NCAA Championships', 180), row(8, 'conf', 'Big 12 Championship', 1), row(8, 'conf', 'Big 12 Championship', 1),
    row(8, 'regional', 'Midwest Regional', 2), row(6, 'invite', 'Old Preview', 30), { ...row(6, 'conf', 'Big 12 Championship', null), why: 'injured' }, { ...row(2, 'state', 'State championship', 1), tier: 'hs' }];
  assert.deepEqual(P.bestCollege(c).map((h) => `${h.key}${h.s}:${h.place}`), ['nationals8:6', 'conf8:1', 'regional8:2']);
  const pg = proPage(c), o = K.proOffer(c);
  assert.equal(pg.title, o.club.name);
  assert.match(pg.body, /\$35,000 a winter\.<\/b> \$12,000 goes on living, which leaves \$23,000/);
  assert.match(pg.body, /make the US team at the trials/); assert.match(pg.body, /Why they want you/); assert.match(pg.body, /Sign and turn pro.*data-x="retire"/s);
  // with no offer: a place on a small club, and no invented pay
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 50;
  c.history = [];
  const no = proPage(c); assert.doesNotMatch(no.body, /\$\d|Why they want|Sign and/); assert.match(no.body, /Keep running/);
  // a shared career has no winter money, so no figures
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 80;
  assert.doesNotMatch(proPage({ ...c, mp: {} }).body, /\$\d/);
});
