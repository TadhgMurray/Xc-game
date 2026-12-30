// Shapes the career screens read (js/ui/career.js and friends). These are the fields the screens
// use, not the whole save: the save itself belongs to js/game/career.js.

import { courseById, DIVISIONS } from '../data/courses.js';
import { makeAthlete } from '../sim/athlete.js';

/** @typedef {import('../game/career.js').Tier} Tier */
/** @typedef {import('../game/career.js').Sex} Sex */

/**
 * The page shell from js/main.js.
 * @typedef {{
 *   show(name: string): void, page(html: string, key?: string | null, keep?: string): void, home(): void, pageKey?: string | null,
 *   modal(html: string): HTMLElement, closeModal(): void, toast(msg: string, ms?: number): void, loadFailed(err: unknown): void,
 * }} App
 */

/** A line of a report panel: `k` colors it ('good', 'bad'); `w`, `brief`: how much it matters and its short form (digest.js). @typedef {{ t: string, k?: string, w?: number, brief?: string, s?: string }} Line */
/** @typedef {{ title: string, lines: Line[] }} Flash */

/** @typedef {import('../sim/types.js').Look} Look */
/** @typedef {import('../game/career.js').Team} Team */
/** @typedef {import('../game/career.js').Injury} Injury */
/** @typedef {import('../game/career.js').Body} Body */
/** @typedef {import('../game/career.js').Athlete} Athlete */
/** @typedef {import('../game/career.js').Rating} Rating */
/** One race in a career's history. @typedef {import('../game/career.js').Result} HistoryEntry */
/** A meet on a schedule. @typedef {import('../game/career.js').Meet} Meet */
/** @typedef {import('../game/career.js').SchedEntry} SchedEntry */
/** A meet's result in `c.results`, by season and meet key. @typedef {import('../game/career.js').Result} CareerResult */
/** @typedef {import('../game/career.js').LogLine} LogEntry */
/** @typedef {import('../game/career.js').Trophy} Trophy */
/** A career save. @typedef {import('../game/career.js').Career} Career */

// --- races ---------------------------------------------------------------------------------
// The race the screens show: js/sim/race.js's Race (or a RelayRace), with the fields other
// modules hang on it after it's made.
/** @typedef {NonNullable<import('../sim/race.js').Race['_ratings']>} Ratings */
/** @typedef {import('../sim/relay.js').RelayDef} RelayDef */
/** @typedef {import('../sim/relay.js').RelayRace} RelayRace */
/**
 * The race the screens show: js/sim/race.js's Race, or a RelayRace with its HUD and results hooks.
 * @typedef {import('../sim/race.js').Race & Partial<Pick<RelayRace, 'legSplits' | 'relayHud' | 'relayStatus'>>} Race
 */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {ReturnType<Race['teamScores']>[number] & { place: number }} TeamScore */
/** A finished race's team scores, places and all. @param {Race} race @param {boolean} [live] @returns {TeamScore[]} */
export const teamScores = (race, live = false) => /** @type {TeamScore[]} */ (race.teamScores(live));

// --- the page ------------------------------------------------------------------------------
/**
 * An element a screen's own template made, so it's there.
 * @param {string} sel @param {ParentNode} [root]
 */
export const $ = (sel, root = document) => /** @type {HTMLElement} */ (root.querySelector(sel));
/** a human runner's controls: every runner a person races has them @param {Runner} P */
export const ctrlOf = (P) => {
  if (!P.ctrl) throw new Error('a human runner without controls');
  return P.ctrl;
};
/** A canvas a screen's own template made. @param {string} sel @param {ParentNode} [root] */
export const $canvas = (sel, root = document) => /** @type {HTMLCanvasElement} */ (root.querySelector(sel));
/** An element that may not be there. @param {string} sel @param {ParentNode} [root] */
export const $opt = (sel, root = document) => /** @type {HTMLElement | null} */ (root.querySelector(sel));
/** @param {string} sel @param {ParentNode} [root] */
export const $$ = (sel, root = document) => /** @type {HTMLElement[]} */ ([...root.querySelectorAll(sel)]);
/** The button (or other element) an event came from. @param {Event} e @param {string} [sel] */
export const hit = (e, sel = 'button') => /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest(sel));

/** @type {Record<Tier, string>} */
export const TIER_SHORT = { hs: 'HS', college: 'College', pro: 'Pro' };

// --- data ------------------------------------------------------------------------------------
// Typed views of data and sim exports whose own types are loose (a union of course literals,
// `tier: string`, options typed by their `null` defaults).
/**
 * @typedef {NonNullable<ReturnType<typeof courseById>> & { indoor?: boolean, oval?: { bank?: number }, surface?: string,
 *   source?: { map: string, elev: string, approx?: boolean } }} Course
 */
/** @typedef {keyof typeof DIVISIONS} DivKey */
/** @typedef {{ label: string, short: string, sex: Sex, dist: number, tier: Tier, key: string }} Division */
/** @param {string} id */
export const courseOf = (id) => /** @type {Course | undefined} */ (courseById(id));
export const DIVS = /** @type {Record<DivKey, Division>} */ (DIVISIONS);
/** @typedef {ReturnType<typeof makeAthlete> & { mono?: boolean, hrd?: number }} NewAthlete */
/**
 * @typedef {{ sex?: Sex, level?: number, nation?: string | null, first?: string, last?: string, tactic?: string,
 *   tier?: Tier, book?: import('../sim/naming.js').NameBook }} AthleteOpts
 */
export const newAthlete = /** @type {(rng: import('../util.js').RNG, o: AthleteOpts) => NewAthlete} */ (
  /** @type {unknown} */ (makeAthlete));
