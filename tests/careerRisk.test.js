// The injury risk a runner's page shows over the next four weeks: about what comes of it, races and all.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } });
const K = await import('../js/game/career.js');
const { MILES } = await import('../js/game/training.js');
const { HS_TEAMS } = await import('../js/data/names.js');

test('career: the injury chance over four weeks counts the races to come', () => {
  let said = 0, was = 0, n = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const c = /** @type {any} */ (K.newCareer({ first: 'Test', last: 'Runner', sex: seed % 2 ? 'M' : 'F', region: 'Northeast', school: HS_TEAMS.Northeast[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed }));
    /** @type {{ p: number | null, hurt: boolean }[]} */
    const weeks = [];
    while (c.wi < c.sched.length) {
      Object.assign(c.plan, { auto: false, focus: 'hills', miles: Math.round(MILES.hs.def * 1.3) });
      if (c.ath.body?.flare) K.setNiggleMode(c, 'train');
      if (c.ath.body?.inj && !c.ath.body.inj.chosen) K.setRehab(c, 'rest');
      const r = K.weekRisk(c), then = JSON.stringify(c);
      K.weekRisk(c); assert.ok(JSON.stringify(c) === then, 'asking changes nothing');
      weeks.push({ p: r ? r.ahead : null, hurt: !!K.advanceWeek(c).injury });
      const e = c.sched[c.wi];
      if (e.type === 'meet' && !c.weekOut && !K.meetSkipped(c, e)) c.history.push({ s: c.season, week: e.week, key: e.meet.key, place: 10, of: 80, dist: 5000, time: 1200, meet: e.meet.name });
      K.nextWeek(c);
    }
    weeks.slice(0, -3).forEach((x, i) => { if (x.p != null) { n++; said += x.p; was += weeks.slice(i, i + 4).some((y) => y.hurt) ? 1 : 0; } });
  }
  assert.ok(was / n > 0.1, `${was} of ${n}`);
  assert.ok(Math.abs(said - was) / n < 0.08, `said ${(said / n).toFixed(3)}, was ${(was / n).toFixed(3)}`);
});

test('career: the chance on the "Train through it" button is the one the risk line gives', async () => {
  globalThis.document ??= /** @type {any} */ ({ addEventListener() {}, querySelector: () => null });
  const { niggleCard } = await import('../js/ui/careerPanels.js');
  let asked = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const c = /** @type {any} */ (K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Northeast', school: HS_TEAMS.Northeast[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed }));
    while (c.wi < c.sched.length) {
      Object.assign(c.plan, { auto: false, focus: 'hills', miles: Math.round(MILES.hs.def * 1.3) });
      if (c.ath.body?.inj && !c.ath.body.inj.chosen) K.setRehab(c, 'rest');
      const card = c.ath.body ? niggleCard(c) : '';
      if (card) {
        asked++;
        const p = Math.round((K.weekRisk(c, c.plan, { mode: 'train' })?.p ?? 0) * 100);
        assert.ok(card.includes(p ? `>${p}% chance of an injury this week` : '>Little chance of an injury'), card);
        K.setNiggleMode(c, 'train');
      }
      K.advanceWeek(c); K.nextWeek(c);
    }
  }
  assert.ok(asked > 10, `${asked}`);
});
