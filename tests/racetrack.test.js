// A horse racing track around a course (kind d in js/data/osm, js/render/chaseRoads.js): its dirt lies on the land all
// across, with a white rail along either edge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roadGeom } from '../js/render/chaseRoads.js';
import { OSM } from '../js/data/osm/oaklawn.js';

test('a racetrack\'s dirt follows the bank under it, and its rails stand on it', () => {
  const hz = (/** @type {number} */ x, /** @type {number} */ y) => 5 + y * 0.05, S = 13;
  const g = roadGeom({ roads: [['d', 24, 0, 0, 0, 200, 0]] }, hz), V = g.road.V, P = g.paint.V;
  assert.ok(V.length > 0 && g.road.I.every((i) => i < V.length / S) && g.paint.I.every((i) => i < P.length / S));
  for (let i = 0; i < V.length; i += S) assert.ok(Math.abs(V[i + 2] - hz(V[i], V[i + 1])) < 1e-4, 'on the land');
  const rail = [];
  for (let i = 0; i < P.length; i += S) rail.push([P[i + 1], P[i + 2] - hz(P[i], P[i + 1])]);
  assert.ok(rail.every(([y, h]) => Math.abs(Math.abs(y) - 12.4) < 1e-4 && h > 0.85 && h < 1.2), 'the rails, about a meter up');
  assert.equal(g.lanes.length, 0);
});

test('Oaklawn has its racetrack all the way around', () => {
  const t = OSM.roads.filter((/** @type {any[]} */ r) => r[0] === 'd');
  assert.equal(t.length, 1);
  assert.deepEqual(t[0].slice(3, 5), t[0].slice(-2));
});
