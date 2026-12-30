// "Report a problem", kept by the server and read by its owner (server/reports.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { okReport, reportsApi } from '../server/reports.mjs';

const T = Date.parse('2026-12-30T12:00:00Z'), SHOT = 'data:image/jpeg;base64,/9j/4AAQ';
const make = (/** @type {Partial<Parameters<typeof reportsApi>[0]>} */ o = {}) => {
  const dir = o.dir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'reports-'));
  return { dir, api: reportsApi({ dir, allowed: (q) => q.headers['x-stats-key'] === 'right', ipOf: (q) => String(q.headers.ip ?? '203.0.113.9'), now: () => T, ...o }) };
};
/** One request, answered. @param {any} api @param {string} method @param {string} url @param {unknown} [body] @param {Record<string, string>} [headers] @returns {Promise<{ code: number, b: any }>} */
const ask = (api, method, url, body, headers = {}) => new Promise((done) => {
  const req = Object.assign(new EventEmitter(), { method, url, headers }); let code = 0;
  const ours = api(req, { writeHead(/** @type {number} */ c) { code = c; }, end(/** @type {string} */ s) { done({ code, b: JSON.parse(s) }); } });
  if (!ours) done({ code: 0, b: null });
  if (body !== undefined) { req.emit('data', Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))); req.emit('end'); }
});
const OWNER = { 'x-stats-key': 'right' };
const one = (/** @type {number} */ n, more = {}) => ({ key: `abcdefgh${String(n).padStart(4, '0')}`, text: `Fault ${n}`, ...more });

test('a report is kept, and only the owner reads it, marks it done and deletes it', async () => {
  const { dir, api } = make();
  assert.equal((await ask(api, 'POST', '/api/report', one(1, { shot: SHOT, ctx: { screen: 'race', course: 'mtsac', t: 312 }, errors: ['x is not a function'], trail: ['title', 'race'] }))).code, 200);
  for (const [m, u, b] of [['GET', '/api/reports'], ['GET', '/api/reports?shot=a'], ['POST', '/api/reports/done', { id: 'x' }]]) assert.equal((await ask(api, /** @type {string} */ (m), /** @type {string} */ (u), b)).code, 401);
  const [r] = (await ask(api, 'GET', '/api/reports', undefined, OWNER)).b.reports;
  assert.deepEqual([r.text, r.ctx.course, r.ctx.t, r.errors, r.trail, r.shot, r.done], ['Fault 1', 'mtsac', '312', ['x is not a function'], ['title', 'race'], 'yes', false]);
  assert.equal((await ask(api, 'GET', `/api/reports?shot=${r.id}`, undefined, OWNER)).b.shot, SHOT);
  await ask(api, 'POST', '/api/reports/done', { id: r.id, done: true }, OWNER);
  assert.equal(api.open(), 0);
  // (the server started again: as it was, the picture too)
  const again = make({ dir }).api;
  assert.equal((await ask(again, 'GET', '/api/reports', undefined, OWNER)).b.reports[0].done, true);
  assert.equal((await ask(again, 'GET', `/api/reports?shot=${r.id}`, undefined, OWNER)).b.shot, SHOT);
  await ask(again, 'POST', '/api/reports/done', { id: r.id, gone: true }, OWNER);
  assert.deepEqual([(await ask(again, 'GET', '/api/reports', undefined, OWNER)).b.reports, fs.readdirSync(path.join(dir, 'reports'))], [[], []]);
  assert.equal((await ask(again, 'POST', '/api/reports/done', { id: '../../etc/passwd', gone: true }, OWNER)).code, 404);
});

test('what is sent is checked: nothing that is not text or a small picture is kept', () => {
  assert.equal(okReport({ key: 'abcdefgh0001', text: '  ' }, T), null);
  assert.equal(okReport({ key: '../../x', text: 'a' }, T), null);
  assert.equal(okReport(null, T), null);
  const r = /** @type {import('../server/reports.mjs').Report} */ (okReport({ ...one(1), text: 'a\u0000b\nc', ctx: { screen: { x: 1 }, '<b>': 'y', t: 5 }, errors: 'no', trail: [1, 'race'], shot: 'data:image/svg+xml,<svg onload=x>', at: '2099-01-01' }, T));
  assert.deepEqual([r.text, r.ctx, r.errors, r.trail, r.shot, r.at], ['a b\nc', { t: '5' }, [], ['race'], '', T]);
  assert.equal(okReport({ ...one(1), at: '2026-12-29T12:00:00Z' }, T)?.at, T - 864e5, 'one that waited says when it was written');
});

test('sent twice is kept once; too many from one address are turned away; full, the ones done go first', async () => {
  const { api } = make({ keep: 3 }), send = (/** @type {number} */ n, ip = 'a') => ask(api, 'POST', '/api/report', one(n), { ip });
  const texts = async () => (await ask(api, 'GET', '/api/reports', undefined, OWNER)).b.reports.map((/** @type {{ text: string }} */ r) => r.text);
  await send(1); await send(1); await send(2); await send(3);
  assert.deepEqual(await texts(), ['Fault 3', 'Fault 2', 'Fault 1']);
  const two = (await ask(api, 'GET', '/api/reports', undefined, OWNER)).b.reports[1].id;
  await ask(api, 'POST', '/api/reports/done', { id: two, done: true }, OWNER);
  await send(4);
  assert.deepEqual(await texts(), ['Fault 4', 'Fault 3', 'Fault 1']);
  for (let n = 5; n < 13; n++) assert.equal((await send(n)).code, 200);
  assert.equal((await send(13)).code, 429); assert.equal((await send(13, 'b')).code, 200);
  assert.equal((await ask(api, 'POST', '/api/report', 'x'.repeat(200001), { ip: 'c' })).code, 413);
  assert.equal((await ask(api, 'POST', '/api/report', 'not json', { ip: 'c' })).code, 400);
});

test('only from the game’s own pages', async () => {
  const { api } = make({ origins: ['https://harrierxc.com'] });
  assert.equal((await ask(api, 'POST', '/api/report', one(1), { origin: 'https://elsewhere.example' })).code, 403);
  assert.equal((await ask(api, 'POST', '/api/report', one(1), { origin: 'https://harrierxc.com' })).code, 200);
  assert.equal((await ask(api, 'GET', '/api/hello')).code, 0, "another's address is left to it");
});
