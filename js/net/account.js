// Accounts: the same calls whichever backend the game has.
//
//   'claude'  on claude.ai: you are already signed in (window.claude.use('user')), and data goes
//             in the page's database (window.claude.use('db')):
//               data/users/<id>/profile             your profile and stats (only you)
//               profiles/<id>                       a public summary: kit and counts, no name
//               members/<id>                        your leagues: { codes: [code], leagues: { code: {..} } }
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
    const [user, db] = await Promise.race([Promise.all([use('user'), use('db')]), wait(11000, [null, null])]);
    if (!user || !db || typeof db.doc !== 'function') return null;
    const uid = await user.id();
    if (typeof uid !== 'string' || !/^[A-Za-z0-9_:.~@+-]{2,120}$/.test(uid)) return null;
    return { user, db: dbOps(db), uid };
  } catch { return null; }
}
// Small wrapper over the page database (doc and collection refs).
function dbOps(db) {
  return {
    get: async (p) => { const s = await db.doc(p).get(); return s.exists ? s.data() ?? null : null; },
    set: (p, d) => db.doc(p).set(JSON.parse(JSON.stringify(d))),
    // documents in a collection whose array field holds a value
    having: async (coll, field, v) => (await db.collection(coll).where(field, 'array-contains', v).limit(200).get()).docs.map((d) => ({ id: d.id, data: d.data() })),
  };
}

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
  if (b.kind !== 'relay') throw new Error("You can't sign in from this copy of the game.");
  const j = await api(b, 'POST', kind, { user, pass });
  if (typeof j.token !== 'string' || typeof j.uid !== 'string') throw new Error("Signing in didn't work. Try again in a minute.");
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
// On claude.ai each person keeps one document, members/<id>, with every league they are in, so
// nobody can write anyone else's entry.
const MAX_LEAGUES = 20;
async function myLeagues(b) {
  const d = (await b.db.get(`members/${b.uid}`)) || {};
  const leagues = d.leagues && typeof d.leagues === 'object' ? { ...d.leagues } : {};
  return { codes: Object.keys(leagues), leagues };
}
async function saveMine(b, code, row) {
  const m = await myLeagues(b);
  m.leagues[code] = { ...(m.leagues[code] || {}), ...row, at: Date.now() };
  const codes = Object.keys(m.leagues).sort((x, y) => (m.leagues[y].at || 0) - (m.leagues[x].at || 0)).slice(0, MAX_LEAGUES);
  const leagues = Object.fromEntries(codes.map((c) => [c, m.leagues[c]]));
  await b.db.set(`members/${b.uid}`, { codes, leagues });
}
export async function createLeague(name, code) {
  const b = await backend();
  if (b.kind === 'relay') return (await api(b, 'POST', 'leagues', { name })).code;
  if (b.kind === 'claude') { await saveMine(b, code, { name, entry: null, results: [] }); return code; }
  throw new Error("You can't sign in from this copy of the game.");
}
export async function joinLeague(code) {
  const b = await backend();
  if (b.kind === 'relay') { await api(b, 'POST', `leagues/${code}/join`); return true; }
  if (b.kind === 'claude') {
    const L = await getLeague(code);
    if (!L.members.length) { const e = new Error('No league with that code.'); e.status = 404; throw e; }
    if (!L.members.includes(b.uid)) await saveMine(b, code, { name: L.name, entry: null, results: [] });
    return true;
  }
  throw new Error("You can't sign in from this copy of the game.");
}
export async function getLeague(code) {
  const b = await backend();
  if (b.kind === 'relay') return api(b, 'GET', `leagues/${code}`);
  if (b.kind === 'claude') {
    const docs = await b.db.having('members', 'codes', code);
    const L = { code, name: '', members: [], entries: {}, results: {} };
    for (const d of docs) {
      const x = d.data?.leagues?.[code]; if (!x || typeof x !== 'object') continue;
      L.members.push(d.id);
      if (!L.name && typeof x.name === 'string') L.name = x.name;
      if (x.entry) L.entries[d.id] = x.entry;
      if (Array.isArray(x.results)) L.results[d.id] = x.results;
    }
    return L;
  }
  throw new Error("You can't sign in from this copy of the game.");
}
export async function putLeague(code, { entry, results, name }) {
  const b = await backend();
  if (b.kind === 'relay') {
    if (entry !== undefined) await api(b, 'PUT', `leagues/${code}/entry`, { entry });
    if (results !== undefined) await api(b, 'PUT', `leagues/${code}/results`, { results });
    return true;
  }
  if (b.kind === 'claude') {
    const row = {};
    if (name !== undefined) row.name = name;
    if (entry !== undefined) row.entry = entry;
    if (results !== undefined) row.results = results;
    await saveMine(b, code, row);
    return true;
  }
  return false;
}
