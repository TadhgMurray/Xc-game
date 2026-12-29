// A coach's sprints, hurdles, jumps and throws, to be watched one after another at the meet: what there is to see and when, the heats your
// athletes are in, and who is in them. The meet has been worked out by then (tfCoach.js runMeet): what is seen is how that went.
import { hashStr, RNG } from '../util.js';
import { courseById, eventName } from '../data/courses.js';
import { isField, isMulti, kindOf } from '../data/events.js';
import { makeAthlete } from '../sim/athlete.js';
import { FieldEvent, multiResult, partsOf, partSetup, quickEvent } from '../sim/meetEvent.js';
import { RaceShow, RelayShow } from '../sim/raceShow.js';
import { inSections } from './tfShown.js';
import { RELAYS } from '../sim/relay.js';
import { roomFor, SprintShow } from '../sim/sprintShow.js';
import { startOf } from './meetClock.js';
import { venueCourse } from './track.js';
import { byId, divKey } from './tfCoach.js';

/** @typedef {import('./tfCoach.js').TfTeam} TfTeam */
/** @typedef {import('./tfCoach.js').Row} Row */
/** @typedef {import('./career.js').Meet} Meet */
/** @typedef {import('./tfMeets.js').Kept} Kept */
/** @typedef {import('../sim/meetEvent.js').Row} EvRow */
/** @typedef {import('../sim/types.js').Athlete} Athlete */
/** @typedef {import('../sim/types.js').Team} Team */
/** @typedef {import('../sim/types.js').Course} Course */
/** legs: a relay's four @typedef {{ ath: Athlete, team: Team, own: boolean, legs?: Athlete[] }} Seen */
/** rows: how yours did; kept: none for one that can't be watched @typedef {{ ev: number | string, at: number, rows: Row[], out: string[], kept: Kept | null }} Item */
/** @typedef {{ name: string, last: boolean, rows: EvRow[], wind: number | undefined }} Heat */

/** How it is watched: in lanes from the blocks (ui/sprintWatch.js), from the infield (ui/fieldWatch.js), a multi's parts one after another, or as any other race is. @param {number | string} ev @returns {'lanes' | 'field' | 'multi' | 'race'} */
export function seenAs(ev) {
  if (isMulti(ev)) return 'multi';
  if (isField(ev)) return 'field';
  const k = kindOf(ev);
  return ev === '4x100' || k === 'sprint' || k === 'hurdles' ? 'lanes' : 'race';
}

/** The meet's events that yours were in, by the clock. @param {TfTeam} d @param {Meet} meet @param {Kept[]} kept @param {Row[]} rows @param {Record<string, string[]>} entries @returns {Item[]} */
export function program(d, meet, kept, rows, entries) {
  return Object.entries(entries).filter(([, ids]) => ids.length).map(([key, ids]) => {
    const ev = isNaN(Number(key)) ? key : Number(key), own = rows.filter((r) => String(r.ev) === key).sort((a, b) => a.place - b.place);
    return { ev, at: startOf(meet, d.tier, ev), rows: own, out: own.length && typeof ev === 'string' ? [] : ids.filter((id) => !own.some((r) => r.id === id)), kept: kept.find((k) => k.ev === ev && toSee(d, k)) ?? null };
  }).sort((a, b) => a.at - b.at);
}
/** Is there anything of yours to see? @param {TfTeam} d @param {Kept} k */
export const toSee = (d, k) => seenAs(k.ev) === 'field' || seenAs(k.ev) === 'multi' || heatsOf(k, peopleIn(d, k)).length > 0;
/** the course it is on @param {Meet} meet @returns {Course} */
export function groundOf(meet) { const c = venueCourse(meet); return /** @type {Course} */ (c.track && !!c.indoor === !!meet.indoor ? c : courseById(meet.indoor ? 'armory' : 'hayward')); }

