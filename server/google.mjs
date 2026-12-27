// "Sign in with Google": checking what Google's button hands the page (an ID token), as Google asks a server to:
// https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
// On only when the owner has set a client id. The token is checked and dropped: all that is kept is Google's id for the
// account ("sub", on the user in users.json). No email, name or picture, and no token.

import crypto from 'node:crypto';

const KEYS = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const NONCE_MS = 36e5, TICKET_MS = 9e5;
const json = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

/** @param {{ clientId: string, keysUrl?: string, now: () => number }} o (keysUrl: another in the tests) */
export function googleSign({ clientId, keysUrl = KEYS, now }) {
  let keys = new Map(), keysTill = 0, askedAt = -Infinity;
  /** Google's public key of this name: asked for when the ones here have run out (their Cache-Control), or when it is new,
   * at most every ten seconds */
  async function keyOf(kid) {
    if ((now() > keysTill || !keys.has(kid)) && now() - askedAt > 1e4) {
      askedAt = now();
      const r = await fetch(keysUrl, { redirect: 'error', signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw new Error(`Google's keys: ${r.status}`);
      const age = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
      keys = new Map((await r.json()).keys.filter((k) => k.kty === 'RSA').map((k) => [k.kid, crypto.createPublicKey({ key: k, format: 'jwk' })]));
      keysTill = now() + Math.min(age ? +age[1] : 3600, 86400) * 1000;
    }
    return now() > keysTill ? null : keys.get(kid) ?? null;
  }
  // things handed out for a short while, in memory: each good once
  const passes = () => {
    /** @type {Map<string, { v: string, till: number }>} */ const all = new Map();
    const get = (k) => { const x = all.get(String(k)); return x && x.till > now() ? x.v : null; };
    return {
      give(v, ms) {
        if (all.size > 5000) for (const [k, x] of all) { if (all.size <= 4000 && x.till > now()) break; all.delete(k); }
        const k = crypto.randomBytes(24).toString('base64url'); all.set(k, { v, till: now() + ms }); return k;
      },
      get, drop: (k) => all.delete(String(k)),
    };
  };
  const nonces = passes(), tickets = passes();
  return {
    clientId,
    nonce: () => nonces.give('n', NONCE_MS),
    /** Google's id for whoever signed in, or null if anything about the token is off. @param {unknown} token @returns {Promise<string | null>} */
    async check(token) {
      const m = /^([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(typeof token === 'string' && token.length < 8192 ? token : '');
      if (!m) return null;
      let head, c;
      try { head = json(m[1]); c = json(m[2]); } catch { return null; }
      if (head?.alg !== 'RS256' || typeof head.kid !== 'string' || !c || typeof c !== 'object') return null;
      const key = await keyOf(head.kid);
      if (!key || !crypto.verify('RSA-SHA256', Buffer.from(`${m[1]}.${m[2]}`), key, Buffer.from(m[3], 'base64url'))) return null;
      if (c.aud !== clientId || !ISSUERS.includes(c.iss) || !(c.exp * 1000 > now())) return null;
      if (typeof c.sub !== 'string' || !/^[\x21-\x7e]{1,255}$/.test(c.sub)) return null;
      if (!nonces.get(c.nonce)) return null;
      nonces.drop(c.nonce);
      return c.sub;
    },
    /** a Google account new here, while its owner picks a username */
    ticket: (sub) => tickets.give(sub, TICKET_MS), ticketFor: tickets.get, dropTicket: tickets.drop,
  };
}
