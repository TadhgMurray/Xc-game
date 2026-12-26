// The big pages between levels: signing day's rows, and the club that wants you after college.
globalThis.localStorage ??= /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; }, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), R = await import('../js/game/recruiting.js');
const { HS_TEAMS } = await import('../js/data/names.js'), { schoolRow } = await import('../js/ui/recruiting.js');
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
