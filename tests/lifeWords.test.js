// Things three whole careers said wrong, from high school to the last pro season.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (/** @type {string} */ f) => readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8');

test('a meet\'s short name is the right meet, and reads in a sentence', async () => {
  const { shortMeet } = await import('../js/game/schedule.js');
  const is = { 'NCAA Division III Midwest Regional': 'the regional', 'NCAA Division III Championships': 'NCAAs', 'NCAA Indoor Championships': 'NCAAs', 'National trials': 'the trials',
    'US Championships': 'the US champs', 'US Indoor Championships': 'the US champs', 'World Championships': 'Worlds', 'Big Ten Championship': 'the conference',
    'American Outdoor Championships': 'the conference', 'State championship': 'State', 'Tyson Invitational': 'Tyson' };
  for (const [name, short] of Object.entries(is)) assert.equal(shortMeet(name), short, name);
});

test('the week after a race doesn\'t say Training twice', () => {
  assert.match(read('ui/career.js'), /if \(!\/\^Training\/\.test\(l\.t\)\) l\.t = `Training: /);
});
