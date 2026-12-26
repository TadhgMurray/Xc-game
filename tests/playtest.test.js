// Faults found by playing the game in a browser (menus, races, a season), one test each.
import test from 'node:test';
import assert from 'node:assert/strict';

const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Track } = await import('../js/sim/track.js');
const { commentary } = await import('../js/sim/commentary.js');
const { buildMpRace } = await import('../js/ui/quickMulti.js');

const HUM = [{ pid: 'pa', name: 'Ana Ortiz', kit: 'red', level: 'star', str: 'allround' }];
const race = () => buildMpRace({ kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 99 }, HUM);

test('the next stretch on the sign is never the one you are on', () => {
  for (const c of COURSES) for (const div of ['hsB', 'proM']) {
    const t = new Track(c, raceDistance(c, div));
    for (let s = 0; s < t.D; s += 20) assert.notEqual(t.nextSection(s)?.name, t.sectionAt(s).name, `${c.id} ${div} at ${s} m`);
  }
});

test('who goes with your move reads as a list', () => {
  const said = (n) => {
    const R = race(), P = R.humans[0], from = R.events.length;
    R.t = 30;
    R.moveLogs.set(P, { t: 20, yes: R.runners.filter((r) => r !== P).slice(0, n), no: 0 });
    commentary(R);
    return R.events.slice(from).map((e) => e.text).find((x) => /with you/.test(x));
  };
  assert.match(said(1), /^[^,]+ goes with you\.$/);
  assert.match(said(2), /^[^,]+ and [^,]+ go with you\.$/);
  assert.match(said(5), /^[^,]+, [^,]+ and 3 more go with you\.$/);
});

test('a 5000 opens with 200 m, which is never called a lap', async () => {
  const { raceReport } = await import('../js/ui/results.js');
  const R = buildMpRace({ kind: 'track', place: 'hayward', div: 'proM', ev: 5000, field: 'inv', weather: 'live', seed: 7 }, HUM);
  assert.equal(R.splitAt[0], 200, 'the first split is half a lap');
  R.simulateToEnd(0.6);
  const you = raceReport(R, null).find((x) => /Laps/.test(x)) ?? '', P = R.humans[0];
  assert.match(you, / at 200 m/);
  assert.equal(Number(/Laps ([\d.]+) to/.exec(you)?.[1]), Number(Math.min(...P.splits.slice(1).map((t, i) => t - P.splits[i])).toFixed(1)), you);
  assert.ok(!R.events.some((e) => /^200 m:.* lap\.$/.test(e.text)));
});

test('the kick is not offered while you are blown up, and is once your legs are back', async () => {
  const { nextMoment } = await import('../js/sim/moments.js');
  const R = race(), P = R.humans[0];
  Object.assign(P.ctrl, { auto: false, follow: false });
  P.s = R.D - 150; P.moment = null; P.bonk = true;
  nextMoment(R, P);
  assert.equal(P.moment, null);
  P.bonk = false; nextMoment(R, P);
  assert.equal(P.moment?.k, 'kick');
  P.bonk = true; nextMoment(R, P);
  assert.equal(P.moment, null, 'an offer already up goes too');
});

test('a cross country distance is in miles only where the course was laid out in them', async () => {
  const { xcDist } = await import('../js/data/courses.js');
  assert.deepEqual([4023, 4748, 5000, 10010, 5970].map(xcDist), ['2.5 mi', '2.95 mi', '5K', '10.01 km', '5.97 km']);
});

test('out on your own in front, the splits say how far clear you are', () => {
  const R = race(), P = R.humans[0];
  for (let i = 0; i < 9000 && !P.done; i++) { P.ctrl.surge = true; P.w = P.ph.dprime; R.step(0.1); }
  const said = R.events.map((e) => e.text ?? e.msg ?? '').filter((t) => /you're 1st/.test(t));
  assert.ok(said.length > 1, 'you led');
  assert.match(said.at(-1), /you're 1st, [\d.]+ s clear\./);
});

test('no tree or bush stands inside the tapes, on any part of the course it is near', async () => {
  const { ChaseView } = await import('../js/render/chase.js'), { chasePlan } = await import('../js/render/chasePlan.js');
  const { loadLidar, lidarPending, lidarOf } = await import('../js/render/lidar.js');
  const { COURSES, raceDistance } = await import('../js/data/courses.js'), { Race } = await import('../js/sim/race.js');
  const { makeField, scoringFor } = await import('../js/game/fields.js'), { RNG } = await import('../js/util.js');
  // (where laps run side by side the start of one is far wider than the other: 19 trunks stood in the 5K's start here)
  for (const [id, divKey] of [['angelmounds', 'hsB'], ['iveyredmon', 'colM'], ['wollaton', 'colW']]) {
    loadLidar(id); while (lidarPending(id)) await new Promise((r) => setTimeout(r, 20));
    assert.ok(lidarOf(id), id);
    const course = COURSES.find((c) => c.id === id), f = makeField(new RNG(3), { divKey, nTeams: 4 });
    const race = new Race({ course, divKey, distance: raceDistance(course, divKey), entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 3 });
    const cv = Object.create(ChaseView.prototype), tr = race.track;
    cv.sc = { race, track: tr, course, theme: course.theme, treeKinds: [course.theme.trees], follow: race.runners[0], timeScale: 1 };
    Object.assign(cv, chasePlan(race.plan), { geom: null, indoor: false, aTrees: new Map() });
    cv.plant();
    let n = 0;
    for (const cell of cv.aTrees.values()) for (const t of cell) {
      n++;
      for (let s = 0; s <= tr.D; s += 2) {
        const p = (tr.offset + s) % tr.lap;
        assert.ok(Math.hypot(cv.X[p] - t.x, cv.Y[p] - t.y) >= tr.widthAt(s) / 2, `${id}: a tree on the course at ${s} m`);
      }
    }
    assert.ok(n > 1000, id);
  }
});

test('no stretch of a course goes by a working name', async () => {
  const { COURSES } = await import('../js/data/courses.js');
  for (const c of COURSES) for (const x of c.s ?? []) assert.ok(!/\b[A-Z]{4,}\b/.test(x[2]), `${c.id}: ${x[2]}`);
});

test("a question on a phone doesn't hide what your coach calls, or your plan's reminder", async () => {
  // (at the foot of a climb the hill's question is always up: the call was readable for half a second of its twelve)
  const { readFileSync } = await import('node:fs'), css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const hid = [...css.matchAll(/([^{}]*\.coach-call[^{}]*)\{([^}]*)\}/g)].filter((m) => /display:\s*none/.test(m[2]) && /\.coach-call\s*(,|$)/.test(m[1].trim()));
  assert.ok(hid.length, 'an open board does'); for (const m of hid) assert.doesNotMatch(m[1], /\.moment/);
});

test("your coach doesn't tell you you're with the leaders from the back of a big pack", async () => {
  const { newsFor } = await import('../js/game/myCoach.js');
  const R = race(), P = R.humans[0];
  for (let i = 0; i < 200; i++) R.step(0.1);
  // the whole field two meters apart, you 75th and then 3rd
  const say = (/** @type {number} */ n) => { const o = R.runners.filter((r) => r !== P); o.splice(n - 1, 0, P); o.forEach((r, i) => { r.s = 900 - i * 2; r.v = 5; }); R.order = o; return newsFor(R, P).gap; };
  assert.equal(say(75), "You're 75th. It's all one pack, 30 seconds to the front.");
  assert.equal(say(3), "You're 3rd, and you're with the leaders.");
});
