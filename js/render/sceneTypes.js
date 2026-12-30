// Shapes the renderers read from the sim and the course data: only the fields drawing uses.
// (The sim's own types are Group A's; these are the views of them the scene relies on.)

/** @typedef {import('../sim/types.js').TreeKind} TreeKind */
/**
 * @typedef {object} SceneTheme
 * @property {[string, string]} sky  top and horizon colors
 * @property {[number, number, string]} sun  x, y (fractions of the view) and color
 * @property {string} backdrop
 * @property {string} back
 * @property {TreeKind} trees
 * @property {string} grass
 * @property {string} rough
 * @property {string} dirt
 * @property {number} crowd
 * @property {boolean} [leaves]
 * @property {boolean} [heat]
 * @property {string} [roof]
 */
/** @typedef {import('../sim/types.js').Course} SceneCourse */
/** @typedef {{ type: string, at: number, len?: number, log?: boolean, leap?: boolean }} SceneFeature */
/** @typedef {import('../sim/track.js').Track} SceneTrack */
/**
 * @typedef {object} WeatherState
 * @property {number} rain
 * @property {string} kind
 * @property {boolean} snowing
 * @property {{ speed: number }} wind
 * @property {number} wet
 * @property {number} snow
 * @property {number} fog
 * @property {number} dark
 */
/** A runner as drawn: the sim's runner (the drawing fields are at the end of its type). */
/** @typedef {import('../sim/types.js').Runner} SceneRunner */
/** @typedef {import('../sim/types.js').Athlete} SceneAthlete */
/** @typedef {import('../sim/types.js').Team} SceneTeam */
/** @typedef {import('../sim/race.js').Race} SceneRace */
/** A runner, or a relay runner in the exchange zone: who the views draw. */
/** @typedef {SceneRunner | import('../sim/relay.js').Figure} Drawn */

export {};
