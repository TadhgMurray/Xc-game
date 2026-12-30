// The leaderboard over a race: closed until the Board button opens it, and as you left it in the next race.

import { store } from '../util.js';
import { $ } from './screenTypes.js';

const KEY = 'harrier.board';
/** @param {HTMLElement} root @param {boolean} on */
function put(root, on) {
  $('#board', root).classList.toggle('hidden-sm', !on);
  $('#h-board', root).setAttribute('aria-pressed', String(on));
}
/** a race's screen just made @param {HTMLElement} root */
export const setBoard = (root) => { put(root, store.get(KEY) === true); };
/** the button @param {HTMLElement} root */
export function turnBoard(root) {
  const on = $('#board', root).classList.contains('hidden-sm');
  put(root, on); store.set(KEY, on);
}
