// Small targets in the middle of a race: move up two before the bridge, keep a pace to the next marker, stay with
// the leaders to the top of the hill. One at a time, made or missed there and then, with nothing riding on it but a
// line in the results. They only watch: the race doesn't know of them, and none is offered unless your own legs,
// as the race's model has them now, can do it with most of the reserve left.

import { clamp, fmtPace, hashStr } from '../util.js';
import { shortName } from '../sim/athlete.js';

/** @typedef {import('../sim/types.js').Race} Race */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {'up' | 'pace' | 'lead' | 'rival' | 'hold'} Kind */
/**
 * @typedef {{ k: Kind, from: number, to: number, t0: number, place: number, n: number, v: number, who: Runner | null,
 *   res: 'made' | 'missed' | null, at: number }} Target from, to: the stretch of course; n: places to make up; v: the speed to
 *   average; at: when it was made or missed
 */

/** none before this far in, or this near the line (the kick's own ground), and this long between two, race seconds */
const FROM = 500, LAST = 950, GAP = 40, MOST = 6;
/** the stretch a target runs over, m */
const NEAR = 220, FAR = 620;
/** the share of the reserve left that a target may ask for; none is offered below LOW of the tank */
const SHARE = 0.3, LOW = 0.35;
/** what makes a target worth asking: the last of those to pass is at least this far ahead (alongside, a stride would do
 * it), and a pace asked is no more than this much slower than you're going now */
const AHEAD = 5, SLACK = 1.02;
/** how long how it went stays up, race seconds */
export const SHOWN = 8;
/** with the leaders: this near the front, m */
export const TOUCH = 15;

/** A race of your own, long enough to have a middle. @param {Race} race */
export const offersTargets = (race) => !race.cuts && !!race.player && race.humans.length === 1 && !race.online && !race.relay && race.D >= 2400;

/** the flat meters the ground from a to b is worth to a runner @param {Race} race @param {Runner} r @param {number} a @param {number} b */
function worth(race, r, a, b) {
  let x = 0;
  for (let s = a; s < b; s += 5) x += Math.min(5, b - s) * race.track.cost(s, r.ph);
  return x;
}
/** The quickest a runner gets from here to there for `share` of the reserve. @param {Race} race @param {Runner} r @param {number} L @param {number} share */
export function quickest(race, r, L, share) {
  const cs = race.csNow(r);
  let v = cs;
  for (let i = 0; i < 6; i++) v = Math.min(r.ph.vmax * 0.92, cs + (share * r.w * v) / L);
  return L / v;
}
/** how long another runner takes to get there, going on as they are @param {Race} race @param {Runner} q @param {number} to */
const theirs = (race, q, to) => worth(race, q, Math.max(0, q.s), to) / Math.max(1, q.vEq);

export class Targets {
  /** @param {Race} race @param {{ rival?: Runner | null }} [o] */
  constructor(race, { rival = null } = {}) {
    this.race = race; this.rival = rival;
    /** @type {Target | null} */ this.cur = null;
    /** @type {Target[]} */ this.done = [];
    this.next = 0; this.look = 0;
  }
  /** After each step of the race. @param {boolean} [on] offered at all (not with the assists off) */
  note(on = true) {
    const { race, cur } = this, P = race.player;
    if (!P) return;
    if (cur && !cur.res) this.judge(cur, P);
    else if (cur && race.t > cur.at + SHOWN) this.cur = null;
    if (!on || this.cur || race.t < this.next || race.t < this.look || this.done.length >= MOST) return;
    this.look = race.t + 1;
    if (P.done || P.fall || P.bonk || P.moment || P.ctrl?.auto || P.cover || P.hillAtk || P.ctrl?.kick) return;
    if (P.ctrl?.letgo || (P.roll && race.t - P.roll.last < 3)) return; // (the line is saying how the hill's going: it'd start unseen)
    if (P.s < FROM || race.D - P.s < LAST || P.w < LOW * P.ph.dprime) return;
    this.cur = this.offer(P);
  }
  /** @param {Target} g @param {'made' | 'missed'} res */
  end(g, res) { g.res = res; g.at = this.race.t; this.next = g.at + SHOWN + GAP; this.done.push(g); }
  /** @param {Target} g @param {Runner} P */
  judge(g, P) {
    const { race } = this;
    // down, blown up, or handed to auto pace: off, and it counts for nothing
    if (P.fall || P.bonk || P.ctrl?.auto || P.done) { this.cur = null; this.next = race.t + GAP; return; }
    // going with a move, the pace is theirs and not yours to set: a pace or a place asked of you is off, for nothing
    if (P.cover && g.k !== 'lead') { this.cur = null; this.next = race.t + GAP; return; }
    const there = P.s >= g.to;
    if (g.k === 'up' && P.curPlace <= g.place - g.n) this.end(g, 'made');
    else if (g.k === 'rival' && g.who && P.s > g.who.s + 1) this.end(g, 'made');
    else if (g.k === 'lead' && P.s < race.order[0].s - TOUCH) this.end(g, 'missed');
    else if (g.k === 'hold' && P.curPlace > g.place) this.end(g, 'missed');
    else if (there && g.k === 'pace') this.end(g, this.pace(P) >= g.v ? 'made' : 'missed');
    else if (there) this.end(g, g.k === 'up' || g.k === 'rival' ? 'missed' : 'made');
  }
  /** the average so far over the stretch, m/s @param {Runner} P */
  pace(P) { const g = this.cur; return g ? (P.s - g.from) / Math.max(0.5, this.race.t - g.t0) : 0; }

