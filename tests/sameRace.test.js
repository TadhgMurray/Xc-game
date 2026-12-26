// The race engine made faster must run the same race: every runner's every number, to the last bit, in every kind of race.
// (In a process of its own: an athlete's id counts up through everything run before it, and hurdling comes of the id.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { ENGINE } from '../js/sim/engine.js';
import { hashStr } from '../js/util.js';

// Taken from the engine as it was at 5a1af94. A change meant to alter races alters these: take them again with
// node tests/raceKinds.mjs 3 0.1 (another copy of the game: a third argument).
// (dual, Griak's high school 5K, taken again when it got its real route: js/sim/route.js; it was 734213800 on the lap's end.)
// (Those with a player on auto pace taken again when it began to keep a little back.)
// (The relays taken again when their exchange lines changed words: "leads", "drops".)
const WAS = {
  shelby210: 1322963887, mtsac210: 1230763020, vcp154: 2337009929, crystal84: 1152278566, dual: 1520951985, pro: 67855234,
  watched: 3092983241, moments: 2673031749, cuts: 3325133816, cutsTrack: 219227609, t800: 2565051218, t1500: 4097602154,
  mile: 2543327309, steeple: 1690328741, hsSteeple: 1162240806, oval: 559262919, oval1000: 546677688, t10000: 3357775490,
  r4x400: 649005242, r4x800: 2529049880, dmr: 3325890264, two: 3790234904,
};

test('every kind of race is the race it was, to the last bit', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('raceKinds.mjs', import.meta.url)), '3', '0.1']);
  assert.deepEqual(JSON.parse(stdout), WAS);
});

// All players' records can only check a run on the engine it was run on: races changed on purpose are a new engine.
test('races that changed are a new engine', () => {
  const now = `${ENGINE}: ${hashStr(JSON.stringify(WAS))}`;
  assert.equal(now, '1: 2987708589', 'The numbers above changed: raise ENGINE in js/sim/engine.js by one, then put this line right.');
});
