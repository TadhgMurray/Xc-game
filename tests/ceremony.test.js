// The award ceremony (js/game/ceremony.js): which meets have one, who is called up and in what order, and where they stand.
import test from 'node:test';
import assert from 'node:assert/strict';

const own = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => own.get(k) ?? null, setItem: (k, v) => own.set(k, String(v)), removeItem: (k) => own.delete(k) });
const { awardFor, awardOf, ceremonyOf, isYours, photoCall, yourCall } = await import('../js/game/ceremony.js');
const { honorsAt, partHonors } = await import('../js/game/awards.js');
const { STATE_MEDALS } = await import('../js/data/stateMedals.js');
const { STATES, schools } = await import('../js/game/hsLeague.js');
const { onInfield, sent, Stage, stand, unsent } = await import('../js/render/ceremony.js');
const { DIGITS, drawRunnerFront } = await import('../js/render/frontRunner.js');
const { RNG } = await import('../js/util.js');
const { courseFor } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');

/** a finished race of n: a0 first, seven to a team */
const done = (award, n, { track = false, meet = 'A meet' } = {}) => {
  const res = Array.from({ length: n }, (_, i) => ({ place: i + 1, r: { time: 900 + i, teamId: `t${i % 9}`, team: { name: `T${i % 9}` }, ath: { id: `a${i}` } } }));
  return { runners: [], results: () => res, scoring: { scorers: 5, max: 7 }, course: { track }, meetName: meet, cfg: { award },
    teamScores: () => Array.from({ length: 9 }, (_, t) => ({ teamId: `t${t}`, score: 20 + t, runners: res.filter((x) => x.r.teamId === `t${t}`).slice(0, 7) })) };
};
/** its calls in a line: 40-31 a group, 10 one, T2 a team */
const said = (c) => c.calls.map((x) => { if (x.k === 'team') return `T${x.place}`; if (x.k === 'all') return 'all'; return x.k === 'one' ? x.from : `${x.to}-${x.from}`; }).join(' ');
const at = (tier, key, n, o = {}) => ceremonyOf(done(awardOf(tier, { key, big: o.big }, o.school), n, o));
const TEN = '10 9 8 7 6 5 4 3 2 1';
const inState = (st) => schools().find((s) => s.state === st)?.id;

