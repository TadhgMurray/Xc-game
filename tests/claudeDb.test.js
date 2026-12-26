// The claude.ai backend in account.js, against a stand-in for the page database
// (doc/collection refs, get/set, where array-contains) and the user capability.
import test from 'node:test';
import assert from 'node:assert/strict';

const docs = new Map();
const segs = (p) => p.split('/');
function fakeDb() {
  const snap = (p) => ({ id: segs(p).pop(), exists: docs.has(p), data: () => (docs.has(p) ? structuredClone(docs.get(p)) : undefined), metadata: { fromCache: false, hasPendingWrites: false } });
  const doc = (p) => {
    if (segs(p).length % 2) throw new TypeError('odd path for a doc: ' + p);
    return { id: segs(p).pop(), path: p, get: async () => snap(p), set: async (d) => { if (!d || typeof d !== 'object' || Array.isArray(d)) throw { code: 'invalid_argument' }; docs.set(p, structuredClone(d)); } };
  };
  const query = (c, filters = [], n = 1000) => ({
    where: (f, op, v) => { assert.equal(op, 'array-contains'); return query(c, [...filters, [f, v]], n); },
    limit: (k) => query(c, filters, k),
    get: async () => {
      const out = [...docs.keys()].filter((k) => k.startsWith(c + '/') && segs(k).length === segs(c).length + 1)
        .filter((k) => filters.every(([f, v]) => Array.isArray(docs.get(k)[f]) && docs.get(k)[f].includes(v))).sort().slice(0, n).map(snap);
      return { docs: out, size: out.length, empty: !out.length };
    },
  });
  const collection = (c) => { if (!(segs(c).length % 2)) throw new TypeError('even path for a collection: ' + c); return { ...query(c), path: c, doc: (id) => doc(c + '/' + id) }; };
  return { doc, collection };
}
let uid = 'u_alice';
const db = fakeDb();
const user = { id: async () => uid, profiles: async (ids) => Object.fromEntries([].concat(ids).map((id) => [id, { id, name: id === 'u_alice' ? 'Alice' : '' }])) };
// (it takes listeners as a real one does: files imported later in the full run add theirs, and an error there ended the run)
globalThis.window = { addEventListener() {}, claude: { use: async (n) => (n === 'db' ? db : n === 'user' ? user : null) } };

const A = await import('../js/net/account.js');

test('claude.ai backend: profile goes in the private path, summary in profiles/<id>', async () => {
  A.resetBackend();
  assert.equal((await A.backend()).kind, 'claude');
  assert.deepEqual(await A.whoAmI(), { kind: 'claude', uid: 'u_alice', user: 'Alice' });
  assert.equal(await A.pullProfile(), null);
  await A.pushProfile({ v: 1, name: 'Al' }, { kit: 'red' });
  assert.deepEqual(docs.get('data/users/u_alice/profile'), { v: 1, name: 'Al' });
  assert.deepEqual(docs.get('profiles/u_alice'), { kit: 'red' });
  assert.deepEqual(await A.pullProfile(), { v: 1, name: 'Al' });
});

test('claude.ai backend: leagues live in each member\'s own document', async () => {
  A.resetBackend();
  await A.createLeague('Tuesday club', 'ABCD');
  uid = 'u_bob'; A.resetBackend();
  await assert.rejects(A.joinLeague('ZZZZ'), /No league/);
  await A.joinLeague('ABCD');
  await A.putLeague('ABCD', { entry: { n: 'Bob runner' }, results: [{ r: 1 }] });
  const L = await A.getLeague('ABCD');
  assert.equal(L.name, 'Tuesday club');
  assert.deepEqual(L.members.sort(), ['u_alice', 'u_bob']);
  assert.deepEqual(L.entries.u_bob, { n: 'Bob runner' });
  assert.deepEqual(L.results.u_bob, [{ r: 1 }]);
  assert.deepEqual(docs.get('members/u_bob').codes, ['ABCD']);
  assert.ok(!docs.has('members/u_alice/x'));
  assert.deepEqual((await A.getLeague('NOPE')).members, []);
});

test('claude.ai backend: no id means no account', async () => {
  uid = null; A.resetBackend();
  assert.notEqual((await A.backend()).kind, 'claude');
  uid = 'u_alice'; A.resetBackend();
});
