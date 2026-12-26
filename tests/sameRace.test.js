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
// (All taken again when the feed's words were left out of them, WORDS their own number: not a race changed.)
// (All but the shortest legs taken again when every runner got a kick: engine 2.)
const WAS = {
  shelby210: 365641339, mtsac210: 3200879200, vcp154: 2212997272, crystal84: 2051731957, dual: 1233141521, pro: 1828195065,
  watched: 83893425, moments: 225116641, cuts: 4249173717, cutsTrack: 1935846716, t800: 241459986, t1500: 379706097,
  mile: 3599514997, steeple: 485539278, hsSteeple: 3998530841, oval: 2843160651, oval1000: 3277709088, t10000: 1188026077,
  r4x400: 2948287362, r4x800: 3092142748, dmr: 3442132232, two: 2133039965,
};

/** what the feed says in all of them */ const WORDS = 1550810589;

test('every kind of race is the race it was, to the last bit', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('raceKinds.mjs', import.meta.url)), '3', '0.1']);
  const { words, ...now } = JSON.parse(stdout);
  assert.deepEqual(now, WAS);
  assert.equal(words, WORDS, `The same races, told in other words. If you meant that, put WORDS right (${words}); ENGINE stays.`);
});

// All players' records can only check a run on the engine it was run on: races changed on purpose are a new engine.
test('races that changed are a new engine', () => {
  const now = `${ENGINE}: ${hashStr(JSON.stringify(WAS))}`;
  assert.equal(now, '2: 1132410281', 'The numbers above changed: raise ENGINE in js/sim/engine.js by one, then put this line right.');
});
