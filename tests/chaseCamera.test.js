// The behind view's camera moves smoothly. On every cross country course and track it follows
// runners from both edges and the middle of the start line through the first 40 s, and on
// every cross country course the pack through the sharpest bends, over the sharpest crest and
// to the finish, frame by frame on a phone. Its heading, its position, the horizon and where
// the runner it follows stands on screen may not jump from one frame to the next. (At Mt. SAC
// the plan bent tighter than the start field is wide: the camera swung around by most of a
// right angle a few meters after the gun, then snapped back, and runners slid across the field.)
// Imported by sim.test.js. Only the parts that don't need a canvas.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG, clamp } = await import('../js/util.js');
const { COURSES, TRACKS, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { ChaseView } = await import('../js/render/chase.js');
const { VIEW } = await import('../js/render/viewOpts.js');
const { seeFade } = await import('../js/render/chaseRunner.js');
const { chasePlan } = await import('../js/render/chasePlan.js');
const { ovalOf } = await import('../js/data/oval.js');
const { angDiff, buildPlan } = await import('../js/sim/plan.js');
const { Track } = await import('../js/sim/track.js');

const W = 390, Hv = 440, FPS = 30, SPEED = 2;

function raceOn(course, divKey) {
  const f = makeField(new RNG(7), { divKey, nTeams: 6 });
  const D = course.track ? 1500 : raceDistance(course, divKey);
  return new Race({ course, divKey, distance: D, entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 7, weather: false });
}
// the behind view as ChaseView.build lays it out, without a canvas
function viewOf(race) {
  const course = race.course, cv = Object.create(ChaseView.prototype);
  cv.sc = { race, track: race.track, course, theme: course.theme, treeKinds: [course.theme.trees], timeScale: SPEED };
  Object.assign(cv, course.track ? race.plan : chasePlan(race.plan, !!course.exact), { geom: course.track ? ovalOf(course) : null, indoor: !!course.indoor });
  return cv;
}
// the displayed lane eases toward the simulated one, as Scene.frame does it
function easeLanes(race, dt) {
  const ease = Math.min(1, dt * 7), tr = race.track;
  for (const r of race.runners) {
    if (r.vl == null || race.t < 0.05) { r.vl = r.l; continue; }
    const d = r.l - r.vl;
    r.vl += Math.abs(d) > 1.5 ? Math.sign(d) * Math.max(Math.abs(d) * ease, Math.min(Math.abs(d), 9 * dt)) : d * ease;
    const wv = tr.widthAt(clamp(r.s, 0, tr.D));
    r.vl = clamp(r.vl, Math.min(0.2, wv / 2), Math.max(wv - 0.2, wv / 2));
  }
}

// Follow runner f for `secs` of race time; the worst frame-to-frame changes seen. A tight
// hairpin turns the camera quickly but steadily; what's checked is a change in how fast
// things move from one frame to the next (a jump), and the camera going further in a frame
// than the runner it follows.
function ride(race, cv, f, secs) {
  const dt = 1 / FPS, worst = { yaw: 0, turn: 0, hor: 0, cam: 0, px: 0, at: {} };
  cv.sc.follow = f; cv.cs = null; cv.lastF = null;
  for (const r of race.runners) r.vl = r.l; // (on screen the lanes have been easing all along)
  let prev = null, n = 0;
  const t1 = race.t + secs;
  while (race.t < t1 && !f.done) {
    const s0 = f.s;
    race.step(dt * SPEED);
    easeLanes(race, dt);
    cv.setCamera(dt);
    cv.lens(W, Hv);
    const hw = cv.hw(f.s), p = cv.proj(...cv.side(cv.at(f.s), clamp(f.vl - hw, -hw, hw)), cv.z(f.s));
    const now = { yaw: cv.yaw, hor: cv.cyS - cv.F * Math.tan(cv.pitch), x: cv.cam.x, y: cv.cam.y, p, ds: Math.abs(f.s - s0) };
    if (prev) {
      now.v = { yaw: angDiff(now.yaw, prev.yaw), hor: now.hor - prev.hor, px: p && prev.p ? [p.x - prev.p.x, p.y - prev.p.y] : null };
      // (the first few frames: the camera has just cut to this runner)
      if (prev.v && ++n > 3) {
        const m = {
          yaw: Math.abs(now.v.yaw - prev.v.yaw), turn: Math.abs(now.v.yaw),
          hor: Math.abs(now.v.hor - prev.v.hor),
          cam: Math.hypot(now.x - prev.x, now.y - prev.y) - now.ds * 1.5,
          px: now.v.px && prev.v.px ? Math.hypot(now.v.px[0] - prev.v.px[0], now.v.px[1] - prev.v.px[1]) : 0,
        };
        for (const k in m) if (m[k] > worst[k]) { worst[k] = m[k]; worst.at[k] = `at ${f.s.toFixed(0)} m`; }
      }
    }
    prev = now;
  }
  return worst;
}

// for a frame at 30 a second, run at 2x: a change of 0.05 radians a frame in how fast the
// camera turns, or turning more than a quarter of a radian in a frame; a change of 3 px a
// frame in how fast the horizon moves; the camera a third of a meter past the runner; a
// change of 25 px a frame in how fast the runner moves on screen
const LIMIT = { yaw: 0.05, turn: 0.25, hor: 3, cam: 0.35, px: 25 };

function check(course, divs, what) {
  const bad = [];
  for (const div of divs) {
    // from the gun, following the runners at both ends and the middle of the line
    const base = raceOn(course, div), byL = base.runners.map((r, i) => [r.l, i]).sort((a, b) => a[0] - b[0]);
    for (const pick of [0, 0.5, 1]) {
      const race = raceOn(course, div), f = race.runners[byL[Math.round(pick * (byL.length - 1))][1]];
      const w = ride(race, viewOf(race), f, 40);
      for (const k in LIMIT) if (w[k] > LIMIT[k]) bad.push(`${course.id} ${div} from the gun, runner ${pick} across: ${k} ${w[k].toFixed(3)} (${w.at[k]})`);
    }
    if (what !== 'start') {
      // through the sharpest bends of the race and over its sharpest crest, then the finish,
      // following the fourth runner in the pack
      const race = raceOn(course, div), cv = viewOf(race), tr = race.track;
      const K = [];
      for (let s = 200; s < tr.D - 60; s += 2) K.push([Math.abs(cv.at(s).k), s]);
      K.sort((a, b) => b[0] - a[0]);
      const spots = [];
      for (const [, s] of K) if (spots.length < 3 && spots.every(([x]) => Math.abs(x - s) > 150)) spots.push([s, 'the bend']);
      let crest = 0, cs = 0;
      for (let s = 200; s < tr.D - 100; s += 2) { const c = tr.elevAt(s) * 2 - tr.elevAt(s - 25) - tr.elevAt(s + 25); if (c > crest && spots.every(([x]) => Math.abs(x - s) > 60)) { crest = c; cs = s; } }
      if (crest > 0.5) spots.push([cs, 'the crest']);
      spots.push([tr.D - 50, 'the finish']);
      spots.sort((a, b) => a[0] - b[0]);
      for (const [s, what] of spots) {
        const lead = race.order[0];
        while (lead.s < s - 60 && !race.done) race.step(0.25);
        if (race.done) break;
        const f = race.order[Math.min(race.order.length - 1, 3)];
        const w = ride(race, cv, f, 12);
        for (const k in LIMIT) if (w[k] > LIMIT[k]) bad.push(`${course.id} ${div} through ${what} at ${s} m: ${k} ${w[k].toFixed(3)} (${w.at[k]})`);
      }
    }
  }
  return bad;
}

test('behind view: the camera runs smoothly from the gun around the sharpest bends, over the sharpest crest and to the finish, every cross country course', () => {
  const bad = [];
  for (const course of COURSES) bad.push(...check(course, ['hsB', 'colM']));
  assert.deepEqual(bad, []);
});

test('behind view: and with the camera set to high, your runner still whole in the picture', () => {
  const bad = [];
  VIEW.high = true;
  try {
    for (const id of ['mtsac', 'vcp', 'holmdel', 'crystal']) {
      const course = COURSES.find((c) => c.id === id);
      bad.push(...check(course, ['hsB']));
      const race = raceOn(course, 'hsB'), cv = viewOf(race), f = race.runners[0];
      for (let k = 0; k < 400; k++) race.step(0.1);
      cv.sc.follow = f; cv.cs = null; cv.setCamera(1 / FPS); cv.lens(W, Hv);
      const low = cv.proj(...cv.side(cv.at(f.s), 0), cv.z(f.s)), head = cv.proj(...cv.side(cv.at(f.s), 0), cv.z(f.s) + 1.8);
      if (!(low.y < Hv && head.y > 0)) bad.push(`${id}: feet at ${low.y.toFixed(0)}, head at ${head.y.toFixed(0)} of ${Hv}`);
    }
  } finally { VIEW.high = false; }
  assert.deepEqual(bad, []);
});

test('behind view: see-through runners fade in and out softly, and only those in front of yours', () => {
  const v = { seen: new WeakMap(), focusP: { x: 200, y: 300, k: 60, d: 8 }, sc: {} }, r = {}, dt = 1 / 60;
  const on = { x: 203, y: 330, k: 80, d: 5 }, beside = { x: 330, y: 330, k: 80, d: 5 }, behind = { x: 200, y: 290, k: 50, d: 9 };
  assert.equal(seeFade(v, r, beside, dt), 1); assert.equal(seeFade(v, r, behind, dt), 1);
  let was = 1;
  for (let k = 0; k < 90; k++) { const a = seeFade(v, r, on, dt); assert.ok(a <= was && was - a < 0.05, `a jump from ${was} to ${a}`); was = a; }
  assert.ok(was > 0.3 && was < 0.42, `${was}`);
  for (let k = 0; k < 120; k++) { const a = seeFade(v, r, beside, dt); assert.ok(a >= was && a - was < 0.05); was = a; }
  assert.equal(was, 1);
});

test('behind view: the camera runs smoothly from the gun, every track', () => {
  const bad = [];
  for (const course of TRACKS) bad.push(...check(course, ['colM'], 'start'));
  assert.deepEqual(bad, []);
});

test('behind view: no bend on a cross country course is tighter than the course is wide', () => {
  for (const course of COURSES) for (const div of ['hsB', 'colM', 'proW']) {
    const race = raceOn(course, div), P = chasePlan(race.plan, !!course.exact);
    for (let p = 0; p < P.lap; p++) {
      const r = 1 / Math.max(1e-9, Math.abs(P.K[p]));
      // (a bend is moved some 14 m at most, so one or two of the sharpest stay a little under what they're opened to)
      assert.ok(r > P.hwL[p] * 1.1, `${course.id} ${div}: a bend of ${r.toFixed(1)} m radius ${p} m into the lap, where the course is ${(P.hwL[p] * 2).toFixed(0)} m wide`);
    }
  }
});

// Easing the bends used to shrink whole loops away (Holyrood's 1,500 m lap to 1,067 m) and then space the lap out
// evenly again, so runners were drawn up to 870 m from where the course has them, at the wrong trees and fences.
test('behind view: every point of a cross country course is drawn where the course has it, whatever the field', () => {
  for (const course of COURSES) {
    const Ds = new Set(['hsB', 'colM', 'colW', 'proM', 'proW'].map((d) => raceDistance(course, d)));
    for (const D of Ds) for (const n of [42, 84, 217]) {
      const plan = buildPlan(course, new Track(course, D, { startWidth: clamp(16 + n * 0.32, 24, 90) })), P = chasePlan(plan, !!course.exact), L = plan.lap;
      const name = `${course.id} ${D} m, ${n} runners`;
      let far = 0, at = 0, len = 0, own = 0;
      const step = (Q, p) => Math.hypot(Q.X[(p + 1) % L] - Q.X[p], Q.Y[(p + 1) % L] - Q.Y[p]);
      // (Mt. SAC's 8K sets off, as wide as a start is, right into the tightest bend it has: a meter there is drawn a little longer)
      const gap = plan.open ? 0 : Math.max(0, step(plan, L - 1) - 1);
      for (let p = 0; p < L; p++) {
        const d = Math.hypot(P.X[p] - plan.X[p], P.Y[p] - plan.Y[p]);
        if (d > far) { far = d; at = p; }
        if (p === L - 1 && plan.open) continue;
        const e = step(P, p), e0 = step(plan, p);
        len += e; own += e0;
        // runners keep their speed, give or take, through an opened bend
        if (!gap) assert.ok(e > Math.min(0.7, e0 - 0.01) && e < Math.max(plan.link && course.id === 'mtsac' ? 1.42 : 1.35, e0 + 0.01), `${name}: a meter drawn as ${e.toFixed(2)} at ${p} m of the lap`);
      }
      assert.ok(far < 15 + gap / 2, `${name}: drawn ${far.toFixed(0)} m from its place at ${at} m of the lap`);
      // (as long as it is laid, where some of its meters are longer: Course.ease)
      assert.ok(Math.abs(len - (course.ease ? own : L)) < L * 0.035, `${name}: a lap of ${L} m drawn ${len.toFixed(0)} m long`);
    }
  }
});

test('behind view: the camera is never nearer the runner than 6.8 m around a bend, from either edge of every cross country course, comes to that smoothly and only ever straight back; tracks are as they were', () => {
  for (const course of [...COURSES, ...TRACKS]) {
    const race = raceOn(course, 'hsB'), cv = viewOf(race), tr = race.track, f = race.runners[0];
    cv.sc.follow = f;
    for (const k of [0.06, 0.5, 0.94]) {
      let last = null, step = 0; // how fast it closes in on them, m a meter run
      for (let s = 12; s < tr.D - 1; s += 0.25) {
        f.s = s; f.v = 5; f.l = f.vl = tr.widthAt(s) * k; cv.setCamera(0.05);
        const [x, y] = cv.side(cv.at(s), cv.lat), [ux, uy] = cv.side(cv.at(s - 7.5), cv.lat), at = `${course.id} at ${s} m, ${k} across`;
        const d = Math.hypot(cv.cam.x - x, cv.cam.y - y), was = Math.hypot(ux - x, uy - y);
        if (course.track) { assert.ok(Math.abs(d - was) < 1e-6, at); continue; }
        assert.ok(d > 6.7999 && d >= was - 1e-6, `${at}: ${d.toFixed(2)} m off`);
        if (was >= 7.4) assert.ok(d - was < 1e-6, `${at}: moved, though far enough off`);
        else if (was >= 6.8) assert.ok(d - was < 0.151, `${at}: moved ${(d - was).toFixed(2)} m`);
        if (was > 0.1) assert.ok(Math.abs(angDiff(Math.atan2(cv.cam.y - y, cv.cam.x - x), Math.atan2(uy - y, ux - x))) < 1e-6, `${at}: seen from another side`);
        if (last) { const v = d - last.d, w = was - last.was; if (last.v != null) step = Math.max(step, Math.abs(v - last.v) - Math.abs(w - last.w)); last = { d, was, v, w }; } else last = { d, was };
      }
      assert.ok(step < 0.05, `${course.id}, ${k} across: it stops with a jolt, ${step.toFixed(3)}`);
    }
  }
});

test("behind view: at the end of a start line across a slope the camera is raised to clear the bank, smoothly, and comes back down", () => {
  const v = Object.assign(Object.create(ChaseView.prototype), { gnd: {}, lift: 0, landFn: () => bank, at: () => 0, side: () => [7.5, 5], laneOf: () => 5 });
  const bank = (x, y) => (y > 3 ? 4 : 0), run = () => { v.lift = v.liftOf({ s: 0 }, 0, 5, 0, 2.35, 1.7, 1 - Math.exp(-4 / 60)); };
  for (let i = 0; i < 300; i++) { const was = v.lift; run(); assert.ok(v.lift >= was && v.lift - was < 0.25); }
  assert.ok(Math.abs(v.lift - 3.35) < 1e-3, `1.7 m over the bank: ${v.lift}`);
  v.landFn = () => () => 0;
  for (let i = 0; i < 300; i++) { const was = v.lift; run(); assert.ok(v.lift <= was && was - v.lift < 0.25); }
  assert.equal(v.lift, 0);
});

test('behind view: a held key turns the head bit by bit to 45 degrees, stops where it is told to, a stick or finger as far as it is pushed, and let go it is exactly where it was', () => {
  const course = COURSES.find((c) => c.id === 'vcp'), race = raceOn(course, 'hsB'), f = race.runners[0], deg = Math.PI / 180;
  f.s = 900; f.v = 0; f.l = f.vl = race.track.widthAt(900) / 2;
  for (const fps of [20, 60, 144]) {
    const cv = viewOf(race); cv.sc.follow = f;
    const turn = (gaze, t) => { cv.sc.gaze = gaze; for (let i = 0; i < Math.round(t * fps); i++) cv.setCamera(1 / fps); return cv.yaw; };
    const ahead = turn(0, 10), cam = { ...cv.cam }, to = (gaze, t) => angDiff(turn(gaze, t), ahead) / deg;
    const some = to(-2, 0.5), more = to(-2, 0.5), all = to(-2, 1);
    assert.ok(some > 8 && some < 15.01 && more > some + 13 && more < 30.01 && Math.abs(all - 45) < 0.1, `${fps}: ${some}, ${more}, ${all}`);
    assert.ok(Math.abs(to(0, 1)) < 1e-9, 'let go, ahead again');
    const at = to(2, 0.7), stay = to(3, 1), still = to(3, 3), on = to(2, 1.5);
    assert.ok(stay < at + 0.01 && stay > at - 4 && Math.abs(still - stay) < 0.01 && Math.abs(on + 45) < 0.1, `${fps}: ${at}, ${stay}, ${still}, ${on}`);
    // let go and pressed again on its way back: on from there, not back first
    to(0, 0.1); const part = angDiff(cv.yaw, ahead) / deg, again = to(2, 0.05); assert.ok(again < part + 6, `${fps}: ${part}, ${again}`);
    assert.ok(Math.abs(to(0.5, 1) + 22.5) < 0.01 && Math.abs(to(-1, 1) - 45) < 0.01);
    assert.ok(Math.abs(to(0, 1)) < 1e-9 && Math.hypot(cv.cam.x - cam.x, cv.cam.y - cam.y, cv.cam.z - cam.z) < 1e-6, 'and the lens itself stays where it was');
  }
});
