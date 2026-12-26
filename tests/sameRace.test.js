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
// (pro, LaVern Gibson's, taken again when it got its real route; it was 570698370.)
// (mtsac210, moments, cuts and two, Mt. SAC's, taken again when its line went onto the real road by Lot L; they were 2320271540, 1313158861,
// 3082617776 and 918890840.)
// (Those with a player on auto pace taken again when it began to keep a little back.)
// (All taken again when the feed's words were left out of them, WORDS their own number: not a race changed.)
const WAS = {
  shelby210: 1052484511, mtsac210: 2795452440, vcp154: 4176884993, crystal84: 2214199366, dual: 1757026593, pro: 1331786339,
  watched: 2478472049, moments: 1738482187, cuts: 389211837, cutsTrack: 4158039785, t800: 1069275170, t1500: 3616981458,
  mile: 3728955741, steeple: 740395021, hsSteeple: 1053425910, oval: 80478407, oval1000: 2970581328, t10000: 3995177322,
  r4x400: 2948287362, r4x800: 1336449952, dmr: 1321293472, two: 3372253188,
};

/** what the feed says in all of them */ const WORDS = 2014806901;

test('every kind of race is the race it was, to the last bit', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('raceKinds.mjs', import.meta.url)), '3', '0.1']);
  const { words, ...now } = JSON.parse(stdout);
  assert.deepEqual(now, WAS);
  assert.equal(words, WORDS, `The same races, told in other words. If you meant that, put WORDS right (${words}); ENGINE stays.`);
});

// All players' records can only check a run on the engine it was run on: races changed on purpose are a new engine.
// (Not a course that got its real route, or whose lap was traced again: each has a board of its own, js/sim/route.js routeVersion. Only this line, then.)
test('races that changed are a new engine', () => {
  const now = `${ENGINE}: ${hashStr(JSON.stringify(WAS))}`;
  assert.equal(now, '1: 1313436014', 'The numbers above changed: raise ENGINE in js/sim/engine.js by one, then put this line right.');
});
