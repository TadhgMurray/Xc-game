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

const { raceDistance } = await import('../js/data/courses.js');
const { Solids } = await import('../js/render/solids.js');
const { OPEN, viewOf } = await import('../tools/structures.mjs');
const { behindTall, tallNear } = await import('../js/render/structures.js'), { alongside } = await import('../js/render/xcTracks.js');
const { check, faults, placeOf } = await import('../tools/structcheck.mjs'), { landOf } = await import('../js/render/chaseGL.js'), { onOval, ovalAround } = await import('../js/sim/plan.js');

const { treeGeometry, treeNo } = await import('../js/render/lidar.js');

const TOOL = fileURLToPath(new URL('../tools/structures.mjs', import.meta.url));
/** @type {Promise<Record<string, { kind: string, name: string, bad: string[], mid: number[] | null }[]>> | null} */ let all = null;
/** each course's line at each distance @type {Record<string, number[][]>} */ const LINES = {};
/** the ground each race's start takes: x, y, how far to each side @type {Record<string, number[][]>} */ const STARTS = {};
/** what made way for each race's start, by name @type {Record<string, string[]>} */ const WAYS = {};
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
      p.on('close', () => { try { const r = JSON.parse(readFileSync(f, 'utf8')); Object.assign(out, r.out); Object.assign(LINES, r.lines); Object.assign(STARTS, r.starts); Object.assign(WAYS, r.ways); done(null); } catch { fail(new Error(err || 'no list written')); } });
    })));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(Object.keys(out).sort(), runs.sort());
  return out;
})());

test('every structure on every course is whole, on the ground and joined to what it leads to', async () => {
  const bad = Object.entries(await audits()).flatMap(([c, L]) => L.filter((q) => q.bad.length).map((q) => `${c} ${q.name}: ${q.bad.join('; ')}`));
  assert.deepEqual(bad, []);
});

