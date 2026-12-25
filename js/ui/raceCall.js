// Calling your team on screen (sim/packCall.js): two buttons in the console, there only while a teammate would answer,
// and what the status line says of a call: who answered, the team's points as it runs, and how it came out.

import { answers, callTo, CALLS } from '../sim/packCall.js';
import { $$ } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */

/** The two buttons (their room kept while they're away, so nothing moves under a thumb). @param {HTMLElement} root @param {Race} race @param {Runner} P */
export function callButtons(root, race, P) {
  for (const kind of /** @type {const} */ (['up', 'go'])) {
    const bs = $$(`[data-act=call${kind}], [data-mact=call${kind}]`, root);
    if (!bs.length) continue;
    const off = !answers(race, P, kind).length;
    for (const b of bs) b.classList.toggle('off', off);
  }
}

/** the team's points now, worked out once a second of the race @type {WeakMap<Runner, { t: number, n: number }>} */
const live = new WeakMap();
/** What to say of the last call, news of it first on the line; null once it's old. @param {Race} race @param {Runner} P @returns {{ text: string, news: boolean } | null} */
export function callSaid(race, P) {
  const c = P.calls?.at(-1);
  if (!c || race.t > c.until + 12) return null;
  const to = callTo(race, P, c);
  if (to != null) return { text: `Team call over: ${c.from} points to ${to}`, news: true };
  if (race.t - c.t < 6) return { news: true, text: `${P.calls?.length === CALLS ? `${c.n} teammate${c.n === 1 ? '' : 's'}` : c.n} ${c.kind === 'up' ? 'coming up to you' : 'going now'}${P.calls?.length === CALLS ? '' : ', 1 call left'}` } /* (short, for a phone's one line) */;
  let l = live.get(P);
  if (!l || race.t - l.t >= 1) live.set(P, (l = { t: race.t, n: race.teamScores(true).find((t) => t.teamId === P.teamId)?.score ?? 0 }));
  return { text: `Team ${l.n} points, ${c.from} at your call`, news: false };
}
