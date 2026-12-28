// Everything built on a course is whole from where the runners are: closed on every side, on the ground, joined to what it
// leads to, clear of the course (tools/structcheck.mjs measures it). Every course, at the college and the high school
// distance (a longer race goes over other ground, and its course comes by the same bridge another way), so a new course is
// held to it too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { availableParallelism, tmpdir } from 'node:os';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { campus } from '../js/render/mtsacBuildings.js';

const { raceDistance } = await import('../js/data/courses.js');
const { Solids } = await import('../js/render/solids.js');
const { OPEN, viewOf } = await import('../tools/structures.mjs');
const { lotL } = await import('../js/render/mtsacField.js');
const { behindTall, tallNear } = await import('../js/render/structures.js'), { alongside } = await import('../js/render/xcTracks.js');
const { check, faults, placeOf } = await import('../tools/structcheck.mjs'), { landOf } = await import('../js/render/chaseGL.js'), { onOval, ovalAround } = await import('../js/sim/plan.js');

const TOOL = fileURLToPath(new URL('../tools/structures.mjs', import.meta.url));
/** @type {Promise<Record<string, { kind: string, name: string, bad: string[], mid: number[] | null }[]>> | null} */ let all = null;
/** each course's line at each distance @type {Record<string, number[][]>} */ const LINES = {};
/** the ground each race runs over: x, y, how far to each side @type {Record<string, number[][]>} */ const RUNS = {};
/** the ground each race's start takes: x, y, how far to each side @type {Record<string, number[][]>} */ const STARTS = {};
/** every course's structures, measured by as many processes as there are cores (four at most) */
const audits = () => (all ??= (async () => {
  const runs = OPEN.flatMap((c) => [...new Set([raceDistance(c, 'colM'), raceDistance(c, 'hsB'), ...(c.id === 'mtsac' ? [5000, 6000, 8000, 10000] : [])])].map((m) => `${c.id}@${m}`));
  const n = Math.max(1, Math.min(4, availableParallelism())), dir = mkdtempSync(path.join(tmpdir(), 'structures-')), out = {};
  try {
    await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, fail) => {
      const f = path.join(dir, `${i}.json`), p = spawn(process.execPath, [TOOL, ...runs.filter((_r, k) => k % n === i), '--json', f], { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      p.stderr.on('data', (d) => { err += d; });
      p.on('error', fail);
      p.on('close', () => { try { const r = JSON.parse(readFileSync(f, 'utf8')); Object.assign(out, r.out); Object.assign(LINES, r.lines); Object.assign(RUNS, r.runs); Object.assign(STARTS, r.starts); done(null); } catch { fail(new Error(err || 'no list written')); } });
    })));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(Object.keys(out).sort(), runs.sort());
  return out;
})());

test('every structure on every course is whole, on the ground and joined to what it leads to', async () => {
  const bad = Object.entries(await audits()).flatMap(([c, L]) => L.filter((q) => q.bad.length).map((q) => `${c} ${q.name}: ${q.bad.join('; ')}`));
  assert.deepEqual(bad, []);
});

test("Mt. SAC's footbridge runs out level onto the training track, and has its one stair at the lot's end", async () => {
  const c = /** @type {any} */ (OPEN.find((q) => q.id === 'mtsac'));
  for (const meters of [4828, 5000, 6000, 10000]) {
    const v = await viewOf(c, { meters }), at = /** @type {any} */ (lotL(v)), q = v.structs.find((/** @type {any} */ s) => s.name === 'footbridge over Lot L');
    const [track, lot] = q.ends.map((/** @type {any} */ e) => e.p), road = v.landZ(at.x, at.y);
    assert.ok(track[2] - road > 4.9 && lot[2] - road < 1, `${meters} m: the deck comes out ${(track[2] - road).toFixed(1)} m over the road, the stair ${(lot[2] - road).toFixed(1)}`);
    for (const u of [-1.4, 0, 1.4]) { const g = v.landZ(track[0] + at.tx * u, track[1] + at.ty * u); assert.ok(track[2] - g > 0 && track[2] - g < 0.2, `${meters} m: the ground ${(track[2] - g).toFixed(2)} m under the deck's end`); }
  }
});

