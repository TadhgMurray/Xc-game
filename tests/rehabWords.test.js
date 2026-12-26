// The words around an injury: the weeks left follow the rehab plan you picked, and a meet you
// miss is listed under an event it holds. Run: node tests/rehabWords.test.js
globalThis.localStorage ??= /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } });
import test from 'node:test';
import assert from 'node:assert/strict';
import { has, weeksOut } from '../js/game/training.js';
import * as K from '../js/game/career.js';
import * as T from '../js/game/track.js';
import { bodyPeek, rehabCard } from '../js/ui/careerPanels.js';
import { HS_TEAMS } from '../js/data/names.js';

const make = () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed: 5 });

test('the weeks to go are the plan\'s you picked, in every place', () => {
  const c = make();
  c.ath.injury = 3; c.ath.body.inj = /** @type {any} */ ({ id: 'x', type: 'shin', site: 'shin', side: 'left', left: 3, total: 3, done: 0, plan: 'rest', chosen: false, s: 1 });
  assert.equal(weeksOut(c.ath), 3);
  K.setRehab(c, 'cross');
  assert.equal(weeksOut(c.ath), 5);
  assert.match(bodyPeek(c).peek, /5 weeks to go/);
  const card = rehabCard(c);
  assert.match(card, /5 weeks to go/); assert.match(card, /Back in 5 weeks/); assert.match(card, /5 wk</);
  assert.equal(has('shin'), 'have'); assert.equal(has('achilles'), 'has');
  assert.equal(K.returnEarly(c), 3, 'what an early return costs is as it was');
  assert.equal(c.ath.body.back?.said, 5);
});

test('a pro who misses Zurich hurt is down for the 5000 there, not the 10,000 it doesn\'t hold', () => {
  const c = make(); c.season = 8; K.turnPro(c); c.wi = c.sched.length; c.phase = null;
  assert.ok(T.startTrack(c, [10000]));
  const seen = [];
  for (; c.wi < c.sched.length; c.wi++) {
    const m = K.meetOf(K.current(c)); if (!m) continue;
    c.ath.injury = 3; c.weekInjured = true;
    T.finishTrackMeet(c, m); const h = /** @type {any} */ (c.history[c.history.length - 1]);
    assert.equal(h.why, 'injured'); assert.ok(T.meetEvents(m, 'M').includes(h.event), `${m.name}: ${h.event}`); seen.push(h.event);
  }
  assert.ok(seen.includes(10000) && seen.includes(5000), String(seen));
});