  /** where to: the end of the section, the next marker or lap line, or so many meters on @param {Runner} P @returns {number} */
  stretch(P) {
    const { race } = this, at = race.splitAt.findIndex((x) => x - P.s > NEAR && x - P.s < FAR);
    if (race.course.track) return at >= 0 ? race.splitAt[at] : P.s + 400;
    const x = /** @type {{ name: string, start: number } | null} */ (race.track.nextSection(P.s));
    if (x && x.start - P.s > NEAR && x.start - P.s < FAR) return x.start;
    return at >= 0 ? race.splitAt[at] : P.s + 400;
  }
  /** One you can make from here, or null. @param {Runner} P @returns {Target | null} */
  offer(P) {
    const { race } = this, to = this.stretch(P);
    if (race.D - to < 300) return null;
    const L = worth(race, P, P.s, to), best = quickest(race, P, L, SHARE);
    /** @type {Target} */
    const g = { k: 'up', from: P.s, to, t0: race.t, place: P.curPlace, n: 0, v: 0, who: null, res: null, at: 0 };
    /** @type {Record<Kind, () => Target | null>} */
    const kinds = { rival: () => this.rivalT(P, g, best, L), up: () => this.upT(P, g, best, L), lead: () => this.leadT(P, g, best, L), pace: () => this.paceT(P, g, L, best), hold: () => this.holdT(P, g, best, L) };
    // your rival and the leaders come first, when there's something in it; the rest take turns, by where you are and not
    // by the race's dice; never the last kind again
    const rest = /** @type {Kind[]} */ (['up', 'pace', 'hold']), i0 = hashStr(`${race.course.id}:${P.ath.id}:${Math.round(P.s)}`) % 3, last = this.done.at(-1)?.k;
    for (const k of /** @type {Kind[]} */ (['rival', 'lead', ...rest.slice(i0), ...rest.slice(0, i0)])) {
      const t = k === last ? null : kinds[k]();
      if (t) return t;
    }
    return null;
  }
  /** those ahead you'd have gone by there, with a second and a half to spare @param {Runner} P @param {Target} g @param {number} best */
  catchable(P, g, best) {
    const { race } = this;
    return race.order.slice(Math.max(0, P.curPlace - 13), Math.max(0, P.curPlace - 1)).filter((q) => q !== P && !q.done && q.s > P.s && q.s - P.s < 40 && theirs(race, q, g.to) > best + 1.5);
  }
  /** Whether going on as you are would take you by a runner by there. @param {Runner} P @param {Runner} q @param {Target} g @param {number} L */
  anyway(P, q, g, L) { return theirs(this.race, q, g.to) > L / P.vEq; }
  /** Places to make up: not those your pace now would bring you, nor ones a stride would. @param {Runner} P @param {Target} g
   * @param {number} best @param {number} L @returns {Target | null} */
  upT(P, g, best, L) {
    const { race } = this, n = Math.min(3, Math.floor(this.catchable(P, g, best).length * 0.6 + 0.4));
    if (n < 1 || race.order[P.curPlace - 1 - n].s - P.s < AHEAD) return null;
    const near = race.order.slice(Math.max(0, P.curPlace - 13), P.curPlace - 1).filter((q) => q.s - P.s < 40);
    return near.filter((q) => this.anyway(P, q, g, L)).length < n ? { ...g, k: 'up', n } : null;
  }
  /** @param {Runner} P @param {Target} g @param {number} best @param {number} L @returns {Target | null} */
  rivalT(P, g, best, L) {
    const q = this.rival;
    if (!q || q.s - P.s < AHEAD || this.anyway(P, q, g, L)) return null;
    return !this.done.some((x) => x.k === 'rival' && x.res === 'made') && this.catchable(P, g, best).includes(q) ? { ...g, k: 'rival', who: q } : null;
  }
  /** (not when you're the quicker already) @param {Runner} P @param {Target} g @param {number} best @param {number} len @returns {Target | null} */
  leadT(P, g, best, len) {
    const L = this.race.order[0];
    return P.curPlace > 1 && !L.done && L.s - P.s < TOUCH * 0.6 && theirs(this.race, L, g.to) > best + 1 && !this.anyway(P, L, g, len) ? { ...g, k: 'lead', who: L } : null;
  }
  /** A touch quicker than an even race from here, in whole seconds. @param {Runner} P @param {Target} g @param {number} L @param {number} best @returns {Target | null} */
  paceT(P, g, L, best) {
    const { race } = this, t = Math.max(L / (race.sustainable(P) * 1.012), best * 1.04), len = g.to - P.s;
    const road = race.course.country === 'USA' ? 1609.344 : 1000, unit = race.course.track ? race.lapReal ?? race.course.lap : road;
    const v = unit / Math.ceil(unit / (len / t));
    return len / v > (L / P.vEq) * SLACK ? null : { ...g, k: 'pace', v }; // (well inside it already: nothing to do)
  }
  /** Nobody by: someone close behind who's going to, as you're running now, and none of them out of your range.
   * @param {Runner} P @param {Target} g @param {number} best @param {number} L @returns {Target | null} */
  holdT(P, g, best, L) {
    const { race } = this, near = race.order.slice(P.curPlace, P.curPlace + 12).filter((q) => P.s - q.s < 25);
    const there = near.map((q) => theirs(race, q, g.to));
    return there.some((t) => t < L / P.vEq + 0.5) && there.every((t) => t > best + 1) ? { ...g, k: 'hold' } : null;
  }

