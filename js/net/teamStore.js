// Where team careers are kept between devices (js/game/teamCareer.js): one row per member,
// written only by that member.
//
//   'claude'  the page database. Each person keeps one document, teams/<id>, with a row for
//             every team they are in: { codes: [code], teams: { code: row } }. A team is read by
//             asking for every teams document that lists its code. The creator's row holds the
//             team itself.
//   'relay'   the relay's account server (server/accounts.mjs): teams/<code>.json holds the
//             members and their rows; the server lets each member write only their own row.
//   null      neither: team careers are off.
//
// Everything read back is checked by the caller (teamCareer.js cleanRow).

import { store } from '../util.js';
import { backend } from './account.js';

const MAX_TEAMS = 8;

async function api(b, method, path, body) {
  const a = store.get('harrier.account');
  const tok = a && typeof a === 'object' && a.base === b.base && typeof a.token === 'string' ? a.token : null;
  const r = await fetch(b.base + 'api/' + path, { method, headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  let j = null; try { j = await r.json(); } catch { /* empty */ }
  if (!r.ok) { const e = new Error(j?.error || `Error ${r.status}`); e.status = r.status; throw e; }
  return j || {};
}
const noServer = () => new Error("You can't sign in from this copy of the game.");

async function myDoc(b) {
  const d = (await b.db.get(`teams/${b.uid}`)) || {};
  return d.teams && typeof d.teams === 'object' ? { ...d.teams } : {};
}
async function writeMine(b, teams) {
  const codes = Object.keys(teams).sort((x, y) => (teams[y]?.at || 0) - (teams[x]?.at || 0)).slice(0, MAX_TEAMS);
  await b.db.set(`teams/${b.uid}`, { codes, teams: Object.fromEntries(codes.map((c) => [c, teams[c]])) });
}

// A team as read back: { code, owner (relay only), rows: { uid: row } }
export async function getTeam(code) {
  const b = await backend();
  if (b.kind === 'relay') { const j = await api(b, 'GET', `teams/${code}`); return { code, owner: j.owner || null, rows: j.rows && typeof j.rows === 'object' ? j.rows : {} }; }
  if (b.kind === 'claude') {
    const rows = {};
    for (const d of await b.db.having('teams', 'codes', code)) { const x = d.data?.teams?.[code]; if (x && typeof x === 'object') rows[d.id] = x; }
    return { code, owner: null, rows };
  }
  throw noServer();
}
// A code for a new team, yours from now on: the relay makes one; on claude.ai `make()` does, and
// it is checked to be free. Then putRow with the creator's row (it holds the team).
export async function newTeamCode(make) {
  const b = await backend();
  if (b.kind === 'relay') return (await api(b, 'POST', 'teams', {})).code;
  if (b.kind === 'claude') {
    for (let i = 0; i < 5; i++) { const code = make(); if (!Object.keys((await getTeam(code)).rows).length) return code; }
    throw new Error('Couldn\'t find a free code. Try again.');
  }
  throw noServer();
}
export async function joinTeam(code) {
  const b = await backend();
  if (b.kind === 'relay') { await api(b, 'POST', `teams/${code}/join`); return true; }
  if (b.kind === 'claude') {
    if (!Object.keys((await getTeam(code)).rows).length) { const e = new Error('No team with that code.'); e.status = 404; throw e; }
    return true;
  }
  throw noServer();
}
export async function putRow(code, row) {
  const b = await backend();
  if (b.kind === 'relay') { await api(b, 'PUT', `teams/${code}/row`, { row }); return true; }
  if (b.kind === 'claude') { const t = await myDoc(b); t[code] = { ...row, at: Date.now() }; await writeMine(b, t); return true; }
  throw noServer();
}
export async function leaveTeam(code) {
  const b = await backend();
  if (b.kind === 'relay') { await api(b, 'POST', `teams/${code}/leave`); return true; }
  if (b.kind === 'claude') { const t = await myDoc(b); delete t[code]; await writeMine(b, t); return true; }
  return false;
}
