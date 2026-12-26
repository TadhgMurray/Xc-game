// The race engine made faster must run the same race: every runner's every number, to the last bit, in every kind of race.
// (In a process of its own: an athlete's id counts up through everything run before it, and hurdling comes of the id.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

// Taken from the engine as it was at 5a1af94. A change meant to alter races alters these: take them again with
// node tests/raceKinds.mjs 3 0.1 (another copy of the game: a third argument).
// (dual, Griak's high school 5K, taken again when it got its real route: js/sim/route.js; it was 734213800 on the lap's end.)
// (Those with a player on auto pace taken again when it began to keep a little back.)
// (The relays taken again when their exchange lines changed words: "leads", "drops".)
// (All but the shortest legs taken again when every runner got a kick.)
const WAS = {
  shelby210: 2945423195, mtsac210: 1010475600, vcp154: 981677264, crystal84: 4153905773, dual: 2694213537, pro: 247379457,
  watched: 1297853145, moments: 2513846689, cuts: 129142789, cutsTrack: 2703022708, t800: 578449930, t1500: 1434050073,
  mile: 3951227645, steeple: 2406004302, hsSteeple: 2588717041, oval: 2626228803, oval1000: 3708849880, t10000: 3710573885,
  r4x400: 649005242, r4x800: 1981095308, dmr: 1092586656, two: 304184533,
};

test('every kind of race is the race it was, to the last bit', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('raceKinds.mjs', import.meta.url)), '3', '0.1']);
  assert.deepEqual(JSON.parse(stdout), WAS);
});
