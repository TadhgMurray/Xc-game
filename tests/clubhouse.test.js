// More of a coach's year: scouting trips (game/scout.js), the race told back (game/raceReport.js), the rival coaches (game/rivalCoach.js),
// the hall of fame and who comes back (game/alumni.js), and the lighter version for the other coaches (game/tfScout.js).
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const D = await import('../js/game/manager.js'), SC = await import('../js/game/scout.js'), S = await import('../js/game/seen.js'), RC = await import('../js/game/rivalCoach.js'), AL = await import('../js/game/alumni.js'), IN = await import('../js/game/inbox.js');
const UP = await import('../js/game/upgrades.js'), SF = await import('../js/game/staff.js'), { reportOf } = await import('../js/game/raceReport.js'), { reportHtml } = await import('../js/ui/raceReport.js'), UI = await import('../js/ui/scouting.js'), HU = await import('../js/ui/hall.js');
const { RIVAL_MAIL, ALUM_MAIL } = await import('../js/data/moreMail.js'), { COLLEGE_ROWS } = await import('../js/game/programs.js'), { HS_TEAMS, PRO_CLUBS } = await import('../js/data/names.js'), C = await import('../js/game/tfCoach.js'), TS = await import('../js/game/tfScout.js'), { schoolsIn } = await import('../js/game/homeState.js');
/** @param {'college' | 'hs' | 'pro'} tier @param {number} [seed] @returns {any} */
function fresh(tier = 'college', seed = 7) {
  const team = tier === 'hs' ? HS_TEAMS.Midwest[0] : tier === 'pro' ? PRO_CLUBS[0] : COLLEGE_ROWS.find((x) => x[1] === 'NAU'), k = Math.random; let r = seed; Math.random = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const d = D.newDynasty(/** @type {any} */ ({ tier, sex: 'M', region: 'Midwest', team, build: 'contender', coach: 'Coach' })); Math.random = k;
  while (D.inSummer(d)) { D.advanceWeek(d); D.nextWeek(d); }
  return d;
}
const text = (/** @type {string} */ t) => { assert.doesNotMatch(t, /[{}]|undefined|null|NaN|[–—]|\.\./, t); assert.ok(t.length < 260, t); };
const COL = fresh(), HS = fresh('hs'), PRO = fresh('pro'), copy = (/** @type {any} */ d, seed = 0) => { const e = structuredClone(d); if (seed) e.seed = seed; return e; };

