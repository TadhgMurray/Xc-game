// The real route of each distance at a course (tools/routes/<id>.json, from the official maps): every one is on a course and a
// lap that are in the game, its stretches of lap and pieces of ground meet end to end, and it's as long as it says it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { courseById } = await import('../js/data/courses.js');
const { Track } = await import('../js/sim/track.js');
const { buildPlan } = await import('../js/sim/plan.js');
const DIR = new URL('../tools/routes/', import.meta.url), FILES = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'));

test('the real routes: pieces of ground and stretches of lap that meet, on a lap the game has', () => {
  assert.ok(FILES.length > 30, `${FILES.length} courses`);
  for (const f of FILES) {
    const r = JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8')), c = courseById(r.id);
    assert.ok(c && f === `${r.id}.json`, `${f} is a course`); assert.equal(r.lap, c.lap, `${r.id}: its lap`);
    const p = buildPlan(c, new Track(c, c.lap, { startWidth: 50 })), { k, ox, oy } = p.placed, L = c.lap, n = p.lap, used = new Set();
    const at = (d) => { const i = Math.round(((d % L) + L) % L / L * n) % n; return [p.X[i], p.Y[i]]; };
    for (const [name, q] of Object.entries(r.pieces)) {
      const W = q.map.map(([x, y]) => [x * k + ox, -y * k + oy]);
      const long = W.reduce((s, w, i) => s + (i ? Math.hypot(w[0] - W[i - 1][0], w[1] - W[i - 1][1]) : 0), 0);
      assert.ok(Math.abs(long - q.length) < 4 + q.length * 0.02, `${r.id}, ${name}: ${Math.round(long)} m drawn, ${q.length} said`);
      assert.ok(q.width >= 1 && ['grass', 'dirt', 'path', 'road', 'sand', 'trail', 'gravel', 'track'].includes(q.terrain), `${r.id}, ${name}: ${q.terrain}`);
      assert.ok(q.elev.length > 1 && q.elev.every(([, z]) => Number.isFinite(z)), `${r.id}, ${name}: its ground`);
    }
    for (const [dist, race] of Object.entries(r.races)) {
      const tag = `${r.id} ${dist}`; let end = null, sum = 0;
      assert.ok(race.source && race.who, `${tag}: says whose map it is`);
      for (const [what, a, b, back] of race.run) {
        let from, to;
        if (what === 'lap') {
          from = at(a); to = at(b); sum += back ? (a - b + L) % L || L : (b - a + L) % L || L;
          if (a === 0) from = at(0);
        } else {
          const q = r.pieces[what]; assert.ok(q, `${tag}: no piece ${what}`); used.add(what); sum += q.length;
          const e = [q.map[0], q.map[q.map.length - 1]].map(([x, y]) => [x * k + ox, -y * k + oy]);
          [from, to] = a === 'back' ? [e[1], e[0]] : e;
        }
        if (end) assert.ok(Math.hypot(from[0] - end[0], from[1] - end[1]) < 12, `${tag}: ${Math.hypot(from[0] - end[0], from[1] - end[1]).toFixed(1)} m of nothing before ${what} ${a ?? ''}`);
        end = to;
      }
      assert.ok(Math.abs(sum - race.length) < 12 + race.length * 0.004, `${tag}: ${Math.round(sum)} m run, ${race.length} said`);
      assert.ok(Math.abs(sum / +dist - 1) < 0.08, `${tag}: ${Math.round(sum)} m`);
    }
    for (const dist of Object.keys(r.noMap ?? {})) assert.ok(!r.races[dist], `${r.id} ${dist}: no map, and yet a route`);
  }
});
