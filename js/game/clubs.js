// The clubs a pro runs for: which of them pays a contract of each step (js/game/proLife.js), and a save's made-up club
// from before the real ones turned into one of them.
import { hashStr } from '../util.js';
import { PRO_CLUBS } from '../data/names.js';
import { OLD_CLUBS } from '../data/legacyNames.js';

/** @typedef {import('./career.js').Career} Career @typedef {import('./career.js').Team} Team */
/** The contracts each size of club has, from and to. @type {Record<number, [number, number]>} */
const PAYS = { 3: [2, 3], 2: [1, 2], 1: [0, 1] };
const team = (/** @type {typeof PRO_CLUBS[number]} */ t) => /** @type {Team} */ ({ id: 'p' + t[1], name: t[0], short: t[1], colors: [t[2], t[3]] });
const club = (/** @type {string | undefined} */ id) => PRO_CLUBS.find((t) => 'p' + t[1] === id);
/** Where a club is. @param {string | undefined} id */
export const clubPlace = (id) => club(id)?.[5] ?? '';
/** @param {typeof PRO_CLUBS[number]} t @param {number} lvl */
const pays = (t, lvl) => PAYS[t[4]][0] <= lvl && lvl <= PAYS[t[4]][1];

/**
 * The club behind a contract: yours, if it has one of that step, or another with none of your rivals in it. Without a
 * contract you stay where you are. The same answer every time it's asked in a winter.
 * @param {Career} c @param {number} lvl the contract's step, 0 for none @returns {Team}
 */
export function clubFor(c, lvl) {
  const now = club(c.team?.id);
  if (c.tier === 'pro' && c.team && (!lvl || !now || pays(now, lvl))) return c.team;
  const taken = new Set((c.rivals ?? []).filter((rv) => !rv.gone).map((rv) => rv.team?.id));
  const all = PRO_CLUBS.filter((t) => pays(t, lvl)), free = all.filter((t) => !taken.has('p' + t[1])), from = free.length ? free : all;
  return team(from[hashStr(`${c.seed}|club|${c.pro?.s ?? 0}|${lvl}`) % from.length]);
}
/** Every club with a contract of that step, in an order of its own for each `key`: those with a rival of yours last. @param {Career} c @param {number} lvl @param {string} key @param {boolean} [small] the smallest clubs first @returns {string[]} */
export function clubsFor(c, lvl, key, small = false) {
  const taken = new Set((c.rivals ?? []).filter((rv) => !rv.gone).map((rv) => rv.team?.id)), h = (/** @type {string} */ id) => hashStr(`${c.seed}|${key}|${id}`);
  return PRO_CLUBS.filter((t) => pays(t, lvl)).map((t) => 'p' + t[1]).sort((a, b) => +taken.has(a) - +taken.has(b) || (small ? Number(club(a)?.[4]) - Number(club(b)?.[4]) : 0) || h(a) - h(b));
}
/** @param {string} id @returns {Team | null} */
export const clubById = (id) => { const t = club(id); return t ? team(t) : null; };

/** A save with a made-up club: a real one instead, wherever its name shows. @param {Career} c @param {number} lvl your contract's step */
export function realClubs(c, lvl) {
  const old = (/** @type {Team | undefined} */ t) => (t?.id?.[0] === 'p' && OLD_CLUBS[t.id.slice(1)]?.[0] === t.name ? OLD_CLUBS[t.id.slice(1)] : null);
  /** @type {Map<string, string>} */
  const names = new Map(Object.values(OLD_CLUBS).map(([was, now]) => [was, club('p' + now)?.[0] ?? was]));
  const mine = old(c.team);
  let any = !!mine;
  for (const rv of c.rivals ?? []) {
    const o = old(rv.team);
    if (o) { any = true; rv.team = { ...rv.team, ...clubById('p' + o[1]) }; }
  }
  if (mine) {
    const same = club('p' + mine[1]), used = (c.rivals ?? []).some((rv) => rv.team?.id === 'p' + mine[1]);
    c.team = same && !used && pays(same, lvl) ? team(same) : clubFor(/** @type {Career} */ ({ ...c, tier: 'college' }), lvl);
    names.set(mine[0], c.team.name);
  }
  if (!any) return;
  for (const l of c.log ?? []) {
    if (typeof l?.text === 'string') for (const [was, now] of names) l.text = l.text.replaceAll(was, now);
  }
}
