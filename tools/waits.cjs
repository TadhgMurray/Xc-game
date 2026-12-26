// The engine's waits outside a race you watch: what js/sim and js/game do at one click, in a page slowed --cpu times. The calls are
// the ones the screens make, without their drawing (tools/menus.cjs has that). total: click to answer. held: the longest the page
// stands still (a race run to its end gives it a turn every 40 ms: ui/runOut.js; the rest is done in one go). Then each part.
//   node tools/waits.cjs [--root .] [--cpu 4] [--runs 3] [--only meet,track,coach,dyn,team,book,save,replay,ahead] [--save save.json] [--profile name] [--hash 1]
// --save: a browser's storage as JSON (tools/careerplay.cjs writes one), for saving and opening a long career. --profile: one part's
// functions, by their own time. --hash: a hash of all each case ends with, so two checkouts can be held against each other.
const { chromium } = require('playwright'), fs = require('fs'), { opt, serve, patch } = require('./pagekit.cjs');
const only = opt('only', 'meet,track,coach,dyn,team,book,save,replay,ahead').split(',');

/** in the page @param {any} o */
async function measure(o) {
  const g = (p) => import(`/js/${p}.js`), L = [], R = [];
  const [K, C, D, TC, T, U, REC, RAT, RP, CS, F, RC, N] = await Promise.all(['game/career', 'game/coach', 'game/manager', 'game/teamCareer', 'game/track', 'util', 'game/records', 'sim/rating', 'game/replay', 'data/courses', 'game/fields', 'sim/race', 'data/names'].map(g));
  const nap = () => new Promise((r) => setTimeout(r, 30));
  const hash = (v) => { const s = JSON.stringify(v, (k, x) => (x instanceof Set ? [...x] : x)) ?? ''; let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  let P = null;
  /** one part, done in one go */ const part = (name, f) => { const pf = o.profile === name; if (pf) console.log('@@start'); const t = performance.now(), v = f(), ms = performance.now() - t; P.push([name, ms, ms]); return v; };
  /** a generator, given the page's turns */ const sliced = (name, it) => { let sum = 0, most = 0, r; do { const t = performance.now(); do r = it.next(); while (!r.done && performance.now() - t < 40); const d = performance.now() - t; sum += d; most = Math.max(most, d); } while (!r.done); P.push([name, sum, most]); return r.value; };
  const run = (race, dt = 0.25) => { sliced('race', race.endSteps(dt)); if (!race.cuts && !race.relay) race._ratings = sliced('ratings', RAT.rateRaceSteps(race)); return race; };
  const brief = (race) => race.runners.map((r) => [r.ath.id, r.time, r.place]);
  const wait = async (name, f) => { await nap(); P = []; const out = await f(); L.push([name, P]); R.push([name, hash(out)]); };
  const seed = (n) => globalThis.__reseed(n);
  const school = N.HS_TEAMS.Northeast[0];
  const career = () => { seed(5); return K.newCareer({ sex: 'M', talent: 'prospect', archetype: 'balanced', tactic: 'pack', region: 'Northeast', school, first: 'A', last: 'B' }); };
  const toMeet = (c, X, last) => { for (let i = 0; i < 60; i++) { const e = X.current(c), m = X.meetOf(e); if (m && !m.track && (!last || c.wi >= c.sched.length - 2)) return m; X.advanceWeek(c); X.nextWeek(c); } return null; };
  localStorage.clear();
  for (let n = 0; n < o.runs; n++) {
    if (o.only.includes('meet')) for (const last of [false, true]) { const c = career(), meet = toMeet(c, K, last);
      await wait(`career meet, ${last ? 'the last' : 'the first'}`, () => { const rep = part('week', () => K.advanceWeek(c)), race = part('field', () => K.buildMeet(c, meet)); P.n = race.runners.length; if (race.player?.ctrl) race.player.ctrl.auto = true; run(race); part('record', () => K.recordMeet(c, race, meet)); part('next week', () => K.nextWeek(c)); part('save', () => K.saveCareer(c)); part('book', () => REC.recordRace(race, { mode: 'player' })); return [brief(race), rep, c]; }); }
    if (o.only.includes('track')) { const c = career(); c.wi = c.sched.length; c.ath.a.end += n * 0.37; await wait('cross country over, on to track', () => { part('its events suggested', () => T.startTrack(c)); return c; }); }
    if (o.only.includes('coach')) { seed(9); const cg = C.newCoach({ name: 'X', seed: 11 }); cg.rep = 60; for (let i = 0; i < 4; i++) { if (!cg.prospects.length) C.refreshProspects(cg); C.signProspect(cg, cg.prospects[0].id); }
      for (const e of cg.squad) e.c.coachRest = null;
      let k = 0; for (let w = 0; w < 14 && k < 2; w++) { const J = C.active(cg).filter((e) => { const v = K.weekNow(e.c); return v.type === 'meet' && !K.meetSkipped(e.c, v); }).length; if (J < 2) { C.simWeek(cg); continue; } k++;
        if (k === 2) for (const e of C.active(cg).slice(0, 2)) e.c.ath.injury = 3; // (two are out: their teams race without them)
        await wait(k === 2 ? 'coach\'s week, two of them hurt' : 'coach\'s week, all race', () => { C.startWeekSteps ? sliced('the week', C.startWeekSteps(cg)) : part('the week', () => C.startWeek(cg)); const out = []; for (let job = C.nextJob(cg); job; job = C.nextJob(cg)) { const race = part('field', () => C.buildJob(cg, job)); part('preview', () => C.fieldPreview(race)); C.prepRace(cg, race); run(race); part('finish', () => C.finishJob(cg, race)); part('save', () => C.saveCoach(cg)); part('book', () => REC.recordRace(race, { mode: 'coach' })); out.push(brief(race)); } const r = part('end of week', () => C.endWeek(cg)); part('save', () => C.saveCoach(cg)); return [out, r, cg]; }); } }
    if (o.only.includes('dyn')) for (const tier of ['hs', 'college']) { seed(3); const d = D.newDynasty({ tier, sex: 'M', region: 'Northeast', team: tier === 'hs' ? school : N.COLLEGES[0].id ?? N.COLLEGES[0], build: 'contender', coach: 'X' }); D.saveDynasty(d);
      await wait(`program (${tier}), all of the summer`, () => { part('weeks', () => { while (D.inSummer(d)) { D.advanceWeek(d); D.nextWeek(d); } }); part('save', () => D.saveDynasty(d)); return d; });
      await wait(`program (${tier}), a whole season simulated`, () => { const out = []; for (let i = 0; i < 40; i++) { const e = D.current(d); if (!e) break; const m = D.meetOf(e), rep = part('week', () => D.advanceWeek(d)); void rep; let st;
        if (m && !m.track && !D.meetSkipped(d, e)) { const race = part('field', () => D.buildMeet(d, m)); run(race); part('record', () => D.recordMeet(d, race, m)); part('book', () => REC.recordRace(race, { mode: 'manager', myTeam: d.team.id })); out.push(brief(race)); }
        st = part('next week', () => D.nextWeek(d)); part('save', () => D.saveDynasty(d)); if (st === 'season-end') break; } return [out, d]; }); }
    if (o.only.includes('team')) for (const weeks of [14, 38]) { const now = Date.UTC(2026, 0, 5, 9), def = TC.newTeamDef({ code: 'ABC234', name: 'Hill Harriers', region: 'Southwest', school: 2, rule: { kind: 'daily', at: 1200 }, seed: 99, now }), sheets = {};
      const T1 = { code: def.code, uid: 'ua', owner: 'ua', def, c: TC.startCareer(def, { first: 'Ana', last: 'Test', sex: 'F', talent: 'prospect', archetype: 'balanced', tactic: 'pack' }, { uid: 'ua', g: 0, now }), row: null, rows: {} };
      T1.row = TC.newRow(T1, { now }); const rows = TC.teamState(T1, now).rows; let k = 0;
      for (let g1 = 0; g1 < weeks; g1++) { const meet = async () => { const inp = part('inputs', () => TC.newInputs(def, rows, g1, 'hsG', { by: 'ua', now, sheets })), race = inp && part('field', () => TC.computerRace(def, inp)); if (!race) return null; P.n = race.runners.length; run(race);
          const sh = part('sheet', () => TC.sheetFrom(def, inp, race)); sheets[`${g1}|hsG`] = sh; part('book', () => REC.recordRace(race, { mode: 'player' })); return brief(race); };
        P = []; const m = TC.meetAt(def, g1, 'F'); if (m && !m.track && k < 1 && weeks < 20) { k++; await wait('team career\'s meet', meet); } else await meet(); }
      await wait(`back to a team career after ${weeks} weeks away`, () => { const o1 = { g: weeks, sheets, rows, uid: 'ua', now }; if (TC.catchUpSteps) sliced('caught up', TC.catchUpSteps(T1.c, def, o1)); else part('caught up', () => TC.catchUp(T1.c, def, o1)); return T1.c; }); }
    if (o.only.includes('book') || o.only.includes('replay') || o.only.includes('ahead')) { const course = CS.COURSES.find((c) => c.id === 'mtsac'), div = 'colM'; let race;
      const make = () => { const f = F.makeField(new U.RNG(3), { divKey: div, nTeams: 30 }); return new RC.Race({ playerIds: [f.entrants[5].id], course, divKey: div, distance: CS.raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: F.scoringFor('college'), seed: 9 }); };
      await wait('race page: a field and its race made', () => { race = part('field and race', make); P.n = race.runners.length; part('forecast', () => K.meetForecastFor(career(), { key: 'x', name: 'y', course: 'mtsac', week: 5 })); return brief(race); });
      if (race.player?.ctrl) race.player.ctrl.auto = true; const tape = new RP.Tape(race, (r) => r.isPlayer);
      await wait('a race asked for early: its end, tape and all', () => { const it = race.endSteps(0.25); sliced('race', (function* () { while (!it.next().done) { if (!tape.over) tape.note(); yield; } })()); race._ratings = sliced('ratings', RAT.rateRaceSteps(race)); part('what decided it', () => RP.decidedOnce(tape)); return brief(race); });
      if (race.runners.length > 1) { await wait('records after it', () => { part('book', () => REC.recordRace(race, { mode: 'player' })); return localStorage.getItem('harrier.records'); }); const W = RP.decidedOnce(tape);
        if (W) await wait('the replay opened, and to its end', () => { const rp = part('opened', () => new RP.Replay(tape, W)); part('to its end', () => rp.to(rp.t1)); return rp.race.runners.map((r) => [r.s, r.l]); }); } }
    if (o.only.includes('save') && o.save) { localStorage.clear(); for (const [k, v] of Object.entries(o.save)) localStorage.setItem(k, v); const kb = (k) => Math.round((localStorage.getItem(k)?.length ?? 0) / 1024);
      for (const [key, load, save] of [['harrier.career', K.loadCareer, K.saveCareer], ['harrier.dynasty', D.loadDynasty, D.saveDynasty]]) { if (!localStorage.getItem(key)) continue; let c; await wait(`${key}, ${kb(key)} KB, season ${JSON.parse(localStorage.getItem(key)).season}`, () => { c = part('opened', load); part('saved', () => save(c)); return localStorage.getItem(key); }); }
      await wait(`the record book, ${kb('harrier.records')} KB`, () => part('opened', REC.loadBook)); localStorage.clear(); }
  }
  return { L, R };
}

(async () => {
  const S = await serve(opt('root', '.')), b = await chromium.launch(), cpu = +opt('cpu', 4), prof = opt('profile', '');
  const pg = await b.newPage(); pg.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await pg.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' })); await pg.addInitScript(patch, [1, true]); await pg.goto(`${S.url}blank`);
  const cdp = await pg.context().newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const save = opt('save', '') ? JSON.parse(fs.readFileSync(opt('save'), 'utf8')) : null;
  const { L, R } = await pg.evaluate(measure, { only, runs: +opt('runs', 3), save, profile: '' });
  if (prof) { const P = (await cdp.send('Profiler.stop')).profile, by = new Map(P.nodes.map((x) => [x.id, x])), up = new Map(), own = new Map(), tot = new Map(); for (const x of P.nodes) for (const c of x.children ?? []) up.set(c, x.id);
    const nm = (x) => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').pop()}:${x.callFrame.lineNumber + 1}`;
    P.samples.forEach((id, i) => { const st = []; for (let k = id; k != null; k = up.get(k)) st.push(nm(by.get(k))); if (!st.some((s) => s.startsWith(`${prof} `))) return; const d = (P.timeDeltas[i + 1] ?? 0) / 1000; own.set(st[0], (own.get(st[0]) ?? 0) + d); for (const s of new Set(st)) tot.set(s, (tot.get(s) ?? 0) + d); });
    for (const [l, m] of [['own', own], ['with all it calls', tot]]) console.log(`-- ${prof}, ${l}, ms\n` + [...m].sort((x, y) => y[1] - x[1]).slice(0, 24).map(([k, v]) => `${v.toFixed(0).padStart(6)} ${k}`).join('\n')); }
  const by = new Map(); for (const [n, P] of L) by.set(n, [...(by.get(n) ?? []), P]);
  const rows = [...by].map(([n, all]) => { const A = all.map((P) => { const m = new Map(); for (const [k, t, h] of P) { const x = m.get(k) ?? [0, 0, 0]; m.set(k, [x[0] + t, Math.max(x[1], h), x[2] + 1]); } return { t: P.reduce((s, x) => s + x[1], 0), h: Math.max(...P.map((x) => x[2])), m }; }).sort((x, y) => x.t - y.t); return { n, ...A[A.length >> 1] }; }).sort((x, y) => y.t - x.t);
  console.log(`${cpu}x slower, the middle one of ${opt('runs', 3)}\n total   held`);
  for (const r of rows) console.log(`${r.t.toFixed(0).padStart(6)} ${r.h.toFixed(0).padStart(6)}  ${r.n}\n                 ${[...r.m].sort((x, y) => y[1][0] - x[1][0]).filter((x) => x[1][0] >= 1).map(([k, [t, h, c]]) => `${k}${c > 1 ? ` x${c}` : ''} ${t.toFixed(0)}${c > 1 ? ` (most ${h.toFixed(0)})` : ''}`).join(', ')}`);
  if (opt('hash', '')) for (const [n, h] of R) console.log('hash', h, n);
  await b.close(); S.close();
})().catch((e) => { console.error(e); process.exit(1); });
