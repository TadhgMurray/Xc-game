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
  shelby210: 2405973003, mtsac210: 1117852428, vcp154: 1200563411, crystal84: 2046736937, dual: 658873570, pro: 3272278784,
  watched: 1741027322, moments: 2827653765, cuts: 2978125273, cutsTrack: 3531957659, t800: 1052840831, t1500: 4112917787,
  mile: 1941519363, steeple: 339259719, hsSteeple: 2091897703, oval: 2961289980, oval1000: 899176598, t10000: 2874933235,
  r4x400: 1765904284, r4x800: 3339167334, dmr: 2604642634, two: 1244279523,
};

/** what the feed says in all of them */ const WORDS = 760818069;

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
  assert.equal(now, '3: 1986569682', 'The numbers above changed: raise ENGINE in js/sim/engine.js by one, then put this line right.');
});
