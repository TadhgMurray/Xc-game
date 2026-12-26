// A tree's shape and shade hang on where it stands, not on its number in a list: a building that takes the trees off its
// ground leaves all the others as they were (js/render/lidar.js treeNo).
import test from 'node:test';
import assert from 'node:assert/strict';

const { treeGeometry, treeNo } = await import('../js/render/lidar.js');

test('a tree looks the same whatever trees are taken away before it in the list', () => {
  const tree = (/** @type {number} */ x, /** @type {number} */ y, near = false) => ({ x, y, z: 0, h: 12, base: 3, r: [3, 4, 3, 2], near, open: true, stem: true, leafy: near ? 0.45 : 0.9, col: /** @type {[number, number, number]} */ ([0.3, 0.4, 0.2]) });
  const sun = /** @type {[number, number, number]} */ ([0.5, 0.5, 0.7]), bark = /** @type {[number, number, number]} */ ([0.3, 0.27, 0.25]);
  for (const near of [false, true]) {
    const all = treeGeometry([tree(10, 20, near), tree(40.3, -7.9, near)], sun, bark).V, one = treeGeometry([tree(40.3, -7.9, near)], sun, bark).V;
    assert.ok(one.length > 100);
    assert.deepEqual([...all.slice(-one.length)], [...one]);
  }
});

test('trees have numbers of their own, spread evenly', () => {
  const no = new Set(), tenth = new Array(10).fill(0);
  for (let x = -40; x < 40; x++) for (let y = -40; y < 40; y++) { const k = treeNo(x * 3.1, y * 2.7); no.add(k); tenth[Math.floor((k / 2 ** 20) * 10)]++; }
  assert.ok(no.size > 6300, `${no.size} of 6400 places have a number of their own`);
  assert.ok(tenth.every((n) => n > 540 && n < 740), `${tenth}`);
});
