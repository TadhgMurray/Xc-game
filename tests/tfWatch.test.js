// A coach's events watched at the meet (js/game/tfWatch.js): what is seen is what was recorded.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const C = await import('../js/game/tfCoach.js'), W = await import('../js/game/tfWatch.js');
const { runSprintOut } = await import('../js/sim/sprintRace.js'), { isField } = await import('../js/data/events.js');
const { programById, programTeam } = await import('../js/game/programs.js'), { schoolsIn } = await import('../js/game/homeState.js');
const { planOf, runOn } = await import('../js/field/again.js'), { Long, Triple } = await import('../js/field/runway.js'), { High, Vault } = await import('../js/field/over.js'), { Ring, Spear } = await import('../js/field/ring.js');
const s0 = schoolsIn('PA')[0], hsTeam = { id: s0.id, name: s0.name, short: s0.short, colors: s0.colors, region: s0.region };
const make = (tier, sex) => (tier === 'hs' ? C.newJob({ job: 'head', tier, sex, region: s0.region, state: 'PA', team: hsTeam, coach: 'Coach Reyes', seed: 5 })
  : C.newJob({ job: 'head', tier, sex, region: programById('cMICH').region, team: programTeam(programById('cMICH'), sex), coach: 'Coach Reyes', seed: 5 }));

for (const [tier, sex] of [['hs', 'M'], ['college', 'F']]) test(`${tier}: a year of meets seen as they were recorded`, () => {
  const d = make(tier, sex), seen = new Set(), ran = {};
  do {
    for (; d.wi < d.sched.length; C.nextWeek(d)) {
      C.train(d);
      const meet = C.meetNow(d);
      if (!meet) continue;
      const m = C.runMeet(d), L = W.program(d, meet, m.kept, m.result.rows, m.entries);
      assert.ok(L.every((x, i) => !i || x.at >= L[i - 1].at), 'in order');
      for (const { ev, kept, rows } of L) {
        if (!kept) continue;
        seen.add(ev);
        const who = W.peopleIn(d, kept), as = W.seenAs(ev);
        for (const r of rows) { const x = kept.f.rows.find((y) => who[y.i].ath.id === r.id); assert.equal(x.place, r.place); assert.equal(x.time ?? x.mark, r.time ?? r.mark); }
        if (as === 'multi') { assert.deepEqual(W.standing(kept, W.partsToSee(kept)), kept.f.rows); continue; }
        if (as === 'race') {
          if ((ran[ev] = (ran[ev] ?? 0) + 1) > 1) continue;
          for (const h of W.heatsOf(kept, who)) {
            const race = W.longRaceOf(d, meet, kept, who, h);
            for (let i = 0; i < 60000 && !race.done; i++) race.step(0.1);
            assert.ok(race.done, `${ev} ended`);
            const res = race.results();
            h.rows.forEach((r, i) => { assert.ok(Math.abs(res[i].r.time - r.time) < 0.001, `${ev} ${h.name} ${i + 1}`); assert.equal(res[i].r.place, i + 1); });
          }
          continue;
        }
        if (isField(ev)) { const F = W.againOf(kept); while (F.work()); assert.deepEqual(F.result().rows, kept.f.rows); continue; }
        for (const h of W.heatsOf(kept, who)) {
          const race = runSprintOut(W.raceOf(d, meet, kept, who, h)), got = new Map(race.rows().map((r) => [race.ids[r.i], r.time]));
          for (const r of h.rows) if (r.time != null) assert.equal(got.get(r.i), r.time, `${ev} ${h.name}`);
        }
      }
    }
  } while (C.startPart(d));
  assert.ok(['4x100', '4x400', 800].every((e) => seen.has(e)) && seen.size >= 16, `${seen.size} events seen`);
});

test('a try seen again comes to what it came to', () => {
  const quiet = new Proxy({}, { get: () => () => {} }), look = { skin: '#aa8866', hair: '#221100', shoe: '#ffffff' };
  const GOOD = { long: [Long, 7], triple: [Triple, 14.5], high: [High, 2.05], vault: [Vault, 4.8], shot: [Ring, 15.2], discus: [Ring, 48], hammer: [Ring, 55], weight: [Ring, 17], javelin: [Spear, 60] };
  for (const [ev, [Act, M]] of Object.entries(GOOD)) for (const good of [true, false]) for (let n = 0; n < 6; n++) {
    const plan = planOf(ev, { good, mark: M * 0.97 }, { M, rnd: Math.random }), up = ev === 'high' || ev === 'vault';
    const act = new Act({ ev, me: { look, M }, push: 1, form: 1, noise: quiet, again: plan, ...(up ? { bar: M * 0.97 } : {}) });
    let t = 0;
    for (; !act.over && t < 40; t += 1 / 60) runOn(act, plan, 1 / 60);
    assert.ok(act.over && act.result, `${ev} ended (${act.phase})`);
    assert.equal(up ? act.result.clear : act.result.foul === null, good, ev);
    if (good) assert.ok(Math.abs(act.result.mark - M * 0.97) < 1e-9, ev);
    assert.ok(t < 16, `${ev} took ${t} s`);
  }
});