test('Mt. SAC has its stands, its bridge over Lot L, its tower and its scoreboard in every race', async () => {
  const A = await audits();
  for (const m of [raceDistance(/** @type {any} */ (OPEN.find((c) => c.id === 'mtsac')), 'hsB'), 5000, 6000, 8000, 10000]) {
    const names = new Set(A[`mtsac@${m}`].map((q) => q.name));
    for (const n of ['grandstand', 'east bleachers', 'footbridge over Lot L', 'gauntlet wall 0', 'summit tower', 'summit shade', 'scoreboard']) assert.ok(names.has(n) || (n === 'footbridge over Lot L' && m === 8000) || (n === 'scoreboard' && (m === 5000 || m === 10000)), `${m} m: no ${n}`); // (the biggest field's 5K starts on its ground, and every 10K beside it)
    // (a full field's 8 km start is over the island by the lot where the footbridge's stair stands: there it is left out)
    // (and the two halls at the stadium's north end: mapped 18 m too far south, they were left out for the track and stands)
    const halls = A[`mtsac@${m}`].filter((q) => q.kind === 'building' && q.mid && Math.hypot(q.mid[0] - 405, q.mid[1]) < 60);
    assert.equal(halls.length, 2, `${m} m: ${halls.length} halls by the stadium`);
  }
  const few = (/** @type {number} */ meters) => viewOf(/** @type {any} */ (OPEN.find((c) => c.id === 'mtsac')), { meters, teams: 8 });
  for (const [m, n] of /** @type {const} */ ([[10000, 'east bleachers'], [5000, 'scoreboard']])) assert.ok((await few(m)).structs.some((/** @type {any} */ q) => q.name === n), `${m} m: a small field leaves the ${n} room`);
});

/** What of B stands off its place in A (the same course raced over another distance): further from where one of its kind
 * stands there than the course's own line has moved, and 3 m. (Not the buildings and road bridges around it: they stand where
 * the map has them, and only those near the line are listed.) A piece of one that stands there (a wall left open where a longer
 * race goes on to its next lap) is on its ground; the bridge stands up to 20 m along its road, clear of a
 * wide start, and what is on the ground of either race's start (starts) makes way for it. @param {any[]} A @param {any[]} B @param {number[][]} la @param {number[][]} lb
 * @param {number[][]} [starts] @param {number[][]} [run] the ground A's race runs over */
