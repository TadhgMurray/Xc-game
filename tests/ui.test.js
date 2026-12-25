// The screens' markup helpers: fact rows on the sheets, and the race console's status lines.
// Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { factsRow, statusHtml } = await import('../js/ui/facts.js');

test('ui: a facts row sets each fact as a label over its value, and drops empty ones', () => {
  const h = factsRow([['Climb', '18 m/km'], ['Mud', ''], ['Starters', 84], null, ['Weather', null], ['Team', 'A & B']]);
  assert.equal((h.match(/<dt>/g) || []).length, 3);
  assert.match(h, /^<dl class="facts-row">/);
  assert.match(h, /<dt>Starters<\/dt><dd>84<\/dd>/);
  assert.match(h, /A &amp; B/);
  assert.ok(!/Mud|Weather/.test(h));
});

test('ui: the race status puts a warning first, then a kick call, then the ground', () => {
  const info = '<span>Drafting: 3% easier</span>', hill = '<span class="hill">Uphill, 6%</span>';
  const kick = '<span class="kick">Kick now</span>', warn = '<span class="warn">Reserve running low</span>';
  assert.equal(statusHtml([]), '');
  assert.equal(statusHtml([info]), '<div class="now ">Drafting: 3% easier</div>');
  const all = statusHtml([info, hill, kick, warn]);
  assert.match(all, /^<div class="now warn">Reserve running low<\/div><div class="more">/);
  assert.ok(all.indexOf('Drafting') < all.indexOf('Uphill') && all.indexOf('Uphill') < all.indexOf('Kick now'), 'the rest keep their order');
  assert.match(statusHtml([info, hill, kick]), /^<div class="now kick">/);
  assert.match(statusHtml([info, hill]), /^<div class="now hill">Uphill, 6%<\/div><div class="more"><span>Drafting/);
});

test('a jump to time is the big line whatever else is up, and its word gives way after', () => {
  const warn = '<span class="warn">Boxed in</span>', kick = '<span class="kick">With a move</span>';
  assert.match(statusHtml([kick, warn, '<span class="jump tap">Jump now</span>']), /^<div class="now jump tap">Jump now/);
  assert.match(statusHtml([kick, warn, '<span class="jump tap made">Clean</span>']), /^<div class="now warn">/);
});

test('words that come and go in a crowd hold still', async () => {
  const { steady } = await import('../js/ui/steady.js');
  const P = /** @type {any} */ ({});
  let flips = 0, was = false;
  for (let i = 0; i < 300; i++) { const on = steady(P, 'x', i % 6 < 3, i / 30); if (on !== was) flips++; was = on; }
  assert.equal(flips, 0, 'a blink is never said');
  for (let i = 300; i < 330; i++) was = steady(P, 'x', true, i / 30);
  assert.ok(was, 'said once it has lasted');
  for (let i = 330; i < 350; i++) was = steady(P, 'x', i % 9 === 0, i / 30);
  assert.ok(was, 'and not dropped at the first gap');
  for (let i = 350; i < 400; i++) was = steady(P, 'x', false, i / 30);
  assert.ok(!was, 'over once it is over');
});

test('the reserve forecast holds still where it only just lasts', async () => {
  const { reserveLasts } = await import('../js/ui/steady.js');
  const P = {}, said = [1010, 990, 1020, 960, 1005, 940].map((m) => reserveLasts(P, m, 1000));
  assert.deepEqual(said, Array(6).fill(true), 'strides either side of it change nothing');
  assert.equal(reserveLasts(P, 900, 1000), false, 'well short, it says so');
  assert.equal(reserveLasts(P, 1050, 1000), false);
  assert.equal(reserveLasts(P, 1100, 1000), true);
});
test('the downhill figure says it is for the race', async () => {
  const { rollSaid } = await import('../js/ui/raceRoll.js');
  assert.equal(rollSaid({ t: 10 }, { roll: { b: 0.2, s: 1.24, falls: 0, last: 9 }, ctrl: { letgo: false } })?.text, 'Downhills this race: 1.2 s won');
});
