// Never stuck: in a race there is always a way on (the results, the finished card), and the pace arrow
// shows; between races every week has a button that moves it on. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { RaceView } = await import('../js/ui/raceScreen.js');

// a stand-in for the race screen's DOM: each selector one element, made on first ask
function fakeRoot() {
  const els = {};
  const mk = (sel) => (els[sel] ??= { sel, textContent: '', style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {} }, remove() { delete els[sel]; } });
  return { els, querySelector: (sel) => (sel.startsWith('.overlay') || sel === '.countdown' ? els[sel] ?? null : mk(sel)), querySelectorAll: () => [] };
}

test('stuck: pausing over the finished card and playing on brings the card (See results) back', () => {
  const calls = [];
  const v = Object.create(RaceView.prototype);
  Object.assign(v, {
    root: fakeRoot(), mode: 'player', mp: null,
    state: { paused: false, ended: false, countdown: 0, playerDoneShown: true, spectating: false },
    overlay: () => { calls.push('pause sheet'); return {}; },
    closeOverlay: () => calls.push('close'),
    playerDone: () => calls.push('finished card'),
    controlsSec: () => '',
    race: { t: 900, div: { short: 'HS' }, course: { name: 'X', id: 'x' }, D: 5000 },
  });
  const origPause = RaceView.prototype.togglePause;
  // pause (P, Escape, the tab hidden): the sheet takes the overlay's place
  try { origPause.call(v); } catch { /* the sheet's html: not this test's business */ }
  assert.equal(v.state.paused, true);
  calls.length = 0;
  origPause.call(v);
  assert.equal(v.state.paused, false);
  assert.deepEqual(calls, ['close', 'finished card'], 'Resume puts the finished card back');
  // still running (not finished yet): Resume just closes the sheet
  v.state.playerDoneShown = false; v.state.paused = true; calls.length = 0;
  origPause.call(v);
  assert.deepEqual(calls, ['close']);
  // watching the rest: no card
  v.state.playerDoneShown = true; v.state.spectating = true; v.state.paused = true; calls.length = 0;
  origPause.call(v);
  assert.deepEqual(calls, ['close']);
});

test('stuck: a frame that throws in the HUD keeps the race loop going, so the race still ends', () => {
  const g = /** @type {any} */ (globalThis);
  const raf0 = g.requestAnimationFrame, err0 = console.error;
  let asked = 0, ended = 0;
  g.requestAnimationFrame = () => { asked++; return 1; };
  console.error = () => {};
  try {
    const v = Object.create(RaceView.prototype);
    Object.assign(v, {
      lastFrame: 0, pacer: { due: () => true }, mp: null, P: null,
      state: { paused: false, warm: true, speed: 4, ended: false, playerDoneShown: false },
      race: { done: true, t: 1000, order: [{}] },
      scene: { view: 'side' },
      advance() {}, draw() {}, hud() { throw new Error('a HUD line that threw'); },
      end() { ended++; this.state.ended = true; },
    });
    v.frame = (now) => v.tick(now);
    v.tick(100);
    assert.equal(asked, 1, 'the next frame is asked for');
    v.tick(2100);
    assert.equal(ended, 1, 'and the race ends (its results come up)');
  } finally { g.requestAnimationFrame = raf0; console.error = err0; }
});

test('stuck: the pace arrow is drawn over the effort mark, so on the pace it still shows', () => {
  const css = fs.readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const z = (sel) => Number(css.match(new RegExp(`${sel.replace(/\./g, '\\.')} \\{[^}]*z-index: (\\d+)`))?.[1] ?? 0);
  assert.ok(z('.gauge .sus') > z('.gauge .mk'), `arrow ${z('.gauge .sus')} over mark ${z('.gauge .mk')}`);
});

