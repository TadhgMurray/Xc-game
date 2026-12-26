// Finished seasons stay with the save and open again: a runner's, a coach's and a team career's (its keeping is in
// teamTrack.test.js, where a whole season is played).
globalThis.localStorage ??= /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } });
import test from 'node:test';
import assert from 'node:assert/strict';
const K = await import('../js/game/career.js'), M = await import('../js/game/manager.js'), TP = await import('../js/game/teamPast.js');
const { HS_TEAMS } = await import('../js/data/names.js'), { careerSeason, careerSeasons } = await import('../js/ui/seasons.js');
const MT = await import('../js/ui/managerTrack.js'), { lastSeasonPanel, pastSeasons, teamSeason } = await import('../js/ui/teamSeasons.js');
const row = (_k, label, peek, body) => `<h2>${label}</h2>${peek}${body}`, wire = (x) => JSON.parse(JSON.stringify(x));

test('a runner: each season that is over, and of this one only the parts that are', () => {
  let c = K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 5 });
  const run = (s, meet, place, more = {}) => c.history.push(/** @type {any} */ ({ s, tier: 'hs', year: s, week: 4, meet, key: 'big', course: 'lavern', dist: 5000, place, of: 80, time: 1200.4, ...more }));
  run(1, 'Woodbridge', 9); run(1, 'Arcadia', 3, { track: true, event: 3200, time: 640.2 });
  assert.equal(careerSeasons(c, row), '', 'the first season is still going');
  c.season = 2; run(2, 'Mt. SAC', 5);
  c = K.migrateCareer(wire(K.packCareer(c)));
  const h = careerSeasons(c, row);
  assert.match(h, /Season 1<\/b><span>Freshman, 2 races, best 3rd/); assert.doesNotMatch(h, /Season 2/);
  const one = careerSeason(c, 1);
  for (const t of ['Woodbridge', '9th / 80', 'Arcadia', '3rd / 80', 'Cross country', 'Outdoor track']) assert.ok(one.includes(t), t);
  assert.doesNotMatch(one, /Mt\. SAC/);
  c.part = 'track'; assert.match(careerSeasons(c, row), /Season 2<\/b><span>Sophomore, 1 race, best 5th/);
});

test('a coach: every meet of every season, at a school since left too', () => {
  const d = M.newDynasty({ build: 'contender', coach: 'Coach Test', tier: 'hs', sex: 'M', region: 'Midwest', team: HS_TEAMS.Midwest[0] });
  assert.match(MT.seasonsPanel(d, () => ''), /First season/);
  const run = (s, meet, more = {}) => d.history.push(/** @type {any} */ ({ s, week: 3, meet, key: 'big', course: 'lavern', teamPlace: 2, of: 9, score: 61, top: { name: 'Al Poe', place: 4 }, ...more }));
  run(1, 'Woodbridge'); run(1, 'Arcadia', { track: true, part: 'outdoor', score: null, teamPlace: null, top: { name: 'Al Poe', place: 4, ev: 3200 } }); run(2, 'Mt. SAC');
  d.hist = [{ s: 1, rank: 3, goal: 'Top 5 at state.', met: true, team: 'Old School', rows: [] }]; d.season = 2;
  const p = MT.seasonsPanel(d, (h) => String(h.team)), one = MT.seasonHtml(d, 1);
  assert.match(p, /Season 1<\/b><span>Old School/); assert.doesNotMatch(p, /Season 2/);
  for (const t of ['Goal met', 'Top 5 at state.', 'Woodbridge', '2nd / 9', 'Arcadia', 'Al Poe']) assert.ok(one.includes(t), t);
  assert.doesNotMatch(one, /Mt\. SAC/);
});

test('a team: the results of the last season until they are seen, then under Past seasons; a damaged save is no trouble', () => {
  const s = { s: 1, who: [['ua', 'Ana', 'Cruz'], ['ub', 'Bea', 'Holt']], meets: [[1, 'Opener', 'xc', 0], [7, 'Conference championship', 'xc', 1], [20, 'League championship', 'outdoor', 1]],
    res: [[1, 'hsG', -5000, 1, 3, 21, [[0, 2, 120000], [1, 5, 121000]]], [7, 'hsG', -5000, 4, 8, 56, [[1, 9, 119000], [0, 12, 119500]]], [20, 'hsG', 3200, 0, 0, 12, [[1, 2, 68000], [0, 3, 68100]]], [20, 'hsG', '4x800', 0, 0, 8, [[0, 1, 60000], [1, 1, 60000]]]] };
  assert.deepEqual(TP.cleanPast(wire([s])), [s]);
  const T = /** @type {any} */ ({ code: 'ABC234', uid: 'ua', past: TP.cleanPast([s]) });
  const p = lastSeasonPanel(T, 2);
  assert.match(p, /Season 1 results/); assert.match(p, /girls 4th of 8,<\/b> Conference championship/, 'a championship before an opener with two other teams');
  assert.match(p, /3200 PR/); assert.match(p, /11:20\.0/); assert.match(p, /2–1/); assert.match(p, /On to season 2/);
  assert.ok(p.indexOf('Bea') < p.indexOf('Ana'), 'the leader on top');
  T.seen = 1; assert.equal(lastSeasonPanel(T, 2), ''); assert.equal(pastSeasons(T, 1), '');
  assert.match(pastSeasons(T, 2), /Season 1<\/b><span>Best: girls 4th of 8/);
  for (const t of ['Opener', '2nd / 21', '20:00.0', 'League championship']) assert.ok(teamSeason(T, 1).includes(t), t);
  assert.deepEqual(TP.cleanPast(undefined), []); assert.deepEqual(TP.cleanPast([null, 4, { s: 1 }, { s: 2, who: [[1]], meets: [], res: [] }]), []);
  assert.deepEqual(TP.cleanPast([{ ...s, res: [[1, 'hsG', -5000, 1, 3, 21, [[7, 2, 120000]]], [1, 'zz', 5, 1, 1, 1, []], 'x'] }])[0].res, []);
});
