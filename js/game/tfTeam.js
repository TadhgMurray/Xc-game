// A championship scored from every event: 10, 8, 6, 5, 4, 3, 2 and 1 for the first eight, all the groups together. Your own team's
// people are the real ones; the other teams' are made from how strong each is in each group.

import { RNG, hashStr, clamp } from '../util.js';
import { NameBook, pickName } from '../sim/naming.js';
import { fullName } from '../sim/athlete.js';
import { quickEvent } from '../sim/meetEvent.js';
import { evMeters, groupOf, HEP, DEC, PEN, HEPI, MILE, SC3000 } from '../data/events.js';
import { timeFor } from './stateField.js';
import { keepRace } from './tfShown.js';
import { allEvents, entrant, markAt, asEntrant } from './tfMeets.js';

/** @typedef {import('./career.js').Tier} Tier */
/** @typedef {import('./career.js').Sex} Sex */
/** @typedef {import('./career.js').Team} Team */
/** @typedef {import('./tfGroups.js').AnyGrp} AnyGrp */
/** @typedef {import('./tfMeets.js').Entrant} Entrant */
/** @typedef {import('./tfMeets.js').EvRow} EvRow */
/** A team at a championship, and the level its best in each group is at. @typedef {{ team: Team, level: Record<AnyGrp, number> }} TeamIn */
/** @typedef {{ id: string, name: string, colors: string[], pts: number, by: Partial<Record<AnyGrp, number>>, place: number }} TeamRow */
/** @typedef {{ ev: number | string, rows: { place: number, name: string, teamId: string, id: string | null, pts: number, time?: number | null, mark?: number | null }[], own: (Partial<import('./tfMeets.js').EvRow> & { id: string | null, place: number, pts: number, of: number })[] }} EvSummary the first eight, and all of your own */

export const PTS = [10, 8, 6, 5, 4, 3, 2, 1];
/** Every event a championship scores, by level: the distance ones too, and the relays. @param {Tier} tier @param {Sex} sex @param {boolean} indoor @param {string | null} [state] @returns {(number | string)[]} */
export function champEvents(tier, sex, indoor, state = null) {
  const all = allEvents(tier, sex, indoor, state), F = sex === 'F';
  if (tier === 'hs') return [800, 1600, 3200, ...all, ...(indoor ? ['dmr', '4x400'] : ['4x100', '4x400', '4x800'])];
  if (indoor) return [800, MILE, 3000, 5000, ...all, F ? PEN : HEPI, 'dmr', '4x400'];
  return [800, 1500, SC3000, 5000, 10000, ...all, F ? HEP : DEC, '4x100', '4x400'];
}
/** Whose event it is: the short relays are the sprinters', the long ones the distance runners'. @param {number | string} ev @returns {AnyGrp} */
export const evGroup = (ev) => (ev === '4x400' ? 'spr' : groupOf(ev));

/** What the best in the world run in the distance events, men and women. @type {Record<number, [number, number]>} */
const DIST = { 800: [102.5, 115], 1500: [209, 233], [MILE]: [227, 253], 1600: [225.5, 251.5], 3000: [450, 502], 3200: [481, 538], [SC3000]: [482, 535], 5000: [768, 862], 10000: [1590, 1785] };
/** The time someone at a level runs in a distance event: a high school's as its state meets have it. @param {number} ev @param {Sex} sex @param {number} level @param {Tier} [tier] */
function distAt(ev, sex, level, tier) {
  if (tier === 'hs') { let e = 3200; if (ev <= 800) e = 800; else if (ev <= 1700) e = 1600; return timeFor(sex === 'F' ? 'hsG' : 'hsB', e, Math.max(level, 30)) * (ev / e) ** 1.07; }
  const x = Math.max(0, 92 - level);
  return (DIST[ev] ?? DIST[5000])[sex === 'F' ? 1 : 0] * (1 + 0.0016 * x + 0.00005 * x * x);
}
/** What a relay's four save on their flat times by not starting from blocks: three of them run into the zone. @type {Record<string, number>} */
const FLYING = { '4x100': 2.35, '4x200': 2.4, '4x400': 2.6, '4x800': 3, dmr: 2.5 };
/** The time for a level in an event that isn't worked out runner by runner: the distance races and the relays. @param {number | string} ev @param {Sex} sex @param {number} level @param {Tier} [tier] */
export function timeAt(ev, sex, level, tier) {
  /** @type {number} */
  let t;
  if (ev === '4x100') t = 4 * markAt(100, sex, level, tier); else if (ev === '4x200') t = 4 * markAt(200, sex, level, tier); else if (ev === '4x400') t = 4 * markAt(400, sex, level, tier); else if (ev === '4x800') t = 4 * distAt(800, sex, level, tier);
  else if (ev === 'dmr') t = distAt(1500, sex, level, tier) * 0.79 + markAt(400, sex, level - 8, tier) + distAt(800, sex, level, tier) + distAt(1600, sex, level, tier); else t = distAt(Number(ev), sex, level, tier);
  return Math.round((t - (typeof ev === 'string' ? FLYING[ev] ?? 0 : 0)) * 100) / 100;
}
/** how much a race in a distance event varies, in levels; four together vary less @param {RNG} rng @param {boolean} relay */
const luck = (rng, relay) => rng.normal(0, relay ? 1.3 : 2.6);

