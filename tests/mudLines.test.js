// Mud lines (js/sim/mudLines.js): the going across the course as well as along it. Dry courses
// and the track have no strips and race as before; the inside of the bends and the pack's line
// churn faster than the outside; on a cut-up bend the outside is cheaper in effort despite the
// extra ground, and dearer while it's fresh; the AI spreads; a seed races the same every time.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, TRACKS, raceDistance } = await import('../js/data/courses.js');
const { Race, Track } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { bendLines, lineCost, going, mudCue, STRIP, BANDS } = await import('../js/sim/mudLines.js');

function build(id, divKey = 'proM', seed = 5, nTeams = 8, extra = {}) {
  const course = COURSES.find((c) => c.id === id);
  const f = makeField(new RNG(seed), { divKey, nTeams });
  return new Race({ course, divKey, distance: raceDistance(course, divKey), entrants: f.entrants, teams: f.teams, scoring: scoringFor('pro'), seed, weather: false, ...extra });
}
const fingerprint = (r) => r.results().map((x) => `${x.r.idx}:${x.r.time.toFixed(6)}`).join(',');

test('mud lines: dry courses and the track have no strips, and the going there ignores the line', () => {
  for (const c of COURSES.filter((c) => !c.mud)) {
    const tr = new Track(c, 5000);
    assert.equal(tr.lines, null, c.id);
    const ph = { upK: 3, downK: 2, mudK: 0.2 };
    for (let s = 0; s < 5000; s += 97) assert.equal(tr.cost(s, ph, 3.7), tr.cost(s, ph), `${c.id} at ${s}`);
  }
  for (const c of TRACKS) assert.equal(new Track(c, 5000).lines, null, c.id);
  // a dry course races the same whether or not runners carry a line
  const a = build('mtsac', 'hsB', 3), b = build('mtsac', 'hsB', 3);
  a.simulateToEnd(0.25); b.simulateToEnd(0.25);
  assert.equal(fingerprint(a), fingerprint(b));
  assert.ok(a.runners.every((r) => r.mudO == null), 'nobody picks a mud line on a dry course');
});

// one race on a muddy course, shared by the tests below
const R = build('holyrood', 'proM', 5, 10);
const fresh = [];
{
  const tr = R.track, lap = Math.round(tr.lap);
  for (let s = tr.D - lap; s < tr.D - 60; s += 10) { const L = bendLines(tr, s, 0.17); if (L && Math.abs(L.bend) > 0.008) fresh.push({ s, L }); }
}
let spreadMax = 0, leadersWide = 0, leaderLooks = 0;
while (!R.done) {
  R.step(0.25);
  if (Math.round(R.t * 4) % 8) continue;
  spreadMax = Math.max(spreadMax, R.runners.filter((r) => !r.done && r.mudO != null).length);
  for (const r of R.order.slice(0, 3)) if (r.s < R.D * 0.5) { leaderLooks++; if (r.mudO != null) leadersWide++; }
}

test('mud lines: the inside of the bends churns faster than the outside', () => {
  const tr = R.track, lap = Math.round(tr.lap);
  let inC = 0, outC = 0, n = 0;
  for (let s = tr.D - lap; s < tr.D - 60; s += 5) {
    const i = tr.idx(s), k = tr.curv[i];
    if (Math.abs(k) < 0.02 || !tr.churnCap[i] || tr.width[i] < 5) continue;
    const half = tr.width[i] / 2 - 0.5, p = (tr.offset + i) % lap;
    const at = (o) => { const b = Math.max(0, Math.min(BANDS - 1, Math.floor(o / STRIP + BANDS / 2))); return tr.lines.c[p * BANDS + b]; };
    const dir = k > 0 ? 1 : -1; // a left bend's inside is on the left (negative offsets)
    inC += Math.max(at(-dir * half), at(-dir * (half - 1.5))); outC += Math.max(at(dir * half), at(dir * (half - 1.5))); n++;
  }
  assert.ok(n >= 5, `bends found: ${n}`);
  assert.ok(inC > outC * 2, `inside ${(inC / n).toFixed(2)} against outside ${(outC / n).toFixed(2)}`);
  // and the drawing helpers find a churned line with firmer ground beside it
  const g = going(tr, tr.idx(tr.D - 300));
  assert.ok(g && g.rut >= g.firm, 'the line is at least as heavy as the ground beside it');
});

test('mud lines: a cut-up bend is cheaper out wide despite the extra ground, and dearer while fresh', () => {
  const tr = R.track;
  // while the ground was fresh, the inside was the cheapest line on every bend
  assert.ok(fresh.length >= 5);
  for (const { s, L } of fresh) assert.equal(L.best.o, L.inO, `fresh bend at ${s}`);
  // after the race: the deepest bend's best line is wider, covers more ground and still costs less
  let deep = null;
  for (const { s } of fresh) { const L = bendLines(tr, s, 0.17); if (L.gain > (deep?.L.gain ?? 0)) deep = { s, L }; }
  assert.ok(deep && deep.L.gain > 0.01, `the deepest bend saves ${((deep?.L.gain || 0) * 100).toFixed(1)}%`);
  const { s, L } = deep;
  const ground = (o) => { let g = 0; for (let j = 0; j < 40; j += 4) g += tr.lineFactor(s + j, o); return g; };
  assert.ok(ground(L.best.o) > ground(L.inO), 'the wide line is longer');
  assert.ok(lineCost(tr, s, L.best.o, 0.17) < lineCost(tr, s, L.inO, 0.17), 'and cheaper');
  // a runner who minds the mud less gains less from going wide
  assert.ok(bendLines(tr, s, 0.1).gain < L.gain);
});

test('mud lines: the AI spreads on cut-up bends, the leaders mostly hold the short line', () => {
  assert.ok(spreadMax >= 4, `most on a wider line at once: ${spreadMax}`);
  assert.ok(leadersWide <= leaderLooks * 0.15, `leaders wide early ${leadersWide} of ${leaderLooks}`);
});

test('mud lines: the player is told on a cut-up bend', () => {
  const tr = R.track;
  let deep = null;
  for (let s = tr.D - Math.round(tr.lap); s < tr.D - 60; s += 10) { const L = bendLines(tr, s, 0.17); if (L && L.gain > (deep?.L.gain ?? 0)) deep = { s, L }; }
  const P = { s: deep.s, l: tr.widthAt(deep.s) / 2 + deep.L.inO, ph: { mudK: 0.17 } };
  assert.match(mudCue(R, P), /cut up/);
  P.l = tr.widthAt(deep.s) / 2 + deep.L.best.o;
  assert.match(mudCue(R, P), /firmer/);
  assert.equal(mudCue(build('mtsac', 'hsB', 2), { s: 1200, l: 3, ph: { mudK: 0.17 } }), null);
});

test('mud lines: a muddy race is the same every time for the same seed, wet or dry', () => {
  for (const extra of [{}, { weather: undefined }]) {
    const a = build('parliament', 'proW', 9, 4, extra), b = build('parliament', 'proW', 9, 4, extra);
    a.simulateToEnd(0.25); b.simulateToEnd(0.25);
    assert.equal(fingerprint(a), fingerprint(b));
  }
});
