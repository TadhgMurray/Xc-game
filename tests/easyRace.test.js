// Races not run flat out by everyone (sim/easyRace.js), and how often there is one (game/easyMeets.js).
globalThis.localStorage ??= /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } });
import test from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../js/util.js';
import { Race } from '../js/sim/race.js';
import { easyLine, isTempo, okEasy, ownPace, tempoTeams, tempoWord } from '../js/sim/easyRace.js';
import { easyFor, EASY_TRACK, EASY_XC, SLOW_FINAL } from '../js/game/easyMeets.js';
import { RunRecorder, noteRace, okRace, raceFrom, rerun, whole, stepsIn, TICK } from '../js/game/runLog.js';
import { cleanInputs } from '../js/game/teamSheets.js';
const { soloRace } = await import('../js/ui/quick.js'), RV = await import('../js/game/rivals.js');

const base = { kind: 'track', track: 'hayward', course: 'vcp', ev: {}, div: 'hsB', field: 'inv', role: 'watch', level: 'star', str: 'allround', name: 'R S', players: 1, mp: [] };
/** a field, seeded, and the race again from it @param {any} o @param {number} seed */
function field(o, seed) {
  const was = Math.random, rng = new RNG(seed + 7);
  Math.random = () => rng.next();
  try { const r = soloRace(new RNG(seed), { ...base, ...o }); return { ...r.cfg, seed: r.seed }; } finally { Math.random = was; }
}
const mile = (seed) => field({ ev: { hs: 1600 } }, seed), final = (seed) => field({ div: 'proM', field: 'champ', ev: { pro: 1500 } }, seed);
const run = (cfg, easy, dt = 0.2) => { const r = new Race(easy ? { ...cfg, easy } : cfg); r.simulateToEnd(dt); return r; };
const said = (r, re) => r.events.filter((e) => re.test(e.text)).length;

test('the best two sit in, and are still at the front at the end', () => {
  const r = run(mile(3), { k: 'sit', s: 22 }), who = r.easy?.who ?? [];
  assert.ok(who.length >= 2 && who.length <= 3, 'a couple of people');
  assert.equal(said(r, /sitting in|nobody wants the lead/), 1, 'said once');
  assert.ok(who[0].place <= 3); assert.match(easyLine(r) ?? '', /sat in and waited: 800 m in 2:\d\d\.\d, and then a kick\.|was let go/);
  assert.ok(!isTempo(r, who[0]), 'they are there to win');
});

test('a tempo: evenly, well inside themselves, and the rest as fast as ever', () => {
  const cfg = mile(3), a = run(cfg), b = run(cfg, { k: 'tempo', s: 22 }), w = b.easy?.who[0];
  assert.ok(w); assert.equal(b.easy?.who.length, 1);
  const was = a.runners[w.idx].time ?? 0;
  assert.ok(w.time > was * 1.04 && w.time < was * 1.13, `${was} ${w.time}`);
  const laps = w.splits.map((t, i) => t - (i ? w.splits[i - 1] : 0)).slice(1);
  assert.ok(Math.max(...laps) / Math.min(...laps) < 1.05, `even laps: ${laps}`);
  assert.equal(said(b, /only a tempo today/), 1);
  assert.equal(tempoWord(b, w), 'only a tempo today'); assert.equal(tempoWord(a, a.runners[w.idx]), '');
  const rest = (r) => r.runners.filter((x) => x.idx !== w.idx).reduce((s, x) => s + (x.time ?? 0), 0) / (r.runners.length - 1);
  assert.ok(Math.abs(rest(b) / rest(a) - 1) < 0.02, 'nobody else is slower for it');
});

test('a team runs it together, and never yours', () => {
  const cfg = field({ kind: 'xc', course: 'vcp', field: 'dual' }, 3), r = run(cfg, { k: 'team', s: 22 }), who = r.easy?.who ?? [], [t] = tempoTeams(r);
  assert.ok(who.length >= 3 && who.every((x) => x.teamId === t));
  const times = who.map((x) => x.time ?? 0);
  assert.ok(Math.max(...times) - Math.min(...times) < 12, `together at the line: ${times}`);
  assert.equal(said(r, /tempo day/), 1);
  for (let s = 1; s < 12; s++) assert.ok(!(new Race({ ...cfg, easy: { k: 'team', s, no: t } }).easy?.who ?? []).some((x) => x.teamId === t));
});

test('a final nobody will lead is slow at first and quick at the end', () => {
  const cfg = final(3), a = run(cfg), b = run(cfg, { k: 'final', s: 22 }), at = (r) => r.passT[160];
  assert.ok(at(b) > at(a) + 8, `800 m: ${at(a)} ${at(b)}`);
  const gap = b.results()[0].r.time - a.results()[0].r.time;
  assert.ok(gap > 3 && gap < 20, `${gap}`);
  assert.match(easyLine(b) ?? '', /Nobody would lead: 800 m in 2:|was let go/);
});

test('going early in a slow final wins more than in a hard one', () => {
  let hard = 0, slow = 0; // (in the steps of a race on the screen: long ones bring back whoever is away more easily)
  for (let s = 1; s <= 14; s++) for (const easy of [undefined, { k: 'final', s: s * 7 + 1 }]) {
    const cfg = final(s), r0 = new Race(cfg), me = [...r0.runners].sort((x, y) => ownPace(r0, y) - ownPace(r0, x))[2].idx;
    cfg.entrants = cfg.entrants.map((e, i) => (i === me ? { ...e, tactic: 'even', ath: { ...e.ath, id: 'me', tactic: 'even' } } : e));
    const won = run(cfg, easy, 1 / 30).runners[me].place === 1;
    if (easy) slow += +won; else hard += +won;
  }
  assert.ok(slow > hard + 1 && slow < 11, `${hard} and ${slow} of 14`);
});

