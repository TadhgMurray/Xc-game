// What three whole careers showed: the coach's recovery weeks, contracts from the track, times for the Diamond League, small conferences, old teammates.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/game/workouts.js';
import * as K from '../js/game/career.js';
import * as T from '../js/game/track.js';
import * as D from '../js/game/diamond.js';
import * as PL from '../js/game/proLife.js';
import { PROGRAMS, confIn } from '../js/game/programs.js';
import { trackEndHtml } from '../js/ui/proLife.js';
import { RNG } from '../js/util.js';
import { HS_TEAMS } from '../js/data/names.js';

/** a pro whose summer is about to start @param {'M' | 'F'} [sex] */
function pro(sex = 'M') {
  const c = K.newCareer({ sex, talent: 'prospect', archetype: 'balanced', tactic: 'pack', region: 'Northeast', school: HS_TEAMS.Northeast[0], seed: 77 });
  Object.assign(c, { tier: 'pro', season: 9, year: 1, phase: null, part: 'xc', history: [], trophies: [], sched: [], qual: {} });
  const x = K.migrateCareer(JSON.parse(JSON.stringify(c)));
  x.wi = x.sched.length;
  return x;
}
/** @param {K.Career} c @param {object} o */
const ran = (c, o) => c.history.push(/** @type {any} */ ({ s: c.season, tier: 'pro', track: true, place: 5, of: 14, week: 2, meet: 'Payton Jordan Invitational', key: 'tpj', ...o }));
/** @param {K.Career} c */
const keys = (c) => c.sched.flatMap((e) => (e.type === 'meet' ? [e.meet.key] : []));

test('the plan is built on the biggest of the last three weeks, and a recovery week is three quarters of it', () => {
  const M = { min: 30, max: 110 }, a = { miHist: [60, 48, 48] };
  assert.equal(W.rampTo(a, 65, M), 65, 'two race weeks don\'t pull the next one down');
  assert.equal(W.easeTo(a, 50, M), 45);
  assert.equal(W.easeTo({ miHist: [40, 40, 40] }, 50, M), 30, 'easier than what you have been running, not than what was planned');
  assert.equal(W.easeTo({ miHist: [] }, 50, M), 50);
  assert.equal(W.rampTo({ miHist: [40, 40, 40] }, 65, M), 45);
});

test('without the time a pro\'s summer has smaller meets in it, and a time puts the Diamond League back', () => {
  const c = pro();
  assert.ok(T.startTrack(c, [1500]));
  assert.deepEqual(keys(c), ['tpj', 'tfest', 'tportland', 'tusa', 'tsunset', 'tmiler']);
  assert.match(T.needLine(c, null), /^The Diamond League takes 3:36\.00 in the 1500 m, this season or last\. You have no time yet\.$/);
  c.wi = 1; ran(c, { event: 1500, time: 215.4 });
  assert.match(D.setSummer(c, 2), /^That gets you into the Diamond League\. The Prefontaine Classic is next, week 4\.$/);
  assert.deepEqual(keys(c), ['tpj', 'tpre', 'tbislett', 'tnyc', 'tusa', 'tmonaco', 'tzurich']);
  assert.equal(T.needLine(c, null), '');
  assert.equal(D.setSummer(c, 3), '', 'said once');
  // two seasons on it's an old time; and the US team is asked whatever it has run
  c.season += 2; T.ensureTrack(c).dl = c.season; D.setSummer(c, 0); assert.ok(keys(c).includes('tfest'));
  c.qual['tusa:1500'] = true; D.setSummer(c, 9); assert.ok(keys(c).includes('tmonaco') && keys(c).includes('tzurich'));
});

test('a 5000 runner isn\'t sent to a mile, and shared or coached careers keep the summer they had', () => {
  const c = pro('F'); T.startTrack(c, [5000]);
  assert.deepEqual(keys(c), ['tpj', 'tfest', 'tportland', 'tusa', 'tsunset']);
  assert.equal(c.sched[c.sched.length - 1].type, 'meet', 'no training weeks after the last of them');
  const x = pro(); x.coached = true; T.startTrack(x, [5000]); assert.ok(keys(x).includes('tpre'));
});

test('a US team or a podium on the track brings a contract, once, and no more than a good winter does', () => {
  const at = (/** @type {number} */ lvl, /** @type {number} */ end) => {
    const c = pro(); T.startTrack(c, [1500]);
    c.pro = /** @type {any} */ ({ s: c.season, lvl, saved: 0, picks: {}, buy: [], med: 0, set: true, end: { met: end > lvl, how: 'x', lvl: end, pick: 'go', prizes: [], left: 0 } });
    return c;
  };
  const a = at(0, 0); ran(a, { key: 'tbislett', meet: 'Bislett Games', event: 1500, time: 212, place: 3 }); K.endPart(a);
  assert.equal(a.pro?.end?.lvl, 1); assert.match(trackEndHtml(a), /3rd in the 1500 m at the Bislett Games.*counts the same.*clubs want you/s);
  const b = at(2, 1); b.trophies.push(/** @type {any} */ ({ s: b.season, tier: 'pro', track: true, title: 'US Championships', place: 1, label: 'US team, the 1500 m' })); K.endPart(b);
  assert.equal(b.pro?.end?.lvl, 3); assert.match(String(b.pro?.end?.track), /^You made the US team in the /);
  const c = at(1, 2); ran(c, { key: 'tpre', meet: 'Prefontaine Classic', event: 1500, time: 212, place: 1 }); K.endPart(c); K.endPart(c);
  assert.equal(c.pro?.end?.lvl, 2);
  const d = at(1, 0); ran(d, { key: 'tpre', event: 1500, time: 214, place: 4 }); ran(d, { place: 1, event: 1500, time: 214 }); K.endPart(d);
  assert.equal(d.pro?.end?.lvl, 0); assert.equal(trackEndHtml(d), '');
  a.season++; a.part = 'xc'; assert.ok(PL.newWinter(a) || a.pro); assert.equal(a.pro?.lvl, 1);
});

test('a conference of three schools has a full field, and only its own are placed', () => {
  const p = PROGRAMS.find((x) => confIn(x, 'M').length === 3), own = p ? confIn(p, 'M') : [];
  assert.ok(p);
  const team = { id: p.id, name: p.name, short: p.short, colors: [...p.colors] };
  const meet = /** @type {any} */ ({ key: 'tconf', course: 'drake', n: 14, teams: 12, lvl: 4, depth: 2, champ: 'Conference', pool: 'conf', events: [1500] });
  const f = T.trackEntrants(new RNG(5), { tier: 'college', sex: 'M', meet, ev: 1500, include: [{ team, athletes: [] }], myTeam: team, prog: p, strength: null });
  assert.equal(f.entrants.length, 14); assert.ok(f.entrants.filter((e) => own.includes(e.teamId)).length >= 6);
  const race = { results: () => ['x', own[0], 'y', own[1]].map((teamId, i) => ({ place: i + 1, r: { teamId } })) };
  assert.equal(T.confPlace(race, T.placedAt(meet, 'M', p), 4), 2); assert.equal(T.confPlace(race, null, 4), 4);
  assert.equal(T.placedAt({ pool: 'best' }, 'M', p), null);
});
