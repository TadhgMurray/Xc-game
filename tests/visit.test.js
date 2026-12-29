// Who the stats page counts as a visitor (js/net/visit.js): a player's device, not the owner's own and not a browser run by a program.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { statsApi } from '../server/stats.mjs';

/** @type {Map<string, string>} */ const kept = new Map();
const put = (/** @type {string} */ k, /** @type {unknown} */ value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
put('localStorage', { getItem: (/** @type {string} */ k) => kept.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { kept.set(k, v); }, removeItem: (/** @type {string} */ k) => { kept.delete(k); } });
const { startVisits, noted, kindOf, siteOf } = await import('../js/net/visit.js');

test('a player is counted; the owner and a browser run by a program are not', () => {
  put('location', { protocol: 'https:', host: 'harrierxc.com', hostname: 'harrierxc.com', origin: 'https://harrierxc.com', search: '', href: 'https://harrierxc.com/' });
  kept.set('harrier.relay', '"wss://harrierxc.com/"');
  put('document', { visibilityState: 'visible', addEventListener() {} });
  put('setInterval', () => 0);
  let sent = 0;
  put('fetch', () => { sent++; return Promise.resolve(); });
  const visit = (/** @type {boolean} */ webdriver) => { sent = 0; put('navigator', { webdriver }); startVisits(); return sent; };
  assert.equal(visit(false), 1, 'a player');
  assert.equal(visit(true), 0, 'run by a program');
  kept.set('harrier.nocount', 'true');
  assert.equal(visit(false), 0, "the owner's own device");
});

test('a device by what it says of itself, and the site a link was on', () => {
  const k = (/** @type {string} */ ua, n = 0) => { const v = kindOf(ua, n); return `${v.kind} ${v.os} ${v.web}`; };
  assert.equal(k('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', 5), 'Phone iOS Safari');
  assert.equal(k('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 5), 'Tablet iOS Safari');
  assert.equal(k('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140.0 Safari/537.36'), 'Computer Mac Chrome');
  assert.equal(k('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 Edg/140.0'), 'Computer Windows Edge');
  assert.equal(k('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36', 5), 'Phone Android Chrome');
  assert.equal(siteOf('https://www.google.com/search?q=secret', 'harrierxc.com'), 'google.com');
  assert.equal(siteOf('https://harrierxc.com/page', 'harrierxc.com'), '');
  assert.equal(siteOf('', 'harrierxc.com'), '');
});

/** One request, answered. @param {any} api @param {string} method @param {string} url @param {unknown} [body] @param {Record<string, string>} [headers] @returns {Promise<{ code: number, body: string }>} */
const ask = (api, method, url, body, headers = {}) => new Promise((done) => {
  const req = Object.assign(new EventEmitter(), { method, url, headers, socket: { remoteAddress: '203.0.113.9' }, destroy() {} });
  let code = 0;
  api(req, { writeHead(/** @type {number} */ c) { code = c; }, end(/** @type {string} */ b = '') { done({ code, body: b }); } });
  if (body !== undefined) { req.emit('data', JSON.stringify(body)); req.emit('end'); }
});

test('the server adds up who comes and what they run, and keeps no address', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'visits-')), f = path.join(dir, 'visits.json'), t = Math.round(Date.now() / 1000);
  // (a file from before these were counted, with a device last here yesterday)
  fs.writeFileSync(f, JSON.stringify({ ids: [['old0000000000000', t - 5 * 86400, t - 86400]], gone: 3 }));
  const make = () => statsApi({ core: { stats: () => ({}) }, dir, password: '' });
  let api = make();
  const about = { kind: 'Phone', os: 'iOS', web: 'Safari', zone: 'America/New_York', from: 'reddit.com', app: 'Browser' };
  await ask(api, 'POST', '/api/visit', { id: 'new0000000000000', about, did: { race: 2, 'how-quick': 2, 'on-vancortlandt': 2, done: 1 } });
  await ask(api, 'POST', '/api/visit', { id: 'old0000000000000', about: { ...about, kind: '<b>', zone: 'nope; drop', from: 'https://a.b/c?q=1' }, did: { race: 1e9, evil: 5, constructor: 3 } });
  const look = async () => JSON.parse((await ask(api, 'GET', '/api/stats')).body);
  const s = await look();
  assert.deepEqual([s.visits.day, s.visits.ever, s.visits.back, s.visits.newDay], [2, 5, 1, 1]);
  assert.deepEqual(s.who.by.kind, { Phone: 1 }, 'what is not one of the kinds is not kept');
  assert.deepEqual(s.who.by.zone, { 'America/New_York': 1 });
  assert.equal(s.who.by.from['reddit.com'], 1);
  assert.deepEqual(s.who.did, { race: 22, 'how-quick': 2, 'on-vancortlandt': 2, done: 1 });
  assert.deepEqual(s.who.days.map((/** @type {number[]} */ d) => d.slice(1)), [[2, 1, 0, 22]]);
  api.stop();
  assert.ok(!fs.readFileSync(f, 'utf8').includes('203.0.113'), 'no address in the file');
  api = make(); // (started again: the same)
  assert.deepEqual((await look()).who, s.who);
  api.stop(); fs.rmSync(dir, { recursive: true });
});

test('races go with the next visit sent, and are kept when it does not go through', async () => {
  kept.delete('harrier.nocount');
  put('document', { visibilityState: 'visible', addEventListener() {}, referrer: 'https://news.ycombinator.com/item?id=1' });
  put('navigator', { webdriver: false, userAgent: 'x' });
  /** @type {any[]} */ const sent = []; let up = false, tick = () => {};
  put('setInterval', (/** @type {() => void} */ f) => { tick = f; return 0; });
  put('fetch', (/** @type {string} */ _u, /** @type {any} */ o) => { sent.push(JSON.parse(o.body)); return up ? Promise.resolve() : Promise.reject(new Error('down')); });
  startVisits();
  assert.equal(sent[0].about.from, 'news.ycombinator.com');
  noted('race', 'day', 'griak'); tick(); await new Promise((r) => { setTimeout(r, 5); });
  up = true; noted('done'); tick(); tick();
  assert.deepEqual(sent.map((x) => x.did), [{}, { race: 1, 'how-day': 1, 'on-griak': 1 }, { race: 1, 'how-day': 1, 'on-griak': 1, done: 1 }, {}]);
});
