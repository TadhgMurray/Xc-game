// The race engine made faster must run the same race: every runner's every number, to the last bit, in every kind of race.
// (In a process of its own: an athlete's id counts up through everything run before it, and hurdling comes of the id.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

// Taken from the engine as it was at 5a1af94. A change meant to alter races alters these: take them again with
// node tests/raceKinds.mjs 3 0.1 (another copy of the game: a third argument).
const WAS = {
  shelby210: 4086300729, mtsac210: 1988907444, vcp154: 1319526265, crystal84: 1735852496, dual: 2796534546, pro: 2783402433,
  watched: 3092983241, moments: 2940213767, cuts: 3325133816, cutsTrack: 219227609, t800: 2565051218, t1500: 4097602154,
  mile: 2543327309, steeple: 3804750085, hsSteeple: 1162240806, oval: 2530237046, oval1000: 546677688, t10000: 2002290666,
  r4x400: 581077562, r4x800: 2620846888, dmr: 2563827664, two: 813356705,
};

test('every kind of race is the race it was, to the last bit', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('raceKinds.mjs', import.meta.url)), '3', '0.1']);
  assert.deepEqual(JSON.parse(stdout), WAS);
});
