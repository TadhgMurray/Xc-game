// Generating fields of teams and athletes for a meet.

import { clamp, hashStr } from '../util.js';
import { makeAthlete } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { pickStars } from '../sim/stars.js';
import { HS_TEAMS, COLLEGES, SMALL_COLLEGES, NATIONS, PRO_CLUBS, ENGLISH_CLUBS, EUROPE, EUROPE_ONLY } from '../data/names.js';
import { DIVISIONS } from '../data/courses.js';

/**
 * @typedef {import('./career.js').Team} Team
 * @typedef {import('../sim/types.js').Athlete} Athlete a generated runner (career code adds its own fields to its own)
 * @typedef {import('./career.js').Tier} Tier
 * @typedef {import('./career.js').Sex} Sex
 * @typedef {import('../util.js').RNG} RNG
 * @typedef {import('../sim/types.js').Entrant} Entrant
 * @typedef {Partial<Pick<Entrant, 'freshness'|'dayForm'|'packLeader'>>} Extra a runner's own race day
 * @typedef {{team:Team, athletes?:Athlete[], legs?:Athlete[], extra?:Partial<Record<string, Extra>>}} Included
 */

export const BASE_LEVEL = { hs: 50, college: 69, pro: 84 };
const DIVS = /** @type {Record<string, {sex:Sex, tier:Tier}>} */ (DIVISIONS);
/** @type {Record<string, (string|number)[][]>} */
const HS = HS_TEAMS;

/**
 * @param {(string|number)[]} t a [name, short, color, color, ...] row from names.js @param {string} [idPrefix]
 * @returns {Team}
 */
export function teamFromTuple(t, idPrefix = 't') {
  return { id: idPrefix + t[1], name: String(t[0]), short: String(t[1]), colors: [String(t[2]), String(t[3])] };
}

// `sex` limits the college pool to schools with a team of that sex, and `div` to a division (Division I
// unless told; null: every division).
/** @param {Tier} tier @param {string|null} [region] @param {Sex|null} [sex] @param {string|null} [div] @returns {Team[]} */
export function teamPool(tier, region, sex, div = 'D1') {
  if (tier === 'hs') {
    const regions = region && Object.hasOwn(HS, region) ? [region] : Object.keys(HS);
    return regions.flatMap((r) => HS[r].map((t) => ({ ...teamFromTuple(t, 'h'), region: r })));
  }
  if (tier === 'pro') {
    return Object.entries(NATIONS)
      .map(([k, n]) => ({ id: 'n' + k, name: n.name, short: k, colors: n.colors.slice(0, 2), nation: k }));
  }
  const pr = { M: 4, F: 5 };
  const rows = /** @type {(string|number)[][]} */ (div === 'D1' ? COLLEGES : [...COLLEGES, ...SMALL_COLLEGES]);
  return rows.filter((c) => (!sex || Number(c[pr[sex]]) > 0) && (!div || (c[8] ?? 'D1') === div)).map((c) => ({
    ...teamFromTuple(c, 'c'), prestige: sex ? Number(c[pr[sex]]) : Math.max(Number(c[4]), Number(c[5])),
    region: String(c[6]), conf: String(c[7]),
  }));
}

/** A race whose teams come from one place (`from` on the meet): Europe's countries, or England's clubs.
 * @type {Record<'europe' | 'england', () => Team[]>} */
const FROM = {
  europe: () => EUROPE.map((k) => ({ k, n: /** @type {Record<string, {name:string, colors:string[]}>} */ ({ ...NATIONS, ...EUROPE_ONLY })[k] }))
    .map(({ k, n }) => ({ id: 'n' + k, name: n.name, short: k, colors: n.colors.slice(0, 2), nation: k })),
  england: () => ENGLISH_CLUBS.map((t) => ({ ...teamFromTuple(t, 'e'), nation: 'GBR', kitStyle: t[4] })),
};

/** Runs alone: no team, no score. @type {Team} */
export const UNATTACHED = { id: 'open', name: 'Unattached', short: 'UNA', colors: ['#6b7280', '#e5e7eb'], kitStyle: 'band' };

/** @type {Record<string, number>} */
const NATION_STRENGTH = {
  KEN: 6, ETH: 6, UGA: 4, ERI: 2, USA: 0, GBR: -1, ESP: -2,
  FRA: -2, AUS: -3, JPN: -2, CAN: -4, NOR: -3, BRN: -1, IRL: -4, BEL: -2, ITA: -3, POR: -3, SWE: -3, NED: -3,
};
// per tier: how fast a team's depth falls away, the spread of levels, and the ages
const TIER = {
  hs: { depth: 1.15, sd: 2.6, age: [14, 18] },
  college: { depth: 0.9, sd: 2, age: [18, 22] },
  pro: { depth: 1.1, sd: 2.6, age: [21, 33] },
};

