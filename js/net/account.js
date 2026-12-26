// Accounts: the same calls whichever backend the game has.
//
//   'claude'  on claude.ai: you are already signed in (window.claude.use('user')), and data goes
//             in the page's database (window.claude.use('db')):
//               data/users/<id>/profile             your profile and stats (only you)
//               profiles/<id>                       a public summary: uniform and counts, no name
//               members/<id>                        your leagues: { codes: [code], leagues: { code: {..} } }
//             Shared docs hold ids, never names; names come from user.profiles() when shown.
//   'relay'   on a website with a relay that has accounts turned on (server/accounts.mjs):
//             username and password, then a token kept on this device.
//   null      neither: profiles stay on this device.
//
// Everything read back is checked by the caller (profiles.js cleanProfile, league.js
// cleanEntry); names are escaped wherever they are shown.

import { store } from '../util.js';
import { relayUrl, claudeUse, wait } from './config.js';

/** @typedef {Record<string, unknown>} Doc */
/** @typedef {{ id(): Promise<unknown>, profiles(ids: string[]): Promise<unknown> }} ClaudeUser */
/**
 * @typedef {object} Db
 * @property {(p: string) => Promise<Doc | null>} get
 * @property {(p: string, d: unknown) => Promise<void>} set
 * @property {(coll: string, field: string, v: string) => Promise<{ id: string, data: Doc }[]>} having
 *   documents in a collection whose array field holds a value
 */
/** @typedef {{ kind: 'claude', user: ClaudeUser, db: Db, uid: string } | { kind: 'relay', base: string, google?: string }
 *   | { kind: null }} Backend google: its client id there, if you can sign in with Google */
/** @typedef {{ kind: 'claude' | 'relay', uid: string, user: string, no?: number }} Me no: their number (server/numbers.mjs) */
/** @typedef {{ code: string, name: string, members: string[], entries: Doc, results: Doc }} League */

const KEY = 'harrier.account';

/** An error with the server's HTTP status (the screens say what a 404 or 429 means). */
export class HttpError extends Error {
  /** @param {string} msg @param {number} status */
  constructor(msg, status) { super(msg); this.status = status; }
}
export const noServer = () => new Error("You can't sign in from this copy of the game.");