function strayed(A, B, la, lb, starts = /** @type {number[][]} */ ([]), run = /** @type {number[][]} */ ([])) {
  const within = (/** @type {number[] | undefined} */ b, /** @type {number[]} */ p) => !!b && p[0] > b[0] - 3 && p[0] < b[2] + 3 && p[1] > b[1] - 3 && p[1] < b[3] + 3;
  // (two races on their own real routes, sim/route.js, run different ground, but it is the one place: nothing moves)
  const moved = la.length === lb.length ? Math.max(...la.map(([x, y], i) => Math.hypot(lb[i][0] - x, lb[i][1] - y))) * 1.1 + 3 : 3;
  // (race day's cars don't park where that day's race goes, or where the hill as drawn for it is too steep: js/render/yard.js)
  const makesWay = (/** @type {any} */ q) => q.name.startsWith('yard C ') && (A.some((a) => a.name === q.name && !a.mid) || run.some(([x, y, w]) => Math.hypot(x - q.mid[0], y - q.mid[1]) < w + 5.5));
  return B.filter((q) => q.mid && !makesWay(q) && !starts.some(([x, y, w]) => Math.hypot(x - q.mid[0], y - q.mid[1]) < w + 7 + moved) && !/^(house|road bridge|building) /.test(q.name) && !A.some((a) => a.kind === q.kind && a.mid && (Math.hypot(a.mid[0] - q.mid[0], a.mid[1] - q.mid[1]) <= (q.kind === 'footbridge' ? Math.max(moved, 20) : moved) || within(a.box, q.mid) || within(q.box, a.mid)))).map((q) => q.name);
}
test('every structure stands in the same place whatever the distance raced', async () => {
  const A = await audits(), bad = [];
  for (const c of OPEN) {
    // (by the high school race: its line is the true one, where a longer race's is bent to join its finish to its start)
    const first = `${c.id}@${raceDistance(c, 'hsB')}`;
    for (const k of Object.keys(A).filter((q) => q !== first && q.startsWith(`${c.id}@`))) for (const [a, b] of [[first, k], [k, first]]) for (const n of strayed(A[a], A[b], LINES[a], LINES[b], [...STARTS[a], ...STARTS[b]], RUNS[a])) bad.push(`${b}: ${n} is not where it is in ${a}`);
  }
  assert.deepEqual(bad, []);
  const one = (/** @type {number} */ x) => [{ kind: 'stand', name: 'stand', mid: [x, 0] }], line = [[0, 0], [20, 0]];
  assert.deepEqual([strayed(one(0), one(2), line, line), strayed(one(0), one(1600), line, line)], [[], ['stand']]);
  const part = (/** @type {number} */ x, /** @type {number} */ w) => [{ kind: 'wall', name: 'wall', mid: [x, 0], box: [x - w, -1, x + w, 1] }];
  assert.deepEqual([strayed(part(0, 50), part(-20, 30), line, line), strayed(part(0, 50), part(90, 10), line, line)], [[], ['wall']]);
});

test('the check finds an open side, a thing in the air, one in the ground, one in the way and an end that leads nowhere', () => {
  const place = { land: () => 0, lane: (/** @type {number} */ x) => (x > 20 ? { off: x - 20, z: 0 } : null), eyes: /** @type {[number, number, number][]} */ ([[30, 2, 2.4], [2, -20, 2.4], [2, 30, 2.4], [-20, 2, 2.4]]) };
  const box = (/** @type {number} */ x, /** @type {number} */ z0, /** @type {number} */ z1) => {
    const S = new Solids(), s = S.begin('building', 'box');
    S.prism([[x, 0], [x + 6, 0], [x + 6, 5], [x, 5]], z0, z1, '#888888', '#888888', 0);
    return { ...s, wound: true };
  };
  const wrong = (/** @type {any} */ s) => faults(check(s, place)).join();
  assert.equal(wrong(box(0, -0.4, 5)), '');
  // without any one of its walls or its roof
  const whole = box(0, -0.4, 5);
  whole.faces.forEach((f, i) => {
    if (f.p.every((q) => q[2] < 0)) return; // (its floor, in the ground)
    assert.match(wrong({ ...whole, faces: whole.faces.filter((_, k) => k !== i) }), /open side/);
  });
  assert.match(wrong(box(0, 1, 5)), /floats/);
  assert.match(wrong(box(0, -5, -1)), /over its top/);
  assert.match(wrong(box(18, -0.4, 5)), /into the course/);
  assert.match(wrong({ ...whole, ends: [{ p: [3, 0, 6], to: 'ground' }] }), /an end 6\.0 m/);
});

