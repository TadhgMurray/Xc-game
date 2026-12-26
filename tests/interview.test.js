// An interview after a big result (js/game/interview.js): for a title, a real record and a first contract, a few a year, and only words.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../js/game/career.js';
import { interviewOf, reply, ASKED } from '../js/game/interview.js';
import { REAL_RECORDS } from '../js/game/records.js';

const start = () => K.newCareer({ sex: 'M', talent: 'phenom', archetype: 'balanced', region: 'Midwest', school: ['Maple', 'MPL', '#111111', '#eeeeee'], seed: 5 });
/** a result in the week just gone @param {any} c @param {string} key @param {any} [o] */
function ran(c, key, o = {}) {
  c.wi++;
  c.history.push({ s: c.season, tier: c.tier, year: c.year, week: c.sched[c.wi - 1].week, meet: key, key, course: 'nope', dist: 5000, of: 100, place: 1, time: 930, ...o });
}

test('interviews: a State win is asked about once, the answer goes in the diary, and nothing else changes', () => {
  const c = start();
  assert.equal(interviewOf(c), null);
  ran(c, 'invite'); assert.equal(interviewOf(c), null, 'an invitational is not news');
  ran(c, 'state', { place: 2 }); assert.equal(interviewOf(c), null, 'nor is second');
  ran(c, 'state');
  const x = interviewOf(c), again = interviewOf(c);
  assert.ok(x); assert.deepEqual(again, x, 'the same question when the page opens again');
  assert.equal(x.say.length, 3);
  const { press: _p, log: _l, ...before } = JSON.parse(JSON.stringify(c));
  assert.ok(reply(c, x, 'team').length > 5);
  const { press: _q, log, ...after } = JSON.parse(JSON.stringify(c));
  assert.deepEqual(after, before);
  assert.ok(log[0].text.includes(x.say[0].t));
  assert.equal(interviewOf(c), null, 'asked and answered');
  const back = K.migrateCareer(JSON.parse(JSON.stringify(K.packCareer(c))));
  assert.ok(back); assert.equal(interviewOf(back), null, 'after a reload too');
});

test('interviews: gone with the week, a few a year at most, and room kept for the biggest', () => {
  const c = start();
  let n = 0;
  for (const key of ['istate', 'state', 'tstate', 'inbni', 'nationals', 'tnats']) { ran(c, key); if (interviewOf(c)) n++; }
  assert.equal(n, 4, 'two State titles and two national ones');
  c.wi++;
  assert.equal(interviewOf(c), null, 'last week\'s news');
  c.season++; c.wi = 0; ran(c, 'state');
  assert.ok(interviewOf(c), 'a new year');
});

test('interviews: a real record is one, a second time there only when it is faster', () => {
  const r = REAL_RECORDS.find((x) => x.div === 'hsB');
  assert.ok(r);
  const c = start(), at = { course: r.venue, dist: r.D };
  ran(c, 'invite', { ...at, time: r.t + 1 }); assert.equal(interviewOf(c), null);
  ran(c, 'invite', { ...at, time: r.t - 1 }); assert.equal(interviewOf(c)?.kind, 'record');
  c.press = undefined;
  ran(c, 'invite', { ...at, time: r.t - 0.5 }); assert.equal(interviewOf(c), null, 'your own mark still stands');
});

test('interviews: a first pro contract, and not a club without one', () => {
  for (const good of [true, false]) {
    const c = start();
    for (const k of /** @type {const} */ (['end', 'spd', 'hil', 'mud', 'kck', 'iq', 'con'])) c.ath.a[k] = good ? 90 : 40;
    c.tier = 'college'; K.turnPro(c);
    assert.equal(interviewOf(c)?.kind, good ? 'pro' : undefined);
    if (!good) { K.note(c, 'You turned pro straight from high school, with Harrier Racing.', 'good'); assert.equal(interviewOf(c)?.kind, 'pro'); }
    c.wi = 1; assert.equal(interviewOf(c), null);
  }
});

test('interviews: short, and none said twice', () => {
  const all = Object.values(ASKED).flat(2);
  assert.equal(new Set(all).size, all.length);
  for (const t of all) assert.ok(t.length <= 70 && !/[—;]/.test(t) && /[.?!]$/.test(t), t);
});
