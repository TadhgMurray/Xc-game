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
