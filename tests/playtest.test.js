// Faults found by playing the game in a browser (menus, races, a season), one test each.
import test from 'node:test';
import assert from 'node:assert/strict';

const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Track } = await import('../js/sim/track.js');
const { commentary } = await import('../js/sim/commentary.js');
const { buildMpRace } = await import('../js/ui/quickMulti.js');

const HUM = [{ pid: 'pa', name: 'Ana Ortiz', kit: 'red', level: 'star', str: 'allround' }];
const race = () => buildMpRace({ kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 99 }, HUM);

test('the next stretch on the sign is never the one you are on', () => {
  for (const c of COURSES) for (const div of ['hsB', 'proM']) {
    const t = new Track(c, raceDistance(c, div));
    for (let s = 0; s < t.D; s += 20) assert.notEqual(t.nextSection(s)?.name, t.sectionAt(s).name, `${c.id} ${div} at ${s} m`);
  }
});

test('who goes with your move reads as a list', () => {
  const said = (n) => {
    const R = race(), P = R.humans[0], from = R.events.length;
    R.t = 30;
    R.moveLogs.set(P, { t: 20, yes: R.runners.filter((r) => r !== P).slice(0, n), no: 0 });
    commentary(R);
    return R.events.slice(from).map((e) => e.text).find((x) => /with you/.test(x));
  };
  assert.match(said(1), /^[^,]+ goes with you\.$/);
  assert.match(said(2), /^[^,]+ and [^,]+ go with you\.$/);
  assert.match(said(5), /^[^,]+, [^,]+ and 3 more go with you\.$/);
});

test('a 5000 opens with 200 m, which is never called a lap', async () => {
  const { raceReport } = await import('../js/ui/results.js');
  const R = buildMpRace({ kind: 'track', place: 'hayward', div: 'proM', ev: 5000, field: 'inv', weather: 'live', seed: 7 }, HUM);
  assert.equal(R.splitAt[0], 200, 'the first split is half a lap');
  R.simulateToEnd(0.6);
  const you = raceReport(R, null).find((x) => /Laps/.test(x)) ?? '', P = R.humans[0];
  assert.match(you, / at 200 m/);
  assert.equal(Number(/Laps ([\d.]+) to/.exec(you)?.[1]), Number((P.splits[1] - P.splits[0]).toFixed(1)), you);
  assert.ok(!R.events.some((e) => /^200 m:.* lap\.$/.test(e.text)));
});

test('the kick is not offered while you are blown up, and is once your legs are back', async () => {
  const { nextMoment } = await import('../js/sim/moments.js');
  const R = race(), P = R.humans[0];
  Object.assign(P.ctrl, { auto: false, follow: false });
  P.s = R.D - 150; P.moment = null; P.bonk = true;
  nextMoment(R, P);
  assert.equal(P.moment, null);
  P.bonk = false; nextMoment(R, P);
  assert.equal(P.moment?.k, 'kick');
  P.bonk = true; nextMoment(R, P);
  assert.equal(P.moment, null, 'an offer already up goes too');
});

test('a cross country distance is in miles only where the course was laid out in them', async () => {
  const { xcDist } = await import('../js/data/courses.js');
  assert.deepEqual([4023, 4748, 5000, 10010, 5970].map(xcDist), ['2.5 mi', '2.95 mi', '5K', '10.01 km', '5.97 km']);
});

test('out on your own in front, the splits say how far clear you are', () => {
  const R = race(), P = R.humans[0];
  for (let i = 0; i < 9000 && !P.done; i++) { P.ctrl.surge = true; P.w = P.ph.dprime; R.step(0.1); }
  const said = R.events.map((e) => e.text ?? e.msg ?? '').filter((t) => /you're 1st/.test(t));
  assert.ok(said.length > 1, 'you led');
  assert.match(said.at(-1), /you're 1st, [\d.]+ s clear\./);
});
