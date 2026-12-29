// Career mode: the spring track season (high school, college, the pros), events and
// doubles, PRs, qualifying, recruiting and old saves. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { outOf } from '../js/game/scratches.js';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const T = await import('../js/game/track.js');
const R = await import('../js/game/recruiting.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const { TRACK_EVENTS, TRACKS, courseById } = await import('../js/data/courses.js');

const DT = 0.6;
const make = (o = {}) => K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', ...o });
const boost = (c, d) => { for (const k of Object.keys(c.ath.a)) c.ath.a[k] = Math.min(99, c.ath.a[k] + d); };

// race every week of the track season, simulating each meet (both races of a double)
function playTrack(c) {
  let st = 'ok', meets = 0;
  while (st === 'ok') {
    const e = K.current(c);
    K.advanceWeek(c);
    if (e.type === 'meet' && !K.meetSkipped(c, e)) { T.simMeet(c, e.meet, DT); meets++; }
    st = K.nextWeek(c);
  }
  return { st, meets };
}

test('track: a full high school track season after cross country', () => {
  const c = make();
  c.year = 3; boost(c, 14);
  c.wi = c.sched.length; // the cross country season is over
  assert.equal(c.part, 'xc');
  assert.ok(T.canStartTrack(c));
  assert.ok(T.startTrack(c, [1600, 3200]));
  assert.equal(c.part, 'track');
  assert.deepEqual(c.track.events, [1600, 3200]);
  const meets = c.sched.filter((e) => e.type === 'meet').map((e) => e.meet);
  assert.ok(meets.length >= 6 && meets.length <= 8, `${meets.length} meets`);
  assert.ok(meets.every((m) => courseById(m.course)?.track), 'every meet is on a track');
  assert.ok(meets.some((m) => m.big && ['hilmer', 'drake', 'hayward'].includes(m.course) && !m.venue), 'a big relays meet in a real stadium');
  assert.ok(meets.some((m) => m.key === 'tstate' && m.needs === 'tsect') && meets.some((m) => m.key === 'tnats' && m.course === 'hayward' && m.needs === 'tstate'));
  const { st, meets: raced } = playTrack(c);
  assert.equal(st, 'season-end');
  assert.ok(raced >= 4, `raced ${raced} meets`);
  const rows = K.seasonSummary(c);
  assert.ok(rows.length >= raced && rows.every((h) => h.track && TRACK_EVENTS.hs.includes(h.event)), 'the season summary is the track season');
  assert.ok(rows.some((h) => h.event === 1600 && h.place) && rows.some((h) => h.event === 3200 && h.place), 'doubled at the meets that allow it');
  for (const h of rows) if (h.place) assert.ok(h.time > 200 && h.time < 900 && h.dist === h.event, JSON.stringify(h));
  // personal records and season bests
  for (const ev of [1600, 3200]) {
    const best = Math.min(...rows.filter((h) => h.event === ev && h.time).map((h) => h.time));
    assert.equal(c.track.prs[ev].time, best, `PR for the ${ev}`);
    assert.equal(T.seasonBest(c, ev).time, best);
  }
  // the 1600 and 3200, plus the mile or 2 mile if a meet that holds those (nationals) was reached
  const recs = T.records(c).map((r) => r.ev);
  assert.ok(recs.includes(1600) && recs.includes(3200) && recs.every((e) => [1600, 3200, 1609, 3219].includes(e)), JSON.stringify(recs));
  // qualifying: state only in events that came through the sectional
  // (a runner who qualified can still miss it hurt: the summary then says why)
  const missed = rows.some((h) => h.key === 'tstate' && !h.place && h.why);
  for (const ev of [1600, 3200]) {
    const ran = rows.some((h) => h.key === 'tstate' && h.event === ev && h.place);
    if (ran) assert.ok(c.qual['tsect:' + ev], `state in the ${ev} only if qualified`);
    else assert.ok(!c.qual['tsect:' + ev] || missed, `qualified for state in the ${ev} but missed it with no reason`);
  }
  // the school year ends after the track season
  assert.equal(K.endSeason(c), 'next');
  assert.equal(c.part, 'xc');
  assert.equal(c.year, 4);
  assert.ok(!c.sched.some((e) => e.meet?.track), 'back to a cross country calendar');
  assert.ok(c.track.prs[1600], 'PRs carry over');
});

test('track: qualifying by place or by time', () => {
  const c = make();
  while (outOf(c, 'tsect', 1600) || outOf(c, 'tsect', 3200)) c.seed++; // (a season nobody scratches in: see scratches.test.js)
  c.wi = c.sched.length;
  T.startTrack(c, [1600, 3200]);
  const sect = c.sched.findIndex((e) => e.meet?.key === 'tsect');
  const state = c.sched.find((e) => e.meet?.key === 'tstate');
  c.wi = sect; c.weekInjured = false; c.ath.injury = 0;
  const cur = T.beginMeet(c, c.sched[sect].meet);
  assert.deepEqual(cur.events, [1600, 3200], 'a double at the sectional');
  // 6th in the 1600 but under the state standard; 9th and slow in the 3200
  cur.done = { 1600: { place: 6, time: T.STANDARDS.state.hsB[1600] - 1 }, 3200: { place: 9, time: 640 } };
  const out = T.finishTrackMeet(c, c.sched[sect].meet);
  assert.ok(c.qual['tsect:1600'] && c.qual['tsect:1600How'] === 'time');
  assert.equal(c.qual['tsect:3200'], false);
  assert.ok(out.lines.some((l) => /standard/.test(l)) && out.lines.some((l) => /Not enough/.test(l)));
  assert.equal(K.meetSkipped(c, state), false);
  c.wi = c.sched.indexOf(state);
  assert.deepEqual(T.trackEntry(c, state.meet, { injured: false }).events, [1600], 'only the qualified event at state');
  // top-four by place
  c.wi = sect;
  const cur2 = T.beginMeet(c, c.sched[sect].meet);
  cur2.done = { 1600: { place: 4, time: 400 }, 3200: { place: 5, time: 900 } };
  T.finishTrackMeet(c, c.sched[sect].meet);
  assert.equal(c.qual['tsect:1600How'], 'place');
  assert.equal(c.qual['tsect:3200'], false);
  // nobody through: state is skipped
  c.wi = sect;
  const cur3 = T.beginMeet(c, c.sched[sect].meet);
  cur3.done = { 1600: { place: 12, time: 400 }, 3200: { place: 12, time: 900 } };
  T.finishTrackMeet(c, c.sched[sect].meet);
  assert.equal(K.meetSkipped(c, state), true);
  // the big relays meet is one event: your main one
  const relays = c.sched.find((e) => e.meet?.key === 'trelays').meet;
  assert.deepEqual(T.trackEntry(c, relays, { injured: false }).events, [1600]);
  assert.deepEqual(T.trackEntry(c, relays, { injured: true }).events, []);
});

test('track: a college season, the NCAA list, First Round and final', () => {
  const c = make({ sex: 'F', talent: 'phenom' });
  c.year = 4; c.wi = c.sched.length;
  K.endSeason(c);
  K.goToCollege(c, K.collegeOffers(c)[0]);
  boost(c, 36); // strong enough to run under the standard even when races go tactical
  c.wi = c.sched.length;
  assert.ok(T.startTrack(c, [5000, 10000]));
  const meets = c.sched.filter((e) => e.type === 'meet').map((e) => e.meet);
  assert.ok(meets.length >= 6 && meets.length <= 8);
  assert.ok(meets.some((m) => m.key === 'tregional' && m.needs === 'tlist') && meets.some((m) => m.key === 'tncaa' && m.course === 'hayward' && m.needs === 'tregional'));
  // an early relays meet (Texas or Mt. SAC), a late one (Penn or Drake, the same weekend) and Payton Jordan
  assert.ok(meets.some((m) => ['Texas Relays', 'Mt. SAC Relays'].includes(m.name)) && meets.some((m) => ['Penn Relays', 'Drake Relays'].includes(m.name)));
  assert.ok(meets.some((m) => m.key === 'tpj' && m.course === 'stanford'));
  const { st } = playTrack(c);
  assert.equal(st, 'season-end');
  const rows = K.seasonSummary(c);
  assert.ok(rows.every((h) => h.track && TRACK_EVENTS.college.includes(h.event)));
  assert.ok(c.track.prs[5000] && c.track.prs[10000], 'PRs in both events');
  // the First Round list: a season best under the standard
  const std = T.STANDARDS.ncaa.colW;
  const onList = [5000, 10000].some((ev) => { const sb = rows.filter((h) => h.event === ev && h.time && !['tregional', 'tncaa'].includes(h.key)); return sb.some((h) => h.time <= std[ev]); });
  assert.equal(!!c.qual.tlist, onList);
  const ran = (k) => rows.some((h) => h.key === k && h.place);
  assert.ok(!ran('tregional') || onList, 'First Round only from the list');
  assert.ok(ran('tregional') || !onList || rows.some((h) => h.key === 'tregional' && ['injured', 'resting'].includes(h.why)), 'on the list: you race the First Round');
  assert.ok(!ran('tncaa') || c.qual.tregional, 'the final only for First Round qualifiers');
  for (const h of rows.filter((x) => x.key === 'tncaa' && x.place)) assert.ok(c.qual['tregional:' + h.event], 'and only in the events that got through');
  if (!rows.some((h) => ['injured', 'resting'].includes(h.why))) assert.ok(onList, 'a runner this good makes the list');
  assert.equal(K.endSeason(c), 'offseason');
  assert.ok(K.stayInSchool(c));
  assert.equal(c.part, 'xc');
});

test('track: a pro summer season, and the generic meet calls work on a track', () => {
  const c = make();
  c.year = 4; c.wi = c.sched.length; K.endSeason(c);
  K.goToCollege(c, K.collegeOffers(c)[0]);
  c.wi = c.sched.length; c.colSeasons = 3; K.endSeason(c);
  K.turnPro(c);
  c.wi = c.sched.length;
  assert.ok(T.startTrack(c, [1500]));
  // K.buildMeet / K.recordMeet hand a track meet to the track season
  const i = c.sched.findIndex((e) => e.type === 'meet');
  c.wi = i;
  K.advanceWeek(c);
  const e = c.sched[i];
  const r = K.buildMeet(c, e.meet);
  assert.ok(r.course.track && r.D === 1500 && r.runners.length >= 12 && r.runners.length <= 16);
  r.simulateToEnd(DT);
  const out = K.recordMeet(c, r, e.meet);
  assert.ok(c.track.prs[1500] && out.lines.length);
  K.nextWeek(c);
  const { st } = playTrack(c);
  assert.equal(st, 'season-end');
  const rows = K.seasonSummary(c);
  assert.ok(rows.length >= 4 && rows.filter((h) => h.place).length >= 1, 'four meets on the summer circuit');
  assert.equal(K.endSeason(c), 'next');
  assert.equal(c.year, 2);
});

test('track: the big meets are in their real stadiums', () => {
  assert.equal(TRACKS.filter((t) => !t.indoor).length, 11);
  for (const t of TRACKS) {
    assert.ok(t.track && courseById(t.id) === t, `${t.id} is a track and its id is its own`);
    assert.ok(t.stands.every((s) => s.length === 5 && s[0] < s[1] && s[0] >= 0 && s[1] <= (t.lap || 400) && ['grand', 'open', 'bleach', 'berm', 'arena'].includes(s[4])), `${t.id} stands`);
  }
  // high school: Arcadia for everyone, the Penn Relays in the Northeast
  const ne = make({ region: 'Northeast', school: HS_TEAMS.Northeast[0] });
  ne.wi = ne.sched.length; T.startTrack(ne, [3200]);
  const hs = ne.sched.filter((e) => e.type === 'meet').map((e) => e.meet);
  assert.ok(hs.some((m) => m.key === 'tarcadia' && m.course === 'arcadia') && hs.some((m) => m.key === 'trelays' && m.name === 'Penn Relays' && m.course === 'franklinfield'));
  assert.ok(hs.every((m) => courseById(m.course)?.track));
  // pros: Payton Jordan, the NYC Grand Prix, Bislett, Monaco and Zurich
  const c = make();
  c.year = 4; c.wi = c.sched.length; K.endSeason(c);
  K.goToCollege(c, K.collegeOffers(c)[0]);
  c.wi = c.sched.length; c.colSeasons = 3; K.endSeason(c);
  K.turnPro(c);
  c.history.push(/** @type {any} */ ({ s: c.season, tier: 'pro', track: true, event: 5000, time: 785, place: 3 })); // (the Diamond League asks for a time)
  c.wi = c.sched.length; T.startTrack(c, [5000]);
  const pro = c.sched.filter((e) => e.type === 'meet').map((e) => e.meet.course);
  for (const id of ['stanford', 'icahn', 'bislett', 'louis2', 'letzigrund']) assert.ok(pro.includes(id), id);
});

test('track: fields are the right size and doubles cost a little', () => {
  const c = make();
  boost(c, 10);
  c.wi = c.sched.length;
  T.startTrack(c, [1600, 3200]);
  const i = c.sched.findIndex((e) => e.meet?.key === 'tinvite');
  c.wi = i; c.weekInjured = false; c.ath.injury = 0;
  const m = c.sched[i].meet;
  const r1 = T.buildTrackRace(c, m, 1600), r2 = T.buildTrackRace(c, m, 3200);
  for (const r of [r1, r2]) assert.ok(r.runners.length >= 12 && r.runners.length <= 16, `${r.runners.length} runners`);
  const f = (r) => r.runners.find((x) => x.ath.id === 'me');
  assert.ok(f(r1) && f(r2), 'you race both');
  assert.ok(Object.keys(r1.teams).length === new Set(r1.runners.map((x) => x.teamId)).size, 'only the teams that race');
  // college 10,000: a bigger field
  const col = make({ talent: 'phenom' });
  col.year = 4; col.wi = col.sched.length; K.endSeason(col); K.goToCollege(col, K.collegeOffers(col)[0]);
  col.wi = col.sched.length; T.startTrack(col, [10000]);
  const j = col.sched.findIndex((e) => e.meet?.key === 'topen');
  col.wi = j; col.weekInjured = false; col.ath.injury = 0;
  const r10 = T.buildTrackRace(col, col.sched[j].meet, 10000);
  assert.ok(r10.runners.length >= 20 && r10.runners.length <= 24, `${r10.runners.length} in the 10,000`);
});

test('track: high school track PRs feed recruiting', () => {
  const c = make();
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 62;
  c.year = 3;
  const before = R.recruitScore(c);
  T.ensureTrack(c).prs[1600] = { time: 251, s: c.season, tier: 'hs', year: 3, meet: 'State championship', venue: 'Drake Stadium' };
  c.history.push({ s: c.season, tier: 'hs', year: 3, week: 11, meet: 'State championship', key: 'tstate', course: 'drake', dist: 1600, event: 1600, track: true, place: 2, time: 251, of: 14 });
  assert.ok(R.recruitScore(c) >= before + 5, `a 4:11 and a state medal count (${before} → ${R.recruitScore(c)})`);
  assert.equal(R.best5k(c), null, 'a track mile is not a cross country 5K');
  assert.equal(R.bestTrack(c).ev, 1600);
  // coaches mention it
  c.year = 4;
  for (let w = 0; w < 6; w++) R.recruitWeek(c, c.history[c.history.length - 1]);
  const mail = c.recruit.inbox.map((m) => m.text).join(' ');
  assert.match(mail, /1600 m/);
});

test('track: old saves load without track data, and mid-meet saves resume', () => {
  const c = make();
  delete c.track; delete c.part;
  for (const f of c.formHist) delete f.t;
  localStorage.setItem('harrier.career', JSON.stringify(c));
  const a = K.loadCareer();
  assert.equal(a.part, 'xc');
  assert.ok(Array.isArray(a.track.events) && a.track.events.length === 1 && TRACK_EVENTS.hs.includes(a.track.events[0]));
  assert.deepEqual(a.track.prs, {});
  // an old save at the end of its cross country season goes on to the track
  a.wi = a.sched.length;
  assert.ok(T.startTrack(a));
  // a save taken between the two races of a double picks up where it left off
  const i = a.sched.findIndex((e) => e.meet?.key === 'topen');
  a.wi = i; a.ath.injury = 0;
  T.setEvents(a, [1600, 3200]);
  K.advanceWeek(a);
  const m = a.sched[i].meet;
  const r = T.buildTrackRace(a, m); r.simulateToEnd(DT);
  T.recordTrackRace(a, r, m, r.D);
  localStorage.setItem('harrier.career', JSON.stringify(a));
  const b = K.loadCareer();
  assert.equal(b.part, 'track');
  assert.ok(T.meetInProgress(b, m), 'the meet is still in progress');
  assert.equal(T.nextEvent(b, m), 3200);
  const r2 = T.buildTrackRace(b, m); r2.simulateToEnd(DT);
  T.recordTrackRace(b, r2, m, r2.D);
  assert.equal(T.nextEvent(b, m), null);
  T.finishTrackMeet(b, m);
  assert.equal(T.meetInProgress(b, m), null);
  assert.ok(b.results[b.season + ':topen'].events.length === 2);
  // junk track data never throws
  b.track = 'nope'; b.part = 'track'; b.sched = [];
  localStorage.setItem('harrier.career', JSON.stringify(b));
  const d = K.loadCareer();
  assert.equal(d.part, 'xc');
  assert.ok(d.track && d.track.prs);
  localStorage.removeItem('harrier.career');
});
