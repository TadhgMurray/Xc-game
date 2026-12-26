// What finished careers leave behind, one list for all of them ('harrier.past'): runners (pastRunners.js), and coaches,
// teams and leagues (pastCareers.js). When the browser has no room left, the oldest are cut to their summaries.
import { store } from '../util.js';

const KEY = 'harrier.past';
/** @typedef {{ id: string, at: number, kind?: string, res: unknown[], cut?: boolean }} Kept no `kind`: a runner. `cut`: only the summary is left */

/** @param {any} p @returns {p is Kept} */
const ok = (p) => !!p && typeof p === 'object' && typeof p.id === 'string' && Array.isArray(p.res);
/** Everything kept, latest first. @returns {Kept[]} */
export function allPast() {
  const l = store.get(KEY);
  return Array.isArray(l) ? l.filter(ok).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)) : [];
}
/** No word to the player here: there may be room once something is cut. @param {Kept[]} l */
function write(l) {
  if (store.frozen.has(KEY)) return false;
  try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { return false; }
}
/** Keep one (the same career again takes its own place). False: no room, even with all the older ones cut. @param {Kept} p */
export function keepPast(p) {
  const l = [p, ...allPast().filter((x) => x.id !== p.id)];
  if (write(l)) return true;
  for (let i = l.length - 1; i >= 0; i--) {
    if (l[i].cut) continue;
    l[i] = { ...l[i], res: [], cut: true, ...('meets' in l[i] ? { meets: [] } : {}) };
    if (write(l)) return true;
  }
  return false;
}
/** @param {string} id */
export const dropPast = (id) => write(allPast().filter((p) => p.id !== id));
