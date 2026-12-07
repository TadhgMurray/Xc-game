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

import { backend, api, noServer, HttpError, isDoc, editRows } from './account.js';

/** @typedef {import('./account.js').Doc} Doc */
/** @typedef {{ db: import('./account.js').Db, uid: string }} Mine */
/** Change this person's own teams document (they keep their 8 newest teams).
 * @param {Mine} b @param {(teams: Record<string, Doc>) => void} fn */
const editMine = (b, fn) => editRows(b, 'teams', 'teams', 8, fn);

/** A team as read back: { code, owner (relay only), rows: { uid: row } }
 * @param {string} code @returns {Promise<{ code: string, owner: string | null, rows: Record<string, Doc> }>} */
export async function getTeam(code) {
  const b = await backend();
  if (b.kind === 'relay') {
    const j = await api(b, 'GET', `teams/${code}`);
    return { code, owner: typeof j.owner === 'string' ? j.owner : null, rows: isDoc(j.rows) ? /** @type {Record<string, Doc>} */ (j.rows) : {} };
  }
  if (b.kind !== 'claude') throw noServer();
  const rows = /** @type {Record<string, Doc>} */ ({});
  for (const d of await b.db.having('teams', 'codes', code)) {
    const t = d.data.teams, x = isDoc(t) ? t[code] : null;
    if (isDoc(x)) rows[d.id] = x;
  }
  return { code, owner: null, rows };
}
/** @param {string} code */
const hasRows = async (code) => Object.keys((await getTeam(code)).rows).length > 0;

/** A code for a new team, yours from now on: the relay makes one; on claude.ai `make()` does, and
 * it is checked to be free. Then putRow with the creator's row (it holds the team).
 * @param {() => string} make */
export async function newTeamCode(make) {
  const b = await backend();
  if (b.kind === 'relay') {
    const { code } = await api(b, 'POST', 'teams', {});
    if (typeof code !== 'string') throw new Error('The server gave no team code. Try again.');
    return code;
  }
  if (b.kind !== 'claude') throw noServer();
  for (let i = 0; i < 5; i++) { const code = make(); if (!(await hasRows(code))) return code; }
  throw new Error('Couldn\'t find a free code. Try again.');
}
/** @param {string} code */
export async function joinTeam(code) {
  const b = await backend();
  if (b.kind === 'relay') await api(b, 'POST', `teams/${code}/join`);
  else if (b.kind !== 'claude') throw noServer();
  else if (!(await hasRows(code))) throw new HttpError('No team with that code.', 404);
  return true;
}
/** @param {string} code @param {Doc} row */
export async function putRow(code, row) {
  const b = await backend();
  if (b.kind === 'relay') await api(b, 'PUT', `teams/${code}/row`, { row });
  else if (b.kind === 'claude') await editMine(b, (t) => { t[code] = { ...row, at: Date.now() }; });
  else throw noServer();
  return true;
}
/** @param {string} code */
export async function leaveTeam(code) {
  const b = await backend();
  if (b.kind === 'relay') await api(b, 'POST', `teams/${code}/leave`);
  else if (b.kind === 'claude') await editMine(b, (t) => { delete t[code]; });
  return b.kind !== null;
}