test('no plan: the race it always was; the same plan: the same race; and nothing to it in a cut race or a short one', () => {
  const cfg = mile(4), t = (r) => r.runners.map((x) => x.time);
  assert.equal(new Race(cfg).easy, null);
  assert.deepEqual(t(run(cfg, { k: 'sit', s: 5 })), t(run(cfg, { k: 'sit', s: 5 })));
  assert.equal(new Race({ ...field({ ev: { hs: 800 } }, 3), easy: { k: 'sit', s: 5 } }).easy, null);
});

test('a run in one is written down and comes out the same', () => {
  const cfg = field({ ev: { hs: 1600 }, role: 'race' }, 6), race = new Race({ ...cfg, easy: { k: 'sit', s: 9 } }), rec = new RunRecorder(race), k = { over: 0 };
  assert.ok(rec.ok);
  if (race.player?.ctrl) race.player.ctrl.auto = true;
  for (let i = 0; i < 30000 && race.player?.time == null; i++) {
    const n = whole(1 / 20, k), m = stepsIn(n);
    rec.before(n); for (let j = 0; j < m; j++) race.step(n / TICK / m); rec.after();
  }
  const note = JSON.parse(JSON.stringify(noteRace(new Race({ ...cfg, easy: { k: 'sit', s: 9 } }))));
  assert.ok(okRace(note)); assert.deepEqual(note.ez, { k: 'sit', s: 9 });
  assert.equal(rerun(raceFrom(note), /** @type {any} */ (rec.log)), race.player?.time);
  assert.equal(okRace({ ...note, ez: { k: 'nap', s: 1 } }), false); assert.equal(okRace({ ...note, ez: undefined }), true);
  assert.ok(okEasy(undefined) && !okEasy({ k: 'sit', s: 1.5 }) && !okEasy({ k: 'sit', s: 1, no: 4 }));
});

test('only where nothing rides on it, mostly on the track, and the same whenever it is asked', () => {
  const rate = (meet, ev) => { let n = 0; for (let s = 0; s < 3000; s++) n += +!!easyFor(meet, ev, [s, 1, 2]).easy; return n / 3000; };
  assert.ok(Math.abs(rate({ key: 'topen' }, 1600) - EASY_TRACK.topen) < 0.03); assert.ok(Math.abs(rate({ key: 'dual' }, null) - EASY_XC.dual) < 0.02);
  for (const key of ['conf', 'state', 'sectional', 'regional', 'nationals', 'prenats']) assert.equal(rate({ key, champ: 'x' }, null), 0, key);
  for (const m of [{ key: 'tregional', champ: 'x' }, { key: 'tsect', champ: 'x' }, { key: 'tarcadia', big: true }, { key: 'invite', big: true }]) assert.equal(rate(m, m.key[0] === 't' ? 1600 : null), 0, m.key);
  assert.equal(rate({ key: 'topen' }, 800), 0); assert.equal(rate({ key: 'topen' }, 2001), 0, 'nor over barriers');
  assert.ok(Math.max(...Object.values(EASY_XC)) < Math.min(...Object.values(EASY_TRACK)), 'rarer in cross country');
  assert.ok(Object.values(SLOW_FINAL).every((p) => p < 0.25), 'a championship final only now and then');
  for (let s = 0; s < 200; s++) { const x = easyFor({ key: 'tstate', champ: 'State' }, 1600, [s]).easy; if (x) assert.equal(x.k, 'final'); }
  assert.deepEqual(easyFor({ key: 'topen' }, 1600, [4, 1, 2], 'a'), easyFor({ key: 'topen' }, 1600, [4, 1, 2], 'a'));
});

test('a rival on a tempo has not been beaten, and an old team sheet is as it was', () => {
  const cfg = mile(3), r0 = new Race({ ...cfg, easy: { k: 'tempo', s: 22 } }), t = r0.easy?.who[0].idx ?? 0, me = (t + 3) % cfg.entrants.length;
  cfg.entrants = cfg.entrants.map((e, i) => (i === me ? { ...e, ath: { ...e.ath, id: 'me' } } : e));
  const race = run(cfg, { k: 'tempo', s: 22 }), R = race.runners[t];
  assert.ok(isTempo(race, R));
  const c = /** @type {any} */ ({ season: 1, tier: 'hs', sex: 'M', mates: [], h2h: {}, rivals: [{ ath: R.ath, team: R.team, style: 'balanced', res: {}, prs: {}, since: 1 }] });
  RV.tagRace(c, race);
  assert.match(RV.watchLines(race)[0].t, /ran it as a tempo, so it doesn't count between you/);
  assert.match(RV.afterRace(c, race, /** @type {any} */ ({ key: 'topen', name: 'Opener' }), 1600)[0], /doesn't count/);
  assert.deepEqual(c.h2h, {});
  const sheet = { v: 2, g: 3, div: 'hsB', ev: 1600, seed: 5, ents: {}, players: [], live: false, at: 1, by: '' };
  assert.equal(cleanInputs(sheet)?.ez, undefined); assert.equal(cleanInputs({ ...sheet, ez: 1 })?.ez, 1);
});
