// The Same runner boards: for a course, division and distance, or a track event, one race that never changes. The field, the
// weather and your runner (a star with no weak spot) all come from the board's own name, so only the running differs.

import { RNG, hashStr } from '../util.js';
import { TRACKS, courseById } from '../data/courses.js';
import { sameRace } from '../game/ghost.js';
import { dayRunner, yourName } from './daily.js';
import { soloRace } from './quick.js';
import { localPlayers } from './quickMulti.js';
import { runRace } from './raceScreen.js';
import { DIVS } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Race} Race */

/** @param {string} key a Same runner board (game/boards.js sameKey) @param {string} [name] @returns {Race} */
export function sameRunnerRace(key, name = yourName()) {
  const p = key.split('|'), trk = p[1] === 't', div = /** @type {import('../sim/types.js').DivKey} */ (p[p.length - 2]);
  const at = trk ? TRACKS.find((t) => !!t.indoor === (p[2] === 'i')) : courseById(p[2]);
  if (!at) throw new Error('No such course.');
  return dayRunner(/** @type {Race} */ (soloRace(new RNG(hashStr(key) % 1e9), { kind: trk ? 'track' : 'xc', course: trk ? '' : at.id, track: trk ? at.id : '', ev: { [DIVS[div].tier]: Number(p[p.length - 1]) },
    div, field: 'inv', role: 'race', level: 'star', str: 'allround', name: 'Race Day', players: 1, mp: localPlayers(undefined) })), name);
}
/** @param {App} app @param {string} key @param {() => void} back @param {{ race: Race, last: import('./raceScreen.js').LastRun | null }} [rerun] */
export function runSame(app, key, back, rerun) {
  const race = rerun?.race ?? sameRunnerRace(key);
  runRace(app, { race, mode: 'player', same: key, onDone: back, onQuit: back, leave: back, continueLabel: 'Back', straight: !!rerun, last: rerun?.last,
    again: { same: (last) => runSame(app, key, back, { race: sameRace(race), last }) } });
}
