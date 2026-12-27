// Career mode: relays at the indoor meets that run them (the high school state indoor meet
// and New Balance Nationals Indoor, the college conference meet and the NCAA Indoor
// Championships). A meet's `relays` lists what it holds. Your coach picks the school's
// best four for each relay from you and your teammates and sets the order; if you're in
// it you run your leg after your own events, and the other three legs are your teammates
// (run by the AI). The result goes in your history and the season summary, with the
// team's time and your split, but not in your PRs, qualifying or recruiting points.
//
// The legs follow how coaches order them: in a 4×800 the second-best leads off and the best
// anchors; in the distance medley (1200, 400, 800, 1600) the best miler anchors, the
// fastest of the rest runs the 400, the better 800 runner of the last two the 800, and the
// other the 1200.


import { RNG, clamp, ordinal, fmtTime } from '../util.js';
import { RELAYS, relayField, RelayRace, relayTeamCount, relayShort, relayName, specialize as relaySpecialize, relaySlot } from '../sim/relay.js';
import { eventFit } from '../sim/trackEvents.js';
import { BASE_LEVEL } from './fields.js';
import { fullName } from '../sim/athlete.js';

/**
 * @typedef {import('./career.js').Career} Career
 * @typedef {import('./career.js').Athlete} Athlete
 * @typedef {import('./career.js').Meet} Meet
 * @typedef {import('./career.js').Team} Team
 * @typedef {{key:string, leg:number, mates:string[]}} RelayPick a relay at a meet: which, your leg, the four in order
 * @typedef {{tier:import('./career.js').Tier, team:Team, ath:Athlete, mates?:Athlete[]}} RelaySquad
 *   a career, or what stands in for one
 */
/** @type {Record<string, {legs:number[]}>} */
const RL = RELAYS;

export { relayShort, relayName };
/** @param {unknown} k @returns {k is string} */
export const isRelayKey = (k) => typeof k === 'string' && Object.hasOwn(RL, k);
/** the meters of your leg (the first leg's, before the four are picked) @param {string} key @param {RelayPick | null} [p] */
export const relayLegMeters = (key, p) => RL[key].legs[p?.key === key ? p.leg : 0];

const LEG_ORDER = [1, 3, 2, 0]; // a 4×800: the second-best leads off, the best anchors
/** @param {Athlete} a */
const speed = (a) => (a.a.spd + a.a.kck) / 2;

// The school's four for a relay, in leg order, from everyone fit to race.
/** @template {Athlete} A @param {A[]} pool @param {string} key @returns {A[]|null} */
export function relayOrder(pool, key) {
  const lead = key === '4x800' ? 800 : 1500;
  const four = [...pool].sort((x, y) => eventFit(y, lead) - eventFit(x, lead)).slice(0, 4);
  if (four.length < 4) return null;
  if (key !== 'dmr') return LEG_ORDER.map((i) => four[i]);
  const rest = [...four];
  /** @param {(a:A) => number} f the best of the rest at it, taken out */
  const take = (f) => rest.splice(rest.indexOf(rest.reduce((b, a) => (f(a) > f(b) ? a : b))), 1)[0];
  const anchor = take((a) => eventFit(a, 1500));
  const q = take(speed);
  const e8 = take((a) => eventFit(a, 800));
  return [rest[0], q, e8, anchor];
}

// Are you on a relay at this meet, and on which leg? One relay a meet: the one your event
// suits (the 4×800 for an 800 or 1000 runner, the DMR for everyone else), if you're picked.
/** @param {Career} c @param {Meet|null|undefined} meet @param {number} mainEv @returns {RelayPick|null} */
export function pickRelay(c, meet, mainEv) {
  const relays = meet?.relays ?? [];
  if (!relays.length || c.tier === 'pro') return null;
  const pool = [c.ath, ...c.mates.filter((m) => !(m.injury > 0) && Object.hasOwn(m, 'a'))];
  const pref = mainEv <= 1000 ? ['4x800', 'dmr'] : ['dmr', '4x800'];
  for (const key of pref.filter((k) => relays.includes(k))) {
    const order = relayOrder(pool, key);
    const leg = order ? order.findIndex((a) => a.id === c.ath.id) : -1;
    if (order && leg >= 0) return { key, leg, mates: order.map((a) => a.id) };
  }
  return null;
}
/** @param {RelayPick|null|undefined} p */
export const relayLine = (p) => (p ? `the ${RL[p.key].legs[p.leg]} m leg of the ${relayShort(p.key)}` : '');

/** @template T @param {T} a @returns {T} */
const clone = (a) => JSON.parse(JSON.stringify(a));

