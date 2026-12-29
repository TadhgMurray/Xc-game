// Who ran for you (coach mode), and what became of them: they come back to help, to give, to run with the team for a day, or to work for you
// (staff.js). The best of them can go in the program's hall of fame: one place a year, yours to give, and whoever isn't picked can wait for
// three years. Kept with the save: a small row each.

import { RNG, clamp, hashStr } from '../util.js';
import { fullName } from '../sim/athlete.js';

/** id: theirs as a runner; from, to: seasons here; at: the program; why: what they did, the best first; n: how much that comes to; hof: the season they went in; away: a job here or somewhere, once they've had it
 * @typedef {{ id: string, first: string, last: string, from: number, to: number, at: string, why: string[], n: number, pers?: string, buy?: number, hof?: number, hired?: boolean }} Alum */
/** What the hall and the alumni need of a save: a distance coach's (manager.js) or another's (tfCoach.js) @typedef {{ seed: number, season: number, tier: string, team: { id: string, name: string }, honours?: import('./manager.js').Honor[], recs: Partial<Record<string, { name: string, s: number } | undefined>>, trophies?: { label: string, title?: string, place: number, indiv?: boolean }[], alum?: Alum[], hofS?: number }} Team */
/** @typedef {{ id: string, first: string, last: string, yr: number, pers?: string, buy?: number, a: import('../sim/types.js').Ratings, ys?: import('./seasonStats.js').YearRow[] }} Runner */

/** how many are kept (the hall is kept whatever it holds), how good a career has to be for the hall, and for how many years they can wait */
const KEEP = 36, BAR = 7, WAIT = 3;

/** @param {Team} d @returns {Alum[]} */
export const alumOf = (d) => (Array.isArray(d.alum) ? d.alum : (d.alum = []));
/** The ones who ran for the program you're at now. @param {Team} d */
export const ours = (d) => alumOf(d).filter((x) => x.at === d.team.id);
/** What an honor is worth, and what it's called in the list. @param {import('./manager.js').Honor} h @returns {number} */
const worth = (h) => (/national champion|world|olympic/i.test(h.label) ? 9 : /all-american/i.test(h.label) ? 5 : h.place === 1 ? 4 : /diamond|performance/i.test(h.label) ? 1 : /state|region/i.test(h.label) ? 2 : 1.5);
/** A career here in a few words, and how much it comes to. @param {Team} d @param {Runner} a @returns {{ why: string[], n: number }} */
export function career(d, a) {
  const name = fullName(/** @type {any} */ (a)), H = (d.honours ?? []).filter((h) => h.id === a.id && h.kind !== 'perf'), R = Object.values(d.recs).filter((r) => r?.name === name).length, wins = (a.ys ?? []).reduce((n, y) => n + y.w, 0);
  /** @type {Map<string, { n: number, v: number }>} */
  const by = new Map();
  for (const h of H) { const x = by.get(h.label) ?? { n: 0, v: 0 }; x.n++; x.v += worth(h); by.set(h.label, x); }
  for (const t of d.trophies ?? []) if (t.indiv && t.title && t.label.startsWith(`${name}, `)) { const k = `Won at the ${t.title}`, x = by.get(k) ?? { n: 0, v: 0 }; x.n++; x.v += /ncaa|national/i.test(t.title) ? 9 : 4; by.set(k, x); } // (a track coach's)
  const L = [...by].map(([t, x]) => ({ t: x.n > 1 ? `${t} ${x.n} times` : t, v: x.v }));
  if (R) L.push({ t: R > 1 ? `${R} program records` : 'A program record', v: Math.min(8, 1.5 * R) });
  if (wins) L.push({ t: wins > 1 ? `Won ${wins} races` : 'Won a race', v: Math.min(8, wins * 0.8) });
  L.sort((x, y) => y.v - x.v);
  return { why: L.slice(0, 3).map((x) => x.t), n: Math.round(L.reduce((s, x) => s + x.v, 0) * 10) / 10 };
}
/** The year is over and these have left. @param {Team} d @param {Runner[]} gone */
export function leave(d, gone) {
  const L = alumOf(d), had = new Set(L.map((x) => x.id));
  for (const a of gone) {
    if (had.has(a.id)) continue;
    const c = career(d, a), yrs = Math.min(d.season, Math.max(1, a.ys?.length ?? 1));
    L.push({ id: a.id, first: a.first, last: a.last, from: d.season - yrs + 1, to: d.season, at: d.team.id, ...c, ...(a.pers ? { pers: a.pers } : {}), buy: Math.round((a.buy ?? 0.6) * 100) / 100 });
  }
  // (who's remembered: the hall, then the best and the latest)
  if (L.length > KEEP) d.alum = [...L].sort((x, y) => Number(!!y.hof) - Number(!!x.hof) || (y.n + y.to * 1.5) - (x.n + x.to * 1.5)).slice(0, Math.max(KEEP, L.filter((x) => x.hof).length)).sort((x, y) => x.to - y.to);
}

