// Course ratings and performance ratings (js/sim/rating.js): the course factors, that the
// same runner rates the same on a hilly course, a flat course and the track, for either
// sex and in any event, the conditions, and that old saves and records books get ratings.
// Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const RT = await import('../js/sim/rating.js');
const { COURSES, TRACKS, courseById, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor, BASE_LEVEL } = await import('../js/game/fields.js');
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js');
const Rec = await import('../js/game/records.js');
const { HS_TEAMS } = await import('../js/data/names.js');

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

test('ratings: course factors come from the cost model and make sense', () => {
  for (const c of COURSES) {
    const cr = RT.courseRating(c, raceDistance(c, 'hsB'));
    assert.ok(cr.k > 0.97 && cr.k < 1.25, `${c.id}: ${cr.k}`);
    assert.ok(Number.isFinite(cr.sec5k));
  }
  const k = (id) => RT.courseRating(id, 5000).k;
  // a track is the reference; the Belgrade lawns are fast; Van Cortlandt's hills and the
  // English National's mud are not
  for (const t of TRACKS.filter((t) => !t.indoor)) assert.ok(Math.abs(RT.courseRating(t, 5000).k - 1) < 0.005, t.id);
  // indoors is slower: about 1% on a banked 200 m, more at Albuquerque's altitude, more the longer the race
  const ki = (id, D) => RT.courseRating(id, D).k;
  assert.ok(ki('armory', 3000) > 1.008 && ki('armory', 3000) < 1.015);
  assert.ok(ki('abq', 5000) > ki('abq', 1609) + 0.01 && ki('abq', 5000) > ki('armory', 5000) + 0.01);
  assert.ok(k('balboa') < k('vcp') && k('lavern') < k('holmdel'));
  assert.ok(k('parliament') > 1.08 && k('moesgaard') > 1.1);
  assert.ok(k('belgrade') < 1.01);
  // the parts add up, and hills are most of Van Cortlandt's
  const v = RT.courseRating('vcp', 4023);
  assert.ok(Math.abs(Object.values(v.parts).reduce((s, x) => s + x, 0) - (v.k - 1)) < 1e-9);
  assert.ok(v.parts.hills > 0.01 && v.parts.mud > 0.005);
  assert.match(RT.courseLine(v, 'a flat track'), /^\d+ s slower than a flat track over 5K$/);
  assert.equal(RT.slowText(-13), '13 s faster'); assert.equal(RT.slowText(0), 'Same as a track'); assert.equal(RT.slowText(65), '1:05 slower');
});

test('ratings: the points scale is the World Athletics men\'s 5000 m table', () => {
  assert.equal(RT.waPoints(840.02), 1000); // 14:00.02 is 1000 points in the 2025 tables
  assert.equal(RT.waPoints(1060.54), 400);
  assert.equal(RT.waPoints(2000), 0);
  assert.ok(Math.abs(RT.pointsTo5k(800) - 903.4) < 0.5);
  // faster is more points, on any course
  const a = RT.rate(16 * 60, { course: 'holmdel', D: 5000 }), b = RT.rate(16 * 60 + 20, { course: 'holmdel', D: 5000 });
  assert.ok(a.pts > b.pts && a.t5 < b.t5);
  // the same time is worth more on a harder course, and on a hot or windy day
  assert.ok(RT.rate(16 * 60, { course: 'vcp', D: 5000 }).pts > RT.rate(16 * 60, { course: 'balboa', D: 5000 }).pts);
  const vcp = courseById('vcp');
  const cool = RT.rate(16 * 60, { course: vcp, D: 5000, day: { temp: 12 } }), hot = RT.rate(16 * 60, { course: vcp, D: 5000, day: { temp: 28 } });
  const windy = RT.rate(16 * 60, { course: vcp, D: 5000, day: { temp: 12, wind: { speed: 7, to: 1 } } });
  assert.ok(hot.pts > cool.pts && hot.day > 1.03, `${hot.pts} ${cool.pts}`);
  assert.ok(windy.day > 1 && windy.pts > cool.pts);
  // a track time on a track rates as itself
  const t = RT.rate(15 * 60, { course: 'hayward', D: 5000, day: { temp: 15 } });
  assert.ok(Math.abs(t.flat - 900) < 0.5 && Math.abs(t.t5 - 900) < 0.5);
});

// one field, raced over several courses and on the track: each runner's ratings should agree
function raceAll(divKey, ents, teams, runs, { weather = false } = {}) {
  const per = {};
  for (const [course, D, seed] of runs) {
    const tier = divKey.startsWith('hs') ? 'hs' : divKey.startsWith('col') ? 'college' : 'pro';
    const r = new Race({ course: courseById(course), divKey, distance: D, entrants: ents, teams, scoring: scoringFor(tier), seed, raceDay: true, ...(weather ? {} : { weather: false }) });
    r.simulateToEnd(0.3);
    const rr = RT.rateRace(r);
    const key = `${course}:${D}`;
    for (const f of r.finishers) ((per[f.ath.id] ||= {})[key] ||= []).push(rr.by.get(f.ath.id).pts);
  }
  return per;
}
const avgOf = (per, key) => Object.fromEntries(Object.entries(per).map(([id, m]) => [id, mean(m[key])]));