test('the check sees what stands on the way from one lap to the next, or on a track where it is not raced', async () => {
  const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === 'mtsac')), { meters: 8000 }), P = placeOf(v, landOf(v)), l = v.link, o = v.sc.race.plan.ovals[0];
  const at = (/** @type {number} */ x, /** @type {number} */ y) => {
    const S = new Solids(), s = S.begin('tent', 'tent'), z = P.land(x, y);
    S.prism([[x - 1, y - 1], [x + 1, y - 1], [x + 1, y + 1], [x - 1, y + 1]], z - 1, z + 3, '#888888', '#888888', 0);
    return faults(check({ ...s, wound: true }, { ...P, eyes: [] })).join();
  };
  assert.match(at(l.X[l.m >> 1], l.Y[l.m >> 1]), /into the course/);
  // (the home straight past the finish)
  const [x, y] = onOval(o, ovalAround(o) - 5);
  assert.match(at(x, y), /into the course/);
  // the scoreboard is behind the south bend, looking over the field (the aerial photograph), and no bank stands there
  const b = v.structs.find((/** @type {any} */ q) => q.name === 'scoreboard').foot.flat(), mid = [0, 1].map((k) => b.reduce((/** @type {number} */ a, /** @type {number[]} */ q) => a + q[k], 0) / b.length);
  assert.ok(Math.hypot(mid[0] - 436.7, mid[1] + 214) < 2, `the scoreboard at ${mid}`);
  assert.ok(v.structs.filter((/** @type {any} */ q) => q.kind === 'berm').every((/** @type {any} */ q) => q.foot.flat().every((/** @type {number[]} */ p) => p[1] > o.y)));
});

test('grass beyond a pier is not drawn over it, and a wide start reaches to its sides, not back behind its line', () => {
  /** @type {any} */ const pier = { p: [[10, -2], [14, -2], [14, 2], [10, 2]], x0: 10, x1: 14, y0: -2, y1: 2, top: 4, w: [0, 0, 0, 0] }, lens = { x: 0, y: 0, z: 2.4 }, T = tallNear([pier], lens, 80);
  assert.ok(behindTall(T, lens, 40, 1, 0), 'far beyond it');
  assert.ok(!behindTall(T, lens, 8, 0, 0), 'before it');
  assert.ok(!behindTall(T, lens, 40, 20, 0), 'beside it');
  assert.ok(!behindTall([{ ...T[0], top: 0.3 }], lens, 40, 1, 0), 'seen over a low one');
  assert.ok(behindTall(tallNear([pier], { x: 12, y: 0, z: 2.4 }, 80), { x: 12, y: 0, z: 2.4 }, 40, 1, 0), 'from within its bounds');
  assert.deepEqual([tallNear([pier], lens, 80).length, tallNear([pier], { x: 300, y: 0 }, 80).length], [1, 0]);
  const start = { X: [0], Y: [0], TX: [1], TY: [0], hwL: [40], sc: { track: { offset: 0 } } };
  assert.deepEqual([[0, 35], [-8, 35], [-20, 0], [0, 45]].map(([x, y]) => alongside(start, 0, x, y, 0) > 0), [true, true, false, false]);
});

test('the Great Park balloon is one ball standing on its landing, not drawn flat behind the runner as well', async () => {
  const { LANDMARKS } = await import('../js/render/landmarks.js'), course = OPEN.find((/** @type {any} */ c) => c.id === 'wood');
  const v = await viewOf(course, { div: 'hsB' }), B = v.structs.filter((/** @type {any} */ s) => s.kind === 'balloon');
  assert.equal(B.length, 1); assert.ok(LANDMARKS.greatballoon.solid);
  const z = B[0].faces.flatMap((/** @type {any} */ f) => f.p.map((/** @type {number[]} */ p) => p[2])), f = B[0].foot[0], x = f.reduce((/** @type {number} */ a, /** @type {number[]} */ p) => a + p[0] / f.length, 0), y = f.reduce((/** @type {number} */ a, /** @type {number[]} */ p) => a + p[1] / f.length, 0);
  assert.ok(Math.abs(Math.max(...z) - landOf(v)(x, y) - 35.8) < 1, 'its height (118 feet)');
});

