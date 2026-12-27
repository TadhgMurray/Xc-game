// A sprint, a hurdles race or a 4x100 as a meet runs it: who is in it, the heats, who goes on, the lane draw and the final. You run your own
// heat (sim/sprintRace.js) and the others are run without you by the same rules. What comes out is a finished event as every other is
// (docs/events-plan.md, part 4), for the records and the results. Nothing here draws or reads the screen.

import { DIVISIONS } from '../data/courses.js';
import { ovalOf } from '../data/oval.js';
import { hasWind } from '../data/events.js';
import { makeEventAthlete } from '../sim/eventRatings.js';
import { sprintAbility } from '../sim/meetEvent.js';
import { NameBook } from '../sim/naming.js';
import { SprintRace, runSprintOut, sprintTrack } from '../sim/sprintRace.js';
import { relayTime, worthOf } from '../sim/sprintSpec.js';
import { RNG, clamp } from '../util.js';
import { makeField } from './fields.js';

/** @typedef {import('../sim/types.js').Athlete} Athlete */
/** @typedef {import('../sim/types.js').Team} Team */
/** @typedef {import('../sim/types.js').DivKey} DivKey */
/** @typedef {import('../sim/meetEvent.js').Row} Row */
/** @typedef {import('../sim/meetEvent.js').Round} Round */
/** @typedef {import('../sim/meetEvent.js').Finished} Finished */
/** @typedef {import('../sim/sprintSpec.js').SprintEvent} SprintEvent */
/** worth: what they are good for today, s; mark: what they are entered with
 * @typedef {{ ath: Athlete, teamId: string, team: Team, legs?: { ath: Athlete, worth: number }[], worth: number, mark: number }} Entered */
/** who you are: `up` how much better than the field, as the ratings go @typedef {{ first: string, last: string, up: number, team: Team }} You */
/**
 * heats: 0 a final alone; field: how good, as the ratings go (sim/eventRatings.js); me: none to watch
 * @typedef {{ course: import('../sim/types.js').Course, ev: SprintEvent, divKey: DivKey, way: import('../sim/sprint.js').Way, heats: number, field: number,
 *   me?: You | null, seed: number, hour?: string, meetName?: string }} MeetSetup
 */

/** a quick race's field: how many heats, and how good, by tier @type {Record<'hs' | 'college' | 'pro', Record<string, { heats: number, level: number }>>} */
export const SPRINT_FIELDS = {
  hs: { dual: { heats: 0, level: 50 }, inv: { heats: 2, level: 60 }, champ: { heats: 3, level: 71 } },
  college: { dual: { heats: 0, level: 68 }, inv: { heats: 2, level: 77 }, champ: { heats: 3, level: 86 } },
  pro: { dual: { heats: 0, level: 84 }, inv: { heats: 2, level: 90 }, champ: { heats: 3, level: 94 } },
};
/** the lanes in the order they are given out: the middle ones to the quickest @param {number} n */
const bestLanes = (n) => Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(a - (n - 1) / 2 - 0.1) - Math.abs(b - (n - 1) / 2 - 0.1));
/** how many lanes a race has on a track @param {import('../sim/types.js').Course} course @param {SprintEvent} ev */
export const lanesOf = (course, ev) => Math.min(8, ovalOf(sprintTrack(course, ev)).lanes);
/** @param {Row} a @param {Row} b */
const byTime = (a, b) => (a.time ?? 1e9) - (b.time ?? 1e9);

