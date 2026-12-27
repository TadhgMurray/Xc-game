// The solved ground kept in the browser's storage (js/render/groundStore.js): what comes back is what would be solved, to the bit; anything
// it is worked out from changed, it is solved afresh; and a storage that fails, stalls or holds rubbish costs a race nothing.
import test from 'node:test';
import assert from 'node:assert/strict';

/** as much of IndexedDB as is used, its answers a moment later */
const disk = new Map(), mode = { fail: false, stall: false }, count = { get: 0, put: 0 };
const later = (/** @type {any} */ q, /** @type {() => unknown} */ f) => { setTimeout(() => { if (mode.stall) return; if (mode.fail) { q.onerror?.(); return; } q.result = f(); q.onsuccess?.(); }, 1); return q; };
const store = {
  get: (/** @type {string} */ k) => { count.get++; return later({}, () => structuredClone(disk.get(k))); },
  put: (/** @type {any} */ v, /** @type {string} */ k) => { count.put++; disk.set(k, structuredClone(v)); return {}; },
  delete: (/** @type {string} */ k) => { disk.delete(k); },
  openCursor() { const L = [...disk], q = /** @type {any} */ ({}); let i = 0; const go = () => later(q, () => (i < L.length ? { key: L[i][0], value: L[i++][1], continue: go } : null)); return go(); },
};
globalThis.indexedDB = /** @type {any} */ ({ open: () => later({}, () => ({ transaction: () => ({ objectStore: () => store }) })) });

const { RNG } = await import('../js/util.js');
const { courseFor, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField } = await import('../js/game/fields.js');
const { ChaseView } = await import('../js/render/chase.js');
const { chasePlan } = await import('../js/render/chasePlan.js');
const { bitsOf } = await import('../js/render/groundStore.js');
const { loadLidar, lidarPending } = await import('../js/render/lidar.js');
const nap = (/** @type {number} */ ms) => new Promise((r) => { setTimeout(r, ms); });

const raceOf = (/** @type {string} */ id, nTeams = 8) => {
  const f = makeField(new RNG(5), { divKey: 'hsB', nTeams }), course = courseFor(id);
  return new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams, seed: 5 });
};
/** the ground of a race's view, made as the page makes it; and how many turns were spent solving @param {any} r */
async function groundOf(r) {
  const v = Object.create(ChaseView.prototype), c = r.course;
  Object.assign(v, { gnd: null, open: null, geom: null, indoor: false }, chasePlan(r.plan, !!c.exact));
  v.sc = { course: c, track: r.track, race: r, theme: c.theme };
  let solved = 0;
  v.sharedGround = function* () { solved++; return yield* ChaseView.prototype.sharedGround.call(this); };
  for (const _ of v.buildGroundSteps((/** @type {number} */ p) => v.elevRaw(p))) await nap(0);
  return { G: v.gnd, solved };
}
/** a new visit: nothing kept but on the disk: other courses' grounds push it out of the page's own few */
const others = [];
test('the solved ground kept in storage', async () => {
  for (const id of ['mtsac', 'shelby']) { loadLidar(id); for (let i = 0; i < 400 && lidarPending(id); i++) await nap(10); }
  const a = await groundOf(raceOf('mtsac'));
  await nap(20);
  assert.equal(a.solved, 1); assert.equal(disk.size, 1);
  const again = await groundOf(raceOf('mtsac'));
  assert.equal(again.solved, 0, 'the same course again on the same visit');
  assert.equal(again.G, a.G);
  // out of the page's own few, by four more
  for (const n of [2, 4, 14, 20]) others.push(await groundOf(raceOf('shelby', n)));
  await nap(20);
  assert.ok(others.every((o) => o.solved === 1), 'another field, another start width: solved for itself');
  assert.equal(disk.size, 5);
  const back = await groundOf(raceOf('mtsac'));
  assert.equal(back.solved, 0, 'from the disk');
  assert.notEqual(back.G, a.G);
  assert.deepEqual(back.G, a.G, 'to the bit');
  assert.ok(new Uint8Array(back.G.Z.buffer).every((b, i) => b === new Uint8Array(a.G.Z.buffer)[i]));
});
test('a storage that is no use', async () => {
  const fresh = async () => { for (const n of [3, 5, 7, 9]) await groundOf(raceOf('shelby', n)); await nap(20); };
  const own = await groundOf(raceOf('mtsac'));
  await fresh();
  for (const [k, v] of disk) if (k.includes('|mtsac|')) disk.set(k, { G: { ...v.G, Z: v.G.Z.slice(1) }, t: 1 });
  const bad = await groundOf(raceOf('mtsac'));
  assert.equal(bad.solved, 1, 'part of a ground is not taken'); assert.deepEqual(bad.G, own.G);
  await fresh(); mode.fail = true;
  const failed = await groundOf(raceOf('mtsac'));
  assert.equal(failed.solved, 1); assert.deepEqual(failed.G, own.G);
  mode.fail = false; await fresh(); mode.stall = true;
  const slow = await groundOf(raceOf('mtsac'));
  assert.equal(slow.solved, 1, 'one that never answers is waited for only a moment'); assert.deepEqual(slow.G, own.G);
  mode.stall = false;
});
test('no more than a dozen kept', async () => {
  for (let n = 21; n < 30; n++) await groundOf(raceOf('shelby', n));
  await nap(60);
  assert.ok(disk.size <= 12, `${disk.size} kept`);
});
test('the hash tells one bit from another', () => {
  const x = Float64Array.from({ length: 5000 }, (_, i) => Math.sin(i) * 100), y = x.slice();
  assert.equal(bitsOf([x]), bitsOf([y]));
  new Uint8Array(y.buffer)[20001] ^= 1;
  assert.notEqual(bitsOf([x]), bitsOf([y]));
  assert.notEqual(bitsOf([x, []]), bitsOf([x]));
  assert.notEqual(bitsOf([Uint8Array.of(1, 2, 3)]), bitsOf([Uint8Array.of(1, 2, 4)]));
});