  /** @param {number} v m/s */
  paceText(v) {
    const { race } = this;
    return race.course.track ? `${((race.lapReal ?? race.course.lap) / v).toFixed(1)} a lap` : fmtPace(v, race.course.country === 'USA' ? 'mi' : 'km');
  }
  /** what it asks, and how it's going: short, for a phone's one line @param {Target} g @returns {[string, string]} */
  words(g) {
    const P = /** @type {Runner} */ (this.race.player), left = `${Math.max(0, Math.round((g.to - P.s) / 10) * 10)} m left`;
    switch (g.k) {
      case 'up': return [`Move up ${g.n === 1 ? 'a place' : `${g.n} places`}`, `${g.n > 1 ? `${clamp(g.place - P.curPlace, 0, g.n)} up, ` : ''}${left}`];
      case 'rival': return [`Pass ${g.who ? shortName(g.who.ath) : ''}`, left];
      case 'lead': return ['Stay with the leaders', left];
      case 'hold': return ['Let nobody past', left];
      case 'pace': return [`Average ${this.paceText(g.v)}`, `${P.s - g.from > 40 ? `at ${this.paceText(this.pace(P)).replace(/ a lap|\/\w+$/, '')}, ` : ''}${left}`];
    }
  }
  /** The results' line. @returns {{ k: '' | 'good', t: string }[]} */
  lines() {
    const n = this.done.length, m = this.done.filter((g) => g.res === 'made').length;
    if (!n) return [];
    return [{ k: m === n ? 'good' : '', t: `Small targets: ${m} of ${n} made.` }];
  }
}
