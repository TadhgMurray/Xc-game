// More than two events at a meet, the times big meets ask for another one, and what the clock takes (js/game/track.js, meetClock.js).
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } });
const K = await import('../js/game/career.js'), T = await import('../js/game/track.js'), D = await import('../js/game/manager.js'), TM = await import('../js/game/managerTrack.js');
const { HS_TEAMS } = await import('../js/data/names.js');

const runner = (evs) => { const c = K.newCareer({ first: 'A', last: 'B', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 5 }); c.wi = c.sched.length; T.startTrack(c, evs); return c; };
const at = (c, key) => { c.wi = c.sched.findIndex((e) => e.meet?.key === key); c.ath.injury = 0; c.weekInjured = false; return c.sched[c.wi].meet; };

test('three events at a local meet, in the order they are run, each slower than fresh', () => {
  const c = runner([800, 1600, 3200]), m = at(c, 'tinvite');
  assert.deepEqual(T.trackEntry(c, m).events, [1600, 800, 3200]);
  const p = T.plan(c, m);
  assert.equal(p[0].cost, 0); assert.ok(p[1].cost > 0.008 && p[2].cost > p[1].cost, JSON.stringify(p));
  T.beginMeet(c, m);
  const form = [];
  for (let ev; (ev = T.nextEvent(c, m)) != null;) { const r = T.buildTrackRace(c, m, ev); form.push(c.raceForm.f); if (r.player?.ctrl) r.player.ctrl.auto = true; r.simulateToEnd(0.8); T.recordTrackRace(c, r, m, ev); }
  assert.equal(form.length, 3); assert.ok(form[1] < form[0] && form[2] < form[0]);
  T.finishTrackMeet(c, m);
  assert.equal(c.results[`${c.season}:tinvite`].events.length, 3);
});
test('high school stops at four events, and picks are kept', () => {
  const c = runner([800, 1600, 3200, 5000, 2001]);
  assert.equal(T.seasonEvents(c).length, 4);
  assert.deepEqual(JSON.parse(JSON.stringify(c)).track.events, T.seasonEvents(c));
});
test('a big invitational takes your first event, and another if you have the time', () => {
  const c = runner([1600, 800]), m = at(c, 'tarcadia');
  assert.deepEqual(T.trackEntry(c, m).events, [1600]);
  assert.deepEqual(T.shortOf(c, m).map((x) => x.ev), [800]);
  c.history.push({ s: c.season, tier: 'hs', year: 1, week: 3, meet: 'x', key: 'topen', course: 'drake', dist: 800, event: 800, track: true, place: 1, time: T.entryTime(c, m, 800) - 0.1, of: 8 });
  assert.deepEqual(T.trackEntry(c, m).events, [1600, 800]);
  assert.deepEqual(T.shortOf(c, m), []);
});
test('a coach can enter a runner in three, and sees the clock', () => {
  const d = D.newDynasty({ tier: 'hs', sex: 'M', region: 'Northeast', team: HS_TEAMS.Northeast[0], build: 'contender', coach: 'Sam Reed' });
  d.wi = d.sched.length; TM.startPart(d, 'outdoor'); d.wi = d.sched.findIndex((e) => e.meet?.key === 'tinvite');
  const m = d.sched[d.wi].meet, a = [...d.roster].sort((x, y) => y.a.end - x.a.end)[0]; for (const x of d.roster) x.injury = 0;
  for (const x of d.roster) TM.setEvents(d, x, [x === a ? 1600 : 800]);
  TM.toggleEvent(d, a, 3200); TM.toggleEvent(d, a, 800);
  assert.equal(TM.eventsOf(d, a).length, 3);
  const day = TM.runnerDay(d, m, TM.meetEntries(d, m), a.id);
  assert.ok(day.length >= 2 && day[1].cost > 0 && day[1].gap > 0);
});
