// La Mandria's castle, which the race runs through (castle.js, sideHall.js, plan.js): the way fits its doors, nothing stands on it, and all that keeps to a barn keeps to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPEN, viewOf } from '../tools/structures.mjs';
import { courseById } from '../js/data/courses.js';
import { routed, routeVersion } from '../js/sim/route.js';
import { buildPlan } from '../js/sim/plan.js';
import { Track } from '../js/sim/track.js';
import { Race } from '../js/sim/race.js';
import { makeField } from '../js/game/fields.js';
import { RNG } from '../js/util.js';
import { closeIn, hallIn, hallNear, inBarn, underRoof } from '../js/render/barn.js';
import { SPAN, dryHall, hallOff, hallWay } from '../js/render/castle.js';
import { paintHall } from '../js/render/sideHall.js';
import { lampsOf } from '../js/render/light.js';
import { Scene } from '../js/render/scene.js';

const X0 = 486.95, Y0 = -102.48, UX = 0.4595, UY = 0.8882, course = courseById('mandria');
/** along the castle's front and in from it */ const ab = (/** @type {number} */ x, /** @type {number} */ y) => [(x - X0) * UX + (y - Y0) * UY, (y - Y0) * UX - (x - X0) * UY];
const place = (/** @type {number} */ a, /** @type {number} */ b) => [X0 + UX * a - UY * b, Y0 + UY * a + UX * b];

test('every lap that climbs to the castle goes in at its south door, along the gallery and out at the main door', () => {
  for (const [D, times] of [[9572, 6], [8000, 5], [7662, 5], [6000, 4], [5000, 0]]) {
    const c = routed(course, D), T = new Track(c, D), P = buildPlan(c, T), halls = T.features.filter((f) => f.hall);
    assert.equal(halls.length, times, `${D} m`);
    for (const f of halls) {
      const len = /** @type {number} */ (f.len);
      for (let k = 3; k < len; k++) assert.ok(hallOff(P.X[f.at + k], P.Y[f.at + k]) + T.widthAt(f.at + k) / 2 < 1.9, `${D} m, ${k} m in: ${hallOff(P.X[f.at + k], P.Y[f.at + k]).toFixed(2)} off`);
      const [a, b] = ab(P.X[f.at], P.Y[f.at]), [a1, b1] = ab(P.X[f.at + len], P.Y[f.at + len]);
      assert.ok(a < 0.6 && a > -2.7 && Math.abs(b - 9.9) < 0.3, `${D} m: in at ${a.toFixed(1)}, ${b.toFixed(1)}`); assert.ok(Math.abs(a1 - 52) < 0.4 && Math.abs(b1 - 2.7) < 2, `${D} m: out at ${a1.toFixed(1)}, ${b1.toFixed(1)}`);
      for (const [u, v, across] of [[0.4, 9.9, 1], [20.8, 9.9, 1], [48, 9.8, 1], [52, 3.2, 0]]) { // (the way's edges between the doorways' sides)
        let s = f.at, near = Infinity;
        for (let k = -3; k <= len + 3; k++) { const q = ab(P.X[f.at + k], P.Y[f.at + k]), d = Math.hypot(q[0] - u, q[1] - v); if (d < near) { near = d; s = f.at + k; } }
        const q = ab(P.X[s], P.Y[s]); assert.ok(Math.abs(across ? q[1] - 9.9 : q[0] - 52) + T.widthAt(s) / 2 < (u === 48 ? 2.35 : 1.98), `${D} m, the door at ${u}, ${v}`);
      }
    }
  }
  assert.ok(Math.abs(SPAN - hallWay().slice(2).reduce((l, q, i, L) => l + (i ? Math.hypot(q[0] - L[i - 1][0], q[1] - L[i - 1][1]) : 0), 0)) < 3);
  assert.equal(routeVersion(course, 3000), 'lap2'); assert.notEqual(routeVersion(course, 9572), '');
});

test('the lap counts what it did: nothing before the climb or after it has moved, and the way up is on the ground it is drawn on', () => {
  const P = buildPlan(course, new Track(course, 1500, { startWidth: 50 }));
  assert.equal(course.lap, 1500); assert.ok(Math.hypot(P.X[1020] - 609, P.Y[1020] + 213) < 2 && Math.hypot(P.X[1432] - 660.6, P.Y[1432] + 205) < 3);
  let l = 0, step = 0;
  for (let s = 1021; s <= 1431; s++) { const d = Math.hypot(P.X[s] - P.X[s - 1], P.Y[s] - P.Y[s - 1]); l += d; step = Math.max(step, d); }
  assert.ok(l > 455 && l < 475, `${l}`); assert.ok(step < 1.35, `${step}`);
});