test('until you\'ve been to see them, a recruit has no gray stars, and two alike by time come out different', () => {
  const d = copy(COL), P = d.prospects.filter(D.live);
  for (const p of P) { const s = S.starsOf(d, p); assert.equal(s.pot, s.now); assert.equal(s.sure, 0); }
  for (const p of P) SC.see(d, p);
  const room = P.map((/** @type {any} */ p) => S.starsOf(d, p)); assert.ok(room.some((/** @type {any} */ s) => s.pot >= s.now + 1.5) && room.some((/** @type {any} */ s) => s.pot <= s.now + 1));
  for (const p of P) for (const n of SC.notes(d, p)) text(n.t);
  assert.ok(new Set(P.map((/** @type {any} */ p) => SC.roomText(d, p).split(',')[0])).size >= 3);
});
test('a trip: names from the list, one a week, a few a year, more for money, and what it finds', () => {
  const d = copy(COL); UP.funds(d).cash = 100; let trips = 0;
  assert.equal(SC.board(d).length, 3); assert.deepEqual(SC.board(d), SC.board(d));
  for (const m of SC.board(d)) { text(m.name); text(m.sub); }
  const html = UI.scoutPanel(d); assert.match(html, /data-trip/); assert.match(html, /3 trips left/);
  for (let w = 0; w < 9; w++) {
    const no = SC.noTrip(d), was = UP.funds(d).cash, left = SC.scoutOf(d).left, r = D.scoutTrip(d, 0);
    if (no) { assert.equal(r, null); continue; }
    trips++; assert.ok(r); for (const l of r.lines) text(l.t); for (const p of r.seen) assert.ok(p.sct);
    if (r.found) { assert.ok(r.found.hid && r.found.slow); assert.ok(d.prospects.includes(r.found)); }
    assert.equal(UP.funds(d).cash < was, left <= 0); assert.equal(D.scoutTrip(d, 1), null, 'once a week'); d.wi++; if (d.wi >= d.sched.length) d.wi = 11;
  }
  assert.equal(trips, 6);
  let n = 0; for (let s = 1; s < 80; s++) { const e = copy(COL, s), i = SC.board(e).findIndex((m) => m.k === 'small'); if (i >= 0 && D.scoutTrip(e, i)?.found) n++; }
  assert.ok(n > 5, `${n}`);
});
test('a runner who joins keeps none of it, and a save from before has everything it needs', () => {
  const d = copy(COL), p = d.prospects.find(D.live); SC.see(d, p); p.committed = true; p.slow = 30; p.rv = d.rivals[0].id;
  delete d.sc; delete d.rc; delete d.alum; delete d.hofS;
  assert.ok(SC.board(d).length); assert.equal(RC.coaches(d).length, 3); assert.equal(AL.hall(d).length, 0); assert.equal(HU.hallPanel(d), '');
  D.beginOffseason(d); const a = d.roster.find((/** @type {any} */ x) => x.id === p.id); assert.ok(a);
  for (const k of ['sct', 'sctTop', 'slow', 'hid', 'rv', 'interest']) assert.ok(!(k in a), k);
  assert.ok(d.alum.length > 0);
});
test('a high school\'s and a club\'s trips count when the new ones turn up', () => {
  for (const [t, B] of /** @type {[string, any][]} */ ([['hs', HS], ['pro', PRO]])) {
    const d = copy(B); assert.match(UI.scoutPanel(d), /data-trip/); const r = D.scoutTrip(d, 1); assert.ok(r, t); text(r.lines[0].t); assert.equal(D.scoutTrip(d, 0), null);
    D.beginOffseason(d); const seen = d.prospects.filter((/** @type {any} */ p) => p.sct), not = d.prospects.filter((/** @type {any} */ p) => S.starsOf(d, p).sure === 0);
    assert.ok(seen.length >= 3, `${t} ${seen.length}`); assert.ok(not.length); for (const p of seen) for (const n of SC.notes(d, p)) text(n.t);
  }
});
test('the race told back: places that add up, and findings with something to do', () => {
  for (const B of [COL, HS]) {
    const d = copy(B), e = d.sched.slice(d.wi).find((/** @type {any} */ x) => x.type === 'meet').meet, race = D.buildMeet(d, e);
    assert.equal(reportOf(race, d.team.id), null); assert.equal(reportHtml(race, d.team.id), ''); race.simulateToEnd();
    const R = reportOf(race, d.team.id); assert.ok(R); assert.ok(R.marks.length <= 5 && R.rows.length <= 7 && R.finds.length <= 3);
    for (const r of R.rows) { const x = race.results().find((/** @type {any} */ y) => String(y.r.ath.id) === r.id); assert.equal(r.at.at(-1), x?.place); assert.equal(r.at.length, R.marks.length); for (const l of r.lines) text(l.t); }
    for (const f of R.finds) { text(f.t); text(f.to); }
    assert.match(reportHtml(race, d.team.id), /rr-t/); assert.equal(reportOf(race, null), null);
  }
});
test('rival coaches: three, no two alike, the same each time, with plans the race knows', () => {
  for (const B of [COL, HS, PRO]) { const L = RC.coaches(B); assert.equal(L.length, 3); assert.equal(new Set(L.map((c) => c.race)).size, 3); assert.deepEqual(L, RC.coaches(copy(B))); for (const c of L) { text(HU.coachLine(B, c.id).replace(/<[^>]+>/g, '')); assert.ok(!c.name.includes(' ') || c.name.length < 20); } }
  const d = copy(COL), P = RC.plansFor(d, Object.fromEntries(d.rivals.map((/** @type {any} */ r) => [r.id, 1]))); assert.ok(P && P.every((p) => ['out', 'pack', 'sit', 'mark'].includes(p.k))); assert.equal(RC.plansFor(d, {}), undefined);
  const lines = /** @type {any[]} */ ([]), id = d.rivals[0].id; RC.met(d, id, true, lines); assert.equal(lines.length, 0); RC.bookOf(d, id).bet = true; RC.met(d, id, true, lines); assert.match(lines[0].t, /hat/); RC.met(d, id, true, lines); assert.equal(lines.length, 1);
});
test('they go after recruits you want, and it goes in the record', () => {
  let hit = 0;
  for (let s = 1; s < 60; s++) {
    const d = copy(COL, s); assert.equal(RC.week(copy(d)), null, 'nobody you want'); for (const p of d.prospects) p.calls = 1;
    const x = RC.week(d); if (!x) continue; hit++; text(x.line.t); assert.equal(x.p.rv, x.c.id); assert.ok(RC.chaser(d, x.p).includes(x.c.name));
    const t = RC.taker(d, x.p); assert.equal(RC.bookOf(d, x.c.id).lost, t ? 1 : 0); RC.beat(d, x.p); assert.equal(RC.bookOf(d, x.c.id).got, 1);
  }
  assert.ok(hit > 3);
});
test('every new message has four to six answers and each of them leaves a line', () => {
  for (const [k, M] of Object.entries({ ...RIVAL_MAIL, ...ALUM_MAIL })) {
    assert.ok(M.opts.length >= 4 && M.opts.length <= 6, k);
    const tier = (M.at ?? 'college').split(' ')[0];
    for (let s = 1; s < 4; s++) {
      const d = copy(tier === 'hs' ? HS : COL, s); UP.funds(d).cash = 100; AL.leave(d, d.roster.slice(0, 4)); for (const x of d.alum) x.to = 0;
      const p = d.prospects?.find((/** @type {any} */ y) => D.live(y)), rv = d.rivals[s % 3].id; if (p) { p.rv = rv; p.offered = true; }
      const m = { id: 'x', k, open: s % 2, left: 1, a: d.roster[5].id, ...(/chased|alumrec/.test(M.who ?? '') ? { p: p?.id } : {}), ...(/chased|coach/.test(M.who ?? '') ? { r: rv } : { x: d.alum[0].id }) }; d.inbox = { list: [m], used: [] };
      const v = IN.mailOf(d)[0]; assert.ok(v, k); text(v.text); text(v.label); text(v.from); text(v.tag);
      for (const o of v.opts) { text(o.say); text(o.sub); for (let j = 0; j < 4; j++) { const e = copy(d, s * 10 + j), l = IN.answerMail(e, 'x', o.i, D.officeOf(e)); assert.ok(l, `${k} ${o.i}`); text(l.t); assert.ok(e.funds.cash >= 0); } }
    }
  }
});
test('the hall: one place a year from those who did enough, for three years, and it keeps', () => {
  const d = copy(COL), [a, b, c] = d.roster; for (const x of [a, b]) for (let i = 0; i < 3; i++) d.honours.push({ s: 1, part: 'xc', id: x.id, name: '', label: 'All-American', kind: 'aa', place: 9 });
  AL.leave(d, [a, b, c]); assert.deepEqual(AL.ballot(d).map((x) => x.id).sort(), [a.id, b.id].sort()); assert.match(HU.ballotHtml(d), /data-hof/); assert.ok(!AL.induct(d, c.id));
  text(AL.induct(d, a.id)); assert.ok(!AL.placeOpen(d)); assert.equal(AL.induct(d, b.id), ''); d.season++; assert.ok(AL.placeOpen(d)); d.season += 2; assert.ok(!AL.placeOpen(d)); assert.equal(AL.hall(d).length, 1);
  for (let y = 0; y < 30; y++) { d.season++; AL.leave(d, d.roster.slice(0, 5).map((/** @type {any} */ x, /** @type {number} */ i) => ({ ...x, id: `q${y}-${i}` }))); } assert.ok(d.alum.length <= 36); assert.equal(AL.hall(d)[0].id, a.id);
  d.team = { ...d.team, id: 'cELSE' }; assert.equal(AL.hall(d).length, 0);
});
test('one of your own can come back to work for you, for less', () => {
  let n = 0;
  for (let s = 1; s < 40 && !n; s++) { const d = copy(COL, s); AL.leave(d, d.roster.slice(0, 8)); for (const x of d.alum) x.buy = 0.9; d.season += 3; const L = SF.shortList(d, 'assistant'), x = L.find((h) => h.ran); if (!x) continue; n++; assert.equal(L.length, 4); assert.deepEqual(L.slice(0, 3), SF.shortList({ ...d, alum: [] }, 'assistant')); UP.funds(d).cash = 100; assert.ok(SF.hire(d, 'assistant', 3, d.funds)?.ran); assert.ok(d.alum.some((/** @type {any} */ y) => y.hired)); }
  assert.ok(n);
});
test('the other coaches: a few looks before the offers', async () => {
  const s0 = schoolsIn('PA')[0], P = COLLEGE_ROWS.find((x) => x[1] === 'MICH'); assert.ok(P && s0);
  const { programById, programTeam } = /** @type {any} */ (await import('../js/game/programs.js')), d = C.newJob(/** @type {any} */ ({ job: 'spr', tier: 'college', sex: 'M', region: programById('cMICH').region, team: programTeam(programById('cMICH'), 'M'), coach: 'Reyes', seed: 5 }));
  C.endYear(d); d.phase = 'recruit'; assert.ok(d.alum?.length); const p = /** @type {any[]} */ (d.prospects)[0], was = p.want; assert.equal(TS.looksLeft(d), 4); assert.equal(TS.noteOf(p), '');
  assert.ok(TS.look(d, p.id)); assert.ok(!TS.look(d, p.id)); assert.ok(p.want >= was); text(TS.noteOf(p)); assert.equal(TS.looksLeft(d), 3); const n = d.prospects?.length ?? 0; let f = 0; while (TS.looksLeft(d)) if (C.smallMeet(d)) f++; assert.equal(d.prospects?.length, n + f); assert.equal(C.smallMeet(d), null);
});
