// A save that goes leaves its results: coaches, teams and leagues beside the runners (game/pastCareers.js, pastCoach.js, pastStore.js).
globalThis.localStorage ??= /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } });
const LS = globalThis.localStorage;
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const PS = await import('../js/game/pastStore.js'), PC = await import('../js/game/pastCareers.js'), PO = await import('../js/game/pastCoach.js'), PR = await import('../js/game/pastRunners.js');
const M = await import('../js/game/manager.js'), K = await import('../js/game/career.js'), C = await import('../js/game/coach.js'), { HS_TEAMS } = await import('../js/data/names.js');
const runner = (seed = 5) => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed });
const race = (c, meet = 'Woodbridge') => { c.history.push({ s: 1, tier: 'hs', year: 1, week: 2, meet, key: 'big', course: 'lavern', dist: 5000, place: 3, of: 80, time: 1200.4 }); return c; };
const coach = (n = 2) => {
  const d = M.newDynasty({ build: 'contender', coach: 'Kay Mills', tier: 'hs', sex: 'M', region: 'Midwest', team: HS_TEAMS.Midwest[0] }); d.seed = 77;
  for (let s = 1; s <= n; s++) {
    d.history.push(/** @type {any} */ ({ s, week: 3, meet: 'Woodbridge', key: 'big', course: 'lavern', teamPlace: 1, of: 9, score: 61, top: { name: 'Al Poe', place: 4 } }),
      /** @type {any} */ ({ s, week: 3, part: 'outdoor', track: true, meet: 'Penn Relays', key: 'tpenn', course: 'franklin', teamPlace: null, of: 0, score: null, top: { name: 'Al Poe', place: 4, ev: 3200 }, relay: { key: '4x800', place: 2 } }));
    d.hist = [...(d.hist ?? []), { s, rank: 3, goal: 'Top 5 at state.', met: true, team: 'Old School', rows: [] }];
  }
  return d;
};

test('a coach: every meet is there after the save, and read back the same', () => {
  LS.removeItem('harrier.past');
  const d = coach(); assert.ok(PO.keepCoach(d));
  const p = PC.pastOthers()[0]; assert.equal(p.name, 'Kay Mills'); assert.ok(p.kind === 'coach' && p.wins === 2 && p.seasons === 2);
  const [xc] = PO.coachMeets(p, 1, 0), [tr] = PO.coachMeets(p, 2, 2);
  assert.deepEqual([xc.meet, xc.teamPlace, xc.of, xc.score, xc.top], ['Woodbridge', 1, 9, 61, { name: 'Al Poe', place: 4 }]);
  assert.deepEqual([tr.meet, tr.relay, tr.top], ['Penn Relays', { key: '4x800', place: 2 }, null]);
  assert.equal(PO.keepCoach(M.newDynasty({ build: 'contender', coach: 'New', tier: 'hs', sex: 'M', region: 'Midwest', team: HS_TEAMS.Midwest[0] })), false, 'nothing run, nothing kept');
  assert.equal(PS.allPast().length, 1);
});

test('a runner, a coach of a few, and a league beside them; keeping one never drops another', () => {
  assert.equal(PR.keepCareer(runner()), false); assert.ok(PR.keepCareer(race(runner())));
  const g = C.newCoach({ name: 'Old Hand', seed: 3 }); g.squad.push(/** @type {any} */ ({ id: 'a', c: race(runner(6)), since: 1, races: [] })); g.alumni.push({ name: 'Al Poe', team: 'North', years: 2, why: 'left', trophies: 1, best: '3rd at the State championship' });
  assert.ok(PO.keepPersonal(g));
  const L = /** @type {any} */ ({ code: 'ABC234', name: 'Hills', uid: 'ua', cache: { entries: { ub: { first: 'Bea', last: 'Holt' } } }, results: [{ s: 1, w: 3, k: 'big', m: 'Woodbridge', vs: 'ub', me: 4, th: 9, d: 2, live: false, at: 1 }] });
  assert.ok(PC.keepLeague(L)); L.results = [{ ...L.results[0], m: 'State', me: 9, th: 4 }]; assert.ok(PC.keepLeague(L), 'left again, after joining again');
  const l = PC.pastOthers().find((p) => p.kind === 'league'); assert.deepEqual([l.res.length, l.w, l.l, l.res[0][2]], [2, 1, 1, 'Bea Holt']);
  assert.deepEqual(PS.allPast().map((p) => p.kind ?? 'runner').sort(), ['coach', 'coach', 'league', 'runner', 'runner']);
});

