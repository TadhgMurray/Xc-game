// Sharing: what there is to share of a race that is over (js/game/shareCard.js says what is kept of it), and the game itself. The panel
// with the picture is sharePanel.js, fetched when someone presses Share; until then nothing is made and nothing is sent.

import { DIVISIONS } from '../data/courses.js';
import { MARKS, okShared, whatOf } from '../game/shareCard.js';
import { yours } from '../game/cutBook.js';
import { fullName } from '../sim/athlete.js';
import { teamScores } from './screenTypes.js';
import { copyLine } from './copyLine.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {import('../game/shareCard.js').Shared} Shared */
/** @typedef {import('../game/runLog.js').RaceNote} RaceNote */
/** who: whose finish the picture is of; note: the race as it was at the gun, for whoever opens the link @typedef {{ s: Partial<Shared>, race?: Race, who?: Runner, tape?: import('../game/replay.js').Tape | null,
 *   note?: RaceNote | null }} ToShare */

export const SITE = 'https://harrierxc.com/';
/** the game's address, where this page has one a friend could open */
export const gameLink = () => { try { return location.protocol === 'https:' && window.top === window && !/(^|\.)claude/.test(location.hostname) ? location.origin + location.pathname : SITE; } catch { return SITE; } };

/** the best mark it was, from the results' own lines @param {string[]} lines @param {boolean} won */
const markOf = (lines, won) => MARKS.find((m) => (m === 'PR' || won) && lines.some((t) => t.startsWith(`${m}. `) && !/the first one in the book/.test(t))) ?? '';

/**
 * What a race's results have to share: yours, or your team's when you coach one, or else the winner's. Null when that has no place.
 * @param {Race} race @param {{ myTeam?: string | null, focus?: Runner | null, lines?: string[], title: string, tape?: import('../game/replay.js').Tape | null, note?: RaceNote | null }} o lines: what the results say of marks
 * @returns {ToShare | null}
 */
export function toShare(race, { myTeam = null, focus = null, lines = [], title, tape = null, note = null }) {
  const div = race.divKey, res = race.results(), what = whatOf(title, race.course.name), H = race.humans.filter((r) => r.time != null), of = race.runners.length;
  if (!Object.hasOwn(DIVISIONS, div) || !res.length || race.course.own) return null; // (a course of the player's own: its page has a link to it)
  const base = { c: race.course.id, div, D: race.ev && typeof race.ev === 'number' ? race.ev : race.D, what };
  const mine = race.online ? yours(race) : [...H].sort((a, b) => a.place - b.place)[0] ?? focus, teams = teamScores(race);
  if (race.relay) {
    const r = mine ?? res[0].r;
    return r.time == null ? null : { s: { ...base, k: 'run', ev: race.relay.name, place: r.place, n: of, t: r.time, name: r.team?.name ?? '' }, race, who: r };
  }
  if (!mine && race.humans.length) return null; // (yours, but not finished)
  if (!mine && myTeam) {
    const t = teams.find((x) => x.teamId === myTeam), who = t?.runners[0] && race.runners.find((r) => r.place === t.runners[0].place);
    return t && who ? { s: { ...base, k: 'team', place: t.place, n: teams.length, pts: t.score, name: race.teams[myTeam].name }, race, who, tape } : null;
  }
  const r = mine ?? res[0].r;
  if (r.time == null) return null; // (out at a cut)
  const won = teams.length > 1 && !race.course.track && teams[0].teamId === r.teamId && (r.isPlayer || r.teamId === myTeam);
  return { s: { ...base, k: 'run', place: r.place, n: of, t: r.time, name: fullName(r.ath), win: won ? teams[0].score : null, mark: r.isPlayer ? markOf(lines, r.place === 1) : '' }, race, who: r, tape, note: r.isPlayer ? note : null };
}
/** the panel; from a page open since before the site was made anew it may be gone: the results stay up, and say so @param {ToShare} x */
export async function openShare(x) {
  const s = okShared(x.s); // (what the picture says is what is kept)
  if (!s) return;
  try { (await import('./sharePanel.js')).sharePanel({ ...x, s }); } catch (e) {
    console.warn('share', e);
    const t = document.getElementById('toast');
    if (t) { t.textContent = 'Sharing couldn’t be opened. Check your connection, or reload the page and share your next race.'; t.hidden = false; setTimeout(() => { t.hidden = true; }, 7000); }
  }
}
/** the game's own address, from the home screen: the phone's share sheet, or copied @param {HTMLElement} b its button */
export async function shareGame(b) {
  const url = gameLink();
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'Harrier', text: 'Harrier, the cross country and track and field game', url }); return; } catch (e) { if (/** @type {Error} */ (e)?.name === 'AbortError') return; }
  }
  await copyLine(b, url, 'The address, to copy');
}
