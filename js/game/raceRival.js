// Your rival in this race: one runner to beat, picked for you before the gun and the same to the line. A rival of
// your career if one is in the field, else whoever is nearest your own level, from another team if there is one.
// They run their own race as they always would: it's a tag, the gap on the console and a line in the results.

import { fmtGap, ordinal } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { isTempo } from '../sim/easyRace.js';

/** @typedef {import('../sim/types.js').Race} Race */
/** @typedef {import('../sim/types.js').Runner} Runner */

/** the rival's color: their tag, and their row on the board */
export const RIVAL_COLOR = '#f2c230';

/** Only where you're the one person racing, and not a relay. @param {Race} race */
export const offersRival = (race) => !race.cuts && !!race.player && race.humans.length === 1 && !race.online && !race.relay && race.runners.length > 1;

/** Who (no dice: the race's own must fall as they would). @param {Race} race @returns {Runner | null} */
export function pickRival(race) {
  const P = race.player;
  if (!P) return null;
  const all = race.runners.filter((r) => r !== P && !isTempo(race, r)), away = all.filter((r) => r.teamId !== P.teamId);
  const ids = new Set((race.watch ?? []).filter((x) => x.near !== false).map((x) => x.id)); // (your closest rival there: rivals.js)
  const known = all.filter((r) => ids.has(r.ath.id)), from = [known, away, all].find((x) => x.length) ?? [];
  // (a touch better than you: someone to reach for, not to look back at)
  const off = (/** @type {Runner} */ r) => Math.abs(r.ph.cs / P.ph.cs - 1.003);
  return from.reduce((/** @type {Runner | null} */ a, r) => (!a || off(r) < off(a) ? r : a), null);
}

export class Rival {
  /** @param {Race} race @param {Runner} r */
  constructor(race, r) {
    this.race = race; this.r = r;
    /** you in front, and from where on the course (null: since the start) */
    this.ahead = false;
    /** @type {number | null} */ this.turn = null;
    this.settled = false;
  }
  /** After each step of the race: who's in front now. */
  note() {
    const { race, r } = this, P = race.player;
    if (!P || this.settled) return;
    this.settled = P.done || r.done;
    const ahead = this.settled ? (P.time ?? Infinity) < (r.time ?? Infinity) : P.s > r.s;
    if (ahead !== this.ahead) { this.ahead = ahead; this.turn = race.t < 15 ? null : Math.min(race.D, Math.max(P.s, r.s)); }
  }
  /** the gap, for the console @param {Runner} P */
  text(P) {
    const { r } = this, nm = shortName(r.ath), g = Math.round(r.s - P.s);
    if (r.done) return `Rival ${nm} finished ${ordinal(r.place)}`;
    return g === 0 ? `Level with rival ${nm}` : `${g > 0 ? '▲' : '▼'} Rival ${nm} ${Math.abs(g)} m`;
  }
  /** for the results: who won, by how much and where it turned @returns {{ k: '' | 'good', t: string }[]} */
  lines() {
    const { race, r } = this, P = race.player;
    if (P?.time == null || r.time == null) return [];
    if (isTempo(race, r)) return race.watch?.some((x) => x.id === r.ath.id) ? [] : [{ k: '', t: `Your rival, ${shortName(r.ath)}, only ran it as a tempo.` }];
    const won = P.time < r.time, nm = shortName(r.ath), d = Math.abs(P.time - r.time), k = won ? 'good' : '';
    const from = this.from(won), who = won ? 'You' : nm;
    // (a career rival's line, with your record, is there already: only where it turned is new)
    if (race.watch?.some((x) => x.id === r.ath.id)) return from ? [{ k, t: `${who} passed ${won ? nm : 'you'} at ${from}.` }] : [];
    const by = `${fmtGap(d)}${d < 59.95 ? ' s' : ''}`, pass = won ? 'You passed them' : 'They passed you';
    return [{ k, t: `${won ? `You beat your rival ${nm} by ${by}.` : `Your rival ${nm} beat you by ${by}.`}${from ? ` ${pass} at ${from}.` : ''}` }];
  }
  /** Where the winner of the two got in front for good: '' if from the start, or not seen (simulated). @param {boolean} won */
  from(won) {
    if (!this.settled || this.ahead !== won || this.turn == null) return '';
    return this.race.course.track ? `${Math.round(this.turn / 10) * 10} m` : `${(this.turn / 1000).toFixed(1)} km`;
  }
}