test('ceremony: called up from the last honored to the winner, in tens and then alone, then the teams, then everyone', () => {
  assert.equal(said(at('college', 'nationals', 200)), `40-31 30-21 20-16 15-11 ${TEN} T4 T3 T2 T1 all`);
  assert.equal(said(at('college', 'regional', 200)), '1 T1'); // (All-Region is an honor the results give: the meet has a trophy for the winner and one for the team)
  assert.equal(said(at('hs', 'conf', 80)), '14-8 7-4 3 2 1 T1 all');
  assert.equal(said(at('college', 'tncaa', 16, { track: true })), '8 7 6 5 4 3 2 1 all');
  assert.equal(said(at('college', 'tncaa', 16, { track: true, meet: 'NAIA Outdoor Championships' })), '8 7 6 5 4 3 2 1 all');
  assert.equal(said(at('pro', 'worlds', 90)), '3 2 1 T3 T2 T1 all');
  assert.equal(said(at('pro', 'tzurich', 12, { track: true })), '3 2 1 all');
  assert.equal(said(at('hs', 'mtsac', 150, { big: true })), '3 2 1 all');
  assert.equal(said(at('college', 'nationals', 33)), `33-25 24-16 15-11 ${TEN} T4 T3 T2 T1 all`); // (no more than ran)
});
test('ceremony: none at a meet that gives nothing, for a relay, or with fewer than three home', () => {
  for (const [tier, key] of [['hs', 'dual'], ['hs', 'sectional'], ['hs', 'tsect'], ['college', 'tregional'], ['pro', 'xx']]) assert.equal(awardOf(tier, { key }), null, key);
  assert.equal(ceremonyOf(done(null, 50)), null);
  assert.equal(at('pro', 'worlds', 2), null);
  const relay = done(awardOf('college', { key: 'tncaa' }), 9, { track: true }); relay.cfg.relay = '4x400';
  assert.equal(ceremonyOf(relay), null);
});
test('ceremony: a state calls up as many as it gives medals to, and only the All-State are called that', () => {
  const tx = inState('TX'), mo = inState('MO'), ca = inState('CA');
  assert.equal(said(at('hs', 'state', 150, { school: tx })), `${TEN} T2 T1 all`);
  const c = at('hs', 'state', 150, { school: mo });
  assert.equal(said(c), `30-21 20-16 15-11 ${TEN} T2 T1 all`);
  assert.deepEqual(c.calls.slice(0, 3).map((x) => x.word), ['State medal', 'State medal', 'All-State']);
  assert.equal(at('hs', 'state', 150, { school: ca }).n, honorsAt('hs', 'state')[0].to); // (its papers don't say)
  assert.match(at('hs', 'state', 150, { school: tx }).calls.find((x) => x.from === 1).word, /^Texas state champion$/);
  for (const [st, v] of Object.entries(STATE_MEDALS)) assert.ok((st === 'NY' || Object.values(STATES).flat().some(([c2]) => c2 === st)) && v.length === 2 && v.every((n) => n >= 0 && n <= 40), st);
});
test('ceremony: a real state\'s own meets go by its name and its medals, and by what it calls the round', () => {
  const run = (meet) => ceremonyOf(done(awardOf('hs', meet, 'none'), 150)), first = (c) => c.calls.find((x) => x.from === 1).word;
  const s = run({ key: 'state', st: 'MO', champ: 'State' }), d = run({ key: 'conf', st: 'TX', champ: 'District' });
  assert.equal(s.n, 30); assert.equal(first(s), 'Missouri state champion'); assert.equal(first(d), 'District champion');
});
test('ceremony: those called up are the ones the awards name, at every championship', () => {
  for (const [tier, key, track] of [['hs', 'nationals'], ['college', 'conf'], ['college', 'nationals'], ['hs', 'tconf', true], ['hs', 'tnats', true]]) {
    const c = at(tier, key, 120, { track: !!track }), most = Math.max(...honorsAt(tier, key).map((x) => x.to)), h = (place) => partHonors(/** @type {any} */ ({ history: [{ s: 1, tier, key, meet: 'A meet', place, track, part: 'outdoor', event: 1500 }] }), 1, track ? 'outdoor' : 'xc');
    assert.equal(c.n, most, key); assert.ok(h(most).length, key); assert.equal(h(most + 1).length, 0, key);
  }
});
test('ceremony: your own moment is your place, a coach\'s his team\'s trophy; nobody of yours up there: none', () => {
  const c = at('college', 'nationals', 200);
  assert.equal(c.calls[yourCall(c, { me: 'a23', team: 't5' })].from, 21);
  assert.equal(c.calls[yourCall(c, { me: 'a4', team: 't4' })].from, 5);
  assert.equal(c.calls[yourCall(c, { me: 'a90', team: 't0' })].k, 'team');
  assert.equal(c.calls[yourCall(c, { team: 't7' })].from, 8);
  assert.equal(yourCall(c, { me: 'a90', team: 'none' }), -1);
  assert.equal(isYours(c, { me: 'a90', team: 'none' }), false); assert.equal(isYours(c, { me: 'a90', team: 't7' }), true); assert.equal(isYours(c, { me: 'a39', team: null }), true);
  assert.equal(c.calls[photoCall(c, { me: 'a0', team: 't0' }, true)].k, 'team'); assert.equal(c.calls[photoCall(c, { me: 'a0', team: 't0' }, false)].k, 'one');
});
test('ceremony: its picture is kept with the season the meet is in', () => {
  assert.equal(awardFor('c', { tier: 'college', team: { id: 'x' }, seed: 5, season: 3 }, { key: 'conf' }).keep, 'c5:3');
  assert.equal(awardFor('d', { tier: 'college', team: { id: 'x' }, seed: 5, season: 3 }, { key: 'dual' }), null);
});
test('ceremony: over the country all of them stand in one straight line in order, the winner between the second and the third; on a track the first three on the podium', () => {
  for (let n = 1; n <= 40; n++) {
    const L = stand(n), x = L.map((a) => a[0]);
    assert.equal(L.length, n); assert.ok(L.every(([, y, z]) => y === 0 && z === 0), `${n}: one behind or over another`);
    const S = [...x].sort((a, b) => a - b); for (let i = 1; i < n; i++) assert.ok(S[i] - S[i - 1] > 0.6, `${n}: ${i}`);
    assert.ok(Math.abs(S[0] + S[n - 1]) < 1e-9);
    const H = stand(n, false, 15).map((a) => a[0]).sort((a, b) => a - b); for (let i = 1; i < n; i++) assert.ok(H[i] - H[i - 1] > (i <= 15 ? 0.8 : 0.6), `${n}: ${i}, holding`);
    if (n > 2) assert.ok(x[1] < x[0] && x[0] < x[2]);
    for (let i = 3; i < n; i++) assert.ok(x[i] > x[i - 1]);
  }
  for (const n of [3, 5, 6, 7, 8, 9]) {
    const L = stand(n, true), X = L.map((a) => a[0]); assert.ok(Math.abs(Math.min(...X) + Math.max(...X)) < 1e-9, `${n}: as far out on both sides`); assert.ok(L[0][2] > L[1][2] && L[1][2] > L[2][2]); assert.ok(L.slice(3).every((a) => a[2] === 0));
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(L[i][0] - L[j][0], L[i][1] - L[j][1]) > 0.6, `${n}: ${i} and ${j}`);
  }
});
test('ceremony: the stage and what is given are the real meets\' own', () => {
  const set = (tier, key, o) => at(tier, key, 60, o).set;
  assert.deepEqual(set('college', 'nationals'), { stage: 'ncaa', wood: 15, wing: 0 });
  assert.deepEqual(set('college', 'nationals', { meet: 'NAIA Championships' }), { stage: 'line', wood: 0, wing: 0 });
  assert.deepEqual(set('college', 'regional'), { stage: 'line', wood: 1, wing: 0 });
  assert.deepEqual(set('hs', 'nationals'), { stage: 'nxn', wood: 0, wing: 3 });
  assert.equal(set('hs', 'state').stage, 'line'); assert.equal(set('pro', 'worlds').stage, 'steps'); assert.equal(set('college', 'tncaa', { track: true }).stage, 'steps');
});
test('ceremony: a real race with an award runs as it does without one', () => {
  const run = (award) => {
    const f = makeField(new RNG(4), { divKey: 'colM', nTeams: 8 }), r = new Race({ course: courseFor('vcp'), divKey: 'colM', distance: 2500, entrants: f.entrants, teams: f.teams, playerIds: [], scoring: scoringFor('college'), meetName: 'NCAA Championships', seed: 4, award });
    r.simulateToEnd(); return r;
  };
  const a = run(null), b = run(awardOf('college', { key: 'nationals' })), t = (r) => r.results().map((x) => `${x.r.idx} ${x.r.time}`).join(); // (ids are numbered on from race to race)
  assert.equal(t(a), t(b)); assert.equal(ceremonyOf(a), null);
  const c = ceremonyOf(b);
  assert.equal(c.n, 40); assert.equal(c.teams.length, 4); assert.ok(c.teams.every((x) => x.runners.length === 7 && x.name && x.places.length === 5));
});
test('ceremony: on a track the podium and its banner stand on the grass clear of the long jump, seen straight across from the home straight', () => {
  const I = /** @type {any} */ ({ cx: 100, cy: 50, ux: 1, uy: 0, nx: 0, ny: 1, Rk: 36, sh: 42, z: 0 }), p = onInfield(I, false, 4);
  assert.ok(100 - p.x - 4 - 21 >= 3, 'the banner is a few meters past the pit'); assert.ok(p.y - (50 - 36) > 2, 'on the grass, inside the curb');
  assert.ok(Math.abs(p.yaw - Math.PI / 2) < 1e-9, 'square across the infield');
  const q = onInfield({ ...I, Rk: 18 }, true, 4); assert.ok(50 - q.y - 8 > 2 && q.y - (50 - 18 + 4.2) > 2, 'indoors between the two runways');
});

