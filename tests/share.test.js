// Sharing a result: what is kept, what the picture and the link say, and the server's side of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { kinds } from './raceKinds.mjs';
import { KEPT_DAYS, TALL, WIDE, cardOf, okShared, pictureOf, whatOf, wordsOf } from '../js/game/shareCard.js';
import { noteRace } from '../js/game/runLog.js';
import { dailyOn, dayOf } from '../js/game/daily.js';
import { COURSES, courseById } from '../js/data/courses.js';
import { drawShared, readPng, wide } from '../server/sharePic.mjs';
import { shareApi } from '../server/share.mjs';
const { startRelay } = await import('../server/relay.mjs');

const DAY = 864e5, NOW = Date.UTC(2026, 11, 27, 15);
const MAYA = { k: 'run', c: 'vcp', div: 'hsG', D: 4023.36, place: 1, n: 154, t: 804.9, name: 'Maya Torres', what: 'Championship', mark: 'PR' };
const texts = (s, now = NOW, o = {}) => pictureOf(cardOf(s, now), { wide, ...o }).filter((x) => x.k === 'text').map((x) => x.t);
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'share-'));
const noteOf = (race) => { const note = JSON.parse(JSON.stringify(noteRace(race))); return { note, col: note.tm.map(() => ['#aa0000', '#ffffff']) }; };