// ---------------------------------------------------------------- careers, week after week
// Many careers played through several seasons with random but legal choices, as the hub's buttons make them: at every
// step the screen the game would show has a way on, and taking it moves the career on.
globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js');
const T = await import('../js/game/track.js');
const R = await import('../js/game/recruiting.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const { hubParts } = await import('../js/ui/career.js');
const { niggleCard, rehabCard } = await import('../js/ui/careerPanels.js');

const DT = 2; // (a race simulated in two-second steps: plenty for whether the week moves on)
const LONG = Number(process.env.STUCK_FUZZ ?? 0); // STUCK_FUZZ=20: twenty careers, ten seasons each
const actsIn = (html) => [...html.matchAll(/data-act="([^"]+)"/g)].map((m) => m[1]);
const sim = (race) => { if (race.player?.ctrl) race.player.ctrl.auto = true; race.simulateToEnd(DT); return race; };

/** a track meet as the hub's Race it / Simulate / Finish the meet run it; `stopAfter` leaves it half run (a reload) */
function trackMeet(c, meet, stopAfter = Infinity) {
  if (!T.meetInProgress(c, meet)) { K.advanceWeek(c); T.beginMeet(c, meet); }
  let ev, n = 0;
  while ((ev = T.nextEvent(c, meet)) != null) {
    if (n++ >= stopAfter) return 'ok';
    const relay = typeof ev === 'string' && !/^\d+$/.test(ev);
    const race = relay ? T.buildTrackRace(c, meet, ev) : K.applyRaceHurt(c, T.buildTrackRace(c, meet, ev));
    T.recordTrackRace(c, sim(race), meet, ev);
  }
  T.finishTrackMeet(c, meet);
  return K.nextWeek(c);
}

/** One step from the hub: what its buttons offer, and one of them taken. @returns {string} the week's outcome */
function hubStep(c, rng, why) {
  const { weekOf, weekButtons, pendingOf, acts } = hubParts;
  K.autoPlan(c);
  let W = weekOf(c);
  // an injury or a niggle waits on a decision: its card has the choices, and a choice clears the wait
  for (let k = 0; W.pending && k < 3; k++) {
    const card = W.pending === 'rehab' ? rehabCard(c) : niggleCard(c);
    const opts = [...card.matchAll(W.pending === 'rehab' ? /data-rehab="(\w+)"/g : /data-niggle="(\w+)"/g)].map((m) => m[1]);
    assert.ok(opts.length, `${why}: waiting on a ${W.pending} with no card to decide it`);
    const pick = opts[Math.floor(rng.next() * opts.length)];
    if (W.pending === 'rehab') K.setRehab(c, pick); else K.setNiggleMode(c, pick);
    if (W.pending === 'rehab' && rng.next() < 0.15) K.returnEarly(c);
    W = weekOf(c);
  }
  assert.equal(pendingOf(c.ath), null, `${why}: still waiting after deciding`);
  if (rng.next() < 0.04 && c.tier === 'college' && !c.redshirt && !c.redshirtUsed) K.redshirt(c, true);
  const html = weekButtons(c, W, null), on = actsIn(html).filter((a) => acts().includes(a));
  assert.ok(on.length, `${why}: the week has no way on (${html})`);
  const act = on[Math.floor(rng.next() * on.length)];
  const meet = W.meet;
  switch (act) {
    case 'train': K.advanceWeek(c); return K.nextWeek(c);
    case 'train-to': { let st; do { K.advanceWeek(c); st = K.nextWeek(c); } while (st === 'ok' && !c.ath.body.flare && K.weekNow(c).type !== 'meet'); return st; }
    case 'race': case 'sim': { K.advanceWeek(c); const race = K.buildMeet(c, meet); K.recordMeet(c, sim(race), meet); return K.nextWeek(c); }
    case 't-race': case 't-sim': return trackMeet(c, meet, rng.next() < 0.15 ? 1 : Infinity);
    case 't-rest': { K.advanceWeek(c); T.beginMeet(c, meet); T.finishTrackMeet(c, meet); return K.nextWeek(c); }
    default: throw new Error(`${why}: no test for ${act}`);
  }
}

/** The steps between seasons, as their screens offer them. @returns {boolean} false once the career is over */
function betweenSeasons(c, rng, why) {
  const toTrack = T.canStartTrack(c), toIndoor = T.canStartIndoor(c), r = rng.next();
  if (toIndoor && r < 0.5) { T.startIndoor(c, [T.eventOutlook(c, c.ath, true)[0].ev]); return true; }
  if (toTrack && r < 0.85) { const o = T.eventOutlook(c, c.ath, false); T.startTrack(c, o.slice(0, 1 + Math.floor(rng.next() * 2)).map((x) => x.ev)); return true; }
  let st = K.endSeason(c);
  for (let k = 0; k < 4 && st && st !== 'next'; k++) {
    if (st === 'recruit') { R.signingDay(c); const o = R.signingOptions(c); assert.ok(o.length, `${why}: signing day with nowhere to sign`); const x = o[Math.floor(rng.next() * o.length)]; K.goToCollege(c, { progId: x.pid, schol: x.schol, walkOn: x.walkOn }); return true; }
    if (st === 'offseason') { if (rng.next() < 0.3) { K.enterPortal(c); st = 'portal'; } else { K.stayInSchool(c); return true; } }
    if (st === 'portal') { const p = c.portal; if (p?.offers.length && rng.next() < 0.6) K.transferTo(c, p.offers[0].pid); else K.returnFromPortal(c); return true; }
    if (st === 'pro-decision') { if (rng.next() < 0.9) { K.turnPro(c); return true; } return false; }
    if (st === 'retire') return false;
    st = c.phase ?? 'next';
  }
  assert.ok(!c.phase, `${why}: left in phase ${c.phase}`);
  return true;
}

test('stuck: careers played at random always have a way on, week after week, season after season', () => {
  const regions = ['Northeast', 'California', 'Southwest', 'Midwest', 'Northwest'], talents = ['walkon', 'prospect', 'phenom'];
  let weeks = 0, seasons = 0;
  for (let i = 0; i < (LONG || 3); i++) {
    const rng = new RNG(900 + i), region = regions[i % regions.length];
    const c = K.newCareer({ first: 'Fuzz', last: `Runner${i}`, sex: i % 2 ? 'M' : 'F', region, school: HS_TEAMS[region][i], archetype: 'balanced', talent: talents[i % 3], tactic: 'pack', seed: 77 + i });
    const why = () => `career ${i} (${region}), season ${c.season} ${c.tier} ${c.part ?? 'xc'} week ${c.wi}`;
    let over = false;
    for (let step = 0; step < 600 && c.season <= (LONG ? 10 : 5) && !over; step++) {
      const wi = c.wi, s = c.season, part = c.part;
      if (c.wi < c.sched.length && !c.phase) {
        const st = hubStep(c, rng, why()); weeks++;
        assert.ok(c.wi !== wi || c.season !== s || st !== 'ok' || T.meetInProgress(c), `${why()}: the week didn't move on`);
        continue;
      }
      over = !betweenSeasons(c, rng, why()); seasons++;
      assert.ok(over || c.wi < c.sched.length || c.season !== s || c.part !== part || c.phase, `${why()}: between seasons and nothing moved`);
    }
    if (LONG) console.log(`career ${i}: ${why()}${over ? ', retired' : ''}`);
  }
  assert.ok(weeks > 150 && seasons > 8, `${weeks} weeks, ${seasons} season turns`);
});

// ---------------------------------------------------------------- the coach's week
const M = await import('../js/game/manager.js');
const MT = await import('../js/game/managerTrack.js');
const { checkSeven, schedResult } = await import('../js/ui/manager.js');
test('coach: a track championship on the schedule gives the place, the teams and the points (it called the teams points)', () => {
  assert.equal(schedResult({ teamPlace: 1, of: 17, score: 43, n: 9, prs: 2 }, true, false), '1st / 17, 43 pts, 2 PRs');
  assert.equal(schedResult({ teamPlace: null, of: 0, score: null, n: 9, prs: 1 }, true, false), '9 races, 1 PR');
  assert.equal(schedResult({ teamPlace: 3, of: 12, score: 88 }, false, false), '3rd / 12, 88 pts');
});
const { COLLEGES } = await import('../js/data/names.js');

test('stuck: a coach whose seven are hurt is asked to fix it (not a toast that leaves Coach the race doing nothing)', () => {
  const keep = Math.random, r = new RNG(5); Math.random = () => r.next();
  let d; try { d = M.newDynasty({ tier: 'college', sex: 'M', team: COLLEGES[0], build: 'contender', coach: 'T' }); } finally { Math.random = keep; }
  const meet = d.sched.find((e) => e.type === 'meet' && !e.meet.open)?.meet ?? d.sched.find((e) => e.type === 'meet').meet;
  const shown = [], app = { toast: (t) => shown.push(`toast: ${t}`), modal: (h) => { shown.push(h); return {}; }, closeModal() {} };
  for (const id of d.lineup.slice(0, 3)) M.byId(d, id).injury = 3;
  checkSeven(app, d, 'sim', meet);
  assert.equal(shown.length, 1);
  assert.match(shown[0], /data-x="best"/, 'a way to put in a healthy seven');
  // healthy runners who can't race (redshirts) don't count: then it's race them anyway, or skip the meet
  shown.length = 0;
  const rest = d.roster.filter((a) => !a.injury);
  for (const a of rest.slice(4)) MT.redshirt(d, a.id, true);
  for (const a of rest.slice(4)) a.rs = d.season; // (whatever redshirt() allows: these can't be picked)
  checkSeven(app, d, 'sim', meet);
  assert.equal(shown.length, 1);
  assert.match(shown[0], /Only 4 healthy runners[\s\S]*data-x="skip"/, shown[0]);
});

test('stuck: a toast never takes the tap meant for the button under it', () => {
  const css = fs.readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.toast \{[^}]*pointer-events: none/);
});