test('ceremony: sent to the worker that has the race as numbers, and put together there again', () => {
  const race = done(awardOf('college', { key: 'nationals' }), 60), C = ceremonyOf(/** @type {any} */ (race)), R = race.results().map((x, i) => Object.assign(x.r, { idx: i, bib: 100 + i }));
  const m = sent(/** @type {any} */ (C)), D = unsent(structuredClone(m), R);
  assert.deepEqual(m.who.slice(0, 2), [[0, 100], [1, 101]]);
  assert.deepEqual(D.who.map((r) => r.ath.id), C?.who.map((r) => r.ath.id));
  assert.deepEqual(D.teams.map((t) => t.runners.map((r) => /** @type {any} */ (r).bib)), C?.teams.map((t) => t.runners.map((r) => /** @type {any} */ (r).bib)));
  assert.deepEqual(D.calls, C?.calls);
});
test('ceremony: the last picture has the middle in the middle: the podium\'s first place, or whoever of the line is in it, under a banner', () => {
  for (const [W, H] of [[1280, 720], [1920, 1080], [390, 844], [844, 390]]) {
    for (const [tier, key, n, track] of [['college', 'tncaa', 12, true], ['hs', 'tstate', 9, true], ['pro', 'tzurich', 12, true], ['college', 'nationals', 60], ['college', 'conf', 60], ['hs', 'state', 60]]) {
      const C = at(tier, key, n, { track: !!track }), S = new Stage(/** @type {any} */ ({ W, H, course: { track } }), C, 'A meet', {}), x = S.shot(C.calls.length - 1).x;
      assert.ok(S.banners(S.deckW()).includes(x), `${key} ${W}: a banner over the middle`);
      if (track) { assert.equal(x, 0); continue; }
      const X = S.spots.map((a) => a[0]).sort((a, b) => a - b), seen = X.filter((a) => a <= 2 * x - X[0] + 1e-9);
      assert.ok(seen.length >= 3 && Math.abs(seen[0] + seen[seen.length - 1] - 2 * x) < 1e-9, `${key} ${W}: as much room on both sides`);
    }
  }
});
test('ceremony: every stroke of every figure on a bib is as wide as the next, on whole pixels, at any size and height', () => {
  globalThis.Path2D ??= /** @type {any} */ (class { moveTo() {} lineTo() {} quadraticCurveTo() {} closePath() {} });
  const kit = { primary: '#123456', secondary: '#ffffff', shorts: '#111111', style: 'plain' };
  for (let s = 16; s < 130; s += 1.75) for (const height of [1.58, 1.7, 1.83, 1.9]) for (const bib of [101, 234, 567, 890, 11, 7]) {
    /** @type {number[][]} */ const L = []; let k = 1, col = '';
    const g = new Proxy({}, { set: (_, p, v) => { if (p === 'fillStyle') col = v; return true; }, get: (_, p) => {
      if (p === 'scale') return (/** @type {number} */ a) => { k *= a; };
      return p === 'fillRect' ? (/** @type {number[]} */ ...r) => { if (col === '#1c1c22') L.push(r.map((v) => v * k)); } : () => {};
    } });
    drawRunnerFront(/** @type {any} */ (g), 0, 0, s, /** @type {any} */ ({ skin: '#e4b08a', hair: '#1a1512', hairStyle: 'short', height }), /** @type {any} */ (kit), { bib });
    const w = Math.round(L[0][2]), set = new Set(L.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`));
    for (const r of L) { assert.ok(r.every((v) => Math.abs(v - Math.round(v)) < 1e-6), `${bib} at ${s}: on whole pixels`); assert.ok(Math.abs(r[2] - w) < 1e-6 && Math.abs(r[3] - w) < 1e-6, `${bib} at ${s}: ${r}`); }
    assert.equal(set.size, [...String(bib)].reduce((n, c) => n + DIGITS[+c].reduce((m, row) => m + [1, 2, 4].filter((b) => row & b).length, 0), 0), 'and none missing');
  }
});