// --- which backend --------------------------------------------------------------------------
// The account server is the relay's own address over http(s), unless localStorage
// 'harrier.accounts' names another (for testing).
export function accountBase() {
  const o = store.get('harrier.accounts');
  if (typeof o === 'string' && /^https?:\/\//.test(o)) return o.replace(/\/*$/, '/');
  const ws = relayUrl();
  try { return ws ? `${new URL(ws.replace(/^ws/, 'http')).origin}/` : ''; } catch { return ''; }
}

let pick = /** @type {Promise<Backend> | null} */ (null);
/** @returns {Promise<Backend>} */
export function backend() {
  pick ??= (async () => {
    const c = await claudeApis();
    if (c) return c;
    const base = accountBase();
    try {
      const r = base ? await Promise.race([fetch(base + 'api/hello'), wait(6000, null)]) : null;
      const j = r?.ok ? await r.json() : null;
      if (j?.accounts) return { kind: 'relay', base, ...(typeof j.google === 'string' ? { google: j.google } : {}) };
    } catch { /* no accounts there */ }
    return { kind: null };
  })();
  return pick;
}
export const resetBackend = () => { pick = null; };

// --- claude.ai ------------------------------------------------------------------------------------
/** @typedef {{ doc(p: string): { get(): Promise<{ exists: boolean, data(): Doc | undefined }>,
 *   set(d: unknown): Promise<void> }, collection(c: string): { where(f: string, op: string, v: string):
 *   { limit(n: number): { get(): Promise<{ docs: { id: string, data(): Doc }[] }> } } } }} RawDb */

/** @returns {Promise<Backend | null>} */
async function claudeApis() {
  try {
    const use = claudeUse();
    if (!use) return null;
    const [user, raw] = await Promise.race([Promise.all([use('user'), use('db')]), wait(11000, [null, null])]);
    const db = /** @type {RawDb | null} */ (raw), u = /** @type {ClaudeUser | null} */ (user);
    if (!u || typeof db?.doc !== 'function') return null;
    const uid = await u.id();
    if (typeof uid !== 'string' || !/^[A-Za-z0-9_:.~@+-]{2,120}$/.test(uid)) return null;
    return {
      kind: 'claude', user: u, uid,
      db: {
        get: async (p) => { const s = await db.doc(p).get(); return s.exists ? s.data() ?? null : null; },
        set: (p, d) => db.doc(p).set(JSON.parse(JSON.stringify(d))),
        having: async (coll, field, v) => (await db.collection(coll).where(field, 'array-contains', v).limit(200).get())
          .docs.map((d) => ({ id: d.id, data: d.data() })),
      },
    };
  } catch { return null; }
}

/** @returns {{ base: string, token: string, uid: string, user: string } | null} */
const saved = () => { const a = store.get(KEY); return a && typeof a === 'object' && typeof a.token === 'string' ? a : null; };

/** @type {Map<string, { etag: string, data: Doc }>} */
const GET_CACHE = new Map();
/** A call to the relay's account server, signed in as this device's account.
 * @param {{ base: string }} b @param {string} method @param {string} path @param {unknown} [body]
 * @returns {Promise<Doc>} */
export async function api(b, method, path, body) {
  const a = saved();
  const headers = /** @type {Record<string, string>} */ ({ 'content-type': 'application/json' });
  if (a?.base === b.base) headers.authorization = 'Bearer ' + a.token;
  const key = method === 'GET' ? `${b.base}${path}|${a?.uid ?? ''}` : '';
  const hit = key ? GET_CACHE.get(key) : null;
  if (hit) headers['if-none-match'] = hit.etag;
  const r = await fetch(b.base + 'api/' + path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (r.status === 304 && hit) return hit.data;
  /** @type {Doc | null} */
  let j = null; try { j = await r.json(); } catch { /* empty */ }
  if (!r.ok) throw new HttpError(typeof j?.error === 'string' ? j.error : `Error ${r.status}`, r.status);
  const out = j ?? {};
  if (key) {
    const etag = r.headers.get('etag');
    if (etag) {
      if (GET_CACHE.size > 64) GET_CACHE.delete(GET_CACHE.keys().next().value ?? '');
      GET_CACHE.set(key, { etag, data: out });
    }
  } else if (method !== 'GET') {
    GET_CACHE.clear();
  }
  return out;
}
/** @param {unknown} x @returns {x is Doc} */
export const isDoc = (x) => !!x && typeof x === 'object';

// --- the calls ---------------------------------------------------------------------------------
/** Who is signed in, or null. @returns {Promise<Me | null>} */
export async function whoAmI() {
  const b = await backend();
  switch (b.kind) {
    case 'claude': return { kind: 'claude', uid: b.uid, user: (await names([b.uid], b))[b.uid] ?? '' };
    case 'relay': { const a = saved(); return a?.base === b.base ? { kind: 'relay', uid: a.uid, user: a.user, no: await ownNumber(b, a.uid) } : null; }
    case null: return null;
  }
}
/** account numbers seen so far @type {Map<string, number>} */
const numbers = new Map();
/** An account's number, once its name has been asked for; 0: none known. @param {string} uid */
export const numberOf = (uid) => numbers.get(uid) ?? 0;
/** @param {{ kind: 'relay', base: string }} b @param {string} uid */
async function ownNumber(b, uid) { if (!numbers.has(uid)) await names([uid], b); return numberOf(uid); }
/** @param {string} user @param {string} pass @param {string} [key] the one your records are under: their number stays yours */
export const signUp = (user, pass, key) => auth('signup', user, pass, key);
/** @param {string} user @param {string} pass */
export const signIn = (user, pass) => auth('signin', user, pass);
/** @param {string} kind @param {string} user @param {string} pass @param {string} [key] @returns {Promise<Me>} */
async function auth(kind, user, pass, key) {
  const b = await backend();
  if (b.kind !== 'relay') throw noServer();
  return signedIn(b.base, await api(b, 'POST', kind, { user, pass, ...(key ? { key } : {}) }));
}
/** A new account for someone new here who came with Google (js/ui/googleBox.js). @param {string} ticket @param {string} user @param {string} [key] */
export async function googleSignUp(ticket, user, key) {
  const b = await backend();
  if (b.kind !== 'relay') throw noServer();
  return signedIn(b.base, await api(b, 'POST', 'google/signup', { ticket, user, ...(key ? { key } : {}) }));
}
/** @param {string} base @param {Doc} j */
function signedIn(base, j) {
  const me = keepSignIn(base, j);
  if (!me) throw new Error("Signing in didn't work. Try again in a minute.");
  return me;
}
/** This device signed in, by what the server answered; null if that wasn't a sign-in. @param {string} base @param {Doc} j @returns {Me | null} */
export function keepSignIn(base, j) {
  if (typeof j.token !== 'string' || typeof j.uid !== 'string') return null;
  const user = String(j.user ?? '').slice(0, 20);
  store.set(KEY, { base, token: j.token, uid: j.uid, user });
  return { kind: 'relay', uid: j.uid, user };
}
export async function signOut() {
  const b = await backend();
  if (b.kind === 'relay') { try { await api(b, 'POST', 'signout'); } catch { /* gone anyway */ } }
  store.del(KEY);
}

export async function pullProfile() {
  const b = await backend();
  if (b.kind === 'claude') return b.db.get(`data/users/${b.uid}/profile`);
  return b.kind === 'relay' ? (await api(b, 'GET', 'profile')).profile ?? null : null;
}
/** @param {unknown} p @param {unknown} [summary] a public summary, with no name in it */
export async function pushProfile(p, summary = null) {
  const b = await backend();
  if (b.kind === 'claude') {
    await b.db.set(`data/users/${b.uid}/profile`, p);
    if (summary) await b.db.set(`profiles/${b.uid}`, summary);
  } else if (b.kind === 'relay') await api(b, 'PUT', 'profile', { profile: p });
  return b.kind !== null;
}

/** Display names for account ids (may be '').
 * @param {string[]} ids @param {Backend | null} [b] @returns {Promise<Record<string, string>>} */
export async function names(ids, b = null) {
  b ??= await backend();
  const out = /** @type {Record<string, string>} */ ({});
  try {
    if (b.kind === 'claude') {
      const p = await b.user.profiles(ids);
      let list = /** @type {unknown[]} */ ([]);
      if (Array.isArray(p)) list = p;
      else if (isDoc(p)) list = Object.entries(p).map(([id, v]) => (isDoc(v) ? { id, ...v } : { id, name: v }));
      list.forEach((x, i) => {
        const id = (isDoc(x) ? x.id : null) ?? ids[i];
        let n = typeof x === 'string' ? x : '';
        if (isDoc(x)) n = String([x.name, x.displayName].find(Boolean) ?? '');
        if (typeof id === 'string' && id) out[id] = String(n).slice(0, 40);
      });
    } else if (b.kind === 'relay') {
      const r = await api(b, 'GET', 'names?ids=' + ids.map(encodeURIComponent).join(','));
      Object.assign(out, r.names ?? {});
      for (const [id, n] of Object.entries(r.nos ?? {})) if (Number(n) > 0) numbers.set(id, Number(n));
    }
  } catch { /* no names */ }
  return out;
}

// --- leagues ------------------------------------------------------------------------------------
// A league reads back as { code, name, members: [id], entries: { id: entry }, results: { id: [..] } }
// On claude.ai each person keeps one document, members/<id>, with every league they are in, so
// nobody can write anyone else's entry.
/** Edit the rows in this person's own document, `coll/<uid>`: { codes: [code], [field]: { code: row } }.
 * `fn` changes the rows; the `max` most recent are kept.
 * @param {{ db: Db, uid: string }} b @param {string} coll @param {string} field @param {number} max
 * @param {(rows: Record<string, Doc>) => void} fn */
export async function editRows(b, coll, field, max, fn) {
  const d = await b.db.get(`${coll}/${b.uid}`), had = d?.[field];
  const rows = /** @type {Record<string, Doc>} */ (isDoc(had) ? { .../** @type {Record<string, Doc>} */ (had) } : {});
  fn(rows);
  const at = (/** @type {string} */ c) => Number(rows[c].at) || 0;
  const codes = Object.keys(rows).sort((x, y) => at(y) - at(x)).slice(0, max);
  await b.db.set(`${coll}/${b.uid}`, { codes, [field]: Object.fromEntries(codes.map((c) => [c, rows[c]])) });
}
/** Merge `row` into this person's row for league `code` (they keep their 20 most recent).
 * @param {{ db: Db, uid: string }} b @param {string} code @param {Doc} row */
const saveMine = (b, code, row) => editRows(b, 'members', 'leagues', 20, (all) => { all[code] = { ...all[code], ...row, at: Date.now() }; });
/** @param {string} name @param {string} code */
export async function createLeague(name, code) {
  const b = await backend();
  if (b.kind === 'relay') {
    const { code: made } = await api(b, 'POST', 'leagues', { name });
    if (typeof made !== 'string') throw new Error('The server gave no league code. Try again.');
    return made;
  }
  if (b.kind !== 'claude') throw noServer();
  await saveMine(b, code, { name, entry: null, results: [] });
  return code;
}
/** @param {string} code */
export async function joinLeague(code) {
  const b = await backend();
  if (b.kind === 'relay') await api(b, 'POST', `leagues/${code}/join`);
  else if (b.kind === 'claude') {
    const L = await getLeague(code);
    if (!L.members.length) throw new HttpError('No league with that code.', 404);
    if (!L.members.includes(b.uid)) await saveMine(b, code, { name: L.name, entry: null, results: [] });
  } else throw noServer();
  return true;
}
/** @param {string} code @returns {Promise<League>} */
export async function getLeague(code) {
  const b = await backend();
  if (b.kind === 'relay') return /** @type {League} */ (await api(b, 'GET', `leagues/${code}`));
  if (b.kind !== 'claude') throw noServer();
  const L = /** @type {League} */ ({ code, name: '', members: [], entries: {}, results: {} });
  for (const d of await b.db.having('members', 'codes', code)) {
    const lg = d.data.leagues, x = isDoc(lg) ? lg[code] : null;
    if (!isDoc(x)) continue;
    L.members.push(d.id);
    if (!L.name && typeof x.name === 'string') L.name = x.name;
    if (x.entry) L.entries[d.id] = x.entry;
    if (Array.isArray(x.results)) L.results[d.id] = x.results;
  }
  return L;
}
/** @param {string} code @param {{ entry?: unknown, results?: unknown, name?: string }} what */
export async function putLeague(code, { entry, results, name }) {
  const b = await backend();
  if (b.kind === 'relay') {
    if (entry !== undefined) await api(b, 'PUT', `leagues/${code}/entry`, { entry });
    if (results !== undefined) await api(b, 'PUT', `leagues/${code}/results`, { results });
  } else if (b.kind === 'claude') {
    const row = Object.fromEntries(Object.entries({ name, entry, results }).filter(([, v]) => v !== undefined));
    await saveMine(b, code, row);
  }
  return b.kind !== null;
}
