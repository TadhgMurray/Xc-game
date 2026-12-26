// Signing in with Google (server/google.mjs), with a stand-in for Google on this machine: only a token that is right in
// every part is taken, once; nothing is joined by itself; and only Google's id for the account is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fakeGoogle } from './fakeGoogle.js';

const { startRelay } = await import('../server/relay.mjs');
async function setUp(on = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-google-')), F = await fakeGoogle();
  const start = () => startRelay({ port: 0, host: '127.0.0.1', data: dir, authPerMin: 500, ...(on ? { google: F.opts } : {}) });
  let R = await start();
  const call = async (M, p, body, token) => {
    const r = await fetch(`http://127.0.0.1:${R.port}/api/${p}`, { method: M, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: r.status, body: await r.json() };
  };
  const nonce = async () => (await call('POST', 'google/nonce', {})).body.nonce;
  return { F, dir, call, nonce,
    google: async (sub, token) => call('POST', 'google', { credential: F.token(sub, await nonce()) }, token),
    again: async () => { await R.close(); R = await start(); },
    end: async () => { await R.close(); await F.close(); fs.rmSync(dir, { recursive: true }); } };
}

test('not set: no Google anywhere', async () => {
  const S = await setUp(false);
  try {
    assert.deepEqual((await S.call('GET', 'hello')).body, { accounts: true });
    assert.equal((await S.call('POST', 'google', { credential: 'x' })).status, 401);
    const a = await S.call('POST', 'signup', { user: 'ana', pass: 'longenough' });
    assert.equal((await S.call('POST', 'password', { pass: 'another one' }, a.body.token)).status, 404);
  } finally { await S.end(); }
});

test('a token that is off in any part is refused, and a right one is good once', async () => {
  const S = await setUp(), { F } = S;
  try {
    assert.equal((await S.call('GET', 'hello')).body.google, F.clientId);
    const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey, t = Math.floor(Date.now() / 1000);
    const n = await S.nonce(), good = F.token('111', n), [h, , sig] = good.split('.');
    const swapped = `${h}.${Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: F.clientId, sub: '222', nonce: n, exp: t + 3600 })).toString('base64url')}.${sig}`;
    const hmac = (() => { const x = F.token('111', n, {}, { alg: 'HS256' }).split('.').slice(0, 2).join('.'); return `${x}.${crypto.createHmac('sha256', JSON.stringify(F.key.jwk)).update(x).digest('base64url')}`; })();
    const bad = { audience: F.token('111', n, { aud: 'someone-else.apps.googleusercontent.com' }), audiences: F.token('111', n, { aud: [F.clientId] }), issuer: F.token('111', n, { iss: 'https://accounts.example.com' }),
      old: F.token('111', n, { exp: t - 1 }), 'no end': F.token('111', n, { exp: undefined }), nonce: F.token('111', 'made-up'), 'no nonce': F.token('111', n, { nonce: undefined }), key: F.token('111', n, {}, {}, other), 'unknown key': F.token('111', n, {}, { kid: 'k9' }),
      unsigned: `${F.token('111', n, {}, { alg: 'none' }).split('.').slice(0, 2).join('.')}.`, hmac, swapped, 'no id': F.token('', n), rubbish: 'a.b.c', none: undefined };
    for (const [what, credential] of Object.entries(bad)) assert.equal((await S.call('POST', 'google', { credential })).status, 401, what);
    assert.equal((await S.call('POST', 'google', { credential: good })).status, 200);
    assert.equal((await S.call('POST', 'google', { credential: good })).status, 401, 'a second time');
    assert.ok(F.asked <= 2, `the keys are kept: asked for ${F.asked} times`);
  } finally { await S.end(); }
});

test('a new player with Google picks a username, comes back by Google, and can then have a password', async () => {
  const S = await setUp();
  try {
    const { ticket } = (await S.google('111')).body;
    assert.equal((await S.call('POST', 'signup', { user: 'ana', pass: 'longenough' })).status, 201);
    assert.equal((await S.call('POST', 'google/signup', { ticket, user: 'ana' })).status, 409, 'a name taken: not joined to it');
    assert.equal((await S.call('POST', 'google/signup', { ticket: 'made-up', user: 'ben' })).status, 401);
    const up = await S.call('POST', 'google/signup', { ticket, user: 'Ben' });
    assert.equal(up.status, 201); assert.equal(up.body.user, 'ben'); assert.ok(up.body.no >= 1000);
    assert.equal((await S.call('POST', 'google/signup', { ticket, user: 'ben2' })).status, 401, 'one account a ticket');
    assert.equal((await S.call('POST', 'signin', { user: 'ben', pass: '' })).status, 401, 'no password isn\'t any password');
    await S.again();
    const back = await S.google('111');
    assert.equal(back.body.uid, up.body.uid); assert.equal(back.body.no, up.body.no);
    assert.equal((await S.call('POST', 'password', { pass: 'short' }, back.body.token)).status, 400);
    assert.equal((await S.call('POST', 'password', { pass: 'a new password' }, back.body.token)).status, 200);
    assert.equal((await S.call('GET', 'me', null, up.body.token)).status, 401, 'other devices are out');
    assert.equal((await S.call('GET', 'me', null, back.body.token)).status, 200);
    assert.equal((await S.call('POST', 'signin', { user: 'ben', pass: 'a new password' })).body.uid, up.body.uid);
    assert.equal((await S.call('POST', 'password', { pass: 'and another one' }, back.body.token)).status, 403, 'once for each time with Google');
    // what is kept: Google's id, and nothing else of theirs
    const kept = fs.readdirSync(S.dir, { recursive: true }).map((f) => path.join(S.dir, String(f))).filter((f) => fs.statSync(f).isFile()).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    assert.ok(kept.includes('"google":"111"'));
    for (const x of ['someone@example.com', 'Some One', 'example.com/p.png', 'a new password', 'eyJ']) assert.ok(!kept.includes(x), x);
  } finally { await S.end(); }
});

test('linking: by the signed-in player only, one Google account to one player', async () => {
  const S = await setUp();
  try {
    const [a, b] = await Promise.all(['ana', 'ben'].map((user) => S.call('POST', 'signup', { user, pass: 'longenough' }))), A = a.body.token;
    const linked = async (t) => (await S.call('GET', 'google', null, t)).body.linked;
    assert.equal(await linked(A), false);
    assert.equal((await S.call('POST', 'password', { pass: 'a new password' }, A)).status, 403, 'not without Google');
    assert.deepEqual((await S.google('111', A)).body, { linked: true });
    assert.equal(await linked(A), true); assert.equal(await linked(b.body.token), false);
    assert.equal((await S.google('111', b.body.token)).status, 409, 'to a second player');
    assert.equal((await S.google('222', A)).status, 409, 'a second one to her');
    assert.equal((await S.google('111')).body.uid, a.body.uid);
    assert.ok((await S.google('222')).body.ticket, 'the refused one is still nobody\'s');
    // unlinked by the password only; then another can be linked, and the first is nobody's
    const off = async (pass, t = A) => (await S.call('POST', 'google/unlink', { pass }, t)).status;
    assert.equal(await off('wrong one'), 403); assert.equal(await off(undefined), 403); assert.equal(await linked(A), true);
    assert.equal(await off('longenough'), 200); assert.equal(await linked(A), false);
    assert.equal((await S.call('POST', 'password', { pass: 'a new password' }, A)).status, 403);
    assert.equal((await S.google('222', A)).status, 200); await S.again();
    const { ticket } = (await S.google('111')).body; assert.ok(ticket);
    // made with Google, no password: nothing to unlink with
    const c = (await S.call('POST', 'google/signup', { ticket, user: 'cleo' })).body.token;
    assert.deepEqual((await S.call('GET', 'google', null, c)).body, { linked: true, pass: false });
    assert.equal(await off('', c), 403); assert.equal(await off('undefined', c), 403);
  } finally { await S.end(); }
});

test('Google changes its keys, or can\'t be reached', async () => {
  const S = await setUp();
  try {
    S.F.down = true;
    assert.equal((await S.google('111')).status, 503);
  } finally { await S.end(); }
  const { googleSign } = await import('../server/google.mjs'), F = await fakeGoogle();
  try {
    let at = Date.now();
    const G = googleSign({ ...F.opts, now: () => at });
    assert.equal(await G.check(F.token('1', G.nonce())), '1');
    F.turn();
    assert.equal(await G.check(F.token('1', G.nonce())), null, 'not asked again at once');
    at += 11e3;
    assert.equal(await G.check(F.token('1', G.nonce())), '1');
    const n = G.nonce(); at += 37e5;
    assert.equal(await G.check(F.token('1', n, { exp: at / 1000 + 60 })), null, 'a nonce runs out');
  } finally { await F.close(); }
});