test('ratings: the same runner rates the same at Van Cortlandt, on a flat course and on the track', () => {
  const field = makeField(new RNG(5), { divKey: 'hsB', nTeams: 10, level: BASE_LEVEL.hs + 3 });
  const per = raceAll('hsB', field.entrants, field.teams, [['vcp', 4023, 1], ['vcp', 4023, 2], ['lavern', 5000, 1], ['lavern', 5000, 2], ['hayward', 5000, 1], ['hayward', 3200, 1]]);
  const vcp = avgOf(per, 'vcp:4023'), flat = avgOf(per, 'lavern:5000'), trk = avgOf(per, 'hayward:5000'), t32 = avgOf(per, 'hayward:3200');
  const ids = Object.keys(per);
  const bias = (a, b) => mean(ids.map((id) => a[id] - b[id]));
  // the field as a whole: within about 5 s per 5 km (15 points)
  assert.ok(Math.abs(bias(vcp, flat)) < 15, `VCP vs LaVern ${bias(vcp, flat)}`);
  assert.ok(Math.abs(bias(vcp, trk)) < 18, `VCP vs track ${bias(vcp, trk)}`);
  assert.ok(Math.abs(bias(t32, trk)) < 18, `3200 vs 5000 ${bias(t32, trk)}`);
  // and runner by runner, the times differ by a minute but the ratings don't
  const diffs = ids.map((id) => Math.abs(vcp[id] - flat[id]));
  assert.ok(mean(diffs) < 25, `mean runner difference ${mean(diffs)}`);
  // with live weather (rain, wind swinging mid-race) the ratings still agree, a little more loosely
  const perW = raceAll('hsB', field.entrants, field.teams, [['vcp', 4023, 1], ['vcp', 4023, 2], ['lavern', 5000, 1], ['lavern', 5000, 2]], { weather: true });
  const bW = bias(avgOf(perW, 'vcp:4023'), avgOf(perW, 'lavern:5000'));
  assert.ok(Math.abs(bW) < 35, `with weather, VCP vs LaVern ${bW}`);
  // the ratings still spread the field out (they aren't flattening everyone)
  const pts = ids.map((id) => flat[id]);
  assert.ok(Math.max(...pts) - Math.min(...pts) > 150);
});

test('ratings: men and women of the same ability rate the same, in college events and over the country', () => {
  const fm = makeField(new RNG(9), { divKey: 'colM', nTeams: 8, level: BASE_LEVEL.college });
  // the same runners as women: identical ratings, so the same ability
  const fw = { teams: fm.teams, entrants: fm.entrants.map((e) => ({ ...e, ath: { ...e.ath, id: e.ath.id + 'w', sex: 'F' } })) };
  const pm = raceAll('colM', fm.entrants, fm.teams, [['apalachee', 8000, 3], ['hayward', 1500, 3], ['hayward', 10000, 3]]);
  const pw = raceAll('colW', fw.entrants, fw.teams, [['apalachee', 6000, 3], ['hayward', 1500, 3], ['hayward', 10000, 3]]);
  const all = (per) => mean(Object.values(per).flatMap((m) => Object.values(m).flat()));
  assert.ok(Math.abs(all(pm) - all(pw)) < 20, `men ${all(pm)} women ${all(pw)}`);
  for (const per of [pm, pw]) {
    const ev = (k) => mean(Object.values(per).flatMap((m) => m[k] || []));
    const [xc] = Object.keys(Object.values(per)[0]).filter((k) => k.startsWith('apalachee'));
    assert.ok(Math.abs(ev(xc) - ev('hayward:10000')) < 20, `XC ${ev(xc)} vs 10,000 ${ev('hayward:10000')}`);
    assert.ok(Math.abs(ev('hayward:1500') - ev('hayward:10000')) < 25, `1500 ${ev('hayward:1500')} vs 10,000 ${ev('hayward:10000')}`);
  }
});

