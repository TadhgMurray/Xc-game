// The races at a coach's meet that are worked out by level and not runner by runner (the distance races and the relays), kept as if they had
// been run in sections, so that they can be watched (tfWatch.js). Nothing of a result changes for it.
import { RNG, hashStr } from '../util.js';
import { NameBook, pickName } from '../sim/naming.js';
import { evMeters } from '../data/events.js';

/** @typedef {import('./tfMeets.js').Kept} Kept */
/** @typedef {import('./tfMeets.js').Entrant} Entrant */
/** @typedef {import('../sim/meetEvent.js').Row} Row */
/** @typedef {import('./career.js').Team} Team */
/** ath: one of yours; name: one who has a name already; by: how good a day, for two of the same time @typedef {{ time: number, by?: number, team?: Team, ath?: Entrant, name?: string }} Ran */

const LANES = [4, 5, 3, 6, 2, 7, 1, 8];
/** How many run together. @param {number | string} ev @param {boolean} indoor */
function together(ev, indoor) {
  if (typeof ev === 'string') return ev === '4x400' && indoor ? 6 : 8;
  const m = evMeters(ev);
  if (m <= 1000) return indoor ? 6 : 9;
  if (m < 2500) return indoor ? 10 : 12;
  return indoor ? 14 : 20;
}
/** A field in sections by about how fast they are, the fastest last. @param {Row[]} rows @param {number | string} ev @param {boolean} indoor @param {number} seed @returns {{ rows: Row[] }[]} */
export function inSections(rows, ev, indoor, seed) {
  const rng = new RNG(hashStr(`${seed}:sections`)), most = together(ev, indoor), L = rows.filter((r) => r.time != null).map((r) => ({ r, by: Number(r.time) * (1 + rng.normal(0, 0.008)) })).sort((a, b) => b.by - a.by).map((x) => x.r), k = Math.ceil(L.length / most) || 1, per = Math.ceil(L.length / k);
  return Array.from({ length: k }, (_, j) => {
    const g = L.slice(Math.max(0, L.length - (k - j) * per), L.length - (k - 1 - j) * per).sort((a, b) => Number(a.time) - Number(b.time)), lanes = ev === '4x100' ? rng.shuffle(LANES.slice(0, g.length)) : null;
    let place = 0;
    return { rows: g.map((r, i) => { if (!i || r.time !== g[i - 1].time) place = i + 1; return { ...r, place, ...(lanes ? { lane: lanes[i] } : {}) }; }) };
  });
}
/** @param {Kept[] | undefined} keep @param {{ ev: number | string, seed: number, indoor: boolean, sex: import('./career.js').Sex, tier: import('./career.js').Tier, divKey: import('../sim/types.js').DivKey, ran: Ran[] }} o */
export function keepRace(keep, { ev, seed, indoor, sex, tier, divKey, ran }) {
  if (!keep || !ran.some((r) => r.ath)) return;
  const rng = new RNG(hashStr(`${seed}:${ev}:names`)), book = new NameBook();
  /** @type {Entrant[]} */
  const who = ran.map((r, i) => {
    if (r.ath) return r.ath;
    const at = r.name && typeof ev === 'number' ? r.name.indexOf(' ') : -1, nm = at > 0 && r.name ? { first: r.name.slice(0, at), last: r.name.slice(at + 1) } : pickName(rng, { sex, tier, book });
    return /** @type {Entrant} */ (/** @type {unknown} */ ({ id: `s${i}:${seed}`, first: nm.first, last: nm.last, sex, team: r.team }));
  });
  /** @type {Row[]} */
  const rows = ran.map((r, i) => ({ i, place: null, time: r.time })).sort((a, b) => a.time - b.time || (ran[b.i].by ?? 0) - (ran[a.i].by ?? 0)).map((r, k) => ({ ...r, place: k + 1 }));
  keep.push({ ev, setup: { ev, divKey, indoor, entrants: [], seed }, who, f: { ev, divKey, indoor, seed, who: who.map((x) => x.id), rounds: [{ name: 'Final', groups: inSections(rows, ev, indoor, seed) }], rows } });
}
