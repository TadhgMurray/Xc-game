// A run written down and run again comes out the same, and a doctored one doesn't pass (js/game/runLog.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { kinds } from './raceKinds.mjs';
import { RunRecorder, noteRace, raceFrom, rerun, okRace, okLog, whole, stepsIn, TICK } from '../js/game/runLog.js';
import { answerMoment } from '../js/sim/moments.js';
import { callPack } from '../js/sim/packCall.js';
import { takeDial } from '../js/sim/race.js';
import { RNG } from '../js/util.js';
import { HS_TEAMS } from '../js/data/names.js';
import * as K from '../js/game/career.js';

const copy = (x) => JSON.parse(JSON.stringify(x));
/** Run a race as the race view does: frames of all lengths, and someone at the controls. */
function play(race, seed, speed = 2) {
  race.moments = !race.steeple;
  const rng = new RNG(seed), rec = new RunRecorder(race), k = { over: 0 }, P = race.player, c = P.ctrl;
  c.steerAssist = seed % 2 === 0; c.auto = seed % 3 === 0;
  for (let i = 0; !P.done && i < 2e5; i++) {
    if (rng.chance(0.004)) { takeDial(race, P); c.effort = Math.max(0.7, Math.min(1.4, c.effort + rng.range(-0.03, 0.03))); }
    if (rng.chance(0.003)) { c.steer = rng.pick([-1, 0, 1]); if (!c.steer) P.lt = P.l; }
    if (rng.chance(0.002)) { c.follow = !c.follow; c.auto = false; P.cover = null; P.hillAtk = null; }
    if (rng.chance(0.001)) c.surge = true; else if (c.surge && rng.chance(0.05)) c.surge = false;
    if (rng.chance(0.01)) c.letgo = !c.letgo;
    if (rng.chance(0.02)) c.jump = true;
    if (P.moment && rng.chance(0.02)) { const yes = rng.chance(0.7); rec.act(yes ? 'y' : 'n', () => answerMoment(race, P, yes)); }
    if (rng.chance(0.002)) rec.act('up', () => callPack(race, P, 'up'));
    if (race.D - P.s < 5) c.dip = true;
    const n = whole(rng.range(0.012, 0.022) * speed, k), m = stepsIn(n);
    rec.before(n);
    for (let j = 0; j < m && !race.done; j++) race.step(n / TICK / m);
    rec.after();
  }
  return rec;
}
const fits = (rec) => {
  assert.ok(rec.log, 'home');
  const o = copy(rec.note), l = copy(rec.log);
  assert.ok(okRace(o), 'a race the game makes'); assert.ok(okLog(l), 'a run as the game has them');
  assert.equal(rerun(raceFrom(o, !!l.q), l), rec.P.time);
  return { o, l };
};
const all = await kinds();
for (const [k, sp] of [['mtsac210', 4], ['dual', 2], ['moments', 2], ['t800', 1], ['mile', 2], ['steeple', 2], ['hsSteeple', 2], ['oval', 4], ['t10000', 16], ['pro', 32]]) test(`${k} at ${sp}x, run again`, () => {
  for (const seed of [3, 4]) fits(play(all[k](seed), seed, sp));
});
test('a career race, form and warm-up and all, run again', () => {
  let n = 0;
  {
    const c = K.newCareer({ first: 'Riley', last: 'Shaw', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 5 });
    for (let i = 0; i < 20 && n < 3; i++) {
      const e = K.current(c), meet = K.meetSkipped(c, e) ? null : K.meetOf(e);
      K.advanceWeek(c);
      if (meet) { const race = K.buildMeet(c, meet); if (race.player) { race.player.csPen = -0.004; fits(play(race, i + 1, 8)); n++; } }
      K.nextWeek(c);
    }
  }
  assert.ok(n > 0, 'raced some');
});
test('what is not the run it says', () => {
  const { o, l } = fits(play(all.dual(3), 3, 8)), t = (o2, l2) => (okRace(o2) && okLog(l2) ? rerun(raceFrom(o2, !!l2.q), l2) : null);
  const no = (f) => { const x = copy({ o, l }); f(x); assert.notEqual(t(x.o, x.l), l.t); };
  no((x) => { x.o.R[x.o.me][2][0] += 1; });
  no((x) => { x.o.R[x.o.me][2][0] = 140; });
  no((x) => { x.o.R[x.o.me][1] = -0.4; });
  no((x) => { x.l.did = []; });
  no((x) => { x.l.steps = x.l.steps.slice(0, 200); });
  no((x) => { x.o.seed++; });
  for (const bad of [null, {}, { ...o, c: '__proto__' }, { ...o, div: 'x' }, { ...o, R: [] }, { ...o, seed: 'x' }]) assert.ok(!okRace(bad));
  for (const bad of [null, {}, { ...l, e: undefined }, { ...l, did: [[0, 99, 1]] }, { ...l, did: [[0, 1, 9]] }, { ...l, steps: '' }, { ...l, steps: '!!' }]) assert.ok(!okLog(bad));
});
test('races it leaves alone', () => {
  for (const k of ['cuts', 'watched', 'two', 'r4x400']) assert.equal(noteRace(all[k](3)), null);
});
