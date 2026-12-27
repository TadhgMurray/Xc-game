// A runner's sprite from behind (js/render/pixelPeople.js back): asked for by the same name while they look the same, by another once
// anything drawn on them changes; and what is ordered for them is worked out only once there is room, as they are drawn then.
import { test } from 'node:test';
import assert from 'node:assert/strict';

/** @type {any[]} */ const sent = [];
const G = /** @type {any} */ (globalThis);
G.Worker = class { postMessage(/** @type {any[]} */ Q) { sent.push(...Q); } terminate() {} };
G.OffscreenCanvas = class {};
G.location = { search: '', href: 'http://x/' };
Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 8 }, configurable: true });
const { PixelPeople } = await import('../js/render/pixelPeople.js');

const GLOVES = { gloves: true, code: 'g' };
const people = () => new PixelPeople(/** @type {any} */ ({ timeScale: 1, dpr: 1, fine: 1, art: { width: 800, height: 600 } }));
const runner = () => /** @type {any} */ ({ phase: 0.1, ath: { id: 'a', look: { hairStyle: 'cap', height: 1.8 } }, team: { colors: ['#111111', '#222222'], id: 't' } });
const ctx = /** @type {any} */ ({ isRec: true, drawImage() {} });
/** the names asked for as they're drawn once @param {any} pp @param {any} r @param {any} o */
function names(pp, r, o) {
  const got = /** @type {string[]} */ ([]);
  pp.layer = null;
  pp.sprite = (/** @type {any} */ box, /** @type {any} */ d, /** @type {any} */ q, /** @type {string} */ key) => { got.push(key); return { pw: 1, ph: 1, ox: 0, oy: 0, size: 1, cv: {} }; };
  pp.tick(); pp.back(ctx, r, 10, 10, 40, o);
  return got;
}

test('one name while they look the same, and it is found again; another when spent, gloved, turned, or with the baton', () => {
  const pp = people(), r = runner(), [a] = names(pp, r, {});
  assert.match(a, /^b\d+\|\d+\|0\|0\|00\|1\.2\|\|$/);
  assert.deepEqual(names(pp, r, {}), [], 'there already');
  const all = [a, ...[{ bonk: true }, { wear: GLOVES }, { bib: true }, { turn: 1 }, { turn: -1 }, { baton: '#fff' }].map((o) => names(pp, r, o)[0])];
  assert.equal(new Set(all).size, 7); assert.ok(all.every(Boolean));
  assert.deepEqual(names(pp, r, {}), [], 'as they were: the first one still');
});

test('an order is worked out when there is room for it, as they are drawn then', async () => {
  const pp = people(), r = runner();
  names(pp, r, { bonk: true, wear: GLOVES });
  const P = pp.sends.slice(), n = sent.length;
  assert.ok(P.length && P.every((p) => !p.spec && !p.box));
  for (let i = 0; i < 96; i++) pp.going.add(`x${i}`);
  pp.send(); await Promise.resolve();
  assert.equal(sent.length, n); assert.ok(P.every((p) => !p.spec), 'no room: nothing worked out');
  pp.going.clear(); names(pp, r, { bonk: true, wear: GLOVES }); pp.send(); await Promise.resolve(); // (sent together, once all are asked for)
  const m = sent.slice(n);
  assert.equal(m.length, P.length);
  for (const { spec, box, o } of m) { assert.equal(spec.kind, 'b'); assert.equal(spec.o.bonk, true); assert.equal(spec.o.wear?.gloves, true); assert.equal(spec.o.head, 1.1); assert.equal(box.length, 4); assert.ok(o.ss); }
});

test("a runner drawn with the one they had is not looked up, but every few frames, and it is still their team's last", () => {
  const pp = people(), r = runner(), mate = { ...runner(), team: r.team, ath: { id: 'b', look: r.ath.look } };
  names(pp, r, {}); names(pp, r, {}); // (made, then found)
  let looked = 0; const get = pp.get.bind(pp);
  pp.get = (/** @type {any[]} */ ...a) => { looked++; return /** @type {any} */ (get)(...a); };
  for (let i = 0; i < 16; i++) names(pp, r, {});
  assert.equal(looked, 2);
  names(pp, mate, {}); names(pp, mate, {});
  const team = () => pp.teamHas.map((i) => pp.teamAt[i].s), his = team();
  names(pp, r, {}); names(pp, r, {});
  assert.ok(team().every((s) => !his.includes(s)), 'theirs again, looked up or not');
  names(pp, r, { bonk: true }); assert.equal(names(pp, r, { bonk: true }).length, 0); assert.equal(names(pp, r, {}).length, 0);
});