test('210 runners go through its doors with none brought to a stop', () => {
  const f = makeField(new RNG(5), { divKey: 'colM', nTeams: 30 }), r = new Race({ course, divKey: 'colM', distance: 8000, entrants: f.entrants, teams: f.teams, seed: 5, weather: false });
  assert.ok(r.runners.length >= 210, `${r.runners.length}`);
  const at = r.track.features.filter((q) => q.hall)[0].at, slow = [], /** @type {Map<any, number>} */ was = new Map();
  while (r.runners.some((q) => !q.done && q.s < at + 80) && r.t < 1200) {
    r.step(0.25);
    for (const q of r.runners) { const s = was.get(q); if (s !== undefined && q.s > at - 25 && q.s < at + 65 && !q.fall) slow.push((q.s - s) / 0.25); was.set(q, q.s); }
  }
  slow.sort((a, b) => a - b); assert.ok(slow.length > 5000); assert.ok(slow[Math.floor(slow.length * 0.002)] > 1.4, `the slowest: ${slow.slice(0, 5)}`);
});

test('no tree, tape, fan or lamp stands in it, and it is built once, whole', async () => {
  const v = await viewOf(OPEN.find((c) => c.id === 'mandria'), {}), names = v.structs.map((/** @type {any} */ s) => s.name).filter((/** @type {string} */ n) => n.includes('castle'));
  assert.deepEqual(names, ['the castle', "the castle's courts", 'inside the castle', "the castle's floors"]);
  const inIt = (/** @type {number} */ x, /** @type {number} */ y) => { const [a, b] = ab(x, y); return a > 0 && a < 77 && b > (a < 21.2 ? 0 : 3) && b < 19.5; };
  let near = 0;
  for (const cell of v.aTrees?.values() ?? []) for (const t of cell) { const [x, y] = [t.x ?? t[0], t.y ?? t[1]]; if (inIt(x, y)) assert.fail(`a tree at ${x}, ${y}`); near++; }
  assert.ok(near > 100, `${near}`);
  const tr = v.sc.track, f = tr.features.find((/** @type {any} */ q) => q.hall), len = f.len ?? 0;
  assert.ok(inBarn(tr.features, f.at + 5) && underRoof(tr.features, f.at + 20) === 1 && !underRoof(tr.features, f.at - 20));
  assert.equal(lampsOf(tr).filter((l) => l.s > f.at && l.s < f.at + len).length, 0);
  // the camera is closer to a runner who turns out of it, and nowhere else
  assert.ok(closeIn(tr.features, f.at + len) === 1 && closeIn(tr.features, f.at) === 0 && closeIn(tr.features, f.at + len + 20) === 0);
  // no haze in it: left at its doors, and what is outside the main door paled before that comes into view
  assert.deepEqual([-5, 4, 30, len - 4, len + 4].map((d) => hallIn(tr.features, f.at + d)), [0, 1, 1, 1, 0]); assert.deepEqual([len - 17, len - 9].map((d) => hallIn(tr.features, f.at + d, 13)), [1, 0]);
  // no mist on its walls: gone as the lens comes to it, back once it is out
  assert.deepEqual([-50, -20, 10, len, len + 12].map((d) => hallNear(tr.features, f.at + d)), [0, 1, 1, 1, 0]); assert.equal(hallNear([{ at: 100, type: 'barn', len: 40 }], 110), 0);
  // nothing of what stands in its rooms is over the way, lower than a runner's reach (its floors are flat; the doors' leaves stand beside it)
  const floor = Math.max(...hallWay().map(([a, b]) => { const [x, y] = place(a, b); return v.landZ(x, y); }));
  for (const s of v.structs.filter((/** @type {any} */ q) => q.name.includes('castle'))) for (const q of [...s.faces, ...s.close ?? []]) {
    const n = q.p.length, m = [0, 1, 2].map((i) => q.p.reduce((/** @type {number} */ t, /** @type {number[]} */ p) => t + p[i] / n, 0)), [a, b] = ab(m[0], m[1]);
    if (m[2] < floor + 0.35 || m[2] > floor + 2.4 || a < 0 || a > 56 || b < 3 || b > 18) continue;
    assert.ok(hallOff(m[0], m[1]) > 1.9, `${s.name}: at ${a.toFixed(1)}, ${b.toFixed(1)}, ${(m[2] - floor).toFixed(1)} up`);
  }
});

