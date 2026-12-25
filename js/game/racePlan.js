// Plan your race: up to two flags put on the hill profile before the gun, a surge or the place you go for home from.
// They're on the map and the profile in the race, a line reminds you as you come to each, and the results say whether
// you did it and what it gained. The race doesn't know of them: nothing here touches a runner.

import { ordinal, clamp } from '../util.js';

/** @typedef {import('../sim/types.js').Race} Race */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {'surge' | 'home'} FlagKind */
/** @typedef {{ k: FlagKind, s: number }} Flag s: race meters */
/** @typedef {{ did: boolean, p0: number, g0: number, p1: number, g1: number, line: boolean }} Went place and seconds behind the front, at the flag and after; line: after is the finish */

export const MOST = 2;
/** no flag nearer the start or the line than this, or to another (m) */
const FROM = 200, LAST = 100, APART = 200;
/** the reminder comes this far before a flag; doing it counts from this far before to this far after; what it gained is seen this far on (m) */
const WARN = 60, EARLY = 60, LATE = 180, AFTER = 400;
/** effort on the dial that counts as going for it */
const HARD = 1.1;

/** One person's race with a profile to plan on. @param {Race} race */
export const offersPlan = (race) => !race.cuts && !!race.player && race.humans.length === 1 && !race.online && !race.relay && !race.course.track && race.D >= 1500;

/** Where a flag asked for at s goes, or null when there's no room for it. @param {Flag[]} flags the others @param {number} s @param {number} D */
export function placeFor(flags, s, D) {
  const at = Math.round(clamp(s, FROM, D - LAST) / 10) * 10;
  return flags.some((f) => Math.abs(f.s - at) < APART) ? null : at;
}
/** The ground a flag is on. @param {Race} race @param {number} s */
export const groundAt = (race, s) => race.track.sectionAt(clamp(s, 0, race.D - 1)).name;
/** @param {Runner} P */
const goingFor = (P) => !!P.hillAtk || (P.ctrl ? P.ctrl.surge || !!P.ctrl.kick || (!P.ctrl.auto && P.ctrl.effort >= HARD) : false);
/** @param {number} s */
const km = (s) => `${(s / 1000).toFixed(1)} km`;

export class RacePlan {
  /** @param {Race} race @param {Flag[]} flags */
  constructor(race, flags) {
    this.race = race; this.flags = [...flags].sort((a, b) => a.s - b.s);
    /** @type {(Went | null)[]} */ this.went = this.flags.map(() => null);
    /** the reminder up now, '' for none */ this.text = '';
    /** @type {string[]} */ this.words = this.flags.map((f) => (f.k === 'home' ? `Go for home here, ${groundAt(race, f.s)}.` : `Surge here, ${groundAt(race, f.s)}.`));
  }
  /** After each step of the race. */
  note() {
    const P = this.race.player;
    if (!P || !this.flags.length) return;
    let text = '';
    for (let i = 0; i < this.flags.length; i++) {
      const f = this.flags[i], d = P.s - f.s;
      if (d < -WARN) break;
      if (d < 25 && !P.done) text = this.words[i];
      this.watch(i, d, P);
    }
    this.text = text;
  }
  /** @param {number} i @param {number} d meters past the flag @param {Runner} P */
  watch(i, d, P) {
    let w = this.went[i];
    if (!w) { if (d < -EARLY) return; w = this.went[i] = { did: false, p0: P.curPlace, g0: this.race.gapAt(P), p1: 0, g1: 0, line: false }; }
    if (w.p1) return;
    if (d < LATE && goingFor(P)) w.did = true;
    if (P.done) this.home(w, P);
    else if (this.flags[i].k === 'surge' && d >= AFTER) { w.p1 = P.curPlace; w.g1 = this.race.gapAt(P); }
  }
  /** @param {Went} w @param {Runner} P over the line */
  home(w, P) { w.line = true; w.p1 = P.place ?? P.curPlace; w.g1 = Math.max(0, (P.time ?? 0) - (this.race.finishers[0]?.time ?? P.time ?? 0)); }
  /** The results' lines: whether you did it, and what came of it. @returns {{ t: string, k: string }[]} */
  lines() {
    /** @type {{ t: string, k: string }[]} */ const out = [], P = this.race.player;
    this.flags.forEach((f, i) => {
      const w = this.went[i];
      if (w && !w.p1 && P?.done) this.home(w, P); // (skipped to the results from there)
      if (!w?.p1) return;
      const what = `${f.k === 'home' ? 'go for home' : 'surge'} at ${km(f.s)}`, line = w.line ? 'at the line' : `${AFTER} m on`;
      const up = w.p0 - w.p1, s = w.g0 - w.g1;
      let how = `${ordinal(w.p0)} there and ${up ? '' : 'still '}${ordinal(w.p1)} ${line}`;
      if (Math.abs(s) >= 0.5) how += `, ${Math.abs(s).toFixed(1)} s ${s > 0 ? 'nearer' : 'further from'} the front`;
      out.push({ t: w.did ? `You planned to ${what}, and did: ${how}.` : `You planned to ${what}, but didn't: ${how}.`, k: w.did && (up > 0 || (up === 0 && s >= 0.5)) ? 'good' : '' });
    });
    return out;
  }
}
