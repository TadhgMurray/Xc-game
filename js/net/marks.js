// All players' records, as the game asks for them: from the server the game came from (server/marks.mjs).
// Nothing is sent until the player has said yes once (ui/markOffer.js), and then only a run that would be listed: the
// name they chose, the race and what they did in it. The choice, the name and the key they're known by stay here.

import { store } from '../util.js';
import { accountBase, api, backend, resetBackend } from './account.js';
import { claudeUse } from './config.js';
import { activeProfile } from '../game/profiles.js';
import { keeps } from '../game/boards.js';

/** @typedef {import('../game/boards.js').Board} Board */
/** on: marks are sent (null: not asked yet); key: known only to this game; id: what the boards call you; no: your number, once you have one
 * @typedef {{ on: boolean | null, name: string, key: string, id: string, no: number }} Mine */
const KEY = 'harrier.marks';

/** whoever is playing @returns {Mine} */
export function mine() {
  const m = /** @type {any} */ (store.get(KEY))?.[activeProfile().id];
  return { on: typeof m?.on === 'boolean' ? m.on : null, name: String(m?.name ?? activeProfile().name.replace(/^Player \d+$/, '')).slice(0, 24), key: String(m?.key ?? ''), id: String(m?.id ?? ''), no: Number(m?.no) || 0 };
}
/** @param {Partial<Mine>} x */
export function keepMine(x) {
  const m = { ...mine(), ...x };
  if (!m.key) m.key = [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, '0')).join('');
  store.set(KEY, { .../** @type {object | null} */ (store.get(KEY)), [activeProfile().id]: m });
  return m;
}
/** This copy of the game has a server that keeps them (the claude.ai page has none to check a run). */
export const hasBoards = () => !claudeUse() && !!accountBase();
/** the server, or null @returns {Promise<{ kind: 'relay', base: string } | null>} */
const server = async () => { const b = await backend(); if (b.kind === null) resetBackend(); return b.kind === 'relay' ? b : null; }; // (asked again the next time)

/** @param {any} r @returns {import('../game/boards.js').Row | null} */
const row = (r) => (typeof r?.t === 'number' && r.t > 0 ? { id: String(r.id ?? ''), n: String(r.n ?? '').slice(0, 24), rn: String(r.rn ?? '').slice(0, 24), r: Number.isFinite(r.r) ? r.r : null, t: r.t, d: String(r.d ?? '').slice(0, 10), e: Number(r.e) || 0, no: Number(r.no) || 0, ...(r.w ? { w: String(r.w).slice(0, 10) } : {}) } : null);
/** @param {unknown} a */
const rows = (a) => (Array.isArray(a) ? a.map(row).filter((x) => x !== null) : []);
/** A board, or null when it can't be had. @param {string} key @returns {Promise<Board | null>} */
export async function board(key) {
  try {
    const s = await server();
    if (!s) return null;
    const b = /** @type {any} */ (await api(s, 'GET', `marks?b=${encodeURIComponent(key)}&me=${encodeURIComponent(mine().id)}`));
    const no = rows(b.rows).find((r) => r.id === mine().id)?.no;
    if (no && no !== mine().no) keepMine({ no });
    return { rows: rows(b.rows), of: Number(b.of) || 0, me: Number(b.me) || null, old: Array.isArray(b.old) ? b.old.map(rows) : [], Ds: Array.isArray(b.Ds) ? b.Ds.filter(Number.isFinite) : [] };
  } catch { return null; }
}
/** Where a time would come on a board, or 0: not on it, or no better than yours there. @param {Board} b @param {string} key @param {number} t */
export function placeOf(b, key, t) {
  const me = b.me ? b.rows.find((r) => r.id === mine().id) : null;
  if (me && (key[0] === 'd' || me.t <= t)) return 0;
  const others = b.rows.filter((r) => r !== me);
  if (b.of >= keeps(key) && others.length && t >= others[others.length - 1].t) return 0;
  return others.filter((r) => r.t <= t).length + 1;
}
/** Send a run and wait till it has been checked. 'ok': it's listed. @param {string} key @param {import('../game/markCheck.js').Sent} s
 * @returns {Promise<string>} */
export async function sendMark(key, s) {
  const b = await server(), m = keepMine({});
  if (!b) return '';
  const r = await api(b, 'POST', 'marks', { key: m.key, name: m.name, b: key, ...s }), id = String(r.id);
  keepMine({ id });
  /** @type {any} */ let was = r;
  for (let i = 0; was.s === 'wait' && i < 40; i++) {
    await new Promise((f) => setTimeout(f, 700 + i * 200));
    was = await api(b, 'GET', `marks/run?me=${id}&b=${encodeURIComponent(key)}`);
  }
  if (was.no > 0) keepMine({ no: Number(was.no) });
  return String(was.s ?? '');
}
/** Listed under another name from now on. @param {string} name */
export async function renameMarks(name) {
  const b = await server(), m = mine();
  if (b && m.id) await api(b, 'POST', 'marks/name', { key: m.key, name });
  keepMine({ name });
}
/** All your marks taken down. */
export async function clearMarks() {
  const b = await server(), m = mine();
  if (!b) throw new Error('No connection. Try again later.');
  if (m.id) await api(b, 'POST', 'marks/clear', { key: m.key });
}