/**
 * The whole meet. `mine`: your team's entries (their athletes), by event, each with a mark already made if there is one; an event left
 * out is filled from your team's level like anyone's. `known`: events already run (the distance coach's own races) and the points each
 * team has from them.
 * @param {{ tier: Tier, sex: Sex, indoor: boolean, state?: string | null, teams: TeamIn[], seed: number, divKey: import('../sim/types.js').DivKey, myTeam: string,
 *   mine?: Partial<Record<string, { ath: Entrant, given?: Partial<EvRow> | null, level?: number }[]>>, perTeam?: number, known?: { evs: (number | string)[], pts: Partial<Record<string, number>> } | null, keep?: import('./tfMeets.js').Kept[] }} o
 * @returns {{ teams: TeamRow[], events: EvSummary[] }}
 */
export function teamMeet({ tier, sex, indoor, state = null, teams, seed, divKey, myTeam, mine = {}, perTeam = 2, known = null, keep }) {
  /** @type {Map<string, TeamRow>} */
  const by = new Map(teams.map(({ team }) => [team.id, { id: team.id, name: team.name, colors: team.colors, pts: 0, by: {}, place: 0 }]));
  for (const [id, p] of Object.entries(known?.pts ?? {})) { const t = by.get(id); if (t && p) { t.pts += p; t.by.dist = (t.by.dist ?? 0) + p; } }
  const events = champEvents(tier, sex, indoor, state).filter((ev) => !known?.evs.includes(ev)).map((ev) => {
    const g = evGroup(ev), rng = new RNG(hashStr(`${seed}:${ev}`)), own = mine[String(ev)];
    /** @type {EvSummary['rows']} */
    let rows;
    if (g === 'dist' || typeof ev === 'string') rows = byLevel(rng, { ev, sex, tier, teams, g, own, myTeam, relay: typeof ev === 'string', perTeam }, { keep, seed, indoor, divKey });
    else rows = byMark(rng, { teams, g, ev, own, myTeam, tier, sex, indoor, state, divKey, perTeam, keep });
    rows.forEach((r, i) => {
      r.pts = PTS[i] ?? 0;
      const t = by.get(r.teamId);
      if (t && r.pts) { t.pts += r.pts; t.by[g] = (t.by[g] ?? 0) + r.pts; }
    });
    return { ev, rows: rows.slice(0, 8), own: rows.filter((r) => r.id && r.teamId === myTeam).map((r) => ({ id: r.id, place: r.place, pts: r.pts, of: rows.length, ...(r.time != null ? { time: r.time } : {}), ...(r.mark != null ? { mark: r.mark } : {}) })) };
  });
  return { teams: ranked([...by.values()]), events };
}
/** Teams in order, level ones sharing a place. @param {TeamRow[]} list */
export function ranked(list) {
  list.sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name));
  list.forEach((t, i) => { t.place = i && list[i - 1].pts === t.pts ? list[i - 1].place : i + 1; });
  return list;
}
/** The meets scored as a team, every event together. */
export const TEAM_MEETS = ['tconf', 'tncaa', 'iconf', 'incaa', 'tstate', 'istate'];
/** How many a team has in an event good enough to be there, and how good: the first is the group's best, the next some way back. @param {RNG} rng @param {number} level @param {number} n */
const depth = (rng, level, n) => Array.from({ length: n }, (_, i) => level - i * 4 + rng.normal(0, 4.5));