const PLAIN = ['#2f6fb3', '#c8452e', '#3b8a4e', '#6b4fa0', '#d9a21b', '#23344f'];
/** Everyone in it, with all a picture asks of them. @param {TfTeam} d @param {Kept} k @returns {Seen[]} */
export function peopleIn(d, k) {
  return k.who.map((x, i) => {
    const own = !!byId(d, x.id.split('+')[0]), plain = makeAthlete(new RNG(hashStr(`${x.id}:${x.last}`)), { sex: x.sex, level: 65 });
    const team = own ? d.team : x.team ?? /** @type {Team} */ (/** @type {unknown} */ ({ id: `u${i}`, name: 'Unattached', short: 'UNA', colors: [PLAIN[i % PLAIN.length], '#ffffff'] }));
    const ath = /** @type {Athlete} */ (/** @type {unknown} */ ({ ...plain, id: x.id, first: x.first, last: x.last, sex: x.sex }));
    return { ath, team: /** @type {Team} */ (team), own, ...(typeof k.ev === 'string' ? { legs: fourOf(d, x, ath) } : {}) };
  });
}
/** A relay's four: yours as you had them, another team's from who leads it off. @param {TfTeam} d @param {import('./tfMeets.js').Entrant} x @param {Athlete} ath @returns {Athlete[]} */
function fourOf(d, x, ath) {
  const own = x.id.split('+').flatMap((id) => byId(d, id) ?? []), rng = new RNG(hashStr(`${x.id}:four`));
  return Array.from({ length: 4 }, (_, k) => {
    const o = own[k], p = o ? makeAthlete(new RNG(hashStr(`${o.id}:${o.last}`)), { sex: x.sex, level: 65 }) : makeAthlete(rng, { sex: x.sex, level: 65, tier: d.tier });
    if (o) return /** @type {Athlete} */ (/** @type {unknown} */ ({ ...p, id: o.id, first: o.first, last: o.last, sex: x.sex }));
    return k ? p : ath;
  });
}
/** A multi's parts as events of their own, in order: each to be watched like any other. @param {Kept} k @returns {Kept[]} */
export function partsToSee(k) {
  return partsOf(k.setup).map((ev, p) => {
    const setup = partSetup(k.setup, p), f = quickEvent(setup);
    return { ev, setup, who: k.who, f: seenAs(ev) === 'race' ? { ...f, rounds: [{ name: 'Final', groups: inSections(f.rows, ev, !!setup.indoor, setup.seed) }] } : f };
  });
}
/** How a multi stands after its first parts. @param {Kept} k @param {Kept[]} parts @returns {EvRow[]} */
export const standing = (k, parts) => multiResult(k.setup, parts.map((x) => x.f)).rows;
/** The heats yours ran in, in order. @param {Kept} k @param {Seen[]} who @returns {Heat[]} */
export function heatsOf(k, who) {
  const R = k.f.rounds;
  return R.flatMap(({ name, groups }, i) => groups.flatMap((g, j) => {
    if (!g.rows.some((r) => who[r.i].own && r.time != null)) return [];
    const last = i === R.length - 1, many = groups.length > 1, one = last && many ? 'Section' : name.replace(/s$/, '');
    return [{ name: many ? `${one} ${j + 1} of ${groups.length}` : one, last, rows: g.rows, wind: g.wind }];
  }));
}
/** A heat to be watched. @param {TfTeam} d @param {Meet} meet @param {Kept} k @param {Seen[]} who @param {Heat} heat */
export function raceOf(d, meet, k, who, heat) {
  const inn = heat.rows.filter((r) => r.time != null), at = [...inn].sort((a, b) => (a.lane ?? 0) - (b.lane ?? 0)), base = groundOf(meet), first = Math.min(...at.map((r) => r.lane ?? 1)), n = Math.max(...at.map((r) => r.lane ?? 1));
  // (a runner given back their mark has no lane of their own: then everyone moves up)
  const clash = new Set(at.map((r) => r.lane)).size < at.length || first < 1, course = roomFor(base, clash ? at.length : n), relay = k.ev === '4x100';
  const race = new SprintShow({ course, ev: /** @type {import('../sim/sprintSpec.js').SprintEvent} */ (k.ev), divKey: divKey(d), teams: Object.fromEntries(who.map((w) => [w.team.id, w.team])), seed: (k.setup.seed + hashStr(heat.name)) >>> 0, meetName: meet.name, round: heat.name, wind: heat.wind,
    entrants: inn.map((r) => ({ ath: who[r.i].ath, teamId: who[r.i].team.id, lane: clash ? at.indexOf(r) : (r.lane ?? 1) - 1, worth: Number(r.time), time: Number(r.time), ...(relay ? { ath: who[r.i].legs?.[0] ?? who[r.i].ath, legs: (who[r.i].legs ?? []).map((ath) => ({ ath, worth: (Number(r.time) + 2.35) / 4 })) } : {}) })) });
  race.ids = inn.map((r) => r.i);
  return race;
}
/** A distance race or a longer relay to be watched. @param {TfTeam} d @param {Meet} meet @param {Kept} k @param {Seen[]} who @param {Heat} heat @returns {RaceShow | RelayShow} */
export function longRaceOf(d, meet, k, who, heat) {
  const inn = heat.rows.filter((r) => r.time != null), relay = typeof k.ev === 'string' ? k.ev : null, times = inn.map((r) => Number(r.time)), g = new RNG(k.setup.seed), at = g.shuffle(inn.map((_, i) => i));
  const cfg = { course: groundOf(meet), divKey: divKey(d), distance: relay ? RELAYS[relay].legs.reduce((a, b) => a + b, 0) : Number(k.ev), teams: Object.fromEntries(who.map((w) => [w.team.id, w.team])), seed: (k.setup.seed + hashStr(heat.name)) >>> 0,
    meetName: `${meet.name}, ${labelOf(k.ev)}${heat.name === 'Final' ? '' : `, ${heat.name.toLowerCase()}`}`, entrants: at.map((i) => { const w = who[inn[i].i]; return { ath: w.legs?.[0] ?? w.ath, teamId: w.team.id, ...(relay ? { legs: w.legs } : {}) }; }), ...(relay ? { relay } : {}) };
  const race = relay ? new RelayShow(cfg, at.map((i) => times[i])) : new RaceShow(cfg, at.map((i) => times[i]));
  race.ids = at.map((i) => inn[i].i);
  return race;
}
/** The jump or throw from its first try, to go as it went. @param {Kept} k */
export const againOf = (k) => new FieldEvent(k.setup);
/** @param {number | string} ev */
export const labelOf = (ev) => (typeof ev === 'number' ? eventName(ev) : ev.replace('x', '×').replace('dmr', 'Distance medley').replace('smr', 'Sprint medley'));
