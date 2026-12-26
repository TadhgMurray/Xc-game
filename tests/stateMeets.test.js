// How a runner gets to the State meet (js/data/stateMeets.js): every state is one the game knows, every number makes sense and has its source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STATE_MEETS } from '../js/data/stateMeets.js';
import { REGION_STATES } from '../js/game/regions.js';
import { COURSES } from '../js/data/courses.js';

const NAMES = new Map(Object.values(REGION_STATES).flat().map((/** @type {any} */ s) => [s[0], s[1]]));
const count = (/** @type {any} */ v, /** @type {string} */ at) => assert.ok(v == null || (Number.isInteger(v) && v > 0 && v <= 40), `${at}: ${v}`);

test('state meets: known states, their courses, and a source for each part', () => {
  assert.deepEqual([...NAMES.keys()].filter((st) => !STATE_MEETS[st]), []);
  assert.equal(Object.keys(STATE_MEETS).length, 51);
  for (const [st, s] of Object.entries(STATE_MEETS)) {
    if (NAMES.has(st)) assert.equal(s.name, NAMES.get(st)); else assert.equal(st, 'NY'); // (New York is left out of the game's regions)
    if (s.course) assert.ok(COURSES.some((c) => c.id === s.course), `${st}: no course ${s.course}`);
    for (const p of [s.xc, s.tf]) {
      if (!p) continue;
      assert.ok(p.src.length, `${st}: no source`);
      for (const x of p.src) { assert.match(x.url, /^https?:\/\//); assert.ok(/^20\d\d/.test(x.year) || (st === 'NM' && !x.year), `${st}: ${x.title}`); } // (New Mexico's bylaws carry no year)
    }
  }
});

test('state meets: rounds in order, places that count, times a runner could run', () => {
  /** @type {Record<string, number[]>} */
  const T = { hsB800: [105, 135], hsB1600: [225, 350], hsB3200: [490, 880], hsG800: [122, 175], hsG1600: [265, 460], hsG3200: [580, 970] };
  for (const [st, s] of Object.entries(STATE_MEETS)) {
    for (const p of [s.xc, s.tf]) for (const r of p?.rounds ?? []) {
      assert.ok(r.name, st);
      count(r.teams, `${st} ${r.name} teams`); count(r.indiv, `${st} ${r.name} runners`);
      for (const v of typeof r.places === 'object' && r.places ? Object.values(r.places) : [r.places]) count(v, `${st} ${r.name} places`);
      if (r.indiv) assert.ok(r.kind === 'top' || r.kind === 'extra', `${st} ${r.name}: how its runners count`);
      for (const v of Object.values(r.range ?? {})) assert.ok(v.length === 2 && v[0] <= v[1], `${st} ${r.name}: ${v}`);
      // a round that gives no number says why
      if (p === s.xc ? r.teams == null && r.indiv == null : r.places == null) assert.ok(p?.note || r.range, `${st} ${r.name}: nothing said`);
    }
    const q = s.tf?.std;
    if (!q) continue;
    assert.ok(['also', 'only', 'both'].includes(q.use), st);
    for (const d of /** @type {const} */ (['hsB', 'hsG'])) for (const [m, t] of Object.entries(q[d] ?? {})) {
      const [a, b] = T[d + m]; assert.ok(t > a && t < b, `${st} ${d} ${m}: ${t}`);
    }
  }
});
