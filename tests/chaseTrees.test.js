// Trees in the behind view stand on the ground. Along every cross country course, on a phone
// and on a laptop, the camera follows a runner and every tree in view is checked: where its
// foot is hidden, what hides it must be ground in front of it. (Trees were listed and cut off
// by their own stretch of course; where the course bends around or comes back past a tree, it
// was cut off along the line of ground far beyond it and hung in the air.) Imported by
// sim.test.js. Only the parts that don't need a canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { groundZ } from '../js/render/ground.js';

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { ChaseView } = await import('../js/render/chase.js');
const { chasePlan } = await import('../js/render/chasePlan.js');

// the behind view's geometry for a race on `course`, without a canvas
function viewFor(course) {
  const f = makeField(new RNG(3), { divKey: 'colM', nTeams: 4 });
  const race = new Race({ course, divKey: 'colM', distance: raceDistance(course, 'colM'), entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 3 });
  const r = race.runners[0], cv = Object.create(ChaseView.prototype);
  cv.sc = { race, track: race.track, course, theme: course.theme, treeKinds: [course.theme.trees], follow: r, timeScale: 1 };
  Object.assign(cv, chasePlan(race.plan), { geom: null, indoor: false }); // as ChaseView.build lays it out
  cv.plant();
  return { cv, race, r };
}

// the camera on runner r at s, as it is after a cut; the picture W wide with Hv of it in view
function look(cv, r, s, W, Hv) {
  r.s = s; r.vl = r.l = cv.sc.track.widthAt(Math.max(0, s)) / 2;
  cv.cs = null;
  cv.setCamera(0);
  cv.lens(W, Hv);
}

test('behind view: trees stand on the ground, never cut off by ground beyond them', () => {
  let checked = 0, cut = 0, moved = 0;
  for (const course of COURSES) {
    if (course.track) continue;
    const { cv, race, r } = viewFor(course);
    const D = race.track.D;
    for (const [W, H, Hv] of [[390, 664, 440], [1280, 720, 560]]) {
      for (let s = 0; s < D; s += 25) {
        look(cv, r, s, W, Hv);
        const cs = cv.cs, sMax = Math.min(cs + 340, D + 70);
        const S = cv.samples(cs, sMax), { clip, low, by } = cv.crests(S, H);
        const items = cv.treeItems(cs, sMax);
        cv.reground(items, S);
        for (const it of items) {
          const t = it.t, p = cv.proj(t.x, t.y, it.z ?? t.z);
          if (!p) continue;
          // on the one ground every tree stands on its own spot
          if (cv.gnd && Math.abs((it.z ?? t.z) - groundZ(cv.gnd, t.x, t.y)) < 0.01) moved++;
          const h = t.h * p.k;
          if (h < 8 || p.y > Hv || p.x < -h / 2 || p.x > W + h / 2) continue; // too small, or its foot is out of the picture
          checked++;
          const cy = cv.cutY({ S, clip, low, by }, it.s, it.d);
          if (p.y <= cy + 2) continue; // its foot shows
          cut++;
          // what hides it: the line of the ground at a sample before it on the course
          let j = 0;
          while (j < S.length - 2 && S[j + 1].s <= it.s) j++; // as cutY finds it
          let d = Infinity;
          for (let k = 0; k <= j; k++) if (S[k].c && Math.abs(low[k] + (k === j ? 2 : 0) - cy) < 0.01) d = Math.min(d, S[k].c.d);
          assert.ok(d < Infinity, 'the line comes from the ground');
          assert.ok(p.d > d * 0.93 - 1, `${course.id}, camera at ${Math.round(cs)} m, ${W} px wide: a tree ${p.d.toFixed(0)} m off has its foot hidden ${Math.round(p.y - cy)} px below ground ${d.toFixed(0)} m off`);
        }
      }
    }
  }
  assert.ok(checked > 200000, `${checked} trees checked`);
  assert.ok(cut > 10000, `${cut} trees rightly hidden behind crests`);
  assert.ok(moved > 1000, `${moved} trees stand on the shared ground`);
});

test('behind view: a tree by a nearer stretch of course stands on that ground', () => {
  // a straight out and back: the way back 30 m to the left of the way out, 4 m higher
  const cv = Object.create(ChaseView.prototype);
  const L = 400, track = { D: 800, elevAt: (s) => (s > L ? 4 : 0), widthAt: () => 6 };
  const pt = (s) => (s <= L ? { x: s, y: 0, tx: 1, ty: 0, k: 0 } : { x: 2 * L - s, y: 30, tx: -1, ty: 0, k: 0 });
  Object.assign(cv, { sc: { track }, cam: { x: -7.5, y: 0, z: 2.35 }, yaw: 0, pitch: 0.05, indoor: false, geom: null });
  cv.lens(390, 440);
  const q = (s) => ({ s, a: pt(s), z: cv.z(s), hw: 3, terr: 'grass' });
  const S = [0.6, 10, 20, 30, 40, 50, 60, 80, 100, 750, 760, 770].map(q);
  for (const p of S) p.c = cv.proj(p.a.x, p.a.y, p.z);
  const tree = { s: 760, wx: 40, wy: 20, k: 'tree' };
  cv.reground([tree], S);
  assert.ok(Math.abs(tree.s - 40) < 2, `the tree is with the stretch it stands beside (${tree.s.toFixed(1)})`);
  assert.equal(tree.z, 0, "at that ground's height");
  assert.ok(Math.abs(tree.d - 47.5) < 1, `${tree.d.toFixed(1)} m away`);
  // a tree beside its own stretch stays where it is
  const own = { s: 60, wx: 60, wy: -20, k: 'tree' };
  cv.reground([own], S);
  assert.equal(own.s, 60);
  assert.equal(own.z, undefined);
  // the way back, seen beyond a rise on the way out: a crest 100 m off hides ground beyond it,
  // but not a thing 50 m off
  const clip = new Float32Array(S.length).fill(100), low = new Float32Array(S.length).fill(300), by = new Int32Array(S.length).fill(8);
  low[8] = 100;
  assert.equal(cv.cutY({ S, clip, low }, 765), 100);
  assert.equal(cv.cutY({ S, clip, low, by }, 765, 50), 300);
  assert.equal(cv.cutY({ S, clip, low, by }, 765, 130), 100);
});

test('behind view: the samples along the course and the trees are written over from frame to frame, and are what new ones would be', () => {
  for (const id of ['shelby', 'mtsac']) {
    const course = COURSES.find((c) => c.id === id), { cv, r } = viewFor(course), other = viewFor(course);
    look(cv, r, 1500, 844, 260);
    const was = cv.samples(cv.cs, cv.cs + 340)[5];
    look(cv, r, 700, 844, 260); look(other.cv, other.r, 700, 844, 260);
    const S = cv.samples(cv.cs, cv.cs + 340);
    assert.equal(S[5], was);
    assert.deepEqual(S, other.cv.samples(other.cv.cs, other.cv.cs + 340));
  }
});