test('no grass tufts on the mapped roads beside a course', async () => {
  const { OPEN, viewOf } = await import('../tools/structures.mjs'), { onRoad } = await import('../js/render/xcTracks.js');
  const road = { roads: [['s', 7, 0, 0, 0, 100, 0], ['s', 7, 2, 0, 50, 100, 50]] };
  assert.ok(onRoad(road, 50, 3) && onRoad(road, 50, -4.2) && !onRoad(road, 50, 5) && !onRoad(road, 50, 50), 'its asphalt and shoulders, and not under a bridge');
  const v = /** @type {any} */ (await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === 'montauban')), { teams: 8 }));
  let by = 0, on = 0;
  for (let m = 700; m < 900; m++) {
    const T = v.scn.tuftRow(m, 'grass');
    for (let o = 0; o < T.n * 15; o += 15) if (Math.abs(T.V[o + 12]) > v.hw(m)) { by++; if (onRoad(v, T.V[o + 2], T.V[o + 3])) on++; }
  }
  assert.ok(by > 500, `only ${by} tufts beside the course`);
  assert.equal(on, 0, `${on} tufts on the road beside the course`);
});

test("structures: what Mt. SAC's big buildings are is from what they are, not how big: two garages and a gymnasium, each its own model", async () => {
  const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === 'mtsac')), { meters: 4828 }), names = v.structs.map((/** @type {any} */ q) => q.name);
  for (const n of ['Gateway parking structure', 'Champions parking structure', 'gymnasium', 'gymnasium hall', 'pool grandstand']) assert.equal(names.filter((/** @type {string} */ m) => m === n).length, 1, n);
  // (no plain building stands in the footprints that have models; those over 160 m from the course aren't in the list)
  const own = v.blocks.filter((/** @type {any} */ b) => b.own);
  assert.ok(own.length > 0);
  for (const [i, b] of v.blocks.entries()) assert.equal(names.includes(`building ${i}`), !b.own);
  // Champions' deck is one level over the street (4.2 m, the land as drawn 1.8 times as high), and meets the ground on its far side
  const q = v.structs.find((/** @type {any} */ g) => g.name === 'Champions parking structure'), foot = q.foot[0];
  const top = Math.max(...q.faces.filter((/** @type {any} */ f) => f.n[2] > 0.95 && f.p.length === foot.length).flatMap((/** @type {any} */ f) => f.p.map((/** @type {number[]} */ p) => p[2])));
  assert.ok(Math.abs(top - v.landZ(...campus(358, 120))) < 0.4, 'flush with the plaza');
  const street = top - Math.min(...foot.map((/** @type {[number, number]} */ q) => v.landZ(...q)));
  assert.ok(street > 2.5 && street < 10, `${street}`);
});

test('a thin rail or bar knows how far it reaches from its middle, and how far apart those like it stand, so far off it is never drawn in odd pieces', async () => {
  const { meshOfSteps } = await import('../js/render/solids.js'), S = new Solids();
  S.begin('stand', 'a fence', [0, 0]);
  S.beam([0, 0, 1], [2, 0, 1], 0.04, 0.06, '#222222', true, 0.25);
  const it = meshOfSteps(S.list, true); let r = it.next();
  while (!r.done) r = it.next();
  const { V } = r.value;
  assert.ok(V.length > 0);
  for (let o = 0; o < V.length; o += 13) {
    // (each corner, less what it says of itself, is on the line down the beam's middle)
    assert.ok(Math.abs(V[o + 1] - V[o + 7]) < 1e-6 && Math.abs(V[o + 2] - V[o + 8] - 1) < 1e-6, `corner ${o / 13} is off the middle`);
    assert.ok(Math.abs(Math.hypot(V[o + 6], V[o + 7], V[o + 8]) - Math.hypot(0.02, 0.03)) < 1e-6);
    assert.equal(V[o + 9], 0.25);
  }
});

