// Generating fields of teams and athletes for a meet.

import { RNG, clamp, hashStr } from '../util.js';
import { makeAthlete } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { pickStars } from '../sim/stars.js';
import { HS_TEAMS, COLLEGES, NATIONS, PRO_CLUBS } from '../data/names.js';
import { DIVISIONS } from '../data/courses.js';

export const BASE_LEVEL = { hs: 50, college: 69, pro: 84 };

export function teamFromTuple(t, idPrefix = 't') {
  return { id: idPrefix + t[1], name: t[0], short: t[1], colors: [t[2], t[3]] };
}

// `sex` limits the college pool to schools with a team of that sex.
export function teamPool(tier, region, sex) {
  if (tier === 'hs') {
    const regions = region && HS_TEAMS[region] ? [region] : Object.keys(HS_TEAMS);
    return regions.flatMap((r) => HS_TEAMS[r].map((t) => ({ ...teamFromTuple(t, 'h'), region: r })));
  }
  if (tier === 'college') return COLLEGES.filter((c) => !sex || c[sex === 'F' ? 5 : 4] > 0).map((c) => ({ ...teamFromTuple(c, 'c'), prestige: sex === 'F' ? c[5] : sex === 'M' ? c[4] : Math.max(c[4], c[5]), region: c[6], conf: c[7] }));
  return Object.entries(NATIONS).map(([k, n]) => ({ id: 'n' + k, name: n.name, short: k, colors: [n.colors[0], n.colors[2] === n.colors[0] ? n.colors[1] : n.colors[1]], nation: k }));
}

const NATION_STRENGTH = { KEN: 6, ETH: 6, UGA: 4, ERI: 2, USA: 0, GBR: -1, ESP: -2, FRA: -2, AUS: -3, JPN: -2, CAN: -4, NOR: -3, BRN: -1, IRL: -4 };

// Build a field. Returns { teams: {id: team}, entrants: [{ath, teamId}] }
// `only` restricts the pool to these team ids (a conference meet); `prefer` puts
// these first (a regional meet), then `near` (neighbouring regions), topping up from everyone else.
// Names in the field never repeat, and stay clear of `include` and `avoid` (runners who race
// alongside but are added later, as in a track or relay field).
// In a senior field a team can bring real runners (js/data/stars.js) who race `event` (a
// track event; null for cross country): they take the places of its best generated runners.
export function makeField(rng, { divKey, nTeams = 12, perTeam, level, region, include = [], exclude = [], clubs = false, strength = null, best = false, only = null, prefer = null, near = null, avoid = [], event = null, stars = true }) {
  const div = DIVISIONS[divKey];
  const tier = div.tier;
  const base = level ?? BASE_LEVEL[tier];
  perTeam = perTeam ?? (tier === 'pro' ? 6 : 7);
  const clubPool = () => PRO_CLUBS.map((t) => ({ ...teamFromTuple(t, 'p'), nation: 'USA' }));
  let pool = (clubs ? clubPool() : teamPool(tier, region, div.sex)).filter((t) => !exclude.includes(t.id));
  if (only) pool = (clubs ? clubPool() : teamPool(tier, null, div.sex)).filter((t) => only.includes(t.id) && !exclude.includes(t.id));
  else if (!clubs && pool.length < nTeams) pool = teamPool(tier, null, div.sex).filter((t) => !exclude.includes(t.id));
  rng.shuffle(pool);
  const rank = (t) => (prefer?.includes(t.id) ? 0 : near?.includes(t.id) ? 1 : 2);
  if (prefer || near) pool.sort((a, b) => rank(a) - rank(b));
  if (strength && best) pool.sort((a, b) => rank(a) - rank(b) || (strength[b.id] ?? -99) - (strength[a.id] ?? -99));
  const teams = {}, entrants = [];
  const book = new NameBook([...include.flatMap((inc) => inc.athletes || inc.legs || []), ...avoid]);
  for (const t of pool.slice(0, nTeams)) {
    teams[t.id] = t;
    const tStrength = strength && strength[t.id] != null ? strength[t.id] + rng.normal(0, 1) : clubs ? rng.normal(-1, 2) : tier === 'pro' ? (NATION_STRENGTH[t.nation] ?? -3) + rng.normal(0, 1.5) : tier === 'college' ? (t.prestige - 75) * 0.12 + rng.normal(0, 1.8) : rng.normal(0, 3.5);
    const from = entrants.length;
    for (let k = 0; k < perTeam; k++) {
      const depth = -k * (tier === 'pro' ? 1.1 : tier === 'college' ? 0.9 : 1.15);
      const lvl = clamp(base + tStrength + depth + rng.normal(0, tier === 'college' ? 2 : 2.6), 25, 97);
      const nation = tier === 'pro' ? t.nation : null;
      const ath = makeAthlete(rng, { sex: div.sex, level: lvl, spread: 6, nation, age: tier === 'hs' ? rng.int(14, 18) : tier === 'college' ? rng.int(18, 22) : rng.int(21, 33), region: t.region || region, tier, book });
      entrants.push({ ath, teamId: t.id });
    }
    if (tier === 'pro' && stars) {
      // its own draw, from the team's names, so the rest of the field is as it was
      const seed = hashStr(`${t.id}|${event ?? 'xc'}|${entrants.slice(from).map((e) => e.ath.last).join(',')}`);
      pickStars(t, div.sex, event, Math.min(2, perTeam), seed, book).forEach((ath, k) => { book.add(ath.first, ath.last); entrants[from + k].ath = ath; });
    }
  }
  for (const inc of include) { teams[inc.team.id] = inc.team; for (const ath of inc.athletes) entrants.push({ ath, teamId: inc.team.id, ...(inc.extra?.[ath.id] || {}) }); }
  return { teams, entrants };
}

export function scoringFor(tier) { return tier === 'pro' ? { scorers: 4, max: 6 } : { scorers: 5, max: 7 }; }