/**
 * @typedef {{course:import('../sim/types.js').Course, divKey:import('../sim/types.js').DivKey, seed:number, form?:number,
 *   pool?: Partial<import('./fields.js').FieldOpts> | null, asIs?:string[]|null, players?:string[],
 *   forecast?:import('../sim/types.js').Forecast}} RelayOpts
 */
// The relay race: your school (you on your leg, three teammates) against the meet's teams.
// `form`: your race-day form on top of fresh legs (freshness, the day, a race earlier at the
// meet, racing hurt), as a fraction of speed.
// A team career (teamCareer.js) runs its friends on their legs as they are (`asIs`: their ids),
// with nobody at the controls (`players`).
/** @param {RelaySquad} c @param {Meet} meet @param {RelayPick} pick @param {RelayOpts} o */
export function buildCareerRelay(c, meet, pick, { course, divKey, seed, pool = null, form = 0, asIs = null, players = [c.ath.id], forecast }) {
  const R = RL[pick.key], rng = new RNG(seed);
  const tier = c.tier, team = c.team;
  const byId = new Map([c.ath, ...(c.mates ?? [])].map((a) => [a.id, a]));
  const legs = R.legs.map((d, k) => {
    const a = clone(byId.get(pick.mates[k]) ?? c.ath);
    if (k !== pick.leg && !asIs?.includes(pick.mates[k])) return relaySpecialize(a, d, rng);
    // you, as you are (as in a quick-race relay: a 400 leg leans on speed, not the engine)
    if (d > 400) { relaySpecialize(a, d, rng); return a; }
    a.a.end = clamp(a.a.end - 10, 20, 99); a.a.spd = clamp(a.a.spd + 3, 20, 99); a.a.kck = clamp(a.a.kck + 3, 20, 99);
    return Object.assign(a, { relayLeg: d });
  });
  const n = meet.relayN ?? relayTeamCount(pick.key, 'champ', course);
  const level = BASE_LEVEL[tier] + (meet.relayLvl ?? 3);
  const f = relayField(rng, { divKey, relay: pick.key, nTeams: Math.max(2, n - 1), level, pool: { ...pool, exclude: [team.id] }, include: [{ team, legs }] });
  const race = new RelayRace({
    course, divKey, distance: R.legs.reduce((x, y) => x + y, 0), entrants: f.entrants, teams: f.teams, relay: pick.key,
    playerIds: players, meetName: meet.name, raceDay: true, seed, forecast,
  });
  // your race-day form on your leg
  const P = race.runners.find((r) => r.teamId === team.id);
  const L = P ? relaySlot(P).legs.at(pick.leg) : undefined;
  if (P && L && form) {
    L.ph.cs *= 1 + form; L.ph.vmax *= 1 + form;
    if (pick.leg === 0) race.takeLeg(P, 0);
  }
  return race;
}

/** @param {number} t */
const fmt = (t) => (t < 60 ? t.toFixed(2) : fmtTime(t, 2));
/** @param {number|null} rank your split's, among the leg's */
function rankText(rank) {
  if (rank === 1) return ', the fastest split on that leg';
  return rank ? `, ${ordinal(rank)} fastest` : '';
}
// What the relay meant, for the history and the meet summary.
/** @param {Career} c @param {RelayRace} race @param {RelayPick} pick */
export function relayRecord(c, race, pick) {
  const P = race.runners.find((r) => r.teamId === c.team.id), res = race.results();
  if (!P?.time) return { place: null, lines: [] };
  const mine = race.legSplits(P)[pick.leg];
  /** @type {number[]} */
  const ranks = res.map(({ r }) => race.legSplits(r)[pick.leg]).filter((t) => t != null).sort((a, b) => a - b);
  const rank = mine != null ? ranks.indexOf(mine) + 1 : null;
  const R = RL[pick.key], d = R.legs[pick.leg];
  const split = mine != null ? fmt(mine) : '—';
  const head = `${relayShort(pick.key)}, ${c.team.name} ${ordinal(P.place)} in ${fmt(P.time)}.`;
  const lines = [`${head} Your leg ${split}${rankText(rank)}.`];
  const names = relaySlot(P).legs.map((x, k) => (k === pick.leg ? 'you' : fullName(x.ath)));
  lines.push(`The team: ${names.map((nm, k) => `${nm} (${R.legs[k]})`).join(', ')}.`);
  const win = res[0]?.r.time ?? null;
  return { place: P.place, time: P.time, split: mine, rank, of: res.length, win, legDist: d, lines };
}
