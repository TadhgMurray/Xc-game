// The course looked over before a race (js/ui/coursePreview.js): what it has to say about a course (js/sim/courseNotes.js), and the lens
// told to the view on its worker (js/render/viewPack.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSES, courseById, raceDistance } from '../js/data/courses.js';
import { courseNotes } from '../js/sim/courseNotes.js';
import { pack, unpack } from '../js/render/viewPack.js';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { Race } = await import('../js/sim/race.js'), { makeField } = await import('../js/game/fields.js'), { RNG } = await import('../js/util.js');
const raceOn = (id) => { const c = courseById(id), f = makeField(new RNG(2), { divKey: 'hsB', nTeams: 1 }); return new Race({ course: c, divKey: 'hsB', distance: raceDistance(c, 'hsB'), entrants: f.entrants, teams: f.teams, seed: 1 }); };
const trackOf = (id) => raceOn(id).track;

test('course notes: climbs, downhills and sharp turns, in the order they come, as steep as the ground', () => {
  for (const id of ['vcp', 'crystal', 'mtsac', 'franklin']) {
    const tr = trackOf(id), notes = courseNotes(tr);
    assert.ok(notes.length >= 5, `${id}: ${notes.length}`);
    for (const [i, n] of notes.entries()) {
      assert.ok(n.s >= 0 && n.to > n.s && n.to <= tr.D, `${id} ${n.t} at ${n.s}`);
      if (i) assert.ok(n.s >= notes[i - 1].s);
      const up = tr.elevAt(n.to) - tr.elevAt(n.s);
      if (n.k === 'up') assert.ok(up > 0, `${id} ${n.t}: ${up}`);
      if (n.k === 'down') { assert.ok(up <= -5, `${id} ${n.t}: ${up}`); assert.match(n.t, new RegExp(`^Downhill: ${Math.round(-up)} m down over \\d+0 m, \\d+%$`)); }
      if (n.k === 'turn') assert.match(n.t, /^(Sharp turn|Hairpin) (left|right)$/);
    }
  }
  assert.ok(courseNotes(trackOf('mtsac')).some((n) => n.k === 'up' && n.to - n.s > 300), 'Poopout Hill is not named');
});

test('course notes: every course can be told, and none says more than you could read', () => {
  for (const c of COURSES.filter((x) => !x.track)) { const tr = trackOf(c.id), n = courseNotes(tr).length / (tr.D / 1000); assert.ok(n < 12, `${c.id}: ${n} a km`); }
});

test('the lens over the course reaches the view on its worker, and is let go of', () => {
  const race = raceOn('vcp'), r = race.runners[0];
  const set = { timeScale: 1, zoomTarget: 1, insetBottom: 0, hideBottom: 0, follow: r, ghost: null, fixedS: null, fly: 812.5 }, A = new Float64Array(4096);
  const got = { ...set, fly: null };
  pack(A, race, set, 0.016, { see: false, high: false }); unpack(A, race, got, {});
  assert.equal(got.fly, 812.5);
  set.fly = null; pack(A, race, set, 0.016, { see: false, high: false }); unpack(A, race, got, {});
  assert.equal(got.fly, null);
});

test('the lens over the course pans around its turns steadily, and is slowed for the sharp ones', async () => {
  const { panYaw, panRate } = await import('../js/render/flyCam.js');
  for (const id of ['mtsac', 'woodward', 'vcp']) {
    const tr = trackOf(id), P = [{ x: 0, y: 0, h: 0 }];
    for (let i = 1; i < tr.D + 8; i++) { const p = P[i - 1], h = p.h + (tr.curv[Math.min(i, tr.D - 1)] ?? 0); P.push({ x: p.x + Math.cos(h), y: p.y + Math.sin(h), h }); }
    const v = { sc: { track: tr }, at: (s) => { const p = P[Math.max(0, Math.min(P.length - 1, Math.round(s)))]; return { ...p, tx: Math.cos(p.h), ty: Math.sin(p.h) }; } };
    let was = panYaw(v, 0);
    for (let s = 1; s < tr.D; s++) {
      const y = panYaw(v, s), by = Math.abs(Math.atan2(Math.sin(y - was), Math.cos(y - was)));
      assert.ok(by < 0.16, `${id}: flung around by ${by.toFixed(2)} at ${s}`);
      assert.ok(by < panRate(tr, s) + 0.05, `${id} at ${s}: turns ${by.toFixed(3)}, told ${panRate(tr, s).toFixed(3)}`);
      was = y;
    }
  }
});

test('the start sheet has a way out where there is one', async () => {
  const { startHtml } = await import('../js/ui/raceSheet.js'), race = raceOn('vcp'), o = { brief: '', how: '', assist: null, sim: false };
  assert.match(startHtml(race, { ...o, out: '← Back' }), /data-o="leave">← Back</);
  assert.doesNotMatch(startHtml(race, o), /data-o="leave"/);
});