/** Distance races and relays: by level. @param {RNG} rng @param {{ ev: number | string, sex: Sex, tier: Tier, teams: TeamIn[], g: AnyGrp, own: { ath: Entrant, given?: Partial<EvRow> | null, level?: number }[] | undefined, myTeam: string, relay: boolean, perTeam: number }} o
 * @param {{ keep?: import('./tfMeets.js').Kept[], seed: number, indoor: boolean, divKey: import('../sim/types.js').DivKey }} k */
function byLevel(rng, { ev, sex, tier, teams, g, own, myTeam, relay, perTeam }, { keep, ...set }) {
  /** @type {{ x: number, name: string, teamId: string, id: string | null }[]} */
  const all = [];
  for (const { team, level } of teams) {
    if (team.id === myTeam && own) { for (const o of own) all.push({ x: (o.level ?? level[g]) + luck(rng, relay), name: relay ? team.name : `${o.ath.first} ${o.ath.last}`, teamId: team.id, id: o.ath.id }); continue; }
    for (const x of depth(rng, level[g] - (relay ? 3 : 0), relay ? 1 : perTeam)) all.push({ x: x + luck(rng, relay), name: relay ? team.name : '', teamId: team.id, id: null });
  }
  all.sort((a, b) => b.x - a.x);
  const book = new NameBook();
  // (only those in the points are seen, so only they need a name)
  const out = all.map((r, i) => ({ place: i + 1, name: r.name || i > 7 ? r.name : fullName(pickName(rng, { sex, tier, book })), teamId: r.teamId, id: r.id, pts: 0, time: timeAt(ev, sex, r.x, tier) }));
  keepRace(keep, { ...set, ev, sex, tier, ran: out.map((r) => ({ time: r.time, name: r.name, team: teams.find((t) => t.team.id === r.teamId)?.team, ath: r.id ? own?.find((o) => o.ath.id === r.id)?.ath : undefined })) });
  return out;
}
/** @param {RNG} rng @param {{ teams: TeamIn[], g: AnyGrp, ev: number, own: { ath: Entrant, given?: Partial<EvRow> | null }[] | undefined, myTeam: string, tier: Tier, sex: Sex, indoor: boolean, state: string | null, divKey: import('../sim/types.js').DivKey, perTeam: number, keep?: import('./tfMeets.js').Kept[] }} o */
function byMark(rng, { teams, g, ev, own, myTeam, tier, sex, indoor, state, divKey, perTeam, keep }) {
  /** @type {{ level: number, team: Team }[]} */
  const want = [];
  for (const { team, level } of teams) if (team.id !== myTeam || !own) for (const x of depth(rng, level[g], perTeam)) want.push({ level: x, team });
  // (only the best of a big conference can score: the rest needn't be made)
  want.sort((a, b) => b.level - a.level);
  const book = new NameBook(), others = want.slice(0, 22).map((w) => entrant(rng, { sex, level: clamp(w.level, 10, 97), ev, tier, book, team: w.team }));
  const me = (own ?? []).map((o) => o.ath), entrants = [...me, ...others];
  /** @type {Record<number, any>} */
  const given = {};
  (own ?? []).forEach((o, i) => { if (o.given) given[i] = o.given; });
  /** @type {import('../sim/meetEvent.js').Setup} */
  const setup = { ev, divKey, indoor, state, entrants: entrants.map(asEntrant), seed: hashStr(`${rng.seed}:q`), given }, r = quickEvent(setup);
  keep?.push({ ev, setup, f: r, who: entrants });
  return /** @type {EvRow[]} */ (r.rows).filter((x) => x.place).map((x) => {
    const e = entrants[x.i], mineIt = x.i < me.length;
    return { place: Number(x.place), name: `${e.first} ${e.last}`, teamId: mineIt ? myTeam : e.team?.id ?? '', id: mineIt ? e.id : null, pts: 0,
      ...(x.mark != null ? { mark: x.mark } : { time: x.time }) };
  });
}
/** @param {number | string} ev in the order a results page reads: runs by distance, then the field, the multi and the relays */
export const evRank = (ev) => (typeof ev === 'string' ? 30000 : evMeters(ev) || 20000 + ev % 1000);
