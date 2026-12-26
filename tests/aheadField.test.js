// The course begun on before a race (js/ui/aheadMeet.js) must be the race's own: its start is as wide as its field needs,
// so each page's guess at who runs, and how far, is held against the race it comes to. The careers are left as they were.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const { startOf } = await import('../js/sim/startWidth.js');
const { Track } = await import('../js/sim/track.js');
const { courseById, raceDistance } = await import('../js/data/courses.js');
const { routed } = await import('../js/sim/route.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const { buildMpRace, fieldSize } = await import('../js/ui/quickMulti.js');
const TC = await import('../js/game/teamCareer.js');
const S = await import('../js/game/mpCareer.js');
const K = await import('../js/game/career.js');

const same = (race, course, D, n, what) => {
  assert.ok(race.course === course, `${what}: the course`); // (not equal(): what it says of two courses that differ takes all the memory there is)
  assert.equal(race.track.D, D, `${what}: the distance`);
  assert.deepEqual(new Track(course, D, { startWidth: startOf(n) }).width, race.track.width, `${what}: the start, for ${n} guessed and ${race.runners.length} there`);
};

test('two or more on one screen, and an online lobby: the guess is the race', () => {
  const who = [{ name: 'A', kit: 'red' }, { name: 'B', kit: 'blue' }, { name: 'C', kit: 'red' }].map((p, i) => ({ pid: 'p' + i, level: 'star', str: 'allround', ...p }));
  for (const [place, div, field] of [['vcp', 'hsB', 'inv'], ['mtsac', 'colW', 'small'], ['lavern', 'proM', 'inv'], ['vcp', 'hsG', 'people']]) {
    const s = { kind: 'xc', place, div, ev: 0, field, weather: 'live', seed: 9 };
    for (const n of [1, 2, 3]) same(buildMpRace(s, who.slice(0, n)), routed(courseById(place), raceDistance(courseById(place), div)), raceDistance(courseById(place), div), fieldSize(s, who.slice(0, n)), `${place} ${div} ${field}, ${n}`);
  }
});

test('a shared career on race day: the guess is the race, and nobody is changed by it', () => {
  for (const mode of ['team', 'rivals']) {
    S.forgetShared();
    const p = (first, i) => ({ first, last: 'Tester', sex: 'F', talent: 'prospect', archetype: 'balanced', tactic: 'pack', school: HS_TEAMS.Southwest[i], prof: 'p' + i, kit: 'red' });
    const g = S.newShared({ mode, region: 'Southwest', seed: 777, players: [p('Ana', 0), p('Bea', mode === 'team' ? 0 : 1)] });
    let raced = 0;
    for (let k = 0; k < 60 && raced < 3; k++) {
      const x = S.turnPlayer(g), c = x.c, e = K.current(c);
      if (S.partners(g, x).length) {
        const grp = S.setReady(g, x);
        if (grp) {
          const was = JSON.stringify(grp.map((y) => y.c)), o = S.sharedSetup(grp, e.meet);
          assert.equal(JSON.stringify(grp.map((y) => y.c)), was);
          for (const y of grp) K.advanceWeek(y.c);
          const race = S.buildShared(grp, e.meet);
          same(race, o.course, o.distance, o.entrants.length, `${mode}, ${e.meet.name}`);
          race.simulateToEnd(0.25); S.recordShared(g, grp, race, e.meet); raced++;
        }
      } else { K.advanceWeek(c); K.nextWeek(c); }
      S.endTurn(g);
    }
    assert.equal(raced, 3);
  }
});

test('a team career on race day: the guess is the race', () => {
  const now = Date.UTC(2026, 0, 5, 9), def = TC.newTeamDef({ code: 'ABC234', name: 'Hill Harriers', region: 'Southwest', school: 2, rule: { kind: 'daily', at: 1200 }, seed: 99, now });
  const T = { code: def.code, uid: 'ua', owner: 'ua', def, c: TC.startCareer(def, { first: 'Ana', last: 'Test', sex: 'F', talent: 'prospect', archetype: 'balanced', tactic: 'pack' }, { uid: 'ua', g: 0, now }), row: null, rows: {} };
  T.row = TC.newRow(T, { now });
  const rows = TC.teamState(T, now).rows;
  let n = 0;
  for (let g = 0; g < 14; g++) {
    const inp = TC.newInputs(def, rows, g, 'hsG'), was = JSON.stringify([def, inp]), race = inp && TC.buildTeamRace(def, inp);
    if (!race) continue;
    const cfg = TC.teamSetup(def, inp).cfg;
    same(race, cfg.course, cfg.distance, cfg.entrants.length, race.meetName); n++;
    assert.equal(JSON.stringify([def, inp]), was);
  }
  assert.ok(n > 3, `${n} meets`);
});
