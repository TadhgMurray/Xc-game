// Smaller saves: results kept as places in the history, times to the hundredth, recruiting cut down
// after high school, caps on former rivals and head-to-heads. Old saves load; new saves load and
// play on. Imported by sim.test.js; also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const T = await import('../js/game/track.js');
const M = await import('../js/game/manager.js');
const RV = await import('../js/game/rivals.js');
const { setBookCareer, shownCareer } = await import('../js/game/records.js');
const { HS_TEAMS } = await import('../js/data/names.js');

const DT = 0.6;
const wire = (x) => JSON.parse(JSON.stringify(x));
const make = () => K.newCareer({ first: 'Save', last: 'Test', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 4242 });
function play(c, weeks = Infinity) {
  let st = 'ok';
  for (let n = 0; st === 'ok' && n < weeks; n++) {
    const e = K.current(c);
    K.advanceWeek(c);
    if (e.type === 'meet' && !K.meetSkipped(c, e)) {
      if (e.meet.track) T.simMeet(c, e.meet, DT);
      else { const r = K.buildMeet(c, e.meet); r.simulateToEnd(DT); K.recordMeet(c, r, e.meet); }
    }
    st = K.nextWeek(c);
  }
  return st;
}
const decimals = (x) => (String(x).split('.')[1] ?? '').length;

let career = null; // one season of cross country and track, shared by the career tests
const season = () => {
  if (career) return career;
  career = make();
  play(career);
  assert.ok(T.startTrack(career, [1600, 3200]));
  play(career);
  return career;
};

test('saves: a career writes each result once, as a place in its history', () => {
  const c = season();
  const keys = Object.keys(c.results);
  assert.ok(keys.length >= 8 && keys.some((k) => c.results[k].track) && keys.some((k) => !c.results[k].track));
  const saved = wire(K.packCareer(c));
  assert.ok(JSON.stringify(saved).length < JSON.stringify(c).length, 'smaller');
  assert.ok(JSON.stringify(saved.results).length < JSON.stringify(c.results).length / 4, 'results a fraction of the size');
  for (const k of keys) {
    const v = saved.results[k];
    assert.ok(typeof v.h === 'number' || (v.track && !v.place), `${k}: a reference, or a meet not raced`);
  }
  for (const h of saved.history) for (const f of ['time', 'win', 'split']) if (h[f] != null) assert.ok(decimals(h[f]) <= 2, `${f} ${h[f]}`);
  assert.ok(c.history.some((h) => decimals(h.time) > 2), 'the career itself keeps its times');
  // read back: the same results, the cross country ones the history's own rows again
  const back = K.migrateCareer(saved);
  assert.deepEqual(Object.keys(back.results), keys);
  for (const k of keys) {
    const a = back.results[k], b = c.results[k];
    assert.equal(a.key, b.key); assert.equal(a.place, b.place); assert.equal(a.meet, b.meet);
    if (a.time != null) assert.ok(Math.abs(a.time - b.time) < 0.006);
    if (!a.track) assert.ok(back.history.includes(a), 'the same row as in the history');
    if (b.events) assert.deepEqual(a.events.map((e) => e.ev), b.events.map((e) => e.ev));
  }
  assert.equal(JSON.stringify(K.packCareer(back)), JSON.stringify(K.packCareer(c)), 'saved again, the same save');
});

test('saves: an old career save (whole results, full times) loads as before', () => {
  const c = season();
  const old = wire(c); // what this version wrote before: every result a whole copy
  assert.ok(Object.values(old.results).every((v) => typeof v.s === 'number'));
  const back = K.migrateCareer(old);
  assert.deepEqual(back.results, wire(c.results));
  // and it packs as small as a new one
  assert.equal(JSON.stringify(K.packCareer(back)), JSON.stringify(K.packCareer(c)));
});

test('saves: a career saved by this version loads and plays on', () => {
  localStorage.removeItem('harrier.career');
  const c = make();
  play(c, 5);
  K.saveCareer(c);
  const raw = JSON.parse(localStorage.getItem('harrier.career'));
  assert.ok(Object.values(raw.results).every((v) => typeof v.h === 'number'));
  const b = K.loadCareer();
  assert.equal(b.wi, c.wi);
  assert.deepEqual(Object.keys(b.results), Object.keys(c.results));
  assert.equal(play(b), 'season-end');
  assert.ok(Object.keys(b.results).length > Object.keys(c.results).length);
  K.saveCareer(b);
  const again = K.loadCareer();
  assert.ok(Object.values(again.results).every((v) => typeof v.s === 'number' && typeof v.key === 'string'));
  localStorage.removeItem('harrier.career');
});