test('stuck: season 1 progression recovers from invalid phase, stale flare/injury across track transitions, and missing body.inj', () => {
  const c = K.newCareer({ first: 'Sam', last: 'Test', sex: 'M', region: 'Northeast', school: HS_TEAMS.Northeast[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 42 });
  // 1) Invalid truthy c.phase at end of season 1 must not trap endSeason()
  c.wi = c.sched.length;
  c.phase = /** @type {any} */ ('season');
  const migrated = K.migrateCareer(JSON.parse(JSON.stringify(c)));
  assert.equal(migrated?.phase, null, 'migrateCareer clears invalid phase');
  // Also test in-memory invalid phase (e.g. hs year 1 with recruit or offseason)
  c.phase = /** @type {any} */ ('offseason');
  const st = K.endSeason(c);
  assert.equal(st, 'next', 'endSeason self-heals invalid phase and advances');
  assert.equal(c.season, 2, 'career advanced to season 2');
  assert.equal(c.wi, 0, 'week index reset for season 2');

  // 2) Stale XC niggle flare + injury across XC -> indoor -> outdoor track
  const c2 = K.newCareer({ first: 'Alex', last: 'Track', sex: 'F', region: 'Northeast', school: HS_TEAMS.Northeast[1], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 99 });
  c2.wi = c2.sched.length;
  c2.ath.body.flare = { site: 'shin', level: 3, s: 1, wi: 11 };
  c2.ath.injury = 2;
  c2.ath.body.inj = { type: 'shin', site: 'shin', side: 'left', left: 2, total: 2, done: 0, plan: 'rest', chosen: true, s: 1 };
  assert.equal(T.startIndoor(c2), true);
  assert.equal(c2.ath.injury, 0);
  assert.equal(c2.ath.body.inj, null, 'indoor break clears healed injury object');
  assert.equal(c2.ath.body.flare, null, 'indoor break clears stale XC flare');

  // 3) Injury count without body.inj never crashes rehab/advanceWeek
  c2.ath.injury = 2;
  c2.ath.body.inj = null;
  const rep = K.advanceWeek(c2);
  assert.ok(rep && c2.ath.injury < 2, 'rehab recovers safely when body.inj was missing');
});

