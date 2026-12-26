// The players' numbers in an online lobby (server/numbers.mjs). A number a game said of itself could be anyone's, so each
// game tells the server which player of the room it is, and asks the server about the others.

import { api, backend, whoAmI } from './account.js';
import { hasBoards, mine } from './marks.js';

/** @type {Map<string, number>} */ const nos = new Map();
/** how often a player has been asked about: they may not have said yet @type {Map<string, number>} */ const asked = new Map();
/** A player's number in an online race; 0: none known. @param {string | undefined} pid */
export const numberIn = (pid) => (pid ? nos.get(pid) ?? 0 : 0);

/** @param {string} room @param {string} pid */
export async function sayHere(room, pid) {
  if (!hasBoards()) return;
  try {
    const b = await backend(), key = mine().no ? mine().key : '';
    if (b.kind !== 'relay' || !(key || await whoAmI())) return;
    const no = Number((await api(b, 'POST', 'here', { room, pid, ...(key ? { key } : {}) })).no) || 0;
    if (no) nos.set(pid, no);
  } catch { /* no number, then */ }
}
let waiting = false;
/** The numbers of those here, asked for if they aren't known; `then` once there are new ones. @param {string} room @param {string[]} pids @param {() => void} then */
export function askHere(room, pids, then) {
  const want = pids.filter((p) => !nos.has(p) && (asked.get(p) ?? 0) < 4);
  if (waiting || !want.length || !hasBoards()) return;
  waiting = true;
  setTimeout(async () => {
    /** @type {[string, unknown][]} */ let got = [];
    try {
      const b = await backend();
      if (b.kind === 'relay') got = Object.entries((await api(b, 'GET', `here?room=${encodeURIComponent(room)}&pids=${want.map(encodeURIComponent).join(',')}`)).nos ?? {});
    } catch { /* asked again below */ }
    waiting = false;
    for (const p of want) asked.set(p, (asked.get(p) ?? 0) + 1);
    for (const [p, n] of got) if (want.includes(p) && Number(n) > 0) nos.set(p, Number(n));
    if (got.length) then();
    askHere(room, pids, then);
  }, 1200);
}