test('what is kept: only what the game could have said', () => {
  const s = okShared({ ...MAYA, account: 'x', email: 'a@b.c' }, NOW);
  assert.deepEqual(Object.keys(s).sort(), ['D', 'c', 'day', 'div', 'ev', 'k', 'mark', 'n', 'name', 'place', 'pts', 'run', 't', 'what', 'win']);
  for (const bad of [{ c: 'nowhere' }, { c: '__proto__' }, { div: 'toString' }, { place: 0 }, { place: 200 }, { n: 1e9 }, { t: 1 }, { t: NaN }, { t: '<b>' }, { D: 5 }, { k: 'team' }]) assert.equal(okShared({ ...MAYA, ...bad }, NOW), null, JSON.stringify(bad));
  for (const o of [null, 3, 'x', []]) assert.equal(okShared(o, NOW), null);
  const name = (n) => okShared({ ...MAYA, name: n }, NOW).name;
  assert.equal(name('<script>alert(1)</script>'), 'scriptalert(1)/script');
  assert.equal(name('  José   Núñez\n'), 'José Núñez'); assert.equal(name('go to evil.com'), ''); assert.equal([...name('x'.repeat(500))].length <= 40, true);
  assert.equal(okShared({ ...MAYA, mark: 'World record' }, NOW).mark, '');
  assert.equal(whatOf('Van Cortlandt Park Championship', 'Van Cortlandt Park'), 'Championship');
});
test('the race of the day keeps its course to itself until the day is over', () => {
  const day = dayOf(NOW), d = dailyOn(day), c = courseById(d.course), s = okShared({ ...MAYA, c: d.course, div: d.div, day, run: 3 }, NOW);
  assert.equal(s.day, day);
  const now = JSON.stringify([cardOf(s, NOW).course, cardOf(s, NOW).race, wordsOf(cardOf(s, NOW)), texts(s), pictureOf(cardOf(s, NOW), { wide }).some((x) => x.k === 'way')]);
  assert.ok(!now.includes(c.name) && !now.includes('true'), now); assert.ok(texts(s).includes('3 days in a row'));
  assert.ok(texts(s, NOW + DAY).includes(c.name));
  assert.equal(okShared({ ...MAYA, c: COURSES.find((x) => x.id !== d.course).id, day }, NOW).day, null, 'another course is not the race of the day');
});
test('everything on the picture is on it', () => {
  const long = okShared({ ...MAYA, name: 'Bartholomew Featherstonehaugh-Wigglesworth', place: 1203, n: 1999, t: 35999.9, what: 'International Junior Championship of Everywhere', win: 1234, mark: '' }, NOW);
  for (const id of COURSES.map((c) => c.id)) for (const tall of [false, true]) {
    const { w, h } = tall ? TALL : WIDE;
    for (const o of pictureOf(cardOf({ ...long, c: id }, NOW), { tall, wide })) {
      if (o.k === 'way') for (const [x, y] of o.p) assert.ok(x > 0 && y > 0 && x < w && y < h, id);
      if (o.k !== 'text') continue;
      const l = wide(o.f, o.t, o.s), x = o.a === 'l' ? o.x : o.a === 'r' ? o.x - l : o.x - l / 2;
      assert.ok(x >= 0 && x + l <= w + 1 && o.y <= h && o.y > 0, `${id} ${o.t}`);
    }
  }
});
test('drawn on the server: a PNG of the right size, whatever the name', async () => {
  const f = readPng(fs.readFileSync(new URL('../img/finish/any.png', import.meta.url)));
  for (const name of ['Maya Torres', 'José Núñez', '山田 太郎', 'محمد', '👟', '']) {
    const b = await drawShared(cardOf(okShared({ ...MAYA, name }, NOW), NOW), f), p = readPng(b);
    assert.deepEqual([p.w, p.h], [WIDE.w, WIDE.h]); assert.ok(b.length < 6e5);
  }
});
test('the server: a link, its page, its picture, and the race again', async () => {
  const R = await startRelay({ port: 0, host: '127.0.0.1', data: dir() }), at = `http://127.0.0.1:${R.port}/`;
  try {
    const race = (await kinds()).crystal84(4), post = (b) => fetch(`${at}api/share`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
    const n = noteOf(race), s = { ...MAYA, c: race.course.id, n: race.runners.length, name: 'Ann <i> "O\'Neil"' };
    const { id } = await (await post({ s, ...n })).json();
    assert.match(id, /^[0-9a-z]{12}$/);
    const got = await (await fetch(`${at}api/share/${id}`)).json();
    assert.equal(got.note.seed, n.note.seed); assert.deepEqual(got.note.R.length, n.note.R.length);
    const r = await fetch(`${at}api/r/${id}`), html = await r.text();
    assert.equal(r.status, 200); assert.match(html, /<meta name="robots" content="noindex">/); assert.ok(html.includes(`content="${at}api/r/${id}.png"`)); assert.ok(html.includes(`href="/?race=${id}"`)); assert.ok(!html.includes('<i>'));
    const pic = await fetch(`${at}api/r/${id}.png`); assert.equal(pic.headers.get('content-type'), 'image/png'); assert.equal(readPng(Buffer.from(await pic.arrayBuffer())).w, WIDE.w);
    // none of these is a link, or takes the server down
    for (const p of ['zzzzzzzzzzzz', '0'.repeat(12), '..%2f..%2fusers.json', id.toUpperCase(), 'a'.repeat(3000), '%', '']) { const x = await fetch(`${at}api/r/${p}`); assert.equal(x.status, 404, p); assert.match(await x.text(), /This race is gone/); }
    assert.equal((await fetch(`${at}api/share/zzzzzzzzzzzz`)).status, 404);
    // a race with a name nobody should see in it, or with tags in one, is shared without the race
    const bad = structuredClone(n); bad.note.tn[0] = '<img src=x>';
    const b2 = await (await post({ s, ...bad })).json(); assert.equal((await (await fetch(`${at}api/share/${b2.id}`)).json()).note, undefined);
    assert.equal((await post({ s: { ...s, place: -1 } })).status, 400); assert.equal((await post({ s: { ...s, c: 'griak' === s.c ? 'vcp' : 'griak' }, ...n })).status, 400);
  } finally { await R.close?.(); }
});
test('the server: kept 90 days, through a restart, and only so many', () => {
  const root = dir(); let t = NOW, n = 0;
  const make = (limited = () => false) => shareApi({ dir: root, now: () => t, limited }), A = make(), id = A.keep({ s: MAYA }, '1')[1].id;
  assert.equal(make().read(id).s.name, 'Maya Torres', 'on disk at once');
  t = NOW + KEPT_DAYS * DAY; assert.ok(A.read(id)); assert.equal(A.keep({ s: MAYA }, '1')[0], 200); assert.ok(A.read(id));
  t += DAY; assert.equal(A.read(id), null); A.keep({ s: MAYA }, '1'); assert.ok(!fs.existsSync(path.join(root, 'share', String(dayOf(NOW)))), 'its day is taken away');
  assert.equal(make(() => ++n > 1).keep({ s: MAYA }, '1')[0], 200);
  assert.equal(make(() => true).keep({ s: MAYA }, '1')[0], 429);
  const B = make(); let code = 200, k = 0; while (code === 200 && k < 4000) { code = B.keep({ s: MAYA }, '1')[0]; k++; } assert.equal(code, 503); assert.ok(k <= 3001);
});
test('every course has a finish for its picture, and the arch marks belong to one', () => {
  const at = new URL('../img/finish/', import.meta.url), arch = JSON.parse(fs.readFileSync(new URL('arch.json', at), 'utf8'));
  for (const k of Object.keys(arch)) assert.ok(fs.existsSync(new URL(`${k}.png`, at)), k);
  assert.ok(fs.existsSync(new URL('any.png', at)));
});
test('what a race has to share: yours, your team\'s when you coach it, else the winner\'s', async () => {
  const { toShare } = await import('../js/ui/share.js'), { teamScores } = await import('../js/ui/screenTypes.js'), K = await kinds();
  const over = (r) => { for (const h of r.humans) h.ctrl.auto = true; for (let n = 0; !r.done && n < 60000; n++) r.step(0.1); return r; };
  const crystal = over(K.crystal84(4)), P = crystal.player, own = toShare(crystal, { title: `${crystal.course.name} Invitational`, lines: ['PR. 20:00.0 for this, your first.'] });
  assert.equal(own.s.name, `${P.ath.first} ${P.ath.last}`); assert.equal(own.s.place, P.place); assert.equal(own.s.mark, 'PR'); assert.equal(own.s.what, 'Invitational'); assert.ok(okShared(own.s));
  const dual = over(K.watched(4)), won = toShare(dual, { title: 'Dual' }); assert.equal(won.s.place, 1); assert.equal(won.s.mark, ''); assert.equal(won.note, null);
  const T = teamScores(dual)[2], team = toShare(dual, { title: 'Dual', myTeam: T.teamId }); assert.equal(team.s.k, 'team'); assert.equal(team.s.pts, T.score); assert.equal(team.who.teamId, T.teamId); assert.ok(okShared(team.s));
  const rel = over(K[Object.keys(K).find((k) => /rel|x/i.test(k) && K[k](4).relay)](4)), r = toShare(rel, { title: 'Relay' }), s = okShared(r.s); assert.ok(s && s.ev && s.name); assert.ok(cardOf(s).race.includes(s.ev));
});

test('the picture at the finish: whoever isn\'t in it is out of the race, so the boards by the line are up', async () => {
  const { finishOf } = await import('../js/game/finishMoment.js');
  const runners = [190, 200, 215].map((t) => ({ s: 1000, l: 0, v: 5, time: t, ph: { cs: 5 }, done: true, phase: 0 }));
  const race = /** @type {any} */ ({ D: 1000, t: 220, runners, order: runners, weather: null, done: true });
  const { race: own, r } = finishOf(race, /** @type {any} */ (runners[1]));
  assert.ok(!r.done && r.s > 900, 'the runner is on the way to the line');
  for (const q of own.runners) assert.equal(q.done, q.s < 0, `at ${q.s} m`);
  assert.ok(own.runners.some((q) => q.done), 'somebody is behind, out of the picture');
});
