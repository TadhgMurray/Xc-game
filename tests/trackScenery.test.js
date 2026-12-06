// The stadiums' scenery data: the painted marks on the oval, how full the stands are, seat
// colours for every venue, and where the water jump lies. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { TRACKS } = await import('../js/data/courses.js');
const { INDOOR_TRACKS } = await import('../js/data/indoor.js');
const { ovalOf } = await import('../js/data/oval.js');
const { trackMarks, crowdAt, seatsFor, waterJump } = await import('../js/render/trackScenery.js');

const VENUES = [...TRACKS, ...INDOOR_TRACKS];

test('track marks lie on the lap, in real lanes, sorted by lap position', () => {
  for (const c of VENUES) {
    const g = ovalOf(c), m = trackMarks(c);
    assert.ok(m.length > g.lanes, c.id);
    for (const k of m) {
      assert.ok(k.p >= 0 && k.p < g.lap, `${c.id} ${k.p}`);
      assert.ok(Number.isInteger(k.k) && k.k >= 1 && k.k <= g.lanes, `${c.id} lane ${k.k}`);
      assert.match(k.col, /^#[0-9a-f]{6}$/i);
    }
    for (let i = 1; i < m.length; i++) assert.ok(m[i].p >= m[i - 1].p, c.id);
    assert.deepEqual(trackMarks(c), m, 'the same every time');
  }
});

test('the 400 m start is staggered outwards from the finish line', () => {
  const m = trackMarks(TRACKS.find((c) => c.id === 'hayward')).filter((k) => k.kind === 'line' && k.col === '#ffffff' && k.p < 60);
  assert.equal(m.find((k) => k.k === 1), undefined, 'lane 1 starts on the finish line itself');
  for (const k of m) assert.ok(Math.abs(k.p - 7.04 * (k.k - 1)) < 1e-9, `lane ${k.k}: ${k.p}`);
});

test('the stands are fullest by the finish and never empty', () => {
  for (const c of VENUES) {
    const L = ovalOf(c).lap, fin = crowdAt(c, L - 2);
    for (let p = 0; p < L; p += 5) {
      const v = crowdAt(c, p);
      assert.ok(v >= 0.15 && v <= 1, `${c.id} ${p}: ${v}`);
      assert.ok(v <= fin + 1e-9, `${c.id} ${p}`);
    }
    assert.ok(crowdAt(c, L / 2) < fin, `${c.id}: the back straight is thinner`);
  }
});

test('every venue has seat colours', () => {
  for (const c of [...VENUES, { id: 'somewhere-else' }]) {
    const s = seatsFor(c);
    assert.ok(Array.isArray(s.c) && s.c.length >= 2, c.id);
    for (const col of s.c) assert.match(col, /^#[0-9a-f]{6}$/i);
  }
});

test('the water jump: none indoors, inside or outside the oval outdoors', () => {
  for (const c of INDOOR_TRACKS) assert.equal(waterJump(c), null, c.id);
  for (const c of TRACKS) {
    const S = waterJump(c);
    if (!S) continue;
    assert.ok(S.a < S.pW && S.pW < S.b, c.id);
    assert.equal(typeof S.out, 'boolean', c.id);
  }
  assert.ok(waterJump(TRACKS.find((c) => c.id === 'hayward')), 'Hayward has one');
});
