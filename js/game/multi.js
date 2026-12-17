// Multiplayer: the uniforms players race in. Players in the same uniform run for the same team.
// (The races themselves are built in js/ui/quickMulti.js; the network is js/net.)

/** @typedef {{k:string, label:string, colors:[string, string], kitStyle:import('./career.js').KitStyle}} Kit */
/** @type {Kit[]} */
export const KITS = [
  { k: 'red', label: 'Red', colors: ['#e2231a', '#ffffff'], kitStyle: 'sash' },
  { k: 'blue', label: 'Blue', colors: ['#1f55c8', '#ffffff'], kitStyle: 'plain' },
  { k: 'green', label: 'Green', colors: ['#1d7a3a', '#f2d13a'], kitStyle: 'band' },
  { k: 'gold', label: 'Gold', colors: ['#f2b705', '#151515'], kitStyle: 'plain' },
  { k: 'purple', label: 'Purple', colors: ['#6a2c91', '#ffffff'], kitStyle: 'sash' },
  { k: 'black', label: 'Black', colors: ['#161616', '#e2231a'], kitStyle: 'plain' },
  { k: 'orange', label: 'Orange', colors: ['#f26a1b', '#151515'], kitStyle: 'band' },
  { k: 'sky', label: 'Sky', colors: ['#56b4e9', '#14315c'], kitStyle: 'plain' },
];
export const KIT_KEYS = KITS.map((k) => k.k);
/** @param {string|null|undefined} k */
export const kitOf = (k) => KITS.find((x) => x.k === k) ?? KITS[0];
// a team for a kit: generic club names, one per color
/** @param {string|null|undefined} k @param {import('./career.js').Tier} [tier] */
export const kitTeam = (k, tier) => {
  const K = kitOf(k);
  const name = `${K.label} ${tier === 'pro' ? 'Athletic' : 'Harriers'}`;
  return { id: 'k-' + K.k, name, short: K.label.slice(0, 3).toUpperCase(), colors: K.colors, kitStyle: K.kitStyle };
};
// the color of a player's name tag and ring: their kit's main color
/** @param {string|null|undefined} k */
export const tagColor = (k) => kitOf(k).colors[0];

// --- teams the host makes (online) -------------------------------------------------------
/** @typedef {import('../net/protocol.js').Team} HostTeam */
/** a team the host made, as the race knows teams @param {HostTeam} t */
export const hostTeam = (t) => ({ id: 't-' + t.id, name: t.name, short: t.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'TM',
  colors: [...t.c], kitStyle: t.st });
/** the ready-made teams the host can add: one per uniform @param {import('./career.js').Tier} [tier] */
export const teamPresets = (tier) => KITS.map((K) => ({ k: K.k, name: kitTeam(K.k, tier).name, c: /** @type {[string, string]} */ ([...K.colors]), st: K.kitStyle }));
/** a new id for a team, not one of these @param {{ id: string }[]} teams */
export function newTeamId(teams) {
  for (let i = 1; ; i++) if (!teams.some((t) => t.id === 't' + i)) return 't' + i;
}
/**
 * How short teams score when nobody fills them: on the top N of each, N being the smallest team
 * of two or more people (five at most, four for the pros), with the next two displacing. A team
 * smaller than N doesn't score. With no team of two, the usual scoring (and nobody scores).
 * @param {number[]} sizes people on each team @param {{ scorers: number, max: number }} base
 */
export function shortScoring(sizes, base) {
  const two = sizes.filter((n) => n >= 2);
  if (!two.length) return { ...base };
  const scorers = Math.min(base.scorers, ...two);
  return { scorers, max: Math.min(base.max, scorers + (base.max - base.scorers)) };
}
// the track's points for the first eight: a dual meet's 10, 8, 6, 5, 4, 3, 2, 1
export const TRACK_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
/**
 * The teams people raced for, best first: on the country the team scores (place, points, who
 * scored), on the track points for the first eight places. Each with its people and where they
 * finished. Teams with nobody in them aren't listed.
 * @param {{ runners: { isPlayer: boolean, teamId: string, place: number, time: number | null, pname?: string, ath: { first: string, last: string } }[],
 *   teams: Record<string, { name: string, colors: string[] }>, course: { track?: unknown },
 *   teamScores(): { teamId: string, score: number, place: number }[] }} race
 */
export function teamStandings(race) {
  const ids = [...new Set(race.runners.filter((r) => r.isPlayer).map((r) => r.teamId))];
  if (ids.length < 2) return [];
  const people = (/** @type {string} */ id) => race.runners.filter((r) => r.isPlayer && r.teamId === id)
    .sort((a, b) => (a.time == null ? 1e9 : a.place) - (b.time == null ? 1e9 : b.place));
  if (race.course.track) {
    const pts = (/** @type {string} */ id) => race.runners.reduce((s, r) => s + (r.teamId === id && r.time != null ? TRACK_POINTS[r.place - 1] ?? 0 : 0), 0);
    const rows = ids.map((id) => ({ teamId: id, team: race.teams[id], score: pts(id), best: people(id)[0]?.place || 1e9, people: people(id), place: 0, scored: true }));
    rows.sort((a, b) => b.score - a.score || a.best - b.best);
    rows.forEach((x, i) => (x.place = i + 1));
    return rows;
  }
  const sc = race.teamScores();
  const rows = ids.map((id) => {
    const s = sc.find((x) => x.teamId === id);
    return { teamId: id, team: race.teams[id], score: s?.score ?? 0, best: s?.place ?? 1e9, people: people(id), place: s?.place ?? 0, scored: !!s };
  });
  rows.sort((a, b) => (a.scored ? a.place : 1e9) - (b.scored ? b.place : 1e9) || (a.people[0]?.place ?? 1e9) - (b.people[0]?.place ?? 1e9));
  return rows;
}