test('a team: its seasons and your runner; back again and left again keeps the seasons there were', () => {
  LS.removeItem('harrier.past');
  const s = (n, k = 1) => ({ s: n, who: [['ua', 'Ana', 'Cruz']], meets: [[1, 'Opener', 'xc', 0]], res: Array.from({ length: k }, () => [1, 'hsG', -5000, 2, 8, 56, [[0, 9, 119000]]]) });
  const T = /** @type {any} */ ({ code: 'ABC234', uid: 'ua', def: { name: 'Hill Harriers' }, c: race(runner()), past: [s(1, 3), s(2)] });
  assert.ok(PC.keepTeam(T)); assert.deepEqual(PS.allPast().map((p) => p.kind ?? 'runner').sort(), ['runner', 'team']);
  T.past = [s(1), s(3)]; PC.keepTeam(T);
  const p = PC.pastOthers()[0]; assert.ok(p.kind === 'team'); assert.deepEqual(p.res.map((x) => [x.s, x.res.length]), [[1, 3], [2, 1], [3, 1]]); assert.deepEqual(p.sum[0], [1, 'hsG', 2, 8, 'Opener']);
});

test('no room: the oldest go down to their summaries, one at a time; the newest keeps its races', () => {
  LS.removeItem('harrier.past');
  for (let i = 1; i <= 3; i++) { const p = PO.pastCoach(coach(20), i); p.id = `d${i}`; assert.ok(PS.keepPast(p)); }
  const big = LS.getItem('harrier.past').length, set = LS.setItem;
  LS.setItem = function (k, v) { if (k === 'harrier.past' && v.length > big + 200) throw new Error('quota'); set.call(this, k, v); };
  try {
    const p = PO.pastCoach(coach(20), 4); p.id = 'd4'; assert.ok(PS.keepPast(p));
    const l = PS.allPast(); assert.deepEqual(l.map((x) => x.id), ['d4', 'd3', 'd2', 'd1']);
    assert.ok(!l[0].cut && l[3].cut); assert.ok(l.every((x, i) => !i || !l[i - 1].cut || x.cut), 'the oldest first');
    assert.equal(PC.pastOthers()[3].hist.length, 20, 'the summary stays'); assert.ok(l[0].res.length);
    LS.setItem = function (k, v) { if (k === 'harrier.past') throw new Error('quota'); set.call(this, k, v); };
    assert.equal(PS.keepPast(p), false); assert.equal(PS.allPast().length, 4, 'and nothing is lost when even that fails');
  } finally { LS.setItem = set; }
});

test('every way a save goes keeps it, and the pages build', async () => {
  const read = (f) => fs.readFileSync(new URL(`../js/ui/${f}.js`, import.meta.url), 'utf8');
  for (const [f, gone, kept] of [['career', 'K.deleteCareer(', 'keepCareer('], ['manager', 'D.deleteDynasty(', 'keepCoach('], ['coach', 'C.deleteCoach(', 'keepPersonal('], ['mpCareer', 'S.deleteShared(', 'keepCareer('], ['teamCareer', 'TC.dropTeam(', 'keepTeam('], ['league', 'LG.dropLeague(', 'keepLeague(']])
    for (const line of read(f).split('\n').filter((l) => l.includes(gone))) assert.ok(line.includes(kept) || /function summary/.test(read(f).split(line)[0].split('\n').slice(-3).join('\n')), `${f}: ${line.slice(0, 120)}`);
  const { bodyOf } = await import('../js/ui/pastCareers.js');
  const c = PO.pastCoach(coach()), b = bodyOf(c), one = b.season(1);
  for (const t of ['Goal met', 'Woodbridge', '1st / 9', 'Penn Relays', '4×800']) assert.ok(one.includes(t), t);
  assert.match(b.html, /Season 2<\/b><span>Old School, ranked 3rd/); assert.match(bodyOf({ ...c, res: [], meets: [], cut: true }).html, /Season 1, Old School: goal met, ranked 3rd/);
});
