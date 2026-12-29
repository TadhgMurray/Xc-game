// Scratches: who gets in when someone ahead doesn't run, and scratching yourself or a runner of yours.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/game/scratches.js';
import * as K from '../js/game/career.js';
import * as T from '../js/game/track.js';
import * as TM from '../js/game/managerTrack.js';
import * as D from '../js/game/manager.js';
import { HS_TEAMS } from '../js/data/names.js';

/** the first season whose meet has this many scratches @param {string} key @param {number} ev @param {number} n */
const season = (key, ev, n) => { for (let s = 1; s < 500; s++) if (S.outOf({ seed: 5, season: s }, key, ev) === n) return s; throw new Error('none'); };
function runner() {
  const c = K.newCareer({ sex: 'M', talent: 'prospect', archetype: 'balanced', tactic: 'pack', region: 'Northeast', school: HS_TEAMS.Northeast[0], seed: 5 });
  c.wi = c.sched.length;
  T.startTrack(c, [1600, 3200]);
  return c;
}
/** to the week of a meet @param {K.Career} c @param {(m: any) => boolean} want */
const goTo = (c, want) => { c.wi = c.sched.findIndex((e) => e.type === 'meet' && want(e.meet)); return /** @type {any} */ (c.sched[c.wi]).meet; };

test('about a fifth of qualifying places lose someone, and the NCAA final never fills one', () => {
  let one = 0;
  for (let s = 0; s < 2000; s++) { one += Number(S.outOf({ seed: s, season: 1 }, 'tsect', 1600) > 0); assert.equal(S.outOf({ seed: s, season: 1 }, 'tregional', 1500), 0); }
  assert.ok(one > 320 && one < 480, String(one));
});

test('the next finisher moves up, and only the next', () => {
  const s = season('tsect', 1600, 1), c = { seed: 5, season: s }, m = { key: 'tsect' }, q = { top: 4 };
  assert.equal(S.movesUp(c, m, q, 1600, { place: 5, time: 300 }), true);
  assert.equal(S.movesUp(c, m, q, 1600, { place: 6, time: 300 }), false);
  assert.equal(S.movesUp(c, m, q, 1600, { place: 4, time: 300 }), false, 'through already');
  assert.equal(S.movesUp(c, m, { top: 4, min: { 1600: 285 } }, 1600, { place: 5, time: 300 }), false, 'a state with a slowest time keeps it');
  assert.equal(S.movesUp({ seed: 5, season: season('tsect', 1600, 0) }, m, q, 1600, { place: 5, time: 300 }), false);
  assert.ok(S.alternate(q, 1600, 5) && !S.alternate(q, 1600, 6));
});

test('a runner one place out gets in at the end of the meet, and is told', () => {
  const c = runner(), meet = goTo(c, (m) => !!m.qualify && !m.national), ev = 1600, top = typeof meet.qualify.top === 'object' ? meet.qualify.top[ev] : meet.qualify.top;
  const at = (/** @type {number} */ n) => {
    c.seed = 5; while (S.outOf(c, meet.key, ev) !== n) c.seed++;
    T.beginMeet(c, meet); const cur = T.meetInProgress(c, meet); assert.ok(cur);
    for (const e of cur.events) cur.done[e] = /** @type {any} */ ({ place: e === ev ? top + 1 : 30, of: 40, time: 999 });
    return T.finishTrackMeet(c, meet).lines.join(' ');
  };
  assert.match(at(1), /A runner ahead of you scratched, so you're through/); assert.ok(c.qual[`${meet.key}:${ev}`]);
  assert.match(at(0), /first alternate, but nobody scratched/); assert.ok(!c.qual[`${meet.key}:${ev}`]);
});

test('you can scratch from one race of a double, or both, and go back in before the meet', () => {
  const c = runner(), meet = goTo(c, () => true);
  const evs = T.entered(c, meet).map((x) => x.ev);
  assert.deepEqual(evs, [1600, 3200]);
  assert.ok(T.scratch(c, meet, 3200, true)); assert.deepEqual(/** @type {any} */ (T.trackEntry(c, meet)).events, [1600]);
  T.scratch(c, meet, 1600, true); assert.equal(/** @type {any} */ (T.trackEntry(c, meet)).why, 'scratched');
  T.scratch(c, meet, 1600, false); T.scratch(c, meet, 3200, false); assert.equal(/** @type {any} */ (T.trackEntry(c, meet)).events.length, 2);
  T.beginMeet(c, meet); assert.ok(T.scratch(c, meet, 3200, true)); assert.ok(!T.meetInProgress(c, meet)?.events.includes(3200));
  assert.equal(T.scratch(c, meet, 3200, false), false, 'not back in once it has begun');
  T.finishTrackMeet(c, meet); c.wi++;
  const next = goTo(c, (m) => m !== meet); assert.ok(T.entered(c, next).every((x) => !x.out), 'only this week');
});

test('a list goes a few places deeper than it says, the same for everyone on a team', () => {
  let sum = 0;
  for (let s = 0; s < 400; s++) { const n = S.notEntered({ seed: s, season: 1 }, 'tlist', 1500, 48); assert.ok(n >= 0 && n <= 8); sum += n; }
  assert.ok(sum / 400 > 3 && sum / 400 < 5);
});

test('a coach who scratches a runner gives the place to the next one', () => {
  const d = D.newDynasty({ tier: 'hs', sex: 'M', region: 'Northeast', team: HS_TEAMS.Northeast[0], build: 'contender', coach: 'Sam Reed' });
  TM.startPart(d, 'outdoor'); d.wi = d.sched.findIndex((e) => e.type === 'meet');
  const meet = /** @type {any} */ (d.sched[d.wi]).meet, r = TM.meetEntries(d, meet).races.find((x) => !x.relay && x.ids.length === 3 && Number(x.ev) > 1000);
  assert.ok(r); const id = r.ids[0], ev = Number(r.ev);
  TM.toggleScratch(d, id, ev);
  const now = TM.meetEntries(d, meet).races.find((x) => x.k === r.k);
  assert.ok(now && !now.ids.includes(id)); assert.equal(now.ids.slice(0, 2).join(), r.ids.slice(1).join());
  assert.ok(TM.scratched(d, id, ev)); TM.toggleScratch(d, id, ev);
  assert.deepEqual(TM.meetEntries(d, meet).races.find((x) => x.k === r.k)?.ids, r.ids);
});
