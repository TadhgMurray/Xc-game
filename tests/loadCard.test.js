// The loading screen (js/ui/loadCard.js): how far along it says it is, and a picture for every track.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { farAlong, loadHtml, cardOf } = await import('../js/ui/loadCard.js');
const { TRACKS } = await import('../js/data/courses.js');

test('loading screen: it only goes forward, is most of the way there when the last one ended, and never full', () => {
  let was = -1;
  for (let t = 0; t < 60000; t += 250) { const f = farAlong(t, 4000); assert.ok(f > was && f < 1 || f > 0.999999); was = f; }
  assert.ok(farAlong(4000, 4000) > 0.85 && farAlong(4000, 4000) < 0.95);
  assert.ok(farAlong(500, 0) < 0.8, 'a load that took no time is not believed');
});
test('loading screen: every track has its picture', () => {
  for (const c of TRACKS) assert.ok(fs.existsSync(new URL(`../img/load/${c.id}.webp`, import.meta.url)), c.id);
});
test('loading screen: the bib has your number and name, and names are made safe', () => {
  const r = { idx: 77, ath: { first: 'Jordan', last: 'Reyes', name: 'Jordan Reyes' }, team: { name: 'A & B', colors: ['#c00000', '#ffffff'], id: 'x' } };
  const h = loadHtml(cardOf({ runners: [r], course: {} }, null, 'Hill <x>', '5K'));
  assert.match(h, /<b>78<\/b>/); assert.match(h, /Hill &lt;x&gt;/); assert.doesNotMatch(h, /ld-lap/);
  const t = loadHtml(cardOf({ runners: [r], course: { id: 'bu', track: true } }, r, 'BU', '1500 m')); assert.match(t, /img\/load\/bu\.webp/); assert.match(t, /A &amp; B/);
});
