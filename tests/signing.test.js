// Recruiting and college: a school's card ranks it in the season you'd run there, and an inbox message says whose weeks it counts.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } });
const K = await import('../js/game/career.js');
const R = await import('../js/game/recruiting.js');
const P = await import('../js/game/programs.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const career = (/** @type {number} */ seed) => /** @type {any} */ (K.newCareer({ first: 'Test', last: 'Runner', sex: 'F', region: 'Northeast', school: HS_TEAMS.Northeast[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed }));

test('signing: the poll on the card is the one you join', () => {
  for (const pid of ['cSTAN', 'cND', 'cGTWN']) {
    const c = career(5);
    c.year = 4;
    const said = R.programCard(c, pid).rank;
    K.goToCollege(c, { progId: pid, schol: 'full' });
    const d1 = Object.fromEntries(Object.entries(K.colStr(c)).filter(([id]) => P.divOf(P.programById(id)) === 'D1'));
    assert.equal(said, P.nationalRank(/** @type {any} */ (d1), pid), pid);
  }
});

test('inbox: a call in the track season says so, and an older message still reads', async () => {
  const c = career(6), r = R.ensureRecruit(c);
  c.year = 3; c.part = 'track'; c.wi = 0; c.track = { ...c.track, season: 'indoor' };
  c.sched = [{ week: 3, type: 'train' }, { week: 4, type: 'meet', meet: { key: 'imillrose', name: 'Millrose Games', big: true } }];
  for (const id of ['cSTAN', 'cND']) r.interest[id] = 90;
  R.recruitWeek(c);
  const m = r.inbox.find((x) => x.kind === 'call');
  assert.deepEqual([m?.w, m?.in], [3, 'indoor']);
  globalThis.document ??= /** @type {any} */ ({ addEventListener() {}, querySelector: () => null });
  const { inboxHtml } = await import('../js/ui/recruiting.js');
  assert.match(inboxHtml(c), /Season 1, indoor week 3</);
  r.inbox = [{ id: 1, s: 3, w: 0, read: true, kind: 'offer', pid: null, title: 'a', text: 'b' }, { id: 2, s: 3, w: 6, read: true, kind: 'letter', pid: null, title: 'a', text: 'b' }];
  assert.match(inboxHtml(c), /End of season 3<.*Season 3, week 6</s);
});

test('college: Washington U. ends a sentence once, its titles are Division III, and nationals beats the home opener', async () => {
  const T = await import('../js/game/track.js'), { bestOfSeason } = await import('../js/game/proLife.js');
  const c = career(7);
  c.year = 4;
  K.goToCollege(c, { progId: 'cWASH', schol: 'need' });
  assert.match(c.log.map((/** @type {{ text: string }} */ x) => x.text).join('|'), /You signed with Washington U\. /);
  assert.ok(!JSON.stringify(c.log).includes('U..'));
  assert.equal(T.champOf(c, /** @type {any} */ ({ champ: 'NCAA' })), 'NCAA Division III');
  assert.equal(T.champOf(c, /** @type {any} */ ({ champ: 'Conference' })), 'Conference');
  const row = (/** @type {string} */ key, /** @type {number} */ place, pts = 900) => ({ s: 6, tier: 'college', key, place, of: 14, rating: { pts } });
  c.history = [row('iopen', 1, 1055), row('tncaa', 2, 990), row('conf', 1, 1000)];
  assert.equal(bestOfSeason(c, 6)?.key, 'tncaa');
  assert.equal(bestOfSeason(c, 5), null);
});
