// Headless checks for the simulation and the two long-form modes. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

await import('./types.test.js');
await import('../js/ui/raceCode.js'); // (before a test puts up a window of its own: ui/report.js listens on the one it finds as it loads)
const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race, scoreTeams } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const K = await import('../js/game/career.js');
const M = await import('../js/game/manager.js');
const { HS_TEAMS, COLLEGES } = await import('../js/data/names.js');

function race(courseId, divKey, seed = 1) {
  const rng = new RNG(seed);
  const course = COURSES.find((c) => c.id === courseId);
  const f = makeField(rng, { divKey, nTeams: 12 });
  const r = new Race({ course, divKey, distance: raceDistance(course, divKey), entrants: f.entrants, teams: f.teams, scoring: scoringFor(divKey.startsWith('pro') ? 'pro' : divKey.startsWith('hs') ? 'hs' : 'college'), seed });
  r.simulateToEnd(0.25);
  return r;
}

test('every course runs to completion for its divisions', () => {
  for (const c of COURSES) {
    const r = race(c.id, ['parliament', 'bathurst', 'cinque', 'holyrood', 'moesgaard', 'abbotstown', 'italica', 'elgoibar', 'kololo', 'fukuoka', 'bydgoszcz', 'mandria'].includes(c.id) ? 'proM' : 'hsB');
    assert.ok(r.done, c.id);
    assert.equal(r.results().length, r.runners.length);
  }
});

test('winning times are in a believable range', () => {
  // Van Cortlandt high school races are 2.5 miles (Manhattan Invitational winners run 12:10-13:00)
  const hs = race('vcp', 'hsB', 3).results()[0].r.time;
  assert.ok(hs > 11.5 * 60 && hs < 14 * 60, `HS 2.5 mi at VCP: ${hs}`);
  const hs5 = race('lavern', 'hsB', 3).results()[0].r.time;
  assert.ok(hs5 > 14.5 * 60 && hs5 < 17.5 * 60, `HS 5K at LaVern: ${hs5}`);
  const col = race('lavern', 'colM', 4).results()[0].r.time;
  // (LaVern Gibson's college men run the NCAA Championships' 10K)
  assert.ok(col > 28 * 60 && col < 32.5 * 60, `college 10K at LaVern: ${col}`);
});

test('cross country team scoring: five score, six and seven displace, tiebreak on the sixth', () => {
  const R = (teamId) => ({ teamId });
  const order = ['A', 'B', 'A', 'B', 'A', 'B', 'A', 'B', 'A', 'B', 'A', 'B', 'C'].map(R);
  const s = scoreTeams(order, { scorers: 5, max: 7 });
  assert.equal(s[0].teamId, 'A');
  assert.equal(s[0].score, 1 + 3 + 5 + 7 + 9);
  assert.equal(s[1].score, 2 + 4 + 6 + 8 + 10);
  assert.ok(!s.some((x) => x.teamId === 'C'), 'a one-runner team does not score');
});

test('a career season plays from week 1 to the off-season', () => {
  const c = K.newCareer({ first: 'Test', last: 'Runner', sex: 'F', region: 'Southwest', school: HS_TEAMS.Southwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack' });
  let st = 'ok', meets = 0;
  while (st === 'ok') {
    const e = K.current(c);
    K.advanceWeek(c);
    if (e.type === 'meet' && !K.meetSkipped(c, e)) { const r = K.buildMeet(c, e.meet); r.simulateToEnd(0.25); K.recordMeet(c, r, e.meet); meets++; }
    st = K.nextWeek(c);
  }
  assert.equal(st, 'season-end');
  assert.ok(meets >= 5);
  assert.equal(K.endSeason(c), 'next');
  assert.equal(c.year, 2);
});

test('a manager season, then graduation and recruiting', () => {
  const d = M.newDynasty({ tier: 'college', sex: 'M', team: COLLEGES[0], build: 'contender', coach: 'T' });
  assert.equal(d.lineup.length, 7);
  let st = 'ok';
  while (st === 'ok') {
    const e = M.current(d);
    M.advanceWeek(d);
    if (e.type === 'meet' && !M.meetSkipped(d, e)) { const r = M.buildMeet(d, e.meet); r.simulateToEnd(0.25); M.recordMeet(d, r, e.meet); }
    st = M.nextWeek(d);
  }
  const before = d.roster.length;
  const { grads, left } = M.beginOffseason(d);
  assert.equal(d.roster.length, before - grads.length - left.length, 'graduates and transfers out leave');
  d.prospects.slice(0, M.slots(d)).forEach((p) => (p.offered = true));
  M.signingDay(d);
  assert.equal(d.season, 2);
  assert.ok(d.roster.length >= 9);
  assert.equal(d.wi, 0);
});

test('career: injury is judged at the start of race week, and season-end growth happens once', () => {
  const c = K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Southwest', school: HS_TEAMS.Southwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack' });
  while (K.current(c).type !== 'meet') { K.advanceWeek(c); K.nextWeek(c); }
  c.ath.injury = 1;
  K.advanceWeek(c); // training heals the last week
  assert.equal(c.ath.injury, 0);
  const r = K.buildMeet(c, K.current(c).meet);
  assert.ok(!r.runners.some((x) => x.ath.id === 'me'), 'an injured runner watches');
  c.year = 4; c.wi = c.sched.length;
  assert.equal(K.endSeason(c), 'recruit');
  const age = c.ath.age, end = c.ath.a.end;
  assert.equal(K.endSeason(c), 'recruit', 'a reload asks again');
  assert.equal(c.ath.age, age, 'no second birthday');
  assert.equal(c.ath.a.end, end, 'no second dose of off-season growth');
});