// A generated team's strength: the season's strengths if given, else by the kind of team.
/**
 * @param {RNG} rng @param {Team} t @param {Tier} tier @param {boolean} clubs
 * @param {Partial<Record<string, number>>|null} strength
 */
function teamStrength(rng, t, tier, clubs, strength) {
  const s = strength?.[t.id];
  if (s != null) return s + rng.normal(0, 1);
  if (clubs) return rng.normal(-1, 2);
  if (tier === 'pro') return (NATION_STRENGTH[t.nation ?? ''] ?? -3) + rng.normal(0, 1.5);
  if (tier === 'college') return ((t.prestige ?? 0) - 75) * 0.12 + rng.normal(0, 1.8);
  return rng.normal(0, 3.5);
}

/**
 * @typedef {object} FieldOpts
 * @property {import('../sim/types.js').DivKey} divKey
 * @property {number} [nTeams]
 * @property {number} [perTeam]
 * @property {number} [level]
 * @property {string|null} [region]
 * @property {Included[]} [include] teams that are in the field already (yours)
 * @property {string[]} [exclude]
 * @property {{n:number, up:number, sd:number, areas?:string[]}} [solo] runners who come alone (career.js Meet)
 * @property {boolean} [clubs] senior clubs rather than nations
 * @property {'europe' | 'england'} [from] the teams of one place only
 * @property {number} [wide] how much further apart its runners are than usual: a stronger front, and a weaker back
 * @property {number} [floor] how low a runner's level can be, for a JV race (25 unless told)
 * @property {Partial<Record<string, number>>|null} [strength] team strengths for the season
 * @property {boolean} [best] the strongest teams
 * @property {string[]|null} [only] these teams only (a conference meet)
 * @property {string[]|null} [prefer] these first (a regional meet), then `near`, then everyone else
 * @property {string[]|null} [near]
 * @property {Team[]|null} [teams] exactly these teams, in this order (coach mode's high-school league)
 * @property {Team[]|null} [pool] the teams to draw from (a real state's schools)
 * @property {Athlete[]} [avoid] runners who race alongside but are added later (a track or relay field)
 * @property {number|null} [event] a track event; null for cross country
 * @property {boolean} [stars]
 * @property {string|null} [div] a college field's division (Division I unless told)
 * @property {Team[]|null} [cols] a college field's teams, all there are to draw from (programs.js fieldTeams; none: names.js's own)
 * @property {number} [among] a college field drawn from this many of the strongest left (by `strength`), whichever are preferred first
 */
// Build a field. Names in the field never repeat, and stay clear of `include` and `avoid`.
// In a senior field a team can bring real runners (js/data/stars.js) who race `event`: they take
// the places of its best generated runners.
/** @param {RNG} rng @param {FieldOpts} o @returns {{teams:Record<string, Team>, entrants:Entrant[]}} */
export function makeField(rng, o) {
  const { include = [] } = o;
  const div = DIVS[o.divKey], tier = div.tier;
  const base = o.level ?? BASE_LEVEL[tier];
  const perTeam = o.perTeam ?? (tier === 'pro' ? 6 : 7);
  /** @type {Record<string, Team>} */
  const teams = {};
  /** @type {Entrant[]} */
  const entrants = [];
  const book = new NameBook([...include.flatMap((inc) => inc.athletes ?? inc.legs ?? []), ...(o.avoid ?? [])]);
  for (const t of fieldPool(rng, o, div)) {
    teams[t.id] = t;
    for (const ath of teamRunners(rng, t, { o, div, base, perTeam, book })) {
      const alone = o.clubs && ath.star; // (a real runner in a race for clubs: unattached)
      if (alone) teams[UNATTACHED.id] = UNATTACHED;
      entrants.push({ ath, teamId: alone ? UNATTACHED.id : t.id });
    }
  }
  for (const e of soloRunners(rng, { o, div, base, perTeam, book }, teams)) entrants.push(e);
  for (const inc of include) {
    teams[inc.team.id] = inc.team;
    for (const ath of inc.athletes ?? []) entrants.push({ ath, teamId: inc.team.id, ...inc.extra?.[ath.id] });
  }
  return { teams, entrants };
}

/**
 * @typedef {{o:FieldOpts, div:{sex:Sex, tier:Tier}, base:number, perTeam:number,
 *   book:import('../sim/naming.js').NameBook}} Gen
 */
