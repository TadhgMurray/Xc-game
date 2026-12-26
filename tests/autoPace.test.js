// Auto pace gets the player home: it never blows up on a hilly course, on its own or handed a nearly empty tank.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { raceDistance, courseById } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField } = await import('../js/game/fields.js');

/** One race. @param {string} id @param {number} seed @param {(r: any) => void} drive the player's controls, each step */
function run(id, seed, drive) {
  const course = courseById(id), f = makeField(new RNG(seed), { divKey: 'proM', nTeams: 2, level: 60 });
  const me = f.entrants[(seed * 7) % f.entrants.length].ath.id;
  const race = new Race({ course, divKey: 'proM', distance: raceDistance(course, 'proM'), entrants: f.entrants, teams: f.teams, seed, playerIds: [me], weather: true });
  const p = race.player;
  while (!p.done && race.t < 5000) { if (p.s > 150) drive(p); race.step(0.1); }
  return p;
}

test('on auto pace the player never blows up on a hilly course', () => {
  for (const id of ['holyrood', 'parliament', 'mtsac']) for (let seed = 1; seed <= 4; seed++) {
    const p = run(id, seed, (r) => { r.ctrl.touched = true; r.ctrl.auto = true; });
    assert.ok(p.done && !p.bonks, `${id} ${seed}: blew up ${p.bonks ?? 0} times`);
  }
});

test('handed a nearly empty tank, auto pace nurses it home', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const p = run('mtsac', seed, (r) => {
      const c = r.ctrl;
      if (c.auto) return;
      c.touched = c.dialSet = true; c.effort = 1.12;
      if (r.w < r.ph.dprime * 0.12) c.auto = true;
    });
    assert.ok(p.done && p.ctrl.auto && !p.bonks, `seed ${seed}: blew up`);
  }
});

test('a climb being attacked is over once auto pace takes the race', () => {
  const p = run('mtsac', 1, (r) => { if (!r.ctrl.auto) r.hillAtk = { to: 1e9, k: 1.06 }; r.ctrl.touched = r.ctrl.auto = true; });
  assert.equal(p.hillAtk, null);
});