export class SprintMeet {
  /** @param {MeetSetup} o */
  constructor(o) {
    this.o = o; this.ev = o.ev; this.divKey = o.divKey; this.course = o.course; this.meetName = o.meetName ?? '';
    this.lanes = lanesOf(o.course, o.ev); this.relay = o.ev === '4x100'; this.rng = new RNG(o.seed);
    /** @type {Record<string, Team>} */ this.teams = {};
    /** @type {Entered[]} */ this.who = this.enter();
    const L = this.who.map((e) => e.mark).sort((a, b) => a - b);
    /** about what this field runs, s: how far apart the patches are, the same in every round */ this.T = L[L.length >> 1];
    /** you, among them @type {number | null} */ this.me = o.me ? 0 : null;
    /** the draw of the round to come: who is in each heat, in lane order (null: an empty lane) @type {(number | null)[][]} */ this.draw = this.drawHeats();
    /** @type {Round[]} */ this.rounds = [];
    this.final = !o.heats;
    /** the best each has run here @type {(number | null)[]} */ this.best = this.who.map(() => null);
    /** the event, once it's over @type {Finished | null} */ this.finished = null;
    this.winds = this.draw.map(() => this.wind());
  }
  /** those entered, you first @returns {Entered[]} */
  enter() {
    const { o, rng, relay, lanes } = this, { sex, tier } = DIVISIONS[o.divKey], ev = relay ? 100 : o.ev, book = new NameBook([]), n = lanes * Math.max(1, o.heats);
    const age = tier === 'hs' ? [15, 18] : tier === 'college' ? [18, 22] : [20, 32]; // eslint-disable-line no-nested-ternary -- three tiers
    // (the teams a field of distance runners would come from, and their colors)
    const from = makeField(new RNG(rng.int(0, 1e9)), { divKey: o.divKey, nTeams: n - (o.me ? 1 : 0), perTeam: 1, level: 60, stars: false });
    /** @type {Entered[]} */ const L = [];
    /** @param {number} level @param {string | null | undefined} nation @param {{ first?: string, last?: string }} [named] */
    const make = (level, nation, named = {}) => { const a = makeEventAthlete(rng, { ev, level: clamp(level, 20, 99), spread: 0, sex, tier, nation: tier === 'pro' ? nation ?? 'USA' : null, age: rng.int(age[0], age[1]), book, ...named }); book.add(a.first, a.last); return a; };
    /** @param {Team} team @param {number} level @param {You | null} you */
    const add = (team, level, you) => {
      this.teams[team.id] = team;
      const aths = Array.from({ length: relay ? 4 : 1 }, (_, k) => {
        const mine = you && k === (relay ? 3 : 0); // (you run your team's last leg)
        return make(level + (relay ? rng.normal(0, 2.5) : 0), you ? 'USA' : team.nation, mine ? { first: you.first, last: you.last } : {});
      });
      if (you && !you.last) aths[aths.length - 1].mono = true;
      // the day they have: yours is as you are
      const day = () => (you ? 1 : 1 + clamp(rng.normal(0, 1), -2, 2) * this.daySd(aths[0]));
      if (relay) { const legs = aths.map((ath) => ({ ath, worth: worthOf(ath, ev, o.divKey) * day() })); L.push({ ath: aths[0], teamId: team.id, team, legs, worth: relayTime(legs.map((x) => x.worth)), mark: relayTime(aths.map((a) => worthOf(a, ev, o.divKey))) }); return; }
      const mark = worthOf(aths[0], o.ev, o.divKey);
      L.push({ ath: aths[0], teamId: team.id, team, worth: mark * day(), mark });
    };
    if (o.me) add(o.me.team, o.field + o.me.up, o.me);
    // (fewer countries than places in a big field: some have two or three in it, but one relay team each)
    for (let k = 0; L.length < n && k < from.entrants.length * (relay ? 1 : 9); k++) add(from.teams[from.entrants[k % from.entrants.length].teamId], o.field + rng.normal(0, 3.6), null);
    return L;
  }
  /** how much of a rival's day is luck, as a part of their time: what the running itself doesn't already give (meetEvent.js's in all) @param {Athlete} ath */
  daySd(ath) { const A = sprintAbility(ath, this.o.ev === '4x100' ? 100 : this.o.ev, this.o.divKey); return (A.sd / A.time) * 0.6; }
  /** what blows down the straight, as a heat's reading; null indoors and past 200 m */
  wind() { return !this.relay && hasWind(Number(this.o.ev)) && !this.course.indoor ? Math.round(clamp(this.rng.normal(0.3, 0.9), -3.5, 4.5) * 10) / 10 || 0 : null; }
  /** the heats: spread by what they are entered with, and lanes by lot */
  drawHeats() {
    const { who, lanes, rng, o } = this, n = Math.max(1, o.heats), order = who.map((_, i) => i).sort((a, b) => who[a].mark - who[b].mark || a - b);
    /** @type {number[][]} */ const g = Array.from({ length: n }, () => []);
    order.forEach((i, k) => { const row = Math.floor(k / n), c = k % n; g[row % 2 ? n - 1 - c : c].push(i); });
    return g.map((L) => { const at = rng.shuffle(Array.from({ length: lanes }, (_, i) => i)), out = /** @type {(number | null)[]} */ (new Array(lanes).fill(null)); L.forEach((i, k) => { out[at[k]] = i; }); return out; });
  }
  get roundName() { return this.final ? 'Final' : 'Heats'; }
  /** the heat you're in (the first, with none of you in it) */
  get mine() { return this.me === null ? 0 : this.draw.findIndex((h) => h.includes(this.me)); }
  /** 'Heat 2 of 3' or 'Final' */
  get roundText() { return this.final ? 'Final' : `Heat ${this.mine + 1} of ${this.draw.length}`; }
  /** how many go on: the first so many of each heat, and the next best times */
  get through() { const n = this.draw.length, each = Math.max(1, Math.floor((this.lanes * 0.75) / n)); return { each, next: this.lanes - each * n }; }
  /** in words @returns {string} */
  get rule() {
    if (this.final) return '';
    const { each, next } = this.through, words = ['', 'first', 'first two', 'first three', 'first four', 'first five', 'first six'], more = ['', 'next fastest', 'two fastest', 'three fastest'];
    return `The ${words[each]}${next ? ` and the ${more[next] ?? 'fastest'} of the rest` : ''} go to the final.`;
  }
  /** One heat as a race. `watch`: you aren't in it @param {number} h @returns {SprintRace} */
  race(h = this.mine) {
    const { o, who, me } = this, L = this.draw[h].flatMap((i, lane) => (i === null ? [] : [{ i, lane }]));
    const race = new SprintRace({ course: o.course, ev: o.ev, divKey: o.divKey, way: o.way, teams: this.teams, T: this.T, wind: this.winds[h] ?? undefined, seed: (o.seed * 31 + this.rounds.length * 1009 + h * 101) >>> 0,
      hour: o.hour, meetName: this.meetName, round: this.roundName, playerIds: me !== null && L.some((x) => x.i === me) ? [who[me].legs?.[3].ath.id ?? who[me].ath.id] : [],
      entrants: L.map(({ i, lane }) => ({ ath: who[i].ath, teamId: who[i].teamId, lane, worth: who[i].worth, legs: who[i].legs })) });
    race.ids = L.map((x) => x.i);
    return race;
  }
  /** a heat's rows, for those entered @param {SprintRace} race @param {number} h @returns {Row[]} */
  rowsOf(race, h) {
    const w = this.winds[h];
    return race.rows().map(({ i, place, time, lane, react, out }) => {
      /** @type {Row} */ const r = { i: race.ids[i], place, time, lane };
      if (react !== null) r.react = react;
      if (w !== null) r.wind = w;
      if (out) r.out = /** @type {any} */ (out);
      return r;
    });
  }
  /**
   * Your heat run: the others are run too, and who goes on is worked out. @param {SprintRace | null} mine none: they are all run without you
   * @returns {{ rows: Row[], on: boolean }} your heat as it finished, and whether you go on
   */
  close(mine) {
    const h0 = this.mine, groups = this.draw.map((_, h) => { const rows = this.rowsOf(mine && h === h0 ? mine : runSprintOut(this.race(h)), h), w = this.winds[h]; return w === null ? { rows } : { wind: w, rows }; });
    const all = groups.flatMap((g) => g.rows);
    for (const r of all) if (r.time != null && r.time < (this.best[r.i] ?? 1e9)) this.best[r.i] = r.time;
    const rows = groups[h0].rows;
    if (this.final) { this.rounds.push({ name: 'Final', groups }); this.finish(); return { rows, on: false }; }
    const { each } = this.through, ok = groups.map((g) => g.rows.filter((r) => !r.out)), on = ok.flatMap((g) => g.slice(0, each));
    on.push(...ok.flatMap((g) => g.slice(each)).sort(byTime).slice(0, Math.max(0, this.lanes - on.length)));
    const go = on.sort(byTime).map((r) => r.i), out = /** @type {(number | null)[]} */ (new Array(this.lanes).fill(null)), best = bestLanes(this.lanes);
    this.rounds.push({ name: 'Heats', groups, through: go });
    go.forEach((i, k) => { out[best[k]] = i; });
    this.draw = [out]; this.winds = [this.wind()]; this.final = true;
    return { rows, on: this.me !== null && go.includes(this.me) };
  }
  /** What's left of it without you: out in the heats, or gone before the final. @returns {Finished} */
  runOut() {
    if (this.finished) return this.finished;
    return this.rest();
  }
  /** @returns {Finished} */
  rest() {
    const { me } = this, gone = me !== null && this.rounds.length > 0 && this.draw[0].includes(me);
    if (gone) this.draw = this.draw.map((h) => h.map((i) => (i === me ? null : i)));
    while (!this.finished) this.close(null);
    if (gone && me !== null) { const row = { i: me, place: null, time: null, out: /** @type {const} */ ('dns') }; this.rounds.at(-1)?.groups[0].rows.push(row); this.finish(); }
    return this.finished;
  }
  /** the event over all: the final's order, then those who went no further by their time */
  finish() {
    const { o } = this, last = /** @type {Round} */ (this.rounds.at(-1)), inIt = last.groups[0].rows, rows = inIt.map((r) => ({ ...r })), had = new Set(inIt.map((r) => r.i));
    const rest = this.rounds.slice(0, -1).flatMap((R) => R.groups.flatMap((g) => g.rows)).filter((r) => !had.has(r.i)).sort(byTime).map((r) => ({ ...r }));
    rest.forEach((r, k) => { const up = rest[k - 1]; if (r.out) r.place = null; else r.place = k && up.time === r.time ? up.place : rows.length + k + 1; });
    this.finished = { ev: o.ev, divKey: o.divKey, indoor: !!this.course.indoor, seed: o.seed, who: this.who.map((e) => (this.relay ? e.teamId : e.ath.id)), rounds: this.rounds, rows: [...rows, ...rest] };
  }
  get division() { return DIVISIONS[this.divKey]; }
}
