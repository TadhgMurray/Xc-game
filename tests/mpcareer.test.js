// Shared careers: two or more athletes on one device, taking turns, racing the same meets together.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const S = await import('../js/game/mpCareer.js');
const { HS_TEAMS } = await import('../js/data/names.js');

const ath = (first, sex = 'F', school = HS_TEAMS.Southwest[0]) => ({ first, last: 'Tester', sex, talent: 'prospect', archetype: 'balanced', tactic: 'pack', school, prof: 'p' + first.toLowerCase(), kit: first === 'Ana' ? 'red' : 'blue' });

// a player's turn, done the way the hub does it: a training week, or ready for a shared race
function playTurn(g) {
  const x = S.turnPlayer(g), c = x.c, e = K.current(c);
  if (S.partners(g, x).length) {
    const grp = S.setReady(g, x);
    if (grp) {
      for (const y of grp) K.advanceWeek(y.c);
      const race = S.buildShared(grp, e.meet);
      race.simulateToEnd(0.25);
      return { race, grp, out: S.recordShared(g, grp, race, e.meet) };
    }
  } else if (e.type === 'meet' && !K.meetSkipped(c, e)) {
    K.advanceWeek(c);
    const race = K.buildMeet(c, e.meet); race.simulateToEnd(0.25); K.recordMeet(c, race, e.meet); K.nextWeek(c);
  } else { K.advanceWeek(c); K.nextWeek(c); }
  return null;
}

test('a shared career: turns go around, both progress, a shared meet is raced and recorded by both', () => {
  globalThis.localStorage.removeItem('harrier.shared'); S.forgetShared();
  const single = globalThis.localStorage.getItem('harrier.career');
  const g = S.newShared({ mode: 'team', region: 'Southwest', seed: 777, players: [ath('Ana'), ath('Bea')] });
  assert.equal(g.players.length, 2);
  assert.equal(g.players[0].c.team.id, g.players[1].c.team.id, 'one school');
  assert.ok(g.players.every((x) => x.c.mp && x.c.profile && x.c.ath.id === 'me'));
  assert.equal(globalThis.localStorage.getItem('harrier.career'), single, 'the single-player save is not touched');
  assert.ok(!g.players.some((x) => x.c.tour), 'no training tour in a shared career');
  // turn order: Ana, Bea, Ana, ...
  const order = [];
  let shared = null;
  for (let k = 0; k < 40 && !shared; k++) {
    const x = S.turnPlayer(g); order.push(x.slot);
    const r = playTurn(g);
    assert.ok(S.turnDone(g, x), 'the turn is over once the week is played or the player is ready');
    if (r) shared = r;
    S.endTurn(g);
  }
  assert.deepEqual(order.slice(0, 4), [0, 1, 0, 1]);
  assert.ok(shared, 'a meet raced together');
  const { race, grp, out } = shared;
  assert.equal(grp.length, 2);
  const humans = race.runners.filter((r) => r.isPlayer);
  assert.equal(humans.length, 2, 'both players in the one race');
  assert.deepEqual(humans.map((r) => r.ath.id).sort(), ['me', 'me'], 'ids are back to normal after recording');
  assert.equal(humans[0].teamId, humans[1].teamId, 'same team');
  assert.ok(humans.every((r) => r.prof && r.pname && r.tag));
  for (const o of out) {
    const h = o.x.c.history[o.x.c.history.length - 1];
    assert.equal(h.meet, race.meetName);
    assert.ok(h.place >= 1 && h.time > 0, 'each career has its own place and time');
    assert.ok(o.lines.some((l) => /Beat|ahead/.test(l.t)), 'and a line about the other player');
  }
  assert.notEqual(out[0].x.c.history.at(-1).place, out[1].x.c.history.at(-1).place);
  // both careers are on the same week afterward
  assert.equal(g.players[0].c.wi, g.players[1].c.wi);
  // the save reloads with both careers
  S.forgetShared();
  const g2 = S.loadShared();
  assert.equal(g2.players.length, 2);
  assert.equal(g2.players[1].c.history.length, g.players[1].c.history.length);
  assert.ok(g2.players.every((x) => x.c.ath.id === 'me' && x.c.mp.slot === x.slot));
});

test('a shared career on rival teams: two schools in one race', () => {
  globalThis.localStorage.removeItem('harrier.shared'); S.forgetShared();
  const g = S.newShared({ mode: 'rivals', region: 'Southwest', seed: 4242, players: [ath('Ana'), ath('Bea', 'F', HS_TEAMS.Southwest[1])] });
  assert.notEqual(g.players[0].c.team.id, g.players[1].c.team.id);
  let shared = null;
  for (let k = 0; k < 40 && !shared; k++) { shared = playTurn(g); S.endTurn(g); }
  assert.ok(shared);
  const hs = shared.race.runners.filter((r) => r.isPlayer);
  assert.notEqual(hs[0].teamId, hs[1].teamId);
  const teams = shared.race.teamScores().map((t) => t.teamId);
  assert.ok(hs.every((r) => teams.includes(r.teamId)), 'both schools score as teams');
  for (const o of shared.out) assert.ok(o.x.c.history.at(-1).teamPlace >= 1);
});

test('different divisions are raced apart', () => {
  globalThis.localStorage.removeItem('harrier.shared'); S.forgetShared();
  const g = S.newShared({ mode: 'team', region: 'Southwest', seed: 99, players: [ath('Ana'), ath('Cal', 'M')] });
  const [a, b] = g.players;
  for (let k = 0; k < 12; k++) { assert.equal(S.partners(g, a).length, 0); playTurn(g); S.endTurn(g); }
  assert.ok(a.c.history.length > 0 && b.c.history.length > 0, 'both still race their own meets');
  globalThis.localStorage.removeItem('harrier.shared'); S.forgetShared();
});

test('a shared career: every player\'s rivals turn up in the shared race, and the forecast is the same for everyone', () => {
  globalThis.localStorage.removeItem('harrier.shared'); S.forgetShared();
  const g = S.newShared({ mode: 'team', region: 'Southwest', seed: 77, players: [ath('Ana'), ath('Bea')] });
  const [a, b] = g.players;
  assert.equal(a.c.mp.fseed, b.c.mp.fseed);
  let seen = 0;
  for (let k = 0; k < 40; k++) {
    const e = K.current(S.turnPlayer(g).c);
    if (!e) break; // the end of the season
    if (e.type === 'meet' && !e.meet.track) assert.deepEqual(K.meetForecastFor(a.c, e.meet), K.meetForecastFor(b.c, e.meet));
    const r = playTurn(g); S.endTurn(g);
    if (!r) continue;
    const ids = new Set(r.race.runners.map((x) => x.ath.id));
    const mine = (c) => (c.rivals || []).filter((rv) => ids.has(rv.ath.id)).length;
    seen += mine(b.c);
    // and no runner twice (the players are all 'me' again once their careers have it)
    const others = r.race.runners.filter((x) => !x.isPlayer).map((x) => x.ath.id);
    assert.equal(new Set(others).size, others.length);
  }
  assert.ok(seen > 0, 'the second player\'s rivals raced');
  // an older save (no forecast seed) gets one
  const old = JSON.parse(JSON.stringify(g)); for (const x of old.players) delete x.c.mp.fseed;
  assert.equal(S.migrateShared(old).players[1].c.mp.fseed, g.seed);
  globalThis.localStorage.removeItem('harrier.shared'); S.forgetShared();
});
