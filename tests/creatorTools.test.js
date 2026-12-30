// What the course creator's tools do to a course: a stroke made a line, short laps, brushes, rows and bunches, and the place under a finger.
import test from 'node:test';
import assert from 'node:assert/strict';
const { LIMITS, cleanDoc, lineOf, nearestOn, raceOf } = await import('../js/game/ownCourse.js');
const { without } = await import('../js/game/ownCheck.js');
const T = await import('../js/ui/creatorTools.js');
const { RNG } = await import('../js/util.js');

const doc = cleanDoc({ name: 'Heron Park', look: 'midwest', season: 'fall', roll: 0, seed: 7, loop: true, laps: 2, pts: [[500, 500, 0, 2], [1000, 480, 0, 2], [1150, 800, 1, 1], [1000, 1100, 0, 1], [500, 1120, 0, 1], [380, 800, 0, 1]] });
const ring = (r, n = 300, turn = Math.PI * 2 * 0.98) => Array.from({ length: n }, (_, i) => { const a = (i / (n - 1)) * turn; return [800 + Math.cos(a) * r + Math.sin(i * 7) * 2, 800 + Math.sin(a) * r * 0.8 + Math.cos(i * 5) * 2]; });

test('a stroke is a line of a few points, closed when it comes back', () => {
  const g = T.strokeToPoints(ring(400));
  assert.ok(g?.loop && g.pts.length >= 4 && g.pts.length <= 30, String(g?.pts.length));
  const l = lineOf(cleanDoc({ ...doc, pts: g.pts.map((p) => [...p, 0, 1]) }));
  for (const [x, y] of ring(400)) assert.ok(nearestOn(l, x, y).off < 20, `${x} ${y}`);
  assert.equal(T.strokeToPoints(ring(400, 200, 3))?.loop, false);
  assert.equal(T.strokeToPoints([[10, 10], [20, 20]]), null);
  // far from the start and end: still no more than asked for
  assert.ok((T.strokeToPoints(Array.from({ length: 900 }, (_, i) => [100 + i * 1.5, 800 + 300 * Math.sin(i / 14)]), 24)?.pts.length ?? 99) <= 24);
});
test('a stroke over a stretch draws that again; all the way around, a new line', () => {
  const l = lineOf(doc), a = [l.X[20], l.Y[20]], q = Math.floor(l.n * 0.2), b = [l.X[q], l.Y[q]];
  const bow = Array.from({ length: 40 }, (_, i) => { const t = i / 39; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 120]; });
  const d = cleanDoc({ ...doc, ...T.redrawn(doc, bow) });
  assert.ok(d.loop && lineOf(d).len > l.len + 20 && d.pts.length <= LIMITS.pts);
  assert.ok(d.pts.some((p) => p[0] === 1000 && p[1] === 1100), 'the rest of it stays');
  const n = T.redrawn(doc, ring(300)); assert.deepEqual([n.loop, n.cuts, n.order], [true, [], []]);
});
test('a short lap, its laps as a list, and gone again', () => {
  const d = cleanDoc({ ...doc, ...T.withCut(doc, [[1060, 650], [800, 760], [470, 960]]) });
  assert.equal(d.cuts.length, 1); assert.equal(T.lapsSaid(d), '1 short, 1 long');
  const [long, short] = T.lapLengths(d); assert.ok(short < long);
  const e = cleanDoc({ ...d, ...T.withLaps([1, 0, 0]) }); assert.equal(T.lapsSaid(e), '1 short, 2 long');
  assert.ok(Math.abs(raceOf(e).D - (short + 2 * long)) < 60, `${raceOf(e).D}`);
  assert.equal(cleanDoc({ ...e, ...without(e, 0) }).cuts.length, 0);
  assert.equal(T.withCut(doc, [[500, 500], [500, 500]]), null);
});
test('the brushes: higher, lower, flatter, painted and wiped, and never more than there can be', () => {
  let h = []; for (let i = 0; i < 8; i++) h = T.raised(h, 800, 800, 100, 1);
  assert.equal(h.length, 1); assert.ok(h[0][3] > 4);
  let f = h; for (let i = 0; i < 60; i++) f = T.flattened(f, 800, 800, 100);
  assert.ok(!f.length || Math.abs(f[0][3]) < h[0][3] / 2);
  assert.ok(T.raised([], 800, 800, 100, -1)[0][3] < 0);
  const many = Array.from({ length: LIMITS.hills }, (_, i) => [20 + i * 30, 20, 40, 5]); assert.equal(T.raised(many, 1500, 1500, 60, 1), null);
  let a = T.painted([], 300, 300, 40, 1); a = T.painted(a, 330, 300, 40, 1); assert.equal(a.length, 2);
  assert.equal(T.painted(a, 332, 300, 40, 1), a); assert.equal(T.painted(a, 330, 300, 120, 2).length, 1, 'covered: gone');
  assert.ok(T.wiped(a, 315, 300, 80).length === 0);
});
test('a row keeps its spaces, a bunch stays in the brush, and neither is on the line', () => {
  const R = T.rowAlong([[100, 100], [200, 100], [200, 200]], 20); assert.ok(R.length >= 9 && R.length <= 12, String(R.length));
  for (let i = 1; i < R.length; i++) assert.ok(Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]) < 21);
  const rnd = new RNG(4), S = T.scatter(800, 480, 60, 8, [], () => rnd.next()), l = lineOf(doc);
  assert.ok(S.length > 10); for (const s of S) assert.ok(Math.hypot(s[0] - 800, s[1] - 480) <= 60);
  const L = T.things(doc, 'p0', S); assert.ok(L.length && L.length < S.length);
  for (const o of L) assert.ok(nearestOn(l, o[0], o[1]).off > 5);
  const full = { ...doc, props: Array.from({ length: LIMITS.props }, () => [100, 100, 0, 0]) }; assert.equal(T.things(full, 'p0', S).length, 0);
});
test('the place on the land under a line of sight', () => {
  const p = T.rayToLand([0, 0, 3], [Math.cos(-0.1), 0, Math.sin(-0.1)], () => 0);
  assert.ok(p && Math.abs(p[0] - 3 / Math.tan(0.1)) < 0.5, String(p));
  assert.equal(T.rayToLand([0, 0, 3], [1, 0, 0.01], () => 0), null);
  const hill = T.rayToLand([0, 0, 3], [1, 0, 0], (x) => (x > 50 ? 10 : 0)); assert.ok(hill && hill[0] > 48 && hill[0] < 56);
});
test('every thing on the list is one there is', () => { for (const [, , L] of T.SETS) for (const [id, t] of L) { const { k, n } = T.listOf(id); assert.ok(Array.isArray(doc[k]) && n >= 0 && t, id); } });
