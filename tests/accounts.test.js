// The relay's account store: sign up, sign in, tokens, rate limits, profiles and leagues, and
// that it all survives a restart.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { startRelay } = await import('../server/relay.mjs');

async function call(base, method, p, body, token) {
  const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json', origin: 'http://game.test', ...(token ? { authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, body: await r.json().catch(() => null), cors: r.headers.get('access-control-allow-origin') };
}

test('accounts: sign up, sign in, wrong password, tokens, rate limit, profiles and leagues persist', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-acct-'));
  let R = await startRelay({ port: 0, host: '127.0.0.1', data: dir, authPerMin: 4, origins: ['http://game.test'] });
  let base = `http://127.0.0.1:${R.port}/api/`;
  try {
    assert.deepEqual((await call(base, 'GET', 'hello')).body, { accounts: true });
    // CORS: our origin is let in, others are not
    assert.equal((await call(base, 'GET', 'hello')).cors, 'http://game.test');
    const bad = await fetch(base + 'hello', { headers: { origin: 'http://evil.test' } });
    assert.equal(bad.status, 403);
    // sign up
    assert.equal((await call(base, 'POST', 'signup', { user: 'x', pass: 'longenough' })).status, 400, 'short username');
    assert.equal((await call(base, 'POST', 'signup', { user: 'ana', pass: 'short' })).status, 400, 'short password');
    const up = await call(base, 'POST', 'signup', { user: 'Ana', pass: 'correct horse' });
    assert.equal(up.status, 201);
    assert.equal(up.body.user, 'ana');
    assert.match(up.body.uid, /^u[0-9a-f]+$/);
    const tokenA = up.body.token;
    assert.equal((await call(base, 'POST', 'signup', { user: 'ana', pass: 'another one' })).status, 409, 'taken');
    // the password is not stored as typed
    const raw = fs.readFileSync(path.join(dir, 'users.json'), 'utf8');
    assert.ok(!raw.includes('correct horse'));
    // sign in
    assert.equal((await call(base, 'POST', 'signin', { user: 'ana', pass: 'wrong pass' })).status, 401);
    assert.equal((await call(base, 'POST', 'signin', { user: 'nobody', pass: 'wrong pass' })).status, 401);
    const inA = await call(base, 'POST', 'signin', { user: 'ANA', pass: 'correct horse' });
    assert.equal(inA.status, 200);
    assert.equal(inA.body.uid, up.body.uid);
    // the token is who you are
    assert.equal((await call(base, 'GET', 'me', null, tokenA)).body.user, 'ana');
    assert.equal((await call(base, 'GET', 'me', null, 'x'.repeat(43))).status, 401);
    assert.equal((await call(base, 'GET', 'me')).status, 401);
    // too many tries in a minute
    let last = 0;
    for (let i = 0; i < 4; i++) last = (await call(base, 'POST', 'signin', { user: 'ana', pass: 'nope nope' })).status;
    assert.equal(last, 429, 'rate limited');
    // profile
    assert.equal((await call(base, 'GET', 'profile', null, tokenA)).body.profile, null);
    assert.equal((await call(base, 'PUT', 'profile', { profile: { id: 'pa', name: 'Ana', stats: { c: { d1: { races: 3 } } } } }, tokenA)).status, 200);
    // a league
    const upB = await call(base, 'POST', 'signup', { user: 'ben', pass: 'ben password' });
    const tokenB = upB.body.token;
    const L = await call(base, 'POST', 'leagues', { name: 'Tuesday <club>' }, tokenA);
    assert.equal(L.status, 201);
    const code = L.body.code;
    assert.match(code, /^[A-Z0-9]{6}$/);
    assert.equal((await call(base, 'GET', 'leagues/' + code, null, tokenB)).status, 403, 'members only');
    assert.equal((await call(base, 'POST', 'leagues/ZZZZZZ/join', null, tokenB)).status, 404);
    assert.equal((await call(base, 'POST', `leagues/${code}/join`, null, tokenB)).status, 200);
    assert.equal((await call(base, 'PUT', `leagues/${code}/entry`, { entry: { v: 1, first: 'Ben' } }, tokenB)).status, 200);
    assert.equal((await call(base, 'PUT', `leagues/${code}/results`, { results: [{ vs: up.body.uid, k: 'm', me: 1, th: 2 }] }, tokenB)).status, 200);
    const got = await call(base, 'GET', 'leagues/' + code, null, tokenA);
    assert.deepEqual(got.body.members, [up.body.uid, upB.body.uid]);
    assert.equal(got.body.name, 'Tuesday club', 'no markup in names');
    assert.equal(got.body.entries[upB.body.uid].first, 'Ben');
    assert.ok(!JSON.stringify(got.body).includes('"ben"'), 'shared data holds ids, not names');
    const names = await call(base, 'GET', `names?ids=${up.body.uid},${upB.body.uid},bogus`);
    assert.deepEqual(names.body.names, { [up.body.uid]: 'ana', [upB.body.uid]: 'ben' });
    // signing out ends the token
    assert.equal((await call(base, 'POST', 'signout', null, tokenB)).status, 200);
    assert.equal((await call(base, 'GET', 'me', null, tokenB)).status, 401);
    // a restart keeps everything
    await R.close();
    R = await startRelay({ port: 0, host: '127.0.0.1', data: dir, authPerMin: 4, origins: ['http://game.test'] });
    base = `http://127.0.0.1:${R.port}/api/`;
    assert.equal((await call(base, 'GET', 'me', null, tokenA)).body.user, 'ana', 'the token still works');
    assert.equal((await call(base, 'GET', 'profile', null, tokenA)).body.profile.stats.c.d1.races, 3);
    assert.equal((await call(base, 'POST', 'signin', { user: 'ben', pass: 'ben password' })).status, 200);
    assert.equal((await call(base, 'GET', 'leagues/' + code, null, tokenA)).body.entries[upB.body.uid].first, 'Ben');
    assert.ok(!fs.readdirSync(dir).some((f) => f.endsWith('.tmp')), 'no half-written files left');
  } finally {
    await R.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('accounts: a device signed in just before the server stops is still signed in after; one signed out is not', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-acc-')), on = () => startRelay({ port: 0, host: '127.0.0.1', data: dir });
  const call = async (R, method, p, body, token) => { const r = await fetch(`http://127.0.0.1:${R.port}/api/${p}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json() }; };
  let R = await on();
  const a = (await call(R, 'POST', 'signup', { user: 'ana', pass: 'longenough' })).body.token, b = (await call(R, 'POST', 'signin', { user: 'ana', pass: 'longenough' })).body.token;
  assert.equal((await call(R, 'POST', 'signout', {}, a)).status, 200);
  const c = (await call(R, 'POST', 'signin', { user: 'ana', pass: 'longenough' })).body.token;
  await R.close(); R = await on();
  assert.deepEqual(await Promise.all([a, b, c].map(async (t) => (await call(R, 'GET', 'me', null, t)).status)), [401, 200, 200]);
  await R.close(); fs.rmSync(dir, { recursive: true, force: true });
});