test('no rain falls in it from behind: only past the main door, and before the south door none past that', () => {
  const view = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ da, /** @type {number} */ db) => { const [x, y] = place(a, b); return { cam: { x, y, z: 2 }, cx: 640, cyS: 360, F: 900, cy_: da * UX - db * UY, sy_: da * UY + db * UX, cp_: 1, sp_: 0 }; };
  const wet = (/** @type {any} */ f, /** @type {number} */ x, /** @type {number} */ y) => Array.from({ length: 400 }, (_, i) => i).filter((i) => !f(x, y, i)).length;
  const along = dryHall(view(25, 9.9, 1, 0), 0), out = dryHall(view(52, 8, 0, -1), 0), before = dryHall(view(-10, 9.9, 1, 0), 0);
  for (const [x, y] of [[640, 360], [100, 300], [1200, 300], [640, 20]]) assert.equal(wet(along, x, y), 0, `${x}, ${y}`);
  // from the end of the gallery the main door is behind its wall, but for what of it the doorway shows
  const turn = view(46, 9.9, 0.8, -0.6), at = (/** @type {number} */ a) => { const da = a - 46, db = 3 - 9.9, f = da * 0.8 - db * 0.6, r = -(da * 0.6 + db * 0.8); return 640 + (r / f) * 900; };
  assert.ok(wet(dryHall(turn, 0), at(50.4), 360) === 0 && wet(dryHall(view(48.6, 9.9, 0.8, -0.6), 0), 640 + ((-(3.4 * 0.6 - 6.9 * 0.8)) / (3.4 * 0.8 + 6.9 * 0.6)) * 900, 360) > 50);
  assert.ok(wet(out, 640, 360) > 100); assert.equal(wet(out, 100, 360), 0); assert.equal(wet(dryHall(view(52, 8, 0, -1), 0, [{ x: 640, y: 300, k: 90 }]), 640, 360), 0);
  assert.equal(wet(before, 60, 200), 400); assert.ok(wet(before, 640, 420) > 20 && wet(before, 640, 420) < 200);
  assert.equal(dryHall(view(52, -4, 0, -1), 0), null);
});

test('from the side its rooms are on whole pixels, with four windows, nine carriages and all of its walls, at the sizes there are', () => {
  for (const k of [10.6, 15.8, 16, 21]) {
    const W = Math.round(57 * k), wall = Math.round(16 * k), way = Array.from({ length: W }, () => wall + Math.round(4.4 * k)), /** @type {[string, number, number, number, number][]} */ out = [];
    const c = /** @type {any} */ ({ fillStyle: '', fillRect(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) { out.push([this.fillStyle, x, y, w, h]); } });
    paintHall(c, { k, u: W / SPAN, wall, green: wall + Math.round(k), rail: wall + Math.round(3.8 * k * 0.6), far: wall + Math.round(2.6 * k), way });
    assert.ok(out.every(([, ...b]) => b.every(Number.isInteger) && b[2] > 0 && b[3] > 0), `${k}`);
    assert.equal(out.filter(([col, , , w]) => col === '#faf7ee' && w > 2 * k).length, 4); assert.equal(out.filter(([col]) => col === 'rgba(60,30,30,0.35)').length, 9);
    assert.ok(out.length < 20000, `${out.length}`);
  }
});

test('from the side the haze lies around the hall, on none of it and nowhere twice', () => {
  const lay = (/** @type {any} */ under) => { const A = new Uint8Array(100 * 60), g = { addColorStop() {} }, c = { fillStyle: null, createLinearGradient: () => g, fillRect(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) { for (let j = Math.max(0, y); j < Math.min(60, y + h); j++) for (let i = Math.max(0, x); i < Math.min(100, x + w); i++) A[j * 100 + i]++; } };
    Scene.prototype.fog.call(/** @type {any} */ ({ view: 'side', W: 100, H: 60, under, around: Scene.prototype.around }), /** @type {any} */ (c), 0.8); return A; };
  assert.ok(lay(null).every((v) => v === 1));
  assert.equal(lay([20, 10, 30, 40, [40, 35, 30, 20]]).filter((v) => v === 1).length, 6000 - 30 * 40 + 8 * 5 + 8 * 10 + 6 * 20); // (and on the ground before it, up to its foot)
  for (const u of [[20, 10, 30, 40], [-40, -5, 90, 50], [60, -5, 90, 80], [-10, -10, 200, 200]]) lay(u).forEach((v, i) => { const x = i % 100, y = (i - x) / 100; assert.equal(v, x >= u[0] && x < u[0] + u[2] && y >= u[1] && y < u[1] + u[3] ? 0 : 1, `${u}: ${x}, ${y}`); });
});

test('times over the old way up are kept apart from those through the castle; the 5,000 m, which never goes there, keeps its own', () => {
  const c = /** @type {import('../js/sim/types.js').Course} */ (courseById('mandria')), was = { 5000: 'kfmewl', 6000: '9lkhc5', 7662: 'jhb40g', 8000: '1ybl1ld', 9572: 'gw99la' };
  for (const [D, v] of Object.entries(was)) (D === '5000' ? assert.equal : assert.notEqual)(routeVersion(c, +D), v, D);
});