test('manager: meet times and course bests are recorded', () => {
  const d = M.newDynasty({ tier: 'hs', sex: 'F', team: HS_TEAMS.Southwest[0], build: 'contender', coach: 'T' });
  while (M.current(d).type !== 'meet' || M.meetSkipped(d, M.current(d))) { M.advanceWeek(d); M.nextWeek(d); }
  const e = M.current(d);
  M.advanceWeek(d);
  const r = M.buildMeet(d, e.meet); r.simulateToEnd(0.25);
  const lines = M.recordMeet(d, r, e.meet);
  assert.ok(!lines.some((l) => /—/.test(l.t)), 'no missing times in the summary');
  const a = M.byId(d, d.lineup[0]);
  assert.ok(Object.values(a.best || {}).every((t) => t > 0) && Object.keys(a.best || {}).length === 1);
});

// career mode: recruiting, college seasons, transfers and old saves; then the track season
await import('./career.test.js');
await import('./track.test.js');
// track relays: winning times, exchanges and leg splits
await import('./relay.test.js');
// course ratings and performance ratings
await import('./rating.test.js');
// the winter indoor season: 200 m ovals, venues, relays on six lanes, the career season
await import('./indoor.test.js');
// the indoor 1000 m, the career's indoor event lists, and relay legs at indoor championships
await import('./indoorEvents.test.js');
// course data and calibration of the newer courses; race-day weather
await import('./courses.test.js');
await import('./laps.test.js');
await import('./routes.test.js');
await import('./stretch.test.js');
await import('./routeFiles.test.js');
await import('./weather.test.js');
await import('./forecast.test.js');
await import('./snow.test.js');
await import('./trackWeather.test.js');
// the pro men's long track races, and the older races that stay as they were
await import('./farPace.test.js');
// track events: the 800 in lanes, the mile, the steeplechase
await import('./events.test.js');
// training weeks, workouts, the season plan and team coaching
await import('./training.test.js');
// rivals, head-to-head records and season honors in the career
await import('./rivals.test.js');
// the training tour for new players: who gets it, and its state on the save
await import('./tutorial.test.js');
// coach mode: a group of athletes, trust, reputation and the coach's save
await import('./coach.test.js');
// the pro women's track calibration
await import('./calibration.test.js');
await import('./stateField.test.js');
// venue names, the season's best result, landmark heights
await import('./polish.test.js');
// the cross country side view's scenery: sky, furniture and crowd placement
await import('./sideScenery.test.js');
await import('./farStill.test.js');
await import('./mtsacMeter.test.js');
await import('./laneTrack.test.js');
// the behind view's race-day scenery: tents and vehicles clear of the course, the same every time
await import('./chaseScenery.test.js');
// trees in the behind view stand on the ground, never cut off by ground beyond them
await import('./chaseTrees.test.js');
await import('./chaseCamera.test.js');
await import('./firstPerson.test.js');
await import('./fadeTrees.test.js');
// trees in the side view stand on the field; the woods' canopy stays a band clear of the runners
await import('./sideTrees.test.js');
// the stadiums' scenery: marks on the oval, crowds, seat colors, the water jump
await import('./trackScenery.test.js');
// banked indoor ovals as drawn: level straights, smooth easements, the outside raised in both cameras
await import('./bank.test.js');
// the pixel style: palette, sprite frames, the graphics choice and old saved choices
await import('./pixel.test.js');
// what made the picture flash: a steady palette, the sun fading with the weather, near ground marks
await import('./flash.test.js');
// pixel people on their finer grid, faded runners, sprite shading
await import('./pixelPeople.test.js');
await import('./fanPictures.test.js');
// the screens' markup helpers: fact rows and the race console's status lines
await import('./ui.test.js');
await import('./courseFind.test.js');
// runner names: the pools, no repeats in a field, no famous runners, old saves keep their names
await import('./names.test.js');
// the game's words: no stock phrases or exclamation marks, plain race commentary
await import('./words.test.js');
// multiplayer: several people in one race, the wire format, the session, the relay server
await import('./multi.test.js');
// online lobbies: no hangs (hosts leaving, drops, lost and late messages), the lobby handed on,
// public races and quick join, taking a player out, chat, connection dots, races of people only
await import('./lobby.test.js');
// online teams: made by the host, picked or moved, kept through drops and a new host, scored
// the cross country way (short teams filled or scored on what they have) and on the track
await import('./mpTeams.test.js');
// player profiles: stats, PRs, head-to-heads, merging two devices, old saves attached and counted
await import('./profiles.test.js');
// shared careers: turns on one device, meets raced together, both careers record them
await import('./mpcareer.test.js');
// accounts on the relay server: passwords, tokens, rate limits, synced profiles and leagues
await import('./accounts.test.js');
// leagues: friends' athletes in your fields, results kept, the table counts each meeting once
await import('./league.test.js');
// the claude.ai database: private profile, public summary, each member writes only their own league row
await import('./claudeDb.test.js');
// team careers: the team's clock, meets recorded the same by everyone, catching up, where teams are kept
await import('./teamCareer.test.js');
await import('./teamTrack.test.js');
// bug fixes: controls that do what the console says, online guests' first press, rival hosts,
// simming the rest of a race, careers and saves
await import('./fixes.test.js');
// the menus look: course strip colors and text contrast
await import('./look.test.js');
// split screen for players on one screen: layout, defaults, and views that share their work
await import('./split.test.js');
// mud lines: the churned inside of the bends against the firmer, longer outside
await import('./mudLines.test.js');
// team manager track seasons, transfers, rivals, honors; coach relays, portal and redshirts
await import('./managerTrack.test.js');
await import('./lockstep.test.js');
await import('./ground.test.js');
await import('./groundLod.test.js');
// smaller saves: results kept as places in the history, times to the hundredth, caps; old saves still load
await import('./saves.test.js');
// save slots: several careers and coaching saves side by side; old single saves become the first
await import('./slots.test.js');
// moments in a race: go with a move, bring a teammate, the kick, the breakdown; a coach's Go and questions between weeks
await import('./moments.test.js');
// bugs found playing long careers and coaching saves: workouts panel, recruiting letters, ...
await import('./bughunt.test.js');
// on the course: a coach's spots, the jog between them and the shouts; the climbs a player is asked about
await import('./onCourse.test.js');
await import('./room.test.js');
// never stuck: a way on in every race (the finished card, the results) and every week, careers played at random
await import('./stuck.test.js');
// steering: Manual holds your line until you steer, Assist hands it to the AI when you let go
await import('./steer.test.js');
// the forest floor drawn where the woods are, in a race starting partway around the lap too
await import('./woodsGround.test.js');
// your ghost (game/ghost.js): your best run, drawn and nothing more
await import('./ghost.test.js');
// the same race again, against your last run (ui/quick.js)
await import('./again.test.js');
// the race of the day (game/daily.js)
await import('./daily.test.js');
await import('./replay.test.js');
await import('./ceremony.test.js');
await import('./interview.test.js');
await import('./chute.test.js');
await import('./careerRisk.test.js');
await import('./signing.test.js');
await import('./myCoach.test.js');
await import('./racePlan.test.js');
await import('./guillotine.test.js');
await import('./ownCourse.test.js');
await import('./sameRace.test.js');
await import('./raceWarm.test.js');
await import('./decider.test.js');
await import('./hudTurn.test.js');
await import('./between.test.js');
await import('./guillotineNet.test.js');
// your rival in a race (game/raceRival.js)
await import('./raceRival.test.js');
// small targets in a race (game/targets.js)
await import('./targets.test.js');
// timing the jumps (sim/jumpTiming.js)
await import('./jumpTiming.test.js');
// letting go on the downhills (sim/downhill.js)
await import('./downhill.test.js');
// calling your team (sim/packCall.js)
await import('./packCall.test.js');
// American spelling and usage everywhere the player reads, in the comments, the README and docs/ (tools/usspell.mjs)
await import('./usspell.test.js');
// regions, divisions and schools: the Nike regions, Division II, III and NAIA, school attributes, old saves
await import('./schools.test.js');
// the speed report: the last 600 frames as text (ui/speedLog.js)
await import('./speedLog.test.js');
// the gauge and the tank: written only for a change that shows (ui/bars.js)
await import('./bars.test.js');
// which of the screen's refreshes are drawn, at 30 to 240 a second (ui/pacer.js)
await import('./pacer.test.js');
// what is built on the courses: closed on every side, on the ground, joined to what it leads to (tools/structures.mjs)
await import('./structures.test.js');
await import('./bridges.test.js');
await import('./paved.test.js');
// no road, bridge or paving by a course that ends in nothing
await import('./looseends.test.js');
await import('./treeFoot.test.js');
// a course begun while its race is being set up (render/ahead.js)
await import('./ahead.test.js');
// and the rest of it made between the frames (ui/warmPump.js)
await import('./warmPump.test.js');
// a race run to its end in slices (ui/runOut.js)
await import('./runOut.test.js');
// and an online one, which the others hear of meanwhile (ui/multiNet.js)
await import('./hold.test.js');
// what stands still in the behind view, drawn by the graphics card (render/mtsacProps.js)
await import('./still.test.js');
// the courses folded by region (ui/courseFold.js)
await import('./courseFold.test.js');
// a runner retires, and their old high school wants a coach (game/oldSchool.js)
await import('./oldSchool.test.js');
// a coaching summer: three to pick from, and everyone who is sore eased off at once (game/coaching.js)
await import('./summer.test.js');
// the injury risk on a coach's page, against how many are hurt
await import('./coachRisk.test.js');
// who decides a close team race (sim/moments.js)
await import('./oneToBeat.test.js');
// the bus home: a runner has a word after a race that hurt (game/busHome.js)
await import('./busHome.test.js');
// last week's report cut short, what needs you never put away
await import('./digest.test.js');
await import('./carryOn.test.js');
await import('./goal.test.js');
await import('./trial.test.js');
await import('./asks.test.js');
await import('./questions.test.js');
await import('./slowRunner.test.js');
await import('./lifeWords.test.js');
await import('./varsity.test.js');
await import('./early.test.js');
await import('./hsFall.test.js');
await import('./proLife.test.js');
await import('./meetBook.test.js');
await import('./pick.test.js');
await import('./clubs.test.js');
await import('./homeCourse.test.js');
await import('./startTimes.test.js');
await import('./hours.test.js');
await import('./timeOfYear.test.js');
await import('./loadCard.test.js');
await import('./sunLight.test.js');
await import('./lightOver.test.js');
await import('./pastRunners.test.js');
await import('./stillToDo.test.js');
await import('./yearWork.test.js');
await import('./fieldWide.test.js');
await import('./careerWords.test.js');
await import('./kick.test.js');
await import('./signing.test.js');
await import('./retire.test.js');
// the courses folded by region (ui/courseFold.js)
await import('./courseFold.test.js');
// the race's sound (audio.js)
await import('./sound.test.js');
await import('./autoPace.test.js');
await import('./newHeight.test.js');
// the behind view's grass and far fans, by the graphics card (grassGL.js, farFans.js, standers.js)
await import('./farSight.test.js');
// the behind view drawn on a worker, a trial (viewWorker.js)
await import('./viewPack.test.js');
await import('./viewRead.test.js');
await import('./viewSame.test.js');
await import('./sheetSoon.test.js');
// a horse racing track around a course (render/chaseRoads.js)
await import('./racetrack.test.js');
// what search engines and link previews are told, and the course pages (scripts/site.mjs)
await import('./site.test.js');
// races not run flat out by everyone (sim/easyRace.js, game/easyMeets.js)
await import('./easyRace.test.js');
// the changes from three whole careers, followers and deals, and scratches
await import('./threeCareers.test.js');
await import('./followers.test.js');
await import('./scratches.test.js');
// more than two events at a meet, and the clock (game/meetClock.js)
await import('./meetClock.test.js');
await import('./moreEvents.test.js');
// coaching: every event seen again, the program, a pro club, the coach's job; and the roads from college on
await import('./tfWatch.test.js');
await import('./office.test.js');
await import('./proClub.test.js');
await import('./coachJob.test.js');
await import('./careerRoads.test.js');
await import('./clubhouse.test.js');
