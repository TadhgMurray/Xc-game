// How often a race isn't run flat out by everyone, a season at each level, and how those races went:
// node tools/easymeas.mjs [careers] [lines to print]
globalThis.localStorage = /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } });
const R = new URL('../js/', import.meta.url).href;
const { RNG } = await import(R + 'util.js'), { HS_TEAMS } = await import(R + 'data/names.js'), K = await import(R + 'game/career.js'), T = await import(R + 'game/track.js');
const { Race } = await import(R + 'sim/race.js'), { easyLine, isTempo } = await import(R + 'sim/easyRace.js');
const N = +(process.argv[2] ?? 20), SHOW = +(process.argv[3] ?? 0);
const seeded = (s, f) => { const k = Math.random, r = new RNG(s); Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
const UP = { college: (c) => { c.year = 4; K.goToCollege(c, K.collegeOffers(c)[0]); }, pro: (c) => { c.tier = 'college'; c.year = 4; K.turnPro(c); } };
/** @type {Record<string, any>} */ const tab = {}, told = [];
let now = '', c;
const run = Race.prototype.simulateToEnd;
Race.prototype.simulateToEnd = function (dt) {
  run.call(this, dt);
  if (!this.playerIds.has('me') || !now) return;
  const t = (tab[now] ??= { seasons: 0, races: 0 });
  t.races++;
  if (this.easy) {
    t[this.easy.k] = (t[this.easy.k] ?? 0) + 1;
    const P = this.player, w = this.results()[0].r;
    told.push(`${now}, ${this.meetName}, ${this.course.track ? this.D + ' m' : 'cross country'}: ${this.events.filter((e) => /tempo|obody wants|sitting in/.test(e.text)).map((e) => e.text).join(' ')} Results: ${easyLine(this) ?? '(nothing)'} Won in ${w.time.toFixed(1)}; you ${P.place}${isTempo(this, w) ? ' (a tempo won)' : ''}.`);
  }
};
const part = (name) => { now = name; (tab[name] ??= { seasons: 0, races: 0 }).seasons++; };
function play() {
  for (let st = 'ok', n = 0; st === 'ok' && n < 40; n++) {
    const e = K.current(c);
    K.advanceWeek(c);
    if (e.type === 'meet' && !K.meetSkipped(c, e)) {
      if (e.meet.track) T.simMeet(c, e.meet, 0.3);
      else { const r = K.buildMeet(c, e.meet); if (r.player?.ctrl) r.player.ctrl.auto = true; r.simulateToEnd(0.3); K.recordMeet(c, r, e.meet); }
    }
    st = K.nextWeek(c);
  }
}
const regs = ['Northeast', 'Midwest', 'South', 'West'].filter((r) => HS_TEAMS[r]);
for (let s = 1; s <= N; s++) for (const tier of ['hs', 'college', 'pro']) seeded(s * 31, () => {
  const reg = regs[s % regs.length];
  c = K.newCareer({ first: 'Test', last: 'Runner', sex: s % 2 ? 'M' : 'F', region: reg, school: HS_TEAMS[reg][0], archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed: s * 977 });
  if (tier !== 'hs') { for (const k of Object.keys(c.ath.a)) c.ath.a[k] = Math.min(97, c.ath.a[k] + (tier === 'pro' ? 24 : 12)); UP[tier](c); }
  part(`${tier} cross country`); play();
  if (T.canStartIndoor(c) && T.startIndoor(c, null)) { part(`${tier} indoor`); play(); }
  if (T.canStartTrack(c) && T.startTrack(c, null)) { part(`${tier} outdoor`); play(); }
});
for (const [k, t] of Object.entries(tab)) { const e = ['sit', 'tempo', 'team', 'final'].reduce((n, x) => n + (t[x] ?? 0), 0);
  console.log(k.padEnd(22), 'seasons', t.seasons, 'races', t.races, '| a season:', (t.races / t.seasons).toFixed(1), 'races,', (e / t.seasons).toFixed(2), 'not flat out | sit', t.sit ?? 0, 'tempo', t.tempo ?? 0, 'team', t.team ?? 0, 'final', t.final ?? 0); }
for (const x of told.slice(0, SHOW)) console.log('-', x);