// --- the hall of fame -------------------------------------------------------------------------------------------------------
/** Who's in it here, the latest first. @param {Team} d */
export const hall = (d) => ours(d).filter((x) => x.hof).sort((a, b) => Number(b.hof) - Number(a.hof) || b.n - a.n);
/** Who could go in: they've left, they did enough, and it isn't too long ago. @param {Team} d */
export const ballot = (d) => ours(d).filter((x) => !x.hof && x.n >= BAR && d.season - x.to < WAIT).sort((a, b) => b.n - a.n).slice(0, 5);
/** Is this year's place still to be given? @param {Team} d */
export const placeOpen = (d) => d.hofS !== d.season && ballot(d).length > 0;
/** Put one in. @param {Team} d @param {string} id @returns {string} what to say ('' when it can't be done) */
export function induct(d, id) {
  const x = placeOpen(d) ? ballot(d).find((y) => y.id === id) : null;
  if (!x) return '';
  x.hof = d.season; d.hofS = d.season;
  return `${x.first} ${x.last} is in the ${d.team.name} hall of fame.`;
}
/** @param {Alum} x */
export const nameOf = (x) => `${x.first} ${x.last}`;
/** @param {Alum} x */
export const yearsText = (x) => (x.from === x.to ? `Season ${x.to}` : `Seasons ${x.from} to ${x.to}`);

// --- coming back --------------------------------------------------------------------------------------------------------------
/** Somebody for a message: those in the hall and those who liked it here are likelier. min: the years since they left. @param {Team} d @param {RNG} rng @param {(x: Alum) => boolean} [ok] @param {number} [min] @returns {Alum | null} */
export function pick(d, rng, ok = () => true, min = 1) {
  const L = ours(d).filter((x) => d.season - x.to >= min && ok(x)), w = (/** @type {Alum} */ x) => (x.hof ? 3 : 1) * (0.4 + (x.buy ?? 0.6));
  let r = rng.next() * L.reduce((s, x) => s + w(x), 0);
  return L.find((x) => (r -= w(x)) <= 0) ?? null;
}
/** One of them who'd take a job here this year: a few years out, and they liked it. @param {Team} d @param {string} role @returns {Alum | null} */
export function forJob(d, role) {
  const rng = new RNG(hashStr(`${d.seed}:${d.season}:${d.team.id}:back:${role}`));
  return rng.chance(0.6) ? pick(d, rng, (x) => !x.hired && (x.buy ?? 0.6) >= 0.55 && hashStr(`${x.id}:job`) % 2 === (role === 'recruiter' ? 1 : 0), d.tier === 'hs' ? 4 : 2) : null;
}
/** How much one gives: more from the hall. @param {Alum | undefined} x */
export const gives = (x) => clamp((x?.hof ? 1.6 : 1) * (0.7 + (x?.buy ?? 0.6) * 0.5), 0.8, 2);
