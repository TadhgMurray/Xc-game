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
