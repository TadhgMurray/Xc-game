// A stand-in for Google on this machine: a key pair, the address its public key is read from, and tokens signed with it.
import crypto from 'node:crypto';
import http from 'node:http';

export async function fakeGoogle(clientId = '1234-test.apps.googleusercontent.com') {
  const make = (kid) => { const k = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }); return { kid, priv: k.privateKey, jwk: { ...k.publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' } }; };
  const S = { clientId, key: make('k1'), asked: 0, down: false, turn: () => { S.key = make('k2'); } };
  const srv = http.createServer((_q, r) => {
    S.asked++; r.writeHead(S.down ? 500 : 200, { 'content-type': 'application/json', 'cache-control': 'public, max-age=600' }); r.end(JSON.stringify({ keys: [S.key.jwk] }));
  });
  await new Promise((r) => { srv.listen(0, '127.0.0.1', () => r(undefined)); });
  const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
  return Object.assign(S, {
    opts: { clientId, keysUrl: `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (srv.address()).port}/certs` },
    /** @param {string} sub @param {string} nonce @param {object} [c] claims to change @param {object} [h] the header's */
    token(sub, nonce, c = {}, h = {}, priv = S.key.priv) {
      const t = Math.floor(Date.now() / 1000);
      const x = `${b64({ alg: 'RS256', kid: S.key.kid, typ: 'JWT', ...h })}.${b64({ iss: 'https://accounts.google.com', aud: clientId, sub, nonce, iat: t, exp: t + 3600, email: 'someone@example.com', name: 'Some One', picture: 'https://example.com/p.png', ...c })}`;
      return `${x}.${crypto.sign('RSA-SHA256', Buffer.from(x), priv).toString('base64url')}`;
    },
    close: () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }),
  });
}