test('saves: high school recruiting is cut down once in college', () => {
  const c = wire(season()); // (a copy: the shared season stays in high school)
  const k = K.migrateCareer(c);
  assert.ok(K.packCareer(k).recruit.inbox, 'kept whole in high school');
  k.year = 4; k.wi = k.sched.length; K.endSeason(k);
  K.goToCollege(k, K.collegeOffers(k)[0]);
  const saved = wire(K.packCareer(k));
  assert.equal(saved.recruit.inbox, undefined);
  assert.equal(saved.recruit.interest, undefined);
  assert.equal(saved.recruit.signed, k.prog);
  const back = K.migrateCareer(saved);
  assert.deepEqual(back.recruit.inbox, []);
  assert.equal(back.recruit.signed, k.prog);
  assert.equal(play(back, 3), 'ok');
});

test('saves: former rivals and head-to-heads are capped', () => {
  const c = K.migrateCareer(wire(season()));
  const rv0 = c.rivals[0];
  for (let i = 0; i < 30; i++) c.exRivals.push({ ...wire(rv0), ath: { ...wire(rv0.ath), id: 'old' + i }, gone: { s: 1, why: 'stopped running' } });
  for (let i = 0; i < 150; i++) c.h2h['x' + i] = { w: i % 5, l: 1, nm: 'X', tm: 'Y', k: 'mate', last: { s: 1, m: 'M', won: true, d: 1, me: 1, th: 2 } };
  const mine = [...c.rivals.map((r) => r.ath.id), ...c.mates.map((m) => m.id)].filter((id) => c.h2h[id]);
  RV.trimRecords(c);
  assert.equal(c.exRivals.length, RV.EX_MAX);
  assert.equal(c.exRivals.at(-1).ath.id, 'old29', 'the latest kept');
  assert.ok(Object.keys(c.h2h).length <= RV.H2H_MAX + c.rivals.length + c.mates.length + RV.EX_MAX);
  for (const id of mine) assert.ok(c.h2h[id], 'rivals and team-mates keep theirs');
  assert.ok(c.h2h.x4 && !c.h2h.x0, 'the most-raced of the rest');
  // an old save with no caps is trimmed as it loads
  const old = wire(c); old.exRivals.push(...old.exRivals); for (let i = 0; i < 99; i++) old.h2h['y' + i] = { w: 1, l: 0, k: 'mate' };
  const back = K.migrateCareer(old);
  assert.equal(back.exRivals.length, RV.EX_MAX);
  assert.ok(Object.keys(back.h2h).length <= Object.keys(c.h2h).length);
});

test('saves: a coaching save writes each result once; old and new saves load and play on', () => {
  localStorage.removeItem('harrier.dynasty');
  const d = M.newDynasty({ tier: 'hs', sex: 'F', region: 'Midwest', team: HS_TEAMS.Midwest[0], build: 'contender', coach: 'T' });
  let meets = 0;
  while (meets < 3) {
    const e = M.current(d);
    M.advanceWeek(d);
    if (e.type === 'meet' && !M.meetSkipped(d, e)) { const r = M.buildMeet(d, e.meet); r.simulateToEnd(DT); M.recordMeet(d, r, e.meet); meets++; }
    M.nextWeek(d);
  }
  const old = wire(d);
  const raw = JSON.parse(localStorage.getItem('harrier.dynasty'));
  assert.equal(Object.keys(raw.results).length, 3);
  assert.ok(Object.values(raw.results).every((v) => typeof v.h === 'number'));
  for (const a of raw.roster) for (const h of a.th ?? []) assert.ok(decimals(h.time) <= 2);
  const b = M.loadDynasty();
  assert.deepEqual(b.results, wire(d.results));
  for (const v of Object.values(b.results)) assert.ok(b.history.includes(v));
  assert.deepEqual(M.seasonReview(b).rows.length, M.seasonReview(d).rows.length);
  // an old save
  localStorage.setItem('harrier.dynasty', JSON.stringify(old));
  const o = M.loadDynasty();
  assert.deepEqual(o.results, wire(d.results));
  // plays on
  for (let i = 0; i < 4; i++) {
    const e = M.current(b);
    M.advanceWeek(b);
    if (e.type === 'meet' && !M.meetSkipped(b, e)) { const r = M.buildMeet(b, e.meet); r.simulateToEnd(DT); M.recordMeet(b, r, e.meet); }
    M.nextWeek(b);
  }
  assert.ok(Object.keys(M.loadDynasty().results).length >= 3);
  localStorage.removeItem('harrier.dynasty');
});

test('the career on screen: a shared or team career, else the one-player save', () => {
  localStorage.setItem('harrier.career', JSON.stringify({ seed: 1, ath: { first: 'Solo' } }));
  const shared = { seed: 2, ath: { first: 'Shared' } };
  setBookCareer(shared);
  assert.equal(shownCareer(), shared);
  setBookCareer(null);
  assert.equal(shownCareer().ath.first, 'Solo');
  localStorage.removeItem('harrier.career');
});
