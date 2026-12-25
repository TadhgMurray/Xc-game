// Your own coach on the course: picked on the start sheet (or no coach, the way it starts), standing where you put them.
// As you come by they call out one or two things you can't see for yourself: the gap to the next group, who up ahead is
// hurting, how the team stands, how far back the next runner is. Then they jog to the next place they can beat you to.
//
// It uses the coaching mode's spots and figure (sim/coachSpot.js) and shouts nothing at the race: a call is words, and
// the race runs as it would with nobody there.

import { store, ordinal } from '../util.js';
import { setupCoach, courseSpots, moveCoach, walkTime } from '../sim/coachSpot.js';

/** @typedef {import('../sim/types.js').Race} Race */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {'gap' | 'hurt' | 'team' | 'back'} Kind */

/** the pick is kept by the kind of place ("Hill foot"), so it goes with you from course to course */
const KEY = 'harrier.myCoach';
/** they start calling this far before you reach them (m), and it's up this long (race seconds at 1x; longer when it's run faster) */
const HEAR = 30, UP = 6;
/** they stay where they are till you're this far past them (m) */
const PAST = 8;
/** a group: runners with less than this between them (m) */
const TOGETHER = 5;
/** nearer than this (s) you can see for yourself */
const SEEN = 2.5;

/** One person's race, on a course with somewhere to stand. @param {Race} race */
export const offersCoach = (race) => !race.cuts && !!race.player && race.humans.length === 1 && !race.online && !race.relay && !race.onCourse && courseSpots(race).length > 0;
/** the pick: a kind of place, or '' for no coach */
export const coachPick = () => { const v = store.get(KEY); return typeof v === 'string' ? v : ''; };
/** @param {string} label */
export const setCoachPick = (label) => store.set(KEY, label);

/** seconds, as a coach says them @param {number} s */
const secs = (s) => { const n = Math.max(1, Math.round(s)); return `${n} second${n === 1 ? '' : 's'}`; };
/** @param {Runner} r */
const nameOf = (r) => r.ath.last;

/** What there is to say at this moment, by kind. @param {Race} race @param {Runner} P @returns {Partial<Record<Kind, string>>} */
export function newsFor(race, P) {
  /** @type {Partial<Record<Kind, string>>} */ const out = {};
  const live = race.order.filter((r) => !r.done), i = live.indexOf(P), v = Math.max(2, P.v), him = P.ath.sex === 'F' ? 'her' : 'him';
  // the next group: not the one you're in
  let k = i - 1;
  while (k >= 0 && live[k].s - live[k + 1].s < TOGETHER) k--;
  if (k >= 0 && live[k].s - P.s > SEEN * v) {
    let n = 1; while (k - n >= 0 && live[k - n].s - live[k - n + 1].s < TOGETHER) n++;
    const s = secs((live[k].s - P.s) / v);
    out.gap = n > 1 ? `Group of ${n}, ${s} up.` : `${nameOf(live[k])} is ${s} up.`;
    if (k - n < 0) out.gap = n > 1 ? `The leaders are ${s} up, ${n} of them.` : `${nameOf(live[k])} leads, ${s} up.`;
  } else if (k < 0 && i > 0) { // (nobody's away: well back in it, how far to the front)
    const s = (live[0].s - P.s) / v;
    out.gap = i < 10 && s < SEEN ? `You're ${ordinal(i + 1)}, and you're with the leaders.` : `You're ${ordinal(i + 1)}. It's all one pack, ${secs(s)} to the front.`;
  }
  const weak = (/** @type {Runner} */ r) => r.bonk || r.w < 0.15 * r.ph.dprime;
  const ahead = live.slice(Math.max(0, i - 8), Math.max(0, i)).reverse().find((r) => weak(r) && r.teamId !== P.teamId && r.s - P.s < 80);
  if (ahead) out.hurt = `${nameOf(ahead)} is hurting. Go get ${him}.`;
  const T = race.course.track ? [] : race.teamScores(true), t = T.findIndex((x) => x.teamId === P.teamId);
  if (T.length > 1 && t >= 0) {
    const by = Math.abs(T[t].score - (T[t ? t - 1 : 1].score)), pts = `${by} point${by === 1 ? '' : 's'}`;
    if (by) out.team = t ? `The team is ${ordinal(t + 1)}, ${pts} off ${ordinal(t)}.` : `The team leads by ${pts}.`;
    else out.team = `The team is level on points for ${ordinal(Math.max(1, t))}.`;
  }
  const b = live[i + 1], g = b ? (P.s - b.s) / v : 0;
  if (g > 4) out.back = `Nobody within ${secs(Math.floor(g))} behind you.`;
  else if (b && g > 1) out.back = `${nameOf(b)} is ${secs(g)} back.`;
  return out;
}

export class CourseCoach {
  /** @param {Race} race @param {string} label the kind of place picked */
  constructor(race, label) {
    this.race = race;
    const c = setupCoach(race, /** @type {Runner} */ (race.player).teamId, courseSpots(race).findIndex((s) => s.label === label));
    this.c = c;
    /** @type {Kind[]} */ this.said = [];
    /** @type {string} what they're calling now, '' for nothing */ this.text = '';
    this.until = 0; this.calls = 0; this.called = false;
    this.next = c ? c.spots[c.at ?? 0].passes[0] : Infinity;
  }
  /** Gone from the race (another pick, before the gun). */
  leave() { this.race.onCourse = null; }
  /** After each step of the race. @param {number} speed how fast it's running */
  note(speed) {
    const { race, c } = this, P = race.player;
    if (this.text && race.t > this.until) this.text = '';
    if (!P || !c || P.done || P.s < this.next - HEAR) return;
    if (!this.called) { this.called = true; if (c.at != null) this.call(P, speed); }
    if (P.s > this.next + PAST) { this.called = false; this.plan(P); }
  }
  /** One or two things, those not said last time first. @param {Runner} P @param {number} speed */
  call(P, speed) {
    const N = newsFor(this.race, P), last = this.said;
    const kinds = /** @type {Kind[]} */ (['hurt', 'gap', 'team', 'back']).filter((k) => N[k]);
    kinds.sort((a, b) => Number(last.includes(a) && a !== 'hurt') - Number(last.includes(b) && b !== 'hurt'));
    const say = kinds.slice(0, 2);
    if (!say.length) return;
    this.said = say; this.text = say.map((k) => N[k]).join(' '); this.until = this.race.t + UP * Math.max(1, speed); this.calls++;
    if (this.c) this.c.said = { id: P.ath.id, kind: 'up', t: this.race.t }; // (arms up, in the picture)
  }
  /** Where they'll see you next: the soonest place they can be at before you. @param {Runner} P */
  plan(P) {
    const { race, c } = this, v = Math.max(2, P.v);
    this.next = Infinity;
    if (!c) return;
    let to = -1;
    c.spots.forEach((sp, i) => {
      const s = sp.passes.find((x) => x > P.s + 2 * HEAR);
      if (s == null || s >= this.next || walkTime(race, i) + 5 > (s - P.s) / v) return;
      this.next = s; to = i;
    });
    if (to >= 0) moveCoach(race, to);
  }
}