test('ratings: career results carry a rating, and old saves get one', () => {
  const c = K.newCareer({ first: 'Rate', last: 'Me', sex: 'M', region: 'Northeast', school: HS_TEAMS.Northeast[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack' });
  let e;
  while ((e = K.current(c)) && e.type !== 'meet') { K.advanceWeek(c); K.nextWeek(c); }
  K.advanceWeek(c);
  const race = K.buildMeet(c, e.meet);
  race.simulateToEnd(0.3);
  const out = K.recordMeet(c, race, e.meet);
  const h = c.history[c.history.length - 1];
  assert.ok(h.rating && h.rating.pts > 0 && h.rating.flat > 0 && !h.rating.est, JSON.stringify(h.rating));
  assert.ok(out.lines.some((l) => /^Rating \d+: worth/.test(l)), out.lines.join('\n'));
  // a save from before ratings: the history has times but no ratings
  const old = JSON.parse(JSON.stringify(c));
  for (const x of old.history) delete x.rating;
  old.history.push({ s: 1, tier: 'hs', year: 1, week: 30, meet: 'Old Invitational', key: 'old', course: 'vcp', dist: 4023, of: 80, place: 12, time: 14 * 60 });
  old.history.push({ s: 1, tier: 'hs', year: 1, week: 40, meet: 'Old track meet', key: 'topen', course: 'hilmer', venue: 'Somewhere HS', dist: 1600, event: 1600, track: true, of: 12, place: 3, time: 4 * 60 + 40 });
  old.history.push({ s: 1, tier: 'hs', meet: 'DNS meet', key: 'x', course: 'vcp', place: null, why: 'injured' });
  localStorage.setItem('harrier.career', JSON.stringify(old));
  const m = K.loadCareer();
  const rated = m.history.filter((x) => x.rating);
  assert.equal(rated.length, m.history.filter((x) => x.time).length);
  assert.ok(m.history.find((x) => x.meet === 'Old Invitational').rating.est);
  assert.ok(m.history.find((x) => x.meet === 'Old track meet').rating.ev === 1600);
  // a 4:40 1600 and a 14:00 2.5 miles at Van Cortlandt are both decent high school runs
  for (const x of rated) assert.ok(x.rating.pts > 150 && x.rating.pts < 900, `${x.meet}: ${x.rating.pts}`);
  localStorage.removeItem('harrier.career');
});

test('ratings: the records book keeps an all-time list by rating, and old books get one', () => {
  localStorage.removeItem('harrier.records');
  const rng = new RNG(4);
  for (const [id, D] of [['vcp', 4023], ['hayward', 1600]]) {
    const f = makeField(rng, { divKey: 'hsG', nTeams: 4 });
    const r = new Race({ course: courseById(id), divKey: 'hsG', distance: D, entrants: f.entrants, teams: f.teams, scoring: scoringFor('hs'), seed: 3, raceDay: true });
    r.simulateToEnd(0.4);
    Rec.recordRace(r, { mode: 'quick' });
  }
  const list = Rec.ratedList('hsG');
  assert.ok(list.length >= 20 && list.length <= 25);
  assert.ok(list.every((x, i) => i === 0 || x.r <= list[i - 1].r));
  assert.ok(list.some((x) => x.venue === 'vcp') && list.some((x) => x.venue === 'hayward'));
  assert.ok(Rec.topList('vcp', 'hsG', 4023).every((e) => e.r > 0));
  // a book from before ratings: marks without ratings, no list
  const old = { v: 1, marks: { 'holmdel|hsB|5000': [{ t: 16 * 60 + 5, n: 'Old Timer', tm: 'X', d: '2025-10-01', m: 'quick', mt: '', y: '', pl: 1, me: 0 }] }, meets: {}, pbs: {}, venues: {} };
  localStorage.setItem('harrier.records', JSON.stringify(old));
  const b = Rec.loadBook();
  assert.ok(b.marks['holmdel|hsB|5000'][0].r > 0);
  assert.equal(Rec.ratedList('hsB', b)[0].n, 'Old Timer');
  localStorage.removeItem('harrier.records');
});

test('ratings: a steeplechase and an 800 rate against the flat events fairly', () => {
  // the same ability: a steeple about 6.9% (men) / 5.8% (women) slower than a flat 3000
  for (const [sex, k] of [['M', 1.069], ['F', 1.058]]) {
    const flat = RT.rate(480, { course: 'hayward', D: 3000, sex }), sc = RT.rate(480 * k, { course: 'hayward', D: 3001, sex });
    assert.ok(Math.abs(flat.pts - sc.pts) <= 2, `${sex}: ${flat.pts} vs ${sc.pts}`);
    assert.equal(sc.ev, 3001);
    assert.match(RT.flatText(sc), /steeplechase/);
  }
  // a career entry stores the steeple as 3000 m run with event 3001: rated as a steeple
  assert.equal(RT.rate(513, { course: 'hayward', D: 3000, ev: 3001 }).ev, 3001);
  // an 800 isn't rated as if run at even effort
  const a = RT.rate(106, { course: 'hayward', D: 800 }), b = RT.rate(106 / 1.085, { course: 'hayward', D: 800, ev: 0 });
  assert.ok(Math.abs(a.pts - b.pts) <= 2);
});