test('Mt. SAC has its stands, its bridge over Lot L, its tower and its scoreboard in every race', async () => {
  const A = await audits();
  for (const m of [raceDistance(/** @type {any} */ (OPEN.find((c) => c.id === 'mtsac')), 'hsB'), 5000, 6000, 8000, 10000]) {
    const names = new Set(A[`mtsac@${m}`].map((q) => q.name));
    for (const n of ['grandstand', 'east bleachers', 'footbridge over Lot L', 'gauntlet wall 0', 'summit tower', 'summit shade', 'scoreboard']) assert.ok(names.has(n) || (n === 'scoreboard' && (m === 5000 || m === 10000)), `${m} m: no ${n}`); // (the biggest field's 5K starts on its ground, and every 10K beside it)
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
 * wide start, and what is on the ground of either race's start (starts) makes way for it. @param {any[]} A @param {any[]} B @param {number[][]} la @param {number[][]} lb */
function strayed(A, B, la, lb, starts = /** @type {number[][]} */ ([])) {
  const within = (/** @type {number[] | undefined} */ b, /** @type {number[]} */ p) => !!b && p[0] > b[0] - 3 && p[0] < b[2] + 3 && p[1] > b[1] - 3 && p[1] < b[3] + 3;
  // (two races on their own real routes, sim/route.js, run different ground, but it is the one place: nothing moves)
  const moved = la.length === lb.length ? Math.max(...la.map(([x, y], i) => Math.hypot(lb[i][0] - x, lb[i][1] - y))) * 1.1 + 3 : 3;
  return B.filter((q) => q.mid && !starts.some(([x, y, w]) => Math.hypot(x - q.mid[0], y - q.mid[1]) < w + 7 + moved) && !/^(house|road bridge|building) /.test(q.name) && !A.some((a) => a.kind === q.kind && a.mid && (Math.hypot(a.mid[0] - q.mid[0], a.mid[1] - q.mid[1]) <= (q.kind === 'footbridge' ? Math.max(moved, 20) : moved) || within(a.box, q.mid) || within(q.box, a.mid)))).map((q) => q.name);
}
test('every structure stands in the same place whatever the distance raced', async () => {
  const A = await audits(), bad = [];
  for (const c of OPEN) {
    // (by the high school race: its line is the true one, where a longer race's is bent to join its finish to its start)
    const first = `${c.id}@${raceDistance(c, 'hsB')}`;
    for (const k of Object.keys(A).filter((q) => q !== first && q.startsWith(`${c.id}@`))) for (const [a, b] of [[first, k], [k, first]]) for (const n of strayed(A[a], A[b], LINES[a], LINES[b], [...STARTS[a], ...STARTS[b]])) if (!WAYS[a].includes(n)) bad.push(`${b}: ${n} is not where it is in ${a}`);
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

test('what stands by a few well-known courses is there, in its place, but for a race whose start goes over it', async () => {
  const A = await audits(), names = (/** @type {string} */ k) => A[k].map((q) => q.name), has = (/** @type {string} */ k, /** @type {string} */ n) => { const q = A[k].find((s) => s.name === n); assert.ok(q?.mid, `${k}: ${n}`); return q.mid; };
  const near = (/** @type {number[]} */ m, /** @type {number} */ x, /** @type {number} */ y) => assert.ok(Math.hypot(m[0] - x, m[1] - y) < 12, `${m} is not by ${x}, ${y}`);
  const of = (/** @type {string} */ id) => Object.keys(A).filter((k) => k.startsWith(`${id}@`));
  for (const k of of('franklin')) { near(has(k, 'White Stadium, west'), 586, -435); near(has(k, 'White Stadium, east'), 716, -410); assert.equal(names(k).filter((n) => n.startsWith('bear dens')).length, 15); }
  for (const k of of('woodward')) { near(has(k, 'amphitheater'), 645, -565); near(has(k, 'restrooms'), 484, -607); }
  for (const k of of('lavern')) { near(has(k, 'awards stand'), -85, -419); for (const n of ['finish building', 'pavilion']) assert.ok(names(k).includes(n) !== WAYS[k].includes(n), `${k}: ${n}`); }
  const v = await viewOf(OPEN.find((c) => c.id === 'lavern'), { div: 'colW' });
  assert.deepEqual([v.madeWay, v.structs.some((/** @type {any} */ s) => s.name === 'finish building')], [[], true]);
});

test('a tree looks the same whatever trees are taken away before it in the list', () => {
  const tree = (/** @type {number} */ x, /** @type {number} */ y, near = false) => ({ x, y, z: 0, h: 12, base: 3, r: [3, 4, 3, 2], near, open: true, stem: true, leafy: 0.9, col: /** @type {[number, number, number]} */ ([0.3, 0.4, 0.2]) });
  const sun = /** @type {[number, number, number]} */ ([0.5, 0.5, 0.7]), bark = /** @type {[number, number, number]} */ ([0.3, 0.27, 0.25]);
  for (const near of [false, true]) {
    const all = treeGeometry([tree(10, 20, near), tree(40.3, -7.9, near)], sun, bark).V, one = treeGeometry([tree(40.3, -7.9, near)], sun, bark).V;
    assert.ok(one.length > 100); assert.deepEqual([...all.slice(-one.length)], [...one]);
  }
  const no = new Set(); for (let x = -40; x < 40; x++) for (let y = -40; y < 40; y++) no.add(treeNo(x * 3.1, y * 2.7));
  assert.ok(no.size > 6300, `${no.size} of 6400 places have a number of their own`);
});

test('grass beyond a pier is not drawn over it, and a wide start reaches to its sides, not back behind its line', () => {
  /** @type {any} */ const pier = { p: [[10, -2], [14, -2], [14, 2], [10, 2]], x0: 10, x1: 14, y0: -2, y1: 2, top: 4 }, lens = { x: 0, y: 0, z: 2.4 };
  assert.ok(behindTall([pier], lens, 40, 1, 0), 'far beyond it');
  assert.ok(!behindTall([pier], lens, 8, 0, 0), 'before it');
  assert.ok(!behindTall([pier], lens, 40, 20, 0), 'beside it');
  assert.ok(!behindTall([{ ...pier, top: 0.3 }], lens, 40, 1, 0), 'seen over a low one');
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
