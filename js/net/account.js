// Accounts: the same calls whichever backend the game has.
//
//   'claude'  on claude.ai: you are already signed in (window.claude.use('user')), and data goes
//             in the page's database (window.claude.use('db')):
//               data/users/<id>/profile             your profile and stats (only you)
//               profiles/<id>                       a public summary: kit and counts, no name
//               leagues/<code>/members/<id>         your athlete and results in a league
//             Shared docs hold ids, never names; names come from user.profiles() when shown.
//   'relay'   on a website with a relay that has accounts turned on (server/accounts.mjs):
//             username and password, then a token kept on this device.
//   null      neither: profiles stay on this device.
//
// Everything read back is checked by the caller (profiles.js cleanProfile, league.js
// cleanEntry); names are escaped wherever they are shown.

import { store } from '../util.js';
import { relayUrl } from './config.js';

const wait = (ms, v) => new Promise((res) => setTimeout(() => res(v), ms));
const KEY = 'harrier.account';

// --- which backend --------------------------------------------------------------------------
// The account server is the relay's own address over http(s), unless localStorage
// 'harrier.accounts' names another (for testing).
export function accountBase() {
  const o = store.get('harrier.accounts');
  if (typeof o === 'string' && /^https?:\/\//.test(o)) return o.replace(/\/*$/, '/');
  const ws = relayUrl();
  if (!ws) return '';
  try { const u = new URL(ws.replace(/^ws/, 'http')); return `${u.origin}/`; } catch { return ''; }
}

let pick = null;
export function backend() {
  pick ||= (async () => {
    const c = await claudeApis();
    if (c) return { kind: 'claude', ...c };
    const base = accountBase();
    if (base) {
      try {
        const r = await Promise.race([fetch(base + 'api/hello'), wait(6000, null)]);
        const j = r && r.ok ? await r.json() : null;
        if (j && j.accounts) return { kind: 'relay', base };
      } catch { /* no accounts there */ }
    }
    return { kind: null };
  })();
  return pick;
}
export const resetBackend = () => { pick = null; };

// --- claude.ai ------------------------------------------------------------------------------------
async function claudeApis() {
  try {
    const use = window.claude?.use;
    if (typeof use !== 'function') return null;
    const [user, db] = await Promise.race([Promise.all([use('user'), use('db')]), wait(8000, [null, null])]);
    if (!user || !db) return null;
    const uid = String(await user.id());
    if (!/^[A-Za-z0-9_:.-]{2,80}$/.test(uid)) return null;
    return { user, db: dbOps(db), uid };
  } catch { return null; }
}
// The database's calls, under whichever names it uses.
function dbOps(db) {
  const call = (names, ...a) => { for (const n of names) if (typeof db[n] === 'function') return db[n](...a); throw new Error('db has no ' + names[0]); };
  const unwrap = (r) => (r && typeof r === 'object' && 'data' in r && !Array.isArray(r) && Object.keys(r).length <= 4 ? r.data : r);
  return {
    get: async (p) => unwrap(await call(['get', 'read', 'getDoc'], p)) ?? null,
    set: (p, d) => call(['set', 'put', 'write', 'setDoc'], p, d),
    list: async (p) => {
      const r = await call(['list', 'query', 'getDocs'], p);
      const arr = Array.isArray(r) ? r : Array.isArray(r?.docs) ? r.docs : r && typeof r === 'object' ? Object.entries(r).map(([id, data]) => ({ id, data })) : [];
      return arr.map((x) => ({ id: String(x?.id ?? x?.path ?? '').split('/').pop(), data: x && typeof x === 'object' && 'data' in x ? x.data : x })).filter((x) => x.id);
    },
  };
}

// --- the relay's accounts ----------------------------------------------------------------------
const saved = () => { const a = store.get(KEY); return a && typeof a === 'object' && typeof a.token === 'string' ? a : null; };
async function api(b, method, path, body) {
  const a = saved();
  const r = await fetch(b.base + 'api/' + path, { method, headers: { 'content-type': 'application/json', ...(a && a.base === b.base ? { authorization: 'Bearer ' + a.token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  let j = null; try { j = await r.json(); } catch { /* empty */ }
  if (!r.ok) { const e = new Error(j?.error || `Error ${r.status}`); e.status = r.status; throw e; }
  return j || {};
}

// --- the calls ---------------------------------------------------------------------------------
// Who is signed in: { kind, uid, user } or null.
export async function whoAmI() {
  const b = await backend();
  if (b.kind === 'claude') return { kind: 'claude', uid: b.uid, user: await nameOf(b, b.uid) };
  if (b.kind === 'relay') { const a = saved(); return a && a.base === b.base ? { kind: 'relay', uid: a.uid, user: a.user } : null; }
  return null;
}
async function nameOf(b, id) { try { const m = await names([id], b); return m[id] || ''; } catch { return ''; } }
export async function signUp(user, pass) { return auth('signup', user, pass); }
export async function signIn(user, pass) { return auth('signin', user, pass); }
async function auth(kind, user, pass) {
  const b = await backend();
  if (b.kind !== 'relay') throw new Error('No account server here.');
  const j = await api(b, 'POST', kind, { user, pass });
  if (typeof j.token !== 'string' || typeof j.uid !== 'string') throw new Error('Odd reply from the server.');
  store.set(KEY, { base: b.base, token: j.token, uid: j.uid, user: String(j.user || user).slice(0, 20) });
  return { kind: 'relay', uid: j.uid, user: j.user };
}
export async function signOut() {
  const b = await backend();
  if (b.kind === 'relay') { try { await api(b, 'POST', 'signout'); } catch { /* gone anyway */ } }
  store.del(KEY);
}

export async function pullProfile() {
  const b = await backend();
  if (b.kind === 'claude') return b.db.get(`data/users/${b.uid}/profile`);
  if (b.kind === 'relay') return (await api(b, 'GET', 'profile')).profile || null;
  return null;
}
export async function pushProfile(p, summary = null) {
  const b = await backend();
  if (b.kind === 'claude') {
    await b.db.set(`data/users/${b.uid}/profile`, p);
    if (summary) await b.db.set(`profiles/${b.uid}`, summary); // no name in it
    return true;
  }
  if (b.kind === 'relay') { await api(b, 'PUT', 'profile', { profile: p }); return true; }
  return false;
}

// display names for account ids (may be '')
export async function names(ids, b = null) {
  b ||= await backend();
  const out = {};
  if (b.kind === 'claude') {
    try {
      const p = await b.user.profiles(ids);
      const list = Array.isArray(p) ? p : p && typeof p === 'object' ? Object.entries(p).map(([id, v]) => (typeof v === 'object' ? { id, ...v } : { id, name: v })) : [];
      list.forEach((x, i) => { const id = x?.id ?? ids[i]; const n = typeof x === 'string' ? x : x?.name || x?.displayName || ''; if (id) out[id] = String(n).slice(0, 40); });
    } catch { /* no names */ }
  } else if (b.kind === 'relay') {
    try { Object.assign(out, (await api(b, 'GET', 'names?ids=' + ids.map(encodeURIComponent).join(','))).names || {}); } catch { /* no names */ }
  }
  return out;
}

// --- leagues ------------------------------------------------------------------------------------
// A league reads back as { code, name, members: [id], entries: { id: entry }, results: { id: [..] } }
export async function createLeague(name, code) {
  const b = await backend();
  if (b.kind === 'relay') return (await api(b, 'POST', 'leagues', { name })).code;
  if (b.kind === 'claude') { await b.db.set(`leagues/${code}/members/${b.uid}`, { name, entry: null, results: [], at: Date.now() }); return code; }
  throw new Error('No account server here.');
}
export async function joinLeague(code) {
  const b = await backend();
  if (b.kind === 'relay') { await api(b, 'POST', `leagues/${code}/join`); return true; }
  if (b.kind === 'claude') {
    const L = await getLeague(code);
    if (!L.members.length) { const e = new Error('No league with that code.'); e.status = 404; throw e; }
    if (!L.members.includes(b.uid)) await b.db.set(`leagues/${code}/members/${b.uid}`, { name: L.name, entry: null, results: [], at: Date.now() });
    return true;
  }
  throw new Error('No account server here.');
}
export async function getLeague(code) {
  const b = await backend();
  if (b.kind === 'relay') return api(b, 'GET', `leagues/${code}`);
  if (b.kind === 'claude') {
    const docs = await b.db.list(`leagues/${code}/members`);
    const L = { code, name: '', members: [], entries: {}, results: {} };
    for (const d of docs) {
      const x = d.data; if (!x || typeof x !== 'object') continue;
      L.members.push(d.id);
      if (!L.name && typeof x.name === 'string') L.name = x.name;
      if (x.entry) L.entries[d.id] = x.entry;
      if (Array.isArray(x.results)) L.results[d.id] = x.results;
    }
    return L;
  }
  throw new Error('No account server here.');
}
export async function putLeague(code, { entry, results, name }) {
  const b = await backend();
  if (b.kind === 'relay') {
    if (entry !== undefined) await api(b, 'PUT', `leagues/${code}/entry`, { entry });
    if (results !== undefined) await api(b, 'PUT', `leagues/${code}/results`, { results });
    return true;
  }
  if (b.kind === 'claude') {
    const p = `leagues/${code}/members/${b.uid}`, cur = (await b.db.get(p)) || {};
    await b.db.set(p, { name: name ?? cur.name ?? '', entry: entry !== undefined ? entry : cur.entry ?? null, results: results !== undefined ? results : cur.results || [], at: Date.now() });
    return true;
  }
  return false;
}