// A generated team's runners, best first.
/** @param {RNG} rng @param {Team} t @param {Gen} g @returns {Athlete[]} */
function teamRunners(rng, t, { o, div, base, perTeam, book }) {
  const tier = div.tier, T = TIER[tier];
  const tStrength = teamStrength(rng, t, tier, o.clubs ?? false, o.strength ?? null);
  /** @type {Athlete[]} */
  const out = [];
  for (let k = 0; k < perTeam; k++) {
    const level = clamp(base + (tStrength - k * T.depth + rng.normal(0, T.sd)) * (o.wide ?? 1), o.floor ?? 25, 97);
    const nation = tier === 'pro' ? t.nation : null, age = rng.int(T.age[0], T.age[1]);
    const region = t.region ?? o.region;
    const ath = makeAthlete(rng, { sex: div.sex, level, spread: 6, nation, age, region, tier, book, ...(o.floor == null ? {} : { min: o.floor }) });
    out.push(ath);
  }
  if (tier !== 'pro' || o.stars === false || (o.clubs && o.only)) return out; // (`only`: a rival's own clubmates)
  // its own draw, from the team's names, so the rest of the field is as it was
  const seed = hashStr(`${t.id}|${o.event ?? 'xc'}|${out.map((a) => a.last).join(',')}`);
  for (const [k, star] of pickStars(t, div.sex, o.event ?? null, Math.min(2, perTeam), seed, book).entries()) {
    book.add(star.first, star.last);
    out[k] = star;
  }
  return out;
}

// Runners who come alone, from schools that have no team there. Where there are more of them than schools, some share one.
/** @param {RNG} rng @param {Gen} g @param {Record<string, Team>} teams added to @returns {Entrant[]} */
function soloRunners(rng, { o, div, base, book }, teams) {
  const S = o.solo;
  if (!S || S.n <= 0) return [];
  const own = new Set([...Object.keys(teams), ...(o.exclude ?? [])]), from = div.tier === 'college' && o.cols ? o.cols : (S.areas ?? [null]).flatMap((r) => teamPool(div.tier, r, div.sex, 'D1'));
  const pool = rng.shuffle(from.filter((t) => !own.has(t.id))), T = TIER[div.tier];
  return Array.from({ length: pool.length ? S.n : 0 }, (_, i) => {
    const t = pool[i % pool.length];
    teams[t.id] = t;
    return { teamId: t.id, ath: makeAthlete(rng, { sex: div.sex, level: clamp(base + rng.normal(S.up, S.sd), 25, 97), spread: 6, nation: null, age: rng.int(T.age[0], T.age[1]), region: t.region, tier: div.tier, book }) };
  });
}

// The teams in a field, in order: from the region (or everyone, if that's too few), the
// conference, or the clubs; those preferred, near, or strongest first.
/** @param {RNG} rng @param {FieldOpts} o @param {{sex:Sex, tier:Tier}} div */
function fieldPool(rng, o, div) {
  const { nTeams = 12, exclude = [], clubs = false, strength = null, only } = o;
  if (o.teams) return o.teams.filter((t) => !exclude.includes(t.id)).slice(0, nTeams);
  if (o.from) return rng.shuffle(FROM[o.from]().filter((t) => !exclude.includes(t.id))).slice(0, nTeams);
  const cols = div.tier === 'college' && !clubs ? o.cols : null;
  /** @param {string|null|undefined} r */
  const all = (r) => (clubs
    ? PRO_CLUBS.map((t) => ({ ...teamFromTuple(t, 'p'), nation: 'USA' }))
    : cols ?? teamPool(div.tier, r, div.sex, only ? null : o.div ?? 'D1')).filter((t) => !exclude.includes(t.id));
  let pool = only ? all(null).filter((t) => only.includes(t.id)) : o.pool?.filter((t) => !exclude.includes(t.id)) ?? all(o.region);
  if (!only && !o.pool && !clubs && pool.length < nTeams) pool = all(null);
  rng.shuffle(pool);
  const first = new Set(o.prefer), then = new Set(o.near);
  /** @param {Team} t */
  const rank = (t) => {
    if (first.has(t.id)) return 0;
    return then.has(t.id) ? 1 : 2;
  };
  if (o.among && strength && pool.length > o.among) { // (the draw's order kept)
    const top = new Set([...pool].sort((a, b) => rank(a) - rank(b) || (strength[b.id] ?? -99) - (strength[a.id] ?? -99)).slice(0, o.among));
    pool = pool.filter((t) => top.has(t));
  }
  if (o.prefer || o.near) pool.sort((a, b) => rank(a) - rank(b));
  if (strength && o.best) pool.sort((a, b) => rank(a) - rank(b) || (strength[b.id] ?? -99) - (strength[a.id] ?? -99));
  return pool.slice(0, nTeams);
}

/** @param {Tier} tier */
export function scoringFor(tier) { return tier === 'pro' ? { scorers: 4, max: 6 } : { scorers: 5, max: 7 }; }
