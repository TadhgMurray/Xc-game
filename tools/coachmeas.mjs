// Whole coaching seasons with no page, for what a change does to the balance: cross country, every meet run, then signing day.
//
//   node tools/coachmeas.mjs [--n 24] [--from 1] [--seasons 2] [--tier hs] [--root .] [--name 0] [--summer slow] [--ease 0] [--par 4]
//
// --name B: every runner's buy-in raised by B at the start (a coach they have heard of). --summer K: the summer picked each
// year. --ease 1: everyone who is sore is eased off each week. The same --from and --n are the same teams, so two runs compare
// team by team; --bus none|best|lift|push|rest: what is said to whoever talks on the bus home (--json out.json keeps each team's rows).
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const bus = arg('bus', ''), BEST = { worrier: 'lift', racer: 'push', grinder: 'push', leader: 'push', free: 'rest', steady: 'lift' };
const n = +arg('n', 24), from = +arg('from', 1), par = +arg('par', 4), root = path.resolve(arg('root', path.join(path.dirname(fileURLToPath(import.meta.url)), '..')));

/** one team's seasons */
async function team(seed) {
  globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };
  const R = pathToFileURL(root).href + '/js/', M = await import(R + 'game/manager.js'), { RNG } = await import(R + 'util.js'), { HS_TEAMS, COLLEGES } = await import(R + 'data/names.js');
  const { ovr } = await import(R + 'sim/athlete.js');
  const CO = await import(R + 'game/coaching.js'), BUS = bus ? await import(R + 'game/busHome.js') : null;
  const r = new RNG(seed); Math.random = () => r.next();
  const tier = arg('tier', 'hs'), regs = Object.keys(HS_TEAMS), reg = regs[seed % regs.length], rows = [];
  const d = M.newDynasty({ tier, sex: seed % 2 ? 'M' : 'F', region: reg, team: tier === 'hs' ? HS_TEAMS[reg][seed % HS_TEAMS[reg].length] : COLLEGES[(seed * 7) % COLLEGES.length], build: 'contender', coach: 'T' });
  for (const a of d.roster) a.buy = Math.min(1, a.buy + +arg('name', 0));
  const ease = +arg('ease', 0), pick = arg('summer', '');
  for (let y = 0; y < +arg('seasons', 2); y++) {
    if (pick) CO.pickSummer(d, pick);
    const n0 = d.roster.length, hurt = new Set(), all = d.roster.map((a) => a.id); let rides = 0, quit = 0, soreAt = 0, outAt = 0, weeks = 0, buyAt = 0, places = 0, meets = 0;
    for (let st = 'ok'; st === 'ok'; st = M.nextWeek(d)) {
      const e = M.current(d), summer = !!e.summer;
      if (!summer && !weeks) { soreAt = d.roster.filter((a) => a.sore).length; outAt = d.roster.filter((a) => a.injury > 0).length; buyAt = d.roster.reduce((s, a) => s + a.buy, 0) / d.roster.length; weeks = 1; }
      const rd = bus && BUS?.rideOf(d);
      if (rd) { rides++; if (bus !== 'none') BUS.answerRide(d, bus === 'best' ? BEST[rd.a.pers] : bus); }
      if (ease) for (const a of d.roster) a.load = a.sore && !a.injury ? 'easy' : 'normal';
      const w = M.advanceWeek(d);
      if (summer) for (const a of [...w.sore, ...w.injuries]) hurt.add(a.id);
      quit += w.quit?.length ?? 0;
      if (e.type === 'meet' && !M.meetSkipped(d, e)) { const x = M.buildMeet(d, e.meet); x.simulateToEnd(0.5); M.recordMeet(d, x, e.meet);
        const p = d.results[`${d.season}:${e.meet.key}`]; if (p?.teamPlace) { places += p.teamPlace / p.of; meets++; } }
    }
    const pos = M.stateRank(d), h = d.goal, g = d.results[`${d.season}:${h.key}`];
    const seven = d.lineup.map((id) => M.byId(d, id)).filter(Boolean);
    rows.push({ seed, y, hit: hurt.size / n0, sore: soreAt / n0, out: outAt / n0, quit, buy: buyAt, rank: pos, met: g?.teamPlace && g.teamPlace <= h.place ? 1 : 0, place: meets ? places / meets : 1,
      ovr: seven.reduce((s, a) => s + ovr(a.a), 0) / Math.max(1, seven.length), left: all.length, rides });
    M.beginOffseason(d);
    if (d.phase === 'jobs') { if (d.jobs.fired) M.takeJob(d, 0); else M.stayPut(d); }
    (d.prospects ?? []).slice(0, M.slots(d)).forEach((p) => { p.offered = true; });
    M.signingDay(d);
  }
  return rows;
}
if (process.argv.includes('--child')) { const out = []; for (const s of arg('list', '').split(',')) out.push(...await team(+s)); process.stdout.write(JSON.stringify(out)); }
else {
  const seeds = Array.from({ length: n }, (_, i) => from + i), t0 = Date.now();
  const parts = await Promise.all(Array.from({ length: par }, (_, p) => new Promise((ok, no) => {
    const list = seeds.filter((_s, i) => i % par === p); if (!list.length) return ok([]);
    execFile(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2), '--child', '--list', list.join(',')], { maxBuffer: 1e8 }, (e, o) => (e ? no(e) : ok(JSON.parse(o))));
  })));
  const rows = parts.flat(), mean = (k) => rows.reduce((s, r) => s + r[k], 0) / rows.length, se = (k) => { const m = mean(k); return Math.sqrt(rows.reduce((s, r) => s + (r[k] - m) ** 2, 0) / rows.length / Math.max(1, rows.length - 1)); };
  const f = (k, q = 1, d = 1) => `${(mean(k) * q).toFixed(d)} ±${(se(k) * q).toFixed(d)}`;
  if (arg('json', '')) fs.writeFileSync(arg('json', ''), JSON.stringify(rows));
  console.log(`${rows.length} seasons, ${((Date.now() - t0) / 1000).toFixed(0)} s | hurt or sore in summer ${f('hit', 100, 0)}%, sore week 1 ${f('sore', 100, 0)}%, out week 1 ${f('out', 100, 0)}%, quit ${f('quit')} | buy-in ${f('buy', 100, 0)}% | goal met ${f('met', 100, 0)}%, state rank ${f('rank')}, place in field ${f('place', 100)}%, seven's OVR ${f('ovr')}`);
}
