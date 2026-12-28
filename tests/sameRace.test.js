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
// (And again when its line went around the clubhouse, a course told apart by the board's route, not another engine; it was 1547196673.)
// (pro, LaVern Gibson's, taken again when it got its real route; it was 570698370.)
// (mtsac210, moments, cuts and two, Mt. SAC's, taken again when its line went onto the real road by Lot L; they were 4200070548, 2514297629,
// 2643555825 and 1423665980 on engine 2.)
// (Those with a player on auto pace taken again when it began to keep a little back.)
// (mile and hsSteeple, high school fields, taken again when their fronts were made as fast as real ones: liftFront, sim/trackEvents.js.)
// (vcp154 and watched, both at Van Cortlandt, taken again when it was traced again: another course there, told apart by the
// board's route (game/boards.js routeOf), not another engine.)
// (All taken again when the feed's words were left out of them, WORDS their own number: not a race changed.)
// (All but the shortest legs taken again when every runner got a kick, r4x800 and dmr also when a leg became the runner's own open race: engine 2.)
// (steeple and hsSteeple taken again when who hurdles well stopped hanging on how many athletes were made before: other runners in it, the same engine.)
// (mtsac210, moments, cuts and two again, and crystal84, when their lines went onto the mapped trails: other courses there, told apart by the board's
// route, not another engine; every other race as it was.)
const WAS = {
  shelby210: 3314336515, mtsac210: 3443566369, vcp154: 2666480459, crystal84: 223582365, dual: 1169413627, pro: 2749371530,
  watched: 1230676427, moments: 2858120216, cuts: 1962992159, cutsTrack: 2931905247, t800: 3899047928, t1500: 1470307177,
  mile: 2709708643, steeple: 1163525354, hsSteeple: 2319999153, oval: 1007460956, oval1000: 4215839006, t10000: 2365896083,
  r4x400: 2948287362, r4x800: 2369099139, dmr: 844039180, two: 3839353091,
};

/** what the feed says in all of them */ const WORDS = 2684109253;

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
  assert.equal(now, '2: 198564220', 'The numbers above changed: raise ENGINE in js/sim/engine.js by one, then put this line right.');
});
