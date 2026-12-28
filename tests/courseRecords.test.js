// The course's real record as a ghost (js/data/courseRecords.js, js/game/ghost.js): only over its own course and distance, in its own
// time, and paced by the ground.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = /** @type {any} */ ({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } });
const { COURSE_RECORDS, recordFor, recordText } = await import('../js/data/courseRecords.js');
const { courseById, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js'), { makeField } = await import('../js/game/fields.js'), { RNG } = await import('../js/util.js');
const { readFileSync } = await import('node:fs');
const G = await import('../js/game/ghost.js');

const raceOn = (id, div, D) => {
  const f = makeField(new RNG(3), { divKey: div, nTeams: 2 });
  return new Race({ course: courseById(id), divKey: div, distance: D, entrants: f.entrants, teams: f.teams, playerIds: [f.entrants[0].ath.id], seed: 4 });
};

test('every record is on a course in the game, over a distance raced there, with its source written down', () => {
  const doc = readFileSync(new URL('../docs/course-records.md', import.meta.url), 'utf8');
  let n = 0;
  for (const [id, list] of Object.entries(COURSE_RECORDS)) for (const r of list) {
    assert.ok(courseById(id), id); assert.ok(r.t / (r.D / 1000) > 150 && r.t / (r.D / 1000) < 215, `${id} ${recordText(r)}: ${r.t / (r.D / 1000)} s a km`);
    assert.ok(doc.includes(`| ${r.who} | ${r.year} |`), `${r.who} is not in the docs`); n++;
  }
  assert.equal(doc.split('\n').filter((l) => /^\| [A-Z].*\d:\d\d/.test(l) || /\| \d+:\d\d(\.\d+)? \|/.test(l)).length, n, 'the docs list another number of them');
});

test('a record is raced only over its own distance and in its own kind of race', () => {
  assert.equal(recordFor('vcp', 'hsB', 4023)?.t, 715.4);
  assert.equal(recordFor('vcp', 'hsB', 5000), null); assert.equal(recordFor('vcp', 'colM', 4023), null); assert.equal(recordFor('vcp', 'hsG', 4023)?.who, 'Katelyn Tuohy');
  assert.equal(recordFor('ganscreek', 'proW', 6000)?.who, 'Doris Lemngole'); assert.equal(recordFor('hershey', 'hsB', 5000), null);
  assert.equal(G.recordRun(raceOn('hershey', 'hsB', 5000)), null);
});

test('the ghost of it finishes in the record to the hundredth, slower up the hills than down', () => {
  for (const [id, div] of [['mtsac', 'hsB'], ['vcp', 'hsG'], ['lavern', 'colM']]) {
    const race = raceOn(id, div, id === 'lavern' ? 10000 : raceDistance(courseById(id), div)), run = G.recordRun(race);
    assert.ok(run, id);
    assert.equal(run.t.length, G.N); assert.ok(Math.abs(run.t.reduce((a, b) => a + b, 0) - run.T * 100) < 1.01, id);
    const g = new G.Ghost(race, run), step = run.D / G.N, up = [], down = [];
    assert.equal(g.r.says, 'RECORD');
    for (let k = 6; k < 88; k++) { const d = race.track.elevAt((k + 1) * step) - race.track.elevAt(k * step); if (d > step * 0.04) up.push(run.t[k]); if (d < -step * 0.04) down.push(run.t[k]); }
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    if (up.length && down.length) assert.ok(mean(up) > mean(down) * 1.08, `${id}: ${mean(up)} ${mean(down)}`);
    assert.ok(Math.max(...run.t) < Math.min(...run.t) * 1.9, `${id}: from ${Math.min(...run.t)} to ${Math.max(...run.t)}`);
    g.to(run.T - 0.5); assert.ok(!g.done && g.r.s > run.D - 6); g.to(run.T); assert.ok(g.done);
  }
});

test('its words: on the console, on the results, and in the setting', () => {
  const race = raceOn('vcp', 'hsB', 4023), run = G.recordRun(race), g = new G.Ghost(race, run);
  assert.match(g.text(0), /^Record beside you$/);
  assert.equal(G.ghostLine(run, run.T - 2).t, 'Faster than the course record by 2.0 s: 11:55.4, Edward Cheserek, 2011.');
  assert.match(G.ghostLine(run, run.T + 61).t, /^Behind the course record by 1:01/);
  G.setGhost('record'); assert.equal(G.ghostSet(), 'record'); assert.equal(G.ghostOn(), true);
  mem.set('harrier.ghost', '"nonsense"'); assert.equal(G.ghostSet(), 'off');
});