test('a building modeled on the real one stands in place of its outline on the map, and of no other', async () => {
  const { realInstead } = await import('../js/render/realBuilds.js'), { lidarOf } = await import('../js/render/lidar.js');
  for (const [id, n] of /** @type {[string, number][]} */ ([['belmont', 3], ['vcp', 2], ['stanfordgc', 1], ['laeken', 1], ['balboa', 1], ['griak', 1], ['mtsac', 0]])) {
    const c = /** @type {(typeof OPEN)[0]} */ (OPEN.find((o) => o.id === id));
    await viewOf(c, { meters: raceDistance(c, 'colM') });
    assert.equal((lidarOf(id)?.osm?.blds ?? []).filter((/** @type {number[]} */ b) => realInstead(id, b)).length, n, id);
  }
});

// The 40 m after the line of a course that ends away from its start wasn't counted as course: at Stanford two tents stood in the way of
// everyone who had finished, and trees, buses and houses at forty other courses.
test('nothing stands in the runners\' way in the last 50 m of a race or the 40 m after its line', async () => {
  for (const [id, teams] of /** @type {[string, number][]} */ ([['stanfordgc', 7], ['stanfordgc', 12], ['angelmounds', 4], ['galmier', 12], ['atapuerca', 4], ['woodward', 30], ['thetford', 12], ['mtsac', 7], ['vcp', 12]])) {
    const c = /** @type {any} */ (OPEN.find((q) => q.id === id)), v = await viewOf(c, { div: 'hsB', meters: raceDistance(c, 'hsB'), teams }), D = v.sc.track.D;
    const at = [...v.scn.dayThings().map((/** @type {any} */ t) => [t.kind, t.x, t.y]), ...[...v.aTrees.values(), ...v.buckets].flat().map((/** @type {any} */ t) => ['tree', t.x, t.y]),
      ...(v.houses ?? []).flatMap((/** @type {number[]} */ b) => Array.from({ length: (b.length - 1) >> 1 }, (_, k) => ['house', b[1 + 2 * k], b[2 + 2 * k]]))];
    for (let s = D - 50; s <= D + 40; s++) {
      const a = v.at(s), hw = v.hw(s), hit = at.find(([, x, y]) => Math.hypot(x - a.x, y - a.y) < hw);
      assert.equal(hit, undefined, `${id}, ${teams} teams, ${Math.round(s - D)} m from the line: a ${hit?.[0]}`);
    }
  }
});

test('a light pole or a pylon in the laser scan is no tree (Stanford: a pale tower over the finish)', async () => {
  const { lidarOf, lidarTrees, standingTrees } = await import('../js/render/lidar.js');
  await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === 'stanfordgc')), { meters: 5000 });
  const L = /** @type {any} */ (lidarOf('stanfordgc')), at = (/** @type {{ x: number, y: number }[]} */ T) => T.filter((t) => Math.hypot(t.x - 524.4, t.y + 107.2) < 1).length;
  assert.deepEqual([at(lidarTrees(L)), at(standingTrees(L))], [1, 0]);
  assert.ok(lidarTrees(L).length - standingTrees(L).length < 10, 'and only those few');
});

// In a race of more than a lap the first lap leaves the course before its finish straight (Course.link). That straight was drawn at the link's
// heights: at Mt. SAC the track sank 5 m along the last lap and rose in a hill past the line, at Crystal Springs the same.
test('the last lap is drawn at its own height, over a link from lap to lap or not', async () => {
  for (const [id, div] of [['mtsac', 'colM'], ['mtsac', 'proM'], ['crystal', 'colW'], ['crystal', 'colM'], ['hershey', 'colM']]) {
    const c = /** @type {any} */ (OPEN.find((q) => q.id === id)), v = await viewOf(c, { div, meters: raceDistance(c, /** @type {any} */ (div)), teams: 12 }), tr = v.sc.track;
    assert.ok(v.link, `${id} ${div} has a link`);
    for (let s = tr.D - 400; s < tr.D; s += 5) { const e = v.zc[Math.floor(v.lapPos(s))] / 1.8 - tr.elevAt(s); assert.ok(Math.abs(e) < 1, `${id} ${div}, ${Math.round(tr.D - s)} m to go: ${e.toFixed(1)} m off`); }
  }
});
